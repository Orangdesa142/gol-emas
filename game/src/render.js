// GOL EMAS — render: semua gambar di canvas 1280x720.
// Gambar utama (pitch, hero, trofi, sprite) dari game/assets/; sisanya
// digambar lewat kode. Tombol didaftar tiap frame agar klik bisa dicek.

import {
  BALL_R, COLORS, DIFFICULTY, DIFFICULTY_ORDER, GOAL_MOUTH_HALF, PITCH,
  PITCH_CX, PITCH_CY, PLAYER_R, VIEW_H, VIEW_W,
} from './config.js';
import { clockText, hash01, matchMinute, phaseText } from './state.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, color, outline = '#101820') {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = outline;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** Renderer: memuat gambar sekali, menggambar tiap frame. */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buttons = [];
    this.images = {};
    this.loaded = 0;
    this.onReady = null;
    const names = {
      pitch: 'assets/pitch.jpg',
      hero: 'assets/title-hero.jpg',
      winbg: 'assets/win-bg.jpg',
      red: 'assets/player-red.png',
      blue: 'assets/player-blue.png',
      keeper: 'assets/keeper.png',
      ball: 'assets/ball.png',
    };
    for (const [key, src] of Object.entries(names)) {
      const img = new Image();
      img.onload = () => {
        this.loaded += 1;
        if (this.loaded === Object.keys(names).length && this.onReady) this.onReady();
      };
      img.onerror = () => {
        this.loaded += 1;
        if (this.loaded === Object.keys(names).length && this.onReady) this.onReady();
      };
      img.src = src;
      this.images[key] = img;
    }
  }

  get imgReady() {
    return this.loaded >= 7;
  }

  drawImageCover(img, x, y, w, h) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    this.ctx.drawImage(img, x, y, w, h);
    return true;
  }

  button(id, x, y, w, h, label, opts = {}) {
    const ctx = this.ctx;
    const hover = opts.hover || false;
    ctx.save();
    roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = opts.fill || (hover ? '#e8b93a' : COLORS.gold);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(16, 24, 32, 0.55)';
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 26, opts.color || COLORS.ink);
    ctx.restore();
    if (opts.register !== false) {
      this.buttons.push({ id, x, y, w, h });
    }
  }

  /** Gambar satu frame penuh sesuai layar aktif. */
  draw(S, input) {
    const ctx = this.ctx;
    this.buttons = [];
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    // Screen shake deterministik dari S.time (hash, bukan Math.random).
    if (S.shakeT > 0) {
      const mag = S.shakeMag * (S.shakeT / 0.5);
      const ox = (hash01(Math.floor(S.time * 60) + 1) - 0.5) * 2 * mag;
      const oy = (hash01(Math.floor(S.time * 60) + 7) - 0.5) * 2 * mag;
      ctx.translate(ox, oy);
    }
    if (S.screen === 'title') this.drawTitle(S, true);
    else if (S.screen === 'howto') this.drawHowto(S);
    else if (S.screen === 'match' || S.screen === 'goal') this.drawMatch(S, input);
    else if (S.screen === 'pause') this.drawPause(S);
    else if (S.screen === 'win') this.drawEnd(S, true);
    else if (S.screen === 'lose') this.drawEnd(S, false);
    else if (S.screen === 'penalty') this.drawPenalty(S, input);
    if (S.screen === 'goal') this.drawGoalOverlay(S);
    ctx.restore();
    // Hint portrait: kecil di atas, jangan menutupi judul.
    if (window.innerHeight > window.innerWidth && S.screen !== 'title') {
      text(ctx, 'Putar HP ke landscape untuk layar lebih lega', VIEW_W / 2, 18, 15, 'rgba(255,255,255,0.85)');
    }
    // Daftarkan tombol sentuh untuk input (hanya saat mode sentuh aktif).
    if (input.touchMode && (S.screen === 'match' || S.screen === 'penalty')) {
      input.setTouchButtons(this.touchButtons(S));
    }
  }

  drawTitle(S, register) {
    const ctx = this.ctx;
    this.drawImageCover(this.images.hero, 0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = 'rgba(8, 16, 12, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlinedText(ctx, 'GOL EMAS', VIEW_W / 2, 150, 96, COLORS.gold);
    text(ctx, 'Final Piala Senja — Garuda Merah vs Biru Samudra', VIEW_W / 2, 224, 26, COLORS.cream);
    text(ctx, 'Menangkan final dalam 90 detik. Seri? Golden goal, lalu adu penalti!', VIEW_W / 2, 258, 19, 'rgba(255,246,216,0.9)');
    // Pilih kesulitan.
    text(ctx, 'KESULITAN', VIEW_W / 2, 318, 18, COLORS.cream);
    DIFFICULTY_ORDER.forEach((key, i) => {
      const x = VIEW_W / 2 - 300 + i * 210;
      const active = S.difficulty === key;
      this.button(`diff-${key}`, x, 340, 190, 52, DIFFICULTY[key].label.toUpperCase(), {
        fill: active ? COLORS.gold : 'rgba(255,255,255,0.85)',
        size: 22,
        register,
      });
    });
    this.button('start', VIEW_W / 2 - 140, 420, 280, 64, '▶  MULAI', { size: 30, register });
    this.button('howto', VIEW_W / 2 - 140, 500, 280, 54, 'CARA BERMAIN', {
      fill: 'rgba(255,255,255,0.88)', size: 22, register,
    });
    if (S.best) {
      text(ctx, `Skor terbaik: ${S.best}`, VIEW_W / 2, 590, 20, COLORS.gold);
    }
    text(ctx, 'Bibi Studio', VIEW_W / 2, 668, 26, COLORS.cream);
    text(ctx, 'Sepak bola arcade 5 lawan 5 • Keyboard, mouse, atau sentuh', VIEW_W / 2, 636, 16, 'rgba(255,246,216,0.75)');
  }

  drawHowto(S) {
    // Gambar judul TANPA mendaftarkan tombol (register:false) — kalau tombol
    // judul ikut terdaftar, tombol TUTUP tertutup dan layar mengunci.
    this.drawTitle(S, false);
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5, 12, 9, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const x = VIEW_W / 2 - 360;
    const y = 96;
    roundRect(ctx, x, y, 720, 480, 18);
    ctx.fillStyle = COLORS.panelBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.gold;
    ctx.stroke();
    outlinedText(ctx, 'CARA BERMAIN', VIEW_W / 2, y + 44, 34, COLORS.gold);
    const lines = [
      ['GERAK', 'WASD / panah — atau joystick virtual di HP'],
      ['TEMBAK', 'X / Spasi — tahan untuk isi power, lepas untuk menendang'],
      ['OPER', 'Z — oper ke rekan setim searah hadapmu'],
      ['LARI', 'Shift (tahan) — sprint, menguras stamina'],
      ['TEKEL', 'C — tekel geser; meleset = jatuh sebentar'],
      ['LAINNYA', 'Klik lapangan = tap-to-move • P / Esc = jeda • M = mute'],
      ['ATURAN', 'Laga 90 detik. Seri → golden goal 30 detik → adu penalti.'],
      ['TUJUAN', 'Cetak gol lebih banyak dari Biru Samudra dan jadi juara!'],
    ];
    lines.forEach(([head, body], i) => {
      const ly = y + 96 + i * 40;
      text(ctx, head, x + 24, ly, 19, COLORS.gold, 'left');
      text(ctx, body, x + 150, ly, 18, COLORS.cream, 'left');
    });
    this.button('howto-close', VIEW_W / 2 - 110, y + 420, 220, 50, 'TUTUP', { size: 24 });
  }

  drawHud(S) {
    const ctx = this.ctx;
    roundRect(ctx, VIEW_W / 2 - 330, 8, 660, 80, 12);
    ctx.fillStyle = COLORS.hudBg;
    ctx.fill();
    text(ctx, 'GARUDA MERAH', VIEW_W / 2 - 310, 34, 20, '#ff7a6b', 'left');
    text(ctx, `${S.score.red}  —  ${S.score.blue}`, VIEW_W / 2, 34, 30, '#ffffff');
    text(ctx, 'BIRU SAMUDRA', VIEW_W / 2 + 310, 34, 20, '#7db3ff', 'right');
    // Timer + menit + kesulitan di baris kedua HUD.
    text(ctx, `${clockText(S)}   •   ${phaseText(S)}   •   ${DIFFICULTY[S.difficulty].label}`, VIEW_W / 2, 68, 18, '#ffffff');
    // Tombol jeda + mute (pojok kanan atas).
    this.button('pause-btn', VIEW_W - 108, 12, 44, 44, 'II', { fill: 'rgba(255,255,255,0.85)', size: 20 });
    this.button('mute-btn', VIEW_W - 56, 12, 44, 44, S.muted ? '✕' : '♪', { fill: 'rgba(255,255,255,0.85)', size: 20 });
  }

  drawMatch(S, input) {
    const ctx = this.ctx;
    this.drawImageCover(this.images.pitch, 0, 0, VIEW_W, VIEW_H);
    // Bayangan + pemain + bola.
    const b = S.ball;
    for (const p of S.players) {
      this.drawShadow(p.x, p.y, 26, 8);
    }
    this.drawShadow(b.x, b.y, 16 + b.z * 0.1, 5);
    for (const p of S.players) {
      this.drawPlayer(S, p);
    }
    this.drawBall(S);
    // Partikel (confetti / rumput).
    for (const pt of S.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
    }
    ctx.globalAlpha = 1;
    this.drawHud(S);
    this.drawBars(S);
    // Countdown kickoff.
    if (S.countdown > 0) {
      const n = Math.ceil(S.countdown * 2);
      outlinedText(ctx, n > 2 ? 'SIAP...' : String(n), VIEW_W / 2, 300, 84, COLORS.gold);
    }
    if (S.messageT > 0 && S.message) {
      text(ctx, S.message, VIEW_W / 2, 120, 22, COLORS.cream);
    }
    if (input.touchMode) this.drawTouchUI(S, input);
  }

  drawShadow(x, y, rx, ry) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPlayer(S, p) {
    const ctx = this.ctx;
    const img = p.role === 'keeper' ? this.images.keeper : this.images[p.team];
    const size = p.role === 'keeper' ? 52 : 48;
    const bob = Math.sin(p.runPhase) * 2;
    const sliding = p.slideT > 0;
    ctx.save();
    ctx.translate(p.x, p.y + (sliding ? 2 : bob * 0.4));
    if (sliding) ctx.rotate(p.faceX >= 0 ? 0.5 : -0.5);
    if (p.downT > 0) ctx.globalAlpha = 0.55;
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, -size / 2, -size / 2 - 8, size, size);
    } else {
      ctx.fillStyle = p.team === 'red' ? COLORS.red : COLORS.blue;
      ctx.beginPath();
      ctx.arc(0, -8, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Cincin pemain yang dikontrol + panah arah hadap.
    if (p.controlled && S.screen === 'match') {
      ctx.save();
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.moveTo(p.x + p.faceX * 34, p.y - 6 + p.faceY * 34);
      ctx.lineTo(p.x + p.faceX * 24 - p.faceY * 6, p.y - 6 + p.faceY * 24 + p.faceX * 6);
      ctx.lineTo(p.x + p.faceX * 24 + p.faceY * 6, p.y - 6 + p.faceY * 24 - p.faceX * 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawBall(S) {
    const ctx = this.ctx;
    const b = S.ball;
    const size = 26 + b.z * 0.12;
    ctx.save();
    if (this.images.ball && this.images.ball.complete && this.images.ball.naturalWidth) {
      ctx.drawImage(this.images.ball, b.x - size / 2, b.y - size / 2 - 10 - b.z * 0.5, size, size);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y - 10 - b.z * 0.5, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#101820';
      ctx.stroke();
    }
    ctx.restore();
  }

  drawBars(S) {
    const ctx = this.ctx;
    const p = S.players[S.controlledId];
    // Bar stamina (kiri bawah).
    const sx = 24;
    const sy = VIEW_H - 44;
    roundRect(ctx, sx, sy, 220, 18, 9);
    ctx.fillStyle = 'rgba(8, 18, 12, 0.7)';
    ctx.fill();
    const sw = 220 * Math.max(0, (p ? p.stamina : 100) / 100);
    roundRect(ctx, sx, sy, Math.max(8, sw), 18, 9);
    ctx.fillStyle = p && p.stamina < 25 ? '#ff5d5d' : '#7ddb4a';
    ctx.fill();
    text(ctx, 'STAMINA', sx + 110, sy - 14, 13, COLORS.cream);
    // Bar power (tengah bawah, hanya saat mengisi tembakan).
    if (S.charging) {
      const px = VIEW_W / 2 - 150;
      const py = VIEW_H - 46;
      roundRect(ctx, px, py, 300, 22, 11);
      ctx.fillStyle = 'rgba(8, 18, 12, 0.7)';
      ctx.fill();
      const pw = 300 * (S.power / 100);
      roundRect(ctx, px, py, Math.max(8, pw), 22, 11);
      ctx.fillStyle = S.power > 75 ? '#ff5d5d' : COLORS.gold;
      ctx.fill();
      text(ctx, `POWER ${Math.round(S.power)}%`, VIEW_W / 2, py - 16, 15, COLORS.gold);
    }
  }

  touchButtons(S) {
    return [
      { action: 'shoot', x: VIEW_W - 118, y: VIEW_H - 168, w: 96, h: 96 },
      { action: 'pass', x: VIEW_W - 226, y: VIEW_H - 118, w: 76, h: 76 },
      { action: 'sprint', x: VIEW_W - 118, y: VIEW_H - 268, w: 76, h: 76 },
      { action: 'tackle', x: VIEW_W - 318, y: VIEW_H - 200, w: 76, h: 76 },
    ];
  }

  drawTouchUI(S, input) {
    const ctx = this.ctx;
    // Joystick virtual kiri bawah.
    const jx = 150;
    const jy = VIEW_H - 120;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(jx, jy, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(jx + input.joyDX * 40, jy + input.joyDY * 40, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Tombol kanan.
    for (const b of this.touchButtons(S)) {
      const label = { shoot: 'TEMBAK', pass: 'OPER', sprint: 'LARI', tackle: 'TEKEL' }[b.action];
      const held = input.held.has(b.action);
      ctx.save();
      ctx.globalAlpha = held ? 0.95 : 0.6;
      roundRect(ctx, b.x, b.y, b.w, b.h, b.action === 'shoot' ? 48 : 38);
      ctx.fillStyle = b.action === 'shoot' ? COLORS.red : '#1d3a2a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      text(ctx, label, b.x + b.w / 2, b.y + b.h / 2, b.action === 'shoot' ? 17 : 15, '#ffffff');
      ctx.restore();
    }
  }

  drawGoalOverlay(S) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8, 16, 12, 0.25)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlinedText(ctx, S.goalText || 'GOOOL!', VIEW_W / 2, 300, 110, COLORS.gold);
    text(ctx, `${S.goalScorer || ''} mencetak gol!  Skor ${S.score.red} - ${S.score.blue}`, VIEW_W / 2, 390, 26, COLORS.cream);
  }

  drawPause(S) {
    this.drawMatch(S, { touchMode: false, held: new Set(), joyDX: 0, joyDY: 0 });
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5, 12, 9, 0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlinedText(ctx, 'JEDA', VIEW_W / 2, 170, 64, COLORS.cream);
    this.button('resume', VIEW_W / 2 - 140, 260, 280, 58, 'LANJUTKAN', { size: 26 });
    this.button('pause-howto', VIEW_W / 2 - 140, 336, 280, 54, 'CARA BERMAIN', { fill: 'rgba(255,255,255,0.88)', size: 22 });
    this.button('quit-title', VIEW_W / 2 - 140, 408, 280, 54, 'KELUAR KE JUDUL', { fill: 'rgba(255,255,255,0.88)', size: 22 });
  }

  drawEnd(S, won) {
    const ctx = this.ctx;
    this.drawImageCover(this.images.winbg, 0, 0, VIEW_W, VIEW_H);
    // Layar kalah: tanpa confetti, overlay digelapkan 0,78.
    ctx.fillStyle = won ? 'rgba(8, 16, 12, 0.45)' : 'rgba(5, 8, 12, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (won) {
      for (const pt of S.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
      }
      ctx.globalAlpha = 1;
    }
    outlinedText(ctx, won ? 'JUARA!' : 'KALAH TIPIS', VIEW_W / 2, 130, 72, won ? COLORS.gold : '#ff8a7a');
    text(ctx, won ? 'Garuda Merah Menang!' : 'Coba Lagi — Piala Senja Menanti!', VIEW_W / 2, 190, 26, COLORS.cream);
    text(ctx, `Skor akhir  ${S.score.red} - ${S.score.blue}   •   ${DIFFICULTY[S.difficulty].label}`, VIEW_W / 2, 228, 22, '#ffffff');
    // Statistik.
    const st = S.stats;
    const possTotal = Math.max(1, st.poss.red + st.poss.blue);
    const possRed = Math.round((st.poss.red / possTotal) * 100);
    const rows = [
      ['Tembakan', st.shots.red, st.shots.blue],
      ['Operan sukses', `${st.passesOk.red}/${st.passes.red}`, `${st.passesOk.blue}/${st.passes.blue}`],
      ['Tekel sukses', `${st.tacklesOk.red}/${st.tackles.red}`, `${st.tacklesOk.blue}/${st.tackles.blue}`],
      ['Penguasaan bola', `${possRed}%`, `${100 - possRed}%`],
    ];
    const x = VIEW_W / 2 - 300;
    const y = 268;
    roundRect(ctx, x, y, 600, 40 + rows.length * 42, 14);
    ctx.fillStyle = COLORS.panelBg;
    ctx.fill();
    text(ctx, 'STATISTIK', VIEW_W / 2, y + 24, 18, COLORS.gold);
    text(ctx, 'MERAH', x + 430, y + 24, 16, '#ff7a6b', 'center');
    text(ctx, 'BIRU', x + 540, y + 24, 16, '#7db3ff', 'center');
    rows.forEach(([label, a, c], i) => {
      const ry = y + 58 + i * 42;
      text(ctx, label, x + 24, ry, 19, COLORS.cream, 'left');
      text(ctx, String(a), x + 430, ry, 19, '#ffffff');
      text(ctx, String(c), x + 540, ry, 19, '#ffffff');
    });
    if (S.result && S.result.penalty) {
      text(ctx, `Adu penalti ${S.result.penalty.red} - ${S.result.penalty.blue}`, VIEW_W / 2, y + 52 + rows.length * 42, 18, COLORS.gold);
    }
    this.button('again', VIEW_W / 2 - 290, 560, 270, 58, 'MAIN LAGI', { size: 26 });
    this.button('to-title', VIEW_W / 2 + 20, 560, 270, 58, 'JUDUL', { fill: 'rgba(255,255,255,0.88)', size: 26 });
    text(ctx, 'Bibi Studio', VIEW_W / 2, 668, 22, COLORS.cream);
  }

  drawPenalty(S, input) {
    const ctx = this.ctx;
    this.drawImageCover(this.images.pitch, 0, 0, VIEW_W, VIEW_H);
    for (const p of S.players) this.drawShadow(p.x, p.y, 26, 8);
    this.drawShadow(S.ball.x, S.ball.y, 16, 5);
    for (const p of S.players) this.drawPlayer(S, p);
    this.drawBall(S);
    this.drawHud(S);
    const pen = S.penalty;
    // Panel penalti di BAWAH HUD (jangan menabrak skor/timer).
    const x = VIEW_W / 2 - 330;
    const y = 100;
    roundRect(ctx, x, y, 660, 150, 16);
    ctx.fillStyle = COLORS.panelBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.gold;
    ctx.stroke();
    outlinedText(ctx, 'ADU PENALTI', VIEW_W / 2, y + 30, 30, COLORS.gold);
    text(ctx, `Garuda Merah ${pen.red}  -  ${pen.blue} Biru Samudra`, VIEW_W / 2, y + 66, 22, '#ffffff');
    text(ctx, pen.prompt, VIEW_W / 2, y + 100, 19, COLORS.cream);
    if (pen.phase === 'aim' && pen.kicker === 'red') {
      const aimLabels = ['◀ KIRI', 'TENGAH', 'KANAN ▶'];
      text(ctx, `Arah: ${aimLabels[pen.aimX + 1]}  •  Tinggi: ${pen.aimY === 1 ? 'ATAS' : pen.aimY === -1 ? 'BAWAH' : 'TENGAH'}`, VIEW_W / 2, y + 128, 18, COLORS.gold);
    }
    if (S.charging) {
      const px = VIEW_W / 2 - 150;
      const py = y + 118;
      roundRect(ctx, px, py, 300, 18, 9);
      ctx.fillStyle = 'rgba(8, 18, 12, 0.7)';
      ctx.fill();
      roundRect(ctx, px, py, Math.max(8, 300 * (S.power / 100)), 18, 9);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
    }
    if (input.touchMode) this.drawTouchUI(S, input);
    if (pen.phase === 'done') {
      text(ctx, pen.resultText, VIEW_W / 2, y + 128, 18, COLORS.gold);
    }
  }
}
