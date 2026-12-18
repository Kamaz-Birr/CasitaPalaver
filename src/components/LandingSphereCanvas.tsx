import { useEffect, useRef } from 'react';
import * as THREE from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  clamp,
  color,
  cos,
  dot,
  exp,
  float,
  instancedBufferAttribute,
  length,
  max,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import {
  INNER_RADIUS,
  SPHERE_RADIUS,
  computeBurstSiteIntensities,
  createDualPoleWaveSimulation,
  generateBurstCoronaParticles,
  generateBurstSites,
  generateDualPoleFilaments,
  generateOuterCoronaParticles,
  stepDualPoleWaveSimulation,
} from '../map/landingSphereMath';
import { computeSphereDiveZ, dampValue } from '../map/cameraMath';

interface LandingSphereCanvasProps {
  hoveredLinkId: string | null;
  divingToNissis?: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function LandingSphereCanvas({
  hoveredLinkId,
  divingToNissis = false,
}: LandingSphereCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverEnergyRef = useRef<number>(0);
  const diveStartMsRef = useRef<number | null>(null);

  useEffect(() => {
    hoverEnergyRef.current = hoveredLinkId ? 1.0 : 0.0;
  }, [hoveredLinkId]);

  useEffect(() => {
    if (divingToNissis) {
      if (diveStartMsRef.current === null) {
        diveStartMsRef.current = performance.now();
      }
    } else {
      diveStartMsRef.current = null;
    }
  }, [divingToNissis]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let renderer: THREE.WebGPURenderer | null = null;

    const disposables: Array<{ dispose: () => void }> = [];
    const isSoftware = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 60);
    camera.position.set(0, 0.05, 8.45);
    camera.lookAt(0, 0, 0);

    const sphereGroup = new THREE.Group();
    sphereGroup.position.set(0, 0.08, 0);
    const baseTiltX = 0.28;
    const baseTiltZ = -0.14;
    sphereGroup.rotation.set(baseTiltX, 0.25, baseTiltZ);
    scene.add(sphereGroup);

    const hoverPulseUniform = uniform(0.0);

    // 1. Uniform Dual-Pole Inner Rainbow Cascades:
    //    - Top -> Bottom poles (vertical longitudes)
    //    - Left -> Right poles (horizontal across longitudes)
    const verticalCount = isSoftware ? 60 : 74;
    const horizontalCount = isSoftware ? 56 : 68;
    const stepsPerStrand = isSoftware ? 44 : 52;

    const dualGeo = generateDualPoleFilaments(
      verticalCount,
      horizontalCount,
      stepsPerStrand,
      INNER_RADIUS
    );
    const sim = createDualPoleWaveSimulation(dualGeo, SPHERE_RADIUS, 0.22);

    // Warm up cleanly into intersecting wave phase
    for (let w = 0; w < 10; w++) {
      stepDualPoleWaveSimulation(sim, 0.08);
    }

    const totalStrands = dualGeo.strandAnchors.length;
    const ptsPerStrand = dualGeo.stepsPerStrand + 1;
    const totalPts = totalStrands * ptsPerStrand;
    const vertsPerStrandLine = dualGeo.stepsPerStrand * 2;
    const totalLineVerts = totalStrands * vertsPerStrandLine;

    // Pack static point attributes (t, strandSeed, colorSeed) & live strand state (headT, aliveOpacity, headAlive)
    const ptParamArray = new Float32Array(totalPts * 3);
    const ptStateArray = new Float32Array(totalPts * 3);
    for (let i = 0; i < totalPts; i++) {
      ptParamArray[i * 3] = dualGeo.pointMeta[i * 4]; // t [0..1]
      ptParamArray[i * 3 + 1] = dualGeo.pointMeta[i * 4 + 1] / Math.max(1, totalStrands);
      ptParamArray[i * 3 + 2] = dualGeo.pointMeta[i * 4 + 3]; // colorSeed
    }

    const lineParamArray = new Float32Array(totalLineVerts * 3);
    const lineStateArray = new Float32Array(totalLineVerts * 3);
    for (let i = 0; i < totalLineVerts; i++) {
      lineParamArray[i * 3] = dualGeo.lineMeta[i * 4];
      lineParamArray[i * 3 + 1] = dualGeo.lineMeta[i * 4 + 1] / Math.max(1, totalStrands);
      lineParamArray[i * 3 + 2] = dualGeo.lineMeta[i * 4 + 3];
    }

    // 1A. Continuous Glowing Inner Rainbow Meridian/Latitude Lines
    const strandGeo = new THREE.BufferGeometry();
    strandGeo.setAttribute('position', new THREE.BufferAttribute(dualGeo.linePositions, 3));
    const lineParamAttr = new THREE.BufferAttribute(lineParamArray, 3);
    const lineStateAttr = new THREE.BufferAttribute(lineStateArray, 3);
    strandGeo.setAttribute('strandParam', lineParamAttr);
    strandGeo.setAttribute('strandState', lineStateAttr);

    const strandMat = new THREE.LineBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const computeStrandVisibility = (
      t: ReturnType<typeof uv>['x'],
      headT: ReturnType<typeof uv>['x'],
      aliveOpacity: ReturnType<typeof uv>['x'],
      headAlive: ReturnType<typeof uv>['x']
    ) => {
      const tailStart = headT.sub(0.38);
      const beforeHead = float(1.0).sub(smoothstep(headT.sub(0.006), headT.add(0.025), t));
      const afterTail = smoothstep(tailStart.sub(0.08), tailStart.add(0.04), t);
      const revealMask = beforeHead.mul(afterTail).mul(aliveOpacity);
      const tipBand = float(1.0)
        .sub(smoothstep(0.0, 0.085, abs(t.sub(headT))))
        .mul(beforeHead)
        .mul(headAlive);
      const travelGain = float(0.28).add(pow(clamp(t, 0.0, 1.0), float(0.85)).mul(1.85));
      return { revealMask, tipBand, travelGain };
    };

    const lParamNode = attribute('strandParam', 'vec3');
    const lStateNode = attribute('strandState', 'vec3');
    strandMat.colorNode = Fn(() => {
      const t = lParamNode.x;
      const colorSeed = lParamNode.z;
      const { tipBand, travelGain } = computeStrandVisibility(
        t,
        lStateNode.x,
        lStateNode.y,
        lStateNode.z
      );
      const angle = colorSeed.mul(6.28318).add(t.mul(3.4)).add(time.mul(0.85));
      const rCol = clamp(float(0.46).add(cos(angle).mul(0.5)), 0.04, 0.96);
      const gCol = clamp(float(0.4).add(cos(angle.add(2.094)).mul(0.48)), 0.04, 0.94);
      const bCol = clamp(float(0.5).add(cos(angle.add(4.188)).mul(0.5)), 0.04, 0.98);
      return mix(vec3(rCol, gCol, bCol), color(0xfff1cc), clamp(tipBand.mul(travelGain).mul(0.32), 0.0, 0.65));
    })();
    strandMat.opacityNode = Fn(() => {
      const t = lParamNode.x;
      const { revealMask, tipBand, travelGain } = computeStrandVisibility(
        t,
        lStateNode.x,
        lStateNode.y,
        lStateNode.z
      );
      return clamp(revealMask.mul(float(0.36).add(tipBand.mul(travelGain).mul(0.28))), 0.0, 0.72);
    })();
    const innerStrands = new THREE.LineSegments(strandGeo, strandMat);
    innerStrands.frustumCulled = false;
    sphereGroup.add(innerStrands);
    disposables.push(strandGeo, strandMat);

    // 1B. Uniform Glowing Inner Rainbow Particles (smaller fine scale + bokeh glow + strong leading head)
    const ptPosAttr = new THREE.InstancedBufferAttribute(dualGeo.pointPositions, 3);
    const ptParamAttr = new THREE.InstancedBufferAttribute(ptParamArray, 3);
    const ptStateAttr = new THREE.InstancedBufferAttribute(ptStateArray, 3);

    const ptPosNode = instancedBufferAttribute<'vec3'>(ptPosAttr, 'vec3');
    const ptParamNode = instancedBufferAttribute<'vec3'>(ptParamAttr, 'vec3');
    const ptStateNode = instancedBufferAttribute<'vec3'>(ptStateAttr, 'vec3');

    const innerPtMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    innerPtMat.positionNode = ptPosNode;
    innerPtMat.sizeNode = Fn(() => {
      const t = ptParamNode.x;
      const seed = ptParamNode.y;
      const { revealMask, tipBand, travelGain } = computeStrandVisibility(
        t,
        ptStateNode.x,
        ptStateNode.y,
        ptStateNode.z
      );
      const streamPulse = sin(t.mul(22.0).sub(time.mul(4.4)).add(seed.mul(14.0))).mul(0.5).add(0.5);
      // Finer particle scale matching previous small-particle reduction while preserving strong leading pulse
      const baseSz = float(1.75).add(streamPulse.mul(1.15));
      const leadBoost = tipBand.mul(travelGain).mul(5.8);
      return baseSz.add(leadBoost).mul(revealMask);
    })();
    innerPtMat.colorNode = Fn(() => {
      const t = ptParamNode.x;
      const colorSeed = ptParamNode.z;
      const { tipBand, travelGain } = computeStrandVisibility(
        t,
        ptStateNode.x,
        ptStateNode.y,
        ptStateNode.z
      );
      const angle = colorSeed.mul(6.28318).add(t.mul(3.4)).add(time.mul(0.85));
      const hueR = clamp(float(0.46).add(cos(angle).mul(0.52)), 0.03, 0.98);
      const hueG = clamp(float(0.39).add(cos(angle.add(2.094)).mul(0.49)), 0.03, 0.94);
      const hueB = clamp(float(0.49).add(cos(angle.add(4.188)).mul(0.52)), 0.03, 0.98);
      const jewelCol = vec3(hueR, hueG, hueB);

      const d = length(uv().sub(0.5));
      const coreMask = pow(max(float(0.0), float(1.0).sub(d.mul(2.1))), float(2.2));
      const warmGlow = mix(jewelCol, color(0xffffff), clamp(coreMask.mul(0.52), 0.0, 0.68));
      return mix(warmGlow, color(0xffe9a3), clamp(tipBand.mul(travelGain).mul(coreMask).mul(0.65), 0.0, 0.95));
    })();
    innerPtMat.opacityNode = Fn(() => {
      const t = ptParamNode.x;
      const seed = ptParamNode.y;
      const { revealMask, tipBand, travelGain } = computeStrandVisibility(
        t,
        ptStateNode.x,
        ptStateNode.y,
        ptStateNode.z
      );
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.22, 0.5, d));
      const radialGlow = exp(d.mul(d).mul(-5.6)).mul(0.9);
      const streamPulse = sin(t.mul(22.0).sub(time.mul(4.4)).add(seed.mul(14.0))).mul(0.5).add(0.5);

      const trailAlpha = float(0.48).add(streamPulse.mul(0.32));
      const leadAlpha = tipBand.mul(travelGain).mul(1.1);
      return clamp(radialGlow.mul(aaEdge).mul(revealMask).mul(trailAlpha.add(leadAlpha)), 0.0, 0.96);
    })();

    const innerParticles = new THREE.Sprite(innerPtMat);
    innerParticles.count = totalPts;
    innerParticles.frustumCulled = false;
    sphereGroup.add(innerParticles);
    disposables.push(innerPtMat);

    // 1C. Bright Blue Bursts on the Nearest Outer Surface to Each Leading-Particle Collision
    const BLUE_SLOTS = sim.outerBlueBursts.length;
    const SPARKS_PER_BLUE_BURST = sim.outerBlueBursts[0]?.sparks.length ?? 48;
    const TOTAL_BLUE_SPARKS = BLUE_SLOTS * SPARKS_PER_BLUE_BURST;

    const bluePosArray = new Float32Array(TOTAL_BLUE_SPARKS * 3);
    const blueColArray = new Float32Array(TOTAL_BLUE_SPARKS * 3);
    const blueMetaArray = new Float32Array(TOTAL_BLUE_SPARKS * 3); // size, alpha, glow

    const bluePosAttr = new THREE.InstancedBufferAttribute(bluePosArray, 3);
    const blueColAttr = new THREE.InstancedBufferAttribute(blueColArray, 3);
    const blueMetaAttr = new THREE.InstancedBufferAttribute(blueMetaArray, 3);

    const bluePosNode = instancedBufferAttribute<'vec3'>(bluePosAttr, 'vec3');
    const blueColNode = instancedBufferAttribute<'vec3'>(blueColAttr, 'vec3');
    const blueMetaNode = instancedBufferAttribute<'vec3'>(blueMetaAttr, 'vec3');

    const blueBurstMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    blueBurstMat.positionNode = bluePosNode;
    blueBurstMat.sizeNode = blueMetaNode.x.mul(1.12);
    blueBurstMat.colorNode = Fn(() => {
      const baseBlue = blueColNode;
      const d = length(uv().sub(0.5));
      const coreFactor = pow(max(float(0.0), float(1.0).sub(d.mul(2.0))), float(1.9));
      const innerIce = mix(color(0x38bdf8), color(0xbae6fd), clamp(coreFactor.mul(0.55), 0.0, 0.6));
      return mix(baseBlue, innerIce, clamp(coreFactor.mul(0.86), 0.0, 0.94));
    })();
    blueBurstMat.opacityNode = Fn(() => {
      const alpha = blueMetaNode.y;
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.18, 0.5, d));
      const radialGlow = exp(d.mul(d).mul(-3.7)).mul(0.98);
      return clamp(radialGlow.mul(aaEdge).mul(alpha), 0.0, 0.98);
    })();

    const blueBurstSprites = new THREE.Sprite(blueBurstMat);
    blueBurstSprites.count = TOTAL_BLUE_SPARKS;
    blueBurstSprites.frustumCulled = false;
    sphereGroup.add(blueBurstSprites);
    disposables.push(blueBurstMat);

    // 1D. Soft Blue Outer Halo Glow at Each Collision Burst Point
    const blueHaloMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    blueHaloMat.positionNode = bluePosNode;
    blueHaloMat.sizeNode = blueMetaNode.x.mul(4.5);
    blueHaloMat.colorNode = color(0x0ea5e9);
    blueHaloMat.opacityNode = Fn(() => {
      const alpha = blueMetaNode.y;
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.32, 0.5, d));
      const softGlow = exp(d.mul(d).mul(-7.4));
      return clamp(softGlow.mul(aaEdge).mul(alpha).mul(0.22), 0.0, 0.48);
    })();
    const blueBurstHaloSprites = new THREE.Sprite(blueHaloMat);
    blueBurstHaloSprites.count = TOTAL_BLUE_SPARKS;
    blueBurstHaloSprites.frustumCulled = false;
    sphereGroup.add(blueBurstHaloSprites);
    disposables.push(blueHaloMat);

    // Sync wave state attributes & bright blue outer bursts
    const tangentA = new THREE.Vector3();
    const tangentB = new THREE.Vector3();
    const normalVec = new THREE.Vector3();
    const upAxis = new THREE.Vector3(0, 1, 0);
    const altAxis = new THREE.Vector3(1, 0, 0);

    const syncWaveAndBurstAttributes = () => {
      for (let s = 0; s < totalStrands; s++) {
        const st = sim.strands[s];
        const ptBase = s * ptsPerStrand;
        for (let k = 0; k < ptsPerStrand; k++) {
          const i = (ptBase + k) * 3;
          ptStateArray[i] = st.headT;
          ptStateArray[i + 1] = st.aliveOpacity;
          ptStateArray[i + 2] = st.headAlive;
        }

        const lineBase = s * vertsPerStrandLine;
        for (let k = 0; k < vertsPerStrandLine; k++) {
          const i = (lineBase + k) * 3;
          lineStateArray[i] = st.headT;
          lineStateArray[i + 1] = st.aliveOpacity;
          lineStateArray[i + 2] = st.headAlive;
        }
      }

      let bIdx = 0;
      for (const burst of sim.outerBlueBursts) {
        if (!burst.active) {
          for (let k = 0; k < SPARKS_PER_BLUE_BURST; k++) {
            blueMetaArray[bIdx * 3] = 0;
            blueMetaArray[bIdx * 3 + 1] = 0;
            blueMetaArray[bIdx * 3 + 2] = 0;
            bIdx++;
          }
          continue;
        }

        normalVec.set(burst.normX, burst.normY, burst.normZ);
        if (Math.abs(normalVec.dot(upAxis)) > 0.92) {
          tangentA.copy(altAxis).cross(normalVec).normalize();
        } else {
          tangentA.copy(upAxis).cross(normalVec).normalize();
        }
        tangentB.copy(normalVec).cross(tangentA).normalize();

        const p = Math.min(1, burst.age / burst.duration);
        const expand = 1.0 - Math.pow(1.0 - p, 2.5);
        const fadeEnv = Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * Math.pow(1.0 - p, 0.72);

        for (let k = 0; k < SPARKS_PER_BLUE_BURST; k++) {
          const sp = burst.sparks[k];
          const dist = sp.speed * expand;
          bluePosArray[bIdx * 3] =
            burst.surfaceX +
            (tangentA.x * sp.dirX + tangentB.x * sp.dirY + normalVec.x * sp.dirZ) * dist;
          bluePosArray[bIdx * 3 + 1] =
            burst.surfaceY +
            (tangentA.y * sp.dirX + tangentB.y * sp.dirY + normalVec.y * sp.dirZ) * dist;
          bluePosArray[bIdx * 3 + 2] =
            burst.surfaceZ +
            (tangentA.z * sp.dirX + tangentB.z * sp.dirY + normalVec.z * sp.dirZ) * dist;

          // Vivid electric sapphire / azure / cobalt palette for high contrast on pure white
          blueColArray[bIdx * 3] = 0.01 + sp.shade * 0.08;
          blueColArray[bIdx * 3 + 1] = 0.34 + sp.shade * 0.38;
          blueColArray[bIdx * 3 + 2] = 0.98;

          // Crisp smaller spark radii + bright visibility envelope
          blueMetaArray[bIdx * 3] = sp.size * (0.95 + (1 - p) * 0.65);
          blueMetaArray[bIdx * 3 + 1] = Math.max(0, fadeEnv * 1.05);
          blueMetaArray[bIdx * 3 + 2] = 1.0;
          bIdx++;
        }
      }

      ptStateAttr.needsUpdate = true;
      lineStateAttr.needsUpdate = true;
      bluePosAttr.needsUpdate = true;
      blueColAttr.needsUpdate = true;
      blueMetaAttr.needsUpdate = true;
    };

    syncWaveAndBurstAttributes();

    // 2. Softly Diffused Sphere Silhouette on Black (#000000)
    const sphereGeo = new THREE.SphereGeometry(SPHERE_RADIUS, 96, 96);
    const sphereMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    sphereMat.colorNode = Fn(() => {
      const viewDir = normalize(cameraPosition.sub(positionWorld));
      const ndotv = clamp(abs(dot(normalize(normalWorld), viewDir)), 0.0, 1.0);
      const edgeLine = float(1.0).sub(smoothstep(0.018, 0.165, ndotv));
      const frostGlass = color(0xe2e8f0);
      const silverEdge = color(0xcbd5e1);
      return mix(frostGlass, silverEdge, edgeLine);
    })();
    sphereMat.opacityNode = Fn(() => {
      const viewDir = normalize(cameraPosition.sub(positionWorld));
      const ndotv = clamp(abs(dot(normalize(normalWorld), viewDir)), 0.0, 1.0);
      const rim = pow(float(1.0).sub(ndotv), float(2.6));
      const edgeHairline = float(1.0).sub(smoothstep(0.018, 0.155, ndotv));
      return clamp(float(0.012).add(rim.mul(0.055)).add(edgeHairline.mul(0.24)), 0.0, 0.34);
    })();
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereGroup.add(sphereMesh);
    disposables.push(sphereGeo, sphereMat);

    // 3. Random Surface Burst Hotspots (flush reddish on burst, irregular intervals)
    const burstSites = generateBurstSites(8);
    const burstUniforms = burstSites.map(() => uniform(0.0));

    const evaluateBurstAtPosition = (
      posAttrNode: ReturnType<typeof instancedBufferAttribute<'vec3'>>
    ) => {
      const baseDir = normalize(posAttrNode);
      const terms = burstSites.map((site, s) => {
        const d = site.direction;
        const siteDir = vec3(d.x, d.y, d.z);
        return smoothstep(0.86, 0.996, dot(baseDir, siteDir)).mul(burstUniforms[s]);
      });
      const active = terms.slice(1).reduce((acc, cur) => max(acc, cur), terms[0]);
      return clamp(active, 0.0, 1.0);
    };

    const buildOuterDisplacedPos = (
      posAttrNode: ReturnType<typeof instancedBufferAttribute<'vec3'>>,
      paramAttrNode: ReturnType<typeof instancedBufferAttribute<'vec3'>>,
      burstWeightMultiplier: number
    ) =>
      Fn(() => {
        const flareBias = paramAttrNode.x;
        const phase = paramAttrNode.y;

        const baseDir = normalize(posAttrNode);
        const burstAct = evaluateBurstAtPosition(posAttrNode);

        const thetaShift = time.mul(0.16).add(flareBias.mul(0.55));
        const cA = cos(thetaShift);
        const sA = sin(thetaShift);

        const wave = sin(time.mul(1.25).add(baseDir.y.mul(4.2)).add(phase.mul(12.56)))
          .mul(0.5)
          .add(0.5);
        const burstEruption = burstAct
          .mul(float(0.22).add(flareBias.mul(0.38)))
          .mul(burstWeightMultiplier);
        const radialPush = baseDir.mul(
          flareBias.mul(wave.mul(0.2).add(hoverPulseUniform.mul(0.06))).add(burstEruption)
        );
        const displaced = posAttrNode.add(radialPush);

        return vec3(
          displaced.x.mul(cA).sub(displaced.z.mul(sA)),
          displaced.y.add(sin(time.mul(0.95).add(phase.mul(9.4))).mul(0.05).mul(flareBias)),
          displaced.x.mul(sA).add(displaced.z.mul(cA))
        );
      })();

    // 3A. Soft Glowing Orange Outer Halo Puffs (flush crimson/scarlet-red during burst)
    const haloCount = isSoftware ? 720 : 1000;
    const haloData = generateOuterCoronaParticles(haloCount, SPHERE_RADIUS);
    const haloPosAttr = new THREE.InstancedBufferAttribute(haloData.positions, 3);
    const haloParamAttr = new THREE.InstancedBufferAttribute(haloData.params, 3);
    const haloPosNode = instancedBufferAttribute<'vec3'>(haloPosAttr, 'vec3');
    const haloParamNode = instancedBufferAttribute<'vec3'>(haloParamAttr, 'vec3');

    const outerHaloMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    outerHaloMat.positionNode = buildOuterDisplacedPos(haloPosNode, haloParamNode, 0.7);
    outerHaloMat.sizeNode = Fn(() => {
      const flareBias = haloParamNode.x;
      const phase = haloParamNode.y;
      const sizeF = haloParamNode.z;
      const burstAct = evaluateBurstAtPosition(haloPosNode);
      const pulse = sin(time.mul(1.8).add(phase.mul(24.0))).mul(0.5).add(0.5);
      return float(8.5)
        .add(sizeF.mul(9.5))
        .add(flareBias.mul(4.5))
        .add(burstAct.mul(7.5))
        .mul(float(0.85).add(pulse.mul(0.3)));
    })();
    outerHaloMat.colorNode = Fn(() => {
      const flareBias = haloParamNode.x;
      const burstAct = evaluateBurstAtPosition(haloPosNode);
      const deepOrange = color(0xff5200);
      const brightOrange = color(0xff7d00);
      const crimsonFlush = color(0xdc2626);
      const baseGlow = mix(deepOrange, brightOrange, smoothstep(0.1, 0.72, flareBias));
      const hoverShift = mix(baseGlow, color(0xff9e2c), hoverPulseUniform.mul(0.22));
      return mix(hoverShift, crimsonFlush, clamp(burstAct.mul(1.1), 0.0, 0.92));
    })();
    outerHaloMat.opacityNode = Fn(() => {
      const flareBias = haloParamNode.x;
      const phase = haloParamNode.y;
      const burstAct = evaluateBurstAtPosition(haloPosNode);
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.35, 0.5, d));
      const softGlow = exp(d.mul(d).mul(-12.0));
      const twinkle = sin(time.mul(2.1).add(phase.mul(28.0))).mul(0.5).add(0.5);
      const rimDensity = float(1.0).sub(smoothstep(0.58, 1.0, flareBias).mul(0.35));
      return clamp(
        softGlow.mul(aaEdge).mul(rimDensity).mul(float(0.2).add(twinkle.mul(0.18)).add(burstAct.mul(0.42))),
        0.0,
        0.65
      );
    })();

    const outerHaloSprites = new THREE.Sprite(outerHaloMat);
    outerHaloSprites.count = haloCount;
    outerHaloSprites.frustumCulled = false;
    sphereGroup.add(outerHaloSprites);
    disposables.push(outerHaloMat);

    // 3B. Fine Anti-Aliased Bokeh Orange Outer Sparks (flush reddish on nearby burst)
    const sparkCount = isSoftware ? 2200 : 3100;
    const outerData = generateOuterCoronaParticles(sparkCount, SPHERE_RADIUS);
    const outerPosAttr = new THREE.InstancedBufferAttribute(outerData.positions, 3);
    const outerParamAttr = new THREE.InstancedBufferAttribute(outerData.params, 3);
    const outerPosNode = instancedBufferAttribute<'vec3'>(outerPosAttr, 'vec3');
    const outerParamNode = instancedBufferAttribute<'vec3'>(outerParamAttr, 'vec3');

    const outerMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    outerMat.positionNode = buildOuterDisplacedPos(outerPosNode, outerParamNode, 0.8);
    outerMat.sizeNode = Fn(() => {
      const flareBias = outerParamNode.x;
      const phase = outerParamNode.y;
      const sizeF = outerParamNode.z;
      const burstAct = evaluateBurstAtPosition(outerPosNode);
      const twinkle = sin(time.mul(3.0).add(phase.mul(36.0))).mul(0.5).add(0.5);
      const basePt = float(isSoftware ? 1.6 : 1.8).add(sizeF.mul(2.4)).add(flareBias.mul(1.1));
      return basePt.mul(float(0.82).add(twinkle.mul(0.45)).add(burstAct.mul(0.75)));
    })();
    outerMat.colorNode = Fn(() => {
      const flareBias = outerParamNode.x;
      const phase = outerParamNode.y;
      const sizeF = outerParamNode.z;
      const burstAct = evaluateBurstAtPosition(outerPosNode);
      const twinkle = sin(time.mul(3.0).add(phase.mul(36.0))).mul(0.5).add(0.5);

      const richOrange = color(0xeb4c00);
      const vividOrange = color(0xff6a00);
      const scarletRed = color(0xdc2626);
      const warmCenter = color(0xffe0a3);

      const d = length(uv().sub(0.5));
      const coreFactor = pow(max(float(0.0), float(1.0).sub(d.mul(2.1))), float(2.4));

      const outerHue = mix(richOrange, vividOrange, smoothstep(0.08, 0.55, flareBias));
      const burstReddened = mix(outerHue, scarletRed, clamp(burstAct.mul(0.95), 0.0, 0.9));
      return mix(
        burstReddened,
        warmCenter,
        clamp(coreFactor.mul(float(0.42).add(sizeF.mul(0.3)).add(twinkle.mul(0.2))), 0.0, 0.85)
      );
    })();
    outerMat.opacityNode = Fn(() => {
      const flareBias = outerParamNode.x;
      const phase = outerParamNode.y;
      const burstAct = evaluateBurstAtPosition(outerPosNode);
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.18, 0.5, d));
      const radialGlow = exp(d.mul(d).mul(-4.8)).mul(0.84);
      const twinkle = sin(time.mul(3.0).add(phase.mul(36.0))).mul(0.5).add(0.5);
      const edgeSoft = float(1.0).sub(smoothstep(0.68, 1.0, flareBias).mul(0.32));
      return clamp(
        radialGlow.mul(aaEdge).mul(edgeSoft).mul(float(0.52).add(twinkle.mul(0.42)).add(burstAct.mul(0.55))),
        0.0,
        0.88
      );
    })();

    const outerParticles = new THREE.Sprite(outerMat);
    outerParticles.count = sparkCount;
    outerParticles.frustumCulled = false;
    sphereGroup.add(outerParticles);
    disposables.push(outerMat);

    // 3C. Reddish Surface Burst Eruption Particles at Irregular Random Outer Patches
    const burstParticlesPerSite = isSoftware ? 140 : 175;
    const burstData = generateBurstCoronaParticles(burstSites, burstParticlesPerSite, SPHERE_RADIUS);
    const burstPosAttr = new THREE.InstancedBufferAttribute(burstData.positions, 3);
    const burstParamAttr = new THREE.InstancedBufferAttribute(burstData.params, 3);
    const burstPosNode = instancedBufferAttribute<'vec3'>(burstPosAttr, 'vec3');
    const burstParamNode = instancedBufferAttribute<'vec3'>(burstParamAttr, 'vec3');

    const burstMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    burstMat.positionNode = buildOuterDisplacedPos(burstPosNode, burstParamNode, 1.65);
    burstMat.sizeNode = Fn(() => {
      const flare = burstParamNode.x;
      const sizeF = burstParamNode.z;
      const burstAct = evaluateBurstAtPosition(burstPosNode);
      return float(2.35).add(sizeF.mul(4.45)).add(flare.mul(2.0)).mul(burstAct);
    })();
    burstMat.colorNode = Fn(() => {
      const flare = burstParamNode.x;
      const burstAct = evaluateBurstAtPosition(burstPosNode);
      const d = length(uv().sub(0.5));
      const coreFactor = pow(max(float(0.0), float(1.0).sub(d.mul(2.0))), float(2.0));
      const deepCrimson = color(0xc91e1e);
      const scarletBurst = color(0xf43f5e);
      const coralCenter = color(0xfecaca);
      const bodyHue = mix(deepCrimson, scarletBurst, clamp(flare.mul(0.7).add(burstAct.mul(0.4)), 0.0, 1.0));
      return mix(bodyHue, coralCenter, clamp(coreFactor.mul(0.76), 0.0, 0.92));
    })();
    burstMat.opacityNode = Fn(() => {
      const burstAct = evaluateBurstAtPosition(burstPosNode);
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.18, 0.5, d));
      const radialGlow = exp(d.mul(d).mul(-3.9)).mul(0.92);
      return clamp(radialGlow.mul(aaEdge).mul(burstAct).mul(1.22), 0.0, 0.94);
    })();

    const burstSprites = new THREE.Sprite(burstMat);
    burstSprites.count = burstSites.length * burstParticlesPerSite;
    burstSprites.frustumCulled = false;
    sphereGroup.add(burstSprites);
    disposables.push(burstMat);

    // 3D. Soft Red Outer Halo Glow at Each Red Surface Burst
    const redBurstHaloMat = new THREE.PointsNodeMaterial({
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    redBurstHaloMat.positionNode = buildOuterDisplacedPos(burstPosNode, burstParamNode, 1.65);
    redBurstHaloMat.sizeNode = Fn(() => {
      const flare = burstParamNode.x;
      const sizeF = burstParamNode.z;
      const burstAct = evaluateBurstAtPosition(burstPosNode);
      return float(2.35).add(sizeF.mul(4.45)).add(flare.mul(2.0)).mul(burstAct).mul(3.4);
    })();
    redBurstHaloMat.colorNode = color(0xef4444);
    redBurstHaloMat.opacityNode = Fn(() => {
      const burstAct = evaluateBurstAtPosition(burstPosNode);
      const d = length(uv().sub(0.5));
      const aaEdge = float(1.0).sub(smoothstep(0.32, 0.5, d));
      const softGlow = exp(d.mul(d).mul(-7.4));
      return clamp(softGlow.mul(aaEdge).mul(burstAct).mul(0.21), 0.0, 0.44);
    })();

    const redBurstHaloSprites = new THREE.Sprite(redBurstHaloMat);
    redBurstHaloSprites.count = burstSites.length * burstParticlesPerSite;
    redBurstHaloSprites.frustumCulled = false;
    sphereGroup.add(redBurstHaloSprites);
    disposables.push(redBurstHaloMat);

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const setupRenderer = async () => {
      try {
        renderer = new THREE.WebGPURenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.NoToneMapping;

        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.setAttribute('data-testid', 'landing-sphere-canvas');
        container.appendChild(renderer.domElement);

        await renderer.init();
        if (disposed) return;

        const startPerf = performance.now();
        let lastTime = startPerf;
        let rotY = 0.25;

        const tick = async () => {
          if (disposed || !renderer) return;
          const now = performance.now();
          const dt = Math.min((now - lastTime) / 1000, 0.08);
          const elapsedSec = (now - startPerf) / 1000;
          lastTime = now;

          if (!prefersReducedMotion) {
            rotY += dt * 0.075;
            const targetTiltX = baseTiltX - pointerRef.current.y * 0.14;
            const targetTiltZ = baseTiltZ + pointerRef.current.x * 0.08;
            sphereGroup.rotation.x = dampValue(sphereGroup.rotation.x, targetTiltX, 3.5, dt);
            sphereGroup.rotation.y = dampValue(
              sphereGroup.rotation.y,
              rotY + pointerRef.current.x * 0.22,
              3.5,
              dt
            );
            sphereGroup.rotation.z = dampValue(sphereGroup.rotation.z, targetTiltZ, 3.5, dt);
            hoverPulseUniform.value = dampValue(
              hoverPulseUniform.value,
              hoverEnergyRef.current,
              5.0,
              dt
            );

            const intensities = computeBurstSiteIntensities(elapsedSec, burstSites);
            for (let s = 0; s < burstUniforms.length; s++) {
              burstUniforms[s].value = dampValue(burstUniforms[s].value, intensities[s], 9.0, dt);
            }

            stepDualPoleWaveSimulation(sim, dt);
            syncWaveAndBurstAttributes();

            if (diveStartMsRef.current !== null) {
              const diveP = Math.min(1, (now - diveStartMsRef.current) / 440);
              camera.position.z = computeSphereDiveZ(diveP, 8.45, 1.35);
              camera.position.y = 0.05 + diveP * 0.14;
              camera.lookAt(0, 0.06, 0);
              rotY += dt * (0.35 + diveP * 1.1);
            }
          }

          renderer.render(scene, camera);

          if (disposed) return;
          if (isSoftware) {
            timerId = window.setTimeout(() => {
              rafId = requestAnimationFrame(() => {
                void tick();
              });
            }, 80);
          } else {
            rafId = requestAnimationFrame(() => {
              void tick();
            });
          }
        };

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(() => {
          void tick();
        });
      } catch {
        // Fallback crisp white canvas remains intact
      }
    };

    void setupRenderer();

    const handleResize = () => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', onPointerMove);
      disposables.forEach((d) => d.dispose());
      if (renderer) {
        if (renderer.domElement.parentElement === container) {
          container.removeChild(renderer.domElement);
        }
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full bg-[#000000]"
    />
  );
}
