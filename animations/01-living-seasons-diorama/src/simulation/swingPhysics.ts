import { SCENE_LAYOUT } from '../config/sceneLayout.ts';
import type { SwingState } from '../config/types.ts';
import { clamp, lerp } from '../utils/math.ts';
import { computeBranchSway } from './wind.ts';

const FIXED_DT = 1 / 240; // 240 Hz physics substeps for rock-solid 120 FPS & 144 FPS smoothness
const MAX_ACCUM_DT = 0.05;

export class SwingPhysics {
  private angle = 0.04;
  private angularVel = 0;
  private prevAngle = 0.04;
  private ropeBow = 0;
  private prevRopeBow = 0;
  private accumulator = 0;

  private readonly state: SwingState = {
    angle: 0.04,
    angularVelocity: 0,
    ropeBow: 0,
    seatX: SCENE_LAYOUT.swing.anchorX,
    seatY: SCENE_LAYOUT.swing.anchorY - SCENE_LAYOUT.swing.ropeLength,
    anchorX: SCENE_LAYOUT.swing.anchorX,
    anchorY: SCENE_LAYOUT.swing.anchorY,
  };

  reset(): void {
    this.angle = 0.04;
    this.angularVel = 0;
    this.prevAngle = 0.04;
    this.ropeBow = 0;
    this.prevRopeBow = 0;
    this.accumulator = 0;
  }

  /**
   * Advances fixed-timestep damped pendulum physics with wind-driven torque
   * and returns interpolated swing state anchored to the animated tree branch.
   */
  step(dt: number, simTime: number, windForce: number, aspectRatio = 16 / 9): SwingState {
    const clampedDt = clamp(dt, 0, MAX_ACCUM_DT);
    this.accumulator += clampedDt;

    // Gravity-to-length natural frequency (slow, peaceful wooden swing ~0.42 Hz)
    const gOverL = 6.8;
    const damping = 0.34;

    while (this.accumulator >= FIXED_DT) {
      this.prevAngle = this.angle;
      this.prevRopeBow = this.ropeBow;

      // Continuous wind torque + gentle micro-gust variation
      const gustTorque =
        windForce * 0.58 +
        0.09 * Math.sin(simTime * 1.45 + 0.3) * (0.4 + Math.abs(windForce));

      // Nonlinear pendulum restoring acceleration + wind push projected on cos(angle)
      const accel = -gOverL * Math.sin(this.angle) - damping * this.angularVel + gustTorque * Math.cos(this.angle);

      this.angularVel += accel * FIXED_DT;
      this.angle = clamp(this.angle + this.angularVel * FIXED_DT, -0.52, 0.52);

      // Subtle rope bowing when wind pushes across the ropes
      const targetBow = clamp(windForce * 0.008, -0.014, 0.014);
      this.ropeBow += (targetBow - this.ropeBow) * Math.min(1, FIXED_DT * 8);

      this.accumulator -= FIXED_DT;
    }

    const alpha = this.accumulator / FIXED_DT;
    const interpAngle = lerp(this.prevAngle, this.angle, alpha);
    const interpBow = lerp(this.prevRopeBow, this.ropeBow, alpha);

    // Anchor tracks the exact branch wind displacement so ropes never detach
    const sway = computeBranchSway(
      SCENE_LAYOUT.swing.anchorX,
      SCENE_LAYOUT.swing.anchorY,
      simTime,
      windForce
    );
    const anchorX = SCENE_LAYOUT.swing.anchorX + sway.dx;
    const anchorY = SCENE_LAYOUT.swing.anchorY + sway.dy;

    const L = SCENE_LAYOUT.swing.ropeLength;
    // Correct horizontal swing arc by aspect ratio so visual arc matches circular motion
    const invAspect = 1 / Math.max(0.5, aspectRatio);
    const seatX = anchorX + Math.sin(interpAngle) * L * invAspect * 1.35;
    const seatY = anchorY - Math.cos(interpAngle) * L;

    this.state.angle = interpAngle;
    this.state.angularVelocity = this.angularVel;
    this.state.ropeBow = interpBow;
    this.state.anchorX = anchorX;
    this.state.anchorY = anchorY;
    this.state.seatX = seatX;
    this.state.seatY = seatY;

    return this.state;
  }

  getState(): SwingState {
    return this.state;
  }
}
