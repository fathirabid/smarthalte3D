/**
 * ow-world.js — Open-World 2,4 km × 2,4 km (Arsitektur Blok Perkotaan 3D GTA San Andreas, 60 FPS Spatial Chunking & 6 Halte 1:1)
 * Smart Solar Bus Stop 3D — Metropolitan Bandung Urban Digital Twin (5,76 km²)
 *
 * Fitur Utama:
 *  1. Eksplorasi Kamera 3D Bebas Murni (OrbitControls) di atas peta kota 2,4 km × 2,4 km tanpa karakter playable.
 *  2. 6 Stasiun Smart Solar Bus Stop Identik 1:1 (BRT-01 s/d BRT-06): 5 halte satelit dikloning langsung
 *     1:1 dari geometri shelterGroup utama lengkap Auto-LOD jarak jauh (> 165 m mengistirahatkan mikro-detail interior,
 *     < 165 m atau saat halte dipilih tampil 100% identik 1:1 hingga baut & ubin taktil).
 *  3. Tata Kota Urban Street-Block Gaya GTA San Andreas (RenderWare Look):
 *     - Blok kota tertutup pelataran beton kusam, gang aspal (service alleys), kantong parkir, & kanstin trotoar tegas
 *       (bebas hamparan rumput kosong di tepi jalan raya!).
 *     - Deretan gedung Perimeter Streetwall rapat menghadap jalan raya: perpaduan ruko beretalase toko (shopfront + kanopi +
 *       plang toko), apartemen bata merah, menara perkantoran lengkap parapet atap & unit HVAC, serta model .glb perkotaan
 *       terkurasi (tanpa pondok fantasi poligon berat).
 *     - Barisan pohon palem boulevard tinggi khas Los Santos + pohon peneduh .glb ringan.
 *  4. Optimasi GPU 60 FPS: Spatial Chunking (320 × 320 m) dengan frustumCulled = true + computeBoundingSphere()
 *     sehingga ~80% geometri di luar layar otomatis di-skip oleh WebGL.
 */

(function () {
  'use strict';

  // =========================================================================
  // 1. KONSTANTA DUNIA & PRNG DETERMINISTIK
  // =========================================================================
  const WORLD_HALF = 1200; // -1200 m s/d +1200 m -> 2.400 m × 2.400 m
  const CHUNK_SIZE = 160;  // Grid kolider logis
  const RENDER_CHUNK = 320; // Ukuran chunk render WebGL untuk Frustum Culling cepat

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20261128);
  const randRange = (min, max) => min + (max - min) * rng();
  const randPick = arr => arr[Math.floor(rng() * arr.length)];

  // =========================================================================
  // 2. DATA 5 DISTRIK KOTA & JARINGAN 6 STASIUN SMART SOLAR BUS STOP (1:1)
  // =========================================================================
  const DISTRICTS = {
    campus: {
      id: 'campus',
      name: 'Kawasan Kampus Setiabudhi',
      sub: 'Koridor Pendidikan & Ruko Komuter Terpadu • 750 mdpl',
      groundHex: 0x2d4329,
      elevM: 750,
    },
    cbd: {
      id: 'cbd',
      name: 'CBD Metropolitan Dago',
      sub: 'Pusat Pencakar Langit & Bisnis Bandung Timur • 705 mdpl',
      groundHex: 0x3b424c,
      elevM: 705,
    },
    suburb: {
      id: 'suburb',
      name: 'Kawasan Sukajadi & Taman Kota',
      sub: 'Distrik Residensial Urban & Danau Kota • 740 mdpl',
      groundHex: 0x2b4a2c,
      elevM: 740,
    },
    industrial: {
      id: 'industrial',
      name: 'Technopark & Ring-Road Pasteur',
      sub: 'Kawasan Pergudangan Surya & Jalan Bebas Hambatan • 690 mdpl',
      groundHex: 0x434952,
      elevM: 690,
    },
    highland: {
      id: 'highland',
      name: 'Dataran Tinggi Lembang',
      sub: 'Kaki Pegunungan Bandung Utara & Observatorium • 1.080 mdpl',
      groundHex: 0x234425,
      elevM: 1080,
    },
  };

  function getDistrictAt(x, z) {
    if (z < -250) return DISTRICTS.highland;
    if (Math.abs(x) <= 270 && z >= -250 && z <= 250) return DISTRICTS.campus;
    if (x > 270) return DISTRICTS.cbd;
    if (z > 250) return DISTRICTS.industrial;
    return DISTRICTS.suburb;
  }

  // 6 Stasiun Smart Solar Bus Stop Identik 1:1 (menggunakan mobil parkir ringan < 2.500 tris)
  const SOLAR_STATIONS = [
    {
      id: 'halte-upi',
      code: 'BRT-01',
      name: 'Halte Pusat UPI Setiabudhi',
      signTitle: 'HALTE Alun-Alun Bandung',
      signSub: 'Jl. Dr. Setiabudhi  ·  Universitas Pendidikan Indonesia',
      districtId: 'campus',
      x: 0.0,
      originZ: 0.0,
      z: -0.45,
      roadZ: 7.975,
      roadW: 12.55,
      elevM: 750,
      shadingFactor: 0.85,
      tempOffsetC: 0.0,
      accent: '#06b6d4',
      isOriginHero: true,
      note: 'Stasiun pusat referensi lengkap (Pin 3D, X-Ray konduit, simulasi sensor & ramp otomatis).',
    },
    {
      id: 'halte-dago',
      code: 'BRT-02',
      name: 'Halte CBD Dago Metropolitan',
      signTitle: 'HALTE CBD DAGO',
      signSub: 'Jl. Dr. Setiabudhi Timur  ·  Kawasan Finansial Dago',
      districtId: 'cbd',
      x: 560.0,
      originZ: 0.0,
      z: -0.45,
      roadZ: 7.975,
      roadW: 12.55,
      elevM: 715,
      shadingFactor: 0.72,
      tempOffsetC: 1.8,
      accent: '#f59e0b',
      parkedCar: { file: 'Sports Car by Quaternius - 1mkmFkAz5v.glb', len: 4.22, dx: -12.2, dz: -2.4, ry: 0.18 },
      note: 'Model identik 1:1 di ngarai gedung tinggi (shading 0,72) & Urban Heat Island (+1,8°C).',
    },
    {
      id: 'halte-sukajadi',
      code: 'BRT-03',
      name: 'Halte Taman Sukajadi Asri',
      signTitle: 'HALTE SUKAJADI',
      signSub: 'Jl. Setiabudhi Barat  ·  Taman & Danau Kota Sukajadi',
      districtId: 'suburb',
      x: -580.0,
      originZ: 0.0,
      z: -0.45,
      roadZ: 7.975,
      roadW: 12.55,
      elevM: 740,
      shadingFactor: 0.82,
      tempOffsetC: -0.4,
      accent: '#10b981',
      parkedCar: { file: 'Car by Quaternius - Cz6yDaUcM9.glb', len: 4.18, dx: -12.2, dz: -2.4, ry: -0.14 },
      note: 'Model identik 1:1 dengan naungan pohon rindang (shading 0,82) & udara sejuk taman (-0,4°C).',
    },
    {
      id: 'halte-lembang',
      code: 'BRT-04',
      name: 'Halte Highland Lembang Panorama',
      signTitle: 'HALTE LEMBANG',
      signSub: 'Jl. Panorama Lembang  ·  Dataran Tinggi 1.080 mdpl',
      districtId: 'highland',
      x: 160.0,
      originZ: -647.975,
      z: -648.425,
      roadZ: -640.0,
      roadW: 12.55,
      elevM: 1080,
      shadingFactor: 0.93,
      tempOffsetC: -3.6,
      accent: '#38bdf8',
      parkedCar: { file: 'Car by Poly by Google - 75h3mi6uHuC.glb', len: 4.12, dx: -12.2, dz: -2.4, ry: 0.12 },
      note: 'Model identik 1:1 di udara dingin pegunungan (-3,6°C, 1.080 mdpl) -> efisiensi sel surya puncak.',
    },
    {
      id: 'halte-pasteur',
      code: 'BRT-05',
      name: 'Halte Technopark Pasteur',
      signTitle: 'HALTE PASTEUR',
      signSub: 'Jl. Asia Afrika — Pasteur  ·  Kawasan Technopark Surya',
      districtId: 'industrial',
      x: -220.0,
      originZ: 651.30,
      z: 650.85,
      roadZ: 660.0,
      roadW: 14.0,
      elevM: 690,
      shadingFactor: 0.96,
      tempOffsetC: 1.4,
      accent: '#a855f7',
      parkedCar: { file: 'Police Car by Quaternius - BwwnUrWGmV.glb', len: 4.25, dx: -12.2, dz: -2.4, ry: 0.06 },
      note: 'Model identik 1:1 pada koridor terbuka bebas bayangan (shading 0,96) -> iradians G_POA tertinggi.',
    },
    {
      id: 'halte-asiaafrika',
      code: 'BRT-06',
      name: 'Halte Grand Asia-Afrika',
      signTitle: 'HALTE ASIA-AFRIKA',
      signSub: 'Jl. Raya Asia Afrika  ·  Plaza Monumen & Bisnis Tenggara',
      districtId: 'cbd',
      x: 600.0,
      originZ: 651.30,
      z: 650.85,
      roadZ: 660.0,
      roadW: 14.0,
      elevM: 680,
      shadingFactor: 0.80,
      tempOffsetC: 1.5,
      accent: '#f43f5e',
      parkedCar: { file: 'SUV by Quaternius - xsMtZhBkxL.glb', len: 4.38, dx: -12.2, dz: -2.4, ry: -0.20 },
      note: 'Model identik 1:1 di boulevard bisnis tenggara dengan komuter padat.',
    },
  ];

  // =========================================================================
  // 3. DEFINISI JARINGAN JALAN RAYA UTAMA & ZONA LANDMARK
  // =========================================================================
  const H_ROADS = [
    { id: 'h-north-ring',  z: -960.0, x1: -1140, x2: 1140, w: 16.00, highway: true,  name: 'Jl. Lingkar Utara Lembang' },
    { id: 'h-lembang',     z: -640.0, x1: -1140, x2: 1140, w: 12.55, highway: false, name: 'Jl. Panorama Lembang' },
    { id: 'h-gegerkalong', z: -340.0, x1: -1140, x2: 1140, w: 12.55, highway: false, name: 'Jl. Gegerkalong Raya' },
    { id: 'h-setiabudhi',  z:  7.975, x1: -1140, x2: 1140, w: 12.55, highway: false, name: 'Jl. Dr. Setiabudhi Raya', skipRange: [-58.0, 58.0] },
    { id: 'h-juanda',      z:  340.0, x1: -1140, x2: 1140, w: 14.00, highway: false, name: 'Jl. Ir. H. Juanda (Dago)' },
    { id: 'h-asiaafrika',  z:  660.0, x1: -1140, x2: 1140, w: 14.00, highway: false, name: 'Jl. Asia Afrika — Pasteur' },
    { id: 'h-south-ring',  z:  980.0, x1: -1140, x2: 1140, w: 16.00, highway: true,  name: 'Jl. Tol Lingkar Selatan Pasteur' },
  ];

  const V_ROADS = [
    { id: 'v-west-ring',     x: -1140.0, z1: -960, z2: 980, w: 16.00, highway: true,  name: 'Jl. Lingkar Barat' },
    { id: 'v-suryasumantri', x:  -780.0, z1: -960, z2: 980, w: 12.00, highway: false, name: 'Jl. Surya Sumantri' },
    { id: 'v-sukajadi',      x:  -420.0, z1: -960, z2: 980, w: 12.55, highway: false, name: 'Jl. Sukajadi Raya' },
    { id: 'v-kampus-barat',  x:   -21.0, z1: -340, z2: 340, w:  6.80, highway: false, name: 'Jl. Kampus Barat', skipRange: [-48.0, 57.2] },
    { id: 'v-kampus-timur',  x:    22.0, z1: -340, z2: 340, w:  6.80, highway: false, name: 'Jl. Kampus Timur', skipRange: [-48.0, 57.2] },
    { id: 'v-cihampelas',    x:   420.0, z1: -960, z2: 980, w: 14.00, highway: false, name: 'Jl. Cihampelas — Dago' },
    { id: 'v-merdeka',       x:   780.0, z1: -960, z2: 980, w: 14.00, highway: false, name: 'Jl. Merdeka — Braga' },
    { id: 'v-east-ring',     x:  1140.0, z1: -960, z2: 980, w: 16.00, highway: true,  name: 'Jl. Lingkar Timur' },
  ];

  const LANDMARK_ZONES = [
    { id: 'twin-spire',  minX: 545,  maxX: 655,  minZ: 115,  maxZ: 225 },
    { id: 'obelisk',     minX: 555,  maxX: 645,  minZ: 465,  maxZ: 555 },
    { id: 'bosscha',     minX: -260, maxX: -130, minZ: -855, maxZ: -745 },
    { id: 'sukajadi-lk', minX: -665, maxX: -535, minZ: -225, maxZ: -110 },
    { id: 'solar-hub',   minX: -660, maxX: -530, minZ: 765,  maxZ: 875 },
  ];

  // =========================================================================
  // 4. REGISTRI GLOBAL OPEN-WORLD
  // =========================================================================
  const OpenWorld = {
    version: '3.0-gta-urban-blocks-60fps',
    worldHalf: WORLD_HALF,
    chunkSize: CHUNK_SIZE,
    districts: DISTRICTS,
    stations: SOLAR_STATIONS,
    hRoads: H_ROADS,
    vRoads: V_ROADS,
    subAlleys: [],
    intersections: [],
    colliders: [],
    chunks: new Map(),
    parkedVehicles: [],
    satelliteMeshes: [],
    satelliteLodEntries: [],
    clonedCircuitLabelGroups: [],
    clonedMaterialSyncPairs: [],
    activeStationId: 'halte-alun-alun',
    activeDistrictId: 'campus',
    gtaSaMode: true,
    worldGroup: null,
    emissiveWindowMats: [],
    coronaMat: null,
    beaconMat: null,
    asphaltMats: [],
    getDistrictAt,
    addCollider(box) {
      this.colliders.push(box);
      const x0 = Math.floor(box.minX / CHUNK_SIZE), x1 = Math.floor(box.maxX / CHUNK_SIZE);
      const z0 = Math.floor(box.minZ / CHUNK_SIZE), z1 = Math.floor(box.maxZ / CHUNK_SIZE);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const key = cx + ',' + cz;
          let list = this.chunks.get(key);
          if (!list) { list = []; this.chunks.set(key, list); }
          list.push(box);
        }
      }
    },
    isNearAnyRoadOrExclusion(minX, maxX, minZ, maxZ, pad) {
      const p = pad || 0;
      // 1) Zona Eksklusi Koridor Pusat Halte Alun-Alun (0, 0)
      if (maxX > -63 - p && minX < 63 + p && maxZ > -52 - p && minZ < 61 + p) return true;
      // 2) Zona Eksklusi 5 Stasiun Halte Satelit
      for (let i = 1; i < SOLAR_STATIONS.length; i++) {
        const st = SOLAR_STATIONS[i];
        if (maxX > st.x - 19 - p && minX < st.x + 17 + p && maxZ > st.originZ - 12 - p && minZ < st.roadZ + st.roadW * 0.5 + 4 + p) {
          return true;
        }
      }
      // 3) Zona Eksklusi Landmark
      for (let i = 0; i < LANDMARK_ZONES.length; i++) {
        const lz = LANDMARK_ZONES[i];
        if (maxX > lz.minX - p && minX < lz.maxX + p && maxZ > lz.minZ - p && minZ < lz.maxZ + p) return true;
      }
      // 4) Koridor Jalan Horizontal + Trotoar
      for (let i = 0; i < H_ROADS.length; i++) {
        const r = H_ROADS[i];
        const half = r.w * 0.5 + 3.5 + p;
        if (maxZ > r.z - half && minZ < r.z + half && maxX > r.x1 - 6 && minX < r.x2 + 6) return true;
      }
      // 5) Koridor Jalan Vertikal + Trotoar
      for (let i = 0; i < V_ROADS.length; i++) {
        const r = V_ROADS[i];
        const half = r.w * 0.5 + 3.2 + p;
        if (maxX > r.x - half && minX < r.x + half && maxZ > r.z1 - 6 && minZ < r.z2 + 6) return true;
      }
      // 6) Gang / Jalan Sekunder Antar-Blok (Service Alleys)
      for (let i = 0; i < this.subAlleys.length; i++) {
        const al = this.subAlleys[i];
        if (maxX > al.minX - p && minX < al.maxX + p && maxZ > al.minZ - p && minZ < al.maxZ + p) return true;
      }
      return false;
    },
  };
  window.OpenWorld = OpenWorld;

  // =========================================================================
  // 5. TEKSTUR PROSEDURAL GRITTY RENDERWARE (GTA SAN ANDREAS URBAN ATLAS)
  // =========================================================================
  function makeCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return [cv, cv.getContext('2d')];
  }

  function makeGrittyAsphaltTexture(verticalAxis) {
    const [cv, c] = makeCanvas(256, 256);
    c.save();
    if (verticalAxis) {
      c.translate(128, 128);
      c.rotate(Math.PI * 0.5);
      c.translate(-128, -128);
    }
    c.fillStyle = '#242932';
    c.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 4200; i++) {
      const x = (i * 97 + (i % 17) * 23) % 256;
      const y = (i * 53 + Math.floor(i / 29) * 13) % 256;
      const v = 24 + (i % 30);
      c.fillStyle = 'rgb(' + (v + 2) + ',' + (v + 4) + ',' + (v + 9) + ')';
      c.fillRect(x, y, (i % 3 === 0) ? 2 : 1, (i % 4 === 0) ? 2 : 1);
    }

    // Jejak ban & patina oli memanjang searah lajur kendaraan
    c.fillStyle = 'rgba(10, 13, 18, 0.28)';
    c.fillRect(0, 44, 256, 32);
    c.fillRect(0, 174, 256, 32);

    c.strokeStyle = 'rgba(14, 17, 23, 0.45)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, 126); c.lineTo(95, 129); c.lineTo(185, 124); c.lineTo(256, 127);
    c.stroke();
    c.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function makeSidewalkPavingTexture() {
    const [cv, c] = makeCanvas(256, 256);
    c.fillStyle = '#c3cad2';
    c.fillRect(0, 0, 256, 256);

    // Paving trotoar abu terang dengan variasi sangat halus (kontras rendah -> tidak terlihat "patch" saat disambung)
    const step = 64;
    for (let gx = 0; gx < 256; gx += step) {
      for (let gz = 0; gz < 256; gz += step) {
        const shade = 190 + (((gx * 7 + gz * 13) % 5) - 2) * 3;
        c.fillStyle = 'rgb(' + shade + ',' + (shade + 2) + ',' + (shade + 5) + ')';
        c.fillRect(gx + 1, gz + 1, step - 2, step - 2);
      }
    }
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73 + 19) % 256;
      const y = (i * 41 + 7) % 256;
      c.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.05)' : 'rgba(25,30,38,0.06)';
      c.fillRect(x, y, 2, 2);
    }
    c.strokeStyle = 'rgba(96, 104, 114, 0.30)';
    c.lineWidth = 1.4;
    for (let p = 0; p <= 256; p += step) {
      c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 256); c.stroke();
      c.beginPath(); c.moveTo(0, p); c.lineTo(256, p); c.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function makeUrbanBlockCompoundTexture() {
    const [cv, c] = makeCanvas(256, 256);
    // Hamparan beton pracetak abu netral — TANPA pola kotak-kotak / checkerboard 64 px
    c.fillStyle = '#565e68';
    c.fillRect(0, 0, 256, 256);

    // Awan mottling beton multi-skala (menghilangkan kesan pelat polos berulang)
    for (let i = 0; i < 760; i++) {
      const x = (i * 97 + 31) % 256;
      const y = (i * 59 + 17) % 256;
      const r = 3 + (i % 12);
      const shade = i % 2 === 0 ? 255 : 0;
      c.fillStyle = 'rgba(' + shade + ',' + shade + ',' + shade + ',' + (0.010 + (i % 5) * 0.004).toFixed(3) + ')';
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // Butiran agregat halus & noda oli tipis
    for (let i = 0; i < 5200; i++) {
      const x = (i * 89 + 11) % 256;
      const y = (i * 61 + 29) % 256;
      const d = 78 + (i % 26);
      c.fillStyle = 'rgba(' + d + ',' + (d + 2) + ',' + (d + 5) + ',0.45)';
      c.fillRect(x, y, 1, 1);
    }
    // Nat sambungan cor (expansion joint) tipis & jarang: 1 nat per 128 px = pelat 4 m, bukan grid rapat
    c.strokeStyle = 'rgba(30, 35, 42, 0.20)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, 128.5); c.lineTo(256, 128.5); c.stroke();
    c.beginPath(); c.moveTo(128.5, 0); c.lineTo(128.5, 256); c.stroke();

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function makeGrittyTerrainGrassTexture() {
    const [cv, c] = makeCanvas(256, 256);
    c.fillStyle = '#34462c';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4800; i++) {
      const x = (i * 83 + (i % 19) * 13) % 256;
      const y = (i * 47 + Math.floor(i / 23) * 17) % 256;
      const pick = i % 5;
      if (pick === 0) c.fillStyle = '#3f5232';
      else if (pick === 1) c.fillStyle = '#2a3b23';
      else if (pick === 2) c.fillStyle = '#475436';
      else if (pick === 3) c.fillStyle = '#3a482e';
      else c.fillStyle = '#4b4633';
      c.fillRect(x, y, 3, 2);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(185, 185);
    tex.anisotropy = 4;
    return tex;
  }

  // Generator Fasad Arsitektur Gaya RenderWare GTA San Andreas (lengkap Emissive Night Map!)
  function makeRukoFacadeMaterial(cfg) {
    const W = 256, H = 256;
    const [cv, c] = makeCanvas(W, H);
    const [ecv, ec] = makeCanvas(W, H);
    ec.fillStyle = '#000000';
    ec.fillRect(0, 0, W, H);

    // Latar plester/stucco kusam lantai atas
    c.fillStyle = cfg.wallHex;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 79 + 13) % W;
      const y = (i * 53 + 7) % H;
      c.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.05)' : 'rgba(18,20,24,0.08)';
      c.fillRect(x, y, 2, 2);
    }

    // Grime / patina debu jalanan di bagian bawah dinding & bawah lis beton
    const grime = c.createLinearGradient(0, H * 0.65, 0, H);
    grime.addColorStop(0, 'rgba(15,18,22,0)');
    grime.addColorStop(1, 'rgba(15,18,22,0.28)');
    c.fillStyle = grime;
    c.fillRect(0, H * 0.65, W, H * 0.35);

    // Lis beton antar lantai (cornices)
    c.fillStyle = cfg.trimHex;
    c.fillRect(0, 0, W, 10);
    c.fillRect(0, 86, W, 7);
    c.fillRect(0, 166, W, 9);

    // 2 Lantai Atas (y = 14..80 dan y = 96..160), 4 kolom jendela ruko
    const floorsY = [18, 98];
    floorsY.forEach((fy, fIdx) => {
      for (let col = 0; col < 4; col++) {
        const wx = 14 + col * 60;
        // Kusen & ambang bawah jendela
        c.fillStyle = '#272c35';
        c.fillRect(wx - 2, fy - 2, 38, 56);
        c.fillStyle = cfg.trimHex;
        c.fillRect(wx - 4, fy + 52, 42, 5);

        const lit = ((col + fIdx + cfg.seed) % 3 !== 0);
        c.fillStyle = lit ? '#334155' : '#18202c';
        c.fillRect(wx, fy, 34, 52);
        // Tirai / krei dalam jendela
        c.fillStyle = lit ? 'rgba(253, 224, 71, 0.22)' : 'rgba(148, 163, 184, 0.14)';
        c.fillRect(wx + 2, fy + 2, 30, 22);
        // Garis kusen tengah
        c.fillStyle = '#1e242d';
        c.fillRect(wx + 16, fy, 2, 52);
        c.fillRect(wx, fy + 25, 34, 2);

        // Unit outdoor AC split kecil khas ruko kota
        if ((col + fIdx) % 2 === 0) {
          c.fillStyle = '#cbd5e1';
          c.fillRect(wx + 38, fy + 30, 14, 11);
          c.fillStyle = '#334155';
          c.beginPath(); c.arc(wx + 43, fy + 35.5, 3.8, 0, Math.PI * 2); c.fill();
        }

        if (lit) {
          ec.fillStyle = (col % 2 === 0) ? '#fde68a' : '#fed7aa';
          ec.fillRect(wx + 2, fy + 2, 30, 48);
        }
      }
    });

    // Lantai Dasar (y = 174..256): Papan Nama Pertokoan (Shopfront Fascia) + Etalase Kaca / Rolling Door
    c.fillStyle = '#1e242c';
    c.fillRect(0, 174, W, 82);

    // 2 Toko berdampingan per lebar tekstur
    for (let s = 0; s < 2; s++) {
      const sx = s * 128;
      const signCol = s === 0 ? cfg.signHexA : cfg.signHexB;
      const title = s === 0 ? cfg.shopA : cfg.shopB;

      // Plang Toko
      c.fillStyle = signCol;
      c.fillRect(sx + 6, 177, 116, 22);
      c.fillStyle = '#ffffff';
      c.font = '800 11px "Space Grotesk", sans-serif';
      c.textAlign = 'center';
      c.fillText(title, sx + 64, 192);

      ec.fillStyle = signCol;
      ec.fillRect(sx + 6, 177, 116, 22);

      // Etalase Kaca Toko & Pintu
      c.fillStyle = '#0f172a';
      c.fillRect(sx + 8, 203, 112, 49);
      c.fillStyle = '#384659';
      c.fillRect(sx + 12, 206, 68, 38);
      // Pintu kaca kanan
      c.fillStyle = '#253040';
      c.fillRect(sx + 86, 206, 30, 46);
      // Cahaya hangat etalase toko
      c.fillStyle = 'rgba(254, 240, 138, 0.34)';
      c.fillRect(sx + 14, 212, 64, 30);

      ec.fillStyle = '#fef08a';
      ec.fillRect(sx + 14, 208, 64, 34);
      ec.fillStyle = '#fde68a';
      ec.fillRect(sx + 89, 210, 24, 38);
    }
    // Plinth kaki beton bawah
    c.fillStyle = '#3b424d';
    c.fillRect(0, 249, W, 7);

    const map = new THREE.CanvasTexture(cv);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = 4;

    const emap = new THREE.CanvasTexture(ecv);
    emap.wrapS = THREE.RepeatWrapping;
    emap.wrapT = THREE.ClampToEdgeWrapping;

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emap,
      emissive: new THREE.Color(0xffe8b0),
      emissiveIntensity: isNightMode ? 0.85 : 0.08,
      roughness: 0.82,
      metalness: 0.06,
    });
    OpenWorld.emissiveWindowMats.push({ mat, day: 0.08, night: 0.88 });
    return mat;
  }

  function makeMidRiseFacadeMaterial(cfg) {
    const W = 256, H = 256;
    const [cv, c] = makeCanvas(W, H);
    const [ecv, ec] = makeCanvas(W, H);
    ec.fillStyle = '#000000';
    ec.fillRect(0, 0, W, H);

    c.fillStyle = cfg.wallHex;
    c.fillRect(0, 0, W, H);

    // Pola bata / panel precast halus
    for (let y = 0; y < H; y += 8) {
      c.fillStyle = (y % 16 === 0) ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.04)';
      c.fillRect(0, y, W, 1);
    }
    for (let i = 0; i < 2000; i++) {
      const x = (i * 67 + 9) % W, y = (i * 43 + 17) % H;
      c.fillStyle = (i % 2 === 0) ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.04)';
      c.fillRect(x, y, 2, 2);
    }

    // Sabuk beton horizontal tiap lantai (4 lantai per tile vertikal)
    const rows = 4, cols = 4;
    const rowH = H / rows, colW = W / cols;
    for (let r = 0; r < rows; r++) {
      const ry = r * rowH;
      c.fillStyle = cfg.bandHex;
      c.fillRect(0, ry, W, 6);

      for (let col = 0; col < cols; col++) {
        const wx = col * colW + 10;
        const wy = ry + 12;
        const ww = colW - 20, wh = rowH - 20;

        c.fillStyle = '#1b222c';
        c.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

        const lit = (((r * 7 + col * 5 + cfg.seed) % 5) < 2);
        c.fillStyle = cfg.curtainWall
          ? (lit ? '#334e68' : '#162433')
          : (lit ? '#364152' : '#18202a');
        c.fillRect(wx, wy, ww, wh);

        // Mullion vertikal
        c.fillStyle = '#141a22';
        c.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        c.fillStyle = cfg.bandHex;
        c.fillRect(wx - 3, wy + wh, ww + 6, 4);

        if (lit) {
          ec.fillStyle = cfg.curtainWall ? '#bae6fd' : '#fde68a';
          ec.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        }
      }
    }

    const map = new THREE.CanvasTexture(cv);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const emap = new THREE.CanvasTexture(ecv);
    emap.wrapS = THREE.RepeatWrapping;
    emap.wrapT = THREE.RepeatWrapping;

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emap,
      emissive: new THREE.Color(cfg.curtainWall ? 0xe0f2fe : 0xffe4a0),
      emissiveIntensity: isNightMode ? 0.82 : 0.04,
      roughness: cfg.curtainWall ? 0.36 : 0.80,
      metalness: cfg.curtainWall ? 0.32 : 0.08,
    });
    OpenWorld.emissiveWindowMats.push({ mat, day: 0.04, night: 0.85 });
    return mat;
  }

  function makeAwningStripedTexture(hexA, hexB) {
    const [cv, c] = makeCanvas(128, 64);
    for (let x = 0; x < 128; x += 16) {
      c.fillStyle = ((x / 16) % 2 === 0) ? hexA : hexB;
      c.fillRect(x, 0, 16, 64);
    }
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.fillRect(0, 52, 128, 12);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeVehicleBlobShadowTexture() {
    const [cv, c] = makeCanvas(128, 128);
    const g = c.createRadialGradient(64, 64, 10, 64, 64, 60);
    g.addColorStop(0.0, 'rgba(5, 8, 14, 0.72)');
    g.addColorStop(0.55, 'rgba(5, 8, 14, 0.42)');
    g.addColorStop(1.0, 'rgba(5, 8, 14, 0.0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }

  function makeStarburstCoronaTexture() {
    const [cv, c] = makeCanvas(128, 128);
    const g = c.createRadialGradient(64, 64, 1, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255,252,235,1)');
    g.addColorStop(0.22, 'rgba(253,224,71,0.72)');
    g.addColorStop(0.55, 'rgba(245,158,11,0.22)');
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);

    c.save();
    c.translate(64, 64);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI / 3);
      const lg = c.createLinearGradient(-60, 0, 60, 0);
      lg.addColorStop(0, 'rgba(255,240,180,0)');
      lg.addColorStop(0.5, 'rgba(255,250,220,0.85)');
      lg.addColorStop(1, 'rgba(255,240,180,0)');
      c.fillStyle = lg;
      c.fillRect(-60, -1.6, 120, 3.2);
    }
    c.restore();
    return new THREE.CanvasTexture(cv);
  }

  function makeHighwaySignTexture(topText, mainText, subText) {
    const [cv, c] = makeCanvas(512, 192);
    c.fillStyle = '#065f46';
    c.fillRect(0, 0, 512, 192);
    c.strokeStyle = '#f8fafc';
    c.lineWidth = 8;
    c.strokeRect(10, 10, 492, 172);
    c.fillStyle = '#fde047';
    c.font = '700 24px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText(topText, 256, 48);
    c.fillStyle = '#ffffff';
    c.font = '800 38px "Space Grotesk", sans-serif';
    c.fillText(mainText, 256, 106);
    c.fillStyle = '#d1fae5';
    c.font = '600 23px "Space Grotesk", sans-serif';
    c.fillText(subText, 256, 152);
    return new THREE.CanvasTexture(cv);
  }

  function makeGtaBillboardTexture(themeIdx) {
    const [cv, c] = makeCanvas(512, 256);
    const themes = [
      { bg1: '#1e1b4b', bg2: '#312e81', badge: '#f59e0b', title: 'TRANS METRO BANDUNG', sub: '6 KORIDOR BUS LISTRIK • 100% ENERGI SURYA', tag: 'DISHUB KOTA BANDUNG' },
      { bg1: '#451a03', bg2: '#78350f', badge: '#fde047', title: 'KOPI PARAHYANGAN 1928', sub: 'CITARASA KLASIK DATARAN TINGGI LEMBANG', tag: 'BANDUNG HERITAGE ROASTERY' },
      { bg1: '#064e3b', bg2: '#065f46', badge: '#38bdf8', title: 'BANDUNG SOLAR GRID', sub: 'MANDIRI ENERGI PLTS 1,4 kWp • ZERO EMISSION', tag: 'CLEAN TECH METROPOLIS' },
      { bg1: '#3b0764', bg2: '#581c87', badge: '#fb7185', title: 'RADIO PRAMBORS 98.4 FM', sub: 'SUARA JALANAN SORE DAGO & ASIA-AFRIKA', tag: 'GOLDEN HOUR HITS' },
    ];
    const t = themes[themeIdx % themes.length];
    const grad = c.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, t.bg1);
    grad.addColorStop(1, t.bg2);
    c.fillStyle = grad;
    c.fillRect(0, 0, 512, 256);

    c.strokeStyle = t.badge;
    c.lineWidth = 8;
    c.strokeRect(10, 10, 492, 236);

    c.fillStyle = t.badge;
    c.fillRect(26, 26, 218, 34);
    c.fillStyle = '#090d16';
    c.font = '800 17px "JetBrains Mono", monospace';
    c.textAlign = 'left';
    c.fillText(t.tag, 36, 49);

    c.fillStyle = '#ffffff';
    c.font = '800 36px "Space Grotesk", sans-serif';
    c.fillText(t.title, 26, 124);

    c.fillStyle = '#fef3c7';
    c.font = '600 20px "Space Grotesk", sans-serif';
    c.fillText(t.sub, 26, 168);

    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(26, 198, 460, 28);
    c.fillStyle = '#e2e8f0';
    c.font = '700 16px "JetBrains Mono", monospace';
    c.fillText('METROPOLITAN BANDUNG • SMART TRANSIT CORRIDOR', 36, 218);

    return new THREE.CanvasTexture(cv);
  }

  function makeExactDishubSignTexture(st) {
    const [cv, ctx] = makeCanvas(2048, 178);
    const W = cv.width, H = cv.height;
    ctx.fillStyle = '#0f2747'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, H - 12, W, 12);

    ctx.fillStyle = '#ffffff';
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath(); ctx.roundRect(28, 22, 124, 124, 18); ctx.fill();
    } else {
      ctx.fillRect(28, 22, 124, 124);
    }
    if (typeof drawBusIcon === 'function') {
      drawBusIcon(ctx, 44, 52, 92, '#0f2747', '#ffffff');
    }

    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff'; ctx.font = '800 72px "Space Grotesk", sans-serif';
    ctx.fillText(st.signTitle || ('HALTE ' + st.code), 186, 96);
    ctx.fillStyle = '#b9cbe4'; ctx.font = '500 30px "Space Grotesk", sans-serif';
    ctx.fillText(st.signSub || (st.name + '  ·  ' + st.elevM + ' mdpl'), 190, 142);

    const chips = [[st.code, st.accent || '#0891b2'], ['K4', '#0891b2'], ['K5', '#7c3aed'], ['TMB EV', '#db2777']];
    let x = 1190;
    ctx.font = '800 33px "Space Grotesk", sans-serif';
    chips.forEach(([txt, col]) => {
      const w = ctx.measureText(txt).width + 38;
      ctx.fillStyle = col;
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath(); ctx.roundRect(x, 52, w, 60, 12); ctx.fill();
      } else {
        ctx.fillRect(x, 52, w, 60);
      }
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(txt, x + w / 2, 95);
      x += w + 14;
    });
    ctx.textAlign = 'left';
    if (typeof drawSunIcon === 'function') {
      drawSunIcon(ctx, 1780, 82, 30, '#fbbf24');
    }
    ctx.fillStyle = '#fde68a'; ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText('100% SURYA', 1822, 78);
    ctx.fillStyle = '#b9cbe4'; ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText('PLTS 1,4 kWp', 1822, 108);

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  // =========================================================================
  // 6. HELPER SPATIAL CHUNKING, GEOMETRI WORLD-UV & FRUSTUM CULLING (60 FPS)
  // =========================================================================
  function getChunkKey(x, z) {
    return Math.floor(x / RENDER_CHUNK) + ',' + Math.floor(z / RENDER_CHUNK);
  }

  // Bangun InstancedMesh yang dibagi per Spatial Chunk (320×320 m) dengan frustumCulled = true!
  function buildChunkedInstanced(geo, mat, transforms, parentGrp, castShadow, receiveShadow, padRadius) {
    if (!transforms || !transforms.length) return;
    const buckets = new Map();
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      const k = getChunkKey(t.x, t.z);
      let arr = buckets.get(k);
      if (!arr) { arr = []; buckets.set(k, arr); }
      arr.push(t);
    }

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    buckets.forEach(list => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      let hasColor = false;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const sx = t.sx || 1, sy = t.sy || 1, sz = t.sz || 1;
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        const ext = Math.max(sx, sz) * 0.65;
        if (t.x - ext < minX) minX = t.x - ext;
        if (t.x + ext > maxX) maxX = t.x + ext;
        if (t.y - sy < minY) minY = t.y - sy;
        if (t.y + sy > maxY) maxY = t.y + sy;
        if (t.z - ext < minZ) minZ = t.z - ext;
        if (t.z + ext > maxZ) maxZ = t.z + ext;

        if (t.color !== undefined) {
          col.setHex(t.color);
          mesh.setColorAt(i, col);
          hasColor = true;
        } else if (hasColor) {
          col.setHex(0xffffff);
          mesh.setColorAt(i, col);
        }
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = !!castShadow;
      mesh.receiveShadow = !!receiveShadow;

      const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
      const rad = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + (padRadius || 18.0);
      mesh.geometry = geo; // share geometry, set custom sphere on InstancedMesh if supported or via group
      // Di Three.js r128, Frustum.intersectsObject memakai mesh.boundingSphere jika tersedia!
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad);
      mesh.frustumCulled = true;
      parentGrp.add(mesh);
    });
  }

  // Gabungkan banyak kotak statis ber-UV skala meter dunia (World-Space UV) ke 1 BufferGeometry per Chunk
  // -> 0% tekstur melar pada trotoar/jalan/blok kota & memangkas ratusan draw calls menjadi ~1 draw call/chunk!
  function buildChunkedWorldBoxes(boxes, mat, parentGrp, tileU, tileV, castShadow, receiveShadow) {
    if (!boxes || !boxes.length) return;
    const buckets = new Map();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const k = getChunkKey(b.x, b.z);
      let arr = buckets.get(k);
      if (!arr) { arr = []; buckets.set(k, arr); }
      arr.push(b);
    }

    const template = new THREE.BoxGeometry(1, 1, 1);
    const basePos = template.attributes.position.array;
    const baseNorm = template.attributes.normal.array;
    const baseUv = template.attributes.uv.array;
    const baseIdx = template.index.array;
    const vCount = 24, idxCount = 36;

    buckets.forEach(list => {
      const n = list.length;
      const posArr = new Float32Array(n * vCount * 3);
      const normArr = new Float32Array(n * vCount * 3);
      const uvArr = new Float32Array(n * vCount * 2);
      const idxArr = (n * vCount > 65535) ? new Uint32Array(n * idxCount) : new Uint16Array(n * idxCount);

      for (let i = 0; i < n; i++) {
        const b = list[i];
        const w = b.w, h = b.h, d = b.d;
        const cosR = b.ry ? Math.cos(b.ry) : 1.0;
        const sinR = b.ry ? Math.sin(b.ry) : 0.0;
        const vOff = i * vCount;

        for (let v = 0; v < vCount; v++) {
          const lx = basePos[v * 3] * w;
          const ly = basePos[v * 3 + 1] * h;
          const lz = basePos[v * 3 + 2] * d;

          const wx = b.x + lx * cosR + lz * sinR;
          const wy = b.y + ly;
          const wz = b.z - lx * sinR + lz * cosR;

          const p3 = (vOff + v) * 3;
          posArr[p3] = wx;
          posArr[p3 + 1] = wy;
          posArr[p3 + 2] = wz;

          const nx = baseNorm[v * 3], ny = baseNorm[v * 3 + 1], nz = baseNorm[v * 3 + 2];
          normArr[p3] = nx * cosR + nz * sinR;
          normArr[p3 + 1] = ny;
          normArr[p3 + 2] = -nx * sinR + nz * cosR;

          const u2 = (vOff + v) * 2;
          let su = baseUv[v * 2], sv = baseUv[v * 2 + 1];
          if (v >= 8 && v < 16) {
            // Top & Bottom (+Y / -Y)
            su *= w / tileU;
            sv *= d / tileV;
          } else if (v >= 16) {
            // Front & Back (+Z / -Z)
            su *= w / tileU;
            sv *= h / tileV;
          } else {
            // Right & Left (+X / -X)
            su *= d / tileV;
            sv *= h / tileV;
          }
          uvArr[u2] = su;
          uvArr[u2 + 1] = sv;
        }

        const iOff = i * idxCount;
        for (let k = 0; k < idxCount; k++) {
          idxArr[iOff + k] = baseIdx[k] + vOff;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !!castShadow;
      mesh.receiveShadow = !!receiveShadow;
      mesh.frustumCulled = true;
      parentGrp.add(mesh);
    });

    template.dispose();
  }

  // Bangun dinding 4-sisi gedung RenderWare per Chunk (lantai & etalase ruko 100% presisi vertikal tanpa jendela di atap!)
  function buildChunkedFacadeShells(shells, mat, parentGrp, isRuko) {
    if (!shells || !shells.length) return;
    const buckets = new Map();
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i];
      const k = getChunkKey(s.x, s.z);
      let arr = buckets.get(k);
      if (!arr) { arr = []; buckets.set(k, arr); }
      arr.push(s);
    }

    // 4 sisi vertikal kotak (Front +Z, Back -Z, Right +X, Left -X) -> 16 verteks, 24 indeks per gedung
    const faces = [
      { nx: 0, nz: 1,  p: [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]], spanAxis: 'w' },
      { nx: 0, nz: -1, p: [[0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]], spanAxis: 'w' },
      { nx: 1, nz: 0,  p: [[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]], spanAxis: 'd' },
      { nx: -1, nz: 0, p: [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5]], spanAxis: 'd' },
    ];

    buckets.forEach(list => {
      const n = list.length;
      const posArr = new Float32Array(n * 16 * 3);
      const normArr = new Float32Array(n * 16 * 3);
      const uvArr = new Float32Array(n * 16 * 2);
      const idxArr = (n * 16 > 65535) ? new Uint32Array(n * 24) : new Uint16Array(n * 24);

      for (let i = 0; i < n; i++) {
        const s = list[i];
        const cosR = Math.cos(s.ry || 0), sinR = Math.sin(s.ry || 0);
        const repV = isRuko ? 1.0 : Math.max(1.0, Math.round(s.h / 13.5));

        for (let f = 0; f < 4; f++) {
          const fc = faces[f];
          const spanLen = fc.spanAxis === 'w' ? s.w : s.d;
          const repU = Math.max(1.0, Math.round(spanLen / (isRuko ? 11.0 : 12.0)));
          const rnx = fc.nx * cosR + fc.nz * sinR;
          const rnz = -fc.nx * sinR + fc.nz * cosR;

          const baseV = i * 16 + f * 4;
          for (let k = 0; k < 4; k++) {
            const px = fc.p[k][0] * s.w;
            const py = fc.p[k][1] * s.h;
            const pz = fc.p[k][2] * s.d;

            const wx = s.x + px * cosR + pz * sinR;
            const wy = s.y + py;
            const wz = s.z - px * sinR + pz * cosR;

            posArr[(baseV + k) * 3] = wx;
            posArr[(baseV + k) * 3 + 1] = wy;
            posArr[(baseV + k) * 3 + 2] = wz;

            normArr[(baseV + k) * 3] = rnx;
            normArr[(baseV + k) * 3 + 1] = 0;
            normArr[(baseV + k) * 3 + 2] = rnz;

            uvArr[(baseV + k) * 2] = (k === 1 || k === 2) ? repU : 0;
            uvArr[(baseV + k) * 2 + 1] = (k >= 2) ? repV : 0;
          }

          const baseI = i * 24 + f * 6;
          idxArr[baseI]     = baseV;
          idxArr[baseI + 1] = baseV + 1;
          idxArr[baseI + 2] = baseV + 2;
          idxArr[baseI + 3] = baseV;
          idxArr[baseI + 4] = baseV + 2;
          idxArr[baseI + 5] = baseV + 3;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      parentGrp.add(mesh);
    });
  }

  // Geometri Pohon Palem Boulevard Tinggi Khas Los Santos GTA San Andreas (~96 tris/pohon!)
  function createGtaPalmTreeParts() {
    const trunkPositions = [], trunkNormals = [], trunkIndices = [];
    const segs = 7, rings = 6, height = 1.0;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const y = t * height;
      const bendX = Math.pow(t, 1.7) * 0.085;
      const rad = 0.032 * (1.0 - t * 0.52);
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const cx = Math.cos(a), cz = Math.sin(a);
        trunkPositions.push(bendX + cx * rad, y, cz * rad);
        trunkNormals.push(cx, 0.1, cz);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const i0 = r * (segs + 1) + s, i1 = i0 + 1, i2 = i0 + (segs + 1), i3 = i2 + 1;
        trunkIndices.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const trunkGeo = new THREE.BufferGeometry();
    trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(trunkPositions, 3));
    trunkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(trunkNormals, 3));
    trunkGeo.setIndex(trunkIndices);

    // Tajuk 7 pelepah daun palem melengkung di puncak batang (0.085, 1.0, 0)
    const frondPos = [], frondNorm = [], frondIdx = [];
    const frondCount = 7;
    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.18;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const len = 0.29 + (f % 3) * 0.025;
      const steps = 3;
      const baseV = frondPos.length / 3;

      for (let st = 0; st <= steps; st++) {
        const u = st / steps;
        const rOut = u * len;
        const yDrop = Math.sin(u * Math.PI * 0.72) * 0.075 - Math.pow(u, 2.1) * 0.145;
        const halfW = (1.0 - Math.abs(u - 0.42) * 1.35) * 0.052 + 0.008;
        const px = 0.085 + ca * rOut, pz = sa * rOut, py = 0.99 + yDrop;
        const lx = -sa * halfW, lz = ca * halfW;

        frondPos.push(px - lx, py, pz - lz, px + lx, py, pz + lz);
        frondNorm.push(0, 1, 0, 0, 1, 0);
      }
      for (let st = 0; st < steps; st++) {
        const v0 = baseV + st * 2, v1 = v0 + 1, v2 = v0 + 2, v3 = v0 + 3;
        frondIdx.push(v0, v2, v1, v1, v2, v3);
      }
    }
    const crownGeo = new THREE.BufferGeometry();
    crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
    crownGeo.setAttribute('normal', new THREE.Float32BufferAttribute(frondNorm, 3));
    crownGeo.setIndex(frondIdx);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b533e, roughness: 0.92 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x3b6232, roughness: 0.78, side: THREE.DoubleSide });
    return { trunkGeo, crownGeo, trunkMat, crownMat };
  }

  // =========================================================================
  // 7. JARINGAN JALAN RAYA, BLOK PERKOTAAN BERPELATARAN BETON & GANG ASPAL
  // =========================================================================
  function splitInterval(a, b, cuts) {
    let segs = [[a, b]];
    for (let i = 0; i < cuts.length; i++) {
      const [c0, c1] = cuts[i];
      const next = [];
      for (let j = 0; j < segs.length; j++) {
        const [s0, s1] = segs[j];
        if (c1 <= s0 || c0 >= s1) {
          next.push([s0, s1]);
        } else {
          if (c0 > s0 + 0.25) next.push([s0, c0]);
          if (c1 < s1 - 0.25) next.push([c1, s1]);
        }
      }
      segs = next;
    }
    return segs;
  }

  function applyWorldGroundTexture() {
    if (typeof scene === 'undefined' || !scene) return;
    const terrainTex = makeGrittyTerrainGrassTexture();
    scene.traverse(o => {
      if (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry') {
        const p = o.geometry.parameters || {};
        if ((p.radius || 0) >= 90 && o.material) {
          o.material.map = terrainTex;
          o.material.color.setHex(0xc2cbb6);
          o.material.roughness = 0.96;
          o.material.metalness = 0.0;
          o.material.needsUpdate = true;
        }
      }
    });
  }

  function buildRoadAndUrbanBlockNetwork(worldGrp) {
    const roadGrp = new THREE.Group();
    roadGrp.name = 'owRoadAndUrbanBlocks';

    const asphaltMatH = new THREE.MeshStandardMaterial({
      map: makeGrittyAsphaltTexture(false),
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
    });
    const asphaltMatV = new THREE.MeshStandardMaterial({
      map: makeGrittyAsphaltTexture(true),
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
    });
    const alleyAsphaltMat = new THREE.MeshStandardMaterial({
      map: makeGrittyAsphaltTexture(false),
      color: 0xd1d5db,
      roughness: 0.88,
      metalness: 0.03,
    });
    OpenWorld.asphaltMats = [asphaltMatH, asphaltMatV, alleyAsphaltMat];

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: makeSidewalkPavingTexture(),
      color: 0xd8dee4,
      roughness: 0.86,
      metalness: 0.02,
    });
    const blockCompoundMat = new THREE.MeshStandardMaterial({
      map: makeUrbanBlockCompoundTexture(),
      color: 0xffffff,
      roughness: 0.91,
      metalness: 0.02,
    });
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xbac2cb, roughness: 0.78 });

    // Ekspos material permukaan kota agar koridor utama (js/refine2.js) memakai tekstur & warna identik
    OpenWorld.sidewalkMats = [sidewalkMat];
    OpenWorld.compoundMat = blockCompoundMat;
    OpenWorld.kerbMat = kerbMat;
    OpenWorld.surfaceTiling = { roadU: 9.0, roadV: 6.2, walkU: 2.4, walkV: 2.4, blockU: 8.0, blockV: 8.0 };
    const whiteMarkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 });
    const yellowMarkMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.58 });
    const bikeLaneMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.76 });
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xbac4cf, roughness: 0.82 });

    const hRoadBoxes = [];
    const vRoadBoxes = [];
    const sidewalkBoxes = [];
    const kerbBoxes = [];
    const bikeBoxes = [];
    const blockCompoundBoxes = [];
    const alleyBoxes = [];
    const whiteStripes = [];
    const yellowStripes = [];
    const jerseyBarriers = [];

    H_ROADS.forEach(hr => {
      V_ROADS.forEach(vr => {
        if (vr.x >= hr.x1 - 1 && vr.x <= hr.x2 + 1 && hr.z >= vr.z1 - 1 && hr.z <= vr.z2 + 1) {
          if (hr.id === 'h-setiabudhi' && (vr.id === 'v-kampus-barat' || vr.id === 'v-kampus-timur')) return;
          OpenWorld.intersections.push({ x: vr.x, z: hr.z, hw: vr.w, zw: hr.w, highway: hr.highway || vr.highway });
        }
      });
    });

    const vRoadCuts = V_ROADS.map(vr => [vr.x - vr.w * 0.5 - 2.6, vr.x + vr.w * 0.5 + 2.6]);
    const hRoadCuts = H_ROADS.map(hr => [hr.z - hr.w * 0.5, hr.z + hr.w * 0.5]);
    const hSidewalkCuts = H_ROADS.map(hr => [hr.z - hr.w * 0.5 - 2.9, hr.z + hr.w * 0.5 + 2.9]);

    // A. Jalan Raya Horizontal + Trotoar World-UV + Kanstin Beton Tegas
    H_ROADS.forEach(hr => {
      const segs = hr.skipRange ? splitInterval(hr.x1, hr.x2, [hr.skipRange]) : [[hr.x1, hr.x2]];
      segs.forEach(([sx0, sx1]) => {
        const len = sx1 - sx0, cx = (sx0 + sx1) * 0.5;
        hRoadBoxes.push({ x: cx, y: 0.030, z: hr.z, w: len, h: 0.060, d: hr.w });

        if (hr.id === 'h-setiabudhi') {
          splitInterval(sx0, sx1, vRoadCuts).forEach(([bx0, bx1]) => {
            const bl = bx1 - bx0;
            if (bl >= 3) bikeBoxes.push({ x: (bx0 + bx1) * 0.5, y: 0.062, z: 13.30, w: bl, h: 0.010, d: 1.80 });
          });
        }

        const markSegs = splitInterval(sx0, sx1, V_ROADS.map(vr => [vr.x - vr.w * 0.5 - 3.5, vr.x + vr.w * 0.5 + 3.5]));
        markSegs.forEach(([mx0, mx1]) => {
          const mLen = mx1 - mx0, mCx = (mx0 + mx1) * 0.5;
          if (mLen < 4) return;

          // Jl. Dr. Setiabudhi: marka di luar koridor utama dibuat MILIMETER-IDENTIK dengan js/refine2.js
          // (double yellow Z = 8,32 & 8,48 • garis teluk bus putus-putus Z = 4,45 • tepi Z = 1,92 •
          //  jalur sepeda hijau Z = 12,38..14,18 dengan pembatas putih 12,38 & 14,18 serta kuning putus 13,30)
          if (hr.id === 'h-setiabudhi') {
            yellowStripes.push({ x: mCx, y: 0.064, z: 8.32, sx: mLen, sy: 1, sz: 0.10 });
            yellowStripes.push({ x: mCx, y: 0.064, z: 8.48, sx: mLen, sy: 1, sz: 0.10 });
            whiteStripes.push({ x: mCx, y: 0.064, z: 1.92, sx: mLen, sy: 1, sz: 0.12 });
            whiteStripes.push({ x: mCx, y: 0.064, z: 12.38, sx: mLen, sy: 1, sz: 0.12 });
            whiteStripes.push({ x: mCx, y: 0.064, z: 14.18, sx: mLen, sy: 1, sz: 0.10 });
            for (let x = mx0 + 1.1; x <= mx1 - 1.1; x += 2.2) {
              whiteStripes.push({ x, y: 0.064, z: 4.45, sx: 1.10, sy: 1, sz: 0.11 });
            }
            for (let x = mx0 + 1.0; x <= mx1 - 1.0; x += 2.0) {
              yellowStripes.push({ x, y: 0.065, z: 13.30, sx: 0.95, sy: 1, sz: 0.07 });
            }
            return;
          }

          const medZ = hr.z;
          yellowStripes.push({ x: mCx, y: 0.064, z: medZ - 0.09, sx: mLen, sy: 1, sz: 0.11 });
          yellowStripes.push({ x: mCx, y: 0.064, z: medZ + 0.09, sx: mLen, sy: 1, sz: 0.11 });
          if (hr.highway) {
            for (let x = mx0 + 6; x <= mx1 - 6; x += 10.0) {
              jerseyBarriers.push({ x, y: 0.42, z: hr.z, sx: 9.2, sy: 0.78, sz: 0.46 });
            }
          }
          for (let x = mx0 + 3; x <= mx1 - 3; x += 7.5) {
            whiteStripes.push({ x, y: 0.064, z: hr.z - hr.w * 0.26, sx: 2.8, sy: 1, sz: 0.12 });
            whiteStripes.push({ x, y: 0.064, z: hr.z + hr.w * 0.26, sx: 2.8, sy: 1, sz: 0.12 });
          }
        });

        if (!hr.highway) {
          const northCuts = vRoadCuts.slice();
          const southCuts = vRoadCuts.slice();
          if (hr.skipRange) {
            northCuts.push(hr.skipRange);
            southCuts.push(hr.skipRange);
          }
          for (let i = 1; i < SOLAR_STATIONS.length; i++) {
            const st = SOLAR_STATIONS[i];
            if (Math.abs(st.roadZ - hr.z) < 0.2) {
              northCuts.push([st.x - 5.80, st.x + 8.30]);
            }
          }

          splitInterval(sx0, sx1, northCuts).forEach(([wx0, wx1]) => {
            const wLen = wx1 - wx0, wCx = (wx0 + wx1) * 0.5;
            if (wLen < 1.5) return;
            const swZ = (hr.id === 'h-setiabudhi') ? -0.15 : (hr.z - hr.w * 0.5 - 1.80);
            const kbZ = (hr.id === 'h-setiabudhi') ?  1.64 : (hr.z - hr.w * 0.5 - 0.08);
            sidewalkBoxes.push({ x: wCx, y: 0.080, z: swZ, w: wLen, h: 0.160, d: 3.60 });
            kerbBoxes.push({ x: wCx, y: 0.090, z: kbZ, w: wLen, h: 0.180, d: 0.16 });
          });

          splitInterval(sx0, sx1, southCuts).forEach(([wx0, wx1]) => {
            const wLen = wx1 - wx0, wCx = (wx0 + wx1) * 0.5;
            if (wLen < 1.5) return;
            const swD = (hr.id === 'h-setiabudhi') ? 2.60 : 2.90;
            const swZ = (hr.id === 'h-setiabudhi') ? 15.55 : (hr.z + hr.w * 0.5 + 1.45);
            const kbZ = (hr.id === 'h-setiabudhi') ? 14.22 : (hr.z + hr.w * 0.5 + 0.08);
            sidewalkBoxes.push({ x: wCx, y: 0.080, z: swZ, w: wLen, h: 0.160, d: swD });
            kerbBoxes.push({ x: wCx, y: 0.090, z: kbZ, w: wLen, h: 0.180, d: 0.16 });
          });
        }
      });
    });

    // B. Jalan Raya Vertikal (Tekstur Aspal Vertikal Sejajar Utara-Selatan!) + Trotoar + Kanstin
    V_ROADS.forEach(vr => {
      const cuts = hRoadCuts.slice();
      if (vr.skipRange) cuts.push(vr.skipRange);
      const segs = splitInterval(vr.z1, vr.z2, cuts);
      segs.forEach(([sz0, sz1]) => {
        const len = sz1 - sz0, cz = (sz0 + sz1) * 0.5;
        if (len < 1.0) return;
        vRoadBoxes.push({ x: vr.x, y: 0.030, z: cz, w: vr.w, h: 0.060, d: len });

        if (len > 8) {
          yellowStripes.push({ x: vr.x - 0.08, y: 0.064, z: cz, sx: 0.10, sy: 1, sz: len - 5.0 });
          yellowStripes.push({ x: vr.x + 0.08, y: 0.064, z: cz, sx: 0.10, sy: 1, sz: len - 5.0 });
          if (vr.w >= 11.5) {
            for (let z = sz0 + 4; z <= sz1 - 4; z += 7.5) {
              whiteStripes.push({ x: vr.x - vr.w * 0.26, y: 0.064, z, sx: 0.12, sy: 1, sz: 2.8 });
              whiteStripes.push({ x: vr.x + vr.w * 0.26, y: 0.064, z, sx: 0.12, sy: 1, sz: 2.8 });
            }
          }
          if (vr.highway) {
            for (let z = sz0 + 6; z <= sz1 - 6; z += 10.0) {
              jerseyBarriers.push({ x: vr.x, y: 0.42, z, sx: 0.46, sy: 0.78, sz: 9.2 });
            }
          }
        }
      });

      if (!vr.highway) {
        const swCuts = hSidewalkCuts.slice();
        if (vr.skipRange) swCuts.push(vr.skipRange);
        splitInterval(vr.z1, vr.z2, swCuts).forEach(([wz0, wz1]) => {
          const wLen = wz1 - wz0, wCz = (wz0 + wz1) * 0.5;
          if (wLen < 2.5) return;
          const swW = vr.w < 8 ? 2.20 : 2.75;
          sidewalkBoxes.push(
            { x: vr.x - vr.w * 0.5 - swW * 0.5, y: 0.080, z: wCz, w: swW, h: 0.160, d: wLen },
            { x: vr.x + vr.w * 0.5 + swW * 0.5, y: 0.080, z: wCz, w: swW, h: 0.160, d: wLen }
          );
          kerbBoxes.push(
            { x: vr.x - vr.w * 0.5 - 0.08, y: 0.090, z: wCz, w: 0.16, h: 0.180, d: wLen },
            { x: vr.x + vr.w * 0.5 + 0.08, y: 0.090, z: wCz, w: 0.16, h: 0.180, d: wLen }
          );
        });
      }
    });

    // C. Pelataran Beton Blok Perkotaan (Urban Block Slabs) & Gang Aspal (Service Alleys) Khas GTA SA
    //    Menutup penuh tanah di antara jalan raya kota (menghilangkan hamparan rumput kosong!)
    const mainVX = [-1140, -780, -420, 420, 780, 1140];
    const mainHZ = [-960, -640, -340, 7.975, 340, 660, 980];

    const addPavedSubBlock = (minX, maxX, minZ, maxZ, withAlleys) => {
      const w = maxX - minX, d = maxZ - minZ;
      if (w < 12 || d < 12) return;
      const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;

      // Jangan timpa danau taman Sukajadi atau bukit Bosscha
      if (maxX > -668 && minX < -532 && maxZ > -228 && minZ < -108) return;
      if (maxX > -265 && minX < -125 && maxZ > -860 && minZ < -740) return;

      blockCompoundBoxes.push({ x: cx, y: 0.018, z: cz, w, h: 0.036, d });

      // Belah superblock besar dengan jalan gang aspal (service alleys) selebar 7,2 m agar menjadi blok ruko/gedung realistis!
      if (withAlleys && w > 150 && d > 150) {
        const alleyW = 7.2;
        const nSplitX = w > 280 ? 2 : 1;
        for (let sx = 1; sx <= nSplitX; sx++) {
          const ax = minX + (w * sx) / (nSplitX + 1);
          // Hindari menabrak zona landmark atau halte satelit
          const hitsSpecial = LANDMARK_ZONES.some(lz => ax > lz.minX - 10 && ax < lz.maxX + 10 && maxZ > lz.minZ && minZ < lz.maxZ) ||
            SOLAR_STATIONS.some(st => !st.isOriginHero && Math.abs(ax - st.x) < 24 && st.originZ >= minZ - 16 && st.originZ <= maxZ + 16);
          if (!hitsSpecial) {
            alleyBoxes.push({ x: ax, y: 0.045, z: cz, w: alleyW, h: 0.022, d: d - 1.0 });
            OpenWorld.subAlleys.push({ axis: 'z', x: ax, z1: minZ, z2: maxZ, minX: ax - alleyW * 0.5 - 1.2, maxX: ax + alleyW * 0.5 + 1.2, minZ, maxZ });
          }
        }
        const az = (minZ + maxZ) * 0.5;
        const hitsHorizSpecial = LANDMARK_ZONES.some(lz => az > lz.minZ - 10 && az < lz.maxZ + 10 && maxX > lz.minX && minX < lz.maxX);
        if (!hitsHorizSpecial) {
          alleyBoxes.push({ x: cx, y: 0.045, z: az, w: w - 1.0, h: 0.022, d: alleyW });
          OpenWorld.subAlleys.push({ axis: 'x', z: az, x1: minX, x2: maxX, minX, maxX, minZ: az - alleyW * 0.5 - 1.2, maxZ: az + alleyW * 0.5 + 1.2 });
        }
      }
    };

    for (let ix = 0; ix < mainVX.length - 1; ix++) {
      const xL = mainVX[ix], xR = mainVX[ix + 1];
      for (let iz = 0; iz < mainHZ.length - 1; iz++) {
        const zT = mainHZ[iz], zB = mainHZ[iz + 1];
        // Lembang paling utara (-960..-640) hanya diberi sabuk komersial tepi Jl. Panorama Lembang agar lereng pinus tetap alami
        if (zB <= -640) {
          addPavedSubBlock(xL + 11.0, xR - 11.0, -674.0, -649.9, false);
          continue;
        }

        const padL = (xL === -1140) ? 10.5 : 9.8;
        const padR = (xR ===  1140) ? 10.5 : 9.8;
        const padT = (zT ===  7.975) ? 8.95 : 10.0;
        const padB = (zB ===  7.975) ? 9.95 : ((zB === 980) ? 10.5 : 10.0);

        const bMinX = xL + padL, bMaxX = xR - padR;
        const bMinZ = zT + padT, bMaxZ = zB - padB;

        // Kolom tengah (-420 .. +420) yang memiliki Jl. Kampus Barat (-21) & Timur (+22) serta Koridor Pusat Halte Alun-Alun (-58..+58)
        if (xL === -420 && xR === 420 && zT >= -340 && zB <= 340) {
          addPavedSubBlock(bMinX, -26.8, bMinZ, bMaxZ, true);
          addPavedSubBlock(27.8, bMaxX, bMinZ, bMaxZ, true);
          if (zB <= 8.0) {
            // Sebelah Utara Koridor Pusat (Z = -330 .. -48.5)
            addPavedSubBlock(-15.2, 16.2, bMinZ, -48.5, false);
          } else {
            // Sebelah Selatan Koridor Pusat (Z = +57.5 .. +330)
            addPavedSubBlock(-15.2, 16.2, 57.5, bMaxZ, false);
          }
          // Tambal mulus celah antara batas koridor pusat (-58 / +58) dan jalan kampus di luar Z pusat
          addPavedSubBlock(-62.0, -26.8, (zT < 0 ? -48.0 : 16.9), (zT < 0 ? -1.96 : 57.2), false);
          addPavedSubBlock( 27.8,  62.0, (zT < 0 ? -48.0 : 16.9), (zT < 0 ? -1.96 : 57.2), false);
        } else {
          // Untuk Sukajadi (suburb) dengan Danau Kota, pisahkan blok sekitar danau agar taman tetap hijau asri namun tepi jalan tetap urban!
          if (xL === -780 && xR === -420 && zT === -340 && zB === 7.975) {
            addPavedSubBlock(bMinX, -670.0, bMinZ, bMaxZ, false);
            addPavedSubBlock(-530.0, bMaxX, bMinZ, bMaxZ, false);
            addPavedSubBlock(-670.0, -530.0, bMinZ, -230.0, false);
            addPavedSubBlock(-670.0, -530.0, -106.0, bMaxZ, false);
          } else {
            addPavedSubBlock(bMinX, bMaxX, bMinZ, bMaxZ, true);
          }
        }
      }
    }

    // D. Gang Servis Tengah Strip Sempit (X = -2,4 .. +2,4) antara ruko barat & timur.
    //    Strip X = -15,2 .. 16,2 selebar 29,8 m di antara Jl. Kampus Barat (-21) & Timur (+22)
    //    memang lebih sempit dari lebar kavling grid 24 m, jadi diisi blok ruko dua baris sendiri.
    [
      [-88.5, -316.5],  // strip Utara (setelah perpanjangan taman)
      [ 63.0,  318.0],  // strip Selatan
    ].forEach(([z0, z1]) => {
      const cz = (z0 + z1) * 0.5, dz = Math.abs(z1 - z0);
      alleyBoxes.push({ x: 0, y: 0.045, z: cz, w: 4.8, h: 0.022, d: dz });
      OpenWorld.subAlleys.push({
        axis: 'z', x: 0, z1: Math.min(z0, z1), z2: Math.max(z0, z1),
        minX: -3.6, maxX: 3.6, minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1),
      });
    });

    // D. Zebra Cross di Persimpangan Kota Non-Tol
    OpenWorld.intersections.forEach(ix => {
      if (ix.highway) return;
      const hw = ix.hw * 0.5, zw = ix.zw * 0.5;
      for (let s = -zw + 1.2; s <= zw - 1.2; s += 1.15) {
        whiteStripes.push({ x: ix.x - hw - 1.4, y: 0.065, z: ix.z + s, sx: 2.1, sy: 1, sz: 0.46 });
        whiteStripes.push({ x: ix.x + hw + 1.4, y: 0.065, z: ix.z + s, sx: 2.1, sy: 1, sz: 0.46 });
      }
      for (let s = -hw + 1.2; s <= hw - 1.2; s += 1.15) {
        whiteStripes.push({ x: ix.x + s, y: 0.065, z: ix.z - zw - 1.4, sx: 0.46, sy: 1, sz: 2.1 });
        whiteStripes.push({ x: ix.x + s, y: 0.065, z: ix.z + zw + 1.4, sx: 0.46, sy: 1, sz: 2.1 });
      }
    });

    // Render seluruh jalan, trotoar, kanstin, & pelataran blok kota per Spatial Chunk (Frustum Culled & World-UV!)
    buildChunkedWorldBoxes(blockCompoundBoxes, blockCompoundMat, roadGrp, 8.0, 8.0, false, true);
    buildChunkedWorldBoxes(alleyBoxes, alleyAsphaltMat, roadGrp, 7.5, 7.5, false, true);
    buildChunkedWorldBoxes(hRoadBoxes, asphaltMatH, roadGrp, 9.0, 6.2, false, true);
    buildChunkedWorldBoxes(vRoadBoxes, asphaltMatV, roadGrp, 6.2, 9.0, false, true);
    buildChunkedWorldBoxes(sidewalkBoxes, sidewalkMat, roadGrp, 2.4, 2.4, false, true);
    buildChunkedWorldBoxes(kerbBoxes, kerbMat, roadGrp, 2.0, 2.0, false, true);
    buildChunkedWorldBoxes(bikeBoxes, bikeLaneMat, roadGrp, 4.0, 2.0, false, true);

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const flatMark = new THREE.BoxGeometry(1, 0.008, 1);
    buildChunkedInstanced(flatMark, whiteMarkMat, whiteStripes, roadGrp, false, false, 12.0);
    buildChunkedInstanced(flatMark, yellowMarkMat, yellowStripes, roadGrp, false, false, 24.0);
    buildChunkedInstanced(unitBox, jerseyMat, jerseyBarriers, roadGrp, false, true, 14.0);

    // E. Gantry Rambu Hijau Jalan Arteri & Freeway (Khas Freeway GTA San Andreas)
    const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.72 });
    [
      { x: -240, z: 7.975, ry: Math.PI / 2, top: 'KORIDOR BRT UTAMA', main: '← SUKAJADI  |  KAMPUS UPI →', sub: 'CBD Dago 0,8 km • Lembang 0,7 km' },
      { x:  260, z: 7.975, ry: -Math.PI / 2, top: 'METROPOLITAN TIMUR', main: '← KAMPUS UPI  |  CBD DAGO →', sub: 'Halte Surya BRT-02 Dago 300 m' },
      { x:    0, z: 980.0, ry: Math.PI / 2, top: 'TOL LINGKAR SELATAN', main: 'PASTEUR TECHNOPARK • ASIA AFRIKA', sub: 'Jalur Cepat 4 Lajur • Bebas Hambatan' },
      { x:    0, z: -960.0, ry: Math.PI / 2, top: 'LINGKAR UTARA', main: 'DATARAN TINGGI LEMBANG • 1.080 MDPL', sub: 'Observatorium & Pegunungan Utara' },
    ].forEach(gs => {
      const gg = new THREE.Group();
      gg.position.set(gs.x, 0, gs.z);
      gg.rotation.y = gs.ry;
      const span = 15.8;
      [-span * 0.5, span * 0.5].forEach(px => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8), gantrySteelMat);
        post.position.set(px, 3.4, 0);
        gg.add(post);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.32, 0.32), gantrySteelMat);
      beam.position.set(0, 6.5, 0);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 2.35, 0.14),
        new THREE.MeshStandardMaterial({ map: makeHighwaySignTexture(gs.top, gs.main, gs.sub), roughness: 0.45 })
      );
      board.position.set(0, 6.35, 0);
      gg.add(beam, board);
      roadGrp.add(gg);
    });

    // F. Papan Reklame (Roadside Steel-Truss Billboards) Khas Sudut Jalan Kota GTA San Andreas
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.52, metalness: 0.72 });
    const lampFloodMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: isNightMode ? 2.2 : 0.25 });
    OpenWorld.emissiveWindowMats.push({ mat: lampFloodMat, day: 0.20, night: 2.4 });
    [
      { x:  385, z:  -12.5, ry: -0.32, theme: 0 },
      { x:  632, z:   24.5, ry:  2.85, theme: 3 },
      { x: -385, z:  -12.5, ry:  0.30, theme: 2 },
      { x: -640, z:   24.5, ry: -2.85, theme: 1 },
      { x:  215, z: -662.0, ry: -0.22, theme: 1 },
      { x: -165, z:  636.0, ry:  0.28, theme: 2 },
      { x:  545, z:  636.0, ry: -0.25, theme: 0 },
      { x:  444, z:  318.0, ry: -0.65, theme: 3 },
      { x: -120, z:  -12.5, ry:  0.22, theme: 0 },
      { x:  135, z:   25.0, ry:  2.92, theme: 1 },
    ].forEach(bb => {
      const bg = new THREE.Group();
      bg.position.set(bb.x, 0, bb.z);
      bg.rotation.y = bb.ry;

      [-2.8, 2.8].forEach(px => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.2, 8), trussMat);
        col.position.set(px, 4.6, 0);
        bg.add(col);
      });
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 0.95), trussMat);
      catwalk.position.set(0, 6.25, 0.42);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.3, 0.28), trussMat);
      frame.position.set(0, 8.5, 0);

      const adTex = makeGtaBillboardTexture(bb.theme);
      const adMat = new THREE.MeshStandardMaterial({
        map: adTex,
        emissiveMap: adTex,
        emissive: new THREE.Color(0xfff3d6),
        emissiveIntensity: isNightMode ? 0.55 : 0.06,
        roughness: 0.48,
      });
      OpenWorld.emissiveWindowMats.push({ mat: adMat, day: 0.06, night: 0.58 });
      const faceF = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.95), adMat);
      faceF.position.set(0, 8.5, 0.155);
      const faceB = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.95), adMat);
      faceB.position.set(0, 8.5, -0.155);
      faceB.rotation.y = Math.PI;

      [-2.6, 0, 2.6].forEach(lx => {
        const flood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.22), lampFloodMat);
        flood.position.set(lx, 6.36, 0.78);
        bg.add(flood);
      });

      bg.add(catwalk, frame, faceF, faceB);
      roadGrp.add(bg);
    });

    worldGrp.add(roadGrp);
  }

  // =========================================================================
  // 8. CHUNKED GPU INSTANCING .GLB + PERIMETER STREETWALL RENDERWARE GTA SA
  // =========================================================================
  function loadGlbAsChunkedInstancedBatch(loader, file, placements, parentGrp, opts) {
    if (!loader || !placements || !placements.length) return;
    const options = opts || {};

    loader.load(encodeURI('assets/models/' + file), gltf => {
      if (!gltf || !gltf.scene) return;
      const raw = gltf.scene;

      const unwanted = [];
      raw.traverse(o => {
        if (o.isCamera || o.isLight || /^camera$/i.test(o.name) || /^mesh1650827471$|^group1650827471$/i.test(o.name)) {
          unwanted.push(o);
        }
      });
      unwanted.forEach(o => { if (o.parent) o.parent.remove(o); });

      raw.position.set(0, 0, 0);
      raw.rotation.set(0, 0, 0);
      raw.scale.set(1, 1, 1);
      raw.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(raw);
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      if (size.y < 1e-4) return;

      const normRoot = new THREE.Group();
      const scaled = new THREE.Group();
      const shifted = new THREE.Group();
      shifted.add(raw);
      shifted.position.set(-center.x, -box.min.y, -center.z);
      scaled.add(shifted);
      scaled.scale.setScalar(1.0 / size.y);
      normRoot.add(scaled);
      normRoot.updateMatrixWorld(true);

      const submeshes = [];
      normRoot.traverse(m => {
        if (!m.isMesh || !m.geometry) return;
        const srcMat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (!srcMat) return;
        const mat = srcMat.clone();

        if (mat.metalness !== undefined && mat.metalness > 0.38 && !mat.envMap) {
          mat.metalness = 0.20;
        }
        if (mat.roughness !== undefined) {
          mat.roughness = options.isFoliage ? Math.max(0.78, mat.roughness) : Math.max(0.45, mat.roughness);
        }
        if (mat.color && !options.keepRawColor) {
          const hsl = { h: 0, s: 0, l: 0 };
          mat.color.getHSL(hsl);
          if (hsl.s > 0.30) {
            mat.color.setHSL(hsl.h, hsl.s * (options.isFoliage ? 0.76 : 0.68), hsl.l * 0.90);
          } else {
            mat.color.setHSL(hsl.h, hsl.s, hsl.l * 0.92);
          }
        }

        if (options.isBuilding && mat.color) {
          const matName = (mat.name || '') + ' ' + (m.name || '');
          const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
          if (/window|glass|win|light/i.test(matName) || (lum < 0.20 && !/roof|dark|trim|frame|door/i.test(matName))) {
            mat.emissive = new THREE.Color(0xfde68a);
            mat.emissiveIntensity = isNightMode ? 0.85 : 0.02;
            OpenWorld.emissiveWindowMats.push({ mat, day: 0.02, night: 0.88 });
          }
        }

        submeshes.push({
          geometry: m.geometry,
          material: mat,
          relMatrix: m.matrixWorld.clone(),
        });
      });

      // Bagi penempatan ke Spatial Chunks (320×320 m) agar Frustum Culling bekerja optimal!
      const chunkMap = new Map();
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        const k = getChunkKey(p.x, p.z);
        let arr = chunkMap.get(k);
        if (!arr) { arr = []; chunkMap.set(k, arr); }
        arr.push(p);
      }

      const dummy = new THREE.Object3D();
      const combined = new THREE.Matrix4();
      const col = new THREE.Color();

      chunkMap.forEach(list => {
        let minX = Infinity, maxX = -Infinity, maxY = 0, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
          if ((p.y || 0) + p.h > maxY) maxY = (p.y || 0) + p.h;
        }
        const cx = (minX + maxX) * 0.5, cy = maxY * 0.5, cz = (minZ + maxZ) * 0.5;
        const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(maxX - cx, cy, maxZ - cz) + 22.0);

        submeshes.forEach(sub => {
          const inst = new THREE.InstancedMesh(sub.geometry, sub.material, list.length);
          let usedColor = false;
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const sy = p.h;
            const sxz = p.h * (p.wScale || 1.0);
            dummy.position.set(p.x, p.y || 0, p.z);
            dummy.rotation.set(0, p.ry || 0, 0);
            dummy.scale.set(sxz, sy, sxz);
            dummy.updateMatrix();
            combined.multiplyMatrices(dummy.matrix, sub.relMatrix);
            inst.setMatrixAt(i, combined);

            if (p.tint !== undefined) {
              col.setHex(p.tint);
              inst.setColorAt(i, col);
              usedColor = true;
            } else if (usedColor) {
              col.setHex(0xffffff);
              inst.setColorAt(i, col);
            }
          }
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.castShadow = options.castShadow === true;
          inst.receiveShadow = true;
          inst.boundingSphere = sphere;
          inst.frustumCulled = true;
          parentGrp.add(inst);
        });
      });
    });
  }

  function computeStreetFacingInfo(x, z) {
    let bestDist = Infinity;
    let bestRy = 0;
    for (let i = 0; i < H_ROADS.length; i++) {
      const r = H_ROADS[i];
      if (r.highway) continue;
      const edgeDist = Math.abs(z - r.z) - r.w * 0.5;
      if (edgeDist < bestDist) {
        bestDist = edgeDist;
        bestRy = (z < r.z) ? 0 : Math.PI;
      }
    }
    for (let i = 0; i < V_ROADS.length; i++) {
      const r = V_ROADS[i];
      if (r.highway) continue;
      const edgeDist = Math.abs(x - r.x) - r.w * 0.5;
      if (edgeDist < bestDist) {
        bestDist = edgeDist;
        bestRy = (x < r.x) ? (Math.PI * 0.5) : (-Math.PI * 0.5);
      }
    }
    for (let i = 0; i < OpenWorld.subAlleys.length; i++) {
      const al = OpenWorld.subAlleys[i];
      if (al.axis === 'z' && z >= al.z1 && z <= al.z2) {
        const d = Math.abs(x - al.x) - 3.6;
        if (d < bestDist) { bestDist = d; bestRy = (x < al.x) ? (Math.PI * 0.5) : (-Math.PI * 0.5); }
      } else if (al.axis === 'x' && x >= al.x1 && x <= al.x2) {
        const d = Math.abs(z - al.z) - 3.6;
        if (d < bestDist) { bestDist = d; bestRy = (z < al.z) ? 0 : Math.PI; }
      }
    }
    return { ry: bestRy, dist: bestDist };
  }

  function buildCityDistrictsAndInstancing(worldGrp) {
    const cityGrp = new THREE.Group();
    cityGrp.name = 'owGtaUrbanCity';

    const loader = (typeof THREE.GLTFLoader === 'function') ? new THREE.GLTFLoader() : null;

    // Aset .glb perkotaan terkurasi rendah poligon (0% pondok fantasi HeHDd2rTpX 28k tris & 0% pohon berat qZtx0AHhcy!)
    const BLDG_FILES = {
      apt:   'Apartment building by Poly by Google - 01lqee-dZAr.glb',
      big:   'Big Building by Quaternius - AVCS8jUd2l.glb',
      kay:   'Building by Kay Lousberg - 7lMEpT2ICD.glb',
      bar:   'Bar by Poly by Google - cr_gfObT2-R.glb',
      hPoly: 'House by Poly by Google - 75V_MLvKMqM.glb',
      hQ2:   'House by Quaternius - RSwoYSLblu.glb',
    };

    const TREE_FILES = [
      'Elm tree by Poly by Google - 68OOL4zL6Co.glb',
      'Tree by Poly by Google - 6pwiq7hSrHr.glb',
      'Tree by Zsky - VfZbAkek1r.glb',
      'Tree by Zsky - uxSb2WTPU4.glb',
    ];
    const PINE_FILE = 'Pine by Quaternius - Zt62gceKXZ.glb';
    const STREETLIGHT_FILE = 'Streetlight by Quaternius - Bq1Qj4DAre.glb';
    const TRAFFICLIGHT_FILE = 'Traffic Light by Quaternius - lg9AKWejnF.glb';

    // Material Fasad Arsitektur RenderWare GTA SA (Ruko, Apartemen Bata, Menara Kaca, & Gudang Industri)
    // 6 varian papan nama pertokoan khas Bandung (Setiabudhi, Dago, Sukajadi) agar streetwall kota tidak monoton
    const rukoMats = [
      makeRukoFacadeMaterial({ wallHex: '#b89f86', trimHex: '#78716c', signHexA: '#b91c1c', signHexB: '#0369a1', shopA: '24 JAM MART', shopB: 'KOPI & ROTI', seed: 1 }),
      makeRukoFacadeMaterial({ wallHex: '#a8a29e', trimHex: '#57534e', signHexA: '#047857', signHexB: '#b45309', shopA: 'APOTEK SURYA', shopB: 'BURGER & GRILL', seed: 2 }),
      makeRukoFacadeMaterial({ wallHex: '#9c7b67', trimHex: '#64748b', signHexA: '#1d4ed8', signHexB: '#be123c', shopA: 'ELEKTRONIK', shopB: 'DISTRO BANDUNG', seed: 4 }),
      makeRukoFacadeMaterial({ wallHex: '#a99b8a', trimHex: '#6b7280', signHexA: '#0f766e', signHexB: '#c2410c', shopA: 'SUMBER REJEKI', shopB: 'NASI TIMBEL', seed: 5 }),
      makeRukoFacadeMaterial({ wallHex: '#8f9aa6', trimHex: '#475569', signHexA: '#7c3aed', signHexB: '#b91c1c', shopA: 'BANDUNG FASHION', shopB: 'OLEH-OLEH KHAS', seed: 7 }),
      makeRukoFacadeMaterial({ wallHex: '#b6a08b', trimHex: '#57534e', signHexA: '#0369a1', signHexB: '#166534', shopA: 'BENGKEL MOTOR', shopB: 'KLINIK GIGI 24J', seed: 8 }),
    ];
    const aptMats = [
      makeMidRiseFacadeMaterial({ wallHex: '#7c4336', bandHex: '#948d86', seed: 1, curtainWall: false }), // Bata merah klasik San Fierro
      makeMidRiseFacadeMaterial({ wallHex: '#8d8478', bandHex: '#57534e', seed: 3, curtainWall: false }), // Beton pracetak pasir hangat
      makeMidRiseFacadeMaterial({ wallHex: '#5b6470', bandHex: '#94a3b8', seed: 5, curtainWall: false }), // Apartemen urban abu tua
    ];
    const towerMats = [
      makeMidRiseFacadeMaterial({ wallHex: '#2c3e50', bandHex: '#94a3b8', seed: 2, curtainWall: true }),  // Menara kaca biru-slate
      makeMidRiseFacadeMaterial({ wallHex: '#423b32', bandHex: '#bca88e', seed: 4, curtainWall: true }),  // Menara finansial perunggu
    ];
    const indMat = makeMidRiseFacadeMaterial({ wallHex: '#4b5563', bandHex: '#ca8a04', seed: 6, curtainWall: false });

    const roofTarMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.94 });
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.86 });
    const hvacMat    = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.68, metalness: 0.25 });
    const awningMatA = new THREE.MeshStandardMaterial({ map: makeAwningStripedTexture('#991b1b', '#f8fafc'), roughness: 0.78 });
    const awningMatB = new THREE.MeshStandardMaterial({ map: makeAwningStripedTexture('#065f46', '#fef3c7'), roughness: 0.78 });

    const rukoShells = [[], [], [], [], [], []];
    const aptShells = [[], [], []];
    const towerShells = [[], []];
    const indShells = [];
    const roofCaps = [];
    const parapetBoxes = [];
    const hvacBoxes = [];
    const awningsA = [];
    const awningsB = [];

    const bldgBatches = {};
    Object.keys(BLDG_FILES).forEach(k => { bldgBatches[k] = []; });
    const treeBatches = TREE_FILES.map(() => []);
    const pineBatch = [];
    const palmBatch = [];
    const streetLightBatch = [];
    const trafficLightBatch = [];
    const beacons = [];
    const lampCoronas = [];

    const urbanTints = [0xe7e5e4, 0xd6d3d1, 0xe2e8f0, 0xf5f5f4, 0xded6c8];
    const treeTints  = [0xffffff, 0xe2eed8, 0xd9e8ce, 0xf0f4e3];

    // Helper menambahkan bangunan bertekstur RenderWare lengkap atap aspal kerikil, tembok parapet & unit HVAC atap
    const addRenderWareBuilding = (x, z, w, d, h, ry, styleGroup, matIdx, withAwning) => {
      const yBase = 0.036;
      const isTower = styleGroup === 'tower' && h >= 30.0;
      const bodyH = isTower ? h * 0.72 : h;
      const item = { x, y: yBase, z, w, d, h: bodyH, ry };
      if (styleGroup === 'ruko') rukoShells[matIdx % rukoShells.length].push(item);
      else if (styleGroup === 'apt') aptShells[matIdx % aptShells.length].push(item);
      else if (styleGroup === 'tower') towerShells[matIdx % towerShells.length].push(item);
      else indShells.push(item);

      // Pelat penutup atap gelap + bingkai parapet 4-sisi (sehingga 0% ada tekstur jendela di atap!)
      const topY = yBase + bodyH;
      roofCaps.push({ x, y: topY - 0.08, z, w: w - 0.12, h: 0.16, d: d - 0.12, ry });

      const pH = h > 20 ? 0.85 : 0.52;
      const cosR = Math.cos(ry), sinR = Math.sin(ry);
      const addLocalParapet = (lx, lz, pw, pd) => {
        parapetBoxes.push({
          x: x + lx * cosR + lz * sinR,
          y: topY + pH * 0.5 - 0.05,
          z: z - lx * sinR + lz * cosR,
          w: pw, h: pH, d: pd, ry,
        });
      };
      addLocalParapet(0,  d * 0.5 - 0.18, w, 0.36);
      addLocalParapet(0, -d * 0.5 + 0.18, w, 0.36);
      addLocalParapet( w * 0.5 - 0.18, 0, 0.36, d - 0.72);
      addLocalParapet(-w * 0.5 + 0.18, 0, 0.36, d - 0.72);

      // Menara CBD: podium komersial lebar + setback (undakan) di 72% ketinggian -> siluet skyline metropolitan
      if (isTower) {
        const podH = Math.min(5.6, h * 0.18);
        aptShells[matIdx % aptShells.length].push({
          x, y: yBase, z, w: w * 1.14, d: d * 1.14, h: podH, ry,
        });

        const tierH = h - bodyH;
        const tierW = w * 0.60, tierD = d * 0.60;
        const tierY = yBase + bodyH;
        towerShells[matIdx % towerShells.length].push({ x, y: tierY, z, w: tierW, d: tierD, h: tierH, ry });
        roofCaps.push({ x, y: yBase + h - 0.08, z, w: tierW - 0.12, h: 0.16, d: tierD - 0.12, ry });

        [[0, tierD * 0.5 - 0.16, tierW, 0.32], [0, -tierD * 0.5 + 0.16, tierW, 0.32],
         [tierW * 0.5 - 0.16, 0, 0.32, tierD - 0.64], [-tierW * 0.5 + 0.16, 0, 0.32, tierD - 0.64]]
          .forEach(([lx, lz, pw, pd]) => {
            parapetBoxes.push({
              x: x + lx * cosR + lz * sinR,
              y: yBase + h + 0.20,
              z: z - lx * sinR + lz * cosR,
              w: pw, h: 0.46, d: pd, ry,
            });
          });
      }

      // Kotak mesin lift / Chiller HVAC di atas atap (khas blok gedung GTA San Andreas!)
      if (h >= 9.5) {
        const hx = (rng() - 0.5) * (w * 0.36);
        const hz = (rng() - 0.5) * (d * 0.36);
        const hw = Math.min(w * 0.32, h > 24 ? 4.6 : 2.6);
        const hd = Math.min(d * 0.32, h > 24 ? 4.2 : 2.2);
        const hh = h > 24 ? 2.4 : 1.35;
        hvacBoxes.push({
          x: x + hx * cosR + hz * sinR,
          y: topY + hh * 0.5,
          z: z - hx * sinR + hz * cosR,
          sx: hw, sy: hh, sz: hd, ry,
        });
      }

      // Kanopi kain garis-garis (shopfront awning) menghadap trotoar jalan raya
      if (withAwning) {
        const fwd = d * 0.5 + 0.72;
        const awItem = {
          x: x + sinR * fwd,
          y: yBase + 3.15,
          z: z + cosR * fwd,
          rx: 0.24, ry, rz: 0,
          sx: w * 0.88, sy: 0.12, sz: 1.55,
        };
        if (matIdx % 2 === 0) awningsA.push(awItem);
        else awningsB.push(awItem);
      }

      if (h >= 32.0) {
        beacons.push({ x, y: yBase + h + 1.6, z });
      }
    };

    // Grid rapat 24 m untuk menciptakan Perimeter Streetwall padat di tepi trotoar & sepanjang blok kota
    const STEP = 24;
    for (let gx = -1116; gx <= 1116; gx += STEP) {
      for (let gz = -924; gz <= 960; gz += STEP) {
        const jx = gx + randRange(-1.8, 1.8);
        const jz = gz + randRange(-1.8, 1.8);
        const dist = getDistrictAt(jx, jz);

        // Di utara Jl. Panorama Lembang (Z < -672), biarkan hutan pinus & lereng bukit alami
        if (jz < -672 && rng() < 0.86) continue;

        const facing = computeStreetFacingInfo(jx, jz);
        const nearStreetEdge = facing.dist < 26.0;

        // Kurangi kepadatan sedikit di tengah halaman dalam blok agar menyisakan halaman parkir/loading court
        if (!nearStreetEdge && rng() < (dist.id === 'suburb' ? 0.35 : (dist.id === 'highland' ? 0.55 : 0.22))) {
          continue;
        }

        let lotW = 16.8, lotD = 15.2, h = 10.5;
        let useGlbKey = null;
        let rwStyle = 'ruko';
        let withAwning = false;

        if (dist.id === 'cbd') {
          const r = rng();
          if (r < 0.30) {
            rwStyle = 'tower'; h = randRange(28.0, 56.0); lotW = randRange(17.5, 20.5); lotD = randRange(16.5, 19.5);
          } else if (r < 0.58) {
            rwStyle = 'apt';   h = randRange(16.5, 27.0); lotW = randRange(16.5, 19.5); lotD = randRange(14.5, 17.5);
          } else if (r < 0.80) {
            rwStyle = 'ruko';  h = randRange(10.2, 13.8); lotW = randRange(16.0, 19.5); lotD = randRange(13.5, 15.5);
            withAwning = nearStreetEdge;
          } else {
            useGlbKey = rng() < 0.55 ? 'apt' : 'big';
            h = useGlbKey === 'apt' ? randRange(14.0, 20.0) : randRange(12.0, 16.5);
            lotW = 15.5; lotD = 15.0;
          }
        } else if (dist.id === 'campus') {
          const r = rng();
          if (nearStreetEdge && r < 0.54) {
            rwStyle = 'ruko';  h = randRange(9.4, 12.6);  lotW = randRange(15.8, 19.2); lotD = randRange(13.0, 15.0);
            withAwning = true;
          } else if (r < 0.78) {
            rwStyle = 'apt';   h = randRange(13.5, 20.5); lotW = randRange(15.5, 18.2); lotD = randRange(14.0, 16.0);
          } else {
            useGlbKey = randPick(['apt', 'kay', 'bar', 'big']);
            h = useGlbKey === 'bar' ? 6.6 : (useGlbKey === 'kay' ? randRange(8.2, 10.6) : randRange(11.5, 15.5));
            lotW = 13.8; lotD = 13.5;
          }
        } else if (dist.id === 'suburb') {
          const r = rng();
          if (nearStreetEdge) {
            if (r < 0.56) {
              rwStyle = 'ruko'; h = randRange(8.8, 11.4); lotW = randRange(15.0, 18.2); lotD = randRange(12.8, 14.5);
              withAwning = true;
            } else if (r < 0.82) {
              rwStyle = 'apt';  h = randRange(12.0, 16.5); lotW = 15.5; lotD = 14.2;
            } else {
              useGlbKey = rng() < 0.6 ? 'kay' : 'bar';
              h = useGlbKey === 'bar' ? 6.4 : 8.8; lotW = 13.0; lotD = 12.8;
            }
          } else {
            useGlbKey = randPick(['hPoly', 'hQ2', 'kay']);
            h = useGlbKey === 'kay' ? randRange(7.8, 9.6) : randRange(5.2, 6.5);
            lotW = 12.0; lotD = 12.0;
          }
        } else if (dist.id === 'industrial') {
          const r = rng();
          if (r < 0.52) {
            rwStyle = 'ind';   h = randRange(9.5, 13.5);  lotW = randRange(18.0, 21.0); lotD = randRange(16.0, 19.0);
          } else if (r < 0.78) {
            rwStyle = 'ruko';  h = randRange(9.6, 12.2);  lotW = randRange(16.0, 19.0); lotD = 14.5;
            withAwning = nearStreetEdge;
          } else {
            useGlbKey = rng() < 0.55 ? 'big' : 'apt';
            h = randRange(11.5, 16.5); lotW = 15.5; lotD = 15.0;
          }
        } else {
          // Highland Lembang: ruko wisata & penginapan di tepi jalan raya, vila modern di belakang
          if (nearStreetEdge && rng() < 0.62) {
            rwStyle = 'ruko';  h = randRange(8.6, 11.2);  lotW = randRange(14.5, 17.5); lotD = 13.2;
            withAwning = true;
          } else {
            useGlbKey = randPick(['hPoly', 'hQ2', 'kay']);
            h = useGlbKey === 'kay' ? randRange(7.8, 9.8) : randRange(5.3, 6.6);
            lotW = 12.2; lotD = 12.2;
          }
        }

        // Sesuaikan bounding box dengan rotasi bangunan
        const rot90 = Math.abs(Math.abs(facing.ry) - Math.PI * 0.5) < 0.2;
        const extX = (rot90 ? lotD : lotW) * 0.5;
        const extZ = (rot90 ? lotW : lotD) * 0.5;
        const minX = jx - extX, maxX = jx + extX;
        const minZ = jz - extZ, maxZ = jz + extZ;

        if (OpenWorld.isNearAnyRoadOrExclusion(minX, maxX, minZ, maxZ, 1.1)) continue;

        OpenWorld.addCollider({ minX, maxX, minZ, maxZ, height: h, kind: useGlbKey || rwStyle, district: dist.id });

        if (useGlbKey) {
          bldgBatches[useGlbKey].push({
            x: jx,
            y: 0.036,
            z: jz,
            ry: useGlbKey === 'bar' ? (facing.ry - Math.PI * 0.5) : facing.ry,
            h,
            wScale: 1.0,
            tint: randPick(urbanTints),
          });
        } else {
          const mIdx = Math.floor(rng() * rukoMats.length);
          addRenderWareBuilding(jx, jz, lotW, lotD, h, facing.ry, rwStyle, mIdx, withAwning);
        }

        // Pohon peneduh / palem di sela halaman bangunan
        if (rng() < (dist.id === 'cbd' ? 0.20 : 0.42)) {
          const tx = jx + (rng() < 0.5 ? -1 : 1) * (extX + 1.6);
          const tz = jz + randRange(-extZ * 0.4, extZ * 0.4);
          if (!OpenWorld.isNearAnyRoadOrExclusion(tx - 1.2, tx + 1.2, tz - 1.2, tz + 1.2, 0.4)) {
            if (dist.id === 'highland') {
              pineBatch.push({ x: tx, y: 0.036, z: tz, ry: rng() * Math.PI * 2, h: randRange(7.2, 10.8), wScale: 1.0, tint: randPick(treeTints) });
            } else if (rng() < 0.45 && dist.id !== 'suburb') {
              palmBatch.push({ x: tx, y: 0.036, z: tz, ry: rng() * Math.PI * 2, sx: randRange(7.8, 10.5), sy: randRange(8.5, 12.2), sz: randRange(7.8, 10.5) });
            } else {
              treeBatches[Math.floor(rng() * treeBatches.length)].push({
                x: tx, y: 0.036, z: tz, ry: rng() * Math.PI * 2, h: randRange(5.0, 7.6), wScale: randRange(0.92, 1.06), tint: randPick(treeTints),
              });
            }
          }
        }
      }
    }

    // ---------------------------------------------------------------------
    // STRIP SEMPIT X = -15,2 .. 16,2 (antara Jl. Kampus Barat -21 & Timur +22)
    // Lebar 29,8 m < lebar kavling grid 24 m, jadi grid di atas selalu menolaknya dan
    // menyisakan pelataran beton kosong. Diisi sendiri: 2 baris ruko menghadap kedua
    // jalan kampus, dipisah gang servis 4,8 m di X = 0 (lihat buildRoadAndUrbanBlockNetwork).
    // Validator khusus: hanya jarak ke as kedua jalan kampus + bebas gang tengah.
    // ---------------------------------------------------------------------
    const NS_LOT_W = 12.0, NS_LOT_D = 12.0, NS_PITCH = 13.5;
    [
      { z0: -88.5, n: 17, dir: -1 },  // strip Utara, mulai setelah perpanjangan taman
      { z0:  63.0, n: 19, dir:  1 },  // strip Selatan
    ].forEach(strip => {
      for (let i = 0; i < strip.n; i++) {
        const z = strip.z0 + strip.dir * (NS_LOT_D * 0.5 + i * NS_PITCH);
        [-8.4, 8.4].forEach((cx, side) => {
          const minX = cx - NS_LOT_W * 0.5, maxX = cx + NS_LOT_W * 0.5;
          const minZ = z - NS_LOT_D * 0.5, maxZ = z + NS_LOT_D * 0.5;
          if (minX < -14.4 || maxX > 15.4) return;        // set-back 6,6 m dari as jalan kampus
          if (maxX > -2.4 && minX < 2.4) return;          // jangan menutup gang servis

          const isApt = i % 5 === 2;
          const h = isApt ? randRange(14.0, 18.5) : randRange(9.2, 12.4);
          // barat menghadap -X (Jl. Kampus Barat), timur menghadap +X (Jl. Kampus Timur)
          const ry = side === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;

          OpenWorld.addCollider({ minX, maxX, minZ, maxZ, height: h, kind: isApt ? 'apt' : 'ruko', district: 'campus' });
          addRenderWareBuilding(cx, z, NS_LOT_W, NS_LOT_D, h, ry,
            isApt ? 'apt' : 'ruko', Math.floor(rng() * rukoMats.length), !isApt);
        });
      }

      // Pohon peneduh di planter antara fasad ruko & trotoar jalan kampus
      for (let i = 0; i <= strip.n; i += 2) {
        const tz = strip.z0 + strip.dir * i * NS_PITCH;
        [-16.2, 16.2].forEach(tx => {
          treeBatches[Math.floor(rng() * treeBatches.length)].push({
            x: tx, y: 0.036, z: tz, ry: rng() * Math.PI * 2,
            h: randRange(5.4, 7.2), wScale: randRange(0.90, 1.04), tint: randPick(treeTints),
          });
        });
      }
    });

    // Barisan Pohon Palem Boulevard Khas Los Santos GTA SA + Pohon Peneduh + Lampu Jalan Sepanjang Koridor Kota
    H_ROADS.forEach(hr => {
      for (let x = hr.x1 + 18; x <= hr.x2 - 18; x += 42) {
        if (hr.id === 'h-setiabudhi' && Math.abs(x) < 62) continue;
        if (V_ROADS.some(vr => Math.abs(x - vr.x) < vr.w * 0.5 + 8)) continue;
        [-1, 1].forEach(side => {
          const lz = hr.z + side * (hr.w * 0.5 + 1.85);
          const lampRy = side === -1 ? 0 : Math.PI;
          streetLightBatch.push({ x, y: 0.14, z: lz, ry: lampRy, h: 6.8, wScale: 1.0 });
          lampCoronas.push({ x, y: 6.55, z: lz - side * 0.85 });

          if (!hr.highway) {
            const tx = x + 19, tz = hr.z + side * (hr.w * 0.5 + 2.45);
            const clearHero = Math.abs(tx) > 64 || Math.abs(tz) > 60;
            const clearVRoad = !V_ROADS.some(vr => Math.abs(tx - vr.x) < vr.w * 0.5 + 4.5);
            const clearStation = !SOLAR_STATIONS.some(st => Math.abs(tx - st.x) < 18 && Math.abs(tz - st.originZ) < 12);
            if (clearHero && clearVRoad && clearStation) {
              if (hr.z > -400 && rng() < 0.62) {
                const ph = randRange(8.8, 12.6);
                palmBatch.push({ x: tx, y: 0.14, z: tz, ry: rng() * Math.PI * 2, sx: ph * 0.88, sy: ph, sz: ph * 0.88 });
              } else if (hr.z <= -600) {
                pineBatch.push({ x: tx, y: 0.12, z: tz, ry: rng() * Math.PI * 2, h: randRange(7.5, 11.0), wScale: 1.0, tint: randPick(treeTints) });
              } else {
                const tIdx = Math.floor(rng() * treeBatches.length);
                treeBatches[tIdx].push({ x: tx, y: 0.12, z: tz, ry: rng() * Math.PI * 2, h: randRange(5.2, 7.2), wScale: 1.0, tint: randPick(treeTints) });
              }
            }
          }
        });
      }
    });

    V_ROADS.forEach(vr => {
      for (let z = vr.z1 + 22; z <= vr.z2 - 22; z += 46) {
        if ((vr.id === 'v-kampus-barat' || vr.id === 'v-kampus-timur') && z > -52 && z < 60) continue;
        if (H_ROADS.some(hr => Math.abs(z - hr.z) < hr.w * 0.5 + 8)) continue;
        [-1, 1].forEach(side => {
          const lx = vr.x + side * (vr.w * 0.5 + 1.75);
          const lampRy = side === -1 ? (Math.PI * 0.5) : (-Math.PI * 0.5);
          streetLightBatch.push({ x: lx, y: 0.14, z, ry: lampRy, h: 6.8, wScale: 1.0 });
          lampCoronas.push({ x: lx - side * 0.85, y: 6.55, z });

          if (!vr.highway && vr.w >= 11.5 && z > -420) {
            const tz = z + 21, tx = vr.x + side * (vr.w * 0.5 + 2.35);
            const clearHRoad = !H_ROADS.some(hr => Math.abs(tz - hr.z) < hr.w * 0.5 + 4.5);
            if (clearHRoad && rng() < 0.65) {
              const ph = randRange(8.6, 12.2);
              palmBatch.push({ x: tx, y: 0.14, z: tz, ry: rng() * Math.PI * 2, sx: ph * 0.88, sy: ph, sz: ph * 0.88 });
            }
          }
        });
      }
    });

    // Lampu Lalu Lintas .glb di Persimpangan Utama Kota
    OpenWorld.intersections.forEach(ix => {
      if (ix.highway || ix.hw < 10) return;
      const ox = ix.hw * 0.5 + 1.55, oz = ix.zw * 0.5 + 1.55;
      trafficLightBatch.push(
        { x: ix.x - ox, y: 0.15, z: ix.z - oz, ry: 0, h: 4.9, wScale: 1.0 },
        { x: ix.x + ox, y: 0.15, z: ix.z + oz, ry: Math.PI, h: 4.9, wScale: 1.0 }
      );
    });

    // Hutan Pinus .glb di Kaki Pegunungan Lembang Utara (castShadow dimatikan di kejauhan agar hemat GPU!)
    for (let i = 0; i < 340; i++) {
      pineBatch.push({
        x: randRange(-1180, 1180),
        y: 0.0,
        z: randRange(-1180, -985),
        ry: rng() * Math.PI * 2,
        h: randRange(8.5, 15.0),
        wScale: randRange(0.90, 1.12),
        tint: randPick(treeTints),
      });
    }

    // 1) Render Seluruh Gedung Streetwall RenderWare, Atap, Parapet, HVAC & Kanopi Toko per Spatial Chunk
    rukoShells.forEach((list, idx) => buildChunkedFacadeShells(list, rukoMats[idx], cityGrp, true));
    aptShells.forEach((list, idx) => buildChunkedFacadeShells(list, aptMats[idx], cityGrp, false));
    towerShells.forEach((list, idx) => buildChunkedFacadeShells(list, towerMats[idx], cityGrp, false));
    buildChunkedFacadeShells(indShells, indMat, cityGrp, false);

    buildChunkedWorldBoxes(roofCaps, roofTarMat, cityGrp, 6.0, 6.0, false, true);
    buildChunkedWorldBoxes(parapetBoxes, parapetMat, cityGrp, 4.0, 2.0, false, true);

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    buildChunkedInstanced(unitBox, hvacMat, hvacBoxes, cityGrp, false, true, 16.0);
    buildChunkedInstanced(unitBox, awningMatA, awningsA, cityGrp, false, true, 14.0);
    buildChunkedInstanced(unitBox, awningMatB, awningsB, cityGrp, false, true, 14.0);

    // 2) Render Pohon Palem Boulevard Khas Los Santos GTA SA per Spatial Chunk
    const palmParts = createGtaPalmTreeParts();
    buildChunkedInstanced(palmParts.trunkGeo, palmParts.trunkMat, palmBatch, cityGrp, true, true, 16.0);
    buildChunkedInstanced(palmParts.crownGeo, palmParts.crownMat, palmBatch, cityGrp, true, true, 16.0);

    // 3) Muat & Batch Aset 3D .GLB Terkurasi per Spatial Chunk
    if (loader) {
      Object.keys(BLDG_FILES).forEach(k => {
        loadGlbAsChunkedInstancedBatch(loader, BLDG_FILES[k], bldgBatches[k], cityGrp, { isBuilding: true, castShadow: true });
      });
      TREE_FILES.forEach((f, idx) => {
        loadGlbAsChunkedInstancedBatch(loader, f, treeBatches[idx], cityGrp, { isFoliage: true, castShadow: false });
      });
      loadGlbAsChunkedInstancedBatch(loader, PINE_FILE, pineBatch, cityGrp, { isFoliage: true, castShadow: false });
      loadGlbAsChunkedInstancedBatch(loader, STREETLIGHT_FILE, streetLightBatch, cityGrp, { keepRawColor: true, castShadow: false });
      loadGlbAsChunkedInstancedBatch(loader, TRAFFICLIGHT_FILE, trafficLightBatch, cityGrp, { keepRawColor: true, castShadow: false });
    }

    // 4) Corona Starburst Lampu Jalan GTA San Andreas (1 Draw Call THREE.Points)
    const cPos = new Float32Array(lampCoronas.length * 3);
    for (let i = 0; i < lampCoronas.length; i++) {
      cPos[i * 3]     = lampCoronas[i].x;
      cPos[i * 3 + 1] = lampCoronas[i].y;
      cPos[i * 3 + 2] = lampCoronas[i].z;
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
    const coronaMat = new THREE.PointsMaterial({
      map: makeStarburstCoronaTexture(),
      color: 0xffc857,
      size: 7.4,
      sizeAttenuation: true,
      transparent: true,
      opacity: isNightMode ? 0.95 : 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    OpenWorld.coronaMat = coronaMat;
    const coronaPoints = new THREE.Points(cGeo, coronaMat);
    coronaPoints.frustumCulled = false;
    cityGrp.add(coronaPoints);

    // 5) Lampu Beacon Merah Puncak Gedung Tinggi
    if (beacons.length) {
      const bPos = new Float32Array(beacons.length * 3);
      for (let i = 0; i < beacons.length; i++) {
        bPos[i * 3] = beacons[i].x; bPos[i * 3 + 1] = beacons[i].y; bPos[i * 3 + 2] = beacons[i].z;
      }
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
      const beaconMat = new THREE.PointsMaterial({
        map: coronaMat.map,
        color: 0xff2a55,
        size: 7.5,
        sizeAttenuation: true,
        transparent: true,
        opacity: isNightMode ? 0.95 : 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      OpenWorld.beaconMat = beaconMat;
      const beaconPts = new THREE.Points(bGeo, beaconMat);
      beaconPts.frustumCulled = false;
      cityGrp.add(beaconPts);
    }

    worldGrp.add(cityGrp);
  }

  // =========================================================================
  // 9. PEGUNUNGAN BANDUNG UTARA 3D & 5 LANDMARK IKONIK
  // =========================================================================
  function buildMountainsAndLandmarks(worldGrp) {
    const lmGrp = new THREE.Group();
    lmGrp.name = 'owMountainsAndLandmarks';

    const segs = 112, rings = 7;
    const mGeo = new THREE.BufferGeometry();
    const verts = [], cols = [], indices = [];

    for (let r = 0; r <= rings; r++) {
      const frac = r / rings;
      const rad = 1230 + frac * 690;
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;

        const northBias = Math.max(0, -Math.sin(a));
        const ridgeProfile = Math.sin(frac * Math.PI);
        const wave = 0.62 + 0.25 * Math.sin(a * 5.0 + 0.7) + 0.15 * Math.cos(a * 11.0);
        let h = (28 + 182 * Math.pow(northBias, 1.35)) * ridgeProfile * wave;
        if (a > Math.PI * 1.36 && a < Math.PI * 1.64 && frac > 0.3 && frac < 0.75) {
          h = Math.min(h + 42, 170 + 8 * Math.cos((a - Math.PI * 1.5) * 18));
        }
        if (r === 0 || r === rings) h = -1.5;

        verts.push(x, h, z);
        const c = new THREE.Color();
        if (h > 115) c.setHex(0x3a4d54);
        else if (h > 55) c.setHex(0x2c4734);
        else c.setHex(0x33482c);
        cols.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const i0 = r * (segs + 1) + s, i1 = i0 + 1, i2 = i0 + (segs + 1), i3 = i2 + 1;
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
    mGeo.setIndex(indices);
    mGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    mGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    mGeo.computeVertexNormals();
    const mountainMesh = new THREE.Mesh(
      mGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 })
    );
    mountainMesh.frustumCulled = false;
    lmGrp.add(mountainMesh);

    const lotTex = makeUrbanBlockCompoundTexture();
    const plazaMat = new THREE.MeshStandardMaterial({ map: lotTex, color: 0xcbd5e1, roughness: 0.82 });

    // Landmark 1: Menara Kembar Bandung Twin Spire (CBD Dago: X = 600, Z = 170)
    const spireGrp = new THREE.Group();
    spireGrp.position.set(600, 0, 170);
    const glassGoldMat = new THREE.MeshStandardMaterial({
      color: 0x334155, emissive: 0x0369a1, emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.62,
    });
    const crownGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 1.4, roughness: 0.28,
    });
    OpenWorld.emissiveWindowMats.push({ mat: crownGlowMat, day: 0.30, night: 2.3 });
    const podiumPlaza = new THREE.Mesh(new THREE.BoxGeometry(96, 0.14, 84), plazaMat);
    podiumPlaza.position.y = 0.07;
    const podium = new THREE.Mesh(new THREE.BoxGeometry(74, 5.8, 58), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52 }));
    podium.position.y = 2.9;
    spireGrp.add(podiumPlaza, podium);
    [-20, 20].forEach(tx => {
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(18.5, 68, 18.5), glassGoldMat);
      t1.position.set(tx, 37, 0);
      t1.castShadow = true;
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(12.5, 16, 12.5), crownGlowMat);
      t2.position.set(tx, 78, 0);
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 14, 8), crownGlowMat);
      needle.position.set(tx, 92, 0);
      spireGrp.add(t1, t2, needle);
    });
    const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(32, 4.2, 8.5), crownGlowMat);
    skyBridge.position.set(0, 44, 0);
    spireGrp.add(skyBridge);
    lmGrp.add(spireGrp);

    // Landmark 2: Observatorium Bosscha Lembang (X = -195, Z = -800)
    const obsGrp = new THREE.Group();
    obsGrp.position.set(-195, 0, -800);
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(36, 56, 8.5, 20), new THREE.MeshStandardMaterial({ color: 0x2a482b, roughness: 0.94 }));
    hill.position.y = 4.25;
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 9.5, 20), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 }));
    domeBase.position.y = 13.0;
    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(14.4, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.38 }));
    domeCap.position.y = 17.6;
    obsGrp.add(hill, domeBase, domeCap);
    lmGrp.add(obsGrp);

    // Landmark 3: Taman Danau Kota Sukajadi (X = -600, Z = -168)
    const lakeGrp = new THREE.Group();
    lakeGrp.position.set(-600, 0.05, -168);
    const parkWalk = new THREE.Mesh(new THREE.BoxGeometry(126, 0.06, 112), new THREE.MeshStandardMaterial({ color: 0x284b2c, roughness: 0.94 }));
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 36, 0.09, 28),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, emissive: 0x075985, emissiveIntensity: 0.16, roughness: 0.16, metalness: 0.32 })
    );
    water.scale.z = 0.74;
    water.position.y = 0.04;
    lakeGrp.add(parkWalk, water);
    lmGrp.add(lakeGrp);

    // Landmark 4: Plaza Monumen Obelisk Asia-Afrika (X = 600, Z = 510)
    const obGrp = new THREE.Group();
    obGrp.position.set(600, 0, 510);
    const obPlaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 37, 0.32, 24), plazaMat);
    obPlaza.position.y = 0.16;
    const obShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.8, 38, 4), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
    obShaft.position.y = 19.2;
    obShaft.rotation.y = Math.PI * 0.25;
    const obTip = new THREE.Mesh(new THREE.ConeGeometry(2.25, 5.5, 4), crownGlowMat);
    obTip.position.y = 40.8;
    obTip.rotation.y = Math.PI * 0.25;
    obGrp.add(obPlaza, obShaft, obTip);
    lmGrp.add(obGrp);

    // Landmark 5: Pasteur Mega Solar Logistics Hub (X = -595, Z = 820)
    const hubGrp = new THREE.Group();
    hubGrp.position.set(-595, 0, 820);
    const hubApron = new THREE.Mesh(new THREE.BoxGeometry(110, 0.12, 78), plazaMat);
    hubApron.position.y = 0.06;
    const hubHall = new THREE.Mesh(new THREE.BoxGeometry(88, 11.5, 52), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.38 }));
    hubHall.position.y = 5.75;
    const hubPv = new THREE.Mesh(new THREE.BoxGeometry(82, 0.35, 46), new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.24, metalness: 0.65 }));
    hubPv.position.y = 11.75;
    hubGrp.add(hubApron, hubHall, hubPv);
    lmGrp.add(hubGrp);

    worldGrp.add(lmGrp);
  }

  // =========================================================================
  // 10. KLONING PRESISI 1:1 KE-5 STASIUN SATELIT + AUTO-LOD CERDAS (165 M)
  // =========================================================================
  const blobShadowTex = makeVehicleBlobShadowTexture();
  const blobShadowMat = new THREE.MeshBasicMaterial({
    map: blobShadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  OpenWorld.blobShadowMat = blobShadowMat;

  function spawnAmbientParkedCar(spec, parentGrp) {
    const loader = (typeof THREE.GLTFLoader === 'function') ? new THREE.GLTFLoader() : null;
    if (!loader || !spec) return;
    loader.load(encodeURI('assets/models/' + spec.file), gltf => {
      if (!gltf || !gltf.scene) return;
      const raw = gltf.scene.clone(true);
      const unwanted = [];
      raw.traverse(o => {
        if (o.isCamera || o.isLight || /^camera$/i.test(o.name) || /^mesh1650827471$|^group1650827471$/i.test(o.name)) {
          unwanted.push(o);
          return;
        }
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          mats.forEach(m => {
            if (m.metalness !== undefined && m.metalness > 0.45 && !m.envMap) {
              m.metalness = 0.24;
              m.roughness = Math.max(0.34, m.roughness || 0.4);
            }
          });
        }
      });
      unwanted.forEach(o => { if (o.parent) o.parent.remove(o); });

      raw.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(raw);
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size); box.getCenter(center);

      const wrap = new THREE.Group();
      const inner = new THREE.Group();
      const shifted = new THREE.Group();
      shifted.add(raw);
      shifted.position.set(-center.x, -box.min.y, -center.z);
      inner.add(shifted);
      if (size.z >= size.x) inner.rotation.y = Math.PI / 2;
      const horiz = Math.max(size.x, size.z, 0.01);
      inner.scale.setScalar((spec.len || 4.20) / horiz);
      wrap.add(inner);

      const sh = new THREE.Mesh(new THREE.PlaneGeometry((spec.len || 4.20) * 1.12, 2.25), blobShadowMat);
      sh.rotation.x = -Math.PI * 0.5;
      sh.position.y = 0.014;
      wrap.add(sh);

      wrap.position.set(spec.x, 0.05, spec.z);
      wrap.rotation.y = spec.ry || 0;
      parentGrp.add(wrap);
      OpenWorld.parkedVehicles.push({ x: spec.x, z: spec.z, heading: spec.ry || 0 });
    });
  }

  function isWideCorridorRoadGroup(obj) {
    let foundWide = false;
    obj.traverse(m => {
      if (foundWide || !m.isMesh || !m.geometry || !m.geometry.parameters) return;
      const p = m.geometry.parameters;
      if ((p.width || 0) >= 18.0 || (p.depth || 0) >= 18.0) {
        foundWide = true;
      }
    });
    return foundWide;
  }

  function cloneShelterNode1To1(src, customSignMat, microNodes) {
    if (!src) return null;
    if (src.isLight || src.isCamera) return null;
    if (src.isMesh && src.material && src.material.transparent && src.material.opacity === 0) {
      return null;
    }

    let dst = null;
    let isMicro = false;

    if (src.isInstancedMesh) {
      dst = new THREE.InstancedMesh(src.geometry, src.material, src.count);
      dst.instanceMatrix.copy(src.instanceMatrix);
      dst.instanceMatrix.needsUpdate = true;
      if (src.instanceColor) {
        dst.instanceColor = src.instanceColor.clone();
        dst.instanceColor.needsUpdate = true;
      }
      dst.castShadow = false;
      dst.receiveShadow = src.receiveShadow;
      dst.frustumCulled = true;
      isMicro = true; // Ubin taktil stud kecil hanya perlu digambar saat jarak < 165 m
    } else if (src.isMesh) {
      let mat = src.material;
      let isSignBoard = false;
      if (customSignMat && src.geometry && src.geometry.type === 'PlaneGeometry') {
        const gp = src.geometry.parameters || {};
        if (Math.abs((gp.width || 0) - 4.54) < 0.08 && Math.abs((gp.height || 0) - 0.40) < 0.06) {
          mat = customSignMat;
          isSignBoard = true;
        }
      }
      dst = new THREE.Mesh(src.geometry, mat);
      if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere();
      const gRad = src.geometry.boundingSphere ? src.geometry.boundingSphere.radius : 1.0;
      const maxSc = Math.max(src.scale.x, src.scale.y, src.scale.z);
      const worldRad = gRad * maxSc;

      dst.castShadow = src.castShadow && worldRad > 0.65;
      dst.receiveShadow = src.receiveShadow;
      if (mat === src.material) {
        OpenWorld.clonedMaterialSyncPairs.push({ dst, src });
      }
      if (!isSignBoard && worldRad < 0.36) {
        isMicro = true; // Baut, mur, stop kontak kecil, konduit tipis, LED kecil diistirahatkan saat jarak > 165 m
      }
    } else if (src.isLineSegments) {
      dst = new THREE.LineSegments(src.geometry, src.material);
      isMicro = true;
    } else if (src.isLine) {
      dst = new THREE.Line(src.geometry, src.material);
      isMicro = true;
    } else if (src.isSprite) {
      dst = new THREE.Sprite(src.material);
      isMicro = true;
    } else {
      dst = new THREE.Group();
    }

    dst.name = src.name || '';
    dst.position.copy(src.position);
    dst.rotation.copy(src.rotation);
    dst.scale.copy(src.scale);
    dst.visible = src.visible;
    dst.renderOrder = src.renderOrder || 0;

    if (isMicro && microNodes) {
      microNodes.push({ node: dst, baseVis: src.visible });
    }

    for (let i = 0; i < src.children.length; i++) {
      const childClone = cloneShelterNode1To1(src.children[i], customSignMat, microNodes);
      if (childClone) dst.add(childClone);
    }
    return dst;
  }

  function updateSatelliteStationsAutoLod() {
    if (!OpenWorld.satelliteLodEntries.length) return;
    const cx = (typeof camera !== 'undefined' && camera) ? camera.position.x : 0;
    const cz = (typeof camera !== 'undefined' && camera) ? camera.position.z : 0;

    for (let i = 0; i < OpenWorld.satelliteLodEntries.length; i++) {
      const entry = OpenWorld.satelliteLodEntries[i];
      const d = Math.hypot(cx - entry.x, cz - entry.z);
      const wantFull = (entry.stationId === OpenWorld.activeStationId) || (d < 165.0);
      if (wantFull === entry.isFullDetail) continue;
      entry.isFullDetail = wantFull;

      for (let j = 0; j < entry.microNodes.length; j++) {
        const mn = entry.microNodes[j];
        mn.node.visible = wantFull ? mn.baseVis : false;
      }
      if (entry.circuitLblClone) {
        entry.circuitLblClone.visible = wantFull ? (typeof isXrayMode !== 'undefined' && !!isXrayMode) : false;
      }
    }
  }

  function buildSatelliteSolarStations(worldGrp) {
    if (typeof shelterGroup === 'undefined' || !shelterGroup) return;

    const stGrp = new THREE.Group();
    stGrp.name = 'owSatelliteStations1To1';

    const heroChildrenToClone = [];
    let wheelchairRoadZoneTemplate = null;

    const skipRefs = new Set([
      typeof roadGroup !== 'undefined' ? roadGroup : null,
      typeof energyParticlesGroup !== 'undefined' ? energyParticlesGroup : null,
      typeof dimensionsGroup !== 'undefined' ? dimensionsGroup : null,
      typeof passengersGroup !== 'undefined' ? passengersGroup : null,
    ].filter(Boolean));

    shelterGroup.children.forEach(ch => {
      if (!ch || skipRefs.has(ch)) return;
      if (ch.name === 'urbanEnvironmentGroup') return;

      const isCircuitLbl = (typeof circuitLabelsGroup !== 'undefined' && ch === circuitLabelsGroup);
      if (!ch.visible && !isCircuitLbl) return;

      if (isWideCorridorRoadGroup(ch)) {
        ch.traverse(m => {
          if (!wheelchairRoadZoneTemplate && m.isMesh && m.geometry && m.geometry.type === 'PlaneGeometry') {
            const p = m.geometry.parameters || {};
            if (Math.abs((p.width || 0) - 1.7) < 0.06 && Math.abs((p.height || 0) - 1.1) < 0.06) {
              wheelchairRoadZoneTemplate = m;
            }
          }
        });
        return;
      }

      heroChildrenToClone.push(ch);
    });

    const swTex = makeSidewalkPavingTexture();
    const swMat = new THREE.MeshStandardMaterial({ map: swTex, color: 0xd6dce2, roughness: 0.88 });
    const lotTex = makeUrbanBlockCompoundTexture();
    const plazaMat = new THREE.MeshStandardMaterial({ map: lotTex, color: 0xcbd5e1, roughness: 0.88 });
    const bayRedMat = new THREE.MeshStandardMaterial({ color: 0x881b1b, roughness: 0.80 });
    const bikeGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.78 });
    const inoxBikeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });
    const lineWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.60 });

    for (let i = 1; i < SOLAR_STATIONS.length; i++) {
      const st = SOLAR_STATIONS[i];
      const stationRoot = new THREE.Group();
      stationRoot.name = 'station1To1_' + st.id;
      stationRoot.position.set(st.x, 0, st.originZ);

      const signTex = makeExactDishubSignTexture(st);
      const customSignMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.28,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: signTex,
        emissiveIntensity: isNightMode ? 0.78 : 0.42,
      });
      OpenWorld.satelliteMeshes.push({ signMat: customSignMat });

      const microNodes = [];
      let circuitLblClone = null;

      heroChildrenToClone.forEach(srcChild => {
        const isCircuitLbl = (typeof circuitLabelsGroup !== 'undefined' && srcChild === circuitLabelsGroup);
        const cloned = cloneShelterNode1To1(srcChild, customSignMat, isCircuitLbl ? null : microNodes);
        if (!cloned) return;
        if (isCircuitLbl) {
          circuitLblClone = cloned;
          OpenWorld.clonedCircuitLabelGroups.push(cloned);
        }
        stationRoot.add(cloned);
      });

      if (wheelchairRoadZoneTemplate) {
        const zClone = new THREE.Mesh(wheelchairRoadZoneTemplate.geometry, wheelchairRoadZoneTemplate.material);
        zClone.position.copy(wheelchairRoadZoneTemplate.position);
        zClone.rotation.copy(wheelchairRoadZoneTemplate.rotation);
        zClone.receiveShadow = true;
        stationRoot.add(zClone);
        microNodes.push({ node: zClone, baseVis: true });
      }

      const bayMark = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.009, 2.50), bayRedMat);
      bayMark.position.set(0.0, 0.063, 3.35);
      bayMark.receiveShadow = true;
      stationRoot.add(bayMark);

      const leftBridge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.15, 3.40), swMat);
      leftBridge.position.set(-5.18, 0.055, -0.15);
      leftBridge.rotation.z = 0.08;
      leftBridge.receiveShadow = true;

      const rightLanding = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.036, 3.40), swMat);
      rightLanding.position.set(6.35, 0.018, -0.15);
      rightLanding.receiveShadow = true;

      const rightBridge = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.15, 3.40), swMat);
      rightBridge.position.set(7.65, 0.055, -0.15);
      rightBridge.rotation.z = -0.08;
      rightBridge.receiveShadow = true;

      // Pelataran plaza komuter belakang halte menyambung rapat ke blok kota (36 × 10 m)
      const rearPlaza = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.042, 10.2), plazaMat);
      rearPlaza.position.set(-1.0, 0.021, -7.0);
      rearPlaza.receiveShadow = true;

      const bikePad = new THREE.Mesh(new THREE.BoxGeometry(3.40, 0.025, 1.35), bikeGreenMat);
      bikePad.position.set(-7.60, 0.172, -1.10);
      bikePad.receiveShadow = true;
      stationRoot.add(leftBridge, rightLanding, rightBridge, rearPlaza, bikePad);

      for (let r = 0; r < 4; r++) {
        const rx = -8.80 + r * 0.80;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.020, 8, 16, Math.PI), inoxBikeMat);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(rx, 0.52, -1.10);
        const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.34, 8), inoxBikeMat);
        leg1.position.set(rx, 0.35, -1.42);
        const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.34, 8), inoxBikeMat);
        leg2.position.set(rx, 0.35, -0.78);
        stationRoot.add(arch, leg1, leg2);
        microNodes.push({ node: arch, baseVis: true }, { node: leg1, baseVis: true }, { node: leg2, baseVis: true });
      }

      if (st.parkedCar) {
        const pc = st.parkedCar;
        [-2.8, 2.8].forEach(lx => {
          const ln = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.012, 3.2), lineWhiteMat);
          ln.position.set(pc.dx + lx, 0.05, pc.dz);
          stationRoot.add(ln);
        });

        spawnAmbientParkedCar({
          file: pc.file,
          len: pc.len,
          x: st.x + pc.dx,
          z: st.originZ + pc.dz,
          ry: pc.ry || 0,
        }, stGrp);
      }

      OpenWorld.satelliteLodEntries.push({
        stationId: st.id,
        x: st.x,
        z: st.originZ,
        microNodes,
        circuitLblClone,
        isFullDetail: true,
      });

      stGrp.add(stationRoot);
    }

    worldGrp.add(stGrp);
    updateSatelliteStationsAutoLod();
  }

  // =========================================================================
  // 11. KONTROL KAMERA CEPAT 6 HALTE, PRESET RELATIF & MODE VISUAL GTA SA
  // =========================================================================
  let bannerTimer = null;
  let gtaBtnRef = null;
  let stationBtnRef = null;
  let stationPopoverEl = null;
  const baseCameraPresets = {};

  function showDistrictCallout(title, sub, kicker) {
    const el = document.getElementById('ow-district-banner');
    if (!el) return;
    el.querySelector('.ow-db-kicker').textContent = kicker || 'METROPOLITAN BANDUNG';
    el.querySelector('.ow-db-title').textContent = title;
    el.querySelector('.ow-db-sub').textContent = sub || '';
    el.classList.add('is-visible');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
  }

  function toggleGtaSaGraphics(forceVal) {
    const br = window.__refineBridge;
    if (!br) return;
    const next = typeof forceVal === 'boolean' ? forceVal : !OpenWorld.gtaSaMode;
    OpenWorld.gtaSaMode = next;
    br.solarSim.gtaSaMode = next;
    document.body.classList.toggle('ow-gta-sa', next);

    if (gtaBtnRef) {
      const lbl = gtaBtnRef.querySelector('#ow-gta-lbl');
      if (lbl) lbl.textContent = next ? 'GTA SA' : 'Natural';
      gtaBtnRef.classList.toggle('ow-gta-active-btn', next);
    }
    br.recomputeSolar();
    br.playUiBeep(next ? 520 : 660, 0.08, 0.05);
    if (typeof showToast === 'function') {
      showToast(next
        ? 'Nuansa Visual GTA San Andreas Aktif: Blok perkotaan RenderWare, pencahayaan Warm Golden Haze & starburst lampu jalan.'
        : 'Nuansa Visual Modern Natural Aktif: Pencahayaan atmosfer Bandung netral.');
    }
  }

  function applyStationMicroclimate(st) {
    const br = window.__refineBridge;
    OpenWorld.activeStationId = st.id;
    OpenWorld.activeDistrictId = st.districtId;
    window.__owFocusPos = { x: st.x, z: st.originZ };

    if (typeof dimensionsGroup !== 'undefined' && dimensionsGroup) {
      dimensionsGroup.position.set(st.x, 0, st.originZ);
    }
    if (typeof energyParticlesGroup !== 'undefined' && energyParticlesGroup) {
      energyParticlesGroup.position.set(st.x, 0, st.originZ);
    }
    if (typeof shelterCeilingLight !== 'undefined' && shelterCeilingLight) {
      shelterCeilingLight.position.set(st.x, 2.65, st.originZ);
    }
    if (typeof signPointLight !== 'undefined' && signPointLight) {
      signPointLight.position.set(st.x, 2.85, st.originZ + 1.45);
    }
    if (typeof panicPointLight !== 'undefined' && panicPointLight) {
      panicPointLight.position.set(st.x + 2.64, 1.45, st.originZ + 0.85);
    }

    updateSatelliteStationsAutoLod();

    if (br && br.solarSim) {
      br.solarSim.stationId = st.id;
      br.solarSim.stationName = st.name;
      br.solarSim.elevM = st.elevM;
      br.solarSim.tempOffsetC = st.tempOffsetC;
      br.solarSim.shadingFactor = st.shadingFactor;
      if (typeof updateShadingYield === 'function') {
        updateShadingYield(st.shadingFactor);
      }
      br.recomputeSolar();
    }
    renderStationListUi(true);
  }

  function focusWorldPoint(tx, tz, label, subLabel) {
    if (typeof targetCamPos !== 'undefined' && typeof targetLookAt !== 'undefined') {
      const destCamX = tx + 26, destCamY = 24, destCamZ = tz + 32;
      if (typeof camera !== 'undefined' && camera && typeof controls !== 'undefined' && controls) {
        const dist = Math.hypot(camera.position.x - destCamX, camera.position.z - destCamZ);
        if (dist > 140) {
          camera.position.set(tx + 54, 62, tz + 64);
          controls.target.set(tx, 4.0, tz);
        }
      }
      targetLookAt.set(tx, 3.0, tz);
      targetCamPos.set(destCamX, destCamY, destCamZ);
      cameraAnimating = true;
    }
    window.__owFocusPos = { x: tx, z: tz };
    const dist = getDistrictAt(tx, tz);
    OpenWorld.activeDistrictId = dist.id;
    updateSatelliteStationsAutoLod();
    if (window.__refineBridge) {
      window.__refineBridge.recomputeSolar();
      window.__refineBridge.playUiBeep(700, 0.07, 0.045);
    }
    showDistrictCallout(label || dist.name, subLabel || dist.sub, 'NAVIGASI KAMERA KOTA');
  }

  function focusSolarStation(stationId, silent) {
    const st = SOLAR_STATIONS.find(s => s.id === stationId) || SOLAR_STATIONS[0];
    const br = window.__refineBridge;

    if (typeof targetCamPos !== 'undefined' && typeof targetLookAt !== 'undefined') {
      const baseP = baseCameraPresets.perspective || { pos: new THREE.Vector3(5.6, 3.5, 6.0), target: new THREE.Vector3(0, 1.35, -0.22) };
      const destCamX = st.x + baseP.pos.x;
      const destCamY = baseP.pos.y;
      const destCamZ = st.originZ + baseP.pos.z;

      if (typeof camera !== 'undefined' && camera && typeof controls !== 'undefined' && controls) {
        const dist = Math.hypot(camera.position.x - destCamX, camera.position.z - destCamZ);
        if (dist > 110) {
          camera.position.set(st.x + 20, 28, st.originZ + 25);
          controls.target.set(st.x, 1.8, st.originZ);
        }
      }
      targetLookAt.set(st.x + baseP.target.x, baseP.target.y, st.originZ + baseP.target.z);
      targetCamPos.set(destCamX, destCamY, destCamZ);
      cameraAnimating = true;
    }

    applyStationMicroclimate(st);

    if (!silent) {
      if (br) br.playUiBeep(740, 0.07, 0.045);
      const dist = DISTRICTS[st.districtId] || DISTRICTS.campus;
      const pvW = br && br.solarSim ? Math.round(br.solarSim.pvWatts) : 0;
      showDistrictCallout(
        st.name,
        dist.name + ' • ' + st.elevM + ' mdpl • Shading ' + String(st.shadingFactor).replace('.', ',') + ' • Panen ' + pvW + ' W',
        st.code + ' • HALTE SURYA IDENTIK 1:1'
      );
      if (typeof showToast === 'function') {
        showToast(st.code + ' ' + st.name + ': ' + st.note);
      }
    }
  }

  function computeStationInstantWatts(st) {
    const br = window.__refineBridge;
    if (!br || !br.solarSim) return 0;
    const s = br.solarSim;
    if (s.elevDeg <= 0.5) return 0;
    const sinElev = Math.sin(THREE.MathUtils.degToRad(s.elevDeg));
    const am = 1.0 / (Math.max(0.02, sinElev) + 0.50572 * Math.pow(s.elevDeg + 6.07995, -1.6364));
    const altBoost = 1.0 + (st.elevM - 750) * 0.00008;
    const gBeam = 1120.0 * altBoost * Math.pow(0.76, Math.pow(am, 0.678));
    const gDiff = 132.0 * Math.sqrt(Math.max(0, sinElev));
    const wxBeam = s.weather === 'clear' ? 1.00 : (s.weather === 'cloudy' ? 0.34 : 0.06);
    const wxDiff = s.weather === 'clear' ? 1.00 : (s.weather === 'cloudy' ? 1.68 : 0.95);
    const tiltRad = THREE.MathUtils.degToRad(10.0);
    const shadeMul = (st.shadingFactor / 0.85) * 0.91;
    const gPoa = gBeam * wxBeam * s.cosTheta * shadeMul + gDiff * wxDiff * ((1 + Math.cos(tiltRad)) * 0.5);
    const dayCurve = Math.max(0, Math.sin(Math.PI * (s.hour - 5.5) / 14.5));
    const wxDrop = s.weather === 'clear' ? 0 : (s.weather === 'cloudy' ? -2.3 : -4.8);
    const tAmb = 19.6 + 7.6 * dayCurve + wxDrop + st.tempOffsetC;
    const tCell = tAmb + ((42.0 - 20.0) / 800.0) * gPoa;
    const tEff = Math.min(1.06, Math.max(0.74, 1.0 - 0.0038 * (tCell - 25.0)));
    return Math.round(Math.max(0, 1400.0 * (gPoa / 1000.0) * tEff * 0.96));
  }

  let lastStationUiAt = 0;
  function renderStationListUi(force) {
    // Daftar 6 halte dibangun ulang lewat innerHTML; recompute atmosfer dipanggil sangat sering
    // (slider jam, autoplay), jadi dibatasi ~150 ms sekali agar tidak membuat UI tersendat.
    const tNow = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!force && tNow - lastStationUiAt < 150) return;
    lastStationUiAt = tNow;
    const containers = [
      stationPopoverEl ? stationPopoverEl.querySelector('#ow-st-list-pop') : null,
      document.getElementById('ow-st-list-side'),
    ].filter(Boolean);

    if (stationBtnRef) {
      const cur = SOLAR_STATIONS.find(s => s.id === OpenWorld.activeStationId) || SOLAR_STATIONS[0];
      const lb = stationBtnRef.querySelector('#ow-st-hdr-lbl');
      if (lb) lb.textContent = cur.code;
    }

    containers.forEach(box => {
      box.innerHTML = SOLAR_STATIONS.map((st, idx) => {
        const active = st.id === OpenWorld.activeStationId;
        const w = computeStationInstantWatts(st);
        const dtStr = (st.tempOffsetC >= 0 ? '+' : '') + st.tempOffsetC.toFixed(1).replace('.', ',') + '°C';
        return (
          '<button type="button" data-stid="' + st.id + '" class="ow-st-item ' + (active ? 'is-active' : '') + '">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="text-xs font-semibold text-slate-900 truncate">[' + (idx + 1) + '] ' + st.code + ' · ' + st.name + '</span>' +
              '<span class="text-[11px] font-mono-tech font-bold text-blue-700 shrink-0">' + w.toLocaleString('id-ID') + ' W</span>' +
            '</div>' +
            '<div class="flex items-center justify-between text-[10px] font-mono-tech text-slate-500 mt-1">' +
              '<span>' + st.elevM + ' mdpl · ΔT ' + dtStr + '</span>' +
              '<span>Shading ' + st.shadingFactor.toFixed(2).replace('.', ',') + '</span>' +
            '</div>' +
          '</button>'
        );
      }).join('');
      box.querySelectorAll('.ow-st-item').forEach(btn => {
        btn.onclick = () => {
          focusSolarStation(btn.dataset.stid, false);
          if (stationPopoverEl) stationPopoverEl.hidden = true;
        };
      });
    });

    if (window.OpenWorldHud && typeof window.OpenWorldHud.refreshSideList === 'function') {
      window.OpenWorldHud.refreshSideList();
    }
  }

  function setupOpenWorldUi() {
    if (!document.getElementById('ow-gta-vignette')) {
      const vig = document.createElement('div');
      vig.id = 'ow-gta-vignette';
      document.body.appendChild(vig);
    }
    if (!document.getElementById('ow-district-banner')) {
      const db = document.createElement('div');
      db.id = 'ow-district-banner';
      db.innerHTML =
        '<div class="ow-db-kicker">METROPOLITAN BANDUNG • 2,4 × 2,4 KM</div>' +
        '<div class="ow-db-title">Kawasan Kampus Setiabudhi</div>' +
        '<div class="ow-db-sub">6 Stasiun Smart Solar BRT Identik 1:1</div>';
      document.body.appendChild(db);
    }

    stationPopoverEl = document.createElement('div');
    stationPopoverEl.id = 'ow-station-popover';
    stationPopoverEl.hidden = true;
    stationPopoverEl.innerHTML =
      '<div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200">' +
        '<div>' +
          '<div class="text-xs font-bold text-slate-900">Daftar Pindah Titik Halte [N]</div>' +
          '<div class="text-[10px] text-slate-500">Klik stasiun atau tekan angka [1] s.d. [6] di keyboard</div>' +
        '</div>' +
        '<button type="button" id="ow-pop-close" aria-label="Tutup" class="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center">' +
          '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        '</button>' +
      '</div>' +
      '<div id="ow-st-list-pop" class="space-y-1.5"></div>';
    document.body.appendChild(stationPopoverEl);
    stationPopoverEl.querySelector('#ow-pop-close').onclick = () => { stationPopoverEl.hidden = true; };

    const toggleStationsPopover = () => {
      const opening = stationPopoverEl.hidden;
      if (opening) {
        if (window.closeActiveDrawersExcept) window.closeActiveDrawersExcept('stations');
        renderStationListUi(true);
        stationPopoverEl.hidden = false;
      } else {
        stationPopoverEl.hidden = true;
      }
    };

    const bar = document.querySelector('header > div:last-child');
    if (bar) {
      const cls = 'rf-ctrl-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium transition';
      const catWorld = document.getElementById('hdr-cat-world');

      stationBtnRef = document.createElement('button');
      stationBtnRef.id = 'btn-ow-stations';
      stationBtnRef.className = cls + ' col-span-2';
      stationBtnRef.title = 'Daftar pindah cepat kamera ke 6 titik Halte Surya [N / 1-6]';
      stationBtnRef.innerHTML =
        '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
        '<span>Pindah Halte [N]: <b id="ow-st-hdr-lbl" class="font-mono-tech text-blue-700">BRT-01</b></span>';
      stationBtnRef.onclick = e => {
        e.stopPropagation();
        toggleStationsPopover();
      };
      (catWorld || bar).appendChild(stationBtnRef);

      gtaBtnRef = document.createElement('button');
      gtaBtnRef.id = 'btn-ow-gta';
      gtaBtnRef.className = cls + ' ow-gta-active-btn';
      gtaBtnRef.title = 'Ganti atmosfer pencahayaan GTA San Andreas / Modern Natural [Tombol V]';
      gtaBtnRef.innerHTML =
        '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z"/></svg>' +
        '<span>Nuansa: <b id="ow-gta-lbl">GTA SA</b></span>';
      gtaBtnRef.onclick = () => toggleGtaSaGraphics();
      (catWorld || bar).appendChild(gtaBtnRef);
    }

    const badge = document.getElementById('scale-badge');
    if (badge) {
      badge.textContent = 'Kota 2,4×2,4 km · 6 Halte 1:1';
    }

    const panelEnergy = document.getElementById('panel-energy');
    if (panelEnergy && !document.getElementById('ow-side-stations-card')) {
      const sc = document.createElement('div');
      sc.id = 'ow-side-stations-card';
      sc.className = 'rounded-[8px] bg-slate-50 border border-slate-200 p-3 space-y-2';
      sc.innerHTML =
        '<div class="flex items-center justify-between">' +
          '<span class="font-bold text-slate-900">Mikro-Iklim 6 Halte Identik (2,4 km)</span>' +
          '<span class="text-[10px] font-mono-tech font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">Live PV</span>' +
        '</div>' +
        '<p class="text-[11px] text-slate-600">Klik halte untuk memindahkan kamera &amp; membandingkan panen surya tiap distrik:</p>' +
        '<div id="ow-st-list-side" class="space-y-1.5"></div>';
      const firstCard = document.getElementById('solar-physics-card');
      if (firstCard && firstCard.nextSibling) {
        panelEnergy.insertBefore(sc, firstCard.nextSibling);
      } else {
        panelEnergy.appendChild(sc);
      }
    }

    if (typeof CAMERA_PRESETS !== 'undefined' && CAMERA_PRESETS) {
      Object.keys(CAMERA_PRESETS).forEach(k => {
        if (CAMERA_PRESETS[k] && CAMERA_PRESETS[k].pos && CAMERA_PRESETS[k].target) {
          baseCameraPresets[k] = {
            pos: CAMERA_PRESETS[k].pos.clone(),
            target: CAMERA_PRESETS[k].target.clone(),
          };
        }
      });
      CAMERA_PRESETS.stateAerial = {
        pos: new THREE.Vector3(-185, 225, 330),
        target: new THREE.Vector3(40, 0, -30),
      };
      baseCameraPresets.stateAerial = {
        pos: CAMERA_PRESETS.stateAerial.pos.clone(),
        target: CAMERA_PRESETS.stateAerial.target.clone(),
      };
    }

    const strip = document.querySelector('.preset-strip') || document.querySelector('footer > div:first-child');
    const cityBtn = strip ? strip.querySelector('.preset-btn[data-preset="city"]') : null;
    if (strip && !strip.querySelector('.preset-btn[data-preset="stateAerial"]')) {
      const airBtn = document.createElement('button');
      airBtn.dataset.preset = 'stateAerial';
      airBtn.className = 'preset-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition';
      airBtn.innerHTML =
        '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>' +
        '<span>Udara 2,4 km</span>';
      airBtn.onclick = function () {
        setCameraPreset('stateAerial', airBtn);
        showDistrictCallout('Metropolitan Bandung Raya', 'Bentang Kota 2,4 km × 2,4 km · 6 Halte PLTS Identik 1:1', 'TINJAUAN UDARA KOTA');
      };
      if (cityBtn) cityBtn.insertAdjacentElement('afterend', airBtn);
      else strip.appendChild(airBtn);
    }

    window.addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'v' || e.key === 'V') {
        toggleGtaSaGraphics();
      } else if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        toggleStationsPopover();
      } else if (e.key >= '1' && e.key <= '6' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const idx = parseInt(e.key, 10) - 1;
        if (SOLAR_STATIONS[idx]) focusSolarStation(SOLAR_STATIONS[idx].id, false);
      }
    });

    document.addEventListener('pointerdown', e => {
      if (stationPopoverEl && !stationPopoverEl.hidden) {
        if (!stationPopoverEl.contains(e.target) && (!stationBtnRef || !stationBtnRef.contains(e.target))) {
          stationPopoverEl.hidden = true;
        }
      }
    });

    if (typeof window.setCameraPreset === 'function' && !window.__owPresetWrapped) {
      window.__owPresetWrapped = true;
      const origPreset = window.setCameraPreset;
      window.setCameraPreset = function (name, btnEl) {
        const res = origPreset.call(this, name, btnEl);
        if (name !== 'stateAerial' && baseCameraPresets[name]) {
          const st = SOLAR_STATIONS.find(s => s.id === OpenWorld.activeStationId) || SOLAR_STATIONS[0];
          const bp = baseCameraPresets[name];
          const destX = st.x + bp.pos.x;
          const destY = bp.pos.y;
          const destZ = st.originZ + bp.pos.z;
          if (typeof camera !== 'undefined' && camera && typeof controls !== 'undefined' && controls) {
            if (Math.hypot(camera.position.x - destX, camera.position.z - destZ) > 120) {
              camera.position.set(st.x + 22, 30, st.originZ + 26);
              controls.target.set(st.x, 1.8, st.originZ);
            }
          }
          targetCamPos.set(destX, destY, destZ);
          targetLookAt.set(st.x + bp.target.x, bp.target.y, st.originZ + bp.target.z);
          cameraAnimating = true;
        }
        return res;
      };
    }

    if (typeof window.updateHotspotsPosition === 'function' && !window.__owHotspotsWrapped) {
      window.__owHotspotsWrapped = true;
      const tmpAnchor = new THREE.Vector3();
      window.updateHotspotsPosition = function (cam) {
        const layer = document.getElementById('hotspots-layer');
        if (!layer) return;
        if (!showHotspots || !cam) {
          layer.style.display = 'none';
          return;
        }
        const st = SOLAR_STATIONS.find(s => s.id === OpenWorld.activeStationId) || SOLAR_STATIONS[0];
        const distToSt = Math.hypot(cam.position.x - st.x, cam.position.y - 1.6, cam.position.z - st.originZ);
        if (distToSt > 42.0) {
          layer.style.display = 'none';
          return;
        }
        layer.style.display = 'block';
        layer.style.visibility = 'visible';
        const widthHalf = window.innerWidth * 0.5;
        const heightHalf = window.innerHeight * 0.5;

        COMPONENTS_DATA.forEach(comp => {
          const pin = document.getElementById('pin-' + comp.id);
          if (!pin) return;
          tmpAnchor.set(st.x + comp.anchor.x, comp.anchor.y, st.originZ + comp.anchor.z).project(cam);
          if (tmpAnchor.z > 1) {
            pin.style.opacity = '0';
            pin.style.pointerEvents = 'none';
            return;
          }
          pin.style.left = (tmpAnchor.x * widthHalf + widthHalf) + 'px';
          pin.style.top  = (-(tmpAnchor.y * heightHalf) + heightHalf) + 'px';
          pin.style.opacity = '1';
          pin.style.pointerEvents = 'auto';
          if (activeComponentId === comp.id) {
            pin.style.borderColor = comp.color;
            pin.style.boxShadow   = '0 0 16px ' + comp.color + '80';
          } else {
            pin.style.borderColor = 'rgba(100,116,139,0.75)';
            pin.style.boxShadow   = '';
          }
        });
      };
    }

    if (typeof window.selectComponent === 'function' && !window.__owSelectWrapped) {
      window.__owSelectWrapped = true;
      const origSelect = window.selectComponent;
      window.selectComponent = function (id) {
        const res = origSelect.call(this, id);
        const st = SOLAR_STATIONS.find(s => s.id === OpenWorld.activeStationId) || SOLAR_STATIONS[0];
        const comp = COMPONENTS_DATA.find(c => c.id === id || c.aliasId === id);
        if (comp && typeof targetCamPos !== 'undefined' && typeof targetLookAt !== 'undefined') {
          const destX = st.x + comp.camPos.x;
          const destY = comp.camPos.y;
          const destZ = st.originZ + comp.camPos.z;
          if (typeof camera !== 'undefined' && camera && typeof controls !== 'undefined' && controls) {
            if (Math.hypot(camera.position.x - destX, camera.position.z - destZ) > 110) {
              camera.position.set(st.x + 18, 24, st.originZ + 22);
              controls.target.set(st.x, 1.8, st.originZ);
            }
          }
          targetCamPos.set(destX, destY, destZ);
          targetLookAt.set(st.x + comp.camTarget.x, comp.camTarget.y, st.originZ + comp.camTarget.z);
          cameraAnimating = true;
        }
        return res;
      };
    }

    ['triggerChargingDemo', 'triggerCctvDemo', 'triggerPanicDemo'].forEach(fnName => {
      if (typeof window[fnName] === 'function' && !window['__owWrap_' + fnName]) {
        window['__owWrap_' + fnName] = true;
        const origFn = window[fnName];
        window[fnName] = function () {
          if (OpenWorld.activeStationId !== 'halte-upi') {
            applyStationMicroclimate(SOLAR_STATIONS[0]);
          }
          return origFn.apply(this, arguments);
        };
      }
    });

    if (typeof window.toggleXrayMode === 'function' && !window.__owXrayWrapped) {
      window.__owXrayWrapped = true;
      const origXray = window.toggleXrayMode;
      window.toggleXrayMode = function () {
        const r = origXray.apply(this, arguments);
        OpenWorld.satelliteLodEntries.forEach(entry => {
          if (entry.circuitLblClone) {
            entry.circuitLblClone.visible = entry.isFullDetail ? !!isXrayMode : false;
          }
        });
        for (let i = 0; i < OpenWorld.clonedMaterialSyncPairs.length; i++) {
          const pair = OpenWorld.clonedMaterialSyncPairs[i];
          pair.dst.material = pair.src.material;
        }
        return r;
      };
    }

    renderStationListUi();
  }

  // =========================================================================
  // 12. SINKRONISASI ATMOSFER, PENCAHAYAAN GTA SA & AUTO-LOD TICK
  // =========================================================================
  OpenWorld.onAtmosphereChange = function (solarSim, night) {
    const glow = Math.max(night ? 1.0 : 0.0, solarSim.duskGlow || 0.0);
    const gtaBoost = solarSim.gtaSaMode ? 1.22 : 1.0;

    OpenWorld.emissiveWindowMats.forEach(item => {
      item.mat.emissiveIntensity = (item.day + (item.night - item.day) * glow) * gtaBoost;
    });
    if (OpenWorld.coronaMat) {
      OpenWorld.coronaMat.opacity = glow > 0.12 ? Math.min(1.0, glow * (solarSim.gtaSaMode ? 1.05 : 0.85)) : 0.0;
      OpenWorld.coronaMat.size = solarSim.gtaSaMode ? 8.2 : 6.0;
      OpenWorld.coronaMat.color.setHex(solarSim.gtaSaMode ? 0xffb74d : 0xffd166);
    }
    if (OpenWorld.beaconMat) {
      OpenWorld.beaconMat.opacity = night ? 0.95 : 0.22;
    }
    if (OpenWorld.asphaltMats && OpenWorld.asphaltMats.length) {
      const rain = solarSim.weather === 'rain';
      const rVal = rain ? 0.26 : (solarSim.gtaSaMode ? 0.78 : 0.85);
      const mVal = rain ? 0.16 : 0.04;
      OpenWorld.asphaltMats.forEach(mat => {
        mat.roughness = rVal;
        mat.metalness = mVal;
      });
    }
    OpenWorld.satelliteMeshes.forEach(sm => {
      if (sm.signMat) sm.signMat.emissiveIntensity = night ? 0.82 : 0.42;
    });
    renderStationListUi();
  };

  OpenWorld.toggleGtaSaGraphics = toggleGtaSaGraphics;
  OpenWorld.focusSolarStation = focusSolarStation;
  OpenWorld.focusWorldPoint = focusWorldPoint;
  OpenWorld.showDistrictCallout = showDistrictCallout;
  OpenWorld.computeStationInstantWatts = computeStationInstantWatts;

  // =========================================================================
  // 13. INISIALISASI UTAMA OPEN-WORLD 3D
  // =========================================================================
  function configureFreeCityOrbitControls() {
    if (typeof controls !== 'undefined' && controls) {
      controls.maxDistance = 820;
      controls.minDistance = 1.1;
      controls.panSpeed = 1.35;
      controls.screenSpacePanning = false;
      controls.maxPolarAngle = Math.PI * 0.492;
    }
    if (typeof camera !== 'undefined' && camera) {
      camera.near = 0.25;
      camera.far = 3200;
      camera.updateProjectionMatrix();
    }
  }

  // =========================================================================
  // 11b. PENYATUAN PERMUKAAN KORIDOR UTAMA (X = ±58 m) DENGAN KOTA TERBUKA
  //      Aspal, trotoar, kanstin & pelataran blok memakai tekstur/warna identik -> 0% seam visual
  // =========================================================================
  function syncHeroSurfaceSeams() {
    const bridge = window.__refineBridge;
    const refs = bridge && bridge.getHeroSurfaceRefs ? bridge.getHeroSurfaceRefs() : null;
    if (!refs) return;
    const tiling = OpenWorld.surfaceTiling || { roadU: 9.0, roadV: 6.2, walkU: 2.4, walkV: 2.4, blockU: 8.0, blockV: 8.0 };

    const cloneTiled = (srcMat, ru, rv, forceWhite) => {
      if (!srcMat) return null;
      const m = srcMat.clone();
      if (srcMat.map) {
        m.map = srcMat.map.clone();
        m.map.needsUpdate = true;
        m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
        m.map.repeat.set(Math.max(1, ru), Math.max(1, rv));
        m.map.offset.set(0, 0);
      }
      if (forceWhite) m.color.setHex(0xffffff);
      m.needsUpdate = true;
      return m;
    };

    const asphaltSrcH = OpenWorld.asphaltMats[0];
    const asphaltSrcV = OpenWorld.asphaltMats[1] || asphaltSrcH;
    const walkSrc = OpenWorld.sidewalkMats && OpenWorld.sidewalkMats[0];
    const blockSrc = OpenWorld.compoundMat;

    const paintAsphalt = (targetMat, srcMat, ru, rv) => {
      if (!targetMat || !srcMat) return;
      const nm = cloneTiled(srcMat, ru, rv, false);
      if (!nm) return;
      targetMat.map = nm.map;
      targetMat.color.copy(srcMat.color);
      targetMat.roughness = srcMat.roughness;
      targetMat.metalness = srcMat.metalness;
      targetMat.needsUpdate = true;
    };

    // 1) Aspal jalan utama 116 m (arah X) & 2 cabang simpang (arah Z) -> tekstur gritty asphalt kota
    //    yang sama, dengan orientasi serat ban mengikuti sumbu jalan masing-masing.
    if (refs.asphaltMats && refs.asphaltMats.length) {
      paintAsphalt(refs.asphaltMats[0], asphaltSrcH, 116.0 / tiling.roadU, 12.55 / tiling.roadV);
      paintAsphalt(refs.asphaltMats[1], asphaltSrcV, 6.80 / tiling.roadV, 47.0 / tiling.roadU);
    }

    // 2) Trotoar -> paving beton kota skala ubin 2,4 m (identik dengan trotoar open-world)
    if (walkSrc && refs.sidewalkMeshes) {
      refs.sidewalkMeshes.forEach(e => {
        if (!e || !e.mesh) return;
        const nm = cloneTiled(walkSrc, (e.w || 4) / tiling.walkU, (e.d || 3.6) / tiling.walkV, false);
        if (nm) e.mesh.material = nm;
      });
    }

    // 3) Pelataran blok kota -> beton pracetak tanpa checkerboard, warna & tekstur sama persis
    if (blockSrc && refs.compoundMeshes) {
      refs.compoundMeshes.forEach(e => {
        if (!e || !e.mesh) return;
        const nm = cloneTiled(blockSrc, (e.w || 30) / tiling.blockU, (e.d || 40) / tiling.blockV, true);
        if (nm) e.mesh.material = nm;
      });
    }

    // 4) Kanstin -> material beton terang yang identik
    if (OpenWorld.kerbMat && refs.kerbMeshes) {
      refs.kerbMeshes.forEach(e => {
        if (e && e.mesh) e.mesh.material = OpenWorld.kerbMat;
      });
    }
  }

  function initOpenWorldStage1() {
    if (typeof scene === 'undefined' || !scene || !window.__refineBridge || typeof shelterGroup === 'undefined' || !shelterGroup) {
      setTimeout(initOpenWorldStage1, 60);
      return;
    }
    if (OpenWorld.worldGroup) return;

    configureFreeCityOrbitControls();
    applyWorldGroundTexture();

    const worldGrp = new THREE.Group();
    worldGrp.name = 'openWorldRoot';
    OpenWorld.worldGroup = worldGrp;
    scene.add(worldGrp);

    buildRoadAndUrbanBlockNetwork(worldGrp);
    buildCityDistrictsAndInstancing(worldGrp);
    buildMountainsAndLandmarks(worldGrp);
    buildSatelliteSolarStations(worldGrp);
    syncHeroSurfaceSeams();
    setupOpenWorldUi();

    document.body.classList.add('ow-gta-sa');
    window.__refineBridge.solarSim.gtaSaMode = true;
    window.__refineBridge.recomputeSolar();
    OpenWorld.onAtmosphereChange(window.__refineBridge.solarSim, !!isNightMode);

    let distCheckAcc = 0, beaconPulseAcc = 0, lodCheckAcc = 0;
    let lastShadowX = 0, lastShadowZ = 0;

    window.__refineBridge.registerTick((dt, t) => {
      if (typeof controls !== 'undefined' && controls && controls.target) {
        if (controls.target.y < 0.15) controls.target.y = 0.15;
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -1180, 1180);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -1180, 1180);
        window.__owFocusPos = { x: controls.target.x, z: controls.target.z };

        if (Math.hypot(controls.target.x - lastShadowX, controls.target.z - lastShadowZ) > 18.0) {
          lastShadowX = controls.target.x;
          lastShadowZ = controls.target.z;
          window.__refineBridge.recomputeSolar();
        }
      }

      lodCheckAcc += dt;
      if (lodCheckAcc > 0.25) {
        lodCheckAcc = 0;
        updateSatelliteStationsAutoLod();
      }

      beaconPulseAcc += dt;
      if (OpenWorld.beaconMat && beaconPulseAcc > 0.08) {
        beaconPulseAcc = 0;
        const pulse = 0.55 + 0.45 * Math.sin(t * 4.2);
        OpenWorld.beaconMat.opacity = (isNightMode ? 0.95 : 0.25) * pulse;
      }

      distCheckAcc += dt;
      if (distCheckAcc > 0.50 && typeof controls !== 'undefined' && controls) {
        distCheckAcc = 0;
        const fx = controls.target.x, fz = controls.target.z;
        const d = getDistrictAt(fx, fz);
        if (d.id !== OpenWorld.activeDistrictId) {
          OpenWorld.activeDistrictId = d.id;
          showDistrictCallout(d.name, d.sub, 'KAWASAN METROPOLITAN BANDUNG');
        }
      }
    });
  }

  if (document.readyState === 'complete') {
    setTimeout(initOpenWorldStage1, 80);
  } else {
    window.addEventListener('load', () => setTimeout(initOpenWorldStage1, 80));
  }
})();
