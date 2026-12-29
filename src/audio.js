// Sound engine (WebAudio). Recorded CC0 sounds (see src/assets/sounds/
// SOURCES.txt) for footsteps, impacts, wildlife and ambience, with a few
// synthesised tones for interface chimes.
const FILES = import.meta.glob('./assets/sounds/*.mp3', { eager: true, import: 'default' });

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
    this.gullTimer = 6;
    this.owlTimer = 20;
    this.loadSamples();
  }

  // ---------- recorded samples ----------
  async loadSamples() {
    const ctx = this.ctx;
    this.buf = {};
    this.groups = {};
    await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      const name = path.split('/').pop().replace('.mp3', '');
      try {
        const data = await (await fetch(url)).arrayBuffer();
        let b = await ctx.decodeAudioData(data);
        if (name.startsWith('loop_')) b = this.seamless(b);
        else b = this.trim(b);
        this.buf[name] = b;
        const g = name.replace(/_\d+$/, '');
        (this.groups[g] ||= []).push(b);
      } catch (e) { /* a sound that fails to decode is simply skipped */ }
    }));
    // Recorded ambience beds replace the noise beds
    this.beds = {};
    for (const k of ['wind', 'rain', 'forest', 'crickets', 'fire', 'surf']) {
      const b = this.buf['loop_' + k];
      if (!b) continue;
      const src = ctx.createBufferSource();
      src.buffer = b; src.loop = true;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g).connect(this.master);
      src.start(ctx.currentTime + Math.random() * 0.5);
      this.beds[k] = g;
    }
    this.samplesReady = true;
  }

  // Cut the silence MP3 encoders add at both ends
  trim(b) {
    const d = b.getChannelData(0);
    let a = 0, e = d.length - 1;
    while (a < e && Math.abs(d[a]) < 0.002) a++;
    while (e > a && Math.abs(d[e]) < 0.002) e--;
    a = Math.max(0, a - 64);
    if (a === 0 && e >= d.length - 1) return b;
    const out = this.ctx.createBuffer(b.numberOfChannels, e - a + 1, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(a, e + 1), c);
    return out;
  }

  // Loops: trim, then cross-fade the tail into the head so there is no click
  seamless(b) {
    b = this.trim(b);
    const n = b.length, fade = Math.min(Math.floor(b.sampleRate * 0.4), Math.floor(n / 4));
    const out = this.ctx.createBuffer(b.numberOfChannels, n - fade, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const src = b.getChannelData(c), dst = out.getChannelData(c);
      dst.set(src.subarray(0, n - fade));
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        dst[i] = src[i] * k + src[n - fade + i] * (1 - k);
      }
    }
    return out;
  }

  // Play a random take from a group, with a little pitch and level variation
  play(group, { gain = 0.5, rate = 1, vary = 0.08, pan = 0, delay = 0 } = {}) {
    const list = this.groups?.[group];
    if (!this.ctx || !list?.length) return false;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    const g = ctx.createGain();
    g.gain.value = gain * (0.85 + Math.random() * 0.3);
    let node = src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(this.master);
    src.start(t);
    return true;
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

  book(open = true) { this.play(open ? 'book_open' : 'book_close', { gain: 0.4 }); }
  page() { this.play('page', { gain: 0.35 }); }
  splash(big = false) { if (!this.play('splash', { gain: big ? 0.6 : 0.35, rate: big ? 0.85 : 1.1 })) this.burst({ freq: 900, q: 0.8, dur: 0.25, gain: 0.18 }); }
  sizzle() { this.play('sizzle', { gain: 0.25 }); }
  twig() { this.play('twig', { gain: 0.35 }); }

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
    const vol = running ? 0.42 : 0.28;
    if (surface === 'water') { if (this.play('splash', { gain: vol * 0.6, rate: 1.2 })) return; }
    else if (surface === 'snow') { if (this.play('step_sand', { gain: vol, rate: 0.9 })) return; }
    else if (this.play('step_' + (surface === 'ground' ? 'grass' : surface), { gain: vol })) return;
    if (surface === 'water') this.burst({ freq: 900, q: 0.8, dur: 0.25, gain: 0.18, attack: 0.02 });
    else this.burst({ freq: 300 + Math.random() * 200, q: 0.9, dur: running ? 0.09 : 0.12, gain: running ? 0.2 : 0.14 });
  }

  swing() { if (!this.play('whoosh', { gain: 0.22, rate: 1.1 })) this.burst({ freq: 1500, q: 0.5, dur: 0.18, gain: 0.08, attack: 0.06 }); }
  // Each impact varies a little in pitch so repeats do not sound mechanical
  chop(power = 1, bites = true) {
    if (this.play(bites ? 'chop' : 'woodhit', { gain: 0.45 + power * 0.25, vary: 0.1 })) return;
    const v = 0.88 + Math.random() * 0.24;
    this.tone({ f0: 210 * v, f1: 70 * v, dur: 0.16, gain: 0.32 + power * 0.12 });
    this.tone({ f0: 620 * v, f1: 380 * v, dur: 0.07, gain: 0.1, type: 'triangle' });
    this.burst({ freq: (bites ? 1500 : 900) * v, q: 1.6, dur: 0.07, gain: 0.28 });
    if (bites) this.burst({ freq: 3400 * v, q: 3, dur: 0.04, gain: 0.12, attack: 0.002 });
  }
  // Coughing up seawater
  cough() {
    if (this.play('gasp', { gain: 0.5 })) { setTimeout(() => this.play('breath', { gain: 0.35 }), 900); return; }
    for (let i = 0; i < 3; i++) setTimeout(() => {
      this.burst({ freq: 500 + Math.random() * 200, q: 0.9, dur: 0.18, gain: 0.3, attack: 0.01 });
      this.tone({ f0: 180, f1: 120, dur: 0.15, gain: 0.08, type: 'sawtooth' });
    }, i * 380 + Math.random() * 80);
  }
  rustle() { if (this.play('leaves', { gain: 0.4 })) return; this.burst({ freq: 2600 + Math.random() * 800, q: 0.7, dur: 0.35, gain: 0.18, attack: 0.03 }); this.burst({ freq: 900, q: 0.8, dur: 0.12, gain: 0.12 }); }
  mine() {
    if (this.play('mine', { gain: 0.5 })) return;
    const v = 0.9 + Math.random() * 0.2;
    this.tone({ f0: 1450 * v, f1: 1300 * v, dur: 0.25, gain: 0.09, type: 'triangle' });
    this.tone({ f0: 2900 * v, f1: 2700 * v, dur: 0.12, gain: 0.04, type: 'sine' });
    this.burst({ freq: 3000 * v, q: 1, dur: 0.07, gain: 0.25 });
    this.tone({ f0: 160 * v, f1: 90, dur: 0.1, gain: 0.18 });
  }
  hitFlesh(sharp = false, killed = false) {
    if (this.play(sharp ? 'slice' : 'punch', { gain: 0.5 })) {
      if (sharp) this.play('punch', { gain: 0.25, rate: 0.8 });
      if (killed) this.play('soft', { gain: 0.5, rate: 0.85, delay: 0.05 });
      return;
    }
    const v = 0.85 + Math.random() * 0.3;
    this.tone({ f0: 130 * v, f1: 55, dur: 0.18, gain: 0.4 });
    this.burst({ freq: 260 * v, q: 1, dur: 0.15, gain: 0.35 });
    if (sharp) this.burst({ freq: 1800 * v, q: 2.5, dur: 0.06, gain: 0.16 });
    if (killed) this.tone({ f0: 90, f1: 40, dur: 0.4, gain: 0.25 });
  }
  hurt() { if (this.play('punch', { gain: 0.45, rate: 0.85 })) { this.play('breath', { gain: 0.25, rate: 1.2, delay: 0.1 }); return; } this.tone({ f0: 220, f1: 140, dur: 0.25, gain: 0.2, type: 'sawtooth' }); }
  pickup() { if (this.play(Math.random() < 0.5 ? 'cloth' : 'leather', { gain: 0.35 })) return; this.tone({ f0: 600, f1: 900, dur: 0.12, gain: 0.12, type: 'triangle' }); }
  craft() { if (this.play('belt', { gain: 0.4 })) { this.play('cloth', { gain: 0.3, delay: 0.15 }); return; } this.tone({ f0: 400, f1: 800, dur: 0.2, gain: 0.12, type: 'triangle' }); this.burst({ freq: 2000, dur: 0.1, gain: 0.1 }); }
  eat() { if (this.play('eat', { gain: 0.45 })) return; for (let i = 0; i < 3; i++) setTimeout(() => this.burst({ freq: 1800, q: 3, dur: 0.06, gain: 0.15 }), i * 120); }
  drink() { if (this.play('drink', { gain: 0.45 })) return; for (let i = 0; i < 3; i++) setTimeout(() => this.tone({ f0: 500, f1: 300, dur: 0.12, gain: 0.12 }), i * 200); }
  treeFall() { if (this.play('creak', { gain: 0.5, rate: 0.8 })) return; this.tone({ f0: 120, f1: 40, dur: 1.2, gain: 0.3, attack: 0.2 }); this.burst({ freq: 400, q: 0.5, dur: 1.2, gain: 0.2, attack: 0.3 }); }

  thud() { if (this.play('slam', { gain: 0.6, rate: 0.85 })) return; this.tone({ f0: 95, f1: 38, dur: 0.45, gain: 0.45 }); this.burst({ freq: 260, q: 0.6, type: 'lowpass', dur: 0.4, gain: 0.4 }); }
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
  rockBreak() { if (this.play('mine', { gain: 0.6, rate: 0.75 })) { this.play('slam', { gain: 0.3, rate: 1.3 }); return; } this.burst({ freq: 700, q: 0.6, dur: 0.45, gain: 0.35 }); this.tone({ f0: 160, f1: 60, dur: 0.35, gain: 0.25 }); }
  task() { this.chime([0, 4, 7], { base: 659.25, step: 0.07, gain: 0.07, dur: 0.35 }); }
  feat() { this.chime([0, 4, 7, 12], { base: 523.25, step: 0.1, gain: 0.09, dur: 0.7 }); }
  allTasks() { this.chime([0, 4, 7, 12, 16], { base: 523.25, step: 0.08, gain: 0.08, dur: 0.6 }); }
  dawn() { this.chime([0, 7, 12, 16, 19], { base: 392, step: 0.22, gain: 0.06, dur: 1.4, type: 'sine' }); }
  record() { this.chime([0, 4, 7, 12, 7, 12, 16], { base: 523.25, step: 0.09, gain: 0.09, dur: 0.6, type: 'square' }); }
  fireCatch() { if (this.play('match', { gain: 0.5 })) { this.chime([0, 7], { base: 330, step: 0.15, gain: 0.04, dur: 0.8, type: 'sine' }); return; } this.burst({ freq: 600, q: 0.5, dur: 0.8, gain: 0.3, attack: 0.15 }); this.chime([0, 7], { base: 330, step: 0.15, gain: 0.06, dur: 0.8, type: 'sine' }); }
  heartbeat() {
    if (this.play('heart', { gain: 0.4, vary: 0 })) return;
    this.tone({ f0: 70, f1: 45, dur: 0.14, gain: 0.35, type: 'sine' });
    setTimeout(() => this.tone({ f0: 62, f1: 40, dur: 0.16, gain: 0.25, type: 'sine' }), 170);
  }

  bird() {
    if (this.play('bird', { gain: 0.12 + Math.random() * 0.1, pan: Math.random() * 1.6 - 0.8 })) return;
    const base = 2500 + Math.random() * 1800;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      setTimeout(() => this.tone({ f0: base, f1: base * (0.7 + Math.random() * 0.6), dur: 0.09, gain: 0.04 }), i * 130);
    }
  }

  howl() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.play('howl', { gain: 0.16 + Math.random() * 0.1, pan: Math.random() * 1.6 - 0.8, vary: 0.05 })) return;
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

  growl(kind) { if (kind === 'boar' && this.play('pig', { gain: 0.45, rate: 0.75 })) return; this.tone({ f0: 95, f1: 70, dur: 0.6, gain: 0.25, type: 'sawtooth', attack: 0.08 }); this.burst({ freq: 180, q: 0.8, dur: 0.5, gain: 0.15, attack: 0.1 }); }
  block() { this.tone({ f0: 300, f1: 160, dur: 0.1, gain: 0.25, type: 'square' }); this.burst({ freq: 900, q: 1.5, dur: 0.08, gain: 0.25 }); }
  throwWhoosh() { if (this.play('whoosh', { gain: 0.3, rate: 0.9 })) return; this.burst({ freq: 900, q: 0.4, dur: 0.3, gain: 0.12, attack: 0.08 }); }
  vomit() { this.burst({ freq: 300, q: 0.7, dur: 0.6, gain: 0.3, attack: 0.05 }); this.tone({ f0: 160, f1: 90, dur: 0.5, gain: 0.15, type: 'sawtooth' }); }
  // Near thunder cracks sharply; far thunder is a long, low rumble
  thunder(dist = 600) {
    if (!this.ctx) return;
    const near = Math.max(0, 1 - dist / 700);
    if (this.play('thunder', { gain: 0.3 + near * 0.6, rate: 1.05 - (1 - near) * 0.35, vary: 0.05 })) {
      if (near > 0.5) this.burst({ freq: 1800, q: 0.3, dur: 0.25, gain: 0.4 * near, attack: 0.003 });
      return;
    }
    const gain = 0.25 + near * 0.6;
    if (near > 0.5) this.burst({ freq: 1800, q: 0.3, dur: 0.25, gain: 0.6 * near, attack: 0.003 });
    this.burst({ freq: 60 + near * 90, q: 0.4, type: 'lowpass', dur: 2.5 + (1 - near) * 3, gain, attack: 0.02 + (1 - near) * 0.4 });
    setTimeout(() => this.burst({ freq: 50, q: 0.5, type: 'lowpass', dur: 2.5, gain: gain * 0.6, attack: 0.3 }), 500 + Math.random() * 800);
  }

  update(dt, { daylight, fireDist, underwater, wind = 1, rain = 0, sheltered = false, shore = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.samplesReady && this.beds) { this.updateBeds(dt, t, { daylight, fireDist, underwater, wind, rain, sheltered, shore }); return; }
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

  // Recorded ambience: wind, rain, daytime forest, night crickets, surf, fire
  updateBeds(dt, t, { daylight, fireDist, underwater, wind, rain, sheltered, shore }) {
    const B = this.beds, set = (k, v, tc = 0.8) => B[k]?.gain.setTargetAtTime(v, t, tc);
    const muffle = underwater ? 0.1 : 1;
    // Synthetic beds fade out
    for (const g of [this.windGain, this.rainGain, this.surfGain, this.fireGain]) g.gain.setTargetAtTime(0, t, 0.5);
    const gust = (0.5 + Math.sin(t * 0.3) * 0.25 + Math.sin(t * 0.11) * 0.25);
    set('wind', muffle * Math.min(0.5, (0.06 + wind * 0.022) * gust));
    set('rain', muffle * rain * (sheltered ? 0.3 : 0.55));
    const calm = Math.max(0, 1 - rain * 1.5) * Math.max(0, 1 - Math.max(0, wind - 8) / 8);
    set('forest', muffle * Math.max(0, daylight - 0.25) * 0.2 * calm * (1 - shore * 0.5), 2);
    set('crickets', muffle * Math.max(0, 0.35 - daylight) * 0.7 * calm, 2);
    const wave = Math.pow(Math.max(0, Math.sin(t * 0.85) * Math.sin(t * 0.31 + 1)), 2);
    set('surf', muffle * shore * (0.12 + wave * 0.25), 0.5);
    set('fire', fireDist < 15 ? (1 - fireDist / 15) * 0.5 : 0, 0.3);
    // Occasional waves breaking, birds, gulls, owls and distant wolves
    if (shore > 0.3 && !underwater && Math.random() < dt * 0.12 * shore) this.play('wave', { gain: shore * 0.35, pan: Math.random() * 1.2 - 0.6 });
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) { this.birdTimer = 4 + Math.random() * 9; if (daylight > 0.5 && !underwater && rain < 0.3) this.bird(); }
    this.gullTimer -= dt;
    if (this.gullTimer <= 0) { this.gullTimer = 8 + Math.random() * 14; if (daylight > 0.4 && shore > 0.25 && !underwater) this.play('gull', { gain: 0.12 * shore + 0.04, pan: Math.random() * 1.6 - 0.8 }); }
    this.owlTimer -= dt;
    if (this.owlTimer <= 0) { this.owlTimer = 25 + Math.random() * 40; if (daylight < 0.2 && rain < 0.3) this.play('owl', { gain: 0.12, pan: Math.random() * 1.6 - 0.8 }); }
    this.howlTimer -= dt;
    if (this.howlTimer <= 0) { this.howlTimer = 40 + Math.random() * 60; if (daylight < 0.2) this.howl(); }
  }
}
