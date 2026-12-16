// Placeable campfires: fuel that burns down, timed cooking and water boiling,
// particle flames, smoke and flickering light.
import * as THREE from 'three';

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const logMat = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6d6a64, roughness: 0.95, flatShading: true });
const stickMat = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
const rawMat = new THREE.MeshStandardMaterial({ color: 0xa8423a, roughness: 0.6 });
const cookedMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.7 });
const burntMat = new THREE.MeshStandardMaterial({ color: 0x1e1410, roughness: 0.9 });
let glow = null;

export const COOK_TIME = 0.35; // game hours
export const BURN_TIME = 1.3;
export const BOIL_TIME = 0.3;
export const MAX_FUEL = 8;

export class Campfire {
  // opts.beacon: the great signal fire on the summit, scaled up and with no spit
  constructor(scene, x, y, z, opts = {}) {
    glow ??= glowTexture();
    this.x = x; this.y = y; this.z = z;
    this.beacon = !!opts.beacon;
    const k = this.beacon ? 2.4 : 1;
    this.radius = 0.7 * k;
    this.maxFuel = opts.maxFuel ?? MAX_FUEL;
    this.lightScale = this.beacon ? 6 : 1;
    this.fuel = 2;
    this.lit = true;
    this.cooking = []; // { t, mesh }
    this.boiling = null; // { t, n }
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    scene.add(this.group);
    this.scene = scene;

    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), stoneMat);
      s.position.set(Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62);
      s.rotation.set(Math.random(), Math.random(), Math.random());
      s.scale.set(1, 0.7, 1);
      s.castShadow = true;
      this.group.add(s);
    }
    this.charMat = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 1, emissive: 0xff4010, emissiveIntensity: 0.6 });
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 7), i % 2 ? logMat : this.charMat);
      l.rotation.z = 1.1;
      l.rotation.y = (i / 4) * Math.PI * 2;
      l.position.y = 0.22;
      l.castShadow = true;
      this.group.add(l);
    }
    if (this.beacon) this.group.scale.setScalar(k);
    // Cooking spit
    if (!this.beacon) for (const sx of [-0.75, 0.75]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.9, 5), stickMat);
      post.position.set(sx, 0.45, 0);
      this.group.add(post);
    }
    if (!this.beacon) {
      const spit = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 5), stickMat);
      spit.rotation.z = Math.PI / 2;
      spit.position.y = 0.85;
      this.group.add(spit);
    }

    this.light = new THREE.PointLight(0xff8a3a, 30, this.beacon ? 70 : 22, 1.7);
    this.light.position.y = 0.8;
    this.group.add(this.light);

    this.particles = [];
    const flameMat = new THREE.SpriteMaterial({ map: glow, color: 0xff9030, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const smokeMat = new THREE.SpriteMaterial({ map: glow, color: 0x555555, transparent: true, depthWrite: false, opacity: 0.25 });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(flameMat.clone());
      this.group.add(s);
      this.particles.push({ s, life: Math.random(), max: 0.6 + Math.random() * 0.5, smoke: false });
    }
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(smokeMat.clone());
      this.group.add(s);
      this.particles.push({ s, life: Math.random() * 4, max: 4, smoke: true });
    }
    for (const p of this.particles) this.reset(p, true);
  }

  // Heat in °C of "feels-like" warmth at distance d
  heatAt(d) {
    if (!this.lit) return 0;
    const strength = Math.min(1, 0.4 + this.fuel / 2);
    return 24 * strength * Math.max(0, Math.min(1, 1 - (d - 1.2) / 5.5));
  }

  // Wood alone doesn't light a fire: it needs an ember or a flame
  addFuel(hours) {
    this.fuel = Math.min(this.maxFuel, this.fuel + hours);
  }

  ignite() {
    this.lit = this.fuel > 0;
    return this.lit;
  }

  // food: 'meat' or 'fish'
  addMeat(food = 'meat') {
    if (this.cooking.length >= 4) return false;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), rawMat);
    if (food === 'fish') m.scale.set(0.5, 0.7, 2.2);
    else m.scale.set(1.4, 0.8, 1);
    m.position.set(-0.45 + this.cooking.length * 0.3, 0.8, 0);
    m.castShadow = true;
    this.group.add(m);
    this.cooking.push({ t: 0, mesh: m, food });
    return true;
  }

  // Remove everything on the spit; returns [{ food, state: raw|cooked|burnt }]
  takeMeat() {
    const out = [];
    for (const c of this.cooking) {
      out.push({ food: c.food || 'meat', state: c.t >= BURN_TIME ? 'burnt' : c.t >= COOK_TIME ? 'cooked' : 'raw' });
      this.group.remove(c.mesh);
    }
    this.cooking = [];
    return out;
  }

  get meatState() {
    if (!this.cooking.length) return null;
    const minT = Math.min(...this.cooking.map((c) => c.t));
    const maxT = Math.max(...this.cooking.map((c) => c.t));
    if (maxT >= BURN_TIME) return 'burnt';
    if (minT >= COOK_TIME) return 'cooked';
    return 'cooking';
  }

  get cookProgress() {
    if (!this.cooking.length) return 0;
    return Math.min(1, Math.min(...this.cooking.map((c) => c.t)) / COOK_TIME);
  }

  reset(p, initial = false) {
    p.life = initial ? Math.random() * p.max : 0;
    p.vx = (Math.random() - 0.5) * (p.smoke ? 0.3 : 0.25);
    p.vz = (Math.random() - 0.5) * (p.smoke ? 0.3 : 0.25);
    p.ox = (Math.random() - 0.5) * 0.4;
    p.oz = (Math.random() - 0.5) * 0.4;
  }

  // gh: game hours elapsed, rain: 0..1, sheltered: next to a lean-to
  update(dt, gh, t, rain = 0, sheltered = false) {
    if (this.lit) {
      this.fuel -= gh * (1 + rain * (sheltered ? 0.2 : 1.8));
      if (this.fuel <= 0) { this.fuel = 0; this.lit = false; }
      for (const c of this.cooking) {
        c.t += gh;
        c.mesh.material = c.t >= BURN_TIME ? burntMat : c.t >= COOK_TIME ? cookedMat : rawMat;
      }
      if (this.boiling) this.boiling.t += gh;
    }
    const size = this.lit ? Math.min(1, 0.35 + this.fuel / 2.5) : 0;
    this.charMat.emissiveIntensity = this.lit ? 0.6 : Math.max(0, this.charMat.emissiveIntensity - dt * 0.05);
    for (const p of this.particles) {
      p.life += dt;
      if (p.life > p.max) this.reset(p);
      const k = p.life / p.max;
      if (p.smoke) {
        p.s.position.set(p.ox + p.vx * p.life * 2, 1.2 + p.life * 1.1, p.oz + p.vz * p.life * 2 + p.life * 0.15);
        p.s.scale.setScalar(0.5 + k * 2.2);
        const smoky = this.lit ? 0.18 : this.charMat.emissiveIntensity * 0.4;
        p.s.material.opacity = smoky * Math.sin(k * Math.PI);
      } else {
        p.s.visible = size > 0;
        p.s.position.set(p.ox * (1 - k) + p.vx * p.life, 0.2 + k * 1.1 * size, p.oz * (1 - k) + p.vz * p.life);
        p.s.scale.setScalar(((1 - k) * 0.7 + 0.1) * size);
        p.s.material.color.setRGB(1, 0.35 + (1 - k) * 0.5, 0.1 + (1 - k) * 0.2);
        p.s.material.opacity = Math.sin(k * Math.PI) * 0.9;
      }
    }
    this.light.visible = this.lit;
    this.light.intensity = this.lightScale * (26 + Math.sin(t * 17) * 3 + Math.sin(t * 9.3) * 4 + Math.random() * 2) * size;
  }
}
