import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { HORSE_BOUNDS, horseSDF } from './horseSdf.js';

/**
 * Samples the procedural anatomy into a uniform grid and polygonises it with
 * marching cubes. The result is a single watertight surface in bind pose.
 */
export function generateHorseGeometry(resolution = 128, onProgress = () => {}) {
  const size = resolution;
  const size2 = size * size;
  const [cx, cy, cz] = HORSE_BOUNDS.center;
  const half = HORSE_BOUNDS.half;

  const mc = new MarchingCubes(size, new THREE.MeshBasicMaterial(), false, false, 260000);
  mc.isolation = 0.0;
  const field = mc.field;
  const invVoxel = size / (half * 2);

  // MarchingCubes' outer shell is left untouched as a safety margin.
  for (let z = 1; z < size - 1; z++) {
    const wz = cz + ((z - size / 2) / (size / 2)) * half;
    const zOff = size2 * z;
    for (let y = 1; y < size - 1; y++) {
      const wy = cy + ((y - size / 2) / (size / 2)) * half;
      const yOff = zOff + size * y;
      for (let x = 1; x < size - 1; x++) {
        const wx = cx + ((x - size / 2) / (size / 2)) * half;
        const d = horseSDF(wx, wy, wz);
        // Positive inside, measured in voxel units for stable interpolation.
        let v = -d * invVoxel;
        if (v > 3) v = 3;
        else if (v < -3) v = -3;
        field[yOff + x] = v;
      }
    }
    if ((z & 15) === 0) onProgress(z / size);
  }

  mc.update();

  const count = mc.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const posSrc = mc.positionArray;
  const normSrc = mc.normalArray;
  for (let i = 0; i < count * 3; i += 3) {
    positions[i] = cx + posSrc[i] * half;
    positions[i + 1] = cy + posSrc[i + 1] * half;
    positions[i + 2] = cz + posSrc[i + 2] * half;
    normals[i] = normSrc[i];
    normals[i + 1] = normSrc[i + 1];
    normals[i + 2] = normSrc[i + 2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mc.geometry.dispose();
  mc.material.dispose();
  return geometry;
}
