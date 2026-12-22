// audio.js — every sound is synthesized with WebAudio: a puttering engine
// that follows your speed, drift squeal, boost whoosh, pickup chime, spin
// whistle, countdown beeps and a little steel-drum victory riff. No files.

export class ReefAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftOsc = null;
    this.driftGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch tracks speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.engineOsc2.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Drift squeal: a narrow band of noise, gain follows the slide.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = 6;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;
    src.connect(band); band.connect(this.driftGain); this.driftGain.connect(this.master);
    src.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  updateEngine(speedFrac, drifting, boosting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 55 + speedFrac * 165 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(pitch, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(pitch * 1.5 + 3, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedFrac * 0.05 : 0, t, 0.1);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.045 : 0, t, 0.06);
  }

  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, vol, freq) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  countdownBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.2); this.tone(990, 0.16, 'triangle', 0.2, null, 0.08); }
  useItem() { this.noiseBurst(0.35, 0.16, 900); this.tone(320, 0.3, 'sawtooth', 0.08, 720); }
  boost() { this.noiseBurst(0.5, 0.2, 600); }
  bump() { this.tone(90, 0.18, 'sine', 0.3, 50); this.noiseBurst(0.12, 0.14, 300); }
  spin() { this.tone(900, 0.7, 'sine', 0.18, 240); }
  shieldPop() { this.tone(1200, 0.25, 'sine', 0.2, 500); }
  warning() { this.tone(1175, 0.14, 'square', 0.12); this.tone(1175, 0.14, 'square', 0.12, null, 0.2); }
  lapChime(finalLap) {
    const notes = finalLap ? [523, 659, 784, 1047] : [523, 784];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.2, null, i * 0.13));
  }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((n, i) => this.tone(n, 0.42, 'triangle', 0.22, null, i * 0.17));
  }
}
