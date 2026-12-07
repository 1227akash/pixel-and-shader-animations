import type {
  AppSettings,
  ExportProgress,
  ExportResolution,
  PerformanceStats,
  QualityPreset,
  ResolutionPreset,
  SeasonName,
  SeasonParams,
} from '../config/types.ts';

export interface ControlsCallbacks {
  onSettingsChange: (patch: Partial<AppSettings>) => void;
  onSelectSeason: (season: SeasonName) => void;
  onScrubSeason: (progress: number) => void;
  onToggleFullscreen: () => void;
  onResetScene: () => void;
  onExportPng: (res: ExportResolution) => void;
  onRecordWebm: (durationSec: number) => void;
  onExportFrames120: (res: ExportResolution, durationSec: number) => void;
  onCancelExport: () => void;
}

export class ControlsUI {
  private readonly fpsBadge: HTMLElement;
  private readonly fpsText: HTMLElement;
  private readonly revealBtn: HTMLButtonElement;
  private readonly overlay: HTMLElement;
  private readonly drawer: HTMLElement;
  private readonly seasonLabel: HTMLElement;
  private readonly timelineSlider: HTMLInputElement;
  private readonly timeReadout: HTMLElement;
  private readonly exportStatusEl: HTMLElement;

  private readonly playBtn: HTMLButtonElement;
  private readonly autoBtn: HTMLButtonElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly fpsBtn: HTMLButtonElement;
  private readonly showcaseBtn: HTMLButtonElement;
  private readonly seasonButtons = new Map<SeasonName, HTMLButtonElement>();

  private showFps = false;
  private hideAll = false;
  private controlsVisible = false;
  private currentSettings: AppSettings;
  private drawerOpen = false;
  private isScrubbing = false;

  constructor(root: HTMLElement, initialSettings: AppSettings, cb: ControlsCallbacks) {
    this.currentSettings = { ...initialSettings };
    // 1. Measured FPS badge (hidden unless toggled on)
    this.fpsBadge = document.createElement('div');
    this.fpsBadge.className = 'fps-badge';
    this.fpsBadge.innerHTML = `<span class="fps-dot"></span><span class="fps-val">0.0 FPS · 0.00 ms</span>`;
    this.fpsText = this.fpsBadge.querySelector('.fps-val')!;

    // 2. Subtle reveal pill button (top-right, low opacity by default)
    this.revealBtn = document.createElement('button');
    this.revealBtn.type = 'button';
    this.revealBtn.className = 'hud-reveal-btn';
    this.revealBtn.title = 'Toggle Controls (H)';
    this.revealBtn.innerHTML = `
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      <span>Controls</span>
    `;
    this.revealBtn.addEventListener('click', () => {
      cb.onSettingsChange({ showControls: !this.controlsVisible });
    });

    // 3. Controls overlay container (hidden by default)
    this.overlay = document.createElement('div');
    this.overlay.className = 'controls-overlay';

    // Settings & Export drawer
    this.drawer = document.createElement('div');
    this.drawer.className = 'settings-drawer';
    this.drawer.innerHTML = `
      <div class="drawer-grid">
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Cycle Duration</span><strong data-val="cycle">${initialSettings.cycleDurationSec}s</strong></div>
          <input class="ctrl-range" data-input="cycle" type="range" min="30" max="240" step="10" value="${initialSettings.cycleDurationSec}" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Animation Speed</span><strong data-val="speed">${initialSettings.animationSpeed.toFixed(2)}x</strong></div>
          <input class="ctrl-range" data-input="speed" type="range" min="0.25" max="4" step="0.25" value="${initialSettings.animationSpeed}" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Wind Intensity</span><strong data-val="wind">${initialSettings.windIntensity.toFixed(2)}x</strong></div>
          <input class="ctrl-range" data-input="wind" type="range" min="0" max="2" step="0.05" value="${initialSettings.windIntensity}" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Particle Density</span><strong data-val="particles">${initialSettings.particleDensity.toFixed(2)}x</strong></div>
          <input class="ctrl-range" data-input="particles" type="range" min="0" max="2" step="0.1" value="${initialSettings.particleDensity}" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Lighting Intensity</span><strong data-val="lighting">${initialSettings.lightingIntensity.toFixed(2)}x</strong></div>
          <input class="ctrl-range" data-input="lighting" type="range" min="0.3" max="1.8" step="0.05" value="${initialSettings.lightingIntensity}" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Graphics Quality</span><strong>Preset</strong></div>
          <select class="ctrl-select" data-input="quality">
            <option value="auto" selected>Auto (Target 120 FPS)</option>
            <option value="ultra">Ultra (360p pixel)</option>
            <option value="high">High (270p pixel)</option>
            <option value="balanced">Balanced (240p pixel)</option>
            <option value="performance">Performance (180p pixel)</option>
          </select>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Pixel Art Resolution</span><strong>Internal</strong></div>
          <select class="ctrl-select" data-input="resolution">
            <option value="auto" selected>Auto (Follow Quality)</option>
            <option value="180p">320×180 (Chunky)</option>
            <option value="270p">480×270 (Classic)</option>
            <option value="360p">640×360 (Detailed)</option>
            <option value="480p">854×480 (Ultra-Dense)</option>
          </select>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Optional Fireflies</span><strong>Accent</strong></div>
          <select class="ctrl-select" data-input="fireflies">
            <option value="on" selected>Enabled (Warm Dusk Glow)</option>
            <option value="off">Disabled</option>
          </select>
        </div>
      </div>

      <div class="export-row">
        <select class="ctrl-select" data-input="exportRes" aria-label="Export resolution">
          <option value="1080p">1080p (1920×1080)</option>
          <option value="1440p">1440p (2560×1440)</option>
          <option value="4k">4K (3840×2160)</option>
        </select>
        <select class="ctrl-select" data-input="exportDur" aria-label="Recording duration">
          <option value="4">4s clip</option>
          <option value="8" selected>8s clip</option>
          <option value="15">15s clip</option>
        </select>
        <button type="button" class="action-chip" data-act="png">Export PNG</button>
        <button type="button" class="action-chip" data-act="webm">Record WebM</button>
        <button type="button" class="action-chip" data-act="frames120">Offline 120 FPS Frames (.tar)</button>
        <button type="button" class="action-chip" data-act="cancel" style="display:none">Cancel</button>
        <span class="export-status" data-el="exportStatus"></span>
        <div class="export-note">
          Real-time WebM capture uses browser MediaRecorder (frame rate varies with hardware encoder). Use Offline 120 FPS Frames (.tar + ffmpeg script) for exact deterministic 120 FPS output without UI overlays.
        </div>
      </div>
    `;

    this.exportStatusEl = this.drawer.querySelector('[data-el="exportStatus"]')!;

    // Wire drawer inputs
    const bindRange = (key: string, fmt: (v: number) => string, apply: (v: number) => void) => {
      const inp = this.drawer.querySelector(`[data-input="${key}"]`) as HTMLInputElement;
      const valEl = this.drawer.querySelector(`[data-val="${key}"]`)!;
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        valEl.textContent = fmt(v);
        apply(v);
      });
    };
    bindRange('cycle', (v) => `${v}s`, (v) => cb.onSettingsChange({ cycleDurationSec: v }));
    bindRange('speed', (v) => `${v.toFixed(2)}x`, (v) => cb.onSettingsChange({ animationSpeed: v }));
    bindRange('wind', (v) => `${v.toFixed(2)}x`, (v) => cb.onSettingsChange({ windIntensity: v }));
    bindRange('particles', (v) => `${v.toFixed(2)}x`, (v) => cb.onSettingsChange({ particleDensity: v }));
    bindRange('lighting', (v) => `${v.toFixed(2)}x`, (v) => cb.onSettingsChange({ lightingIntensity: v }));

    (this.drawer.querySelector('[data-input="quality"]') as HTMLSelectElement).addEventListener('change', (e) => {
      cb.onSettingsChange({ quality: (e.target as HTMLSelectElement).value as QualityPreset });
    });
    (this.drawer.querySelector('[data-input="resolution"]') as HTMLSelectElement).addEventListener('change', (e) => {
      cb.onSettingsChange({ resolution: (e.target as HTMLSelectElement).value as ResolutionPreset });
    });
    (this.drawer.querySelector('[data-input="fireflies"]') as HTMLSelectElement).addEventListener('change', (e) => {
      cb.onSettingsChange({ firefliesEnabled: (e.target as HTMLSelectElement).value === 'on' });
    });

    const exportResSel = this.drawer.querySelector('[data-input="exportRes"]') as HTMLSelectElement;
    const exportDurSel = this.drawer.querySelector('[data-input="exportDur"]') as HTMLSelectElement;
    this.drawer.querySelector('[data-act="png"]')!.addEventListener('click', () => {
      cb.onExportPng(exportResSel.value as ExportResolution);
    });
    this.drawer.querySelector('[data-act="webm"]')!.addEventListener('click', () => {
      cb.onRecordWebm(Number(exportDurSel.value));
    });
    this.drawer.querySelector('[data-act="frames120"]')!.addEventListener('click', () => {
      cb.onExportFrames120(exportResSel.value as ExportResolution, Number(exportDurSel.value));
    });
    this.drawer.querySelector('[data-act="cancel"]')!.addEventListener('click', () => {
      cb.onCancelExport();
    });

    // Season Timeline Pill
    const timelinePill = document.createElement('div');
    timelinePill.className = 'timeline-pill';
    this.seasonLabel = document.createElement('span');
    this.seasonLabel.className = 'season-label';
    this.seasonLabel.textContent = 'Spring';

    this.timelineSlider = document.createElement('input');
    this.timelineSlider.type = 'range';
    this.timelineSlider.className = 'timeline-slider';
    this.timelineSlider.min = '0';
    this.timelineSlider.max = '1';
    this.timelineSlider.step = '0.001';
    this.timelineSlider.value = '0';
    this.timelineSlider.setAttribute('aria-label', 'Season timeline');

    this.timelineSlider.addEventListener('pointerdown', () => {
      this.isScrubbing = true;
    });
    window.addEventListener('pointerup', () => {
      this.isScrubbing = false;
    });
    this.timelineSlider.addEventListener('input', () => {
      cb.onScrubSeason(Number(this.timelineSlider.value));
    });

    this.timeReadout = document.createElement('span');
    this.timeReadout.className = 'time-readout';
    this.timeReadout.textContent = '0:00 / 2:00';
    timelinePill.append(this.seasonLabel, this.timelineSlider, this.timeReadout);

    // Frosted Glass Pill Dock (code-and-craft-dev style)
    const dock = document.createElement('div');
    dock.className = 'pill-dock';

    const makeBtn = (label: string, iconSvg: string, onClick: () => void): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.innerHTML = `${iconSvg}<span>${label}</span>`;
      btn.addEventListener('click', onClick);
      return btn;
    };

    const sep = () => {
      const d = document.createElement('div');
      d.className = 'dock-sep';
      return d;
    };

    this.playBtn = makeBtn(
      'Pause',
      '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
      () => cb.onSettingsChange({ paused: !this.currentSettings.paused })
    );

    this.autoBtn = makeBtn(
      'Auto',
      '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
      () => cb.onSettingsChange({ autoCycle: !this.currentSettings.autoCycle })
    );
    this.autoBtn.classList.toggle('active', initialSettings.autoCycle);

    const seasons: { key: SeasonName; label: string }[] = [
      { key: 'spring', label: 'Spring' },
      { key: 'summer', label: 'Summer' },
      { key: 'autumn', label: 'Autumn' },
      { key: 'winter', label: 'Winter' },
    ];
    for (const s of seasons) {
      const b = makeBtn(s.label, '', () => cb.onSelectSeason(s.key));
      this.seasonButtons.set(s.key, b);
    }

    this.soundBtn = makeBtn(
      'Sound',
      '<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
      () => cb.onSettingsChange({ soundEnabled: !this.currentSettings.soundEnabled })
    );

    this.fpsBtn = makeBtn('FPS', '', () => {
      this.showFps = !this.showFps;
      this.fpsBtn.classList.toggle('active', this.showFps);
      this.fpsBadge.classList.toggle('visible', this.showFps && !this.hideAll);
    });

    this.showcaseBtn = makeBtn('Code', '', () => {
      cb.onSettingsChange({ showcaseMode: !this.currentSettings.showcaseMode });
    });

    const settingsBtn = makeBtn(
      'Tune & Export',
      '<svg viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
      () => {
        this.drawerOpen = !this.drawerOpen;
        this.drawer.classList.toggle('open', this.drawerOpen);
        settingsBtn.classList.toggle('active', this.drawerOpen);
      }
    );

    const resetBtn = makeBtn(
      'Reset',
      '<svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
      cb.onResetScene
    );

    const fsBtn = makeBtn(
      'Full',
      '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
      cb.onToggleFullscreen
    );

    const hideBtn = makeBtn(
      'Hide',
      '<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
      () => cb.onSettingsChange({ showControls: false })
    );

    dock.append(
      this.playBtn,
      this.autoBtn,
      sep(),
      ...this.seasonButtons.values(),
      sep(),
      this.soundBtn,
      this.fpsBtn,
      this.showcaseBtn,
      settingsBtn,
      resetBtn,
      fsBtn,
      hideBtn
    );

    this.overlay.append(this.drawer, timelinePill, dock);
    root.append(this.fpsBadge, this.revealBtn, this.overlay);
  }

  syncSettings(s: AppSettings): void {
    this.currentSettings = { ...s };
    this.controlsVisible = s.showControls;
    this.overlay.classList.toggle('visible', s.showControls && !this.hideAll);
    this.revealBtn.classList.toggle('active', s.showControls);

    this.playBtn.querySelector('span')!.textContent = s.paused ? 'Play' : 'Pause';
    this.playBtn.classList.toggle('active', s.paused);
    this.autoBtn.classList.toggle('active', s.autoCycle);
    this.soundBtn.classList.toggle('active', s.soundEnabled);
    this.showcaseBtn.classList.toggle('active', s.showcaseMode);
  }

  toggleHideAll(): void {
    this.hideAll = !this.hideAll;
    this.overlay.classList.toggle('hidden-completely', this.hideAll);
    this.revealBtn.style.display = this.hideAll ? 'none' : 'inline-flex';
    this.fpsBadge.classList.toggle('visible', this.showFps && !this.hideAll);
  }

  updateFrame(stats: PerformanceStats, season: SeasonParams, cycleDurationSec: number): void {
    if (this.showFps) {
      this.fpsText.textContent = `${stats.fps.toFixed(1)} FPS · ${stats.frameTimeMs.toFixed(2)} ms · ${stats.internalWidth}×${stats.internalHeight}`;
    }

    this.seasonLabel.textContent = `${season.seasonName}`;
    for (const [k, btn] of this.seasonButtons) {
      btn.classList.toggle('active', k === season.seasonName);
    }

    if (!this.isScrubbing) {
      this.timelineSlider.value = season.progress.toFixed(4);
    }

    const curSec = Math.floor(season.progress * cycleDurationSec);
    const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    this.timeReadout.textContent = `${fmt(curSec)} / ${fmt(Math.round(cycleDurationSec))}`;
  }

  setExportProgress(p: ExportProgress | null): void {
    const cancelBtn = this.drawer.querySelector('[data-act="cancel"]') as HTMLButtonElement;
    if (!p || !p.active) {
      this.exportStatusEl.textContent = p?.message || '';
      cancelBtn.style.display = 'none';
      return;
    }
    this.exportStatusEl.textContent = p.message;
    cancelBtn.style.display = 'inline-block';
  }
}
