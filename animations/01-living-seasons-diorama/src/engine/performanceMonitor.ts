import type { QualityPreset } from '../config/types.ts';

const TIERS: Exclude<QualityPreset, 'auto'>[] = ['performance', 'balanced', 'high', 'ultra'];

export class PerformanceMonitor {
  private readonly frameTimes = new Float32Array(60);
  private writeIdx = 0;
  private filled = 0;
  private lastTimestamp = 0;
  private lastAdaptTime = 0;

  private activeAutoTier: Exclude<QualityPreset, 'auto'> = 'high';
  private gpuTimeMs: number | null = null;

  reset(): void {
    this.frameTimes.fill(0);
    this.writeIdx = 0;
    this.filled = 0;
    this.lastTimestamp = 0;
    this.lastAdaptTime = 0;
  }

  recordFrame(nowMs: number, requestedQuality: QualityPreset): {
    dtSec: number;
    fps: number;
    frameTimeMs: number;
    activeTier: Exclude<QualityPreset, 'auto'>;
  } {
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = nowMs;
      this.lastAdaptTime = nowMs;
      return {
        dtSec: 1 / 120,
        fps: 0,
        frameTimeMs: 0,
        activeTier: requestedQuality === 'auto' ? this.activeAutoTier : requestedQuality,
      };
    }

    const deltaMs = nowMs - this.lastTimestamp;
    this.lastTimestamp = nowMs;

    // Ignore tab-hidden spikes for FPS averaging, clamp dt cleanly
    if (deltaMs > 0 && deltaMs < 250) {
      this.frameTimes[this.writeIdx] = deltaMs;
      this.writeIdx = (this.writeIdx + 1) % this.frameTimes.length;
      if (this.filled < this.frameTimes.length) this.filled++;
    }

    let sum = 0;
    for (let i = 0; i < this.filled; i++) {
      sum += this.frameTimes[i];
    }
    const avgMs = this.filled > 0 ? sum / this.filled : 8.33;
    const fps = avgMs > 0.01 ? 1000 / avgMs : 0;

    // Automatic quality scaling with 2.0s hysteresis targeting 120 FPS (8.33ms budget)
    if (requestedQuality === 'auto' && this.filled >= 30 && nowMs - this.lastAdaptTime > 2000) {
      const idx = TIERS.indexOf(this.activeAutoTier);
      if (avgMs > 11.0 && idx > 0) {
        this.activeAutoTier = TIERS[idx - 1];
        this.lastAdaptTime = nowMs;
      } else if (avgMs < 6.4 && idx < TIERS.length - 1) {
        this.activeAutoTier = TIERS[idx + 1];
        this.lastAdaptTime = nowMs;
      }
    }

    const activeTier = requestedQuality === 'auto' ? this.activeAutoTier : requestedQuality;
    return {
      dtSec: Math.min(0.05, Math.max(0, deltaMs / 1000)),
      fps,
      frameTimeMs: avgMs,
      activeTier,
    };
  }

  setGpuTimeMs(ms: number | null): void {
    this.gpuTimeMs = ms;
  }

  getGpuTimeMs(): number | null {
    return this.gpuTimeMs;
  }

  getActiveAutoTier(): Exclude<QualityPreset, 'auto'> {
    return this.activeAutoTier;
  }
}
