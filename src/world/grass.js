// GPU grass: a field of instanced blades that wraps around the camera and
// reads terrain height/density from a texture, so it never needs rebuilding.
import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { WORLD_SIZE, TERRAIN_N, SEGMENTS, GROUND_GLSL } from './terrain.js';

const vertexShader = /* glsl */`
  attribute vec3 offset;
  attribute vec4 rnd;
  uniform vec3 uCenter;
  uniform float uHalf;
  uniform sampler2D uHeight;
  uniform float uWorld;
  uniform float uTexN;
  uniform float uTime;
  varying float vY;
  varying float vVar;
  varying vec3 vWorld;
  varying vec3 vNormal;

  void main() {
    vec2 c = uCenter.xz;
    vec2 p = offset.xz;
    p += floor((c - p) / (2.0 * uHalf) + 0.5) * 2.0 * uHalf;
    vec2 uv = ((p + uWorld * 0.5) / uWorld * (uTexN - 1.0) + 0.5) / uTexN;
    vec4 hd = texture2D(uHeight, uv);
    float dist = length(p - c);
    float fade = 1.0 - smoothstep(uHalf * 0.55, uHalf * 0.95, dist);
    float keep = step(rnd.z, hd.g);           // density mask
    float s = fade * keep * (0.45 + rnd.y * 0.55);

    vec3 pos = position;
    pos.y *= s;
    pos.x *= s > 0.001 ? 1.0 : 0.0;
    float a = rnd.x * 6.2831;
    float ca = cos(a), sa = sin(a);
    pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;

    // Wind gusts travelling across the field
    float gust = sin(uTime * 1.6 + p.x * 0.11 + p.y * 0.07) * 0.5 + 0.5;
    gust = gust * gust * 0.6 + sin(uTime * 4.0 + rnd.x * 30.0) * 0.06;
    float bend = (gust + rnd.w * 0.25) * position.y * position.y;
    pos.x += bend * 0.24 * s;
    pos.z += bend * 0.11 * s;
    pos.y -= bend * 0.08 * s;

    vec3 world = vec3(p.x, hd.r - 0.03, p.y) + pos;
    vWorld = world;
    vY = position.y;
    vVar = rnd.w;
    vNormal = normalize(vec3(-sa * 0.3 + 0.2, 1.0, ca * 0.3));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform vec3 uAmbient;
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform vec3 uCam;
  uniform sampler2D tMacro;
  uniform sampler2D tShade;
  varying float vY;
  varying float vVar;
  varying vec3 vWorld;
  varying vec3 vNormal;
  ${GROUND_GLSL}

  void main() {
    // The ground's own colour at the root, a little lighter and warmer at
    // the tip, so the field melts into the soil instead of sitting on it
    vec3 ground = groundGrass(vWorld.xz, tMacro);
    // Low contrast between blade and soil: the field reads as a soft pile,
    // not as separate spikes
    vec3 base = mix(ground * 0.95, ground * vec3(1.07, 1.07, 1.04), vY);
    base = mix(base, ground * vec3(1.1, 1.07, 0.96), vVar * vY * 0.2);
    float shade = contactShade(vWorld.xz, tShade);
    base *= mix(shade, 1.0 - (1.0 - shade) * 0.55, vY);
    float ndl = max(dot(vNormal, uLightDir), 0.0) * 0.35 + 0.65;
    // Translucency when looking toward the light
    vec3 viewDir = normalize(vWorld - uCam);
    float sss = pow(max(dot(viewDir, uLightDir), 0.0), 4.0) * vY * 0.3;
    // Lambert like the rest of the scene: light / PI, with the blade's
    // lower part sitting in the shade of the others
    float occl = mix(0.92, 1.0, vY);
    vec3 col = base * (uLightColor * (ndl + sss) + uAmbient) * occl;
    float d = length(vWorld - uCam);
    float f = 1.0 - exp(-fogDensity * fogDensity * d * d);
    col = mix(col, fogColor, f);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Grass {
  constructor(scene, terrain, { count = 190000, half = 38 } = {}) {
    const rand = mulberry32(42);
    // A blade: tapered strip with 4 segments
    const segs = 4;
    const posArr = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const w = 0.038 * (1 - t * 0.85);
      posArr.push(-w, t * 0.7, 0, w, t * 0.7, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    // normalised height for shading (position.y / 0.7) handled by scaling below
    const geo = new THREE.InstancedBufferGeometry();
    const pos = new Float32Array(posArr);
    for (let i = 1; i < pos.length; i += 3) pos[i] /= 0.7;
    // keep normalised 0..1 in position.y, scale real height via matrix in shader
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    // The same blades as ever (same seed, same order), sorted into a grid of
    // cells so the cells behind the camera, or past where the grass fades
    // out, can be skipped instead of being worked out and thrown away
    const G = 8, cw = (2 * half) / G;
    const cells = Array.from({ length: G * G }, () => ({ off: [], rnd: [] }));
    for (let i = 0; i < count; i++) {
      const x = (rand() * 2 - 1) * half, z = (rand() * 2 - 1) * half;
      const r = [rand(), rand(), rand(), rand()];
      const gx = Math.min(G - 1, Math.floor((x + half) / cw)), gz = Math.min(G - 1, Math.floor((z + half) / cw));
      const c = cells[gz * G + gx];
      c.off.push(x, 0, z);
      c.rnd.push(...r);
    }

    this.uniforms = {
      uCenter: { value: new THREE.Vector3() },
      uHalf: { value: half },
      uHeight: { value: terrain.heightTexture },
      uWorld: { value: WORLD_SIZE },
      uTexN: { value: TERRAIN_N },
      uTime: { value: 0 },
      uLightDir: { value: new THREE.Vector3(0, 1, 0) },
      uLightColor: { value: new THREE.Color() },
      uAmbient: { value: new THREE.Color() },
      fogColor: { value: new THREE.Color() },
      fogDensity: { value: 0.002 },
      uCam: { value: new THREE.Vector3() },
      tMacro: { value: terrain.macroTex },
      tShade: { value: terrain.shadeTex },
    };
    const mat = new THREE.ShaderMaterial({
      // Ankle to knee high: enough to move in the wind, never enough to hide the ground
      vertexShader: vertexShader.replace('vec3 pos = position;', 'vec3 pos = position; pos.y *= 0.4;'),
      fragmentShader,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
    });
    this.half = half;
    this.terrain = terrain;
    this.cells = [];
    this.mesh = new THREE.Group();
    cells.forEach((c, k) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', geo.attributes.position);
      g.setIndex(geo.index);
      g.setAttribute('offset', new THREE.InstancedBufferAttribute(new Float32Array(c.off), 3));
      g.setAttribute('rnd', new THREE.InstancedBufferAttribute(new Float32Array(c.rnd), 4));
      g.instanceCount = c.off.length / 3;
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false; // placed in the shader; culled by cull() instead
      const gx = k % G, gz = Math.floor(k / G);
      this.cells.push({ mesh: m, x0: -half + gx * cw, z0: -half + gz * cw, w: cw });
      this.mesh.add(m);
    });
    scene.add(this.mesh);
  }

  // Show only the cells that can put a blade on screen. The shader wraps the
  // field around the camera, so a cell lands in one or two places along each
  // axis; a cell is drawn if any of those pieces is inside the view and
  // closer than where the blades have faded to nothing.
  cull(camera) {
    camera.updateMatrixWorld();
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _f.setFromProjectionMatrix(_m);
    const h = this.half, c = this.uniforms.uCenter.value, fadeEnd = h * 0.95;
    const cam = camera.position;
    for (const cell of this.cells) {
      const xs = pieces(cell.x0, cell.w, c.x, h, _px), zs = pieces(cell.z0, cell.w, c.z, h, _pz);
      let show = false;
      for (let i = 0; i < xs && !show; i++) for (let j = 0; j < zs && !show; j++) {
        const x0 = _px[i * 2], x1 = _px[i * 2 + 1], z0 = _pz[j * 2], z1 = _pz[j * 2 + 1];
        const dx = Math.max(x0 - c.x, 0, c.x - x1), dz = Math.max(z0 - c.z, 0, c.z - z1);
        if (dx * dx + dz * dz >= fadeEnd * fadeEnd) continue;
        const [lo, hi] = this.heightRange(x0, z0, x1, z1);
        _b.min.set(x0 - 0.6, lo - 0.6, z0 - 0.6);
        _b.max.set(x1 + 0.6, hi + 1.0, z1 + 0.6);
        show = _f.intersectsBox(_b);
      }
      cell.mesh.visible = show;
    }
  }

  // Lowest and highest ground in a rectangle, from the terrain's height grid
  heightRange(x0, z0, x1, z1) {
    const T = this.terrain, H = T.heights, n = SEGMENTS + 1, cs = WORLD_SIZE / SEGMENTS, o = WORLD_SIZE / 2;
    const i0 = Math.max(0, Math.floor((x0 + o) / cs)), i1 = Math.min(SEGMENTS, Math.ceil((x1 + o) / cs));
    const j0 = Math.max(0, Math.floor((z0 + o) / cs)), j1 = Math.min(SEGMENTS, Math.ceil((z1 + o) / cs));
    let lo = Infinity, hi = -Infinity;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const y = H[j * n + i];
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    if (lo > hi) { lo = -50; hi = 50; } // off the map: be generous
    return [lo, hi];
  }

  update(elapsed, camera, env, scene) {
    const u = this.uniforms;
    u.uTime.value = elapsed;
    u.uCenter.value.copy(camera.position);
    u.uCam.value.copy(camera.position);
    u.uLightDir.value.copy(env.lightDir);
    u.uLightColor.value.copy(env.lightColor).multiplyScalar(env.sun.intensity / Math.PI);
    // Hemisphere fill plus a share of the sky light the ground gets from the environment map
    u.uAmbient.value.copy(env.ambientColor).multiplyScalar(1.15 / Math.PI)
      .add(_sky.copy(env.hemi.color).multiplyScalar((scene.environmentIntensity || 0) * 1.2));
    u.fogColor.value.copy(scene.fog.color);
    u.fogDensity.value = scene.fog.density;
  }
}

const _sky = new THREE.Color();
const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _b = new THREE.Box3();
const _px = new Float64Array(4), _pz = new Float64Array(4);

// Where an axis range [a, a + w] of the field lands once wrapped into the
// window [c - h, c + h] around the camera: up to two pieces, written to out
function pieces(a, w, c, h, out) {
  let n = 0;
  const k0 = Math.ceil((c - h - (a + w)) / (2 * h));
  for (let k = k0; k <= k0 + 1; k++) {
    const lo = Math.max(a + k * 2 * h, c - h), hi = Math.min(a + w + k * 2 * h, c + h);
    if (hi >= lo) { out[n * 2] = lo; out[n * 2 + 1] = hi; n++; }
  }
  return n;
}
