export type DoveActivityMode =
  | 'perching'
  | 'walking'
  | 'ruffling'
  | 'bowing'
  | 'foraging'
  | 'flying';

export const FLY_AWAY_TOTAL_DURATION = 3.15; // ~3 seconds away before landing back on rock
export const RUFFLE_DURATION = 1.25;
export const BOW_COO_DURATION = 1.85;
export const FORAGE_DURATION = 2.6;

export interface DovePose {
  position: { x: number; y: number; z: number };
  bodyPitch: number;
  bodyYaw: number;
  bodyRoll: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  headOffsetZ: number;
  headOffsetY: number;
  collarPuff: number;
  wingFlap: number;
  wingSpread: number;
  wingFoldPitch: number;
  tailPitch: number;
  tailSpread: number;
  leftLegSwing: number;
  rightLegSwing: number;
  legTuck: number;
  ruffleJitter: number;
}

export interface DoveSimulationState {
  mode: DoveActivityMode;
  modeElapsed: number;
  totalElapsed: number;
  walkingEnabled: boolean;
  seedTarget: { x: number; z: number } | null;
  lastCooTimestamp: number;
}

export function createDoveSimulationState(): DoveSimulationState {
  return {
    mode: 'perching',
    modeElapsed: 0,
    totalElapsed: 0,
    walkingEnabled: false,
    seedTarget: null,
    lastCooTimestamp: -1,
  };
}

/**
 * Deterministic heightfield for the top surface crest of the grey sandstone boulder
 * so feet and dropped seeds sit flush on the stone geometry.
 */
export function rockSurfaceHeightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  const ridgeA = Math.sin(x * 2.1 + 0.4) * Math.cos(z * 1.9 - 0.3) * 0.055;
  const ridgeB = Math.sin((x + z) * 4.2) * 0.018;
  const dome = Math.exp(-r2 * 1.45) * 0.24 - 0.22;
  return dome + ridgeA + ridgeB;
}

/**
 * Authentic avian head-bobbing waveform (optokinetic thrust-and-hold):
 * rapidly thrusts head forward during phase [0..0.34] then holds steady in world space
 * while the body catches up across [0.34..1.0].
 */
export function computeHeadBobOffset(stridePhase: number): { z: number; y: number } {
  const p = ((stridePhase % 1) + 1) % 1;
  if (p < 0.34) {
    const t = p / 0.34;
    const smooth = t * t * (3 - 2 * t);
    return {
      z: (smooth - 0.3) * 0.095,
      y: Math.sin(t * Math.PI) * 0.016,
    };
  }
  const holdT = (p - 0.34) / 0.66;
  return {
    z: (0.7 - holdT) * 0.095,
    y: -Math.sin(holdT * Math.PI) * 0.008,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the complete articulated 3D flight trajectory & wing/tail kinematics
 * as the dove springs off the boulder, wheels outward into the cerulean sky,
 * and glides gracefully back onto the stone crest in ~3.15 seconds.
 */
export function evaluateFlightPose(
  elapsed: number,
  duration = FLY_AWAY_TOTAL_DURATION
): DovePose {
  const u = clamp01(elapsed / Math.max(0.01, duration));
  const perchY = rockSurfaceHeightAt(0, 0);

  // Crouch anticipation before spring-off [0..0.075]
  const crouchPhase = smoothstep(0.0, 0.04, u) * (1 - smoothstep(0.04, 0.085, u));
  const airborne = smoothstep(0.06, 0.13, u) * (1 - smoothstep(0.92, 1.0, u));

  // Curved figure-arc excursion sweeping visibly into upper cerulean sky -> banking loop -> swooping glide return
  const flightT = clamp01((u - 0.06) / 0.89);
  const loopAngle = flightT * Math.PI * 2;

  const arcEnvelope = Math.sin(flightT * Math.PI);
  const posX = -Math.sin(flightT * Math.PI) * 2.45 - Math.sin(loopAngle) * 0.45;
  const posY =
    perchY +
    Math.pow(arcEnvelope, 0.78) * 0.86 -
    crouchPhase * 0.05 +
    Math.sin(elapsed * 16.5) * 0.045 * airborne;
  const posZ = -Math.sin(flightT * Math.PI) * 4.85 + (1 - Math.cos(loopAngle)) * 0.4;

  // Tangent heading along curved arc so dove faces its flight vector cleanly
  const eps = 0.012;
  const ft2 = clamp01(flightT + eps);
  const la2 = ft2 * Math.PI * 2;
  const nx = -Math.sin(ft2 * Math.PI) * 2.35 - Math.sin(la2) * 0.45;
  const nz = -Math.sin(ft2 * Math.PI) * 4.85 + (1 - Math.cos(la2)) * 0.4;
  const dx = nx - posX;
  const dz = nz - posZ;
  const flightYaw =
    Math.hypot(dx, dz) > 0.001 && airborne > 0.05
      ? Math.atan2(dx, dz)
      : 0.28;

  // Smoothly blend yaw back to perched pose (facing right-forward ~0.25 rad) near touchdown
  const returnYawBlend = smoothstep(0.84, 1.0, u);
  const takeoffYawBlend = smoothstep(0.05, 0.16, u);
  const perchYaw = 0.28;
  let relYaw = flightYaw - perchYaw;
  while (relYaw > Math.PI) relYaw -= Math.PI * 2;
  while (relYaw < -Math.PI) relYaw += Math.PI * 2;
  const bodyYaw = perchYaw + relYaw * takeoffYawBlend * (1 - returnYawBlend);

  // Wingbeats: rapid clapping strokes on climb & touchdown, brief bowed-wing glide in return descent [0.64..0.85]
  const glideMask = smoothstep(0.58, 0.67, u) * (1 - smoothstep(0.82, 0.9, u));
  const activeFlap = airborne * (1 - glideMask * 0.85);
  const wingFlap =
    Math.sin(elapsed * 26.0) * 1.08 * activeFlap - glideMask * 0.24;
  const wingSpread = airborne * 0.96 + crouchPhase * 0.35;

  // Pitch up slightly during climb, level during sweep, pitch up firmly to flare on landing
  const climbPitch = -smoothstep(0.06, 0.24, u) * (1 - smoothstep(0.32, 0.55, u)) * 0.38;
  const flarePitch = -smoothstep(0.8, 0.92, u) * (1 - smoothstep(0.94, 1.0, u)) * 0.42;
  const crouchPitch = crouchPhase * 0.32;
  const bodyPitch = crouchPitch + climbPitch + flarePitch;

  const bankRoll = Math.sin(flightT * Math.PI * 2) * 0.36 * airborne;
  const tailSpread = Math.max(
    crouchPhase * 0.5,
    airborne * (0.65 + glideMask * 0.35 + smoothstep(0.78, 0.96, u) * 0.45)
  );

  const legTuck = smoothstep(0.1, 0.24, u) * (1 - smoothstep(0.8, 0.94, u));

  return {
    position: { x: posX, y: posY, z: posZ },
    bodyPitch,
    bodyYaw,
    bodyRoll: bankRoll,
    headPitch: -bodyPitch * 0.45,
    headYaw: 0,
    headRoll: -bankRoll * 0.3,
    headOffsetZ: 0.02 * airborne,
    headOffsetY: 0,
    collarPuff: 0,
    wingFlap,
    wingSpread,
    wingFoldPitch: (1 - wingSpread) * 0.12,
    tailPitch: airborne * 0.28 + smoothstep(0.82, 0.96, u) * 0.34,
    tailSpread,
    leftLegSwing: legTuck * -0.45,
    rightLegSwing: legTuck * -0.45,
    legTuck,
    ruffleJitter: 0,
  };
}

export function triggerDoveAction(
  state: DoveSimulationState,
  action: 'fly' | 'walkToggle' | 'ruffle' | 'bow' | 'seed',
  seedPos?: { x: number; z: number }
): DoveSimulationState {
  if (state.mode === 'flying') {
    return state;
  }

  if (action === 'fly') {
    return {
      ...state,
      mode: 'flying',
      modeElapsed: 0,
      seedTarget: null,
    };
  }

  if (action === 'walkToggle') {
    const nextWalk = !state.walkingEnabled;
    return {
      ...state,
      walkingEnabled: nextWalk,
      mode: nextWalk ? 'walking' : 'perching',
      modeElapsed: 0,
      seedTarget: null,
    };
  }

  if (action === 'ruffle') {
    return {
      ...state,
      mode: 'ruffling',
      modeElapsed: 0,
    };
  }

  if (action === 'bow') {
    return {
      ...state,
      mode: 'bowing',
      modeElapsed: 0,
      lastCooTimestamp: state.totalElapsed,
    };
  }

  if (action === 'seed') {
    return {
      ...state,
      mode: 'foraging',
      modeElapsed: 0,
      seedTarget: seedPos ?? { x: 0.16, z: 0.14 },
    };
  }

  return state;
}

export function stepDoveSimulation(
  state: DoveSimulationState,
  dt: number
): { nextState: DoveSimulationState; pose: DovePose } {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  const totalElapsed = state.totalElapsed + safeDt;
  let mode = state.mode;
  let modeElapsed = state.modeElapsed + safeDt;
  let seedTarget = state.seedTarget;

  if (mode === 'flying' && modeElapsed >= FLY_AWAY_TOTAL_DURATION) {
    mode = state.walkingEnabled ? 'walking' : 'perching';
    modeElapsed = 0;
  } else if (mode === 'ruffling' && modeElapsed >= RUFFLE_DURATION) {
    mode = state.walkingEnabled ? 'walking' : 'perching';
    modeElapsed = 0;
  } else if (mode === 'bowing' && modeElapsed >= BOW_COO_DURATION) {
    mode = state.walkingEnabled ? 'walking' : 'perching';
    modeElapsed = 0;
  } else if (mode === 'foraging' && modeElapsed >= FORAGE_DURATION) {
    mode = state.walkingEnabled ? 'walking' : 'perching';
    modeElapsed = 0;
    seedTarget = null;
  }

  const nextState: DoveSimulationState = {
    ...state,
    mode,
    modeElapsed,
    totalElapsed,
    seedTarget,
  };

  if (mode === 'flying') {
    return {
      nextState,
      pose: evaluateFlightPose(modeElapsed, FLY_AWAY_TOTAL_DURATION),
    };
  }

  // Calm perched baseline matching Laughing_Dove_3D_89d65c2f.png silhouette
  const breath = Math.sin(totalElapsed * 2.1);
  const idleLookYaw =
    Math.sin(totalElapsed * 0.72) * 0.24 + Math.sin(totalElapsed * 1.95) * 0.08;
  const idleLookPitch = Math.sin(totalElapsed * 0.95) * 0.06;

  if (mode === 'walking') {
    // Methodical circular foraging walk across the flat upper rock crest with authentic head-bobbing
    const orbitAngle = totalElapsed * 0.95;
    const walkRadius = 0.24;
    const wx = Math.cos(orbitAngle) * walkRadius;
    const wz = Math.sin(orbitAngle) * walkRadius;
    const wy = rockSurfaceHeightAt(wx, wz);

    // Direction tangent to circle
    const walkYaw = Math.atan2(-Math.sin(orbitAngle), Math.cos(orbitAngle));
    const strideFreq = 2.6;
    const bob = computeHeadBobOffset(totalElapsed * strideFreq);
    const legAngle = Math.sin(totalElapsed * strideFreq * Math.PI * 2) * 0.38;

    // Occasional quick downward seed-peck dip every ~3.4s
    const peckCycle = (totalElapsed * 0.3) % 1;
    const peckDip = smoothstep(0.75, 0.86, peckCycle) * (1 - smoothstep(0.86, 0.98, peckCycle));

    return {
      nextState,
      pose: {
        position: { x: wx, y: wy + Math.abs(legAngle) * 0.012, z: wz },
        bodyPitch: 0.14 + peckDip * 0.42,
        bodyYaw: walkYaw,
        bodyRoll: legAngle * 0.14,
        headPitch: peckDip * 0.58 + Math.sin(totalElapsed * 3.1) * 0.04,
        headYaw: Math.sin(totalElapsed * 1.4) * 0.18,
        headRoll: 0,
        headOffsetZ: bob.z,
        headOffsetY: bob.y - peckDip * 0.04,
        collarPuff: 0.05,
        wingFlap: 0,
        wingSpread: peckDip * 0.08,
        wingFoldPitch: 0.08,
        tailPitch: 0.05 + peckDip * 0.18,
        tailSpread: 0.06,
        leftLegSwing: legAngle,
        rightLegSwing: -legAngle,
        legTuck: 0,
        ruffleJitter: 0,
      },
    };
  }

  if (mode === 'foraging' && seedTarget) {
    // Step smoothly toward dropped seed on rock, peck twice, return to crest
    const p = clamp01(modeElapsed / FORAGE_DURATION);
    const walkOut = smoothstep(0.0, 0.32, p);
    const walkBack = smoothstep(0.68, 1.0, p);
    const blendPos = walkOut * (1 - walkBack);
    const fx = seedTarget.x * blendPos;
    const fz = seedTarget.z * blendPos;
    const fy = rockSurfaceHeightAt(fx, fz);

    const isStepping = (p > 0.02 && p < 0.34) || (p > 0.66 && p < 0.98);
    const bob = isStepping ? computeHeadBobOffset(modeElapsed * 2.8) : { z: 0, y: 0 };
    const legAngle = isStepping ? Math.sin(modeElapsed * 17.5) * 0.36 : 0;

    const peck1 = smoothstep(0.35, 0.44, p) * (1 - smoothstep(0.44, 0.53, p));
    const peck2 = smoothstep(0.51, 0.59, p) * (1 - smoothstep(0.59, 0.67, p));
    const peckAmount = Math.max(peck1, peck2);

    const targetYaw =
      p > 0.65
        ? Math.atan2(-fx, -fz) * (1 - walkBack) + 0.28 * walkBack
        : Math.atan2(seedTarget.x, seedTarget.z);

    return {
      nextState,
      pose: {
        position: { x: fx, y: fy, z: fz },
        bodyPitch: 0.12 + peckAmount * 0.48,
        bodyYaw: targetYaw,
        bodyRoll: legAngle * 0.12,
        headPitch: 0.2 + peckAmount * 0.68,
        headYaw: 0,
        headRoll: 0,
        headOffsetZ: bob.z,
        headOffsetY: bob.y - peckAmount * 0.06,
        collarPuff: 0.08,
        wingFlap: peckAmount * 0.1,
        wingSpread: peckAmount * 0.12,
        wingFoldPitch: 0.1,
        tailPitch: 0.08 + peckAmount * 0.2,
        tailSpread: 0.1,
        leftLegSwing: legAngle,
        rightLegSwing: -legAngle,
        legTuck: 0,
        ruffleJitter: 0,
      },
    };
  }

  if (mode === 'ruffling') {
    const p = clamp01(modeElapsed / RUFFLE_DURATION);
    const envelope = Math.sin(p * Math.PI);
    const shake = Math.sin(modeElapsed * 42.0) * envelope;
    return {
      nextState,
      pose: {
        position: { x: 0, y: rockSurfaceHeightAt(0, 0), z: 0 },
        bodyPitch: 0.06,
        bodyYaw: 0.28 + shake * 0.07,
        bodyRoll: shake * 0.19,
        headPitch: -0.04,
        headYaw: -shake * 0.28,
        headRoll: -shake * 0.22,
        headOffsetZ: 0,
        headOffsetY: -envelope * 0.02,
        collarPuff: envelope * 0.65,
        wingFlap: Math.sin(modeElapsed * 34.0) * 0.34 * envelope,
        wingSpread: envelope * 0.42,
        wingFoldPitch: 0.1,
        tailPitch: envelope * 0.18,
        tailSpread: envelope * 0.6,
        leftLegSwing: 0,
        rightLegSwing: 0,
        legTuck: 0,
        ruffleJitter: envelope,
      },
    };
  }

  if (mode === 'bowing') {
    // Rhythmic perched courtship bowing + puffed speckled throat collar
    const p = clamp01(modeElapsed / BOW_COO_DURATION);
    const bowWave = Math.pow(Math.max(0, Math.sin(p * Math.PI * 2)), 1.3);
    const chestPuff = Math.sin(p * Math.PI);
    return {
      nextState,
      pose: {
        position: { x: 0, y: rockSurfaceHeightAt(0, 0), z: 0 },
        bodyPitch: bowWave * 0.44,
        bodyYaw: 0.28 + Math.sin(p * Math.PI) * 0.12,
        bodyRoll: 0,
        headPitch: bowWave * 0.22 - 0.12 * chestPuff,
        headYaw: 0,
        headRoll: 0,
        headOffsetZ: bowWave * 0.045,
        headOffsetY: -bowWave * 0.025,
        collarPuff: chestPuff * 0.9,
        wingFlap: bowWave * 0.06,
        wingSpread: bowWave * 0.09,
        wingFoldPitch: 0.12,
        tailPitch: -bowWave * 0.26,
        tailSpread: bowWave * 0.28,
        leftLegSwing: 0,
        rightLegSwing: 0,
        legTuck: 0,
        ruffleJitter: 0,
      },
    };
  }

  // Default calm perched stance atop rock summit
  return {
    nextState,
    pose: {
      position: { x: 0, y: rockSurfaceHeightAt(0, 0), z: 0 },
      bodyPitch: breath * 0.015,
      bodyYaw: 0.28,
      bodyRoll: Math.sin(totalElapsed * 1.1) * 0.012,
      headPitch: idleLookPitch,
      headYaw: idleLookYaw,
      headRoll: Math.sin(totalElapsed * 0.65) * 0.04,
      headOffsetZ: 0,
      headOffsetY: breath * 0.004,
      collarPuff: breath * 0.04 + 0.04,
      wingFlap: 0,
      wingSpread: 0,
      wingFoldPitch: 0.1,
      tailPitch: breath * 0.012,
      tailSpread: 0.04,
      leftLegSwing: 0,
      rightLegSwing: 0,
      legTuck: 0,
      ruffleJitter: 0,
    },
  };
}
