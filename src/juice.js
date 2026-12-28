// Game feel: camera shake (trauma model), hit-stop, FOV kicks and small
// particle bursts (wood chips, stone sparks, blood, leaves, dust).
// Everything here is cosmetic and never touches the simulation.
import * as THREE from 'three';

export const JUICE = {
  shakeDecay: 1.7,     // trauma lost per second
  shakeRot: 0.04,      // radians at full trauma
  shakePos: 0.06,      // metres at full trauma
  sprintFov: 5,        // extra degrees while sprinting
  fovReturn: 7,        // how fast FOV kicks settle
  maxParticles: 360,
};

const PALETTE = {
  wood: [0x8a5a32, 0xb98b56, 0x5e3c20],
  stone: [0x9a978f, 0x6f6c66, 0xffc070],
  blood: [0x7a0d0d, 0xa01818, 0x4a0606],
  leaf: [0x4f7a2c, 0x6d9a3a, 0x8fae4e],
  chip: [0xe0c896, 0xd2b47e, 0xc9a66e],
  dust: [0xa69a7c, 0x8c8268, 0xc2b896],
  ember: [0xffb040, 0xff7a20, 0xffe08a],
  water: [0xbfd8e8, 0x9cc4dc, 0xffffff],
  fish: [0x9fb6bc, 0xc9d6d8, 0x6f8a92],
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _p = new THREE.Vector3();

export class Juice {
  constructor(scene, camera) {
    this.camera = camera;
    this.baseFov = camera.fov;
    this.trauma = 0;
    this.hitstop = 0;
    this.fovKick = 0;
    this.t = 0;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = (this.mesh = new THREE.InstancedMesh(geo, mat, JUICE.maxParticles));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    this.parts = [];
  }

  // Add camera trauma (0..1). Shake is trauma², so small hits stay subtle.
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  // Freeze the simulation briefly so a heavy hit lands
  stop(sec) { this.hitstop = Math.max(this.hitstop, sec); }
  // Momentary FOV change in degrees (negative punches in)
  kick(deg) { this.fovKick += deg; }

  // Scale applied to the simulation's dt (hit-stop)
  timeScale(dt) {
    if (this.hitstop <= 0) return 1;
    this.hitstop -= dt;
    return 0.06;
  }

  burst(pos, kind = 'dust', n = 10, { speed = 3, up = 2.5, size = 0.05, life = 0.8, gravity = 9.8, spread = 1 } = {}) {
    const cols = PALETTE[kind] || PALETTE.dust;
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= JUICE.maxParticles) this.parts.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.parts.push({
        x: pos.x + (Math.random() - 0.5) * 0.15 * spread, y: pos.y + (Math.random() - 0.5) * 0.15 * spread, z: pos.z + (Math.random() - 0.5) * 0.15 * spread,
        vx: Math.cos(a) * s * spread, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s * spread,
        rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 18,
        life: life * (0.6 + Math.random() * 0.6), max: 0, size: size * (0.6 + Math.random() * 0.8),
        g: gravity, color: cols[(Math.random() * cols.length) | 0],
      });
      const last = this.parts[this.parts.length - 1];
      last.max = last.life;
    }
  }

  update(dt, groundAt) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - JUICE.shakeDecay * dt);
    this.fovKick -= this.fovKick * Math.min(1, dt * JUICE.fovReturn);
    const mesh = this.mesh;
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = groundAt ? groundAt(p.x, p.z) + p.size * 0.5 : -1e9;
      if (p.y < gy) { p.y = gy; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; p.spin *= 0.5; }
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
    }
    for (const p of this.parts) {
      const k = Math.min(1, p.life / (p.max * 0.4)); // shrink out at the end
      _q.setFromAxisAngle(_s.set(Math.sin(p.ry), Math.cos(p.rx), 0.3).normalize(), p.rx);
      _s.setScalar(p.size * k);
      _m.compose(_p.set(p.x, p.y, p.z), _q, _s);
      mesh.setMatrixAt(n, _m);
      mesh.setColorAt(n, _c.set(p.color));
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Call after the player has placed the camera this frame
  applyCamera(dt, sprinting) {
    const cam = this.camera;
    const sh = this.trauma * this.trauma;
    if (sh > 0.0001) {
      const t = this.t * 38;
      const n1 = Math.sin(t * 1.07) * 0.6 + Math.sin(t * 2.31) * 0.4;
      const n2 = Math.sin(t * 1.31 + 1.7) * 0.6 + Math.sin(t * 2.73 + 0.4) * 0.4;
      const n3 = Math.sin(t * 0.91 + 3.1) * 0.6 + Math.sin(t * 1.93 + 2.2) * 0.4;
      cam.rotation.x += n1 * JUICE.shakeRot * sh;
      cam.rotation.y += n2 * JUICE.shakeRot * sh;
      cam.rotation.z += n3 * JUICE.shakeRot * 0.7 * sh;
      cam.position.y += n2 * JUICE.shakePos * sh;
    }
    const want = this.baseFov + (sprinting ? JUICE.sprintFov : 0);
    this.fovBase = (this.fovBase ?? this.baseFov) + (want - (this.fovBase ?? this.baseFov)) * Math.min(1, dt * 4);
    const fov = this.fovBase + this.fovKick;
    if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
