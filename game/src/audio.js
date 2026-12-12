// All sound is synthesised with WebAudio: a slow two-oscillator pad that
// drifts through a minor progression, plus small chimes for embers, keys,
// the gate and the win. No audio files, no network.

const CHORDS = [
  [110.0, 164.81, 220.0], // A minor
  [87.31, 130.81, 174.61], // F major
  [98.0, 146.83, 196.0], // G major
  [82.41, 123.47, 164.81], // E minor
];

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.chordIndex = 0;
    this.padTimer = null;
  }
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startPad();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
  startPad() {
    const playChord = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const chord = CHORDS[this.chordIndex % CHORDS.length];
      this.chordIndex++;
      for (const freq of chord) {
        for (const detune of [-4, 4]) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          osc.detune.value = detune;
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.035, t + 2.4);
          gain.gain.linearRampToValueAtTime(0, t + 8.4);
          osc.connect(gain).connect(this.master);
          osc.start(t);
          osc.stop(t + 8.6);
        }
      }
      this.padTimer = setTimeout(playChord, 7600);
    };
    playChord();
  }
  tone(freq, { type = 'sine', gain = 0.12, attack = 0.01, decay = 0.35, delay = 0, slide = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + decay);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(env).connect(this.master);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }
  footstep(sprinting) {
    this.tone(sprinting ? 92 : 74, { type: 'sine', gain: 0.045, decay: 0.09, slide: -18 });
  }
  bump() {
    this.tone(58, { type: 'square', gain: 0.05, decay: 0.1, slide: -12 });
  }
  ember() {
    this.tone(880, { gain: 0.1, decay: 0.4 });
    this.tone(1318.5, { gain: 0.08, decay: 0.55, delay: 0.07 });
  }
  key() {
    for (const [i, freq] of [659.25, 987.77, 1318.5].entries()) {
      this.tone(freq, { type: 'triangle', gain: 0.12, decay: 0.5, delay: i * 0.09 });
    }
  }
  gateUnlock() {
    this.tone(196, { type: 'sawtooth', gain: 0.06, decay: 0.7, slide: 98 });
    this.tone(392, { type: 'triangle', gain: 0.12, decay: 0.9, delay: 0.25 });
    this.tone(587.33, { type: 'triangle', gain: 0.12, decay: 1.1, delay: 0.45 });
  }
  hint() {
    this.tone(1174.66, { gain: 0.07, decay: 0.6 });
    this.tone(1567.98, { gain: 0.05, decay: 0.8, delay: 0.12 });
  }
  win() {
    for (const [i, freq] of [440, 554.37, 659.25, 880, 1108.73].entries()) {
      this.tone(freq, { type: 'triangle', gain: 0.14, decay: 1.2, delay: i * 0.13 });
    }
  }
  oilLow() {
    this.tone(329.63, { type: 'sine', gain: 0.08, decay: 0.5, slide: -60 });
  }
}
