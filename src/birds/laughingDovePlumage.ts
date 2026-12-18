import * as THREE from 'three/webgpu';
import {
  Discard,
  Fn,
  If,
  abs,
  cameraPosition,
  clamp,
  color,
  cos,
  float,
  floor,
  fract,
  instancedBufferAttribute,
  length,
  max,
  mix,
  normalLocal,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';

export type FeatherZoneType = 0 | 1 | 2 | 3;
// 0 = plush breast/belly, 1 = cinnamon/slate mantle & wing coverts,
// 2 = bifurcated copper-black necklace collar, 3 = crown & cheek micro-plumage

export interface FeatherInstanceSpec {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  tangent: THREE.Vector3; // Points from feather root toward feather tip
  length: number;
  width: number;
  baseColor: THREE.Color;
  tipColor: THREE.Color;
  zone: FeatherZoneType;
  seed: number;
  coverOcc: number;
  bristleWeight: number;
}

export function createPlumageUniforms() {
  return {
    uRuffle: uniform(0.0),
    uCollarPuff: uniform(0.0),
  };
}

/**
 * Curved cupped feather vane geometry anchored at root (0,0,0), extending to +1 along +Z.
 * UV.x spans [-1, +1] laterally across the vane; UV.y spans [0, 1] root -> tip.
 */
export function createFeatherVaneGeometry(): THREE.BufferGeometry {
  const segU = 2;
  const segV = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 root -> 1 tip
    // Subtle convex camber that hugs the body contour sleekly without jutting out
    const z = v;
    const archY = Math.sin(v * Math.PI) * 0.03 - Math.pow(v, 1.9) * 0.012;

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1; // -1..+1
      const x = uNorm * 0.5;
      // Gentle cupped cross-section so feathers shingle cleanly and catch soft rim sheen
      const cupY = (1 - uNorm * uNorm) * 0.024;
      positions.push(x, archY + cupY, z);
      uvs.push(uNorm, v);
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

const createFloatUniform = (v: number) => uniform(v);
type FloatUniform = ReturnType<typeof createFloatUniform>;

/**
 * Builds an InstancedMesh populated with oriented, individually tinted & metadata-tagged
 * overlapping 3D feather cards using GPU TSL barb-cutout shading.
 */
export function buildInstancedPlumageMesh(
  specs: FeatherInstanceSpec[],
  uRuffle: FloatUniform,
  uCollarPuff: FloatUniform,
  castShadow: boolean
): {
  mesh: THREE.InstancedMesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardNodeMaterial;
} {
  const baseGeo = createFeatherVaneGeometry();
  const count = specs.length;

  const baseColorArr = new Float32Array(count * 3);
  const tipColorArr = new Float32Array(count * 3);
  const metaArr = new Float32Array(count * 4);

  const dummy = new THREE.Object3D();
  const basisMat = new THREE.Matrix4();
  const zAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const xAxis = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const s = specs[i];

    baseColorArr[i * 3] = s.baseColor.r;
    baseColorArr[i * 3 + 1] = s.baseColor.g;
    baseColorArr[i * 3 + 2] = s.baseColor.b;

    tipColorArr[i * 3] = s.tipColor.r;
    tipColorArr[i * 3 + 1] = s.tipColor.g;
    tipColorArr[i * 3 + 2] = s.tipColor.b;

    metaArr[i * 4] = s.seed;
    metaArr[i * 4 + 1] = s.zone;
    metaArr[i * 4 + 2] = s.coverOcc;
    metaArr[i * 4 + 3] = s.bristleWeight;
  }

  const baseAttr = new THREE.InstancedBufferAttribute(baseColorArr, 3);
  const tipAttr = new THREE.InstancedBufferAttribute(tipColorArr, 3);
  const metaAttr = new THREE.InstancedBufferAttribute(metaArr, 4);

  baseGeo.setAttribute('aBaseCol', baseAttr);
  baseGeo.setAttribute('aTipCol', tipAttr);
  baseGeo.setAttribute('aMeta', metaAttr);

  const mat = new THREE.MeshStandardNodeMaterial({
    side: THREE.DoubleSide,
  });

  const aBaseNode = instancedBufferAttribute<'vec3'>(baseAttr, 'vec3');
  const aTipNode = instancedBufferAttribute<'vec3'>(tipAttr, 'vec3');
  const aMetaNode = instancedBufferAttribute<'vec4'>(metaAttr, 'vec4');

  // Subtle GPU feather bristling along each feather's surface normal (in bird object meters)
  mat.positionNode = Fn(() => {
    const pos = positionLocal.toVar();
    const nrm = normalLocal.normalize();
    const v = uv().y;
    const seed = aMetaNode.x;
    const zone = aMetaNode.y;
    const bristle = aMetaNode.w;

    // Gentle living air shimmer (~1.5mm) on outer feather tips
    const breeze = sin(time.mul(3.2).add(seed.mul(31.4)))
      .mul(0.0016)
      .mul(v.pow(1.6))
      .mul(bristle);

    // Ruffle fluffing gently lifts feathers outward (~1.2-1.8cm soft fluff, never spiky)
    const rufflePhase = sin(time.mul(32.0).add(seed.mul(27.0))).mul(0.5).add(0.5);
    const ruffleLift = uRuffle.mul(0.009).add(uRuffle.mul(rufflePhase).mul(0.007)).mul(v).mul(bristle);

    // Cooing collar puff swells foreneck & upper breast feathers softly (~1.2cm)
    const isCollar = smoothstep(1.5, 1.9, zone).mul(float(1.0).sub(smoothstep(2.1, 2.5, zone)));
    const puffLift = uCollarPuff.mul(0.012).mul(isCollar).mul(v);

    return pos.add(nrm.mul(breeze.add(ruffleLift).add(puffLift)));
  })();

  // Silky rounded/droplet feather silhouette + fine barb strands + root-to-tip shading
  mat.colorNode = Fn(() => {
    const uvCoord = uv();
    const u = uvCoord.x; // -1..+1
    const v = uvCoord.y; // 0..1
    const au = abs(u);

    const seed = aMetaNode.x;
    const zone = aMetaNode.y;
    const coverOcc = aMetaNode.z;

    const isPlush = float(1.0).sub(smoothstep(0.2, 0.8, zone));
    const isNecklace = smoothstep(1.5, 1.9, zone).mul(float(1.0).sub(smoothstep(2.1, 2.5, zone)));
    const isCrown = smoothstep(2.5, 2.9, zone);

    // Smooth teardrop-to-rounded-petal outline (prevents harsh rectangular or jagged corners)
    const rise = smoothstep(0.0, 0.30, v);
    const bodyTaper = pow(max(float(0.001), float(1.0).sub(pow(clamp(v.sub(0.28).div(0.72), 0.0, 1.0), 1.65))), 0.62);
    const crownTaper = pow(max(float(0.001), float(1.0).sub(pow(v, 1.35))), 0.56);
    const baseOutline = mix(rise.mul(bodyTaper), rise.mul(crownTaper), isCrown).mul(0.94);

    // Subtle bifurcated central notch for Laughing Dove foreneck necklace feathers
    const collarNotch = isNecklace
      .mul(smoothstep(0.78, 0.98, v))
      .mul(float(1.0).sub(smoothstep(0.0, 0.30, au)))
      .mul(0.14);

    // Fine high-frequency radiating silky barb strands (no chunky sawtooth cutouts)
    const barbCount = mix(float(28.0), float(22.0), isCrown);
    const fanX = u.div(v.add(0.48)).mul(1.18);
    const jitterAngle = fract(seed.mul(19.7)).sub(0.5).mul(0.08).mul(v);
    const barbArg = fanX.add(jitterAngle).mul(barbCount).mul(6.28318);
    const barbId = floor(barbArg.div(6.28318).add(0.5));
    const barbRand = fract(sin(barbId.mul(12.9898).add(seed.mul(78.233))).mul(43758.5453));

    // Delicate micro-serration along outer fringe only
    const barbNotchDepth = mix(float(0.032), float(0.018), isCrown.max(isNecklace));
    const barbSerra = sin(barbArg).mul(0.5).add(0.5).mul(barbNotchDepth).mul(smoothstep(0.32, 0.92, v));
    const maxWidth = baseOutline.sub(barbSerra).sub(collarNotch);

    // Discard fragments outside smooth feathered silhouette
    const outOfEdge = au.sub(maxWidth);
    const tipEdge = v.sub(float(0.98).sub(collarNotch.mul(0.65)));
    If(outOfEdge.greaterThan(0.0).or(tipEdge.greaterThan(0.0)), () => {
      Discard();
    });

    // Silky barb ridge modulation
    const barbRidge = cos(barbArg).mul(0.5).add(0.5);
    const strandShading = mix(
      smoothstep(0.08, 0.78, barbRidge),
      smoothstep(0.22, 0.80, barbRidge),
      isPlush
    );
    const microTint = float(0.93).add(barbRand.mul(0.14));

    // Fine central rachis quill line slightly lighter near root
    const rachis = float(1.0).sub(smoothstep(0.0, mix(0.052, 0.038, isCrown), au)).mul(float(1.0).sub(smoothstep(0.5, 0.88, v)));

    // Soft overlapping shingle occlusion near feather root so layers blend organically
    const rootOverlap = smoothstep(coverOcc.sub(0.22), coverOcc.add(0.28), v.add(float(1.0).sub(au).mul(0.06)));
    const occ = mix(float(0.62), float(1.0), rootOverlap);

    // Base pigment to tip pigment blend
    const pigmentT = smoothstep(0.18, 0.86, v);
    const basePigment = mix(aBaseNode, aTipNode, pigmentT);

    // Warm subtle pale scalloped rim on cinnamon/slate mantle coverts (zone 1)
    const isMantle = smoothstep(0.6, 0.9, zone).mul(float(1.0).sub(smoothstep(1.2, 1.6, zone)));
    const tipDist = length(vec2(au, v.sub(0.52).mul(1.8)));
    const scallopRim = smoothstep(0.76, 0.96, tipDist).mul(isMantle).mul(0.14);

    // Bifurcated necklace collar (zone 2): rich velvety plum-black base + burnished copper twin-tip
    const necklaceSplit = smoothstep(0.46, 0.72, v);
    const finalPigment = mix(
      basePigment.add(vec3(scallopRim, scallopRim.mul(0.85), scallopRim.mul(0.72))),
      mix(aBaseNode, aTipNode, necklaceSplit),
      isNecklace
    );

    // Gentle inter-barb shading + rachis highlight + overlap AO
    const interBarbShadow = mix(float(0.82), float(1.03), strandShading);
    const shaded = finalPigment
      .mul(interBarbShadow)
      .mul(microTint)
      .mul(occ)
      .add(vec3(0.025, 0.02, 0.02).mul(rachis));

    // Soft sunlit velvet rim sheen along outer feather contour
    const viewDir = cameraPosition.sub(positionWorld).normalize();
    const fres = pow(float(1.0).sub(abs(normalWorld.dot(viewDir))), 2.8).mul(0.16);
    const edgeGlow = smoothstep(0.5, 0.95, v).mul(fres);

    return clamp(shaded.add(vec3(edgeGlow, edgeGlow.mul(0.92), edgeGlow.mul(0.88))), 0.0, 1.0);
  })();

  mat.roughnessNode = Fn(() => {
    const v = uv().y;
    const zone = aMetaNode.y;
    const isNecklace = smoothstep(1.5, 1.9, zone).mul(float(1.0).sub(smoothstep(2.1, 2.5, zone)));
    // Copper necklace scales catch crisp satin highlights; downy body feathers stay softly matte
    return mix(float(0.86), float(0.44), isNecklace).sub(v.mul(0.05));
  })();

  mat.metalnessNode = Fn(() => {
    const v = uv().y;
    const zone = aMetaNode.y;
    const isNecklace = smoothstep(1.5, 1.9, zone).mul(float(1.0).sub(smoothstep(2.1, 2.5, zone)));
    return isNecklace.mul(smoothstep(0.48, 0.9, v)).mul(0.24);
  })();

  const mesh = new THREE.InstancedMesh(baseGeo, mat, count);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  // Populate instance transforms now
  for (let i = 0; i < count; i++) {
    const s = specs[i];
    zAxis.copy(s.tangent).normalize();
    yAxis.copy(s.normal).normalize();
    xAxis.crossVectors(yAxis, zAxis).normalize();
    if (xAxis.lengthSq() < 0.001) {
      xAxis.set(1, 0, 0);
    }
    yAxis.crossVectors(zAxis, xAxis).normalize();

    basisMat.makeBasis(xAxis, yAxis, zAxis);
    dummy.position.copy(s.position);
    dummy.quaternion.setFromRotationMatrix(basisMat);
    dummy.scale.set(s.width, s.width * 0.42, s.length);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return { mesh, geometry: baseGeo, material: mat };
}

/**
 * Dedicated shader material for long asymmetric flight & tail feathers
 * (clean central quill shaft, crisp fine diagonal barb lines, soft pale edge fringes).
 */
export function createFlightFeatherMaterial(
  colorMap: THREE.Texture,
  isTail = false
): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    side: THREE.DoubleSide,
  });

  // Note: flight feather geometry uses uv.x in [0..1], uv.y in [1..0] (1=base, 0=tip)
  mat.colorNode = Fn(() => {
    const uvCoord = uv();
    const u = uvCoord.x; // 0..1 across vane width
    const v = float(1.0).sub(uvCoord.y); // 0=base -> 1=tip
    const centeredU = u.sub(0.5).mul(2.0); // -1..+1
    const au = abs(centeredU);

    // Fine diagonal primary/tail feather barbs angled outward at ~42 degrees
    const barbCoord = v.mul(68.0).add(au.mul(18.0));
    const barbWave = cos(barbCoord.mul(6.28318)).mul(0.5).add(0.5);
    const barbId = floor(barbCoord);
    const barbVar = fract(sin(barbId.mul(17.13)).mul(43758.5453));

    // Crisp central white-grey quill shaft fading toward tip
    const shaftMask = float(1.0).sub(smoothstep(0.0, 0.048, au)).mul(float(1.0).sub(smoothstep(0.65, 0.98, v)));
    const shaftColor = isTail ? color(0x887f8c) : color(0xb49e9c);

    // Sample authentic plumage gradient + overlay diagonal barb shading & quill shaft
    const texSample = texture(colorMap).rgb;
    const baseHue = mix(texSample, shaftColor, shaftMask.mul(0.45));
    const shadowed = baseHue.mul(float(0.84).add(barbWave.mul(0.16)).add(barbVar.mul(0.06)));

    const viewDir = cameraPosition.sub(positionWorld).normalize();
    const fres = pow(float(1.0).sub(abs(normalWorld.dot(viewDir))), 2.8).mul(0.16);
    return clamp(shadowed.add(vec3(fres, fres.mul(0.95), fres.mul(0.92))), 0.0, 1.0);
  })();

  mat.roughnessNode = float(0.66);
  mat.metalnessNode = float(0.03);
  mat.sheen = 0.35;
  mat.sheenRoughness = 0.62;
  mat.sheenColor = new THREE.Color(0xdcc2c8);
  return mat;
}
