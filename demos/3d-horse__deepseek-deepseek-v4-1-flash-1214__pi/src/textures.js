// Procedural canvas textures for the environment and tack.
import * as THREE from 'three';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
function fbm(x, y, oct = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x, y);
    norm += amp;
    x = x * 2.03 + 17.3;
    y = y * 2.03 - 9.1;
    amp *= 0.5;
  }
  return sum / norm;
}
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTex(canvas, { srgb = true, repeat = null, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------- arena ground
export function createArenaTextures(maxAnisotropy = 8) {
  const S = 1280;
  const WORLD = 18; // metres across
  const rnd = mulberry(4181);
  const diff = document.createElement('canvas');
  diff.width = diff.height = S;
  const dctx = diff.getContext('2d');
  const img = dctx.createImageData(S, S);
  const data = img.data;
  const heights = new Float32Array(S * S);

  const cDark = [142, 113, 82];
  const cMid = [188, 158, 122];
  const cLight = [221, 196, 162];
  const cStraw = [202, 176, 130];

  for (let py = 0; py < S; py++) {
    const wz = ((py + 0.5) / S - 0.5) * WORLD;
    for (let px = 0; px < S; px++) {
      const wx = ((px + 0.5) / S - 0.5) * WORLD;
      const r = Math.hypot(wx, wz);
      const ang = Math.atan2(wz, wx);
      const edgeNoise =
        0.32 * Math.sin(ang * 3 + 0.8) +
        0.24 * Math.sin(ang * 7 + 2.1) +
        0.35 * fbm(Math.cos(ang) * 2.4 + 10, Math.sin(ang) * 2.4 + 5, 3);
      const edge = 7.1 + edgeNoise;
      // irregular, slightly nibbled edge where grass meets sand
      const mask = 1 - smooth(edge - 0.42, edge + 0.22, r);

      const macro = fbm(wx * 0.45 + 3.1, wz * 0.45 + 7.7, 4);
      const mid = fbm(wx * 1.7 + 11.2, wz * 1.7 - 4.3, 4);
      const fine = fbm(wx * 6.2 - 2.5, wz * 6.2 + 9.8, 3);
      const grit = vnoise(wx * 27.0, wz * 27.0);

      // base sand colour: mostly fine, granular variation with soft large drift
      const worn = (1 - smooth(0.8, 4.6, r)) * 0.12;
      let t = 0.5 + (macro - 0.5) * 0.3 + (mid - 0.5) * 0.34 + (fine - 0.5) * 0.32 + (grit - 0.5) * 0.14 + worn;
      t = clamp01(t);
      let col = t < 0.5
        ? [lerp(cDark[0], cMid[0], t * 2), lerp(cDark[1], cMid[1], t * 2), lerp(cDark[2], cMid[2], t * 2)]
        : [lerp(cMid[0], cLight[0], (t - 0.5) * 2), lerp(cMid[1], cLight[1], (t - 0.5) * 2), lerp(cMid[2], cLight[2], (t - 0.5) * 2)];
      // tight darker and lighter grains
      const grainLight = smooth(0.72, 0.95, vnoise(wx * 34.0 + 7.3, wz * 34.0 - 2.1)) * 0.16;
      const grainDark = smooth(0.72, 0.95, vnoise(wx * 31.0 - 12.4, wz * 31.0 + 18.8)) * 0.16;
      col = [col[0] + (cLight[0] - col[0]) * grainLight - col[0] * grainDark * 0.55, col[1] + (cLight[1] - col[1]) * grainLight - col[1] * grainDark * 0.55, col[2] + (cLight[2] - col[2]) * grainLight - col[2] * grainDark * 0.55];
      // scattered straw-coloured flecks
      const straw = smooth(0.8, 0.94, vnoise(wx * 15.0 + 5.0, wz * 15.0 - 3.0)) * 0.24;
      col = [lerp(col[0], cStraw[0], straw), lerp(col[1], cStraw[1], straw), lerp(col[2], cStraw[2], straw)];

      // faint raked wind-ripples in the sand
      const ripple = Math.sin(wx * 9.5 + wz * 4.2 + macro * 5.2 + fine * 2.0) * 0.5 + 0.5;
      const rippleAmt = (1 - smooth(6.2, 7.2, r)) * 0.035;
      col = [col[0] * (1 - rippleAmt + 2 * rippleAmt * ripple), col[1] * (1 - rippleAmt + 2 * rippleAmt * ripple), col[2] * (1 - rippleAmt + 2 * rippleAmt * ripple)];

      // sparse darker gravel / tiny stones
      const stone = smooth(0.84, 0.97, vnoise(wx * 21.0 + 33.0, wz * 21.0 - 12.0));
      col = [lerp(col[0], 104, stone * 0.3), lerp(col[1], 90, stone * 0.3), lerp(col[2], 74, stone * 0.3)];

      // grassy/dirty fringe just inside the boundary
      const fringe = smooth(edge - 0.75, edge - 0.1, r) * (1 - smooth(edge - 0.05, edge + 0.2, r));
      const fringeCol = [87, 85, 50];
      col = [lerp(col[0], fringeCol[0], fringe * 0.55), lerp(col[1], fringeCol[1], fringe * 0.55), lerp(col[2], fringeCol[2], fringe * 0.55)];

      const k = (py * S + px) * 4;
      data[k] = Math.round(col[0]);
      data[k + 1] = Math.round(col[1]);
      data[k + 2] = Math.round(col[2]);
      data[k + 3] = Math.round(mask * 255);
      heights[py * S + px] = macro * 0.35 + mid * 0.3 + fine * 0.28 + grit * 0.16 + ripple * 0.12 + stone * 0.3 + grainLight * 0.1;
    }
  }
  dctx.putImageData(img, 0, 0);

  // Hoof prints, scuffs and a few pebbles drawn on top
  dctx.save();
  const toPx = (v) => (v / WORLD + 0.5) * S;
  for (let i = 0; i < 46; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 0.9 + Math.sqrt(rnd()) * 5.3;
    const wx = Math.cos(ang) * rad;
    const wz = Math.sin(ang) * rad * 0.92; // slightly compressed in depth
    const px = toPx(wx);
    const py = toPx(wz);
    const rot = rnd() * Math.PI * 2;
    const alpha = 0.07 + rnd() * 0.12;
    dctx.save();
    dctx.translate(px, py);
    dctx.rotate(rot);
    // soft depression
    const g = dctx.createRadialGradient(0, 0, 1, 0, 0, 11);
    g.addColorStop(0, `rgba(54,37,23,${alpha})`);
    g.addColorStop(0.65, `rgba(68,48,31,${alpha * 0.7})`);
    g.addColorStop(1, 'rgba(70,50,32,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.ellipse(0, 0, 8.5, 11.5, 0, 0, Math.PI * 2);
    dctx.fill();
    // raised light rim on the trailing edge
    dctx.strokeStyle = `rgba(228,205,170,${alpha * 0.8})`;
    dctx.lineWidth = 1.6;
    dctx.beginPath();
    dctx.ellipse(0.5, 1.2, 7.3, 9.7, 0, 0.15, Math.PI - 0.4);
    dctx.stroke();
    dctx.restore();
  }
  // scattered pebbles
  for (let i = 0; i < 110; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = Math.sqrt(rnd()) * 6.6;
    const px = toPx(Math.cos(ang) * rad);
    const py = toPx(Math.sin(ang) * rad);
    const rr = 0.8 + rnd() * 2.0;
    dctx.fillStyle = `rgba(${70 + Math.floor(rnd() * 50)},${60 + Math.floor(rnd() * 40)},${48 + Math.floor(rnd() * 35)},${0.25 + rnd() * 0.3})`;
    dctx.beginPath();
    dctx.ellipse(px, py, rr, rr * (0.6 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
    dctx.fill();
    dctx.fillStyle = `rgba(235,215,185,${0.12 + rnd() * 0.15})`;
    dctx.beginPath();
    dctx.ellipse(px - rr * 0.25, py - rr * 0.3, rr * 0.5, rr * 0.3, rnd() * 3, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.restore();

  // normal map from the height field
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = normalCanvas.height = S;
  const nctx = normalCanvas.getContext('2d');
  const nimg = nctx.createImageData(S, S);
  const nd = nimg.data;
  const strength = 2.0;
  const at = (x, y) => heights[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))];
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const dx = (at(px + 1, py) - at(px - 1, py)) * strength;
      const dy = (at(px, py + 1) - at(px, py - 1)) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const k = (py * S + px) * 4;
      nd[k] = (nx * 0.5 + 0.5) * 255;
      nd[k + 1] = (ny * 0.5 + 0.5) * 255;
      nd[k + 2] = (nz * 0.5 + 0.5) * 255;
      nd[k + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);

  return {
    map: canvasTex(diff, { srgb: true, anisotropy: maxAnisotropy }),
    normalMap: canvasTex(normalCanvas, { srgb: false, anisotropy: maxAnisotropy }),
    worldSize: WORLD,
  };
}

// --------------------------------------------------------------- grass tile
export function createGrassTexture(maxAnisotropy = 8) {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const rnd = mulberry(919);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      // tileable-ish noise using wrapped coordinates
      const n1 = fbm(Math.cos(u * Math.PI * 2) * 1.2 + 4, Math.sin(u * Math.PI * 2) * 1.2 + Math.cos(v * Math.PI * 2) * 1.2, 4);
      const n2 = fbm(u * 14 + 1.7, v * 14 + Math.sin(u * 31) * 0.5, 3);
      const n3 = vnoise(u * 80, v * 80);
      let r = 62 + n1 * 52 + n2 * 26 + n3 * 12;
      let g = 78 + n1 * 58 + n2 * 38 + n3 * 16;
      let b = 32 + n1 * 24 + n2 * 12 + n3 * 6;
      // patches of dry golden grass
      const dry = smooth(0.52, 0.8, fbm(u * 3.1 + 9.2, v * 3.1 - 2.4, 3));
      r = lerp(r, 148, dry * 0.65);
      g = lerp(g, 124, dry * 0.6);
      b = lerp(b, 62, dry * 0.5);
      const k = (y * S + x) * 4;
      d[k] = Math.max(0, Math.min(255, r));
      d[k + 1] = Math.max(0, Math.min(255, g));
      d[k + 2] = Math.max(0, Math.min(255, b));
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // blade strokes
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const len = 4 + rnd() * 10;
    const a = (rnd() - 0.5) * 0.9;
    const light = rnd() > 0.45;
    ctx.strokeStyle = light ? `rgba(175,165,100,${0.08 + rnd() * 0.16})` : `rgba(40,60,28,${0.1 + rnd() * 0.18})`;
    ctx.lineWidth = 0.8 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len);
    ctx.stroke();
  }
  const tex = canvasTex(canvas, { srgb: true, repeat: [36, 36], anisotropy: maxAnisotropy });
  return tex;
}

// ----------------------------------------------------------------- wood
export function createWoodTexture(maxAnisotropy = 4) {
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const grain = Math.sin(u * 46 + fbm(u * 3.5, v * 8.5, 3) * 9 + Math.sin(v * 9 + u * 4) * 1.8) * 0.5 + 0.5;
      const weather = fbm(u * 5 + 2, v * 9 + 7, 4);
      const crack = smooth(0.79, 0.9, vnoise(u * 70, v * 10)) * 0.5;
      const base = [104 + grain * 34 + weather * 18, 84 + grain * 27 + weather * 14, 67 + grain * 20 + weather * 11];
      const k = (y * W + x) * 4;
      d[k] = base[0] * (1 - crack);
      d[k + 1] = base[1] * (1 - crack);
      d[k + 2] = base[2] * (1 - crack);
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTex(canvas, { srgb: true, repeat: [1, 1], anisotropy: maxAnisotropy });
}

// ---------------------------------------------------------------- leather
export function createLeatherTextures(maxAnisotropy = 4) {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const heights = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const cell = vnoise(u * 130, v * 130) * 0.55 + vnoise(u * 62 + 5, v * 62 + 3) * 0.3 + fbm(u * 9, v * 9, 3) * 0.4;
      const wear = fbm(u * 4.5 + 3, v * 4.5 + 8, 3);
      const grain = smooth(0.35, 0.8, cell);
      const r = 88 + grain * 34 + wear * 26;
      const g = 52 + grain * 22 + wear * 16;
      const b = 30 + grain * 14 + wear * 9;
      const k = (y * S + x) * 4;
      d[k] = r;
      d[k + 1] = g;
      d[k + 2] = b;
      d[k + 3] = 255;
      heights[y * S + x] = cell;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = canvasTex(canvas, { srgb: true, repeat: [2, 2], anisotropy: maxAnisotropy });

  const ncanvas = document.createElement('canvas');
  ncanvas.width = ncanvas.height = S;
  const nctx = ncanvas.getContext('2d');
  const nimg = nctx.createImageData(S, S);
  const nd = nimg.data;
  const at = (x, y) => heights[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 3.5;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 3.5;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const k = (y * S + x) * 4;
      nd[k] = (nx / l * 0.5 + 0.5) * 255;
      nd[k + 1] = (ny / l * 0.5 + 0.5) * 255;
      nd[k + 2] = (nz / l * 0.5 + 0.5) * 255;
      nd[k + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);
  const normalMap = canvasTex(ncanvas, { srgb: false, repeat: [2, 2], anisotropy: maxAnisotropy });
  return { map, normalMap };
}

// --------------------------------------------------------- soft particle dot
export function createSoftDotTexture() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ----------------------------------------------------------- leaf canopy map
export function createLeafTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const rnd = mulberry(3317);
  ctx.fillStyle = '#35452c';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const rx = 2 + rnd() * 5;
    const ry = 1.5 + rnd() * 3.5;
    const a = rnd() * Math.PI;
    const g = 55 + Math.floor(rnd() * 75);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = `rgba(${g * 0.55 + 18},${g + 18},${g * 0.42 + 10},${0.45 + rnd() * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return canvasTex(canvas, { srgb: true, repeat: [3, 3], anisotropy: 4 });
}
