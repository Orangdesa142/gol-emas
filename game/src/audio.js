// GOL EMAS — audio: semua bunyi disintesis WebAudio, tanpa file suara.
// Math.random() hanya dipakai di sini untuk noise (bukan state permainan).

/** Sistem audio kecil: peluit, tendangan, sorakan, fanfare, klik UI. */
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  /** Dibuat setelah interaksi pertama (kebijakan autoplay browser). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 1.2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
  }

  tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol, filterFreq, when = 0) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 900;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.25, t0 + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  click() {
    this.tone(660, 0.07, 'square', 0.08);
  }

  beep() {
    this.tone(880, 0.12, 'sine', 0.16);
  }

  kick(power) {
    const v = 0.15 + (power || 0.5) * 0.25;
    this.tone(150, 0.12, 'sine', v, 0, 55);
    this.noise(0.06, 0.1, 500);
  }

  bounce() {
    this.tone(320, 0.05, 'triangle', 0.07);
  }

  whistle(long) {
    const d = long ? 0.9 : 0.28;
    this.tone(2200, d, 'square', 0.09);
    this.tone(2350, d, 'square', 0.05);
    if (long) {
      this.tone(2200, 0.5, 'square', 0.09, 1.0);
      this.tone(2350, 0.5, 'square', 0.05, 1.0);
    }
  }

  cheer() {
    this.noise(1.6, 0.32, 1000);
    this.noise(1.2, 0.2, 1800, 0.1);
    this.tone(523, 0.25, 'triangle', 0.1, 0.05);
    this.tone(659, 0.25, 'triangle', 0.1, 0.2);
    this.tone(784, 0.4, 'triangle', 0.12, 0.35);
  }

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.14, i * 0.16));
    this.noise(1.8, 0.2, 1400, 0.2);
  }

  sad() {
    const notes = [392, 370, 349, 311];
    notes.forEach((f, i) => this.tone(f, 0.4, 'sawtooth', 0.06, i * 0.28));
  }

  tackle() {
    this.noise(0.18, 0.16, 300);
  }
}
