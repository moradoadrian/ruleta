import { describe, expect, it } from 'vitest';
import {
  collectPhysicsEvents,
  createSpinTrajectory,
  evaluateSpinFrame,
  shortestAngleDelta,
  WHEEL_GEOMETRY,
} from '../src/animation/wheelPhysics';
import { getPocketLocalAngle, POCKET_COUNT } from '../src/engine/wheelLayout';

describe('Wheel Physics & Predetermined Result Synchronization (38 Pockets)', () => {
  it('synchronizes the final ball angle exactly to the target pocket for all 38 pockets (incl. 0 and 00)', () => {
    expect(POCKET_COUNT).toBe(38);

    for (let pocketIndex = 0; pocketIndex < POCKET_COUNT; pocketIndex += 1) {
      const startAngle = (pocketIndex * 0.73) % (Math.PI * 2);
      const traj = createSpinTrajectory(startAngle, pocketIndex, (pocketIndex % 10) / 10, 0.42);

      const endFrame = evaluateSpinFrame(traj, traj.duration);
      const targetWorldAngle = endFrame.wheelAngle + getPocketLocalAngle(pocketIndex);
      const angularError = Math.abs(shortestAngleDelta(endFrame.ballAngle, targetWorldAngle));

      expect(endFrame.settled).toBe(true);
      expect(angularError).toBeLessThan(0.005);
      expect(Math.abs(endFrame.ballRadius - WHEEL_GEOMETRY.pocketWellRadius)).toBeLessThan(0.002);
    }
  });

  it('decelerates smoothly from the outer track into the pocket well and emits ordered audio events', () => {
    const traj = createSpinTrajectory(1.2, 19, 0.35, 0.65); // pocket 19 = '00'

    const startFrame = evaluateSpinFrame(traj, 0);
    expect(startFrame.settled).toBe(false);
    expect(startFrame.ballRadius).toBeCloseTo(WHEEL_GEOMETRY.ballTrackRadius, 2);
    expect(startFrame.ballHeight).toBe(1);

    const emitted: string[] = [];
    let prevU = 0;
    const steps = 120;
    for (let i = 1; i <= steps; i += 1) {
      const t = (i / steps) * traj.duration;
      const frame = evaluateSpinFrame(traj, t);
      emitted.push(...collectPhysicsEvents(traj, prevU, frame.progress));
      prevU = frame.progress;
    }

    expect(emitted).toEqual(['deflector', 'fret', 'fret', 'fret', 'settle']);
  });
});
