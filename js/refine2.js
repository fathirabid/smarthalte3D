/**
 * refine2.js — patch tahap 2 (non-destruktif, Three.js r128)
 * MUAT PALING AKHIR di index.html, setelah refine.js:
 *   <script src="js/refine2.js"></script>
 *
 * Isi:
 *  1. Rangka: braket diagonal yang menggantung dihapus, diganti penyangga yang menyambung ke rafter
 *  2. CCTV dome 360° dipasang benar (pipa + plat plafon), berputar pelan, dan dijelaskan di data komponen
 *  3. Kaki bangku diseragamkan (portal H di bawah sekat armrest, jarak sama)
 *  4. Tempat sampah dipindah ke depan (ubah BIN_POS di bawah bila ingin geser)
 *  5. Jalan diperlebar 2 lajur + zona naik kursi roda, zebra cross, trotoar seberang
 *  6. X-Ray: label lengkap (tidak terpotong) + tabel info kabel
 *  7. Warning Touch (sensor tepi peron + buzzer + lampu LED) bisa dinyalakan/dimatikan; SOS -> sirene
 *  7b. Tombol panggil bantuan disabilitas: bisa disimulasikan (lampu, suara, jembatan boarding turun, banner PIDS)
 *  8. Layar PIDS 30 fps + strip bawah bergilir (bus mendekat / status / energi)
 *  9. Simulasi pengisian daya: pilih perangkat & port, baterai naik live
 * 10. Tombol SOS dipindah ke tiang tengah; lampu sirene SOS berputar realistis (beam + spotlight)
 * 12. Sirene SOS di atap pojok kanan (LED bar + beacon berputar), SOS bisa dinyalakan/dimatikan dengan klik
 * 13. Kabel dirapikan: talang ladder, jalur paralel per sirkuit, klem, pita warna
 * 14. Tampilan awal bersih: pin, dimensi, dan panel teknis tidak aktif saat dibuka
 * 11. Pengumuman bus ala stasiun kereta (chime + suara Indonesia) untuk simulasi datang/berangkat
 */

(function () {
  'use strict';

  // ---------- Konfigurasi yang mudah diubah ----------
  const DZ_SHELTER = -0.45;                    // Halte dimundurkan 45 cm ke belakang (-Z) untuk memperlebar ruang berdiri & koridor jalan
  const BIN_POS = { x: -3.72, z: 1.16 + DZ_SHELTER };      // Tempat sampah: di kiri rambu halte, satu garis
  const SIGN_X = -3.18, SIGN_Z = 1.16 + DZ_SHELTER;        // Rambu halte digeser ke kanan agar urutannya: tempat sampah, lalu rambu
  const ROOF_Y = 2.88, ROOF_Z = -0.07 + DZ_SHELTER, Y_PLAT = 0.18;
  const TAN = Math.tan(THREE.MathUtils.degToRad(8.5));
  const roofC = z => ROOF_Y + (z - ROOF_Z) * TAN;
  const near = (a, b) => Math.abs(a - b) < 1e-6;

  // ---------- Helper ----------
  const findAll = (root, pred) => { const r = []; root.traverse(o => { if (pred(o)) r.push(o); }); return r; };
  const isBox = (m, w, h, d) => m.isMesh && m.geometry && m.geometry.type === 'BoxGeometry' &&
    near(m.geometry.parameters.width, w) && near(m.geometry.parameters.height, h) && near(m.geometry.parameters.depth, d);
  const isCyl = (m, r, h) => m.isMesh && m.geometry && m.geometry.type === 'CylinderGeometry' &&
    near(m.geometry.parameters.radiusTop, r) && near(m.geometry.parameters.height, h);
  const removeMesh = m => {
    if (m.parent) m.parent.remove(m);
    for (let i = swappableMaterials.length - 1; i >= 0; i--) if (swappableMaterials[i].mesh === m) swappableMaterials.splice(i, 1);
  };
  const safe = (name, fn) => { try { fn(); } catch (e) { console.error('[refine2] ' + name, e); } };
  const steelMat = () => new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.34, metalness: 0.76 });
  const inoxMat = () => new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 });

  function strut(p1, p2, t, mat) {
    const d = p2.clone().sub(p1), L = d.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, L), mat);
    m.position.copy(p1).addScaledVector(d, 0.5);
    m.lookAt(p2);
    m.castShadow = true;
    return m;
  }

  // ---------- Audio (Web Audio, tanpa file, safe unlock setelah interaksi pengguna) ----------
  let actx = null, soundOn = true, audioUnlocked = false;
  const unlockAudio = () => {
    audioUnlocked = true;
    if (actx && actx.state === 'suspended') actx.resume();
  };
  ['click', 'pointerup', 'keydown'].forEach(ev => window.addEventListener(ev, unlockAudio, { once: true, passive: true }));
  function audio() {
    if (!soundOn || !audioUnlocked) return null;
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; actx = new C(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function beep(freq, start, dur, type, vol) {
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.07, t0 + 0.01);
    g.gain.setValueAtTime(vol || 0.07, t0 + dur - 0.02);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // ---------- State runtime ----------
  let domePan = null, sosPressUntil = 0, assistPressUntil = 0;
  const targets = [];

  // ---------- Patch data komponen (dome dijelaskan) ----------
  safe('data', () => {
    const c = COMPONENTS_DATA.find(x => x.id === 'cctv');
    if (!c) return;
    c.description += ' Selain kamera bullet di kolom depan-kiri, ada 1 kamera dome 360° (PTZ 4K) yang digantung pada purlin ' +
      'di atas bangku. Fungsinya memantau seluruh ruang tunggu tanpa titik buta; lensanya berputar otomatis menyapu area.';
    c.specs.push({ label: 'Kamera Dome 360°', value: '1× PTZ 4K di plafon, menyapu seluruh ruang tunggu' });
    const a = COMPONENTS_DATA.find(x => x.id === 'accessibility');
    if (a) {
      a.description += ' Di sisi kanan ruang tunggu kursi roda ada tombol panggil bantuan (tinggi 90 cm, berhuruf Braille): ' +
        'sekali tekan, sinyal dikirim ke petugas halte dan pengemudi bus agar menyiapkan ramp dan menunggu lebih lama.';
      a.specs.push({ label: 'Tombol Panggil Bantuan', value: 'Tinggi 90 cm · sinyal ke petugas & pengemudi bus' });
      a.actionLabel = 'Simulasikan Panggilan Bantuan';
      a.actionFn = 'triggerAssistDemo';
    }
    const p = COMPONENTS_DATA.find(x => x.id === 'panic');
    if (p) {
      p.anchor = new THREE.Vector3(0, 1.5, -1.0 + DZ_SHELTER);
      p.camPos = new THREE.Vector3(0.9, 1.55, 1.5 + DZ_SHELTER);
      p.camTarget = new THREE.Vector3(0, 1.25, -1.05 + DZ_SHELTER);
      p.description += ' Pos SOS dipasang di tiang tengah halte dengan box darurat, plakat peringatan "HATI-HATI JANGAN PENCET SEMBARANGAN", penutup pelindung transparan (lift cover), dan sirene atap. Klik tombol untuk membuka pelindung dan menyalakan sirene, klik lagi untuk mematikan.';
      p.actionLabel = 'Nyalakan / Matikan Simulasi SOS';
    }
    COMPONENTS_DATA.push({
      id: 'edge', name: 'Warning Touch: Sensor Tepi Peron, Buzzer & Lampu LED', shortName: 'Warning Touch',
      category: 'Keselamatan Tepi Peron', powerBadge: '12 W siaga · buzzer 85 dB', color: '#ef4444',
      anchor: new THREE.Vector3(-0.2, 0.5, 1.45), camPos: new THREE.Vector3(0.6, 1.5, 4.1), camTarget: new THREE.Vector3(-0.2, 0.3, 1.5),
      description: 'Sistem peringatan keselamatan tepi peron (Warning Touch): ubin taktil kuning untuk tunanetra, ditambah sensor ultrasonik ' +
        'dan strobo merah di kolom depan (dengan plakat peringatan jangan disentuh/dipencet sembarangan), buzzer 85 dB, serta deret modul LED kanstin. ' +
        'Bekerja otomatis saat batas aman dilanggar.',
      specs: [
        { label: 'Sensor', value: '2× ultrasonik (0,3–3 m) di tiap kolom depan, tinggi 1,95 m' },
        { label: 'Buzzer', value: 'Piezo 85 dB @ 1 m, nada 2,9 kHz, 3 bunyi per siklus' },
        { label: 'Lampu', value: '2× strobo LED merah + 13 modul LED rata di kanstin' },
        { label: 'Ubin taktil', value: 'Warning (kubah) sepanjang tepi, sesuai Permen PUPR 14/2017' },
      ],
      actionLabel: 'Nyalakan / Matikan Warning Touch', actionFn: 'toggleEdgeAlarm',
    });
  });

  // ============================================================
  // Hook ke proses pembangunan model
  // ============================================================
  const _build = buildBusStopModel;
  buildBusStopModel = function (sc) { _build(sc); refineModel2(sc); };

  function refineModel2(sc) {
    safe('peron-mundur', repositionShelterAndFloor);
    safe('rangka', fixFrame);
    safe('dome', fixDome);
    safe('bangku', fixBench);
    safe('sampah', moveBin);
    safe('jalan', widenRoad);
    safe('lingkungan', buildUrbanEnvironment);
    safe('xray', rebuildXray);
    safe('sos-pos', moveSos);
    safe('kabel', rebuildWiring);
    safe('alarm', buildEdgeAlarm);
    safe('bantuan', setupAssist);
    safe('sos', buildSosBeacon);
    safe('interaksi', setupInteraction);
    safe('lcd', setupLcd);
    safe('charger', setupCharger);
    safe('ui', setupHeaderButtons);
    safe('kamera-bawah', setupFooterCameraNav);
    safe('layout', layoutUi);
    safe('awal', setInitialUi);
    safe('atmosfer-plts', setupAtmosphereAndSolarPhysics);
    startTick();
  }

  // ---------- 0. Geser Halte ke Belakang & Perbesar Lantai Peron ----------
  function repositionShelterAndFloor() {
    const DZ = DZ_SHELTER; // -0.45 m

    // 1) Perbesar lantai peron dasar (platformBase beton)
    // Semula: 7.60 × 0.15 × 3.40 (Z: -1.70 s/d +1.70, X: -4.00 s/d +3.60, center: -0.20, 0.075, 0.0)
    // Menjadi: 8.20 × 0.15 × 4.15 (Z: -2.45 s/d +1.70, X: -4.60 s/d +3.60, center: -0.50, 0.075, -0.375)
    // Sisi depan tetap di Z = +1.70 (presisi sejajar kanstin, saluran air jalan, dan dek boarding bus)
    const pb = findAll(shelterGroup, m => isBox(m, 7.60, 0.15, 3.40))[0];
    if (pb) {
      pb.geometry.dispose();
      pb.geometry = new THREE.BoxGeometry(8.20, 0.15, 4.15);
      pb.position.set(-0.50, 0.075, -0.375);
    }

    // 2) Perbesar permukaan paving peron (platformTop)
    const pt = findAll(shelterGroup, m => isBox(m, 7.56, 0.03, 3.36))[0];
    if (pt) {
      pt.geometry.dispose();
      pt.geometry = new THREE.BoxGeometry(8.16, 0.03, 4.11);
      pt.position.set(-0.50, 0.165, -0.375);
      if (pt.material && pt.material.map) {
        pt.material.map.repeat.set(5.2, 2.7);
        pt.material.map.needsUpdate = true;
      }
    }

    // 3) Kerb pembatas belakang (backEdging) & samping kiri (leftEdging)
    const be = findAll(shelterGroup, m => isBox(m, 7.62, 0.19, 0.10))[0];
    if (be) {
      be.geometry.dispose();
      be.geometry = new THREE.BoxGeometry(8.22, 0.19, 0.10);
      be.position.set(-0.50, 0.095, -2.47);
    }
    const le = findAll(shelterGroup, m => isBox(m, 0.10, 0.19, 3.44))[0];
    if (le) {
      le.geometry.dispose();
      le.geometry = new THREE.BoxGeometry(0.10, 0.19, 4.19);
      le.position.set(-4.62, 0.095, -0.375);
    }

    // 4) Tali air dilatasi lantai (expansion seams)
    findAll(shelterGroup, m => isBox(m, 0.014, 0.004, 3.34)).forEach(m => {
      m.geometry.dispose();
      m.geometry = new THREE.BoxGeometry(0.014, 0.004, 4.11);
      m.position.z = -0.375;
    });

    // 5) Mundurkan struktur kanopi, atap, tiang, kaca, furnitur & komponen sebesar DZ (-0.45 m)
    const groupsToMove = [
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 5.76, 0.16, 0.16)))[0], // frameGroup
      findAll(shelterGroup, o => o.isGroup && Math.abs(o.rotation.x - (-THREE.MathUtils.degToRad(8.5))) < 1e-3)[0], // roofGroup
      findAll(shelterGroup, o => o.isMesh && isBox(o, 0.26, 0.012, 0.26))[0], // roofDrainGrate
      null, // signGroup (papan nama fasad atap) diposisikan presisi secara manual di bawah agar duduk gagah di atas fascia
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 1.04, 1.30, 0.065)))[0], // routeGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.58, 0.88, 0.28)))[0], // cabinetGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 1.16, 0.68, 0.12)))[0], // pidsGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.38, 0.44, 0.13)))[0], // socketGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.095, 0.042, 2.10)))[0], // lightingGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 1.82, 0.14, 1.60)))[0], // entryRampGroup
      findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.065, 0.37, 0.34)))[0], // benchGroup (via legs)
      cctvBulletMesh,
      typeof wiringGroup !== 'undefined' ? wiringGroup : null,
      typeof energyParticlesGroup !== 'undefined' ? energyParticlesGroup : null,
      typeof circuitLabelsGroup !== 'undefined' ? circuitLabelsGroup : null,
      typeof dimensionsGroup !== 'undefined' ? dimensionsGroup : null,
    ];
    groupsToMove.forEach(g => { if (g) g.position.z += DZ; });

    // Kaca belakang, lis stiker kaca, kaca samping kiri, dan klem kaca:
    findAll(shelterGroup, m => isBox(m, 2.52, 2.12, 0.024) || isBox(m, 0.024, 2.12, 1.92)).forEach(m => { m.position.z += DZ; });
    findAll(shelterGroup, m => m.isMesh && m.geometry && m.geometry.type === 'PlaneGeometry' && near(m.geometry.parameters.width, 2.50) && near(m.geometry.parameters.height, 0.055)).forEach(m => { m.position.z += DZ; });
    findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.068, 0.068, 0.042))).forEach(g => { g.position.z += DZ; });

    // Zona disabilitas di dalam halte (sandaran kursi roda, pelat lantai, border):
    findAll(shelterGroup, m => isBox(m, 1.16, 0.008, 1.18) || isBox(m, 1.08, 0.010, 1.10)).forEach(m => { m.position.z += DZ; });
    const wcDock = findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 0.74, 0.42, 0.025)))[0];
    if (wcDock) wcDock.position.z += DZ;

    // Aksesoris kamera bullet (junction box & lengan penyangga):
    findAll(shelterGroup, m => isBox(m, 0.09, 0.11, 0.06) || isCyl(m, 0.016, 0.12)).forEach(m => { m.position.z += DZ; });

    // Lampu plafon linier:
    if (typeof shelterCeilingLight !== 'undefined' && shelterCeilingLight) shelterCeilingLight.position.z += DZ;

    // Papan nama fasad atap "HALTE Alun-Alun Bandung" (signGroup) diposisikan secara manual agar duduk gagah di atas fascia depan:
    // Jika berada di dalam roofGroup (oleh refine.js), posisikan secara lokal di muka fascia depan (z = 1.425, y = 0.16);
    // jika berada langsung di shelterGroup, posisikan di koordinat dunia (0, 3.36, 0.82) agar tidak tenggelam!
    const roofGroupObj = findAll(shelterGroup, o => o.isGroup && Math.abs(o.rotation.x - (-THREE.MathUtils.degToRad(8.5))) < 1e-3)[0];
    const signGroupObj = findAll(shelterGroup, o => o.isGroup && o.children.some(c => isBox(c, 4.68, 0.46, 0.14)))[0];
    if (signGroupObj) {
      if (roofGroupObj && signGroupObj.parent === roofGroupObj) {
        signGroupObj.position.set(0, 0.16, 1.425);
      } else {
        signGroupObj.position.set(0, 3.36, 0.82);
      }
    }
    if (typeof signPointLight !== 'undefined' && signPointLight) {
      signPointLight.position.set(0, 3.42, 1.05);
    }

    // 5b) Penyesuaian stiker-stiker informasi, regulasi & aksesibilitas (detailsGroup stickers):
    //     Stiker-stiker ini dibuat di model.js pada detailsGroup dengan koordinat absolut Z lama.
    //     Setelah halte dimundurkan (DZ = -0.45 m), seluruh stiker disesuaikan agar menempel pas:
    //     - Stiker Kursi Prioritas & Disabilitas pada kaca belakang -> Z = -1.554 m (-1.104 + DZ)
    //     - Stiker QR Barcode pada kolom depan-kiri -> Z = 0.53 m (0.98 + DZ)
    //     - Stiker Arah Boarding pada kolom depan-kanan -> Z = 0.53 m (0.98 + DZ)
    //     - Stiker KTR (Dilarang Merokok) -> Z = -1.554 m di kaca kiri tiang tengah
    shelterGroup.traverse(m => {
      if (!m.isMesh || !m.geometry || m.geometry.type !== 'PlaneGeometry') return;
      const p = m.geometry.parameters;
      if (!p || !p.width || !p.height) return;
      const w = p.width, h = p.height;

      // 1) Stiker Kursi Prioritas (0.15 x 0.15 m) di kaca belakang atas bangku (x = 0.93)
      if (near(w, 0.15) && near(h, 0.15) && Math.abs(m.position.x - 0.93) < 0.15) {
        m.position.set(0.93, 1.40, -1.104 + DZ);
      }
      // 2) Stiker Ruang Disabilitas (0.22 x 0.22 m) di kaca belakang atas zona kursi roda (x = 1.96)
      else if (near(w, 0.22) && near(h, 0.22) && Math.abs(m.position.x - 1.96) < 0.15) {
        m.position.set(1.96, 1.52, -1.104 + DZ);
      }
      // 3) Stiker Barcode QR Code (0.13 x 0.13 m) di kolom depan-kiri (x = -2.67)
      else if (near(w, 0.13) && near(h, 0.13) && Math.abs(m.position.x - (-2.67)) < 0.15) {
        m.position.set(-2.67, 1.18, 0.98 + DZ);
      }
      // 4) Stiker Papan Arah Boarding (0.18 x 0.18 m) di kolom depan-kanan (x = 2.67)
      else if (near(w, 0.18) && near(h, 0.18) && Math.abs(m.position.x - 2.67) < 0.15) {
        m.position.set(2.67, 1.68, 0.98 + DZ);
      }
      // 5) Stiker Kawasan Tanpa Rokok (0.14 x 0.14 m) di kaca samping tiang tengah
      else if (near(w, 0.14) && near(h, 0.14) && (Math.abs(m.position.x - (-0.31)) < 0.2 || Math.abs(m.position.x - (-0.38)) < 0.2)) {
        m.position.set(-0.38, 1.35, -1.104 + DZ);
        m.scale.set(1.25, 1.25, 1);
      }
    });

    // Noda pemakaian/air di lantai: sesuaikan yang berada di area halte
    findAll(shelterGroup, m => m.isMesh && m.geometry && m.geometry.type === 'PlaneGeometry' &&
      m.material && m.material.transparent && m.rotation.x < -1.5).forEach(stain => {
      if (stain.position.z < 0.0) {
        stain.position.z += DZ;
      }
    });

    // 6) Ubin taktil pemandu interior: mundurkan instans dengan Z < 1.15
    const tactile = findAll(shelterGroup, o => o.isGroup && o.children.some(c => c.isInstancedMesh))[0];
    if (tactile) {
      const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      tactile.children.forEach(im => {
        if (!im.isInstancedMesh) return;
        for (let i = 0; i < im.count; i++) {
          im.getMatrixAt(i, m4);
          m4.decompose(p, q, s);
          if (p.z < 1.15) {
            p.z += DZ;
            m4.compose(p, q, s);
            im.setMatrixAt(i, m4);
          }
        }
        im.instanceMatrix.needsUpdate = true;
      });

      // Tambahkan segmen ubin pemandu penghubung dari koridor baru ke tanjakan boarding
      const linkG = new THREE.Group();
      const groutMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });
      const guideMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
      for (let lz = 0.45; lz <= 0.75; lz += 0.30) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.302, 0.006, 0.302), groutMat);
        bed.position.set(1.80, Y_PLAT + 0.003, lz);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.288, 0.014, 0.288), guideMat);
        base.position.set(1.80, Y_PLAT + 0.009, lz);
        linkG.add(bed, base);
        [-0.096, -0.032, 0.032, 0.096].forEach(off => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.006, 0.246), guideMat);
          bar.position.set(1.80 + off, Y_PLAT + 0.018, lz);
          linkG.add(bar);
        });
      }
      tactile.add(linkG);
    }

    // 7) Perbarui target kamera & titik komponen
    if (typeof CAMERA_PRESETS !== 'undefined') {
      ['pids', 'socket', 'cctv', 'solar', 'iot'].forEach(k => {
        if (CAMERA_PRESETS[k]) {
          CAMERA_PRESETS[k].pos.z += DZ;
          CAMERA_PRESETS[k].target.z += DZ;
        }
      });
      if (CAMERA_PRESETS.perspective) {
        CAMERA_PRESETS.perspective.pos.z += DZ * 0.5;
        CAMERA_PRESETS.perspective.target.z += DZ * 0.5;
      }
      if (CAMERA_PRESETS.front) {
        CAMERA_PRESETS.front.target.z += DZ * 0.5;
      }
    }
    if (typeof COMPONENTS_DATA !== 'undefined') {
      COMPONENTS_DATA.forEach(c => {
        if (c.id !== 'accessibility' && c.id !== 'edge') {
          if (c.anchor) c.anchor.z += DZ;
          if (c.camPos) c.camPos.z += DZ;
          if (c.camTarget) c.camTarget.z += DZ;
        }
      });
    }
  }

  // ---------- 1. Rangka ----------
  function fixFrame() {
    // Braket arah Z lama: ujung bawahnya melayang & tidak menyentuh balok apa pun
    findAll(shelterGroup, m => isBox(m, 0.065, 0.065, 0.46) || isBox(m, 0.065, 0.065, 0.44)).forEach(removeMesh);

    const mat = steelMat(), g = new THREE.Group();
    // [x kolom, z kolom, arah ke dalam (+1/-1), tinggi atas kolom]
    [[-2.75, 0.98 + DZ_SHELTER, -1], [2.75, 0.98 + DZ_SHELTER, -1], [-2.75, -1.12 + DZ_SHELTER, 1], [2.75, -1.12 + DZ_SHELTER, 1]].forEach(([cx, cz, s]) => {
      const yTop = roofC(cz) - 0.06;
      const zEnd = cz + s * 0.42;
      const p1 = new THREE.Vector3(cx, yTop - 0.42, cz + s * 0.074);          // menempel di muka kolom
      const p2 = new THREE.Vector3(cx, roofC(zEnd) - 0.125, zEnd);              // menempel di bawah rafter
      const b = strut(p1, p2, 0.05, mat);
      registerSwappableMaterial(b, mat, mat, 0.8);
      g.add(b);
      // pelat sambung di kedua ujung (gusset)
      [p1, p2].forEach(p => {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.012), mat);
        plate.position.copy(p); plate.rotation.y = Math.PI / 2; g.add(plate);
      });
    });
    shelterGroup.add(g);
  }

  // ---------- 2. CCTV dome 360° ----------
  function fixDome() {
    if (!cctvDomeMesh) return;
    const mat = steelMat();
    cctvDomeMesh.position.set(0.70, 2.574, -0.575 + DZ_SHELTER);       // di bawah purlin, tepat di atas bangku
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.134, 12), mat);
    pipe.position.y = 0.086;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.12), mat);
    plate.position.y = 0.159; plate.rotation.x = -THREE.MathUtils.degToRad(8.5);   // sejajar plafon miring
    cctvDomeMesh.add(pipe, plate);
    const lens = cctvDomeMesh.children.find(c => isCyl(c, 0.022, 0.035));
    if (lens) {
      domePan = new THREE.Group();
      cctvDomeMesh.add(domePan); domePan.add(lens);
      lens.position.set(0, -0.034, 0.03);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    led.position.set(0.09, 0.0, 0); cctvDomeMesh.add(led);
  }

  // ---------- 3. Bangku ----------
  function fixBench() {
    const legs = findAll(shelterGroup, m => isBox(m, 0.065, 0.37, 0.34));
    if (!legs.length) return;
    const bench = legs[0].parent, benchZ = -0.56;
    legs.forEach(removeMesh);
    findAll(shelterGroup, m => isBox(m, 0.15, 0.014, 0.42) || isCyl(m, 0.008, 0.018)).forEach(removeMesh);
    findAll(bench, m => isBox(m, 2.44, 0.05, 0.05)).forEach(m => { m.scale.x = 2.58 / 2.44; });

    const mat = steelMat(), inox = inoxMat();
    // Portal-H di bawah tiap sekat armrest (x = -1,23 / 0 / +1,23): jarak sama, bentuk sama
    [-1.23, 0, 1.23].forEach(x => {
      [-0.12, 0.12].forEach(dz => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.37, 0.05), mat);
        post.position.set(x, Y_PLAT + 0.185, benchZ + dz); post.castShadow = true; bench.add(post);
      });
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.24), mat);
      tie.position.set(x, Y_PLAT + 0.20, benchZ); bench.add(tie);
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.40), mat);
      skid.position.set(x, Y_PLAT + 0.015, benchZ); bench.add(skid);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.46), mat);
      base.position.set(x, Y_PLAT + 0.006, benchZ); bench.add(base);
      [-0.04, 0.04].forEach(bx => [-0.19, 0.19].forEach(bz => {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 6), inox);
        bolt.position.set(x + bx, Y_PLAT + 0.021, benchZ + bz); bench.add(bolt);
      }));
    });
  }

  // ---------- 4. Tempat sampah ----------
  function moveBin() {
    const bin = findAll(shelterGroup, o => o.isGroup && near(Math.round(o.position.x * 100) / 100, -3.38) &&
      near(Math.round(o.position.z * 100) / 100, -0.68))[0];
    if (bin) bin.position.set(BIN_POS.x, bin.position.y, BIN_POS.z);
    const sign = findAll(shelterGroup, o => o.isGroup && near(Math.round(o.position.x * 100) / 100, -3.45) &&
      near(Math.round(o.position.z * 100) / 100, 1.16))[0];
    if (sign) sign.position.set(SIGN_X, Y_PLAT + 0.005, SIGN_Z);
  }

  // ---------- Helper Tekstur Box Darurat & Peringatan SOS ----------
  function sosCautionBoardTexture() {
    const [cv, c] = newCanvas(512, 1024);
    c.fillStyle = '#f8fafc'; c.fillRect(0, 0, 512, 1024);
    c.strokeStyle = '#94a3b8'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 1018);

    // 1) Pita hazard chevron kuning-hitam di ATAS
    c.fillStyle = '#facc15'; c.fillRect(0, 0, 512, 60);
    c.fillStyle = '#111827';
    for (let x = -60; x < 580; x += 40) {
      c.beginPath();
      c.moveTo(x, 0); c.lineTo(x + 20, 0); c.lineTo(x + 2, 60); c.lineTo(x - 18, 60);
      c.closePath(); c.fill();
    }

    // 2) Header PERINGATAN / CAUTION (menggunakan vektor drawWarningTriangle dari textures.js)
    c.fillStyle = '#0f172a'; c.fillRect(0, 60, 512, 54);
    drawWarningTriangle(c, 68, 86, 30, '#facc15', '#111827', '!');
    drawWarningTriangle(c, 444, 86, 30, '#facc15', '#111827', '!');
    c.fillStyle = '#facc15'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 25px "Space Grotesk", sans-serif';
    c.fillText('PERINGATAN / CAUTION', 256, 87);

    // 3) Badge Judul "TOMBOL DARURAT"
    c.fillStyle = '#dc2626';
    c.beginPath(); c.roundRect(24, 130, 464, 95, 14); c.fill();
    c.fillStyle = '#ffffff'; c.font = '800 40px "Space Grotesk", sans-serif';
    c.fillText('TOMBOL DARURAT', 256, 168);
    c.font = '700 21px "Space Grotesk", sans-serif';
    c.fillText('EMERGENCY CALL 112 · INTERKOM DISHUB', 256, 204);

    // 4) KOTAK PERINGATAN TEGAS "JANGAN PENCET SEMBARANGAN"
    c.fillStyle = '#fef08a';
    c.strokeStyle = '#b91c1c'; c.lineWidth = 4;
    c.beginPath(); c.roundRect(24, 245, 464, 135, 12); c.fill(); c.stroke();

    c.fillStyle = '#991b1b'; c.font = '800 32px "Space Grotesk", sans-serif';
    c.fillText('HATI-HATI!', 256, 282);
    c.font = '800 25px "Space Grotesk", sans-serif';
    c.fillText('JANGAN PENCET SEMBARANGAN', 256, 318);
    c.fillStyle = '#b45309'; c.font = '700 19px "Space Grotesk", sans-serif';
    c.fillText('HANYA UNTUK KONDISI DARURAT', 256, 354);

    // 5) Panduan visual langkah penggunaan (3 kartu langkah)
    const steps = [
      { num: '1', title: 'ANGKAT PENUTUP MIKA', sub: 'Buka pelindung mika transparan di tombol' },
      { num: '2', title: 'TEKAN TOMBOL MERAH', sub: 'Sirene atap 95 dB otomatis meraung aktif' },
      { num: '3', title: 'BICARA KE INTERKOM', sub: 'Operator Dishub / 112 merespons via speaker' }
    ];
    steps.forEach((st, idx) => {
      const sy = 405 + idx * 110;
      c.fillStyle = '#f1f5f9'; c.strokeStyle = '#cbd5e1'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(24, sy, 464, 95, 10); c.fill(); c.stroke();

      // Lingkaran nomor langkah
      c.fillStyle = '#dc2626';
      c.beginPath(); c.arc(70, sy + 47, 28, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.font = '700 28px "JetBrains Mono", monospace';
      c.textAlign = 'center';
      c.fillText(st.num, 70, sy + 47);

      c.fillStyle = '#0f172a'; c.font = '700 21px "Space Grotesk", sans-serif'; c.textAlign = 'left';
      c.fillText(st.title, 115, sy + 38);
      c.fillStyle = '#64748b'; c.font = '500 17px "Space Grotesk", sans-serif';
      c.fillText(st.sub, 115, sy + 68);
    });

    // 6) Peringatan Hukum / Sanksi di bawah (menggunakan vektor drawWarningTriangle)
    c.fillStyle = '#fee2e2'; c.strokeStyle = '#ef4444'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(24, 755, 464, 180, 10); c.fill(); c.stroke();

    drawWarningTriangle(c, 92, 790, 28, '#facc15', '#991b1b', '!');
    c.textAlign = 'center';
    c.fillStyle = '#991b1b'; c.font = '800 25px "Space Grotesk", sans-serif';
    c.fillText('DILARANG DIMAINKAN!', 272, 792);
    c.font = '600 18px "Space Grotesk", sans-serif';
    c.fillStyle = '#1f2937';
    c.fillText('Sirene atap akan berbunyi keras dan kamera', 256, 830);
    c.fillText('CCTV langsung merekam wajah penekan tombol.', 256, 858);
    c.fillStyle = '#dc2626'; c.font = '700 17px "Space Grotesk", sans-serif';
    c.fillText('Penyalahgunaan dikenakan sanksi pidana & denda Dishub.', 256, 900);

    // 7) Pita hazard chevron kuning-hitam di BAWAH
    c.fillStyle = '#facc15'; c.fillRect(0, 964, 512, 60);
    c.fillStyle = '#111827';
    for (let x = -60; x < 580; x += 40) {
      c.beginPath();
      c.moveTo(x, 964); c.lineTo(x + 20, 964); c.lineTo(x + 2, 1024); c.lineTo(x - 18, 1024);
      c.closePath(); c.fill();
    }
    return toTexture(cv);
  }

  function sosFrontLabelTexture() {
    const [cv, c] = newCanvas(256, 96);
    c.fillStyle = '#0f172a'; c.fillRect(0, 0, 256, 96);
    c.strokeStyle = '#facc15'; c.lineWidth = 3; c.strokeRect(3, 3, 250, 90);
    c.fillStyle = '#ef4444'; c.beginPath(); c.roundRect(8, 8, 80, 36, 6); c.fill();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 24px "Space Grotesk", sans-serif'; c.fillText('SOS', 48, 26);
    c.fillStyle = '#facc15'; c.font = '700 20px "JetBrains Mono", monospace'; c.fillText('CALL 112', 170, 26);
    c.fillStyle = '#94a3b8'; c.font = '700 15px "Space Grotesk", sans-serif'; c.fillText('INTERKOM DUA ARAH', 128, 68);
    return toTexture(cv);
  }

  function sosFlapTexture() {
    const [cv, c] = newCanvas(256, 256);
    c.clearRect(0, 0, 256, 256);
    // Lis hazard atas & bawah
    c.fillStyle = '#facc15'; c.fillRect(0, 0, 256, 32); c.fillRect(0, 224, 256, 32);
    c.fillStyle = '#111827';
    for (let x = -30; x < 280; x += 28) {
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 14, 0); c.lineTo(x + 2, 32); c.lineTo(x - 12, 32); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x, 224); c.lineTo(x + 14, 224); c.lineTo(x + 2, 256); c.lineTo(x - 12, 256); c.closePath(); c.fill();
    }
    // Kotak tengah transparan bertepi merah
    c.strokeStyle = 'rgba(239,68,68,0.85)'; c.lineWidth = 4;
    c.strokeRect(10, 42, 236, 172);
    c.fillStyle = 'rgba(15,23,42,0.45)'; c.fillRect(12, 44, 232, 168);

    drawWarningTriangle(c, 42, 79, 24, '#facc15', '#111827', '!');
    c.fillStyle = '#facc15'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 20px "Space Grotesk", sans-serif'; c.fillText('BUKA PENUTUP', 142, 80);
    c.fillStyle = '#ffffff'; c.font = '700 17px "Space Grotesk", sans-serif'; c.fillText('UNTUK MENEKAN', 128, 115);
    c.font = '700 16px "JetBrains Mono", monospace'; c.fillStyle = '#fca5a5'; c.fillText('LIFT COVER · 112', 128, 148);
    c.fillStyle = '#cbd5e1'; c.font = '600 13px "Space Grotesk", sans-serif'; c.fillText('HANYA KEADAAN DARURAT', 128, 180);
    return toTexture(cv);
  }

  // ---------- 4b. Tombol SOS dipindah ke tiang tengah & Box Darurat ----------
  function moveSos() {
    if (!panicButtonMesh) return;
    const pg = panicButtonMesh.parent;
    pg.position.set(0, 1.22, -1.09 + DZ_SHELTER);              // Muka tiang tengah (x = 0, z = -1,12 + DZ)
    if (typeof panicPointLight !== 'undefined' && panicPointLight) panicPointLight.position.set(0, 1.5, -0.95 + DZ_SHELTER);

    // Pindahkan poster dilarang merokok (PlaneGeometry 0.14 x 0.14) ke kaca sebelah kiri tiang tengah (x = -0.38, y = 1.35)
    // agar bersih dan tidak tertutup oleh tombol UI Panel Teknis di kiri atas.
    // Wajib cek PlaneGeometry ukuran 0.14 x 0.14 agar tidak ikut menggeser panel kaca belakang (backGlass) atau pita titik kaca (band)!
    shelterGroup.traverse(o => {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
      const p = o.geometry.parameters;
      if (!p || !near(p.width, 0.14) || !near(p.height, 0.14)) return;
      o.position.set(-0.38, 1.35, -1.100 + DZ_SHELTER);
      o.scale.set(1.3, 1.3, 1);
    });

    // ubin peringatan cabang ke SOS lama (x = 2,70, z = 0,60) tidak dipakai lagi: sembunyikan
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    shelterGroup.traverse(o => {
      if (!o.isInstancedMesh) return;
      let changed = false;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4);
        if (Math.abs(p.x - 2.70) < 0.145 && Math.abs(p.z - 0.60) < 0.145 && p.y < 0.3) { o.setMatrixAt(i, zero); changed = true; }
      }
      if (changed) o.instanceMatrix.needsUpdate = true;
    });

    // Papan plakat peringatan (Caution Signboard) diletakkan DI SAMPING KANAN KOTAK SOS (x = +0.26),
    // menempel di kaca agar TIDAK KETIBAN oleh kotak merah tombol darurat.
    // Menggunakan array material agar sisi belakang berupa pelat aluminium polos (bukan gambar peringatan yang bocor ke belakang)
    const signMatFront = new THREE.MeshStandardMaterial({
      map: sosCautionBoardTexture(), roughness: 0.35, metalness: 0.15
    });
    const signMatBack = new THREE.MeshStandardMaterial({
      color: 0x334155, roughness: 0.45, metalness: 0.75
    });
    const cautionMaterials = [
      signMatBack,  // +X (kanan)
      signMatBack,  // -X (kiri)
      signMatBack,  // +Y (atas)
      signMatBack,  // -Y (bawah)
      signMatFront, // +Z (muka depan: teks peringatan untuk penumpang di dalam halte)
      signMatBack   // -Z (muka belakang: pelat punggung baja/aluminium saat dilihat dari belakang halte)
    ];
    const cautionBoard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.008), cautionMaterials);
    cautionBoard.position.set(0.26, 1.25, -1.098 + DZ_SHELTER);
    cautionBoard.castShadow = true;
    shelterGroup.add(cautionBoard);

    // 4 Baut penambat stainless (signage standoff caps) di 4 sudut plakat menempel ke kaca
    const standoffMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9, roughness: 0.2 });
    [-0.10, 0.10].forEach(dx => {
      [-0.23, 0.23].forEach(dy => {
        const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.010, 16), standoffMat);
        standoff.rotation.x = Math.PI / 2;
        standoff.position.set(0.26 + dx, 1.25 + dy, -1.093 + DZ_SHELTER);
        shelterGroup.add(standoff);
      });
    });

    // Enklosur Box Darurat: lis pelindung kuning atas & bawah pada kotak merah
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(0.188, 0.012, 0.126), borderMat);
    topLip.position.set(0, 0.194, 0.002);
    const botLip = new THREE.Mesh(new THREE.BoxGeometry(0.188, 0.012, 0.126), borderMat);
    botLip.position.set(0, -0.194, 0.002);
    pg.add(topLip, botLip);

    // Label pelat depan "SOS · BANTUAN DARURAT 112"
    const labelTex = sosFrontLabelTexture();
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.3 });
    const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.045), labelMat);
    frontLabel.position.set(0, 0.155, 0.063);
    pg.add(frontLabel);

    // Indikator LED Ganda: Hijau (Standby) & Merah (Darurat)
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0.85, roughness: 0.2
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.0, roughness: 0.2
    });
    const ledG = new THREE.Mesh(new THREE.SphereGeometry(0.007, 14, 10), greenMat);
    ledG.position.set(-0.045, 0.025, 0.065);
    const ledR = new THREE.Mesh(new THREE.SphereGeometry(0.007, 14, 10), redMat);
    ledR.position.set(0.045, 0.025, 0.065);
    pg.add(ledG, ledR);
    sos.greenLed = ledG;
    sos.redLed = ledR;

    // Penutup Pelindung Akrilik Transparan (Protective Safety Flap / Lift Cover)
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, 0.018, 0.084);

    const flapTex = sosFlapTexture();
    const flapMat = new THREE.MeshPhysicalMaterial({
      map: flapTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      roughness: 0.08,
      transmission: 0.75,
      ior: 1.48,
      side: THREE.DoubleSide
    });
    const flapGeo = new THREE.BoxGeometry(0.12, 0.115, 0.006);
    flapGeo.translate(0, -0.0575, 0.003);
    const flapMesh = new THREE.Mesh(flapGeo, flapMat);
    flapPivot.add(flapMesh);

    // Handle kuning di tepi bawah penutup untuk mengangkat
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const flapHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.016), handleMat);
    flapHandle.position.set(0, -0.115, 0.008);
    flapPivot.add(flapHandle);

    pg.add(flapPivot);
    sos.flap = flapPivot;
  }



  // ---------- 4c. Kabel dirapikan ----------
  function rebuildWiring() {
    if (typeof wiringGroup === 'undefined' || !wiringGroup) return;
    wiringGroup.children.slice().forEach(ch => {
      const keep = ch.isMesh && (isBox(ch, 0.46, 0.10, 0.11) || isBox(ch, 0.50, 0.032, 0.028));   // kotak header & unistrut tetap
      if (!keep) { wiringGroup.remove(ch); if (ch.geometry) ch.geometry.dispose(); }
    });
    const galv = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.5, metalness: 0.7 });
    const conduitMat = new THREE.MeshStandardMaterial({ color: 0x8f98a3, roughness: 0.45, metalness: 0.85 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); wiringGroup.add(m); return m; };

    // talang ladder (dua rel + anak tangga), semua konduit berbaris rapi di dalamnya
    const YT = 2.578, LZ = [-1.060, -1.038, -1.016, -0.994, -0.972];
    [-1.115, -0.955].forEach(z => add(new THREE.BoxGeometry(5.38, 0.045, 0.012), galv, 0, YT, z));
    const rungGeo = new THREE.BoxGeometry(0.012, 0.012, 0.16);
    for (let x = -2.62; x <= 2.63; x += 0.18) add(rungGeo, galv, x, 2.560, -1.035);
    add(new THREE.BoxGeometry(0.22, 0.12, 0.16), galv, 2.30, 2.585, -1.035);                // kotak kombiner PV

    function ortho(pts, radius) {
      const cp = new THREE.CurvePath();
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dir = b.clone().sub(a), len = dir.length();
        if (len < 0.001) continue; dir.normalize();
        const st = i === 0 ? 0 : Math.min(radius, len * 0.4), en = i === pts.length - 2 ? 0 : Math.min(radius, len * 0.4);
        const segEnd = b.clone().addScaledVector(dir, -en);
        cp.add(new THREE.LineCurve3(a.clone().addScaledVector(dir, st), segEnd));
        if (i < pts.length - 2) {
          const c2 = pts[i + 2], nl = c2.distanceTo(b);
          if (nl >= 0.001) {
            const dn = c2.clone().sub(b).normalize();
            cp.add(new THREE.QuadraticBezierCurve3(segEnd, b.clone(), b.clone().addScaledVector(dn, Math.min(radius, nl * 0.4))));
          }
        }
      }
      return cp;
    }

    const up = new THREE.Vector3(0, 1, 0);
    const clampGeo = new THREE.CylinderGeometry(0.0138, 0.0138, 0.014, 12), bandGeo = new THREE.CylinderGeometry(0.0128, 0.0128, 0.04, 12);
    const boxGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    function run(pts, color, opt) {
      opt = opt || {};
      const V = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const path = ortho(V, 0.04), L = path.getLength();
      wiringGroup.add(new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(32, Math.round(L * 40)), 0.0115, 10, false), conduitMat));
      const bandMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.5 });
      const place = (d, geo, mat) => {
        const t = Math.min(0.999, Math.max(0.001, d / L)), m = new THREE.Mesh(geo, mat);
        m.position.copy(path.getPointAt(t)); m.quaternion.setFromUnitVectors(up, path.getTangentAt(t).normalize()); wiringGroup.add(m);
      };
      for (let d = 0.3; d < L - 0.15; d += 0.55) place(d, clampGeo, dark);          // klem rapi tiap 55 cm
      [0.14, L - 0.14].forEach(d => place(d, bandGeo, bandMat));                       // pita warna di kedua ujung
      for (let d = 1.0; d < L - 0.4; d += 1.1) place(d, bandGeo, bandMat);             // dan tiap ±1 m
      if (!opt.noStart) add(boxGeo, galv, V[0].x, V[0].y, V[0].z);
      if (!opt.noEnd) add(boxGeo, galv, V[V.length - 1].x, V[V.length - 1].y, V[V.length - 1].z);
      return path;
    }

    const r1 = run([[2.30, YT, LZ[0]], [-2.47, YT, LZ[0]], [-2.47, YT, -0.985], [-2.47, 2.02, -0.985]], 0x06b6d4, { noStart: true });
    const r2 = run([[-2.12, 1.12, -0.98], [-2.12, 0.56, -0.98], [-1.58, 0.56, -0.98], [-1.58, 0.56, -0.89], [-1.58, 0.76, -0.89]], 0x0ea5e9);
    const yP = roofC(0.18) - 0.1355;
    const r3 = run([[-2.39, 2.02, -0.985], [-2.39, YT, -0.985], [-2.39, YT, LZ[1]], [0, YT, LZ[1]], [0, 2.608, LZ[1]],
      [0, yP, 0.18], [0, yP, 0.215], [0, 2.58, 0.215]], 0x6366f1);
    const yL = roofC(-0.07) - 0.1655;
    const r4 = run([[-2.31, 2.02, -0.985], [-2.31, YT, -0.985], [-2.31, YT, LZ[2]], [-1.375, YT, LZ[2]], [-1.375, 2.608, LZ[2]],
      [-1.375, yL, -0.07], [1.375, yL, -0.07]], 0xf59e0b);
    const r5 = run([[-2.23, 2.02, -0.985], [-2.23, YT, -0.985], [-2.23, YT, LZ[3]], [-2.68, YT, LZ[3]], [-2.68, 2.608, LZ[3]],
      [-2.68, 2.925, 0.92], [2.68, 2.925, 0.92], [2.68, 2.10, 0.94]], 0xf43f5e);
    run([[-2.68, 2.925, 0.92], [-2.68, 2.10, 0.94]], 0xf43f5e, { noStart: true });                // cabang ke CCTV bullet & unit kiri
    const rs = run([[-2.15, 2.02, -0.985], [-2.15, YT, -0.985], [-2.15, YT, LZ[4]], [1.6, YT, LZ[4]], [1.6, 2.612, LZ[4]]], 0xfb7185);   // SOS: ke sirene atap
    const rb = run([[0.065, YT, LZ[4]], [0.065, YT, -1.036], [0.065, 1.425, -1.036]], 0xfb7185, { noStart: true });                   // SOS: turun ke tombol
    add(boxGeo, galv, 0.065, YT, LZ[4]);                                                          // sambungan T
    add(boxGeo, galv, -2.68, 2.925, 0.92);

    // partikel energi mengikuti jalur baru
    const byColor = { 0x06b6d4: r1, 0x0ea5e9: r2, 0x6366f1: r3, 0xf59e0b: r4, 0xf43f5e: r5 };
    energyParticles.forEach(p => {
      const c = byColor[p.mesh.material.color.getHex()];
      if (c) { p.curve = c; p.mesh.scale.setScalar(0.7); }
    });
    [rs, rb].forEach(curve => {
      for (let i = 0; i < 2; i++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
        energyParticlesGroup.add(mesh);
        energyParticles.push({ mesh, curve, type: 'load', offset: i / 2, speed: 0.25 });
      }
    });
  }

  // ---------- 4d. Tampilan awal bersih ----------
  const BTN_ON = 'rf-ctrl-btn rf-info flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold transition';
  const BTN_OFF = 'rf-ctrl-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium transition';
  function setInitialUi() {
    showHotspots = false; showDimensions = false;
    if (typeof dimensionsGroup !== 'undefined' && dimensionsGroup) dimensionsGroup.visible = false;
    const pins = document.getElementById('btn-pins-mode'), dim = document.getElementById('btn-dim-mode');
    if (pins) { pins.className = BTN_OFF; pins.style.opacity = ''; }
    if (dim) dim.className = BTN_OFF;
    document.querySelectorAll('header > div:last-child button').forEach(b => {
      if (/triggerCctvDemo|triggerChargingDemo/.test(b.getAttribute('onclick') || '')) b.className = BTN_OFF;
    });
    toggleHotspots = function () {                                    // tombol Pin 3D ikut berubah tampilan saat dinyalakan
      showHotspots = !showHotspots;
      const b = document.getElementById('btn-pins-mode');
      if (b) { b.className = showHotspots ? BTN_ON : BTN_OFF; b.style.opacity = ''; }
    };
    if (sidebarOpen) toggleSidebar(false);                            // panel teknis tertutup saat dibuka
    if (typeof controls !== 'undefined' && controls) {
      controls.target.z += DZ_SHELTER * 0.5;
      camera.position.z += DZ_SHELTER * 0.5;
      controls.maxDistance = 42;
      controls.update();
    }
  }

  // ---------- 5. Jalan Raya Multi-Lajur Skala Besar (116 m), Jalur Khusus Sepeda, 4 Simpang Belokan, PJU & Lingkungan Kota ----------
  const trafficCars = [];
  const trafficMotos = [];
  const trafficBikes = [];
  const turningVehicles = [];
  const streetLightUnits = [];
  const urbanNightBulbs = [];
  let pjuPoolMat = null;
  let mainRoadMeshRef = null;
  const heroSurfaceRefs = {
    asphaltMats: [],
    sidewalkMeshes: [],
    compoundMeshes: [],
    kerbMeshes: [],
  };
  const trafficLightUnits = [];
  const charActors = [];
  const haltePassengers = [];
  const alightingPassengers = []; // penumpang yang turun dari bus (diisi di buildUrbanEnvironment)
  let wcUserRef = null;
  const townAnimatedProps = {
    fountainJets: [],
    fountainRings: [],
    swingPivots: [],
    seesawBeams: [],
  };
  const brtBus = {
    active: false, // Default MATI: bus hanya muncul & berjalan ketika tombol Start Simulasi Bus diaktifkan
    btn: null,
    group: null,
    chassis: null,
    doorL: null,
    doorR: null,
    frontDoorL: null,
    frontDoorR: null,
    wheels: [],
    frontSteerPivots: [],
    steerAngle: 0,
    pitchAngle: 0,
    rollAngle: 0,
    headLights: [],
    headSpots: [],
    tailMats: [],
    turnMats: [],
    cabinLight: null,
    state: 'approaching', // 'approaching' | 'braking' | 'boarding' | 'closing' | 'departing' | 'cooldown'
    x: -54.0,
    z: 5.95,
    speed: 0,
    timer: 0,
    doorOpen: 0, // 0 = tertutup, 1 = terbuka penuh
  };

  function createBikeLaneSymbolTexture() {
    const [cv, c] = newCanvas(256, 512);
    c.clearRect(0, 0, 256, 512);
    c.strokeStyle = 'rgba(248, 250, 252, 0.92)';
    c.fillStyle = 'rgba(248, 250, 252, 0.92)';
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Panah arah di bagian atas
    c.beginPath();
    c.moveTo(128, 36);
    c.lineTo(78, 96);
    c.lineTo(110, 96);
    c.lineTo(110, 165);
    c.lineTo(146, 165);
    c.lineTo(146, 96);
    c.lineTo(178, 96);
    c.closePath();
    c.fill();

    // Roda sepeda belakang & depan (orientasi vertikal di tekstur, diputar di atas jalan)
    c.beginPath(); c.arc(74, 370, 42, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(182, 370, 42, 0, Math.PI * 2); c.stroke();
    // Rangka diamond sepeda
    c.beginPath();
    c.moveTo(74, 370);
    c.lineTo(116, 370);
    c.lineTo(154, 304);
    c.lineTo(98, 304);
    c.closePath();
    c.stroke();
    // Garpu depan & stang
    c.beginPath();
    c.moveTo(182, 370);
    c.lineTo(150, 280);
    c.lineTo(168, 274);
    c.stroke();
    // Tiang sadel
    c.beginPath();
    c.moveTo(116, 370);
    c.lineTo(92, 286);
    c.moveTo(78, 286);
    c.lineTo(108, 286);
    c.stroke();
    return toTexture(cv);
  }

  function makeMeadowGroundTexture() {
    const [cv, c] = newCanvas(256, 256);
    c.fillStyle = '#2d4e2e';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      const r = 4 + (i % 9);
      c.fillStyle = i % 3 === 0 ? 'rgba(62, 104, 58, 0.24)' : (i % 3 === 1 ? 'rgba(34, 62, 36, 0.24)' : 'rgba(78, 120, 66, 0.16)');
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    const tex = toTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(640, 640);
    return tex;
  }

  function widenRoad() {
    const ROAD_W = 116;
    // Perluas jangkauan kamera, bayangan matahari mengikuti fokus, & bidang tanah skala Open-World 2,4 km × 2,4 km
    if (typeof camera !== 'undefined' && camera) {
      camera.near = 0.25;
      camera.far = 2850;
      camera.updateProjectionMatrix();
    }
    if (typeof controls !== 'undefined' && controls) {
      controls.maxDistance = 480;
    }
    if (typeof sunLight !== 'undefined' && sunLight) {
      const maxMap = (typeof renderer !== 'undefined' && renderer && renderer.capabilities)
        ? Math.min(2048, renderer.capabilities.maxTextureSize || 2048) : 2048;
      sunLight.shadow.mapSize.set(maxMap, maxMap);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
      sunLight.shadow.camera.near = 2.0;
      sunLight.shadow.camera.far = 195.0;
      const sd = 48.0;
      sunLight.shadow.camera.left = -sd; sunLight.shadow.camera.right = sd;
      sunLight.shadow.camera.top = sd;  sunLight.shadow.camera.bottom = -sd;
      sunLight.shadow.bias = -0.0004;
      if ('normalBias' in sunLight.shadow) sunLight.shadow.normalBias = 0.025;
      sunLight.shadow.camera.updateProjectionMatrix();
      if (typeof scene !== 'undefined' && scene && sunLight.target && !sunLight.target.parent) {
        scene.add(sunLight.target);
      }
    }
    if (typeof scene !== 'undefined' && scene) {
      scene.children.filter(o => o.type === 'GridHelper' || o.isGridHelper).forEach(o => scene.remove(o));
      const meadowTex = makeMeadowGroundTexture();
      scene.children.forEach(o => {
        if (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry') {
          o.geometry.dispose();
          o.geometry = new THREE.CircleGeometry(2280, 72);
          o.material = new THREE.MeshStandardMaterial({
            map: meadowTex,
            color: 0xffffff,
            roughness: 0.94,
            metalness: 0.0,
          });
          o.receiveShadow = true;
        }
      });
    }

    const road = findAll(shelterGroup, m => isBox(m, 11.4, 0.06, 2.8))[0];
    mainRoadMeshRef = road || null;
    if (road) {
      if (road.geometry) road.geometry.dispose();
      // Jalan arteri diperlebar menjadi 11,35 m (Z: +1,70 s/d +13,05, pusat di Z = +7,375) dan panjang 116 m
      // Pembagian zona jalan raya:
      // - Z =  1,70 ..  4,45 : Teluk Henti Bus (Bus Lay-By & Boarding Zone) + Bahu Jalan Sisi Halte
      // - Z =  4,45 ..  7,65 : Lajur 1 Mobil & Motor (Kiri ke Kanan / -X -> +X, pusat Z = 6,05)
      // - Z =  7,65 ..  7,85 : Marka Pembatas Tengah Jalan 2 Arah (Double Yellow Center Line)
      // - Z =  7,85 .. 11,15 : Lajur 2 Mobil & Motor (Kanan ke Kiri / +X -> -X, pusat Z = 9,50)
      // - Z = 11,15 .. 13,05 : Jalur Khusus Sepeda 2 Arah (Protected Green Bike Lane, lebar 1,90 m, pusat Z = 12,10)
      road.geometry = new THREE.BoxGeometry(ROAD_W, 0.06, 12.55);
      road.position.set(0.0, 0.03, 7.975);
      if (road.material.map) road.material.map.repeat.set(58, 6.2);
    }
    // Saluran drainase beton tepi depan peron
    findAll(shelterGroup, m => isBox(m, 11.4, 0.045, 0.28)).forEach(m => { m.scale.x = ROAD_W / 11.4; m.position.x = 0; });
    // Sembunyikan garis putih lama di Z = 4,10 dari model.js agar tidak membelah lajur mobil secara keliru
    findAll(shelterGroup, m => isBox(m, 10.8, 0.008, 0.12)).forEach(m => { m.visible = false; });
    // Geser tulisan BUS STOP bawaan agar proporsional di dalam teluk bus
    findAll(shelterGroup, m => m.isMesh && m.geometry.type === 'PlaneGeometry' && near(m.geometry.parameters.width, 1.55))
      .forEach(m => { m.position.x -= 0.95; m.position.z = 2.75; });

    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.60 });
    const yellowMark = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const bikeGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
    const bikeGreenCrossMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.70 });
    const asphaltCrossMat = (road && road.material) ? road.material : new THREE.MeshStandardMaterial({ color: 0x262e3d, roughness: 0.85 });
    const asphaltCrossMatV = asphaltCrossMat.clone();
    heroSurfaceRefs.asphaltMats.push(asphaltCrossMat, asphaltCrossMatV);
    const sw = new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.86, metalness: 0.02 });
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xbac2cb, roughness: 0.78 });
    const yellowTactile = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.55 });
    const grassPlotMat = new THREE.MeshStandardMaterial({ color: 0x223824, roughness: 0.95 });
    const soilBorderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    const inoxBikeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });

    const add = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      if (mat === sw) heroSurfaceRefs.sidewalkMeshes.push({ mesh: m, w, h, d });
      else if (mat === kerbMat) heroSurfaceRefs.kerbMeshes.push({ mesh: m, w, h, d });
      g.add(m);
      return m;
    };

    // Posisi 2 Simpang Jalan / Belokan 4 Arah: Simpang Barat (X = -21,0 m) & Simpang Timur (X = +22,0 m), lebar aspal simpang 6,80 m
    const X_INT_W = -21.0;
    const X_INT_E =  22.0;
    const isNearIntersection = (x, margin) => (Math.abs(x - X_INT_W) < margin) || (Math.abs(x - X_INT_E) < margin);

    // 1) Marka Pembatas Tengah Jalan 2 Arah (Double Solid Yellow Median Line di Z = 7,67 & 7,83)
    //    Terputus rapi di area Zebra Cross Halte (X = -8,0 .. -4,8) serta di mulut Simpang Barat (-25,0 .. -17,0) & Simpang Timur (+18,0 .. +26,0)
    [
      [-41.2, 31.6], // -57.0 s/d -25.4
      [-12.5,  8.2], // -16.6 s/d  -8.4
      [  6.6, 22.8], //  -4.8 s/d +18.0
      [ 41.5, 31.0], // +26.0 s/d +57.0
    ].forEach(([cx, segW]) => {
      add(segW, 0.008, 0.10, cx, 0.063, 8.32, yellowMark);
      add(segW, 0.008, 0.10, cx, 0.063, 8.48, yellowMark);
    });

    // 2) Marka Putus-Putus Putih Pembatas Teluk Bus & Lajur 1 (Z = 4,45)
    for (let x = -54.0; x <= 54.0; x += 2.2) {
      if (x >= -8.2 && x <= -4.6) continue;
      if (isNearIntersection(x, 4.4)) continue;
      add(1.1, 0.008, 0.11, x, 0.063, 4.45, white);
    }

    // 3) JALUR KHUSUS SEPEDA 2 ARAH (Protected Green Bike Lane di Z = 11,18 s/d 13,02, Lebar 1,84 m)
    //    a) Hamparan aspal hijau menerus di luar simpang & kotak hijau putus-putus (bike box) melintasi mulut simpang
    [
      [-41.2, 31.6], // Segmen Barat (-57.0 .. -25.4)
      [ -0.5, 32.2], // Segmen Tengah (-16.6 .. +15.6 -> s/d +17.8)
      [ 41.5, 31.0], // Segmen Timur (+26.0 .. +57.0)
    ].forEach(([cx, segW], idx) => {
      const actualX = idx === 1 ? 0.6 : cx;
      const actualW = idx === 1 ? 34.4 : segW;
      add(actualW, 0.009, 1.80, actualX, 0.062, 13.30, bikeGreenMat);
      add(actualW, 0.010, 0.12, actualX, 0.064, 12.38, white); // Garis putih pembatas jalur sepeda & Lajur 2
      add(actualW, 0.010, 0.10, actualX, 0.064, 14.18, white); // Garis tepi dekat kanstin seberang
    });
    // Marka kotak hijau putus-putus perlintasan sepeda di mulut Simpang Barat & Simpang Timur
    [X_INT_W, X_INT_E].forEach(ix => {
      for (let bx = ix - 3.6; bx <= ix + 3.6; bx += 1.2) {
        add(0.75, 0.010, 1.76, bx, 0.063, 13.30, bikeGreenCrossMat);
        add(0.75, 0.011, 0.10, bx, 0.064, 12.38, white);
        add(0.75, 0.011, 0.10, bx, 0.064, 14.18, white);
      }
    });
    // Garis putus-putus kuning pemisah 2 arah di tengah jalur sepeda (Z = 12,10 m: lajur sepeda +X di 11,65 & -X di 12,55)
    for (let x = -55.0; x <= 55.0; x += 2.0) {
      if (x >= -7.8 && x <= -5.0) continue;
      add(0.95, 0.011, 0.07, x, 0.065, 13.30, yellowMark);
    }
    // Bollard / tiang separator pelindung jalur sepeda (di sepanjang Z = 11,18 m, terbuka di zebra cross & mulut simpang)
    for (let x = -54.0; x <= 54.0; x += 4.5) {
      if (x >= -9.0 && x <= -4.0) continue;
      if (isNearIntersection(x, 5.2)) continue;
      const bGrp = new THREE.Group();
      bGrp.position.set(x, 0.06, 12.38);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.14), yellowTactile);
      base.position.y = 0.022;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.62, 10), bollardMat);
      post.position.y = 0.33;
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.042, 0.08, 10), white);
      band1.position.y = 0.50;
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.044, 0.08, 10), white);
      band2.position.y = 0.34;
      bGrp.add(base, post, band1, band2);
      g.add(bGrp);
    }
    // Marka Ikon Sepeda Putih & Panah Arah di atas Jalur Sepeda Hijau
    const bikeSymMat = new THREE.MeshStandardMaterial({
      map: createBikeLaneSymbolTexture(),
      transparent: true,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    [-48, -33, -12, 2, 13, 33, 48].forEach(bx => {
      // Lajur sepeda arah kiri-ke-kanan (+X, di Z = 11,65 m)
      const s1 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.36), bikeSymMat);
      s1.rotation.x = -Math.PI / 2;
      s1.rotation.z = -Math.PI / 2;
      s1.position.set(bx, 0.066, 12.85);
      // Lajur sepeda arah kanan-ke-kiri (-X, di Z = 12,55 m)
      const s2 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.36), bikeSymMat);
      s2.rotation.x = -Math.PI / 2;
      s2.rotation.z = Math.PI / 2;
      s2.position.set(bx, 0.066, 13.75);
      g.add(s1, s2);
    });

    // 4) Garis Tepi Jalan Putih Solid Sisi Halte (di luar Teluk Bus & mulut simpang, Z = 1,92)
    add(31.0, 0.008, 0.12, -41.0, 0.063, 1.92, white);
    add(31.0, 0.008, 0.12,  41.5, 0.063, 1.92, white);

    // 5) Garis Henti Kendaraan (Stop Line) & Zebra Cross Penyeberangan Pejalan Kaki Halte (X = -6,40)
    add(0.32, 0.009, 5.75, -8.15, 0.064, 4.78, white);  // Stop line Lajur 1
    add(0.32, 0.009, 3.90, -4.65, 0.064, 10.45, white);  // Stop line Lajur 2
    for (let z = 2.15; z <= 13.95; z += 0.76) {
      add(2.50, 0.009, 0.42, -6.40, 0.064, z, white);   // Bilah zebra cross membentang penuh termasuk melintasi jalur sepeda
    }
    add(2.50, 0.012, 0.28, -6.40, 0.066, 1.70, yellowTactile);

    // 6) Panah Arah Lajur Jalan Utama & Panah Belok (Directional & Turning Road Arrows)
    const addLaneArrow = (ax, az, rotY) => {
      const aGrp = new THREE.Group();
      aGrp.position.set(ax, 0.064, az);
      aGrp.rotation.y = rotY;
      const stem = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.008, 0.18), white);
      stem.position.x = -0.25;
      const headGeo = new THREE.ConeGeometry(0.36, 0.65, 3);
      headGeo.rotateX(Math.PI / 2);
      headGeo.rotateY(Math.PI / 2);
      const head = new THREE.Mesh(headGeo, white);
      head.scale.y = 0.04;
      head.position.x = 0.58;
      aGrp.add(stem, head);
      g.add(aGrp);
    };
    [-46, -32, -13, 11, 32, 46].forEach(ax => {
      addLaneArrow(ax, 6.55, 0);        // Lajur 1: panah ke kanan (+X)
      addLaneArrow(ax, 10.20, Math.PI);  // Lajur 2: panah ke kiri (-X)
    });

    // 7) 4 JALAN SIMPANG / BELOKAN KOTA (Simpang Barat X = -21,0 m & Simpang Timur X = +22,0 m, ke Utara -Z & Selatan +Z)
    const buildCrossStreet = (cx) => {
      const CW = 6.80; // Lebar aspal jalan simpang 2 arah
      // a) Cabang Jalan Simpang Utara (Z = -48,0 s/d +1,75 m, panjang 49,75 m, pusat Z = -23,125 m)
      const crossN = add(CW, 0.058, 49.75, cx, 0.029, -23.125, asphaltCrossMatV);
      heroSurfaceRefs.crossNorthMeshes = heroSurfaceRefs.crossNorthMeshes || [];
      heroSurfaceRefs.crossNorthMeshes.push({ mesh: crossN, w: CW, h: 0.058, d: 49.75 });
      // Trotoar & kanstin kiri-kanan Cabang Utara
      [-1, 1].forEach(side => {
        add(2.20, 0.16, 46.5, cx + side * (CW / 2 + 1.10), 0.080, -24.8, sw);
        add(0.14, 0.18, 46.5, cx + side * (CW / 2 + 0.07), 0.090, -24.8, kerbMat);
        add(0.24, 0.012, 45.8, cx + side * (CW / 2 + 0.65), 0.166, -24.8, yellowTactile);
      });
      // Marka pembatas tengah kuning putus-putus, stop line, zebra cross & panah arah Cabang Utara
      for (let z = -45.0; z <= -4.5; z += 3.0) {
        add(0.12, 0.008, 1.45, cx, 0.062, z, yellowMark);
      }
      add(CW - 0.4, 0.009, 0.28, cx, 0.063, -2.55, white); // Stop line mulut simpang utara
      for (let x = cx - 2.6; x <= cx + 2.6; x += 0.74) {
        add(0.40, 0.009, 1.90, x, 0.063, -0.85, white);    // Zebra cross mulut simpang utara
      }
      addLaneArrow(cx - 1.65, -10.5, -Math.PI / 2); // Lajur keluar simpang utara menuju jalan utama (+Z)
      addLaneArrow(cx + 1.65, -10.5,  Math.PI / 2); // Lajur masuk simpang utara dari jalan utama (-Z)
      addLaneArrow(cx - 1.65, -28.0, -Math.PI / 2);
      addLaneArrow(cx + 1.65, -28.0,  Math.PI / 2);

      // b) Cabang Jalan Simpang Selatan / Seberang (Z = +13,00 s/d +57,2 m, panjang 44,2 m, pusat Z = +35,10 m)
      const crossS = add(CW, 0.058, 44.2, cx, 0.029, 35.10, asphaltCrossMatV);
      heroSurfaceRefs.crossSouthMeshes = heroSurfaceRefs.crossSouthMeshes || [];
      heroSurfaceRefs.crossSouthMeshes.push({ mesh: crossS, w: CW, h: 0.058, d: 44.2 });
      // Trotoar & kanstin kiri-kanan Cabang Selatan (menyambung mulus dengan tepi belakang trotoar seberang Z = 16,85 m)
      [-1, 1].forEach(side => {
        add(2.20, 0.16, 39.15, cx + side * (CW / 2 + 1.10), 0.080, 36.425, sw);
        add(0.14, 0.18, 39.15, cx + side * (CW / 2 + 0.07), 0.090, 36.425, kerbMat);
        add(0.24, 0.012, 38.60, cx + side * (CW / 2 + 0.65), 0.166, 36.425, yellowTactile);
      });
      // Marka pembatas tengah kuning putus-putus, stop line, zebra cross & panah arah Cabang Selatan
      for (let z = 19.0; z <= 53.0; z += 3.0) {
        add(0.12, 0.008, 1.45, cx, 0.062, z, yellowMark);
      }
      add(CW - 0.4, 0.009, 0.28, cx, 0.063, 18.05, white); // Stop line mulut simpang selatan
      for (let x = cx - 2.6; x <= cx + 2.6; x += 0.74) {
        add(0.40, 0.009, 1.90, x, 0.063, 15.55, white);    // Zebra cross mulut simpang selatan
      }
      addLaneArrow(cx - 1.65, 23.5, -Math.PI / 2); // Lajur masuk simpang selatan (+Z)
      addLaneArrow(cx + 1.65, 23.5,  Math.PI / 2); // Lajur keluar simpang selatan (-Z)
      addLaneArrow(cx - 1.65, 40.0, -Math.PI / 2);
      addLaneArrow(cx + 1.65, 40.0,  Math.PI / 2);
    };
    buildCrossStreet(X_INT_W);
    buildCrossStreet(X_INT_E);

    // 8) Trotoar Seberang Jalan (Z = 13,05 s/d 15,65, terbagi 3 segmen oleh Simpang Barat & Simpang Timur)
    [
      [-41.2, 33.6], // Segmen Barat (-58.0 s/d -24.4)
      [  0.5, 36.2], // Segmen Tengah (-17.6 s/d +18.6)
      [ 41.7, 32.6], // Segmen Timur (+25.4 s/d +58.0)
    ].forEach(([cx, segW]) => {
      add(segW, 0.16, 2.60, cx, 0.080, 15.55, sw);
      add(segW, 0.18, 0.14, cx, 0.090, 14.22, kerbMat);
      add(segW - 0.4, 0.012, 0.28, cx, 0.166, 14.75, yellowTactile);
    });

    // 9) Trotoar Lanjutan Sisi Halte (Terbagi rapi oleh Simpang Barat X=-21,0 & Simpang Timur X=+22,0)
    //    a) Plaza landai penghubung peron kiri (-4,60) ke Zebra Cross (-6,40)
    const leftRampBridge = add(1.25, 0.15, 3.20, -5.18, 0.055, 0.05, sw);
    leftRampBridge.rotation.z = 0.08;
    add(2.20, 0.04, 3.40, -6.40, 0.020, -0.05, sw);
    //    b) Trotoar antara Zebra Cross (-7,50) dan Simpang Barat (-17,60) -> lebar 10,1 m, pusat X = -12,55
    add(10.1, 0.16, 3.60, -12.55, 0.080, -0.15, sw);
    add(10.1, 0.18, 0.14, -12.55, 0.090,  1.64, kerbMat);
    add( 9.6, 0.012, 0.26, -12.55, 0.166, 0.65, yellowTactile);
    //    c) Trotoar Barat di sebelah kiri Simpang Barat (X = -24,40 s/d -58,00) -> lebar 33,6 m, pusat X = -41,20
    add(33.6, 0.16, 3.60, -41.20, 0.080, -0.15, sw);
    add(33.6, 0.18, 0.14, -41.20, 0.090,  1.64, kerbMat);
    add(33.0, 0.012, 0.26, -41.20, 0.166, 0.65, yellowTactile);
    //    d) Plaza rata di ujung bawah Ramp Disabilitas kanan (X = +5,55 s/d +7,20)
    add(1.85, 0.036, 3.40, 6.35, 0.018, -0.15, sw);
    const rightRampBridge = add(1.30, 0.15, 3.40, 7.65, 0.055, -0.15, sw);
    rightRampBridge.rotation.z = -0.08;
    //    e) Trotoar antara Ramp Kanan (+8,20) dan Simpang Timur (+18,60) -> lebar 10,4 m, pusat X = +13,40
    add(10.4, 0.16, 3.60, 13.40, 0.080, -0.15, sw);
    add(10.4, 0.18, 0.14, 13.40, 0.090,  1.64, kerbMat);
    add( 9.9, 0.012, 0.26, 13.40, 0.166, 0.65, yellowTactile);
    //    f) Trotoar Timur di sebelah kanan Simpang Timur (X = +25,40 s/d +58,00) -> lebar 32,6 m, pusat X = +41,70
    add(32.6, 0.16, 3.60, 41.70, 0.080, -0.15, sw);
    add(32.6, 0.18, 0.14, 41.70, 0.090,  1.64, kerbMat);
    add(32.0, 0.012, 0.26, 41.70, 0.166, 0.65, yellowTactile);

    // 10) Stasiun Rak Parkir Sepeda Komuter (Bike-to-Bus Park & Ride Dock) di Trotoar Sisi Kiri Halte (X = -11,5 m, Z = -1,10 m)
    const bikeDockPad = add(3.40, 0.025, 1.35, -11.50, 0.172, -1.10, bikeGreenMat);
    bikeDockPad.receiveShadow = true;
    for (let r = 0; r < 4; r++) {
      const rx = -12.70 + r * 0.80;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.020, 10, 20, Math.PI), inoxBikeMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(rx, 0.52, -1.10);
      const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.34, 10), inoxBikeMat);
      leg1.position.set(rx, 0.35, -1.42);
      const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.34, 10), inoxBikeMat);
      leg2.position.set(rx, 0.35, -0.78);
      g.add(arch, leg1, leg2);
    }

    // 11) 6 Blok Kota yang dibatasi oleh Jalan Utama & 4 Jalan Simpang:
    //     - Blok Tengah-Utara (idx === 1, tepat di belakang Halte Alun-Alun) tetap Taman Hijau Kota & Gazebo
    //     - 5 Blok Komersial di sekelilingnya menggunakan pelataran beton perkotaan (urban paved compound) khas blok kota nyata
    const urbanCompoundMat = new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.90 });
    [
      [-42.5, 31.0, -25.0, 45.0], // Blok Barat-Utara (Komersial)
      // Blok Tengah-Utara = Taman Kota di belakang halte, DIPERPANJANG ke Utara (Z = -84 .. -2,5)
      // agar menyambung taman lama dengan barisan ruko baru di strip sempit (Z = -88,5 .. -318).
      [  0.5, 31.6, -43.25, 81.5],
      [ 42.8, 30.4, -25.0, 45.0], // Blok Timur-Utara (Komersial)
      [-42.5, 31.0,  36.85, 40.0], // Blok Barat-Selatan (Komersial)
      [  0.5, 31.6,  36.85, 40.0], // Blok Tengah-Selatan (Komersial)
      [ 42.8, 30.4,  36.85, 40.0], // Blok Timur-Selatan (Komersial)
    ].forEach(([bx, bw, bz, bd], idx) => {
      // Pelataran sedikit lebih tebal (top 0,05 m) agar berada jelas di atas pelataran open-world
      // (top 0,036 m) pada area tumpang-tindih X = -62..-58 & +58..+62 -> bebas z-fighting.
      const slab = add(bw, 0.05, bd, bx, 0.025, bz, idx === 1 ? grassPlotMat : urbanCompoundMat);
      if (idx !== 1) heroSurfaceRefs.compoundMeshes.push({ mesh: slab, w: bw, h: 0.05, d: bd });
      const borderZ = bz < 0 ? -2.42 : 16.92;
      add(bw, 0.08, 0.16, bx, 0.04, borderZ, soilBorderMat);
    });

    // 12) Marka Zona Naik Kursi Roda di Badan Jalan, Sejajar Dek Boarding (X = 1,88, Z = 2,95)
    const [cv, c] = newCanvas(680, 440);
    c.fillStyle = '#1f5fae'; c.fillRect(0, 0, 680, 440);
    c.strokeStyle = '#f8fafc'; c.lineWidth = 16; c.strokeRect(12, 12, 656, 416);
    drawWheelchairIcon(c, 190, 220, 230, '#f8fafc');
    c.fillStyle = '#f8fafc'; c.textAlign = 'left';
    c.font = '800 52px "Space Grotesk", sans-serif';
    c.fillText('ZONA NAIK', 340, 190); c.fillText('KURSI RODA', 340, 250);
    c.font = '600 26px "Space Grotesk", sans-serif'; c.fillText('Dilarang berhenti / parkir', 340, 300);
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1),
      new THREE.MeshStandardMaterial({ map: toTexture(cv), roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }));
    zone.rotation.x = -Math.PI / 2; zone.position.set(1.88, 0.068, 2.95); zone.receiveShadow = true;
    g.add(zone);
    shelterGroup.add(g);
  }

  // ---------- 5b. Lampu Jalan Pintar (PJU Tenaga Surya) Menyala Saat Malam ----------
  function buildStreetLights(parentGroup) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
    const pvMat   = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.55 });

    // Buat tekstur halo kuning-hangat untuk lampu jalan malam hari
    const [hCv, hCtx] = newCanvas(64, 64);
    const hg = hCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
    hg.addColorStop(0, 'rgba(255, 240, 190, 1)');
    hg.addColorStop(0.35, 'rgba(255, 210, 120, 0.45)');
    hg.addColorStop(1, 'rgba(255, 190, 80, 0)');
    hCtx.fillStyle = hg; hCtx.fillRect(0, 0, 64, 64);
    const warmGlowTex = toTexture(hCv);

    // Posisi PJU: [x, z, arah lengan (+1 menghadap +Z, -1 menghadap -Z), adaPointLight]
    // 5 lampu asli terkonsentrasi di sekitar halte. Jumlah PointLight dijaga TETAP siang & malam
    // (hanya intensitas yang dianimasikan) supaya Three.js tidak mengompilasi ulang seluruh shader
    // material setiap kali mode siang/malam ditukar -> bebas freeze. Tiang jauh cukup halo + light pool.
    const pjuCoords = [
      // Sisi Halte (di sepanjang trotoar Z = +1,25, bebas dari mulut simpang X=-21 & X=+22)
      [-46.0,  1.25,  1, false],
      [-31.0,  1.25,  1, false],
      [-10.5,  1.25,  1, true],
      [ 10.5,  1.25,  1, true],
      [ 31.0,  1.25,  1, false],
      [ 46.0,  1.25,  1, false],
      // Sisi Trotoar Seberang Jalan (Z = +13,35 di belakang jalur sepeda hijau, menghadap ke jalan -Z)
      [-38.0, 14.55, -1, false],
      [-13.5, 14.55, -1, true],
      [  0.5, 14.55, -1, true],
      [ 14.5, 14.55, -1, true],
      [ 38.0, 14.55, -1, false],
    ];

    pjuCoords.forEach(([lx, lz, dirZ, withLight]) => {
      const u = new THREE.Group();
      u.position.set(lx, 0.16, lz);

      // Pedestal beton & flens dasar baja
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.24, 8), darkMat);
      base.position.y = 0.12;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 5.80, 10), poleMat);
      pole.position.y = 2.95;
      pole.castShadow = true;
      u.add(base, pole);

      // Lengan lampu (mast arm) menjorok ke arah badan jalan
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.55, 8), poleMat);
      arm.position.set(0, 5.65, dirZ * 0.68);
      arm.rotation.x = dirZ * (Math.PI / 2 - 0.22);
      u.add(arm);

      // Rumah lampu LED Cobra Head
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.56), darkMat);
      head.position.set(0, 5.82, dirZ * 1.42);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xffdf8e,
        emissiveIntensity: isNightMode ? 3.2 : 0.05,
        roughness: 0.2
      });
      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.44), bulbMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(0, 5.78, dirZ * 1.42);
      u.add(head, bulb);

      // Panel surya mini mandiri di puncak tiang PJU (miring 10° ke Utara)
      const pvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.028, 0.46), darkMat);
      pvFrame.position.set(0, 6.02, -dirZ * 0.08);
      pvFrame.rotation.x = -THREE.MathUtils.degToRad(10);
      const pvCell = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.010, 0.42), pvMat);
      pvCell.position.y = 0.015;
      pvFrame.add(pvCell);
      u.add(pvFrame);

      // Sprite pendaran cahaya (halo) saat malam
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        opacity: isNightMode ? 0.78 : 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      halo.position.set(0, 5.65, dirZ * 1.42);
      halo.scale.setScalar(2.2);
      u.add(halo);

      // PointLight penerangan jalan raya saat malam.
      // Selalu `visible` (jumlah lampu konstan) — hanya intensitas yang dianimasikan agar
      // pergantian siang/malam tidak memicu rekompilasi shader.
      let ptLight = null;
      if (withLight) {
        ptLight = new THREE.PointLight(0xffe4a0, isNightMode ? 1.35 : 0, 18.0, 1.5);
        ptLight.position.set(0, 5.55, dirZ * 1.42);
        u.add(ptLight);
      }

      parentGroup.add(u);
      streetLightUnits.push({ bulbMat, halo, ptLight });
    });

    // Kolam cahaya (light pool) di aspal untuk SEMUA tiang PJU — satu InstancedMesh, 1 draw call.
    // Menggantikan peran PointLight pada tiang yang tidak lagi memakai lampu asli, sehingga
    // malam tetap terbaca terang tanpa menambah beban shader.
    const [poolCv, poolCtx] = newCanvas(128, 128);
    const poolGrd = poolCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    poolGrd.addColorStop(0.00, 'rgba(255, 238, 190, 0.95)');
    poolGrd.addColorStop(0.30, 'rgba(255, 214, 130, 0.42)');
    poolGrd.addColorStop(0.65, 'rgba(255, 196, 96, 0.12)');
    poolGrd.addColorStop(1.00, 'rgba(255, 190, 80, 0.00)');
    poolCtx.fillStyle = poolGrd;
    poolCtx.fillRect(0, 0, 128, 128);

    pjuPoolMat = new THREE.MeshBasicMaterial({
      map: toTexture(poolCv),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: isNightMode ? 0.85 : 0,
      side: THREE.DoubleSide,
    });
    const poolMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(11.0, 11.0), pjuPoolMat, pjuCoords.length
    );
    poolMesh.renderOrder = 3;
    const poolDummy = new THREE.Object3D();
    pjuCoords.forEach(([lx, lz, dirZ], i) => {
      poolDummy.position.set(lx, 0.075, lz + dirZ * 3.2);
      poolDummy.rotation.set(-Math.PI / 2, 0, 0);
      poolDummy.updateMatrix();
      poolMesh.setMatrixAt(i, poolDummy.matrix);
    });
    poolMesh.instanceMatrix.needsUpdate = true;
    poolMesh.frustumCulled = false;
    parentGroup.add(poolMesh);

    // Hook ke applyEnvironmentLighting agar PJU & lampu kendaraan otomatis menyala/mati saat ganti Mode Siang/Malam
    if (typeof applyEnvironmentLighting === 'function') {
      const _origEnv = applyEnvironmentLighting;
      applyEnvironmentLighting = function () {
        _origEnv.apply(this, arguments);
        updateNightStreetAndVehicleLights();
      };
    }
  }

  function updateNightStreetAndVehicleLights(duskFactor) {
    const night = !!isNightMode;
    const glow = typeof duskFactor === 'number' ? duskFactor : (night ? 1.0 : 0.0);
    streetLightUnits.forEach(u => {
      u.bulbMat.emissiveIntensity = night ? 3.2 : (glow > 0.35 ? 3.2 * glow : 0.05);
      const haloOp = night ? 0.78 : (glow > 0.35 ? 0.78 * glow : 0);
      u.halo.material.opacity = haloOp;
      u.halo.visible = haloOp > 0.01;
      // Intensitas saja — `visible` sengaja TIDAK diubah agar jumlah lampu di scene konstan
      // dan Three.js tidak perlu mengompilasi ulang shader semua material saat ganti siang/malam.
      if (u.ptLight) u.ptLight.intensity = night ? 1.35 : (glow > 0.35 ? 1.35 * glow : 0);
    });
    if (pjuPoolMat) pjuPoolMat.opacity = glow * 0.85;
    urbanNightBulbs.forEach(b => {
      if (b.mat) b.mat.emissiveIntensity = b.dayI + (b.nightI - b.dayI) * glow;
      if (b.ptLight) b.ptLight.intensity = (b.nightPt || 0.45) * glow;
    });
    if (brtBus.group) {
      const busGlow = Math.max(night ? 1 : 0, glow);
      brtBus.headLights.forEach(m => { m.emissiveIntensity = 0.4 + 3.1 * busGlow; });
      brtBus.headSpots.forEach(s => { s.intensity = 2.4 * busGlow; });
      if (brtBus.cabinLight) brtBus.cabinLight.intensity = 0.15 + 1.05 * busGlow;
    }
  }

  // ---------- 5c. Bus Kota BRT Metro Jabar Trans (Sesuai Foto Eksterior & Interior Asli) ----------
  function createMjtSideLiveryTexture(frontOnLeft) {
    const W = 1600, H = 560;
    const [cv, c] = newCanvas(W, H);
    // Helper koordinat horizontal: u = 0 adalah ujung BELAKANG (-X), u = W adalah ujung DEPAN (+X)
    const fx = u => frontOnLeft ? (W - u) : u;
    const poly = (pts, fill) => {
      c.fillStyle = fill;
      c.beginPath();
      pts.forEach(([u, v], i) => { if (i === 0) c.moveTo(fx(u), v); else c.lineTo(fx(u), v); });
      c.closePath();
      c.fill();
    };

    // 1) Dasar Bodi Putih Bersih (#f8fafc)
    c.fillStyle = '#f8fafc';
    c.fillRect(0, 0, W, H);

    // 2) Sabuk Kaca Hitam Pekat (Black Window Belt) — menurun (stepped down) di bagian depan seperti Foto 1 & 2
    poly([
      [0, 0], [W, 0], [W, 335], [1160, 315], [990, 225], [0, 225]
    ], '#0b101b');

    // 3) Blok Diagonal Biru Royal (#13479e) di Bagian Belakang & Pita Atas
    poly([
      [0, 0], [640, 0], [600, 36], [85, 36], [52, 225], [0, 225]
    ], '#13479e');
    poly([
      [0, 225], [535, 225], [440, 560], [0, 560]
    ], '#13479e');

    // 4) Dua Garis Putih Horizontal Khas MJT di Panel Biru Belakang
    poly([
      [110, 355], [472, 355], [450, 396], [110, 396]
    ], '#f8fafc');
    poly([
      [110, 442], [448, 442], [435, 488], [110, 488]
    ], '#f8fafc');

    // 5) Pita Triwarna Melengkung (Hijau - Kuning - Oranye) Mengikuti Lekuk Jendela Depan
    const drawRibbon = (dy, col) => {
      c.strokeStyle = col;
      c.lineWidth = 11;
      c.lineCap = 'butt';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(fx(975), 225 + dy);
      c.lineTo(fx(1150), 315 + dy);
      c.lineTo(fx(W), 342 + dy);
      c.stroke();
    };
    drawRibbon(4,  '#15803d'); // Hijau
    drawRibbon(15, '#eab308'); // Kuning
    drawRibbon(26, '#ea580c'); // Oranye

    // 6) Ornamen Batik Geometris Sunda (Kuning-Emas / Oranye) di Sepanjang Skirt Bawah Putih (Antar Roda)
    const uStart = 465, uEnd = 1030, step = 28;
    c.strokeStyle = '#d97706';
    c.lineWidth = 2.4;
    for (let u = uStart; u < uEnd; u += step) {
      const cx = fx(u + step / 2), cy = 515;
      c.beginPath();
      c.moveTo(cx, cy - 13); c.lineTo(cx + 11, cy); c.lineTo(cx, cy + 13); c.lineTo(cx - 11, cy);
      c.closePath(); c.stroke();
      c.beginPath();
      c.moveTo(cx - 11, cy - 11); c.lineTo(cx + 11, cy + 11);
      c.moveTo(cx - 11, cy + 11); c.lineTo(cx + 11, cy - 11);
      c.stroke();
    }

    // 7) Garis Nat Panel Bodi, Kisi Ventilasi Mesin & Tutup Tangki
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 2;
    [560, 740, 910, 1060, 1210].forEach(u => {
      c.beginPath(); c.moveTo(fx(u), 240); c.lineTo(fx(u), 545); c.stroke();
    });
    c.beginPath(); c.moveTo(fx(455), 425); c.lineTo(fx(1210), 425); c.stroke();
    // Kisi kisi udara samping
    c.fillStyle = '#94a3b8';
    for (let vy = 370; vy <= 415; vy += 7) {
      const vx = Math.min(fx(935), fx(975));
      c.fillRect(vx, vy, 40, 3);
    }

    // 8) Jendela Geser Atas (Hopper Vents Abu-abu Muda) di Area Kaca Hitam
    c.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    c.lineWidth = 3;
    [[230, 350], [450, 580], [670, 800], [880, 1000]].forEach(([u1, u2]) => {
      const xMin = Math.min(fx(u1), fx(u2)), wRect = Math.abs(fx(u2) - fx(u1));
      c.strokeRect(xMin, 68, wRect, 48);
      c.fillStyle = 'rgba(148, 163, 184, 0.16)';
      c.fillRect(xMin, 68, wRect, 48);
    });

    // 9) Logo Gedung Sate + Tipografi "Metro JabarTrans" (Selalu Terbaca Kiri-ke-Kanan!)
    const logoCenterX = fx(775);
    const lx = logoCenterX - 165, ly = 295;
    // Ikon Gedung Sate (3 tingkat atap hijau + tusuk sate + 3 pilar warna-warni)
    c.fillStyle = '#15803d';
    c.fillRect(lx + 34, ly - 32, 4, 16); // puncak tusuk sate
    c.fillRect(lx + 30, ly - 26, 12, 3);
    c.fillRect(lx + 31, ly - 20, 10, 3);
    c.beginPath(); c.moveTo(lx + 16, ly - 8); c.lineTo(lx + 56, ly - 8); c.lineTo(lx + 46, ly - 15); c.lineTo(lx + 26, ly - 15); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(lx + 6,  ly + 3); c.lineTo(lx + 66, ly + 3); c.lineTo(lx + 56, ly - 4);  c.lineTo(lx + 16, ly - 4);  c.closePath(); c.fill();
    c.fillStyle = '#eab308';
    c.fillRect(lx + 2, ly + 7, 68, 6);
    // 3 Pilar bawah (Biru Cyan, Kuning, Oranye)
    c.fillStyle = '#0284c7'; c.fillRect(lx + 16, ly + 17, 9, 34);
    c.fillStyle = '#eab308'; c.fillRect(lx + 31, ly + 17, 9, 44);
    c.fillStyle = '#ea580c'; c.fillRect(lx + 46, ly + 17, 9, 38);

    // Teks "Metro" & "JabarTrans"
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = '#0f172a';
    c.font = '600 34px "Space Grotesk", sans-serif';
    c.fillText('Metro', lx + 86, ly + 12);
    c.font = '800 44px "Space Grotesk", sans-serif';
    c.fillText('Jabar', lx + 86, ly + 54);
    const jabarW = c.measureText('Jabar').width;
    c.font = '400 42px "Space Grotesk", sans-serif';
    c.fillText('Trans', lx + 88 + jabarW, ly + 54);

    // 10) Teks "#BusHebatUntukSemua" di Frieze Kaca Atas
    c.fillStyle = '#f8fafc';
    c.textAlign = 'center';
    c.font = '700 22px "Space Grotesk", sans-serif';
    c.fillText('#BusHebatUntukSemua', fx(680), 50);

    // 11) Badge "MJT", 5 Piktogram Warna-Warni & "#KamiBertransformasi" di Panel Biru Belakang
    const bx = fx(290);
    c.fillStyle = '#ffffff';
    c.beginPath(); c.roundRect(bx - 52, 245, 62, 26, 5); c.fill();
    c.fillStyle = '#13479e'; c.font = '800 16px "Space Grotesk", sans-serif';
    c.fillText('MJT', bx - 21, 263);
    c.fillStyle = '#22c55e'; c.beginPath(); c.roundRect(bx + 18, 245, 26, 26, 5); c.fill();

    const badgeCols = ['#f59e0b', '#10b981', '#38bdf8', '#ec4899', '#eab308'];
    badgeCols.forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath(); c.roundRect(bx - 78 + i * 32, 282, 24, 24, 4); c.fill();
    });

    c.fillStyle = '#0f172a';
    c.font = '700 17px "Space Grotesk", sans-serif';
    c.fillText('#KamiBertransformasi', bx, 381);

    // 9)Lengkungan Spakbor Roda Hitam (Wheel Arches selaras posisi roda X = -0,85 m [u=640] & X = +3,05 m [u=1374])
    c.fillStyle = '#0b0f17';
    [640, 1374].forEach(uw => {
      c.beginPath();
      c.arc(fx(uw), 555, 102, Math.PI, 0, false);
      c.closePath();
      c.fill();
    });

    return toTexture(cv);
  }

  function createMjtFrontMaskTexture() {
    const W = 512, H = 640;
    const [cv, c] = newCanvas(W, H);
    // Dasar putih bumper bawah
    c.fillStyle = '#f8fafc';
    c.fillRect(0, 0, W, H);

    // Topi hitam atas kaca depan
    c.fillStyle = '#0b101b';
    c.fillRect(0, 0, W, 110);

    // Area kaca depan gelap (windshield)
    const wg = c.createLinearGradient(0, 100, 0, 355);
    wg.addColorStop(0, '#091326');
    wg.addColorStop(1, '#162642');
    c.fillStyle = wg;
    c.beginPath(); c.roundRect(22, 95, W - 44, 255, 18); c.fill();

    // Masker hitam melengkung di bawah kaca depan (tempat tulisan Metro JabarTrans, grill & lampu bulat)
    c.fillStyle = '#0b101b';
    c.beginPath();
    c.moveTo(18, 330);
    c.lineTo(W - 18, 330);
    c.lineTo(W - 22, 465);
    c.quadraticCurveTo(W / 2, 525, 22, 465);
    c.closePath();
    c.fill();

    // Pita tipis hijau-kuning-oranye di pipi kiri & kanan
    ['#15803d', '#eab308', '#ea580c'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(0, 355 + i * 7, 26, 6);
      c.fillRect(W - 26, 355 + i * 7, 26, 6);
    });

    // Wiper kaca depan ganda
    c.strokeStyle = '#1e293b'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(110, 335); c.lineTo(235, 305); c.stroke();
    c.beginPath(); c.moveTo(400, 335); c.lineTo(275, 305); c.stroke();

    // Teks putih "Metro JabarTrans" di tengah masker hitam depan (persis Foto 1)
    c.fillStyle = '#f8fafc';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 28px "Space Grotesk", sans-serif';
    c.fillText('Metro JabarTrans', W / 2, 382);

    // Grill hitam tengah + emblem krom
    c.fillStyle = '#1e293b';
    c.beginPath(); c.roundRect(150, 412, 212, 48, 10); c.fill();
    c.fillStyle = '#cbd5e1';
    c.fillRect(195, 432, 122, 8);

    // Kisi udara 3 bilah putih/abu di bumper bawah (persis Foto 1)
    c.fillStyle = '#cbd5e1';
    c.beginPath(); c.roundRect(148, 512, 216, 64, 14); c.fill();
    c.fillStyle = '#1e293b';
    [524, 541, 558].forEach(gy => {
      c.beginPath(); c.roundRect(164, gy, 184, 9, 4); c.fill();
    });

    // Pelat Nomor Angkutan Umum Kuning di bawah tengah
    c.fillStyle = '#eab308';
    c.strokeStyle = '#111827'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(206, 588, 100, 34, 5); c.fill(); c.stroke();
    c.fillStyle = '#111827';
    c.font = '800 17px "JetBrains Mono", monospace';
    c.fillText('D 7024 AU', W / 2, 606);

    return toTexture(cv);
  }

  function createMjtRearTexture() {
    const W = 512, H = 560;
    const [cv, c] = newCanvas(W, H);
    // Belakang bus dominan biru royal (#13479e) dengan kaca belakang gelap
    c.fillStyle = '#13479e';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#0b101b';
    c.beginPath(); c.roundRect(36, 48, W - 72, 210, 16); c.fill();
    c.fillStyle = '#f8fafc';
    c.fillRect(36, 355, W - 72, 28);
    c.fillRect(36, 435, W - 72, 28);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffffff'; c.font = '800 30px "Space Grotesk", sans-serif';
    c.fillText('Metro JabarTrans', W / 2, 305);
    c.fillStyle = '#fde68a'; c.font = '700 20px "Space Grotesk", sans-serif';
    c.fillText('#BusHebatUntukSemua', W / 2, 82);
    // Pelat nomor kuning belakang
    c.fillStyle = '#eab308';
    c.beginPath(); c.roundRect(206, 490, 100, 34, 5); c.fill();
    c.fillStyle = '#111827'; c.font = '800 17px "JetBrains Mono", monospace';
    c.fillText('D 7024 AU', W / 2, 508);
    return toTexture(cv);
  }

  // Tekstur Motif Kursi Biru Batik Abstrak (Sesuai Foto 3 Interior MJT)
  function createMjtSeatPatternTexture() {
    const [cv, c] = newCanvas(256, 256);
    c.fillStyle = '#1e3a8a';
    c.fillRect(0, 0, 256, 256);
    const rng = makeRng(303);
    const palette = ['#ef4444', '#f59e0b', '#38bdf8', '#a855f7', '#fb7185', '#facc15'];
    for (let i = 0; i < 42; i++) {
      c.strokeStyle = palette[i % palette.length];
      c.lineWidth = 4 + rng() * 6;
      c.lineCap = 'round';
      const x0 = rng() * 256, y0 = rng() * 256;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + (rng() - 0.5) * 90, y0 - 45, x0 + (rng() - 0.5) * 70, y0 + (rng() - 0.5) * 80);
      c.stroke();
    }
    return toTexture(cv);
  }

  // Tekstur Stiker 5 Ikon Larangan/Regulasi di Kaca Jendela Dalam (Sesuai Foto 3 Interior MJT)
  function createMjtWindowRuleBannerTexture() {
    const [cv, c] = newCanvas(512, 110);
    c.fillStyle = 'rgba(248, 250, 252, 0.94)';
    c.beginPath(); c.roundRect(4, 4, 504, 102, 10); c.fill();
    c.strokeStyle = '#cbd5e1'; c.lineWidth = 2; c.stroke();
    const labels = ['PRIORITAS', 'NO DRINK', 'NO SMOKE', 'NO PETS', '50 KM/J'];
    labels.forEach((lab, i) => {
      const cx = 56 + i * 100, cy = 46;
      c.strokeStyle = '#dc2626'; c.lineWidth = 6;
      c.beginPath(); c.arc(cx, cy, 28, 0, Math.PI * 2); c.stroke();
      if (i > 0 && i < 4) {
        c.beginPath(); c.moveTo(cx - 19, cy - 19); c.lineTo(cx + 19, cy + 19); c.stroke();
      }
      c.fillStyle = '#0f172a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '800 12px "Space Grotesk", sans-serif';
      c.fillText(lab, cx, cy);
      c.fillStyle = '#475569'; c.font = '700 10px "Space Grotesk", sans-serif';
      c.fillText('PATUHI ATURAN', cx, 90);
    });
    return toTexture(cv);
  }

  function createBusLedDestTexture(text, code) {
    const [cv, c] = newCanvas(512, 96);
    c.fillStyle = '#050811'; c.fillRect(0, 0, 512, 96);
    c.strokeStyle = '#1e293b'; c.lineWidth = 4; c.strokeRect(2, 2, 508, 92);
    c.fillStyle = '#15803d'; c.beginPath(); c.roundRect(12, 14, 96, 68, 10); c.fill();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 40px "JetBrains Mono", monospace';
    c.fillText(code, 60, 50);
    c.fillStyle = '#fbbf24'; c.textAlign = 'left';
    c.font = '700 32px "JetBrains Mono", monospace';
    c.fillText(text, 126, 50);
    return toTexture(cv);
  }

  function buildBrtBus(parentGroup) {
    // Model 3D Bus Metro Jabar Trans (MJT) Presisi Sesuai 3 Foto Referensi (Eksterior & Interior).
    // Menghadap +X. Pintu Boarding Belakang berada di X_local = 0.0 sehingga saat berhenti di STOP_X = 1.88 m,
    // pintu boarding kiri (-Z) sejajar 100% dengan Jembatan Boarding Disabilitas 90° (X = 1,88 m)!
    const bus = new THREE.Group();
    bus.name = 'brtBusGroup';

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.18 });
    const blueMat  = new THREE.MeshStandardMaterial({ color: 0x13479e, roughness: 0.30, metalness: 0.25 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.32, metalness: 0.35 });
    const darkMat  = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x333942, roughness: 0.78, metalness: 0.15 });
    const ceilMat  = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.65, metalness: 0.10 });
    const inox     = inoxMat();
    const yellowRailMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.30, metalness: 0.25 });
    const tireMat  = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.85, metalness: 0.10 });
    const blackRimMat = new THREE.MeshStandardMaterial({ color: 0x0f131a, roughness: 0.28, metalness: 0.75 });

    // Kaca jendela dibuat semi-transparan agar interior Foto 3 (kursi biru/merah menghadap tengah, tiang & handgrip) terlihat jelas!
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a, roughness: 0.08, metalness: 0.10, transparent: true, opacity: 0.34, transmission: 0.58
    });
    const doorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe, roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.28, transmission: 0.65
    });

    const liveryRightMat = new THREE.MeshStandardMaterial({ map: createMjtSideLiveryTexture(false), roughness: 0.28, metalness: 0.18 });
    const liveryLeftMat  = new THREE.MeshStandardMaterial({ map: createMjtSideLiveryTexture(true),  roughness: 0.28, metalness: 0.18 });
    const frontMaskMat   = new THREE.MeshStandardMaterial({ map: createMjtFrontMaskTexture(), roughness: 0.28, metalness: 0.20 });
    const rearMaskMat    = new THREE.MeshStandardMaterial({ map: createMjtRearTexture(), roughness: 0.30, metalness: 0.20 });
    const destTex        = createBusLedDestTexture('HALTE Alun-Alun · BANDUNG', 'K4');
    const destMat        = new THREE.MeshStandardMaterial({
      map: destTex, emissive: 0xffffff, emissiveMap: destTex, emissiveIntensity: 0.95, roughness: 0.2
    });

    // Koordinat X lokal bus (total panjang 8,50 m, berpusat di XC = 0,00 m):
    // Saat bus berhenti tepat di tengah halte (STOP_X = 0,00 m), seluruh badan bus (X = -4,25 s/d +4,25 m)
    // berada 100% pas di depan peron halte (X = -4,60 s/d +3,60 m) dan di dalam kotak kuning BUS STOP!
    // - Ujung Belakang          = -4,25 m
    // - Pintu Belakang (Pintu 1)= -2,15 m (X = -2,71 s/d -1,59 -> tepat di depan koridor kiri peron & bangku tunggu!)
    // - Roda Belakang           = -0,85 m
    // - Pintu Depan (Pintu 2)   = +1,88 m (X = +1,30 s/d +2,46 -> tepat 100% di depan Jembatan Boarding Disabilitas 90°!)
    // - Roda Depan              = +3,05 m
    // - Ujung Depan             = +4,25 m
    const XC = 0.0;
    const chassis = new THREE.Group();
    bus.add(chassis);

    // 1) Lantai Kabin Koridor Tengah Low-Entry (Level-Boarding Y_world = 0,29 m sejajar ramp halte 0,295 m!) + Tutup Palka Aluminium Tengah (Sesuai Foto 3)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(8.44, 0.09, 2.38), floorMat);
    floor.position.set(XC, 0.185, 0);
    floor.castShadow = true; floor.receiveShadow = true;
    chassis.add(floor);

    // Tutup palka persegi (maintenance hatch) silver di lantai koridor tengah (persis Foto 3!)
    const hatchOuter = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.008, 0.58), inox);
    hatchOuter.position.set(-0.15, 0.234, 0);
    const hatchInner = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.010, 0.50), floorMat);
    hatchInner.position.set(-0.15, 0.235, 0);
    // Ambang kuning anti-selip di Pintu Belakang (X = -2,15) & Pintu Depan Boarding Lebar Ramah Kursi Roda (X = +1,88, lebar bukaan 1,36 m)
    // Tinggi ambang lokal Y = 0,232 m (Y_world = 0,06 + 0,232 = 0,292 m) tepat di bawah ujung bibir ramp halte (Y_world = 0,295 m) sehingga tidak mentok!
    const threshRear  = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.014, 0.20), yellowRailMat);
    threshRear.position.set(-2.15, 0.232, -1.10);
    const threshFront = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.014, 0.20), yellowRailMat);
    threshFront.position.set(1.88, 0.232, -1.10);
    chassis.add(hatchOuter, hatchInner, threshRear, threshFront);

    // 2) Dinding Samping Kanan (Z = +1,19 m — Utuh Penuh dengan Livery Foto 1 & Jendela Panorama)
    const rightBody = new THREE.Mesh(new THREE.PlaneGeometry(8.46, 2.68), liveryRightMat);
    rightBody.position.set(XC, 1.62, 1.205);
    const rightInnerWall = new THREE.Mesh(new THREE.BoxGeometry(8.40, 1.08, 0.04), whiteMat);
    rightInnerWall.position.set(XC, 0.77, 1.17);
    rightInnerWall.castShadow = true;
    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(7.90, 1.18, 0.03), glassMat);
    rightGlass.position.set(XC, 1.92, 1.17);
    chassis.add(rightBody, rightInnerWall, rightGlass);

    // 3) Dinding Samping Kiri / Sisi Halte (Z = -1,19 m — Memiliki 2 Bukaan Pintu Lega: Pintu Belakang X=-2,15 [1,12 m] & Pintu Depan X=+1,88 [1,36 m])
    //    a) Segmen belakang Pintu 1 (X = -4,23 s/d -2,71 -> lebar 1,52 m, pusat X = -3,47)
    const leftRearWall = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.08, 0.05), blueMat);
    leftRearWall.position.set(-3.47, 0.77, -1.18);
    const leftRearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.18, 0.03), glassMat);
    leftRearGlass.position.set(-3.47, 1.92, -1.17);
    const leftRearTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 0.06), blueMat);
    leftRearTop.position.set(-3.47, 2.78, -1.18);
    //    b) Panel livery tengah di antara Pintu Belakang (-1,59) dan Pintu Depan (+1,20) -> lebar 2,79 m, pusat X = -0,195
    const leftMidBody = new THREE.Mesh(new THREE.PlaneGeometry(2.79, 2.68), liveryLeftMat);
    leftMidBody.rotation.y = Math.PI;
    leftMidBody.position.set(-0.195, 1.62, -1.205);
    const leftMidWall = new THREE.Mesh(new THREE.BoxGeometry(2.77, 1.08, 0.04), whiteMat);
    leftMidWall.position.set(-0.195, 0.77, -1.17);
    leftMidWall.castShadow = true;
    const leftMidGlass = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.18, 0.03), glassMat);
    leftMidGlass.position.set(-0.195, 1.92, -1.17);
    //    c) Segmen depan Pintu 2 hingga hidung bus (X = +2,56 s/d +4,23 -> lebar 1,67 m, pusat X = +3,395)
    //       Dengan bukaan Pintu Depan X = +1,20 s/d +2,56 (lebar bersih 1,36 m), ramp halte selebar 1,06 m punya ruang bebas 15 cm di kiri & kanan tanpa mentok daun pintu!
    const leftFrontWall = new THREE.Mesh(new THREE.BoxGeometry(1.67, 1.08, 0.05), whiteMat);
    leftFrontWall.position.set(3.395, 0.77, -1.18);
    const leftFrontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.18, 0.03), glassMat);
    leftFrontGlass.position.set(3.395, 1.92, -1.17);
    const leftFrontTop = new THREE.Mesh(new THREE.BoxGeometry(1.67, 0.36, 0.06), blackMat);
    leftFrontTop.position.set(3.395, 2.78, -1.18);
    //    d) Ambang atas (header) di atas Pintu Belakang (X = -2,15) dan Pintu Depan (X = +1,88) + Layar LED Samping
    const rearDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.36, 0.07), blueMat);
    rearDoorHeader.position.set(-2.15, 2.78, -1.18);
    const frontDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 0.07), blackMat);
    frontDoorHeader.position.set(1.88, 2.78, -1.18);
    const sideLed = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.20), destMat);
    sideLed.rotation.y = Math.PI;
    sideLed.position.set(0.30, 2.78, -1.22);
    chassis.add(
      leftRearWall, leftRearGlass, leftRearTop,
      leftMidBody, leftMidWall, leftMidGlass,
      leftFrontWall, leftFrontGlass, leftFrontTop,
      rearDoorHeader, frontDoorHeader, sideLed
    );

    // 4) Dua Pasang Daun Pintu Lipat/Geser Hitam Berpegangan Kuning Diagonal (Pintu Belakang X=-2,15 & Pintu Depan Lebar X=+1,88!)
    const makeMjtDoorLeaf = (xCenter, leafW, dirDiag) => {
      const leaf = new THREE.Group();
      leaf.position.set(xCenter, 1.40, -1.18);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.32, 0.036), blackMat);
      const pane  = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.10, 1.96, 0.042), doorGlassMat);
      pane.position.y = 0.04;
      [-0.12, 0.08].forEach(dy => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, leafW * 0.92, 8), yellowRailMat);
        rail.rotation.z = dirDiag * 0.65;
        rail.position.set(0, dy, 0.025);
        leaf.add(rail);
      });
      leaf.add(frame, pane);
      return leaf;
    };
    // Pintu Belakang (X = -2,15 m — tepat di depan area tunggu kiri peron halte)
    brtBus.doorL = makeMjtDoorLeaf(-2.42, 0.54,  1);
    brtBus.doorR = makeMjtDoorLeaf(-1.88, 0.54, -1);
    // Pintu Depan Lebar Ramah Kursi Roda (X = +1,88 m, bukaan bersih 1,36 m — daun pintu bergeser penuh ke luar jalur ramp!)
    const fDoorL = makeMjtDoorLeaf(1.54, 0.66,  1);
    const fDoorR = makeMjtDoorLeaf(2.22, 0.66, -1);
    brtBus.frontDoorL = fDoorL;
    brtBus.frontDoorR = fDoorR;
    chassis.add(brtBus.doorL, brtBus.doorR, fDoorL, fDoorR);

    // 5) Fasad Depan (+X = +4,23 m) & Fasad Belakang (-X = -4,23 m)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.66, 2.38), whiteMat);
    frontWall.position.set(4.19, 1.62, 0);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 2.66), frontMaskMat);
    frontFace.rotation.y = Math.PI / 2;
    frontFace.position.set(4.25, 1.62, 0);
    const frontLed = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.24), destMat);
    frontLed.rotation.y = Math.PI / 2;
    frontLed.position.set(4.26, 2.74, 0);
    chassis.add(frontWall, frontFace, frontLed);

    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.66, 2.38), blueMat);
    rearWall.position.set(-4.19, 1.62, 0);
    const rearFace = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 2.66), rearMaskMat);
    rearFace.rotation.y = -Math.PI / 2;
    rearFace.position.set(-4.25, 1.62, 0);
    chassis.add(rearWall, rearFace);

    // 6) Atap Putih-Biru & Unit AC Roof Pod Aerodinamis (Sesuai Foto 1 & 2)
    const roofFront = new THREE.Mesh(new THREE.BoxGeometry(5.40, 0.10, 2.40), whiteMat);
    roofFront.position.set(1.50, 2.98, 0);
    const roofRear  = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.10, 2.40), blueMat);
    roofRear.position.set(-2.72, 2.98, 0);
    const acPodWhite = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.20, 1.48), whiteMat);
    acPodWhite.position.set(0.80, 3.10, 0);
    const acPodBlue  = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 1.42), blueMat);
    acPodBlue.position.set(-0.75, 3.09, 0);
    chassis.add(roofFront, roofRear, acPodWhite, acPodBlue);

    // 7) Spion Tanduk Bus Hitam Melengkung (Twin-Arm Bus Mirrors — Sesuai Foto 1)
    [-1.24, 1.24].forEach(mz => {
      const armTop = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), blackMat);
      armTop.rotation.x = mz < 0 ? 0.55 : -0.55;
      armTop.position.set(4.23, 2.38, mz * 0.96);
      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.18), blackMat);
      mirrorHead.position.set(4.37, 2.08, mz * 1.08);
      chassis.add(armTop, mirrorHead);
    });

    // =========================================================================
    // 8) INTERIOR KABIN LENGKAP SESUAI FOTO 3 (Kursi Menghadap Tengah Biru-Merah,
    //    Tiang Stainless, Handgrip Segitiga Hitam, Stiker 5 Larangan & Tempat Sampah)
    // =========================================================================
    const blueSeatMat = new THREE.MeshStandardMaterial({ map: createMjtSeatPatternTexture(), roughness: 0.45 });
    const redSeatMat  = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const shellMat    = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.30 });
    const strapMat    = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.60 });

    // Plafon dalam & kisi AC memanjang di tengah plafon (Foto 3)
    const innerCeiling = new THREE.Mesh(new THREE.BoxGeometry(8.20, 0.03, 2.26), ceilMat);
    innerCeiling.position.set(XC, 2.86, 0);
    const acVentGrille = new THREE.Mesh(new THREE.BoxGeometry(5.60, 0.02, 0.44), blackMat);
    acVentGrille.position.set(0.05, 2.84, 0);
    chassis.add(innerCeiling, acVentGrille);

    const addLongitudinalBucketSeat = (sx, sideZ, isPriorityRed) => {
      const sg = new THREE.Group();
      const seatZ = sideZ * 0.88;
      sg.position.set(sx, 0.24, seatZ);
      sg.rotation.y = sideZ < 0 ? 0 : Math.PI;
      const uphMat = isPriorityRed ? redSeatMat : blueSeatMat;

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), uphMat);
      cushion.position.set(0, 0.38, 0.04);
      const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.05), shellMat);
      backShell.position.set(0, 0.66, -0.16);
      backShell.rotation.x = -0.08;
      const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.04), uphMat);
      backPad.position.set(0, 0.64, -0.13);
      backPad.rotation.x = -0.08;
      const headRim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 14, 1, false, 0, Math.PI), shellMat);
      headRim.rotation.x = Math.PI / 2 - 0.08;
      headRim.position.set(0, 0.91, -0.18);
      sg.add(cushion, backShell, backPad, headRim);
      chassis.add(sg);
    };

    // Podium dudukan kursi memanjang di sisi kiri (antara kedua pintu: X = -1,45 s/d +1,05) & sisi kanan (X = -3,45 s/d +1,05)
    // Area X = +1,10 s/d +2,56 di bagian depan kabin dikosongkan sebagai Plaza Manuver & Parkir Kursi Roda tepat di depan Pintu Depan (X = +1,88 m) agar akses masuk sangat lega dan tidak mentok!
    const leftSeatBase = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.30, 0.44), darkMat);
    leftSeatBase.position.set(-0.20, 0.39, -0.92);
    const rightSeatBase = new THREE.Mesh(new THREE.BoxGeometry(4.50, 0.30, 0.44), darkMat);
    rightSeatBase.position.set(-1.20, 0.39, 0.92);
    // Marka biru parkir kursi roda & pegangan pengaman di plaza depan kabin (X = +1,88 m, Z = +0,62 m)
    const wcCabinPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.008, 0.86),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.48 })
    );
    wcCabinPad.position.set(1.88, 0.235, 0.56);
    const wcCabinRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.96, 10), yellowRailMat);
    wcCabinRail.rotation.z = Math.PI / 2;
    wcCabinRail.position.set(1.88, 0.88, 1.08);
    chassis.add(leftSeatBase, rightSeatBase, wcCabinPad, wcCabinRail);

    // Deretan Kursi Sisi Kiri (di antara Pintu Belakang X=-1,59 dan Pintu Depan X=+1,20):
    // 3 Kursi Biru Bermotif + 2 Kursi Prioritas Merah (bebas dari bukaan pintu depan X=+1,20..+2,56)
    [-1.18, -0.68, -0.18].forEach(sx => addLongitudinalBucketSeat(sx, -1, false));
    [0.34, 0.82].forEach(sx => addLongitudinalBucketSeat(sx, -1, true));

    // Deretan Kursi Sisi Kanan (Z = +0.88, menghadap ke tengah -Z):
    // 6 Kursi Biru + 2 Kursi Prioritas Merah (berakhir di X = +0,82 m sehingga plaza pintu depan X = +1,20..+2,56 terbuka lebar!)
    [-3.18, -2.68, -2.18, -1.68, -0.95, -0.45].forEach(sx => addLongitudinalBucketSeat(sx, 1, false));
    [0.25, 0.78].forEach(sx => addLongitudinalBucketSeat(sx, 1, true));

    // Tiang Stanchion Vertikal Stainless Steel & Palang Pembatas Kursi (diposisikan di tepi podium kursi agar koridor pintu depan X = +1,20..+2,56 100% bebas hambatan!)
    const polePositions = [
      [-1.48, -0.58], [0.08, -0.58], [1.08, -0.58],
      [-3.45,  0.58], [-1.35, 0.58], [1.08,  0.58], [2.58, 0.58]
    ];
    polePositions.forEach(([px, pz]) => {
      const vPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.52, 10), inox);
      vPole.position.set(px, 1.57, pz);
      const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.54, 8), inox);
      sBar.rotation.x = Math.PI / 2;
      sBar.position.set(px, 0.92, pz + (pz < 0 ? -0.27 : 0.27));
      chassis.add(vPole, sBar);
    });

    // 2 Pipa Handrail Memanjang di Plafon + 16 Handgrip Gantung Segitiga Hitam
    [-0.36, 0.36].forEach(rz => {
      const oRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 6.40, 10), inox);
      oRail.rotation.z = Math.PI / 2;
      oRail.position.set(-0.35, 2.66, rz);
      chassis.add(oRail);

      for (let hx = -3.10; hx <= 2.10; hx += 0.65) {
        const strap = new THREE.Group();
        strap.position.set(hx, 2.58, rz);
        const cord = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.12, 0.008), strapMat);
        const tri  = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 3), strapMat);
        tri.rotation.x = Math.PI / 2;
        tri.position.y = -0.10;
        strap.add(cord, tri);
        chassis.add(strap);
      }
    });

    // Tempat sampah silinder abu-abu kecil di dekat tiang depan kiri & ruang kemudi depan (persis Foto 3!)
    const miniBin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.32, 14),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45 }));
    miniBin.position.set(2.58, 0.47, -0.52);
    const dashConsole = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, 2.20), darkMat);
    dashConsole.position.set(3.88, 0.72, 0);
    chassis.add(miniBin, dashConsole);

    // Stiker 5 Ikon Larangan/Regulasi di Kaca Jendela Kiri & Kanan (Foto 3)
    const ruleBannerMat = new THREE.MeshBasicMaterial({
      map: createMjtWindowRuleBannerTexture(), transparent: true, side: THREE.DoubleSide
    });
    const ruleLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.24), ruleBannerMat);
    ruleLeft.position.set(-0.15, 2.15, -1.14);
    const ruleRight = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.24), ruleBannerMat);
    ruleRight.position.set(-0.15, 2.15, 1.14);
    chassis.add(ruleLeft, ruleRight);

    brtBus.cabinLight = new THREE.PointLight(0xfffbeb, isNightMode ? 1.35 : 0.25, 8.0);
    brtBus.cabinLight.position.set(0.0, 2.65, 0);
    chassis.add(brtBus.cabinLight);

    // 9) Lampu Utama Bulat Ganda (Projector Headlights Foto 1), Lampu Rem & Lampu Sein Kuning
    [-0.88, 0.88].forEach(lz => {
      const hMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0xfffaeb, emissiveIntensity: isNightMode ? 3.8 : 0.6
      });
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16), hMat);
      hl.rotation.z = Math.PI / 2;
      hl.position.set(4.24, 0.76, lz);
      chassis.add(hl);
      brtBus.headLights.push(hMat);

      const tMat = new THREE.MeshStandardMaterial({
        color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.6
      });
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.22), tMat);
      tl.position.set(-4.24, 0.82, lz);
      chassis.add(tl);
      brtBus.tailMats.push(tMat);
    });
    // Lampu sein kuning di pipi depan, samping bodi & belakang (berkedip saat menepi di halte)
    [[4.24, 0.82, -1.04], [0.85, 0.86, -1.21], [-4.24, 0.82, -1.04]].forEach(([tx, ty, tz]) => {
      const turnMat = new THREE.MeshStandardMaterial({
        color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0
      });
      const ind = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), turnMat);
      ind.position.set(tx, ty, tz);
      chassis.add(ind);
      brtBus.turnMats.push(turnMat);
    });

    // Sorot lampu depan bus saat malam (selalu visible agar jumlah lampu konstan)
    const sp = new THREE.SpotLight(0xfffbeb, isNightMode ? 2.6 : 0, 20, Math.PI / 5, 0.6, 1.3);
    sp.position.set(4.26, 0.78, 0);
    sp.target.position.set(14.0, 0.1, 0);
    chassis.add(sp, sp.target);
    brtBus.headSpots.push(sp);

    // 10) Roda Ban & Velg Baja Hitam Pekat dengan Pivot Belok Roda Depan (Ackermann Front Wheel Steering),
    //     8 Baut Velg Krom, Cakram Rem Dalam, Kepet Lumpur (Mudflaps) & Wiper Kaca Depan
    brtBus.chassis = chassis;
    [-0.42, 0.42].forEach(wz => {
      const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.48, 0.022), blackMat);
      wiperArm.position.set(4.26, 1.46, wz);
      wiperArm.rotation.x = 0.25;
      const wiperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.56, 0.018), blackMat);
      wiperBlade.position.set(4.265, 1.54, wz + 0.08);
      chassis.add(wiperArm, wiperBlade);
    });
    // Setir kemudi & siluet pengemudi di ruang kemudi depan kanan (X = +3,65, Z = +0,58)
    const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 10), blackMat);
    steerCol.position.set(3.72, 0.96, 0.58);
    steerCol.rotation.z = -0.55;
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.020, 10, 18), blackMat);
    steerWheel.position.set(3.62, 1.14, 0.58);
    steerWheel.rotation.y = Math.PI / 2;
    steerWheel.rotation.x = 0.55;
    chassis.add(steerCol, steerWheel);

    [-0.85, 3.05].forEach(wx => {
      const isFrontAxle = wx > 0;
      [-1.12, 1.12].forEach(wz => {
        // Group luar untuk belok kiri/kanan (steering sumbu Y pada roda depan)
        const steerPivot = new THREE.Group();
        steerPivot.position.set(wx, 0.44, wz);
        // Group dalam untuk putaran menggelinding roda (rolling sumbu Z)
        const spinGrp = new THREE.Group();

        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 24), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.292, 18), blackRimMat);
        rim.rotation.x = Math.PI / 2;
        const brakeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 16), inox);
        brakeDisc.rotation.x = Math.PI / 2;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.312, 14), blackMat);
        hub.rotation.x = Math.PI / 2;
        const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.065, 0.302), blackRimMat);
        const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.40, 0.302), blackRimMat);
        spinGrp.add(tire, rim, brakeDisc, hub, spoke1, spoke2);

        // 8 Baut roda krom (lug nuts) melingkari hub sehingga putaran dan belokan ban terlihat sangat jelas & detail!
        for (let b = 0; b < 8; b++) {
          const ang = (b / 8) * Math.PI * 2;
          const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.308, 6), inox);
          lug.rotation.x = Math.PI / 2;
          lug.position.set(Math.cos(ang) * 0.155, Math.sin(ang) * 0.155, 0);
          spinGrp.add(lug);
        }

        steerPivot.add(spinGrp);
        chassis.add(steerPivot);
        brtBus.wheels.push(spinGrp);
        if (isFrontAxle) {
          brtBus.frontSteerPivots.push(steerPivot);
        }

        // Kepet lumpur karet (mudflap) di belakang masing-masing roda
        const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.30), tireMat);
        mudflap.position.set(wx - 0.52, 0.36, wz);
        chassis.add(mudflap);
      });
    });

    bus.position.set(brtBus.x, 0.06, brtBus.z);
    bus.visible = false; // Default tersembunyi sampai pengguna menekan tombol Start Simulasi Bus
    parentGroup.add(bus);
    brtBus.group = bus;

    // Interaksi Klik 3D pada Bus: klik bus untuk menahan bus di halte & melihat dekat kedua pintu yang terbuka serta interior kabin MJT!
    targets.push({
      obj: bus,
      fn: () => {
        if (!brtBus.active) return;
        brtBus.x = 0.0;
        brtBus.z = 3.41;
        brtBus.group.rotation.y = 0;
        brtBus.state = 'boarding';
        brtBus.timer = 14.0;
        brtBus.doorOpen = 1;
        targetCamPos.set(0.45, 1.55, 0.85);
        targetLookAt.set(1.20, 1.05, 2.85);
        cameraAnimating = true;
        showToast('Bus Metro Jabar Trans (Koridor K4): Berhenti dengan jarak aman 47 cm dari bibir peron. Ramp disabilitas 0° menumpu presisi di ambang pintu depan.');
      }
    });

    // Jika pengguna menekan "Uji Panggil Bantuan" saat simulasi bus sedang aktif dan bus sedang masa tunggu di ujung jalan, percepat keberangkatan dari ujung jalan (-54 m) tanpa teleport mendadak
    const _origAssist = window.triggerAssistDemo;
    if (typeof _origAssist === 'function') {
      window.triggerAssistDemo = function () {
        _origAssist.apply(this, arguments);
        if (brtBus.active && brtBus.state === 'cooldown') {
          brtBus.timer = 0;
        }
      };
    }
  }

  window.toggleBusSimulation = function (force) {
    const next = typeof force === 'boolean' ? force : !brtBus.active;
    brtBus.active = next;
    if (brtBus.group) {
      brtBus.group.visible = next;
    }
    if (next) {
      brtBus.state = 'approaching';
      brtBus.x = -54.0; // Spawn alami dari ujung paling awal jalan raya 116 m
      brtBus.z = 5.95;
      brtBus.speed = 7.4;
      brtBus.timer = 0;
      brtBus.doorOpen = 0;
      brtBus.steerAngle = 0;
      if (brtBus.group) {
        brtBus.group.rotation.y = 0;
        brtBus.group.position.set(brtBus.x, 0.06, brtBus.z);
      }
      // Pastikan mobil di Lajur 1 tidak berada terlalu dekat dengan ujung masuk jalan (-54 m) saat bus mulai berjalan
      // Hanya mobil yang berada di zona spawn bus (-66 .. -39 m) yang dipindah, dan dipindah ke BELAKANG antrean
      // dengan jarak 14 m antar-mobil (bukan ke satu titik yang sama, yang dulu membuat mobil bertumpuk).
      const lane1 = trafficCars.filter(c => c.dir === 1);
      let tailX = -66.0;
      lane1.forEach(c => { if (c.mesh.position.x < tailX) tailX = c.mesh.position.x; });
      lane1
        .filter(c => c.mesh.position.x >= -66.0 && c.mesh.position.x < -39.0)
        .sort((a, b) => b.mesh.position.x - a.mesh.position.x)
        .forEach(c => {
          tailX = Math.max(-c.limit + 2.0, tailX - 14.0);
          c.mesh.position.x = tailX;
        });
      showToast('Simulasi Bus Metro Jabar Trans DIMULAI: Bus melaju dari ujung jalan menuju halte.');
    } else {
      brtBus.state = 'approaching';
      brtBus.x = -54.0;
      brtBus.z = 5.95;
      brtBus.speed = 0;
      brtBus.timer = 0;
      brtBus.doorOpen = 0;
      brtBus.steerAngle = 0;
      showToast('Simulasi Bus DIHENTIKAN: Pemodelan bus disembunyikan. Tekan kembali tombol setiap saat untuk mendatangkan bus.');
    }
    annSetActive(next);
    if (brtBus.btn) {
      brtBus.btn.classList.toggle('rf-info', next);
      const bTag = brtBus.btn.querySelector('b');
      if (bTag) bTag.textContent = next ? 'Aktif + Pengumuman' : 'Mati';
    }
  };

  function busTick(t, dt) {
    if (!brtBus.group || !brtBus.active) return;
    annFollowBus();
    const STOP_X = 0.0;
    const BAY_Z  = 3.41;
    const LANE_Z = 5.95;

    let moveDx = 0;
    let braking = false;
    let signalOn = false;
    let targetSteer = 0; // Sudut belok ban depan (radian, + = belok kiri ke halte, - = belok kanan keluar teluk)

    // Deteksi jarak kendaraan (mobil & motor) di depan bus pada Lajur 1 serta kepatuhan lampu merah Zebra Cross agar bus tidak pernah menabrak
    let maxAllowedSpeed = checkRedLightSpeedLimit(brtBus.x + 4.25, 1, 8.2, t);
    if (brtBus.state === 'approaching' || brtBus.state === 'braking') {
      const lim = busCrosswalkLimit(brtBus.x, maxAllowedSpeed);
      if (lim < maxAllowedSpeed) { maxAllowedSpeed = lim; if (lim < 1.0) braking = true; }
    }
    if (brtBus.z > 3.65) {
      for (let i = 0; i < trafficCars.length; i++) {
        const c = trafficCars[i];
        if (c.dir !== 1) continue;
        const gap = c.mesh.position.x - brtBus.x;
        if (gap > 0 && gap < 14.5) {
          if (gap < 9.4) {
            maxAllowedSpeed = 0;
            braking = true;
          } else {
            const safeSpd = (c.curSpeed !== undefined ? c.curSpeed : c.speed) * ((gap - 9.0) / 5.5);
            if (safeSpd < maxAllowedSpeed) maxAllowedSpeed = Math.max(0, safeSpd);
          }
        }
      }
      for (let i = 0; i < trafficMotos.length; i++) {
        const m = trafficMotos[i];
        if (m.dir !== 1) continue;
        const gap = m.mesh.position.x - brtBus.x;
        if (gap > 0 && gap < 12.5) {
          if (gap < 7.8) {
            maxAllowedSpeed = 0;
            braking = true;
          } else {
            const safeSpd = (m.curSpeed !== undefined ? m.curSpeed : m.speed) * ((gap - 7.5) / 5.0);
            if (safeSpd < maxAllowedSpeed) maxAllowedSpeed = Math.max(0, safeSpd);
          }
        }
      }
    }

    if (brtBus.state === 'approaching') {
      const distToStop = STOP_X - brtBus.x;
      const desiredSpeed = distToStop < 16 ? Math.max(2.2, 7.4 * (distToStop / 16)) : 7.4;
      brtBus.speed = Math.min(desiredSpeed, maxAllowedSpeed);
      if (maxAllowedSpeed < desiredSpeed * 0.85) braking = true;
      moveDx = brtBus.speed * dt;
      brtBus.x += moveDx;
      if (brtBus.x > -20) {
        const pullIn = Math.min(1, (brtBus.x - (-20)) / 12);
        const targetZ = LANE_Z + (BAY_Z - LANE_Z) * (pullIn * pullIn * (3 - 2 * pullIn));
        const dz = targetZ - brtBus.z;
        brtBus.z = targetZ;
        const pathAngle = Math.atan2(-dz, Math.max(0.01, moveDx));
        brtBus.group.rotation.y = pathAngle * 0.45;
        // Sudut belok ban depan mengikuti kelengkungan lintasan masuk teluk (Ackermann steering hingga ±26°)
        targetSteer = Math.max(-0.46, Math.min(0.46, pathAngle * 1.65));
        signalOn = true;
      } else {
        brtBus.z = LANE_Z;
        brtBus.group.rotation.y = 0;
        targetSteer = 0;
      }
      if (brtBus.x >= -6.5) {
        brtBus.state = 'braking';
      }
    } else if (brtBus.state === 'braking') {
      braking = true;
      signalOn = true;
      const rem = STOP_X - brtBus.x;
      brtBus.speed = Math.min(Math.max(0.45, rem * 1.15), maxAllowedSpeed);
      moveDx = Math.max(0, Math.min(rem, brtBus.speed * dt));
      const prevZ = brtBus.z;
      brtBus.x += moveDx;
      brtBus.z += (BAY_Z - brtBus.z) * Math.min(1, dt * 4);
      const dz = brtBus.z - prevZ;
      const pathAngle = Math.atan2(-dz, Math.max(0.01, moveDx));
      targetSteer = rem > 0.35 ? Math.max(-0.38, Math.min(0.38, pathAngle * 1.35)) : 0;
      brtBus.group.rotation.y *= Math.max(0, 1 - dt * 5);
      if (Math.abs(STOP_X - brtBus.x) < 0.025) {
        brtBus.x = STOP_X;
        brtBus.z = BAY_Z;
        brtBus.speed = 0;
        brtBus.group.rotation.y = 0;
        brtBus.state = 'boarding';
        brtBus.timer = 26.0; // Berhenti 25 dtk: penumpang turun (~7 dtk) lalu naik (~10 dtk) + pengumuman berangkat 8,5 dtk terakhir
      }
    } else if (brtBus.state === 'boarding') {
      braking = true;
      signalOn = true;
      brtBus.speed = 0;
      targetSteer = 0;
      if (!(ann.on && ann.busy && ann.state === 'arrive')) brtBus.timer -= dt;   // timer jalan setelah pengumuman tiba selesai
      // Urutan 1 (Saat Berhenti): Pintu bus terbuka penuh terlebih dahulu (0 -> 1), barulah jembatan ramp turun (90° -> 0°) di assistTick
      brtBus.doorOpen = Math.min(1, brtBus.doorOpen + dt * 1.8);
      if (brtBus.timer <= 0 && !(ann.on && ann.busy)) {   // jangan tutup pintu sebelum pengumuman berangkat selesai
        brtBus.state = 'closing';
        brtBus.timer = 1.0; // jeda singkat setelah pengumuman berangkat selesai sebelum pintu menutup
        if (assist.state !== 'idle') assist.state = 'idle';
      }
    } else if (brtBus.state === 'closing') {
      braking = true;
      signalOn = true;
      targetSteer = -0.18; // Pengemudi mulai memutar setir sedikit ke kanan bersiap keluar teluk halte
      // Urutan 2 (Saat Hendak Berangkat): Tunggu jembatan ramp naik penuh kembali ke 90° (STOW) terlebih dahulu, BARU pintu bus tertutup!
      const rampStowed = !assist.bridge || (assist.bridge.rotation.x <= STOW + 0.04);
      if (rampStowed) {
        brtBus.timer -= dt;
        brtBus.doorOpen = Math.max(0, brtBus.doorOpen - dt * 1.8);
      }
      if (rampStowed && brtBus.timer <= 0 && brtBus.doorOpen <= 0.02) {
        let sideBlocked = false;
        for (let i = 0; i < trafficCars.length; i++) {
          const c = trafficCars[i];
          if (c.dir === 1 && c.mesh.position.x > brtBus.x - 7.0 && c.mesh.position.x < brtBus.x + 7.5) {
            sideBlocked = true;
            break;
          }
        }
        brtBus.doorOpen = 0;
        if (!sideBlocked) {
          brtBus.state = 'departing';
          brtBus.speed = 0.6;
        }
      }
    } else if (brtBus.state === 'departing') {
      signalOn = brtBus.x < STOP_X + 14.0;
      const accelSpeed = Math.min(7.8, brtBus.speed + dt * 2.4);
      brtBus.speed = Math.min(accelSpeed, maxAllowedSpeed);
      if (maxAllowedSpeed < accelSpeed * 0.8) braking = true;
      moveDx = brtBus.speed * dt;
      brtBus.x += moveDx;
      if (brtBus.x > STOP_X + 0.5 && brtBus.x < STOP_X + 16.0) {
        const pullOut = Math.min(1, (brtBus.x - (STOP_X + 0.5)) / 13.0);
        const targetZ = BAY_Z + (LANE_Z - BAY_Z) * (pullOut * pullOut * (3 - 2 * pullOut));
        const dz = targetZ - brtBus.z;
        brtBus.z = targetZ;
        const pathAngle = Math.atan2(-dz, Math.max(0.01, moveDx));
        brtBus.group.rotation.y = pathAngle * 0.45;
        targetSteer = Math.max(-0.46, Math.min(0.46, pathAngle * 1.65));
      } else {
        brtBus.group.rotation.y *= Math.max(0, 1 - dt * 5);
        targetSteer = 0;
      }
      if (brtBus.x > 54.0) {
        brtBus.state = 'cooldown';
        brtBus.timer = 2.0;
      }
    } else if (brtBus.state === 'cooldown') {
      brtBus.timer -= dt;
      if (brtBus.timer <= 0) {
        let entryClear = true;
        for (let i = 0; i < trafficCars.length; i++) {
          const c = trafficCars[i];
          if (c.dir === 1 && c.mesh.position.x > -58.0 && c.mesh.position.x < -41.0) {
            entryClear = false;
            break;
          }
        }
        if (entryClear) {
          brtBus.x = -54.0;
          brtBus.z = LANE_Z;
          brtBus.group.rotation.y = 0;
          brtBus.steerAngle = 0;
          brtBus.state = 'approaching';
        }
      }
    }

    // Haluskan sudut belok ban depan (Ackermann steering geometry: ban sisi dalam belokan membelok 12% lebih tajam)
    brtBus.steerAngle += (targetSteer - brtBus.steerAngle) * Math.min(1, dt * 8.5);
    if (brtBus.frontSteerPivots.length === 2) {
      const s = brtBus.steerAngle;
      brtBus.frontSteerPivots[0].rotation.y = s > 0 ? s * 1.10 : s * 0.92; // Roda depan kiri (-Z)
      brtBus.frontSteerPivots[1].rotation.y = s < 0 ? s * 1.10 : s * 0.92; // Roda depan kanan (+Z)
    }

    // Animasi suspensi udara (Air-Suspension Kneeling saat boarding, pitch pengereman/akselerasi & body roll saat berbelok)
    if (brtBus.chassis) {
      const targetPitch = (brtBus.state === 'braking' && brtBus.speed > 0.3) ? -0.008 : (brtBus.state === 'departing' && brtBus.speed < 4.5) ? 0.006 : 0;
      const targetRoll  = (brtBus.state === 'boarding') ? -0.014 : (-brtBus.steerAngle * 0.032);
      brtBus.pitchAngle += (targetPitch - brtBus.pitchAngle) * Math.min(1, dt * 6.0);
      brtBus.rollAngle  += (targetRoll  - brtBus.rollAngle)  * Math.min(1, dt * 5.0);
      brtBus.chassis.rotation.z = brtBus.pitchAngle;
      brtBus.chassis.rotation.x = brtBus.rollAngle;
    }

    // Terapkan posisi bodi bus, pergeseran daun Pintu Belakang (X=-2,15) & Pintu Depan (X=+1,88), putaran roda, lampu rem & lampu sein
    brtBus.group.position.set(brtBus.x, 0.06, brtBus.z);
    if (brtBus.doorL && brtBus.doorR) {
      brtBus.doorL.position.x = -2.42 - brtBus.doorOpen * 0.50;
      brtBus.doorR.position.x = -1.88 + brtBus.doorOpen * 0.50;
      brtBus.doorL.position.z = -1.18 - brtBus.doorOpen * 0.04;
      brtBus.doorR.position.z = -1.18 - brtBus.doorOpen * 0.04;
    }
    if (brtBus.frontDoorL && brtBus.frontDoorR) {
      brtBus.frontDoorL.position.x = 1.54 - brtBus.doorOpen * 0.66;
      brtBus.frontDoorR.position.x = 2.22 + brtBus.doorOpen * 0.66;
      brtBus.frontDoorL.position.z = -1.18 - brtBus.doorOpen * 0.05;
      brtBus.frontDoorR.position.z = -1.18 - brtBus.doorOpen * 0.05;
    }
    if (moveDx > 0) {
      const dRot = moveDx / 0.46;
      brtBus.wheels.forEach(w => { w.rotation.z -= dRot; });
    }
    brtBus.tailMats.forEach(m => { m.emissiveIntensity = braking ? 2.8 : (isNightMode ? 1.1 : 0.4); });
    const blink = signalOn && (Math.floor(t * 3.6) % 2 === 0);
    brtBus.turnMats.forEach(m => { m.emissiveIntensity = blink ? 3.2 : 0; });
  }

  // ---------- 5d. Lingkungan Kota 3D (.glb): Bangunan, Rumah, 7 Variasi Pohon & Lalu Lintas Mobil ----------
  function buildUrbanEnvironment() {
    const envGroup = new THREE.Group();
    envGroup.name = 'urbanEnvironmentGroup';
    shelterGroup.add(envGroup);

    // Bangun Lampu Jalan PJU Tenaga Surya & Bus BRT Interaktif terlebih dahulu (instan)
    buildStreetLights(envGroup);
    buildBrtBus(envGroup);

    if (typeof THREE.GLTFLoader === 'undefined') return;
    const loader = new THREE.GLTFLoader();
    const cache = new Map();

    function normalizeGlb(rawScene, opt) {
      opt = opt || {};
      const unwanted = [];
      rawScene.traverse(o => {
        if (o.isCamera || o.isLight || /^camera$/i.test(o.name) || /^mesh1650827471$|^group1650827471$/i.test(o.name)) {
          unwanted.push(o);
          return;
        }
        if (o.isMesh) {
          o.castShadow = !opt.noCastShadow;
          o.receiveShadow = true;
          if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach(m => {
              if (m.metalness !== undefined && m.metalness > 0.45 && !m.envMap) {
                m.metalness = 0.25;
                m.roughness = Math.max(0.32, m.roughness || 0.4);
              }
            });
          }
        }
      });
      unwanted.forEach(o => { if (o.parent) o.parent.remove(o); });

      rawScene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rawScene);
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const wrapper = new THREE.Group();
      const inner = new THREE.Group();
      const shifted = new THREE.Group();
      shifted.add(rawScene);
      shifted.position.set(-center.x, -box.min.y, -center.z);
      inner.add(shifted);

      if (opt.alignCarToX && size.z >= size.x) {
        inner.rotation.y = Math.PI / 2;
      }

      // Deteksi otomatis arah stang/kemudi depan pada sepeda & motor (.glb) agar 100% menghadap ke depan (+X)
      if (opt.isTwoWheeler) {
        inner.updateMatrixWorld(true);
        const vPos = new THREE.Vector3();
        const topThresholdY = size.y * 0.70;
        let sumTopX = 0, countTop = 0;
        inner.traverse(m => {
          if (m.isMesh && m.geometry && m.geometry.attributes && m.geometry.attributes.position) {
            const posAttr = m.geometry.attributes.position;
            const step = Math.max(1, Math.floor(posAttr.count / 120));
            for (let k = 0; k < posAttr.count; k += step) {
              vPos.fromBufferAttribute(posAttr, k).applyMatrix4(m.matrixWorld);
              if (vPos.y >= topThresholdY) {
                sumTopX += vPos.x;
                countTop++;
              }
            }
          }
        });
        if (countTop > 0 && (sumTopX / countTop) < -0.005) {
          inner.rotation.y += Math.PI;
        }
      }

      let scale = 1;
      if (opt.targetLength) {
        const horiz = Math.max(size.x, size.z);
        if (horiz > 1e-5) scale = opt.targetLength / horiz;
      } else if (opt.targetHeight) {
        if (size.y > 1e-5) scale = opt.targetHeight / size.y;
      }
      inner.scale.setScalar(scale);
      wrapper.add(inner);

      // Tambahkan siluet pengendara berhelm & lampu depan/belakang pada motor & sepeda yang berjalan agar realistis & hidup
      if (opt.withRider) {
        const isMoto = !!opt.isMoto;
        const riderGrp = new THREE.Group();
        const jacketMat = new THREE.MeshStandardMaterial({ color: opt.jacketColor || (isMoto ? 0x1e293b : 0x0284c7), roughness: 0.65 });
        const pantsMat  = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
        const helmetMat = new THREE.MeshStandardMaterial({ color: opt.helmetColor || (isMoto ? 0xdc2626 : 0xfacc15), roughness: 0.25, metalness: 0.25 });
        const visorMat  = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.12, metalness: 0.85 });

        const hipY = isMoto ? 0.68 : 0.78;
        const hipX = isMoto ? -0.14 : -0.10;
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.28), jacketMat);
        torso.position.set(hipX + 0.06, hipY + 0.24, 0);
        torso.rotation.z = -0.28;
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), helmetMat);
        helmet.position.set(hipX + 0.16, hipY + 0.56, 0);
        const visor = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10, -0.7, 1.4, 0.9, 0.7), visorMat);
        visor.rotation.y = Math.PI / 2;
        visor.position.set(hipX + 0.19, hipY + 0.56, 0);
        riderGrp.add(torso, helmet, visor);

        [-0.13, 0.13].forEach(sz => {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.40, 8), jacketMat);
          arm.position.set(hipX + 0.25, hipY + 0.30, sz * 1.15);
          arm.rotation.z = -1.10;
          const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.36, 8), pantsMat);
          thigh.position.set(hipX + 0.12, hipY - 0.04, sz * 1.12);
          thigh.rotation.z = -1.05;
          const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.36, 8), pantsMat);
          calf.position.set(hipX + 0.20, hipY - 0.28, sz * 1.12);
          calf.rotation.z = 0.25;
          riderGrp.add(arm, thigh, calf);
        });

        if (isMoto) {
          const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffaeb, emissiveIntensity: 1.8 });
          const tlMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.4 });
          const hl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), hlMat);
          hl.position.set(0.82, 0.76, 0);
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.10), tlMat);
          tl.position.set(-0.88, 0.68, 0);
          riderGrp.add(hl, tl);
        }
        wrapper.add(riderGrp);
      }
      return wrapper;
    }

    function loadNormalized(file, opt, cb) {
      const key = file + '|' + (opt.targetHeight || '') + '|' + (opt.targetLength || '') + '|' + (opt.alignCarToX ? 1 : 0) + '|' + (opt.isTwoWheeler ? 1 : 0) + '|' + (opt.withRider ? (opt.jacketColor || 1) : 0);
      if (cache.has(key)) {
        const entry = cache.get(key);
        if (entry.template) cb(entry.template.clone(true));
        else entry.queue.push(cb);
        return;
      }
      const entry = { template: null, queue: [cb] };
      cache.set(key, entry);
      const url = encodeURI('assets/models/' + file);
      loader.load(url, gltf => {
        if (!gltf || !gltf.scene) return;
        entry.template = normalizeGlb(gltf.scene, opt);
        entry.queue.forEach(fn => fn(entry.template.clone(true)));
        entry.queue.length = 0;
      }, undefined, err => {
        console.warn('[refine2] Gagal memuat model GLB:', file, err);
      });
    }

    // 1) 9 Model Bangunan & Rumah (Termasuk 2 Model Baru: Bar by Poly & Building by Kay Lousberg)
    //    Ditempatkan di sepanjang koridor 116 m & menghadap 4 jalan simpang (100% bebas dari badan jalan simpang X=-21 & X=+22!)
    const B_APT   = 'Apartment building by Poly by Google - 01lqee-dZAr.glb';
    const B_BIG   = 'Big Building by Quaternius - AVCS8jUd2l.glb';
    const B_LARGE = 'Big Building by Quaternius - AVCS8jUd2l.glb';
    const B_SKY   = 'Apartment building by Poly by Google - 01lqee-dZAr.glb';
    const B_BAR   = 'Bar by Poly by Google - cr_gfObT2-R.glb';
    const B_KAY   = 'Building by Kay Lousberg - 7lMEpT2ICD.glb';
    const H_POLY  = 'House by Poly by Google - 75V_MLvKMqM.glb';
    const H_Q1    = 'Building by Kay Lousberg - 7lMEpT2ICD.glb';
    const H_Q2    = 'House by Quaternius - RSwoYSLblu.glb';

    const buildingPlacements = [
      // Sisi halte — Blok Barat (X = -54 s/d -29, di sebelah kiri Simpang Barat X=-21)
      { file: B_SKY,   h: 13.8, x: -49.5, y: 0.04, z:  -9.5, ry: 0 },
      { file: B_APT,   h: 11.0, x: -39.5, y: 0.04, z:  -8.6, ry: 0 },
      { file: B_KAY,   h: 10.6, x: -30.0, y: 0.04, z:  -8.4, ry: 0 },
      // Sisi halte — Blok Tengah (X = -14 s/d +15, di antara Simpang Barat X=-21 dan Simpang Timur X=+22)
      // Area tepat di belakang halte (X = -7 .. +7) dijadikan Taman Kota & Plaza Komuter yang asri (tanpa gedung tinggi yang menutupi halte!)
      { file: B_KAY,   h:  9.6, x: -14.2, y: 0.04, z:  -7.6, ry: 0 },
      // Bangunan BAR di Sudut Simpang Timur-Utara (X = +13,4, Z = -7,2) dengan ry = -Math.PI/2:
      // -> Fasad jendela "BAR ->" menghadap langsung ke Jalan Utama (+Z) & Pintu Masuk "BAR" menghadap ke Jalan Simpang Timur (+X)!
      { file: B_BAR,   h:  6.4, x:  13.4, y: 0.04, z:  -7.4, ry: -Math.PI / 2 },
      // Sisi halte — Blok Timur (X = +30 s/d +54, di sebelah kanan Simpang Timur X=+22)
      { file: B_KAY,   h:  7.8, x:  31.0, y: 0.04, z:  -7.6, ry: 0 },
      { file: B_BIG,   h:  9.4, x:  40.5, y: 0.04, z:  -8.5, ry: 0 },
      { file: B_APT,   h: 11.4, x:  50.0, y: 0.04, z:  -9.2, ry: 0 },
      // Infill Sudut Blok Utara: menara podium+setback di kedalaman blok (mengisi sudut yang tadinya kosong)
      { file: B_SKY,   h: 16.2, x: -50.5, y: 0.04, z: -27.5, ry: 0 },
      { file: B_APT,   h: 14.0, x: -40.0, y: 0.04, z: -27.0, ry: 0 },
      { file: B_SKY,   h: 15.4, x:  50.5, y: 0.04, z: -28.0, ry: 0 },
      { file: B_APT,   h: 13.6, x:  39.5, y: 0.04, z: -27.5, ry: 0 },

      // Bangunan & Rumah yang menghadap ke Jalan Simpang Utara (X = -21 dan X = +22, di Z = -18 s/d -38)
      { file: B_LARGE, h:  8.5, x: -30.5, y: 0.04, z: -19.5, ry:  Math.PI / 2 },
      { file: H_Q2,    h:  5.3, x: -30.0, y: 0.04, z: -29.5, ry:  Math.PI / 2 },
      { file: H_POLY,  h:  5.2, x: -12.0, y: 0.04, z: -19.0, ry: -Math.PI / 2 },
      { file: H_Q1,    h:  5.2, x: -12.0, y: 0.04, z: -29.0, ry: -Math.PI / 2 },
      { file: H_Q2,    h:  5.3, x:  12.2, y: 0.04, z: -19.5, ry:  Math.PI / 2 },
      { file: H_POLY,  h:  5.2, x:  12.2, y: 0.04, z: -29.5, ry:  Math.PI / 2 },
      { file: B_LARGE, h:  8.6, x:  31.5, y: 0.04, z: -19.5, ry: -Math.PI / 2 },
      { file: H_Q1,    h:  5.2, x:  31.0, y: 0.04, z: -29.5, ry: -Math.PI / 2 },

      // Seberang jalan (di belakang trotoar seberang Z >= 16,85 m pasca pelebaran jalan, terbagi rapi oleh Simpang Selatan X=-21 & X=+22)
      // Blok Barat-Selatan
      { file: B_APT,   h: 11.2, x: -49.5, y: 0.04, z: 21.7,  ry: Math.PI },
      { file: B_SKY,   h: 14.2, x: -39.5, y: 0.04, z: 22.2,  ry: Math.PI },
      { file: B_KAY,   h:  7.8, x: -30.5, y: 0.04, z: 20.8,  ry: Math.PI },
      // Blok Tengah-Selatan (X = -13,2 s/d +13,0)
      // Bangunan BAR di Sudut Simpang Barat-Selatan (X = -13,0, Z = +20,7) dengan ry = +Math.PI/2:
      // -> Fasad jendela "BAR ->" menghadap langsung ke Jalan Utama (-Z) & Pintu Masuk "BAR" menghadap ke Jalan Simpang Barat (-X)!
      { file: B_BAR,   h:  6.4, x: -13.0, y: 0.04, z: 20.7,  ry:  Math.PI / 2 },
      { file: B_KAY,   h:  8.6, x:  -3.2, y: 0.04, z: 21.4,  ry: Math.PI },
      { file: B_KAY,   h:  9.4, x:   4.5, y: 0.04, z: 21.4,  ry: Math.PI },
      { file: B_APT,   h:  9.8, x:  12.2, y: 0.04, z: 21.6,  ry: Math.PI },
      // Blok Timur-Selatan
      { file: B_LARGE, h:  8.6, x:  31.0, y: 0.04, z: 21.0,  ry: Math.PI },
      { file: B_BIG,   h:  9.4, x:  40.5, y: 0.04, z: 21.6,  ry: Math.PI },
      { file: B_SKY,   h: 13.8, x:  50.0, y: 0.04, z: 22.2,  ry: Math.PI },
      // Infill Sudut Blok Selatan: menara podium+setback di kedalaman blok seberang halte
      { file: B_APT,   h: 14.6, x: -50.5, y: 0.04, z: 38.6,  ry: Math.PI },
      { file: B_SKY,   h: 15.8, x: -40.0, y: 0.04, z: 38.2,  ry: Math.PI },
      { file: B_APT,   h: 14.2, x:  50.5, y: 0.04, z: 38.8,  ry: Math.PI },
      { file: B_SKY,   h: 16.4, x:  40.0, y: 0.04, z: 38.4,  ry: Math.PI },
      // Bangunan & Rumah menghadap Jalan Simpang Selatan (Z = +32 .. +42 m)
      { file: B_APT,   h: 10.8, x: -31.0, y: 0.04, z: 32.2,  ry:  Math.PI / 2 },
      { file: H_Q1,    h:  5.2, x: -30.5, y: 0.04, z: 42.2,  ry:  Math.PI / 2 },
      { file: B_KAY,   h:  7.6, x: -12.0, y: 0.04, z: 32.2,  ry: -Math.PI / 2 },
      { file: H_POLY,  h:  5.0, x:  12.5, y: 0.04, z: 32.2,  ry:  Math.PI / 2 },
      { file: B_BIG,   h:  9.2, x:  31.5, y: 0.04, z: 32.2,  ry: -Math.PI / 2 },
      { file: H_Q2,    h:  5.3, x:  31.0, y: 0.04, z: 42.2,  ry: -Math.PI / 2 },

      // ===== INFILL KEDALAMAN BLOK KOTA PUSAT (menghilangkan pelataran kosong besar) =====
      // Blok Barat-Utara (di belakang ruko Setiabudhi, X = -58 s/d -27)
      { file: B_KAY,   h: 10.0, x: -50.5, y: 0.04, z: -17.5, ry: 0 },
      { file: B_APT,   h: 11.4, x: -40.0, y: 0.04, z: -17.0, ry: 0 },
      // Blok Timur-Utara (X = +27,6 s/d +58)
      { file: B_KAY,   h:  9.6, x:  51.0, y: 0.04, z: -17.0, ry: 0 },
      { file: B_APT,   h: 10.8, x:  41.0, y: 0.04, z: -17.5, ry: 0 },
      // Blok Barat-Selatan (seberang halte, X = -58 s/d -27)
      { file: B_KAY,   h:  9.4, x: -49.5, y: 0.04, z: 30.0,  ry: Math.PI },
      { file: B_BIG,   h: 10.0, x: -39.2, y: 0.04, z: 30.0,  ry: Math.PI },
      { file: B_APT,   h: 12.0, x: -49.0, y: 0.04, z: 49.0,  ry: Math.PI },
      // Blok Tengah-Selatan (tepat di seberang halte, X = -15,5 s/d +16,3)
      { file: B_APT,   h: 11.0, x:   0.0, y: 0.04, z: 31.0,  ry: Math.PI },
      { file: B_KAY,   h:  9.0, x:  -8.0, y: 0.04, z: 44.0,  ry: Math.PI },
      { file: B_BIG,   h: 10.0, x:   1.0, y: 0.04, z: 44.5,  ry: Math.PI },
      { file: B_KAY,   h:  8.8, x:  10.0, y: 0.04, z: 44.0,  ry: Math.PI },
      { file: B_APT,   h: 11.0, x:   3.5, y: 0.04, z: 52.5,  ry: Math.PI },
      // Blok Timur-Selatan (X = +27,6 s/d +58)
      { file: B_BIG,   h: 10.2, x:  42.5, y: 0.04, z: 30.2,  ry: Math.PI },
      { file: B_KAY,   h:  9.0, x:  51.5, y: 0.04, z: 30.0,  ry: Math.PI },
      { file: B_KAY,   h:  9.2, x:  31.5, y: 0.04, z: 52.0,  ry: Math.PI },
      { file: B_APT,   h: 11.6, x:  42.5, y: 0.04, z: 52.5,  ry: Math.PI },
    ];

    // Alas kavling beton & aksen lampu lobi hangat untuk gedung bertingkat/komersial agar menapak kokoh ke tanah
    const bldgApronMat  = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.86 });
    const bldgBorderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.80 });
    buildingPlacements.forEach(bp => {
      const farOut = Math.abs(bp.x) > 46 || Math.abs(bp.z) > 36;
      if (!/^House/i.test(bp.file)) {
        const pg = new THREE.Group();
        pg.position.set(bp.x, 0.055, bp.z);
        pg.rotation.y = bp.ry;
        const w = bp.h > 10 ? 8.4 : 7.4;
        const d = bp.h > 10 ? 7.8 : 6.8;
        const border = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.04, d + 0.36), bldgBorderMat);
        border.receiveShadow = true;
        const apron = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), bldgApronMat);
        apron.position.y = 0.012;
        apron.receiveShadow = true;
        const lobbyGlowMat = new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xfbbf24,
          emissiveIntensity: isNightMode ? 2.1 : 0.04,
          roughness: 0.35,
        });
        const lobbyStrip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.10, 0.14), lobbyGlowMat);
        lobbyStrip.position.set(0, 2.55, d * 0.44);
        urbanNightBulbs.push({ mat: lobbyGlowMat, dayI: 0.04, nightI: 2.1 });
        pg.add(border, apron, lobbyStrip);
        envGroup.add(pg);
      }
      loadNormalized(bp.file, { targetHeight: bp.h, noCastShadow: farOut }, obj => {
        obj.position.set(bp.x, bp.y + 0.02, bp.z);
        obj.rotation.y = bp.ry;
        envGroup.add(obj);
      });
    });

    // 2) 7 Variasi Model Pohon tersebar merata di sepanjang koridor 116 m & jalan simpang (bebas dari badan jalan simpang!)
    const T_ELM   = 'Elm tree by Poly by Google - 68OOL4zL6Co.glb';
    const T_PINE  = 'Pine by Quaternius - Zt62gceKXZ.glb';
    const T_MARC  = 'Tree by Marc Solà - 6Yjt8nIwLsD.glb';
    const T_POLY  = 'Tree by Poly by Google - 6pwiq7hSrHr.glb';
    const T_QUAT  = 'Elm tree by Poly by Google - 68OOL4zL6Co.glb';
    const T_ZSKY1 = 'Tree by Zsky - uxSb2WTPU4.glb';
    const T_ZSKY2 = 'Tree by Zsky - VfZbAkek1r.glb';

    const treePlacements = [
      // Sisi halte (kanan-kiri trotoar, bebas dari mulut Simpang Barat X=-21 & Simpang Timur X=+22)
      { file: T_QUAT,  h: 4.8, x:  -5.6, y: 0.16, z: -2.2,  ry: 0.4 },
      { file: T_PINE,  h: 5.5, x: -14.8, y: 0.16, z: -1.9,  ry: 1.1 },
      { file: T_ZSKY1, h: 4.8, x: -27.8, y: 0.16, z: -1.9,  ry: 2.2 },
      { file: T_ELM,   h: 5.4, x: -35.5, y: 0.16, z: -1.9,  ry: 0.8 },
      { file: T_POLY,  h: 5.0, x: -43.5, y: 0.16, z: -1.9,  ry: 1.7 },
      { file: T_MARC,  h: 4.6, x: -51.5, y: 0.16, z: -1.9,  ry: 2.5 },

      { file: T_MARC,  h: 4.5, x:   7.2, y: 0.16, z: -1.9,  ry: 1.5 },
      { file: T_ZSKY2, h: 4.5, x:  15.2, y: 0.16, z: -1.9,  ry: 2.7 },
      { file: T_POLY,  h: 4.9, x:  28.2, y: 0.16, z: -1.9,  ry: 0.3 },
      { file: T_ELM,   h: 5.4, x:  36.0, y: 0.16, z: -1.9,  ry: 1.2 },
      { file: T_PINE,  h: 5.7, x:  44.0, y: 0.16, z: -1.9,  ry: 2.1 },
      { file: T_QUAT,  h: 4.9, x:  52.0, y: 0.16, z: -1.9,  ry: 0.6 },

      // Pohon taman belakang & tepi Jalan Simpang Utara
      { file: T_PINE,  h: 6.0, x:  -6.8, y: 0.04, z:  -7.5, ry: 0.9 },
      { file: T_ELM,   h: 5.6, x:   6.8, y: 0.04, z:  -7.5, ry: 1.9 },
      { file: T_QUAT,  h: 5.2, x: -15.5, y: 0.04, z: -11.5, ry: 2.5 },
      { file: T_ZSKY1, h: 5.0, x:  16.5, y: 0.04, z: -11.5, ry: 0.6 },
      { file: T_PINE,  h: 5.8, x: -26.8, y: 0.04, z: -12.0, ry: 1.4 },
      { file: T_ELM,   h: 5.6, x:  27.8, y: 0.04, z: -12.0, ry: 2.2 },

      // Deretan pohon peneduh di belakang trotoar seberang jalan (Z = +16,3 m, bebas dari mulut Simpang Selatan!)
      { file: T_PINE,  h: 5.8, x: -52.0, y: 0.04, z: 17.6,  ry: 0.3 },
      { file: T_ELM,   h: 5.4, x: -43.5, y: 0.04, z: 17.5,  ry: 0.5 },
      { file: T_QUAT,  h: 4.8, x: -35.0, y: 0.04, z: 17.5,  ry: 1.7 },
      { file: T_ZSKY2, h: 4.5, x: -27.5, y: 0.04, z: 17.5,  ry: 2.3 },
      { file: T_MARC,  h: 4.6, x: -14.8, y: 0.04, z: 17.5,  ry: 0.2 },
      { file: T_POLY,  h: 4.9, x:  -7.5, y: 0.04, z: 17.5,  ry: 1.2 },
      { file: T_ZSKY1, h: 4.7, x:   0.5, y: 0.04, z: 17.5,  ry: 2.8 },
      { file: T_PINE,  h: 5.6, x:   8.2, y: 0.04, z: 17.6,  ry: 0.7 },
      { file: T_QUAT,  h: 4.9, x:  15.85, y: 0.04, z: 17.5,  ry: 1.4 },
      { file: T_ELM,   h: 5.4, x:  28.0, y: 0.04, z: 17.5,  ry: 1.9 },
      { file: T_ZSKY2, h: 4.7, x:  36.5, y: 0.04, z: 17.5,  ry: 2.4 },
      { file: T_PINE,  h: 5.7, x:  45.5, y: 0.04, z: 17.6,  ry: 0.9 },
    ];

    treePlacements.forEach(tp => {
      const farTree = Math.abs(tp.x) > 44 || Math.abs(tp.z) > 32;
      loadNormalized(tp.file, { targetHeight: tp.h, noCastShadow: farTree }, obj => {
        obj.position.set(tp.x, tp.y, tp.z);
        obj.rotation.y = tp.ry;
        envGroup.add(obj);
      });
    });

    // 3) Armada Mobil Kota 2 Arah — Menerus TANPA SEAM melintasi koridor utama 116 m hingga jalan raya terbuka (X = ±220 m)
    const C_QUAT   = 'Car by Quaternius - Cz6yDaUcM9.glb';
    const C_SUV    = 'SUV by Quaternius - xsMtZhBkxL.glb';
    const C_ROVER  = 'SUV by Quaternius - xsMtZhBkxL.glb';
    const C_POLICE = 'Police Car by Quaternius - BwwnUrWGmV.glb';
    const C_SPORTS = 'Sports Car by Quaternius - 1mkmFkAz5v.glb';
    const C_AE86   = 'Sports Car by Quaternius - 1mkmFkAz5v.glb';
    const C_POLY   = 'Car by Poly by Google - 75h3mi6uHuC.glb';

    // Bayangan kontak lembut (contact blob shadow) khas RenderWare untuk seluruh kendaraan hero
    const heroBlobMat = (function () {
      const [sc, sx] = newCanvas(64, 64);
      const grd = sx.createRadialGradient(32, 32, 3, 32, 32, 31);
      grd.addColorStop(0.0, 'rgba(4, 7, 12, 0.66)');
      grd.addColorStop(0.55, 'rgba(4, 7, 12, 0.34)');
      grd.addColorStop(1.0, 'rgba(4, 7, 12, 0.0)');
      sx.fillStyle = grd;
      sx.fillRect(0, 0, 64, 64);
      return new THREE.MeshBasicMaterial({ map: toTexture(sc), transparent: true, opacity: 0.88, depthWrite: false });
    })();

    function attachHeroContactShadow(obj, w, d, y) {
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(w, d), heroBlobMat);
      blob.rotation.x = -Math.PI * 0.5;
      blob.position.y = typeof y === 'number' ? y : 0.006;
      obj.add(blob);
    }

    function attachHeroVehicleLamps(obj, len, isTwoWheeler) {
      const half = len * 0.46;
      const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: 0.4, roughness: 0.28 });
      const brkMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xff1e1e, emissiveIntensity: 0.25, roughness: 0.45 });
      if (isTwoWheeler) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), hlMat);
        hl.position.set(half * 0.96, 0.72, 0);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, 0.10), brkMat);
        tl.position.set(-half * 0.96, 0.66, 0);
        obj.add(hl, tl);
      } else {
        [-0.62, 0.62].forEach(wz => {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.18), hlMat);
          hl.position.set(half, 0.62, wz);
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.20), brkMat);
          tl.position.set(-half, 0.66, wz);
          obj.add(hl, tl);
        });
      }
      return { hlMat, brkMat };
    }

    // Variasi cat bodi perkotaan (identik dengan palet armada AI open-world) — bukan semua mobil abu-abu
    function applyHeroCarPaint(obj, paintHex) {
      if (!paintHex) return;
      obj.traverse(o => {
        if (!o.isMesh || !o.material) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(m => {
          if (!m || !m.color || m.map) return;
          const tag = (m.name || '') + ' ' + (o.name || '');
          if (/light|lamp|glass|win|tire|wheel|bumper|black|dark|chrome|metal|plate|grill/i.test(tag)) return;
          const hsl = { h: 0, s: 0, l: 0 };
          m.color.getHSL(hsl);
          if (hsl.s > 0.16 && hsl.l > 0.12 && hsl.l < 0.88) m.color.setHex(paintHex);
        });
      });
    }

    const carSpecs = [
      // Lajur 1 Mobil (Z = +7.20 m — terpisah bersih dari sub-lajur motor Z = +5.80 m & teluk bus Z = +3.41 m, melaju -X -> +X: dir = +1)
      { file: C_QUAT,   len: 4.15, x: -200.0, z: 7.20, dir:  1, speed: 6.2, paint: 0xe2e8f0 },
      { file: C_POLY,   len: 4.10, x: -128.0, z: 7.20, dir:  1, speed: 6.2, paint: 0x1d4ed8 },
      { file: C_SUV,    len: 4.40, x:  -76.0, z: 7.20, dir:  1, speed: 6.0, paint: 0x334155 },
      { file: C_QUAT,   len: 4.15, x:  -42.0, z: 7.20, dir:  1, speed: 5.4, paint: null },
      { file: C_SUV,    len: 4.40, x:  -16.0, z: 7.20, dir:  1, speed: 5.4, paint: 0xeab308 },
      { file: C_ROVER,  len: 4.45, x:   12.0, z: 7.20, dir:  1, speed: 5.4, paint: 0x0f766e },
      { file: C_SPORTS, len: 4.15, x:   38.0, z: 7.20, dir:  1, speed: 5.4, paint: 0xb91c1c },
      { file: C_QUAT,   len: 4.15, x:   92.0, z: 7.20, dir:  1, speed: 6.2, paint: 0x7c2d12 },
      { file: C_SUV,    len: 4.40, x:  152.0, z: 7.20, dir:  1, speed: 6.2, paint: 0x475569 },
      { file: C_SPORTS, len: 4.15, x:  208.0, z: 7.20, dir:  1, speed: 6.4, paint: 0x0f766e },

      // Lajur 2 Mobil (Z = +9.65 m — terpisah bersih dari sub-lajur motor Z = +11.10 m, melaju +X -> -X: dir = -1)
      { file: C_POLICE, len: 4.25, x:  210.0, z: 9.65, dir: -1, speed: 6.6, paint: null },
      { file: C_AE86,   len: 4.15, x:  150.0, z: 9.65, dir: -1, speed: 6.4, paint: 0xe2e8f0 },
      { file: C_QUAT,   len: 4.15, x:   96.0, z: 9.65, dir: -1, speed: 6.2, paint: 0x1d4ed8 },
      { file: C_POLICE, len: 4.25, x:   42.0, z: 9.65, dir: -1, speed: 5.8, paint: null },
      { file: C_AE86,   len: 4.15, x:   15.0, z: 9.65, dir: -1, speed: 5.8, paint: 0xb91c1c },
      { file: C_POLY,   len: 4.10, x:  -13.0, z: 9.65, dir: -1, speed: 5.8, paint: 0x0f766e },
      { file: C_QUAT,   len: 4.15, x:  -39.0, z: 9.65, dir: -1, speed: 5.8, paint: 0xeab308 },
      { file: C_SUV,    len: 4.40, x:  -88.0, z: 9.65, dir: -1, speed: 6.2, paint: 0x334155 },
      { file: C_ROVER,  len: 4.45, x: -148.0, z: 9.65, dir: -1, speed: 6.2, paint: 0xe2e8f0 },
      { file: C_POLY,   len: 4.10, x: -206.0, z: 9.65, dir: -1, speed: 6.4, paint: 0x7c2d12 },
    ];

    carSpecs.forEach(cs => {
      loadNormalized(cs.file, { targetLength: cs.len, alignCarToX: true }, obj => {
        obj.position.set(cs.x, 0.062, cs.z);
        obj.rotation.y = (cs.dir === 1 ? 0 : Math.PI) + (cs.flip || 0);
        applyHeroCarPaint(obj, cs.paint);
        attachHeroContactShadow(obj, cs.len * 1.16, 2.30, 0.006);
        const lamps = attachHeroVehicleLamps(obj, cs.len, false);
        envGroup.add(obj);
        trafficCars.push({
          mesh: obj,
          dir: cs.dir,
          speed: cs.speed,
          curSpeed: cs.speed,
          baseZ: cs.z,
          limit: 220.0,
          hlMat: lamps.hlMat,
          brkMat: lamps.brkMat,
        });
      });
    });

    // 4) 4 Model Motor & Vespa (.glb) — Berbaris Rapi di Sub-Lajur Khusus Motor (Z = +4.95 m untuk Lajur 1 & Z = +10.55 m untuk Lajur 2)
    //    Terpisah secara lateral dari lajur mobil (Z = 6.50 & 9.00 m) sehingga 0% bersenggolan dengan mobil maupun sesama motor!
    const M_POLY1  = 'Motorcycle by Poly by Google - cFvmALDjMKw.glb';
    const M_POLY2  = 'Motorcycle by Poly by Google - dse64pqMKAR.glb';
    const M_MIL    = 'Military Motorbike by Zsky - 9SwnIlPjNv.glb';
    const M_VESPA  = 'Vespa by Jasmine Roberts - blGLclvvdEM.glb';

    const motoSpecs = [
      // Sub-Lajur Motor Lajur 1 (Z = +5.80 m, arah -X -> +X) — menerus hingga X = ±220 m
      { file: M_VESPA, len: 1.95, x: -206.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 0.3,  jacket: 0x0284c7, helmet: 0xfacc15 },
      { file: M_POLY1, len: 2.10, x: -152.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 1.1,  jacket: 0x1e293b, helmet: 0xdc2626 },
      { file: M_POLY2, len: 2.05, x:  -98.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 2.2,  jacket: 0x15803d, helmet: 0xf8fafc },
      { file: M_VESPA, len: 1.95, x:  -46.0, z:  5.80, dir:  1, speed: 6.4, weaveAmp: 0.015, phase: 0.0,  jacket: 0x0284c7, helmet: 0xfacc15 },
      { file: M_POLY1, len: 2.10, x:  -20.0, z:  5.80, dir:  1, speed: 6.4, weaveAmp: 0.015, phase: 1.4,  jacket: 0x1e293b, helmet: 0xdc2626 },
      { file: M_POLY2, len: 2.05, x:    6.0, z:  5.80, dir:  1, speed: 6.4, weaveAmp: 0.015, phase: 2.8,  jacket: 0x15803d, helmet: 0xf8fafc },
      { file: M_MIL,   len: 2.15, x:   32.0, z:  5.80, dir:  1, speed: 6.4, weaveAmp: 0.015, phase: 4.1,  jacket: 0x334155, helmet: 0x111827 },
      { file: M_MIL,   len: 2.15, x:   86.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 5.2,  jacket: 0x3f6212, helmet: 0x1e293b },
      { file: M_POLY2, len: 2.05, x:  144.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 3.4,  jacket: 0xb91c1c, helmet: 0xfef08a },
      { file: M_VESPA, len: 1.95, x:  204.0, z:  5.80, dir:  1, speed: 7.2, weaveAmp: 0.015, phase: 2.0,  jacket: 0x0369a1, helmet: 0x1e293b },

      // Sub-Lajur Motor Lajur 2 (Z = +11.10 m, arah +X -> -X) — bebas dari mobil Z = 9.65 m
      { file: M_POLY2, len: 2.05, x:  208.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 0.5,  jacket: 0xb91c1c, helmet: 0x1e293b },
      { file: M_VESPA, len: 1.95, x:  150.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 1.7,  jacket: 0x0369a1, helmet: 0xfef08a },
      { file: M_POLY1, len: 2.10, x:   94.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 3.1,  jacket: 0x111827, helmet: 0xef4444 },
      { file: M_POLY2, len: 2.05, x:   46.0, z: 11.10, dir: -1, speed: 6.6, weaveAmp: 0.025, phase: 0.7,  jacket: 0xb91c1c, helmet: 0x1e293b },
      { file: M_VESPA, len: 1.95, x:   20.0, z: 11.10, dir: -1, speed: 6.6, weaveAmp: 0.025, phase: 2.1,  jacket: 0x0369a1, helmet: 0xfef08a },
      { file: M_POLY1, len: 2.10, x:   -6.0, z: 11.10, dir: -1, speed: 6.6, weaveAmp: 0.025, phase: 3.5,  jacket: 0x111827, helmet: 0xef4444 },
      { file: M_MIL,   len: 2.15, x:  -32.0, z: 11.10, dir: -1, speed: 6.6, weaveAmp: 0.025, phase: 5.0,  jacket: 0x3f6212, helmet: 0x1e293b },
      { file: M_MIL,   len: 2.15, x:  -86.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 4.4,  jacket: 0x334155, helmet: 0x111827 },
      { file: M_POLY1, len: 2.10, x: -144.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 2.6,  jacket: 0x15803d, helmet: 0xf8fafc },
      { file: M_VESPA, len: 1.95, x: -204.0, z: 11.10, dir: -1, speed: 7.4, weaveAmp: 0.025, phase: 1.2,  jacket: 0x0284c7, helmet: 0xfacc15 },
    ];

    motoSpecs.forEach(ms => {
      loadNormalized(ms.file, {
        targetLength: ms.len,
        alignCarToX: true,
        isTwoWheeler: true,
        withRider: true,
        isMoto: true,
        jacketColor: ms.jacket,
        helmetColor: ms.helmet
      }, obj => {
        obj.position.set(ms.x, 0.062, ms.z);
        obj.rotation.y = ms.dir === 1 ? 0 : Math.PI;
        attachHeroContactShadow(obj, ms.len * 1.12, 0.98, 0.004);
        const lamps = attachHeroVehicleLamps(obj, ms.len, true);
        envGroup.add(obj);
        trafficMotos.push({
          mesh: obj,
          dir: ms.dir,
          baseZ: ms.z,
          speed: ms.speed,
          curSpeed: ms.speed,
          weaveAmp: ms.weaveAmp,
          phase: ms.phase,
          limit: 220.0,
          hlMat: lamps.hlMat,
          brkMat: lamps.brkMat
        });
      });
    });

    // 5) 3 Model Sepeda (.glb) — Melaju di Jalur Khusus Sepeda Hijau (Z = 11,65 m arah +X & Z = 12,55 m arah -X) + Terparkir di Rak Sepeda Halte!
    const BK_JEREMY = 'Bicycle by jeremy - axc03j3xKfz.glb';
    const BK_POLY   = 'Bicycle by Poly by Google - 19VoUuA2pcN.glb';
    const BK_MINI   = 'Bike by MiniPoly - DN6DCPopeH.glb';

    const bikeSpecs = [
      // Jalur Sepeda Arah Kiri-ke-Kanan (+X, di Z = 12,85 m) — menerus hingga X = ±220 m
      { file: BK_JEREMY, len: 1.72, x: -178.0, z: 12.85, dir:  1, speed: 4.2, phase: 0.6, jacket: 0x0284c7, helmet: 0xfacc15 },
      { file: BK_MINI,   len: 1.70, x: -112.0, z: 12.85, dir:  1, speed: 4.2, phase: 1.4, jacket: 0xea580c, helmet: 0x1e293b },
      { file: BK_JEREMY, len: 1.72, x:  -38.0, z: 12.85, dir:  1, speed: 3.4, phase: 0.2, jacket: 0x0284c7, helmet: 0xfacc15 },
      { file: BK_POLY,   len: 1.72, x:   -8.0, z: 12.85, dir:  1, speed: 3.6, phase: 1.9, jacket: 0x16a34a, helmet: 0xf8fafc },
      { file: BK_MINI,   len: 1.70, x:   25.0, z: 12.85, dir:  1, speed: 3.5, phase: 3.7, jacket: 0xea580c, helmet: 0x1e293b },
      { file: BK_POLY,   len: 1.72, x:   96.0, z: 12.85, dir:  1, speed: 4.2, phase: 2.4, jacket: 0x2563eb, helmet: 0xfef08a },
      { file: BK_MINI,   len: 1.70, x:  168.0, z: 12.85, dir:  1, speed: 4.2, phase: 4.1, jacket: 0xdc2626, helmet: 0xf8fafc },

      // Jalur Sepeda Arah Kanan-ke-Kiri (-X, di Z = 13,75 m)
      { file: BK_JEREMY, len: 1.72, x:  182.0, z: 13.75, dir: -1, speed: 4.2, phase: 0.9, jacket: 0x0d9488, helmet: 0x1e293b },
      { file: BK_POLY,   len: 1.72, x:  108.0, z: 13.75, dir: -1, speed: 4.2, phase: 2.2, jacket: 0x2563eb, helmet: 0xfef08a },
      { file: BK_POLY,   len: 1.72, x:   40.0, z: 13.75, dir: -1, speed: 3.5, phase: 1.0, jacket: 0x2563eb, helmet: 0xfef08a },
      { file: BK_MINI,   len: 1.70, x:    9.0, z: 13.75, dir: -1, speed: 3.3, phase: 2.6, jacket: 0xdc2626, helmet: 0xf8fafc },
      { file: BK_JEREMY, len: 1.72, x:  -24.0, z: 13.75, dir: -1, speed: 3.6, phase: 4.4, jacket: 0x0d9488, helmet: 0x1e293b },
      { file: BK_MINI,   len: 1.70, x:  -98.0, z: 13.75, dir: -1, speed: 4.2, phase: 3.3, jacket: 0xea580c, helmet: 0x1e293b },
      { file: BK_JEREMY, len: 1.72, x: -172.0, z: 13.75, dir: -1, speed: 4.2, phase: 5.1, jacket: 0x16a34a, helmet: 0xf8fafc },
    ];

    bikeSpecs.forEach(bs => {
      loadNormalized(bs.file, {
        targetLength: bs.len,
        alignCarToX: true,
        isTwoWheeler: true,
        withRider: true,
        isMoto: false,
        jacketColor: bs.jacket,
        helmetColor: bs.helmet
      }, obj => {
        obj.position.set(bs.x, 0.064, bs.z);
        obj.rotation.y = bs.dir === 1 ? 0 : Math.PI;
        attachHeroContactShadow(obj, bs.len * 1.10, 0.62, 0.004);
        envGroup.add(obj);
        trafficBikes.push({
          mesh: obj,
          dir: bs.dir,
          baseZ: bs.z,
          speed: bs.speed,
          phase: bs.phase,
          limit: 220.0
        });
      });
    });

    // 3 Sepeda komuter terparkir rapi di Stasiun Rak Sepeda Halte (X = -12,70 .. -10,30, Z = -1,10 m)
    [
      { file: BK_JEREMY, x: -12.30, z: -1.10, ry:  Math.PI / 2 },
      { file: BK_MINI,   x: -11.50, z: -1.10, ry:  Math.PI / 2 },
      { file: BK_POLY,   x: -10.70, z: -1.10, ry: -Math.PI / 2 },
    ].forEach(pb => {
      loadNormalized(pb.file, { targetLength: 1.68, alignCarToX: true, isTwoWheeler: true, withRider: false }, obj => {
        obj.position.set(pb.x, 0.185, pb.z);
        obj.rotation.y = pb.ry;
        obj.rotation.x = 0.06; // sedikit miring bertumpu pada standar/rak sepeda
        envGroup.add(obj);
      });
    });

    // 6) KENDARAAN BERBELOK DI 4 SIMPANG JALAN (Motor & Mobil yang melaju di jalan utama lalu berbelok 90° halus ke jalan simpang!)
    const makeTurningPath = (pts) => {
      const cp = new THREE.CurvePath();
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), len = d.length();
        if (len < 0.001) continue;
        d.normalize();
        const r = 4.6;
        const st = i === 0 ? 0 : Math.min(r, len * 0.45);
        const en = i === pts.length - 2 ? 0 : Math.min(r, len * 0.45);
        const segStart = a.clone().addScaledVector(d, st);
        const segEnd   = b.clone().addScaledVector(d, -en);
        cp.add(new THREE.LineCurve3(segStart, segEnd));
        if (i < pts.length - 2) {
          const c2 = pts[i + 2], nl = c2.distanceTo(b);
          if (nl >= 0.001) {
            const dn = c2.clone().sub(b).normalize();
            const cornerEnd = b.clone().addScaledVector(dn, Math.min(r, nl * 0.45));
            cp.add(new THREE.QuadraticBezierCurve3(segEnd, b.clone(), cornerEnd));
          }
        }
      }
      return cp;
    };

    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    // 4 Rute Kendaraan Khusus Jalan Simpang Utara & Selatan (Simpang Barat X = -21 m & Simpang Timur X = +22 m):
    // Melaju di dalam koridor jalan simpang dan berputar balik secara mulus di sebelum garis henti STOP (Z = -4,2 m & Z = +18,2 m)
    // sehingga jalan simpang hidup tanpa pernah memotong atau menabrak arus mobil/motor di Jalan Utama!
    const turnRoutes = [
      // Rute 1: Loop Jalan Simpang Barat-Utara (X = -22,65 <-> -19,35, Z = -44,0 .. -4,5 m)
      {
        file: M_VESPA, len: 1.95, isTwoWheeler: true, isMoto: true, speed: 5.6, offset: 0.0, jacket: 0xd97706, helmet: 0x1e293b,
        curve: makeTurningPath([V3(-22.65, 0.062, -44.0), V3(-22.65, 0.062, -4.5), V3(-19.35, 0.062, -4.5), V3(-19.35, 0.062, -44.0), V3(-22.65, 0.062, -44.0)])
      },
      // Rute 2: Loop Jalan Simpang Timur-Utara (X = +20,35 <-> +23,65, Z = -44,0 .. -4,5 m)
      {
        file: M_POLY1, len: 2.08, isTwoWheeler: true, isMoto: true, speed: 5.8, offset: 0.35, jacket: 0x4f46e5, helmet: 0xf8fafc,
        curve: makeTurningPath([V3(20.35, 0.062, -44.0), V3(20.35, 0.062, -4.5), V3(23.65, 0.062, -4.5), V3(23.65, 0.062, -44.0), V3(20.35, 0.062, -44.0)])
      },
      // Rute 3: Loop Jalan Simpang Barat-Selatan (X = -19,35 <-> -22,65, Z = +18,5 .. +50,0 m)
      {
        file: M_POLY2, len: 2.05, isTwoWheeler: true, isMoto: true, speed: 5.6, offset: 0.20, jacket: 0x059669, helmet: 0xfacc15,
        curve: makeTurningPath([V3(-19.35, 0.062, 50.0), V3(-19.35, 0.062, 18.5), V3(-22.65, 0.062, 18.5), V3(-22.65, 0.062, 50.0), V3(-19.35, 0.062, 50.0)])
      },
      // Rute 4: Loop Jalan Simpang Timur-Selatan (X = +23,65 <-> +20,35, Z = +18,5 .. +50,0 m)
      {
        file: M_MIL, len: 2.12, isTwoWheeler: true, isMoto: true, speed: 5.8, offset: 0.60, jacket: 0x1e293b, helmet: 0xef4444,
        curve: makeTurningPath([V3(23.65, 0.062, 50.0), V3(23.65, 0.062, 18.5), V3(20.35, 0.062, 18.5), V3(20.35, 0.062, 50.0), V3(23.65, 0.062, 50.0)])
      },
    ];

    turnRoutes.forEach(tr => {
      loadNormalized(tr.file, {
        targetLength: tr.len,
        alignCarToX: true,
        isTwoWheeler: tr.isTwoWheeler,
        withRider: true,
        isMoto: tr.isMoto,
        jacketColor: tr.jacket,
        helmetColor: tr.helmet
      }, obj => {
        envGroup.add(obj);
        turningVehicles.push({
          mesh: obj,
          curve: tr.curve,
          totalLen: tr.curve.getLength(),
          dist: tr.offset * tr.curve.getLength(),
          speed: tr.speed,
          prevYaw: 0
        });
      });
    });

    // 7) LAMPU LALU LINTAS MENYALA (Traffic Light by Quaternius) + RAMBU JALAN (Stop Sign, Bike Warning Sign, Traffic Barrier, Light Pole & Streetlight)
    const TL_FILE   = 'Traffic Light by Quaternius - lg9AKWejnF.glb';
    const SIGN_STOP = 'Stop sign by Poly by Google - 60GyU9CdZ9r.glb';
    const SIGN_BIKE = 'Bike Warning Road Sign by artdelart - iz5wZmmVPQ.glb';
    const BARR_FILE = 'Traffic Barrier by Quaternius - cM3aJPU9NS.glb';
    const LPOLE_Z   = 'Light Pole by Zsky - UxE1NF0xrq.glb';
    const SLIGHT_Q  = 'Streetlight by Quaternius - Bq1Qj4DAre.glb';

    const sigGlowTex = glowTexture();
    // 6 Unit Lampu Lalu Lintas (di Zebra Cross Halte, Simpang Barat & Simpang Timur) lengkap dengan 3 Lensa LED Menyala (Merah, Kuning, Hijau)
    const tlPlacements = [
      { x:  -8.4, z:  1.45, ry:  Math.PI / 2, phase: 0 }, // Zebra Cross Halte (menghadap Lajur 1 dari kiri)
      { x:  -4.4, z: 14.45, ry: -Math.PI / 2, phase: 0 }, // Zebra Cross Halte (menghadap Lajur 2 dari kanan)
      { x: -24.8, z:  1.45, ry:  Math.PI / 2, phase: 1 }, // Simpang Barat (sisi halte)
      { x: -17.2, z: 14.45, ry: -Math.PI / 2, phase: 1 }, // Simpang Barat (sisi seberang)
      { x:  18.2, z:  1.45, ry:  Math.PI / 2, phase: 0 }, // Simpang Timur (sisi halte)
      { x:  25.8, z: 14.45, ry: -Math.PI / 2, phase: 0 }, // Simpang Timur (sisi seberang)
    ];

    tlPlacements.forEach(tl => {
      loadNormalized(TL_FILE, { targetHeight: 4.85 }, obj => {
        obj.position.set(tl.x, 0.16, tl.z);
        obj.rotation.y = tl.ry;

        // Tambahkan modul 3 lampu sinyal LED menyala (Merah, Kuning, Hijau) + Halo Bercahaya pada kepala tiang Traffic Light
        const headBox = new THREE.Group();
        headBox.position.set(-1.35, 4.18, 0.08);
        const housing = new THREE.Mesh(
          new THREE.BoxGeometry(0.30, 0.84, 0.22),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.5 })
        );
        headBox.add(housing);

        const mkLamp = (ly, colHex) => {
          const mat = new THREE.MeshStandardMaterial({
            color: 0x1f2937,
            emissive: colHex,
            emissiveIntensity: 0.05,
            roughness: 0.2
          });
          // Dua sisi lensa (+Z dan -Z lokal) agar terlihat menyala terang dari kedua sudut pandang kamera
          [-0.115, 0.115].forEach(lz => {
            const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 16), mat);
            lens.rotation.x = Math.PI / 2;
            lens.position.set(0, ly, lz);
            headBox.add(lens);
          });
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: sigGlowTex,
            color: colHex,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          }));
          halo.position.set(0, ly, 0.16);
          halo.scale.setScalar(0.85);
          headBox.add(halo);
          return { mat, halo };
        };

        const redL    = mkLamp( 0.25, 0xff1e1e);
        const yellowL = mkLamp( 0.00, 0xfacc15);
        const greenL  = mkLamp(-0.25, 0x22c55e);

        obj.add(headBox);
        envGroup.add(obj);
        trafficLightUnits.push({ red: redL, yellow: yellowL, green: greenL, phase: tl.phase });
      });
    });

    // Rambu STOP (.glb) di 4 Mulut Jalan Simpang Utara & Selatan
    [
      { x: -17.2, z: -2.6,  ry: 0 },
      { x: -24.8, z: 18.1,  ry: Math.PI },
      { x:  25.8, z: -2.6,  ry: 0 },
      { x:  18.2, z: 18.1,  ry: Math.PI },
    ].forEach(sp => {
      loadNormalized(SIGN_STOP, { targetHeight: 2.35 }, obj => {
        obj.position.set(sp.x, 0.16, sp.z);
        obj.rotation.y = sp.ry;
        envGroup.add(obj);
      });
    });

    // Rambu Peringatan Jalur Sepeda (.glb) di tepi Jalur Khusus Sepeda Hijau
    [
      { x: -26.2, z: 14.38, ry:  Math.PI / 2 },
      { x:  -9.0, z: 14.38, ry:  Math.PI / 2 },
      { x:  17.2, z: 14.38, ry: -Math.PI / 2 },
      { x:  27.2, z: 14.38, ry: -Math.PI / 2 },
    ].forEach(bs => {
      loadNormalized(SIGN_BIKE, { targetHeight: 2.30 }, obj => {
        obj.position.set(bs.x, 0.16, bs.z);
        obj.rotation.y = bs.ry;
        envGroup.add(obj);
      });
    });

    // Barikade Pengaman Jalan (Traffic Barrier .glb) di ujung pulau pengaman jalur sepeda & mulut simpang
    [
      { x: -53.5, z: 12.38, ry: 0 },
      { x:  53.5, z: 12.38, ry: 0 },
      { x: -25.2, z: -2.35, ry: Math.PI / 4 },
      { x:  26.2, z: -2.35, ry: -Math.PI / 4 },
    ].forEach(tb => {
      loadNormalized(BARR_FILE, { targetHeight: 0.95 }, obj => {
        obj.position.set(tb.x, 0.06, tb.z);
        obj.rotation.y = tb.ry;
        envGroup.add(obj);
      });
    });

    // Lampu Jalan Tambahan (.glb: Streetlight by Quaternius & Light Pole by Zsky) di sepanjang 4 Jalan Simpang & Taman Kota
    [
      { file: SLIGHT_Q, h: 5.2, x: -24.8, z: -12.0, ry:  Math.PI / 2 },
      { file: LPOLE_Z,  h: 5.4, x: -17.2, z: -24.0, ry: -Math.PI / 2 },
      { file: SLIGHT_Q, h: 5.2, x:  18.2, z: -12.0, ry:  Math.PI / 2 },
      { file: LPOLE_Z,  h: 5.4, x:  25.8, z: -24.0, ry: -Math.PI / 2 },
      { file: SLIGHT_Q, h: 5.2, x: -24.8, z:  24.0, ry:  Math.PI / 2 },
      { file: LPOLE_Z,  h: 5.4, x: -17.2, z:  36.0, ry: -Math.PI / 2 },
      { file: SLIGHT_Q, h: 5.2, x:  18.2, z:  24.0, ry:  Math.PI / 2 },
      { file: LPOLE_Z,  h: 5.4, x:  25.8, z:  36.0, ry: -Math.PI / 2 },
    ].forEach(lp => {
      loadNormalized(lp.file, { targetHeight: lp.h, noCastShadow: true }, obj => {
        obj.position.set(lp.x, 0.16, lp.z);
        obj.rotation.y = lp.ry;
        const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xffdf8e, emissiveIntensity: isNightMode ? 3.0 : 0.05 });
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: sigGlowTex, color: 0xffe090, transparent: true, opacity: isNightMode ? 0.72 : 0, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        halo.position.set(0, lp.h - 0.35, 0.45);
        halo.scale.setScalar(1.9);
        obj.add(halo);
        envGroup.add(obj);
        streetLightUnits.push({ bulbMat, halo, ptLight: null });
      });
    });

    // 7b) JARINGAN TIANG LISTRIK REAL-LIFE (Telephone pole .glb & Transmission Tower .glb) + JALUR KABEL LISTRIK UDARA CATENARY 3D
    const TPOLE_FILE  = 'Telephone pole by Poly by Google - 7YIloiV4cAt.glb';
    const TTOWER_FILE = 'Transmission Tower by iPoly3D - U2UQoR0jlR.glb';
    const powerGridGroup = new THREE.Group();
    powerGridGroup.name = 'urbanPowerGrid';
    envGroup.add(powerGridGroup);

    const hvCableMat   = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
    const distCableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.45 });
    const dropCableMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.30 });

    // Helper pembuat kabel udara melengkung alami (catenary parabola gravitasi) antara dua titik 3D
    function addOverheadCable(pA, pB, sag, radius, mat) {
      const mid1 = new THREE.Vector3().lerpVectors(pA, pB, 0.25);
      const mid2 = new THREE.Vector3().lerpVectors(pA, pB, 0.50);
      const mid3 = new THREE.Vector3().lerpVectors(pA, pB, 0.75);
      mid1.y -= sag * 0.75;
      mid2.y -= sag;
      mid3.y -= sag * 0.75;
      const curve = new THREE.CatmullRomCurve3([pA, mid1, mid2, mid3, pB]);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius || 0.018, 6, false), mat || distCableMat);
      powerGridGroup.add(mesh);
      return mesh;
    }

    // Helper penghubung 3 kawat fase (R-S-T) + 1 kawat netral di antara deretan koordinat tiang listrik
    function connectPoleLine(nodes, yTop, yLow, sagBase, zSpread) {
      if (!SHOW_DIST_POLES) return;
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i], b = nodes[i + 1];
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        const sag = Math.min(1.15, Math.max(0.22, sagBase * (span / 14.0)));
        // 3 kawat fase atas pada crossbar (offset lateral -zSpread, 0, +zSpread)
        [-zSpread, 0, zSpread].forEach(dz => {
          addOverheadCable(
            new THREE.Vector3(a.x, yTop, a.z + dz),
            new THREE.Vector3(b.x, yTop, b.z + dz),
            sag, 0.017, distCableMat
          );
        });
        // 1 kawat netral/telekomunikasi di bawah crossbar
        addOverheadCable(
          new THREE.Vector3(a.x, yLow, a.z),
          new THREE.Vector3(b.x, yLow, b.z),
          sag * 1.12, 0.014, dropCableMat
        );
      }
    }

    // Model Telephone pole by Poly by Google berisi sepasang tiang kayu berjarak 6,87 m (skala tinggi 7,8 m).
    // Saat diputar ry = Math.PI / 2, kedua tiang dalam 1 model membentang sejajar jalan raya di (x - 3,47 m) dan (x + 3,40 m).
    const SHOW_DIST_POLES = false; // tiang listrik distribusi dihapus (mengganggu tata kota)
    const northPoleCenters = SHOW_DIST_POLES ? [-31.5, 31.5] : [];
    const southPoleCenters = SHOW_DIST_POLES ? [-31.5, 31.5] : [];
    const Z_POLE_NORTH = -2.42; // Di belakang garis trotoar utara & halte agar tidak menghalangi atap PLTS maupun jalan simpang
    const Z_POLE_SOUTH = 16.18; // Di belakang trotoar selatan seberang jalan

    northPoleCenters.forEach(px => {
      loadNormalized(TPOLE_FILE, { targetHeight: 7.80, noCastShadow: true }, obj => {
        obj.position.set(px, 0.08, Z_POLE_NORTH);
        obj.rotation.y = Math.PI / 2;
        powerGridGroup.add(obj);
      });
    });

    southPoleCenters.forEach(px => {
      loadNormalized(TPOLE_FILE, { targetHeight: 7.80, noCastShadow: true }, obj => {
        obj.position.set(px, 0.08, Z_POLE_SOUTH);
        obj.rotation.y = Math.PI / 2;
        powerGridGroup.add(obj);
      });
    });

    // Tiang listrik cabang menuju koridor jalan simpang utara & selatan (orientasi ry = 0 membentang sepanjang sumbu Z)
    const crossStreetPoles = [
      { x: -25.4, z: -21.0, ry: 0 },
      { x:  26.4, z: -21.0, ry: 0 },
      { x: -25.4, z:  26.5, ry: 0 },
      { x:  26.4, z:  26.5, ry: 0 },
    ];
    (SHOW_DIST_POLES ? crossStreetPoles : []).forEach(cp => {
      loadNormalized(TPOLE_FILE, { targetHeight: 7.80, noCastShadow: true }, obj => {
        obj.position.set(cp.x, 0.08, cp.z);
        obj.rotation.y = cp.ry;
        powerGridGroup.add(obj);
      });
    });

    // Bentangkan jalur kabel distribusi utama menerus dari ujung barat (X = -48,5 m) hingga ujung timur (X = +48,4 m)
    const northWireNodes = [];
    northPoleCenters.forEach(cx => {
      northWireNodes.push({ x: cx - 3.45, z: Z_POLE_NORTH });
      northWireNodes.push({ x: cx + 3.40, z: Z_POLE_NORTH });
    });
    connectPoleLine(northWireNodes, 7.05, 6.28, 0.42, 0.34);

    const southWireNodes = [];
    southPoleCenters.forEach(cx => {
      southWireNodes.push({ x: cx - 3.45, z: Z_POLE_SOUTH });
      southWireNodes.push({ x: cx + 3.40, z: Z_POLE_SOUTH });
    });
    connectPoleLine(southWireNodes, 7.05, 6.28, 0.42, 0.34);

    // Jalur kabel cabang simpang barat & simpang timur (utara & selatan)
    connectPoleLine([
      { x: -28.1, z: Z_POLE_NORTH },
      { x: -25.4, z: -17.4 },
      { x: -25.4, z: -24.6 },
    ], 7.02, 6.25, 0.36, 0.25);

    connectPoleLine([
      { x: 28.1, z: Z_POLE_NORTH },
      { x: 26.4, z: -17.4 },
      { x: 26.4, z: -24.6 },
    ], 7.02, 6.25, 0.36, 0.25);

    connectPoleLine([
      { x: -28.1, z: Z_POLE_SOUTH },
      { x: -25.4, z: 23.1 },
      { x: -25.4, z: 29.9 },
    ], 7.02, 6.25, 0.36, 0.25);

    connectPoleLine([
      { x: 28.1, z: Z_POLE_SOUTH },
      { x: 26.4, z: 23.1 },
      { x: 26.4, z: 29.9 },
    ], 7.02, 6.25, 0.36, 0.25);

    // Kabel Sambungan Rumah (SR) dari tiang listrik menuju atap bangunan/rumah warga di sekitar jalan
    [
      { from: [-34.9, 6.45, Z_POLE_NORTH], to: [-36.0, 5.20, -10.5] },
      { from: [ 34.9, 6.45, Z_POLE_NORTH], to: [ 35.5, 5.40, -10.8] },
      { from: [-34.9, 6.45, Z_POLE_SOUTH], to: [-35.5, 5.30,  22.5] },
      { from: [ 34.9, 6.45, Z_POLE_SOUTH], to: [ 35.2, 5.35,  22.6] },
    ].filter(() => SHOW_DIST_POLES).forEach(sr => {
      addOverheadCable(
        new THREE.Vector3(sr.from[0], sr.from[1], sr.from[2]),
        new THREE.Vector3(sr.to[0], sr.to[1], sr.to[2]),
        0.38, 0.012, dropCableMat
      );
    });

    // 3 Menara Transmisi Tegangan Tinggi SUTET (Transmission Tower .glb) dihapus agar tata kota bersih
    const sutetXs = SHOW_DIST_POLES ? [-42.0, 0.0, 42.0] : [];
    const Z_SUTET = -37.5;
    sutetXs.forEach(tx => {
      loadNormalized(TTOWER_FILE, { targetHeight: 16.5, noCastShadow: true }, obj => {
        obj.position.set(tx, 0.0, Z_SUTET);
        powerGridGroup.add(obj);
      });
    });
    for (let i = 0; i < sutetXs.length - 1; i++) {
      const x1 = sutetXs[i], x2 = sutetXs[i + 1];
      // Crossarm atas & bawah pada menara SUTET
      [
        { y: 14.2, dz: -1.15, sag: 1.45 },
        { y: 14.2, dz:  1.15, sag: 1.45 },
        { y: 11.4, dz: -1.65, sag: 1.60 },
        { y: 11.4, dz:  1.65, sag: 1.60 },
        { y: 16.3, dz:  0.00, sag: 1.15 }, // kawat tanah puncak (GSW)
      ].forEach(arm => {
        addOverheadCable(
          new THREE.Vector3(x1, arm.y, Z_SUTET + arm.dz),
          new THREE.Vector3(x2, arm.y, Z_SUTET + arm.dz),
          arm.sag, 0.024, hvCableMat
        );
      });
    }

    // 8) SIMULASI PENUMPANG HALTE INTERAKTIF (TERMASUK PENUMPANG DISABILITAS KURSI RODA!) & KEHIDUPAN WARGA KOTA KECIL (.glb Beranimasi Rigged + Crowd)
    const CHAR_MAN    = 'Man by Quaternius - HMnuH5geEG.glb';
    const CHAR_WOMAN  = 'Woman Casual by Quaternius - jpKRgGDxhk.glb';
    const CHAR_HOODIE = 'Hoodie Character by Quaternius - gKLBoRsyKe.glb';
    const CHAR_PUNK   = 'Punk by Quaternius - BTALZymknF.glb';
    const WC_GLB_FILE = 'Wheelchair by Poly by Google - 0gb5yuNcwbg.glb';

    // Helper ganti klip animasi secara halus (tanpa patah) pada karakter SkinnedMesh
    function playCharacterClip(actor, regex) {
      if (!actor || !actor.mixer || !actor.clips || !actor.clips.length) return;
      const key = regex ? regex.toString() : 'default';
      if (actor.currentClipKey === key) return;
      let clip = actor.clips.find(a => regex && regex.test(a.name));
      if (!clip) clip = actor.clips.find(a => /idle|stand/i.test(a.name)) || actor.clips[0];
      if (!clip) return;
      actor.currentClipKey = key;
      actor.mixer.stopAllAction();
      const act = actor.mixer.clipAction(clip);
      act.reset();
      act.play();
    }

    function spawnAnimatedPerson(spec, onReady) {
      const url = encodeURI('assets/models/' + spec.file);
      loader.load(url, gltf => {
        if (!gltf || !gltf.scene) return;
        const root = gltf.scene;
        root.traverse(o => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            o.frustumCulled = false; // Penting untuk SkinnedMesh agar tidak ter-cull saat berjalan/naik bus
          }
        });
        const scale = (spec.targetH || 1.70) / (spec.nativeH || 1.87);
        root.scale.setScalar(scale);
        root.position.set(spec.x, spec.y, spec.z);
        root.rotation.y = spec.ry || 0;
        (spec.parent || envGroup).add(root);

        const clips = gltf.animations || [];
        let mixer = null;
        if (clips.length > 0) {
          mixer = new THREE.AnimationMixer(root);
        }
        const actor = {
          mesh: root,
          mixer,
          clips,
          currentClipKey: '',
          walk: spec.walk || null,
          orbit: spec.orbit || null,
          crosswalk: spec.crosswalk || null,
          activityCycle: spec.activityCycle || null,
          actTimer: spec.timeOffset || 0
        };
        if (mixer) {
          playCharacterClip(actor, spec.anim || /Idle/i);
          if (spec.timeOffset) mixer.update(spec.timeOffset);
        }
        charActors.push(actor);
        if (typeof onReady === 'function') onReady(actor);
      }, undefined, err => {
        console.warn('[refine2] Gagal memuat karakter GLB:', spec.file, err);
      });
    }

    // a-0) SIMULASI PENUMPANG DISABILITAS PENGGUNA KURSI RODA (Wheelchair by Poly by Google .glb + Karakter Duduk Proporsional):
    //      - Menunggu di Zona Khusus Kursi Roda Biru (X = +1,96 m, Z = -0,82 m) tepat di depan bumper karet & sandaran biru halte tanpa saling menembus.
    //      - Posisi duduk karakter di dalam kursi roda disesuaikan presisi pada koordinat bantalan jok kursi roda (y = +0,13 m, z = -0,16 m, rx = -0,06)
    //        sehingga paha & pinggul duduk pas di atas kanvas jok hitam (Y = 0,49 m), punggung bersandar pada backrest kursi roda (Z = -0,31 m),
    //        dan telapak kaki bertumpu di atas footrest kursi roda (tidak menembus lantai peron).
    //      - Pintu Depan Bus & Jembatan Ramp 0° (X = +1,88 m) dikhususkan bagi pengguna kursi roda (jalur lurus 100% kosong tanpa ada orang berdiri di depannya!),
    //        sedangkan ke-4 penumpang pejalan kaki naik secara tertib melalui Pintu Belakang Bus (X = -2,15 m).
    const wcSpec = {
      isWheelchairUser: true,
      waitX: 1.96, waitY: 0.185, waitZ: -0.82, waitRy: 0,
      waitAnim: /Man_Sitting|Sitting/i,
      boardWaypoints: [
        { x: 1.88, y: 0.185, z: 0.92 },  // Pangkal tanjakan ramp internal di antara kedua handrail
        { x: 1.88, y: 0.295, z: 1.62 },  // Puncak dek tunggu boarding (Y = 0,295 m)
        { x: 1.88, y: 0.295, z: 2.38 },  // Melintasi Jembatan Ramp Lipat 0° masuk ambang pintu depan bus
      ],
      returnWaypoints: [
        { x: 6.35, y: 0.038, z: -0.40 }, // Plaza bawah ramp disabilitas kanan (trotoar)
        { x: 5.65, y: 0.038, z: -0.40 }, // Kaki tanjakan ramp beton 1:12 di antara handrail
        { x: 3.62, y: 0.185, z: -0.40 }, // Puncak bordes ramp beton 1:12 di lantai peron halte
        { x: 1.96, y: 0.185, z: -0.40 }, // Koridor depan ruang tunggu disabilitas
        { x: 1.96, y: 0.185, z: -0.82 }, // Kembali parkir tepat di marka biru khusus kursi roda
      ],
      cabinX: 1.88, cabinZ: 0.42, cabinRy: Math.PI, cabinAnim: /Man_Sitting|Sitting/i,
      boardDelay: 0.0
    };

    const wcUserGroup = new THREE.Group();
    wcUserRef = wcUserGroup;
    wcUserGroup.name = 'disabilityWheelchairUser';
    wcUserGroup.position.set(wcSpec.waitX, wcSpec.waitY, wcSpec.waitZ);
    wcUserGroup.rotation.y = wcSpec.waitRy;
    envGroup.add(wcUserGroup);

    // Kursi roda + pengguna dibuat sendiri (prosedural) agar proporsional, tanpa file .glb.
    // Arah depan = +Z lokal. Dudukan di y = 0,47 m.
    (function buildProceduralWheelchairUser() {
      const mFrame = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
      const mTire  = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.85 });
      const mSeat  = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
      const mSkin  = new THREE.MeshStandardMaterial({ color: 0xe0ac86, roughness: 0.7 });
      const mShirt = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.7 });
      const mPants = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
      const mShoe  = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
      const mHair  = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9 });
      const add = (geo, mat, x, y, z, parent) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
        (parent || wcUserGroup).add(m); return m;
      };
      const rotX = (m, a) => { m.rotation.x = a; return m; };

      // Roda besar belakang (ban + pelek + hand-rim + jari-jari) pada poros sumbu X
      const wheels = [];
      [-0.30, 0.30].forEach(sx => {
        const w = new THREE.Group(); w.position.set(sx, 0.30, -0.06);
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 10, 28), mTire); tire.rotation.y = Math.PI / 2;
        const rim  = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.008, 6, 24), mFrame); rim.rotation.y = Math.PI / 2;
        rim.position.x = sx > 0 ? 0.035 : -0.035;
        w.add(tire, rim);
        for (let k = 0; k < 6; k++) {
          const sp = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.52, 0.006), mFrame);
          sp.rotation.x = (k / 6) * Math.PI; w.add(sp);
        }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), mFrame); hub.rotation.z = Math.PI / 2; w.add(hub);
        wcUserGroup.add(w); wheels.push(w);
      });
      // Roda kecil depan (caster) + garpu
      [-0.22, 0.22].forEach(sx => {
        const c = new THREE.Group(); c.position.set(sx, 0.075, 0.36);
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14), mTire); t.rotation.z = Math.PI / 2;
        c.add(t); wcUserGroup.add(c); wheels.push(c);
        add(new THREE.BoxGeometry(0.014, 0.12, 0.014), mFrame, sx, 0.15, 0.36);
      });
      // Rangka: dudukan, sandaran, sandaran lengan, gagang dorong, footrest
      add(new THREE.BoxGeometry(0.46, 0.05, 0.44), mSeat, 0, 0.47, 0.02);
      add(new THREE.BoxGeometry(0.46, 0.40, 0.04), mSeat, 0, 0.70, -0.20);
      [-0.24, 0.24].forEach(sx => {
        add(new THREE.BoxGeometry(0.02, 0.02, 0.62), mFrame, sx, 0.46, 0.08);       // rangka samping bawah
        add(new THREE.BoxGeometry(0.025, 0.025, 0.30), mFrame, sx, 0.68, 0.0);      // sandaran lengan
        add(new THREE.BoxGeometry(0.02, 0.22, 0.02), mFrame, sx, 0.57, -0.12);      // penyangga lengan
        add(new THREE.BoxGeometry(0.02, 0.42, 0.02), mFrame, sx, 0.70, -0.22);      // tiang sandaran
        add(new THREE.BoxGeometry(0.03, 0.03, 0.12), mFrame, sx, 0.93, -0.28);      // gagang dorong
        add(new THREE.BoxGeometry(0.02, 0.36, 0.02), mFrame, sx * 0.9, 0.28, 0.40, null).rotation.x = -0.35; // tiang footrest
        add(new THREE.BoxGeometry(0.12, 0.015, 0.14), mFrame, sx * 0.55, 0.12, 0.50); // pijakan kaki
      });

      // Pengguna: duduk tegak, paha ke depan, betis ke bawah, tangan di roda
      const person = new THREE.Group(); person.position.set(0, 0.50, 0); wcUserGroup.add(person);
      add(new THREE.BoxGeometry(0.34, 0.13, 0.24), mPants, 0, 0.065, 0.0, person);          // pinggul
      add(new THREE.BoxGeometry(0.34, 0.46, 0.20), mShirt, 0, 0.36, -0.05, person);         // badan
      add(new THREE.SphereGeometry(0.105, 16, 14), mSkin, 0, 0.74, -0.04, person);          // kepala
      const hair = add(new THREE.SphereGeometry(0.108, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mHair, 0, 0.755, -0.055, person);
      add(new THREE.CylinderGeometry(0.04, 0.045, 0.07, 8), mSkin, 0, 0.62, -0.04, person); // leher
      [-0.09, 0.09].forEach(sx => {
        add(new THREE.BoxGeometry(0.13, 0.12, 0.40), mPants, sx, 0.04, 0.22, person);       // paha
        add(new THREE.BoxGeometry(0.11, 0.40, 0.11), mPants, sx, -0.17, 0.42, person);      // betis
        add(new THREE.BoxGeometry(0.11, 0.06, 0.22), mShoe, sx, -0.37, 0.50, person);       // sepatu
      });
      const arms = [];
      [-0.215, 0.215].forEach(sx => {
        const a = new THREE.Group(); a.position.set(sx, 0.52, -0.05); person.add(a);
        add(new THREE.BoxGeometry(0.075, 0.30, 0.075), mShirt, 0, -0.14, 0.04, a).rotation.x = -0.35; // lengan atas
        const fore = add(new THREE.BoxGeometry(0.065, 0.28, 0.065), mSkin, sx > 0 ? 0.03 : -0.03, -0.30, 0.17, a);
        fore.rotation.x = -1.0;
        arms.push(a);
      });
      wcUserGroup.userData.wheels = wheels;
      wcUserGroup.userData.arms = arms;
      wcUserGroup.userData.last = new THREE.Vector3(wcUserGroup.position.x, 0, wcUserGroup.position.z);

      haltePassengers.unshift({
        actor: { mesh: wcUserGroup, mixer: null, clips: [], currentClipKey: '' },
        spec: wcSpec,
        state: 'waiting',
        wpIdx: 0,
        boardWait: 0
      });
    })();

    // a) 4 PENUMPANG HALTE PEJALAN KAKI DENGAN ANTREAN PINTU BELAKANG BEBAS-TABRAKAN:
    //    - Tidak ada lagi penumpang yang berdiri menghalangi di depan ramp disabilitas / sisi kanan peron (X > +0,35 m bersih 100% untuk jalur lurus kursi roda!).
    //    - Saat menunggu bus: 2 penumpang duduk tenang di bangku kayu (Kursi 1 X=-0,93 & Kursi 3 X=+0,31, Z=-0,84),
    //      1 penumpang menggunakan charger USB (X=-1,58, Z=-0,95), dan 1 penumpang membaca peta rute (X=-2,05, Z=-0,42).
    //    - Saat bus berhenti: keempat penumpang pejalan kaki berjalan berurutan (staggered queue) menuju Pintu Belakang Bus (X = -2,15 m),
    //      sementara Pintu Depan & Jembatan Ramp 0° (X = +1,88 m) digunakan eksklusif oleh pengguna kursi roda sehingga 0% bertabrakan!
    const haltePassengerSpecs = [
      // 1. Penumpang Pembaca Papan Peta Rute Koridor (X = -2,05, Z = -0,42) -> Masuk ke-1 lewat Pintu Belakang Bus (-2,15 m)
      {
        file: CHAR_WOMAN, nativeH: 4.64, targetH: 1.64,
        waitX: -2.05, waitY: 0.18, waitZ: -0.42, waitRy: -Math.PI / 2, waitAnim: /Female_Idle|Idle/i,
        boardWaypoints: [
          { x: -2.05, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.25, z: 2.25 },
        ],
        returnWaypoints: [
          { x: -8.20, y: 0.18, z: 1.05 },
          { x: -2.05, y: 0.18, z: 1.05 },
          { x: -2.05, y: 0.18, z: -0.42 },
        ],
        cabinX: -2.18, cabinZ: 0.58, cabinRy: Math.PI, cabinAnim: /Female_Sitting|Sitting/i,
        boardDelay: 0.1, timeOffset: 1.8
      },
      // 2. Penumpang Duduk di Bangku Kursi 1 (X = -0,93 m, di antara armrest -1,23 & -0,62) -> Masuk ke-2 lewat Pintu Belakang Bus (-2,15 m)
      {
        file: CHAR_MAN, nativeH: 4.84, targetH: 1.72,
        waitX: -0.93, waitY: 0.16, waitZ: -0.84, waitRy: 0, waitAnim: /Man_Sitting|Sitting/i,
        boardWaypoints: [
          { x: -0.93, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.25, z: 2.25 },
        ],
        returnWaypoints: [
          { x: -9.80, y: 0.18, z: 1.05 },
          { x: -0.93, y: 0.18, z: 1.05 },
          { x: -0.93, y: 0.16, z: -0.84 },
        ],
        cabinX: -1.18, cabinZ: -0.62, cabinRy: 0, cabinAnim: /Man_Sitting|Sitting/i,
        boardDelay: 1.1, timeOffset: 0.3
      },
      // 3. Penumpang Pengguna Stasiun Charger USB (X = -1,58, Z = -0,95) -> Masuk ke-3 lewat Pintu Belakang Bus (-2,15 m)
      {
        file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68,
        waitX: -1.58, waitY: 0.18, waitZ: -0.95, waitRy: Math.PI, waitAnim: /Idle_Neutral|Idle/i,
        boardWaypoints: [
          { x: -1.58, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.25, z: 2.25 },
        ],
        returnWaypoints: [
          { x: -11.4, y: 0.18, z: 1.05 },
          { x: -1.58, y: 0.18, z: 1.05 },
          { x: -1.58, y: 0.18, z: -0.95 },
        ],
        cabinX: -0.68, cabinZ: 0.55, cabinRy: Math.PI, cabinAnim: /Idle_Neutral|Idle/i,
        boardDelay: 2.1, timeOffset: 0.7
      },
      // 4. Penumpang Duduk di Bangku Kursi 3 (X = +0,31 m, di antara armrest 0,00 & +0,62) -> Masuk ke-4 lewat Pintu Belakang Bus (-2,15 m) sehingga jalur kanan X=+1,88 m 100% bebas untuk Kursi Roda!
      {
        file: CHAR_WOMAN, nativeH: 4.64, targetH: 1.64,
        waitX: 0.31, waitY: 0.16, waitZ: -0.84, waitRy: 0, waitAnim: /Female_Sitting|Sitting/i,
        boardWaypoints: [
          { x:  0.31, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.18, z: 1.05 },
          { x: -2.15, y: 0.25, z: 2.25 },
        ],
        returnWaypoints: [
          { x: -13.0, y: 0.18, z: 1.05 },
          { x:  0.31, y: 0.18, z: 1.05 },
          { x:  0.31, y: 0.16, z: -0.84 },
        ],
        cabinX: 0.34, cabinZ: -0.62, cabinRy: 0, cabinAnim: /Female_Sitting|Sitting/i,
        boardDelay: 3.1, timeOffset: 1.1
      },
    ];

    haltePassengerSpecs.forEach(ps => {
      spawnAnimatedPerson({
        file: ps.file, nativeH: ps.nativeH, targetH: ps.targetH,
        x: ps.waitX, y: ps.waitY, z: ps.waitZ, ry: ps.waitRy,
        anim: ps.waitAnim, timeOffset: ps.timeOffset
      }, actor => {
        haltePassengers.push({
          actor,
          spec: ps,
          state: 'waiting', // 'waiting' | 'to_door' | 'entering_cabin' | 'on_bus' | 'returning'
          wpIdx: 0,
          boardWait: 0,
        });
      });
    });

    // a2) PENUMPANG TURUN: 3 penumpang berdiri di kabin selama bus melaju, lalu turun lewat pintu belakang
    //     LEBIH DULU (berurutan, jarak antar-orang ~1,5 m) dan berjalan ke barat di jalur z = 0,45 (terpisah dari jalur naik z = 1,05).
    //     Penumpang yang menunggu baru naik setelah semua penumpang turun melewati pintu (lihat alightClear di busTick).
    [
      { file: CHAR_PUNK,   nativeH: 1.97, targetH: 1.70, cab: { x: -1.45, z: 0.20 }, delay: 0.3 },
      { file: CHAR_MAN,    nativeH: 4.84, targetH: 1.74, cab: { x: -0.55, z: 0.25 }, delay: 1.5 },
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, cab: { x:  0.35, z: 0.15 }, delay: 2.7 },
    ].forEach(as => {
      spawnAnimatedPerson({
        file: as.file, nativeH: as.nativeH, targetH: as.targetH,
        x: 0, y: 0.295, z: 3.4, ry: Math.PI, anim: /Idle/i, timeOffset: Math.random() * 2
      }, actor => {
        actor.mesh.visible = false;
        alightingPassengers.push({
          actor, spec: as, state: 'gone', wpIdx: 0, wait: 0,
          wps: [
            { x: -2.15, y: 0.295, z: 2.55 },  // ke pintu belakang dari dalam kabin
            { x: -2.15, y: 0.25,  z: 2.25 },  // melewati ambang pintu
            { x: -2.15, y: 0.18,  z: 1.05 },  // turun ke peron
            { x: -3.40, y: 0.18,  z: 0.45 },  // geser ke jalur turun (menjauh dari antrean naik)
            { x: -9.80, y: 0.16,  z: 0.45 },  // berjalan ke trotoar barat lalu menghilang
          ]
        });
      });
    });

    // b) PEJALAN KAKI KOTA KECIL:
    //    - 2 Penyeberang Zebra Cross Halte (X = -6,40 m) yang Terkunci Interlock Keselamatan dengan Lampu Merah & Kendaraan
    //    - 1 Warga Jogging (animasi Run) mengelilingi Taman Air Mancur di belakang halte
    //    - Pejalan kaki koridor trotoar & warga tenang di Kios Kopi, Gazebo & Taman Bermain
    [
      // 2 Penyeberang Zebra Cross Halte (X = -6,40 m) — Menyeberang dengan cepat & aman hanya saat Traffic Light Jalan Utama MERAH dan Zebra Cross kosong dari kendaraan!
      { file: CHAR_MAN,    nativeH: 4.84, targetH: 1.74, x: -6.05, y: 0.16, z:  1.05, ry: 0,        anim: /Man_Idle|Idle/i,    timeOffset: 0.4, crosswalk: { zNorth: 1.05, zSouth: 14.85, dir:  1, speed: 2.40 } },
      { file: CHAR_WOMAN,  nativeH: 4.64, targetH: 1.64, x: -6.75, y: 0.16, z: 14.85, ry: Math.PI,  anim: /Female_Idle|Idle/i, timeOffset: 1.2, crosswalk: { zNorth: 1.05, zSouth: 14.85, dir: -1, speed: 2.35 } },

      // 1 Warga Jogging Pagi/Sore (animasi Run) mengelilingi Bundaran Taman Air Mancur Belakang Halte (X = 0, Z = -9,2)
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, x: 4.6, y: 0.06, z: -9.2, ry: 0, anim: /Run/i, timeOffset: 0.1, orbit: { cx: 0.0, cz: -9.2, rx: 4.6, rz: 3.5, angle: 0, speed: 0.52 } },

      // Pejalan kaki trotoar Sisi Halte (di segmen Barat X = -48..-26 & segmen Timur X = +27..+48, jauh dari bangunan halte!), Seberang Jalan & Jalan Simpang
      { file: CHAR_WOMAN,  nativeH: 4.64, targetH: 1.64, x: -32.0, y: 0.16, z: -0.45, ry:  Math.PI / 2, anim: /Walk/i, timeOffset: 0.2, walk: { axis: 'x', min: -48.0, max: -26.5, dir:  1, speed: 1.25 } },
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, x:  34.0, y: 0.16, z: -0.45, ry: -Math.PI / 2, anim: /Walk/i, timeOffset: 1.4, walk: { axis: 'x', min:  27.5, max:  48.0, dir: -1, speed: 1.35 } },
      { file: CHAR_MAN,    nativeH: 4.84, targetH: 1.74, x:  -2.0, y: 0.16, z: 15.70, ry:  Math.PI / 2, anim: /Walk/i, timeOffset: 0.9, walk: { axis: 'x', min: -15.0, max:  15.5, dir:  1, speed: 1.30 } },
      { file: CHAR_PUNK,   nativeH: 1.97, targetH: 1.70, x:   9.0, y: 0.16, z: 15.35, ry: -Math.PI / 2, anim: /Walk/i, timeOffset: 2.0, walk: { axis: 'x', min: -15.0, max:  15.5, dir: -1, speed: 1.28 } },
      { file: CHAR_WOMAN,  nativeH: 4.64, targetH: 1.64, x: -36.0, y: 0.16, z: 15.60, ry:  Math.PI / 2, anim: /Walk/i, timeOffset: 1.6, walk: { axis: 'x', min: -48.0, max: -26.5, dir:  1, speed: 1.22 } },
      { file: CHAR_MAN,    nativeH: 4.84, targetH: 1.74, x: -16.5, y: 0.16, z: -14.0, ry:  Math.PI,     anim: /Walk/i, timeOffset: 0.6, walk: { axis: 'z', min: -34.0, max:  -4.5, dir: -1, speed: 1.25 } },
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, x:  26.5, y: 0.16, z:  26.0, ry:  0,           anim: /Walk/i, timeOffset: 1.1, walk: { axis: 'z', min:  18.5, max:  42.0, dir:  1, speed: 1.32 } },

      // Warga di Kios Kopi Taman, Gazebo & Taman Bermain (pose Idle natural yang tenang)
      { file: CHAR_MAN,    nativeH: 4.84, targetH: 1.72, x: -6.20, y: 0.08, z: -12.15, ry: 0,           anim: /Man_Idle|Idle/i,     timeOffset: 0.5 }, // Barista Kios Kopi Taman
      { file: CHAR_WOMAN,  nativeH: 4.64, targetH: 1.64, x: -6.20, y: 0.06, z: -10.75, ry: Math.PI,     anim: /Female_Idle|Idle/i,  timeOffset: 1.2 }, // Pembeli Kios Kopi
      { file: CHAR_PUNK,   nativeH: 1.97, targetH: 1.70, x:  5.35, y: 0.22, z: -12.30, ry: 0.6,         anim: /Idle_Neutral|Idle/i, timeOffset: 0.8 }, // Warga di Gazebo Taman
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, x:  6.15, y: 0.22, z: -11.75, ry: -2.4,        anim: /Idle_Neutral|Idle/i, timeOffset: 1.5 },
      { file: CHAR_WOMAN,  nativeH: 4.64, targetH: 1.64, x:  0.50, y: 0.06, z:  26.00, ry: 0,           anim: /Female_Idle|Idle/i,  timeOffset: 0.3 }, // Warga di Taman Bermain Seberang
      { file: CHAR_HOODIE, nativeH: 1.87, targetH: 1.68, x: -16.2, y: 0.06, z:  24.00, ry: -Math.PI / 2, anim: /Idle_Neutral|Idle/i, timeOffset: 0.7 }, // Warga di Teras BAR Simpang Barat
      { file: CHAR_PUNK,   nativeH: 1.97, targetH: 1.70, x:  16.6, y: 0.06, z:  -7.00, ry:  Math.PI / 2, anim: /Idle_Neutral|Idle/i, timeOffset: 1.4 }, // Warga di Teras BAR Simpang Timur
    ].forEach(s => spawnAnimatedPerson(s));

    // 9) TAMAN KOTA BERGAYA POLY PIZZA / ROBLOX (Taman Air Mancur & Gazebo, Kios Kopi, Taman Bermain Ayunan/Jungkat-Jungkit/Perosotan, Kolam Jembatan Lengkung & Halaman Rumah)
    buildSmallTownDetails(envGroup, loadNormalized);
  }

  function buildSmallTownDetails(envGroup, loadNormalized) {
    const townGrp = new THREE.Group();
    const fenceMat   = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
    const stoneMat   = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const marbleMat  = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
    const waterMat   = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.22, roughness: 0.15, transparent: true, opacity: 0.88 });
    const jetMat     = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });
    const woodMat    = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const ironMat    = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 });
    const redMat     = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38 });
    const blueMat    = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42 });
    const yellowMat  = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.40 });
    const orangeMat  = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 });
    const bushMat    = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 });
    const lushGrassMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.90 });
    const flowerMats = [
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.6 }),
    ];

    // =========================================================================
    // A) TAMAN 1: TAMAN AIR MANCUR PUSAT KOTA, GAZEBO & KIOS KOPI (Di Belakang Halte X = -8,5 .. +8,5, Z = -4,5 .. -16,5)
    // =========================================================================
    const parkTurf = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.035, 12.5), lushGrassMat);
    parkTurf.position.set(0.0, 0.038, -9.8);
    parkTurf.receiveShadow = true;
    // Jalur jogging & jalan setapak taman
    const plazaRing = new THREE.Mesh(new THREE.RingGeometry(3.8, 5.2, 32), stoneMat);
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(0.0, 0.062, -9.2);
    const plazaCenter = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.04, 28), stoneMat);
    plazaCenter.position.set(0.0, 0.055, -9.2);
    const northSouthPath = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.035, 11.8), stoneMat);
    northSouthPath.position.set(0.0, 0.052, -9.2);
    const eastWestPath = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.035, 2.0), stoneMat);
    eastWestPath.position.set(0.0, 0.052, -9.2);
    townGrp.add(parkTurf, plazaRing, plazaCenter, northSouthPath, eastWestPath);

    // 1. Kolam Air Mancur Bertingkat (Animated Multi-Tier Park Fountain di X = 0,0, Z = -9,2)
    const ftnGroup = new THREE.Group();
    ftnGroup.position.set(0.0, 0.07, -9.2);
    const poolWall = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.42, 24), marbleMat);
    poolWall.position.y = 0.21;
    const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(1.98, 1.98, 0.36, 24), waterMat);
    poolWater.position.y = 0.20;
    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.95, 16), marbleMat);
    ped1.position.y = 0.48;
    const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.65, 0.22, 18), marbleMat);
    bowl1.position.y = 0.96;
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 14), marbleMat);
    ped2.position.y = 1.32;
    const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.32, 0.16, 16), marbleMat);
    bowl2.position.y = 1.66;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.22, 12), ironMat);
    nozzle.position.y = 1.78;
    ftnGroup.add(poolWall, poolWater, ped1, bowl1, ped2, bowl2, nozzle);

    // 16 Partikel Pancaran Air Mancur (Animated Water Droplet Jets) + 3 Cincin Riak Air (Ripples)
    for (let j = 0; j < 16; j++) {
      const ang = (j / 16) * Math.PI * 2;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), jetMat);
      ftnGroup.add(drop);
      townAnimatedProps.fountainJets.push({ mesh: drop, angle: ang, phase: (j / 16) });
    }
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 0.42, 24),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.39;
      ftnGroup.add(ring);
      townAnimatedProps.fountainRings.push({ mesh: ring, phase: r / 3 });
    }
    townGrp.add(ftnGroup);

    // 2. Gazebo Taman Heksagonal Kayu (X = +5,75 m, Z = -12,0 m)
    const gaz = new THREE.Group();
    gaz.position.set(5.75, 0.06, -12.0);
    const gazDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.18, 6), woodMat);
    gazDeck.position.y = 0.09;
    const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.15, 6), roofTileMat);
    gazRoof.position.y = 2.85;
    const gazFinial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), yellowMat);
    gazFinial.position.y = 3.45;
    gaz.add(gazDeck, gazRoof, gazFinial);
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2 + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.20, 8), woodMat);
      col.position.set(Math.cos(a) * 1.85, 1.25, Math.sin(a) * 1.85);
      gaz.add(col);
    }
    townGrp.add(gaz);

    // 3. Kios Kopi & Jajanan Taman (Street Coffee Stand dengan Kanopi Belang di X = -6,20 m, Z = -11,50 m)
    const kiosk = new THREE.Group();
    kiosk.position.set(-6.20, 0.06, -11.50);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.96, 0.90), woodMat);
    counter.position.y = 0.48;
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.06, 1.02), marbleMat);
    counterTop.position.y = 0.98;
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.32), redMat);
    espresso.position.set(-0.55, 1.18, 0);
    kiosk.add(counter, counterTop, espresso);
    [-0.95, 0.95].forEach(px => {
      const kPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), ironMat);
      kPole.position.set(px, 1.65, -0.35);
      kiosk.add(kPole);
    });
    for (let s = 0; s < 5; s++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.35), s % 2 === 0 ? redMat : fenceMat);
      stripe.position.set(-0.90 + s * 0.45, 2.32, 0.05);
      stripe.rotation.x = 0.18;
      kiosk.add(stripe);
    }
    townGrp.add(kiosk);

    // 4. Petak Bunga Melingkar & Bangku Taman Mengelilingi Taman Air Mancur
    const addParkBench = (bx, bz, ry) => {
      const bg = new THREE.Group();
      bg.position.set(bx, 0.06, bz);
      bg.rotation.y = ry;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.05, 0.46), woodMat);
      seat.position.y = 0.42;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.38, 0.05), woodMat);
      back.position.set(0, 0.64, -0.20);
      back.rotation.x = -0.12;
      [-0.62, 0.62].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.44), ironMat);
        leg.position.set(lx, 0.21, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.44), ironMat);
        arm.position.set(lx, 0.54, 0);
        bg.add(leg, arm);
      });
      bg.add(seat, back);
      townGrp.add(bg);
    };
    addParkBench(-3.2, -5.8, 0);
    addParkBench( 3.2, -5.8, 0);
    addParkBench(-3.2, -12.6, Math.PI);
    addParkBench( 3.2, -12.6, Math.PI);

    // Petak bunga taman di 4 kuadran bundaran air mancur
    [[-2.8, -6.6, 0], [2.8, -6.6, 1], [-2.8, -11.8, 2], [2.8, -11.8, 0]].forEach(([fx, fz, cIdx]) => {
      const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.26, 14), marbleMat);
      planter.position.set(fx, 0.17, fz);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), bushMat);
      bush.scale.y = 0.55;
      bush.position.set(fx, 0.34, fz);
      const bloom = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.14, 12), flowerMats[cIdx % 3]);
      bloom.position.set(fx, 0.52, fz);
      townGrp.add(planter, bush, bloom);
    });

    // =========================================================================
    // B) TAMAN 2: TAMAN BERMAIN WARGA BERGAYA ROBLOX / POLY PIZZA (Di Seberang Jalan X = +0,5, Z = +26,5 m)
    //    Lengkap dengan Ayunan Beranimasi (Swing), Jungkat-Jungkit Beranimasi (Seesaw) & Perosotan Warna-Warni (Slide)
    // =========================================================================
    const playGroup = new THREE.Group();
    playGroup.position.set(0.5, 0.05, 28.7);
    const playPad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.04, 7.5), lushGrassMat);
    playPad.receiveShadow = true;
    playGroup.add(playPad);

    // 1. Ayunan Taman Ganda Beranimasi (Animated Twin Park Swing di lokal X = -3,2, Z = 0)
    const swingFrame = new THREE.Group();
    swingFrame.position.set(-3.2, 0, 0);
    const topBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 10), redMat);
    topBeam.rotation.z = Math.PI / 2;
    topBeam.position.y = 2.35;
    swingFrame.add(topBeam);
    [-1.45, 1.45].forEach(sx => {
      [-0.65, 0.65].forEach(sz => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.50, 8), blueMat);
        leg.position.set(sx, 1.18, sz);
        leg.rotation.x = sz < 0 ? 0.26 : -0.26;
        swingFrame.add(leg);
      });
    });
    [-0.65, 0.65].forEach((sx, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(sx, 2.35, 0);
      [-0.24, 0.24].forEach(cx => {
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.65, 6), ironMat);
        chain.position.set(cx, -0.82, 0);
        pivot.add(chain);
      });
      const sSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.26), yellowMat);
      sSeat.position.set(0, -1.65, 0);
      pivot.add(sSeat);
      swingFrame.add(pivot);
      townAnimatedProps.swingPivots.push({ pivot, phase: idx * 1.8 });
    });
    playGroup.add(swingFrame);

    // 2. Jungkat-Jungkit Beranimasi (Animated Seesaw di lokal X = +0,4, Z = +0,6)
    const seesawBase = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.55, 4), blueMat);
    seesawBase.position.set(0.4, 0.28, 0.6);
    const seesawBeam = new THREE.Group();
    seesawBeam.position.set(0.4, 0.54, 0.6);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.80, 0.07, 0.34), orangeMat);
    seesawBeam.add(plank);
    [-1.15, 1.15].forEach(hx => {
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), redMat);
      hBar.position.set(hx, 0.16, 0);
      seesawBeam.add(hBar);
    });
    playGroup.add(seesawBase, seesawBeam);
    townAnimatedProps.seesawBeams.push({ beam: seesawBeam, phase: 0.5 });

    // 3. Menara Perosotan Warna-Warni (Slide Tower di lokal X = +3,6, Z = -0,4)
    const tower = new THREE.Group();
    tower.position.set(3.6, 0, -0.4);
    const tPlat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 1.35), woodMat);
    tPlat.position.y = 1.45;
    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 4), redMat);
    tRoof.rotation.y = Math.PI / 4;
    tRoof.position.y = 2.85;
    tower.add(tPlat, tRoof);
    [-0.58, 0.58].forEach(px => [-0.58, 0.58].forEach(pz => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.50, 8), yellowMat);
      p.position.set(px, 1.25, pz);
      tower.add(p);
    }));
    const slideChute = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 2.35), blueMat);
    slideChute.position.set(0, 0.75, -1.55);
    slideChute.rotation.x = -0.64;
    tower.add(slideChute);
    playGroup.add(tower);
    townGrp.add(playGroup);

    // =========================================================================
    // C) TAMAN 3: TAMAN KOLAM KOI & JEMBATAN KAYU LENGKUNG (Di Blok Barat X = -30,5, Z = -13,8 m)
    // =========================================================================
    const pondGrp = new THREE.Group();
    pondGrp.position.set(-30.5, 0.04, -13.8);
    const pondRim = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.16, 20), stoneMat);
    pondRim.scale.z = 0.72;
    pondRim.position.y = 0.08;
    const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.18, 20), waterMat);
    pondWater.scale.z = 0.72;
    pondWater.position.y = 0.09;
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.10, 5.40), roofTileMat);
    bridgeDeck.position.y = 0.34;
    [-0.66, 0.66].forEach(bx => {
      const bRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 5.40), woodMat);
      bRail.position.set(bx, 0.82, 0);
      pondGrp.add(bRail);
      [-2.2, -1.1, 0, 1.1, 2.2].forEach(bz => {
        const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), roofTileMat);
        bPost.position.set(bx, 0.58, bz);
        pondGrp.add(bPost);
      });
    });
    pondGrp.add(pondRim, pondWater, bridgeDeck);
    townGrp.add(pondGrp);

    // d) Teras Kafe Outdoor (Payung Kafe & Meja Bundar) di samping Pintu Masuk kedua Bangunan BAR
    const addCafeUmbrellaTable = (tx, tz, umbMat) => {
      const cg = new THREE.Group();
      cg.position.set(tx, 0.06, tz);
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 14), fenceMat);
      tbl.position.y = 0.74;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.25, 10), ironMat);
      pole.position.y = 1.12;
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.48, 12), umbMat);
      canopy.position.y = 2.22;
      cg.add(tbl, pole, canopy);
      [-0.75, 0.75].forEach(cx => {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 10), woodMat);
        stool.position.set(cx, 0.225, 0);
        cg.add(stool);
      });
      townGrp.add(cg);
    };
    addCafeUmbrellaTable(16.4, -5.2, blueMat);
    addCafeUmbrellaTable(16.4, -8.6, redMat);
    addCafeUmbrellaTable(-16.2, 19.0, redMat);
    addCafeUmbrellaTable(-16.2, 22.4, blueMat);

    // e) Pekarangan Lengkap Seluruh Rumah Warga (Kavling Rumput, Plinth Beton, Carport, Jalan Setapak ke Trotoar, Pagar Picket, Taman Bunga & Lampu Taman Surya)
    const yardLawnMat  = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.92 });
    const driveConcreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 });
    const plinthConcreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const addHouseYard = (hx, hz, rotY, frontDist) => {
      const yg = new THREE.Group();
      yg.position.set(hx, 0.025, hz);
      yg.rotation.y = rotY;
      const fZ = frontDist || 3.6;

      // 1) Hamparan rumput kavling rapi & plinth fondasi beton rumah (agar rumah menapak kokoh, tidak melayang)
      const lotDepth = fZ + 2.65;
      const lotCenterZ = (fZ - 2.65) * 0.5;
      const lawnPad = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.026, lotDepth), yardLawnMat);
      lawnPad.position.set(0, 0.008, lotCenterZ);
      lawnPad.receiveShadow = true;
      const housePlinth = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.055, 4.75), plinthConcreteMat);
      housePlinth.position.set(0, 0.026, -0.05);
      housePlinth.receiveShadow = true;
      yg.add(lawnPad, housePlinth);

      // 2) Carport / jalur masuk beton samping menyambung langsung ke tepi trotoar
      const cpLen = Math.max(1.8, fZ - 0.65);
      const carport = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.032, cpLen), driveConcreteMat);
      carport.position.set(-2.22, 0.022, 0.65 + cpLen * 0.5);
      carport.receiveShadow = true;
      yg.add(carport);

      // 3) Jalan setapak batu pijakan dari teras pintu rumah tepat menyentuh tepi trotoar
      const walkStart = 1.85, walkEnd = fZ - 0.14;
      const steps = Math.max(3, Math.round((walkEnd - walkStart) / 0.62) + 1);
      for (let s = 0; s < steps; s++) {
        const zPos = walkStart + (walkEnd - walkStart) * (steps === 1 ? 0.5 : s / (steps - 1));
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.034, 0.44), stoneMat);
        st.position.set(0, 0.025, zPos);
        st.receiveShadow = true;
        yg.add(st);
      }

      // 4) Pagar picket putih depan (sisi taman kanan & pembatas samping) + semak perdu & bunga hias
      const fenceZ = fZ - 0.08;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.055, 0.045), fenceMat);
      rail.position.set(2.05, 0.48, fenceZ);
      const rail2 = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.055, 0.045), fenceMat);
      rail2.position.set(2.05, 0.24, fenceZ);
      yg.add(rail, rail2);
      for (let p = -1.18; p <= 1.18; p += 0.34) {
        const picket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.62, 0.03), fenceMat);
        picket.position.set(2.05 + p, 0.32, fenceZ);
        picket.castShadow = true;
        yg.add(picket);
      }
      const bush = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.38, 0.54), bushMat);
      bush.position.set(2.05, 0.20, Math.max(2.15, fenceZ - 0.58));
      bush.castShadow = true; bush.receiveShadow = true;
      const flw = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.14, 0.36), flowerMats[(Math.abs(Math.round(hx + hz))) % 3]);
      flw.position.set(2.05, 0.41, Math.max(2.15, fenceZ - 0.58));
      yg.add(bush, flw);

      // 5) Kotak surat merah & Lampu Taman Bollard Tenaga Surya + cahaya teras hangat saat senja/malam
      const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.84, 8), ironMat);
      mbPost.position.set(-0.76, 0.42, fenceZ - 0.08);
      const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.38), redMat);
      mbBox.position.set(-0.76, 0.85, fenceZ - 0.08);
      const bolPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.54, 10), ironMat);
      bolPost.position.set(0.72, 0.27, fenceZ - 0.22);
      const gardenGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: isNightMode ? 2.6 : 0.06,
        roughness: 0.3,
      });
      const bolLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 10), gardenGlowMat);
      bolLamp.position.set(0.72, 0.60, fenceZ - 0.22);
      const porchGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), gardenGlowMat);
      porchGlow.position.set(0, 2.38, 1.92);
      urbanNightBulbs.push({ mat: gardenGlowMat, dayI: 0.06, nightI: 2.6 });
      yg.add(mbPost, mbBox, bolPost, bolLamp, porchGlow);

      townGrp.add(yg);
    };
    // Rumah menghadap Jalan Utama Utara & Selatan kini digantikan gedung ruko/komersial bertingkat
    // (kavling pekarangan kecil hanya dipertahankan untuk rumah di jalan simpang, taman belakang halte tetap utuh)
    // Rumah menghadap Jalan Simpang Utara (Simpang Barat X = -26,6 / -15,4 & Simpang Timur X = +16,4 / +27,6)
    addHouseYard(-30.0, -29.5,  Math.PI / 2,  3.38);
    addHouseYard(-12.0, -19.0, -Math.PI / 2,  3.38);
    addHouseYard(-12.0, -29.0, -Math.PI / 2,  3.38);
    addHouseYard( 12.2, -19.5,  Math.PI / 2,  4.18);
    addHouseYard( 12.2, -29.5,  Math.PI / 2,  4.18);
    addHouseYard( 31.0, -29.5, -Math.PI / 2,  3.38);
    // Rumah menghadap Jalan Simpang Selatan
    addHouseYard(-30.5,  42.2,  Math.PI / 2,  3.88);
    addHouseYard( 12.5,  32.2,  Math.PI / 2,  3.88);
    addHouseYard( 31.0,  42.2, -Math.PI / 2,  3.38);

    // f) Hydrant Pemadam Kebakaran Merah & Papan Nama Jalan di Sudut Persimpangan
    const makeStreetSignTex = (topTxt, subTxt) => {
      const [cv, c] = newCanvas(512, 144);
      c.fillStyle = '#15803d'; c.beginPath(); c.roundRect(4, 4, 504, 136, 16); c.fill();
      c.strokeStyle = '#f8fafc'; c.lineWidth = 8; c.strokeRect(10, 10, 492, 124);
      c.fillStyle = '#f8fafc'; c.textAlign = 'center';
      c.font = '800 42px "Space Grotesk", sans-serif'; c.fillText(topTxt, 256, 66);
      c.font = '600 26px "Space Grotesk", sans-serif'; c.fillText(subTxt, 256, 110);
      return toTexture(cv);
    };
    const signSetiabudhiMat = new THREE.MeshStandardMaterial({ map: makeStreetSignTex('JL. DR. SETIABUDHI', 'Kawasan Halte Alun-Alun Bandung'), side: THREE.DoubleSide });
    const signKampusMat     = new THREE.MeshStandardMaterial({ map: makeStreetSignTex('JL. KAMPUS UPI', 'Simpang Komuter Terpadu'), side: THREE.DoubleSide });

    [
      [-16.8, -2.0], [17.8, -2.0], [-16.8, 16.45], [17.8, 16.45]
    ].forEach(([hx, hz], idx) => {
      const hyd = new THREE.Group();
      hyd.position.set(hx, 0.16, hz);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.56, 12), redMat);
      body.position.y = 0.28;
      const cap  = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), redMat);
      cap.position.y = 0.56;
      const noz  = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), fenceMat);
      noz.rotation.z = Math.PI / 2;
      noz.position.y = 0.36;
      hyd.add(body, cap, noz);

      const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.75, 10), ironMat);
      sPole.position.set(idx % 2 === 0 ? -0.55 : 0.55, 1.37, 0);
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.30, 0.025), signSetiabudhiMat);
      p1.position.set(idx % 2 === 0 ? -0.55 : 0.55, 2.62, 0);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 0.025), signKampusMat);
      p2.rotation.y = Math.PI / 2;
      p2.position.set(idx % 2 === 0 ? -0.55 : 0.55, 2.28, 0);
      hyd.add(sPole, p1, p2);
      townGrp.add(hyd);
    });

    // g) Mobil & Vespa Warga yang Terparkir Rapi di Atas Carport Beton Rumah (khusus kavling jalan simpang)
    [
      { file: 'Car by Quaternius - Cz6yDaUcM9.glb', len: 4.0, x: 14.45, z: -17.28, ry: 0 },
    ].forEach(pv => {
      loadNormalized(pv.file, { targetLength: pv.len, alignCarToX: true, isTwoWheeler: pv.isTwoWheeler }, obj => {
        obj.position.set(pv.x, 0.05, pv.z);
        obj.rotation.y = pv.ry;
        townGrp.add(obj);
      });
    });

    // =========================================================================
    // H) PERPANJANGAN TAMAN KE UTARA (Z = -20 .. -83) — menyambung taman lama ke
    //    barisan ruko strip sempit di Z = -88,5, sehingga tidak ada pelataran beton kosong.
    // =========================================================================
    const extPath = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.035, 62.0), stoneMat);
    extPath.position.set(0.0, 0.058, -52.0);
    extPath.receiveShadow = true;
    townGrp.add(extPath);

    // Kolam hias dangkal di sisi timur jalan setapak (muka air dinaikkan 3 cm di atas bibir batu)
    const extPondRim = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.15, 0.20, 22), stoneMat);
    extPondRim.position.set(7.2, 0.11, -45.0);
    const extPondWater = new THREE.Mesh(new THREE.CylinderGeometry(2.80, 2.80, 0.18, 22), waterMat);
    extPondWater.position.set(7.2, 0.15, -45.0);
    townGrp.add(extPondRim, extPondWater);

    // Gazebo kedua di ujung utara taman
    const gaz2 = new THREE.Group();
    gaz2.position.set(0.0, 0.06, -70.0);
    const gaz2Deck = new THREE.Mesh(new THREE.CylinderGeometry(2.10, 2.20, 0.18, 6), woodMat);
    gaz2Deck.position.y = 0.09;
    const gaz2Roof = new THREE.Mesh(new THREE.ConeGeometry(2.40, 1.10, 6), roofTileMat);
    gaz2Roof.position.y = 2.80;
    gaz2.add(gaz2Deck, gaz2Roof);
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2 + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.15, 8), woodMat);
      col.position.set(Math.cos(a) * 1.80, 1.22, Math.sin(a) * 1.80);
      gaz2.add(col);
    }
    townGrp.add(gaz2);

    // Bangku taman menghadap jalan setapak
    addParkBench(-4.6, -26.0, -Math.PI / 2);
    addParkBench( 4.6, -33.0,  Math.PI / 2);
    addParkBench(-4.6, -60.0, -Math.PI / 2);
    addParkBench( 4.6, -76.0,  Math.PI / 2);

    // Lampu taman bollard tenaga surya (emisi mengikuti mode siang/malam)
    const extLampMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7, emissive: 0xfbbf24,
      emissiveIntensity: isNightMode ? 2.6 : 0.06, roughness: 0.3,
    });
    urbanNightBulbs.push({ mat: extLampMat, dayI: 0.06, nightI: 2.6 });
    [-24.0, -46.0, -66.0].forEach(lz => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.86, 10), ironMat);
      post.position.set(-2.6, 0.43, lz);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10), extLampMat);
      head.position.set(-2.6, 0.90, lz);
      townGrp.add(post, head);
    });

    // Rimbun pohon taman: batang + 2 kanopi rendah poligon
    const extTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.9 });
    const extLeafMat  = new THREE.MeshStandardMaterial({ color: 0x1f7a3d, roughness: 0.88 });
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (5.0 + (i % 3) * 1.1);
      const tz = -22.5 - i * 6.2;
      const th = 2.2 + (i % 4) * 0.28;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, th, 7), extTrunkMat);
      trunk.position.set(tx, 0.05 + th * 0.5, tz);
      const crownA = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45 + (i % 3) * 0.12, 0), extLeafMat);
      crownA.position.set(tx, 0.05 + th + 0.55, tz);
      const crownB = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), extLeafMat);
      crownB.position.set(tx + 0.55, 0.05 + th + 1.15, tz - 0.35);
      trunk.castShadow = crownA.castShadow = crownB.castShadow = true;
      townGrp.add(trunk, crownA, crownB);
    }

    envGroup.add(townGrp);
  }

  // Lampu lalu lintas halte: saat simulasi bus aktif, lampu terkoordinasi dengan posisi bus (Transit Signal Priority)
  // - Bus mendekat / mengerem menuju halte (belum melewati zebra cross X=-6,4) -> HIJAU (bus tidak pernah tertahan di zebra cross, pengumuman tetap sinkron!)
  // - Bus baru berhenti di halte (boarding) -> KUNING 1,8 dtk lalu MERAH 11 dtk (mobil & motor berhenti di garis henti, pejalan kaki menyeberang dengan aman)
  // - Setelah pejalan kaki sampai di seberang & sebelum bus berangkat -> kembali HIJAU
  // - Saat simulasi bus mati -> siklus normal 26 dtk (Hijau 15 dtk, Kuning 2 dtk, Merah 9 dtk)
  function getSignalPhaseState(t, phase) {
    if (phase === 0 && brtBus.active) {
      const s = brtBus.state;
      // Bus sedang menuju halte dan ekornya belum melewati zebra cross: tahan HIJAU
      if ((s === 'approaching' || s === 'braking') && brtBus.x < -1.5) {
        return isPedestrianOnZebraCross() ? 'red' : 'green';
      }
      // Bus sedang berhenti di halte: fase penyeberangan pejalan kaki di paruh awal boarding
      if (s === 'boarding') {
        const rem = brtBus.timer; // mulai dari 26 dtk turun ke 0
        if (rem > 24.2) return 'yellow';
        if (rem > 13.0 || isPedestrianOnZebraCross()) return 'red';
        return 'green';
      }
      // Bus menutup pintu / berangkat / cooldown: HIJAU agar arus lajur lancar saat bus keluar teluk
      return isPedestrianOnZebraCross() ? 'red' : 'green';
    }
    const cyc = (t + phase * 13.0) % 26.0;
    if (cyc < 15.0) return 'green';
    if (cyc < 17.0) return 'yellow';
    return 'red';
  }

  // Interlock keselamatan Zebra Cross Halte (X = -6,40 m):
  // Cek apakah ada pejalan kaki yang sedang berada di badan jalan Zebra Cross (Z = 1,25 .. 13,40 m)
  function isPedestrianOnZebraCross() {
    for (let i = 0; i < charActors.length; i++) {
      const a = charActors[i];
      if (a.crosswalk && a.mesh.position.z > 1.25 && a.mesh.position.z < 14.60) {
        return true;
      }
    }
    return false;
  }

  // Cek apakah ada kendaraan yang masih berada di atas garis-garis Zebra Cross (X = -8,4 .. -4,4 m)
  function isVehicleOnZebraCross() {
    for (let i = 0; i < trafficCars.length; i++) {
      const x = trafficCars[i].mesh.position.x;
      if (x > -8.6 && x < -4.2) return true;
    }
    for (let i = 0; i < trafficMotos.length; i++) {
      const x = trafficMotos[i].mesh.position.x;
      if (x > -8.4 && x < -4.4) return true;
    }
    if (brtBus.active && brtBus.state !== 'cooldown' && brtBus.x > -13.0 && brtBus.x < -0.2) return true;
    return false;
  }

  // Batas kecepatan khusus BUS terhadap penyeberang zebra cross (X = -6,4 m).
  // Memakai posisi MOKA DEPAN bus yang sebenarnya (x + 4,25 m) + jarak aman, sehingga bus berhenti SEBELUM zebra cross
  // dan tidak pernah masuk ke area penyeberang (sebelumnya bus memakai titik x + 2,8 sehingga moncongnya menabrak area zebra).
  function busCrosswalkLimit(busX, curMax) {
    if (!isPedestrianOnZebraCross()) return curMax;
    const frontX = busX + 4.25;
    const gap = -9.4 - frontX;                // jarak moncong ke garis henti sebelum zebra cross
    if (gap > 0.0 && gap < 22.0) {
      if (gap < 0.8) return 0;
      return Math.min(curMax, Math.max(0, 7.4 * ((gap - 0.6) / 14.0) + 0.0));
    }
    // Bus sudah terlanjur berada di atas zebra cross: berhenti total sampai penyeberang lewat
    if (gap <= 0.0 && busX - 4.25 < -4.2) return 0;
    return curMax;
  }

  // Garis Henti Utama di Zebra Cross Halte (Lajur 1 berhenti di X = -9,2 m, Lajur 2 berhenti di X = -3,6 m)
  function checkRedLightSpeedLimit(x, dir, curMaxSpeed, t) {
    const st = getSignalPhaseState(t, 0);
    const pedCrossing = isPedestrianOnZebraCross();
    if (st === 'green' && !pedCrossing) return curMaxSpeed;

    const stopX = dir > 0 ? -9.2 : -3.6;
    const dist = (stopX - x) * dir; // jarak positif = kendaraan masih berada sebelum garis henti Zebra Cross
    if (dist > 0.05 && dist < 11.5) {
      if (st === 'red' || pedCrossing) {
        if (dist < 2.2) return 0;
        const brakeSpd = curMaxSpeed * ((dist - 2.0) / 9.5);
        if (brakeSpd < curMaxSpeed) curMaxSpeed = Math.max(0, brakeSpd);
      } else if (st === 'yellow' && dist > 2.8) {
        const slowSpd = curMaxSpeed * 0.40;
        if (slowSpd < curMaxSpeed) curMaxSpeed = slowSpd;
      }
    }
    return curMaxSpeed;
  }

  function switchActorClip(actor, regex) {
    if (!actor || !actor.mixer || !actor.clips || !actor.clips.length) return;
    const key = regex ? regex.toString() : 'default';
    if (actor.currentClipKey === key) return;
    let clip = actor.clips.find(a => regex && regex.test(a.name));
    if (!clip) clip = actor.clips.find(a => /idle|stand/i.test(a.name)) || actor.clips[0];
    if (!clip) return;
    actor.currentClipKey = key;
    actor.mixer.stopAllAction();
    const act = actor.mixer.clipAction(clip);
    act.reset();
    act.play();
  }

  function trafficTick(t, dt) {
    busTick(t, dt);

    const heroLightsOn = !!isNightMode || !!(solarSim && (solarSim.duskGlow > 0.25 || solarSim.weather !== 'clear'));

    // A) Pergerakan Mobil Lajur 1 (Z = 7,20 m) & Lajur 2 (Z = 9,65 m) — Mematuhi Traffic Light & Zebra Cross, Anti-Tabrakan
    for (let i = 0; i < trafficCars.length; i++) {
      const c = trafficCars[i];
      let targetSpeed = checkRedLightSpeedLimit(c.mesh.position.x, c.dir, c.speed, t);

      // 1) Jaga jarak aman antar-mobil di lajur yang sama
      for (let j = 0; j < trafficCars.length; j++) {
        if (i === j) continue;
        const other = trafficCars[j];
        if (other.dir !== c.dir) continue;
        let gap = (other.mesh.position.x - c.mesh.position.x) * c.dir;
        // Pengaman: dua mobil di posisi (hampir) sama -> yang indeksnya lebih besar mengalah agar bisa terurai
        if (Math.abs(gap) < 0.05) gap = j < i ? 0.05 : -0.05;
        if (gap > 0 && gap < 14.0) {
          if (gap < 8.4) {
            targetSpeed = 0;
          } else {
            const followSpd = (other.curSpeed !== undefined ? other.curSpeed : other.speed) * ((gap - 8.2) / 5.8);
            if (followSpd < targetSpeed) targetSpeed = Math.max(0, followSpd);
          }
        }
      }

      // 2) Khusus mobil Lajur 1 (dir = +1): deteksi Bus Metro Jabar Trans tanpa memicu deadlock
      if (c.dir === 1 && brtBus.active && brtBus.state !== 'cooldown') {
        const gapToBus = brtBus.x - c.mesh.position.x;
        if (brtBus.z > 4.10) {
          if (gapToBus > 4.2 && gapToBus < 15.5) {
            if (gapToBus < 9.4) {
              targetSpeed = 0;
            } else {
              const busRefSpd = Math.max(0.6, brtBus.speed);
              const yieldSpd = busRefSpd * ((gapToBus - 9.2) / 6.3);
              if (yieldSpd < targetSpeed) targetSpeed = Math.max(0, yieldSpd);
            }
          }
        } else if (brtBus.state === 'closing' || brtBus.state === 'departing') {
          if (gapToBus >= 7.2 && gapToBus < 16.0) {
            if (gapToBus < 9.6) {
              targetSpeed = 0;
            } else {
              const yieldSpd = 1.2 * ((gapToBus - 9.4) / 6.6);
              if (yieldSpd < targetSpeed) targetSpeed = Math.max(0, yieldSpd);
            }
          }
        }
      }

      const accelRate = targetSpeed < c.curSpeed ? 9.5 : 4.2;
      c.curSpeed += (targetSpeed - c.curSpeed) * Math.min(1, dt * accelRate);
      if (c.curSpeed < 0.03 && targetSpeed === 0) c.curSpeed = 0;

      c.mesh.position.x += c.dir * c.curSpeed * dt;
      if (c.dir > 0 && c.mesh.position.x > c.limit) {
        let minX = -c.limit + 12.0;
        for (let j = 0; j < trafficCars.length; j++) {
          if (i !== j && trafficCars[j].dir === 1) {
            if (trafficCars[j].mesh.position.x < minX) minX = trafficCars[j].mesh.position.x;
          }
        }
        if (brtBus.active && brtBus.state !== 'cooldown' && brtBus.x < minX) minX = brtBus.x;
        c.mesh.position.x = Math.min(-c.limit, minX - 12.0);
      } else if (c.dir < 0 && c.mesh.position.x < -c.limit) {
        let maxX = c.limit - 12.0;
        for (let j = 0; j < trafficCars.length; j++) {
          if (i !== j && trafficCars[j].dir === -1) {
            if (trafficCars[j].mesh.position.x > maxX) maxX = trafficCars[j].mesh.position.x;
          }
        }
        c.mesh.position.x = Math.max(c.limit, maxX + 12.0);
      }

      // Lampu depan & lampu rem mobil menyala serempak dengan siklus senja/malam kota
      const carBraking = targetSpeed < c.curSpeed - 0.25 || c.curSpeed < 0.35;
      if (c.hlMat) c.hlMat.emissiveIntensity = heroLightsOn ? 2.4 : 0.35;
      if (c.brkMat) c.brkMat.emissiveIntensity = carBraking ? 3.0 : (heroLightsOn ? 1.0 : 0.2);
    }

    // B) Pergerakan Motor & Vespa di Sub-Lajur Khusus Motor (Z = 4,95 m & Z = 10,55 m) — 100% Bebas Tabrakan dengan Mobil, Bus & Sesama Motor!
    for (let i = 0; i < trafficMotos.length; i++) {
      const m = trafficMotos[i];
      let targetSpd = checkRedLightSpeedLimit(m.mesh.position.x, m.dir, m.speed, t);

      // 1) Jaga jarak aman terhadap semua motor lain di arah lajur yang sama
      for (let j = 0; j < trafficMotos.length; j++) {
        if (i === j) continue;
        const other = trafficMotos[j];
        if (other.dir !== m.dir) continue;
        const gap = (other.mesh.position.x - m.mesh.position.x) * m.dir;
        if (gap > 0 && gap < 10.0) {
          if (gap < 5.4) {
            targetSpd = 0;
          } else {
            const followSpd = (other.curSpeed !== undefined ? other.curSpeed : other.speed) * ((gap - 5.2) / 4.8);
            if (followSpd < targetSpd) targetSpd = Math.max(0, followSpd);
          }
        }
      }

      // 2) Jaga jarak aman dari Bus Metro Jabar Trans saat bus berada di Lajur 1 atau sedang keluar/masuk teluk halte
      if (m.dir === 1 && brtBus.active && brtBus.state !== 'cooldown') {
        const busInOrMerging = (brtBus.z > 3.60) || (brtBus.state === 'braking') || (brtBus.state === 'closing') || (brtBus.state === 'departing');
        if (busInOrMerging) {
          const gapBus = brtBus.x - m.mesh.position.x;
          if (gapBus > 4.0 && gapBus < 14.5) {
            if (gapBus < 8.2) {
              targetSpd = 0;
            } else {
              const busSpd = Math.max(0.6, brtBus.speed);
              const yieldSpd = busSpd * ((gapBus - 8.0) / 6.5);
              if (yieldSpd < targetSpd) targetSpd = Math.max(0, yieldSpd);
            }
          }
        }
      }

      const accelRate = targetSpd < m.curSpeed ? 10.0 : 4.5;
      m.curSpeed += (targetSpd - m.curSpeed) * Math.min(1, dt * accelRate);
      if (m.curSpeed < 0.03 && targetSpd === 0) m.curSpeed = 0;
      m.mesh.position.x += m.dir * m.curSpeed * dt;

      // Gerakan keseimbangan halus di dalam sub-lajur motor (tidak keluar dari sub-lajurnya)
      const moveFactor = Math.min(1, m.curSpeed / 3.5);
      const wave = Math.sin(t * 1.4 + m.phase) * m.weaveAmp * moveFactor;
      const waveDeriv = Math.cos(t * 1.4 + m.phase) * m.weaveAmp * 1.4 * moveFactor;
      m.mesh.position.z = m.baseZ + wave;
      const baseYaw = m.dir === 1 ? 0 : Math.PI;
      m.mesh.rotation.y = baseYaw - m.dir * waveDeriv * 0.14;
      m.mesh.rotation.x = m.dir * waveDeriv * 0.18;

      // Wrap-around aman di ujung jalan (-55 m / +55 m) dengan menjaga jarak minimal 11 m di belakang motor paling ujung
      if (m.dir > 0 && m.mesh.position.x > m.limit) {
        let minX = -m.limit + 11.0;
        for (let j = 0; j < trafficMotos.length; j++) {
          if (i !== j && trafficMotos[j].dir === 1 && trafficMotos[j].mesh.position.x < minX) {
            minX = trafficMotos[j].mesh.position.x;
          }
        }
        if (brtBus.active && brtBus.state !== 'cooldown' && brtBus.x < minX) minX = brtBus.x;
        m.mesh.position.x = Math.min(-m.limit, minX - 11.0);
      } else if (m.dir < 0 && m.mesh.position.x < -m.limit) {
        let maxX = m.limit - 11.0;
        for (let j = 0; j < trafficMotos.length; j++) {
          if (i !== j && trafficMotos[j].dir === -1 && trafficMotos[j].mesh.position.x > maxX) {
            maxX = trafficMotos[j].mesh.position.x;
          }
        }
        m.mesh.position.x = Math.max(m.limit, maxX + 11.0);
      }

      // Lampu depan motor & lampu rem LED belakang
      const motoBraking = targetSpd < m.curSpeed - 0.25 || m.curSpeed < 0.3;
      if (m.hlMat) m.hlMat.emissiveIntensity = heroLightsOn ? 2.2 : 0.35;
      if (m.brkMat) m.brkMat.emissiveIntensity = motoBraking ? 3.0 : (heroLightsOn ? 1.0 : 0.2);
    }

    // C) Pergerakan Sepeda di Jalur Khusus Sepeda Hijau (Mematuhi Lampu Merah & Jaga Jarak Antar-Sepeda)
    for (let i = 0; i < trafficBikes.length; i++) {
      const b = trafficBikes[i];
      let bikeSpd = checkRedLightSpeedLimit(b.mesh.position.x, b.dir, b.speed, t);
      for (let j = 0; j < trafficBikes.length; j++) {
        if (i === j) continue;
        const other = trafficBikes[j];
        if (other.dir !== b.dir) continue;
        const gap = (other.mesh.position.x - b.mesh.position.x) * b.dir;
        if (gap > 0 && gap < 6.5) {
          bikeSpd = gap < 3.5 ? 0 : Math.min(bikeSpd, other.speed * ((gap - 3.3) / 3.2));
        }
      }
      b.mesh.position.x += b.dir * bikeSpd * dt;
      const sway = (bikeSpd > 0.2) ? Math.sin(t * 4.2 + b.phase) * 0.035 : 0;
      b.mesh.rotation.x = sway;
      if (b.dir > 0 && b.mesh.position.x > b.limit) b.mesh.position.x = -b.limit;
      else if (b.dir < 0 && b.mesh.position.x < -b.limit) b.mesh.position.x = b.limit;
    }

    // D) Pergerakan Kendaraan di Koridor Jalan Simpang Utara & Selatan (Berbelok Halus dengan Efek Banking)
    for (let i = 0; i < turningVehicles.length; i++) {
      const tv = turningVehicles[i];
      tv.dist += tv.speed * dt;
      if (tv.dist > tv.totalLen) tv.dist -= tv.totalLen;
      const u = Math.min(0.999, Math.max(0.001, tv.dist / tv.totalLen));
      const pos = tv.curve.getPointAt(u);
      const tan = tv.curve.getTangentAt(u).normalize();
      tv.mesh.position.copy(pos);
      const yaw = Math.atan2(-tan.z, tan.x);
      let dYaw = yaw - tv.prevYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      tv.prevYaw = yaw;
      tv.mesh.rotation.y = yaw;
      const targetBank = Math.max(-0.32, Math.min(0.32, (dYaw / Math.max(0.005, dt)) * 0.14));
      tv.mesh.rotation.x += (targetBank - tv.mesh.rotation.x) * Math.min(1, dt * 8.0);
    }

    // E) Siklus Menyala Lampu Lalu Lintas (Hijau 13 dtk -> Kuning 2 dtk -> Merah 7 dtk)
    for (let i = 0; i < trafficLightUnits.length; i++) {
      const tl = trafficLightUnits[i];
      const st = getSignalPhaseState(t, tl.phase);
      const isGreen  = st === 'green';
      const isYellow = st === 'yellow';
      const isRed    = st === 'red';

      tl.green.mat.emissiveIntensity  = isGreen  ? 3.8 : 0.08;
      tl.green.halo.material.opacity  = isGreen  ? 0.88 : 0;
      tl.yellow.mat.emissiveIntensity = isYellow ? 3.8 : 0.08;
      tl.yellow.halo.material.opacity = isYellow ? 0.88 : 0;
      tl.red.mat.emissiveIntensity    = isRed    ? 4.0 : 0.08;
      tl.red.halo.material.opacity    = isRed    ? 0.92 : 0;
    }

    // F) Simulasi Penumpang Halte (Termasuk Pengguna Kursi Roda Disabilitas!) dengan Multi-Waypoint Bebas-Tabrakan Dinding
    const busReadyToBoard = brtBus.active && brtBus.state === 'boarding' && brtBus.doorOpen >= 0.92;
    const rampReadyForWheelchair = busReadyToBoard && (!assist.bridge || assist.bridge.rotation.x >= -0.14);
    // Penumpang turun lebih dulu, bergantian dengan penumpang naik
    const alightGo = busReadyToBoard && !(ann.on && ann.busy && ann.state === 'arrive');
    for (let i = 0; i < alightingPassengers.length; i++) {
      const ap = alightingPassengers[i], am = ap.actor.mesh, as = ap.spec;
      if (ap.actor.mixer) ap.actor.mixer.update(dt);
      if (!brtBus.active) { ap.state = 'gone'; am.visible = false; continue; }
      if (ap.state === 'gone') {
        am.visible = false;
        if (brtBus.state === 'approaching') { ap.state = 'riding'; ap.wait = as.delay; }
        continue;
      }
      am.visible = true;
      if (ap.state === 'riding') {
        const by = brtBus.group ? brtBus.group.rotation.y : 0, cy = Math.cos(by), sy = Math.sin(by);
        am.position.set(brtBus.x + as.cab.x * cy + as.cab.z * sy, 0.295, brtBus.z - as.cab.x * sy + as.cab.z * cy);
        am.rotation.y = Math.PI * 0.5 + by;
        switchActorClip(ap.actor, /Idle/i);
        if (alightGo) {
          ap.wait -= dt;
          if (ap.wait <= 0) { ap.state = 'exiting'; ap.wpIdx = 0; }
        }
      } else if (ap.state === 'exiting') {
        switchActorClip(ap.actor, /Walk/i);
        const wp = ap.wps[ap.wpIdx];
        const dx = wp.x - am.position.x, dz = wp.z - am.position.z, dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const step = Math.min(dist, 1.45 * dt);
          am.position.x += (dx / dist) * step;
          am.position.z += (dz / dist) * step;
          am.position.y += (wp.y - am.position.y) * Math.min(1, dt * 8.0);
          const want = Math.atan2(dx, dz);
          let dr = want - am.rotation.y;
          while (dr > Math.PI) dr -= Math.PI * 2;
          while (dr < -Math.PI) dr += Math.PI * 2;
          am.rotation.y += dr * Math.min(1, dt * 9.0);   // belok halus, tidak patah
        } else if (++ap.wpIdx >= ap.wps.length) {
          ap.state = 'gone'; am.visible = false;
        }
      }
    }
    // Penumpang naik baru boleh bergerak setelah semua penumpang turun melewati pintu (wpIdx >= 3 = sudah di peron)
    const alightClear = alightingPassengers.every(a => a.state === 'gone' || (a.state === 'exiting' && a.wpIdx >= 3));
    for (let i = 0; i < haltePassengers.length; i++) {
      const hp = haltePassengers[i];
      const m = hp.actor.mesh;
      const s = hp.spec;
      const moveClip = s.isWheelchairUser ? s.waitAnim : /Walk/i;
      const moveSpeed = s.isWheelchairUser ? 1.32 : 1.55;

      if (!brtBus.active && hp.state !== 'waiting') {
        hp.state = 'waiting';
        hp.wpIdx = 0;
        m.position.set(s.waitX, s.waitY, s.waitZ);
        m.rotation.y = s.waitRy;
        switchActorClip(hp.actor, s.waitAnim);
      }

      if (hp.state === 'waiting') {
        m.position.set(s.waitX, s.waitY, s.waitZ);
        m.rotation.y = s.waitRy;
        switchActorClip(hp.actor, s.waitAnim);
        const canStartBoarding = s.isWheelchairUser ? rampReadyForWheelchair : (busReadyToBoard && alightClear);
        if (canStartBoarding) {
          hp.state = 'to_door';
          hp.wpIdx = 0;
          hp.boardWait = s.boardDelay || 0;
        }
      } else if (hp.state === 'to_door') {
        if (hp.boardWait > 0 || (s.isWheelchairUser && !rampReadyForWheelchair)) {
          hp.boardWait = Math.max(0, hp.boardWait - dt);
          switchActorClip(hp.actor, s.waitAnim);
        } else {
          // Ikuti daftar waypoint bebas-hambatan menuju pintu bus / jembatan ramp 0 derajat
          switchActorClip(hp.actor, moveClip);
          const wps = s.boardWaypoints;
          const wp = wps[hp.wpIdx];
          const dx = wp.x - m.position.x, dz = wp.z - m.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const step = Math.min(dist, moveSpeed * dt);
            m.position.x += (dx / dist) * step;
            m.position.z += (dz / dist) * step;
            m.position.y += (wp.y - m.position.y) * Math.min(1, dt * 9.0);
            m.rotation.y = Math.atan2(dx, dz);
          } else {
            hp.wpIdx++;
            if (hp.wpIdx >= wps.length) {
              hp.state = 'entering_cabin';
            }
          }
        }
      } else if (hp.state === 'entering_cabin') {
        // Melangkah / menggelinding masuk dari ambang pintu ke kursi atau Plasa Kursi Roda Biru di dalam kabin Bus Metro Jabar Trans
        switchActorClip(hp.actor, moveClip);
        const tx = brtBus.x + s.cabinX;
        const tz = brtBus.z + s.cabinZ;
        const dx = tx - m.position.x, dz = tz - m.position.z;
        const dist = Math.hypot(dx, dz);
        m.position.y = 0.295;
        if (dist > 0.07) {
          const step = Math.min(dist, (s.isWheelchairUser ? 1.40 : 1.65) * dt);
          m.position.x += (dx / dist) * step;
          m.position.z += (dz / dist) * step;
          m.rotation.y = Math.atan2(dx, dz);
        } else {
          hp.state = 'on_bus';
          switchActorClip(hp.actor, s.cabinAnim || /Sitting/i);
        }
      } else if (hp.state === 'on_bus') {
        const busYaw = brtBus.group ? brtBus.group.rotation.y : 0;
        const cosY = Math.cos(busYaw), sinY = Math.sin(busYaw);
        m.position.x = brtBus.x + s.cabinX * cosY + s.cabinZ * sinY;
        m.position.z = brtBus.z - s.cabinX * sinY + s.cabinZ * cosY;
        m.position.y = 0.295;
        m.rotation.y = s.cabinRy + busYaw;
        switchActorClip(hp.actor, s.cabinAnim || /Sitting/i);

        // Setelah bus berangkat jauh meninggalkan halte (X > 34 m), hadirkan kembali penumpang (kursi roda naik lewat Ramp Beton 1:12 Sisi Kanan!)
        if (brtBus.state === 'cooldown' || (brtBus.state === 'departing' && brtBus.x > 34.0)) {
          hp.state = 'returning';
          hp.wpIdx = 0;
          const startWp = s.returnWaypoints[0];
          m.position.set(startWp.x, startWp.y, startWp.z);
          switchActorClip(hp.actor, moveClip);
        }
      } else if (hp.state === 'returning') {
        // Ikuti waypoint koridor depan peron atau Ramp Beton Disabilitas 1:12 Sisi Kanan sehingga 100% bebas dari dinding kaca halte!
        switchActorClip(hp.actor, moveClip);
        const rWps = s.returnWaypoints;
        const wp = rWps[hp.wpIdx];
        const dx = wp.x - m.position.x, dz = wp.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const step = Math.min(dist, (s.isWheelchairUser ? 1.25 : 1.45) * dt);
          m.position.x += (dx / dist) * step;
          m.position.z += (dz / dist) * step;
          m.position.y += (wp.y - m.position.y) * Math.min(1, dt * 8.0);
          m.rotation.y = Math.atan2(dx, dz);
        } else {
          hp.wpIdx++;
          if (hp.wpIdx >= rWps.length) {
            m.position.set(s.waitX, s.waitY, s.waitZ);
            m.rotation.y = s.waitRy;
            hp.state = 'waiting';
            switchActorClip(hp.actor, s.waitAnim);
          }
        }
      }
    }

    // Putaran roda & ayunan tangan kursi roda prosedural sesuai jarak tempuh
    if (wcUserRef && wcUserRef.userData.wheels) {
      const wcUserGroup = wcUserRef;
      const ud = wcUserGroup.userData;
      const mv = Math.hypot(wcUserGroup.position.x - ud.last.x, wcUserGroup.position.z - ud.last.z);
      ud.last.set(wcUserGroup.position.x, 0, wcUserGroup.position.z);
      if (mv > 0 && mv < 1.0) {
        ud.wheels.forEach((w, i) => { w.rotation.x += mv / (i < 2 ? 0.30 : 0.075); });
        ud.arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 6 + i * Math.PI) * 0.25; });
      } else {
        ud.arms.forEach(a => { a.rotation.x *= 0.85; });
      }
    }

    // G) Animasi Pejalan Kaki Trotoar, Penyeberang Zebra Cross Terkunci Interlock, & Warga Jogging Taman
    // Penyeberang mulai berjalan dari trotoar HANYA pada awal fase MERAH (masih tersisa >= 6 dtk merah untuk menyeberang 13,8 m dengan aman),
    // saat zebra cross bersih dari kendaraan, dan tidak ada bus yang sedang mendekat menuju halte.
    const sigHalte = getSignalPhaseState(t, 0);
    const cycHalte = t % 26.0;
    const redHasEnoughTime = brtBus.active
      ? (brtBus.state === 'boarding' && brtBus.timer > 18.5 && brtBus.timer <= 24.0)
      : (cycHalte >= 17.3 && cycHalte <= 20.0);
    const pedSafeEntryWindow = (sigHalte === 'red') && redHasEnoughTime && !isVehicleOnZebraCross();
    for (let i = 0; i < charActors.length; i++) {
      const a = charActors[i];
      if (a.mixer) a.mixer.update(dt);

      // 1. Pejalan kaki koridor trotoar
      if (a.walk) {
        const w = a.walk;
        if (w.axis === 'x') {
          a.mesh.position.x += w.dir * w.speed * dt;
          if (w.dir > 0 && a.mesh.position.x > w.max) { w.dir = -1; a.mesh.rotation.y = -Math.PI / 2; }
          else if (w.dir < 0 && a.mesh.position.x < w.min) { w.dir = 1; a.mesh.rotation.y = Math.PI / 2; }
        } else {
          a.mesh.position.z += w.dir * w.speed * dt;
          if (w.dir > 0 && a.mesh.position.z > w.max) { w.dir = -1; a.mesh.rotation.y = Math.PI; }
          else if (w.dir < 0 && a.mesh.position.z < w.min) { w.dir = 1; a.mesh.rotation.y = 0; }
        }
      }

      // 2. Penyeberang Zebra Cross Halte (Mulai menyeberang hanya pada awal lampu merah saat Zebra Cross bersih dari kendaraan!)
      if (a.crosswalk) {
        const cw = a.crosswalk;
        if (cw.cooldown > 0) cw.cooldown = Math.max(0, cw.cooldown - dt);
        const atSidewalk = (cw.dir > 0 && a.mesh.position.z <= cw.zNorth + 0.08) || (cw.dir < 0 && a.mesh.position.z >= cw.zSouth - 0.08);
        const canWalk = !atSidewalk || (pedSafeEntryWindow && !(cw.cooldown > 0));
        if (canWalk) {
          switchActorClip(a, /Walk/i);
          a.mesh.position.y = (a.mesh.position.z > 1.65 && a.mesh.position.z < 14.25) ? 0.065 : 0.16;
          a.mesh.position.z += cw.dir * cw.speed * dt;
          a.mesh.rotation.y = cw.dir > 0 ? 0 : Math.PI;
          if (cw.dir > 0 && a.mesh.position.z >= cw.zSouth) {
            a.mesh.position.z = cw.zSouth;
            cw.dir = -1;
            cw.cooldown = 3.0;
            a.mesh.rotation.y = Math.PI;
          } else if (cw.dir < 0 && a.mesh.position.z <= cw.zNorth) {
            a.mesh.position.z = cw.zNorth;
            cw.dir = 1;
            cw.cooldown = 3.0;
            a.mesh.rotation.y = 0;
          }
        } else {
          a.mesh.position.y = 0.16;
          a.mesh.rotation.y = cw.dir > 0 ? 0 : Math.PI;
          switchActorClip(a, /Idle|Standing/i);
        }
      }

      // 3. Warga Jogging Mengelilingi Bundaran Taman Air Mancur
      if (a.orbit) {
        const ob = a.orbit;
        ob.angle += ob.speed * dt;
        const nx = ob.cx + Math.cos(ob.angle) * ob.rx;
        const nz = ob.cz + Math.sin(ob.angle) * ob.rz;
        const dx = -Math.sin(ob.angle) * ob.rx;
        const dz =  Math.cos(ob.angle) * ob.rz;
        a.mesh.position.set(nx, 0.06, nz);
        a.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }

    // H) Animasi Air Mancur Taman, Ayunan & Jungkat-Jungkit Taman Bermain
    for (let j = 0; j < townAnimatedProps.fountainJets.length; j++) {
      const fj = townAnimatedProps.fountainJets[j];
      const u = (t * 1.15 + fj.phase) % 1.0;
      const r = 0.12 + u * 1.45;
      const y = 1.82 + (4.2 * u * (1 - u)) - u * 1.35;
      fj.mesh.position.set(Math.cos(fj.angle) * r, y, Math.sin(fj.angle) * r);
      fj.mesh.scale.setScalar(0.7 + 0.6 * Math.sin(u * Math.PI));
    }
    for (let r = 0; r < townAnimatedProps.fountainRings.length; r++) {
      const fr = townAnimatedProps.fountainRings[r];
      const u = (t * 0.65 + fr.phase) % 1.0;
      fr.mesh.scale.setScalar(1.0 + u * 3.4);
      fr.mesh.material.opacity = (1.0 - u) * 0.55;
    }
    for (let s = 0; s < townAnimatedProps.swingPivots.length; s++) {
      const sw = townAnimatedProps.swingPivots[s];
      sw.pivot.rotation.x = Math.sin(t * 2.4 + sw.phase) * 0.42;
    }
    for (let b = 0; b < townAnimatedProps.seesawBeams.length; b++) {
      const sb = townAnimatedProps.seesawBeams[b];
      sb.beam.rotation.z = Math.sin(t * 1.8 + sb.phase) * 0.22;
    }
  }

  // ---------- 6. X-Ray: label 3D terstruktur bebas-tabrakan & tabel info jalur kabel ----------
  function makeTag(title, lines, hex, small) {
    const W = 620, lh = 33, H = (small ? 52 : 66) + lines.length * lh;
    const [cv, c] = newCanvas(W, H);
    const fit = (txt, wt, fam, size, maxW) => {
      while (size > 14) { c.font = wt + ' ' + size + 'px ' + fam; if (c.measureText(txt).width <= maxW) break; size--; }
    };
    c.fillStyle = 'rgba(8,14,26,0.94)'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 12); c.fill();
    c.strokeStyle = hex; c.lineWidth = 2.5; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 12); c.stroke();
    c.fillStyle = hex; c.fillRect(4, 4, 12, H - 8);
    c.textAlign = 'left'; c.fillStyle = '#f8fafc';
    fit(title, 700, '"Space Grotesk", sans-serif', small ? 31 : 35, W - 52); c.fillText(title, 32, small ? 43 : 48);
    lines.forEach((ln, i) => {
      c.fillStyle = i === 0 ? hex : '#cbd5e1';
      fit(ln, 600, '"JetBrains Mono", monospace', 24, W - 52);
      c.fillText(ln, 32, (small ? 43 : 48) + 35 + i * lh);
    });
    const tex = toTexture(cv); tex.minFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    const w = small ? 0.68 : 0.82;
    sp.scale.set(w, w * H / W, 1); sp.renderOrder = 12;
    return sp;
  }

  function rebuildXray() {
    circuitLabelsGroup.children.slice().forEach(ch => { circuitLabelsGroup.remove(ch); if (ch.material) { if (ch.material.map) ch.material.map.dispose(); ch.material.dispose(); } });
    // Pastikan posisi grup label berada di (0,0,0) dan seluruh koordinat target memakai offset DZ_SHELTER secara presisi
    circuitLabelsGroup.position.set(0, 0, 0);
    const DZ = DZ_SHELTER;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    // 10 Kartu Komponen disusun melingkar rapi di luar kerangka halte (Atas, Sayap Kiri, Sayap Kanan, dan Bawah) agar 0% bertumpukan!
    const comps = [
      // Baris Atas (Di atas kanopi PLTS, Y = 3,75 .. 3,95 m)
      ['1. PV SURYA 4×350 Wp',  ['1.400 Wp · 10° Utara', 'PV1-F 2×6 mm² · Fuse 15 A'],   '#06b6d4', V(-2.35, 3.88, -0.15 + DZ), V(-1.05, 3.22, -0.10 + DZ)],
      ['4. LED LINIER & RADAR', ['24V DC · 25 W · Redup Otomatis', 'Radar 24 GHz + Sensor LDR'], '#f59e0b', V(-0.15, 3.92,  0.35 + DZ), V(-1.10, 2.72, -0.07 + DZ)],
      ['3. LAYAR PIDS 43"',     ['24V DC · 60 W · Info KRL/BRT', 'Kabel NYY 2×1,5 + Cat6'],      '#6366f1', V( 1.95, 3.88,  0.35 + DZ), V( 0.45, 2.28,  0.18 + DZ)],
      ['5. SIRENE SOS ATAP',    ['LED Bar + Beacon Putar 24V', 'Jalur Talang Belakang'],       '#fb7185', V( 3.78, 3.72,  0.05 + DZ), V( 2.76, 3.05, -0.07 + DZ)],

      // Sayap Kiri Halte (X = -3,85 m, berurutan vertikal Y = 2,75 -> 1,92 -> 1,08 m)
      ['5. CCTV BULLET 4K',     ['PoE 48V · 7 W · Sudut Lebar', 'UTP Cat6 Outdoor'],           '#38bdf8', V(-3.88, 2.78,  0.92 + DZ), V(-2.65, 2.68,  0.88 + DZ)],
      ['2. KABINET DAYA IP66',  ['MPPT 48V/40A · LiFePO4 4,8 kWh', 'Inverter 1 kW · SPD · ELCB'], '#10b981', V(-3.88, 1.92, -0.65 + DZ), V(-2.28, 1.70, -0.96 + DZ)],
      ['2. STOP KONTAK & USB',  ['220V AC 2× · USB-C PD 30 W', 'NYM 3×2,5 mm² · ELCB 30 mA'],  '#0ea5e9', V(-3.88, 1.05, -0.45 + DZ), V(-1.58, 1.02, -0.88 + DZ)],

      // Sayap Kanan & Bawah Tengah Halte (berurutan rapi tanpa menutupi penumpang)
      ['5. CCTV DOME 360°',     ['PoE 48V · 7 W · PTZ 4K', 'UTP Cat6 via Cable Tray'],         '#7dd3fc', V( 3.78, 2.78, -0.55 + DZ), V( 0.70, 2.58, -0.575 + DZ)],
      ['5. WARNING TOUCH',      ['PoE 48V · 12 W · Sensor Tepi', 'Ultrasonik + Buzzer 85 dB'], '#ef4444', V( 3.78, 1.85,  1.08 + DZ), V( 2.75, 1.95,  1.084 + DZ)],
      ['5. TOMBOL DARURAT SOS', ['VoIP SIP · Interkom 112', 'PoE 48V · Kabel UTP Cat6'],       '#f43f5e', V( 0.00, 0.56,  1.45 + DZ), V( 0.00, 1.35, -1.05 + DZ)],
    ];

    // 5 Lencana Ringkas Jalur Sirkuit di Sepanjang Talang Kabel Belakang (Y = 3,32 m, berjarak merata di sumbu X)
    const circuits = [
      ['JALUR 1 · PV → MPPT',        ['48V DC · PV1-F 2×6 mm²'],   '#06b6d4', V(-2.15, 3.32, -1.08 + DZ)],
      ['JALUR 2 · STOP KONTAK',      ['220V AC · NYM 3×2,5 mm²'],  '#0ea5e9', V(-1.08, 3.32, -1.08 + DZ)],
      ['JALUR 3 · LAYAR PIDS',       ['24V DC · NYY + Cat6'],      '#6366f1', V( 0.00, 3.32, -1.08 + DZ)],
      ['JALUR 4 · LED & RADAR',      ['24V DC · NYY 2×1,5 mm²'],   '#f59e0b', V( 1.08, 3.32, -1.08 + DZ)],
      ['JALUR 5 · CCTV & SENSOR',    ['48V PoE · UTP Cat6'],       '#f43f5e', V( 2.15, 3.32, -1.08 + DZ)],
    ];

    const addLeader = (a, b, hex) => {
      const elbow = new THREE.Vector3(a.x * 0.35 + b.x * 0.65, a.y, a.z * 0.35 + b.z * 0.65);
      const pts = [a, elbow, elbow, b];
      const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: hex, depthTest: false, transparent: true, opacity: 0.88 }));
      l.renderOrder = 11;
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), new THREE.MeshBasicMaterial({ color: hex, depthTest: false }));
      d.position.copy(b); d.renderOrder = 11;
      circuitLabelsGroup.add(l, d);
    };
    comps.forEach(([t, ln, hex, at, to]) => {
      const s = makeTag(t, ln, hex, false); s.position.copy(at); circuitLabelsGroup.add(s);
      addLeader(at, to, new THREE.Color(hex));
    });
    circuits.forEach(([t, ln, hex, at]) => { const s = makeTag(t, ln, hex, true); s.position.copy(at); circuitLabelsGroup.add(s); });

    // Tabel info jalur kabel (HTML bebas-tabrakan di kiri bawah)
    const rows = [
      ['#06b6d4', '1', 'PV → MPPT', '48 V DC', 'PV1-F 2×6 mm²', 'Fuse DC 15 A', '1.400 Wp'],
      ['#0ea5e9', '2', 'Kabinet → Stop kontak', '220 V AC / 5 V DC', 'NYM 3×2,5 mm²', 'ELCB 30 mA', '≤ 300 W'],
      ['#6366f1', '3', 'Kabinet → PIDS', '24 V DC + data', 'NYY 2×1,5 + Cat6', 'MCB 6 A', '60 W'],
      ['#f59e0b', '4', 'Kabinet → LED & radar', '24 V DC', 'NYY 2×1,5 mm²', 'MCB 4 A', '25 W'],
      ['#f43f5e', '5', 'Kabinet → CCTV, SOS & sensor', '48 V PoE', 'UTP Cat6 outdoor', 'Switch PoE 120 W', '31 W'],
    ];
    const box = document.createElement('div');
    box.id = 'xray-legend'; box.hidden = true;
    box.innerHTML = '<div class="xr-h"><span>Info Jalur Kabel Kelistrikan Halte</span><span class="xr-badge">5 Sirkuit Terisolasi</span></div>' +
      '<div class="xr-tbl-wrap"><table><thead><tr><th>No</th><th>Jalur Sirkuit</th><th>Tegangan</th><th>Spesifikasi Kabel</th><th>Proteksi</th><th>Daya</th></tr></thead><tbody>' +
      rows.map(r => `<tr><td class="xr-num"><i style="background:${r[0]}">${r[1]}</i></td><td class="xr-path">${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td class="xr-pow">${r[6]}</td></tr>`).join('') +
      `</tbody></table></div><div class="xr-f"><span>Beban rata-rata halte: <b>${SOLAR_DATA.load_wh.toLocaleString('id-ID')} Wh/hari</b></span><span>Kapasitas baterai LiFePO4: <b>${(SOLAR_DATA.battery_wh / 1000).toFixed(1).replace('.', ',')} kWh</b></span></div>`;
    document.body.appendChild(box);

    const _tx = toggleXrayMode;
    toggleXrayMode = function () { _tx.apply(this, arguments); box.hidden = !isXrayMode; };
  }

  // ---------- 7. Warning Touch: sensor tepi + buzzer + lampu LED ----------
  const alarm = { on: false, mods: [], units: [], zone: null, timer: null, btn: null };

  function glowTexture() {
    const [cv, c] = newCanvas(64, 64);
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,90,70,1)'); g.addColorStop(0.35, 'rgba(255,30,30,0.55)'); g.addColorStop(1, 'rgba(255,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return toTexture(cv);
  }
  function plateTexture() {
    const [cv, c] = newCanvas(512, 192);
    c.fillStyle = '#facc15'; c.fillRect(0, 0, 512, 192);
    // Pita chevron hazard di tepi atas & bawah
    c.fillStyle = '#111827';
    for (let x = -40; x < 540; x += 36) {
      c.beginPath();
      c.moveTo(x, 0); c.lineTo(x + 18, 0); c.lineTo(x + 6, 20); c.lineTo(x - 12, 20); c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(x, 172); c.lineTo(x + 18, 172); c.lineTo(x + 6, 192); c.lineTo(x - 12, 192); c.closePath(); c.fill();
    }
    drawWarningTriangle(c, 42, 48, 30, '#111827', '#facc15', '!');
    c.fillStyle = '#111827'; c.textAlign = 'center';
    c.font = '800 30px "Space Grotesk", sans-serif';
    c.fillText('PERINGATAN: SENSOR TEPI PERON', 272, 58);
    c.font = '700 22px "Space Grotesk", sans-serif';
    c.fillStyle = '#0f172a';
    c.fillText('WARNING TOUCH · SISTEM OTOMATIS', 256, 92);

    // Kotak merah penegasan "jangan pencet/sentuh sembarangan"
    c.fillStyle = '#dc2626';
    c.beginPath(); c.roundRect(24, 110, 464, 48, 8); c.fill();
    c.fillStyle = '#ffffff'; c.font = '800 19px "Space Grotesk", sans-serif';
    c.fillText('HATI-HATI! JANGAN DISENTUH / DIPENCET SEMBARANGAN', 256, 141);
    return toTexture(cv);
  }

  // Unit peringatan di kolom depan: strobo merah, kisi buzzer, 2 transduser ultrasonik
  function makeAlarmUnit(x, phase, glowTex, plateTex) {
    const g = new THREE.Group(), steel = steelMat(), metal = inoxMat();
    g.position.set(x, 1.95, 1.084 + DZ_SHELTER);                     // menempel di muka kolom depan yang baru
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.06), steel); body.castShadow = true; g.add(body);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.008, 0.09), steel);   // visor anti-vandal
    visor.position.set(0, 0.134, 0.03); g.add(visor);
    [-0.05, 0.05].forEach(sx => [-0.115, 0.115].forEach(sy => {                      // baut tamper-proof
      const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 6), metal);
      sc.rotation.x = Math.PI / 2; sc.position.set(sx, sy, 0.031); g.add(sc);
    }));
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.016, 20), metal);
    collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.085, 0.034); g.add(collar);
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x5a0a0a, emissive: 0xff2a1a, emissiveIntensity: 0.02, roughness: 0.2, transparent: true, opacity: 0.94 });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.038, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
    lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.085, 0.042); g.add(lens);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(0, 0.085, 0.09); halo.scale.setScalar(0.3); g.add(halo);
    const light = new THREE.PointLight(0xff2a1a, 0, 3.2); light.position.set(0, 0.085, 0.14); g.add(light);
    for (let i = 0; i < 5; i++) {                                    // kisi buzzer
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.006), metal);
      bar.position.set(0, -0.002 + i * 0.009, 0.033); g.add(bar);
    }
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.04), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }));
    plate.position.set(0, -0.05, 0.0305); g.add(plate);
    [-0.028, 0.028].forEach(sx => {                                  // sensor ultrasonik, menghadap depan-bawah
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 18), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.3, metalness: 0.8 }));
      t.rotation.x = Math.PI / 2 + 0.35; t.position.set(sx, -0.105, 0.04);
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: 0x05070a }));
      eye.rotation.x = -Math.PI / 2; eye.position.y = 0.0112; t.add(eye);
      g.add(t);
    });
    alarm.units.push({ mat: lensMat, halo, light, phase });
    return g;
  }

  function buildEdgeAlarm() {
    // a) deret modul LED tertanam di puncak kanstin (satu modul per segmen kanstin)
    const housing = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.4, metalness: 0.7 });
    let n = 0;
    for (let kx = -3.75; kx <= 3.35; kx += 0.50) {
      if (kx >= 1.30 && kx <= 2.45) continue;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.010, 0.09), housing);
      base.position.set(kx, 0.1925, 1.64);
      const m = new THREE.MeshStandardMaterial({ color: 0x3a0707, emissive: 0xff1a1a, emissiveIntensity: 0, roughness: 0.25 });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.006, 0.055), m);
      led.position.set(kx, 0.1985, 1.64);
      shelterGroup.add(base, led);
      alarm.mods.push(m); n++;
    }
    // b) dua unit sensor + strobo + buzzer di kolom depan
    const glow = glowTexture(), plate = plateTexture();
    shelterGroup.add(makeAlarmUnit(-2.75, 0, glow, plate), makeAlarmUnit(2.75, 0.6, glow, plate));
    // c) zona deteksi: pita merah tipis di lantai yang berdenyut saat aktif
    alarm.zone = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    alarm.zone.rotation.x = -Math.PI / 2; alarm.zone.position.set(-0.2, 0.207, 1.40);
    shelterGroup.add(alarm.zone);
    // d) area klik: seluruh deretan ubin peringatan di tepi peron
    const hit = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.1, 0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.set(-0.2, 0.23, 1.40); shelterGroup.add(hit);
    targets.push({ obj: hit, fn: () => window.toggleEdgeAlarm() });
  }

  function alarmBeeps() { [0, 0.2, 0.4].forEach(s => beep(2900, s, 0.12, 'square', 0.05)); }
  window.toggleEdgeAlarm = function (force) {
    alarm.on = typeof force === 'boolean' ? force : !alarm.on;
    clearInterval(alarm.timer);
    if (alarm.on) { alarmBeeps(); alarm.timer = setInterval(alarmBeeps, 1200); }
    if (alarm.btn) {
      alarm.btn.classList.toggle('rf-on', alarm.on);
      alarm.btn.querySelector('b').textContent = alarm.on ? 'Nyala' : 'Mati';
    }
    showToast(alarm.on
      ? 'WARNING TOUCH AKTIF: Sensor tepi peron mendeteksi pelanggaran batas aman! Strobo & buzzer berbunyi. (Catatan: sensor otomatis, hati-hati jangan disentuh/dipencet sembarangan).'
      : 'Batas peron kembali aman. Sensor Warning Touch dalam mode siaga otomatis.');
  };
  window.triggerEdgeBuzzer = window.toggleEdgeAlarm;

  function alarmTick(t) {
    const on = alarm.on;
    alarm.mods.forEach((m, i) => {                                   // gelombang lampu berlari di sepanjang tepi
      const w = on ? 0.12 + 0.88 * Math.pow(Math.max(0, Math.sin(t * 7 - i * 0.55)), 2) : 0;
      m.emissiveIntensity = w * 3.2;
    });
    alarm.units.forEach(u => {                                       // strobo kedip ganda, bergantian kiri-kanan
      const c = (t + u.phase) % 1.2, lit = on && (c < 0.1 || (c > 0.2 && c < 0.3));
      u.mat.emissiveIntensity = lit ? 5 : (on ? 0.15 : 0.02);
      u.halo.material.opacity = lit ? 1 : 0;
      u.halo.visible = !!lit;
      u.halo.scale.setScalar(lit ? 0.5 : 0.3);
      u.light.intensity = lit ? 2.4 : 0;                             // jumlah lampu konstan (tanpa rekompilasi shader)
    });
    alarm.zone.material.opacity = on ? 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(t * 7)) : 0;
  }

  // ---------- 7b. Tombol panggil bantuan disabilitas ----------
  const STOW = -Math.PI / 2, DEPLOY = 0.0;   // Buka tutup 90° presisi: tegak vertikal 90° saat terlipat (stowed safety barrier), rata horizontal 0° saat terbuka (deployed ke pintu bus)
  const assist = { state: 'idle', t0: 0, btn: null, lampMat: null, bridge: null, mesh: null };

  function speak(txt) { say(txt); }

  function setupAssist() {
    assist.bridge = findAll(shelterGroup, o => o.isGroup && near(o.position.x, 1.88) && near(o.position.y, 0.295) && near(o.position.z, 1.74))[0];
    if (assist.bridge) assist.bridge.rotation.x = STOW;                // jembatan terlipat sampai ada panggilan
    assist.mesh = findAll(shelterGroup, m => isCyl(m, 0.028, 0.02))[0];
    if (!assist.mesh) return;
    assist.lampMat = new THREE.MeshStandardMaterial({ color: 0x14301d, emissive: 0x22c55e, emissiveIntensity: 0 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 10), assist.lampMat);
    lamp.position.set(0.42, 0.97, 0.06); assist.mesh.parent.add(lamp);
    const v = new THREE.Vector3(); shelterGroup.updateMatrixWorld(true); assist.mesh.getWorldPosition(v);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.copy(v); shelterGroup.add(hit);
    targets.push({ obj: hit, fn: () => window.triggerAssistDemo() });
  }

  window.triggerAssistDemo = function () {
    if (assist.state !== 'idle') {
      assist.state = 'idle'; showToast('Panggilan bantuan dibatalkan. Jembatan boarding dilipat kembali.'); return;
    }
    assist.state = 'sent'; assist.t0 = performance.now() / 1000; assistPressUntil = assist.t0 + 0.25;
    beep(1046, 0, 0.18, 'sine', 0.09);
    showToast('Panggilan bantuan dikirim ke petugas halte dan pengemudi bus. Menunggu konfirmasi…');
  };

  function assistTick(t, dt) {
    if (assist.state === 'sent' && t - assist.t0 > 1.6) {
      assist.state = 'ack';
      beep(784, 0, 0.2, 'sine', 0.09); beep(1046, 0.22, 0.3, 'sine', 0.09);
      speak('Permintaan bantuan diterima. Bus menyiapkan ramp.');
      showToast('Bantuan diterima. Bus menyiapkan ramp, jembatan boarding turun. Tetap di area kursi roda.');
    } else if (assist.state === 'ack' && t - assist.t0 > 15) {
      assist.state = 'idle';
    }
    if (assist.bridge) {
      // Mekanisme berurutan:
      // - Saat bus berhenti ('boarding'), tunggu pintu bus terbuka penuh (doorOpen >= 0.98) terlebih dahulu, BARU ramp turun ke 0° (DEPLOY = 0.0)
      // - Saat selesai boarding ('closing'), ramp naik terlebih dahulu kembali ke -90° (STOW = -Math.PI/2), BARU pintu bus tertutup
      const busDoorFullyOpen = brtBus.active && brtBus.state === 'boarding' && brtBus.doorOpen >= 0.98;
      const manualAssistDeploy = (assist.state === 'ack') && (!brtBus.active || brtBus.doorOpen >= 0.98);
      const target = (busDoorFullyOpen || manualAssistDeploy) ? DEPLOY : STOW;
      assist.bridge.rotation.x += (target - assist.bridge.rotation.x) * Math.min(1, dt * 4.2);
      if (Math.abs(target - assist.bridge.rotation.x) < 0.004) {
        assist.bridge.rotation.x = target;
      }
    }
    if (assist.mesh) {
      assist.mesh.position.z = t < assistPressUntil ? 0.052 : 0.062;
      const blink = Math.floor(t * 3) % 2;
      assist.mesh.material.emissiveIntensity = assist.state === 'idle' ? 0.25 : assist.state === 'sent' ? (blink ? 1.6 : 0.2) : 1.2;
    }
    if (assist.lampMat) {
      const sent = assist.state === 'sent';
      assist.lampMat.emissive.setHex(sent ? 0xf59e0b : 0x22c55e);
      assist.lampMat.emissiveIntensity = assist.state === 'idle' ? 0 : sent ? (Math.floor(t * 3) % 2 ? 2.5 : 0.2) : 2.5;
    }
  }

  // ---------- Sirene SOS di atap (pojok kanan): LED bar + beacon berputar ----------
  const SOS_W = 7;   // rad/s ≈ 1,1 putaran per detik
  const sos = { on: false, omega: 0, angle: 0, bar: null, pivots: [], beams: [], leds: [], spots: [], glows: [], base: null, flap: null, greenLed: null, redLed: null };
  let sirenNodes = null;

  function startSiren() {                                             // sirene meraung terus sampai dimatikan
    const a = audio(); if (!a || sirenNodes) return;
    const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(), f = a.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 1000;
    lfo.type = 'triangle'; lfo.frequency.value = 1.1; lg.gain.value = 320;
    f.type = 'lowpass'; f.frequency.value = 2600; g.gain.value = 0;
    lfo.connect(lg); lg.connect(o.frequency); o.connect(f); f.connect(g); g.connect(a.destination);
    const t = a.currentTime;
    g.gain.linearRampToValueAtTime(0.05, t + 0.25); o.start(t); lfo.start(t);
    sirenNodes = { o, lfo, g };
  }
  function stopSiren() {
    if (!sirenNodes || !actx) return;
    const { o, lfo, g } = sirenNodes, t = actx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.3);
    o.stop(t + 0.35); lfo.stop(t + 0.35); sirenNodes = null;
  }

  function beamTexture() {
    const [cv, c] = newCanvas(256, 64);
    const g = c.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(255,70,70,0.95)'); g.addColorStop(0.5, 'rgba(255,30,40,0.35)'); g.addColorStop(1, 'rgba(255,0,30,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 64);
    c.globalCompositeOperation = 'destination-in';
    const v = c.createLinearGradient(0, 0, 0, 64);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = v; c.fillRect(0, 0, 256, 64);
    return toTexture(cv);
  }

  function buildSosBeacon() {
    if (!panicButtonMesh) return;
    const pg = panicButtonMesh.parent;
    if (panicHaloMesh) panicHaloMesh.visible = false;
    pg.children.forEach(c => {                                        // beacon kecil di kotak SOS dipindah ke atap
      if (c.geometry && c.geometry.type === 'CylinderGeometry' &&
        ((near(c.geometry.parameters.radiusTop, 0.032) && near(c.geometry.parameters.height, 0.02)) ||
         (near(c.geometry.parameters.radiusTop, 0.028) && near(c.geometry.parameters.height, 0.046)))) c.visible = false;
    });
    const T = -THREE.MathUtils.degToRad(8.5);
    const roof = shelterGroup.children.find(o => o.isGroup && Math.abs(o.rotation.x - T) < 1e-3 && Math.abs(o.position.y - ROOF_Y) < 1e-3);
    if (!roof) return;

    // light bar ala ambulans di pojok kanan atap, sejajar sisi kanan (di luar deretan panel surya)
    const bar = new THREE.Group(); bar.position.set(2.76, 0.0525, 0); roof.add(bar); sos.bar = bar;
    const dark = new THREE.MeshStandardMaterial({ color: 0x151a22, roughness: 0.4, metalness: 0.7 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 1.12), dark); base.position.y = 0.01;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 1.06), dark); body.position.y = 0.035;
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.0),
      new THREE.MeshPhysicalMaterial({ color: 0xff1030, transparent: true, opacity: 0.5, roughness: 0.12 }));
    lens.position.y = 0.075;
    bar.add(base, body, lens);
    for (let i = 0; i < 8; i++) {                                     // 8 modul LED, berkedip bergantian kiri-kanan (wig-wag)
      const m = new THREE.MeshStandardMaterial({ color: 0x4a0612, emissive: 0xff1030, emissiveIntensity: 0, roughness: 0.3 });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.09), m);
      led.position.set(0, 0.07, -0.42 + i * 0.12); bar.add(led); sos.leds.push(m);
    }
    const tex = beamTexture(), glowTex = glowTexture();
    [-0.40, 0.40].forEach((z, idx) => {                               // dua beacon berputar di kedua ujung
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.05, 16),
        new THREE.MeshPhysicalMaterial({ color: 0xff1030, transparent: true, opacity: 0.6, roughness: 0.1 }));
      dome.position.set(0, 0.125, z); bar.add(dome);
      const pivot = new THREE.Group(); pivot.position.set(0, 0.125, z); bar.add(pivot); sos.pivots.push(pivot);
      pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff5060 })));
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.02, 0.026), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 1, roughness: 0.15 }));
      mirror.position.x = 0.014; mirror.rotation.y = 0.5; pivot.add(mirror);
      [0, Math.PI].forEach(rot => {
        const grp = new THREE.Group(); grp.rotation.y = rot;
        [true, false].forEach(horizontal => {                          // dua bidang bersilang agar beam terlihat dari segala sudut
          const geo = new THREE.PlaneGeometry(1.6, 0.34); geo.translate(0.8, 0, 0);
          if (horizontal) geo.rotateX(-Math.PI / 2);
          const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          grp.add(m); sos.beams.push(m);
        });
        pivot.add(grp);
      });
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(0.7); glow.position.set(0, 0.14, z); bar.add(glow); sos.glows.push(glow);
    });

    roof.updateMatrixWorld(true);
    sos.base = new THREE.Vector3(); bar.getWorldPosition(sos.base); sos.base.y += 0.15;
    if (typeof panicPointLight !== 'undefined' && panicPointLight) { panicPointLight.position.copy(sos.base); panicPointLight.distance = 9; }
    for (let i = 0; i < 2; i++) {                                     // sorotan merah menyapu peron dan jalan
      const sp = new THREE.SpotLight(0xff2030, 0, 9, 0.5, 0.8, 1.1);
      sp.visible = false;
      sp.position.copy(sos.base); shelterGroup.add(sp, sp.target); sos.spots.push(sp);
    }
  }

  function sosTick(t, dt) {
    if (!sos.bar) return;
    const active = sos.on;
    sos.omega += ((active ? SOS_W : 0) - sos.omega) * Math.min(1, dt * (active ? 3 : 1.2));   // spin-up / spin-down
    sos.angle += sos.omega * dt;
    const k = sos.omega / SOS_W;
    sos.pivots.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * sos.angle + i * 1.2; });
    sos.beams.forEach(m => { m.material.opacity = 0.85 * k; m.visible = k > 0.01; });
    const c = t % 1.0;
    sos.leds.forEach((m, i) => {                                      // wig-wag: separuh depan, lalu separuh belakang
      const first = i < 4, ph = first ? c : c - 0.5;
      const lit = active && ((first && c < 0.5) || (!first && c >= 0.5)) && (ph % 0.17) < 0.09;
      m.emissiveIntensity = lit ? 4 : (active ? 0.15 : 0);
    });
    sos.spots.forEach((sp, i) => {
      const a = sos.angle + i * Math.PI;
      sp.visible = k > 0.01;
      sp.intensity = 12 * k;
      if (sp.visible) {
        sp.target.position.set(sos.base.x + Math.cos(a) * 4, sos.base.y - 3.0, sos.base.z - Math.sin(a) * 4);
      }
    });
    sos.glows.forEach((g, i) => { g.visible = k > 0.01; g.material.opacity = k * (0.5 + 0.5 * Math.sin(t * 14 + i * Math.PI)); });

    // Animasi penutup mika pelindung darurat (terangkat saat aktif, menutup saat normal)
    if (sos.flap) {
      const targetAngle = active ? -Math.PI * 0.58 : 0;
      sos.flap.rotation.x += (targetAngle - sos.flap.rotation.x) * Math.min(1, dt * 10);
    }
    // Indikator LED Standby vs Darurat
    if (sos.greenLed && sos.redLed) {
      if (active) {
        sos.greenLed.material.emissiveIntensity = 0;
        const blink = (t * 7) % 1.0 < 0.5;
        sos.redLed.material.emissiveIntensity = blink ? 2.5 : 0.2;
      } else {
        sos.greenLed.material.emissiveIntensity = 0.85;
        sos.redLed.material.emissiveIntensity = 0;
      }
    }
  }

  // SOS: klik pertama menyalakan, klik kedua mematikan
  triggerPanicDemo = function () {
    sosPressUntil = performance.now() / 1000 + 0.25;
    sos.on = !sos.on;
    if (sos.on) {
      panicActiveTimer = 1e9; startSiren();
      showToast('DARURAT SOS AKTIF: Penutup pelindung terbuka & tombol ditekan! Sirene atap meraung ke 112/Dishub. (Peringatan: jangan dipencet sembarangan pada kondisi normal). Klik lagi untuk mematikan.');
    } else {
      panicActiveTimer = 0; stopSiren();
      showToast('SOS Dimatikan: Penutup pelindung darurat menutup kembali dan tombol ter-reset. Sistem dalam kondisi siaga.');
    }
  };

  // ---------- Pengumuman bus ala stasiun kereta ----------
  const ann = { on: false, token: 0, state: 'idle', stage: 0, bus: null, btn: null, busy: false, timerId: null, chimeNodes: [] };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function stopChime() {
    while (ann.chimeNodes.length) {
      const n = ann.chimeNodes.pop();
      try { n.g.gain.cancelScheduledValues(0); n.g.gain.setValueAtTime(0, 0); n.o.stop(0); n.o.disconnect(); } catch (e) { /* abaikan */ }
    }
  }

  function bell(freq, start, dur, vol) {
    if (!ann.on || !brtBus.active) return;
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + start;
    [[1, 1], [2, 0.28], [3, 0.1]].forEach(([m, v]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol * v, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
      ann.chimeNodes.push({ o, g });
    });
  }
  const stationChime = () => { stopChime(); bell(784, 0, 1.1, 0.12); bell(659, 0.45, 1.1, 0.12); bell(523, 0.9, 1.6, 0.12); };   // 3 nada turun

  function say(txt, requireBusActive) {
    return new Promise(res => {
      if (requireBusActive && (!ann.on || !brtBus.active)) { res(); return; }
      const est = Math.max(2500, txt.length * 65);
      if (!soundOn || !('speechSynthesis' in window)) { setTimeout(res, est); return; }
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt);
        u.lang = 'id-ID'; u.rate = 0.92; u.pitch = 1.05;
        const v = speechSynthesis.getVoices().find(x => /^id/i.test(x.lang)); if (v) u.voice = v;
        let done = false; const fin = () => { if (!done) { done = true; res(); } };
        u.onend = fin; u.onerror = fin;
        speechSynthesis.speak(u);
        setTimeout(fin, est * 2.5 + 3000);
      } catch (e) { setTimeout(res, est); }
    });
  }

  function annSteps(b) {
    const op = b.op === 'TMB' ? 'Trans Metro Bandung' : 'Metro Jabar Trans';
    const who = 'Bus ' + op + ' koridor ' + b.code.replace(/(\D)(\d)/, '$1 $2') + ', jurusan ' + b.dest;
    return [
      ['soon', 'Perhatian. ' + who + ', akan segera tiba di Halte Alun-Alun Bandung. Harap menunggu di belakang garis kuning.', 6000, b.code + ' menuju ' + b.dest + ' akan segera tiba.'],
      ['arrive', who + ', telah tiba. Dahulukan penumpang turun. Penumpang disabilitas dapat menekan tombol bantuan.', 7000, b.code + ' telah tiba. Dahulukan penumpang turun.'],
      ['depart', who + ', akan segera berangkat. Harap berhati-hati.', 5000, b.code + ' akan berangkat. Harap berhati-hati.'],
    ];
  }

  // Pengumuman terintegrasi dengan Simulasi Bus: dipicu otomatis oleh status bus (akan tiba -> tiba -> berangkat)
  let annSeq = 0;
  function annStage(st) {
    if (!ann.on || !brtBus.active) return;
    const b = PIDS_BUSES[0]; ann.bus = b; ann.state = st;
    const step = annSteps(b).find(s => s[0] === st); if (!step) return;
    const my = ++annSeq;
    if (ann.timerId) { clearTimeout(ann.timerId); ann.timerId = null; }
    showToast(step[3]);
    stationChime();
    ann.busy = true;   // bus menunggu sampai pengumuman ini selesai (linear)
    ann.timerId = setTimeout(() => {
      ann.timerId = null;
      if (my === annSeq && ann.on && brtBus.active) {
        say(step[1], true).then(() => { if (my === annSeq) ann.busy = false; });
      } else if (my === annSeq) {
        ann.busy = false;
      }
    }, 2200);
  }
  function annReset() {
    annSeq++; ann.state = 'idle'; ann.busy = false;
    if (ann.timerId) { clearTimeout(ann.timerId); ann.timerId = null; }
    stopChime();
    try {
      if ('speechSynthesis' in window) {
        speechSynthesis.pause();
        speechSynthesis.cancel();
      }
    } catch (e) { /* abaikan */ }
  }
  // dipanggil dari busTick setiap frame
  function annFollowBus() {
    if (!ann.on || !brtBus.active) return;
    const s = brtBus.state;
    // Urutan waktu: "akan tiba" diumumkan begitu bus masuk jalan (selesai bicara sebelum bus merapat),
    // "tiba" saat bus berhenti, "berangkat" ~8,5 dtk sebelum pintu menutup (selesai bicara sebelum bus jalan)
    if (s === 'approaching' && brtBus.x > -50.0 && ann.stage < 1) { ann.stage = 1; annStage('soon'); }
    else if (s === 'boarding' && ann.stage < 2) { ann.stage = 2; annStage('arrive'); }
    else if (s === 'boarding' && ann.stage === 2 && brtBus.timer <= 10.0) { ann.stage = 3; annStage('depart'); }
    else if (s === 'closing' && ann.stage < 3) { ann.stage = 3; annStage('depart'); }
    else if (s === 'departing' && brtBus.x > 16.0 && ann.state !== 'idle') { annReset(); }
    else if (s === 'cooldown') { ann.stage = 0; if (ann.state !== 'idle') annReset(); }
  }
  function annSetActive(on) {
    ann.on = on; ann.stage = 0; annReset();
  }

  // ---------- Interaksi klik 3D ----------
  function setupInteraction() {
    if (panicButtonMesh) targets.push({ obj: panicButtonMesh.parent, fn: () => triggerPanicDemo() });
    if (chargingSocketMesh) targets.push({ obj: chargingSocketMesh.parent, fn: () => triggerChargingDemo() });

    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    const dom = renderer.domElement;
    const pick = ev => {
      const r = dom.getBoundingClientRect();
      mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      let best = null;
      targets.forEach(t => {
        const h = ray.intersectObject(t.obj, true)[0];
        if (h && (!best || h.distance < best.d)) best = { t, d: h.distance };
      });
      return best && best.t;
    };
    let down = null, lastMove = 0;
    dom.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    dom.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
      down = null;
      if (moved > 5 || dt > 400) return;       // itu gerakan memutar kamera, bukan klik
      const t = pick(e); if (t) t.fn();
    });
    dom.addEventListener('pointermove', e => {
      const now = performance.now(); if (now - lastMove < 80 || e.buttons) return;
      lastMove = now; dom.style.cursor = pick(e) ? 'pointer' : '';
    });
  }

  // ---------- 8. Layar PIDS ----------
  function setupLcd() {
    lastLcdUpdate = Infinity;                   // matikan update 12 fps bawaan main.js, diganti 30 fps di bawah
    const _lcd = updateLcdDisplay;
    updateLcdDisplay = function (elapsed, night) { _lcd(elapsed, night); lcdStrip(elapsed, night); };
  }

  // ---------- State & Konfigurasi Simulator Fisika PLTS + Atmosfer Real-Time ----------
  const solarSim = {
    hour: 10.25,          // Default 10:15 WIB (matahari pagi-jelang-siang cerah Bandung, bayangan diagonal tegas)
    weather: 'clear',     // 'clear' | 'cloudy' | 'rain'
    shadingFactor: 0.85,  // Tersinkron dengan tombol skenario bayangan (0.95 / 0.85 / 0.70)
    autoPlay: false,
    elevDeg: 58.0,
    azimDeg: 62.0,
    incDeg: 28.0,
    cosTheta: 0.88,
    gPoa: 920,
    tAmb: 26.2,
    tCell: 51.5,
    tempEff: 0.90,
    pvWatts: 1095,
    loadWatts: 168,
    netWatts: 927,
    socWh: 4650,          // Kapasitas LiFePO4 4.800 Wh (~97% SoC awal siang)
    socPct: 97,
    wxBtnHeader: null,
    tempOffsetC: 0.0,     // Offset mikro-iklim distrik/halte (misal Lembang -3,6°C, CBD +1,8°C)
    elevM: 750,           // Elevasi halte aktif (mdpl)
    stationId: 'halte-upi',
    stationName: 'Halte Pusat UPI Setiabudhi',
    gtaSaMode: false,     // Preset visual GTA San Andreas Classic (Warm Golden Haze)
    duskGlow: 0.0,
    sunDirVec: new THREE.Vector3(0.42, 0.82, -0.38).normalize(),
  };
  const externalTickCallbacks = [];
  let cloudAnchorGrp = null;

  function formatWibHour(h) {
    const wrapped = ((h % 24) + 24) % 24;
    let hh = Math.floor(wrapped);
    let mm = Math.round((wrapped - hh) * 60);
    if (mm >= 60) { hh = (hh + 1) % 24; mm = 0; }
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  function lcdStrip(t, night) {
    if (typeof lcdCtx === 'undefined' || !lcdCtx) return;
    const c = lcdCtx, W = PIDS_W;
    c.textBaseline = 'alphabetic';

    // Sinkronisasi langsung header cuaca & daya PLTS pada layar PIDS 43" dengan mesin fisika real-time
    c.fillStyle = '#0d2b55';
    c.fillRect(558, 12, 362, 84);
    const wxLabel = night
      ? (solarSim.weather === 'rain' ? 'Hujan Malam' : (solarSim.weather === 'cloudy' ? 'Malam Berawan' : 'Malam Cerah'))
      : (solarSim.weather === 'rain' ? 'Hujan' : (solarSim.weather === 'cloudy' ? 'Berawan' : 'Cerah'));
    drawSunIcon(c, 616, 46, 15, night ? '#94a3b8' : (solarSim.weather === 'clear' ? '#fbbf24' : '#38bdf8'));
    c.textAlign = 'left';
    c.fillStyle = '#dbeafe';
    c.font = '600 19px "Space Grotesk", sans-serif';
    c.fillText(Math.round(solarSim.tAmb) + '°C  ' + wxLabel + ' · ' + formatWibHour(solarSim.hour), 642, 53);
    c.fillStyle = solarSim.pvWatts >= 15 ? '#86efac' : '#93c5fd';
    c.font = '600 15px "JetBrains Mono", monospace';
    c.fillText(
      solarSim.pvWatts >= 15
        ? 'PLTS ' + (solarSim.pvWatts / 1000).toFixed(2).replace('.', ',') + ' kW · BATERAI ' + Math.round(solarSim.socPct) + '%'
        : 'BATERAI ' + Math.round(solarSim.socPct) + '% · PLTS siaga',
      600, 82
    );
    if (typeof lcdTexture !== 'undefined' && lcdTexture) lcdTexture.needsUpdate = true;

    if (assist.state !== 'idle') {               // banner panggilan bantuan kursi roda
      const m0 = new Date(), mm = m0.getHours() * 60 + m0.getMinutes() + m0.getSeconds() / 60;
      const nb = PIDS_BUSES.map(b => ({ b, eta: b.period - ((mm + b.offset) % b.period) })).sort((p, q) => p.eta - q.eta)[0].b;
      const sent = assist.state === 'sent';
      c.fillStyle = sent && Math.floor(t * 3) % 2 ? '#1e3a8a' : '#1d4ed8'; c.fillRect(0, 600, W, 40);
      drawWheelchairIcon(c, 40, 620, 26, '#ffffff');
      c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = '700 19px "Space Grotesk", sans-serif';
      c.fillText(sent ? 'Permintaan bantuan kursi roda dikirim ke petugas…' : 'Bantuan diterima · ' + nb.code + ' menyiapkan ramp naik bus', 68, 627);
      return;
    }
    if (ann.state !== 'idle' && ann.bus) {       // banner pengumuman bus
      const b = ann.bus, st = ann.state;
      const col = { soon: '#b45309', arrive: '#15803d', depart: '#7f1d1d' }[st];
      const msg = { soon: b.code + ' · ' + b.dest + '  AKAN TIBA', arrive: b.code + ' · ' + b.dest + '  TIBA — dahulukan penumpang turun', depart: b.code + ' · ' + b.dest + '  BERANGKAT — hati-hati' }[st];
      c.fillStyle = col; c.fillRect(0, 600, W, 40);
      drawBusIcon(c, 28, 603, 40, '#ffffff', col);
      c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = '700 19px "Space Grotesk", sans-serif';
      c.fillText(msg, 84, 627);
      return;
    }
    const page = Math.floor(t / 7) % 3;
    if (page === 1) return;                      // halaman 2 = teks status bawaan
    c.fillStyle = '#0b1f3d'; c.fillRect(0, 600, W, 40);
    if (page === 0) {
      const d = new Date(), m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
      const n = PIDS_BUSES.map(b => ({ b, eta: b.period - ((m + b.offset) % b.period) })).sort((p, q) => p.eta - q.eta)[0];
      const x0 = 250, x1 = W - 190, prog = 1 - Math.min(n.eta, 8) / 8;
      c.textAlign = 'left'; c.fillStyle = '#cbd5e1'; c.font = '700 17px "Space Grotesk", sans-serif';
      c.fillText(n.b.code + ' menuju halte', 28, 626);
      c.fillStyle = '#334155'; c.fillRect(x0, 619, x1 - x0, 4);
      c.fillStyle = n.b.color; c.fillRect(x0, 619, (x1 - x0) * prog, 4);
      for (let i = 0; i <= 5; i++) {
        c.fillStyle = i / 5 <= prog ? n.b.color : '#475569';
        c.beginPath(); c.arc(x0 + (x1 - x0) * i / 5, 621, i === 5 ? 7 : 4, 0, Math.PI * 2); c.fill();
      }
      drawBusIcon(c, x0 + (x1 - x0) * prog - 17, 603, 34, '#ffffff', '#0b1f3d');
      c.fillStyle = '#93c5fd'; c.font = '600 15px "Space Grotesk", sans-serif'; c.fillText('UPI', x1 + 16, 626);
      c.textAlign = 'right'; c.fillStyle = '#fbbf24'; c.font = '700 19px "JetBrains Mono", monospace';
      c.fillText(n.eta < 1 ? 'TIBA' : Math.ceil(n.eta) + ' mnt', W - 28, 627);
    } else {
      const kw = solarSim.pvWatts / 1000, soc = Math.round(solarSim.socPct), load = Math.round(solarSim.loadWatts);
      drawBoltIcon(c, 40, 620, 26, '#facc15');
      c.textAlign = 'left'; c.fillStyle = '#cbd5e1'; c.font = '500 17px "Space Grotesk", sans-serif';
      c.fillText((kw < 0.015 ? 'Malam/Siaga: suplai baterai' : 'Panen PLTS ' + kw.toFixed(2).replace('.', ',') + ' kW (θ=' + Math.round(solarSim.incDeg) + '°)') +
        '  ·  Beban ' + load + ' W  ·  Baterai ' + soc + '%', 62, 626);
      c.fillStyle = '#334155'; c.fillRect(W - 260, 614, 200, 12);
      c.fillStyle = '#34d399'; c.fillRect(W - 260, 614, 2 * soc, 12);
    }
  }

  // ---------- 9. Simulasi pengisian daya ----------
  const DEVS = {
    phone:  { name: 'Ponsel',     cap: 19, max: 25, size: [0.150, 0.008, 0.072], col: 0x0f172a },
    tablet: { name: 'Tablet',     cap: 28, max: 30, size: [0.200, 0.008, 0.100], col: 0x111827 },
    bank:   { name: 'Power bank', cap: 37, max: 18, size: [0.140, 0.020, 0.065], col: 0x1e3a8a },
  };
  const PORTS = {
    usbc: { name: 'USB-C PD 30 W', p: 30, pos: [-1.549, 0.914, -0.813 + DZ_SHELTER] },
    usba: { name: 'USB-A QC 18 W', p: 18, pos: [-1.670, 0.913, -0.813 + DZ_SHELTER] },
    ac:   { name: 'Stop kontak 220 V', p: 20, pos: [-1.657, 1.033, -0.813 + DZ_SHELTER] },
  };
  const DX = -1.50, DZ_DEV = -0.757 + DZ_SHELTER, SHELF_Y = 0.757;
  const sim = { dev: 'phone', port: 'usbc', soc: 0.15, on: false, wh: 0, min: 0, p: 0 };
  let devGroup, devScreen = null, cableMesh = null, csPanel;

  function setupCharger() {
    devGroup = new THREE.Group(); devGroup.visible = false; shelterGroup.add(devGroup);

    const st = document.createElement('style');
    st.textContent = `
#charge-sim,#xray-legend{position:fixed;z-index:40;background:var(--ui-bg,#FFFFFF);border:1px solid var(--ui-line,#E2E8F0);border-radius:10px;color:var(--ui-text,#0F172A);font:12px "Space Grotesk",sans-serif;box-shadow:0 4px 16px rgba(15,23,42,.08);box-sizing:border-box}
#charge-sim{top:3.85rem;right:0.875rem;width:min(308px,calc(100vw - 1.75rem));padding:12px}
#charge-sim[hidden],#xray-legend[hidden]{display:none}
.cs-head{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;margin-bottom:8px;color:#0F172A}
.cs-head button{background:none;border:0;color:#475569;font-size:14px;cursor:pointer;display:inline-flex;align-items:center}
.cs-sec{margin:8px 0}.cs-sec>span{display:block;color:#475569;margin-bottom:4px}
.cs-seg{display:flex;gap:4px;flex-wrap:wrap}
.cs-seg button{flex:1;padding:5px 6px;border-radius:7px;border:1px solid #E2E8F0;background:#F8FAFC;color:#0F172A;cursor:pointer;font:inherit}
.cs-seg button.on{background:#EFF6FF;border-color:#BFDBFE;color:#1D4ED8;font-weight:600}
.cs-batt{display:flex;align-items:center;gap:8px;margin:10px 0}
.cs-bar{flex:1;height:12px;border-radius:6px;background:#E2E8F0;overflow:hidden}
.cs-bar i{display:block;height:100%;width:0;background:#15803D;transition:width .2s}
#cs-pct{font:700 18px "JetBrains Mono",monospace;font-variant-numeric:tabular-nums;min-width:52px;text-align:right;color:#0F172A}
.cs-grid{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0}
.cs-grid dt{color:#475569}.cs-grid dd{margin:0;font-family:"JetBrains Mono",monospace;font-variant-numeric:tabular-nums;text-align:right;color:#0F172A;font-weight:600}
#cs-go{width:100%;margin-top:10px;padding:8px;border-radius:8px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;font:600 12px "Space Grotesk",sans-serif;cursor:pointer}
.cs-note{color:#475569;font-size:11px;margin:8px 0 0}
#charge-sim input[type=range]{width:100%;accent-color:#1D4ED8}
#xray-legend{left:12px;right:auto;bottom:64px;width:535px;max-width:calc(100vw - 24px);padding:12px 14px}
.xr-h{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;margin-bottom:8px;color:#0F172A}
.xr-badge{font:600 10px "JetBrains Mono",monospace;padding:2px 7px;border-radius:5px;background:#EFF6FF;border:1px solid #BFDBFE;color:#1D4ED8}
.xr-tbl-wrap{overflow-x:auto;border:1px solid #E2E8F0;border-radius:7px;background:#FFFFFF}
#xray-legend table{border-collapse:collapse;width:100%;font-size:11px;table-layout:auto}
#xray-legend th{color:#475569;font-weight:600;text-align:left;padding:6px 8px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;white-space:nowrap}
#xray-legend th:last-child{text-align:right}
#xray-legend td{padding:5px 8px;border-top:1px solid #E2E8F0;white-space:nowrap;font-variant-numeric:tabular-nums;color:#0F172A}
#xray-legend td+td{border-left:1px solid #F1F5F9}
#xray-legend td.xr-num{text-align:center;width:24px;padding:5px 4px}
#xray-legend td.xr-path{font-weight:600;color:#0F172A}
#xray-legend td.xr-pow{text-align:right;font-family:"JetBrains Mono",monospace;font-weight:700;color:#1D4ED8}
#xray-legend td i{display:inline-block;width:16px;height:16px;border-radius:50%;text-align:center;line-height:16px;font-style:normal;font-size:10px;font-weight:700;color:#FFFFFF;font-family:"JetBrains Mono",monospace}
.xr-f{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;color:#475569;font-size:11px;margin-top:8px;font-variant-numeric:tabular-nums}
.xr-f b{color:#0F172A;font-family:"JetBrains Mono",monospace}`;
    document.head.appendChild(st);

    csPanel = document.createElement('div');
    csPanel.id = 'charge-sim'; csPanel.hidden = true;
    const seg = (key, obj) => '<div class="cs-seg" data-k="' + key + '">' +
      Object.keys(obj).map((k, i) => `<button data-v="${k}"${i === 0 ? ' class="on"' : ''}>${obj[k].name}</button>`).join('') + '</div>';
    csPanel.innerHTML = '<div class="cs-head"><span>Simulasi pengisian daya</span><button id="cs-close" aria-label="Tutup"><svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>' +
      '<div class="cs-sec"><span>1. Perangkat</span>' + seg('dev', DEVS) + '</div>' +
      '<div class="cs-sec"><span>2. Port</span>' + seg('port', PORTS) + '</div>' +
      '<div class="cs-sec"><span>Baterai awal: <b id="cs-start-v" class="font-mono-tech">15%</b></span><input id="cs-start" type="range" min="5" max="60" value="15"></div>' +
      '<div class="cs-batt"><div class="cs-bar"><i id="cs-fill"></i></div><b id="cs-pct">15%</b></div>' +
      '<dl class="cs-grid"><dt>Daya masuk</dt><dd id="cs-p">0 W</dd><dt>Energi terpakai</dt><dd id="cs-wh">0,0 Wh</dd>' +
      '<dt>Waktu simulasi</dt><dd id="cs-min">0 mnt</dd><dt>Estimasi penuh</dt><dd id="cs-eta">-</dd><dt>Sumber daya</dt><dd id="cs-src">-</dd></dl>' +
      '<button id="cs-go">Hubungkan &amp; mulai</button><p class="cs-note">1 detik layar = 1 menit nyata. Di atas 80% pengisian melambat sesuai kurva CC-CV.</p>';
    document.body.appendChild(csPanel);

    csPanel.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'cs-close') return closeCharge();
      if (b.id === 'cs-go') return sim.on ? stopCharge() : startCharge();
      const k = b.parentElement.dataset.k; if (!k) return;
      b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      sim[k] = b.dataset.v; rebuildDevice(); csUpdate();
    });
    csPanel.querySelector('#cs-start').addEventListener('input', e => {
      document.getElementById('cs-start-v').textContent = e.target.value + '%';
      if (!sim.on) { sim.soc = e.target.value / 100; sim.wh = 0; sim.min = 0; csUpdate(); }
    });

    triggerChargingDemo = function () {
      if (typeof setCameraPreset === 'function') setCameraPreset('socket');
      openCharge();
    };
  }

  function rebuildDevice() {
    if (devScreen && devScreen.tex) {
      devScreen.tex.dispose();
      devScreen = null;
    }
    while (devGroup.children.length) {
      const o = devGroup.children.pop();
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) {
          o.material.forEach(mat => { if (mat.map) mat.map.dispose(); mat.dispose(); });
        } else {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      }
    }
    const d = DEVS[sim.dev], [w, h, l] = d.size;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color: d.col, roughness: 0.35, metalness: 0.5 }));
    body.position.set(DX, SHELF_Y + h / 2, DZ_DEV); body.castShadow = true;
    const cv = document.createElement('canvas'); cv.width = Math.round(w * 2400); cv.height = Math.round(l * 2400);
    devScreen = { cv, ctx: cv.getContext('2d'), tex: new THREE.CanvasTexture(cv) };
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, l * 0.88), new THREE.MeshBasicMaterial({ map: devScreen.tex, toneMapped: false }));
    scr.rotation.x = -Math.PI / 2; scr.position.set(DX, SHELF_Y + h + 0.0006, DZ_DEV);
    devGroup.add(body, scr);

    const P = new THREE.Vector3(...PORTS[sim.port].pos), E = new THREE.Vector3(DX - w / 2, SHELF_Y + h / 2, DZ_DEV);
    const curve = new THREE.CatmullRomCurve3([P, P.clone().add(new THREE.Vector3(0, -0.04, 0.045)),
      new THREE.Vector3((P.x + E.x) / 2, 0.79, -0.785 + DZ_SHELTER), E]);
    cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0028, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.7 }));
    cableMesh.visible = sim.on;
    devGroup.add(cableMesh);
    drawScreen();
  }

  function drawScreen() {
    if (!devScreen) return;
    const { cv, ctx: c, tex } = devScreen, pct = Math.round(sim.soc * 100);
    c.fillStyle = '#05080f'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = sim.on ? '#34d399' : '#94a3b8';
    c.font = '700 ' + Math.round(cv.height * 0.42) + 'px "JetBrains Mono", monospace';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(pct + '%', cv.width / 2, cv.height * 0.42);
    c.fillStyle = '#1e293b'; c.fillRect(cv.width * 0.1, cv.height * 0.76, cv.width * 0.8, cv.height * 0.12);
    c.fillStyle = sim.on ? '#34d399' : '#64748b'; c.fillRect(cv.width * 0.1, cv.height * 0.76, cv.width * 0.8 * sim.soc, cv.height * 0.12);
    tex.needsUpdate = true;
  }

  function openCharge() {
    if (window.closeActiveDrawersExcept) window.closeActiveDrawersExcept('charge');
    if (sim.on) { csPanel.hidden = false; return; }
    sim.soc = document.getElementById('cs-start').value / 100; sim.wh = 0; sim.min = 0;
    csPanel.hidden = false; devGroup.visible = true; rebuildDevice(); csUpdate();
  }
  function closeCharge() { stopCharge(true); csPanel.hidden = true; devGroup.visible = false; }
  function startCharge() {
    if (sim.soc >= 1) { sim.soc = document.getElementById('cs-start').value / 100; }
    sim.on = true; sim.wh = 0; sim.min = 0;
    if (cableMesh) cableMesh.visible = true;
    if (chargingLedRing) chargingLedRing.material.color.setHex(0x10b981);
    beep(880, 0, 0.12, 'sine', 0.08); beep(1320, 0.13, 0.16, 'sine', 0.08);
    showToast('Mengisi daya: ' + DEVS[sim.dev].name + ' lewat ' + PORTS[sim.port].name + '.');
    csUpdate();
  }
  function stopCharge(silent, full) {
    const was = sim.on; sim.on = false; sim.p = 0;
    if (cableMesh) cableMesh.visible = false;
    chargingActiveTimer = 0;
    if (chargingLedRing) chargingLedRing.material.color.setHex(0x38bdf8);
    if (was && full && !silent) { beep(1320, 0, 0.12, 'sine', 0.08); beep(1760, 0.14, 0.2, 'sine', 0.08); showToast('Baterai penuh. Cabut perangkat.'); }
    csUpdate();
  }

  function csUpdate() {
    if (!csPanel || csPanel.hidden && !sim.on) return;
    const d = DEVS[sim.dev], pct = Math.round(sim.soc * 100), $ = id => document.getElementById(id);
    $('cs-fill').style.width = pct + '%'; $('cs-pct').textContent = pct + '%';
    $('cs-p').textContent = sim.p.toFixed(1).replace('.', ',') + ' W';
    $('cs-wh').textContent = sim.wh.toFixed(1).replace('.', ',') + ' Wh';
    $('cs-min').textContent = Math.round(sim.min) + ' mnt';
    const pNow = Math.min(PORTS[sim.port].p, d.max);
    $('cs-eta').textContent = sim.soc >= 1 ? 'penuh' : '± ' + Math.round((1 - sim.soc) * d.cap / 0.88 / (pNow * 0.85) * 60) + ' mnt';
    $('cs-src').textContent = solarSim.pvWatts >= solarSim.loadWatts
      ? 'PLTS langsung (' + Math.round(solarSim.pvWatts) + ' W)'
      : 'Baterai LiFePO4 (' + Math.round(solarSim.socPct) + '%)';
    $('cs-go').textContent = sim.on ? 'Cabut perangkat' : 'Hubungkan & mulai';
    drawScreen();
  }

  function chargeStep(dt) {
    if (!sim.on) return;
    const d = DEVS[sim.dev];
    let p = Math.min(PORTS[sim.port].p, d.max);
    if (sim.soc > 0.8) p *= Math.max(0.25, 1 - (sim.soc - 0.8) / 0.2 * 0.75);
    const dtSim = dt * 60;
    sim.soc = Math.min(1, sim.soc + p * 0.88 * dtSim / 3600 / d.cap);
    sim.wh += p * dtSim / 3600; sim.min += dtSim / 60; sim.p = p;
    chargingActiveTimer = 5;
    if (sim.soc >= 1) stopCharge(false, true);
  }

  // ---------- Tombol header (bar cepat + collapsible drawer berkategori, SVG monokrom 16px stroke 1.75) ----------
  const SVG_BUS = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M3 11h18"/><path d="M7 17v2"/><path d="M17 17v2"/><circle cx="7.5" cy="14" r="1"/><circle cx="16.5" cy="14" r="1"/></svg>';
  const SVG_WARN = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
  const SVG_WHEELCHAIR = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="4" r="2"/><path d="M11 7v6h5l2 5"/><path d="M11 10h4"/><path d="M9 11.5a4.5 4.5 0 104.5 5.5"/></svg>';
  const SVG_VOL_ON = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg>';
  const SVG_VOL_OFF = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const SVG_SLIDERS = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>';

  const SVG_WX_SUN = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>';
  const SVG_WX_CLOUD = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 116.71-9h1.79a4.5 4.5 0 110 9z"/></svg>';
  const SVG_WX_RAIN = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 16.2A4.5 4.5 0 0017.5 8h-1.8A7 7 0 104 14.9"/><path d="M16 14v6M8 14v6M12 16v6"/></svg>';

  function setupHeaderButtons() {
    const bar = document.querySelector('header > div:last-child'); if (!bar) return;
    const cls = 'rf-ctrl-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium transition';
    const mk = (html, fn, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.innerHTML = html;
      b.title = title;
      b.onclick = fn;
      return b;
    };

    const btnTime   = document.getElementById('btn-time-mode');
    const btnXray   = document.getElementById('btn-xray-mode');
    const btnPins   = document.getElementById('btn-pins-mode');
    const btnDim    = document.getElementById('btn-dim-mode');
    const btnCharge = Array.from(bar.querySelectorAll('button')).find(b => /triggerChargingDemo/.test(b.getAttribute('onclick') || ''));
    const btnCctv   = Array.from(bar.querySelectorAll('button')).find(b => /triggerCctvDemo/.test(b.getAttribute('onclick') || ''));

    brtBus.btn = mk('<span class="inline-flex items-center shrink-0">' + SVG_BUS + '</span><span>Simulasi Bus: <b>Mati</b></span>', () => window.toggleBusSimulation(), 'Mulai / hentikan pemodelan kedatangan Bus Metro Jabar Trans secara fleksibel');
    solarSim.wxBtnHeader = mk('<span id="hdr-wx-icon" class="inline-flex items-center shrink-0">' + SVG_WX_SUN + '</span><span>Cuaca: <b id="hdr-wx-lbl">Cerah</b></span>', () => {
      const order = ['clear', 'cloudy', 'rain'];
      const next = order[(order.indexOf(solarSim.weather) + 1) % order.length];
      if (typeof window.setSolarWeather === 'function') window.setSolarWeather(next, true);
    }, 'Ubah kondisi cuaca atmosfer & iradians PLTS (Cerah / Berawan / Hujan)');
    alarm.btn = mk('<span class="inline-flex items-center shrink-0">' + SVG_WARN + '</span><span>Warning Touch: <b>Mati</b></span>', () => window.toggleEdgeAlarm(), 'Nyalakan / matikan sensor, buzzer, dan lampu LED tepi peron');
    ann.btn = null;
    const btnAssist = mk('<span class="inline-flex items-center shrink-0">' + SVG_WHEELCHAIR + '</span><span>Uji Bantuan</span>', () => { selectComponent('accessibility'); window.triggerAssistDemo(); }, 'Simulasi tombol panggil bantuan di ruang tunggu kursi roda');
    const snd = mk('<span id="snd-icon" class="inline-flex items-center shrink-0">' + SVG_VOL_ON + '</span><span>Suara</span>', () => {
      soundOn = !soundOn; snd.style.opacity = soundOn ? '1' : '0.5';
      const ic = snd.querySelector('#snd-icon');
      if (ic) ic.innerHTML = soundOn ? SVG_VOL_ON : SVG_VOL_OFF;
      if (!soundOn) {
        stopSiren();
        stopChime();
        try { if ('speechSynthesis' in window) { speechSynthesis.pause(); speechSynthesis.cancel(); } } catch (e) { /* abaikan */ }
      } else if (sos.on) startSiren();
      showToast(soundOn ? 'Suara aktif.' : 'Suara dimatikan.');
    }, 'Nyalakan / matikan suara simulasi');

    // Bar Cepat (Quick Row) + Collapsible Drawer Berkategori
    const quickRow = document.createElement('div');
    quickRow.id = 'hdr-quick-row';

    const drawerBtn = mk(
      '<span class="inline-flex items-center shrink-0">' + SVG_SLIDERS + '</span><span>Kontrol &amp; Uji</span>',
      ev => {
        ev.stopPropagation();
        const open = drawerPanel.hidden;
        if (open && window.closeActiveDrawersExcept) window.closeActiveDrawersExcept('right-drawer');
        drawerPanel.hidden = !open;
        drawerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        drawerBtn.classList.toggle('rf-info', open);
      },
      'Buka / tutup laci kontrol inspeksi, simulasi sensor, dan kota'
    );
    drawerBtn.id = 'btn-ctrl-drawer';
    drawerBtn.setAttribute('aria-expanded', 'false');
    drawerBtn.setAttribute('aria-controls', 'hdr-drawer-panel');

    const drawerPanel = document.createElement('div');
    drawerPanel.id = 'hdr-drawer-panel';
    drawerPanel.hidden = true;
    drawerPanel.innerHTML =
      '<div class="hdr-cat"><div class="hdr-cat-title">Inspeksi Teknis</div><div id="hdr-cat-inspect" class="hdr-cat-grid"></div></div>' +
      '<div class="hdr-cat"><div class="hdr-cat-title">Uji Fasilitas &amp; Sensor</div><div id="hdr-cat-sim" class="hdr-cat-grid"></div></div>' +
      '<div class="hdr-cat"><div class="hdr-cat-title">Kota &amp; Atmosfer</div><div id="hdr-cat-world" class="hdr-cat-grid"></div></div>';

    const catInspect = drawerPanel.querySelector('#hdr-cat-inspect');
    const catSim     = drawerPanel.querySelector('#hdr-cat-sim');
    const catWorld   = drawerPanel.querySelector('#hdr-cat-world');

    if (btnTime) quickRow.appendChild(btnTime);
    quickRow.appendChild(brtBus.btn);
    quickRow.appendChild(drawerBtn);

    [btnXray, btnPins, btnDim, btnCctv].forEach(b => { if (b) catInspect.appendChild(b); });
    [btnCharge, btnAssist, alarm.btn, snd].forEach(b => { if (b) catSim.appendChild(b); });
    catWorld.appendChild(solarSim.wxBtnHeader);

    bar.innerHTML = '';
    bar.appendChild(quickRow);
    bar.appendChild(drawerPanel);

    // Tangkap tombol yang disuntikkan belakangan oleh ow-world.js & ow-hud.js tanpa mengubah ID DOM mereka
    const routeLateButtons = () => {
      Array.from(bar.children).forEach(ch => {
        if (ch === quickRow || ch === drawerPanel || ch.tagName !== 'BUTTON') return;
        if (ch.id === 'btn-ow-map') {
          quickRow.insertBefore(ch, drawerBtn);
        } else {
          if (ch.id === 'btn-ow-stations') ch.classList.add('col-span-2');
          catWorld.appendChild(ch);
        }
      });
    };
    if (window.MutationObserver) {
      new MutationObserver(routeLateButtons).observe(bar, { childList: true });
    }

    document.addEventListener('pointerdown', e => {
      if (!drawerPanel.hidden && !drawerPanel.contains(e.target) && !drawerBtn.contains(e.target)) {
        drawerPanel.hidden = true;
        drawerBtn.setAttribute('aria-expanded', 'false');
        drawerBtn.classList.remove('rf-info');
      }
    });
  }

  // ---------- Navigasi Bar Kamera Bawah + Sudut Kamera Sinematik Kawasan Kota ----------
  function setupFooterCameraNav() {
    if (typeof CAMERA_PRESETS !== 'undefined' && CAMERA_PRESETS) {
      CAMERA_PRESETS.city = {
        pos: new THREE.Vector3(17.5, 13.5, 23.5),
        target: new THREE.Vector3(0.0, 0.8, 4.2),
      };
    }
    const bar = document.querySelector('footer > div:first-child');
    if (!bar) return;

    // Tambahkan tombol preset "Kawasan Kota" tepat setelah "Perspektif"
    const firstBtn = bar.querySelector('.preset-btn[data-preset="perspective"]');
    if (firstBtn && !bar.querySelector('.preset-btn[data-preset="city"]')) {
      const cityBtn = document.createElement('button');
      cityBtn.dataset.preset = 'city';
      cityBtn.className = 'preset-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition';
      cityBtn.innerHTML =
        '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M3 21h18"/><path d="M5 21V7l7-4v18"/><path d="M19 21V11l-7-4"/><path d="M9 9v.01M9 13v.01M9 17v.01M15 13v.01M15 17v.01"/></svg>' +
        '<span>Kawasan Kota</span>';
      cityBtn.onclick = function () { setCameraPreset('city', cityBtn); };
      firstBtn.insertAdjacentElement('afterend', cityBtn);
    }

    // Bungkus deret tombol ke dalam .preset-strip + panah kiri/kanan sebelum segmen #dock-help-wrap
    const helpWrap = bar.querySelector('#dock-help-wrap');
    const strip = document.createElement('div');
    strip.className = 'preset-strip flex items-center gap-1 overflow-x-auto flex-1 min-w-0';
    Array.from(bar.querySelectorAll('.preset-btn')).forEach(b => strip.appendChild(b));

    const mkNav = (id, label, pathD, dir) => {
      const btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = 'preset-nav-btn';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="' + pathD + '"/></svg>';
      btn.onclick = () => { strip.scrollBy({ left: dir * 210, behavior: 'smooth' }); };
      return btn;
    };
    const leftBtn = mkNav('preset-scroll-left', 'Geser daftar kamera ke kiri', '15 18 9 12 15 6', -1);
    const rightBtn = mkNav('preset-scroll-right', 'Geser daftar kamera ke kanan', '9 18 15 12 9 6', 1);
    bar.insertBefore(leftBtn, helpWrap || null);
    bar.insertBefore(strip, helpWrap || null);
    bar.insertBefore(rightBtn, helpWrap || null);

    const syncArrows = () => {
      const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
      const needArrows = maxScroll > 6;
      leftBtn.style.display = needArrows ? 'inline-flex' : 'none';
      rightBtn.style.display = needArrows ? 'inline-flex' : 'none';
      leftBtn.disabled = strip.scrollLeft <= 3;
      rightBtn.disabled = strip.scrollLeft >= maxScroll - 3;
    };
    strip.addEventListener('scroll', syncArrows, { passive: true });
    window.addEventListener('resize', syncArrows);
    setTimeout(syncArrows, 120);

    if (typeof setCameraPreset === 'function') {
      const _origPreset = setCameraPreset;
      setCameraPreset = function (preset, btnEl) {
        _origPreset(preset, btnEl);
        const active = btnEl || strip.querySelector('.preset-btn[data-preset="' + preset + '"]');
        if (active && active.scrollIntoView) {
          active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      };
    }
  }

  // ---------- Kubah Langit 3D, Bola Matahari/Bulan, Awan, Hujan & Mesin Fisika PLTS Real-Time ----------
  let skyDomeMesh = null, skyUniforms = null;
  let sunGroup3D = null, sunDiscMat = null, sunCoronaMat = null;
  let moonGroup3D = null, moonHaloMat = null;
  const cloudClusters = [];
  let rainLines = null, rainGeo = null;
  let solarUiRefs = null;
  let suppressEnvHook = false;

  function makeRadialCoronaTexture(innerHex, midRgba) {
    const [cv, c] = newCanvas(128, 128);
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0.0, innerHex);
    g.addColorStop(0.28, midRgba);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    return toTexture(cv);
  }

  function setupAtmosphereAndSolarPhysics() {
    if (typeof scene === 'undefined' || !scene) return;

    // 1) Kubah Langit Gradasi Atmosferik (Rayleigh + Mie Solar Glow + Bintang Malam)
    skyUniforms = {
      uTopColor:     { value: new THREE.Color(0x1d6fd6) },
      uHorizonColor: { value: new THREE.Color(0xa5d8ff) },
      uGroundColor:  { value: new THREE.Color(0x365838) },
      uSunDir:       { value: new THREE.Vector3(0.42, 0.82, -0.38).normalize() },
      uSunColor:     { value: new THREE.Color(0xfff4d2) },
      uSunStrength:  { value: 1.0 },
      uStarStrength: { value: 0.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uTopColor;',
        'uniform vec3 uHorizonColor;',
        'uniform vec3 uGroundColor;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSunColor;',
        'uniform float uSunStrength;',
        'uniform float uStarStrength;',
        'varying vec3 vDir;',
        'float hash3(vec3 p) {',
        '  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);',
        '}',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = h >= 0.0',
        '    ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.52))',
        '    : mix(uHorizonColor, uGroundColor, clamp(-h * 4.5, 0.0, 1.0));',
        '  float mu = max(dot(d, normalize(uSunDir)), 0.0);',
        '  col += uSunColor * (pow(mu, 8.0) * 0.24 + pow(mu, 72.0) * 0.58) * uSunStrength;',
        '  if (uStarStrength > 0.01 && h > 0.05) {',
        '    vec3 cell = floor(d * 215.0);',
        '    float n = hash3(cell);',
        '    if (n > 0.9962) {',
        '      float b = (n - 0.9962) / 0.0038;',
        '      col += vec3(0.85, 0.92, 1.0) * b * uStarStrength * smoothstep(0.05, 0.32, h);',
        '    }',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'),
    });
    skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(2150, 44, 26), skyMat);
    skyDomeMesh.renderOrder = -10;
    skyDomeMesh.frustumCulled = false;
    scene.add(skyDomeMesh);

    // 2) Bola Matahari 3D + Korona & Bulan Malam (Skala Cakrawala 1,78 km Mengikuti Kamera)
    sunGroup3D = new THREE.Group();
    sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(38.0, 24, 20), sunDiscMat);
    sunCoronaMat = new THREE.SpriteMaterial({
      map: makeRadialCoronaTexture('rgba(255,252,230,0.95)', 'rgba(251,191,36,0.42)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sunCorona = new THREE.Sprite(sunCoronaMat);
    sunCorona.scale.set(290, 290, 1);
    sunGroup3D.add(sunDisc, sunCorona);
    sunGroup3D.frustumCulled = false;
    scene.add(sunGroup3D);

    moonGroup3D = new THREE.Group();
    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(25.0, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    moonHaloMat = new THREE.SpriteMaterial({
      map: makeRadialCoronaTexture('rgba(226,232,240,0.68)', 'rgba(96,165,250,0.24)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const moonHalo = new THREE.Sprite(moonHaloMat);
    moonHalo.scale.set(170, 170, 1);
    moonGroup3D.add(moonDisc, moonHalo);
    moonGroup3D.position.set(-580, 1080, -680);
    moonGroup3D.frustumCulled = false;
    scene.add(moonGroup3D);

    // 3) Gugusan Awan Kumulus 3D Lembut di Langit Bandung (Terpusat di Bubble Fokus Aktif)
    cloudAnchorGrp = new THREE.Group();
    scene.add(cloudAnchorGrp);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.80,
      fog: false,
    });
    const puffGeo = new THREE.SphereGeometry(1.0, 12, 10);
    for (let i = 0; i < 18; i++) {
      const cg = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const rx = (p - (puffs - 1) * 0.5) * 4.8;
        const ry = p === 1 || p === 2 ? 1.4 : 0.0;
        const rz = ((p * 7) % 3 - 1) * 1.9;
        const s = 4.6 + ((i + p) % 3) * 1.4;
        m.position.set(rx, ry, rz);
        m.scale.set(s * 1.4, s * 0.58, s * 0.95);
        cg.add(m);
      }
      const bx = -320 + i * 38.0;
      const bz = (i % 2 === 0 ? -1 : 1) * (45 + (i % 5) * 58);
      const by = 92 + (i % 4) * 12.0;
      cg.position.set(bx, by, bz);
      cloudAnchorGrp.add(cg);
      cloudClusters.push({ group: cg, mat: cloudMat, baseScale: 0.95 + (i % 3) * 0.18, speed: 1.3 + (i % 4) * 0.35, idx: i });
    }

    // 4) Sistem Rintik Hujan 3D Ringan (1 Draw Call LineSegments)
    const RAIN_N = 820;
    const posArr = new Float32Array(RAIN_N * 6);
    for (let i = 0; i < RAIN_N; i++) {
      const x = (Math.random() - 0.5) * 76;
      const y = Math.random() * 21;
      const z = -22 + Math.random() * 48;
      const b = i * 6;
      posArr[b]     = x;        posArr[b + 1] = y;        posArr[b + 2] = z;
      posArr[b + 3] = x + 0.14; posArr[b + 4] = y + 0.82; posArr[b + 5] = z;
    }
    rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.46 })
    );
    rainLines.visible = false;
    rainLines.frustumCulled = false;
    scene.add(rainLines);

    // 5) Kartu UI Interaktif Simulator Fisika PLTS & Cuaca di Tab Neraca Energi
    buildSolarPhysicsUiCard();

    // 6) Hook tombol Skenario Bayangan, Mode Siang/Malam, dan applyEnvironmentLighting
    if (typeof window.setShadingScenario === 'function') {
      const _origShade = window.setShadingScenario;
      window.setShadingScenario = function (factor, btnEl) {
        solarSim.shadingFactor = factor;
        _origShade(factor, btnEl);
        recomputeSolarPhysicsAndAtmosphere();
      };
    }

    if (typeof applyEnvironmentLighting === 'function') {
      const _prevEnv = applyEnvironmentLighting;
      applyEnvironmentLighting = function () {
        _prevEnv.apply(this, arguments);
        if (!suppressEnvHook) recomputeSolarPhysicsAndAtmosphere();
      };
    }

    if (typeof toggleTimeMode === 'function') {
      toggleTimeMode = function () {
        solarSim.autoPlay = false;
        syncPlayButtonUi();
        if (isNightMode) {
          setSolarHour(10.25, true);
          showToast('Mode Siang (10:15 WIB): Langit cerah Bandung aktif, PLTS 1,4 kWp memanen energi surya secara real-time.');
        } else {
          setSolarHour(20.0, true);
          showToast('Mode Malam (20:00 WIB): Sensor LDR & radar microwave menyalakan lampu halte, PJU, dan lampu taman warga.');
        }
      };
    }

    window.setSolarWeather = function (wx, announce) {
      solarSim.weather = wx;
      recomputeSolarPhysicsAndAtmosphere();
      if (announce) {
        const desc = {
          clear: 'Cuaca Cerah: Iradians surya optimal (~950–1.020 W/m² pada puncak siang).',
          cloudy: 'Cuaca Berawan: Sinar langsung teredam awan kumulus, PLTS bekerja pada radiasi baur (~420–560 W/m²).',
          rain: 'Cuaca Hujan Bandung: Langit mendung & rintik hujan aktif, daya PLTS turun (~140–210 W/m²) dan baterai LiFePO4 memikul beban.',
        }[wx];
        if (desc) showToast(desc);
      }
    };

    recomputeSolarPhysicsAndAtmosphere();
  }

  function syncTimeModeButtonUi() {
    const btn   = document.getElementById('btn-time-mode');
    const icon  = document.getElementById('time-icon');
    const label = document.getElementById('time-label');
    if (!btn || !icon || !label) return;
    if (isNightMode) {
      icon.innerHTML = SVG_MOON_ICON;
      label.textContent = 'Malam (' + formatWibHour(solarSim.hour) + ')';
      btn.className = 'rf-ctrl-btn rf-info flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold transition';
    } else {
      icon.innerHTML = SVG_SUN_ICON;
      label.textContent = 'Siang (' + formatWibHour(solarSim.hour) + ' · ' + (solarSim.pvWatts / 1000).toFixed(2).replace('.', ',') + ' kW)';
      btn.className = 'rf-ctrl-btn rf-info flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold transition';
    }
  }

  function syncPlayButtonUi() {
    if (!solarUiRefs || !solarUiRefs.playBtn) return;
    solarUiRefs.playBtn.textContent = solarSim.autoPlay ? 'Jeda Siklus' : 'Putar Siklus';
    solarUiRefs.playBtn.classList.toggle('is-active', solarSim.autoPlay);
  }

  function setSolarHour(h, syncSlider) {
    solarSim.hour = Math.max(5.5, Math.min(20.0, h));
    if (syncSlider && solarUiRefs && solarUiRefs.slider) {
      solarUiRefs.slider.value = String(solarSim.hour.toFixed(2));
    }
    const shouldNight = (solarSim.hour < 5.85 || solarSim.hour > 18.10);
    if (shouldNight !== isNightMode) {
      isNightMode = shouldNight;
      suppressEnvHook = true;
      if (typeof applyEnvironmentLighting === 'function') applyEnvironmentLighting();
      suppressEnvHook = false;
    }
    recomputeSolarPhysicsAndAtmosphere();
  }

  function buildSolarPhysicsUiCard() {
    const panelEnergy = document.getElementById('panel-energy');
    if (!panelEnergy || document.getElementById('solar-physics-card')) return;
    const card = document.createElement('div');
    card.id = 'solar-physics-card';
    card.className = 'p-3 space-y-2.5 text-xs';
    card.innerHTML =
      '<div class="flex items-center justify-between gap-2">' +
        '<span class="font-bold text-slate-900">Simulator Fisika PLTS &amp; Cuaca</span>' +
        '<span class="text-[10px] font-mono-tech font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">10° Utara · -6,92° LS</span>' +
      '</div>' +
      '<div class="space-y-1">' +
        '<div class="flex items-center justify-between">' +
          '<span class="text-[11px] text-slate-600">Jam Surya Bandung: <strong id="sp-hour-val" class="font-mono-tech text-blue-700">10:15 WIB</strong></span>' +
          '<button id="sp-play-btn" type="button" class="sp-wx-btn px-2 py-0.5 text-[10px]">Putar Siklus</button>' +
        '</div>' +
        '<input id="sp-hour-slider" type="range" min="5.5" max="20.0" step="0.05" value="10.25" />' +
        '<div class="flex justify-between text-[9px] font-mono-tech text-slate-500"><span>05:30 Fajar</span><span>11:50 Transit</span><span>18:00 Senja</span><span>20:00 Malam</span></div>' +
      '</div>' +
      '<div class="grid grid-cols-3 gap-1.5" id="sp-wx-group">' +
        '<button type="button" data-wx="clear" class="sp-wx-btn is-active">' + SVG_WX_SUN + '<span>Cerah</span></button>' +
        '<button type="button" data-wx="cloudy" class="sp-wx-btn">' + SVG_WX_CLOUD + '<span>Berawan</span></button>' +
        '<button type="button" data-wx="rain" class="sp-wx-btn">' + SVG_WX_RAIN + '<span>Hujan</span></button>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-1.5 pt-0.5">' +
        '<div class="sp-metric"><div class="text-[10px] text-slate-500">Elevasi α / Sudut θ</div><div id="sp-angles" class="font-mono-tech font-semibold text-slate-900 text-[11px]">58° / θ=27° (0,89)</div></div>' +
        '<div class="sp-metric"><div class="text-[10px] text-slate-500">Iradians G_POA</div><div id="sp-gpoa" class="font-mono-tech font-semibold text-slate-900 text-[11px]">920 W/m²</div></div>' +
        '<div class="sp-metric"><div class="text-[10px] text-slate-500">Suhu Sel T_cell (γ)</div><div id="sp-tcell" class="font-mono-tech font-semibold text-slate-900 text-[11px]">51,4°C (η 90%)</div></div>' +
        '<div class="sp-metric"><div class="text-[10px] text-slate-500">Daya Panen PLTS</div><div id="sp-pvwatts" class="font-mono-tech font-bold text-blue-700 text-[11px]">1.095 W</div></div>' +
      '</div>' +
      '<div class="pt-1 border-t border-slate-200 flex items-center justify-between text-[11px]">' +
        '<span class="text-slate-600">Neraca Arus 48V:</span>' +
        '<span id="sp-net" class="font-mono-tech font-bold text-green-700">+927 W (+19,3 A Mengisi)</span>' +
      '</div>' +
      '<div class="text-[10px] font-mono-tech text-slate-500 leading-relaxed">' +
        'Rumus: P = P_STC · (G_POA/1000) · [1 − 0,0038(T_cell − 25)] · η_MPPT' +
      '</div>';
    panelEnergy.insertBefore(card, panelEnergy.firstChild);

    solarUiRefs = {
      slider:  card.querySelector('#sp-hour-slider'),
      hourVal: card.querySelector('#sp-hour-val'),
      playBtn: card.querySelector('#sp-play-btn'),
      wxBtns:  Array.from(card.querySelectorAll('#sp-wx-group .sp-wx-btn')),
      angles:  card.querySelector('#sp-angles'),
      gpoa:    card.querySelector('#sp-gpoa'),
      tcell:   card.querySelector('#sp-tcell'),
      pvwatts: card.querySelector('#sp-pvwatts'),
      net:     card.querySelector('#sp-net'),
    };

    solarUiRefs.slider.addEventListener('input', e => {
      solarSim.autoPlay = false;
      syncPlayButtonUi();
      setSolarHour(parseFloat(e.target.value), false);
    });
    solarUiRefs.playBtn.addEventListener('click', () => {
      solarSim.autoPlay = !solarSim.autoPlay;
      syncPlayButtonUi();
    });
    solarUiRefs.wxBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        window.setSolarWeather(btn.dataset.wx, true);
      });
    });
  }

  function recomputeSolarPhysicsAndAtmosphere() {
    const h = solarSim.hour;
    const wx = solarSim.weather;

    // --- A. Geometri Surya Bandung (Lintang φ = -6,92° LS, Bujur 107,61° BT -> transit surya ~11:50 WIB) ---
    const phi = THREE.MathUtils.degToRad(-6.92);
    const delta = THREE.MathUtils.degToRad(6.5); // Deklinasi surya utara sehingga matahari melintas di langit Utara Bandung
    const omega = THREE.MathUtils.degToRad((h - 11.84) * 15.0);

    const sinElev = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(omega);
    const elevRad = Math.asin(Math.max(-1, Math.min(1, sinElev)));
    const elevDeg = THREE.MathUtils.radToDeg(elevRad);

    // Vektor arah matahari di dunia 3D: +X Timur, +Y Atas, -Z Utara
    const sx = -Math.cos(delta) * Math.sin(omega);
    const sy = sinElev;
    const sNorth = Math.cos(phi) * Math.sin(delta) - Math.sin(phi) * Math.cos(delta) * Math.cos(omega);
    const sz = -sNorth;
    const sunDir = new THREE.Vector3(sx, sy, sz).normalize();

    // Normal bidang panel surya miring 10° menghadap Utara (-Z)
    const tiltRad = THREE.MathUtils.degToRad(10.0);
    const panelNormal = new THREE.Vector3(0, Math.cos(tiltRad), -Math.sin(tiltRad)).normalize();

    // Hukum Kosinus Lambert: cos(θ) = max(0, s · n)
    const cosTheta = elevDeg > 0 ? Math.max(0, sunDir.dot(panelNormal)) : 0;
    const incDeg = elevDeg > 0 ? THREE.MathUtils.radToDeg(Math.acos(Math.min(1, cosTheta))) : 90;

    // --- B. Iradians Atmosfer (Air Mass Kasten-Young + Elevasi Halte Aktif + Faktor Cuaca) ---
    let gPoa = 0;
    if (elevDeg > 0.5) {
      const am = 1.0 / (Math.max(0.02, sinElev) + 0.50572 * Math.pow(elevDeg + 6.07995, -1.6364));
      const altBoost = 1.0 + ((solarSim.elevM || 750) - 750) * 0.00008; // Udara lebih tipis di dataran tinggi Lembang
      const gBeamClear = 1120.0 * altBoost * Math.pow(0.76, Math.pow(am, 0.678));
      const gDiffClear = 132.0 * Math.sqrt(Math.max(0, sinElev));
      const wxBeam = wx === 'clear' ? 1.00 : (wx === 'cloudy' ? 0.34 : 0.06);
      const wxDiff = wx === 'clear' ? 1.00 : (wx === 'cloudy' ? 1.68 : 0.95);
      const shadeMul = (solarSim.shadingFactor / 0.85) * 0.91;
      gPoa = gBeamClear * wxBeam * cosTheta * shadeMul + gDiffClear * wxDiff * ((1 + Math.cos(tiltRad)) * 0.5);
    }

    // --- C. Suhu Ambien Bandung + Offset Mikro-Iklim Distrik, Suhu Sel Surya (NOCT) & Derating Termal (γ = -0,38%/°C) ---
    const dayCurve = Math.max(0, Math.sin(Math.PI * (h - 5.5) / 14.5));
    const wxTempDrop = wx === 'clear' ? 0 : (wx === 'cloudy' ? -2.3 : -4.8);
    const tAmb = 19.6 + 7.6 * dayCurve + wxTempDrop + (solarSim.tempOffsetC || 0.0);
    const tCell = tAmb + ((42.0 - 20.0) / 800.0) * gPoa;
    const tempEff = Math.min(1.06, Math.max(0.74, 1.0 - 0.0038 * (tCell - 25.0)));
    const mpptEff = 0.96;
    const pvWatts = Math.max(0, 1400.0 * (gPoa / 1000.0) * tempEff * mpptEff);

    // --- D. Beban Listrik Aktual Halte (PIDS + CCTV + IoT + SOS + Penerangan Radar + Charging Penumpang) ---
    const isDarkOrRain = isNightMode || wx === 'rain' || elevDeg < 6.0;
    const baseLoad = 60 + 14 + 10 + 5; // PIDS 60W + Dual CCTV 14W + IoT 4G 10W + Interkom SOS 5W = 89W
    const lightLoad = isNightMode ? 28 : (isDarkOrRain ? 16 : 4);
    const chgLoad = sim.on ? sim.p : 0;
    const sosLoad = sos.on ? 18 : 0;
    const loadWatts = baseLoad + lightLoad + chgLoad + sosLoad;
    const netWatts = pvWatts - loadWatts;

    solarSim.elevDeg = elevDeg;
    solarSim.incDeg = incDeg;
    solarSim.cosTheta = cosTheta;
    solarSim.gPoa = gPoa;
    solarSim.tAmb = tAmb;
    solarSim.tCell = tCell;
    solarSim.tempEff = tempEff;
    solarSim.pvWatts = pvWatts;
    solarSim.loadWatts = loadWatts;
    solarSim.netWatts = netWatts;
    solarSim.socPct = (solarSim.socWh / SOLAR_DATA.battery_wh) * 100;
    solarSim.sunDirVec.copy(sunDir);

    // --- E. Atmosfer Visual 3D: Modern Natural vs GTA San Andreas Classic (2004 Warm Golden Haze) ---
    const gta = !!solarSim.gtaSaMode;
    const dayFactor = THREE.MathUtils.clamp((elevDeg + 4.0) / 22.0, 0, 1);
    const goldenFactor = elevDeg > -5 && elevDeg < 22 ? (1.0 - Math.abs(elevDeg - 6.0) / 16.0) : 0;
    const goldenClamped = THREE.MathUtils.clamp(goldenFactor, 0, 1) * (wx === 'clear' ? 1.0 : 0.35);

    const topClear  = new THREE.Color(gta ? 0x3b6ca8 : 0x1668c9);
    const horClear  = new THREE.Color(gta ? 0xf2a65a : 0x9ed4fc);
    const topGolden = new THREE.Color(gta ? 0x4a3052 : 0x274c77);
    const horGolden = new THREE.Color(gta ? 0xff7b29 : 0xf59e42);
    const topNight  = new THREE.Color(gta ? 0x120d26 : 0x050914);
    const horNight  = new THREE.Color(gta ? 0x2d1b3d : 0x0f1b33);

    const topCol = topNight.clone().lerp(topClear, dayFactor).lerp(topGolden, goldenClamped * (gta ? 0.72 : 0.55));
    const horCol = horNight.clone().lerp(horClear, dayFactor).lerp(horGolden, goldenClamped * (gta ? 0.92 : 0.82));

    if (wx === 'cloudy') {
      topCol.lerp(new THREE.Color(isNightMode ? 0x0f172a : (gta ? 0x7c7469 : 0x5c738e)), 0.65);
      horCol.lerp(new THREE.Color(isNightMode ? 0x1e293b : (gta ? 0xc8b294 : 0xaec0d4)), 0.72);
    } else if (wx === 'rain') {
      topCol.lerp(new THREE.Color(isNightMode ? 0x090f1a : 0x364559), 0.82);
      horCol.lerp(new THREE.Color(isNightMode ? 0x131d2e : 0x6f8096), 0.85);
    }

    if (skyUniforms) {
      skyUniforms.uTopColor.value.copy(topCol);
      skyUniforms.uHorizonColor.value.copy(horCol);
      skyUniforms.uGroundColor.value.setHex(isNightMode ? 0x09120d : (gta ? 0x3d482b : 0x2d4a2e));
      skyUniforms.uSunDir.value.copy(sunDir);
      skyUniforms.uSunColor.value.setHex((gta || goldenClamped > 0.25) ? 0xffad5c : 0xfff6d6);
      skyUniforms.uSunStrength.value = dayFactor * (wx === 'clear' ? (gta ? 1.32 : 1.05) : (wx === 'cloudy' ? 0.32 : 0.08));
      skyUniforms.uStarStrength.value = (1.0 - dayFactor) * (wx === 'clear' ? 1.0 : (wx === 'cloudy' ? 0.25 : 0.0));
    }

    if (typeof renderer !== 'undefined' && renderer) {
      renderer.toneMappingExposure = gta ? (isNightMode ? 1.15 : 1.18) : 1.08;
    }

    if (scene) {
      scene.background = horCol.clone();
      // Kepadatan kabut atmosfer skala Open-World 2,4 km agar gedung jauh & pegunungan tampak dramatis
      const fogDensity = isNightMode
        ? (wx === 'rain' ? 0.0024 : (gta ? 0.00135 : 0.00115))
        : (wx === 'clear' ? (gta ? 0.00105 : 0.00072) : (wx === 'cloudy' ? 0.00145 : 0.00235));
      if (!scene.fog || !(scene.fog instanceof THREE.FogExp2)) {
        scene.fog = new THREE.FogExp2(horCol.getHex(), fogDensity);
      } else {
        scene.fog.color.copy(horCol);
        scene.fog.density = fogDensity;
      }
    }

    // Posisi Bola Matahari, Bulan & Lampu Matahari Utama (mengikuti kamera & fokus dunia terbuka)
    const camX = (typeof camera !== 'undefined' && camera) ? camera.position.x : 0;
    const camZ = (typeof camera !== 'undefined' && camera) ? camera.position.z : 0;
    if (sunGroup3D) {
      sunGroup3D.visible = elevDeg > -3.5 && wx !== 'rain';
      sunGroup3D.position.set(camX + sunDir.x * 1780, sunDir.y * 1780, camZ + sunDir.z * 1780);
      if (sunDiscMat) sunDiscMat.color.setHex((gta || goldenClamped > 0.3) ? 0xffbe76 : 0xfffbeb);
      if (sunCoronaMat) sunCoronaMat.opacity = wx === 'clear' ? (gta ? 1.0 : 0.92) : 0.38;
    }
    if (moonGroup3D) {
      moonGroup3D.visible = elevDeg <= 1.0 && wx !== 'rain';
      moonGroup3D.position.set(camX - 580, 1080, camZ - 680);
      if (moonHaloMat) moonHaloMat.opacity = wx === 'clear' ? 0.75 : 0.28;
    }

    const foc = window.__owFocusPos || ((typeof controls !== 'undefined' && controls) ? controls.target : { x: 0, z: 0 });
    const snapX = Math.round((foc.x || 0));
    const snapZ = Math.round((foc.z || 0));
    if (typeof sunLight !== 'undefined' && sunLight) {
      if (sunLight.target) {
        sunLight.target.position.set(snapX, 0, snapZ);
        sunLight.target.updateMatrixWorld();
      }
      if (elevDeg > 0.5) {
        const shadowDir = sunDir.clone();
        shadowDir.y = Math.max(0.18, shadowDir.y);
        shadowDir.normalize();
        sunLight.position.set(snapX + shadowDir.x * 88, shadowDir.y * 88, snapZ + shadowDir.z * 88);
        const wxSunMul = wx === 'clear' ? 1.0 : (wx === 'cloudy' ? 0.46 : 0.20);
        sunLight.intensity = (0.35 + (gta ? 1.42 : 1.30) * Math.sin(Math.max(0.05, elevRad))) * wxSunMul;
        const sunCol = new THREE.Color(gta ? 0xffe2b0 : 0xfffbeb).lerp(new THREE.Color(0xff9248), goldenClamped * 0.85);
        if (wx !== 'clear') sunCol.lerp(new THREE.Color(0xcbd5e1), 0.45);
        sunLight.color.copy(sunCol);
      } else {
        sunLight.position.set(snapX - 28, 56, snapZ - 34);
        sunLight.intensity = wx === 'rain' ? 0.06 : 0.16;
        sunLight.color.setHex(gta ? 0x818cf8 : 0x60a5fa);
      }
    }
    if (typeof hemiLight !== 'undefined' && hemiLight) {
      hemiLight.color.copy(topCol.clone().lerp(new THREE.Color(gta ? 0xffedd5 : 0xffffff), 0.45));
      hemiLight.groundColor.setHex(isNightMode ? 0x111827 : (gta ? 0x4b4634 : 0x3b523b));
      hemiLight.intensity = isNightMode ? 0.26 : (wx === 'clear' ? 0.82 : (wx === 'cloudy' ? 0.72 : 0.56));
    }
    if (typeof ambientLight !== 'undefined' && ambientLight) {
      ambientLight.intensity = isNightMode ? 0.20 : (wx === 'clear' ? 0.38 : 0.42);
    }

    // Awan, Hujan & Pantulan Aspal Basah
    const cloudCol = isNightMode
      ? new THREE.Color(gta ? 0x261c38 : 0x1e293b)
      : (wx === 'clear' ? new THREE.Color(gta ? 0xfff3df : 0xffffff) : (wx === 'cloudy' ? new THREE.Color(0xdbe4ee) : new THREE.Color(0x64748b)));
    cloudClusters.forEach(cl => {
      cl.mat.color.copy(cloudCol);
      cl.mat.opacity = isNightMode ? 0.48 : (wx === 'clear' ? 0.76 : (wx === 'cloudy' ? 0.90 : 0.95));
      cl.group.visible = wx !== 'clear' || (cl.idx % 2 === 0);
      const sc = cl.baseScale * (wx === 'clear' ? 0.92 : (wx === 'cloudy' ? 1.25 : 1.45));
      cl.group.scale.setScalar(sc);
    });
    if (rainLines) rainLines.visible = (wx === 'rain');
    if (mainRoadMeshRef && mainRoadMeshRef.material) {
      mainRoadMeshRef.material.roughness = wx === 'rain' ? 0.24 : 0.85;
      mainRoadMeshRef.material.metalness = wx === 'rain' ? 0.16 : 0.04;
    }

    // Nyalakan bertahap lampu jalan, kendaraan, lobi gedung, dan taman warga saat senja/malam/hujan lebat
    const duskGlow = isNightMode ? 1.0 : (elevDeg < 9.0 ? THREE.MathUtils.clamp((9.0 - elevDeg) / 9.0, 0, 0.85) : (wx === 'rain' ? 0.55 : 0.0));
    solarSim.duskGlow = duskGlow;
    updateNightStreetAndVehicleLights(duskGlow);
    if (window.OpenWorld && typeof window.OpenWorld.onAtmosphereChange === 'function') {
      window.OpenWorld.onAtmosphereChange(solarSim, isNightMode);
    }
    syncTimeModeButtonUi();
    updateSolarUiReadout();
  }

  function updateSolarUiReadout() {
    // Sinkron tombol Cuaca di header kanan atas
    if (solarSim.wxBtnHeader) {
      const ic = solarSim.wxBtnHeader.querySelector('#hdr-wx-icon');
      const lb = solarSim.wxBtnHeader.querySelector('#hdr-wx-lbl');
      const map = {
        clear:  [SVG_WX_SUN,   'Cerah'],
        cloudy: [SVG_WX_CLOUD, 'Berawan'],
        rain:   [SVG_WX_RAIN,  'Hujan'],
      }[solarSim.weather];
      if (ic && map) ic.innerHTML = map[0];
      if (lb && map) lb.textContent = map[1];
      solarSim.wxBtnHeader.classList.toggle('rf-info', solarSim.weather !== 'clear');
    }
    if (!solarUiRefs) return;
    solarUiRefs.hourVal.textContent = formatWibHour(solarSim.hour) + ' WIB';
    solarUiRefs.wxBtns.forEach(b => b.classList.toggle('is-active', b.dataset.wx === solarSim.weather));
    const elStr = solarSim.elevDeg > 0 ? Math.round(solarSim.elevDeg) + '°' : 'Di bawah ufuk';
    solarUiRefs.angles.textContent = solarSim.elevDeg > 0
      ? elStr + ' / θ=' + Math.round(solarSim.incDeg) + '° (' + solarSim.cosTheta.toFixed(2).replace('.', ',') + ')'
      : 'Malam (cos θ = 0)';
    solarUiRefs.gpoa.textContent = Math.round(solarSim.gPoa).toLocaleString('id-ID') + ' W/m²';
    solarUiRefs.tcell.textContent = solarSim.tCell.toFixed(1).replace('.', ',') + '°C (η ' + Math.round(solarSim.tempEff * 100) + '%)';
    solarUiRefs.pvwatts.textContent = Math.round(solarSim.pvWatts).toLocaleString('id-ID') + ' W';

    const net = solarSim.netWatts;
    const amps = net / 48.0;
    const sign = net >= 0 ? '+' : '';
    solarUiRefs.net.textContent = sign + Math.round(net) + ' W (' + sign + amps.toFixed(1).replace('.', ',') + ' A ' + (net >= 0 ? 'Mengisi' : 'Baterai') + ')';
    solarUiRefs.net.className = 'font-mono-tech font-bold ' + (net >= 0 ? 'text-green-700' : 'text-amber-700');
  }

  function solarAtmosTick(dt) {
    // 1) Time-lapse otomatis siklus matahari bila diaktifkan
    if (solarSim.autoPlay) {
      let nextH = solarSim.hour + dt * 0.85;
      if (nextH > 20.0) nextH = 5.5;
      setSolarHour(nextH, true);
    }

    // 2) Integrasi energi ke SoC baterai LiFePO4 (dipercepat lembut agar responsif saat demo)
    solarSim.socWh = THREE.MathUtils.clamp(
      solarSim.socWh + (solarSim.netWatts * dt * 12.0) / 3600.0,
      SOLAR_DATA.battery_wh * 0.20,
      SOLAR_DATA.battery_wh
    );
    solarSim.socPct = (solarSim.socWh / SOLAR_DATA.battery_wh) * 100;

    // 3) Kubah langit, bola matahari/bulan, bayangan, awan & hujan selalu mengikuti posisi XZ kamera / fokus Open-World
    const foc = window.__owFocusPos || ((typeof controls !== 'undefined' && controls) ? controls.target : { x: 0, z: 0 });
    if (typeof camera !== 'undefined' && camera) {
      if (skyDomeMesh) skyDomeMesh.position.set(camera.position.x, 0, camera.position.z);
      if (sunGroup3D && sunGroup3D.visible) {
        const sd = solarSim.sunDirVec;
        sunGroup3D.position.set(camera.position.x + sd.x * 1780, sd.y * 1780, camera.position.z + sd.z * 1780);
      }
      if (moonGroup3D && moonGroup3D.visible) {
        moonGroup3D.position.set(camera.position.x - 580, 1080, camera.position.z - 680);
      }
    }
    if (cloudAnchorGrp) {
      cloudAnchorGrp.position.set(foc.x || 0, 0, foc.z || 0);
    }
    if (typeof sunLight !== 'undefined' && sunLight && sunLight.target) {
      const sx = Math.round(foc.x || 0), sz = Math.round(foc.z || 0);
      if (sunLight.target.position.x !== sx || sunLight.target.position.z !== sz) {
        sunLight.target.position.set(sx, 0, sz);
        sunLight.target.updateMatrixWorld();
        if (solarSim.elevDeg > 0.5) {
          const sd = solarSim.sunDirVec.clone();
          sd.y = Math.max(0.18, sd.y); sd.normalize();
          sunLight.position.set(sx + sd.x * 88, sd.y * 88, sz + sd.z * 88);
        } else {
          sunLight.position.set(sx - 28, 56, sz - 34);
        }
      }
    }
    cloudClusters.forEach(cl => {
      if (!cl.group.visible) return;
      cl.group.position.x += cl.speed * dt;
      if (cl.group.position.x > 360) cl.group.position.x = -360;
    });

    // 4) Animasi rintik hujan saat mode Hujan aktif (mengikuti posisi fokus aktif)
    if (rainLines && rainLines.visible && rainGeo) {
      rainLines.position.set(foc.x || 0, 0, (foc.z || 0) - 8);
      const arr = rainGeo.attributes.position.array;
      const fall = 18.5 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i]     -= fall * 0.17;
        arr[i + 1] -= fall;
        arr[i + 3] -= fall * 0.17;
        arr[i + 4] -= fall;
        if (arr[i + 1] < 0.05) {
          const nx = (Math.random() - 0.5) * 76;
          const ny = 18.5 + Math.random() * 4.5;
          const nz = -22 + Math.random() * 48;
          arr[i]     = nx;        arr[i + 1] = ny;        arr[i + 2] = nz;
          arr[i + 3] = nx + 0.14; arr[i + 4] = ny + 0.82; arr[i + 5] = nz;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // 5) Skala partikel aliran arus pengisian PLTS di mode X-Ray proporsional terhadap daya surya aktual
    if (typeof energyParticles !== 'undefined' && typeof energyParticlesGroup !== 'undefined' && energyParticlesGroup && energyParticlesGroup.visible) {
      const pRatio = THREE.MathUtils.clamp(solarSim.pvWatts / 1150, 0, 1.15);
      energyParticles.forEach(p => {
        if (p.type === 'charge') {
          if (solarSim.pvWatts < 15) {
            p.mesh.visible = false;
          } else {
            p.mesh.visible = true;
            p.mesh.scale.setScalar(0.55 + 0.65 * pRatio);
          }
        }
      });
    }
  }

  // Tata letak: tombol panel teknis & sidebar selalu di bawah kartu judul, tidak menumpuk
  function layoutUi() {
    const card = document.querySelector('header > div:first-child');
    const btn = document.getElementById('btn-toggle-sidebar'), side = document.getElementById('left-sidebar');
    if (!card || !btn || !side) return;
    const apply = () => {
      const top = Math.round(card.getBoundingClientRect().bottom + 10);
      btn.style.setProperty('top', top + 'px', 'important');
      side.style.setProperty('top', (top + btn.offsetHeight + 8) + 'px', 'important');
    };
    apply();
    window.addEventListener('resize', apply);
    if (window.ResizeObserver) new ResizeObserver(apply).observe(card);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(apply);
  }

  // ---------- Loop terpadu (menyatu ke dalam animate() di main.js tanpa requestAnimationFrame ganda) ----------
  function startTick() {
    let last = performance.now(), lcdAcc = 0, csAcc = 0, uiSolarAcc = 0;
    window.onRefineTick = function () {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const t = now / 1000;

      solarAtmosTick(dt);
      uiSolarAcc += dt; if (uiSolarAcc > 0.25) { uiSolarAcc = 0; if (sim.on || solarSim.autoPlay) recomputeSolarPhysicsAndAtmosphere(); }
      lcdAcc += dt; if (lcdAcc > 1 / 30) { lcdAcc = 0; updateLcdDisplay(t, isNightMode); }
      if (domePan) domePan.rotation.y = Math.sin(t * 0.5) * 2.0;
      alarmTick(t);
      sosTick(t, dt);
      assistTick(t, dt);
      trafficTick(t, dt);
      if (panicButtonMesh) panicButtonMesh.position.z = (sos.on || t < sosPressUntil) ? 0.060 : 0.076;
      chargeStep(dt);
      csAcc += dt; if (csAcc > 0.2) { csAcc = 0; if (sim.on || (csPanel && !csPanel.hidden)) csUpdate(); }
      for (let i = 0; i < externalTickCallbacks.length; i++) {
        externalTickCallbacks[i](dt, t);
      }
    };
  }

  // Bridge bersih untuk modul Open-World (ow-world.js, ow-player.js, ow-traffic.js, ow-hud.js)
  window.__refineBridge = {
    solarSim,
    recomputeSolar: () => recomputeSolarPhysicsAndAtmosphere(),
    setSolarHour: (h, sync) => setSolarHour(h, sync),
    getMainRoadMesh: () => mainRoadMeshRef,
    getHeroSurfaceRefs: () => heroSurfaceRefs,
    getHeroBus: () => brtBus,
    registerTick: fn => { if (typeof fn === 'function') externalTickCallbacks.push(fn); },
    playUiBeep: (f, d, v) => beep(f || 660, 0, d || 0.07, 'sine', v || 0.045),
  };
})();
