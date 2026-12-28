// Small signs of life around the player: footprints in sand and mud,
// leaves and pollen on the wind, butterflies over flowers by day, fireflies
// at dusk, birds wheeling overhead and ripples where you wade.
import * as THREE from 'three';
import { WATER_LEVEL } from './terrain.js';

const FOOTPRINTS = 140, MOTES = 90, FLIES = 40, BUTTERFLIES = 10, BIRDS = 7, RIPPLES = 24;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const rand = (a, b) => a + Math.random() * (b - a);

export class Ambient {
  constructor(scene, terrain) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Footprints: a dark oval pressed into the ground
    const fpGeo = new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2);
    fpGeo.scale(0.11, 1, 0.24);
    this.fpMat = new THREE.MeshBasicMaterial({ color: 0x1a120a, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.fp = new THREE.InstancedMesh(fpGeo, this.fpMat, FOOTPRINTS);
    this.fp.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fp.frustumCulled = false;
    this.fpData = [];
    this.fpNext = 0;
    for (let i = 0; i < FOOTPRINTS; i++) { this.fp.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.fpData.push({ life: 0 }); }
    this.group.add(this.fp);
    this.stepDist = 0;
    this.side = 1;

    // Leaves and pollen drifting on the wind
    const leafGeo = new THREE.PlaneGeometry(0.07, 0.045);
    this.leafMat = new THREE.MeshLambertMaterial({ color: 0xa08a3a, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    this.leaves = new THREE.InstancedMesh(leafGeo, this.leafMat, MOTES);
    this.leaves.frustumCulled = false;
    const leafCols = [0x8a7a30, 0xa0702a, 0x6f7a2c, 0xb58a3a, 0x7d5a24];
    this.leafData = [];
    for (let i = 0; i < MOTES; i++) {
      this.leaves.setColorAt(i, new THREE.Color(leafCols[i % leafCols.length]));
      this.leafData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: rand(2, 7), ph: rand(0, 6.28), life: 0 });
    }
    this.group.add(this.leaves);

    // Fireflies: soft glowing points
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g2 = c.getContext('2d');
    const grd = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,220,1)'); grd.addColorStop(0.25, 'rgba(230,255,140,0.7)'); grd.addColorStop(1, 'rgba(180,255,80,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 32, 32);
    this.flyMat = new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xd8ff7a, opacity: 0 });
    this.flies = new THREE.Points(flyGeo, this.flyMat);
    this.flies.frustumCulled = false;
    this.flyData = Array.from({ length: FLIES }, () => ({ p: new THREE.Vector3(), ph: rand(0, 6.28), sp: rand(0.4, 1.1), blink: rand(0, 6.28) }));
    this.group.add(this.flies);

    // Butterflies: two wings hinged on a body line
    this.butterflies = [];
    const wingGeo = new THREE.PlaneGeometry(0.06, 0.05).translate(0.03, 0, 0);
    const bCols = [0xf2efe4, 0xe8b030, 0xd86a2a, 0x9ab0e0, 0xf0d860];
    for (let i = 0; i < BUTTERFLIES; i++) {
      const mat = new THREE.MeshLambertMaterial({ color: bCols[i % bCols.length], side: THREE.DoubleSide });
      const b = new THREE.Group();
      const l = new THREE.Mesh(wingGeo, mat), r = new THREE.Mesh(wingGeo, mat);
      r.scale.x = -1;
      b.add(l, r);
      b.visible = false;
      this.group.add(b);
      this.butterflies.push({ obj: b, l, r, p: new THREE.Vector3(), home: new THREE.Vector3(), ph: rand(0, 6.28), life: 0 });
    }

    // Birds: dark gliding silhouettes
    this.birds = [];
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 0, 0.12, -0.55, 0.06, -0.12, 0, 0, -0.1,
      0, 0, 0.12, 0, 0, -0.1, 0.55, 0.06, -0.12,
    ]), 3));
    birdGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2e, side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < BIRDS; i++) {
      const m = new THREE.Mesh(birdGeo.clone(), birdMat);
      m.scale.setScalar(rand(1.2, 1.8));
      this.group.add(m);
      this.birds.push({ m, r: rand(30, 70), h: rand(35, 70), a: rand(0, 6.28), w: rand(0.12, 0.25) * (Math.random() < 0.5 ? 1 : -1), ph: rand(0, 6.28), cx: 0, cz: 0 });
    }

    // Ripples: expanding rings on the water where you wade
    const ringGeo = new THREE.RingGeometry(0.85, 1, 24).rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
    this.rings = [];
    for (let i = 0; i < RIPPLES; i++) {
      const m = new THREE.Mesh(ringGeo, this.ringMat.clone());
      m.visible = false;
      this.group.add(m);
      this.rings.push({ m, life: 0 });
    }
    this.ringNext = 0;
    this.rippleDist = 0;
    this.time = 0;
  }

  // Surfaces that keep a print: sand near the shore, mud, and snow
  printable(x, z) {
    const y = this.terrain.heightAt(x, z);
    return y > WATER_LEVEL - 0.05 && y < WATER_LEVEL + 2.6;
  }

  addFootprint(x, z, yaw, side) {
    const ox = Math.cos(yaw) * 0.12 * side, oz = -Math.sin(yaw) * 0.12 * side;
    const px = x + ox, pz = z + oz;
    if (!this.printable(px, pz)) return;
    const i = this.fpNext; this.fpNext = (this.fpNext + 1) % FOOTPRINTS;
    const d = this.fpData[i];
    d.life = 1; d.x = px; d.z = pz; d.y = this.terrain.heightAt(px, pz) + 0.02; d.yaw = yaw;
    this.fpDirty = true;
  }

  ripple(x, z, size = 1) {
    const r = this.rings[this.ringNext]; this.ringNext = (this.ringNext + 1) % RIPPLES;
    r.life = 1; r.size = size;
    r.m.position.set(x, WATER_LEVEL + 0.03, z);
    r.m.visible = true;
  }

  update(dt, { player, daylight, wind = 1, windX = 0, windZ = 0, rain = 0, camera }) {
    this.time += dt;
    const t = this.time;
    const P = player.pos;

    // ---- footprints and ripples from walking ----
    const moved = Math.hypot(player.vel.x, player.vel.z) * dt;
    if (player.onGround && !player.swimming && moved > 0) {
      this.stepDist += moved;
      if (this.stepDist > 0.72) { this.stepDist = 0; this.side = -this.side; this.addFootprint(P.x, P.z, player.yaw, this.side); }
    }
    const depth = WATER_LEVEL - this.terrain.heightAt(P.x, P.z);
    if (depth > 0.05 && moved > 0) {
      this.rippleDist += moved;
      if (this.rippleDist > 0.6) { this.rippleDist = 0; this.ripple(P.x, P.z, player.swimming ? 1.4 : 1); }
    }
    if (rain > 0.2 && Math.random() < dt * rain * 14) this.ripple(P.x + rand(-12, 12), P.z + rand(-12, 12), 0.5);
    for (const r of this.rings) {
      if (!r.visible && r.life <= 0) continue;
      r.life -= dt * 0.9;
      if (r.life <= 0) { r.m.visible = false; continue; }
      const k = 1 - r.life;
      if (this.terrain.heightAt(r.m.position.x, r.m.position.z) > WATER_LEVEL) { r.m.visible = false; r.life = 0; continue; }
      r.m.scale.setScalar((0.15 + k * 1.1) * r.size);
      r.m.material.opacity = r.life * 0.32;
    }
    // Prints fade over a few minutes and wash away under rain
    const fade = dt / 150 * (1 + rain * 4);
    let any = false;
    for (let i = 0; i < FOOTPRINTS; i++) {
      const d = this.fpData[i];
      if (d.life <= 0) continue;
      d.life -= fade;
      any = true;
      const s = d.life <= 0 ? 0 : Math.min(1, d.life * 3);
      _q.setFromEuler(_e.set(0, d.yaw, 0));
      _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(s, 1, s));
      this.fp.setMatrixAt(i, _m);
    }
    if (any || this.fpDirty) { this.fp.instanceMatrix.needsUpdate = true; this.fpDirty = false; }

    // ---- leaves and pollen on the wind ----
    const day = daylight;
    const leafN = Math.round(MOTES * Math.min(1, 0.25 + wind / 12) * (day > 0.15 ? 1 : 0.3));
    const wx = windX || 1, wz = windZ || 0;
    const wl = Math.hypot(wx, wz) || 1;
    for (let i = 0; i < MOTES; i++) {
      const L = this.leafData[i];
      if (i >= leafN) { if (L.life > 0) { L.life = 0; this.leaves.setMatrixAt(i, _m.makeScale(0, 0, 0)); } continue; }
      if (L.life <= 0 || L.p.distanceToSquared(P) > 26 * 26) {
        // Respawn upwind of the player
        L.p.set(P.x - wx / wl * rand(5, 20) + rand(-14, 14), 0, P.z - wz / wl * rand(5, 20) + rand(-14, 14));
        L.p.y = Math.max(this.terrain.heightAt(L.p.x, L.p.z), WATER_LEVEL) + rand(0.3, 4);
        L.life = rand(6, 14);
      }
      L.life -= dt;
      const sp = 0.25 + wind * 0.12;
      L.p.x += (wx / wl * sp + Math.sin(t * 1.3 + L.ph) * 0.4) * dt;
      L.p.z += (wz / wl * sp + Math.cos(t * 1.1 + L.ph) * 0.4) * dt;
      L.p.y += (Math.sin(t * 2 + L.ph) * 0.3 - 0.15) * dt;
      const g = Math.max(this.terrain.heightAt(L.p.x, L.p.z), WATER_LEVEL) + 0.05;
      if (L.p.y < g) L.p.y = g;
      _q.setFromEuler(_e.set(t * L.spin + L.ph, t * L.spin * 0.7, L.ph));
      const s = Math.min(1, L.life);
      _m.compose(L.p, _q, _s.set(s, s, s));
      this.leaves.setMatrixAt(i, _m);
    }
    this.leaves.instanceMatrix.needsUpdate = true;
    this.leaves.count = MOTES;

    // ---- fireflies: dusk and night, not in rain ----
    const flyOn = Math.max(0, Math.min(1, (0.35 - day) * 4)) * (1 - Math.min(1, rain * 2));
    this.flyMat.opacity += (flyOn - this.flyMat.opacity) * Math.min(1, dt * 2);
    this.flies.visible = this.flyMat.opacity > 0.01;
    if (this.flies.visible) {
      const pos = this.flies.geometry.attributes.position;
      for (let i = 0; i < FLIES; i++) {
        const F = this.flyData[i];
        if (F.p.distanceToSquared(P) > 22 * 22 || F.p.y === 0) {
          F.p.set(P.x + rand(-18, 18), 0, P.z + rand(-18, 18));
          const g = this.terrain.heightAt(F.p.x, F.p.z);
          F.p.y = g > WATER_LEVEL + 0.5 ? g + rand(0.4, 1.8) : -999;
        }
        F.p.x += Math.sin(t * F.sp + F.ph) * 0.35 * dt;
        F.p.z += Math.cos(t * F.sp * 0.8 + F.ph) * 0.35 * dt;
        F.p.y += Math.sin(t * F.sp * 1.7 + F.ph) * 0.15 * dt;
        const on = Math.sin(t * 1.6 + F.blink) > 0.2;
        pos.setXYZ(i, F.p.x, on ? F.p.y : -999, F.p.z);
      }
      pos.needsUpdate = true;
    }

    // ---- butterflies: clear days, low wind ----
    const bOn = day > 0.55 && rain < 0.05 && wind < 10;
    for (const B of this.butterflies) {
      if (!bOn) { B.obj.visible = false; B.life = 0; continue; }
      if (B.life <= 0 || B.p.distanceToSquared(P) > 30 * 30) {
        const x = P.x + rand(-16, 16), z = P.z + rand(-16, 16);
        const g = this.terrain.heightAt(x, z);
        if (g < WATER_LEVEL + 1.5) continue;
        B.home.set(x, g + 0.6, z);
        B.p.copy(B.home);
        B.life = rand(20, 50);
      }
      B.life -= dt;
      B.ph += dt;
      B.p.set(
        B.home.x + Math.sin(B.ph * 0.7) * 1.8 + Math.sin(B.ph * 2.3) * 0.3,
        B.home.y + Math.sin(B.ph * 1.9) * 0.35 + 0.2,
        B.home.z + Math.cos(B.ph * 0.5) * 1.8 + Math.cos(B.ph * 2.9) * 0.3);
      B.obj.position.copy(B.p);
      B.obj.rotation.y = Math.atan2(Math.cos(B.ph * 0.7), -Math.sin(B.ph * 0.5)) ;
      const flap = Math.sin(B.ph * 22) * 1.1;
      B.l.rotation.z = 0.2 + flap; B.r.rotation.z = -0.2 - flap;
      B.obj.visible = true;
    }

    // ---- birds: high, slow circles by day ----
    const birdOn = day > 0.35 && rain < 0.4;
    for (const B of this.birds) {
      B.m.visible = birdOn;
      if (!birdOn) continue;
      if (Math.hypot(B.cx - P.x, B.cz - P.z) > 160) { B.cx = P.x + rand(-80, 80); B.cz = P.z + rand(-80, 80); }
      B.a += B.w * dt;
      const x = B.cx + Math.cos(B.a) * B.r, z = B.cz + Math.sin(B.a) * B.r;
      B.m.position.set(x, Math.max(this.terrain.heightAt(x, z), WATER_LEVEL) + B.h + Math.sin(t * 0.3 + B.ph) * 3, z);
      B.m.rotation.set(0, -B.a + (B.w > 0 ? 0 : Math.PI), B.w > 0 ? -0.25 : 0.25);
      // An occasional flap
      const flap = Math.max(0, Math.sin(t * 0.5 + B.ph) - 0.7) * 3;
      const pos = B.m.geometry.attributes.position;
      const yw = 0.06 + Math.sin(t * 9 + B.ph) * 0.35 * flap;
      pos.setY(1, yw); pos.setY(5, yw);
      pos.needsUpdate = true;
    }
  }
}
