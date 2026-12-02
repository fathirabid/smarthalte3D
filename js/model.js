/**
 * model.js — Konstruksi model 3D Halte Surya UPI Bandung (Skala Nyata 1:1)
 * Kelompok 3 · Fisika 5C · MSTR
 *
 * Tata ruang halte (dari Kiri X = -2,75 m ke Kanan X = +2,75 m):
 *  1. ZONA UTILITAS & PENGISIAN DAYA (Kiri, X = -2,65 .. -1,40 m):
 *     - Kabinet Distribusi Daya & Baterai LiFePO4 IP66 di kiri-belakang (X = -2,28 m, Z = -0,98 m)
 *       -> Jauh dari tempat tunggu disabilitas untuk meminimalisir risiko bahaya listrik.
 *     - Stasiun Stop Kontak 220V & USB-C Fast Charging di samping kabinet (X = -1,56 m, Z = -0,90 m)
 *       -> Memiliki ruang berdiri sendiri, tidak menabrak bangku maupun ruang disabilitas.
 *     - Lightbox Peta Koridor di dinding kaca samping kiri bagian depan (X = -2,68 m, Z = +0,12 m).
 *  2. ZONA TUNGGU PENUMPANG & INFORMASI SENTRAL (Tengah, X = -1,15 .. +1,15 m):
 *     - 4 Kursi Bangku Kayu Jati Bersekat Armrest (X = -0,93, -0,31, +0,31, +0,93 m, Z = -0,56 m).
 *     - Layar PIDS 43" Dua Sisi (Gaya KRL) tergantung di bawah rafter tengah (X = 0,00 m, Y = 2,25 m)
 *       -> Batang gantungan berhenti presisi di plafon bawah (Y = 2,76 m), tidak menembus atap/panel surya.
 *  3. ZONA KHUSUS AKSESIBILITAS DISABILITAS (Kanan, X = +1,45 .. +2,65 m):
 *     - Bebas dari panel listrik/kabinet baterai di atasnya.
 *     - Ruang tunggu khusus kursi roda (1,12 × 1,18 m) dengan sandaran lumbar berlapis bantalan,
 *       pegangan tangan stainless berlapis grip biru, tombol panggil bantuan ramah kursi roda,
 *       serta akses langsung ke Ramp Masuk 1,60 m (kanan) dan Ramp + Jembatan Boarding Naik Bus (depan).
 */

// ============================================================
// Referensi global lintas modul (main.js & ui.js)
// ============================================================
let shelterGroup, passengersGroup, energyParticlesGroup, wiringGroup, dimensionsGroup;
let ceilingLedMeshes = [];
let panicButtonMesh, panicHaloMesh;
let solarPanelMaterials = [];
let cctvDomeMesh, cctvBulletMesh, cctvFovGroup;
let chargingSocketMesh, chargingLedRing;
let circuitLabelsGroup;

const swappableMaterials = [];
const energyParticles = [];

// ============================================================
// 1. HELPER: Registrasi material (Mode Standar ↔ Mode X-Ray)
// ============================================================
function registerSwappableMaterial(mesh, fullMat, altMat, xrayOpacity = 0.22) {
  swappableMaterials.push({ mesh, fullMat, altMat, xrayOpacity });
  mesh.material = fullMat;
}

function applyMaterialModes(isAltMode, isXrayMode) {
  swappableMaterials.forEach(item => {
    const targetMat = isAltMode ? item.altMat : item.fullMat;
    item.mesh.material = targetMat;
    if (isXrayMode) {
      targetMat.transparent = true;
      targetMat.opacity = item.xrayOpacity;
      targetMat.depthWrite = item.xrayOpacity > 0.5;
    } else {
      const baseTransparent = targetMat.userData && targetMat.userData.baseTransparent;
      targetMat.transparent = !!baseTransparent;
      targetMat.opacity = baseTransparent ? targetMat.userData.baseOpacity : 1.0;
      targetMat.depthWrite = !baseTransparent;
    }
    targetMat.needsUpdate = true;
  });
  if (circuitLabelsGroup) {
    circuitLabelsGroup.visible = !!isXrayMode;
  }
}

// ============================================================
// 2. HELPER: Badge Anotasi Dimensi 3D
// ============================================================
function createDimensionBadge(mainText, subText, accentColor = '#06b6d4') {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 460, 120, 22);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(mainText, 240, 60);

  ctx.fillStyle = accentColor;
  ctx.font = '600 19px Inter, sans-serif';
  ctx.fillText(subText, 240, 98);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const spriteMat = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.48, 0.44, 1.0);
  return sprite;
}

// ============================================================
// 3. KONSTRUKSI MODEL 3D UTAMA
// ============================================================
function buildBusStopModel(scene) {
  shelterGroup = new THREE.Group();
  scene.add(shelterGroup);

  ceilingLedMeshes.length = 0;
  solarPanelMaterials.length = 0;
  swappableMaterials.length = 0;
  energyParticles.length = 0;

  // — Muat tekstur prosedural dari textures.js —
  const solarTex         = createSolarCellTexture();
  const signTex          = createSignboardTexture();
  const routeTex         = createRouteBoardTexture();
  const woodTex          = createWoodPlankTexture();
  const paverTex         = createPaverTexture();
  paverTex.repeat.set(4.5, 2.2);
  const concreteTex      = createConcreteTexture();
  concreteTex.repeat.set(3, 2);
  const rampSurfTex      = createRampSurfaceTexture();
  rampSurfTex.repeat.set(2, 2);
  const asphaltTex       = createAsphaltTexture();
  asphaltTex.repeat.set(5, 2);
  const kerbYellowTex    = createKerbPaintTexture('yellow');
  const kerbBlackTex     = createKerbPaintTexture('black');
  const hazardTex        = createHazardStripeTexture();
  hazardTex.repeat.set(8, 1);
  const wheelchairBayTex = createWheelchairBayTexture();
  const boardingLandTex  = createBoardingLandingTexture();
  const brailleTex       = createBrailleTexture();
  const soffitTex        = createRoofSoffitTexture();
  soffitTex.repeat.set(6, 1);
  const glassBandTex     = createGlassBandTexture();
  glassBandTex.repeat.set(10, 1);
  const drainGrateTex    = createDrainGrateTexture();
  const cabinetTex       = createCabinetTexture();
  const socketTex        = createChargingStationTexture();
  initDynamicLcdTexture();

  // — Material arsitektural —
  const matPaver = new THREE.MeshStandardMaterial({
    map: paverTex, roughness: 0.86, metalness: 0.04
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    map: concreteTex, roughness: 0.88, metalness: 0.04
  });
  const matRampConcrete = new THREE.MeshStandardMaterial({
    map: rampSurfTex, roughness: 0.90, metalness: 0.04
  });
  const matRoad = new THREE.MeshStandardMaterial({
    map: asphaltTex, roughness: 0.93, metalness: 0.04
  });
  const matSteelCharcoal = new THREE.MeshStandardMaterial({
    color: 0x1e242d, roughness: 0.34, metalness: 0.76
  });
  const matSteelDark = new THREE.MeshStandardMaterial({
    color: 0x151a21, roughness: 0.38, metalness: 0.72
  });
  const matSteelGalv = new THREE.MeshStandardMaterial({
    color: 0x949ca6, roughness: 0.32, metalness: 0.80
  });
  const matRoofDeck = new THREE.MeshStandardMaterial({
    color: 0x2c3644, roughness: 0.42, metalness: 0.52
  });
  const matRoofSoffit = new THREE.MeshStandardMaterial({
    map: soffitTex, roughness: 0.42, metalness: 0.36
  });
  const matGlassFull = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe, roughness: 0.06, metalness: 0.05,
    transparent: true, opacity: 0.33, transmission: 0.58, ior: 1.5
  });
  matGlassFull.userData = { baseTransparent: true, baseOpacity: 0.33 };

  const matBenchWood = new THREE.MeshStandardMaterial({
    map: woodTex, roughness: 0.46, metalness: 0.05
  });
  const matTactileGuide = new THREE.MeshStandardMaterial({
    color: 0xfacc15, roughness: 0.45, metalness: 0.08
  });
  const matTactileWarn = new THREE.MeshStandardMaterial({
    color: 0xeab308, roughness: 0.42, metalness: 0.10
  });
  const matTactileGrout = new THREE.MeshStandardMaterial({
    color: 0x475569, roughness: 0.92, metalness: 0.02
  });
  const matAluminum = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1, roughness: 0.25, metalness: 0.88
  });
  const matStainless = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, roughness: 0.20, metalness: 0.92
  });
  const matRubberBlack = new THREE.MeshStandardMaterial({
    color: 0x17191c, roughness: 0.85, metalness: 0.05
  });
  const matBlueAccent = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8, roughness: 0.42, metalness: 0.18
  });

  // — Parameter geometri atap & rangka utama (terkunci secara matematis) —
  //   Atap miring 8,5° dari Depan (+Z, lebih tinggi: Y ≈ 3,05 m) turun ke Belakang (-Z, lebih rendah: Y ≈ 2,69 m)
  //   sehingga:
  //    1) Fasad depan menyambut bus dengan ruang kepala (clearance) lega,
  //    2) Air hujan mengalir ke talang belakang (-Z),
  //    3) Normal permukaan panel surya menghadap 8,5°–10° ke arah Utara (-Z) sesuai lintang Bandung (-6,92° LS).
  const Y_PLAT = 0.180;
  const roofSlopeAngle = THREE.MathUtils.degToRad(8.5);
  const roofTiltX = -roofSlopeAngle; // rotasi negatif sumbu X => +Z (depan) naik, -Z (belakang) turun
  const ROOF_PIVOT_Y = 2.88;
  const ROOF_PIVOT_Z = -0.07;

  // Fungsi tinggi garis tengah struktur atap pada posisi Z mana pun
  function roofCenterYAtZ(z) {
    return ROOF_PIVOT_Y + (z - ROOF_PIVOT_Z) * Math.tan(roofSlopeAngle);
  }
  // Tinggi sisi bawah rafter (plafon bersih) pada posisi Z
  function rafterBottomYAtZ(z) {
    return roofCenterYAtZ(z) - 0.11;
  }

  // ==================================================================
  // A. JALAN RAYA, TELUK BUS (BUS BAY), PLATFORM PERON & KERB
  // ==================================================================
  const roadGroup = new THREE.Group();

  const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.06, 2.8), matRoad);
  roadMesh.position.set(0.3, 0.03, 2.95);
  roadMesh.receiveShadow = true;
  registerSwappableMaterial(roadMesh, matRoad, matRoad, 0.70);
  roadGroup.add(roadMesh);

  const roadGutter = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.045, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 })
  );
  roadGutter.position.set(0.3, 0.025, 1.78);
  roadGutter.receiveShadow = true;
  roadGroup.add(roadGutter);

  const matWhitePaint  = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const matYellowPaint = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.60 });

  const laneLine = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.008, 0.12), matWhitePaint);
  laneLine.position.set(0.3, 0.063, 4.10);
  roadGroup.add(laneLine);

  for (let bx = -3.4; bx <= 3.4; bx += 0.75) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.12), matYellowPaint);
    dash.position.set(bx, 0.063, 3.45);
    roadGroup.add(dash);
  }
  [-3.6, 3.6].forEach(sideX => {
    for (let bz = 2.05; bz <= 3.35; bz += 0.50) {
      const sideDash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.008, 0.30), matYellowPaint);
      sideDash.position.set(sideX, 0.063, bz);
      roadGroup.add(sideDash);
    }
  });

  ['BUS', 'STOP'].forEach((word, idx) => {
    const markTex = createRoadMarkingTexture(word);
    const markPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 0.62),
      new THREE.MeshStandardMaterial({ map: markTex, transparent: true, roughness: 0.75 })
    );
    markPlane.rotation.x = -Math.PI / 2;
    markPlane.position.set(-1.15 + idx * 2.1, 0.064, 2.72);
    roadGroup.add(markPlane);
  });

  [-2.4, 2.65].forEach(gx => {
    const grate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.02, 0.24),
      new THREE.MeshStandardMaterial({ map: drainGrateTex, roughness: 0.45, metalness: 0.65 })
    );
    grate.position.set(gx, 0.052, 1.78);
    roadGroup.add(grate);
  });
  shelterGroup.add(roadGroup);

  // — Platform Peron Halte (7,60 m × 3,40 m × tinggi 0,18 m) —
  const platformBase = new THREE.Mesh(new THREE.BoxGeometry(7.60, 0.15, 3.40), matConcrete);
  platformBase.position.set(-0.20, 0.075, 0.0);
  platformBase.receiveShadow = true; platformBase.castShadow = true;
  registerSwappableMaterial(platformBase, matConcrete, matConcrete, 0.60);
  shelterGroup.add(platformBase);

  const platformTop = new THREE.Mesh(new THREE.BoxGeometry(7.56, 0.03, 3.36), matPaver);
  platformTop.position.set(-0.20, 0.165, 0.0);
  platformTop.receiveShadow = true;
  registerSwappableMaterial(platformTop, matPaver, matPaver, 0.65);
  shelterGroup.add(platformTop);

  // Batu Kerb Tepi Peron Belang Kuning-Hitam (sisakan bukaan di depan ramp boarding X = 1,35 .. 2,50)
  const matKerbY = new THREE.MeshStandardMaterial({ map: kerbYellowTex, roughness: 0.72 });
  const matKerbB = new THREE.MeshStandardMaterial({ map: kerbBlackTex, roughness: 0.78 });
  let kerbIdx = 0;
  for (let kx = -3.75; kx <= 3.35; kx += 0.50) {
    if (kx >= 1.30 && kx <= 2.45) continue;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.492, 0.185, 0.14),
      (kerbIdx++ % 2 === 0) ? matKerbY : matKerbB
    );
    seg.position.set(kx, 0.095, 1.64);
    seg.castShadow = true; seg.receiveShadow = true;
    shelterGroup.add(seg);
  }

  const backEdging = new THREE.Mesh(new THREE.BoxGeometry(7.62, 0.19, 0.10), matConcrete);
  backEdging.position.set(-0.20, 0.095, -1.72);
  const leftEdging = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.19, 3.44), matConcrete);
  leftEdging.position.set(-4.02, 0.095, 0.0);
  shelterGroup.add(backEdging, leftEdging);

  [-2.20, -0.40, 1.40].forEach(jx => {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.004, 3.34), matTactileGrout);
    seam.position.set(jx, 0.181, 0.0);
    shelterGroup.add(seam);
  });

  // ==================================================================
  // B. RAMP AKSES MASUK DISABILITAS (Lebar 1,60 m, Kemiringan 1:12)
  // ==================================================================
  const entryRampGroup = new THREE.Group();
  const RAMP_Z = 0.05; // Dipusatkan di antara kolom belakang (Z=-1,12) dan kolom depan (Z=+0,98)

  const rampTopLanding = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 1.64), matRampConcrete);
  rampTopLanding.position.set(3.62, 0.09, RAMP_Z);
  rampTopLanding.receiveShadow = true;
  entryRampGroup.add(rampTopLanding);

  const rampSlopeAngle = Math.atan2(0.15, 1.80);
  const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 1.60), matRampConcrete);
  rampSlab.position.set(4.70, 0.065, RAMP_Z);
  rampSlab.rotation.z = -rampSlopeAngle;
  rampSlab.receiveShadow = true; rampSlab.castShadow = true;
  registerSwappableMaterial(rampSlab, matRampConcrete, matRampConcrete, 0.65);
  entryRampGroup.add(rampSlab);

  const rampBottomPad = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.035, 1.64), matConcrete);
  rampBottomPad.position.set(5.78, 0.018, RAMP_Z);
  rampBottomPad.receiveShadow = true;
  entryRampGroup.add(rampBottomPad);

  [-0.82, 0.82].forEach(cz => {
    const zPos = RAMP_Z + cz;
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.09, 0.07), matConcrete);
    sideCurb.position.set(4.70, 0.155, zPos);
    sideCurb.rotation.z = -rampSlopeAngle;
    sideCurb.castShadow = true;
    entryRampGroup.add(sideCurb);

    const curbStripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.012, 0.05), matTactileWarn);
    curbStripe.position.set(4.70, 0.203, zPos);
    curbStripe.rotation.z = -rampSlopeAngle;
    entryRampGroup.add(curbStripe);

    [3.68, 4.65, 5.58].forEach(px => {
      const baseY = px <= 3.80 ? 0.18 : Math.max(0.03, 0.18 - (px - 3.80) * Math.tan(rampSlopeAngle));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.88, 14), matStainless);
      post.position.set(px, baseY + 0.44, zPos);
      post.castShadow = true;
      entryRampGroup.add(post);

      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14), matStainless);
      flange.position.set(px, baseY + 0.006, zPos);
      entryRampGroup.add(flange);
    });

    [0.86, 0.64].forEach(hOff => {
      const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.04, 14), matStainless);
      railBar.rotation.z = Math.PI / 2 - rampSlopeAngle;
      railBar.position.set(4.63, 0.115 + hOff, zPos);
      railBar.castShadow = true;
      entryRampGroup.add(railBar);
    });

    [3.62, 5.64].forEach((endX, idx) => {
      const endY = idx === 0 ? 0.18 : 0.035;
      const loopCurve = new THREE.TorusGeometry(0.11, 0.020, 10, 16, Math.PI);
      const loopMesh = new THREE.Mesh(loopCurve, matStainless);
      loopMesh.rotation.z = idx === 0 ? Math.PI / 2 : -Math.PI / 2;
      loopMesh.position.set(endX, endY + 0.75, zPos);
      entryRampGroup.add(loopMesh);
    });

    const braillePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.008, 0.045),
      new THREE.MeshStandardMaterial({ map: brailleTex, roughness: 0.35, metalness: 0.75 })
    );
    braillePlate.position.set(3.82, 0.985, zPos);
    braillePlate.rotation.z = -rampSlopeAngle;
    entryRampGroup.add(braillePlate);
  });

  shelterGroup.add(entryRampGroup);

  // ==================================================================
  // C. SISTEM UBIN TAKTIL 3D REALISTIS (GUIDING & WARNING TOUCH)
  // ==================================================================
  const tactileGroup = new THREE.Group();
  const tileBaseGeo = new THREE.BoxGeometry(0.288, 0.014, 0.288);
  const tileBedGeo  = new THREE.BoxGeometry(0.302, 0.006, 0.302);

  const warningTileCoords = [];
  const guidingTileCoords = [];

  // 1) Baris ubin peringatan sepanjang tepi depan peron (Z = 1,35 m)
  for (let ix = -11; ix <= 10; ix++) {
    const wx = ix * 0.30;
    // Di depan ramp boarding kursi roda (X = 1,50 .. 2,10), ubin peringatan berada tepat sebelum tanjakan (Z = 1,05)
    if (wx >= 1.45 && wx <= 2.15) continue;
    warningTileCoords.push({ x: wx, y: Y_PLAT, z: 1.35, tiltZ: 0 });
  }

  // 2) Ubin peringatan di puncak & kaki ramp masuk disabilitas
  [-0.30, 0.00, 0.30].forEach(rz => {
    warningTileCoords.push({ x: 3.60, y: Y_PLAT, z: rz, tiltZ: 0 });
    warningTileCoords.push({ x: 5.70, y: 0.036, z: rz, tiltZ: 0 });
  });

  // 3) Jalur pemandu di atas permukaan ramp masuk (Z = 0,30 m)
  for (let rx = 3.90; rx <= 5.42; rx += 0.30) {
    const ry = Y_PLAT - (rx - 3.75) * Math.tan(rampSlopeAngle) - 0.004;
    guidingTileCoords.push({ x: rx, y: ry, z: 0.30, dir: 'x', tiltZ: -rampSlopeAngle });
  }
  guidingTileCoords.push({ x: 3.30, y: Y_PLAT, z: 0.30, dir: 'x', tiltZ: 0 });
  guidingTileCoords.push({ x: 3.00, y: Y_PLAT, z: 0.30, dir: 'x', tiltZ: 0 });

  // 4) Koridor utama ubin pemandu sepanjang peron halte (Z = 0,30 m, dari X = -2,40 s/d +2,70 m)
  //    Titik simpang (decision points):
  //     - X = -2,40 : menuju Peta Koridor di dinding samping kiri
  //     - X = -1,50 : menuju Stasiun Stop Kontak & USB Charging (Zona Kiri)
  //     - X = -0,30 : menuju Bangku Penumpang (Zona Tengah)
  //     - X = +1,80 : menuju Ruang Tunggu Kursi Roda (belakang) & Ramp Boarding Naik Bus (depan)
  //     - X = +2,70 : menuju Tombol Darurat SOS di kolom kanan depan
  const junctionXs = [-2.40, -1.50, -0.30, 1.80, 2.70];

  for (let ix = -8; ix <= 9; ix++) {
    const gx = ix * 0.30;
    const isJunc = junctionXs.some(jx => Math.abs(gx - jx) < 0.08);
    if (isJunc) {
      warningTileCoords.push({ x: gx, y: Y_PLAT, z: 0.30, tiltZ: 0 });
    } else {
      guidingTileCoords.push({ x: gx, y: Y_PLAT, z: 0.30, dir: 'x', tiltZ: 0 });
    }
  }

  // 5) Cabang ke Peta Koridor (X = -2,40, Z = 0,00)
  warningTileCoords.push({ x: -2.40, y: Y_PLAT, z: 0.00, tiltZ: 0 });

  // 6) Cabang ke Stasiun Stop Kontak & USB di Zona Kiri (X = -1,50, Z = 0,00 .. -0,60)
  guidingTileCoords.push({ x: -1.50, y: Y_PLAT, z: 0.00, dir: 'z', tiltZ: 0 });
  guidingTileCoords.push({ x: -1.50, y: Y_PLAT, z: -0.30, dir: 'z', tiltZ: 0 });
  warningTileCoords.push({ x: -1.50, y: Y_PLAT, z: -0.60, tiltZ: 0 });

  // 7) Cabang ke Bangku Penumpang di Zona Tengah (X = -0,30, Z = 0,00)
  warningTileCoords.push({ x: -0.30, y: Y_PLAT, z: 0.00, tiltZ: 0 });

  // 8) Cabang ke Ruang Tunggu Disabilitas (X = +1,80, Z = 0,00) & ke Ramp Boarding Naik Bus (Z = +0,60, +0,90)
  warningTileCoords.push({ x: 1.80, y: Y_PLAT, z: 0.00, tiltZ: 0 });
  guidingTileCoords.push({ x: 1.80, y: Y_PLAT, z: 0.60, dir: 'z', tiltZ: 0 });
  [1.50, 1.80, 2.10].forEach(bx => {
    warningTileCoords.push({ x: bx, y: Y_PLAT, z: 0.90, tiltZ: 0 });
  });

  // 9) Cabang ke Tombol Darurat SOS di Kolom Depan-Kanan (X = +2,70, Z = +0,60)
  warningTileCoords.push({ x: 2.70, y: Y_PLAT, z: 0.60, tiltZ: 0 });

  const totalTiles = warningTileCoords.length + guidingTileCoords.length;
  const totalDomes = warningTileCoords.length * 25;
  const totalBars  = guidingTileCoords.length * 4;

  const instBeds     = new THREE.InstancedMesh(tileBedGeo, matTactileGrout, totalTiles);
  const instWarnBase = new THREE.InstancedMesh(tileBaseGeo, matTactileWarn, warningTileCoords.length);
  const instGuidBase = new THREE.InstancedMesh(tileBaseGeo, matTactileGuide, guidingTileCoords.length);
  const domeGeo      = new THREE.CylinderGeometry(0.011, 0.0175, 0.006, 12);
  const instDomes    = new THREE.InstancedMesh(domeGeo, matTactileWarn, totalDomes);
  const barGeo       = new THREE.BoxGeometry(0.246, 0.006, 0.034);
  const instBars     = new THREE.InstancedMesh(barGeo, matTactileGuide, totalBars);

  const dummy = new THREE.Object3D();
  const tileRng = makeRng(2026);
  let bedIdx = 0, domeIdx = 0, barIdx = 0;

  warningTileCoords.forEach((tc, tIdx) => {
    const jitterY = (tileRng() - 0.5) * 0.0010;
    dummy.position.set(tc.x, tc.y + 0.003, tc.z);
    dummy.rotation.set(0, 0, tc.tiltZ || 0);
    dummy.updateMatrix();
    instBeds.setMatrixAt(bedIdx++, dummy.matrix);

    dummy.position.set(tc.x, tc.y + 0.009 + jitterY, tc.z);
    dummy.updateMatrix();
    instWarnBase.setMatrixAt(tIdx, dummy.matrix);

    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        dummy.position.set(tc.x + c * 0.054, tc.y + 0.018 + jitterY, tc.z + r * 0.054);
        dummy.rotation.set(0, 0, tc.tiltZ || 0);
        dummy.updateMatrix();
        instDomes.setMatrixAt(domeIdx++, dummy.matrix);
      }
    }
  });

  guidingTileCoords.forEach((tc, tIdx) => {
    const jitterY = (tileRng() - 0.5) * 0.0010;
    dummy.position.set(tc.x, tc.y + 0.003, tc.z);
    dummy.rotation.set(0, 0, tc.tiltZ || 0);
    dummy.updateMatrix();
    instBeds.setMatrixAt(bedIdx++, dummy.matrix);

    dummy.position.set(tc.x, tc.y + 0.009 + jitterY, tc.z);
    dummy.updateMatrix();
    instGuidBase.setMatrixAt(tIdx, dummy.matrix);

    [-0.096, -0.032, 0.032, 0.096].forEach(off => {
      if (tc.dir === 'z') {
        dummy.position.set(tc.x + off, tc.y + 0.018 + jitterY, tc.z);
        dummy.rotation.set(0, Math.PI / 2, 0);
      } else {
        dummy.position.set(tc.x, tc.y + 0.018 + jitterY, tc.z + off * Math.cos(tc.tiltZ || 0));
        dummy.rotation.set(0, 0, tc.tiltZ || 0);
      }
      dummy.updateMatrix();
      instBars.setMatrixAt(barIdx++, dummy.matrix);
    });
  });

  [instBeds, instWarnBase, instGuidBase, instDomes, instBars].forEach(im => {
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    tactileGroup.add(im);
  });

  const hazardEdge = new THREE.Mesh(
    new THREE.BoxGeometry(7.52, 0.005, 0.09),
    new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.5 })
  );
  hazardEdge.position.set(-0.20, Y_PLAT + 0.003, 1.54);
  tactileGroup.add(hazardEdge);

  shelterGroup.add(tactileGroup);

  // ==================================================================
  // D. TEMPAT TUNGGU KHUSUS DISABILITAS & RAMP BOARDING NAIK BUS
  //    (Zona Kanan X = +1,45 .. +2,55 m — 100% BEBAS DARI BOX LISTRIK & CHARGER!)
  // ==================================================================
  const accessibilityGroup = new THREE.Group();
  const WC_X = 1.96; // Titik tengah ruang tunggu khusus kursi roda
  const WC_Z = -0.46;

  // 1) Pelat Lantai Ruang Tunggu Kursi Roda (1,12 m × 1,14 m) dengan bingkai bevel kuning reflektif
  const wcBorderFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.008, 1.18),
    matTactileWarn
  );
  wcBorderFrame.position.set(WC_X, Y_PLAT + 0.004, WC_Z);
  accessibilityGroup.add(wcBorderFrame);

  const wcBayPad = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.010, 1.10),
    new THREE.MeshStandardMaterial({ map: wheelchairBayTex, roughness: 0.50 })
  );
  wcBayPad.position.set(WC_X, Y_PLAT + 0.006, WC_Z);
  wcBayPad.receiveShadow = true;
  accessibilityGroup.add(wcBayPad);

  // 2) Modul Sandaran Kursi Roda Ergonomis (Wheelchair Backrest & Safety Dock) di Z = -0,96
  const wcDockGroup = new THREE.Group();
  wcDockGroup.position.set(WC_X, Y_PLAT, -0.96);

  // Sepasang tiang portal stainless steel + pelat dasar lantai
  [-0.42, 0.42].forEach(px => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.08, 14), matStainless);
    post.position.set(px, 0.54, 0);
    post.castShadow = true;
    const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.014, 14), matSteelCharcoal);
    baseFlange.position.set(px, 0.007, 0);
    wcDockGroup.add(post, baseFlange);
  });

  // Palang penghubung atas & bawah
  [0.46, 0.92].forEach(hy => {
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.84, 12), matStainless);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, hy, 0);
    wcDockGroup.add(cross);
  });

  // Bantalan sandaran lumbar bawah & punggung atas (contoured padded vinyl cushions)
  const padBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.025), matSteelCharcoal);
  padBackPlate.position.set(0, 0.72, 0.018);
  wcDockGroup.add(padBackPlate);

  [0.60, 0.82].forEach(cy => {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.16, 0.065), matBlueAccent);
    cushion.position.set(0, cy, 0.045);
    cushion.castShadow = true;
    wcDockGroup.add(cushion);
  });

  // Pegangan tangan samping kiri & kanan (side assist grab bars, tinggi 76 cm) dengan sleeve grip biru
  [-0.50, 0.50].forEach(sx => {
    const sideArm = new THREE.Group();
    sideArm.position.set(sx, 0.76, 0.28);

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 12), matStainless);
    rail.rotation.x = Math.PI / 2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.30, 12), matBlueAccent);
    grip.rotation.x = Math.PI / 2;
    const frontLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.76, 12), matStainless);
    frontLeg.position.set(0, -0.38, 0.25);
    const legFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.012, 12), matSteelCharcoal);
    legFlange.position.set(0, -0.754, 0.25);

    sideArm.add(rail, grip, frontLeg, legFlange);
    wcDockGroup.add(sideArm);
  });

  // Bumper karet bawah penahan roda belakang kursi roda (wheel stop chock bar)
  const wheelStopper = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.045, 0.055), matRubberBlack);
  wheelStopper.position.set(0, 0.024, 0.07);
  const wheelStopperStripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.010, 0.057), matTactileWarn);
  wheelStopperStripe.position.set(0, 0.042, 0.07);
  wcDockGroup.add(wheelStopper, wheelStopperStripe);

  // Panel Tombol Panggil Bantuan & Braille (Call-Assist Pushbutton Console, tinggi 90 cm) di sisi kanan ruang kursi roda
  const assistConsole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.045), matBlueAccent);
  assistConsole.position.set(0.42, 0.90, 0.035);
  const assistBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.030, 0.020, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.25 })
  );
  assistBtn.rotation.x = Math.PI / 2;
  assistBtn.position.set(0.42, 0.88, 0.062);
  wcDockGroup.add(assistConsole, assistBtn);

  accessibilityGroup.add(wcDockGroup);

  // 3) RAMP & JEMBATAN BOARDING NAIK KE DALAM BUS (Tepat di depan ruang kursi roda, X = 1,88 m)
  const boardingGroup = new THREE.Group();
  const BX = 1.88;

  // Tanjakan dari lantai peron (+0,18 m) menuju Dek Boarding (+0,30 m)
  const approachRamp = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.42), matRampConcrete);
  approachRamp.position.set(BX, 0.21, 1.24);
  approachRamp.rotation.x = -0.28;
  approachRamp.castShadow = true; approachRamp.receiveShadow = true;
  boardingGroup.add(approachRamp);

  // Bilah-bilah step-strip anti-selip kuning-hitam
  for (let s = 0; s < 5; s++) {
    const stepBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.008, 0.032),
      s % 2 === 0 ? matTactileWarn : matRubberBlack
    );
    stepBar.position.set(BX, 0.188 + s * 0.025, 1.07 + s * 0.082);
    stepBar.rotation.x = -0.28;
    boardingGroup.add(stepBar);
  }

  // Dek Boarding Tinggi (+0,30 m)
  const boardingDeck = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.30, 0.36), matConcrete);
  boardingDeck.position.set(BX, 0.15, 1.56);
  boardingDeck.castShadow = true; boardingDeck.receiveShadow = true;
  boardingGroup.add(boardingDeck);

  const landingDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.32),
    new THREE.MeshStandardMaterial({ map: boardingLandTex, transparent: true, roughness: 0.5 })
  );
  landingDecal.rotation.x = -Math.PI / 2;
  landingDecal.position.set(BX, 0.302, 1.56);
  boardingGroup.add(landingDecal);

  // Jembatan Pelat Bordes Lipat ke Pintu Bus (Fold-Out Boarding Bridge Plate)
  const bridgePivot = new THREE.Group();
  bridgePivot.position.set(BX, 0.295, 1.74);
  bridgePivot.rotation.x = 0.06;

  [-0.42, 0.0, 0.42].forEach(hx => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 14), matStainless);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(hx, 0, 0);
    bridgePivot.add(hinge);
  });

  const bridgePlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.024, 0.52), matAluminum);
  bridgePlate.position.set(0, -0.005, 0.26);
  bridgePlate.castShadow = true; bridgePlate.receiveShadow = true;
  bridgePivot.add(bridgePlate);

  const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.006, 0.48), matTactileWarn);
  bridgeTop.position.set(0, 0.010, 0.26);
  bridgePivot.add(bridgeTop);

  for (let r = 0; r < 7; r++) {
    const cleat = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.007, 0.024),
      r % 2 === 0 ? matRubberBlack : matSteelGalv
    );
    cleat.position.set(0, 0.015, 0.06 + r * 0.066);
    bridgePivot.add(cleat);
  }

  const frontLip = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.012, 0.07),
    new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45 })
  );
  frontLip.position.set(0, -0.006, 0.52);
  frontLip.rotation.x = 0.18;
  bridgePivot.add(frontLip);

  [-0.51, 0.51].forEach(sx => {
    const guardFlange = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.075, 0.52),
      new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45 })
    );
    guardFlange.position.set(sx, 0.032, 0.26);
    bridgePivot.add(guardFlange);
  });
  boardingGroup.add(bridgePivot);

  // Handrail pengarah kiri-kanan pada ramp boarding
  [-0.56, 0.56].forEach(sx => {
    const xRail = BX + sx;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 12), matStainless);
    p1.position.set(xRail, 0.18 + 0.39, 1.06);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 12), matStainless);
    p2.position.set(xRail, 0.30 + 0.39, 1.66);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.64, 12), matStainless);
    topBar.rotation.x = Math.PI / 2 - 0.19;
    topBar.position.set(xRail, 1.02, 1.36);
    const sideCheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.68), matConcrete);
    sideCheek.position.set(xRail, 0.23, 1.38);
    boardingGroup.add(p1, p2, topBar, sideCheek);
  });

  accessibilityGroup.add(boardingGroup);
  shelterGroup.add(accessibilityGroup);

  // ==================================================================
  // E. KERANGKA BAJA STRUKTURAL KOKOH & MENYATU (PORTAL H-BEAM)
  //    - 3 Kolom Belakang di Z = -1,12 m (X = -2,75, 0,00, +2,75), tinggi s/d Y = 2,66 m
  //    - 2 Kolom Depan SEJAJAR di Z = +0,98 m (X = -2,75, +2,75), tinggi s/d Y = 2,98 m
  //      (Jarak bersih antar kolom kanan = 2,10 m -> ramp 1,60 m lewat dengan sangat lega!)
  //    - 3 Portal Rafter Utama + 2 Sub-Rafter Tengah + 5 Purlin Melintang + Balok Ring Keliling
  // ==================================================================
  const frameGroup = new THREE.Group();
  const Z_COL_BACK  = -1.12;
  const Z_COL_FRONT =  0.98;
  const Y_TOP_BACK  = roofCenterYAtZ(Z_COL_BACK) - 0.06;  // ~2,66 m
  const Y_TOP_FRONT = roofCenterYAtZ(Z_COL_FRONT) - 0.06; // ~2,98 m

  function addFrameMesh(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, xrayOp = 0.80) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true;
    registerSwappableMaterial(m, mat, mat, xrayOp);
    frameGroup.add(m);
    return m;
  }

  function createBeam(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    return addFrameMesh(new THREE.BoxGeometry(w, h, d), matSteelCharcoal, x, y, z, rx, ry, rz);
  }

  // Kolom Baja H-Beam 150×150 mm yang tingginya menyatu presisi dengan kemiringan rafter atap
  function createHColumnToY(x, z, yTop) {
    const height = yTop - Y_PLAT;
    const yMid   = Y_PLAT + height / 2;
    const W = 0.148, D = 0.148, tf = 0.016, tw = 0.012;

    // Flens depan, flens belakang, web tengah
    addFrameMesh(new THREE.BoxGeometry(W, height, tf), matSteelCharcoal, x, yMid, z + (D - tf) / 2);
    addFrameMesh(new THREE.BoxGeometry(W, height, tf), matSteelCharcoal, x, yMid, z - (D - tf) / 2);
    addFrameMesh(new THREE.BoxGeometry(tw, height, D - 2 * tf), matSteelCharcoal, x, yMid, z);

    // Pedestal collar & base plate 320×320×26 mm
    addFrameMesh(new THREE.BoxGeometry(0.32, 0.026, 0.32), matSteelCharcoal, x, Y_PLAT + 0.013, z);

    // 4 Baut angkur M16 + ring washer
    const boltGeo   = new THREE.CylinderGeometry(0.013, 0.013, 0.026, 6);
    const washerGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.006, 12);
    [-0.115, 0.115].forEach(bx => {
      [-0.115, 0.115].forEach(bz => {
        addFrameMesh(washerGeo, matSteelGalv, x + bx, Y_PLAT + 0.028, z + bz);
        addFrameMesh(boltGeo, matStainless, x + bx, Y_PLAT + 0.040, z + bz);
      });
    });

    // Sirip pengaku kaki kolom (4 stiffener ribs)
    [-0.095, 0.095].forEach(sx => {
      addFrameMesh(
        new THREE.BoxGeometry(0.010, 0.15, 0.14),
        matSteelCharcoal,
        x + sx, Y_PLAT + 0.095, z,
        0, 0, sx > 0 ? -0.20 : 0.20
      );
    });

    // Cap plate kepala kolom (menyatu langsung dengan balok memanjang & rafter)
    addFrameMesh(new THREE.BoxGeometry(0.22, 0.022, 0.24), matSteelCharcoal, x, yTop - 0.011, z);
    [-0.08, 0.08].forEach(bx => {
      [-0.08, 0.08].forEach(bz => {
        addFrameMesh(boltGeo, matStainless, x + bx, yTop - 0.026, z + bz);
      });
    });
  }

  // Bangun 3 Kolom Belakang (Z = -1,12) & 2 Kolom Depan Sejajar (Z = +0,98)
  [-2.75, 0.0, 2.75].forEach(cx => createHColumnToY(cx, Z_COL_BACK, Y_TOP_BACK));
  [-2.75, 2.75].forEach(cx => createHColumnToY(cx, Z_COL_FRONT, Y_TOP_FRONT));

  // Balok Girder Memanjang Belakang (Z = -1,12) & Depan (Z = +0,98) — duduk tepat di atas kepala kolom!
  createBeam(5.76, 0.16, 0.16, 0, Y_TOP_BACK + 0.04, Z_COL_BACK);
  createBeam(5.76, 0.16, 0.16, 0, Y_TOP_FRONT + 0.04, Z_COL_FRONT);

  // Pelat sambung baut (bolted splice plates) + Knee Braces (siku pengaku 45°) di sudut kolom-girder
  [-2.75, 2.75].forEach(cx => {
    const dirX = cx < 0 ? 1 : -1;
    // Knee brace pada girder depan
    addFrameMesh(
      new THREE.BoxGeometry(0.46, 0.065, 0.065),
      matSteelCharcoal,
      cx + dirX * 0.20, Y_TOP_FRONT - 0.12, Z_COL_FRONT,
      0, 0, dirX * (Math.PI / 4)
    );
    // Knee brace pada girder belakang
    addFrameMesh(
      new THREE.BoxGeometry(0.44, 0.065, 0.065),
      matSteelCharcoal,
      cx + dirX * 0.20, Y_TOP_BACK - 0.12, Z_COL_BACK,
      0, 0, dirX * (Math.PI / 4)
    );
    // Knee brace arah Z (antara kolom depan & kolom belakang pada portal samping kiri/kanan)
    addFrameMesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.46),
      matSteelCharcoal,
      cx, Y_TOP_FRONT - 0.14, Z_COL_FRONT - 0.20,
      -Math.PI / 4, 0, 0
    );
    addFrameMesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.44),
      matSteelCharcoal,
      cx, Y_TOP_BACK - 0.10, Z_COL_BACK + 0.20,
      Math.PI / 4, 0, 0
    );
  });

  // Knee brace kiri-kanan pada kolom tengah belakang (X = 0,0)
  [-1, 1].forEach(dirX => {
    addFrameMesh(
      new THREE.BoxGeometry(0.42, 0.060, 0.060),
      matSteelCharcoal,
      dirX * 0.18, Y_TOP_BACK - 0.11, Z_COL_BACK,
      0, 0, dirX * (Math.PI / 4)
    );
  });

  // ==================================================================
  // F. KANOPi ATAP BERBINGKAI BAJA KELILING, RAFTER, PURLIN & PLTS 1,4 kWp
  //    Seluruh elemen atap dimasukkan ke dalam roofGroup (pivot Y=2,88, Z=-0,07, rotX = -8,5°)
  //    sehingga 100% koplanar, kokoh, dan tidak ada satu pun balok yang meleset!
  // ==================================================================
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, ROOF_PIVOT_Y, ROOF_PIVOT_Z);
  roofGroup.rotation.x = roofTiltX;

  function addRoofFrame(w, h, d, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matSteelCharcoal);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    registerSwappableMaterial(m, matSteelCharcoal, matSteelCharcoal, 0.70);
    roofGroup.add(m);
    return m;
  }

  // 1) 3 Rafter Portal Utama I-Beam (X = -2,75, 0,00, +2,75) + 2 Sub-Rafter Tengah (X = -1,375, +1,375)
  [-2.75, 0.0, 2.75].forEach(rx => {
    // Web & flens bawah rafter utama (tinggi 14 cm, membentang dari Z lokal -1,32 s/d +1,32)
    addRoofFrame(0.12, 0.13, 2.66, rx, -0.055, 0.0);
    addRoofFrame(0.16, 0.018, 2.66, rx, -0.115, 0.0);
  });
  [-1.375, 1.375].forEach(srx => {
    addRoofFrame(0.08, 0.10, 2.62, srx, -0.045, 0.0);
  });

  // 2) 5 Balok Purlin Melintang (membentuk kisi-kisi plafon baja yang kokoh & rapi)
  [-1.05, -0.52, 0.0, 0.52, 1.05].forEach(pz => {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(5.76, 0.065, 0.055), matSteelGalv);
    purlin.position.set(0, -0.032, pz);
    purlin.castShadow = true;
    registerSwappableMaterial(purlin, matSteelGalv, matSteelGalv, 0.65);
    roofGroup.add(purlin);
  });

  // 3) Bingkai Fascia Baja Keliling Kanopi (Perimeter Structural Box Frame tebal 16 cm)
  //    Membuat tepi atap terlihat tebal, kokoh, dan settle!
  addRoofFrame(5.92, 0.15, 0.05,  0.0,   0.00,  1.33); // Fascia depan
  addRoofFrame(5.92, 0.15, 0.05,  0.0,   0.00, -1.33); // Fascia belakang
  addRoofFrame(0.05, 0.15, 2.71, -2.935, 0.00,  0.0);  // Fascia samping kiri
  addRoofFrame(0.05, 0.15, 2.71,  2.935, 0.00,  0.0);  // Fascia samping kanan

  // Lis aksen aluminium di bibir fascia keliling
  const trimFront = new THREE.Mesh(new THREE.BoxGeometry(5.94, 0.022, 0.06), matAluminum);
  trimFront.position.set(0, 0.068, 1.335);
  const trimLeft  = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 2.72), matAluminum);
  trimLeft.position.set(-2.94, 0.068, 0);
  const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 2.72), matAluminum);
  trimRight.position.set(2.94, 0.068, 0);
  roofGroup.add(trimFront, trimLeft, trimRight);

  // 4) Dek Atap Metal & Plafon Soffit Bergelombang
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(5.84, 0.055, 2.62), matRoofDeck);
  roofDeck.position.set(0, 0.025, 0);
  roofDeck.castShadow = true; roofDeck.receiveShadow = true;
  registerSwappableMaterial(roofDeck, matRoofDeck, matRoofDeck, 0.22);
  roofGroup.add(roofDeck);

  const roofSoffit = new THREE.Mesh(new THREE.PlaneGeometry(5.78, 2.58), matRoofSoffit);
  roofSoffit.rotation.x = Math.PI / 2;
  roofSoffit.position.set(0, -0.004, 0);
  registerSwappableMaterial(roofSoffit, matRoofSoffit, matRoofSoffit, 0.16);
  roofGroup.add(roofSoffit);

  // 5) Rel Mounting Aluminium & 4 Modul Panel Surya Monokristalin 1,4 kWp (4 × 350 Wp)
  [-0.62, 0.62].forEach(rz => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.48, 0.036, 0.048), matAluminum);
    rail.position.set(0, 0.072, rz);
    roofGroup.add(rail);
    for (let lx = -2.4; lx <= 2.4; lx += 0.96) {
      const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.038, 0.06), matStainless);
      lFoot.position.set(lx, 0.054, rz);
      roofGroup.add(lFoot);
    }
  });

  const matSolarCell = new THREE.MeshStandardMaterial({
    map: solarTex, roughness: 0.16, metalness: 0.42
  });
  solarPanelMaterials.push(matSolarCell);

  [-1.95, -0.65, 0.65, 1.95].forEach(px => {
    const panelUnit = new THREE.Group();
    panelUnit.position.set(px, 0.108, 0.0);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.042, 2.04), matAluminum);
    frame.castShadow = true;
    panelUnit.add(frame);

    const cellSurface = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.045, 1.97), matSolarCell);
    panelUnit.add(cellSurface);

    [-0.62, 0.62].forEach(cz => {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.055), matStainless);
      clamp.position.set(0.61, 0.026, cz);
      panelUnit.add(clamp);
    });
    roofGroup.add(panelUnit);
  });

  shelterGroup.add(roofGroup);

  // — Talang Air Hujan Belakang (di eave belakang rendah Y ≈ 2,64 m, Z = -1,42 m) —
  const gutterGeo = new THREE.CylinderGeometry(0.058, 0.058, 5.86, 16, 1, false, 0, Math.PI);
  const gutterMesh = new THREE.Mesh(gutterGeo, matSteelGalv);
  gutterMesh.rotation.z = Math.PI / 2;
  gutterMesh.rotation.x = Math.PI;
  gutterMesh.position.set(0, 2.63, -1.42);
  frameGroup.add(gutterMesh);

  for (let gx = -2.5; gx <= 2.5; gx += 1.0) {
    addFrameMesh(new THREE.BoxGeometry(0.024, 0.065, 0.12), matSteelCharcoal, gx, 2.61, -1.39);
  }
  addFrameMesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), matSteelGalv, -2.84, 2.53, -1.40);
  addFrameMesh(new THREE.CylinderGeometry(0.036, 0.036, 2.25, 14), matSteelGalv, -2.84, 1.36, -1.40);
  [0.65, 1.35, 2.05].forEach(cy => {
    addFrameMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.024, 14), matSteelCharcoal, -2.84, cy, -1.40);
    addFrameMesh(new THREE.BoxGeometry(0.036, 0.024, 0.22), matSteelCharcoal, -2.80, cy, -1.26);
  });
  addFrameMesh(new THREE.CylinderGeometry(0.036, 0.038, 0.14, 14), matSteelGalv, -2.84, 0.25, -1.44, 0.45, 0, 0);

  const roofDrainGrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.012, 0.26),
    new THREE.MeshStandardMaterial({ map: drainGrateTex, roughness: 0.4, metalness: 0.7 })
  );
  roofDrainGrate.position.set(-2.84, Y_PLAT + 0.004, -1.48);
  shelterGroup.add(roofDrainGrate);
  shelterGroup.add(frameGroup);

  // ==================================================================
  // G. DINDING KACA TEMPERED, PAPAN NAMA FASAD & LIGHTBOX PETA KORIDOR
  // ==================================================================
  const matGlassBand = new THREE.MeshBasicMaterial({
    map: glassBandTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide
  });

  function addGlassClamp(x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const gasket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.042), matRubberBlack);
    const plate  = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.048), matStainless);
    const pin    = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.056, 10), matSteelGalv);
    pin.rotation.x = Math.PI / 2;
    g.add(gasket, plate, pin);
    shelterGroup.add(g);
  }

  // 1) Dua Panel Kaca Dinding Belakang (Z = -1,12 m, tinggi pas di bawah girder belakang Y = 2,52 m)
  [-1.38, 1.38].forEach(gx => {
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(2.52, 2.12, 0.024), matGlassFull);
    backGlass.position.set(gx, 1.42, Z_COL_BACK);
    registerSwappableMaterial(backGlass, matGlassFull, matGlassFull, 0.12);
    shelterGroup.add(backGlass);

    [1.05, 1.55].forEach(by => {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(2.50, 0.055), matGlassBand);
      band.position.set(gx, by, Z_COL_BACK + 0.014);
      shelterGroup.add(band);
    });

    createBeam(2.58, 0.048, 0.058, gx, 2.50, Z_COL_BACK);
    createBeam(2.58, 0.048, 0.058, gx, 0.34, Z_COL_BACK);

    [-2.56, -0.18].forEach(cxOff => {
      const clampX = gx < 0 ? cxOff : -cxOff;
      [0.65, 2.20].forEach(cy => addGlassClamp(clampX, cy, Z_COL_BACK, 0));
    });
  });

  // 2) Kaca Dinding Samping Kiri (X = -2,75 m, membentang dari kolom belakang Z=-1,12 ke kolom depan Z=+0,98)
  const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.024, 2.12, 1.92), matGlassFull);
  leftGlass.position.set(-2.75, 1.42, -0.07);
  registerSwappableMaterial(leftGlass, matGlassFull, matGlassFull, 0.12);
  shelterGroup.add(leftGlass);
  createBeam(0.058, 0.048, 1.96, -2.75, 2.50, -0.07);
  createBeam(0.058, 0.048, 1.96, -2.75, 0.34, -0.07);
  [0.65, 2.20].forEach(cy => {
    addGlassClamp(-2.75, cy, -0.92, Math.PI / 2);
    addGlassClamp(-2.75, cy,  0.78, Math.PI / 2);
  });

  // 3) Papan Nama Fasad Atas Halte — duduk kokoh dengan bracket baja di atas fascia depan (Y = 3,24, Z = +1,22)
  const signGroup = new THREE.Group();
  signGroup.position.set(0, 3.25, 1.20);

  // 4 Tiang pendek penyangga papan nama ke balok fascia depan
  [-2.10, -0.70, 0.70, 2.10].forEach(sx => {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.10), matSteelCharcoal);
    pedestal.position.set(sx, -0.22, -0.04);
    signGroup.add(pedestal);
  });

  const signBox = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.46, 0.14), matSteelCharcoal);
  signBox.castShadow = true;
  registerSwappableMaterial(signBox, matSteelCharcoal, matSteelCharcoal, 0.45);
  signGroup.add(signBox);

  const signTrim = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.50, 0.11), matSteelDark);
  signTrim.position.set(0, 0, -0.01);
  signGroup.add(signTrim);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.54, 0.40),
    new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.28,
      emissive: new THREE.Color(0xffffff), emissiveMap: signTex, emissiveIntensity: 0.42
    })
  );
  signFace.position.set(0, 0, 0.072);
  signGroup.add(signFace);
  shelterGroup.add(signGroup);

  // 4) Papan Peta Koridor Lightbox di Dinding Kaca Samping Kiri Bagian Depan (X = -2,68, Z = +0,14)
  //    Ditempatkan di Z = +0,14 sehingga tidak bertabrakan dengan Kabinet Daya di sudut kiri-belakang (Z = -0,98)
  const routeGroup = new THREE.Group();
  routeGroup.position.set(-2.68, 1.46, 0.14);
  routeGroup.rotation.y = Math.PI / 2;

  const routeHousing = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.30, 0.065), matSteelCharcoal);
  routeHousing.castShadow = true;
  routeGroup.add(routeHousing);

  const routeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.00, 1.26, 0.015), matAluminum);
  routeTrim.position.set(0, 0, 0.030);
  routeGroup.add(routeTrim);

  const routeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 1.22),
    new THREE.MeshStandardMaterial({
      map: routeTex, roughness: 0.30,
      emissive: new THREE.Color(0xffffff), emissiveMap: routeTex, emissiveIntensity: 0.22
    })
  );
  routeFace.position.set(0, 0, 0.039);
  routeGroup.add(routeFace);
  shelterGroup.add(routeGroup);

  // ==================================================================
  // H. BANGKU PENUMPANG ERGONOMIS KAYU JATI BERSEKAT (4 KURSI DI ZONA TENGAH)
  //    Dipusatkan di X = 0,00 (seatCenters = -0,93, -0,31, +0,31, +0,93 m, Z = -0,56 m)
  //    -> Jarak bersih 32 cm dari Stasiun Charger di kiri (X = -1,56)
  //    -> Jarak bersih 30 cm dari Ruang Kursi Roda di kanan (X = +1,42)
  //    -> Tidak ada satu pun komponen yang saling bertabrakan!
  // ==================================================================
  const benchGroup = new THREE.Group();
  const benchZ = -0.56;
  const seatCenters = [-0.93, -0.31, 0.31, 0.93];
  const seatW = 0.56;

  // Balok tulang memanjang penyangga bawah bangku
  [-0.12, 0.12].forEach(sz => {
    const spine = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.05, 0.05), matSteelCharcoal);
    spine.position.set(0.0, Y_PLAT + 0.37, benchZ + sz);
    spine.castShadow = true;
    benchGroup.add(spine);
  });

  // 4 Kaki penopang pedestal + pelat dasar 4 baut
  [-1.12, -0.38, 0.38, 1.12].forEach(lx => {
    const legCol = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.37, 0.34), matSteelCharcoal);
    legCol.position.set(lx, Y_PLAT + 0.185, benchZ);
    legCol.castShadow = true;
    benchGroup.add(legCol);

    const footPlate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.014, 0.42), matSteelCharcoal);
    footPlate.position.set(lx, Y_PLAT + 0.007, benchZ);
    benchGroup.add(footPlate);

    [-0.05, 0.05].forEach(bx => {
      [-0.16, 0.16].forEach(bz => {
        const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 6), matStainless);
        fb.position.set(lx + bx, Y_PLAT + 0.016, benchZ + bz);
        benchGroup.add(fb);
      });
    });
  });

  const slatOffsets = [
    { dz: -0.18, dy: 0.010, rx:  0.06 },
    { dz: -0.09, dy: 0.002, rx:  0.02 },
    { dz:  0.00, dy: 0.000, rx:  0.00 },
    { dz:  0.09, dy: 0.005, rx: -0.04 },
    { dz:  0.18, dy: 0.000, rx: -0.14 },
  ];

  seatCenters.forEach((scx, seatIdx) => {
    slatOffsets.forEach(s => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(seatW, 0.032, 0.076), matBenchWood);
      slat.position.set(scx, Y_PLAT + 0.43 + s.dy, benchZ + s.dz);
      slat.rotation.x = s.rx;
      slat.castShadow = true; slat.receiveShadow = true;
      benchGroup.add(slat);
    });

    [-0.19, 0.19].forEach(bx => {
      const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.40, 0.035), matSteelCharcoal);
      backPost.position.set(scx + bx, Y_PLAT + 0.62, benchZ - 0.22);
      backPost.rotation.x = -0.10;
      benchGroup.add(backPost);
    });

    [0, 1, 2].forEach(b => {
      const backSlat = new THREE.Mesh(new THREE.BoxGeometry(seatW, 0.074, 0.026), matBenchWood);
      backSlat.position.set(scx, Y_PLAT + 0.56 + b * 0.095, benchZ - 0.205 - b * 0.010);
      backSlat.rotation.x = -0.10;
      backSlat.castShadow = true;
      benchGroup.add(backSlat);
    });

    // Penanda biru Kursi Prioritas pada kursi paling kanan (dekat ruang kursi roda)
    if (seatIdx === 3) {
      const prioTag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.032), matBlueAccent);
      prioTag.position.set(scx, Y_PLAT + 0.84, benchZ - 0.23);
      prioTag.rotation.x = -0.10;
      benchGroup.add(prioTag);
    }
  });

  // 5 Sekat Armrest Stainless Steel Melengkung
  [-1.23, -0.62, 0.00, 0.62, 1.23].forEach(dx => {
    const divG = new THREE.Group();
    divG.position.set(dx, Y_PLAT + 0.43, benchZ);

    const pFront = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.19, 12), matStainless);
    pFront.position.set(0, 0.095, 0.16);
    const pBack  = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 12), matStainless);
    pBack.position.set(0, 0.11, -0.17);
    const topArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 12), matStainless);
    topArm.rotation.x = Math.PI / 2 - 0.08;
    topArm.position.set(0, 0.20, -0.005);
    const elbowF = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), matStainless);
    elbowF.position.set(0, 0.188, 0.16);
    const elbowB = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), matStainless);
    elbowB.position.set(0, 0.215, -0.17);

    divG.add(pFront, pBack, topArm, elbowF, elbowB);
    benchGroup.add(divG);
  });

  shelterGroup.add(benchGroup);

  // ==================================================================
  // I. KOMPONEN IoT & FASILITAS SKALA NYATA
  // ==================================================================
  _buildRealLifeComponents(
    matSteelCharcoal, matSteelGalv, matAluminum, matStainless, matRubberBlack,
    Y_PLAT, roofTiltX, rafterBottomYAtZ
  );

  // ==================================================================
  // J. JALUR KONDUIT KABEL EMT & CABLE TRAY BAJA (100% MENEMPEL RANGKA)
  // ==================================================================
  buildEnergyConduitsAndParticles(matSteelGalv, matSteelCharcoal, rafterBottomYAtZ);

  // ==================================================================
  // K. DETAIL HUMAN TOUCH & FURNITUR PELENGKAP HALTE
  // ==================================================================
  buildHumanTouchDetails(matSteelCharcoal, matStainless, matConcrete, Y_PLAT);

  // ==================================================================
  // L. GROUP PENUMPANG & ANOTASI DIMENSI 3D
  // ==================================================================
  buildInclusiveFigures();
  buildDimensionAnnotations();
}

/* ------------------------------------------------------------------ */
/* KOMPONEN IoT & KELISTRIKAN SKALA NYATA                              */
/* ------------------------------------------------------------------ */
function _buildRealLifeComponents(
  matSteel, matGalv, matAluminum, matStainless, matRubberBlack,
  Y_PLAT, roofTiltX, rafterBottomYAtZ
) {
  const cabinetTex = createCabinetTexture();
  const socketTex  = createChargingStationTexture();

  // ==================================================================
  // 1. KABINET DISTRIBUSI DAYA & IoT INDUSTRI (IP66)
  //    DIPINDAHKAN KE ZONA UTILITAS KIRI-BELAKANG (X = -2,28 m, Y = 1,56 m, Z = -0,96 m)
  //    -> Aman & jauh dari ruang tunggu disabilitas di sisi kanan!
  //    -> Ditopang oleh rangka dudukan baja Unistrut yang menumpu kokoh ke lantai.
  // ==================================================================
  const cabinetGroup = new THREE.Group();
  const CAB_X = -2.28, CAB_Y = 1.56, CAB_Z = -0.96;
  cabinetGroup.position.set(CAB_X, CAB_Y, CAB_Z);

  // Rangka kaki penopang Unistrut baja dari lantai ke belakang kabinet (agar tidak tampak melayang di kaca)
  [-0.24, 0.24].forEach(ux => {
    const strutHeight = 2.48 - Y_PLAT;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, strutHeight, 0.045), matSteel);
    strut.position.set(ux, (Y_PLAT + strutHeight / 2) - CAB_Y, -0.14);
    strut.castShadow = true;
    cabinetGroup.add(strut);

    const strutBase = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.014, 0.12), matSteel);
    strutBase.position.set(ux, (Y_PLAT + 0.007) - CAB_Y, -0.14);
    cabinetGroup.add(strutBase);
  });
  [-0.42, 0.42].forEach(by => {
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.04), matSteel);
    crossBar.position.set(0, by, -0.14);
    cabinetGroup.add(crossBar);
  });

  // Karpet isolasi karet keselamatan listrik di lantai bawah kabinet (dielectric safety mat)
  const safetyMat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.008, 0.50), matRubberBlack);
  safetyMat.position.set(0, (Y_PLAT + 0.004) - CAB_Y, 0.06);
  const safetyMatEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.006, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 })
  );
  safetyMatEdge.position.set(0, (Y_PLAT + 0.002) - CAB_Y, 0.06);
  cabinetGroup.add(safetyMatEdge, safetyMat);

  // Bodi utama enklosur baja IP66 (0,58 × 0,88 × 0,28 m)
  const cabBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.88, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xbec3c9, roughness: 0.42, metalness: 0.38 })
  );
  cabBody.castShadow = true; cabBody.receiveShadow = true;
  cabinetGroup.add(cabBody);

  // Topi pelindung hujan (sloped rain hood)
  const cabHood = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.032, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.40, metalness: 0.45 })
  );
  cabHood.position.set(0, 0.455, 0.02);
  cabHood.rotation.x = 0.08;
  cabinetGroup.add(cabHood);

  // Pintu kabinet (monitor LCD hijau, segitiga bahaya & kartu inspeksi)
  const cabDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.82),
    new THREE.MeshStandardMaterial({
      map: cabinetTex, roughness: 0.38, metalness: 0.30,
      emissive: new THREE.Color(0x4ade80), emissiveMap: cabinetTex, emissiveIntensity: 0.14
    })
  );
  cabDoor.position.set(0, 0, 0.142);
  cabinetGroup.add(cabDoor);

  [-0.30, 0.30].forEach(hy => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 10), matSteel);
    hinge.position.set(-0.285, hy, 0.14);
    cabinetGroup.add(hinge);
  });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.10, 0.030), matSteel);
  handle.position.set(0.24, 0.0, 0.152);
  cabinetGroup.add(handle);

  // Cable glands atas & bawah
  [-0.16, -0.05, 0.06, 0.17].forEach(gx => {
    const glandTop = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.035, 10), matGalv);
    glandTop.position.set(gx, 0.465, -0.02);
    const glandBot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.035, 10), matGalv);
    glandBot.position.set(gx, -0.455, -0.02);
    cabinetGroup.add(glandTop, glandBot);
  });

  shelterGroup.add(cabinetGroup);

  // ==================================================================
  // 2. LAYAR PIDS 43" OVERHEAD CENTRAL HANGING (GAYA STASIUN KRL)
  //    Diposisikan di TENGAH ATAS halte (X = 0,00, Y = 2,24, Z = 0,18)
  //    Tinggi plafon rafter pada Z = 0,18 adalah Y = 2,79 m.
  //    Maka drop-pole berakhir presisi di Y = 2,78 m (0,54 m di atas pusat layar)
  //    -> SAMA SEKALI TIDAK MENEMBUS ATAP MAUPUN PANEL SURYA!
  // ==================================================================
  const pidsGroup = new THREE.Group();
  const PIDS_Y = 2.24, PIDS_Z = 0.18;
  const ceilingYAtPids = rafterBottomYAtZ(PIDS_Z); // ~2,79 m
  const poleTopLocalY  = ceilingYAtPids - PIDS_Y;  // ~0,55 m
  const poleBotLocalY  = 0.34;                     // puncak chassis layar
  const poleLen        = poleTopLocalY - poleBotLocalY;

  pidsGroup.position.set(0.0, PIDS_Y, PIDS_Z);

  [-0.42, 0.42].forEach(hx => {
    const dropPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, poleLen, 14), matSteel);
    dropPole.position.set(hx, poleBotLocalY + poleLen / 2, 0);
    dropPole.castShadow = true;
    pidsGroup.add(dropPole);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 14), matStainless);
    collar.position.set(hx, poleBotLocalY + 0.02, 0);
    pidsGroup.add(collar);

    // Flens plafon menempel rata mengikuti kemiringan bawah rafter (tidak tembus ke atas!)
    const ceilingPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.14), matSteel);
    ceilingPlate.position.set(hx, poleTopLocalY, 0);
    ceilingPlate.rotation.x = roofTiltX;
    pidsGroup.add(ceilingPlate);
  });

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.88, 12), matSteel);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, poleBotLocalY + poleLen * 0.5, 0);
  pidsGroup.add(crossbar);

  const pidsChassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.68, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.34, metalness: 0.72 })
  );
  pidsChassis.castShadow = true;
  pidsGroup.add(pidsChassis);

  const pidsVisorF = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.022, 0.11), matSteel);
  pidsVisorF.position.set(0, 0.34, 0.045);
  pidsVisorF.rotation.x = 0.15;
  const pidsVisorB = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.022, 0.11), matSteel);
  pidsVisorB.position.set(0, 0.34, -0.045);
  pidsVisorB.rotation.x = -0.15;
  pidsGroup.add(pidsVisorF, pidsVisorB);

  const pidsScreenMat = new THREE.MeshBasicMaterial({ map: lcdTexture, toneMapped: false });
  const pidsScreenFront = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.61), pidsScreenMat);
  pidsScreenFront.position.set(0, 0, 0.062);
  const pidsScreenBack = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.61), pidsScreenMat);
  pidsScreenBack.rotation.y = Math.PI;
  pidsScreenBack.position.set(0, 0, -0.062);
  pidsGroup.add(pidsScreenFront, pidsScreenBack);

  shelterGroup.add(pidsGroup);

  // ==================================================================
  // 3. STASIUN STOP KONTAK 220V & USB FAST CHARGING
  //    DIPINDAHKAN KE ZONA PENGISIAN DAYA DI SISI KIRI (X = -1,58 m, Y = 0,98 m, Z = -0,88 m)
  //    -> Tepat di sebelah kanan Kabinet Daya (X = -2,28 m)
  //    -> Berjarak bersih 35 cm di sebelah kiri bangku penumpang (ujung armrest bangku di X = -1,23 m)
  //    -> Tidak menabrak bangku dan tidak berada di tempat tunggu disabilitas!
  // ==================================================================
  const socketGroup = new THREE.Group();
  const SOCK_X = -1.58, SOCK_Y = 0.98, SOCK_Z = -0.88;
  socketGroup.position.set(SOCK_X, SOCK_Y, SOCK_Z);

  // Tiang pedestal kokoh dari lantai (Y_PLAT = 0,18) s/d bawah box (Y = 0,76)
  const poleH = (SOCK_Y - 0.22) - Y_PLAT;
  const socketPole = new THREE.Mesh(new THREE.BoxGeometry(0.10, poleH, 0.09), matSteel);
  socketPole.position.set(0, -0.22 - poleH / 2, -0.01);
  socketPole.castShadow = true;
  const socketFoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.20), matSteel);
  socketFoot.position.set(0, Y_PLAT + 0.008 - SOCK_Y, -0.01);
  socketGroup.add(socketPole, socketFoot);

  // Meja penumpu gawai (ergonomic phone/tablet charging shelf) dengan permukaan karet hitam
  const phoneShelf = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.022, 0.18), matStainless);
  phoneShelf.position.set(0, -0.24, 0.09);
  phoneShelf.castShadow = true;
  const shelfPad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.006, 0.14), matRubberBlack);
  shelfPad.position.set(0, -0.227, 0.09);
  const shelfLip = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.028, 0.014), matSteel);
  shelfLip.position.set(0, -0.232, 0.175);
  socketGroup.add(phoneShelf, shelfPad, shelfLip);

  // Enklosur stasiun pengisian daya IP55 + kanopi pelindung atas
  const socketBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.44, 0.13),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.65 })
  );
  socketBox.castShadow = true;
  chargingSocketMesh = socketBox;
  socketGroup.add(socketBox);

  const socketHood = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.022, 0.16), matStainless);
  socketHood.position.set(0, 0.228, 0.015);
  socketHood.rotation.x = 0.10;
  socketGroup.add(socketHood);

  const socketFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.41),
    new THREE.MeshStandardMaterial({
      map: socketTex, roughness: 0.30, metalness: 0.30,
      emissive: new THREE.Color(0x38bdf8), emissiveMap: socketTex, emissiveIntensity: 0.20
    })
  );
  socketFace.position.set(0, 0, 0.067);
  socketGroup.add(socketFace);

  [-0.082, 0.082].forEach(sx => {
    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.105, 0.022),
      new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42, roughness: 0.12 })
    );
    flap.position.set(sx, 0.035, 0.080);
    socketGroup.add(flap);
  });

  chargingLedRing = new THREE.Mesh(
    new THREE.RingGeometry(0.015, 0.023, 18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  chargingLedRing.position.set(0, -0.14, 0.070);
  socketGroup.add(chargingLedRing);
  shelterGroup.add(socketGroup);

  // ==================================================================
  // 4. SISTEM KAMERA PENGAWAS CCTV 4K (DIARAHKAN KE BAGIAN DALAM HALTE)
  // ==================================================================
  // 4A. Dome CCTV di Plafon Interior (X = -0,45, Z = -0,05, menempel di plafon)
  const domeY = rafterBottomYAtZ(-0.05) + 0.03;
  const domeGroup = new THREE.Group();
  domeGroup.position.set(-0.45, domeY, -0.05);

  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.038, 24), matSteel);
  const domeBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.066, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: 0x090d16, roughness: 0.08, transparent: true, opacity: 0.72 })
  );
  domeBubble.rotation.x = Math.PI;
  domeBubble.position.set(0, -0.018, 0);

  const domeLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, 0.035, 16),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.85 })
  );
  domeLens.position.set(0, -0.032, 0.01);
  domeLens.rotation.x = 0.35;
  domeGroup.add(domeBase, domeBubble, domeLens);
  cctvDomeMesh = domeGroup;
  shelterGroup.add(domeGroup);

  // 4B. Bullet CCTV 4K pada Kolom Depan-Kiri (X = -2,66, Y = 2,68, Z = +0,88) — MENGARAH KE INTERIOR
  const bulletCamPos = new THREE.Vector3(-2.65, 2.68, 0.88);
  const interiorAimTarget = new THREE.Vector3(0.10, 1.05, -0.45);

  const camJBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.06), matGalv);
  camJBox.position.set(-2.68, 2.68, 0.92);
  const camArm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 12), matSteel);
  camArm.rotation.z = Math.PI / 2;
  camArm.position.set(-2.64, 2.68, 0.90);
  shelterGroup.add(camJBox, camArm);

  const bulletGroup = new THREE.Group();
  bulletGroup.position.copy(bulletCamPos);
  bulletGroup.lookAt(interiorAimTarget);

  const bBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.046, 0.19, 20),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.30, metalness: 0.35 })
  );
  bBody.rotation.x = Math.PI / 2;
  bBody.position.set(0, 0, 0.10);
  bulletGroup.add(bBody);

  const bHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.050, 0.050, 0.16, 20, 1, true, -Math.PI / 2, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.40, side: THREE.DoubleSide })
  );
  bHood.rotation.x = Math.PI / 2;
  bHood.position.set(0, 0.008, 0.11);
  bulletGroup.add(bHood);

  const bLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.022, 20),
    new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.08, metalness: 0.90 })
  );
  bLens.rotation.x = Math.PI / 2;
  bLens.position.set(0, 0, 0.196);
  const bIrRing = new THREE.Mesh(
    new THREE.RingGeometry(0.022, 0.030, 20),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
  );
  bIrRing.position.set(0, 0, 0.208);
  bulletGroup.add(bLens, bIrRing);

  cctvFovGroup = new THREE.Group();
  const fovDist = bulletCamPos.distanceTo(interiorAimTarget);
  const fovConeGeo = new THREE.ConeGeometry(1.15, fovDist, 24, 1, true);
  fovConeGeo.translate(0, -fovDist / 2, 0);
  fovConeGeo.rotateX(-Math.PI / 2);
  const fovConeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false
  });
  const fovCone = new THREE.Mesh(fovConeGeo, fovConeMat);
  fovCone.position.set(0, 0, 0.21);
  cctvFovGroup.add(fovCone);
  bulletGroup.add(cctvFovGroup);

  cctvBulletMesh = bulletGroup;
  shelterGroup.add(bulletGroup);

  // ==================================================================
  // 5. PENERANGAN LINIER LED IP65 + SENSOR RADAR MICROWAVE & LDR
  //    Dipasang menempel presisi pada sub-rafter plafon (mengikuti roofTiltX)
  // ==================================================================
  const lightingGroup = new THREE.Group();
  lightingGroup.position.set(0, rafterBottomYAtZ(-0.07) + 0.04, -0.07);
  lightingGroup.rotation.x = roofTiltX;

  [-1.375, 1.375].forEach(lx => {
    const stripHousing = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.042, 2.10), matAluminum);
    stripHousing.position.set(lx, -0.022, 0);
    lightingGroup.add(stripHousing);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.22, roughness: 0.2
    });
    ceilingLedMeshes.push(ledMat);

    const ledDiffuser = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.022, 2.04), ledMat);
    ledDiffuser.position.set(lx, -0.040, 0);
    lightingGroup.add(ledDiffuser);
  });

  const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.024, 16), matSteel);
  radarBase.position.set(0.45, -0.025, 0.16);
  const radarDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
  );
  radarDome.rotation.x = Math.PI;
  radarDome.position.set(0.45, -0.038, 0.16);
  lightingGroup.add(radarBase, radarDome);
  shelterGroup.add(lightingGroup);

  // ==================================================================
  // 6. POS BANTUAN DARURAT SOS (Kolom Depan-Kanan X = 2,75, Z = +0,98, Tinggi 110 cm)
  // ==================================================================
  const panicGroup = new THREE.Group();
  panicGroup.position.set(2.75, 1.22, 0.98);

  const panicBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.38, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.28 })
  );
  panicBox.castShadow = true;
  panicGroup.add(panicBox);

  const panicPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  panicPlate.position.set(0, 0, 0.062);
  panicGroup.add(panicPlate);

  for (let sy = 0.08; sy <= 0.135; sy += 0.014) {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.005, 0.005), matStainless);
    grille.position.set(0, sy, 0.065);
    panicGroup.add(grille);
  }

  const btnCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.054, 0.024, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, side: THREE.DoubleSide })
  );
  btnCollar.rotation.x = Math.PI / 2;
  btnCollar.position.set(0, -0.04, 0.072);
  panicGroup.add(btnCollar);

  const panicBtnMat = new THREE.MeshStandardMaterial({
    color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.38, roughness: 0.24
  });
  panicButtonMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.044, 0.036, 24), panicBtnMat);
  panicButtonMesh.rotation.x = Math.PI / 2;
  panicButtonMesh.position.set(0, -0.04, 0.076);
  panicGroup.add(panicButtonMesh);

  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.02, 16), matSteel);
  beaconBase.position.set(0, 0.20, 0);
  const beaconDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.030, 0.046, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xff0040, transparent: true, opacity: 0.85, roughness: 0.1 })
  );
  beaconDome.position.set(0, 0.23, 0);
  panicGroup.add(beaconBase, beaconDome);

  panicHaloMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.14, 24),
    new THREE.MeshBasicMaterial({ color: 0xff0040, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  panicHaloMesh.position.set(0, 0.23, 0.04);
  panicGroup.add(panicHaloMesh);
  shelterGroup.add(panicGroup);
}

/* ------------------------------------------------------------------ */
/* JALUR KONDUIT KABEL EMT & CABLE TRAY BAJA (100% MENEMPEL RANGKA)    */
/* ------------------------------------------------------------------ */
function buildEnergyConduitsAndParticles(matGalv, matSteel, rafterBottomYAtZ) {
  wiringGroup = new THREE.Group();
  energyParticlesGroup = new THREE.Group();
  circuitLabelsGroup = new THREE.Group();
  circuitLabelsGroup.visible = false;
  shelterGroup.add(wiringGroup, energyParticlesGroup, circuitLabelsGroup);

  // 1) Kotak Header Distribusi Utama (Main Distribution Junction TrunkBox) di atas Kabinet Daya
  //    Menempel tepat di bawah balok girder belakang (X = -2,28, Y = 2,56, Z = -1,02)
  const mainTrunkBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.11), matGalv);
  mainTrunkBox.position.set(-2.28, 2.56, -1.02);
  mainTrunkBox.castShadow = true;
  wiringGroup.add(mainTrunkBox);

  // 2) Cable Tray / Kanal Trunking Baja Galvanis di sepanjang sisi dalam Balok Girder Belakang
  //    (X = -2,68 s/d +2,68 m, Y = 2,58 m, Z = -1,04 m) — tempat seluruh pipa berjalan rapi!
  const rearCableTray = new THREE.Mesh(new THREE.BoxGeometry(5.38, 0.055, 0.065), matSteel);
  rearCableTray.position.set(0.0, 2.58, -1.04);
  wiringGroup.add(rearCableTray);

  // Palang Unistrut pengikat manifold pipa vertikal di antara puncak kabinet (Y=2,02) dan Header Box (Y=2,56)
  [2.15, 2.38].forEach(uy => {
    const unistrut = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.032, 0.028), matSteel);
    unistrut.position.set(-2.28, uy, -1.01);
    wiringGroup.add(unistrut);
  });

  function createOrthoRoundedPath(pts, radius = 0.045) {
    const curvePath = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) {
      const pPrev = pts[i];
      const pNext = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(pNext, pPrev);
      const len = dir.length();
      if (len < 0.001) continue;
      dir.normalize();

      const startOffset = (i === 0) ? 0 : Math.min(radius, len * 0.4);
      const endOffset   = (i === pts.length - 2) ? 0 : Math.min(radius, len * 0.4);

      const segStart = pPrev.clone().addScaledVector(dir, startOffset);
      const segEnd   = pNext.clone().addScaledVector(dir, -endOffset);
      curvePath.add(new THREE.LineCurve3(segStart, segEnd));

      if (i < pts.length - 2) {
        const pAfter = pts[i + 2];
        const nextLen = pAfter.distanceTo(pNext);
        if (nextLen >= 0.001) {
          const dirNext = new THREE.Vector3().subVectors(pAfter, pNext).normalize();
          const cornerEnd = pNext.clone().addScaledVector(dirNext, Math.min(radius, nextLen * 0.4));
          curvePath.add(new THREE.QuadraticBezierCurve3(segEnd, pNext.clone(), cornerEnd));
        }
      }
    }
    return curvePath;
  }

  const Y_BACK_TRAY  = 2.58;
  const Y_FRONT_BEAM = 2.94;

  // 5 Sirkuit Konduit EMT — semua titik berada tepat di permukaan balok/rafter/kolom (0% melayang!)
  const routes = [
    {
      // Sirkuit 1: Array Panel Surya -> Combiner Box Atap -> Turun Vertikal di Manifold Kiri ke MPPT Kabinet
      name: 'solar_to_cabinet',
      labelTitle: '1. INPUT PV SURYA',
      labelSpec: '48V DC · 1.400 Wp → MPPT',
      labelHex: '#06b6d4',
      labelPos: new THREE.Vector3(-1.35, 2.92, -1.04),
      type: 'charge',
      color: 0x06b6d4,
      points: [
        new THREE.Vector3( 1.95, 2.74, -1.02),
        new THREE.Vector3(-2.44, 2.74, -1.02),
        new THREE.Vector3(-2.44, 2.56, -1.00),
        new THREE.Vector3(-2.44, 2.02, -0.98),
      ]
    },
    {
      // Sirkuit 2: Kabinet Daya -> Pendek & Lurus di Rangka Bawah langsung ke Stasiun Stop Kontak & USB di sebelahnya
      name: 'cabinet_to_socket',
      labelTitle: '2. STOP KONTAK & USB PD',
      labelSpec: '220V AC & USB-C 30W · ELCB',
      labelHex: '#0ea5e9',
      labelPos: new THREE.Vector3(-1.88, 0.72, -0.95),
      type: 'load',
      color: 0x0ea5e9,
      points: [
        new THREE.Vector3(-2.12, 1.12, -0.98),
        new THREE.Vector3(-2.12, 0.56, -0.98),
        new THREE.Vector3(-1.58, 0.56, -0.98),
        new THREE.Vector3(-1.58, 0.56, -0.89),
        new THREE.Vector3(-1.58, 0.76, -0.89),
      ]
    },
    {
      // Sirkuit 3: Kabinet -> Naik Vertikal ke Header Box -> Menyusuri Girder Belakang ke X=0 -> Mengikuti Rafter Tengah ke Layar PIDS
      name: 'cabinet_to_pids',
      labelTitle: '3. LAYAR PIDS TENGAH (KRL)',
      labelSpec: '24V DC · 60W + Gigabit Data',
      labelHex: '#6366f1',
      labelPos: new THREE.Vector3(-0.65, 2.72, -1.04),
      type: 'load',
      color: 0x6366f1,
      points: [
        new THREE.Vector3(-2.33, 2.02, -0.98),
        new THREE.Vector3(-2.33, Y_BACK_TRAY, -1.02),
        new THREE.Vector3( 0.00, Y_BACK_TRAY, -1.02),
        new THREE.Vector3( 0.00, rafterBottomYAtZ(-1.02) + 0.02, -1.02),
        new THREE.Vector3( 0.00, rafterBottomYAtZ( 0.18) + 0.02,  0.18),
        new THREE.Vector3( 0.00, 2.58, 0.18),
      ]
    },
    {
      // Sirkuit 4: Kabinet -> Naik Vertikal -> Menyusuri Girder Belakang -> Masuk ke Sub-Rafter Lampu LED & Radar
      name: 'cabinet_to_lighting',
      labelTitle: '4. LED LINIER & RADAR',
      labelSpec: '24V DC · 25W Dimming Otomatis',
      labelHex: '#f59e0b',
      labelPos: new THREE.Vector3(1.38, 2.78, -0.25),
      type: 'load',
      color: 0xf59e0b,
      points: [
        new THREE.Vector3(-2.23, 2.02, -0.98),
        new THREE.Vector3(-2.23, Y_BACK_TRAY + 0.02, -1.04),
        new THREE.Vector3(-1.375, Y_BACK_TRAY + 0.02, -1.04),
        new THREE.Vector3(-1.375, rafterBottomYAtZ(-0.07) + 0.02, -0.07),
        new THREE.Vector3( 1.375, rafterBottomYAtZ(-0.07) + 0.02, -0.07),
      ]
    },
    {
      // Sirkuit 5: Kabinet -> Naik ke Rafter Kiri -> Maju ke Kolom Depan-Kiri (CCTV Interior)
      //            -> Menyusuri Girder Depan ke Kolom Depan-Kanan -> Turun di Kolom Depan-Kanan ke Interkom SOS
      name: 'cabinet_to_cctv_sos',
      labelTitle: '5. CCTV 4K & INTERKOM SOS',
      labelSpec: '48V PoE + VoIP Darurat 112',
      labelHex: '#f43f5e',
      labelPos: new THREE.Vector3(2.55, 2.15, 0.98),
      type: 'load',
      color: 0xf43f5e,
      points: [
        new THREE.Vector3(-2.12, 2.02, -0.98),
        new THREE.Vector3(-2.12, Y_BACK_TRAY - 0.02, -1.04),
        new THREE.Vector3(-2.68, Y_BACK_TRAY - 0.02, -1.04),
        new THREE.Vector3(-2.68, Y_FRONT_BEAM, 0.92),
        new THREE.Vector3( 2.68, Y_FRONT_BEAM, 0.92),
        new THREE.Vector3( 2.68, 1.40, 0.94),
      ]
    }
  ];

  const jBoxGeo  = new THREE.BoxGeometry(0.048, 0.048, 0.036);
  const clampGeo = new THREE.BoxGeometry(0.028, 0.028, 0.028);

  routes.forEach(route => {
    const path = createOrthoRoundedPath(route.points, 0.045);
    const tubeGeo = new THREE.TubeGeometry(path, 48, 0.010, 8, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: route.color, emissive: route.color, emissiveIntensity: 0.30,
      roughness: 0.32, metalness: 0.72
    });
    wiringGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    route.points.forEach((pt, idx) => {
      if (idx === 0 || idx === route.points.length - 1) return;
      const jb = new THREE.Mesh(jBoxGeo, matGalv);
      jb.position.copy(pt);
      wiringGroup.add(jb);
    });

    for (let i = 0; i < route.points.length - 1; i++) {
      const pA = route.points[i], pB = route.points[i + 1];
      const segLen = pA.distanceTo(pB);
      if (segLen > 0.65) {
        const nClamps = Math.floor(segLen / 0.65);
        for (let k = 1; k <= nClamps; k++) {
          const cp = new THREE.Vector3().lerpVectors(pA, pB, k / (nClamps + 1));
          const saddle = new THREE.Mesh(clampGeo, matSteel);
          saddle.position.copy(cp);
          wiringGroup.add(saddle);
        }
      }
    }

    for (let i = 0; i < 3; i++) {
      const pMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.021, 10, 10),
        new THREE.MeshBasicMaterial({ color: route.color })
      );
      energyParticlesGroup.add(pMesh);
      energyParticles.push({
        mesh: pMesh,
        curve: path,
        type: route.type,
        offset: i / 3,
        speed: route.type === 'charge' ? 0.35 : 0.25
      });
    }

    const lblTex = createCircuitLabelTexture(route.labelTitle, route.labelSpec, route.labelHex);
    const lblSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblTex, depthTest: false }));
    lblSprite.scale.set(0.95, 0.27, 1);
    lblSprite.position.copy(route.labelPos);
    circuitLabelsGroup.add(lblSprite);
  });
}

/* ------------------------------------------------------------------ */
/* HUMAN TOUCH, STIKER REGULASI, TEMPAT SAMPAH PILAH & RAMBU HALTE     */
/* ------------------------------------------------------------------ */
function buildHumanTouchDetails(matSteel, matStainless, matConcrete, Y_PLAT) {
  const detailsGroup = new THREE.Group();

  // 1) Tempat Sampah Pilah 2 Kompartemen (Organik & Anorganik) di Sisi Kiri Peron (X = -3,38, Z = -0,68)
  const binGroup = new THREE.Group();
  binGroup.position.set(-3.38, Y_PLAT, -0.68);

  [-0.22, 0.22].forEach(px => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 12), matSteel);
    post.position.set(px, 0.43, 0);
    binGroup.add(post);
  });
  const binHood = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.025, 0.34), matSteel);
  binHood.position.set(0, 0.87, 0);
  binHood.rotation.x = 0.08;
  binGroup.add(binHood);

  [
    { x: -0.11, type: 'organik',   rimCol: 0x15803d },
    { x:  0.11, type: 'anorganik', rimCol: 0xca8a04 }
  ].forEach(b => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.56, 18), matStainless);
    drum.position.set(b.x, 0.44, 0);
    drum.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.098, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: b.rimCol, roughness: 0.4 })
    );
    rim.position.set(b.x, 0.72, 0);
    const labelPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12, 0.12),
      new THREE.MeshStandardMaterial({ map: createStickerTexture(b.type), roughness: 0.4 })
    );
    labelPlane.position.set(b.x, 0.46, 0.096);
    binGroup.add(drum, rim, labelPlane);
  });
  detailsGroup.add(binGroup);

  // 2) TIANG RAMBU "HALTE" DISHUB BIRU-PUTIH (X = -3,45, Z = +1,16)
  //    DIPERBAIKI: Pelat rambu dipasang DI DEPAN tiang (Z = +0,036 m dari sumbu tiang)
  //    menggunakan 2 klem bracket belakang, dan tiang berhenti di bawah puncak rambu
  //    sehingga tulisan & ikon "HALTE" 100% BERSIH tanpa tertutup tiang!
  const signPoleGroup = new THREE.Group();
  signPoleGroup.position.set(-3.45, Y_PLAT, 1.16);

  // Tiang pipa galvanis (berada di Z = 0, tinggi 2,26 m) + pelat dasar lantai
  const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.26, 14), matStainless);
  sPole.position.set(0, 1.13, 0);
  sPole.castShadow = true;
  const sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.070, 0.018, 14), matSteel);
  sBase.position.set(0, 0.009, 0);
  const sCap  = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), matStainless);
  sCap.position.set(0, 2.26, 0);
  signPoleGroup.add(sPole, sBase, sCap);

  // 2 Bracket klem pengikat di belakang papan rambu (menghubungkan tiang Z=0 ke papan Z=+0,038)
  [1.92, 2.18].forEach(by => {
    const clampRing = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.024, 14), matSteel);
    clampRing.position.set(0, by, 0);
    const clampBar  = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.024), matSteel);
    clampBar.position.set(0, by, 0.022);
    signPoleGroup.add(clampRing, clampBar);
  });

  // Pelat belakang aluminium + wajah rambu "HALTE" di sisi DEPAN (Z = +0,040, sama sekali tidak tertembus tiang!)
  const sBacking = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.012), matSteel);
  sBacking.position.set(0, 2.05, 0.036);
  sBacking.castShadow = true;
  const sFrontFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42),
    new THREE.MeshStandardMaterial({ map: createStickerTexture('busstop'), roughness: 0.32 })
  );
  sFrontFace.position.set(0, 2.05, 0.043);
  signPoleGroup.add(sBacking, sFrontFace);
  detailsGroup.add(signPoleGroup);

  // 3) Stiker-stiker informasi & keselamatan pada kaca dan tiang
  const stickers = [
    { type: 'nosmoke',   w: 0.14, h: 0.14, x: -0.31, y: 1.72, z: -1.104, ry: 0 },
    { type: 'priority',  w: 0.15, h: 0.15, x:  0.93, y: 1.40, z: -1.104, ry: 0 },
    { type: 'priority',  w: 0.22, h: 0.22, x:  1.96, y: 1.52, z: -1.104, ry: 0 },
    { type: 'qr',        w: 0.13, h: 0.13, x: -2.67, y: 1.18, z:  0.98,  ry: Math.PI / 2 },
    { type: 'boardsign', w: 0.18, h: 0.18, x:  2.67, y: 1.68, z:  0.98,  ry: -Math.PI / 2 },
  ];
  stickers.forEach(s => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(s.w, s.h),
      new THREE.MeshStandardMaterial({ map: createStickerTexture(s.type), roughness: 0.35 })
    );
    m.position.set(s.x, s.y, s.z);
    m.rotation.y = s.ry;
    detailsGroup.add(m);
  });

  // 4) Noda air/pemakaian samar di lantai
  [
    { x: -2.78, z: -1.25, s: 0.65, seed: 101 },
    { x:  0.00, z: -0.18, s: 0.85, seed: 202 },
    { x:  1.88, z:  0.40, s: 0.70, seed: 303 },
  ].forEach(st => {
    const stain = new THREE.Mesh(
      new THREE.PlaneGeometry(st.s, st.s),
      new THREE.MeshBasicMaterial({ map: createStainTexture(st.seed), transparent: true, opacity: 0.45, depthWrite: false })
    );
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(st.x, Y_PLAT + 0.002, st.z);
    detailsGroup.add(stain);
  });

  // 5) Rumput tipis di tepi luar belakang peron
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.9 });
  const grassRng = makeRng(707);
  [-3.2, -1.9, -0.4, 1.1, 2.5].forEach(gx => {
    for (let k = 0; k < 4; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06 + grassRng() * 0.06, 0.03 + grassRng() * 0.04, 0.04), grassMat);
      blade.position.set(gx + (grassRng() - 0.5) * 0.25, 0.02, -1.78 - grassRng() * 0.05);
      blade.rotation.y = grassRng() * Math.PI;
      detailsGroup.add(blade);
    }
  });

  shelterGroup.add(detailsGroup);
}

/* ------------------------------------------------------------------ */
/* GROUP PENUMPANG (dikosongkan agar fokus pada arsitektur halte)      */
/* ------------------------------------------------------------------ */
function buildInclusiveFigures() {
  passengersGroup = new THREE.Group();
  shelterGroup.add(passengersGroup);
}

/* ------------------------------------------------------------------ */
/* ANOTASI DIMENSI 3D LENGKAP (6,00 m × 2,65 m × 3,10 m & Ramp 1,60 m) */
/* ------------------------------------------------------------------ */
function buildDimensionAnnotations() {
  dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'dimensionsGroup';

  const dimLineMat   = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
  const dimYellowMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 });

  function createDimLine(p1, p2, mat = dimLineMat) {
    const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const line = new THREE.Line(geo, mat);
    dimensionsGroup.add(line);
    return line;
  }

  // 1. PANJANG HALTE (6,00 m)
  const yPanjang = 3.72, zPanjang = 1.25;
  createDimLine(new THREE.Vector3(-2.94, 3.16, zPanjang), new THREE.Vector3(-2.94, yPanjang + 0.12, zPanjang));
  createDimLine(new THREE.Vector3( 2.94, 3.16, zPanjang), new THREE.Vector3( 2.94, yPanjang + 0.12, zPanjang));
  createDimLine(new THREE.Vector3(-2.94, yPanjang, zPanjang), new THREE.Vector3(2.94, yPanjang, zPanjang));
  createDimLine(new THREE.Vector3(-3.02, yPanjang - 0.08, zPanjang), new THREE.Vector3(-2.86, yPanjang + 0.08, zPanjang));
  createDimLine(new THREE.Vector3( 2.86, yPanjang - 0.08, zPanjang), new THREE.Vector3( 3.02, yPanjang + 0.08, zPanjang));

  const badgePanjang = createDimensionBadge('PANJANG: 6,00 m', 'Struktur Halte (Platform: 7,60 m)', '#06b6d4');
  badgePanjang.position.set(0, yPanjang + 0.38, zPanjang);
  dimensionsGroup.add(badgePanjang);

  // 2. LEBAR HALTE (2,65 m)
  const xLebar = -3.45, yLebar = 2.85;
  createDimLine(new THREE.Vector3(-2.94, 2.70, -1.35), new THREE.Vector3(xLebar - 0.12, yLebar, -1.35));
  createDimLine(new THREE.Vector3(-2.94, 3.08,  1.25), new THREE.Vector3(xLebar - 0.12, yLebar,  1.25));
  createDimLine(new THREE.Vector3(xLebar, yLebar, -1.35), new THREE.Vector3(xLebar, yLebar, 1.25));
  createDimLine(new THREE.Vector3(xLebar, yLebar - 0.08, -1.43), new THREE.Vector3(xLebar, yLebar + 0.08, -1.27));
  createDimLine(new THREE.Vector3(xLebar, yLebar - 0.08,  1.17), new THREE.Vector3(xLebar, yLebar + 0.08,  1.33));

  const badgeLebar = createDimensionBadge('LEBAR: 2,65 m', 'Atap PLTS (Platform: 3,40 m)', '#38bdf8');
  badgeLebar.position.set(xLebar - 0.25, yLebar + 0.38, -0.05);
  dimensionsGroup.add(badgeLebar);

  // 3. TINGGI HALTE (3,10 m)
  const xTinggi = -3.50, zTinggi = -1.45;
  createDimLine(new THREE.Vector3(-2.94, 0.00, zTinggi), new THREE.Vector3(xTinggi - 0.15, 0.00, zTinggi));
  createDimLine(new THREE.Vector3(-2.94, 3.10, zTinggi), new THREE.Vector3(xTinggi - 0.15, 3.10, zTinggi));
  createDimLine(new THREE.Vector3(xTinggi, 0.00, zTinggi), new THREE.Vector3(xTinggi, 3.10, zTinggi));
  createDimLine(new THREE.Vector3(xTinggi - 0.08, -0.08, zTinggi), new THREE.Vector3(xTinggi + 0.08, 0.08, zTinggi));
  createDimLine(new THREE.Vector3(xTinggi - 0.08,  3.02, zTinggi), new THREE.Vector3(xTinggi + 0.08, 3.18, zTinggi));

  const badgeTinggi = createDimensionBadge('TINGGI: 3,10 m', 'Puncak Kanopi (Clearance: 2,55 m)', '#a855f7');
  badgeTinggi.position.set(xTinggi - 0.25, 1.65, zTinggi);
  dimensionsGroup.add(badgeTinggi);

  // 4. RAMP DISABILITAS (1,60 m)
  const xRamp = 4.65, yRamp = 1.38;
  createDimLine(new THREE.Vector3(xRamp, 0.12, -0.75), new THREE.Vector3(xRamp, yRamp + 0.08, -0.75), dimYellowMat);
  createDimLine(new THREE.Vector3(xRamp, 0.12,  0.85), new THREE.Vector3(xRamp, yRamp + 0.08,  0.85), dimYellowMat);
  createDimLine(new THREE.Vector3(xRamp, yRamp, -0.75), new THREE.Vector3(xRamp, yRamp, 0.85), dimYellowMat);
  createDimLine(new THREE.Vector3(xRamp, yRamp - 0.06, -0.81), new THREE.Vector3(xRamp, yRamp + 0.06, -0.69), dimYellowMat);
  createDimLine(new THREE.Vector3(xRamp, yRamp - 0.06,  0.79), new THREE.Vector3(xRamp, yRamp + 0.06,  0.91), dimYellowMat);

  const badgeRamp = createDimensionBadge('RAMP DISABILITAS: 1,60 m', 'Kemiringan 1:12 + Boarding Bridge Bus', '#facc15');
  badgeRamp.position.set(xRamp, yRamp + 0.38, 0.05);
  dimensionsGroup.add(badgeRamp);

  shelterGroup.add(dimensionsGroup);
}
