// GOL EMAS — staged states deterministik untuk screenshot (?shot=).
// Setiap shot mengatur state permainan persis dari seed yang sama, tanpa
// Math.random() / Date.now(), supaya tangkapan layar bisa diulang.

import { PITCH, PITCH_CX, PITCH_CY } from './config.js';
import { createGame, giveBall, resetKickoff } from './state.js';
import { spawnConfetti } from './physics.js';

/** Terapkan satu staged shot ke state S. Mengembalikan true bila dikenal. */
export function applyShot(S, name) {
  S.shotMode = name;
  if (name === 'cover') {
    S.screen = 'title';
    S.difficulty = 'sedang';
    S.best = 'Menang 3-1 (Sedang)';
    return true;
  }
  if (name === 'play') {
    S.screen = 'match';
    S.clock = 34.6;
    S.score = { red: 1, blue: 0 };
    const red = S.players;
    // Pertandingan berjalan: kedua tim tersebar, bola di kaki penyerang merah.
    red[1].x = 420; red[1].y = 200;
    red[2].x = 430; red[2].y = 520;
    red[3].x = 820; red[3].y = 300;
    red[4].x = 760; red[4].y = 470;
    red[5].x = 1184; red[5].y = 330;
    red[6].x = 900; red[6].y = 250;
    red[7].x = 880; red[7].y = 510;
    red[8].x = 700; red[8].y = 330;
    red[9].x = 640; red[9].y = 430;
    red[3].controlled = true;
    S.controlledId = 3;
    red[3].faceX = 1; red[3].faceY = 0;
    red[3].stamina = 72;
    giveBall(S, red[3]);
    S.stats.shots = { red: 4, blue: 2 };
    S.stats.passes = { red: 9, blue: 6 };
    S.stats.passesOk = { red: 7, blue: 4 };
    S.stats.poss = { red: 21, blue: 13 };
    return true;
  }
  if (name === 'goal') {
    S.screen = 'goal';
    S.clock = 52.3;
    S.score = { red: 2, blue: 0 };
    S.goalScorer = 'Fajar';
    S.goalText = 'GOOOL!';
    S.goalTimer = 1.2;
    S.shakeT = 0.4;
    S.shakeMag = 7;
    const red = S.players;
    red[3].x = 980; red[3].y = 350;
    red[4].x = 900; red[4].y = 430;
    red[5].x = 1184; red[5].y = 300;
    S.ball.x = 1200; S.ball.y = 355;
    S.ball.vx = 500; S.ball.vy = -40;
    spawnConfetti(S);
    return true;
  }
  if (name === 'win') {
    S.screen = 'win';
    S.clock = 90;
    S.score = { red: 3, blue: 1 };
    S.result = { outcome: 'win', score: { red: 3, blue: 1 } };
    S.stats.shots = { red: 11, blue: 6 };
    S.stats.passes = { red: 22, blue: 15 };
    S.stats.passesOk = { red: 17, blue: 10 };
    S.stats.tackles = { red: 9, blue: 12 };
    S.stats.tacklesOk = { red: 5, blue: 4 };
    S.stats.poss = { red: 54, blue: 36 };
    spawnConfetti(S);
    return true;
  }
  if (name === 'lose') {
    S.screen = 'lose';
    S.clock = 90;
    S.score = { red: 1, blue: 2 };
    S.result = { outcome: 'lose', score: { red: 1, blue: 2 } };
    S.stats.shots = { red: 8, blue: 9 };
    S.stats.passes = { red: 18, blue: 20 };
    S.stats.passesOk = { red: 12, blue: 14 };
    S.stats.tackles = { red: 11, blue: 8 };
    S.stats.tacklesOk = { red: 4, blue: 5 };
    S.stats.poss = { red: 41, blue: 49 };
    return true;
  }
  S.shotMode = null;
  return false;
}

/** Daftar shot yang didukung (untuk ?shot= yang tidak dikenal). */
export function knownShots() {
  return ['cover', 'play', 'goal', 'win', 'lose'];
}

/** Siapkan state awal dari parameter URL (seed + shot). */
export function stateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const seedRaw = parseInt(params.get('seed') || '1', 10);
  const seed = Number.isFinite(seedRaw) ? seedRaw : 1;
  const difficulty = ['mudah', 'sedang', 'sulit'].includes(params.get('diff'))
    ? params.get('diff')
    : 'sedang';
  const S = createGame(seed, difficulty);
  const shot = params.get('shot');
  if (shot && knownShots().includes(shot)) {
    applyShot(S, shot);
  } else {
    resetKickoff(S, 'red');
    S.countdown = 0;
  }
  return S;
}
