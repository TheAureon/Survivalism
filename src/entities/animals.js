// Wildlife: deer and rabbits (flee), wolves (hunt) and wild boar (charge when
// provoked), with procedural quadruped models.
import * as THREE from 'three';
import { HALF, WATER_LEVEL } from '../world/terrain.js';
import { mulberry32 } from '../noise.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MODELS } from '../assets/assets.js';

// Deer (doe or stag) and wolves use the CC0 animated models by Quaternius.
// Sizes: the model is scaled so its body matches the hit zones below.
const MODEL_FOR = { deer: (r) => (r() < 0.4 ? 'stag' : 'deer'), wolf: () => 'wolf' };
const MODEL_SCALE = { deer: 0.33, stag: 0.31, wolf: 0.37 };
function buildModelRig(kind, rand) {
  const name = MODEL_FOR[kind](rand);
  const src = MODELS[name];
  const sp = SPECIES[kind];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const model = cloneSkinned(src.scene);
  model.scale.setScalar(MODEL_SCALE[name] / sp.scale);
  body.add(model);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const [n, c] of Object.entries(src.clips)) actions[n] = mixer.clipAction(c);
  for (const n of ['Death', 'Attack', 'Attack_Headbutt', 'Idle_HitReact_Left', 'Idle_HitReact_Right', 'Jump_toIdle', 'Jump_ToIdle']) {
    if (actions[n]) { actions[n].setLoop(THREE.LoopOnce); actions[n].clampWhenFinished = true; }
  }
  const sc = sp.scale * (0.9 + rand() * 0.2);
  root.scale.setScalar(sc);
  return { root, body, model, mixer, actions, cur: null, scale: sc, isModel: true, name };
}


const SPECIES = {
  deer: {
    color: 0x8a5d3b, belly: 0xd9c2a0, scale: 1.0, bodyLen: 0.95, legLen: 0.78, hp: 40,
    walk: 1.4, run: 9.5, sense: 22, meat: 3, hide: 2, prey: true,
  },
  rabbit: {
    color: 0x8f7a62, belly: 0xe8dfcf, scale: 0.42, bodyLen: 0.45, legLen: 0.32, hp: 8,
    walk: 1.2, run: 8.5, sense: 12, meat: 1, hide: 0, prey: true, hop: true,
  },
  boar: {
    color: 0x3f3229, belly: 0x54443a, scale: 0.9, bodyLen: 0.85, legLen: 0.4, hp: 70,
    walk: 1.0, run: 7.0, sense: 7, meat: 4, hide: 1, damage: 17, boar: true,
  },
  wolf: {
    color: 0x5f5a55, belly: 0xa8a29a, scale: 0.8, bodyLen: 0.9, legLen: 0.6, hp: 55,
    walk: 1.6, run: 7.6, sense: 30, meat: 2, hide: 2, damage: 12,
  },
};

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildQuadruped(kind, rand) {
  const sp = SPECIES[kind];
  const coat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.95 });
  const belly = new THREE.MeshStandardMaterial({ color: sp.belly, roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.6 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = sp.legLen + 0.12;
  root.add(body);

  const torso = mesh(new THREE.CapsuleGeometry(0.22, sp.bodyLen, 6, 12), coat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(kind === 'wolf' ? 0.95 : kind === 'boar' ? 1.25 : 0.9, 1, kind === 'boar' ? 1.45 : 1.1);
  body.add(torso);
  const under = mesh(new THREE.CapsuleGeometry(0.18, sp.bodyLen * 0.8, 4, 10), belly);
  under.rotation.x = Math.PI / 2;
  under.position.y = -0.07;
  body.add(under);

  // Shoulders and haunches so the body reads as muscle rather than a tube
  const bw = kind === 'boar' ? 1.3 : kind === 'wolf' ? 1.0 : 0.95;
  const shoulder = mesh(new THREE.SphereGeometry(0.24, 12, 9), coat);
  shoulder.scale.set(bw, 1.08, 1.05);
  shoulder.position.set(0, 0.03, sp.bodyLen * 0.38);
  const haunch = mesh(new THREE.SphereGeometry(0.25, 12, 9), coat);
  haunch.scale.set(bw * 1.02, 1.05, 1.1);
  haunch.position.set(0, 0.04, -sp.bodyLen * 0.4);
  body.add(shoulder, haunch);
  // Markings
  if (kind === 'deer') {
    const rump = mesh(new THREE.SphereGeometry(0.17, 10, 8), belly);
    rump.scale.set(1, 1.1, 0.5);
    rump.position.set(0, 0.02, -sp.bodyLen * 0.4 - 0.18);
    body.add(rump);
  }
  if (kind === 'wolf') {
    const saddle = mesh(new THREE.CapsuleGeometry(0.17, sp.bodyLen * 0.7, 4, 10), new THREE.MeshStandardMaterial({ color: 0x3f3b38, roughness: 0.95 }));
    saddle.rotation.x = Math.PI / 2;
    saddle.scale.set(0.95, 1, 0.7);
    saddle.position.y = 0.08;
    body.add(saddle);
    const chest = mesh(new THREE.SphereGeometry(0.16, 10, 8), belly);
    chest.scale.set(0.9, 1.1, 0.7);
    chest.position.set(0, -0.08, sp.bodyLen * 0.5 + 0.05);
    body.add(chest);
  }
  if (kind === 'boar') {
    // Coarse bristles: darker patches along the flanks
    const mane = new THREE.MeshStandardMaterial({ color: 0x2c231d, roughness: 1 });
    const hump = mesh(new THREE.SphereGeometry(0.2, 10, 8), mane);
    hump.scale.set(1.05, 0.9, 1.4);
    hump.position.set(0, 0.17, sp.bodyLen * 0.3);
    body.add(hump);
  }

  const neck = new THREE.Group();
  neck.position.set(0, 0.1, sp.bodyLen / 2 + 0.1);
  body.add(neck);
  const rabbit = kind === 'rabbit';
  const boar = kind === 'boar';
  const neckLen = kind === 'deer' ? 0.5 : rabbit ? 0.08 : boar ? 0.1 : 0.25;
  const neckMesh = mesh(new THREE.CapsuleGeometry(boar ? 0.17 : 0.09, neckLen, 4, 8), coat);
  neckMesh.position.y = neckLen / 2;
  neck.add(neckMesh);
  neck.rotation.x = kind === 'deer' ? 0.5 : rabbit ? 0.3 : boar ? 1.7 : 1.1;
  const head = new THREE.Group();
  head.position.y = neckLen + 0.05;
  neck.add(head);
  head.rotation.x = kind === 'deer' ? 1.0 : rabbit ? 1.2 : boar ? -0.15 : 0.5;
  const skull = mesh(new THREE.SphereGeometry(0.11, 12, 8), coat);
  skull.scale.set(boar ? 1.25 : 1, boar ? 1.2 : 0.95, boar ? 1.5 : 1.1);
  head.add(skull);
  const snout = mesh(new THREE.CapsuleGeometry(boar ? 0.075 : 0.06, rabbit ? 0.05 : boar ? 0.22 : 0.18, 4, 8), coat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.03, 0.15);
  head.add(snout);
  const nose = mesh(boar ? new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8).rotateX(Math.PI / 2) : new THREE.SphereGeometry(0.03, 6, 4), boar ? new THREE.MeshStandardMaterial({ color: 0x8a5a52, roughness: 0.7 }) : dark);
  nose.position.set(0, boar ? -0.03 : -0.02, boar ? 0.32 : 0.27);
  head.add(nose);
  if (boar) {
    // Tusks curling up from the jaw, and a bristly ridge down the back
    const ivory = new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const tusk = mesh(new THREE.ConeGeometry(0.014, 0.11, 5), ivory);
      tusk.position.set(s * 0.06, -0.02, 0.22);
      tusk.rotation.set(-0.5, 0, -s * 0.35);
      head.add(tusk);
    }
    const ridge = mesh(new THREE.BoxGeometry(0.05, 0.09, sp.bodyLen * 0.9), dark);
    ridge.position.set(0, 0.27, 0.05);
    body.add(ridge);
  }
  const ears = [];
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.018, 6, 4), dark);
    eye.position.set(s * 0.07, 0.03, 0.08);
    head.add(eye);
    const ear = rabbit
      ? mesh(new THREE.CapsuleGeometry(0.035, 0.28, 4, 6), coat)
      : mesh(new THREE.ConeGeometry(0.04, kind === 'deer' ? 0.16 : 0.12, 5), coat);
    if (rabbit) ear.scale.z = 0.45;
    ear.position.set(s * (rabbit ? 0.04 : 0.07), rabbit ? 0.24 : 0.11, -0.02);
    ear.rotation.z = -s * (kind === 'deer' ? 0.9 : rabbit ? 0.15 : 0.25);
    if (rabbit) ear.rotation.x = -0.35;
    // Pivot each ear at its base so it can flick
    const earPivot = new THREE.Group();
    earPivot.position.copy(ear.position);
    ear.position.set(0, 0, 0);
    earPivot.add(ear);
    head.add(earPivot);
    ears.push(earPivot);
    if (kind === 'deer' && rand() < 0.5) {
      const antler = new THREE.Group();
      const bone = new THREE.MeshStandardMaterial({ color: 0xcbb994, roughness: 0.8 });
      const main = mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.4, 5), bone);
      main.position.y = 0.2;
      antler.add(main);
      for (let t = 0; t < 3; t++) {
        const tine = mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.15, 4), bone);
        tine.position.set(0, 0.12 + t * 0.1, 0.04);
        tine.rotation.x = 0.7;
        antler.add(tine);
      }
      antler.position.set(s * 0.05, 0.1, 0);
      antler.rotation.z = -s * 0.4;
      antler.rotation.x = -0.3;
      head.add(antler);
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.08, -sp.bodyLen / 2 - 0.15);
  body.add(tail);
  const tailLen = kind === 'wolf' ? 0.4 : rabbit ? 0.01 : boar ? 0.16 : 0.12;
  const tailMesh = rabbit
    ? mesh(new THREE.SphereGeometry(0.11, 8, 6), belly)
    : mesh(new THREE.CapsuleGeometry(kind === 'wolf' ? 0.05 : 0.04, tailLen, 4, 6), kind === 'deer' ? belly : coat);
  tailMesh.position.y = -tailLen / 2;
  tail.add(tailMesh);
  tail.rotation.x = kind === 'wolf' ? -2.3 : -2.6;

  const legs = [];
  const lx = boar ? 0.17 : 0.13, lz = sp.bodyLen / 2 - 0.02;
  for (const [x, z] of [[lx, lz], [-lx, lz], [lx, -lz], [-lx, -lz]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.05, z);
    body.add(hip);
    const upperLen = sp.legLen * 0.5;
    const front = z > 0;
    // Thigh: thick at the body, thin at the joint
    const tr = boar ? 0.085 : 0.065;
    const upper = mesh(new THREE.CylinderGeometry(tr * 0.55, tr * (front ? 1.15 : 1.5), upperLen, 8), coat);
    upper.position.y = -upperLen / 2;
    const cap = mesh(new THREE.SphereGeometry(tr * (front ? 1.15 : 1.5), 8, 6), coat);
    hip.add(upper, cap);
    const knee = new THREE.Group();
    knee.position.y = -upperLen - 0.02;
    hip.add(knee);
    const lowerLen = sp.legLen * 0.45;
    const shin = new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.color).multiplyScalar(0.72), roughness: 0.95 });
    const lower = mesh(new THREE.CapsuleGeometry(boar ? 0.042 : 0.03, lowerLen, 4, 6), shin);
    lower.position.y = -lowerLen / 2;
    knee.add(lower);
    const hoof = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 6), dark);
    hoof.position.y = -lowerLen - 0.04;
    knee.add(hoof);
    legs.push({ hip, knee, front, phase: (x > 0 ? 0 : Math.PI) + (front ? 0 : Math.PI * 0.5) });
  }
  const sc = sp.scale * (0.9 + rand() * 0.2);
  root.scale.setScalar(sc);
  return { root, body, neck, head, tail, legs, ears, torso, scale: sc };
}

export class Animal {
  constructor(kind, rand, x, z) {
    this.kind = kind;
    this.sp = SPECIES[kind];
    this.rig = MODEL_FOR[kind] && MODELS.deer ? buildModelRig(kind, rand) : buildQuadruped(kind, rand);
    this.root = this.rig.root;
    this.pos = new THREE.Vector3(x, 0, z);
    this.heading = rand() * Math.PI * 2;
    this.speed = 0;
    this.targetSpeed = 0;
    this.state = 'idle';
    this.stateTime = rand() * 4;
    this.hp = this.sp.hp;
    this.alive = true;
    this.phase = rand() * 10;
    this.attackCooldown = 0;
    this.deadTime = 0;
    this.harvested = false;
    this.radius = 0.5 * this.sp.scale;
    this.hurtFlash = 0;
    this.rand = rand;
    this.bleed = 0;        // hp lost per second from open wounds
    this.crippled = false; // leg wound: much slower
    this.stagger = 0;      // seconds knocked off balance
    this.windup = 0;       // wolf crouching before a lunge
    this.deadHours = 0;
    this.bloodAcc = 0;
    this.bodyHits = 0;     // cuts and stabs that damage the hide
  }

  // Hit volumes in world space: [zone, x, y, z, radius]
  zones() {
    const sp = this.sp, s = this.root.scale.x, yaw = this.root.rotation.y;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const by = sp.legLen + 0.12, half = sp.bodyLen / 2;
    const head = this.kind === 'deer' ? [by + 0.6, half + 0.35] : this.kind === 'rabbit' ? [by + 0.25, half + 0.2] : this.kind === 'boar' ? [by - 0.02, half + 0.38] : [by + 0.2, half + 0.38];
    const local = [
      ['head', head[0], head[1], 0.17],
      ['body', by, half * 0.75, 0.27], ['body', by, 0, 0.28], ['body', by, -half * 0.75, 0.26],
      ['legs', sp.legLen * 0.45, half, 0.2], ['legs', sp.legLen * 0.45, -half, 0.2],
    ];
    return local.map(([z, y, f, r]) => [z, this.pos.x + sin * f * s, this.pos.y + y * s, this.pos.z + cos * f * s, r * s]);
  }
}

const ZONE_MULT = { head: 2.2, body: 1, legs: 0.6 };
const bloodMat = new THREE.MeshBasicMaterial({ color: 0x4a0606, transparent: true, opacity: 0.85, depthWrite: false });
const bloodGeo = new THREE.CircleGeometry(1, 7);

export class Wildlife {
  constructor(scene, terrain, vegetation, seed = 77) {
    this.scene = scene;
    this.terrain = terrain;
    this.veg = vegetation;
    this.rand = mulberry32(seed);
    this.animals = [];
    this.blood = []; // { mesh, age }
    this.events = [];
    for (let i = 0; i < 34; i++) this.spawn('deer');
    for (let i = 0; i < 10; i++) this.spawn('wolf');
    for (let i = 0; i < 28; i++) this.spawn('rabbit');
    for (let i = 0; i < 9; i++) this.spawn('boar');
  }

  findSpot(nearX, nearZ, minD, maxD) {
    for (let k = 0; k < 60; k++) {
      let x, z;
      if (nearX !== undefined) {
        const a = this.rand() * Math.PI * 2, d = minD + this.rand() * (maxD - minD);
        x = nearX + Math.cos(a) * d; z = nearZ + Math.sin(a) * d;
      } else {
        x = (this.rand() * 2 - 1) * HALF * 0.8; z = (this.rand() * 2 - 1) * HALF * 0.8;
      }
      const h = this.terrain.heightAt(x, z);
      if (h > 3 && h < 45 && this.terrain.slopeAt(x, z) < 0.3) return [x, z];
    }
    return null;
  }

  spawn(kind, nearX, nearZ) {
    const spot = this.findSpot(nearX, nearZ, 90, 160);
    if (!spot) return;
    const a = new Animal(kind, this.rand, spot[0], spot[1]);
    a.pos.y = this.terrain.heightAt(spot[0], spot[1]);
    this.animals.push(a);
    this.scene.add(a.root);
  }

  // A wolf turns up close by and comes straight for the player
  ambush(x, z) {
    const spot = this.findSpot(x, z, 18, 30);
    if (!spot) return null;
    const a = new Animal('wolf', this.rand, spot[0], spot[1]);
    a.pos.y = this.terrain.heightAt(spot[0], spot[1]);
    a.state = 'chase';
    this.animals.push(a);
    this.scene.add(a.root);
    return a;
  }

  wolvesHunting(pos, r) {
    return this.animals.some((a) => a.alive && a.kind === 'wolf' && a.state === 'chase' && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < r);
  }

  // Simulates animals. Returns events for the game to resolve:
  // { type: 'bite', a } when a wolf's lunge reaches the player, { type: 'growl', a }
  // when one crouches to lunge, { type: 'died', a } when one dies of its wounds.
  update(dt, gh, player, env, campfires) {
    const events = (this.events = []);
    const night = env.isNight;
    const p = player.pos;
    this.updateBlood(dt);
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      const dx = p.x - a.pos.x, dz = p.z - a.pos.z;
      const dist = Math.hypot(dx, dz);

      // Carcasses rot away after about a day; far-away animals are recycled
      if ((!a.alive && (a.deadHours > 30 || a.harvested)) || dist > 420) {
        this.scene.remove(a.root);
        this.animals.splice(i, 1);
        this.spawn(a.kind, p.x, p.z);
        continue;
      }
      a.root.visible = dist < 160;
      if (dist > 200 && a.alive) { a.stateTime -= dt; continue; }

      if (!a.alive) {
        a.deadHours += gh;
        a.speed = 0;
        if (a.rig.isModel) {
          this.playClip(a, 'Death', 0.15);
          a.root.position.y = a.pos.y;
          if (a.root.visible) a.rig.mixer.update(dt);
          continue;
        }
        a.root.rotation.z += (Math.PI / 2 - a.root.rotation.z) * Math.min(1, dt * 6);
        a.root.position.y = a.pos.y + 0.15;
        continue;
      }

      a.stateTime -= dt;
      a.attackCooldown -= dt;
      a.stagger = Math.max(0, a.stagger - dt);

      // Open wounds bleed: the animal weakens and may die later, leaving a trail
      if (a.bleed > 0) {
        a.hp -= a.bleed * dt;
        a.bleed = Math.max(0, a.bleed - dt * 0.004);
        a.bloodAcc += dt * (0.4 + a.speed * 0.5) * Math.min(1, a.bleed * 2 + 0.3);
        if (a.bloodAcc > 1) { a.bloodAcc = 0; this.dropBlood(a.pos.x, a.pos.z, 0.05 + Math.min(0.12, a.bleed * 0.1)); }
        if (a.hp <= 0) { this.kill(a); events.push({ type: 'died', a }); continue; }
      }

      // A lit fire keeps wolves off, and so do a cabin's walls
      const nearFire = player.safe || campfires.some((f) => Math.hypot(f.x - a.pos.x, f.z - a.pos.z) < 12);
      const sneak = (player.speed < 2.5 ? 0.6 : player.sprinting ? 1.4 : 1) * (this.visibility ?? 1);
      const weak = a.hp < a.sp.hp * 0.35;

      if (a.sp.prey) {
        if (dist < a.sp.sense * sneak || a.state === 'flee' && dist < a.sp.sense * 2.2) {
          if (a.state !== 'flee') a.stateTime = 6;
          a.state = 'flee';
          a.heading = Math.atan2(-dx, -dz) + Math.sin(a.phase * 0.3) * 0.4;
          a.targetSpeed = a.sp.run;
        }
      } else if (a.sp.boar && !a.angry) {
        // A boar minds its own business unless you come too close or hurt it
        if (player.alive && (dist < a.sp.sense * sneak || (a.lastHitByPlayer != null && dist < 40))) {
          a.angry = 25;
          events.push({ type: 'grunt', a });
        } else if (a.state === 'chase') { a.state = 'idle'; a.stateTime = 2; a.windup = 0; }
      } else if (weak && dist < 30 && !a.sp.boar) {
        // A badly hurt wolf gives up and slinks away
        a.state = 'flee';
        a.windup = 0;
        a.heading = Math.atan2(-dx, -dz);
        a.targetSpeed = a.sp.run * 0.8;
        a.stateTime = 4;
      } else {
        if (a.sp.boar) {
          // An angry boar charges for a while, then loses interest once you're well away
          a.angry -= dt * (dist > 20 ? 1 : 0.2);
          if (a.angry <= 0) { a.angry = 0; a.lastHitByPlayer = null; }
        }
        const aggro = a.sp.boar ? (a.angry > 0 ? 45 : 0) : (night ? 1.6 : 0.7) * a.sp.sense * sneak;
        if (a.packHunter && nearFire && player.alive && dist < 40) {
          // A hunting pack will not step into the firelight: it circles, waiting
          a.state = 'circle';
          a.windup = 0;
          // Walk a ring about 15 m out: sideways to the player, easing in or out
          const want = 15, toward = Math.atan2(dx, dz);
          a.heading = toward + Math.PI / 2 + (dist < want ? 0.7 : dist > want + 4 ? -0.7 : 0);
          a.targetSpeed = a.sp.walk * 1.4;
        } else if (player.alive && !nearFire && (dist < aggro || (a.packHunter && dist < 120) || (a.state === 'chase' && dist < aggro * 2))) {
          a.state = 'chase';
          a.heading = Math.atan2(dx, dz);
          if (a.windup > 0) {
            // Crouched, about to spring: the player can see it coming
            a.targetSpeed = 0;
            a.windup -= dt;
            if (a.windup <= 0) { a.lunge = 0.35; a.bitten = false; }
          } else if (a.lunge > 0) {
            a.targetSpeed = 0;
            const step = Math.min(dist - 0.9, 6 * dt);
            if (step > 0) { a.pos.x += (dx / dist) * step; a.pos.z += (dz / dist) * step; }
            if (!a.bitten && a.lunge < 0.2) {
              a.bitten = true;
              if (dist < 2.1) events.push({ type: 'bite', a });
            }
          } else {
            a.targetSpeed = dist > 2.3 ? a.sp.run : 0;
            if (dist < 2.8 && a.attackCooldown <= 0 && a.stagger <= 0) {
              a.windup = 0.55;
              a.attackCooldown = 1.9;
              events.push({ type: 'growl', a });
            }
          }
        } else if (a.state === 'chase') {
          a.state = 'idle';
          a.stateTime = 2;
          a.windup = 0;
        }
        if (nearFire && dist < 25 && !a.packHunter) {
          a.state = 'flee';
          a.windup = 0;
          a.heading = Math.atan2(-dx, -dz);
          a.targetSpeed = a.sp.walk * 3;
          a.stateTime = 3;
        }
      }

      if (a.state === 'idle' || a.state === 'wander' || (a.state === 'flee' && a.stateTime <= 0)) {
        if (a.stateTime <= 0) {
          if (a.state === 'wander' || a.state === 'flee') {
            a.state = 'idle'; a.targetSpeed = 0; a.stateTime = 3 + a.rand() * 6;
          } else {
            a.state = 'wander'; a.heading += (a.rand() - 0.5) * 2.5; a.targetSpeed = a.sp.walk; a.stateTime = 4 + a.rand() * 6;
          }
        }
      }

      // Wounds slow it down; a leg wound most of all
      let target = a.targetSpeed * (a.crippled ? 0.5 : 1) * (0.55 + 0.45 * Math.max(0, a.hp) / a.sp.hp);
      if (a.stagger > 0) target = 0;
      a.speed += (target - a.speed) * Math.min(1, dt * 3);
      const nx = a.pos.x + Math.sin(a.heading) * a.speed * dt;
      const nz = a.pos.z + Math.cos(a.heading) * a.speed * dt;
      const nh = this.terrain.heightAt(nx, nz);
      if (nh < WATER_LEVEL + 0.8 || Math.abs(nx) > HALF * 0.9 || Math.abs(nz) > HALF * 0.9) {
        a.heading += Math.PI * (0.5 + a.rand() * 0.5); // turn away from water / edge
      } else {
        a.pos.x = nx; a.pos.z = nz;
      }
      this.veg.collide(a.pos, a.radius);
      a.pos.y = this.terrain.heightAt(a.pos.x, a.pos.z);

      this.animate(a, dt);
    }
    return events;
  }

  kill(a) {
    a.alive = false;
    a.state = 'dead';
    a.windup = a.lunge = 0;
    a.bleed = 0;
  }

  dropBlood(x, z, r) {
    const m = new THREE.Mesh(bloodGeo, bloodMat);
    m.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
    m.scale.set(r * (0.7 + Math.random() * 0.6), r, 1);
    m.position.set(x + (Math.random() - 0.5) * 0.3, this.terrain.heightAt(x, z) + 0.03, z + (Math.random() - 0.5) * 0.3);
    this.scene.add(m);
    this.blood.push({ mesh: m, age: 0 });
    if (this.blood.length > 220) this.scene.remove(this.blood.shift().mesh);
  }

  updateBlood(dt) {
    for (let i = this.blood.length - 1; i >= 0; i--) {
      const b = this.blood[i];
      b.age += dt;
      if (b.age > 600) { this.scene.remove(b.mesh); this.blood.splice(i, 1); }
    }
  }

  // Cross-fade a model animal to one clip
  playClip(a, name, fade = 0.3, timeScale = 1) {
    const r = a.rig;
    const act = r.actions[name] || r.actions.Idle;
    act.timeScale = timeScale;
    if (r.cur === act) return;
    act.reset().setEffectiveWeight(1).play();
    if (r.cur) r.cur.crossFadeTo(act, fade, false);
    r.cur = act;
  }

  animateModel(a, dt) {
    const r = a.rig;
    a.root.position.copy(a.pos);
    let d = a.heading - a.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.root.rotation.y += d * Math.min(1, dt * 6);
    const ahead = this.terrain.heightAt(a.pos.x + Math.sin(a.heading) * 0.6, a.pos.z + Math.cos(a.heading) * 0.6);
    const behind = this.terrain.heightAt(a.pos.x - Math.sin(a.heading) * 0.6, a.pos.z - Math.cos(a.heading) * 0.6);
    r.body.rotation.x = -Math.atan2(ahead - behind, 1.2) * 0.8;
    const sp = a.sp, s = r.scale;
    // A fresh hit plays a flinch; a wolf's lunge plays its attack
    if (a.hurtFlash > 0.15 && !a.flinching) { a.flinching = 0.45; a.flinchSide = Math.random() < 0.5 ? 'Idle_HitReact_Left' : 'Idle_HitReact_Right'; }
    if (a.hurtFlash > 0) a.hurtFlash -= dt;
    if (a.flinching > 0) a.flinching -= dt; else a.flinching = 0;
    let clip, ts = 1;
    if (a.lunge > 0) { a.lunge -= dt; clip = r.actions.Attack ? 'Attack' : 'Attack_Headbutt'; ts = 1.4; }
    else if (a.flinching > 0 && a.speed < sp.walk * 2) clip = a.flinchSide;
    else if (a.speed > sp.walk * 1.8) { clip = 'Gallop'; ts = THREE.MathUtils.clamp(a.speed / (sp.run * 0.75), 0.6, 1.6); }
    else if (a.speed > 0.15) { clip = 'Walk'; ts = THREE.MathUtils.clamp(a.speed / (sp.walk * 1.1) / s, 0.5, 2); }
    else if (a.windup > 0) clip = r.actions.Idle_2_HeadLow ? 'Idle_2_HeadLow' : 'Idle_Headlow';
    else if (a.state === 'idle') {
      // Grazing and looking about, changing every few seconds
      a.idlePick = (a.idlePick ?? 0) - dt;
      if (a.idlePick <= 0) { a.idlePick = 4 + Math.random() * 6; const r2 = Math.random(); a.idleClip = r2 < 0.45 ? 'Eating' : r2 < 0.7 ? 'Idle_2' : 'Idle'; }
      clip = a.idleClip || 'Idle';
    } else clip = 'Idle';
    this.playClip(a, clip, clip === 'Attack' ? 0.1 : 0.3, ts);
    if (a.root.visible) r.mixer.update(dt);
    if (a.stagger > 0) r.body.rotation.z = Math.sin(a.stagger * 30) * 0.08;
    else r.body.rotation.z = 0;
  }

  animate(a, dt) {
    const r = a.rig;
    if (r.isModel) { this.animateModel(a, dt); return; }
    a.root.position.copy(a.pos);
    let d = a.heading - a.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.root.rotation.y += d * Math.min(1, dt * 6);
    // Tilt with terrain slope along heading
    const ahead = this.terrain.heightAt(a.pos.x + Math.sin(a.heading) * 0.6, a.pos.z + Math.cos(a.heading) * 0.6);
    const behind = this.terrain.heightAt(a.pos.x - Math.sin(a.heading) * 0.6, a.pos.z - Math.cos(a.heading) * 0.6);
    r.body.rotation.x = -Math.atan2(ahead - behind, 1.2) * 0.8;

    if (a.sp.hop) {
      // Rabbits bound in arcs, with all four legs together
      a.phase += dt * (a.speed / Math.max(0.05, (a.speed > a.sp.walk * 2 ? 1.1 : 0.45) * r.scale / 0.42)) * Math.PI;
      const arc = Math.abs(Math.sin(a.phase));
      r.ears.forEach((e, i) => { e.rotation.x = Math.sin(performance.now() * 0.004 + i * 2 + a.phase) * 0.12 - arc * 0.4; });
      const moving = Math.min(1, a.speed / a.sp.walk);
      for (const leg of r.legs) leg.hip.rotation.x = (leg.front ? -1 : 1) * arc * 0.8 * moving;
      r.body.position.y = (a.sp.legLen + 0.12) + arc * (a.speed > a.sp.walk * 2 ? 0.55 : 0.18) * moving;
      r.body.rotation.x += (a.speed > 0.2 ? -Math.cos(a.phase) * 0.25 : 0);
      r.tail.rotation.z = 0;
      if (a.stagger > 0) r.body.rotation.z = Math.sin(a.stagger * 30) * 0.12;
      else r.body.rotation.z = 0;
      return;
    }
    const gallop = a.speed > a.sp.walk * 2;
    const amp = Math.min(a.speed / a.sp.walk, 1) * (gallop ? 0.75 : 0.45);
    // Lock the stride to ground speed so feet do not slide: one cycle covers
    // about two swings of the leg's reach
    const reach = a.sp.legLen * r.scale * Math.sin(Math.max(amp, 0.2)) * (gallop ? 4.2 : 2.6);
    a.phase += dt * (a.speed / Math.max(0.05, reach)) * Math.PI * 2;
    for (const leg of r.legs) {
      const ph = gallop ? a.phase + (leg.front ? 0 : Math.PI) + (leg.phase > Math.PI ? 0.3 : 0) : a.phase + leg.phase;
      leg.hip.rotation.x = Math.sin(ph) * amp + (leg.front ? 0 : -0.18);
      // Lift the foot on the forward swing; hind legs keep a backward hock
      const lift = Math.max(0, Math.cos(ph)) * amp * 1.3;
      leg.knee.rotation.x = leg.front ? -lift : 0.32 + lift;
    }
    // Breathing, faster after running
    a.breath = (a.breath || 0) + dt * (gallop ? 9 : a.state === 'flee' || a.state === 'chase' ? 6 : 2.2);
    const br = Math.sin(a.breath) * (gallop ? 0.035 : 0.018);
    r.torso.scale.x = (a.kind === 'wolf' ? 0.95 : a.kind === 'boar' ? 1.25 : 0.9) * (1 + br);
    // Ears flick now and then, and prick up when alarmed
    a.earT = (a.earT ?? Math.random() * 3) - dt;
    if (a.earT < 0) { a.earT = 1.5 + Math.random() * 4; a.earFlick = 0.25; a.earSide = Math.random() < 0.5 ? 0 : 1; }
    a.earFlick = Math.max(0, (a.earFlick || 0) - dt);
    r.ears.forEach((e, i) => {
      const alarm = a.state === 'flee' || a.state === 'chase' ? -0.35 : 0;
      e.rotation.x = alarm + (i === a.earSide ? Math.sin(a.earFlick * 40) * a.earFlick * 2 : 0);
    });
    // Flinch: a sharp jolt of the body and head when hit
    if (a.hurtFlash > 0) {
      a.hurtFlash -= dt;
      const k = Math.max(0, a.hurtFlash) / 0.2;
      r.body.position.x = Math.sin(k * 20) * 0.06 * k;
      r.head.rotation.z = Math.sin(k * 25) * 0.4 * k;
    } else { r.body.position.x = 0; r.head.rotation.z = 0; }
    r.body.position.y = (a.sp.legLen + 0.12) + Math.abs(Math.sin(a.phase)) * (gallop ? 0.08 : 0.02);
    const grazing = a.state === 'idle' && a.kind === 'deer' && Math.sin(a.phase * 0.0 + a.stateTime) > 0;
    const neckBase = a.kind === 'deer' ? 0.5 : 1.1;
    r.neck.rotation.x += ((grazing ? 2.0 : neckBase) - r.neck.rotation.x) * Math.min(1, dt * 2);
    r.tail.rotation.z = Math.sin(performance.now() * 0.006 + a.phase) * 0.2;
    // Wolves carry their tails low and stiff on the hunt
    if (a.kind === 'wolf') r.tail.rotation.x += ((a.state === 'chase' ? -1.7 : -2.3) - r.tail.rotation.x) * Math.min(1, dt * 4);
    // Deer flash the white tail when they bolt
    if (a.kind === 'deer') r.tail.rotation.x += ((a.state === 'flee' ? -0.6 : -2.6) - r.tail.rotation.x) * Math.min(1, dt * 6);
    // Idle animals glance about
    if (a.state === 'idle' || a.state === 'wander') r.neck.rotation.y = Math.sin(performance.now() * 0.0006 + a.phase * 3) * 0.35;
    else r.neck.rotation.y *= 1 - Math.min(1, dt * 5);
    if (a.windup > 0) {
      r.body.position.y -= 0.12;            // crouch, head low
      r.neck.rotation.x += (1.5 - r.neck.rotation.x) * Math.min(1, dt * 10);
    }
    if (a.lunge > 0) {
      a.lunge -= dt;
      r.body.position.z = Math.sin((Math.max(0, a.lunge) / 0.35) * Math.PI) * 0.45;
      r.body.position.y += Math.sin((Math.max(0, a.lunge) / 0.35) * Math.PI) * 0.15;
    } else r.body.position.z = 0;
    if (a.stagger > 0) r.body.rotation.z = Math.sin(a.stagger * 30) * 0.12;
    else r.body.rotation.z = 0;
  }

  // First animal hit along a ray (melee reach or a projectile's path this frame)
  rayHit(origin, dir, maxT) {
    let best = null;
    for (const a of this.animals) {
      if (!a.alive || !a.root.visible) continue;
      if (Math.hypot(a.pos.x - origin.x, a.pos.z - origin.z) > maxT + 3) continue;
      for (const [zone, x, y, z, r] of a.zones()) {
        const ox = origin.x - x, oy = origin.y - y, oz = origin.z - z;
        const b = ox * dir.x + oy * dir.y + oz * dir.z;
        const c = ox * ox + oy * oy + oz * oz - r * r;
        const disc = b * b - c;
        if (disc < 0) continue;
        const t = -b - Math.sqrt(disc);
        const tt = t < 0 && c < 0 ? 0 : t;
        if (tt < 0 || tt > maxT) continue;
        if (!best || tt < best.t || (tt === best.t && zone === 'head')) best = { a, zone, t: tt };
      }
    }
    return best;
  }

  // Apply a wound. sharp: cuts/stabs bleed; blunt blows to the head stun.
  wound(a, damage, zone, { sharp = false } = {}) {
    const dmg = damage * ZONE_MULT[zone];
    a.hp -= dmg;
    a.hurtFlash = 0.2;
    a.stagger = Math.max(a.stagger, sharp ? 0.25 : zone === 'head' ? 0.9 : 0.4);
    a.windup = 0;
    if (sharp) {
      a.bleed += dmg * (zone === 'body' ? 0.03 : 0.02);
      if (zone === 'body') a.bodyHits++;
    }
    if (zone === 'legs' && dmg >= 8) a.crippled = true;
    for (let i = 0; i < (sharp ? 3 : 1); i++) this.dropBlood(a.pos.x, a.pos.z, 0.08 + Math.random() * 0.06);
    if (a.hp <= 0) { this.kill(a); return true; }
    if (a.sp.prey) { a.state = 'flee'; a.stateTime = 25; a.targetSpeed = a.sp.run; }
    else a.state = 'chase';
    return false;
  }

  nearestCarcass(pos, r) {
    for (const a of this.animals) {
      if (a.alive || a.harvested) continue;
      if (Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < r) return a;
    }
    return null;
  }
}
