// Procedurally animated humanoid used for the third-person body, and the
// first-person viewmodel arm.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createItemMesh } from './tools.js';

const mats = {
  skin: new THREE.MeshStandardMaterial({ color: 0xc69c7b, roughness: 0.75 }),
  shirt: new THREE.MeshStandardMaterial({ color: 0x4d5a3c, roughness: 0.95 }),
  coat: new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 }),
  pants: new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.95 }),
  boots: new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.8 }),
  hair: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 }),
  pack: new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }),
};

// Blocky figure: a rounded head on a square torso, flat box arms and legs.
// Everything is measured in U, the width of one limb.
const U = 0.364;
const HIP_Y = 2 * U;

function box(w, h, d, mat, y = 0, z = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.06), mat);
  m.position.set(0, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Head: a short cylinder with rounded top and bottom edges
function headGeometry(r, h, rc) {
  const pts = [new THREE.Vector2(0, -h / 2)];
  const arc = (cx, cy, a0, a1) => {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (a1 - a0) * (i / 6);
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rc, cy + Math.sin(a) * rc));
    }
  };
  arc(r - rc, -h / 2 + rc, -Math.PI / 2, 0);
  arc(r - rc, h / 2 - rc, 0, Math.PI / 2);
  pts.push(new THREE.Vector2(0, h / 2));
  return new THREE.LatheGeometry(pts, 28);
}

function pivot(parent, x, y, z) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  parent.add(p);
  return p;
}

export class Character {
  constructor() {
    this.root = new THREE.Group();
    this.body = pivot(this.root, 0, HIP_Y, 0);

    this.spine = pivot(this.body, 0, 0, 0);
    this.torso = box(2 * U, 2 * U, U, mats.shirt, U);
    this.spine.add(this.torso);
    const pack = box(1.3 * U, 1.3 * U, 0.45 * U, mats.pack, U * 1.05, -0.72 * U);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * U, 0.2 * U, 1.4 * U, 12), mats.shirt);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.85 * U, -0.72 * U);
    roll.castShadow = true;
    this.spine.add(pack, roll);

    this.neck = pivot(this.spine, 0, 2 * U, 0);
    this.head = new THREE.Mesh(headGeometry(0.6 * U, 0.92 * U, 0.2 * U), mats.skin);
    this.head.position.y = 0.46 * U;
    this.head.castShadow = true;
    this.neck.add(this.head);

    // Each arm is one block split at the elbow so it can still bend
    const arm = (side) => {
      const sh = pivot(this.spine, side * 1.5 * U, 1.75 * U, 0);
      const upper = box(U, 1.02 * U, U, mats.shirt, -0.25 * U);
      sh.add(upper);
      const el = pivot(sh, 0, -0.75 * U, 0);
      const fore = box(U, 0.78 * U, U, mats.shirt, -0.38 * U);
      const hand = box(0.98 * U, 0.24 * U, 0.98 * U, mats.skin, -0.87 * U);
      el.add(fore, hand);
      const grip = pivot(el, 0, -0.85 * U, 0.05 * U);
      grip.rotation.x = Math.PI / 2;
      return { sh, el, grip, upper, fore };
    };
    this.armL = arm(1);
    this.armR = arm(-1);

    // Legs are blocks too, split at the knee, with a boot band at the bottom
    const leg = (side) => {
      const hip = pivot(this.body, side * 0.5 * U, 0, 0);
      hip.add(box(0.99 * U, 1.02 * U, U, mats.pants, -0.5 * U));
      const knee = pivot(hip, 0, -U, 0);
      knee.add(box(0.99 * U, 0.74 * U, U, mats.pants, -0.37 * U));
      const foot = pivot(knee, 0, -U, 0);
      foot.add(box(0.99 * U, 0.26 * U, 1.04 * U, mats.boots, 0.13 * U, 0.02 * U));
      return { hip, knee, foot };
    };
    this.legL = leg(1);
    this.legR = leg(-1);

    this.phase = 0;
    this.attack = 0; // 0 = none, otherwise progress 0..1
    this.heldType = null;
    this.held = null;
    this.blend = { run: 0, air: 0, swim: 0 };
  }

  setOutfit(hasCoat) {
    const m = hasCoat ? mats.coat : mats.shirt;
    this.torso.material = m;
    for (const a of [this.armL, this.armR]) { a.upper.material = m; a.fore.material = m; }
  }

  setHeld(type) {
    if (type === this.heldType) return;
    this.heldType = type;
    if (this.held) this.armR.grip.remove(this.held);
    this.held = type ? createItemMesh(type) : null;
    if (this.held) { this.held.scale.multiplyScalar(1.5); this.armR.grip.add(this.held); }
    this.setLayer(this.layer ?? 0);
  }

  // Whatever is in the head slot sits on top of the head
  setHeadwear(id) {
    if (id === this.headwearId) return;
    this.headwearId = id;
    if (this.headwear) this.neck.remove(this.headwear);
    this.headwear = id ? createItemMesh(id) : null;
    if (this.headwear) {
      this.headwear.position.y = this.head.position.y + 0.3 * U;
      this.neck.add(this.headwear);
    }
    this.setLayer(this.layer ?? 0);
  }

  setLayer(layer) {
    this.layer = layer;
    this.root.traverse((o) => o.layers.set(layer));
  }

  update(dt, state) {
    const { speed, onGround, swimming } = state;
    const b = this.blend;
    const k = 1 - Math.exp(-dt * 10);
    b.air += ((!onGround && !swimming ? 1 : 0) - b.air) * k;
    b.swim += ((swimming ? 1 : 0) - b.swim) * k;
    b.run += (Math.min(speed / 4.5, 1.8) - b.run) * k;

    this.phase += dt * (speed > 0.2 ? 2.2 + speed * 0.95 : 0);
    const p = this.phase;
    const a = Math.min(b.run, 1.6) * 0.55 * (1 - b.air);
    const s = Math.sin(p), c = Math.cos(p);
    const t = performance.now() * 0.001;

    // Legs
    this.legL.hip.rotation.x = -s * a - b.air * 0.6;
    this.legR.hip.rotation.x = s * a - b.air * 0.2;
    this.legL.knee.rotation.x = Math.max(0, c) * a * 1.5 + b.air * 1.0;
    this.legR.knee.rotation.x = Math.max(0, -c) * a * 1.5 + b.air * 0.5;
    this.legL.foot.rotation.x = -0.2 * a * s;
    this.legR.foot.rotation.x = 0.2 * a * s;

    // Body
    this.body.position.y = HIP_Y + Math.abs(s) * 0.045 * a - b.air * 0.05 - (1 - Math.min(a * 3, 1)) * 0.005 * Math.sin(t * 2);
    this.spine.rotation.x = 0.06 * b.run + Math.sin(t * 1.8) * 0.015 + b.swim * 0.9;
    this.spine.rotation.y = s * a * 0.15;
    this.neck.rotation.x = -0.06 * b.run - b.swim * 0.8;

    // Arms swing opposite to legs
    const holding = !!this.heldType;
    this.armL.sh.rotation.set(s * a * 0.9 - b.air * 1.2 - b.swim * (1.5 + Math.sin(t * 4) * 1.2), 0, 0.08 + b.air * 0.3);
    this.armL.el.rotation.x = -0.25 - Math.max(0, s) * a * 0.6;
    let rsh = -s * a * 0.9 - b.air * 1.2;
    let rel = -0.25 - Math.max(0, -s) * a * 0.6;
    if (holding) { rsh = rsh * 0.4 - 0.35; rel = -0.9; }
    if (b.swim > 0.5) { rsh = -1.5 - Math.sin(t * 4 + Math.PI) * 1.2; }
    let rz = -0.08;
    if (this.attack > 0) {
      const at = this.attack;
      if (at < 0.35) { const u = at / 0.35; rsh = THREE.MathUtils.lerp(rsh, -2.7, u); rel = THREE.MathUtils.lerp(rel, -1.4, u); }
      else if (at < 0.6) { const u = (at - 0.35) / 0.25; rsh = THREE.MathUtils.lerp(-2.7, -0.3, u); rel = THREE.MathUtils.lerp(-1.4, -0.2, u); }
      else { const u = (at - 0.6) / 0.4; rsh = THREE.MathUtils.lerp(-0.3, rsh, u); rel = THREE.MathUtils.lerp(-0.2, rel, u); }
      rz = -0.2;
      this.spine.rotation.y += Math.sin(at * Math.PI) * -0.3;
    }
    const g = this.guard || 0;
    if (g > 0 && !(this.attack > 0.35)) {
      // Guard: weapon raised in front; aiming: arm drawn back over the shoulder
      rsh = THREE.MathUtils.lerp(rsh, this.aimPose ? -2.9 : -1.3, g);
      rel = THREE.MathUtils.lerp(rel, this.aimPose ? -0.6 : -1.2, g);
    }
    this.armR.sh.rotation.set(rsh, 0, rz);
    this.armR.el.rotation.x = rel;

    if (this.held) {
      const flame = this.held.getObjectByName('flame');
      if (flame) flame.scale.setScalar(0.85 + Math.sin(t * 23) * 0.1 + Math.sin(t * 13) * 0.08);
    }
  }
}

// First-person arm + held item, parented to the camera.
export class ViewModel {
  constructor(camera) {
    this.group = new THREE.Group();
    camera.add(this.group);
    this.base = new THREE.Vector3(0.27, -0.27, -0.48);
    this.group.position.copy(this.base);
    this.arm = new THREE.Group();
    this.group.add(this.arm);
    // Forearm comes in from the lower right corner, ending in a cuff
    const fore = new THREE.Group();
    fore.rotation.set(0.22, 0.2, 0);
    this.arm.add(fore);
    const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.088, 0.46, 2, 0.012), mats.shirt);
    sleeve.position.z = 0.3;
    const cuff = new THREE.Mesh(new RoundedBoxGeometry(0.096, 0.096, 0.035, 2, 0.01), mats.shirt);
    cuff.position.z = 0.085;
    const wrist = new THREE.Mesh(new RoundedBoxGeometry(0.066, 0.06, 0.05, 2, 0.01), mats.skin);
    wrist.position.z = 0.06;
    fore.add(sleeve, cuff, wrist);
    // A closed fist: palm, a row of knuckles and a thumb wrapped across
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.078, 0.07, 0.075, 2, 0.014), mats.skin);
    hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const k = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.026, 0.03, 1, 0.006), mats.skin);
      k.position.set(-0.028 + i * 0.0187, 0.028, -0.036);
      k.rotation.x = -0.5;
      hand.add(k);
    }
    const thumb = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.022, 0.024, 1, 0.008), mats.skin);
    thumb.position.set(-0.014, -0.008, -0.044);
    thumb.rotation.z = 0.25;
    hand.add(thumb);
    this.arm.add(hand);
    this.sleeve = sleeve;
    this.cuff = cuff;
    this.grip = new THREE.Group();
    this.grip.position.set(0, 0, 0);
    this.grip.rotation.set(-0.6, 0, -0.2);
    this.arm.add(this.grip);
    this.heldType = undefined;
    this.bob = 0;
    this.attack = 0;
    this.sway = new THREE.Vector2();
  }

  setOutfit(hasCoat) { this.sleeve.material = this.cuff.material = hasCoat ? mats.coat : mats.shirt; }

  setHeld(type) {
    if (type === this.heldType) return;
    this.heldType = type;
    this.grip.clear();
    if (type) {
      const m = createItemMesh(type);
      m.traverse((o) => { o.castShadow = false; });
      if (type === 'spear') m.position.y = -0.5;
      this.grip.add(m);
    }
  }

  update(dt, { speed, onGround, lookDelta }) {
    if (onGround && speed > 0.2) this.bob += dt * (2.2 + speed * 0.95);
    const amp = Math.min(speed / 4.5, 1.6) * 0.012;
    this.sway.x += (-lookDelta.x * 0.0004 - this.sway.x) * Math.min(1, dt * 8);
    this.sway.y += (lookDelta.y * 0.0004 - this.sway.y) * Math.min(1, dt * 8);
    // Empty-handed, the fist rests low at the edge of view
    this.lower = (this.lower || 0) + ((this.heldType ? 0 : 1) - (this.lower || 0)) * Math.min(1, dt * 6);
    this.group.position.set(
      this.base.x + Math.sin(this.bob) * amp + this.sway.x + this.lower * 0.03,
      this.base.y - this.lower * 0.09 + Math.abs(Math.cos(this.bob)) * amp * 0.8 + this.sway.y + Math.sin(performance.now() * 0.0015) * 0.003,
      this.base.z
    );
    let rx = 0, ry = 0, rz = 0, dz = 0;
    const g = this.guard || 0;
    if (g > 0) {
      if (this.aimPose) { rx = 0.5 * g; dz = 0.12 * g; this.group.position.y += 0.08 * g; }
      else { rx = -0.25 * g; rz = 0.9 * g; this.group.position.x -= 0.18 * g; this.group.position.y += 0.1 * g; }
    }
    if (this.attack > 0) {
      const at = this.attack;
      rz = 0;
      if (at < 0.35) { const u = at / 0.35; rx = u * 0.9; dz = u * 0.05; }
      else if (at < 0.6) { const u = (at - 0.35) / 0.25; rx = 0.9 - u * 2.1; ry = u * 0.4; dz = 0.05 - u * 0.15; }
      else { const u = (at - 0.6) / 0.4; rx = -1.2 * (1 - u); ry = 0.4 * (1 - u); dz = -0.1 * (1 - u); }
    }
    this.arm.rotation.set(rx, ry, rz);
    this.arm.position.z = dz;
    const flame = this.grip.getObjectByName('flame');
    if (flame) flame.scale.setScalar(0.85 + Math.sin(performance.now() * 0.023) * 0.1);
  }
}
