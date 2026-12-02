# Progres: Smart Solar Bus Stop 3D — Halte UPI Bandung

Kelompok 3 · Fisika 5C · Tahap 2 (revisi dan simulasi interaktif)
Tanggal: 21 November 2026

## Struktur file

| File | Peran |
|---|---|
| `components.js` | Data komponen dan spesifikasi |
| `textures.js` | Tekstur prosedural, layar PIDS |
| `model.js` | Model 3D utama |
| `ui.js` | Kontrol UI, preset kamera, demo |
| `main.js` | Scene, cahaya, animation loop |
| `refine.js` | Patch tahap 1 (dimensi, ubin taktil, konduit, ramp) |
| **`refine2.js`** | **Patch tahap 2 (file baru, dimuat paling akhir)** |
| **`ow-world.js`** | **Kota terbuka 2,4 km × 2,4 km, tekstur prosedural, kloning 6 halte, registry `OpenWorld`** |
| **`ow-traffic.js`** | **AI lalu lintas kota, spesifikasi kendaraan terverifikasi, koridor BRT** |
| **`ow-hud.js`** | **HUD kota, Peta Kota 1:1 (`[M]`), popover halte** |

Urutan script di `index.html`: components, textures, model, ui, main, refine, refine2, **ow-world, ow-traffic, ow-hud**.

## Selesai di tahap 2

### Perbaikan model
- [x] Braket diagonal yang menggantung di kolom depan dan belakang dihapus. Diganti penyangga yang menyambung ke rafter.
- [x] CCTV dome 360° dipasang dengan pipa dan plat plafon, dipindah ke atas bangku, dan lensanya berputar pelan. Fungsinya dijelaskan di data komponen CCTV.
- [x] Kaki bangku diseragamkan: 3 portal-H identik di bawah sekat armrest.
- [x] Tempat sampah dipindah ke depan-kiri peron (`BIN_POS` di `refine2.js`).
- [x] Jalan diperlebar jadi 2 lajur, ditambah zebra cross, trotoar seberang, dan zona naik kursi roda.

### X-Ray kabel
- [x] 8 label komponen dengan garis penunjuk, tidak terpotong.
- [x] 5 label sirkuit.
- [x] Tabel info kabel (jalur, tegangan, kabel, proteksi, daya) di kanan bawah saat X-Ray aktif.

### Simulasi interaktif
- [x] Klik ubin peringatan taktil di tepi peron → buzzer dan lampu tepi berkedip.
- [x] Klik tombol SOS → tombol menekan dan sirene berbunyi.
- [x] Tombol header **Uji Buzzer** dan **Suara** (mute).
- [x] Layar PIDS 30 fps dengan strip bawah bergilir (bus mendekat, status, energi).
- [x] Panel simulasi charger: pilih perangkat dan port, baterai naik live, pengisian melambat di atas 80%.

## Revisi lanjutan (tahap 2b)

- [x] Menu simulasi kanan atas disusun vertikal (`refine.css`).
- [x] Tombol "Panel Teknis Real-Life" dan sidebar kini selalu berada di bawah kartu judul, posisinya dihitung otomatis (`layoutUi` di `refine2.js`), jadi tidak menumpuk.
- [x] Warning Touch bisa dinyalakan dan dimatikan (tombol menu, klik ubin kuning, atau tombol di panel komponen). Desain lampu diganti: 13 modul LED tertanam di kanstin dengan efek gelombang, 2 unit strobo + sensor ultrasonik + buzzer di kolom depan, dan pita zona deteksi di lantai.
- [x] Tempat sampah dipindah ke kiri rambu halte, satu garis; rambu digeser sedikit ke kanan.
- [x] Tombol panggil bantuan disabilitas bisa disimulasikan: lampu status, suara, banner di layar PIDS, dan jembatan boarding turun.
- [x] Komponen "Warning Touch" ditambahkan ke daftar panel teknis; aksi simulasi bantuan ditambahkan ke komponen Aksesibilitas.

Cek manual tambahan: tampilan menu vertikal di layar kecil, tinggi unit strobo (1,95 m) terhadap SOS dan CCTV, jembatan boarding saat terlipat, dan ucapan suara "Permintaan bantuan diterima" (bergantung pada dukungan suara Indonesia di browser).

## Revisi lanjutan (tahap 2c)

- [x] Warning Touch dipindah ke tiang tengah (x = 0, di bawah layar PIDS, tinggi 1,78 m) dengan visor dan baut anti-vandal. Ubin di tepi peron tidak lagi bisa diklik; yang bisa diklik hanya unit di tiang tengah dan tombol menu. Modul LED kanstin tetap ada sebagai lampu keluaran yang menyala rata dengan lantai, tanpa tombol.
- [x] Lampu sirene SOS diganti beacon berputar: reflektor di dalam kubah, 2 beam cahaya bersilang, 2 spotlight yang menyapu lantai dan dinding, dengan spin-up dan spin-down.
- [x] Pengumuman bus ala stasiun kereta (tombol menu "Pengumuman Bus"): chime 3 nada, suara bahasa Indonesia, banner di layar PIDS. Urutan per bus: akan tiba, tiba, berangkat, lalu bus berikutnya.
- [x] Penjelasan ubin taktil di ujung atas ramp (ubin peringatan 3 buah melintang + ubin pemandu).

Cek manual tambahan: unit di tiang tengah tidak tertutup layar PIDS dari sudut depan, sapuan cahaya SOS terlihat jelas siang dan malam, dan suara pengumuman (bergantung pada suara bahasa Indonesia di browser; tanpa itu, chime dan banner tetap jalan).

## Revisi lanjutan (tahap 2d)

- [x] Koreksi: yang dipindah ke tiang tengah adalah **tombol SOS**, bukan Warning Touch. SOS kini di muka tiang tengah (x = 0), lengkap dengan lampu sirene, konduit baru, dan label X-Ray.
- [x] Warning Touch dikembalikan ke tepi peron (2 unit di kolom depan, ubin kuning bisa diklik).
- [x] Notifikasi (toast) digeser ke bawah agar tidak mepet kartu judul (`refine.css`).
- [x] Teks berjalan di layar PIDS diperbarui: SOS "di tiang tengah halte" (`textures.js`, 1 baris).
- [x] Ubin peringatan cabang ke SOS lama (x = 2,70; z = 0,60) disembunyikan.

Catatan desain: bangku berada di depan tiang tengah, jadi tombol SOS perlu celah akses untuk pengguna kursi roda (usulan: celah di bangku atau jalur ubin pemandu ke tiang tengah). Belum dikerjakan.

## Revisi lanjutan (tahap 2e)

- [x] Lampu sirene SOS dipindah ke atap pojok kanan: LED bar ala ambulans (8 modul berkedip bergantian), 2 beacon berputar di kedua ujung, beam cahaya, dan 2 spotlight yang menyapu peron dan jalan. Kotak SOS di tiang tengah tetap menjadi tombolnya.
- [x] SOS bisa dinyalakan dan dimatikan: klik pertama menyalakan sirene dan lampu, klik kedua mematikannya.
- [x] Tampilan awal bersih: Pin 3D, Dimensi 3D, dan panel teknis tidak aktif saat halaman dibuka. Tombol CCTV 4K dan Uji Stop Kontak tidak lagi berwarna aktif. Tombol Pin 3D sekarang berubah tampilan saat dinyalakan.
- [x] Kabel dirapikan: talang ladder dengan 5 jalur paralel (tidak lagi bertumpuk), klem tiap 55 cm, pita warna per sirkuit, kotak sambung hanya di titik nyata (kombiner PV, sambungan T, ujung beban), jalur SOS ke tombol dan ke sirene atap, partikel energi mengikuti jalur baru.

Cek manual tambahan: posisi LED bar di atap dari sudut depan dan samping, jalur kabel di X-Ray tidak menembus rangka, dan tombol menu di awal (tidak ada yang menyala selain Mode Siang).

## Revisi lanjutan (tahap 2f)

- [x] **Box Darurat & Peringatan SOS Disamping (Tidak Ketiban)**:
  - Kotak darurat merah SOS terpasang rapi di muka tiang tengah ($X = 0$) dengan lis kuning pelindung dan penutup pelindung mika transparan (*safety lift cover*) yang terangkat otomatis saat darurat aktif.
  - Papan plakat peringatan (*caution signboard*) diletakkan **di samping kanan kotak SOS** ($X = +0,26\text{ m}, Y = 1,25\text{ m}$) diikat braket baja ke tiang tengah, sehingga **100% tidak tertutup (tidak ketiban)** oleh kotak merah.
  - Teks plakat lengkap: *"⚠️ PERINGATAN: TOMBOL DARURAT (EMERGENCY 112) · HATI-HATI JANGAN PENCET SEMBARANGAN · HANYA UNTUK KONDISI DARURAT · DILARANG DIMAINKAN"*, dilengkapi 3 langkah panduan visual berpenomoran.
  - Tombol jamur merah mengunci posisi tertekan (*latching*) saat SOS aktif, dan indikator LED ganda (hijau standby / merah darurat kedip).
- [x] **Peringatan Warning Touch**:
  - Plakat unit sensor tepi peron di kedua kolom depan diperbarui dengan lis chevron dan peringatan: *"⚠️ PERINGATAN: SENSOR TEPI PERON · JANGAN DISENTUH / DIPENCET SEMBARANGAN"*.
  - Notifikasi toast mengklarifikasi bahwa sensor bekerja otomatis mendeteksi batas aman peron.
- [x] **Poster Dilarang Merokok Di Samping Kiri Tiang (Bebas dari UI)**:
  - Poster dilarang merokok diposisikan di kaca sebelah kiri tiang tengah ($X = -0,38\text{ m}, Y = 1,35\text{ m}$), pas di samping tiang tengah dan **tidak tertutup (tidak ketiban)** oleh tombol UI *Panel Teknis* di pojok kiri atas.
  - Desain poster resmi Kawasan Tanpa Rokok (KTR) lengkap dengan Perda Kota Bandung No. 11/2021 dan sanksi denda Rp 50.000.000.

## Revisi lanjutan (tahap 2g)

- [x] **Jembatan Boarding Disabilitas Buka-Tutup 90°**:
  - Pelat jembatan lipat boarding disabilitas (`bridgePivot` di $X = 1,88\text{ m}$) diatur dengan batas sudut rotasi $90^\circ$ penuh:
    - **Kondisi terlipat (stowed)**: $STOW = -90^\circ$ ($-\pi/2$ rad), pelat berdiri tegak lurus vertikal sebagai pagar pengaman (*kickplate safety barrier*) di bibir peron saat tidak ada bus.
    - **Kondisi terbuka (deployed)**: $DEPLOY = 0^\circ$ ($0.0$ rad), pelat rebah rata sempurna secara horizontal menjembatani celah peron ke ambang pintu bus.
    - Sudut ayun perpindahan dari tegak vertikal hingga mendatar adalah persis $90^\circ$.
- [x] **Halte Dimundurkan & Lantai/Floor Diperbesar (Koridor Jalan Luas)**:
  - **Halte dimundurkan**: Seluruh struktur halte (kolom H-beam portal depan & belakang, atap kanopi PLTS, kaca belakang & samping, bangku penumpang, kabinet daya IP66, stasiun stop kontak, TV PIDS, kamera CCTV, lampu LED linier plafon, wiring ladder, kotak SOS, papan plakat peringatan, dan dudukan kursi roda) dimundurkan ke arah belakang ($-Z$) sebesar $\Delta Z = -0,45\text{ m}$.
  - **Lantai peron diperbesar**:
    - Plat dasar peron (`platformBase`) diperbesar dari $7,60\text{ m} \times 3,40\text{ m}$ menjadi $8,20\text{ m} \times 4,15\text{ m}$ (tebal $0,15\text{ m}$), melebar ke belakang hingga $Z = -2,45\text{ m}$ dan ke samping kiri hingga $X = -4,60\text{ m}$.
    - Permukaan paving atas (`platformTop`) diperbesar menjadi $8,16\text{ m} \times 4,11\text{ m}$ dengan skala tekstur paver yang disesuaikan secara proporsional.
    - Sisi depan peron tetap terkunci di $Z = +1,70\text{ m}$ sehingga kerb kanstin, saluran drainase, serta dek & jembatan boarding bus tetap presisi menyambut kedatangan bus di tepi jalan raya.
  - **Manfaat sirkulasi ruang tunggu**:
    - Tercipta koridor pejalan kaki depan yang sangat lapang ($1,11\text{ m}$ ruang bersih di depan tiang depan, dan $1,54\text{ m} - 2,65\text{ m}$ di depan bangku tunggu).
    - Calon penumpang yang berdiri saat halte penuh tidak lagi berdesakan atau menghalangi sirkulasi jalan.
    - Penumpang leluasa berjalan memanjang menuju tempat sampah pilah di sisi kiri peron maupun ke ramp disabilitas di sisi kanan tanpa terhalang tiang atau bangku.
  - **Sinkronisasi sistem**:
    - Ubin taktil pemandu interior dan percabangannya otomatis ikut bergeser selaras dengan halte, ditambah ubin pemandu penghubung baru dari koridor utama ke tanjakan boarding.
    - Seluruh preset kamera, hotspot pin 3D, target sensor ultrasonik Warning Touch, kabel simulasi charger gawai, serta lampu sorot darurat disinkronkan secara mulus.

## Revisi lanjutan (tahap 2h)

- [x] **Papan Nama Halte / Plang Halte Tidak Lagi Tenggelam**:
  - **Papan Nama Fasad Atap ("HALTE UPI")**: Dinaikkan ke $Y = 3,36\text{ m}$ dan diposisikan di $Z = 0,82\text{ m}$. Keempat kaki pedestal baja penopangnya kini bertengger kokoh tepat di atas balok fascia depan, sehingga bodi plang, lis bingkai, dan muka teks neon menyala "HALTE UPI BANDUNG" berdiri gagah, 100% bebas dari bibir talang/fascia kanopi miring, dan tidak lagi tenggelam/tertutup dari semua sudut pandang kamera (baik tampak depan lurus maupun perspektif miring). Lampu aksen spotlight `signPointLight` ikut diposisikan presisi di $(0, 3,42, 1,05)$ untuk menyinari papan nama secara dramatis.
  - **Tiang Rambu Bus Stop Samping Kiri ("HALTE")**: Pelat dasar dan cincin baut penambat dinaikkan ke $Y = 0,185\text{ m}$ ($5\text{ mm}$ di atas permukaan paving peron) pada koordinat $(X = -3,18\text{ m}, Z = 0,71\text{ m})$. Rambu berdiri kokoh dan rapi berdampingan dengan tempat sampah pilah tanpa ada bagian dasar yang tenggelam atau terpotong oleh ubin paving lantai.
- [x] **Penyesuaian Stiker Info Disabilitas, Barcode QR & Regulasi Sesuai Posisi Halte Baru**:
  - Seluruh stiker informasi dan keselamatan yang sebelumnya tertinggal di koordinat lama kini diselaraskan mengikuti pergeseran halte ($\Delta Z = -0,45\text{ m}$):
    1. **Stiker Kursi Prioritas (Wheelchair Icon) di Kaca Belakang**: Digeser dari $Z = -1,104\text{ m}$ ke $Z = -1,554\text{ m}$ ($X = 0,93\text{ m}, Y = 1,40\text{ m}$), kini menempel presisi di permukaan kaca belakang tepat di atas bangku prioritas (tidak lagi melayang $45\text{ cm}$ di udara).
    2. **Stiker Ruang Kursi Roda / Disabilitas di Kaca Belakang**: Digeser dari $Z = -1,104\text{ m}$ ke $Z = -1,554\text{ m}$ ($X = 1,96\text{ m}, Y = 1,52\text{ m}$), menempel presisi di dinding kaca belakang zona kursi roda.
    3. **Stiker Barcode / QR Code Informasi Halte**: Digeser dari $Z = 0,98\text{ m}$ ke $Z = 0,53\text{ m}$ ($X = -2,67\text{ m}, Y = 1,18\text{ m}$), menempel sempurna di flens tiang kolom depan-kiri.
    4. **Stiker Rambu Arah Boarding Bus**: Digeser dari $Z = 0,98\text{ m}$ ke $Z = 0,53\text{ m}$ ($X = 2,67\text{ m}, Y = 1,68\text{ m}$), menempel sempurna di flens tiang kolom depan-kanan.
    5. **Stiker Kawasan Tanpa Rokok (KTR)**: Disesuaikan di kaca kiri tiang tengah ($X = -0,38\text{ m}, Y = 1,35\text{ m}, Z = -1,554\text{ m}$), bersih dan tidak bertabrakan dengan kotak SOS maupun plakat peringatan.
    6. **Bercak / Noda Air Lantai**: Noda pemakaian interior halte ikut diselaraskan mundur agar tetap berada di bawah kanopi halte.

## Pembersihan & Refactoring Arsitektur UI/JS (tahap 3 — sesuai `desain.md`)

- [x] **Eliminasi Emoji (No Emojis Anywhere) -> Ikon SVG Inline & Vektor Canvas 2D**:
  - Seluruh karakter emoji pada tombol header & footer di `index.html`, tombol dinamis `setupHeaderButtons()` di `js/refine2.js`, serta tombol aksi komponen di `js/ui.js` telah diganti dengan ikon SVG inline presisi (`width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"`).
  - Seluruh pesan notifikasi `showToast()` di `js/ui.js` dan `js/refine2.js` dibersihkan dari karakter emoji.
  - Seluruh tekstur kanvas peringatan di `js/refine2.js` (`sosCautionBoardTexture`, `sosFlapTexture`, `plateTexture`) kini menggunakan fungsi gambar vektor `drawWarningTriangle()` dari `js/textures.js` (bebas emoji).
- [x] **Tipografi Telemetry HUD (`Space Grotesk` + `JetBrains Mono`)**:
  - Mengganti font `Inter` menjadi `Space Grotesk` + `JetBrains Mono` pada `index.html`, `css/style.css`, `js/textures.js`, `js/refine.js`, dan `js/refine2.js`.
  - Menambahkan `font-variant-numeric: tabular-nums` pada `.font-mono-tech` dan elemen metrik numerik (`W`, `Wh`, `kWp`, `%`, `m`).
- [x] **Perbaikan Teknis & Pencegahan Bug (`js/ui.js`, `js/main.js`, `js/refine.js`, `js/refine2.js`)**:
  - **Hapus `window.event`**: `setCameraPreset(preset, btnEl)` di `js/ui.js` kini mencocokkan atribut `data-preset` dan referensi elemen tombol secara eksplisit.
  - **Satu Loop `requestAnimationFrame`**: `startTick()` di `js/refine2.js` disatukan ke dalam `animate()` di `js/main.js` melalui hook `window.onRefineTick`, menghilangkan duplikasi loop animasi.
  - **Manajemen Memori WebGL (`.dispose()`)**: Memastikan pemanggilan `.dispose()` pada `geometry`, `material`, dan `CanvasTexture` lama (`rebuildDevice()`, `widenRoad()`, dan `refine.js`).
  - **Web Audio API Safe Unlock**: Helper `audio()` di `js/refine2.js` menunggu interaksi pengguna pertama (`click`, `pointerup`, `keydown`) sebelum menginisialisasi/melanjutkan `AudioContext`.
  - **Pembersihan Bayangan & Gradien Berat**: Menghapus `shadow-xl`, `shadow-2xl`, `bg-gradient-to-br`, dan `rounded-2xl` pada kartu UI sesuai estetika *Telemetry HUD Minimalist* (`rounded-[10px]`, border tipis `1px`).

## Integrasi Lingkungan Kota 3D Skala Besar, Bus BRT & PJU Malam (`.glb` + Prosedural — tahap 4b)

- [x] **Perluasan Map Skala Besar ($90\text{ m}$) & Jalan Raya Arteri Multi-Lajur + Teluk Bus (*Bus Lay-By*)**:
  - Bidang tanah diperluas hingga radius $95\text{ m}$ dan panjang jalan raya diperluas menjadi **$90\text{ m}$** ($X \in [-45\text{ m}, +45\text{ m}]$) dengan lebar aspal **$9,60\text{ m}$** ($Z = +1,70\text{ m s/d } +11,30\text{ m}$).
  - **Pembagian Zona Jalan Realistis**:
    1. **Teluk Henti Bus (*Bus Lay-By*, $Z = +1,70\text{ m s/d }+4,38\text{ m}$)**: Kantong khusus tempat Bus BRT menepi dan berhenti, dibatasi marka putus-putus putih ($Z = +4,38\text{ m}$). Garis putih lama dari `model.js` di $Z = 4,10\text{ m}$ disembunyikan agar tidak membelah lajur.
    2. **Lajur 1 Mobil ($Z = +5,95\text{ m}$, arah Kiri $\to$ Kanan / $-X \to +X$)**: Mobil melaju lancar di sebelah kanan teluk bus tanpa pernah menabrak bus yang sedang berhenti di halte.
    3. **Pembatas Tengah Jalan 2 Arah (*Double Solid Yellow Line*, $Z = +7,48\text{ m}$ & $+7,66\text{ m}$)**: Marka pembatas jalan dua arah standar jalan arteri dengan bukaan di area Zebra Cross ($X = -6,40\text{ m}$) beserta garis henti (*stop line*) dan panah arah lajur (*directional road arrows*).
    4. **Lajur 2 Mobil ($Z = +9,30\text{ m}$, arah Kanan $\to$ Kiri / $+X \to -X$)**: Lajur arah berlawanan di seberang pembatas tengah.
  - **Konektivitas Trotoar & Ramp Disabilitas**: Ujung bawah ramp disabilitas kanan ($X = +5,78\text{ m}$) kini memiliki plaza manuver rata sebelum tersambung ke trotoar kanan via tanjakan penghubung halus (bebas tabrakan geometri), dan sisi kiri peron terhubung ke Zebra Cross via *curb ramp*.
- [x] **Simulasi Bus Kota BRT (Metro Jabar Trans / TMB Koridor K4) Presisi Sesuai Foto Eksterior & Interior Asli (`buildBrtBus` & `busTick`)**:
  - **Eksterior Otentik Sesuai Foto Referensi**:
    - Bodi depan-tengah putih bersih (`#f8fafc`) dengan garis jendela depan menurun (*stepped window belt*) dan pita triwarna melengkung **Hijau–Kuning–Oranye**.
    - Logo **Gedung Sate** (atap bertingkat hijau + tusuk sate + 3 pilar biru/kuning/oranye) beserta tipografi **`Metro JabarTrans`** dan ornamen **batik geometris Sunda kuning-emas** di sepanjang *skirt* bawah antara roda depan dan belakang.
    - Blok diagonal **Biru Royal (`#13479e`)** di bagian belakang dengan 2 garis putih horizontal, badge `MJT` + 5 piktogram fasilitas warna-warni, `#KamiBertransformasi`, serta tagar **`#BusHebatUntukSemua`** di bagian atas kaca.
    - Fasad depan dengan masker hitam melengkung, teks putih `Metro JabarTrans` di bawah kaca depan, grill bawah putih 3 bilah, pelat nomor kuning `D 7024 AU`, lampu utama proyektor bulat ganda, spion tanduk hitam, unit AC atap putih-biru, velg roda hitam pekat, serta **2 pintu lipat/geser hitam (Pintu Depan & Pintu Boarding Belakang)** lengkap dengan palang pegangan kuning diagonal di kaca pintu.
  - **Interior Kabin Lengkap Sesuai Foto Referensi Dalam Bus**:
    - **Kursi Bucket Longitudinal Menghadap Koridor Tengah (Saling Berhadapan Kiri-Kanan)**: Cangkang kursi plastik abu-abu melengkung dengan **kursi reguler biru bermotif batik abstrak warna-warni** (`createMjtSeatPatternTexture`) dan **kursi prioritas merah menyala (`#dc2626`)**.
    - **Tiang Stanchion Stainless Steel, Rel Plafon & 16 Handgrip Gantung Segitiga Hitam** di sepanjang koridor tengah.
    - Lantai abu-abu tua dengan **tutup palka (maintenance hatch) persegi berbingkai aluminium** di tengah lantai, tempat sampah silinder abu-abu kecil di dekat tiang depan, kisi AC plafon memanjang, serta **stiker 5 ikon larangan/regulasi** di kaca jendela dalam.
  - **Siklus Operasional & Interaksi Klik 3D**:
    - Bus datang dari kiri, menepi ke teluk halte, berhenti presisi dengan Pintu Boarding Belakang tepat di depan jembatan boarding disabilitas ($X = +1,88\text{ m}$), membuka kedua pintu (depan & belakang) bersamaan dengan turunnya jembatan boarding $90^\circ$, lalu menutup kembali dan berangkat. Klik langsung pada bodi bus untuk menahan bus di halte dan melihat dekat interior kabinnya.
- [x] **11 Unit Lampu Jalan Pintar (PJU Tenaga Surya) Menyala Saat Malam Hari (`buildStreetLights`)**:
  - Tiang PJU tinggi $6,0\text{ m}$ dengan lengan lengkung, luminer *LED Cobra Head*, dan panel surya mini di puncak tiang, tersebar di sepanjang trotoar sisi halte dan trotoar seberang.
  - Otomatis menyala terang (`emissive`, *warm halo glow sprite*, dan `PointLight` jalan raya) saat **Mode Malam** diaktifkan, serta mati saat **Mode Siang**.
- [x] **Penataan 21 Model `.glb` (21 Unit Bangunan/Rumah, 28 Titik Pohon & 8 Mobil Lalu Lintas 2 Arah)**:
  - Menggunakan *template caching* dan normalisasi `THREE.Box3` (`normalizeGlb`) di sepanjang koridor $90\text{ m}$.
- [x] **Revisi Tahap 4c — Tombol Start/Stop Simulasi Bus Fleksibel, Jembatan Ramp 90° ke 0° Rata Horizontal & Sistem Anti-Tabrakan Lalu Lintas (`js/refine2.js`)**:
  - **Tombol Kontrol `Simulasi Bus: Mati / Aktif` & Spawn dari Ujung Jalan (`X = -46,0 m`)**: Ditambahkan pada menu kanan atas dengan ikon SVG bus inline (`window.toggleBusSimulation`). Secara default bernilai **Mati** (`brtBus.active = false`, `bus.visible = false`), dan saat diaktifkan bus melaju alami dari ujung paling awal koridor jalan raya (`X = -46,0 m`), tidak muncul mendadak di tengah jalan.
  - **Mekanisme Berurutan Pintu Bus & Jembatan Boarding Disabilitas ($90^\circ \leftrightarrow 0^\circ$) + Presisi Jarak Skala Real (`BAY_Z = 3,41 m`)**:
    - Jarak henti bus di teluk halte disesuaikan ke **`BAY_Z = 3,41 m`** sehingga dinding luar pintu bus berhenti di `Z = 2,21 m`, menyisakan **celah aman 47 cm** dari tepi dek boarding halte (`Z = 1,74 m`). Saat ramp sepanjang `55,5 cm` (`Z = 1,74 .. 2,295 m`) turun ke $0^\circ$, ujung bibir ramp (`8,5 cm`) menumpu pas di atas ambang kuning pintu depan bus (`Z = 2,21 .. 2,39 m`, `Y = 0,292 m` *level-boarding*) tanpa menembus masuk ke lantai kabin atau mentok ke dinding/pintu bus.
    - Bukaan Pintu Depan bus diperlebar menjadi **`1,36 m`** (`X = +1,20 .. +2,56 m`, lebih lebar 27 cm dari lebar ramp `1,09 m`) dan bagian depan dalam kabin dilengkapi **Plaza Manuver & Parkir Kursi Roda** (`X = +1,12 .. +2,56 m`) yang bebas dari tiang maupun kursi penghalang.
    - Saat bus berhenti di halte, kedua pintu bus terbuka penuh terlebih dahulu (`doorOpen >= 0.98`), kemudian jembatan ramp turun dari $-90^\circ$ (`STOW = -Math.PI / 2`) menjadi $0^\circ$ (`DEPLOY = 0.0` rata horizontal). Saat hendak berangkat (`closing`), jembatan ramp naik dan terlipat kembali ke $-90^\circ$ terlebih dahulu, barulah kedua pintu bus menutup rapat sebelum bus melaju kembali.
  - **Sistem Lalu Lintas Cerdas Anti-Tabrakan (Mobil–Mobil & Mobil–Bus)**: Menambahkan deteksi jarak aman (*adaptive spacing & yielding*) di `trafficTick` dan `busTick`. Mobil di Lajur 1 (`Z = +6,25 m`) otomatis mengerem dan menjaga jarak aman di belakang bus saat bus berada di lajur utama atau sedang bermanuver masuk/keluar teluk halte, dapat melintas lancar di samping teluk saat bus berhenti di `BAY_Z = 3,41 m`, dan bus menunggu celah aman sebelum keluar dari teluk halte.
- [x] **Tahap 4d — Pelebaran Jalan Raya (`116 m × 11,35 m`), Jalur Khusus Sepeda Hijau 2 Arah, 4 Jalan Simpang/Belokan, Integrasi 30 Model `.glb` (Motor, Vespa, Sepeda, Gedung Baru) & Kemudi Ban Depan Bus Ackermann (`js/refine2.js`)**:
  - **Pelebaran Jalan & Jalur Khusus Sepeda 2 Arah (*Protected Green Bike Lane*)**: Badan jalan utama diperluas menjadi `116 m × 11,35 m` (`Z = +1,70 .. +13,05 m`) dilengkapi jalur khusus sepeda berwarna hijau selebar `1,84 m` (`Z = +11,18 .. +13,02 m`), marka simbol sepeda & panah arah 2 lajur, deretan *bollard* separator reflektif pelindung pesepeda, serta **Stasiun Rak Parkir Sepeda Komuter (*Bike-to-Bus Park & Ride*)** di trotoar kiri halte (`X = -11,5 m`).
  - **Perluasan Peta (`Radius 148 m`) & 4 Simpang Jalan / Belokan Kota**: Menambahkan 2 persimpangan empat arah di `X = -21,0 m` (Simpang Barat) dan `X = +22,0 m` (Simpang Timur) yang bercabang ke Utara (`-Z`) dan Selatan (`+Z`), lengkap dengan zebra cross mulut simpang, garis henti, panah arah lajur, marka kotak penyeberangan sepeda hijau (*bike box*), dan 6 blok taman kota yang ditata bersama 2 model gedung baru (`Bar by Poly` & `Building by Kay Lousberg`).
  - **Lalu Lintas Motor, Vespa & Sepeda (`.glb`) + Kendaraan Berbelok $90^\circ$ di Simpang**: Mengintegrasikan seluruh 4 model motor/Vespa (`Motorcycle cFvm...`, `Motorcycle dse6...`, `Military Motorbike`, `Vespa`) dan 3 model sepeda (`Bicycle by jeremy`, `Bicycle by Poly`, `Bike by MiniPoly`) lengkap dengan deteksi otomatis orientasi stang depan, figur pengendara berhelm, gerakan *weaving* & kemiringan bodi (*banking*) saat menikung $90^\circ$ masuk/keluar jalan simpang.
  - **Ban Depan Bus Ikut Berbelok (*Ackermann Front Wheel Steering*) & Mikro-Detail Suspensi**: Roda depan bus (`X = +3,05 m`) dilengkapi grup `steerPivot` ganda dengan geometri *Ackermann*, 8 baut roda krom, piringan cakram rem, kepet lumpur (*mudflap*), wiper kaca depan, setir ruang kemudi, serta animasi *air-suspension kneeling* saat berhenti di halte.
- [x] **Tahap 4e — Koreksi Orientasi Sudut Bangunan Bar, Lampu Lalu Lintas Menyala (Merah-Kuning-Hijau), Rambu Jalan, Simulasi Penumpang Halte Beranimasi & Kota Kecil Terpadu (`js/refine2.js`)**:
  - **Koreksi Posisi & Orientasi Sudut Bangunan `BAR` (`Bar by Poly`)**: Ditempatkan secara presisi di sudut Simpang Timur-Utara (`X = +13,4, Z = -7,4, ry = -Math.PI / 2`) dan sudut Simpang Barat-Selatan (`X = -13,0, Z = +19,5, ry = +Math.PI / 2`) sehingga fasad jendela `"BAR ->"` menghadap langsung ke Jalan Utama dan pintu masuk `"BAR"` menghadap langsung ke Jalan Simpang dilengkapi teras kafe berpayung (*outdoor cafe patio*).
  - **Lampu Lalu Lintas Menyala Otomatis (`Traffic Light by Quaternius`) & Rambu Lalu Lintas (`.glb`)**: Menambahkan 6 unit *Traffic Light* di Zebra Cross Halte, Simpang Barat, dan Simpang Timur lengkap dengan 3 lensa sinyal LED 3D (**Merah, Kuning, Hijau**) + halo bercahaya yang berganti siklus secara otomatis di `trafficTick`, ditambah rambu `Stop sign`, `Bike Warning Road Sign`, `Traffic Barrier`, `Streetlight by Quaternius`, dan `Light Pole by Zsky`.
  - **Simulasi Penumpang Halte & Pejalan Kaki Beranimasi (`Man`, `Woman Casual`, `Hoodie Character`, `Punk`, `crowd by apelab`)**:
    - 2 penumpang duduk di bangku kayu halte (`Sitting` animation) menunggu bus, 1 penumpang mengisi daya gawai di stasiun USB Fast Charging (`Interact`), 1 penumpang membaca peta rute koridor, dan 2 penumpang berdiri di tepi peron siap *boarding*.
    - 7 pejalan kaki berjalan kaki dengan animasi langkah (`Walk` animation via `THREE.AnimationMixer`) di sepanjang trotoar jalan utama & jalan simpang, ditambah warga berkumpul di Taman Plaza Komuter belakang halte dan teras kafe.
  - **Detail Kota Kecil (*Small-Town Environment*)**: Pagar halaman rumah (*picket fences*), jalan setapak batu, kotak surat, petak bunga warna-warni, kendaraan warga terparkir di halaman rumah, bangku taman kota, *fire hydrant*, serta plang nama jalan `JL. DR. SETIABUDHI` & `JL. KAMPUS UPI`.
- [x] **Tahap 4f & 4g — Simulasi Penumpang Halte Multi-Waypoint Bebas-Tabrakan Dinding & Boarding Masuk Bus, Pemisahan Sub-Lajur Motor–Mobil Anti-Tabrakan, Interlock Penyeberangan Zebra Cross, serta 3 Taman Kota Bergaya Poly Pizza / Roblox (`js/refine2.js`)**:
  - **Simulasi Penumpang Halte Natural & Multi-Waypoint Pathfinding (`haltePassengers`)**:
    - Posisi duduk penumpang dikoreksi tepat di tengah Kursi 1 (`X = -0,93 m, Z = -0,84 m`) dan Kursi 3 (`X = +0,31 m, Z = -0,84 m`) di antara sekat *armrest* tanpa rotasi badan yang menembus sandaran, serta pose tunggu tenang (`Idle`) pada stasiun charger USB, papan peta rute, dan tepi peron.
    - Saat bus tiba (`boarding`) maupun saat komuter baru datang dari trotoar (`returning`), seluruh penumpang bergerak mengikuti **Waypoint Koridor Depan Peron (`Z = +1,05 m`)** dan pangkal tanjakan ramp (`X = +1,88, Z = +0,95 m`), sehingga **0% menabrak dinding kaca samping/belakang halte, tiang kolom, bangku, maupun handrail ramp**.
  - **Pemisahan Sub-Lajur Motor & Mobil + *Wrap-Around* Aman Anti-Tabrakan**:
    - Sub-lajur motor Lajur 1 (`Z = +4,95 m`) dipisahkan secara lateral dari sub-lajur mobil Lajur 1 (`Z = +6,50 m`), dan sub-lajur motor Lajur 2 (`Z = +10,55 m`) dipisahkan dari sub-lajur mobil Lajur 2 (`Z = +9,00 m`).
    - Ditambahkan deteksi jarak aman motor–motor, motor–bus, dan *wrap-around spacing* di ujung jalan (`-55 m` / `+55 m`), serta membatasi rute motor jalan simpang (`turningVehicles`) di dalam koridor simpang Utara & Selatan agar tidak pernah memotong lajur mobil jalan utama.
  - **Interlock Keselamatan Dua Arah pada *Traffic Light* & Penyeberangan Zebra Cross (`isPedestrianOnZebraCross` & `isVehicleOnZebraCross`)**:
    - Mobil, motor, sepeda, dan bus wajib berhenti di belakang garis henti Zebra Cross Halte (`X = -9,2 m` & `X = -3,6 m`) selama lampu menyala Merah/Kuning **atau** selama masih ada pejalan kaki di atas badan jalan Zebra Cross.
    - Sebaliknya, pejalan kaki hanya mulai menyeberang pada jendela awal lampu merah ketika area Zebra Cross sudah bersih dari kendaraan.
  - **3 Taman Kota & Kehidupan Warga Bergaya Poly Pizza / Roblox (`buildSmallTownDetails`)**:
    - **Taman 1 (Taman Air Mancur Bertingkat, Gazebo Heksagonal & Kios Kopi Taman)**, **Taman 2 (Taman Bermain Ayunan/Jungkat-Jungkit/Perosotan Beranimasi)**, dan **Taman 3 (Taman Kolam Koi & Jembatan Kayu Lengkung Merah)**.
- [x] **Tahap 4h — Perapihan Tata Letak X-Ray Kabel (Tabel Info Jalur Kabel & Label 3D Bebas-Tabrakan), Jaringan Tiang Listrik & Kabel Udara Catenary 3D, serta Simulasi Penumpang Disabilitas Pengguna Kursi Roda (`js/refine2.js`)**:
  - **Perapihan Mode `X-Ray Kabel` (`rebuildXray` & `#xray-legend`)**:
    - Panel HTML **`Info Jalur Kabel Kelistrikan Halte` (`#xray-legend`)** dipindahkan ke kiri bawah (`left: 16px; bottom: 78px; width: 535px; max-width: calc(100vw - 230px)`) dengan tabel berbingkai grid rapi (`border-collapse`, `overflow-x: auto`, kolom `Daya` rata kanan dengan font `JetBrains Mono` `tabular-nums`) sehingga tidak pernah menabrak deretan tombol menu vertikal di sisi kanan maupun bar kamera di bawah, serta tidak terpotong di tepi kanan layar.
    - 10 Kartu Komponen 3D (`comps`) dan 5 Lencana Jalur Sirkuit (`circuits`) di `circuitLabelsGroup` ditata ulang membentuk cincin perimeter terstruktur di luar kerangka halte (Baris Atas kanopi PLTS, Sayap Kiri, Sayap Kanan, dan Bawah Tengah) dengan garis penunjuk bersiku (*elbow leader lines*) yang mengikuti offset `DZ_SHELTER = -0,45 m` sehingga 0% kartu saling bertumpukan.
  - **Jaringan Tiang Listrik (`Telephone pole by Poly by Google`) & Menara Transmisi SUTET (`Transmission Tower by iPoly3D`) + Kabel Listrik Udara Catenary 3D (`powerGridGroup`)**:
    - Mengintegrasikan 13 pasang tiang listrik distribusi di sepanjang koridor utara (`Z = -2,42 m`), koridor selatan (`Z = +16,18 m`), serta 6 pasang tiang cabang di sepanjang 4 jalan simpang.
    - Membentangkan **3 kawat fase distribusi (`R-S-T`) + 1 kawat netral** menggunakan kurva gravitasi parabola (`THREE.CatmullRomCurve3` + `THREE.TubeGeometry`) menerus dari ujung barat hingga timur (`X = -48,5 m s/d +48,4 m`), cabang jalan simpang, serta **8 jalur kabel Sambungan Rumah (SR)** dari tiang listrik menuju atap bangunan/rumah warga.
    - Menambahkan 3 menara transmisi tegangan tinggi **SUTET (`Transmission Tower`)** setinggi `16,5 m` di latar belakang kota (`Z = -37,5 m`) lengkap dengan 5 kawat konduktor tegangan tinggi & *ground shield wire*.
  - **Simulasi Penumpang Disabilitas Pengguna Kursi Roda (`Wheelchair by Poly by Google` + Penumpang Duduk Beranimasi)**:
    - Menggabungkan model `Wheelchair by Poly by Google - 0gb5yuNcwbg.glb` (`targetHeight: 0,94 m`) dengan penumpang duduk beranimasi (`Man_Sitting`, `targetH: 1,48 m`) pada koordinat lokal bantalan jok kursi roda (`y = +0,13 m, z = -0,16 m, rx = -0,06`) di dalam grup `disabilityWheelchairUser`, sehingga pinggul/paha duduk pas di atas jok hitam kursi roda (`Y = 0,49 m`), punggung bersandar pada *backrest* (`Z = -0,31 m`), dan telapak kaki bertumpu di atas *footrest* tanpa menembus lantai.
    - Menunggu di **Zona Khusus Kursi Roda Biru (`X = +1,96 m, Z = -0,82 m`)** tepat di depan *wheel stopper* & sandaran punggung halte.
    - Jalur kanan halte & **Jembatan Ramp $0^\circ$ Pintu Depan Bus (`X = +1,88 m`)** dikhususkan 100% bagi pengguna kursi roda (tanpa ada penumpang berdiri di depannya), sedangkan ke-4 penumpang pejalan kaki naik secara berurutan lewat **Pintu Belakang Bus (`X = -2,15 m`)** sehingga bebas tabrakan antar-penumpang.
    - Saat kembali menuju halte, pengguna kursi roda naik dari trotoar kanan melewati **Ramp Beton Disabilitas 1:12 (`X = +6,35 -> +3,62 m, Z = -0,40 m`)** di antara handrail stainless menuju zona tunggu kursi roda.

## Open World 2,4 km × 2,4 km & Kota Mulus Tanpa Seam (tahap 5)

### Ekspansi dunia terbuka (navigasi kamera penuh)
- [x] **Kota terbuka $2,4\text{ km} \times 2,4\text{ km}$ (`js/ow-world.js`)** — grid jalan prosedural `H_ROADS`/`V_ROADS`, distrik kota, dan instancing pohon/lampu/perabot jalan. Seluruh gameplay karakter/kendaraan pemain dihapus; navigasi murni `OrbitControls` (`maxDistance 820 m`, `camera.far 3200`, `minDistance 1,1 m`) ditambah tombol preset kamera, *fast-travel* halte `[1]`–`[6]`, dan Peta Kota `[M]`.
- [x] **6 Halte Identik 1:1 (`BRT-01`–`BRT-06`)** — `shelterGroup` halte pusat dikloning 1:1 ke lima satelit, lengkap dengan kanopi PLTS, PIDS, ramp aksesibilitas, teluk bus, dan pin 3D. `buildSatelliteSolarStations` melewati `urbanEnvironmentGroup` serta grup jalan koridor lebar (`width >= 18 m || depth >= 18 m`) sehingga jalan hero $116\text{ m}$, pelat blok, dan jalan simpang tidak pernah bocor ke halte satelit.
- [x] **Armada BRT `TMB-E02`–`TMB-E06`** beroperasi di koridor satelit dengan pengumuman bus linier, mute, dan urutan turun-sebelum-naik.
- [x] **Peta Kota 1:1 (`[M]`)** — `#ow-fullmap-canvas` `960 × 960` dikunci persegi murni via `--ow-map-size: min(580px, calc(100vh - 136px), calc(100vw - 360px))`; `#ow-station-popover` bersih dari tumpang-tindih UI.
- [x] **Optimasi 60 FPS** — *spatial chunking* $320\text{ m} \times 320\text{ m}$ dengan `frustumCulled = true` + `boundingSphere` manual, Auto-LOD `< 165\text{ m}` pada 5 halte satelit, *shadow map* `2048 × 2048`, `pixelRatio <= 1,5`, dan `light.visible = false` saat intensitas `0`.

### Bagian 1 — Permukaan jalan & trotoar mulus melintasi batas zona
- [x] **`makeUrbanBlockCompoundTexture` ditulis ulang** — pola kotak-kotak `64 px` dihapus, diganti mottling beton multi-skala, satu *expansion joint* `128 px`, warna dasar `#565e68`, `material.color = 0xffffff` (tanpa penggandaan warna).
- [x] **`makeSidewalkPavingTexture` dicerahkan** — dasar `#c3cad2`, kontras rendah `190 ± 6`, nat tipis `rgba(96,104,114,0.30)`.
- [x] **Registry permukaan bersama** — `js/refine2.js` mencatat `heroSurfaceRefs` (`asphaltMats`, `sidewalkMeshes`, `compoundMeshes`, `kerbMeshes`, `crossNorthMeshes`, `crossSouthMeshes`); `syncHeroSurfaceSeams()` di `js/ow-world.js` menimpa materialnya dengan material open-world ber-*repeat* identik (tanpa duplikasi geometri), sehingga tidak ada garis batas pada `X = ±58 m` dan `Z = -48..+57,2 m`.
- [x] **Orientasi aspal `h-setiabudhi` diperbaiki** — jalan utama (sumbu X) memakai `OpenWorld.asphaltMats[0]`, jalan simpang (sumbu Z) memakai `OpenWorld.asphaltMats[1]`, masing-masing dengan *repeat* tekstur yang cocok.
- [x] **Marka `h-setiabudhi` disamakan milimeter-per-milimeter** dengan `refine2.js`: kuning ganda `Z = 8,32` & `8,48`, garis teluk putus-putus `Z = 4,45`, tepi `Z = 1,92`, batas jalur sepeda `Z = 12,38` & `14,18`, garis kuning tengah putus-putus `Z = 13,30`.
- [x] **Pelat blok pusat dinaikkan ke puncak `0,05 m`** (dari `0,04 m`) agar menang bersih di atas pelat open-world (puncak `0,036 m`) pada zona tumpang-tindih `X = -62..-58` / `+58..+62` — bebas *z-fighting*.

### Bagian 2 — Arsitektur urban seragam & pengisian sudut blok
- [x] **Rumah kecil di arteri Setiabudhi diganti gedung urban** — `H_POLY`/`H_Q1`/`H_Q2` pada deret menghadap arteri diganti `B_KAY`/`B_APT`/`B_BAR`; `addHouseYard` pasangannya dihapus; 3 dari 4 kendaraan parkir dihapus (sisakan `x = 14,45, z = -17,28`). Taman & *playground* di belakang halte tetap utuh.
- [x] **Menara podium + *setback*** — `addRenderWareBuilding` kini menghasilkan podium `podH` + tier *setback* `60%` dengan *roof cap* dan parapet sendiri untuk gedung `h >= 30`.
- [x] **`rukoMats` diperluas menjadi 6 varian papan nama toko Bandung**, dan `rukoShells` dipetakan ke 6 *bucket* agar tiap deret ruko punya identitas visual berbeda.
- [x] **Infill kedalaman blok pusat** — 16 gedung baru mengisi pelataran kosong di keempat blok (`X = -58..-27` & `+27,6..+58`, `Z = -48..-2` & `17..57`), termasuk deret belakang blok tengah-selatan (`Z = 44..52,5`). Seluruh alas kavling diverifikasi **0 tumpang-tindih** (footprint apron `8,4 × 7,8 m` untuk `h > 10`, `7,4 × 6,8 m` untuk `h <= 10`, ditukar saat `ry = ±π/2`).

### Bagian 3 — Lalu lintas terpadu tanpa batas teleport
- [x] **Barier teleport `X = ±54 m` / `±66 m` dihapus** — armada hero (`trafficCars` 20, `trafficMotos` 20, `trafficBikes` 14) kini melintas menerus `X = ±220 m` dengan `limit: 220.0`; `isInCentralHeroCorridor` diperlebar ke `x > -232 && x < 232 && z > -14 && z < 24` agar AI open-world tidak menumpuk di lajur hero.
- [x] **Lampu & bayangan kendaraan diseragamkan** — `attachHeroVehicleLamps` (material *emissive* depan/belakang) dan `attachHeroContactShadow` (*blob* radial-gradient) dipasang ke seluruh kendaraan hero; `trafficTick` menghitung `heroLightsOn` dan menggerakkan intensitas *emissive* `hlMat`/`brkMat` mengikuti status pengereman. Varian cat kendaraan dibuat urban (bukan warna acak mencolok).
- [x] **Sub-lajur motor dipisahkan dari lajur mobil di seluruh kota** — `pickSpawnOnBubbleRoad` menerima spesifikasi kendaraan di keempat titik pemanggilan; di jalan biasa motor menempati sub-lajur terluar (dekat kanstin) dan mobil di sub-lajur dalam, dihitung dari lebar jalan (`carOff = clamp(half*0,42, 1,55, half-2,2)`, `motoOff = max(carOff+1,30, half-1,15)`).
- [x] **Lajur AI di `h-setiabudhi` dipaku ke lajur hero** — mobil `Z = 7,20` (arah `+1`) / `9,65` (arah `-1`), motor `Z = 5,80` / `11,10`, sehingga tidak ada lompatan lateral di `X = ±232 m`.
- [x] **Pemeriksaan masuk teluk bus** dipersempit ke `x > -58,0 && x < -41,0` agar bus BRT tidak berhenti di luar teluk.

### Verifikasi
- [x] `node --check` lolos untuk `js/refine2.js`, `js/ow-world.js`, `js/ow-traffic.js`, `js/ow-hud.js`, `js/main.js`.
- [x] *Smoke test* headless Chrome (DevTools Protocol) pada `index.html`: `document.readyState = complete`, `canvas` ada, `OpenWorld.worldGroup` ada, `heroSurfaceRefs.compoundMeshes` terisi, **0 exception** dan **0 promise rejection**. Satu-satunya respons `404` adalah `favicon.ico` (pra-ada, non-kritis).
- [x] Tangkapan layar 8 sudut (overview, aerial timur/barat, blok utara/tenggara/barat-daya, jalan raya, depan halte) bersih tanpa *seam* permukaan maupun tumpang-tindih gedung.

## Tahap 6: Bebas Freeze Siang/Malam & Infill Strip Sempit (72 ruko)

### Akar masalah freeze
- Three.js r128 memasukkan `numPointLights` / `numSpotLights` ke *cache key* program shader. Menyalakan atau mematikan `light.visible` mengubah jumlah lampu dalam satu frame, sehingga **semua material dikompilasi ulang serentak** (hitch ~1–2 detik).
- Perbaikan: **jumlah lampu dibuat konstan**, yang dianimasikan hanya `intensity`.
  - `js/refine2.js` `buildStreetLights()` — tepat **5 PointLight** PJU di `x = +0,5 / -10,5 / +10,5 / -13,5 / +14,5`. Tiang `x = ±31 / ±46 / ±38` hanya memakai halo + *light pool* (satu `InstancedMesh` additive, 1 draw call).
  - `updateNightStreetAndVehicleLights()` — semua `ptLight.visible` dan `headSpots[].visible` dihapus.
  - `js/refine2.js` `alarmTick()` (strobo SOS) dan `js/main.js` `panicPointLight` juga tidak lagi memakai `visible`.
  - `js/main.js` — `renderer.compile(scene, camera)` sekali di `requestIdleCallback` sebagai jaring pengaman.
- Bukti: `renderer.info.programs.length` tetap **41** sebelum dan sesudah toggle siang ↔ malam.
- `renderStationListUi()` dibatasi ~150 ms (sebelumnya `innerHTML` 2 kontainer × 6 halte dibangun ulang pada setiap recompute atmosfer, termasuk saat menggeser slider jam).

### Infill strip sempit di antara Jl. Kampus Barat (-21) & Timur (+22)
- Penyebab pelataran kosong: grid kavling `STEP = 24 m` menaruh lot di `X = ±12` selebar 13–20 m, sedangkan band bebas hanya 29,8 m — semuanya ditolak `isNearAnyRoadOrExclusion()`, jadi tidak pernah ada bangunan di sana.
- Perbaikan: blok ruko dua baris dengan **validator sendiri** (hanya jarak ke as kedua jalan kampus + gang tengah), bukan `isNearAnyRoadOrExclusion`.
  - Baris barat `X = -14,4 … -2,4` menghadap Jl. Kampus Barat (`ry = -π/2`), baris timur `X = +2,4 … +14,4` menghadap Jl. Kampus Timur (`ry = +π/2`).
  - Kavling `12,0 × 12,0 m`, pitch `13,5 m`, gang servis aspal `4,8 m` di `X = 0` (didaftarkan di `OpenWorld.subAlleys` sehingga muncul di peta mini).
  - Utara `Z = -88,5 … -316,5` (17 × 2) dan Selatan `Z = +63 … +318` (19 × 2) → **72 gedung**, semuanya masuk *batch* RenderWare yang sudah ada (tambah ±0 draw call berarti).
  - Pohon peneduh setiap 27 m di planter `X = ±16,2`; tiap kavling ke-3 berupa apartemen 14–18,5 m untuk memecah monotonnya deret ruko.
- Taman belakang halte diperpanjang dari `Z = -47,5` menjadi `Z = -84` (blok idx 1 di `js/refine2.js`), lalu diisi jalan setapak batu, kolam hias, gazebo kedua di `Z = -70`, 4 bangku, 3 lampu bollard, dan 10 pohon — sehingga tidak ada pelataran beton kosong antara taman lama dan deret ruko.

### Verifikasi
- [x] `node --check` lolos untuk seluruh `js/*.js`.
- [x] Uji geometri 72 kavling: **0 tumpang-tindih**, 0 pelanggaran set-back jalan/gang, dan tidak menyentuh taman (`Z = -84 … -2,5`) maupun zona eksklusi koridor pusat.
- [x] *Smoke test* headless: `OpenWorld.colliders` berisi tepat **72** kavling `district: 'campus'` di strip sempit, `document.readyState = complete`, canvas & `OpenWorld.worldGroup` ada, **0 exception**; satu-satunya 404 tetap `favicon.ico`.
- [x] Tangkapan layar: aerial utara, jalan Kampus Barat, gang tengah, perpanjangan taman, aerial selatan, jalan Kampus Timur.

## Perlu dicek manual (belum diuji di browser)

- [ ] Posisi sambungan penyangga baru di keempat kolom (cek dari sudut samping).
- [ ] Posisi dome 360° terhadap TV dan lampu LED.
- [ ] Label X-Ray tidak saling menumpuk dari sudut kamera umum.
- [ ] Posisi kabel dan perangkat di rak charger untuk ketiga jenis port.
- [ ] Tempat sampah tidak bentrok dengan tiang rambu "HALTE".
- [ ] Zona kursi roda di jalan tidak bentrok dengan tulisan BUS STOP.
- [ ] Suara berbunyi di browser yang dipakai (browser butuh satu klik dulu sebelum audio boleh jalan).

## Catatan penting

- Spesifikasi kabel dan proteksi di tabel X-Ray (PV1-F 2×6 mm², MCB 6 A, ELCB 30 mA, dst.) adalah **estimasi**. Sesuaikan dengan perhitungan kelompok sebelum dipakai di laporan.
- Kapasitas baterai perangkat di simulasi charger (ponsel 19 Wh, tablet 28 Wh, power bank 37 Wh) juga estimasi.
- `smart_solar_bus_stop_3d.html` belum dipatch. Kalau versi satu-berkas itu masih dipakai, `refine2.js` perlu dipasang terpisah.

## Tahap berikutnya: pemodelan 3D advanced

- [ ] Keputusan: lanjut dengan Three.js (model prosedural) atau memakai model dari Blender (glTF).
- [ ] Material PBR dan pencahayaan lebih realistis (environment map, bayangan lebih halus).
- [ ] Animasi bus datang dan berhenti, pintu terbuka, jembatan boarding turun.
- [ ] Figur penumpang, termasuk pengguna kursi roda.
- [ ] Simulasi energi harian: kurva panen PLTS, baterai, dan beban sepanjang hari.
- [ ] Optimasi performa untuk perangkat mobile.
