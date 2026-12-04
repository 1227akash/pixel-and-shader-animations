import { SCENE_LAYOUT } from '../config/sceneLayout.ts';
import { SeededRNG } from '../utils/prng.ts';

export interface BranchControlPoint {
  x: number;
  y: number;
  radius: number;
}

export interface CanopyNode {
  x: number;
  y: number;
  spread: number;
  depth: number;
}

export interface TreeMeshData {
  /** Interleaved floats: [x, y, u, v, nx, ny, branchDepth, ao] = 8 floats/vertex */
  vertices: Float32Array;
  indices: Uint16Array;
  vertexCount: number;
  indexCount: number;
  canopyNodes: CanopyNode[];
  vineAnchors: { x: number; y: number; length: number; seed: number }[];
}

export const TREE_FLOATS_PER_VERTEX = 8;

interface RibPoint {
  x: number;
  y: number;
  r: number;
}

function evalCatmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleSpline(pts: RibPoint[], subdivisions: number): RibPoint[] {
  if (pts.length < 2) return pts;
  const out: RibPoint[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const steps = i === pts.length - 2 ? subdivisions + 1 : subdivisions;
    for (let s = 0; s < steps; s++) {
      const t = s / subdivisions;
      out.push({
        x: evalCatmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: evalCatmullRom(p0.y, p1.y, p2.y, p3.y, t),
        r: Math.max(0.0018, evalCatmullRom(p0.r, p1.r, p2.r, p3.r, t)),
      });
    }
  }
  return out;
}

export function generateAncientTree(seed: number = SCENE_LAYOUT.seed): TreeMeshData {
  const rng = new SeededRNG(seed);
  const verts: number[] = [];
  const indices: number[] = [];
  const canopyNodes: CanopyNode[] = [];
  const vineAnchors: { x: number; y: number; length: number; seed: number }[] = [];

  const addRibbon = (
    controlPoints: RibPoint[],
    subdivisions: number,
    depthStart: number,
    depthEnd: number,
    aoBase: number
  ) => {
    const sampled = sampleSpline(controlPoints, subdivisions);
    if (sampled.length < 2) return;

    const baseVertex = verts.length / TREE_FLOATS_PER_VERTEX;
    let cumV = 0;

    for (let i = 0; i < sampled.length; i++) {
      const curr = sampled[i];
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];

      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;

      if (i > 0) {
        cumV += Math.hypot(curr.x - prev.x, curr.y - prev.y);
      }

      // Perpendicular normal in 2D
      const nx = -ty;
      const ny = tx;
      const t = i / (sampled.length - 1);
      const branchDepth = depthStart + (depthEnd - depthStart) * t;
      // Fork AO darkens slightly right at base attachment
      const forkAO = i < 2 ? aoBase * (0.65 + 0.35 * (i / 2)) : 1.0;

      // Left edge vertex (u = 0)
      verts.push(
        curr.x - nx * curr.r,
        curr.y - ny * curr.r,
        0,
        cumV,
        -nx,
        -ny,
        branchDepth,
        forkAO
      );
      // Right edge vertex (u = 1)
      verts.push(
        curr.x + nx * curr.r,
        curr.y + ny * curr.r,
        1,
        cumV,
        nx,
        ny,
        branchDepth,
        forkAO
      );
    }

    for (let i = 0; i < sampled.length - 1; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  };

  // Recursive twig/secondary branch generator
  const growSubBranch = (
    startX: number,
    startY: number,
    angle: number,
    length: number,
    radius: number,
    depth: number,
    maxDepth: number
  ) => {
    const segs = depth === 1 ? 4 : 3;
    const pts: RibPoint[] = [{ x: startX, y: startY, r: radius }];
    let cx = startX;
    let cy = startY;
    let ang = angle;

    for (let s = 1; s <= segs; s++) {
      const stepLen = length / segs;
      ang += rng.range(-0.24, 0.24);
      cx += Math.cos(ang) * stepLen;
      cy += Math.sin(ang) * stepLen;
      // Keep inside upper composition
      cy = Math.min(0.97, cy);
      const r = radius * Math.pow(1 - s / (segs + 0.6), 0.78);
      pts.push({ x: cx, y: cy, r });

      if (depth >= 1 && s >= 2) {
        canopyNodes.push({
          x: cx,
          y: cy,
          spread: 0.045 + r * 2.4,
          depth: Math.min(1, 0.3 + depth * 0.25),
        });
      }
    }

    addRibbon(pts, 4, 0.25 + depth * 0.2, 0.45 + depth * 0.22, 0.82);

    if (depth < maxDepth) {
      const mid = pts[Math.floor(pts.length * 0.55)];
      const end = pts[pts.length - 1];
      growSubBranch(
        mid.x,
        mid.y,
        ang + rng.range(0.32, 0.68),
        length * rng.range(0.58, 0.72),
        mid.r * 0.72,
        depth + 1,
        maxDepth
      );
      growSubBranch(
        end.x,
        end.y,
        ang + rng.range(-0.62, -0.25),
        length * rng.range(0.55, 0.70),
        end.r * 0.75,
        depth + 1,
        maxDepth
      );
    }
  };

  // 1. Gnarled buttress roots gripping the right bank
  const rootPaths: RibPoint[][] = [
    [
      { x: 0.835, y: 0.30, r: 0.036 },
      { x: 0.785, y: 0.24, r: 0.028 },
      { x: 0.732, y: 0.195, r: 0.017 },
      { x: 0.682, y: 0.168, r: 0.006 },
    ],
    [
      { x: 0.845, y: 0.28, r: 0.034 },
      { x: 0.818, y: 0.21, r: 0.025 },
      { x: 0.785, y: 0.155, r: 0.013 },
      { x: 0.748, y: 0.125, r: 0.005 },
    ],
    [
      { x: 0.865, y: 0.29, r: 0.032 },
      { x: 0.905, y: 0.22, r: 0.024 },
      { x: 0.945, y: 0.17, r: 0.014 },
      { x: 0.985, y: 0.145, r: 0.005 },
    ],
    [
      { x: 0.855, y: 0.27, r: 0.028 },
      { x: 0.865, y: 0.19, r: 0.018 },
      { x: 0.875, y: 0.135, r: 0.007 },
    ],
  ];
  for (const root of rootPaths) {
    addRibbon(root, 6, 0.0, 0.02, 0.78);
  }

  // 2. Massive main ancient trunk (right side)
  const trunk: RibPoint[] = [
    { x: 0.856, y: 0.20, r: 0.088 },
    { x: 0.846, y: 0.265, r: 0.068 },
    { x: 0.834, y: 0.355, r: 0.056 },
    { x: 0.816, y: 0.455, r: 0.050 },
    { x: 0.792, y: 0.560, r: 0.044 },
  ];
  addRibbon(trunk, 10, 0.0, 0.14, 1.0);

  // 3. Primary sweeping branches spanning upper composition
  const swingLimb: RibPoint[] = [
    { x: 0.806, y: 0.500, r: 0.034 },
    { x: 0.710, y: 0.578, r: 0.027 },
    { x: 0.590, y: 0.620, r: 0.021 },
    { x: SCENE_LAYOUT.swing.anchorX, y: SCENE_LAYOUT.swing.anchorY, r: 0.0175 },
    { x: 0.350, y: 0.610, r: 0.013 },
    { x: 0.230, y: 0.575, r: 0.0085 },
    { x: 0.135, y: 0.535, r: 0.004 },
  ];
  addRibbon(swingLimb, 10, 0.12, 0.55, 0.85);

  const upperLeftLimb: RibPoint[] = [
    { x: 0.794, y: 0.545, r: 0.034 },
    { x: 0.715, y: 0.675, r: 0.026 },
    { x: 0.585, y: 0.775, r: 0.020 },
    { x: 0.435, y: 0.815, r: 0.0145 },
    { x: 0.285, y: 0.795, r: 0.0095 },
    { x: 0.165, y: 0.735, r: 0.0045 },
  ];
  addRibbon(upperLeftLimb, 10, 0.14, 0.60, 0.88);

  const midArchLimb: RibPoint[] = [
    { x: 0.788, y: 0.535, r: 0.026 },
    { x: 0.675, y: 0.665, r: 0.019 },
    { x: 0.525, y: 0.720, r: 0.014 },
    { x: 0.380, y: 0.705, r: 0.0095 },
    { x: 0.245, y: 0.665, r: 0.005 },
  ];
  addRibbon(midArchLimb, 8, 0.16, 0.58, 0.85);

  const upperRightLimb: RibPoint[] = [
    { x: 0.805, y: 0.550, r: 0.032 },
    { x: 0.848, y: 0.680, r: 0.024 },
    { x: 0.905, y: 0.795, r: 0.017 },
    { x: 0.965, y: 0.885, r: 0.009 },
  ];
  addRibbon(upperRightLimb, 8, 0.14, 0.52, 0.88);

  const midRightLimb: RibPoint[] = [
    { x: 0.822, y: 0.460, r: 0.024 },
    { x: 0.892, y: 0.538, r: 0.017 },
    { x: 0.955, y: 0.605, r: 0.010 },
    { x: 0.998, y: 0.655, r: 0.0045 },
  ];
  addRibbon(midRightLimb, 6, 0.12, 0.48, 0.84);

  // 4. Grow recursive sub-branches off primary limbs & add canopy anchors
  const forkSpecs: { x: number; y: number; angle: number; len: number; r: number }[] = [
    // Off upperLeftLimb
    { x: 0.71, y: 0.68, angle: 1.95, len: 0.15, r: 0.012 },
    { x: 0.60, y: 0.77, angle: 2.35, len: 0.14, r: 0.011 },
    { x: 0.48, y: 0.81, angle: 2.65, len: 0.13, r: 0.0095 },
    { x: 0.35, y: 0.80, angle: 2.95, len: 0.12, r: 0.0085 },
    { x: 0.22, y: 0.76, angle: 3.30, len: 0.10, r: 0.0065 },
    // Upward crown forks
    { x: 0.74, y: 0.64, angle: 1.42, len: 0.18, r: 0.013 },
    { x: 0.64, y: 0.73, angle: 1.65, len: 0.16, r: 0.011 },
    // Off midArchLimb
    { x: 0.54, y: 0.72, angle: 2.20, len: 0.12, r: 0.0085 },
    { x: 0.39, y: 0.70, angle: 2.75, len: 0.11, r: 0.0075 },
    // Off swingLimb
    { x: 0.65, y: 0.60, angle: 2.55, len: 0.11, r: 0.009 },
    { x: 0.38, y: 0.61, angle: 2.85, len: 0.10, r: 0.0075 },
    { x: 0.25, y: 0.58, angle: 3.20, len: 0.09, r: 0.006 },
    // Off upperRightLimb
    { x: 0.85, y: 0.69, angle: 1.28, len: 0.16, r: 0.012 },
    { x: 0.89, y: 0.78, angle: 1.78, len: 0.14, r: 0.010 },
    { x: 0.92, y: 0.82, angle: 0.85, len: 0.12, r: 0.009 },
    // Off midRightLimb
    { x: 0.90, y: 0.55, angle: 0.95, len: 0.12, r: 0.009 },
  ];

  for (const f of forkSpecs) {
    growSubBranch(f.x, f.y, f.angle, f.len, f.r, 1, 3);
  }

  // Additional broad canopy volume nodes along main upper limbs
  const primaryCanopyPts = [...upperLeftLimb, ...midArchLimb, ...upperRightLimb, ...midRightLimb];
  for (const p of primaryCanopyPts) {
    canopyNodes.push({
      x: p.x,
      y: p.y + 0.02,
      spread: 0.055 + p.r * 1.5,
      depth: 0.5,
    });
  }

  // 5. Hanging vine anchors along undersides of sweeping limbs (avoiding direct swing collision)
  const vineSpots = [
    0.16, 0.20, 0.24, 0.29, 0.33, 0.37,
    0.56, 0.61, 0.66, 0.71, 0.75,
    0.86, 0.91, 0.96,
  ];
  for (let i = 0; i < vineSpots.length; i++) {
    const vx = vineSpots[i];
    // Approximate underside y of canopy arch
    const archY =
      vx < 0.78
        ? 0.54 + 0.12 * Math.sin(((vx - 0.12) / 0.68) * Math.PI)
        : 0.58 + 0.12 * (vx - 0.78);
    vineAnchors.push({
      x: vx + rng.range(-0.01, 0.01),
      y: archY + rng.range(-0.025, 0.03),
      length: rng.range(0.065, 0.175),
      seed: rng.next(),
    });
  }

  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(indices),
    vertexCount: verts.length / TREE_FLOATS_PER_VERTEX,
    indexCount: indices.length,
    canopyNodes,
    vineAnchors,
  };
}
