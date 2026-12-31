// Places worth walking to: ruins and old wreckage scattered over the main
// island, each with something left behind (salvaged iron, a rare tool, food)
// and a line of its story. They appear on the map once you have seen them.
import * as THREE from 'three';
import { WATER_LEVEL, HALF } from './terrain.js';
import { woodMaterial, propGeometry } from '../assets/assets.js';

// where: 'shore' (beach), 'high' (ridge above the trees), 'forest' (inland)
const SITES = [
  {
    id: 'wren', name: 'Wreck of the Wren', where: 'shore', build: 'hull',
    loot: [['iron', 4], ['cordage', 3], ['bandage', 2]],
    text: "The Wren's bones, half sunk in the sand. Marlow's ship. Her ironwork is still bolted into the keel.",
  },
  {
    id: 'tower', name: 'Old watchtower', where: 'high', build: 'tower',
    loot: [['iron', 2], ['arrow', 6], ['jerky', 2]],
    text: 'A ring of tumbled stone on the ridge. Someone kept watch over the sea from here, long before the Wren.',
  },
  {
    id: 'hut', name: "Trapper's hut", where: 'forest', build: 'hut',
    loot: [['iron', 2], ['iron_knife', 1], ['leather', 2]],
    text: 'A collapsed hut under the pines. A rusted trap hangs by the door, and a good knife lies wrapped in oilcloth.',
  },
  {
    id: 'stones', name: 'Standing stones', where: 'forest', build: 'stones',
    loot: [['iron', 1], ['fur_cap', 1], ['yarrow', 4]],
    text: 'Seven stones in a ring, older than any ship. Offerings are tucked into a hollow at the foot of the tallest.',
  },
  {
    id: 'boats', name: 'Boat graveyard', where: 'shore', build: 'boats',
    loot: [['iron', 3], ['waterskin', 1], ['dried_fish', 3]],
    text: 'Three small boats, dragged above the tide line and left to rot. Their nails and oarlocks are still good iron.',
  },
];

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export class Ruins {
  constructor(scene, terrain, veg, lore, seed = 311) {
    this.scene = scene;
    this.terrain = terrain;
    this.veg = veg;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.stone = new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: 1, flatShading: true });
    this.moss = new THREE.MeshStandardMaterial({ color: 0x5e6b45, roughness: 1, flatShading: true });
    this.timber = woodMaterial(0x9a8670, { repeat: [1, 3] });
    this.rot = woodMaterial(0x6f6050, { repeat: [1, 3] });
    this.list = [];
    const rand = rng(seed);
    const avoid = [lore.wreck, lore.camp, lore.summit, lore.landing].filter(Boolean);
    for (const s of SITES) {
      const p = this.findSpot(s.where, rand, avoid);
      if (!p) continue;
      avoid.push(p);
      const o = { ...s, x: p.x, z: p.z, y: terrain.heightAt(p.x, p.z), yaw: p.yaw, seen: false, looted: false };
      this.clear(o.x, o.z, 7);
      o.mesh = this.build(o, rand);
      o.cache = this.cacheSpot(o);
      this.list.push(o);
    }
  }

  clear(x, z, r) {
    for (const o of this.veg.query(x, z, r)) if (o.radius > 0 || o.kind === 'bush') this.veg.remove(o, 1e9);
  }

  findSpot(where, rand, avoid) {
    const T = this.terrain;
    for (let tries = 0; tries < 3000; tries++) {
      const x = (rand() * 2 - 1) * HALF * 0.55, z = (rand() * 2 - 1) * HALF * 0.55;
      if (T.isletAt(x, z)) continue;
      const y = T.heightAt(x, z), slope = T.slopeAt(x, z);
      // The mountain is crowded with the beacon route, so a ridge site may sit closer
      if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < (where === 'high' ? 70 : 120))) continue;
      let ok = false;
      if (where === 'shore') ok = y > WATER_LEVEL + 0.5 && y < 2.2 && slope < 0.25;
      else if (where === 'high') ok = y > 28 && y < 110 && slope < 0.42;
      else ok = y > 6 && y < 40 && slope < 0.22;
      if (!ok) continue;
      // The whole footprint must be fairly level, not just its middle
      let lo = y, hi = y;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, h = T.heightAt(x + Math.cos(a) * 6, z + Math.sin(a) * 6);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      if (hi - lo > (where === 'high' ? 3 : 1.8) || (where === 'shore' && lo < WATER_LEVEL)) continue;
      // Shore sites face the sea; others face downhill
      let yaw = rand() * Math.PI * 2;
      if (where === 'shore') {
        let best = 1e9;
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2, h = T.heightAt(x + Math.sin(ang) * 12, z + Math.cos(ang) * 12);
          if (h < best) { best = h; yaw = ang; }
        }
      }
      return { x, z, yaw };
    }
    return null;
  }

  // A real rock (Quaternius, CC0) sized to w metres across, stretched by yScale
  rock(parent, i, w, yScale, x, y, z, ry = 0, rx = 0, rz = 0) {
    const p = propGeometry(`rock${(i % 3) + 1}`, w, { yScale });
    if (!p) return this.add(parent, new THREE.BoxGeometry(w, w * 0.5 * yScale, w * 0.7), this.stone, x, y + w * 0.25 * yScale, z, rx, ry, rz);
    const m = new THREE.Mesh(p.geo, p.mats);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  add(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  build(o, rand) {
    const g = new THREE.Group();
    g.position.set(o.x, o.y, o.z);
    g.rotation.y = o.yaw;
    const T = this.terrain;
    const groundY = (lx, lz) => {
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
      return T.heightAt(o.x + lx * c + lz * s, o.z - lx * s + lz * c) - o.y;
    };
    if (o.build === 'tower') {
      // A broken ring of dressed stone, tallest on one side
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2, r = 3;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        const tall = Math.max(1, Math.round(Math.pow(Math.cos(a - 0.7) * 0.5 + 0.5, 2) * 11 + rand() * 1.5));
        for (let k = 0; k < tall; k++) {
          if (k > 2 && rand() < 0.08) break;
          this.rock(g, i + k, 1.15, 0.95, lx, groundY(lx, lz) + k * 0.46 - 0.05, lz, -a + (rand() - 0.5) * 0.4);
        }
      }
      for (let i = 0; i < 12; i++) {
        const lx = (rand() - 0.5) * 9, lz = (rand() - 0.5) * 9;
        this.rock(g, i, 0.9 + rand() * 0.5, 0.55, lx, groundY(lx, lz) - 0.1, lz, rand() * 6, rand() * 0.4, rand() * 0.4);
      }
    } else if (o.build === 'hull') {
      // A ship's skeleton half buried in the sand: a heavy keel, curved ribs
      // rising in pairs, a few planks still clinging to one side and the stump
      // of a mast
      const L = 18;
      this.add(g, new THREE.BoxGeometry(0.5, 0.5, L), this.rot, 0, groundY(0, 0) + 0.05, 0, 0.03, 0, 0.12);
      this.add(g, new THREE.BoxGeometry(0.4, 4.2, 0.5), this.rot, 0, groundY(0, L / 2) + 1.8, L / 2 + 0.6, -0.35, 0, 0.1);
      for (let i = 0; i < 11; i++) {
        const lz = -L / 2 + 1 + i * 1.6, t = 1 - Math.abs(i - 5) / 6;
        const broken = rand() < 0.25;
        for (const sx of [-1, 1]) {
          // Each rib: a low outward-leaning piece and an upper piece curving back in
          const lowH = 1.6 + t * 0.8, upH = broken && sx > 0 ? 0.5 : 1.6 + t * 0.9;
          const base = groundY(sx * 0.8, lz) - 0.1;
          this.add(g, new THREE.BoxGeometry(0.24, lowH, 0.28), this.rot, sx * (0.55 + lowH * 0.32), base + lowH * 0.45, lz, 0, 0, -sx * 0.72);
          const ox = sx * (0.55 + lowH * 0.64);
          this.add(g, new THREE.BoxGeometry(0.22, upH, 0.26), this.rot, ox + sx * upH * 0.12, base + lowH * 0.9 + upH * 0.48, lz, (rand() - 0.5) * 0.1, 0, -sx * 0.22);
        }
      }
      // Planking that survives on the windward side
      for (let k = 0; k < 4; k++) {
        const y = 0.5 + k * 0.42;
        const len = L * (0.75 - k * 0.12) - rand() * 2;
        this.add(g, new THREE.BoxGeometry(0.1, 0.36, len), k % 2 ? this.timber : this.rot, -(0.7 + y * 0.95), groundY(-1.4, 0) + y, -1 + (rand() - 0.5) * 2, 0, 0, 0.62 - k * 0.1);
      }
      this.add(g, new THREE.CylinderGeometry(0.22, 0.28, 3.2, 8), this.rot, 0.2, groundY(0, -2) + 1.4, -2, 0.12, 0, -0.2);
      // Loose timbers scattered on the sand
      for (let i = 0; i < 5; i++) {
        const lx = 3 + rand() * 3, lz = -6 + i * 3;
        this.add(g, new THREE.BoxGeometry(0.28, 0.12, 2.5 + rand() * 1.5), this.timber, lx, groundY(lx, lz) + 0.08, lz, 0, rand() * 1.2, 0);
      }
    } else if (o.build === 'hut') {
      // A small log hut gone to ruin: two walls still standing to shoulder
      // height, one half fallen, the front open, and the roof slumped in
      const W = 3.6, D = 3, R = 0.14;
      const logAt = (len, x, y, z, ry, mat, tilt = 0) => this.add(g, new THREE.CylinderGeometry(R * 0.95, R, len, 7), mat, x, y, z, Math.PI / 2, ry, tilt);
      for (let k = 0; k < 6; k++) {
        const y = R + k * R * 1.85;
        logAt(W + 0.3, 0, groundY(0, -D / 2) + y, -D / 2, Math.PI / 2, k % 2 ? this.timber : this.rot);
        logAt(D + 0.3, -W / 2, groundY(-W / 2, 0) + y + R * 0.9, 0, 0, k % 2 ? this.rot : this.timber);
        if (k < 3) logAt(D + 0.3 - k * 0.6, W / 2, groundY(W / 2, 0) + y + R * 0.9, -k * 0.3, 0, k % 2 ? this.rot : this.timber);
      }
      // The fallen half of the right wall, tumbled outward
      for (let k = 0; k < 3; k++) {
        const lx = W / 2 + 0.6 + k * 0.45, lz = 0.4 + (rand() - 0.5) * 0.8;
        logAt(D - 0.3, lx, groundY(lx, lz) + R, lz, (rand() - 0.5) * 0.5, this.rot);
      }
      // Slumped roof: planks resting from the back wall down to the floor
      for (let k = 0; k < 9; k++) {
        const lx = -W / 2 + 0.3 + k * 0.38;
        this.add(g, new THREE.BoxGeometry(0.34, 0.05, D + 0.4), k % 2 ? this.timber : this.rot, lx, groundY(lx, 0) + 0.75 - k * 0.05, 0.2, -0.38 + (rand() - 0.5) * 0.08, 0, (rand() - 0.5) * 0.12);
      }
      this.add(g, new THREE.BoxGeometry(W - 0.4, 0.05, D - 0.4), this.moss, 0, groundY(0, 0) + 0.02, 0);
      // A rusted trap hanging by the doorway
      const post = this.add(g, new THREE.CylinderGeometry(0.08, 0.1, 2, 6), this.rot, W / 2 + 0.2, groundY(W / 2, D / 2) + 1, D / 2 + 0.3);
      const trap = this.add(g, new THREE.TorusGeometry(0.18, 0.02, 4, 12), new THREE.MeshStandardMaterial({ color: 0x5a3f2c, roughness: 0.8, metalness: 0.4 }), W / 2 + 0.2, groundY(W / 2, D / 2) + 1.3, D / 2 + 0.45);
    } else if (o.build === 'stones') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, r = 4.5;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r, h = i === 0 ? 3.4 : 1.8 + rand() * 1.2;
        this.rock(g, i, 1.05, h * 2.3, lx, groundY(lx, lz) - 0.2, lz, -a, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.12);
      }
      this.rock(g, 1, 2.4, 0.2, 0, groundY(0, 0) - 0.05, 0);
    } else if (o.build === 'boats') {
      // Small rowing boats dragged up the beach: one upright, one on its side,
      // one upside down, all gone grey and open at the seams
      const hullGeo = (() => {
        const shape = new THREE.Shape();
        shape.moveTo(-0.75, 0.55); shape.quadraticCurveTo(-0.75, 0, 0, -0.05); shape.quadraticCurveTo(0.75, 0, 0.75, 0.55);
        shape.lineTo(0.66, 0.55); shape.quadraticCurveTo(0.66, 0.07, 0, 0.04); shape.quadraticCurveTo(-0.66, 0.07, -0.66, 0.55); shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.6, bevelEnabled: false, curveSegments: 6 });
        geo.translate(0, 0, -1.8);
        // Pinch the ends to a bow and a narrower stern
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const z = pos.getZ(i), f = z > 0 ? 1 - Math.pow(z / 1.8, 2) * 0.92 : 1 - Math.pow(-z / 1.8, 2) * 0.45;
          pos.setX(i, pos.getX(i) * Math.max(0.08, f));
          pos.setY(i, pos.getY(i) + (z > 0 ? Math.pow(z / 1.8, 2) * 0.25 : 0));
        }
        geo.computeVertexNormals();
        return geo;
      })();
      const poses = [[0, 0.2], [Math.PI / 2 - 0.25, 0.55], [Math.PI, 0.6]];
      for (let b = 0; b < 3; b++) {
        const lx = (b - 1) * 3.4, lz = (rand() - 0.5) * 2.5;
        const boat = new THREE.Group();
        boat.position.set(lx, groundY(lx, lz) + poses[b][1] - 0.1, lz);
        boat.rotation.set(0, (rand() - 0.5) * 0.7, poses[b][0]);
        this.add(boat, hullGeo, b === 1 ? this.timber : this.rot, 0, 0, 0);
        this.add(boat, new THREE.BoxGeometry(1.3, 0.06, 0.28), this.timber, 0, 0.42, 0.3);
        this.add(boat, new THREE.BoxGeometry(1.2, 0.06, 0.28), this.timber, 0, 0.42, -0.9);
        g.add(boat);
      }
      this.add(g, new THREE.BoxGeometry(0.08, 0.05, 2.4), this.timber, 1.6, groundY(1.6, 2) + 0.05, 2, 0, 0.6, 0);
    }
    this.group.add(g);
    return g;
  }

  // Where the cache sits, in world space: the middle of the site
  cacheSpot(o) {
    return { x: o.x, z: o.z };
  }

  // Marks sites you have come within sight of; returns newly seen ones
  update(p) {
    const fresh = [];
    for (const o of this.list) {
      if (!o.seen && Math.hypot(o.x - p.x, o.z - p.z) < 45) { o.seen = true; fresh.push(o); }
    }
    return fresh;
  }

  near(p, r = 4.5) {
    return this.list.find((o) => !o.looted && Math.hypot(o.x - p.x, o.z - p.z) < r) || null;
  }

  loot(o) {
    o.looted = true;
    return o.loot;
  }

  serialize() {
    return this.list.map((o) => ({ id: o.id, seen: o.seen, looted: o.looted }));
  }

  restore(d) {
    for (const s of d || []) {
      const o = this.list.find((x) => x.id === s.id);
      if (o) { o.seen = !!s.seen; o.looted = !!s.looted; }
    }
  }
}
