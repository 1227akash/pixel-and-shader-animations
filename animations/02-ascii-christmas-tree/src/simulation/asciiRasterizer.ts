import { PointKind, TIMELINE, TREE_BOUNDS, type PointCloud, type SnowField } from '../config/types.ts';
import { GLYPH_SPACE, glyphIndexOf } from './treeBuilder.ts';

const MESSAGE = 'M E R R Y   C H R I S T M A S';

export class AsciiRasterizer {
  cols: number;
  rows: number;
  /** Packed RGBA texture buffer: R, G, B, A (A encodes glyph index 0..31 in 8-bit!) */
  cellData: Uint8Array;
  /** Glow weight per cell (0..255) for fairy lights & golden star */
  glowData: Uint8Array;
  private zBuffer: Float32Array;
  private lastLetters = 0;

  constructor(cols = 104, rows = 58) {
    this.cols = cols;
    this.rows = rows;
    const total = cols * rows;
    this.cellData = new Uint8Array(total * 4);
    this.glowData = new Uint8Array(total);
    this.zBuffer = new Float32Array(total);
  }

  resize(cols: number, rows: number): void {
    const c = Math.max(48, Math.min(180, cols));
    const r = Math.max(32, Math.min(120, rows));
    if (c === this.cols && r === this.rows) return;
    this.cols = c;
    this.rows = r;
    const total = c * r;
    this.cellData = new Uint8Array(total * 4);
    this.glowData = new Uint8Array(total);
    this.zBuffer = new Float32Array(total);
  }

  getLettersCount(): number {
    return this.lastLetters;
  }

  private plot(col: number, row: number, depth: number, r: number, g: number, b: number, glyph: number, glow = 0): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    const idx = row * this.cols + col;
    if (depth <= this.zBuffer[idx]) return;
    this.zBuffer[idx] = depth;
    const p4 = idx * 4;
    this.cellData[p4 + 0] = r;
    this.cellData[p4 + 1] = g;
    this.cellData[p4 + 2] = b;
    this.cellData[p4 + 3] = glyph;
    this.glowData[idx] = glow;
  }

  rasterize(t: number, rotAngle: number, tree: PointCloud, snow: SnowField): number {
    const total = this.cols * this.rows;
    this.zBuffer.fill(-1e6);
    this.cellData.fill(0);
    this.glowData.fill(0);

    const cosR = Math.cos(rotAngle);
    const sinR = Math.sin(rotAngle);

    // Character aspect ratio (~0.58 width/height) keeps tree, presents, star & banner framed cleanly
    const scaleY = this.rows * 0.355;
    const scaleX = scaleY * 1.72;
    const cx = this.cols * 0.5;
    const cy = this.rows * 0.475;
    const camDist = 3.1;

    // 1. Background 3D drifting snowfall
    for (let i = 0; i < snow.count; i++) {
      const yWrap = ((snow.y[i] - t * snow.vy[i] + 1.25) % 2.5 + 2.5) % 2.5 - 1.25;
      const sx = snow.x[i] + Math.sin(t * 0.9 + snow.phase[i]) * 0.08;
      const sz = snow.z[i];
      const rx = sx * cosR - sz * sinR;
      const rz = sx * sinR + sz * cosR;
      const persp = camDist / Math.max(0.7, camDist - rz);
      const col = Math.round(cx + rx * scaleX * persp * 0.8);
      const row = Math.round(cy - yWrap * scaleY * persp);
      const depthShade = Math.max(0.28, Math.min(0.85, 0.52 + rz * 0.25));
      const v = Math.round(215 * depthShade);
      this.plot(col, row, rz - 2.0, v, Math.min(255, v + 12), 255, snow.charIndex[i], 0);
    }

    // 2. Subtle snow-dusted ground plane under the tree
    if (t > 0.8) {
      const groundVis = Math.min(1, (t - 0.8) / 1.4);
      const gRow = Math.round(cy - TREE_BOUNDS.groundY * scaleY);
      const span = Math.round(scaleX * 0.72 * groundVis);
      const chDot = glyphIndexOf('.');
      const chTilde = glyphIndexOf('~');
      for (let dx = -span; dx <= span; dx += 2) {
        const edgeFade = 1 - Math.abs(dx) / Math.max(1, span);
        const shade = Math.round((80 + 115 * edgeFade) * groundVis);
        this.plot(Math.round(cx + dx), gRow, -0.8, shade, shade + 8, Math.min(255, shade + 24), dx % 4 === 0 ? chTilde : chDot, 0);
      }
    }

    // 3. 3D Christmas Tree + Garland + Baubles + Fairy Lights + Presents
    const chStar = glyphIndexOf('*');
    const chDot = glyphIndexOf('.');
    for (let i = 0; i < tree.count; i++) {
      const growT = tree.growTime[i];
      if (t < growT) continue;

      const x = tree.x[i];
      const y = tree.y[i];
      const z = tree.z[i];
      const rx = x * cosR - z * sinR;
      const rz = x * sinR + z * cosR;
      const persp = camDist / Math.max(0.8, camDist - rz);

      const col = Math.round(cx + rx * scaleX * persp);
      const row = Math.round(cy - y * scaleY * persp);

      const kind = tree.kind[i] as PointKind;
      let r = tree.r[i];
      let g = tree.g[i];
      let b = tree.b[i];
      let ch = tree.charIndex[i];
      let glow = 0;

      // Subtle depth lighting attenuation
      const depthShade = Math.max(0.45, Math.min(1.12, 0.80 + rz * 0.42));

      if (kind === PointKind.FairyLight) {
        const pulse = 0.55 + 0.45 * Math.sin(t * 4.8 + tree.phase[i]);
        const boost = 0.65 + 0.65 * pulse;
        r = Math.min(255, Math.round(r * boost));
        g = Math.min(255, Math.round(g * boost));
        b = Math.min(255, Math.round(b * boost));
        ch = pulse > 0.62 ? chStar : chDot;
        glow = Math.round(210 * pulse);
      } else if (kind === PointKind.Garland) {
        const spark = 0.78 + 0.25 * Math.sin(t * 6.0 + tree.phase[i]);
        r = Math.min(255, Math.round(r * depthShade * spark));
        g = Math.min(255, Math.round(g * depthShade * spark));
        b = Math.min(255, Math.round(b * depthShade * spark));
        glow = spark > 0.95 ? 90 : 0;
      } else {
        r = Math.min(255, Math.round(r * depthShade));
        g = Math.min(255, Math.round(g * depthShade));
        b = Math.min(255, Math.round(b * depthShade));
      }

      this.plot(col, row, rz, r, g, b, ch, glow);
    }

    // 4. Five-pointed golden star + radiant burst rays at top tip
    if (t >= TIMELINE.starStart) {
      const age = t - TIMELINE.starStart;
      const flash = Math.pow(Math.max(0, 1 - age / 1.2), 2);
      const starY = TREE_BOUNDS.y1 + 0.085;
      const starCol = Math.round(cx);
      const starRow = Math.round(cy - starY * scaleY);
      const reach = Math.min(1, age / 0.85) * (4.2 + 3.0 * flash);
      const rayGlyphs = ['|', '/', '-', '\\'];

      // Burst rays
      for (let ray = 0; ray < 8; ray++) {
        const ang = (ray * Math.PI * 2) / 8 + 0.1 * Math.sin(t * 1.4);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const rayCh = glyphIndexOf(rayGlyphs[ray % 4]);
        for (let step = 1; step <= Math.floor(reach); step++) {
          const rx = Math.round(starCol + ca * step * 1.6);
          const ry = Math.round(starRow + sa * step);
          const fade = 1 - step / (reach + 1);
          const rr = Math.min(255, Math.round(255 * fade + 40 * flash));
          const gg = Math.min(255, Math.round((215 + 40 * flash) * fade));
          const bb = Math.min(255, Math.round((80 + 175 * flash) * fade));
          this.plot(rx, ry, 2.5, rr, gg, bb, rayCh, Math.round(200 * fade));
        }
      }

      // 5-point star core
      const starShape = [
        '   *   ',
        '  ***  ',
        '*******',
        ' ***** ',
        ' ** ** ',
        '*     *',
      ];
      for (let sy = 0; sy < starShape.length; sy++) {
        const line = starShape[sy];
        for (let sx = 0; sx < line.length; sx++) {
          if (line[sx] === ' ') continue;
          const rr = 255;
          const gg = Math.min(255, Math.round(220 + 35 * flash));
          const bb = Math.min(255, Math.round(95 + 160 * flash));
          this.plot(
            starCol + sx - 3,
            starRow + sy - 2,
            3.0,
            rr,
            gg,
            bb,
            glyphIndexOf('*'),
            255
          );
        }
      }
    }

    // 5. Typewriter festive banner cleanly below presents (with clear band)
    if (t >= TIMELINE.messageStart) {
      const shown = Math.min(MESSAGE.length, Math.floor((t - TIMELINE.messageStart) * 18));
      const msgRow = Math.min(this.rows - 3, Math.round(cy - (TREE_BOUNDS.groundY - 0.13) * scaleY));
      const startCol = Math.round((this.cols - MESSAGE.length) * 0.5);
      const palette: [number, number, number][] = [
        [255, 72, 72],
        [255, 215, 76],
        [82, 224, 118],
      ];

      // Clear band behind banner so snow doesn't collide with letters
      for (let cClear = Math.max(0, startCol - 2); cClear < Math.min(this.cols, startCol + MESSAGE.length + 2); cClear++) {
        const idx = msgRow * this.cols + cClear;
        this.cellData[idx * 4 + 3] = GLYPH_SPACE;
        this.glowData[idx] = 0;
      }

      for (let i = 0; i < shown; i++) {
        const ch = MESSAGE[i];
        if (ch === ' ') continue;
        const c = palette[(Math.floor(i / 2) + Math.floor(t * 1.5)) % 3];
        const pulse = 0.85 + 0.15 * Math.sin(t * 5 + i);
        // Map banner letters directly into ASCII_GLYPHS or draw '*'/'#' fallback? Wait: let's add A-Z to ASCII_GLYPHS!
        this.plot(
          startCol + i,
          msgRow,
          3.5,
          Math.round(c[0] * pulse),
          Math.round(c[1] * pulse),
          Math.round(c[2] * pulse),
          glyphIndexOf(ch),
          140
        );
      }
    }

    // Count non-empty cells for HUD ("letters x,xxx")
    let letters = 0;
    for (let i = 0; i < total; i++) {
      if (this.cellData[i * 4 + 3] !== GLYPH_SPACE) letters++;
    }
    this.lastLetters = letters;
    return letters;
  }
}
