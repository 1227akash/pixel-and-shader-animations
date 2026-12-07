import type { SeasonParams } from '../config/types.ts';

export interface WindSample {
  /** Signed horizontal wind strength (negative = blowing left, positive = blowing right) */
  force: number;
  /** Non-negative gust magnitude [0..2.5] */
  gust: number;
  /** High-frequency flutter phase */
  turbulence: number;
}

/**
 * Deterministic multi-octave wind field driven by simulation time,
 * user wind multiplier, and current seasonal character.
 */
export class WindSimulation {
  private readonly out: WindSample = { force: 0, gust: 0, turbulence: 0 };

  sample(simTime: number, windMultiplier: number, season: SeasonParams): WindSample {
    // Seasonal wind bias: calmest in Summer, crisp gusts in Autumn & Winter
    const seasonWind =
      0.72 * season.springWeight +
      0.62 * season.summerWeight +
      1.18 * season.autumnWeight +
      1.05 * season.winterWeight;

    const scale = windMultiplier * seasonWind;

    // Periodic & non-repeating multi-frequency gust waves (smooth across all t)
    const primary = Math.sin(simTime * 0.42) * 0.55 + Math.sin(simTime * 0.17 + 1.3) * 0.45;
    const gustWave = Math.max(0, Math.sin(simTime * 0.29 - 0.5) * Math.cos(simTime * 0.11 + 2.1));
    const micro = Math.sin(simTime * 1.9 + 0.7) * 0.18 + Math.cos(simTime * 3.1) * 0.08;

    // Gentle dominant breeze from right-to-left or oscillating softly across the lake
    const rawForce = (primary * 0.65 + gustWave * 0.55 + micro - 0.12) * scale;
    this.out.force = rawForce;
    this.out.gust = Math.min(2.5, Math.abs(rawForce) + gustWave * scale * 0.6);
    this.out.turbulence = micro * scale;
    return this.out;
  }
}

/**
 * Exact shared tree-branch sway displacement at a normalized anchor point,
 * used by both bark vertex shader (replicated in GLSL) and SwingPhysics so
 * the wooden swing stays locked to the supporting branch at all times.
 */
export function computeBranchSway(
  x: number,
  y: number,
  simTime: number,
  windForce: number,
  branchFlexibility = 0.26
): { dx: number; dy: number } {
  const heightFactor = Math.max(0, y - 0.24);
  const lateralReach = Math.max(0, 0.85 - x);
  const swayAmp = branchFlexibility * heightFactor * (0.35 + lateralReach * 0.9);
  const phase = simTime * 1.35 + x * 4.2 + y * 2.1;
  const dx = (windForce * 0.012 + Math.sin(phase) * 0.0045 * (0.5 + Math.abs(windForce))) * swayAmp;
  const dy = Math.cos(phase * 1.3) * 0.002 * swayAmp;
  return { dx, dy };
}
