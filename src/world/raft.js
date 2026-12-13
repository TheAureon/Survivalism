// A log raft: built at the water's edge, it floats, carries one person and
// is paddled (W/S) and steered (A/D). Its bow points along -Z in local space.
import * as THREE from 'three';
import { WATER_LEVEL } from './terrain.js';

const LEN = 3.4, WIDTH = 1.7;

export function buildRaftMesh(textures) {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x7a5b3c, roughness: 0.92 });
  const cut = new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 0.9 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xb59a68, roughness: 1 });
  const logs = 7;
  for (let i = 0; i < logs; i++) {
    const r = 0.12 + ((i * 37) % 5) * 0.008;
    const len = LEN - ((i * 53) % 3) * 0.18;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, len, 9), bark);
    log.rotation.x = Math.PI / 2;
    log.position.set((i / (logs - 1) - 0.5) * (WIDTH - 0.24), 0, ((i * 29) % 3 - 1) * 0.06);
    g.add(log);
    for (const end of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 9), cut);
      cap.position.set(log.position.x, 0, log.position.z + end * len / 2 + end * 0.002);
      cap.rotation.y = end > 0 ? 0 : Math.PI;
      g.add(cap);
    }
  }
  // Cross beams lashed on top
  for (const z of [-1.1, 0, 1.1]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, WIDTH + 0.15, 7), bark);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 0.16, z);
    g.add(beam);
    for (let i = 0; i < logs; i += 2) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 5, 10), rope);
      tie.position.set((i / (logs - 1) - 0.5) * (WIDTH - 0.24), 0.12, z);
      tie.rotation.y = Math.PI / 2;
      g.add(tie);
    }
  }
  // A paddle lying across the stern
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), cut);
  shaft.rotation.set(Math.PI / 2, 0, 0.5);
  shaft.position.set(0.25, 0.24, 1.0);
  g.add(shaft);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.42), cut);
  blade.rotation.y = 0.5;
  blade.position.set(0.62, 0.24, 1.65);
  g.add(blade);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export class Raft {
  constructor(scene, textures, terrain, x, z, yaw) {
    this.scene = scene;
    this.terrain = terrain;
    this.x = x; this.z = z; this.yaw = yaw;
    this.speed = 0;
    this.turn = 0;
    this.group = buildRaftMesh(textures);
    scene.add(this.group);
    this.phase = Math.random() * 10;
    this.y = WATER_LEVEL;
    this.update(0, 0);
  }

  get fwdX() { return -Math.sin(this.yaw); }
  get fwdZ() { return -Math.cos(this.yaw); }

  // The deck height: afloat it rides the swell, aground it rests on the sand
  floor(x = this.x, z = this.z) { return this.terrain.heightAt(x, z); }

  get afloat() { return this.floor() < WATER_LEVEL - 0.3; }

  // thrust: -1..1 paddling; steer: -1..1; power scales with stamina and load
  paddle(dt, thrust, steer, power = 1) {
    const target = thrust * (thrust > 0 ? 3.1 : 1.4) * power;
    this.speed += (target - this.speed) * Math.min(1, dt * (thrust ? 0.9 : 0.5));
    this.turn += (steer * 0.75 - this.turn) * Math.min(1, dt * 2.5);
    this.yaw += this.turn * dt * (0.35 + Math.min(1, Math.abs(this.speed) * 0.4));
    const dir = Math.sign(this.speed);
    const nx = this.x + this.fwdX * this.speed * dt, nz = this.z + this.fwdZ * this.speed * dt;
    // Running aground: the end leading the way scrapes on the bottom and stops,
    // unless the water ahead is getting deeper (pushing off a beach)
    const px = nx + this.fwdX * dir * LEN * 0.5, pz = nz + this.fwdZ * dir * LEN * 0.5;
    const ahead = this.floor(px, pz);
    let grounded = false;
    if (dir && ahead > WATER_LEVEL - 0.35 && ahead >= this.floor(this.x, this.z) - 0.02) {
      grounded = Math.abs(this.speed) > 0.6;
      this.speed = 0;
    } else {
      this.x = nx; this.z = nz;
    }
    return grounded;
  }

  update(dt, load) {
    this.phase += dt;
    const ground = this.floor();
    const float = WATER_LEVEL + 0.13 - load * 0.05 + Math.sin(this.phase * 1.3) * 0.03;
    this.y = Math.max(ground + 0.12, float);
    const g = this.group;
    g.position.set(this.x, this.y, this.z);
    const afloat = ground < float - 0.12;
    const rock = afloat ? 1 : 0.1;
    g.rotation.set(Math.sin(this.phase * 1.1) * 0.03 * rock - this.speed * 0.01, this.yaw, Math.sin(this.phase * 0.8 + 1) * 0.04 * rock, 'YXZ');
  }

  // Standing height of someone on the deck
  get deckY() { return this.y + 0.2; }

  near(x, z, r = 2.6) { return Math.hypot(this.x - x, this.z - z) < r; }

  remove() { this.scene.remove(this.group); }
}
