// Loads the bundled glTF models once, before the world is built.
// The files are inlined into the build as data URLs so the single-file
// version still runs from disk.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import adventurerUrl from './models/adventurer.glb';
import deerUrl from './models/deer.glb';
import stagUrl from './models/stag.glb';
import wolfUrl from './models/wolf.glb';
import chestUrl from './models/chest.glb';
import rock1Url from './models/rock_medium_1.glb';
import rock2Url from './models/rock_medium_2.glb';
import rock3Url from './models/rock_medium_3.glb';
import bushUrl from './models/bush_common_flowers.glb';
import fernUrl from './models/fern_1.glb';
import mushroomUrl from './models/mushroom_common.glb';
import pebble1Url from './models/pebble_round_1.glb';
import pebble2Url from './models/pebble_round_3.glb';
import compassUrl from './models/compass.glb';
import woodGrainUrl from './textures/wood_grain.webp';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MODELS = {};
export const TEXTURES = {};

// Weathered wood grain (Quaternius Stylized Nature MegaKit bark, CC0), tinted
// per material. Repeats along the grain.
export function woodMaterial(color, { repeat = [1, 2], rough = 0.95 } = {}) {
  const base = TEXTURES.wood;
  let map = null;
  if (base) {
    map = base.clone();
    map.repeat.set(repeat[0], repeat[1]);
    map.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({ color, roughness: rough, map });
}

export async function loadModels() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const tex = await new THREE.TextureLoader().loadAsync(woodGrainUrl);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEXTURES.wood = tex;
  const list = {
    adventurer: adventurerUrl, deer: deerUrl, stag: stagUrl, wolf: wolfUrl, chest: chestUrl,
    rock1: rock1Url, rock2: rock2Url, rock3: rock3Url, bush: bushUrl, fern: fernUrl, mushroom: mushroomUrl,
    pebble1: pebble1Url, pebble2: pebble2Url, compass: compassUrl,
  };
  await Promise.all(Object.entries(list).map(async ([k, url]) => {
    const g = await loader.loadAsync(url);
    // Matte, shadow-casting, and the doubled "Armature|Name" clips dropped
    g.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
        const m = o.material;
        const cut = m.transparent || m.alphaTest > 0;
        o.material = new THREE.MeshStandardMaterial({
          color: m.color, roughness: 0.95, metalness: 0, map: m.map || null, flatShading: false,
          alphaTest: cut ? 0.5 : 0, side: cut || m.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide,
        });
        o.material.name = m.name;
      }
    });
    const clips = {};
    for (const c of g.animations) {
      const name = c.name.includes('|') ? c.name.split('|').pop() : c.name;
      if (!clips[name] || c.name.includes('|')) clips[name] = c;
    }
    MODELS[k] = { scene: g.scene, clips };
  }));
  return MODELS;
}

// A wooden chest with iron bands (Quaternius, CC0), 0.9 m wide, front to
// +z. Its lid is hinged at the back: userData.lid.rotation.x < 0 opens it.
export function chestModel() {
  if (!MODELS.chest) return null;
  const inner = MODELS.chest.scene.clone(true);
  const root = new THREE.Group();
  root.add(inner);
  root.updateMatrixWorld(true);
  const lid = new THREE.Group();
  lid.position.set(0, 0.53, -0.39);
  root.add(lid);
  root.updateMatrixWorld(true);
  const tops = [];
  inner.traverse((o) => { if (o.isMesh && /Top/i.test(o.name)) tops.push(o); });
  for (const o of tops) lid.attach(o);
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; } });
  const g = new THREE.Group();
  root.scale.setScalar(0.76);
  g.add(root);
  g.userData.lid = lid;
  return g;
}

// One of the static props (rocks, plants, logs) as a single geometry with a
// material group per part, sized to a target width (x and z) and standing on
// y = 0, ready for instancing. keep(mesh) can drop parts. yScale squashes or
// stretches the height.
const _propCache = new Map();
export function propGeometry(name, width, { keep = null, yScale = 1, sink = 0 } = {}) {
  const key = `${name}|${width}|${yScale}|${sink}|${keep ? keep.toString() : ''}`;
  if (_propCache.has(key)) return _propCache.get(key);
  const M = MODELS[name];
  if (!M) return null;
  M.scene.updateMatrixWorld(true);
  const geos = [], mats = [];
  M.scene.traverse((o) => {
    if (!o.isMesh || (keep && !keep(o))) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    geos.push(g);
    mats.push(o.material);
  });
  const geo = mergeGeometries(geos, true);
  geo.computeBoundingBox();
  const b = geo.boundingBox, c = new THREE.Vector3();
  b.getCenter(c);
  const k = width / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  geo.translate(-c.x, -b.min.y, -c.z);
  geo.scale(k, k * yScale, k);
  if (sink) geo.translate(0, -sink * (b.max.y - b.min.y) * k * yScale, 0);
  geo.computeBoundingSphere();
  const out = { geo, mats: mats.length === 1 ? mats[0] : mats };
  _propCache.set(key, out);
  return out;
}
