import * as THREE from 'three/webgpu';

export interface DoveTextureSet {
  bodyColorMap: THREE.CanvasTexture;
  bodyBumpMap: THREE.CanvasTexture;
  headColorMap: THREE.CanvasTexture;
  wingColorMap: THREE.CanvasTexture;
  wingBumpMap: THREE.CanvasTexture;
  tailColorMap: THREE.CanvasTexture;
  rockColorMap: THREE.CanvasTexture;
  rockBumpMap: THREE.CanvasTexture;
  skyBackdropMap: THREE.CanvasTexture;
  envMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural textures');
  }
  return [canvas, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.ClampToEdgeWrapping : THREE.ClampToEdgeWrapping;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = Math.max(1, Math.min(anisotropy, 8));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates body plumage (vinous lilac-pink breast, buffy-cream undertail,
 * copper-cinnamon mottled mantle, slate-blue rump, and subtle chequered copper/black foreneck collar)
 * matching both Laughing_Dove_3D_89d65c2f.png and Spilopelia senegalensis anatomy.
 */
function buildBodyTextures(anisotropy: number) {
  const W = 512;
  const H = 512;
  const [colCanvas, ctx] = createCanvas(W, H);
  const [bumpCanvas, bCtx] = createCanvas(W, H);
  const rand = seededRand(4021);

  // Base vertical gradient (y=0 chest/neck v=1 -> y=H rump v=0)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#d99fb0'); // Upper chest / neck transition
  grad.addColorStop(0.35, '#cf8f8e'); // Warm vinous breast
  grad.addColorStop(0.7, '#ba8182'); // Mid flanks
  grad.addColorStop(1.0, '#6a728d'); // Cool blue-grey rump
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Ventral belly cream-buffy wash around u=0 & u=1 (lower underside)
  for (const cx of [0, W]) {
    const bellyGrad = ctx.createRadialGradient(cx, H * 0.72, 10, cx, H * 0.72, W * 0.25);
    bellyGrad.addColorStop(0, 'rgba(232, 212, 206, 0.96)');
    bellyGrad.addColorStop(0.55, 'rgba(218, 178, 174, 0.72)');
    bellyGrad.addColorStop(1, 'rgba(206, 142, 139, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.fillRect(0, 0, W, H);
  }

  // Dorsal mantle warm terracotta/cinnamon cloak centered at u=0.5
  const mantleGrad = ctx.createRadialGradient(W * 0.5, H * 0.34, 18, W * 0.5, H * 0.36, W * 0.34);
  mantleGrad.addColorStop(0, 'rgba(208, 130, 104, 0.98)');
  mantleGrad.addColorStop(0.62, 'rgba(190, 112, 88, 0.9)');
  mantleGrad.addColorStop(1, 'rgba(190, 112, 88, 0)');
  ctx.fillStyle = mantleGrad;
  ctx.fillRect(0, 0, W, H * 0.85);

  // Dorsal lower back / rump cool slate blue-grey centered at u=0.5 near tail
  const rumpGrad = ctx.createRadialGradient(W * 0.5, H * 0.84, 12, W * 0.5, H * 0.82, W * 0.32);
  rumpGrad.addColorStop(0, 'rgba(104, 114, 148, 0.96)');
  rumpGrad.addColorStop(0.62, 'rgba(122, 132, 160, 0.72)');
  rumpGrad.addColorStop(1, 'rgba(122, 132, 160, 0)');
  ctx.fillStyle = rumpGrad;
  ctx.fillRect(0, H * 0.45, W, H * 0.55);

  // Painterly scalloped plumage dabs across mantle and breast + subtle bump scales
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 680; i++) {
    const u = rand();
    const v = rand();
    const px = u * W;
    const py = v * H;
    const distFromDorsal = Math.abs(u - 0.5);
    const rx = 9 + rand() * 15;
    const ry = 11 + rand() * 18;

    if (distFromDorsal < 0.28 && v < 0.68) {
      ctx.fillStyle =
        rand() > 0.25
          ? `rgba(${192 + Math.floor(rand() * 34)}, ${114 + Math.floor(rand() * 32)}, ${90 + Math.floor(rand() * 24)}, ${0.26 + rand() * 0.3})`
          : `rgba(114, 124, 152, ${0.24 + rand() * 0.25})`;
    } else if (distFromDorsal > 0.28 && v < 0.62) {
      ctx.fillStyle = `rgba(${212 + Math.floor(rand() * 22)}, ${152 + Math.floor(rand() * 20)}, ${164 + Math.floor(rand() * 18)}, 0.28)`;
    } else {
      ctx.fillStyle = 'rgba(145, 138, 154, 0.14)';
    }

    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = `rgba(${118 + Math.floor(rand() * 44)}, ${118 + Math.floor(rand() * 44)}, ${118 + Math.floor(rand() * 44)}, 0.3)`;
    bCtx.beginPath();
    bCtx.ellipse(px, py, rx * 0.85, ry * 0.9, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Refined speckled copper-and-slate foreneck necklace (upper front chest y = 26..86)
  for (let row = 0; row < 4; row++) {
    const py = 28 + row * 14;
    for (let col = 0; col < 12; col++) {
      const sideBias = col < 6 ? col * 0.032 : 1 - (col - 6) * 0.032;
      const px = ((sideBias + (row % 2) * 0.015) % 1) * W;
      ctx.fillStyle = 'rgba(42, 30, 32, 0.62)';
      ctx.beginPath();
      ctx.ellipse(px, py, 4.4, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(206, 126, 82, 0.82)';
      ctx.beginPath();
      ctx.ellipse(px, py + 2.2, 4.2, 2.5, 0, 0, Math.PI);
      ctx.fill();
    }
  }

  return {
    bodyColorMap: makeTexture(colCanvas, true, anisotropy),
    bodyBumpMap: makeTexture(bumpCanvas, false, anisotropy),
  };
}

/**
 * Head & neck watercolor lilac-pink texture with subtle dappled paper grain.
 */
function buildHeadTexture(anisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [canvas, ctx] = createCanvas(W, H);
  const rand = seededRand(8102);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#dfadc0'); // Crown soft lilac-pink
  grad.addColorStop(0.55, '#d79bb0'); // Cheek / nape
  grad.addColorStop(1.0, '#d59aa8'); // Seamless neck-chest collar transition
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 240; i++) {
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(238, 198, 212, ${0.14 + rand() * 0.16})`
        : `rgba(182, 122, 138, ${0.1 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(rand() * W, rand() * H, 6 + rand() * 12, 6 + rand() * 12, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeTexture(canvas, true, anisotropy);
}

/**
 * Wing covert & primary flight feather texture:
 * warm rufous inner coverts -> slate blue-grey outer coverts -> dark slate-indigo feather vanes.
 */
function buildWingTextures(anisotropy: number) {
  const W = 512;
  const H = 256;
  const [canvas, ctx] = createCanvas(W, H);
  const [bCanvas, bCtx] = createCanvas(W, H);
  const rand = seededRand(5309);

  // Along feather length (v=1 -> y=0 base/coverts to v=0 -> y=H tip primaries)
  const wingGrad = ctx.createLinearGradient(0, 0, 0, H);
  wingGrad.addColorStop(0.0, '#c87e64'); // Rufous-cinnamon upper covert shoulder
  wingGrad.addColorStop(0.38, '#a67b80'); // Warm dusty lilac covert transition
  wingGrad.addColorStop(0.58, '#6a7491'); // Cool slate-blue lower wing coverts
  wingGrad.addColorStop(0.8, '#4e4752'); // Dark slate secondaries/primaries
  wingGrad.addColorStop(1.0, '#363038'); // Deep primary wingtips
  ctx.fillStyle = wingGrad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, W, H);

  // Longitudinal feather barb shafts & delicate cream outer edge
  for (let f = 0; f < 18; f++) {
    const xBase = (f / 17) * W;
    ctx.strokeStyle = 'rgba(34, 28, 36, 0.36)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(xBase, 0);
    ctx.lineTo(xBase + 8, H);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(210, 210, 210, 0.45)';
    bCtx.lineWidth = 2.2;
    bCtx.beginPath();
    bCtx.moveTo(xBase, 0);
    bCtx.lineTo(xBase + 8, H);
    bCtx.stroke();
  }

  // Mottled watercolor dabs on upper coverts
  for (let i = 0; i < 160; i++) {
    const px = rand() * W;
    const py = rand() * H * 0.68;
    ctx.fillStyle =
      py < H * 0.38
        ? `rgba(216, 146, 118, ${0.18 + rand() * 0.24})`
        : `rgba(112, 124, 156, ${0.18 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(px, py, 10 + rand() * 16, 6 + rand() * 10, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle pale wing-edge rim highlight matching Laughing_Dove_3D_89d65c2f.png
  ctx.fillStyle = 'rgba(232, 224, 224, 0.45)';
  ctx.fillRect(W - 14, H * 0.35, 14, H * 0.58);

  return {
    wingColorMap: makeTexture(canvas, true, anisotropy),
    wingBumpMap: makeTexture(bCanvas, false, anisotropy),
  };
}

/**
 * Tail feather texture: dusty mauve-plum & slate central rectrices with crisp white outer tips.
 */
function buildTailTexture(anisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [canvas, ctx] = createCanvas(W, H);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#726b80'); // Rump base blue-slate
  grad.addColorStop(0.55, '#7a6370'); // Dusty mauve-slate tail
  grad.addColorStop(1.0, '#5a4a54'); // Tapered tail tip
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle longitudinal feather quill streaks
  for (let i = 0; i < 9; i++) {
    const x = (i / 8) * W;
    ctx.strokeStyle = 'rgba(34, 26, 32, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Clean white outer margins on extreme left & right UVs (outer rectrices only)
  for (const edgeX of [0, W - 26]) {
    const whiteGrad = ctx.createLinearGradient(0, H * 0.38, 0, H);
    whiteGrad.addColorStop(0, 'rgba(246, 245, 242, 0)');
    whiteGrad.addColorStop(0.4, 'rgba(246, 245, 242, 0.88)');
    whiteGrad.addColorStop(1, 'rgba(252, 251, 248, 0.96)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(edgeX, H * 0.38, 26, H * 0.62);
  }

  return makeTexture(canvas, true, anisotropy);
}

/**
 * Crisp granite/sandstone texture with diagonal stratified woodcut ink hatch marks
 * and angular mineral highlights matching Laughing_Dove_3D_89d65c2f.png (zero bullseye rings).
 */
function buildRockTextures(anisotropy: number) {
  const W = 512;
  const H = 512;
  const [canvas, ctx] = createCanvas(W, H);
  const [bCanvas, bCtx] = createCanvas(W, H);
  const rand = seededRand(9104);

  ctx.fillStyle = '#7e8286';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Broad soft granite tonal clouds & warm/cool mineral variations
  for (let i = 0; i < 240; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const rx = 20 + rand() * 54;
    const ry = 14 + rand() * 38;
    const angle = (rand() - 0.5) * Math.PI;
    const shadeRoll = rand();
    const col =
      shadeRoll > 0.65
        ? `rgba(168, 172, 175, ${0.14 + rand() * 0.14})`
        : shadeRoll > 0.3
          ? `rgba(108, 112, 116, ${0.14 + rand() * 0.14})`
          : `rgba(72, 75, 79, ${0.15 + rand() * 0.14})`;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bCtx.save();
    bCtx.translate(px, py);
    bCtx.rotate(angle);
    const bVal = shadeRoll > 0.6 ? 175 : shadeRoll > 0.3 ? 128 : 82;
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.22)`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  // Fine mineral quartz & dark mica speckles
  for (let i = 0; i < 2800; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const r = 0.8 + rand() * 2.2;
    const bright = rand() > 0.52;
    ctx.fillStyle = bright
      ? `rgba(205, 208, 210, ${0.16 + rand() * 0.22})`
      : `rgba(48, 50, 54, ${0.18 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = bright ? 190 : 70;
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.26)`;
    bCtx.beginPath();
    bCtx.arc(px, py, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Soft weathered strata hairline cracks
  ctx.strokeStyle = 'rgba(46, 48, 52, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 90; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const len = 18 + rand() * 44;
    const a = -0.35 + (rand() - 0.5) * 0.4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(
      px + Math.cos(a) * len * 0.5 + (rand() - 0.5) * 8,
      py + Math.sin(a) * len * 0.5 + (rand() - 0.5) * 8,
      px + Math.cos(a) * len,
      py + Math.sin(a) * len
    );
    ctx.stroke();
  }

  return {
    rockColorMap: makeTexture(canvas, true, anisotropy, true),
    rockBumpMap: makeTexture(bCanvas, false, anisotropy, true),
  };
}

/**
 * Textured cerulean watercolor paper backdrop + equirectangular lighting reflection map.
 */
function buildSkyAndEnvTextures(anisotropy: number) {
  const W = 512;
  const H = 512;
  const [skyCanvas, sCtx] = createCanvas(W, H);
  const rand = seededRand(2219);

  const skyGrad = sCtx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0.0, '#2aa7e7');
  skyGrad.addColorStop(0.55, '#3cb5ef');
  skyGrad.addColorStop(1.0, '#62c8f5');
  sCtx.fillStyle = skyGrad;
  sCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 1800; i++) {
    sCtx.fillStyle =
      rand() > 0.5 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(18, 118, 180, 0.045)';
    sCtx.fillRect(rand() * W, rand() * H, 2 + rand() * 5, 1.5 + rand() * 3);
  }
  const skyBackdropMap = makeTexture(skyCanvas, true, anisotropy);

  const [envCanvas, eCtx] = createCanvas(256, 128);
  const envGrad = eCtx.createLinearGradient(0, 0, 0, 128);
  envGrad.addColorStop(0.0, '#e8f6ff');
  envGrad.addColorStop(0.45, '#72c8f2');
  envGrad.addColorStop(0.55, '#b6b0a6');
  envGrad.addColorStop(1.0, '#686b6e');
  eCtx.fillStyle = envGrad;
  eCtx.fillRect(0, 0, 256, 128);

  const sunSpot = eCtx.createRadialGradient(84, 34, 2, 84, 34, 26);
  sunSpot.addColorStop(0, 'rgba(255, 252, 240, 1)');
  sunSpot.addColorStop(1, 'rgba(255, 252, 240, 0)');
  eCtx.fillStyle = sunSpot;
  eCtx.fillRect(50, 4, 70, 65);

  const envMap = new THREE.CanvasTexture(envCanvas);
  envMap.colorSpace = THREE.SRGBColorSpace;
  envMap.mapping = THREE.EquirectangularReflectionMapping;
  envMap.needsUpdate = true;

  return { skyBackdropMap, envMap };
}

export function createLaughingDoveTextures(anisotropy = 4): DoveTextureSet {
  const { bodyColorMap, bodyBumpMap } = buildBodyTextures(anisotropy);
  const headColorMap = buildHeadTexture(anisotropy);
  const { wingColorMap, wingBumpMap } = buildWingTextures(anisotropy);
  const tailColorMap = buildTailTexture(anisotropy);
  const { rockColorMap, rockBumpMap } = buildRockTextures(anisotropy);
  const { skyBackdropMap, envMap } = buildSkyAndEnvTextures(anisotropy);

  return {
    bodyColorMap,
    bodyBumpMap,
    headColorMap,
    wingColorMap,
    wingBumpMap,
    tailColorMap,
    rockColorMap,
    rockBumpMap,
    skyBackdropMap,
    envMap,
    dispose: () => {
      bodyColorMap.dispose();
      bodyBumpMap.dispose();
      headColorMap.dispose();
      wingColorMap.dispose();
      wingBumpMap.dispose();
      tailColorMap.dispose();
      rockColorMap.dispose();
      rockBumpMap.dispose();
      skyBackdropMap.dispose();
      envMap.dispose();
    },
  };
}
