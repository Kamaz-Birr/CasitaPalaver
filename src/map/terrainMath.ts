export const MAP_COLS = 8;
export const MAP_ROWS = 6;
export const CELL_SIZE = 8;
export const MAP_WIDTH = MAP_COLS * CELL_SIZE; // 64 (-32 to +32)
export const MAP_DEPTH = MAP_ROWS * CELL_SIZE; // 48 (-24 to +24)

export function gridToWorld(u: number, v: number): { x: number; z: number } {
  return {
    x: (u - MAP_COLS / 2) * CELL_SIZE,
    z: (v - MAP_ROWS / 2) * CELL_SIZE,
  };
}

export function worldToGrid(x: number, z: number): { u: number; v: number } {
  return {
    u: x / CELL_SIZE + MAP_COLS / 2,
    v: z / CELL_SIZE + MAP_ROWS / 2,
  };
}

export function formatGridCoordinate(u: number, v: number): string {
  const col = Math.min(8, Math.max(1, Math.floor(u) + 1));
  const rowIndex = Math.min(5, Math.max(0, Math.floor(v)));
  const rowLetter = String.fromCharCode(65 + rowIndex);
  return `${rowLetter}${col}`;
}

function gaussian2D(u: number, v: number, cu: number, cv: number, su: number, sv: number): number {
  const du = (u - cu) / su;
  const dv = (v - cv) / sv;
  return Math.exp(-(du * du + dv * dv));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic 2D pseudo-noise for organic ridges & hand-inked parchment relief.
 */
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, y * freq) * 2 - 1);
    freq *= 2.05;
    amp *= 0.5;
  }
  return value;
}

/**
 * Great Mid-River centerline rising directly from Lake Wella (B6: 5.08, 1.45)
 * and flowing along the smooth red channel path east of Mortavi et Lur into Sea of Avenda.
 */
export const RIVER_POINTS: ReadonlyArray<[number, number]> = [
  [5.08, 1.58], // Southern outlet of Lake Wella
  [4.98, 2.02], // Upper channel leaving The Dark Halls ring
  [4.78, 2.62], // Gentle westward curve toward central plain
  [4.75, 3.12], // North-east of Mortavi et Lur
  [4.88, 3.62], // Clean bend east of Mortavi et Lur (west of Black Forest)
  [4.66, 4.04], // Passing southeast of Mortavi et Lur
  [4.04, 4.42], // Crossing column 4/5 meridian
  [3.04, 4.98], // Sweeping diagonally past The Great Mid-River
  [2.26, 5.50], // Lower southwestern reach
  [1.64, 6.02], // Estuary meeting the southern ocean between u=1.48 and u=1.80
];

/**
 * Waterfall & spreading delta fan springing from the eastern cliff lip of the Ironi Plateau (u ~ 4.04, v ~ 2.40)
 * and flaring southward/eastward to join The Great Mid-River between v ~ 2.61 and v ~ 3.01.
 */
export const WATERFALL_NORTH_BANK: ReadonlyArray<[number, number]> = [
  [4.06, 2.38], // Top lip dot on eastern brow of Ironi Plateau
  [4.22, 2.46], // Upper escarpment cascade
  [4.42, 2.57], // Mid-slope bend
  [4.62, 2.60], // Approaching river bend
  [4.78, 2.61], // Northern confluence inside The Great Mid-River
];

export const WATERFALL_SOUTH_BANK: ReadonlyArray<[number, number]> = [
  [4.01, 2.42], // Bottom lip dot on eastern brow of Ironi Plateau
  [4.17, 2.56], // Steep SE drop
  [4.38, 2.74], // Lower apron fan spreading SE
  [4.57, 2.89], // Delta widening toward row C/D line
  [4.76, 3.01], // Southern confluence inside The Great Mid-River
];

function sampleBank(bank: ReadonlyArray<[number, number]>, t: number): [number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (bank.length - 1);
  const idx = Math.min(bank.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const [u0, v0] = bank[idx];
  const [u1, v1] = bank[idx + 1];
  return [u0 + (u1 - u0) * localT, v0 + (v1 - v0) * localT];
}

export function sampleWaterfallPoint(s: number, t: number): { u: number; v: number } {
  const [nu, nv] = sampleBank(WATERFALL_NORTH_BANK, t);
  const [su, sv] = sampleBank(WATERFALL_SOUTH_BANK, t);
  const cs = Math.max(0, Math.min(1, s));
  return {
    u: nu + (su - nu) * cs,
    v: nv + (sv - nv) * cs,
  };
}

export function sampleWaterfallGrid(t: number): { u: number; v: number } {
  return sampleWaterfallPoint(0.5, t);
}

/**
 * Northeastern forked branch of The Rocky Ridge splitting off above The Red Vale (A8-B8)
 * and continuing well beyond the northern and eastern bounds of the atlas plate.
 */
export const FORK_RIDGE_SPINE: ReadonlyArray<[number, number]> = [
  [6.82, 0.94],  // Junction splitting cleanly from main Rocky Ridge north of The Red Vale
  [7.48, 0.74],  // Pronounced east-northeast shoulder above The Red Vale pass
  [8.02, 0.32],  // Crossing eastern map boundary boldly into the Red Vale
  [8.52, -0.24], // Rising northeast beyond both northern and eastern map edges
  [8.96, -0.92], // Continuing deep through the outer Red Vale haze
  [9.36, -1.68], // Far outer spur tapering into the outer folio
];

export function distanceToForkRidge(u: number, v: number): number {
  return distToPolyline(u, v, FORK_RIDGE_SPINE);
}

/**
 * Computes signed-like proximity [0..1] inside the Ironi waterfall & spreading delta fan.
 */
export function waterfallFanMaskAtGrid(u: number, v: number): number {
  if (u < 3.92 || u > 4.92 || v < 2.28 || v > 3.12) return 0;
  let minD2 = Infinity;
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [nu, nv] = sampleBank(WATERFALL_NORTH_BANK, t);
    const [su, sv] = sampleBank(WATERFALL_SOUTH_BANK, t);
    const du = su - nu;
    const dv = sv - nv;
    const l2 = du * du + dv * dv;
    const sProj = l2 > 0 ? Math.max(0, Math.min(1, ((u - nu) * du + (v - nv) * dv) / l2)) : 0;
    const pu = nu + sProj * du;
    const pv = nv + sProj * dv;
    const d2 = (u - pu) * (u - pu) + (v - pv) * (v - pv);
    if (d2 < minD2) minD2 = d2;
  }
  return 1 - smoothstep(0.015, 0.075, Math.sqrt(minD2));
}

function distToPolyline(u: number, v: number, pts: ReadonlyArray<[number, number]>): number {
  let minD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / len2)) : 0;
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d2 = (u - px) * (u - px) + (v - py) * (v - py);
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

const SOUTHERN_COAST_CTRL: ReadonlyArray<[number, number]> = [
  [0.0, 4.82],  // Sea of Avenda western rim (just north of E/F line)
  [0.36, 5.04], // Gentle western bight
  [0.74, 5.00], // Low coastal shoulder above Sea of Avenda
  [1.14, 5.32], // Curving south-east across F2
  [1.48, 6.00], // Left bank of Great Mid-River estuary
  [1.64, 6.08], // Open river mouth
  [1.82, 5.96], // Right bank of Great Mid-River estuary
  [2.55, 5.90], // Beauchenaland southern shoreline
  [3.45, 5.88], // Mid-Beauchenaland coastline
  [4.28, 5.86], // Approaching The Fifth
  [4.78, 5.76], // Western curve into The Fifth bay
  [5.38, 5.66], // Apex of The Fifth bay around label
  [6.02, 5.77], // Eastern shore of The Fifth
  [6.42, 5.98], // Crossing southern atlas margin east of The Fifth
  [6.88, 6.24], // Southeastern headland extending beyond atlas border
  [7.38, 6.34], // Deepest southern cape under The Rocky Ridge
  [7.76, 6.12], // Rising back toward southeast corner
  [8.0, 6.0],   // Atlas southeastern corner
];

/**
 * Returns the continuous southern shoreline coordinate v(u) traced from the red boundary guide
 * across Sea of Avenda, Beauchenaland, The Fifth, and the southeastern headland.
 */
export function southernCoastlineV(u: number): number {
  const clampedU = Math.max(0, Math.min(8, u));
  for (let i = 0; i < SOUTHERN_COAST_CTRL.length - 1; i++) {
    const [u0, v0] = SOUTHERN_COAST_CTRL[i];
    const [u1, v1] = SOUTHERN_COAST_CTRL[i + 1];
    if (clampedU >= u0 && clampedU <= u1) {
      const t = (clampedU - u0) / (u1 - u0);
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return 6.0;
}

// Pre-sampled dense smooth shoreline curve (including western approach) for smooth 2D surf contours
const DENSE_COAST_SAMPLES: ReadonlyArray<[number, number]> = (() => {
  const pts: Array<[number, number]> = [
    [-2.5, 4.82],
    [-1.2, 4.82],
  ];
  const steps = 80;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 8.0;
    pts.push([u, southernCoastlineV(u)]);
  }
  pts.push([9.5, 6.0]);
  return pts;
})();

/**
 * Smooth 2D Euclidean distance (in grid units) from point (u, v) to the southern shoreline curve.
 */
export function distanceToSouthernCoast(u: number, v: number): number {
  return distToPolyline(u, v, DENSE_COAST_SAMPLES);
}

/**
 * Signed water mask for Lake Wella (source of Great Mid-River),
 * the Great Mid-River channel, Sea of Avenda, The Fifth, southern coast, and Cragnor's Beach.
 */
export function waterMaskAtGrid(u: number, v: number): number {
  // Lake Wella oval basin at (5.08, 1.45)
  const wellaLakeDist = Math.hypot((u - 5.08) / 0.34, (v - 1.45) / 0.27);
  const wellaLakeMask = 1 - smoothstep(0.72, 1.08, wellaLakeDist);

  // Continuous southern coastline spanning Sea of Avenda, Beauchenaland shore, The Fifth, and SE cape
  const coastV = southernCoastlineV(u);
  const southOceanMask = smoothstep(coastV - 0.08, coastV + 0.08, v);

  // Cragnor's Beach cove in NE (u ~ 6.52, extending smoothly past northern border v = 0)
  const cragnorDist = Math.hypot((u - 6.52) / 0.56, (v + 0.04) / 0.44);
  const cragnorMask = 1 - smoothstep(0.58, 1.05, cragnorDist);

  // Continuous Great Mid-River channel flowing out of Lake Wella
  const riverDist = distToPolyline(u, v, RIVER_POINTS);
  const riverMask = 1 - smoothstep(0.08, 0.21, riverDist);

  return Math.max(wellaLakeMask, southOceanMask, cragnorMask, riverMask);
}

/**
 * Computes terrain elevation (in world units) at grid coordinate (u, v).
 */
export function terrainHeightAtGrid(u: number, v: number): number {
  const n1 = fbm2D(u * 0.85 + 3.1, v * 0.85 + 7.4, 4);
  const n2 = fbm2D(u * 2.1 + 11.2, v * 2.1 + 1.9, 3);

  // Base undulating parchment plain
  let h = 0.55 + n1 * 0.22 + n2 * 0.06;

  // 1. The Rocky Ridge (elevated jagged mountain spine running N-S in col 7-8) + NE forked branch into Red Vale
  const ridgeCenterU = 6.75 + 0.22 * Math.sin(v * 1.25) - 0.15 * Math.cos(v * 2.3);
  const ridgeDist = Math.abs(u - ridgeCenterU);
  const ridgeSpan = smoothstep(0.15, 0.72, v) * (1 - smoothstep(5.78, 6.18, v));
  const redValePass = 1 - 0.58 * gaussian2D(u, v, 7.05, 1.55, 0.55, 0.35);
  const ridgeFootprint = Math.exp(-(ridgeDist * ridgeDist) / 0.28) * ridgeSpan * redValePass;
  const ridgeCrest = Math.exp(-(ridgeDist * ridgeDist) / 0.1) * ridgeSpan * redValePass;
  const ridgePeaks = Math.abs(fbm2D(u * 3.4, v * 3.1, 3)) * 2.55 + 2.85;
  const mainRidgeRelief = ridgeFootprint * ridgePeaks + ridgeCrest * (0.75 + Math.abs(n2) * 0.65);

  const forkDist = distanceToForkRidge(u, v);
  const forkEndFade = 1 - smoothstep(-1.25, -1.95, v);
  const forkFootprint = Math.exp(-(forkDist * forkDist) / 0.29) * forkEndFade;
  const forkCrest = Math.exp(-(forkDist * forkDist) / 0.105) * forkEndFade;
  const forkPeaks = Math.abs(fbm2D(u * 3.25 + 1.9, v * 3.05 + 4.3, 3)) * 2.7 + 2.95;
  const forkRelief = forkFootprint * forkPeaks + forkCrest * (0.85 + Math.abs(n2) * 0.65);

  h += Math.max(mainRidgeRelief, forkRelief) + Math.min(mainRidgeRelief, forkRelief) * 0.12;

  // Eastern foothills beyond the ridge
  h += gaussian2D(u, v, 7.55, 1.55, 0.65, 0.55) * 0.75;

  // 2. Ironi Escarpment (C4-C5 plateau)
  const ironiPlateau = gaussian2D(u, v, 3.65, 2.25, 0.62, 0.45);
  h += smoothstep(0.15, 0.65, ironiPlateau) * 1.85;
  h += gaussian2D(u, v, 3.95, 2.78, 0.35, 0.22) * 1.05;

  // 3. The Greean Forest wooded uplands (A1-B2)
  h += gaussian2D(u, v, 1.0, 1.05, 1.1, 0.95) * (0.95 + n2 * 0.35);

  // 4. The Barrow-Downs (A3-B3) & Eglantine uplands
  h += gaussian2D(u, v, 2.85, 0.85, 0.75, 0.32) * 0.95;
  h += gaussian2D(u, v, 2.75, 0.35, 1.2, 0.35) * 0.52;

  // 4b. Melon's Patch barren pan (B3-B4) - slightly sunken cracked flat
  h -= gaussian2D(u, v, 3.15, 1.18, 0.38, 0.28) * 0.24;

  // 5. Lake Wella raised shoreline embankment & Dark Halls shelf (B5-B6)
  const wellaR = Math.hypot((u - 5.08) / 1.15, v - 1.45);
  const wellaBank = Math.exp(-Math.pow((wellaR - 0.48) / 0.16, 2)) * 0.52;
  h += wellaBank;
  h += gaussian2D(u, v, 4.88, 0.98, 0.55, 0.25) * 0.48;

  // 6. The Stone Desert wind-carved dunes (C1-E3)
  const desertMask = gaussian2D(u, v, 1.25, 3.55, 1.25, 1.05);
  const duneRipples = Math.sin(u * 5.2 + v * 2.4 + n1 * 2.0) * 0.14;
  h += desertMask * (0.25 + duneRipples);

  // 7. The Black Forest slight knoll (D6-E6)
  h += gaussian2D(u, v, 5.82, 3.68, 0.48, 0.38) * 0.68;

  // 8. Beauchenaland gentle southern swell (E4-F6)
  h += gaussian2D(u, v, 4.4, 5.15, 1.45, 0.65) * 0.38;

  // 9. Carve shallow bedrock chute along Ironi eastern waterfall & spreading delta fan
  const fanMask = waterfallFanMaskAtGrid(u, v);
  if (fanMask > 0.01) {
    h -= fanMask * 0.13;
  }

  // 10. Carve Lake Wella, Great Mid-River & Sea of Avenda cleanly below water line (y = 0.04)
  const wMask = waterMaskAtGrid(u, v);
  if (wMask > 0.01) {
    h = h * (1 - wMask) + (-0.45) * wMask;
  }

  return h;
}

export function terrainHeightAtWorld(x: number, z: number): number {
  const { u, v } = worldToGrid(x, z);
  return terrainHeightAtGrid(u, v);
}

export type BiomeKind =
  | 'water'
  | 'forest'
  | 'desert'
  | 'barren'
  | 'mountain'
  | 'escarpment'
  | 'parchment';

export function classifyBiomeAtGrid(u: number, v: number, height: number): BiomeKind {
  const wMask = waterMaskAtGrid(u, v);
  if (wMask > 0.42 || height < 0.08) return 'water';
  if (gaussian2D(u, v, 3.15, 1.18, 0.38, 0.28) > 0.44) return 'barren';
  if (height > 2.2) return 'mountain';
  if (
    gaussian2D(u, v, 1.05, 1.08, 0.92, 0.88) > 0.38 ||
    gaussian2D(u, v, 5.82, 3.68, 0.42, 0.34) > 0.42
  ) {
    return 'forest';
  }
  if (gaussian2D(u, v, 1.22, 3.55, 1.05, 0.95) > 0.38) {
    return 'desert';
  }
  if (gaussian2D(u, v, 3.72, 2.32, 0.58, 0.42) > 0.48) {
    return 'escarpment';
  }
  return 'parchment';
}
