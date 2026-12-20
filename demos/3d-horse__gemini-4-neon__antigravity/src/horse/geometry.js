import * as THREE from 'three';

/**
 * Evaluate a centripetal Catmull-Rom spline (alpha = 0.5) at parameter t in [0, 1]
 * between p1 and p2 with neighbors p0 and p3. Centripetal parameterization avoids
 * overshoots and cusps when anatomical control rings have uneven spacing.
 */
function catmullRomCentripetal(p0, p1, p2, p3, t, out) {
  const d01 = Math.max(1e-5, Math.sqrt(p0.distanceTo(p1)));
  const d12 = Math.max(1e-5, Math.sqrt(p1.distanceTo(p2)));
  const d23 = Math.max(1e-5, Math.sqrt(p2.distanceTo(p3)));

  const t0 = 0;
  const t1 = t0 + d01;
  const t2 = t1 + d12;
  const t3 = t2 + d23;

  const u = t1 + t * (t2 - t1);

  const a1x = ((t1 - u) / (t1 - t0)) * p0.x + ((u - t0) / (t1 - t0)) * p1.x;
  const a1y = ((t1 - u) / (t1 - t0)) * p0.y + ((u - t0) / (t1 - t0)) * p1.y;
  const a1z = ((t1 - u) / (t1 - t0)) * p0.z + ((u - t0) / (t1 - t0)) * p1.z;

  const a2x = ((t2 - u) / (t2 - t1)) * p1.x + ((u - t1) / (t2 - t1)) * p2.x;
  const a2y = ((t2 - u) / (t2 - t1)) * p1.y + ((u - t1) / (t2 - t1)) * p2.y;
  const a2z = ((t2 - u) / (t2 - t1)) * p1.z + ((u - t1) / (t2 - t1)) * p2.z;

  const a3x = ((t3 - u) / (t3 - t2)) * p2.x + ((u - t2) / (t3 - t2)) * p3.x;
  const a3y = ((t3 - u) / (t3 - t2)) * p2.y + ((u - t2) / (t3 - t2)) * p3.y;
  const a3z = ((t3 - u) / (t3 - t2)) * p2.z + ((u - t2) / (t3 - t2)) * p3.z;

  const b1x = ((t2 - u) / (t2 - t0)) * a1x + ((u - t0) / (t2 - t0)) * a2x;
  const b1y = ((t2 - u) / (t2 - t0)) * a1y + ((u - t0) / (t2 - t0)) * a2y;
  const b1z = ((t2 - u) / (t2 - t0)) * a1z + ((u - t0) / (t2 - t0)) * a2z;

  const b2x = ((t3 - u) / (t3 - t1)) * a2x + ((u - t1) / (t3 - t1)) * a3x;
  const b2y = ((t3 - u) / (t3 - t1)) * a2y + ((u - t1) / (t3 - t1)) * a3y;
  const b2z = ((t3 - u) / (t3 - t1)) * a2z + ((u - t1) / (t3 - t1)) * a3z;

  out.set(
    ((t2 - u) / (t2 - t1)) * b1x + ((u - t1) / (t2 - t1)) * b2x,
    ((t2 - u) / (t2 - t1)) * b1y + ((u - t1) / (t2 - t1)) * b2y,
    ((t2 - u) / (t2 - t1)) * b1z + ((u - t1) / (t2 - t1)) * b2z,
  );
  return out;
}

function toVec3(v) {
  if (v instanceof THREE.Vector3) return v.clone();
  return new THREE.Vector3(v[0], v[1], v[2]);
}

/**
 * Compute a guaranteed right-handed orthonormal frame (right, up, tangent)
 * where right × up = tangent.
 */
function buildRightHandedFrame(tangent, refRight, refUp, tilt = 0) {
  const T = tangent.clone().normalize();
  const R = new THREE.Vector3();
  const U = new THREE.Vector3();

  if (refRight && Math.abs(T.dot(refRight)) < 0.94) {
    U.crossVectors(T, refRight).normalize();
    R.crossVectors(U, T).normalize();
  } else {
    const up = refUp && Math.abs(T.dot(refUp)) < 0.94 ? refUp : new THREE.Vector3(0, 0, 1);
    R.crossVectors(up, T).normalize();
    U.crossVectors(T, R).normalize();
  }

  if (tilt !== 0) {
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const newU = U.clone().multiplyScalar(c).addScaledVector(T, s).normalize();
    const newT = T.clone().multiplyScalar(c).addScaledVector(U, -s).normalize();
    U.copy(newU);
    T.copy(newT);
  }

  return { right: R, up: U, tangent: T };
}

/**
 * Weld seam normals along column j = 0 and j = radialSegments for every ring
 * so wrapped UV seams have silky smooth lighting with zero longitudinal crease.
 */
function weldRingSeamNormals(geometry, ringCount, radialSegments, ringStartVertex = 0) {
  const normalAttr = geometry.getAttribute('normal');
  const stride = radialSegments + 1;
  for (let i = 0; i < ringCount; i++) {
    const idx0 = ringStartVertex + i * stride;
    const idxLast = idx0 + radialSegments;
    const nx = normalAttr.getX(idx0) + normalAttr.getX(idxLast);
    const ny = normalAttr.getY(idx0) + normalAttr.getY(idxLast);
    const nz = normalAttr.getZ(idx0) + normalAttr.getZ(idxLast);
    const len = Math.hypot(nx, ny, nz) || 1;
    const ux = nx / len;
    const uy = ny / len;
    const uz = nz / len;
    normalAttr.setXYZ(idx0, ux, uy, uz);
    normalAttr.setXYZ(idxLast, ux, uy, uz);
  }
  normalAttr.needsUpdate = true;
}

/**
 * Internal core loft builder returning geometry plus ring metadata so continuous
 * anatomical surfaces can optionally be cleanly sliced by material zone while
 * sharing exact boundary vertices, smooth pre-computed normals, and skin weights.
 */
function buildLoftCore(sections, radialSegments = 24, options = {}) {
  const {
    subdivisions = 2,
    capStart = 'dome',
    capEnd = 'dome',
    capStartRings = 4,
    capEndRings = 4,
    capStartLength = null,
    capEndLength = null,
    refRight = new THREE.Vector3(1, 0, 0),
    refUp = new THREE.Vector3(0, 1, 0),
    uvScaleU = 1,
    uvScaleV = 1,
    uvOffsetV = 0,
  } = options;

  const nCtrl = sections.length;
  if (nCtrl < 2) {
    throw new Error('createLoftedGeometry requires at least 2 sections');
  }

  const centers = sections.map((s) => toVec3(s.center));

  const ctrlFrames = [];
  for (let i = 0; i < nCtrl; i++) {
    const sec = sections[i];
    if (sec.frame) {
      ctrlFrames.push(sec.frame);
      continue;
    }
    const tangent = new THREE.Vector3();
    if (sec.tangent) {
      tangent.copy(toVec3(sec.tangent)).normalize();
    } else if (i === 0) {
      tangent.subVectors(centers[1], centers[0]);
    } else if (i === nCtrl - 1) {
      tangent.subVectors(centers[nCtrl - 1], centers[nCtrl - 2]);
    } else {
      tangent.subVectors(centers[i + 1], centers[i - 1]);
    }
    if (tangent.lengthSq() < 1e-10) {
      tangent.set(0, 0, 1);
    } else {
      tangent.normalize();
    }
    const localRefRight = sec.refRight ? toVec3(sec.refRight) : refRight;
    const localRefUp = sec.up ? toVec3(sec.up) : refUp;
    ctrlFrames.push(buildRightHandedFrame(tangent, localRefRight, localRefUp, sec.tilt || 0));
  }

  // Evaluate 3D perimeter points for each control ring
  const ctrlRings = [];
  for (let i = 0; i < nCtrl; i++) {
    const sec = sections[i];
    const center = centers[i];
    const { right, up, tangent } = ctrlFrames[i];
    const rx = sec.rx;
    const ryTop = sec.ryTop !== undefined ? sec.ryTop : sec.ry;
    const ryBot = sec.ryBot !== undefined ? sec.ryBot : sec.ry;
    const offsetR = sec.offsetR || 0;
    const offsetU = sec.offsetU || 0;
    const ring = new Array(radialSegments);

    for (let j = 0; j < radialSegments; j++) {
      const angle = (j / radialSegments) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const baseRy = sinA >= 0 ? ryTop : ryBot;

      let rCoord = cosA * rx + offsetR;
      let uCoord = sinA * baseRy + offsetU;
      let tCoord = 0;

      if (sec.shapeFn) {
        const mod = sec.shapeFn(angle, sinA, cosA, i / (nCtrl - 1));
        if (typeof mod === 'number') {
          rCoord = cosA * rx * mod + offsetR;
          uCoord = sinA * baseRy * mod + offsetU;
        } else if (mod) {
          const rScale = mod.rScale !== undefined ? mod.rScale : 1;
          const rxScale = mod.rxScale !== undefined ? mod.rxScale : 1;
          const ryScale = mod.ryScale !== undefined ? mod.ryScale : 1;
          rCoord = cosA * rx * rScale * rxScale + offsetR + (mod.dr || 0);
          uCoord = sinA * baseRy * rScale * ryScale + offsetU + (mod.du || 0);
          tCoord = mod.dt || 0;
        }
      }

      ring[j] = new THREE.Vector3()
        .copy(center)
        .addScaledVector(right, rCoord)
        .addScaledVector(up, uCoord)
        .addScaledVector(tangent, tCoord);
    }
    ctrlRings.push(ring);
  }

  // Subdivide meridians smoothly using centripetal Catmull-Rom
  const sub = Math.max(1, Math.round(subdivisions));
  const rings = [];
  const ringCenters = [];
  const ringCtrlParams = []; // continuous control section index [0 .. nCtrl - 1]

  if (sub === 1 || nCtrl === 2) {
    for (let i = 0; i < nCtrl; i++) {
      rings.push(ctrlRings[i]);
      ringCenters.push(centers[i].clone());
      ringCtrlParams.push(i);
    }
  } else {
    const tmp = new THREE.Vector3();
    for (let i = 0; i < nCtrl - 1; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = i;
      const i2 = i + 1;
      const i3 = Math.min(nCtrl - 1, i + 2);

      const getGhostStart = (p1, p2) => p1.clone().multiplyScalar(2).sub(p2);
      const getGhostEnd = (p1, p2) => p2.clone().multiplyScalar(2).sub(p1);

      const stepCount = i === nCtrl - 2 ? sub + 1 : sub;
      for (let s = 0; s < stepCount; s++) {
        const t = s / sub;
        const c0 = i === 0 ? getGhostStart(centers[0], centers[1]) : centers[i0];
        const c3 = i === nCtrl - 2 ? getGhostEnd(centers[nCtrl - 2], centers[nCtrl - 1]) : centers[i3];
        const interpCenter = catmullRomCentripetal(c0, centers[i1], centers[i2], c3, t, new THREE.Vector3());
        ringCenters.push(interpCenter);
        ringCtrlParams.push(i + t);

        const ring = new Array(radialSegments);
        for (let j = 0; j < radialSegments; j++) {
          const p0 = i === 0 ? getGhostStart(ctrlRings[0][j], ctrlRings[1][j]) : ctrlRings[i0][j];
          const p3 = i === nCtrl - 2
            ? getGhostEnd(ctrlRings[nCtrl - 2][j], ctrlRings[nCtrl - 1][j])
            : ctrlRings[i3][j];
          ring[j] = catmullRomCentripetal(p0, ctrlRings[i1][j], ctrlRings[i2][j], p3, t, tmp.clone());
        }
        rings.push(ring);
      }
    }
  }

  const ringStats = (ring) => {
    const centroid = new THREE.Vector3();
    for (let j = 0; j < radialSegments; j++) centroid.add(ring[j]);
    centroid.divideScalar(radialSegments);
    let avgR = 0;
    for (let j = 0; j < radialSegments; j++) avgR += ring[j].distanceTo(centroid);
    avgR /= radialSegments;
    return { centroid, avgR };
  };

  const startTan = new THREE.Vector3().subVectors(ringCenters[1], ringCenters[0]).normalize();
  const endTan = new THREE.Vector3()
    .subVectors(ringCenters[ringCenters.length - 1], ringCenters[ringCenters.length - 2])
    .normalize();

  const allRings = [];
  const allCenters = [];
  const allCtrlParams = [];

  let startPole = null;
  let endPole = null;
  let bodyRingOffset = 0;

  if (capStart === 'dome') {
    const { centroid, avgR } = ringStats(rings[0]);
    const capLen = capStartLength !== null ? capStartLength : avgR * 0.55;
    const capDir = startTan.clone().negate();
    const kRings = Math.max(2, capStartRings);

    startPole = centroid.clone().addScaledVector(capDir, capLen);

    for (let s = kRings - 1; s >= 1; s--) {
      const phi = (s / kRings) * (Math.PI * 0.5);
      const scale = Math.cos(phi);
      const push = Math.sin(phi) * capLen;
      const capRing = new Array(radialSegments);
      for (let j = 0; j < radialSegments; j++) {
        capRing[j] = rings[0][j]
          .clone()
          .sub(centroid)
          .multiplyScalar(scale)
          .add(centroid)
          .addScaledVector(capDir, push);
      }
      allRings.push(capRing);
      allCenters.push(centroid.clone().addScaledVector(capDir, push));
      allCtrlParams.push(0);
    }
    bodyRingOffset = kRings - 1;
  } else if (capStart === 'flat') {
    const { centroid } = ringStats(rings[0]);
    startPole = centroid;
  }

  for (let i = 0; i < rings.length; i++) {
    allRings.push(rings[i]);
    allCenters.push(ringCenters[i]);
    allCtrlParams.push(ringCtrlParams[i]);
  }

  if (capEnd === 'dome') {
    const lastRing = rings[rings.length - 1];
    const { centroid, avgR } = ringStats(lastRing);
    const capLen = capEndLength !== null ? capEndLength : avgR * 0.55;
    const capDir = endTan.clone();
    const kRings = Math.max(2, capEndRings);

    for (let s = 1; s <= kRings - 1; s++) {
      const phi = (s / kRings) * (Math.PI * 0.5);
      const scale = Math.cos(phi);
      const push = Math.sin(phi) * capLen;
      const capRing = new Array(radialSegments);
      for (let j = 0; j < radialSegments; j++) {
        capRing[j] = lastRing[j]
          .clone()
          .sub(centroid)
          .multiplyScalar(scale)
          .add(centroid)
          .addScaledVector(capDir, push);
      }
      allRings.push(capRing);
      allCenters.push(centroid.clone().addScaledVector(capDir, push));
      allCtrlParams.push(nCtrl - 1);
    }
    endPole = centroid.clone().addScaledVector(capDir, capLen);
  } else if (capEnd === 'flat') {
    const { centroid } = ringStats(rings[rings.length - 1]);
    endPole = centroid;
  }

  const totalRings = allRings.length;
  const arcLens = new Float32Array(totalRings);
  arcLens[0] = 0;
  for (let i = 1; i < totalRings; i++) {
    arcLens[i] = arcLens[i - 1] + allCenters[i].distanceTo(allCenters[i - 1]);
  }
  const totalLen = Math.max(1e-5, arcLens[totalRings - 1]);

  const stride = radialSegments + 1;
  const ringVertCount = totalRings * stride;
  const extraPoleCount = (startPole ? 1 : 0) + (endPole ? 1 : 0);
  const vertCount = ringVertCount + extraPoleCount;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let i = 0; i < totalRings; i++) {
    const vCoord = uvOffsetV + (arcLens[i] / totalLen) * uvScaleV;
    const ring = allRings[i];
    for (let j = 0; j <= radialSegments; j++) {
      const p = ring[j % radialSegments];
      const idx = i * stride + j;
      positions[idx * 3] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = p.z;
      uvs[idx * 2] = (j / radialSegments) * uvScaleU;
      uvs[idx * 2 + 1] = vCoord;
    }
  }

  let nextIdx = ringVertCount;
  let startPoleIdx = -1;
  let endPoleIdx = -1;

  if (startPole) {
    startPoleIdx = nextIdx++;
    positions[startPoleIdx * 3] = startPole.x;
    positions[startPoleIdx * 3 + 1] = startPole.y;
    positions[startPoleIdx * 3 + 2] = startPole.z;
    uvs[startPoleIdx * 2] = 0.5 * uvScaleU;
    uvs[startPoleIdx * 2 + 1] = uvOffsetV;
  }

  if (endPole) {
    endPoleIdx = nextIdx++;
    positions[endPoleIdx * 3] = endPole.x;
    positions[endPoleIdx * 3 + 1] = endPole.y;
    positions[endPoleIdx * 3 + 2] = endPole.z;
    uvs[endPoleIdx * 2] = 0.5 * uvScaleU;
    uvs[endPoleIdx * 2 + 1] = uvOffsetV + uvScaleV;
  }

  const indices = [];
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  if (startPoleIdx !== -1) {
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startPoleIdx, j + 1, j);
    }
  }

  if (endPoleIdx !== -1) {
    const lastBase = (totalRings - 1) * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endPoleIdx, lastBase + j, lastBase + j + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  weldRingSeamNormals(geometry, totalRings, radialSegments, 0);

  const normalAttr = geometry.getAttribute('normal');
  if (startPoleIdx !== -1) {
    normalAttr.setXYZ(startPoleIdx, -startTan.x, -startTan.y, -startTan.z);
  }
  if (endPoleIdx !== -1) {
    normalAttr.setXYZ(endPoleIdx, endTan.x, endTan.y, endTan.z);
  }
  normalAttr.needsUpdate = true;

  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return {
    geometry,
    totalRings,
    stride,
    radialSegments,
    bodyRingOffset,
    sub,
    startPoleIdx,
    endPoleIdx,
    allCtrlParams,
    allCenters,
  };
}

/**
 * Build a smooth, organically sculpted lofted BufferGeometry from anatomical cross-section rings.
 */
export function createLoftedGeometry(sections, radialSegments = 24, options = {}) {
  return buildLoftCore(sections, radialSegments, options).geometry;
}

/**
 * Build ONE uninterrupted lofted surface (with smooth normals computed across the entire
 * continuous form + optional vertex skinning weights), then slice it cleanly along exact
 * control-section boundaries into separate BufferGeometries sharing identical boundary
 * vertices, normals, UVs, and skin weights (zero geometric seam, zero raised lip!).
 *
 * @param {Array<Object>} sections Control cross-sections
 * @param {number} radialSegments Radial divisions
 * @param {Array<{ startCtrl: number, endCtrl: number, includeStartCap?: boolean, includeEndCap?: boolean }>} slices
 * @param {Object} options Loft options + optional skinWeightFn(pos, ctrlParam, ringIdx, radialAngle)
 * @returns {Array<THREE.BufferGeometry>}
 */
export function createSlicedLoftedGeometries(sections, radialSegments, slices, options = {}) {
  const core = buildLoftCore(sections, radialSegments, options);
  const {
    geometry,
    totalRings,
    stride,
    bodyRingOffset,
    sub,
    startPoleIdx,
    endPoleIdx,
    allCtrlParams,
  } = core;

  const fullPos = geometry.getAttribute('position');
  const fullNorm = geometry.getAttribute('normal');
  const fullUv = geometry.getAttribute('uv');

  // Compute skin weights on the unified geometry BEFORE slicing so shared boundary rings
  // receive bit-identical bone indices and weights across material zones.
  let fullSkinIndex = null;
  let fullSkinWeight = null;
  if (typeof options.skinWeightFn === 'function') {
    const vCount = fullPos.count;
    const si = new Uint16Array(vCount * 4);
    const sw = new Float32Array(vCount * 4);
    const p = new THREE.Vector3();

    const writeVertexWeights = (vIdx, ctrlParam, angle) => {
      p.fromBufferAttribute(fullPos, vIdx);
      const pairs = options.skinWeightFn(p, ctrlParam, angle) || [[0, 1]];
      writeNormalizedWeights(si, sw, vIdx, pairs);
    };

    for (let i = 0; i < totalRings; i++) {
      const ctrlParam = allCtrlParams[i];
      for (let j = 0; j <= radialSegments; j++) {
        const angle = ((j % radialSegments) / radialSegments) * Math.PI * 2;
        writeVertexWeights(i * stride + j, ctrlParam, angle);
      }
    }
    if (startPoleIdx !== -1) writeVertexWeights(startPoleIdx, 0, 0);
    if (endPoleIdx !== -1) writeVertexWeights(endPoleIdx, sections.length - 1, 0);

    fullSkinIndex = new THREE.Uint16BufferAttribute(si, 4);
    fullSkinWeight = new THREE.Float32BufferAttribute(sw, 4);
  }

  const ctrlToRing = (ctrlVal) => {
    const raw = Math.round(bodyRingOffset + ctrlVal * sub);
    return THREE.MathUtils.clamp(raw, 0, totalRings - 1);
  };

  return slices.map((slice, sliceIdx) => {
    const rStart = slice.includeStartCap ? 0 : ctrlToRing(slice.startCtrl);
    const rEnd = slice.includeEndCap ? totalRings - 1 : ctrlToRing(slice.endCtrl);
    const hasStartPole = Boolean(slice.includeStartCap && startPoleIdx !== -1);
    const hasEndPole = Boolean(slice.includeEndCap && endPoleIdx !== -1);
    const normalizeV = slice.normalizeV || false; // 'asc' (0->1) | 'desc' (1->0) | false

    const ringCount = rEnd - rStart + 1;
    const vertCount = ringCount * stride + (hasStartPole ? 1 : 0) + (hasEndPole ? 1 : 0);

    // Optional arc-length normalized V over this slice alone (e.g. v=1 at seam -> v=0 at tip)
    let sliceArc = null;
    let sliceTotalLen = 1;
    if (normalizeV) {
      sliceArc = new Float32Array(ringCount);
      sliceArc[0] = 0;
      for (let i = 1; i < ringCount; i++) {
        sliceArc[i] = sliceArc[i - 1] + core.allCenters[rStart + i].distanceTo(core.allCenters[rStart + i - 1]);
      }
      sliceTotalLen = Math.max(1e-5, sliceArc[ringCount - 1]);
    }

    const pos = new Float32Array(vertCount * 3);
    const norm = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const si = fullSkinIndex ? new Uint16Array(vertCount * 4) : null;
    const sw = fullSkinWeight ? new Float32Array(vertCount * 4) : null;

    const copyVert = (srcIdx, dstIdx, overrideV = null) => {
      pos[dstIdx * 3] = fullPos.getX(srcIdx);
      pos[dstIdx * 3 + 1] = fullPos.getY(srcIdx);
      pos[dstIdx * 3 + 2] = fullPos.getZ(srcIdx);
      norm[dstIdx * 3] = fullNorm.getX(srcIdx);
      norm[dstIdx * 3 + 1] = fullNorm.getY(srcIdx);
      norm[dstIdx * 3 + 2] = fullNorm.getZ(srcIdx);
      uv[dstIdx * 2] = fullUv.getX(srcIdx);
      uv[dstIdx * 2 + 1] = overrideV !== null ? overrideV : fullUv.getY(srcIdx);
      if (si && sw) {
        si[dstIdx * 4] = fullSkinIndex.getX(srcIdx);
        si[dstIdx * 4 + 1] = fullSkinIndex.getY(srcIdx);
        si[dstIdx * 4 + 2] = fullSkinIndex.getZ(srcIdx);
        si[dstIdx * 4 + 3] = fullSkinIndex.getW(srcIdx);
        sw[dstIdx * 4] = fullSkinWeight.getX(srcIdx);
        sw[dstIdx * 4 + 1] = fullSkinWeight.getY(srcIdx);
        sw[dstIdx * 4 + 2] = fullSkinWeight.getZ(srcIdx);
        sw[dstIdx * 4 + 3] = fullSkinWeight.getW(srcIdx);
      }
    };

    for (let i = 0; i < ringCount; i++) {
      const srcRing = rStart + i;
      let vVal = null;
      if (normalizeV) {
        const frac = sliceArc[i] / sliceTotalLen;
        vVal = normalizeV === 'desc' ? 1 - frac : frac;
      }
      for (let j = 0; j <= radialSegments; j++) {
        copyVert(srcRing * stride + j, i * stride + j, vVal);
      }
    }

    let extraCursor = ringCount * stride;
    let localStartPole = -1;
    let localEndPole = -1;

    if (hasStartPole) {
      localStartPole = extraCursor++;
      const poleV = normalizeV ? (normalizeV === 'desc' ? 1 : 0) : null;
      copyVert(startPoleIdx, localStartPole, poleV);
    }
    if (hasEndPole) {
      localEndPole = extraCursor++;
      const poleV = normalizeV ? (normalizeV === 'desc' ? 0 : 1) : null;
      copyVert(endPoleIdx, localEndPole, poleV);
    }

    const indices = [];
    for (let i = 0; i < ringCount - 1; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j + 1;
        const d = (i + 1) * stride + j;
        indices.push(a, b, c);
        indices.push(a, c, d);
      }
    }

    if (localStartPole !== -1) {
      for (let j = 0; j < radialSegments; j++) {
        indices.push(localStartPole, j + 1, j);
      }
    }
    if (localEndPole !== -1) {
      const lastBase = (ringCount - 1) * stride;
      for (let j = 0; j < radialSegments; j++) {
        indices.push(localEndPole, lastBase + j, lastBase + j + 1);
      }
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (si && sw) {
      out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    }
    out.setIndex(indices);
    out.computeBoundingSphere();
    out.computeBoundingBox();
    out.userData.sliceIndex = sliceIdx;
    return out;
  });
}

function writeNormalizedWeights(siArr, swArr, vIdx, pairs) {
  // Keep top 4 positive weights and normalize cleanly to 1.0
  const filtered = [];
  for (let k = 0; k < pairs.length; k++) {
    const w = pairs[k][1];
    if (w > 1e-5) filtered.push(pairs[k]);
  }
  if (filtered.length === 0) filtered.push([0, 1]);
  filtered.sort((a, b) => b[1] - a[1]);
  const top = filtered.slice(0, 4);
  let sum = 0;
  for (let k = 0; k < top.length; k++) sum += top[k][1];
  const inv = sum > 1e-6 ? 1 / sum : 1;

  for (let k = 0; k < 4; k++) {
    siArr[vIdx * 4 + k] = k < top.length ? top[k][0] : 0;
    swArr[vIdx * 4 + k] = k < top.length ? top[k][1] * inv : 0;
  }
}

/**
 * Attach normalized skinIndex & skinWeight BufferAttributes to any BufferGeometry
 * using a per-vertex weight callback (pos => [[boneIndex, weight], ...]).
 */
export function assignSkinWeights(geometry, weightFn) {
  const pos = geometry.getAttribute('position');
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  const p = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i);
    const pairs = weightFn(p, i) || [[0, 1]];
    writeNormalizedWeights(si, sw, i, pairs);
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return geometry;
}

/**
 * Create a curved, tapered, softly cambered multi-segment 3D hair ribbon/lock
 * for realistic layered mane, forelock, and tail hair locks.
 */
export function createHairRibbonGeometry(points, options = {}) {
  const {
    lengthSegments = 14,
    widthSegments = 4,
    baseWidth = 0.045,
    tipWidth = 0.008,
    camber = 0.012,
    twist = 0,
    normalHint = new THREE.Vector3(1, 0.25, 0),
    waveAmp = 0.006,
    waveFreq = 2.2,
    wavePhase = 0,
    widthProfile = null,
  } = options;

  const ctrlPts = points.map((p) => toVec3(p));
  const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.5);
  const hint = normalHint.clone().normalize();

  const cols = widthSegments + 1;
  const rows = lengthSegments + 1;
  const vertCount = rows * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  const prevBinormal = new THREE.Vector3();

  for (let i = 0; i < rows; i++) {
    const t = i / lengthSegments;
    const pos = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();

    const side = new THREE.Vector3().crossVectors(tan, hint);
    if (side.lengthSq() < 1e-6) {
      side.crossVectors(tan, new THREE.Vector3(0, 0, 1));
    }
    side.normalize();
    if (i > 0 && side.dot(prevBinormal) < 0) {
      side.negate();
    }
    prevBinormal.copy(side);

    const outNorm = new THREE.Vector3().crossVectors(side, tan).normalize();

    if (twist !== 0) {
      const angle = twist * t;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const rotSide = side.clone().multiplyScalar(c).addScaledVector(outNorm, s);
      const rotNorm = outNorm.clone().multiplyScalar(c).addScaledVector(side, -s);
      side.copy(rotSide);
      outNorm.copy(rotNorm);
    }

    const waveFade = Math.sin(t * Math.PI * 0.85) * t;
    const waveDisp = Math.sin(t * Math.PI * 2 * waveFreq + wavePhase) * waveAmp * waveFade;
    const waveOut = Math.cos(t * Math.PI * 2 * waveFreq * 0.65 + wavePhase) * waveAmp * 0.5 * waveFade;
    pos.addScaledVector(side, waveDisp).addScaledVector(outNorm, waveOut);

    let w;
    if (widthProfile) {
      w = widthProfile(t, baseWidth, tipWidth);
    } else {
      const swell = 0.78 + 0.36 * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.72);
      const tipFade = Math.pow(1 - t, 0.72);
      w = Math.max(tipWidth, baseWidth * swell * tipFade);
    }

    const localCamber = camber * (0.35 + 0.65 * (1 - t * 0.75));

    for (let j = 0; j < cols; j++) {
      const u = j / widthSegments;
      const sNorm = u * 2 - 1;
      const arch = localCamber * (1 - sNorm * sNorm);
      const vx = pos.x + side.x * (sNorm * w * 0.5) + outNorm.x * arch;
      const vy = pos.y + side.y * (sNorm * w * 0.5) + outNorm.y * arch;
      const vz = pos.z + side.z * (sNorm * w * 0.5) + outNorm.z * arch;

      const idx = i * cols + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      // v = 1 at root (canvas y = 0), v = 0 at feathered tip (canvas y = size)
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - t;
    }
  }

  const indices = [];
  for (let i = 0; i < lengthSegments; i++) {
    for (let j = 0; j < widthSegments; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j + 1;
      const d = (i + 1) * cols + j;
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Create an anatomically faithful sculpted equine hoof geometry whose ground-contact
 * sole rim sits strictly flat at y = 0.000m, with sloped front toe wall, lower rounded
 * heel bulbs, coronary band cushion, recessed concave sole, and V-shaped frog.
 */
export function createEquineHoofGeometry(options = {}) {
  const {
    width = 0.060,
    toeLength = 0.068,
    heelLength = 0.054,
    toeHeight = 0.084,
    heelHeight = 0.044,
    coronaryShiftZ = -0.028,
    coronaryScale = 0.78,
    radialSegments = 28,
    wallRings = 7,
    isHind = false,
  } = options;

  const footprint = (theta) => {
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const toePoint = isHind ? 1.07 : 1.0;
    const sideFullness = isHind ? 0.94 : 1.02;

    const rx = width * sideFullness;
    const rz = sinT >= 0 ? toeLength * toePoint : heelLength;

    const heelFactor = Math.max(0, -sinT);
    const heelCleft = Math.pow(heelFactor, 6) * 0.13;
    const heelBulbs = Math.pow(heelFactor, 2) * (1 - Math.pow(heelFactor, 4)) * 0.06;
    const quarterBroad = Math.pow(Math.abs(cosT), 2) * 0.04;

    const x = cosT * rx * (1 + quarterBroad);
    const z = sinT * rz * (1 - heelCleft + heelBulbs);
    return { x, z, sinT, cosT };
  };

  const profileRings = [];
  const ringV = [];

  const soleFractions = [0.22, 0.52, 0.80, 0.94];
  for (let s = 0; s < soleFractions.length; s++) {
    const f = soleFractions[s];
    const ring = new Array(radialSegments);
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const fp = footprint(theta);
      const x = fp.x * f;
      const z = fp.z * f;

      const dish = Math.sin(f * Math.PI) * 0.011;
      const frogWidth = Math.max(0.006, 0.024 * Math.max(0, 0.35 - z / heelLength));
      const inFrogZ = z < toeLength * 0.28 ? 1 : 0;
      const frogMask = inFrogZ * Math.exp(-Math.pow(x / frogWidth, 2) * 1.4);
      const y = Math.max(0.001, dish - frogMask * 0.0075);

      ring[j] = new THREE.Vector3(x, y, z);
    }
    profileRings.push(ring);
    ringV.push(0.01 + s * 0.015);
  }

  for (let r = 0; r <= wallRings; r++) {
    const t = r / wallRings;
    const ring = new Array(radialSegments);
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const fp = footprint(theta);

      const toeBias = (fp.sinT + 1) * 0.5;
      const smoothBias = toeBias * toeBias * (3 - 2 * toeBias);
      const maxH = heelHeight + (toeHeight - heelHeight) * smoothBias;

      const y = t * maxH;
      const coronaryBulge = Math.exp(-Math.pow((t - 0.88) / 0.12, 2)) * 0.024;
      const topTuck = t > 0.92 ? ((t - 0.92) / 0.08) * 0.06 : 0;
      const radScale = 1.0 - (1.0 - coronaryScale) * Math.pow(t, 0.92) + coronaryBulge - topTuck;

      const zShift = coronaryShiftZ * t;
      const x = fp.x * radScale;
      const z = fp.z * radScale + zShift;

      ring[j] = new THREE.Vector3(x, y, z);
    }
    profileRings.push(ring);
    ringV.push(0.08 + t * 0.86);
  }

  const topRing = profileRings[profileRings.length - 1];
  const topCentroid = new THREE.Vector3();
  for (let j = 0; j < radialSegments; j++) topCentroid.add(topRing[j]);
  topCentroid.divideScalar(radialSegments);

  const tuckRing = new Array(radialSegments);
  for (let j = 0; j < radialSegments; j++) {
    tuckRing[j] = topRing[j].clone().lerp(topCentroid, 0.45);
    tuckRing[j].y += 0.008;
  }
  profileRings.push(tuckRing);
  ringV.push(0.96);

  const solePole = new THREE.Vector3(0, 0.0055, -0.005);
  const topPole = topCentroid.clone().add(new THREE.Vector3(0, 0.012, 0));

  const totalRings = profileRings.length;
  const stride = radialSegments + 1;
  const ringVertCount = totalRings * stride;
  const vertCount = ringVertCount + 2;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let i = 0; i < totalRings; i++) {
    const ring = profileRings[i];
    for (let j = 0; j <= radialSegments; j++) {
      const p = ring[j % radialSegments];
      const idx = i * stride + j;
      positions[idx * 3] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = p.z;
      uvs[idx * 2] = j / radialSegments;
      uvs[idx * 2 + 1] = ringV[i];
    }
  }

  const solePoleIdx = ringVertCount;
  positions[solePoleIdx * 3] = solePole.x;
  positions[solePoleIdx * 3 + 1] = solePole.y;
  positions[solePoleIdx * 3 + 2] = solePole.z;
  uvs[solePoleIdx * 2] = 0.5;
  uvs[solePoleIdx * 2 + 1] = 0;

  const topPoleIdx = ringVertCount + 1;
  positions[topPoleIdx * 3] = topPole.x;
  positions[topPoleIdx * 3 + 1] = topPole.y;
  positions[topPoleIdx * 3 + 2] = topPole.z;
  uvs[topPoleIdx * 2] = 0.5;
  uvs[topPoleIdx * 2 + 1] = 1;

  const indices = [];
  for (let j = 0; j < radialSegments; j++) {
    indices.push(solePoleIdx, j, j + 1);
  }
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }
  const lastBase = (totalRings - 1) * stride;
  for (let j = 0; j < radialSegments; j++) {
    indices.push(topPoleIdx, lastBase + j + 1, lastBase + j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  weldRingSeamNormals(geometry, totalRings, radialSegments, 0);

  const normalAttr = geometry.getAttribute('normal');
  normalAttr.setXYZ(solePoleIdx, 0, -1, 0);
  normalAttr.setXYZ(topPoleIdx, 0, 1, 0);
  normalAttr.needsUpdate = true;

  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Sculpt a realistic curved, tulip-shaped hollow equine ear with separate outer
 * coat shell and recessed dark inner pinna lining.
 */
export function createEquineEarGeometry(side = 1, options = {}) {
  const {
    length = 0.152,
    baseRadiusX = 0.028,
    baseRadiusZ = 0.026,
    radialSegments = 20,
  } = options;

  const earSection = (t, rx, rz, hollowDepth) => {
    const cx = side * (0.015 * Math.sin(t * Math.PI * 0.85) - 0.012 * Math.pow(t, 2.2));
    const cy = t * length;
    const cz = 0.011 * Math.sin(t * Math.PI * 0.9) + 0.006 * t;
    return {
      center: [cx, cy, cz],
      rx,
      ry: rz,
      refRight: [1, 0, 0],
      shapeFn: (angle, sinA) => {
        const frontMask = Math.max(0, -sinA);
        const rimForward = (1 - sinA * sinA) * 0.28 * hollowDepth;
        const hollow = Math.pow(frontMask, 1.45) * 1.48 * hollowDepth;
        const backRound = Math.max(0, sinA) * 0.16;
        return {
          rScale: 1 + backRound,
          du: (hollow - rimForward) * rz,
          dr: side * frontMask * 0.002 * (1 - t),
        };
      },
    };
  };

  const outerSections = [
    earSection(0.00, baseRadiusX * 0.96, baseRadiusZ * 0.96, 0.12),
    earSection(0.14, baseRadiusX * 1.14, baseRadiusZ * 1.06, 0.55),
    earSection(0.36, baseRadiusX * 1.22, baseRadiusZ * 1.00, 0.96),
    earSection(0.62, baseRadiusX * 0.98, baseRadiusZ * 0.85, 0.94),
    earSection(0.84, baseRadiusX * 0.56, baseRadiusZ * 0.54, 0.55),
    earSection(0.96, baseRadiusX * 0.22, baseRadiusZ * 0.22, 0.16),
  ];

  // Slice seamlessly at mid-ear (ctrl = 2.5) into coat base + feathered dark-point ear tip
  // with normalizeV: 'desc' (v = 1 at base seam meeting coat, v = 0 at pointed ear tip)
  const [outerBase, outerTip] = createSlicedLoftedGeometries(
    outerSections,
    radialSegments,
    [
      { startCtrl: 0, endCtrl: 2.5, includeStartCap: true, includeEndCap: false },
      { startCtrl: 2.5, endCtrl: 5, includeStartCap: false, includeEndCap: true, normalizeV: 'desc' },
    ],
    {
      subdivisions: 2,
      capStart: 'dome',
      capEnd: 'dome',
      capStartRings: 3,
      capEndRings: 3,
      capEndLength: 0.010,
    }
  );

  const innerSections = [
    [0.16, baseRadiusX * 0.66, baseRadiusZ * 0.24],
    [0.38, baseRadiusX * 0.72, baseRadiusZ * 0.22],
    [0.64, baseRadiusX * 0.54, baseRadiusZ * 0.18],
    [0.83, baseRadiusX * 0.28, baseRadiusZ * 0.12],
  ].map(([t, rx, rz]) => {
    const cx = side * (0.015 * Math.sin(t * Math.PI * 0.85) - 0.012 * Math.pow(t, 2.2));
    const cy = t * length;
    const cz = 0.011 * Math.sin(t * Math.PI * 0.9) + 0.006 * t - 0.0065 * (1 - t * 0.35);
    return {
      center: [cx, cy, cz],
      rx,
      ry: rz,
      refRight: [1, 0, 0],
    };
  });

  const inner = createLoftedGeometry(innerSections, 14, {
    subdivisions: 2,
    capStart: 'dome',
    capEnd: 'dome',
    capStartRings: 2,
    capEndRings: 2,
    capEndLength: 0.005,
  });

  return { outer: outerBase, outerBase, outerTip, inner };
}

/**
 * Create an eyeball sphere with distortion-free planar front-hemisphere UVs
 * centered on +Z so the dark amber iris and horizontal equine pupil fill the
 * visible almond eye opening richly without exposing stark pale sclera.
 */
export function createEquineEyeballGeometry(radius = 0.0285, widthSegs = 26, heightSegs = 20) {
  const geom = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / radius;
    const y = pos.getY(i) / radius;
    const z = pos.getZ(i) / radius;
    if (z >= -0.05) {
      // Scale = 0.42 fills the entire exposed front eye surface with deep dark amber iris & horizontal pupil
      const scale = 0.42;
      const u = THREE.MathUtils.clamp(0.5 + x * scale, 0.04, 0.96);
      const v = THREE.MathUtils.clamp(0.5 + y * scale, 0.04, 0.96);
      uv.setXY(i, u, v);
    } else {
      const r2 = Math.hypot(x, y) || 1;
      uv.setXY(
        i,
        THREE.MathUtils.clamp(0.5 + (x / r2) * 0.41, 0.04, 0.96),
        THREE.MathUtils.clamp(0.5 + (y / r2) * 0.41, 0.04, 0.96)
      );
    }
  }
  uv.needsUpdate = true;
  return geom;
}

/**
 * Merge an array of indexed BufferGeometries (position, normal, uv, optional skinIndex/skinWeight)
 * into a single BufferGeometry.
 */
export function mergeBufferGeometries(geometries) {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasSkin = geometries.length > 0 && Boolean(geometries[0].getAttribute('skinIndex'));

  for (const g of geometries) {
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    const idx = g.getIndex();
    totalIndices += idx ? idx.count : pos.count;
    if (!g.getAttribute('skinIndex')) hasSkin = false;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = hasSkin ? new Uint16Array(totalVerts * 4) : null;
  const skinWeights = hasSkin ? new Float32Array(totalVerts * 4) : null;
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geometries) {
    const pos = g.getAttribute('position');
    let norm = g.getAttribute('normal');
    if (!norm) {
      g.computeVertexNormals();
      norm = g.getAttribute('normal');
    }
    const uv = g.getAttribute('uv');
    const idx = g.getIndex();

    positions.set(pos.array, vOffset * 3);
    normals.set(norm.array, vOffset * 3);
    if (uv) uvs.set(uv.array, vOffset * 2);

    if (hasSkin) {
      skinIndices.set(g.getAttribute('skinIndex').array, vOffset * 4);
      skinWeights.set(g.getAttribute('skinWeight').array, vOffset * 4);
    }

    if (idx) {
      for (let k = 0; k < idx.count; k++) {
        indices[iOffset + k] = idx.getX(k) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let k = 0; k < pos.count; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (hasSkin) {
    merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Compute signed volume of a closed triangle mesh.
 * Positive signed volume guarantees outward-facing triangle winding.
 */
export function computeSignedVolume(geometry) {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  let vol6 = 0;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    cross.crossVectors(b, c);
    vol6 += a.dot(cross);
  }
  return vol6 / 6;
}
