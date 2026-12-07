// GOL EMAS — konfigurasi permainan.
// Satu-satunya sumber angka permainan: ukuran lapangan, kecepatan, stamina,
// kesulitan, dan warna tim. Tidak ada logika di sini, hanya konstanta.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Lapangan (area permainan di dalam gambar pitch.jpg).
export const PITCH = { left: 56, top: 72, right: 1224, bottom: 648 };
export const PITCH_CX = (PITCH.left + PITCH.right) / 2;
export const PITCH_CY = (PITCH.top + PITCH.bottom) / 2;

// Gawang: mulut gawang di tengah sisi kiri/kanan, selebar 156 px.
export const GOAL_MOUTH_HALF = 78;
export const GOAL_DEPTH = 30;

// Ukuran aktor.
export const PLAYER_R = 19;
export const KEEPER_R = 21;
export const BALL_R = 10;

// Kecepatan (px/detik) dan fisika bola.
export const SPEED = {
  walk: 238,
  sprint: 338,
  slide: 540,
  shootBase: 430,
  shootPower: 540,
  pass: 580,
  passLong: 720,
  ballFriction: 300,
  ballMax: 980,
  keeper: 265,
  aiChase: 228,
};

// Stamina: 0-100, terkuras saat lari, pulih saat jalan biasa.
export const STAMINA = { max: 100, drain: 34, regen: 24, tiredAt: 12 };

// Waktu pertandingan (detik waktu nyata).
export const MATCH_LEN = 90;
export const GOLDEN_GOAL_LEN = 30;
export const KICKOFF_COUNTDOWN = 1.5;
export const GOAL_CELEBRATION = 1.6;

// Tembakan: sebaran sudut (radian) bertambah dengan power dan jarak.
export const SHOOT = {
  chargeTime: 0.8,
  spreadBase: 0.045,
  spreadPerPower: 0.16,
  minRange: 240,
};

// Kesulitan mengubah AI lawan: kecepatan, reaksi, dan akurasi tembakan.
export const DIFFICULTY = {
  mudah: {
    label: 'Mudah',
    aiSpeed: 188,
    aiReactionMs: 600,
    shotError: 0.24,
    keeperSave: 0.5,
    keeperBlunder: 0.16,
    aiShootRange: 300,
  },
  sedang: {
    label: 'Sedang',
    aiSpeed: 216,
    aiReactionMs: 400,
    shotError: 0.13,
    keeperSave: 0.7,
    keeperBlunder: 0.07,
    aiShootRange: 340,
  },
  sulit: {
    label: 'Sulit',
    aiSpeed: 246,
    aiReactionMs: 250,
    shotError: 0.07,
    keeperSave: 0.8,
    keeperBlunder: 0.02,
    aiShootRange: 380,
  },
};
export const DIFFICULTY_ORDER = ['mudah', 'sedang', 'sulit'];

// Warna tim dan UI.
export const COLORS = {
  red: '#d62626',
  redDark: '#8f1414',
  blue: '#2050d8',
  blueDark: '#122a7a',
  gold: '#ffc93c',
  cream: '#fff6d8',
  ink: '#101820',
  hudBg: 'rgba(8, 18, 12, 0.72)',
  panelBg: 'rgba(10, 22, 16, 0.88)',
  line: 'rgba(255, 255, 255, 0.85)',
};

// Formasi awal (x, y) — Garuda Merah menyerang ke kanan.
export const FORMATION = {
  red: [
    { role: 'keeper', x: 96, y: 360 },
    { role: 'def', x: 330, y: 212 },
    { role: 'def', x: 330, y: 508 },
    { role: 'fwd', x: 600, y: 282 },
    { role: 'fwd', x: 600, y: 438 },
  ],
  blue: [
    { role: 'keeper', x: 1184, y: 360 },
    { role: 'def', x: 950, y: 212 },
    { role: 'def', x: 950, y: 508 },
    { role: 'fwd', x: 680, y: 282 },
    { role: 'fwd', x: 680, y: 438 },
  ],
};

// Nama pemain untuk statistik dan komentar singkat.
export const NAMES = {
  red: ['Bima', 'Agus', 'Rian', 'Dedi', 'Fajar'],
  blue: ['Arka', 'Budi', 'Candra', 'Eko', 'Gilang'],
};
