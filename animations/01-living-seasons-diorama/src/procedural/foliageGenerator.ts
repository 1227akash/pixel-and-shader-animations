import { SCENE_LAYOUT } from '../config/sceneLayout.ts';
import { SeededRNG } from '../utils/prng.ts';
import type { CanopyNode } from './treeGenerator.ts';

/**
 * Per-instance foliage cluster layout (8 floats per cluster):
 * [x, y, radius, depthLayer, seed, fallOrder, hueVar, sunExposure]
 */
export const FOLIAGE_FLOATS_PER_INSTANCE = 8;

export interface FoliageData {
  /** Back-layer clusters rendered behind trunk/branches */
  backBuffer: Float32Array;
  backCount: number;
  /** Mid & front-layer clusters rendered in front of branches */
  frontBuffer: Float32Array;
  frontCount: number;
  totalCount: number;
}

/**
 * Two intentional canopy openings so volumetric sunlight rays stream diagonally
 * from the sun (0.21, 0.80) toward the foreground & swing.
 */
function sunlightGapFactor(x: number, y: number): number {
  const d1 = Math.hypot((x - 0.33) * 1.4, (y - 0.67) * 1.8);
  const d2 = Math.hypot((x - 0.55) * 1.5, (y - 0.70) * 1.9);
  const g1 = Math.max(0, 1 - d1 / 0.075);
  const g2 = Math.max(0, 1 - d2 / 0.065);
  return Math.max(g1, g2);
}

export function generateFoliageClusters(
  nodes: CanopyNode[],
  targetCount = 4200,
  seed: number = SCENE_LAYOUT.seed + 101
): FoliageData {
  const rng = new SeededRNG(seed);
  const back: number[] = [];
  const front: number[] = [];

  // Distribute clusters organically around recursive canopy nodes + upper crown dome
  let placed = 0;
  let guard = 0;
  while (placed < targetCount && guard < targetCount * 4) {
    guard++;
    const node = nodes[rng.int(0, nodes.length - 1)];
    const angle = rng.range(0, Math.PI * 2);
    const dist = Math.pow(rng.next(), 0.6) * node.spread;
    const x = node.x + Math.cos(angle) * dist * 1.25;
    const y = node.y + Math.sin(angle) * dist * 0.85;

    if (x < 0.06 || x > 1.03 || y < 0.44 || y > 0.995) continue;

    // Preserve natural sunlight gaps for volumetric god rays
    const gap = sunlightGapFactor(x, y);
    if (gap > 0.45 && rng.chance(gap * 0.85)) continue;

    // 0 = deep back, 1 = mid, 2 = bright sunlit crown
    const roll = rng.next();
    const depthLayer = roll < 0.34 ? 0 : roll < 0.72 ? 1 : 2;
    const radius =
      depthLayer === 0
        ? rng.range(0.015, 0.028)
        : depthLayer === 1
          ? rng.range(0.013, 0.025)
          : rng.range(0.011, 0.022);

    // Sun exposure increases toward upper-left & top crown
    const sunDir = Math.max(0, 1 - Math.hypot((x - 0.32) * 0.8, (y - 0.88) * 1.1));
    const sunExposure = Math.min(1, 0.25 + depthLayer * 0.25 + sunDir * 0.45 + rng.range(-0.1, 0.1));

    // Fall order determines when leaf cluster drops in Autumn (outer/top leaves fall slightly differently)
    const fallOrder = Math.min(1, Math.max(0, rng.range(0.02, 0.98)));
    const hueVar = rng.next();
    const leafSeed = rng.next();

    const target = depthLayer === 0 ? back : front;
    target.push(x, y, radius, depthLayer, leafSeed, fallOrder, hueVar, sunExposure);
    placed++;
  }

  return {
    backBuffer: new Float32Array(back),
    backCount: back.length / FOLIAGE_FLOATS_PER_INSTANCE,
    frontBuffer: new Float32Array(front),
    frontCount: front.length / FOLIAGE_FLOATS_PER_INSTANCE,
    totalCount: placed,
  };
}
