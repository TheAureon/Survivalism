// Inventory icons rendered from the items' own 3D models, so the UI shows
// the same objects you see in the world. Each icon is drawn once at startup
// at the item's grid aspect ratio (a 1×6 spear gets a tall 1:6 image).
import * as THREE from 'three';
import { ITEMS } from './items.js';
import { meshFor } from './world/ground.js';

const PX = 64; // pixels per grid cell
export const ICONS = {};      // at the item's grid shape
export const ICONS_SQ = {};   // square, long items laid diagonally

export function buildIcons() {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.25;
  r.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x403828, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(-2, 5, 3);
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  // Look down at the item from slightly in front, with -Z as "up" on screen
  const viewDir = new THREE.Vector3(0, 1, 0.45).normalize();
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();

  const draw = (id, w, h, diagonal) => {
    r.setSize(w * PX, h * PX, false);
    const pivot = new THREE.Group();
    const mesh = meshFor(id);
    mesh.position.set(0, 0, 0);
    mesh.rotation.y = 0;
    pivot.add(mesh);
    scene.add(pivot);

    // Line the model's long side up with the icon's long side (or the diagonal)
    box.setFromObject(pivot);
    const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
    const long = Math.max(sx, sz) > 1.6 * Math.min(sx, sz);
    if (diagonal && long) pivot.rotation.y = (sx > sz ? 1 : -1) * Math.PI / 4;
    else if (w !== h && (sx > sz) !== (w > h)) pivot.rotation.y = Math.PI / 2;
    pivot.updateMatrixWorld(true);
    box.setFromObject(pivot);
    box.getCenter(c);

    cam.position.copy(c).addScaledVector(viewDir, 10);
    cam.up.set(0, 0, -1);
    cam.lookAt(c);
    cam.updateMatrixWorld();
    let hx = 0.01, hy = 0.01;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      v.applyMatrix4(cam.matrixWorldInverse);
      hx = Math.max(hx, Math.abs(v.x));
      hy = Math.max(hy, Math.abs(v.y));
    }
    const aspect = w / h;
    if (hx / hy < aspect) hx = hy * aspect; else hy = hx / aspect;
    const m = diagonal && long ? 0.9 : 1.12; // diagonal boxes have empty corners
    cam.left = -hx * m; cam.right = hx * m; cam.top = hy * m; cam.bottom = -hy * m;
    cam.updateProjectionMatrix();

    r.render(scene, cam);
    scene.remove(pivot);
    return canvas.toDataURL('image/png');
  };

  for (const id of Object.keys(ITEMS)) {
    const [w, h] = ITEMS[id].size;
    ICONS[id] = draw(id, w, h, false);
    ICONS_SQ[id] = w === h ? ICONS[id] : draw(id, 1, 1, true);
  }
  r.dispose();
  r.forceContextLoss();
}
