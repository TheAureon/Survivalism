// Small procedural sound engine (WebAudio): wind, footsteps, hits, birds,
// fire crackle and wolf howls. Nothing is loaded from files.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);

    // White noise buffer shared by many sounds
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Wind bed
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 400;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
    src.start();

    // Fire crackle bed
    const fsrc = ctx.createBufferSource();
    fsrc.buffer = this.noise;
    fsrc.loop = true;
    const ff = ctx.createBiquadFilter();
    ff.type = 'lowpass';
    ff.frequency.value = 700;
    this.fireGain = ctx.createGain();
    this.fireGain.gain.value = 0;
    fsrc.connect(ff).connect(this.fireGain).connect(this.master);
    fsrc.start();
    // Rain bed
    const rsrc = ctx.createBufferSource();
    rsrc.buffer = this.noise;
    rsrc.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'highpass';
    rf.frequency.value = 900;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rsrc.connect(rf).connect(this.rainGain).connect(this.master);
    rsrc.start();
    // Surf bed: low rolling noise that swells with each wave
    const ssrc = ctx.createBufferSource();
    ssrc.buffer = this.noise;
    ssrc.loop = true;
    const sf = ctx.createBiquadFilter();
    sf.type = 'lowpass';
    sf.frequency.value = 500;
    this.surfFilter = sf;
    this.surfGain = ctx.createGain();
    this.surfGain.gain.value = 0;
    ssrc.connect(sf).connect(this.surfGain).connect(this.master);
    ssrc.start();
    this.birdTimer = 3;
    this.howlTimer = 30;
    this.cricketTimer = 1;
  }

  // A cricket: a quick train of high chirps
  cricket(pan = 0, gain = 0.03) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const f = 4200 + Math.random() * 600;
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; p.connect(this.master); }
    for (let i = 0; i < 3; i++) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const s = t0 + i * 0.055;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(gain, s + 0.006);
      g.gain.linearRampToValueAtTime(0, s + 0.035);
      o.connect(g).connect(p || this.master);
      o.start(s); o.stop(s + 0.05);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.6;
  }

  burst({ freq = 800, q = 1, type = 'bandpass', dur = 0.12, gain = 0.3, attack = 0.005 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  tone({ f0, f1, dur, gain = 0.2, type = 'sine', attack = 0.01 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  step(surface, running) {
    if (surface === 'water') this.burst({ freq: 900, q: 0.8, dur: 0.25, gain: 0.18, attack: 0.02 });
    else this.burst({ freq: 300 + Math.random() * 200, q: 0.9, dur: running ? 0.09 : 0.12, gain: running ? 0.2 : 0.14 });
  }

  swing() { this.burst({ freq: 1500, q: 0.5, dur: 0.18, gain: 0.08, attack: 0.06 }); }
  // Each impact varies a little in pitch so repeats do not sound mechanical
  chop(power = 1, bites = true) {
    const v = 0.88 + Math.random() * 0.24;
    this.tone({ f0: 210 * v, f1: 70 * v, dur: 0.16, gain: 0.32 + power * 0.12 });
    this.tone({ f0: 620 * v, f1: 380 * v, dur: 0.07, gain: 0.1, type: 'triangle' });
    this.burst({ freq: (bites ? 1500 : 900) * v, q: 1.6, dur: 0.07, gain: 0.28 });
    if (bites) this.burst({ freq: 3400 * v, q: 3, dur: 0.04, gain: 0.12, attack: 0.002 });
  }
  // Coughing up seawater
  cough() {
    for (let i = 0; i < 3; i++) setTimeout(() => {
      this.burst({ freq: 500 + Math.random() * 200, q: 0.9, dur: 0.18, gain: 0.3, attack: 0.01 });
      this.tone({ f0: 180, f1: 120, dur: 0.15, gain: 0.08, type: 'sawtooth' });
    }, i * 380 + Math.random() * 80);
  }
  rustle() { this.burst({ freq: 2600 + Math.random() * 800, q: 0.7, dur: 0.35, gain: 0.18, attack: 0.03 }); this.burst({ freq: 900, q: 0.8, dur: 0.12, gain: 0.12 }); }
  mine() {
    const v = 0.9 + Math.random() * 0.2;
    this.tone({ f0: 1450 * v, f1: 1300 * v, dur: 0.25, gain: 0.09, type: 'triangle' });
    this.tone({ f0: 2900 * v, f1: 2700 * v, dur: 0.12, gain: 0.04, type: 'sine' });
    this.burst({ freq: 3000 * v, q: 1, dur: 0.07, gain: 0.25 });
    this.tone({ f0: 160 * v, f1: 90, dur: 0.1, gain: 0.18 });
  }
  hitFlesh(sharp = false, killed = false) {
    const v = 0.85 + Math.random() * 0.3;
    this.tone({ f0: 130 * v, f1: 55, dur: 0.18, gain: 0.4 });
    this.burst({ freq: 260 * v, q: 1, dur: 0.15, gain: 0.35 });
    if (sharp) this.burst({ freq: 1800 * v, q: 2.5, dur: 0.06, gain: 0.16 });
    if (killed) this.tone({ f0: 90, f1: 40, dur: 0.4, gain: 0.25 });
  }
  hurt() { this.tone({ f0: 220, f1: 140, dur: 0.25, gain: 0.2, type: 'sawtooth' }); }
  pickup() { this.tone({ f0: 600, f1: 900, dur: 0.12, gain: 0.12, type: 'triangle' }); }
  craft() { this.tone({ f0: 400, f1: 800, dur: 0.2, gain: 0.12, type: 'triangle' }); this.burst({ freq: 2000, dur: 0.1, gain: 0.1 }); }
  eat() { for (let i = 0; i < 3; i++) setTimeout(() => this.burst({ freq: 1800, q: 3, dur: 0.06, gain: 0.15 }), i * 120); }
  drink() { for (let i = 0; i < 3; i++) setTimeout(() => this.tone({ f0: 500, f1: 300, dur: 0.12, gain: 0.12 }), i * 200); }
  treeFall() { this.tone({ f0: 120, f1: 40, dur: 1.2, gain: 0.3, attack: 0.2 }); this.burst({ freq: 400, q: 0.5, dur: 1.2, gain: 0.2, attack: 0.3 }); }

  thud() { this.tone({ f0: 95, f1: 38, dur: 0.45, gain: 0.45 }); this.burst({ freq: 260, q: 0.6, type: 'lowpass', dur: 0.4, gain: 0.4 }); }
  goal() {
    this.tone({ f0: 660, f1: 660, dur: 0.16, gain: 0.1, type: 'triangle' });
    setTimeout(() => this.tone({ f0: 990, f1: 990, dur: 0.32, gain: 0.1, type: 'triangle' }), 140);
  }
  // ---------- feedback stings ----------
  note(freq, { dur = 0.3, gain = 0.1, type = 'triangle', delay = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  chime(semis, { base = 523.25, step = 0.09, gain = 0.09, dur = 0.5, type = 'triangle' } = {}) {
    semis.forEach((s, i) => this.note(base * 2 ** (s / 12), { dur, gain, type, delay: i * step }));
  }

  // Pickups climb in pitch when you gather quickly
  pickupSeq(step) {
    const f = 620 * 2 ** (Math.min(step, 10) * 2 / 12);
    this.tone({ f0: f, f1: f * 1.4, dur: 0.1, gain: 0.11, type: 'triangle' });
  }

  // A full wind-up: a soft tick so you can release on time
  ready() { this.note(1180, { dur: 0.08, gain: 0.05, type: 'sine' }); }

  kill(head) {
    this.tone({ f0: 140, f1: 45, dur: 0.45, gain: 0.4, type: 'sine' });
    this.burst({ freq: 180, q: 0.7, dur: 0.3, gain: 0.3 });
    if (head) this.burst({ freq: 2400, q: 1.4, dur: 0.07, gain: 0.3 });
    this.chime([0, 7], { base: 196, step: 0.12, gain: 0.07, dur: 0.6, type: 'sine' });
  }

  headHit() { this.burst({ freq: 2200, q: 1.6, dur: 0.06, gain: 0.25 }); this.tone({ f0: 320, f1: 160, dur: 0.12, gain: 0.18, type: 'square' }); }
  rockBreak() { this.burst({ freq: 700, q: 0.6, dur: 0.45, gain: 0.35 }); this.tone({ f0: 160, f1: 60, dur: 0.35, gain: 0.25 }); }
  task() { this.chime([0, 4, 7], { base: 659.25, step: 0.07, gain: 0.07, dur: 0.35 }); }
  feat() { this.chime([0, 4, 7, 12], { base: 523.25, step: 0.1, gain: 0.09, dur: 0.7 }); }
  allTasks() { this.chime([0, 4, 7, 12, 16], { base: 523.25, step: 0.08, gain: 0.08, dur: 0.6 }); }
  dawn() { this.chime([0, 7, 12, 16, 19], { base: 392, step: 0.22, gain: 0.06, dur: 1.4, type: 'sine' }); }
  record() { this.chime([0, 4, 7, 12, 7, 12, 16], { base: 523.25, step: 0.09, gain: 0.09, dur: 0.6, type: 'square' }); }
  fireCatch() { this.burst({ freq: 600, q: 0.5, dur: 0.8, gain: 0.3, attack: 0.15 }); this.chime([0, 7], { base: 330, step: 0.15, gain: 0.06, dur: 0.8, type: 'sine' }); }
  heartbeat() {
    this.tone({ f0: 70, f1: 45, dur: 0.14, gain: 0.35, type: 'sine' });
    setTimeout(() => this.tone({ f0: 62, f1: 40, dur: 0.16, gain: 0.25, type: 'sine' }), 170);
  }

  bird() {
    const base = 2500 + Math.random() * 1800;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      setTimeout(() => this.tone({ f0: base, f1: base * (0.7 + Math.random() * 0.6), dur: 0.09, gain: 0.04 }), i * 130);
    }
  }

  howl() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(300, t);
    o.frequency.linearRampToValueAtTime(520, t + 0.6);
    o.frequency.linearRampToValueAtTime(480, t + 2.2);
    o.frequency.linearRampToValueAtTime(320, t + 3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.5);
    g.gain.linearRampToValueAtTime(0.04, t + 2.4);
    g.gain.linearRampToValueAtTime(0, t + 3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 3.1);
  }

  growl() { this.tone({ f0: 95, f1: 70, dur: 0.6, gain: 0.25, type: 'sawtooth', attack: 0.08 }); this.burst({ freq: 180, q: 0.8, dur: 0.5, gain: 0.15, attack: 0.1 }); }
  block() { this.tone({ f0: 300, f1: 160, dur: 0.1, gain: 0.25, type: 'square' }); this.burst({ freq: 900, q: 1.5, dur: 0.08, gain: 0.25 }); }
  throwWhoosh() { this.burst({ freq: 900, q: 0.4, dur: 0.3, gain: 0.12, attack: 0.08 }); }
  vomit() { this.burst({ freq: 300, q: 0.7, dur: 0.6, gain: 0.3, attack: 0.05 }); this.tone({ f0: 160, f1: 90, dur: 0.5, gain: 0.15, type: 'sawtooth' }); }
  // Near thunder cracks sharply; far thunder is a long, low rumble
  thunder(dist = 600) {
    if (!this.ctx) return;
    const near = Math.max(0, 1 - dist / 700);
    const gain = 0.25 + near * 0.6;
    if (near > 0.5) this.burst({ freq: 1800, q: 0.3, dur: 0.25, gain: 0.6 * near, attack: 0.003 });
    this.burst({ freq: 60 + near * 90, q: 0.4, type: 'lowpass', dur: 2.5 + (1 - near) * 3, gain, attack: 0.02 + (1 - near) * 0.4 });
    setTimeout(() => this.burst({ freq: 50, q: 0.5, type: 'lowpass', dur: 2.5, gain: gain * 0.6, attack: 0.3 }), 500 + Math.random() * 800);
  }

  update(dt, { daylight, fireDist, underwater, wind = 1, rain = 0, sheltered = false, shore = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Waves break every 6-9 seconds; louder close to the shore and in wind
    const wave = Math.pow(Math.max(0, Math.sin(t * 0.85) * Math.sin(t * 0.31 + 1)), 2);
    this.surfGain.gain.setTargetAtTime(underwater ? 0 : shore * (0.04 + wave * 0.16) * (0.7 + wind * 0.04), t, 0.4);
    this.surfFilter.frequency.setTargetAtTime(380 + wave * 600, t, 0.4);
    this.cricketTimer -= dt;
    if (this.cricketTimer <= 0) {
      this.cricketTimer = 0.25 + Math.random() * 0.9;
      if (daylight < 0.3 && rain < 0.2 && !underwater && wind < 12) this.cricket(Math.random() * 2 - 1, 0.012 + Math.random() * 0.02);
    }
    this.rainGain.gain.setTargetAtTime(underwater ? 0 : rain * (sheltered ? 0.12 : 0.22), t, 0.5);
    const gust = (0.03 + (Math.sin(t * 0.3) * 0.5 + 0.5) * 0.04) * (0.5 + wind * 0.15);
    this.windGain.gain.setTargetAtTime(underwater ? 0.01 : gust, t, 0.5);
    this.windFilter.frequency.setTargetAtTime(underwater ? 150 : 300 + Math.sin(t * 0.21) * 150, t, 0.5);
    const fireVol = fireDist < 15 ? (1 - fireDist / 15) * 0.25 : 0;
    this.fireGain.gain.setTargetAtTime(fireVol * (0.6 + Math.random() * 0.8), t, 0.03);
    if (fireVol > 0 && Math.random() < dt * 8) this.burst({ freq: 2500 + Math.random() * 2000, q: 4, dur: 0.03, gain: fireVol * 1.2 });

    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 2 + Math.random() * 7;
      if (daylight > 0.5 && !underwater) this.bird();
    }
    this.howlTimer -= dt;
    if (this.howlTimer <= 0) {
      this.howlTimer = 40 + Math.random() * 60;
      if (daylight < 0.2) this.howl();
    }
  }
}
