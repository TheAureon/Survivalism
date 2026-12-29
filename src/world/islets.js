// The outer islands: their names, a chest washed up on each one's beach,
// and a note the first time the player sets foot there.
import * as THREE from 'three';
import { WATER_LEVEL } from './terrain.js';
import { PART_ISLAND } from './voyage.js';
const PART_OF = Object.fromEntries(Object.entries(PART_ISLAND).map(([id, isl]) => [isl, id]));

// What each island's chest holds
const LOOT = {
  'Low Cay': { text: 'A sea chest, its lid swollen shut. You pry it open:', items: [['bandage', 2], ['waterskin', 1]] },
  'Gull Rock': { text: 'Wedged in the rocks above the tideline, a ship\'s locker:', items: [['flake', 2], ['cordage', 3], ['torch', 1]] },
  'Pinewood Isle': { text: 'A carpenter\'s chest, half sunk in the sand:', items: [['knife', 1], ['cordage', 2], ['bandage', 1]] },
  'Seal Skerry': { text: 'A sealer\'s box, long abandoned:', items: [['leather', 2], ['cordage', 2]] },
  'Driftwood Key': { text: 'A chest among the drift logs:', items: [['wood', 6], ['cordage', 4], ['waterskin', 1]] },
};

export class Islets {
  constructor(scene, terrain, textures) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.visited = new Set();
    this.caches = [];
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
    const band = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.6, metalness: 0.4 });
    for (const o of terrain.islets) {
      const spot = this.beachSpot(o);
      if (!spot) continue;
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.55), wood);
      box.position.y = 0.2;
      g.add(box);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.9, 10, 1, false, 0, Math.PI), wood);
      lid.rotation.z = Math.PI / 2;
      lid.position.y = 0.45;
      g.add(lid);
      for (const x of [-0.3, 0.3]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.57), band);
        b.position.set(x, 0.22, 0);
        g.add(b);
      }
      g.position.set(spot.x, spot.y, spot.z);
      g.rotation.set(0.12, spot.yaw, -0.08);
      g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
      this.group.add(g);
      const L = LOOT[o.name] || { text: 'A washed-up chest:', items: [['cordage', 2]] };
      this.caches.push({ name: o.name, x: spot.x, y: spot.y, z: spot.z, mesh: g, lid, looted: false, part: PART_OF[o.name] || null, partTaken: false, ...L });
    }
  }

  // Dry sand on the island's shore, preferring the side facing the main island
  beachSpot(o) {
    let best = null;
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      for (let d = o.r * 0.2; d < o.r * 1.3; d += 2) {
        const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
        const y = this.terrain.heightAt(x, z);
        const slope = this.terrain.slopeAt(x, z);
        if (y < WATER_LEVEL + 0.9 || y > 2.6 || slope > 0.4) continue;
        // Prefer flat sand facing the main island; a rocky islet takes its
        // least steep ledge
        const facing = -(Math.cos(a) * o.x + Math.sin(a) * o.z) / Math.hypot(o.x, o.z);
        const score = facing - Math.max(0, slope - 0.15) * 12;
        if (!best || score > best.score) best = { x, y, z, score, yaw: a };
        break;
      }
    }
    return best;
  }

  cacheNear(p) {
    return this.caches.find((c) => (!c.looted || (c.part && !c.partTaken)) && Math.hypot(c.x - p.x, c.z - p.z) < 2.2) || null;
  }

  // Returns what is found: the chest's supplies the first time, and the
  // boat part hidden under them (also for chests opened in older saves)
  loot(c) {
    const got = c.looted ? [] : [...c.items];
    c.looted = true;
    if (c.part && !c.partTaken) { c.partTaken = true; got.push([c.part, 1]); }
    c.lid.rotation.x = -1.2;
    c.lid.position.set(0, 0.5, 0.2);
    return got;
  }

  // The named island underfoot that hasn't been visited yet, if any
  arrived(p) {
    const o = this.terrain.isletAt(p.x, p.z);
    if (!o || this.visited.has(o.name) || this.terrain.heightAt(p.x, p.z) < WATER_LEVEL - 0.1) return null;
    this.visited.add(o.name);
    return o;
  }

  serialize() {
    return { visited: [...this.visited], looted: this.caches.filter((c) => c.looted).map((c) => c.name), parts: this.caches.filter((c) => c.partTaken).map((c) => c.name) };
  }

  restore(d) {
    if (!d) return;
    this.visited = new Set(d.visited || []);
    for (const c of this.caches) {
      if (d.looted?.includes(c.name) && !c.looted) { c.looted = true; c.lid.rotation.x = -1.2; c.lid.position.set(0, 0.5, 0.2); }
      if (d.parts?.includes(c.name)) c.partTaken = true;
    }
  }
}
