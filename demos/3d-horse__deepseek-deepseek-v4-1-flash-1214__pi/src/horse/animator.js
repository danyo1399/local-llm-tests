// Procedural gait engine. Each gait produces a complete target pose; legs are
// solved with analytic two-bone IK so planted hooves stay on the ground while
// the body bobs, pitches and rolls. Gaits cross-fade by blending poses.
import { LEG } from './anatomy.js';

const PI = Math.PI;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------- gait tables
export const GAIT_CONFIG = {
  stand: { label: 'Stand', cycle: 6.0, note: 'At ease' },
  walk: {
    label: 'Walk',
    cycle: 1.12,
    bobAmp: 0.012,
    bobFreq: 2,
    bobLow: 0.14,
    bobBase: -0.006,
    bodyPitch: 0.018,
    bodyPitchAmp: 0.007,
    rollAmp: 0.017,
    yawAmp: 0.028,
    legs: {
      HL: { offset: 0.0, duty: 0.64, stride: 0.235, lift: 0.095, flex: 0.55 },
      FL: { offset: 0.25, duty: 0.64, stride: 0.25, lift: 0.125, flex: 0.82 },
      HR: { offset: 0.5, duty: 0.64, stride: 0.235, lift: 0.095, flex: 0.55 },
      FR: { offset: 0.75, duty: 0.64, stride: 0.25, lift: 0.125, flex: 0.82 },
    },
  },
  trot: {
    label: 'Trot',
    cycle: 0.7,
    bobAmp: 0.026,
    bobFreq: 2,
    bobLow: 0.22,
    bobBase: -0.004,
    bodyPitch: 0.026,
    bodyPitchAmp: 0.01,
    rollAmp: 0.012,
    yawAmp: 0.014,
    legs: {
      FL: { offset: 0.0, duty: 0.45, stride: 0.3, lift: 0.17, flex: 1.02 },
      HR: { offset: 0.0, duty: 0.45, stride: 0.28, lift: 0.135, flex: 0.82 },
      FR: { offset: 0.5, duty: 0.45, stride: 0.3, lift: 0.17, flex: 1.02 },
      HL: { offset: 0.5, duty: 0.45, stride: 0.28, lift: 0.135, flex: 0.82 },
    },
  },
  gallop: {
    label: 'Gallop',
    cycle: 0.46,
    bobAmp: 0.058,
    bobFreq: 1,
    bobLow: 0.3,
    bobBase: 0.004,
    bodyPitch: 0.028,
    bodyPitchAmp: 0.068,
    rollAmp: 0.012,
    yawAmp: 0.02,
    legs: {
      HL: { offset: 0.0, duty: 0.235, stride: 0.43, lift: 0.19, flex: 1.02 },
      HR: { offset: 0.1, duty: 0.235, stride: 0.43, lift: 0.19, flex: 1.02 },
      FL: { offset: 0.27, duty: 0.235, stride: 0.47, lift: 0.225, flex: 1.32 },
      FR: { offset: 0.38, duty: 0.235, stride: 0.47, lift: 0.225, flex: 1.32 },
    },
  },
};

const FRONT = LEG.front;
const HIND = LEG.hind;

function makeRest(L) {
  const dz1 = L.middle.z - L.pivot.z;
  const dy1 = L.middle.y - L.pivot.y;
  const dz2 = L.fetlock.z - L.middle.z;
  const dy2 = L.fetlock.y - L.middle.y;
  return {
    pivotZ: L.pivot.z,
    pivotY: L.pivot.y,
    restZ: L.fetlock.z,
    restY: L.fetlock.y,
    L1: Math.hypot(dz1, dy1),
    L2: Math.hypot(dz2, dy2),
    phi10: Math.atan2(dz1, -dy1),
    phi20: Math.atan2(dz2, -dy2),
    bend: L.bend,
  };
}
const REST = { front: makeRest(FRONT), hind: makeRest(HIND) };

// Solve the two-link chain for a fetlock target, then orient the hoof.
function solveLeg(rest, targetZ, targetY, flexExtra, rootBob, out) {
  const pz = rest.pivotZ;
  const py = rest.pivotY + rootBob;
  const dx = targetZ - pz;
  const dy = targetY - py;
  let d = Math.hypot(dx, dy);
  const dMax = rest.L1 + rest.L2 - 0.0015;
  const dMin = Math.abs(rest.L1 - rest.L2) + 0.01;
  d = clamp(d, dMin, dMax);
  const phiT = Math.atan2(dx, -dy);
  const cosAlpha = clamp((rest.L1 * rest.L1 + d * d - rest.L2 * rest.L2) / (2 * rest.L1 * d), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const phi1 = phiT + rest.bend * alpha;
  const kz = pz + rest.L1 * Math.sin(phi1);
  const ky = py - rest.L1 * Math.cos(phi1);
  const phi2 = Math.atan2(targetZ - kz, -(targetY - ky));
  const a = phi1 - rest.phi10;
  const f = a - (phi2 - rest.phi20);
  out.u = -a;
  out.k = f;
  out.p = a - f + flexExtra;
}

function stanceTarget(rest, cfg, L, phi, out) {
  // Returns [z, y, extraFlex] for a leg at cycle phase phi.
  const duty = cfg.duty;
  if (phi < duty) {
    const u = phi / duty;
    // planted: move smoothly backward under the body
    return [L.fetlock.z + cfg.stride * (1 - 2 * u), L.fetlock.y, 0];
  }
  const u = (phi - duty) / (1 - duty);
  const s = smoother(u);
  const liftShape = Math.pow(Math.max(0, Math.sin(PI * u)), 0.82);
  const lift = cfg.lift * liftShape;
  const flexExtra = cfg.flex * Math.pow(Math.max(0, Math.sin(PI * Math.min(1, u * 1.02))), 0.9);
  return [L.fetlock.z + cfg.stride * (-1 + 2 * s), L.fetlock.y + lift, flexExtra];
}

function solveGaitLeg(gait, key, cfg, phase, bob, out) {
  const isFront = key[0] === 'F';
  const L = isFront ? FRONT : HIND;
  const rest = isFront ? REST.front : REST.hind;
  let phi = (phase + cfg.offset) % 1;
  if (phi < 0) phi += 1;
  const [z, y, flex] = stanceTarget(rest, cfg, L, phi, out);
  solveLeg(rest, z, y, flex, bob, out);
}

// ------------------------------------------------------------------- poses
const POSE_SCALARS = [
  'rootY', 'rootZ', 'bodyX', 'bodyY', 'bodyZ',
  'nLowX', 'nLowY', 'nLowZ', 'nUpX', 'nUpY', 'nUpZ', 'headX', 'headY', 'headZ',
  't1X', 't1Y', 't1Z', 't2X', 't2Y', 't2Z', 't3X', 't3Y', 't3Z', 't4X', 't4Y', 't4Z',
];
const LEG_KEYS = ['FL', 'FR', 'HL', 'HR'];

function emptyPose() {
  const p = {};
  for (const k of POSE_SCALARS) p[k] = 0;
  p.legs = {};
  for (const k of LEG_KEYS) p.legs[k] = { u: 0, k: 0, p: 0 };
  return p;
}
function copyPose(dst, src) {
  for (const k of POSE_SCALARS) dst[k] = src[k];
  for (const k of LEG_KEYS) {
    dst.legs[k].u = src.legs[k].u;
    dst.legs[k].k = src.legs[k].k;
    dst.legs[k].p = src.legs[k].p;
  }
  return dst;
}
function blendPose(out, a, b, t) {
  for (const k of POSE_SCALARS) out[k] = a[k] + (b[k] - a[k]) * t;
  for (const k of LEG_KEYS) {
    const o = out.legs[k];
    const pa = a.legs[k];
    const pb = b.legs[k];
    o.u = pa.u + (pb.u - pa.u) * t;
    o.k = pa.k + (pb.k - pa.k) * t;
    o.p = pa.p + (pb.p - pa.p) * t;
  }
  return out;
}

// ------------------------------------------------------------------- idle
function standPose(p, time, greetAge) {
  const breath = Math.sin(TAU * 0.21 * time);
  const breath2 = Math.sin(TAU * 0.21 * time - 0.6);
  const sway = Math.sin(TAU * 0.075 * time + 0.4);
  const look = Math.sin(TAU * 0.061 * time + 0.2);
  const rootBob = 0.004 * breath - 0.002;

  p.rootY = rootBob;
  p.rootZ = 0;
  p.bodyX = 0.012 + 0.007 * breath;
  p.bodyY = 0.0;
  p.bodyZ = 0.012 * sway;
  p.nLowX = -0.035 + 0.024 * breath + 0.015 * sway;
  p.nLowY = 0.075 + 0.06 * Math.sin(TAU * 0.055 * time);
  p.nLowZ = 0.012 * sway;
  p.nUpX = -0.075 + 0.022 * breath2;
  p.nUpY = 0.05 + 0.04 * Math.sin(TAU * 0.055 * time + 0.35);
  p.nUpZ = 0.0;
  p.headX = 0.125 + 0.032 * Math.sin(TAU * 0.15 * time + 1.0);
  p.headY = 0.05 + 0.075 * look;
  p.headZ = 0.025 * sway;

  // slow, lazy tail swish with an occasional flick
  const swishPhase = (time * 0.31) % 1;
  const swish = Math.pow(Math.max(0, Math.sin(PI * swishPhase * 3.0)), 4) * Math.sin(swishPhase * TAU * 3);
  p.t1X = 0.16 + 0.025 * breath;
  p.t1Y = 0.2 * Math.sin(TAU * 0.3 * time) + 0.42 * swish;
  p.t1Z = 0;
  p.t2X = -0.06;
  p.t2Y = 0.15 * Math.sin(TAU * 0.3 * time - 0.55) + 0.32 * swish;
  p.t2Z = 0;
  p.t3X = -0.04;
  p.t3Y = 0.12 * Math.sin(TAU * 0.3 * time - 1.05) + 0.24 * swish;
  p.t3Z = 0;
  p.t4X = -0.02;
  p.t4Y = 0.1 * Math.sin(TAU * 0.3 * time - 1.55) + 0.18 * swish;
  p.t4Z = 0;

  // gentle greeting / head-toss overlay
  if (greetAge >= 0 && greetAge < 1.45) {
    const a = greetAge;
    const env = smooth(0, 0.16, a) * (1 - smooth(0.82, 1.4, a));
    const shake = Math.sin(a * 19.0) * Math.exp(-a * 1.9);
    const lift = Math.sin(Math.min(1, a / 0.32) * PI * 0.5) * (1 - smooth(0.45, 1.2, a));
    p.nLowX += env * (-0.2 * lift - 0.035 * Math.sin(a * 11.0) * Math.exp(-a * 2.2));
    p.nLowY += env * 0.11 * Math.sin(a * 10.5) * Math.exp(-a * 1.4) + 0.06 * lift * env;
    p.nUpX += env * (-0.1 * lift + 0.05 * Math.sin(a * 13.0 + 0.5) * Math.exp(-a * 2.0));
    p.nUpY += env * 0.07 * shake;
    p.headX += env * (0.11 * lift - 0.2 * Math.sin(a * 15.0 + 0.4) * Math.exp(-a * 1.8));
    p.headY += env * 0.16 * shake;
    p.bodyX += env * (-0.018 * lift);
    p.t1Y += env * 0.35 * Math.sin(a * 12.0) * Math.exp(-a * 1.2);
    p.t2Y += env * 0.28 * Math.sin(a * 12.0 - 0.5) * Math.exp(-a * 1.2);
    p.t3Y += env * 0.2 * Math.sin(a * 12.0 - 1.0) * Math.exp(-a * 1.2);
  }

  // planted, slightly staggered stance
  const targets = {
    FL: [FRONT.fetlock.z + 0.032, FRONT.fetlock.y],
    FR: [FRONT.fetlock.z - 0.022, FRONT.fetlock.y],
    HL: [HIND.fetlock.z - 0.03, HIND.fetlock.y],
    HR: [HIND.fetlock.z + 0.024, HIND.fetlock.y],
  };
  for (const key of LEG_KEYS) {
    const rest = key[0] === 'F' ? REST.front : REST.hind;
    const [z, y] = targets[key];
    solveLeg(rest, z, y, 0, rootBob, p.legs[key]);
  }
  return p;
}

// ------------------------------------------------------------ moving gaits
function movingPose(p, gaitName, phase, time) {
  const cfg = GAIT_CONFIG[gaitName];
  const t = phase;
  const isWalk = gaitName === 'walk';
  const isTrot = gaitName === 'trot';
  const isGallop = gaitName === 'gallop';

  const bob =
    cfg.bobBase -
    cfg.bobAmp * Math.cos(TAU * cfg.bobFreq * (t - cfg.bobLow));
  p.rootY = bob;
  p.rootZ = 0;

  // Torso pitch/roll: subtle at walk & trot, strong rocking at gallop.
  const pitchWave = Math.cos(TAU * cfg.bobFreq * (t - cfg.bobLow));
  p.bodyX = cfg.bodyPitch + cfg.bodyPitchAmp * (isGallop ? pitchWave : -pitchWave);
  p.bodyY = cfg.yawAmp * Math.sin(TAU * (t - 0.08));
  p.bodyZ = cfg.rollAmp * Math.sin(TAU * (isWalk ? 1 : 2) * (t - 0.1) + (isWalk ? 0.3 : 0));

  if (isWalk) {
    p.nLowX = -0.03 + 0.022 * Math.sin(TAU * 2 * (t - 0.1));
    p.nLowY = 0.055 + 0.032 * Math.sin(TAU * (t - 0.02));
    p.nLowZ = 0;
    p.nUpX = -0.07 - 0.026 * Math.sin(TAU * 2 * (t - 0.14));
    p.nUpY = 0.04 + 0.025 * Math.sin(TAU * (t - 0.06));
    p.nUpZ = 0;
    p.headX = 0.115 + 0.04 * Math.sin(TAU * 2 * (t - 0.17) + 0.4);
    p.headY = 0.035 + 0.03 * Math.sin(TAU * (t - 0.1));
    p.headZ = 0;
    p.t1X = 0.19 + 0.03 * Math.sin(TAU * 2 * (t - 0.1));
    p.t1Y = 0.2 * Math.sin(TAU * (t - 0.05));
    p.t2X = -0.04;
    p.t2Y = 0.16 * Math.sin(TAU * (t - 0.05) - 0.55);
    p.t3X = -0.03;
    p.t3Y = 0.13 * Math.sin(TAU * (t - 0.05) - 1.05);
    p.t4X = -0.02;
    p.t4Y = 0.1 * Math.sin(TAU * (t - 0.05) - 1.55);
  } else if (isTrot) {
    const w = TAU * 2 * (t - 0.22);
    p.nLowX = -0.02 + 0.02 * Math.sin(w);
    p.nLowY = 0.045 + 0.02 * Math.sin(TAU * (t - 0.05));
    p.nLowZ = 0;
    p.nUpX = -0.075 - 0.022 * Math.sin(w + 0.3);
    p.nUpY = 0.035 + 0.015 * Math.sin(TAU * (t - 0.05) + 0.3);
    p.nUpZ = 0;
    p.headX = 0.125 + 0.028 * Math.sin(w + 0.6);
    p.headY = 0.03 + 0.022 * Math.sin(TAU * (t - 0.05));
    p.headZ = 0;
    p.t1X = 0.33 + 0.06 * Math.sin(TAU * 2 * (t - 0.2));
    p.t1Y = 0.16 * Math.sin(TAU * (t - 0.05));
    p.t2X = 0.02;
    p.t2Y = 0.13 * Math.sin(TAU * (t - 0.05) - 0.55);
    p.t3X = 0.02;
    p.t3Y = 0.11 * Math.sin(TAU * (t - 0.05) - 1.05);
    p.t4X = 0.01;
    p.t4Y = 0.09 * Math.sin(TAU * (t - 0.05) - 1.55);
  } else if (isGallop) {
    const w = TAU * (t - 0.3);
    // Neck stretches forward at speed and absorbs the body's rocking.
    p.nLowX = 0.085 + 0.05 * Math.cos(w - 0.3);
    p.nLowY = 0.02 + 0.025 * Math.sin(TAU * (t - 0.1));
    p.nLowZ = 0;
    p.nUpX = 0.06 + 0.045 * Math.cos(w - 0.55);
    p.nUpY = 0.015;
    p.nUpZ = 0;
    p.headX = 0.035 - 0.055 * Math.cos(w - 0.4);
    p.headY = 0.015 + 0.02 * Math.sin(TAU * (t - 0.12));
    p.headZ = 0;
    p.t1X = 0.78 + 0.1 * Math.cos(w + 0.2);
    p.t1Y = 0.09 * Math.sin(TAU * (t - 0.25));
    p.t1Z = 0;
    p.t2X = 0.16;
    p.t2Y = 0.08 * Math.sin(TAU * (t - 0.25) - 0.55);
    p.t3X = 0.08;
    p.t3Y = 0.07 * Math.sin(TAU * (t - 0.25) - 1.05);
    p.t4X = 0.04;
    p.t4Y = 0.06 * Math.sin(TAU * (t - 0.25) - 1.55);
  }

  for (const key of LEG_KEYS) {
    solveGaitLeg(gaitName, key, cfg.legs[key], t, bob, p.legs[key]);
  }
  return p;
}

// ---------------------------------------------------------------- animator
export class HorseAnimator {
  constructor() {
    this.gait = 'stand';
    this.phase = 0;
    this.time = 0;
    this.blend = 1;
    this.blendDuration = 0.42;
    this.fromPose = emptyPose();
    this.current = emptyPose();
    this.targetPose = emptyPose();
    this.tmpPose = emptyPose();
    this.frozen = false;
    this.greetAge = -1;
    this.idleTime = 0;
    this.nextGreet = 8 + Math.random() * 6;
    this.intensity = 0; // 0..1, used for dust & sound cues
    this.justLanded = 0;
  }

  setGait(name) {
    if (!GAIT_CONFIG[name] || name === this.gait) return false;
    // freeze the currently displayed pose and blend toward the new gait
    copyPose(this.fromPose, this.current);
    this.blend = 0;
    this.gait = name;
    this.blendDuration = name === 'gallop' || this.gait === 'gallop' ? 0.46 : 0.4;
    if (name !== 'stand') {
      this.greetAge = -1;
      // start the new gait in a natural part of its cycle
      this.phase = 0.04;
    } else {
      this.phase = 0;
      this.idleTime = 0;
      this.nextGreet = 8 + Math.random() * 6;
    }
    return true;
  }

  triggerGreet() {
    if (this.gait !== 'stand') return false;
    if (this.greetAge >= 0 && this.greetAge < 0.9) return false;
    this.greetAge = 0;
    this.idleTime = 0;
    this.nextGreet = 9 + Math.random() * 7;
    return true;
  }

  update(dt, time) {
    this.time = time;
    const cfg = GAIT_CONFIG[this.gait];
    this.idleTime += dt;
    if (this.gait === 'stand') {
      if (this.greetAge >= 0) {
        this.greetAge += dt;
        if (this.greetAge > 1.5) this.greetAge = -1;
      } else if (this.idleTime > this.nextGreet) {
        this.triggerGreet();
      }
    } else {
      this.phase = (this.phase + dt / cfg.cycle) % 1;
    }

    // Compute live target pose
    if (this.gait === 'stand') {
      standPose(this.targetPose, time, this.greetAge);
    } else {
      movingPose(this.targetPose, this.gait, this.phase, time);
    }

    // Capture bob used by IK for the blended displayed pose. During blends the
    // two poses' IK solutions are blended, which is visually seamless.
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendDuration);
      const s = smoother(this.blend);
      blendPose(this.current, this.fromPose, this.targetPose, s);
    } else {
      copyPose(this.current, this.targetPose);
    }

    // Intensity for air movement, dust and coat sheen
    const targetIntensity = this.gait === 'stand' ? 0 : this.gait === 'walk' ? 0.12 : this.gait === 'trot' ? 0.48 : 1.0;
    this.intensity += (targetIntensity - this.intensity) * Math.min(1, dt * 4.5);
    return this.current;
  }
}
