// A faint glint over loose things you can pick up close by (sticks, stones,
// herbs), so the eye finds them in the grass. It pulses slowly, each one
// out of step with the next, and fades with distance.
import * as THREE from 'three';

const POOL = 14, RANGE = 16;

function glintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,225,1)');
  g.addColorStop(0.18, 'rgba(255,240,200,0.55)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  // Four thin rays
  x.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[60, 2], [2, 60]]) {
    const r = x.createLinearGradient(32 - w / 2, 32 - h / 2, 32 + w / 2, 32 + h / 2);
    r.addColorStop(0, 'rgba(255,245,215,0)');
    r.addColorStop(0.5, 'rgba(255,245,215,0.8)');
    r.addColorStop(1, 'rgba(255,245,215,0)');
    x.fillStyle = r;
    x.fillRect(32 - w / 2, 32 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Glints {
  constructor(scene, veg) {
    this.veg = veg;
    const tex = glintTexture();
    this.sprites = [];
    for (let i = 0; i < POOL; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true });
      const s = new THREE.Sprite(m);
      s.visible = false;
      s.renderOrder = 5;
      scene.add(s);
      this.sprites.push(s);
    }
    this.timer = 0;
    this.near = [];
  }

  update(dt, t, pos, daylight, enabled = true) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      this.near = [];
      if (enabled) {
        for (const o of this.veg.query(pos.x, pos.z, RANGE)) {
          if (!o.pickup) continue;
          const d = Math.hypot(o.x - pos.x, o.z - pos.z);
          if (d > 1.6 && d < RANGE) this.near.push({ o, d });
        }
        this.near.sort((a, b) => a.d - b.d);
        this.near.length = Math.min(this.near.length, POOL);
      }
    }
    // Brighter in the day, a faint gleam at night
    const light = 0.35 + 0.65 * Math.min(1, daylight * 1.5);
    this.sprites.forEach((s, i) => {
      const n = this.near[i];
      if (!n || !n.o.alive) { s.visible = false; return; }
      const o = n.o, d = Math.hypot(o.x - pos.x, o.z - pos.z);
      const phase = (o.x * 1.7 + o.z * 2.3) % 6.28;
      const pulse = Math.pow(Math.max(0, Math.sin(t * 1.6 + phase)), 6);
      s.visible = true;
      s.position.set(o.x, o.y + 0.16, o.z);
      const size = 0.16 + pulse * 0.22;
      s.scale.set(size, size, size);
      s.material.opacity = pulse * light * 0.85 * (1 - Math.max(0, (d - RANGE * 0.6) / (RANGE * 0.4)));
    });
  }
}
