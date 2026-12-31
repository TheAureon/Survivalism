// Procedurally animated humanoid used for the third-person body, and the
// first-person viewmodel arm.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createItemMesh } from './tools.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MODELS } from '../assets/assets.js';

const mats = {
  skin: new THREE.MeshStandardMaterial({ color: 0xc69c7b, roughness: 0.75 }),
  shirt: new THREE.MeshStandardMaterial({ color: 0x4d5a3c, roughness: 0.95 }),
  coat: new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 }),
  pants: new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.95 }),
  boots: new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.8 }),
  hair: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 }),
  pack: new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }),
  belt: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.7 }),
  buckle: new THREE.MeshStandardMaterial({ color: 0x9a8a6a, roughness: 0.45, metalness: 0.4 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x5c432c, roughness: 0.8 }),
  collar: new THREE.MeshStandardMaterial({ color: 0x3e4a30, roughness: 0.95 }),
  sole: new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9 }),
  patch: new THREE.MeshStandardMaterial({ color: 0x4b4840, roughness: 1 }),
  wrap: new THREE.MeshStandardMaterial({ color: 0x8a7550, roughness: 1 }),
  knuckle: new THREE.MeshStandardMaterial({ color: 0xb8896a, roughness: 0.75 }),
};

// Blocky figure: a rounded head on a square torso, flat box arms and legs.
// Everything is measured in U, the width of one limb.
const U = 0.364;
const HIP_Y = 2 * U;

// A right hand closed round a handle. Hand space: the handle runs along Y
// through the origin, the wrist lies toward +Z and the back of the hand
// faces +X. Fingers are curls wrapped round the handle, index on top.
function buildHand() {
  const hand = new THREE.Group();
  const skin = mats.skin, dark = mats.knuckle;
  // Palm and back of the hand, between the handle and the wrist
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.09, 0.07, 3, 0.018), skin);
  palm.position.set(0.006, -0.002, 0.052);
  palm.rotation.x = 0.06;
  hand.add(palm);
  // Four fingers wrap the handle from the back of the hand round the front
  const fingers = new THREE.Group();
  fingers.name = 'fingers';
  const spec = [[0.03, 0.0105, 0.037], [0.009, 0.011, 0.038], [-0.012, 0.0105, 0.037], [-0.031, 0.0092, 0.034]];
  for (const [y, tube, r] of spec) {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 14, Math.PI * 1.32), skin);
    curl.rotation.set(-Math.PI / 2, 0, -0.18);
    curl.position.y = y;
    fingers.add(curl);
    // A knuckle where each finger leaves the hand
    const k = new THREE.Mesh(new THREE.SphereGeometry(tube * 1.15, 8, 6), dark);
    k.position.set(r * Math.cos(-0.18) + 0.002, y, r * Math.sin(0.18) + 0.006);
    fingers.add(k);
    // Fingertip pressed back against the palm
    const tip = new THREE.Mesh(new THREE.SphereGeometry(tube * 0.98, 8, 6), skin);
    const a = -0.18 + Math.PI * 1.32;
    tip.position.set(r * Math.cos(a), y, -r * Math.sin(a));
    fingers.add(tip);
  }
  hand.add(fingers);
  // Thumb: a pad at its root on the palm side, then wrapped over the index
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), skin);
  mound.scale.set(0.9, 1.1, 1.25);
  mound.position.set(-0.022, 0.03, 0.046);
  hand.add(mound);
  const thumb = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0115, 6, 12, Math.PI * 0.78), skin);
  thumb.rotation.set(-Math.PI / 2, 0, Math.PI * 0.55);
  thumb.position.y = 0.047;
  hand.add(thumb);
  const nail = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), dark);
  nail.scale.set(1, 0.7, 1);
  nail.position.set(0.034 * Math.cos(Math.PI * 0.55), 0.049, -0.034 * Math.sin(Math.PI * 0.55));
  hand.add(nail);
  return hand;
}

// A bow's string split in two so it can be drawn back into a V, with an
// arrow ready to show on it. Bow space: limbs along Y, string at +X.
function rigBow(m, shadows) {
  const s = m.userData.string;
  s.visible = false;
  const half = () => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 3), s.material); h.castShadow = shadows; return h; };
  const arrow = createItemMesh('arrow');
  arrow.rotation.z = Math.PI / 2;
  arrow.traverse((o) => { o.castShadow = shadows; });
  const rig = { x: s.position.x, tip: s.geometry.parameters.height / 2, top: half(), bottom: half(), arrow };
  m.add(rig.top, rig.bottom, arrow);
  drawBow(rig, rig.x, false);
  return rig;
}

// Pull the nocking point back to nx (bow space), arrow on the string or not
function drawBow(b, nx, nocked) {
  for (const [seg, y] of [[b.top, b.tip], [b.bottom, -b.tip]]) {
    const dx = nx - b.x, dy = -y;
    seg.scale.y = Math.hypot(dx, dy);
    seg.position.set(b.x + dx / 2, y / 2, 0);
    seg.rotation.z = Math.atan2(-dx, dy);
  }
  b.arrow.visible = nocked;
  b.arrow.position.set(nx - 0.1, 0, 0);
}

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

export class BlockCharacter {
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
    // Clothing details: collar, belt and buckle, pouch, pack straps
    const collar = box(1.15 * U, 0.2 * U, 1.06 * U, mats.collar, 1.95 * U);
    const belt = box(2.04 * U, 0.22 * U, 1.05 * U, mats.belt, 0.12 * U);
    const buckle = box(0.26 * U, 0.17 * U, 0.06 * U, mats.buckle, 0.12 * U, 0.53 * U);
    const pouch = box(0.42 * U, 0.4 * U, 0.2 * U, mats.belt, -0.02 * U, 0.5 * U);
    pouch.position.x = 0.62 * U;
    this.spine.add(collar, belt, buckle, pouch);
    for (const sx of [-0.55, 0.55]) {
      const strap = box(0.18 * U, 2.05 * U, 0.05 * U, mats.strap, U, 0.52 * U);
      strap.position.x = sx * U;
      this.spine.add(strap);
    }
    this.pack = pack; this.roll = roll; this.collar = collar;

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
      // Sleeve rolled back to show a wrapped wrist
      const cuff = box(1.04 * U, 0.16 * U, 1.04 * U, mats.collar, -0.7 * U);
      const wrap = box(0.92 * U, 0.12 * U, 0.92 * U, mats.wrap, -0.82 * U);
      el.add(fore, cuff, wrap, hand);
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
      // A worn patch on one knee
      if (side < 0) knee.add(box(0.5 * U, 0.4 * U, 0.06 * U, mats.patch, -0.12 * U, 0.5 * U));
      const foot = pivot(knee, 0, -U, 0);
      foot.add(box(0.99 * U, 0.3 * U, 1.04 * U, mats.boots, 0.15 * U, 0.02 * U));
      foot.add(box(1.02 * U, 0.08 * U, 1.14 * U, mats.sole, 0.02 * U, 0.05 * U));
      foot.add(box(1.03 * U, 0.06 * U, 1.06 * U, mats.strap, 0.3 * U, 0.02 * U));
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
    // Landing: a quick dip when the feet touch down after a fall
    if (onGround && this.wasAir > 0.25) this.land = Math.min(1, this.wasAir * 1.4);
    this.wasAir = onGround ? 0 : (this.wasAir || 0) + dt;
    this.land = Math.max(0, (this.land || 0) - dt * 4);
    // Turning: lean into the turn
    const yaw = state.yaw ?? 0;
    let dyaw = yaw - (this.lastYaw ?? yaw);
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.lastYaw = yaw;
    this.lean = (this.lean || 0) + ((dt > 0 ? THREE.MathUtils.clamp(-dyaw / dt * 0.05 * Math.min(speed / 3, 1), -0.18, 0.18) : 0) - (this.lean || 0)) * Math.min(1, dt * 6);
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
    const ld = Math.sin(this.land * Math.PI) * 0.12;
    this.body.position.y = HIP_Y + Math.abs(s) * 0.045 * a - b.air * 0.05 - (1 - Math.min(a * 3, 1)) * 0.005 * Math.sin(t * 2) - ld;
    this.legL.knee.rotation.x += ld * 3; this.legR.knee.rotation.x += ld * 3;
    this.legL.hip.rotation.x -= ld * 1.5; this.legR.hip.rotation.x -= ld * 1.5;
    // Idle: breathing and a slow shift of weight
    const idle = 1 - Math.min(a * 3, 1);
    const breath = Math.sin(t * 1.6);
    this.torso.scale.set(1 + breath * 0.012 * idle, 1 + breath * 0.008 * idle, 1 + breath * 0.02 * idle);
    this.body.rotation.z = this.lean + Math.sin(t * 0.45) * 0.02 * idle;
    this.body.position.x = Math.sin(t * 0.45) * 0.015 * idle;
    this.spine.rotation.x = 0.06 * b.run + Math.sin(t * 1.8) * 0.015 + b.swim * 0.9 + ld * 0.6;
    this.spine.rotation.y = s * a * 0.15;
    this.neck.rotation.x = -0.06 * b.run - b.swim * 0.8 + Math.sin(t * 0.7) * 0.03 * idle;
    this.neck.rotation.y = Math.sin(t * 0.31) * 0.12 * idle;

    // Arms swing opposite to legs
    const holding = !!this.heldType;
    this.armL.sh.rotation.set(s * a * 0.9 - b.air * 1.2 - b.swim * (1.5 + Math.sin(t * 4) * 1.2) + breath * 0.03 * idle, 0, 0.08 + b.air * 0.3 + idle * 0.03);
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
    this.base = new THREE.Vector3(0.26, -0.225, -0.48);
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
    // Cord wrapped round the wrist
    const wrap = new THREE.Mesh(new RoundedBoxGeometry(0.074, 0.068, 0.03, 2, 0.01), mats.wrap);
    wrap.position.z = 0.055;
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.004, 4, 12), mats.strap);
      band.scale.set(1, 0.92, 1);
      band.position.z = 0.044 + i * 0.012;
      fore.add(band);
    }
    fore.add(sleeve, cuff, wrist, wrap);
    // A gripping hand, built round the line a held handle takes through it
    // (hand space: handle along Y, wrist toward +Z, back of the hand at +X)
    const hand = buildHand();
    // Handle up, forward and a touch inward, blade edge facing forward
    const gripRot = new THREE.Euler(-1.571, 1.349, 0.98);
    const hy = new THREE.Vector3(0, 1, 0).applyEuler(gripRot);
    const hz = new THREE.Vector3(0.19, -0.21, 0.96);
    hz.addScaledVector(hy, -hz.dot(hy)).normalize();
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(hy, hz), hy, hz));
    // Seat the heel of the hand on the wrist; the handle runs through the fist
    hand.position.set(0, 0, 0.062).addScaledVector(hz, -0.088);
    this.arm.add(hand);
    this.hand = hand;
    this.sleeve = sleeve;
    this.cuff = cuff;
    this.grip = new THREE.Group();
    this.grip.name = 'grip';
    this.grip.position.copy(hand.position);
    this.grip.rotation.copy(gripRot);
    this.arm.add(this.grip);
    // The bow hand: a mirror image of the arm, shown only with a bow. The bow
    // itself rides in its own mount, placed in the left fist every frame.
    this.camera = camera;
    this.leftGroup = new THREE.Group();
    this.leftGroup.scale.x = -1;
    this.leftArm = this.arm.clone();
    this.leftGroup.add(this.leftArm);
    this.leftGrip = this.leftArm.getObjectByName('grip');
    this.leftGroup.visible = false;
    this.bowMount = new THREE.Group();
    camera.add(this.leftGroup, this.bowMount);
    this.heldType = undefined;
    this.bob = 0;
    this.attack = 0;
    this.sway = new THREE.Vector2();
    this.swayV = new THREE.Vector2();
    this.tilt = 0;
    this.dip = 0;
    this.dipV = 0;
  }

  setOutfit(hasCoat) {
    const mat = hasCoat ? mats.coat : mats.shirt;
    this.sleeve.material = this.cuff.material = mat;
    this.leftArm.traverse((o) => { if (o.material === mats.shirt || o.material === mats.coat) o.material = mat; });
  }

  // The tool jars back in the hand when it strikes something
  impact(strength = 1) { this.jolt = Math.min(1.5, (this.jolt || 0) + strength); }

  setHeld(type) {
    if (type === this.heldType) return;
    this.heldType = type;
    this.grip.clear();
    this.bowMount.clear();
    // With nothing to hold, the fingers close into a tighter fist
    const f = type ? 1 : 0.62;
    for (const h of [this.hand, this.leftArm?.getObjectByName('fingers')?.parent].filter(Boolean)) h.getObjectByName('fingers').scale.set(f, 1, f);
    this.bow = null;
    this.leftGroup.visible = type === 'bow';
    if (type) {
      const m = createItemMesh(type);
      m.traverse((o) => { o.castShadow = false; });
      if (type === 'spear') m.position.y = -0.5;
      if (type === 'bow') {
        // Held in the left hand; the right hand draws the string
        m.scale.setScalar(0.72);
        this.bow = rigBow(m, false);
        this.bowMesh = m;
        this.bowMount.add(m);
      } else this.grip.add(m);
    }
  }

  update(dt, { speed, onGround, lookDelta, sprinting = false, vy = 0 }) {
    dt = Math.min(dt, 0.05);
    // The bow hand and bow show only alongside the first-person arm
    this.leftGroup.visible = this.bowMount.visible = this.group.visible && !!this.bow;
    if (onGround && speed > 0.2) this.bob += dt * (2.2 + speed * 0.95);
    const amp = Math.min(speed / 4.5, 1.6) * 0.012;
    // Springy lag behind the view, so the arm has weight
    const tx = THREE.MathUtils.clamp(-lookDelta.x * 0.0005, -0.05, 0.05), ty = THREE.MathUtils.clamp(lookDelta.y * 0.0005, -0.05, 0.05);
    this.swayV.x += ((tx - this.sway.x) * 90 - this.swayV.x * 11) * dt;
    this.swayV.y += ((ty - this.sway.y) * 90 - this.swayV.y * 11) * dt;
    this.sway.x += this.swayV.x * dt;
    this.sway.y += this.swayV.y * dt;
    // Landing dip, also on a spring
    if (onGround && !this.grounded && this.fallV < -3) this.dipV -= Math.min(1.4, -this.fallV * 0.09);
    this.grounded = onGround;
    this.fallV = onGround ? 0 : vy;
    this.dipV += (-this.dip * 120 - this.dipV * 14) * dt;
    this.dip += this.dipV * dt;
    // Sprinting tips the tool down and inward
    this.tilt += ((sprinting && speed > 3 ? 1 : 0) - this.tilt) * Math.min(1, dt * 6);
    // Empty-handed, the fist rests low at the edge of view
    this.lower = (this.lower || 0) + ((this.heldType ? 0 : 1) - (this.lower || 0)) * Math.min(1, dt * 6);
    this.group.position.set(
      this.base.x + Math.sin(this.bob) * amp + this.sway.x + this.lower * 0.03,
      this.base.y - this.lower * 0.05 + Math.abs(Math.cos(this.bob)) * amp * 0.8 + this.sway.y + Math.sin(performance.now() * 0.0015) * 0.003 + this.dip * 0.06 - this.tilt * 0.03,
      this.base.z + this.tilt * 0.02
    );
    let rx = -this.tilt * 0.45 + Math.sin(this.bob * 2) * amp * 0.6, ry = this.tilt * 0.35, rz = this.sway.x * 2.5 + Math.cos(this.bob) * amp * 1.5, dz = 0;
    const g = this.guard || 0;
    if (this.bow) {
      // Bow in the left hand: low and canted at rest; drawn, held out at the
      // centre of view. The right hand rests low, then draws the string.
      const a = this.aimPose ? g : 0, L = THREE.MathUtils.lerp;
      const d = Math.max(0, this.bowDraw ?? -1) * a, nocked = (this.bowDraw ?? -1) >= 0 && a > 0.3;
      const kick = this.attack > 0 ? Math.sin(Math.min(1, this.attack * 2) * Math.PI) * 0.035 : 0;
      const bobY = Math.abs(Math.cos(this.bob)) * amp * 0.8 + this.sway.y + this.dip * 0.06;
      this.leftGroup.position.set(L(-0.24, -0.1, a) + this.sway.x - Math.sin(this.bob) * amp, L(-0.3, -0.1, a) + bobY, L(-0.46, -0.64, a) - kick);
      // Drawn, the bow arm reaches in from the lower left, out of the middle
      this.leftArm.rotation.set(L(0.15, 0.4, a), L(0, 0.38, a), L(0.2, 0.25, a));
      this.leftGrip.updateWorldMatrix(true, false);
      _fv.setFromMatrixPosition(this.leftGrip.matrixWorld);
      this.bowMount.position.copy(this.camera.worldToLocal(_fv));
      // Limbs upright with the top canted out, string toward the eye
      _fy.set(L(0.4, 0.07, a), 1, 0).normalize();
      _fx.set(L(0.55, 0.3, a), 0, 1);
      _fx.addScaledVector(_fy, -_fx.dot(_fy)).normalize();
      this.bowMount.quaternion.setFromRotationMatrix(_fm.makeBasis(_fx, _fy, _fz.crossVectors(_fx, _fy)));
      const b = this.bow, nx = b.x + d * 0.42;
      drawBow(b, nx, nocked);
      // Right hand: low and out of the way at rest; drawn, on the string
      this.group.position.x += 0.03 * (1 - a);
      this.group.position.y -= 0.1 * (1 - a);
      if (a > 0) {
        this.bowMesh.updateWorldMatrix(true, false);
        _fv.set(nx + 0.04, 0, 0);
        this.bowMesh.localToWorld(_fv);
        this.camera.worldToLocal(_fv).sub(this.grip.position);
        this.group.position.lerp(_fv, a);
        rx *= 1 - a; ry *= 1 - a; rz *= 1 - a;
        rz += 0.3 * a;
      }
    } else if (g > 0) {
      if (this.aimPose) { rx = 0.5 * g; dz = 0.12 * g; this.group.position.y += 0.08 * g; }
      else { rx = -0.25 * g; rz = 0.9 * g; this.group.position.x -= 0.18 * g; this.group.position.y += 0.1 * g; }
    }
    if (this.attack > 0 && this.bow) {
      // Loosing an arrow: the bow kicks forward (above), no swing
    } else if (this.attack > 0) {
      const at = this.attack;
      rz = 0;
      if (at < 0.35) { const u = at / 0.35; rx = u * 0.9; dz = u * 0.05; }
      else if (at < 0.6) { const u = (at - 0.35) / 0.25; rx = 0.9 - u * 2.1; ry = u * 0.4; dz = 0.05 - u * 0.15; }
      else { const u = (at - 0.6) / 0.4; rx = -1.2 * (1 - u); ry = 0.4 * (1 - u); dz = -0.1 * (1 - u); }
    }
    // Recoil from a strike: snaps back, then settles
    if (this.jolt > 0) {
      this.jolt = Math.max(0, this.jolt - dt * 5);
      const j = this.jolt * this.jolt;
      rx += j * 0.35; dz += j * 0.05;
      rz += Math.sin(this.jolt * 30) * j * 0.05;
    }
    this.arm.rotation.set(rx, ry, rz);
    this.arm.position.z = dz;
    const flame = this.grip.getObjectByName('flame');
    if (flame) flame.scale.setScalar(0.85 + Math.sin(performance.now() * 0.023) * 0.1);
  }
}

// Third-person body: the CC0 "Adventurer" by Quaternius, driven by its own
// animation clips and blended by speed, with the held item in the right
// hand and headwear on the head bone.
const _bf = new THREE.Vector3(), _br = new THREE.Vector3(), _bu = new THREE.Vector3(), _bx = new THREE.Vector3(), _bz = new THREE.Vector3();
const _bq = new THREE.Quaternion(), _bg = new THREE.Quaternion(), _bm = new THREE.Matrix4();
const _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _aq = new THREE.Quaternion(), _aw = new THREE.Quaternion(), _ap = new THREE.Quaternion();
const _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _k3 = new THREE.Vector3(), _k4 = new THREE.Vector3(), _k5 = new THREE.Vector3(), _k6 = new THREE.Vector3();
const _fv = new THREE.Vector3(), _fx = new THREE.Vector3(), _fy = new THREE.Vector3(), _fz = new THREE.Vector3(), _fm = new THREE.Matrix4();
const _ws = new THREE.Vector3();
export class Character {
  constructor() {
    const src = MODELS.adventurer;
    this.root = new THREE.Group();
    this.model = cloneSkinned(src.scene);
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.act = {};
    for (const n of ['Idle', 'Idle_Sword', 'Walk', 'Run', 'Sword_Slash', 'Interact', 'HitRecieve', 'Death', 'Roll']) {
      const c = src.clips[n];
      if (!c) continue;
      const a = this.mixer.clipAction(c);
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.act[n] = a;
    }
    this.act.Sword_Slash.setLoop(THREE.LoopOnce); this.act.Sword_Slash.clampWhenFinished = true;
    this.w = { Idle: 1, Idle_Sword: 0, Walk: 0, Run: 0 };
    this.bones = {};
    this.model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.meshes = {};
    this.model.traverse((o) => { if (o.isMesh) (this.meshes[o.parent?.name || o.name] ||= []).push(o); });
    this.model.traverse((o) => { if (o.isMesh && /backpack/i.test(o.name + (o.parent?.name || ''))) (this.packMeshes ||= []).push(o); });
    // Shirt materials, recoloured when the fur coat is worn
    this.shirtMats = [];
    this.model.traverse((o) => {
      if (!o.isMesh || !/Body/i.test(o.name + (o.parent?.name || ''))) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m.color && m.color.g > m.color.r * 0.9 && m.color.g > m.color.b) this.shirtMats.push({ m, base: m.color.clone() });
    });
    this.grip = new THREE.Group();
    this.hat = new THREE.Group();
    this.attachToBone(this.grip, 'WristR');
    this.gripL = new THREE.Group();
    this.attachToBone(this.gripL, 'WristL');
    this.attachToBone(this.hat, 'Head');
    this.phase = 0;
    this.attack = 0;
    this.heldType = null;
    this.held = null;
    this.guard = 0;
    this.lean = 0;
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  // Bones carry the armature's scale; undo it so items keep their real size
  attachToBone(obj, name) {
    const bone = this.bones[name];
    if (!bone) { this.root.add(obj); return; }
    this.model.updateMatrixWorld(true);
    bone.getWorldScale(_ws);
    obj.scale.set(1 / _ws.x, 1 / _ws.y, 1 / _ws.z);
    bone.add(obj);
  }

  setOutfit(hasCoat) {
    for (const { m, base } of this.shirtMats) m.color.copy(hasCoat ? new THREE.Color(0x6e5238) : base);
  }

  setPack(has) { for (const m of this.packMeshes || []) m.visible = has; }

  setHeld(type) {
    if (type === this.heldType) return;
    this.heldType = type;
    if (this.held) this.held.removeFromParent();
    this.held = type ? createItemMesh(type) : null;
    this.bowRig = null;
    if (this.held) {
      // Items are modelled pointing up the handle with the blade to +X: held
      // ready, the handle rises forward from the fist and the edge faces ahead
      this.held.rotation.set(-0.151, 0.38, 2.29);
      this.held.position.set(0, 0.06, 0.02);
      this.held.scale.setScalar(1.15);
      // A bow goes in the left hand (turned upright every frame), so the
      // right hand is free to draw the string
      if (type === 'bow') { this.held.position.set(0, 0.04, 0); this.bowRig = rigBow(this.held, true); this.gripL.add(this.held); }
      else this.grip.add(this.held);
    }
    this.setLayer(this.layer ?? 0);
  }

  // Two-bone reach: put the end of upper+lower at target (world), the elbow
  // bending out toward pole, blended in by t
  reach(upper, lower, end, target, pole, t) {
    upper.updateWorldMatrix(true, true);
    upper.getWorldPosition(_k2); lower.getWorldPosition(_k3); end.getWorldPosition(_k4);
    const l1 = _k2.distanceTo(_k3), l2 = _k3.distanceTo(_k4);
    _k5.subVectors(target, _k2);
    const dist = THREE.MathUtils.clamp(_k5.length(), 0.05, l1 + l2 - 0.001);
    _k5.normalize();
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _k6.copy(pole).addScaledVector(_k5, -pole.dot(_k5)).normalize();
    _k3.copy(_k2).addScaledVector(_k5, a).addScaledVector(_k6, h);
    this.aimBone(upper, lower, _k6.subVectors(_k3, _k2).normalize(), t);
    lower.updateWorldMatrix(true, true);
    lower.getWorldPosition(_k3);
    this.aimBone(lower, end, _k6.subVectors(target, _k3).normalize(), t);
  }

  // Turn a bone so the direction to its child points along dir (world), by t
  aimBone(bone, child, dir, t) {
    if (!bone || !child) return;
    bone.updateWorldMatrix(true, true);
    bone.getWorldPosition(_a1); child.getWorldPosition(_a2);
    _a2.sub(_a1).normalize();
    _aq.setFromUnitVectors(_a2, dir);
    bone.getWorldQuaternion(_aw);
    _aw.premultiply(_aq);
    bone.parent.getWorldQuaternion(_ap);
    _aw.premultiply(_ap.invert());
    bone.quaternion.slerp(_aw, t);
  }

  setHeadwear(id) {
    if (id === this.headwearId) return;
    this.headwearId = id;
    if (this.headwear) this.hat.remove(this.headwear);
    this.headwear = id ? createItemMesh(id) : null;
    if (this.headwear) { this.headwear.position.set(0, 0.2, -0.01); this.headwear.scale.setScalar(0.66); this.hat.add(this.headwear); }
    this.setLayer(this.layer ?? 0);
  }

  setLayer(layer) {
    this.layer = layer;
    this.root.traverse((o) => o.layers.set(layer));
  }

  update(dt, state) {
    const { speed = 0, onGround = true, swimming = false } = state;
    this.phase += dt * (speed > 0.2 ? 2.2 + speed * 0.95 : 0);
    const k = 1 - Math.exp(-dt * 8);
    const holding = !!this.heldType;
    const moving = speed > 0.25;
    const run = THREE.MathUtils.clamp((speed - 2.6) / 1.6, 0, 1);
    const target = {
      Idle: !moving && !holding ? 1 : 0,
      Idle_Sword: !moving && holding ? 1 : 0,
      Walk: moving ? 1 - run : 0,
      Run: moving ? run : 0,
    };
    if (swimming) { target.Idle = 0; target.Idle_Sword = 0; target.Walk = 0; target.Run = 1; }
    if (!onGround && !swimming) { target.Walk = 0; target.Run = 1; target.Idle = 0; target.Idle_Sword = 0; }
    const atk = this.attack > 0 ? 1 : 0;
    for (const n in target) {
      this.w[n] += (target[n] - this.w[n]) * k;
      this.act[n]?.setEffectiveWeight(this.w[n] * (1 - atk * 0.9));
    }
    if (this.act.Walk) this.act.Walk.timeScale = moving ? THREE.MathUtils.clamp(speed / 1.7, 0.5, 2.2) : 1;
    if (this.act.Run) this.act.Run.timeScale = swimming ? 0.45 : !onGround ? 0.05 : THREE.MathUtils.clamp(speed / 5, 0.7, 1.6);
    // The swing is driven by the game's own attack timer
    const slash = this.act.Sword_Slash;
    if (slash) {
      slash.setEffectiveWeight(atk);
      slash.paused = true;
      slash.time = THREE.MathUtils.clamp(this.attack, 0, 1) * slash.getClip().duration * 0.85;
    }
    this.mixer.update(dt);
    // Body tilt for swimming and a lean into turns
    const yaw = state.yaw ?? 0;
    let dyaw = yaw - (this.lastYaw ?? yaw);
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.lastYaw = yaw;
    this.lean += ((dt > 0 ? THREE.MathUtils.clamp(-dyaw / dt * 0.04 * Math.min(speed / 3, 1), -0.15, 0.15) : 0) - this.lean) * Math.min(1, dt * 6);
    this.swimT = (this.swimT || 0) + ((swimming ? 1 : 0) - (this.swimT || 0)) * k;
    this.model.rotation.set(this.swimT * 1.2, 0, this.lean);
    this.model.position.y = -this.swimT * 0.9;
    // Guard and aim raise the weapon arm a little
    const sh = this.bones['UpperArmR'];
    const bowAim = this.heldType === 'bow' && this.aimPose ? this.guard : 0;
    if (sh && this.guard > 0 && !(this.attack > 0) && !bowAim) sh.rotation.x -= this.guard * (this.aimPose ? 0.9 : 0.5);
    if (bowAim > 0 && sh) {
      // Drawing a bow: the left arm straightens out in front at shoulder
      // height, and the right hand pulls the string back to the jaw
      const B = this.bones;
      this.root.getWorldDirection(_bf); _bf.y = 0; _bf.normalize();
      _br.crossVectors(_bf, _bu.set(0, 1, 0)).normalize();
      _bx.copy(_bf).addScaledVector(_br, 0.22).addScaledVector(_bu, 0.05).normalize();
      this.aimBone(B.UpperArmL, B.LowerArmL, _bx, bowAim);
      this.aimBone(B.LowerArmL, B.WristL, _bx, bowAim);
      if (B.Head && B.LowerArmR && B.WristR) {
        B.Head.getWorldPosition(_k1);
        _k1.addScaledVector(_bf, 0.08).addScaledVector(_br, 0.07).addScaledVector(_bu.set(0, 1, 0), -0.1);
        this.reach(sh, B.LowerArmR, B.WristR, _k1, _br, bowAim);
      }
    }
    // Whatever the arm is doing, keep a bow upright with its string toward
    // the body: hanging at the side, or raised in front when drawn
    if (this.heldType === 'bow' && this.held) {
      this.root.getWorldDirection(_bf); _bf.y = 0; _bf.normalize();
      _br.crossVectors(_bf, _bu.set(0, 1, 0)).normalize();
      _bu.addScaledVector(_br, 0.14 - bowAim * 0.3).normalize();
      _bx.copy(_bf).negate();
      _bz.crossVectors(_bx, _bu);
      _bq.setFromRotationMatrix(_bm.makeBasis(_bx, _bu, _bz));
      this.gripL.updateWorldMatrix(true, false);
      this.gripL.getWorldQuaternion(_bg);
      this.held.quaternion.copy(_bg.invert().multiply(_bq));
      // The string follows the right hand while drawing
      const r = this.bowRig, nocked = (this.bowDraw ?? -1) >= 0 && bowAim > 0.3;
      let nx = r.x;
      if (bowAim > 0.3 && this.bones.WristR) {
        this.held.updateWorldMatrix(true, false);
        this.bones.WristR.getWorldPosition(_k1);
        nx = THREE.MathUtils.clamp(this.held.worldToLocal(_k1).x, r.x, r.x + 0.6);
      }
      drawBow(r, nx, nocked);
    }
    if (this.held) {
      const flame = this.held.getObjectByName('flame');
      if (flame) { const t = performance.now() * 0.001; flame.scale.setScalar(0.85 + Math.sin(t * 23) * 0.1 + Math.sin(t * 13) * 0.08); }
    }
  }
}
