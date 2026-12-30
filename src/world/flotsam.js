// Flotsam: every dawn the tide leaves a bundle somewhere on the main
// island's shore. What is inside is rolled when it lands, from common
// driftwood and rope up to a rare sealed ship's tin. A daily task streak
// makes the better finds more likely. Each bundle carries a glint you can
// see from a long way off, and it is marked on the map.
import * as THREE from 'three';
import { WATER_LEVEL, HALF } from './terrain.js';

export const TIERS = {
  common: { name: 'Driftwood bundle', color: 0xd9c48c },
  uncommon: { name: 'Lashed bundle', color: 0x9fdc7a },
  rare: { name: 'Sea chest', color: 0x6cc4ff },
  treasure: { name: "Ship's tin", color: 0xffc040 },
  supply: { name: 'Supply barrel', color: 0xff8a4a },
};

// [id, min, max]; a bundle takes `picks` entries from its tier and one
// from each tier below
const LOOT = {
  common: { picks: 2, items: [['wood', 2, 4], ['cordage', 2, 4], ['fiber', 6, 10], ['stone', 2, 3], ['berries', 4, 8]] },
  uncommon: { picks: 1, items: [['bandage', 1, 2], ['flake', 1, 1], ['leather', 1, 1], ['yarrow', 2, 4], ['jerky', 1, 2], ['arrow', 2, 4], ['mint', 2, 3]] },
  rare: { picks: 1, items: [['knife', 1, 1], ['waterskin', 1, 1], ['torch', 1, 1], ['dried_fish', 2, 2], ['bow_drill', 1, 1], ['splint', 1, 1]] },
  treasure: { picks: 2, items: [['fur_cap', 1, 1], ['bow', 1, 1], ['hide_pack', 1, 1], ['jerky', 4, 4], ['bandage', 4, 4]] },
};
const ORDER = ['common', 'uncommon', 'rare', 'treasure'];
const MAX_ON_SHORE = 4;

export function rollTier(luck = 0, rand = Math.random) {
  // luck 0..1 (from the task streak) shifts weight up the table
  const r = rand();
  const treasure = 0.025 + 0.05 * luck, rare = 0.11 + 0.12 * luck, uncommon = 0.3 + 0.1 * luck;
  if (r < treasure) return 'treasure';
  if (r < treasure + rare) return 'rare';
  if (r < treasure + rare + uncommon) return 'uncommon';
  return 'common';
}

export function rollLoot(tier, rand = Math.random) {
  const out = new Map();
  const add = (id, n) => out.set(id, (out.get(id) || 0) + n);
  for (const t of ORDER.slice(0, ORDER.indexOf(tier) + 1)) {
    const pool = [...LOOT[t].items];
    const picks = t === tier ? LOOT[t].picks : 1;
    for (let i = 0; i < picks && pool.length; i++) {
      const [id, a, b] = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      add(id, a + Math.floor(rand() * (b - a + 1)));
    }
  }
  return [...out];
}

export class Flotsam {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.list = [];
    this.t = 0;
    this.wood = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.95 });
    this.rope = new THREE.MeshStandardMaterial({ color: 0xc8b27a, roughness: 1 });
    this.glintGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.beamGeo = new THREE.CylinderGeometry(0.06, 0.3, 8, 8, 1, true).translate(0, 4, 0);
  }

  // A dry, flat spot of beach on the main island (not an outer islet)
  shoreSpot(rand = Math.random) {
    const T = this.terrain;
    for (let tries = 0; tries < 40; tries++) {
      const a = rand() * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      for (let d = HALF * 0.85; d > 20; d -= 2) {
        const x = dx * d, z = dz * d;
        const y = T.heightAt(x, z);
        if (y < WATER_LEVEL + 0.5) continue;
        // First dry ground coming in from the sea: use it if it is beach
        if (y < 2.4 && T.slopeAt(x, z) < 0.35 && !T.isletAt(x, z) &&
          !this.list.some((o) => Math.hypot(o.x - x, o.z - z) < 30)) return { x, y, z, yaw: a };
        break;
      }
    }
    return null;
  }

  // The tide brings something in; returns the new bundle, or null
  spawn(luck = 0, { tier = null, rand = Math.random } = {}) {
    const s = this.shoreSpot(rand);
    if (!s) return null;
    tier ??= rollTier(luck, rand);
    const o = this.place({ ...s, tier, items: rollLoot(tier, rand) });
    while (this.list.length > MAX_ON_SHORE) this.remove(this.list[0]);
    return o;
  }

  place(d) {
    const g = new THREE.Group();
    const big = d.tier === 'rare' || d.tier === 'treasure' || d.tier === 'supply';
    if (big) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.5), this.wood);
      box.position.y = 0.2;
      g.add(box);
      for (const x of [-0.28, 0.28]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.47, 0.52), this.rope);
        b.position.set(x, 0.2, 0);
        g.add(b);
      }
    } else {
      // A few lashed drift logs
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.1, 6), this.wood);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.1 + (i === 2 ? 0.15 : 0), (i - 1) * 0.17 * (i === 2 ? 0 : 1));
        g.add(log);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 4, 10), this.rope);
      band.rotation.y = Math.PI / 2;
      band.position.y = 0.17;
      g.add(band);
    }
    g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    const col = TIERS[d.tier].color;
    const glint = new THREE.Mesh(this.glintGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
    glint.position.y = 1.4;
    g.add(glint);
    // A faint shaft of light so the find can be spotted down the beach
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    beam.position.y = 0.2;
    g.add(beam);
    g.position.set(d.x, d.y, d.z);
    g.rotation.set(0.06, d.yaw, -0.05);
    this.scene.add(g);
    const o = { x: d.x, y: d.y, z: d.z, yaw: d.yaw, tier: d.tier, items: d.items, mesh: g, glint, beam, phase: Math.random() * 6 };
    this.list.push(o);
    return o;
  }

  near(p, r = 2.2) {
    return this.list.find((o) => Math.hypot(o.x - p.x, o.z - p.z) < r) || null;
  }

  remove(o) {
    o.mesh.removeFromParent();
    o.glint.material.dispose();
    o.beam.material.dispose();
    this.list = this.list.filter((x) => x !== o);
  }

  // Opens a bundle: returns its contents and takes it off the beach
  open(o) {
    this.remove(o);
    return o.items;
  }

  // Bob and spin the glints; they grow with distance so they read from afar
  update(dt, camPos) {
    this.t += dt;
    for (const o of this.list) {
      const d = Math.hypot(o.x - camPos.x, o.z - camPos.z);
      const s = Math.min(5, Math.max(1, d / 18));
      const pulse = 0.85 + Math.sin(this.t * 3 + o.phase) * 0.15;
      o.glint.scale.setScalar(s * pulse);
      o.glint.position.y = 1.3 + Math.sin(this.t * 1.6 + o.phase) * 0.12 + (s - 1) * 0.25;
      o.glint.rotation.y = this.t * 1.8;
      o.glint.material.opacity = d < 3 ? 0.35 : 0.9;
      o.beam.scale.set(s * 0.8, 1, s * 0.8);
      o.beam.material.opacity = (d < 6 ? 0.08 : 0.4) * (0.75 + Math.sin(this.t * 2 + o.phase) * 0.25);
    }
  }

  serialize() {
    return this.list.map((o) => ({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, tier: o.tier, items: o.items }));
  }

  restore(d) {
    for (const o of [...this.list]) this.remove(o);
    for (const o of d || []) if (TIERS[o.tier]) this.place(o);
  }
}
