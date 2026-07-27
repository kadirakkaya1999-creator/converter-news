import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* =====================================================================
   KALİBRASYON — otomatik hizalama tam oturmazsa, Kalibrasyon Modu'nda
   sürükleyip "Değerleri Kopyala" ile buraya (main.js) sabit değer olarak
   yapıştırabilirsiniz. null bırakılırsa otomatik hizalama kullanılır.
   NOT: Bu değerler yalnızca G20 330i şasisi için geçerlidir.
===================================================================== */
const CALIBRATION = {
  frontBumper: { position: [0.0002, -0.4049, -0.1273], rotation: [3.1416, -0.0078, 3.1413], scale: [99.8446, 101.6747, 99.5061] },
  rearBumper: { position: [0.0142, -0.3798, -0.2849], rotation: [-3.1416, 0.001, -3.1416], scale: [99.0119, 101.4389, 107.2002] },
  headlights: { position: [-0.0573, -0.3531, -0.2204], rotation: [3.1405, 0.0224, -3.1358], scale: [98.8256, 93.8694, 93.8694] },
  spoiler: { position: [-0.0128, -0.025, 1.198], rotation: [-3.1416, -0.0202, -3.1416], scale: [93.0676, 68.237, 39.382] },
};
function applySavedCalibration(key, group) {
  const c = CALIBRATION[key];
  if (!c || !group) return;
  if (c.position) group.position.set(...c.position);
  if (c.rotation) group.rotation.set(...c.rotation);
  if (c.scale) group.scale.set(...c.scale);
}

/* =====================================================================
   SABİTLER
===================================================================== */
const TARGET_SIZE = 4.3;
const MANIFEST_PATH = 'models/manifest.json';
const G80_PARTS_PATH = 'models/g80_m3.glb'; // M3 parça kaynağı, her zaman sabit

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

/* =====================================================================
   G20 (bmw_g20_330i.glb) NODE HARİTASI
   NOT: Bu eşleşmeler yalnızca G20 330i modeline özeldir. Başka bir araç
   seçildiğinde M3 parça değişimi / boya / jant / kaplama özellikleri
   otomatik olarak devre dışı bırakılır (bkz. setG20FeaturesEnabled).
===================================================================== */
const G20_FRONT_BUMPER = [52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 76, 77, 78, 79, 80, 81, 82, 83, 144, 158, 116, 34].map(n => `Object_${n}`);
const G20_REAR_BUMPER = [72].map(n => `Object_${n}`);
const G20_HEADLIGHTS = [170, 171, 173, 174, 196, 198, 207, 205].map(n => `Object_${n}`);
const G20_PAINT_NODES = [34, 44, 72, 79, 87, 94, 106, 113, 116, 126, 144, 147, 152, 158].map(n => `Object_${n}`);

// Jant göbeği (küçük BMW logolu kapak, Object_N):
const G20_RIM_HUB_NODES = [225, 226, 227, 229, 230, 231, 221, 222, 223, 233, 234, 235].map(n => `Object_${n}`);

const nameSet = (arr) => new Set(arr);
const SET_FRONT = nameSet(G20_FRONT_BUMPER);
const SET_REAR = nameSet(G20_REAR_BUMPER);
const SET_HEADLIGHTS = nameSet(G20_HEADLIGHTS);
const SET_PAINT = nameSet(G20_PAINT_NODES);
const SET_RIM_HUB = nameSet(G20_RIM_HUB_NODES);

/* Asıl jant/spoke METAL yüzeyi — hub kapağından farklı, ayrı bir mesh.
   Dosyada 4 teker için de "...t_whs [WHEEL]_0" adlı, TEK BİR paylaşılan
   metalik malzemeye sahip node'lar var (mat: metallicFactor 0.75,
   roughnessFactor 0.25 — diğer teker parçaları ~0.05 metalik, yani lastik/
   disk gibi metal olmayan yüzeyler). Bu node'ların kendi ADLARI zaten
   tanımlayıcı ("[WHEEL]" içeriyor), jenerik "Object_N" değil — bu yüzden
   sabit ID yerine doğrudan isim eşleşmesi kullanıyoruz. */
const isG20RimSurface = (n) => n.includes('[WHEEL]');
const isG20Rim = (n) => SET_RIM_HUB.has(n) || isG20RimSurface(n);

/* G80 (bmw_m3_g80_2025.glb) tarafındaki gerçek parça isimleri */
const isG80FrontBumper = (n) => {
  const s = n.toLowerCase();
  return s.startsWith('m3g80law_bumper_f') || s.startsWith('compot_bumper') ||
    s.includes('grille_f_csl') || s.includes('csr2_grille') || s === 'paint_fb_864' || s === 'paint_fenders_866' || s === 'doorhandlelf_a_731' || s === 'paint_doorsfpass_paint_0_472' || s === 'paint_hood_787' || s === 'paint_doorsfdriver_269' || s.startsWith('paint_fb_') ||
    s.startsWith('for_m3') || s.startsWith('badge_fb') || s.startsWith('chrome_badgefb') || s.startsWith('blackplastic_badge_fb');
};
const isG80RearBumper = (n) => {
  const s = n.toLowerCase();
  return s.startsWith('paint_rb');
};
const isG80Headlight = (n) => n.toLowerCase().startsWith('m4_2024_headlight');
const isG80Spoiler = (n) => n.toLowerCase().startsWith('wing_a_00') || n.toLowerCase().startsWith('compot_wings');
const isG80ExteriorPaint = (n) => {
  const s = n.toLowerCase();
  if (!(s.startsWith('paint') || s.includes('_paint') || s.includes('carpaint'))) return false;
  if (s.startsWith('int_') || s.includes('leaher') || s.includes('_seat') || s.startsWith('seat')) return false;
  return true;
};
const isHeadlightBeam = (n) => n.toLowerCase().includes('lowhighbeam');

const PART_DEFS = {
  frontBumper: { g20: (n) => SET_FRONT.has(n), g80: isG80FrontBumper, label: 'Ön Tampon & Izgara' },
  rearBumper: { g20: (n) => SET_REAR.has(n), g80: isG80RearBumper, label: 'Arka Tampon' },
  headlights: { g20: (n) => SET_HEADLIGHTS.has(n), g80: isG80Headlight, label: 'Farlar' },
};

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
   MODEL YÜKLEME
===================================================================== */
const gltfLoader = new GLTFLoader();
let g20Root = null;       // sahnede o an gösterilen araç (ismi tarihseldir, artık herhangi bir araç olabilir)
let g80Source = null;     // M3 parça kaynağı, sahneye asla eklenmez
let currentVehicleId = null;
let vehicleManifest = [];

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
  root.position.y -= box2.min.y;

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

/* =====================================================================
   DÜNYA BOUNDING BOX
===================================================================== */
function computeWorldBox(mesh) {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
}

function autoFitGroupToBox(group, targetBox) {
  group.position.set(0, 0, 0);
  group.rotation.set(0, 0, 0);
  group.scale.set(1, 1, 1);
  group.updateMatrixWorld(true);

  const targetSphere = new THREE.Sphere();
  targetBox.getBoundingSphere(targetSphere);

  const srcBox = new THREE.Box3().setFromObject(group);
  const srcSphere = new THREE.Sphere();
  srcBox.getBoundingSphere(srcSphere);

  const scale = srcSphere.radius > 0 ? targetSphere.radius / srcSphere.radius : 1;
  group.scale.setScalar(scale);
  group.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(group);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);
  const delta = new THREE.Vector3().subVectors(targetSphere.center, center2);
  group.position.add(delta);
}

function nameMatchesChain(obj, predicate) {
  let node = obj;
  while (node) {
    if (node.name && predicate(node.name)) return true;
    node = node.parent;
  }
  return false;
}

function collectByPredicate(root, predicate) {
  const result = [];
  root.traverse((obj) => { if (obj.isMesh && nameMatchesChain(obj, predicate)) result.push(obj); });
  return result;
}

function unionWorldBox(meshes) {
  const box = new THREE.Box3();
  meshes.forEach((m) => box.union(computeWorldBox(m)));
  return box;
}

function uniqueMaterials(meshes) {
  const set = new Set();
  meshes.forEach((m) => {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mm) => { if (mm) set.add(mm); });
  });
  return [...set];
}

function buildDetachedGroup(sourceRoot, predicate) {
  const group = new THREE.Group();
  sourceRoot.updateMatrixWorld(true);
  sourceRoot.traverse((obj) => {
    if (obj.isMesh && nameMatchesChain(obj, predicate)) {
      const clone = obj.clone();
      clone.matrix.copy(obj.matrixWorld);
      clone.matrix.decompose(clone.position, clone.quaternion, clone.scale);
      clone.matrixAutoUpdate = true;
      clone.castShadow = true;
      clone.receiveShadow = true;

      let wrapper = clone;
      let anc = obj.parent;
      while (anc && anc !== sourceRoot) {
        if (anc.name) {
          const named = new THREE.Group();
          named.name = anc.name;
          named.add(wrapper);
          wrapper = named;
        }
        anc = anc.parent;
      }
      group.add(wrapper);
    }
  });
  return group;
}

/* =====================================================================
   ARAÇ SEÇİMİ (models/manifest.json okuyup dropdown'u doldurur,
   seçilen aracı sahneye yükler; M3 özellikleri yalnızca G20'de aktif)
===================================================================== */
async function loadVehicleManifest() {
  try {
    const res = await fetch(MANIFEST_PATH, { cache: 'no-store' });
    if (!res.ok) throw new Error(`manifest.json okunamadı (HTTP ${res.status})`);
    const data = await res.json();
    return Array.isArray(data.vehicles) ? data.vehicles : [];
  } catch (err) {
    console.warn('models/manifest.json okunamadı, sadece G20 kullanılacak:', err);
    return [{ id: 'g20', label: 'BMW G20 330i', file: 'g20_330i.glb', default: true }];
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

function setG20FeaturesEnabled(enabled) {
  const wrap = document.getElementById('g20OnlyFeatures');
  const note = document.getElementById('vehicleNote');
  wrap.classList.toggle('is-locked', !enabled);
  note.style.display = enabled ? 'none' : 'block';
}

/* Sahnedeki mevcut aracı ve ona bağlı tüm M3/boya/jant/kaplama durumunu
   temizler — çünkü bunların hepsi ÖNCEKİ aracın mesh isimlerine bağlıydı. */
function teardownCurrentVehicle() {
  if (g20Root) {
    scene.remove(g20Root);
    disposeObject3D(g20Root);
    g20Root = null;
  }
  Object.values(partState).forEach((st) => {
    if (st.g80Group) { scene.remove(st.g80Group); }
  });
  Object.keys(partState).forEach((k) => delete partState[k]);

  if (spoilerGroup) { scene.remove(spoilerGroup); spoilerGroup = null; }

  headlightPointLights.forEach((l) => scene.remove(l));
  headlightPointLights.length = 0;

  if (state.wrapTexture) { state.wrapTexture.dispose(); state.wrapTexture = null; }
  state.wrapFileName = null;
  state.wrapOffset.set(0, 0, 0);
  state.rim = null; state.rimName = null;
  document.querySelectorAll('#rimSwatches .swatch, #paintSwatches .swatch').forEach((s) => s.classList.remove('is-active'));
  const wpw = document.getElementById('wrapPreviewWrap'); if (wpw) wpw.style.display = 'none';
  const wr = document.getElementById('wrapRemove'); if (wr) wr.style.display = 'none';
  const wsw = document.getElementById('wrapScaleWrap'); if (wsw) wsw.style.display = 'none';
  document.querySelectorAll('#partFrontBumper, #partRearBumper, #partHeadlights, #partSpoiler').forEach((el) => { el.checked = false; });
  transformControls.detach();

  // Genel Parça Transplantı: hedef değiştiğinde tüm özel tanımlar geçersiz olur
  Object.values(customParts).forEach((p) => { if (p.group) { scene.remove(p.group); disposeObject3D(p.group); } });
  Object.keys(customParts).forEach((k) => delete customParts[k]);
  Object.values(partHelpers).forEach((h) => scene.remove(h));
  Object.keys(partHelpers).forEach((k) => delete partHelpers[k]);
  cancelPickMode();
  renderCustomPartsList();
}

async function loadVehicle(vehicleEntry) {
  showLoader(`${vehicleEntry.label || vehicleEntry.id} yükleniyor`);
  teardownCurrentVehicle();

  const root = await loadGLTF(`models/${vehicleEntry.file}`, (xhr) => { if (xhr.total) updateLoader(xhr.loaded / xhr.total); });
  g20Root = normalizeModel(root);
  baseGroundY = g20Root.position.y;
  const heightSlider = document.getElementById('heightAdjust');
  const initialOffset = parseFloat(heightSlider.value) || 0;
  g20Root.position.y = baseGroundY + initialOffset;
  scene.add(g20Root);
  hideLoader();
  frameCarInView(g20Root);

  currentVehicleId = vehicleEntry.id;
  document.getElementById('hudVehicle').textContent = vehicleEntry.label || vehicleEntry.id;

  const isG20 = vehicleEntry.id === 'g20';
  setG20FeaturesEnabled(isG20);

  if (isG20) {
    const defaultPaint = PAINT_COLORS[0];
    state.paint = defaultPaint.hex;
    state.paintName = defaultPaint.name;
    applyPaint();
    const firstSwatch = document.querySelector('#paintSwatches .swatch');
    if (firstSwatch) firstSwatch.classList.add('is-active');
  } else {
    state.paint = null;
    state.paintName = null;
  }

  updateHud();
}

document.getElementById('vehicleSelect').addEventListener('change', (e) => {
  const entry = vehicleManifest.find((v) => v.id === e.target.value);
  if (entry) loadVehicle(entry);
});

/* =====================================================================
   PARÇA SÖKÜP TAKMA — herhangi bir araçtan (kaynak), tıklayarak seçilen
   yüzeyleri çıkarıp o an sahnedeki hedef araca ekler. Otomatik hizalama
   YAPMAZ — parça, hedefin yanına kabaca yerleştirilir ve kullanıcı mevcut
   Kalibrasyon Modu gizmosuyla (Taşı/Döndür/Ölçek) kendi sürükleyip yerine
   oturtur. Sabit node ID'lerine bağlı değildir; manifest.json'a eklenen
   HERHANGİ bir araç için çalışır.
===================================================================== */
const customParts = {}; // ad -> { donorVehicleId, donorMeshes:[], group, installed }
const partHelpers = {}; // ad -> THREE.BoxHelper (her zaman görünen teşhis çerçevesi)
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
function clearAllHighlights() {
  [g20Root, donorRoot].forEach((root) => {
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
  if (!donorRoot || !g20Root) return;
  const targetBox = new THREE.Box3().setFromObject(g20Root);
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
  if (g20Root) box.union(new THREE.Box3().setFromObject(g20Root));
  if (donorRoot && donorRoot.visible) box.union(new THREE.Box3().setFromObject(donorRoot));
  if (box.isEmpty()) return;
  frameBoxInView(box);
}

function showDonorInViewport() {
  if (!donorRoot) return;
  // Hem hedef hem donör aracı kapsayacak şekilde kamerayı ayarlar
  frameSceneInView();
}

function showTargetInViewport() {
  // Seçim modu bittiğinde donör aracı sahneden temizler veya gizler, kamerayı ana araca odaklar
  if (donorRoot) {
    scene.remove(donorRoot);
    disposeObject3D(donorRoot);
    donorRoot = null;
    donorVehicleId = null;
  }
  if (g20Root) {
    frameCarInView(g20Root);
  }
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
document.getElementById('pickModeCancel').addEventListener('click', cancelPickMode);

renderer.domElement.addEventListener('click', (e) => {
  if (!pickMode) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pickMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pickMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pickMouse, camera);
  if (!donorRoot) return;
  const hits = raycaster.intersectObject(donorRoot, true);
  if (hits.length === 0) return;
  const mesh = hits[0].object;
  if (!mesh.isMesh) return;
  const idx = pendingDonorMeshes.indexOf(mesh);
  if (idx >= 0) { pendingDonorMeshes.splice(idx, 1); setMeshHighlighted(mesh, false); }
  else { pendingDonorMeshes.push(mesh); setMeshHighlighted(mesh, true); }
  renderDonorMeshList(document.getElementById('donorMeshSearch').value);
});

/* Skinli (kemikli) bir mesh'in vertekslerini GÜNCEL poza göre dünya-uzayına
   "pişirir" (bake) ve statik (kemiksiz) yeni bir geometri döndürür. Sadece
   temel/stabil Three.js özelliklerini kullanır (skeleton.bones, boneInverses,
   bindMatrix) — üst seviye kolaylık fonksiyonlarına (daha önce bizi yanıltan
   boneTransform/applyBoneTransform gibi) bağımlı DEĞİLDİR. Formül, Three.js'in
   kendi skinning shader'ıyla birebir aynıdır:
     dünya konumu = mesh.matrixWorld * bindMatrixInverse *
                    Σ( ağırlık_i * (kemik_i.matrixWorld * kemikTersi_i) * bindMatrix * yerelKonum )
*/
function bakeSkinnedGeometryToWorldSpace(mesh) {
  const geom = mesh.geometry;
  const posAttr = geom.attributes.position;
  const skinIndexAttr = geom.attributes.skinIndex;
  const skinWeightAttr = geom.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const boneInverses = mesh.skeleton.boneInverses;
  const bindMatrix = mesh.bindMatrix;
  const bindMatrixInverse = mesh.bindMatrixInverse;

  if (!skinIndexAttr || !skinWeightAttr) return geom.clone().applyMatrix4 ? geom.clone() : geom; // güvenlik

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
      console.warn(`[parça yerleştirme] "${obj.name || '(isimsiz)'}" mesh'i tamamen saydam (opacity≈0) olduğu için atlandı — muhtemelen cam/pencere yüzeyiydi, yanlışlıkla seçilmiş olabilir.`);
      return; // bu mesh'i gruba dahil etme
    }
    if (obj.isSkinnedMesh) {
      // Skinli mesh: vertekslerini şu anki poza göre dünya-uzayına pişirip
      // düz (kemiksiz) bir THREE.Mesh olarak, IDENTITY transform ile ekle —
      // geometri zaten dünya-uzayında olduğu için ekstra pozisyon/döndürme/
      // ölçek uygulamaya gerek yok.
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
   hedef aracın genel boyutuna oranlı bir başlangıç ölçeği ve tavan üstünde
   bir konum verir; kesin yeri kullanıcı gizmo ile kendi sürükler. */
function roughPlaceNearTarget(group) {
  const targetBox = new THREE.Box3().setFromObject(g20Root);
  const targetSphere = new THREE.Sphere();
  targetBox.getBoundingSphere(targetSphere);

  const srcBox = new THREE.Box3().setFromObject(group);
  const srcSphere = new THREE.Sphere();
  srcBox.getBoundingSphere(srcSphere);

  const hasSkinned = group.children.some((c) => c.isSkinnedMesh);
  let scale;
  if (srcSphere.radius > 0 && Number.isFinite(srcSphere.radius)) {
    scale = (targetSphere.radius * 0.35) / srcSphere.radius;
  } else {
    scale = 1;
    console.warn('[parça yerleştirme] kaynak parçanın boyutu hesaplanamadı (yarıçap: ' + srcSphere.radius + '), ölçek 1 olarak bırakıldı — parça çok küçük/büyük görünebilir, Ölçek modundan elle ayarlayın.');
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

  console.log(
    `[parça yerleştirme] mesh sayısı: ${group.children.length}${hasSkinned ? ' (İÇLERİNDE SKİNLİ/KEMİKLİ MESH VAR — boyut/konum hatalı olabilir)' : ''}\n` +
    `  hedef araç yarıçapı: ${targetSphere.radius.toFixed(4)}\n` +
    `  kaynak parça yarıçapı (ölçeksiz): ${srcSphere.radius.toFixed(4)}\n` +
    `  uygulanan ölçek: ${scale.toFixed(4)} | son konum: (${group.position.x.toFixed(3)}, ${group.position.y.toFixed(3)}, ${group.position.z.toFixed(3)})`
  );
}

/* Kaynak araçtan gelen malzeme çok koyu/siyaha yakınsa (veya sahne ışığı o
   bölgeye az ulaşıyorsa) parça siyah arka planla karışıp görünmez olabiliyor.
   Bu yüzden yeni eklenen her özel parçanın malzemesini (donörün paylaşılan
   malzemesini bozmamak için KLONLAYARAK) makul, görünür bir varsayılana
   normalize ediyoruz. */
function normalizeCustomPartMaterials(group) {
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.visible = true;
    obj.frustumCulled = false; // kamera hesaplamasıyla yanlışlıkla "görünmüyor" sayılmasın diye tamamen kapat
    obj.renderOrder = 500; // her zaman geç (üstte) çizilsin, başka bir şeyin arkasında kalmasın
    if (obj.geometry) {
      obj.geometry.computeVertexNormals(); // her zaman yeniden hesapla — eski/bozuk normal ışıklandırmayı bozup mesh'i karanlık/görünmez yapabiliyordu
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const s = new THREE.Vector3();
      obj.geometry.boundingBox.getSize(s);
      console.log(`[parça yerleştirme] "${obj.name || '(isimsiz)'}" yerel geometri boyutu (x,y,z): (${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})`);
    }
    // Işıktan/ortam yansımasından etkilenmeyen (MeshBasicMaterial) ama
    // KAYNAK PARÇANIN KENDİ RENGİNİ koruyan bir malzeme. NOT: dokuyu (map)
    // KASITLI OLARAK kullanmıyoruz — bazı kaynak araçların (Fiat Egea, Honda)
    // doku verisi yeni malzemeye aktarılınca render'ı tamamen bozup mesh'i
    // görünmez yapıyordu (BMW/G20 dokularında bu sorun yoktu). Sadece renk
    // her zaman güvenli.
    const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    obj.material = new THREE.MeshBasicMaterial({
      color: origMat && origMat.color ? origMat.color.clone() : 0xc7cbd0,
      side: THREE.DoubleSide,
    });
  });
}

async function finishPartSelection() {
  if (!pickMode) return;
  const name = pickMode.name;
  if (pendingDonorMeshes.length === 0) {
    alert('Önce en az bir yüzeye tıklayarak parçayı seçin.');
    return;
  }
  console.log(`[parça yerleştirme] seçilen mesh'ler: ` + pendingDonorMeshes.map((m) => `"${m.name || '(isimsiz)'}" (skinli: ${!!m.isSkinnedMesh}, vertex: ${m.geometry ? m.geometry.attributes.position.count : '?'})`).join(', '));
  const group = buildDetachedGroupFromMeshes(pendingDonorMeshes, donorRoot);
  if (group.children.length === 0) {
    alert('Seçtiğiniz yüzey(ler) tamamen saydam (muhtemelen cam/pencere) olduğu için hiçbiri eklenmedi. Lütfen aracın boyalı/katı yüzeyine tıklayın.');
    return;
  }
  scene.add(group);
  normalizeCustomPartMaterials(group);
  roughPlaceNearTarget(group);
  g20Root.attach(group);
  frameCarInView(g20Root); // artık g20Root'un çocuğu olan yeni parçayı da kapsayacak şekilde yakınlaştır

  // HER ZAMAN görünen, malzemeden bağımsız kırmızı çerçeve kutusu — parçanın
  // gerçekten sahnede nerede olduğunu kesin şekilde göstermek için.
  if (partHelpers[name]) { scene.remove(partHelpers[name]); }
  const helper = new THREE.BoxHelper(group, 0xff2222);
  helper.material.depthTest = false;
  helper.material.transparent = true;
  helper.renderOrder = 999;
  scene.add(helper);
  partHelpers[name] = helper;

  if (customParts[name] && customParts[name].group) {
    scene.remove(customParts[name].group);
    disposeObject3D(customParts[name].group);
  }
  customParts[name] = { donorVehicleId, donorMeshes: pendingDonorMeshes.slice(), group, installed: true };

  console.log(
    `[parça yerleştirme] son durum → group.visible: ${group.visible}, group.parent === g20Root: ${group.parent === g20Root}\n` +
    group.children.map((c, i) => {
      const mat = Array.isArray(c.material) ? c.material[0] : c.material;
      return `  çocuk ${i}: visible=${c.visible}, geometri vertex=${c.geometry ? c.geometry.attributes.position.count : '?'}, malzeme=${mat ? mat.type : 'YOK'}, malzeme.visible=${mat ? mat.visible : '?'}, opacity=${mat ? mat.opacity : '?'}, transparent=${mat ? mat.transparent : '?'}`;
    }).join('\n')
  );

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

  // Parça sahneye eklendiği an Kalibrasyon Modu'nu açıp bu parçayı seçili
  // yap — kullanıcı hiçbir ek tıklama yapmadan gizmoyu görüp sürükleyebilsin.
  document.getElementById('calibEnable').checked = true;
  document.getElementById('calibControls').style.display = 'block';
  refreshCalibOptions();
  const select = document.getElementById('calibPartSelect');
  select.value = 'custom:' + name;
  onCalibPartChange();
}
document.getElementById('pickModeFinish').addEventListener('click', finishPartSelection);

function deleteCustomPart(name) {
  const part = customParts[name];
  if (!part) return;
  if (part.group) { scene.remove(part.group); disposeObject3D(part.group); }
  if (partHelpers[name]) { scene.remove(partHelpers[name]); delete partHelpers[name]; }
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
  if (partHelpers[name]) partHelpers[name].visible = part.installed;
  if (part.installed) frameCarInView(g20Root);
  renderCustomPartsList();
  refreshCalibOptions();
  updateHud();
}

function refitCustomPart(name) {
  // Otomatik hizalama olmadığı için "sıfırlama" burada sadece parçayı
  // hedefin yanına tekrar kabaca yerleştirir (elle ayarlamayı sıfırlar).
  const part = customParts[name];
  if (!part || !part.group) return;
  scene.attach(part.group);
  roughPlaceNearTarget(part.group);
  g20Root.attach(part.group);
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
   PARÇA DEĞİŞTİRME (yalnızca G20 üzerinde çalışır)
===================================================================== */
const partState = {};

async function ensureG80Loaded() {
  if (g80Source) return g80Source;
  showLoader('G80 M3 parça kütüphanesi yükleniyor');
  const root = await loadGLTF(G80_PARTS_PATH, (xhr) => { if (xhr.total) updateLoader(xhr.loaded / xhr.total); });
  root.updateMatrixWorld(true);
  g80Source = root;
  hideLoader();
  return root;
}

async function togglePart(key, install) {
  if (currentVehicleId !== 'g20') return; // güvenlik: bu özellik yalnızca G20'de çalışır
  const def = PART_DEFS[key];
  if (!partState[key]) {
    partState[key] = { installed: false, g20Meshes: collectByPredicate(g20Root, def.g20), g80Group: null };
  }
  const st = partState[key];

  if (install) {
    await ensureG80Loaded();
    if (!st.g80Group) {
      const g80Group = buildDetachedGroup(g80Source, def.g80);
      if (g80Group.children.length === 0) {
        console.warn(`'${key}' için G80 tarafında eşleşen mesh bulunamadı.`);
        return;
      }
      g20Root.updateMatrixWorld(true);
      if (st.g20Meshes.length === 0) {
        console.warn(`'${key}' için G20 tarafında eşleşen mesh bulunamadı — kaldırılacak parça yok.`);
      }
      const g20Box = unionWorldBox(st.g20Meshes);
      const g20SphereDbg = new THREE.Sphere();
      g20Box.getBoundingSphere(g20SphereDbg);

      scene.add(g80Group);
      const g80BoxDbg = new THREE.Box3().setFromObject(g80Group);
      const g80SphereDbg = new THREE.Sphere();
      g80BoxDbg.getBoundingSphere(g80SphereDbg);

      autoFitGroupToBox(g80Group, g20Box);
      console.log(
        `[${key}] G20 eşleşen mesh: ${st.g20Meshes.length} | G80 eşleşen mesh: ${g80Group.children.length}\n` +
        `  G20 hedef küre → yarıçap: ${g20SphereDbg.radius.toFixed(4)}, merkez: (${g20SphereDbg.center.x.toFixed(3)}, ${g20SphereDbg.center.y.toFixed(3)}, ${g20SphereDbg.center.z.toFixed(3)})\n` +
        `  G80 kaynak küre (ölçeksiz) → yarıçap: ${g80SphereDbg.radius.toFixed(4)}\n` +
        `  Uygulanan ölçek: ${g80Group.scale.x.toFixed(4)} | yeni konum: (${g80Group.position.x.toFixed(3)}, ${g80Group.position.y.toFixed(3)}, ${g80Group.position.z.toFixed(3)})`
      );
      g20Root.attach(g80Group);
      applySavedCalibration(key, g80Group);

      applyPaintToGroup(g80Group);
      st.g80Group = g80Group;
    }
    st.g80Group.visible = true;
    st.g20Meshes.forEach((m) => (m.visible = false));
    st.installed = true;
  } else {
    if (st.g80Group) st.g80Group.visible = false;
    st.g20Meshes.forEach((m) => (m.visible = true));
    st.installed = false;
  }
  updateHeadlightState();
  updateHud();
}

function refitPart(key) {
  const st = partState[key];
  if (!st || !st.g80Group) return;
  g20Root.updateMatrixWorld(true);
  const g20Box = unionWorldBox(st.g20Meshes);
  scene.attach(st.g80Group);
  autoFitGroupToBox(st.g80Group, g20Box);
  g20Root.attach(st.g80Group);
}

function refitSpoiler() {
  if (!spoilerGroup) return;
  g20Root.updateMatrixWorld(true);
  const bootMeshes = collectByPredicate(g20Root, (n) => SET_REAR.has(n));
  const anchorBox = bootMeshes.length ? unionWorldBox(bootMeshes) : new THREE.Box3().setFromObject(g20Root);
  scene.attach(spoilerGroup);
  autoFitGroupToBox(spoilerGroup, anchorBox);
  const anchorSphere = new THREE.Sphere();
  anchorBox.getBoundingSphere(anchorSphere);
  const box2 = new THREE.Box3().setFromObject(spoilerGroup);
  spoilerGroup.position.y += (anchorBox.max.y - box2.max.y) + 0.02;
  g20Root.attach(spoilerGroup);
}

let spoilerGroup = null;
async function toggleSpoiler(install) {
  if (currentVehicleId !== 'g20') return;
  if (install) {
    await ensureG80Loaded();
    if (!spoilerGroup) {
      spoilerGroup = buildDetachedGroup(g80Source, isG80Spoiler);
      if (spoilerGroup.children.length > 0) {
        g20Root.updateMatrixWorld(true);
        const bootMeshes = collectByPredicate(g20Root, (n) => SET_REAR.has(n));
        const anchorBox = bootMeshes.length ? unionWorldBox(bootMeshes) : new THREE.Box3().setFromObject(g20Root);

        scene.add(spoilerGroup);
        autoFitGroupToBox(spoilerGroup, anchorBox);
        const box2 = new THREE.Box3().setFromObject(spoilerGroup);
        spoilerGroup.position.y += (anchorBox.max.y - box2.max.y) + 0.02;

        g20Root.attach(spoilerGroup);
        applySavedCalibration('spoiler', spoilerGroup);
        applyPaintToGroup(spoilerGroup, true);
      }
    }
    if (spoilerGroup) spoilerGroup.visible = true;
  } else if (spoilerGroup) {
    spoilerGroup.visible = false;
  }
  updateHud();
}

/* =====================================================================
   BOYA / JANT / FARLAR / ARAÇ KAPLAMA
===================================================================== */
const state = { paint: null, paintName: null, rim: null, rimName: null, lights: false, wrapTexture: null, wrapFileName: null, wrapScale: 1, wrapOffset: new THREE.Vector3(0, 0, 0) };
const headlightPointLights = [];

const PAINT_METALNESS = 0.55;
const PAINT_ROUGHNESS = 0.18;

/* =====================================================================
   TRIPLANAR KAPLAMA PROJEKSİYONU
===================================================================== */
let wrapBoxMin = new THREE.Vector3(0, 0, 0);
let wrapBoxSize = new THREE.Vector3(1, 1, 1);
const wrapMaterials = new Set();

function recomputeWrapBox() {
  if (!g20Root) return;
  const box = new THREE.Box3().setFromObject(g20Root);
  const size = new THREE.Vector3();
  box.getSize(size);
  wrapBoxMin.copy(box.min);
  wrapBoxSize.set(Math.max(size.x, 0.001), Math.max(size.y, 0.001), Math.max(size.z, 0.001));
}

function ensureTriplanarShader(mat) {
  if (mat.userData.triplanarInstalled) return;
  mat.userData.triplanarInstalled = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWrapTex = { value: state.wrapTexture };
    shader.uniforms.uWrapEnabled = { value: state.wrapTexture ? 1.0 : 0.0 };
    shader.uniforms.uBoxMin = { value: wrapBoxMin.clone() };
    shader.uniforms.uBoxSize = { value: wrapBoxSize.clone() };
    shader.uniforms.uWrapScale = { value: state.wrapScale };
    shader.uniforms.uWrapOffset = { value: state.wrapOffset.clone() };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorldPosTri;\nvarying vec3 vWorldNormalTri;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWorldPosTri = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormalTri = normalize(mat3(modelMatrix) * objectNormal);`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorldPosTri;\nvarying vec3 vWorldNormalTri;\nuniform sampler2D uWrapTex;\nuniform float uWrapEnabled;\nuniform vec3 uBoxMin;\nuniform vec3 uBoxSize;\nuniform float uWrapScale;\nuniform vec3 uWrapOffset;`)
      .replace('#include <map_fragment>', `
        {
          vec3 n = abs(normalize(vWorldNormalTri));
          n = n / (n.x + n.y + n.z + 1e-5);
          vec3 uvw = (vWorldPosTri - uWrapOffset - uBoxMin) / uBoxSize;
          vec3 centeredUvw = (uvw - 0.5) * uWrapScale + 0.5;
          vec4 texX = texture2D(uWrapTex, centeredUvw.zy);
          vec4 texY = texture2D(uWrapTex, centeredUvw.xz);
          vec4 texZ = texture2D(uWrapTex, centeredUvw.xy);
          vec4 triColor = texX * n.x + texY * n.y + texZ * n.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, triColor.rgb, uWrapEnabled);
        }
      `);

    mat.userData.shaderRef = shader;
  };
  mat.needsUpdate = true;
}

function updateTriplanarUniforms(mat) {
  wrapMaterials.add(mat);
  const shader = mat.userData.shaderRef;
  if (!shader) return;
  shader.uniforms.uWrapEnabled.value = state.wrapTexture ? 1.0 : 0.0;
  if (state.wrapTexture) shader.uniforms.uWrapTex.value = state.wrapTexture;
  shader.uniforms.uBoxMin.value.copy(wrapBoxMin);
  shader.uniforms.uBoxSize.value.copy(wrapBoxSize);
  shader.uniforms.uWrapScale.value = state.wrapScale;
  shader.uniforms.uWrapOffset.value.copy(state.wrapOffset);
}

function liveUpdateWrapOffset() {
  wrapMaterials.forEach((mat) => {
    const shader = mat.userData.shaderRef;
    if (shader) shader.uniforms.uWrapOffset.value.copy(state.wrapOffset);
  });
}

function applyPaintOrWrapToMaterial(mat) {
  ensureTriplanarShader(mat);
  updateTriplanarUniforms(mat);
  if (mat.color) mat.color.set(state.wrapTexture ? 0xffffff : (state.paint || 0xffffff));
  if ('metalness' in mat) mat.metalness = PAINT_METALNESS;
  if ('roughness' in mat) mat.roughness = PAINT_ROUGHNESS;
}

function applyPaintToGroup(group, carbonOnly) {
  if (!state.paint && !state.wrapTexture) return;
  recomputeWrapBox();
  const meshes = collectByPredicate(group, isG80ExteriorPaint);
  uniqueMaterials(meshes).forEach(applyPaintOrWrapToMaterial);
}

function applyPaint() {
  if (currentVehicleId !== 'g20') return;
  if (!state.paint && !state.wrapTexture) return;
  recomputeWrapBox();
  const g20PaintMeshes = collectByPredicate(g20Root, (n) => SET_PAINT.has(n));
  uniqueMaterials(g20PaintMeshes).forEach(applyPaintOrWrapToMaterial);
  Object.values(partState).forEach((st) => { if (st.g80Group) applyPaintToGroup(st.g80Group); });
  updateHud();
}

function applyRim() {
  if (currentVehicleId !== 'g20') return;
  if (!state.rim) return;
  const meshes = collectByPredicate(g20Root, isG20Rim);
  uniqueMaterials(meshes).forEach((mat) => {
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
  if (!g20Root) return;

  let beamMeshes = [];
  const hlState = partState.headlights;
  if (hlState && hlState.installed && hlState.g80Group) {
    beamMeshes = collectByPredicate(hlState.g80Group, isHeadlightBeam);
    uniqueMaterials(beamMeshes).forEach((mat) => {
      if ('emissive' in mat) {
        mat.emissive.set(state.lights ? 0xfff2c8 : 0x000000);
        mat.emissiveIntensity = state.lights ? 2.4 : 0;
      }
    });
  } else if (currentVehicleId === 'g20') {
    const g20Lights = collectByPredicate(g20Root, (n) => SET_HEADLIGHTS.has(n));
    uniqueMaterials(g20Lights).forEach((mat) => {
      if ('emissive' in mat) {
        mat.emissive.set(state.lights ? 0xfff6d8 : 0x000000);
        mat.emissiveIntensity = state.lights ? 1.6 : 0;
      }
    });
    beamMeshes = g20Lights;
  }

  const seenSides = {};
  beamMeshes.forEach((m) => {
    const side = /_l[._]|headlight_l/i.test(m.name) ? 'L' : 'R';
    if (seenSides[side]) return;
    seenSides[side] = true;
    const box = computeWorldBox(m);
    const c = new THREE.Vector3();
    box.getCenter(c);
    const light = new THREE.PointLight(0xfff2c8, 3, 4, 2);
    light.position.copy(c);
    light.visible = state.lights;
    scene.add(light);
    headlightPointLights.push(light);
  });
}

/* =====================================================================
   HUD
===================================================================== */
function updateHud() {
  const installedLabels = Object.keys(partState)
    .filter((k) => partState[k].installed)
    .map((k) => PART_DEFS[k].label);
  document.getElementById('hudParts').textContent = installedLabels.length ? installedLabels.join(', ') : 'Yok';
  document.getElementById('hudPaint').textContent = state.wrapTexture ? `Kaplama: ${state.wrapFileName || 'resim'}` : (state.paintName || '—');
  document.getElementById('hudRim').textContent = state.rimName || '—';
  document.getElementById('hudLights').textContent = state.lights ? 'Açık' : 'Kapalı';
}

/* =====================================================================
   UI BAĞLAMA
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
        applyRim();
      } else {
        if (state.wrapTexture) {
          state.wrapTexture.dispose();
          state.wrapTexture = null;
          state.wrapFileName = null;
          const wu = document.getElementById('wrapUpload'); if (wu) wu.value = '';
          const wpw = document.getElementById('wrapPreviewWrap'); if (wpw) wpw.style.display = 'none';
          const wr = document.getElementById('wrapRemove'); if (wr) wr.style.display = 'none';
          const wsw = document.getElementById('wrapScaleWrap'); if (wsw) wsw.style.display = 'none';
        }
        state.paint = c.hex; state.paintName = c.name;
        applyPaint();
      }
    });
    container.appendChild(el);
  });
}
buildSwatches('paintSwatches', PAINT_COLORS, 'paint');
buildSwatches('rimSwatches', RIM_COLORS, 'rim');

document.getElementById('paintCustom').addEventListener('input', (e) => {
  document.querySelectorAll('#paintSwatches .swatch').forEach((s) => s.classList.remove('is-active'));
  if (state.wrapTexture) {
    state.wrapTexture.dispose();
    state.wrapTexture = null;
    state.wrapFileName = null;
    document.getElementById('wrapUpload').value = '';
    document.getElementById('wrapPreviewWrap').style.display = 'none';
    document.getElementById('wrapRemove').style.display = 'none';
    document.getElementById('wrapScaleWrap').style.display = 'none';
  }
  state.paint = e.target.value;
  state.paintName = 'Özel';
  applyPaint();
});

/* =====================================================================
   ARAÇ KAPLAMA (yüklenen resmi gövde dokusuna uygular)
===================================================================== */
const textureLoader = new THREE.TextureLoader();
document.getElementById('wrapUpload').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const dataUrl = ev.target.result;
    textureLoader.load(dataUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      if (state.wrapTexture) state.wrapTexture.dispose();
      state.wrapTexture = tex;
      state.wrapFileName = file.name;
      applyPaint();

      document.getElementById('wrapPreview').src = dataUrl;
      document.getElementById('wrapFileName').textContent = file.name;
      document.getElementById('wrapPreviewWrap').style.display = 'flex';
      document.getElementById('wrapRemove').style.display = 'block';
      document.getElementById('wrapScaleWrap').style.display = 'block';
      document.querySelectorAll('#paintSwatches .swatch').forEach((s) => s.classList.remove('is-active'));
    });
  };
  reader.readAsDataURL(file);
});

document.getElementById('wrapScale').addEventListener('input', (e) => {
  state.wrapScale = parseFloat(e.target.value);
  document.getElementById('wrapScaleValue').textContent = state.wrapScale.toFixed(2);
  applyPaint();
});

/* Sahnede sürükleyerek kaplamayı konumlandırma */
let wrapDragActive = false;
let wrapDragLast = null;
const _dragRight = new THREE.Vector3();
const _dragUp = new THREE.Vector3();

document.getElementById('wrapDragMode').addEventListener('change', (e) => {
  wrapDragActive = e.target.checked;
  controls.enabled = !wrapDragActive;
});

document.getElementById('wrapOffsetReset').addEventListener('click', () => {
  state.wrapOffset.set(0, 0, 0);
  liveUpdateWrapOffset();
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!wrapDragActive) return;
  wrapDragLast = { x: e.clientX, y: e.clientY };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!wrapDragActive || !wrapDragLast) return;
  const dx = e.clientX - wrapDragLast.x;
  const dy = e.clientY - wrapDragLast.y;
  wrapDragLast = { x: e.clientX, y: e.clientY };

  _dragRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _dragUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

  const panSpeed = 1.2;
  const dxWorld = (dx / renderer.domElement.clientWidth) * wrapBoxSize.x * panSpeed;
  const dyWorld = (dy / renderer.domElement.clientHeight) * wrapBoxSize.y * panSpeed;

  state.wrapOffset.addScaledVector(_dragRight, dxWorld);
  state.wrapOffset.addScaledVector(_dragUp, -dyWorld);
  liveUpdateWrapOffset();
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (wrapDragLast) { try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (err) {} }
  wrapDragLast = null;
});

document.getElementById('wrapRemove').addEventListener('click', () => {
  if (state.wrapTexture) { state.wrapTexture.dispose(); state.wrapTexture = null; }
  state.wrapFileName = null;
  state.wrapOffset.set(0, 0, 0);
  document.getElementById('wrapUpload').value = '';
  document.getElementById('wrapPreviewWrap').style.display = 'none';
  document.getElementById('wrapRemove').style.display = 'none';
  document.getElementById('wrapScaleWrap').style.display = 'none';
  const dragToggle = document.getElementById('wrapDragMode');
  dragToggle.checked = false;
  wrapDragActive = false;
  controls.enabled = true;
  applyPaint();
});

const partLoadHint = document.getElementById('partLoadHint');
function bindPartToggle(elId, key) {
  document.getElementById(elId).addEventListener('change', async (e) => {
    partLoadHint.textContent = e.target.checked ? `${PART_DEFS[key].label} takılıyor…` : '';
    await togglePart(key, e.target.checked);
    partLoadHint.textContent = '';
    refreshCalibOptions();
  });
}
bindPartToggle('partFrontBumper', 'frontBumper');
bindPartToggle('partRearBumper', 'rearBumper');
bindPartToggle('partHeadlights', 'headlights');

document.getElementById('partSpoiler').addEventListener('change', async (e) => {
  partLoadHint.textContent = e.target.checked ? 'Karbon spoiler takılıyor…' : '';
  await toggleSpoiler(e.target.checked);
  partLoadHint.textContent = '';
  refreshCalibOptions();
});

/* =====================================================================
   KALİBRASYON MODU
===================================================================== */
const CALIB_LABELS = {
  frontBumper: 'Ön Tampon & Izgara',
  rearBumper: 'Arka Tampon',
  headlights: 'Farlar',
  spoiler: 'Karbon Arka Spoiler',
};
function getCalibGroup(key) {
  if (key && key.startsWith('custom:')) {
    const part = customParts[key.slice(7)];
    return part ? part.group : null;
  }
  if (key === 'spoiler') return spoilerGroup;
  return partState[key] ? partState[key].g80Group : null;
}
function refreshCalibOptions() {
  const select = document.getElementById('calibPartSelect');
  const prev = select.value;
  select.innerHTML = '';
  Object.keys(CALIB_LABELS).forEach((key) => {
    const group = getCalibGroup(key);
    if (group && group.visible) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = CALIB_LABELS[key];
      select.appendChild(opt);
    }
  });
  Object.entries(customParts).forEach(([name, part]) => {
    if (part.installed && part.group) {
      const opt = document.createElement('option');
      opt.value = 'custom:' + name;
      opt.textContent = `${name} (özel)`;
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
document.getElementById('calibEnable').addEventListener('change', (e) => {
  const on = e.target.checked;
  document.getElementById('calibControls').style.display = on ? 'block' : 'none';
  if (on) { refreshCalibOptions(); } else { transformControls.detach(); }
});

function frameCarInView(carObject) {
  const panelEl = document.querySelector('.panel');
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;

  const box = new THREE.Box3().setFromObject(carObject);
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

const debugMaterial = new THREE.MeshBasicMaterial({ color: 0x39ff6a, wireframe: true, depthTest: false });
let debugOriginalMaterials = null;
document.getElementById('debugWireframe').addEventListener('change', (e) => {
  const allGroups = [...Object.values(partState).map((s) => s.g80Group), spoilerGroup, ...Object.values(customParts).map((p) => p.group)].filter(Boolean);
  if (e.target.checked) {
    debugOriginalMaterials = new Map();
    allGroups.forEach((g) => g.traverse((o) => {
      if (o.isMesh) { debugOriginalMaterials.set(o, o.material); o.material = debugMaterial; }
    }));
    console.log(`Tel kafes modu açık — sahnede ${allGroups.reduce((n, g) => n + g.children.length, 0)} takılı M3 parça grubu mesh'i yeşil tel kafes olarak gösteriliyor.`);
  } else if (debugOriginalMaterials) {
    debugOriginalMaterials.forEach((mat, obj) => { obj.material = mat; });
    debugOriginalMaterials = null;
  }
});
document.getElementById('calibPartSelect').addEventListener('change', onCalibPartChange);
document.getElementById('calibModeSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  [...e.currentTarget.children].forEach((b) => b.classList.toggle('is-active', b === btn));
  transformControls.setMode(btn.dataset.mode);
});
document.getElementById('calibCopy').addEventListener('click', () => {
  const key = document.getElementById('calibPartSelect').value;
  const group = getCalibGroup(key);
  if (!group) return;
  const p = group.position, r = group.rotation, s = group.scale;
  const fmt = (n) => Math.round(n * 10000) / 10000;
  const isCustom = key.startsWith('custom:');
  const label = isCustom ? key.slice(7) : key;
  const values = `{ position:[${fmt(p.x)},${fmt(p.y)},${fmt(p.z)}], rotation:[${fmt(r.x)},${fmt(r.y)},${fmt(r.z)}], scale:[${fmt(s.x)},${fmt(s.y)},${fmt(s.z)}] }`;
  const snippet = isCustom ? values : `${key}: ${values},`;
  navigator.clipboard.writeText(snippet).then(() => {
    const toast = document.getElementById('calibToast');
    toast.classList.add('is-visible');
    setTimeout(() => toast.classList.remove('is-visible'), 2200);
  });
  console.log(`"${label}" için kopyalanan değerler:\n` + snippet + (isCustom ? '\n(Bu özel parça bir oturum içindir; main.js\'e eklemeye gerek yok, sadece not almak isterseniz kopyalandı.)' : ''));
});
document.getElementById('calibReset').addEventListener('click', () => {
  const key = document.getElementById('calibPartSelect').value;
  if (!key) return;
  if (key === 'spoiler') refitSpoiler();
  else if (key.startsWith('custom:')) refitCustomPart(key.slice(7));
  else refitPart(key);
  transformControls.attach(getCalibGroup(key));
});

document.getElementById('toggleLights').addEventListener('change', (e) => {
  state.lights = e.target.checked;
  updateHeadlightState();
  updateHud();
});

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

document.getElementById('exportPng').addEventListener('click', () => {
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bmw-g20-m3-configurator.png';
  a.click();
});

document.getElementById('exportConfig').addEventListener('click', () => {
  const installed = Object.keys(partState).filter((k) => partState[k].installed).map((k) => PART_DEFS[k].label);
  const lines = [
    `ARAÇ: ${document.getElementById('hudVehicle').textContent}`,
    `TAKILI M3 PARÇALARI: ${installed.length ? installed.join(', ') : 'Yok'}`,
    `KARBON SPOİLER: ${spoilerGroup && spoilerGroup.visible ? 'Takılı' : 'Yok'}`,
    `BOYA: ${state.wrapTexture ? `Kaplama (${state.wrapFileName || 'resim'})` : (state.paintName || 'Varsayılan')}`,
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
  if (g20Root) frameCarInView(g20Root);
});
window.addEventListener('orientationchange', () => {
  setTimeout(() => { if (g20Root) frameCarInView(g20Root); }, 250);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (state.autoRotate && g20Root) g20Root.rotation.y += dt * 0.35;
  controls.update();
  Object.values(partHelpers).forEach((h) => h.update());
  renderer.render(scene, camera);
}
animate();

/* =====================================================================
   BAŞLANGIÇ
===================================================================== */
let baseGroundY = 0;
(async function init() {
  vehicleManifest = await loadVehicleManifest();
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

document.getElementById('heightAdjust').addEventListener('input', (e) => {
  const offset = parseFloat(e.target.value);
  document.getElementById('heightValue').textContent = offset.toFixed(2);
  if (g20Root) g20Root.position.y = baseGroundY + offset;
});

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