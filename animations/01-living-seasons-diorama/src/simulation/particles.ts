import { SCENE_LAYOUT, getShorelineY } from '../config/sceneLayout.ts';
import type { SeasonParams } from '../config/types.ts';
import { clamp } from '../utils/math.ts';
import { SeededRNG } from '../utils/prng.ts';

/**
 * Packed GPU-instanced particle attributes:
 * [x, y, size, type, alpha, hueShift, phase, spin] = 8 floats per active particle.
 */
export const FLOATS_PER_PARTICLE = 8;

export const enum ParticleType {
  PollenDust = 0,
  AutumnLeaf = 1,
  Snowflake = 2,
  Butterfly = 3,
  WaterSparkle = 4,
  Firefly = 5,
}

export class ParticlePool {
  readonly capacity: number;
  readonly gpuBuffer: Float32Array;
  private activeCount = 0;

  // Parallel physics state arrays (zero per-frame object allocations)
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly type: Uint8Array;
  private readonly hueShift: Float32Array;
  private readonly phase: Float32Array;
  private readonly spin: Float32Array;
  private readonly active: Uint8Array;

  private readonly rng = new SeededRNG(918273);
  private spawnAccumPollen = 0;
  private spawnAccumLeaf = 0;
  private spawnAccumSnow = 0;
  private spawnAccumButterfly = 0;
  private spawnAccumSparkle = 0;
  private spawnAccumFirefly = 0;

  constructor(capacity = 3600) {
    this.capacity = capacity;
    this.gpuBuffer = new Float32Array(capacity * FLOATS_PER_PARTICLE);
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.type = new Uint8Array(capacity);
    this.hueShift = new Float32Array(capacity);
    this.phase = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);
    this.active = new Uint8Array(capacity);
  }

  reset(): void {
    this.active.fill(0);
    this.activeCount = 0;
    this.spawnAccumPollen = 0;
    this.spawnAccumLeaf = 0;
    this.spawnAccumSnow = 0;
    this.spawnAccumButterfly = 0;
    this.spawnAccumSparkle = 0;
    this.spawnAccumFirefly = 0;
  }

  /** Pre-warms particles at startup or after a large timeline scrub so the frame is immediately alive. */
  prewarm(season: SeasonParams, maxBudget: number, densityMult: number, windForce: number, firefliesEnabled: boolean): void {
    this.reset();
    const dt = 0.1;
    for (let i = 0; i < 65; i++) {
      this.update(dt, i * dt, windForce, season, maxBudget, densityMult, firefliesEnabled);
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  private allocateSlot(): number {
    for (let i = 0; i < this.capacity; i++) {
      if (this.active[i] === 0) return i;
    }
    return -1;
  }

  private spawn(pType: ParticleType, season: SeasonParams): void {
    const slot = this.allocateSlot();
    if (slot < 0) return;

    this.active[slot] = 1;
    this.type[slot] = pType;
    this.life[slot] = 0;
    this.phase[slot] = this.rng.range(0, Math.PI * 2);
    this.hueShift[slot] = this.rng.next();

    switch (pType) {
      case ParticleType.PollenDust: {
        // Concentrate around sunbeams & foreground meadow
        this.x[slot] = this.rng.range(0.05, 0.95);
        this.y[slot] = this.rng.range(0.10, 0.85);
        this.vx[slot] = this.rng.range(-0.01, 0.01);
        this.vy[slot] = this.rng.range(-0.004, 0.012);
        this.maxLife[slot] = this.rng.range(5, 11);
        this.size[slot] = this.rng.range(0.6, 0.95);
        this.spin[slot] = this.rng.range(0.5, 1.5);
        break;
      }
      case ParticleType.AutumnLeaf: {
        // Spawn across the overarching upper canopy
        this.x[slot] = this.rng.range(0.14, 0.95);
        this.y[slot] = this.rng.range(0.56, 0.92);
        this.vx[slot] = this.rng.range(-0.03, 0.015);
        this.vy[slot] = -this.rng.range(0.035, 0.075);
        this.maxLife[slot] = this.rng.range(6, 12);
        this.size[slot] = this.rng.range(2.2, 3.8);
        this.spin[slot] = this.rng.range(2.0, 5.5);
        break;
      }
      case ParticleType.Snowflake: {
        this.x[slot] = this.rng.range(-0.05, 1.10);
        this.y[slot] = this.rng.range(0.95, 1.05);
        this.vx[slot] = this.rng.range(-0.02, 0.02);
        this.vy[slot] = -this.rng.range(0.045, 0.105);
        this.maxLife[slot] = this.rng.range(8, 16);
        this.size[slot] = this.rng.chance(0.28) ? 2.0 : 1.15;
        this.spin[slot] = this.rng.range(1.0, 2.8);
        break;
      }
      case ParticleType.Butterfly: {
        // Flutter near wildflowers & swing
        this.x[slot] = this.rng.range(0.15, 0.78);
        this.y[slot] = this.rng.range(0.08, 0.34);
        this.vx[slot] = this.rng.range(-0.035, 0.035);
        this.vy[slot] = this.rng.range(0.005, 0.025);
        this.maxLife[slot] = this.rng.range(7, 14);
        this.size[slot] = this.rng.range(2.8, 3.6);
        this.spin[slot] = this.rng.range(8.0, 13.0); // wing flap frequency
        break;
      }
      case ParticleType.WaterSparkle: {
        // Confined strictly to lake surface
        const sx = this.rng.range(0.02, SCENE_LAYOUT.lake.rightEdgeX - 0.04);
        const minShore = getShorelineY(sx) + 0.01;
        const maxShore = SCENE_LAYOUT.lake.farShoreY - 0.012;
        this.x[slot] = sx;
        this.y[slot] = this.rng.range(minShore, Math.max(minShore + 0.01, maxShore));
        this.vx[slot] = 0;
        this.vy[slot] = 0;
        this.maxLife[slot] = this.rng.range(0.45, 1.25);
        this.size[slot] = this.rng.range(0.75, 1.25);
        this.spin[slot] = this.rng.range(3.0, 6.0);
        break;
      }
      case ParticleType.Firefly: {
        this.x[slot] = this.rng.range(0.18, 0.94);
        this.y[slot] = this.rng.range(0.05, 0.42);
        this.vx[slot] = this.rng.range(-0.015, 0.015);
        this.vy[slot] = this.rng.range(-0.01, 0.015);
        this.maxLife[slot] = this.rng.range(4, 9);
        this.size[slot] = this.rng.range(1.4, 2.2);
        this.spin[slot] = this.rng.range(2.0, 4.5);
        break;
      }
    }

    // Subtle seasonal modulation on initial leaf hue
    if (pType === ParticleType.AutumnLeaf && season.springWeight > 0.4) {
      // Spring stray blossom petal
      this.hueShift[slot] = 0.95;
    }
  }

  update(
    dt: number,
    simTime: number,
    windForce: number,
    season: SeasonParams,
    maxBudget: number,
    densityMult: number,
    firefliesEnabled: boolean
  ): number {
    const safeDt = clamp(dt, 0, 0.05);
    const budget = Math.min(this.capacity, Math.max(32, Math.floor(maxBudget)));
    const density = clamp(densityMult, 0, 2.5);

    // Count & update existing particles, compacting directly into gpuBuffer
    let writeIdx = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.active[i] === 0) continue;

      const l = this.life[i] + safeDt;
      const ml = this.maxLife[i];
      if (l >= ml) {
        this.active[i] = 0;
        continue;
      }
      this.life[i] = l;

      const pType = this.type[i] as ParticleType;
      const ph = this.phase[i];
      let px = this.x[i];
      let py = this.y[i];

      if (pType === ParticleType.PollenDust) {
        px += (this.vx[i] + windForce * 0.025 + Math.sin(simTime * 0.8 + ph) * 0.008) * safeDt;
        py += (this.vy[i] + Math.cos(simTime * 0.7 + ph) * 0.006) * safeDt;
      } else if (pType === ParticleType.AutumnLeaf) {
        // Natural fluttering & rocking descent
        const flutter = Math.sin(simTime * this.spin[i] + ph);
        px += (this.vx[i] + windForce * 0.085 + flutter * 0.032) * safeDt;
        py += (this.vy[i] * (0.75 + 0.35 * Math.cos(simTime * 2.1 + ph))) * safeDt;
        const groundY = getShorelineY(clamp(px, 0, 1)) * 0.65;
        if (py < groundY - 0.04) {
          this.active[i] = 0;
          continue;
        }
      } else if (pType === ParticleType.Snowflake) {
        const sway = Math.sin(simTime * this.spin[i] + ph) * 0.018;
        px += (this.vx[i] + windForce * 0.09 + sway) * safeDt;
        py += this.vy[i] * safeDt;
        if (py < -0.02) {
          this.active[i] = 0;
          continue;
        }
      } else if (pType === ParticleType.Butterfly) {
        const bob = Math.sin(simTime * 4.5 + ph) * 0.035;
        const turn = Math.cos(simTime * 0.9 + ph) * 0.025;
        px += (this.vx[i] + turn + windForce * 0.012) * safeDt;
        py += (this.vy[i] + bob) * safeDt;
        py = clamp(py, 0.06, 0.48);
      } else if (pType === ParticleType.Firefly) {
        px += (this.vx[i] + Math.sin(simTime * 1.4 + ph) * 0.018 + windForce * 0.01) * safeDt;
        py += (this.vy[i] + Math.cos(simTime * 1.7 + ph) * 0.014) * safeDt;
      }

      // Wrap horizontally gently for airborne dust/snow
      if (px < -0.06) px += 1.12;
      if (px > 1.06) px -= 1.12;

      this.x[i] = px;
      this.y[i] = py;

      // Fade in/out envelope
      const normL = l / ml;
      let alpha = Math.sin(normL * Math.PI);
      if (pType === ParticleType.Firefly) {
        alpha *= 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(simTime * this.spin[i] + ph), 2);
      } else if (pType === ParticleType.WaterSparkle) {
        alpha = Math.pow(Math.sin(normL * Math.PI), 1.6);
      }

      if (writeIdx < budget) {
        const base = writeIdx * FLOATS_PER_PARTICLE;
        this.gpuBuffer[base + 0] = px;
        this.gpuBuffer[base + 1] = py;
        this.gpuBuffer[base + 2] = this.size[i];
        this.gpuBuffer[base + 3] = pType;
        this.gpuBuffer[base + 4] = alpha;
        this.gpuBuffer[base + 5] = this.hueShift[i];
        this.gpuBuffer[base + 6] = ph + simTime * this.spin[i];
        this.gpuBuffer[base + 7] = this.spin[i];
        writeIdx++;
      }
    }

    // Seasonal spawn rates (particles per second) scaled by budget & density
    const budgetFactor = (budget / 2400) * density;

    const pollenRate = (26 * season.springWeight + 22 * season.summerWeight + 6 * season.autumnWeight) * budgetFactor;
    const leafRate = (55 * season.autumnWeight + 6 * season.springWeight) * budgetFactor;
    const snowRate = (145 * Math.pow(season.snowCover, 0.85)) * budgetFactor;
    const butterflyRate = (1.6 * season.springWeight + 2.2 * season.summerWeight) * budgetFactor;
    const sparkleRate = (28 * season.sunIntensity * (1 - 0.65 * season.shoreIce)) * budgetFactor;
    const fireflyRate = firefliesEnabled
      ? (12 * season.summerWeight + 8 * season.springWeight + 5 * season.autumnWeight) * budgetFactor
      : 0;

    this.spawnAccumPollen += pollenRate * safeDt;
    this.spawnAccumLeaf += leafRate * safeDt;
    this.spawnAccumSnow += snowRate * safeDt;
    this.spawnAccumButterfly += butterflyRate * safeDt;
    this.spawnAccumSparkle += sparkleRate * safeDt;
    this.spawnAccumFirefly += fireflyRate * safeDt;

    let headRoom = budget - writeIdx;
    const spawnBatch = (accum: number, pType: ParticleType): number => {
      let count = Math.floor(accum);
      if (count > headRoom) count = headRoom;
      for (let k = 0; k < count; k++) {
        this.spawn(pType, season);
        headRoom--;
      }
      return accum - Math.floor(accum);
    };

    if (headRoom > 0) {
      this.spawnAccumSnow = spawnBatch(this.spawnAccumSnow, ParticleType.Snowflake);
      this.spawnAccumLeaf = spawnBatch(this.spawnAccumLeaf, ParticleType.AutumnLeaf);
      this.spawnAccumPollen = spawnBatch(this.spawnAccumPollen, ParticleType.PollenDust);
      this.spawnAccumSparkle = spawnBatch(this.spawnAccumSparkle, ParticleType.WaterSparkle);
      this.spawnAccumButterfly = spawnBatch(this.spawnAccumButterfly, ParticleType.Butterfly);
      this.spawnAccumFirefly = spawnBatch(this.spawnAccumFirefly, ParticleType.Firefly);
    }

    this.activeCount = writeIdx;
    return writeIdx;
  }
}
