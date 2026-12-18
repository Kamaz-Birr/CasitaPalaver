import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { NISSIS_TERRITORIES, Territory } from '../map/nissisData';
import { buildNissisScene, SceneHandles } from '../map/nissisSceneBuilder';
import { gridToWorld, terrainHeightAtWorld } from '../map/terrainMath';
import {
  NISSIS_ARRIVAL_START_POSE,
  OVERVIEW_POSE,
  dampValue,
  evaluateArrivalPose,
  resolveCameraPoseForSelection,
} from '../map/cameraMath';

interface NissisWebGPUCanvasProps {
  activeTerritoryId: string | null;
  hoveredTerritoryId: string | null;
  showGrid: boolean;
  playArrivalSweep?: boolean;
  revealed?: boolean;
  onSelectTerritory: (id: string) => void;
  onHoverTerritory: (id: string | null) => void;
  onBackendReady?: (backendLabel: string) => void;
  onFirstFrameReady?: () => void;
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

export function NissisWebGPUCanvas({
  activeTerritoryId,
  hoveredTerritoryId,
  showGrid,
  playArrivalSweep = false,
  revealed = true,
  onSelectTerritory,
  onHoverTerritory,
  onBackendReady,
  onFirstFrameReady,
}: NissisWebGPUCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const markerLayerRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeIdRef = useRef<string | null>(activeTerritoryId);
  const showGridRef = useRef<boolean>(showGrid);
  const userInteractingRef = useRef<boolean>(false);
  const pointerNdcRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sceneHandlesRef = useRef<SceneHandles | null>(null);
  const isTransitioningRef = useRef<boolean>(true);
  const playArrivalRef = useRef<boolean>(playArrivalSweep);
  const onFirstFrameReadyRef = useRef(onFirstFrameReady);
  onFirstFrameReadyRef.current = onFirstFrameReady;
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    activeIdRef.current = activeTerritoryId;
    isTransitioningRef.current = true;
    userInteractingRef.current = false;

    const handles = sceneHandlesRef.current;
    if (handles) {
      const targetTerritory = NISSIS_TERRITORIES.find((t) => t.id === activeTerritoryId);
      if (targetTerritory) {
        const { x, z } = gridToWorld(targetTerritory.u, targetTerritory.v);
        handles.activeFocusUniform.value.set(x, 0, z);
        handles.activeRadiusUniform.value = 5.5;
      } else {
        handles.activeRadiusUniform.value = 0.01;
      }
    }
  }, [activeTerritoryId]);

  useEffect(() => {
    showGridRef.current = showGrid;
    if (sceneHandlesRef.current) {
      sceneHandlesRef.current.showGridUniform.value = showGrid ? 1.0 : 0.0;
    }
  }, [showGrid]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let renderer: THREE.WebGPURenderer | null = null;
    let controls: OrbitControls | null = null;
    let handles: SceneHandles | null = null;

    const isSoftware = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5f0e6);
    scene.fog = new THREE.FogExp2(0xf5f0e6, 0.0072);

    let arrivalActive = playArrivalRef.current && !prefersReducedMotion && !activeIdRef.current;
    let arrivalStartMs: number | null = null;
    const initialPose = arrivalActive ? NISSIS_ARRIVAL_START_POSE : OVERVIEW_POSE;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 220);
    camera.position.set(initialPose.position.x, initialPose.position.y, initialPose.position.z);

    // Three-point parchment studio lighting
    const hemiLight = new THREE.HemisphereLight(0xfaf6ed, 0x9e9280, 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.05);
    keyLight.position.set(24, 34, 20);
    keyLight.castShadow = !isSoftware;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -38;
    keyLight.shadow.camera.right = 38;
    keyLight.shadow.camera.top = 32;
    keyLight.shadow.camera.bottom = -32;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e1e6, 0.65);
    rimLight.position.set(-28, 16, -24);
    scene.add(rimLight);

    handles = buildNissisScene(scene, isSoftware);
    handles.showGridUniform.value = showGridRef.current ? 1.0 : 0.0;
    sceneHandlesRef.current = handles;

    const projectedVec = new THREE.Vector3();

    // Pre-compute marker world positions flush above terrain & architectural roofs
    const markerAnchors = NISSIS_TERRITORIES.map((t) => {
      const { x, z } = gridToWorld(t.u, t.v);
      const groundY = Math.max(0.08, terrainHeightAtWorld(x, z));
      const heightBoost =
        t.id === 'ironi' || t.id === 'doussa' || t.id === 'mortavi-et-lur'
          ? 1.75
          : t.id === 'dark-halls'
          ? 1.45
          : t.id === 'red-vale'
          ? 1.38
          : t.id === 'greean-forest'
          ? 1.15
          : t.id === 'rocky-ridge'
          ? 0.92
          : t.id === 'wella'
          ? 0.45
          : 0.65;
      return {
        territory: t,
        worldPos: new THREE.Vector3(x, groundY + heightBoost, z),
      };
    });

    const updateMarkerProjections = (viewW: number, viewH: number) => {
      const sheetOpenDesktop = Boolean(activeIdRef.current) && viewW >= 768;
      const maxX = sheetOpenDesktop ? viewW - 445 : viewW - 44;

      for (const anchor of markerAnchors) {
        const el = markerRefs.current[anchor.territory.id];
        if (!el) continue;

        projectedVec.copy(anchor.worldPos);
        projectedVec.project(camera);

        const isBehind = projectedVec.z > 1 || projectedVec.z < -1;
        const sx = (projectedVec.x * 0.5 + 0.5) * viewW;
        const sy = (-projectedVec.y * 0.5 + 0.5) * viewH;

        if (isBehind || sx < 44 || sx > maxX || sy < 94 || sy > viewH - 92) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointerNdcRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdcRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const setupRenderer = async () => {
      try {
        renderer = new THREE.WebGPURenderer({
          antialias: !isSoftware,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.04;
        if (!isSoftware) {
          renderer.shadowMap.enabled = true;
        }

        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.setAttribute('data-testid', 'nissis-webgpu-canvas');
        container.appendChild(renderer.domElement);

        await renderer.init();
        if (disposed) return;

        const isWebGPUBackend = Boolean(
          (renderer.backend as { isWebGPUBackend?: boolean } | undefined)?.isWebGPUBackend
        );
        onBackendReady?.(isWebGPUBackend ? 'WebGPU' : 'WebGPU-Compat');

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !isSoftware;
        controls.dampingFactor = 0.06;
        controls.enableZoom = false; // Wheel is dedicated to Chartogne-Taillet scroll dive navigation
        controls.maxPolarAngle = Math.PI * 0.44;
        controls.minPolarAngle = Math.PI * 0.12;
        controls.minDistance = 7;
        controls.maxDistance = 68;
        controls.target.set(
          OVERVIEW_POSE.target.x,
          OVERVIEW_POSE.target.y,
          OVERVIEW_POSE.target.z
        );

        controls.addEventListener('start', () => {
          userInteractingRef.current = true;
          isTransitioningRef.current = false;
          arrivalActive = false;
        });

        let lastTime = performance.now();

        const tick = async () => {
          if (disposed || !renderer || !controls) return;
          const now = performance.now();
          const dt = Math.min((now - lastTime) / 1000, 0.08);
          lastTime = now;

          // Aerial arrival glide from high clouds onto the Nissis relief overview
          if (arrivalActive && arrivalStartMs !== null && !userInteractingRef.current && !activeIdRef.current) {
            const p = Math.min(1, (now - arrivalStartMs) / 950);
            const arrivalPose = evaluateArrivalPose(p);
            camera.position.set(arrivalPose.position.x, arrivalPose.position.y, arrivalPose.position.z);
            controls.target.set(arrivalPose.target.x, arrivalPose.target.y, arrivalPose.target.z);
            if (p >= 1) {
              arrivalActive = false;
            }
          } else if (!userInteractingRef.current) {
            // Smooth camera dive / overview transition when not actively orbiting
            const desiredPose = resolveCameraPoseForSelection(activeIdRef.current);
            const parallaxX = activeIdRef.current ? pointerNdcRef.current.x * 0.35 : pointerNdcRef.current.x * 1.1;
            const parallaxZ = activeIdRef.current ? pointerNdcRef.current.y * 0.25 : pointerNdcRef.current.y * 0.75;

            const speed = isTransitioningRef.current ? 4.4 : 2.8;
            camera.position.x = dampValue(camera.position.x, desiredPose.position.x + parallaxX, speed, dt);
            camera.position.y = dampValue(camera.position.y, desiredPose.position.y, speed, dt);
            camera.position.z = dampValue(camera.position.z, desiredPose.position.z - parallaxZ, speed, dt);

            controls.target.x = dampValue(controls.target.x, desiredPose.target.x, speed, dt);
            controls.target.y = dampValue(controls.target.y, desiredPose.target.y, speed, dt);
            controls.target.z = dampValue(controls.target.z, desiredPose.target.z, speed, dt);

            const dist = Math.hypot(
              camera.position.x - (desiredPose.position.x + parallaxX),
              camera.position.y - desiredPose.position.y,
              camera.position.z - (desiredPose.position.z - parallaxZ)
            );
            if (dist < 0.08) {
              isTransitioningRef.current = false;
            }
          }

          controls.update();
          camera.updateMatrixWorld();

          const cw = container.clientWidth || window.innerWidth;
          const ch = container.clientHeight || window.innerHeight;
          updateMarkerProjections(cw, ch);

          renderer.render(scene, camera);

          if (disposed) return;
          if (isSoftware) {
            timerId = window.setTimeout(() => {
              rafId = requestAnimationFrame(() => {
                void tick();
              });
            }, 75);
          } else {
            rafId = requestAnimationFrame(() => {
              void tick();
            });
          }
        };

        // Initial synchronous frame + start arrival sweep & render loop
        renderer.render(scene, camera);
        updateMarkerProjections(width, height);
        arrivalStartMs = performance.now();
        onFirstFrameReadyRef.current?.();
        rafId = requestAnimationFrame(() => {
          void tick();
        });
      } catch (err) {
        if (!disposed) {
          onFirstFrameReadyRef.current?.();
          setInitError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGPU context');
        }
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
      window.removeEventListener('pointermove', handlePointerMove);
      controls?.dispose();
      handles?.dispose();
      if (renderer) {
        if (renderer.domElement.parentElement === container) {
          container.removeChild(renderer.domElement);
        }
        renderer.dispose();
      }
      sceneHandlesRef.current = null;
    };
  }, [onBackendReady]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F5F0E6]">
      {/* Dedicated WebGPU Canvas Container */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Cartographic Markers */}
      <div
        ref={markerLayerRef}
        aria-label="Nissis territory map markers"
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-450 ease-out ${
          revealed ? 'opacity-100 delay-100' : 'opacity-0'
        }`}
      >
        {NISSIS_TERRITORIES.map((territory: Territory) => {
          const isActive = activeTerritoryId === territory.id;
          const isHovered = hoveredTerritoryId === territory.id;
          const isPrimary = Boolean(territory.journeyOrder) || territory.symbol !== 'none';

          // When zoomed/dived into a specific territory, soften non-neighboring distant labels
          const isNeighborOfActive = activeTerritoryId
            ? NISSIS_TERRITORIES.find((t) => t.id === activeTerritoryId)?.neighbors.includes(territory.id)
            : false;

          const subdued = Boolean(activeTerritoryId) && !isActive && !isNeighborOfActive;

          return (
            <button
              key={territory.id}
              ref={(el) => {
                markerRefs.current[territory.id] = el;
              }}
              type="button"
              onClick={() => onSelectTerritory(territory.id)}
              onMouseEnter={() => onHoverTerritory(territory.id)}
              onMouseLeave={() => onHoverTerritory(null)}
              aria-label={`Explore ${territory.name} (${territory.gridRef})`}
              aria-pressed={isActive}
              style={{ opacity: 0 }}
              className={`group absolute left-0 top-0 select-none transition-opacity duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C3B2B] ${
                subdued ? 'opacity-35 hover:opacity-95' : ''
              }`}
            >
              <span className="flex flex-col items-center">
                <span
                  className={`whitespace-nowrap font-serif tracking-wide transition-colors duration-150 ${
                    isPrimary ? 'text-sm md:text-base font-semibold' : 'text-xs md:text-sm italic'
                  } ${
                    isActive
                      ? 'text-[#8C3B2B] underline decoration-[#8C3B2B]/60 underline-offset-4'
                      : isHovered
                      ? 'text-[#8C3B2B]'
                      : 'text-[#1F1C18]'
                  }`}
                  style={{
                    textShadow:
                      '0 1px 8px rgba(245, 240, 230, 1), 0 0 4px rgba(245, 240, 230, 0.98), 0 0 12px rgba(245, 240, 230, 0.92)',
                  }}
                >
                  {territory.name}
                  {territory.symbol === 'arrow-east' ? ' ▸' : ''}
                  {territory.symbol === 'arrow-south' ? ' ▾' : ''}
                </span>

                {(isHovered || isActive) && (
                  <span
                    className="mt-0.5 font-mono text-[10px] font-medium tracking-wider text-[#4E463D] tabular-nums"
                    style={{
                      textShadow:
                        '0 1px 6px rgba(245, 240, 230, 1), 0 0 4px rgba(245, 240, 230, 0.98)',
                    }}
                  >
                    {territory.gridRef}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Graceful Error Fallback */}
      {initError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#F5F0E6] p-8">
          <div className="max-w-md border border-[#1F1C18]/15 bg-[#FAF7F0] p-6 text-center">
            <h2 className="font-serif text-2xl font-semibold text-[#1F1C18]">
              Atlas Viewport Unavailable
            </h2>
            <p className="mt-2 text-sm text-[#6E6559]">{initError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
