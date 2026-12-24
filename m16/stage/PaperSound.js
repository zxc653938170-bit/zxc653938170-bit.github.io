const STORAGE_KEY = 'mbti_origami_muted';
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class PaperSound {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.noteIdx = 0;
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 0.6);
      const buf = this.ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      // Warm pink-ish noise
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        ch[i] = (b0 + b1 + b2 + white * 0.09) * 1.4;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  playFold() {
    const ctx = this._ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Bandpass paper crease rustle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880 + Math.random() * 260, now);
    bp.Q.setValueAtTime(1.6, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.2, 0.25);

    // Soft paper thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now + 0.02);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.001, now + 0.02);
    oGain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now + 0.02);
    osc.stop(now + 0.16);
  }

  playUnfold() {
    const ctx = this._ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, now);
    bp.frequency.linearRampToValueAtTime(1100, now + 0.18);
    bp.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0.1, 0.25);
  }

  playPaint() {
    const ctx = this._ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Dry brush swish
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 0.14);
    bp.Q.setValueAtTime(2.0, now);

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    src.connect(bp);
    bp.connect(bGain);
    bGain.connect(ctx.destination);
    src.start(now, 0.05, 0.2);

    // Warm felt-piano/marimba chime
    const freq = PENTATONIC[this.noteIdx % PENTATONIC.length];
    this.noteIdx++;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.exponentialRampToValueAtTime(0.055, now + 0.018);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(nGain);
    nGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playMilestone() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.45);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playReveal() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm Cmaj9 chord bloom
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.35);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.4);
    });
  }
}
