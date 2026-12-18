import * as THREE from 'three/webgpu';

export const SPHERE_RADIUS = 1.92;
export const INNER_RADIUS = SPHERE_RADIUS * 0.955;

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function sampleRainbowRgb(hue01: number): [number, number, number] {
  const h = ((hue01 % 1) + 1) % 1;
  const a = h * Math.PI * 2;
  const r = Math.min(0.98, Math.max(0.04, 0.48 + 0.5 * Math.cos(a)));
  const g = Math.min(0.94, Math.max(0.04, 0.42 + 0.48 * Math.cos(a + 2.094395)));
  const b = Math.min(0.98, Math.max(0.04, 0.5 + 0.5 * Math.cos(a + 4.18879)));
  return [r, g, b];
}

export type PoleAxis = 'vertical' | 'horizontal';

export interface DualPoleFilamentGeometry {
  linePositions: Float32Array;
  /** vec4(t, strandIndex, axisFlag [0=vertical, 1=horizontal], colorSeed) */
  lineMeta: Float32Array;
  pointPositions: Float32Array;
  /** vec4(t, strandIndex, axisFlag [0=vertical, 1=horizontal], colorSeed) */
  pointMeta: Float32Array;
  strandAnchors: Array<{
    axis: PoleAxis;
    baseAngle: number;
    phiStart: number;
    phiEnd: number;
    amp1: number;
    amp2: number;
    phase1: number;
    phase2: number;
    jitterOffset: number;
  }>;
  stepsPerStrand: number;
  verticalCount: number;
  horizontalCount: number;
}

/**
 * Evaluates a point along either a vertical (Top Pole +Y -> Bottom Pole -Y)
 * or horizontal (Left Pole -X -> Right Pole +X) curved strand on the sphere surface.
 */
export function evaluatePoleStrandPoint(
  anchor: DualPoleFilamentGeometry['strandAnchors'][number],
  t: number,
  radius = INNER_RADIUS
): [number, number, number] {
  const clampedT = Math.max(0, Math.min(1, t));
  const phi = anchor.phiStart + (anchor.phiEnd - anchor.phiStart) * clampedT;
  const meander =
    anchor.amp1 * Math.sin(clampedT * Math.PI * 2.1 + anchor.phase1) * Math.sin(clampedT * Math.PI) +
    anchor.amp2 * Math.sin(clampedT * Math.PI * 5.2 + anchor.phase2) * Math.sin(clampedT * Math.PI);
  const angle = anchor.baseAngle + meander;
  const rLocal = radius * (1.0 - 0.008 * Math.sin(clampedT * Math.PI * 4.0 + anchor.phase1));
  const sinPhi = Math.sin(phi);

  if (anchor.axis === 'vertical') {
    // Top pole (+Y) at t=0 -> Bottom pole (-Y) at t=1
    return [
      rLocal * sinPhi * Math.cos(angle),
      rLocal * Math.cos(phi),
      rLocal * sinPhi * Math.sin(angle),
    ];
  }

  // Left pole (-X) at t=0 -> Right pole (+X) at t=1 across longitudes
  return [
    -rLocal * Math.cos(phi),
    rLocal * sinPhi * Math.cos(angle),
    rLocal * sinPhi * Math.sin(angle),
  ];
}

/**
 * Generates uniform, densely packed curved strands both vertically (Top -> Bottom poles)
 * and horizontally along the latitude/longitude sweep (Left -> Right poles).
 */
export function generateDualPoleFilaments(
  verticalCount = 72,
  horizontalCount = 64,
  stepsPerStrand = 44,
  radius = INNER_RADIUS
): DualPoleFilamentGeometry {
  const totalStrands = verticalCount + horizontalCount;
  const ptsPerStrand = stepsPerStrand + 1;
  const totalPts = totalStrands * ptsPerStrand;
  const totalLineVerts = totalStrands * stepsPerStrand * 2;

  const pointPositions = new Float32Array(totalPts * 3);
  const pointMeta = new Float32Array(totalPts * 4);
  const linePositions = new Float32Array(totalLineVerts * 3);
  const lineMeta = new Float32Array(totalLineVerts * 4);
  const strandAnchors: DualPoleFilamentGeometry['strandAnchors'] = [];

  let ptCursor = 0;
  let lineCursor = 0;

  for (let s = 0; s < totalStrands; s++) {
    const isHorizontal = s >= verticalCount;
    const localIdx = isHorizontal ? s - verticalCount : s;
    const axisCount = isHorizontal ? horizontalCount : verticalCount;
    const seedSalt = isHorizontal ? 500 : 0;

    const anchor: DualPoleFilamentGeometry['strandAnchors'][number] = {
      axis: isHorizontal ? 'horizontal' : 'vertical',
      baseAngle:
        (localIdx / axisCount) * Math.PI * 2 +
        (pseudoRand((localIdx + seedSalt) * 3.1) - 0.5) * 0.08,
      phiStart: 0.16 + pseudoRand((localIdx + seedSalt) * 7.3) * 0.08,
      phiEnd: Math.PI - 0.14 - pseudoRand((localIdx + seedSalt) * 11.9) * 0.07,
      amp1: (pseudoRand((localIdx + seedSalt) * 17.1) - 0.5) * 0.4,
      amp2: (pseudoRand((localIdx + seedSalt) * 29.7) - 0.5) * 0.16,
      phase1: pseudoRand((localIdx + seedSalt) * 43.3) * Math.PI * 2,
      phase2: pseudoRand((localIdx + seedSalt) * 61.7) * Math.PI * 2,
      jitterOffset: Math.sin((localIdx / axisCount) * Math.PI * 6.0 + seedSalt) * 0.045,
    };
    strandAnchors.push(anchor);

    const axisFlag = isHorizontal ? 1.0 : 0.0;
    const strandBaseHue =
      (localIdx / Math.max(1, axisCount) + pseudoRand((localIdx + seedSalt + 1) * 41.3) * 0.08) % 1;
    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    let prevT = 0;
    let prevColor = 0;

    for (let k = 0; k <= stepsPerStrand; k++) {
      const t = k / stepsPerStrand;
      const [x, y, z] = evaluatePoleStrandPoint(anchor, t, radius);
      const colSeed = (strandBaseHue + t * 0.14) % 1;

      pointPositions[ptCursor * 3] = x;
      pointPositions[ptCursor * 3 + 1] = y;
      pointPositions[ptCursor * 3 + 2] = z;
      pointMeta[ptCursor * 4] = t;
      pointMeta[ptCursor * 4 + 1] = s;
      pointMeta[ptCursor * 4 + 2] = axisFlag;
      pointMeta[ptCursor * 4 + 3] = colSeed;
      ptCursor++;

      if (k > 0) {
        linePositions[lineCursor * 3] = prevX;
        linePositions[lineCursor * 3 + 1] = prevY;
        linePositions[lineCursor * 3 + 2] = prevZ;
        lineMeta[lineCursor * 4] = prevT;
        lineMeta[lineCursor * 4 + 1] = s;
        lineMeta[lineCursor * 4 + 2] = axisFlag;
        lineMeta[lineCursor * 4 + 3] = prevColor;
        lineCursor++;

        linePositions[lineCursor * 3] = x;
        linePositions[lineCursor * 3 + 1] = y;
        linePositions[lineCursor * 3 + 2] = z;
        lineMeta[lineCursor * 4] = t;
        lineMeta[lineCursor * 4 + 1] = s;
        lineMeta[lineCursor * 4 + 2] = axisFlag;
        lineMeta[lineCursor * 4 + 3] = colSeed;
        lineCursor++;
      }

      prevX = x;
      prevY = y;
      prevZ = z;
      prevT = t;
      prevColor = colSeed;
    }
  }

  return {
    linePositions,
    lineMeta,
    pointPositions,
    pointMeta,
    strandAnchors,
    stepsPerStrand,
    verticalCount,
    horizontalCount,
  };
}

export interface StrandWaveState {
  strandIndex: number;
  axis: PoleAxis;
  alive: boolean;
  /** Cutoff progress [0..1.16] where the head particle currently sits (frozen upon death) */
  headT: number;
  /** Dissolve fade multiplier [0..1] (1 when alive, fades to 0 after collision kill) */
  aliveOpacity: number;
  /** 1 while leading head lives, 0 immediately when killed by collision */
  headAlive: number;
  deathTimer: number;
}

export interface OuterBlueBurstSpark {
  dirX: number;
  dirY: number;
  dirZ: number;
  speed: number;
  size: number;
  shade: number;
}

export interface OuterBlueBurst {
  /** Nearest outer-surface origin position on SPHERE_RADIUS */
  surfaceX: number;
  surfaceY: number;
  surfaceZ: number;
  /** Outward surface normal */
  normX: number;
  normY: number;
  normZ: number;
  age: number;
  duration: number;
  active: boolean;
  sparks: OuterBlueBurstSpark[];
}

export interface DualPoleWaveSimulation {
  geometry: DualPoleFilamentGeometry;
  innerRadius: number;
  outerRadius: number;
  verticalCycle: number;
  horizontalCycle: number;
  horizontalPauseTimer: number;
  horizontalSpeed: number;
  strands: StrandWaveState[];
  outerBlueBursts: OuterBlueBurst[];
  collisionRadius: number;
  rngCounter: number;
}

function createOuterBlueSparks(seedBase: number, count = 48): OuterBlueBurstSpark[] {
  const sparks: OuterBlueBurstSpark[] = [];
  for (let i = 0; i < count; i++) {
    const theta = pseudoRand(seedBase + i * 3.1) * Math.PI * 2;
    const tanSpread = 0.28 + pseudoRand(seedBase + i * 6.7) * 1.05;
    sparks.push({
      dirX: Math.cos(theta) * tanSpread,
      dirY: Math.sin(theta) * tanSpread,
      dirZ: 0.65 + pseudoRand(seedBase + i * 11.3) * 0.95,
      speed: 0.3 + pseudoRand(seedBase + i * 17.9) * 0.52,
      size: 2.6 + pseudoRand(seedBase + i * 23.7) * 4.4,
      shade: pseudoRand(seedBase + i * 31.3),
    });
  }
  return sparks;
}

export function createDualPoleWaveSimulation(
  geometry: DualPoleFilamentGeometry,
  outerRadius = SPHERE_RADIUS,
  collisionRadius = 0.22
): DualPoleWaveSimulation {
  const strands: StrandWaveState[] = geometry.strandAnchors.map((anchor, idx) => ({
    strandIndex: idx,
    axis: anchor.axis,
    alive: true,
    headT: 0.22 + anchor.jitterOffset,
    aliveOpacity: 1,
    headAlive: 1,
    deathTimer: 0,
  }));

  const outerBlueBursts: OuterBlueBurst[] = Array.from({ length: 18 }, (_, i) => ({
    surfaceX: 0,
    surfaceY: 0,
    surfaceZ: 0,
    normX: 0,
    normY: 1,
    normZ: 0,
    age: 0,
    duration: 2.0,
    active: false,
    sparks: createOuterBlueSparks(i * 307.1 + 17.3, 48),
  }));

  return {
    geometry,
    innerRadius: INNER_RADIUS,
    outerRadius,
    verticalCycle: 0.14,
    horizontalCycle: 0.16,
    horizontalPauseTimer: 0,
    horizontalSpeed: 0.23,
    strands,
    outerBlueBursts,
    collisionRadius,
    rngCounter: 1,
  };
}

/**
 * Projects an interior collision position radially outward to the nearest point
 * on the outer surface of the sphere and activates a bright blue burst there.
 */
export function spawnNearestOuterBlueBurst(
  sim: DualPoleWaveSimulation,
  collisionX: number,
  collisionY: number,
  collisionZ: number
): OuterBlueBurst {
  const len = Math.hypot(collisionX, collisionY, collisionZ) || 1;
  const nx = collisionX / len;
  const ny = collisionY / len;
  const nz = collisionZ / len;

  // Throttle overlapping bursts at almost the exact same outer spot
  for (const existing of sim.outerBlueBursts) {
    if (existing.active && existing.age < 0.24) {
      const dotSame = existing.normX * nx + existing.normY * ny + existing.normZ * nz;
      if (dotSame > 0.975) return existing;
    }
  }

  let slot = sim.outerBlueBursts.find((b) => !b.active);
  if (!slot) {
    slot = sim.outerBlueBursts.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
  }

  const rSurface = sim.outerRadius * 1.015;
  slot.normX = nx;
  slot.normY = ny;
  slot.normZ = nz;
  slot.surfaceX = nx * rSurface;
  slot.surfaceY = ny * rSurface;
  slot.surfaceZ = nz * rSurface;
  slot.age = 0;
  slot.duration = 2.0;
  slot.active = true;
  return slot;
}

function smoothstepJS(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Advances both cohesive vertical (Top->Bottom) and irregular-interval horizontal (Left->Right)
 * rainbow waves, kills colliding leading particles cleanly, and spawns bright blue bursts on the
 * nearest outer surface to each collision.
 */
export function stepDualPoleWaveSimulation(
  sim: DualPoleWaveSimulation,
  dt: number
): number {
  const nextRand = () => {
    sim.rngCounter += 1;
    return pseudoRand(sim.rngCounter * 19.37 + 7.1);
  };

  // 1. Advance continuous Top->Bottom vertical rainbow cascade
  const prevVerticalCycle = sim.verticalCycle;
  sim.verticalCycle = (sim.verticalCycle + dt * 0.22) % 1.0;
  const verticalReset = sim.verticalCycle < prevVerticalCycle;

  // 2. Advance Left->Right horizontal rainbow cascade with irregular wave intervals
  let horizontalReset = false;
  if (sim.horizontalPauseTimer > 0) {
    sim.horizontalPauseTimer -= dt;
    if (sim.horizontalPauseTimer <= 0) {
      sim.horizontalCycle = 0;
      sim.horizontalSpeed = 0.21 + nextRand() * 0.1;
      horizontalReset = true;
    }
  } else {
    sim.horizontalCycle += dt * sim.horizontalSpeed;
    if (sim.horizontalCycle >= 1.0) {
      sim.horizontalCycle = 1.0;
      // Irregular pause before next Left->Right sweep across longitudes
      sim.horizontalPauseTimer = 0.25 + nextRand() * 1.15;
    }
  }

  const vertFront = smoothstepJS(0.0, 0.78, sim.verticalCycle) * 1.15;
  const horizFront =
    sim.horizontalPauseTimer > 0
      ? -0.2
      : smoothstepJS(0.0, 0.78, sim.horizontalCycle) * 1.15;

  const vertHeads: Array<{ idx: number; x: number; y: number; z: number }> = [];
  const horizHeads: Array<{ idx: number; x: number; y: number; z: number }> = [];

  for (let i = 0; i < sim.strands.length; i++) {
    const st = sim.strands[i];
    const anchor = sim.geometry.strandAnchors[i];

    if (st.axis === 'vertical') {
      if (verticalReset) {
        st.alive = true;
        st.headAlive = 1;
        st.aliveOpacity = 1;
        st.deathTimer = 0;
      }
      if (st.alive) {
        st.headT = Math.max(0, Math.min(1.16, vertFront - anchor.jitterOffset));
        if (st.headT >= 0.08 && st.headT <= 0.94) {
          const [x, y, z] = evaluatePoleStrandPoint(anchor, st.headT, sim.innerRadius);
          vertHeads.push({ idx: i, x, y, z });
        }
      } else {
        st.deathTimer += dt;
        st.aliveOpacity = Math.max(0, 1.0 - st.deathTimer / 0.55);
      }
    } else {
      if (horizontalReset) {
        st.alive = true;
        st.headAlive = 1;
        st.aliveOpacity = 1;
        st.deathTimer = 0;
      }
      if (sim.horizontalPauseTimer > 0) {
        st.headT = -0.2;
        st.aliveOpacity = 0;
        st.headAlive = 0;
      } else if (st.alive) {
        st.headT = Math.max(0, Math.min(1.16, horizFront - anchor.jitterOffset));
        if (st.headT >= 0.08 && st.headT <= 0.94) {
          const [x, y, z] = evaluatePoleStrandPoint(anchor, st.headT, sim.innerRadius);
          horizHeads.push({ idx: i, x, y, z });
        }
      } else {
        st.deathTimer += dt;
        st.aliveOpacity = Math.max(0, 1.0 - st.deathTimer / 0.55);
      }
    }
  }

  // 3. Detect 3D leading-particle collisions between Top->Bottom & Left->Right waves
  let collisionsThisStep = 0;
  const r2 = sim.collisionRadius * sim.collisionRadius;

  for (const vh of vertHeads) {
    const vStrand = sim.strands[vh.idx];
    if (!vStrand.alive) continue;

    for (const hh of horizHeads) {
      const hStrand = sim.strands[hh.idx];
      if (!hStrand.alive) continue;

      const dx = vh.x - hh.x;
      const dy = vh.y - hh.y;
      const dz = vh.z - hh.z;
      if (dx * dx + dy * dy + dz * dz <= r2) {
        // Kill both leading particles / colliding strands cleanly
        vStrand.alive = false;
        vStrand.headAlive = 0;
        vStrand.deathTimer = 0;

        hStrand.alive = false;
        hStrand.headAlive = 0;
        hStrand.deathTimer = 0;

        // Spawn bright blue burst on the nearest outer surface to the collision point
        spawnNearestOuterBlueBurst(
          sim,
          (vh.x + hh.x) * 0.5,
          (vh.y + hh.y) * 0.5,
          (vh.z + hh.z) * 0.5
        );
        collisionsThisStep++;
        break;
      }
    }
  }

  // 4. Advance bright blue outer-surface bursts
  for (const burst of sim.outerBlueBursts) {
    if (!burst.active) continue;
    burst.age += dt;
    if (burst.age >= burst.duration) {
      burst.active = false;
    }
  }

  return collisionsThisStep;
}

export interface OuterParticleData {
  positions: Float32Array;
  params: Float32Array;
  uvs: Float32Array;
}

export function generateOuterCoronaParticles(
  count = 3200,
  radius = SPHERE_RADIUS
): OuterParticleData {
  const positions = new Float32Array(count * 3);
  const params = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const u1 = pseudoRand(i * 1.13 + 0.5);
    const u2 = pseudoRand(i * 2.71 + 1.9);
    const u3 = pseudoRand(i * 4.97 + 3.1);
    const u4 = pseudoRand(i * 7.53 + 5.7);

    const baseTheta = u1 * Math.PI * 2;
    const theta = baseTheta + Math.sin(baseTheta * 5.0 + u2 * 6.0) * 0.14;
    const cosPhi = 1 - 2 * u2;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const phi = Math.acos(Math.max(-1, Math.min(1, cosPhi)));

    const flareBias = Math.pow(u3, 2.35);
    const crestWave = Math.pow(
      0.5 +
        0.5 *
          Math.sin(theta * 4.0 + phi * 3.0) *
          Math.cos(theta * 3.0 - phi * 5.0),
      1.35
    );
    const r = radius * (1.005 + flareBias * (0.09 + crestWave * 0.21));

    positions[i * 3] = r * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = r * cosPhi;
    positions[i * 3 + 2] = r * sinPhi * Math.sin(theta);

    params[i * 3] = flareBias;
    params[i * 3 + 1] = u4;
    params[i * 3 + 2] = Math.pow(pseudoRand(i * 11.17), 1.9);

    uvs[i * 2] = theta / (Math.PI * 2);
    uvs[i * 2 + 1] = phi / Math.PI;
  }

  return { positions, params, uvs };
}

export interface BurstSite {
  direction: THREE.Vector3;
  freqA: number;
  freqB: number;
  freqC: number;
  phaseA: number;
  phaseB: number;
  threshold: number;
}

export function generateBurstSites(siteCount = 8): BurstSite[] {
  const sites: BurstSite[] = [];
  for (let i = 0; i < siteCount; i++) {
    const theta = pseudoRand(i * 19.3 + 4.1) * Math.PI * 2;
    const cosPhi = (pseudoRand(i * 23.7 + 8.3) - 0.5) * 1.72;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const direction = new THREE.Vector3(
      sinPhi * Math.cos(theta),
      cosPhi,
      sinPhi * Math.sin(theta)
    ).normalize();

    sites.push({
      direction,
      freqA: 0.95 + pseudoRand(i * 31.1) * 0.85,
      freqB: 1.73 + pseudoRand(i * 47.9) * 1.15,
      freqC: 0.51 + pseudoRand(i * 59.3) * 0.55,
      phaseA: pseudoRand(i * 71.7) * Math.PI * 2,
      phaseB: pseudoRand(i * 89.9) * Math.PI * 2,
      threshold: 0.16 + pseudoRand(i * 101.3) * 0.16,
    });
  }
  return sites;
}

export function computeBurstSiteIntensities(timeSec: number, sites: BurstSite[]): number[] {
  return sites.map((site) => {
    const w1 = Math.sin(timeSec * site.freqA + site.phaseA);
    const w2 = Math.sin(timeSec * site.freqB + site.phaseB);
    const w3 = Math.cos(timeSec * site.freqC - site.phaseA * 0.7);
    const combined = w1 * 0.48 + w2 * 0.34 + w3 * 0.36;
    if (combined <= site.threshold) return 0;
    const excess = (combined - site.threshold) / Math.max(0.15, 1.0 - site.threshold);
    return Math.min(1, Math.pow(excess, 1.05) * 1.35);
  });
}

export interface BurstCoronaParticleData {
  positions: Float32Array;
  params: Float32Array;
}

export function generateBurstCoronaParticles(
  sites: BurstSite[],
  particlesPerSite = 165,
  radius = SPHERE_RADIUS
): BurstCoronaParticleData {
  const total = sites.length * particlesPerSite;
  const positions = new Float32Array(total * 3);
  const params = new Float32Array(total * 3);

  const up = new THREE.Vector3(0, 1, 0);
  const orthoA = new THREE.Vector3();
  const orthoB = new THREE.Vector3();
  const ptDir = new THREE.Vector3();

  let cursor = 0;
  for (let s = 0; s < sites.length; s++) {
    const center = sites[s].direction;
    if (Math.abs(center.dot(up)) > 0.92) {
      orthoA.set(1, 0, 0).cross(center).normalize();
    } else {
      orthoA.copy(up).cross(center).normalize();
    }
    orthoB.copy(center).cross(orthoA).normalize();

    for (let k = 0; k < particlesPerSite; k++) {
      const idx = s * particlesPerSite + k;
      const angle = pseudoRand(idx * 5.7 + 1.3) * Math.PI * 2;
      const spread = Math.pow(pseudoRand(idx * 9.3 + 2.9), 1.45) * 0.24;
      const flare = Math.pow(pseudoRand(idx * 14.1 + 4.7), 1.35);

      ptDir
        .copy(center)
        .addScaledVector(orthoA, Math.cos(angle) * spread)
        .addScaledVector(orthoB, Math.sin(angle) * spread)
        .normalize();

      const r = radius * (1.006 + flare * 0.045);
      positions[cursor * 3] = ptDir.x * r;
      positions[cursor * 3 + 1] = ptDir.y * r;
      positions[cursor * 3 + 2] = ptDir.z * r;

      params[cursor * 3] = flare;
      params[cursor * 3 + 1] = pseudoRand(idx * 21.1);
      params[cursor * 3 + 2] = 0.25 + pseudoRand(idx * 37.3) * 0.75;
      cursor++;
    }
  }

  return { positions, params };
}
