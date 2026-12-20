import * as THREE from 'three';

/**
 * Procedural PBR Materials & Canvas2D Texture Suite for Equus (3D Horse).
 * 100% self-contained with zero external assets or URLs.
 */

export const COAT_PRESETS = [
  {
    id: 'bay',
    label: 'Mahogany Bay',
    swatch: '#6d351a',
    description: 'Warm bay coat with black points and rich sheen',
  },
  {
    id: 'dappleGrey',
    label: 'Dapple Grey',
    swatch: '#aeb3b8',
    description: 'Silvery dappled coat with charcoal points',
  },
  {
    id: 'chestnut',
    label: 'Copper Chestnut',
    swatch: '#9c4b23',
    description: 'Glowing sorrel-copper coat with auburn mane',
  },
  {
    id: 'black',
    label: 'Black Friesian',
    swatch: '#1c1d22',
    description: 'Deep raven coat with silky sheen',
  },
  {
    id: 'palomino',
    label: 'Golden Palomino',
    swatch: '#c99b52',
    description: 'Sunlit golden coat with ivory mane and tail',
  },
];

// ============================================================================
// Coat Palettes & Physical Shading Profiles
// ============================================================================

const COAT_PROFILES = {
  bay: {
    seed: 101,
    fallbackColor: 0x562312,
    // Deep, aristocratic glossy dark mahogany-bay (avoids bright terracotta-orange under Golden Hour)
    baseRgb: [84, 34, 17],
    warmRgb: [114, 48, 22],
    deepRgb: [46, 17, 8],
    hairPalette: [
      { rgb: [38, 14, 7], alpha: 0.2, width: 1.35, count: 5200 },
      { rgb: [58, 22, 11], alpha: 0.24, width: 1.1, count: 7600 },
      { rgb: [82, 33, 16], alpha: 0.25, width: 0.95, count: 8800 },
      { rgb: [102, 43, 20], alpha: 0.21, width: 0.85, count: 7200 },
      { rgb: [124, 56, 26], alpha: 0.16, width: 0.72, count: 4800 },
      { rgb: [148, 72, 34], alpha: 0.11, width: 0.6, count: 2600 },
    ],
    dapple: null,
    roughRange: [0.5, 0.64],
    bumpScale: 0.0075,
    sheen: 0.56,
    sheenRoughness: 0.58,
    sheenColor: '#a3603c',
    clearcoat: 0.04,
    clearcoatRoughness: 0.58,
    envMapIntensity: 0.85,
    points: {
      fallbackColor: 0x1e1a1a,
      baseRgb: [31, 27, 27],
      warmRgb: [45, 36, 33],
      deepRgb: [22, 19, 19],
      highlightRgb: [64, 52, 47],
      sheen: 0.5,
      sheenRoughness: 0.58,
      sheenColor: '#726058',
    },
    muzzle: {
      fallbackColor: 0x2e2a2c,
      baseRgb: [47, 43, 45],
      warmRgb: [61, 54, 55],
      deepRgb: [34, 31, 33],
      mottleRgb: [74, 66, 68],
      mottleStrength: 0.14,
      sheenColor: '#787074',
    },
    hair: {
      fallbackColor: 0x1a181c,
      rootRgb: [16, 14, 17],
      midRgb: [26, 23, 27],
      tipRgb: [38, 32, 34],
      shadowRgb: [12, 11, 14],
      highlightRgb: [60, 50, 48],
      sheen: 0.58,
      sheenRoughness: 0.32,
      sheenColor: '#5e504c',
    },
    irisWarmth: 0.0,
  },

  dappleGrey: {
    seed: 202,
    fallbackColor: 0xaab0b8,
    // Soft pearlescent dove-silver coat with cloudy feathered dapple rosettes (no sharp polygon rings)
    baseRgb: [164, 169, 177],
    warmRgb: [184, 188, 194],
    deepRgb: [134, 140, 150],
    hairPalette: [
      { rgb: [126, 132, 142], alpha: 0.14, width: 1.3, count: 4800 },
      { rgb: [152, 158, 166], alpha: 0.19, width: 1.05, count: 7200 },
      { rgb: [176, 181, 188], alpha: 0.22, width: 0.95, count: 8800 },
      { rgb: [198, 202, 208], alpha: 0.2, width: 0.82, count: 7400 },
      { rgb: [218, 222, 226], alpha: 0.17, width: 0.7, count: 5200 },
      { rgb: [108, 114, 124], alpha: 0.08, width: 0.65, count: 2400 },
    ],
    dapple: {
      countPrimary: 112,
      countSecondary: 88,
      centerRgb: [226, 230, 235],
      haloRgb: [116, 122, 134],
      centerAlpha: 0.4,
      haloAlpha: 0.16,
    },
    roughRange: [0.52, 0.66],
    bumpScale: 0.007,
    sheen: 0.54,
    sheenRoughness: 0.6,
    sheenColor: '#d4dce6',
    clearcoat: 0.03,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.85,
    points: {
      fallbackColor: 0x454a54,
      baseRgb: [70, 74, 84],
      warmRgb: [92, 97, 108],
      deepRgb: [52, 56, 64],
      highlightRgb: [126, 132, 144],
      sheen: 0.5,
      sheenRoughness: 0.58,
      sheenColor: '#9ea7b5',
    },
    muzzle: {
      fallbackColor: 0x474b54,
      baseRgb: [71, 75, 84],
      warmRgb: [92, 94, 102],
      deepRgb: [52, 55, 63],
      mottleRgb: [118, 114, 120],
      mottleStrength: 0.24,
      sheenColor: '#959ca6',
    },
    hair: {
      fallbackColor: 0x6f7580,
      rootRgb: [62, 66, 75],
      midRgb: [118, 124, 134],
      tipRgb: [176, 182, 190],
      shadowRgb: [48, 52, 60],
      highlightRgb: [212, 217, 224],
      sheen: 0.6,
      sheenRoughness: 0.34,
      sheenColor: '#cdd4df',
    },
    irisWarmth: -0.05,
  },

  chestnut: {
    seed: 303,
    fallbackColor: 0x8e3e1b,
    // Rich glowing burnished copper-sorrel (clearly distinct from deep mahogany bay)
    baseRgb: [142, 64, 27],
    warmRgb: [178, 88, 39],
    deepRgb: [92, 35, 14],
    hairPalette: [
      { rgb: [86, 32, 13], alpha: 0.18, width: 1.35, count: 4800 },
      { rgb: [120, 50, 20], alpha: 0.23, width: 1.1, count: 7400 },
      { rgb: [148, 66, 28], alpha: 0.24, width: 0.95, count: 8600 },
      { rgb: [174, 84, 36], alpha: 0.22, width: 0.85, count: 7200 },
      { rgb: [198, 106, 48], alpha: 0.16, width: 0.72, count: 4800 },
      { rgb: [218, 130, 66], alpha: 0.11, width: 0.6, count: 2400 },
    ],
    dapple: {
      countPrimary: 64,
      countSecondary: 40,
      centerRgb: [188, 98, 46],
      haloRgb: [108, 44, 18],
      centerAlpha: 0.11,
      haloAlpha: 0.06,
    },
    roughRange: [0.48, 0.63],
    bumpScale: 0.0072,
    sheen: 0.6,
    sheenRoughness: 0.56,
    sheenColor: '#d4844c',
    clearcoat: 0.05,
    clearcoatRoughness: 0.56,
    envMapIntensity: 0.85,
    points: {
      fallbackColor: 0x6c2e15,
      baseRgb: [108, 46, 21],
      warmRgb: [136, 60, 28],
      deepRgb: [76, 30, 13],
      highlightRgb: [162, 76, 36],
      sheen: 0.54,
      sheenRoughness: 0.58,
      sheenColor: '#c27542',
    },
    muzzle: {
      fallbackColor: 0x4f3f3b,
      baseRgb: [79, 63, 59],
      warmRgb: [100, 80, 74],
      deepRgb: [56, 44, 42],
      mottleRgb: [118, 94, 88],
      mottleStrength: 0.2,
      sheenColor: '#98827a',
    },
    hair: {
      fallbackColor: 0x743015,
      rootRgb: [72, 26, 11],
      midRgb: [120, 48, 20],
      tipRgb: [164, 76, 34],
      shadowRgb: [50, 18, 8],
      highlightRgb: [198, 108, 54],
      sheen: 0.62,
      sheenRoughness: 0.34,
      sheenColor: '#cc7b44',
    },
    irisWarmth: 0.08,
  },

  black: {
    seed: 404,
    fallbackColor: 0x1e2028,
    // Deep raven obsidian with crisp silky muscle sheen (readable, never crushed pitch-black)
    baseRgb: [31, 33, 41],
    warmRgb: [42, 45, 56],
    deepRgb: [23, 25, 31],
    hairPalette: [
      { rgb: [21, 22, 28], alpha: 0.2, width: 1.35, count: 5200 },
      { rgb: [30, 32, 40], alpha: 0.24, width: 1.1, count: 7600 },
      { rgb: [38, 41, 51], alpha: 0.24, width: 0.95, count: 8600 },
      { rgb: [47, 51, 63], alpha: 0.18, width: 0.82, count: 6400 },
      { rgb: [60, 66, 80], alpha: 0.13, width: 0.7, count: 4000 },
      { rgb: [41, 38, 40], alpha: 0.1, width: 0.65, count: 2400 },
    ],
    dapple: null,
    roughRange: [0.48, 0.62],
    bumpScale: 0.0068,
    sheen: 0.62,
    sheenRoughness: 0.55,
    sheenColor: '#7c8ca8',
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    envMapIntensity: 0.9,
    points: {
      fallbackColor: 0x1c1e26,
      baseRgb: [28, 30, 38],
      warmRgb: [40, 43, 53],
      deepRgb: [21, 23, 29],
      highlightRgb: [56, 62, 76],
      sheen: 0.56,
      sheenRoughness: 0.56,
      sheenColor: '#7585a0',
    },
    muzzle: {
      fallbackColor: 0x2b2d34,
      baseRgb: [43, 45, 52],
      warmRgb: [55, 57, 65],
      deepRgb: [32, 33, 39],
      mottleRgb: [65, 67, 75],
      mottleStrength: 0.14,
      sheenColor: '#747a88',
    },
    hair: {
      fallbackColor: 0x1b1d24,
      rootRgb: [18, 20, 26],
      midRgb: [30, 33, 42],
      tipRgb: [43, 48, 60],
      shadowRgb: [13, 14, 19],
      highlightRgb: [72, 80, 98],
      sheen: 0.66,
      sheenRoughness: 0.3,
      sheenColor: '#8191ad',
    },
    irisWarmth: -0.02,
  },

  palomino: {
    seed: 505,
    fallbackColor: 0xc8923e,
    // Rich warm honey-gold palomino with luminous champagne sheen
    baseRgb: [198, 144, 62],
    warmRgb: [222, 172, 86],
    deepRgb: [148, 98, 36],
    hairPalette: [
      { rgb: [142, 92, 34], alpha: 0.17, width: 1.35, count: 4800 },
      { rgb: [176, 122, 48], alpha: 0.22, width: 1.1, count: 7400 },
      { rgb: [200, 146, 64], alpha: 0.24, width: 0.95, count: 8600 },
      { rgb: [220, 170, 84], alpha: 0.21, width: 0.82, count: 7000 },
      { rgb: [236, 194, 114], alpha: 0.17, width: 0.7, count: 4800 },
      { rgb: [246, 216, 148], alpha: 0.12, width: 0.6, count: 2600 },
    ],
    dapple: {
      countPrimary: 68,
      countSecondary: 44,
      centerRgb: [234, 192, 110],
      haloRgb: [164, 112, 46],
      centerAlpha: 0.14,
      haloAlpha: 0.06,
    },
    roughRange: [0.49, 0.64],
    bumpScale: 0.007,
    sheen: 0.58,
    sheenRoughness: 0.58,
    sheenColor: '#f0ce8c',
    clearcoat: 0.04,
    clearcoatRoughness: 0.58,
    envMapIntensity: 0.85,
    points: {
      fallbackColor: 0xa67330,
      baseRgb: [166, 115, 48],
      warmRgb: [194, 142, 68],
      deepRgb: [130, 84, 30],
      highlightRgb: [216, 168, 92],
      sheen: 0.52,
      sheenRoughness: 0.58,
      sheenColor: '#e6c282',
    },
    muzzle: {
      fallbackColor: 0x554740,
      baseRgb: [85, 71, 64],
      warmRgb: [108, 91, 82],
      deepRgb: [62, 52, 47],
      mottleRgb: [128, 108, 98],
      mottleStrength: 0.22,
      sheenColor: '#a89488',
    },
    hair: {
      fallbackColor: 0xe2d8c5,
      rootRgb: [188, 172, 144],
      midRgb: [224, 214, 194],
      tipRgb: [242, 236, 224],
      shadowRgb: [158, 142, 116],
      highlightRgb: [249, 245, 236],
      sheen: 0.64,
      sheenRoughness: 0.34,
      sheenColor: '#f8f2e4',
    },
    irisWarmth: 0.1,
  },
};

// ============================================================================
// Offscreen Canvas Cache (fast coat switching with zero GPU texture leaks)
// ============================================================================

const sharedCanvasCache = new Map();
const coatCanvasCache = new Map();

function createCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

function get2DContext(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  return canvas.getContext('2d');
}

function getCachedCanvas(cache, key, builder) {
  if (cache.has(key)) return cache.get(key);
  const canvas = builder();
  if (canvas) {
    cache.set(key, canvas);
  }
  return canvas;
}

function makeTexture(canvas, options, tracker) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (options.flipY !== undefined) {
    tex.flipY = options.flipY;
  }
  tex.wrapS = options.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = options.wrapT ?? THREE.RepeatWrapping;
  tex.anisotropy = options.anisotropy ?? 4;
  tex.needsUpdate = true;
  if (tracker) tracker.push(tex);
  return tex;
}

// ============================================================================
// Deterministic PRNG & Seamless Periodic Noise Utilities
// ============================================================================

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Seamless tileable 2D value noise over [0, 1) x [0, 1) with integer periods.
 */
function tileableValueNoise(u, v, periodX, periodY, seed) {
  const fx = ((u % 1) + 1) % 1 * periodX;
  const fy = ((v % 1) + 1) % 1 * periodY;
  const x0 = Math.floor(fx) % periodX;
  const y0 = Math.floor(fy) % periodY;
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const tx = fade(fx - Math.floor(fx));
  const ty = fade(fy - Math.floor(fy));

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  const nx0 = lerp(n00, n10, tx);
  const nx1 = lerp(n01, n11, tx);
  return lerp(nx0, nx1, ty);
}

/**
 * Seamless tileable multi-octave FBM in [0, 1].
 */
function tileableFbm(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableValueNoise(u, v, period, period, seed + i * 79);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/**
 * Shared seamless organic hair flow angle so albedo, bump, and roughness align.
 */
function coatHairFlowAngle(u, v) {
  const tau = Math.PI * 2;
  const drift =
    0.15 * Math.sin(u * tau * 2.0 + v * tau * 1.0) +
    0.09 * Math.cos(u * tau * 3.0 - v * tau * 2.0 + 1.15) +
    0.05 * Math.sin(u * tau * 1.0 + v * tau * 3.0 - 0.65);
  return Math.PI * 0.5 + drift;
}

/**
 * Draw a short hair stroke with toroidal wrap across canvas borders so edges tile seamlessly.
 */
function addWrappedStroke(ctx, x0, y0, x1, y1, size) {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);

  const wrapLeft = x0 < 0 || x1 < 0;
  const wrapRight = x0 > size || x1 > size;
  const wrapTop = y0 < 0 || y1 < 0;
  const wrapBottom = y0 > size || y1 > size;

  if (wrapLeft) {
    ctx.moveTo(x0 + size, y0);
    ctx.lineTo(x1 + size, y1);
  } else if (wrapRight) {
    ctx.moveTo(x0 - size, y0);
    ctx.lineTo(x1 - size, y1);
  }

  if (wrapTop) {
    ctx.moveTo(x0, y0 + size);
    ctx.lineTo(x1, y1 + size);
  } else if (wrapBottom) {
    ctx.moveTo(x0, y0 - size);
    ctx.lineTo(x1, y1 - size);
  }
}

/**
 * Draw a short hair stroke with horizontal-only wrap (for V-clamped textures like coatDarkPoints
 * so dark lower-leg strokes never wrap onto the upper coat-matching seam at y = 0).
 */
function addWrappedStrokeX(ctx, x0, y0, x1, y1, size) {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  if (x0 < 0 || x1 < 0) {
    ctx.moveTo(x0 + size, y0);
    ctx.lineTo(x1 + size, y1);
  } else if (x0 > size || x1 > size) {
    ctx.moveTo(x0 - size, y0);
    ctx.lineTo(x1 - size, y1);
  }
}

function rgbaStr(rgb, alpha) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

// ============================================================================
// Coat Albedo Generator (1024x1024, Seamless Tileable + Soft Cloud Dapples)
// ============================================================================

/**
 * Paint soft, cloudy, organically overlapping equine dapple rosettes onto the coat canvas
 * (seamlessly wrapped across all 4 borders). Uses feathered multi-scale Gaussian puffs
 * instead of sharp polygonal Voronoi walls so dapples look soft, silky, and biological.
 */
function paintSoftEquineDapples(ctx, size, dapple, seed) {
  const rand = mulberry32(seed + 7711);
  const spots = [];

  const pushLayer = (count, minRx, maxRx, minRy, maxRy, weightMul) => {
    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      // Broad organic clustering so dapples breathe softly across the coat
      const cluster = smoothstep(0.22, 0.8, tileableFbm(u, v, 3, 3, seed + 2207));
      if (rand() > 0.28 + cluster * 0.78) continue;
      spots.push({
        cx: u * size,
        cy: v * size,
        rx: (minRx + rand() * (maxRx - minRx)) * size,
        ry: (minRy + rand() * (maxRy - minRy)) * size,
        angle: (rand() - 0.5) * 0.48,
        strength: (0.42 + rand() * 0.58) * (0.45 + 0.55 * cluster) * weightMul,
      });
    }
  };

  pushLayer(dapple.countPrimary, 0.026, 0.05, 0.032, 0.062, 1.0);
  pushLayer(dapple.countSecondary, 0.015, 0.028, 0.018, 0.034, 0.72);

  const drawWrappedSpot = (spot, drawFn, padR) => {
    const offsetsX = [0];
    const offsetsY = [0];
    if (spot.cx < padR) offsetsX.push(size);
    else if (spot.cx > size - padR) offsetsX.push(-size);
    if (spot.cy < padR) offsetsY.push(size);
    else if (spot.cy > size - padR) offsetsY.push(-size);

    for (let ix = 0; ix < offsetsX.length; ix++) {
      for (let iy = 0; iy < offsetsY.length; iy++) {
        drawFn(spot.cx + offsetsX[ix], spot.cy + offsetsY[iy]);
      }
    }
  };

  // Pass 1: Feather-soft smoky peripheral mist rings (gentle ambient halo, never hard lines!)
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const maxR = Math.max(s.rx, s.ry) * 1.48;
    const haloA = dapple.haloAlpha * s.strength;
    if (haloA < 0.01) continue;

    drawWrappedSpot(
      s,
      (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.scale(s.rx / maxR, s.ry / maxR);
        const grad = ctx.createRadialGradient(0, 0, maxR * 0.35, 0, 0, maxR * 1.45);
        grad.addColorStop(0.0, rgbaStr(dapple.haloRgb, 0));
        grad.addColorStop(0.45, rgbaStr(dapple.haloRgb, haloA));
        grad.addColorStop(0.76, rgbaStr(dapple.haloRgb, haloA * 0.45));
        grad.addColorStop(1.0, rgbaStr(dapple.haloRgb, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
      maxR * 1.5
    );
  }

  // Pass 2: Soft luminous pearlescent dapple centers (cloudy Gaussian falloff)
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const maxR = Math.max(s.rx, s.ry);
    const centerA = dapple.centerAlpha * s.strength;
    if (centerA < 0.01) continue;

    drawWrappedSpot(
      s,
      (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.scale(s.rx / maxR, s.ry / maxR);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, maxR);
        grad.addColorStop(0.0, rgbaStr(dapple.centerRgb, centerA));
        grad.addColorStop(0.42, rgbaStr(dapple.centerRgb, centerA * 0.64));
        grad.addColorStop(0.78, rgbaStr(dapple.centerRgb, centerA * 0.16));
        grad.addColorStop(1.0, rgbaStr(dapple.centerRgb, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, maxR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
      maxR * 1.08
    );
  }
}

function buildCoatAlbedoCanvas(profile) {
  const size = 1024;
  const baseSize = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  // Step 1: Smooth seamless low/mid-frequency tonal richness at 512x512
  const baseCanvas = createCanvas(baseSize, baseSize);
  const baseCtx = get2DContext(baseCanvas);
  if (!baseCtx) return null;

  const img = baseCtx.createImageData(baseSize, baseSize);
  const data = img.data;
  const { baseRgb, warmRgb, deepRgb, dapple, seed } = profile;

  for (let y = 0; y < baseSize; y++) {
    const v = y / baseSize;
    for (let x = 0; x < baseSize; x++) {
      const u = x / baseSize;

      // Subtle organic skin/coat depth variation (smooth, never blotchy)
      const broad = tileableFbm(u, v, 3, 3, seed + 17);
      const med = tileableFbm(u, v, 7, 3, seed + 211);
      const fine = tileableValueNoise(u, v, 24, 24, seed + 467);

      const warmth = smoothstep(0.28, 0.76, broad * 0.68 + med * 0.32);
      const depth = smoothstep(0.24, 0.78, (1 - broad) * 0.5 + med * 0.5);

      let r = lerp(baseRgb[0], warmRgb[0], warmth * 0.48);
      let g = lerp(baseRgb[1], warmRgb[1], warmth * 0.48);
      let b = lerp(baseRgb[2], warmRgb[2], warmth * 0.48);

      r = lerp(r, deepRgb[0], depth * 0.32);
      g = lerp(g, deepRgb[1], depth * 0.32);
      b = lerp(b, deepRgb[2], depth * 0.32);

      // Subtle micro tonal grain so base coat feels organic
      const micro = (fine - 0.5) * 7;
      r += micro;
      g += micro * 0.94;
      b += micro * 0.88;

      const idx = (y * baseSize + x) * 4;
      data[idx] = clamp(Math.round(r), 0, 255);
      data[idx + 1] = clamp(Math.round(g), 0, 255);
      data[idx + 2] = clamp(Math.round(b), 0, 255);
      data[idx + 3] = 255;
    }
  }

  baseCtx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(baseCanvas, 0, 0, size, size);

  // Step 2: Soft cloudy overlapping dapple rosettes (dappleGrey + whisper-soft on chestnut/palomino)
  if (dapple) {
    paintSoftEquineDapples(ctx, size, dapple, seed);
  }

  // Step 3: Layered silky directional horsehair micro-strokes at full 1024x1024
  const rand = mulberry32(seed + 9001);
  ctx.lineCap = 'round';

  for (let bIdx = 0; bIdx < profile.hairPalette.length; bIdx++) {
    const bucket = profile.hairPalette[bIdx];
    ctx.strokeStyle = rgbaStr(bucket.rgb, bucket.alpha);
    ctx.lineWidth = bucket.width;
    ctx.beginPath();

    for (let i = 0; i < bucket.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const u = x / size;
      const v = y / size;
      const angle = coatHairFlowAngle(u, v) + (rand() - 0.5) * 0.2;
      const len = 10 + rand() * 15;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStroke(ctx, x - dx * 0.5, y - dy * 0.5, x + dx * 0.5, y + dy * 0.5, size);
    }
    ctx.stroke();
  }

  return canvas;
}

// ============================================================================
// Coat Bump Map (1024x1024, Linear, Silky Directional Grain + Muscle Undulation)
// ============================================================================

function buildCoatBumpCanvas() {
  const size = 1024;
  const lowSize = 256;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  // Smooth gentle organic subcutaneous skin undulation (subtler so fine silky hair grain leads)
  const lowCanvas = createCanvas(lowSize, lowSize);
  const lowCtx = get2DContext(lowCanvas);
  if (!lowCtx) return null;

  const img = lowCtx.createImageData(lowSize, lowSize);
  const data = img.data;
  for (let y = 0; y < lowSize; y++) {
    const v = y / lowSize;
    for (let x = 0; x < lowSize; x++) {
      const u = x / lowSize;
      const undulation = tileableFbm(u, v, 4, 3, 701);
      const val = clamp(Math.round(120 + undulation * 16), 0, 255);
      const idx = (y * lowSize + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  lowCtx.putImageData(img, 0, 0);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(lowCanvas, 0, 0, size, size);

  // Crisp fine silky directional horsehair grain
  const rand = mulberry32(7703);
  ctx.lineCap = 'round';
  const layers = [
    { grey: 96, alpha: 0.17, width: 1.15, count: 11000 },
    { grey: 160, alpha: 0.17, width: 1.0, count: 11000 },
    { grey: 184, alpha: 0.13, width: 0.72, count: 8000 },
    { grey: 82, alpha: 0.12, width: 0.78, count: 6500 },
  ];

  for (const layer of layers) {
    ctx.strokeStyle = `rgba(${layer.grey},${layer.grey},${layer.grey},${layer.alpha})`;
    ctx.lineWidth = layer.width;
    ctx.beginPath();
    for (let i = 0; i < layer.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const angle = coatHairFlowAngle(x / size, y / size) + (rand() - 0.5) * 0.18;
      const len = 10 + rand() * 14;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStroke(ctx, x - dx * 0.5, y - dy * 0.5, x + dx * 0.5, y + dy * 0.5, size);
    }
    ctx.stroke();
  }

  return canvas;
}

// ============================================================================
// Coat Roughness Map (512x512, Linear, Silky Satin Equine Sheen)
// ============================================================================

function buildCoatRoughnessCanvas(profile) {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const [rMin, rMax] = profile.roughRange;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Smooth satin sheen patches (smoother over sleek muscle planes)
      const macro = tileableFbm(u, v, 4, 3, profile.seed + 3109);
      const micro = tileableValueNoise(u, v, 24, 24, profile.seed + 3517);
      const rough = lerp(rMin, rMax, clamp(macro * 0.78 + micro * 0.22, 0, 1));
      const byteVal = clamp(Math.round(rough * 255), 0, 255);
      const idx = (y * size + x) * 4;
      data[idx] = byteVal;
      data[idx + 1] = byteVal;
      data[idx + 2] = byteVal;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp directional micro-sheen streaks along hair flow (breaks up broad highlights into silky coat grain)
  const rand = mulberry32(profile.seed + 4129);
  ctx.lineCap = 'round';
  const lowByte = clamp(Math.round((rMin - 0.04) * 255), 55, 220);
  const highByte = clamp(Math.round((rMax + 0.04) * 255), 80, 240);

  const passes = [
    { g: lowByte, alpha: 0.18, width: 0.85, count: 5800 },
    { g: highByte, alpha: 0.15, width: 0.95, count: 5200 },
  ];

  for (const pass of passes) {
    ctx.strokeStyle = `rgba(${pass.g},${pass.g},${pass.g},${pass.alpha})`;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (let i = 0; i < pass.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const angle = coatHairFlowAngle(x / size, y / size) + (rand() - 0.5) * 0.18;
      const len = 6 + rand() * 8;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStroke(ctx, x - dx * 0.5, y - dy * 0.5, x + dx * 0.5, y + dy * 0.5, size);
    }
    ctx.stroke();
  }

  return canvas;
}

// ============================================================================
// Dark Points Coat Albedo (512x512, V-Clamped Feathered Coat -> Dark Points)
// ============================================================================

function buildDarkPointsAlbedoCanvas(profile) {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const { baseRgb: coatBase, warmRgb: coatWarm, deepRgb: coatDeep, dapple, seed } = profile;
  const { baseRgb, warmRgb, deepRgb, highlightRgb } = profile.points;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Match average coat tonal lift on dappled coats so y = 0 (v = 1) blends invisibly at the seam
  const dappleLift = dapple ? dapple.centerAlpha * 0.22 : 0;

  for (let y = 0; y < size; y++) {
    // flipY = true: y = 0 -> v = 1 (upper/base seam meeting coat), y = size -> v = 0 (lower leg / ear tip)
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Exact coat-matching tonal formula at upper seam (v -> 0)
      const cBroad = tileableFbm(u, v, 3, 3, seed + 17);
      const cMed = tileableFbm(u, v, 7, 3, seed + 211);
      const cWarmth = smoothstep(0.28, 0.76, cBroad * 0.68 + cMed * 0.32);
      const cDepth = smoothstep(0.24, 0.78, (1 - cBroad) * 0.5 + cMed * 0.5);

      let cr = lerp(coatBase[0], coatWarm[0], cWarmth * 0.48);
      let cg = lerp(coatBase[1], coatWarm[1], cWarmth * 0.48);
      let cb = lerp(coatBase[2], coatWarm[2], cWarmth * 0.48);

      cr = lerp(cr, coatDeep[0], cDepth * 0.32);
      cg = lerp(cg, coatDeep[1], cDepth * 0.32);
      cb = lerp(cb, coatDeep[2], cDepth * 0.32);

      if (dapple && dappleLift > 0.001) {
        const dSoft = smoothstep(0.32, 0.78, tileableFbm(u, v, 8, 2, seed + 2207));
        const lift = dappleLift * (0.45 + 0.55 * dSoft);
        cr = lerp(cr, dapple.centerRgb[0], lift);
        cg = lerp(cg, dapple.centerRgb[1], lift);
        cb = lerp(cb, dapple.centerRgb[2], lift);
      }

      // Rich sleek lower-leg / ear-tip dark point tone (smooth, tight tendon hair)
      const broad = tileableFbm(u, v, 4, 3, seed + 5011);
      const fine = tileableValueNoise(u, v, 24, 24, seed + 5309);
      const tWarm = smoothstep(0.28, 0.76, broad);
      const tDeep = smoothstep(0.24, 0.74, 1 - broad);

      let pr = lerp(baseRgb[0], warmRgb[0], tWarm * 0.36);
      let pg = lerp(baseRgb[1], warmRgb[1], tWarm * 0.36);
      let pb = lerp(baseRgb[2], warmRgb[2], tWarm * 0.36);

      pr = lerp(pr, deepRgb[0], tDeep * 0.26);
      pg = lerp(pg, deepRgb[1], tDeep * 0.26);
      pb = lerp(pb, deepRgb[2], tDeep * 0.26);

      // Silky, airbrushed organic vertical fade over top ~32% (v: 0 -> 0.34), zero harsh spikes
      const organicWave = (tileableFbm(u, 0.25, 4, 2, seed + 5503) - 0.5) * 0.055;
      const fineFeather = (tileableValueNoise(u, v * 0.6, 36, 6, seed + 5617) - 0.5) * 0.028;
      const edgeMask = smoothstep(0.01, 0.055, v);
      const blend =
        smoothstep(0.02, 0.35, v + (organicWave + fineFeather) * edgeMask) * edgeMask;

      const jitter = (fine - 0.5) * 7;
      const r = lerp(cr, pr, blend) + jitter;
      const g = lerp(cg, pg, blend) + jitter * 0.96;
      const b = lerp(cb, pb, blend) + jitter * 0.92;

      const idx = (y * size + x) * 4;
      data[idx] = clamp(Math.round(r), 0, 255);
      data[idx + 1] = clamp(Math.round(g), 0, 255);
      data[idx + 2] = clamp(Math.round(b), 0, 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Feather subtle soft dapple mist only in the top coat-matching collar on dappleGrey
  if (dapple && dapple.centerAlpha >= 0.25) {
    const dRand = mulberry32(seed + 5779);
    for (let i = 0; i < 26; i++) {
      const cx = dRand() * size;
      const cy = dRand() * size * 0.17;
      const rx = (0.02 + dRand() * 0.026) * size;
      const ry = rx * (1.15 + dRand() * 0.2);
      const fadeY = 1 - smoothstep(0.04, 0.19, cy / size);
      const a = dapple.centerAlpha * 0.52 * fadeY * (0.5 + dRand() * 0.5);
      if (a < 0.015) continue;
      const drawPuff = (px) => {
        ctx.save();
        ctx.translate(px, cy);
        ctx.scale(rx / ry, 1);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
        g.addColorStop(0.0, rgbaStr(dapple.centerRgb, a));
        g.addColorStop(0.55, rgbaStr(dapple.centerRgb, a * 0.4));
        g.addColorStop(1.0, rgbaStr(dapple.centerRgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, ry, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawPuff(cx);
      if (cx < rx * 1.2) drawPuff(cx + size);
      else if (cx > size - rx * 1.2) drawPuff(cx - size);
    }
  }

  // Tight sleek short directional hairs (horizontal wrap only so bottom never bleeds to top seam!)
  const rand = mulberry32(seed + 5813);
  ctx.lineCap = 'round';

  // Pass 1: Upper coat-toned hair strokes feathering gracefully downward across the transition zone
  const coatStrokes = [
    { rgb: coatDeep, alpha: 0.18, width: 1.0, count: 1400 },
    { rgb: coatBase, alpha: 0.26, width: 0.95, count: 2400 },
    { rgb: coatWarm, alpha: 0.2, width: 0.8, count: 1600 },
  ];
  for (const s of coatStrokes) {
    ctx.strokeStyle = rgbaStr(s.rgb, s.alpha);
    ctx.lineWidth = s.width;
    ctx.beginPath();
    for (let i = 0; i < s.count; i++) {
      const x = rand() * size;
      // Concentrated near upper seam (y = 0..0.30*size) with feathered falloff
      const yNorm = Math.pow(rand(), 1.45) * 0.31;
      const y = yNorm * size;
      const angle = Math.PI * 0.5 + (rand() - 0.5) * 0.18;
      const len = 6 + rand() * 11;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStrokeX(ctx, x - dx * 0.35, Math.max(0, y - dy * 0.35), x + dx * 0.65, y + dy * 0.65, size);
    }
    ctx.stroke();
  }

  // Pass 2: Lower dark-point hair strokes feathering softly upward into the transition (clear of y = 0)
  const pointStrokes = [
    { rgb: deepRgb, alpha: 0.22, width: 1.1, count: 3000 },
    { rgb: baseRgb, alpha: 0.24, width: 0.95, count: 3600 },
    { rgb: warmRgb, alpha: 0.2, width: 0.85, count: 3000 },
    { rgb: highlightRgb, alpha: 0.14, width: 0.7, count: 1700 },
  ];

  for (const s of pointStrokes) {
    ctx.strokeStyle = rgbaStr(s.rgb, s.alpha);
    ctx.lineWidth = s.width;
    ctx.beginPath();
    for (let i = 0; i < s.count; i++) {
      const x = rand() * size;
      // Start smoothly below upper seam so hair strands feather organically across y = 0.08..0.34
      const uRand = rand();
      const yNorm = uRand < 0.22 ? 0.08 + Math.pow(rand(), 0.7) * 0.26 : 0.26 + rand() * 0.74;
      const y = yNorm * size;
      const angle = Math.PI * 0.5 + (rand() - 0.5) * 0.2;
      const len = 5 + rand() * 8;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      const y0 = Math.max(size * 0.05, y - dy * 0.5);
      const y1 = Math.min(size, y + dy * 0.5);
      addWrappedStrokeX(ctx, x - dx * 0.5, y0, x + dx * 0.5, y1, size);
    }
    ctx.stroke();
  }

  return canvas;
}

// ============================================================================
// Velvety Muzzle Albedo & Fine-Pore Bump (512x512)
// ============================================================================

function buildMuzzleAlbedoCanvas(profile) {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const { baseRgb, warmRgb, deepRgb, mottleRgb, mottleStrength } = profile.muzzle;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const soft = tileableFbm(u, v, 5, 3, profile.seed + 6101);
      const mottle = smoothstep(0.48, 0.82, tileableFbm(u, v, 7, 3, profile.seed + 6427));
      const pores = tileableValueNoise(u, v, 48, 48, profile.seed + 6899);

      let r = lerp(deepRgb[0], warmRgb[0], soft);
      let g = lerp(deepRgb[1], warmRgb[1], soft);
      let b = lerp(deepRgb[2], warmRgb[2], soft);

      r = lerp(r, baseRgb[0], 0.35);
      g = lerp(g, baseRgb[1], 0.35);
      b = lerp(b, baseRgb[2], 0.35);

      r = lerp(r, mottleRgb[0], mottle * mottleStrength);
      g = lerp(g, mottleRgb[1], mottle * mottleStrength);
      b = lerp(b, mottleRgb[2], mottle * mottleStrength);

      const poreDelta = (pores - 0.5) * 9;
      const idx = (y * size + x) * 4;
      data[idx] = clamp(Math.round(r + poreDelta), 0, 255);
      data[idx + 1] = clamp(Math.round(g + poreDelta), 0, 255);
      data[idx + 2] = clamp(Math.round(b + poreDelta), 0, 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Ultra-fine velvety peach-fuzz micro-hairs
  const rand = mulberry32(profile.seed + 7121);
  ctx.strokeStyle = rgbaStr(warmRgb, 0.12);
  ctx.lineWidth = 0.65;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = 2.2 + rand() * 3.0;
    addWrappedStroke(ctx, x, y, x + Math.cos(angle) * len, y + Math.sin(angle) * len, size);
  }
  ctx.stroke();

  return canvas;
}

function buildMuzzleBumpCanvas() {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Supple soft skin creases + microscopic velvety pores
      const skinFold = tileableFbm(u, v, 6, 3, 8111);
      const finePore = tileableValueNoise(u, v, 56, 56, 8423);
      const micro = tileableValueNoise(u, v, 96, 96, 8719);
      const val = clamp(Math.round(92 + skinFold * 42 + finePore * 26 + micro * 14), 0, 255);
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ============================================================================
// Keratin Hoof Textures (512x512, Dark & Ivory-Amber Horn + Striations + Rings)
// ============================================================================

function buildHoofAlbedoCanvas(isLight) {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const palette = isLight
    ? {
        seed: 9101,
        coronary: [174, 152, 120],
        top: [194, 171, 134],
        mid: [184, 158, 120],
        bottom: [162, 140, 108],
        dust: [152, 136, 112],
        darkStreak: [126, 98, 66],
        midStreak: [154, 126, 90],
        lightStreak: [224, 208, 178],
        ringDark: [164, 140, 106],
        ringStrength: 0.055,
      }
    : {
        seed: 9203,
        coronary: [66, 63, 66],
        top: [52, 50, 54],
        mid: [44, 42, 46],
        bottom: [48, 45, 43],
        dust: [88, 80, 72],
        darkStreak: [24, 23, 26],
        midStreak: [62, 58, 56],
        lightStreak: [86, 80, 75],
        ringDark: [30, 29, 32],
        ringStrength: 0.07,
      };

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    // With flipY = true: y = 0 (v = 1.0) is top/coronary band (v ~ 0.94);
    // y = 0.92*size (v = 0.08) is ground-bearing rim; y > 0.92*size (v < 0.08) is concave sole & frog
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Vertical horn profile from coronary band to ground rim and recessed sole
      let r;
      let g;
      let b;
      if (v < 0.12) {
        const t = smoothstep(0.0, 0.12, v);
        r = lerp(palette.coronary[0], palette.top[0], t);
        g = lerp(palette.coronary[1], palette.top[1], t);
        b = lerp(palette.coronary[2], palette.top[2], t);
      } else if (v < 0.76) {
        const t = (v - 0.12) / 0.64;
        r = lerp(palette.top[0], palette.mid[0], t);
        g = lerp(palette.top[1], palette.mid[1], t);
        b = lerp(palette.top[2], palette.mid[2], t);
      } else {
        const t = clamp((v - 0.76) / 0.24, 0, 1);
        r = lerp(palette.mid[0], palette.bottom[0], t);
        g = lerp(palette.mid[1], palette.bottom[1], t);
        b = lerp(palette.mid[2], palette.bottom[2], t);
      }

      // Strong organic vertical keratin fiber modulation (dominant natural hoof grain!)
      const hornNoise = tileableFbm(u, v * 0.45, 6, 3, palette.seed + 19);
      const verticalCoarse = tileableValueNoise(u, v * 0.06, 28, 3, palette.seed + 37);
      const verticalFine = tileableValueNoise(u, v * 0.08, 84, 3, palette.seed + 53);

      // Whisper-subtle horizontal coronary growth rings (never harsh horizontal banding!)
      const ringWave = Math.sin(
        (v * 5.0 + (tileableValueNoise(u, v, 3, 3, palette.seed + 89) - 0.5) * 0.55) * Math.PI * 2
      );
      const ringFactor =
        smoothstep(0.35, 0.98, ringWave) * palette.ringStrength * (1 - smoothstep(0.84, 0.96, v));

      r = lerp(r, palette.ringDark[0], ringFactor);
      g = lerp(g, palette.ringDark[1], ringFactor);
      b = lerp(b, palette.ringDark[2], ringFactor);

      const grainShift =
        (hornNoise - 0.5) * 14 + (verticalCoarse - 0.5) * 24 + (verticalFine - 0.5) * 20;
      r += grainShift;
      g += grainShift * 0.94;
      b += grainShift * 0.86;

      // Subtle dusty earth edge right near ground-bearing rim & weathered sole
      const dustNoise = tileableFbm(u, v, 8, 2, palette.seed + 137);
      const dustAmt = smoothstep(0.8, 0.98, v + (dustNoise - 0.5) * 0.12) * 0.52;
      r = lerp(r, palette.dust[0], dustAmt);
      g = lerp(g, palette.dust[1], dustAmt);
      b = lerp(b, palette.dust[2], dustAmt);

      const idx = (y * size + x) * 4;
      data[idx] = clamp(Math.round(r), 0, 255);
      data[idx + 1] = clamp(Math.round(g), 0, 255);
      data[idx + 2] = clamp(Math.round(b), 0, 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp natural vertical keratin striations running coronary -> sole
  const rand = mulberry32(palette.seed + 401);
  const passes = [
    { rgb: palette.darkStreak, alpha: isLight ? 0.34 : 0.28, width: 1.6, count: 260 },
    { rgb: palette.midStreak, alpha: isLight ? 0.28 : 0.22, width: 1.3, count: 240 },
    { rgb: palette.lightStreak, alpha: isLight ? 0.28 : 0.22, width: 1.0, count: 240 },
    { rgb: palette.darkStreak, alpha: isLight ? 0.22 : 0.18, width: 0.75, count: 300 },
  ];

  for (const pass of passes) {
    ctx.strokeStyle = rgbaStr(pass.rgb, pass.alpha);
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (let i = 0; i < pass.count; i++) {
      const x = rand() * size;
      const sway = (rand() - 0.5) * 3.5;
      const y0 = rand() * size * 0.1;
      const y1 = size * (0.82 + rand() * 0.18);
      ctx.moveTo(x, y0);
      ctx.quadraticCurveTo(x + sway * 0.5, (y0 + y1) * 0.5, x + sway, y1);
      if (x < 6) {
        ctx.moveTo(x + size, y0);
        ctx.quadraticCurveTo(x + size + sway * 0.5, (y0 + y1) * 0.5, x + size + sway, y1);
      } else if (x > size - 6) {
        ctx.moveTo(x - size, y0);
        ctx.quadraticCurveTo(x - size + sway * 0.5, (y0 + y1) * 0.5, x - size + sway, y1);
      }
    }
    ctx.stroke();
  }

  return canvas;
}

function buildHoofBumpCanvas() {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Dominant vertical keratin horn striations + whisper-subtle horizontal growth rings
      const verticalCoarse = tileableValueNoise(u, v * 0.06, 32, 3, 9311);
      const verticalFibers = tileableValueNoise(u, v * 0.08, 84, 3, 9323);
      const ringWave = Math.sin(
        (v * 5.0 + (tileableValueNoise(u, v, 3, 3, 9343) - 0.5) * 0.55) * Math.PI * 2
      );
      const ringMask = 1 - smoothstep(0.84, 0.96, v);
      const microWear = tileableValueNoise(u, v, 36, 36, 9377) * smoothstep(0.76, 0.98, v);
      const val = clamp(
        Math.round(
          124 +
            (verticalCoarse - 0.5) * 34 +
            (verticalFibers - 0.5) * 46 +
            ringWave * 5 * ringMask +
            (microWear - 0.5) * 20
        ),
        0,
        255
      );
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp vertical keratin ridge lines
  const rand = mulberry32(9403);
  ctx.strokeStyle = 'rgba(188,188,188,0.28)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const sway = (rand() - 0.5) * 3.0;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + sway, size);
  }
  ctx.stroke();

  return canvas;
}

function buildHoofRoughnessCanvas() {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Slightly glossier periople band near top (~0.39), satin wall (~0.48), dusty matte rim & sole (~0.66)
      const baseRough = v < 0.14 ? lerp(0.39, 0.46, v / 0.14) : lerp(0.46, 0.52, clamp((v - 0.14) / 0.78, 0, 1));
      const dustMask = smoothstep(0.74, 0.96, v + (tileableFbm(u, v, 8, 2, 9511) - 0.5) * 0.14);
      const grain = (tileableValueNoise(u, v * 0.12, 48, 4, 9551) - 0.5) * 0.08;
      const rough = clamp(lerp(baseRough + grain, 0.66, dustMask * 0.8), 0.32, 0.78);
      const byteVal = Math.round(rough * 255);
      const idx = (y * size + x) * 4;
      data[idx] = byteVal;
      data[idx + 1] = byteVal;
      data[idx + 2] = byteVal;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ============================================================================
// Multi-Strand Fibrous Hair Generator for Mane & Tail (512x512)
// ============================================================================

function buildHairBundleCanvases(profile, variant) {
  const size = 512;
  const isTail = variant === 'tail';
  const seed = profile.seed + (isTail ? 12301 : 11213);

  const albedoCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const alphaCanvas = createCanvas(size, size);
  const aCtx = get2DContext(albedoCanvas);
  const bCtx = get2DContext(bumpCanvas);
  const mCtx = get2DContext(alphaCanvas);
  if (!aCtx || !bCtx || !mCtx) return null;

  const { rootRgb, midRgb, tipRgb, shadowRgb, highlightRgb } = profile.hair;

  // 1. Base root-to-tip gradient on albedo + mid-grey base on bump
  const grad = aCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, rgbaStr(rootRgb, 1));
  grad.addColorStop(0.32, rgbaStr(midRgb, 1));
  grad.addColorStop(0.75, rgbaStr(midRgb, 1));
  grad.addColorStop(1.0, rgbaStr(tipRgb, 1));
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // 2. Macro tress / lock light-and-shadow modulation (seamlessly periodic in X)
  const lockCount = isTail ? 12 : 16;
  const waveAmp = isTail ? 13 : 9;
  const waveFreq = isTail ? 1.35 : 1.1;

  for (let l = 0; l < lockCount; l++) {
    const baseX = (l / lockCount) * size;
    const lockW = size / lockCount;
    const phase = l * 0.9;

    // Dark recessed crevice between locks
    const drawLockShadow = (offsetX) => {
      aCtx.strokeStyle = rgbaStr(shadowRgb, 0.36);
      aCtx.lineWidth = lockW * 0.34;
      aCtx.beginPath();
      for (let step = 0; step <= 16; step++) {
        const t = step / 16;
        const y = t * size;
        const x = baseX + offsetX + Math.sin(t * Math.PI * 2 * waveFreq + phase) * waveAmp * t;
        if (step === 0) aCtx.moveTo(x, y);
        else aCtx.lineTo(x, y);
      }
      aCtx.stroke();

      bCtx.strokeStyle = 'rgba(58,58,58,0.42)';
      bCtx.lineWidth = lockW * 0.34;
      bCtx.beginPath();
      for (let step = 0; step <= 16; step++) {
        const t = step / 16;
        const y = t * size;
        const x = baseX + offsetX + Math.sin(t * Math.PI * 2 * waveFreq + phase) * waveAmp * t;
        if (step === 0) bCtx.moveTo(x, y);
        else bCtx.lineTo(x, y);
      }
      bCtx.stroke();
    };

    drawLockShadow(0);
    if (baseX < lockW * 2) drawLockShadow(size);
    if (baseX > size - lockW * 2) drawLockShadow(-size);
  }

  // 3. Paint hundreds of fine overlapping longitudinal hair strands (wrapped in X!)
  const rand = mulberry32(seed);
  const strandCount = isTail ? 860 : 780;

  aCtx.lineCap = 'round';
  bCtx.lineCap = 'round';

  for (let i = 0; i < strandCount; i++) {
    const startX = rand() * size;
    const lockIndex = Math.floor((startX / size) * lockCount);
    const phase = lockIndex * 0.9 + (rand() - 0.5) * 0.45;
    const strandWave = waveAmp * (0.65 + rand() * 0.65);
    const drift = (rand() - 0.5) * (isTail ? 18 : 14);
    const endY = size * (0.86 + rand() * 0.16);
    const tier = rand();

    let rgb;
    let alpha;
    let width;
    let bumpVal;

    if (tier < 0.24) {
      // Deep shadow trough strand
      rgb = shadowRgb;
      alpha = 0.45 + rand() * 0.25;
      width = 1.6 + rand() * 1.5;
      bumpVal = 72 + Math.floor(rand() * 26);
    } else if (tier < 0.72) {
      // Rich midtone body strand with natural per-hair luminance variation
      const mixTip = rand() * 0.45;
      const jitter = (rand() - 0.5) * 18;
      rgb = [
        clamp(Math.round(lerp(midRgb[0], tipRgb[0], mixTip) + jitter), 0, 255),
        clamp(Math.round(lerp(midRgb[1], tipRgb[1], mixTip) + jitter * 0.96), 0, 255),
        clamp(Math.round(lerp(midRgb[2], tipRgb[2], mixTip) + jitter * 0.92), 0, 255),
      ];
      alpha = 0.52 + rand() * 0.28;
      width = 1.0 + rand() * 1.3;
      bumpVal = 128 + Math.floor(rand() * 44);
    } else if (tier < 0.9) {
      // Fine root-to-tip sunlit strand
      rgb = tipRgb;
      alpha = 0.42 + rand() * 0.25;
      width = 0.75 + rand() * 0.9;
      bumpVal = 166 + Math.floor(rand() * 38);
    } else {
      // Glossy specular crest highlight hair
      rgb = highlightRgb;
      alpha = 0.36 + rand() * 0.28;
      width = 0.6 + rand() * 0.7;
      bumpVal = 198 + Math.floor(rand() * 42);
    }

    const strokeStrand = (ctx, offsetX, style, lw) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const y = -8 + t * (endY + 8);
        const x =
          startX +
          offsetX +
          Math.sin(t * Math.PI * 2 * waveFreq + phase) * strandWave * (0.2 + 0.8 * t) +
          drift * t;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const aStyle = rgbaStr(rgb, alpha);
    const bStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},${Math.min(0.65, alpha)})`;

    strokeStrand(aCtx, 0, aStyle, width);
    strokeStrand(bCtx, 0, bStyle, width * 1.05);

    // Seamless horizontal wrap near left/right borders
    const margin = strandWave + Math.abs(drift) + 8;
    if (startX < margin) {
      strokeStrand(aCtx, size, aStyle, width);
      strokeStrand(bCtx, size, bStyle, width * 1.05);
    } else if (startX > size - margin) {
      strokeStrand(aCtx, -size, aStyle, width);
      strokeStrand(bCtx, -size, bStyle, width * 1.05);
    }
  }

  // Subtle root self-shadowing & glossy mid-shaft hair sheen band
  const rootShadow = aCtx.createLinearGradient(0, 0, 0, size * 0.24);
  rootShadow.addColorStop(0, rgbaStr(shadowRgb, 0.38));
  rootShadow.addColorStop(1, rgbaStr(shadowRgb, 0.0));
  aCtx.fillStyle = rootShadow;
  aCtx.fillRect(0, 0, size, size * 0.24);

  // 4. Feathered tapered alpha mask at the VERY bottom tips only (solid opaque root & body!)
  // Top ~84% (mane) or ~86% (tail) stays 100% solid white so no Swiss-cheese holes appear.
  const solidEnd = isTail ? size * 0.86 : size * 0.84;
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#ffffff';
  mCtx.fillRect(0, 0, size, solidEnd);

  // Draw crisp tapered organic hair lock silhouettes & wispy tapered ends below solidEnd
  const tipRand = mulberry32(seed + 5501);
  const lockTips = isTail ? 20 : 26;
  for (let i = 0; i < lockTips; i++) {
    const cx = (i / lockTips) * size + (tipRand() - 0.5) * 10;
    const halfBase = (size / lockTips) * (0.48 + tipRand() * 0.28);
    const tipY = solidEnd + (size - solidEnd) * (0.45 + tipRand() * 0.52);
    const bend = (tipRand() - 0.5) * 14;

    const drawTaperLock = (ox) => {
      mCtx.fillStyle = '#ffffff';
      mCtx.beginPath();
      mCtx.moveTo(cx + ox - halfBase, solidEnd - 4);
      mCtx.quadraticCurveTo(
        cx + ox - halfBase * 0.35 + bend * 0.4,
        (solidEnd + tipY) * 0.55,
        cx + ox + bend,
        tipY
      );
      mCtx.quadraticCurveTo(
        cx + ox + halfBase * 0.35 + bend * 0.4,
        (solidEnd + tipY) * 0.55,
        cx + ox + halfBase,
        solidEnd - 4
      );
      mCtx.closePath();
      mCtx.fill();
    };

    drawTaperLock(0);
    if (cx < 40) drawTaperLock(size);
    if (cx > size - 40) drawTaperLock(-size);
  }

  // Individual fine feathered tip strands tapering softly to crisp points
  mCtx.lineCap = 'round';
  for (let i = 0; i < 360; i++) {
    const x0 = tipRand() * size;
    const tipLen = (size - solidEnd) * (0.28 + tipRand() * 0.69);
    const bend = (tipRand() - 0.5) * 12;
    const y0 = solidEnd - 10;
    const y1 = solidEnd + tipLen;
    const lw = 1.1 + tipRand() * 1.9;

    const drawWispyTip = (ox) => {
      const tipGrad = mCtx.createLinearGradient(x0 + ox, y0, x0 + ox + bend, y1);
      tipGrad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      tipGrad.addColorStop(0.75, 'rgba(255,255,255,0.88)');
      tipGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      mCtx.strokeStyle = tipGrad;
      mCtx.lineWidth = lw;
      mCtx.beginPath();
      mCtx.moveTo(x0 + ox, y0);
      mCtx.quadraticCurveTo(x0 + ox + bend * 0.5, (y0 + y1) * 0.5, x0 + ox + bend, y1);
      mCtx.stroke();
    };

    drawWispyTip(0);
    if (x0 < 20) drawWispyTip(size);
    if (x0 > size - 20) drawWispyTip(-size);
  }

  return { albedoCanvas, bumpCanvas, alphaCanvas };
}

// ============================================================================
// Lifelike Equine Eye Iris (256x256, Horizontal Equine Pupil + Radial Fibers)
// ============================================================================

function buildEyeIrisAlbedoCanvas(irisWarmth = 0) {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;
  // Large deep equine iris filling the aperture with only a slight warm cream sclera rim
  const irisRadius = size * 0.435;

  // 1. Subtle shadowed cream sclera edge at outer periphery
  const scleraGrad = ctx.createRadialGradient(cx, cy, irisRadius * 0.92, cx, cy, size * 0.68);
  scleraGrad.addColorStop(0.0, '#c6bbb0');
  scleraGrad.addColorStop(0.5, '#cfc5b8');
  scleraGrad.addColorStop(1.0, '#9d9084');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(14009);
  ctx.strokeStyle = 'rgba(135, 82, 74, 0.14)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const r0 = irisRadius * 1.03;
    const r1 = size * 0.65;
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + 0.08) * r1, cy + Math.sin(a + 0.08) * r1);
  }
  ctx.stroke();

  // 2. Thick deep obsidian-espresso limbal ring
  const limbalGrad = ctx.createRadialGradient(cx, cy, irisRadius * 0.8, cx, cy, irisRadius * 1.06);
  limbalGrad.addColorStop(0.0, 'rgba(16, 8, 4, 1)');
  limbalGrad.addColorStop(0.68, 'rgba(10, 5, 3, 0.98)');
  limbalGrad.addColorStop(1.0, 'rgba(10, 5, 3, 0)');
  ctx.fillStyle = limbalGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // 3. Soulful, deep liquid dark warm amber-brown equine iris base
  const wShift = Math.round(irisWarmth * 18);
  const midR = clamp(66 + wShift, 52, 88);
  const midG = clamp(34 + Math.round(wShift * 0.55), 25, 48);
  const midB = clamp(14 + Math.round(wShift * 0.2), 10, 22);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius * 0.96, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createRadialGradient(cx, cy + 5, 14, cx, cy, irisRadius);
  irisGrad.addColorStop(0.0, `rgb(${Math.round(midR * 0.32)}, ${Math.round(midG * 0.32)}, ${Math.round(midB * 0.32)})`);
  irisGrad.addColorStop(0.46, `rgb(${midR}, ${midG}, ${midB})`);
  irisGrad.addColorStop(0.74, `rgb(${Math.round(midR * 0.52)}, ${Math.round(midG * 0.48)}, ${Math.round(midB * 0.45)})`);
  irisGrad.addColorStop(1.0, '#0d0603');
  ctx.fillStyle = irisGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm refracted amber gleam in lower iris (gives dark eyes soulful depth)
  const lowerGlow = ctx.createRadialGradient(
    cx,
    cy + irisRadius * 0.44,
    4,
    cx,
    cy + irisRadius * 0.38,
    irisRadius * 0.58
  );
  lowerGlow.addColorStop(
    0.0,
    `rgba(${clamp(midR + 42, 0, 255)}, ${clamp(midG + 26, 0, 255)}, ${clamp(midB + 10, 0, 255)}, 0.36)`
  );
  lowerGlow.addColorStop(1.0, 'rgba(60, 28, 10, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, 0, size, size);

  // 4. Delicate dark amber & espresso radial iris fibers
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i++) {
    const angle = (i / 240) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    const r0 = 16 + rand() * 14;
    const r1 = irisRadius * (0.7 + rand() * 0.25);
    const bright = rand();
    if (bright > 0.68) {
      ctx.strokeStyle = `rgba(${clamp(midR + 46, 0, 255)}, ${clamp(midG + 28, 0, 255)}, ${clamp(midB + 10, 0, 255)}, ${0.14 + rand() * 0.16})`;
      ctx.lineWidth = 0.7 + rand() * 0.75;
    } else if (bright > 0.3) {
      ctx.strokeStyle = `rgba(${Math.round(midR * 0.52)}, ${Math.round(midG * 0.44)}, ${Math.round(midB * 0.38)}, ${0.2 + rand() * 0.2})`;
      ctx.lineWidth = 0.9 + rand() * 1.1;
    } else {
      ctx.strokeStyle = `rgba(12, 5, 2, ${0.28 + rand() * 0.25})`;
      ctx.lineWidth = 0.9 + rand() * 1.3;
    }
    const midAngle = angle + (rand() - 0.5) * 0.04;
    const rMid = (r0 + r1) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.quadraticCurveTo(
      cx + Math.cos(midAngle) * rMid,
      cy + Math.sin(midAngle) * rMid,
      cx + Math.cos(angle) * r1,
      cy + Math.sin(angle) * r1
    );
    ctx.stroke();
  }

  // Subtle concentric contraction furrows
  ctx.strokeStyle = 'rgba(14, 6, 3, 0.28)';
  ctx.lineWidth = 1.2;
  for (const frac of [0.6, 0.74, 0.85]) {
    ctx.beginPath();
    ctx.arc(cx, cy, irisRadius * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Rich upper-lid cast shadow across top of iris
  const topShade = ctx.createLinearGradient(0, cy - irisRadius, 0, cy + irisRadius * 0.15);
  topShade.addColorStop(0.0, 'rgba(5, 3, 2, 0.55)');
  topShade.addColorStop(1.0, 'rgba(5, 3, 2, 0.0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, size, size);

  ctx.restore();

  // 5. Authentic horizontal elongated equine pupil (rounded horizontal stadium)
  const pupilHalfW = 40;
  const pupilHalfH = 21;
  const cornerR = pupilHalfH;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 5, 2, 0.68)';
  drawHorizontalPupilPath(ctx, cx, cy, pupilHalfW + 4.0, pupilHalfH + 3.5, cornerR + 3.0);
  ctx.fill();

  const pupilGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, pupilHalfW);
  pupilGrad.addColorStop(0.0, '#020203');
  pupilGrad.addColorStop(0.82, '#050406');
  pupilGrad.addColorStop(1.0, '#0e0705');
  ctx.fillStyle = pupilGrad;
  drawHorizontalPupilPath(ctx, cx, cy, pupilHalfW, pupilHalfH, cornerR);
  ctx.fill();

  // Anatomical corpora nigra (granula iridica) scalloped along top pupil margin
  ctx.fillStyle = '#060405';
  const nodules = [
    { ox: -14, oy: -pupilHalfH + 1.5, rx: 5.8, ry: 3.6 },
    { ox: -4, oy: -pupilHalfH + 2.3, rx: 6.4, ry: 4.0 },
    { ox: 6, oy: -pupilHalfH + 2.1, rx: 6.0, ry: 3.8 },
    { ox: 16, oy: -pupilHalfH + 1.3, rx: 4.8, ry: 3.1 },
  ];
  for (const n of nodules) {
    ctx.beginPath();
    ctx.ellipse(cx + n.ox, cy + n.oy, n.rx, n.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return canvas;
}

function drawHorizontalPupilPath(ctx, cx, cy, halfW, halfH, radius) {
  const r = Math.min(radius, halfH);
  const left = cx - halfW;
  const right = cx + halfW;
  const top = cy - halfH;
  const bottom = cy + halfH;
  ctx.beginPath();
  ctx.moveTo(left + r, top);
  ctx.lineTo(right - r, top);
  ctx.quadraticCurveTo(right, top, right, cy);
  ctx.quadraticCurveTo(right, bottom, right - r, bottom);
  ctx.lineTo(left + r, bottom);
  ctx.quadraticCurveTo(left, bottom, left, cy);
  ctx.quadraticCurveTo(left, top, left + r, top);
  ctx.closePath();
}

function buildEyeIrisBumpCanvas() {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisRadius = size * 0.43;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(14503);
  ctx.lineCap = 'round';
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const g = rand() > 0.5 ? 168 : 92;
    ctx.strokeStyle = `rgba(${g},${g},${g},0.28)`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
    ctx.lineTo(cx + Math.cos(a) * irisRadius, cy + Math.sin(a) * irisRadius);
    ctx.stroke();
  }

  // Smooth flat pupil depression matching albedo horizontal pupil
  ctx.fillStyle = '#6c6c6c';
  drawHorizontalPupilPath(ctx, cx, cy, 40, 21, 21);
  ctx.fill();

  return canvas;
}

// ============================================================================
// Natural Off-White Marking Fur (Blaze / Star / Socks, 512x512)
// ============================================================================

function buildMarkingAlbedoCanvas() {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  // Creamy natural off-white #ede8df base (never blown-out pure #ffffff!)
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = tileableFbm(u, v, 4, 3, 15101);
      const micro = tileableValueNoise(u, v, 24, 24, 15413);
      const r = clamp(Math.round(lerp(226, 240, broad) + (micro - 0.5) * 6), 0, 246);
      const g = clamp(Math.round(lerp(220, 235, broad) + (micro - 0.5) * 6), 0, 242);
      const b = clamp(Math.round(lerp(209, 226, broad) + (micro - 0.5) * 6), 0, 234);
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Soft directional off-white hairs
  const rand = mulberry32(15731);
  ctx.lineCap = 'round';
  const passes = [
    { rgb: [212, 203, 190], alpha: 0.22, width: 1.15, count: 4200 },
    { rgb: [232, 226, 215], alpha: 0.25, width: 1.0, count: 4800 },
    { rgb: [244, 240, 232], alpha: 0.22, width: 0.8, count: 3600 },
  ];

  for (const p of passes) {
    ctx.strokeStyle = rgbaStr(p.rgb, p.alpha);
    ctx.lineWidth = p.width;
    ctx.beginPath();
    for (let i = 0; i < p.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const angle = coatHairFlowAngle(x / size, y / size) + (rand() - 0.5) * 0.2;
      const len = 6 + rand() * 9;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStroke(ctx, x - dx * 0.5, y - dy * 0.5, x + dx * 0.5, y + dy * 0.5, size);
    }
    ctx.stroke();
  }

  return canvas;
}

function buildMarkingBumpCanvas() {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = get2DContext(canvas);
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(15907);
  ctx.lineCap = 'round';
  const passes = [
    { g: 104, alpha: 0.18, width: 1.1, count: 4800 },
    { g: 156, alpha: 0.18, width: 0.95, count: 4800 },
  ];

  for (const p of passes) {
    ctx.strokeStyle = `rgba(${p.g},${p.g},${p.g},${p.alpha})`;
    ctx.lineWidth = p.width;
    ctx.beginPath();
    for (let i = 0; i < p.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const angle = coatHairFlowAngle(x / size, y / size) + (rand() - 0.5) * 0.2;
      const len = 6 + rand() * 8;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      addWrappedStroke(ctx, x - dx * 0.5, y - dy * 0.5, x + dx * 0.5, y + dy * 0.5, size);
    }
    ctx.stroke();
  }

  return canvas;
}

// ============================================================================
// Coat-Specific Canvas Bundle Retrieval
// ============================================================================

function getSharedCanvases() {
  return {
    coatBump: getCachedCanvas(sharedCanvasCache, 'coatBump', buildCoatBumpCanvas),
    muzzleBump: getCachedCanvas(sharedCanvasCache, 'muzzleBump', buildMuzzleBumpCanvas),
    hoofDarkAlbedo: getCachedCanvas(sharedCanvasCache, 'hoofDarkAlbedo', () =>
      buildHoofAlbedoCanvas(false)
    ),
    hoofLightAlbedo: getCachedCanvas(sharedCanvasCache, 'hoofLightAlbedo', () =>
      buildHoofAlbedoCanvas(true)
    ),
    hoofBump: getCachedCanvas(sharedCanvasCache, 'hoofBump', buildHoofBumpCanvas),
    hoofRoughness: getCachedCanvas(sharedCanvasCache, 'hoofRoughness', buildHoofRoughnessCanvas),
    eyeIrisBump: getCachedCanvas(sharedCanvasCache, 'eyeIrisBump', buildEyeIrisBumpCanvas),
    markingAlbedo: getCachedCanvas(sharedCanvasCache, 'markingAlbedo', buildMarkingAlbedoCanvas),
    markingBump: getCachedCanvas(sharedCanvasCache, 'markingBump', buildMarkingBumpCanvas),
  };
}

function getCoatCanvases(resolvedId, profile) {
  if (coatCanvasCache.has(resolvedId)) {
    return coatCanvasCache.get(resolvedId);
  }
  const bundle = {
    coatAlbedo: buildCoatAlbedoCanvas(profile),
    coatRoughness: buildCoatRoughnessCanvas(profile),
    pointsAlbedo: buildDarkPointsAlbedoCanvas(profile),
    muzzleAlbedo: buildMuzzleAlbedoCanvas(profile),
    maneBundle: buildHairBundleCanvases(profile, 'mane'),
    tailBundle: buildHairBundleCanvases(profile, 'tail'),
    eyeIrisAlbedo: buildEyeIrisAlbedoCanvas(profile.irisWarmth),
  };
  coatCanvasCache.set(resolvedId, bundle);
  return bundle;
}

// ============================================================================
// Public Material Factory & Disposal API
// ============================================================================

export function createHorseMaterials(coatId = 'bay') {
  const resolvedId = Object.prototype.hasOwnProperty.call(COAT_PROFILES, coatId) ? coatId : 'bay';
  const profile = COAT_PROFILES[resolvedId];

  const textures = [];
  const shared = getSharedCanvases();
  const coatMaps = getCoatCanvases(resolvedId, profile);

  // Coat textures
  const coatAlbedoTex = makeTexture(
    coatMaps.coatAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const coatBumpTex = makeTexture(
    shared.coatBump,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const coatRoughTex = makeTexture(
    coatMaps.coatRoughness,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );

  const coat = new THREE.MeshPhysicalMaterial({
    name: `horse_coat_${resolvedId}`,
    color: coatAlbedoTex ? 0xffffff : profile.fallbackColor,
    map: coatAlbedoTex,
    bumpMap: coatBumpTex,
    bumpScale: profile.bumpScale,
    roughness: coatRoughTex ? 1.0 : (profile.roughRange[0] + profile.roughRange[1]) * 0.5,
    roughnessMap: coatRoughTex,
    metalness: 0.0,
    specularIntensity: 0.55,
    sheen: profile.sheen,
    sheenRoughness: profile.sheenRoughness,
    sheenColor: new THREE.Color(profile.sheenColor),
    clearcoat: profile.clearcoat,
    clearcoatRoughness: profile.clearcoatRoughness,
    envMapIntensity: profile.envMapIntensity ?? 0.85,
  });

  // Dark points (lower legs & ear tips) — V clamped so feathered top (v = 1) never wraps to tip (v = 0)
  const pointsAlbedoTex = makeTexture(
    coatMaps.pointsAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const coatDarkPoints = new THREE.MeshPhysicalMaterial({
    name: `horse_points_${resolvedId}`,
    color: pointsAlbedoTex ? 0xffffff : profile.points.fallbackColor,
    map: pointsAlbedoTex,
    bumpMap: coatBumpTex,
    bumpScale: profile.bumpScale,
    roughness: coatRoughTex ? 1.0 : 0.56,
    roughnessMap: coatRoughTex,
    metalness: 0.0,
    specularIntensity: 0.55,
    sheen: profile.points.sheen,
    sheenRoughness: profile.points.sheenRoughness,
    sheenColor: new THREE.Color(profile.points.sheenColor),
    clearcoat: profile.clearcoat,
    clearcoatRoughness: profile.clearcoatRoughness,
    envMapIntensity: profile.envMapIntensity ?? 0.85,
  });

  // Soft velvety muzzle & lips
  const muzzleAlbedoTex = makeTexture(
    coatMaps.muzzleAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const muzzleBumpTex = makeTexture(
    shared.muzzleBump,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const muzzle = new THREE.MeshPhysicalMaterial({
    name: `horse_muzzle_${resolvedId}`,
    color: muzzleAlbedoTex ? 0xffffff : profile.muzzle.fallbackColor,
    map: muzzleAlbedoTex,
    bumpMap: muzzleBumpTex,
    bumpScale: 0.004,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.25,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(profile.muzzle.sheenColor),
    clearcoat: 0.0,
    envMapIntensity: 0.8,
  });

  // Dark keratin hoof & light ivory-amber keratin hoof
  const hoofBumpTex = makeTexture(
    shared.hoofBump,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const hoofRoughTex = makeTexture(
    shared.hoofRoughness,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const hoofDarkTex = makeTexture(
    shared.hoofDarkAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const hoofLightTex = makeTexture(
    shared.hoofLightAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );

  const hoof = new THREE.MeshPhysicalMaterial({
    name: 'horse_hoof_dark',
    color: hoofDarkTex ? 0xffffff : 0x343236,
    map: hoofDarkTex,
    bumpMap: hoofBumpTex,
    bumpScale: 0.008,
    roughness: hoofRoughTex ? 1.0 : 0.48,
    roughnessMap: hoofRoughTex,
    metalness: 0.0,
    clearcoat: 0.15,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.95,
  });

  const hoofLight = new THREE.MeshPhysicalMaterial({
    name: 'horse_hoof_light',
    color: hoofLightTex ? 0xffffff : 0xc0ac8c,
    map: hoofLightTex,
    bumpMap: hoofBumpTex,
    bumpScale: 0.0075,
    roughness: hoofRoughTex ? 1.0 : 0.48,
    roughnessMap: hoofRoughTex,
    metalness: 0.0,
    clearcoat: 0.15,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.95,
  });

  // Multi-strand fibrous mane & tail (clamped V so feathered bottom tips never wrap to root)
  // Standard Three.js flipY = true maps canvas y = 0 (root) -> v = 1 and canvas y = H (feathered tips) -> v = 0,
  // matching createHairRibbonGeometry UV parameterization (v = 1 at root, v = 0 at feathered tip).
  const makeHairMaterial = (bundle, label) => {
    const hairAlbedo = makeTexture(
      bundle?.albedoCanvas ?? null,
      {
        srgb: true,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        anisotropy: 4,
      },
      textures
    );
    const hairBump = makeTexture(
      bundle?.bumpCanvas ?? null,
      {
        srgb: false,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        anisotropy: 4,
      },
      textures
    );
    const hairAlpha = makeTexture(
      bundle?.alphaCanvas ?? null,
      {
        srgb: false,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        anisotropy: 4,
      },
      textures
    );

    return new THREE.MeshPhysicalMaterial({
      name: `horse_${label}_${resolvedId}`,
      color: hairAlbedo ? 0xffffff : profile.hair.fallbackColor,
      map: hairAlbedo,
      bumpMap: hairBump,
      bumpScale: 0.012,
      alphaMap: hairAlpha,
      alphaTest: hairAlpha ? 0.35 : 0.0,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.48,
      metalness: 0.0,
      specularIntensity: 0.72,
      sheen: profile.hair.sheen,
      sheenRoughness: Math.max(0.4, profile.hair.sheenRoughness + 0.08),
      sheenColor: new THREE.Color(profile.hair.sheenColor),
      clearcoat: 0.08,
      clearcoatRoughness: 0.44,
      envMapIntensity: 0.95,
    });
  };

  const mane = makeHairMaterial(coatMaps.maneBundle, 'mane');
  const tail = makeHairMaterial(coatMaps.tailBundle, 'tail');

  // Lifelike equine iris with horizontal pupil (clamped S & T)
  const eyeIrisTex = makeTexture(
    coatMaps.eyeIrisAlbedo,
    { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const eyeIrisBumpTex = makeTexture(
    shared.eyeIrisBump,
    { srgb: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 },
    textures
  );
  const eyeIris = new THREE.MeshPhysicalMaterial({
    name: `horse_eye_iris_${resolvedId}`,
    color: eyeIrisTex ? 0xffffff : 0x3b2110,
    map: eyeIrisTex,
    bumpMap: eyeIrisBumpTex,
    bumpScale: 0.002,
    roughness: 0.15,
    metalness: 0.0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  // Ultra-glossy wet corneal specular shell
  // Dark diffuse base avoids milky white haze over the iris while clearcoat/specular produces crisp liquid catchlights
  const eyeCornea = new THREE.MeshPhysicalMaterial({
    name: 'horse_eye_cornea',
    color: 0x050304,
    specularColor: new THREE.Color(0xffffff),
    specularIntensity: 1.0,
    transparent: true,
    opacity: 0.24,
    roughness: 0.03,
    metalness: 0.0,
    ior: 1.42,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.0,
    depthWrite: false,
  });

  // Soft natural off-white marking fur (blaze, star, socks)
  const markingAlbedoTex = makeTexture(
    shared.markingAlbedo,
    { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const markingBumpTex = makeTexture(
    shared.markingBump,
    { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 },
    textures
  );
  const marking = new THREE.MeshPhysicalMaterial({
    name: 'horse_marking',
    color: markingAlbedoTex ? 0xffffff : 0xede8df,
    map: markingAlbedoTex,
    bumpMap: markingBumpTex,
    bumpScale: 0.0045,
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#f7f3eb'),
    clearcoat: 0.04,
    clearcoatRoughness: 0.58,
    envMapIntensity: 0.95,
  });

  // Deep matte dark charcoal-plum inner tissue (nostrils, ear hollows, mouth interior)
  const innerDark = new THREE.MeshStandardMaterial({
    name: 'horse_inner_dark',
    color: 0x241b1f,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const materials = [
    coat,
    coatDarkPoints,
    muzzle,
    hoof,
    hoofLight,
    mane,
    tail,
    eyeIris,
    eyeCornea,
    marking,
    innerDark,
  ];

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < textures.length; i++) {
      textures[i].dispose();
    }
    textures.length = 0;
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
  }

  return {
    coat,
    coatDarkPoints,
    muzzle,
    hoof,
    hoofLight,
    mane,
    tail,
    eyeIris,
    eyeCornea,
    marking,
    innerDark,
    dispose,
  };
}

export function disposeHorseMaterials(matSet) {
  matSet?.dispose?.();
}
