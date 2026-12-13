// Set dressing for the title screen only: a few gulls wheeling over the
// shore and warm motes of dust drifting through the low sunlight.
import * as THREE from 'three';

function moteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gull(mat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 3, 6), mat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wingGeo = new THREE.BufferGeometry();
  // A swept wing: root at the body, bent at the wrist
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.16, 0.7, 0.06, 0.02, 0.7, 0.06, 0.02, 0, 0, 0.16, 1.3, -0.04, 0.3], 3));
  wingGeo.computeVertexNormals();
  const wings = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    const w = new THREE.Mesh(wingGeo, mat);
    w.scale.x = side;
    pivot.add(w);
    g.add(pivot);
    wings.push(pivot);
  }
  g.userData.wings = wings;
  return g;
}

export class TitleScene {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.t = 0;

    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1a1c20, side: THREE.DoubleSide });
    this.gulls = [];
    for (let i = 0; i < 6; i++) {
      const b = gull(birdMat);
      b.scale.setScalar(0.65 + Math.random() * 0.3);
      b.userData.phase = Math.random() * 6.28;
      b.userData.r = 12 + Math.random() * 14;
      b.userData.h = 9 + Math.random() * 7;
      b.userData.speed = (0.06 + Math.random() * 0.04) * (i % 3 === 0 ? -1 : 1);
      b.userData.flap = 3 + Math.random() * 1.5;
      this.group.add(b);
      this.gulls.push(b);
    }

    const N = 160;
    const pos = new Float32Array(N * 3);
    this.motes = [];
    for (let i = 0; i < N; i++) this.motes.push({ x: (Math.random() - 0.5) * 30, y: Math.random() * 9, z: (Math.random() - 0.5) * 30, s: Math.random() * 6.28 });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = new THREE.PointsMaterial({
      map: moteTexture(), color: 0xffd9a0, size: 0.16, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.points = new THREE.Points(geo, this.moteMat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  set visible(v) { this.group.visible = v; }

  // center: the point the camera circles; camera: for the motes
  update(dt, center, ground, camera) {
    this.t += dt;
    const t = this.t;
    for (const b of this.gulls) {
      const u = b.userData;
      const a = u.phase + t * u.speed;
      const x = center.x + Math.cos(a) * u.r, z = center.z + Math.sin(a) * u.r * 0.7;
      b.position.set(x, ground + u.h + Math.sin(t * 0.3 + u.phase) * 2, z);
      // Face along the circle and bank into the turn
      b.rotation.set(0, -a + (u.speed > 0 ? 0 : Math.PI), u.speed > 0 ? -0.25 : 0.25);
      // Flap in bursts, then glide
      const glide = Math.sin(t * 0.4 + u.phase) > 0.2;
      const f = glide ? 0.12 : Math.sin(t * u.flap * 2 + u.phase) * 0.55;
      u.wings[0].rotation.z = f;
      u.wings[1].rotation.z = -f;
    }
    // Motes drift around the camera, wrapping in a box
    const p = this.points.geometry.attributes.position.array;
    const cx = camera.position.x, cy = camera.position.y - 4, cz = camera.position.z;
    this.motes.forEach((m, i) => {
      m.x += Math.sin(t * 0.3 + m.s) * dt * 0.25 + dt * 0.15;
      m.y += Math.sin(t * 0.5 + m.s * 2) * dt * 0.12;
      m.z += Math.cos(t * 0.25 + m.s) * dt * 0.2;
      p[i * 3] = cx + (((m.x % 30) + 45) % 30) - 15;
      p[i * 3 + 1] = cy + (((m.y % 9) + 9) % 9);
      p[i * 3 + 2] = cz + (((m.z % 30) + 45) % 30) - 15;
    });
    this.points.geometry.attributes.position.needsUpdate = true;
    this.moteMat.opacity = 0.55 + Math.sin(t * 0.7) * 0.15;
  }
}
