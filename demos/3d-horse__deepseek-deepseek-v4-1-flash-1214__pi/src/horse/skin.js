// Skeleton layout and smooth analytic skin weights for the procedural horse.
import * as THREE from 'three';
import { LEG, SPINE } from './anatomy.js';

export const BONE = {
  root: 0,
  body: 1,
  neckLower: 2,
  neckUpper: 3,
  head: 4,
  tail1: 5,
  tail2: 6,
  tail3: 7,
  tail4: 8,
  FL_upper: 9,
  FL_cannon: 10,
  FL_pastern: 11,
  FR_upper: 12,
  FR_cannon: 13,
  FR_pastern: 14,
  HL_upper: 15,
  HL_cannon: 16,
  HL_pastern: 17,
  HR_upper: 18,
  HR_cannon: 19,
  HR_pastern: 20,
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Creates the bone hierarchy in bind pose. Bones use identity rotations so
 * animation channels can rotate directly about the lateral (X) axis.
 */
export function buildBones() {
  const bones = [];
  const restWorld = {};
  const set = (idx, name, p, parentIdx) => {
    const b = new THREE.Bone();
    b.name = name;
    const world = new THREE.Vector3(p.x, p.y, p.z);
    if (parentIdx !== undefined) {
      const parent = bones[parentIdx];
      b.position.copy(world).sub(restWorld[parentIdx]);
      parent.add(b);
    } else {
      b.position.copy(world);
    }
    restWorld[idx] = world;
    bones[idx] = b;
  };

  set(BONE.root, 'root', { x: 0, y: 0, z: 0 });
  set(BONE.body, 'body', SPINE.bodyPivot, BONE.root);
  set(BONE.neckLower, 'neckLower', SPINE.neckBase, BONE.body);
  set(BONE.neckUpper, 'neckUpper', SPINE.neckUpper, BONE.neckLower);
  set(BONE.head, 'head', SPINE.head, BONE.neckUpper);

  set(BONE.tail1, 'tail1', SPINE.tail1, BONE.body);
  set(BONE.tail2, 'tail2', SPINE.tail2, BONE.tail1);
  set(BONE.tail3, 'tail3', SPINE.tail3, BONE.tail2);
  set(BONE.tail4, 'tail4', SPINE.tail4, BONE.tail3);

  const addLeg = (upperIdx, cannonIdx, pasternIdx, prefix, x, L) => {
    set(upperIdx, `${prefix}_upper`, { x, y: L.pivot.y, z: L.pivot.z }, BONE.root);
    set(cannonIdx, `${prefix}_cannon`, { x, y: L.middle.y, z: L.middle.z }, upperIdx);
    set(pasternIdx, `${prefix}_pastern`, { x, y: L.fetlock.y, z: L.fetlock.z }, cannonIdx);
  };
  addLeg(BONE.FL_upper, BONE.FL_cannon, BONE.FL_pastern, 'FL', LEG.front.x, LEG.front);
  addLeg(BONE.FR_upper, BONE.FR_cannon, BONE.FR_pastern, 'FR', -LEG.front.x, LEG.front);
  addLeg(BONE.HL_upper, BONE.HL_cannon, BONE.HL_pastern, 'HL', LEG.hind.x, LEG.hind);
  addLeg(BONE.HR_upper, BONE.HR_cannon, BONE.HR_pastern, 'HR', -LEG.hind.x, LEG.hind);

  return bones;
}

/**
 * Computes up to four bone influences for a skin vertex in bind pose.
 * Writes into index/weight arrays at vertex index i.
 */
export function computeSkinWeights(x, y, z, indices, weights, i) {
  const ax = x < 0 ? -x : x;
  const sideBlend = smooth(-0.1, 0.1, x);
  const tmp = [];

  // ------------------------------------------------------------- leg chains
  // Front legs
  {
    const F = LEG.front;
    const pivotZ = F.pivot.z + 0.02;
    const frac = clamp01((F.pivot.y - y) / (F.pivot.y - F.middle.y));
    const zAxis = pivotZ + (F.middle.z - pivotZ) * frac;
    const radial = Math.hypot(ax - 0.205, z - zAxis);
    const radiusBlend = smooth(0.82, 0.88, y);
    const radialMask = 1 - radiusBlend * smooth(0.105, 0.245, radial);
    const upperBase = smooth(1.46, 1.08, y) * smooth(0.16, 0.36, z) * (1 - smooth(0.84, 0.99, z)) * radialMask;
    if (upperBase > 0.001) {
      const tCannon = smooth(F.middle.y + 0.08, F.middle.y - 0.06, y);
      const tPastern = smooth(F.fetlock.y + 0.06, F.fetlock.y - 0.035, y);
      const wPastern = tPastern;
      const wCannon = (1 - tPastern) * tCannon;
      const wUpper = (1 - tPastern) * (1 - tCannon) * upperBase;
      if (sideBlend > 0.001) {
        tmp.push([BONE.FL_upper, wUpper * sideBlend], [BONE.FL_cannon, wCannon * sideBlend], [BONE.FL_pastern, wPastern * sideBlend]);
      }
      if (sideBlend < 0.999) {
        const s = 1 - sideBlend;
        tmp.push([BONE.FR_upper, wUpper * s], [BONE.FR_cannon, wCannon * s], [BONE.FR_pastern, wPastern * s]);
      }
    }
  }
  // Hind legs
  {
    const H = LEG.hind;
    const frac = clamp01((H.pivot.y - y) / (H.pivot.y - H.middle.y));
    const zAxis = H.pivot.z + (H.middle.z - H.pivot.z) * frac;
    const radial = Math.hypot(ax - 0.215, z - zAxis);
    const radiusBlend = smooth(0.82, 0.9, y);
    const radialMask = 1 - radiusBlend * smooth(0.2, 0.34, radial);
    const upperBase =
      smooth(1.47, 1.08, y) * smooth(-0.24, -0.44, z) * radialMask * (1 - smooth(-1.13, -1.24, z));
    if (upperBase > 0.001) {
      const tCannon = smooth(H.middle.y + 0.085, H.middle.y - 0.06, y);
      const tPastern = smooth(H.fetlock.y + 0.06, H.fetlock.y - 0.035, y);
      const wPastern = tPastern;
      const wCannon = (1 - tPastern) * tCannon;
      const wUpper = (1 - tPastern) * (1 - tCannon) * upperBase;
      if (sideBlend > 0.001) {
        tmp.push([BONE.HL_upper, wUpper * sideBlend], [BONE.HL_cannon, wCannon * sideBlend], [BONE.HL_pastern, wPastern * sideBlend]);
      }
      if (sideBlend < 0.999) {
        const s = 1 - sideBlend;
        tmp.push([BONE.HR_upper, wUpper * s], [BONE.HR_cannon, wCannon * s], [BONE.HR_pastern, wPastern * s]);
      }
    }
  }

  // --------------------------------------------------------- neck & head
  if (z > 0.5) {
    const tHead = smooth(1.36, 1.5, z);
    const boundary = y - (1.12 + (z - 0.74) * 1.22);
    const neckGate = smooth(0.46, 0.84, z) * smooth(-0.05, 0.11, boundary);
    const neckPart = (1 - tHead) * neckGate;
    const tMid = smooth(0.78, 1.07, z);
    if (neckPart > 0.001) {
      tmp.push([BONE.neckLower, neckPart * (1 - tMid)], [BONE.neckUpper, neckPart * tMid]);
    }
    if (tHead > 0.001) tmp.push([BONE.head, tHead]);
  }

  // Combine duplicates and keep the four strongest influences.
  tmp.sort((a, b) => b[1] - a[1]);
  let sum = 0;
  let n = 0;
  const picked = [];
  for (let k = 0; k < tmp.length && n < 4; k++) {
    const w = tmp[k][1];
    if (w < 0.001) continue;
    picked.push(tmp[k]);
    sum += w;
    n++;
  }
  let bodyWeight = 1 - Math.min(sum, 1);
  if (bodyWeight > 0.001) {
    if (n < 4) {
      picked.push([BONE.body, bodyWeight]);
      n++;
    } else {
      picked[3] = [BONE.body, picked[3][1] + bodyWeight];
    }
    sum = 1;
  }
  if (sum < 1e-6) {
    indices[i * 4] = BONE.body;
    weights[i * 4] = 1;
    return;
  }
  // If weights exceed one (overlapping blends), normalize everything.
  const inv = 1 / sum;
  for (let k = 0; k < 4; k++) {
    if (k < picked.length) {
      indices[i * 4 + k] = picked[k][0];
      weights[i * 4 + k] = picked[k][1] * inv;
    } else {
      indices[i * 4 + k] = BONE.body;
      weights[i * 4 + k] = 0;
    }
  }
}

// Root weights for a mane strand, from its position along the crest.
export function maneRootWeights(z) {
  const tHead = smooth(1.36, 1.5, z);
  const tMid = smooth(0.78, 1.07, z);
  const neck = 1 - tHead;
  return [
    [BONE.head, tHead],
    [BONE.neckUpper, neck * tMid],
    [BONE.neckLower, neck * (1 - tMid)],
  ];
}

// Weights along the tail hair (t: 0 root → 1 tip).
export function tailWeights(t) {
  const w1 = 1 - smooth(0.12, 0.28, t);
  const w2 = smooth(0.12, 0.28, t) * (1 - smooth(0.34, 0.5, t));
  const w3 = smooth(0.34, 0.5, t) * (1 - smooth(0.58, 0.78, t));
  const w4 = smooth(0.58, 0.78, t);
  return [
    [BONE.tail1, w1],
    [BONE.tail2, w2],
    [BONE.tail3, w3],
    [BONE.tail4, w4],
  ];
}
