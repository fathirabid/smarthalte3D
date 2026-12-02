/**
 * ow-traffic.js — Lalu Lintas Kota Otonom Ringan (60 FPS), Warga Trotoar Skala 1:1 & Armada Bus Listrik BRT 6 Stasiun
 * Smart Solar Bus Stop 3D — Metropolitan Bandung Urban Digital Twin (2,4 km × 2,4 km)
 *
 * Fitur Utama:
 *  1. Dynamic Traffic Bubble (~175 m di sekitar fokus kamera): Pool 20 kendaraan AI ringan (.glb rendah poligon +
 *     variasi cat bodi perkotaan GTA SA + contact blob shadow) yang patuh lajur kiri Indonesia, menjaga jarak aman,
 *     mengerem halus di persimpangan, dan steril 100% dari koridor utama Halte Alun-Alun (0, 0).
 *  2. Sidewalk Pedestrian Bubble (~135 m): Pool 12 pejalan kaki .glb beranimasi tulang dengan tinggi proporsional 1:1
 *     (1,64 m – 1,73 m sesuai tinggi armature asli masing-masing .glb + contact blob shadow) di trotoar jalan H & V.
 *  3. Armada 5 Bus Listrik Koridor Otonom (TMB-E02 s/d TMB-E06 + pelacakan TMB-E01 Pusat):
 *     Melaju di 4 koridor jalan raya tertutup dan menepi presisi ke teluk Halte Surya identik 1:1
 *     (BRT-02 Dago, BRT-03 Sukajadi, BRT-04 Lembang, BRT-05 Pasteur, BRT-06 Asia-Afrika) lengkap pintu geser,
 *     lampu sein kiri, papan LED koridor, dan bayangan kontak lembut di aspal.
 */

(function () {
  'use strict';

  const BUBBLE_SPAWN_MIN = 54.0;
  const BUBBLE_SPAWN_MAX = 168.0;
  const BUBBLE_DESPAWN   = 188.0;
  const AI_VEHICLE_COUNT = 20;
  const AI_PED_COUNT     = 12;

  // Hanya menggunakan aset .glb kendaraan ringan (< 3.300 tris/unit) dengan variasi warna bodi khas perkotaan GTA SA
  const VERIFIED_TRAFFIC_SPECS = [
    { name: 'Sedan Komuter Silver',     file: 'Car by Quaternius - Cz6yDaUcM9.glb',             len: 4.16, speed: 10.8, isTwoWheeler: false, paintHex: null },
    { name: 'Taksi Kota Kuning',        file: 'Car by Quaternius - Cz6yDaUcM9.glb',             len: 4.18, speed: 11.0, isTwoWheeler: false, paintHex: 0xeab308 },
    { name: 'City Hatchback Biru',      file: 'Car by Poly by Google - 75h3mi6uHuC.glb',        len: 4.12, speed: 10.5, isTwoWheeler: false, paintHex: null },
    { name: 'City Hatchback Putih',     file: 'Car by Poly by Google - 75h3mi6uHuC.glb',        len: 4.12, speed: 10.6, isTwoWheeler: false, paintHex: 0xe2e8f0 },
    { name: 'SUV Keluarga Urban',       file: 'SUV by Quaternius - xsMtZhBkxL.glb',             len: 4.40, speed: 11.2, isTwoWheeler: false, paintHex: null },
    { name: 'SUV Eksekutif Hitam',      file: 'SUV by Quaternius - xsMtZhBkxL.glb',             len: 4.44, speed: 11.5, isTwoWheeler: false, paintHex: 0x334155 },
    { name: 'Sports Car GT Merah',      file: 'Sports Car by Quaternius - 1mkmFkAz5v.glb',      len: 4.22, speed: 13.4, isTwoWheeler: false, paintHex: null },
    { name: 'Sports Coupe Zamrud',      file: 'Sports Car by Quaternius - 1mkmFkAz5v.glb',      len: 4.22, speed: 13.0, isTwoWheeler: false, paintHex: 0x0f766e },
    { name: 'Sedan Patroli Polisi 112', file: 'Police Car by Quaternius - BwwnUrWGmV.glb',      len: 4.25, speed: 12.2, isTwoWheeler: false, isPolice: true },
    { name: 'Vespa Sprint Klasik',      file: 'Vespa by Jasmine Roberts - blGLclvvdEM.glb',     len: 1.95, speed:  9.8, isTwoWheeler: true },
    { name: 'Motor Sport 600cc',        file: 'Motorcycle by Poly by Google - cFvmALDjMKw.glb', len: 2.10, speed: 12.0, isTwoWheeler: true },
    { name: 'Motor Komuter Harian',     file: 'Motorcycle by Poly by Google - dse64pqMKAR.glb', len: 2.05, speed: 10.8, isTwoWheeler: true },
  ];

  // Tinggi tulang asli (nativeH) terverifikasi presisi dari masing-masing file .glb agar skala manusia 100% 1:1 (1,64 – 1,73 m)!
  const PED_SPECS = [
    { file: 'Man by Quaternius - HMnuH5geEG.glb',              nativeH: 4.84, targetH: 1.73 },
    { file: 'Woman Casual by Quaternius - jpKRgGDxhk.glb',     nativeH: 4.64, targetH: 1.64 },
    { file: 'Hoodie Character by Quaternius - gKLBoRsyKe.glb', nativeH: 1.87, targetH: 1.70 },
    { file: 'Punk by Quaternius - BTALZymknF.glb',             nativeH: 1.97, targetH: 1.72 },
  ];

  // 4 Rute Loop Persegi Panjang Bus Listrik Trans Metro Bandung (bayZ = st.originZ + 3.41, persis sejajar kanstin 1:1!)
  const BRT_CORRIDOR_DEFS = [
    {
      id: 'TMB-E02',
      corridor: 'K2 • CBD DAGO',
      accent: '#f59e0b',
      x1: 420.0, x2: 780.0, z1: 7.975, z2: 340.0,
      phase: 0.06,
      cruiseSpeed: 10.8,
      stops: [{ stationId: 'halte-dago', x: 560.0, bayZ: 3.41 }],
    },
    {
      id: 'TMB-E03',
      corridor: 'K3 • SUKAJADI',
      accent: '#10b981',
      x1: -780.0, x2: -420.0, z1: 7.975, z2: 340.0,
      phase: 0.20,
      cruiseSpeed: 10.5,
      stops: [{ stationId: 'halte-sukajadi', x: -580.0, bayZ: 3.41 }],
    },
    {
      id: 'TMB-E04',
      corridor: 'K4 • LEMBANG',
      accent: '#38bdf8',
      x1: -420.0, x2: 420.0, z1: -640.0, z2: -340.0,
      phase: 0.42,
      cruiseSpeed: 11.2,
      stops: [{ stationId: 'halte-lembang', x: 160.0, bayZ: -644.565 }],
    },
    {
      id: 'TMB-E05',
      corridor: 'K5 • PASTEUR - AA',
      accent: '#a855f7',
      x1: -420.0, x2: 780.0, z1: 660.0, z2: 980.0,
      phase: 0.12,
      cruiseSpeed: 11.6,
      stops: [
        { stationId: 'halte-pasteur',    x: -220.0, bayZ: 654.71 },
        { stationId: 'halte-asiaafrika', x:  600.0, bayZ: 654.71 },
      ],
    },
    {
      id: 'TMB-E06',
      corridor: 'K5 • ASIA AFRIKA',
      accent: '#f43f5e',
      x1: -420.0, x2: 780.0, z1: 660.0, z2: 980.0,
      phase: 0.62,
      cruiseSpeed: 11.6,
      stops: [
        { stationId: 'halte-pasteur',    x: -220.0, bayZ: 654.71 },
        { stationId: 'halte-asiaafrika', x:  600.0, bayZ: 654.71 },
      ],
    },
  ];

  const Traffic = {
    group: null,
    aiVehicles: [],
    aiPeds: [],
    brtBuses: [],
    enabled: true,
    getFocusXZ,
    getAllBrtSnapshots,
  };
  window.OpenWorldTraffic = Traffic;

  // =========================================================================
  // 1. HELPER KOORDINAT FOKUS KAMERA & ZONA STERIL KORIDOR UTAMA HALTE ALUN-ALUN
  // =========================================================================
  function getFocusXZ() {
    if (typeof controls !== 'undefined' && controls && controls.target) {
      return { x: controls.target.x, z: controls.target.z };
    }
    if (window.__owFocusPos) {
      return { x: window.__owFocusPos.x, z: window.__owFocusPos.z };
    }
    if (typeof camera !== 'undefined' && camera) {
      return { x: camera.position.x, z: camera.position.z };
    }
    return { x: 0, z: 0 };
  }

  // Koridor utama Halte Alun-Alun + bentang hero Jl. Dr. Setiabudhi (X = ±232 m) dimiliki 100% oleh lalu lintas
  // 1:1 js/refine2.js -> armada AI bubble tidak boleh tumpang-tindih / memicu "seam" di bentang ini.
  function isInCentralHeroCorridor(x, z) {
    return (x > -232.0 && x < 232.0 && z > -14.0 && z < 24.0);
  }

  // =========================================================================
  // 2. POOL KENDARAAN LALU LINTAS AI RINGAN (.GLB + CONTACT BLOB SHADOW)
  // =========================================================================
  const trafficGlbCache = new Map();

  function getBlobShadowMat() {
    if (window.OpenWorld && window.OpenWorld.blobShadowMat) {
      return window.OpenWorld.blobShadowMat;
    }
    return new THREE.MeshBasicMaterial({ color: 0x05080e, transparent: true, opacity: 0.55, depthWrite: false });
  }

  function loadTrafficVehicleMesh(spec, onReady) {
    const loader = (typeof THREE.GLTFLoader === 'function') ? new THREE.GLTFLoader() : null;
    if (!loader) return;

    const buildFromRaw = rawClone => {
      const unwanted = [];
      const meshRefs = [];
      rawClone.traverse(o => {
        if (o.isCamera || o.isLight || /^camera$/i.test(o.name) || /^mesh1650827471$|^group1650827471$/i.test(o.name)) {
          unwanted.push(o);
          return;
        }
        if (o.isMesh) {
          o.castShadow = false; // Bayangan dinamis hanya diaktifkan saat dekat fokus kamera (< 44 m)
          o.receiveShadow = true;
          meshRefs.push(o);

          if (Array.isArray(o.material)) {
            o.material = o.material.map(m => {
              const cm = m ? m.clone() : m;
              if (cm) tuneCarMaterial(cm, spec.paintHex);
              return cm;
            });
          } else if (o.material) {
            o.material = o.material.clone();
            tuneCarMaterial(o.material, spec.paintHex);
          }
        }
      });
      unwanted.forEach(o => { if (o.parent) o.parent.remove(o); });

      rawClone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rawClone);
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const wrapper = new THREE.Group();
      const inner = new THREE.Group();
      const shifted = new THREE.Group();
      shifted.add(rawClone);
      shifted.position.set(-center.x, -box.min.y, -center.z);
      inner.add(shifted);

      if (size.z >= size.x) inner.rotation.y = Math.PI / 2;

      if (spec.isTwoWheeler) {
        inner.updateMatrixWorld(true);
        const vPos = new THREE.Vector3();
        const topY = size.y * 0.70;
        let sumTopX = 0, countTop = 0;
        inner.traverse(m => {
          if (m.isMesh && m.geometry && m.geometry.attributes && m.geometry.attributes.position) {
            const pa = m.geometry.attributes.position;
            const step = Math.max(1, Math.floor(pa.count / 100));
            for (let k = 0; k < pa.count; k += step) {
              vPos.fromBufferAttribute(pa, k).applyMatrix4(m.matrixWorld);
              if (vPos.y >= topY) { sumTopX += vPos.x; countTop++; }
            }
          }
        });
        if (countTop > 0 && (sumTopX / countTop) < -0.005) inner.rotation.y += Math.PI;
      }

      const horiz = Math.max(size.x, size.z, 0.01);
      inner.scale.setScalar(spec.len / horiz);
      wrapper.add(inner);

      // Contact Blob Shadow lembut di bawah sasis kendaraan (khas RenderWare GTA SA)
      const blob = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.len * 1.14, spec.isTwoWheeler ? 0.95 : 2.25),
        getBlobShadowMat()
      );
      blob.rotation.x = -Math.PI * 0.5;
      blob.position.y = 0.012;
      wrapper.add(blob);

      if (spec.isTwoWheeler) {
        const jMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
        const hMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 });
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.42, 0.26), jMat);
        torso.position.set(-0.08, 0.92, 0); torso.rotation.z = -0.25;
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), hMat);
        helm.position.set(0.04, 1.24, 0);
        wrapper.add(torso, helm);
      }

      const halfL = spec.len * 0.48;
      const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: 0.4 });
      const brkMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xff1e1e, emissiveIntensity: 0.25 });
      if (spec.isTwoWheeler) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), hlMat);
        hl.position.set(halfL * 0.88, 0.75, 0);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.10), brkMat);
        tl.position.set(-halfL * 0.90, 0.66, 0);
        wrapper.add(hl, tl);
      } else {
        [-0.66, 0.66].forEach(wz => {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.20), hlMat);
          hl.position.set(halfL, 0.62, wz);
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.22), brkMat);
          tl.position.set(-halfL, 0.66, wz);
          wrapper.add(hl, tl);
        });
      }

      onReady(wrapper, hlMat, brkMat, meshRefs);
    };

    if (trafficGlbCache.has(spec.file)) {
      const entry = trafficGlbCache.get(spec.file);
      if (entry.scene) buildFromRaw(entry.scene.clone(true));
      else entry.queue.push(buildFromRaw);
      return;
    }
    const entry = { scene: null, queue: [buildFromRaw] };
    trafficGlbCache.set(spec.file, entry);
    loader.load(encodeURI('assets/models/' + spec.file), gltf => {
      if (!gltf || !gltf.scene) return;
      entry.scene = gltf.scene;
      entry.queue.forEach(fn => fn(entry.scene.clone(true)));
      entry.queue.length = 0;
    });
  }

  function tuneCarMaterial(m, paintHex) {
    if (m.metalness !== undefined && m.metalness > 0.42 && !m.envMap) {
      m.metalness = 0.24;
      m.roughness = Math.max(0.32, m.roughness || 0.4);
    }
    if (paintHex && m.color && !m.map) {
      const n = (m.name || '').toLowerCase();
      const hsl = { h: 0, s: 0, l: 0 };
      m.color.getHSL(hsl);
      const isBodyPaint = /main|body|paint|car|primary|coat/i.test(n) || (hsl.s > 0.36 && hsl.l > 0.16 && hsl.l < 0.82 && !/light|lamp|glass|win|tire|wheel|bumper|black|dark/i.test(n));
      if (isBodyPaint) {
        m.color.setHex(paintHex);
      }
    }
  }

  function pickSpawnOnBubbleRoad(fx, fz, minR, maxR, spec) {
    const ow = window.OpenWorld;
    if (!ow) return null;
    const isMoto = !!(spec && spec.isTwoWheeler);

    for (let attempt = 0; attempt < 22; attempt++) {
      const useHorizontal = Math.random() < 0.54;
      if (useHorizontal) {
        const r = ow.hRoads[Math.floor(Math.random() * ow.hRoads.length)];
        const dz = Math.abs(r.z - fz);
        if (dz > maxR) continue;
        const maxDx = Math.sqrt(Math.max(0, maxR * maxR - dz * dz));
        const minDx = dz < minR ? Math.sqrt(Math.max(0, minR * minR - dz * dz)) : 8.0;
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = fx + side * (minDx + Math.random() * Math.max(8.0, maxDx - minDx));
        if (x < r.x1 + 20 || x > r.x2 - 20) continue;
        if (isInCentralHeroCorridor(x, r.z)) continue;

        const dir = Math.random() < 0.5 ? 1 : -1;
        // Sub-lajur motor selalu lebih dekat kanstin (terpisah dari lajur mobil) di seluruh kota.
        // Khusus Jl. Dr. Setiabudhi: offset dipatok persis sama dengan lajur hero js/refine2.js
        // (mobil Z = 7,20 / 9,65 m & motor Z = 5,80 / 11,10 m) agar tidak ada lompatan lajur di X = ±232 m.
        let laneOff;
        if (r.id === 'h-setiabudhi') {
          laneOff = isMoto ? (dir === 1 ? 2.175 : 3.125) : (dir === 1 ? 0.775 : 1.675);
        } else {
          // Motor selalu di sub-lajur TERLUAR (dekat kanstin), mobil di sub-lajur dalam
          const half = r.w * 0.5;
          const carOff = Math.max(1.55, Math.min(half * 0.42, half - 2.2));
          const motoOff = Math.max(carOff + 1.30, half - 1.15);
          laneOff = isMoto ? motoOff : carOff;
        }
        const z = r.z + (dir === 1 ? -laneOff : laneOff);
        if (tooCloseToOtherAi(x, z, 11.5)) continue;
        return {
          axis: 'x', road: r, dir, laneOff,
          x, z, heading: dir === 1 ? 0 : Math.PI,
        };
      } else {
        const r = ow.vRoads[Math.floor(Math.random() * ow.vRoads.length)];
        if (r.w < 9.0) continue;
        const dx = Math.abs(r.x - fx);
        if (dx > maxR) continue;
        const maxDz = Math.sqrt(Math.max(0, maxR * maxR - dx * dx));
        const minDz = dx < minR ? Math.sqrt(Math.max(0, minR * minR - dx * dx)) : 8.0;
        const side = Math.random() < 0.5 ? -1 : 1;
        const z = fz + side * (minDz + Math.random() * Math.max(8.0, maxDz - minDz));
        if (z < r.z1 + 20 || z > r.z2 - 20) continue;
        if (isInCentralHeroCorridor(r.x, z)) continue;

        const dir = Math.random() < 0.5 ? 1 : -1;
        // Motor di sub-lajur terluar (dekat kanstin), mobil di sub-lajur dalam
        const halfV = r.w * 0.5;
        const carOffV = Math.max(1.55, Math.min(halfV * 0.42, halfV - 2.2));
        const motoOffV = Math.max(carOffV + 1.30, halfV - 1.15);
        const laneOff = isMoto ? motoOffV : carOffV;
        const x = r.x + (dir === 1 ? laneOff : -laneOff);
        if (tooCloseToOtherAi(x, z, 11.5)) continue;
        return {
          axis: 'z', road: r, dir, laneOff,
          x, z, heading: dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5,
        };
      }
    }
    return null;
  }

  function tooCloseToOtherAi(x, z, minDist) {
    const d2 = minDist * minDist;
    for (let i = 0; i < Traffic.aiVehicles.length; i++) {
      const o = Traffic.aiVehicles[i];
      if (!o.active) continue;
      const dx = o.x - x, dz = o.z - z;
      if (dx * dx + dz * dz < d2) return true;
    }
    return false;
  }

  function initAiVehiclePool(parentGrp) {
    const focus = getFocusXZ();
    for (let i = 0; i < AI_VEHICLE_COUNT; i++) {
      const spec = VERIFIED_TRAFFIC_SPECS[i % VERIFIED_TRAFFIC_SPECS.length];
      const slot = {
        idx: i,
        spec,
        mesh: null,
        meshRefs: [],
        castingShadow: false,
        hlMat: null,
        brkMat: null,
        active: false,
        axis: 'x',
        road: null,
        dir: 1,
        laneOff: 2.25,
        x: 0,
        z: 9999,
        heading: 0,
        curSpeed: 0,
        baseSpeed: spec.speed * (0.88 + (i % 5) * 0.06),
        braking: false,
      };
      Traffic.aiVehicles.push(slot);

      loadTrafficVehicleMesh(spec, (mesh, hlMat, brkMat, meshRefs) => {
        slot.mesh = mesh;
        slot.hlMat = hlMat;
        slot.brkMat = brkMat;
        slot.meshRefs = meshRefs || [];
        mesh.visible = false;
        parentGrp.add(mesh);

        const sp = pickSpawnOnBubbleRoad(focus.x, focus.z, BUBBLE_SPAWN_MIN, BUBBLE_SPAWN_MAX, slot.spec);
        if (sp) activateAiSlot(slot, sp);
      });
    }
  }

  function activateAiSlot(slot, sp) {
    slot.axis = sp.axis;
    slot.road = sp.road;
    slot.dir = sp.dir;
    slot.laneOff = sp.laneOff;
    slot.x = sp.x;
    slot.z = sp.z;
    slot.heading = sp.heading;
    slot.curSpeed = slot.baseSpeed * 0.75;
    slot.active = true;
    if (slot.mesh) {
      slot.mesh.position.set(slot.x, 0.05, slot.z);
      slot.mesh.rotation.y = slot.heading;
      slot.mesh.visible = true;
    }
  }

  function updateAiVehicles(dt, t, fx, fz) {
    const ow = window.OpenWorld;
    const sSim = window.__refineBridge ? window.__refineBridge.solarSim : null;
    const lightsOn = !!(isNightMode || (sSim && (sSim.duskGlow > 0.25 || sSim.weather !== 'clear')));

    for (let i = 0; i < Traffic.aiVehicles.length; i++) {
      const v = Traffic.aiVehicles[i];
      if (!v.mesh) continue;

      const distFocus = Math.hypot(v.x - fx, v.z - fz);
      if (!v.active || distFocus > BUBBLE_DESPAWN) {
        const sp = pickSpawnOnBubbleRoad(fx, fz, BUBBLE_SPAWN_MIN, BUBBLE_SPAWN_MAX, v.spec);
        if (sp) activateAiSlot(v, sp);
        else { v.active = false; v.mesh.visible = false; }
        continue;
      }

      // Hanya nyalakan castShadow pada kendaraan yang dekat fokus (< 44 m)
      const wantShadow = distFocus < 44.0;
      if (wantShadow !== v.castingShadow) {
        v.castingShadow = wantShadow;
        for (let m = 0; m < v.meshRefs.length; m++) {
          v.meshRefs[m].castShadow = wantShadow;
        }
      }

      if (v.axis === 'x') {
        if (v.x < v.road.x1 + 14 || v.x > v.road.x2 - 14 || isInCentralHeroCorridor(v.x + v.dir * 8.0, v.z)) {
          const sp = pickSpawnOnBubbleRoad(fx, fz, BUBBLE_SPAWN_MIN, BUBBLE_SPAWN_MAX, v.spec);
          if (sp) activateAiSlot(v, sp);
          continue;
        }
      } else {
        if (v.z < v.road.z1 + 14 || v.z > v.road.z2 - 14 || isInCentralHeroCorridor(v.x, v.z + v.dir * 8.0)) {
          const sp = pickSpawnOnBubbleRoad(fx, fz, BUBBLE_SPAWN_MIN, BUBBLE_SPAWN_MAX, v.spec);
          if (sp) activateAiSlot(v, sp);
          continue;
        }
      }

      let targetSpd = v.baseSpeed * (v.road.highway ? 1.32 : 1.0);
      let braking = false;

      // 1) Jaga jarak aman antar kendaraan AI di lajur yang sama
      for (let j = 0; j < Traffic.aiVehicles.length; j++) {
        if (i === j) continue;
        const o = Traffic.aiVehicles[j];
        if (!o.active || o.axis !== v.axis || o.dir !== v.dir) continue;
        // Mobil & motor memiliki sub-lajur terpisah -> jangan saling menganggap "satu lajur"
        if (!!o.spec.isTwoWheeler !== !!v.spec.isTwoWheeler) continue;
        if (v.axis === 'x') {
          if (Math.abs(o.z - v.z) > 1.8) continue;
          const gap = (o.x - v.x) * v.dir;
          if (gap > 0 && gap < 12.5) {
            targetSpd = Math.min(targetSpd, gap < 6.4 ? 0 : o.curSpeed * ((gap - 6.0) / 6.5));
            if (gap < 9.5) braking = true;
          }
        } else {
          if (Math.abs(o.x - v.x) > 1.8) continue;
          const gap = (o.z - v.z) * v.dir;
          if (gap > 0 && gap < 12.5) {
            targetSpd = Math.min(targetSpd, gap < 6.4 ? 0 : o.curSpeed * ((gap - 6.0) / 6.5));
            if (gap < 9.5) braking = true;
          }
        }
      }

      // 2) Jaga jarak terhadap Bus Listrik BRT Koridor
      for (let b = 0; b < Traffic.brtBuses.length; b++) {
        const bus = Traffic.brtBuses[b];
        const dx = bus.x - v.x, dz = bus.z - v.z;
        const fwdGap = v.axis === 'x' ? dx * v.dir : dz * v.dir;
        const latGap = v.axis === 'x' ? Math.abs(dz) : Math.abs(dx);
        if (fwdGap > 0 && fwdGap < 15.0 && latGap < 2.6) {
          targetSpd = Math.min(targetSpd, fwdGap < 9.0 ? 0 : bus.curSpeed * 0.7);
          braking = true;
        }
      }

      // 3) Kepatuhan fase lampu simpang utama
      if (ow && !v.road.highway) {
        if (v.axis === 'x') {
          for (let k = 0; k < ow.vRoads.length; k++) {
            const vr = ow.vRoads[k];
            if (vr.w < 11.0) continue;
            const distToInt = (vr.x - v.x) * v.dir;
            if (distToInt > 6.5 && distToInt < 15.5) {
              const phase = Math.sin(t * 0.42 + vr.x * 0.008 + v.road.z * 0.008);
              if (phase < -0.15) { targetSpd = 0; braking = true; }
              break;
            }
          }
        } else {
          for (let k = 0; k < ow.hRoads.length; k++) {
            const hr = ow.hRoads[k];
            const distToInt = (hr.z - v.z) * v.dir;
            if (distToInt > 6.5 && distToInt < 15.5) {
              const phase = Math.sin(t * 0.42 + v.road.x * 0.008 + hr.z * 0.008);
              if (phase > 0.15) { targetSpd = 0; braking = true; }
              break;
            }
          }
        }
      }

      const accelRate = targetSpd < v.curSpeed ? 18.0 : 8.5;
      v.curSpeed += (targetSpd - v.curSpeed) * Math.min(1, accelRate * dt);
      if (v.curSpeed < 0.05) v.curSpeed = 0;
      v.braking = braking || v.curSpeed < 0.4;

      if (v.axis === 'x') v.x += v.dir * v.curSpeed * dt;
      else v.z += v.dir * v.curSpeed * dt;

      v.mesh.position.set(v.x, 0.05, v.z);
      v.mesh.rotation.y = v.heading;

      if (v.hlMat) v.hlMat.emissiveIntensity = lightsOn ? 2.4 : 0.35;
      if (v.brkMat) v.brkMat.emissiveIntensity = v.braking ? 3.0 : (lightsOn ? 1.0 : 0.2);
    }
  }

  // =========================================================================
  // 3. SIDEWALK PEDESTRIAN BUBBLE SKALA 1:1 (1,64 – 1,73 M + CONTACT SHADOW)
  // =========================================================================
  function pickSidewalkSpawn(fx, fz) {
    const ow = window.OpenWorld;
    if (!ow) return null;
    for (let a = 0; a < 20; a++) {
      const useH = Math.random() < 0.62;
      if (useH) {
        const r = ow.hRoads[Math.floor(Math.random() * ow.hRoads.length)];
        if (r.highway) continue;
        const dz = Math.abs(r.z - fz);
        if (dz > 125) continue;
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = fx + (Math.random() * 2 - 1) * 110;
        const z = (r.id === 'h-setiabudhi')
          ? (side === -1 ? -0.35 : 15.45)
          : (r.z + side * (r.w * 0.5 + 1.45));
        if (x < r.x1 + 20 || x > r.x2 - 20) continue;
        if (x > -62 && x < 62 && z > -50 && z < 58) continue;
        // Jangan tabrak mulut simpang jalan vertikal
        if (ow.vRoads.some(vr => Math.abs(x - vr.x) < vr.w * 0.5 + 3.2)) continue;
        // Jangan tabrak tapak 5 halte satelit di trotoar utara
        if (side === -1 && ow.stations.some(st => !st.isOriginHero && Math.abs(st.roadZ - r.z) < 0.5 && Math.abs(x - st.x) < 10.5)) {
          continue;
        }
        return { axis: 'x', x, z, dir: Math.random() < 0.5 ? 1 : -1, minC: r.x1 + 18, maxC: r.x2 - 18 };
      } else {
        const r = ow.vRoads[Math.floor(Math.random() * ow.vRoads.length)];
        if (r.highway || r.w < 9.0) continue;
        const dx = Math.abs(r.x - fx);
        if (dx > 125) continue;
        const side = Math.random() < 0.5 ? -1 : 1;
        const z = fz + (Math.random() * 2 - 1) * 110;
        const x = r.x + side * (r.w * 0.5 + 1.35);
        if (z < r.z1 + 20 || z > r.z2 - 20) continue;
        if (x > -62 && x < 62 && z > -50 && z < 58) continue;
        if (ow.hRoads.some(hr => Math.abs(z - hr.z) < hr.w * 0.5 + 3.4)) continue;
        return { axis: 'z', x, z, dir: Math.random() < 0.5 ? 1 : -1, minC: r.z1 + 18, maxC: r.z2 - 18 };
      }
    }
    return null;
  }

  function initSidewalkPedestrians(parentGrp) {
    if (typeof THREE.GLTFLoader !== 'function') return;
    const loader = new THREE.GLTFLoader();
    const focus = getFocusXZ();
    const pedBlobGeo = new THREE.PlaneGeometry(0.62, 0.62);

    for (let i = 0; i < AI_PED_COUNT; i++) {
      const ps = PED_SPECS[i % PED_SPECS.length];
      const ped = {
        mesh: null,
        skinnedMeshes: [],
        castingShadow: false,
        mixer: null,
        active: false,
        axis: 'x',
        x: 0,
        z: 9999,
        dir: 1,
        minC: -1100,
        maxC: 1100,
        speed: 1.18 + (i % 4) * 0.14,
      };
      Traffic.aiPeds.push(ped);

      loader.load(encodeURI('assets/models/' + ps.file), gltf => {
        if (!gltf || !gltf.scene) return;
        const root = gltf.scene;
        const skinned = [];
        root.traverse(o => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            o.frustumCulled = false;
            skinned.push(o);
          }
        });

        // Skala presisi 1:1 sesuai tinggi tulang asli masing-masing model (Man=4.84->1.73m, Woman=4.64->1.64m, dst.)
        const exactScale = ps.targetH / ps.nativeH;
        root.scale.setScalar(exactScale);
        root.position.set(0, 0, 0);

        const wrap = new THREE.Group();
        wrap.add(root);

        const pedBlob = new THREE.Mesh(pedBlobGeo, getBlobShadowMat());
        pedBlob.rotation.x = -Math.PI * 0.5;
        pedBlob.position.y = 0.008;
        wrap.add(pedBlob);

        wrap.visible = false;
        parentGrp.add(wrap);
        ped.mesh = wrap;
        ped.skinnedMeshes = skinned;

        const clips = gltf.animations || [];
        if (clips.length) {
          ped.mixer = new THREE.AnimationMixer(root);
          const walkClip = clips.find(c => /Walk/i.test(c.name)) || clips[0];
          if (walkClip) {
            const act = ped.mixer.clipAction(walkClip);
            act.play();
            ped.mixer.update((i * 0.37) % 1.5);
          }
        }

        const sp = pickSidewalkSpawn(focus.x, focus.z);
        if (sp) {
          ped.axis = sp.axis; ped.x = sp.x; ped.z = sp.z; ped.dir = sp.dir; ped.minC = sp.minC; ped.maxC = sp.maxC;
          ped.active = true;
          wrap.position.set(ped.x, 0.16, ped.z);
          wrap.rotation.y = ped.axis === 'x'
            ? (ped.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5)
            : (ped.dir === 1 ? 0 : Math.PI);
          wrap.visible = true;
        }
      });
    }
  }

  function updateSidewalkPedestrians(dt, fx, fz) {
    const ow = window.OpenWorld;
    for (let i = 0; i < Traffic.aiPeds.length; i++) {
      const p = Traffic.aiPeds[i];
      if (!p.mesh) continue;
      const dist = Math.hypot(p.x - fx, p.z - fz);
      const coord = p.axis === 'x' ? p.x : p.z;
      if (!p.active || dist > 148 || coord < p.minC || coord > p.maxC || (p.x > -60 && p.x < 60 && p.z > -48 && p.z < 56)) {
        const sp = pickSidewalkSpawn(fx, fz);
        if (sp) {
          p.axis = sp.axis; p.x = sp.x; p.z = sp.z; p.dir = sp.dir; p.minC = sp.minC; p.maxC = sp.maxC;
          p.active = true;
          p.mesh.visible = true;
        } else {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
      }

      const wantShadow = dist < 34.0;
      if (wantShadow !== p.castingShadow) {
        p.castingShadow = wantShadow;
        for (let s = 0; s < p.skinnedMeshes.length; s++) {
          p.skinnedMeshes[s].castShadow = wantShadow;
        }
      }

      if (p.axis === 'x') {
        const nextX = p.x + p.dir * p.speed * dt;
        // Putar balik rapi sebelum mulut persimpangan jalan vertikal
        if (ow && ow.vRoads.some(vr => Math.abs(nextX - vr.x) < vr.w * 0.5 + 2.8)) {
          p.dir *= -1;
        } else {
          p.x = nextX;
        }
        p.mesh.rotation.y = p.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        const nextZ = p.z + p.dir * p.speed * dt;
        if (ow && ow.hRoads.some(hr => Math.abs(nextZ - hr.z) < hr.w * 0.5 + 3.0)) {
          p.dir *= -1;
        } else {
          p.z = nextZ;
        }
        p.mesh.rotation.y = p.dir === 1 ? 0 : Math.PI;
      }

      p.mesh.position.set(p.x, 0.16, p.z);

      if (p.mixer && dist < 85) {
        p.mixer.update(dt);
      }
    }
  }

  // =========================================================================
  // 4. ARMADA MULTI-BUS LISTRIK BRT TRANS METRO BANDUNG (TMB-E02 s/d TMB-E06)
  // =========================================================================
  function makeBrtDestinationTexture(code, label, accent) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 96;
    const c = cv.getContext('2d');
    c.fillStyle = '#060b16';
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = accent || '#06b6d4';
    c.fillRect(10, 12, 128, 72);
    c.fillStyle = '#041019';
    c.font = 'bold 34px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText(code, 74, 59);

    c.fillStyle = '#fde047';
    c.font = 'bold 30px "Space Grotesk", sans-serif';
    c.textAlign = 'left';
    c.fillText(label, 154, 46);
    c.fillStyle = '#67e8f9';
    c.font = '600 20px "JetBrains Mono", monospace';
    c.fillText('ZERO EMISSION EV • SMART SOLAR BRT', 154, 76);
    return new THREE.CanvasTexture(cv);
  }

  function createCorridorBrtBusMesh(def) {
    const g = new THREE.Group();

    const bodyBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.34, metalness: 0.35 });
    const skirtDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.25 });
    const roofWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.55 });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a, emissive: 0xbae6fd, emissiveIntensity: isNightMode ? 0.85 : 0.12, roughness: 0.14, metalness: 0.65,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const rimMat  = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });

    const blob = new THREE.Mesh(new THREE.PlaneGeometry(9.45, 2.85), getBlobShadowMat());
    blob.rotation.x = -Math.PI * 0.5;
    blob.position.y = 0.012;
    g.add(blob);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(8.56, 0.92, 2.36), bodyBlue);
    lower.position.y = 0.84; lower.castShadow = true; lower.receiveShadow = true;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(8.64, 0.34, 2.40), skirtDark);
    bumper.position.y = 0.46;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(8.42, 1.32, 2.32), winMat);
    cabin.position.y = 1.92; cabin.castShadow = true;
    const cantRail = new THREE.Mesh(new THREE.BoxGeometry(8.52, 0.30, 2.36), roofWhite);
    cantRail.position.y = 2.70; cantRail.castShadow = true;

    const evPack = new THREE.Mesh(new THREE.BoxGeometry(4.40, 0.26, 1.68), roofWhite);
    evPack.position.set(-0.3, 2.98, 0);
    const accentStripe = new THREE.Mesh(
      new THREE.BoxGeometry(8.58, 0.14, 2.38),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(def.accent), roughness: 0.35 })
    );
    accentStripe.position.y = 1.28;
    g.add(lower, bumper, cabin, cantRail, evPack, accentStripe);

    const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.88, 0.04), doorLeafMat);
    doorL.position.set(1.58, 1.38, -1.19);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.88, 0.04), doorLeafMat);
    doorR.position.set(2.18, 1.38, -1.19);
    g.add(doorL, doorR);

    const ledTex = makeBrtDestinationTexture(def.id.replace('TMB-', ''), def.corridor, def.accent);
    const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
    const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.30), ledMat);
    frontSign.position.set(4.27, 2.52, 0);
    frontSign.rotation.y = Math.PI * 0.5;
    const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(1.90, 0.30), ledMat);
    sideSign.position.set(0.20, 2.45, -1.175);
    sideSign.rotation.y = Math.PI;
    g.add(frontSign, sideSign);

    [[-2.55, -1.12], [-2.55, 1.12], [2.55, -1.12], [2.55, 1.12]].forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 14), tireMat);
      wheel.rotation.x = Math.PI * 0.5;
      wheel.position.set(wx, 0.46, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.29, 10), rimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(wx, 0.46, wz);
      g.add(wheel, rim);
    });

    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: 1.5 });
    const brkMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xff1e1e, emissiveIntensity: 0.4 });
    const sigMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xfbbf24, emissiveIntensity: 0.1 });
    [-0.86, 0.86].forEach(wz => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.32), hlMat);
      hl.position.set(4.31, 0.72, wz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.32), brkMat);
      tl.position.set(-4.31, 0.86, wz);
      g.add(hl, tl);
    });
    const sigFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.18), sigMat);
    sigFront.position.set(4.30, 0.94, -0.96);
    const sigRear = sigFront.clone();
    sigRear.position.set(-4.30, 1.12, -0.96);
    g.add(sigFront, sigRear);

    return { mesh: g, winMat, hlMat, brkMat, sigMat, doorL, doorR };
  }

  function initCorridorBrtFleet(parentGrp) {
    BRT_CORRIDOR_DEFS.forEach(def => {
      const built = createCorridorBrtBusMesh(def);
      parentGrp.add(built.mesh);

      const laneOff = 2.45;
      const lx2 = def.x2 + laneOff;
      const rx1 = def.x1 - laneOff;
      const tz1 = def.z1 - laneOff, bz2 = def.z2 + laneOff;

      const seg0Len = lx2 - rx1;
      const seg1Len = bz2 - tz1;
      const seg2Len = lx2 - rx1;
      const seg3Len = bz2 - tz1;
      const totalPerimeter = seg0Len + seg1Len + seg2Len + seg3Len;

      const bus = {
        id: def.id,
        corridor: def.corridor,
        accent: def.accent,
        def,
        mesh: built.mesh,
        winMat: built.winMat,
        hlMat: built.hlMat,
        brkMat: built.brkMat,
        sigMat: built.sigMat,
        doorL: built.doorL,
        doorR: built.doorR,
        doorOpen: 0,
        rx1, lx2, tz1, bz2,
        segLengths: [seg0Len, seg1Len, seg2Len, seg3Len],
        totalPerimeter,
        dist: (def.phase * totalPerimeter) % totalPerimeter,
        curSpeed: def.cruiseSpeed,
        x: def.x1,
        z: tz1,
        heading: 0,
        status: 'MELAJU',
        dockedStationId: null,
        dwellTimer: 0,
        lastStoppedId: null,
      };
      Traffic.brtBuses.push(bus);
      updateSingleCorridorBus(bus, 0.016, 0);
    });
  }

  function updateSingleCorridorBus(bus, dt, t) {
    const sSim = window.__refineBridge ? window.__refineBridge.solarSim : null;
    const nightGlow = !!(isNightMode || (sSim && (sSim.duskGlow > 0.25 || sSim.weather !== 'clear')));
    bus.winMat.emissiveIntensity = nightGlow ? 0.95 : 0.14;
    bus.hlMat.emissiveIntensity = nightGlow ? 2.8 : 0.65;

    const targetDoor = (bus.dwellTimer > 0.8) ? 1.0 : 0.0;
    bus.doorOpen += (targetDoor - bus.doorOpen) * Math.min(1, 5.5 * dt);
    if (bus.doorL && bus.doorR) {
      bus.doorL.position.x = 1.58 - bus.doorOpen * 0.52;
      bus.doorR.position.x = 2.18 + bus.doorOpen * 0.52;
      bus.doorL.position.z = -1.19 - bus.doorOpen * 0.04;
      bus.doorR.position.z = -1.19 - bus.doorOpen * 0.04;
    }

    if (bus.dwellTimer > 0) {
      bus.dwellTimer -= dt;
      bus.curSpeed = 0;
      bus.status = 'BERHENTI DI HALTE';
      bus.brkMat.emissiveIntensity = 3.2;
      bus.sigMat.emissiveIntensity = Math.sin(t * 9.0) > 0 ? 3.5 : 0.15;
      if (bus.dwellTimer <= 0) {
        bus.dwellTimer = 0;
        bus.dockedStationId = null;
      }
      return;
    }

    let rem = bus.dist;
    let leg = 0;
    while (leg < 3 && rem > bus.segLengths[leg]) {
      rem -= bus.segLengths[leg];
      leg++;
    }
    if (leg !== 0) bus.lastStoppedId = null;

    let targetSpd = bus.def.cruiseSpeed;
    let bayPullOffset = 0;
    let blinkingLeft = false;

    if (leg === 0) {
      const curX = bus.rx1 + rem;
      for (let i = 0; i < bus.def.stops.length; i++) {
        const st = bus.def.stops[i];
        const dx = st.x - curX;
        if (dx > -0.8 && dx < 26.0 && bus.lastStoppedId !== st.stationId) {
          blinkingLeft = true;
          const pullRatio = 1.0 - Math.min(1, Math.max(0, Math.abs(dx) / 22.0));
          bayPullOffset = (st.bayZ - bus.tz1) * pullRatio;
          targetSpd = Math.max(1.6, bus.def.cruiseSpeed * (Math.max(0, dx) / 22.0));
          bus.status = 'MENDEKATI ' + st.stationId.replace('halte-', '').toUpperCase();
          if (dx <= 0.45) {
            bus.dist = st.x - bus.rx1;
            bus.x = st.x;
            bus.z = st.bayZ;
            bus.heading = 0;
            bus.dwellTimer = 8.5;
            bus.dockedStationId = st.stationId;
            bus.lastStoppedId = st.stationId;
            bus.mesh.position.set(bus.x, 0.05, bus.z);
            bus.mesh.rotation.y = 0;
            return;
          }
          break;
        } else if (dx <= -0.8 && dx > -18.0 && bus.lastStoppedId === st.stationId) {
          const mergeRatio = 1.0 - Math.min(1, Math.abs(dx) / 18.0);
          bayPullOffset = (st.bayZ - bus.tz1) * mergeRatio;
          blinkingLeft = true;
        }
      }
    }

    const distToCorner = bus.segLengths[leg] - rem;
    if (distToCorner < 14.0) targetSpd = Math.min(targetSpd, 6.2);

    bus.curSpeed += (targetSpd - bus.curSpeed) * Math.min(1, 6.0 * dt);
    bus.dist = (bus.dist + bus.curSpeed * dt) % bus.totalPerimeter;
    if (!blinkingLeft) bus.status = 'MELAJU';

    rem = bus.dist;
    leg = 0;
    while (leg < 3 && rem > bus.segLengths[leg]) {
      rem -= bus.segLengths[leg];
      leg++;
    }

    if (leg === 0) {
      bus.x = bus.rx1 + rem;
      bus.z = bus.tz1 + bayPullOffset;
      bus.heading = 0;
    } else if (leg === 1) {
      bus.x = bus.lx2;
      bus.z = bus.tz1 + rem;
      bus.heading = -Math.PI * 0.5;
    } else if (leg === 2) {
      bus.x = bus.lx2 - rem;
      bus.z = bus.bz2;
      bus.heading = Math.PI;
    } else {
      bus.x = bus.rx1;
      bus.z = bus.bz2 - rem;
      bus.heading = Math.PI * 0.5;
    }

    bus.mesh.position.set(bus.x, 0.05, bus.z);
    bus.mesh.rotation.y = bus.heading;
    bus.brkMat.emissiveIntensity = targetSpd < bus.curSpeed - 1.0 ? 2.6 : (nightGlow ? 0.9 : 0.25);
    bus.sigMat.emissiveIntensity = blinkingLeft && Math.sin(t * 9.0) > 0 ? 3.2 : 0.1;
  }

  function getAllBrtSnapshots() {
    const out = [];
    const br = window.__refineBridge;
    const hero = br && typeof br.getHeroBus === 'function' ? br.getHeroBus() : null;
    if (hero && hero.group) {
      out.push({
        id: 'TMB-E01',
        corridor: 'K1 • KORIDOR UTAMA UPI',
        accent: '#06b6d4',
        x: hero.x || 0,
        z: hero.z || 3.41,
        heading: 0,
        status: hero.state === 'dwelling' ? 'BERHENTI DI HALTE' : 'MELAJU',
        dockedStationId: hero.state === 'dwelling' ? 'halte-upi' : null,
      });
    }
    for (let i = 0; i < Traffic.brtBuses.length; i++) {
      const b = Traffic.brtBuses[i];
      out.push({
        id: b.id,
        corridor: b.corridor,
        accent: b.accent,
        x: b.x,
        z: b.z,
        heading: b.heading,
        status: b.status,
        dockedStationId: b.dockedStationId,
      });
    }
    return out;
  }

  // =========================================================================
  // 5. LOOP UTAMA & INISIALISASI LALU LINTAS OPEN-WORLD
  // =========================================================================
  function tickOpenWorldTraffic(dt, t) {
    if (!Traffic.enabled) return;
    const clampedDt = Math.min(dt, 0.05);
    const focus = getFocusXZ();

    updateAiVehicles(clampedDt, t, focus.x, focus.z);
    updateSidewalkPedestrians(clampedDt, focus.x, focus.z);
    for (let i = 0; i < Traffic.brtBuses.length; i++) {
      updateSingleCorridorBus(Traffic.brtBuses[i], clampedDt, t);
    }
  }

  function initOpenWorldTraffic() {
    if (typeof scene === 'undefined' || !scene || !window.__refineBridge || !window.OpenWorld || !window.OpenWorld.worldGroup) {
      setTimeout(initOpenWorldTraffic, 90);
      return;
    }
    if (Traffic.group) return;

    const grp = new THREE.Group();
    grp.name = 'owTrafficAndBrtFleet';
    window.OpenWorld.worldGroup.add(grp);
    Traffic.group = grp;

    initAiVehiclePool(grp);
    initSidewalkPedestrians(grp);
    initCorridorBrtFleet(grp);

    window.__refineBridge.registerTick(tickOpenWorldTraffic);
  }

  if (document.readyState === 'complete') {
    setTimeout(initOpenWorldTraffic, 150);
  } else {
    window.addEventListener('load', () => setTimeout(initOpenWorldTraffic, 150));
  }
})();
