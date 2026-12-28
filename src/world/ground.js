// Items lying on the ground: dropped by the player, overflow when the
// inventory is full, or belongings left behind on death.
import * as THREE from 'three';
import { createItemMesh } from '../entities/tools.js';
import { branch, knapped, stoneMat } from '../entities/craft.js';
import { ITEMS } from '../items.js';

const mats = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9, flatShading: true }),
  fiber: new THREE.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.9 }),
  hide: new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9, side: THREE.DoubleSide }),
  pack: new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 }),
  woven: new THREE.MeshStandardMaterial({ color: 0x9a8a50, roughness: 1 }),
  coat: new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 }),
  leather: new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.85, side: THREE.DoubleSide }),
};

export function meshFor(id) {
  const g = new THREE.Group();
  const add = (geo, mat, y = 0, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  switch (id) {
    case 'wood':
      for (let i = 0; i < 3; i++) {
        const br = branch(0.9, 0.045, 0.03, { bend: 0.07, twig: i !== 1 });
        br.rotation.set(0, (i - 1) * 0.25, Math.PI / 2);
        br.position.set(0.45, 0.04 + (i === 1 ? 0.05 : 0), (i - 1) * 0.08);
        g.add(br);
      }
      return g;
    case 'stone': {
      const m = knapped(0.09, 1.15, 0.75, 1, stoneMat, 0);
      m.position.y = 0.05;
      g.add(m);
      return g;
    }
    case 'fiber': {
      const fm = createItemMesh('fiber');
      fm.rotation.z = Math.PI / 2;
      fm.position.set(0.12, 0.03, 0);
      g.add(fm);
      return g;
    }
    case 'hide': {
      // An irregular pelt with leg flaps
      add(new THREE.CircleGeometry(0.3, 9), mats.hide, 0.02, -Math.PI / 2).scale.set(1.2, 0.85, 1);
      for (const [x, z] of [[-0.3, -0.22], [0.3, -0.22], [-0.28, 0.22], [0.28, 0.22]]) {
        add(new THREE.BoxGeometry(0.16, 0.012, 0.08), mats.hide, 0.018).position.set(x, 0.018, z);
      }
      return g;
    }
    case 'leather': {
      // Folded, dried hide: stiff and pale
      add(new THREE.BoxGeometry(0.5, 0.03, 0.38), mats.leather, 0.015).rotation.y = 0.05;
      add(new THREE.BoxGeometry(0.46, 0.03, 0.34), mats.leather, 0.045).rotation.y = -0.08;
      return g;
    }
    case 'woven_pack': {
      add(new THREE.CylinderGeometry(0.2, 0.15, 0.45, 10, 1, true), mats.woven, 0.22);
      add(new THREE.CircleGeometry(0.15, 10), mats.woven, 0.005, -Math.PI / 2);
      for (const x of [-0.08, 0.08]) add(new THREE.TorusGeometry(0.14, 0.012, 4, 10, Math.PI), mats.wood, 0.3, 0, Math.PI / 2).position.set(x, 0.3, 0.17);
      return g;
    }
    case 'hide_pack': {
      add(new THREE.BoxGeometry(0.38, 0.48, 0.22), mats.pack, 0.24);
      add(new THREE.BoxGeometry(0.4, 0.04, 0.24), mats.hide, 0.49);
      add(new THREE.BoxGeometry(0.4, 0.2, 0.02), mats.hide, 0.4).position.set(0, 0.4, 0.12);
      add(new THREE.BoxGeometry(0.26, 0.14, 0.06), mats.hide, 0.16).position.set(0, 0.16, 0.13);
      for (const x of [-0.1, 0.1]) add(new THREE.BoxGeometry(0.04, 0.42, 0.02), mats.wood, 0.25).position.set(x, 0.25, -0.12);
      return g;
    }
    case 'fur_coat': {
      // Laid out flat: body, sleeves and a collar
      add(new THREE.BoxGeometry(0.44, 0.06, 0.6), mats.coat, 0.03);
      for (const s of [-1, 1]) {
        const sl = add(new THREE.BoxGeometry(0.42, 0.05, 0.14), mats.coat, 0.03);
        sl.position.set(s * 0.37, 0.03, -0.14);
        sl.rotation.y = s * 0.35;
      }
      add(new THREE.BoxGeometry(0.3, 0.08, 0.08), mats.hide, 0.05).position.set(0, 0.05, -0.29);
      add(new THREE.BoxGeometry(0.02, 0.065, 0.5), mats.hide, 0.035).position.set(0, 0.035, 0.04);
      return g;
    }
    case 'shelter': {
      // A bundle of poles with leafy boughs tied on
      for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.035, 0.045, 1.6, 6), mats.wood, 0.05, Math.PI / 2).position.set((i - 1.5) * 0.09, 0.05 + (i % 2) * 0.04, 0);
      for (let i = 0; i < 3; i++) {
        const b = add(new THREE.ConeGeometry(0.16, 0.7, 6), mats.fiber, 0.14, Math.PI / 2);
        b.position.set((i - 1) * 0.12, 0.14, (i - 1) * 0.3);
        b.scale.set(1, 1, 0.4);
      }
      return g;
    }
    default: {
      const m = createItemMesh(id);
      // Tools are modelled upright in the hand: lay them down
      if (ITEMS[id].tool || id === 'splint' || id === 'waterskin') { m.rotation.x = Math.PI / 2; m.position.y = 0.05; }
      m.traverse((o) => { if (o.isLight) o.visible = false; });
      g.add(m);
      return g;
    }
  }
}

export class GroundItems {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.list = []; // { item, mesh, x, y, z }
  }

  drop(item, x, z, spread = 0.5) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
    x += Math.cos(a) * r;
    z += Math.sin(a) * r;
    const y = this.terrain.heightAt(x, z);
    const mesh = meshFor(item.id);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    const g = { item, mesh, x, y, z };
    this.list.push(g);
    return g;
  }

  take(g) {
    this.scene.remove(g.mesh);
    this.list = this.list.filter((o) => o !== g);
  }

  near(x, z, r) {
    return this.list.filter((g) => Math.hypot(g.x - x, g.z - z) < r)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }

  // The ground item closest to the view ray
  pick(origin, dir, reach) {
    let best = null, bestD = 0.45;
    for (const g of this.list) {
      const cx = g.x - origin.x, cy = g.y + 0.08 - origin.y, cz = g.z - origin.z;
      const t = cx * dir.x + cy * dir.y + cz * dir.z;
      if (t < 0 || t > reach) continue;
      const d = Math.sqrt(Math.max(0, cx * cx + cy * cy + cz * cz - t * t));
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  }
}
