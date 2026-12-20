import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { generateHorseGeometry } from './horse/horseMesh.js';
import { Horse } from './horse/Horse.js';
import { COATS, COAT_ORDER } from './horse/coats.js';
import { createEnvironment } from './environment.js';

const params = new URLSearchParams(location.search);
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

// ------------------------------------------------------------------ renderer
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
  stencil: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// --------------------------------------------------------------------- scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 420);
scene.userData.camera = camera;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.65;
controls.minDistance = 3.2;
controls.maxDistance = 9.0;
controls.minPolarAngle = 0.95;
controls.maxPolarAngle = 1.53;
controls.autoRotateSpeed = 0.52;
controls.enabled = false; // enabled once the scene is ready

// ---------------------------------------------------------------- post stack
const composerTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 4,
});
const composer = new EffectComposer(renderer, composerTarget);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.26, 0.62, 0.86);
composer.addPass(bloom);
const outputPass = new OutputPass();
composer.addPass(outputPass);
composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
composer.setSize(window.innerWidth, window.innerHeight);

// ------------------------------------------------------------------ framing
function computeFraming() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  const dirBase = new THREE.Vector3(-4.35, 0.92, 5.2).normalize();
  if (h < 540 && aspect > 1.45) {
    // landscape phones: keep the horse framed in the strip between title and docks
    const dir = new THREE.Vector3(-4.35, 0.96, 5.2).normalize();
    return { fov: 32, dir, dist: 7.0, target: new THREE.Vector3(0.02, 0.82, 0.32), minDist: 3.1, maxDist: 9.2 };
  }
  if (aspect < 0.82) {
    // portrait / tablet: wider lens, camera pulled back, subject lifted above the dock
    const fov = aspect < 0.58 ? 44 : 41;
    const dist = Math.min(9.7, 7.95 * Math.pow(0.65 / aspect, 0.45));
    const target = new THREE.Vector3(0.02, aspect < 0.58 ? 0.84 : 0.92, 0.3);
    return { fov, dir: dirBase, dist, target, minDist: 4.0, maxDist: 11.2 };
  }
  if (aspect < 1.25) {
    return { fov: 33, dir: dirBase, dist: 7.75, target: new THREE.Vector3(0.02, 1.18, 0.33), minDist: 3.1, maxDist: 9.6 };
  }
  const distScale = aspect > 1.9 ? 0.94 : 1.0;
  return { fov: 30, dir: dirBase, dist: 6.95 * distScale, target: new THREE.Vector3(0.02, 1.22, 0.32), minDist: 3.1, maxDist: 9.2 };
}

function defaultCameraPose() {
  const f = computeFraming();
  const pos = f.target.clone().addScaledVector(f.dir, f.dist);
  return { pos, target: f.target.clone(), fov: f.fov };
}

let cameraDirty = false;
let cameraTween = null;

function applyFraming() {
  const f = computeFraming();
  const pose = defaultCameraPose();
  camera.fov = pose.fov;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  camera.position.copy(pose.pos);
  controls.target.copy(pose.target);
  controls.minDistance = f.minDist;
  controls.maxDistance = f.maxDist;
  controls.minPolarAngle = f.target.y < 0.95 ? 1.02 : 0.95;
  controls.maxPolarAngle = 1.53;
  controls.update();
  cameraDirty = false;
}

const app = {
  ready: false,
  horse: null,
  env: null,
  state: {
    gait: 'stand',
    coat: 'bay',
    tack: false,
    autoRotate: false,
    greetBusy: false,
  },
  freezeTime: params.get('freeze') === '1' ? 0 : null,
  time: 0,
};

// ------------------------------------------------------------------ helpers
let toastTimer = 0;
function showToast(text, duration = 2400) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), duration);
}

function setLoader(text, pct) {
  const status = document.getElementById('loader-status');
  const fill = document.getElementById('loader-fill');
  if (status) status.textContent = text;
  if (fill) fill.style.width = `${pct}%`;
}

const GAIT_READOUT = {
  stand: 'Standing at ease',
  walk: 'Walking out',
  trot: 'Trotting',
  gallop: 'At full gallop',
};

function syncGaitUI(gait) {
  document.querySelectorAll('.gait-btn').forEach((btn) => {
    const on = btn.dataset.gait === gait;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const ro = document.getElementById('gait-readout');
  if (ro) ro.textContent = GAIT_READOUT[gait] || GAIT_READOUT.stand;
}

function syncCoatUI(coatId) {
  const coat = COATS[coatId] || COATS.bay;
  document.querySelectorAll('.swatch').forEach((btn) => {
    const on = btn.dataset.coat === coatId;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const name = document.getElementById('coat-name');
  const note = document.getElementById('coat-note');
  if (name) name.textContent = coat.name;
  if (note) note.textContent = coat.note;
}

function syncTackUI() {
  const btn = document.getElementById('btn-tack');
  if (!btn) return;
  btn.setAttribute('aria-pressed', app.state.tack ? 'true' : 'false');
}

function syncRotateUI() {
  const btn = document.getElementById('btn-rotate');
  if (!btn) return;
  btn.setAttribute('aria-pressed', app.state.autoRotate ? 'true' : 'false');
}

function setGait(gait, opts = {}) {
  if (!app.horse) return;
  const changed = app.horse.setGait(gait);
  app.state.gait = app.horse.gait;
  syncGaitUI(app.state.gait);
  if (changed && opts.toast) showToast(opts.toast);
}

function setCoat(coatId, opts = {}) {
  if (!app.horse || !COATS[coatId]) return;
  if (coatId === app.state.coat) return;
  app.state.coat = coatId;
  app.horse.setCoat(coatId);
  syncCoatUI(coatId);
  if (opts.toast) showToast(opts.toast);
}

function toggleTack(force) {
  if (!app.horse) return;
  const next = typeof force === 'boolean' ? force : !app.state.tack;
  if (next === app.state.tack) return;
  app.state.tack = next;
  app.horse.setTack(next);
  syncTackUI();
  showToast(next ? 'Saddled in hand-stitched leather.' : 'Tack removed — coat and conformation in full view.');
}

function toggleAutoRotate(force) {
  if (!app.horse) return;
  const next = typeof force === 'boolean' ? force : !app.state.autoRotate;
  app.state.autoRotate = next;
  controls.autoRotate = next;
  syncRotateUI();
  if (next) cameraDirty = true;
  showToast(next ? 'Turntable on — he turns in the evening light.' : 'Turntable off.');
}

function resetView() {
  if (!app.horse) return;
  const pose = defaultCameraPose();
  cameraTween = {
    t: 0,
    dur: 1.0,
    fromPos: camera.position.clone(),
    toPos: pose.pos,
    fromTarget: controls.target.clone(),
    toTarget: pose.target,
  };
  controls.enabled = false;
}

function greet(opts = {}) {
  if (!app.horse) return;
  if (app.state.greetBusy) return;
  if (app.horse.gait !== 'stand') {
    app.state.greetBusy = true;
    setGait('stand');
    showToast('He slows to a stand and turns an ear toward you…', 1900);
    setTimeout(() => {
      app.horse.greet();
      app.state.greetBusy = false;
    }, 620);
    return;
  }
  app.horse.greet();
  app.state.greetBusy = true;
  showToast(opts.toast || 'He lifts his head and tosses his mane — hello.');
  setTimeout(() => {
    app.state.greetBusy = false;
  }, 950);
}

// --------------------------------------------------------------- pointer ray
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointerDown = null;

function pickHorse(clientX, clientY) {
  if (!app.horse) return false;
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([app.horse.skinMesh, app.horse.maneMesh, app.horse.tailMesh], false);
  return hits.length > 0 && hits[0].distance < 24;
}

function bindPointer() {
  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    canvas.classList.add('is-dragging');
  });
  const end = (e) => {
    canvas.classList.remove('is-dragging');
    if (!pointerDown || e.pointerId !== pointerDown.id) return;
    const dx = e.clientX - pointerDown.x;
    const dy = e.clientY - pointerDown.y;
    const dt = performance.now() - pointerDown.t;
    pointerDown = null;
    if (e.type === 'pointerup' && Math.hypot(dx, dy) < 6 && dt < 500) {
      try {
        if (pickHorse(e.clientX, e.clientY)) greet();
      } catch (err) {
        console.warn('pick failed', err);
      }
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  controls.addEventListener('start', () => {
    cameraDirty = true;
    if (cameraTween) {
      cameraTween = null;
      controls.enabled = true;
    }
  });
}

// ----------------------------------------------------------------------- UI
function bindUI() {
  document.querySelectorAll('.gait-btn').forEach((btn) => {
    btn.addEventListener('click', () => setGait(btn.dataset.gait));
  });
  document.querySelectorAll('.swatch').forEach((btn) => {
    btn.addEventListener('click', () => setCoat(btn.dataset.coat));
  });
  document.getElementById('btn-tack')?.addEventListener('click', () => toggleTack());
  document.getElementById('btn-rotate')?.addEventListener('click', () => toggleAutoRotate());
  document.getElementById('btn-reset')?.addEventListener('click', resetView);
  document.getElementById('btn-greet')?.addEventListener('click', () => greet());

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    const onButton = tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA';
    const key = e.key.toLowerCase();
    if (key === '1') setGait('stand', { toast: 'Standing at ease.' });
    else if (key === '2') setGait('walk', { toast: 'Walking — four beats, one easy rhythm.' });
    else if (key === '3') setGait('trot', { toast: 'Trotting — diagonal pairs in springy rhythm.' });
    else if (key === '4') setGait('gallop', { toast: 'Galloping — full stretch and flying hooves.' });
    else if (key === 'c') {
      const idx = COAT_ORDER.indexOf(app.state.coat);
      const next = COAT_ORDER[(idx + 1) % COAT_ORDER.length];
      setCoat(next, { toast: `${COATS[next].name} — ${COATS[next].note.toLowerCase()}.` });
    } else if (key === 't') toggleTack();
    else if (key === 'a') toggleAutoRotate();
    else if (key === 'r') {
      resetView();
      showToast('View reset.');
    } else if (e.key === ' ' && !onButton) {
      e.preventDefault();
      greet();
    }
  });

  window.addEventListener('resize', () => onResize());
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => onResize());
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  const f = computeFraming();
  camera.fov = f.fov;
  camera.updateProjectionMatrix();
  controls.minDistance = f.minDist;
  controls.maxDistance = f.maxDist;
  if (!cameraDirty && app.ready) {
    const pose = defaultCameraPose();
    camera.position.copy(pose.pos);
    controls.target.copy(pose.target);
    controls.update();
  }
}

// --------------------------------------------------------------------- boot
async function init() {
  bindUI();
  bindPointer();
  applyFraming();

  setLoader('Painting the evening light', 10);
  await nextFrame();
  app.env = createEnvironment(renderer, scene);
  setLoader('Painting the evening light', 30);

  await nextFrame();
  setLoader('Sculpting anatomy from muscle and bone', 42);
  await nextFrame();
  const coarse = window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 700;
  const resolution = coarse ? 132 : 156;
  const geometry = generateHorseGeometry(resolution, (p) => {
    setLoader('Sculpting anatomy', 42 + Math.round(p * 28));
  });
  await nextFrame();

  setLoader('Weaving mane, tail and coat', 76);
  await nextFrame();
  const horse = new Horse(renderer, geometry);
  horse.setCoat(params.get('coat') && COATS[params.get('coat')] ? params.get('coat') : 'bay');
  app.state.coat = horse.coatId;
  scene.add(horse.group);
  app.horse = horse;

  if (params.get('tack') === '1') {
    app.state.tack = true;
    horse.setTack(true);
  }
  const qGait = params.get('gait');
  if (qGait && ['stand', 'walk', 'trot', 'gallop'].includes(qGait)) {
    if (qGait !== 'stand') {
      // pre-warm the gait transition so deep links open mid-stride
      horse.setGait(qGait);
      app.state.gait = qGait;
      for (let i = 0; i < 70; i++) horse.update(1 / 60, i / 60);
    }
  }
  app.state.gait = horse.gait;
  syncGaitUI(app.state.gait);
  syncCoatUI(app.state.coat);
  syncTackUI();
  syncRotateUI();

  setLoader('Letting him breathe', 90);
  await nextFrame();
  app.env.update(0.016, 0, horse);
  camera.updateMatrixWorld(true);
  if ('compileAsync' in renderer) {
    try {
      await renderer.compileAsync(scene, camera);
    } catch (e) {
      /* fall through to a regular first frame */
    }
  }
  composer.render();
  await nextFrame();
  composer.render();

  setLoader('Ready', 100);
  app.ready = true;
  controls.enabled = true;

  // fade loader and start the loop
  const loader = document.getElementById('loader');
  await new Promise((r) => setTimeout(r, 180));
  loader?.classList.add('is-hidden');
  setTimeout(() => {
    if (loader) loader.style.display = 'none';
  }, 1100);

  // debug / automation hooks
  window.__app = {
    THREE,
    scene,
    camera,
    renderer,
    composer,
    controls,
    env: app.env,
    horse,
    state: app.state,
    bloom,
    setGait,
    setCoat,
    toggleTack,
    toggleAutoRotate,
    resetView,
    greet,
    applyFraming,
    defaultCameraPose,
    showToast,
  };

  lastTime = performance.now();
  requestAnimationFrame(animate);
}

// --------------------------------------------------------------------- loop
let lastTime = performance.now();
let frames = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!app.ready) return;

  const dt = app.freezeTime !== null ? 0 : rawDt;
  app.time += dt;

  // camera reset tween
  if (cameraTween) {
    cameraTween.t = Math.min(1, cameraTween.t + rawDt / cameraTween.dur);
    const t = cameraTween.t;
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, e);
    controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, e);
    if (t >= 1) {
      cameraTween = null;
      cameraDirty = false;
      controls.enabled = true;
    }
  }

  app.horse.update(dt, app.time);
  app.env.update(Math.max(dt, 0.0001), app.time, app.horse);

  if (controls.enabled) controls.update(rawDt);
  composer.render();
  frames++;
}

// expose a small non-blocking boot error surface
window.addEventListener('error', (e) => {
  const status = document.getElementById('loader-status');
  if (status && !app.ready) status.textContent = 'The evening light failed to settle — please reload.';
  console.error(e.error || e.message);
});

init().catch((err) => {
  console.error(err);
  setLoader('Something interrupted the rendering — please reload', 100);
});
