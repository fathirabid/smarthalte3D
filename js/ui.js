/**
 * ui.js — Kontrol UI, preset kamera, hotspot, simulasi sensor & stop kontak
 * Smart Solar Bus Stop 3D — Halte Alun-Alun Bandung (Real-Life Urban Implementation)
 * Kelompok 3 • Fisika 5C
 */

// ============================================================
// STATE APLIKASI
// ============================================================
let isNightMode       = false;
let isXrayMode        = false;
let showHotspots      = true;
let showDimensions    = true;
let sidebarOpen       = true;
let activeComponentId = null;
let panicActiveTimer  = 0;
let chargingActiveTimer = 0;

// Animasi kamera halus (LERP)
let cameraAnimating = false;
let targetCamPos = new THREE.Vector3(5.6, 3.5, 6.2);
let targetLookAt = new THREE.Vector3(0, 1.35, 0);

// ============================================================
// TOAST NOTIFIKASI
// ============================================================
let toastTimeout = null;
function showToast(msg) {
  const banner = document.getElementById('toast-banner');
  const text   = document.getElementById('toast-text');
  text.textContent = msg;
  banner.classList.remove('opacity-0', '-translate-y-2');
  banner.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    banner.classList.add('opacity-0', '-translate-y-2');
    banner.classList.remove('opacity-100', 'translate-y-0');
  }, 4500);
}

// ============================================================
// KOORDINATOR SINGLE-ACTIVE-DRAWER & PANDUAN KONTROL BAWAH
// ============================================================
window.closeActiveDrawersExcept = function (keep) {
  if (keep !== 'sidebar' && sidebarOpen) {
    toggleSidebar(false);
  }
  if (keep !== 'charge') {
    const cs = document.getElementById('charge-sim');
    if (cs && !cs.hidden) cs.hidden = true;
  }
  if (keep !== 'stations') {
    const stPop = document.getElementById('ow-station-popover');
    if (stPop && !stPop.hidden) stPop.hidden = true;
  }
  if (keep !== 'right-drawer') {
    const rDrawer = document.getElementById('hdr-drawer-panel');
    const rBtn = document.getElementById('btn-ctrl-drawer');
    if (rDrawer && !rDrawer.hidden) rDrawer.hidden = true;
    if (rBtn) {
      rBtn.setAttribute('aria-expanded', 'false');
      rBtn.classList.remove('rf-info');
    }
  }
  if (keep !== 'cam-guide') {
    const cg = document.getElementById('cam-guide-pop');
    const cgBtn = document.getElementById('btn-cam-guide');
    if (cg && !cg.hidden) cg.hidden = true;
    if (cgBtn) cgBtn.setAttribute('aria-expanded', 'false');
  }
  if (keep !== 'map' && window.OpenWorldHud && window.OpenWorldHud.mapOpen) {
    window.OpenWorldHud.toggleFullMap(false);
  }
};

function toggleCamGuide(ev) {
  if (ev) ev.stopPropagation();
  const pop = document.getElementById('cam-guide-pop');
  const btn = document.getElementById('btn-cam-guide');
  if (!pop || !btn) return;
  const next = pop.hidden;
  if (next) window.closeActiveDrawersExcept('cam-guide');
  pop.hidden = !next;
  btn.setAttribute('aria-expanded', next ? 'true' : 'false');
}

document.addEventListener('pointerdown', e => {
  const pop = document.getElementById('cam-guide-pop');
  const btn = document.getElementById('btn-cam-guide');
  if (pop && !pop.hidden && !pop.contains(e.target) && (!btn || !btn.contains(e.target))) {
    pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') window.closeActiveDrawersExcept('none');
});

// ============================================================
// HOTSPOT 3D & SIDEBAR INSPEKTOR
// ============================================================
function initHotspotsAndSidebar() {
  const hotspotsLayer = document.getElementById('hotspots-layer');
  const componentList = document.getElementById('component-list');

  // Bersihkan jika ada konten sebelumnya
  hotspotsLayer.innerHTML = '';
  componentList.innerHTML = '';

  COMPONENTS_DATA.forEach((comp, index) => {
    // 1. Pin 3D di atas kanvas WebGL (Light Architectural, tanpa neon glow)
    const pin = document.createElement('button');
    pin.id = `pin-${comp.id}`;
    pin.className = [
      'hotspot-pin flex items-center gap-1.5 px-2.5 py-1 rounded-[7px]',
      'bg-white hover:bg-slate-50 text-slate-900 border border-slate-300',
      'text-[11px] font-semibold shadow-sm'
    ].join(' ');
    pin.innerHTML = `
      <span class="relative w-2 h-2 rounded-full pulse-ring"
            style="background-color:#1D4ED8; color:#1D4ED8"></span>
      <span class="whitespace-nowrap">${comp.shortName}</span>
    `;
    pin.onclick = () => selectComponent(comp.id);
    hotspotsLayer.appendChild(pin);

    // 2. Daftar komponen pada panel sidebar kiri
    const itemBtn = document.createElement('button');
    itemBtn.id = `list-btn-${comp.id}`;
    itemBtn.onclick = () => selectComponent(comp.id);
    itemBtn.className = [
      'w-full text-left p-2 rounded-[8px] bg-white hover:bg-slate-50',
      'border border-slate-200 transition flex items-center justify-between gap-2 group'
    ].join(' ');
    itemBtn.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-6 h-6 rounded-[6px] bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center text-[11px] font-mono-tech font-bold shrink-0">
          ${index + 1}
        </span>
        <div class="truncate">
          <div class="text-xs font-semibold text-slate-900 truncate">${comp.shortName}</div>
          <div class="text-[10px] text-slate-500 truncate">${comp.category}</div>
        </div>
      </div>
      <span class="text-[10px] font-mono-tech text-slate-700 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded shrink-0">
        ${comp.powerBadge}
      </span>
    `;
    componentList.appendChild(itemBtn);
  });
}

function updateHotspotsPosition(camera) {
  const layer = document.getElementById('hotspots-layer');
  if (!showHotspots) { layer.style.display = 'none'; return; }
  layer.style.display = 'block';

  const widthHalf  = window.innerWidth  / 2;
  const heightHalf = window.innerHeight / 2;

  COMPONENTS_DATA.forEach(comp => {
    const pin = document.getElementById(`pin-${comp.id}`);
    if (!pin) return;
    const proj = comp.anchor.clone().project(camera);
    if (proj.z > 1) { pin.style.opacity = '0'; pin.style.pointerEvents = 'none'; return; }

    pin.style.left = `${proj.x * widthHalf + widthHalf}px`;
    pin.style.top  = `${-(proj.y * heightHalf) + heightHalf}px`;
    pin.style.opacity = '1';
    pin.style.pointerEvents = 'auto';

    if (activeComponentId === comp.id) {
      pin.style.borderColor     = '#1D4ED8';
      pin.style.backgroundColor = '#EFF6FF';
      pin.style.color           = '#1D4ED8';
      pin.style.boxShadow       = '0 2px 6px rgba(15,23,42,0.12)';
    } else {
      pin.style.borderColor     = '#CBD5E1';
      pin.style.backgroundColor = '#FFFFFF';
      pin.style.color           = '#0F172A';
      pin.style.boxShadow       = '0 1px 3px rgba(15,23,42,0.08)';
    }
  });
}

function selectComponent(id) {
  const comp = COMPONENTS_DATA.find(c => c.id === id || c.aliasId === id);
  if (!comp) return;
  activeComponentId = comp.id;
  if (window.closeActiveDrawersExcept) window.closeActiveDrawersExcept('sidebar');
  switchTab('components');
  if (!sidebarOpen) toggleSidebar(true);

  document.getElementById('detail-category').textContent    = comp.category;
  document.getElementById('detail-category').style.color    = '#1D4ED8';
  document.getElementById('detail-title').textContent       = comp.name;
  document.getElementById('detail-power-badge').textContent = comp.powerBadge;
  document.getElementById('detail-desc').textContent        = comp.description;

  document.getElementById('detail-specs').innerHTML = comp.specs.map(s => `
    <div class="bg-white rounded-[6px] p-2 border border-slate-200">
      <div class="text-slate-500 text-[10px]">${s.label}</div>
      <div class="font-mono-tech font-semibold text-slate-900 mt-0.5">${s.value}</div>
    </div>
  `).join('');

  const actionContainer = document.getElementById('detail-action-container');
  if (comp.actionLabel && comp.actionFn) {
    actionContainer.classList.remove('hidden');
    actionContainer.innerHTML = `
      <button onclick="${comp.actionFn}()"
        class="w-full py-2 px-3 rounded-[7px] text-xs font-semibold text-blue-700
               bg-blue-50 hover:bg-blue-100 border border-blue-200
               flex items-center justify-center gap-1.5 transition">
        <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
        </svg>
        <span>${comp.actionLabel}</span>
      </button>`;
  } else {
    actionContainer.classList.add('hidden');
    actionContainer.innerHTML = '';
  }

  COMPONENTS_DATA.forEach(c => {
    const btn = document.getElementById(`list-btn-${c.id}`);
    if (btn) {
      btn.style.borderColor     = c.id === comp.id ? '#1D4ED8' : '#E2E8F0';
      btn.style.backgroundColor = c.id === comp.id ? '#EFF6FF' : '#FFFFFF';
    }
  });

  targetCamPos.copy(comp.camPos);
  targetLookAt.copy(comp.camTarget);
  cameraAnimating = true;
}

// ============================================================
// PRESET KAMERA
// ============================================================
const CAMERA_PRESETS = {
  perspective: { pos: new THREE.Vector3(5.6, 3.5, 6.2),     target: new THREE.Vector3(0, 1.35, 0) },
  pids:        { pos: new THREE.Vector3(0.0, 2.05, 2.15),   target: new THREE.Vector3(0.0, 2.24, 0.18) },
  socket:      { pos: new THREE.Vector3(-1.10, 1.20, 0.45), target: new THREE.Vector3(-1.58, 0.96, -0.88) },
  cctv:        { pos: new THREE.Vector3(-1.35, 2.15, 1.95), target: new THREE.Vector3(-0.35, 1.55, -0.20) },
  solar:       { pos: new THREE.Vector3(2.8, 5.1, -3.6),    target: new THREE.Vector3(0, 2.95, -0.1) },
  iot:         { pos: new THREE.Vector3(-1.35, 1.75, 0.70), target: new THREE.Vector3(-2.28, 1.56, -0.96) },
  front:       { pos: new THREE.Vector3(0, 1.9, 6.8),       target: new THREE.Vector3(0, 1.45, 0) },
  side:        { pos: new THREE.Vector3(3.35, 1.85, 2.95),  target: new THREE.Vector3(1.92, 0.55, 0.45) },
};

function setCameraPreset(preset, btnEl) {
  activeComponentId = null;
  const selected = CAMERA_PRESETS[preset] || CAMERA_PRESETS.perspective;
  targetCamPos.copy(selected.pos);
  targetLookAt.copy(selected.target);
  cameraAnimating = true;

  const targetBtn = btnEl || document.querySelector(`.preset-btn[data-preset="${preset}"]`);
  document.querySelectorAll('.preset-btn').forEach(btn => {
    const isActive = btn === targetBtn || btn.dataset.preset === preset;
    btn.classList.toggle('is-active', isActive);
    btn.classList.toggle('bg-cyan-600', isActive);
  });
}

// ============================================================
// TOGGLE MODE SIMULASI (SVG MONOKROM 16PX, STROKE 1.75)
// ============================================================
const SVG_SUN_ICON = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>';
const SVG_MOON_ICON = '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>';

function toggleTimeMode() {
  isNightMode = !isNightMode;
  const btn   = document.getElementById('btn-time-mode');
  const icon  = document.getElementById('time-icon');
  const label = document.getElementById('time-label');

  if (isNightMode) {
    icon.innerHTML = SVG_MOON_ICON;
    label.textContent = 'Mode Malam (Radar Aktif)';
    btn.className = 'rf-ctrl-btn rf-info flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold transition';
    showToast('Mode Malam: Sensor LDR mendeteksi gelap. Radar microwave aktif menyalakan penerangan linier saat ada penumpang.');
  } else {
    icon.innerHTML = SVG_SUN_ICON;
    label.textContent = 'Mode Siang (Panen PLTS 1,4 kWp)';
    btn.className = 'rf-ctrl-btn rf-info flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-semibold transition';
    showToast('Mode Siang: Array panel surya 1,4 kWp aktif mengisi baterai LiFePO4 dan menyuplai seluruh beban halte.');
  }
  applyEnvironmentLighting();
}

function toggleXrayMode() {
  isXrayMode = !isXrayMode;
  const btn = document.getElementById('btn-xray-mode');
  if (btn) {
    btn.classList.toggle('rf-info', isXrayMode);
  }
  if (isXrayMode) {
    showToast('Mode X-Ray Kelistrikan: Menampilkan jalur kabel pipa konduit EMT & aliran daya antar perangkat halte.');
  }
  applyMaterialModes(false, isXrayMode);
}

function toggleHotspots() {
  showHotspots = !showHotspots;
  const btn = document.getElementById('btn-pins-mode');
  if (btn) btn.classList.toggle('rf-info', showHotspots);
}

function toggleDimensions() {
  showDimensions = !showDimensions;
  if (typeof dimensionsGroup !== 'undefined' && dimensionsGroup) {
    dimensionsGroup.visible = showDimensions;
  }
  const btn = document.getElementById('btn-dim-mode');
  if (btn) {
    btn.classList.toggle('rf-info', showDimensions);
    showToast(showDimensions
      ? 'Anotasi Dimensi 3D Aktif: Panjang (6,00 m), Lebar (2,65 m), Tinggi (3,10 m), dan Ramp Disabilitas (1,60 m).'
      : 'Anotasi Dimensi 3D Disembunyikan.');
  }
}

function toggleSidebar(force) {
  const next = typeof force === 'boolean' ? force : !sidebarOpen;
  if (next && window.closeActiveDrawersExcept) {
    sidebarOpen = true;
    window.closeActiveDrawersExcept('sidebar');
  } else {
    sidebarOpen = next;
  }
  const sidebar = document.getElementById('left-sidebar');
  const chevron = document.getElementById('sidebar-chevron');
  const btn = document.getElementById('btn-toggle-sidebar');
  if (btn) btn.setAttribute('aria-expanded', sidebarOpen ? 'true' : 'false');
  if (sidebarOpen) {
    sidebar.style.transform = 'translateX(0)';
    sidebar.style.opacity = '1';
    sidebar.style.pointerEvents = 'auto';
    chevron.style.transform = 'rotate(0deg)';
  } else {
    sidebar.style.transform = 'translateX(-115%)';
    sidebar.style.opacity = '0';
    sidebar.style.pointerEvents = 'none';
    chevron.style.transform = 'rotate(180deg)';
  }
}

function switchTab(tabName) {
  const isComp = tabName === 'components';
  document.getElementById('panel-components').classList.toggle('hidden', !isComp);
  document.getElementById('panel-energy').classList.toggle('hidden', isComp);
  const activeClass   = 'py-1.5 px-2.5 rounded-[7px] text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 transition';
  const inactiveClass = 'py-1.5 px-2.5 rounded-[7px] text-xs font-medium text-slate-600 border border-transparent hover:text-slate-900 hover:bg-white transition';
  document.getElementById('tab-components').className = isComp ? activeClass : inactiveClass;
  document.getElementById('tab-energy').className     = isComp ? inactiveClass : activeClass;
}

// ============================================================
// SIMULASI RADIASI SURYA SKALA RIIL (BANDUNG)
// ============================================================
function setShadingScenario(factor, btnEl) {
  document.querySelectorAll('.shade-btn').forEach(b => {
    b.className = 'shade-btn py-1.5 px-2 rounded-[6px] text-[11px] font-mono-tech font-medium bg-white text-slate-700 border border-slate-200 hover:border-blue-300';
  });
  if (btnEl) btnEl.className = 'shade-btn py-1.5 px-2 rounded-[6px] text-[11px] font-mono-tech font-semibold bg-blue-50 text-blue-700 border border-blue-300';

  // Perhitungan: Kapasitas PLTS 1.400 Wp × GHI 5,01 kWh/m²/hari × faktor bayangan × efisiensi sistem 80%
  const effectiveHarvestWh = Math.round(SOLAR_DATA.panel_wp * (SOLAR_DATA.ghi_avg * 0.85) * factor);
  const balancePct = Math.round(((effectiveHarvestWh - SOLAR_DATA.load_wh) / SOLAR_DATA.load_wh) * 100);
  const sign = balancePct >= 0 ? `+${balancePct}%` : `${balancePct}%`;

  const outEl = document.getElementById('solar-yield-output');
  outEl.textContent = `${(effectiveHarvestWh / 1000).toFixed(2).replace('.', ',')} kWh/hari (${balancePct >= 0 ? 'Surplus' : 'Defisit'} ${sign})`;
  outEl.className = `font-mono-tech font-bold text-xs ${balancePct >= 0 ? 'text-green-700' : 'text-amber-700'}`;
}

// ============================================================
// SIMULASI FITUR KOMPONEN RIIL
// ============================================================
function triggerChargingDemo() {
  selectComponent('socket');
  chargingActiveTimer = 5.0;
  if (chargingLedRing) {
    chargingLedRing.material.color.setHex(0x10b981);
  }
  showToast('PENGISIAN AKTIF: Perangkat penumpang terhubung ke Stop Kontak 220V AC & USB-C Power Delivery 30W.');
}

function triggerCctvDemo() {
  selectComponent('cctv');
  if (typeof cctvFovGroup !== 'undefined' && cctvFovGroup && cctvFovGroup.children[0]) {
    const cone = cctvFovGroup.children[0];
    cone.material.opacity = 0.18;
    setTimeout(() => { if (cone && cone.material) cone.material.opacity = 0.055; }, 5000);
  }
  showToast('CCTV 4K INTERIOR AKTIF: Kamera memantau pengguna di ruang tunggu, bangku prioritas, area kursi roda & stasiun pengisian daya.');
}

function triggerPirDemo() {
  if (!isNightMode) toggleTimeMode();
  if (shelterCeilingLight) shelterCeilingLight.intensity = 3.2;
  showToast('SENSOR RADAR MICROWAVE TERPICU: Kehadiran penumpang terdeteksi. Lampu linier LED plafon otomatis menyala terang 100%.');
}

function triggerPanicDemo() {
  selectComponent('panic');
  panicActiveTimer = 5.0;
  showToast('DARURAT SOS TERPICU: Tombol bantuan ditekan! Lampu strobo berkedip, sirene aktif, dan terhubung langsung ke Dishub & Polisi 112.');
}
