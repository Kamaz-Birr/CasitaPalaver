import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_RADIUS,
  SPHERE_RADIUS,
  computeBurstSiteIntensities,
  createDualPoleWaveSimulation,
  evaluatePoleStrandPoint,
  generateBurstCoronaParticles,
  generateBurstSites,
  generateDualPoleFilaments,
  generateOuterCoronaParticles,
  stepDualPoleWaveSimulation,
} from './landingSphereMath';

test('generateDualPoleFilaments builds uniform vertical (Top->Bottom) and horizontal (Left->Right) waves', () => {
  const geo = generateDualPoleFilaments(20, 18, 24, INNER_RADIUS);
  assert.equal(geo.verticalCount, 20);
  assert.equal(geo.horizontalCount, 18);
  assert.equal(geo.strandAnchors.length, 38);

  const ptsPerStrand = geo.stepsPerStrand + 1;
  // Vertical strands run from Top Pole (+Y) to Bottom Pole (-Y)
  for (let s = 0; s < geo.verticalCount; s++) {
    const startIdx = s * ptsPerStrand;
    const endIdx = startIdx + geo.stepsPerStrand;
    assert.ok(geo.pointPositions[startIdx * 3 + 1] > INNER_RADIUS * 0.9, 'Vertical strand begins at Top Pole');
    assert.ok(geo.pointPositions[endIdx * 3 + 1] < -INNER_RADIUS * 0.9, 'Vertical strand ends at Bottom Pole');
  }

  // Horizontal strands run from Left Pole (-X) to Right Pole (+X)
  for (let s = geo.verticalCount; s < geo.strandAnchors.length; s++) {
    const startIdx = s * ptsPerStrand;
    const endIdx = startIdx + geo.stepsPerStrand;
    assert.ok(geo.pointPositions[startIdx * 3] < -INNER_RADIUS * 0.9, 'Horizontal strand begins at Left Pole');
    assert.ok(geo.pointPositions[endIdx * 3] > INNER_RADIUS * 0.9, 'Horizontal strand ends at Right Pole');
  }
});

test('generateOuterCoronaParticles populates exterior shell outside sphere boundary', () => {
  const count = 600;
  const { positions, params } = generateOuterCoronaParticles(count, SPHERE_RADIUS);
  assert.equal(positions.length, count * 3);
  assert.equal(params.length, count * 3);

  let maxR = 0;
  for (let i = 0; i < count; i++) {
    const r = Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    assert.ok(r >= SPHERE_RADIUS, 'Outer particles must stay strictly outside sphere radius');
    if (r > maxR) maxR = r;
  }
  assert.ok(maxR > SPHERE_RADIUS * 1.15 && maxR < SPHERE_RADIUS * 1.48, 'Corona flares beyond shell within bounds');
});

test('irregular surface bursts cluster around random outer areas and spike asynchronously', () => {
  const sites = generateBurstSites(8);
  assert.equal(sites.length, 8);

  const { positions, params } = generateBurstCoronaParticles(sites, 50, SPHERE_RADIUS);
  assert.equal(positions.length, 8 * 50 * 3);
  assert.equal(params.length, 8 * 50 * 3);

  let sawDormant = false;
  let sawBurst = false;
  for (let t = 0; t < 40; t += 0.4) {
    const vals = computeBurstSiteIntensities(t, sites);
    assert.equal(vals.length, 8);
    if (vals.some((v) => v === 0)) sawDormant = true;
    if (vals.some((v) => v > 0.65)) sawBurst = true;
  }
  assert.ok(sawDormant && sawBurst, 'Burst sites transition between quiet periods and sudden eruptions');
});

test('colliding vertical & horizontal leading particles die and project bright blue bursts onto nearest outer surface', () => {
  const geo = generateDualPoleFilaments(8, 8, 20, INNER_RADIUS);
  const sim = createDualPoleWaveSimulation(geo, SPHERE_RADIUS, 0.25);

  // Advance waves together so Top->Bottom and Left->Right leading heads intersect across the front hemisphere
  let totalCollisions = 0;
  let capturedBurst: ReturnType<typeof createDualPoleWaveSimulation>['outerBlueBursts'][number] | null = null;
  for (let step = 0; step < 120; step++) {
    const hits = stepDualPoleWaveSimulation(sim, 0.04);
    totalCollisions += hits;
    if (hits > 0 && !capturedBurst) {
      capturedBurst = sim.outerBlueBursts.find((b) => b.active) ?? null;
    }
  }

  assert.ok(totalCollisions >= 1, 'Top->Bottom and Left->Right leading waves must produce collisions');
  assert.ok(capturedBurst, 'Collisions must spawn an active bright blue outer burst');

  const outerDist = Math.hypot(
    capturedBurst.surfaceX,
    capturedBurst.surfaceY,
    capturedBurst.surfaceZ
  );
  assert.ok(
    outerDist >= SPHERE_RADIUS,
    'Bright blue burst must anchor on the outer surface of the sphere nearest the collision'
  );

  // Verify exact evaluation helper matches anchor bounds
  const [px, py, pz] = evaluatePoleStrandPoint(geo.strandAnchors[0], 0.5, INNER_RADIUS);
  assert.ok(Math.abs(Math.hypot(px, py, pz) - INNER_RADIUS) < 0.05);
});
