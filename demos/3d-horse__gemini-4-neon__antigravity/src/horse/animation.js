import * as THREE from 'three';

/**
 * Equine Biomechanics & Procedural Animation Engine.
 *
 * Coordinate & Rig Contract:
 * - 1 unit = 1 meter, ground plane y = 0.
 * - Horse faces +Z, +Y up, +X = horse's left, -X = horse's right.
 * - Right-hand rule around +X:
 *   - Downward-hanging limb bones (-Y): rotation.x < 0 swings FORWARD (+Z),
 *     rotation.x > 0 swings BACKWARD (-Z).
 *   - Front knee folds BACKWARD only: delta rotation.x >= 0 (never negative).
 *   - Hind hip swings forward (< 0) and drives back (> 0).
 *   - Hind stifle flexes backward (> 0) in swing and extends (< 0) in push-off.
 *   - Hind hock flexes FORWARD (< 0) in swing and extends (> 0) in push-off.
 *   - Fetlocks hyperextend forward (< 0) at stance load, tuck backward (> 0) in swing.
 *   - Neck/head: +x pitches nose DOWN, -x pitches nose UP; +y turns LEFT, -y turns RIGHT.
 *   - Pelvis/spine: -x pitches forequarters UP (rear), +x pitches forequarters DOWN.
 */

const VALID_GAITS = ['idle', 'walk', 'trot', 'canter', 'gallop'];
const VALID_ACTIONS = ['rear', 'headShake', 'graze', 'reactHead', 'reactBody'];

const BONE_NAMES = [
  'pelvis', 'spine', 'ribcage', 'chest',
  'neckBase', 'neckMid', 'head', 'jaw',
  'earL', 'earR', 'eyelidL', 'eyelidR',
  'shoulderL', 'upperArmL', 'forearmL', 'kneeL', 'fetlockL', 'hoofL',
  'shoulderR', 'upperArmR', 'forearmR', 'kneeR', 'fetlockR', 'hoofR',
  'hipL', 'stifleL', 'hockL', 'hindFetlockL', 'hindHoofL',
  'hipR', 'stifleR', 'hockR', 'hindFetlockR', 'hindHoofR',
  'tail0', 'tail1', 'tail2', 'tail3',
];

const HOOF_KEYS = ['FL', 'FR', 'HL', 'HR'];
const TWO_PI = Math.PI * 2;

// ---------------------------------------------------------------------------
// Math & Monotonic Cubic Hermite (PCHIP) Curve Utilities
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function wrap01(x) {
  const r = x % 1;
  return r < 0 ? r + 1 : r;
}

/**
 * Raised-cosine smooth bell on [start, end] (supports start < end within [0, 1]).
 * Returns 0 outside [start, end], smoothly peaking at 1 at the midpoint.
 */
function smoothBell(phase, start, end) {
  if (phase <= start || phase >= end) return 0;
  const u = (phase - start) / (end - start);
  return 0.5 * (1 - Math.cos(TWO_PI * u));
}

/**
 * Compile a periodic Fritsch-Carlson monotonic cubic Hermite (PCHIP) curve
 * over phase in [0, 1). Guarantees C1 continuity across wraparound 1 -> 0
 * and zero overshoot past knot extrema (critical for knee >= 0!).
 */
function compilePeriodicCurve(knots) {
  const n = knots.length;
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  const m = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    t[i] = knots[i][0];
    v[i] = knots[i][1];
  }

  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n;
    const next = (i + 1) % n;
    const dtPrev = i === 0 ? (t[0] + 1 - t[n - 1]) : (t[i] - t[i - 1]);
    const dtNext = i === n - 1 ? (t[0] + 1 - t[n - 1]) : (t[i + 1] - t[i]);
    const dPrev = (v[i] - v[prev]) / dtPrev;
    const dNext = (v[next] - v[i]) / dtNext;

    if (dPrev * dNext <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dtNext + dtPrev;
      const w2 = dtNext + 2 * dtPrev;
      m[i] = (w1 + w2) / (w1 / dPrev + w2 / dNext);
    }
  }

  return { n, t, v, m };
}

function evalPeriodicCurve(curve, phase) {
  const p = wrap01(phase);
  const { n, t, v, m } = curve;

  let i0 = n - 1;
  let i1 = 0;
  let h = t[0] + 1 - t[n - 1];
  let localP = p >= t[n - 1] ? (p - t[n - 1]) : (p + 1 - t[n - 1]);

  if (p >= t[0] && p < t[n - 1]) {
    for (let i = 0; i < n - 1; i++) {
      if (p < t[i + 1]) {
        i0 = i;
        i1 = i + 1;
        h = t[i1] - t[i0];
        localP = p - t[i0];
        break;
      }
    }
  }

  const u = localP / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * v[i0] + h10 * h * m[i0] + h01 * v[i1] + h11 * h * m[i1];
}

/**
 * Compile a non-periodic PCHIP curve on u in [0, 1] for interactive actions.
 */
function compileCurve(knots) {
  const n = knots.length;
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  const m = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    t[i] = knots[i][0];
    v[i] = knots[i][1];
  }

  for (let i = 1; i < n - 1; i++) {
    const dtPrev = t[i] - t[i - 1];
    const dtNext = t[i + 1] - t[i];
    const dPrev = (v[i] - v[i - 1]) / dtPrev;
    const dNext = (v[i + 1] - v[i]) / dtNext;
    if (dPrev * dNext <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dtNext + dtPrev;
      const w2 = dtNext + 2 * dtPrev;
      m[i] = (w1 + w2) / (w1 / dPrev + w2 / dNext);
    }
  }
  // Zero end slopes so actions ease smoothly out of and back into rest
  m[0] = 0;
  m[n - 1] = 0;

  return { n, t, v, m };
}

function evalCurve(curve, uRaw) {
  const { n, t, v, m } = curve;
  if (uRaw <= t[0]) return v[0];
  if (uRaw >= t[n - 1]) return v[n - 1];

  let i0 = 0;
  for (let i = 0; i < n - 1; i++) {
    if (uRaw <= t[i + 1]) {
      i0 = i;
      break;
    }
  }
  const i1 = i0 + 1;
  const h = t[i1] - t[i0];
  const u = (uRaw - t[i0]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * v[i0] + h10 * h * m[i0] + h01 * v[i1] + h11 * h * m[i1];
}

// ---------------------------------------------------------------------------
// Gait Definitions & Biomechanical Periodic Curves
// ---------------------------------------------------------------------------

const GAIT_META = {
  idle:   { groundSpeed: 0.0,  freq: 0.0  },
  walk:   { groundSpeed: 1.45, freq: 0.85 },
  trot:   { groundSpeed: 3.40, freq: 1.35 },
  canter: { groundSpeed: 5.60, freq: 1.65 },
  gallop: { groundSpeed: 8.80, freq: 2.15 },
};

const GAIT_CURVES = {
  // 4-beat lateral walk: LH 0.00, LF 0.25, RH 0.50, RF 0.75 (duty ~0.62)
  walk: {
    offsets: { LH: 0.00, LF: 0.25, RH: 0.50, RF: 0.75 },
    dutyFront: 0.62,
    dutyHind: 0.62,
    front: {
      shoulder: compilePeriodicCurve([
        [0.00, -0.15], [0.31, 0.00], [0.62, 0.14], [0.80, -0.02], [0.92, -0.17],
      ]),
      upperArm: compilePeriodicCurve([
        [0.00, -0.11], [0.31, 0.03], [0.62, 0.14], [0.78, -0.09], [0.92, -0.13],
      ]),
      forearm: compilePeriodicCurve([
        [0.00, -0.09], [0.31, 0.00], [0.62, 0.08], [0.78, -0.28], [0.92, -0.11],
      ]),
      knee: compilePeriodicCurve([
        [0.00, 0.02], [0.28, 0.01], [0.56, 0.05], [0.67, 0.34], [0.79, 0.66], [0.92, 0.10],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.04], [0.26, -0.18], [0.54, -0.05], [0.66, 0.18], [0.80, 0.36], [0.94, 0.02],
      ]),
    },
    hind: {
      hip: compilePeriodicCurve([
        [0.00, -0.26], [0.31, 0.00], [0.62, 0.22], [0.76, -0.18], [0.91, -0.29],
      ]),
      stifle: compilePeriodicCurve([
        [0.00, -0.05], [0.28, 0.07], [0.60, -0.12], [0.76, 0.34], [0.91, -0.04],
      ]),
      hock: compilePeriodicCurve([
        [0.00, -0.06], [0.28, -0.13], [0.60, 0.16], [0.77, -0.58], [0.92, -0.08],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.04], [0.26, -0.18], [0.54, -0.04], [0.66, 0.22], [0.78, 0.42], [0.94, 0.02],
      ]),
    },
  },

  // 2-beat diagonal trot: LF+RH 0.00, RF+LH 0.50 (duty ~0.42, 2 crisp suspensions)
  trot: {
    offsets: { LF: 0.00, RH: 0.00, RF: 0.50, LH: 0.50 },
    dutyFront: 0.42,
    dutyHind: 0.42,
    front: {
      shoulder: compilePeriodicCurve([
        [0.00, -0.18], [0.21, 0.00], [0.42, 0.17], [0.66, -0.08], [0.86, -0.22],
      ]),
      upperArm: compilePeriodicCurve([
        [0.00, -0.14], [0.21, 0.06], [0.42, 0.18], [0.65, -0.24], [0.86, -0.18],
      ]),
      forearm: compilePeriodicCurve([
        [0.00, -0.10], [0.21, 0.02], [0.42, 0.10], [0.65, -0.44], [0.86, -0.14],
      ]),
      knee: compilePeriodicCurve([
        [0.00, 0.02], [0.20, 0.01], [0.40, 0.10], [0.54, 0.72], [0.68, 0.98], [0.86, 0.12],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.06], [0.18, -0.26], [0.38, -0.02], [0.52, 0.34], [0.68, 0.48], [0.88, 0.04],
      ]),
    },
    hind: {
      hip: compilePeriodicCurve([
        [0.00, -0.26], [0.21, 0.00], [0.42, 0.25], [0.64, -0.18], [0.85, -0.32],
      ]),
      stifle: compilePeriodicCurve([
        [0.00, -0.08], [0.20, 0.12], [0.42, -0.18], [0.65, 0.42], [0.86, -0.08],
      ]),
      hock: compilePeriodicCurve([
        [0.00, -0.06], [0.20, -0.18], [0.42, 0.22], [0.66, -0.76], [0.88, -0.08],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.06], [0.18, -0.25], [0.38, -0.02], [0.52, 0.34], [0.67, 0.50], [0.88, 0.04],
      ]),
    },
  },

  // 3-beat right-lead canter: LH 0.00, RH+LF 0.28, RF 0.56, suspension 0.84..1.00
  canter: {
    offsets: { LH: 0.00, RH: 0.28, LF: 0.28, RF: 0.56 },
    dutyFront: 0.30,
    dutyHind: 0.32,
    front: {
      shoulder: compilePeriodicCurve([
        [0.00, -0.22], [0.15, 0.00], [0.30, 0.20], [0.60, -0.14], [0.84, -0.27],
      ]),
      upperArm: compilePeriodicCurve([
        [0.00, -0.17], [0.15, 0.07], [0.30, 0.21], [0.58, -0.32], [0.84, -0.22],
      ]),
      forearm: compilePeriodicCurve([
        [0.00, -0.12], [0.15, 0.02], [0.30, 0.12], [0.58, -0.52], [0.84, -0.16],
      ]),
      knee: compilePeriodicCurve([
        [0.00, 0.02], [0.14, 0.01], [0.29, 0.14], [0.47, 0.94], [0.61, 1.14], [0.84, 0.14],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.08], [0.13, -0.30], [0.28, 0.02], [0.45, 0.44], [0.62, 0.56], [0.86, 0.04],
      ]),
    },
    hind: {
      hip: compilePeriodicCurve([
        [0.00, -0.30], [0.16, -0.01], [0.32, 0.29], [0.58, -0.22], [0.84, -0.36],
      ]),
      stifle: compilePeriodicCurve([
        [0.00, -0.10], [0.15, 0.14], [0.32, -0.22], [0.59, 0.46], [0.84, -0.10],
      ]),
      hock: compilePeriodicCurve([
        [0.00, -0.06], [0.15, -0.20], [0.32, 0.26], [0.60, -0.88], [0.86, -0.08],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.08], [0.14, -0.30], [0.29, 0.02], [0.46, 0.44], [0.61, 0.58], [0.86, 0.04],
      ]),
    },
  },

  // 4-beat right-lead gallop: LH 0.00, RH 0.14, LF 0.42, RF 0.58, suspension 0.80..1.00
  gallop: {
    offsets: { LH: 0.00, RH: 0.14, LF: 0.42, RF: 0.58 },
    dutyFront: 0.24,
    dutyHind: 0.24,
    front: {
      shoulder: compilePeriodicCurve([
        [0.00, -0.25], [0.12, -0.01], [0.24, 0.22], [0.54, -0.16], [0.82, -0.32],
      ]),
      upperArm: compilePeriodicCurve([
        [0.00, -0.20], [0.12, 0.07], [0.24, 0.24], [0.52, -0.38], [0.82, -0.26],
      ]),
      forearm: compilePeriodicCurve([
        [0.00, -0.13], [0.12, 0.04], [0.24, 0.13], [0.52, -0.62], [0.82, -0.18],
      ]),
      knee: compilePeriodicCurve([
        [0.00, 0.02], [0.11, 0.01], [0.23, 0.18], [0.38, 1.12], [0.54, 1.35], [0.82, 0.15],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.10], [0.11, -0.35], [0.23, 0.06], [0.40, 0.52], [0.56, 0.65], [0.84, 0.04],
      ]),
    },
    hind: {
      hip: compilePeriodicCurve([
        [0.00, -0.34], [0.12, -0.01], [0.24, 0.34], [0.52, -0.26], [0.82, -0.40],
      ]),
      stifle: compilePeriodicCurve([
        [0.00, -0.12], [0.11, 0.16], [0.24, -0.25], [0.53, 0.54], [0.82, -0.12],
      ]),
      hock: compilePeriodicCurve([
        [0.00, -0.06], [0.11, -0.22], [0.24, 0.30], [0.54, -0.98], [0.84, -0.08],
      ]),
      fetlock: compilePeriodicCurve([
        [0.00, -0.10], [0.11, -0.35], [0.23, 0.06], [0.40, 0.52], [0.55, 0.66], [0.84, 0.04],
      ]),
    },
  },
};

// ---------------------------------------------------------------------------
// Choreographed Action Curves ('rear', 'graze')
// ---------------------------------------------------------------------------

// Rear (~2.6s): gather squat -> majestic balanced rise (-0.68 rad pelvis)
// with planted hind legs and asymmetrically tucked front knees -> paw -> springy landing
const REAR_DURATION = 2.6;
const REAR_CURVES = {
  pelvisPitch: compileCurve([
    [0.00, 0.00], [0.10, -0.08], [0.22, -0.34], [0.38, -0.66],
    [0.54, -0.68], [0.68, -0.62], [0.83, -0.06], [0.91, -0.01], [1.00, 0.00],
  ]),
  spinePitch: compileCurve([
    [0.00, 0.00], [0.12, 0.02], [0.38, -0.11], [0.56, -0.12],
    [0.70, -0.08], [0.88, 0.01], [1.00, 0.00],
  ]),
  chestPitch: compileCurve([
    [0.00, 0.00], [0.14, 0.02], [0.40, -0.08], [0.66, -0.07],
    [0.88, 0.01], [1.00, 0.00],
  ]),
  // Counter-rotate hind hip positive so hind legs stay vertical & planted throughout gather, rear, and landing
  hindHipCounter: compileCurve([
    [0.00, 0.00], [0.10, 0.04], [0.24, 0.24], [0.40, 0.54],
    [0.56, 0.56], [0.69, 0.48], [0.84, 0.02], [1.00, 0.00],
  ]),
  hindStifle: compileCurve([
    [0.00, 0.00], [0.10, 0.05], [0.26, 0.22], [0.40, 0.28], [0.66, 0.26],
    [0.84, 0.02], [1.00, 0.00],
  ]),
  hindHock: compileCurve([
    [0.00, 0.00], [0.10, -0.06], [0.26, -0.22], [0.40, -0.26], [0.66, -0.24],
    [0.84, -0.02], [1.00, 0.00],
  ]),
  hindFetlock: compileCurve([
    [0.00, 0.00], [0.12, -0.08], [0.26, -0.22], [0.42, -0.28], [0.68, -0.24],
    [0.85, -0.04], [1.00, 0.00],
  ]),
  // Left front leg: slightly HIGHER dramatic classical tuck
  frontShoulderL: compileCurve([
    [0.00, 0.00], [0.11, -0.06], [0.34, -0.34], [0.54, -0.38],
    [0.68, -0.30], [0.83, -0.08], [0.90, 0.02], [1.00, 0.00],
  ]),
  frontUpperArmL: compileCurve([
    [0.00, 0.00], [0.11, -0.05], [0.36, -0.40], [0.54, -0.44],
    [0.68, -0.36], [0.83, -0.06], [0.90, 0.04], [1.00, 0.00],
  ]),
  frontForearmL: compileCurve([
    [0.00, 0.00], [0.11, -0.06], [0.38, -0.58], [0.54, -0.62],
    [0.68, -0.48], [0.83, -0.04], [0.90, 0.02], [1.00, 0.00],
  ]),
  frontKneeL: compileCurve([
    [0.00, 0.00], [0.11, 0.14], [0.34, 1.38], [0.54, 1.48],
    [0.68, 1.28], [0.81, 0.16], [0.88, 0.12], [0.94, 0.04], [1.00, 0.00],
  ]),
  // Right front leg: slightly lower asymmetric tuck + expressive mid-air paw
  frontShoulderR: compileCurve([
    [0.00, 0.00], [0.11, -0.06], [0.34, -0.22], [0.47, -0.25],
    [0.56, -0.36], [0.66, -0.22], [0.83, -0.08], [0.90, 0.02], [1.00, 0.00],
  ]),
  frontUpperArmR: compileCurve([
    [0.00, 0.00], [0.11, -0.05], [0.36, -0.26], [0.47, -0.28],
    [0.56, -0.40], [0.66, -0.26], [0.83, -0.06], [0.90, 0.04], [1.00, 0.00],
  ]),
  frontForearmR: compileCurve([
    [0.00, 0.00], [0.11, -0.06], [0.38, -0.42], [0.48, -0.46],
    [0.57, -0.28], [0.66, -0.42], [0.83, -0.04], [0.90, 0.02], [1.00, 0.00],
  ]),
  frontKneeR: compileCurve([
    [0.00, 0.00], [0.11, 0.14], [0.34, 1.18], [0.47, 1.26],
    [0.57, 0.72], [0.66, 1.16], [0.81, 0.16], [0.88, 0.12], [0.94, 0.04], [1.00, 0.00],
  ]),
  frontFetlock: compileCurve([
    [0.00, 0.00], [0.11, -0.14], [0.36, 0.62], [0.66, 0.58],
    [0.82, -0.04], [0.88, -0.34], [0.94, -0.12], [1.00, 0.00],
  ]),
  // Proud forward arch of neck & head so silhouette stays noble and balanced
  neckBase: compileCurve([
    [0.00, 0.00], [0.13, 0.16], [0.38, 0.44], [0.56, 0.46],
    [0.70, 0.38], [0.87, 0.14], [1.00, 0.00],
  ]),
  neckMid: compileCurve([
    [0.00, 0.00], [0.13, 0.10], [0.38, 0.30], [0.56, 0.32],
    [0.70, 0.24], [0.88, 0.08], [1.00, 0.00],
  ]),
  head: compileCurve([
    [0.00, 0.00], [0.14, -0.06], [0.38, 0.26], [0.54, 0.30],
    [0.70, 0.20], [0.88, 0.10], [1.00, 0.00],
  ]),
};

const GRAZE_DURATION = 4.6;
const HEAD_SHAKE_DURATION = 1.5;
const REACT_DURATION = 1.2;

// ---------------------------------------------------------------------------
// Pose Accumulator Helpers (Zero Per-Frame Heap Allocations)
// ---------------------------------------------------------------------------

function createPoseAccumulator() {
  const pose = Object.create(null);
  for (let i = 0; i < BONE_NAMES.length; i++) {
    pose[BONE_NAMES[i]] = {
      rx: 0, ry: 0, rz: 0,
      px: 0, py: 0, pz: 0,
      sx: 0, sy: 0, sz: 0,
    };
  }
  return pose;
}

function clearPose(pose) {
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const b = pose[BONE_NAMES[i]];
    b.rx = 0; b.ry = 0; b.rz = 0;
    b.px = 0; b.py = 0; b.pz = 0;
    b.sx = 0; b.sy = 0; b.sz = 0;
  }
}

function addRot(pose, name, rx, ry, rz, w) {
  const b = pose[name];
  if (!b) return;
  b.rx += rx * w;
  b.ry += ry * w;
  b.rz += rz * w;
}

function addPos(pose, name, px, py, pz, w) {
  const b = pose[name];
  if (!b) return;
  b.px += px * w;
  b.py += py * w;
  b.pz += pz * w;
}

function addScale(pose, name, sx, sy, sz, w) {
  const b = pose[name];
  if (!b) return;
  b.sx += sx * w;
  b.sy += sy * w;
  b.sz += sz * w;
}

function lerpPoseBone(pose, name, targetRx, targetRy, targetRz, alpha) {
  const b = pose[name];
  if (!b) return;
  b.rx = lerp(b.rx, targetRx, alpha);
  b.ry = lerp(b.ry, targetRy, alpha);
  b.rz = lerp(b.rz, targetRz, alpha);
}

/**
 * Helper: apply a fluid 4-segment tail wave.
 * Positive elevation lifts tail up/back cleanly regardless of hanging vs raised rest angle;
 * lateral sway decomposes across rz (when hanging) and -ry (when elevated).
 */
function addTailWave(pose, baseElev, elevAmp, swayAmp, phaseRad, segDelayRad, w) {
  const segElevWeights = [1.0, 0.45, 0.14, -0.06];
  const segWaveAmps = [0.45, 0.80, 1.15, 1.40];
  const segSwayAmps = [0.45, 0.85, 1.20, 1.45];

  let cumElev = 0;
  for (let i = 0; i < 4; i++) {
    const p = phaseRad - i * segDelayRad;
    const pitch = baseElev * segElevWeights[i] + Math.sin(p) * elevAmp * segWaveAmps[i];
    cumElev += pitch;
    const sway = Math.sin(p * 0.5 + 0.6) * swayAmp * segSwayAmps[i];
    const effElev = clamp(cumElev, 0, Math.PI * 0.5);
    addRot(
      pose,
      `tail${i}`,
      pitch,
      -sway * Math.sin(effElev),
      sway * Math.cos(effElev),
      w,
    );
  }
}

// ---------------------------------------------------------------------------
// Main Factory Export
// ---------------------------------------------------------------------------

export function createHorseAnimator(rig) {
  const root = rig && rig.root ? rig.root : null;
  const bones = (rig && rig.bones) ? rig.bones : Object.create(null);

  // Capture immutable rest transforms for every present bone
  const restMap = Object.create(null);
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const name = BONE_NAMES[i];
    const bone = bones[name];
    if (!bone) continue;
    const ud = bone.userData || {};
    restMap[name] = {
      pos: ud.restPos ? ud.restPos.clone() : bone.position.clone(),
      rot: ud.restRot ? ud.restRot.clone() : bone.rotation.clone(),
      scale: ud.restScale ? ud.restScale.clone() : bone.scale.clone(),
    };
  }

  const pose = createPoseAccumulator();

  // Gait blending state
  let targetGait = 'idle';
  const gaitWeights = {
    idle: 1,
    walk: 0,
    trot: 0,
    canter: 0,
    gallop: 0,
  };

  let elapsedTime = 0;
  let cyclePhase = 0;

  // Independent action states so ANY action can smoothly crossfade in/out
  const actions = {
    rear:      { active: false, time: 0, duration: REAR_DURATION, weight: 0 },
    graze:     { active: false, time: 0, duration: GRAZE_DURATION, weight: 0 },
    headShake: { active: false, time: 0, duration: HEAD_SHAKE_DURATION, weight: 0 },
    reactHead: { active: false, time: 0, duration: REACT_DURATION, weight: 0, side: 1 },
    reactBody: { active: false, time: 0, duration: REACT_DURATION, weight: 0, side: 1 },
  };
  let reactSideToggle = 1;

  // Living idle micro-motion states (blink, independent ears, idle tail swish)
  let blinkTimer = 2.6;
  let blinkProgress = -1; // -1 = eyes open, [0..blinkDuration] = blinking
  let blinkDuration = 0.22;
  let pendingDoubleBlink = false;

  const earState = {
    L: { timer: 1.4, targetX: 0.05, targetY: 0.04, targetZ: 0.0, curX: 0.05, curY: 0.04, curZ: 0.0 },
    R: { timer: 2.3, targetX: 0.04, targetY: -0.05, targetZ: 0.0, curX: 0.04, curY: -0.05, curZ: 0.0 },
  };

  let tailSwishTimer = 3.2;
  let tailSwishElapsed = -1;
  let tailSwishDuration = 1.65;
  let tailSwishDir = 1;
  let tailSwishAmp = 0.28;

  // Look-at tracking state
  let lookTarget = null; // THREE.Vector3 or null
  let curLookYaw = 0;
  let curLookPitch = 0;
  let curLookEarYaw = 0;
  const _invRootMatrix = new THREE.Matrix4();
  const _localTarget = new THREE.Vector3();
  const _headRefLocal = new THREE.Vector3(0, 1.55, 0.72);
  const _headWorldPos = new THREE.Vector3();

  // Ground solver & dust tracking state
  let hasInitializedGround = false;
  let smoothedRootY = 0;
  let baseGroundedY = 0;
  const hoofState = {
    FL: { wasInAir: false, cooldown: 0 },
    FR: { wasInAir: false, cooldown: 0 },
    HL: { wasInAir: false, cooldown: 0 },
    HR: { wasInAir: false, cooldown: 0 },
  };
  let rearLandingBurstArmed = false;

  // Deterministic lightweight pseudo-random for natural biological variation
  let rngSeed = 13379;
  function nextRand() {
    rngSeed = (rngSeed * 16807) % 2147483647;
    return (rngSeed - 1) / 2147483646;
  }

  // -------------------------------------------------------------------------
  // Gait Evaluation Helpers
  // -------------------------------------------------------------------------

  function evalFrontLeg(curves, legPhase, duty, sideSign, weight, bodyPitchHint, reachScale) {
    const p = wrap01(legPhase);
    const suffix = sideSign > 0 ? 'L' : 'R';

    const sh = evalPeriodicCurve(curves.shoulder, p) * reachScale;
    const ua = evalPeriodicCurve(curves.upperArm, p) * reachScale;
    const fa = evalPeriodicCurve(curves.forearm, p) * reachScale;
    const kn = Math.max(0, evalPeriodicCurve(curves.knee, p) * (0.94 + 0.06 * reachScale));
    const fl = evalPeriodicCurve(curves.fetlock, p);

    // Subtle natural frontal-plane abduction during swing for organic 3D clearance
    const isSwing = p >= duty;
    const swingBell = isSwing ? Math.sin(Math.PI * (p - duty) / Math.max(1e-4, 1 - duty)) : 0;
    const abduct = sideSign * 0.025 * swingBell;

    // Hoof sole stays level during stance, relaxes nicely during swing
    let hoofPitch;
    if (p < duty) {
      const s = p / duty;
      const flatFactor = Math.sin(Math.PI * clamp(s, 0, 1));
      const cumPitch = bodyPitchHint + sh + ua + fa + kn + fl;
      hoofPitch = clamp(-cumPitch * 0.72, -0.35, 0.35) * flatFactor + (1 - flatFactor) * (s < 0.5 ? 0.04 : 0.14);
    } else {
      hoofPitch = 0.16 * swingBell + 0.05;
    }

    addRot(pose, `shoulder${suffix}`, sh, 0, abduct * 0.7, weight);
    addRot(pose, `upperArm${suffix}`, ua, 0, -abduct * 0.3, weight);
    addRot(pose, `forearm${suffix}`, fa, 0, 0, weight);
    addRot(pose, `knee${suffix}`, kn, 0, 0, weight);
    addRot(pose, `fetlock${suffix}`, fl, 0, 0, weight);
    addRot(pose, `hoof${suffix}`, hoofPitch, 0, 0, weight);
  }

  function evalHindLeg(curves, legPhase, duty, sideSign, weight, pelvisPitchHint, reachScale) {
    const p = wrap01(legPhase);
    const suffix = sideSign > 0 ? 'L' : 'R';

    const hip = evalPeriodicCurve(curves.hip, p) * reachScale;
    const stifle = evalPeriodicCurve(curves.stifle, p) * reachScale;
    const hock = evalPeriodicCurve(curves.hock, p) * reachScale;
    const fl = evalPeriodicCurve(curves.fetlock, p);

    const isSwing = p >= duty;
    const swingBell = isSwing ? Math.sin(Math.PI * (p - duty) / Math.max(1e-4, 1 - duty)) : 0;
    const abduct = sideSign * 0.028 * swingBell;

    let hoofPitch;
    if (p < duty) {
      const s = p / duty;
      const flatFactor = Math.sin(Math.PI * clamp(s, 0, 1));
      const cumPitch = pelvisPitchHint + hip + stifle + hock + fl;
      hoofPitch = clamp(-cumPitch * 0.70, -0.35, 0.35) * flatFactor + (1 - flatFactor) * (s < 0.5 ? 0.04 : 0.16);
    } else {
      hoofPitch = 0.18 * swingBell + 0.05;
    }

    addRot(pose, `hip${suffix}`, hip, 0, abduct, weight);
    addRot(pose, `stifle${suffix}`, stifle, 0, -abduct * 0.4, weight);
    addRot(pose, `hock${suffix}`, hock, 0, 0, weight);
    addRot(pose, `hindFetlock${suffix}`, fl, 0, 0, weight);
    addRot(pose, `hindHoof${suffix}`, hoofPitch, 0, 0, weight);
  }

  function accumulateIdle(w) {
    // Organic weight-shift sway (two incommensurate slow frequencies)
    const sway = Math.sin(elapsedTime * 0.52) * 0.65 + Math.sin(elapsedTime * 0.31 + 1.4) * 0.35;
    const gentleYaw = Math.sin(elapsedTime * 0.37 + 0.5) * 0.045 + Math.sin(elapsedTime * 0.19) * 0.025;
    const gentlePitch = Math.sin(elapsedTime * 0.44 + 2.1) * 0.022;

    addPos(pose, 'pelvis', sway * 0.014, 0, 0, w);
    addRot(pose, 'pelvis', 0.005 * Math.sin(elapsedTime * 0.52), 0, sway * 0.015, w);
    addRot(pose, 'spine', 0, gentleYaw * 0.15, -sway * 0.008, w);
    addRot(pose, 'chest', 0, gentleYaw * 0.18, -sway * 0.012, w);

    // Counter-roll limbs gently so hooves remain naturally grounded during lateral weight shift
    addRot(pose, 'shoulderL', 0, 0, -sway * 0.012, w);
    addRot(pose, 'shoulderR', 0, 0, -sway * 0.012, w);
    addRot(pose, 'hipL', 0, 0, -sway * 0.014, w);
    addRot(pose, 'hipR', 0, 0, -sway * 0.014, w);

    // Calm alert neck/head micro-motion
    addRot(pose, 'neckBase', gentlePitch * 0.55, gentleYaw * 0.35, 0, w);
    addRot(pose, 'neckMid', gentlePitch * 0.70, gentleYaw * 0.45, sway * 0.010, w);
    addRot(pose, 'head', gentlePitch * 0.90, gentleYaw * 0.55, -sway * 0.010, w);

    // Subtle idle tail rest wave (periodic swish is layered separately in micro-life)
    addTailWave(pose, 0.04, 0.018, 0.025, elapsedTime * 1.15, 0.45, w);
  }

  function accumulateWalk(w) {
    const cfg = GAIT_CURVES.walk;
    const rad = cyclePhase * TWO_PI;

    // 2-per-stride gentle pitch + 1-per-stride hip/shoulder counter-roll & lateral spine S-bend
    const pelvisPitch = Math.sin(rad * 2 - 0.5) * 0.024;
    const pelvisRoll = Math.sin(rad + 0.35) * 0.036;
    const spinePitch = Math.sin(rad * 2 + 0.4) * 0.018;
    const spineYaw = Math.sin(rad) * 0.045;
    const chestRoll = -Math.sin(rad + 0.25) * 0.030;
    const chestPitch = -Math.sin(rad * 2 - 0.3) * 0.014;

    addRot(pose, 'pelvis', pelvisPitch, -spineYaw * 0.35, pelvisRoll, w);
    addPos(pose, 'pelvis', Math.sin(rad) * 0.012, 0, 0, w);
    addRot(pose, 'spine', spinePitch, spineYaw, -pelvisRoll * 0.45, w);
    addRot(pose, 'chest', chestPitch, -spineYaw * 0.45, chestRoll, w);

    // Natural 2-per-stride vertical head nod + subtle lateral counter-balance
    const nod = Math.sin(rad * 2 - 0.85);
    addRot(pose, 'neckBase', 0.04 + nod * 0.065, -Math.sin(rad) * 0.028, 0, w);
    addRot(pose, 'neckMid', 0.02 + Math.sin(rad * 2 - 1.2) * 0.050, -Math.sin(rad) * 0.022, 0, w);
    addRot(pose, 'head', -0.02 + Math.sin(rad * 2 - 1.55) * 0.055, Math.sin(rad) * 0.020, 0, w);

    // 4-beat lateral legs: LH 0.00, LF 0.25, RH 0.50, RF 0.75
    const frontBodyPitch = pelvisPitch + spinePitch + chestPitch;
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.LH, cfg.dutyHind, 1, w, pelvisPitch, 1.0);
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.RH, cfg.dutyHind, -1, w, pelvisPitch, 1.0);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.LF, cfg.dutyFront, 1, w, frontBodyPitch, 1.0);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.RF, cfg.dutyFront, -1, w, frontBodyPitch, 1.0);

    // Gentle relaxed tail pendulum
    addTailWave(pose, 0.14, 0.045, 0.085, rad * 2 - 0.6, 0.42, w);
  }

  function accumulateTrot(w) {
    const cfg = GAIT_CURVES.trot;
    const rad = cyclePhase * TWO_PI;

    // Crisp, athletic, stable 2-beat diagonal topline
    const pelvisPitch = -0.025 + Math.sin(rad * 2 - 0.35) * 0.036;
    const pelvisRoll = Math.sin(rad) * 0.030;
    const spinePitch = Math.sin(rad * 2 + 0.25) * 0.024;
    const spineYaw = Math.sin(rad) * 0.024;
    const chestPitch = -Math.sin(rad * 2 - 0.15) * 0.020;
    const chestRoll = -Math.sin(rad) * 0.026;

    addRot(pose, 'pelvis', pelvisPitch, -spineYaw * 0.3, pelvisRoll, w);
    addRot(pose, 'spine', spinePitch, spineYaw, -pelvisRoll * 0.4, w);
    addRot(pose, 'chest', chestPitch, -spineYaw * 0.35, chestRoll, w);

    // Collected, proud arched neck carriage with steady poised head
    const bounce = Math.sin(rad * 2 - 0.75);
    addRot(pose, 'neckBase', -0.15 + bounce * 0.038, 0, 0, w);
    addRot(pose, 'neckMid', -0.08 + Math.sin(rad * 2 - 1.1) * 0.026, 0, 0, w);
    addRot(pose, 'head', 0.21 + Math.sin(rad * 2 - 1.45) * 0.028, 0, 0, w);

    // Alert ears slightly forward in trot
    addRot(pose, 'earL', 0.08, 0.04, 0, w);
    addRot(pose, 'earR', 0.08, -0.04, 0, w);

    // Diagonal pairs: LF+RH 0.00, RF+LH 0.50
    const frontBodyPitch = pelvisPitch + spinePitch + chestPitch;
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.LF, cfg.dutyFront, 1, w, frontBodyPitch, 1.0);
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.RH, cfg.dutyHind, -1, w, pelvisPitch, 1.0);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.RF, cfg.dutyFront, -1, w, frontBodyPitch, 1.0);
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.LH, cfg.dutyHind, 1, w, pelvisPitch, 1.0);

    // Gracefully carried arched tail with crisp 2-beat plume bounce
    addTailWave(pose, 0.42, 0.095, 0.055, rad * 2 - 0.9, 0.48, w);
  }

  function accumulateCanter(w) {
    const cfg = GAIT_CURVES.canter;
    const rad = cyclePhase * TWO_PI;

    // Pronounced 1-per-stride rocking pitch (forequarters up at LH impact ~0.0,
    // pitching forward onto leading RF ~0.56, flexing/gathering into suspension ~0.90)
    const pelvisPitch = -0.015 - Math.cos(rad - 0.15) * 0.105;
    const spinePitch = Math.cos(rad - 0.35) * 0.062;
    const chestPitch = Math.cos(rad - 0.55) * 0.045;
    // Slight right-lead bend and subtle roll
    const pelvisRoll = -0.022 + Math.sin(rad - 0.4) * 0.036;
    const spineYaw = -0.035 + Math.sin(rad) * 0.024;

    addRot(pose, 'pelvis', pelvisPitch, 0.015, pelvisRoll, w);
    addRot(pose, 'spine', spinePitch, spineYaw, -pelvisRoll * 0.4, w);
    addRot(pose, 'chest', chestPitch, -0.015, -pelvisRoll * 0.35, w);

    // Coordinated rhythmic balancing neck/head nod
    addRot(pose, 'neckBase', -0.03 + Math.sin(rad - 0.45) * 0.115, -0.02, 0, w);
    addRot(pose, 'neckMid', 0.02 + Math.sin(rad - 0.85) * 0.080, -0.015, 0, w);
    addRot(pose, 'head', 0.08 + Math.sin(rad - 1.25) * 0.075, 0, 0, w);

    // Right-lead 3-beat: LH 0.00, RH+LF 0.28, RF 0.56 (leading right pair reaches slightly further)
    const frontBodyPitch = pelvisPitch + spinePitch + chestPitch;
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.LH, cfg.dutyHind, 1, w, pelvisPitch, 0.96);
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.RH, cfg.dutyHind, -1, w, pelvisPitch, 1.06);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.LF, cfg.dutyFront, 1, w, frontBodyPitch, 0.95);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.RF, cfg.dutyFront, -1, w, frontBodyPitch, 1.08);

    // Sweeping elevated tail flow
    addTailWave(pose, 0.68, 0.135, 0.070, rad - 1.1, 0.52, w);
  }

  function accumulateGallop(w) {
    const cfg = GAIT_CURVES.gallop;
    const rad = cyclePhase * TWO_PI;

    // Powerful accordion spine flexion/extension:
    // Gathered flexion around 0.85..0.05 (pelvis pitches back, spine rounds),
    // explosive extension around 0.25..0.55 (pelvis pitches forward, back flattens/extends)
    const pelvisPitch = -0.01 - Math.cos(rad + 0.15) * 0.115;
    const spinePitch = Math.cos(rad - 0.25) * 0.082;
    const chestPitch = Math.cos(rad - 0.50) * 0.062;
    const pelvisRoll = -0.018 + Math.sin(rad - 0.3) * 0.042;
    const spineYaw = -0.025 + Math.sin(rad) * 0.028;

    addRot(pose, 'pelvis', pelvisPitch, 0.012, pelvisRoll, w);
    addRot(pose, 'spine', spinePitch, spineYaw, -pelvisRoll * 0.35, w);
    addRot(pose, 'chest', chestPitch, -0.012, -pelvisRoll * 0.35, w);

    // Extended horizontal aerodynamic neck & forward head stretch with driving pump
    addRot(pose, 'neckBase', 0.36 + Math.sin(rad - 0.35) * 0.135, -0.015, 0, w);
    addRot(pose, 'neckMid', 0.19 + Math.sin(rad - 0.75) * 0.095, 0, 0, w);
    addRot(pose, 'head', -0.62 + Math.sin(rad - 1.15) * 0.090, 0, 0, w);

    // Ears slightly swept back in intense full-speed focus
    addRot(pose, 'earL', -0.22, -0.14, -0.10, w);
    addRot(pose, 'earR', -0.22, 0.14, 0.10, w);

    // Virtually closed mouth in gallop (<= 0.03 rad to avoid open-beak gap)
    addRot(pose, 'jaw', 0.012 + 0.010 * Math.sin(rad), 0, 0, w);

    // 4-beat right-lead gallop: LH 0.00, RH 0.14, LF 0.42, RF 0.58
    const frontBodyPitch = pelvisPitch + spinePitch + chestPitch;
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.LH, cfg.dutyHind, 1, w, pelvisPitch, 0.97);
    evalHindLeg(cfg.hind, cyclePhase - cfg.offsets.RH, cfg.dutyHind, -1, w, pelvisPitch, 1.05);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.LF, cfg.dutyFront, 1, w, frontBodyPitch, 0.96);
    evalFrontLeg(cfg.front, cyclePhase - cfg.offsets.RF, cfg.dutyFront, -1, w, frontBodyPitch, 1.07);

    // Tail streaming almost horizontally with high-energy wind wave
    addTailWave(pose, 0.94, 0.145, 0.085, rad * 1.0 - 1.3, 0.58, w);
  }

  // -------------------------------------------------------------------------
  // Action Evaluation & Blending
  // -------------------------------------------------------------------------

  function applyRearAction(st) {
    const u = clamp(st.time / st.duration, 0, 1);
    // Smooth entry/exit blend envelope
    const env = smootherstep(0.0, 0.10, u) * (1 - smootherstep(0.90, 1.0, u)) * st.weight;
    if (env <= 1e-4) return 0;

    // Subtle organic balance sway while upright on hind legs
    const holdMask = smoothstep(0.32, 0.44, u) * (1 - smoothstep(0.64, 0.76, u));
    const sway = Math.sin(u * Math.PI * 6.0) * 0.032 * holdMask;

    const pelP = evalCurve(REAR_CURVES.pelvisPitch, u);
    const spiP = evalCurve(REAR_CURVES.spinePitch, u);
    const chsP = evalCurve(REAR_CURVES.chestPitch, u);

    lerpPoseBone(pose, 'pelvis', pelP, sway * 0.5, sway, env);
    lerpPoseBone(pose, 'spine', spiP, -sway * 0.4, -sway * 0.6, env);
    lerpPoseBone(pose, 'chest', chsP, -sway * 0.3, -sway * 0.5, env);

    // Hind legs stay PLANTED under center of mass with slight natural stance stagger
    const hipBase = evalCurve(REAR_CURVES.hindHipCounter, u);
    const stifleBase = evalCurve(REAR_CURVES.hindStifle, u);
    const hockBase = evalCurve(REAR_CURVES.hindHock, u);
    const hFet = evalCurve(REAR_CURVES.hindFetlock, u);
    const stagger = 0.065 * smoothstep(0.08, 0.25, u) * (1 - smoothstep(0.78, 0.96, u));

    const hipL = hipBase - stagger;
    const hipR = hipBase + stagger;
    const hHoofL = clamp(-(pelP + hipL + stifleBase + hockBase + hFet) * 0.80, -0.35, 0.38);
    const hHoofR = clamp(-(pelP + hipR + stifleBase + hockBase + hFet) * 0.80, -0.35, 0.38);

    lerpPoseBone(pose, 'hipL', hipL, 0, 0.055 * env, env);
    lerpPoseBone(pose, 'stifleL', stifleBase, 0, -0.02, env);
    lerpPoseBone(pose, 'hockL', hockBase, 0, 0, env);
    lerpPoseBone(pose, 'hindFetlockL', hFet, 0, 0, env);
    lerpPoseBone(pose, 'hindHoofL', hHoofL, 0, 0, env);

    lerpPoseBone(pose, 'hipR', hipR, 0, -0.055 * env, env);
    lerpPoseBone(pose, 'stifleR', stifleBase, 0, 0.02, env);
    lerpPoseBone(pose, 'hockR', hockBase, 0, 0, env);
    lerpPoseBone(pose, 'hindFetlockR', hFet, 0, 0, env);
    lerpPoseBone(pose, 'hindHoofR', hHoofR, 0, 0, env);

    // Asymmetrically tucked front legs for lifelike rearing silhouette
    const fFet = evalCurve(REAR_CURVES.frontFetlock, u);
    const airMask = smoothstep(0.20, 0.35, u) * (1 - smoothstep(0.74, 0.85, u));
    const fHoof = airMask * 0.22 + (1 - airMask) * clamp(-fFet * 0.65, -0.25, 0.25);

    lerpPoseBone(pose, 'shoulderL', evalCurve(REAR_CURVES.frontShoulderL, u), 0, 0.06 * airMask, env);
    lerpPoseBone(pose, 'upperArmL', evalCurve(REAR_CURVES.frontUpperArmL, u), 0, 0, env);
    lerpPoseBone(pose, 'forearmL', evalCurve(REAR_CURVES.frontForearmL, u), 0, 0, env);
    lerpPoseBone(pose, 'kneeL', Math.max(0, evalCurve(REAR_CURVES.frontKneeL, u)), 0, 0, env);
    lerpPoseBone(pose, 'fetlockL', fFet, 0, 0, env);
    lerpPoseBone(pose, 'hoofL', fHoof, 0, 0, env);

    lerpPoseBone(pose, 'shoulderR', evalCurve(REAR_CURVES.frontShoulderR, u), 0, -0.06 * airMask, env);
    lerpPoseBone(pose, 'upperArmR', evalCurve(REAR_CURVES.frontUpperArmR, u), 0, 0, env);
    lerpPoseBone(pose, 'forearmR', evalCurve(REAR_CURVES.frontForearmR, u), 0, 0, env);
    lerpPoseBone(pose, 'kneeR', Math.max(0, evalCurve(REAR_CURVES.frontKneeR, u)), 0, 0, env);
    lerpPoseBone(pose, 'fetlockR', fFet * 0.92, 0, 0, env);
    lerpPoseBone(pose, 'hoofR', fHoof, 0, 0, env);

    // Majestic arched neck, spirited head toss, slightly open mouth & expressive ears
    const spiritToss = Math.sin(u * Math.PI * 4.5) * 0.06 * holdMask;
    lerpPoseBone(pose, 'neckBase', evalCurve(REAR_CURVES.neckBase, u), sway * 0.8, 0, env);
    lerpPoseBone(pose, 'neckMid', evalCurve(REAR_CURVES.neckMid, u), sway * 1.1, 0, env);
    lerpPoseBone(pose, 'head', evalCurve(REAR_CURVES.head, u) + spiritToss, sway * 1.2, -sway * 0.6, env);
    lerpPoseBone(pose, 'jaw', 0.055 * holdMask, 0, 0, env);
    lerpPoseBone(pose, 'earL', -0.20 * airMask + 0.10 * (1 - airMask), -0.18 * airMask, -0.10 * airMask, env);
    lerpPoseBone(pose, 'earR', -0.20 * airMask + 0.10 * (1 - airMask), 0.18 * airMask, 0.10 * airMask, env);

    // Tail counter-flows gracefully out behind the tilted pelvis
    const tailLift = 0.56 * smoothstep(0.10, 0.35, u) * (1 - smoothstep(0.78, 0.98, u));
    lerpPoseBone(pose, 'tail0', tailLift, 0, sway * 1.4, env);
    lerpPoseBone(pose, 'tail1', tailLift * 0.30, 0, sway * 2.0, env);
    lerpPoseBone(pose, 'tail2', -tailLift * 0.10, 0, sway * 2.4, env);
    lerpPoseBone(pose, 'tail3', -tailLift * 0.16, 0, sway * 2.6, env);

    return env;
  }

  function applyGrazeAction(st) {
    const u = clamp(st.time / st.duration, 0, 1);
    // Smooth lower (0..0.22), graze/chew hold (0.22..0.78), graceful lift (0.78..1.00)
    const downRamp = smootherstep(0.0, 0.22, u);
    const upRamp = 1 - smootherstep(0.78, 1.0, u);
    const env = downRamp * upRamp * st.weight;
    const stanceEnv = smootherstep(0.0, 0.14, u) * (1 - smootherstep(0.86, 1.0, u)) * st.weight;
    if (stanceEnv <= 1e-4) return 0;

    // Gently settle moving legs toward a natural grazing front-leg stagger stance
    // Distribute thoracic pitch smoothly across pelvis + spine + chest so neck arches naturally
    lerpPoseBone(pose, 'pelvis', 0.03 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'spine', 0.07 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'chest', 0.15 * env, 0, 0, stanceEnv);

    // Classic grazing front-leg split (spread fore-and-aft so withers dip naturally while all 4 hooves stay grounded)
    lerpPoseBone(pose, 'shoulderL', -0.35 * env, 0, 0.05 * env, stanceEnv);
    lerpPoseBone(pose, 'upperArmL', -0.06 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'forearmL', -0.03 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'kneeL', 0.01, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'fetlockL', -0.05 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hoofL', 0.22 * env, 0, 0, stanceEnv);

    lerpPoseBone(pose, 'shoulderR', 0.02 * env, 0, -0.06 * env, stanceEnv);
    lerpPoseBone(pose, 'upperArmR', 0.06 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'forearmR', 0.04 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'kneeR', 0.01, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'fetlockR', -0.05 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hoofR', -0.24 * env, 0, 0, stanceEnv);

    // Square relaxed hind legs
    lerpPoseBone(pose, 'hipL', -0.02 * env, 0, 0.015 * env, stanceEnv);
    lerpPoseBone(pose, 'stifleL', 0.02 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hockL', -0.03 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hindFetlockL', -0.02 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hindHoofL', 0, 0, 0, stanceEnv);

    lerpPoseBone(pose, 'hipR', -0.05 * env, 0, -0.015 * env, stanceEnv);
    lerpPoseBone(pose, 'stifleR', 0.02 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hockR', -0.02 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hindFetlockR', -0.02 * env, 0, 0, stanceEnv);
    lerpPoseBone(pose, 'hindHoofR', 0, 0, 0, stanceEnv);

    // Subtle natural grass-nibbling & gentle chewing (0.04-0.07 rad) during grazing hold
    const chewMask = smoothstep(0.18, 0.28, u) * (1 - smoothstep(0.72, 0.82, u));
    const nibbleTime = st.time;
    const sweepYaw = Math.sin(nibbleTime * 1.15) * 0.14 * chewMask;
    const nibbleBob = Math.sin(nibbleTime * 3.8) * 0.042 * chewMask;
    const chewPhase = Math.sin(nibbleTime * 6.2);
    const jawOpen = (0.020 + 0.048 * chewPhase * chewPhase) * chewMask;

    // Smooth organic arch distributed across spine/chest (+0.25) + neckBase (+1.18) + neckMid (+0.76) + head (-1.34)
    lerpPoseBone(pose, 'neckBase', 1.18 * env, sweepYaw * 0.35, 0, stanceEnv);
    lerpPoseBone(pose, 'neckMid', 0.76 * env + nibbleBob * 0.45, sweepYaw * 0.55, 0, stanceEnv);
    lerpPoseBone(pose, 'head', -1.34 * env + nibbleBob, sweepYaw * 0.65, -sweepYaw * 0.25, stanceEnv);
    lerpPoseBone(pose, 'jaw', jawOpen, 0, 0, stanceEnv);

    // Relaxed forward-listening ears while grazing
    lerpPoseBone(pose, 'earL', 0.14 * env, 0.08 * env, -0.08 * env, stanceEnv);
    lerpPoseBone(pose, 'earR', 0.14 * env, -0.08 * env, 0.08 * env, stanceEnv);

    return stanceEnv;
  }

  function applyHeadShakeAction(st) {
    const u = clamp(st.time / st.duration, 0, 1);
    const env = smootherstep(0.0, 0.14, u) * (1 - smootherstep(0.76, 1.0, u)) * st.weight;
    if (env <= 1e-4) return 0;

    // Vigorous spirited head toss + cascading rapid side-to-side shake
    const t = st.time;
    const freq = 26.5; // ~4.2 Hz spirited equine shake
    const decay = 1 - 0.35 * u;
    const yawBase = Math.sin(t * freq) * decay;
    const yawMid = Math.sin(t * freq - 0.55) * decay;
    const yawHead = Math.sin(t * freq - 1.10) * decay;
    const tossPitch = -0.22 * Math.sin(u * Math.PI * 2.0) * (1 - 0.3 * u);
    const rollHead = Math.sin(t * freq - 0.85) * 0.24 * decay;

    addRot(pose, 'chest', -0.02 * env, yawBase * 0.05 * env, yawBase * 0.03 * env, 1);
    addRot(pose, 'neckBase', (-0.08 + tossPitch * 0.45) * env, yawBase * 0.18 * env, yawBase * 0.06 * env, 1);
    addRot(pose, 'neckMid', (-0.06 + tossPitch * 0.60) * env, yawMid * 0.30 * env, yawMid * 0.10 * env, 1);
    addRot(pose, 'head', (0.08 + tossPitch * 0.75) * env, yawHead * 0.44 * env, rollHead * env, 1);
    addRot(pose, 'jaw', (0.024 + 0.020 * Math.abs(yawHead)) * env, 0, 0, 1);

    // Floppy expressive ear lag during shake
    const earLag = Math.sin(t * freq - 1.75) * decay;
    addRot(pose, 'earL', -0.14 * env, earLag * 0.35 * env, (-0.18 + earLag * 0.32) * env, 1);
    addRot(pose, 'earR', -0.14 * env, earLag * 0.35 * env, (0.18 + earLag * 0.32) * env, 1);

    return env;
  }

  function applyReactHeadAction(st, suppression) {
    const u = clamp(st.time / st.duration, 0, 1);
    const env = smootherstep(0.0, 0.18, u) * (1 - smootherstep(0.68, 1.0, u)) * st.weight * (1 - suppression);
    if (env <= 1e-4) return;

    const side = st.side;
    const friendlyNod = Math.sin(u * Math.PI * 2.0) * 0.10;
    addRot(pose, 'neckBase', -0.04 * env, side * 0.08 * env, 0, 1);
    addRot(pose, 'neckMid', -0.06 * env, side * 0.14 * env, 0, 1);
    addRot(pose, 'head', (-0.08 + friendlyNod) * env, side * 0.20 * env, -side * 0.08 * env, 1);
    addRot(pose, 'jaw', 0.022 * Math.sin(u * Math.PI) * env, 0, 0, 1);

    // Perk ears warmly forward
    addRot(pose, 'earL', 0.22 * env, 0.10 * env, 0.04 * env, 1);
    addRot(pose, 'earR', 0.22 * env, -0.10 * env, -0.04 * env, 1);
  }

  function applyReactBodyAction(st, suppression) {
    const u = clamp(st.time / st.duration, 0, 1);
    const env = smootherstep(0.0, 0.14, u) * (1 - smootherstep(0.72, 1.0, u)) * st.weight * (1 - suppression);
    if (env <= 1e-4) return;

    const side = st.side;
    // Crisp early skin/flank shudder ripple
    const shudderEnv = smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.28, 0.55, u));
    const shudder = Math.sin(u * Math.PI * 14.0) * shudderEnv;

    addRot(pose, 'pelvis', 0, side * 0.025 * env, shudder * 0.028 * env, 1);
    addRot(pose, 'spine', -0.02 * shudderEnv, side * 0.05 * env, -shudder * 0.042 * env, 1);
    addScale(pose, 'ribcage', shudder * 0.018 * env, 0, 0, 1);

    // Curious glance slightly toward the touched flank
    addRot(pose, 'neckMid', 0.02 * env, side * 0.18 * env, 0, 1);
    addRot(pose, 'head', 0.04 * env, side * 0.24 * env, -side * 0.06 * env, 1);

    // Ears flick back briefly then perk alertly forward
    const earPitch = u < 0.35 ? -0.22 : 0.16;
    addRot(pose, 'earL', earPitch * env, -0.10 * env, 0, 1);
    addRot(pose, 'earR', earPitch * env, 0.10 * env, 0, 1);

    // Lively expressive tail swish
    addTailWave(pose, 0.18 * env, 0.06 * env, side * 0.34 * env, u * TWO_PI * 2.2, 0.55, 1);
  }

  // -------------------------------------------------------------------------
  // Always-Alive Micro-Behaviors (Breathing, Blinking, Ears, Idle Tail Swish, Look-At)
  // -------------------------------------------------------------------------

  function updateMicroBehaviors(dt, speed) {
    // 1. Natural blinking every 3-6 seconds (snappy close, smooth open, occasional double blink)
    if (blinkProgress >= 0) {
      blinkProgress += dt;
      if (blinkProgress >= blinkDuration) {
        blinkProgress = -1;
        if (pendingDoubleBlink) {
          pendingDoubleBlink = false;
          blinkTimer = 0.14;
        } else {
          blinkTimer = 3.0 + nextRand() * 3.0;
          pendingDoubleBlink = nextRand() < 0.18;
        }
      }
    } else {
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkProgress = 0;
        blinkDuration = 0.19 + nextRand() * 0.06;
      }
    }

    // 2. Independent organic ear swivels
    const earRate = 1 - Math.exp(-7.5 * dt);
    const sides = ['L', 'R'];
    for (let i = 0; i < 2; i++) {
      const k = sides[i];
      const sign = k === 'L' ? 1 : -1;
      const es = earState[k];
      es.timer -= dt;
      if (es.timer <= 0) {
        es.timer = 1.4 + nextRand() * 3.2;
        const listenBack = nextRand() < 0.24;
        if (listenBack) {
          es.targetX = -0.18 - nextRand() * 0.14;
          es.targetY = -sign * (0.28 + nextRand() * 0.25);
          es.targetZ = -sign * (0.06 + nextRand() * 0.08);
        } else {
          es.targetX = 0.04 + nextRand() * 0.14;
          es.targetY = sign * (-0.12 + nextRand() * 0.30);
          es.targetZ = sign * (-0.06 + nextRand() * 0.10);
        }
      }
      es.curX = lerp(es.curX, es.targetX, earRate);
      es.curY = lerp(es.curY, es.targetY, earRate);
      es.curZ = lerp(es.curZ, es.targetZ, earRate);
    }

    // 3. Occasional organic tail swish during calm/slow states
    if (tailSwishElapsed >= 0) {
      tailSwishElapsed += dt;
      if (tailSwishElapsed >= tailSwishDuration) {
        tailSwishElapsed = -1;
        tailSwishTimer = 3.2 + nextRand() * 4.2;
      }
    } else {
      tailSwishTimer -= dt * Math.max(0.5, speed);
      if (tailSwishTimer <= 0) {
        tailSwishElapsed = 0;
        tailSwishDuration = 1.35 + nextRand() * 0.65;
        tailSwishDir = nextRand() < 0.5 ? 1 : -1;
        tailSwishAmp = 0.22 + nextRand() * 0.16;
      }
    }

    // 4. Smooth look-at yaw/pitch damper
    let desiredYaw = 0;
    let desiredPitch = 0;
    let desiredEarYaw = 0;

    if (lookTarget && root) {
      _invRootMatrix.copy(root.matrixWorld).invert();
      _localTarget.copy(lookTarget).applyMatrix4(_invRootMatrix);

      // Compute head/neck origin in root-local space when available
      if (bones.neckMid) {
        bones.neckMid.getWorldPosition(_headWorldPos);
        _headRefLocal.copy(_headWorldPos).applyMatrix4(_invRootMatrix);
      } else if (bones.head) {
        bones.head.getWorldPosition(_headWorldPos);
        _headRefLocal.copy(_headWorldPos).applyMatrix4(_invRootMatrix);
      } else {
        _headRefLocal.set(0, 1.55, 0.72);
      }

      const dx = _localTarget.x - _headRefLocal.x;
      const dy = _localTarget.y - _headRefLocal.y;
      const dz = _localTarget.z - _headRefLocal.z;
      const horizDist = Math.hypot(dx, dz);

      if (horizDist > 0.08) {
        const rawYaw = Math.atan2(dx, dz);
        const absYaw = Math.abs(rawYaw);

        // Fade smoothly when target orbits directly behind the horse (avoid owl-neck snap)
        const frontVis = 1 - smoothstep(Math.PI * 0.62, Math.PI * 0.90, absYaw);
        const maxNeckYaw = 0.54; // ~31 deg (+ subtle ambient idle drift stays strictly within +-35 deg!)
        desiredYaw = clamp(rawYaw, -maxNeckYaw, maxNeckYaw) * frontVis;

        const rawPitch = -Math.atan2(dy, horizDist);
        desiredPitch = clamp(rawPitch, -0.32, 0.34) * frontVis;

        // Ears still swivel attentively even when target is beside or behind the horse!
        desiredEarYaw = clamp(rawYaw, -0.65, 0.65);
      }
    }

    const lookSmooth = 1 - Math.exp(-5.5 * dt);
    curLookYaw = lerp(curLookYaw, desiredYaw, lookSmooth);
    curLookPitch = lerp(curLookPitch, desiredPitch, lookSmooth);
    curLookEarYaw = lerp(curLookEarYaw, desiredEarYaw, lookSmooth);
  }

  function applyMicroLayers(rearEnv, grazeEnv, headShakeEnv) {
    // 1. Living breathing (~0.24 Hz at rest, gently deeper/faster at active gaits)
    const exertion = gaitWeights.walk * 0.15 + gaitWeights.trot * 0.45 + gaitWeights.canter * 0.75 + gaitWeights.gallop * 1.0;
    const breathPhase = wrap01(elapsedTime * (0.24 + exertion * 0.18));
    // Asymmetric natural breath curve: crisp inhale (0..0.42), relaxed exhale (0.42..1.0)
    const inhale = breathPhase < 0.42
      ? 0.5 * (1 - Math.cos(Math.PI * breathPhase / 0.42))
      : 0.5 * (1 + Math.cos(Math.PI * (breathPhase - 0.42) / 0.58));
    const breathAmp = 1.0 + exertion * 0.55;

    addScale(pose, 'ribcage', inhale * 0.024 * breathAmp, inhale * 0.015 * breathAmp, inhale * 0.008 * breathAmp, 1);
    addScale(pose, 'chest', inhale * 0.008 * breathAmp, inhale * 0.007 * breathAmp, 0, 1);
    addRot(pose, 'spine', -inhale * 0.007 * breathAmp, 0, 0, 1);
    addRot(pose, 'chest', -inhale * 0.008 * breathAmp, 0, 0, 1);

    // 2. Blinking on eyelidL / eyelidR
    let blinkAmount = 0;
    if (blinkProgress >= 0) {
      const bu = clamp(blinkProgress / blinkDuration, 0, 1);
      // Fast close (0..0.32), brief hold (0.32..0.44), smooth open (0.44..1.0)
      if (bu < 0.32) {
        blinkAmount = smoothstep(0, 0.32, bu);
      } else if (bu < 0.44) {
        blinkAmount = 1;
      } else {
        blinkAmount = 1 - smoothstep(0.44, 1.0, bu);
      }
    }
    if (blinkAmount > 1e-4) {
      applyBlinkToEyelid('eyelidL', 1, blinkAmount);
      applyBlinkToEyelid('eyelidR', -1, blinkAmount);
    }

    // 3. Independent organic ears (softly attenuated during rear/headShake/gallop)
    const earFreedom = clamp((1 - rearEnv) * (1 - headShakeEnv * 0.85) * (1 - gaitWeights.gallop * 0.65), 0, 1);
    if (earFreedom > 1e-4) {
      addRot(pose, 'earL', earState.L.curX, earState.L.curY, earState.L.curZ, earFreedom);
      addRot(pose, 'earR', earState.R.curX, earState.R.curY, earState.R.curZ, earFreedom);
    }

    // 4. Occasional organic idle/walk/graze tail swish
    const swishFreedom = clamp((gaitWeights.idle + gaitWeights.walk * 0.55 + grazeEnv * 0.7) * (1 - rearEnv), 0, 1);
    if (tailSwishElapsed >= 0 && swishFreedom > 1e-4) {
      const su = clamp(tailSwishElapsed / tailSwishDuration, 0, 1);
      const swishEnv = Math.sin(Math.PI * su) * swishFreedom;
      addTailWave(
        pose,
        0.10 * swishEnv,
        0.04 * swishEnv,
        tailSwishDir * tailSwishAmp * swishEnv,
        su * TWO_PI * 1.5,
        0.55,
        1,
      );
    }

    // 5. Look-at tracking (strongest in idle/walk, gracefully subdued in faster gaits & actions)
    const gaitLookScale =
      gaitWeights.idle * 1.00 +
      gaitWeights.walk * 0.85 +
      gaitWeights.trot * 0.48 +
      gaitWeights.canter * 0.30 +
      gaitWeights.gallop * 0.16;
    const actionLookSuppress = clamp(1 - Math.max(rearEnv, grazeEnv, headShakeEnv), 0, 1);
    const lookWeight = gaitLookScale * actionLookSuppress;

    if (lookWeight > 1e-4 && (Math.abs(curLookYaw) > 1e-4 || Math.abs(curLookPitch) > 1e-4 || Math.abs(curLookEarYaw) > 1e-4)) {
      // Distributed neckBase(20%) + neckMid(35%) + head(45%) <= +-35 deg total
      addRot(pose, 'neckBase', curLookPitch * 0.15, curLookYaw * 0.20, 0, lookWeight);
      addRot(pose, 'neckMid', curLookPitch * 0.35, curLookYaw * 0.35, -curLookYaw * 0.04, lookWeight);
      addRot(pose, 'head', curLookPitch * 0.50, curLookYaw * 0.45, -curLookYaw * 0.08, lookWeight);

      // Subtle ear orientation toward the look target
      const earTrackWeight = clamp(actionLookSuppress * (0.35 + 0.65 * gaitLookScale), 0, 1);
      addRot(pose, 'earL', 0.06 * earTrackWeight, curLookEarYaw * 0.28 * earTrackWeight, 0, 1);
      addRot(pose, 'earR', 0.06 * earTrackWeight, curLookEarYaw * 0.28 * earTrackWeight, 0, 1);
    }
  }

  /**
   * Orientation-aware eyelid blink: supports scale-open lids, outward-rotated
   * lid caps (+X rotation), and head-aligned hemisphere lids (Z/X rotation).
   */
  function applyBlinkToEyelid(name, sideSign, blinkAmount) {
    const rest = restMap[name];
    if (!rest) return;
    if (rest.scale.y < 0.35) {
      const targetScaleDelta = (1.0 / Math.max(0.05, rest.scale.y) - 1.0) * blinkAmount;
      addScale(pose, name, 0, targetScaleDelta, 0, 1);
    } else if (Math.abs(rest.rot.y) > 0.45) {
      addRot(pose, name, 0.58 * blinkAmount, 0, 0, 1);
    } else {
      addRot(pose, name, 0.14 * blinkAmount, 0, -sideSign * 0.54 * blinkAmount, 1);
    }
  }

  // -------------------------------------------------------------------------
  // Anatomical Safety Clamps & Applying Pose to Rig
  // -------------------------------------------------------------------------

  function enforceAnatomicalConstraints() {
    // Front knees fold BACKWARD only — NEVER hyperextend negative!
    pose.kneeL.rx = clamp(pose.kneeL.rx, 0, 1.55);
    pose.kneeR.rx = clamp(pose.kneeR.rx, 0, 1.55);

    // Fetlocks within realistic elastic hyperextension / flexion bounds
    pose.fetlockL.rx = clamp(pose.fetlockL.rx, -0.42, 0.78);
    pose.fetlockR.rx = clamp(pose.fetlockR.rx, -0.42, 0.78);
    pose.hindFetlockL.rx = clamp(pose.hindFetlockL.rx, -0.42, 0.78);
    pose.hindFetlockR.rx = clamp(pose.hindFetlockR.rx, -0.42, 0.78);

    // Hind hocks: flex forward (< 0) up to ~-1.15 rad, extend (> 0) safely without over-straightening
    pose.hockL.rx = clamp(pose.hockL.rx, -1.18, 0.48);
    pose.hockR.rx = clamp(pose.hockR.rx, -1.18, 0.48);

    // Hind stifles within safe physiological envelope
    pose.stifleL.rx = clamp(pose.stifleL.rx, -0.42, 0.72);
    pose.stifleR.rx = clamp(pose.stifleR.rx, -0.42, 0.72);

    // Neck/head yaw safety (prevent unnatural over-twisting)
    pose.neckBase.ry = clamp(pose.neckBase.ry, -0.35, 0.35);
    pose.neckMid.ry = clamp(pose.neckMid.ry, -0.48, 0.48);
    pose.head.ry = clamp(pose.head.ry, -0.58, 0.58);
  }

  function applyPoseToRig() {
    for (let i = 0; i < BONE_NAMES.length; i++) {
      const name = BONE_NAMES[i];
      const bone = bones[name];
      const rest = restMap[name];
      if (!bone || !rest) continue;
      const d = pose[name];

      bone.position.set(
        rest.pos.x + d.px,
        rest.pos.y + d.py,
        rest.pos.z + d.pz,
      );
      bone.rotation.set(
        rest.rot.x + d.rx,
        rest.rot.y + d.ry,
        rest.rot.z + d.rz,
        rest.rot.order,
      );
      bone.scale.set(
        rest.scale.x * (1 + d.sx),
        rest.scale.y * (1 + d.sy),
        rest.scale.z * (1 + d.sz),
      );
    }
  }

  // -------------------------------------------------------------------------
  // Airborne Suspension Computation, Ground Contact Solver & Dust Events
  // -------------------------------------------------------------------------

  function computeSuspension(stationaryActionWeight) {
    const mobile = clamp(1 - stationaryActionWeight, 0, 1);
    if (mobile <= 1e-4) return { mask: 0, ballisticLift: 0 };

    // Trot: 2 crisp suspensions per stride [0.40..0.50] & [0.90..1.00]
    const trotMask = Math.max(
      smoothBell(cyclePhase, 0.40, 0.50),
      smoothBell(cyclePhase, 0.90, 1.00),
    );
    // Canter: clean airborne suspension [0.84..1.00]
    const canterMask = smoothBell(cyclePhase, 0.84, 1.00);
    // Gallop: major gathered suspension [0.80..1.00] + subtle extended float [0.37..0.42]
    const gallopMainMask = smoothBell(cyclePhase, 0.80, 1.00);
    const gallopMidMask = smoothBell(cyclePhase, 0.37, 0.42);
    const gallopMask = Math.max(gallopMainMask, gallopMidMask * 0.45);

    const mask = clamp(
      (gaitWeights.trot * trotMask +
       gaitWeights.canter * canterMask +
       gaitWeights.gallop * gallopMask) * mobile,
      0,
      1,
    );

    const ballisticLift = (
      gaitWeights.trot * trotMask * 0.082 +
      gaitWeights.canter * canterMask * 0.115 +
      gaitWeights.gallop * (gallopMainMask * 0.175 + gallopMidMask * 0.030)
    ) * mobile;

    return { mask, ballisticLift };
  }

  function solveGroundContactAndDust(dt, paused, stationaryActionWeight, rearEnv) {
    const dustEvents = [];
    if (!root || typeof rig.getHoofWorldPositions !== 'function') {
      return dustEvents;
    }

    // Measure hooves from neutral root.y = 0 reference
    root.position.y = 0;
    root.updateMatrixWorld(true);
    const rawHooves = rig.getHoofWorldPositions();
    if (!rawHooves) return dustEvents;

    let measuredMinY = Infinity;
    for (let i = 0; i < 4; i++) {
      const h = rawHooves[HOOF_KEYS[i]];
      if (h && Number.isFinite(h.y) && h.y < measuredMinY) {
        measuredMinY = h.y;
      }
    }
    if (!Number.isFinite(measuredMinY)) return dustEvents;

    const { mask: suspensionMask, ballisticLift } = computeSuspension(stationaryActionWeight);
    const groundPinY = -measuredMinY;

    if (!hasInitializedGround) {
      smoothedRootY = groundPinY;
      baseGroundedY = groundPinY;
      hasInitializedGround = true;
    } else if (suspensionMask < 0.05) {
      // Track stance reference height smoothly when grounded
      const baseAlpha = 1 - Math.exp(-10 * dt);
      baseGroundedY = lerp(baseGroundedY, groundPinY, baseAlpha);
    }

    // During grounded phases: pin lowest hoof cleanly to y = 0 (zero sinking, zero hovering).
    // During true airborne suspension: smooth parabolic ballistic arc above stance height.
    const suspensionRefY = Math.max(baseGroundedY, groundPinY);
    const desiredRootY = lerp(groundPinY, suspensionRefY, suspensionMask) + ballisticLift;

    // For fast suspended gaits (trot/canter/gallop), apply gentle velocity damping while
    // keeping grounded gaits (idle/walk/rear/graze) pinned identically to 0.000
    const fastGaitWeight = (gaitWeights.trot + gaitWeights.canter + gaitWeights.gallop) * (1 - stationaryActionWeight);
    if (dt > 0 && fastGaitWeight > 0.05) {
      const rate = suspensionMask > 0.02 ? 30 : 38;
      const alpha = 1 - Math.exp(-rate * dt);
      smoothedRootY = lerp(smoothedRootY, desiredRootY, alpha);
    } else {
      smoothedRootY = desiredRootY;
    }

    // Hard non-penetration floor: NO hoof may ever dip below y = 0.00!
    if (measuredMinY + smoothedRootY < 0) {
      smoothedRootY = -measuredMinY;
    }

    root.position.y = smoothedRootY;
    root.updateMatrixWorld(true);

    // Emit hoof touchdown dust events when not paused
    if (!paused) {
      const finalHooves = rig.getHoofWorldPositions();
      const gaitDustStrength =
        (gaitWeights.trot * 0.45 +
         gaitWeights.canter * 0.75 +
         gaitWeights.gallop * 1.0) * clamp(1 - stationaryActionWeight, 0, 1);

      const rearProgress = actions.rear.active ? (actions.rear.time / actions.rear.duration) : 0;
      const inRearLandingWindow = actions.rear.active && rearProgress >= 0.74 && rearProgress <= 0.96;

      for (let i = 0; i < 4; i++) {
        const key = HOOF_KEYS[i];
        const h = finalHooves && finalHooves[key];
        const hs = hoofState[key];
        if (!h || !Number.isFinite(h.y)) continue;

        if (hs.cooldown > 0) {
          hs.cooldown = Math.max(0, hs.cooldown - dt);
        }

        const isFront = key === 'FL' || key === 'FR';
        const airThreshold = (rearEnv > 0.25 && isFront) ? 0.14 : 0.072;

        if (h.y > airThreshold) {
          hs.wasInAir = true;
        } else if (hs.wasInAir && h.y <= 0.04 && hs.cooldown <= 0) {
          if (inRearLandingWindow && isFront) {
            dustEvents.push({
              position: new THREE.Vector3(h.x, 0.02, h.z),
              intensity: 0.95,
            });
            hs.wasInAir = false;
            hs.cooldown = 0.28;
            rearLandingBurstArmed = false;
          } else if (gaitDustStrength > 0.15) {
            dustEvents.push({
              position: new THREE.Vector3(h.x, 0.02, h.z),
              intensity: clamp(gaitDustStrength, 0.2, 1.0),
            });
            hs.wasInAir = false;
            hs.cooldown = 0.20;
          } else {
            hs.wasInAir = false;
          }
        }
      }

      // Safety guarantee: if rear crosses landing apex (u ~ 0.85) with front hooves already down
      if (rearLandingBurstArmed && actions.rear.active && rearProgress >= 0.855) {
        rearLandingBurstArmed = false;
        const fl = finalHooves && finalHooves.FL;
        const fr = finalHooves && finalHooves.FR;
        if (fl && hoofState.FL.cooldown <= 0) {
          dustEvents.push({ position: new THREE.Vector3(fl.x, 0.02, fl.z), intensity: 0.95 });
          hoofState.FL.cooldown = 0.28;
          hoofState.FL.wasInAir = false;
        }
        if (fr && hoofState.FR.cooldown <= 0) {
          dustEvents.push({ position: new THREE.Vector3(fr.x, 0.02, fr.z), intensity: 0.95 });
          hoofState.FR.cooldown = 0.28;
          hoofState.FR.wasInAir = false;
        }
      }
    }

    return dustEvents;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  function setGait(gait) {
    if (!VALID_GAITS.includes(gait)) return;
    targetGait = gait;
    // If grazing and user switches to a moving gait, smoothly begin lifting head
    if (gait !== 'idle' && actions.graze.active) {
      const liftStart = actions.graze.duration * 0.78;
      if (actions.graze.time < liftStart) {
        actions.graze.time = liftStart;
      }
    }
  }

  function getGait() {
    return targetGait;
  }

  function triggerAction(action) {
    if (!VALID_ACTIONS.includes(action)) return;

    if (action === 'graze') {
      const st = actions.graze;
      // Toggle off smoothly if already in the grazing hold phase
      if (st.active && st.time > st.duration * 0.22 && st.time < st.duration * 0.78) {
        st.time = st.duration * 0.78;
        return;
      }
      st.active = true;
      st.time = 0;
      // Smoothly cancel conflicting rear if triggered
      if (actions.rear.active) actions.rear.active = false;
      return;
    }

    if (action === 'rear') {
      const st = actions.rear;
      st.active = true;
      st.time = 0;
      rearLandingBurstArmed = true;
      if (actions.graze.active) actions.graze.active = false;
      return;
    }

    if (action === 'headShake') {
      const st = actions.headShake;
      st.active = true;
      st.time = 0;
      return;
    }

    if (action === 'reactHead') {
      const st = actions.reactHead;
      st.active = true;
      st.time = 0;
      // Turn warmly toward look target side if active, otherwise alternate gently
      if (Math.abs(curLookYaw) > 0.06) {
        st.side = curLookYaw >= 0 ? 1 : -1;
      } else {
        st.side = reactSideToggle;
        reactSideToggle = -reactSideToggle;
      }
      // Friendly reaction triggers a soft blink too
      if (blinkProgress < 0) {
        blinkProgress = 0;
        blinkDuration = 0.22;
      }
      return;
    }

    if (action === 'reactBody') {
      const st = actions.reactBody;
      st.active = true;
      st.time = 0;
      st.side = reactSideToggle;
      reactSideToggle = -reactSideToggle;
    }
  }

  function setLookTarget(vec3OrNull) {
    if (!vec3OrNull) {
      lookTarget = null;
      return;
    }
    if (!lookTarget) {
      lookTarget = new THREE.Vector3();
    }
    lookTarget.set(
      Number.isFinite(vec3OrNull.x) ? vec3OrNull.x : 0,
      Number.isFinite(vec3OrNull.y) ? vec3OrNull.y : 0,
      Number.isFinite(vec3OrNull.z) ? vec3OrNull.z : 0,
    );
  }

  function getActiveActionName() {
    if (actions.rear.active) return 'rear';
    if (actions.graze.active) return 'graze';
    if (actions.headShake.active) return 'headShake';
    if (actions.reactHead.active) return 'reactHead';
    if (actions.reactBody.active) return 'reactBody';
    return null;
  }

  function getState() {
    return {
      gait: targetGait,
      activeAction: getActiveActionName(),
      cyclePhase,
    };
  }

  function update(dt, options = {}) {
    const paused = Boolean(options && options.paused);
    const rawSpeed = options && options.speed !== undefined ? options.speed : 1.0;
    const speed = Number.isFinite(rawSpeed) ? Math.max(0, rawSpeed) : 1.0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 0;

    if (!paused && safeDt > 0) {
      elapsedTime += safeDt;

      // 1. Smoothly crossfade gait weights toward targetGait
      const blendRate = targetGait === 'idle' ? 3.4 : 4.4;
      const gAlpha = 1 - Math.exp(-blendRate * safeDt);
      let wSum = 0;
      for (let i = 0; i < VALID_GAITS.length; i++) {
        const g = VALID_GAITS[i];
        gaitWeights[g] = lerp(gaitWeights[g], g === targetGait ? 1 : 0, gAlpha);
        wSum += gaitWeights[g];
      }
      if (wSum > 0) {
        for (let i = 0; i < VALID_GAITS.length; i++) {
          gaitWeights[VALID_GAITS[i]] /= wSum;
        }
      }

      // 2. Advance actions and their smooth weights
      const actionDt = safeDt * (speed > 0 ? clamp(speed, 0.25, 2.0) : 0);
      const actWeightRate = 1 - Math.exp(-9.0 * safeDt);
      for (let i = 0; i < VALID_ACTIONS.length; i++) {
        const name = VALID_ACTIONS[i];
        const st = actions[name];
        if (st.active) {
          st.time += actionDt;
          st.weight = lerp(st.weight, 1, actWeightRate);
          if (st.time >= st.duration) {
            st.active = false;
            st.time = st.duration;
          }
        } else if (st.weight > 1e-4) {
          st.weight = lerp(st.weight, 0, actWeightRate);
          if (st.weight <= 1e-4) {
            st.weight = 0;
            st.time = 0;
          }
        }
      }

      // 3. Advance unified stride phase at smooth blended cadence
      const moveWeight = 1 - gaitWeights.idle;
      const stationaryWeight = clamp(
        (actions.rear.active ? actions.rear.weight : 0) +
        (actions.graze.active ? actions.graze.weight : 0),
        0,
        1,
      );
      if (moveWeight > 1e-4 && speed > 0) {
        const targetMoveFreq = (
          gaitWeights.walk * GAIT_META.walk.freq +
          gaitWeights.trot * GAIT_META.trot.freq +
          gaitWeights.canter * GAIT_META.canter.freq +
          gaitWeights.gallop * GAIT_META.gallop.freq
        ) / moveWeight;
        // Natural takeoff acceleration from ~55% cadence -> 100% cadence
        const effectiveFreq = targetMoveFreq * (0.55 + 0.45 * moveWeight) * (1 - 0.85 * stationaryWeight);
        cyclePhase = wrap01(cyclePhase + safeDt * effectiveFreq * speed);
      }

      // 4. Advance living micro-behaviors & look-at smoothing
      updateMicroBehaviors(safeDt, speed);
    }

    // 5. Evaluate blended gait pose
    clearPose(pose);
    if (gaitWeights.idle > 1e-4) accumulateIdle(gaitWeights.idle);
    if (gaitWeights.walk > 1e-4) accumulateWalk(gaitWeights.walk);
    if (gaitWeights.trot > 1e-4) accumulateTrot(gaitWeights.trot);
    if (gaitWeights.canter > 1e-4) accumulateCanter(gaitWeights.canter);
    if (gaitWeights.gallop > 1e-4) accumulateGallop(gaitWeights.gallop);

    // 6. Layer interactive actions cleanly on top
    const rearEnv = actions.rear.weight > 1e-4 ? applyRearAction(actions.rear) : 0;
    const grazeEnv = actions.graze.weight > 1e-4 ? applyGrazeAction(actions.graze) : 0;
    const headShakeEnv = actions.headShake.weight > 1e-4 ? applyHeadShakeAction(actions.headShake) : 0;

    const reactSuppress = clamp(rearEnv * 1.2 + headShakeEnv * 0.6, 0, 1);
    if (actions.reactHead.weight > 1e-4) applyReactHeadAction(actions.reactHead, reactSuppress);
    if (actions.reactBody.weight > 1e-4) applyReactBodyAction(actions.reactBody, reactSuppress);

    // 7. Layer always-alive breathing, blinking, ears, tail swish, and look-at
    applyMicroLayers(rearEnv, grazeEnv, headShakeEnv);

    // 8. Clamp critical joints against unnatural inversion/hyperextension
    enforceAnatomicalConstraints();

    // 9. Apply final bone transforms
    applyPoseToRig();

    // 10. Solve ground contact (zero sinking/hovering) and detect hoof dust touchdowns
    const stationaryActionWeight = clamp(Math.max(rearEnv, grazeEnv), 0, 1);
    const dustEvents = solveGroundContactAndDust(
      paused ? 0 : safeDt,
      paused,
      stationaryActionWeight,
      rearEnv,
    );

    // 11. Compute synchronized ground scroll speed (m/s)
    const baseGroundSpeed =
      gaitWeights.walk * GAIT_META.walk.groundSpeed +
      gaitWeights.trot * GAIT_META.trot.groundSpeed +
      gaitWeights.canter * GAIT_META.canter.groundSpeed +
      gaitWeights.gallop * GAIT_META.gallop.groundSpeed;
    const groundSpeed = paused ? 0 : baseGroundSpeed * speed * (1 - stationaryActionWeight);

    return { dustEvents, groundSpeed };
  }

  return {
    update,
    setGait,
    getGait,
    triggerAction,
    setLookTarget,
    getState,
  };
}
