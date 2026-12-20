import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import './ui/styles.css';
import {
  GAITS,
  COATS,
  LIGHTING_PRESETS,
  CAMERA_PRESETS,
  DEFAULT_STATE,
} from './types.js';
import { COAT_PRESETS, createHorseMaterials, disposeHorseMaterials } from './horse/materials.js';
import { createHorseRig } from './horse/anatomy.js';
import { createHorseAnimator } from './horse/animation.js';
import { createEnvironment } from './scene/environment.js';
import { createHorseUI } from './ui/controls.js';

const CAMERA_VIEWS = {
  hero: {
    position: new THREE.Vector3(3.75, 1.74, 3.36),
    target: new THREE.Vector3(0.0, 1.26, 0.08),
  },
  side: {
    position: new THREE.Vector3(4.95, 1.5, 0.05),
    target: new THREE.Vector3(0.0, 1.26, 0.05),
  },
  head: {
    position: new THREE.Vector3(1.2, 1.68, 2.25),
    target: new THREE.Vector3(0.0, 1.56, 0.96),
  },
  rear: {
    position: new THREE.Vector3(-2.95, 1.54, -3.0),
    target: new THREE.Vector3(0.0, 1.12, -0.12),
  },
};

function init() {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount container.');
  }

  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cursor = 'grab';
  container.appendChild(renderer.domElement);

  // --- Scene & Camera ---
  const scene = new THREE.Scene();

  const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 220);
  camera.position.copy(CAMERA_VIEWS.hero.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minDistance = 1.5;
  controls.maxDistance = 9.5;
  controls.autoRotate = DEFAULT_STATE.autoOrbit;
  controls.autoRotateSpeed = 0.85;
  controls.target.copy(CAMERA_VIEWS.hero.target);
  controls.update();

  // --- App State ---
  const state = { ...DEFAULT_STATE };

  // --- Environment ---
  const environment = createEnvironment(scene, renderer);
  environment.setLighting(state.lighting);

  // --- Horse Materials, Rig & Animator ---
  let activeMaterials = createHorseMaterials(state.coat);
  const rig = createHorseRig(activeMaterials);
  scene.add(rig.root);

  const animator = createHorseAnimator(rig);
  animator.setGait(state.gait);

  // --- Smooth Camera Preset Transitions (interruptible on user drag) ---
  const cameraTransition = {
    active: false,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  };

  controls.addEventListener('start', () => {
    cameraTransition.active = false;
    renderer.domElement.style.cursor = 'grabbing';
    if (state.cameraPreset !== null) {
      state.cameraPreset = null;
      syncUI({ cameraPreset: null });
    }
  });

  controls.addEventListener('end', () => {
    renderer.domElement.style.cursor = isHoveringHorse ? 'pointer' : 'grab';
  });

  // --- State Mutators ---
  let ui = null;

  function syncUI(partial) {
    if (ui && typeof ui.updateState === 'function') {
      ui.updateState(partial);
    }
  }

  function setGait(gait) {
    if (!GAITS.includes(gait)) return;
    state.gait = gait;
    animator.setGait(gait);
    syncUI({ gait });
  }

  function triggerAction(action) {
    if (!action) return;
    animator.triggerAction(action);
  }

  function setSpeed(speed) {
    const clamped = Math.max(0.25, Math.min(2.0, Number(speed) || 1.0));
    state.speed = clamped;
    syncUI({ speed: clamped });
  }

  function setPaused(paused) {
    const next = Boolean(paused);
    state.paused = next;
    syncUI({ paused: next });
  }

  function togglePaused() {
    setPaused(!state.paused);
  }

  function setCoat(coatId) {
    if (!COATS.includes(coatId)) return;
    if (coatId === state.coat) return;
    const prevMaterials = activeMaterials;
    const nextMaterials = createHorseMaterials(coatId);
    rig.updateMaterials(nextMaterials);
    activeMaterials = nextMaterials;
    disposeHorseMaterials(prevMaterials);
    state.coat = coatId;
    syncUI({ coat: coatId });
  }

  function setLighting(preset) {
    if (!LIGHTING_PRESETS.includes(preset)) return;
    state.lighting = preset;
    environment.setLighting(preset);
    syncUI({ lighting: preset });
  }

  function setCameraPreset(preset, instant = false) {
    if (!CAMERA_PRESETS.includes(preset)) return;
    const view = CAMERA_VIEWS[preset];
    if (!view) return;
    state.cameraPreset = preset;

    if (instant) {
      cameraTransition.active = false;
      camera.position.copy(view.position);
      controls.target.copy(view.target);
      controls.update();
    } else {
      cameraTransition.position.copy(view.position);
      cameraTransition.target.copy(view.target);
      cameraTransition.active = true;
    }
    syncUI({ cameraPreset: preset });
  }

  function setAutoOrbit(enabled) {
    const next = Boolean(enabled);
    state.autoOrbit = next;
    controls.autoRotate = next;
    syncUI({ autoOrbit: next });
  }

  function setLookAt(enabled) {
    const next = Boolean(enabled);
    state.lookAt = next;
    if (!next) {
      animator.setLookTarget(null);
    }
    syncUI({ lookAt: next });
  }

  // --- UI Overlay ---
  ui = createHorseUI(
    container,
    {
      onGaitChange: (gait) => setGait(gait),
      onAction: (action) => triggerAction(action),
      onSpeedChange: (speed) => setSpeed(speed),
      onPauseToggle: (paused) => {
        if (typeof paused === 'boolean') {
          setPaused(paused);
        } else {
          togglePaused();
        }
      },
      onCoatChange: (coat) => setCoat(coat),
      onLightingChange: (preset) => setLighting(preset),
      onCameraPreset: (preset) => setCameraPreset(preset, false),
      onAutoOrbitToggle: (enabled) => {
        if (typeof enabled === 'boolean') {
          setAutoOrbit(enabled);
        } else {
          setAutoOrbit(!state.autoOrbit);
        }
      },
      onLookAtToggle: (enabled) => {
        if (typeof enabled === 'boolean') {
          setLookAt(enabled);
        } else {
          setLookAt(!state.lookAt);
        }
      },
    },
    { ...state, coatPresets: COAT_PRESETS }
  );

  // --- Raycasting Interaction (Hover Look-At & Click Reactions) ---
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const lookPlane = new THREE.Plane();
  const lookPlaneAnchor = new THREE.Vector3(0, 1.48, 0.95);
  const cameraForward = new THREE.Vector3();
  const lookTargetVec = new THREE.Vector3();
  const smoothedLookTarget = new THREE.Vector3(0, 1.5, 2.2);
  let hasLookTarget = false;
  let isHoveringHorse = false;
  let pointerDownPos = null;
  let lastHoverCheckTime = 0;

  function getInteractableMeshes() {
    if (rig.interactables && Array.isArray(rig.interactables.allMeshes) && rig.interactables.allMeshes.length > 0) {
      return rig.interactables.allMeshes;
    }
    return [rig.root];
  }

  function resolvePartName(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && typeof cur.userData.part === 'string') {
        return cur.userData.part;
      }
      if (cur === rig.root) break;
      cur = cur.parent;
    }
    return 'body';
  }

  function updatePointerNDC(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  }

  function onPointerMove(event) {
    if (event.target !== renderer.domElement) {
      if (isHoveringHorse) {
        isHoveringHorse = false;
        renderer.domElement.style.cursor = 'grab';
      }
      return;
    }
    if (!updatePointerNDC(event)) return;

    raycaster.setFromCamera(pointerNDC, camera);

    // Subtle pointer-following look-at target in front of the horse
    if (state.lookAt) {
      camera.getWorldDirection(cameraForward);
      lookPlane.setFromNormalAndCoplanarPoint(cameraForward, lookPlaneAnchor);
      if (raycaster.ray.intersectPlane(lookPlane, lookTargetVec)) {
        // Gently project slightly forward so head always tracks comfortably
        lookTargetVec.x = THREE.MathUtils.clamp(lookTargetVec.x, -2.6, 2.6);
        lookTargetVec.y = THREE.MathUtils.clamp(lookTargetVec.y, 0.55, 2.65);
        lookTargetVec.z = THREE.MathUtils.clamp(Math.max(lookTargetVec.z, 1.35), 1.35, 4.2);
        if (!hasLookTarget) {
          smoothedLookTarget.copy(lookTargetVec);
          hasLookTarget = true;
        }
      }
    }

    // Throttled hover raycast for pointer feedback
    const now = performance.now();
    if (now - lastHoverCheckTime > 40) {
      lastHoverCheckTime = now;
      const hits = raycaster.intersectObjects(getInteractableMeshes(), true);
      isHoveringHorse = hits.length > 0;
      if (!pointerDownPos) {
        renderer.domElement.style.cursor = isHoveringHorse ? 'pointer' : 'grab';
      }
    }
  }

  function onPointerDown(event) {
    if (event.target !== renderer.domElement) return;
    if (event.button !== 0) return;
    pointerDownPos = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event) {
    if (!pointerDownPos) return;
    const dx = event.clientX - pointerDownPos.x;
    const dy = event.clientY - pointerDownPos.y;
    pointerDownPos = null;

    // Distinguish click from orbit drag
    if (Math.hypot(dx, dy) > 6 || event.target !== renderer.domElement) return;
    if (!updatePointerNDC(event)) return;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(getInteractableMeshes(), true);
    if (hits.length > 0) {
      const part = resolvePartName(hits[0].object);
      if (part === 'head' || part === 'neck') {
        animator.triggerAction('reactHead');
      } else {
        animator.triggerAction('reactBody');
      }
    }
  }

  function onPointerLeave() {
    hasLookTarget = false;
    isHoveringHorse = false;
    pointerDownPos = null;
    renderer.domElement.style.cursor = 'grab';
    animator.setLookTarget(null);
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointerleave', onPointerLeave);

  // --- Keyboard Shortcuts ---
  function onKeyDown(event) {
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.code === 'Space') {
      event.preventDefault();
      togglePaused();
      return;
    }

    if (event.key >= '1' && event.key <= '5') {
      const idx = Number(event.key) - 1;
      if (GAITS[idx]) {
        setGait(GAITS[idx]);
      }
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      triggerAction('rear');
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // --- Window Resize ---
  function onResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  // --- Read-Only Debug & Inspection Hook ---
  window.__HORSE_APP__ = Object.freeze({
    setGait,
    triggerAction,
    setCoat,
    setLighting,
    setCameraPreset,
    setPaused,
    setSpeed,
    setAutoOrbit,
    setLookAt,
    getState() {
      const animState = typeof animator.getState === 'function' ? animator.getState() : null;
      return {
        ...state,
        animator: animState,
      };
    },
    getHoofWorldPositions() {
      rig.root.updateMatrixWorld(true);
      return typeof rig.getHoofWorldPositions === 'function' ? rig.getHoofWorldPositions() : null;
    },
    rig,
  });

  // --- Main Render Loop ---
  let lastFrameTime = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let rafId = 0;

  function animate(now) {
    rafId = window.requestAnimationFrame(animate);

    const rawDt = (now - lastFrameTime) * 0.001;
    lastFrameTime = now;
    const dt = Math.max(0.0001, Math.min(rawDt, 0.05));

    // Smooth pointer look-at update
    if (state.lookAt && hasLookTarget) {
      const lookAlpha = 1 - Math.exp(-8.5 * dt);
      smoothedLookTarget.lerp(lookTargetVec, lookAlpha);
      animator.setLookTarget(smoothedLookTarget);
    }

    // Update horse animation
    const animResult = animator.update(dt, {
      paused: state.paused,
      speed: state.speed,
    }) || {};

    const groundSpeed = !state.paused && Number.isFinite(animResult.groundSpeed)
      ? animResult.groundSpeed
      : 0;

    if (!state.paused && Array.isArray(animResult.dustEvents)) {
      for (const evt of animResult.dustEvents) {
        if (evt && evt.position) {
          environment.spawnDust(evt.position, evt.intensity);
        }
      }
    }

    // Update scrolling meadow, grass sway, fence, clouds & hoof dust
    environment.update(state.paused ? 0 : dt, groundSpeed);

    // Smooth damped camera preset transition
    if (cameraTransition.active) {
      const camAlpha = 1 - Math.exp(-8.0 * dt);
      camera.position.lerp(cameraTransition.position, camAlpha);
      controls.target.lerp(cameraTransition.target, camAlpha);

      if (
        camera.position.distanceToSquared(cameraTransition.position) < 0.00008 &&
        controls.target.distanceToSquared(cameraTransition.target) < 0.00008
      ) {
        camera.position.copy(cameraTransition.position);
        controls.target.copy(cameraTransition.target);
        cameraTransition.active = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);

    // Rolling FPS telemetry
    fpsAccum += rawDt;
    fpsFrames++;
    if (fpsAccum >= 0.4) {
      const fps = Math.round(fpsFrames / fpsAccum);
      if (ui && typeof ui.setFps === 'function') {
        ui.setFps(fps);
      }
      fpsAccum = 0;
      fpsFrames = 0;
    }
  }

  rafId = window.requestAnimationFrame(animate);

  // Clean teardown on page unload
  window.addEventListener('beforeunload', () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('pointerup', onPointerUp);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
    controls.dispose();
    environment.dispose();
    disposeHorseMaterials(activeMaterials);
    if (ui && typeof ui.dispose === 'function') {
      ui.dispose();
    }
    renderer.dispose();
  });
}

init();
