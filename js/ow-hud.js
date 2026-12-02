/**
 * ow-hud.js — Peta Kota Interaktif Proporsional 1:1 [M] & Direktori Pindah Cepat Kamera
 * Smart Solar Bus Stop 3D — Metropolitan Bandung Urban Digital Twin (2,4 km × 2,4 km)
 *
 * Fitur Utama:
 *  1. Bebas Clutter Viewport: Tidak ada radar melayang atau pilar neon yang menutupi pemandangan 3D maupun tombol UI.
 *  2. Kanvas Peta Kota 1:1 Presisi [M] (960 × 960 HiDPI): Bingkai persegi simetris tanpa distorsi rasio maupun ruang kosong
 *     berantakan, bergaya peta kota klasik GTA San Andreas (jalan ber-outline tegas, kontur pegunungan utara, danau,
 *     5 distrik, 5 landmark, 6 bus listrik BRT real-time, 6 stasiun Halte Surya identik 1:1, & kerucut pandang kamera).
 *  3. Pindah Kamera 1-Klik: Klik langsung pada titik halte, landmark, atau jalan mana pun di kanvas peta (maupun daftar
 *     di sebelah kanan peta) untuk memindahkan kamera 3D secara mulus.
 */

(function () {
  'use strict';

  const LANDMARK_POIS = [
    { id: 'lm-twinspire', name: 'Menara Kembar CBD Dago',      sub: 'Distrik Finansial Timur • 705 mdpl',    x:  600, z:  170, color: '#f59e0b' },
    { id: 'lm-obelisk',   name: 'Plaza Obelisk Asia-Afrika',   sub: 'Monumen Simpang Tenggara • 680 mdpl',   x:  600, z:  510, color: '#f43f5e' },
    { id: 'lm-bosscha',   name: 'Observatorium Bosscha',       sub: 'Dataran Tinggi Lembang • 1.080 mdpl',   x: -195, z: -800, color: '#38bdf8' },
    { id: 'lm-lake',      name: 'Danau & Taman Sukajadi',      sub: 'Ruang Terbuka Biru Barat • 740 mdpl',   x: -600, z: -168, color: '#10b981' },
    { id: 'lm-solarhub',  name: 'Solar Logistics Hub Pasteur', sub: 'Kawasan Technopark & Tol • 690 mdpl',   x: -595, z:  820, color: '#a855f7' },
  ];

  const Hud = {
    mapOpen: false,
    toggleFullMap,
    refreshSideList: renderMapSidePanel,
  };
  window.OpenWorldHud = Hud;

  let mapModalEl = null;
  let fullMapCv = null;
  let fullMapCtx = null;
  let mapSideListEl = null;
  let mapCursorInfoEl = null;
  let mapBtnHdr = null;
  let hoveredTarget = null; // { type: 'station'|'landmark', id, x, z, label }

  function getCameraFocusAndForward() {
    const tx = (typeof controls !== 'undefined' && controls && controls.target) ? controls.target.x : 0;
    const tz = (typeof controls !== 'undefined' && controls && controls.target) ? controls.target.z : 0;
    let dx = tx - ((typeof camera !== 'undefined' && camera) ? camera.position.x : 0);
    let dz = tz - ((typeof camera !== 'undefined' && camera) ? camera.position.z : 6);
    const len = Math.hypot(dx, dz) || 1;
    return { x: tx, z: tz, fwdX: dx / len, fwdZ: dz / len };
  }

  function toggleFullMap(forceVal) {
    const next = typeof forceVal === 'boolean' ? forceVal : !Hud.mapOpen;
    if (next && window.closeActiveDrawersExcept) window.closeActiveDrawersExcept('map');
    Hud.mapOpen = next;
    if (mapModalEl) mapModalEl.hidden = !next;
    if (mapBtnHdr) mapBtnHdr.classList.toggle('rf-info', next);
    if (next) {
      renderMapSidePanel();
      renderFullCityMap(performance.now() * 0.001);
      if (window.__refineBridge) window.__refineBridge.playUiBeep(620, 0.07, 0.045);
    }
  }

  function canvasEventToWorld(e) {
    const rect = fullMapCv.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const half = window.OpenWorld ? window.OpenWorld.worldHalf : 1200;
    return {
      x: (u * 2 - 1) * half,
      z: (v * 2 - 1) * half,
    };
  }

  function findSnapPoi(wx, wz) {
    const ow = window.OpenWorld;
    if (ow) {
      for (let i = 0; i < ow.stations.length; i++) {
        const st = ow.stations[i];
        if (Math.hypot(wx - st.x, wz - st.originZ) < 68) {
          return { type: 'station', id: st.id, x: st.x, z: st.originZ, label: st.code + ' • ' + st.name };
        }
      }
    }
    for (let i = 0; i < LANDMARK_POIS.length; i++) {
      const lm = LANDMARK_POIS[i];
      if (Math.hypot(wx - lm.x, wz - lm.z) < 76) {
        return { type: 'landmark', id: lm.id, x: lm.x, z: lm.z, sub: lm.sub, label: lm.name };
      }
    }
    return null;
  }

  function jumpCameraFromMap(wx, wz, stationId, label, subLabel) {
    const ow = window.OpenWorld;
    toggleFullMap(false);
    if (!ow) return;
    if (stationId) {
      ow.focusSolarStation(stationId, false);
      return;
    }
    if (typeof ow.focusWorldPoint === 'function') {
      ow.focusWorldPoint(wx, wz, label, subLabel);
    }
  }

  // =========================================================================
  // RENDER KANVAS PETA KOTA 1:1 (960 × 960 PX — GAYA KARTografi GTA SA)
  // =========================================================================
  function renderFullCityMap(t) {
    if (!Hud.mapOpen || !fullMapCtx || !window.OpenWorld) return;
    const ow = window.OpenWorld;
    const W = fullMapCv.width, H = fullMapCv.height;
    const half = ow.worldHalf;
    const gta = !!ow.gtaSaMode;

    const toPx = (wx, wz) => ({
      x: ((wx + half) / (half * 2)) * W,
      y: ((wz + half) / (half * 2)) * H,
    });

    const c = fullMapCtx;
    c.clearRect(0, 0, W, H);

    // 1) Dasar Medan Peta (Palet Olive-Charcoal GTA SA vs Slate Biru Modern)
    c.fillStyle = gta ? '#1e261d' : '#0d1726';
    c.fillRect(0, 0, W, H);

    // Zona Distrik Halus
    const pNorth = toPx(-half, -250);
    c.fillStyle = gta ? 'rgba(42, 74, 44, 0.42)' : 'rgba(16, 185, 129, 0.12)';
    c.fillRect(0, 0, W, pNorth.y);

    const pCbd = toPx(270, -250);
    c.fillStyle = gta ? 'rgba(92, 82, 66, 0.34)' : 'rgba(245, 158, 11, 0.09)';
    c.fillRect(pCbd.x, pCbd.y, W - pCbd.x, H - pCbd.y);

    const pInd = toPx(-half, 250);
    c.fillStyle = gta ? 'rgba(71, 76, 84, 0.36)' : 'rgba(168, 85, 247, 0.09)';
    c.fillRect(0, pInd.y, pCbd.x, H - pInd.y);

    const pSubX = toPx(-270, 0).x;
    c.fillStyle = gta ? 'rgba(54, 83, 52, 0.30)' : 'rgba(56, 189, 248, 0.07)';
    c.fillRect(0, pNorth.y, pSubX, pInd.y - pNorth.y);

    // Kavling pusat kampus Setiabudhi
    c.fillStyle = gta ? 'rgba(74, 85, 68, 0.28)' : 'rgba(14, 165, 233, 0.08)';
    c.fillRect(pSubX, pNorth.y, pCbd.x - pSubX, pInd.y - pNorth.y);

    // Kontur Pegunungan Tangkuban Perahu di Utara
    c.fillStyle = gta ? 'rgba(26, 46, 31, 0.78)' : 'rgba(22, 48, 78, 0.65)';
    c.beginPath();
    c.moveTo(0, 56);
    c.lineTo(W * 0.18, 28);
    c.lineTo(W * 0.36, 42);
    c.lineTo(W * 0.52, 18);
    c.lineTo(W * 0.74, 34);
    c.lineTo(W * 0.88, 20);
    c.lineTo(W, 48);
    c.lineTo(W, 0);
    c.lineTo(0, 0);
    c.closePath();
    c.fill();

    // Danau Taman Sukajadi
    const pLake = toPx(-600, -168);
    c.fillStyle = gta ? '#2563eb' : '#0284c7';
    c.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(pLake.x, pLake.y, 26, 20, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Grid Koordinat Halus tiap 400 m
    c.strokeStyle = 'rgba(203, 213, 225, 0.08)';
    c.lineWidth = 1;
    for (let g = -800; g <= 800; g += 400) {
      const gx = toPx(g, 0).x, gy = toPx(0, g).y;
      c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke();
      c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
    }

    // Label Watermark Nama Distrik
    c.font = '700 13px "Space Grotesk", sans-serif';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(226, 232, 240, 0.24)';
    c.fillText('DATARAN TINGGI LEMBANG (1.080 MDPL)', W * 0.5, 42);
    c.fillText('PERUMAHAN SUKAJADI', W * 0.19, H * 0.47);
    c.fillText('KAMPUS SETIABUDHI', W * 0.50, H * 0.43);
    c.fillText('CBD METROPOLITAN DAGO', W * 0.80, H * 0.47);
    c.fillText('TECHNOPARK PASTEUR', W * 0.27, H * 0.84);

    // 2) Jaringan Jalan Raya & Gang Blok Kota Ber-Casing Tegas (Khas Peta Cetak GTA San Andreas)
    if (Array.isArray(ow.subAlleys) && ow.subAlleys.length) {
      ow.subAlleys.forEach(al => {
        const a = al.axis === 'z' ? toPx(al.x, al.z1) : toPx(al.x1, al.z);
        const b = al.axis === 'z' ? toPx(al.x, al.z2) : toPx(al.x2, al.z);
        c.strokeStyle = '#0b101a';
        c.lineWidth = 4.2;
        c.lineCap = 'butt';
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        c.strokeStyle = gta ? '#646e78' : '#475569';
        c.lineWidth = 2.0;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      });
    }

    // Pass 1: Casing hitam tepi jalan utama
    ow.hRoads.forEach(r => {
      const a = toPx(r.x1, r.z), b = toPx(r.x2, r.z);
      c.strokeStyle = '#090d16';
      c.lineWidth = r.highway ? 11.0 : 8.0;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });
    ow.vRoads.forEach(r => {
      const a = toPx(r.x, r.z1), b = toPx(r.x, r.z2);
      c.strokeStyle = '#090d16';
      c.lineWidth = r.highway ? 11.0 : (r.w < 9 ? 5.2 : 8.0);
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });

    // Pass 2: Isi badan jalan raya
    ow.hRoads.forEach(r => {
      const a = toPx(r.x1, r.z), b = toPx(r.x2, r.z);
      c.strokeStyle = r.highway ? (gta ? '#eab308' : '#d97706') : (gta ? '#9ca3af' : '#64748b');
      c.lineWidth = r.highway ? 6.8 : 4.6;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();

      c.fillStyle = 'rgba(241, 245, 249, 0.72)';
      c.font = '600 12px "Space Grotesk", sans-serif';
      c.textAlign = 'left';
      c.fillText(r.name, a.x + 14, a.y - 9);
    });
    ow.vRoads.forEach(r => {
      const a = toPx(r.x, r.z1), b = toPx(r.x, r.z2);
      c.strokeStyle = r.highway ? (gta ? '#eab308' : '#d97706') : (gta ? '#9ca3af' : '#64748b');
      c.lineWidth = r.highway ? 6.8 : (r.w < 9 ? 2.6 : 4.6);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });

    // 3) 5 Landmark Ikonik Kota
    LANDMARK_POIS.forEach(lm => {
      const p = toPx(lm.x, lm.z);
      const isHov = hoveredTarget && hoveredTarget.type === 'landmark' && hoveredTarget.id === lm.id;
      if (isHov) {
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.5;
        c.beginPath(); c.arc(p.x, p.y, 14, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = lm.color;
      c.strokeStyle = '#090d16';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(p.x, p.y - 8);
      c.lineTo(p.x + 8, p.y);
      c.lineTo(p.x, p.y + 8);
      c.lineTo(p.x - 8, p.y);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = '#f1f5f9';
      c.font = '600 12px "Space Grotesk", sans-serif';
      c.textAlign = 'center';
      c.fillText(lm.name, p.x, p.y + 21);
    });

    // 4) Posisi Real-Time 6 Armada Bus Listrik Trans Metro Bandung
    if (window.OpenWorldTraffic) {
      const buses = window.OpenWorldTraffic.getAllBrtSnapshots();
      buses.forEach(b => {
        const p = toPx(b.x, b.z);
        c.fillStyle = '#10b981';
        c.strokeStyle = '#052e16';
        c.lineWidth = 2.2;
        c.fillRect(p.x - 7, p.y - 5, 14, 10);
        c.strokeRect(p.x - 7, p.y - 5, 14, 10);
        c.fillStyle = '#d1fae5';
        c.font = '700 10.5px "JetBrains Mono", monospace';
        c.textAlign = 'center';
        c.fillText(b.id.replace('TMB-', ''), p.x, p.y - 8);
      });
    }

    // 5) 6 Stasiun Smart Solar Bus Stop Identik 1:1 (BRT-01 s/d BRT-06)
    ow.stations.forEach(st => {
      const p = toPx(st.x, st.originZ);
      const isAct = st.id === ow.activeStationId;
      const isHov = hoveredTarget && hoveredTarget.type === 'station' && hoveredTarget.id === st.id;

      if (isAct || isHov) {
        c.strokeStyle = isHov ? '#fde047' : '#38bdf8';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(p.x, p.y, 14 + Math.sin(t * 5.0) * 2.0, 0, Math.PI * 2);
        c.stroke();
      }

      c.fillStyle = st.accent || '#06b6d4';
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.8;
      c.beginPath();
      c.arc(p.x, p.y, 9.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // Label pil rapi di atas pin stasiun
      const tag = st.code;
      c.font = '700 12px "JetBrains Mono", monospace';
      const tw = c.measureText(tag).width + 12;
      c.fillStyle = 'rgba(9, 13, 22, 0.88)';
      c.fillRect(p.x - tw * 0.5, p.y - 29, tw, 17);
      c.strokeStyle = st.accent || '#38bdf8';
      c.lineWidth = 1.2;
      c.strokeRect(p.x - tw * 0.5, p.y - 29, tw, 17);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.fillText(tag, p.x, p.y - 16);
    });

    // 6) Indikator Fokus Kamera 3D & Kerucut Pandang (FOV)
    const foc = getCameraFocusAndForward();
    const pf = toPx(foc.x, foc.z);
    const ang = Math.atan2(foc.fwdX, -foc.fwdZ);
    c.save();
    c.translate(pf.x, pf.y);
    c.rotate(ang);

    c.fillStyle = 'rgba(250, 204, 21, 0.18)';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 38, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
    c.closePath();
    c.fill();

    c.fillStyle = '#fde047';
    c.strokeStyle = '#090d16';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(8.5, 9);
    c.lineTo(0, 4.5);
    c.lineTo(-8.5, 9);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();

    // 7) Kompas Utara (N) & Skala Bar di Sudut Kanvas
    c.save();
    c.translate(W - 38, 38);
    c.fillStyle = 'rgba(9, 13, 22, 0.86)';
    c.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 20, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fde047';
    c.font = '800 14px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('N', 0, 5);
    c.restore();

    // Skala 400 m di kanan bawah kanvas
    const barPx = (400 / (half * 2)) * W;
    const bx = W - barPx - 20, by = H - 22;
    c.fillStyle = 'rgba(9, 13, 22, 0.82)';
    c.fillRect(bx - 8, by - 16, barPx + 16, 24);
    c.strokeStyle = '#e2e8f0';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(bx, by - 4); c.lineTo(bx, by + 2); c.lineTo(bx + barPx, by + 2); c.lineTo(bx + barPx, by - 4);
    c.stroke();
    c.fillStyle = '#e2e8f0';
    c.font = '700 11px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('400 m', bx + barPx * 0.5, by - 3);
  }

  // =========================================================================
  // PANEL SAMPING PETA: PINDAH CEPAT KE 6 HALTE, 5 LANDMARK & 6 BUS BRT
  // =========================================================================
  function renderMapSidePanel() {
    if (!mapSideListEl || !window.OpenWorld) return;
    const ow = window.OpenWorld;
    const buses = window.OpenWorldTraffic ? window.OpenWorldTraffic.getAllBrtSnapshots() : [];

    let html = '<div class="ow-map-sec-title text-blue-700">6 Titik Halte Surya (1:1)</div>';
    ow.stations.forEach((st, idx) => {
      const isAct = st.id === ow.activeStationId;
      const pvW = typeof ow.computeStationInstantWatts === 'function' ? ow.computeStationInstantWatts(st) : 0;
      html +=
        '<button type="button" data-tp-st="' + st.id + '" class="ow-map-poi ' + (isAct ? 'is-active' : '') + '">' +
          '<div class="min-w-0 text-left">' +
            '<div class="font-bold text-slate-900 truncate">[' + (idx + 1) + '] ' + st.code + ' · ' + st.name + '</div>' +
            '<div class="text-[10px] font-mono-tech text-slate-500">' + st.elevM + ' mdpl · Shading ' + st.shadingFactor.toFixed(2).replace('.', ',') + ' · <b class="text-blue-700">' + pvW + ' W</b></div>' +
          '</div>' +
          '<span class="ow-map-jump-tag">Pindah</span>' +
        '</button>';
    });

    html += '<div class="ow-map-sec-title text-slate-600 pt-1.5">5 Landmark Kota Bandung</div>';
    LANDMARK_POIS.forEach(lm => {
      html +=
        '<button type="button" data-tp-lm="' + lm.id + '" class="ow-map-poi">' +
          '<div class="min-w-0 text-left">' +
            '<div class="font-bold text-slate-900 truncate">' + lm.name + '</div>' +
            '<div class="text-[10px] text-slate-500 truncate">' + lm.sub + '</div>' +
          '</div>' +
          '<span class="ow-map-jump-tag">Lihat</span>' +
        '</button>';
    });

    html += '<div class="ow-map-sec-title text-green-700 pt-1.5">6 Bus Listrik BRT Live</div>';
    buses.forEach(b => {
      html +=
        '<button type="button" data-tp-bus="' + b.id + '" class="ow-map-poi">' +
          '<div class="min-w-0 text-left">' +
            '<div class="font-bold text-green-700 truncate">' + b.id + ' · ' + b.corridor + '</div>' +
            '<div class="text-[10px] font-mono-tech text-slate-500">' + b.status + '</div>' +
          '</div>' +
          '<span class="ow-map-jump-tag">Pantau</span>' +
        '</button>';
    });

    mapSideListEl.innerHTML = html;

    mapSideListEl.querySelectorAll('[data-tp-st]').forEach(btn => {
      btn.onclick = () => jumpCameraFromMap(0, 0, btn.dataset.tpSt);
    });
    mapSideListEl.querySelectorAll('[data-tp-lm]').forEach(btn => {
      btn.onclick = () => {
        const lm = LANDMARK_POIS.find(x => x.id === btn.dataset.tpLm);
        if (lm) jumpCameraFromMap(lm.x, lm.z + 26, null, lm.name, lm.sub);
      };
    });
    mapSideListEl.querySelectorAll('[data-tp-bus]').forEach(btn => {
      btn.onclick = () => {
        const latest = window.OpenWorldTraffic ? window.OpenWorldTraffic.getAllBrtSnapshots() : [];
        const b = latest.find(x => x.id === btn.dataset.tpBus);
        if (b) {
          if (b.id === 'TMB-E01') jumpCameraFromMap(0, 0, 'halte-upi');
          else jumpCameraFromMap(b.x, b.z, null, 'Armada ' + b.id, b.corridor + ' • ' + b.status);
        }
      };
    });
  }

  // =========================================================================
  // PEMBANGUNAN TOMBOL HEADER & MODAL PETA KOTA 1:1 SIMETRIS
  // =========================================================================
  function setupHudDomAndEvents() {
    const bar = document.querySelector('header > div:last-child');
    if (bar && !document.getElementById('btn-ow-map')) {
      mapBtnHdr = document.createElement('button');
      mapBtnHdr.id = 'btn-ow-map';
      mapBtnHdr.type = 'button';
      mapBtnHdr.className = 'rf-ctrl-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium transition';
      mapBtnHdr.title = 'Buka Peta Kota Metropolitan Bandung 2,4 × 2,4 km [Tombol M]';
      mapBtnHdr.innerHTML =
        '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
        '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>' +
        '<span>Peta Kota [M]</span>';
      mapBtnHdr.onclick = () => toggleFullMap();

      const quickRow = document.getElementById('hdr-quick-row');
      const drawerBtn = document.getElementById('btn-ctrl-drawer');
      if (quickRow && drawerBtn) quickRow.insertBefore(mapBtnHdr, drawerBtn);
      else bar.appendChild(mapBtnHdr);
    }

    mapModalEl = document.createElement('div');
    mapModalEl.id = 'ow-map-modal';
    mapModalEl.hidden = true;
    mapModalEl.innerHTML =
      '<div class="ow-map-shell" role="dialog" aria-label="Peta Kota Metropolitan Bandung">' +
        '<div class="ow-map-header">' +
          '<div class="flex items-center gap-2.5 min-w-0">' +
            '<span class="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-mono-tech font-bold text-blue-700 shrink-0">2,4 × 2,4 KM</span>' +
            '<div class="truncate">' +
              '<span class="text-sm font-bold text-slate-900">Peta Kota Metropolitan Bandung</span>' +
              '<span class="hidden sm:inline text-xs text-slate-500 ml-2">· Klik titik di peta atau daftar kanan untuk pindah kamera</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" id="ow-map-close" class="px-2.5 py-1 rounded-[7px] bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold shrink-0">Tutup [M]</button>' +
        '</div>' +
        '<div class="ow-map-body">' +
          '<div class="ow-map-stage">' +
            '<canvas id="ow-fullmap-canvas" width="960" height="960"></canvas>' +
          '</div>' +
          '<div class="ow-map-side">' +
            '<div id="ow-map-side-list" class="ow-map-list"></div>' +
          '</div>' +
        '</div>' +
        '<div class="ow-map-footer">' +
          '<div class="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">' +
            '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></i>6 Halte Surya (1:1)</span>' +
            '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2 rounded-sm bg-green-600 inline-block"></i>6 Bus Listrik BRT</span>' +
            '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2.5 rotate-45 bg-amber-500 inline-block"></i>Landmark</span>' +
            '<span class="inline-flex items-center gap-1.5"><i class="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></i>Fokus Kamera</span>' +
          '</div>' +
          '<div id="ow-map-cursor" class="text-[11px] font-mono-tech text-blue-700 font-semibold truncate">' +
            'Kawasan Kampus Setiabudhi · X: 0 m, Z: 0 m' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mapModalEl);

    fullMapCv       = mapModalEl.querySelector('#ow-fullmap-canvas');
    fullMapCtx      = fullMapCv.getContext('2d');
    mapSideListEl   = mapModalEl.querySelector('#ow-map-side-list');
    mapCursorInfoEl = mapModalEl.querySelector('#ow-map-cursor');

    mapModalEl.querySelector('#ow-map-close').onclick = () => toggleFullMap(false);
    mapModalEl.addEventListener('pointerdown', e => {
      if (e.target === mapModalEl) toggleFullMap(false);
    });

    fullMapCv.addEventListener('pointermove', e => {
      const w = canvasEventToWorld(e);
      hoveredTarget = findSnapPoi(w.x, w.z);
      fullMapCv.style.cursor = hoveredTarget ? 'pointer' : 'crosshair';
      if (window.OpenWorld && mapCursorInfoEl) {
        if (hoveredTarget) {
          mapCursorInfoEl.textContent = 'Klik untuk pindah ke: ' + hoveredTarget.label;
        } else {
          const d = window.OpenWorld.getDistrictAt(w.x, w.z);
          mapCursorInfoEl.textContent = d.name + ' • X: ' + Math.round(w.x) + ' m, Z: ' + Math.round(w.z) + ' m';
        }
      }
    });

    fullMapCv.addEventListener('click', e => {
      const w = canvasEventToWorld(e);
      const snap = findSnapPoi(w.x, w.z);
      if (snap) {
        if (snap.type === 'station') {
          jumpCameraFromMap(snap.x, snap.z, snap.id);
        } else {
          jumpCameraFromMap(snap.x, snap.z + 26, null, snap.label, snap.sub);
        }
        return;
      }
      const d = window.OpenWorld ? window.OpenWorld.getDistrictAt(w.x, w.z) : { name: 'Peta Kota' };
      jumpCameraFromMap(w.x, w.z, null, d.name, 'Koordinat Kota (' + Math.round(w.x) + ' m, ' + Math.round(w.z) + ' m)');
    });

    window.addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleFullMap();
      } else if (e.key === 'Escape' && Hud.mapOpen) {
        toggleFullMap(false);
      }
    });
  }

  let sideRefreshAcc = 0;
  function tickOpenWorldHud(dt, t) {
    if (!Hud.mapOpen) return;
    renderFullCityMap(t);
    sideRefreshAcc += dt;
    if (sideRefreshAcc > 0.85) {
      sideRefreshAcc = 0;
      renderMapSidePanel();
    }
  }

  function initOpenWorldStage3Hud() {
    if (typeof scene === 'undefined' || !scene || !window.__refineBridge || !window.OpenWorld || !window.OpenWorld.worldGroup) {
      setTimeout(initOpenWorldStage3Hud, 95);
      return;
    }
    if (mapModalEl) return;

    setupHudDomAndEvents();
    window.__refineBridge.registerTick(tickOpenWorldHud);
  }

  if (document.readyState === 'complete') {
    setTimeout(initOpenWorldStage3Hud, 200);
  } else {
    window.addEventListener('load', () => setTimeout(initOpenWorldStage3Hud, 200));
  }
})();
