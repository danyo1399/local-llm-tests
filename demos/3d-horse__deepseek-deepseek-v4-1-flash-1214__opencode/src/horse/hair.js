// Procedural mane, forelock and tail: alpha-textured hair cards, skinned to the
// skeleton and animated with a small vertex-shader wind.
import * as THREE from 'three';
import { BONE, maneRootWeights, tailWeights } from './skin.js';
import { horseSDF } from './horseSdf.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

// Deterministic RNG so the mane is art-directed and stable.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function findTopY(x, z) {
  let lo = 1.55;
  let hi = 2.2;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (horseSDF(x, mid, z) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// Front-most surface z of the face at a given (x, y), used to drape the forelock.
function findFrontZ(x, y) {
  let lo = 1.36;
  let hi = 2.06;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (horseSDF(x, y, mid) < 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

// ----------------------------------------------------------------- textures
export function createHairTextures(renderer) {
  const W = 224;
  const H = 512;
  const rnd = makeRng(7171);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';

  // Deep shadowed under-layer: soft dark strands close gaps between locks so
  // the mane and tail read as a full mass rather than scattered ribbons.
  for (let i = 0; i < 60; i++) {
    const u = (i + 0.5 + (rnd() - 0.5)) / 60;
    const spread = (u - 0.5) * 2;
    const curl = (rnd() - 0.5) * 16;
    const phase = rnd() * Math.PI * 2;
    const lenVar = 0.9 + rnd() * 0.09;
    const gray = Math.floor(96 + rnd() * 56);
    ctx.strokeStyle = `rgba(${gray},${Math.floor(gray * 0.93)},${Math.floor(gray * 0.84)},${0.86 + rnd() * 0.12})`;
    ctx.lineWidth = 5.5 + rnd() * 4.5;
    ctx.beginPath();
    const steps = 20;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const spreadFactor = 0.1 + 0.9 * Math.pow(1 - t, 0.52);
      const x = W * 0.5 + spread * W * 0.45 * spreadFactor + Math.sin(t * 4.4 + phase) * curl * t;
      const y = H - 1 - t * (H - 4) * lenVar;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Dense body of the lock: broad, overlapping strands with varied sheen.
  const strands = 136;
  for (let i = 0; i < strands; i++) {
    const u = (i + 0.5 + (rnd() - 0.5) * 1.0) / strands;
    const spread = (u - 0.5) * 2;
    const curl = (rnd() - 0.5) * 22;
    const phase = rnd() * Math.PI * 2;
    const lenVar = 0.9 + rnd() * 0.1;
    const gray = Math.floor(134 + rnd() * 92);
    const alpha = 0.86 + rnd() * 0.14;
    const lineWidth = 2.0 + rnd() * 2.2;
    ctx.strokeStyle = `rgba(${gray},${Math.floor(gray * 0.94)},${Math.floor(gray * 0.86)},${alpha})`;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    const steps = 22;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const spreadFactor = 0.16 + 0.84 * Math.pow(1 - t, 0.58);
      const x = W * 0.5 + spread * W * 0.46 * spreadFactor + Math.sin(t * 4.4 + phase) * curl * t + Math.sin(t * 9.1 + phase) * 2.4 * t;
      const y = H - 1 - t * (H - 4) * lenVar;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Bright fine highlights and fly-aways
  for (let i = 0; i < 34; i++) {
    const spread = rnd() * 2 - 1;
    const curl = (rnd() - 0.5) * 34;
    const phase = rnd() * 6.28;
    const gray = Math.floor(190 + rnd() * 65);
    ctx.strokeStyle = `rgba(${gray},${gray - 6},${gray - 15},${0.5 + rnd() * 0.38})`;
    ctx.lineWidth = 0.9 + rnd() * 1.3;
    ctx.beginPath();
    const lenVar = 0.82 + rnd() * 0.15;
    for (let s = 0; s <= 18; s++) {
      const t = s / 18;
      const x = W * 0.5 + spread * W * 0.43 * (0.22 + 0.78 * Math.pow(1 - t, 0.5)) + Math.sin(t * 5 + phase) * curl * t;
      const y = H - 1 - t * (H - 5) * lenVar;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy?.() || 4);
  map.needsUpdate = true;

  // height → tangent-space normal map from the hair luminance and alpha
  const src = ctx.getImageData(0, 0, W, H).data;
  const height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const a = src[i * 4 + 3] / 255;
    const lum = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
    height[i] = lum * a;
  }
  const ncanvas = document.createElement('canvas');
  ncanvas.width = W;
  ncanvas.height = H;
  const nctx = ncanvas.getContext('2d');
  const ndata = nctx.createImageData(W, H);
  const at = (x, y) => height[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  const strength = 3.0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const k = (y * W + x) * 4;
      ndata.data[k] = Math.round((nx * 0.5 + 0.5) * 255);
      ndata.data[k + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      ndata.data[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      ndata.data[k + 3] = 255;
    }
  }
  nctx.putImageData(ndata, 0, 0);
  const normalMap = new THREE.CanvasTexture(ncanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = map.anisotropy;
  normalMap.needsUpdate = true;

  return { map, normalMap };
}

// ------------------------------------------------------------------ cards
function buildCardsGeometry(cards, weightFn, swayDefault = 1) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const aSways = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];
  const SEG = 8;

  for (const card of cards) {
    const base = positions.length / 3;
    // All vertices in one card share the root weights for the mane; tail cards
    // receive weights sampled along their length.
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const p = card.center(t);
      const w = card.widthAxis(t).clone().normalize().multiplyScalar(card.width * 0.5 * (card.taper ? card.taper(t) : 1));
      const wl = weightFn(card, t);
      const sIdx = [0, 0, 0, 0];
      const sWt = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        if (k < wl.length) {
          sIdx[k] = wl[k][0];
          sWt[k] = wl[k][1];
        }
      }
      const shade = (0.62 + 0.42 * Math.pow(t, 0.65)) * (card.shade || 1);
      for (let side = 0; side < 2; side++) {
        const sign = side === 0 ? -1 : 1;
        positions.push(p.x + w.x * sign, p.y + w.y * sign, p.z + w.z * sign);
        const u = side === 0 ? 0 : 1;
        uvs.push(card.flip ? 1 - u : u, t);
        colors.push(shade, shade, shade);
        aSways.push(card.sway ?? swayDefault);
        for (let k = 0; k < 4; k++) {
          skinIndices.push(sIdx[k]);
          skinWeights.push(sWt[k]);
        }
      }
    }
    for (let s = 0; s < SEG; s++) {
      const a = base + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (card.flip) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(aSways, 1));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ------------------------------------------------------------------- mane
export function buildManeGeometry() {
  const rnd = makeRng(20251);
  const zs = [1.285, 1.2, 1.11, 1.02, 0.93, 0.845, 0.76, 0.68, 0.61, 0.55, 0.49];
  const pts = zs.map((z) => new THREE.Vector3(-0.028, findTopY(-0.028, z) + 0.006, z));
  const crest = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const cards = [];

  const addManeCard = (u, fine) => {
    const root = crest.getPoint(clamp01(u));
    root.x = -0.03 + (rnd() - 0.5) * 0.014;
    root.y += fine ? 0.002 : -0.004;
    const midBell = Math.pow(Math.max(0, Math.sin(Math.PI * clamp01(u * 1.06 + 0.02))), 0.8);
    const L = (0.185 + 0.225 * midBell + (rnd() - 0.5) * 0.055) * (fine ? 1.04 : 1.0);
    const width = fine ? 0.055 + rnd() * 0.03 : 0.105 + rnd() * 0.045;
    const lat = 0.06 + 0.115 * Math.pow(u, 1.45) + 0.165 * L + (rnd() - 0.5) * 0.022 + (fine ? 0.026 : 0);
    const drift = (rnd() - 0.5) * 0.05;
    const arc = 0.03 + 0.03 * rnd();
    const back = 0.12 + 0.08 * rnd();
    const phase = rnd() * 6.28;
    const flip = rnd() > 0.5;
    const tilt = (rnd() - 0.5) * 0.5 + (fine ? 0.22 : 0);
    const widthAxis = new THREE.Vector3(-0.16 - tilt * 0.5, -0.26, -1).normalize();
    const sway = fine ? 1.18 : 1.0;
    const shade = (fine ? 1.06 : 0.94) + (rnd() - 0.5) * 0.08;

    cards.push({
      width,
      flip,
      sway,
      shade,
      _weights: maneRootWeights(root.z),
      center: (t) => {
        const sqrtT = Math.sqrt(t);
        const wave = Math.sin(t * Math.PI * 2.2 + phase) * 0.016 * t;
        return new THREE.Vector3(
          root.x - lat * (0.24 * sqrtT + 0.76 * t) - drift * t + wave,
          root.y - L * (0.7 * t + 0.3 * t * t) + arc * Math.sin(t * Math.PI * 0.9),
          root.z - L * back * Math.pow(t, 1.25) - 0.035 * t + Math.cos(t * 4.1 + phase) * 0.012 * t
        );
      },
      widthAxis: () => widthAxis,
    });
  };

  const N_MAIN = 74;
  for (let i = 0; i < N_MAIN; i++) {
    addManeCard((i + 0.5 + (rnd() - 0.5) * 0.7) / N_MAIN, false);
  }
  const N_FINE = 36;
  for (let i = 0; i < N_FINE; i++) {
    addManeCard((i + 0.25 + (rnd() - 0.5) * 0.8) / N_FINE, true);
  }

  // Forelock: draped over the actual forehead surface, falling between the eyes
  for (let i = 0; i < 16; i++) {
    const rx = -0.034 + rnd() * 0.068;
    const rz = 1.395 + rnd() * 0.08;
    const root = new THREE.Vector3(rx, findTopY(rx, rz) + 0.004, rz);
    const L = 0.14 + rnd() * 0.045;
    const width = 0.046 + rnd() * 0.026;
    const spread = (rx - 0.002) * 1.25 + (rnd() - 0.5) * 0.024;
    const phase = rnd() * 6.28;
    cards.push({
      width,
      flip: rnd() > 0.5,
      sway: 0.4,
      shade: 0.98 + rnd() * 0.12,
      _weights: [[BONE.head, 1]],
      center: (t) => {
        const px = rx + spread * Math.pow(t, 1.15) + Math.sin(t * 4.2 + phase) * 0.006 * t;
        const py = root.y - L * (0.5 * t + 0.5 * t * t);
        const zs = findFrontZ(px, Math.max(1.845, py));
        // blend from root point onto the forehead surface
        const blend = smooth(0.0, 0.22, t);
        const pz = root.z + (zs + 0.012 + 0.014 * t - root.z) * blend;
        return new THREE.Vector3(px + Math.sin(t * 5 + phase) * 0.005 * t, py, pz);
      },
      widthAxis: (t) => new THREE.Vector3(1, 0.12 * Math.sin(t * 3 + phase), 0.22).normalize(),
    });
  }

  return buildCardsGeometry(cards, (card) => card._weights, 1.0);
}

// ------------------------------------------------------------------- tail
export function buildTailGeometry() {
  const rnd = makeRng(99173);
  const cards = [];

  const N_MAIN = 84;
  for (let i = 0; i < N_MAIN; i++) {
    const a = i * 2.39996 + rnd() * 0.5;
    const rr = Math.sqrt(rnd());
    const rx = Math.cos(a) * 0.036 * rr;
    const ry = Math.sin(a) * 0.019 * rr;
    const root = new THREE.Vector3(rx, 1.448 + ry, -1.048 - 0.022 * rr);
    const L = 0.8 + rnd() * 0.16;
    const width = 0.12 + rnd() * 0.055;
    const spreadX = (rx / 0.036) * 0.074 + (rnd() - 0.5) * 0.07;
    const spreadZ = (rnd() - 0.5) * 0.03;
    const phase = rnd() * 6.28;
    const waveAmp = 0.012 + 0.018 * rnd();
    const tilt = rx * 3.0 + (rnd() - 0.5) * 1.75;
    const flip = rnd() > 0.5;
    const shade = 0.92 + rnd() * 0.14;

    cards.push({
      width,
      flip,
      sway: 1.1 + 0.25 * rnd(),
      shade,
      taper: (t) => 1 - 0.18 * smooth(0.65, 1, t),
      center: (t) => {
        const ease = smooth(0, 0.78, t);
        return new THREE.Vector3(
          root.x * (1 - 0.4 * t) + spreadX * ease + Math.sin(t * Math.PI * 1.25 + phase) * waveAmp * t,
          root.y - L * (0.2 * t + 0.8 * Math.pow(t, 1.85)),
          root.z - 0.2 * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5) + spreadZ * t + Math.sin(t * 5.2 + phase) * 0.011 * t
        );
      },
      widthAxis: (t) => new THREE.Vector3(Math.cos(tilt + 0.12 * t), 0.05 * Math.sin(phase + t * 3), Math.sin(tilt + 0.12 * t)).normalize(),
    });
  }

  const N_FINE = 36;
  for (let i = 0; i < N_FINE; i++) {
    const a = i * 2.1 + 0.8 + rnd() * 0.6;
    const rr = 0.35 + 0.65 * rnd();
    const rx = Math.cos(a) * 0.036 * rr;
    const ry = Math.sin(a) * 0.02 * rr;
    const root = new THREE.Vector3(rx, 1.448 + ry, -1.055 - 0.022 * rr);
    const L = 0.9 + rnd() * 0.16;
    const width = 0.058 + rnd() * 0.036;
    const spreadX = (rx / 0.036) * 0.098 + (rnd() - 0.5) * 0.11;
    const phase = rnd() * 6.28;
    const tilt = rx * 3.5 + (rnd() - 0.5) * 2.0;
    cards.push({
      width,
      flip: rnd() > 0.5,
      sway: 1.45 + 0.3 * rnd(),
      shade: 1.03 + rnd() * 0.13,
      taper: (t) => 1 - 0.3 * smooth(0.55, 1, t),
      center: (t) => {
        const ease = smooth(0, 0.8, t);
        return new THREE.Vector3(
          root.x + spreadX * ease + Math.sin(t * Math.PI * 1.4 + phase) * 0.032 * t,
          root.y - L * (0.17 * t + 0.83 * Math.pow(t, 1.9)),
          root.z - 0.19 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5) + Math.sin(t * 6 + phase) * 0.025 * t
        );
      },
      widthAxis: (t) => new THREE.Vector3(Math.cos(tilt + 0.2 * t), 0.08 * Math.sin(t * 4 + phase), Math.sin(tilt + 0.2 * t)).normalize(),
    });
  }

  // Short side locks that soften the tail-head / dock transition
  const N_BANG = 16;
  for (let i = 0; i < N_BANG; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const rx = side * (0.032 + rnd() * 0.012);
    const root = new THREE.Vector3(rx, 1.475 + rnd() * 0.015, -1.0 - rnd() * 0.05);
    const L = 0.24 + rnd() * 0.16;
    const width = 0.05 + rnd() * 0.03;
    const phase = rnd() * 6.28;
    cards.push({
      width,
      flip: rnd() > 0.5,
      sway: 0.8,
      shade: 0.92 + rnd() * 0.1,
      center: (t) => {
        const out = 0.055 + 0.03 * rnd();
        return new THREE.Vector3(
          root.x + side * out * Math.sqrt(t) + Math.sin(t * 3 + phase) * 0.01 * t,
          root.y - L * (0.55 * t + 0.45 * t * t),
          root.z - 0.13 * t - 0.05 * Math.sin(t * Math.PI * 0.8)
        );
      },
      widthAxis: (t) => new THREE.Vector3(0.25 * side, -0.15, -1).normalize(),
    });
  }

  return buildCardsGeometry(cards, (card, t) => tailWeights(t), 1.15);
}

// ---------------------------------------------------------------- material
export function createHairMaterial({ map, normalMap, color, sheenColor, uniforms }) {
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: new THREE.Color().setRGB(color[0], color[1], color[2]),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.3,
    transparent: false,
    depthWrite: true,
    roughness: 0.5,
    metalness: 0,
    sheen: 0.4,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color().setRGB(sheenColor[0], sheenColor[1], sheenColor[2]),
    emissive: new THREE.Color(0x000000),
    envMapIntensity: 0.5,
  });
  mat.alphaToCoverage = true;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.uniforms.uGust = uniforms.uGust;
    shader.vertexShader =
      'uniform float uTime;\nuniform vec2 uWind;\nuniform float uGust;\nattribute float aSway;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float ht = clamp(uv.y, 0.0, 1.0);
          float phase = position.x * 5.3 + position.y * 2.4 + position.z * 3.3 + uv.x * 2.6;
          float w1 = sin(uTime * 1.35 + phase * 0.75) * 0.55 + sin(uTime * 2.25 + phase * 1.35) * 0.25;
          float w2 = sin(uTime * 3.1 + phase * 1.7 + uGust * 3.0) * (0.35 + 0.85 * uGust);
          float w3 = cos(uTime * 1.8 + phase * 0.9) * 0.5;
          vec3 sway = vec3(
            w1 * 0.62 + uWind.x * w2 * 0.58 + (0.22 + 0.24 * uGust) * w3 * aSway,
            w1 * 0.1 - abs(w2) * 0.1 * uGust,
            w1 * 0.2 + uWind.y * w2 * 0.46 + 0.16 * w3
          );
          float tip = pow(ht, 1.55);
          transformed += sway * tip * 0.06 * aSway;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'equus-hair-v2';
  return mat;
}
