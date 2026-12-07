// GOL EMAS — kecerdasan buatan: rekan setim, lawan, dan kiper.
// Semua keputusan memakai S.rng (seeded); tidak ada Math.random() di sini.

import {
  BALL_R, GOAL_MOUTH_HALF, PITCH, PITCH_CX, PITCH_CY, PLAYER_R, SPEED,
} from './config.js';
import { doPass, doShoot, doTackle } from './physics.js';
import { nearestFieldPlayer } from './state.js';

const GOAL_TOP = PITCH_CY - GOAL_MOUTH_HALF;
const GOAL_BOT = PITCH_CY + GOAL_MOUTH_HALF;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Arahkan pemain ke titik (tx, ty) dengan kecepatan tertentu. */
export function steerTo(p, tx, ty, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
}

/** Kiper: jaga garis gawang mengikuti posisi y bola, menyelam saat tembakan datang. */
export function updateKeeper(S, keeper, dt) {
  const b = S.ball;
  // Kiper yang menguasai bola segera mendistribusikannya ke bek.
  if (b.owner === keeper) {
    keeper.thinkT -= dt;
    if (keeper.thinkT <= 0) {
      keeper.thinkT = 1.0;
      doPass(S, keeper);
    }
    return;
  }
  keeper.thinkT = 0.9;
  const goalX = keeper.team === 'red' ? PITCH.left + 14 : PITCH.right - 14;
  const diving = b.shotBy && b.shotBy !== keeper.team
    && Math.abs(b.vx) > 320
    && ((keeper.team === 'red' && b.vx < 0) || (keeper.team === 'blue' && b.vx > 0));
  let targetY = PITCH_CY + (b.y - PITCH_CY) * 0.8;
  if (diving) {
    // Menyelam ke arah lintasan bola.
    const t = clamp((goalX - b.x) / (b.vx || 1), 0, 0.8);
    targetY = clamp(b.y + b.vy * t, GOAL_TOP - 10, GOAL_BOT + 10);
  }
  targetY = clamp(targetY, GOAL_TOP + 6, GOAL_BOT - 6);
  const dy = targetY - keeper.y;
  const speed = diving ? SPEED.keeper * 1.7 : SPEED.keeper;
  keeper.vy = clamp(dy * 6, -speed, speed);
  keeper.vx = clamp((goalX - keeper.x) * 4, -speed, speed);
  keeper.faceX = keeper.team === 'red' ? 1 : -1;
  keeper.faceY = 0;
}

/** Rekan setim AI: jaga formasi, dukung serangan, kejar bola bila bebas. */
export function updateTeammate(S, p, dt) {
  const b = S.ball;
  const attackingRight = true;
  const myGoalX = PITCH.left;
  const oppGoalX = PITCH.right;
  p.thinkT -= dt;

  // Rekan yang membawa bola: giring ke depan, oper kalau ditekan.
  if (b.owner === p) {
    const goalDist = dist(p.x, p.y, oppGoalX, PITCH_CY);
    if (goalDist < 300 && p.thinkT <= 0) {
      S.power = 55 + S.rng() * 30;
      doShoot(S, p);
      p.thinkT = 1.2;
      return;
    }
    const presser = nearestFieldPlayer(S, 'blue', p.x, p.y);
    if (presser && dist(presser.x, presser.y, p.x, p.y) < 90 && p.thinkT <= 0) {
      doPass(S, p);
      p.thinkT = 1.0;
      return;
    }
    steerTo(p, oppGoalX - 60, PITCH_CY + (p.y < PITCH_CY ? -60 : 60), SPEED.aiChase * 0.9);
    return;
  }

  // Bola bebas: yang terdekat mengejar, lainnya kembali ke formasi.
  if (!b.owner) {
    const closest = nearestFieldPlayer(S, 'red', b.x, b.y);
    if (closest === p) {
      steerTo(p, b.x, b.y, SPEED.aiChase);
      return;
    }
  }

  // Bertahan: bek menahan garis antara bola dan gawang sendiri.
  const supportX = p.role === 'def'
    ? clamp(b.x * 0.35 + myGoalX * 0.65, PITCH.left + 60, PITCH_CX + 120)
    : clamp(b.x * 0.55 + PITCH_CX * 0.45, PITCH.left + 120, PITCH.right - 80);
  const supportY = clamp(p.homeY + (b.y - PITCH_CY) * 0.3, PITCH.top + 40, PITCH.bottom - 40);
  // Kalau lawan membawa bola dan dekat, bek terdekat menekan.
  if (b.owner && b.owner.team === 'blue' && p.role === 'def') {
    const closestDef = S.players
      .filter((q) => q.team === 'red' && q.role === 'def' && !q.controlled)
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0];
    if (closestDef === p && dist(p.x, p.y, b.x, b.y) < 260) {
      steerTo(p, b.x, b.y, SPEED.aiChase);
      if (S.graceT <= 0 && dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 14 && p.thinkT <= 0) {
        doTackle(S, p);
        p.thinkT = 1.4;
      }
      return;
    }
  }
  steerTo(p, supportX, supportY, SPEED.aiChase * 0.75);
}

/** Lawan AI: menyerang, menembak, mengoper, dan menekan. */
export function updateOpponent(S, p, dt) {
  const b = S.ball;
  const myGoalX = PITCH.right;
  const oppGoalX = PITCH.left;
  p.thinkT -= dt;

  // Masa tenggang kickoff: lawan menahan jarak, tidak menekel.
  if (S.graceT > 0 && b.owner && b.owner.team === 'red') {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < 170) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    steerTo(p, b.x, b.y, S.diff.aiSpeed * 0.6);
    return;
  }

  // Lawan membawa bola: giring ke gawang pemain, tembak bila dalam jarak.
  if (b.owner === p) {
    const goalDist = dist(p.x, p.y, oppGoalX, PITCH_CY);
    const ctrl = S.players[S.controlledId];
    const pressed = ctrl && dist(ctrl.x, ctrl.y, p.x, p.y) < 110;
    if (goalDist < S.diff.aiShootRange && p.thinkT <= 0) {
      S.power = 60 + S.rng() * 35;
      doShoot(S, p);
      p.thinkT = 1.6;
      return;
    }
    if (pressed && p.thinkT <= 0 && S.rng() < 0.6) {
      doPass(S, p);
      p.thinkT = 1.2;
      return;
    }
    const laneY = PITCH_CY + (p.y < PITCH_CY ? -70 : 70) * (S.rng() < 0.02 ? -1 : 1);
    steerTo(p, oppGoalX + 70, clamp(laneY, PITCH.top + 50, PITCH.bottom - 50), S.diff.aiSpeed);
    return;
  }

  // Bola bebas: yang terdekat mengejar.
  if (!b.owner) {
    const closest = nearestFieldPlayer(S, 'blue', b.x, b.y);
    if (closest === p) {
      steerTo(p, b.x, b.y, S.diff.aiSpeed);
      return;
    }
  }

  // Lawan menguasai bola: yang terdekat menekan pembawa bola.
  if (b.owner && b.owner.team === 'red') {
    const closest = S.players
      .filter((q) => q.team === 'blue' && q.role !== 'keeper')
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0];
    if (closest === p) {
      steerTo(p, b.x, b.y, S.diff.aiSpeed);
      if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 12 && p.thinkT <= 0) {
        doTackle(S, p);
        p.thinkT = 1.6;
      }
      return;
    }
    // Lainnya menutup ruang ke gawang sendiri.
    const guardX = clamp(b.x * 0.4 + myGoalX * 0.6, PITCH_CX, PITCH.right - 60);
    const guardY = clamp(p.homeY + (b.y - PITCH_CY) * 0.35, PITCH.top + 40, PITCH.bottom - 40);
    steerTo(p, guardX, guardY, S.diff.aiSpeed * 0.7);
    return;
  }

  // Menyerang tanpa bola: maju mendukung.
  const pushX = clamp(b.x * 0.6 + PITCH_CX * 0.4, PITCH.left + 80, PITCH.right - 120);
  const pushY = clamp(p.homeY + (b.y - PITCH_CY) * 0.3, PITCH.top + 40, PITCH.bottom - 40);
  steerTo(p, pushX, pushY, S.diff.aiSpeed * 0.7);
}

/** Jalankan semua AI untuk satu frame. */
export function updateAi(S, dt) {
  for (const p of S.players) {
    if (p.controlled) continue;
    if (p.role === 'keeper') updateKeeper(S, p, dt);
    else if (p.team === 'red') updateTeammate(S, p, dt);
    else updateOpponent(S, p, dt);
  }
}

/** Kiper pemain (AI) menebak arah saat adu penalti. */
export function keeperPenaltyGuess(S) {
  const r = S.rng();
  if (r < 0.34) return -1;
  if (r < 0.67) return 0;
  return 1;
}

/** AI memilih sudut tendangan penalti. */
export function aiPenaltyAim(S) {
  const r = S.rng();
  const ax = r < 0.36 ? -1 : r < 0.68 ? 0 : 1;
  const ay = S.rng() < 0.25 ? 1 : S.rng() < 0.5 ? 0 : -1;
  return { ax, ay };
}
