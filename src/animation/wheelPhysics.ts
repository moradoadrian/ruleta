import { getPocketLocalAngle, POCKET_ARC } from '../engine/wheelLayout';

export const WHEEL_GEOMETRY = {
  outerRimRadius: 0.985,
  ballTrackRadius: 0.858,
  deflectorRadius: 0.775,
  pocketOuterRadius: 0.715,
  numberRingInnerRadius: 0.618,
  pocketWellRadius: 0.568,
  pocketInnerRadius: 0.522,
  turretOuterRadius: 0.235,
  ballRadiusRatio: 0.0265,
} as const;

export const IDLE_WHEEL_SPEED = 0.24; // rad/s gentle clockwise casino glide

export type PhysicsAudioEvent = 'deflector' | 'fret' | 'settle';

export interface SpinTrajectory {
  readonly targetPocketIndex: number;
  readonly duration: number; // seconds
  readonly startWheelAngle: number;
  readonly extraWheelTravel: number;
  readonly startBallAngle: number;
  readonly totalBallTravel: number; // negative (counter-clockwise)
  readonly uDropStart: number;
  readonly uDeflectorHit: number;
  readonly uPocketEntry: number;
  readonly uSettle: number;
  readonly bouncePhase: number;
}

export interface WheelFrameState {
  readonly wheelAngle: number;
  readonly ballAngle: number;
  readonly ballRadius: number;
  readonly ballHeight: number; // 0 = seated in pocket, 1 = elevated on upper track
  readonly ballSpeedNormalized: number; // 0..1 for rolling audio pitch/gain
  readonly settled: boolean;
  readonly progress: number; // 0..1
}

export function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  return ((angle % twoPi) + twoPi) % twoPi;
}

export function shortestAngleDelta(a: number, b: number): number {
  const diff = normalizeAngle(a - b);
  return diff > Math.PI ? diff - Math.PI * 2 : diff;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes wheel angle at normalized progress u in [0, 1].
 * Starts briskly clockwise and eases smoothly down to IDLE_WHEEL_SPEED at u = 1.
 */
function evalWheelAngle(traj: SpinTrajectory, u: number): number {
  const t = u * traj.duration;
  const inv = 1 - u;
  return traj.startWheelAngle + IDLE_WHEEL_SPEED * t + traj.extraWheelTravel * (1 - inv * inv * inv);
}

/**
 * Creates a physically plausible, variable-duration trajectory mathematically
 * locked to land precisely in `targetPocketIndex` at `uSettle`.
 */
export function createSpinTrajectory(
  currentWheelAngle: number,
  targetPocketIndex: number,
  varianceA: number = Math.random(),
  varianceB: number = Math.random(),
  startBallAngle: number = -Math.PI / 2 + varianceA * Math.PI * 2,
): SpinTrajectory {
  const vA = clamp01(varianceA);
  const vB = clamp01(varianceB);

  const duration = 6.5 + vA * 1.1; // 6.5s - 7.6s
  const extraWheelTravel = 4.5 + vB * 1.6; // ~0.72 - 0.97 extra turns plus idle travel
  const uDropStart = 0.44 + vB * 0.04;
  const uDeflectorHit = 0.59 + vA * 0.03;
  const uPocketEntry = 0.74;
  const uSettle = 0.88;

  const partial: SpinTrajectory = {
    targetPocketIndex,
    duration,
    startWheelAngle: currentWheelAngle,
    extraWheelTravel,
    startBallAngle,
    totalBallTravel: 0,
    uDropStart,
    uDeflectorHit,
    uPocketEntry,
    uSettle,
    bouncePhase: vB * Math.PI,
  };

  // Compute exact world angle of target pocket when the ball settles
  const wheelAngleAtSettle = evalWheelAngle(partial, uSettle);
  const targetWorldAngleAtSettle = wheelAngleAtSettle + getPocketLocalAngle(targetPocketIndex);

  // Ball spins counter-clockwise (negative angle). Choose 7..9 full revolutions.
  const minTurns = 7 + Math.floor(vA * 2.5); // 7, 8, or 9 full revolutions
  const twoPi = Math.PI * 2;

  // Solve: startBallAngle + totalBallTravel === targetWorldAngleAtSettle (mod 2*PI)
  // with totalBallTravel <= -minTurns * 2*PI
  let rawDelta = normalizeAngle(targetWorldAngleAtSettle - startBallAngle) - twoPi;
  // rawDelta is now in [-2*PI, 0)
  const totalBallTravel = rawDelta - minTurns * twoPi;

  return {
    ...partial,
    totalBallTravel,
  };
}

/**
 * Evaluates exact rotor and ball pose at elapsed time `elapsedSec`.
 */
export function evaluateSpinFrame(traj: SpinTrajectory, elapsedSec: number): WheelFrameState {
  const u = clamp01(elapsedSec / traj.duration);
  const wheelAngle = evalWheelAngle(traj, u);
  const targetWorldAngle = wheelAngle + getPocketLocalAngle(traj.targetPocketIndex);

  if (u >= traj.uSettle) {
    // Ball is captured in target pocket and glides with rotor
    const post = clamp01((u - traj.uSettle) / (1 - traj.uSettle));
    const microSettle = Math.sin(post * Math.PI * 3) * Math.exp(-post * 7) * POCKET_ARC * 0.09;
    const microRadial = Math.abs(Math.sin(post * Math.PI * 2)) * Math.exp(-post * 8) * 0.006;

    return {
      wheelAngle,
      ballAngle: targetWorldAngle + microSettle,
      ballRadius: WHEEL_GEOMETRY.pocketWellRadius + microRadial,
      ballHeight: 0,
      ballSpeedNormalized: 0,
      settled: true,
      progress: u,
    };
  }

  // Ball angular progress s in [0, 1] up to settlement
  const s = clamp01(u / traj.uSettle);
  // Smooth physical deceleration curve (fast on track, decelerates through apron & frets)
  const power = 2.4;
  const easedAngleProgress = 1 - Math.pow(1 - s, power);
  let ballAngle = traj.startBallAngle + traj.totalBallTravel * easedAngleProgress;

  // Add subtle fret-rattle angular oscillation just before capture (strictly 0 at s = 1)
  if (u > traj.uPocketEntry) {
    const rattleT = clamp01((u - traj.uPocketEntry) / (traj.uSettle - traj.uPocketEntry));
    const envelope = Math.sin(rattleT * Math.PI) * (1 - rattleT);
    const rattleAngle = Math.sin(rattleT * Math.PI * 4.5 + traj.bouncePhase) * envelope * POCKET_ARC * 0.42;
    ballAngle += rattleAngle;
  }

  // Radial descent from outer mahogany track -> deflector bounce -> pocket well
  let ballRadius: number = WHEEL_GEOMETRY.ballTrackRadius;
  let ballHeight = 1;

  if (u > traj.uDropStart) {
    const dropU = clamp01((u - traj.uDropStart) / (traj.uPocketEntry - traj.uDropStart));
    // Accelerate inward as centrifugal force drops
    const baseDrop = smoothstep(0, 1, Math.pow(dropU, 1.35));
    ballRadius =
      WHEEL_GEOMETRY.ballTrackRadius -
      (WHEEL_GEOMETRY.ballTrackRadius - WHEEL_GEOMETRY.pocketWellRadius) * baseDrop;
    ballHeight = 1 - baseDrop;

    // Deflector strike radial impulse
    if (u >= traj.uDeflectorHit && u < traj.uPocketEntry) {
      const defT = clamp01((u - traj.uDeflectorHit) / (traj.uPocketEntry - traj.uDeflectorHit));
      const kick = Math.sin(defT * Math.PI) * Math.exp(-defT * 3.8) * 0.044;
      ballRadius += kick;
      ballHeight = Math.min(1, ballHeight + kick * 6);
    }
  } else {
    // Subtle micro-shimmer on the high-speed outer track
    ballRadius += Math.sin(u * Math.PI * 14) * 0.0022;
  }

  // Pocket fret bounce hops
  if (u >= traj.uPocketEntry) {
    const fretT = clamp01((u - traj.uPocketEntry) / (traj.uSettle - traj.uPocketEntry));
    const hops = Math.abs(Math.sin(fretT * Math.PI * 3)) * Math.pow(1 - fretT, 1.45) * 0.032;
    ballRadius = WHEEL_GEOMETRY.pocketWellRadius + hops;
    ballHeight = Math.min(0.45, hops * 9);
  }

  // Normalized angular speed derivative for realistic rolling audio modulation
  const speedDeriv = Math.pow(1 - s, power - 1);
  const ballSpeedNormalized = u > traj.uPocketEntry ? speedDeriv * 0.35 : clamp01(speedDeriv);

  return {
    wheelAngle,
    ballAngle,
    ballRadius,
    ballHeight,
    ballSpeedNormalized,
    settled: false,
    progress: u,
  };
}

/**
 * Returns discrete audio events crossed between prevProgress and currProgress.
 */
export function collectPhysicsEvents(
  traj: SpinTrajectory,
  prevProgress: number,
  currProgress: number,
): PhysicsAudioEvent[] {
  const events: PhysicsAudioEvent[] = [];
  const triggers: readonly { u: number; event: PhysicsAudioEvent }[] = [
    { u: traj.uDeflectorHit, event: 'deflector' },
    { u: traj.uPocketEntry + 0.02, event: 'fret' },
    { u: traj.uPocketEntry + 0.065, event: 'fret' },
    { u: traj.uPocketEntry + 0.105, event: 'fret' },
    { u: traj.uSettle, event: 'settle' },
  ];

  for (const trigger of triggers) {
    if (prevProgress < trigger.u && currProgress >= trigger.u) {
      events.push(trigger.event);
    }
  }

  return events;
}
