import * as THREE from 'three/webgpu';
import {
  Fn,
  abs,
  bumpMap,
  color,
  float,
  mix,
  normalLocal,
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  texture,
} from 'three/tsl';
import {
  DovePose,
  rockSurfaceHeightAt,
} from './laughingDoveKinematics';
import {
  createLaughingDoveTextures,
  DoveTextureSet,
} from './laughingDoveTextures';
import {
  buildInstancedPlumageMesh,
  createFlightFeatherMaterial,
  createPlumageUniforms,
  FeatherInstanceSpec,
} from './laughingDovePlumage';

export interface LaughingDoveSceneHandles {
  doveRoot: THREE.Group;
  applyPose: (pose: DovePose, seedTarget: { x: number; z: number } | null) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createFeatherBladeGeometry(
  length: number,
  width: number,
  camber = 0.014,
  tipTaper = 0.24,
  cupCurve = 0.01
): THREE.BufferGeometry {
  const segU = 6;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const baseTaper = Math.min(1, v / 0.16) * 0.72 + 0.28;
    const wProfile =
      (Math.sin(Math.pow(v, 0.56) * Math.PI) * (1 - v * (1 - tipTaper)) +
        (1 - v) * 0.3) *
      baseTaper;
    const halfW = Math.max(0.004, width * 0.5 * wProfile);
    const z = v * length;
    const archY = Math.sin(v * Math.PI) * camber - v * v * camber * 0.35;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const xNorm = (u - 0.5) * 2;
      const x = xNorm * halfW;
      const crossCamber = (1 - xNorm * xNorm) * 0.012 - Math.abs(xNorm) * cupCurve;
      positions.push(x, archY + crossCamber, z);
      uvs.push(u, 1 - v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates sculpted pigeon torso coordinates & surface normal analytically
 * for both the high-res under-skin core mesh AND overlapping instanced feathers.
 * zParam in [-0.40, +0.26], theta in [0, 2*PI] where:
 *   theta = 0 (+Y dorsal back), theta = PI (-Y ventral belly), theta = +/-PI/2 (flanks)
 */
function evaluateTorsoPoint(z: number, theta: number): THREE.Vector3 {
  const t = (z + 0.40) / 0.66; // 0 = rump (-0.40), 1 = neck collar (+0.26)
  // Smooth organic teardrop radii profile along body spine
  const rx =
    0.152 * Math.sin(Math.pow(Math.max(0.001, Math.min(0.999, t)), 0.72) * Math.PI);
  const ryProfile =
    0.168 * Math.sin(Math.pow(Math.max(0.001, Math.min(0.999, t)), 0.78) * Math.PI);

  const cosT = Math.cos(theta); // +1 dorsal, -1 ventral
  const sinT = Math.sin(theta);

  // Deeper proud breast keel on ventral side (+Z chest), gentle taper toward rump
  const chestFulness = Math.max(0, 1 - Math.abs(z - 0.06) / 0.25);
  let y = cosT * ryProfile;
  if (y < 0) {
    y *= 1.14 + chestFulness * 0.14;
  } else {
    y *= 0.92 + Math.max(0, z) * 0.14;
  }

  const xScale = z < -0.06 ? 0.80 : 0.92;
  return new THREE.Vector3(sinT * rx * xScale, y, z);
}

function createSculptedTorsoGeometry(): THREE.BufferGeometry {
  const segZ = 34;
  const segTheta = 44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const t = iz / segZ;
    const z = -0.40 + t * 0.66;
    for (let it = 0; it <= segTheta; it++) {
      const phi = (it / segTheta) * Math.PI * 2;
      // Rotate phi so u=0.5 aligns cleanly with dorsal (+Y), matching bodyColorMap
      const theta = phi - Math.PI;
      const p = evaluateTorsoPoint(z, theta);
      positions.push(p.x, p.y, p.z);
      uvs.push(it / segTheta, t);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let it = 0; it < segTheta; it++) {
      const a = iz * (segTheta + 1) + it;
      const b = a + 1;
      const c = a + (segTheta + 1);
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates smooth neck-to-crown head surface analytically for under-skin mesh & crown feathers.
 * y in [-0.03, +0.222], phi in [0, 2*PI] (phi=0 -> +Z face/front, phi=PI -> -Z nape)
 */
function evaluateHeadPoint(y: number, phi: number): THREE.Vector3 {
  const t = Math.max(0.001, Math.min(0.999, (y + 0.03) / 0.252));
  // Smooth organic neck base -> slender mid-neck -> rounded dove cranium -> crown tip
  let r = 0.062;
  if (t < 0.34) {
    const u = t / 0.34;
    r = THREE.MathUtils.lerp(0.081, 0.061, Math.sin(u * Math.PI * 0.5));
  } else if (t < 0.72) {
    const u = (t - 0.34) / 0.38;
    r = THREE.MathUtils.lerp(0.061, 0.082, Math.sin(u * Math.PI * 0.5));
  } else {
    const u = (t - 0.72) / 0.28;
    r = 0.082 * Math.cos(u * Math.PI * 0.49);
  }

  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const x = sinP * r * 0.85;
  const crownBias = Math.max(0, Math.sin(((y - 0.06) / 0.16) * Math.PI));
  const z =
    cosP *
    r *
    (cosP > 0 ? 1.08 + crownBias * 0.18 : 1.06 + crownBias * 0.08);

  return new THREE.Vector3(x, y, z);
}

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const segY = 30;
  const segPhi = 44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const t = iy / segY;
    const y = -0.03 + t * 0.252;
    for (let ip = 0; ip <= segPhi; ip++) {
      const phi = (ip / segPhi) * Math.PI * 2;
      const p = evaluateHeadPoint(y, phi);
      positions.push(p.x, p.y, p.z);
      uvs.push(ip / segPhi, t);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iy * (segPhi + 1) + ip;
      const b = a + 1;
      const c = a + (segPhi + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates ~780 overlapping contoured 3D feathers across the dove's torso,
 * breast, belly, copper-and-black bifurcated necklace collar, cinnamon mantle, & blue-grey rump.
 */
function generateTorsoFeatherSpecs(): FeatherInstanceSpec[] {
  const rand = seededRand(4049);
  const specs: FeatherInstanceSpec[] = [];

  const pinkBase = new THREE.Color('#c27d8b');
  const pinkTip = new THREE.Color('#dfadbc');
  const bellyBase = new THREE.Color('#cbb1b0');
  const bellyTip = new THREE.Color('#e8dcd6');
  const cinBase = new THREE.Color('#9e533e');
  const cinTip = new THREE.Color('#cf7b5c');
  const cinPaleTip = new THREE.Color('#df997c');
  const slateBase = new THREE.Color('#4d556e');
  const slateTip = new THREE.Color('#747f9e');
  const neckBlack = new THREE.Color('#191316');
  const neckCopper = new THREE.Color('#d27b47');

  const tmpPos = new THREE.Vector3();
  const tmpBack = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpTangent = new THREE.Vector3();

  // 19 staggered shingled rows from neck collar (z = +0.23) tailward to rump (z = -0.35)
  const rows = 19;
  for (let r = 0; r < rows; r++) {
    const rowT = r / (rows - 1);
    const z = 0.23 - rowT * 0.58;
    const cols = Math.round(18 + Math.sin(rowT * Math.PI) * 10);

    for (let c = 0; c < cols; c++) {
      const colFrac = (c + (r % 2) * 0.5 + (rand() - 0.5) * 0.24) / cols;
      const theta = colFrac * Math.PI * 2 - Math.PI; // -PI..PI; 0 = dorsal, +/-PI = ventral

      tmpPos.copy(evaluateTorsoPoint(z, theta));
      const pRear = evaluateTorsoPoint(z - 0.025, theta);
      const pSide = evaluateTorsoPoint(z, theta + 0.05);

      tmpBack.subVectors(pRear, tmpPos).normalize();
      tmpSide.subVectors(pSide, tmpPos).normalize();
      tmpNormal.crossVectors(tmpSide, tmpBack).normalize();
      // Ensure normal faces strictly outward from torso spine (0,0,z)
      if (tmpNormal.x * tmpPos.x + tmpNormal.y * tmpPos.y < 0) {
        tmpNormal.negate();
      }

      // Feather points backward (-Z_torso) with subtle 2-3 deg outward shingle lift
      tmpTangent.copy(tmpBack).addScaledVector(tmpNormal, 0.032 + rand() * 0.018).normalize();
      // Slight outer offset so feather roots sit flush over darkened skin core
      tmpPos.addScaledVector(tmpNormal, 0.0015);

      const dorsalness = Math.cos(theta); // +1 dorsal back, -1 ventral belly
      const isFrontNeck = rowT >= 0.02 && rowT <= 0.27 && dorsalness < 0.10;

      let zone: 0 | 1 | 2 | 3 = 0;
      const bCol = new THREE.Color();
      const tCol = new THREE.Color();
      let len = 0.088;
      let wid = 0.066;

      if (isFrontNeck && (dorsalness < -0.18 || rand() > 0.32)) {
        // Bifurcated black-and-copper foreneck necklace feathers wrapping across front throat & breast!
        zone = 2;
        bCol.copy(neckBlack);
        tCol.copy(neckCopper).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05);
        len = 0.052 + rand() * 0.01;
        wid = 0.044 + rand() * 0.008;
      } else if (dorsalness > 0.16) {
        // Dorsal mantle (warm cinnamon) blending cleanly into blue-grey rump near tail
        zone = 1;
        const rumpMix = THREE.MathUtils.smoothstep(rowT, 0.58, 0.88);
        const slateRoll = rand() < rumpMix + 0.14;
        if (slateRoll) {
          bCol.copy(slateBase);
          tCol.copy(slateTip).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
        } else {
          bCol.copy(cinBase);
          tCol.copy(rand() > 0.4 ? cinTip : cinPaleTip).offsetHSL(
            (rand() - 0.5) * 0.02,
            0,
            (rand() - 0.5) * 0.04
          );
        }
        len = 0.08 + rowT * 0.028 + rand() * 0.012;
        wid = 0.058 + rowT * 0.014;
      } else {
        // Plush vinous-pink breast grading to pale buffy-cream lower belly/undertail
        zone = 0;
        const bellyMix = THREE.MathUtils.smoothstep(rowT, 0.45, 0.88) * THREE.MathUtils.clamp(-dorsalness, 0, 1);
        bCol.copy(pinkBase).lerp(bellyBase, bellyMix);
        tCol.copy(pinkTip).lerp(bellyTip, bellyMix).offsetHSL(0, 0, (rand() - 0.5) * 0.04);
        len = 0.072 + rowT * 0.026 + rand() * 0.01;
        wid = 0.056 + rowT * 0.014;
      }

      specs.push({
        position: tmpPos.clone(),
        normal: tmpNormal.clone(),
        tangent: tmpTangent.clone(),
        length: len * 1.18,
        width: wid * 1.24,
        baseColor: bCol,
        tipColor: tCol,
        zone,
        seed: rand(),
        coverOcc: zone === 2 ? 0.34 : 0.44,
        bristleWeight: 0.45 + rand() * 0.35,
      });
    }
  }

  return specs;
}

/**
 * Generates ~220 sleek silky micro-feathers sweeping cleanly backward over the lilac-pink crown,
 * forehead, cheeks, and neck while preserving clean openings around the eye sockets and cere.
 */
function generateHeadFeatherSpecs(): FeatherInstanceSpec[] {
  const rand = seededRand(8129);
  const specs: FeatherInstanceSpec[] = [];

  const crownBase = new THREE.Color('#c78ca0');
  const crownTip = new THREE.Color('#e3b4c5');
  const cheekTip = new THREE.Color('#da9fb3');

  const eyeCenters = [
    new THREE.Vector3(-0.056, 0.151, 0.041),
    new THREE.Vector3(0.056, 0.151, 0.041),
  ];
  const cereCenter = new THREE.Vector3(0, 0.138, 0.084);

  const tmpPos = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpTangent = new THREE.Vector3();

  const rings = 15;
  for (let r = 0; r < rings; r++) {
    const rt = r / (rings - 1);
    const y = 0.214 - rt * 0.178; // Crown apex down seamlessly to neck collar (y = 0.036)
    const cols = Math.round(11 + Math.sin((0.18 + rt * 0.82) * Math.PI * 0.82) * 11);

    for (let c = 0; c < cols; c++) {
      const phi = ((c + (r % 2) * 0.5 + (rand() - 0.5) * 0.15) / cols) * Math.PI * 2;
      tmpPos.copy(evaluateHeadPoint(y, phi));

      // Keep eye sockets and fleshy cere completely clear
      if (
        tmpPos.distanceTo(eyeCenters[0]) < 0.038 ||
        tmpPos.distanceTo(eyeCenters[1]) < 0.038 ||
        tmpPos.distanceTo(cereCenter) < 0.035
      ) {
        continue;
      }

      const pUp = evaluateHeadPoint(y + 0.014, phi);
      const pDown = evaluateHeadPoint(y - 0.014, phi);
      const pSide = evaluateHeadPoint(y, phi + 0.06);
      const tUp = pUp.clone().sub(tmpPos).normalize();
      const tSide = pSide.clone().sub(tmpPos).normalize();
      tmpNormal.crossVectors(tSide, tUp).normalize();
      if (tmpNormal.x * tmpPos.x + tmpNormal.z * tmpPos.z < 0) {
        tmpNormal.negate();
      }

      // On crown & upper skull sweep cleanly backward toward nape; lower neck flows down into collar
      const alongDown = pDown.clone().sub(tmpPos).normalize();
      const towardNape = evaluateHeadPoint(y, phi + (Math.sin(phi) >= 0 ? 0.08 : -0.08))
        .sub(tmpPos)
        .normalize();
      const napeWeight = 0.58 * (1 - rt * 0.65);
      tmpTangent
        .copy(alongDown)
        .multiplyScalar(1 - napeWeight)
        .addScaledVector(towardNape, napeWeight)
        .normalize();
      // Flatten tangent onto skull/neck surface so feathers drape like velvet
      tmpTangent
        .addScaledVector(tmpNormal, -tmpTangent.dot(tmpNormal))
        .normalize()
        .addScaledVector(tmpNormal, rt < 0.45 ? 0.002 : 0.006)
        .normalize();

      tmpPos.addScaledVector(tmpNormal, rt > 0.68 ? -0.003 : 0.0005);

      const bCol = crownBase.clone();
      const tCol = (tmpPos.y > 0.12 && tmpPos.z > 0 ? crownTip : cheekTip)
        .clone()
        .offsetHSL(0, 0, (rand() - 0.5) * 0.03);

      const scale = 0.024 + rt * 0.011;
      specs.push({
        position: tmpPos.clone(),
        normal: tmpNormal.clone(),
        tangent: tmpTangent.clone(),
        length: scale * 1.24,
        width: scale * 1.15,
        baseColor: bCol,
        tipColor: tCol,
        zone: 3,
        seed: rand(),
        coverOcc: 0.4,
        bristleWeight: 0.08 + rt * 0.14,
      });
    }
  }

  // Crown apex cap micro-feathers so smooth under-mesh never peeks through the very top
  for (let i = 0; i < 6; i++) {
    const phi = (i / 6) * Math.PI * 2;
    const p = evaluateHeadPoint(0.219, phi);
    specs.push({
      position: p,
      normal: new THREE.Vector3(0, 1, 0),
      tangent: new THREE.Vector3(Math.sin(phi) * 0.25, -0.1, -0.96).normalize(),
      length: 0.032,
      width: 0.028,
      baseColor: crownBase.clone(),
      tipColor: crownTip.clone(),
      zone: 3,
      seed: rand(),
      coverOcc: 0.35,
      bristleWeight: 0.06,
    });
  }

  return specs;
}

/**
 * Generates layered scalloped upper lesser & median covert feathers for each wing
 * cradling the shoulder naturally in warm cinnamon and cool blue-grey plumage.
 */
function generateWingCovertSpecs(side: 1 | -1): FeatherInstanceSpec[] {
  const rand = seededRand(side > 0 ? 5501 : 5502);
  const specs: FeatherInstanceSpec[] = [];

  const cinBase = new THREE.Color('#a45640');
  const cinTip = new THREE.Color('#d28262');
  const slateBase = new THREE.Color('#515a74');
  const slateTip = new THREE.Color('#7784a6');

  for (let row = 0; row < 4; row++) {
    const rt = row / 3; // 0 shoulder top -> 1 lower median covert bank
    const cols = 6 + Math.floor(rt * 2);
    for (let col = 0; col < cols; col++) {
      const ct = col / Math.max(1, cols - 1); // 0 leading edge -> 1 trailing inner back
      const x = side * (0.012 + (1 - rt) * 0.02 + Math.sin(ct * Math.PI) * 0.014);
      const y = 0.016 - rt * 0.068 - Math.abs(ct - 0.4) * 0.018;
      const z = -0.02 - ct * 0.21 - rt * 0.036;

      const normal = new THREE.Vector3(side * 0.94, 0.34 - rt * 0.24, 0.08).normalize();
      const tangent = new THREE.Vector3(-side * 0.14, -0.18, -0.97).normalize();
      tangent.addScaledVector(normal, 0.035).normalize();

      const isSlateLower = rt > 0.56 || (rt > 0.38 && rand() > 0.55);
      const bCol = (isSlateLower ? slateBase : cinBase).clone();
      const tCol = (isSlateLower ? slateTip : cinTip)
        .clone()
        .offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.04);

      specs.push({
        position: new THREE.Vector3(x, y, z),
        normal,
        tangent,
        length: 0.098 + rt * 0.044 + rand() * 0.01,
        width: 0.072 + rt * 0.022,
        baseColor: bCol,
        tipColor: tCol,
        zone: 1,
        seed: rand(),
        coverOcc: 0.42,
        bristleWeight: 0.55,
      });
    }
  }

  return specs;
}

/**
 * High-resolution organic craggy granite boulder matching rockSurfaceHeightAt(x, z) flush at crest,
 * rendered with crisp 3D procedural world-space mineral texture & dusty cliff lichen (zero UV stretch).
 */
function createHighResRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1.52, 2.25, 2.0, 80, 28, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const radial = Math.hypot(x, z);
    const normR = Math.min(1, radial / 1.7);

    if (y > 0.65) {
      const walkableBlend = Math.max(0, 1 - Math.max(0, radial - 0.36) / 0.96);
      const exactTop = rockSurfaceHeightAt(x, z);
      const slopeDrop = Math.max(0, radial - 0.42) * 0.64;
      const crag =
        Math.sin(x * 3.8 + z * 2.5) * 0.058 +
        Math.cos(x * 7.2 - z * 5.3) * 0.022 +
        Math.sin(x * 13.0 + z * 11.0) * 0.008;
      y = exactTop * walkableBlend + (exactTop - slopeDrop + crag) * (1 - walkableBlend);
    } else {
      const depthT = (1.0 - y) / 2.0;
      const angle = Math.atan2(z, x);
      const strataStep =
        Math.sin(y * 10.5 + angle * 3.0) * 0.062 +
        Math.cos(y * 22.0 - angle * 5.0) * 0.018;
      const facet =
        Math.cos(angle * 5.0 + y * 2.4) * 0.12 +
        Math.sin(angle * 9.0 - y * 3.8) * 0.045;
      const expand = 1.0 + depthT * 0.56 + strataStep + facet * normR;
      x *= expand;
      z *= expand;
      y = -0.18 - depthT * 1.62 + strataStep * 0.42;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function createOutcropFacetGeometry(
  seed: number,
  radius: number,
  height: number
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const chiseled =
      0.88 +
      0.14 * Math.sin(x * 3.2 + seed) * Math.cos(z * 2.8 - seed * 0.5) +
      0.07 * Math.sin(y * 6.0 + seed * 1.3) +
      0.025 * Math.cos(x * 11.0 - z * 9.5);
    x *= chiseled;
    z *= chiseled * 0.94;
    y *= (height / (radius * 2)) * (0.9 + 0.1 * Math.cos(x * 4.4 + seed));
    if (y < -height * 0.35) y = -height * 0.35;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createWorldSpaceGraniteMaterial(
  colorTex: THREE.Texture,
  bumpTex: THREE.Texture
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();

  mat.colorNode = Fn(() => {
    const wp = positionWorld;
    // Clean triplanar mineral granite projection (zero UV stretching, zero dots/stripes)
    const nw = abs(normalWorld);
    const blend = nw.div(nw.x.add(nw.y).add(nw.z).add(0.0001));
    const scale = float(0.48);

    const colX = texture(colorTex, wp.yz.mul(scale)).rgb;
    const colY = texture(colorTex, wp.xz.mul(scale)).rgb;
    const colZ = texture(colorTex, wp.xy.mul(scale)).rgb;
    const stone = colX.mul(blend.x).add(colY.mul(blend.y)).add(colZ.mul(blend.z));

    // Gentle sunlit olive-grey moss/lichen patches on flat upper rock shelves
    const upFacing = smoothstep(0.62, 0.92, normalLocal.y);
    const lichenNoise = sin(wp.x.mul(3.6).add(1.1)).mul(sin(wp.z.mul(4.1).sub(0.6)));
    const lichenMask = smoothstep(0.32, 0.78, lichenNoise).mul(upFacing).mul(0.24);

    return mix(stone, color(0x6e7b64), lichenMask);
  })();

  mat.normalNode = bumpMap(texture(bumpTex, positionWorld.xz.mul(0.48)), float(0.065));
  mat.roughnessNode = float(0.92);
  mat.metalnessNode = float(0.02);
  return mat;
}

export function buildLaughingDoveScene(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftware: boolean
): LaughingDoveSceneHandles {
  const textures: DoveTextureSet = createLaughingDoveTextures(maxAnisotropy);
  const { uRuffle, uCollarPuff } = createPlumageUniforms();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  scene.environment = textures.envMap;
  scene.background = new THREE.Color(0x3cb3ed);
  scene.fog = new THREE.FogExp2(0x4fc0f2, 0.015);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ---------------------------------------------------------------------------
  // 1. Cerulean Atmospheric Sky Dome & Soft Floating Bokeh Motes
  // ---------------------------------------------------------------------------
  const skyGeo = trackGeo(new THREE.SphereGeometry(48, 36, 24));
  const skyMat = trackMat(
    new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  skyMat.colorNode = texture(textures.skyBackdropMap);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // Subtle sun-lit soft circular bokeh orbs drifting calmly in background air
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 64;
  moteCanvas.height = 64;
  const mCtx = moteCanvas.getContext('2d');
  if (mCtx) {
    const mGrad = mCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    mGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    mGrad.addColorStop(0.55, 'rgba(220, 246, 255, 0.38)');
    mGrad.addColorStop(1, 'rgba(220, 246, 255, 0)');
    mCtx.fillStyle = mGrad;
    mCtx.fillRect(0, 0, 64, 64);
  }
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  moteTex.colorSpace = THREE.SRGBColorSpace;
  const moteCount = 36;
  const moteGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.14));
  const moteMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: moteTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  const moteRand = seededRand(7741);
  const moteDummy = new THREE.Object3D();
  for (let i = 0; i < moteCount; i++) {
    moteDummy.position.set(
      (moteRand() - 0.5) * 6.5,
      0.1 + moteRand() * 2.4,
      -1.8 - moteRand() * 4.5
    );
    const s = 0.5 + moteRand() * 1.4;
    moteDummy.scale.set(s, s, s);
    moteDummy.updateMatrix();
    moteMesh.setMatrixAt(i, moteDummy.matrix);
  }
  moteMesh.instanceMatrix.needsUpdate = true;
  moteMesh.frustumCulled = false;
  scene.add(moteMesh);

  // ---------------------------------------------------------------------------
  // 2. High-Res World-Space Granite Boulder Perch & Contact Shadow
  // ---------------------------------------------------------------------------
  const rockGroup = new THREE.Group();
  rockGroup.name = 'GraniteRockPerch';

  const rockMat = trackMat(
    createWorldSpaceGraniteMaterial(textures.rockColorMap, textures.rockBumpMap)
  );
  const summitGeo = trackGeo(createHighResRockGeometry());
  const summitMesh = new THREE.Mesh(summitGeo, rockMat);
  summitMesh.receiveShadow = true;
  summitMesh.castShadow = !isSoftware;
  rockGroup.add(summitMesh);

  const outcropSpecs = [
    { seed: 1.4, r: 0.84, h: 1.48, x: -0.94, y: -0.68, z: -0.44, ry: 0.4, rx: 0.12 },
    { seed: 3.1, r: 0.88, h: 1.54, x: 0.88, y: -0.72, z: -0.36, ry: -0.7, rx: -0.08 },
    { seed: 5.7, r: 0.78, h: 1.38, x: -0.58, y: -0.78, z: 0.86, ry: 1.1, rx: 0.16 },
    { seed: 7.9, r: 0.72, h: 1.28, x: 0.74, y: -0.84, z: 0.78, ry: -1.3, rx: -0.1 },
  ];
  for (const spec of outcropSpecs) {
    const outGeo = trackGeo(createOutcropFacetGeometry(spec.seed, spec.r, spec.h));
    const outMesh = new THREE.Mesh(outGeo, rockMat);
    outMesh.position.set(spec.x, spec.y, spec.z);
    outMesh.rotation.set(spec.rx, spec.ry, 0);
    outMesh.receiveShadow = true;
    outMesh.castShadow = !isSoftware;
    rockGroup.add(outMesh);
  }
  scene.add(rockGroup);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(18, 24, 34, 0.56)');
    grad.addColorStop(0.5, 'rgba(20, 26, 36, 0.24)');
    grad.addColorStop(1, 'rgba(20, 26, 36, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 128, 128);
  }
  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
  contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.44,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(0.4, 0.4));
  contactShadowGeo.rotateX(-Math.PI * 0.5);
  const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadowMesh.position.set(0, rockSurfaceHeightAt(0, 0) + 0.008, 0);
  scene.add(contactShadowMesh);

  // Dropped millet seed
  const seedGeo = trackGeo(new THREE.SphereGeometry(0.02, 12, 10));
  seedGeo.scale(1.4, 0.85, 1.0);
  const seedMat = trackMat(new THREE.MeshStandardNodeMaterial());
  seedMat.colorNode = color(0xe4b857);
  seedMat.roughnessNode = float(0.42);
  seedMat.metalnessNode = float(0.05);
  const seedMesh = new THREE.Mesh(seedGeo, seedMat);
  seedMesh.visible = false;
  seedMesh.castShadow = !isSoftware;
  scene.add(seedMesh);

  // ---------------------------------------------------------------------------
  // 3. Feathered High-Craft Laughing Dove (Core + ~1,200 Instanced Feathers)
  // ---------------------------------------------------------------------------
  const doveRoot = new THREE.Group();
  doveRoot.name = 'LaughingDove';
  doveRoot.position.set(0, rockSurfaceHeightAt(0, 0), 0);
  scene.add(doveRoot);

  // Darkened shadow feather-bed under-skin so overlap gaps remain dark & natural
  const underTorsoMat = trackMat(new THREE.MeshStandardNodeMaterial());
  underTorsoMat.colorNode = texture(textures.bodyColorMap).rgb.mul(0.72);
  underTorsoMat.roughnessNode = float(0.92);

  const underHeadMat = trackMat(new THREE.MeshStandardNodeMaterial());
  underHeadMat.colorNode = texture(textures.headColorMap).rgb.mul(0.76);
  underHeadMat.roughnessNode = float(0.9);

  const wingFlightMat = trackMat(createFlightFeatherMaterial(textures.wingColorMap, false));
  const tailFlightMat = trackMat(createFlightFeatherMaterial(textures.tailColorMap, true));

  const billMat = trackMat(new THREE.MeshPhysicalNodeMaterial());
  billMat.colorNode = color(0x221f25);
  billMat.roughnessNode = float(0.24);
  billMat.metalnessNode = float(0.08);
  billMat.clearcoatNode = float(0.55);
  billMat.clearcoatRoughnessNode = float(0.2);

  const cereMat = trackMat(new THREE.MeshStandardNodeMaterial());
  cereMat.colorNode = color(0x8e727b);
  cereMat.roughnessNode = float(0.62);

  const eyeMat = trackMat(new THREE.MeshPhysicalNodeMaterial());
  eyeMat.colorNode = color(0x070609);
  eyeMat.roughnessNode = float(0.03);
  eyeMat.metalnessNode = float(0.06);
  eyeMat.clearcoatNode = float(1.0);
  eyeMat.clearcoatRoughnessNode = float(0.03);

  const legMat = trackMat(new THREE.MeshStandardNodeMaterial());
  legMat.colorNode = color(0x9e4b5b);
  legMat.roughnessNode = float(0.55);
  legMat.metalnessNode = float(0.02);

  const clawMat = trackMat(new THREE.MeshStandardNodeMaterial());
  clawMat.colorNode = color(0x1f1a1d);
  clawMat.roughnessNode = float(0.28);

  // ---- Torso + Instanced Body & Necklace Feathers ----
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.325, 0.01);
  doveRoot.add(bodyPivot);

  const bodyTiltGroup = new THREE.Group();
  bodyTiltGroup.rotation.x = -0.6;
  bodyPivot.add(bodyTiltGroup);

  const torsoGeo = trackGeo(createSculptedTorsoGeometry());
  const torsoMesh = new THREE.Mesh(torsoGeo, underTorsoMat);
  torsoMesh.castShadow = !isSoftware;
  torsoMesh.receiveShadow = true;
  bodyTiltGroup.add(torsoMesh);

  const torsoFeathers = buildInstancedPlumageMesh(
    generateTorsoFeatherSpecs(),
    uRuffle,
    uCollarPuff,
    !isSoftware
  );
  trackGeo(torsoFeathers.geometry);
  trackMat(torsoFeathers.material);
  bodyTiltGroup.add(torsoFeathers.mesh);

  // ---- Head, Instanced Skull Feathers, Eye Sockets & Sculpted Bill ----
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.032, 0.195);
  bodyTiltGroup.add(neckPivot);

  const headMount = new THREE.Group();
  headMount.rotation.x = 0.6;
  neckPivot.add(headMount);

  const headGeo = trackGeo(createSculptedHeadGeometry());
  const headMesh = new THREE.Mesh(headGeo, underHeadMat);
  headMesh.castShadow = !isSoftware;
  headMesh.receiveShadow = true;
  headMount.add(headMesh);

  const headFeathers = buildInstancedPlumageMesh(
    generateHeadFeatherSpecs(),
    uRuffle,
    uCollarPuff,
    !isSoftware
  );
  trackGeo(headFeathers.geometry);
  trackMat(headFeathers.material);
  headMount.add(headFeathers.mesh);

  // Delicate nape feather wisps matching Laughing_Dove_3D_89d65c2f.png
  const tuftGeo = trackGeo(createFeatherBladeGeometry(0.025, 0.012, 0.003, 0.12));
  const tuftA = new THREE.Mesh(tuftGeo, underHeadMat);
  tuftA.position.set(-0.006, 0.192, -0.052);
  tuftA.rotation.set(-1.55, 0.12, 0);
  headMount.add(tuftA);

  const tuftB = new THREE.Mesh(tuftGeo, underHeadMat);
  tuftB.position.set(0.008, 0.184, -0.058);
  tuftB.rotation.set(-1.38, -0.15, 0.16);
  tuftB.scale.set(0.85, 0.85, 0.85);
  headMount.add(tuftB);

  // Sleek dusty slate-rose cere + gentle decurved upper & lower mandibles
  const cereGeo = trackGeo(new THREE.SphereGeometry(0.0145, 14, 12));
  cereGeo.scale(0.95, 0.55, 0.92);
  const cereMesh = new THREE.Mesh(cereGeo, cereMat);
  cereMesh.position.set(0, 0.138, 0.082);
  headMount.add(cereMesh);

  const upperBillGeo = trackGeo(new THREE.ConeGeometry(0.015, 0.106, 16, 5));
  upperBillGeo.rotateX(Math.PI * 0.5);
  const ubPos = upperBillGeo.attributes.position;
  for (let i = 0; i < ubPos.count; i++) {
    const vz = ubPos.getZ(i);
    if (vz > -0.01) {
      const dist = (vz + 0.01) / 0.068;
      ubPos.setY(i, ubPos.getY(i) - dist * dist * 0.014);
    }
  }
  upperBillGeo.computeVertexNormals();
  const upperBill = new THREE.Mesh(upperBillGeo, billMat);
  upperBill.position.set(0, 0.133, 0.126);
  upperBill.scale.set(0.82, 0.72, 1);
  upperBill.castShadow = !isSoftware;
  headMount.add(upperBill);

  const lowerBillGeo = trackGeo(new THREE.ConeGeometry(0.0108, 0.086, 14));
  lowerBillGeo.rotateX(Math.PI * 0.5);
  const lowerBill = new THREE.Mesh(lowerBillGeo, billMat);
  lowerBill.position.set(0, 0.124, 0.118);
  lowerBill.scale.set(0.76, 0.58, 1);
  headMount.add(lowerBill);

  // Multi-part glossy eyes + pale orbital skin ring
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.0165, 18, 16));
  const eyeRimGeo = trackGeo(new THREE.TorusGeometry(0.0185, 0.0034, 10, 22));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.0585, 0.151, 0.042);
    eye.scale.set(0.88, 1.0, 1.0);
    headMount.add(eye);

    const rim = new THREE.Mesh(eyeRimGeo, cereMat);
    rim.position.set(side * 0.0575, 0.151, 0.042);
    rim.rotation.y = side * Math.PI * 0.5;
    headMount.add(rim);
  }

  // ---- Articulated Wings (Instanced Upper Coverts + Layered Primaries/Secondaries) ----
  const createArticulatedWing = (side: 1 | -1) => {
    const wingShoulderPivot = new THREE.Group();
    wingShoulderPivot.position.set(side * 0.098, 0.02, 0.056);
    bodyTiltGroup.add(wingShoulderPivot);

    // instanced scalloped upper wing covert feathers cradling shoulder & mid-wing
    const wingCoverts = buildInstancedPlumageMesh(
      generateWingCovertSpecs(side),
      uRuffle,
      uCollarPuff,
      !isSoftware
    );
    trackGeo(wingCoverts.geometry);
    trackMat(wingCoverts.material);
    wingShoulderPivot.add(wingCoverts.mesh);

    // Greater covert + Secondary flight feather bank tucked sleekly inward toward rump
    const midWingSpecs = [
      { len: 0.28, wid: 0.068, zOff: -0.10, yOff: -0.02, yaw: 0.05, roll: 1.28 },
      { len: 0.30, wid: 0.070, zOff: -0.13, yOff: -0.03, yaw: 0.07, roll: 1.25 },
      { len: 0.32, wid: 0.072, zOff: -0.16, yOff: -0.04, yaw: 0.09, roll: 1.22 },
    ];
    for (const s of midWingSpecs) {
      const mGeo = trackGeo(createFeatherBladeGeometry(s.len, s.wid, 0.016, 0.34, 0.01));
      const mMesh = new THREE.Mesh(mGeo, wingFlightMat);
      mMesh.position.set(side * 0.022, s.yOff, s.zOff);
      mMesh.rotation.y = Math.PI - side * s.yaw;
      mMesh.rotation.z = side * s.roll;
      mMesh.castShadow = !isSoftware;
      wingShoulderPivot.add(mMesh);
    }

    // Articulated outer primary flight feather fan (tucks cleanly over tail base at rest, unfolds in flight)
    const outerWingPivot = new THREE.Group();
    outerWingPivot.position.set(side * 0.008, -0.02, -0.18);
    wingShoulderPivot.add(outerWingPivot);

    const primaryOffsets = [
      { len: 0.29, wid: 0.064, yaw: 0.08, roll: 1.28, yOff: 0.006 },
      { len: 0.32, wid: 0.062, yaw: 0.11, roll: 1.24, yOff: 0.003 },
      { len: 0.35, wid: 0.060, yaw: 0.13, roll: 1.20, yOff: 0.000 },
      { len: 0.37, wid: 0.056, yaw: 0.15, roll: 1.16, yOff: -0.004 },
    ];
    for (const p of primaryOffsets) {
      const bladeGeo = trackGeo(createFeatherBladeGeometry(p.len, p.wid, 0.012, 0.22, 0.008));
      const blade = new THREE.Mesh(bladeGeo, wingFlightMat);
      blade.position.set(0, p.yOff, 0);
      blade.rotation.y = Math.PI - side * p.yaw;
      blade.rotation.z = side * p.roll;
      blade.castShadow = !isSoftware;
      outerWingPivot.add(blade);
    }

    return { wingShoulderPivot, outerWingPivot };
  };

  const leftWing = createArticulatedWing(-1);
  const rightWing = createArticulatedWing(1);

  // ---- Articulated Graduated Tail (9 Overlapping Curved Rectrices) ----
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.016, -0.345);
  bodyTiltGroup.add(tailPivot);

  const tailFeathers: { mesh: THREE.Mesh; baseYaw: number; restYaw: number }[] = [];
  const rectrixSpecs = [
    { idx: -4, len: 0.42, wid: 0.062, y: -0.014, restYaw: -0.045, fanYaw: -0.56 },
    { idx: -3, len: 0.46, wid: 0.066, y: -0.010, restYaw: -0.034, fanYaw: -0.42 },
    { idx: -2, len: 0.50, wid: 0.070, y: -0.006, restYaw: -0.022, fanYaw: -0.28 },
    { idx: -1, len: 0.53, wid: 0.074, y: -0.002, restYaw: -0.011, fanYaw: -0.14 },
    { idx: 0, len: 0.55, wid: 0.078, y: 0.002, restYaw: 0.0, fanYaw: 0.0 },
    { idx: 1, len: 0.53, wid: 0.074, y: -0.002, restYaw: 0.011, fanYaw: 0.14 },
    { idx: 2, len: 0.50, wid: 0.070, y: -0.006, restYaw: 0.022, fanYaw: 0.28 },
    { idx: 3, len: 0.46, wid: 0.066, y: -0.010, restYaw: 0.034, fanYaw: 0.42 },
    { idx: 4, len: 0.42, wid: 0.062, y: -0.014, restYaw: 0.045, fanYaw: 0.56 },
  ];
  for (const spec of rectrixSpecs) {
    const fGeo = trackGeo(createFeatherBladeGeometry(spec.len, spec.wid, 0.006, 0.34));
    const uvAttr = fGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      const origU = uvAttr.getX(i);
      const isOuter = Math.abs(spec.idx) >= 3;
      const mappedU = isOuter
        ? spec.idx < 0
          ? origU * 0.22
          : 0.78 + origU * 0.22
        : 0.28 + origU * 0.44;
      uvAttr.setX(i, mappedU);
    }

    const fMesh = new THREE.Mesh(fGeo, tailFlightMat);
    fMesh.position.set(0, spec.y, 0);
    fMesh.rotation.y = Math.PI + spec.restYaw;
    fMesh.castShadow = !isSoftware;
    fMesh.receiveShadow = true;
    tailPivot.add(fMesh);
    tailFeathers.push({ mesh: fMesh, baseYaw: spec.fanYaw, restYaw: spec.restYaw });
  }

  // ---- Articulated Rose-Plum Legs & Curved Gripping Toes ----
  const createArticulatedLeg = (side: 1 | -1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.068, 0.20, -0.03);
    doveRoot.add(legPivot);

    // Subtle feathered tibial cushion nested cleanly under belly plumage
    const thighGeo = trackGeo(new THREE.SphereGeometry(0.03, 14, 12));
    thighGeo.scale(0.8, 1.15, 0.9);
    const thigh = new THREE.Mesh(thighGeo, cereMat);
    thigh.position.set(0, -0.012, 0.006);
    legPivot.add(thigh);

    // Slender rose-plum tarsometatarsus
    const tarsusGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.009, 0.155, 10));
    const tarsus = new THREE.Mesh(tarsusGeo, legMat);
    tarsus.position.set(0, -0.115, 0.012);
    tarsus.rotation.x = 0.14;
    tarsus.castShadow = !isSoftware;
    legPivot.add(tarsus);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.192, 0.024);
    legPivot.add(footGroup);

    const toeSpecs = [
      { yaw: -0.44, len: 0.064 },
      { yaw: 0.0, len: 0.078 },
      { yaw: 0.44, len: 0.064 },
      { yaw: Math.PI, len: 0.044 },
    ];
    for (const toeSpec of toeSpecs) {
      const toeHolder = new THREE.Group();
      toeHolder.rotation.y = toeSpec.yaw;

      // Two-segment curved gripping phalanx arching gently over rock surface
      const seg1Geo = trackGeo(new THREE.CylinderGeometry(0.0056, 0.005, toeSpec.len * 0.55, 8));
      seg1Geo.rotateX(Math.PI * 0.5);
      const seg1 = new THREE.Mesh(seg1Geo, legMat);
      seg1.position.set(0, 0.004, toeSpec.len * 0.26);
      seg1.rotation.x = 0.08;
      toeHolder.add(seg1);

      const seg2Geo = trackGeo(new THREE.CylinderGeometry(0.0048, 0.004, toeSpec.len * 0.5, 8));
      seg2Geo.rotateX(Math.PI * 0.5);
      const seg2 = new THREE.Mesh(seg2Geo, legMat);
      seg2.position.set(0, 0.001, toeSpec.len * 0.74);
      seg2.rotation.x = -0.12;
      toeHolder.add(seg2);

      const clawGeo = trackGeo(new THREE.ConeGeometry(0.004, 0.018, 7));
      clawGeo.rotateX(Math.PI * 0.62);
      const claw = new THREE.Mesh(clawGeo, clawMat);
      claw.position.set(0, -0.003, toeSpec.len + 0.006);
      toeHolder.add(claw);

      footGroup.add(toeHolder);
    }

    return legPivot;
  };

  const leftLegPivot = createArticulatedLeg(-1);
  const rightLegPivot = createArticulatedLeg(1);

  // ---------------------------------------------------------------------------
  // 4. Pose Applicator (Zero Heap Allocations per Frame)
  // ---------------------------------------------------------------------------
  const applyPose = (pose: DovePose, seedTarget: { x: number; z: number } | null) => {
    doveRoot.position.set(pose.position.x, pose.position.y, pose.position.z);
    doveRoot.rotation.set(pose.bodyPitch, pose.bodyYaw, pose.bodyRoll);

    // Drive GPU vertex shaders for feather bristling & necklace puff
    uRuffle.value = pose.ruffleJitter;
    uCollarPuff.value = pose.collarPuff;

    const puff = pose.collarPuff;
    const jitter = pose.ruffleJitter;
    torsoMesh.scale.set(
      1 + jitter * 0.04 + puff * 0.04,
      1 + jitter * 0.04 + puff * 0.08,
      1 + jitter * 0.02 + puff * 0.05
    );

    neckPivot.position.set(0, 0.032 + pose.headOffsetY, 0.195 + pose.headOffsetZ);
    neckPivot.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll);

    const spread = pose.wingSpread;
    const flap = pose.wingFlap;
    const applyWing = (wing: ReturnType<typeof createArticulatedWing>, side: 1 | -1) => {
      wing.wingShoulderPivot.rotation.set(
        pose.wingFoldPitch * (1 - spread) * 0.45 - flap * 0.14,
        side * spread * 1.18,
        side * flap * 1.06 - side * spread * 0.22
      );
      wing.outerWingPivot.rotation.set(
        flap * 0.18 * spread,
        side * spread * 0.42,
        side * flap * 0.45 * spread
      );
    };
    applyWing(leftWing, -1);
    applyWing(rightWing, 1);

    tailPivot.rotation.x = pose.tailPitch;
    const fanT = Math.min(1, pose.tailSpread);
    for (const f of tailFeathers) {
      f.mesh.rotation.y = Math.PI + f.restYaw + (f.baseYaw - f.restYaw) * fanT;
    }

    const tuckShift = pose.legTuck * 0.055;
    leftLegPivot.position.y = 0.20 + tuckShift;
    rightLegPivot.position.y = 0.20 + tuckShift;
    leftLegPivot.rotation.x = pose.leftLegSwing;
    rightLegPivot.rotation.x = pose.rightLegSwing;

    const groundY = rockSurfaceHeightAt(pose.position.x, pose.position.z);
    const altitude = Math.max(0, pose.position.y - groundY);
    contactShadowMesh.position.set(pose.position.x, groundY + 0.008, pose.position.z);
    contactShadowMat.opacity = Math.max(0, 0.44 * (1 - altitude / 1.4));
    const shadowScale = 1 + altitude * 0.35;
    contactShadowMesh.scale.set(shadowScale, shadowScale, 1);

    if (seedTarget) {
      seedMesh.visible = true;
      seedMesh.position.set(
        seedTarget.x,
        rockSurfaceHeightAt(seedTarget.x, seedTarget.z) + 0.015,
        seedTarget.z
      );
    } else {
      seedMesh.visible = false;
    }
  };

  return {
    doveRoot,
    applyPose,
    dispose: () => {
      textures.dispose();
      contactShadowTex.dispose();
      moteTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
