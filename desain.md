# PROJECT SKILLS & AGENT INSTRUCTIONS: SMART SOLAR BUS STOP 3D (JS & UI ARCHITECTURE)

Dokumen ini adalah panduan teknis wajib bagi AI Coding Agent untuk pengembangan dan pemeliharaan kode **Smart Solar Bus Stop 3D — Halte UPI Bandung** (Kelompok 3, Fisika 5C)[cite: 34, 39].

---

## 1. Peta Modul JavaScript & Aturan Eksekusi
Urutan pemuatan skrip di HTML wajib dipertahankan sebagai berikut[cite: 34]:
1. `js/components.js` — Data spesifikasi teknis, koordinat kamera fokus, dan `SOLAR_DATA` (`1.400 Wp`, beban `2.386 Wh/hari`, baterai `4.800 Wh`)[cite: 34, 39].
2. `js/textures.js` — Generator tekstur prosedural Canvas 2D dan layar PIDS `1280×720`[cite: 34, 44].
3. `js/model.js` — Konstruksi geometri dasar halte (`buildBusStopModel`), rangka H-beam, PLTS, dan konduit EMT[cite: 34, 41].
4. `js/ui.js` — Manajemen *state* UI, hotspot 3D, preset kamera, dan *toast banner*[cite: 34, 45].
5. `js/main.js` — Inisialisasi Three.js `r128`, pencahayaan, dan *main animation loop*[cite: 34, 40].
6. `js/refine.js` — Patch tahap 1 (anotasi dimensi teknis, kanstin & handrail sesuai Permen PUPR 14/2017)[cite: 34, 42].
7. `js/refine2.js` — Patch tahap 2 (pergeseran halte $\Delta Z = -0.45\text{ m}$, jembatan boarding $90^\circ$, SOS tiang tengah + sirene atap, Warning Touch, dan simulator charger interaktif)[cite: 34, 43].

### Aturan Kritis Pemeliharaan Kode:
* **Waspadai Monkey-Patching di `refine2.js`:** Fungsi `toggleHotspots`, `toggleXrayMode`, `triggerPanicDemo`, `triggerChargingDemo`, dan `updateLcdDisplay` ditimpa (*overridden*) oleh `refine2.js` saat runtime[cite: 42, 43]. Jika memodifikasi perilaku fitur tersebut, perbarui implementasinya di `refine2.js` (atau gabungkan secara bersih) agar tidak tertimpa saat halaman dimuat[cite: 43].
* **Jangan Ubah Koordinat Revisi Tahap 2h:** Pertahankan seluruh pergeseran koordinat di `repositionShelterAndFloor()` (`DZ_SHELTER = -0.45`, papan nama atap di `Y = 3.36, Z = 0.82`, kotak SOS di tiang tengah `X = 0`, plakat peringatan di `X = +0.26`, poster KTR di `X = -0.38`)[cite: 43].
* **Kompatibilitas Three.js r128:** Gunakan hanya API yang didukung Three.js `r128`[cite: 34, 40]. Dilarang memakai `CapsuleGeometry` atau `ShaderMaterial` versi modern yang tidak kompatibel[cite: 36].

---

## 2. Perbaikan Teknis Wajib (Refactoring & Bug Prevention)
Saat melakukan *refactoring* atau penambahan fitur pada file JS, agent wajib menerapkan standar berikut:

1. **Satu Loop Animasi (`requestAnimationFrame`):**
   * Jangan menambah `requestAnimationFrame` baru yang terpisah dari `animate()` di `main.js`[cite: 40]. Jika menyatukan loop `startTick()` milik `refine2.js`, panggil fungsi *tick* (`alarmTick`, `sosTick`, `assistTick`, `chargeStep`) langsung di dalam `animate()`[cite: 40, 43].
2. **Hapus `window.event` yang Deprecated:**
   * Pada `setCameraPreset(preset)` di `ui.js`, ganti pengecekan `window.event.currentTarget` dengan pencocokan atribut `data-preset` atau parameter elemen tombol secara eksplisit[cite: 45].
3. **Manajemen Memori WebGL (`dispose`):**
   * Setiap kali mengganti `mesh.geometry` atau `mesh.material` (terutama saat memperbarui layar kanvas di simulator charger `rebuildDevice()`), wajib memanggil `.dispose()` pada geometri, material, dan `CanvasTexture` lama untuk mencegah kebocoran memori GPU[cite: 43].
4. **Web Audio API Safe Unlock:**
   * Seluruh efek suara (chime pengumuman bus, buzzer Warning Touch, sirene SOS) wajib melalui helper `audio()` di `refine2.js` yang mengecek `soundOn` dan memanggil `actx.resume()` hanya setelah ada interaksi pengguna (*click/pointerup*)[cite: 43].

---

## 3. Aturan Visual & Anti-AI Slop (Urban Transit Telemetry)
Seluruh elemen HTML (`index_2.html`), CSS (`style.css`, `refine.css`), maupun tekstur Canvas 2D (`textures.js`, `refine2.js`) wajib mematuhi estetika **Telemetry HUD Minimalist**:

* **Palet Warna Terkunci (Selaras `refine.css`):**
  * Latar HUD: `rgba(14, 17, 24, 0.88)` dengan garis tepi `1px solid rgba(255, 255, 255, 0.10)`[cite: 37].
  * Teks Utama: `#e6e9ef` | Teks Sekunder: `#8b95a5`[cite: 37].
  * Aksen Tunggal Aktif: `#38bdf8` (Cyan telemetri)[cite: 37].
  * Status Darurat (SOS / Warning Touch): `#ef4444` (Merah)[cite: 37].
* **Tipografi:**
  * Gunakan `'Space Grotesk'` atau `'Plus Jakarta Sans'` untuk teks UI (ganti `Inter` di `index_2.html` dan `style.css`)[cite: 34, 38].
  * Gunakan `'JetBrains Mono'` (`.font-mono-tech`) dengan `font-variant-numeric: tabular-nums` untuk semua angka daya (`W`, `Wh`, `kWp`), dimensi (`m`), waktu, dan koordinat[cite: 34, 38].
* **Daftar Larangan Keras (Negative Constraints):**
  1. **NO EMOJIS ANYWHERE:** Dilarang keras memakai karakter emoji di tombol HTML (`index_2.html`), tombol dinamis JS (`refine2.js`), notifikasi `showToast()` (`ui.js` & `refine2.js`), maupun teks kanvas (`sosCautionBoardTexture`, `sosFlapTexture`, `plateTexture`)[cite: 34, 43, 45].
     * *Solusi HTML/UI:* Gunakan ikon SVG inline (`width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"`).
     * *Solusi Canvas 2D:* Gunakan fungsi ikon vektor yang sudah tersedia di `textures.js` (`drawWarningTriangle`, `drawWheelchairIcon`, `drawBusIcon`, `drawBoltIcon`, `drawSunIcon`)[cite: 44].
  2. **NO HEAVY SHADOWS OR GRADIENTS:** Hapus kelas Tailwind `shadow-xl`, `shadow-2xl`, `bg-gradient-to-br`, dan `rounded-2xl` pada kartu UI; gunakan permukaan datar dengan `border` `1px` dan `rounded-[10px]`[cite: 34, 37].
  3. **NO OVERLAPPING HUD:** Pastikan tombol *"Panel Teknis Real-Life"* dan `#left-sidebar` selalu dihitung posisinya di bawah kartu judul melalui `layoutUi()` di `refine2.js`[cite: 35, 37, 43].