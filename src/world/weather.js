// Weather state machine, ambient temperature and rain particles.
import * as THREE from 'three';
import { clamp, lerp } from '../noise.js';

const STATES = {
  clear:    { name: 'Clear',    icon: '☀️', cloud: 0.25, rain: 0,   wind: 2,  fog: 1.0, sun: 1.0,  temp: 1 },
  cloudy:   { name: 'Cloudy',   icon: '⛅', cloud: 0.5,  rain: 0,   wind: 4,  fog: 1.1, sun: 0.8,  temp: 0 },
  overcast: { name: 'Overcast', icon: '☁️', cloud: 0.8,  rain: 0,   wind: 5,  fog: 1.5, sun: 0.45, temp: -2 },
  rain:     { name: 'Rain',     icon: '🌧️', cloud: 0.95, rain: 0.6, wind: 6,  fog: 2.2, sun: 0.3,  temp: -4 },
  storm:    { name: 'Storm',    icon: '⛈️', cloud: 1.0,  rain: 1.0, wind: 11, fog: 3.0, sun: 0.18, temp: -6 },
};
const NEXT = {
  clear: [['clear', 3], ['cloudy', 3]],
  cloudy: [['clear', 2], ['cloudy', 1], ['overcast', 2]],
  overcast: [['cloudy', 2], ['rain', 3], ['overcast', 1]],
  rain: [['overcast', 3], ['rain', 1], ['storm', 1]],
  storm: [['rain', 3]],
};

const DROPS = 6000;
const BOX = 40, HEIGHT = 24;

export class Weather {
  constructor(scene, initial = 'clear') {
    this.state = initial;
    this.cur = { ...STATES[initial] };
    this.hoursLeft = 4 + Math.random() * 4;
    this.windDir = Math.random() * Math.PI * 2;
    this.onChange = null;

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
  }

  get name() { return STATES[this.state].name; }
  get icon() { return STATES[this.state].icon; }
  get rain() { return this.cur.rain; }
  get wind() { return this.cur.wind; }

  set(state) {
    this.state = state;
    this.hoursLeft = 3 + Math.random() * 5;
    this.onChange?.(STATES[state]);
  }

  // Ambient air temperature in °C at a given time of day (0..1) and altitude (m)
  ambient(dayTime, altitude) {
    const daily = 13 + 7 * Math.sin((dayTime - 0.375) * Math.PI * 2);
    return daily + this.cur.temp - Math.max(0, altitude) * 0.08;
  }

  update(dt, gh, camera, indoors) {
    this.hoursLeft -= gh;
    if (this.hoursLeft <= 0) {
      const opts = NEXT[this.state];
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
      for (const [s, w] of opts) { r -= w; if (r <= 0) { this.set(s); break; } }
    }
    // Blend toward the target state over roughly one in-game hour
    const k = clamp(gh * 1.2, 0, 1);
    const target = STATES[this.state];
    for (const key of ['cloud', 'rain', 'wind', 'fog', 'sun', 'temp']) this.cur[key] = lerp(this.cur[key], target[key], k);
    this.windDir += (Math.random() - 0.5) * gh * 0.5;

    // Rain particles around the camera
    const intensity = this.cur.rain;
    const active = Math.floor(DROPS * clamp(intensity * 1.2, 0, 1));
    this.rainMesh.visible = active > 0;
    if (!active) return;
    const pos = this.rainMesh.geometry.attributes.position.array;
    const d = this.drops;
    const fall = 16 * dt;
    const wx = Math.cos(this.windDir) * this.cur.wind * 0.12, wz = Math.sin(this.windDir) * this.cur.wind * 0.12;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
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
}
