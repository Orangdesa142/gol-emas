// GOL EMAS — state permainan.
// Semua state pertandingan tinggal di satu objek S. RNG mulberry32 dari ?seed=
// adalah satu-satunya sumber keacakan gameplay (tidak ada Date.now() /
// Math.random() untuk state permainan).

import {
  BALL_R, DIFFICULTY, FORMATION, GOAL_MOUTH_HALF, MATCH_LEN, NAMES,
  PITCH, PITCH_CX, PITCH_CY, PLAYER_R, STAMINA,
} from './config.js';

/** RNG deterministik mulberry32. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash deterministik dari angka (untuk screen shake tanpa Math.random). */
export function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function makePlayer(team, index, spot) {
  return {
    id: team === 'red' ? index : 5 + index,
    team,
    role: spot.role,
    name: NAMES[team][index],
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    faceX: team === 'red' ? 1 : -1,
    faceY: 0,
    stamina: STAMINA.max,
    controlled: false,
    slideT: 0,
    downT: 0,
    runPhase: 0,
    hasBall: false,
    thinkT: 0,
    targetX: spot.x,
    targetY: spot.y,
  };
}

/** Objek state baru untuk satu pertandingan. */
export function createGame(seed, difficulty) {
  const rng = mulberry32(seed);
  const players = [];
  FORMATION.red.forEach((spot, i) => players.push(makePlayer('red', i, spot)));
  FORMATION.blue.forEach((spot, i) => players.push(makePlayer('blue', i, spot)));
  const S = {
    seed,
    rng,
    difficulty,
    diff: DIFFICULTY[difficulty],
    screen: 'title',
    prevScreen: 'title',
    shotMode: null,
    clock: 0,
    phase: 'normal',
    ggClock: 0,
    score: { red: 0, blue: 0 },
    players,
    ball: {
      x: PITCH_CX, y: PITCH_CY, vx: 0, vy: 0,
      owner: null, z: 0, vz: 0, lastTouch: null,
      passTarget: null, passFrom: null, shotBy: null, shotT: 0,
      beatKeeper: false,
    },
    stats: {
      shots: { red: 0, blue: 0 },
      passes: { red: 0, blue: 0 },
      passesOk: { red: 0, blue: 0 },
      tackles: { red: 0, blue: 0 },
      tacklesOk: { red: 0, blue: 0 },
      poss: { red: 0, blue: 0 },
    },
    controlledId: 3,
    power: 0,
    charging: false,
    countdown: 0,
    goalTimer: 0,
    goalScorer: null,
    goalText: '',
    shakeT: 0,
    shakeMag: 0,
    particles: [],
    crowdFlash: 0,
    tapTarget: null,
    muted: false,
    best: null,
    message: '',
    messageT: 0,
    graceT: 0,
    penalty: null,
    result: null,
    time: 0,
    frame: 0,
    touchSeen: false,
    touchLog: [],
    debug: { fps: 0, frames: 0, fpsT: 0 },
  };
  players[3].controlled = true;
  return S;
}

/** Kembalikan semua pemain ke formasi dan bola ke tengah (kickoff). */
export function resetKickoff(S, kickoffTeam) {
  for (const p of S.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.slideT = 0;
    p.downT = 0;
    p.hasBall = false;
    p.stamina = Math.max(p.stamina, 55);
  }
  const b = S.ball;
  b.x = PITCH_CX;
  b.y = PITCH_CY;
  b.vx = 0;
  b.vy = 0;
  b.z = 0;
  b.vz = 0;
  b.owner = null;
  b.passTarget = null;
  b.shotBy = null;
  b.beatKeeper = false;
  // Tim yang kebobolan memulai dari tengah.
  const starter = S.players.find(
    (p) => p.team === kickoffTeam && p.role === 'fwd' && p.y < PITCH_CY,
  );
  if (starter) {
    starter.x = PITCH_CX - (kickoffTeam === 'red' ? 26 : -26);
    starter.y = PITCH_CY + 24;
    giveBall(S, starter);
  }
  S.countdown = 1.5;
  S.graceT = 1.2;
  S.tapTarget = null;
  S.power = 0;
  S.charging = false;
}

/** Serahkan bola ke seorang pemain (dribble). */
export function giveBall(S, player) {
  if (S.ball.owner) S.ball.owner.hasBall = false;
  S.ball.owner = player;
  S.ball.passTarget = null;
  S.ball.shotBy = null;
  S.ball.vx = 0;
  S.ball.vy = 0;
  S.ball.z = 0;
  S.ball.vz = 0;
  // Bola langsung menempel di depan pemiliknya (penting untuk shot staged).
  S.ball.x = player.x + player.faceX * (PLAYER_R + BALL_R + 3);
  S.ball.y = player.y + player.faceY * (PLAYER_R + BALL_R + 3);
  player.hasBall = true;
  S.ball.lastTouch = player.team;
}

/** Lepaskan bola (bebas, tidak dimiliki siapa pun). */
export function freeBall(S) {
  if (S.ball.owner) S.ball.owner.hasBall = false;
  S.ball.owner = null;
  S.ball.passTarget = null;
}

/** Pemain lapangan terdekat bola dari satu tim. */
export function nearestFieldPlayer(S, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of S.players) {
    if (p.team !== team || p.role === 'keeper') continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Ganti pemain yang dikontrol ke pemain lapangan terdekat bola. */
export function autoSwitchControl(S) {
  const b = S.ball;
  const target = nearestFieldPlayer(S, 'red', b.x, b.y);
  if (!target || target.id === S.controlledId) return;
  const cur = S.players[S.controlledId];
  if (cur) cur.controlled = false;
  target.controlled = true;
  S.controlledId = target.id;
}

/** Menit pertandingan 0'-90' dari detik berjalan. */
export function matchMinute(S) {
  return Math.min(90, Math.floor(S.clock));
}

/** Sisa waktu tampil di HUD (mm:ss). */
export function clockText(S) {
  const remain = S.phase === 'golden'
    ? Math.max(0, 30 - S.ggClock)
    : Math.max(0, MATCH_LEN - S.clock);
  const m = Math.floor(remain / 60);
  const s = Math.floor(remain % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Teks fase untuk HUD: "90'" atau "GOLDEN GOAL". */
export function phaseText(S) {
  if (S.phase === 'golden') return 'GOLDEN GOAL';
  return `${matchMinute(S)}'`;
}
