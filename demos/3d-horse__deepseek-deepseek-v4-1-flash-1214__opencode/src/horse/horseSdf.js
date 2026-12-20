// Procedural signed-distance anatomy of a horse, sculpted from smooth-blended
// ellipsoids, round cones and subtle carve-outs. Units are metres.
// Axes: +Z forward (nose), +Y up, +X is the horse's left.
import { HEAD, LEG } from './anatomy.js';

export const HORSE_BOUNDS = {
  center: [0, 1.06, 0.4],
  half: 1.76,
};

const { abs, max, min, sqrt, sign } = Math;

function smin(a, b, k) {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function ell(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = px - cx;
  const y = py - cy;
  const z = pz - cz;
  const ax = x / rx;
  const ay = y / ry;
  const az = z / rz;
  const k0 = sqrt(ax * ax + ay * ay + az * az);
  if (k0 < 1e-7) return -min(rx, min(ry, rz));
  const bx = ax / rx;
  const by = ay / ry;
  const bz = az / rz;
  const k1 = sqrt(bx * bx + by * by + bz * bz);
  return (k0 * (k0 - 1.0)) / k1;
}

// Ellipsoid rotated about the lateral (X) axis. Positive rotX tips the local
// +Y pole toward +Z (forward).
function ellR(px, py, pz, cx, cy, cz, rx, ry, rz, rotX) {
  const c = Math.cos(rotX);
  const s = Math.sin(rotX);
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  const ly = dy * c + dz * s;
  const lz = -dy * s + dz * c;
  return ell(dx, ly, lz, 0, 0, 0, rx, ry, rz);
}

function roundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2, xScale = 1) {
  if (xScale !== 1) {
    return roundCone(px / xScale, py, pz, ax / xScale, ay, az, bx / xScale, by, bz, r1, r2, 1) * xScale;
  }
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1.0 / l2;
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const xx = pax * l2 - bax * y;
  const xy = pay * l2 - bay * y;
  const xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz;
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

/**
 * Signed distance to the horse's skin (without mane, hooves, eyes or ears).
 * Negative inside, positive outside.
 */
export function horseSDF(x, y, z) {
  if (abs(x) > 0.6 || y > 2.25 || y < -0.05 || z < -1.22 || z > 2.12) return 0.35;

  // ---------------------------------------------------------------- barrel
  let d = ell(x, y, z, 0.0, 1.265, 0.0, 0.318, 0.335, 0.66);
  d = smin(d, ell(x, y, z, 0.0, 1.105, 0.04, 0.288, 0.245, 0.525), 0.1);
  d = smin(d, ell(x, y, z, 0.0, 1.265, 0.47, 0.3, 0.355, 0.33), 0.1);
  d = smin(d, ell(x, y, z, 0.0, 1.16, 0.675, 0.225, 0.195, 0.18), 0.075);
  d = smin(d, ell(x, y, z, 0.0, 1.435, -0.33, 0.268, 0.158, 0.34), 0.09);
  d = smin(d, ell(x, y, z, 0.0, 1.45, -0.73, 0.278, 0.182, 0.315), 0.085);
  d = smin(d, ell(x, y, z, 0.0, 1.615, 0.43, 0.135, 0.078, 0.27), 0.075);

  // Haunches (top tips forward) & shoulder blades (top tips back)
  d = smin(d, ellR(x, y, z, 0.19, 1.27, -0.73, 0.16, 0.29, 0.268, 0.2), 0.075);
  d = smin(d, ellR(x, y, z, -0.19, 1.27, -0.73, 0.16, 0.29, 0.268, 0.2), 0.075);
  d = smin(d, ellR(x, y, z, 0.208, 1.325, 0.555, 0.137, 0.29, 0.21, -0.28), 0.08);
  d = smin(d, ellR(x, y, z, -0.208, 1.325, 0.555, 0.137, 0.29, 0.21, -0.28), 0.08);

  // Tail dock
  d = smin(d, roundCone(x, y, z, 0, 1.48, -0.97, 0, 1.445, -1.085, 0.056, 0.038, 0.9), 0.05);

  // ------------------------------------------------------------------ neck
  let neck = roundCone(x, y, z, 0, 1.42, 0.58, 0, 1.59, 0.75, 0.3, 0.255, 0.7);
  neck = smin(neck, roundCone(x, y, z, 0, 1.59, 0.75, 0, 1.77, 0.92, 0.255, 0.205, 0.72), 0.055);
  neck = smin(neck, roundCone(x, y, z, 0, 1.77, 0.92, 0, 1.915, 1.1, 0.205, 0.17, 0.74), 0.05);
  neck = smin(neck, roundCone(x, y, z, 0, 1.915, 1.1, 0, 1.965, 1.255, 0.17, 0.145, 0.78), 0.05);
  // arched crest along the top line, kept inside the silhouette
  neck = smin(neck, roundCone(x, y, z, 0, 1.67, 0.56, 0, 2.0, 1.1, 0.1, 0.065, 0.72), 0.06);
  // throat fullness
  neck = smin(neck, roundCone(x, y, z, 0, 1.79, 1.08, 0, 1.91, 1.27, 0.105, 0.095, 0.72), 0.045);
  d = smin(d, neck, 0.07);

  // ------------------------------------------------------------------ head
  let h = ell(x, y, z, 0, 1.975, 1.475, 0.122, 0.13, 0.158);
  h = smin(h, ell(x, y, z, 0, 2.005, 1.575, 0.102, 0.108, 0.105), 0.045);
  h = smin(h, roundCone(x, y, z, 0, 1.995, 1.6, 0, 1.75, 1.855, 0.1, 0.066, 0.8), 0.045);
  h = smin(h, ell(x, y, z, 0, 1.82, 1.76, 0.082, 0.07, 0.108), 0.045);
  h = smin(h, roundCone(x, y, z, 0, 1.75, 1.84, 0, 1.695, 1.94, 0.068, 0.079, 0.88), 0.04);
  h = smin(h, ell(x, y, z, 0, 1.675, 1.956, 0.078, 0.078, 0.078), 0.035);
  h = smin(h, ell(x, y, z, 0, 1.632, 1.975, 0.06, 0.052, 0.06), 0.03);
  h = smin(h, ell(x, y, z, 0, 1.6, 1.9, 0.055, 0.055, 0.085), 0.04);
  // jaw, jowls and cheeks
  h = smin(h, roundCone(x, y, z, 0, 1.775, 1.45, 0, 1.6, 1.85, 0.1, 0.055, 0.8), 0.05);
  h = smin(h, ell(x, y, z, 0.07, 1.76, 1.54, 0.078, 0.13, 0.135), 0.045);
  h = smin(h, ell(x, y, z, -0.07, 1.76, 1.54, 0.078, 0.13, 0.135), 0.045);
  h = smin(h, ell(x, y, z, 0.06, 1.69, 1.515, 0.062, 0.092, 0.1), 0.045);
  h = smin(h, ell(x, y, z, -0.06, 1.69, 1.515, 0.062, 0.092, 0.1), 0.045);
  h = smin(h, ell(x, y, z, 0.058, 1.7, 1.69, 0.05, 0.085, 0.115), 0.05);
  h = smin(h, ell(x, y, z, -0.058, 1.7, 1.69, 0.05, 0.085, 0.115), 0.05);
  // brow / orbital ridge
  h = smin(h, ell(x, y, z, 0.085, 1.915, 1.63, 0.055, 0.055, 0.072), 0.035);
  h = smin(h, ell(x, y, z, -0.085, 1.915, 1.63, 0.055, 0.055, 0.072), 0.035);
  // nose bridge highlight
  h = smin(h, roundCone(x, y, z, 0, 1.925, 1.65, 0, 1.7, 1.9, 0.056, 0.049, 0.77), 0.05);
  d = smin(d, h, 0.038);

  // ------------------------------------------------------------ front legs
  {
    const F = LEG.front;
    const xf = F.x;
    for (const s of [-1, 1]) {
      const x0 = s * xf;
      let leg = roundCone(x, y, z, x0 * 1.04, F.pivot.y, F.pivot.z - 0.02, x0, F.middle.y + 0.01, F.middle.z, 0.104, 0.062);
      leg = smin(leg, ell(x, y, z, x0 * 1.03, 1.005, 0.5, 0.052, 0.075, 0.072), 0.04);
      leg = smin(leg, ell(x, y, z, x0, F.middle.y, F.middle.z, 0.059, 0.078, 0.07), 0.03);
      leg = smin(leg, roundCone(x, y, z, x0, F.middle.y - 0.025, F.middle.z - 0.002, x0, F.fetlock.y + 0.025, F.fetlock.z - 0.01, 0.048, 0.046), 0.028);
      leg = smin(leg, roundCone(x, y, z, x0, 0.56, F.middle.z - 0.044, x0, 0.265, F.fetlock.z - 0.038, 0.023, 0.022), 0.032);
      leg = smin(leg, ell(x, y, z, x0, F.fetlock.y, F.fetlock.z, 0.056, 0.066, 0.072), 0.028);
      leg = smin(leg, roundCone(x, y, z, x0, F.fetlock.y - 0.015, F.fetlock.z + 0.01, x0, F.coronet.y - 0.015, F.coronet.z, 0.05, 0.052), 0.028);
      d = smin(d, leg, 0.055);
    }
  }

  // ------------------------------------------------------------- hind legs
  {
    const H = LEG.hind;
    const xh = H.x;
    const makeHind = (s) => {
      const x0 = s * xh;
      let leg = roundCone(x, y, z, x0 * 1.02, 1.075, -0.63, x0, H.middle.y + 0.015, H.middle.z + 0.002, 0.118, 0.064);
      leg = smin(leg, ellR(x, y, z, x0 * 1.02, 1.16, -0.8, 0.124, 0.23, 0.16, 0.3), 0.05);
      leg = smin(leg, ell(x, y, z, x0, H.middle.y, H.middle.z, 0.059, 0.085, 0.075), 0.03);
      leg = smin(leg, ell(x, y, z, x0, H.middle.y + 0.04, H.middle.z - 0.075, 0.045, 0.057, 0.048), 0.03);
      leg = smin(leg, roundCone(x, y, z, x0, H.middle.y - 0.01, H.middle.z - 0.005, x0, H.middle.y + 0.035, H.middle.z - 0.082, 0.042, 0.034), 0.03);
      leg = smin(leg, roundCone(x, y, z, x0, H.middle.y - 0.025, H.middle.z + 0.01, x0, H.fetlock.y + 0.025, H.fetlock.z, 0.048, 0.046), 0.028);
      leg = smin(leg, roundCone(x, y, z, x0, 0.555, H.middle.z - 0.03, x0, 0.26, H.fetlock.z - 0.045, 0.023, 0.022), 0.032);
      leg = smin(leg, ell(x, y, z, x0, H.fetlock.y, H.fetlock.z, 0.056, 0.066, 0.072), 0.028);
      leg = smin(leg, roundCone(x, y, z, x0, H.fetlock.y - 0.01, H.fetlock.z + 0.013, x0, H.coronet.y - 0.015, H.coronet.z, 0.05, 0.052), 0.028);
      return leg;
    };
    d = smin(d, makeHind(1), 0.055);
    d = smin(d, makeHind(-1), 0.055);
  }

  // ------------------------------------------------------- sockets & flares
  {
    const { eye, nostril } = HEAD;
    d = smax(d, -ell(x, y, z, 0.118, eye.y, eye.z, 0.05, 0.038, 0.05), 0.02);
    d = smax(d, -ell(x, y, z, -0.118, eye.y, eye.z, 0.05, 0.038, 0.05), 0.02);
    d = smax(d, -ellR(x, y, z, nostril.x, nostril.y, nostril.z, 0.024, 0.035, 0.029, -0.28), 0.018);
    d = smax(d, -ellR(x, y, z, -nostril.x, nostril.y, nostril.z, 0.024, 0.035, 0.029, -0.28), 0.018);
  }

  return d;
}
