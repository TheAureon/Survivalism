// Placeable campfires with particle flames, smoke and flickering light.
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
const charMat = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 1, emissive: 0xff4010, emissiveIntensity: 0.6 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6d6a64, roughness: 0.95, flatShading: true });
let glow = null;

export class Campfire {
  constructor(scene, x, y, z) {
    glow ??= glowTexture();
    this.x = x; this.y = y; this.z = z;
    this.radius = 0.7;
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
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 7), i % 2 ? logMat : charMat);
      l.rotation.z = 1.1;
      l.rotation.y = (i / 4) * Math.PI * 2;
      l.position.y = 0.22;
      l.castShadow = true;
      this.group.add(l);
    }

    this.light = new THREE.PointLight(0xff8a3a, 30, 22, 1.7);
    this.light.position.y = 0.8;
    this.light.castShadow = false;
    this.group.add(this.light);

    // Particles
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

  reset(p, initial = false) {
    p.life = initial ? Math.random() * p.max : 0;
    p.vx = (Math.random() - 0.5) * (p.smoke ? 0.3 : 0.25);
    p.vz = (Math.random() - 0.5) * (p.smoke ? 0.3 : 0.25);
    p.ox = (Math.random() - 0.5) * 0.4;
    p.oz = (Math.random() - 0.5) * 0.4;
  }

  update(dt, t) {
    for (const p of this.particles) {
      p.life += dt;
      if (p.life > p.max) this.reset(p);
      const k = p.life / p.max;
      if (p.smoke) {
        p.s.position.set(p.ox + p.vx * p.life * 2, 1.2 + p.life * 1.1, p.oz + p.vz * p.life * 2 + p.life * 0.15);
        p.s.scale.setScalar(0.5 + k * 2.2);
        p.s.material.opacity = 0.18 * Math.sin(k * Math.PI);
      } else {
        p.s.position.set(p.ox * (1 - k) + p.vx * p.life, 0.2 + k * 1.1, p.oz * (1 - k) + p.vz * p.life);
        p.s.scale.setScalar((1 - k) * 0.7 + 0.1);
        p.s.material.color.setRGB(1, 0.35 + (1 - k) * 0.5, 0.1 + (1 - k) * 0.2);
        p.s.material.opacity = Math.sin(k * Math.PI) * 0.9;
      }
    }
    this.light.intensity = 26 + Math.sin(t * 17) * 3 + Math.sin(t * 9.3) * 4 + Math.random() * 2;
  }
}
