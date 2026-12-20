// Hand-stitched leather saddle, quilted numnah, girth, stirrups and bridle.
// Saddle parts are rigidly parented to the body bone, the bridle to the head.
import * as THREE from 'three';
import { SPINE, HEAD } from './anatomy.js';
import { horseSDF } from './horseSdf.js';
import { createLeatherTextures } from '../textures.js';

const ss = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ helpers
function gridGeometry(nu, nv, fn, uvScale = [1, 1]) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      const res = fn(u, v);
      positions.push(res.p.x, res.p.y, res.p.z);
      if (res.uv) uvs.push(res.uv[0], res.uv[1]);
      else uvs.push(u * uvScale[0], v * uvScale[1]);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Sweeps a flat leather strap (rectangular cross-section) along points.
// Returns a closed tube-like strip with four faces and end caps.
function sweepStrap(points, normals, width, thickness, closed, material) {
  const n = points.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  const S = new THREE.Vector3();
  const N = new THREE.Vector3();
  const T = new THREE.Vector3();
  const dists = [0];
  let dist = 0;
  for (let i = 1; i < n; i++) {
    dist += points[i].distanceTo(points[i - 1]);
    dists.push(dist);
  }
  if (closed) dist += points[0].distanceTo(points[n - 1]);
  const total = dist || 1;

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    T.copy(next).sub(prev).normalize();
    N.copy(normals[i]).normalize();
    N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-6) N.set(0, 1, 0);
    N.normalize();
    S.crossVectors(N, T).normalize();
    const c = points[i];
    const hw = width * 0.5;
    const corners = [
      c.clone().addScaledVector(S, hw).addScaledVector(N, thickness),
      c.clone().addScaledVector(S, -hw).addScaledVector(N, thickness),
      c.clone().addScaledVector(S, -hw),
      c.clone().addScaledVector(S, hw),
    ];
    for (let k = 0; k < 4; k++) {
      positions.push(corners[k].x, corners[k].y, corners[k].z);
      uvs.push((dists[i] / total) * Math.max(1, dist * 3.5), k / 3);
    }
  }
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a0 = i * 4;
    const b0 = ((i + 1) % n) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      const a = a0 + k;
      const b = a0 + k2;
      const c = b0 + k;
      const d = b0 + k2;
      indices.push(a, c, b, b, c, d);
    }
  }
  if (!closed) {
    // end caps
    const s0 = 0;
    const e0 = (n - 1) * 4;
    indices.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3);
    indices.push(e0, e0 + 2, e0 + 1, e0, e0 + 3, e0 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sampleSmooth(points, samples = 36) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const pts = curve.getPoints(samples);
  return pts;
}

function topY(x, z) {
  let lo = 1.75;
  let hi = 2.25;
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2;
    if (horseSDF(x, m, z) < 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

function sideX(y, z, sign = 1) {
  for (let x = 0.24; x > 0.005; x -= 0.004) {
    if (horseSDF(sign * x, y, z) < 0) {
      let lo = x;
      let hi = x + 0.004;
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        if (horseSDF(sign * m, y, z) < 0) lo = m;
        else hi = m;
      }
      return sign * (lo + hi) * 0.5;
    }
  }
  return sign * 0.03;
}

// Quilted saddle pad texture (deep bottle green with diamond stitching)
function createPadTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#243c32');
  g.addColorStop(1, '#172a22');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // subtle wool mottling
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  // diamond quilting
  const step = 32;
  ctx.lineWidth = 1.6;
  for (let o = -S; o < S * 2; o += step) {
    ctx.strokeStyle = 'rgba(8,16,12,0.55)';
    ctx.beginPath();
    ctx.moveTo(o, 0);
    ctx.lineTo(o + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(o, S);
    ctx.lineTo(o + S, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,170,140,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(o + 2, 0);
    ctx.lineTo(o + S + 2, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(o + 2, S);
    ctx.lineTo(o + S + 2, 0);
    ctx.stroke();
    ctx.lineWidth = 1.6;
  }
  // tiny stitch dots at diamond centres
  ctx.fillStyle = 'rgba(190,200,170,0.38)';
  for (let y = 16; y < S; y += 32) {
    for (let x = 16; x < S; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// --------------------------------------------------------------- saddle build
function buildSaddle(materials) {
  const saddle = new THREE.Group();
  saddle.name = 'Saddle';
  const { leather, leatherDark, leatherLight, pad, cream, brass, steel, rubber, thread } = materials;

  const B = { cy: 1.238, rx: 0.34, ry: 0.372 };
  const barrelPoint = (theta, z, off) =>
    V3((B.rx + off) * Math.sin(theta), B.cy + (B.ry + off) * Math.cos(theta), z);

  // ---- quilted saddle pad --------------------------------------------------
  const thMax = 1.92;
  const padZc = 0.075;
  const padHalf = 0.345;
  const padGeo = gridGeometry(34, 30, (u, v) => {
    const theta = (u * 2 - 1) * thMax;
    const shrink = 1 - 0.19 * Math.pow(Math.abs(theta) / thMax, 3.2);
    // softly rounded corners
    const zn = (v * 2 - 1) * shrink;
    const z = padZc + zn * padHalf;
    const p = barrelPoint(theta, z, 0.02);
    return { p, uv: [u * 3.2, v * 3.4] };
  });
  const padMesh = new THREE.Mesh(padGeo, pad);
  padMesh.castShadow = true;
  padMesh.receiveShadow = true;
  saddle.add(padMesh);

  // pad piping around its edge
  const pipePts = [];
  const pipeN = 88;
  for (let i = 0; i < pipeN; i++) {
    const a = (i / pipeN) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const theta = thMax * Math.sign(ca) * Math.pow(Math.abs(ca), 0.5);
    const shrink = 1 - 0.19 * Math.pow(Math.abs(theta) / thMax, 3.2);
    const z = padZc + padHalf * shrink * Math.sign(sa) * Math.pow(Math.abs(sa), 0.5);
    pipePts.push(barrelPoint(theta, z, 0.027));
  }
  const pipeCurve = new THREE.CatmullRomCurve3(pipePts, true, 'centripetal');
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 160, 0.0052, 6, true), cream);
  pipe.castShadow = true;
  saddle.add(pipe);

  // ---- saddle flaps (left & right) ---------------------------------------
  for (const side of [1, -1]) {
    const flapGeo = gridGeometry(26, 24, (u, v) => {
      const vv = 0.5 + 0.5 * Math.sign(2 * v - 1) * Math.pow(Math.abs(2 * v - 1), 0.82);
      const edge = Math.abs(2 * vv - 1);
      const thetaBot = 1.54 + 0.26 * vv + 0.11 * Math.sin(Math.PI * vv) - 0.1 * Math.pow(edge, 2.6);
      const thetaTop = 0.4;
      const theta = side * lerp(thetaTop, thetaBot, Math.pow(u, 0.94));
      const zTop = lerp(-0.11, 0.205, vv);
      const zBot = lerp(-0.015, 0.37, vv) - 0.025 * Math.pow(edge, 2.2);
      const z = lerp(zTop, zBot, Math.pow(u, 1.05));
      const off = 0.036 + 0.022 * Math.pow(u, 0.8) + 0.006 * Math.sin(Math.PI * u) + 0.004 * Math.sin(Math.PI * vv);
      return { p: barrelPoint(theta, z, off), uv: [vv * 1.7, u * 1.7] };
    });
    const flap = new THREE.Mesh(flapGeo, leather);
    flap.castShadow = true;
    flap.receiveShadow = true;
    saddle.add(flap);

    // stitched edge piping along the flap perimeter
    const edgePts = [];
    const perimeter = 60;
    for (let i = 0; i < perimeter; i++) {
      const a = (i / perimeter) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const v = 0.5 + 0.5 * Math.sign(ca) * Math.pow(Math.abs(ca), 0.72);
      const u = 0.5 + 0.5 * Math.sign(sa) * Math.pow(Math.abs(sa), 0.72);
      const vv = 0.5 + 0.5 * Math.sign(2 * v - 1) * Math.pow(Math.abs(2 * v - 1), 0.82);
      const edge = Math.abs(2 * vv - 1);
      const thetaBot = 1.54 + 0.26 * vv + 0.11 * Math.sin(Math.PI * vv) - 0.1 * Math.pow(edge, 2.6);
      const theta = side * lerp(0.4, thetaBot, Math.pow(u, 0.94));
      const zTop = lerp(-0.11, 0.205, vv);
      const zBot = lerp(-0.015, 0.37, vv) - 0.025 * Math.pow(edge, 2.2);
      const z = lerp(zTop, zBot, Math.pow(u, 1.05));
      const off = 0.036 + 0.022 * Math.pow(u, 0.8) + 0.006 * Math.sin(Math.PI * u) + 0.004 * Math.sin(Math.PI * vv) + 0.004;
      edgePts.push(barrelPoint(theta, z, off));
    }
    const eCurve = new THREE.CatmullRomCurve3(edgePts, true, 'centripetal');
    const ePipe = new THREE.Mesh(new THREE.TubeGeometry(eCurve, 130, 0.0042, 5, true), leatherLight);
    ePipe.castShadow = true;
    saddle.add(ePipe);

    // padded knee roll on the front of the flap
    const kneeRaw = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const theta = side * (1.04 + 0.24 * t);
      const z = 0.195 + 0.135 * t + 0.016 * Math.sin(Math.PI * t);
      const off = 0.051 + 0.045 * Math.pow(Math.sin(Math.PI * t), 0.7) + 0.008 * t;
      kneeRaw.push(barrelPoint(theta, z, off));
    }
    const kneeCurve = new THREE.CatmullRomCurve3(kneeRaw, false, 'centripetal');
    const knee = new THREE.Mesh(new THREE.TubeGeometry(kneeCurve, 22, 0.021, 10, false), leatherDark);
    knee.scale.set(1, 1, 1);
    knee.castShadow = true;
    saddle.add(knee);

    // small knee roll end caps
    for (const t of [0, 1]) {
      const p = kneeCurve.getPoint(t);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), leatherDark);
      cap.position.copy(p);
      cap.castShadow = true;
      saddle.add(cap);
    }

  }

  // ---- seat -----------------------------------------------------------------
  const seatFn = (u, z) => {
    const cantle = ss(-0.04, -0.24, z);
    const pommel = ss(0.06, 0.255, z);
    const thetaMax = 0.7 - 0.15 * pommel - 0.09 * cantle;
    const theta = u * thetaMax;
    const cantleRise = 0.108 * cantle + 0.044 * cantle * Math.pow(Math.abs(u), 2.2);
    const pommelRise = 0.094 * pommel * (1 - 0.24 * u * u);
    const dish = -0.026 * Math.exp(-Math.pow((z + 0.015) / 0.105, 2)) * (1 - 0.45 * u * u);
    const off = 0.05 + cantleRise + pommelRise + dish;
    const zz = z - 0.03 * cantle + 0.024 * pommel;
    return { p: barrelPoint(theta, zz, off), uv: [(u + 1) * 0.8, (z + 0.25) * 1.9] };
  };
  const seatGeo = gridGeometry(30, 34, (uu, vv) => {
    // u across [-1,1], z from rear (-0.255) to front (0.275)
    const u = uu * 2 - 1;
    const z = lerp(-0.255, 0.275, vv);
    return seatFn(u, z);
  });
  const seatMesh = new THREE.Mesh(seatGeo, leatherDark);
  seatMesh.castShadow = true;
  seatMesh.receiveShadow = true;
  saddle.add(seatMesh);

  // seat welt/piping around the rim
  const rimPts = [];
  const rimN = 64;
  for (let i = 0; i < rimN; i++) {
    const a = (i / rimN) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const u = Math.sign(ca) * Math.pow(Math.abs(ca), 0.55);
    const v = Math.sign(sa) * Math.pow(Math.abs(sa), 0.55);
    const z = lerp(-0.255, 0.275, 0.5 + 0.5 * v);
    const res = seatFn(u, z);
    rimPts.push(res.p.clone().add(V3(0, 0.004, 0)));
  }
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'centripetal');
  const rimMesh = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 150, 0.0064, 7, true), leatherLight);
  rimMesh.castShadow = true;
  saddle.add(rimMesh);

  // stitched seam down the centre of the seat
  const seamPts = [];
  for (let i = 0; i <= 24; i++) {
    const z = lerp(-0.235, 0.26, i / 24);
    const r = seatFn(0, z);
    seamPts.push(r.p.clone().add(V3(0, 0.004, 0)));
  }
  const seamCurve = new THREE.CatmullRomCurve3(seamPts, false, 'centripetal');
  const seam = new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 44, 0.003, 5, false), thread);
  saddle.add(seam);

  // ---- girth -----------------------------------------------------------------
  const girthZ = 0.115;
  const girthGeo = gridGeometry(72, 3, (u, v) => {
    const theta = lerp(1.0, Math.PI * 2 - 1.0, u);
    const z = girthZ + (v - 0.5) * 0.062;
    const off = 0.036 + 0.004 * Math.sin(Math.PI * v);
    return { p: barrelPoint(theta, z, off), uv: [u * 6, v] };
  });
  const girth = new THREE.Mesh(girthGeo, leatherDark);
  girth.castShadow = true;
  girth.receiveShadow = true;
  saddle.add(girth);

  // girth buckle + billet keeper on the near (right / -X) side
  const bTheta = Math.PI * 2 - 1.12;
  const bOff = 0.047;
  const buckleBase = barrelPoint(bTheta, girthZ, bOff);
  const buckleNormal = V3(-Math.sin(bTheta), Math.cos(bTheta), 0).multiplyScalar(-1); // outward radial
  const buckleGroup = new THREE.Group();
  buckleGroup.position.copy(buckleBase);
  buckleGroup.lookAt(buckleBase.clone().add(V3(-1, -0.35, 0)));
  // frame
  for (const [dx, dy, sx, sy] of [
    [0, 0.026, 0.058, 0.008],
    [0, -0.026, 0.058, 0.008],
    [-0.025, 0, 0.008, 0.06],
    [0.025, 0, 0.008, 0.06],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.01), brass);
    bar.position.set(dx, dy, 0.005);
    bar.castShadow = true;
    buckleGroup.add(bar);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.008), brass);
  tongue.position.set(0.002, 0, 0.01);
  tongue.rotation.z = 0.08;
  buckleGroup.add(tongue);
  // leather billet tail through buckle
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.007), leatherDark);
  tail.position.set(0.04, -0.05, 0.008);
  tail.rotation.z = -0.08;
  tail.castShadow = true;
  buckleGroup.add(tail);
  saddle.add(buckleGroup);
  void buckleNormal;

  // ---- stirrup leathers, irons and treads -----------------------------------
  for (const side of [1, -1]) {
    const sx = side;
    // leather strap emerging from under the flap
    const pts = sampleSmooth(
      [
        V3(sx * 0.3, 1.5, 0.07),
        V3(sx * 0.365, 1.4, 0.085),
        V3(sx * 0.397, 1.26, 0.092),
        V3(sx * 0.405, 1.05, 0.1),
        V3(sx * 0.405, 0.9, 0.106),
      ],
      26
    );
    const normals = pts.map(() => V3(sx, 0.05, 0));
    // keep normals perpendicular-ish to strap (side-facing)
    const strap = sweepStrap(pts, normals, 0.026, 0.007, false, leatherDark);
    saddle.add(strap);

    // stirrup leather buckle near the top
    const bTop = pts[7];
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.04), brass);
    bk.position.copy(bTop).add(V3(sx * 0.006, 0, 0));
    bk.castShadow = true;
    saddle.add(bk);

    // iron ring (torus in YZ plane) + rubber tread
    const ringCenter = V3(sx * 0.408, 0.818, 0.112);
    const ringGeo = new THREE.TorusGeometry(0.052, 0.0075, 8, 26);
    ringGeo.rotateY(Math.PI / 2);
    ringGeo.scale(1, 1.32, 0.86);
    const ring = new THREE.Mesh(ringGeo, steel);
    ring.position.copy(ringCenter);
    ring.castShadow = true;
    saddle.add(ring);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.07), leatherDark);
    eye.position.copy(ringCenter).add(V3(0, 0.066, 0));
    eye.castShadow = true;
    saddle.add(eye);

    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.016, 0.045), rubber);
    tread.position.copy(ringCenter).add(V3(0, -0.066, 0.002));
    tread.rotation.x = 0.08;
    tread.castShadow = true;
    saddle.add(tread);

    // outer edge highlight of the iron
    const treadRib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.007, 0.05), steel);
    treadRib.position.copy(tread.position).add(V3(0, -0.011, 0));
    treadRib.rotation.x = 0.08;
    saddle.add(treadRib);
  }

  return saddle;
}

// --------------------------------------------------------------- bridle build
function buildBridle(materials) {
  const bridle = new THREE.Group();
  bridle.name = 'Bridle';
  const { leather, leatherDark, leatherLight, brass, steel } = materials;

  // ---- browband across the forehead just in front of the ears ----------------
  {
    const pts = [];
    const normals = [];
    const N = 26;
    for (let i = 0; i < N; i++) {
      const a = lerp(-1.08, 1.08, i / (N - 1));
      const dx = Math.sin(a);
      const dy = Math.cos(a);
      const cz = 1.487;
      let r = 0.02;
      let guard = 0;
      while (r < 0.24 && guard++ < 80) {
        if (horseSDF(dx * r, 1.9 + dy * r, cz) > 0) break;
        r += 0.003;
      }
      const rr = r + 0.011;
      pts.push(V3(dx * rr, 1.9 + dy * rr, cz));
      normals.push(V3(dx, dy, 0.12));
    }
    const band = sweepStrap(pts, normals, 0.03, 0.012, false, leather);
    bridle.add(band);
    // two brass browband studs
    for (const side of [1, -1]) {
      const a = side * 0.78;
      const dx = Math.sin(a);
      const dy = Math.cos(a);
      let r = 0.02;
      while (r < 0.24 && horseSDF(dx * r, 1.9 + dy * r, 1.487) < 0) r += 0.003;
      const rr = r + 0.02;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), brass);
      stud.position.set(dx * rr, 1.9 + dy * rr, 1.487 - 0.01);
      stud.scale.set(1, 1, 0.55);
      bridle.add(stud);
    }
  }

  // ---- noseband wrapped snugly around the muzzle -----------------------------
  {
    const pts = [];
    const normals = [];
    const N = 44;
    const cy0 = 1.742;
    const z0 = 1.842;
    for (let i = 0; i < N; i++) {
      const phi = (i / N) * Math.PI * 2;
      const sx = Math.sin(phi);
      const cy = Math.cos(phi);
      const zc = z0 - 0.058 * cy;
      let r = 0.02;
      let guard = 0;
      // march outwards from the centre of the muzzle cross-section
      while (r < 0.2 && guard++ < 80 && horseSDF(sx * r, cy0 + cy * r, zc) < 0) r += 0.003;
      // make sure we exit the surface even for odd directions
      while (r < 0.24 && horseSDF(sx * r, cy0 + cy * r, zc) < 0) r += 0.003;
      const rr = r + 0.011;
      pts.push(V3(sx * rr, cy0 + cy * rr, zc));
      normals.push(V3(sx, cy, -0.16 * cy));
    }
    const band = sweepStrap(pts, normals, 0.032, 0.013, true, leather);
    bridle.add(band);

    // subtle raised noseband padding on each side of the nose
    for (const side of [1, -1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0045, 6, 16), brass);
      const phi = side > 0 ? 1.32 : Math.PI - 1.32;
      // position near the side of the noseband by sampling the same loop
      const idx = Math.round((((phi / (Math.PI * 2)) % 1 + 1) % 1) * N) % N;
      ring.position.copy(pts[idx]).add(V3(side * 0.016, 0, 0));
      ring.rotation.y = Math.PI / 2;
      ring.scale.set(1, 1, 0.55);
      bridle.add(ring);
    }
  }

  // ---- cheekpieces from browband down behind the eye to the bit --------------
  const cheekPaths = {};
  for (const side of [1, -1]) {
    const yz = [
      [2.012, 1.512],
      [1.975, 1.528],
      [1.925, 1.552],
      [1.875, 1.585],
      [1.82, 1.635],
      [1.77, 1.70],
      [1.725, 1.775],
      [1.688, 1.845],
      [1.665, 1.885],
    ];
    const raw = [];
    for (const [y, z] of yz) {
      const x = sideX(y, z, side) + side * 0.009;
      raw.push(V3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(raw, false, 'centripetal');
    const pts = curve.getPoints(34);
    const normals = pts.map((p) => V3(side, 0.08, 0.1));
    const band = sweepStrap(pts, normals, 0.027, 0.011, false, leather);
    bridle.add(band);
    cheekPaths[side] = { curve, end: pts[pts.length - 1] };

    // brass cheek buckle
    const bp = curve.getPoint(0.12);
    const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 5, 4), brass);
    buckle.position.copy(bp).add(V3(side * 0.015, 0, 0));
    buckle.rotation.y = Math.PI / 2;
    buckle.rotation.x = Math.PI / 4;
    buckle.scale.set(1, 1.2, 0.65);
    bridle.add(buckle);

    // second keeper loop lower down
    const bp2 = curve.getPoint(0.58);
    const keeper = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.032, 0.04), leatherDark);
    keeper.position.copy(bp2).add(V3(side * 0.007, 0, 0));
    keeper.rotation.x = side * 0.08;
    bridle.add(keeper);
  }

  // ---- snaffle bit rings + mouthpiece ----------------------------------------
  const bitPos = {};
  for (const side of [1, -1]) {
    const p = cheekPaths[side].end;
    const ringPos = p.clone().add(V3(side * 0.012, -0.024, 0.018));
    bitPos[side] = ringPos;
    const ringGeo = new THREE.TorusGeometry(0.033, 0.006, 8, 24);
    ringGeo.rotateY(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, steel);
    ring.position.copy(ringPos);
    ring.castShadow = true;
    bridle.add(ring);

    // leather bit loop connecting cheekpiece to the ring
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 7, 16), leatherDark);
    loop.position.copy(ringPos).add(V3(0, 0.027, -0.006));
    loop.rotation.y = Math.PI / 2;
    loop.scale.set(1.35, 1, 1);
    bridle.add(loop);
  }
  const mouthBarGeo = new THREE.CylinderGeometry(0.007, 0.007, Math.abs(bitPos[1].x - bitPos[-1].x), 8);
  mouthBarGeo.rotateZ(Math.PI / 2);
  const mouthBar = new THREE.Mesh(mouthBarGeo, steel);
  mouthBar.position.set(0, (bitPos[1].y + bitPos[-1].y) / 2, (bitPos[1].z + bitPos[-1].z) / 2 - 0.008);
  bridle.add(mouthBar);

  return bridle;
}

// ------------------------------------------------------------------ factory
export function createTack(bones, boneByName, { HEAD_REST }) {
  const leatherTextures = createLeatherTextures(8);
  // repeat vertically along straps/sheets
  leatherTextures.map.repeat.set(1.6, 1.6);
  leatherTextures.normalMap.repeat.set(1.6, 1.6);

  const leather = new THREE.MeshPhysicalMaterial({
    map: leatherTextures.map,
    normalMap: leatherTextures.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xdec5b2,
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.42,
    sheen: 0.28,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xd09a68),
    envMapIntensity: 0.8,
    side: THREE.DoubleSide,
  });
  const leatherDark = leather.clone();
  leatherDark.color = new THREE.Color(0xcdb29e);
  leatherDark.roughness = 0.42;
  leatherDark.clearcoat = 0.34;

  const leatherLight = new THREE.MeshStandardMaterial({
    // tan piping and stitching
    color: new THREE.Color(0x9d724d),
    roughness: 0.58,
    metalness: 0.04,
    envMapIntensity: 0.6,
    side: THREE.DoubleSide,
  });

  const thread = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xb8936c), roughness: 0.82 });

  const padMap = createPadTexture();
  const pad = new THREE.MeshPhysicalMaterial({
    map: padMap,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.65,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0x6f8a75),
    side: THREE.DoubleSide,
    envMapIntensity: 0.45,
  });

  const cream = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xc3a57f),
    roughness: 0.7,
    metalness: 0.1,
    envMapIntensity: 0.7,
    side: THREE.DoubleSide,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xe0b46c),
    roughness: 0.28,
    metalness: 0.92,
    envMapIntensity: 1.15,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xc7c7cc),
    roughness: 0.26,
    metalness: 0.95,
    envMapIntensity: 1.2,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.92 });

  const materials = { leather, leatherDark, leatherLight, pad, cream, brass, steel, rubber, thread };

  const saddle = buildSaddle(materials);
  const bridle = buildBridle(materials);

  // Parent to skeleton bones so tack follows every sway of the body and head.
  const bodyBone = bones[1];
  bodyBone.add(saddle);
  saddle.position.set(-SPINE.bodyPivot.x, -SPINE.bodyPivot.y, -SPINE.bodyPivot.z);

  const headBone = boneByName.head;
  headBone.add(bridle);
  bridle.position.set(-HEAD_REST.x, -HEAD_REST.y, -HEAD_REST.z);

  const group = new THREE.Group();
  group.name = 'Tack';
  saddle.visible = false;
  bridle.visible = false;

  return {
    group,
    saddle,
    bridle,
    setVisible(v) {
      saddle.visible = v;
      bridle.visible = v;
    },
    setCoat() {
      /* tack is coat-independent */
    },
  };
}
