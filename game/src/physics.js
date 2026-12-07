// GOL EMAS — fisika: gerak pemain, bola, tembakan, operan, tekel, gol.
// Aturan penting: tembakan memakai SPEED.shootBase / SPEED.shootPower
// (BUKAN SHOOT.* — itu undefined dan dulu membuat semua tembakan NaN).

import {
  BALL_R, GOAL_DEPTH, GOAL_MOUTH_HALF, KEEPER_R, PITCH, PITCH_CX,
  PITCH_CY, PLAYER_R, SHOOT, SPEED, STAMINA,
} from './config.js';
import { freeBall, giveBall, nearestFieldPlayer } from './state.js';

const GOAL_TOP = PITCH_CY - GOAL_MOUTH_HALF;
const GOAL_BOT = PITCH_CY + GOAL_MOUTH_HALF;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Gerakkan pemain yang dikontrol mengikuti vektor input (mx, my ternormalisasi). */
export function moveControlled(S, mx, my, sprinting, dt) {
  const p = S.players[S.controlledId];
  if (!p) return;
  if (p.slideT > 0) {
    p.slideT -= dt;
    if (p.slideT <= 0) {
      p.slideT = 0;
      if (p.hadSlide && !p.stoleBall) p.downT = 0.6;
      p.hadSlide = false;
      p.stoleBall = false;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
    p.y = clamp(p.y + p.vy * dt, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
    return;
  }
  if (p.downT > 0) {
    p.downT -= dt;
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const len = Math.hypot(mx, my);
  if (len < 0.08) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const nx = mx / Math.max(1, len);
  const ny = my / Math.max(1, len);
  let speed = SPEED.walk;
  if (sprinting && p.stamina > STAMINA.tiredAt) {
    speed = SPEED.sprint;
    p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
  } else {
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  }
  p.vx = nx * speed;
  p.vy = ny * speed;
  p.faceX = nx;
  p.faceY = ny;
  p.x = clamp(p.x + p.vx * dt, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
  p.y = clamp(p.y + p.vy * dt, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
  p.runPhase += dt * (sprinting ? 13 : 9);
}

/** Terapkan gerak pemain AI (sudah dihitung target/kecepatannya di ai.js). */
export function stepPlayer(S, p, dt) {
  if (p.downT > 0) {
    p.downT -= dt;
    p.vx = 0;
    p.vy = 0;
    return;
  }
  if (p.slideT > 0) {
    p.slideT -= dt;
    if (p.slideT <= 0) {
      p.slideT = 0;
      if (p.hadSlide && !p.stoleBall) p.downT = 0.6;
      p.hadSlide = false;
      p.stoleBall = false;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
    p.y = clamp(p.y + p.vy * dt, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
    return;
  }
  p.x = clamp(p.x + p.vx * dt, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
  p.y = clamp(p.y + p.vy * dt, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
  if (Math.hypot(p.vx, p.vy) > 20) {
    const l = Math.hypot(p.vx, p.vy);
    p.faceX = p.vx / l;
    p.faceY = p.vy / l;
    p.runPhase += dt * 10;
  }
}

/** Bola menempel di depan pemiliknya saat dribble. */
export function dribbleBall(S) {
  const b = S.ball;
  if (!b.owner) return;
  const o = b.owner;
  b.x = o.x + o.faceX * (PLAYER_R + BALL_R + 3);
  b.y = o.y + o.faceY * (PLAYER_R + BALL_R + 3);
  b.x = clamp(b.x, PITCH.left - GOAL_DEPTH, PITCH.right + GOAL_DEPTH);
  b.y = clamp(b.y, PITCH.top, PITCH.bottom);
}

/** Tendang bola: lepas = tembak ke arah gawang lawan. */
export function doShoot(S, player) {
  const b = S.ball;
  if (!b.owner || b.owner !== player) return false;
  const power = S.power / 100;
  const attackingRight = player.team === 'red';
  const goalX = attackingRight ? PITCH.right : PITCH.left;
  const goalY = PITCH_CY;
  const dx = goalX - b.x;
  const dy = goalY - b.y;
  const baseAng = Math.atan2(dy, dx);
  const distance = Math.hypot(dx, dy);
  const spread = SHOOT.spreadBase + SHOOT.spreadPerPower * power
    + (distance / 1400) * 0.12 + S.diff.shotError * (player.team === 'blue' ? 1 : 0.6);
  const ang = baseAng + (S.rng() * 2 - 1) * spread;
  const speed = SPEED.shootBase + power * SPEED.shootPower;
  freeBall(S);
  b.vx = Math.cos(ang) * speed;
  b.vy = Math.sin(ang) * speed;
  b.z = 0;
  b.vz = 26 + power * 90;
  b.shotBy = player.team;
  b.shotT = 0;
  b.lastTouch = player.team;
  b.beatKeeper = false;
  S.stats.shots[player.team] += 1;
  S.power = 0;
  S.charging = false;
  return true;
}

/** Oper ke rekan setim terbaik searah hadap pemain. */
export function doPass(S, player) {
  const b = S.ball;
  if (!b.owner || b.owner !== player) return false;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of S.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 620) continue;
    const dot = (dx * player.faceX + dy * player.faceY) / d;
    const score = dot * 2 - d / 500 + (mate.role === 'fwd' ? 0.25 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) {
    // Tidak ada rekan searah: oper ke rekan terdekat.
    best = nearestFieldPlayer(S, player.team, player.x, player.y);
    if (best === player) return false;
  }
  const dx = best.x - player.x;
  const dy = best.y - player.y;
  const d = Math.hypot(dx, dy);
  const speed = d > 320 ? SPEED.passLong : SPEED.pass;
  freeBall(S);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.passTarget = best;
  b.passFrom = player;
  b.lastTouch = player.team;
  S.stats.passes[player.team] += 1;
  return true;
}

/** Tekel geser: meluncur ke arah hadap; rebut bola kalau menyentuh. */
export function doTackle(S, player) {
  if (player.slideT > 0 || player.downT > 0) return false;
  player.slideT = 0.34;
  player.hadSlide = true;
  player.stoleBall = false;
  player.vx = player.faceX * SPEED.slide;
  player.vy = player.faceY * SPEED.slide;
  S.stats.tackles[player.team] += 1;
  spawnGrass(S, player.x, player.y);
  return true;
}

/** Partikel rumput saat tekel. */
export function spawnGrass(S, x, y) {
  for (let i = 0; i < 10; i++) {
    S.particles.push({
      kind: 'grass', x, y,
      vx: (S.rng() * 2 - 1) * 160, vy: (S.rng() * 2 - 1) * 160 - 40,
      life: 0.5 + S.rng() * 0.3, maxLife: 0.8, size: 3 + S.rng() * 3,
      color: '#7ddb4a',
    });
  }
}

/** Confetti emas saat gol. */
export function spawnConfetti(S) {
  const colors = ['#ffc93c', '#ff5d5d', '#ffffff', '#3fa9ff', '#7ddb4a'];
  for (let i = 0; i < 90; i++) {
    S.particles.push({
      kind: 'confetti',
      x: PITCH_CX + (S.rng() * 2 - 1) * 320,
      y: PITCH_CY - 160 + (S.rng() * 2 - 1) * 90,
      vx: (S.rng() * 2 - 1) * 90, vy: 60 + S.rng() * 160,
      life: 1.2 + S.rng() * 1.1, maxLife: 2.3, size: 4 + S.rng() * 4,
      color: colors[Math.floor(S.rng() * colors.length)],
    });
  }
}

/** Update bola bebas: gesekan, pantul dinding, tiang, dan perebutan. */
export function updateBall(S, dt) {
  const b = S.ball;
  if (b.owner) {
    dribbleBall(S);
    return;
  }
  if (b.shotT < 10) b.shotT += dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Bola "melambung" saat tendangan keras, lalu jatuh.
  if (b.z > 0 || b.vz > 0) {
    b.z += b.vz * dt;
    b.vz -= 260 * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
    }
  }
  // Gesekan.
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 0) {
    const ns = Math.max(0, sp - SPEED.ballFriction * dt);
    b.vx = (b.vx / sp) * ns;
    b.vy = (b.vy / sp) * ns;
  }
  // Dinding atas/bawah memantul.
  if (b.y < PITCH.top + BALL_R) {
    b.y = PITCH.top + BALL_R;
    b.vy = Math.abs(b.vy) * 0.72;
  }
  if (b.y > PITCH.bottom - BALL_R) {
    b.y = PITCH.bottom - BALL_R;
    b.vy = -Math.abs(b.vy) * 0.72;
  }
  // Tiang gawang: titik atas/bawah mulut gawang memantulkan bola.
  for (const gx of [PITCH.left, PITCH.right]) {
    for (const gy of [GOAL_TOP, GOAL_BOT]) {
      const d = dist(b.x, b.y, gx, gy);
      if (d < BALL_R + 5 && d > 0.01) {
        const nx = (b.x - gx) / d;
        const ny = (b.y - gy) / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 2 * dot * nx;
          b.vy -= 2 * dot * ny;
          b.vx *= 0.7;
          b.vy *= 0.7;
        }
        b.x = gx + nx * (BALL_R + 5);
        b.y = gy + ny * (BALL_R + 5);
      }
    }
  }
  // Dinding kiri/kanan di luar mulut gawang memantul; di dalam mulut = gol.
  if (b.x < PITCH.left - GOAL_DEPTH) {
    if (b.y > GOAL_TOP && b.y < GOAL_BOT) return 'goal-blue';
    b.x = PITCH.left - GOAL_DEPTH;
    b.vx = Math.abs(b.vx) * 0.7;
  }
  if (b.x > PITCH.right + GOAL_DEPTH) {
    if (b.y > GOAL_TOP && b.y < GOAL_BOT) return 'goal-red';
    b.x = PITCH.right + GOAL_DEPTH;
    b.vx = -Math.abs(b.vx) * 0.7;
  }
  if (b.x < PITCH.left + BALL_R && !(b.y > GOAL_TOP && b.y < GOAL_BOT)) {
    b.x = PITCH.left + BALL_R;
    b.vx = Math.abs(b.vx) * 0.7;
  }
  if (b.x > PITCH.right - BALL_R && !(b.y > GOAL_TOP && b.y < GOAL_BOT)) {
    b.x = PITCH.right - BALL_R;
    b.vx = -Math.abs(b.vx) * 0.7;
  }
  return null;
}

/** Siapa pun yang menyentuh bola bebas lebih dulu merebutnya. */
export function tryPickup(S) {
  const b = S.ball;
  if (b.owner) return;
  if (Math.hypot(b.vx, b.vy) > 640) return;
  for (const p of S.players) {
    if (p.downT > 0 || p.slideT > 0) continue;
    if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 2) {
      if (b.passTarget && b.passTarget !== p) {
        // Lawan memotong operan.
        if (b.passTarget.team !== p.team) {
          giveBall(S, p);
          return;
        }
        continue;
      }
      if (b.passTarget === p) {
        S.stats.passesOk[p.team] += 1;
      }
      giveBall(S, p);
      return;
    }
  }
}

/** Tekel yang menyentuh bola merebutnya; tekel meleset menjatuhkan pemain. */
export function resolveTackles(S) {
  const b = S.ball;
  for (const p of S.players) {
    if (p.slideT <= 0 || p.slideT > 0.3) continue;
    if (b.owner && b.owner.team === p.team) continue;
    const bx = b.owner ? b.owner.x : b.x;
    const by = b.owner ? b.owner.y : b.y;
    if (dist(p.x, p.y, bx, by) < PLAYER_R + BALL_R + 8) {
      const victim = b.owner;
      freeBall(S);
      b.vx = p.faceX * 300;
      b.vy = p.faceY * 300;
      b.lastTouch = p.team;
      giveBall(S, p);
      S.stats.tacklesOk[p.team] += 1;
      p.stoleBall = true;
      if (victim) {
        victim.downT = 0.5;
      }
      p.slideT = 0;
      p.vx = 0;
      p.vy = 0;
    }
  }
}

/** Kiper yang menyentuh tembakan keras menepis bola ke samping. */
export function keeperSaveCheck(S, keeper) {
  const b = S.ball;
  if (b.owner || !b.shotBy || b.shotBy === keeper.team) return false;
  if (b.beatKeeper) return false;
  const d = dist(keeper.x, keeper.y, b.x, b.y);
  if (d > KEEPER_R + BALL_R + 10) return false;
  // Blunder kecil di kesulitan mudah: kiper kadang gagal menepis.
  if (S.rng() < S.diff.keeperBlunder) {
    b.beatKeeper = true;
    return false;
  }
  if (S.rng() > S.diff.keeperSave) {
    b.beatKeeper = true;
    return false;
  }
  const away = keeper.team === 'red' ? 1 : -1;
  const up = b.y < PITCH_CY ? -1 : 1;
  b.vx = away * (180 + S.rng() * 160);
  b.vy = up * (220 + S.rng() * 160);
  b.vz = 40;
  b.shotBy = null;
  return true;
}

/** Update partikel (confetti/rumput) — deterministik dari S.rng. */
export function updateParticles(S, dt) {
  for (const pt of S.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.kind === 'confetti' ? 60 * dt : 320 * dt;
    pt.life -= dt;
  }
  S.particles = S.particles.filter((pt) => pt.life > 0);
}
