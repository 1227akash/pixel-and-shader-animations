import { play, withParams, frameText } from "../vendor/ascii-magic-art/runtime/player.js";
import { LOOKS } from "../vendor/ascii-magic-art/runtime/glyphs.js";
import { CELL_W, renderTo, PRESETS } from "../vendor/ascii-magic-art/runtime/canvas.js";

const moduleCache = new Map();

export { LOOKS, PRESETS, renderTo, frameText, withParams, CELL_W };

export function loadPieceModule(slug) {
  const safeSlug = String(slug || "").replace(/[^a-z0-9-]/g, "");
  if (!safeSlug) return Promise.reject(new Error("Invalid piece slug"));
  if (!moduleCache.has(safeSlug)) {
    moduleCache.set(
      safeSlug,
      import(`../vendor/ascii-magic-art/pieces/${safeSlug}.js`).catch((err) => {
        moduleCache.delete(safeSlug);
        throw err;
      })
    );
  }
  return moduleCache.get(safeSlug);
}

export function computeFitFontSize(meta, boxWidth, boxHeight, { min = 2, max = 24 } = {}) {
  const cols = meta.cols || 60;
  const rows = meta.rows || 20;
  const cwPerPx = CELL_W;
  const chPerPx = meta.cell === "square" ? CELL_W : 1;
  const raw = Math.min(boxWidth / (cols * cwPerPx), boxHeight / (rows * chPerPx));
  return Math.max(min, Math.min(max, Math.floor(raw * 20) / 20));
}

export function buildLookOptions(settings = {}) {
  const look = {};
  if (settings.chars && settings.chars.trim()) {
    look.chars = settings.chars;
  } else if (settings.look && settings.look !== "original") {
    look.look = settings.look;
  }
  if (settings.mono) look.mono = true;
  if (settings.all) look.all = true;
  if (typeof settings.contrast === "number" && settings.contrast > 0) {
    look.gamma = 0.35 + (settings.contrast / 100) * 0.8;
  }
  if (typeof settings.dotSize === "number") {
    look.size = settings.dotSize / 100;
  }
  if (typeof settings.density === "number") {
    look.density = settings.density / 100;
  }
  if (typeof settings.steps === "number") {
    look.steps = settings.steps;
  }
  return look;
}

export async function mountPiece(container, slug, opts = {}) {
  const mod = await loadPieceModule(slug);
  if (opts.signal?.aborted) return null;

  const activeMod = opts.params ? withParams(mod, opts.params) : mod;
  const meta = activeMod.meta;

  const boxW = opts.boxWidth || container.clientWidth || 280;
  const boxH = opts.boxHeight || container.clientHeight || 170;
  const fontSize = opts.fontSize || computeFitFontSize(meta, boxW, boxH, opts.fitBounds);

  container.innerHTML = "";
  const pre = document.createElement("pre");
  pre.className = "ascii-stage-pre";
  pre.style.fontSize = `${fontSize}px`;
  pre.setAttribute("aria-label", `${meta.name || slug} animated ASCII art`);
  container.appendChild(pre);

  const stop = play(pre, activeMod, {
    speed: opts.speed ?? 1,
    still: opts.still,
    t0: opts.t0 ?? 0,
    maxFps: opts.maxFps,
    look: opts.look || {},
    onFrame: opts.onFrame,
  });

  return {
    stop: () => {
      stop();
    },
    mod: activeMod,
    rawMod: mod,
    pre,
    canvas: pre._canvas || null,
  };
}
