// Shared skeletal landmarks and dimensions (metres).
// Coordinate convention: +Z forward, +Y up, +X is the horse's left side.

export const LEG = {
  front: {
    x: 0.2,
    pivot: { y: 1.2, z: 0.59 },
    middle: { y: 0.615, z: 0.678 }, // knee
    fetlock: { y: 0.215, z: 0.668 },
    coronet: { y: 0.105, z: 0.755 },
    bend: 1,
    hoof: { x: 0.2, z: 0.785, top: 0.118, rx: 0.066, forward: 0.078, back: 0.068 },
  },
  hind: {
    x: 0.208,
    pivot: { y: 1.27, z: -0.72 },
    middle: { y: 0.6, z: -0.97 }, // hock
    fetlock: { y: 0.2, z: -0.935 },
    coronet: { y: 0.095, z: -0.86 },
    bend: -1,
    hoof: { x: 0.208, z: -0.842, top: 0.108, rx: 0.064, forward: 0.084, back: 0.072 },
  },
};

export const SPINE = {
  bodyPivot: { x: 0, y: 1.2, z: 0 },
  neckBase: { x: 0, y: 1.44, z: 0.6 },
  neckUpper: { x: 0, y: 1.8, z: 0.97 },
  head: { x: 0, y: 1.95, z: 1.27 },
  tail1: { x: 0, y: 1.48, z: -0.98 },
  tail2: { x: 0, y: 1.42, z: -1.15 },
  tail3: { x: 0, y: 1.24, z: -1.21 },
  tail4: { x: 0, y: 0.96, z: -1.21 },
};

export const HEAD = {
  eye: { x: 0.1, y: 1.899, z: 1.642, r: 0.031 },
  eyeLid: { x: 0.102, y: 1.899, z: 1.642 },
  nostril: { x: 0.053, y: 1.692, z: 1.99 },
  mouth: { x: 0.05, y: 1.6, z: 1.985 },
  earBase: { x: 0.07, y: 2.055, z: 1.335 },
  poll: { x: 0, y: 2.06, z: 1.32 },
  muzzle: { x: 0, y: 1.66, z: 2.005 },
  cheek: { x: 0.072, y: 1.76, z: 1.54 },
  jaw: { x: 0, y: 1.6, z: 1.87 },
};

export const BODY = {
  withers: 1.69,
  croup: 1.63,
  belly: 0.86,
  length: 1.9,
  frontZ: 0.79,
  hindZ: -0.842,
};
