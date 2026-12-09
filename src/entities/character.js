// Procedurally animated humanoid used for the third-person body, and the
// first-person viewmodel arm.
import * as THREE from 'three';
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

function limb(r, len, mat) {
  const g = new THREE.CapsuleGeometry(r, len, 4, 10);
  g.translate(0, -len / 2 - r * 0.4, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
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
    this.body = pivot(this.root, 0, 0.95, 0);
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.12, 4, 10), mats.pants);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.castShadow = true;
    this.body.add(pelvis);

    this.spine = pivot(this.body, 0, 0.05, 0);
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 12), mats.shirt);
    this.torso.scale.set(1.15, 1, 0.75);
    this.torso.position.y = 0.3;
    this.torso.castShadow = true;
    this.spine.add(this.torso);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.16), mats.pack);
    pack.position.set(0, 0.33, -0.2);
    pack.castShadow = true;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 10), mats.shirt);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.56, -0.2);
    this.spine.add(pack, roll);

    this.neck = pivot(this.spine, 0, 0.6, 0);
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), mats.skin);
    neckMesh.position.y = 0.03;
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), mats.skin);
    this.head.scale.set(0.95, 1.1, 1);
    this.head.position.y = 0.16;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair);
    hair.position.set(0, 0.175, -0.01);
    hair.scale.set(0.98, 1.1, 1.05);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), mats.eye);
    eyeL.position.set(0.04, 0.17, 0.1);
    const eyeR = eyeL.clone();
    eyeR.position.x = -0.04;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 6), mats.skin);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.14, 0.12);
    this.neck.add(neckMesh, this.head, hair, eyeL, eyeR, nose);
    for (const m of [this.head, hair]) m.castShadow = true;

    const arm = (side) => {
      const sh = pivot(this.spine, side * 0.23, 0.5, 0);
      const upper = limb(0.055, 0.22, mats.shirt);
      sh.add(upper);
      const el = pivot(sh, 0, -0.3, 0);
      const fore = limb(0.048, 0.2, mats.shirt);
      el.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mats.skin);
      hand.scale.set(0.8, 1.1, 0.9);
      hand.position.y = -0.3;
      hand.castShadow = true;
      el.add(hand);
      const grip = pivot(el, 0, -0.31, 0.01);
      grip.rotation.x = Math.PI / 2;
      return { sh, el, grip, upper, fore };
    };
    this.armL = arm(1);
    this.armR = arm(-1);

    const leg = (side) => {
      const hip = pivot(this.body, side * 0.1, -0.03, 0);
      hip.add(limb(0.075, 0.32, mats.pants));
      const knee = pivot(hip, 0, -0.44, 0);
      knee.add(limb(0.062, 0.32, mats.pants));
      const foot = pivot(knee, 0, -0.44, 0);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), mats.boots);
      boot.position.set(0, -0.02, 0.05);
      boot.castShadow = true;
      foot.add(boot);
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
    if (this.held) this.armR.grip.add(this.held);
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
    this.body.position.y = 0.95 + Math.abs(s) * 0.045 * a - b.air * 0.05 - (1 - Math.min(a * 3, 1)) * 0.005 * Math.sin(t * 2);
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
    this.base = new THREE.Vector3(0.3, -0.34, -0.5);
    this.group.position.copy(this.base);
    this.arm = new THREE.Group();
    this.group.add(this.arm);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.32, 4, 10), mats.shirt);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.z = 0.2;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), mats.skin);
    hand.scale.set(0.85, 0.8, 1.15);
    hand.position.z = 0.0;
    this.arm.add(sleeve, hand);
    this.sleeve = sleeve;
    this.grip = new THREE.Group();
    this.grip.position.set(0, 0, 0);
    this.grip.rotation.set(-0.6, 0, -0.2);
    this.arm.add(this.grip);
    this.heldType = undefined;
    this.bob = 0;
    this.attack = 0;
    this.sway = new THREE.Vector2();
  }

  setOutfit(hasCoat) { this.sleeve.material = hasCoat ? mats.coat : mats.shirt; }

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
    this.group.position.set(
      this.base.x + Math.sin(this.bob) * amp + this.sway.x,
      this.base.y + Math.abs(Math.cos(this.bob)) * amp * 0.8 + this.sway.y + Math.sin(performance.now() * 0.0015) * 0.003,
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
