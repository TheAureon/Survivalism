// Shared hand-made shapes for props: bent branches with bark, knapped stone
// and cord lashings. Used for held tools, dropped items and ground pickups.
import * as THREE from 'three';

let seed = 91;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function barkTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6a4a2e';
  g.fillRect(0, 0, 64, 256);
  // Long vertical fissures and lighter ridges
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 64, y = rnd() * 256, h = 20 + rnd() * 80;
    g.fillStyle = rnd() < 0.55 ? `rgba(40,26,14,${0.35 + rnd() * 0.4})` : `rgba(150,112,72,${0.25 + rnd() * 0.3})`;
    g.fillRect(x, y, 1 + rnd() * 2.2, h);
    g.fillRect(x, y - 256, 1 + rnd() * 2.2, h);
  }
  // Knots
  for (let i = 0; i < 4; i++) {
    const x = rnd() * 64, y = rnd() * 256;
    g.fillStyle = 'rgba(35,22,12,0.75)';
    g.beginPath(); g.ellipse(x, y, 2.5, 4, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const barkMap = barkTexture();
export const barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkMap, roughness: 0.95 });
// Peeled, worn wood for handles
export const handleMat = new THREE.MeshStandardMaterial({ color: 0xc9a77c, map: barkMap, roughness: 0.8 });
export const flintMat = new THREE.MeshStandardMaterial({ color: 0x55514d, roughness: 0.5, flatShading: true });
export const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a847b, roughness: 0.92, flatShading: true });
export const cordMat = new THREE.MeshStandardMaterial({ color: 0x7a6840, roughness: 1 });
export const cutMat = new THREE.MeshStandardMaterial({ color: 0xd9bf8f, roughness: 0.9 });

// A slightly crooked branch along +Y from y0 to y0+len
export function branch(len, r0, r1 = r0 * 0.75, { bend = 0.06, y0 = 0, mat = barkMat, twig = false, seg = 7 } = {}) {
  const a = rnd() * Math.PI * 2;
  const pts = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const off = Math.sin(t * Math.PI) * bend * len + (rnd() - 0.5) * bend * len * 0.4;
    pts.push(new THREE.Vector3(Math.cos(a) * off, y0 + t * len, Math.sin(a) * off));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 10, 1, seg, false);
  // Taper the tube from r0 to r1
  const p = geo.attributes.position, n = geo.attributes.normal;
  const ring = seg + 1;
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / ring) / 10;
    const r = r0 + (r1 - r0) * t;
    const c = curve.getPoint(t);
    p.setXYZ(i, c.x + n.getX(i) * r, c.y + n.getY(i) * r, c.z + n.getZ(i) * r);
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.5, uv.getX(i) * len * 1.6);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  // Cut ends
  for (const [t, r, flip] of [[0, r0, true], [1, r1, false]]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r, seg), cutMat);
    const c = curve.getPoint(t), d = curve.getTangent(t);
    cap.position.copy(c);
    cap.lookAt(c.clone().add(flip ? d.negate() : d));
    g.add(cap);
  }
  if (twig) {
    const tw = branch(len * 0.28, r1 * 0.55, r1 * 0.25, { bend: 0.1, mat, seg: 5 });
    const c = curve.getPoint(0.6);
    tw.position.copy(c);
    tw.rotation.set(0, rnd() * 6.28, 0.7);
    g.add(tw);
  }
  return g;
}

// A knapped stone: an irregular, many-faceted lump
export function knapped(size, sx = 1, sy = 1, sz = 1, mat = flintMat, detail = 1) {
  const geo = new THREE.IcosahedronGeometry(size, detail);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!cache.has(k)) cache.set(k, 0.82 + rnd() * 0.3);
    v.multiplyScalar(cache.get(k));
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

// Cord wound round a handle at height y, criss-crossing a head
export function lashing(y, r, turns = 5, h = 0.07) {
  const g = new THREE.Group();
  for (let i = 0; i < turns; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.0065, 4, 14), cordMat);
    t.position.y = y - h / 2 + (i / (turns - 1)) * h;
    t.rotation.x = Math.PI / 2 + (i % 2 ? 0.35 : -0.35);
    g.add(t);
  }
  return g;
}
