// Fish in the shallows: small shoals that drift around near the player,
// scatter when disturbed and can be speared.
import * as THREE from 'three';
import { WATER_LEVEL } from '../world/terrain.js';

const MAX = 18;          // fish kept around the player
const RANGE = 48;        // spawn within this distance
const DESPAWN = 70;
const MIN_DEPTH = 0.45, MAX_DEPTH = 4.5;

function fishGeometry() {
  // A flat-shaded body (two cones nose to tail) and a forked tail fin
  const body = new THREE.ConeGeometry(0.07, 0.22, 6).rotateX(Math.PI / 2).translate(0, 0, 0.11);
  const rear = new THREE.ConeGeometry(0.07, 0.16, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.08);
  const tail = new THREE.BufferGeometry();
  tail.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.15, 0, 0.08, -0.27, 0, 0, -0.21,
    0, 0, -0.15, 0, 0, -0.21, 0, -0.08, -0.27,
  ], 3));
  const parts = [body, rear].map((g) => g.toNonIndexed());
  parts.push(tail);
  const pos = [];
  for (const p of parts) pos.push(...p.attributes.position.array);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.scale(1, 1.25, 1); // deeper than wide, like a real fish
  g.scale(0.62, 1, 1);
  g.computeVertexNormals();
  // Dark back, silver belly
  const col = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getY(i) / 0.09 * 0.5 + 0.5, 0, 1);
    col.push(0.75 - t * 0.55, 0.8 - t * 0.5, 0.82 - t * 0.42);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export class Fish {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.list = [];
    this.geo = fishGeometry();
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
    this.spawnTimer = 0;
  }

  depth(x, z) { return WATER_LEVEL - this.terrain.heightAt(x, z); }

  // A shoal of 2-5 fish somewhere in the shallows near (x, z)
  spawnShoal(x, z) {
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * (RANGE - 10);
      const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      const dep = this.depth(sx, sz);
      if (dep < MIN_DEPTH + 0.2 || dep > MAX_DEPTH - 0.5) continue;
      const heading = Math.random() * Math.PI * 2;
      const n = 2 + (Math.random() * 4 | 0);
      for (let i = 0; i < n && this.list.length < MAX; i++) {
        const m = new THREE.Mesh(this.geo, this.mat);
        m.scale.setScalar(0.8 + Math.random() * 0.6);
        m.castShadow = false;
        this.scene.add(m);
        this.list.push({
          mesh: m, x: sx + (Math.random() - 0.5) * 2, z: sz + (Math.random() - 0.5) * 2, y: -0.5,
          heading: heading + (Math.random() - 0.5) * 0.5, speed: 0.4, target: 0.4,
          scared: 0, turn: 0, phase: Math.random() * 10, still: 0,
        });
      }
      return true;
    }
    return false;
  }

  // Send nearby fish darting away from a disturbance
  scare(x, z, r = 5) {
    for (const f of this.list) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (d < r) { f.scared = 2.5; f.heading = Math.atan2(f.x - x, f.z - z) + (Math.random() - 0.5) * 0.6; f.still = 0; }
    }
  }

  update(dt, player) {
    const p = player.pos;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.list.length < MAX) {
      this.spawnTimer = 1.5;
      this.spawnShoal(p.x, p.z);
    }
    // Wading or swimming fast nearby frightens them
    const inWater = this.depth(p.x, p.z) > 0.25 && !player.raft;
    const loud = inWater && player.speed > 2.2;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      const dx = f.x - p.x, dz = f.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > DESPAWN) { this.remove(f); continue; }
      if ((loud && dist < 6) || (inWater && dist < 1.6)) this.scare(p.x, p.z, 1);
      f.phase += dt * (3 + f.speed * 6);
      f.scared = Math.max(0, f.scared - dt);
      // Wander: idle a moment, then drift on with gentle turns
      if (!f.scared) {
        f.still -= dt;
        if (f.still <= 0 && Math.random() < dt * 0.4) f.still = 1 + Math.random() * 2.5;
        f.turn += (Math.random() - 0.5) * dt * 3;
        f.turn *= 1 - dt * 0.8;
        f.target = f.still > 0 ? 0.05 : 0.45;
      } else f.target = 4.5;
      // Keep to the right depth: turn back from the beach and from deep water
      const ax = f.x + Math.sin(f.heading) * 1.5, az = f.z + Math.cos(f.heading) * 1.5;
      const ahead = this.depth(ax, az);
      if (ahead < MIN_DEPTH || ahead > MAX_DEPTH) f.turn += dt * 6 * (f.turn >= 0 ? 1 : -1) + dt * 2;
      f.heading += f.turn * dt;
      f.speed += (f.target - f.speed) * Math.min(1, dt * (f.scared ? 6 : 1.5));
      const nx = f.x + Math.sin(f.heading) * f.speed * dt, nz = f.z + Math.cos(f.heading) * f.speed * dt;
      if (this.depth(nx, nz) >= MIN_DEPTH * 0.8) { f.x = nx; f.z = nz; }
      else f.heading += Math.PI * dt * 2;
      // Swim a little below the surface, above the bottom
      const dep = this.depth(f.x, f.z);
      const wantY = WATER_LEVEL - Math.min(0.25 + dep * 0.35, dep - 0.15, 1.3);
      f.y += (wantY - f.y) * Math.min(1, dt * 2);
      const m = f.mesh;
      m.position.set(f.x, f.y, f.z);
      m.rotation.set(0, f.heading + Math.sin(f.phase) * 0.12 * (0.3 + f.speed), 0);
    }
  }

  // The fish closest along a ray (origin, dir) within reach, if any
  rayHit(origin, dir, reach, slack = 0.3) {
    let best = null, bt = Infinity;
    for (const f of this.list) {
      const vx = f.x - origin.x, vy = f.y - origin.y, vz = f.z - origin.z;
      const t = vx * dir.x + vy * dir.y + vz * dir.z;
      if (t < 0 || t > reach) continue;
      const px = vx - dir.x * t, py = vy - dir.y * t, pz = vz - dir.z * t;
      if (Math.hypot(px, py, pz) < slack + f.mesh.scale.x * 0.12 && t < bt) { bt = t; best = f; }
    }
    return best ? { f: best, t: bt } : null;
  }

  // Any fish within r of a point (for a thrown spear entering the water)
  near(x, y, z, r) {
    return this.list.find((f) => Math.hypot(f.x - x, f.y - y, f.z - z) < r) || null;
  }

  remove(f) {
    this.scene.remove(f.mesh);
    this.list.splice(this.list.indexOf(f), 1);
  }
}
