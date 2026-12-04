import { PointKind, TIMELINE, TREE_BOUNDS, type PointCloud, type SnowField } from '../config/types.ts';
import { SeededRNG } from '../utils/prng.ts';

/**
 * Shared ASCII glyph table matching the font atlas index order.
 * Index 0 is space (' ').
 */
export const ASCII_GLYPHS = ' .,:;~=+*#%@oO^v/|\\-[]{}()ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const GLYPH_SPACE = 0;

export function glyphIndexOf(ch: string): number {
  const idx = ASCII_GLYPHS.indexOf(ch);
  return idx >= 0 ? idx : 1;
}

const TAU = Math.PI * 2;

function envelope(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  // Tapered pine silhouette with subtle layered tier scalloping
  const cone = Math.pow(1 - clamped, 0.92);
  const tier = 1 + 0.09 * Math.sin(clamped * Math.PI * 11);
  return Math.max(0.03, cone * 0.62 * tier);
}

function growTimeForY(y: number, tStart: number, tEnd: number): number {
  const u = Math.max(0, Math.min(1, (y - TREE_BOUNDS.y0) / (TREE_BOUNDS.y1 - TREE_BOUNDS.y0)));
  return tStart + u * (tEnd - tStart);
}

function fibonacciSphere(n: number): { x: number; y: number; z: number }[] {
  const pts: { x: number; y: number; z: number }[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / Math.max(1, n - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
    });
  }
  return pts;
}

export function buildChristmasScene(seed = 20251225): { tree: PointCloud; snow: SnowField } {
  const rng = new SeededRNG(seed);

  const px: number[] = [];
  const py: number[] = [];
  const pz: number[] = [];
  const pr: number[] = [];
  const pg: number[] = [];
  const pb: number[] = [];
  const pkind: number[] = [];
  const pgrow: number[] = [];
  const pphase: number[] = [];
  const pchar: number[] = [];

  const pushPoint = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    kind: PointKind,
    grow: number,
    phase: number,
    ch: string
  ) => {
    px.push(x);
    py.push(y);
    pz.push(z);
    pr.push(Math.max(0, Math.min(255, Math.round(r * 255))));
    pg.push(Math.max(0, Math.min(255, Math.round(g * 255))));
    pb.push(Math.max(0, Math.min(255, Math.round(b * 255))));
    pkind.push(kind);
    pgrow.push(grow);
    pphase.push(phase);
    pchar.push(glyphIndexOf(ch));
  };

  const tips: { x: number; y: number; z: number }[] = [];

  // 1. Whorls of drooping pine branches (bottom -> tip), with frosted snow tips
  const yLevels = 30;
  const needleChars = ['*', '+', '^', '#', ':', ';', '='];
  for (let li = 0; li < yLevels; li++) {
    const y = TREE_BOUNDS.y0 + 0.02 + (li / (yLevels - 1)) * (TREE_BOUNDS.y1 - TREE_BOUNDS.y0 - 0.06);
    const u = (y - TREE_BOUNDS.y0) / (TREE_BOUNDS.y1 - TREE_BOUNDS.y0);
    const R = envelope(u) + 0.05;
    const nb = Math.max(5, Math.floor(7 + 15 * (1 - u)));

    for (let b = 0; b < nb; b++) {
      const a = TAU * (b + 0.5 * rng.next()) / nb + li * 0.77;
      const L = R * rng.range(0.86, 1.06);
      const nCount = Math.floor(32 + 190 * L);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sideX = -sa;
      const sideZ = ca;

      for (let k = 0; k < nCount; k++) {
        const s = Math.pow(rng.next(), 0.65); // 0=trunk -> 1=branch tip
        const spread = (0.015 + 0.058 * s) * rng.normal(0, 1);
        const bx = ca * (L * s) + sideX * spread;
        const bz = sa * (L * s) + sideZ * spread;
        const by = y + 0.05 * s - 0.20 * s * s + 0.012 * rng.normal(0, 1);

        const isSnow = s > 0.48 && rng.next() < (s - 0.48) * 0.72;
        let rr: number, gg: number, bb: number;
        if (isSnow) {
          rr = 0.92;
          gg = 0.96;
          bb = 1.0;
        } else {
          rr = Math.max(0.08, 0.14 + rng.normal(0, 0.04));
          gg = Math.min(0.95, 0.48 + 0.40 * s + rng.normal(0, 0.08));
          bb = Math.max(0.10, 0.18 + rng.normal(0, 0.05));
        }

        const ch = isSnow ? '*' : needleChars[Math.floor(rng.next() * needleChars.length)];
        pushPoint(
          bx,
          by,
          bz,
          rr,
          gg,
          bb,
          PointKind.Needle,
          growTimeForY(by, TIMELINE.buildStart, TIMELINE.buildEnd),
          rng.range(0, TAU),
          ch
        );
      }

      const tipX = ca * L;
      const tipY = y + 0.05 - 0.20;
      const tipZ = sa * L;
      tips.push({ x: tipX, y: tipY, z: tipZ });
    }
  }

  // 2. Dark inner pine core so background snow does not shine through the silhouette
  const coreCount = 3200;
  for (let i = 0; i < coreCount; i++) {
    const y = TREE_BOUNDS.y0 + 0.08 + (TREE_BOUNDS.y1 - 0.08 - (TREE_BOUNDS.y0 + 0.08)) * rng.next();
    const u = (y - TREE_BOUNDS.y0) / (TREE_BOUNDS.y1 - TREE_BOUNDS.y0);
    const phi = rng.range(0, TAU);
    const r = 0.62 * envelope(u) * Math.sqrt(rng.next());
    pushPoint(
      Math.cos(phi) * r,
      y,
      Math.sin(phi) * r,
      0.06,
      0.22,
      0.10,
      PointKind.InnerCore,
      growTimeForY(y, TIMELINE.buildStart, TIMELINE.buildEnd),
      0,
      '.'
    );
  }

  // 3. Textured tree trunk
  const trunkCount = 750;
  for (let i = 0; i < trunkCount; i++) {
    const y = TREE_BOUNDS.groundY + rng.next() * (TREE_BOUNDS.y0 + 0.12 - TREE_BOUNDS.groundY);
    const phi = rng.range(0, TAU);
    const radius = 0.075 + 0.015 * Math.sin(y * 18);
    const bark = 0.72 + 0.28 * Math.sin(phi * 6 + y * 28);
    pushPoint(
      Math.cos(phi) * radius,
      y,
      Math.sin(phi) * radius,
      0.42 * bark,
      0.26 * bark,
      0.14 * bark,
      PointKind.Trunk,
      TIMELINE.buildStart,
      0,
      Math.abs(Math.sin(phi * 3)) > 0.5 ? '#' : '|'
    );
  }

  // 4. Gold tinsel garland spiraling 3.4 turns with drooping swags
  const garlandCount = 1900;
  const turns = 3.4;
  for (let i = 0; i < garlandCount; i++) {
    const u = i / (garlandCount - 1);
    const ygBase = TREE_BOUNDS.y0 + 0.14 + (TREE_BOUNDS.y1 - TREE_BOUNDS.y0 - 0.42) * u;
    const ang = TAU * turns * u;
    const swag = -0.068 * Math.abs(Math.sin(ang * 2.5));
    const r = (envelope(u) + 0.075) * 0.96;
    const gx = Math.cos(ang) * r + rng.normal(0, 0.01);
    const gy = ygBase + swag + rng.normal(0, 0.009);
    const gz = Math.sin(ang) * r + rng.normal(0, 0.01);
    const tGrow = TIMELINE.garlandStart + u * (TIMELINE.garlandEnd - TIMELINE.garlandStart);
    const shimmer = rng.next();
    pushPoint(
      gx,
      gy,
      gz,
      shimmer > 0.35 ? 1.0 : 0.92,
      shimmer > 0.35 ? 0.84 : 0.72,
      shimmer > 0.35 ? 0.32 : 0.18,
      PointKind.Garland,
      tGrow,
      rng.range(0, TAU),
      shimmer > 0.5 ? '~' : '*'
    );
  }

  // 5. Spherical baubles (mostly crimson red, plus gold & silver)
  const spherePts = fibonacciSphere(14);
  const baubleCount = 34;
  for (let k = 0; k < baubleCount; k++) {
    const u = (k + rng.next() * 0.6) / baubleCount;
    const y = TREE_BOUNDS.y0 + 0.08 + u * (TREE_BOUNDS.y1 - TREE_BOUNDS.y0 - 0.35);
    const a = k * 2.39996 + rng.range(-0.35, 0.35);
    const r = envelope(u) + 0.035;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const rad = 0.048 + 0.025 * (1 - u);

    const roll = rng.next();
    const col: [number, number, number] =
      roll < 0.56 ? [0.96, 0.16, 0.18] : roll < 0.80 ? [1.0, 0.82, 0.24] : [0.85, 0.92, 1.0];
    const tGrow = TIMELINE.baublesStart + u * (TIMELINE.baublesEnd - TIMELINE.baublesStart);

    for (const sp of spherePts) {
      const shade = 0.65 + 0.35 * Math.max(0, sp.y * 0.7 - sp.x * 0.4);
      pushPoint(
        cx + sp.x * rad,
        y + sp.y * rad,
        cz + sp.z * rad,
        col[0] * shade,
        col[1] * shade,
        col[2] * shade,
        PointKind.Bauble,
        tGrow,
        rng.range(0, TAU),
        sp.y > 0.45 ? 'o' : 'O'
      );
    }
  }

  // 6. Twinkling fairy lights along outer branch tips
  const lightPalette: [number, number, number][] = [
    [1.0, 0.84, 0.40], // warm white-gold
    [1.0, 0.32, 0.28], // festive red
    [0.32, 0.94, 0.55], // emerald
    [0.42, 0.82, 1.0], // icy blue
  ];
  for (let i = 0; i < tips.length; i++) {
    if (rng.next() > 0.68) continue;
    const tip = tips[i];
    const col = rng.next() < 0.72 ? lightPalette[0] : lightPalette[rng.int(1, lightPalette.length - 1)];
    const u = Math.max(0, Math.min(1, (tip.y - TREE_BOUNDS.y0) / (TREE_BOUNDS.y1 - TREE_BOUNDS.y0)));
    const tGrow = TIMELINE.lightsStart + u * (TIMELINE.lightsEnd - TIMELINE.lightsStart);
    pushPoint(
      tip.x * 1.02,
      tip.y,
      tip.z * 1.02,
      col[0],
      col[1],
      col[2],
      PointKind.FairyLight,
      tGrow,
      rng.range(0, TAU),
      '*'
    );
  }

  // 7. Wrapped 3D gift boxes with crossed ribbons & bow around trunk base
  const giftSpecs: { x: number; z: number; w: number; d: number; h: number; rot: number; box: [number, number, number]; rib: [number, number, number] }[] = [
    { x: -0.36, z: 0.22, w: 0.25, d: 0.22, h: 0.23, rot: 0.35, box: [0.94, 0.16, 0.22], rib: [1.0, 0.86, 0.28] },
    { x: 0.34, z: 0.24, w: 0.27, d: 0.22, h: 0.21, rot: -0.42, box: [0.18, 0.74, 0.38], rib: [0.98, 0.22, 0.24] },
    { x: -0.10, z: 0.38, w: 0.20, d: 0.18, h: 0.17, rot: 0.18, box: [0.24, 0.54, 0.98], rib: [1.0, 0.88, 0.36] },
    { x: 0.24, z: -0.28, w: 0.23, d: 0.20, h: 0.24, rot: 0.62, box: [0.98, 0.76, 0.22], rib: [0.96, 0.18, 0.22] },
    { x: -0.30, z: -0.26, w: 0.22, d: 0.19, h: 0.18, rot: -0.55, box: [0.22, 0.78, 0.42], rib: [1.0, 0.88, 0.32] },
  ];

  for (let gi = 0; gi < giftSpecs.length; gi++) {
    const g = giftSpecs[gi];
    const cr = Math.cos(g.rot);
    const sr = Math.sin(g.rot);
    const tGrow = TIMELINE.presentsStart + (gi / giftSpecs.length) * (TIMELINE.presentsEnd - TIMELINE.presentsStart);
    const ptsPerBox = 420;

    for (let k = 0; k < ptsPerBox; k++) {
      // Sample cube faces
      const face = rng.int(0, 4); // 0..3 sides, 4=top lid
      let lx = rng.range(-0.5, 0.5) * g.w;
      let lz = rng.range(-0.5, 0.5) * g.d;
      let ly = rng.range(0, 1) * g.h;
      if (face === 0) lx = -0.5 * g.w;
      else if (face === 1) lx = 0.5 * g.w;
      else if (face === 2) lz = -0.5 * g.d;
      else if (face === 3) lz = 0.5 * g.d;
      else ly = g.h;

      const isRibbon = Math.abs(lx) < g.w * 0.14 || Math.abs(lz) < g.d * 0.14;
      const col = isRibbon ? g.rib : g.box;

      const wx = g.x + lx * cr - lz * sr;
      const wz = g.z + lx * sr + lz * cr;
      const wy = TREE_BOUNDS.groundY + ly;

      pushPoint(wx, wy, wz, col[0], col[1], col[2], PointKind.Present, tGrow, 0, isRibbon ? '+' : '#');
    }

    // Top bow loop
    for (let b = 0; b < 32; b++) {
      const ba = (b / 32) * TAU;
      const bx = g.x + Math.cos(ba) * 0.045;
      const bz = g.z + Math.sin(ba * 2) * 0.025;
      const by = TREE_BOUNDS.groundY + g.h + 0.025 + Math.abs(Math.sin(ba)) * 0.025;
      pushPoint(bx, by, bz, g.rib[0], g.rib[1], g.rib[2], PointKind.Present, tGrow, 0, '*');
    }
  }

  // 8. Snowfall field across 3D sky volume
  const snowCount = 340;
  const sx = new Float32Array(snowCount);
  const sy = new Float32Array(snowCount);
  const sz = new Float32Array(snowCount);
  const svy = new Float32Array(snowCount);
  const sphase = new Float32Array(snowCount);
  const schar = new Uint8Array(snowCount);
  const snowChars = ['.', '*', '+', ':'];
  for (let i = 0; i < snowCount; i++) {
    sx[i] = rng.range(-1.8, 1.8);
    sy[i] = rng.range(-1.25, 1.25);
    sz[i] = rng.range(-1.4, 1.4);
    svy[i] = rng.range(0.16, 0.34);
    sphase[i] = rng.range(0, TAU);
    schar[i] = glyphIndexOf(snowChars[i % snowChars.length]);
  }

  return {
    tree: {
      count: px.length,
      x: new Float32Array(px),
      y: new Float32Array(py),
      z: new Float32Array(pz),
      r: new Uint8Array(pr),
      g: new Uint8Array(pg),
      b: new Uint8Array(pb),
      kind: new Uint8Array(pkind),
      growTime: new Float32Array(pgrow),
      phase: new Float32Array(pphase),
      charIndex: new Uint8Array(pchar),
    },
    snow: {
      count: snowCount,
      x: sx,
      y: sy,
      z: sz,
      vy: svy,
      phase: sphase,
      charIndex: schar,
    },
  };
}
