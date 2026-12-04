/**
 * Shared scene geometry & layout constants in normalized coordinates:
 * x: 0 (left) -> 1 (right)
 * y: 0 (bottom) -> 1 (top)
 */
export const SCENE_LAYOUT = {
  seed: 42197,
  sun: {
    x: 0.21,
    y: 0.80,
  },
  lake: {
    farShoreY: 0.388,
    rightEdgeX: 0.69,
  },
  tree: {
    baseX: 0.845,
    baseY: 0.245,
    trunkTopX: 0.788,
    trunkTopY: 0.565,
  },
  swing: {
    anchorX: 0.468,
    anchorY: 0.630,
    ropeSpacing: 0.044,
    ropeLength: 0.270,
    seatHalfWidth: 0.032,
  },
} as const;

/**
 * Exact shared shoreline profile separating lake (above) from foreground bank (below).
 * Must stay synchronized with terrain.glsl.ts and water.glsl.ts.
 */
export function getShorelineY(x: number): number {
  const clampX = Math.max(0, Math.min(1, x));
  const baseSlope = 0.195 + 0.088 * Math.pow(clampX, 1.35);
  const gentleUndulation =
    0.011 * Math.sin(clampX * 9.5 + 0.4) +
    0.006 * Math.cos(clampX * 19.0 - 0.8);
  const rootMound =
    0.068 * Math.exp(-Math.pow((clampX - 0.84) / 0.18, 2));
  return baseSlope + gentleUndulation + rootMound;
}
