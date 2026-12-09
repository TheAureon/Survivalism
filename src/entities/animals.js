// Wildlife: deer (flee) and wolves (hunt), with procedural quadruped models.
import * as THREE from 'three';
import { HALF, WATER_LEVEL } from '../world/terrain.js';
import { mulberry32 } from '../noise.js';

const SPECIES = {
  deer: {
    color: 0x8a5d3b, belly: 0xd9c2a0, scale: 1.0, bodyLen: 0.95, legLen: 0.78, hp: 40,
    walk: 1.4, run: 9.5, sense: 22, meat: 3, hide: 2,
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
  torso.scale.set(kind === 'wolf' ? 0.95 : 0.9, 1, 1.1);
  body.add(torso);
  const under = mesh(new THREE.CapsuleGeometry(0.18, sp.bodyLen * 0.8, 4, 10), belly);
  under.rotation.x = Math.PI / 2;
  under.position.y = -0.07;
  body.add(under);

  const neck = new THREE.Group();
  neck.position.set(0, 0.1, sp.bodyLen / 2 + 0.1);
  body.add(neck);
  const neckLen = kind === 'deer' ? 0.5 : 0.25;
  const neckMesh = mesh(new THREE.CapsuleGeometry(0.09, neckLen, 4, 8), coat);
  neckMesh.position.y = neckLen / 2;
  neck.add(neckMesh);
  neck.rotation.x = kind === 'deer' ? 0.5 : 1.1;
  const head = new THREE.Group();
  head.position.y = neckLen + 0.05;
  neck.add(head);
  head.rotation.x = kind === 'deer' ? 1.0 : 0.5;
  const skull = mesh(new THREE.SphereGeometry(0.11, 12, 8), coat);
  skull.scale.set(1, 0.95, 1.1);
  head.add(skull);
  const snout = mesh(new THREE.CapsuleGeometry(0.06, 0.18, 4, 8), coat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.03, 0.15);
  head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.03, 6, 4), dark);
  nose.position.set(0, -0.02, 0.27);
  head.add(nose);
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.018, 6, 4), dark);
    eye.position.set(s * 0.07, 0.03, 0.08);
    head.add(eye);
    const ear = mesh(new THREE.ConeGeometry(0.04, kind === 'deer' ? 0.16 : 0.12, 5), coat);
    ear.position.set(s * 0.07, 0.11, -0.02);
    ear.rotation.z = -s * (kind === 'deer' ? 0.9 : 0.25);
    head.add(ear);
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
  const tailLen = kind === 'wolf' ? 0.4 : 0.12;
  const tailMesh = mesh(new THREE.CapsuleGeometry(kind === 'wolf' ? 0.05 : 0.04, tailLen, 4, 6), kind === 'deer' ? belly : coat);
  tailMesh.position.y = -tailLen / 2;
  tail.add(tailMesh);
  tail.rotation.x = kind === 'wolf' ? -2.3 : -2.6;

  const legs = [];
  const lx = 0.13, lz = sp.bodyLen / 2 - 0.02;
  for (const [x, z] of [[lx, lz], [-lx, lz], [lx, -lz], [-lx, -lz]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.05, z);
    body.add(hip);
    const upperLen = sp.legLen * 0.5;
    const upper = mesh(new THREE.CapsuleGeometry(0.055, upperLen, 4, 8), coat);
    upper.position.y = -upperLen / 2;
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -upperLen - 0.02;
    hip.add(knee);
    const lowerLen = sp.legLen * 0.45;
    const lower = mesh(new THREE.CapsuleGeometry(0.035, lowerLen, 4, 6), coat);
    lower.position.y = -lowerLen / 2;
    knee.add(lower);
    const hoof = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 6), dark);
    hoof.position.y = -lowerLen - 0.04;
    knee.add(hoof);
    legs.push({ hip, knee, front: z > 0, phase: (x > 0 ? 0 : Math.PI) + (z > 0 ? 0 : Math.PI * 0.5) });
  }
  root.scale.setScalar(sp.scale * (0.9 + rand() * 0.2));
  return { root, body, neck, head, tail, legs };
}

export class Animal {
  constructor(kind, rand, x, z) {
    this.kind = kind;
    this.sp = SPECIES[kind];
    this.rig = buildQuadruped(kind, rand);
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
  }
}

export class Wildlife {
  constructor(scene, terrain, vegetation, seed = 77) {
    this.scene = scene;
    this.terrain = terrain;
    this.veg = vegetation;
    this.rand = mulberry32(seed);
    this.animals = [];
    for (let i = 0; i < 34; i++) this.spawn('deer');
    for (let i = 0; i < 10; i++) this.spawn('wolf');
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

  // Returns damage dealt to the player this frame
  update(dt, player, env, campfires) {
    let damage = 0;
    this.bites = 0;
    const night = env.isNight;
    const p = player.pos;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      const dx = p.x - a.pos.x, dz = p.z - a.pos.z;
      const dist = Math.hypot(dx, dz);

      // Despawn very far animals and dead ones after a while
      if ((!a.alive && (a.deadTime > 240 || a.harvested)) || dist > 420) {
        this.scene.remove(a.root);
        this.animals.splice(i, 1);
        this.spawn(a.kind, p.x, p.z);
        continue;
      }
      // Skip simulation far away
      a.root.visible = dist < 160;
      if (dist > 200 && a.alive) { a.stateTime -= dt; continue; }

      if (!a.alive) {
        a.deadTime += dt;
        a.speed = 0;
        a.root.rotation.z += (Math.PI / 2 - a.root.rotation.z) * Math.min(1, dt * 6);
        a.root.position.y = a.pos.y + 0.15;
        continue;
      }

      a.stateTime -= dt;
      a.attackCooldown -= dt;
      const nearFire = campfires.some((f) => Math.hypot(f.x - a.pos.x, f.z - a.pos.z) < 12);
      const sneak = player.speed < 2.5 ? 0.6 : player.sprinting ? 1.4 : 1;

      if (a.kind === 'deer') {
        if (dist < a.sp.sense * sneak || a.state === 'flee' && dist < a.sp.sense * 2.2) {
          if (a.state !== 'flee') a.stateTime = 6;
          a.state = 'flee';
          a.heading = Math.atan2(-dx, -dz) + Math.sin(a.phase * 0.3) * 0.4;
          a.targetSpeed = a.sp.run;
        }
      } else {
        const aggro = (night ? 1.6 : 0.7) * a.sp.sense * sneak;
        if (player.alive && !nearFire && (dist < aggro || (a.state === 'chase' && dist < aggro * 2))) {
          a.state = 'chase';
          a.heading = Math.atan2(dx, dz);
          a.targetSpeed = dist > 2 ? a.sp.run : 0;
          if (dist < 2.2 && a.attackCooldown <= 0) {
            a.attackCooldown = 1.3;
            a.lunge = 0.4;
            damage += a.sp.damage;
            this.bites++;
          }
        } else if (a.state === 'chase') {
          a.state = 'idle';
          a.stateTime = 2;
        }
        if (nearFire && dist < 25) {
          a.state = 'flee';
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

      a.speed += (a.targetSpeed - a.speed) * Math.min(1, dt * 3);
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
    return damage;
  }

  animate(a, dt) {
    const r = a.rig;
    a.root.position.copy(a.pos);
    let d = a.heading - a.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.root.rotation.y += d * Math.min(1, dt * 6);
    // Tilt with terrain slope along heading
    const ahead = this.terrain.heightAt(a.pos.x + Math.sin(a.heading) * 0.6, a.pos.z + Math.cos(a.heading) * 0.6);
    const behind = this.terrain.heightAt(a.pos.x - Math.sin(a.heading) * 0.6, a.pos.z - Math.cos(a.heading) * 0.6);
    r.body.rotation.x = -Math.atan2(ahead - behind, 1.2) * 0.8;

    const gallop = a.speed > a.sp.walk * 2;
    a.phase += dt * (a.speed * (gallop ? 1.6 : 3.5) + 0.0001);
    const amp = Math.min(a.speed / a.sp.walk, 1) * (gallop ? 0.75 : 0.45);
    for (const leg of r.legs) {
      const ph = gallop ? a.phase + (leg.front ? 0 : Math.PI) + (leg.phase > Math.PI ? 0.3 : 0) : a.phase + leg.phase;
      leg.hip.rotation.x = Math.sin(ph) * amp;
      leg.knee.rotation.x = (leg.front ? -1 : 1) * Math.max(0, Math.cos(ph)) * amp * 0.9;
    }
    r.body.position.y = (a.sp.legLen + 0.12) + Math.abs(Math.sin(a.phase)) * (gallop ? 0.08 : 0.02);
    const grazing = a.state === 'idle' && a.kind === 'deer' && Math.sin(a.phase * 0.0 + a.stateTime) > 0;
    const neckBase = a.kind === 'deer' ? 0.5 : 1.1;
    r.neck.rotation.x += ((grazing ? 2.0 : neckBase) - r.neck.rotation.x) * Math.min(1, dt * 2);
    r.tail.rotation.z = Math.sin(performance.now() * 0.006 + a.phase) * 0.2;
    if (a.lunge > 0) {
      a.lunge -= dt;
      r.body.position.z = Math.sin((a.lunge / 0.4) * Math.PI) * 0.35;
    } else r.body.position.z = 0;
  }

  // Melee hit test from the player's view ray
  hit(origin, dir, reach, damage) {
    let best = null, bestT = Infinity;
    for (const a of this.animals) {
      if (!a.alive) continue;
      const cx = a.pos.x, cy = a.pos.y + a.sp.legLen * a.sp.scale + 0.1, cz = a.pos.z;
      const ox = cx - origin.x, oy = cy - origin.y, oz = cz - origin.z;
      const t = ox * dir.x + oy * dir.y + oz * dir.z;
      if (t < 0 || t > reach + 0.8) continue;
      const px = origin.x + dir.x * t - cx, py = origin.y + dir.y * t - cy, pz = origin.z + dir.z * t - cz;
      if (px * px + py * py * 2 + pz * pz < 0.8 * 0.8 && t < bestT) { best = a; bestT = t; }
    }
    if (!best) return null;
    best.hp -= damage;
    best.hurtFlash = 0.2;
    if (best.hp <= 0) {
      best.alive = false;
      best.state = 'dead';
    } else if (best.kind === 'deer') {
      best.state = 'flee';
      best.stateTime = 8;
    } else {
      best.state = 'chase';
    }
    return best;
  }

  nearestCarcass(pos, r) {
    for (const a of this.animals) {
      if (a.alive || a.harvested) continue;
      if (Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < r) return a;
    }
    return null;
  }
}
