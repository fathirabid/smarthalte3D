/**
 * refine.js — patch non-destruktif untuk model.js (Three.js r128)
 * MUAT PALING AKHIR di index.html (setelah main.js):
 *   <script src="js/refine.js"></script>
 * Isi: dimensi gaya gambar teknik, papan nama menempel atap, ubin taktil,
 * konduit kabel realistis, lampu LED menyinari lantai, grid lantai dibuang,
 * koreksi ramp Permen PUPR 14/2017, serta kerucut FOV CCTV hanya saat demo.
 */

// ---------- 1. Badge & anotasi dimensi (menimpa fungsi di model.js) ----------
function createDimensionBadge(text, sub, accent) {
  accent = accent || '#38bdf8';
  const c = document.createElement('canvas');
  c.width = 768; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,14,22,0.94)';
  g.beginPath(); g.roundRect(6, 6, 756, 180, 14); g.fill();
  g.fillStyle = accent; g.fillRect(6, 6, 10, 180);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '700 64px "JetBrains Mono", monospace';
  g.fillText(text, 40, 70);
  g.fillStyle = '#9aa7b8'; g.font = '500 33px "Space Grotesk", sans-serif';
  g.fillText(sub, 40, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.30, 1);
  s.renderOrder = 10;
  return s;
}

function buildDimensionAnnotations() {
  dimensionsGroup = new THREE.Group();
  dimensionsGroup.name = 'dimensionsGroup';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // a,b = titik ukur; ext = geser garis dimensi; sub = keterangan
  function dim(a, b, ext, hex, text, sub, labelOff) {
    const A = a.clone().add(ext), B = b.clone().add(ext);
    const dir = B.clone().sub(A).normalize();
    const n = ext.clone().normalize();
    const tick = dir.clone().add(n).multiplyScalar(0.07);   // tanda miring 45°
    const over = n.clone().multiplyScalar(0.06);            // garis bantu melewati garis dimensi
    const pts = [a, A.clone().add(over), b, B.clone().add(over), A, B,
      A.clone().sub(tick), A.clone().add(tick), B.clone().sub(tick), B.clone().add(tick)];
    const lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: hex, depthTest: false, transparent: true, opacity: 0.9 })
    );
    lines.renderOrder = 9;
    dimensionsGroup.add(lines);
    const badge = createDimensionBadge(text, sub, '#' + hex.toString(16).padStart(6, '0'));
    badge.position.copy(A.clone().lerp(B, 0.5).add(labelOff));
    dimensionsGroup.add(badge);
  }

  dim(V(-2.94, 3.20, 1.40), V(2.94, 3.20, 1.40), V(0, 0.55, 0), 0x38bdf8,
    'PANJANG 6,00 m', 'Struktur halte · peron 7,60 m', V(0, 0.26, 0));
  dim(V(-2.97, 3.25, -1.33), V(-2.97, 3.25, 1.33), V(-0.5, 0, 0), 0x38bdf8,
    'LEBAR 2,65 m', 'Atap PLTS · peron 3,40 m', V(-0.1, 0.26, 0));
  dim(V(-2.95, 0.0, -1.45), V(-2.95, 3.10, -1.45), V(-0.5, 0, 0), 0xc4b5fd,
    'TINGGI 3,10 m', 'Puncak kanopi · clearance 2,55 m', V(-0.75, 0, 0));
  dim(V(4.70, 0.25, -0.75), V(4.70, 0.25, 0.85), V(0, 0.9, 0), 0xfacc15,
    'RAMP 1,60 m', 'Lebar bersih · kemiringan 1:12', V(0, 0.26, 0));

  shelterGroup.add(dimensionsGroup);
}

// ---------- 2. Hook: jalankan perbaikan setelah model dibangun ----------
(function () {
  const _build = buildBusStopModel;
  buildBusStopModel = function (sc) { _build(sc); refineModel(sc); };
})();

function refineModel(sc) {
  const T = -THREE.MathUtils.degToRad(8.5); // kemiringan atap (sama dgn model.js)

  // A. Buang GridHelper (kesan "AI"), ganti bidang tanah polos berukuran luas (radius 95 m)
  sc.children.filter(o => o.type === 'GridHelper').forEach(o => sc.remove(o));
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(95, 64),
    new THREE.MeshStandardMaterial({ color: 0x1a202b, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01; ground.receiveShadow = true;
  sc.add(ground);

  // B. Papan nama: pindahkan ke dalam roofGroup, menempel di muka fascia depan
  const roof = shelterGroup.children.find(o => o.isGroup &&
    Math.abs(o.rotation.x - T) < 1e-3 && Math.abs(o.position.y - 2.88) < 1e-3);
  const sign = shelterGroup.children.find(o => o.isGroup &&
    Math.abs(o.position.y - 3.25) < 1e-3 && Math.abs(o.position.z - 1.2) < 1e-3);
  if (roof && sign) {
    sign.children.filter(c => c.geometry && c.geometry.parameters &&
      c.geometry.parameters.height === 0.18).forEach(c => sign.remove(c)); // tiang melayang
    shelterGroup.remove(sign);
    roof.add(sign);
    sign.position.set(0, 0, 1.425); // tepat di depan fascia (z fascia 1,33 + tebal)
    sign.rotation.x = -T;           // batalkan kemiringan agar papan tetap tegak
  }

  // C. Ubin taktil: satu warna kuning, kubah & bilah sesuai standar IATSS/JIS (±5 mm)
  shelterGroup.traverse(o => {
    if (!o.isInstancedMesh) return;
    const p = o.geometry.parameters || {};
    if (o.geometry.type === 'CylinderGeometry') { o.geometry.dispose(); o.geometry = new THREE.CylinderGeometry(0.0065, 0.012, 0.005, 16); }
    if (p.width === 0.246) { o.geometry.dispose(); o.geometry = new THREE.BoxGeometry(0.246, 0.005, 0.027); }
    if (o.material.color && o.material.color.getHex() !== 0x475569) {
      const oldMat = o.material;
      o.material = oldMat.clone();
      o.material.color.setHex(0xf2c200);
      o.material.roughness = 0.55;
    }
  });

  // D. Kabel: konduit galvanis abu-abu + pita warna penanda sirkuit
  wiringGroup.traverse(o => {
    if (o.geometry && o.geometry.type === 'TubeGeometry') {
      if (o.material) o.material.dispose();
      o.material = new THREE.MeshStandardMaterial({ color: 0x8f98a3, roughness: 0.5, metalness: 0.8 });
    }
  });
  const seen = new Set(), up = new THREE.Vector3(0, 1, 0);
  energyParticles.forEach(p => {
    if (seen.has(p.curve)) return;
    seen.add(p.curve);
    const col = p.mesh.material.color.getHex(), L = p.curve.getLength();
    for (let d = 0.35; d < L; d += 0.9) {
      const t = d / L;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0135, 0.0135, 0.022, 10),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
      );
      band.position.copy(p.curve.getPointAt(t));
      band.quaternion.setFromUnitVectors(up, p.curve.getTangentAt(t));
      wiringGroup.add(band);
    }
  });
  // Partikel energi hanya tampil di mode X-Ray
  energyParticlesGroup.visible = false;
  if (typeof toggleXrayMode === 'function') {
    const _tx = toggleXrayMode;
    toggleXrayMode = function () {
      _tx.apply(this, arguments);
      energyParticlesGroup.visible = circuitLabelsGroup.visible;
    };
  }

  // E. LED plafon benar-benar menerangi lantai (malam), redup di siang hari
  const spots = [-1.375, 1.375].map(x => {
    const s = new THREE.SpotLight(0xfff1c2, 0, 5.5, Math.PI / 3.2, 0.7, 1.6);
    s.position.set(x, 2.66, -0.07);
    s.target.position.set(x, 0.18, 0.0);
    sc.add(s, s.target);
    return s;
  });
  const _env = applyEnvironmentLighting;
  applyEnvironmentLighting = function () {
    _env();
    spots.forEach(s => { s.intensity = isNightMode ? 4.0 : 0.2; });
  };

  // F. Koreksi aksesibilitas ramp (Permen PUPR 14/2017 — 1:12, kanstin >= 10 cm, handrail 65–80 cm)
  const isBox = (m, w, h, d) => m.geometry.type === 'BoxGeometry' &&
    m.geometry.parameters.width === w && m.geometry.parameters.height === h && m.geometry.parameters.depth === d;
  const isCyl = (m, r, h) => m.geometry.type === 'CylinderGeometry' &&
    m.geometry.parameters.radiusTop === r && m.geometry.parameters.height === h;

  const SURF = 0.1111, UP = SURF + 0.76, LOW = SURF + 0.64;
  const railUpY = x => UP + (4.63 - x) / 12;
  shelterGroup.traverse(m => {
    if (!m.isMesh || !m.geometry) return;
    if (isBox(m, 1.82, 0.14, 1.60)) m.position.y = 0.035;                 // slab rata dengan peron
    else if (isBox(m, 1.84, 0.09, 0.07)) {                                 // kanstin 6,5 cm -> 10,5 cm
      m.geometry.dispose();
      m.geometry = new THREE.BoxGeometry(1.84, 0.13, 0.07); m.position.y = 0.145;
    }
    else if (isBox(m, 1.82, 0.012, 0.05)) m.position.y = 0.216;            // garis kuning di atas kanstin
    else if (isCyl(m, 0.022, 2.04)) m.position.y = m.position.y > 0.9 ? UP : LOW; // 2 lapis pegangan rambat
    else if (isCyl(m, 0.021, 0.88)) {                                      // tiang berhenti di garis pegangan atas
      const base = m.position.y - 0.44, h = railUpY(m.position.x) - base;
      m.geometry.dispose();
      m.geometry = new THREE.CylinderGeometry(0.021, 0.021, h, 14);
      m.position.y = base + h / 2;
    }
    else if (m.geometry.type === 'TorusGeometry' && m.geometry.parameters.radius === 0.11) {
      m.geometry.dispose();
      m.geometry = new THREE.TorusGeometry(0.06, 0.02, 10, 16, Math.PI);   // sambung 2 rel di ujung ramp
      m.position.y = m.position.x < 4 ? 0.896 : 0.726;
    }
    else if (isBox(m, 0.14, 0.008, 0.045)) m.position.y = 0.965;           // pelat Braille di atas pegangan
  });

  // G. Kerucut FOV CCTV hanya tampil saat demo CCTV 4K dijalankan
  if (typeof cctvFovGroup !== 'undefined' && cctvFovGroup) {
    cctvFovGroup.visible = false;
    if (typeof triggerCctvDemo === 'function') {
      const _cctv = triggerCctvDemo;
      let fovTimer = null;
      triggerCctvDemo = function () {
        _cctv.apply(this, arguments);
        cctvFovGroup.visible = true;
        clearTimeout(fovTimer);
        fovTimer = setTimeout(() => { cctvFovGroup.visible = false; }, 5000);
      };
    }
  }
}
