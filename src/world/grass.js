// GPU grass: a field of instanced blades that wraps around the camera and
// reads terrain height/density from a texture, so it never needs rebuilding.
import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { WORLD_SIZE, TERRAIN_N, GROUND_GLSL } from './terrain.js';
import { WX } from './weather.js';

const vertexShader = /* glsl */`
  attribute vec3 offset;
  attribute vec4 rnd;
  uniform vec3 uCenter;
  uniform float uHalf;
  uniform sampler2D uHeight;
  uniform float uWorld;
  uniform float uTexN;
  uniform float uTime;
  uniform float uWind;
  uniform float uSnowLine;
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
    // Lying snow buries the grass
    s *= 1.0 - smoothstep(uSnowLine - 5.0, uSnowLine + 20.0, hd.r) * 0.75;

    vec3 pos = position;
    pos.y *= s;
    pos.x *= s > 0.001 ? 1.0 : 0.0;
    float a = rnd.x * 6.2831;
    float ca = cos(a), sa = sin(a);
    pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;

    // Wind gusts travelling across the field
    float gust = sin(uTime * 1.6 + p.x * 0.11 + p.y * 0.07) * 0.5 + 0.5;
    gust = gust * gust * 0.6 + sin(uTime * 4.0 + rnd.x * 30.0) * 0.06;
    float bend = (gust * uWind + rnd.w * 0.25) * position.y * position.y;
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
  uniform float uWet;
  uniform float uSnowLine;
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
    base *= 1.0 - uWet * 0.22;
    base = mix(base, vec3(0.8, 0.83, 0.86), smoothstep(uSnowLine, uSnowLine + 25.0, vWorld.y) * (0.5 + vY * 0.4));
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
    const offsets = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offsets[i * 3] = (rand() * 2 - 1) * half;
      offsets[i * 3 + 2] = (rand() * 2 - 1) * half;
      rnd[i * 4] = rand();
      rnd[i * 4 + 1] = rand();
      rnd[i * 4 + 2] = rand();
      rnd[i * 4 + 3] = rand();
    }
    geo.setAttribute('offset', new THREE.InstancedBufferAttribute(offsets, 3));
    geo.setAttribute('rnd', new THREE.InstancedBufferAttribute(rnd, 4));
    geo.instanceCount = count;

    this.uniforms = {
      uCenter: { value: new THREE.Vector3() },
      uHalf: { value: half },
      uHeight: { value: terrain.heightTexture },
      uWorld: { value: WORLD_SIZE },
      uTexN: { value: TERRAIN_N },
      uTime: { value: 0 },
      uWind: WX.wind, uWet: WX.wet, uSnowLine: WX.snowLine,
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
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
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
