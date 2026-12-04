import { SCENE_LAYOUT, getShorelineY } from '../config/sceneLayout.ts';
import { SeededRNG } from '../utils/prng.ts';

/**
 * Per-instance grass/flower/reed data (7 floats):
 * [x, y, height, width, seed, flowerHue, type(0=grass, 1=flower, 2=reed)]
 */
export const GRASS_FLOATS_PER_INSTANCE = 7;

export interface GrassMeshData {
  instances: Float32Array;
  count: number;
}

export function generateForegroundGrass(
  maxInstances = 2800,
  seed: number = SCENE_LAYOUT.seed + 303
): GrassMeshData {
  const rng = new SeededRNG(seed);
  const data: number[] = [];

  for (let i = 0; i < maxInstances; i++) {
    const x = rng.range(0.005, 0.995);
    const shore = getShorelineY(x);
    // Concentrate slightly denser near shoreline & under tree roots, while covering whole foreground
    const yNorm = Math.pow(rng.next(), 0.85);
    const y = yNorm * (shore - 0.004);

    // Determine type: shoreline reeds near edge, wildflowers scattered across sunny meadow, grass everywhere
    const nearShore = y > shore - 0.028 && x < 0.72;
    let kind = 0; // grass
    if (nearShore && rng.chance(0.26)) {
      kind = 2; // reed
    } else if (!nearShore && rng.chance(0.14)) {
      kind = 1; // wildflower tuft
    }

    // Perspective scaling: blades closer to bottom are taller
    const perspective = 1.35 - 0.55 * (y / Math.max(0.1, shore));
    const height =
      kind === 2
        ? rng.range(0.024, 0.044) * perspective
        : rng.range(0.014, 0.032) * perspective;
    const width = kind === 2 ? 0.0022 : rng.range(0.0022, 0.0038) * perspective;

    data.push(x, y, height, width, rng.next(), rng.next(), kind);
  }

  // Sort back-to-front (highest y first -> lowest y last) for crisp natural overlap
  const tuples: number[][] = [];
  for (let i = 0; i < data.length; i += GRASS_FLOATS_PER_INSTANCE) {
    tuples.push(data.slice(i, i + GRASS_FLOATS_PER_INSTANCE));
  }
  tuples.sort((a, b) => b[1] - a[1]);

  const flat = new Float32Array(tuples.length * GRASS_FLOATS_PER_INSTANCE);
  for (let i = 0; i < tuples.length; i++) {
    flat.set(tuples[i], i * GRASS_FLOATS_PER_INSTANCE);
  }

  return {
    instances: flat,
    count: tuples.length,
  };
}
