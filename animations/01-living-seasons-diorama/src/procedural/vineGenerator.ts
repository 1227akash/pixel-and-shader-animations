export const VINE_FLOATS_PER_VERTEX = 6; // [x, y, u, t(0=top..1=tip), seed, thickness]

export interface VineMeshData {
  vertices: Float32Array;
  indices: Uint16Array;
  indexCount: number;
}

export function generateHangingVines(
  anchors: { x: number; y: number; length: number; seed: number }[]
): VineMeshData {
  const verts: number[] = [];
  const indices: number[] = [];
  const segments = 9;

  for (let a = 0; a < anchors.length; a++) {
    const anchor = anchors[a];
    const baseVertex = verts.length / VINE_FLOATS_PER_VERTEX;
    const halfWidth = 0.0022 + anchor.seed * 0.0012;

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const x = anchor.x + Math.sin(t * 4.5 + anchor.seed * 12) * 0.003 * t;
      const y = anchor.y - t * anchor.length;
      const w = halfWidth * (1 - 0.55 * t);

      verts.push(x - w, y, 0, t, anchor.seed, w);
      verts.push(x + w, y, 1, t, anchor.seed, w);
    }

    for (let s = 0; s < segments; s++) {
      const v0 = baseVertex + s * 2;
      indices.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
    }
  }

  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(indices),
    indexCount: indices.length,
  };
}
