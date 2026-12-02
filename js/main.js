/**
 * main.js — Inisialisasi Three.js, pencahayaan, dan animation loop
 * Smart Solar Bus Stop 3D — Halte Alun-Alun Bandung (Real-Life Urban Implementation)
 * Kelompok 3 • Fisika 5C
 */

// ============================================================
// VARIABEL GLOBAL THREE.JS
// ============================================================
let scene, camera, renderer, controls;
const clock = new THREE.Clock();

// Lampu-lampu utama
let ambientLight, sunLight, hemiLight, shelterCeilingLight, signPointLight, panicPointLight;

// ============================================================
// PENCAHAYAAN ARSITEKTURAL & LINGKUNGAN
// ============================================================
function setupLighting() {
  // Cahaya langit lembut
  hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.75);
  scene.add(hemiLight);

  // Cahaya ambient pengisi bayangan
  ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(ambientLight);

  // Sinar Matahari langsung (arah Timur Laut menuju atap kemiringan 10° Utara)
  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
  sunLight.position.set(4.5, 9.5, -6.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width  = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far  = 25;
  const d = 6.5;
  sunLight.shadow.camera.left   = -d; sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top    =  d; sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Lampu LED linier plafon halte (otomasi redup/terang dengan radar)
  shelterCeilingLight = new THREE.PointLight(0xfef08a, 0.15, 8.0);
  shelterCeilingLight.position.set(0, 2.65, 0.0);
  scene.add(shelterCeilingLight);

  // Aksen pencahayaan papan nama fasad halte
  signPointLight = new THREE.PointLight(0x38bdf8, 0.30, 4.2);
  signPointLight.position.set(0, 2.85, 1.45);
  scene.add(signPointLight);

  // Lampu strobo darurat merah SOS
  panicPointLight = new THREE.PointLight(0xff0040, 0, 4.0);
  panicPointLight.position.set(2.64, 1.45, 0.85);
  scene.add(panicPointLight);
}

function applyEnvironmentLighting() {
  if (isNightMode) {
    scene.background = new THREE.Color(0x060b14);
    scene.fog        = new THREE.FogExp2(0x060b14, 0.030);
    hemiLight.intensity    = 0.22;
    ambientLight.intensity = 0.15;
    sunLight.intensity     = 0.10;
    sunLight.color.setHex(0x60a5fa);
    shelterCeilingLight.intensity = 2.6;
    signPointLight.intensity      = 1.1;
    ceilingLedMeshes.forEach(m => { m.emissiveIntensity = 2.4; });
  } else {
    scene.background = new THREE.Color(0x0f172a);
    scene.fog        = new THREE.FogExp2(0x0f172a, 0.020);
    hemiLight.intensity    = 0.80;
    ambientLight.intensity = 0.40;
    sunLight.intensity     = 1.50;
    sunLight.color.setHex(0xfffbeb);
    shelterCeilingLight.intensity = 0.12;
    signPointLight.intensity      = 0.30;
    ceilingLedMeshes.forEach(m => { m.emissiveIntensity = 0.20; });
  }
  updateLcdDisplay(clock.getElapsedTime(), isNightMode);
}

// ============================================================
// INISIALISASI SCENE
// ============================================================
function initScene() {
  const container = document.getElementById('canvas-container');

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f172a);
  scene.fog = new THREE.FogExp2(0x0f172a, 0.020);

  camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.copy(targetCamPos);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
  renderer.toneMapping       = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  // OrbitControls kamera 3D
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  controls.minDistance   = 1.2;
  controls.maxDistance   = 18;
  controls.target.copy(targetLookAt);
  controls.addEventListener('start', () => { cameraAnimating = false; });

  // Grid lantai referensi spasial
  const groundGrid = new THREE.GridHelper(30, 30, 0x334155, 0x1e293b);
  groundGrid.position.y = -0.002;
  scene.add(groundGrid);

  // Pembangunan scene lengkap
  setupLighting();
  buildBusStopModel(scene);
  initHotspotsAndSidebar();
  applyEnvironmentLighting();

  // Sembunyikan loading overlay dengan fade out
  const overlay = document.getElementById('loading-overlay');
  if (overlay) {
    overlay.classList.add('fade-out');
    setTimeout(() => overlay.remove(), 700);
  }

  window.addEventListener('resize', onWindowResize);
  animate();
}

function onWindowResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ============================================================
// ANIMATION LOOP
// ============================================================
let lastLcdUpdate = 0;
let shadersWarmed  = false;

function animate() {
  requestAnimationFrame(animate);
  const dt      = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  // 1. Transisi kamera halus (Smooth LERP)
  if (cameraAnimating) {
    camera.position.lerp(targetCamPos, 0.065);
    controls.target.lerp(targetLookAt, 0.065);
    if (camera.position.distanceTo(targetCamPos) < 0.03 &&
        controls.target.distanceTo(targetLookAt)  < 0.03) {
      cameraAnimating = false;
    }
  }

  // 2. Partikel aliran daya listrik konduit EMT
  energyParticles.forEach(p => {
    if (p.type === 'charge' && isNightMode) { p.mesh.visible = false; return; }
    p.mesh.visible = true;
    const t   = (elapsed * p.speed + p.offset) % 1;
    const pos = p.curve.getPointAt(t);
    p.mesh.position.copy(pos);
  });

  // 3. Efek strobo alarm darurat SOS
  //    `visible` tidak pernah diubah (jumlah lampu konstan) -> tidak ada rekompilasi shader.
  if (panicActiveTimer > 0) {
    panicActiveTimer -= dt;
    const flash = Math.sin(elapsed * 24) > 0;
    panicPointLight.intensity = flash ? 3.8 : 0.2;
    panicHaloMesh.material.opacity = flash ? 0.95 : 0.1;
    panicHaloMesh.scale.setScalar(1 + (Math.sin(elapsed * 16) + 1) * 0.40);
  } else {
    panicPointLight.intensity = 0;
    panicHaloMesh.material.opacity = 0;
  }

  // 4. Efek status pengisian daya Stop Kontak & USB
  if (chargingActiveTimer > 0) {
    chargingActiveTimer -= dt;
    if (chargingLedRing) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
      chargingLedRing.material.opacity = pulse;
    }
  } else if (chargingLedRing) {
    chargingLedRing.material.color.setHex(0x38bdf8);
    chargingLedRing.material.opacity = 0.85;
  }

  // 5. Pembaruan dinamis Layar PIDS 43" Tengah (Jadwal, Jam, Cuaca & Running Text KRL)
  if (elapsed - lastLcdUpdate > 0.08) {
    updateLcdDisplay(elapsed, isNightMode);
    lastLcdUpdate = elapsed;
  }

  // 6. Hook terpadu untuk sistem simulasi lanjutan (refine2.js) dalam satu loop requestAnimationFrame
  if (typeof window.onRefineTick === 'function') {
    window.onRefineTick(dt, elapsed);
  }

  controls.update();
  updateHotspotsPosition(camera);
  renderer.render(scene, camera);

  // Kompilasi seluruh shader sekali saat idle. Jumlah lampu di scene kini konstan, jadi
  // ganti siang/malam hanya mengubah intensitas dan tidak memicu rekompilasi -> tanpa freeze.
  if (!shadersWarmed) {
    shadersWarmed = true;
    const warm = () => { try { renderer.compile(scene, camera); } catch (e) { /* abaikan */ } };
    if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 4000 });
    else setTimeout(warm, 1500);
  }
}

// ============================================================
// ENTRY POINT
// ============================================================
window.onload = function () {
  try {
    initScene();
  } catch (err) {
    console.error('Gagal memuat scene 3D:', err);
    showToast('Terjadi kesalahan saat memuat scene 3D. Silakan muat ulang halaman.');
  }
};
