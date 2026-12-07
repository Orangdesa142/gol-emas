// GOL EMAS — main: game loop, state machine layar, dan penghubung input.
// Alur: Title → Cara Bermain → Match → GOOOL! → (Golden Goal) → Penalti →
// Menang/Kalah + statistik. Satu frame: baca input → update → gambar.

import {
  DIFFICULTY, GOAL_MOUTH_HALF, MATCH_LEN, PITCH, PITCH_CX, PITCH_CY,
  SHOOT, SPEED, VIEW_H, VIEW_W,
} from './config.js';
import { AudioSys } from './audio.js';
import { aiPenaltyAim, keeperPenaltyGuess, updateAi } from './ai.js';
import { InputSys } from './input.js';
import {
  doPass, doShoot, doTackle, keeperSaveCheck, resolveTackles,
  spawnConfetti, tryPickup, updateBall, updateParticles,
} from './physics.js';
import { Renderer } from './render.js';
import { stateFromUrl } from './shots.js';
import {
  autoSwitchControl, clockText, createGame, freeBall, giveBall,
  resetKickoff,
} from './state.js';
import { moveControlled, stepPlayer } from './physics.js';

const BEST_KEY = 'gol-emas-best';
const GOAL_TOP = PITCH_CY - GOAL_MOUTH_HALF;
const GOAL_BOT = PITCH_CY + GOAL_MOUTH_HALF;

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new InputSys(canvas);
const audio = new AudioSys();
let S = stateFromUrl();
let lastTs = 0;
let fpsAccum = 0;
let fpsFrames = 0;

try {
  const storedBest = window.localStorage.getItem(BEST_KEY);
  if (storedBest) S.best = storedBest;
} catch (e) {
  // localStorage tidak tersedia: biarkan S.best apa adanya (mis. dari shot).
}

/** Simpan hasil terbaik (kemenangan terakhir) di localStorage. */
function saveBest(text) {
  S.best = text;
  try {
    window.localStorage.setItem(BEST_KEY, text);
  } catch (e) {
    // localStorage tidak tersedia: abaikan.
  }
}

/** Mulai pertandingan baru dengan kesulitan aktif. */
function startMatch() {
  const seed = S.seed;
  const difficulty = S.difficulty;
  const best = S.best;
  const muted = S.muted;
  S = createGame(seed, difficulty);
  S.best = best;
  S.muted = muted;
  audio.setMuted(muted);
  S.screen = 'match';
  resetKickoff(S, 'red');
  audio.ensure();
  audio.whistle(false);
  audio.beep();
  exposeDebug();
}

/** Kembali ke layar judul (state baru, seed sama). */
function toTitle() {
  const seed = S.seed;
  const best = S.best;
  const muted = S.muted;
  S = createGame(seed, 'sedang');
  S.best = best;
  S.muted = muted;
  audio.setMuted(muted);
  S.screen = 'title';
  exposeDebug();
}

/** Rayakan gol: overlay GOOOL! + confetti + sorakan + shake. */
function celebrateGoal(scorerTeam, scorerName) {
  S.screen = 'goal';
  S.goalTimer = 1.6;
  S.goalScorer = scorerName;
  S.goalText = 'GOOOL!';
  S.shakeT = 0.5;
  S.shakeMag = 8;
  S.crowdFlash = 1;
  spawnConfetti(S);
  audio.cheer();
  audio.whistle(false);
}

/** Setelah gol: reset kickoff untuk tim yang kebobolan. */
function afterGoalReset() {
  const conceded = S.lastGoalTeam === 'red' ? 'blue' : 'red';
  S.screen = 'match';
  resetKickoff(S, conceded);
}

/** Akhiri pertandingan normal / golden goal. */
function finishMatch() {
  const won = S.score.red > S.score.blue;
  S.screen = won ? 'win' : 'lose';
  S.result = { outcome: won ? 'win' : 'lose', score: { ...S.score } };
  if (won) {
    saveBest(`Menang ${S.score.red}-${S.score.blue} (${DIFFICULTY[S.difficulty].label})`);
    audio.fanfare();
    spawnConfetti(S);
  } else {
    audio.sad();
  }
  audio.whistle(true);
}

/** Mulai adu penalti setelah skor seri. */
function startPenalty() {
  S.screen = 'penalty';
  S.penalty = {
    red: 0, blue: 0, round: 1, kicker: 'red',
    phase: 'aim', aimX: 0, aimY: 0,
    kicksTaken: { red: 0, blue: 0 },
    prompt: 'Giliran Garuda Merah menendang!',
    resultText: '',
  };
  setupPenaltyKick(S);
  audio.whistle(false);
}

/** Atur posisi pemain + bola untuk satu tendangan penalti. */
function setupPenaltyKick(S) {
  const pen = S.penalty;
  const shooterTeam = pen.kicker;
  const keeperTeam = shooterTeam === 'red' ? 'blue' : 'red';
  const goalX = shooterTeam === 'red' ? PITCH.right : PITCH.left;
  const spotX = shooterTeam === 'red' ? PITCH_CX + 260 : PITCH_CX - 260;
  for (const p of S.players) {
    if (p.team === shooterTeam && p.role === 'fwd') {
      p.x = spotX;
      p.y = PITCH_CY;
      p.faceX = shooterTeam === 'red' ? 1 : -1;
      p.faceY = 0;
      p.vx = 0; p.vy = 0;
    } else if (p.team === keeperTeam && p.role === 'keeper') {
      p.x = goalX + (keeperTeam === 'red' ? 16 : -16);
      p.y = PITCH_CY;
      p.vx = 0; p.vy = 0;
    } else {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0; p.vy = 0;
    }
  }
  const shooter = S.players.find(
    (p) => p.team === shooterTeam && p.role === 'fwd' && Math.abs(p.y - PITCH_CY) < 60,
  ) || S.players.find((p) => p.team === shooterTeam && p.role === 'fwd');
  S.ball.x = spotX + (shooterTeam === 'red' ? 30 : -30);
  S.ball.y = PITCH_CY;
  S.ball.vx = 0; S.ball.vy = 0; S.ball.z = 0; S.ball.vz = 0;
  S.ball.owner = null;
  S.ball.passTarget = null;
  if (shooter) giveBall(S, shooter);
  pen.phase = 'aim';
  pen.aimX = 0;
  pen.aimY = 0;
  pen.prompt = shooterTeam === 'red'
    ? 'Pilih sudut (← → ↑ ↓), tahan TEMBAK untuk power, lepas!'
    : 'Biru Samudra menendang… kiper Garuda bersiap!';
  S.power = 0;
  S.charging = false;
}

/** Selesaikan satu tendangan penalti (penendang = tim pen.kicker). */
function resolvePenaltyKick(S) {
  const pen = S.penalty;
  const shooterTeam = pen.kicker;
  const aimX = pen.aimX;
  const aimY = pen.aimY;
  const power = S.power;
  let saved = false;
  if (shooterTeam === 'red') {
    const guess = keeperPenaltyGuess(S);
    saved = guess === aimX && aimY !== 1;
    if (guess === aimX && aimY === 1 && S.rng() < 0.5) saved = true;
    if (power < 25 && S.rng() < 0.35) saved = true;
  } else {
    const aim = aiPenaltyAim(S);
    pen.aimX = aim.ax;
    pen.aimY = aim.ay;
    const guess = keeperPenaltyGuess(S);
    saved = guess === aim.ax && aim.ay !== 1;
    if (guess === aim.ax && aim.ay === 1 && S.rng() < 0.5) saved = true;
  }
  if (!saved) {
    pen[shooterTeam] += 1;
    pen.resultText = shooterTeam === 'red' ? 'GOL! Garuda Merah mencetak!' : 'GOL! Biru Samudra mencetak!';
    audio.cheer();
  } else {
    pen.resultText = shooterTeam === 'red' ? 'DITEPIS! Kiper Biru Samudra menyelamatkan!' : 'DITEPIS! Kiper Garuda menyelamatkan!';
    audio.tackle();
  }
  pen.kicksTaken[shooterTeam] += 1;
  pen.phase = 'done';
  pen.doneT = 1.6;
  S.power = 0;
  S.charging = false;
  freeBall(S);
  S.ball.vx = (shooterTeam === 'red' ? 1 : -1) * (380 + power * 3);
  S.ball.vy = aimY * 120;
}

/** Lanjut ke tendangan penalti berikutnya atau akhiri adu penalti. */
function nextPenalty(S) {
  const pen = S.penalty;
  const r = pen.kicksTaken.red;
  const b = pen.kicksTaken.blue;
  const decide = () => {
    if (r >= 3 && b >= 3) {
      if (pen.red !== pen.blue) return true;
      if (r === b && r > 3) return true;
    }
    if (r === 3 && b < 3 && pen.red > pen.blue + (3 - b)) return true;
    if (b === 3 && r < 3 && pen.blue > pen.red + (3 - r)) return true;
    if (r >= 3 && b >= 3 && r === b) return pen.red !== pen.blue;
    return false;
  };
  if (decide()) {
    const won = pen.red > pen.blue;
    S.screen = won ? 'win' : 'lose';
    S.result = {
      outcome: won ? 'win' : 'lose',
      score: { ...S.score },
      penalty: { red: pen.red, blue: pen.blue },
    };
    if (won) {
      saveBest(`Menang penalti ${pen.red}-${pen.blue} (${DIFFICULTY[S.difficulty].label})`);
      audio.fanfare();
      spawnConfetti(S);
    } else {
      audio.sad();
    }
    return;
  }
  pen.kicker = pen.kicker === 'red' ? 'blue' : 'red';
  pen.round = Math.max(pen.kicksTaken.red, pen.kicksTaken.blue) + 1;
  setupPenaltyKick(S);
}

/** Update pertandingan berjalan (layar match). */
function updateMatch(dt) {
  const b = S.ball;
  // Hitung mundur kickoff: pemain diam.
  if (S.countdown > 0) {
    S.countdown -= dt;
    if (S.countdown <= 0) {
      S.countdown = 0;
      audio.beep();
    }
    return;
  }
  // Jam pertandingan.
  if (S.phase === 'normal') {
    S.clock += dt;
    if (S.clock >= MATCH_LEN) {
      if (S.score.red === S.score.blue) {
        S.phase = 'golden';
        S.ggClock = 0;
        S.message = 'Seri! GOLDEN GOAL — gol pertama menang!';
        S.messageT = 2.5;
        audio.whistle(false);
        resetKickoff(S, 'blue');
      } else {
        finishMatch();
        return;
      }
    }
  } else {
    S.ggClock += dt;
    if (S.ggClock >= 30) {
      startPenalty();
      return;
    }
  }
  if (S.messageT > 0) S.messageT -= dt;
  if (S.shakeT > 0) S.shakeT -= dt;
  if (S.graceT > 0) S.graceT -= dt;

  // Penguasaan bola.
  if (b.owner) S.stats.poss[b.owner.team] += dt;
  else if (b.lastTouch) S.stats.poss[b.lastTouch] += dt * 0.5;

  // Input pemain yang dikontrol.
  const mv = input.moveVector();
  let mx = mv.x;
  let my = mv.y;
  if (S.tapTarget && Math.hypot(mx, my) < 0.1) {
    const p = S.players[S.controlledId];
    const dx = S.tapTarget.x - p.x;
    const dy = S.tapTarget.y - p.y;
    if (Math.hypot(dx, dy) > 24) {
      mx = dx / Math.hypot(dx, dy);
      my = dy / Math.hypot(dx, dy);
    } else {
      S.tapTarget = null;
    }
  }
  const sprinting = input.isHeld('sprint');
  moveControlled(S, mx, my, sprinting, dt);

  // Tembak: tahan = isi power, lepas = tendang.
  const ctrl = S.players[S.controlledId];
  // Kalau bola direbut saat mengisi power, batalkan isi daya.
  if (S.charging && b.owner !== ctrl) {
    S.charging = false;
    S.power = 0;
  }
  if (input.wasPressed('shoot') && b.owner === ctrl) {
    S.charging = true;
    S.power = 0;
    audio.ensure();
  }
  if (S.charging) {
    if (input.isHeld('shoot')) {
      S.power = Math.min(100, S.power + (100 / SHOOT.chargeTime) * dt);
    } else {
      if (doShoot(S, ctrl)) audio.kick(S.power / 100);
    }
  }
  if (input.wasPressed('pass') && b.owner === ctrl) {
    if (doPass(S, ctrl)) audio.click();
  }
  if (input.wasPressed('tackle')) {
    if (doTackle(S, ctrl)) audio.tackle();
  }
  if (input.wasPressed('pause')) {
    S.prevScreen = 'match';
    S.screen = 'pause';
    return;
  }

  // AI + fisika.
  updateAi(S, dt);
  for (const p of S.players) {
    if (!p.controlled) stepPlayer(S, p, dt);
  }
  const goal = updateBall(S, dt);
  tryPickup(S);
  resolveTackles(S);
  for (const p of S.players) {
    if (p.role === 'keeper') keeperSaveCheck(S, p);
  }
  // Ganti kontrol otomatis ke pemain terdekat bola.
  if (!b.owner || b.owner.team === 'blue') autoSwitchControl(S);
  else if (b.owner.team === 'red' && b.owner.role !== 'keeper' && b.owner.id !== S.controlledId) {
    const cur = S.players[S.controlledId];
    if (cur) cur.controlled = false;
    b.owner.controlled = true;
    S.controlledId = b.owner.id;
  }
  updateParticles(S, dt);

  // Gol?
  if (goal === 'goal-red' || goal === 'goal-blue') {
    const scorerTeam = goal === 'goal-red' ? 'red' : 'blue';
    S.score[scorerTeam] += 1;
    S.lastGoalTeam = scorerTeam;
    const scorer = S.players.find((p) => p.team === scorerTeam && p.role === 'fwd');
    if (S.phase === 'golden') {
      finishMatch();
      return;
    }
    celebrateGoal(scorerTeam, scorer ? scorer.name : 'Garuda');
  }
}

/** Update layar GOOOL! (jeda singkat lalu kickoff lagi). */
function updateGoal(dt) {
  S.goalTimer -= dt;
  updateParticles(S, dt);
  if (S.shakeT > 0) S.shakeT -= dt;
  if (S.goalTimer <= 0) afterGoalReset();
}

/** Update adu penalti. */
function updatePenalty(dt) {
  const pen = S.penalty;
  if (!pen) return;
  if (pen.phase === 'done') {
    pen.doneT -= dt;
    updateBall(S, dt);
    updateParticles(S, dt);
    if (pen.doneT <= 0) nextPenalty(S);
    return;
  }
  if (pen.kicker === 'red') {
    // Pemain memilih sudut dengan panah/joystick.
    if (input.wasPressed('left')) pen.aimX = Math.max(-1, pen.aimX - 1);
    if (input.wasPressed('right')) pen.aimX = Math.min(1, pen.aimX + 1);
    if (input.wasPressed('up')) pen.aimY = 1;
    if (input.wasPressed('down')) pen.aimY = -1;
    const mv = input.moveVector();
    if (mv.x < -0.5) pen.aimX = -1;
    else if (mv.x > 0.5) pen.aimX = 1;
    if (mv.y < -0.5) pen.aimY = 1;
    else if (mv.y > 0.5) pen.aimY = -1;
    if (input.wasPressed('shoot')) {
      S.charging = true;
      S.power = 0;
      audio.ensure();
    }
    if (S.charging) {
      if (input.isHeld('shoot')) {
        S.power = Math.min(100, S.power + (100 / SHOOT.chargeTime) * dt);
      } else {
        resolvePenaltyKick(S);
      }
    }
    if (input.wasPressed('pause')) {
      S.prevScreen = 'penalty';
      S.screen = 'pause';
    }
  } else {
    // Giliran AI: tendang otomatis setelah jeda singkat.
    pen.aiT = (pen.aiT || 0) + dt;
    if (pen.aiT > 1.2) {
      pen.aiT = 0;
      S.power = 55 + S.rng() * 35;
      resolvePenaltyKick(S);
    }
  }
  // Kiper bergeser mengikuti aim (visual).
  const keeperTeam = pen.kicker === 'red' ? 'blue' : 'red';
  const keeper = S.players.find((p) => p.team === keeperTeam && p.role === 'keeper');
  if (keeper) {
    const goalX = keeperTeam === 'red' ? PITCH.left + 16 : PITCH.right - 16;
    keeper.x = goalX;
    keeper.y += ((PITCH_CY + (pen.aimX || 0) * 30) - keeper.y) * dt * 3;
  }
}

/** Tangani klik tombol (dari input.clicks, dicocokkan ke renderer.buttons). */
function handleClicks() {
  for (const click of input.clicks) {
    let hit = null;
    for (const btn of renderer.buttons) {
      if (click.x >= btn.x && click.x <= btn.x + btn.w
        && click.y >= btn.y && click.y <= btn.y + btn.h) {
        hit = btn.id;
        break;
      }
    }
    if (hit) {
      audio.ensure();
      audio.click();
      handleButton(hit);
      continue;
    }
    // Klik di lapangan saat match = tap-to-move.
    if (S.screen === 'match' && S.countdown <= 0) {
      S.tapTarget = { x: click.x, y: click.y };
      if (input.touchMode) S.touchLog.push(`tap ${Math.round(click.x)},${Math.round(click.y)}`);
    }
  }
}

function handleButton(id) {
  if (id === 'start') {
    startMatch();
  } else if (id === 'howto') {
    S.prevScreen = S.screen;
    S.screen = 'howto';
  } else if (id === 'howto-close') {
    S.screen = S.prevScreen === 'howto' ? 'title' : S.prevScreen;
    if (S.screen === 'howto') S.screen = 'title';
  } else if (id.startsWith('diff-')) {
    S.difficulty = id.slice(5);
    S.diff = DIFFICULTY[S.difficulty];
  } else if (id === 'pause-btn') {
    if (S.screen === 'match' || S.screen === 'penalty') {
      S.prevScreen = S.screen;
      S.screen = 'pause';
    }
  } else if (id === 'mute-btn') {
    S.muted = !S.muted;
    audio.setMuted(S.muted);
  } else if (id === 'resume') {
    S.screen = S.prevScreen;
  } else if (id === 'pause-howto') {
    S.prevScreen = 'pause';
    S.screen = 'howto';
  } else if (id === 'quit-title') {
    toTitle();
  } else if (id === 'again') {
    startMatch();
  } else if (id === 'to-title') {
    toTitle();
  }
}

/** Satu frame game. */
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, Math.max(0, (ts - lastTs) / 1000 || 0.016));
  lastTs = ts;
  S.time += dt;
  S.frame += 1;
  fpsAccum += dt;
  fpsFrames += 1;
  if (fpsAccum >= 1) {
    S.debug.fps = Math.round(fpsFrames / fpsAccum);
    S.debug.frames += fpsFrames;
    fpsAccum = 0;
    fpsFrames = 0;
  }
  // Mute global.
  if (input.wasPressed('mute')) {
    S.muted = !S.muted;
    audio.setMuted(S.muted);
  }
  // Enter di judul = mulai.
  if (S.screen === 'title' && input.wasPressed('confirm')) {
    startMatch();
  }
  if (S.screen === 'howto' && (input.wasPressed('confirm') || input.wasPressed('pause'))) {
    S.screen = S.prevScreen === 'howto' ? 'title' : S.prevScreen;
  }
  if (S.screen === 'pause' && input.wasPressed('pause')) {
    S.screen = S.prevScreen;
  }
  if (S.screen === 'win' || S.screen === 'lose') {
    if (input.wasPressed('confirm')) startMatch();
    updateParticles(S, dt);
    if (S.shakeT > 0) S.shakeT -= dt;
  }
  if (!S.shotMode) {
    if (S.screen === 'match') updateMatch(dt);
    else if (S.screen === 'goal') updateGoal(dt);
    else if (S.screen === 'penalty') updatePenalty(dt);
  }
  handleClicks();
  renderer.draw(S, input);
  input.endFrame();
}

/** Handle debug untuk QA (Playwright): state + tombol + input. */
function exposeDebug() {
  window.__GOL__ = { S, input, renderer, audio };
}

input.onFirstTouch = () => {
  S.touchSeen = true;
};

exposeDebug();
requestAnimationFrame(frame);
