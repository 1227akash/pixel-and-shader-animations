import { describe, expect, it } from 'vitest';
import { TIMELINE } from '../src/config/types.ts';
import { AsciiRasterizer } from '../src/simulation/asciiRasterizer.ts';
import { buildChristmasScene } from '../src/simulation/treeBuilder.ts';

describe('3D ASCII Rasterizer & Choreography', () => {
  it('progressively builds letters across choreography stages and lights star & banner', () => {
    const { tree, snow } = buildChristmasScene();
    const rast = new AsciiRasterizer(96, 56);

    const lettersSnowOnly = rast.rasterize(0.4, 0, tree, snow);
    const lettersTreeHalf = rast.rasterize(3.0, 0.4, tree, snow);
    const lettersFull = rast.rasterize(TIMELINE.messageStart + 2.5, 2.1, tree, snow);

    expect(lettersSnowOnly).toBeGreaterThan(50);
    expect(lettersTreeHalf).toBeGreaterThan(lettersSnowOnly + 250);
    expect(lettersFull).toBeGreaterThan(lettersTreeHalf + 250);

    // Verify glowing cells exist when star & fairy lights are active
    let glowing = 0;
    for (let i = 0; i < rast.glowData.length; i++) {
      if (rast.glowData[i] > 100) glowing++;
    }
    expect(glowing).toBeGreaterThan(15);
  });
});
