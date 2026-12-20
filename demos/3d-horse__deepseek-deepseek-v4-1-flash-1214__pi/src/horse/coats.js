import * as THREE from 'three';
import { HEAD } from './anatomy.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lin = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const COATS = {
  bay: {
    id: 'bay',
    name: 'Bay',
    note: 'Mahogany coat · black points',
    swatch: 'linear-gradient(135deg,#a85a2c 0%,#7b3c1d 48%,#1c1512 100%)',
    body: lin('#6b3c24'),
    shade: lin('#472514'),
    light: lin('#8c5735'),
    points: lin('#1c1512'),
    muzzle: lin('#2b211d'),
    eyeRing: lin('#100c0a'),
    mane: lin('#24160e'),
    maneMid: lin('#4a2f1e'),
    maneHi: lin('#9a6a45'),
    tailDrip: lin('#4a2a18'),
    hoof: lin('#1e1a17'),
    hoofHi: lin('#463c33'),
    sock: lin('#dcd1c1'),
    blaze: 0.52,
    blazeLength: 0.86,
    socks: { HR: 0.37, FL: 0.16 },
    dapple: false,
  },
  chestnut: {
    id: 'chestnut',
    name: 'Chestnut',
    note: 'Copper coat · golden mane',
    swatch: 'linear-gradient(135deg,#d08349 0%,#a5542a 50%,#733619 100%)',
    body: lin('#833f1f'),
    shade: lin('#602b12'),
    light: lin('#a25d35'),
    points: lin('#693217'),
    muzzle: lin('#402518'),
    eyeRing: lin('#150e0a'),
    mane: lin('#8a4d2a'),
    maneMid: lin('#b87848'),
    maneHi: lin('#e8b684'),
    tailDrip: lin('#9a542c'),
    hoof: lin('#3a2c22'),
    hoofHi: lin('#6a5442'),
    sock: lin('#dcd0bf'),
    blaze: 0.78,
    blazeLength: 0.82,
    socks: { HR: 0.38, HL: 0.34, FL: 0.22 },
    dapple: false,
  },
  black: {
    id: 'black',
    name: 'Black',
    note: 'Raven coat · blue sheen',
    swatch: 'linear-gradient(135deg,#4a4a55 0%,#1d1c20 46%,#0a0a0c 100%)',
    body: lin('#1e1c1e'),
    shade: lin('#0e0d10'),
    light: lin('#343033'),
    points: lin('#121012'),
    muzzle: lin('#242022'),
    eyeRing: lin('#080708'),
    mane: lin('#18161b'),
    maneMid: lin('#2c2a33'),
    maneHi: lin('#8288a6'),
    tailDrip: lin('#17141a'),
    hoof: lin('#1a1716'),
    hoofHi: lin('#3d3838'),
    sock: lin('#ddd6ca'),
    blaze: 0.0,
    blazeLength: 0.0,
    star: 0.75,
    socks: {},
    dapple: false,
  },
  grey: {
    id: 'grey',
    name: 'Dapple Grey',
    note: 'Silver coat · moon dapples',
    swatch: 'radial-gradient(circle at 28% 30%,#efede8 0 14%,#b9b8b6 15% 28%,#dedbd5 29% 42%,#8c8c8f 43% 58%,#cfccc5 59% 74%,#979693 75% 100%)',
    body: lin('#727c85'),
    shade: lin('#4e565e'),
    light: lin('#9ba4ab'),
    points: lin('#474d53'),
    muzzle: lin('#302f30'),
    eyeRing: lin('#131110'),
    mane: lin('#d7d5d0'),
    maneMid: lin('#eceae5'),
    maneHi: lin('#ffffff'),
    tailDrip: lin('#b4b1aa'),
    hoof: lin('#3b3835'),
    hoofHi: lin('#6b6660'),
    sock: lin('#ecebe6'),
    blaze: 0.58,
    blazeLength: 0.84,
    socks: {},
    dapple: true,
    dappleDark: lin('#3f4852'),
    dappleLight: lin('#c4ccd2'),
  },
  palomino: {
    id: 'palomino',
    name: 'Palomino',
    note: 'Gold coat · ivory mane',
    swatch: 'linear-gradient(135deg,#f4dfb6 0%,#d59c54 46%,#b67a35 100%)',
    body: lin('#ab6c28'),
    shade: lin('#7e4c1b'),
    light: lin('#c98f49'),
    points: lin('#8c5923'),
    muzzle: lin('#3c281a'),
    eyeRing: lin('#140f0b'),
    mane: lin('#f3e5cd'),
    maneMid: lin('#fbf2e2'),
    maneHi: lin('#ffffff'),
    tailDrip: lin('#e3d0aa'),
    hoof: lin('#3d3126'),
    hoofHi: lin('#73604b'),
    sock: lin('#e2d6c5'),
    blaze: 0.86,
    blazeLength: 0.88,
    socks: { HR: 0.38, HL: 0.38, FL: 0.25, FR: 0.25 },
    dapple: false,
  },
};

export const COAT_ORDER = ['bay', 'chestnut', 'black', 'grey', 'palomino'];

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Round dapple spots across the barrel, flanks, haunch and neck (grey coat).
function dapplePattern(x, y, z) {
  const ax = Math.abs(x);
  const barrel =
    smooth(0.08, 0.19, ax) *
    smooth(0.84, 0.98, y) *
    (1 - smooth(1.56, 1.66, y)) *
    smooth(-1.0, -0.86, z) *
    (1 - smooth(0.56, 0.7, z));
  const neck =
    smooth(0.03, 0.085, ax) *
    smooth(1.34, 1.44, y) *
    (1 - smooth(2.02, 2.12, y)) *
    smooth(0.5, 0.62, z) *
    (1 - smooth(1.18, 1.3, z));
  const region = Math.max(barrel, neck);
  if (region <= 0.001) return 0;

  const u = z * 7.8 + (x > 0 ? 0.0 : 0.37) + (barrel < neck ? 2.1 : 0.0);
  const v = y * 7.8 + 1.9;
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  let value = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = iu + ox;
      const cy = iv + oy;
      const px = cx + 0.25 + hash2(cx, cy) * 0.5;
      const py = cy + 0.25 + hash2(cx + 17.3, cy - 8.1) * 0.5;
      const radius = 0.25 + hash2(cx - 4.2, cy + 9.7) * 0.1;
      const d = Math.hypot(u - px, v - py) / radius;
      if (d < 1) {
        const spot = 1 - smooth(0.58, 1.0, d);
        value = Math.max(value, spot);
      } else if (d < 1.65) {
        const ring = (1 - smooth(1.1, 1.65, d)) * smooth(0.95, 1.1, d);
        value = Math.min(value, -ring * 0.75);
      }
    }
  }
  return value * region;
}

function computeDorsal(x, y, z) {
  // Coordinate along the nose bridge (0 at forehead, 1 at muzzle)
  const ay = 2.0;
  const az = 1.59;
  const dy = -0.3;
  const dz = 0.37;
  const len2 = dy * dy + dz * dz;
  const t = clamp01(((y - ay) * dy + (z - az) * dz) / len2);
  const py = y - (ay + dy * t);
  const pz = z - (az + dz * t);
  // perpendicular pointing up/forward out of the dorsal face
  const ny = dz;
  const nz = -dy;
  const nlen = Math.hypot(ny, nz);
  const dorsal = (py * ny + pz * nz) / nlen;
  return { t, dorsal };
}

/**
 * Writes coat-specific linear RGB colours into the geometry's color attribute
 * using anatomical masks (points, socks, blaze, dapples, etc.).
 */
export function paintCoat(geometry, coatId) {
  const coat = COATS[coatId] || COATS.bay;
  const pos = geometry.attributes.position.array;
  const nor = geometry.attributes.normal?.array;
  let colorAttr = geometry.attributes.color;
  if (!colorAttr) {
    colorAttr = new THREE.BufferAttribute(new Float32Array(pos.length), 3);
    geometry.setAttribute('color', colorAttr);
  }
  const col = colorAttr.array;
  const { eye, nostril } = HEAD;
  const count = pos.length / 3;

  for (let i = 0; i < count; i++) {
    const j = i * 3;
    const x = pos[j];
    const y = pos[j + 1];
    const z = pos[j + 2];
    const ax = x < 0 ? -x : x;
    const ny = nor ? nor[j + 1] : 0;

    // organic mottling
    const mott =
      Math.sin(x * 29.3 + y * 17.1 + z * 31.7) * 0.55 +
      Math.sin(x * 53.7 - y * 41.3 + z * 49.1) * 0.3 +
      Math.sin(y * 9.3 + z * 13.9) * 0.4;
    let c = mix3(coat.body, coat.shade, 0.12 + 0.08 * mott);
    c = mix3(c, coat.light, 0.1 * Math.max(0, -mott));
    // warm lightening on the underside of the barrel
    if (y < 1.32 && y > 0.82 && ny < 0.1 && z < 0.68 && z > -0.82) {
      c = mix3(c, coat.light, 0.34 * smooth(0.1, -0.75, ny));
    }
    // slightly darker topline for depth
    if (ny > 0.35 && y > 1.36 && z > -1.0 && z < 0.7) {
      c = mix3(c, coat.shade, 0.26 * smooth(0.35, 0.9, ny) * smooth(1.36, 1.56, y));
    }

    // baked soft occlusion: belly crease, inner legs, throat and flank
    {
      const nx = nor ? nor[j] : 0;
      const nz = nor ? nor[j + 2] : 0;
      const side = x >= 0 ? 1 : -1;
      // inner faces of the upper legs
      if (y < 0.95) {
        const inner = smooth(0.05, -0.55, nx * side) * smooth(0.035, 0.09, ax);
        c = mix3(c, coat.shade, inner * 0.24);
      }
      // flank crease in front of the haunch / behind the ribs
      if (y > 0.9 && y < 1.3 && z < -0.4 && z > -0.75 && ax > 0.2) {
        const crease = smooth(-0.4, -0.56, z) * (1 - smooth(-0.62, -0.76, z)) * smooth(0.2, 0.33, ax) * smooth(0.2, -0.35, ny);
        c = mix3(c, coat.shade, crease * 0.16);
      }
      // shadow beneath the jaw and throat
      if (z > 1.42 && z < 1.9 && y > 1.5 && y < 1.84) {
        const throat = (1 - smooth(1.62, 1.82, y)) * smooth(1.42, 1.52, z) * (1 - smooth(1.84, 1.94, z)) * smooth(0.1, -0.45, ny);
        c = mix3(c, coat.shade, throat * 0.24);
      }
      // hollow in front of the shoulder
      if (z > 0.52 && z < 0.78 && y > 1.06 && y < 1.36 && ax > 0.16) {
        const hollow = smooth(0.52, 0.62, z) * (1 - smooth(0.68, 0.8, z)) * smooth(1.06, 1.16, y) * (1 - smooth(1.28, 1.38, y)) * smooth(0.35, 0.8, nz);
        c = mix3(c, coat.shade, hollow * 0.13);
      }
    }

    // ---- grey dapples on the barrel
    if (coat.dapple) {
      const dp = dapplePattern(x, y, z);
      if (dp > 0) c = mix3(c, coat.dappleDark, dp * 0.58);
      else if (dp < 0) c = mix3(c, coat.dappleLight, -dp * 0.48);
    }

    // ---- lower legs / dark points
    const pointMask = smooth(0.735, 0.585, y);
    if (pointMask > 0.001) {
      // leave the very bottom for socks; palms handled below
      let t = pointMask;
      // socks cover the lowest portion of chosen legs
      const isFront = z > 0.2;
      const side = x >= 0 ? 'L' : 'R';
      const key = (isFront ? 'F' : 'H') + side;
      const sockTop = coat.socks[key];
      if (sockTop !== undefined) {
        const sockMask = smooth(sockTop + 0.065, sockTop - 0.015, y) * smooth(0.76, 0.56, y);
        let sockCol = coat.sock;
        // dusty, slightly stained socks near the ground
        const dust = smooth(0.2, 0.03, y) * 0.42;
        sockCol = mix3(sockCol, coat.muzzle, dust);
        c = mix3(c, sockCol, sockMask);
        t *= 1 - sockMask;
      }
      // knees and hocks stay dark from just below the forearm/gaskin
      c = mix3(c, coat.points, t);
    }

    // ---- head details
    if (z > 1.38) {
      // dark muzzle & nostrils
      const muzzleMask =
        smooth(1.84, 1.97, z) * smooth(1.8, 1.69, y) * 0.85;
      if (muzzleMask > 0.001) c = mix3(c, coat.muzzle, muzzleMask);

      const ndy = y - nostril.y;
      const ndz = z - nostril.z;
      const ndx = ax - nostril.x;
      const nd = Math.sqrt(ndx * ndx * 0.55 + ndy * ndy + ndz * ndz);
      const nostrilMask = 1 - smooth(0.022, 0.052, nd);
      if (nostrilMask > 0.001) c = mix3(c, coat.eyeRing, nostrilMask * 0.92);

      // dark orbital ring
      const edy = y - eye.y;
      const edz = z - eye.z;
      const edx = ax - (eye.x + 0.012);
      const ed = Math.sqrt(edx * edx * 0.35 + edy * edy + edz * edz);
      const eyeRingMask = 1 - smooth(0.038, 0.078, ed);
      if (eyeRingMask > 0.001) c = mix3(c, coat.eyeRing, eyeRingMask * 0.9);

      // mouth / lower lip shadow
      const my = y - 1.612;
      const mz = z - 1.985;
      if (mz > -0.2 && my < 0.05) {
        const lip = smooth(1.86, 1.96, z) * smooth(1.7, 1.61, y) * smooth(1.6, 1.58, y);
        c = mix3(c, coat.eyeRing, clamp01(lip) * 0.35);
      }

      // white blaze along the dorsal ridge
      if (coat.blaze > 0.01) {
        const { t, dorsal } = computeDorsal(x, y, z);
        const width = 0.021 + 0.03 * coat.blaze * (0.68 + 0.32 * t) + 0.008 * Math.sin(t * 21.0) * 0.3;
        const widthJitter = width * (1 + 0.14 * Math.sin(t * 37.0 + 0.7) + 0.055 * Math.sin(t * 91.0 + 1.7));
        const along = smooth(0.02, 0.14, t) * (1 - smooth(coat.blazeLength - 0.08, coat.blazeLength + 0.02, t));
        const dorsalMask = smooth(0.028, 0.075, dorsal) * (1 - smooth(0.11, 0.16, dorsal));
        const lateralMask = 1 - smooth(0.78, 1.12, ax / widthJitter);
        const blazeMask = along * dorsalMask * lateralMask * smooth(0.2, 0.46, coat.blaze);
        if (blazeMask > 0.001) c = mix3(c, coat.sock, blazeMask);
      }
      if (coat.star) {
        const sy = (y - 1.975) / 0.045;
        const sz = (z - 1.615) / 0.05;
        const sx = x / 0.043;
        const sd = Math.sqrt(sx * sx + sy * sy * 0.6 + sz * sz);
        const starMask = (1 - smooth(0.65, 1.05, sd)) * smooth(0.36, 0.7, coat.star);
        if (starMask > 0.001) c = mix3(c, coat.sock, starMask);
      }
    }

    col[j] = clamp01(c[0]);
    col[j + 1] = clamp01(c[1]);
    col[j + 2] = clamp01(c[2]);
  }
  colorAttr.needsUpdate = true;
  return coat;
}
