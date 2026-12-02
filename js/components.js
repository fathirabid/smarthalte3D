/**
 * components.js — Data komponen IoT & spesifikasi teknis
 * Smart Solar Bus Stop — Halte Alun-Alun Bandung (Real-Life Urban Implementation)
 * Kelompok 3 • Fisika 5C
 *
 * Komponen skala nyata (komersial/industri), bukan komponen prototipe mini.
 */

const COMPONENTS_DATA = [
  {
    id: 'solar',
    name: 'Array Panel Surya Monokristalin 1,4 kWp (10° Menghadap Utara)',
    shortName: 'PLTS Rooftop 1,4 kWp',
    category: 'Pembangkit Listrik Fotovoltaik',
    powerBadge: '1.400 Wp / ~4,7 kWh/hari',
    color: '#06b6d4',
    anchor: new THREE.Vector3(0, 3.12, -0.15),
    camPos: new THREE.Vector3(2.8, 5.1, -3.6),
    camTarget: new THREE.Vector3(0, 2.95, -0.1),
    description:
      'Pembangkit listrik tenaga surya atap menggunakan 4 modul surya monokristalin komersial Tier-1 ' +
      '@ 350 Wp (total 1.400 Wp) dengan efisiensi tinggi >21%. Dipasang pada struktur rel aluminium ' +
      'anti-korosi dengan kemiringan optimal 10° menghadap Utara (Azimut 0°) sesuai garis lintang Kota Bandung (-6,92°S).',
    specs: [
      { label: 'Kapasitas Total PLTS', value: '1.400 Wp (4× 350 Wp Monocrystalline PERC)' },
      { label: 'Kemiringan & Orientasi', value: '10° Utara (Azimut 0° Optimal Bandung)' },
      { label: 'Efisiensi Konversi Modul', value: '21,3% Half-Cut Multi-Busbar' },
      { label: 'Rata-rata Panen Harian', value: '4.704 Wh/hari (GHI Bandung 5,01 kWh/m²/hari)' },
    ],
  },
  {
    id: 'iotbox',
    name: 'Kabinet Distribusi Daya & IoT Industri (IP66 Weatherproof)',
    shortName: 'Kabinet Baterai & MPPT',
    category: 'Manajemen Daya & Kontrol Sistem',
    powerBadge: 'LiFePO4 4,8 kWh (48V 100Ah)',
    color: '#10b981',
    anchor: new THREE.Vector3(-2.28, 1.85, -0.92),
    camPos: new THREE.Vector3(-1.35, 1.75, 0.70),
    camTarget: new THREE.Vector3(-2.28, 1.56, -0.96),
    description:
      'Enklosur baja anti-karat berstandar outdoor IP66 yang ditempatkan di Zona Utilitas Kiri-Belakang halte ' +
      '(terpisah jauh dari ruang tunggu disabilitas guna menjamin keselamatan pengguna). Menampung baterai LiFePO4 ' +
      '48V 100Ah (4.800 Wh) dengan Smart BMS, MPPT 48V/40A, Inverter Pure Sine Wave 1.000W 220V AC, SPD, serta Industrial IoT Edge Gateway.',
    specs: [
      { label: 'Penyimpanan Baterai', value: 'LiFePO4 48V 100Ah (4.800 Wh / 4000+ Siklus)' },
      { label: 'Solar Controller', value: 'Smart MPPT 48V/40A (Efisiensi 98,5%)' },
      { label: 'Inverter & Proteksi', value: 'Pure Sine Wave 1000W 220V + SPD & ELCB' },
      { label: 'Penempatan Aman', value: 'Zona Utilitas Kiri + Rak Unistrut & Karpet Isolasi' },
    ],
  },
  {
    id: 'lcd', // id 'lcd' dipertahankan untuk kompatibilitas dan alias 'pids'
    aliasId: 'pids',
    name: 'Layar PIDS Informasi Transit Overhead Hanging 43" (Gaya KRL/MRT)',
    shortName: 'Layar PIDS Tengah (KRL)',
    category: 'Sistem Informasi Penumpang Digital',
    powerBadge: '60 Watt (960 Wh/hari)',
    color: '#6366f1',
    anchor: new THREE.Vector3(0.0, 2.24, 0.18),
    camPos: new THREE.Vector3(0.0, 2.05, 2.15),
    camTarget: new THREE.Vector3(0.0, 2.24, 0.18),
    description:
      'Layar Passenger Information Display System (PIDS) komersial berukuran 43 inci dipasang sentral ' +
      'menggantung presisi di bawah rafter tengah plafon halte (overhead central hanging display bergaya stasiun KRL/MRT modern) dengan tampilan dua sisi. ' +
      'Dilengkapi kaca tempered 5mm anti-glare dan anti-vandalisme (IK10), menampilkan jadwal kedatangan real-time bus Metro Jabar Trans & TMB, jam digital, cuaca, serta kapasitas kursi.',
    specs: [
      { label: 'Konfigurasi Layar', value: 'Overhead Central Hanging (Dual-Sided 43" FHD)' },
      { label: 'Kecerahan & Proteksi', value: '2.500 nits Ultra-Bright + IK10 Vandal-Proof' },
      { label: 'Konsumsi Daya', value: '60 Watt (Operasional 16 Jam = 960 Wh/hari)' },
      { label: 'Integrasi Data BRT', value: 'Live GPS Metro Jabar Trans K1–K5 & TMB K2' },
    ],
  },
  {
    id: 'socket',
    name: 'Stasiun Pengisian Daya Publik (Stop Kontak 220V & USB-C Fast Charge)',
    shortName: 'Stop Kontak & USB PD',
    category: 'Fasilitas Kenyamanan Publik',
    powerBadge: '220V AC & USB PD 30W',
    color: '#0ea5e9',
    anchor: new THREE.Vector3(-1.58, 1.05, -0.85),
    camPos: new THREE.Vector3(-1.10, 1.20, 0.45),
    camTarget: new THREE.Vector3(-1.58, 0.96, -0.88),
    description:
      'Stasiun pengisian daya publik mandiri yang ditempatkan di Zona Pengisian Daya sisi kiri halte (tepat di samping kabinet daya ' +
      'dan terpisah dengan jarak aman 35 cm dari bangku tunggu sehingga tidak mengganggu area duduk maupun ruang disabilitas). ' +
      'Dilengkapi 2 soket Schuko 220V AC berpenutup IP55, 4 port USB Fast Charging (QC 3.0 & Type-C PD 30W), serta rak penumpu gawai berlapis karet anti-selip.',
    specs: [
      { label: 'Stop Kontak AC', value: '2× Schuko 220V AC 50Hz (Max 150W per soket)' },
      { label: 'Port Fast Charging', value: '2× USB-A QC 3.0 (18W) + 2× Type-C PD (30W)' },
      { label: 'Penempatan Ergonomis', value: 'Zona Kiri + Meja Penumpu HP Anti-Selip' },
      { label: 'Proteksi Keselamatan', value: 'Weatherproof IP55 Spring Flap + ELCB 30mA' },
    ],
    actionLabel: 'Simulasikan Pengisian Daya Penumpang',
    actionFn: 'triggerChargingDemo',
  },
  {
    id: 'cctv',
    name: 'Sistem Kamera Pengawas Keamanan 4K IP CCTV (Interior & Peron Monitoring)',
    shortName: 'CCTV Monitoring Interior',
    category: 'Keamanan, Anti-Vandalisme & AI',
    powerBadge: '14 Watt (336 Wh/hari)',
    color: '#38bdf8',
    anchor: new THREE.Vector3(-2.65, 2.68, 0.88),
    camPos: new THREE.Vector3(-1.35, 2.15, 1.95),
    camTarget: new THREE.Vector3(-0.35, 1.55, -0.20),
    description:
      'Sistem kamera pengawas profesional terintegrasi langsung ke Dishub Kota Bandung Command Center. ' +
      'Kamera diposisikan fokus memantau area interior halte (monitoring aktivitas pengguna, area bangku tunggu, stasiun pengisian daya, dan peron) ' +
      'guna menjamin keamanan penumpang dan pencegahan vandalisme. Siaga 24 jam dengan Smart IR night vision dan AI passenger analytics.',
    specs: [
      { label: 'Arah Pemantauan', value: 'Interior Halte, Area Duduk & Stasiun Charging' },
      { label: 'Fitur Cerdas AI', value: 'Deteksi Kerumunan, Anti-Vandalisme, Penghitung Penumpang' },
      { label: 'Konsumsi Daya Total', value: '2× 7W PoE = 14 Watt Siaga 24 Jam (336 Wh/hari)' },
      { label: 'Penglihatan Malam', value: 'Smart Infrared 30m + WDR 120dB' },
    ],
    actionLabel: 'Simulasikan Sudut Pandang CCTV',
    actionFn: 'triggerCctvDemo',
  },
  {
    id: 'lighting',
    name: 'Penerangan Linier LED IP65 + Sensor Radar Microwave & LDR',
    shortName: 'Lampu LED Radar Adaptif',
    category: 'Pencahayaan Arsitektural Cerdas',
    powerBadge: '25W Max (250 Wh/hari)',
    color: '#f59e0b',
    anchor: new THREE.Vector3(0, 2.76, -0.07),
    camPos: new THREE.Vector3(0.4, 2.10, 2.1),
    camTarget: new THREE.Vector3(0, 2.68, -0.10),
    description:
      'Lampu linier LED arsitektural tahan air IP65 yang tertanam rapi pada sub-rafter plafon halte. Dilengkapi sensor cahaya LDR ' +
      'untuk otomasi senja-hingga-fajar (dusk-to-dawn) dan radar Doppler microwave yang mendeteksi kehadiran manusia dalam radius 6 meter. ' +
      'Lampu meredup hingga 20% saat halte kosong dan otomatis menyala terang 100% saat penumpang masuk, menghemat energi >75%.',
    specs: [
      { label: 'Modul Lampu', value: 'Industrial Linear LED Batten IP65 (4000K Natural)' },
      { label: 'Otomasi & Sensor', value: 'Radar Doppler Microwave + Photoresistor LDR' },
      { label: 'Logika Redup Cerdas', value: '20% Idle Ambient → 100% Saat Ada Penumpang' },
      { label: 'Konsumsi Daya', value: 'Max 25W (Estimasi Nyala Efektif ~250 Wh/hari)' },
    ],
    actionLabel: 'Simulasikan Deteksi Radar Penumpang',
    actionFn: 'triggerPirDemo',
  },
  {
    id: 'panic',
    name: 'Pos Panggilan Darurat SOS (Industrial VoIP Intercom Help Point)',
    shortName: 'Tombol Darurat SOS',
    category: 'Keselamatan & Perlindungan Pengguna',
    powerBadge: '5 Watt Siaga (120 Wh/hari)',
    color: '#f43f5e',
    anchor: new THREE.Vector3(2.75, 1.22, 0.98),
    camPos: new THREE.Vector3(1.75, 1.40, 2.15),
    camTarget: new THREE.Vector3(2.75, 1.22, 0.98),
    description:
      'Pos bantuan darurat terbuat dari stainless steel anti-korosi dan anti-vandalisme (IK10). Dilengkapi tombol jamur darurat ' +
      'merah berukuran besar pada ketinggian 110 cm (sesuai standar aksesibilitas kursi roda), interkom dua-arah kualitas HD ' +
      'dengan peredam bising, serta lampu strobo darurat merah dan buzzer alarm 95dB yang langsung terhubung ke layanan darurat 112 Kota Bandung.',
    specs: [
      { label: 'Perangkat Keras', value: 'Industrial Vandal-Proof Stainless Steel Help Point' },
      { label: 'Sistem Interkom', value: 'Two-Way VoIP SIP Intercom (Full Duplex)' },
      { label: 'Tinggi Pemasangan', value: '110 cm dari Lantai (Standar Kursi Roda)' },
      { label: 'Indikator Darurat', value: 'Lampu Strobo LED Merah + Sirene 95dB' },
    ],
    actionLabel: 'Uji Panggilan Darurat SOS',
    actionFn: 'triggerPanicDemo',
  },
  {
    id: 'accessibility',
    name: 'Zona Tunggu Khusus Disabilitas, Ramp 1:12 & Jembatan Boarding Naik Bus',
    shortName: 'Aksesibilitas & Boarding',
    category: 'Arsitektur Inklusif & Tata Ruang',
    powerBadge: 'Standar SPM PUPR 14/2017',
    color: '#a855f7',
    anchor: new THREE.Vector3(1.96, 0.55, 0.45),
    camPos: new THREE.Vector3(3.35, 1.85, 2.95),
    camTarget: new THREE.Vector3(1.92, 0.55, 0.45),
    description:
      'Zona khusus penyandang disabilitas di sisi kanan halte yang dirancang aman (100% bebas dari kabinet listrik di atasnya). ' +
      'Dilengkapi Modul Sandaran Kursi Roda Berlapis Bantalan Lumbar, Pegangan Tangan Bantu (Assist Grab Rails) berlapis grip anti-selip, ' +
      'Tombol Panggil Bantuan & Braille, Ramp Masuk Lebar 1,60 m (1:12), Ubin Taktil 3D Kubah Terpancung (ISO 23599), serta Ramp & Jembatan Boarding Lipat untuk naik langsung ke pintu bus.',
    specs: [
      { label: 'Ruang Tunggu Kursi Roda', value: 'Bay 1,12×1,14 m + Sandaran Lumbar & Grab Bar' },
      { label: 'Jembatan Boarding Bus', value: 'Dek +30 cm & Fold-Out Bridge Plate Anti-Slip' },
      { label: 'Ramp Masuk Halte', value: 'Lebar 1,60 m (Slope 1:12 + Handrail Braille)' },
      { label: 'Ubin Taktil 3D', value: '25 Truncated Domes (Warning) & 4 Bars (Guiding)' },
      { label: 'Keamanan Tata Ruang', value: 'Bebas Panel Tegangan Tinggi di Atas Area Tunggu' },
      { label: 'Standar Regulasi', value: 'Permen PUPR 14/2017 & ISO 23599' },
    ],
  },
];

/** Data meteorologi & kalkulasi energi PLTS Skala Riil — Bandung (-6,92°S, 107,61°E) */
const SOLAR_DATA = {
  ghi_avg: 5.01, // kWh/m²/hari rata-rata NASA POWER
  monthly: [4.58, 4.39, 4.97, 4.97, 4.80, 4.71, 4.99, 5.53, 5.84, 5.53, 5.05, 4.69],
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  panel_wp: 1400, // 4 x 350 Wp Monocrystalline
  load_wh: 2386,  // Total beban harian riil 2.386 Wh/hari (~2,4 kWh)
  battery_wh: 4800, // LiFePO4 48V 100Ah = 4.800 Wh (4,8 kWh)
  autonomy_days: 2.0, // Otonomi 2 hari penuh tanpa matahari
};

/** Koridor rute bus Metro Jabar Trans (BRT) & Trans Metro Bandung */
const BUS_ROUTES = [
  { code: 'MJT K1', name: 'Leuwipanjang — Soreang', color: '#ef4444' },
  { code: 'MJT K2', name: 'Kota Baru Parahyangan — Alun-Alun', color: '#f59e0b' },
  { code: 'MJT K3', name: 'Baleendah — BEC Bandung', color: '#10b981' },
  { code: 'MJT K4', name: 'Leuwipanjang — Dago / UPI', color: '#06b6d4' },
  { code: 'MJT K5', name: 'Dipatiukur — Jatinangor (Unpad)', color: '#8b5cf6' },
  { code: 'TMB K2', name: 'Cicaheum — Cibeureum', color: '#ec4899' },
];
