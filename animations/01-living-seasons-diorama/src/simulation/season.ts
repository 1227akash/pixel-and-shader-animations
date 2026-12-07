import { SEASON_KEYFRAMES } from '../config/seasons.ts';
import type { RGB, SeasonName, SeasonPalette, SeasonParams } from '../config/types.ts';
import { lerp, lerpRGB, smootherstep, wrap01 } from '../utils/math.ts';

function clonePalette(p: SeasonPalette): SeasonPalette {
  return {
    skyTop: [...p.skyTop],
    skyMid: [...p.skyMid],
    skyHorizon: [...p.skyHorizon],
    sunColor: [...p.sunColor],
    cloudLit: [...p.cloudLit],
    cloudShade: [...p.cloudShade],
    mountainFar: [...p.mountainFar],
    mountainMid: [...p.mountainMid],
    distantForest: [...p.distantForest],
    fogColor: [...p.fogColor],
    waterDeep: [...p.waterDeep],
    waterShallow: [...p.waterShallow],
    waterHighlight: [...p.waterHighlight],
    barkLight: [...p.barkLight],
    barkMid: [...p.barkMid],
    barkDark: [...p.barkDark],
    leafHighlight: [...p.leafHighlight],
    leafMid: [...p.leafMid],
    leafShadow: [...p.leafShadow],
    leafAlt: [...p.leafAlt],
    grassTip: [...p.grassTip],
    grassMid: [...p.grassMid],
    grassShadow: [...p.grassShadow],
    soilColor: [...p.soilColor],
    snowColor: [...p.snowColor],
    snowShadow: [...p.snowShadow],
    sunbeamColor: [...p.sunbeamColor],
    ambientTint: [...p.ambientTint],
  };
}

const PALETTE_KEYS = Object.keys(SEASON_KEYFRAMES[0].palette) as (keyof SeasonPalette)[];

export function createSeasonParams(): SeasonParams {
  return {
    seasonIndex: 0,
    seasonName: 'spring',
    progress: 0,
    springWeight: 1,
    summerWeight: 0,
    autumnWeight: 0,
    winterWeight: 0,
    foliageGrowth: 0.78,
    foliageDensity: 0.74,
    autumnShift: 0,
    flowerBloom: 1,
    fallenLeafCover: 0,
    snowCover: 0,
    snowMelt: 0,
    shoreIce: 0,
    sunIntensity: 1,
    fogDensity: 0.2,
    shadowSoftness: 0.4,
    waterChoppiness: 0.45,
    colorTemperature: 0,
    palette: clonePalette(SEASON_KEYFRAMES[0].palette),
  };
}

/**
 * Evaluates continuous seasonal parameters at normalized progress in [0, 1).
 * Keyframe centers are at 0.125 (Spring), 0.375 (Summer), 0.625 (Autumn), 0.875 (Winter)
 * so transitions blend seamlessly across boundaries including Winter -> Spring.
 * Zero heap allocations when `out` is reused.
 */
export function evaluateSeason(progressInput: number, out?: SeasonParams): SeasonParams {
  const target = out ?? createSeasonParams();
  const progress = wrap01(progressInput);

  // Quarter names map strictly to the 0-30s / 30-60s / 60-90s / 90-120s quarters
  const quarterNames: readonly SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];
  const quarterIdx = Math.floor(progress * 4) % 4;
  target.seasonName = quarterNames[quarterIdx];
  target.progress = progress;
  target.seasonIndex = progress * 4;

  // Shifted coordinate where 0.0 = Spring center (0.125), 1.0 = Summer center (0.375), etc.
  const shifted = wrap01(progress - 0.125) * 4;
  const idxA = Math.floor(shifted) % 4;
  const idxB = (idxA + 1) % 4;
  const frac = shifted - Math.floor(shifted);
  const t = smootherstep(frac);

  const a = SEASON_KEYFRAMES[idxA];
  const b = SEASON_KEYFRAMES[idxB];

  // Continuous per-season weights
  target.springWeight = (idxA === 0 ? 1 - t : idxB === 0 ? t : 0);
  target.summerWeight = (idxA === 1 ? 1 - t : idxB === 1 ? t : 0);
  target.autumnWeight = (idxA === 2 ? 1 - t : idxB === 2 ? t : 0);
  target.winterWeight = (idxA === 3 ? 1 - t : idxB === 3 ? t : 0);

  target.foliageGrowth = lerp(a.foliageGrowth, b.foliageGrowth, t);
  target.foliageDensity = lerp(a.foliageDensity, b.foliageDensity, t);
  target.autumnShift = lerp(a.autumnShift, b.autumnShift, t);
  target.flowerBloom = lerp(a.flowerBloom, b.flowerBloom, t);
  target.fallenLeafCover = lerp(a.fallenLeafCover, b.fallenLeafCover, t);
  target.snowCover = lerp(a.snowCover, b.snowCover, t);
  target.snowMelt = lerp(a.snowMelt, b.snowMelt, t);
  target.shoreIce = lerp(a.shoreIce, b.shoreIce, t);
  target.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  target.fogDensity = lerp(a.fogDensity, b.fogDensity, t);
  target.shadowSoftness = lerp(a.shadowSoftness, b.shadowSoftness, t);
  target.waterChoppiness = lerp(a.waterChoppiness, b.waterChoppiness, t);
  target.colorTemperature = lerp(a.colorTemperature, b.colorTemperature, t);

  for (let i = 0; i < PALETTE_KEYS.length; i++) {
    const key = PALETTE_KEYS[i];
    lerpRGB(target.palette[key] as RGB, a.palette[key], b.palette[key], t);
  }

  return target;
}
