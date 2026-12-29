// Small camp structures: snares that catch rabbits while you are away,
// a drying rack that turns raw meat and fish into food that keeps, and a
// storage chest.
import * as THREE from 'three';
import { chestModel } from '../assets/assets.js';
import { Container, serializeItem, restoreItem } from '../items.js';

const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b2c, roughness: 0.9, flatShading: true });
const darkWood = new THREE.MeshStandardMaterial({ color: 0x4f3520, roughness: 0.95, flatShading: true });
const cord = new THREE.MeshStandardMaterial({ color: 0x9a8a55, roughness: 1 });
const fur = new THREE.MeshStandardMaterial({ color: 0x8f7a62, roughness: 1 });
const meatMat = new THREE.MeshStandardMaterial({ color: 0xa8423a, roughness: 0.6 });
const driedMat = new THREE.MeshStandardMaterial({ color: 0x5e2f1a, roughness: 0.9 });
const fishMat = new THREE.MeshStandardMaterial({ color: 0x8ea4aa, roughness: 0.5, flatShading: true });
const driedFishMat = new THREE.MeshStandardMaterial({ color: 0x9c7446, roughness: 0.9, flatShading: true });

function m(geo, mat) {
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function pole(len, r, mat = wood) { return m(new THREE.CylinderGeometry(r * 0.85, r, len, 6), mat); }

export function buildSnare() {
  const g = new THREE.Group();
  // A bent sapling springing up, with a noose hanging over the trail
  const stake = pole(0.5, 0.025);
  stake.position.set(-0.25, 0.22, 0);
  const spring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.018, 5, 10, Math.PI * 0.55), wood);
  spring.castShadow = true;
  spring.rotation.set(0, 0, Math.PI * 0.2);
  spring.position.set(-0.55, 0.05, 0);
  const line = m(new THREE.CylinderGeometry(0.005, 0.005, 0.35, 4), cord);
  line.position.set(0.02, 0.28, 0);
  const noose = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 4, 12), cord);
  noose.position.set(0.02, 0.1, 0);
  noose.rotation.y = Math.PI / 2;
  const trigger = pole(0.18, 0.012, darkWood);
  trigger.rotation.z = Math.PI / 2;
  trigger.position.set(-0.1, 0.12, 0);
  g.add(stake, spring, line, noose, trigger);
  g.userData.noose = noose;
  return g;
}

export function buildRack() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const leg = pole(1.5, 0.035);
      leg.position.set(s * 0.75, 0.7, t * 0.2);
      leg.rotation.z = s * 0.06;
      leg.rotation.x = t * 0.18;
      g.add(leg);
    }
  }
  for (const y of [1.3, 0.95]) {
    const bar = pole(1.7, 0.03);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = y;
    g.add(bar);
  }
  // Lashings at the corners
  for (const s of [-1, 1]) {
    const lash = m(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), cord);
    lash.rotation.z = Math.PI / 2;
    lash.position.set(s * 0.72, 1.3, 0);
    g.add(lash);
  }
  return g;
}

export function buildChest() {
  const model = chestModel();
  if (model) return model;
  const g = new THREE.Group();
  const W = 0.9, D = 0.55, H = 0.5;
  // Plank sides
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      const p = m(new THREE.BoxGeometry(W, H / 3 - 0.01, 0.04), i % 2 ? darkWood : wood);
      p.position.set(0, (i + 0.5) * (H / 3), s * D / 2);
      g.add(p);
    }
  }
  for (const s of [-1, 1]) {
    const end = m(new THREE.BoxGeometry(0.04, H, D), wood);
    end.position.set(s * W / 2, H / 2, 0);
    g.add(end);
  }
  const floor = m(new THREE.BoxGeometry(W, 0.04, D), darkWood);
  floor.position.y = 0.02;
  g.add(floor);
  const lid = new THREE.Group();
  lid.position.set(0, H, -D / 2);
  for (let i = 0; i < 4; i++) {
    const p = m(new THREE.BoxGeometry(W + 0.06, 0.05, D / 4 - 0.01), i % 2 ? darkWood : wood);
    p.position.set(0, 0.025, (i + 0.5) * (D / 4));
    lid.add(p);
  }
  g.add(lid);
  // Cord bands round the box
  for (const x of [-0.28, 0.28]) {
    const band = m(new THREE.BoxGeometry(0.04, H + 0.02, D + 0.04), cord);
    band.position.set(x, H / 2, 0);
    g.add(band);
  }
  g.userData.lid = lid;
  return g;
}

// Hours a rabbit takes, on average, to blunder into a set snare
const SNARE_RATE = 1 / 9;

export class Snare {
  constructor(scene, x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.state = 'set';   // set | caught | sprung
    this.caughtHours = 0; // how long the catch has hung there
    this.group = buildSnare();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.catchMesh = new THREE.Group();
    const body = m(new THREE.CapsuleGeometry(0.11, 0.2, 4, 8), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.11;
    const ear = m(new THREE.CapsuleGeometry(0.025, 0.12, 3, 5), fur);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(0.25, 0.14, 0);
    this.catchMesh.add(body, ear);
    this.catchMesh.visible = false;
    this.group.add(this.catchMesh);
    scene.add(this.group);
    this.scene = scene;
    this.refresh();
  }

  // gh: game hours passed. Rabbits avoid a snare with a person standing by it.
  update(gh, playerDist, dawnDusk) {
    if (this.state === 'caught') this.caughtHours += gh;
    if (this.state !== 'set' || playerDist < 18) return false;
    const rate = SNARE_RATE * (dawnDusk ? 2 : 1);
    if (Math.random() < 1 - Math.exp(-rate * gh)) {
      this.state = 'caught';
      this.caughtHours = 0;
      this.refresh();
      return true;
    }
    return false;
  }

  refresh() {
    this.catchMesh.visible = this.state === 'caught';
    this.group.userData.noose.visible = this.state === 'set';
  }

  serialize() { return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, state: this.state, caughtHours: this.caughtHours }; }
  remove() { this.scene.remove(this.group); }
}

// Raw meat and fish hang on the rack and dry over about half a day (a third
// of that over a fire). Rain soaks them and sets the drying back.
export const DRY_HOURS = 12;
export const RACK_SLOTS = 6;

export class DryingRack {
  constructor(scene, x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.hanging = []; // { food: 'meat' | 'fish', t: hours dried, born: hours since it went up }
    this.group = buildRack();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    scene.add(this.group);
    this.scene = scene;
    this.strips = [];
  }

  add(food) {
    if (this.hanging.length >= RACK_SLOTS) return false;
    this.hanging.push({ food, t: 0, age: 0 });
    this.refresh();
    return true;
  }

  // Returns the names of anything that rotted on the rack
  update(gh, { raining, nearFire }) {
    const rotted = [];
    for (const h of this.hanging) {
      if (h.t >= DRY_HOURS) continue;
      h.age += gh;
      if (raining && !nearFire) h.t = Math.max(0, h.t - gh * 0.5);
      else h.t = Math.min(DRY_HOURS, h.t + gh * (nearFire ? 3 : 1));
      // Left wet too long it rots before it dries
      if (h.age > 30 && h.t < DRY_HOURS) h.rotten = true;
    }
    for (const h of this.hanging.filter((o) => o.rotten)) rotted.push(h.food);
    if (rotted.length) {
      this.hanging = this.hanging.filter((o) => !o.rotten);
      this.refresh();
    }
    return rotted;
  }

  get ready() { return this.hanging.filter((h) => h.t >= DRY_HOURS); }
  get progress() {
    const wet = this.hanging.filter((h) => h.t < DRY_HOURS);
    return wet.length ? Math.min(...wet.map((h) => h.t / DRY_HOURS)) : 1;
  }

  takeReady() {
    const out = this.ready.map((h) => h.food);
    this.hanging = this.hanging.filter((h) => h.t < DRY_HOURS);
    this.refresh();
    return out;
  }

  refresh() {
    for (const s of this.strips) s.removeFromParent();
    this.strips = [];
    this.hanging.forEach((h, i) => {
      const dry = h.t >= DRY_HOURS;
      const fish = h.food === 'fish';
      const s = m(fish ? new THREE.SphereGeometry(0.07, 6, 4) : new THREE.BoxGeometry(0.08, 0.3, 0.025),
        fish ? (dry ? driedFishMat : fishMat) : (dry ? driedMat : meatMat));
      if (fish) s.scale.set(0.5, 2.2, 1);
      s.position.set(-0.6 + i * 0.24, 1.12, 0);
      const tie = m(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 3), cord);
      tie.position.set(-0.6 + i * 0.24, 1.26, 0);
      this.group.add(s, tie);
      this.strips.push(s, tie);
    });
  }

  serialize() { return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, hanging: this.hanging.map((h) => ({ ...h })) }; }
  remove() { this.scene.remove(this.group); }
}

export class Chest {
  constructor(scene, x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.grid = new Container('Storage Chest', 6, 5);
    this.group = buildChest();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    scene.add(this.group);
    this.scene = scene;
    this.openness = 0;
    this.isOpen = false;
  }

  animate(dt) {
    this.openness += ((this.isOpen ? 1 : 0) - this.openness) * Math.min(1, dt * 6);
    this.group.userData.lid.rotation.x = -this.openness * 1.5;
  }

  serialize() {
    return {
      x: this.x, y: this.y, z: this.z, yaw: this.yaw,
      items: this.grid.slots.map((p) => ({ item: serializeItem(p.item), x: p.x, y: p.y, rot: p.rot })),
    };
  }

  restoreItems(list) {
    this.grid.slots = [];
    for (const p of list || []) { const it = restoreItem(p.item); if (it) this.grid.place(it, p.x, p.y, p.rot); }
  }

  remove() { this.scene.remove(this.group); }
}
