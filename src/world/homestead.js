// A camp that grows: a workbench for better tools, and a log cabin that is
// warmer and safer than a lean-to. Both are built on site like the others.
import * as THREE from 'three';

const wood = () => new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.95 });
const darkWood = () => new THREE.MeshStandardMaterial({ color: 0x5e4128, roughness: 1 });
const ironMat = () => new THREE.MeshStandardMaterial({ color: 0x55534f, roughness: 0.7, metalness: 0.4 });

function log(len, r, mat) {
  const g = new THREE.CylinderGeometry(r * 0.94, r, len, 7, 1);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------- workbench ----------
export function buildBench() {
  const g = new THREE.Group();
  const w = wood(), d = darkWood();
  // Split-plank top on four stout legs, a vice block and a few tools on it
  for (let i = 0; i < 4; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.17), i % 2 ? w : d);
    plank.position.set(0, 0.86, -0.27 + i * 0.18);
    plank.rotation.z = (i - 1.5) * 0.008;
    g.add(plank);
  }
  for (const [x, z] of [[-0.7, -0.28], [0.7, -0.28], [-0.7, 0.28], [0.7, 0.28]]) {
    const leg = log(0.84, 0.06, d);
    leg.position.set(x, 0.42, z);
    leg.rotation.z = x * 0.06;
    g.add(leg);
  }
  const brace = log(1.4, 0.04, d);
  brace.rotation.z = Math.PI / 2;
  brace.position.set(0, 0.26, 0);
  g.add(brace);
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.3), d);
  block.position.set(0.62, 0.99, 0);
  g.add(block);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.16), ironMat());
  anvil.position.set(-0.45, 0.95, 0.05);
  g.add(anvil);
  const stump = log(0.5, 0.2, w);
  stump.position.set(-1.15, 0.25, 0.3);
  g.add(stump);
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

export class Workbench {
  constructor(scene, x, y, z, yaw) {
    Object.assign(this, { scene, x, y, z, yaw });
    this.group = buildBench();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.radius = 0.75;
    scene.add(this.group);
  }
  near(x, z, r) { return Math.hypot(x - this.x, z - this.z) < r; }
  remove() { this.group.removeFromParent(); }
  serialize() { return { x: this.x, y: this.y, z: this.z, yaw: this.yaw }; }
}

// ---------- log cabin ----------
// 4 x 3.6 m inside, a doorway on the side facing you when it was laid out
const W = 4.4, D = 4, H = 2.1;

export function buildCabin() {
  const g = new THREE.Group();
  const w = wood(), d = darkWood();
  const R = 0.13;
  const course = (n) => (n % 2 ? w : d);
  // Back and side walls of stacked logs; the front has a doorway
  for (let i = 0; i < 8; i++) {
    const y = R + i * R * 1.9;
    const back = log(W + 0.4, R, course(i));
    back.rotation.z = Math.PI / 2;
    back.position.set(0, y, -D / 2);
    g.add(back);
    for (const sx of [-1, 1]) {
      const side = log(D + 0.4, R, course(i + 1));
      side.rotation.x = Math.PI / 2;
      side.position.set(sx * W / 2, y + R * 0.95, 0);
      g.add(side);
      // Front wall either side of the door
      const seg = log(W / 2 - 0.55, R, course(i));
      seg.rotation.z = Math.PI / 2;
      seg.position.set(sx * (W / 4 + 0.28), y, D / 2);
      g.add(seg);
    }
  }
  // Lintel over the door and gable ends
  const lintel = log(1.4, R, d);
  lintel.rotation.z = Math.PI / 2;
  lintel.position.set(0, H - 0.05, D / 2);
  g.add(lintel);
  const gable = new THREE.Shape();
  gable.moveTo(-W / 2, 0); gable.lineTo(W / 2, 0); gable.lineTo(0, 1.2); gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: 0.18, bevelEnabled: false });
  for (const z of [-D / 2 - 0.09, D / 2 - 0.09]) {
    const m = new THREE.Mesh(gableGeo, d);
    m.position.set(0, H, z);
    g.add(m);
  }
  // Pitched roof of split shingles
  const shingle = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 });
  const slope = Math.atan2(1.2, W / 2);
  const len = Math.hypot(1.2, W / 2) + 0.35;
  for (const sx of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(len / 5 + 0.08, 0.06, D + 0.7), r % 2 ? shingle : d);
      const t = (r + 0.5) / 5;
      s.position.set(sx * (W / 4 + 0.1) * (2 * t) - sx * 0.05, H + 1.2 - t * 1.32 + 0.06, 0);
      s.rotation.z = -sx * slope;
      g.add(s);
    }
  }
  const ridge = log(D + 0.8, 0.1, d);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, H + 1.22, 0);
  g.add(ridge);
  // A plank floor, a bunk of boughs and a stone hearth inside
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.06, D - 0.2), w);
  floor.position.y = 0.04;
  g.add(floor);
  const bunk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 0.85), d);
  bunk.position.set(-W / 2 + 1.15, 0.22, -D / 2 + 0.6);
  g.add(bunk);
  const bough = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.75), new THREE.MeshStandardMaterial({ color: 0x55683f, roughness: 1 }));
  bough.position.set(-W / 2 + 1.15, 0.44, -D / 2 + 0.6);
  g.add(bough);
  const stone = new THREE.MeshStandardMaterial({ color: 0x7d7a73, roughness: 1, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stone);
    s.position.set(W / 2 - 0.55 + (i % 2) * 0.25, 0.2 + Math.floor(i / 2) * 0.32, -D / 2 + 0.45);
    g.add(s);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

export class Cabin {
  constructor(scene, x, y, z, yaw) {
    Object.assign(this, { scene, x, y, z, yaw });
    this.kind = 'cabin';
    this.group = buildCabin();
    this.group.position.set(x, y - 0.05, z);
    this.group.rotation.y = yaw;
    this.radius = 0;
    scene.add(this.group);
  }

  local(x, z) {
    const dx = x - this.x, dz = z - this.z;
    const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
    return [dx * c + dz * s, -dx * s + dz * c];
  }

  covers(x, z) {
    const [lx, lz] = this.local(x, z);
    return Math.abs(lx) < W / 2 - 0.1 && Math.abs(lz) < D / 2 - 0.1;
  }

  near(x, z, r) { return Math.hypot(x - this.x, z - this.z) < r; }

  // Keeps the player out of the walls; the doorway stays open
  collide(pos, rad) {
    const [lx, lz] = this.local(pos.x, pos.z);
    if (Math.abs(lx) > W / 2 + 0.6 || Math.abs(lz) > D / 2 + 0.6) return;
    let nx = lx, nz = lz;
    const t = 0.2 + rad;
    // Side walls
    for (const sx of [-1, 1]) {
      const wx = sx * W / 2;
      if (Math.abs(lz) < D / 2 + 0.1 && Math.abs(lx - wx) < t) nx = wx + (lx < wx ? -t : t);
    }
    // Back wall, and front wall outside the doorway
    for (const sz of [-1, 1]) {
      const wz = sz * D / 2;
      const door = sz > 0 && Math.abs(lx) < 0.6;
      if (!door && Math.abs(lx) < W / 2 + 0.1 && Math.abs(lz - wz) < t) nz = wz + (lz < wz ? -1 : 1) * t;
    }
    if (nx !== lx || nz !== lz) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      pos.x = this.x + nx * c + nz * s;
      pos.z = this.z - nx * s + nz * c;
    }
  }

  remove() { this.group.removeFromParent(); }
}
