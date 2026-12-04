import { describe, expect, it } from 'vitest';
import { PerformanceMonitor } from '../src/engine/performanceMonitor.ts';

describe('120 FPS Performance Monitor & Auto Quality Scaler', () => {
  it('measures real FPS accurately from frame deltas', () => {
    const mon = new PerformanceMonitor();
    let t = 1000;
    let lastFps = 0;
    for (let i = 0; i < 40; i++) {
      t += 8.3333;
      lastFps = mon.recordFrame(t, 'high').fps;
    }
    expect(lastFps).toBeGreaterThan(118);
    expect(lastFps).toBeLessThan(122);
  });

  it('automatically scales quality tier down when frame budget exceeds 11ms', () => {
    const mon = new PerformanceMonitor();
    let t = 1000;
    let tier = 'high';
    for (let i = 0; i < 160; i++) {
      t += 16.6; // ~60 FPS -> exceeds 11ms budget
      tier = mon.recordFrame(t, 'auto').activeTier;
    }
    expect(tier).toBe('balanced');
  });
});
