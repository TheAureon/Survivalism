// Trees, bushes, rocks and ground pickups as instanced meshes, plus a spatial
// index used for collisions and interaction.
import * as THREE from 'three';
import { propGeometry } from '../assets/assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, SimplexNoise, smoothstep } from '../noise.js';
import { HALF, WORLD_SIZE } from './terrain.js';
import { WX } from './weather.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _fm = new THREE.Matrix4(), _fm2 = new THREE.Matrix4();
const _c = new THREE.Color();

// ---------- low-poly shapes ----------
// Everything is built from a few chunky, flat-shaded solids and painted with
// vertex colours: a gradient from shadowed underside to sunlit top, plus a
// little per-face variation so the facets read like brush strokes.

const PAL = {
  bark: new THREE.Color(0x5b4331),
  barkDark: new THREE.Color(0x3d2d22),
  pine: new THREE.Color(0x30553a), pineTop: new THREE.Color(0x62874f),
  oak: new THREE.Color(0x46702c), oakTop: new THREE.Color(0x93b24c),
  birchLeaf: new THREE.Color(0x6f8f33), birchLeafTop: new THREE.Color(0xc2cd5f),
  birchBark: new THREE.Color(0xe7e1d3), birchMark: new THREE.Color(0x3a3532),
  bush: new THREE.Color(0x3c6229), bushTop: new THREE.Color(0x77a043),
  rock: new THREE.Color(0x857f74), rockDark: new THREE.Color(0x5e5a54), moss: new THREE.Color(0x6b7a3e),
};
// Mute the foliage: pull every colour part of the way towards its own grey
for (const c of Object.values(PAL)) {
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * 0.62, hsl.l);
}

// Non-indexed with position, normal and colour only, so parts can be merged
function solid(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  g.computeVertexNormals();
  return g;
}

// Colour each triangle from a function of its centre (and face normal)
function paint(geo, fn, rand, jitter = 0.08) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3();
  const out = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    mid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    n.subVectors(c, b).cross(_p.subVectors(a, b)).normalize();
    fn(out, mid, n);
    const l = 1 - jitter + rand() * jitter * 2;
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = out.r * l; col[(i + k) * 3 + 1] = out.g * l; col[(i + k) * 3 + 2] = out.b * l; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// Nudge vertices (shared positions move together, so the solid stays closed)
function lumpy(geo, amount, rand) {
  const pos = geo.attributes.position;
  const map = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = map.get(key);
    if (!d) { d = [(rand() - 0.5) * amount, (rand() - 0.5) * amount, (rand() - 0.5) * amount]; map.set(key, d); }
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
  }
  return geo;
}

// Foliage gradient: darker underneath and toward the trunk, light on top
const leafPaint = (lo, hi, y0, y1) => (out, mid, n) => {
  const t = THREE.MathUtils.clamp((mid.y - y0) / (y1 - y0), 0, 1);
  const up = n.y * 0.5 + 0.5;
  out.copy(lo).lerp(hi, THREE.MathUtils.clamp(t * 0.55 + up * 0.6 - 0.1, 0, 1));
};

function woodPaint(rand) {
  return (out, mid) => out.copy(PAL.bark).lerp(PAL.barkDark, THREE.MathUtils.clamp(1 - mid.y / 3, 0, 1) * 0.5 + rand() * 0.15);
}

function trunkGeo(r0, r1, h, sides, rand) {
  const g = solid(new THREE.CylinderGeometry(r0, r1, h, sides, 2).translate(0, h / 2, 0));
  return paint(lumpy(g, r1 * 0.25, rand), woodPaint(rand), rand, 0.1);
}

// A conifer: stacked, slightly drooping cones
function pineGeometry(rand) {
  const wood = trunkGeo(0.13, 0.3, 3.4, 6, rand);
  const tiers = 4 + (rand() * 2 | 0);
  const parts = [];
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const r = 2.5 * (1 - k * 0.72) + rand() * 0.3;
    const h = 3.0 - k * 0.8;
    const y = 2.0 + t * (7.2 / tiers);
    const cone = solid(new THREE.ConeGeometry(r, h, 7, 1, true));
    cone.rotateY(rand() * Math.PI);
    // Droop the rim and roughen it
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) - 0.25 - rand() * 0.25);
    lumpy(cone, 0.25, rand);
    // Close the underside so the cone reads as a solid tier from below
    const under = solid(new THREE.CircleGeometry(r * 0.98, 7).rotateX(Math.PI / 2).translate(0, -h / 2 - 0.3, 0));
    const tier = mergeGeometries([cone, under]);
    tier.translate(0, y + h / 2, 0);
    parts.push(tier);
  }
  const foliage = paint(mergeGeometries(parts), leafPaint(PAL.pine, PAL.pineTop, 2, 10), rand, 0.07);
  foliage.computeVertexNormals();
  return mergeGeometries([wood, foliage], true);
}

// Leafy canopy: a cluster of chunky blobs
function blobs(rand, center, spread, count, size, squash = 0.8) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const g = solid(new THREE.IcosahedronGeometry(size * (0.75 + rand() * 0.45), 1));
    lumpy(g, size * 0.22, rand);
    g.scale(1, squash, 1);
    const a = (i / count) * Math.PI * 2 + rand() * 0.6, r = i === 0 ? 0 : spread.x * (0.45 + rand() * 0.55);
    g.translate(center.x + Math.cos(a) * r, center.y + (i === 0 ? spread.y * 0.4 : (rand() - 0.35) * spread.y), center.z + Math.sin(a) * r);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function oakGeometry(rand) {
  const parts = [trunkGeo(0.24, 0.45, 4.2, 7, rand)];
  for (let i = 0; i < 3; i++) {
    const b = solid(new THREE.CylinderGeometry(0.08, 0.16, 2.2, 5).translate(0, 1.1, 0));
    b.rotateZ(0.6 + rand() * 0.4);
    b.rotateY(i * 2.1 + rand());
    b.translate(0, 3.2 + rand() * 0.8, 0);
    parts.push(paint(b, woodPaint(rand), rand, 0.1));
  }
  const wood = mergeGeometries(parts);
  const leaves = paint(blobs(rand, new THREE.Vector3(0, 5.9, 0), new THREE.Vector3(2.0, 1.3, 2.0), 6, 1.9, 0.78),
    leafPaint(PAL.oak, PAL.oakTop, 4.2, 8.2), rand, 0.08);
  return mergeGeometries([wood, leaves], true);
}

function birchGeometry(rand) {
  const trunk = solid(new THREE.CylinderGeometry(0.1, 0.19, 7.5, 6, 6).translate(0, 3.75, 0));
  // White bark with dark horizontal marks
  paint(lumpy(trunk, 0.04, rand), (out, mid) => out.copy(rand() < 0.22 ? PAL.birchMark : PAL.birchBark), rand, 0.06);
  const leaves = paint(blobs(rand, new THREE.Vector3(0, 6.4, 0), new THREE.Vector3(1.0, 1.9, 1.0), 4, 1.25, 1.15),
    leafPaint(PAL.birchLeaf, PAL.birchLeafTop, 4.5, 8.5), rand, 0.08);
  return mergeGeometries([trunk, leaves], true);
}

function rockGeometry(rand, noise, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const sx = 0.8 + rand() * 0.6, sy = 0.5 + rand() * 0.4, sz = 0.8 + rand() * 0.6;
  const o = rand() * 100;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const n = noise.fbm(_p.x * 1.3 + o, _p.z * 1.3 + _p.y * 0.9, 3) * 0.3;
    _p.multiplyScalar(1 + n);
    _p.set(_p.x * sx, Math.max(_p.y * sy, -0.25), _p.z * sz);
    pos.setXYZ(i, _p.x, _p.y, _p.z);
  }
  const s = solid(g);
  // Grey stone, darker low down, with moss on the upward faces
  return paint(s, (out, mid, n) => {
    out.copy(PAL.rockDark).lerp(PAL.rock, THREE.MathUtils.clamp(mid.y * 1.4 + 0.5, 0, 1));
    if (n.y > 0.55) out.lerp(PAL.moss, (n.y - 0.55) * 1.6);
  }, rand, 0.1);
}

function bushGeometry(rand) {
  return paint(blobs(rand, new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(0.45, 0.2, 0.45), 4, 0.5, 0.8),
    leafPaint(PAL.bush, PAL.bushTop, 0, 1.1), rand, 0.08);
}

function berriesGeometry(rand) {
  const list = [];
  for (let i = 0; i < 14; i++) {
    const g = solid(new THREE.IcosahedronGeometry(0.05, 0));
    const a = rand() * Math.PI * 2, e = rand() * 1.1;
    const r = 0.62 + rand() * 0.12;
    g.translate(Math.cos(a) * Math.cos(e) * r, 0.42 + Math.sin(e) * r * 0.6, Math.sin(a) * Math.cos(e) * r);
    list.push(g);
  }
  return mergeGeometries(list);
}

// Patches the leaf material so foliage sways in the wind.
function addWind(material, strength, timeUniform) {
  material.customProgramCacheKey = () => 'wind' + strength;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uWind = WX.wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float ph = ip.x * 0.07 + ip.z * 0.05;
          float h = max(transformed.y - 2.0, 0.0);
          float w = (sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.25) * uWind + (uWind - 1.0) * 0.35;
          transformed.x += w * h * h * ${strength.toFixed(4)};
          transformed.z += cos(uTime * 1.1 + ph) * uWind * h * h * ${(strength * 0.6).toFixed(4)};
          transformed += sin(uTime * (7.0 + uWind * 2.0) + position.x * 3.0 + position.y * 2.0 + ph) * 0.025 * uWind * min(h + 0.5, 1.0);
        }`);
  };
}

export class Vegetation {
  constructor(scene, terrain, textures, seed = 1234) {
    this.scene = scene;
    this.terrain = terrain;
    this.time = { value: 0 };
    this.objects = [];
    this.contacts = [];
    this.falling = [];
    this.shaking = [];
    this.grid = new Map();
    this.cellSize = 12;
    const rand = mulberry32(seed);
    const noise = new SimplexNoise(mulberry32(seed + 5));
    this.rand = rand;

    // Flat-shaded, vertex-painted materials: the shapes carry the look
    const flat = { vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0 };
    const bark = new THREE.MeshStandardMaterial(flat);
    const birchBark = bark;
    const leaves = new THREE.MeshStandardMaterial({ ...flat, roughness: 0.8 });
    addWind(leaves, 0.0016, this.time);
    const leaves2 = new THREE.MeshStandardMaterial({ ...flat, roughness: 0.8 });
    addWind(leaves2, 0.0035, this.time);
    const needles = new THREE.MeshStandardMaterial({ ...flat, roughness: 0.85 });
    addWind(needles, 0.0013, this.time);
    const rockMat = new THREE.MeshStandardMaterial({ ...flat, roughness: 0.95 });
    const bushMat = new THREE.MeshStandardMaterial({ ...flat, roughness: 0.8 });
    addWind(bushMat, 0.02, this.time);
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xb01828, roughness: 0.35, flatShading: true });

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
      if (h < 3 || h > 95) return;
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
      vary: [0.03, 0.12], scale: () => 0.8 + rand() * 0.6, radius: 0.4, hp: 6, resource: 'wood', amount: 2, sink: 0.3, shadow: true, contact: 2.3,
    });
    this.makeKind('oak', oakGeometry(rand), [bark, leaves], candidates.oak, {
      vary: [0.05, 0.14], scale: () => 0.8 + rand() * 0.5, radius: 0.5, hp: 8, resource: 'wood', amount: 2, sink: 0.3, shadow: true, contact: 3.0,
    });
    this.makeKind('birch', birchGeometry(rand), [birchBark, leaves2], candidates.birch, {
      vary: [0.04, 0.12], scale: () => 0.8 + rand() * 0.4, radius: 0.3, hp: 5, resource: 'wood', amount: 2, sink: 0.3, shadow: true, contact: 1.7,
    });
    // Mossy boulders (Quaternius, CC0), with the procedural ones as fallback
    const rockProps = ['rock1', 'rock2', 'rock3'].map((n) => propGeometry(n, 2.0, { yScale: 0.7 }));
    const rockGeos = [0, 1, 2].map((i) => rockProps[i]?.geo || rockGeometry(rand, noise));
    const rockMats = rockProps.map((r) => r?.mats || rockMat);
    const rockLists = [[], [], []];
    candidates.rock.forEach((c, i) => rockLists[i % 3].push(c));
    rockGeos.forEach((g, i) => this.makeKind('rock', g, rockMats[i], rockLists[i], {
      vary: [0.01, 0.12], scale: () => 0.6 + Math.pow(rand(), 3) * 2.6, radius: 1, hp: 8, resource: 'stone', amount: 2, sink: 0.15, shadow: true, radiusFromScale: true, contact: 1.5,
    }));
    // A leafy bush (Quaternius, CC0) without its flowers, so the berries read
    const bushProp = propGeometry('bush', 1.55, { keep: (m) => !/Flower/i.test(m.material.name) });
    if (bushProp) { addWind(bushProp.mats, 0.02, this.time); bushProp.mats.color.setRGB(0.7, 0.74, 0.58); }
    this.makeKind('bush', bushProp?.geo || bushGeometry(rand), bushProp?.mats || bushMat, candidates.bush, {
      vary: [0.04, 0.14], scale: () => 0.8 + rand() * 0.6, radius: 0, hp: 3, resource: 'fiber', amount: 1, sink: 0.1, shadow: true, contact: 1.4,
    });
    // Berries share placement with the first ~60% of bushes
    const bushes = this.objects.filter((o) => o.kind === 'bush');
    const berryBushes = bushes.filter(() => rand() < 0.6);
    const berryGeo = berriesGeometry(rand);
    if (bushProp) berryGeo.scale(1.12, 1.1, 1.12);
    this.instanced(berryGeo, berryMat, berryBushes, true, (b, mesh, i) => {
      b.berries = { mesh, index: i, ready: true, regrow: 0 };
      return b.matrix;
    });

    // Ground pickups
    // A crooked fallen branch with a side twig
    const stickParts = [];
    const crook = (x0, y0, len, r0, r1, ang, segs = 4) => {
      let x = x0, y = y0, a = ang;
      for (let i = 0; i < segs; i++) {
        const l = len / segs, ra = r0 + (r1 - r0) * (i / segs), rb = r0 + (r1 - r0) * ((i + 1) / segs);
        const c = new THREE.CylinderGeometry(rb, ra, l * 1.04, 5);
        c.rotateZ(-Math.PI / 2 + a);
        c.translate(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2, 0);
        stickParts.push(c);
        x += Math.cos(a) * l; a = (rand() - 0.5) * 0.35;
      }
    };
    crook(-0.55, 0.045, 1.15, 0.05, 0.025, 0);
    const twig = new THREE.CylinderGeometry(0.012, 0.022, 0.32, 4).rotateZ(-0.9).translate(0.12, 0.05, 0.11);
    twig.rotateY(0.4);
    stickParts.push(twig);
    const stickGeo = paint(solid(mergeGeometries(stickParts.map((p) => p.toNonIndexed()))), (out, mid) => out.setRGB(0.5 + (mid.x % 0.2) * 0.2, 0.38, 0.26), rand, 0.18);
    this.makeKind('stick', stickGeo, bark, candidates.stick, {
      scale: () => (0.8 + rand() * 0.4) * 1.35, radius: 0, hp: 0, resource: 'wood', amount: 1, sink: 0, pickup: true,
    });
    const pebbleProp = propGeometry('pebble1', 0.34, { yScale: 1.4 });
    let pebble = pebbleProp?.geo;
    if (!pebble) { pebble = rockGeometry(rand, noise, 0); pebble.scale(0.18, 0.18, 0.18); }
    this.makeKind('stone', pebble, pebbleProp?.mats || rockMat, candidates.stone, {
      scale: () => 0.8 + rand() * 0.5, radius: 0, hp: 0, resource: 'stone', amount: 1, sink: 0.02, pickup: true,
    });

    // Herbs and mushrooms to forage (placed last so older saves keep their plant indices)
    const forage = { yarrow: [], mint: [], chanterelle: [], redcap: [] };
    tryPlace(2500, (x, z) => {
      const h = terrain.heightAt(x, z);
      if (h < 0.8 || h > 60 || terrain.slopeAt(x, z) > 0.25) return;
      const forest = noise.fbm(x * 0.006, z * 0.006, 3) * 0.5 + 0.5;
      const r = rand();
      if (h < 5) { if (r < 0.45) forage.mint.push([x, z]); }
      else if (forest > 0.56) { if (r < 0.35) forage.chanterelle.push([x, z]); else if (r < 0.55) forage.redcap.push([x, z]); }
      else if (forest < 0.45 && h < 45 && r < 0.4) forage.yarrow.push([x, z]);
    });
    const part = (geo, hex) => paint(solid(geo), (o) => o.set(hex), rand, 0.12);
    const herbMat = new THREE.MeshStandardMaterial(flat);
    const yarrowParts = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rand(), r = 0.05 + rand() * 0.05, h = 0.42 + rand() * 0.18;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      yarrowParts.push(part(new THREE.CylinderGeometry(0.008, 0.01, h, 4).translate(x, h / 2, z), 0x5d7a40));
      yarrowParts.push(part(new THREE.CylinderGeometry(0.07, 0.05, 0.035, 7).translate(x, h + 0.01, z), 0xeee8d6));
      yarrowParts.push(part(new THREE.ConeGeometry(0.035, 0.22, 4).scale(1, 1, 0.25).rotateZ(0.5).rotateY(a).translate(x, 0.12, z), 0x6f8f4a));
    }
    this.makeKind('yarrow', mergeGeometries(yarrowParts), herbMat, forage.yarrow, {
      scale: () => 0.9 + rand() * 0.3, radius: 0, hp: 0, resource: 'yarrow', amount: 2, sink: 0, pickup: true,
    });
    const mintParts = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rand(), r = 0.04 + rand() * 0.06, h = 0.3 + rand() * 0.15;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      mintParts.push(part(new THREE.CylinderGeometry(0.008, 0.008, h, 4).translate(x, h / 2, z), 0x4a6e3a));
      for (let k = 1; k <= 3; k++) {
        const y = (k / 4) * h;
        mintParts.push(part(new THREE.SphereGeometry(0.035, 5, 3).scale(1.4, 0.35, 0.8).rotateY(a + k).translate(x, y, z), 0x3f7a3c));
      }
      mintParts.push(part(new THREE.ConeGeometry(0.02, 0.07, 5).translate(x, h + 0.03, z), 0xa58ac4));
    }
    this.makeKind('mint', mergeGeometries(mintParts), herbMat, forage.mint, {
      scale: () => 0.9 + rand() * 0.3, radius: 0, hp: 0, resource: 'mint', amount: 2, sink: 0, pickup: true,
    });
    const shroom = (cap, stem, round) => {
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + rand(), r = i ? 0.09 : 0, s = i ? 0.7 + rand() * 0.2 : 1;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        parts.push(part(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.14 * s, 6).translate(x, 0.07 * s, z), stem));
        parts.push(part((round
          ? new THREE.SphereGeometry(0.1 * s, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)
          : new THREE.ConeGeometry(0.09 * s, 0.08 * s, 8).rotateX(Math.PI)).translate(x, 0.14 * s + (round ? 0 : 0.03 * s), z), cap));
      }
      return mergeGeometries(parts);
    };
    this.makeKind('chanterelle', shroom(0xe0a63a, 0xe9b85a, false), herbMat, forage.chanterelle, {
      scale: () => 0.9 + rand() * 0.4, radius: 0, hp: 0, resource: 'chanterelle', amount: 3, sink: 0, pickup: true,
    });
    this.makeKind('redcap', shroom(0xb8281e, 0xeee6d6, true), herbMat, forage.redcap, {
      scale: () => 0.9 + rand() * 0.4, radius: 0, hp: 0, resource: 'redcap', amount: 2, sink: 0, pickup: true,
    });
    this.buildContacts();
  }

  makeKind(kind, geo, material, list, opt) {
    const items = list.map(([x, z]) => {
      const sc = opt.scale();
      // Sit on the lowest ground under the footprint, so nothing overhangs a slope
      const T = this.terrain, fr = opt.radiusFromScale ? sc * 0.7 : Math.min(0.5, opt.radius * sc);
      let ground = T.heightAt(x, z);
      if (fr > 0) for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ground = Math.min(ground, T.heightAt(x + Math.cos(a) * fr, z + Math.sin(a) * fr));
      }
      const y = ground - opt.sink * sc;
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
      if (opt.contact) { this.addContact(obj, opt.contact * sc); obj.shaded = true; }
      return obj;
    });
    this.instanced(geo, material, items, !!opt.shadow, (obj, mesh, i) => {
      obj.mesh = mesh;
      obj.index = i;
      if (opt.vary) {
        // Each tree, bush or rock is a slightly different shade
        const [dh, dl] = opt.vary;
        const l = 1 - dl / 2 + this.rand() * dl, warm = (this.rand() - 0.5) * dh * 2;
        mesh.setColorAt(i, _c.setRGB(l * (1 + warm), l, l * (1 - warm)));
      }
      return obj.matrix;
    });
  }

  // Trees, rocks and bushes darken the ground around their base (a baked
  // ambient-occlusion map shared by the terrain and the grass), so they sit
  // in the world instead of floating on it.
  addContact(obj, r) {
    obj.contactR = r;
    this.stamp(obj, 1);
  }

  stamp(o, sign) {
    const T = this.terrain, N = T.shadeN, acc = T.shadeAcc;
    const px = N / WORLD_SIZE, cx = (o.x + HALF) * px, cz = (o.z + HALF) * px, r = o.contactR * px;
    for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) {
      if (z < 0 || z >= N) continue;
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || x >= N) continue;
        const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r;
        if (d < 1) acc[z * N + x] += sign * 0.4 * (1 - d * d) ** 2.2;
      }
    }
    this.shadeDirty = true;
  }

  flushShade() {
    const T = this.terrain, acc = T.shadeAcc, data = T.shadeTex.image.data;
    for (let i = 0; i < acc.length; i++) data[i] = 255 * (1 - Math.min(0.5, Math.max(0, acc[i])));
    T.shadeTex.needsUpdate = true;
    this.shadeDirty = false;
  }

  buildContacts() { this.flushShade(); }

  // Show or hide an object's instance, with its berries and ground patch
  showObj(o, on) {
    o.mesh.setMatrixAt(o.index, on ? o.matrix : ZERO);
    o.mesh.instanceMatrix.needsUpdate = true;
    if (o.contactR && o.shaded !== on) { o.shaded = on; this.stamp(o, on ? 1 : -1); }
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
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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
    this.showObj(o, false);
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
      if (!o.alive) { o.alive = true; this.showObj(o, true); }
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
    this.shaking = this.shaking.filter((s) => s.o !== o);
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

  // A blow makes a tree or bush shudder away from the hit
  shake(o, fromX, fromZ, amount = 1) {
    if (!o.mesh || !o.alive) return;
    let dx = o.x - fromX, dz = o.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    const ex = this.shaking.find((s) => s.o === o);
    if (ex) { ex.t = 0; ex.amp = Math.min(0.09, ex.amp + 0.03 * amount); return; }
    this.shaking.push({ o, axis: new THREE.Vector3(dz / d, 0, -dx / d), t: 0, amp: 0.045 * amount });
  }

  updateShaking(dt) {
    for (let i = this.shaking.length - 1; i >= 0; i--) {
      const s = this.shaking[i];
      s.t += dt;
      const o = s.o;
      const done = s.t > 1.2 || !o.alive;
      const ang = done ? 0 : Math.sin(s.t * 26) * s.amp * Math.exp(-s.t * 4);
      _q.setFromAxisAngle(s.axis, ang);
      _fm.makeRotationFromQuaternion(_q);
      _fm2.copy(o.matrix);
      _fm2.elements[12] = _fm2.elements[13] = _fm2.elements[14] = 0;
      _fm.multiply(_fm2);
      _fm.setPosition(o.matrix.elements[12], o.matrix.elements[13], o.matrix.elements[14]);
      if (o.alive) { o.mesh.setMatrixAt(o.index, done ? o.matrix : _fm); o.mesh.instanceMatrix.needsUpdate = true; }
      if (done) this.shaking.splice(i, 1);
    }
  }

  update(dt, elapsed) {
    this.time.value = elapsed;
    if (this.falling.length) this.updateFalling(dt);
    if (this.shaking.length) this.updateShaking(dt);
    if (this.shadeDirty) this.flushShade();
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
          this.showObj(o, true);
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
