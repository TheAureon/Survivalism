// A lean-to shelter: blocks rain and wind and gives better sleep.
import * as THREE from 'three';

const pole = new THREE.MeshStandardMaterial({ color: 0x5e4630, roughness: 0.9 });

export class Shelter {
  constructor(scene, textures, x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    // Front posts and ridge pole (open side faces +Z)
    for (const sx of [-1.2, 1.2]) add(new THREE.CylinderGeometry(0.05, 0.06, 1.65, 6), pole, sx, 0.8, 0.9);
    add(new THREE.CylinderGeometry(0.045, 0.045, 2.8, 6), pole, 0, 1.6, 0.9, 0, 0, Math.PI / 2);
    // Sloped rafters down to the ground at the back
    const len = Math.hypot(1.6, 2.0);
    const slope = Math.atan2(2.0, 1.6);
    for (let i = 0; i < 8; i++) {
      const px = -1.15 + i * (2.3 / 7);
      add(new THREE.CylinderGeometry(0.035, 0.04, len, 5), pole, px, 0.8, -0.1, slope, 0, 0);
    }
    // Bough roof: overlapping slabs of green boughs, flat-shaded like the trees
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x4f7340, roughness: 0.85, flatShading: true });
    const roofMat2 = new THREE.MeshStandardMaterial({ color: 0x3f6236, roughness: 0.85, flatShading: true });
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const t = (r + 0.5) / 4;
        add(new THREE.BoxGeometry(1.4, 1.1, 0.1), (r + c) % 2 ? roofMat : roofMat2,
          -0.95 + c * 0.63 + (Math.random() - 0.5) * 0.15,
          1.6 - t * 1.6 + 0.08,
          0.9 - t * 2.0 - 0.05,
          slope + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.4, 0);
      }
    }
    // Packed bark/leaf layer underneath so the roof is actually waterproof
    const thatch = new THREE.MeshStandardMaterial({ color: 0x35472a, roughness: 1, side: THREE.DoubleSide });
    add(new THREE.PlaneGeometry(2.5, len), thatch, 0, 0.8, -0.1, slope, 0, 0);
    // Bed of boughs on the floor
    const bed = new THREE.MeshStandardMaterial({ color: 0x5b7046, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(1.7, 0.9, 0.08), bed, (i - 1) * 0.5, 0.06, -0.1, -Math.PI / 2, 0, (Math.random() - 0.5) * 0.4);
    scene.add(this.group);
    this.radius = 0; // walk-in; posts are thin
  }

  // Is the point under the roof?
  covers(x, z) {
    const dx = x - this.x, dz = z - this.z;
    const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
    const lx = dx * c + dz * s, lz = -dx * s + dz * c;
    return Math.abs(lx) < 1.3 && lz > -1.0 && lz < 1.1;
  }

  near(x, z, r) { return Math.hypot(x - this.x, z - this.z) < r; }
}
