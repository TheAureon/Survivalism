// The long way home: Pell's unfinished boat on the landing beach. The parts
// he salvaged are hidden in the chests on the outer islands; the hull is
// built here in four stages, then provisioned and launched on a fair day.
import * as THREE from 'three';
import { WATER_LEVEL } from './terrain.js';

// Which island's chest holds which part
export const PART_ISLAND = {
  compass: 'Low Cay',
  sea_chart: 'Gull Rock',
  pitch: 'Pinewood Isle',
  sailcloth: 'Seal Skerry',
  oars: 'Driftwood Key',
};

export const STAGES = [
  { name: 'Lay the keel', cost: { wood: 10, cordage: 4 }, tools: ['axe'], time: 120,
    done: 'The keel is laid and the stem and sternpost stand. She is starting to look like a boat.' },
  { name: 'Rib and plank the hull', cost: { wood: 18, cordage: 6, pitch: 1 }, tools: ['axe'], time: 360,
    done: 'The hull is planked and the seams paid with pitch. She would float now.' },
  { name: 'Step the mast and rig the sail', cost: { wood: 4, cordage: 6, sailcloth: 1, oars: 1 }, tools: ['axe'], time: 180,
    done: 'Mast stepped, sail bent on, oars shipped. All she needs now is a crew with food and water.' },
  { name: 'Provision her for the crossing', cost: { food: 4, water: 6, sea_chart: 1, compass: 1 }, tools: [], time: 30,
    done: 'Food stowed, water aboard, chart and compass in the stern locker. She is ready for sea.' },
];

// Provision keys that are not single items
export const SPECIAL = {
  food: { name: 'dried food (jerky or dried fish)', ids: ['jerky', 'dried_fish'] },
  water: { name: 'portions of boiled water (in waterskins)' },
};

const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.9 });
const darkWood = new THREE.MeshStandardMaterial({ color: 0x5e4129, roughness: 0.9 });
const canvas = new THREE.MeshStandardMaterial({ color: 0xd9ccaa, roughness: 1, side: THREE.DoubleSide });
const rope = new THREE.MeshStandardMaterial({ color: 0x9a8255, roughness: 1 });

export class Voyage {
  constructor(scene, terrain, lore) {
    this.scene = scene;
    this.terrain = terrain;
    const L = lore;
    // Up the beach from the landing, on dry sand, bow to the sea
    // Walk along the beach from the landing and, at each step, up and down
    // the slope, for sand just above the tide line
    let x = L.landing.x, z = L.landing.z, best = Infinity;
    for (const side of [-1, 1]) {
      for (let a = 7; a <= 24; a += 1) {
        for (let d = -10; d <= 10; d += 0.5) {
          const px = L.landing.x + L.along.x * a * side + L.seaward.x * d;
          const pz = L.landing.z + L.along.z * a * side + L.seaward.z * d;
          const h = terrain.heightAt(px, pz);
          if (h < WATER_LEVEL + 0.35 || h > WATER_LEVEL + 1.1) continue;
          const score = Math.abs(a - 9) + (side > 0 ? 3 : 0) + Math.abs(h - WATER_LEVEL - 0.65) * 4;
          if (score < best) { best = score; x = px; z = pz; }
          break;
        }
      }
    }
    this.x = x; this.z = z; this.y = terrain.heightAt(x, z);
    this.yaw = Math.atan2(L.seaward.x, L.seaward.z);
    this.notePos = { x: x - L.along.x * 2.6 - L.seaward.x * 1.4, z: z - L.along.z * 2.6 - L.seaward.z * 1.4 };
    this.stage = 0;          // stages finished
    this.have = {};          // delivered toward the current stage
    this.launched = false;
    this.group = new THREE.Group();
    this.group.position.set(x, this.y, z);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);
    this.rebuild();
  }

  get current() { return STAGES[this.stage] || null; }
  get ready() { return this.stage >= STAGES.length; }

  missing() {
    const st = this.current;
    if (!st) return [];
    return Object.entries(st.cost).filter(([k, n]) => (this.have[k] || 0) < n).map(([k, n]) => [k, n - (this.have[k] || 0)]);
  }

  near(p, r = 4.2) { return Math.hypot(p.x - this.x, p.z - this.z) < r; }

  finishStage() {
    const st = this.current;
    this.stage++;
    this.have = {};
    this.rebuild();
    return st;
  }

  // The hull grows with each stage
  rebuild() {
    const g = this.group;
    while (g.children.length) g.remove(g.children[0]);
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const len = 5.6;
    // Building blocks: trestles under the keel, always there
    for (const z of [-1.6, 0, 1.6]) {
      add(new THREE.BoxGeometry(1.3, 0.12, 0.18), darkWood, 0, 0.32, z);
      for (const sx of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.1, 0.36, 0.1), darkWood, sx, 0.14, z, 0, 0, sx * 0.3);
    }
    // Stage 0: a rough keel timber, as Pell left it
    add(new THREE.BoxGeometry(0.16, 0.18, len * (this.stage >= 1 ? 1 : 0.7)), wood, 0, 0.47, this.stage >= 1 ? 0 : -0.6);
    if (this.stage === 0) {
      add(new THREE.BoxGeometry(0.14, 0.14, 1.5), wood, 0.7, 0.07, 1.6, 0, 0.3, 0);
      add(new THREE.BoxGeometry(0.14, 0.14, 1.8), wood, -0.8, 0.07, 1.2, 0, -0.2, 0);
      return;
    }
    // Stage 1: stem, sternpost and ribs
    add(new THREE.BoxGeometry(0.14, 1.3, 0.16), wood, 0, 1.0, len / 2 - 0.1, -0.35, 0, 0);
    add(new THREE.BoxGeometry(0.14, 1.1, 0.16), wood, 0, 0.92, -len / 2 + 0.05, 0.2, 0, 0);
    const ribs = 9;
    for (let i = 0; i < ribs; i++) {
      const t = i / (ribs - 1), z = (t - 0.5) * (len - 1.0);
      const w = 0.55 + Math.sin(t * Math.PI) * 0.55;
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.07, 0.95, 0.07), darkWood, s * w * 0.62, 0.85, z, 0, 0, s * -0.55);
    }
    if (this.stage >= 2) {
      // Planked hull: strakes either side, gunwales, thwarts
      for (let k = 0; k < 4; k++) {
        for (const s of [-1, 1]) {
          const pts = [];
          for (let i = 0; i <= 12; i++) {
            const t = i / 12, z = (t - 0.5) * (len - 0.3);
            const w = (0.18 + Math.sin(t * Math.PI) * (0.55 + k * 0.12)) * s;
            pts.push(new THREE.Vector3(w, 0.55 + k * 0.2 + Math.pow(Math.abs(t - 0.5) * 2, 2) * 0.25, z));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const geo = new THREE.TubeGeometry(curve, 24, 0.09, 4, false);
          const m = add(geo, k % 2 ? wood : darkWood, 0, 0, 0);
          m.scale.set(1, 0.9, 1);
        }
      }
      for (const z of [-1, 0.4, 1.5]) add(new THREE.BoxGeometry(1.6 - Math.abs(z) * 0.35, 0.06, 0.24), wood, 0, 1.08, z);
    }
    if (this.stage >= 3) {
      add(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 7), darkWood, 0, 2.95, 0.9);
      add(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), darkWood, 0, 2.2, 0.2, Math.PI / 2 - 0.05, 0, 0);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.6, 4, 4), canvas);
      const pos = sail.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / 1.9 + 0.5) * Math.PI) * 0.25);
      sail.geometry.computeVertexNormals();
      sail.position.set(0.05, 3.3, -0.05); sail.rotation.set(0, Math.PI / 2, 0);
      sail.castShadow = true;
      g.add(sail);
      add(new THREE.CylinderGeometry(0.008, 0.008, 4.6, 4), rope, 0, 2.6, 2.2, 0.55, 0, 0);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.04, 2.6), wood, s * 0.55, 1.15, -0.2, 0, s * 0.08, 0);
    }
    if (this.stage >= 4) {
      add(new THREE.BoxGeometry(0.5, 0.35, 0.4), darkWood, 0.25, 0.92, -1.4);
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 9), wood, -0.3, 0.95, -1.5);
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 9), wood, -0.3, 0.95, -1.05);
    }
  }

  serialize() { return { stage: this.stage, have: { ...this.have }, launched: this.launched }; }

  restore(d) {
    if (!d) return;
    this.stage = d.stage || 0;
    this.have = d.have || {};
    this.launched = !!d.launched;
    this.rebuild();
  }
}
