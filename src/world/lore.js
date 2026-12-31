// Story: the wreck you wash up beside, the camp and journal pages of the
// castaway who came before you, and the old beacon on the summit.
import * as THREE from 'three';
import { WATER_LEVEL, HALF } from './terrain.js';
import { TEXTURES } from '../assets/assets.js';

const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function compass(dx, dz) {
  // -z is north in world space
  const a = Math.atan2(dx, -dz);
  return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

export const PAGES = [
  {
    id: 'log',
    title: 'Ship’s log of the Calloway',
    from: 'Found in the wreck, water-stained',
    text: (w) => [
      '14th. Wind backing north-west and rising. Glass falling fast. Holding for Port Arden with a full hold.',
      '15th. Lost the foretopmast in the middle watch. Driven well south of the charted passage. No sights for two days.',
      `16th. Lookout reports a light on high ground to the ${w.summitDir}, there and gone. There is no land on the chart here. I have told him so twice.`,
      'The rest of the page has run to nothing.',
    ],
  },
  {
    id: 'camp',
    title: 'Marlow’s journal: the camp',
    from: 'Found at an abandoned camp',
    text: () => [
      'If you are reading this, you are the second.',
      'The survey ship Wren struck the reef on the ninth of October. Four of us reached the beach: Captain Ruiz, Tobias the cook, the boy Pell, and I, Elena Marlow, who came aboard to catalogue plants and has instead learned which ones can be eaten.',
      'I built this lean-to on the third day. The fire ring is sound. Use them, and whatever else I leave.',
      'I have marked my walks with stacked stones. Follow them uphill.',
    ],
  },
  {
    id: 'water',
    title: 'Marlow’s journal: water',
    from: 'Found under a cairn',
    text: () => [
      'Pell drank from the lake in the first week and was three days on his back with the flux. We boiled everything after that.',
      'A skin of cured hide holds water well enough. Raw hide only rots.',
      'Ruiz says the sea will bring a ship to us. Ruiz says a great many things.',
    ],
  },
  {
    id: 'wolves',
    title: 'Marlow’s journal: wolves',
    from: 'Found under a cairn',
    text: () => [
      'We lost Ruiz to the wolves in the first snow.',
      'They do not rush you. They circle, and wait, and come when you turn away. Face them. Keep something sharp pointed at them and let them run onto it.',
      'They will not come close to a good fire.',
    ],
  },
  {
    id: 'cold',
    title: 'Marlow’s journal: the cold',
    from: 'Found under a cairn',
    text: () => [
      'Tobias died two steps from a fire that had gone out in the rain. He was soaked through and too tired to make another.',
      'It was not the cold that killed him so much as being wet in it.',
      'Keep dry. Keep your wood under cover. Rest before you are exhausted, not after.',
    ],
  },
  {
    id: 'boat',
    title: 'Pell’s plan',
    from: 'Found beside a keel on the beach, in Marlow’s hand',
    text: () => [
      'Pell will not wait for a ship. He has laid a keel here on the beach and says he will sail us home himself, north-east to Port Arden.',
      'He has been out on his raft to the little islands, hiding what we saved from the Wren where the tide cannot take it: the compass on Low Cay, the chart on Gull Rock, pitch on Pinewood Isle, the sail on Seal Skerry, the oars on Driftwood Key.',
      'Keel, ribs and planks, then the mast and sail, then food and boiled water for the crossing. Dried meat keeps; nothing else will.',
      'He went out for the last of it in the autumn gales and did not come back. If you have more luck than Pell, finish his boat.',
    ],
  },
  {
    id: 'beacon',
    title: 'Marlow’s last page',
    from: 'Found at the summit',
    text: () => [
      'There were people here long before the Wren. They built this ring on the summit, and the stones are black from fires far bigger than any I can make. It is a beacon.',
      'On clear nights I have watched ships’ lights pass far out, too far to see a cooking fire. This would be seen.',
      'It takes sixteen loads of wood and a dry night. I have carried it up twice. The rain took it both times, and now Pell is gone too, and I am tired.',
      'If you are the second, finish it. Light it after dark and keep it burning.',
    ],
  },
];

export const BEACON_WOOD = 16;

// Sea-bleached timber, flat-shaded like the rest of the world
// Weathered plank grain, drawn once
function grainTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#b8a587';
  g.fillRect(0, 0, 128, 512);
  let r = 7;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 128, w = 0.6 + rnd() * 1.8;
    g.strokeStyle = `rgba(70,52,34,${0.12 + rnd() * 0.3})`;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 3, y);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = rnd() * 128, y = rnd() * 512;
    g.fillStyle = 'rgba(60,42,26,0.55)';
    g.beginPath(); g.ellipse(x, y, 4, 9, 0, 0, Math.PI * 2); g.fill();
  }
  // Grey sun-bleached patches
  for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(200,198,190,${rnd() * 0.14})`; g.fillRect(rnd() * 128, rnd() * 512, 30 + rnd() * 60, 40 + rnd() * 120); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const grain = grainTexture();
const wreckWood = new THREE.MeshStandardMaterial({ color: 0x8a7966, map: grain, roughness: 0.95 });
const paleWood = new THREE.MeshStandardMaterial({ color: 0xd9ccb4, map: grain, roughness: 0.9 });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x4a3d34, roughness: 0.6, metalness: 0.5 });
const cairnStone = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.95, flatShading: true });
const darkStone = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 1, flatShading: true });
const paperMat = new THREE.MeshStandardMaterial({ color: 0xd9cba4, roughness: 0.85, side: THREE.DoubleSide });
const oilskinMat = new THREE.MeshStandardMaterial({ color: 0x5a4a2a, roughness: 0.6 });
const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 1 });

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Lore {
  constructor(scene, terrain, veg, seed, inland) {
    this.scene = scene;
    this.terrain = terrain;
    this.veg = veg;
    this.rand = rng(seed);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.notes = [];

    this.findSummit();
    this.findLanding(inland);
    this.findCamp();
    this.summitDir = compass(this.summit.x - this.wreck.x, this.summit.z - this.wreck.z);

    this.buildWreck();
    this.buildCairns();
    this.buildSummit();
    this.placeNote('log', this.landing.x + this.seaward.x * 3.5 + this.along.x * 2.2, this.landing.z + this.seaward.z * 3.5 + this.along.z * 2.2, 'packet');
  }

  h(x, z) { return this.terrain.heightAt(x, z); }

  clear(x, z, r) {
    for (const o of this.veg.query(x, z, r)) if (o.radius > 0 || o.kind === 'bush') this.veg.remove(o, 1e9);
  }

  // The beacon stands on the highest ground that is flat enough to build on
  // (the true peaks are bare rock spires)
  findSummit() {
    const rough = (x, z, r) => {
      const y = this.h(x, z);
      let m = 0;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        m = Math.max(m, Math.abs(this.h(x + Math.cos(a) * r, z + Math.sin(a) * r) - y));
      }
      return m;
    };
    let best = null;
    for (let x = -HALF + 20; x < HALF - 20; x += 3) {
      for (let z = -HALF + 20; z < HALF - 20; z += 3) {
        if (this.terrain.isletAt(x, z) || Math.hypot(x, z) > 470) continue; // main island only
        const y = this.h(x, z);
        if (y < 12 || (best && y <= best.y)) continue;
        if (rough(x, z, 4) < 2 && rough(x, z, 8) < 4.5) best = { x, z, y };
      }
    }
    best ??= { x: 0, z: 0 };
    this.summit = new THREE.Vector3(best.x, this.h(best.x, best.z), best.z);
  }

  // March from the inland start toward the sea in many directions and land
  // on the nearest gentle beach; the wreck lies just off it
  findLanding(inland) {
    let best = null;
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      let land = null;
      for (let d = 0; d < 380; d += 1.5) {
        const x = inland.x + dx * d, z = inland.z + dz * d;
        const y = this.h(x, z);
        if (y < 2.2 && !land) land = { x, z, d };
        if (y < WATER_LEVEL - 0.7) {
          if (!land) break;
          const slope = this.terrain.slopeAt(land.x, land.z);
          const score = land.d + slope * 120 + (d - land.d) * 0.6;
          if (slope < 0.3 && (!best || score < best.score)) best = { ...land, score, sea: { x, z }, dx, dz };
          break;
        }
      }
    }
    if (!best) best = { x: inland.x, z: inland.z, sea: { x: inland.x + 40, z: inland.z }, dx: 1, dz: 0 };
    this.seaward = new THREE.Vector3(best.dx, 0, best.dz);
    this.along = new THREE.Vector3(-best.dz, 0, best.dx);
    // Step back up the beach so the player starts on dry sand
    let lx = best.x, lz = best.z;
    for (let i = 0; i < 20 && this.h(lx, lz) < 1.0; i++) { lx -= best.dx * 0.7; lz -= best.dz * 0.7; }
    this.landing = new THREE.Vector3(lx, this.h(lx, lz), lz);
    const wx = best.sea.x + best.dx * 3, wz = best.sea.z + best.dz * 3;
    this.wreck = new THREE.Vector3(wx, this.h(wx, wz), wz);
    this.clear(lx, lz, 5);
  }

  findCamp() {
    // Somewhere on the way up, sheltered and flat, a fair walk from the beach
    let best = null;
    const L = this.landing, S = this.summit;
    for (let i = 0; i < 260; i++) {
      const t = 0.25 + this.rand() * 0.25;
      const off = (this.rand() - 0.5) * 120;
      const x = L.x + (S.x - L.x) * t + this.along.x * off;
      const z = L.z + (S.z - L.z) * t + this.along.z * off;
      const y = this.h(x, z);
      if (y < 4) continue;
      const slope = this.terrain.slopeAt(x, z);
      const score = slope * 10 + Math.abs(off) * 0.01;
      if (slope < 0.14 && (!best || score < best.score)) best = { x, z, score };
    }
    if (!best) best = { x: L.x + (S.x - L.x) * 0.3, z: L.z + (S.z - L.z) * 0.3 };
    this.camp = new THREE.Vector3(best.x, this.h(best.x, best.z), best.z);
    this.clear(best.x, best.z, 6);
  }

  add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = this.group) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  buildWreck() {
    if (TEXTURES.wood) {
      for (const m of [wreckWood, paleWood]) { m.map = TEXTURES.wood.clone(); m.map.repeat.set(1, 3); m.map.needsUpdate = true; }
    }
    const w = this.wreck;
    const g = new THREE.Group();
    g.position.set(w.x, WATER_LEVEL - 0.6, w.z);
    g.rotation.y = Math.atan2(this.along.x, this.along.z) + 0.8;
    g.rotation.z = 0.28; // heeled over on the reef
    this.group.add(g);
    // Keel and ribs of a broken hull
    this.add(new THREE.BoxGeometry(0.4, 0.4, 15), wreckWood, 0, 0.3, 0, 0, 0, 0, g);
    for (let i = 0; i < 9; i++) {
      const z = -6 + i * 1.5;
      const broken = i > 5;
      const r = 2.2 - Math.abs(z) * 0.08;
      const rib = new THREE.TorusGeometry(r, 0.2, 4, 9, broken ? Math.PI * 0.55 : Math.PI);
      const m = this.add(rib, wreckWood, 0, r * 0.95, z, 0, 0, Math.PI, g);
      if (broken) m.rotation.z = Math.PI + 0.5;
    }
    // A few strakes still nailed on along one side
    for (let k = 0; k < 12; k++) {
      const a = Math.PI * (1.04 + k * 0.065);
      this.add(new THREE.BoxGeometry(0.12, 0.42, 13 - k * 0.75 - (k % 3) * 0.6), k % 3 === 1 ? paleWood : wreckWood, Math.cos(a) * 2.05, 2.1 + Math.sin(a) * 2.05, -1 + k * 0.25, 0, 0, a + Math.PI / 2, g);
    }
    // Stump of the mast
    this.add(new THREE.CylinderGeometry(0.17, 0.22, 4.5, 8), wreckWood, 0, 2.4, -2.5, 0.2, 0, 0.1, g);

    // Debris washed up on the beach: the broken topmast, planks, a crate
    const L = this.landing, s = this.seaward, a = this.along;
    const at = (u, v) => { const x = L.x + s.x * u + a.x * v, z = L.z + s.z * u + a.z * v; return [x, this.h(x, z), z]; };
    // Driftwood you can take: the broken spar and the loose planks
    this.driftwood = [];
    let [x, y, z] = at(2.5, -3);
    let m = this.add(new THREE.CylinderGeometry(0.12, 0.16, 6.5, 7), wreckWood, x, y + 0.12, z, Math.PI / 2, 0, 0.6);
    this.driftwood.push({ x, z, mesh: m, wood: 3, name: 'the broken spar', reach: 3.4, taken: false });
    for (let i = 0; i < 4; i++) {
      [x, y, z] = at(1.5 + this.rand() * 4, 1 + this.rand() * 5);
      m = this.add(new THREE.BoxGeometry(0.28, 0.05, 1.6 + this.rand()), paleWood, x, y + 0.03, z, 0, this.rand() * 3, (this.rand() - 0.5) * 0.15);
      this.driftwood.push({ x, z, mesh: m, wood: 2, name: 'a driftwood plank', reach: 1.6, taken: false });
    }
    // One more on the other side of the spar (placed without drawing on the
    // random sequence, so everything after it stays where saves expect it)
    [x, y, z] = at(2.2, -6.2);
    m = this.add(new THREE.BoxGeometry(0.26, 0.05, 1.9), paleWood, x, y + 0.03, z, 0, 1.1, 0.06);
    this.driftwood.push({ x, z, mesh: m, wood: 2, name: 'a driftwood plank', reach: 1.6, taken: false });
    [x, y, z] = at(3.2, 2.2);
    const crate = this.buildCrate(x, y + 0.24, z);
    this.crate = { x, y, z, mesh: crate, looted: false };
    const coil = this.add(new THREE.TorusGeometry(0.22, 0.06, 6, 14), ropeMat, x + 0.9, y + 0.05, z - 0.3, Math.PI / 2);
    this.crate.coil = coil;
  }

  // A ship's crate of slats over a frame, with iron corner straps
  buildCrate(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(0.08, 0.7, -0.12);
    this.group.add(g);
    const W = 0.8, H = 0.6, D = 0.6;
    this.add(new THREE.BoxGeometry(W - 0.04, H - 0.04, D - 0.04), wreckWood, 0, 0, 0, 0, 0, 0, g);
    // Slats on each long side and the lid
    for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) {
      this.add(new THREE.BoxGeometry(W, 0.17, 0.03), paleWood, 0, -0.2 + i * 0.2, sz * D / 2, 0, 0, (this.rand() - 0.5) * 0.03, g);
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      this.add(new THREE.BoxGeometry(0.03, 0.17, D), paleWood, sx * W / 2, -0.2 + i * 0.2, 0, 0, 0, 0, g);
    }
    for (let i = 0; i < 4; i++) this.add(new THREE.BoxGeometry(0.19, 0.03, D + 0.02), paleWood, -0.3 + i * 0.2, H / 2, 0, 0, 0, 0, g);
    // Corner posts and iron straps
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.add(new THREE.BoxGeometry(0.06, H + 0.02, 0.06), wreckWood, sx * (W / 2 - 0.01), 0, sz * (D / 2 - 0.01), 0, 0, 0, g);
    }
    for (const sx of [-0.28, 0.28]) this.add(new THREE.BoxGeometry(0.05, H + 0.05, D + 0.05), ironMat, sx, 0, 0, 0, 0, 0, g);
    return g;
  }

  cairn(x, z, height = 5) {
    const y = this.h(x, z);
    let top = y;
    for (let i = 0; i < height; i++) {
      const r = 0.34 - i * 0.045;
      const s = this.add(new THREE.DodecahedronGeometry(r, 0), cairnStone, x + (this.rand() - 0.5) * 0.06, top + r * 0.6, z + (this.rand() - 0.5) * 0.06, this.rand(), this.rand() * 3, this.rand());
      s.scale.set(1.1, 0.6, 1);
      top += r * 1.15;
    }
  }

  buildCairns() {
    this.clear(this.camp.x, this.camp.z, 6);
    // Marlow's trail from her camp to the summit
    const C = this.camp, S = this.summit;
    const ids = ['water', 'wolves', 'cold'];
    for (let i = 0; i < 3; i++) {
      const t = (i + 1) / 4;
      let x = C.x + (S.x - C.x) * t, z = C.z + (S.z - C.z) * t;
      // Wander a little off the straight line
      x += this.along.x * (this.rand() - 0.5) * 16;
      z += this.along.z * (this.rand() - 0.5) * 16;
      this.clear(x, z, 2.5);
      this.cairn(x, z);
      this.placeNote(ids[i], x + 0.5, z + 0.35, 'stone');
    }
    this.cairn(C.x + 3.5, C.z - 2.5, 4);
  }

  buildSummit() {
    const S = this.summit;
    this.clear(S.x, S.z, 7);
    // The old builders' marker: a tall stack beside the beacon ring
    this.cairn(S.x + 3.4, S.z + 1.2, 7);
    // Weathered standing stones around the summit
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const x = S.x + Math.cos(a) * 6.5, z = S.z + Math.sin(a) * 6.5;
      const y = this.h(x, z);
      const st = this.add(new THREE.BoxGeometry(0.55, 1.9, 0.35), darkStone, x, y + 0.75, z, (this.rand() - 0.5) * 0.15, a, (this.rand() - 0.5) * 0.15);
      st.scale.y = 0.7 + this.rand() * 0.5;
    }
    this.placeNote('beacon', S.x + 2.6, S.z - 1.6, 'stone');
  }

  // A page wrapped in oilskin, weighed down with a flat stone or lying loose
  placeNote(id, x, z, style) {
    const y = this.h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = this.rand() * Math.PI * 2;
    this.add(new THREE.BoxGeometry(0.26, 0.03, 0.19), oilskinMat, 0, 0.02, 0, 0, 0, 0, g);
    this.add(new THREE.PlaneGeometry(0.22, 0.16), paperMat, 0.03, 0.045, 0.02, -Math.PI / 2, 0, 0.3, g);
    if (style === 'stone') {
      const s = this.add(new THREE.DodecahedronGeometry(0.1, 0), cairnStone, -0.04, 0.08, -0.02, 0.3, 0.2, 0.1, g);
      s.scale.set(1.2, 0.45, 1);
    }
    this.group.add(g);
    this.notes.push({ id, x, z, y, mesh: g, taken: false });
  }

  noteNear(p, r = 2.0) {
    let best = null, bd = r;
    for (const n of this.notes) {
      if (n.taken) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  take(n) {
    n.taken = true;
    this.group.remove(n.mesh);
  }

  driftNear(p) {
    let best = null, bd = Infinity;
    for (const d of this.driftwood || []) {
      if (d.taken) continue;
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (dist < d.reach && dist < bd) { best = d; bd = dist; }
    }
    return best;
  }

  takeDrift(d) {
    d.taken = true;
    d.mesh.removeFromParent();
  }

  crateNear(p) {
    const c = this.crate;
    return c && !c.looted && Math.hypot(c.x - p.x, c.z - p.z) < 2.2 ? c : null;
  }

  pageText(id) {
    return PAGES.find((pg) => pg.id === id).text(this);
  }
}
