// Weather: a state machine with forecasts, gusting wind, ground that gets wet
// and dries, snow on the heights, lightning, rainbows, and the particles for
// rain and snow around the camera.
import * as THREE from 'three';
import { clamp, lerp } from '../noise.js';

const STATES = {
  clear:    { name: 'Clear', cloud: 0.25, rain: 0,   wind: 2,  fog: 1.0, sun: 1.0,  temp: 1 },
  cloudy:   { name: 'Cloudy', cloud: 0.5,  rain: 0,   wind: 4,  fog: 1.1, sun: 0.8,  temp: 0 },
  windy:    { name: 'Windy', cloud: 0.45, rain: 0,   wind: 12, fog: 0.8, sun: 0.85, temp: -2 },
  fog:      { name: 'Fog', cloud: 0.62, rain: 0,   wind: 0.6, fog: 10, sun: 0.5,  temp: -1 },
  overcast: { name: 'Overcast', cloud: 0.8,  rain: 0,   wind: 5,  fog: 1.5, sun: 0.45, temp: -2 },
  rain:     { name: 'Rain', cloud: 0.95, rain: 0.6, wind: 6,  fog: 2.2, sun: 0.3,  temp: -4 },
  storm:    { name: 'Thunderstorm', cloud: 1.0,  rain: 1.0, wind: 11, fog: 3.0, sun: 0.18, temp: -6 },
};
const NEXT = {
  clear: [['clear', 3], ['cloudy', 3], ['windy', 1]],
  cloudy: [['clear', 2], ['cloudy', 1], ['overcast', 2], ['windy', 1]],
  windy: [['clear', 2], ['cloudy', 2], ['overcast', 1]],
  fog: [['clear', 2], ['cloudy', 2], ['overcast', 1]],
  overcast: [['cloudy', 2], ['rain', 3], ['overcast', 1], ['fog', 1]],
  rain: [['overcast', 3], ['rain', 1], ['storm', 1], ['fog', 1]],
  storm: [['rain', 3], ['windy', 1]],
};
// What the sky tells you an hour or two before a change
const SIGNS = {
  rain: 'Clouds are thickening from the west. Rain is on the way.',
  storm: 'The air has gone heavy and close. A thunderstorm is building.',
  fog: 'The air is damp and still. Mist is starting to gather.',
  windy: 'The treetops are tossing. The wind is getting up.',
  clear: 'The cloud is breaking up. It should clear soon.',
};
const WET = new Set(['rain', 'storm']);

// Uniforms shared with the terrain, grass and foliage shaders
export const WX = {
  wet: { value: 0 },        // 0 dry .. 1 soaked ground
  snowLine: { value: 140 }, // altitude where lying snow begins
  wind: { value: 1 },       // sway strength
};

const DROPS = 6000;
const BOX = 40, HEIGHT = 24;
const SNOW_BOX = 30, SNOW_H = 16;
const BASE_SNOWLINE = 140;
// Seconds between strikes in a full thunderstorm
const STRIKE_GAP = [5, 22];

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class Weather {
  constructor(scene, initial = 'clear') {
    if (!STATES[initial]) initial = 'clear';
    this.scene = scene;
    this.state = initial;
    this.cur = { ...STATES[initial] };
    this.hoursLeft = 4 + Math.random() * 4;
    this.next = null;
    this.windDir = Math.random() * Math.PI * 2;
    this.gust = 1;
    this.gustT = Math.random() * 100;
    this.groundWet = WET.has(initial) ? 0.8 : 0;
    this.snowLine = BASE_SNOWLINE;
    this.dayTime = 0.3;
    this.seaAmbient = 13;
    this.flash = 0;
    this.strikeTimer = 6;
    this.events = [];
    this.rainbow = 0;
    this.rainbowFor = 0;
    this.wasRaining = WET.has(initial);
    this.onChange = null;
    this.onForecast = null;

    // Rain streaks
    const pos = new Float32Array(DROPS * 6);
    this.drops = new Float32Array(DROPS * 3);
    for (let i = 0; i < DROPS; i++) {
      this.drops[i * 3] = (Math.random() - 0.5) * BOX;
      this.drops[i * 3 + 1] = Math.random() * HEIGHT;
      this.drops[i * 3 + 2] = (Math.random() - 0.5) * BOX;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.35, depthWrite: false, fog: true });
    this.rainMesh = new THREE.LineSegments(geo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    scene.add(this.rainMesh);

    // Snowflakes
    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
    this.flakes = new Float32Array(DROPS * 4);
    for (let i = 0; i < DROPS; i++) {
      this.flakes[i * 4] = (Math.random() - 0.5) * SNOW_BOX;
      this.flakes[i * 4 + 1] = Math.random() * SNOW_H;
      this.flakes[i * 4 + 2] = (Math.random() - 0.5) * SNOW_BOX;
      this.flakes[i * 4 + 3] = Math.random() * 6.28;
    }
    this.snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: dotTexture(), transparent: true, depthWrite: false, opacity: 0.9 });
    this.snowMesh = new THREE.Points(sgeo, this.snowMat);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;
    scene.add(this.snowMesh);

    // Lightning bolt: a camera-facing ribbon rebuilt for each strike
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat);
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    scene.add(this.bolt);
    this.boltLife = 0;

    // Rainbow: a ring of the right angular size around the point opposite the sun
    const D = 900;
    const rIn = D * Math.tan(THREE.MathUtils.degToRad(39.5));
    const rOut = D * Math.tan(THREE.MathUtils.degToRad(42.5));
    this.rainbowDist = D;
    this.rainbowMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uIn: { value: rIn }, uOut: { value: rOut } },
      vertexShader: `varying float vR; uniform float uIn, uOut;
        void main() { vR = (length(position.xy) - uIn) / (uOut - uIn);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float vR; uniform float uOpacity;
        void main() {
          // violet inside, red outside
          vec3 c = vec3(0.0);
          c += vec3(0.55, 0.2, 0.85) * smoothstep(0.0, 0.12, vR) * (1.0 - smoothstep(0.12, 0.3, vR));
          c += vec3(0.2, 0.35, 1.0) * smoothstep(0.12, 0.28, vR) * (1.0 - smoothstep(0.28, 0.45, vR));
          c += vec3(0.25, 0.9, 0.3) * smoothstep(0.3, 0.45, vR) * (1.0 - smoothstep(0.45, 0.62, vR));
          c += vec3(1.0, 0.92, 0.25) * smoothstep(0.45, 0.6, vR) * (1.0 - smoothstep(0.6, 0.75, vR));
          c += vec3(1.0, 0.45, 0.15) * smoothstep(0.6, 0.75, vR) * (1.0 - smoothstep(0.78, 0.9, vR));
          c += vec3(0.9, 0.12, 0.1) * smoothstep(0.75, 0.88, vR) * (1.0 - smoothstep(0.9, 1.0, vR));
          gl_FragColor = vec4(c * uOpacity, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    });
    this.rainbowMesh = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 160, 1), this.rainbowMat);
    this.rainbowMesh.frustumCulled = false;
    this.rainbowMesh.visible = false;
    this.rainbowMesh.renderOrder = -1;
    scene.add(this.rainbowMesh);
  }

  get name() { return STATES[this.state].name; }
  get rain() { return this.cur.rain; }
  get wind() { return this.cur.wind * this.gust; }
  get windX() { return Math.cos(this.windDir) * this.wind; }
  get windZ() { return Math.sin(this.windDir) * this.wind; }
  get storming() { return this.state === 'storm' && this.cur.rain > 0.7; }

  // Rain freezes to sleet, then snow, as the air cools
  precipitation(ambient) {
    if (this.cur.rain < 0.05) return 'none';
    if (ambient < -1.5) return 'snow';
    if (ambient < 1) return 'sleet';
    return 'rain';
  }

  // Label for the HUD at the player's air temperature
  label(ambient) {
    const p = this.precipitation(ambient);
    if (p === 'snow') return this.cur.rain > 0.8 ? 'Blizzard' : 'Snow';
    if (p === 'sleet') return 'Sleet';
    return this.name;
  }

  set(state) {
    this.state = state;
    this.next = null;
    this.hoursLeft = state === 'fog' ? 2 + Math.random() * 3 : state === 'storm' ? 1.5 + Math.random() * 2.5 : 3 + Math.random() * 5;
    this.onChange?.(STATES[state]);
  }

  pick() {
    const opts = NEXT[this.state].map(([s, w]) => {
      // Mist forms most often in the cool still hours around dawn
      const h = this.dayTime * 24;
      if (s === 'fog' && h > 2 && h < 8) w += 3;
      return [s, w];
    });
    if ((this.state === 'clear' || this.state === 'cloudy') && this.dayTime * 24 > 2 && this.dayTime * 24 < 7) opts.push(['fog', 3]);
    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    for (const [s, w] of opts) { r -= w; if (r <= 0) return s; }
    return opts[0][0];
  }

  // Ambient air temperature in °C at a given time of day (0..1) and altitude (m)
  ambient(dayTime, altitude) {
    const daily = 13 + 7 * Math.sin((dayTime - 0.375) * Math.PI * 2);
    return daily + this.cur.temp - Math.max(0, altitude) * 0.03;
  }

  update(dt, gh, camera, indoors, ambient = 10) {
    this.hoursLeft -= gh;
    if (gh === 0 && dt === 0) { WX.wet.value = this.groundWet; WX.snowLine.value = this.snowLine; WX.wind.value = clamp(0.35 + this.wind / 6, 0.35, 3.2); this.updatePrecip(0, camera, indoors, ambient); return; }
    // Choose the next weather ahead of time, so the sky can warn you
    if (!this.next && this.hoursLeft < 1.5) {
      this.next = this.pick();
      if (this.next !== this.state && SIGNS[this.next] && !(this.next === 'clear' && !['rain', 'storm', 'overcast', 'fog'].includes(this.state))) {
        this.onForecast?.(SIGNS[this.next], this.next);
      }
    }
    if (this.hoursLeft <= 0) this.set(this.next || this.pick());

    // Blend toward the target state over roughly one in-game hour
    const k = clamp(gh * 1.2, 0, 1);
    const target = STATES[this.state];
    for (const key of ['cloud', 'rain', 'wind', 'fog', 'sun', 'temp']) this.cur[key] = lerp(this.cur[key], target[key], k);
    this.windDir += (Math.random() - 0.5) * gh * 0.5;

    // Gusts: wind comes in surges and lulls, stronger in high wind
    this.gustT += dt;
    const g = Math.sin(this.gustT * 0.23) * 0.5 + Math.sin(this.gustT * 0.61 + 1.3) * 0.3 + Math.sin(this.gustT * 1.7) * 0.12;
    this.gust = clamp(1 + g * clamp(this.cur.wind / 10, 0.25, 0.7), 0.4, 1.8);
    WX.wind.value = clamp(0.35 + this.wind / 6, 0.35, 3.2);

    // Ground soaks up rain and dries in sun and wind
    this.seaAmbient = this.ambient(this.dayTime, 0);
    const sunny = this.cur.sun * clamp(Math.sin((this.dayTime - 0.25) * Math.PI * 2) * 1.5, 0, 1);
    if (this.cur.rain > 0.05) this.groundWet = Math.min(1, this.groundWet + this.cur.rain * 1.4 * gh);
    else if (this.state === 'fog') this.groundWet = Math.min(Math.max(this.groundWet, 0.3), this.groundWet + 0.2 * gh);
    else this.groundWet = Math.max(0, this.groundWet - (0.03 + sunny * 0.1 + this.cur.wind * 0.006) * gh);
    WX.wet.value = this.groundWet;

    // Lying snow: falls on the heights where the air is below freezing,
    // creeps down in cold storms and melts back in the warmth
    const freezeAlt = Math.max(0, (this.seaAmbient + 1) / 0.03);
    if (this.cur.rain > 0.1 && freezeAlt < this.snowLine) this.snowLine = Math.max(freezeAlt, this.snowLine - this.cur.rain * 40 * gh);
    else this.snowLine = Math.min(BASE_SNOWLINE, this.snowLine + (4 + Math.max(0, this.seaAmbient - 4) * 2) * gh);
    this.snowLine = Math.max(30, this.snowLine);
    WX.snowLine.value = this.snowLine;

    // Rainbow when the rain stops while the sun is low behind you
    const raining = this.cur.rain > 0.3;
    if (this.wasRaining && !raining && this.state !== 'storm') this.rainbowFor = 0.35 + Math.random() * 0.4;
    this.wasRaining = raining;
    this.rainbowFor = Math.max(0, this.rainbowFor - gh);

    this.updateLightning(dt, camera);
    this.updatePrecip(dt, camera, indoors, ambient);
  }

  // Call once a frame from the main loop with the sun direction
  updateRainbow(camera, sunDir, daylight) {
    const want = this.rainbowFor > 0 ? clamp(this.rainbowFor * 6, 0, 1) * smoothstepJS(0.0, 0.08, sunDir.y) * (1 - smoothstepJS(0.5, 0.7, sunDir.y)) * daylight * clamp((0.8 - this.cur.cloud) * 2.5, 0, 1) : 0;
    this.rainbow = lerp(this.rainbow, want, 0.02);
    const m = this.rainbowMesh;
    m.visible = this.rainbow > 0.01;
    if (!m.visible) return;
    const anti = _v1.copy(sunDir).negate();
    m.position.copy(camera.position).addScaledVector(anti, this.rainbowDist);
    m.lookAt(camera.position);
    this.rainbowMat.uniforms.uOpacity.value = this.rainbow * 0.32;
  }

  updateLightning(dt, camera) {
    this.flash = Math.max(0, this.flash - dt * 4.5);
    if (this.boltLife > 0) {
      this.boltLife -= dt;
      this.boltMat.opacity = this.boltLife > 0 ? clamp(this.boltLife * 5, 0, 1) * (Math.random() < 0.25 ? 0.4 : 1) : 0;
      this.bolt.visible = this.boltLife > 0;
    }
    if (!this.storming) return;
    this.strikeTimer -= dt;
    if (this.strikeTimer > 0) return;
    this.strikeTimer = STRIKE_GAP[0] + Math.random() * (STRIKE_GAP[1] - STRIKE_GAP[0]);
    // Most strikes are far off; the main loop decides where they land near you
    const near = Math.random() < 0.1;
    const dist = near ? 60 + Math.random() * 120 : 200 + Math.random() * 900;
    const a = Math.random() * Math.PI * 2;
    this.events.push({ type: 'strike', x: camera.position.x + Math.cos(a) * dist, z: camera.position.z + Math.sin(a) * dist });
  }

  // Draw a bolt from the cloud base down to (x, y, z) and flash the sky
  strike(x, y, z, camera) {
    const top = y + 260 + Math.random() * 80;
    const pts = [];
    let px = x + (Math.random() - 0.5) * 60, pz = z + (Math.random() - 0.5) * 60;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = lerp(px, x, t), cz = lerp(pz, z, t);
      const j = i === steps ? 0 : (1 - t * 0.6) * 12;
      pts.push(new THREE.Vector3(cx + (Math.random() - 0.5) * j, lerp(top, y, t), cz + (Math.random() - 0.5) * j));
    }
    const branches = [];
    for (let b = 0; b < 3; b++) {
      const s = 3 + Math.floor(Math.random() * 9);
      const br = [pts[s].clone()];
      const dx = (Math.random() - 0.5) * 30, dz = (Math.random() - 0.5) * 30;
      for (let i = 1; i < 5; i++) br.push(br[i - 1].clone().add(new THREE.Vector3(dx * 0.3 + (Math.random() - 0.5) * 8, -12 - Math.random() * 10, dz * 0.3 + (Math.random() - 0.5) * 8)));
      branches.push(br);
    }
    const dist = Math.hypot(x - camera.position.x, z - camera.position.z);
    const w = clamp(dist * 0.004, 0.6, 3.5);
    const verts = [];
    const ribbon = (list, width) => {
      for (let i = 0; i < list.length - 1; i++) {
        const a = list[i], b = list[i + 1];
        const dir = _v1.copy(b).sub(a);
        const toCam = _v2.copy(camera.position).sub(a);
        const side = _v3.crossVectors(dir, toCam).normalize().multiplyScalar(width);
        verts.push(a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z, b.x + side.x, b.y + side.y, b.z + side.z);
        verts.push(a.x - side.x, a.y - side.y, a.z - side.z, b.x + side.x, b.y + side.y, b.z + side.z, b.x - side.x, b.y - side.y, b.z - side.z);
      }
    };
    ribbon(pts, w);
    for (const br of branches) ribbon(br, w * 0.5);
    this.bolt.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.bolt.geometry = geo;
    this.bolt.visible = true;
    this.boltLife = 0.32;
    this.boltMat.opacity = 1;
    this.flash = Math.max(this.flash, clamp(1.4 - dist / 900, 0.35, 1.2));
    return dist;
  }

  updatePrecip(dt, camera, indoors, ambient) {
    const kind = this.precipitation(ambient);
    const intensity = this.cur.rain;
    const wx = Math.cos(this.windDir) * this.wind * 0.12, wz = Math.sin(this.windDir) * this.wind * 0.12;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;

    // Snow (sleet shows both, thinner)
    const snowAmt = kind === 'snow' ? 1 : kind === 'sleet' ? 0.4 : 0;
    const flakes = Math.floor(DROPS * clamp(intensity * 1.1, 0, 1) * snowAmt);
    this.snowMesh.visible = flakes > 0;
    if (flakes) {
      const pos = this.snowMesh.geometry.attributes.position.array;
      const f = this.flakes;
      const t = this.gustT;
      for (let i = 0; i < flakes; i++) {
        const o = i * 4;
        let y = f[o + 1] - (1.2 + (i % 5) * 0.15) * dt;
        if (y < 0) y += SNOW_H;
        f[o + 1] = y;
        let x = f[o] + (wx * 1.6 + Math.sin(t * 1.3 + f[o + 3]) * 0.4) * dt;
        let z = f[o + 2] + (wz * 1.6 + Math.cos(t * 1.1 + f[o + 3]) * 0.4) * dt;
        x = ((x + SNOW_BOX / 2) % SNOW_BOX + SNOW_BOX) % SNOW_BOX - SNOW_BOX / 2;
        z = ((z + SNOW_BOX / 2) % SNOW_BOX + SNOW_BOX) % SNOW_BOX - SNOW_BOX / 2;
        f[o] = x; f[o + 2] = z;
        pos[i * 3] = cx + x; pos[i * 3 + 1] = cy + y - SNOW_H * 0.4; pos[i * 3 + 2] = cz + z;
      }
      this.snowMesh.geometry.setDrawRange(0, flakes);
      this.snowMesh.geometry.attributes.position.needsUpdate = true;
      this.snowMat.opacity = indoors ? 0.4 : 0.9;
    }

    // Rain streaks
    const rainAmt = kind === 'rain' ? 1 : kind === 'sleet' ? 0.6 : 0;
    const active = Math.floor(DROPS * clamp(intensity * 1.2, 0, 1) * rainAmt);
    this.rainMesh.visible = active > 0;
    if (!active) return;
    const pos = this.rainMesh.geometry.attributes.position.array;
    const d = this.drops;
    const fall = 16 * dt;
    const len = 0.45;
    for (let i = 0; i < active; i++) {
      let y = d[i * 3 + 1] - fall;
      if (y < 0) y += HEIGHT;
      d[i * 3 + 1] = y;
      // wrap horizontally around the camera
      let x = d[i * 3] + wx * fall;
      let z = d[i * 3 + 2] + wz * fall;
      x = ((x + BOX / 2) % BOX + BOX) % BOX - BOX / 2;
      z = ((z + BOX / 2) % BOX + BOX) % BOX - BOX / 2;
      d[i * 3] = x; d[i * 3 + 2] = z;
      const px = cx + x, py = cy + y - HEIGHT * 0.4, pz = cz + z;
      const o = i * 6;
      pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz;
      pos[o + 3] = px - wx * len; pos[o + 4] = py + len * 1.6; pos[o + 5] = pz - wz * len;
    }
    this.rainMesh.geometry.setDrawRange(0, active * 2);
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
    this.rainMat.opacity = (indoors ? 0.15 : 0.35) * clamp(intensity * 1.5, 0, 1);
  }

  serialize() {
    return { state: this.state, cur: { ...this.cur }, hoursLeft: this.hoursLeft, windDir: this.windDir, next: this.next, groundWet: this.groundWet, snowLine: this.snowLine };
  }

  restore(d) {
    if (!d) return;
    this.state = STATES[d.state] ? d.state : 'clear';
    this.hoursLeft = d.hoursLeft ?? 4;
    this.windDir = d.windDir ?? 0;
    this.next = STATES[d.next] ? d.next : null;
    Object.assign(this.cur, d.cur);
    this.groundWet = d.groundWet ?? (WET.has(this.state) ? 0.8 : 0);
    this.snowLine = d.snowLine ?? BASE_SNOWLINE;
    this.wasRaining = this.cur.rain > 0.3;
    this.rainbowFor = 0;
    WX.wet.value = this.groundWet;
    WX.snowLine.value = this.snowLine;
  }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
function smoothstepJS(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
