import * as THREE from 'three';

const TILE_SIZE = 3.8;
const FENCE_BAY_LEN = 3.2;
const GRASS_Z_HALF = 26.0;
const GRASS_Z_SPAN = GRASS_Z_HALF * 2.0;

/**
 * Deterministic PRNG for consistent natural placement.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Periodic 2D value noise (tiles seamlessly modulo period).
 */
function createPeriodicNoise(seed, period) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  const sample = (ix, iy) => {
    const wx = ((ix % period) + period) % period;
    const wy = ((iy % period) + period) % period;
    return grid[wy * period + wx];
  };
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = sample(ix, iy);
    const n10 = sample(ix + 1, iy);
    const n01 = sample(ix, iy + 1);
    const n11 = sample(ix + 1, iy + 1);
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

/**
 * High-resolution (1024x1024) seamlessly tileable pasture/bridle-path albedo, bump, and roughness textures.
 */
function createMeadowTextures(maxAnisotropy) {
  const size = 1024;
  const baseSize = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = baseSize;
  roughCanvas.height = baseSize;
  const roughCtx = roughCanvas.getContext('2d');

  const baseColorCanvas = document.createElement('canvas');
  baseColorCanvas.width = baseSize;
  baseColorCanvas.height = baseSize;
  const baseColorCtx = baseColorCanvas.getContext('2d');

  const baseBumpCanvas = document.createElement('canvas');
  baseBumpCanvas.width = baseSize;
  baseBumpCanvas.height = baseSize;
  const baseBumpCtx = baseBumpCanvas.getContext('2d');

  const n1 = createPeriodicNoise(101, 6);
  const n2 = createPeriodicNoise(202, 14);
  const n3 = createPeriodicNoise(303, 32);
  const n4 = createPeriodicNoise(404, 64);
  const nSoil = createPeriodicNoise(505, 8);
  const nClover = createPeriodicNoise(606, 18);

  const colorImg = baseColorCtx.createImageData(baseSize, baseSize);
  const bumpImg = baseBumpCtx.createImageData(baseSize, baseSize);
  const roughImg = roughCtx.createImageData(baseSize, baseSize);

  for (let y = 0; y < baseSize; y++) {
    const v = y / baseSize;
    for (let x = 0; x < baseSize; x++) {
      const u = x / baseSize;
      const idx = (y * baseSize + x) * 4;

      const fbm =
        n1(u, v) * 0.42 +
        n2(u, v) * 0.28 +
        n3(u, v) * 0.19 +
        n4(u, v) * 0.11;
      const soilPatch = Math.max(0, Math.min(1, (nSoil(u, v) - 0.43) * 2.5));
      const cloverPatch = Math.max(0, Math.min(1, (nClover(u, v) - 0.56) * 2.8));
      const micro = n4(u, v);

      // Rich natural pasture olive/emerald greens with subtle clover richness
      let grassR = 68 + fbm * 46 + micro * 14 - cloverPatch * 10;
      let grassG = 86 + fbm * 54 + micro * 16 + cloverPatch * 12;
      let grassB = 42 + fbm * 22 + micro * 9 - cloverPatch * 4;

      // Warm loamy soil & worn turf pockets
      const earthR = 114 + fbm * 36 + micro * 16;
      const earthG = 95 + fbm * 29 + micro * 12;
      const earthB = 67 + fbm * 20 + micro * 9;

      const mixAmt = soilPatch * 0.48;
      colorImg.data[idx] = Math.min(255, Math.max(0, grassR * (1 - mixAmt) + earthR * mixAmt));
      colorImg.data[idx + 1] = Math.min(255, Math.max(0, grassG * (1 - mixAmt) + earthG * mixAmt));
      colorImg.data[idx + 2] = Math.min(255, Math.max(0, grassB * (1 - mixAmt) + earthB * mixAmt));
      colorImg.data[idx + 3] = 255;

      const bumpVal = Math.floor(Math.min(255, Math.max(0, (fbm * 0.58 + micro * 0.42) * 255)));
      bumpImg.data[idx] = bumpVal;
      bumpImg.data[idx + 1] = bumpVal;
      bumpImg.data[idx + 2] = bumpVal;
      bumpImg.data[idx + 3] = 255;

      // Matte organic pasture roughness (0.84 - 0.97)
      const roughVal = Math.floor(214 + (1 - fbm * 0.5) * 34);
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  baseColorCtx.putImageData(colorImg, 0, 0);
  baseBumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  colorCtx.imageSmoothingEnabled = true;
  colorCtx.imageSmoothingQuality = 'high';
  colorCtx.drawImage(baseColorCanvas, 0, 0, size, size);

  bumpCtx.imageSmoothingEnabled = true;
  bumpCtx.imageSmoothingQuality = 'high';
  bumpCtx.drawImage(baseBumpCanvas, 0, 0, size, size);

  // High-frequency crisp wrapped botanical grass blades, dry chaff, and clover flecks at 1024x1024
  const rand = mulberry32(9911);
  colorCtx.lineCap = 'round';
  bumpCtx.lineCap = 'round';

  for (let i = 0; i < 14000; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const len = 4 + rand() * 13;
    const angle = (rand() - 0.5) * Math.PI * 1.4 - Math.PI * 0.5;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const roll = rand();

    let strokeColor;
    let bumpStroke;
    if (roll < 0.21) {
      // Sun-bleached golden dry grass chaff
      strokeColor = `rgba(${162 + Math.floor(rand() * 34)}, ${142 + Math.floor(rand() * 28)}, ${84 + Math.floor(rand() * 24)}, ${0.24 + rand() * 0.28})`;
      bumpStroke = 'rgba(225,225,225,0.28)';
    } else if (roll < 0.54) {
      // Deep shadowed pasture turf blade
      strokeColor = `rgba(${40 + Math.floor(rand() * 22)}, ${58 + Math.floor(rand() * 26)}, ${24 + Math.floor(rand() * 14)}, ${0.26 + rand() * 0.28})`;
      bumpStroke = 'rgba(68,68,68,0.32)';
    } else if (roll < 0.88) {
      // Mid-tone olive/meadow grass blade
      strokeColor = `rgba(${86 + Math.floor(rand() * 36)}, ${110 + Math.floor(rand() * 40)}, ${48 + Math.floor(rand() * 22)}, ${0.25 + rand() * 0.30})`;
      bumpStroke = 'rgba(205,205,205,0.26)';
    } else {
      // Fresh sunlit spring shoot
      strokeColor = `rgba(${122 + Math.floor(rand() * 34)}, ${142 + Math.floor(rand() * 34)}, ${64 + Math.floor(rand() * 22)}, ${0.22 + rand() * 0.24})`;
      bumpStroke = 'rgba(235,235,235,0.30)';
    }

    const lw = 0.8 + rand() * 1.4;
    colorCtx.strokeStyle = strokeColor;
    colorCtx.lineWidth = lw;
    bumpCtx.strokeStyle = bumpStroke;
    bumpCtx.lineWidth = lw;

    const nearBorder = px < 18 || px > size - 18 || py < 18 || py > size - 18;
    if (!nearBorder) {
      colorCtx.beginPath();
      colorCtx.moveTo(px, py);
      colorCtx.lineTo(px + dx, py + dy);
      colorCtx.stroke();

      bumpCtx.beginPath();
      bumpCtx.moveTo(px, py);
      bumpCtx.lineTo(px + dx, py + dy);
      bumpCtx.stroke();
    } else {
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const sx = px + ox * size;
          const sy = py + oy * size;
          if (sx < -20 || sx > size + 20 || sy < -20 || sy > size + 20) continue;
          colorCtx.beginPath();
          colorCtx.moveTo(sx, sy);
          colorCtx.lineTo(sx + dx, sy + dy);
          colorCtx.stroke();

          bumpCtx.beginPath();
          bumpCtx.moveTo(sx, sy);
          bumpCtx.lineTo(sx + dx, sy + dy);
          bumpCtx.stroke();
        }
      }
    }
  }

  // Fine soil grit, tiny damp clods, and subtle scattered meadow clover/pebbles
  for (let i = 0; i < 2200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const r = 0.9 + rand() * 2.3;
    const isDarkClod = rand() < 0.45;
    if (isDarkClod) {
      const tone = 56 + Math.floor(rand() * 34);
      colorCtx.fillStyle = `rgba(${tone + 14}, ${tone + 5}, ${tone - 8}, ${0.25 + rand() * 0.24})`;
      bumpCtx.fillStyle = 'rgba(72,72,72,0.34)';
    } else {
      const tone = 112 + Math.floor(rand() * 48);
      colorCtx.fillStyle = `rgba(${tone + 16}, ${tone + 6}, ${tone - 12}, ${0.24 + rand() * 0.24})`;
      bumpCtx.fillStyle = 'rgba(218,218,218,0.30)';
    }
    colorCtx.beginPath();
    colorCtx.arc(px, py, r, 0, Math.PI * 2);
    colorCtx.fill();

    bumpCtx.beginPath();
    bumpCtx.arc(px, py, r, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  const configure = (canvas, isSRGB) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(colorCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false),
  };
}

/**
 * Weathered rustic timber texture for the paddock post-and-rail fence.
 */
function createWoodTexture(maxAnisotropy) {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#7a6047';
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(4321);
  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.11) * 10 + Math.sin(y * 0.37) * 5;
    const shade = Math.floor(wave + (rand() - 0.5) * 16);
    const r = Math.min(255, Math.max(0, 124 + shade));
    const g = Math.min(255, Math.max(0, 98 + shade * 0.82));
    const b = Math.min(255, Math.max(0, 72 + shade * 0.65));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, w, 1);
  }

  for (let i = 0; i < 240; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 25 + rand() * 110;
    const dark = rand() < 0.6;
    ctx.fillStyle = dark
      ? `rgba(48, 35, 24, ${0.15 + rand() * 0.22})`
      : `rgba(176, 152, 124, ${0.12 + rand() * 0.16})`;
    ctx.fillRect(x, y, len, 1 + rand() * 1.4);
  }

  for (let i = 0; i < 4; i++) {
    const kx = 24 + rand() * (w - 48);
    const ky = 20 + rand() * (h - 40);
    const rx = 6 + rand() * 9;
    const ry = 3 + rand() * 4;
    const grad = ctx.createRadialGradient(kx, ky, 1, kx, ky, rx);
    grad.addColorStop(0, 'rgba(42, 28, 18, 0.72)');
    grad.addColorStop(0.65, 'rgba(66, 48, 32, 0.35)');
    grad.addColorStop(1, 'rgba(110, 86, 62, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seamless infinity-cove studio floor texture with soft central pool of light
 * and feathered outer alpha fade so there is zero hard horizon seam.
 */
function createStudioFloorTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const cx = size * 0.5;
  // Subtle warm-neutral gallery stone calibrated for ACES + studio lights
  const grad = ctx.createRadialGradient(cx, cx, size * 0.01, cx, cx, size * 0.5);
  grad.addColorStop(0.0, '#bdb9b1');
  grad.addColorStop(0.22, '#b3afa7');
  grad.addColorStop(0.55, '#a8a49c');
  grad.addColorStop(1.0, '#9e9a92');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const rand = mulberry32(777);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 3.5;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Smooth radial alpha feather: solid under horse & shadow, dissolving seamlessly into cyclorama cove
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d');
  const aGrad = aCtx.createRadialGradient(cx, cx, size * 0.14, cx, cx, size * 0.5);
  aGrad.addColorStop(0.0, '#ffffff');
  aGrad.addColorStop(0.32, '#f5f5f5');
  aGrad.addColorStop(0.62, '#999999');
  aGrad.addColorStop(0.84, '#2a2a2a');
  aGrad.addColorStop(1.0, '#000000');
  aCtx.fillStyle = aGrad;
  aCtx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.needsUpdate = true;

  return { map, alphaMap };
}

/**
 * Soft multi-lobed radial puff texture for earthy hoof dust clouds.
 */
function createDustTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 0.50, y: 0.50, r: 0.44, a: 0.72 },
    { x: 0.36, y: 0.46, r: 0.30, a: 0.50 },
    { x: 0.64, y: 0.45, r: 0.28, a: 0.46 },
    { x: 0.48, y: 0.62, r: 0.29, a: 0.44 },
    { x: 0.53, y: 0.35, r: 0.26, a: 0.38 },
  ];

  for (const lobe of lobes) {
    const gx = lobe.x * size;
    const gy = lobe.y * size;
    const gr = lobe.r * size;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    grad.addColorStop(0.0, `rgba(255, 255, 255, ${lobe.a})`);
    grad.addColorStop(0.42, `rgba(255, 255, 255, ${lobe.a * 0.52})`);
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lighting & atmosphere preset definitions.
 */
const PRESETS = {
  golden: {
    sunPos: new THREE.Vector3(7.6, 4.1, 5.8),
    keyColor: 0xffc07a,
    keyIntensity: 3.35,
    hemiSky: 0x7ba4d8,
    hemiGround: 0x674e32,
    hemiIntensity: 0.74,
    rimPos: new THREE.Vector3(-6.4, 3.8, -5.6),
    rimColor: 0xffd194,
    rimIntensity: 1.42,
    fillPos: new THREE.Vector3(-5.2, 3.1, 4.2),
    fillColor: 0x8db5e2,
    fillIntensity: 0.52,
    fogColor: 0xddb68a,
    fogNear: 24,
    fogFar: 94,
    envIntensity: 0.9,
    exposure: 1.06,
    sky: {
      zenith: new THREE.Color(0x28548c),
      midSky: new THREE.Color(0x7499be),
      horizon: new THREE.Color(0xddb68a),
      ground: new THREE.Color(0x7c6345),
      sunColor: new THREE.Color(0xfff1d0),
      sunGlow: new THREE.Color(0xffb568),
      sunIntensity: 1.15,
      cloudOpacity: 0.38,
      cloudColor: new THREE.Color(0xffe1ba),
      cloudShadow: new THREE.Color(0x93848e),
      studioMode: 0.0,
    },
    dustColor: new THREE.Color(0xdfb98a),
    dustOpacity: 0.84,
    groundTint: new THREE.Color(0xede1cb),
    grassTint: new THREE.Color(0xdcd0b2),
    hillNearColor: new THREE.Color(0x6e754d),
    hillFarColor: new THREE.Color(0xa6937a),
    treeFoliageTint: new THREE.Color(0x5d6941),
    isStudio: false,
  },
  daylight: {
    sunPos: new THREE.Vector3(6.2, 10.6, 5.4),
    keyColor: 0xfff8eb,
    keyIntensity: 3.45,
    hemiSky: 0x90c8f8,
    hemiGround: 0x586b3f,
    hemiIntensity: 0.88,
    rimPos: new THREE.Vector3(-6.0, 5.8, -5.2),
    rimColor: 0xeaf4ff,
    rimIntensity: 0.92,
    fillPos: new THREE.Vector3(-5.0, 4.2, 4.4),
    fillColor: 0xaad0f5,
    fillIntensity: 0.56,
    fogColor: 0xcfe2f2,
    fogNear: 28,
    fogFar: 106,
    envIntensity: 0.98,
    exposure: 1.04,
    sky: {
      zenith: new THREE.Color(0x2e75c6),
      midSky: new THREE.Color(0x78b4ea),
      horizon: new THREE.Color(0xcfe2f2),
      ground: new THREE.Color(0x687b4c),
      sunColor: new THREE.Color(0xffffff),
      sunGlow: new THREE.Color(0xfff4d8),
      sunIntensity: 0.95,
      cloudOpacity: 0.44,
      cloudColor: new THREE.Color(0xffffff),
      cloudShadow: new THREE.Color(0xaec4db),
      studioMode: 0.0,
    },
    dustColor: new THREE.Color(0xd0c0a2),
    dustOpacity: 0.72,
    groundTint: new THREE.Color(0xedf4e4),
    grassTint: new THREE.Color(0xd7e6c6),
    hillNearColor: new THREE.Color(0x627c4d),
    hillFarColor: new THREE.Color(0x96b0c0),
    treeFoliageTint: new THREE.Color(0x4f6d3e),
    isStudio: false,
  },
  studio: {
    sunPos: new THREE.Vector3(4.8, 6.6, 5.2),
    keyColor: 0xfff8f0,
    keyIntensity: 2.75,
    hemiSky: 0xf4f2ee,
    hemiGround: 0x76726c,
    hemiIntensity: 0.72,
    rimPos: new THREE.Vector3(-5.0, 4.6, -5.8),
    rimColor: 0xe6f0ff,
    rimIntensity: 1.45,
    fillPos: new THREE.Vector3(-5.5, 3.2, 3.8),
    fillColor: 0xdce6f4,
    fillIntensity: 0.68,
    fogColor: 0xc2beb6,
    fogNear: 18,
    fogFar: 52,
    envIntensity: 0.92,
    exposure: 1.04,
    sky: {
      zenith: new THREE.Color(0xd4d0c8),
      midSky: new THREE.Color(0xc8c4bc),
      horizon: new THREE.Color(0xc2beb6),
      ground: new THREE.Color(0xb8b4ac),
      sunColor: new THREE.Color(0xffffff),
      sunGlow: new THREE.Color(0xeae6df),
      sunIntensity: 0.0,
      cloudOpacity: 0.0,
      cloudColor: new THREE.Color(0xffffff),
      cloudShadow: new THREE.Color(0xcac6be),
      studioMode: 1.0,
    },
    dustColor: new THREE.Color(0xc4beb4),
    dustOpacity: 0.28,
    groundTint: new THREE.Color(0xffffff),
    grassTint: new THREE.Color(0xffffff),
    hillNearColor: new THREE.Color(0x6e754d),
    hillFarColor: new THREE.Color(0xa6937a),
    treeFoliageTint: new THREE.Color(0x5d6941),
    isStudio: true,
  },
};

/**
 * Procedural PMREM environment map tailored per lighting preset so wet eyes
 * and glossy equine coats get realistic sky/sun or softbox catchlights.
 */
function buildPresetEnvMap(pmremGenerator, presetKey) {
  const cfg = PRESETS[presetKey];
  const envScene = new THREE.Scene();
  const disposables = [];

  if (cfg.isStudio) {
    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x9b968e,
      side: THREE.BackSide,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));
    disposables.push(domeGeo, domeMat);

    const addSoftbox = (w, h, pos, lookAt, color, intensity) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const col = new THREE.Color(color).multiplyScalar(intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.lookAt(lookAt);
      envScene.add(mesh);
      disposables.push(geo, mat);
    };

    const origin = new THREE.Vector3(0, 0, 0);
    addSoftbox(12, 12, new THREE.Vector3(0, 9.5, 0), origin, 0xfbf9f5, 2.2);
    addSoftbox(6.5, 5.0, new THREE.Vector3(7.5, 5.2, 6.8), origin, 0xfff4e6, 3.2);
    addSoftbox(8.0, 3.5, new THREE.Vector3(-7.0, 5.0, -7.2), origin, 0xdceaff, 2.5);
    addSoftbox(7.0, 5.0, new THREE.Vector3(-7.8, 3.2, 5.0), origin, 0xe4ebf5, 1.5);
    addSoftbox(22, 22, new THREE.Vector3(0, -6, 0), origin, 0x86827a, 0.9);
  } else {
    const domeGeo = new THREE.SphereGeometry(24, 32, 20);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: cfg.sky.zenith.clone() },
        uMid: { value: cfg.sky.midSky.clone() },
        uHorizon: { value: cfg.sky.horizon.clone() },
        uGround: { value: cfg.sky.ground.clone() },
        uSunDir: { value: cfg.sunPos.clone().normalize() },
        uSunColor: { value: cfg.sky.sunColor.clone() },
        uSunGlow: { value: cfg.sky.sunGlow.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSunGlow;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col;
          if (d.y >= 0.0) {
            float t1 = pow(d.y, 0.45);
            float t2 = pow(d.y, 1.15);
            col = mix(uHorizon, uMid, t1);
            col = mix(col, uZenith, t2);
          } else {
            col = mix(uHorizon * 0.85, uGround, smoothstep(0.0, -0.35, d.y));
          }
          float sunDot = max(dot(d, uSunDir), 0.0);
          col += uSunGlow * pow(sunDot, 8.0) * 0.65;
          col += uSunColor * pow(sunDot, 96.0) * 4.5;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));
    disposables.push(domeGeo, domeMat);

    const sunDir = cfg.sunPos.clone().normalize();
    const sunGeo = new THREE.CircleGeometry(2.1, 20);
    const sunCol = cfg.sky.sunColor.clone().multiplyScalar(6.0);
    const sunMat = new THREE.MeshBasicMaterial({ color: sunCol, side: THREE.DoubleSide });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.copy(sunDir).multiplyScalar(18);
    sunDisc.lookAt(0, 0, 0);
    envScene.add(sunDisc);
    disposables.push(sunGeo, sunMat);
  }

  const renderTarget = pmremGenerator.fromScene(envScene, 0.03);
  for (const item of disposables) {
    item.dispose();
  }
  return renderTarget;
}

/**
 * Atmospheric sky dome shader with proper ACES tone mapping + sRGB output encoding
 * so horizon fog and studio infinity cyclorama blend seamlessly with zero visible edge.
 */
function createSkyDome() {
  const geo = new THREE.SphereGeometry(138, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
    uniforms: {
      uZenithColor: { value: new THREE.Color() },
      uMidSkyColor: { value: new THREE.Color() },
      uHorizonColor: { value: new THREE.Color() },
      uGroundColor: { value: new THREE.Color() },
      uSunDirection: { value: new THREE.Vector3(0.6, 0.4, 0.5).normalize() },
      uSunColor: { value: new THREE.Color(0xffffff) },
      uSunGlowColor: { value: new THREE.Color(0xffc078) },
      uSunIntensity: { value: 1.0 },
      uCloudOpacity: { value: 0.4 },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudShadowColor: { value: new THREE.Color(0x99aabb) },
      uStudioMode: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDirection;
      uniform vec3 uSunColor;
      uniform vec3 uSunGlowColor;
      uniform float uSunIntensity;
      uniform float uCloudOpacity;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadowColor;
      uniform float uStudioMode;
      uniform float uTime;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += amp * noise2D(p);
          p = rot * p * 2.04 + vec2(11.3, 7.1);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);

        if (uStudioMode > 0.5) {
          // Seamless curved museum cyclorama cove gradient (zero horizon line)
          float elev = clamp(dir.y, -1.0, 1.0);
          float coveBand = smoothstep(-0.22, 0.42, elev);
          vec3 col = mix(uGroundColor, uMidSkyColor, coveBand);
          col = mix(col, uZenithColor, smoothstep(0.18, 0.88, elev));
          // Soft studio gallery key falloff overhead
          float softboxLift = pow(max(dir.y + 0.15, 0.0), 2.4) * 0.06;
          col += vec3(softboxLift);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        float h = max(dir.y, 0.0);
        vec3 sky = mix(uHorizonColor, uMidSkyColor, pow(h, 0.44));
        sky = mix(sky, uZenithColor, pow(h, 1.12));

        // Atmospheric horizon haze band matching scene fog cleanly
        float horizonHaze = exp(-abs(dir.y) * 9.0);
        sky = mix(sky, uHorizonColor, horizonHaze * 0.65);

        // Below-horizon ground bounce
        if (dir.y < 0.0) {
          sky = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.24, dir.y));
        }

        // Soft wispy high-altitude clouds
        if (dir.y > 0.02 && uCloudOpacity > 0.001) {
          vec2 cloudUV = dir.xz / (dir.y + 0.16) * 0.72;
          cloudUV += vec2(uTime * 0.0035, -uTime * 0.0022);
          float c1 = fbm(cloudUV);
          float c2 = fbm(cloudUV * 2.1 + vec2(3.7, 1.9));
          float density = smoothstep(0.47, 0.79, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.04, 0.28, dir.y) * smoothstep(0.98, 0.55, dir.y);
          float sunLit = 0.45 + 0.55 * max(dot(dir, uSunDirection), 0.0);
          vec3 cloudCol = mix(uCloudShadowColor, uCloudColor, clamp(sunLit * (0.65 + 0.35 * c2), 0.0, 1.0));
          sky = mix(sky, cloudCol, density * horizonFade * uCloudOpacity);
        }

        // Solar Mie scattering glow & soft sun disc
        float sunDot = max(dot(dir, uSunDirection), 0.0);
        float aboveHorizon = smoothstep(-0.08, 0.05, dir.y);
        vec3 mieGlow = uSunGlowColor * (pow(sunDot, 5.0) * 0.28 + pow(sunDot, 28.0) * 0.42);
        vec3 sunCore = uSunColor * smoothstep(0.9978, 0.9995, sunDot) * 1.85;
        sky += (mieGlow + sunCore) * uSunIntensity * aboveHorizon;

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, geo, mat };
}

/**
 * Lush 15-blade organic pasture grass tussock BufferGeometry with mixed blade heights,
 * delicate taper, natural outward arch, and subtle golden dry wisps.
 */
function createGrassTuftGeometry() {
  const bladeCount = 15;
  const segments = 3;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  const rand = mulberry32(6060);
  const rootColor = new THREE.Color(0x354721);
  const midColor = new THREE.Color(0x5d7637);
  const tipColor = new THREE.Color(0x93a854);
  const dryTipColor = new THREE.Color(0xc2b06c);
  const tmpColor = new THREE.Color();

  let vertOffset = 0;

  for (let b = 0; b < bladeCount; b++) {
    const yaw = (b / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.65;
    const isShortUnder = b % 3 === 0;
    const isDry = rand() < 0.22;
    const height = isShortUnder ? 0.07 + rand() * 0.08 : 0.13 + rand() * 0.13;
    const baseWidth = 0.009 + rand() * 0.008;
    const lean = (isShortUnder ? 0.035 : 0.065) + rand() * 0.095;
    const baseOffsetR = rand() * 0.095;
    const baseOffsetTheta = rand() * Math.PI * 2;
    const ox = Math.cos(baseOffsetTheta) * baseOffsetR;
    const oz = Math.sin(baseOffsetTheta) * baseOffsetR;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const sideX = -sinY;
    const sideZ = cosY;

    const endTipCol = isDry ? dryTipColor : tipColor;

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      // Gentle arched parabolic blade curve
      const y = height * (t - 0.12 * t * t * t) - 0.01;
      const arch = lean * t * t;
      const cx = ox + cosY * arch;
      const cz = oz + sinY * arch;
      const halfW = baseWidth * (1 - t * 0.94);

      if (t < 0.48) {
        tmpColor.copy(rootColor).lerp(midColor, t / 0.48);
      } else {
        tmpColor.copy(midColor).lerp(endTipCol, (t - 0.48) / 0.52);
      }

      const nx = cosY * 0.42;
      const ny = 0.87;
      const nz = sinY * 0.42;

      positions.push(cx - sideX * halfW, y, cz - sideZ * halfW);
      normals.push(nx, ny, nz);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);

      positions.push(cx + sideX * halfW, y, cz + sideZ * halfW);
      normals.push(nx, ny, nz);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }

    for (let s = 0; s < segments; s++) {
      const row0 = vertOffset + s * 2;
      const row1 = row0 + 2;
      indices.push(row0, row0 + 1, row1);
      indices.push(row0 + 1, row1 + 1, row1);
    }

    vertOffset += (segments + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Dense, naturally clustered meadow grass drifts flanking the bridle track & fence line,
 * scrolling seamlessly along -Z and swaying gently in the breeze.
 */
function createInstancedGrass() {
  const count = 1750;
  const geo = createGrassTuftGeometry();
  const timeUniform = { value: 0 };

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float bladeFlex = clamp(position.y / 0.24, 0.0, 1.0);
        bladeFlex *= bladeFlex;
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instPos = vec3(0.0);
        #endif
        float gust = sin(uWindTime * 1.85 + instPos.x * 0.42 + instPos.z * 0.37) * 0.032
                   + sin(uWindTime * 3.1 + instPos.x * 1.1) * 0.011;
        transformed.x += gust * bladeFlex;
        transformed.z += gust * 0.55 * bladeFlex;`
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  const rand = mulberry32(202505);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const zCoords = new Float32Array(count);

  // Pre-seed natural pasture clump centers so grass grows in organic drifts instead of uniform polka-dots
  const patchCount = 58;
  const patches = [];
  for (let p = 0; p < patchCount; p++) {
    const side = p % 2 === 0 ? -1 : 1;
    const isFenceEdge = p % 4 === 0;
    const px = isFenceEdge
      ? (side < 0 ? -7.2 : 9.8) + (rand() - 0.5) * 1.4
      : side * (1.7 + Math.pow(rand(), 1.3) * 14.0);
    const pz = (rand() - 0.5) * GRASS_Z_SPAN;
    const radius = isFenceEdge ? 1.1 + rand() * 1.3 : 0.9 + rand() * 2.1;
    patches.push({ x: px, z: pz, radius, isFenceEdge });
  }

  for (let i = 0; i < count; i++) {
    let x;
    let z;
    let isFenceDrift = false;

    if (i < count * 0.72) {
      // Cluster around natural pasture & fence-base drifts
      const patch = patches[Math.floor(rand() * patches.length)];
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.65) * patch.radius;
      x = patch.x + Math.cos(a) * r;
      z = patch.z + Math.sin(a) * r;
      isFenceDrift = patch.isFenceEdge;
      // Keep central horse bridle track unobstructed
      if (Math.abs(x) < 1.35) {
        x = (x < 0 ? -1 : 1) * (1.35 + rand() * 0.8);
      }
    } else {
      // Soft meadow scatter beyond the bridle verge
      const side = rand() < 0.5 ? -1 : 1;
      const absX = 1.45 + Math.pow(rand(), 1.45) * 17.5;
      x = side * absX;
      z = (rand() - 0.5) * GRASS_Z_SPAN;
    }

    while (z < -GRASS_Z_HALF) z += GRASS_Z_SPAN;
    while (z > GRASS_Z_HALF) z -= GRASS_Z_SPAN;
    zCoords[i] = z;

    const absX = Math.abs(x);
    const nearTrackFactor = Math.min(1, Math.max(0, (absX - 1.3) / 1.5));
    const fenceBoost = isFenceDrift ? 1.18 : 1.0;
    const scaleXZ = (0.68 + rand() * 0.92) * (0.65 + 0.35 * nearTrackFactor) * fenceBoost;
    const scaleY = (0.58 + rand() * 0.98) * (0.48 + 0.52 * nearTrackFactor) * fenceBoost;

    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    const warmth = rand();
    tint.setRGB(
      0.84 + warmth * 0.26,
      0.86 + (1 - Math.abs(warmth - 0.5)) * 0.18,
      0.74 + (1 - warmth) * 0.2
    );
    mesh.setColorAt(i, tint);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return { mesh, geo, mat, zCoords, timeUniform, count };
}

/**
 * Rustic wooden post-and-rail paddock fencing flanking the pasture.
 * Built with periodic bays so translating along Z scrolls seamlessly at exact groundSpeed.
 */
function createPaddockFence(woodTexture) {
  const group = new THREE.Group();
  const baysPerLine = 34;
  const halfLength = (baysPerLine * FENCE_BAY_LEN) * 0.5;
  const lineXs = [-7.2, 9.8];

  const postGeo = new THREE.BoxGeometry(0.135, 1.32, 0.135);
  const railGeo = new THREE.BoxGeometry(0.055, 0.11, FENCE_BAY_LEN + 0.04);

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTexture,
    roughness: 0.9,
    metalness: 0.0,
    color: 0xd8c8b6,
  });

  const postsPerLine = baysPerLine + 1;
  const totalPosts = postsPerLine * lineXs.length;
  const totalRails = baysPerLine * 2 * lineXs.length;

  const postMesh = new THREE.InstancedMesh(postGeo, woodMat, totalPosts);
  postMesh.castShadow = true;
  postMesh.receiveShadow = true;

  const railMesh = new THREE.InstancedMesh(railGeo, woodMat, totalRails);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;

  const rand = mulberry32(8842);
  const dummy = new THREE.Object3D();
  const woodTint = new THREE.Color();

  let pIdx = 0;
  let rIdx = 0;

  for (const fx of lineXs) {
    const inwardSign = fx < 0 ? 1 : -1;
    for (let i = 0; i < postsPerLine; i++) {
      const pz = -halfLength + i * FENCE_BAY_LEN;
      dummy.position.set(fx, 0.64, pz);
      dummy.rotation.set((rand() - 0.5) * 0.018, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.018);
      dummy.scale.set(1, 0.96 + rand() * 0.07, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(pIdx, dummy.matrix);

      const shade = 0.84 + rand() * 0.24;
      woodTint.setRGB(shade, shade * 0.96, shade * 0.9);
      postMesh.setColorAt(pIdx, woodTint);
      pIdx++;
    }

    for (let b = 0; b < baysPerLine; b++) {
      const rz = -halfLength + (b + 0.5) * FENCE_BAY_LEN;
      const railHeights = [0.53, 1.02];
      for (const ry of railHeights) {
        dummy.position.set(fx + inwardSign * 0.082, ry + (rand() - 0.5) * 0.015, rz);
        dummy.rotation.set((rand() - 0.5) * 0.008, 0, (rand() - 0.5) * 0.015);
        dummy.scale.set(1, 0.94 + rand() * 0.12, 1);
        dummy.updateMatrix();
        railMesh.setMatrixAt(rIdx, dummy.matrix);

        const shade = 0.85 + rand() * 0.24;
        woodTint.setRGB(shade, shade * 0.97, shade * 0.92);
        railMesh.setColorAt(rIdx, woodTint);
        rIdx++;
      }
    }
  }

  postMesh.instanceMatrix.needsUpdate = true;
  if (postMesh.instanceColor) postMesh.instanceColor.needsUpdate = true;
  railMesh.instanceMatrix.needsUpdate = true;
  if (railMesh.instanceColor) railMesh.instanceColor.needsUpdate = true;

  group.add(postMesh, railMesh);
  return { group, geometries: [postGeo, railGeo], materials: [woodMat] };
}

/**
 * Helper to merge an array of non-indexed BufferGeometries (position, normal, optional color).
 */
function mergeSimpleGeometries(parts) {
  let totalVerts = 0;
  let hasColor = false;
  const nonIndexed = parts.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    totalVerts += ni.attributes.position.count;
    if (ni.attributes.color) hasColor = true;
    return ni;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (let k = 0; k < nonIndexed.length; k++) {
    const ni = nonIndexed[k];
    const count = ni.attributes.position.count;
    positions.set(ni.attributes.position.array, offset * 3);
    normals.set(ni.attributes.normal.array, offset * 3);
    if (colors) {
      if (ni.attributes.color) {
        colors.set(ni.attributes.color.array, offset * 3);
      } else {
        colors.fill(1, offset * 3, (offset + count) * 3);
      }
    }
    offset += count;
    if (ni !== parts[k]) {
      ni.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return merged;
}

/**
 * Multi-clustered organic deciduous oak/woodland crown & forked branching trunk geometry
 * (replaces smooth lollipop spheres with naturalistic layered foliage silhouettes).
 */
function createOrganicTreeGeometries() {
  const rand = mulberry32(314159);

  // Forked trunk + 3 spreading primary boughs
  const trunkParts = [];
  const mainTrunk = new THREE.CylinderGeometry(0.11, 0.24, 2.7, 7);
  mainTrunk.translate(0, 1.35, 0);
  trunkParts.push(mainTrunk);

  const boughSpecs = [
    { rx: 0.38, rz: 0.28, y: 2.35, len: 1.45, r0: 0.055, r1: 0.1 },
    { rx: -0.32, rz: -0.34, y: 2.25, len: 1.35, r0: 0.05, r1: 0.095 },
    { rx: 0.16, rz: -0.42, y: 2.45, len: 1.25, r0: 0.048, r1: 0.085 },
  ];
  for (const b of boughSpecs) {
    const g = new THREE.CylinderGeometry(b.r0, b.r1, b.len, 5);
    g.translate(0, b.len * 0.5, 0);
    g.rotateX(b.rx);
    g.rotateZ(b.rz);
    g.translate(0, b.y, 0);
    trunkParts.push(g);
  }
  const trunkGeo = mergeSimpleGeometries(trunkParts);
  for (const p of trunkParts) p.dispose();

  // Multi-clustered irregular oak/ash foliage crown (16 overlapping organic puffs with baked AO)
  const clusterDefs = [
    // Lower shaded canopy skirt
    { x: -1.25, y: 3.05, z: 0.45, rx: 1.05, ry: 0.72, rz: 0.98, shade: 0.68 },
    { x: 1.18, y: 3.12, z: -0.52, rx: 1.02, ry: 0.70, rz: 0.95, shade: 0.68 },
    { x: 0.22, y: 2.98, z: 1.28, rx: 0.96, ry: 0.68, rz: 0.92, shade: 0.66 },
    { x: -0.35, y: 3.02, z: -1.18, rx: 1.04, ry: 0.72, rz: 0.94, shade: 0.65 },
    // Mid-crown spreading lobes
    { x: -1.48, y: 3.85, z: -0.38, rx: 1.08, ry: 0.85, rz: 1.02, shade: 0.84 },
    { x: 1.42, y: 3.92, z: 0.44, rx: 1.12, ry: 0.86, rz: 1.05, shade: 0.86 },
    { x: -0.55, y: 3.95, z: 1.22, rx: 1.05, ry: 0.84, rz: 0.98, shade: 0.88 },
    { x: 0.68, y: 3.88, z: -1.15, rx: 1.02, ry: 0.82, rz: 0.96, shade: 0.82 },
    { x: 0.0, y: 3.82, z: 0.0, rx: 1.35, ry: 1.05, rz: 1.30, shade: 0.76 },
    // Upper sunlit crown clusters
    { x: -0.78, y: 4.68, z: 0.35, rx: 0.96, ry: 0.82, rz: 0.92, shade: 1.02 },
    { x: 0.82, y: 4.76, z: -0.25, rx: 0.98, ry: 0.85, rz: 0.94, shade: 1.05 },
    { x: 0.12, y: 4.82, z: 0.72, rx: 0.88, ry: 0.78, rz: 0.86, shade: 1.06 },
    { x: -0.22, y: 4.72, z: -0.68, rx: 0.90, ry: 0.80, rz: 0.88, shade: 0.98 },
    // Irregular natural apex tufts
    { x: 0.18, y: 5.38, z: 0.10, rx: 0.82, ry: 0.72, rz: 0.78, shade: 1.12 },
    { x: -0.42, y: 5.22, z: -0.18, rx: 0.72, ry: 0.64, rz: 0.70, shade: 1.08 },
    { x: 0.65, y: 4.28, z: 0.92, rx: 0.78, ry: 0.68, rz: 0.74, shade: 0.96 },
  ];

  const crownParts = [];
  for (const c of clusterDefs) {
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      // Organic leafy unevenness via deterministic multi-harmonic displacement
      const bump =
        1.0 +
        0.18 * Math.sin(vx * 3.7 + vy * 2.9 + c.x * 2.1) +
        0.13 * Math.cos(vz * 4.1 - vy * 3.3 + c.z * 1.7) +
        (rand() - 0.5) * 0.08;
      vx = vx * c.rx * bump + c.x;
      vy = vy * c.ry * bump + c.y;
      vz = vz * c.rz * bump + c.z;
      pos.setXYZ(i, vx, vy, vz);

      // Subtle vertical sunlit gradient within each foliage cluster
      const vertLit = Math.max(0.5, Math.min(1.18, c.shade + pos.getY(i) * 0.025 - 0.08));
      cols[i * 3] = vertLit * 0.98;
      cols[i * 3 + 1] = vertLit * 1.02;
      cols[i * 3 + 2] = vertLit * 0.92;
    }

    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    crownParts.push(g);
  }

  const canopyGeo = mergeSimpleGeometries(crownParts);
  for (const p of crownParts) p.dispose();

  return { trunkGeo, canopyGeo };
}

/**
 * Distant soft atmospheric rolling hills & naturalistic distant woodland groves
 * kept well clear of the horse's head/neck silhouette in Hero & Side views.
 */
function createDistantLandscape() {
  const group = new THREE.Group();
  const geometries = [];
  const materials = [];

  const buildHillRing = (innerR, outerR, maxH, seed, baseColorHex) => {
    const radialSegs = 128;
    const ringSegs = 10;
    const geo = new THREE.RingGeometry(innerR, outerR, radialSegs, ringSegs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const lowCol = new THREE.Color(0x5a6842);
    const highCol = new THREE.Color(0x8a976c);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      const t = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));
      const profile = Math.pow(Math.sin(t * Math.PI), 1.15);

      const ridge =
        0.48 +
        0.22 * Math.sin(angle * 3.0 + seed) +
        0.15 * Math.cos(angle * 5.0 - seed * 1.3) +
        0.10 * Math.sin(angle * 9.0 + seed * 0.7) +
        0.06 * Math.cos(angle * 14.0 + seed * 2.2) +
        0.04 * Math.sin(angle * 21.0 + r * 0.08);

      const h = profile * Math.max(0.06, ridge) * maxH - 0.16;
      pos.setY(i, h);

      const hNorm = Math.max(0, Math.min(1, h / maxH));
      tmpCol.copy(lowCol).lerp(highCol, hNorm);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: baseColorHex,
      vertexColors: true,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    geometries.push(geo);
    materials.push(mat);
    return { mesh, mat };
  };

  // Gentle layered valley ridges well back in atmospheric perspective
  const nearHills = buildHillRing(46, 86, 3.8, 1.4, 0x6e754d);
  const farHills = buildHillRing(72, 128, 8.2, 4.3, 0xa6937a);
  group.add(nearHills.mesh, farHills.mesh);

  // Distant multi-clustered woodland groves (far back & clear of horse head/withers sightline!)
  const { trunkGeo, canopyGeo } = createOrganicTreeGeometries();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x574738,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.3,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x5d6941,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  // Hand-curated distant grove pockets around the valley perimeter:
  // Leaves Hero (-139°), Head (-133°), and Side (-180°/+180°) horse head/neck skyline clean & open!
  const groveCenters = [
    { angle: -1.45, dist: 50, spreadA: 0.24, spreadR: 12, count: 6 },  // Far behind croup/right in Hero view
    { angle: -0.78, dist: 48, spreadA: 0.26, spreadR: 12, count: 5 },  // Far behind rear view
    { angle: 0.32, dist: 46, spreadA: 0.30, spreadR: 14, count: 6 },   // Opposite valley hillside (+X)
    { angle: 1.18, dist: 48, spreadA: 0.28, spreadR: 12, count: 6 },   // Front-left distant copse
    { angle: 2.28, dist: 52, spreadA: 0.22, spreadR: 12, count: 6 },   // Far left flank of Side view (well clear of head)
    { angle: -2.92, dist: 60, spreadA: 0.14, spreadR: 10, count: 5 },  // Very distant misty far-left treeline
  ];

  const treeTransforms = [];
  const rand = mulberry32(5519);

  for (const grove of groveCenters) {
    for (let j = 0; j < grove.count; j++) {
      const a = grove.angle + (rand() - 0.5) * grove.spreadA * 2;
      const d = grove.dist + (rand() - 0.5) * grove.spreadR;
      const tx = Math.cos(a) * d;
      const tz = Math.sin(a) * d;
      // Extra guard: keep central bridle path corridor clear
      if (Math.abs(tx) < 15) continue;
      treeTransforms.push({
        x: tx,
        z: tz,
        scale: 0.72 + rand() * 0.55,
        rotY: rand() * Math.PI * 2,
        tiltZ: (rand() - 0.5) * 0.04,
        aspectY: 0.85 + rand() * 0.28,
        aspectXZ: 0.90 + rand() * 0.30,
        tone: 0.78 + rand() * 0.32,
      });
    }
  }

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, treeTransforms.length);
  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();

  for (let i = 0; i < treeTransforms.length; i++) {
    const t = treeTransforms[i];
    dummy.position.set(t.x, -0.08, t.z);
    dummy.rotation.set(0, t.rotY, t.tiltZ);
    dummy.scale.set(t.scale * t.aspectXZ, t.scale * t.aspectY, t.scale * t.aspectXZ);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    canopyMesh.setMatrixAt(i, dummy.matrix);

    cTint.setRGB(t.tone * 0.98, t.tone * 1.03, t.tone * 0.89);
    canopyMesh.setColorAt(i, cTint);
  }

  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

  group.add(trunkMesh, canopyMesh);
  geometries.push(trunkGeo, canopyGeo);
  materials.push(trunkMat, canopyMat);

  return {
    group,
    nearHillMat: nearHills.mat,
    farHillMat: farHills.mat,
    canopyMat,
    geometries,
    materials,
  };
}

/**
 * Soft sunlit earthy hoof dust particle pool drifting naturally behind striking hooves.
 */
function createDustSystem(dustTexture, renderer) {
  const MAX_PARTICLES = 240;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const sizes = new Float32Array(MAX_PARTICLES);
  const alphas = new Float32Array(MAX_PARTICLES);
  const rotations = new Float32Array(MAX_PARTICLES);

  const velX = new Float32Array(MAX_PARTICLES);
  const velY = new Float32Array(MAX_PARTICLES);
  const velZ = new Float32Array(MAX_PARTICLES);
  const ages = new Float32Array(MAX_PARTICLES);
  const maxAges = new Float32Array(MAX_PARTICLES);
  const baseSizes = new Float32Array(MAX_PARTICLES);
  const peakAlphas = new Float32Array(MAX_PARTICLES);
  const rotSpeeds = new Float32Array(MAX_PARTICLES);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    ages[i] = 999;
    maxAges[i] = 1;
    positions[i * 3 + 1] = -50;
    sizes[i] = 0;
    alphas[i] = 0;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const sizeAttr = new THREE.BufferAttribute(sizes, 1);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  const rotAttr = new THREE.BufferAttribute(rotations, 1);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  rotAttr.setUsage(THREE.DynamicDrawUsage);

  geo.setAttribute('position', posAttr);
  geo.setAttribute('aSize', sizeAttr);
  geo.setAttribute('aAlpha', alphaAttr);
  geo.setAttribute('aRotation', rotAttr);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: true,
    blending: THREE.NormalBlending,
    uniforms: {
      uMap: { value: dustTexture },
      uColor: { value: new THREE.Color(0xdfb98a) },
      uOpacityScale: { value: 0.84 },
      uPixelRatio: { value: renderer.getPixelRatio() },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aRotation;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vRotation;

      void main() {
        vAlpha = aAlpha;
        vRotation = aRotation;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(0.6, -mvPosition.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 0.0, 280.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacityScale;
      varying float vAlpha;
      varying float vRotation;

      void main() {
        if (vAlpha <= 0.002) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRotation);
        float s = sin(vRotation);
        uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
        vec4 tex = texture2D(uMap, uv);
        float alpha = clamp(tex.a * vAlpha * uOpacityScale, 0.0, 0.72);
        if (alpha <= 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;

  let cursor = 0;

  function spawn(position, intensity = 0.6) {
    if (!position) return;
    const px = Number.isFinite(position.x) ? position.x : 0;
    const py = Number.isFinite(position.y) ? position.y : 0;
    const pz = Number.isFinite(position.z) ? position.z : 0;
    const clampedIntensity = Math.max(0.2, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0.6));

    const puffCount = Math.round(5 + clampedIntensity * 6);
    for (let n = 0; n < puffCount; n++) {
      const idx = cursor;
      cursor = (cursor + 1) % MAX_PARTICLES;

      const spread = 0.08 + clampedIntensity * 0.1;
      positions[idx * 3] = px + (Math.random() - 0.5) * spread * 2;
      positions[idx * 3 + 1] = Math.max(0.04, py + 0.04 + Math.random() * 0.09);
      positions[idx * 3 + 2] = pz - 0.04 + (Math.random() - 0.5) * spread * 2;

      const angle = Math.random() * Math.PI * 2;
      const radialSpeed = (0.24 + Math.random() * 0.45) * clampedIntensity;
      velX[idx] = Math.cos(angle) * radialSpeed;
      velY[idx] = (0.36 + Math.random() * 0.72) * clampedIntensity;
      velZ[idx] = Math.sin(angle) * radialSpeed - (0.35 + Math.random() * 0.62) * clampedIntensity;

      ages[idx] = 0;
      maxAges[idx] = 0.72 + Math.random() * 0.72 + clampedIntensity * 0.28;
      baseSizes[idx] = (0.34 + Math.random() * 0.28) * (0.8 + clampedIntensity * 0.45);
      peakAlphas[idx] = Math.min(1.0, (0.58 + Math.random() * 0.36) * (0.68 + clampedIntensity * 0.42));
      rotations[idx] = Math.random() * Math.PI * 2;
      rotSpeeds[idx] = (Math.random() - 0.5) * 1.5;

      sizes[idx] = baseSizes[idx] * 0.6;
      alphas[idx] = 0.12;
    }
  }

  function update(dt, groundSpeed) {
    mat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    if (dt <= 0) return;

    const drag = Math.exp(-2.0 * dt);
    let anyActive = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (ages[i] >= maxAges[i]) {
        if (alphas[i] > 0) {
          alphas[i] = 0;
          sizes[i] = 0;
          anyActive = true;
        }
        continue;
      }

      anyActive = true;
      ages[i] += dt;
      const t = ages[i] / maxAges[i];
      if (t >= 1) {
        alphas[i] = 0;
        sizes[i] = 0;
        positions[i * 3 + 1] = -50;
        continue;
      }

      velX[i] *= drag;
      velY[i] = velY[i] * Math.exp(-2.4 * dt) + 0.10 * dt;
      velZ[i] *= drag;

      positions[i * 3] += velX[i] * dt;
      positions[i * 3 + 1] = Math.max(0.03, positions[i * 3 + 1] + velY[i] * dt);
      positions[i * 3 + 2] += (velZ[i] - groundSpeed * 0.78) * dt;

      rotations[i] += rotSpeeds[i] * dt;

      sizes[i] = baseSizes[i] * (0.6 + Math.pow(t, 0.7) * 2.25);

      const fadeIn = Math.min(1, t / 0.1);
      const fadeOut = Math.pow(Math.max(0, 1 - t), 1.35);
      alphas[i] = peakAlphas[i] * fadeIn * fadeOut;
    }

    if (anyActive) {
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      rotAttr.needsUpdate = true;
    }
  }

  function setStyle(color, opacityScale) {
    mat.uniforms.uColor.value.copy(color);
    mat.uniforms.uOpacityScale.value = opacityScale;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { points, spawn, update, setStyle, dispose };
}

/**
 * Create the complete interactive equestrian environment (sky, IBL, 3-point lighting,
 * scrolling meadow & bridle track, lush instanced grass, paddock fence, atmospheric hills,
 * seamless studio infinity cyclorama, and hoof dust particles).
 */
export function createEnvironment(scene, renderer) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  // 1. Procedural PMREM environment maps cached per lighting preset
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();
  const envTargets = {
    golden: buildPresetEnvMap(pmremGenerator, 'golden'),
    daylight: buildPresetEnvMap(pmremGenerator, 'daylight'),
    studio: buildPresetEnvMap(pmremGenerator, 'studio'),
  };
  pmremGenerator.dispose();

  // 2. Procedural sky dome (tone-mapped & color-managed)
  const skyDome = createSkyDome();
  scene.add(skyDome.mesh);

  // 3. 3-Point Lighting + Hemisphere ambient
  const keyLight = new THREE.DirectionalLight(0xffc07a, 3.35);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -2.8;
  keyLight.shadow.camera.right = 2.8;
  keyLight.shadow.camera.top = 2.8;
  keyLight.shadow.camera.bottom = -2.8;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.024;
  keyLight.shadow.radius = 2.6;
  keyLight.target.position.set(0, 0.75, 0);
  scene.add(keyLight, keyLight.target);

  const hemiLight = new THREE.HemisphereLight(0x7ba4d8, 0x674e32, 0.74);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0xffd194, 1.42);
  rimLight.castShadow = false;
  rimLight.target.position.set(0, 1.0, 0);
  scene.add(rimLight, rimLight.target);

  const fillLight = new THREE.DirectionalLight(0x8db5e2, 0.52);
  fillLight.castShadow = false;
  fillLight.target.position.set(0, 0.9, 0);
  scene.add(fillLight, fillLight.target);

  // 4. Outdoor group: scrolling meadow ground, lush grass drifts, paddock fence, hills & groves
  const outdoorGroup = new THREE.Group();
  scene.add(outdoorGroup);

  const meadowTextures = createMeadowTextures(maxAnisotropy);
  const meadowGeo = new THREE.PlaneGeometry(156, 156, 56, 56);
  meadowGeo.rotateX(-Math.PI / 2);

  // Planar world-scale UVs (1 tile = TILE_SIZE meters) & longitudinal bridle-path vertex tinting
  const mPos = meadowGeo.attributes.position;
  const mUv = meadowGeo.attributes.uv;
  const mColors = new Float32Array(mPos.count * 3);
  const trackCol = new THREE.Color(0xb6a07e);
  const vergeCol = new THREE.Color(0x94a972);
  const pastureCol = new THREE.Color(0x82995f);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const z = mPos.getZ(i);
    mUv.setXY(i, x / TILE_SIZE, z / TILE_SIZE);

    const ax = Math.abs(x);
    if (ax < 1.35) {
      tmpCol.copy(trackCol);
    } else if (ax < 3.2) {
      const t = (ax - 1.35) / (3.2 - 1.35);
      const s = t * t * (3 - 2 * t);
      tmpCol.copy(trackCol).lerp(vergeCol, s);
    } else {
      const t = Math.min(1, (ax - 3.2) / 10.0);
      tmpCol.copy(vergeCol).lerp(pastureCol, t);
    }
    mColors[i * 3] = tmpCol.r;
    mColors[i * 3 + 1] = tmpCol.g;
    mColors[i * 3 + 2] = tmpCol.b;
  }
  meadowGeo.setAttribute('color', new THREE.BufferAttribute(mColors, 3));

  const meadowMat = new THREE.MeshStandardMaterial({
    map: meadowTextures.map,
    bumpMap: meadowTextures.bumpMap,
    bumpScale: 0.065,
    roughnessMap: meadowTextures.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.4,
  });

  const meadowMesh = new THREE.Mesh(meadowGeo, meadowMat);
  meadowMesh.receiveShadow = true;
  meadowMesh.position.y = 0;
  outdoorGroup.add(meadowMesh);

  const grass = createInstancedGrass();
  outdoorGroup.add(grass.mesh);

  const woodTexture = createWoodTexture(maxAnisotropy);
  const fence = createPaddockFence(woodTexture);
  outdoorGroup.add(fence.group);

  const landscape = createDistantLandscape();
  outdoorGroup.add(landscape.group);

  // 5. Studio seamless infinity-cove cyclorama stage + grounded contact shadow catcher
  const studioGroup = new THREE.Group();
  studioGroup.visible = false;
  scene.add(studioGroup);

  const studioFloorTextures = createStudioFloorTextures();
  const studioFloorGeo = new THREE.CircleGeometry(28, 72);
  studioFloorGeo.rotateX(-Math.PI / 2);
  const studioFloorMat = new THREE.MeshStandardMaterial({
    map: studioFloorTextures.map,
    alphaMap: studioFloorTextures.alphaMap,
    transparent: true,
    depthWrite: false,
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.28,
  });
  const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
  studioFloor.receiveShadow = true;
  studioFloor.position.y = 0;
  studioFloor.renderOrder = -2;
  studioGroup.add(studioFloor);

  // Soft dedicated contact-shadow reinforcement layer so hooves feel unmistakably anchored in studio mode
  const studioShadowGeo = new THREE.CircleGeometry(10, 48);
  studioShadowGeo.rotateX(-Math.PI / 2);
  const studioShadowMat = new THREE.ShadowMaterial({
    opacity: 0.24,
    depthWrite: false,
  });
  const studioShadowCatcher = new THREE.Mesh(studioShadowGeo, studioShadowMat);
  studioShadowCatcher.receiveShadow = true;
  studioShadowCatcher.position.y = 0.001;
  studioShadowCatcher.renderOrder = -1;
  studioGroup.add(studioShadowCatcher);

  // 6. Hoof dust particle system
  const dustTexture = createDustTexture();
  const dust = createDustSystem(dustTexture, renderer);
  scene.add(dust.points);

  let currentPreset = 'golden';
  let scrollDistance = 0;
  let elapsedTime = 0;

  function setLighting(preset) {
    const key = PRESETS[preset] ? preset : 'golden';
    currentPreset = key;
    const cfg = PRESETS[key];

    scene.environment = envTargets[key].texture;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = cfg.envIntensity;
    }

    renderer.toneMappingExposure = cfg.exposure;

    keyLight.position.copy(cfg.sunPos);
    keyLight.color.setHex(cfg.keyColor);
    keyLight.intensity = cfg.keyIntensity;
    keyLight.shadow.camera.updateProjectionMatrix();

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    rimLight.position.copy(cfg.rimPos);
    rimLight.color.setHex(cfg.rimColor);
    rimLight.intensity = cfg.rimIntensity;

    fillLight.position.copy(cfg.fillPos);
    fillLight.color.setHex(cfg.fillColor);
    fillLight.intensity = cfg.fillIntensity;

    scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

    const u = skyDome.mat.uniforms;
    u.uZenithColor.value.copy(cfg.sky.zenith);
    u.uMidSkyColor.value.copy(cfg.sky.midSky);
    u.uHorizonColor.value.copy(cfg.sky.horizon);
    u.uGroundColor.value.copy(cfg.sky.ground);
    u.uSunDirection.value.copy(cfg.sunPos).normalize();
    u.uSunColor.value.copy(cfg.sky.sunColor);
    u.uSunGlowColor.value.copy(cfg.sky.sunGlow);
    u.uSunIntensity.value = cfg.sky.sunIntensity;
    u.uCloudOpacity.value = cfg.sky.cloudOpacity;
    u.uCloudColor.value.copy(cfg.sky.cloudColor);
    u.uCloudShadowColor.value.copy(cfg.sky.cloudShadow);
    u.uStudioMode.value = cfg.sky.studioMode;

    outdoorGroup.visible = !cfg.isStudio;
    studioGroup.visible = cfg.isStudio;

    meadowMat.color.copy(cfg.groundTint);
    grass.mat.color.copy(cfg.grassTint);
    landscape.nearHillMat.color.copy(cfg.hillNearColor);
    landscape.farHillMat.color.copy(cfg.hillFarColor);
    landscape.canopyMat.color.copy(cfg.treeFoliageTint);

    dust.setStyle(cfg.dustColor, cfg.dustOpacity);
  }

  function spawnDust(position, intensity = 0.6) {
    dust.spawn(position, intensity);
  }

  function update(dt, groundSpeed = 0) {
    const safeDt = Math.max(0, Math.min(dt || 0, 0.1));
    const speed = Number.isFinite(groundSpeed) ? groundSpeed : 0;

    elapsedTime += safeDt;
    skyDome.mat.uniforms.uTime.value = elapsedTime;
    grass.timeUniform.value = elapsedTime;

    if (speed !== 0 && safeDt > 0) {
      const dz = speed * safeDt;
      scrollDistance += dz;

      // Exact -Z ground texture treadmill scroll matching world meters (zero hoof skating)
      const uvOffsetY = (scrollDistance / TILE_SIZE) % 1;
      meadowTextures.map.offset.y = uvOffsetY;
      meadowTextures.bumpMap.offset.y = uvOffsetY;
      meadowTextures.roughnessMap.offset.y = uvOffsetY;

      // Seamless periodic fence scroll along -Z
      const fenceMod = ((scrollDistance % FENCE_BAY_LEN) + FENCE_BAY_LEN) % FENCE_BAY_LEN;
      fence.group.position.z = -fenceMod;

      // Scroll and wrap instanced meadow grass tufts along -Z
      const arr = grass.mesh.instanceMatrix.array;
      const zCoords = grass.zCoords;
      for (let i = 0; i < grass.count; i++) {
        let z = zCoords[i] - dz;
        while (z < -GRASS_Z_HALF) z += GRASS_Z_SPAN;
        while (z > GRASS_Z_HALF) z -= GRASS_Z_SPAN;
        zCoords[i] = z;
        arr[i * 16 + 14] = z;
      }
      grass.mesh.instanceMatrix.needsUpdate = true;
    }

    dust.update(safeDt, speed);
  }

  function dispose() {
    scene.remove(skyDome.mesh);
    scene.remove(keyLight, keyLight.target, hemiLight, rimLight, rimLight.target, fillLight, fillLight.target);
    scene.remove(outdoorGroup, studioGroup, dust.points);

    skyDome.geo.dispose();
    skyDome.mat.dispose();

    meadowGeo.dispose();
    meadowMat.dispose();
    meadowTextures.map.dispose();
    meadowTextures.bumpMap.dispose();
    meadowTextures.roughnessMap.dispose();

    grass.geo.dispose();
    grass.mat.dispose();

    woodTexture.dispose();
    for (const g of fence.geometries) g.dispose();
    for (const m of fence.materials) m.dispose();

    for (const g of landscape.geometries) g.dispose();
    for (const m of landscape.materials) m.dispose();

    studioFloorGeo.dispose();
    studioFloorMat.dispose();
    studioFloorTextures.map.dispose();
    studioFloorTextures.alphaMap.dispose();
    studioShadowGeo.dispose();
    studioShadowMat.dispose();

    dustTexture.dispose();
    dust.dispose();

    for (const key of Object.keys(envTargets)) {
      envTargets[key].dispose();
    }
    scene.environment = null;
  }

  setLighting(currentPreset);

  return {
    setLighting,
    spawnDust,
    update,
    dispose,
  };
}
