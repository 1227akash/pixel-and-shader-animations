import './ui/styles.css';
import { HolidaySynth } from './audio/holidaySynth.ts';
import { AsciiRenderer } from './engine/asciiRenderer.ts';
import { AsciiRasterizer } from './simulation/asciiRasterizer.ts';
import { buildChristmasScene } from './simulation/treeBuilder.ts';
import { CodeShowcasePanel } from './ui/codeShowcase.ts';

function bootstrap(): void {
  const app = document.getElementById('app')!;

  const stage = document.createElement('div');
  stage.className = 'ascii-stage';

  const canvas = document.createElement('canvas');
  canvas.id = 'ascii-canvas';
  canvas.setAttribute('aria-label', '3D ASCII Christmas Tree Animation');

  const timerEl = document.createElement('div');
  timerEl.className = 'hud-timer';
  timerEl.textContent = '★ t 00.00s';

  const statsEl = document.createElement('div');
  statsEl.className = 'hud-stats';
  statsEl.innerHTML = `
    <span class="handle">@akash.ascii</span>
    <span class="rot-val">rotation 000.0°</span>
    <span class="let-val">letters 0</span>
  `;
  const rotValEl = statsEl.querySelector('.rot-val')!;
  const letValEl = statsEl.querySelector('.let-val')!;

  const actionsEl = document.createElement('div');
  actionsEl.className = 'hud-actions';

  const makeBtn = (label: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hud-btn';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  };

  let paused = false;
  let showCode = true;
  let soundOn = false;

  const pauseBtn = makeBtn('Pause', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    pauseBtn.classList.toggle('active', paused);
  });

  const codeBtn = makeBtn('Code', () => {
    showCode = !showCode;
    codeBtn.classList.toggle('active', showCode);
    showcase.setVisible(showCode);
    requestAnimationFrame(syncSize);
  });
  codeBtn.classList.add('active');

  const soundBtn = makeBtn('Sound', () => {
    soundOn = !soundOn;
    soundBtn.classList.toggle('active', soundOn);
    synth.setEnabled(soundOn);
  });

  const restartBtn = makeBtn('Restart', () => {
    resetScene();
  });

  const pngBtn = makeBtn('PNG', () => {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ascii-christmas-tree-${Date.now()}.png`;
    a.click();
  });

  actionsEl.append(pauseBtn, restartBtn, codeBtn, soundBtn, pngBtn);
  stage.append(canvas, timerEl, statsEl, actionsEl);
  app.appendChild(stage);

  const showcase = new CodeShowcasePanel(app);
  const renderer = new AsciiRenderer(canvas);
  const { tree, snow } = buildChristmasScene();
  const rasterizer = new AsciiRasterizer(104, 58);
  const synth = new HolidaySynth();

  const urlTime = Number(new URLSearchParams(window.location.search).get('t'));
  let simTime = Number.isFinite(urlTime) && urlTime > 0 ? urlTime : 0;
  let lastMs = 0;
  let avgFrameMs = 8.33;
  let rafId = 0;

  const resetScene = () => {
    simTime = 0;
    showcase.resetScroll();
  };

  const syncSize = () => {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    renderer.resizeCanvas(w, h);

    // Dense crisp monospace grid (~8px cell height) matching the video's rich ASCII resolution
    const targetRows = Math.max(62, Math.min(104, Math.round(h / 8.0)));
    const cellPxH = h / targetRows;
    const cellPxW = cellPxH * 0.58;
    const cols = Math.max(84, Math.min(180, Math.round(w / cellPxW)));
    rasterizer.resize(cols, targetRows);
  };

  const ro = new ResizeObserver(syncSize);
  ro.observe(stage);
  syncSize();

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      pauseBtn.click();
    } else if (e.key === 'r' || e.key === 'R') {
      resetScene();
    } else if (e.key === 'c' || e.key === 'C' || e.key === 'h' || e.key === 'H') {
      codeBtn.click();
    } else if (e.key === 'm' || e.key === 'M') {
      soundBtn.click();
    } else if (e.key === 'p' || e.key === 'P') {
      pngBtn.click();
    } else if (e.key === 'f' || e.key === 'F') {
      if (!document.fullscreenElement) void app.requestFullscreen?.().catch(() => {});
      else void document.exitFullscreen?.().catch(() => {});
    }
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.handleContextLost();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.handleContextRestored();
    syncSize();
  });

  const loop = (nowMs: number) => {
    rafId = requestAnimationFrame(loop);
    if (lastMs === 0) lastMs = nowMs;
    const rawMs = nowMs - lastMs;
    lastMs = nowMs;

    if (rawMs > 0 && rawMs < 250) {
      avgFrameMs = avgFrameMs * 0.92 + rawMs * 0.08;
    }
    const fps = avgFrameMs > 0.01 ? 1000 / avgFrameMs : 0;
    const dt = paused ? 0 : Math.min(0.05, Math.max(0, rawMs / 1000));
    simTime += dt;

    // Gentle continuous 3D rotation (~12 deg/sec) matching the video feel
    const rotRad = simTime * 0.21;
    const rotDeg = ((rotRad * 180) / Math.PI) % 360;

    const letters = rasterizer.rasterize(simTime, rotRad, tree, snow);
    renderer.render(rasterizer.cols, rasterizer.rows, rasterizer.cellData, rasterizer.glowData);

    timerEl.textContent = `★ t ${simTime.toFixed(2).padStart(5, '0')}s`;
    rotValEl.textContent = `rotation ${rotDeg.toFixed(1)}°`;
    letValEl.textContent = `letters ${letters.toLocaleString()}`;

    showcase.update(simTime, fps, paused);
    synth.update(paused);
  };

  // Render initial frame immediately so stage is never blank on first paint
  {
    const rotRad = simTime * 0.21;
    const rotDeg = ((rotRad * 180) / Math.PI) % 360;
    const letters = rasterizer.rasterize(simTime, rotRad, tree, snow);
    renderer.render(rasterizer.cols, rasterizer.rows, rasterizer.cellData, rasterizer.glowData);
    timerEl.textContent = `★ t ${simTime.toFixed(2).padStart(5, '0')}s`;
    rotValEl.textContent = `rotation ${rotDeg.toFixed(1)}°`;
    letValEl.textContent = `letters ${letters.toLocaleString()}`;
    showcase.update(simTime, 120, paused);
  }
  rafId = requestAnimationFrame(loop);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    ro.disconnect();
    synth.dispose();
    renderer.dispose();
  });
}

bootstrap();
