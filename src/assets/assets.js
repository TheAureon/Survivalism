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

export const MODELS = {};

export async function loadModels() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const list = { adventurer: adventurerUrl, deer: deerUrl, stag: stagUrl, wolf: wolfUrl };
  await Promise.all(Object.entries(list).map(async ([k, url]) => {
    const g = await loader.loadAsync(url);
    // Matte, shadow-casting, and the doubled "Armature|Name" clips dropped
    g.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
        const m = o.material;
        o.material = new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.95, metalness: 0, map: m.map || null, flatShading: false });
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
