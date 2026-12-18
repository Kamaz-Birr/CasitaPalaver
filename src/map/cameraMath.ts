import { JOURNEY_CHAPTERS, Territory, getTerritoryById } from './nissisData';
import { gridToWorld, terrainHeightAtWorld } from './terrainMath';

export interface CameraPose {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
}

export const OVERVIEW_POSE: CameraPose = {
  position: { x: 0, y: 58, z: 47 },
  target: { x: 0, y: 0.4, z: 2.2 },
};

export const NISSIS_ARRIVAL_START_POSE: CameraPose = {
  position: { x: -12, y: 92, z: 74 },
  target: { x: 0, y: 0.4, z: 2.2 },
};

/**
 * Evaluates the eased aerial descent into the Nissis relief atlas (progress in [0, 1]).
 */
export function evaluateArrivalPose(progress01: number): CameraPose {
  const t = Math.max(0, Math.min(1, progress01));
  const eased = 1 - Math.pow(1 - t, 4);
  return {
    position: {
      x:
        NISSIS_ARRIVAL_START_POSE.position.x +
        (OVERVIEW_POSE.position.x - NISSIS_ARRIVAL_START_POSE.position.x) * eased,
      y:
        NISSIS_ARRIVAL_START_POSE.position.y +
        (OVERVIEW_POSE.position.y - NISSIS_ARRIVAL_START_POSE.position.y) * eased,
      z:
        NISSIS_ARRIVAL_START_POSE.position.z +
        (OVERVIEW_POSE.position.z - NISSIS_ARRIVAL_START_POSE.position.z) * eased,
    },
    target: {
      x:
        NISSIS_ARRIVAL_START_POSE.target.x +
        (OVERVIEW_POSE.target.x - NISSIS_ARRIVAL_START_POSE.target.x) * eased,
      y:
        NISSIS_ARRIVAL_START_POSE.target.y +
        (OVERVIEW_POSE.target.y - NISSIS_ARRIVAL_START_POSE.target.y) * eased,
      z:
        NISSIS_ARRIVAL_START_POSE.target.z +
        (OVERVIEW_POSE.target.z - NISSIS_ARRIVAL_START_POSE.target.z) * eased,
    },
  };
}

/**
 * Computes the accelerating inward Z dive into the Casita Palaver particle sphere.
 */
export function computeSphereDiveZ(progress01: number, startZ = 8.45, targetZ = 1.45): number {
  const t = Math.max(0, Math.min(1, progress01));
  const eased = t * t * (1.25 - 0.25 * t);
  return startZ + (targetZ - startZ) * Math.min(1, Math.max(0, eased));
}

/**
 * Computes the camera target and eye pose when diving into a specific territory.
 * Mirrors Chartogne-Taillet's parcel dive framing: low-angle aerial view shifted slightly
 * so the focal landmark sits clearly beside the monograph sheet without occlusion.
 */
export function computeTerritoryCameraPose(territory: Territory): CameraPose {
  const { x, z } = gridToWorld(territory.u, territory.v);
  const groundY = Math.max(0.15, terrainHeightAtWorld(x, z));

  return {
    target: {
      x: x + 1.4, // slight right-offset target so landmark frames cleanly left-of-sheet
      y: groundY + 0.65,
      z,
    },
    position: {
      x: x + territory.cameraOffset.dx,
      y: groundY + territory.cameraOffset.dy,
      z: z + territory.cameraOffset.dz,
    },
  };
}

/**
 * Resolves the target camera pose given an active territory ID (or null for map overview).
 */
export function resolveCameraPoseForSelection(territoryId: string | null): CameraPose {
  if (!territoryId) return OVERVIEW_POSE;
  const territory = getTerritoryById(territoryId);
  if (!territory) return OVERVIEW_POSE;
  return computeTerritoryCameraPose(territory);
}

/**
 * Frame-rate-independent exponential damping factor.
 */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * Math.max(0, dt));
  return current + (target - current) * factor;
}

/**
 * Advances or rewinds along the Chartogne-Taillet scroll journey.
 * Index -1 corresponds to Overview; 0..JOURNEY_CHAPTERS.length - 1 correspond to curated chapters.
 */
export function stepJourneySelection(
  currentTerritoryId: string | null,
  direction: 1 | -1
): string | null {
  if (!currentTerritoryId) {
    if (direction === 1) {
      return JOURNEY_CHAPTERS[0]?.id ?? null;
    }
    return null;
  }

  const idx = JOURNEY_CHAPTERS.findIndex((t) => t.id === currentTerritoryId);
  if (idx === -1) {
    // Territory was clicked directly off-rail; start at nearest or first chapter
    return direction === 1 ? JOURNEY_CHAPTERS[0]?.id ?? null : null;
  }

  const nextIdx = idx + direction;
  if (nextIdx < 0) {
    return null; // Return smoothly to Overview on upward scroll from chapter 1
  }
  if (nextIdx >= JOURNEY_CHAPTERS.length) {
    return JOURNEY_CHAPTERS[JOURNEY_CHAPTERS.length - 1].id;
  }
  return JOURNEY_CHAPTERS[nextIdx].id;
}
