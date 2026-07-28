import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* =====================================================================
   EVRENSEL 3D ARAÇ KONFIGURATÖRÜ
   Bu dosya artık hiçbir araca özel sabit değer/mesh-ID listesi içermez.
   Tüm parça sökme/takma ve renklendirme işlemleri, kullanıcının 3D
   sahnede yüzeylere TIKLAYARAK yaptığı seçimlere dayanır — bu yüzden
   manifest.json'a eklenen HERHANGİ bir araç için, hiçbir kod değişikliği
   gerekmeden çalışır.
===================================================================== */

const TARGET_SIZE = 4.3;
const MANIFEST_PATH = 'models/manifest.json';

const PAINT_COLORS = [
  { name: 'Alpine Beyaz', hex: '#f2f3f0' },
  { name: 'Mat Siyah', hex: '#15161a' },
  { name: 'Frozen Mavi', hex: '#1c3a52' },
  { name: 'Satin Yeşil', hex: '#2f4a34' },
  { name: 'Brooklyn Gri', hex: '#4d5257' },
  { name: 'İnternational Kırmızı', hex: '#7a1620' },
];
const RIM_COLORS = [
  { name: 'Siyah', hex: '#1a1a1c', metalness: 0.7, roughness: 0.35 },
  { name: 'Bronz', hex: '#7a5a34', metalness: 0.85, roughness: 0.3 },
  { name: 'Gümüş', hex: '#c7c9cc', metalness: 0.9, roughness: 0.25 },
  { name: 'Krom', hex: '#eef0f2', metalness: 1.0, roughness: 0.08 },
];
const PAINT_METALNESS = 0.55;
const PAINT_ROUGHNESS = 0.18;

/* =====================================================================
   SAHNE KURULUMU
===================================================================== */
const viewportEl = document.getElementById('viewport');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewportEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
const DEFAULT_CAM_POS = new THREE.Vector3(-5.48, 1.72, -4.94);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.6;
controls.maxDistance = 12;
controls.maxPolarAngle = Math.PI * 0.51;
controls.target.set(0, 0.55, 0);
controls.update();

const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setSize(0.85);
transformControls.addEventListener('dragging-changed', (e) => { controls.enabled = !e.value; });
scene.add(transformControls);

const pmrem = new THREE.PMREMGenerator(renderer);
const studioEnvTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = studioEnvTexture;

const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x0c0d10, 0.65);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(5, 8, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1;
key.shadow.camera.far = 30;
key.shadow.camera.left = -6;
key.shadow.camera.right = 6;
key.shadow.camera.top = 6;
key.shadow.camera.bottom = -6;
key.shadow.bias = -0.0003;
scene.add(key);

const rimLight = new THREE.DirectionalLight(0x9ad4ff, 0.5);
rimLight.position.set(-6, 3, -5);
scene.add(rimLight);

const groundGeo = new THREE.CircleGeometry(9, 64);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x0c0d10, metalness: 0.75, roughness: 0.22, envMapIntensity: 1.1,
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const lightRingGeo = new THREE.TorusGeometry(3.4, 0.09, 24, 96);
const lightRingMat = new THREE.MeshBasicMaterial({ color: 0xfafcff });
const lightRing = new THREE.Mesh(lightRingGeo, lightRingMat);
lightRing.position.set(0, 2.4, -5.5);
lightRing.rotation.x = Math.PI / 2.3;
scene.add(lightRing);
const ringGlow = new THREE.PointLight(0xeaf2ff, 6, 14, 2);
ringGlow.position.copy(lightRing.position);
scene.add(ringGlow);

const grid = new THREE.GridHelper(20, 40, 0x2a331a, 0x14170f);
grid.position.y = 0.001;
grid.visible = false;
scene.add(grid);

const envDarkColor = new THREE.Color(0x07080a);
const envShowroomColor = new THREE.Color(0x2a2d33);
scene.background = studioEnvTexture;

/* =====================================================================
   YÜKLEME EKRANI
===================================================================== */
const loaderEl = document.getElementById('loader');
const loaderTitle = document.getElementById('loaderTitle');
const loaderFill = document.getElementById('loaderFill');
const loaderPct = document.getElementById('loaderPct');

function showLoader(title) {
  loaderTitle.textContent = title;
  loaderFill.style.width = '0%';
  loaderPct.textContent = '0%';
  loaderEl.classList.remove('is-hidden');
}
function updateLoader(ratio) {
  const pct = Math.min(100, Math.round(ratio * 100));
  loaderFill.style.width = pct + '%';
  loaderPct.textContent = pct + '%';
}
function hideLoader() {
  setTimeout(() => loaderEl.classList.add('is-hidden'), 200);
}

/* =====================================================================
   MODEL YÜKLEME / YARDIMCI FONKSİYONLAR
===================================================================== */
const gltfLoader = new GLTFLoader();
let targetRoot = null;     // sahnede o an gösterilen (hedef) araç
let currentVehicleId = null;
let vehicleManifest = [];

/* Aracın "taban" (zemine değen) Y seviyesini, ham bounding-box'ın en alt
   noktasından DEĞİL, tüm vertekslerin alt %2'lik diliminden hesaplar.
   Bazı modellerde gövdenin altında görünmeyen/aykırı bir geometri
   (gizli çarpışma yüzeyi, kullanılmayan LOD parçası vb.) bulunabiliyor;
   ham min.y bunu esas alırsa araç olması gerekenden çok daha yukarıda
   ("havada") görünüyor. Aykırı uçları göz ardı etmek bunu düzeltir. */
function computeRobustFloorY(root) {
  root.updateMatrixWorld(true);
  const ys = [];
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const pos = obj.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      v.applyMatrix4(obj.matrixWorld);
      ys.push(v.y);
    }
  });
  if (ys.length === 0) return 0;
  ys.sort((a, b) => a - b);
  const idx = Math.max(0, Math.floor(ys.length * 0.02));
  return ys[idx];
}

function normalizeModel(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = TARGET_SIZE / maxDim;
  root.scale.setScalar(scale);

  const box2 = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.updateMatrixWorld(true);
  root.position.y -= computeRobustFloorY(root);

  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  root.updateMatrixWorld(true);
  return root;
}

function loadGLTF(path, onProgress) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(path, (gltf) => resolve(gltf.scene), onProgress, reject);
  });
}

/* Bir Object3D'nin geometri/malzeme/doku belleğini serbest bırakır. */
function disposeObject3D(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m || typeof m !== 'object') return;
        try {
          Object.values(m).forEach((v) => { if (v && v.isTexture && typeof v.dispose === 'function') v.dispose(); });
        } catch (err) { /* malzeme özelliklerinden biri okunamadıysa yok say */ }
        if (typeof m.dispose === 'function') m.dispose();
      });
    }
  });
}

function computeWorldBox(mesh) {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
}

function uniqueMaterials(meshes) {
  const set = new Set();
  meshes.forEach((m) => {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mm) => { if (mm) set.add(mm); });
  });
  return [...set];
}

/* =====================================================================
   ARAÇ SEÇİMİ (models/manifest.json okuyup dropdown'u doldurur,
   seçilen aracı sahneye yükler)
===================================================================== */
async function loadVehicleManifest() {
  try {
    const res = await fetch(MANIFEST_PATH, { cache: 'no-store' });
    if (!res.ok) throw new Error(`manifest.json okunamadı (HTTP ${res.status})`);
    const data = await res.json();
    return Array.isArray(data.vehicles) ? data.vehicles : [];
  } catch (err) {
    console.warn('models/manifest.json okunamadı:', err);
    return [];
  }
}

function populateVehicleSelect(vehicles) {
  const select = document.getElementById('vehicleSelect');
  select.innerHTML = '';
  vehicles.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label || v.id;
    select.appendChild(opt);
  });
  const def = vehicles.find((v) => v.default) || vehicles[0];
  if (def) select.value = def.id;
}

/* Sahnedeki mevcut aracı ve ona bağlı tüm parça/boya/jant/far durumunu
   temizler — çünkü bunların hepsi ÖNCEKİ aracın mesh'lerine bağlıydı. */
function teardownCurrentVehicle() {
  if (targetRoot) {
    scene.remove(targetRoot);
    disposeObject3D(targetRoot);
    targetRoot = null;
  }

  Object.values(customParts).forEach((p) => { if (p.group) { scene.remove(p.group); disposeObject3D(p.group); } });
  Object.keys(customParts).forEach((k) => delete customParts[k]);
  Object.values(partHelpers).forEach((h) => scene.remove(h));
  Object.keys(partHelpers).forEach((k) => delete partHelpers[k]);
  if (partDrag && partDrag.group) { scene.remove(partDrag.group); disposeObject3D(partDrag.group); }
  partDrag = null;

  headlightPointLights.forEach((l) => scene.remove(l));
  headlightPointLights.length = 0;

  state.paint = null; state.paintName = null;
  state.rim = null; state.rimName = null;
  state.lights = false;
  tagState.body.length = 0;
  tagState.rim.length = 0;
  tagState.headlight.length = 0;
  updateTagStatusLabels();
  document.querySelectorAll('#rimSwatches .swatch, #paintSwatches .swatch').forEach((s) => s.classList.remove('is-active'));
  const lightsToggle = document.getElementById('toggleLights'); if (lightsToggle) lightsToggle.checked = false;

  controls.enabled = true;
  renderer.domElement.style.cursor = dragDropModeOn ? 'grab' : '';
  cancelPickMode();
  cancelTagMode();
  cancelTargetHideMode(false);
  transformControls.detach();
  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();
}

async function loadVehicle(vehicleEntry) {
  showLoader(`${vehicleEntry.label || vehicleEntry.id} yükleniyor`);
  teardownCurrentVehicle();

  const root = await loadGLTF(`models/${vehicleEntry.file}`, (xhr) => { if (xhr.total) updateLoader(xhr.loaded / xhr.total); });
  targetRoot = normalizeModel(root);
  baseGroundY = targetRoot.position.y;
  const heightSlider = document.getElementById('heightAdjust');
  const initialOffset = parseFloat(heightSlider.value) || 0;
  targetRoot.position.y = baseGroundY + initialOffset;
  scene.add(targetRoot);
  hideLoader();
  frameCarInView(targetRoot);

  currentVehicleId = vehicleEntry.id;
  document.getElementById('hudVehicle').textContent = vehicleEntry.label || vehicleEntry.id;

  updateHud();
}

document.getElementById('vehicleSelect').addEventListener('change', (e) => {
  const entry = vehicleManifest.find((v) => v.id === e.target.value);
  if (entry) loadVehicle(entry);
});

/* =====================================================================
   PARÇA SÖKÜP TAKMA — herhangi bir araçtan (kaynak), tıklayarak seçilen
   yüzeyleri çıkarıp o an sahnedeki hedef araca ekler. Otomatik hizalama
   YAPMAZ — parça, hedefin yanına kabaca yerleştirilir ve kullanıcı
   Kalibrasyon Modu gizmosuyla (Taşı/Döndür/Ölçek) kendi sürükleyip yerine
   oturtur. Sabit node ID'lerine bağlı değildir; manifest.json'a eklenen
   HERHANGİ bir araç için çalışır.
===================================================================== */
const customParts = {}; // ad -> { donorVehicleId, donorMeshes:[], group, installed }
const partHelpers = {}; // ad -> THREE.BoxHelper (gelecekte kullanmak isterseniz)
let donorRoot = null;
let donorVehicleId = null;
let pickMode = null; // null | { name }
const raycaster = new THREE.Raycaster();
const pickMouse = new THREE.Vector2();
let pendingDonorMeshes = []; // seçim modundayken toplanan mesh'ler (henüz bir parçaya kaydedilmedi)

function setMeshHighlighted(mesh, on) {
  if (on) {
    if (!mesh.userData.pickOrigMaterial) {
      mesh.userData.pickOrigMaterial = mesh.material;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => { if ('emissive' in m) { m.emissive.set(0x39ff6a); m.emissiveIntensity = 1.1; } });
  } else if (mesh.userData.pickOrigMaterial) {
    mesh.material = mesh.userData.pickOrigMaterial;
    delete mesh.userData.pickOrigMaterial;
  }
}
function isDescendantOf(obj, ancestor) {
  let n = obj;
  while (n) { if (n === ancestor) return true; n = n.parent; }
  return false;
}
function clearAllHighlights() {
  [targetRoot, donorRoot].forEach((root) => {
    if (!root) return;
    root.traverse((o) => { if (o.isMesh && o.userData.pickOrigMaterial) setMeshHighlighted(o, false); });
  });
}

async function ensureDonorLoaded(vehicleId) {
  if (donorVehicleId === vehicleId && donorRoot) return donorRoot;
  if (donorRoot) { scene.remove(donorRoot); disposeObject3D(donorRoot); donorRoot = null; donorVehicleId = null; }
  const entry = vehicleManifest.find((v) => v.id === vehicleId);
  if (!entry) return null;
  showLoader(`${entry.label || entry.id} (kaynak) yükleniyor`);
  const root = await loadGLTF(`models/${entry.file}`, (xhr) => { if (xhr.total) updateLoader(xhr.loaded / xhr.total); });
  const normalized = normalizeModel(root);
  normalized.visible = true; // hedefin yanında, aynı anda görünür
  scene.add(normalized);
  donorRoot = normalized;
  donorVehicleId = vehicleId;
  positionDonorNextToTarget();
  hideLoader();
  return donorRoot;
}

/* Kaynak aracı hedefin HEMEN SAĞINA, aynı derinlik hizasına yerleştirir —
   ikisi de aynı sahnede, aynı anda, yan yana görünür (sayfa değişmez). */
function positionDonorNextToTarget() {
  if (!donorRoot || !targetRoot) return;
  const targetBox = new THREE.Box3().setFromObject(targetRoot);
  const donorBox = new THREE.Box3().setFromObject(donorRoot);
  const donorSize = new THREE.Vector3();
  donorBox.getSize(donorSize);
  const donorCenter = new THREE.Vector3();
  donorBox.getCenter(donorCenter);
  const targetCenter = new THREE.Vector3();
  targetBox.getCenter(targetCenter);

  const gap = 1.4;
  const desiredCenterX = targetBox.max.x + gap + donorSize.x / 2;
  donorRoot.position.x += desiredCenterX - donorCenter.x;
  donorRoot.position.z += targetCenter.z - donorCenter.z; // aynı derinlikte hizala
}

/* Sahnedeki TÜM görünür araçları (hedef + varsa kaynak) tek seferde
   kapsayacak şekilde kamerayı çerçeveler. */
function frameSceneInView() {
  const box = new THREE.Box3();
  if (targetRoot) box.union(new THREE.Box3().setFromObject(targetRoot));
  if (donorRoot && donorRoot.visible) box.union(new THREE.Box3().setFromObject(donorRoot));
  if (box.isEmpty()) return;
  frameBoxInView(box);
}

function showDonorInViewport() {
  if (!donorRoot) return;
  frameSceneInView();
}

function showTargetInViewport() {
  // Seçim modu bittiğinde donör aracı sahneden temizler, kamerayı ana araca odaklar
  if (donorRoot) {
    scene.remove(donorRoot);
    disposeObject3D(donorRoot);
    donorRoot = null;
    donorVehicleId = null;
  }
  if (targetRoot) frameCarInView(targetRoot);
}

function renderDonorMeshList(filterText) {
  const listEl = document.getElementById('donorMeshList');
  listEl.innerHTML = '';
  if (!donorRoot) return;
  const filter = (filterText || '').toLowerCase();
  donorRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    const label = obj.name || '(isimsiz)';
    if (filter && !label.toLowerCase().includes(filter)) return;
    const item = document.createElement('div');
    item.className = 'mesh-list-item' + (pendingDonorMeshes.includes(obj) ? ' is-active' : '');
    item.textContent = label;
    item.title = label;
    item.addEventListener('click', () => {
      const idx = pendingDonorMeshes.indexOf(obj);
      if (idx >= 0) { pendingDonorMeshes.splice(idx, 1); setMeshHighlighted(obj, false); }
      else { pendingDonorMeshes.push(obj); setMeshHighlighted(obj, true); }
      item.classList.toggle('is-active');
    });
    listEl.appendChild(item);
  });
}
document.getElementById('donorMeshSearch').addEventListener('input', (e) => renderDonorMeshList(e.target.value));

async function beginPartSelection(name) {
  const donorSelect = document.getElementById('donorVehicleSelect');
  await ensureDonorLoaded(donorSelect.value);
  showDonorInViewport();
  pickMode = { name };
  pendingDonorMeshes = [];
  const banner = document.getElementById('pickModeBanner');
  banner.style.display = 'block';
  banner.textContent = `"${name}" — kaynak araçta bu parçayı oluşturan yüzeylere tıklayın (ya da aşağıdaki listeden isimle seçin; tekrar tıklamak seçimi kaldırır)`;
  document.getElementById('pickModeFinish').style.display = 'block';
  document.getElementById('pickModeCancel').style.display = 'block';
  document.getElementById('donorMeshListWrap').style.display = 'block';
  document.getElementById('donorMeshSearch').value = '';
  renderDonorMeshList('');
}

function cancelPickMode() {
  pickMode = null;
  pendingDonorMeshes.forEach((m) => setMeshHighlighted(m, false));
  pendingDonorMeshes = [];
  document.getElementById('pickModeBanner').style.display = 'none';
  document.getElementById('pickModeFinish').style.display = 'none';
  document.getElementById('pickModeCancel').style.display = 'none';
  document.getElementById('donorMeshListWrap').style.display = 'none';
  showTargetInViewport();
}
document.getElementById('donorVehicleSelect').addEventListener('change', async (e) => {
  await ensureDonorLoaded(e.target.value);
  frameSceneInView();
});

document.getElementById('pickModeCancel').addEventListener('click', cancelPickMode);

/* =====================================================================
   HEDEFTEKİ ESKİ PARÇAYI SÖKME
   Yeni bir parça hedef araca eklendikten hemen sonra devreye girer:
   kullanıcı hedef aracın ESKİ (kendi) parçasını oluşturan yüzeylere
   tıklar, o yüzeyler gizlenir ("sökülür") — yeni parçanın yerini net
   görebilmesi için. İsterse adımı atlayabilir.
===================================================================== */
let targetHideMode = null; // null | { name }
let pendingHideMeshes = [];

function openCalibrationFor(name) {
  document.getElementById('calibEnable').checked = true;
  document.getElementById('calibControls').style.display = 'block';
  refreshCalibOptions();
  const select = document.getElementById('calibPartSelect');
  select.value = 'custom:' + name;
  onCalibPartChange();
}

function beginTargetHideMode(name) {
  if (!targetRoot) { openCalibrationFor(name); return; }
  targetHideMode = { name };
  pendingHideMeshes = [];
  const banner = document.getElementById('hideModeBanner');
  banner.style.display = 'block';
  banner.textContent = `"${name}" hedefe eklendi — hedef araçta ESKİ parçayı oluşturan yüzeylere tıklayın (sökülür). İsterseniz atlayın.`;
  document.getElementById('hideModeFinish').style.display = 'block';
  document.getElementById('hideModeSkip').style.display = 'block';
}

function cancelTargetHideMode(restoreVisibility) {
  if (!targetHideMode) return;
  if (restoreVisibility) pendingHideMeshes.forEach((m) => { m.visible = true; });
  document.getElementById('hideModeBanner').style.display = 'none';
  document.getElementById('hideModeFinish').style.display = 'none';
  document.getElementById('hideModeSkip').style.display = 'none';
  targetHideMode = null;
  pendingHideMeshes = [];
}

function finishTargetHideMode() {
  if (!targetHideMode) return;
  const name = targetHideMode.name;
  if (customParts[name]) customParts[name].hiddenTargetMeshes = pendingHideMeshes.slice();
  document.getElementById('hideModeBanner').style.display = 'none';
  document.getElementById('hideModeFinish').style.display = 'none';
  document.getElementById('hideModeSkip').style.display = 'none';
  targetHideMode = null;
  pendingHideMeshes = [];
  openCalibrationFor(name);
}
document.getElementById('hideModeFinish').addEventListener('click', finishTargetHideMode);
document.getElementById('hideModeSkip').addEventListener('click', () => {
  const name = targetHideMode ? targetHideMode.name : null;
  cancelTargetHideMode(true);
  if (name) openCalibrationFor(name);
});

renderer.domElement.addEventListener('click', (e) => {
  if (suppressNextClick) return; // az önce sürükle-bırak bitti, bu click seçim yapmasın
  const rect = renderer.domElement.getBoundingClientRect();
  pickMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pickMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pickMouse, camera);

  if (pickMode) {
    if (!donorRoot) return;
    const hits = raycaster.intersectObject(donorRoot, true);
    if (hits.length === 0) return;
    const mesh = hits[0].object;
    if (!mesh.isMesh) return;
    const idx = pendingDonorMeshes.indexOf(mesh);
    if (idx >= 0) { pendingDonorMeshes.splice(idx, 1); setMeshHighlighted(mesh, false); }
    else { pendingDonorMeshes.push(mesh); setMeshHighlighted(mesh, true); }
    renderDonorMeshList(document.getElementById('donorMeshSearch').value);
    return;
  }

  if (targetHideMode) {
    if (!targetRoot) return;
    const part = customParts[targetHideMode.name];
    const newGroup = part ? part.group : null;
    const hits = raycaster.intersectObject(targetRoot, true);
    const hit = hits.find((h) => !(newGroup && isDescendantOf(h.object, newGroup)));
    if (!hit) return;
    const mesh = hit.object;
    if (!mesh.isMesh) return;
    const idx = pendingHideMeshes.indexOf(mesh);
    if (idx >= 0) { mesh.visible = true; pendingHideMeshes.splice(idx, 1); }
    else { mesh.visible = false; pendingHideMeshes.push(mesh); }
    return;
  }

  if (activeTagCategory) {
    if (!targetRoot) return;
    const hits = raycaster.intersectObject(targetRoot, true);
    if (hits.length === 0) return;
    const mesh = hits[0].object;
    if (!mesh.isMesh) return;
    const idx = pendingTagMeshes.indexOf(mesh);
    if (idx >= 0) { pendingTagMeshes.splice(idx, 1); setMeshHighlighted(mesh, false); }
    else { pendingTagMeshes.push(mesh); setMeshHighlighted(mesh, true); }
    updateTagBannerCount();
  }
});

/* =====================================================================
   SÜRÜKLE-BIRAK PARÇA SÖKME
   Kaynak (donör) araçtaki bir mesh'e basılı tutup çekince parça yerinden
   "sökülür" (donörde gizlenir, kopyası imlecinizi takip eder); hedef aracın
   üzerine bırakınca oraya takılır ve kalibrasyon gizmosu otomatik açılır.
===================================================================== */
let dragDropModeOn = document.getElementById('dragDropMode').checked;
renderer.domElement.style.cursor = dragDropModeOn ? 'grab' : '';
let partDrag = null;        // { started, sourceMesh, group, plane, lastPoint, startX, startY }
let suppressNextClick = false; // sürükleme bittikten sonra gelen 'click' seçim yapmasın
const _dragPlane = new THREE.Plane();
const _dragPoint = new THREE.Vector3();
const _camDir = new THREE.Vector3();
let dragPartCounter = 0;

document.getElementById('dragDropMode').addEventListener('change', async (e) => {
  dragDropModeOn = e.target.checked;
  document.getElementById('dragDropHint').style.display = dragDropModeOn ? 'block' : 'none';
  renderer.domElement.style.cursor = dragDropModeOn ? 'grab' : '';
  if (dragDropModeOn) {
    const donorSelect = document.getElementById('donorVehicleSelect');
    await ensureDonorLoaded(donorSelect.value);
    frameSceneInView();
  }
});

function setPointerFromEvent(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pickMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pickMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pickMouse, camera);
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!dragDropModeOn || !donorRoot || e.button !== 0) return;
  setPointerFromEvent(e);
  const hits = raycaster.intersectObject(donorRoot, true);
  if (hits.length === 0) return; // boş alan: kamera kontrolü normal çalışsın
  const mesh = hits[0].object;
  if (!mesh.isMesh) return;
  // Henüz sökme yok — kullanıcı gerçekten ÇEKERSE (eşik aşılırsa) başlayacak.
  partDrag = {
    started: false,
    sourceMesh: mesh,
    group: null,
    hitPoint: hits[0].point.clone(),
    lastPoint: hits[0].point.clone(),
    startX: e.clientX,
    startY: e.clientY,
  };
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!partDrag) return;

  if (!partDrag.started) {
    const moved = Math.hypot(e.clientX - partDrag.startX, e.clientY - partDrag.startY);
    if (moved < 6) return; // ufak titreme: daha sürükleme sayma
    // SÖKME BAŞLIYOR
    const mesh = partDrag.sourceMesh;
    const group = buildDetachedGroupFromMeshes([mesh], donorRoot);
    if (group.children.length === 0) { partDrag = null; return; } // örn. tamamen saydam camdı
    normalizeCustomPartMaterials(group);
    scene.add(group);
    mesh.visible = false; // donörden gerçekten "sökülmüş" görünsün
    controls.enabled = false;
    renderer.domElement.style.cursor = 'grabbing';
    try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}

    camera.getWorldDirection(_camDir);
    _dragPlane.setFromNormalAndCoplanarPoint(_camDir, partDrag.hitPoint);

    partDrag.group = group;
    partDrag.started = true;
  }

  setPointerFromEvent(e);
  if (!raycaster.ray.intersectPlane(_dragPlane, _dragPoint)) return;
  const delta = new THREE.Vector3().subVectors(_dragPoint, partDrag.lastPoint);
  partDrag.group.position.add(delta);
  partDrag.lastPoint.copy(_dragPoint);
});

function finishPartDrag(e) {
  if (!partDrag) return;
  const drag = partDrag;
  partDrag = null;

  if (!drag.started) return; // sürüklenmedi, normal tıklama olarak devam etsin

  suppressNextClick = true;
  setTimeout(() => { suppressNextClick = false; }, 0);
  controls.enabled = true;
  renderer.domElement.style.cursor = dragDropModeOn ? 'grab' : '';
  try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (err) {}

  const group = drag.group;
  targetRoot.attach(group);
  ensurePartNearTarget(group);

  dragPartCounter += 1;
  let name = (drag.sourceMesh.name || 'Parça').slice(0, 28);
  if (customParts[name]) name = `${name} (${dragPartCounter})`;

  customParts[name] = { donorVehicleId, donorMeshes: [drag.sourceMesh], group, installed: true };

  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();

  beginTargetHideMode(name);
}
renderer.domElement.addEventListener('pointerup', finishPartDrag);
renderer.domElement.addEventListener('pointercancel', finishPartDrag);

/* Skinli (kemikli) bir mesh'in vertekslerini GÜNCEL poza göre dünya-uzayına
   "pişirir" (bake) ve statik (kemiksiz) yeni bir geometri döndürür. */
function bakeSkinnedGeometryToWorldSpace(mesh) {
  const geom = mesh.geometry;
  const posAttr = geom.attributes.position;
  const skinIndexAttr = geom.attributes.skinIndex;
  const skinWeightAttr = geom.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const boneInverses = mesh.skeleton.boneInverses;
  const bindMatrix = mesh.bindMatrix;
  const bindMatrixInverse = mesh.bindMatrixInverse;

  if (!skinIndexAttr || !skinWeightAttr) return geom.clone();

  const count = posAttr.count;
  const worldPositions = new Float32Array(count * 3);

  const localVec = new THREE.Vector3();
  const bindSpaceVec = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const skinnedLocal = new THREE.Vector3();
  const boneMat = new THREE.Matrix4();
  const worldVec = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    localVec.fromBufferAttribute(posAttr, i);
    bindSpaceVec.copy(localVec).applyMatrix4(bindMatrix);

    skinnedLocal.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const weight = skinWeightAttr.getComponent(i, j);
      if (weight === 0) continue;
      const boneIdx = skinIndexAttr.getComponent(i, j);
      boneMat.multiplyMatrices(bones[boneIdx].matrixWorld, boneInverses[boneIdx]);
      tmpVec.copy(bindSpaceVec).applyMatrix4(boneMat);
      skinnedLocal.addScaledVector(tmpVec, weight);
    }
    skinnedLocal.applyMatrix4(bindMatrixInverse);
    worldVec.copy(skinnedLocal).applyMatrix4(mesh.matrixWorld);

    worldPositions[i * 3] = worldVec.x;
    worldPositions[i * 3 + 1] = worldVec.y;
    worldPositions[i * 3 + 2] = worldVec.z;
  }

  const newGeom = geom.clone();
  newGeom.setAttribute('position', new THREE.BufferAttribute(worldPositions, 3));
  newGeom.computeVertexNormals();
  newGeom.computeBoundingBox();
  newGeom.computeBoundingSphere();
  return newGeom;
}

function buildDetachedGroupFromMeshes(meshList, sourceRoot) {
  const group = new THREE.Group();
  sourceRoot.updateMatrixWorld(true);
  meshList.forEach((obj) => {
    const material = obj.userData.pickOrigMaterial || obj.material; // vurgulanmamış orijinal malzeme
    const matCheck = Array.isArray(material) ? material[0] : material;
    if (matCheck && matCheck.transparent && matCheck.opacity < 0.02) {
      console.warn(`[parça yerleştirme] "${obj.name || '(isimsiz)'}" mesh'i tamamen saydam olduğu için atlandı.`);
      return;
    }
    if (obj.isSkinnedMesh) {
      const worldGeom = bakeSkinnedGeometryToWorldSpace(obj);
      const flat = new THREE.Mesh(worldGeom, material);
      flat.castShadow = true;
      flat.receiveShadow = true;
      group.add(flat);
    } else {
      const clone = obj.clone();
      clone.geometry = obj.geometry.clone(); // donörün paylaşılan geometrisini etkilememek için
      clone.matrix.copy(obj.matrixWorld);
      clone.matrix.decompose(clone.position, clone.quaternion, clone.scale);
      clone.matrixAutoUpdate = true;
      clone.castShadow = true;
      clone.receiveShadow = true;
      clone.material = material;
      group.add(clone);
    }
  });
  return group;
}

/* Parçayı hedefin yanına KABACA yerleştirir (otomatik hizalama yapmaz) —
   kesin yeri kullanıcı gizmo ile kendi sürükler. */
/* Parça, herhangi bir hesaplama hatası yüzünden hedeften anormal derecede
   uzakta kalırsa (örn. sahnenin ortasında, arabadan kopuk halde) otomatik
   olarak hedefin yanına geri çeker. Sürükle-bırak ile bırakılan parçalar
   zaten kullanıcının bıraktığı yerde kaldığı için normalde devreye girmez;
   bu sadece bir güvenlik ağı. */
function ensurePartNearTarget(group) {
  if (!targetRoot) return;
  const targetBox = new THREE.Box3().setFromObject(targetRoot);
  if (targetBox.isEmpty()) return;
  const targetSphere = new THREE.Sphere();
  targetBox.getBoundingSphere(targetSphere);

  const groupBox = new THREE.Box3().setFromObject(group);
  if (groupBox.isEmpty()) return;
  const groupCenter = groupBox.getCenter(new THREE.Vector3());
  const dist = groupCenter.distanceTo(targetSphere.center);
  const maxAllowed = targetSphere.radius * 2.5;

  if (!Number.isFinite(dist) || dist > maxAllowed) {
    console.warn('[parça yerleştirme] parça hedeften çok uzakta kaldı, hedefin yanına yeniden konumlandırıldı.');
    roughPlaceNearTarget(group);
  }
}

function roughPlaceNearTarget(group) {
  const targetBox = new THREE.Box3().setFromObject(targetRoot);
  const targetSphere = new THREE.Sphere();
  targetBox.getBoundingSphere(targetSphere);

  const srcBox = new THREE.Box3().setFromObject(group);
  const srcSphere = new THREE.Sphere();
  srcBox.getBoundingSphere(srcSphere);

  let scale;
  if (srcSphere.radius > 0 && Number.isFinite(srcSphere.radius)) {
    scale = (targetSphere.radius * 0.35) / srcSphere.radius;
  } else {
    scale = 1;
  }
  group.scale.setScalar(scale);
  group.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(group);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);
  const dropPos = new THREE.Vector3(
    targetSphere.center.x + targetSphere.radius * 0.55,
    targetBox.max.y + 0.25,
    targetSphere.center.z
  );
  const delta = new THREE.Vector3().subVectors(dropPos, center2);
  group.position.add(delta);
}

/* Kaynak araçtan gelen malzeme çok koyu/siyaha yakınsa (veya sahne ışığı o
   bölgeye az ulaşıyorsa) parça siyah arka planla karışıp görünmez olabiliyor.
   Bu yüzden yeni eklenen her özel parçanın malzemesini (donörün paylaşılan
   malzemesini bozmamak için KLONLAYARAK) makul, görünür bir varsayılana
   normalize ediyoruz. */
/* Bir dokudan (texture) ortalama bir renk örnekler. Modern araç modellerinde
   asıl görünen renk genelde malzemenin "color" değerinde değil, bir dokuda
   saklanır (o zaman color faktörü çoğunlukla düz beyaz/krem olur). Dokuyu
   doğrudan yeni malzemeye BAĞLAMIYORUZ (bazı modellerde bu render'ı bozup
   parçayı görünmez yapıyordu) — sadece ondan temsili tek bir renk çıkarıyoruz. */
function sampleAverageColorFromTexture(texture) {
  try {
    const image = texture && texture.image;
    if (!image || !image.width || !image.height) return null;
    const w = Math.min(image.width, 32);
    const h = Math.min(image.height, 32);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 10) continue; // saydam pikselleri sayma
      r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
    }
    if (count === 0) return null;
    const c = new THREE.Color(r / count / 255, g / count / 255, b / count / 255);
    c.convertSRGBToLinear();
    return c;
  } catch (err) {
    console.warn('[parça yerleştirme] doku renk örneklemesi başarısız, malzeme rengine geri dönüldü:', err);
    return null;
  }
}

function normalizeCustomPartMaterials(group) {
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.visible = true;
    obj.frustumCulled = false;
    obj.renderOrder = 500;
    if (obj.geometry) {
      obj.geometry.computeVertexNormals();
    }
    const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const hasUv = !!(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.uv);
    const origMap = origMat && origMat.map;

    let color = (!hasUv || !origMap) && origMap ? sampleAverageColorFromTexture(origMap) : null;
    if (!color) color = origMat && origMat.color ? origMat.color.clone() : new THREE.Color(0xc7cbd0);
    // Çok koyu (siyaha yakın) renkler siyah stüdyo arka planıyla karışıp
    // "görünmüyor" izlenimi verebiliyor — asgari bir parlaklık garantiliyoruz.
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    if (hsl.l < 0.16) color.setHSL(hsl.h, Math.max(hsl.s, 0.05), 0.3);

    const matOptions = {
      color,
      metalness: origMat && 'metalness' in origMat ? origMat.metalness : 0.4,
      roughness: origMat && 'roughness' in origMat ? origMat.roughness : 0.5,
      side: THREE.DoubleSide,
      // Kaynaktaki saydamlık/alfa-kesme (örn. ızgara kafesi, cam) ayarlarını
      // KASITLI OLARAK almıyoruz — bu, daha önce bazı parçaların tamamen
      // görünmez render olmasına sebep oluyordu. Her zaman opak çiziyoruz.
      transparent: false,
      opacity: 1,
      alphaTest: 0,
      // Hedefteki eski parça henüz sökülmediyse iki yüzey aynı derinlikte
      // çakışıp normal render'da birbirini gizleyebiliyor ("z-fighting");
      // polygonOffset yeni parçaya küçük bir öncelik verir.
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    };

    if (hasUv && origMap) {
      try {
        const map = origMap.clone();
        map.needsUpdate = true;
        if ('colorSpace' in map) map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = origMap.wrapS; map.wrapT = origMap.wrapT;
        if (origMap.repeat) map.repeat.copy(origMap.repeat);
        if (origMap.offset) map.offset.copy(origMap.offset);
        if (origMap.center) map.center.copy(origMap.center);
        map.rotation = origMap.rotation || 0;
        matOptions.map = map;
        matOptions.color = new THREE.Color(0xffffff); // dokunun kendi rengi konuşsun
      } catch (err) {
        console.warn('[parça yerleştirme] doku bağlanamadı, düz renge geri dönüldü:', err);
      }
    }

    obj.material = new THREE.MeshStandardMaterial(matOptions);
  });
}

async function finishPartSelection() {
  if (!pickMode) return;
  const name = pickMode.name;
  if (pendingDonorMeshes.length === 0) {
    alert('Önce en az bir yüzeye tıklayarak parçayı seçin.');
    return;
  }
  const group = buildDetachedGroupFromMeshes(pendingDonorMeshes, donorRoot);
  if (group.children.length === 0) {
    alert('Seçtiğiniz yüzey(ler) tamamen saydam (muhtemelen cam/pencere) olduğu için hiçbiri eklenmedi. Lütfen aracın boyalı/katı yüzeyine tıklayın.');
    return;
  }
  scene.add(group);
  normalizeCustomPartMaterials(group);
  roughPlaceNearTarget(group);
  targetRoot.attach(group);
  ensurePartNearTarget(group);
  frameCarInView(targetRoot);

  if (customParts[name] && customParts[name].group) {
    scene.remove(customParts[name].group);
    disposeObject3D(customParts[name].group);
  }
  customParts[name] = { donorVehicleId, donorMeshes: pendingDonorMeshes.slice(), group, installed: true };

  clearAllHighlights();
  pendingDonorMeshes = [];
  pickMode = null;
  document.getElementById('pickModeBanner').style.display = 'none';
  document.getElementById('pickModeFinish').style.display = 'none';
  document.getElementById('pickModeCancel').style.display = 'none';
  document.getElementById('donorMeshListWrap').style.display = 'none';
  showTargetInViewport();

  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();

  beginTargetHideMode(name);
}
document.getElementById('pickModeFinish').addEventListener('click', finishPartSelection);

function deleteCustomPart(name) {
  const part = customParts[name];
  if (!part) return;
  if (part.group) { scene.remove(part.group); disposeObject3D(part.group); }
  if (partHelpers[name]) { scene.remove(partHelpers[name]); delete partHelpers[name]; }
  // Sürükle-bırak ile sökülmüştüyse ve kaynak araç hâlâ sahnedeyse,
  // donördeki orijinal parçayı geri görünür yap ("geri tak").
  if (part.donorVehicleId === donorVehicleId && donorRoot && Array.isArray(part.donorMeshes)) {
    part.donorMeshes.forEach((m) => { if (m && m.isMesh) m.visible = true; });
  }
  if (Array.isArray(part.hiddenTargetMeshes)) {
    part.hiddenTargetMeshes.forEach((m) => { if (m && m.isMesh) m.visible = true; });
  }
  delete customParts[name];
  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();
}

function toggleCustomPartVisibility(name) {
  const part = customParts[name];
  if (!part || !part.group) return;
  part.installed = !part.installed;
  part.group.visible = part.installed;
  if (Array.isArray(part.hiddenTargetMeshes)) {
    part.hiddenTargetMeshes.forEach((m) => { if (m && m.isMesh) m.visible = !part.installed; });
  }
  if (partHelpers[name]) partHelpers[name].visible = part.installed;
  if (part.installed) frameCarInView(targetRoot);
  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();
}

function refitCustomPart(name) {
  const part = customParts[name];
  if (!part || !part.group) return;
  scene.attach(part.group);
  roughPlaceNearTarget(part.group);
  targetRoot.attach(part.group);
}

function renderCustomPartsList() {
  const container = document.getElementById('customPartsList');
  container.innerHTML = '';
  Object.entries(customParts).forEach(([name, part]) => {
    const donorEntry = vehicleManifest.find((v) => v.id === part.donorVehicleId);
    const row = document.createElement('div');
    row.className = 'part-row';
    row.innerHTML = `
      <div class="part-row-title">
        <span>${name} <small style="color:var(--text-faint); font-weight:400;">(kaynak: ${donorEntry ? donorEntry.label : part.donorVehicleId})</small></span>
        <button data-act="delete" title="Sil">✕</button>
      </div>
      <div class="part-row-actions">
        <button data-act="toggle" class="${part.installed ? 'is-primary' : ''}">${part.installed ? 'Takılı — Kaldır' : 'Kaldırıldı — Tekrar Tak'}</button>
        <button data-act="edit">Sürükle / Düzenle</button>
      </div>`;
    row.querySelector('[data-act="delete"]').addEventListener('click', () => deleteCustomPart(name));
    row.querySelector('[data-act="toggle"]').addEventListener('click', () => toggleCustomPartVisibility(name));
    row.querySelector('[data-act="edit"]').addEventListener('click', () => {
      document.getElementById('calibEnable').checked = true;
      document.getElementById('calibControls').style.display = 'block';
      refreshCalibOptions();
      const select = document.getElementById('calibPartSelect');
      select.value = 'custom:' + name;
      onCalibPartChange();
    });
    container.appendChild(row);
  });
}

document.querySelectorAll('#partPresetGrid [data-part]').forEach((btn) => {
  btn.addEventListener('click', () => beginPartSelection(btn.dataset.part));
});
document.getElementById('customPartBtn').addEventListener('click', () => {
  const input = document.getElementById('newPartName');
  const name = input.value.trim();
  if (!name) return;
  input.value = '';
  beginPartSelection(name);
});

/* =====================================================================
   GÖVDE RENGİ / JANT RENGİ / FARLAR — genel "yüzey işaretleme" sistemi.
   Her araç modelinin mesh isimleri farklı olduğundan, kullanıcı ilgili
   yüzeylere BİR KEZ tıklayarak işaretler; sonrasında renk/aç-kapa o
   işaretli yüzeylere uygulanır. Böylece hiçbir araca özel sabit isim/ID
   listesine ihtiyaç kalmaz.
===================================================================== */
const state = { paint: null, paintName: null, rim: null, rimName: null, lights: false };
const tagState = { body: [], rim: [], headlight: [] };
const headlightPointLights = [];
let activeTagCategory = null; // null | 'body' | 'rim' | 'headlight'
let pendingTagMeshes = [];

const TAG_DEFS = {
  body: { btn: 'bodyTagBtn', banner: 'bodyTagBanner', actions: 'bodyTagActions', finish: 'bodyTagFinish', cancel: 'bodyTagCancel', status: 'bodyTagStatus', label: 'Gövde', bannerText: 'Araç gövdesine ait yüzeylere tıklayın (tekrar tıklamak seçimi kaldırır)' },
  rim: { btn: 'rimTagBtn', banner: 'rimTagBanner', actions: 'rimTagActions', finish: 'rimTagFinish', cancel: 'rimTagCancel', status: 'rimTagStatus', label: 'Jant', bannerText: 'Jant yüzeylerine tıklayın (tekrar tıklamak seçimi kaldırır)' },
  headlight: { btn: 'headlightTagBtn', banner: 'headlightTagBanner', actions: 'headlightTagActions', finish: 'headlightTagFinish', cancel: 'headlightTagCancel', status: 'headlightTagStatus', label: 'Far', bannerText: 'Far yüzeylerine tıklayın (tekrar tıklamak seçimi kaldırır)' },
};

function updateTagBannerCount() {
  if (!activeTagCategory) return;
  const def = TAG_DEFS[activeTagCategory];
  document.getElementById(def.banner).textContent = `${def.bannerText} — şu an ${pendingTagMeshes.length} yüzey seçili`;
}

function updateTagStatusLabels() {
  Object.entries(TAG_DEFS).forEach(([cat, def]) => {
    const n = tagState[cat].length;
    document.getElementById(def.status).textContent = n > 0
      ? `${n} yüzey işaretli.`
      : `Henüz ${def.label.toLowerCase()} yüzeyi işaretlenmedi.`;
  });
}

function beginTagMode(category) {
  if (!targetRoot) return;
  if (activeTagCategory) cancelTagMode();
  activeTagCategory = category;
  pendingTagMeshes = tagState[category].slice(); // önceki işaretleri koru, düzenlemeye devam et
  pendingTagMeshes.forEach((m) => setMeshHighlighted(m, true));
  const def = TAG_DEFS[category];
  document.getElementById(def.banner).style.display = 'block';
  document.getElementById(def.actions).style.display = 'flex';
  updateTagBannerCount();
}

function cancelTagMode() {
  if (!activeTagCategory) return;
  const def = TAG_DEFS[activeTagCategory];
  // sadece bu oturumda eklenip onaylanmamış vurguları geri al, kaydedilmiş işaretleri koru
  pendingTagMeshes.forEach((m) => { if (!tagState[activeTagCategory].includes(m)) setMeshHighlighted(m, false); });
  tagState[activeTagCategory].forEach((m) => setMeshHighlighted(m, true));
  document.getElementById(def.banner).style.display = 'none';
  document.getElementById(def.actions).style.display = 'none';
  activeTagCategory = null;
  pendingTagMeshes = [];
}

function finishTagMode() {
  if (!activeTagCategory) return;
  const category = activeTagCategory;
  const def = TAG_DEFS[category];
  tagState[category].forEach((m) => setMeshHighlighted(m, false));
  tagState[category] = pendingTagMeshes.slice();
  tagState[category].forEach((m) => setMeshHighlighted(m, false));
  document.getElementById(def.banner).style.display = 'none';
  document.getElementById(def.actions).style.display = 'none';
  activeTagCategory = null;
  pendingTagMeshes = [];
  updateTagStatusLabels();

  if (category === 'body' && state.paint) applyBodyPaint();
  if (category === 'rim' && state.rim) applyRimColor();
  if (category === 'headlight') updateHeadlightState();
}

Object.entries(TAG_DEFS).forEach(([cat, def]) => {
  document.getElementById(def.btn).addEventListener('click', () => beginTagMode(cat));
  document.getElementById(def.finish).addEventListener('click', finishTagMode);
  document.getElementById(def.cancel).addEventListener('click', cancelTagMode);
});

function applyBodyPaint() {
  if (!state.paint || tagState.body.length === 0) return;
  uniqueMaterials(tagState.body).forEach((mat) => {
    if (mat.color) mat.color.set(state.paint);
    if ('metalness' in mat) mat.metalness = PAINT_METALNESS;
    if ('roughness' in mat) mat.roughness = PAINT_ROUGHNESS;
    mat.needsUpdate = true;
  });
  updateHud();
}

function applyRimColor() {
  if (!state.rim || tagState.rim.length === 0) return;
  uniqueMaterials(tagState.rim).forEach((mat) => {
    if (mat.color) mat.color.set(state.rim.hex);
    if ('metalness' in mat) mat.metalness = state.rim.metalness;
    if ('roughness' in mat) mat.roughness = state.rim.roughness;
    mat.needsUpdate = true;
  });
  updateHud();
}

function updateHeadlightState() {
  headlightPointLights.forEach((l) => scene.remove(l));
  headlightPointLights.length = 0;

  const meshes = tagState.headlight;
  if (meshes.length === 0 || !targetRoot) { updateHud(); return; }

  uniqueMaterials(meshes).forEach((mat) => {
    if ('emissive' in mat) {
      mat.emissive.set(state.lights ? 0xfff2c8 : 0x000000);
      mat.emissiveIntensity = state.lights ? 2.2 : 0;
      mat.needsUpdate = true;
    }
  });

  // Far ışıklarını sol/sağ olarak grupla (hedef aracın merkezine göre X ekseni)
  const centerBox = new THREE.Box3().setFromObject(targetRoot);
  const centerX = centerBox.getCenter(new THREE.Vector3()).x;
  const sides = { L: [], R: [] };
  meshes.forEach((m) => {
    const wb = computeWorldBox(m);
    const c = wb.getCenter(new THREE.Vector3());
    (c.x < centerX ? sides.L : sides.R).push(wb);
  });
  Object.values(sides).forEach((boxes) => {
    if (!boxes.length) return;
    const union = boxes[0].clone();
    boxes.slice(1).forEach((b) => union.union(b));
    const c = union.getCenter(new THREE.Vector3());
    const light = new THREE.PointLight(0xfff2c8, 3, 4, 2);
    light.position.copy(c);
    light.visible = state.lights;
    scene.add(light);
    headlightPointLights.push(light);
  });
  updateHud();
}

document.getElementById('toggleLights').addEventListener('change', (e) => {
  state.lights = e.target.checked;
  if (tagState.headlight.length === 0 && state.lights) {
    alert('Önce "Far Yüzeylerini İşaretle" ile far camlarını işaretleyin.');
    e.target.checked = false;
    state.lights = false;
    return;
  }
  updateHeadlightState();
});

/* =====================================================================
   HUD
===================================================================== */
function updateHud() {
  const installedNames = Object.keys(customParts).filter((n) => customParts[n].installed);
  document.getElementById('hudParts').textContent = installedNames.length ? installedNames.join(', ') : 'Yok';
  document.getElementById('hudPaint').textContent = state.paintName || '—';
  document.getElementById('hudRim').textContent = state.rimName || '—';
  document.getElementById('hudLights').textContent = state.lights ? 'Açık' : 'Kapalı';
}

/* =====================================================================
   UI BAĞLAMA — RENK PALETLERİ
===================================================================== */
function buildSwatches(containerId, colors, kind) {
  const container = document.getElementById(containerId);
  colors.forEach((c) => {
    const el = document.createElement('div');
    el.className = 'swatch';
    el.style.background = c.hex;
    el.title = c.name;
    el.addEventListener('click', () => {
      [...container.children].forEach((s) => s.classList.remove('is-active'));
      el.classList.add('is-active');
      if (kind === 'rim') {
        state.rim = c; state.rimName = c.name;
        if (tagState.rim.length === 0) { alert('Önce "Jant Yüzeylerini İşaretle" ile jantları işaretleyin.'); return; }
        applyRimColor();
      } else {
        state.paint = c.hex; state.paintName = c.name;
        if (tagState.body.length === 0) { alert('Önce "Gövde Yüzeylerini İşaretle" ile gövdeyi işaretleyin.'); return; }
        applyBodyPaint();
      }
    });
    container.appendChild(el);
  });
}
buildSwatches('paintSwatches', PAINT_COLORS, 'paint');
buildSwatches('rimSwatches', RIM_COLORS, 'rim');

document.getElementById('paintCustom').addEventListener('input', (e) => {
  document.querySelectorAll('#paintSwatches .swatch').forEach((s) => s.classList.remove('is-active'));
  state.paint = e.target.value;
  state.paintName = 'Özel';
  if (tagState.body.length === 0) { alert('Önce "Gövde Yüzeylerini İşaretle" ile gövdeyi işaretleyin.'); return; }
  applyBodyPaint();
});

/* =====================================================================
   KALİBRASYON MODU (yalnızca eklenmiş özel parçalar için)
===================================================================== */
function getCalibGroup(key) {
  if (key && key.startsWith('custom:')) {
    const part = customParts[key.slice(7)];
    return part ? part.group : null;
  }
  return null;
}
function refreshCalibOptions() {
  const select = document.getElementById('calibPartSelect');
  const prev = select.value;
  select.innerHTML = '';
  Object.entries(customParts).forEach(([name, part]) => {
    if (part.installed && part.group) {
      const opt = document.createElement('option');
      opt.value = 'custom:' + name;
      opt.textContent = name;
      select.appendChild(opt);
    }
  });
  if ([...select.options].some((o) => o.value === prev)) select.value = prev;
  onCalibPartChange();
}
function onCalibPartChange() {
  const select = document.getElementById('calibPartSelect');
  const key = select.value;
  const group = getCalibGroup(key);
  if (group && document.getElementById('calibEnable').checked) {
    transformControls.attach(group);
  } else {
    transformControls.detach();
  }
}
document.getElementById('calibPartSelect').addEventListener('change', onCalibPartChange);
document.getElementById('calibModeSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  [...e.currentTarget.children].forEach((b) => b.classList.toggle('is-active', b === btn));
  transformControls.setMode(btn.dataset.mode);
});
document.getElementById('calibReset').addEventListener('click', () => {
  const key = document.getElementById('calibPartSelect').value;
  if (!key) return;
  if (key.startsWith('custom:')) refitCustomPart(key.slice(7));
  transformControls.attach(getCalibGroup(key));
});
document.getElementById('calibEnable').addEventListener('change', (e) => {
  const on = e.target.checked;
  document.getElementById('calibControls').style.display = on ? 'block' : 'none';
  if (on) { refreshCalibOptions(); } else { transformControls.detach(); }
});

const debugMaterial = new THREE.MeshBasicMaterial({ color: 0x39ff6a, wireframe: true, depthTest: false });
let debugOriginalMaterials = null;
document.getElementById('debugWireframe').addEventListener('change', (e) => {
  const allGroups = Object.values(customParts).map((p) => p.group).filter(Boolean);
  if (e.target.checked) {
    debugOriginalMaterials = new Map();
    allGroups.forEach((g) => g.traverse((o) => {
      if (o.isMesh) { debugOriginalMaterials.set(o, o.material); o.material = debugMaterial; }
    }));
  } else if (debugOriginalMaterials) {
    debugOriginalMaterials.forEach((mat, obj) => { obj.material = mat; });
    debugOriginalMaterials = null;
  }
});

/* =====================================================================
   GÖRÜNÜM (kamera / ortam / döndürme / zemin yüksekliği)
===================================================================== */
function frameBoxInView(box) {
  const panelEl = document.querySelector('.panel');
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.62;

  let visibleH = vh;
  let verticalTargetOffset = 0;
  if (panelEl) {
    const pr = panelEl.getBoundingClientRect();
    const isBottomPanel = pr.top > vh * 0.4;
    if (isBottomPanel) {
      visibleH = pr.top;
      const hiddenFraction = (vh - pr.top) / vh;
      verticalTargetOffset = -radius * hiddenFraction * 0.9;
    }
  }

  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();

  const vFovRad = camera.fov * Math.PI / 180;
  const shrink = vh / visibleH;
  let dist = (radius / Math.sin(vFovRad / 2)) * 1.15 * shrink;
  dist = THREE.MathUtils.clamp(dist, controls.minDistance, controls.maxDistance);

  const newTarget = new THREE.Vector3(center.x, center.y + verticalTargetOffset, center.z);

  const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
  if (dir.lengthSq() === 0) dir.set(0.6, 0.3, 0.7).normalize();

  controls.target.copy(newTarget);
  camera.position.copy(newTarget).addScaledVector(dir, dist);
  controls.update();

  renderer.setSize(vw, vh);
}
function frameCarInView(carObject) {
  frameBoxInView(new THREE.Box3().setFromObject(carObject));
}

document.getElementById('toggleRotate').addEventListener('change', (e) => { state.autoRotate = e.target.checked; });

document.getElementById('envSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  [...e.currentTarget.children].forEach((b) => b.classList.toggle('is-active', b === btn));
  const env = btn.dataset.env;
  if (env === 'dark') { scene.background = studioEnvTexture; grid.visible = false; lightRing.visible = true; ringGlow.visible = true; }
  else if (env === 'showroom') { scene.background = envShowroomColor; grid.visible = false; lightRing.visible = false; ringGlow.visible = false; }
  else { scene.background = envDarkColor; grid.visible = true; lightRing.visible = false; ringGlow.visible = false; }
});

document.getElementById('resetCam').addEventListener('click', () => {
  camera.position.copy(DEFAULT_CAM_POS);
  controls.target.set(0, 0.55, 0);
  controls.update();
});

document.getElementById('heightAdjust').addEventListener('input', (e) => {
  const offset = parseFloat(e.target.value);
  document.getElementById('heightValue').textContent = offset.toFixed(2);
  if (targetRoot) targetRoot.position.y = baseGroundY + offset;
});

/* =====================================================================
   DIŞA AKTAR
===================================================================== */
document.getElementById('exportPng').addEventListener('click', () => {
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = 'arac-konfiguratoru.png';
  a.click();
});

document.getElementById('exportConfig').addEventListener('click', () => {
  const installed = Object.keys(customParts).filter((n) => customParts[n].installed);
  const lines = [
    `ARAÇ: ${document.getElementById('hudVehicle').textContent}`,
    `TAKILI PARÇALAR: ${installed.length ? installed.join(', ') : 'Yok'}`,
    `GÖVDE: ${state.paintName || 'Varsayılan'}`,
    `JANT: ${state.rimName || 'Varsayılan'}`,
    `FARLAR: ${state.lights ? 'Açık' : 'Kapalı'}`,
  ].join('\n');
  navigator.clipboard.writeText(lines).then(() => {
    const toast = document.getElementById('copyToast');
    toast.classList.add('is-visible');
    setTimeout(() => toast.classList.remove('is-visible'), 1600);
  });
});

/* =====================================================================
   RESIZE / DÖNGÜ
===================================================================== */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (targetRoot) frameCarInView(targetRoot);
});
window.addEventListener('orientationchange', () => {
  setTimeout(() => { if (targetRoot) frameCarInView(targetRoot); }, 250);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (state.autoRotate && targetRoot) targetRoot.rotation.y += dt * 0.35;
  controls.update();
  renderer.render(scene, camera);
}
animate();

/* =====================================================================
   BAŞLANGIÇ
===================================================================== */
let baseGroundY = 0;
(async function init() {
  vehicleManifest = await loadVehicleManifest();
  if (vehicleManifest.length === 0) {
    showLoader('models/manifest.json bulunamadı — lütfen en az bir araç ekleyin');
    return;
  }
  populateVehicleSelect(vehicleManifest);
  const donorSelect = document.getElementById('donorVehicleSelect');
  donorSelect.innerHTML = '';
  vehicleManifest.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.id; opt.textContent = v.label || v.id;
    donorSelect.appendChild(opt);
  });
  const def = vehicleManifest.find((v) => v.default) || vehicleManifest[0];
  await loadVehicle(def);
})();

window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'c') return;
  const p = camera.position;
  const t = controls.target;
  const fmt = (n) => Math.round(n * 100) / 100;
  const msg =
    `DEFAULT_CAM_POS: new THREE.Vector3(${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)})\n` +
    `controls.target: (${fmt(t.x)}, ${fmt(t.y)}, ${fmt(t.z)})`;
  console.log(msg);
  alert(msg);
});