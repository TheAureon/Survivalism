// Meshes for held items. Each is built with the grip at the origin and the
// handle pointing along +Y.
import * as THREE from 'three';
import { buildSnare, buildRack, buildChest } from '../world/camp.js';
import { branch, knapped, lashing, handleMat, barkMat, flintMat, stoneMat, cordMat } from './craft.js';
import { propGeometry } from '../assets/assets.js';

const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b2c, roughness: 0.85 });
const stone = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9, flatShading: true });
const binding = new THREE.MeshStandardMaterial({ color: 0x3d3326, roughness: 1 });
const meatMat = new THREE.MeshStandardMaterial({ color: 0xa8423a, roughness: 0.6 });
const cookedMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.7 });
const berryMat = new THREE.MeshStandardMaterial({ color: 0x9b1020, roughness: 0.35 });
const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.8 });
const spoiledMat = new THREE.MeshStandardMaterial({ color: 0x5d6b3a, roughness: 0.6 });
const clothMat = new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 1 });
function strawTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d6b56a';
  g.fillRect(0, 0, 64, 64);
  // Plaited bands of grass
  for (let y = 0; y < 64; y += 4) {
    for (let x = 0; x < 64; x += 8) {
      const o = (y / 4) % 2 ? 4 : 0;
      g.fillStyle = (x + y) % 16 ? '#c49d52' : '#e3c67f';
      g.fillRect(x + o, y, 6, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const strawMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: strawTexture(), roughness: 1, side: THREE.DoubleSide });
const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
const furMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
const furRimMat = new THREE.MeshStandardMaterial({ color: 0xb59a78, roughness: 1, flatShading: true });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });

function handle(len, r = 0.025) {
  // A peeled, slightly crooked haft; grip at the origin
  return branch(len, r, r * 0.82, { bend: 0.025, y0: -0.1, mat: handleMat });
}

export function createItemMesh(type) {
  const g = new THREE.Group();
  g.name = type;
  switch (type) {
    case 'axe': {
      g.add(handle(0.65, 0.024));
      // Wedge of knapped flint seated through the haft, bound with cord
      const head = knapped(0.075, 1.55, 1.05, 0.38);
      head.position.set(0.085, 0.47, 0);
      const butt = knapped(0.03, 1.2, 1, 0.6);
      butt.position.set(-0.035, 0.47, 0);
      g.add(head, butt, lashing(0.47, 0.026, 6, 0.1));
      break;
    }
    case 'iron_axe': {
      g.add(handle(0.66, 0.024));
      // A forged bit from ship's iron: flared edge, wedged through the haft
      const iron = new THREE.MeshStandardMaterial({ color: 0x5f5d58, roughness: 0.55, metalness: 0.6 });
      const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.03, 0.04, 4, 1).rotateZ(Math.PI / 2).scale(1.4, 1.1, 0.9), iron);
      bit.position.set(0.08, 0.5, 0);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.028), new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.35, metalness: 0.8 }));
      edge.position.set(0.155, 0.5, 0);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.045), iron);
      eye.position.set(0, 0.5, 0);
      g.add(bit, edge, eye);
      break;
    }
    case 'iron_pickaxe': {
      g.add(handle(0.72, 0.025));
      const iron = new THREE.MeshStandardMaterial({ color: 0x5f5d58, roughness: 0.55, metalness: 0.6 });
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.42, 6).rotateZ(Math.PI / 2), iron);
      head.position.set(0.02, 0.58, 0);
      head.rotation.z = 0.06;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.05), iron);
      eye.position.set(0, 0.58, 0);
      g.add(head, eye);
      break;
    }
    case 'iron_knife': {
      g.add(handle(0.2, 0.017));
      g.add(lashing(0.1, 0.019, 5, 0.06));
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.2, 0.035), new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 0.35, metalness: 0.8 }));
      blade.position.y = 0.3;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.06), new THREE.MeshStandardMaterial({ color: 0x5f5d58, roughness: 0.6, metalness: 0.5 }));
      guard.position.y = 0.2;
      g.add(blade, guard);
      break;
    }
    case 'iron': {
      // A few rusty bolts, a spike and a strap of salvaged ship's iron
      const rust = new THREE.MeshStandardMaterial({ color: 0x6e4a32, roughness: 0.9, metalness: 0.3 });
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.045), rust);
      strap.rotation.y = 0.3;
      const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.004, 0.2, 5).rotateZ(Math.PI / 2), rust);
      spike.position.set(0, 0.02, 0.06);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 10), rust);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-0.08, 0.01, -0.05);
      g.add(strap, spike, ring);
      break;
    }
    case 'pickaxe': {
      g.add(handle(0.7, 0.025));
      const head = knapped(0.05, 4.2, 0.75, 0.7);
      head.position.set(0.07, 0.55, 0);
      head.rotation.z = -0.08;
      g.add(head, lashing(0.55, 0.027, 7, 0.11));
      break;
    }
    case 'spear': {
      const shaft = branch(1.72, 0.021, 0.016, { bend: 0.012, y0: -0.4, mat: handleMat });
      // Leaf-shaped flint point
      const tip = knapped(0.045, 0.75, 3.2, 0.3);
      tip.position.y = 1.43;
      g.add(shaft, tip, lashing(1.31, 0.018, 6, 0.09));
      break;
    }
    case 'torch': {
      g.add(handle(0.5, 0.026));
      // Bundle of resinous bark and grass bound at the head
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2;
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.16, 4), i % 2 ? binding : new THREE.MeshStandardMaterial({ color: 0x2a1d12, roughness: 1 }));
        s.position.set(Math.cos(a) * 0.03, 0.44, Math.sin(a) * 0.03);
        s.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
        g.add(s);
      }
      g.add(lashing(0.4, 0.03, 4, 0.05));
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 7), flameMat);
      flame.position.y = 0.58;
      flame.name = 'flame';
      const light = new THREE.PointLight(0xff8a30, 4, 14, 1.6);
      light.position.y = 0.6;
      light.name = 'torchLight';
      g.add(flame, light);
      break;
    }
    case 'waterskin': {
      const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), leatherMat);
      pouch.scale.set(1, 1.3, 0.7);
      pouch.position.y = 0.08;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.06, 6), binding);
      neck.position.y = 0.19;
      g.add(pouch, neck);
      break;
    }
    case 'splint': {
      for (const sx of [-0.03, 0.03]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.35, 0.03), wood);
        st.position.set(sx, 0.15, 0);
        g.add(st);
      }
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), clothMat);
      w.position.y = 0.15;
      g.add(w);
      break;
    }
    case 'bedroll': {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 10), leatherMat);
      r.rotation.z = Math.PI / 2;
      r.position.y = 0.08;
      g.add(r);
      break;
    }
    case 'raw_fish':
    case 'cooked_fish': {
      // A whole fish: flat-shaded body and tail
      const mat = new THREE.MeshStandardMaterial({ color: type === 'raw_fish' ? 0x8ea4aa : 0xb7814a, roughness: type === 'raw_fish' ? 0.35 : 0.8, metalness: type === 'raw_fish' ? 0.25 : 0, flatShading: true });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), mat);
      body.scale.set(0.45, 0.7, 1.6);
      body.position.y = 0.06;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 4), mat);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(0.3, 1, 1);
      tail.position.set(0, 0.06, -0.2);
      g.add(body, tail);
      break;
    }
    case 'raw_meat':
    case 'spoiled_meat':
    case 'burnt_meat':
    case 'cooked_meat': {
      const mat = { raw_meat: meatMat, cooked_meat: cookedMat, spoiled_meat: spoiledMat, burnt_meat: binding }[type];
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat);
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
    case 'shelter':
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
    case 'bow_drill': {
      // Curved bow with its string, spindle and a small hearth board
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 5, 14, Math.PI * 0.7), wood);
      bow.rotation.z = Math.PI / 2 - Math.PI * 0.35;
      bow.position.set(0.05, 0.2, 0);
      g.add(bow);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.46, 4), binding);
      cord.position.set(-0.17, 0.2, 0);
      g.add(cord);
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), wood);
      spindle.position.set(-0.05, 0.12, 0.06);
      g.add(spindle);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.02), wood);
      board.position.set(0.1, 0.05, 0.08);
      g.add(board);
      g.traverse((o) => { o.castShadow = true; });
      break;
    }
    case 'cordage': {
      // A coil of twisted cord
      const cord = new THREE.MeshStandardMaterial({ color: 0x9a8a55, roughness: 1 });
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.06 - i * 0.012, 0.009, 5, 18), cord);
        t.position.set(0, 0.06 + i * 0.012, 0);
        t.rotation.x = Math.PI / 2 + i * 0.08;
        t.castShadow = true;
        g.add(t);
      }
      break;
    }
    case 'flake': {
      const m = knapped(0.055, 1.5, 0.32, 0.95);
      m.position.y = 0.02;
      g.add(m);
      break;
    }
    case 'knife': {
      g.add(handle(0.2, 0.017));
      g.add(lashing(0.1, 0.019, 5, 0.06));
      const blade = knapped(0.045, 0.62, 2.6, 0.22);
      blade.position.y = 0.2;
      g.add(blade);
      break;
    }
    case 'wood': {
      // A short bundle of gathered branches
      for (let i = 0; i < 3; i++) {
        const b = branch(0.8, 0.034, 0.022, { bend: 0.07, y0: -0.25, twig: i === 1 });
        b.position.set((i - 1) * 0.055, 0, (i % 2) * 0.03);
        b.rotation.z = (i - 1) * 0.1;
        g.add(b);
      }
      break;
    }
    case 'stone': {
      const m = knapped(0.07, 1.15, 0.8, 1, stoneMat, 0);
      m.position.y = 0.05;
      g.add(m);
      break;
    }
    case 'fiber': {
      // A twisted hank of grass stems, tied in the middle
      const mat = new THREE.MeshStandardMaterial({ color: 0x8b9450, roughness: 0.95, side: THREE.DoubleSide });
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.34), mat);
        st.position.set(Math.cos(a) * 0.02, 0.12, Math.sin(a) * 0.02);
        st.rotation.set(Math.sin(a) * 0.12, a, -Math.cos(a) * 0.12);
        g.add(st);
      }
      g.add(lashing(0.12, 0.022, 3, 0.03));
      break;
    }
    case 'hide':
    case 'leather':
    case 'fur_coat':
    case 'woven_pack':
    case 'hide_pack': {
      const color = { hide: 0x7a5534, leather: 0xb08a5e, fur_coat: 0x8a6a4a, woven_pack: 0x9a8a50, hide_pack: 0x5a4630 }[type];
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.2), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
      m.position.set(0, 0.05, 0.08);
      m.castShadow = true;
      g.add(m);
      break;
    }
    // Headwear: built with the bottom of the crown at the origin
    case 'straw_hat': {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.235, 0.17, 24, 1, false), strawMat);
      crown.position.y = 0.085;
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), strawMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.17;
      // A gently drooping brim
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.43, 0.05, 32, 1, true), strawMat);
      brim.position.y = -0.01;
      const brimTop = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.43, 32), strawMat);
      brimTop.rotation.x = -Math.PI / 2;
      brimTop.position.y = 0.015;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.236, 0.04, 24), hatBandMat);
      band.position.y = 0.035;
      for (const m of [crown, top, brim, brimTop, band]) { m.castShadow = true; g.add(m); }
      break;
    }
    case 'fur_cap': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.235, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), furMat);
      dome.scale.y = 0.85;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.045, 8, 24), furRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.01;
      for (const m of [dome, rim]) { m.castShadow = true; g.add(m); }
      break;
    }
    case 'bow': {
      // A curved stave held at the grip, strung with cord
      const stave = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.016, 5, 18, Math.PI * 0.62), wood);
      stave.rotation.z = Math.PI - Math.PI * 0.31;
      stave.position.set(0.68, 0, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 6), binding);
      grip.position.set(-0.06, 0, 0);
      const ends = Math.sin(Math.PI * 0.31) * 0.75;
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, ends * 2, 3), clothMat);
      string.position.set(0.68 - Math.cos(Math.PI * 0.31) * 0.75, 0, 0);
      g.add(stave, grip, string);
      g.userData.string = string;
      g.traverse((o) => { o.castShadow = true; });
      break;
    }
    case 'arrow': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.72, 5), wood);
      shaft.position.y = 0.26;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 5), binding);
      point.position.y = 0.65;
      g.add(shaft, point);
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.09, 0.025), clothMat);
        f.position.set(Math.cos(i * 2.09) * 0.012, -0.05, Math.sin(i * 2.09) * 0.012);
        f.rotation.y = -i * 2.09;
        g.add(f);
      }
      g.traverse((o) => { o.castShadow = true; });
      break;
    }
    case 'yarrow':
    case 'mint': {
      const leaf = new THREE.MeshStandardMaterial({ color: type === 'mint' ? 0x4f8a45 : 0x6b8a4a, roughness: 0.9, flatShading: true });
      const flower = new THREE.MeshStandardMaterial({ color: type === 'mint' ? 0xb79ad0 : 0xece6d2, roughness: 0.9 });
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.2, 4), leaf);
        st.position.set((i - 1) * 0.025, 0.1, 0);
        st.rotation.z = (i - 1) * 0.2;
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 3), leaf);
        lf.scale.set(0.5, 1.4, 0.2);
        lf.position.set((i - 1) * 0.04, 0.08, 0.01);
        lf.rotation.z = (i - 1) * 0.6;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(type === 'mint' ? 0.014 : 0.026, 6, 4), flower);
        fl.scale.y = type === 'mint' ? 2 : 0.5;
        fl.position.set((i - 1) * 0.045, 0.2, 0);
        g.add(st, lf, fl);
      }
      break;
    }
    case 'chanterelle':
    case 'redcap': {
      const capMat = new THREE.MeshStandardMaterial({ color: type === 'redcap' ? 0xb8281e : 0xe0a63a, roughness: 0.7 });
      const stemMat = new THREE.MeshStandardMaterial({ color: type === 'redcap' ? 0xeee6d6 : 0xe9b85a, roughness: 0.9 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.07, 6), stemMat);
      stem.position.y = 0.035;
      const cap = type === 'redcap'
        ? new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat)
        : new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.05, 10, 1, true), capMat);
      if (type === 'chanterelle') cap.rotation.x = Math.PI;
      cap.position.y = 0.075;
      g.add(stem, cap);
      if (type === 'redcap') {
        const spot = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9 });
        for (let i = 0; i < 6; i++) {
          const d = new THREE.Mesh(new THREE.SphereGeometry(0.007, 4, 3), spot);
          const a = i * 1.05, r = 0.028 + (i % 2) * 0.01;
          d.position.set(Math.cos(a) * r, 0.075 + Math.sqrt(Math.max(0, 0.0025 - r * r)), Math.sin(a) * r);
          g.add(d);
        }
      }
      break;
    }
    case 'jerky': {
      const mat = new THREE.MeshStandardMaterial({ color: 0x5e2f1a, roughness: 0.9, flatShading: true });
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.01), mat);
        s.position.set((i - 1) * 0.04, 0.08, i * 0.005);
        s.rotation.z = (i - 1) * 0.15;
        g.add(s);
      }
      break;
    }
    case 'dried_fish': {
      const mat = new THREE.MeshStandardMaterial({ color: 0x9c7446, roughness: 0.9, flatShading: true });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), mat);
      body.scale.set(0.25, 0.65, 1.5);
      body.position.y = 0.04;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4), mat);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(0.2, 1, 1);
      tail.position.set(0, 0.04, -0.18);
      g.add(body, tail);
      break;
    }
    case 'snare': g.add(buildSnare()); break;
    case 'drying_rack': g.add(buildRack()); break;
    case 'chest': g.add(buildChest()); break;
    // Parts for Pell's boat
    case 'compass': {
      const prop = propGeometry('compass', 0.16);
      if (prop) { const m = new THREE.Mesh(prop.geo, prop.mats); m.castShadow = true; g.add(m); break; }
      const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.4, metalness: 0.7 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.13), wood);
      box.position.y = 0.025;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), brass);
      bowl.position.y = 0.06;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), clothMat);
      face.rotation.x = -Math.PI / 2; face.position.y = 0.076;
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.004, 0.07), new THREE.MeshStandardMaterial({ color: 0x9a1b1b }));
      needle.position.y = 0.079; needle.rotation.y = 0.5;
      g.add(box, bowl, face, needle);
      break;
    }
    case 'sea_chart': {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 10), clothMat);
      roll.position.y = 0.21;
      g.add(roll);
      for (const y of [0.1, 0.32]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 4, 10), cordMat); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
      break;
    }
    case 'pitch': {
      const clay = new THREE.MeshStandardMaterial({ color: 0x8c5a3a, roughness: 0.9 });
      const pts = [[0, 0], [0.07, 0], [0.1, 0.05], [0.1, 0.12], [0.07, 0.17], [0.06, 0.19], [0.07, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
      const pot = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), clay);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.015, 12), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.3 }));
      lid.position.y = 0.19;
      g.add(pot, lid);
      break;
    }
    case 'sailcloth': {
      const fold = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.3), clothMat);
      fold.position.y = 0.07;
      g.add(fold);
      for (const x of [-0.12, 0.12]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.31), cordMat); t.position.set(x, 0.07, 0); g.add(t); }
      break;
    }
    case 'oars': {
      for (const x of [-0.05, 0.05]) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.3, 7), handleMat);
        shaft.position.set(x, 0.65, 0);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.018), handleMat);
        blade.position.set(x, 1.45, 0);
        g.add(shaft, blade);
      }
      g.add(lashing(0.4, 0.07, 3, 0.04));
      break;
    }
    default:
      break;
  }
  return g;
}
