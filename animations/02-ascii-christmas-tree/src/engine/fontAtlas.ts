import { ASCII_GLYPHS } from '../simulation/treeBuilder.ts';

export interface FontAtlas {
  canvas: HTMLCanvasElement;
  gridCols: number;
  gridRows: number;
  cellW: number;
  cellH: number;
}

export function createFontAtlas(cellW = 18, cellH = 30): FontAtlas {
  const gridCols = 8;
  const gridRows = Math.ceil(ASCII_GLYPHS.length / gridCols);
  const canvas = document.createElement('canvas');
  canvas.width = gridCols * cellW;
  canvas.height = gridRows * cellH;

  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(cellH * 0.82)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

  for (let i = 0; i < ASCII_GLYPHS.length; i++) {
    const ch = ASCII_GLYPHS[i];
    if (ch === ' ') continue;
    const gx = i % gridCols;
    const gy = Math.floor(i / gridCols);
    const cx = gx * cellW + cellW * 0.5;
    const cy = gy * cellH + cellH * 0.52;
    ctx.fillText(ch, cx, cy);
  }

  return { canvas, gridCols, gridRows, cellW, cellH };
}
