import './ui/styles.css';
import { EnvironmentalAudioEngine } from './audio/audioEngine.ts';
import { DEFAULT_CYCLE_DURATION_SEC, QUALITY_CONFIGS } from './config/presets.ts';
import type { AppSettings, PerformanceStats, SeasonName } from './config/types.ts';
import { PerformanceMonitor } from './engine/performanceMonitor.ts';
import { PixelArtRenderer } from './engine/renderer.ts';
import { SceneExporter } from './export/exporter.ts';
import { ParticlePool } from './simulation/particles.ts';
import { createSeasonParams, evaluateSeason } from './simulation/season.ts';
import { SwingPhysics } from './simulation/swingPhysics.ts';
import { WindSimulation } from './simulation/wind.ts';
import { ControlsUI } from './ui/controls.ts';
import { DeveloperShowcase } from './ui/showcase.ts';
import { wrap01 } from './utils/math.ts';

function bootstrap(): void {
  const appRoot = document.getElementById('app')!;
  const stageWrap = document.getElementById('stage-wrap')!;
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

  const settings: AppSettings = {
    paused: false,
    autoCycle: true,
    cycleDurationSec: DEFAULT_CYCLE_DURATION_SEC,
    animationSpeed: 1.0,
    windIntensity: 1.0,
    particleDensity: 1.0,
    lightingIntensity: 1.0,
    quality: 'auto',
    resolution: 'auto',
    soundEnabled: false,
    firefliesEnabled: true,
    showcaseMode: false,
    showControls: false, // Hidden by default so the scene owns 100% of the screen
  };

  let renderer: PixelArtRenderer;
  try {
    renderer = new PixelArtRenderer(canvas);
  } catch (err) {
    stageWrap.innerHTML = `<div style="padding:32px;color:#f5b4b4;font-family:monospace;">WebGL 2.0 initialization failed: ${String(err)}</div>`;
    return;
  }

  const perfMonitor = new PerformanceMonitor();
  const windSim = new WindSimulation();
  const swingPhysics = new SwingPhysics();
  const particlePool = new ParticlePool(3600);
  const seasonParams = createSeasonParams();
  const audio = new EnvironmentalAudioEngine();
  const exporter = new SceneExporter();

  let simTime = 0;
  let seasonProgress = 0.08; // Start in fresh Spring awakening
  let exporting = false;
  let rafId = 0;
  let lastActiveParticles = 0;

  // Initial warm-up so particles & swing are alive on frame 1
  evaluateSeason(seasonProgress, seasonParams);
  const initWind = windSim.sample(simTime, settings.windIntensity, seasonParams);
  particlePool.prewarm(
    seasonParams,
    QUALITY_CONFIGS.high.maxParticles,
    settings.particleDensity,
    initWind.force,
    settings.firefliesEnabled
  );

  const showcase = new DeveloperShowcase(appRoot);
  showcase.setShaderSources(renderer.getShaderSources());

  const stats: PerformanceStats = {
    fps: 0,
    frameTimeMs: 0,
    gpuTimeMs: null,
    activeParticles: 0,
    internalWidth: 480,
    internalHeight: 270,
    outputWidth: 1280,
    outputHeight: 720,
    activeQuality: 'high',
    rendererName: renderer.getRendererName(),
  };

  const seasonCenterMap: Record<SeasonName, number> = {
    spring: 0.125,
    summer: 0.375,
    autumn: 0.625,
    winter: 0.875,
  };

  const syncLayoutSize = () => {
    const rect = stageWrap.getBoundingClientRect();
    // Live canvas uses 1x CSS pixels with GL_NEAREST + pixelated rendering for max 120 FPS headroom;
    // Export paths explicitly render offscreen at 1080p / 1440p / 4K.
    const res = renderer.updateResolution(
      Math.max(320, rect.width),
      Math.max(200, rect.height),
      1,
      stats.activeQuality,
      settings.resolution
    );
    stats.internalWidth = res.internalWidth;
    stats.internalHeight = res.internalHeight;
    stats.outputWidth = res.outputWidth;
    stats.outputHeight = res.outputHeight;
  };

  const renderAtSize = (w: number, h: number, t: number, prog: number, dt: number) => {
    evaluateSeason(prog, seasonParams);
    const wind = windSim.sample(t, settings.windIntensity, seasonParams);
    const swing = swingPhysics.step(dt, t, wind.force, w / Math.max(1, h));
    const qTier = settings.quality === 'auto' ? 'ultra' : settings.quality;
    const count = particlePool.update(
      dt,
      t,
      wind.force,
      seasonParams,
      QUALITY_CONFIGS[qTier].maxParticles,
      settings.particleDensity,
      settings.firefliesEnabled
    );
    renderer.updateResolution(w, h, 1, qTier, settings.resolution);
    renderer.renderFrame(
      t,
      wind.force,
      seasonParams,
      swing,
      particlePool.gpuBuffer,
      count,
      qTier,
      settings.lightingIntensity
    );
  };

  const ui = new ControlsUI(stageWrap, settings, {
    onSettingsChange: (patch) => {
      Object.assign(settings, patch);
      if (patch.soundEnabled !== undefined) {
        audio.setEnabled(settings.soundEnabled);
      }
      if (patch.showcaseMode !== undefined) {
        showcase.setOpen(settings.showcaseMode);
        requestAnimationFrame(syncLayoutSize);
      }
      ui.syncSettings(settings);
    },
    onSelectSeason: (season) => {
      const targetProg = seasonCenterMap[season];
      const delta = Math.abs(targetProg - seasonProgress);
      seasonProgress = targetProg;
      evaluateSeason(seasonProgress, seasonParams);
      if (delta > 0.12) {
        const w = windSim.sample(simTime, settings.windIntensity, seasonParams);
        particlePool.prewarm(
          seasonParams,
          QUALITY_CONFIGS[stats.activeQuality].maxParticles,
          settings.particleDensity,
          w.force,
          settings.firefliesEnabled
        );
      }
    },
    onScrubSeason: (progress) => {
      const delta = Math.abs(progress - seasonProgress);
      seasonProgress = wrap01(progress);
      evaluateSeason(seasonProgress, seasonParams);
      if (delta > 0.12) {
        const w = windSim.sample(simTime, settings.windIntensity, seasonParams);
        particlePool.prewarm(
          seasonParams,
          QUALITY_CONFIGS[stats.activeQuality].maxParticles,
          settings.particleDensity,
          w.force,
          settings.firefliesEnabled
        );
      }
    },
    onToggleFullscreen: () => {
      if (!document.fullscreenElement) {
        void appRoot.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
    },
    onResetScene: () => {
      simTime = 0;
      seasonProgress = 0.08;
      swingPhysics.reset();
      evaluateSeason(seasonProgress, seasonParams);
      const w = windSim.sample(simTime, settings.windIntensity, seasonParams);
      particlePool.prewarm(
        seasonParams,
        QUALITY_CONFIGS[stats.activeQuality].maxParticles,
        settings.particleDensity,
        w.force,
        settings.firefliesEnabled
      );
    },
    onExportPng: async (res) => {
      if (exporting) return;
      exporting = true;
      ui.setExportProgress({ active: true, mode: 'png', currentFrame: 0, totalFrames: 1, message: `Rendering ${res} PNG…` });
      try {
        await exporter.exportPngScreenshot(
          canvas,
          res,
          (w, h) => renderAtSize(w, h, simTime, seasonProgress, 0),
          syncLayoutSize
        );
        ui.setExportProgress({ active: false, mode: 'png', currentFrame: 1, totalFrames: 1, message: `Saved ${res} PNG` });
      } catch (e) {
        ui.setExportProgress({ active: false, mode: 'png', currentFrame: 0, totalFrames: 1, message: `Export failed: ${String(e)}` });
      } finally {
        exporting = false;
      }
    },
    onRecordWebm: async (durationSec) => {
      if (exporting) return;
      exporting = true;
      const prevShowControls = settings.showControls;
      settings.showControls = false;
      ui.syncSettings(settings);
      try {
        await exporter.recordWebM(canvas, durationSec, (p) => ui.setExportProgress(p));
        ui.setExportProgress({ active: false, mode: 'webm', currentFrame: 1, totalFrames: 1, message: 'WebM recording saved' });
      } catch (e) {
        ui.setExportProgress({ active: false, mode: 'webm', currentFrame: 0, totalFrames: 1, message: `WebM error: ${String(e)}` });
      } finally {
        settings.showControls = prevShowControls;
        ui.syncSettings(settings);
        exporting = false;
      }
    },
    onExportFrames120: async (res, durationSec) => {
      if (exporting) return;
      exporting = true;
      try {
        await exporter.exportDeterministic120FpsTar(
          canvas,
          res,
          durationSec,
          simTime,
          seasonProgress,
          settings.cycleDurationSec,
          (t, prog, dt, w, h) => renderAtSize(w, h, t, prog, dt),
          syncLayoutSize,
          (p) => ui.setExportProgress(p)
        );
        ui.setExportProgress({ active: false, mode: 'frames120', currentFrame: 1, totalFrames: 1, message: `120 FPS .tar archive saved` });
      } catch (e) {
        ui.setExportProgress({ active: false, mode: 'frames120', currentFrame: 0, totalFrames: 1, message: `Export failed: ${String(e)}` });
      } finally {
        exporting = false;
      }
    },
    onCancelExport: () => {
      exporter.cancel();
      ui.setExportProgress({ active: false, mode: 'webm', currentFrame: 0, totalFrames: 1, message: 'Export cancelled' });
    },
  });

  ui.syncSettings(settings);

  // Keyboard shortcuts
  window.addEventListener('keydown', (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      settings.paused = !settings.paused;
      ui.syncSettings(settings);
    } else if (ev.key === 'h' || ev.key === 'H') {
      settings.showControls = !settings.showControls;
      ui.syncSettings(settings);
    } else if (ev.key === 'f' || ev.key === 'F') {
      if (!document.fullscreenElement) void appRoot.requestFullscreen?.().catch(() => {});
      else void document.exitFullscreen?.().catch(() => {});
    } else if (ev.key === 'd' || ev.key === 'D') {
      settings.showcaseMode = !settings.showcaseMode;
      showcase.setOpen(settings.showcaseMode);
      ui.syncSettings(settings);
      requestAnimationFrame(syncLayoutSize);
    } else if (ev.key === 'r' || ev.key === 'R') {
      simTime = 0;
      seasonProgress = 0.08;
      swingPhysics.reset();
    } else if (ev.key === 'Escape' && settings.showControls) {
      settings.showControls = false;
      ui.syncSettings(settings);
    }
  });

  // WebGL context loss & recovery
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.handleContextLost();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.handleContextRestored();
    syncLayoutSize();
  });

  const resizeObserver = new ResizeObserver(() => syncLayoutSize());
  resizeObserver.observe(stageWrap);
  syncLayoutSize();

  const frameLoop = (nowMs: number) => {
    rafId = requestAnimationFrame(frameLoop);
    if (exporting) return;

    const timing = perfMonitor.recordFrame(nowMs, settings.quality);
    const prevTier = stats.activeQuality;
    stats.fps = timing.fps;
    stats.frameTimeMs = timing.frameTimeMs;
    stats.activeQuality = timing.activeTier;

    const gpuMs = renderer.pollGpuTimeMs();
    if (gpuMs !== null) {
      perfMonitor.setGpuTimeMs(gpuMs);
    }
    stats.gpuTimeMs = perfMonitor.getGpuTimeMs();

    if (prevTier !== timing.activeTier) {
      syncLayoutSize();
    }

    const effectiveDt = settings.paused ? 0 : timing.dtSec * settings.animationSpeed;
    simTime += effectiveDt;

    if (!settings.paused && settings.autoCycle) {
      seasonProgress = wrap01(seasonProgress + effectiveDt / Math.max(5, settings.cycleDurationSec));
    }

    evaluateSeason(seasonProgress, seasonParams);
    const wind = windSim.sample(simTime, settings.windIntensity, seasonParams);

    const aspect = stats.internalWidth / Math.max(1, stats.internalHeight);
    const swing = swingPhysics.step(effectiveDt, simTime, wind.force, aspect);

    const qCfg = QUALITY_CONFIGS[stats.activeQuality];
    if (!settings.paused) {
      lastActiveParticles = particlePool.update(
        effectiveDt,
        simTime,
        wind.force,
        seasonParams,
        qCfg.maxParticles,
        settings.particleDensity,
        settings.firefliesEnabled
      );
    }
    stats.activeParticles = lastActiveParticles;

    renderer.renderFrame(
      simTime,
      wind.force,
      seasonParams,
      swing,
      particlePool.gpuBuffer,
      lastActiveParticles,
      stats.activeQuality,
      settings.lightingIntensity
    );

    audio.update(simTime, wind.gust, seasonParams);
    ui.updateFrame(stats, seasonParams, settings.cycleDurationSec);
    showcase.update(stats, seasonParams, wind.force);
  };

  rafId = requestAnimationFrame(frameLoop);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    audio.dispose();
    renderer.dispose();
  });
}

bootstrap();
