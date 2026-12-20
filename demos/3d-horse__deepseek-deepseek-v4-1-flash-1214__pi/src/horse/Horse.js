// The complete interactive horse: skinned body, articulated eyes/ears/hooves,
// wind-blown mane and tail, coat system, procedural gaits and optional tack.
import * as THREE from 'three';
import { LEG, HEAD, SPINE } from './anatomy.js';
import { BONE, buildBones, computeSkinWeights } from './skin.js';
import { COATS, paintCoat } from './coats.js';
import {
  createHairTextures,
  buildManeGeometry,
  buildTailGeometry,
  createHairMaterial,
} from './hair.js';
import {
  createHoofGeometry,
  createEarGeometry,
  paintEarGeometry,
  createEyeTexture,
  createEyeAssembly,
  createEyelidAssembly,
  createNostrilAssembly,
} from './parts.js';
import { HorseAnimator, GAIT_CONFIG } from './animator.js';
import { createTack } from './tack.js';

const HEAD_REST = SPINE.head;

export class Horse {
  constructor(renderer, geometry, options = {}) {
    this.renderer = renderer;
    this.geometry = geometry;
    this.coatId = options.coat || 'bay';
    this.group = new THREE.Group();
    this.group.name = 'Horse';
    this.group.rotation.y = options.rotationY || 0;

    this.uniforms = {
      uTime: { value: 0 },
      uWind: { value: new THREE.Vector2(0.86, 0.32) },
      uGust: { value: 0 },
    };

    this._buildSkeleton();
    this._buildSkin();
    this._buildHair();
    this._buildFeatures();
    this._buildTack();

    this.animator = new HorseAnimator();
    this.animator.update(0.016, 0);

    // secondary motion state
    this.earFlick = [
      { x: 0, z: 0, vx: 0, vz: 0 },
      { x: 0, z: 0, vx: 0, vz: 0 },
    ];
    this.greetEarFlicked = false;
    this.nextEarFlick = 2.2 + Math.random() * 2.5;
    this.blink = 0;
    this.nextBlink = 2.8 + Math.random() * 3;
    this.blinking = false;
    this.time = 0;
    this.tackVisible = false;

    this.setCoat(this.coatId, true);
    this._applyPose(this.animator.current);
  }

  // ------------------------------------------------------------- skeleton
  _buildSkeleton() {
    this.bones = buildBones();
    this.boneByName = {};
    for (const b of this.bones) this.boneByName[b.name] = b;
    this.root = this.bones[BONE.root];
    this.group.add(this.root);
    this.skeleton = new THREE.Skeleton(this.bones);
    // Bind-pose inverses; root starts at the origin
    this.group.updateMatrixWorld(true);
    this.skeleton.calculateInverses();
    this.legBoneMap = {
      FL: [this.bones[BONE.FL_upper], this.bones[BONE.FL_cannon], this.bones[BONE.FL_pastern]],
      FR: [this.bones[BONE.FR_upper], this.bones[BONE.FR_cannon], this.bones[BONE.FR_pastern]],
      HL: [this.bones[BONE.HL_upper], this.bones[BONE.HL_cannon], this.bones[BONE.HL_pastern]],
      HR: [this.bones[BONE.HR_upper], this.bones[BONE.HR_cannon], this.bones[BONE.HR_pastern]],
    };
  }

  _skinnedMesh(geometry, material, { castShadow = true, receiveShadow = true } = {}) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    // Both mesh and bones live under this.group, so an identity bind matrix in
    // group space matches the skeleton's rest pose.
    mesh.bind(this.skeleton, new THREE.Matrix4());
    this.group.add(mesh);
    return mesh;
  }

  // ----------------------------------------------------------------- skin
  _buildSkin() {
    const geo = this.geometry;
    const count = geo.attributes.position.count;
    const pos = geo.attributes.position.array;
    const indices = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      computeSkinWeights(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], indices, weights, i);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));

    this.skinMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color('#c98a5e'),
      clearcoat: 0.025,
      clearcoatRoughness: 0.6,
      envMapIntensity: 0.65,
    });
    this.skinMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 vBindPos;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBindPos = position;');
      shader.fragmentShader =
        'varying vec3 vBindPos;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float furA = sin(vBindPos.x * 163.0 + sin(vBindPos.y * 83.0 + vBindPos.z * 61.0) * 2.2);
            float furB = sin(vBindPos.z * 149.0 + sin(vBindPos.y * 97.0) * 1.7 + vBindPos.x * 37.0);
            float furGrain = 0.5 + 0.5 * furA * furB;
            diffuseColor.rgb *= 0.935 + 0.11 * furGrain;`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            roughnessFactor *= 0.9 + 0.16 * furGrain;`
          );
    };
    this.skinMaterial.customProgramCacheKey = () => 'equus-skin-v1';

    this.skinMesh = this._skinnedMesh(geo, this.skinMaterial);
    this.skinMesh.name = 'skin';
  }

  // ----------------------------------------------------------------- hair
  _buildHair() {
    this.hairTextures = createHairTextures(this.renderer);
    this.maneGeometry = buildManeGeometry();
    this.tailGeometry = buildTailGeometry();

    const hairOpts = {
      map: this.hairTextures.map,
      normalMap: this.hairTextures.normalMap,
      color: COATS[this.coatId].mane,
      sheenColor: COATS[this.coatId].maneHi,
      uniforms: this.uniforms,
    };
    this.maneMaterial = createHairMaterial(hairOpts);
    this.tailMaterial = createHairMaterial({ ...hairOpts, color: COATS[this.coatId].mane });

    this.maneMesh = this._skinnedMesh(this.maneGeometry, this.maneMaterial);
    this.maneMesh.name = 'mane';
    this.tailMesh = this._skinnedMesh(this.tailGeometry, this.tailMaterial);
    this.tailMesh.name = 'tail';

    // Strand-shaped shadows for the hair cards instead of solid rectangles.
    const hairDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.hairTextures.map,
      alphaTest: 0.32,
    });
    this.maneMesh.customDepthMaterial = hairDepth;
    this.tailMesh.customDepthMaterial = hairDepth;
  }

  // ------------------------------------------------------- eyes, ears, etc.
  _buildFeatures() {
    this.eyeTexture = createEyeTexture(this.renderer);
    const headBone = this.boneByName.head;
    const attach = (obj) => {
      obj.position.set(-HEAD_REST.x, -HEAD_REST.y, -HEAD_REST.z);
      headBone.add(obj);
      return obj;
    };

    // Eyes
    this.eyeAssembly = createEyeAssembly(this.eyeTexture);
    attach(this.eyeAssembly.group);

    // Eyelids
    this.eyelidAssembly = createEyelidAssembly(COATS[this.coatId]);
    attach(this.eyelidAssembly.group);

    // Nostrils
    this.nostrilAssembly = createNostrilAssembly(COATS[this.coatId]);
    attach(this.nostrilAssembly);

    // Ears (each pivots at its base)
    this.earAssembly = new THREE.Group();
    this.earMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0,
      sheen: 0.7,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#c98a5e'),
      clearcoat: 0.03,
      envMapIntensity: 0.7,
    });
    this.ears = [];
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * HEAD.earBase.x, HEAD.earBase.y, HEAD.earBase.z);
      pivot.rotation.set(0.1, side * 0.1, side * -0.15);
      const geo = createEarGeometry(side, COATS[this.coatId]);
      const mesh = new THREE.Mesh(geo, this.earMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      this.earAssembly.add(pivot);
      this.ears.push({ side, pivot, mesh, geo });
    }
    attach(this.earAssembly);

    // Hooves parented to pastern bones
    this.hooves = [];
    const hoofMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.35,
      sheen: 0.25,
      sheenColor: new THREE.Color('#7d6b5c'),
      envMapIntensity: 0.7,
    });
    this.hoofMaterial = hoofMat;
    for (const key of ['FL', 'FR', 'HL', 'HR']) {
      const isFront = key[0] === 'F';
      const side = key[1] === 'L' ? 1 : -1;
      const L = isFront ? LEG.front : LEG.hind;
      const spec = L.hoof;
      const geo = createHoofGeometry(spec, COATS[this.coatId]);
      const mesh = new THREE.Mesh(geo, hoofMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const bone = this.boneByName[`${key}_pastern`];
      mesh.position.set(0, spec.top - L.fetlock.y, spec.z - 0.012 - L.fetlock.z);
      bone.add(mesh);
      this.hooves.push({ key, mesh, side, isFront, spec });
    }
  }

  _buildTack() {
    this.tack = createTack(this.bones, this.boneByName, {
      HEAD_REST,
      saddleBone: this.boneByName.body,
    });
    this.tack.setVisible(false);
  }

  // ------------------------------------------------------------------ coat
  setCoat(coatId, silent = false) {
    if (!COATS[coatId]) return;
    const changed = coatId !== this.coatId || silent;
    this.coatId = coatId;
    const coat = COATS[coatId];
    if (!changed) return;

    paintCoat(this.geometry, coatId);
    if (this.skinMaterial) {
      this.skinMaterial.sheenColor.setRGB(
        Math.min(1, coat.light[0] * 0.95 + 0.08),
        Math.min(1, coat.light[1] * 0.9 + 0.06),
        Math.min(1, coat.light[2] * 0.85 + 0.05)
      );
      this.skinMaterial.roughness = coatId === 'black' ? 0.42 : 0.56;
      this.skinMaterial.clearcoat = coatId === 'black' ? 0.1 : 0.025;
      this.skinMaterial.sheen = coatId === 'black' ? 0.85 : coatId === 'grey' ? 0.75 : 0.58;
      this.skinMaterial.needsUpdate = true;
    }
    if (this.earMaterial) {
      this.earMaterial.sheenColor.setRGB(
        Math.min(1, coat.light[0] * 0.95 + 0.08),
        Math.min(1, coat.light[1] * 0.9 + 0.06),
        Math.min(1, coat.light[2] * 0.85 + 0.05)
      );
    }
    if (this.ears) {
      for (const ear of this.ears) paintEarGeometry(ear.geo, coat);
    }
    if (this.maneMaterial) {
      this.maneMaterial.color.setRGB(coat.mane[0], coat.mane[1], coat.mane[2]);
      this.maneMaterial.sheenColor.setRGB(coat.maneHi[0], coat.maneHi[1], coat.maneHi[2]);
      this.tailMaterial.color.setRGB(coat.mane[0], coat.mane[1], coat.mane[2]);
      this.tailMaterial.sheenColor.setRGB(coat.maneHi[0], coat.maneHi[1], coat.maneHi[2]);
      const glow = coatId === 'palomino' ? 0.13 : coatId === 'grey' ? 0.11 : coatId === 'chestnut' ? 0.055 : 0.018;
      for (const m of [this.maneMaterial, this.tailMaterial]) {
        m.emissive.setRGB(coat.mane[0] * glow, coat.mane[1] * glow, coat.mane[2] * glow);
      }
    }
    if (this.eyelidAssembly) {
      this.eyelidAssembly.material.color.setRGB(coat.eyeRing[0], coat.eyeRing[1], coat.eyeRing[2]);
    }
    if (this.hooves) {
      for (const h of this.hooves) {
        const old = h.mesh.geometry;
        h.mesh.geometry = createHoofGeometry(h.spec, coat);
        old.dispose();
      }
    }
    if (this.tack) this.tack.setCoat?.(coat);
  }

  setTack(visible) {
    this.tackVisible = !!visible;
    this.tack.setVisible(this.tackVisible);
  }

  setGait(name) {
    return this.animator.setGait(name);
  }

  greet() {
    return this.animator.triggerGreet();
  }

  get gait() {
    return this.animator.gait;
  }

  // ---------------------------------------------------------------- update
  _applyPose(pose) {
    const B = this.boneByName;
    this.root.position.set(0, pose.rootY, pose.rootZ);
    B.body.rotation.set(pose.bodyX, pose.bodyY, pose.bodyZ);
    B.neckLower.rotation.set(pose.nLowX, pose.nLowY, pose.nLowZ);
    B.neckUpper.rotation.set(pose.nUpX, pose.nUpY, pose.nUpZ);
    B.head.rotation.set(pose.headX, pose.headY, pose.headZ);
    B.tail1.rotation.set(pose.t1X, pose.t1Y, pose.t1Z);
    B.tail2.rotation.set(pose.t2X, pose.t2Y, pose.t2Z);
    B.tail3.rotation.set(pose.t3X, pose.t3Y, pose.t3Z);
    B.tail4.rotation.set(pose.t4X, pose.t4Y, pose.t4Z);
    for (const key of ['FL', 'FR', 'HL', 'HR']) {
      const [upper, cannon, pastern] = this.legBoneMap[key];
      const p = pose.legs[key];
      upper.rotation.x = p.u;
      cannon.rotation.x = p.k;
      pastern.rotation.x = p.p;
    }
  }

  _updateSecondary(dt, time) {
    const intensity = this.animator.intensity;
    const greetActive = this.animator.gait === 'stand' && this.animator.greetAge >= 0 && this.animator.greetAge < 1.2;

    // --- ears: alert baseline, perked during greeting, lightly pinned at speed
    this.nextEarFlick -= dt;
    let triggerEars = false;
    let greetingFlick = false;
    if (this.nextEarFlick <= 0) {
      triggerEars = true;
      this.nextEarFlick = 1.8 + Math.random() * 4.2;
    }
    if (greetActive && !this.greetEarFlicked) {
      triggerEars = true;
      greetingFlick = true;
      this.greetEarFlicked = true;
    } else if (!greetActive) {
      this.greetEarFlicked = false;
    }
    if (triggerEars) {
      // one ear flicks at rest; both prick up with a quick flick when greeting
      const picks = greetingFlick ? [0, 1] : [Math.random() > 0.5 ? 0 : 1];
      for (const e of picks) {
        const dir = greetingFlick ? (e === 0 ? 1 : -1) : Math.random() > 0.5 ? 1 : -1;
        const f = this.earFlick[e];
        f.vz += dir * (greetingFlick ? 4.4 : 3.2);
        f.vx += -1.4;
      }
    }
    for (let i = 0; i < 2; i++) {
      const f = this.earFlick[i];
      // critically damped-ish spring
      f.vz -= f.z * 140 * dt + f.vz * 13 * dt;
      f.vx -= f.x * 160 * dt + f.vx * 14 * dt;
      f.z += f.vz * dt;
      f.x += f.vx * dt;
      const ear = this.ears[i];
      const side = ear.side;
      const baseX = -0.04 * intensity + (greetActive ? 0.14 : 0);
      const baseZ = side * (-0.15 + (greetActive ? -0.1 : 0));
      ear.pivot.rotation.x = 0.1 + baseX + f.x;
      ear.pivot.rotation.z = baseZ + f.z * (side > 0 ? 1 : -1) * 0.22;
      ear.pivot.rotation.y = side * 0.1;
    }

    // --- blinking
    this.nextBlink -= dt;
    if (!this.blinking && this.nextBlink <= 0) {
      this.blinking = true;
      this.blink = 0;
    }
    if (this.blinking) {
      this.blink += dt;
      const dur = 0.19;
      const u = this.blink / dur;
      const close = u < 0.45 ? Math.sin((u / 0.45) * Math.PI * 0.5) : Math.cos(((u - 0.45) / 0.55) * Math.PI * 0.5);
      const sy = 0.74 * (1 - 0.93 * Math.max(0, close));
      for (const e of this.eyeAssembly.eyes) e.eye.scale.y = sy;
      if (this.blink >= dur) {
        this.blinking = false;
        this.nextBlink = 3.2 + Math.random() * 4.2;
        for (const e of this.eyeAssembly.eyes) e.eye.scale.y = 0.74;
      }
    }

    // --- hair wind uniform
    this.uniforms.uTime.value = time;
    this.uniforms.uGust.value = intensity * 0.95 + (this.animator.gait === 'stand' ? 0.02 : 0);
    this.uniforms.uWind.value.set(0.86, 0.32);
  }

  update(dt, time) {
    this.time = time;
    const pose = this.animator.update(dt, time);
    this._applyPose(pose);
    this._updateSecondary(dt, time);
  }

  getGaitInfo() {
    return GAIT_CONFIG[this.animator.gait];
  }
}
