// Items lying on the ground: dropped by the player, overflow when the
// inventory is full, or belongings left behind on death.
import * as THREE from 'three';
import { createItemMesh } from '../entities/tools.js';
import { ITEMS } from '../items.js';

const mats = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9, flatShading: true }),
  fiber: new THREE.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.9 }),
  hide: new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9, side: THREE.DoubleSide }),
  pack: new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 }),
  woven: new THREE.MeshStandardMaterial({ color: 0x9a8a50, roughness: 1 }),
  coat: new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 }),
};

function meshFor(id) {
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
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6), mats.wood, 0.05, 0, Math.PI / 2).position.z = (i - 1) * 0.09;
      return g;
    case 'stone':
      add(new THREE.DodecahedronGeometry(0.09, 0), mats.stone, 0.07);
      return g;
    case 'fiber':
      add(new THREE.CylinderGeometry(0.05, 0.06, 0.35, 6), mats.fiber, 0.05, 0, Math.PI / 2);
      return g;
    case 'hide':
      add(new THREE.BoxGeometry(0.7, 0.02, 0.5), mats.hide, 0.02);
      return g;
    case 'woven_pack':
    case 'hide_pack':
      add(new THREE.BoxGeometry(0.4, 0.5, 0.25), id === 'woven_pack' ? mats.woven : mats.pack, 0.25);
      return g;
    case 'fur_coat':
      add(new THREE.BoxGeometry(0.6, 0.08, 0.5), mats.coat, 0.04);
      return g;
    default: {
      const m = createItemMesh(id);
      // Tools are modelled upright in the hand: lay them down
      if (ITEMS[id].tool || id === 'splint' || id === 'waterskin') { m.rotation.z = Math.PI / 2; m.position.y = 0.05; }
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
