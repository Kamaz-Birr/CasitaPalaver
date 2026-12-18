import * as THREE from 'three/webgpu';
import {
  Fn,
  abs,
  clamp,
  color,
  float,
  fract,
  length,
  max,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import {
  CELL_SIZE,
  FORK_RIDGE_SPINE,
  MAP_DEPTH,
  MAP_WIDTH,
  RIVER_POINTS,
  WATERFALL_NORTH_BANK,
  WATERFALL_SOUTH_BANK,
  classifyBiomeAtGrid,
  distanceToForkRidge,
  distanceToSouthernCoast,
  fbm2D,
  gridToWorld,
  southernCoastlineV,
  terrainHeightAtGrid,
  terrainHeightAtWorld,
  waterMaskAtGrid,
  waterfallFanMaskAtGrid,
  worldToGrid,
} from './terrainMath';
import { NISSIS_TERRITORIES } from './nissisData';

const createFloatUniform = (v: number) => uniform(v);
const createVec3Uniform = (v: THREE.Vector3) => uniform(v);
type FloatUniform = ReturnType<typeof createFloatUniform>;
type Vec3Uniform = ReturnType<typeof createVec3Uniform>;

export interface SceneHandles {
  terrainMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  showGridUniform: FloatUniform;
  activeFocusUniform: Vec3Uniform;
  activeRadiusUniform: FloatUniform;
  dispose: () => void;
}

function createParchmentTerrainMaterial(
  showGridUniform: FloatUniform,
  activeFocusUniform: Vec3Uniform,
  activeRadiusUniform: FloatUniform
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();

  mat.colorNode = Fn(() => {
    const baseWash = vertexColor();
    const wx = positionWorld.x;
    const wy = positionWorld.y;
    const wz = positionWorld.z;

    // Fine cotton-rag paper grain
    const grain = fract(
      sin(wx.mul(12.9898).add(wz.mul(78.233))).mul(43758.5453)
    );
    const paperTint = baseWash.mul(float(0.96).add(grain.mul(0.06)));

    // Topographic ink contour lines (every ~0.35 vertical units)
    const contourPhase = fract(wy.mul(2.8));
    const contourBand = smoothstep(0.0, 0.055, contourPhase).mul(
      float(1.0).sub(smoothstep(0.945, 1.0, contourPhase))
    );
    const elevationMask = smoothstep(0.25, 0.65, wy);
    const contourInk = float(1.0).sub(contourBand).mul(elevationMask).mul(0.28);

    // Steep-slope pen-and-ink diagonal hatching (Rocky Ridge & Ironi escarpments)
    const slopeSteepness = clamp(float(1.0).sub(normalWorld.y).mul(2.8), 0.0, 1.0);
    const hatchPattern = sin(wx.add(wz).mul(9.5)).mul(0.5).add(0.5);
    const hatchStroke = smoothstep(0.65, 0.92, hatchPattern).mul(slopeSteepness).mul(0.32);

    // Engraved 8x6 Cartographic Grid lines (clipped cleanly inside the 64x48 ruled plate)
    const gx = abs(fract(wx.div(CELL_SIZE).add(0.5)).sub(0.5));
    const gz = abs(fract(wz.div(CELL_SIZE).add(0.5)).sub(0.5));
    const lineX = float(1.0).sub(smoothstep(0.004, 0.014, gx));
    const lineZ = float(1.0).sub(smoothstep(0.004, 0.014, gz));
    const inPlateX = smoothstep(float(MAP_WIDTH * 0.5 + 0.05), float(MAP_WIDTH * 0.5 - 0.05), abs(wx));
    const inPlateZ = smoothstep(float(MAP_DEPTH * 0.5 + 0.05), float(MAP_DEPTH * 0.5 - 0.05), abs(wz));
    const gridMask = max(lineX, lineZ).mul(showGridUniform).mul(inPlateX).mul(inPlateZ).mul(0.22);

    // Subtle warm ink highlight ring around active territory
    const distToFocus = length(vec2(wx.sub(activeFocusUniform.x), wz.sub(activeFocusUniform.z)));
    const focusGlow = smoothstep(activeRadiusUniform, float(0.0), distToFocus).mul(0.08);

    const inkColor = color(0x2b241d);
    const highlightColor = color(0xb56945);
    const withContours = mix(paperTint, inkColor, clamp(contourInk.add(hatchStroke).add(gridMask), 0.0, 0.65));
    return mix(withContours, highlightColor, focusGlow);
  })();

  mat.roughnessNode = float(0.9);
  mat.metalnessNode = float(0.02);
  return mat;
}

function createWaterMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();

  // Vertex color encodes:
  //   r = seaMask (0 in Lake Wella & Great Mid-River, 1 in Sea of Avenda & The Fifth)
  //   g = smooth 2D Euclidean distance from the curved southern shoreline (0 at beach -> 1 offshore)
  //   b = gentle along-shore organic variation
  const waterInfo = vertexColor();
  const seaMask = waterInfo.r;
  const shoreDist = waterInfo.g;
  const shorePhase = waterInfo.b;

  // Simplified inward-rolling swell displacement strictly in the two seas (0 in river)
  const wx = positionWorld.x;
  const wz = positionWorld.z;
  const waveTrain = sin(shoreDist.mul(18.0).add(time.mul(1.85)).add(shorePhase.mul(4.5)));
  const swashMotion = waveTrain.mul(0.055).mul(smoothstep(0.02, 0.22, shoreDist)).mul(seaMask);
  mat.positionNode = positionLocal.add(vec3(0, swashMotion, 0));

  mat.colorNode = Fn(() => {
    const info = vertexColor();
    const mask = info.r;
    const d = info.g;
    const wobblePhase = info.b;

    // Reference palette: deep cobalt-teal offshore -> rich turquoise -> translucent aqua shallows -> crisp white surf
    const deepSea = color(0x1a5b70);
    const midTurquoise = color(0x328396);
    const shallowAqua = color(0x69b5b9);
    const whiteFoam = color(0xf7f4eb);

    // Still mineral-slate wash for Lake Wella & The Great Mid-River
    const calmRiverWater = color(0x788e96);

    // Organic curl & soft surf-line modulation so wave fronts curve and break naturally along bays
    const curl = sin(wx.mul(0.42).add(wz.mul(0.28))).mul(0.048).add(wobblePhase.sub(0.5).mul(0.05));
    const effD = clamp(d.add(curl), 0.0, 1.0);

    // Tight depth gradient so deep teal & turquoise show richly in both Avenda and The Fifth
    const shallowBlend = smoothstep(0.03, 0.2, effD);
    const deepBlend = smoothstep(0.18, 0.56, effD);
    const baseSea = mix(mix(shallowAqua, midTurquoise, shallowBlend), deepSea, deepBlend);

    // Natural along-shore wave breaks (simplified frothy arcs rather than unbroken stripes)
    const arcBreak = smoothstep(-0.35, 0.55, sin(wx.mul(0.52).sub(wz.mul(0.44)).add(time.mul(0.35))));

    // Simplified inward-moving wave trains (advancing smoothly toward effD -> 0)
    const outerWaveSin = sin(effD.mul(22.0).add(time.mul(1.85)));
    const innerWaveSin = sin(effD.mul(34.0).add(time.mul(2.35)).add(wobblePhase.mul(2.5)));

    const surfZoneFade = smoothstep(0.03, 0.1, effD).mul(float(1.0).sub(smoothstep(0.36, 0.72, effD)));
    const mainFoamBand = smoothstep(0.7, 0.9, outerWaveSin).mul(surfZoneFade).mul(mix(float(0.35), float(1.0), arcBreak));
    const trailingFoam = smoothstep(0.84, 0.96, innerWaveSin)
      .mul(smoothstep(0.05, 0.14, effD))
      .mul(float(1.0).sub(smoothstep(0.24, 0.5, effD)))
      .mul(0.42);

    // Delicate rhythmic swash edge lapping directly onto the sandy shoreline
    const swashDist = abs(effD.sub(0.045).sub(sin(time.mul(1.6).add(wx.mul(0.28))).mul(0.012)));
    const beachLine = smoothstep(0.042, 0.012, swashDist);

    const foamAmount = clamp(mainFoamBand.add(trailingFoam).add(beachLine.mul(0.85)), 0.0, 1.0);
    const animatedSeaWater = mix(baseSea, whiteFoam, foamAmount);

    return mix(calmRiverWater, animatedSeaWater, mask);
  })();

  // Spatial spill opacity: full opacity inside the 64x48 atlas (occluded by terrain),
  // plus continuous watercolor ocean wash spilling past Sea of Avenda and The Fifth
  mat.opacityNode = Fn(() => {
    const halfW = float(MAP_WIDTH * 0.5);
    const halfD = float(MAP_DEPTH * 0.5);

    const inX = float(1.0).sub(smoothstep(halfW.sub(0.2), halfW.add(0.2), abs(wx)));
    const inZ = float(1.0).sub(smoothstep(halfD.sub(0.2), halfD.add(0.2), abs(wz)));
    const insideAtlas = inX.mul(inZ);

    const wobble = sin(wx.mul(0.18)).mul(0.08).add(sin(wz.mul(0.21)).mul(0.08));

    // Sea of Avenda spilling west & south
    const avendaDist = length(vec2(wx.add(35.0).div(28.0), wz.sub(25.0).div(26.0)));
    const avendaZone = smoothstep(-18.0, -28.0, wx).max(smoothstep(18.0, 23.0, wz).mul(smoothstep(8.0, -14.0, wx)));
    const avendaPlume = float(1.0)
      .sub(smoothstep(0.55, 1.1, avendaDist.add(wobble)))
      .mul(avendaZone);

    // Continuous southern ocean wash beyond z > 24 with generous fade-out so The Fifth stays vivid
    const southOuterFade = float(1.0).sub(smoothstep(30.5, 38.0, wz.add(wobble.mul(8.0))));
    const eastWestFade = smoothstep(-48.0, -32.0, wx).mul(float(1.0).sub(smoothstep(31.5, 38.0, wx)));
    const southSeaPlume = smoothstep(20.5, 23.8, wz).mul(southOuterFade).mul(eastWestFade);

    // Cragnor's Beach cove spilling slightly beyond the northern border (u ~ 6.52 => wx ~ 20.16, z < -24)
    const cragDist = length(vec2(wx.sub(20.16).div(4.4), wz.add(23.5).div(5.6)));
    const cragNorthZone = float(1.0)
      .sub(smoothstep(-23.8, -22.5, wz))
      .mul(smoothstep(13.2, 16.4, wx))
      .mul(float(1.0).sub(smoothstep(24.2, 27.6, wx)));
    const cragPlume = float(1.0)
      .sub(smoothstep(0.68, 1.08, cragDist.add(wobble.mul(0.65))))
      .mul(cragNorthZone);

    const outerPlume = max(max(avendaPlume, southSeaPlume), cragPlume);
    return mix(outerPlume, float(1.0), insideAtlas).mul(0.94);
  })();

  mat.roughnessNode = float(0.28);
  mat.metalnessNode = float(0.06);
  mat.transparent = true;
  return mat;
}

function createFoliageMaterial(baseHex: number): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();

  // Subtle wind sway on tree tops
  const heightFactor = clamp(positionLocal.y.div(1.2), 0.0, 1.0);
  const sway = sin(time.mul(1.4).add(positionWorld.x.mul(0.7)).add(positionWorld.z.mul(0.5)))
    .mul(0.045)
    .mul(heightFactor);
  mat.positionNode = positionLocal.add(vec3(sway, 0, sway.mul(0.5)));
  mat.colorNode = color(baseHex);
  mat.roughnessNode = float(0.86);
  mat.metalnessNode = float(0.02);
  return mat;
}

function buildSettlementGroup(
  x: number,
  y: number,
  z: number,
  variant: 'doussa' | 'mortavi' | 'melons' | 'ironi' | 'gate',
  stoneMat: THREE.Material,
  roofMat: THREE.Material,
  darkInkMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  if (variant === 'doussa' || variant === 'mortavi') {
    const isTwin = variant === 'mortavi';
    // Outer square plinth wall
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.18, 1.55), stoneMat);
    plinth.position.y = 0.09;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const keepCount = isTwin ? 2 : 1;
    for (let i = 0; i < keepCount; i++) {
      const offsetX = isTwin ? (i === 0 ? -0.34 : 0.34) : 0;
      const bodyH = isTwin && i === 1 ? 0.72 : 0.92;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, bodyH, 0.56), stoneMat);
      body.position.set(offsetX, 0.18 + bodyH / 2, 0);
      body.castShadow = true;
      group.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.42, 4), roofMat);
      roof.position.set(offsetX, 0.18 + bodyH + 0.21, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      group.add(roof);
    }

    const annex = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.38), stoneMat);
    annex.position.set(0.2, 0.39, 0.42);
    annex.castShadow = true;
    group.add(annex);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.35, 6), darkInkMat);
    spire.position.set(isTwin ? -0.34 : 0, 1.48, 0);
    group.add(spire);
  } else if (variant === 'melons') {
    // Low weathered barren boundary stones (no settlement buildings)
    const slab1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), darkInkMat);
    slab1.scale.set(1.2, 0.45, 0.9);
    slab1.position.set(-0.22, 0.06, 0.1);
    group.add(slab1);

    const slab2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
    slab2.scale.set(0.9, 0.5, 0.8);
    slab2.position.set(0.24, 0.05, -0.14);
    group.add(slab2);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.36, 5), darkInkMat);
    pillar.position.set(0.02, 0.18, 0.02);
    pillar.rotation.z = 0.16;
    group.add(pillar);
  } else if (variant === 'ironi') {
    // Escarpment watch-citadel & beacon tower
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.22, 6), stoneMat);
    terrace.position.y = 0.11;
    group.add(terrace);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.15, 6), stoneMat);
    tower.position.set(0.15, 0.68, 0);
    tower.castShadow = true;
    group.add(tower);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.38, 6), roofMat);
    cap.position.set(0.15, 1.44, 0);
    group.add(cap);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 0.24), darkInkMat);
    wall.position.set(-0.25, 0.38, 0.32);
    group.add(wall);
  } else {
    // Frontier gateposts (The Fifth & The Red Vale)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.24), darkInkMat);
    lintel.position.y = 0.88;
    group.add(lintel);

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.28), stoneMat);
    leftPost.position.set(-0.38, 0.44, 0);
    leftPost.castShadow = true;
    group.add(leftPost);

    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.28), stoneMat);
    rightPost.position.set(0.38, 0.44, 0);
    rightPost.castShadow = true;
    group.add(rightPost);
  }

  return group;
}

/**
 * Builds weathered castle ruins (shattered towers, broken curtain walls, and fallen arches)
 * encircling the shoreline of Lake Wella (u: 5.08, v: 1.45).
 */
function buildDarkHallsRuins(
  scene: THREE.Scene,
  stoneMat: THREE.Material,
  darkInkMat: THREE.Material
) {
  const ruinsGroup = new THREE.Group();
  const centerU = 5.08;
  const centerV = 1.45;

  // Arc of 9 castle ruin clusters ringing Lake Wella (leaving the southern river outlet open)
  const angles = [
    -Math.PI * 0.92,
    -Math.PI * 0.72,
    -Math.PI * 0.54,
    -Math.PI * 0.36,
    -Math.PI * 0.18,
    0.04,
    Math.PI * 0.26,
    Math.PI * 0.72,
    Math.PI * 0.92,
  ];

  angles.forEach((theta, idx) => {
    const ru = 0.48 + (idx % 2) * 0.05;
    const rv = 0.38 + (idx % 2) * 0.04;
    const u = centerU + Math.cos(theta) * ru;
    const v = centerV + Math.sin(theta) * rv;
    const { x, z } = gridToWorld(u, v);
    const y = Math.max(0.14, terrainHeightAtWorld(x, z));

    const seg = new THREE.Group();
    seg.position.set(x, y - 0.05, z);
    // Orient wall segments tangent to Lake Wella
    seg.rotation.y = -theta + Math.PI / 2;

    // Broken curtain wall base
    const wallLen = 0.95 + (idx % 3) * 0.25;
    const wallH = 0.48 + (idx % 2) * 0.24;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wallLen, wallH, 0.26), darkInkMat);
    wall.position.y = wallH / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    seg.add(wall);

    // Jagged ruined merlon teeth along wall top
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.26), stoneMat);
    merlon.position.set(-wallLen * 0.28, wallH + 0.1, 0);
    seg.add(merlon);

    // Every other cluster features a shattered cylindrical watchtower or keep stump
    if (idx % 2 === 0) {
      const towerH = 0.85 + (idx % 3) * 0.28;
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.3, towerH, 7),
        idx % 4 === 0 ? darkInkMat : stoneMat
      );
      tower.position.set(wallLen * 0.32, towerH / 2, 0.04);
      tower.castShadow = true;
      seg.add(tower);

      const brokenCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.24), stoneMat);
      brokenCap.position.set(wallLen * 0.32 - 0.06, towerH + 0.06, 0.04);
      brokenCap.rotation.z = 0.18;
      seg.add(brokenCap);
    } else {
      // Fallen ashlar rubble block beside wall
      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
      rubble.scale.set(1.3, 0.65, 0.9);
      rubble.position.set(0.25, 0.08, 0.28);
      seg.add(rubble);
    }

    ruinsGroup.add(seg);
  });

  scene.add(ruinsGroup);
}

export function buildNissisScene(scene: THREE.Scene, isSoftware: boolean): SceneHandles {
  const disposables: Array<{ dispose: () => void }> = [];

  const showGridUniform = uniform(1.0);
  const activeFocusUniform = uniform(new THREE.Vector3(0, 0, 0));
  const activeRadiusUniform = uniform(0.01);

  // 1. Archival Desk Border & Ruled Folio Frame around the 8x6 map plate
  //    Tints eastward into deep Red Vale crimson and northwestward into mossy Greean Forest earth
  const folioGeo = new THREE.PlaneGeometry(188, 122);
  const folioMat = new THREE.MeshStandardNodeMaterial();
  folioMat.colorNode = Fn(() => {
    const wx = positionWorld.x;
    const wz = positionWorld.z;
    const baseParchment = color(0xf5f0e6);
    const valeWarmRed = color(0xc95a44);
    const deepOuterCrimson = color(0x7c2419);
    const greeanMoss = color(0x8e9b81);

    // Eastern Red Vale tinting (extending northward around the forked ridge spur)
    const eastBlend1 = smoothstep(23.0, 33.5, wx);
    const eastBlend2 = smoothstep(32.5, 52.0, wx);
    const latFade = smoothstep(-48.0, -30.0, wz).mul(float(1.0).sub(smoothstep(22.0, 32.0, wz)));
    const withRed = mix(mix(baseParchment, valeWarmRed, eastBlend1), deepOuterCrimson, eastBlend2);
    const redApplied = mix(baseParchment, withRed, latFade);

    // Northwestern Greean Forest spill moss carpet beyond (-32, -24)
    const nwDist = length(vec2(wx.add(35.0).div(15.0), wz.add(21.0).div(15.0)));
    const nwWobble = sin(wx.mul(0.24)).mul(0.08).add(sin(wz.mul(0.28)).mul(0.08));
    const mossMask = float(1.0).sub(smoothstep(0.65, 1.28, nwDist.add(nwWobble)));

    return mix(redApplied, greeanMoss, mossMask.mul(0.88));
  })();
  folioMat.roughnessNode = float(0.95);
  folioMat.metalnessNode = float(0.0);
  const folioMesh = new THREE.Mesh(folioGeo, folioMat);
  folioMesh.rotation.x = -Math.PI / 2;
  folioMesh.position.set(4, -0.22, -4);
  folioMesh.receiveShadow = true;
  scene.add(folioMesh);
  disposables.push(folioGeo, folioMat);

  // Crisp ink border framing dry margins of the 8x6 map (yields where ocean/river crosses)
  const borderSegVerts: THREE.Vector3[] = [];
  const perimeterEdges: Array<[number, number, number, number]> = [
    [-MAP_WIDTH / 2, -MAP_DEPTH / 2, MAP_WIDTH / 2, -MAP_DEPTH / 2],
    [MAP_WIDTH / 2, -MAP_DEPTH / 2, MAP_WIDTH / 2, MAP_DEPTH / 2],
    [MAP_WIDTH / 2, MAP_DEPTH / 2, -MAP_WIDTH / 2, MAP_DEPTH / 2],
    [-MAP_WIDTH / 2, MAP_DEPTH / 2, -MAP_WIDTH / 2, -MAP_DEPTH / 2],
  ];
  for (const [x0, z0, x1, z1] of perimeterEdges) {
    const steps = 40;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const mx = x0 + (x1 - x0) * ((t0 + t1) * 0.5);
      const mz = z0 + (z1 - z0) * ((t0 + t1) * 0.5);
      const { u: mu, v: mv } = worldToGrid(mx, mz);
      if (waterMaskAtGrid(mu, mv) < 0.35) {
        const ax = x0 + (x1 - x0) * t0;
        const az = z0 + (z1 - z0) * t0;
        const bx = x0 + (x1 - x0) * t1;
        const bz = z0 + (z1 - z0) * t1;
        borderSegVerts.push(
          new THREE.Vector3(ax, Math.max(0.08, terrainHeightAtWorld(ax, az) + 0.03), az),
          new THREE.Vector3(bx, Math.max(0.08, terrainHeightAtWorld(bx, bz) + 0.03), bz)
        );
      }
    }
  }
  const borderGeo = new THREE.BufferGeometry().setFromPoints(borderSegVerts);
  const borderMat = new THREE.LineBasicMaterial({ color: 0x2b241d, transparent: true, opacity: 0.68 });
  const borderLine = new THREE.LineSegments(borderGeo, borderMat);
  scene.add(borderLine);
  disposables.push(borderGeo, borderMat);

  // 2. Topographic Relief Terrain Mesh (extended slightly south to sculpt coastal capes beyond z=+24)
  const southExtra = 4.4; // Covers v in [0, 6.55] so SE cape renders organically past the ruled frame
  const terrainDepth = MAP_DEPTH + southExtra;
  const segX = isSoftware ? 168 : 200;
  const segZ = isSoftware ? 132 : 156;
  const terrainGeo = new THREE.PlaneGeometry(MAP_WIDTH, terrainDepth, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, southExtra * 0.5);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cParchment = new THREE.Color(0xf1eadc);
  const cForest = new THREE.Color(0xbcc6b0);
  const cDarkForest = new THREE.Color(0x98a38d);
  const cDesert = new THREE.Color(0xe5d6b6);
  const cBarren = new THREE.Color(0xb49f83);
  const cMountain = new THREE.Color(0xb8afa2);
  const cPeak = new THREE.Color(0x7c7267);
  const cEscarpment = new THREE.Color(0xcbc2b4);
  const cRiverBed = new THREE.Color(0xc5ccc7);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const { u, v } = worldToGrid(x, z);
    const h = terrainHeightAtGrid(u, v);
    posAttr.setY(i, h);

    const biome = classifyBiomeAtGrid(u, v, h);
    tmpColor.copy(cParchment);

    if (biome === 'water') {
      tmpColor.copy(cRiverBed);
    } else if (biome === 'barren') {
      const ashNoise = fbm2D(u * 8.0, v * 8.0, 2) * 0.07;
      tmpColor.copy(cBarren).offsetHSL(0, 0, ashNoise);
    } else if (biome === 'forest') {
      const isBlackForest = u > 4.5 && v > 2.8;
      tmpColor.copy(isBlackForest ? cDarkForest : cForest);
    } else if (biome === 'desert') {
      const stippleTone = fbm2D(u * 6.5, v * 6.5, 2) * 0.08;
      tmpColor.copy(cDesert).offsetHSL(0, 0, stippleTone);
    } else if (biome === 'mountain') {
      const t = Math.min(1, Math.max(0, (h - 2.2) / 3.1));
      tmpColor.copy(cMountain).lerp(cPeak, t);
    } else if (biome === 'escarpment') {
      tmpColor.copy(cEscarpment);
    }

    // Warm terracotta-crimson soil glaze on the right-hand side of The Rocky Ridge (The Red Vale)
    const spineU = 6.75 + 0.22 * Math.sin(v * 1.25) - 0.15 * Math.cos(v * 2.3);
    if (u > spineU + 0.06 && biome !== 'water' && v >= -0.1 && v <= 5.95) {
      const eastFactor = Math.min(1, Math.max(0, (u - (spineU + 0.06)) / 1.15));
      const cRedValeWash = new THREE.Color(0xc2543e);
      tmpColor.lerp(cRedValeWash, eastFactor * 0.42);
    }

    // Wet mineral-slate rock wash along the carved Ironi eastern waterfall & spreading delta fan
    if (u >= 3.92 && u <= 4.92 && v >= 2.28 && v <= 3.12 && biome !== 'water') {
      const wfMask = waterfallFanMaskAtGrid(u, v);
      if (wfMask > 0.01) {
        tmpColor.lerp(new THREE.Color(0x889496), wfMask * 0.58);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = createParchmentTerrainMaterial(
    showGridUniform,
    activeFocusUniform,
    activeRadiusUniform
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  scene.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 2b. Off-plate Forked Rocky Ridge Spur extending well beyond the NE map boundary into The Red Vale
  {
    const forkCenterX = 38.0;
    const forkCenterZ = -27.5;
    const forkGeo = new THREE.PlaneGeometry(32, 34, isSoftware ? 72 : 96, isSoftware ? 72 : 96);
    forkGeo.rotateX(-Math.PI / 2);

    const fPos = forkGeo.attributes.position;
    const fColors = new Float32Array(fPos.count * 3);
    const fUvs = new Float32Array(fPos.count * 2);
    const cRedValeSoil = new THREE.Color(0xc2543e);
    const smooth01Local = (e0: number, e1: number, val: number) => {
      const t = Math.max(0, Math.min(1, (val - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let i = 0; i < fPos.count; i++) {
      const wx = fPos.getX(i) + forkCenterX;
      const wz = fPos.getZ(i) + forkCenterZ;
      const { u, v } = worldToGrid(wx, wz);

      const eastOver = Math.max(0, u - 8.0);
      const northOver = Math.max(0, -v);
      const outsideDist = Math.hypot(eastOver, northOver);
      const fDist = distanceToForkRidge(u, v);

      // Exact border match (outsideDist = 0 -> 0 offset); only outer flat skirts tuck smoothly to folioMesh (-0.22)
      const skirtPullDown =
        smooth01Local(0.32, 0.95, fDist) * smooth01Local(0.0, 0.35, outsideDist) * 0.77;
      const h = terrainHeightAtGrid(u, v) - skirtPullDown;
      fPos.setY(i, h);

      fUvs[i * 2] = fDist;
      fUvs[i * 2 + 1] = outsideDist;

      // Exact match to terrainMesh mountain granite palette + subtle Red Vale foothills wash
      const peakT = Math.min(1, Math.max(0, (h - 2.0) / 3.2));
      tmpColor.copy(cParchment).lerp(cMountain, smooth01Local(1.15, 2.2, h));
      if (h > 2.2) {
        tmpColor.lerp(cPeak, peakT * 0.85);
      }
      const eastGlaze = smooth01Local(7.1, 8.6, u) * smooth01Local(0.25, 0.9, fDist);
      tmpColor.lerp(cRedValeSoil, eastGlaze * 0.42);

      fColors[i * 3] = tmpColor.r;
      fColors[i * 3 + 1] = tmpColor.g;
      fColors[i * 3 + 2] = tmpColor.b;
    }

    forkGeo.setAttribute('color', new THREE.BufferAttribute(fColors, 3));
    forkGeo.setAttribute('uv', new THREE.BufferAttribute(fUvs, 2));
    forkGeo.computeVertexNormals();

    const forkMat = new THREE.MeshStandardNodeMaterial();
    forkMat.transparent = true;
    forkMat.colorNode = Fn(() => {
      const baseWash = vertexColor();
      const wx = positionWorld.x;
      const wy = positionWorld.y;
      const wz = positionWorld.z;
      const grain = fract(sin(wx.mul(12.9898).add(wz.mul(78.233))).mul(43758.5453));
      const paperTint = baseWash.mul(float(0.96).add(grain.mul(0.06)));

      const contourPhase = fract(wy.mul(2.8));
      const contourBand = smoothstep(0.0, 0.055, contourPhase).mul(
        float(1.0).sub(smoothstep(0.945, 1.0, contourPhase))
      );
      const elevationMask = smoothstep(0.25, 0.65, wy);
      const contourInk = float(1.0).sub(contourBand).mul(elevationMask).mul(0.28);

      const slopeSteepness = clamp(float(1.0).sub(normalWorld.y).mul(2.8), 0.0, 1.0);
      const hatchPattern = sin(wx.add(wz).mul(9.5)).mul(0.5).add(0.5);
      const hatchStroke = smoothstep(0.65, 0.92, hatchPattern).mul(slopeSteepness).mul(0.3);

      const inkColor = color(0x2b241d);
      return mix(paperTint, inkColor, clamp(contourInk.add(hatchStroke), 0.0, 0.62));
    })();

    const fUvNode = uv();
    const forkDistNode = fUvNode.x;
    const wxNode = positionWorld.x;
    const wzNode = positionWorld.z;
    const pastEastBorder = smoothstep(float(MAP_WIDTH * 0.5 - 0.06), float(MAP_WIDTH * 0.5 + 0.04), wxNode);
    const pastNorthBorder = smoothstep(float(-MAP_DEPTH * 0.5 + 0.06), float(-MAP_DEPTH * 0.5 - 0.04), wzNode);
    const outsidePlate = max(pastEastBorder, pastNorthBorder);
    const skirtFade = float(1.0).sub(smoothstep(float(0.64), float(1.12), forkDistNode));
    forkMat.opacityNode = outsidePlate.mul(skirtFade);
    forkMat.roughnessNode = float(0.9);
    forkMat.metalnessNode = float(0.02);

    const ridgeForkMesh = new THREE.Mesh(forkGeo, forkMat);
    ridgeForkMesh.position.set(forkCenterX, 0, forkCenterZ);
    ridgeForkMesh.receiveShadow = true;
    ridgeForkMesh.castShadow = true;
    scene.add(ridgeForkMesh);
    disposables.push(forkGeo, forkMat);
  }

  // 3. Extended Water Plane (Lake Wella, Great Mid-River, plus Sea of Avenda & The Fifth spilling beyond atlas bounds)
  const waterOffsetX = -4;
  const waterOffsetZ = 14;
  const waterGeo = new THREE.PlaneGeometry(148, 120, isSoftware ? 140 : 180, isSoftware ? 116 : 150);
  waterGeo.rotateX(-Math.PI / 2);

  // Bake per-vertex seaMask (R) and normalized shoreline distance (G) for simplified coastal surf waves
  const wPos = waterGeo.attributes.position;
  const wColors = new Float32Array(wPos.count * 3);
  const smooth01 = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i) + waterOffsetX;
    const wz = wPos.getZ(i) + waterOffsetZ;
    const { u, v } = worldToGrid(wx, wz);

    const coastV = southernCoastlineV(u);
    const euclidCoastDist = distanceToSouthernCoast(u, v);
    // Smooth 2D Euclidean distance seaward of shoreline; 0 near water's edge -> 1 offshore
    const normShoreDist = Math.min(1, (v >= coastV ? euclidCoastDist + 0.04 : 0.04) / 1.45);

    // Distance to Great Mid-River centerline to keep inland river water 100% calm (seaMask = 0)
    let minRiverD2 = Infinity;
    for (let j = 0; j < RIVER_POINTS.length - 1; j++) {
      const [ax, ay] = RIVER_POINTS[j];
      const [bx, by] = RIVER_POINTS[j + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / l2)) : 0;
      const px = ax + t * dx;
      const py = ay + t * dy;
      const d2 = (u - px) * (u - px) + (v - py) * (v - py);
      if (d2 < minRiverD2) minRiverD2 = d2;
    }
    const rDist = Math.sqrt(minRiverD2);

    const pastCoast = smooth01(coastV - 0.14, coastV + 0.08, v);
    const outOfInlandRiver = smooth01(0.08, 0.25, rDist);
    const pastEstuary = smooth01(5.88, 6.08, v);
    const seaMask = pastCoast * Math.max(outOfInlandRiver, pastEstuary);
    const shorePhase = fbm2D(u * 1.35 + 4.1, v * 1.35 + 2.7, 2) * 0.5 + 0.5;

    wColors[i * 3] = seaMask;
    wColors[i * 3 + 1] = normShoreDist;
    wColors[i * 3 + 2] = shorePhase;
  }
  waterGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));

  const waterMat = createWaterMaterial();
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(waterOffsetX, 0.04, waterOffsetZ);
  scene.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 4. Instanced Forests (The Greean Forest, The Black Forest, & scattered beech groves)
  const treeConeGeo = new THREE.ConeGeometry(0.28, 0.95, 6);
  treeConeGeo.translate(0, 0.56, 0);
  const treeTrunkGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.25, 5);
  treeTrunkGeo.translate(0, 0.12, 0);

  const greeanMat = createFoliageMaterial(0x4b5c47);
  const blackForestMat = createFoliageMaterial(0x2e372d);
  const trunkMat = new THREE.MeshStandardNodeMaterial();
  trunkMat.colorNode = color(0x4f4338);
  trunkMat.roughnessNode = float(0.92);

  const greeanPositions: Array<{ x: number; y: number; z: number; s: number }> = [];
  const blackPositions: Array<{ x: number; y: number; z: number; s: number }> = [];

  // Deterministic dense scatter for The Greean Forest (A1-B2) spilling well beyond north & west map borders
  for (let i = 0; i < 1650; i++) {
    const rx = (Math.sin(i * 12.9898 + 0.7) * 43758.5453) % 1;
    const rz = (Math.sin(i * 78.233 + 1.5) * 28431.123) % 1;
    const u = -1.85 + Math.abs(rx) * 3.92;
    const v = -1.55 + Math.abs(rz) * 3.72;
    const nEdge = fbm2D(u * 2.1, v * 2.1, 2) * 0.24;

    // Multi-lobed organic canopy inside A1-B2 and spilling far beyond NW boundaries
    const mainLobe = Math.hypot((u - 0.95) / 1.08, (v - 1.02) / 1.08) + nEdge;
    const nwCornerSpill = Math.hypot((u + 0.55) / 1.25, (v + 0.35) / 1.18) + nEdge;
    const westFlankSpill = Math.hypot((u + 0.72) / 1.05, (v - 0.85) / 1.05) + nEdge;
    const northMarginSpill = Math.hypot((u - 0.85) / 1.12, (v + 0.45) / 0.85) + nEdge;

    if (Math.min(mainLobe, nwCornerSpill, westFlankSpill, northMarginSpill) < 0.98) {
      const { x, z } = gridToWorld(u, v);
      const insidePlate = u >= 0.02 && u <= 8.0 && v >= 0.02 && v <= 6.0;
      const yGround = insidePlate ? terrainHeightAtGrid(u, v) : -0.21;
      if (!insidePlate || yGround > 0.25) {
        greeanPositions.push({
          x,
          y: yGround,
          z,
          s: 0.76 + ((i * 7) % 11) * 0.055,
        });
      }
    }
  }

  // Deterministic scatter for The Black Forest (D6-E6)
  for (let i = 0; i < 110; i++) {
    const rx = (Math.sin(i * 39.346 + 4.1) * 19283.73) % 1;
    const rz = (Math.sin(i * 91.113 + 7.2) * 51234.11) % 1;
    const u = 5.32 + Math.abs(rx) * 0.98;
    const v = 3.35 + Math.abs(rz) * 0.68;
    const edgeCheck = Math.hypot((u - 5.8) * 1.4, (v - 3.68) * 1.8);
    if (edgeCheck < 0.72) {
      const h = terrainHeightAtGrid(u, v);
      if (h > 0.22 && waterMaskAtGrid(u, v) < 0.3) {
        const { x, z } = gridToWorld(u, v);
        blackPositions.push({ x, y: h, z, s: 0.78 + (i % 5) * 0.09 });
      }
    }
  }

  const buildTreeInstancing = (
    items: Array<{ x: number; y: number; z: number; s: number }>,
    foliageMat: THREE.Material
  ) => {
    if (items.length === 0) return;
    const crowns = new THREE.InstancedMesh(treeConeGeo, foliageMat, items.length);
    const trunks = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, items.length);
    crowns.castShadow = true;
    const dummy = new THREE.Object3D();
    items.forEach((item, idx) => {
      dummy.position.set(item.x, item.y - 0.02, item.z);
      dummy.scale.set(item.s, item.s * (0.9 + (idx % 3) * 0.14), item.s);
      dummy.rotation.y = (idx * 1.7) % (Math.PI * 2);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);
      trunks.setMatrixAt(idx, dummy.matrix);
    });
    crowns.computeBoundingSphere();
    trunks.computeBoundingSphere();
    scene.add(crowns, trunks);
  };

  buildTreeInstancing(greeanPositions, greeanMat);
  buildTreeInstancing(blackPositions, blackForestMat);
  disposables.push(treeConeGeo, treeTrunkGeo, greeanMat, blackForestMat, trunkMat);

  // 5. Instanced Stone Desert Outcrops & Rocky Ridge Crags
  const rockGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const rockMat = new THREE.MeshStandardNodeMaterial();
  rockMat.colorNode = color(0x8c8173);
  rockMat.roughnessNode = float(0.92);

  const rockItems: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; r: number }> = [];
  for (let i = 0; i < 85; i++) {
    const rx = Math.abs((Math.sin(i * 19.19 + 2.3) * 31415.9) % 1);
    const rz = Math.abs((Math.sin(i * 53.71 + 5.7) * 27182.8) % 1);
    const isRidge = i % 2 === 0;
    const v = isRidge ? 0.68 + rz * 4.8 : 2.65 + rz * 1.85;
    const spineU = 6.75 + 0.22 * Math.sin(v * 1.25) - 0.15 * Math.cos(v * 2.3);
    const u = isRidge ? spineU + (rx - 0.5) * 0.36 : 0.35 + rx * 2.05;
    const h = terrainHeightAtGrid(u, v);
    if (h > 0.25) {
      const { x, z } = gridToWorld(u, v);
      const baseScale = isRidge ? 0.82 + (i % 4) * 0.24 : 0.45 + (i % 3) * 0.22;
      const minSlopeH = isRidge
        ? Math.min(
            h,
            terrainHeightAtGrid(u - 0.04, v),
            terrainHeightAtGrid(u + 0.04, v),
            terrainHeightAtGrid(u, v - 0.04),
            terrainHeightAtGrid(u, v + 0.04)
          )
        : h;
      rockItems.push({
        x,
        y: isRidge ? minSlopeH + baseScale * 0.04 : h - 0.06,
        z,
        sx: baseScale,
        sy: baseScale * (isRidge ? 1.35 : 0.6),
        sz: baseScale,
        r: i * 0.9,
      });
    }
  }

  // Jagged crags along the forked NE Rocky Ridge spur extending past the map border
  for (let i = 0; i < 38; i++) {
    const tFork = 0.06 + (i / 38) * 0.84;
    const scaled = tFork * (FORK_RIDGE_SPINE.length - 1);
    const segIdx = Math.min(FORK_RIDGE_SPINE.length - 2, Math.floor(scaled));
    const localT = scaled - segIdx;
    const [u0, v0] = FORK_RIDGE_SPINE[segIdx];
    const [u1, v1] = FORK_RIDGE_SPINE[segIdx + 1];
    const rx = Math.abs((Math.sin(i * 41.7 + 1.3) * 19283.7) % 1);
    const u = u0 + (u1 - u0) * localT + (rx - 0.5) * 0.34;
    const v = v0 + (v1 - v0) * localT + ((i % 2 === 0 ? 1 : -1) * 0.09);
    const h = terrainHeightAtGrid(u, v);
    if (h > 1.45) {
      const { x, z } = gridToWorld(u, v);
      const baseScale = 0.84 + (i % 4) * 0.24;
      rockItems.push({
        x,
        y: h - 0.08,
        z,
        sx: baseScale,
        sy: baseScale * 1.38,
        sz: baseScale,
        r: i * 1.15,
      });
    }
  }

  if (rockItems.length > 0) {
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockItems.length);
    rocks.castShadow = true;
    const dummy = new THREE.Object3D();
    rockItems.forEach((item, idx) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.scale.set(item.sx, item.sy, item.sz);
      dummy.rotation.set(item.r * 0.2, item.r, 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    rocks.computeBoundingSphere();
    scene.add(rocks);
  }
  disposables.push(rockGeo, rockMat);

  // 6. Composite 3D Architectural Landmarks (Doussa, Mortavi et Lur, Wella, Ironi, Melon's Patch, The Fifth, The Red Vale)
  const stoneMat = new THREE.MeshStandardNodeMaterial();
  stoneMat.colorNode = color(0xdad1c2);
  stoneMat.roughnessNode = float(0.85);

  const roofMat = new THREE.MeshStandardNodeMaterial();
  roofMat.colorNode = color(0x8c3b2b);
  roofMat.roughnessNode = float(0.7);

  const darkInkMat = new THREE.MeshStandardNodeMaterial();
  darkInkMat.colorNode = color(0x2b241d);
  darkInkMat.roughnessNode = float(0.8);
  disposables.push(stoneMat, roofMat, darkInkMat);

  const landmarkPlacements: Array<{
    id: string;
    variant: 'doussa' | 'mortavi' | 'melons' | 'ironi' | 'gate';
  }> = [
    { id: 'doussa', variant: 'doussa' },
    { id: 'mortavi-et-lur', variant: 'mortavi' },
    { id: 'melons-patch', variant: 'melons' },
    { id: 'ironi', variant: 'ironi' },
    { id: 'red-vale', variant: 'gate' },
  ];

  for (const item of landmarkPlacements) {
    const territory = NISSIS_TERRITORIES.find((t) => t.id === item.id);
    if (!territory) continue;
    const { x, z } = gridToWorld(territory.u, territory.v);
    const y = terrainHeightAtWorld(x, z);
    const group = buildSettlementGroup(x, y, z, item.variant, stoneMat, roofMat, darkInkMat);
    if (item.id === 'red-vale') {
      group.rotation.y = Math.PI / 2;
    }
    scene.add(group);
  }

  // Ring of shattered castle ruins (The Dark Halls) surrounding Lake Wella
  buildDarkHallsRuins(scene, stoneMat, darkInkMat);

  // 7. Atmospheric Watercolor / Dust Motes (PointsNodeMaterial)
  const moteCount = isSoftware ? 220 : 480;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const rx = ((Math.sin(i * 17.31) * 43758.54) % 1 + 1) % 1;
    const ry = ((Math.sin(i * 41.73 + 2.1) * 19283.11) % 1 + 1) % 1;
    const rz = ((Math.sin(i * 89.17 + 4.3) * 31415.92) % 1 + 1) % 1;
    motePositions[i * 3] = (rx - 0.5) * MAP_WIDTH;
    motePositions[i * 3 + 1] = 1.2 + ry * 7.5;
    motePositions[i * 3 + 2] = (rz - 0.5) * MAP_DEPTH;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));

  const moteMat = new THREE.PointsNodeMaterial();
  moteMat.positionNode = positionLocal.add(
    vec3(
      sin(time.mul(0.35).add(positionLocal.z.mul(0.2))).mul(0.35),
      sin(time.mul(0.5).add(positionLocal.x.mul(0.3))).mul(0.22),
      0
    )
  );
  moteMat.sizeNode = float(isSoftware ? 3.0 : 4.0);
  moteMat.colorNode = color(0x7c6e5c);
  moteMat.transparent = true;
  moteMat.opacityNode = float(0.32);

  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);
  disposables.push(moteGeo, moteMat);

  // 8. Red Vale Eastern Atmosphere (right-hand side of Rocky Ridge, extending past the east boundary & thickening)
  const veilOffsetX = 48; // Covers x in [+16, +80] (from ridge crest to far past right border x=+32)
  const veilOffsetZ = -6; // Covers z in [-52, +40] so the forked ridge in NE is enveloped in crimson mist
  const veilGeo = new THREE.PlaneGeometry(64, 92, 64, 72);
  veilGeo.rotateX(-Math.PI / 2);

  const vPos = veilGeo.attributes.position;
  const vColors = new Float32Array(vPos.count * 3);
  const smoothStep = (e0: number, e1: number, val: number) => {
    const t = Math.max(0, Math.min(1, (val - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let i = 0; i < vPos.count; i++) {
    const vx = vPos.getX(i) + veilOffsetX;
    const vz = vPos.getZ(i) + veilOffsetZ;
    const { u, v } = worldToGrid(vx, vz);

    const spineU = 6.75 + 0.22 * Math.sin(v * 1.25) - 0.15 * Math.cos(v * 2.3);
    const eastDist = u - spineU;

    // Gentle onset just east of the ridge peaks; progressive buildup beyond the map edge (u > 8.0)
    const innerHaze = smoothStep(0.05, 1.35, eastDist) * 0.42;
    const outerDensity = smoothStep(1.1, 3.85, eastDist) * 0.58;
    // Softly feather far north around the forked NE ridge & south where the ridge meets the coast
    const northSoft = smoothStep(-2.65, 0.15, v);
    const southSoft = 1.0 - smoothStep(5.45, 6.65, v);
    // Let the crisp dark granite peaks of the forked ridge pierce visibly above the Red Vale mist
    const forkDist = distanceToForkRidge(u, v);
    const forkClearance = 1.0 - Math.exp(-(forkDist * forkDist) / 0.24) * 0.72;
    const eastProgress = Math.min(1, (innerHaze + outerDensity) * northSoft * southSoft * forkClearance);
    const deepShift = smoothStep(0.95, 3.2, eastDist);
    const mistSeed = fbm2D(u * 0.9 + 2.3, v * 0.9 + 5.1, 2) * 0.5 + 0.5;

    vColors[i * 3] = eastProgress;
    vColors[i * 3 + 1] = deepShift;
    vColors[i * 3 + 2] = mistSeed;
  }
  veilGeo.setAttribute('color', new THREE.BufferAttribute(vColors, 3));
  disposables.push(veilGeo);

  const veilHeights = [
    { y: 0.35, weight: 0.54, speed: 0.24 },
    { y: 1.25, weight: 0.48, speed: 0.31 },
    { y: 2.35, weight: 0.42, speed: 0.19 },
    { y: 3.55, weight: 0.38, speed: 0.27 },
    { y: 4.85, weight: 0.34, speed: 0.22 },
    { y: 6.15, weight: 0.3, speed: 0.26 },
    { y: 7.4, weight: 0.24, speed: 0.2 },
  ];

  veilHeights.forEach((layer) => {
    const veilMat = new THREE.MeshBasicNodeMaterial();
    veilMat.transparent = true;
    veilMat.depthWrite = false;
    veilMat.fog = false; // Keep rich deep red haze from greying out far to the east

    const info = vertexColor();
    const prog = info.r;
    const deepFactor = info.g;
    const seed = info.b;

    const wx = positionWorld.x;
    const wz = positionWorld.z;
    const wisp = sin(wx.mul(0.22).sub(time.mul(layer.speed)).add(sin(wz.mul(0.18)).mul(1.5)).add(seed.mul(4.0)))
      .mul(0.5)
      .add(0.5);

    const softRose = color(0xc95a44);
    const deepCrimson = color(0x88261a);
    const outerGarnet = color(0x5d170f);

    veilMat.colorNode = mix(mix(softRose, deepCrimson, deepFactor), outerGarnet, smoothstep(0.65, 1.0, deepFactor));
    veilMat.opacityNode = clamp(
      prog.mul(layer.weight).mul(float(0.84).add(wisp.mul(0.16))),
      0.0,
      0.95
    );

    const veilMesh = new THREE.Mesh(veilGeo, veilMat);
    veilMesh.position.set(veilOffsetX, layer.y, veilOffsetZ);
    veilMesh.renderOrder = 4;
    scene.add(veilMesh);
    disposables.push(veilMat);
  });

  // Drifting vermilion atmospheric dust particles inside The Red Vale & beyond the eastern border
  const redMoteCount = isSoftware ? 110 : 220;
  const redMotePos = new Float32Array(redMoteCount * 3);
  for (let i = 0; i < redMoteCount; i++) {
    const rx = ((Math.sin(i * 23.41 + 1.1) * 43758.54) % 1 + 1) % 1;
    const ry = ((Math.sin(i * 61.13 + 3.4) * 19283.11) % 1 + 1) % 1;
    const rz = ((Math.sin(i * 97.73 + 6.2) * 31415.92) % 1 + 1) % 1;
    redMotePos[i * 3] = 24.0 + rx * 28.0; // East of Rocky Ridge across Red Vale & past border
    redMotePos[i * 3 + 1] = 0.8 + ry * 7.2; // Rises slightly higher than Rocky Ridge peaks
    redMotePos[i * 3 + 2] = -36.0 + rz * 56.0;
  }
  const redMoteGeo = new THREE.BufferGeometry();
  redMoteGeo.setAttribute('position', new THREE.BufferAttribute(redMotePos, 3));

  const redMoteMat = new THREE.PointsNodeMaterial();
  redMoteMat.positionNode = positionLocal.add(
    vec3(
      sin(time.mul(0.45).add(positionLocal.z.mul(0.25))).mul(0.55),
      sin(time.mul(0.6).add(positionLocal.x.mul(0.2))).mul(0.25),
      0
    )
  );
  redMoteMat.sizeNode = float(isSoftware ? 3.5 : 4.5);
  redMoteMat.colorNode = color(0xb93c28);
  redMoteMat.transparent = true;
  redMoteMat.opacityNode = float(0.42);
  redMoteMat.fog = false;

  const redMotes = new THREE.Points(redMoteGeo, redMoteMat);
  scene.add(redMotes);
  disposables.push(redMoteGeo, redMoteMat);

  // 9. Animated Ironi Plateau Cliff-Lip Waterfall & Spreading Delta Fan into The Great Mid-River
  {
    const buildBankCurve = (bank: ReadonlyArray<[number, number]>) => {
      const pts: THREE.Vector3[] = [];
      let prevY = Infinity;
      for (let i = 0; i < bank.length; i++) {
        const [u, v] = bank[i];
        const { x, z } = gridToWorld(u, v);
        const isEnd = i === bank.length - 1;
        const gy = terrainHeightAtGrid(u, v);
        const rawY = isEnd ? 0.048 : Math.max(0.06, gy + 0.085);
        const y = i === 0 ? rawY : Math.min(prevY - 0.01, rawY);
        prevY = y;
        pts.push(new THREE.Vector3(x, y, z));
      }
      return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    };

    const northCurve = buildBankCurve(WATERFALL_NORTH_BANK);
    const southCurve = buildBankCurve(WATERFALL_SOUTH_BANK);

    const lengthSteps = 64;
    const widthSteps = 14;
    const wfPositions = new Float32Array((lengthSteps + 1) * (widthSteps + 1) * 3);
    const wfUvs = new Float32Array((lengthSteps + 1) * (widthSteps + 1) * 2);
    const wfColors = new Float32Array((lengthSteps + 1) * (widthSteps + 1) * 3);
    const wfIndices: number[] = [];

    const pN = new THREE.Vector3();
    const pS = new THREE.Vector3();
    const tN = new THREE.Vector3();
    const tS = new THREE.Vector3();

    for (let i = 0; i <= lengthSteps; i++) {
      const t = i / lengthSteps;
      northCurve.getPointAt(t, pN);
      southCurve.getPointAt(t, pS);
      northCurve.getTangentAt(t, tN);
      southCurve.getTangentAt(t, tS);

      const avgDrop = Math.max(0, -(tN.y + tS.y) * 0.5);
      const cascadeFactor = Math.min(1, Math.max(0.16, avgDrop * 1.65));
      const plungeFactor = Math.exp(-Math.pow((t - 0.42) / 0.14, 2));
      const riverMerge = 1 - Math.max(0, Math.min(1, (t - 0.84) / 0.16));

      for (let j = 0; j <= widthSteps; j++) {
        const s = j / widthSteps;
        const vx = pN.x + (pS.x - pN.x) * s;
        const vz = pN.z + (pS.z - pN.z) * s;
        const baseY = pN.y + (pS.y - pN.y) * s;

        const sideOffset = (s - 0.5) * 2.0;
        const arch = (1 - sideOffset * sideOffset) * 0.04;
        const groundHere = terrainHeightAtWorld(vx, vz);
        const minClearY =
          t > 0.88
            ? 0.048
            : Math.max(0.052, groundHere + 0.075 * riverMerge + 0.015);
        const vy = Math.max(baseY, minClearY) + arch * riverMerge;

        const idx = i * (widthSteps + 1) + j;
        wfPositions[idx * 3] = vx;
        wfPositions[idx * 3 + 1] = vy;
        wfPositions[idx * 3 + 2] = vz;

        wfUvs[idx * 2] = s;
        wfUvs[idx * 2 + 1] = t;

        wfColors[idx * 3] = cascadeFactor;
        wfColors[idx * 3 + 1] = plungeFactor;
        wfColors[idx * 3 + 2] = riverMerge;
      }
    }

    for (let i = 0; i < lengthSteps; i++) {
      for (let j = 0; j < widthSteps; j++) {
        const a = i * (widthSteps + 1) + j;
        const b = (i + 1) * (widthSteps + 1) + j;
        const c = (i + 1) * (widthSteps + 1) + (j + 1);
        const d = i * (widthSteps + 1) + (j + 1);
        wfIndices.push(a, b, d, b, c, d);
      }
    }

    const wfGeo = new THREE.BufferGeometry();
    wfGeo.setAttribute('position', new THREE.BufferAttribute(wfPositions, 3));
    wfGeo.setAttribute('uv', new THREE.BufferAttribute(wfUvs, 2));
    wfGeo.setAttribute('color', new THREE.BufferAttribute(wfColors, 3));
    wfGeo.setIndex(wfIndices);
    wfGeo.computeVertexNormals();

    const wfMat = new THREE.MeshStandardNodeMaterial();
    wfMat.transparent = true;
    wfMat.depthWrite = false;
    wfMat.side = THREE.DoubleSide;

    const wfUv = uv();
    const wfInfo = vertexColor();
    const wfCascade = wfInfo.r;
    const wfPlunge = wfInfo.g;
    const wfMerge = wfInfo.b;
    const acrossCenter = float(1.0).sub(abs(wfUv.x.sub(0.5)).mul(2.0));

    // Gentle animated ripples flowing down the cliff & across the braided delta fan
    const surfaceRipple = sin(wfUv.y.mul(38.0).sub(time.mul(6.8)).add(wfUv.x.mul(7.0)))
      .mul(0.03)
      .mul(wfCascade.add(0.22))
      .mul(acrossCenter)
      .mul(wfMerge);
    wfMat.positionNode = positionLocal.add(vec3(0, surfaceRipple, 0));

    wfMat.colorNode = Fn(() => {
      const riverSlate = color(0x788e96); // Exact match to The Great Mid-River water
      const deepCascadeTeal = color(0x4f7f8c);
      const aeratedAqua = color(0x6db6bd);
      const brightFoam = color(0xf5f1e7);

      // Multi-strand braided currents fanning outward down the slope
      const braid1 = sin(
        wfUv.y.mul(32.0).sub(time.mul(6.4)).add(sin(wfUv.x.mul(14.0)).mul(1.8))
      );
      const braid2 = sin(
        wfUv.y.mul(54.0).sub(time.mul(9.6)).sub(wfUv.x.mul(18.0))
      );
      const rushStreak = smoothstep(0.32, 0.92, braid1.mul(0.58).add(braid2.mul(0.42)));

      // White froth at the cliff lip, plunge zone, and subtle feathered bank foam
      const lipFroth = float(1.0).sub(smoothstep(0.0, 0.18, wfUv.y)).mul(0.52);
      const edgeFroth = smoothstep(0.58, 0.95, abs(wfUv.x.sub(0.5)).mul(2.0)).mul(0.28);
      const plungeChurn = wfPlunge.mul(
        float(0.45).add(sin(time.mul(7.5).add(wfUv.x.mul(16.0))).mul(0.22).add(0.18))
      );

      const foamAmt = clamp(
        rushStreak.mul(wfCascade.mul(0.8).add(0.2)).add(lipFroth).add(edgeFroth).add(plungeChurn),
        0.0,
        1.0
      ).mul(wfMerge);

      const cascadeTone = mix(deepCascadeTeal, aeratedAqua, clamp(wfCascade.mul(0.75).add(0.15), 0.0, 1.0));
      const streamBody = mix(riverSlate, cascadeTone, wfMerge);
      return mix(streamBody, brightFoam, foamAmt);
    })();

    wfMat.opacityNode = clamp(
      smoothstep(0.0, 0.14, acrossCenter).mul(mix(float(0.65), float(0.96), wfMerge)),
      0.0,
      0.96
    );
    wfMat.roughnessNode = float(0.24);
    wfMat.metalnessNode = float(0.04);

    const waterfallMesh = new THREE.Mesh(wfGeo, wfMat);
    waterfallMesh.renderOrder = 3;
    scene.add(waterfallMesh);
    disposables.push(wfGeo, wfMat);

    // Rock boulders flanking the two cliff-lip starting points on the eastern brow of Ironi Plateau
    const northLip = WATERFALL_NORTH_BANK[0];
    const southLip = WATERFALL_SOUTH_BANK[0];
    const lipRockAnchors = [
      { u: northLip[0] - 0.03, v: northLip[1] - 0.035, s: 0.72 },
      { u: southLip[0] - 0.03, v: southLip[1] + 0.035, s: 0.68 },
    ];
    lipRockAnchors.forEach((lr) => {
      const rw = gridToWorld(lr.u, lr.v);
      const ry = terrainHeightAtGrid(lr.u, lr.v);
      const boulder = new THREE.Mesh(rockGeo, rockMat);
      boulder.position.set(rw.x, ry + 0.05, rw.z);
      boulder.scale.set(lr.s, lr.s * 0.72, lr.s);
      boulder.castShadow = true;
      scene.add(boulder);
    });

    // Animated falling spray & plunge-pool mist droplets along the cliff drop
    const sprayCount = isSoftware ? 72 : 140;
    const sprayPos = new Float32Array(sprayCount * 3);
    const sprayInfo = new Float32Array(sprayCount * 3);

    const lipNorth = northCurve.getPointAt(0.08);
    const lipSouth = southCurve.getPointAt(0.08);
    const poolNorth = northCurve.getPointAt(0.46);
    const poolSouth = southCurve.getPointAt(0.46);

    for (let i = 0; i < sprayCount; i++) {
      const rx = ((Math.sin(i * 31.7 + 0.9) * 43758.54) % 1 + 1) % 1;
      const rz = ((Math.sin(i * 73.3 + 2.3) * 19283.11) % 1 + 1) % 1;
      const seed = ((Math.sin(i * 47.9 + 5.1) * 31415.92) % 1 + 1) % 1;
      const isMist = i % 3 === 0;

      const startX = lipNorth.x + (lipSouth.x - lipNorth.x) * rx;
      const startY = lipNorth.y + (lipSouth.y - lipNorth.y) * rx + 0.08;
      const startZ = lipNorth.z + (lipSouth.z - lipNorth.z) * rx;

      const endX = poolNorth.x + (poolSouth.x - poolNorth.x) * rx;
      const endY = poolNorth.y + (poolSouth.y - poolNorth.y) * rx + 0.04;
      const endZ = poolNorth.z + (poolSouth.z - poolNorth.z) * rx;

      if (isMist) {
        sprayPos[i * 3] = endX + (rz - 0.5) * 0.45;
        sprayPos[i * 3 + 1] = endY + 0.06;
        sprayPos[i * 3 + 2] = endZ + (rz - 0.5) * 0.45;
      } else {
        sprayPos[i * 3] = startX;
        sprayPos[i * 3 + 1] = startY;
        sprayPos[i * 3 + 2] = startZ;
      }

      sprayInfo[i * 3] = seed;
      sprayInfo[i * 3 + 1] = isMist ? 1.0 : 0.0;
      sprayInfo[i * 3 + 2] = isMist ? rz - 0.5 : (endX - startX) * 0.5;
    }

    const avgFallX = (poolNorth.x + poolSouth.x) * 0.5 - (lipNorth.x + lipSouth.x) * 0.5;
    const avgFallY = (poolNorth.y + poolSouth.y) * 0.5 - (lipNorth.y + lipSouth.y) * 0.5;
    const avgFallZ = (poolNorth.z + poolSouth.z) * 0.5 - (lipNorth.z + lipSouth.z) * 0.5;

    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    sprayGeo.setAttribute('color', new THREE.BufferAttribute(sprayInfo, 3));

    const sprayMat = new THREE.PointsNodeMaterial();
    const sData = vertexColor();
    const sSeed = sData.r;
    const sIsMist = sData.g;
    const sLateral = sData.b;

    const fallPhase = fract(time.mul(0.86).add(sSeed));
    const fallMotion = vec3(
      float(avgFallX).mul(fallPhase),
      float(avgFallY).mul(fallPhase),
      float(avgFallZ).mul(fallPhase)
    );
    const mistMotion = vec3(
      sLateral.mul(fallPhase).mul(0.55),
      fallPhase.mul(0.55),
      sin(fallPhase.mul(6.28318).add(sSeed.mul(6.0))).mul(0.22)
    );
    sprayMat.positionNode = positionLocal.add(mix(fallMotion, mistMotion, sIsMist));
    sprayMat.sizeNode = float(isSoftware ? 4.0 : 5.0);
    sprayMat.colorNode = color(0xf7f4eb);
    sprayMat.transparent = true;
    sprayMat.depthWrite = false;
    sprayMat.opacityNode = sin(fallPhase.mul(3.14159)).mul(0.75);

    const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    sprayPoints.renderOrder = 4;
    scene.add(sprayPoints);
    disposables.push(sprayGeo, sprayMat);
  }

  return {
    terrainMesh,
    waterMesh,
    showGridUniform,
    activeFocusUniform,
    activeRadiusUniform,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
