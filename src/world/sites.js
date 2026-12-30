// Construction sites: a structure is laid out where it will stand, then
// materials are brought to it and the work is done on the spot.
import * as THREE from 'three';
import { Shelter } from './shelter.js';
import { buildRaftMesh } from './raft.js';
import { buildSnare, buildRack, buildChest } from './camp.js';
import { buildBench, buildCabin } from './homestead.js';

// A translucent preview of a structure; every mesh shares one material so
// it can be tinted (valid / invalid placement) and faded in as it's built.
export function buildGhost(kind, textures) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x9adf7a, transparent: true, opacity: 0.4, depthWrite: false, roughness: 1 });
  let group;
  if (kind === 'shelter') {
    group = new Shelter(new THREE.Scene(), textures, 0, 0, 0, 0).group;
    group.removeFromParent();
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
  } else if (kind === 'raft') {
    group = buildRaftMesh(textures);
    group.position.y = 0.1;
    const holder = new THREE.Group();
    holder.add(group);
    group = holder;
  } else if (kind === 'snare' || kind === 'drying_rack' || kind === 'chest' || kind === 'workbench' || kind === 'cabin') {
    group = { snare: buildSnare, drying_rack: buildRack, chest: buildChest, workbench: buildBench, cabin: buildCabin }[kind]();
  } else {
    group = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0));
      s.position.set(Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62);
      s.scale.set(1, 0.7, 1);
      group.add(s);
    }
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 7));
      l.rotation.set(0, (i / 3) * Math.PI * 2, 1.1);
      l.position.y = 0.25;
      group.add(l);
    }
  }
  group.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
  group.userData.mat = mat;
  return group;
}

export class Site {
  constructor(scene, textures, recipe, x, y, z, yaw) {
    this.r = recipe;
    this.kind = recipe.out;
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.have = Object.fromEntries(Object.keys(recipe.cost).map((k) => [k, 0]));
    this.mesh = buildGhost(this.kind, textures);
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = yaw;
    this.mesh.userData.mat.color.set(0xd8c8a0);
    scene.add(this.mesh);
    this.scene = scene;
    this.refresh();
  }

  missing() {
    return Object.entries(this.r.cost).filter(([id, n]) => this.have[id] < n).map(([id, n]) => [id, n - this.have[id]]);
  }

  get complete() { return this.missing().length === 0; }

  get progress() {
    const total = Object.values(this.r.cost).reduce((a, b) => a + b, 0);
    return Object.values(this.have).reduce((a, b) => a + b, 0) / total;
  }

  refresh() { this.mesh.userData.mat.opacity = 0.2 + 0.55 * this.progress; }

  remove() { this.scene.remove(this.mesh); }
}
