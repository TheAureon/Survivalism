// Trees, bushes, rocks and ground pickups as instanced meshes, plus a spatial
// index used for collisions and interaction.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, SimplexNoise, smoothstep } from '../noise.js';
import { HALF } from './terrain.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _fm = new THREE.Matrix4(), _fm2 = new THREE.Matrix4();

function colorize(geo, color, jitter, rand) {
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const l = 1 - jitter + rand() * jitter * 2;
    arr[i * 3] = c.r * l; arr[i * 3 + 1] = c.g * l; arr[i * 3 + 2] = c.b * l;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function jitterVerts(geo, amount, rand, keepBottom = false) {
  // Displace shared positions consistently so the mesh stays watertight
  const pos = geo.attributes.position;
  const map = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = map.get(key);
    if (!d) { d = [(rand() - 0.5) * amount, (rand() - 0.5) * amount, (rand() - 0.5) * amount]; map.set(key, d); }
    if (keepBottom && pos.getY(i) < 0.01) continue;
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function stripToPosNormUv(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.color) colorize(g, 0xffffff, 0, Math.random);
  return g;
}

// Foliage made of alpha-tested cards. Normals point away from the canopy
// centre so the canopy shades like a soft volume instead of flat planes.
function cardsGeometry(cards, center, radii, tint, rand) {
  const parts = [];
  for (const c of cards) {
    const g = new THREE.PlaneGeometry(c.w, c.h);
    if (c.pre) c.pre(g);
    g.applyMatrix4(c.matrix);
    const pos = g.attributes.position, nor = g.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).sub(center);
      const out = _p.clone().divide(radii);
      const shell = Math.min(1, out.length());
      _p.set(out.x, out.y * 0.8 + 0.45, out.z).normalize();
      nor.setXYZ(i, _p.x, _p.y, _p.z);
      const l = (0.55 + shell * 0.45) * (0.85 + rand() * 0.3);
      col[i * 3] = tint.r * l; col[i * 3 + 1] = tint.g * l; col[i * 3 + 2] = tint.b * l;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(stripToPosNormUv(g));
  }
  return mergeGeometries(parts);
}

function canopy(rand, center, radii, count, size, tint) {
  const cards = [];
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    if (v.lengthSq() > 1) { i--; continue; }
    v.normalize().multiplyScalar(Math.pow(rand(), 0.35)).multiply(radii).add(center);
    const m = new THREE.Matrix4().compose(v,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI)),
      new THREE.Vector3(1, 1, 1));
    const s = size * (0.75 + rand() * 0.5);
    cards.push({ w: s, h: s, matrix: m });
  }
  return cardsGeometry(cards, center, radii, tint, rand);
}

function pineGeometry(rand) {
  const trunk = new THREE.CylinderGeometry(0.12, 0.32, 10, 8, 4, true);
  trunk.translate(0, 5, 0);
  const cards = [];
  const whorls = 12;
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls;
    const y = 2.9 + t * 7.4;
    const L = 3.0 * Math.pow(1 - t, 0.9) + 0.5;
    const n = 6 + (rand() * 2 | 0);
    for (let b = 0; b < n; b++) {
      const yaw = (b / n) * Math.PI * 2 + rand() * 0.5 + w;
      const droop = 0.25 + rand() * 0.25 + (1 - t) * 0.15;
      for (const roll of [0, Math.PI / 2.6]) {
        const m = new THREE.Matrix4()
          .makeRotationY(yaw)
          .multiply(new THREE.Matrix4().makeRotationZ(-droop))
          .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + roll));
        m.setPosition(0, y + (rand() - 0.5) * 0.3, 0);
        cards.push({ w: L, h: L * 0.7, matrix: m, pre: (g) => g.translate(L / 2 - 0.05, 0, 0) });
      }
    }
  }
  // Crown
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Matrix4().makeRotationY(i * Math.PI / 3);
    m.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    m.setPosition(0, 10.4, 0);
    cards.push({ w: 1.6, h: 0.9, matrix: m });
  }
  const tint = new THREE.Color().setHSL(0.3 + rand() * 0.04, 0.35, 0.55);
  const foliage = cardsGeometry(cards, new THREE.Vector3(0, 5.5, 0), new THREE.Vector3(3, 6, 3), tint, rand);
  return mergeGeometries([stripToPosNormUv(trunk), foliage], true);
}

function oakGeometry(rand) {
  const parts = [new THREE.CylinderGeometry(0.22, 0.42, 5, 9, 3, true).translate(0, 2.5, 0)];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.CylinderGeometry(0.06, 0.15, 3.0, 6, 1, true);
    b.translate(0, 1.5, 0);
    b.rotateZ(0.5 + rand() * 0.5);
    b.rotateY(i * Math.PI * 0.4 + rand());
    b.translate(0, 3.6 + rand() * 1.2, 0);
    parts.push(b);
  }
  const wood = mergeGeometries(parts.map(stripToPosNormUv));
  const tint = new THREE.Color().setHSL(0.24 + rand() * 0.04, 0.45, 0.6);
  const leaves = canopy(rand, new THREE.Vector3(0, 6.8, 0), new THREE.Vector3(3.4, 2.4, 3.4), 90, 2.6, tint);
  return mergeGeometries([wood, leaves], true);
}

function birchGeometry(rand) {
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, 9, 8, 3, true).translate(0, 4.5, 0);
  colorize(trunk, 0xe8e4da, 0.1, rand);
  const tint = new THREE.Color().setHSL(0.19 + rand() * 0.03, 0.55, 0.68);
  const leaves = canopy(rand, new THREE.Vector3(0, 6.6, 0), new THREE.Vector3(1.8, 2.8, 1.8), 55, 1.9, tint);
  return mergeGeometries([stripToPosNormUv(trunk), leaves], true);
}

function rockGeometry(rand, noise, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const sx = 0.8 + rand() * 0.6, sy = 0.5 + rand() * 0.4, sz = 0.8 + rand() * 0.6;
  const o = rand() * 100;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const n = noise.fbm(_p.x * 1.3 + o, _p.z * 1.3 + _p.y * 0.9, 3) * 0.28 + noise.noise2D(_p.x * 4 + o, _p.y * 4) * 0.05;
    _p.multiplyScalar(1 + n);
    _p.set(_p.x * sx, Math.max(_p.y * sy, -0.25), _p.z * sz);
    pos.setXYZ(i, _p.x, _p.y, _p.z);
  }
  g.computeVertexNormals();
  return stripToPosNormUv(g);
}

function bushGeometry(rand) {
  const tint = new THREE.Color().setHSL(0.27, 0.4, 0.5);
  return canopy(rand, new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(0.75, 0.55, 0.75), 22, 0.9, tint);
}

function berriesGeometry(rand) {
  const list = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.IcosahedronGeometry(0.045, 0);
    const a = rand() * Math.PI * 2, e = rand() * 1.2;
    const r = 0.6 + rand() * 0.15;
    g.translate(Math.cos(a) * Math.cos(e) * r, 0.5 + Math.sin(e) * r * 0.7, Math.sin(a) * Math.cos(e) * r);
    list.push(stripToPosNormUv(g));
  }
  return mergeGeometries(list);
}

// Patches the leaf material so foliage sways in the wind.
function addWind(material, strength, timeUniform) {
  material.customProgramCacheKey = () => 'wind' + strength;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float ph = ip.x * 0.07 + ip.z * 0.05;
          float h = max(transformed.y - 2.0, 0.0);
          float w = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.25;
          transformed.x += w * h * h * ${strength.toFixed(4)};
          transformed.z += cos(uTime * 1.1 + ph) * h * h * ${(strength * 0.6).toFixed(4)};
          transformed += sin(uTime * 7.0 + position.x * 3.0 + position.y * 2.0 + ph) * 0.025 * min(h + 0.5, 1.0);
        }`);
    // Card normals are already outward-facing: do not flip them on back faces
    shader.fragmentShader = shader.fragmentShader.replace('normal *= faceDirection;', '');
  };
}

export class Vegetation {
  constructor(scene, terrain, textures, seed = 1234) {
    this.scene = scene;
    this.terrain = terrain;
    this.time = { value: 0 };
    this.objects = [];
    this.falling = [];
    this.grid = new Map();
    this.cellSize = 12;
    const rand = mulberry32(seed);
    const noise = new SimplexNoise(mulberry32(seed + 5));
    this.rand = rand;

    const bark = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.95, vertexColors: true });
    const birchBark = new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true });
    const leafOpts = { vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.45 };
    const leaves = new THREE.MeshStandardMaterial({ ...leafOpts, map: textures.leaves });
    addWind(leaves, 0.0018, this.time);
    const leaves2 = new THREE.MeshStandardMaterial({ ...leafOpts, map: textures.leaves });
    addWind(leaves2, 0.004, this.time);
    const needles = new THREE.MeshStandardMaterial({ ...leafOpts, map: textures.needles });
    addWind(needles, 0.0015, this.time);
    const rockMat = new THREE.MeshStandardMaterial({ map: textures.rock, roughness: 0.92, vertexColors: true });
    rockMat.color.setRGB(0.95, 0.95, 0.95);
    const bushMat = leaves2;
    const berryMat = new THREE.MeshStandardMaterial({ color: 0x9b1020, roughness: 0.35 });

    // ---------- placement ----------
    const candidates = { pine: [], oak: [], birch: [], rock: [], bush: [], stick: [], stone: [] };
    const area = (HALF / 500) ** 2; // keep density when the map grows
    const tryPlace = (n, fn) => {
      for (let i = 0; i < n * area; i++) {
        const x = (rand() * 2 - 1) * HALF * 0.95, z = (rand() * 2 - 1) * HALF * 0.95;
        fn(x, z);
      }
    };
    tryPlace(60000, (x, z) => {
      const h = terrain.heightAt(x, z);
      if (h < 3 || h > 62) return;
      const slope = terrain.slopeAt(x, z);
      if (slope > 0.3) return;
      const forest = noise.fbm(x * 0.006, z * 0.006, 3) * 0.5 + 0.5;
      const density = smoothstep(0.42, 0.7, forest);
      if (rand() > density * 0.22) return;
      const pineBias = smoothstep(18, 40, h) + (noise.noise2D(x * 0.004 + 9, z * 0.004) * 0.5);
      const r = rand();
      if (r < 0.35 + pineBias * 0.5) candidates.pine.push([x, z]);
      else if (r < 0.8) candidates.oak.push([x, z]);
      else candidates.birch.push([x, z]);
    });
    tryPlace(5000, (x, z) => {
      const h = terrain.heightAt(x, z);
      if (h < 0.5) return;
      const slope = terrain.slopeAt(x, z);
      if (rand() < 0.25 + slope) candidates.rock.push([x, z]);
    });
    tryPlace(7000, (x, z) => {
      const h = terrain.heightAt(x, z);
      if (h < 3 || h > 40 || terrain.slopeAt(x, z) > 0.25) return;
      if (rand() < 0.45) candidates.bush.push([x, z]);
    });
    tryPlace(9000, (x, z) => {
      const h = terrain.heightAt(x, z);
      if (h < 1.5 || h > 50 || terrain.slopeAt(x, z) > 0.3) return;
      if (rand() < 0.35) candidates.stick.push([x, z]);
      else if (rand() < 0.3) candidates.stone.push([x, z]);
    });

    // Space trees out a little
    const occupied = new Set();
    const spaced = (list, minD) => list.filter(([x, z]) => {
      const k = `${Math.round(x / minD)},${Math.round(z / minD)}`;
      if (occupied.has(k)) return false;
      occupied.add(k);
      return true;
    });
    candidates.pine = spaced(candidates.pine, 3.5);
    candidates.oak = spaced(candidates.oak, 4.5);
    candidates.birch = spaced(candidates.birch, 3);

    // ---------- meshes ----------
    this.makeKind('pine', pineGeometry(rand), [bark, needles], candidates.pine, {
      scale: () => 0.8 + rand() * 0.6, radius: 0.4, hp: 6, resource: 'wood', amount: 2, sink: 0.3, shadow: true,
    });
    this.makeKind('oak', oakGeometry(rand), [bark, leaves], candidates.oak, {
      scale: () => 0.8 + rand() * 0.5, radius: 0.5, hp: 8, resource: 'wood', amount: 2, sink: 0.3, shadow: true,
    });
    this.makeKind('birch', birchGeometry(rand), [birchBark, leaves2], candidates.birch, {
      scale: () => 0.8 + rand() * 0.4, radius: 0.3, hp: 5, resource: 'wood', amount: 2, sink: 0.3, shadow: true,
    });
    const rockGeos = [0, 1, 2].map(() => rockGeometry(rand, noise));
    const rockLists = [[], [], []];
    candidates.rock.forEach((c, i) => rockLists[i % 3].push(c));
    rockGeos.forEach((g, i) => this.makeKind('rock', g, rockMat, rockLists[i], {
      scale: () => 0.6 + Math.pow(rand(), 3) * 2.6, radius: 1, hp: 8, resource: 'stone', amount: 2, sink: 0.15, shadow: true, radiusFromScale: true,
    }));
    this.makeKind('bush', bushGeometry(rand), bushMat, candidates.bush, {
      scale: () => 0.8 + rand() * 0.6, radius: 0, hp: 3, resource: 'fiber', amount: 1, sink: 0.1, shadow: true,
    });
    // Berries share placement with the first ~60% of bushes
    const bushes = this.objects.filter((o) => o.kind === 'bush');
    const berryBushes = bushes.filter(() => rand() < 0.6);
    this.instanced(berriesGeometry(rand), berryMat, berryBushes, true, (b, mesh, i) => {
      b.berries = { mesh, index: i, ready: true, regrow: 0 };
      return b.matrix;
    });

    // Ground pickups
    const stickGeo = stripToPosNormUv(new THREE.CylinderGeometry(0.035, 0.05, 1.1, 5).rotateZ(Math.PI / 2).translate(0, 0.05, 0));
    colorize(stickGeo, 0x6b4a2f, 0.2, rand);
    this.makeKind('stick', stickGeo, bark, candidates.stick, {
      scale: () => 0.8 + rand() * 0.4, radius: 0, hp: 0, resource: 'wood', amount: 1, sink: 0, pickup: true,
    });
    const pebble = rockGeometry(rand, noise, 0);
    pebble.scale(0.18, 0.18, 0.18);
    this.makeKind('stone', pebble, rockMat, candidates.stone, {
      scale: () => 0.8 + rand() * 0.5, radius: 0, hp: 0, resource: 'stone', amount: 1, sink: 0.02, pickup: true,
    });
  }

  makeKind(kind, geo, material, list, opt) {
    const items = list.map(([x, z]) => {
      const sc = opt.scale();
      const y = this.terrain.heightAt(x, z) - opt.sink * sc;
      _e.set((this.rand() - 0.5) * 0.08, this.rand() * Math.PI * 2, (this.rand() - 0.5) * 0.08);
      _q.setFromEuler(_e);
      const obj = {
        kind, x, y, z, scale: sc, mesh: null, index: 0,
        matrix: new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sc, sc, sc)),
        radius: opt.radiusFromScale ? sc * 0.9 : opt.radius * sc,
        hp: opt.hp, maxHp: opt.hp, resource: opt.resource, amount: opt.amount,
        pickup: !!opt.pickup, alive: true, respawn: 0,
      };
      this.objects.push(obj);
      this.addToGrid(obj);
      return obj;
    });
    this.instanced(geo, material, items, !!opt.shadow, (obj, mesh, i) => {
      obj.mesh = mesh;
      obj.index = i;
      return obj.matrix;
    });
  }

  // Splits instances into spatial chunks so frustum culling can skip them.
  instanced(geo, material, items, shadow, assign) {
    const CH = 100;
    const groups = new Map();
    for (const it of items) {
      const k = `${Math.floor(it.x / CH)},${Math.floor(it.z / CH)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    for (const group of groups.values()) {
      const mesh = new THREE.InstancedMesh(geo, material, group.length);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.forEach((it, i) => mesh.setMatrixAt(i, assign(it, mesh, i)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
  }

  key(cx, cz) { return cx * 73856093 ^ cz * 19349663; }

  addToGrid(o) {
    const k = this.key(Math.floor(o.x / this.cellSize), Math.floor(o.z / this.cellSize));
    let cell = this.grid.get(k);
    if (!cell) this.grid.set(k, (cell = []));
    cell.push(o);
  }

  query(x, z, r, out = []) {
    out.length = 0;
    const cs = this.cellSize;
    const x0 = Math.floor((x - r) / cs), x1 = Math.floor((x + r) / cs);
    const z0 = Math.floor((z - r) / cs), z1 = Math.floor((z + r) / cs);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const cell = this.grid.get(this.key(cx, cz));
      if (!cell) continue;
      for (const o of cell) {
        if (!o.alive) continue;
        const dx = o.x - x, dz = o.z - z;
        if (dx * dx + dz * dz <= (r + o.radius) * (r + o.radius)) out.push(o);
      }
    }
    return out;
  }

  // Push a circle (x,z,r) out of solid objects. Returns corrected position.
  collide(pos, r) {
    const list = this.query(pos.x, pos.z, r + 3, _list);
    for (const o of list) {
      if (o.radius <= 0) continue;
      if (o.kind === 'rock' && pos.y > o.y + o.scale * 0.55) continue; // standing on top
      const dx = pos.x - o.x, dz = pos.z - o.z;
      const d = Math.hypot(dx, dz);
      const min = r + o.radius;
      if (d < min && d > 1e-5) {
        pos.x = o.x + (dx / d) * min;
        pos.z = o.z + (dz / d) * min;
      }
    }
    return pos;
  }

  // Height of rocks the player can stand on
  supportHeight(x, z) {
    let best = -Infinity;
    for (const o of this.query(x, z, 0.3, _list)) {
      if (o.kind !== 'rock') continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < o.radius * 0.8) best = Math.max(best, o.y + o.scale * 0.6 * (1 - (d / o.radius) ** 2));
    }
    return best;
  }

  remove(o, respawnTime) {
    o.alive = false;
    o.respawn = respawnTime;
    o.mesh.setMatrixAt(o.index, ZERO);
    o.mesh.instanceMatrix.needsUpdate = true;
    if (o.berries) {
      o.berries.mesh.setMatrixAt(o.berries.index, ZERO);
      o.berries.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Save support: the state of every object that differs from a fresh world
  serialize() {
    const out = [];
    this.objects.forEach((o, i) => {
      const berries = o.berries && !o.berries.ready;
      if (o.alive && o.hp === o.maxHp && !berries) return;
      out.push([i, o.alive ? 1 : 0, Math.round(o.respawn), o.hp, berries ? Math.round(o.berries.regrow) : -1]);
    });
    return out;
  }

  restore(list) {
    for (const [i, alive, respawn, hp, regrow] of list) {
      const o = this.objects[i];
      if (!o) continue;
      if (!alive) { if (o.alive) this.remove(o, respawn); else o.respawn = respawn; continue; }
      if (!o.alive) { o.alive = true; o.mesh.setMatrixAt(o.index, o.matrix); o.mesh.instanceMatrix.needsUpdate = true; }
      o.hp = hp;
      if (o.berries) {
        o.berries.ready = regrow < 0;
        o.berries.regrow = Math.max(0, regrow);
        o.berries.mesh.setMatrixAt(o.berries.index, o.berries.ready ? o.matrix : ZERO);
        o.berries.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // A felled tree topples away from the player, rests a moment, then sinks away
  fell(o, fromX, fromZ) {
    const mesh = new THREE.InstancedMesh(o.mesh.geometry, o.mesh.material, 1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.setMatrixAt(0, o.matrix);
    this.scene.add(mesh);
    let dx = o.x - fromX, dz = o.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    // Tip over about the horizontal axis at right angles to the fall direction
    const axis = new THREE.Vector3(dz, 0, -dx);
    this.falling.push({ o, mesh, axis, t: 0, angle: 0, vel: 0, bounced: false });
  }

  updateFalling(dt) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      const rest = Math.PI / 2 - 0.12;
      if (f.angle < rest || f.vel > 0) {
        f.vel += (0.6 + Math.sin(f.angle) * 4.5) * dt; // gravity pulls harder as it leans
        f.angle += f.vel * dt;
        if (f.angle >= rest) {
          f.angle = rest;
          if (!f.bounced) { f.bounced = true; f.vel = -f.vel * 0.22; this.onTreeLand?.(f.o); } else f.vel = 0;
        }
      } else f.rest = (f.rest || 0) + dt;
      const sink = f.rest > 2.5 ? (f.rest - 2.5) * 0.8 : 0;
      _q.setFromAxisAngle(f.axis, f.angle);
      _fm.makeRotationFromQuaternion(_q);
      _fm2.copy(f.o.matrix);
      _fm2.elements[12] = _fm2.elements[13] = _fm2.elements[14] = 0;
      _fm.multiply(_fm2);
      _fm.setPosition(f.o.x, f.o.y + 0.15 - sink, f.o.z);
      f.mesh.setMatrixAt(0, _fm);
      f.mesh.instanceMatrix.needsUpdate = true;
      if (sink > 4) { this.scene.remove(f.mesh); f.mesh.dispose(); this.falling.splice(i, 1); }
    }
  }

  pickBerries(o) {
    if (!o.berries || !o.berries.ready) return false;
    o.berries.ready = false;
    o.berries.regrow = 240;
    o.berries.mesh.setMatrixAt(o.berries.index, ZERO);
    o.berries.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  update(dt, elapsed) {
    this.time.value = elapsed;
    if (this.falling.length) this.updateFalling(dt);
    this._acc = (this._acc || 0) + dt;
    if (this._acc < 1) return;
    const step = this._acc;
    this._acc = 0;
    for (const o of this.objects) {
      if (!o.alive) {
        o.respawn -= step;
        if (o.respawn <= 0) {
          o.alive = true;
          o.hp = o.maxHp;
          o.mesh.setMatrixAt(o.index, o.matrix);
          o.mesh.instanceMatrix.needsUpdate = true;
          if (o.berries) o.berries.ready = false, o.berries.regrow = 120;
        }
      } else if (o.berries && !o.berries.ready) {
        o.berries.regrow -= step;
        if (o.berries.regrow <= 0) {
          o.berries.ready = true;
          o.berries.mesh.setMatrixAt(o.berries.index, o.matrix);
          o.berries.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }
}

const _list = [];
