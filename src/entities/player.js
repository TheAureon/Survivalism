// Player movement, physics against terrain/objects, and the FP/TP camera.
import * as THREE from 'three';
import { Character, ViewModel } from './character.js';
import { WATER_LEVEL, HALF } from '../world/terrain.js';
import { clamp } from '../noise.js';

const EYE = 1.65;
const RADIUS = 0.35;
const GRAVITY = 22;
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

export class Player {
  constructor(scene, camera, terrain, vegetation, spawn) {
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.veg = vegetation;
    this.pos = spawn.clone();
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = -0.05;
    this.onGround = true;
    this.swimming = false;
    this.headUnderwater = false;
    this.mode = 'fp';
    this.tpDistance = 4.2;
    this.camDist = this.tpDistance;
    this.sprinting = false;
    this.speed = 0;
    this.facing = this.yaw;
    this.stepAcc = 0;
    this.onStep = null;
    this.fallStartY = this.pos.y;
    this.onLand = null;
    this.sensitivity = 0.0022;
    this.lookDelta = new THREE.Vector2();

    this.character = new Character();
    scene.add(this.character.root);
    this.viewModel = new ViewModel(camera);
    this.setMode('fp');
  }

  setMode(mode) {
    this.mode = mode;
    // In first person the body only renders into the shadow map (layer 1)
    this.character.setLayer(mode === 'fp' ? 1 : 0);
    this.viewModel.group.visible = mode === 'fp';
  }

  toggleMode() { this.setMode(this.mode === 'fp' ? 'tp' : 'fp'); }

  setHeld(type) {
    this.character.setHeld(type);
    this.viewModel.setHeld(type);
  }

  respawn(spawn) {
    this.raft = null;
    this.pos.copy(spawn);
    this.vel.set(0, 0, 0);
    this.fallStartY = spawn.y;
  }

  lookDir(target = new THREE.Vector3()) {
    return target.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
  }

  get eye() { return _v.set(this.pos.x, this.pos.y + EYE, this.pos.z); }

  update(dt, input, stats) {
    // ---- look ----
    if (input.locked) {
      this.yaw -= input.mouse.dx * this.sensitivity;
      this.pitch -= input.mouse.dy * this.sensitivity;
      this.pitch = clamp(this.pitch, -1.5, 1.5);
      this.lookDelta.set(input.mouse.dx, input.mouse.dy);
    } else this.lookDelta.set(0, 0);

    if (this.raft) { this.ride(dt, input, stats); return; }

    // ---- movement input ----
    _fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(-_fwd.z, 0, _fwd.x);
    _wish.set(0, 0, 0);
    if (input.down('KeyW')) _wish.add(_fwd);
    if (input.down('KeyS')) _wish.sub(_fwd);
    if (input.down('KeyD')) _wish.add(_right);
    if (input.down('KeyA')) _wish.sub(_right);
    if (this.sleeping) _wish.set(0, 0, 0);
    const moving = _wish.lengthSq() > 0;
    if (moving) _wish.normalize();

    const groundH = this.groundHeight(this.pos.x, this.pos.z);
    const waterDepth = WATER_LEVEL - groundH;
    const wasSwimming = this.swimming;
    this.swimming = waterDepth > 1.3 && this.pos.y < WATER_LEVEL - 1.0;
    if (this.swimming && !wasSwimming) this.onSplash?.(this.vel.y < -4);

    const wantSprint = input.down('ShiftLeft') || input.down('ShiftRight');
    this.sprinting = wantSprint && moving && stats.canSprint && !this.swimming && input.down('KeyW') && !this.sleeping && !this.blocking && !this.aiming;
    let maxSpeed = this.swimming ? 2.6 : this.sprinting ? 7.5 : 4.2;
    if (!this.swimming && waterDepth > 0.4) maxSpeed *= 0.65; // wading
    maxSpeed *= stats.speedFactor;
    if (this.blocking || this.aiming) maxSpeed *= 0.55;

    // Slope slows uphill movement
    if (this.onGround && moving) {
      this.terrain.normalAt(this.pos.x, this.pos.z, _n);
      const uphill = -(_n.x * _wish.x + _n.z * _wish.z);
      if (uphill > 0.35) maxSpeed *= clamp(1 - (uphill - 0.35) * 2.2, 0.15, 1);
    }

    const accel = this.onGround || this.swimming ? 14 : 3;
    const target = _wish.multiplyScalar(maxSpeed);
    this.vel.x += (target.x - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (target.z - this.vel.z) * Math.min(1, accel * dt);

    if (this.swimming) {
      const surf = WATER_LEVEL - 1.35;
      this.vel.y += (surf - this.pos.y) * 4 * dt - this.vel.y * 3 * dt;
      if (input.down('Space')) this.vel.y += 6 * dt;
      this.onGround = false;
    } else {
      this.vel.y -= GRAVITY * dt;
      if (this.onGround && input.hit('Space') && stats.stamina > 5 && stats.canJump && !this.sleeping) {
        this.vel.y = 7.2;
        this.onGround = false;
        stats.stamina -= 6;
        this.fallStartY = this.pos.y;
      }
    }

    // ---- integrate ----
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.veg.collide(this.pos, RADIUS);
    this.extraCollide?.(this.pos, RADIUS);
    this.pos.x = clamp(this.pos.x, -HALF + 5, HALF - 5);
    this.pos.z = clamp(this.pos.z, -HALF + 5, HALF - 5);
    this.pos.y += this.vel.y * dt;

    const h = this.groundHeight(this.pos.x, this.pos.z);
    const wasGround = this.onGround;
    if (this.pos.y <= h) {
      if (!wasGround && !this.swimming) {
        const fall = this.fallStartY - h;
        this.onLand?.(fall, -this.vel.y);
      }
      this.pos.y = h;
      this.vel.y = Math.max(0, this.vel.y);
      this.onGround = true;
    } else if (wasGround && this.vel.y <= 0 && this.pos.y - h < 0.45 && !this.swimming) {
      this.pos.y = h; // stick to ground when walking downhill
      this.vel.y = 0;
    } else {
      if (wasGround) this.fallStartY = this.pos.y;
      this.onGround = false;
    }
    if (this.swimming) this.fallStartY = this.pos.y;
    if (!this.onGround && this.vel.y > 0) this.fallStartY = Math.max(this.fallStartY, this.pos.y);

    this.speed = Math.hypot(this.vel.x, this.vel.z);

    // Footsteps
    if ((this.onGround || this.swimming) && this.speed > 0.5) {
      this.stepAcc += this.speed * dt;
      const stride = this.sprinting ? 1.5 : 1.0;
      if (this.stepAcc > stride) {
        this.stepAcc = 0;
        this.onStep?.(this.swimming || waterDepth > 0.2 ? 'water' : 'ground', this.sprinting);
      }
    }

    this.updateBody(dt);
    this.updateCamera(dt);
    this.headUnderwater = this.camera.position.y < WATER_LEVEL - 0.05;
  }

  // On a raft: W/S paddle, A/D steer; the player stands on the deck
  ride(dt, input, stats) {
    const r = this.raft;
    let thrust = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const steer = (input.down('KeyA') ? 1 : 0) - (input.down('KeyD') ? 1 : 0);
    if (this.sleeping) thrust = 0;
    // Paddling is steady work: it slowly draws stamina, and an exhausted
    // paddler barely makes way
    if (thrust) { stats.stamina = Math.max(0, stats.stamina - 1.1 * dt); stats.staminaDelay = 0.6; }
    const power = (stats.stamina > 1 ? 1 : 0.3) * Math.max(0.5, stats.speedFactor);
    const scraped = r.paddle(dt, thrust, steer, power);
    if (scraped) this.onScrape?.();
    r.update(dt, 1);
    this.pos.set(r.x, r.deckY, r.z);
    this.vel.set(r.fwdX * r.speed, 0, r.fwdZ * r.speed);
    this.onGround = true;
    this.swimming = false;
    this.sprinting = false;
    this.fallStartY = this.pos.y;
    this.speed = 0;
    this.facing = r.yaw + Math.PI;
    if (thrust) {
      this.stepAcc += dt;
      if (this.stepAcc > 1.1) { this.stepAcc = 0; this.onStep?.('water', false); }
    }
    this.updateBody(dt);
    this.updateCamera(dt);
    this.headUnderwater = false;
  }

  groundHeight(x, z) {
    return Math.max(this.terrain.heightAt(x, z), this.veg.supportHeight(x, z));
  }

  updateBody(dt) {
    const ch = this.character;
    ch.root.position.copy(this.pos);
    if (this.swimming) ch.root.position.y += 0.3;
    // Face movement direction in third person, camera direction when attacking or in FP
    let targetYaw = this.facing;
    if (this.mode === 'fp' || ch.attack > 0) targetYaw = this.yaw + Math.PI;
    else if (this.speed > 0.3) targetYaw = Math.atan2(this.vel.x, this.vel.z);
    let d = targetYaw - this.facing;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.facing += d * Math.min(1, dt * 12);
    ch.root.rotation.y = this.facing;
    ch.update(dt, { speed: this.speed, onGround: this.onGround, swimming: this.swimming, yaw: this.yaw });
    this.viewModel.update(dt, { speed: this.speed, onGround: this.onGround, lookDelta: this.lookDelta, sprinting: this.sprinting, vy: this.vel.y });
  }

  updateCamera(dt) {
    const cam = this.camera;
    if (this.mode === 'fp') {
      let bob = this.onGround ? Math.sin(this.character.phase * 2) * 0.03 * Math.min(this.speed / 4, 1.5) : 0;
      if (this.limp && this.speed > 0.3) bob -= Math.max(0, Math.sin(this.character.phase)) * 0.07;
      if (this.sleeping) bob = -1.35;
      cam.position.set(this.pos.x, this.pos.y + EYE + bob + (this.swimming ? 0.25 : 0), this.pos.z);
      cam.rotation.set(this.pitch, this.yaw, (this.sway || 0) * Math.sin(performance.now() * 0.0007) * 0.03, 'YXZ');
      return;
    }
    // Third person: orbit behind over the right shoulder, pulled in by terrain / trees
    const pivot = _v.set(this.pos.x, this.pos.y + 1.6 + (this.swimming ? 0.3 : 0), this.pos.z);
    const dir = this.lookDir(new THREE.Vector3());
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const shoulder = pivot.clone().addScaledVector(right, 0.55);
    let want = this.tpDistance;
    // March along the ray to find the first obstruction
    for (let d = 0.5; d <= want + 0.5; d += 0.25) {
      const px = shoulder.x - dir.x * d, py = shoulder.y - dir.y * d, pz = shoulder.z - dir.z * d;
      if (py < this.terrain.heightAt(px, pz) + 0.35) { want = Math.min(want, Math.max(0.6, d - 0.3)); break; }
      const hits = this.veg.query(px, pz, 4.5, _hits);
      if (hits.some((o) => blocksCamera(o, px, py, pz))) { want = Math.min(want, Math.max(0.6, d - 0.3)); break; }
    }
    this.camDist += (want - this.camDist) * Math.min(1, dt * (want < this.camDist ? 20 : 4));
    cam.position.copy(shoulder).addScaledVector(dir, -this.camDist);
    const minY = this.terrain.heightAt(cam.position.x, cam.position.z) + 0.3;
    if (cam.position.y < minY) cam.position.y = minY;
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

// Whether a point is inside a tree's trunk or its canopy of leaves
const CANOPY = { pine: [2.5, 1.4, 10], oak: [3.0, 3.6, 8.6], birch: [1.7, 4.2, 8.6] };
const _hits = [];
function blocksCamera(o, x, y, z) {
  if (o.radius <= 0 || o.kind === 'rock') return false;
  const d = Math.hypot(o.x - x, o.z - z);
  if (d < o.radius + 0.2 && y < o.y + 6 * o.scale) return true;
  const c = CANOPY[o.kind];
  if (!c) return false;
  const lo = o.y + c[1] * o.scale, hi = o.y + c[2] * o.scale;
  if (y < lo || y > hi) return false;
  // Pines taper toward the top
  const r = c[0] * o.scale * (o.kind === 'pine' ? 1 - (y - lo) / (hi - lo) * 0.7 : 1);
  return d < r;
}
