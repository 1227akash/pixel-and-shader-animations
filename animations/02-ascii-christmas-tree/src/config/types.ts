export const TIMELINE = {
  buildStart: 1.2,
  buildEnd: 4.8,
  garlandStart: 4.6,
  garlandEnd: 6.8,
  baublesStart: 6.5,
  baublesEnd: 8.4,
  lightsStart: 8.2,
  lightsEnd: 10.0,
  presentsStart: 9.8,
  presentsEnd: 11.8,
  starStart: 11.8,
  messageStart: 13.8,
} as const;

export const TREE_BOUNDS = {
  y0: -0.42, // base of lowest pine branches (leaves room for trunk & presents)
  y1: 0.74,  // pine tree tip
  groundY: -0.80,
} as const;

export const enum PointKind {
  Needle = 0,
  InnerCore = 1,
  Trunk = 2,
  Garland = 3,
  Bauble = 4,
  FairyLight = 5,
  Present = 6,
}

export interface PointCloud {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  r: Uint8Array;
  g: Uint8Array;
  b: Uint8Array;
  kind: Uint8Array;
  growTime: Float32Array;
  phase: Float32Array;
  charIndex: Uint8Array;
}

export interface SnowField {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  vy: Float32Array;
  phase: Float32Array;
  charIndex: Uint8Array;
}

export interface FrameMetrics {
  timeSec: number;
  rotationDeg: number;
  lettersCount: number;
  fps: number;
  frameTimeMs: number;
}
