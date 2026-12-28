import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ========================
// 1. 10 MAŞIN + BLENDER GLB YOLU
// ========================
const CARS = [
  { id: 'land_cruiser', name: 'Toyota Land Cruiser', color: 0xe5e7eb, length: 4.9, width: 2.0, height: 1.5, pickup: false, power: 27, grip: 0.92 },
  { id: 'jeep_wrangler', name: 'Jeep Wrangler',       color: 0xd97706, length: 4.3, width: 1.9, height: 1.55, pickup: false, power: 25, grip: 0.95 },
  { id: 'nissan_patrol', name: 'Nissan Patrol',       color: 0x1f2937, length: 5.0, width: 2.0, height: 1.55, pickup: false, power: 29, grip: 0.91 },
  { id: 'toyota_prado',  name: 'Toyota Prado',        color: 0x374151, length: 4.7, width: 1.92, height: 1.48, pickup: false, power: 25, grip: 0.92 },
  { id: 'lada_niva',     name: 'Lada Niva',           color: 0xb91c1c, length: 3.7, width: 1.68, height: 1.38, pickup: false, power: 20, grip: 0.96 },
  { id: 'fj_cruiser',    name: 'Toyota FJ Cruiser',   color: 0x2563eb, length: 4.5, width: 1.92, height: 1.5, pickup: false, power: 26, grip: 0.94 },
  { id: 'nissan_navara', name: 'Nissan Navara',       color: 0x4b5563, length: 5.2, width: 1.9, height: 1.38, pickup: true,  power: 26, grip: 0.90 },
  { id: 'toyota_hilux',  name: 'Toyota Hilux',        color: 0xf3f4f6, length: 5.3, width: 1.88, height: 1.36, pickup: true,  power: 27, grip: 0.91 },
  { id: 'mitsubishi_l200',name: 'Mitsubishi L200',    color: 0x0f766e, length: 5.2, width: 1.86, height: 1.36, pickup: true,  power: 25, grip: 0.90 },
  { id: 'ford_f150',     name: 'Ford F-150',          color: 0x1d4ed8, length: 5.6, width: 2.1, height: 1.48, pickup: true,  power: 33, grip: 0.89 },
];

// ========================
// 2. RENDERER & SHADOW MAP
// ========================
const canvas = document.getElementById('gameCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc4d6e8, 0.0038);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 700);

// ========================
// 3. ATMOSPHERIC SCATTERING
// ========================
const sky = new Sky();
sky.scale.setScalar(450000);
scene.add(sky);

const sun = new THREE.Vector3();
const skyUniforms = sky.material.uniforms;
skyUniforms.turbidity.value = 6.5;
skyUniforms.rayleigh.value = 2.1;
skyUniforms.mieCoefficient.value = 0.006;
skyUniforms.mieDirectionalG.value = 0.84;
sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(68), THREE.MathUtils.degToRad(132));
skyUniforms.sunPosition.value.copy(sun);

scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x463626, 0.85));

const sunLight = new THREE.DirectionalLight(0xfff0d2, 2.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 220;
const shadowBound = 65;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight, sunLight.target);

// ========================
// 4. COLOR GRADING
// ========================
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: 1.18 },
    contrast: { value: 1.1 },
    warmth: { value: 0.045 },
    vignette: { value: 0.24 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float saturation, contrast, warmth, vignette;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c.r += warmth;
      c.b -= warmth * 0.45;
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(luma), c, saturation);
      c = (c - 0.5) * contrast + 0.5;
      float dist = distance(vUv, vec2(0.5));
      c *= 1.0 - smoothstep(0.45, 0.95, dist) * vignette;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `
}));
composer.addPass(new OutputPass());

// ========================
// 5. PROCEDURAL NOISE + NORMAL MAP + DISPLACEMENT + AO + PBR
// ========================
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < 4; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02; amp *= 0.5;
  }
  return val;
}
function getTerrainHeight(x, z) {
  return (fbm(x * 0.025, z * 0.025) - 0.5) * 9.5 + Math.sin(x * 0.06) * Math.cos(z * 0.06) * 1.4;
}

function createTerrainMaps(size = 256) {
  const aCan = document.createElement('canvas');
  const nCan = document.createElement('canvas');
  const oCan = document.createElement('canvas');
  aCan.width = nCan.width = oCan.width = size;
  aCan.height = nCan.height = oCan.height = size;
  const aCtx = aCan.getContext('2d'), nCtx = nCan.getContext('2d'), oCtx = oCan.getContext('2d');
  const aImg = aCtx.createImageData(size, size), nImg = nCtx.createImageData(size, size), oImg = oCtx.createImageData(size, size);

  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fbm(x * 0.08, y * 0.08);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4, v = h[y * size + x];
      aImg.data[i] = 74 + v * 62;
      aImg.data[i + 1] = 66 + v * 56;
      aImg.data[i + 2] = 43 + v * 34;
      aImg.data[i + 3] = 255;

      const hL = h[y * size + ((x - 1 + size) % size)], hR = h[y * size + ((x + 1) % size)];
      const hD = h[((y - 1 + size) % size) * size + x], hU = h[((y + 1) % size) * size + x];
      const nx = (hL - hR) * 3.2, ny = (hD - hU) * 3.2, nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nImg.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 3] = 255;

      const ao = Math.min(255, Math.max(95, 125 + v * 130));
      oImg.data[i] = oImg.data[i + 1] = oImg.data[i + 2] = ao;
      oImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0); nCtx.putImageData(nImg, 0, 0); oCtx.putImageData(oImg, 0, 0);
  const map = new THREE.CanvasTexture(aCan), normalMap = new THREE.CanvasTexture(nCan), aoMap = new THREE.CanvasTexture(oCan);
  [map, normalMap, aoMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); });
  return { map, normalMap, aoMap };
}

const terrainGeo = new THREE.PlaneGeometry(380, 380, 150, 150);
terrainGeo.rotateX(-Math.PI / 2);
const tPos = terrainGeo.attributes.position;
for (let i = 0; i < tPos.count; i++) tPos.setY(i, getTerrainHeight(tPos.getX(i), tPos.getZ(i)));
terrainGeo.setAttribute('uv2', new THREE.BufferAttribute(terrainGeo.attributes.uv.array, 2));
terrainGeo.computeVertexNormals();

const maps = createTerrainMaps();
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({
  map: maps.map, normalMap: maps.normalMap, normalScale: new THREE.Vector2(1.3, 1.3),
  aoMap: maps.aoMap, aoMapIntensity: 0.95, roughness: 0.94, metalness: 0.04
}));
terrain.receiveShadow = true;
scene.add(terrain);

// ========================
// 6. INSTANCING (AĞACLAR + DAŞLAR)
// ========================
const TREE_COUNT = 220;
const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.36, 3.2, 7), new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }), TREE_COUNT);
const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1.75, 4.6, 7), new THREE.MeshStandardMaterial({ color: 0x2c5e30, roughness: 0.85 }), TREE_COUNT);
trunks.castShadow = trunks.receiveShadow = crowns.castShadow = crowns.receiveShadow = true;

const dummy = new THREE.Object3D();
for (let i = 0; i < TREE_COUNT; i++) {
  const rx = (Math.random() - 0.5) * 320, rz = (Math.random() - 0.5) * 320;
  if (Math.hypot(rx, rz) < 18) continue;
  const ry = getTerrainHeight(rx, rz), sc = 0.75 + Math.random() * 0.95;
  dummy.position.set(rx, ry + 1.5 * sc, rz); dummy.scale.setScalar(sc); dummy.rotation.y = Math.random() * Math.PI * 2; dummy.updateMatrix();
  trunks.setMatrixAt(i, dummy.matrix);
  dummy.position.set(rx, ry + 4.2 * sc, rz); dummy.updateMatrix();
  crowns.setMatrixAt(i, dummy.matrix);
}
scene.add(trunks, crowns);

// ========================
// 7. SKELETAL ANIMATION + BLENDER GLB LOADER
// ========================
const gltfLoader = new GLTFLoader();
const modelStatus = document.getElementById('modelStatus');

let currentCarGroup = null;
let mixer = null;
let rigBones = null;
let frontWheels = [];
let allWheels = [];
let activeCarSpec = CARS[0];
let loadToken = 0;

function createProceduralRiggedCar(spec) {
  const group = new THREE.Group();

  // SKELETAL RIG (Bone + Skeleton)
  const rootBone = new THREE.Bone();
  const bodyBone = new THREE.Bone();
  bodyBone.position.set(0, 1.0, 0);
  rootBone.add(bodyBone);

  const suspFL = new THREE.Bone(); suspFL.position.set(-spec.width * 0.52, -0.5, spec.length * 0.34);
  const suspFR = new THREE.Bone(); suspFR.position.set( spec.width * 0.52, -0.5, spec.length * 0.34);
  const suspRL = new THREE.Bone(); suspRL.position.set(-spec.width * 0.52, -0.5, -spec.length * 0.34);
  const suspRR = new THREE.Bone(); suspRR.position.set( spec.width * 0.52, -0.5, -spec.length * 0.34);
  rootBone.add(suspFL, suspFR, suspRL, suspRR);
  group.add(rootBone);

  const skeleton = new THREE.Skeleton([rootBone, bodyBone, suspFL, suspFR, suspRL, suspRR]);

  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.26, metalness: 0.68 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.08, metalness: 0.88, transparent: true, opacity: 0.82 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.88 });

  const bodyPivot = new THREE.Group();
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(spec.width, 0.72, spec.length), bodyMat);
  chassis.position.y = 0.95; chassis.castShadow = chassis.receiveShadow = true;
  bodyPivot.add(chassis);

  const cabLen = spec.pickup ? spec.length * 0.42 : spec.length * 0.66;
  const cabZ = spec.pickup ? spec.length * 0.08 : -spec.length * 0.08;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.88, spec.height - 0.65, cabLen), bodyMat);
  cabin.position.set(0, 1.58, cabZ); cabin.castShadow = true;
  bodyPivot.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.82, (spec.height - 0.65) * 0.68, cabLen * 1.02), glassMat);
  glass.position.set(0, 1.62, cabZ);
  bodyPivot.add(glass);
  group.add(bodyPivot);

  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 16); wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.36, 12); rimGeo.rotateZ(Math.PI / 2);

  const wx = spec.width * 0.52, wzF = spec.length * 0.34, wzR = -spec.length * 0.34;
  const specs = [
    [-wx, 0.48, wzF, true, suspFL],
    [ wx, 0.48, wzF, true, suspFR],
    [-wx, 0.48, wzR, false, suspRL],
    [ wx, 0.48, wzR, false, suspRR],
  ];

  frontWheels = [];
  allWheels = [];
  const suspPivots = [];

  for (const [x, y, z, isFront, bone] of specs) {
    const suspPivot = new THREE.Group(); suspPivot.position.set(x, y, z);
    const steerPivot = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat); tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat); tire.add(rim);
    steerPivot.add(tire); suspPivot.add(steerPivot); group.add(suspPivot);

    allWheels.push(tire);
    suspPivots.push({ suspPivot, bone, baseY: y });
    if (isFront) frontWheels.push(steerPivot);
  }

  return { group, skeleton, bodyPivot, bodyBone, suspPivots };
}

function loadCar(spec) {
  const token = ++loadToken;
  activeCarSpec = spec;
  mixer = null;
  rigBones = null;

  if (currentCarGroup) scene.remove(currentCarGroup);

  const fallback = createProceduralRiggedCar(spec);
  currentCarGroup = fallback.group;
  currentCarGroup.position.copy(carState.pos);
  currentCarGroup.rotation.y = carState.heading;
  scene.add(currentCarGroup);
  rigBones = fallback;
  modelStatus.textContent = 'Procedural + Skeleton';

  // Opsional: Blender-dən eksport olunmuş GLB varsa avtomatik yüklə
  gltfLoader.load(
    `assets/cars/${spec.id}.glb`,
    (gltf) => {
      if (token !== loadToken) return;
      scene.remove(currentCarGroup);
      currentCarGroup = gltf.scene;
      currentCarGroup.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      currentCarGroup.position.copy(carState.pos);
      currentCarGroup.rotation.y = carState.heading;
      scene.add(currentCarGroup);
      rigBones = null;
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(currentCarGroup);
        mixer.clipAction(gltf.animations[0]).play();
      }
      modelStatus.textContent = 'Blender GLB + Anim';
    },
    undefined,
    () => { /* GLB yoxdursa prosedural skeleton davam edir */ }
  );
}

// ========================
// 8. PARTICLE SYSTEM (TOZ / DRIFT)
// ========================
const PARTICLE_COUNT = 180;
const dustPos = new Float32Array(PARTICLE_COUNT * 3);
const dustVel = Array.from({ length: PARTICLE_COUNT }, () => new THREE.Vector3());
const dustLife = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) dustPos[i * 3 + 1] = -999;

const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: 0xb09168, size: 1.35, transparent: true, opacity: 0.6, depthWrite: false
}));
scene.add(dustPoints);

let dustIdx = 0;
function spawnDust(pos, intensity = 1) {
  dustPos[dustIdx * 3] = pos.x + (Math.random() - 0.5) * 0.6;
  dustPos[dustIdx * 3 + 1] = pos.y + 0.2;
  dustPos[dustIdx * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.6;
  dustVel[dustIdx].set((Math.random() - 0.5) * 2.4 * intensity, 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4 * intensity);
  dustLife[dustIdx] = 1.0;
  dustIdx = (dustIdx + 1) % PARTICLE_COUNT;
}

// ========================
// 9. FİZİKA, ROL SÜRÜŞÜ (DRIFT) & SÜKAN
// ========================
const carState = {
  pos: new THREE.Vector3(0, getTerrainHeight(0, 0), 0),
  forwardVel: 0,
  lateralVel: 0,
  heading: 0,
  steer: 0,
  drifting: false
};

const keys = { up: false, down: false, left: false, right: false, drift: false };
window.addEventListener('keydown', e => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = true;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = true;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;
  if (e.code === 'Space') { e.preventDefault(); keys.drift = true; }
});
window.addEventListener('keyup', e => {
  if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = false;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;
  if (e.code === 'Space') keys.drift = false;
});

const bindBtn = (id, key) => {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', () => { keys[key] = true; });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, () => { keys[key] = false; }));
};
bindBtn('gasBtn', 'up');
bindBtn('brakeBtn', 'down');
bindBtn('driftBtn', 'drift');

const wheelEl = document.getElementById('steeringWheel');
let draggingWheel = false, wheelAngle = 0, startX = 0, startAngle = 0;
wheelEl.addEventListener('pointerdown', e => {
  draggingWheel = true; startX = e.clientX; startAngle = wheelAngle; wheelEl.setPointerCapture(e.pointerId);
});
wheelEl.addEventListener('pointermove', e => {
  if (!draggingWheel) return;
  wheelAngle = Math.max(-135, Math.min(135, startAngle + (e.clientX - startX) * 1.5));
  carState.steer = -wheelAngle / 135;
});
['pointerup', 'pointercancel'].forEach(ev => wheelEl.addEventListener(ev, () => { draggingWheel = false; }));

const carSelect = document.getElementById('carSelect');
CARS.forEach((c, i) => {
  const opt = document.createElement('option'); opt.value = i; opt.textContent = c.name; carSelect.appendChild(opt);
});
carSelect.addEventListener('change', () => loadCar(CARS[Number(carSelect.value)]));
loadCar(CARS[0]);

// ========================
// 10. OYUN DÖNGÜSÜ
// ========================
const speedTxt = document.getElementById('speedTxt');
const driftTxt = document.getElementById('driftTxt');
const fpsTxt = document.getElementById('fpsTxt');
const clock = new THREE.Clock();
let fpsAcc = 0, fpsCount = 0, driftScore = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (!draggingWheel) {
    const targetSteer = keys.left ? 1 : keys.right ? -1 : 0;
    carState.steer = THREE.MathUtils.lerp(carState.steer, targetSteer, dt * (targetSteer ? 7.5 : 5));
    wheelAngle = -carState.steer * 135;
  }
  wheelEl.style.transform = `rotate(${wheelAngle}deg)`;

  if (keys.up) carState.forwardVel += activeCarSpec.power * dt;
  else if (keys.down) carState.forwardVel -= activeCarSpec.power * 0.88 * dt;
  else carState.forwardVel *= Math.pow(0.32, dt);
  carState.forwardVel = Math.max(-13, Math.min(36, carState.forwardVel));

  // Rol sürüşü (drift) fizikası
  const speed = Math.hypot(carState.forwardVel, carState.lateralVel);
  carState.drifting = keys.drift && speed > 5.5 && Math.abs(carState.steer) > 0.15;

  const turnMult = carState.drifting ? 1.55 : 1.0;
  if (speed > 0.3) {
    const dir = carState.forwardVel >= 0 ? 1 : -1;
    carState.heading += carState.steer * 1.95 * activeCarSpec.grip * turnMult * dir * Math.min(1, speed / 8) * dt;
  }

  // Yan sürüşmə impulsu
  carState.lateralVel += carState.steer * (carState.drifting ? 14 : 3.5) * dt;
  const gripDecay = carState.drifting ? 0.45 : 0.04;
  carState.lateralVel *= Math.pow(gripDecay, dt);

  if (carState.drifting) driftScore += Math.round(speed * dt * 12);

  const fx = Math.sin(carState.heading), fz = Math.cos(carState.heading);
  const rx = Math.cos(carState.heading), rz = -Math.sin(carState.heading);

  carState.pos.x += (fx * carState.forwardVel + rx * carState.lateralVel) * dt;
  carState.pos.z += (fz * carState.forwardVel + rz * carState.lateralVel) * dt;
  carState.pos.x = Math.max(-170, Math.min(170, carState.pos.x));
  carState.pos.z = Math.max(-170, Math.min(170, carState.pos.z));

  const hC = getTerrainHeight(carState.pos.x, carState.pos.z);
  const hF = getTerrainHeight(carState.pos.x + fx * 1.8, carState.pos.z + fz * 1.8);
  const hR = getTerrainHeight(carState.pos.x + rx * 1.0, carState.pos.z + rz * 1.0);
  carState.pos.y = hC;

  currentCarGroup.position.copy(carState.pos);
  currentCarGroup.rotation.order = 'YXZ';
  currentCarGroup.rotation.y = carState.heading;
  currentCarGroup.rotation.x = THREE.MathUtils.lerp(currentCarGroup.rotation.x, Math.atan2(hC - hF, 1.8), dt * 8);
  currentCarGroup.rotation.z = THREE.MathUtils.lerp(currentCarGroup.rotation.z, Math.atan2(hR - hC, 1.0), dt * 8);

  // Skeletal animation update
  if (mixer) mixer.update(dt);
  if (rigBones) {
    const roll = THREE.MathUtils.clamp(-carState.lateralVel * 0.025, -0.14, 0.14);
    rigBones.bodyPivot.rotation.z = THREE.MathUtils.lerp(rigBones.bodyPivot.rotation.z, roll, dt * 8);
    rigBones.bodyBone.rotation.z = rigBones.bodyPivot.rotation.z;
    rigBones.suspPivots.forEach(({ suspPivot, bone, baseY }, idx) => {
      const bounce = Math.sin(clock.elapsedTime * 11 + idx * 1.5) * (speed > 2 ? 0.05 : 0.005);
      suspPivot.position.y = baseY + bounce;
      bone.position.y = -0.5 + bounce;
    });
    frontWheels.forEach(p => { p.rotation.y = carState.steer * 0.55; });
    allWheels.forEach(t => { t.rotation.x += carState.forwardVel * dt * 2.2; });
  }

  // Particles
  if (speed > 3.5 || carState.drifting) {
    spawnDust(new THREE.Vector3(carState.pos.x - fx * 2.3, carState.pos.y, carState.pos.z - fz * 2.3), carState.drifting ? 2.1 : 1.0);
  }
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (dustLife[i] > 0) {
      dustLife[i] -= dt * 1.05;
      dustPos[i * 3] += dustVel[i].x * dt;
      dustPos[i * 3 + 1] += dustVel[i].y * dt;
      dustPos[i * 3 + 2] += dustVel[i].z * dt;
      if (dustLife[i] <= 0) dustPos[i * 3 + 1] = -999;
    }
  }
  dustGeo.attributes.position.needsUpdate = true;

  sunLight.position.set(carState.pos.x + sun.x * 65, carState.pos.y + sun.y * 65, carState.pos.z + sun.z * 65);
  sunLight.target.position.copy(carState.pos);

  const camOffset = new THREE.Vector3(-fx * 10.8, 4.7, -fz * 10.8).add(carState.pos);
  camera.position.lerp(camOffset, dt * 6.5);
  camera.lookAt(carState.pos.x, carState.pos.y + 1.55, carState.pos.z);

  speedTxt.textContent = `${Math.round(speed * 3.6)} km/s`;
  driftTxt.textContent = `DRIFT: ${driftScore}${carState.drifting ? ' 🔥' : ''}`;
  fpsAcc += dt; fpsCount++;
  if (fpsAcc >= 0.5) {
    fpsTxt.textContent = `${Math.round(fpsCount / fpsAcc)} FPS`;
    fpsAcc = 0; fpsCount = 0;
  }

  composer.render();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

animate();
