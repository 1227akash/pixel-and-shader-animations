import { describe, expect, it } from 'vitest';
import { FLOATS_PER_PARTICLE, ParticlePool, ParticleType } from '../src/simulation/particles.ts';
import { evaluateSeason } from '../src/simulation/season.ts';
import { buildTarArchive } from '../src/utils/tar.ts';

describe('GPU Particle Pool & TAR Exporter', () => {
  it('respects particle budget and spawns season-appropriate particle types', () => {
    const pool = new ParticlePool(1200);
    const winter = evaluateSeason(0.875);
    pool.prewarm(winter, 400, 1.0, 0.5, false);

    const count = pool.getActiveCount();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(400);

    let snowFound = 0;
    for (let i = 0; i < count; i++) {
      const pType = pool.gpuBuffer[i * FLOATS_PER_PARTICLE + 3];
      if (pType === ParticleType.Snowflake) snowFound++;
    }
    expect(snowFound).toBeGreaterThan(10);

    const autumn = evaluateSeason(0.625);
    pool.prewarm(autumn, 400, 1.0, 0.7, false);
    let leafFound = 0;
    for (let i = 0; i < pool.getActiveCount(); i++) {
      if (pool.gpuBuffer[i * FLOATS_PER_PARTICLE + 3] === ParticleType.AutumnLeaf) leafFound++;
    }
    expect(leafFound).toBeGreaterThan(5);
  });

  it('builds a valid USTAR tar archive for offline 120 FPS frame export', () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5]);
    const tar = buildTarArchive([{ name: 'frames/frame_000001.png', data: payload }]);
    expect(tar.byteLength).toBe(512 + 512 + 1024);
    const magic = new TextDecoder().decode(tar.slice(257, 262));
    expect(magic).toBe('ustar');
  });
});
