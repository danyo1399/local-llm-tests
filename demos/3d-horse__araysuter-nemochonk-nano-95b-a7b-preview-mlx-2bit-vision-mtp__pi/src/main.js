import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const stage = document.querySelector('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor('#e8e3da');
renderer.setClearAlpha(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.setAttribute('aria-label', 'Interactive 3D horse');
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e8e3da');

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(5.4, 3.1, 7.4);
camera.lookAt(0, 1.45, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.45, 0);
controls.minDistance = 4.2;
controls.maxDistance = 15;
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.saveState();
controls.update();

scene.add(new THREE.HemisphereLight('#fff4e6', '#5a4636', 1.5));
scene.add(new THREE.AmbientLight('#fff8ec', 0.45));

const keyLight = new THREE.DirectionalLight('#fff1dd', 2.4);
keyLight.position.set(4, 8, 6);
keyLight.lookAt(0, 1, 0);
keyLight.castShadow = true;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#d7e4df', 1.1);
fillLight.position.set(-5, 4, -6);
fillLight.lookAt(0, 1, 0);
scene.add(fillLight);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: '#d4cec3', roughness: 1 })
);
ground.position.set(0, -0.12, 0);
ground.rotation.set(-Math.PI / 2, 0, 0);
ground.receiveShadow = true;
scene.add(ground);

const platform = new THREE.Mesh(
  new THREE.CylinderGeometry(3.4, 3.4, 0.18, 64),
  new THREE.MeshStandardMaterial({ color: '#c9c2b7', roughness: 0.9 })
);
platform.position.set(0, -0.09, 0);
platform.receiveShadow = true;
platform.castShadow = true;
scene.add(platform);

const coat = new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.72 });
const darkCoat = new THREE.MeshStandardMaterial({ color: '#4c3528', roughness: 0.82 });
const hoofMaterial = new THREE.MeshStandardMaterial({ color: '#2f2c28', roughness: 0.9 });

function prepare(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ellipsoid(material, sx, sy, sz, x, y, z, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, 0, rz);
  return prepare(mesh);
}

function cylinder(material, top, bottom, height, x, y, z, rz = 0) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(top, bottom, height, 24),
    material
  );
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, 0, rz);
  return prepare(mesh);
}

function cone(material, radius, height, x, y, z, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 18), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, 0, rz);
  return prepare(mesh);
}

function createLeg(x, z) {
  const leg = new THREE.Group();
  leg.position.set(x, 0, z);
  leg.add(cylinder(coat, 0.18, 0.13, 1.15, 0, 0.85, 0));
  leg.add(cylinder(coat, 0.13, 0.1, 0.65, 0, 0.38, 0));
  leg.add(ellipsoid(hoofMaterial, 0.24, 0.1, 0.2, 0, 0.1, 0));
  return leg;
}

function createHorse() {
  const horse = new THREE.Group();

  horse.add(ellipsoid(coat, 1.25, 0.68, 0.58, 0, 1.75, 0));
  horse.add(ellipsoid(coat, 0.72, 0.78, 0.66, -0.65, 1.72, 0));
  horse.add(ellipsoid(coat, 0.78, 0.82, 0.68, 0.65, 1.72, 0));

  horse.add(ellipsoid(coat, 0.48, 0.8, 0.42, -1.15, 2.3, 0, 0.25));
  horse.add(ellipsoid(coat, 0.52, 0.62, 0.42, -1.55, 2.55, 0));
  horse.add(ellipsoid(darkCoat, 0.42, 0.32, 0.34, -1.95, 2.25, 0));

  for (const side of [-1, 1]) {
    horse.add(ellipsoid(darkCoat, 0.075, 0.075, 0.075, -1.58, 2.7, side * 0.37));
    horse.add(ellipsoid(darkCoat, 0.055, 0.04, 0.04, -2.18, 2.22, side * 0.14));
    horse.add(cone(darkCoat, 0.11, 0.42, -1.45, 3.22, side * 0.18, -0.08));
  }

  for (let i = 0; i < 6; i += 1) {
    horse.add(cone(darkCoat, 0.07, 0.28, -0.9 + i * 0.36, 2.52, 0, -0.12));
  }

  const legs = [
    createLeg(-0.82, -0.38),
    createLeg(-0.82, 0.38),
    createLeg(0.82, -0.38),
    createLeg(0.82, 0.38)
  ];
  for (const leg of legs) horse.add(leg);

  const tail = new THREE.Group();
  tail.position.set(1.48, 1.55, 0);
  tail.add(ellipsoid(darkCoat, 0.32, 0.72, 0.24, 0, 0, 0, -0.42));
  for (let i = 0; i < 5; i += 1) {
    tail.add(cylinder(darkCoat, 0.025, 0.025, 0.95, -0.11 + i * 0.055, -0.3, 0, -0.42));
  }
  horse.add(tail);

  return { horse, legs, tail };
}

const { horse, legs, tail } = createHorse();
scene.add(horse);

let walking = false;
const gaitButton = document.querySelector('#gait');
gaitButton.addEventListener('click', () => {
  walking = !walking;
  gaitButton.setAttribute('aria-pressed', String(walking));
  gaitButton.textContent = walking ? 'Let it rest' : 'Let it walk';
});

const swatches = [...document.querySelectorAll('.swatch')];
for (const button of swatches) {
  button.addEventListener('click', () => {
    coat.color.set(button.dataset.coat);
    for (const swatch of swatches) {
      const active = swatch === button;
      swatch.classList.toggle('is-active', active);
      swatch.setAttribute('aria-pressed', String(active));
    }
  });
}

document.querySelector('#reset').addEventListener('click', () => controls.reset());

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();

renderer.setAnimationLoop(() => {
  controls.update();
  const time = performance.now() * 0.001;
  const wave = walking ? Math.sin(time * 1.8) : 0;

  horse.position.set(0, wave * 0.035, 0);
  horse.rotation.set(0, 0, wave * 0.018);
  tail.rotation.set(0, 0, wave * 0.07);

  legs.forEach((leg, index) => {
    const sway = walking ? Math.sin(time * 1.8 + index * 1.7) * 0.018 : 0;
    leg.rotation.set(0, 0, sway);
  });

  renderer.render(scene, camera);
});
