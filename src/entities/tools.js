// Meshes for held items. Each is built with the grip at the origin and the
// handle pointing along +Y.
import * as THREE from 'three';

const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b2c, roughness: 0.85 });
const stone = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9, flatShading: true });
const binding = new THREE.MeshStandardMaterial({ color: 0x3d3326, roughness: 1 });
const meatMat = new THREE.MeshStandardMaterial({ color: 0xa8423a, roughness: 0.6 });
const cookedMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.7 });
const berryMat = new THREE.MeshStandardMaterial({ color: 0x9b1020, roughness: 0.35 });
const clothMat = new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 1 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });

function handle(len, r = 0.025) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, len, 7), wood);
  m.position.y = len / 2 - 0.1;
  m.castShadow = true;
  return m;
}

export function createItemMesh(type) {
  const g = new THREE.Group();
  g.name = type;
  switch (type) {
    case 'axe': {
      g.add(handle(0.65));
      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), stone);
      head.scale.set(1.6, 1.0, 0.45);
      head.position.set(0.08, 0.5, 0);
      head.castShadow = true;
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 7), binding);
      wrap.position.y = 0.5;
      g.add(head, wrap);
      break;
    }
    case 'pickaxe': {
      g.add(handle(0.7));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.42, 5), stone);
      head.rotation.z = Math.PI / 2;
      head.position.set(0.12, 0.56, 0);
      const back = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 5), stone);
      back.rotation.z = -Math.PI / 2;
      back.position.set(-0.1, 0.56, 0);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 7), binding);
      wrap.position.y = 0.56;
      g.add(head, back, wrap);
      break;
    }
    case 'spear': {
      const h = handle(1.7, 0.022);
      h.position.y = 0.45;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 4), stone);
      tip.position.y = 1.42;
      tip.castShadow = true;
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 7), binding);
      wrap.position.y = 1.3;
      g.add(h, tip, wrap);
      break;
    }
    case 'torch': {
      g.add(handle(0.5, 0.028));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 7), binding);
      top.position.y = 0.42;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 7), flameMat);
      flame.position.y = 0.55;
      flame.name = 'flame';
      const light = new THREE.PointLight(0xff8a30, 4, 14, 1.6);
      light.position.y = 0.6;
      light.name = 'torchLight';
      g.add(top, flame, light);
      break;
    }
    case 'raw_meat':
    case 'cooked_meat': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), type === 'raw_meat' ? meatMat : cookedMat);
      m.scale.set(1.3, 0.7, 1);
      m.position.y = 0.05;
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 5), clothMat);
      bone.rotation.z = Math.PI / 2;
      bone.position.set(0.14, 0.05, 0);
      g.add(m, bone);
      break;
    }
    case 'berries': {
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), berryMat);
        b.position.set(Math.cos(i) * 0.04, 0.04 + (i % 2) * 0.03, Math.sin(i * 2) * 0.04);
        g.add(b);
      }
      break;
    }
    case 'bandage': {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), clothMat);
      b.rotation.z = Math.PI / 2;
      b.position.y = 0.05;
      g.add(b);
      break;
    }
    case 'campfire': {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), wood);
        l.rotation.z = Math.PI / 2;
        l.rotation.y = i * 1.0;
        l.position.y = 0.05 + i * 0.03;
        g.add(l);
      }
      break;
    }
    default:
      break;
  }
  return g;
}
