import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Feather,
  Footprints,
  RotateCcw,
  Sparkles,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  createDoveSimulationState,
  DoveActivityMode,
  DoveSimulationState,
  stepDoveSimulation,
  triggerDoveAction,
} from '../birds/laughingDoveKinematics';
import {
  buildLaughingDoveScene,
  LaughingDoveSceneHandles,
} from '../birds/laughingDoveSceneBuilder';

interface LaughingDoveWebGPUViewProps {
  onBackToBook: () => void;
}

const HERO_CAMERA_POS = { x: 1.54, y: 0.75, z: 0.98 };
const HERO_CAMERA_TARGET = { x: 0.0, y: 0.30, z: -0.04 };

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

/**
 * Synthesizes a soft multi-syllable Laughing Dove coo ("coo-oo, coo, coo, coo")
 * purely via Web Audio API sine oscillators (zero external audio files).
 */
function playGentleDoveCoo(audioCtxRef: { current: AudioContext | null }) {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [
      { start: 0.0, dur: 0.34, fStart: 420, fEnd: 465, amp: 0.085 },
      { start: 0.42, dur: 0.24, fStart: 455, fEnd: 410, amp: 0.07 },
      { start: 0.74, dur: 0.22, fStart: 430, fEnd: 385, amp: 0.06 },
      { start: 1.03, dur: 0.26, fStart: 400, fEnd: 350, amp: 0.05 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.fStart, now + note.start);
      osc.frequency.exponentialRampToValueAtTime(note.fEnd, now + note.start + note.dur);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.linearRampToValueAtTime(note.amp, now + note.start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.04);
    }
  } catch {
    // Audio playback optional in restricted environments
  }
}

export function LaughingDoveWebGPUView({ onBackToBook }: LaughingDoveWebGPUViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<DoveSimulationState>(createDoveSimulationState());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cameraResetRequestedRef = useRef<boolean>(false);

  const [activityMode, setActivityMode] = useState<DoveActivityMode>('perching');
  const [walkingEnabled, setWalkingEnabled] = useState<boolean>(false);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [sceneReady, setSceneReady] = useState<boolean>(false);
  const [initError, setInitError] = useState<string | null>(null);

  const dispatchAction = useCallback(
    (action: 'fly' | 'walkToggle' | 'ruffle' | 'bow' | 'seed') => {
      let seedPos: { x: number; z: number } | undefined;
      if (action === 'seed') {
        const angle = Math.random() * Math.PI * 2;
        const r = 0.14 + Math.random() * 0.16;
        seedPos = { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
      }
      if (action === 'bow') {
        playGentleDoveCoo(audioCtxRef);
      }
      const next = triggerDoveAction(simRef.current, action, seedPos);
      simRef.current = next;
      setActivityMode(next.mode);
      setWalkingEnabled(next.walkingEnabled);
    },
    []
  );

  const handleResetView = useCallback(() => {
    cameraResetRequestedRef.current = true;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'f') {
        e.preventDefault();
        dispatchAction('fly');
      } else if (key === 'w') {
        e.preventDefault();
        dispatchAction('walkToggle');
      } else if (key === 'r') {
        e.preventDefault();
        dispatchAction('ruffle');
      } else if (key === 'c') {
        e.preventDefault();
        dispatchAction('bow');
      } else if (key === 's') {
        e.preventDefault();
        dispatchAction('seed');
      } else if (key === 'h') {
        e.preventDefault();
        setControlsCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        onBackToBook();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchAction, onBackToBook]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let renderer: THREE.WebGPURenderer | null = null;
    let controls: OrbitControls | null = null;
    let sceneHandles: LaughingDoveSceneHandles | null = null;

    const isSoftware = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 140);
    camera.position.set(HERO_CAMERA_POS.x, HERO_CAMERA_POS.y, HERO_CAMERA_POS.z);

    // Rich directional studio sunlight + cerulean sky fill + rim light to catch feather edges
    const hemiLight = new THREE.HemisphereLight(0xc8ecff, 0x6c727a, 1.28);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.45);
    keyLight.position.set(4.2, 6.0, 4.4);
    keyLight.castShadow = !isSoftware;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -2.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbbe9ff, 1.15);
    rimLight.position.set(-4.0, 3.4, -4.2);
    scene.add(rimLight);

    const setup = async () => {
      try {
        renderer = new THREE.WebGPURenderer({
          antialias: !isSoftware,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
        if (!isSoftware) {
          renderer.shadowMap.enabled = true;
        }

        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.setAttribute('data-testid', 'laughing-dove-webgpu-canvas');
        container.appendChild(renderer.domElement);

        await renderer.init();
        if (disposed) return;

        const maxAniso = isSoftware ? 1 : 8;
        sceneHandles = buildLaughingDoveScene(scene, maxAniso, isSoftware);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !isSoftware;
        controls.dampingFactor = 0.06;
        controls.target.set(HERO_CAMERA_TARGET.x, HERO_CAMERA_TARGET.y, HERO_CAMERA_TARGET.z);
        controls.minDistance = 0.95;
        controls.maxDistance = 5.4;
        controls.minPolarAngle = Math.PI * 0.14;
        controls.maxPolarAngle = Math.PI * 0.56;
        controls.enablePan = false;
        controls.addEventListener('start', () => {
          cameraResetRequestedRef.current = false;
        });

        let lastTime = performance.now();
        let lastUiMode: DoveActivityMode = simRef.current.mode;

        const glCtx = isSoftware
          ? ((renderer.backend as { gl?: WebGL2RenderingContext } | undefined)?.gl ??
              renderer.domElement.getContext('webgl2'))
          : null;

        const scheduleAfterDraw = (cb: () => void) => {
          if (glCtx && typeof glCtx.fenceSync === 'function') {
            const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
            glCtx.flush();
            const poll = () => {
              if (disposed) {
                if (sync) glCtx.deleteSync(sync);
                return;
              }
              const state = sync ? glCtx.getSyncParameter(sync, glCtx.SYNC_STATUS) : glCtx.SIGNALED;
              if (state === glCtx.UNSIGNALED) {
                timerId = window.setTimeout(poll, 8);
              } else {
                if (sync) glCtx.deleteSync(sync);
                timerId = window.setTimeout(cb, 95);
              }
            };
            timerId = window.setTimeout(poll, 8);
          } else {
            timerId = window.setTimeout(cb, 120);
          }
        };

        const tick = () => {
          if (disposed || !renderer || !controls || !sceneHandles) return;
          const now = performance.now();
          const dt = Math.min((now - lastTime) / 1000, 0.25);
          lastTime = now;

          const { nextState, pose } = stepDoveSimulation(simRef.current, dt);
          simRef.current = nextState;
          sceneHandles.applyPose(pose, nextState.seedTarget);

          if (nextState.mode !== lastUiMode) {
            lastUiMode = nextState.mode;
            setActivityMode(nextState.mode);
            setWalkingEnabled(nextState.walkingEnabled);
          }

          if (cameraResetRequestedRef.current) {
            const k = 1 - Math.exp(-5.5 * dt);
            camera.position.x = THREE.MathUtils.lerp(camera.position.x, HERO_CAMERA_POS.x, k);
            camera.position.y = THREE.MathUtils.lerp(camera.position.y, HERO_CAMERA_POS.y, k);
            camera.position.z = THREE.MathUtils.lerp(camera.position.z, HERO_CAMERA_POS.z, k);
            controls.target.x = THREE.MathUtils.lerp(controls.target.x, HERO_CAMERA_TARGET.x, k);
            controls.target.y = THREE.MathUtils.lerp(controls.target.y, HERO_CAMERA_TARGET.y, k);
            controls.target.z = THREE.MathUtils.lerp(controls.target.z, HERO_CAMERA_TARGET.z, k);
            if (
              Math.hypot(
                camera.position.x - HERO_CAMERA_POS.x,
                camera.position.y - HERO_CAMERA_POS.y,
                camera.position.z - HERO_CAMERA_POS.z
              ) < 0.02
            ) {
              cameraResetRequestedRef.current = false;
            }
          }

          controls.update();
          renderer.render(scene, camera);

          if (disposed) return;
          if (isSoftware) {
            scheduleAfterDraw(() => {
              rafId = requestAnimationFrame(tick);
            });
          } else {
            rafId = requestAnimationFrame(tick);
          }
        };

        // Initial render + wait for WebGL2/SwiftShader shader compile fence before marking ready
        const { pose: initialPose } = stepDoveSimulation(simRef.current, 0);
        sceneHandles.applyPose(initialPose, null);
        controls.update();
        renderer.render(scene, camera);

        const markReadyAfterFirstDraw = () => {
          if (disposed || !renderer || !controls) return;
          controls.update();
          renderer.render(scene, camera);
          setSceneReady(true);
          rafId = requestAnimationFrame(tick);
        };

        if (isSoftware) {
          scheduleAfterDraw(markReadyAfterFirstDraw);
        } else {
          markReadyAfterFirstDraw();
        }
      } catch (err) {
        if (!disposed) {
          setInitError(
            err instanceof Error ? err.message : 'Unable to initialize Laughing Dove 3D scene'
          );
        }
      }
    };

    void setup();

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
      controls?.dispose();
      sceneHandles?.dispose();
      if (renderer) {
        if (renderer.domElement.parentElement === container) {
          container.removeChild(renderer.domElement);
        }
        renderer.dispose();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const isFlying = activityMode === 'flying';

  return (
    <div
      className="animate-page-reveal relative h-screen w-screen overflow-hidden bg-[#3cb3ed] select-none"
      data-page="laughing-dove-3d"
      data-dove-mode={activityMode}
      data-scene-ready={sceneReady ? 'true' : 'false'}
    >
      {/* Dedicated Full-Viewport WebGPU Canvas Container */}
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Top-Left Editorial Plate Header (Codevember-inspired quiet corner framing) */}
      <header className="pointer-events-none fixed left-5 top-5 z-10 sm:left-8 sm:top-7">
        <div className="pointer-events-auto inline-flex flex-col border border-[#18181b]/14 bg-[#faf7f0]/95 px-4 py-3 shadow-[0_10px_28px_rgba(12,42,64,0.14)] sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={onBackToBook}
            className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#52525b] transition-colors hover:text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Book One</span>
          </button>

          <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a5b2c]">
            Plate I · Spilopelia senegalensis
          </p>
          <h1 className="mt-0.5 font-serif text-xl font-semibold leading-tight text-[#18181b] sm:text-2xl">
            The Laughing Dove
          </h1>
        </div>
      </header>

      {/* Collapsible Bottom Action Dock */}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-10 flex w-full max-w-[94vw] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          data-testid="toggle-dove-controls"
          aria-expanded={!controlsCollapsed}
          className="pointer-events-auto mb-2 inline-flex cursor-pointer items-center gap-1.5 border border-[#18181b]/15 bg-[#faf7f0]/95 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#3f3f46] shadow-sm transition-colors hover:bg-[#ffffff] hover:text-[#111111]"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <nav
            aria-label="Laughing Dove 3D interactions"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 border border-[#18181b]/15 bg-[#faf7f0]/95 p-2 shadow-[0_14px_36px_rgba(12,42,64,0.18)] sm:gap-2 sm:px-3 sm:py-2"
          >
            <button
              type="button"
              data-testid="dove-action-fly"
              disabled={isFlying}
              onClick={() => dispatchAction('fly')}
              className={`inline-flex cursor-pointer items-center gap-1.5 border px-3.5 py-2 text-xs font-medium tracking-[0.06em] transition-colors ${
                isFlying
                  ? 'cursor-not-allowed border-[#9a5b2c]/40 bg-[#9a5b2c]/15 text-[#7a441e]'
                  : 'border-[#18181b] bg-[#18181b] text-[#ffffff] hover:bg-[#9a5b2c] hover:border-[#9a5b2c]'
              }`}
            >
              <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isFlying ? 'In Flight…' : 'Fly Off'}</span>
            </button>

            <button
              type="button"
              data-testid="dove-action-walk"
              disabled={isFlying}
              onClick={() => dispatchAction('walkToggle')}
              aria-pressed={walkingEnabled}
              className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-2 text-xs font-medium tracking-[0.06em] transition-colors ${
                walkingEnabled
                  ? 'border-[#9a5b2c] bg-[#9a5b2c] text-[#ffffff]'
                  : 'border-[#18181b]/15 bg-[#ffffff] text-[#27272a] hover:border-[#18181b]/45'
              } disabled:opacity-50`}
            >
              <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{walkingEnabled ? 'Perch' : 'Walk'}</span>
            </button>

            <button
              type="button"
              data-testid="dove-action-ruffle"
              disabled={isFlying}
              onClick={() => dispatchAction('ruffle')}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#18181b]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium tracking-[0.06em] text-[#27272a] transition-colors hover:border-[#18181b]/45 disabled:opacity-50"
            >
              <Feather className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ruffle</span>
            </button>

            <button
              type="button"
              data-testid="dove-action-coo"
              disabled={isFlying}
              onClick={() => dispatchAction('bow')}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#18181b]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium tracking-[0.06em] text-[#27272a] transition-colors hover:border-[#18181b]/45 disabled:opacity-50"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coo &amp; Bow</span>
            </button>

            <button
              type="button"
              data-testid="dove-action-seed"
              disabled={isFlying}
              onClick={() => dispatchAction('seed')}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#18181b]/15 bg-[#ffffff] px-3 py-2 text-xs font-medium tracking-[0.06em] text-[#27272a] transition-colors hover:border-[#18181b]/45 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Drop Seed</span>
            </button>

            <button
              type="button"
              data-testid="dove-action-reset"
              onClick={handleResetView}
              aria-label="Reset camera view"
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#18181b]/15 bg-[#ffffff] px-2.5 py-2 text-xs font-medium text-[#52525b] transition-colors hover:border-[#18181b]/45 hover:text-[#111111]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Reset View</span>
            </button>
          </nav>
        )}
      </div>

      {/* Graceful Error Fallback */}
      {initError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#3cb3ed] p-8">
          <div className="max-w-md border border-[#18181b]/15 bg-[#faf7f0] p-6 text-center shadow-lg">
            <h2 className="font-serif text-2xl font-semibold text-[#18181b]">
              3D Specimen Unavailable
            </h2>
            <p className="mt-2 text-sm text-[#52525b]">{initError}</p>
            <button
              type="button"
              onClick={onBackToBook}
              className="mt-4 cursor-pointer border border-[#18181b] bg-[#18181b] px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#ffffff]"
            >
              Return to Book One
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
