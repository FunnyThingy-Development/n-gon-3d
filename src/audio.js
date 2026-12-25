// Procedural Web Audio synthesizer tuned for n-gon's crisp mechanical/physics soundscape

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.timeScale = 1;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.28;
    this.master.connect(this.ctx.destination);

    // Pre-build 1s white noise buffer
    const len = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.28;
  }

  setTimeScale(scale) {
    this.timeScale = Math.max(0.25, Math.min(1.2, scale));
  }

  _pitch(f) {
    return f * (0.45 + 0.55 * this.timeScale);
  }

  _tone(type, fStart, fEnd, dur, gainPeak = 0.25, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, this._pitch(fStart)), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, this._pitch(fEnd)), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, freq, q = 1, gainPeak = 0.2, filterType = 'bandpass') {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(this._pitch(freq), t);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainPeak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  nail() {
    this._tone('triangle', 680 + Math.random() * 90, 170, 0.06, 0.22);
    this._noise(0.04, 2400, 1.5, 0.12);
  }

  shotgun() {
    this._tone('sawtooth', 190, 48, 0.22, 0.34);
    this._noise(0.24, 900, 0.6, 0.42, 'lowpass');
  }

  superball() {
    this._tone('sine', 420 + Math.random() * 80, 920, 0.09, 0.22);
    this._tone('triangle', 260, 140, 0.08, 0.12);
  }

  bounce() {
    this._tone('sine', 520 + Math.random() * 200, 260, 0.06, 0.11);
  }

  wave() {
    this._tone('sine', 240, 620, 0.22, 0.22);
    this._tone('triangle', 120, 80, 0.28, 0.18);
  }

  missile() {
    this._tone('sawtooth', 160, 380, 0.18, 0.18);
    this._noise(0.32, 1100, 0.8, 0.26, 'bandpass');
  }

  explode() {
    this._tone('sawtooth', 120, 28, 0.42, 0.36);
    this._noise(0.45, 420, 0.5, 0.45, 'lowpass');
  }

  laser() {
    this._tone('sawtooth', 1100, 680, 0.07, 0.12);
    this._tone('sine', 1650, 1300, 0.06, 0.08);
  }

  jump() {
    this._tone('sine', 160, 340, 0.12, 0.16);
  }

  land(intensity = 0.5) {
    const v = Math.min(0.25, 0.06 + intensity * 0.14);
    this._tone('sine', 110, 48, 0.09, v);
    this._noise(0.06, 360, 0.8, v * 0.5, 'lowpass');
  }

  boost() {
    this._tone('sine', 200, 760, 0.25, 0.24);
    this._tone('triangle', 300, 980, 0.2, 0.14, 0.02);
  }

  button(pressed = true) {
    this._tone('square', pressed ? 320 : 240, pressed ? 520 : 180, 0.08, 0.16);
  }

  door() {
    this._noise(0.45, 220, 1.4, 0.22, 'lowpass');
    this._tone('triangle', 95, 72, 0.38, 0.16);
  }

  portal() {
    this._tone('sine', 340, 1180, 0.26, 0.22);
    this._tone('sine', 680, 290, 0.32, 0.18, 0.04);
  }

  gravFlip() {
    this._tone('sawtooth', 120, 420, 0.3, 0.16);
    this._tone('sine', 420, 90, 0.36, 0.22, 0.05);
  }

  fizzle() {
    this._noise(0.2, 3200, 2.2, 0.2, 'bandpass');
    this._tone('sawtooth', 880, 140, 0.16, 0.12);
  }

  grab() {
    this._tone('sine', 280, 460, 0.09, 0.16);
  }

  throwBlock() {
    this._tone('triangle', 460, 160, 0.14, 0.24);
    this._noise(0.12, 950, 1.0, 0.16);
  }

  hit() {
    this._tone('square', 220, 90, 0.055, 0.14);
  }

  mobDeath() {
    this._tone('sawtooth', 290, 65, 0.22, 0.2);
    this._noise(0.18, 1200, 0.7, 0.22);
  }

  hurt() {
    this._tone('sawtooth', 150, 62, 0.2, 0.3);
    this._noise(0.16, 480, 0.6, 0.26, 'lowpass');
  }

  pickup() {
    this._tone('sine', 520, 780, 0.1, 0.18);
    this._tone('sine', 780, 1040, 0.12, 0.18, 0.06);
  }

  levelClear() {
    this._tone('triangle', 392, 392, 0.16, 0.18, 0);
    this._tone('triangle', 494, 494, 0.16, 0.18, 0.09);
    this._tone('triangle', 587, 587, 0.18, 0.18, 0.18);
    this._tone('triangle', 784, 784, 0.36, 0.22, 0.28);
  }

  train() {
    this._noise(0.7, 160, 0.7, 0.22, 'lowpass');
    this._tone('sawtooth', 68, 52, 0.65, 0.12);
  }

  timeShift(slow) {
    this._tone('sine', slow ? 480 : 120, slow ? 110 : 520, 0.28, 0.22);
  }
}

export const sfx = new SoundEngine();
