import {
  mountPiece,
  buildLookOptions,
  computeFitFontSize,
  LOOKS,
  PRESETS,
  renderTo,
  frameText,
} from "./runtime-bridge.js";
import {
  buildWebComponentSnippet,
  buildEsmSnippet,
  buildCliSnippet,
  buildAgentPrompt,
} from "./snippets.js";

const DEFAULT_SETTINGS = () => ({
  look: "original",
  chars: "",
  mono: false,
  all: false,
  contrast: 0,
  dotSize: 51,
  density: 131,
  steps: 3,
  speed: 1,
  autoSize: true,
  size: 12,
  bg: "#07080a",
  crt: false,
  params: {},
});

const BG_PRESETS = [
  { label: "Obsidian", value: "#07080a" },
  { label: "Pitch", value: "#000000" },
  { label: "Midnight", value: "#09111f" },
  { label: "Warm Dark", value: "#16110d" },
  { label: "Gallery Paper", value: "#f5f2eb" },
  { label: "Pure White", value: "#ffffff" },
];

function isLightHex(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

export class StudioModal {
  constructor({ modalEl, onClose, onNavigate, onToggleFavorite, isFavorite, onToast, copyText }) {
    this.modalEl = modalEl;
    this.onClose = onClose;
    this.onNavigate = onNavigate;
    this.onToggleFavorite = onToggleFavorite;
    this.isFavorite = isFavorite;
    this.onToast = onToast;
    this.copyText = copyText;

    this.piece = null;
    this.mounted = null;
    this.abortCtrl = null;
    this.settings = DEFAULT_SETTINGS();
    this.playing = true;
    this.currentTime = 0;
    this.lastFrame = null;
    this.activeTab = "tune";
    this.recording = null;

    this.renderShell();
    this.bindEvents();
  }

  renderShell() {
    const lookButtons = Object.entries(LOOKS)
      .map(
        ([key, info]) => `
        <button type="button" class="look-btn" data-look="${key}">
          <span class="look-name">${info.label}</span>
          <span class="look-sample">${info.sample || (info.chars ? info.chars.trim().slice(0, 6) : "auto")}</span>
        </button>`
      )
      .join("");

    const bgButtons = BG_PRESETS.map(
      (p) => `<button type="button" class="bg-swatch" data-bg="${p.value}" style="background:${p.value}" title="${p.label} (${p.value})"></button>`
    ).join("");

    const presetOptions = [
      `<option value="current">Current Stage Resolution</option>`,
      ...Object.entries(PRESETS).map(
        ([k, p]) => `<option value="${k}">${p.label} (${p.width}×${p.height})</option>`
      ),
    ].join("");

    this.modalEl.innerHTML = `
      <div class="studio-backdrop" data-close></div>
      <div class="studio-dialog" role="dialog" aria-modal="true" aria-labelledby="studio-title">
        <header class="studio-header">
          <div class="studio-title-group">
            <div class="studio-eyebrow">
              <span id="studio-category"></span>
              <span class="sep">·</span>
              <code id="studio-slug"></code>
            </div>
            <h2 id="studio-title"></h2>
          </div>
          <div class="studio-header-actions">
            <button type="button" class="btn-ghost" id="studio-prev" title="Previous piece (←)">← Prev</button>
            <button type="button" class="btn-ghost" id="studio-next" title="Next piece (→)">Next →</button>
            <button type="button" class="btn-ghost" id="studio-fav" title="Toggle favorite">★</button>
            <button type="button" class="btn-ghost" id="studio-share" title="Copy direct link">Share</button>
            <button type="button" class="btn-close" data-close aria-label="Close studio">✕</button>
          </div>
        </header>

        <div class="studio-body">
          <section class="studio-stage-pane">
            <div class="studio-stage-frame" id="studio-stage-frame">
              <div class="studio-stage" id="studio-stage"></div>
              <div class="crt-overlay" id="studio-crt" hidden></div>
            </div>

            <div class="studio-transport">
              <div class="transport-left">
                <button type="button" class="btn-pill" id="studio-play-toggle">Pause</button>
                <button type="button" class="btn-pill" id="studio-step" title="Step +0.25s">+0.25s</button>
                <button type="button" class="btn-pill" id="studio-reset-t" title="Reset to t=0">Reset t</button>
              </div>
              <div class="transport-telemetry">
                <span id="studio-dims">--×--</span>
                <span>·</span>
                <span id="studio-fps">-- fps</span>
                <span>·</span>
                <span id="studio-time">t = 0.00s</span>
              </div>
              <div class="transport-right">
                <label class="toggle-chip">
                  <input type="checkbox" id="studio-crt-toggle" />
                  <span>CRT Glow</span>
                </label>
              </div>
            </div>
            <p class="studio-note" id="studio-note"></p>
          </section>

          <aside class="studio-controls-pane">
            <nav class="studio-tabs" role="tablist">
              <button type="button" class="tab-btn is-active" data-tab="tune">Look &amp; Tune</button>
              <button type="button" class="tab-btn" data-tab="code">Code &amp; CLI</button>
              <button type="button" class="tab-btn" data-tab="export">Export</button>
            </nav>

            <div class="studio-tab-panel is-active" data-panel="tune">
              <div class="control-block">
                <div class="block-head">
                  <h4>Character Look</h4>
                  <button type="button" class="btn-link" id="studio-reset-look">Reset defaults</button>
                </div>
                <div class="look-grid" id="studio-look-grid">${lookButtons}</div>
              </div>

              <div class="control-block">
                <label class="field-label" for="studio-chars">Custom Character Ramp (light → dark)</label>
                <input type="text" id="studio-chars" class="text-input mono" placeholder='e.g. " .oO@" (leave empty to use Look)' />
              </div>

              <div class="control-block control-row-toggles">
                <label class="toggle-chip">
                  <input type="checkbox" id="studio-mono" />
                  <span>Monochrome</span>
                </label>
                <label class="toggle-chip">
                  <input type="checkbox" id="studio-all" />
                  <span>Redraw text &amp; lines (all)</span>
                </label>
              </div>

              <div class="control-block sliders-grid">
                <label class="slider-field">
                  <span>Speed <strong id="val-speed">1.0×</strong></span>
                  <input type="range" id="studio-speed" min="0.25" max="3" step="0.25" value="1" />
                </label>
                <label class="slider-field">
                  <span>Contrast <strong id="val-contrast">0%</strong></span>
                  <input type="range" id="studio-contrast" min="0" max="100" step="5" value="0" />
                </label>
                <label class="slider-field">
                  <span>Dot Size <strong id="val-dot-size">51</strong></span>
                  <input type="range" id="studio-dot-size" min="25" max="120" step="1" value="51" />
                </label>
                <label class="slider-field">
                  <span>Dot Density <strong id="val-density">131</strong></span>
                  <input type="range" id="studio-density" min="40" max="250" step="1" value="131" />
                </label>
              </div>

              <div class="control-block split-row">
                <div>
                  <span class="field-label">Halftone Steps</span>
                  <div class="segmented" id="studio-steps">
                    <button type="button" data-steps="0">Smooth</button>
                    <button type="button" data-steps="3" class="is-active">3</button>
                    <button type="button" data-steps="5">5</button>
                  </div>
                </div>
                <div>
                  <div class="block-head">
                    <span class="field-label">Cell Font Size</span>
                    <label class="mini-check"><input type="checkbox" id="studio-auto-size" checked /> Auto</label>
                  </div>
                  <div class="size-row">
                    <input type="range" id="studio-size" min="3" max="24" step="0.5" value="12" disabled />
                    <span id="val-size" class="mono">Auto</span>
                  </div>
                </div>
              </div>

              <div class="control-block">
                <span class="field-label">Stage Background</span>
                <div class="bg-row">
                  ${bgButtons}
                  <input type="color" id="studio-bg-picker" value="#07080a" title="Custom background color" />
                </div>
              </div>

              <div class="control-block" id="studio-params-block" hidden>
                <div class="block-head">
                  <h4>Piece Parameters</h4>
                </div>
                <div id="studio-params-fields" class="params-grid"></div>
              </div>

              <div class="control-block" id="studio-palette-block">
                <div class="block-head">
                  <h4>Piece Palette</h4>
                  <span class="hint">Click swatch to copy hex</span>
                </div>
                <div id="studio-palette" class="palette-grid"></div>
              </div>
            </div>

            <div class="studio-tab-panel" data-panel="code">
              <div class="control-block">
                <div class="block-head">
                  <h4>Web Component (&lt;ascii-art&gt;)</h4>
                  <button type="button" class="btn-chip" data-copy-target="code-wc">Copy</button>
                </div>
                <pre class="code-box" id="code-wc"></pre>
              </div>

              <div class="control-block">
                <div class="block-head">
                  <h4>ES Module</h4>
                  <button type="button" class="btn-chip" data-copy-target="code-esm">Copy</button>
                </div>
                <pre class="code-box" id="code-esm"></pre>
              </div>

              <div class="control-block">
                <div class="block-head">
                  <h4>Terminal CLI</h4>
                  <button type="button" class="btn-chip" data-copy-target="code-cli">Copy</button>
                </div>
                <pre class="code-box" id="code-cli"></pre>
              </div>

              <div class="control-block">
                <div class="block-head">
                  <h4>AI Coding Agent Prompt</h4>
                  <button type="button" class="btn-chip" data-copy-target="code-prompt">Copy</button>
                </div>
                <pre class="code-box" id="code-prompt"></pre>
              </div>

              <div class="control-block frame-copy-row">
                <button type="button" class="btn-pill" id="copy-frame-txt">Copy Frame Text</button>
                <button type="button" class="btn-pill" id="copy-frame-md">Copy README Markdown</button>
              </div>
            </div>

            <div class="studio-tab-panel" data-panel="export">
              <div class="control-block">
                <h4>Export PNG / Wallpaper</h4>
                <p class="hint-text">Renders at crisp resolution using the repo's canvas renderer with your active Look, Contrast, and Background.</p>
                <label class="field-label" for="export-preset">Size Preset</label>
                <select id="export-preset" class="select-input">${presetOptions}</select>
                <button type="button" class="btn-primary full-width" id="btn-download-png">Download PNG</button>
              </div>

              <div class="control-block">
                <h4>Record Animated Video (.webm)</h4>
                <p class="hint-text">Captures the live canvas directly in your browser.</p>
                <div class="record-row">
                  <select id="record-seconds" class="select-input">
                    <option value="3">3 seconds</option>
                    <option value="5" selected>5 seconds</option>
                    <option value="8">8 seconds</option>
                  </select>
                  <button type="button" class="btn-primary" id="btn-record-webm">Record Loop</button>
                </div>
                <div id="record-status" class="record-status" hidden></div>
              </div>

              <div class="control-block notice-box" id="studio-notice" hidden>
                <strong>Attribution Notice:</strong> This scene uses an Unsplash photograph under the Unsplash License (see NOTICE). You may use and modify it, but not sell it unaltered.
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;
  }

  bindEvents() {
    this.modalEl.querySelectorAll("[data-close]").forEach((el) => {
      el.addEventListener("click", () => this.close());
    });

    this.modalEl.querySelector("#studio-prev").addEventListener("click", () => this.onNavigate(-1));
    this.modalEl.querySelector("#studio-next").addEventListener("click", () => this.onNavigate(1));
    this.modalEl.querySelector("#studio-fav").addEventListener("click", () => {
      if (!this.piece) return;
      this.onToggleFavorite(this.piece.slug);
      this.updateFavButton();
    });
    this.modalEl.querySelector("#studio-share").addEventListener("click", () => {
      if (!this.piece) return;
      const url = `${location.origin}${location.pathname}#piece=${this.piece.slug}`;
      this.copyText(url, "Studio link copied");
    });

    // Tabs
    this.modalEl.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.modalEl.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        this.modalEl.querySelectorAll(".studio-tab-panel").forEach((p) => p.classList.toggle("is-active", p.dataset.panel === this.activeTab));
      });
    });

    // Transport
    this.modalEl.querySelector("#studio-play-toggle").addEventListener("click", () => {
      this.playing = !this.playing;
      this.modalEl.querySelector("#studio-play-toggle").textContent = this.playing ? "Pause" : "Play";
      this.remount();
    });
    this.modalEl.querySelector("#studio-step").addEventListener("click", () => {
      this.playing = false;
      this.modalEl.querySelector("#studio-play-toggle").textContent = "Play";
      this.currentTime += 0.25;
      this.remount();
    });
    this.modalEl.querySelector("#studio-reset-t").addEventListener("click", () => {
      this.currentTime = 0;
      this.remount();
    });
    this.modalEl.querySelector("#studio-crt-toggle").addEventListener("change", (e) => {
      this.settings.crt = e.target.checked;
      this.modalEl.querySelector("#studio-crt").hidden = !this.settings.crt;
      this.modalEl.querySelector("#studio-stage-frame").classList.toggle("has-crt", this.settings.crt);
    });

    // Look buttons
    this.modalEl.querySelectorAll(".look-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.settings.look = btn.dataset.look;
        this.settings.chars = "";
        this.modalEl.querySelector("#studio-chars").value = "";
        this.syncControlStates();
        this.remount();
      });
    });

    this.modalEl.querySelector("#studio-chars").addEventListener("input", (e) => {
      this.settings.chars = e.target.value;
      this.syncControlStates();
      this.remount();
    });

    this.modalEl.querySelector("#studio-mono").addEventListener("change", (e) => {
      this.settings.mono = e.target.checked;
      this.syncSnippets();
      this.remount();
    });
    this.modalEl.querySelector("#studio-all").addEventListener("change", (e) => {
      this.settings.all = e.target.checked;
      this.syncSnippets();
      this.remount();
    });

    const bindSlider = (sel, key, labelSel, fmt) => {
      const input = this.modalEl.querySelector(sel);
      input.addEventListener("input", () => {
        this.settings[key] = parseFloat(input.value);
        this.modalEl.querySelector(labelSel).textContent = fmt(this.settings[key]);
        this.syncSnippets();
        this.remount();
      });
    };
    bindSlider("#studio-speed", "speed", "#val-speed", (v) => `${v.toFixed(2).replace(/\.00$/, ".0")}×`);
    bindSlider("#studio-contrast", "contrast", "#val-contrast", (v) => `${v}%`);
    bindSlider("#studio-dot-size", "dotSize", "#val-dot-size", (v) => `${v}`);
    bindSlider("#studio-density", "density", "#val-density", (v) => `${v}`);

    this.modalEl.querySelectorAll("#studio-steps button").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.settings.steps = parseInt(btn.dataset.steps, 10);
        this.syncControlStates();
        this.remount();
      });
    });

    const autoSizeEl = this.modalEl.querySelector("#studio-auto-size");
    const sizeSlider = this.modalEl.querySelector("#studio-size");
    autoSizeEl.addEventListener("change", () => {
      this.settings.autoSize = autoSizeEl.checked;
      sizeSlider.disabled = this.settings.autoSize;
      this.modalEl.querySelector("#val-size").textContent = this.settings.autoSize ? "Auto" : `${this.settings.size}px`;
      this.syncSnippets();
      this.remount();
    });
    sizeSlider.addEventListener("input", () => {
      this.settings.size = parseFloat(sizeSlider.value);
      this.modalEl.querySelector("#val-size").textContent = `${this.settings.size}px`;
      this.syncSnippets();
      this.remount();
    });

    // Background swatches & picker
    const applyBg = (bg) => {
      this.settings.bg = bg;
      const frame = this.modalEl.querySelector("#studio-stage-frame");
      frame.style.background = bg;
      frame.style.color = isLightHex(bg) ? "#141413" : "#e4e4e7";
      this.modalEl.querySelector("#studio-bg-picker").value = /^#[0-9a-f]{6}$/i.test(bg) ? bg : "#07080a";
      this.syncSnippets();
    };
    this.modalEl.querySelectorAll(".bg-swatch").forEach((btn) => {
      btn.addEventListener("click", () => applyBg(btn.dataset.bg));
    });
    this.modalEl.querySelector("#studio-bg-picker").addEventListener("input", (e) => applyBg(e.target.value));

    this.modalEl.querySelector("#studio-reset-look").addEventListener("click", () => {
      const params = this.settings.params;
      this.settings = DEFAULT_SETTINGS();
      this.settings.params = params;
      this.applySettingsToInputs();
      applyBg(this.settings.bg);
      this.remount();
    });

    // Copy snippet buttons
    this.modalEl.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const text = this.modalEl.querySelector(`#${btn.dataset.copyTarget}`).textContent;
        this.copyText(text, "Snippet copied to clipboard");
      });
    });

    this.modalEl.querySelector("#copy-frame-txt").addEventListener("click", () => {
      if (!this.lastFrame) return;
      this.copyText(frameText(this.lastFrame), "Current ASCII frame copied");
    });
    this.modalEl.querySelector("#copy-frame-md").addEventListener("click", () => {
      if (!this.lastFrame) return;
      this.copyText("```text\n" + frameText(this.lastFrame) + "\n```", "Markdown frame block copied");
    });

    // Exports
    this.modalEl.querySelector("#btn-download-png").addEventListener("click", () => this.exportPng());
    this.modalEl.querySelector("#btn-record-webm").addEventListener("click", () => this.recordWebm());

    // Keyboard navigation inside open studio
    window.addEventListener("keydown", (e) => {
      if (this.modalEl.hidden) return;
      const tag = document.activeElement?.tagName;
      if (e.key === "Escape") {
        this.close();
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") this.onNavigate(-1);
      else if (e.key === "ArrowRight") this.onNavigate(1);
      else if (e.key === " ") {
        e.preventDefault();
        this.modalEl.querySelector("#studio-play-toggle").click();
      }
    });
  }

  async open(piece, categoryName, { initialLook = "original" } = {}) {
    this.piece = piece;
    this.currentTime = 0;
    this.playing = true;
    this.lastFrame = null;
    this.settings = DEFAULT_SETTINGS();
    this.settings.look = initialLook || "original";
    this.applySettingsToInputs();

    const frame = this.modalEl.querySelector("#studio-stage-frame");
    frame.style.background = this.settings.bg;
    frame.style.color = "#e4e4e7";
    this.modalEl.querySelector("#studio-crt").hidden = true;
    this.modalEl.querySelector("#studio-crt-toggle").checked = false;
    frame.classList.remove("has-crt");
    this.modalEl.querySelector("#studio-play-toggle").textContent = "Pause";

    this.modalEl.querySelector("#studio-title").textContent = piece.name;
    this.modalEl.querySelector("#studio-category").textContent = categoryName || piece.category;
    this.modalEl.querySelector("#studio-slug").textContent = piece.slug;
    this.modalEl.querySelector("#studio-note").textContent = piece.note || "";
    this.modalEl.querySelector("#studio-dims").textContent = `${piece.cols}×${piece.rows} (${piece.cell})`;
    this.modalEl.querySelector("#studio-fps").textContent = `${piece.fps} fps`;
    this.modalEl.querySelector("#studio-notice").hidden =
      piece.slug !== "ocean-sunset" && piece.slug !== "starry-ridge";
    this.updateFavButton();

    this.modalEl.hidden = false;
    document.body.classList.add("modal-open");

    await this.remount({ populateMeta: true });
  }

  close() {
    if (this.modalEl.hidden) return;
    this.stopCurrent();
    this.modalEl.hidden = true;
    document.body.classList.remove("modal-open");
    this.piece = null;
    this.onClose?.();
  }

  updateFavButton() {
    if (!this.piece) return;
    const fav = this.isFavorite(this.piece.slug);
    const btn = this.modalEl.querySelector("#studio-fav");
    btn.classList.toggle("is-fav", fav);
    btn.textContent = fav ? "★ Favorited" : "☆ Favorite";
  }

  applySettingsToInputs() {
    this.modalEl.querySelector("#studio-chars").value = this.settings.chars;
    this.modalEl.querySelector("#studio-mono").checked = this.settings.mono;
    this.modalEl.querySelector("#studio-all").checked = this.settings.all;
    this.modalEl.querySelector("#studio-speed").value = this.settings.speed;
    this.modalEl.querySelector("#val-speed").textContent = `${this.settings.speed.toFixed(1)}×`;
    this.modalEl.querySelector("#studio-contrast").value = this.settings.contrast;
    this.modalEl.querySelector("#val-contrast").textContent = `${this.settings.contrast}%`;
    this.modalEl.querySelector("#studio-dot-size").value = this.settings.dotSize;
    this.modalEl.querySelector("#val-dot-size").textContent = `${this.settings.dotSize}`;
    this.modalEl.querySelector("#studio-density").value = this.settings.density;
    this.modalEl.querySelector("#val-density").textContent = `${this.settings.density}`;
    this.modalEl.querySelector("#studio-auto-size").checked = this.settings.autoSize;
    this.modalEl.querySelector("#studio-size").disabled = this.settings.autoSize;
    this.modalEl.querySelector("#val-size").textContent = this.settings.autoSize ? "Auto" : `${this.settings.size}px`;
    this.syncControlStates();
  }

  syncControlStates() {
    this.modalEl.querySelectorAll(".look-btn").forEach((btn) => {
      btn.classList.toggle("is-active", !this.settings.chars && btn.dataset.look === this.settings.look);
    });
    this.modalEl.querySelectorAll("#studio-steps button").forEach((btn) => {
      btn.classList.toggle("is-active", parseInt(btn.dataset.steps, 10) === this.settings.steps);
    });
    this.syncSnippets();
  }

  syncSnippets() {
    if (!this.piece) return;
    const effectiveSize = this.settings.autoSize
      ? Math.round(computeFitFontSize(this.piece, 560, 380, { min: 4, max: 18 }))
      : this.settings.size;
    const snapState = { ...this.settings, size: effectiveSize };

    this.modalEl.querySelector("#code-wc").textContent = buildWebComponentSnippet(this.piece, snapState);
    this.modalEl.querySelector("#code-esm").textContent = buildEsmSnippet(this.piece, snapState);
    this.modalEl.querySelector("#code-cli").textContent = buildCliSnippet(this.piece, snapState);
    this.modalEl.querySelector("#code-prompt").textContent = buildAgentPrompt(this.piece, snapState);
  }

  stopCurrent() {
    this.abortCtrl?.abort();
    this.mounted?.stop?.();
    this.mounted = null;
    if (this.recording?.recorder?.state === "recording") {
      try {
        this.recording.recorder.stop();
      } catch {}
    }
    this.recording = null;
  }

  async remount({ populateMeta = false } = {}) {
    if (!this.piece) return;
    this.stopCurrent();

    const ctrl = new AbortController();
    this.abortCtrl = ctrl;
    const stageEl = this.modalEl.querySelector("#studio-stage");
    const frameEl = this.modalEl.querySelector("#studio-stage-frame");

    const boxW = Math.max(260, frameEl.clientWidth - 32);
    const boxH = Math.max(200, frameEl.clientHeight - 32);

    const fontSize = this.settings.autoSize
      ? computeFitFontSize(this.piece, boxW, boxH, { min: 3, max: 22 })
      : this.settings.size;

    const mounted = await mountPiece(stageEl, this.piece.slug, {
      signal: ctrl.signal,
      fontSize,
      speed: this.settings.speed,
      still: !this.playing,
      t0: this.currentTime,
      params: Object.keys(this.settings.params).length ? this.settings.params : undefined,
      look: buildLookOptions(this.settings),
      onFrame: (frame, t) => {
        this.lastFrame = frame;
        this.currentTime = t;
        this.modalEl.querySelector("#studio-time").textContent = `t = ${t.toFixed(2)}s`;
      },
    });

    if (!mounted || ctrl.signal.aborted) {
      mounted?.stop?.();
      return;
    }

    this.mounted = mounted;
    if (populateMeta) {
      this.renderParams(mounted.rawMod.meta);
      this.renderPalette(mounted.rawMod.meta);
      this.syncSnippets();
    }
  }

  renderParams(meta) {
    const block = this.modalEl.querySelector("#studio-params-block");
    const container = this.modalEl.querySelector("#studio-params-fields");
    if (!meta.params) {
      block.hidden = true;
      container.innerHTML = "";
      return;
    }

    block.hidden = false;
    container.innerHTML = "";
    this.settings.params = {};

    for (const [key, def] of Object.entries(meta.params)) {
      this.settings.params[key] = def.default;
      const wrap = document.createElement("label");
      wrap.className = "param-field";
      const span = document.createElement("span");
      span.className = "field-label";
      span.textContent = def.label || key;
      const input = document.createElement("input");
      input.className = "text-input";
      input.type = def.type === "number" ? "number" : "text";
      input.value = def.default;
      if (def.min !== undefined) input.min = def.min;
      if (def.max !== undefined) input.max = def.max;
      if (def.max && def.type !== "number") input.maxLength = def.max;

      input.addEventListener("input", () => {
        this.settings.params[key] = def.type === "number" ? Number(input.value) : input.value;
        this.syncSnippets();
        this.remount();
      });

      wrap.append(span, input);
      container.appendChild(wrap);
    }
  }

  renderPalette(meta) {
    const block = this.modalEl.querySelector("#studio-palette-block");
    const grid = this.modalEl.querySelector("#studio-palette");
    if (!meta.palette) {
      block.hidden = true;
      return;
    }
    const hexes = [...new Set(Object.values(meta.palette))];
    block.hidden = false;
    grid.innerHTML = "";
    for (const hex of hexes.slice(0, 32)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-chip";
      btn.style.background = hex;
      btn.title = `Copy ${hex}`;
      btn.addEventListener("click", () => this.copyText(hex, `Copied ${hex}`));
      grid.appendChild(btn);
    }
  }

  exportPng() {
    if (!this.piece || !this.mounted) return;
    const presetKey = this.modalEl.querySelector("#export-preset").value;
    const canvas = document.createElement("canvas");
    const bg = this.settings.bg || "#07080a";
    const ink = isLightHex(bg) ? "#141413" : "#e4e4e7";

    if (presetKey === "current") {
      const src = this.mounted.canvas;
      if (!src) return;
      canvas.width = src.width;
      canvas.height = src.height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(src, 0, 0);
    } else {
      const preset = PRESETS[presetKey];
      const frame = this.lastFrame || this.mounted.mod.default()(this.currentTime);
      renderTo(canvas, frame, this.mounted.mod.meta.palette, {
        width: preset.width,
        height: preset.height,
        bg,
        ink,
        fit: preset.fit,
        meta: this.mounted.mod.meta,
        look: buildLookOptions(this.settings),
      });
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${this.piece.slug}-${presetKey}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      this.onToast(`Exported ${this.piece.slug}-${presetKey}.png`);
    }, "image/png");
  }

  async recordWebm() {
    if (!this.piece || !this.mounted?.canvas) return;
    const statusEl = this.modalEl.querySelector("#record-status");
    const btn = this.modalEl.querySelector("#btn-record-webm");

    if (!this.playing) {
      this.playing = true;
      this.modalEl.querySelector("#studio-play-toggle").textContent = "Pause";
      await this.remount();
    }

    const srcCanvas = this.mounted?.canvas;
    if (!srcCanvas) return;

    if (typeof MediaRecorder === "undefined" || !srcCanvas.captureStream) {
      statusEl.hidden = false;
      statusEl.textContent = "Video recording is not supported in this browser.";
      return;
    }

    const seconds = parseInt(this.modalEl.querySelector("#record-seconds").value, 10) || 5;
    const comp = document.createElement("canvas");
    comp.width = srcCanvas.width;
    comp.height = srcCanvas.height;
    const cctx = comp.getContext("2d");
    const bg = this.settings.bg || "#07080a";

    let rafId = 0;
    const pump = () => {
      cctx.fillStyle = bg;
      cctx.fillRect(0, 0, comp.width, comp.height);
      cctx.drawImage(srcCanvas, 0, 0);
      rafId = requestAnimationFrame(pump);
    };
    pump();

    const stream = comp.captureStream(Math.min(30, this.piece.fps || 24));
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      btn.disabled = false;
      btn.textContent = "Record Loop";
      if (!chunks.length) return;
      const blob = new Blob(chunks, { type: mimeType });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${this.piece.slug}-${seconds}s.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      statusEl.textContent = `Downloaded ${this.piece.slug}-${seconds}s.webm`;
      this.onToast(`Saved ${this.piece.slug}-${seconds}s.webm`);
    };

    this.recording = { recorder };
    btn.disabled = true;
    btn.textContent = "Recording…";
    statusEl.hidden = false;
    statusEl.textContent = `Recording ${seconds}s WebM clip…`;

    recorder.start();
    setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, seconds * 1000);
  }
}
