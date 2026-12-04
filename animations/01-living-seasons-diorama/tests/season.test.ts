import { describe, expect, it } from 'vitest';
import { createSeasonParams, evaluateSeason } from '../src/simulation/season.ts';

describe('Continuous Seasonal Transition System', () => {
  it('maps 120s cycle quarters cleanly to spring, summer, autumn, winter', () => {
    expect(evaluateSeason(0.05).seasonName).toBe('spring');
    expect(evaluateSeason(0.35).seasonName).toBe('summer');
    expect(evaluateSeason(0.60).seasonName).toBe('autumn');
    expect(evaluateSeason(0.85).seasonName).toBe('winter');
  });

  it('wraps seamlessly from winter (0.9999) back to spring (0.0001) without jumps', () => {
    const before = evaluateSeason(0.9999);
    const exact = evaluateSeason(0.0);
    const wrapped = evaluateSeason(1.0);
    const after = evaluateSeason(0.0001);

    expect(Math.abs(before.snowCover - after.snowCover)).toBeLessThan(0.005);
    expect(Math.abs(before.foliageDensity - after.foliageDensity)).toBeLessThan(0.005);
    expect(Math.abs(before.sunIntensity - after.sunIntensity)).toBeLessThan(0.005);
    expect(exact.snowCover).toBeCloseTo(wrapped.snowCover, 6);
    expect(exact.palette.skyTop[0]).toBeCloseTo(wrapped.palette.skyTop[0], 6);
  });

  it('normalizes season weights to 1.0 across the full cycle', () => {
    const out = createSeasonParams();
    for (let i = 0; i <= 100; i++) {
      const s = evaluateSeason(i / 100, out);
      const sum = s.springWeight + s.summerWeight + s.autumnWeight + s.winterWeight;
      expect(sum).toBeCloseTo(1.0, 5);
    }
  });
});
