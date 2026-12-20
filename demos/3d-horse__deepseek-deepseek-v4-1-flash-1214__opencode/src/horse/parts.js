// Eyes, eyelids, ears, nostrils and hooves: the detailed features that sit on
// top of the sculpted skin.
import * as THREE from 'three';
import { HEAD, LEG } from './anatomy.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// -------------------------------------------------------------------- hooves
export function createHoofGeometry(spec, coat) {
  const SEG = 36;
  const RINGS = 10;
  const height = spec.top + 0.014;
  const positions = [];
  const colors = [];
  const indices = [];
  const base = coat.hoof;
  const hi = coat.hoofHi;

  const ringPoint = (t, a) => {
    const e = smooth(0, 1, t);
    const grow = 0.76 + 0.24 * Math.pow(e, 0.8);
    const rx = spec.rx * grow;
    const fwd = spec.forward * (0.8 + 0.2 * Math.pow(e, 0.92));
    const back = spec.back * (0.84 + 0.16 * e);
    const cz = -0.012 + 0.024 * Math.pow(t, 1.25);
    const s = Math.sin(a);
    const c = Math.cos(a);
    const rr = c >= 0 ? fwd : back;
    // softly squared-off cross-section at the quarters
    const sq = 1 + 0.06 * Math.pow(Math.abs(s), 1.2);
    return [rx * s * sq, 0.014 - t * height, cz + rr * c];
  };

  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      const [x, y, z] = ringPoint(t, a);
      positions.push(x, y, z);
      // keratin: lighter coronary band, darker heel, dusty sole edge
      let c = base;
      const corona = 1 - smooth(0.04, 0.2, t);
      const growth = 0.5 + 0.5 * Math.sin(t * 42);
      c = mix3(c, hi, corona * 0.78 + growth * 0.06);
      const toeLight = Math.max(0, Math.cos(a)) * (1 - smooth(0.45, 0.85, t)) * 0.12;
      c = mix3(c, hi, toeLight);
      colors.push(c[0], c[1], c[2]);
    }
  }
  // rings connect
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEG; s++) {
      const a = r * SEG + s;
      const b = r * SEG + ((s + 1) % SEG);
      const c = (r + 1) * SEG + s;
      const d = (r + 1) * SEG + ((s + 1) % SEG);
      indices.push(a, c, b, b, c, d);
    }
  }
  // bottom sole
  const bottomCenter = positions.length / 3;
  positions.push(0, -spec.top, 0.012);
  colors.push(base[0] * 0.7, base[1] * 0.7, base[2] * 0.7);
  const lastRing = RINGS * SEG;
  for (let s = 0; s < SEG; s++) {
    indices.push(lastRing + s, bottomCenter, lastRing + ((s + 1) % SEG));
  }
  // top cap (hidden inside the pastern)
  const topCenter = positions.length / 3;
  positions.push(0, 0.014, -0.012);
  colors.push(hi[0] * 0.7, hi[1] * 0.7, hi[2] * 0.7);
  for (let s = 0; s < SEG; s++) {
    indices.push(s, topCenter, (s + 1) % SEG);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// --------------------------------------------------------------------- ears
export function createEarGeometry(side, coat) {
  const SEG = 14;
  const RINGS = 14;
  const L = 0.168 + (side > 0 ? 0.004 : 0);
  const positions = [];
  const colors = [];
  const indices = [];

  const ringData = (t) => {
    const fall = Math.pow(1 - t, 0.74);
    const a = (0.033 + 0.007 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * fall;
    const b = (0.05 + 0.012 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * Math.pow(1 - t, 0.68);
    const cx = side * 0.014 * Math.pow(t, 1.2);
    const cy = L * t - 0.008 * Math.pow(t, 2.2);
    const cz = 0.012 * t + 0.04 * Math.pow(t, 2.1);
    return { a, b, cx, cy, cz };
  };

  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const { a, b, cx, cy, cz } = ringData(t);
    for (let s = 0; s < SEG; s++) {
      const ang = (s / SEG) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      // pinch the cross-section toward a leaf-like tip
      const x = cx + a * cos;
      const z = cz + b * sin;
      positions.push(x, cy, z);
      colors.push(0, 0, 0);
    }
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEG; s++) {
      const p0 = r * SEG + s;
      const p1 = r * SEG + ((s + 1) % SEG);
      const p2 = (r + 1) * SEG + s;
      const p3 = (r + 1) * SEG + ((s + 1) % SEG);
      indices.push(p0, p2, p1, p1, p2, p3);
    }
  }
  // base cap
  const baseCenter = positions.length / 3;
  positions.push(side * 0.003, -0.012, 0.012);
  colors.push(0, 0, 0);
  for (let s = 0; s < SEG; s++) {
    indices.push(s, (s + 1) % SEG, baseCenter);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.userData.ear = { side, SEG, RINGS, ringData };
  paintEarGeometry(geo, coat);
  return geo;
}

export function paintEarGeometry(geo, coat) {
  const { SEG, RINGS, ringData, side } = geo.userData.ear;
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const base = coat.body;
  const shade = coat.shade;
  const point = coat.points;
  const ring = coat.eyeRing;
  const pink = [0.34, 0.21, 0.17];
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const { b, cz } = ringData(t);
    for (let s = 0; s < SEG; s++) {
      const i = r * SEG + s;
      const ang = (s / SEG) * Math.PI * 2;
      const sin = Math.sin(ang);
      const cos = Math.cos(ang);
      // outer/back of ear = coat, inner/front = dark warm skin
      const c = Math.cos(ang) * side; // local +X points outward on each side
      let c3 = mix3(base, shade, 0.25 + 0.2 * (1 - t));
      // inner cup: side facing forward (+Z)
      const inner = smooth(0.05, 0.65, sin) * smooth(0.02, 0.14, t) * (1 - smooth(0.8, 0.98, t));
      c3 = mix3(c3, mix3(ring, pink, 0.55), inner * 0.92);
      // dark rim and tips
      const rim = (1 - smooth(0.38, 0.62, Math.abs(sin))) * 0.45;
      c3 = mix3(c3, point, rim * 0.8);
      const tip = smooth(0.66, 0.96, t);
      c3 = mix3(c3, point, tip * 0.9);
      const outerShade = 0.86 + 0.14 * smooth(-0.8, 0.6, cos * side);
      col.setXYZ(i, clamp01(c3[0] * outerShade), clamp01(c3[1] * outerShade), clamp01(c3[2] * outerShade));
    }
  }
  col.needsUpdate = true;
}

// --------------------------------------------------------------------- eyes
export function createEyeTexture(renderer) {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const cx = W / 2;
  const cy = H / 2;
  // Dark sclera fading into the eyelids — horse eyes show very little white.
  const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 250);
  bg.addColorStop(0, '#17100c');
  bg.addColorStop(0.35, '#120b08');
  bg.addColorStop(0.7, '#0b0706');
  bg.addColorStop(1, '#060404');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // warm brown iris, kept deep and low-key
  const iris = ctx.createRadialGradient(cx, cy, 6, cx, cy, 86);
  iris.addColorStop(0, '#1a100a');
  iris.addColorStop(0.32, '#3a2414');
  iris.addColorStop(0.58, '#5c391c');
  iris.addColorStop(0.8, '#422713');
  iris.addColorStop(0.93, '#1b100a');
  iris.addColorStop(1, 'rgba(10,6,4,0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.07, 0.92);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(cx, cy, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // subtle iris fibers
  for (let i = 0; i < 190; i++) {
    const a = (i / 190) * Math.PI * 2 + Math.sin(i * 12.3) * 0.02;
    const r0 = 28 + (i % 7) * 2.5;
    const r1 = 72 + Math.sin(i * 3.1) * 8;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(178,128,72,0.2)' : 'rgba(18,10,6,0.36)';
    ctx.lineWidth = 1 + (i % 2) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0 * 1.06, cy + Math.sin(a) * r0 * 0.92);
    ctx.lineTo(cx + Math.cos(a + 0.05) * r1 * 1.06, cy + Math.sin(a + 0.05) * r1 * 0.92);
    ctx.stroke();
  }

  // dark limbal ring
  ctx.strokeStyle = 'rgba(8,5,4,0.95)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 87 * 1.06, 83 * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();

  // wide horizontal pupil, like a real horse
  ctx.save();
  ctx.translate(cx, cy + 1);
  ctx.scale(1, 0.36);
  ctx.translate(-cx, -(cy + 1));
  const pg = ctx.createRadialGradient(cx, cy + 1, 20, cx, cy + 1, 64);
  pg.addColorStop(0, '#000000');
  pg.addColorStop(0.72, '#020202');
  pg.addColorStop(0.93, '#090605');
  pg.addColorStop(1, 'rgba(8,5,4,0)');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // soft warm sky reflection on the cornea
  const glow = ctx.createRadialGradient(cx + 30, cy - 34, 2, cx + 30, cy - 34, 30);
  glow.addColorStop(0, 'rgba(235,205,170,0.12)');
  glow.addColorStop(1, 'rgba(235,205,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy?.() || 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createEyeMaterial(eyeTexture) {
  return new THREE.MeshPhysicalMaterial({
    map: eyeTexture,
    color: 0xffffff,
    roughness: 0.07,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    envMapIntensity: 1.45,
    specularIntensity: 1.0,
  });
}

export function createEyeAssembly(eyeTexture) {
  const eyeMat = createEyeMaterial(eyeTexture);
  const group = new THREE.Group();
  const eyes = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * HEAD.eye.x, HEAD.eye.y, HEAD.eye.z);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(HEAD.eye.r, 32, 24), eyeMat);
    eye.scale.set(0.72, 0.74, 1.26);
    if (side < 0) eye.rotation.y = Math.PI;
    eye.castShadow = false;
    pivot.add(eye);
    group.add(pivot);
    eyes.push({ pivot, eye, side });
  }
  return { group, eyes, eyeMat };
}

export function createEyelidAssembly(coat) {
  const geo = new THREE.TorusGeometry(0.0315, 0.0068, 10, 30);
  geo.rotateY(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(coat.eyeRing[0] * 0.7, coat.eyeRing[1] * 0.7, coat.eyeRing[2] * 0.7),
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0.12,
  });
  const group = new THREE.Group();
  for (const side of [1, -1]) {
    const lid = new THREE.Mesh(geo, mat);
    lid.position.set(side * (HEAD.eye.x + 0.003), HEAD.eye.y, HEAD.eye.z);
    lid.scale.set(1, 0.69, 1.2);
    lid.castShadow = false;
    group.add(lid);
  }
  return { group, material: mat };
}

// ----------------------------------------------------------------- nostrils
export function createNostrilAssembly(coat) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#120c0b'),
    roughness: 0.38,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  });
  const geo = new THREE.SphereGeometry(1, 18, 14);
  const group = new THREE.Group();
  for (const side of [1, -1]) {
    const n = new THREE.Mesh(geo, mat);
    n.position.set(side * (HEAD.nostril.x - 0.007), HEAD.nostril.y - 0.001, HEAD.nostril.z + 0.002);
    n.scale.set(0.01, 0.026, 0.021);
    n.rotation.x = -0.28;
    group.add(n);
  }
  return group;
}

// Attach local offset helper (world rest coordinate minus parent bone rest pos)
export function boneLocal(world, parentRest) {
  return new THREE.Vector3(world[0] - parentRest.x, world[1] - parentRest.y, world[2] - parentRest.z);
}

export function hoofAttachment(side, which) {
  const L = LEG[which];
  const s = side > 0 ? 1 : -1;
  return {
    position: new THREE.Vector3(
      s * L.x - s * L.x,
      L.hoof.top - L.fetlock.y,
      L.hoof.z - 0.012 - L.fetlock.z
    ),
    x: s * L.x,
  };
}
