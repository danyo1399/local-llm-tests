import * as THREE from 'three';
import {
  createLoftedGeometry,
  createSlicedLoftedGeometries,
  assignSkinWeights,
  createHairRibbonGeometry,
  createEquineHoofGeometry,
  createEquineEarGeometry,
  createEquineEyeballGeometry,
  mergeBufferGeometries,
} from './geometry.js';

/**
 * Create a Three.js Bone configured for the articulated horse skeleton,
 * preserving restPos and restRot in userData for the animation engine.
 */
function createBone(name, parent, pos = [0, 0, 0], rot = [0, 0, 0], rotOrder = 'XYZ') {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.rotation.order = rotOrder;
  bone.position.set(pos[0], pos[1], pos[2]);
  bone.rotation.set(rot[0], rot[1], rot[2]);
  bone.userData.restPos = bone.position.clone();
  bone.userData.restRot = bone.rotation.clone();
  if (parent) parent.add(bone);
  return bone;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Smoothly blend a chain of bone indices across a monotonic parameter u.
 * Each stop is { boneIdx, start, end } or transitions sequentially at knots.
 */
function chainWeights(u, boneIndices, transitionCenters, halfWidths) {
  const n = boneIndices.length;
  const weights = new Array(n).fill(0);
  weights[0] = 1;

  for (let k = 0; k < n - 1; k++) {
    const c = transitionCenters[k];
    const hw = halfWidths[k];
    const blend = smoothstep(c - hw, c + hw, u);
    // Transfer 'blend' fraction of weight from earlier segments to bone k+1
    let moved = 0;
    for (let j = 0; j <= k; j++) {
      const delta = weights[j] * blend;
      weights[j] -= delta;
      moved += delta;
    }
    weights[k + 1] += moved;
  }

  const pairs = [];
  for (let i = 0; i < n; i++) {
    if (weights[i] > 1e-4) pairs.push([boneIndices[i], weights[i]]);
  }
  return pairs;
}

// ============================================================================
// 1. Continuous Unified Skinned Spine (Buttock -> Croup -> Barrel -> Withers ->
//    Pectoral Breast -> Arched Muscular Neck -> Throatlatch -> Poll)
// ============================================================================

function buildContinuousTorsoAndNeckGeometries(boneIdx) {
  // Authored in rest world space as ONE single uninterrupted loft from point of buttock
  // through the double-crested croup, smooth stifle flank, deep barrel, sculpted withers,
  // rounded cohesive pectoral breast, and sweeping arched neck up to the poll.
  // Sliced cleanly at shared ring ctrl = 10.5 into `body_torso` ('body') and `neck_body` ('neck')
  // sharing bit-identical vertices, normals, UVs, and skin weights — ZERO chest-to-neck seam!
  const spineShape = (glute, ribSpring, keel, witherRidge, pecSwell, crestSharp, jugular) => (angle, sinA, cosA) => {
    const dorsal = Math.max(0, sinA);
    const ventral = Math.max(0, -sinA);

    // Double-crested muscular gluteal hemispheres & gentle central spine groove
    const gluteFull = Math.pow(Math.sin(2 * angle), 2) * dorsal * 0.085 * glute;
    const spineGroove = -Math.pow(dorsal, 8) * 0.024 * glute;

    // Broad well-sprung warmblood ribcage tapering gently into keel sternum below
    const upperRib = Math.exp(-Math.pow((sinA - 0.25) / 0.45, 2)) * 0.065 * ribSpring;
    const keelNarrow = Math.pow(ventral, 1.65) * 0.14 * keel;

    // Crisp athletic dorsal wither ridge
    const witherPinch = Math.pow(dorsal, 2.2) * 0.22 * witherRidge;
    const witherLift = Math.pow(dorsal, 4.8) * 0.065 * witherRidge;

    // Broad cohesive rounded pectoral breast projecting cleanly forward at the chest turn
    const pecLobes = Math.pow(Math.sin(2 * angle), 2) * ventral * 0.08 * pecSwell;
    const pecBreastRound = Math.pow(ventral, 1.4) * 0.095 * pecSwell;
    const pecGroove = -Math.pow(ventral, 7.0) * 0.028 * pecSwell;

    // Flat-sided arched equine neck with crisp dorsal nuchal crest & subtle jugular groove
    const crestPinch = Math.pow(dorsal, 1.8) * 0.28 * crestSharp;
    const crestArch = Math.pow(dorsal, 3.2) * 0.075 * crestSharp;
    const jugularGroove =
      Math.exp(-Math.pow((sinA + 0.42) / 0.22, 2)) * Math.pow(Math.abs(cosA), 2) * 0.075 * jugular;
    const throatRound = Math.pow(ventral, 2.0) * 0.13 * crestSharp;

    return {
      rxScale:
        1 +
        upperRib -
        keelNarrow -
        witherPinch -
        crestPinch -
        jugularGroove -
        throatRound +
        gluteFull * 0.42 +
        pecLobes * 0.42,
      ryScale:
        1 +
        gluteFull * 0.62 +
        spineGroove +
        witherLift +
        pecBreastRound +
        pecLobes * 0.35 +
        pecGroove +
        crestArch,
    };
  };

  const sections = [
    // 0: Point of buttock / rear rump (dome rounds cleanly to z ≈ -0.825)
    {
      center: [0, 1.255, -0.768],
      rx: 0.148,
      ryTop: 0.145,
      ryBot: 0.142,
      shapeFn: spineShape(0.65, 0.0, 0.45, 0.0, 0.0, 0.0, 0.0),
    },
    // 1: Rear croup slope beneath tail dock (z = -0.68)
    {
      center: [0, 1.292, -0.680],
      rx: 0.236,
      ryTop: 0.225,
      ryBot: 0.238,
      shapeFn: spineShape(0.95, 0.10, 0.52, 0.0, 0.0, 0.0, 0.0),
    },
    // 2: Upper muscular croup (z = -0.56)
    {
      center: [0, 1.310, -0.560],
      rx: 0.278,
      ryTop: 0.256,
      ryBot: 0.292,
      shapeFn: spineShape(1.0, 0.25, 0.60, 0.0, 0.0, 0.0, 0.0),
    },
    // 3: Croup peak / sacrum + fuller smooth stifle-fold underline (z = -0.44, top ≈ 1.572m, bot ≈ 0.985m)
    {
      center: [0, 1.312, -0.440],
      rx: 0.284,
      ryTop: 0.260,
      ryBot: 0.328,
      shapeFn: spineShape(0.95, 0.45, 0.72, 0.0, 0.0, 0.0, 0.0),
    },
    // 4: Muscular loin & smooth athletic stifle flank fold (z = -0.30, bot ≈ 0.948m — ZERO sharp belly notch!)
    {
      center: [0, 1.264, -0.300],
      rx: 0.258,
      ryTop: 0.236,
      ryBot: 0.316,
      shapeFn: spineShape(0.45, 0.75, 0.85, 0.0, 0.0, 0.0, 0.0),
    },
    // 5: Rear ribcage barrel (z = -0.17, bot ≈ 0.916m)
    {
      center: [0, 1.240, -0.170],
      rx: 0.278,
      ryTop: 0.244,
      ryBot: 0.324,
      shapeFn: spineShape(0.25, 0.98, 0.86, 0.0, 0.0, 0.0, 0.0),
    },
    // 6: Saddle dip & deepest mid-barrel (z = -0.04, top ≈ 1.480m, floor ≈ 0.900m)
    {
      center: [0, 1.232, -0.040],
      rx: 0.284,
      ryTop: 0.248,
      ryBot: 0.332,
      shapeFn: spineShape(0.20, 1.05, 0.88, 0.0, 0.0, 0.0, 0.0),
    },
    // 7: Deep heart-girth rising toward withers (z = +0.10, floor ≈ 0.898m)
    {
      center: [0, 1.248, 0.100],
      rx: 0.274,
      ryTop: 0.282,
      ryBot: 0.348,
      shapeFn: spineShape(0.10, 0.95, 0.90, 0.45, 0.0, 0.0, 0.0),
    },
    // 8: Smooth sweeping Thoroughbred withers peak! (z = +0.24, top y ≈ 1.595m — zero sharp hump!)
    {
      center: [0, 1.288, 0.240],
      rx: 0.258,
      ryTop: 0.278,
      ryBot: 0.362,
      shapeFn: spineShape(0.0, 0.65, 0.84, 0.62, 0.22, 0.0, 0.0),
    },
    // 9: Broad muscular pectoral breast curve turning gracefully upward into neck base!
    // (-U points down-and-forward, swelling cleanly out into a full cohesive rounded breast at z ≈ +0.55m!)
    {
      center: [0, 1.320, 0.372],
      rx: 0.246,
      ryTop: 0.256,
      ryBot: 0.352,
      shapeFn: spineShape(0.0, 0.28, 0.30, 0.22, 1.0, 0.22, 0.10),
    },
    // 10: Upper chest-to-neck muscular transition (smoothly merges pectoral chest into lower neck!)
    {
      center: [0, 1.422, 0.482],
      rx: 0.186,
      ryTop: 0.204,
      ryBot: 0.230,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.45, 0.65, 0.50),
    },
    // 11: Lower-mid arched muscular neck
    {
      center: [0, 1.548, 0.595],
      rx: 0.136,
      ryTop: 0.178,
      ryBot: 0.146,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.0, 0.94, 0.88),
    },
    // 12: Mid arched neck (around neckMid pivot (0, 1.66, 0.72))
    {
      center: [0, 1.682, 0.705],
      rx: 0.114,
      ryTop: 0.160,
      ryBot: 0.116,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.96),
    },
    // 13: Upper noble dressage crest arch
    {
      center: [0, 1.812, 0.798],
      rx: 0.092,
      ryTop: 0.140,
      ryBot: 0.086,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.0, 0.98, 0.86),
    },
    // 14: Crisp refined throatlatch hollow directly behind broad circular jowls
    {
      center: [0, 1.902, 0.856],
      rx: 0.078,
      ryTop: 0.106,
      ryBot: 0.068,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.0, 0.70, 0.42),
    },
    // 15: Poll / atlas seated cleanly inside cranium
    {
      center: [0, 1.945, 0.892],
      rx: 0.070,
      ryTop: 0.082,
      ryBot: 0.064,
      shapeFn: spineShape(0.0, 0.0, 0.0, 0.0, 0.0, 0.35, 0.15),
    },
  ];

  // Slice along exact shared ring ctrl = 10.5 (bit-identical positions, normals, UVs, and skin weights!)
  // so torso ('body') and neck ('neck') form ONE mathematically seamless surface while preserving
  // independent click raycasting ('reactBody' vs 'reactHead')!
  const [torsoGeom, neckGeom] = createSlicedLoftedGeometries(
    sections,
    36,
    [
      { startCtrl: 0, endCtrl: 10.5, includeStartCap: true, includeEndCap: false },
      { startCtrl: 10.5, endCtrl: 15, includeStartCap: false, includeEndCap: true },
    ],
    {
      subdivisions: 2,
      capStart: 'dome',
      capEnd: 'dome',
      capStartRings: 4,
      capEndRings: 3,
      capStartLength: 0.046,
      capEndLength: 0.046,
      uvScaleU: 1.5,
      uvScaleV: 3.1,
      // Smooth continuous skinning across pelvis -> ribcage -> chest -> neckBase -> neckMid -> head!
      // Anchoring ctrl <= 9.2 solidly to chest keeps grazing wither-to-neck bend silky with zero spike!
      skinWeightFn: (_pos, ctrlParam) =>
        chainWeights(
          ctrlParam,
          [boneIdx.pelvis, boneIdx.ribcage, boneIdx.chest, boneIdx.neckBase, boneIdx.neckMid, boneIdx.head],
          [4.2, 7.2, 10.35, 12.25, 14.85],
          [1.05, 1.05, 0.95, 1.05, 0.60]
        ),
    }
  );

  return { torsoGeom, neckGeom };
}

// ============================================================================
// 3. Zipper-Free Continuous Skinned Mane (Chest -> NeckBase -> NeckMid -> Head)
// ============================================================================

function buildContinuousSkinnedManeGeometry(torsoGeom, neckGeom, boneIdx) {
  // Sample the EXACT dorsal crest curve across the unified withers-to-poll spine!
  const dorsalBuckets = new Map();
  for (const geom of [torsoGeom, neckGeom]) {
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Sample crest right up to the bridle path behind the ears (z <= 0.83, y <= 1.985)
      if (Math.abs(x) < 0.018 && y >= 1.50 && y <= 1.985 && z >= 0.25 && z <= 0.83) {
        const bucket = Math.round((y + z * 0.5) * 30);
        const cur = dorsalBuckets.get(bucket);
        // Take the upper-back dorsal ridge point (max y - z*0.72)
        if (!cur || (y - z * 0.72) > (cur.y - cur.z * 0.72)) {
          dorsalBuckets.set(bucket, new THREE.Vector3(0, y, z));
        }
      }
    }
  }

  const sampled = Array.from(dorsalBuckets.values()).sort((a, b) => a.z - b.z);
  const crestCtrl = [];
  if (sampled.length >= 6) {
    const steps = 8;
    for (let k = 0; k <= steps; k++) {
      const idx = Math.min(sampled.length - 1, Math.round((k / steps) * (sampled.length - 1)));
      crestCtrl.push(sampled[idx].clone());
    }
  } else {
    crestCtrl.push(
      new THREE.Vector3(0, 1.54, 0.28),
      new THREE.Vector3(0, 1.66, 0.44),
      new THREE.Vector3(0, 1.78, 0.56),
      new THREE.Vector3(0, 1.89, 0.69),
      new THREE.Vector3(0, 1.965, 0.81)
    );
  }

  const crestCurve = new THREE.CatmullRomCurve3(crestCtrl, false, 'centripetal', 0.5);
  const rand = seededRandom(5051);
  const ribbons = [];

  // A. Fitted saddle-curved crest-parting cap wrapping cleanly OVER the rounded dorsal ridge
  // (negative camber wraps the edges smoothly down around both sides of the crest — ZERO coat peek!)
  const veilPts = [];
  const veilPtsUpper = [];
  for (let k = 0; k <= 14; k++) {
    const u = k / 14;
    const p = crestCurve.getPoint(u);
    veilPts.push(new THREE.Vector3(0, p.y + 0.014, p.z - 0.016));
    veilPtsUpper.push(new THREE.Vector3(0, p.y + 0.020, p.z - 0.021));
  }
  ribbons.push(
    createHairRibbonGeometry(veilPts, {
      lengthSegments: 26,
      widthSegments: 4,
      baseWidth: 0.082,
      tipWidth: 0.056,
      widthProfile: (t) => 0.080 * (0.76 + 0.24 * Math.sin(t * Math.PI)),
      camber: -0.012,
      normalHint: new THREE.Vector3(0, 0.72, -0.69),
      waveAmp: 0.001,
      waveFreq: 1.0,
    }),
    createHairRibbonGeometry(veilPtsUpper, {
      lengthSegments: 26,
      widthSegments: 4,
      baseWidth: 0.064,
      tipWidth: 0.046,
      widthProfile: (t) => 0.062 * (0.78 + 0.22 * Math.sin(t * Math.PI)),
      camber: -0.008,
      normalHint: new THREE.Vector3(0, 0.72, -0.69),
      waveAmp: 0.0015,
      waveFreq: 1.5,
    })
  );

  // B. Groomed, sleek, overlapping silky mane locks hugging the arched muscular neck!
  // Upper locks near the poll sweep cleanly rearward (-Z) and stay strictly outside the upper neck
  // surface so zero mane tips ever penetrate or poke out of the cheek/jowl or upper neck!
  const addManeSide = (sideSign, lockCount, lengthMult, widthMult, layers) => {
    for (let i = 0; i < lockCount; i++) {
      const u = lockCount === 1 ? 0.5 : i / (lockCount - 1);
      const uCrest = 0.02 + u * 0.91;
      const root = crestCurve.getPoint(uCrest);
      const halfW = THREE.MathUtils.lerp(0.148, 0.092, uCrest);
      // Smooth bell length profile: shorter at withers, fullest mid-neck, sleek short behind ears
      const pollTaper = 1 - smoothstep(0.60, 0.94, uCrest) * 0.58;
      const witherTaper = 0.62 + 0.38 * smoothstep(0.0, 0.24, uCrest);
      const neckProfileLen = pollTaper * witherTaper;

      for (let layer = 0; layer < layers; layer++) {
        const lockLen =
          THREE.MathUtils.lerp(0.170, 0.240, rand()) *
          neckProfileLen *
          lengthMult *
          (layer === 0 ? 0.88 : 1.04);
        const outPad = layer === 0 ? 0.010 : 0.019;
        const archLift = layer === 0 ? 0.007 : 0.013;
        const jz = (rand() - 0.5) * 0.008;
        const jy = (rand() - 0.5) * 0.006;
        // Sweep locks rearward (-Z), with strong rearward sweep near the poll so tips stay well behind jowl!
        const pollBackSweep = smoothstep(0.55, 0.93, uCrest) * 0.048;
        const backSweep = -0.028 - (1 - uCrest) * 0.016 - pollBackSweep;

        const p0 = new THREE.Vector3(
          -sideSign * 0.014,
          root.y - 0.002 + jy,
          root.z + 0.002 + jz
        );
        const p1 = new THREE.Vector3(
          sideSign * (halfW * 0.36 + outPad * 0.35),
          root.y + archLift + jy,
          root.z - 0.016 - pollBackSweep * 0.25 + jz
        );
        const p2 = new THREE.Vector3(
          sideSign * (halfW * 0.94 + outPad * 0.78),
          root.y - lockLen * 0.34,
          root.z + backSweep * 0.55 + jz
        );
        const p3 = new THREE.Vector3(
          sideSign * (halfW * 1.04 + outPad * 0.95) + (rand() - 0.5) * 0.006,
          root.y - lockLen * 0.72,
          root.z + backSweep * 0.88 + (rand() - 0.5) * 0.012
        );
        const p4 = new THREE.Vector3(
          sideSign * (halfW * 1.00 + outPad * 0.88) + (rand() - 0.5) * 0.009,
          root.y - lockLen,
          root.z + backSweep + (rand() - 0.5) * 0.014
        );

        ribbons.push(
          createHairRibbonGeometry([p0, p1, p2, p3, p4], {
            lengthSegments: 12,
            widthSegments: 3,
            baseWidth: (0.056 + rand() * 0.012) * widthMult,
            tipWidth: 0.016,
            camber: 0.007 + layer * 0.0025,
            twist: sideSign * (rand() - 0.5) * 0.22,
            normalHint: new THREE.Vector3(sideSign * 0.92, 0.36, -0.15),
            waveAmp: 0.0045 + rand() * 0.004,
            waveFreq: 1.45 + rand() * 0.8,
            wavePhase: rand() * Math.PI * 2,
          })
        );
      }
    }
  };

  addManeSide(1, 34, 1.0, 1.0, 2);
  addManeSide(-1, 22, 0.72, 0.90, 2);

  const merged = mergeBufferGeometries(ribbons);

  // Project each hair vertex onto the unified spine's neck axis (s9 -> s15) so mane deforms
  // identically to the unified spine during grazing, rearing, and galloping!
  const neckOrigin = new THREE.Vector3(0, 1.318, 0.372);
  const neckEnd = new THREE.Vector3(0, 1.945, 0.892);
  const neckDir = neckEnd.clone().sub(neckOrigin);
  const neckLenSq = neckDir.lengthSq();
  const rel = new THREE.Vector3();

  assignSkinWeights(merged, (p) => {
    rel.subVectors(p, neckOrigin);
    const t = THREE.MathUtils.clamp(rel.dot(neckDir) / neckLenSq, 0, 1);
    // Maps t in [0..1] onto unified spine ctrlParam [9..15]
    const ctrlParam = 9.0 + t * 6.0;
    return chainWeights(
      ctrlParam,
      [boneIdx.chest, boneIdx.neckBase, boneIdx.neckMid, boneIdx.head],
      [10.35, 12.25, 14.85],
      [0.95, 1.05, 0.60]
    );
  });

  return merged;
}

// ============================================================================
// 4. Museum-Grade Unified Sculpted Equine Head (Broad Jowls, Closed Muzzle,
//    Flared Nostrils, Deep-Set Soulful Eyes, Flush Forelock & Blaze)
// ============================================================================

const HEAD_ORIGIN = new THREE.Vector3(0, 1.94, 0.90);

function buildUnifiedHeadGeometries(boneIdx) {
  // Authored in rest world space (HEAD_ORIGIN + head-local offset).
  // ONE continuous watertight sculpted head integrating cranium, bold circular masseter jowls,
  // sculpted eye orbits + supraorbital brow, straight thoroughbred nasal bridge, and soft
  // closed velvety muzzle + chin. Sliced cleanly at ring 7.5 into `coat` and `muzzle` with
  // zero lip/beak gap!
  const H = (x, y, z) => [HEAD_ORIGIN.x + x, HEAD_ORIGIN.y + y, HEAD_ORIGIN.z + z];

  // Frame along down-and-forward head centerline T ≈ (0, -0.78, +0.625) with refRight = +X:
  // +U = (+0.625 Y, +0.781 Z) = FOREHEAD & NASAL BRIDGE
  // -U = (-0.625 Y, -0.781 Z) = BROAD CIRCULAR JOWL, CHEEK POUCH, MANDIBLE & CHIN!
  const headShape = (brow, orbitRecess, jowlFullness, nasalRefine, mouthCrease) => (angle, sinA, cosA) => {
    const dorsal = Math.max(0, sinA);
    const ventral = Math.max(0, -sinA);
    const absCos = Math.abs(cosA);

    // Clean flat-to-gently-domed forehead & straight refined nasal bridge
    const bridgeFlat = -Math.pow(dorsal, 3.8) * 0.08 * nasalRefine;

    // Prominent supraorbital brow ridge directly above eye orbit
    const browArch =
      Math.exp(-Math.pow((sinA - 0.44) / 0.22, 2)) * Math.pow(absCos, 2.0) * 0.17 * brow;

    // Deep concave orbital socket right at eye center so larger eyeball sits deeply recessed!
    const eyeSocket =
      Math.exp(-Math.pow((sinA - 0.12) / 0.24, 2)) * Math.pow(absCos, 2.6) * 0.22 * orbitRecess;

    // Proud zygomatic facial crest ridge directly below the eye
    const facialCrest =
      Math.exp(-Math.pow((sinA + 0.16) / 0.18, 2)) * Math.pow(absCos, 2.2) * 0.09 * jowlFullness;

    // Broad, plush, circular equine masseter cheek hemispheres filling the jowl profile
    const jowlCheeks =
      Math.exp(-Math.pow((sinA + 0.62) / 0.36, 2)) * Math.pow(absCos, 1.3) * 0.20 * jowlFullness;
    const jowlDrop = Math.pow(ventral, 1.5) * 0.14 * jowlFullness;

    // Subtle intermandibular throat hollow along very bottom midline between left/right jawbones
    const jawGroove = -Math.pow(ventral, 6.0) * 0.10 * jowlFullness;

    // Sleek slight concavity along mid-nasal cheek sides
    const nasalHollow =
      Math.exp(-Math.pow((sinA + 0.04) / 0.30, 2)) * Math.pow(absCos, 2.4) * 0.06 * nasalRefine;

    // Soft natural closed equine lip seam near front muzzle (subtle indentation, NEVER an open gap!)
    const lipLine =
      -Math.exp(-Math.pow((sinA + 0.28) / 0.14, 2)) * 0.095 * mouthCrease;
    // Soft full upper lip cushion & rounded chin pad flanking the closed lip line
    const upperLipPad = Math.exp(-Math.pow((sinA - 0.15) / 0.32, 2)) * 0.07 * mouthCrease;
    const chinPad = Math.exp(-Math.pow((sinA + 0.72) / 0.28, 2)) * 0.08 * mouthCrease;

    // Ventral narrowing only along lower bars (not at broad circular jowls!)
    const barNarrow = Math.pow(ventral, 1.8) * (0.20 - 0.12 * jowlFullness);

    return {
      rxScale: 1 + browArch - eyeSocket + facialCrest + jowlCheeks - nasalHollow - barNarrow + lipLine * 0.35,
      ryScale: 1 + bridgeFlat + browArch * 0.28 + jowlDrop + jawGroove + upperLipPad + chinPad + lipLine * 0.5,
    };
  };

  const sections = [
    // 0: Poll crown behind ears (world top y ≈ 2.005m)
    {
      center: H(0, 0.022, -0.042),
      rx: 0.072,
      ryTop: 0.056,
      ryBot: 0.082,
      shapeFn: headShape(0.0, 0.0, 0.2, 0.15, 0.0),
    },
    // 1: Cranium between ears & upper parotid/jowl sweep
    {
      center: H(0, -0.020, 0.004),
      rx: 0.090,
      ryTop: 0.074,
      ryBot: 0.132,
      shapeFn: headShape(0.35, 0.0, 0.75, 0.35, 0.0),
    },
    // 2: Broad forehead + sweeping upper circular jowl!
    {
      center: H(0, -0.068, 0.052),
      rx: 0.104,
      ryTop: 0.078,
      ryBot: 0.184,
      shapeFn: headShape(1.0, 0.35, 1.0, 0.70, 0.0),
    },
    // 3: Eye orbit plane + BOLD circular equine masseter jowl proudly framing throatlatch!
    {
      center: H(0, -0.122, 0.095),
      rx: 0.103,
      ryTop: 0.076,
      ryBot: 0.202,
      shapeFn: headShape(0.95, 1.0, 1.0, 0.75, 0.0),
    },
    // 4: Facial crest & lower circular jowl curve sweeping cleanly into trapezoid cheek taper
    {
      center: H(0, -0.184, 0.142),
      rx: 0.092,
      ryTop: 0.070,
      ryBot: 0.168,
      shapeFn: headShape(0.15, 0.20, 0.90, 0.90, 0.0),
    },
    // 5: Upper nasal bridge & solid closed cheek pouch
    {
      center: H(0, -0.246, 0.192),
      rx: 0.078,
      ryTop: 0.062,
      ryBot: 0.112,
      shapeFn: headShape(0.0, 0.0, 0.45, 1.0, 0.0),
    },
    // 6: Mid nasal bridge (graceful thoroughbred trapezoid taper)
    {
      center: H(0, -0.316, 0.248),
      rx: 0.068,
      ryTop: 0.056,
      ryBot: 0.086,
      shapeFn: headShape(0.0, 0.0, 0.15, 1.0, 0.0),
    },
    // 7: Lower face approaching mouth commissure & nostril base (coat -> muzzle boundary at 7.5!)
    {
      center: H(0, -0.382, 0.300),
      rx: 0.066,
      ryTop: 0.052,
      ryBot: 0.070,
      shapeFn: headShape(0.0, 0.0, 0.0, 0.55, 0.30),
    },
    // 8: Broad flared equine nostril zone (`muzzle`!)
    {
      center: H(0, -0.422, 0.334),
      rx: 0.070,
      ryTop: 0.052,
      ryBot: 0.060,
      shapeFn: headShape(0.0, 0.0, 0.0, 0.20, 0.75),
    },
    // 9: Soft velvety closed upper lip & rounded chin pad (`muzzle`!)
    {
      center: H(0, -0.456, 0.362),
      rx: 0.060,
      ryTop: 0.044,
      ryBot: 0.046,
      shapeFn: headShape(0.0, 0.0, 0.0, 0.0, 1.0),
    },
    // 10: Velvety rounded nose tip (dome rounds to world (0, 1.455, +1.285))
    {
      center: H(0, -0.472, 0.374),
      rx: 0.042,
      ryTop: 0.028,
      ryBot: 0.028,
      shapeFn: headShape(0.0, 0.0, 0.0, 0.0, 0.65),
    },
  ];

  // Slice smoothly along exact ring ctrl = 7.5 so coat transitions seamlessly into velvety muzzle
  const [skullGeom, muzzleGeom] = createSlicedLoftedGeometries(
    sections,
    36,
    [
      { startCtrl: 0, endCtrl: 7.5, includeStartCap: true, includeEndCap: false },
      { startCtrl: 7.5, endCtrl: 10, includeStartCap: false, includeEndCap: true },
    ],
    {
      subdivisions: 2,
      capStart: 'dome',
      capEnd: 'dome',
      capStartRings: 4,
      capEndRings: 4,
      capStartLength: 0.040,
      capEndLength: 0.020,
      uvScaleU: 0.9,
      uvScaleV: 1.0,
      skinWeightFn: (_pos, ctrlParam, angle) => {
        const sinA = Math.sin(angle);
        // Subtle poll blend into neckMid so nodding stays seamless
        const wNeck = ctrlParam < 0.8 ? (1 - smoothstep(0.0, 0.8, ctrlParam)) * 0.22 : 0;
        // Gentle ventral mandible/chin mobility for subtle grazing chew — NEVER splits cheeks!
        const chinMask = smoothstep(5.5, 9.2, ctrlParam) * smoothstep(-0.35, -0.82, sinA);
        const wJaw = chinMask * 0.72;
        const wHead = Math.max(0.05, 1 - wNeck - wJaw);
        return [
          [boneIdx.neckMid, wNeck],
          [boneIdx.head, wHead],
          [boneIdx.jaw, wJaw],
        ];
      },
    }
  );

  // Also build a local-space copy of the upper skull surface for exact raycast projection of blaze & forelock
  const localSkullGeom = skullGeom.clone();
  localSkullGeom.translate(-HEAD_ORIGIN.x, -HEAD_ORIGIN.y, -HEAD_ORIGIN.z);

  return { skullGeom, muzzleGeom, localSkullGeom };
}

function buildFlaredNostrilsGeometry() {
  // Authored in head-local space (rigid on bones.head).
  // Bold, sculpted comma/crescent flared equine alar nostril wings + dark recessed interior hollows
  // positioned clearly on the lateral-anterior sides of the broadened muzzle!
  const wingGeoms = [];
  const cavityGeoms = [];

  for (const side of [1, -1]) {
    // Prominent curved C-shaped raised alar rim flaring laterally out to x ≈ ±0.072m
    const wingSections = [
      { center: [side * 0.046, -0.394, 0.348], rx: 0.010, ry: 0.010 },
      { center: [side * 0.066, -0.408, 0.342], rx: 0.014, ry: 0.015 },
      { center: [side * 0.068, -0.428, 0.352], rx: 0.015, ry: 0.016 },
      { center: [side * 0.056, -0.445, 0.368], rx: 0.012, ry: 0.012 },
      { center: [side * 0.042, -0.452, 0.380], rx: 0.008, ry: 0.008 },
    ];
    wingGeoms.push(
      createLoftedGeometry(wingSections, 16, {
        subdivisions: 2,
        capStart: 'dome',
        capEnd: 'dome',
        capStartRings: 2,
        capEndRings: 2,
      })
    );

    // Crisp recessed comma-shaped dark nostril opening nestled cleanly inside the flared wing
    const cavitySections = [
      { center: [side * 0.049, -0.404, 0.350], rx: 0.010, ry: 0.013 },
      { center: [side * 0.060, -0.421, 0.356], rx: 0.014, ry: 0.020 },
      { center: [side * 0.050, -0.439, 0.371], rx: 0.011, ry: 0.015 },
    ];
    cavityGeoms.push(
      createLoftedGeometry(cavitySections, 16, {
        subdivisions: 2,
        capStart: 'dome',
        capEnd: 'dome',
        capStartRings: 2,
        capEndRings: 2,
        capStartLength: 0.006,
        capEndLength: 0.006,
      })
    );
  }

  return {
    wings: mergeBufferGeometries(wingGeoms),
    cavities: mergeBufferGeometries(cavityGeoms),
  };
}

function buildOrbitalEyeRimGeometry(radius = 0.0308) {
  // Snug almond-shaped dark-skinned equine orbital eyelid rim framing the deep-set eye
  // so no pale sclera or bare gap ever reads as a protruding lizard bead!
  const radialSegs = 28;
  const tubeSegs = 12;
  const tubeR = 0.0068;

  const ringPts = [];
  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    // Authentic horizontal almond aperture (slightly wider horizontally, softly arched top)
    const rx = radius * 1.02;
    const ry = radius * 0.80;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry + (Math.sin(a) > 0 ? 0.0018 * Math.sin(a) : 0);
    // Curve backward along eyeball surface so rim sits 100% flush against globe & socket
    const z = Math.sqrt(Math.max(0.0001, radius * radius * 1.04 - x * x - y * y)) * 0.82 - 0.002;
    ringPts.push(new THREE.Vector3(x, y, z));
  }

  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = tubeSegs + 1;

  for (let i = 0; i <= radialSegs; i++) {
    const pPrev = ringPts[(i - 1 + radialSegs) % radialSegs];
    const p = ringPts[i % radialSegs];
    const pNext = ringPts[(i + 1) % radialSegs];
    const tan = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
    const out = p.clone().normalize();
    const binorm = new THREE.Vector3().crossVectors(tan, out).normalize();
    const norm = new THREE.Vector3().crossVectors(binorm, tan).normalize();

    for (let j = 0; j <= tubeSegs; j++) {
      const phi = (j / tubeSegs) * Math.PI * 2;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const vx = p.x + (norm.x * c + binorm.x * s) * tubeR;
      const vy = p.y + (norm.y * c + binorm.y * s) * tubeR;
      const vz = p.z + (norm.z * c + binorm.z * s) * tubeR;
      positions.push(vx, vy, vz);
      uvs.push(i / radialSegs, j / tubeSegs);
    }
  }

  for (let i = 0; i < radialSegs; i++) {
    for (let j = 0; j < tubeSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j + 1;
      const d = (i + 1) * stride + j;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  geom.computeBoundingBox();
  return geom;
}

function buildUpperEyelidGeometry(radius = 0.0315) {
  // Snug curved upper eyelid hood matching larger 0.0285m eye + 0.0302m cornea.
  // Rest rot.x = -0.62 leaves full dark soulful iris open; animator +0.58 closes completely!
  return new THREE.SphereGeometry(radius, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
}

/**
 * Raycast a point from outside the forehead inward onto the exact head_skull surface
 * and return the surface point offset cleanly by `clearance` meters along its normal.
 */
function projectOntoSkull(raycaster, skullMesh, x, yHint, zHint, normalDir, clearance) {
  const rayDir = normalDir.clone().negate();
  const origin = new THREE.Vector3(
    x,
    yHint + normalDir.y * 0.16,
    zHint + normalDir.z * 0.16
  );
  raycaster.set(origin, rayDir);
  const hits = raycaster.intersectObject(skullMesh, false);
  if (hits.length > 0) {
    const hitPt = hits[0].point;
    const n = hits[0].face ? hits[0].face.normal : normalDir;
    return new THREE.Vector3(
      hitPt.x + n.x * clearance,
      hitPt.y + n.y * clearance,
      hitPt.z + n.z * clearance
    );
  }
  return new THREE.Vector3(
    x,
    yHint + normalDir.y * clearance,
    zHint + normalDir.z * clearance
  );
}

function buildForeheadBlazeGeometry(localSkullGeom) {
  const skullMesh = new THREE.Mesh(localSkullGeom);
  const raycaster = new THREE.Raycaster();
  const normalDir = new THREE.Vector3(0, 0.58, 0.815).normalize();

  const stations = [
    { y: -0.025, z: 0.114, halfW: 0.005 },
    { y: -0.065, z: 0.144, halfW: 0.036 },
    { y: -0.105, z: 0.172, halfW: 0.025 },
    { y: -0.165, z: 0.214, halfW: 0.015 },
    { y: -0.245, z: 0.266, halfW: 0.013 },
    { y: -0.320, z: 0.318, halfW: 0.010 },
    { y: -0.365, z: 0.348, halfW: 0.003 },
  ];

  const lenSegs = 22;
  const widSegs = 6;
  const cols = widSegs + 1;
  const rows = lenSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices = [];

  for (let i = 0; i < rows; i++) {
    const t = i / lenSegs;
    const fIdx = t * (stations.length - 1);
    const s0 = Math.floor(fIdx);
    const s1 = Math.min(stations.length - 1, s0 + 1);
    const frac = fIdx - s0;
    const baseY = THREE.MathUtils.lerp(stations[s0].y, stations[s1].y, frac);
    const baseZ = THREE.MathUtils.lerp(stations[s0].z, stations[s1].z, frac);
    const halfW = THREE.MathUtils.lerp(stations[s0].halfW, stations[s1].halfW, frac);

    for (let j = 0; j < cols; j++) {
      const u = j / widSegs;
      const s = u * 2 - 1;
      const x = s * halfW;
      const pt = projectOntoSkull(raycaster, skullMesh, x, baseY, baseZ, normalDir, 0.0022);
      const idx = i * cols + j;
      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - t;
    }
  }

  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < widSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j + 1;
      const d = (i + 1) * cols + j;
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  geom.computeBoundingBox();
  return geom;
}

function buildFlushForelockGeometry(localSkullGeom) {
  // Ray-projected silky forelock: EVERY control point hugs the exact curved cranium
  // & forehead (+3.5mm..+10mm) — completely eliminates the floating plank gap in side view!
  const skullMesh = new THREE.Mesh(localSkullGeom);
  const raycaster = new THREE.Raycaster();
  const crownDir = new THREE.Vector3(0, 0.85, 0.52).normalize();
  const faceDir = new THREE.Vector3(0, 0.58, 0.815).normalize();

  const rand = seededRandom(4242);
  const ribbons = [];
  const count = 11;

  for (let i = 0; i < count; i++) {
    const f = i / (count - 1);
    const spread = (f - 0.5) * 0.052;
    const lenScale = 0.72 + 0.34 * (1 - Math.abs(f - 0.5) * 1.6) + (rand() - 0.5) * 0.10;
    const layer = i % 2;
    const pad = 0.0028 + layer * 0.0034;
    const sweepX = spread * 1.12 + 0.012 + (rand() - 0.5) * 0.008;

    // Project EVERY control point directly onto the real cranium & forehead surface!
    const p0 = projectOntoSkull(raycaster, skullMesh, spread * 0.34, 0.056, 0.012, crownDir, pad);
    const p1 = projectOntoSkull(raycaster, skullMesh, spread * 0.58, 0.030, 0.056, crownDir, pad + 0.002);
    const p2 = projectOntoSkull(raycaster, skullMesh, spread * 0.80 + 0.005, -0.022, 0.112, faceDir, pad + 0.0015);
    const p3 = projectOntoSkull(
      raycaster,
      skullMesh,
      sweepX * 0.88,
      -0.022 - 0.090 * lenScale,
      0.112 + 0.065 * lenScale,
      faceDir,
      pad + 0.001
    );
    const p4 = projectOntoSkull(
      raycaster,
      skullMesh,
      sweepX + 0.005,
      -0.022 - 0.165 * lenScale,
      0.112 + 0.118 * lenScale,
      faceDir,
      pad
    );

    ribbons.push(
      createHairRibbonGeometry([p0, p1, p2, p3, p4], {
        lengthSegments: 14,
        widthSegments: 3,
        baseWidth: 0.026 + (1 - Math.abs(f - 0.5)) * 0.013,
        tipWidth: 0.010,
        camber: 0.0042,
        twist: (f - 0.5) * 0.18,
        normalHint: faceDir,
        waveAmp: 0.0022,
        waveFreq: 1.4,
        wavePhase: rand() * Math.PI * 2,
      })
    );
  }

  return mergeBufferGeometries(ribbons);
}

// ============================================================================
// 5. Continuous Seamless Skinned Front Legs (Flush Shoulders -> Pastern -> Flush Sock)
// ============================================================================

function cannonTendonShape(angle, sinA, cosA) {
  const absCos = Math.abs(cosA);
  const tendonGroove = Math.exp(-Math.pow((sinA + 0.32) / 0.24, 2)) * Math.pow(absCos, 2.2) * 0.24;
  const rearTendonPinch = Math.pow(Math.max(0, -sinA), 1.8) * 0.22;
  return {
    rxScale: 1 - tendonGroove - rearTendonPinch,
  };
}

function buildContinuousFrontLegGeometries(side, hasWhiteCoronet, boneIdx) {
  const tag = side > 0 ? 'L' : 'R';
  const s = side;
  const legX = s * 0.165;

  // Flush medial shoulder shape: flattens medially so shoulder merges seamlessly into chest
  // instead of sticking out like football pads!
  const shoulderFlush = (flatten) => (angle, sinA, cosA) => ({
    rxScale: cosA * s < 0 ? 1 - 0.26 * flatten : 1 - 0.04 * flatten,
  });

  const forearmMuscle = (fullness) => (angle, sinA) => ({
    ryScale: 1 + Math.pow(Math.max(0, -sinA), 1.6) * 0.13 * fullness + Math.pow(Math.max(0, sinA), 2.4) * 0.05 * fullness,
  });

  // 16 seamless world-rest stations anchored deeply inside the pectoral chest envelope
  // so upper rings stretch organically with chest & shoulder and NEVER pop a dome peg out in gallop/rear!
  const sections = [
    // 0: Upper scapula deeply anchored inside chest/withers (100% chest!)
    { center: [s * 0.090, 1.355, 0.255], rx: 0.056, ryTop: 0.076, ryBot: 0.082, shapeFn: shoulderFlush(1.0) },
    // 1: Mid scapula anchored deep inside pectoral envelope (~82% chest / 18% shoulder)
    { center: [s * 0.106, 1.235, 0.315], rx: 0.068, ryTop: 0.094, ryBot: 0.096, shapeFn: shoulderFlush(0.95) },
    // 2: Deeply seated upper humerus stretching smoothly out of pectoral wall (~45% chest)
    { center: [s * 0.122, 1.125, 0.352], rx: 0.064, ryTop: 0.078, ryBot: 0.084, shapeFn: shoulderFlush(0.80) },
    // 3: Mid humerus / sleek triceps gliding tangentially out from under lower chest
    { center: [s * 0.144, 1.035, 0.348], rx: 0.064, ryTop: 0.074, ryBot: 0.080, shapeFn: shoulderFlush(0.50) },
    // 4: Smooth blended elbow (world (±0.165, 0.96, 0.34))
    { center: [legX, 0.960, 0.340], rx: 0.064, ryTop: 0.070, ryBot: 0.080 },
    // 5: Broad muscular upper forearm
    { center: [legX, 0.855, 0.340], rx: 0.066, ryTop: 0.072, ryBot: 0.084, shapeFn: forearmMuscle(1.0) },
    // 6: Mid forearm athletic taper
    { center: [legX, 0.715, 0.340], rx: 0.052, ryTop: 0.056, ryBot: 0.064, shapeFn: forearmMuscle(0.6) },
    // 7: Lower forearm converging into carpus
    { center: [legX, 0.595, 0.340], rx: 0.042, ryTop: 0.044, ryBot: 0.046 },
    // 8: Sculpted bony knee / carpus with accessory carpal bone bump behind
    {
      center: [legX, 0.530, 0.342],
      rx: 0.041,
      ryTop: 0.043,
      ryBot: 0.052,
      shapeFn: (a, sinA) => ({ rxScale: 1 - Math.pow(Math.max(0, -sinA), 2) * 0.18 }),
    },
    // 9: Upper cannon right below knee (`coat` -> feathered `coatDarkPoints` starts at ctrl = 8.8!)
    { center: [legX, 0.465, 0.340], rx: 0.032, ryTop: 0.033, ryBot: 0.043, shapeFn: cannonTendonShape },
    // 10: Mid-cannon
    { center: [legX, 0.385, 0.340], rx: 0.030, ryTop: 0.031, ryBot: 0.042, shapeFn: cannonTendonShape },
    // 11: Lower cannon approaching fetlock
    { center: [legX, 0.245, 0.340], rx: 0.032, ryTop: 0.033, ryBot: 0.044, shapeFn: cannonTendonShape },
    // 12: Rounded sesamoid fetlock joint (world y = 0.200)
    { center: [legX, 0.200, 0.338], rx: 0.038, ryTop: 0.039, ryBot: 0.047 },
    // 13: Sloped pastern waist (`coatDarkPoints` -> flush `marking` coronet on FL!)
    { center: [legX, 0.132, 0.366], rx: 0.0305, ryTop: 0.0315, ryBot: 0.034 },
    // 14: Smooth coronary cushion flare meeting top of hoof
    { center: [legX, 0.075, 0.390], rx: 0.040, ryTop: 0.043, ryBot: 0.042 },
    // 15: Tucked deeply inside hoof top (zero gap at extreme flexion!)
    { center: [legX, 0.044, 0.402], rx: 0.041, ryTop: 0.044, ryBot: 0.041 },
  ];

  const legBones = [
    boneIdx.chest,
    boneIdx[`shoulder${tag}`],
    boneIdx[`upperArm${tag}`],
    boneIdx[`forearm${tag}`],
    boneIdx[`knee${tag}`],
    boneIdx[`fetlock${tag}`],
  ];

  // Feathered dark-points UV contract: normalizeV: 'desc' puts v = 1 at upper seam meeting `coat`
  // (just below knee at ctrl = 9.0) and v = 0 at the lower end so materials.js feathers the top ~30% seamlessly!
  const slices = hasWhiteCoronet
    ? [
        { startCtrl: 0, endCtrl: 9.0, includeStartCap: true, includeEndCap: false },
        { startCtrl: 9.0, endCtrl: 13.3, includeStartCap: false, includeEndCap: false, normalizeV: 'desc' },
        { startCtrl: 13.3, endCtrl: 15, includeStartCap: false, includeEndCap: true },
      ]
    : [
        { startCtrl: 0, endCtrl: 9.0, includeStartCap: true, includeEndCap: false },
        { startCtrl: 9.0, endCtrl: 15, includeStartCap: false, includeEndCap: true, normalizeV: 'desc' },
      ];

  const geoms = createSlicedLoftedGeometries(sections, 24, slices, {
    subdivisions: 2,
    capStart: 'dome',
    capEnd: 'dome',
    capStartRings: 3,
    capEndRings: 2,
    capStartLength: 0.038,
    capEndLength: 0.015,
    uvScaleU: 0.9,
    uvScaleV: 2.2,
    // Predominantly chest-weighted at s0..s1 (s0=100% chest, s1≈80% chest) so gallop/rear NEVER pop a peg!
    skinWeightFn: (_pos, ctrlParam) =>
      chainWeights(
        ctrlParam,
        legBones,
        [1.75, 2.85, 4.15, 8.0, 12.0],
        [1.15, 0.95, 0.85, 0.55, 0.50]
      ),
  });

  // Delicate ergonomic fetlock hair tuft (rigid on fetlock bone)
  const tuftRibbons = [];
  for (let i = -1; i <= 1; i++) {
    const ox = i * 0.010;
    tuftRibbons.push(
      createHairRibbonGeometry(
        [
          [ox * 0.6, 0.008, -0.038],
          [ox * 0.9, -0.016, -0.049],
          [ox * 1.0, -0.046, -0.054],
          [ox * 0.8, -0.070, -0.050],
        ],
        {
          lengthSegments: 7,
          widthSegments: 2,
          baseWidth: 0.019,
          tipWidth: 0.006,
          camber: 0.004,
          normalHint: new THREE.Vector3(0, -0.25, -0.96),
          waveAmp: 0.002,
          waveFreq: 1.2,
          wavePhase: i * 1.1,
        }
      )
    );
  }
  const tuft = mergeBufferGeometries(tuftRibbons);

  return {
    upperCoat: geoms[0],
    lowerDark: geoms[1],
    flushSock: hasWhiteCoronet ? geoms[2] : null,
    tuft,
  };
}

// ============================================================================
// 6. Continuous Seamless Skinned Hind Legs (Flush Thigh -> Gaskin + Achilles -> Hock -> Pastern)
// ============================================================================

function buildContinuousHindLegGeometries(side, hasWhiteCoronet, boneIdx, hindGeomParams) {
  const tag = side > 0 ? 'L' : 'R';
  const s = side;
  const legX = s * 0.175;
  const { yStifle, zStifle, yHock, zHock } = hindGeomParams;

  const thighBlendShape = (medialFlat, rearHamstring, topTuck = 0) => (angle, sinA, cosA) => ({
    rxScale:
      (cosA * s < 0 ? 1 - 0.30 * medialFlat : 1 - 0.02 * medialFlat) *
      (1 - Math.max(0, sinA) * 0.14 * topTuck),
    ryScale: 1 + Math.pow(Math.max(0, -sinA), 1.55) * 0.14 * rearHamstring,
  });

  // 15 seamless world-rest stations from gluteal/croup blend all the way into hind hoof coronary cuff
  const sections = [
    // 0: Upper hip/gluteal flare tucked smoothly deeper inside rounded croup (ZERO horizontal crease!)
    {
      center: [s * 0.106, 1.372, -0.552],
      rx: 0.102,
      ryTop: 0.098,
      ryBot: 0.148,
      shapeFn: thighBlendShape(1.0, 0.65, 1.0),
    },
    // 1: Powerful sweeping biceps femoris / curved buttock gliding smoothly out of croup
    {
      center: [s * 0.140, 1.258, -0.562],
      rx: 0.106,
      ryTop: 0.128,
      ryBot: 0.170,
      shapeFn: thighBlendShape(0.90, 0.95, 0.55),
    },
    // 2: Muscular mid-thigh angling forward to stifle
    {
      center: [s * 0.168, 1.125, -0.482],
      rx: 0.098,
      ryTop: 0.116,
      ryBot: 0.140,
      shapeFn: thighBlendShape(0.60, 0.80),
    },
    // 3: Smooth blended stifle (ZERO sharp stifle step!)
    {
      center: [legX, yStifle, zStifle],
      rx: 0.084,
      ryTop: 0.094,
      ryBot: 0.112,
      shapeFn: thighBlendShape(0.30, 0.45),
    },
    // 4: Muscular upper gaskin
    {
      center: [legX, THREE.MathUtils.lerp(yStifle, yHock, 0.24), THREE.MathUtils.lerp(zStifle, zHock, 0.24)],
      rx: 0.076,
      ryTop: 0.084,
      ryBot: 0.098,
    },
    // 5: Mid gaskin athletic taper
    {
      center: [legX, THREE.MathUtils.lerp(yStifle, yHock, 0.56), THREE.MathUtils.lerp(zStifle, zHock, 0.56)],
      rx: 0.056,
      ryTop: 0.060,
      ryBot: 0.066,
    },
    // 6: Lean lower tibia ahead of the crisp hollow of the hock
    {
      center: [legX, THREE.MathUtils.lerp(yStifle, yHock, 0.84), THREE.MathUtils.lerp(zStifle, zHock, 0.84)],
      rx: 0.043,
      ryTop: 0.046,
      ryBot: 0.048,
    },
    // 7: Angular equine hock (tarsus + crisp rearward calcaneal point!)
    {
      center: [legX, yHock, zHock - 0.012],
      rx: 0.040,
      ryTop: 0.045,
      ryBot: 0.072,
      shapeFn: (a, sinA) => ({ rxScale: 1 - Math.pow(Math.max(0, -sinA), 1.6) * 0.30 }),
    },
    // 8: Below hock (`coat` -> `coatDarkPoints` seamless ring boundary!)
    { center: [legX, yHock - 0.085, zHock], rx: 0.032, ryTop: 0.035, ryBot: 0.047, shapeFn: cannonTendonShape },
    // 9: Mid slender vertical hind cannon
    { center: [legX, 0.365, zHock], rx: 0.031, ryTop: 0.033, ryBot: 0.046, shapeFn: cannonTendonShape },
    // 10: Lower hind cannon approaching fetlock
    { center: [legX, 0.245, zHock], rx: 0.033, ryTop: 0.035, ryBot: 0.046, shapeFn: cannonTendonShape },
    // 11: Rounded hind fetlock joint (world y = 0.200)
    { center: [legX, 0.200, zHock - 0.002], rx: 0.039, ryTop: 0.040, ryBot: 0.048 },
    // 12: Sloped hind pastern waist (`coatDarkPoints` -> flush `marking` coronet on HR!)
    { center: [legX, 0.130, zHock + 0.031], rx: 0.0305, ryTop: 0.0315, ryBot: 0.034 },
    // 13: Hind coronary cushion flare
    { center: [legX, 0.074, zHock + 0.056], rx: 0.040, ryTop: 0.043, ryBot: 0.042 },
    // 14: Tucked deeply inside hind hoof top
    { center: [legX, 0.044, zHock + 0.069], rx: 0.041, ryTop: 0.044, ryBot: 0.041 },
  ];

  const legBones = [
    boneIdx.pelvis,
    boneIdx[`hip${tag}`],
    boneIdx[`stifle${tag}`],
    boneIdx[`hock${tag}`],
    boneIdx[`hindFetlock${tag}`],
  ];

  // Feathered dark-points UV contract: normalizeV: 'desc' puts v = 1 at upper seam meeting `coat`
  // (just below hock at ctrl = 7.6) and v = 0 at the lower end!
  const slices = hasWhiteCoronet
    ? [
        { startCtrl: 0, endCtrl: 7.6, includeStartCap: true, includeEndCap: false },
        { startCtrl: 7.6, endCtrl: 12.3, includeStartCap: false, includeEndCap: false, normalizeV: 'desc' },
        { startCtrl: 12.3, endCtrl: 14, includeStartCap: false, includeEndCap: true },
      ]
    : [
        { startCtrl: 0, endCtrl: 7.6, includeStartCap: true, includeEndCap: false },
        { startCtrl: 7.6, endCtrl: 14, includeStartCap: false, includeEndCap: true, normalizeV: 'desc' },
      ];

  const geoms = createSlicedLoftedGeometries(sections, 24, slices, {
    subdivisions: 2,
    capStart: 'dome',
    capEnd: 'dome',
    capStartRings: 3,
    capEndRings: 2,
    capStartLength: 0.052,
    capEndLength: 0.015,
    uvScaleU: 0.9,
    uvScaleV: 2.3,
    // Predominantly pelvis-weighted at s0..s1 (s0=100% pelvis, s1≈78% pelvis) for seamless hindquarters!
    skinWeightFn: (_pos, ctrlParam) =>
      chainWeights(
        ctrlParam,
        legBones,
        [1.55, 3.15, 7.0, 11.0],
        [1.05, 0.85, 0.55, 0.50]
      ),
  });

  // Prominent sculpted Achilles / calcaneal tendon cord smoothly skinned between stifle & hock
  const achillesSections = [
    { center: [legX, yStifle - 0.115, zStifle - 0.145], rx: 0.028, ry: 0.030 },
    { center: [legX, THREE.MathUtils.lerp(yStifle, yHock, 0.52), THREE.MathUtils.lerp(zStifle, zHock, 0.52) - 0.088], rx: 0.019, ry: 0.024 },
    { center: [legX, THREE.MathUtils.lerp(yStifle, yHock, 0.78), THREE.MathUtils.lerp(zStifle, zHock, 0.78) - 0.078], rx: 0.018, ry: 0.024 },
    { center: [legX, yHock + 0.008, zHock - 0.072], rx: 0.022, ry: 0.026 },
  ];
  const [achillesGeom] = createSlicedLoftedGeometries(
    achillesSections,
    14,
    [{ startCtrl: 0, endCtrl: 3, includeStartCap: true, includeEndCap: true }],
    {
      subdivisions: 2,
      capStart: 'dome',
      capEnd: 'dome',
      capStartRings: 2,
      capEndRings: 2,
      skinWeightFn: (_pos, ctrlParam) =>
        chainWeights(ctrlParam, [boneIdx[`stifle${tag}`], boneIdx[`hock${tag}`]], [2.5], [0.75]),
    }
  );

  // Delicate hind fetlock tuft (rigid on hindFetlock bone)
  const tuftRibbons = [];
  for (let i = -1; i <= 1; i++) {
    const ox = i * 0.010;
    tuftRibbons.push(
      createHairRibbonGeometry(
        [
          [ox * 0.6, 0.008, -0.038],
          [ox * 0.9, -0.016, -0.049],
          [ox * 1.0, -0.046, -0.054],
          [ox * 0.8, -0.070, -0.050],
        ],
        {
          lengthSegments: 7,
          widthSegments: 2,
          baseWidth: 0.019,
          tipWidth: 0.006,
          camber: 0.004,
          normalHint: new THREE.Vector3(0, -0.25, -0.96),
          waveAmp: 0.002,
          waveFreq: 1.2,
          wavePhase: i * 1.1,
        }
      )
    );
  }
  const tuft = mergeBufferGeometries(tuftRibbons);

  return {
    upperCoat: mergeBufferGeometries([geoms[0], achillesGeom]),
    lowerDark: geoms[1],
    flushSock: hasWhiteCoronet ? geoms[2] : null,
    tuft,
  };
}

// ============================================================================
// 7. Fuller Seamless Skinned Tail (Pelvis -> Tail0 -> Tail1 -> Tail2 -> Tail3)
// ============================================================================

function buildContinuousSkinnedTailGeometries(boneIdx) {
  // Tail bone rest world positions:
  // tail0: (0, 1.435, -0.785)
  // tail1: (0, 1.330, -0.920)
  // tail2: (0, 1.110, -0.995)
  // tail3: (0, 0.860, -1.020)
  const dockSections = [
    { center: [0, 1.455, -0.735], rx: 0.058, ry: 0.056 },
    { center: [0, 1.420, -0.815], rx: 0.050, ry: 0.050 },
    { center: [0, 1.365, -0.885], rx: 0.042, ry: 0.042 },
    { center: [0, 1.310, -0.935], rx: 0.032, ry: 0.032 },
  ];
  const [dockGeom] = createSlicedLoftedGeometries(
    dockSections,
    18,
    [{ startCtrl: 0, endCtrl: 3, includeStartCap: true, includeEndCap: true }],
    {
      subdivisions: 2,
      capStart: 'dome',
      capEnd: 'dome',
      capStartRings: 2,
      capEndRings: 2,
      skinWeightFn: (_pos, ctrlParam) =>
        chainWeights(ctrlParam, [boneIdx.pelvis, boneIdx.tail0, boneIdx.tail1], [0.85, 2.55], [0.65, 0.55]),
    }
  );

  // Build 62 lush, full-bodied, overlapping continuous hair ribbons from dock crown down to y ≈ 0.42m!
  const rand = seededRandom(7788);
  const ribbons = [];

  // Tier 1: Rich fuller upper dock skirt & crown locks (28 locks completely clothing dock even in gallop!)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const isOuter = i % 2 === 0;
    const rDock = isOuter ? 0.052 : 0.030;
    const ox = Math.cos(a) * rDock;
    const oy = Math.sin(a) * rDock * 0.78;
    const midFlare = isOuter ? 0.102 : 0.062;
    const mx = Math.cos(a) * midFlare + (rand() - 0.5) * 0.016;
    const mz = Math.sin(a) * midFlare * 0.70;
    const tipY = 0.74 - rand() * 0.22;

    const p0 = [ox * 0.55, 1.462 + oy * 0.50, -0.728];
    const p1 = [ox * 1.25, 1.402 + oy * 0.88, -0.855 + mz * 0.4];
    const p2 = [mx * 0.94, 1.245 + oy * 0.35, -0.962 + mz * 0.85];
    const p3 = [mx * 1.14, 1.028, -1.015 + mz * 1.0];
    const p4 = [mx * 0.98 + (rand() - 0.5) * 0.022, tipY, -1.032 + mz * 0.85];

    ribbons.push(
      createHairRibbonGeometry([p0, p1, p2, p3, p4], {
        lengthSegments: 16,
        widthSegments: 3,
        baseWidth: 0.060 + rand() * 0.016,
        tipWidth: 0.018,
        camber: 0.013,
        twist: (rand() - 0.5) * 0.42,
        normalHint: new THREE.Vector3(Math.cos(a) * 0.82, 0.15, Math.sin(a) * 0.45 - 0.58),
        waveAmp: 0.009,
        waveFreq: 1.55 + rand() * 0.65,
        wavePhase: rand() * Math.PI * 2,
      })
    );
  }

  // Tier 2: Full flowing full-length plume locks (38 locks cascading from upper tail down to y ≈ 0.42m!)
  for (let i = 0; i < 38; i++) {
    const a = (i / 38) * Math.PI * 2 + (rand() - 0.5) * 0.15;
    const ringLayer = i % 3;
    const rBase = ringLayer === 0 ? 0.088 : ringLayer === 1 ? 0.062 : 0.032;
    const ox = Math.cos(a) * rBase;
    const oz = Math.sin(a) * rBase * 0.72;
    const tipY = 0.41 + rand() * 0.16;
    const tipTaper = 0.52 + rand() * 0.36;

    const p0 = [ox * 0.42, 1.385 + (rand() - 0.5) * 0.04, -0.875 + oz * 0.35];
    const p1 = [ox * 0.96, 1.215, -0.975 + oz * 0.88];
    const p2 = [ox * 1.12 + (rand() - 0.5) * 0.018, 0.985, -1.022 + oz * 1.05];
    const p3 = [ox * (0.94 * tipTaper + 0.18) + (rand() - 0.5) * 0.025, (0.985 + tipY) * 0.5, -1.036 + oz * 0.85];
    const p4 = [ox * tipTaper * 0.65 + (rand() - 0.5) * 0.032, tipY, -1.040 + oz * 0.55];

    ribbons.push(
      createHairRibbonGeometry([p0, p1, p2, p3, p4], {
        lengthSegments: 18,
        widthSegments: 3,
        baseWidth: 0.056 + rand() * 0.016,
        tipWidth: 0.016,
        camber: 0.012,
        twist: (rand() - 0.5) * 0.52,
        normalHint: new THREE.Vector3(Math.cos(a) * 0.82, 0.04, Math.sin(a) * 0.5 - 0.56),
        waveAmp: 0.011 + rand() * 0.005,
        waveFreq: 1.7 + rand() * 0.8,
        wavePhase: rand() * Math.PI * 2,
      })
    );
  }

  const hairGeom = mergeBufferGeometries(ribbons);

  // Smoothly skin every tail hair vertex by height/arc along pelvis -> tail0 -> tail1 -> tail2 -> tail3!
  assignSkinWeights(hairGeom, (p) => {
    // Arc-like progression parameter u from 0 (dock root y≈1.45, z≈-0.75) to 4 (lower tips y≈0.42)
    const uDock = smoothstep(-0.74, -0.88, p.z);
    const uDrop = THREE.MathUtils.clamp((1.35 - p.y) / 0.24, 0, 3.2);
    const u = uDock + uDrop;
    return chainWeights(
      u,
      [boneIdx.pelvis, boneIdx.tail0, boneIdx.tail1, boneIdx.tail2, boneIdx.tail3],
      [0.35, 1.15, 2.05, 2.95],
      [0.35, 0.55, 0.55, 0.55]
    );
  });

  return { dockGeom, hairGeom };
}

// ============================================================================
// Main Horse Rig Factory
// ============================================================================

/**
 * Construct the complete anatomically sculpted, seamlessly skinned 16-hand warmblood
 * 3D horse rig with exact skeletal bone hierarchy and clean material slot tagging.
 *
 * Coordinate convention:
 * - 1 unit = 1 meter, ground at y = 0, facing +Z, +Y up, +X = horse's left.
 * - All 4 hoof bottom centers sit strictly flat on y = 0.000m in rest pose.
 *
 * @param {Object} materials Material dictionary from materials.js
 * @returns {{ root, bones, meshes, interactables, updateMaterials, getHoofWorldPositions, resetPose }}
 */
export function createHorseRig(materials) {
  const meshes = [];
  const bones = {};

  // --------------------------------------------------------------------------
  // 1. Exact Skeletal Bone Hierarchy (THREE.Bone) & Trigonometric Ground Lock
  // --------------------------------------------------------------------------

  const FRONT_FETLOCK_REST_X = -0.38;
  const FRONT_FETLOCK_Y = 0.200;
  const FRONT_PASTERN_TO_SOLE = FRONT_FETLOCK_Y / Math.cos(Math.abs(FRONT_FETLOCK_REST_X));

  const HIND_HIP_REST_X = -0.46;
  const HIND_FEMUR_LEN = 0.340;
  const HIND_STIFLE_REST_X = 1.04;
  const HIND_GASKIN_LEN = 0.485;
  const HIND_HOCK_REST_X = -0.58;
  const HIND_FETLOCK_REST_X = -0.42;
  const HIND_FETLOCK_Y = 0.200;

  const yHipWorld = 1.32 - 0.02;
  const zHipWorld = -0.44 - 0.11;
  const yStifleWorld = yHipWorld - HIND_FEMUR_LEN * Math.cos(HIND_HIP_REST_X);
  const zStifleWorld = zHipWorld - HIND_FEMUR_LEN * Math.sin(HIND_HIP_REST_X);
  const yHockWorld = yStifleWorld - HIND_GASKIN_LEN * Math.cos(HIND_HIP_REST_X + HIND_STIFLE_REST_X);
  const zHockWorld = zStifleWorld - HIND_GASKIN_LEN * Math.sin(HIND_HIP_REST_X + HIND_STIFLE_REST_X);
  const HIND_CANNON_LEN = yHockWorld - HIND_FETLOCK_Y;
  const HIND_PASTERN_TO_SOLE = HIND_FETLOCK_Y / Math.cos(Math.abs(HIND_FETLOCK_REST_X));

  // Core spine & torso bones
  const root = createBone('root', null, [0, 0, 0]);
  const pelvis = createBone('pelvis', root, [0, 1.32, -0.44]);
  const spine = createBone('spine', pelvis, [0, -0.02, 0.34]);
  const ribcage = createBone('ribcage', spine, [0, 0, 0]);
  const chest = createBone('chest', spine, [0, 0.02, 0.36]);

  // Neck & head bones
  const neckBase = createBone('neckBase', chest, [0, 0.06, 0.24]);
  const neckMid = createBone('neckMid', neckBase, [0, 0.28, 0.22]);
  const head = createBone('head', neckMid, [0, 0.28, 0.18]);
  const jaw = createBone('jaw', head, [0, -0.095, 0.015]);

  // Ears & deep-set hinged eyelids (YXZ order so animation.js +0.58 rad closes straight down!)
  const earL = createBone('earL', head, [0.056, 0.032, 0.006], [0.10, 0.24, -0.14], 'YXZ');
  const earR = createBone('earR', head, [-0.056, 0.032, 0.006], [0.10, -0.24, 0.14], 'YXZ');

  const EYE_POS_X = 0.072; // Deeper inside sculpted supraorbital socket!
  const EYE_POS_Y = -0.106;
  const EYE_POS_Z = 0.104;
  const EYE_YAW = 1.00;
  const EYELID_REST_X = -0.62;

  const eyelidL = createBone(
    'eyelidL',
    head,
    [EYE_POS_X, EYE_POS_Y, EYE_POS_Z],
    [EYELID_REST_X, EYE_YAW, 0],
    'YXZ'
  );
  const eyelidR = createBone(
    'eyelidR',
    head,
    [-EYE_POS_X, EYE_POS_Y, EYE_POS_Z],
    [EYELID_REST_X, -EYE_YAW, 0],
    'YXZ'
  );

  // Tail bones
  const tail0 = createBone('tail0', pelvis, [0, 0.115, -0.345]);
  const tail1 = createBone('tail1', tail0, [0, -0.105, -0.135]);
  const tail2 = createBone('tail2', tail1, [0, -0.220, -0.075]);
  const tail3 = createBone('tail3', tail2, [0, -0.250, -0.025]);

  Object.assign(bones, {
    root,
    pelvis,
    spine,
    ribcage,
    chest,
    neckBase,
    neckMid,
    head,
    jaw,
    earL,
    earR,
    eyelidL,
    eyelidR,
    tail0,
    tail1,
    tail2,
    tail3,
  });

  // Front leg bones
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R';
    const shoulder = createBone(`shoulder${tag}`, chest, [side * 0.165, 0.06, 0.06]);
    const upperArm = createBone(`upperArm${tag}`, shoulder, [0, -0.20, 0.19]);
    const forearm = createBone(`forearm${tag}`, upperArm, [0, -0.22, -0.17]);
    const knee = createBone(`knee${tag}`, forearm, [0, -0.430, 0]);
    const fetlock = createBone(`fetlock${tag}`, knee, [0, -0.330, 0], [FRONT_FETLOCK_REST_X, 0, 0]);
    const hoof = createBone(
      `hoof${tag}`,
      fetlock,
      [0, -FRONT_PASTERN_TO_SOLE, 0],
      [-FRONT_FETLOCK_REST_X, 0, 0]
    );

    bones[`shoulder${tag}`] = shoulder;
    bones[`upperArm${tag}`] = upperArm;
    bones[`forearm${tag}`] = forearm;
    bones[`knee${tag}`] = knee;
    bones[`fetlock${tag}`] = fetlock;
    bones[`hoof${tag}`] = hoof;
  }

  // Hind leg bones
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R';
    const hip = createBone(`hip${tag}`, pelvis, [side * 0.175, -0.02, -0.11], [HIND_HIP_REST_X, 0, 0]);
    const stifle = createBone(`stifle${tag}`, hip, [0, -HIND_FEMUR_LEN, 0], [HIND_STIFLE_REST_X, 0, 0]);
    const hock = createBone(`hock${tag}`, stifle, [0, -HIND_GASKIN_LEN, 0], [HIND_HOCK_REST_X, 0, 0]);
    const hindFetlock = createBone(
      `hindFetlock${tag}`,
      hock,
      [0, -HIND_CANNON_LEN, 0],
      [HIND_FETLOCK_REST_X, 0, 0]
    );
    const hindHoof = createBone(
      `hindHoof${tag}`,
      hindFetlock,
      [0, -HIND_PASTERN_TO_SOLE, 0],
      [-HIND_FETLOCK_REST_X, 0, 0]
    );

    bones[`hip${tag}`] = hip;
    bones[`stifle${tag}`] = stifle;
    bones[`hock${tag}`] = hock;
    bones[`hindFetlock${tag}`] = hindFetlock;
    bones[`hindHoof${tag}`] = hindHoof;
  }

  // Compute exact rest-pose world matrices and build shared THREE.Skeleton!
  root.updateMatrixWorld(true);
  const boneList = Object.values(bones);
  const boneIdx = {};
  for (let i = 0; i < boneList.length; i++) {
    boneIdx[boneList[i].name] = i;
  }
  const skeleton = new THREE.Skeleton(boneList);
  skeleton.calculateInverses();

  const identityBind = new THREE.Matrix4();
  const generousBounds = new THREE.Sphere(new THREE.Vector3(0, 1.15, 0.1), 2.5);

  function addSkinnedMesh(geometry, materialSlot, part, options = {}) {
    const {
      name = `${part}_${materialSlot}`,
      castShadow = materialSlot !== 'eyeCornea',
      receiveShadow = materialSlot !== 'eyeCornea',
    } = options;

    const mat = materials[materialSlot] || materials.coat;
    const mesh = new THREE.SkinnedMesh(geometry, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    mesh.userData.part = part;
    mesh.userData.materialSlot = materialSlot;

    root.add(mesh);
    mesh.bind(skeleton, identityBind);
    mesh.boundingSphere = generousBounds.clone();
    meshes.push(mesh);
    return mesh;
  }

  function addRigidMesh(parent, geometry, materialSlot, part, options = {}) {
    const {
      name = `${part}_${materialSlot}`,
      castShadow = materialSlot !== 'eyeCornea',
      receiveShadow = materialSlot !== 'eyeCornea',
      position = null,
      rotation = null,
      rotationOrder = 'XYZ',
    } = options;

    const mat = materials[materialSlot] || materials.coat;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.userData.part = part;
    mesh.userData.materialSlot = materialSlot;
    mesh.rotation.order = rotationOrder;

    if (position) mesh.position.set(position[0], position[1], position[2]);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);

    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }

  // --------------------------------------------------------------------------
  // 2. Unified Seam-Free Skinned Spine (Torso + Neck) & Zipper-Free Layered Mane
  // --------------------------------------------------------------------------

  const { torsoGeom, neckGeom } = buildContinuousTorsoAndNeckGeometries(boneIdx);
  addSkinnedMesh(torsoGeom, 'coat', 'body', { name: 'body_torso' });
  addSkinnedMesh(neckGeom, 'coat', 'neck', { name: 'neck_body' });

  addSkinnedMesh(buildContinuousSkinnedManeGeometry(torsoGeom, neckGeom, boneIdx), 'mane', 'neck', {
    name: 'mane_body',
  });

  // --------------------------------------------------------------------------
  // 3. Sculpted Unified Head, Flared Nostrils, Deep-Set Eyes, Ears, Blaze & Flush Forelock
  // --------------------------------------------------------------------------

  const { skullGeom, muzzleGeom, localSkullGeom } = buildUnifiedHeadGeometries(boneIdx);
  addSkinnedMesh(skullGeom, 'coat', 'head', { name: 'head_skull' });
  addSkinnedMesh(muzzleGeom, 'muzzle', 'head', { name: 'head_muzzle' });

  const nostrils = buildFlaredNostrilsGeometry();
  addRigidMesh(head, nostrils.wings, 'muzzle', 'head', { name: 'head_nostril_wings' });
  addRigidMesh(head, nostrils.cavities, 'innerDark', 'head', { name: 'head_nostril_cavities' });

  addRigidMesh(head, buildForeheadBlazeGeometry(localSkullGeom), 'marking', 'head', { name: 'head_blaze' });
  addRigidMesh(head, buildFlushForelockGeometry(localSkullGeom), 'mane', 'head', { name: 'head_forelock' });

  // Large, liquid, deep-set equine eyes wrapped tightly in dark-skinned almond orbital rims
  const eyeballGeom = createEquineEyeballGeometry(0.0285, 26, 20);
  const corneaGeom = new THREE.SphereGeometry(0.0302, 24, 18);
  const eyeRimGeom = buildOrbitalEyeRimGeometry(0.0308);
  const upperLidGeom = buildUpperEyelidGeometry(0.0315);

  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R';
    const eyePos = [side * EYE_POS_X, EYE_POS_Y, EYE_POS_Z];
    const eyeRot = [0.05, side * EYE_YAW, 0];

    addRigidMesh(head, eyeballGeom, 'eyeIris', 'head', {
      name: `eye_iris_${tag}`,
      position: eyePos,
      rotation: eyeRot,
      rotationOrder: 'YXZ',
      castShadow: false,
    });
    addRigidMesh(head, corneaGeom, 'eyeCornea', 'head', {
      name: `eye_cornea_${tag}`,
      position: eyePos,
      rotation: eyeRot,
      rotationOrder: 'YXZ',
      castShadow: false,
      receiveShadow: false,
    });
    addRigidMesh(head, eyeRimGeom, 'muzzle', 'head', {
      name: `eye_orbital_rim_${tag}`,
      position: eyePos,
      rotation: eyeRot,
      rotationOrder: 'YXZ',
    });

    const lidBone = side > 0 ? eyelidL : eyelidR;
    addRigidMesh(lidBone, upperLidGeom, 'coat', 'head', {
      name: `eye_upper_lid_${tag}`,
    });
  }

  // Hollow curved tulip-shaped equine ears with feathered dark-point ear tips
  const earLGeom = createEquineEarGeometry(1);
  addRigidMesh(earL, earLGeom.outerBase, 'coat', 'head', { name: 'ear_outer_L' });
  addRigidMesh(earL, earLGeom.outerTip, 'coatDarkPoints', 'head', { name: 'ear_outer_tip_L' });
  addRigidMesh(earL, earLGeom.inner, 'innerDark', 'head', { name: 'ear_inner_L' });

  const earRGeom = createEquineEarGeometry(-1);
  addRigidMesh(earR, earRGeom.outerBase, 'coat', 'head', { name: 'ear_outer_R' });
  addRigidMesh(earR, earRGeom.outerTip, 'coatDarkPoints', 'head', { name: 'ear_outer_tip_R' });
  addRigidMesh(earR, earRGeom.inner, 'innerDark', 'head', { name: 'ear_inner_R' });

  // --------------------------------------------------------------------------
  // 4. Seam-Free Skinned Front Legs + Ground-Locked Hooves (y = 0.000m)
  // --------------------------------------------------------------------------

  const frontHoofGeom = createEquineHoofGeometry({
    width: 0.060,
    toeLength: 0.068,
    heelLength: 0.054,
    toeHeight: 0.084,
    heelHeight: 0.044,
    coronaryShiftZ: -0.029,
    coronaryScale: 0.78,
    isHind: false,
  });

  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R';
    const hasWhiteCoronet = side > 0;
    const front = buildContinuousFrontLegGeometries(side, hasWhiteCoronet, boneIdx);

    addSkinnedMesh(front.upperCoat, 'coat', 'legs', { name: `front_leg_upper_${tag}` });
    addSkinnedMesh(front.lowerDark, 'coatDarkPoints', 'legs', { name: `front_leg_lower_${tag}` });
    if (front.flushSock) {
      addSkinnedMesh(front.flushSock, 'marking', 'legs', { name: `front_coronet_${tag}` });
    }
    addRigidMesh(bones[`fetlock${tag}`], front.tuft, 'mane', 'legs', { name: `front_fetlock_tuft_${tag}` });
    addRigidMesh(bones[`hoof${tag}`], frontHoofGeom, hasWhiteCoronet ? 'hoofLight' : 'hoof', 'legs', {
      name: `front_hoof_${tag}`,
    });
  }

  // --------------------------------------------------------------------------
  // 5. Seam-Free Skinned Hind Legs + Ground-Locked Hooves (y = 0.000m)
  // --------------------------------------------------------------------------

  const hindHoofGeom = createEquineHoofGeometry({
    width: 0.056,
    toeLength: 0.070,
    heelLength: 0.052,
    toeHeight: 0.084,
    heelHeight: 0.045,
    coronaryShiftZ: -0.032,
    coronaryScale: 0.78,
    isHind: true,
  });

  const hindGeomParams = {
    yStifle: yStifleWorld,
    zStifle: zStifleWorld,
    yHock: yHockWorld,
    zHock: zHockWorld,
  };

  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R';
    const hasWhiteCoronet = side < 0;
    const hind = buildContinuousHindLegGeometries(side, hasWhiteCoronet, boneIdx, hindGeomParams);

    addSkinnedMesh(hind.upperCoat, 'coat', 'legs', { name: `hind_leg_upper_${tag}` });
    addSkinnedMesh(hind.lowerDark, 'coatDarkPoints', 'legs', { name: `hind_leg_lower_${tag}` });
    if (hind.flushSock) {
      addSkinnedMesh(hind.flushSock, 'marking', 'legs', { name: `hind_coronet_${tag}` });
    }
    addRigidMesh(bones[`hindFetlock${tag}`], hind.tuft, 'mane', 'legs', {
      name: `hind_fetlock_tuft_${tag}`,
    });
    addRigidMesh(bones[`hindHoof${tag}`], hindHoofGeom, hasWhiteCoronet ? 'hoofLight' : 'hoof', 'legs', {
      name: `hind_hoof_${tag}`,
    });
  }

  // --------------------------------------------------------------------------
  // 6. Fuller Seam-Free Skinned Tail
  // --------------------------------------------------------------------------

  const tail = buildContinuousSkinnedTailGeometries(boneIdx);
  addSkinnedMesh(tail.dockGeom, 'coat', 'tail', { name: 'tail_dock_core' });
  addSkinnedMesh(tail.hairGeom, 'tail', 'tail', { name: 'tail_hair_body' });

  // --------------------------------------------------------------------------
  // 7. Public Rig Helpers
  // --------------------------------------------------------------------------

  function updateMaterials(newMaterials) {
    if (!newMaterials) return;
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      const slot = mesh.userData.materialSlot;
      if (slot && newMaterials[slot]) {
        mesh.material = newMaterials[slot];
      }
    }
  }

  function getHoofWorldPositions() {
    root.updateMatrixWorld(true);
    return {
      FL: bones.hoofL.getWorldPosition(new THREE.Vector3()),
      FR: bones.hoofR.getWorldPosition(new THREE.Vector3()),
      HL: bones.hindHoofL.getWorldPosition(new THREE.Vector3()),
      HR: bones.hindHoofR.getWorldPosition(new THREE.Vector3()),
    };
  }

  function resetPose() {
    for (const key in bones) {
      const b = bones[key];
      if (b.userData.restPos) b.position.copy(b.userData.restPos);
      if (b.userData.restRot) b.rotation.copy(b.userData.restRot);
    }
  }

  root.updateMatrixWorld(true);

  return {
    root,
    bones,
    meshes,
    interactables: { allMeshes: meshes },
    updateMaterials,
    getHoofWorldPositions,
    resetPose,
  };
}
