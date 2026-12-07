// GOL EMAS — input: keyboard, mouse (klik tombol + tap-to-move), dan sentuh.
// Sentuh terdeteksi lewat matchMedia('(pointer: coarse)') + listener pertama di
// window (bukan dari elemen yang tersembunyi). Semua tekanan tombol bersifat
// edge-triggered: tekan cepat tetap tercatat.

import { VIEW_H, VIEW_W } from './config.js';

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyX: 'shoot', Space: 'shoot',
  KeyZ: 'pass',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyC: 'tackle',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  Enter: 'confirm',
};

/** Sistem input: keyboard + pointer + joystick virtual + tombol sentuh. */
export class InputSys {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.moveX = 0;
    this.moveY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerDown = false;
    this.clicks = [];
    this.joyActive = false;
    this.joyId = null;
    this.joyBaseX = 0;
    this.joyBaseY = 0;
    this.joyDX = 0;
    this.joyDY = 0;
    this.touchMode = false;
    this.touchButtons = [];
    this.onFirstTouch = null;
    this._detectTouch();
    this._bindKeyboard();
    this._bindPointer();
  }

  _detectTouch() {
    try {
      if (window.matchMedia('(pointer: coarse)').matches) this.touchMode = true;
    } catch (e) {
      // matchMedia tidak tersedia: tetap tunggu sentuhan pertama.
    }
    window.addEventListener('touchstart', () => {
      if (!this.touchMode) {
        this.touchMode = true;
        if (this.onFirstTouch) this.onFirstTouch();
      }
    }, { passive: true });
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.held.add(action);
        this.pressed.add(action);
      }
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      this.held.delete(action);
      this.released.add(action);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });
  }

  _toGameCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW_W,
      y: ((clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  _bindPointer() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      const p = this._toGameCoords(e.clientX, e.clientY);
      this.pointerX = p.x;
      this.pointerY = p.y;
      this.pointerDown = true;
      if (e.pointerType === 'touch') {
        this.touchMode = true;
        if (this.onFirstTouch) this.onFirstTouch();
      }
      const joy = this._joyZone(p.x, p.y);
      if (joy && this.touchMode) {
        this.joyActive = true;
        this.joyId = e.pointerId;
        this.joyBaseX = joy.cx;
        this.joyBaseY = joy.cy;
        this.joyDX = 0;
        this.joyDY = 0;
        return;
      }
      const btn = this._touchButtonAt(p.x, p.y);
      if (btn) {
        this.held.add(btn);
        this.pressed.add(btn);
        return;
      }
      this.clicks.push({ x: p.x, y: p.y, pointerType: e.pointerType });
    });
    c.addEventListener('pointermove', (e) => {
      const p = this._toGameCoords(e.clientX, e.clientY);
      this.pointerX = p.x;
      this.pointerY = p.y;
      if (this.joyActive && e.pointerId === this.joyId) {
        const dx = p.x - this.joyBaseX;
        const dy = p.y - this.joyBaseY;
        const len = Math.hypot(dx, dy);
        const max = 62;
        const cl = len > max ? max / len : 1;
        this.joyDX = (dx * cl) / max;
        this.joyDY = (dy * cl) / max;
      }
    });
    const endPointer = (e) => {
      if (this.joyActive && e.pointerId === this.joyId) {
        this.joyActive = false;
        this.joyId = null;
        this.joyDX = 0;
        this.joyDY = 0;
      }
      this.pointerDown = false;
      for (const b of ['shoot', 'pass', 'sprint', 'tackle']) {
        if (this.held.has(b)) {
          this.held.delete(b);
          this.released.add(b);
        }
      }
    };
    c.addEventListener('pointerup', endPointer);
    c.addEventListener('pointercancel', endPointer);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Zona joystick virtual (kiri bawah) dalam koordinat game. */
  _joyZone(x, y) {
    if (x > 300 || y < VIEW_H - 260) return null;
    return { cx: 150, cy: VIEW_H - 120 };
  }

  /** Tombol sentuh terdaftar oleh render (kanan bawah). */
  setTouchButtons(buttons) {
    this.touchButtons = buttons;
  }

  _touchButtonAt(x, y) {
    for (const b of this.touchButtons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
    }
    return null;
  }

  /** Vektor gerak gabungan: keyboard / joystick / panah. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    if (this.joyActive) {
      x += this.joyDX;
      y += this.joyDY;
    }
    return { x, y };
  }

  wasPressed(action) {
    return this.pressed.has(action);
  }

  wasReleased(action) {
    return this.released.has(action);
  }

  isHeld(action) {
    return this.held.has(action);
  }

  /** Dipanggil tiap frame setelah game membaca input. */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.clicks.length = 0;
  }
}
