// Procedural Web Audio sculpting foley: mallet-on-chisel marble clinks, gravel scatter,
// satin polishing brush, grumpy undo sigh, and grand marble-break reveal chord.
export class StoneSound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
  noiseBuffer(ctx, sec) {
    const n = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  playChisel(power = 0.7, taps = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const count = Math.max(1, Math.min(2, taps));
    for (let k = 0; k < count; k++) {
      const t = now + k * 0.135;
      const gainK = k === 0 ? 1 : 0.78;
      // 1) Crisp steel-on-marble tink
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      const base = 1850 + (Math.random() - 0.5) * 420 + (1 - power) * 320;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.58, t + 0.055);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(0.095 * power * gainK, t + 0.003);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(og).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);

      // 2) Wooden mallet body thud
      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(195 + Math.random() * 35, t);
      thud.frequency.exponentialRampToValueAtTime(72, t + 0.08);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(0.16 * power * gainK, t + 0.004);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      thud.connect(tg).connect(ctx.destination);
      thud.start(t);
      thud.stop(t + 0.11);

      // 3) Stone chip grit burst
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(ctx, 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900 + Math.random() * 900, t);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.11 * power * gainK, t + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(bp).connect(ng).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.16);
    }
  }
  playPolish() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.28);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.linearRampToValueAtTime(2400, now + 0.14);
    bp.frequency.linearRampToValueAtTime(1200, now + 0.27);
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.28);
  }
  playUndoGrumpy() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Playful "hmm-mph!" descending double-note + soft reverse dust pull
    const notes = [[340, 290, 0], [275, 195, 0.11]];
    for (const [f0, f1, dt] of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0, now + dt);
      o.frequency.exponentialRampToValueAtTime(f1, now + dt + 0.11);
      g.gain.setValueAtTime(0.0001, now + dt);
      g.gain.linearRampToValueAtTime(0.075, now + dt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.125);
      o.connect(g).connect(ctx.destination);
      o.start(now + dt);
      o.stop(now + dt + 0.13);
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.24);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(800, now);
    lp.frequency.exponentialRampToValueAtTime(2800, now + 0.22);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.04, now + 0.18);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    src.connect(lp).connect(ng).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.24);
  }
  playReveal() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Marble crack spark followed by warm rising museum chord
    this.playChisel(1.0, 1);
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((freq, i) => {
      const t = now + 0.26 + i * 0.075;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.052, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.3);
    });
  }
}
