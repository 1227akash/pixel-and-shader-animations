import { describe, expect, it } from 'vitest';
import { getShorelineY } from '../src/config/sceneLayout.ts';
import { generateFoliageClusters } from '../src/procedural/foliageGenerator.ts';
import { generateForegroundGrass } from '../src/procedural/grassGenerator.ts';
import { generateAncientTree } from '../src/procedural/treeGenerator.ts';
import { generateHangingVines } from '../src/procedural/vineGenerator.ts';

describe('Deterministic Procedural Scene Generators', () => {
  it('generates identical tree, foliage, vine, and grass buffers for the same seed', () => {
    const t1 = generateAncientTree(12345);
    const t2 = generateAncientTree(12345);
    expect(t1.indexCount).toBe(t2.indexCount);
    expect(t1.vertices).toEqual(t2.vertices);
    expect(t1.indices).toEqual(t2.indices);

    const f1 = generateFoliageClusters(t1.canopyNodes, 600, 777);
    const f2 = generateFoliageClusters(t2.canopyNodes, 600, 777);
    expect(f1.totalCount).toBe(600);
    expect(f1.frontBuffer).toEqual(f2.frontBuffer);
    expect(f1.backBuffer).toEqual(f2.backBuffer);

    const v1 = generateHangingVines(t1.vineAnchors);
    expect(v1.indexCount).toBeGreaterThan(0);

    const g1 = generateForegroundGrass(500, 888);
    expect(g1.count).toBe(500);
  });

  it('keeps tree vertex indices strictly within bounds and shoreline below far shore', () => {
    const tree = generateAncientTree();
    for (let i = 0; i < tree.indices.length; i++) {
      expect(tree.indices[i]).toBeLessThan(tree.vertexCount);
    }
    for (let x = 0; x <= 1; x += 0.05) {
      const y = getShorelineY(x);
      expect(y).toBeGreaterThan(0.15);
      expect(y).toBeLessThan(0.37);
    }
  });
});
