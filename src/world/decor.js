// Ground detail that is only there to be looked at: wildflower meadows,
// ferns and mushrooms under the trees, mossy fallen logs, and reeds along the
// shore. Instanced in chunks, and small things are hidden when far away.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, SimplexNoise, smoothstep } from '../noise.js';
import { HALF } from './terrain.js';
import { propGeometry } from '../assets/assets.js';

const CHUNK = 60;

function tint(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const c = new THREE.Color(color);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const merge = (parts) => {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
};

// A small patch of flowers of one colour
function flowerPatch(rand, petal, heart) {
  const parts = [];
  const n = 12 + Math.floor(rand() * 8);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.85;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.26 + rand() * 0.14;
    const stem = tint(new THREE.BoxGeometry(0.014, h, 0.014), 0x4f6b34);
    stem.translate(x, h / 2, z);
    // A small bloom: a faceted ball of petals with a darker heart
    const size = 0.045 + rand() * 0.02;
    const head = tint(new THREE.DodecahedronGeometry(size, 0), petal);
    head.scale(1, 0.7, 1);
    head.translate(x, h, z);
    const mid = tint(new THREE.DodecahedronGeometry(size * 0.45, 0), heart);
    mid.translate(x, h + size * 0.45, z);
    // A couple of leaves at the base
    const leaf = tint(new THREE.ConeGeometry(0.03, 0.14, 3), 0x587a3c);
    leaf.scale(1, 1, 0.3); leaf.rotateZ(0.9); leaf.translate(x + 0.04, 0.06, z);
    parts.push(stem, head, mid, leaf);
  }
  return merge(parts);
}

// A fern: a rosette of drooping fronds
function fernGeometry(rand) {
  const parts = [];
  const n = 7 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const len = 0.55 + rand() * 0.35;
    const frond = tint(new THREE.ConeGeometry(0.11, len, 4, 1), i % 2 ? 0x4d6b35 : 0x587a3c);
    frond.scale(1, 1, 0.18);
    frond.translate(0, len / 2, 0);
    frond.rotateX(0.95 + rand() * 0.35);           // lean out and droop
    frond.rotateY((i / n) * Math.PI * 2 + rand() * 0.3);
    parts.push(frond);
  }
  return merge(parts);
}

function mushroomGeometry(rand, cap) {
  const parts = [];
  const n = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const x = (rand() - 0.5) * 0.25, z = (rand() - 0.5) * 0.25, h = 0.05 + rand() * 0.07, r = 0.035 + rand() * 0.035;
    const stem = tint(new THREE.CylinderGeometry(r * 0.35, r * 0.4, h, 5), 0xe6dccb);
    stem.translate(x, h / 2, z);
    const top = tint(new THREE.ConeGeometry(r, r * 0.8, 6), cap);
    top.translate(x, h + r * 0.3, z);
    parts.push(stem, top);
  }
  return merge(parts);
}

function logGeometry(rand) {
  const len = 3 + rand() * 2.5, r = 0.22 + rand() * 0.12;
  const body = tint(new THREE.CylinderGeometry(r, r * 1.08, len, 7, 1), 0x5a4532);
  body.rotateZ(Math.PI / 2);
  const moss = tint(new THREE.CylinderGeometry(r * 1.04, r * 1.1, len * 0.7, 7, 1, false, -0.9, 1.8), 0x5f733a);
  moss.rotateZ(Math.PI / 2);
  moss.translate(len * 0.08, 0, 0);
  const endA = tint(new THREE.CircleGeometry(r * 0.92, 7), 0x9b7d58);
  endA.rotateY(Math.PI / 2); endA.translate(len / 2 + 0.005, 0, 0);
  const endB = tint(new THREE.CircleGeometry(r, 7), 0x8c7050);
  endB.rotateY(-Math.PI / 2); endB.translate(-len / 2 - 0.005, 0, 0);
  const stub = tint(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 5), 0x5a4532);
  stub.rotateZ(0.8); stub.translate(len * 0.15, r + 0.12, 0);
  const g = merge([body, moss, endA, endB, stub]);
  g.translate(0, r * 0.75, 0);
  return g;
}

function reedGeometry(rand) {
  const parts = [];
  const n = 10 + Math.floor(rand() * 8);
  for (let i = 0; i < n; i++) {
    const h = 0.7 + rand() * 0.8, x = (rand() - 0.5) * 0.5, z = (rand() - 0.5) * 0.5;
    const blade = tint(new THREE.ConeGeometry(0.02, h, 3), rand() < 0.5 ? 0x6f7a45 : 0x857f4e);
    blade.translate(0, h / 2, 0);
    blade.rotateZ((rand() - 0.5) * 0.35);
    blade.rotateX((rand() - 0.5) * 0.35);
    blade.translate(x, 0, z);
    parts.push(blade);
    if (rand() < 0.25) {
      const head = tint(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 5), 0x5b3e28);
      head.translate(x, h * 0.9, z);
      parts.push(head);
    }
  }
  return merge(parts);
}

export class Decor {
  constructor(scene, terrain, vegetation, seed = 99) {
    this.scene = scene;
    this.terrain = terrain;
    this.chunks = []; // { mesh, x, z, far }
    const rand = mulberry32(seed);
    const noise = new SimplexNoise(mulberry32(seed + 3));
    const area = (HALF / 500) ** 2;
    const T = terrain;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
    const shaded = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: THREE.DoubleSide });
    const land = (x, z, lo, hi, maxSlope) => {
      const h = T.heightAt(x, z);
      return h > lo && h < hi && T.slopeAt(x, z) < maxSlope;
    };

    // Wildflower meadows: clusters of one colour in the open, away from forest
    const hues = [[0xf2efe4, 0xe3c34a], [0xe9c53c, 0xb7791e], [0x9d86c9, 0xf0e2a0], [0xc9584a, 0x3a2a1c], [0xe6a9bf, 0xf2e3b0]];
    const flowers = hues.map(() => []);
    const near = [];
    for (let c = 0; c < 3200 * area; c++) {
      const cx = (rand() * 2 - 1) * HALF * 0.95, cz = (rand() * 2 - 1) * HALF * 0.95;
      if (!land(cx, cz, 2, 34, 0.22)) continue;
      if (vegetation.query(cx, cz, 9, near).some((o) => o.kind === 'pine' || o.kind === 'oak' || o.kind === 'birch')) continue; // forest
      const hue = Math.floor(rand() * hues.length);
      const n = 6 + Math.floor(rand() * 12);
      for (let i = 0; i < n; i++) {
        const x = cx + (rand() - 0.5) * 16, z = cz + (rand() - 0.5) * 16;
        if (land(x, z, 2, 36, 0.25)) flowers[hue].push([x, z, 0.8 + rand() * 0.5]);
      }
    }
    hues.forEach(([p, h], i) => this.place(flowerPatch(rand, p, h), mat, flowers[i], rand, 120, 0.02));

    // Ferns and mushrooms gather around the trees
    const trees = vegetation.objects.filter((o) => o.kind === 'pine' || o.kind === 'oak' || o.kind === 'birch');
    const ferns = [], shrooms = [[], []], logs = [];
    for (const t of trees) {
      if (rand() < 0.7) {
        const k = 1 + Math.floor(rand() * 4);
        for (let i = 0; i < k; i++) {
          const a = rand() * Math.PI * 2, d = 1.2 + rand() * 2.8;
          const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
          if (land(x, z, 2, 60, 0.35)) ferns.push([x, z, 1.0 + rand() * 0.7]);
        }
      }
      if (rand() < 0.12) {
        const a = rand() * Math.PI * 2, d = 0.7 + rand() * 1.2;
        const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
        if (land(x, z, 2, 60, 0.35)) shrooms[rand() < 0.3 ? 1 : 0].push([x, z, 0.8 + rand() * 0.6]);
      }
      if (rand() < 0.035) {
        const a = rand() * Math.PI * 2, d = 3 + rand() * 4;
        const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
        if (land(x, z, 2, 55, 0.18)) logs.push([x, z, 0.85 + rand() * 0.3]);
      }
    }
    // Fern and pale mushrooms by Quaternius (CC0), procedural as fallback
    const fern = propGeometry('fern', 1.5), shroom = propGeometry('mushroom', 0.42);
    this.place(fern?.geo || fernGeometry(rand), fern?.mats || shaded, ferns, rand, 110, 0.05);
    this.place(shroom?.geo || mushroomGeometry(rand, 0x9a6a3f), shroom?.mats || mat, shrooms[0], rand, 50, 0.01);
    this.place(mushroomGeometry(rand, 0xb3392e), mat, shrooms[1], rand, 50, 0.01);
    this.place(logGeometry(rand), mat, logs, rand, 260, 0.08, true);

    // Reeds along sheltered shores
    const reeds = [];
    for (let i = 0; i < 14000 * area; i++) {
      const x = (rand() * 2 - 1) * HALF * 0.97, z = (rand() * 2 - 1) * HALF * 0.97;
      const h = T.heightAt(x, z);
      if (h < -0.35 || h > 0.9 || T.slopeAt(x, z) > 0.2) continue;
      if (noise.noise2D(x * 0.02, z * 0.02) < 0.15) continue;
      reeds.push([x, z, 0.8 + rand() * 0.5]);
    }
    this.place(reedGeometry(rand), mat, reeds, rand, 160, 0.05);
  }

  // Instances grouped into chunks; far: distance beyond which a chunk is hidden
  place(geo, material, list, rand, far, sink, shadow = false) {
    const groups = new Map();
    for (const it of list) {
      const k = `${Math.floor(it[0] / CHUNK)},${Math.floor(it[1] / CHUNK)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const [k, items] of groups) {
      const mesh = new THREE.InstancedMesh(geo, material, items.length);
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      items.forEach(([x, z, sc], i) => {
        e.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
        q.setFromEuler(e);
        m.compose(p.set(x, this.terrain.heightAt(x, z) - sink * sc, z), q, s.set(sc, sc, sc));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      const [cx, cz] = k.split(',').map(Number);
      this.chunks.push({ mesh, x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, far: far + CHUNK * 0.7 });
    }
  }

  update(focus) {
    for (const c of this.chunks) c.mesh.visible = Math.hypot(c.x - focus.x, c.z - focus.z) < c.far;
  }
}
