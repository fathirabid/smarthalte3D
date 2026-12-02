/**
 * textures.js — Tekstur prosedural (Canvas 2D) untuk Halte Surya UPI
 * Kelompok 3 · Fisika 5C · MSTR
 *
 * Catatan revisi 3:
 *  - Semua ikon (bus, kursi roda, petir, segitiga peringatan) digambar manual dengan path,
 *    tidak lagi memakai emoji — emoji ter-render beda-beda tiap OS dan membuat tampilan
 *    terasa "hasil generate".
 *  - Variasi warna/noda memakai RNG ber-seed (makeRng) supaya ketidaksempurnaannya
 *    konsisten setiap kali halaman dibuka (tidak berubah acak tiap reload).
 */

/* ================================================================== */
/* 0. UTILITAS                                                         */
/* ================================================================== */
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, { repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  return t;
}

/** Bintik/butiran halus untuk kesan material asli (beton, aspal, cat). */
function sprinkleNoise(ctx, w, h, count, rng, palette, maxSize = 2.2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    const s = 0.6 + rng() * maxSize;
    ctx.fillRect(rng() * w, rng() * h, s, s);
  }
}

/* ---------- Ikon vektor (digambar tangan, bukan emoji) ---------- */
function drawWheelchairIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.fillStyle = color; ctx.strokeStyle = color;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(40, 13, 10, 0, Math.PI * 2); ctx.fill();          // kepala
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(38, 29); ctx.lineTo(42, 58); ctx.lineTo(68, 58); ctx.lineTo(79, 86); ctx.stroke(); // badan-kaki
  ctx.beginPath(); ctx.moveTo(40, 41); ctx.lineTo(62, 41); ctx.stroke();    // lengan
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(40, 67, 25, Math.PI * 0.08, Math.PI * 1.52); ctx.stroke(); // roda
  ctx.restore();
}

function drawBusIcon(ctx, x, y, w, color, bg) {
  const h = w * 0.62;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, w, h * 0.82, w * 0.08); ctx.fill();
  ctx.fillStyle = bg;
  const winY = y + h * 0.12, winH = h * 0.30;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.roundRect(x + w * (0.07 + i * 0.25), winY, w * 0.21, winH, w * 0.025); ctx.fill();
  }
  ctx.beginPath(); ctx.roundRect(x + w * 0.80, winY, w * 0.13, h * 0.50, w * 0.02); ctx.fill(); // pintu
  [0.24, 0.76].forEach(f => {
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x + w * f, y + h * 0.82, w * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + w * f, y + h * 0.82, w * 0.075, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

function drawBoltIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s / 100, s / 100);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(12, -50); ctx.lineTo(-28, 8); ctx.lineTo(-2, 8); ctx.lineTo(-14, 50);
  ctx.lineTo(28, -10); ctx.lineTo(2, -10); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawWarningTriangle(ctx, cx, cy, s, fill = '#f5c400', stroke = '#111827', glyph = '!') {
  ctx.save();
  ctx.translate(cx, cy);
  const r = s / 2;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 1.0, r * 0.78); ctx.lineTo(-r * 1.0, r * 0.78); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = s * 0.07; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke();
  if (glyph === 'bolt') drawBoltIcon(ctx, 0, r * 0.18, s * 0.55, stroke);
  else {
    ctx.fillStyle = stroke; ctx.font = `900 ${s * 0.55}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, r * 0.22);
  }
  ctx.restore();
}

function drawSunIcon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPseudoQR(ctx, x, y, size, seed) {
  const rng = makeRng(seed);
  const n = 25, cell = size / n;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x - cell, y - cell, size + 2 * cell, size + 2 * cell);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (rng() > 0.52) ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
  [[0, 0], [n - 7, 0], [0, n - 7]].forEach(([cx, cy]) => {
    ctx.fillStyle = '#111'; ctx.fillRect(x + cx * cell, y + cy * cell, 7 * cell, 7 * cell);
    ctx.fillStyle = '#fff'; ctx.fillRect(x + (cx + 1) * cell, y + (cy + 1) * cell, 5 * cell, 5 * cell);
    ctx.fillStyle = '#111'; ctx.fillRect(x + (cx + 2) * cell, y + (cy + 2) * cell, 3 * cell, 3 * cell);
  });
}

/* ================================================================== */
/* 1. PANEL SURYA (1 modul 0,97 × 1,70 m, 60 sel half-cut)             */
/* ================================================================== */
function createSolarCellTexture() {
  const [cv, ctx] = newCanvas(388, 680);
  ctx.fillStyle = '#10151d'; ctx.fillRect(0, 0, cv.width, cv.height);
  const cols = 6, rows = 20, pad = 8, gap = 3;
  const cw = (cv.width - pad * 2 - gap * (cols - 1)) / cols;
  const midGap = 10;
  const ch = (cv.height - pad * 2 - gap * (rows - 2) - midGap) / rows;
  const rng = makeRng(77);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * (cw + gap);
      const y = pad + r * (ch + gap) + (r >= rows / 2 ? midGap - gap : 0);
      const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
      const tint = 18 + Math.floor(rng() * 8);
      g.addColorStop(0, `rgb(${tint - 6},${tint + 4},${tint + 22})`);
      g.addColorStop(1, `rgb(${tint - 10},${tint - 2},${tint + 12})`);
      ctx.fillStyle = g; ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = 'rgba(190,200,215,0.35)'; ctx.lineWidth = 0.7;
      for (let b = 1; b <= 4; b++) {               // busbar
        const bx = x + (cw / 5) * b;
        ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(bx, y + ch); ctx.stroke();
      }
    }
  }
  // pantulan langit tipis
  const sheen = ctx.createLinearGradient(0, 0, cv.width, cv.height);
  sheen.addColorStop(0, 'rgba(120,170,230,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(120,170,230,0.06)');
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, cv.width, cv.height);
  return toTexture(cv);
}

/* ================================================================== */
/* 2. PAPAN NAMA FASAD (4,60 × 0,40 m)                                 */
/* ================================================================== */
function createSignboardTexture() {
  const [cv, ctx] = newCanvas(2048, 178);
  const W = cv.width, H = cv.height;
  ctx.fillStyle = '#0f2747'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, H - 12, W, 12);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(28, 22, 124, 124, 18); ctx.fill();
  drawBusIcon(ctx, 44, 52, 92, '#0f2747', '#ffffff');

  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff'; ctx.font = '800 78px "Space Grotesk", sans-serif';
  ctx.fillText('HALTE Alun-Alun Bandung', 186, 98);
  ctx.fillStyle = '#b9cbe4'; ctx.font = '500 30px "Space Grotesk", sans-serif';
  ctx.fillText('Jl. Dr. Setiabudhi  ·  Universitas Pendidikan Indonesia', 190, 142);

  // chip koridor yang berhenti di halte ini
  const chips = [['K4', '#0891b2'], ['K5', '#7c3aed'], ['K1', '#dc2626'], ['TMB K2', '#db2777']];
  let x = 1190;
  ctx.font = '800 34px "Space Grotesk", sans-serif';
  chips.forEach(([t, col]) => {
    const w = ctx.measureText(t).width + 40;
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, 52, w, 60, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(t, x + w / 2, 95);
    x += w + 16;
  });
  ctx.textAlign = 'left';
  drawSunIcon(ctx, 1780, 82, 30, '#fbbf24');
  ctx.fillStyle = '#fde68a'; ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText('100% SURYA', 1822, 78);
  ctx.fillStyle = '#b9cbe4'; ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText('PLTS 1,4 kWp', 1822, 108);
  return toTexture(cv);
}

/* ================================================================== */
/* 3. PAPAN PETA KORIDOR (1,00 × 1,25 m) — di dinding samping kiri      */
/* ================================================================== */
function createRouteBoardTexture() {
  const [cv, ctx] = newCanvas(800, 1000);
  const W = cv.width;
  ctx.fillStyle = '#f6f7f9'; ctx.fillRect(0, 0, W, 1000);

  ctx.fillStyle = '#0f2747'; ctx.fillRect(0, 0, W, 128);
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 128, W, 6);
  drawBusIcon(ctx, 30, 34, 82, '#ffffff', '#0f2747');
  ctx.fillStyle = '#fff'; ctx.font = '800 38px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('PETA LAYANAN BUS', 132, 66);
  ctx.fillStyle = '#b9cbe4'; ctx.font = '500 19px "Space Grotesk", sans-serif';
  ctx.fillText('Metro Jabar Trans  ·  Trans Metro Bandung', 134, 100);

  ctx.fillStyle = '#334155'; ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.fillText('Koridor yang berhenti di halte ini ditandai titik merah.', 36, 170);

  const stopsHere = ['MJT K4', 'MJT K5', 'MJT K1', 'TMB K2'];
  let y = 214;
  BUS_ROUTES.forEach((r, i) => {
    const here = stopsHere.includes(r.code);
    const [a, b] = r.name.split('—').map(s => s.trim());
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.roundRect(36, y - 26, 106, 40, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 19px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(r.code, 89, y + 1);
    // garis rute dengan titik halte
    const x0 = 170, x1 = 760;
    ctx.strokeStyle = r.color; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y - 6); ctx.lineTo(x1, y - 6); ctx.stroke();
    const n = 7;
    for (let k = 0; k < n; k++) {
      const sx = x0 + (x1 - x0) * k / (n - 1);
      const isHere = here && k === 3 + (i % 2);
      ctx.fillStyle = isHere ? '#dc2626' : '#ffffff';
      ctx.strokeStyle = isHere ? '#7f1d1d' : r.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, y - 6, isHere ? 11 : 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (isHere) {
        ctx.fillStyle = '#dc2626'; ctx.font = '800 14px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('ANDA DI SINI', sx, y - 24);
      }
    }
    ctx.fillStyle = '#1e293b'; ctx.font = '600 16px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left'; ctx.fillText(a, x0 - 4, y + 26);
    ctx.textAlign = 'right'; ctx.fillText(b, x1 + 4, y + 26);
    y += 88;
  });

  // Blok informasi bawah
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.roundRect(30, 760, 740, 210, 14); ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.font = '800 22px "Space Grotesk", sans-serif';
  ctx.fillText('Jam layanan  05.00 – 21.30 WIB', 52, 800);
  ctx.fillStyle = '#334155'; ctx.font = '500 17px "Space Grotesk", sans-serif';
  ctx.fillText('Prioritaskan penyandang disabilitas, lansia,', 52, 834);
  ctx.fillText('ibu hamil, dan penumpang dengan anak.', 52, 858);
  drawSunIcon(ctx, 66, 905, 16, '#d97706');
  ctx.fillStyle = '#92400e'; ctx.font = '700 16px "Space Grotesk", sans-serif';
  ctx.fillText('Seluruh listrik halte dari PLTS atap 1,4 kWp', 92, 911);
  ctx.fillStyle = '#334155'; ctx.font = '500 15px "Space Grotesk", sans-serif';
  ctx.fillText('Pindai kode QR untuk jadwal & lapor kerusakan', 52, 945);
  drawPseudoQR(ctx, 640, 790, 110, 4242);
  return toTexture(cv);
}

/* ================================================================== */
/* 4. LAYAR PIDS 43" GAYA PAPAN INFORMASI KRL (1280 × 720)             */
/* ================================================================== */
let lcdCanvas, lcdCtx, lcdTexture;
const PIDS_W = 1280, PIDS_H = 720;
const PIDS_BUSES = [
  { op: 'MJT', code: 'K4', dest: 'Leuwipanjang', via: 'via Setiabudhi · Pasteur', color: '#0891b2', period: 12, offset: 4, lowEntry: true, seats: 16 },
  { op: 'MJT', code: 'K5', dest: 'Jatinangor', via: 'via Dipatiukur · Cileunyi', color: '#7c3aed', period: 20, offset: 9, lowEntry: true, seats: 23 },
  { op: 'TMB', code: 'K2', dest: 'Cibeureum', via: 'via Cihampelas · Pasirkaliki', color: '#db2777', period: 15, offset: 2, lowEntry: false, seats: 7 },
  { op: 'MJT', code: 'K1', dest: 'Soreang', via: 'via Leuwipanjang · Kopo', color: '#dc2626', period: 18, offset: 13, lowEntry: true, seats: 19 },
];
const PIDS_TICKER =
  'Utamakan penyandang disabilitas, lansia, ibu hamil, dan anak-anak   •   ' +
  'Area naik kursi roda ada di depan layar ini — ikuti ubin pemandu kuning   •   ' +
  'Tombol darurat SOS tersedia di tiang tengah halte, terhubung ke 112   •   ' +
  'Isi daya gratis: stop kontak 220 V & USB-C di samping area kursi roda   •   ' +
  'Buang sampah sesuai jenisnya   •   Halte ini sepenuhnya memakai listrik tenaga surya   •   ';
const ID_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ID_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function initDynamicLcdTexture() {
  [lcdCanvas, lcdCtx] = newCanvas(PIDS_W, PIDS_H);
  lcdTexture = new THREE.CanvasTexture(lcdCanvas);
  lcdTexture.anisotropy = 8;
  updateLcdDisplay(0, false);
}

function pidsBadge(c, x, y, w, h, bus, big) {
  c.fillStyle = bus.color; c.beginPath(); c.roundRect(x, y, w, h, big ? 14 : 9); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.textAlign = 'center';
  c.font = `700 ${big ? 20 : 14}px "Space Grotesk", sans-serif`;
  c.fillText(bus.op, x + w / 2, y + (big ? 30 : 19));
  c.fillStyle = '#fff'; c.font = `800 ${big ? 50 : 27}px "Space Grotesk", sans-serif`;
  c.fillText(bus.code, x + w / 2, y + h - (big ? 18 : 9));
}

function updateLcdDisplay(elapsed, isNightMode) {
  if (!lcdCtx) return;
  const c = lcdCtx, W = PIDS_W, H = PIDS_H;
  const now = new Date();
  c.textBaseline = 'alphabetic';

  c.fillStyle = isNightMode ? '#040a15' : '#061024';
  c.fillRect(0, 0, W, H);

  // --- Header ---
  c.fillStyle = '#0d2b55'; c.fillRect(0, 0, W, 100);
  c.fillStyle = '#f59e0b'; c.fillRect(0, 100, W, 5);
  drawBusIcon(c, 30, 24, 66, '#ffffff', '#0d2b55');
  c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '800 42px "Space Grotesk", sans-serif';
  c.fillText('HALTE Alun-Alun Bandung', 116, 56);
  c.fillStyle = '#a9c1e3'; c.font = '500 19px "Space Grotesk", sans-serif';
  c.fillText('Jl. Dr. Setiabudhi, Bandung  ·  UPI Bus Stop', 118, 85);

  c.textAlign = 'center';
  drawSunIcon(c, 640, 48, 16, isNightMode ? '#64748b' : '#fbbf24');
  c.fillStyle = '#dbeafe'; c.font = '600 20px "Space Grotesk", sans-serif';
  c.fillText(isNightMode ? '21°C  Cerah' : '27°C  Cerah berawan', 742, 55);
  c.fillStyle = '#86efac'; c.font = '600 16px "JetBrains Mono", monospace';
  c.fillText(isNightMode ? 'BATERAI 92% · PLTS siaga' : 'PLTS 1,18 kW · BATERAI 100%', 700, 84);

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '700 56px "JetBrains Mono", monospace';
  c.fillText(`${hh}:${mm}`, W - 78, 64);
  c.fillStyle = '#f59e0b'; c.font = '700 26px "JetBrains Mono", monospace';
  c.fillText(ss, W - 34, 64);
  c.fillStyle = '#a9c1e3'; c.font = '500 17px "Space Grotesk", sans-serif';
  c.fillText(`${ID_DAYS[now.getDay()]}, ${now.getDate()} ${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`, W - 34, 89);

  // --- Hitung ETA dari jam sungguhan (berulang sesuai headway) ---
  const minsNow = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const list = PIDS_BUSES.map(b => ({ ...b, eta: b.period - ((minsNow + b.offset) % b.period) }))
    .sort((p, q) => p.eta - q.eta);

  c.textAlign = 'left'; c.fillStyle = '#93b4dd'; c.font = '700 19px "Space Grotesk", sans-serif';
  c.fillText('KEDATANGAN BERIKUTNYA', 40, 142);
  c.fillStyle = '#5f7da6'; c.font = 'italic 500 17px "Space Grotesk", sans-serif';
  c.fillText('Next arrival', 300, 142);

  // --- Kartu utama (bus terdekat) ---
  const f = list[0];
  c.fillStyle = '#0b1f3d'; c.beginPath(); c.roundRect(28, 156, W - 56, 178, 18); c.fill();
  c.strokeStyle = f.color; c.lineWidth = 3; c.stroke();
  pidsBadge(c, 52, 178, 150, 134, f, true);
  c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '800 54px "Space Grotesk", sans-serif';
  c.fillText(f.dest, 232, 232);
  c.fillStyle = '#9fb3d1'; c.font = '500 22px "Space Grotesk", sans-serif';
  c.fillText(f.via, 234, 266);
  if (f.lowEntry) {
    c.fillStyle = '#1d4ed8'; c.beginPath(); c.roundRect(232, 280, 252, 38, 19); c.fill();
    drawWheelchairIcon(c, 256, 299, 26, '#fff');
    c.fillStyle = '#fff'; c.font = '600 17px "Space Grotesk", sans-serif';
    c.fillText('Lantai rendah · ramp', 276, 305);
  }
  c.fillStyle = '#cbd5e1'; c.font = '500 18px "Space Grotesk", sans-serif';
  c.fillText(`Kursi kosong ± ${f.seats}`, f.lowEntry ? 500 : 234, 305);

  c.textAlign = 'right';
  if (f.eta < 1) {
    c.fillStyle = Math.floor(elapsed * 2) % 2 ? '#fbbf24' : '#fde68a';
    c.font = '800 84px "Space Grotesk", sans-serif'; c.fillText('TIBA', W - 60, 268);
  } else {
    c.fillStyle = '#34d399'; c.font = '800 112px "JetBrains Mono", monospace';
    c.fillText(String(Math.ceil(f.eta)), W - 170, 282);
    c.fillStyle = '#a7f3d0'; c.font = '700 28px "Space Grotesk", sans-serif';
    c.fillText('menit', W - 60, 278);
  }
  c.fillStyle = Math.floor(elapsed * 1.5) % 2 ? '#34d399' : '#065f46';
  c.beginPath(); c.arc(W - 250, 208, 7, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#9fb3d1'; c.font = '500 18px "Space Grotesk", sans-serif';
  c.fillText(f.eta < 3 ? 'Mendekati halte' : 'Sesuai jadwal', W - 60, 214);

  // --- Tabel bus berikutnya ---
  let y = 352;
  for (let i = 1; i < list.length; i++) {
    const b = list[i];
    c.fillStyle = i % 2 ? '#0a1a33' : '#08162c';
    c.fillRect(28, y, W - 56, 74);
    pidsBadge(c, 46, y + 10, 92, 54, b, false);
    c.textAlign = 'left'; c.fillStyle = '#e2e8f0'; c.font = '700 32px "Space Grotesk", sans-serif';
    c.fillText(b.dest, 162, y + 40);
    c.fillStyle = '#7f95b5'; c.font = '500 17px "Space Grotesk", sans-serif';
    c.fillText(b.via, 164, y + 63);
    if (b.lowEntry) drawWheelchairIcon(c, 760, y + 37, 34, '#60a5fa');
    c.textAlign = 'right'; c.fillStyle = '#fbbf24'; c.font = '700 38px "JetBrains Mono", monospace';
    c.fillText(`${Math.ceil(b.eta)} mnt`, W - 56, y + 50);
    y += 80;
  }

  // --- Status halte ---
  c.fillStyle = '#0b1f3d'; c.fillRect(0, 600, W, 40);
  drawBoltIcon(c, 40, 620, 26, '#facc15');
  c.textAlign = 'left'; c.fillStyle = '#cbd5e1'; c.font = '500 17px "Space Grotesk", sans-serif';
  c.fillText('Halte mandiri energi · CCTV aktif · Stop kontak & USB-C tersedia', 62, 626);
  drawWheelchairIcon(c, W - 412, 620, 26, '#60a5fa');
  c.fillStyle = '#93c5fd';
  c.fillText('Area kursi roda & ramp naik bus di depan', W - 392, 626);

  // --- Running text (bergerak halus) ---
  c.fillStyle = '#0d2b55'; c.fillRect(0, 640, W, 80);
  c.save();
  c.beginPath(); c.rect(150, 640, W - 150, 80); c.clip();
  c.font = '500 26px "Space Grotesk", sans-serif'; c.fillStyle = '#f8fafc';
  const tw = c.measureText(PIDS_TICKER).width;
  const off = (elapsed * 95) % tw;
  c.textAlign = 'left';
  c.fillText(PIDS_TICKER, 150 - off, 690);
  c.fillText(PIDS_TICKER, 150 - off + tw, 690);
  c.restore();
  c.fillStyle = '#f59e0b'; c.beginPath(); c.roundRect(20, 656, 112, 48, 10); c.fill();
  c.fillStyle = '#0d2b55'; c.font = '800 22px "Space Grotesk", sans-serif'; c.textAlign = 'center';
  c.fillText('INFO', 76, 688);

  lcdTexture.needsUpdate = true;
}

/* ================================================================== */
/* 5. PANEL STOP KONTAK & USB (0,34 × 0,40 m)                          */
/* ================================================================== */
function createChargingStationTexture() {
  const [cv, ctx] = newCanvas(510, 600);
  const W = cv.width;
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#2a3038'); g.addColorStop(0.5, '#353c45'); g.addColorStop(1, '#2a3038');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 600);
  const rng = makeRng(31);
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 300; i++) { const yy = rng() * 600; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }

  ctx.fillStyle = '#0e7490'; ctx.beginPath(); ctx.roundRect(22, 20, W - 44, 92, 12); ctx.fill();
  drawBoltIcon(ctx, 66, 66, 52, '#fde047');
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = '800 34px "Space Grotesk", sans-serif';
  ctx.fillText('ISI DAYA GRATIS', 102, 62);
  ctx.font = '500 19px "Space Grotesk", sans-serif'; ctx.fillStyle = '#cffafe';
  ctx.fillText('Free charging · gunakan secukupnya', 104, 92);

  [140, 370].forEach(sx => {
    ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(sx, 222, 72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cbd0d6'; ctx.beginPath(); ctx.arc(sx, 222, 56, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(sx - 22, 222, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 22, 222, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9ca3af'; ctx.fillRect(sx - 5, 168, 10, 14); ctx.fillRect(sx - 5, 262, 10, 14);
  });
  ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'center'; ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('220 V~ 50 Hz · maks 150 W', W / 2, 330);

  ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.roundRect(36, 356, W - 72, 120, 12); ctx.fill();
  [['USB-A', 120, false], ['USB-C', 210, true], ['USB-C', 300, true], ['USB-A', 390, false]].forEach(([lab, x, isC]) => {
    ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 28, 384, 56, isC ? 20 : 26, isC ? 10 : 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(lab, x, 450);
  });
  ctx.fillStyle = '#86efac'; ctx.font = '600 16px "Space Grotesk", sans-serif';
  ctx.fillText('QC 3.0 18 W  ·  PD 30 W', W / 2, 505);
  ctx.fillStyle = '#94a3b8'; ctx.font = '500 15px "Space Grotesk", sans-serif';
  ctx.fillText('IP55 · ELCB 30 mA · tutup pegas', W / 2, 560);
  return toTexture(cv);
}

/* ================================================================== */
/* 6. PINTU KABINET DAYA (0,60 × 0,90 m)                               */
/* ================================================================== */
function createCabinetTexture() {
  const [cv, ctx] = newCanvas(512, 768);
  const W = 512, H = 768;
  ctx.fillStyle = '#c9ccd0'; ctx.fillRect(0, 0, W, H);           // RAL 7035 abu muda
  const rng = makeRng(808);
  sprinkleNoise(ctx, W, H, 2500, rng, ['rgba(0,0,0,0.04)', 'rgba(255,255,255,0.08)'], 1.5);
  ctx.strokeStyle = '#9aa0a7'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(24, 24, W - 48, H - 48);

  ctx.fillStyle = '#7d848c';
  for (let y = 54; y < 150; y += 16) { ctx.beginPath(); ctx.roundRect(70, y, W - 140, 8, 4); ctx.fill(); }

  // jendela monitor
  ctx.fillStyle = '#20262d'; ctx.beginPath(); ctx.roundRect(64, 180, W - 128, 170, 10); ctx.fill();
  ctx.fillStyle = '#071a12'; ctx.fillRect(84, 198, W - 168, 134);
  ctx.fillStyle = '#4ade80'; ctx.font = '600 19px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
  ctx.fillText('PV   54,8 V  21,5 A', 100, 232);
  ctx.fillText('BAT  51,2 V  SoC 100%', 100, 264);
  ctx.fillText('LOAD 178 W   OK', 100, 296);
  ctx.fillStyle = '#86efac'; ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText('MPPT 48V/40A · LiFePO4 100Ah', 100, 322);

  drawWarningTriangle(ctx, W / 2, 440, 120, '#f5c400', '#111827', 'bolt');
  ctx.fillStyle = '#111827'; ctx.textAlign = 'center'; ctx.font = '800 26px "Space Grotesk", sans-serif';
  ctx.fillText('AWAS TEGANGAN LISTRIK', W / 2, 540);
  ctx.font = '500 18px "Space Grotesk", sans-serif'; ctx.fillStyle = '#374151';
  ctx.fillText('48 V DC / 220 V AC — hanya petugas', W / 2, 568);

  ctx.fillStyle = '#e5e7eb'; ctx.fillRect(70, 600, W - 140, 34);
  ctx.fillStyle = '#1f2937'; ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText('PANEL PLTS & IoT · HALTE Alun-Alun Bandung-03', W / 2, 623);

  // kartu inspeksi yang ditempel petugas (sedikit miring)
  ctx.save();
  ctx.translate(352, 690); ctx.rotate(-0.06);
  ctx.fillStyle = '#fffbea'; ctx.fillRect(-95, -40, 190, 80);
  ctx.strokeStyle = '#d6c58a'; ctx.lineWidth = 2; ctx.strokeRect(-95, -40, 190, 80);
  ctx.fillStyle = '#6b7280'; ctx.font = '600 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('INSPEKSI BULANAN', -84, -20);
  ctx.fillStyle = '#1e3a8a'; ctx.font = 'italic 600 18px "Segoe Print", "Comic Sans MS", cursive';
  ctx.fillText('14/11/26  ok  — R.A.', -86, 8);
  ctx.fillText('baterai 98%', -86, 30);
  ctx.restore();
  return toTexture(cv);
}

/* ================================================================== */
/* 7. KAYU BANGKU, LANTAI, JALAN                                       */
/* ================================================================== */
function createWoodPlankTexture() {
  const [cv, ctx] = newCanvas(1024, 128);
  const rng = makeRng(512);
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 140; i++) {
    const y = rng() * 128;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(70,38,12,0.30)' : 'rgba(196,140,80,0.22)';
    ctx.lineWidth = 0.6 + rng() * 2.2;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.006 + i) * (2 + rng() * 3));
    ctx.stroke();
  }
  [[230, 60, 13], [770, 42, 9]].forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * 2.2);
    g.addColorStop(0, 'rgba(50,25,8,0.75)'); g.addColorStop(1, 'rgba(50,25,8,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 2.4, r, 0, 0, Math.PI * 2); ctx.fill();
  });
  // jejak pemakaian (bagian tengah sedikit lebih terang)
  const wear = ctx.createLinearGradient(0, 0, 1024, 0);
  wear.addColorStop(0, 'rgba(255,230,190,0)'); wear.addColorStop(0.5, 'rgba(255,230,190,0.08)'); wear.addColorStop(1, 'rgba(255,230,190,0)');
  ctx.fillStyle = wear; ctx.fillRect(0, 0, 1024, 128);
  return toTexture(cv, { repeat: true });
}

function createPaverTexture() {
  // 4×4 paving 40×40 cm = 1,60 × 1,60 m per ulangan
  const [cv, ctx] = newCanvas(512, 512);
  const rng = makeRng(1601);
  const s = 128;
  ctx.fillStyle = '#5b6168'; ctx.fillRect(0, 0, 512, 512);           // nat
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const v = 150 + Math.floor((rng() - 0.5) * 22);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(c * s + 3, r * s + 3, s - 6, s - 6);
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(c * s + 3, r * s + 3, s - 6, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(c * s + 3, r * s + s - 6, s - 6, 3);
  }
  sprinkleNoise(ctx, 512, 512, 7000, rng, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.10)', 'rgba(60,50,40,0.08)'], 1.8);
  for (let i = 0; i < 3; i++) {                                         // noda samar
    const x = rng() * 512, y = rng() * 512, r = 10 + rng() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(40,35,30,0.16)'); g.addColorStop(1, 'rgba(40,35,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  return toTexture(cv, { repeat: true });
}

function createConcreteTexture() {
  const [cv, ctx] = newCanvas(256, 256);
  const rng = makeRng(256);
  ctx.fillStyle = '#a7adb4'; ctx.fillRect(0, 0, 256, 256);
  sprinkleNoise(ctx, 256, 256, 3500, rng, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.12)'], 1.6);
  return toTexture(cv, { repeat: true });
}

function createRampSurfaceTexture() {
  // permukaan beton "broom finish" + alur anti-selip melintang
  const [cv, ctx] = newCanvas(256, 256);
  const rng = makeRng(919);
  ctx.fillStyle = '#9ea4ab'; ctx.fillRect(0, 0, 256, 256);
  sprinkleNoise(ctx, 256, 256, 2500, rng, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.10)'], 1.4);
  for (let x = 0; x < 256; x += 21) {
    ctx.fillStyle = 'rgba(30,35,40,0.45)'; ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 4, 0, 2, 256);
  }
  return toTexture(cv, { repeat: true });
}

function createAsphaltTexture() {
  const [cv, ctx] = newCanvas(512, 512);
  const rng = makeRng(4040);
  ctx.fillStyle = '#2b2f35'; ctx.fillRect(0, 0, 512, 512);
  sprinkleNoise(ctx, 512, 512, 14000, rng, ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.25)', 'rgba(150,150,150,0.08)'], 1.6);
  // tambalan jalan (bekas galian kabel)
  ctx.fillStyle = 'rgba(20,22,25,0.55)'; ctx.fillRect(300, 120, 90, 230);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(300, 120, 90, 230);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2;            // retak rambut
  ctx.beginPath(); ctx.moveTo(60, 400); ctx.lineTo(95, 380); ctx.lineTo(120, 392); ctx.lineTo(160, 360); ctx.stroke();
  return toTexture(cv, { repeat: true });
}

function createKerbPaintTexture(color) {
  const [cv, ctx] = newCanvas(128, 64);
  const rng = makeRng(color === 'yellow' ? 11 : 12);
  ctx.fillStyle = color === 'yellow' ? '#e5b50f' : '#1d1f22'; ctx.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 26; i++) {                                         // cat terkelupas
    ctx.fillStyle = color === 'yellow' ? 'rgba(120,120,115,0.55)' : 'rgba(140,140,140,0.35)';
    ctx.beginPath(); ctx.ellipse(rng() * 128, rng() * 64, 1 + rng() * 4, 1 + rng() * 2, rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  sprinkleNoise(ctx, 128, 64, 500, rng, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)'], 1.2);
  return toTexture(cv, { repeat: true });
}

function createHazardStripeTexture() {
  const [cv, ctx] = newCanvas(512, 64);
  ctx.fillStyle = '#e5b50f'; ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#16181b';
  for (let x = -64; x < 576; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + 32, 64); ctx.lineTo(x + 64, 0); ctx.lineTo(x + 32, 0); ctx.closePath(); ctx.fill();
  }
  const rng = makeRng(64);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(130,130,125,0.5)';
    ctx.fillRect(rng() * 512, rng() * 64, 1 + rng() * 5, 1 + rng() * 2);
  }
  return toTexture(cv, { repeat: true });
}

function createRoadMarkingTexture(text) {
  const [cv, ctx] = newCanvas(512, 200);
  ctx.clearRect(0, 0, 512, 200);
  ctx.fillStyle = '#f2c230'; ctx.font = '900 170px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 104);
  // aus dilindas ban
  ctx.globalCompositeOperation = 'destination-out';
  const rng = makeRng(text.length * 97);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.3 + rng() * 0.7})`;
    ctx.fillRect(rng() * 512, rng() * 200, 1 + rng() * 3, 1 + rng() * 3);
  }
  ctx.globalCompositeOperation = 'source-over';
  return toTexture(cv);
}

/* ================================================================== */
/* 8. AKSESIBILITAS: area kursi roda, area naik bus, braille           */
/* ================================================================== */
function createWheelchairBayTexture() {
  const [cv, ctx] = newCanvas(400, 480);
  const rng = makeRng(400);
  ctx.fillStyle = '#1f5fae'; ctx.fillRect(0, 0, 400, 480);
  sprinkleNoise(ctx, 400, 480, 3000, rng, ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.10)'], 1.6);
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 14; ctx.strokeRect(10, 10, 380, 460);
  drawWheelchairIcon(ctx, 200, 210, 230, '#f8fafc');
  ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center';
  ctx.font = '800 34px "Space Grotesk", sans-serif'; ctx.fillText('AREA KURSI RODA', 200, 392);
  ctx.font = '600 20px "Space Grotesk", sans-serif'; ctx.fillText('mohon dikosongkan', 200, 426);
  ctx.globalCompositeOperation = 'destination-out';                      // cat aus
  for (let i = 0; i < 500; i++) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(rng() * 400, rng() * 480, 2, 2); }
  ctx.globalCompositeOperation = 'source-over';
  return toTexture(cv);
}

function createBoardingLandingTexture() {
  const [cv, ctx] = newCanvas(600, 280);
  ctx.clearRect(0, 0, 600, 280);
  ctx.fillStyle = 'rgba(31,95,174,0.92)'; ctx.beginPath(); ctx.roundRect(20, 20, 560, 240, 18); ctx.fill();
  drawWheelchairIcon(ctx, 120, 140, 160, '#ffffff');
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  ctx.font = '800 40px "Space Grotesk", sans-serif'; ctx.fillText('NAIK BUS', 230, 116);
  ctx.font = '800 40px "Space Grotesk", sans-serif'; ctx.fillText('KURSI RODA', 230, 162);
  ctx.font = '600 20px "Space Grotesk", sans-serif'; ctx.fillStyle = '#dbeafe';
  ctx.fillText('Lantai setinggi pintu bus (34 cm)', 232, 204);
  const rng = makeRng(600);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 400; i++) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(rng() * 600, rng() * 280, 2, 2); }
  ctx.globalCompositeOperation = 'source-over';
  return toTexture(cv);
}

function createBrailleTexture() {
  const [cv, ctx] = newCanvas(360, 140);
  ctx.fillStyle = '#b8bec6'; ctx.fillRect(0, 0, 360, 140);
  ctx.fillStyle = '#1f2937'; ctx.font = '800 20px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('HALTE Alun-Alun Bandung', 18, 32);
  ctx.font = '500 14px "Space Grotesk", sans-serif'; ctx.fillText('K1 · K4 · K5 · TMB K2', 18, 54);
  const rng = makeRng(3601);
  for (let cell = 0; cell < 14; cell++) {
    for (let d = 0; d < 6; d++) {
      if (rng() < 0.45) continue;
      const x = 22 + cell * 24 + (d % 2) * 9, y = 78 + Math.floor(d / 2) * 12;
      const g = ctx.createRadialGradient(x - 1, y - 1, 0.5, x, y, 4.5);
      g.addColorStop(0, '#f1f5f9'); g.addColorStop(1, '#6b7280');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  return toTexture(cv);
}

/* ================================================================== */
/* 9. ATAP, KACA, SALURAN AIR                                          */
/* ================================================================== */
function createRoofSoffitTexture() {
  // profil bawah atap metal trapesium: rib setiap 25 cm
  const [cv, ctx] = newCanvas(256, 64);
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, '#cfd4d9'); g.addColorStop(0.18, '#e4e7ea'); g.addColorStop(0.32, '#aab1b8');
  g.addColorStop(0.40, '#dfe3e6'); g.addColorStop(1, '#cfd4d9');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 64);
  return toTexture(cv, { repeat: true });
}

function createGlassBandTexture() {
  // manifestasi kaca: pita titik kontras di 2 ketinggian (wajib bagi tunanetra-low vision)
  const [cv, ctx] = newCanvas(256, 32);
  ctx.clearRect(0, 0, 256, 32);
  ctx.fillStyle = 'rgba(236,242,248,0.85)';
  for (let x = 8; x < 256; x += 16) { ctx.beginPath(); ctx.arc(x, 16, 5.5, 0, Math.PI * 2); ctx.fill(); }
  return toTexture(cv, { repeat: true });
}

function createDrainGrateTexture() {
  const [cv, ctx] = newCanvas(256, 256);
  ctx.fillStyle = '#3a3f45'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#5b636b'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 248, 248);
  ctx.fillStyle = '#0b0d10';
  for (let y = 26; y < 236; y += 22) { ctx.beginPath(); ctx.roundRect(26, y, 204, 10, 4); ctx.fill(); }
  const rng = makeRng(99);
  for (let i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(120,70,30,0.35)'; ctx.fillRect(rng() * 256, rng() * 256, 4, 3); }
  return toTexture(cv);
}

/* ================================================================== */
/* 10. STIKER & RAMBU                                                  */
/* ================================================================== */
function createStickerTexture(type) {
  const [cv, ctx] = newCanvas(256, 256);
  const W = 256;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (type === 'nosmoke') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, W - 4, W - 4);
    // Header biru tua KTR
    ctx.fillStyle = '#0f2747'; ctx.fillRect(3, 3, W - 6, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 13.5px "Space Grotesk", sans-serif';
    ctx.fillText('KAWASAN TANPA ROKOK', 128, 25);

    // Lingkaran merah larangan internasional
    const cx = 128, cy = 100, r = 50;
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 35, cy - 35); ctx.lineTo(cx + 35, cy + 35); ctx.stroke();

    // Batang rokok putih & filter jingga
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(cx - 34, cy - 6, 48, 12);
    ctx.fillStyle = '#ea580c'; ctx.fillRect(cx + 14, cy - 6, 18, 12);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 34, cy - 6, 66, 12);
    // Asap rokok
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 8);
    ctx.quadraticCurveTo(cx + 44, cy - 20, cx + 38, cy - 30);
    ctx.quadraticCurveTo(cx + 32, cy - 40, cx + 42, cy - 48);
    ctx.stroke();

    // Judul & Teks larangan
    ctx.fillStyle = '#dc2626'; ctx.font = '900 19px "Space Grotesk", sans-serif';
    ctx.fillText('DILARANG MEROKOK', 128, 178);
    ctx.fillStyle = '#475569'; ctx.font = '700 12px "Space Grotesk", sans-serif';
    ctx.fillText('NO SMOKING / VAPING AREA', 128, 196);

    // Kotak denda hukum Perda Kota Bandung
    ctx.fillStyle = '#fef2f2'; ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(14, 206, W - 28, 42, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#991b1b'; ctx.font = '800 11px "Space Grotesk", sans-serif';
    ctx.fillText('DENDA MAKSIMAL RP 50.000.000', 128, 222);
    ctx.fillStyle = '#64748b'; ctx.font = '600 9.5px "Space Grotesk", sans-serif';
    ctx.fillText('PERDA KOTA BANDUNG NO. 11 TAHUN 2021', 128, 238);
  } else if (type === 'priority') {
    ctx.fillStyle = '#1f5fae'; ctx.fillRect(0, 0, W, W);
    drawWheelchairIcon(ctx, 128, 100, 130, '#fff');
    ctx.fillStyle = '#fff'; ctx.font = '800 30px "Space Grotesk", sans-serif'; ctx.fillText('KURSI', 128, 200);
    ctx.fillText('PRIORITAS', 128, 236);
  } else if (type === 'qr') {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, W);
    drawPseudoQR(ctx, 48, 24, 160, 777);
    ctx.fillStyle = '#0f172a'; ctx.font = '700 20px "Space Grotesk", sans-serif';
    ctx.fillText('Lapor kerusakan', 128, 222);
    ctx.font = '500 15px "Space Grotesk", sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText('Dishub Kota Bandung', 128, 244);
  } else if (type === 'boardsign') {
    ctx.fillStyle = '#1f5fae'; ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, W - 16, W - 16);
    drawWheelchairIcon(ctx, 128, 92, 120, '#fff');
    ctx.fillStyle = '#fff'; ctx.font = '800 26px "Space Grotesk", sans-serif';
    ctx.fillText('PINTU BUS', 128, 196); ctx.fillText('KURSI RODA', 128, 226);
  } else if (type === 'busstop') {
    // rambu "tempat pemberhentian bus" (biru, simbol bus putih)
    ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, W - 20, W - 20);
    drawBusIcon(ctx, 48, 64, 160, '#fff', '#1d4ed8');
    ctx.fillStyle = '#fff'; ctx.font = '900 44px "Space Grotesk", sans-serif'; ctx.fillText('HALTE', 128, 226);
  } else if (type === 'organik' || type === 'anorganik') {
    const org = type === 'organik';
    ctx.fillStyle = org ? '#15803d' : '#ca8a04'; ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = '#fff'; ctx.font = '800 34px "Space Grotesk", sans-serif';
    ctx.fillText(org ? 'ORGANIK' : 'ANORGANIK', 128, 216);
    ctx.fillStyle = '#fff';
    if (org) { ctx.beginPath(); ctx.ellipse(128, 104, 46, 74, 0.6, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.beginPath(); ctx.roundRect(100, 50, 56, 120, 14); ctx.fill(); ctx.fillRect(114, 30, 28, 26); }
  } else { // 'voltage'
    ctx.fillStyle = '#f5c400'; ctx.fillRect(0, 0, W, W);
    drawWarningTriangle(ctx, 128, 104, 150, '#f5c400', '#111827', 'bolt');
    ctx.fillStyle = '#111827'; ctx.font = '800 28px "Space Grotesk", sans-serif'; ctx.fillText('AWAS', 128, 214);
    ctx.font = '700 20px "Space Grotesk", sans-serif'; ctx.fillText('TEGANGAN LISTRIK', 128, 240);
  }
  return toTexture(cv);
}

function createStainTexture(seed) {
  const [cv, ctx] = newCanvas(128, 128);
  const rng = makeRng(seed);
  for (let i = 0; i < 6; i++) {
    const x = 40 + rng() * 48, y = 40 + rng() * 48, r = 14 + rng() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(30,25,20,0.28)'); g.addColorStop(1, 'rgba(30,25,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  return toTexture(cv);
}

/* Label sirkuit (ditampilkan di Mode X-Ray) */
function createCircuitLabelTexture(title, line2, color) {
  const [cv, ctx] = newCanvas(420, 120);
  ctx.fillStyle = 'rgba(8,15,30,0.92)'; ctx.beginPath(); ctx.roundRect(6, 6, 408, 108, 16); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(6, 6, 14, 108, [16, 0, 0, 16]); ctx.fill();
  ctx.textAlign = 'left'; ctx.fillStyle = '#f8fafc'; ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.fillText(title, 36, 52);
  ctx.fillStyle = color; ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText(line2, 36, 92);
  const t = toTexture(cv); t.minFilter = THREE.LinearFilter;
  return t;
}
