import { describe, expect, it } from 'vitest';
import { PointKind } from '../src/config/types.ts';
import { buildChristmasScene } from '../src/simulation/treeBuilder.ts';

describe('3D ASCII Christmas Tree Builder', () => {
  it('deterministically generates needles, core, trunk, garland, baubles, lights, presents, and snow', () => {
    const a = buildChristmasScene(20251225);
    const b = buildChristmasScene(20251225);

    expect(a.tree.count).toBe(b.tree.count);
    expect(a.tree.x).toEqual(b.tree.x);
    expect(a.snow.count).toBe(340);

    const counts = new Map<number, number>();
    for (let i = 0; i < a.tree.count; i++) {
      const k = a.tree.kind[i];
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }

    expect(counts.get(PointKind.Needle)!).toBeGreaterThan(3000);
    expect(counts.get(PointKind.InnerCore)!).toBe(3200);
    expect(counts.get(PointKind.Trunk)!).toBe(750);
    expect(counts.get(PointKind.Garland)!).toBe(1900);
    expect(counts.get(PointKind.Bauble)!).toBeGreaterThan(300);
    expect(counts.get(PointKind.FairyLight)!).toBeGreaterThan(80);
    expect(counts.get(PointKind.Present)!).toBeGreaterThan(2000);
  });
});
