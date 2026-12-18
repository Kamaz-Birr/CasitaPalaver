import test from 'node:test';
import assert from 'node:assert/strict';
import { JOURNEY_CHAPTERS, NISSIS_TERRITORIES, getTerritoryById } from './nissisData';
import {
  classifyBiomeAtGrid,
  formatGridCoordinate,
  gridToWorld,
  sampleWaterfallGrid,
  sampleWaterfallPoint,
  terrainHeightAtGrid,
  waterMaskAtGrid,
  worldToGrid,
} from './terrainMath';
import {
  NISSIS_ARRIVAL_START_POSE,
  OVERVIEW_POSE,
  computeSphereDiveZ,
  computeTerritoryCameraPose,
  dampValue,
  evaluateArrivalPose,
  resolveCameraPoseForSelection,
  stepJourneySelection,
} from './cameraMath';

test('gridToWorld and worldToGrid are exact inverses', () => {
  const samples: Array<[number, number]> = [
    [0, 0],
    [4, 3],
    [3.35, 1.72],
    [6.72, 3.25],
    [8, 6],
  ];
  for (const [u, v] of samples) {
    const { x, z } = gridToWorld(u, v);
    const roundTrip = worldToGrid(x, z);
    assert.ok(Math.abs(roundTrip.u - u) < 1e-9);
    assert.ok(Math.abs(roundTrip.v - v) < 1e-9);
  }
});

test('formatGridCoordinate maps A1-F8 accurately', () => {
  assert.equal(formatGridCoordinate(0.5, 0.5), 'A1');
  assert.equal(formatGridCoordinate(3.35, 1.72), 'B4');
  assert.equal(formatGridCoordinate(7.35, 1.55), 'B8');
  assert.equal(formatGridCoordinate(0.72, 5.45), 'F1');
  assert.equal(formatGridCoordinate(5.38, 5.78), 'F6');
});

test('terrain heightfield matches Nissis topographic landmarks', () => {
  const rockyRidgeHeight = terrainHeightAtGrid(6.72, 3.25);
  const dzavaPlainHeight = terrainHeightAtGrid(5.72, 2.52);
  const ironiMesaHeight = terrainHeightAtGrid(3.72, 2.28);
  const seaOfAvendaHeight = terrainHeightAtGrid(0.45, 5.65);
  const wellaLakeHeight = terrainHeightAtGrid(5.08, 1.45);
  const fifthSeaHeight = terrainHeightAtGrid(5.38, 5.75);
  const melonsHeight = terrainHeightAtGrid(3.15, 1.18);

  assert.ok(rockyRidgeHeight > dzavaPlainHeight + 2.8, 'Rocky Ridge must rise clearly above Dzava plains');
  assert.ok(ironiMesaHeight > dzavaPlainHeight + 0.5, 'Ironi mesa must rise above central plains');
  assert.ok(seaOfAvendaHeight < 0, 'Sea of Avenda must sit below sea level');
  assert.ok(wellaLakeHeight < 0, 'Lake Wella must sit below water level as a lake');
  assert.ok(fifthSeaHeight < 0, 'The Fifth must sit below sea level as a southern sea');
  assert.ok(waterMaskAtGrid(0.45, 5.65) > 0.7, 'Sea of Avenda water mask must be active');
  assert.ok(waterMaskAtGrid(0.2, 5.08) > 0.65, 'Sea of Avenda western bight must be submerged');
  assert.ok(waterMaskAtGrid(0.2, 4.55) < 0.1, 'Land north of Sea of Avenda bight must be dry');
  assert.ok(waterMaskAtGrid(5.08, 1.45) > 0.7, 'Lake Wella water mask must be active');
  assert.ok(waterMaskAtGrid(4.88, 3.62) > 0.7, 'River channel must pass east of Mortavi et Lur');
  assert.ok(waterMaskAtGrid(5.38, 5.75) > 0.65, 'The Fifth water mask must be active');
  assert.ok(waterMaskAtGrid(3.2, 5.98) > 0.65, 'Beauchenaland southern rim must meet ocean');
  assert.ok(waterMaskAtGrid(7.35, 6.18) < 0.2, 'Southeastern headland must form dry peninsula south of frame');
  assert.ok(
    waterMaskAtGrid(6.52, 0.0) > 0.7 && waterMaskAtGrid(6.52, -0.18) > 0.7,
    "Cragnor's Beach water body must extend across and beyond the northern map border"
  );
  assert.ok(
    waterMaskAtGrid(5.4, 0.0) < 0.1 && waterMaskAtGrid(7.4, 0.1) < 0.1,
    "Land flanking Cragnor's Beach along the northern border must stay dry"
  );
  assert.equal(classifyBiomeAtGrid(3.15, 1.18, melonsHeight), 'barren', 'Melon’s Patch must classify as barren terrain');

  const wfStart = sampleWaterfallGrid(0);
  const wfMid = sampleWaterfallGrid(0.5);
  const wfEndNorth = sampleWaterfallPoint(0, 1);
  const wfEndSouth = sampleWaterfallPoint(1, 1);
  assert.ok(
    terrainHeightAtGrid(wfStart.u, wfStart.v) > 2.0,
    'Ironi waterfall must spring from the elevated brow of the Ironi plateau'
  );
  assert.ok(
    terrainHeightAtGrid(wfStart.u, wfStart.v) > terrainHeightAtGrid(wfMid.u, wfMid.v) + 0.8,
    'Ironi waterfall must descend steeply down the eastern plateau escarpment'
  );
  assert.ok(
    wfEndSouth.v - wfEndNorth.v > 0.3,
    'Ironi waterfall must fan outward to join The Great Mid-River'
  );
  assert.ok(
    waterMaskAtGrid(wfEndNorth.u, wfEndNorth.v) > 0.72 &&
      waterMaskAtGrid(wfEndSouth.u, wfEndSouth.v) > 0.72,
    'Both edges of the Ironi waterfall fan must flow directly into The Great Mid-River'
  );

  // Forked NE branch of The Rocky Ridge (splitting above Red Vale past map boundaries)
  const forkNearSplitHeight = terrainHeightAtGrid(7.48, 0.74);
  const forkBorderHeight = terrainHeightAtGrid(8.02, 0.32);
  const forkOuterMidHeight = terrainHeightAtGrid(8.52, -0.24);
  const forkOuterFarHeight = terrainHeightAtGrid(8.96, -0.92);
  const outerValeFlatHeight = terrainHeightAtGrid(9.6, -0.2);
  assert.ok(
    forkNearSplitHeight > dzavaPlainHeight + 2.2,
    'Forked Rocky Ridge spur must rise sharply north of The Red Vale'
  );
  assert.ok(
    forkBorderHeight > outerValeFlatHeight + 2.0 &&
      forkOuterMidHeight > outerValeFlatHeight + 2.0 &&
      forkOuterFarHeight > outerValeFlatHeight + 1.8,
    'Forked Rocky Ridge spur must continue as elevated mountains well past the NE map border'
  );
});

test('all 20 Nissis territories have valid coordinates and neighbors', () => {
  assert.equal(NISSIS_TERRITORIES.length, 20);
  for (const territory of NISSIS_TERRITORIES) {
    assert.ok(territory.u >= 0 && territory.u <= 8, `${territory.id} u out of bounds`);
    assert.ok(territory.v >= 0 && territory.v <= 6, `${territory.id} v out of bounds`);
    for (const neighborId of territory.neighbors) {
      assert.ok(getTerritoryById(neighborId), `Missing neighbor ${neighborId} on ${territory.id}`);
    }
  }
});

test('camera dive pose & scroll journey stepping operate cleanly', () => {
  assert.deepEqual(resolveCameraPoseForSelection(null), OVERVIEW_POSE);

  const ironi = getTerritoryById('ironi');
  assert.ok(ironi);
  const divePose = computeTerritoryCameraPose(ironi);
  assert.ok(divePose.position.y < OVERVIEW_POSE.position.y, 'Dive camera must descend below overview altitude');

  // Scroll forward from Overview -> Chapter 1
  const firstId = stepJourneySelection(null, 1);
  assert.equal(firstId, JOURNEY_CHAPTERS[0].id);

  // Scroll backward from Chapter 1 -> Overview (null)
  assert.equal(stepJourneySelection(firstId, -1), null);

  // Scroll forward through chapters
  const secondId = stepJourneySelection(firstId, 1);
  assert.equal(secondId, JOURNEY_CHAPTERS[1].id);
});

test('dampValue approaches target monotonically', () => {
  let v = 0;
  for (let i = 0; i < 10; i++) {
    v = dampValue(v, 10, 5, 0.016);
  }
  assert.ok(v > 4 && v < 10);
});

test('evaluateArrivalPose descends smoothly from aerial approach into overview pose', () => {
  const start = evaluateArrivalPose(0);
  const mid = evaluateArrivalPose(0.5);
  const end = evaluateArrivalPose(1);

  assert.deepEqual(start, NISSIS_ARRIVAL_START_POSE);
  assert.deepEqual(end, OVERVIEW_POSE);
  assert.ok(mid.position.y < start.position.y && mid.position.y > end.position.y);
  assert.ok(mid.position.z < start.position.z && mid.position.z > end.position.z);
});

test('computeSphereDiveZ moves camera inward monotonically into sphere center', () => {
  const z0 = computeSphereDiveZ(0);
  const zMid = computeSphereDiveZ(0.5);
  const z1 = computeSphereDiveZ(1);

  assert.equal(z0, 8.45);
  assert.ok(zMid < z0 && zMid > z1);
  assert.ok(Math.abs(z1 - 1.45) < 1e-9);
});
