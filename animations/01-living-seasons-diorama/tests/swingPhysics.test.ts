import { describe, expect, it } from 'vitest';
import { SCENE_LAYOUT } from '../src/config/sceneLayout.ts';
import { SwingPhysics } from '../src/simulation/swingPhysics.ts';
import { computeBranchSway } from '../src/simulation/wind.ts';

describe('Wooden Swing Physics', () => {
  it('stays anchored to the animated supporting branch at all times', () => {
    const swing = new SwingPhysics();
    for (let i = 1; i <= 240; i++) {
      const t = i / 120;
      const windForce = Math.sin(t * 1.2) * 1.4;
      const state = swing.step(1 / 120, t, windForce, 16 / 9);
      const sway = computeBranchSway(SCENE_LAYOUT.swing.anchorX, SCENE_LAYOUT.swing.anchorY, t, windForce);

      expect(state.anchorX).toBeCloseTo(SCENE_LAYOUT.swing.anchorX + sway.dx, 6);
      expect(state.anchorY).toBeCloseTo(SCENE_LAYOUT.swing.anchorY + sway.dy, 6);
      expect(Math.abs(state.angle)).toBeLessThanOrEqual(0.52);
    }
  });

  it('produces consistent frame-rate-independent motion across 60 Hz and 144 Hz', () => {
    const sim60 = new SwingPhysics();
    const sim144 = new SwingPhysics();

    for (let i = 1; i <= 120; i++) {
      sim60.step(1 / 60, i / 60, 0.85, 16 / 9);
    }
    for (let i = 1; i <= 288; i++) {
      sim144.step(1 / 144, i / 144, 0.85, 16 / 9);
    }

    expect(Math.abs(sim60.getState().angle - sim144.getState().angle)).toBeLessThan(0.02);
  });
});
