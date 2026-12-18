import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLY_AWAY_TOTAL_DURATION,
  computeHeadBobOffset,
  createDoveSimulationState,
  evaluateFlightPose,
  rockSurfaceHeightAt,
  stepDoveSimulation,
  triggerDoveAction,
} from './laughingDoveKinematics';

test('rockSurfaceHeightAt returns finite summit height matching perched base', () => {
  const centerY = rockSurfaceHeightAt(0, 0);
  const slopeY = rockSurfaceHeightAt(0.85, 0.85);
  assert.ok(Number.isFinite(centerY));
  assert.ok(Number.isFinite(slopeY));
  assert.ok(centerY > slopeY, 'Peak crest must sit higher than outer rock slopes');
});

test('evaluateFlightPose flies far off rock mid-flight and lands back smoothly around ~3 seconds', () => {
  const start = evaluateFlightPose(0, FLY_AWAY_TOTAL_DURATION);
  const mid = evaluateFlightPose(FLY_AWAY_TOTAL_DURATION * 0.48, FLY_AWAY_TOTAL_DURATION);
  const end = evaluateFlightPose(FLY_AWAY_TOTAL_DURATION, FLY_AWAY_TOTAL_DURATION);

  const midDist = Math.hypot(
    mid.position.x - start.position.x,
    mid.position.y - start.position.y,
    mid.position.z - start.position.z
  );
  assert.ok(midDist > 4.5, `Expected dove to fly far off the rock (dist=${midDist})`);
  assert.ok(mid.wingSpread > 0.7, 'Wings must spread open mid-flight');
  assert.ok(mid.tailSpread > 0.4, 'Tail must fan during flight');

  const endDist = Math.hypot(
    end.position.x - 0,
    end.position.y - rockSurfaceHeightAt(0, 0),
    end.position.z - 0
  );
  assert.ok(endDist < 0.02, `Dove must return flush to perch after ~3s (dist=${endDist})`);
  assert.ok(end.wingSpread < 0.05, 'Wings must fold cleanly upon landing');
});

test('computeHeadBobOffset produces asymmetric avian forward thrust and visual-hold phase', () => {
  const thrust = computeHeadBobOffset(0.28);
  const holdEnd = computeHeadBobOffset(0.95);
  assert.ok(thrust.z > holdEnd.z, 'Head thrust phase should extend ahead of hold phase end');
});

test('triggerDoveAction starts flying, ignores mid-flight double click, and returns to perched after ~3s', () => {
  let state = createDoveSimulationState();
  state = triggerDoveAction(state, 'fly');
  assert.equal(state.mode, 'flying');

  // Mid-flight trigger ignored safely
  const stillFlying = triggerDoveAction(state, 'ruffle');
  assert.equal(stillFlying.mode, 'flying');

  // Step through full flight duration (~3.15s)
  for (let i = 0; i < 66; i++) {
    state = stepDoveSimulation(state, 0.05).nextState;
  }
  assert.equal(state.mode, 'perching');
});
