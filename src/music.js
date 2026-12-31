// A quiet generative score for the title screen and the opening: slow warm
// chords with a few plucked notes drifting over them, in a long reverb.
// Nothing is recorded; it is built from oscillators, so no two runs are alike.

const CHORDS = [
  // MIDI notes: D major ninth, B minor eleventh, G major seventh, A suspended
  [38, 50, 54, 57, 64],
  [35, 50, 54, 57, 62, 64],
  [31, 50, 55, 59, 62],
  [33, 50, 55, 57, 64],
];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81]; // D major pentatonic, two octaves
const CHORD_LEN = 9; // seconds per chord
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor(sound) {
    this.sound = sound;
    this.level = 0;      // target loudness, 0 to 1
    this.started = false;
  }

  start() {
    const ctx = this.sound.ctx;
    if (this.started || !ctx) return;
    this.started = true;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(this.sound.master);
    // Long, soft stereo reverb from decaying noise
    const len = Math.floor(ctx.sampleRate * 4.5);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.verb.connect(wet).connect(this.out);
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.5;
    this.dry.connect(this.out);
    this.dry.connect(this.verb);
    // An echo for the plucked notes
    this.echo = ctx.createDelay(2);
    this.echo.delayTime.value = 0.48;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2200;
    this.echo.connect(echoTone).connect(fb).connect(this.echo);
    echoTone.connect(this.verb);
    this.next = ctx.currentTime + 0.1;
    this.chord = 0;
  }

  // level: 0 silent, 1 full (title screen)
  set(level) { this.level = level; }

  update() {
    if (!this.started) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const vol = this.sound.muted ? 0 : this.level * 0.22;
    this.out.gain.setTargetAtTime(vol, t, 1.5);
    if (this.level <= 0 && this.out.gain.value < 0.002) { this.next = Math.max(this.next, t + 0.5); return; }
    // Schedule a little ahead so the timing holds even if a frame stalls
    while (this.next < t + 0.6) {
      this.playChord(CHORDS[this.chord % CHORDS.length], this.next);
      // A few plucked notes over each chord, never too busy
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const at = this.next + 1.5 + Math.random() * (CHORD_LEN - 3);
        const chordTones = CHORDS[this.chord % CHORDS.length].map((m) => m % 12);
        const pool = SCALE.filter((m) => Math.random() < 0.6 || chordTones.includes(m % 12));
        this.pluck(pool[Math.floor(Math.random() * pool.length)], at);
      }
      this.chord++;
      this.next += CHORD_LEN;
    }
  }

  playChord(notes, at) {
    const ctx = this.ctx;
    const end = at + CHORD_LEN + 3.5;
    notes.forEach((m, i) => {
      const bass = i === 0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(bass ? 0.16 : 0.045, at + 2.8);
      g.gain.setValueAtTime(bass ? 0.16 : 0.045, at + CHORD_LEN - 0.5);
      g.gain.linearRampToValueAtTime(0, end);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(bass ? 300 : 700, at);
      f.frequency.linearRampToValueAtTime(bass ? 260 : 1100, at + CHORD_LEN * 0.6);
      f.frequency.linearRampToValueAtTime(bass ? 220 : 600, end);
      f.connect(g).connect(this.dry);
      // Two slightly detuned voices per note make it breathe
      for (const det of bass ? [0] : [-6, 7]) {
        const o = ctx.createOscillator();
        o.type = bass ? 'sine' : 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = det;
        o.connect(f);
        o.start(at);
        o.stop(end + 0.1);
      }
    });
  }

  pluck(m, at) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.07, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 2.6);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.2 - 0.6;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2400;
    for (const [type, mult, gain] of [['triangle', 1, 1], ['sine', 2, 0.3]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(m) * mult;
      const og = ctx.createGain();
      og.gain.value = gain;
      o.connect(og).connect(f);
      o.start(at);
      o.stop(at + 2.8);
    }
    const chain = pan ? f.connect(g).connect(pan) : f.connect(g);
    chain.connect(this.dry);
    chain.connect(this.echo);
  }
}
