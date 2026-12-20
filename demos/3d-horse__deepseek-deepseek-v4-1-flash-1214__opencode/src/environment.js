// Golden-hour meadow arena: sky, sun, hills, grass, fence, trees, particles.
import * as THREE from 'three';
import {
  createArenaTextures,
  createGrassTexture,
  createWoodTexture,
  createSoftDotTexture,
} from './textures.js';

const SUN_DIR = new THREE.Vector3(-0.82, 0.36, 0.3).normalize();
const SKY_SUN_DIR = new THREE.Vector3(-0.78, 0.1, 0.45).normalize();
const UP = new THREE.Vector3(0, 1, 0);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------------- sky
const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const SKY_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    float sd = dot(d, uSunDir);
    float sunAmt = pow(clamp(sd * 0.5 + 0.5, 0.0, 1.0), 3.0);
    float sunNear = smoothstep(-0.1, 1.0, sd);

    // Glowing golden-hour sky: apricot & rose at the horizon, periwinkle and
    // deep dusk blue above. The gradient is compressed near the horizon so it
    // reads richly even from a low camera.
    vec3 zenith = vec3(0.045, 0.105, 0.25);
    vec3 upper = mix(vec3(0.16, 0.3, 0.55), vec3(0.38, 0.4, 0.58), sunAmt * 0.72);
    vec3 horizon = mix(vec3(0.86, 0.59, 0.58), vec3(1.0, 0.56, 0.29), sunAmt);
    vec3 col = mix(horizon, upper, smoothstep(-0.008, 0.058 + 0.025 * sunAmt, h));
    col = mix(col, zenith, smoothstep(0.032, 0.17, h));
    // afterglow hugging the horizon
    col += vec3(0.36, 0.15, 0.055) * exp(-max(h, 0.0) * 20.0) * (0.4 + 0.6 * sunNear);

    // Sun halo and disc near uSunDir
    float sd0 = clamp(sd, 0.0, 1.0);
    col += vec3(1.0, 0.52, 0.22) * pow(sd0, 22.0) * 0.4;
    col += vec3(1.0, 0.72, 0.4) * pow(sd0, 140.0) * 0.9;
    float disc = smoothstep(0.99972, 0.99988, sd);
    col += vec3(1.0, 0.86, 0.64) * disc * 5.0;

    // High, stretched clouds catching the last warm light
    float horizonGuard = smoothstep(0.004, 0.03, h);
    vec2 cp = d.xz / (max(h, 0.01) + 0.13);
    cp = cp * vec2(0.9, 1.15) + vec2(uTime * 0.004, 0.0);
    float n = fbm(cp * 0.7 + vec2(1.3, 3.7));
    n += 0.45 * fbm(cp * 1.9 - vec2(0.4, 1.1) + n * 0.8);
    float cloudBand = smoothstep(0.44, 0.76, n) * horizonGuard * (1.0 - smoothstep(0.075, 0.2, h) * 0.55);
    vec3 cloudShade = mix(vec3(0.26, 0.28, 0.44), vec3(0.72, 0.44, 0.45), sunAmt);
    vec3 cloudLit = mix(vec3(0.98, 0.66, 0.62), vec3(1.0, 0.82, 0.58), sunAmt);
    float litEdge = smoothstep(0.5, 0.8, n + 0.07 * sunNear);
    vec3 cloudCol = mix(cloudShade, cloudLit, litEdge * 0.85);
    col = mix(col, cloudCol, cloudBand * 0.74);

    // Distant atmospheric haze at the true horizon
    col = mix(col, vec3(0.86, 0.62, 0.46), smoothstep(0.026, -0.025, h));

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: SKY_SUN_DIR.clone() },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

function buildEnvironmentMap(renderer) {
  const envScene = new THREE.Scene();
  const skyMat = createSkyMaterial();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 40, 24), skyMat);
  envScene.add(sky);
  // Warm ground bounce and a bright sun card for reflections on eyes/leather.
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(110, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.3, 0.2) })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.4;
  envScene.add(ground);
  const sunCard = new THREE.Mesh(
    new THREE.SphereGeometry(7, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 9, 5) })
  );
  sunCard.position.copy(SKY_SUN_DIR).multiplyScalar(95);
  envScene.add(sunCard);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const rt = pmrem.fromScene(envScene, 0.035, 0.1, 300);
  pmrem.dispose();
  sky.geometry.dispose();
  ground.geometry.dispose();
  sunCard.geometry.dispose();
  skyMat.dispose();
  return rt.texture;
}

// ----------------------------------------------------------------- hills
function ridgeNoise(theta, seed) {
  return (
    0.5 +
    0.24 * Math.sin(theta * 3.0 + seed) +
    0.16 * Math.sin(theta * 5.2 + seed * 1.9) +
    0.1 * Math.sin(theta * 9.3 + seed * 0.7) +
    0.07 * Math.sin(theta * 17.1 + seed * 2.3) +
    0.05 * Math.sin(theta * 31.0 + seed * 3.1)
  );
}

function createHillRing({ radius, base, amp, seed, lowColor, highColor, segments = 240, peak = 0 }) {
  const positions = [];
  const colors = [];
  const indices = [];
  const low = new THREE.Color(lowColor);
  const high = new THREE.Color(highColor);
  const c = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const n = ridgeNoise(a, seed);
    let h = base + amp * Math.max(0.08, n);
    if (peak) {
      // add one or two soft mountain peaks
      const d1 = Math.atan2(Math.sin(a - 0.9), Math.cos(a - 0.9));
      const d2 = Math.atan2(Math.sin(a - 3.8), Math.cos(a - 3.8));
      h += peak * Math.exp(-(d1 * d1) / 0.035) + peak * 0.7 * Math.exp(-(d2 * d2) / 0.06);
    }
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    positions.push(x, -2.0, z);
    colors.push(low.r * 0.92, low.g * 0.92, low.b * 0.92);
    positions.push(x, h, z);
    const t = clamp01((h - base * 0.6) / (amp * 1.5 + 0.001));
    c.copy(low).lerp(high, 0.3 + 0.6 * t);
    colors.push(c.r, c.g, c.b);
    if (i < segments) {
      const k = i * 2;
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// ------------------------------------------------------------------ grass
function createGrassField(shared, grassCount = 24000) {
  const rnd = makeRng(5150);
  const geometry = new THREE.BufferGeometry();
  const hw = 1;
  const positions = new Float32Array([
    -0.016 * hw, 0, 0,
    0.016 * hw, 0, 0,
    -0.012 * hw, 0.52, 0.01,
    0.012 * hw, 0.52, 0.01,
    0.0, 1.0, 0.075,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 0.52, 1, 0.52, 0.5, 1]);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    vertexColors: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float swayA = sin(uTime * 1.35 + iPos.x * 0.55 + iPos.z * 0.42) * 0.6;
          float swayB = sin(uTime * 2.2 + iPos.x * 1.3 - iPos.z * 0.8) * 0.3;
          float bend = position.y * position.y;
          transformed.x += (swayA + swayB) * bend * 0.24;
          transformed.z += (swayA * 0.45) * bend * 0.16;
        #endif`
      );
  };
  material.customProgramCacheKey = () => 'equus-grass-v1';

  const mesh = new THREE.InstancedMesh(geometry, material, grassCount);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const inner = 7.35;
  const outer = 27.0;
  for (let i = 0; i < grassCount; i++) {
    // denser near the arena and fence, thinning into the meadow
    const t = Math.pow(rnd(), 1.35);
    // place extra tufts right at the sandy border
    const r = i < grassCount * 0.28 ? inner + rnd() * 2.8 : inner + t * (outer - inner);
    const a = rnd() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const height = (i < grassCount * 0.28 ? 0.2 + rnd() * 0.24 : 0.18 + rnd() * 0.36) * (0.85 + 0.25 * smoothstep(inner, 14, r));
    const width = 0.75 + rnd() * 0.7;
    dummy.position.set(x, 0.005, z);
    dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.25);
    dummy.scale.set(width, height, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const dry = rnd() < 0.3;
    const hue = dry ? 0.105 + rnd() * 0.035 : 0.18 + rnd() * 0.075;
    const sat = dry ? 0.36 + rnd() * 0.2 : 0.3 + rnd() * 0.24;
    const lig = dry ? 0.26 + rnd() * 0.17 : 0.18 + rnd() * 0.17;
    color.setHSL(hue, sat, lig);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function createWildflowers(shared, count = 240) {
  const rnd = makeRng(771);
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const r = 7.5 + Math.pow(rnd(), 0.9) * 9;
    const a = rnd() * Math.PI * 2;
    dummy.position.set(Math.cos(a) * r, 0.28 + rnd() * 0.34, Math.sin(a) * r);
    const s = 0.016 + rnd() * 0.02;
    dummy.scale.set(s, s * 0.6, s);
    dummy.rotation.set(rnd(), rnd() * 3, rnd());
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const pick = rnd();
    if (pick < 0.5) color.setHSL(0.125, 0.72, 0.58 + rnd() * 0.1);
    else if (pick < 0.8) color.setHSL(0.13, 0.12, 0.8 + rnd() * 0.1);
    else color.setHSL(0.76, 0.35, 0.62 + rnd() * 0.1);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// ------------------------------------------------------------------ fence
function createFence(woodTex) {
  const group = new THREE.Group();
  const R = 15.2;
  const N = 56;
  const postGeo = new THREE.BoxGeometry(0.135, 1.4, 0.135);
  const railGeo = new THREE.BoxGeometry(1, 0.105, 0.06);
  const mat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: 0xc8b6a3,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const posts = new THREE.InstancedMesh(postGeo, mat, N);
  const rails = new THREE.InstancedMesh(railGeo, mat, N * 2);
  posts.castShadow = true;
  posts.receiveShadow = true;
  rails.castShadow = true;
  rails.receiveShadow = true;
  posts.frustumCulled = false;
  rails.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const rnd = makeRng(893);
  const angles = [];
  for (let i = 0; i < N; i++) angles.push((i / N) * Math.PI * 2);
  for (let i = 0; i < N; i++) {
    const a = angles[i];
    const r = R + (rnd() - 0.5) * 0.05;
    dummy.position.set(Math.cos(a) * r, 0.69 + (rnd() - 0.5) * 0.035, Math.sin(a) * r);
    dummy.rotation.set((rnd() - 0.5) * 0.035, -a + Math.PI / 2 + rnd() * 0.2, (rnd() - 0.5) * 0.04);
    dummy.scale.set(1, 0.97 + rnd() * 0.06, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    const v = 0.82 + rnd() * 0.28;
    color.setRGB(v, v * 0.97, v * 0.92);
    posts.setColorAt(i, color);

    const a2 = angles[(i + 1) % N];
    const p1 = new THREE.Vector3(Math.cos(a) * (R - 0.075), 0, Math.sin(a) * (R - 0.075));
    const p2 = new THREE.Vector3(Math.cos(a2) * (R - 0.075), 0, Math.sin(a2) * (R - 0.075));
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const dir = p2.clone().sub(p1);
    const len = dir.length() * 1.015;
    const yaw = Math.atan2(-dir.z, dir.x);
    for (let k = 0; k < 2; k++) {
      dummy.position.set(mid.x, k === 0 ? 0.56 : 0.96, mid.z);
      dummy.rotation.set(0, yaw + (rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.02 + (k === 0 ? 0.004 : -0.004));
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(i * 2 + k, dummy.matrix);
      const v2 = 0.78 + rnd() * 0.3;
      color.setRGB(v2, v2 * 0.96, v2 * 0.91);
      rails.setColorAt(i * 2 + k, color);
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  rails.instanceMatrix.needsUpdate = true;
  if (posts.instanceColor) posts.instanceColor.needsUpdate = true;
  if (rails.instanceColor) rails.instanceColor.needsUpdate = true;
  group.add(posts, rails);
  return group;
}

// ------------------------------------------------------------------ trees
function createTrees() {
  const group = new THREE.Group();
  const rnd = makeRng(6041);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x362c23, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  const treeSpecs = [
    { a: -124, r: 40, h: 10.2, s: 1.02 },
    { a: -108, r: 47, h: 11.4, s: 1.1 },
    { a: -8, r: 36, h: 10.6, s: 1.04 },
    { a: 7, r: 31, h: 9.4, s: 0.96 },
    { a: -150, r: 37, h: 9.6, s: 1.0 },
    { a: 122, r: 33, h: 9.0, s: 0.96 },
    { a: 92, r: 38, h: 10.2, s: 1.04 },
    { a: -172, r: 42, h: 10.0, s: 1.02 },
    { a: 58, r: 36, h: 9.4, s: 1.0 },
    { a: 150, r: 42, h: 9.8, s: 1.0 },
  ];
  const palette = [
    [0x2b3a24, 0x43562f],
    [0x2f4028, 0x4a5d35],
    [0x273522, 0x3c4e2b],
    [0x33432b, 0x526238],
  ];
  const cDark = new THREE.Color();
  const cLight = new THREE.Color();
  const cMix = new THREE.Color();

  for (const spec of treeSpecs) {
    const a = (spec.a * Math.PI) / 180;
    const tree = new THREE.Group();
    tree.position.set(Math.cos(a) * spec.r, 0, Math.sin(a) * spec.r);
    tree.rotation.y = rnd() * Math.PI * 2;
    const { h: height, s: scale } = spec;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * scale, 0.36 * scale, height * 0.58, 7), trunkMat);
    trunk.position.y = height * 0.29;
    tree.add(trunk);

    // a couple of main limbs
    for (let l = 0; l < 2; l++) {
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.14 * scale, height * 0.3, 5), trunkMat);
      const la = rnd() * Math.PI * 2;
      limb.position.set(Math.cos(la) * 0.7 * scale, height * 0.55, Math.sin(la) * 0.7 * scale);
      limb.rotation.z = Math.cos(la) * 0.45;
      limb.rotation.x = -Math.sin(la) * 0.45;
      tree.add(limb);
    }

    const blobCount = 8 + Math.floor(rnd() * 3);
    const pal = palette[Math.floor(rnd() * palette.length)];
    cDark.setHex(pal[0]);
    cLight.setHex(pal[1]);
    for (let b = 0; b < blobCount; b++) {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n =
          Math.sin(vx * 4.6 + b * 1.3) * 0.09 +
          Math.sin(vy * 5.4 + b * 2.1) * 0.09 +
          Math.sin(vz * 4.9 + b * 0.7) * 0.09 +
          Math.sin((vx + vy + vz) * 9.2 + b) * 0.035;
        const s = 1 + n * 0.7;
        pos.setXYZ(i, vx * s, vy * s, vz * s);
        // baked canopy shading: warm light from above, cool darkness underneath
        const up = Math.max(0, Math.min(1, vy * 0.5 + 0.55 + n * 0.9));
        cMix.copy(cDark).lerp(cLight, up);
        colors[i * 3] = cMix.r;
        colors[i * 3 + 1] = cMix.g;
        colors[i * 3 + 2] = cMix.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const r = (1.0 + rnd() * 0.75) * scale * (height / 10);
      const blob = new THREE.Mesh(geo, leafMat);
      const ang = (b / blobCount) * Math.PI * 2 + rnd() * 0.8;
      const rad = b === 0 ? 0 : r * (0.75 + rnd() * 0.65);
      const by = height * (0.62 + rnd() * 0.25) + (b === 0 ? 0.45 * scale : 0);
      blob.position.set(Math.cos(ang) * rad, by, Math.sin(ang) * rad);
      blob.scale.set(r, r * (0.78 + rnd() * 0.22), r);
      blob.rotation.set(rnd() * 0.4, rnd() * 3, rnd() * 0.4);
      tree.add(blob);
    }
    group.add(tree);
  }
  return group;
}

// -------------------------------------------------------------- dust motes
function createMotes(softTex) {
  const rnd = makeRng(811);
  const N = 190;
  const positions = new Float32Array(N * 3);
  const base = new Float32Array(N * 3);
  const phases = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = 1.2 + Math.pow(rnd(), 0.7) * 6.0;
    const a = rnd() * Math.PI * 2;
    const x = Math.cos(a) * r - 0.4;
    const z = Math.sin(a) * r * 0.8 + 0.1;
    const y = 0.25 + Math.pow(rnd(), 0.8) * 3.4;
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    phases[i] = rnd() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    map: softTex,
    color: 0xffdcad,
    size: 0.05,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, base, phases, count: N };
}

// ------------------------------------------------------------ kicked dust
function createDustSystem(softTex) {
  const MAX = 180;
  const positions = new Float32Array(MAX * 3);
  const sizes = new Float32Array(MAX);
  const alphas = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: softTex },
      uColor: { value: new THREE.Color(0xd6b68a) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (330.0 / max(0.1, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(uColor * (0.85 + 0.3 * t.r), t.a * vAlpha);
        if (gl_FragColor.a < 0.002) discard;
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  const particles = [];
  for (let i = 0; i < MAX; i++) {
    particles.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 0.1, grow: 0.1, alpha: 0 });
  }
  let cursor = 0;
  return { points, positions, sizes, alphas, geo, particles, cursor: 0, MAX };
}

// ------------------------------------------------------------------ build
export function createEnvironment(renderer, scene) {
  const shared = { uTime: { value: 0 } };
  const group = new THREE.Group();
  group.name = 'Environment';
  scene.add(group);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const softTex = createSoftDotTexture();

  // ---- sky
  const skyMat = createSkyMaterial();
  skyMat.uniforms.uTime = shared.uTime;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 28), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  // ---- environment reflections
  const envMap = buildEnvironmentMap(renderer);
  scene.environment = envMap;
  scene.environmentIntensity = 0.62;
  scene.fog = new THREE.FogExp2(0xd9b18f, 0.017);

  // ---- lights
  const hemi = new THREE.HemisphereLight(0xbcd2f2, 0x8a6748, 0.48);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd8ae, 4.1);
  sun.position.copy(SUN_DIR).multiplyScalar(18);
  sun.target.position.set(0, 1.1, 0.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -5.2;
  sun.shadow.camera.right = 5.2;
  sun.shadow.camera.top = 5.6;
  sun.shadow.camera.bottom = -4.0;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.022;
  sun.shadow.radius = 3.0;
  scene.add(sun, sun.target);

  // cool sky bounce from the camera side keeps shadow-side detail readable
  const fill = new THREE.DirectionalLight(0xcfddf5, 0.62);
  fill.position.set(-3.5, 5.0, 9.0);
  fill.target.position.set(0, 1.25, 0.2);
  scene.add(fill, fill.target);

  // warm horizon rim from behind for separation
  const rim = new THREE.DirectionalLight(0xffc38a, 1.65);
  rim.position.set(6.5, 3.6, -7.5);
  rim.target.position.set(0, 1.35, 0.2);
  scene.add(rim, rim.target);

  // ---- distant hills (three atmospheric layers)
  const hills = new THREE.Group();
  hills.add(
    createHillRing({
      radius: 46,
      base: 0.65,
      amp: 2.0,
      seed: 1.7,
      peak: 0,
      lowColor: 0x60634f,
      highColor: 0x88876c,
    })
  );
  hills.add(
    createHillRing({
      radius: 68,
      base: 1.15,
      amp: 3.3,
      seed: 4.3,
      peak: 2.1,
      lowColor: 0x786a70,
      highColor: 0xa8928c,
    })
  );
  hills.add(
    createHillRing({
      radius: 102,
      base: 2.1,
      amp: 4.5,
      seed: 8.1,
      peak: 4.8,
      lowColor: 0x9c8ea2,
      highColor: 0xd0b6b6,
    })
  );
  group.add(hills);

  // ---- ground & arena
  const grassTex = createGrassTexture(maxAniso);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 320, 1, 1), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.012;
  ground.receiveShadow = true;
  group.add(ground);

  const arenaTex = createArenaTextures(maxAniso);
  arenaTex.map.wrapS = arenaTex.map.wrapT = THREE.ClampToEdgeWrapping;
  const arenaMat = new THREE.MeshStandardMaterial({
    map: arenaTex.map,
    normalMap: arenaTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    alphaTest: 0.015,
    envMapIntensity: 0.32,
  });
  const arena = new THREE.Mesh(new THREE.PlaneGeometry(arenaTex.worldSize, arenaTex.worldSize), arenaMat);
  arena.rotation.x = -Math.PI / 2;
  arena.position.y = 0.006;
  arena.receiveShadow = true;
  arena.renderOrder = 1;
  group.add(arena);

  // soft contact shadow under the horse
  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = blobCanvas.height = 128;
  const bctx = blobCanvas.getContext('2d');
  const bg = bctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  bg.addColorStop(0, 'rgba(20,12,6,0.85)');
  bg.addColorStop(0.45, 'rgba(20,12,6,0.42)');
  bg.addColorStop(1, 'rgba(20,12,6,0)');
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, 128, 128);
  const blobTex = new THREE.CanvasTexture(blobCanvas);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.6),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.42, depthWrite: false, color: 0x1a110a })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0, 0.018, 0.05);
  blob.renderOrder = 2;
  group.add(blob);

  // ---- grass, flowers, fence, trees
  const grass = createGrassField(shared);
  group.add(grass);
  group.add(createWildflowers(shared));

  const woodTex = createWoodTexture(4);
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  const fence = createFence(woodTex);
  group.add(fence);
  group.add(createTrees());

  // ---- floating pollen / dust motes
  const motes = createMotes(softTex);
  group.add(motes.points);

  // ---- kicked-up dust
  const dust = createDustSystem(softTex);
  group.add(dust.points);

  const clock = { emit: 0 };
  const tmpV = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camFwd = new THREE.Vector3();

  function resetDust(d) {
    d.positions[d.cursor * 3 + 1] = -50;
    d.sizes[d.cursor] = 0;
    d.alphas[d.cursor] = 0;
    d.particles[d.cursor].life = 0;
    d.cursor = (d.cursor + 1) % d.MAX;
  }
  for (let i = 0; i < dust.MAX; i++) resetDust(dust);
  dust.geo.attributes.position.needsUpdate = true;
  dust.geo.attributes.aSize.needsUpdate = true;
  dust.geo.attributes.aAlpha.needsUpdate = true;

  function spawnDust(horse, count, strength) {
    const anchors = ['HL_pastern', 'HR_pastern', 'FL_pastern', 'FR_pastern'];
    for (let k = 0; k < count; k++) {
      const i = dust.cursor;
      // bias toward hind hooves, which throw more dust
      const pick = Math.random() < 0.62 ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
      const bone = horse.boneByName[anchors[pick]];
      bone.getWorldPosition(tmpV);
      const p = dust.particles[i];
      const spread = 0.12 + Math.random() * 0.18;
      const ang = Math.random() * Math.PI * 2;
      dust.positions[i * 3] = tmpV.x + Math.cos(ang) * spread + (Math.random() - 0.5) * 0.15;
      dust.positions[i * 3 + 1] = 0.035 + Math.random() * 0.04;
      dust.positions[i * 3 + 2] = tmpV.z + Math.sin(ang) * spread - 0.05;
      p.maxLife = 0.9 + Math.random() * 0.9;
      p.life = p.maxLife;
      p.vx = (Math.random() - 0.5) * 0.7 - 0.1;
      p.vy = 0.16 + Math.random() * 0.38 * (0.5 + strength);
      p.vz = -(0.25 + Math.random() * 0.9) * (0.4 + strength);
      p.size = (0.16 + Math.random() * 0.24) * (0.65 + 0.55 * strength);
      p.grow = 0.24 + Math.random() * 0.3;
      p.alpha = (0.2 + Math.random() * 0.24) * (0.5 + 0.5 * strength);
      dust.cursor = (dust.cursor + 1) % dust.MAX;
    }
  }

  function update(dt, time, horse) {
    shared.uTime.value = time;
    scene.fog.color.setHex(0xd9b18f);

    // motes drift
    const mp = motes.points.geometry.attributes.position.array;
    for (let i = 0; i < motes.count; i++) {
      const ph = motes.phases[i];
      mp[i * 3] = motes.base[i * 3] + Math.sin(time * 0.23 + ph) * 0.45;
      mp[i * 3 + 1] = motes.base[i * 3 + 1] + Math.sin(time * 0.41 + ph * 1.7) * 0.28;
      mp[i * 3 + 2] = motes.base[i * 3 + 2] + Math.cos(time * 0.19 + ph * 0.6) * 0.4;
    }
    motes.points.geometry.attributes.position.needsUpdate = true;
    motes.points.material.opacity = 0.5 + 0.12 * Math.sin(time * 0.7);

    // dust
    if (horse) {
      const intensity = horse.animator.intensity;
      const rate = horse.gait === 'gallop' ? 125 : horse.gait === 'trot' ? 54 : horse.gait === 'walk' ? 11 : 0;
      if (rate > 0) {
        clock.emit += dt * rate * Math.min(1, 0.35 + intensity);
        const n = Math.floor(clock.emit);
        if (n > 0) {
          clock.emit -= n;
          spawnDust(horse, Math.min(n, 5), horse.gait === 'gallop' ? 1.0 : horse.gait === 'trot' ? 0.55 : 0.25);
        }
      }
    }
    for (let i = 0; i < dust.MAX; i++) {
      const p = dust.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 0.14 * dt;
        p.vx *= 1 - 1.2 * dt;
        p.vz *= 1 - 0.9 * dt;
        dust.positions[i * 3] += p.vx * dt;
        dust.positions[i * 3 + 1] += p.vy * dt;
        dust.positions[i * 3 + 2] += p.vz * dt;
        if (dust.positions[i * 3 + 1] < 0.015) dust.positions[i * 3 + 1] = 0.015;
        const t = clamp01(p.life / p.maxLife);
        dust.sizes[i] = p.size + (1 - t) * p.grow;
        dust.alphas[i] = p.alpha * Math.pow(t, 0.7) * smoothstep(0, 0.2, 1 - t) + p.alpha * Math.pow(t, 1.6) * 0.85;
        if (p.life <= 0) {
          dust.positions[i * 3 + 1] = -50;
          dust.sizes[i] = 0;
          dust.alphas[i] = 0;
        }
      }
    }
    dust.geo.attributes.position.needsUpdate = true;
    dust.geo.attributes.aSize.needsUpdate = true;
    dust.geo.attributes.aAlpha.needsUpdate = true;

    // keep sky centered on camera so direction is stable while orbiting
    if (scene.userData.camera) sky.position.copy(scene.userData.camera.position);
    // ground blotch follows horse root lightly
    blob.position.x = horse ? horse.group.position.x : 0;
    blob.position.z = horse ? horse.group.position.z + 0.05 : 0.05;
  }

  return { group, update, envMap, sunDir: SUN_DIR, sun, fill, hemi, rim, sky, arena, grass, fence, dust };
}
