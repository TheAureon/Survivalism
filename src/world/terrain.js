// Island terrain: height field, mesh and splat-blended material.
import * as THREE from 'three';
import { SimplexNoise, mulberry32, smoothstep, clamp } from '../noise.js';
import { WX } from './weather.js';

export const WORLD_SIZE = 1600;
export const HALF = WORLD_SIZE / 2;
export const SEGMENTS = 768;
// The ground's palette, shared with the grass so blades match the soil they
// grow from. Colours are linear; L() converts from sRGB hex-style values.
export const GROUND_GLSL = /* glsl */`
  vec3 L(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 groundGrass(vec2 xz, sampler2D tMacro) {
    vec3 macro = texture2D(tMacro, xz * 0.0021).rgb;
    vec3 macro2 = texture2D(tMacro, xz * 0.011).rgb;
    vec3 deep = L(vec3(0.29, 0.37, 0.22));
    vec3 mid = L(vec3(0.4, 0.48, 0.29));
    vec3 dry = L(vec3(0.53, 0.55, 0.36));
    vec3 c = mix(deep, mid, smoothstep(0.38, 0.62, macro.r));
    c = mix(c, dry, smoothstep(0.55, 0.78, macro.b) * 0.55);
    c *= mix(0.9, 1.08, macro2.g);
    return c;
  }
  // Baked contact shading from trees, rocks and bushes (1 = open ground)
  float contactShade(vec2 xz, sampler2D tShade) {
    return texture2D(tShade, (xz + ${(WORLD_SIZE / 2).toFixed(1)}) / ${WORLD_SIZE.toFixed(1)}).r;
  }
`;

// The main island keeps the size it had before the outer islands were added
const MAIN_R = 460;
export const WATER_LEVEL = 0;
const CELL = WORLD_SIZE / SEGMENTS;
const N = SEGMENTS + 1;

export class Terrain {
  constructor(seed, textures) {
    this.noise = new SimplexNoise(mulberry32(seed));
    this.noise2 = new SimplexNoise(mulberry32(seed * 3 + 11));
    this.heights = new Float32Array(N * N);
    this.islets = this.placeIslets(seed);
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const x = ix * CELL - HALF, z = iz * CELL - HALF;
        this.heights[iz * N + ix] = this.generate(x, z);
      }
    }
    this.smooth();
    this.macroTex = textures?.macro;
    // Contact shade map, painted by the vegetation
    this.shadeN = 1024;
    this.shadeAcc = new Float32Array(this.shadeN * this.shadeN);
    this.shadeTex = new THREE.DataTexture(new Uint8Array(this.shadeN * this.shadeN).fill(255), this.shadeN, this.shadeN, THREE.RedFormat);
    this.shadeTex.magFilter = this.shadeTex.minFilter = THREE.LinearFilter;
    this.shadeTex.needsUpdate = true;
    this.mesh = this.buildMesh(textures);
    this.heightTexture = this.buildHeightTexture();
  }

  // The smaller islands around the main one. Each is placed in open water,
  // clear of the main island's coast and of the others.
  placeIslets(seed) {
    const rand = mulberry32(seed * 7 + 3);
    const kinds = [
      { name: 'Low Cay', r: 85, peak: 3, rough: 0.2, bar: true },
      { name: 'Gull Rock', r: 75, peak: 34, rough: 1 },
      { name: 'Pinewood Isle', r: 150, peak: 16, rough: 0.5 },
      { name: 'Seal Skerry', r: 58, peak: 7, rough: 0.6 },
      { name: 'Driftwood Key', r: 120, peak: 10, rough: 0.35 },
    ];
    const out = [];
    const a0 = rand() * Math.PI * 2;
    kinds.forEach((k, i) => {
      for (let t = 0; t < 400; t++) {
        const a = a0 + (i / kinds.length) * Math.PI * 2 + (rand() - 0.5) * 0.9;
        const dist = 430 + rand() * (HALF - 60 - k.r - 430);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
        // Keep a channel of open water between this island and the others
        let ok = out.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + k.r + 70);
        for (let j = 0; ok && j < 16; j++) {
          const b = (j / 16) * Math.PI * 2;
          if (this.mainHeight(x + Math.cos(b) * (k.r + 45), z + Math.sin(b) * (k.r + 45)) > -6) ok = false;
        }
        if (ok) { out.push({ ...k, x, z }); break; }
      }
    });
    // The sandbar runs from the main island's nearest beach out to Low Cay
    const cay = out.find((o) => o.bar);
    if (cay) {
      const dx = -cay.x, dz = -cay.z, len = Math.hypot(dx, dz);
      let shore = 0;
      for (let d = 0; d < len; d += 2) {
        if (this.mainHeight(cay.x + (dx / len) * d, cay.z + (dz / len) * d) > -1) { shore = d; break; }
      }
      cay.barTo = { x: cay.x + (dx / len) * (shore + 6), z: cay.z + (dz / len) * (shore + 6) };
    }
    return out;
  }

  // Which named island a point is on, or null for the main island and sea
  isletAt(x, z) {
    for (const o of this.islets) if (Math.hypot(o.x - x, o.z - z) < o.r * 1.4) return o;
    return null;
  }

  generate(x, z) {
    let h = this.mainHeight(x, z);
    for (const o of this.islets) h = smax(h, this.isletHeight(o, x, z), 3);
    // Gentle beaches: flatten the band around sea level with a smooth
    // blend, so there are no steps where the band starts and ends
    const beach = smoothstep(-4, -0.5, h) * (1 - smoothstep(2.5, 6, h));
    h += (h * 0.55 + 0.35 - h) * beach;
    return h;
  }

  isletHeight(o, x, z) {
    const n = this.noise, n2 = this.noise2;
    const far = Math.hypot(x - o.x, z - o.z) > o.r * 1.9;
    if (far && !(o.barTo && this.nearBar(o, x, z))) return -22;
    const f = 1.6 / o.r;
    const wx = x + n2.fbm(x * f + o.x, z * f, 3) * o.r * 0.45;
    const wz = z + n2.fbm(x * f - 30, z * f + o.z, 3) * o.r * 0.45;
    const d = Math.hypot(wx - o.x, wz - o.z) / o.r;
    const m = 1 - smoothstep(0.35, 1.0, d);
    const core = 1 - smoothstep(0, 0.75, d);
    const ridge = n.ridged(x * 0.012 + o.x, z * 0.012 + o.z, 4, 0.15);
    const top = 3.5 + core * core * o.peak * (1 - o.rough * 0.5 + ridge * o.rough * 0.9);
    const detail = n.noise2D(x * 0.04, z * 0.04) * 0.6;
    let h = far ? -22 : top * m * m + detail * m - 22 * (1 - m);
    if (o.barTo) {
      // A long sand spit, shallow enough to wade across at a stretch
      const ax = o.barTo.x - o.x, az = o.barTo.z - o.z;
      const t = clamp(((x - o.x) * ax + (z - o.z) * az) / (ax * ax + az * az), 0, 1);
      const off = Math.hypot(x - (o.x + ax * t), z - (o.z + az * t)) + n2.noise2D(x * 0.02, z * 0.02) * 4;
      const bar = -1.5 + n.noise2D(x * 0.015, z * 0.015) * 0.25 - smoothstep(6, 26, off) * 21;
      h = smax(h, bar, 2);
    }
    return h;
  }

  nearBar(o, x, z) {
    const ax = o.barTo.x - o.x, az = o.barTo.z - o.z;
    const t = clamp(((x - o.x) * ax + (z - o.z) * az) / (ax * ax + az * az), 0, 1);
    return Math.hypot(x - (o.x + ax * t), z - (o.z + az * t)) < 40;
  }

  mainHeight(x, z) {
    const n = this.noise, n2 = this.noise2;
    // Warp the coastline so the island is not a circle
    const wx = x + n2.fbm(x * 0.003, z * 0.003, 3) * 120;
    const wz = z + n2.fbm(x * 0.003 + 40, z * 0.003 - 17, 3) * 120;
    const d = Math.hypot(wx, wz) / (MAIN_R * 0.92);
    const island = 1 - smoothstep(0.45, 1.0, d);

    const base = n.fbm(x * 0.0022, z * 0.0022, 5) * 15 + 12;
    const ridge = n.ridged(x * 0.0035 + 100, z * 0.0035 - 60, 5, 0.12);
    // Mountains rise only where the mask is clearly on, so the lowlands
    // don't sprout lone spikes from the ridge noise
    const mMask = smoothstep(0.08, 0.5, n2.fbm(x * 0.0016 + 70, z * 0.0016 + 20, 2));
    // A real massif: broad shoulders rising to steep peaks
    const mountains = (48 + ridge * 35 + ridge * ridge * 100 + Math.pow(ridge, 4) * 130) * Math.pow(mMask, 1.4);
    const detail = n.noise2D(x * 0.04, z * 0.04) * 0.6 + n.noise2D(x * 0.13, z * 0.13) * 0.15;

    let h = (base + mountains) * island + detail;
    // Crags: sharp ridged detail that only appears high up, so peaks are
    // broken and jagged while the lowlands stay smooth
    const high = smoothstep(55, 130, h);
    if (high > 0) {
      const c1 = n2.ridged(x * 0.011 - 40, z * 0.011 + 90, 4, 0.2);
      const c2 = n2.ridged(x * 0.032 + 7, z * 0.032 - 3, 3, 0.25);
      h += (c1 * c1 * 34 + c2 * 9 - 10) * high;
    }
    return h * island + (1 - island) * -22;
  }

  // Soften the lowlands: a few blur passes that fade out with altitude,
  // so hills roll while the high peaks keep their rock edges
  smooth(passes = 3) {
    const H = this.heights;
    const tmp = new Float32Array(H.length);
    for (let p = 0; p < passes; p++) {
      tmp.set(H);
      for (let iz = 1; iz < N - 1; iz++) {
        for (let ix = 1; ix < N - 1; ix++) {
          const i = iz * N + ix;
          const avg = (tmp[i - 1] + tmp[i + 1] + tmp[i - N] + tmp[i + N]) * 0.125
            + (tmp[i - N - 1] + tmp[i - N + 1] + tmp[i + N - 1] + tmp[i + N + 1]) * 0.0625 + tmp[i] * 0.25;
          const w = 1 - smoothstep(30, 60, tmp[i]) * 0.92;
          H[i] = tmp[i] + (avg - tmp[i]) * w;
        }
      }
    }
  }

  // Exact height of the rendered triangle mesh at (x, z)
  heightAt(x, z) {
    const gx = clamp((x + HALF) / CELL, 0, SEGMENTS - 1e-4);
    const gz = clamp((z + HALF) / CELL, 0, SEGMENTS - 1e-4);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const H = this.heights;
    const h00 = H[iz * N + ix], h10 = H[iz * N + ix + 1];
    const h01 = H[(iz + 1) * N + ix], h11 = H[(iz + 1) * N + ix + 1];
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  normalAt(x, z, target = new THREE.Vector3()) {
    const e = 1.0;
    const hl = this.heightAt(x - e, z), hr = this.heightAt(x + e, z);
    const hd = this.heightAt(x, z - e), hu = this.heightAt(x, z + e);
    return target.set(hl - hr, 2 * e, hd - hu).normalize();
  }

  slopeAt(x, z) {
    return 1 - this.normalAt(x, z, _n).y;
  }

  buildMesh(tex) {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.heights[i]);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    // Cavity: how far each point sits below (hollow) or above (ridge) the
    // ground around it, at two radii. Hollows gather shade, ridges catch light.
    const cav = new Float32Array(pos.count);
    const H = this.heights;
    const ring = (ix, iz, r) => {
      let sum = 0;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const x = clamp(Math.round(ix + Math.cos(a) * r), 0, SEGMENTS);
        const z = clamp(Math.round(iz + Math.sin(a) * r), 0, SEGMENTS);
        sum += H[z * N + x];
      }
      return sum / 8;
    };
    for (let iz = 0; iz <= SEGMENTS; iz++) {
      for (let ix = 0; ix <= SEGMENTS; ix++) {
        const i = iz * N + ix, h = H[i];
        const c = (ring(ix, iz, 2) - h) * 0.9 + (ring(ix, iz, 6) - h) * 0.35;
        cav[i] = clamp(c, -1.5, 1.5);
      }
    }
    geo.setAttribute('aCav', new THREE.BufferAttribute(cav, 1));

    // Fully rough, and given the shared matte grain on top of its own texture
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uWet: WX.wet, uSnowLine: WX.snowLine,
        tGrass: { value: tex.grass }, tDirt: { value: tex.dirt }, tRock: { value: tex.rock },
        tSand: { value: tex.sand }, tSnow: { value: tex.snow }, tMacro: { value: tex.macro },
        tShade: { value: this.shadeTex },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;\nattribute float aCav;\nvarying float vCav;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWNorm = normalize(mat3(modelMatrix) * objectNormal);
          vCav = aCav;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vWNorm; varying float vCav;
          uniform sampler2D tGrass, tDirt, tRock, tSand, tSnow, tMacro, tShade;
          uniform float uWet, uSnowLine;
          float vWetK = 0.0;
          ${GROUND_GLSL}
          vec3 tri(sampler2D t, vec2 uv) {
            // two scales mixed to hide tiling
            return mix(texture2D(t, uv).rgb, texture2D(t, uv * 0.21 + 0.37).rgb, 0.35);
          }
          float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vn(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x),
                       mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          // Sand ripples running across the beach
          float ripple(vec2 p) {
            float w = vn(p * 0.35) * 5.0;
            return sin(dot(p, vec2(0.8, 0.6)) * 5.5 + w) * 0.5 + 0.5;
          }
          // Surface relief in metres: pebbles and clods, lumps, and broad swells
          float relief(vec2 p, float near, float rock) {
            float r = dot(texture2D(tDirt, p * 0.55).rgb, vec3(0.333)) * 0.05 * near;
            r += dot(texture2D(tDirt, p * 0.12 + 0.3).rgb, vec3(0.333)) * 0.22;
            r += texture2D(tMacro, p * 0.03).g * 0.9;
            r += dot(texture2D(tRock, p * 0.09).rgb, vec3(0.333)) * 0.7 * rock;
            r += vn(p * 7.0) * 0.025 * near;
            return r;
          }`)
        .replace('#include <map_fragment>', `
          // Clean colour fields with only a faint trace of texture: painterly,
          // not photographic
          vec2 uv = vWPos.xz * 0.22;
          vec3 macro = texture2D(tMacro, vWPos.xz * 0.0021).rgb;
          vec3 macro2 = texture2D(tMacro, vWPos.xz * 0.013).rgb;
          float slope = 1.0 - normalize(vWNorm).y;
          float h = vWPos.y + (macro2.g - 0.5) * 1.5;
          float grain = dot(tri(tGrass, uv), vec3(0.333));
          // Triplanar stone, so steep faces aren't smeared by a top-down projection
          vec3 bw = pow(abs(normalize(vWNorm)), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
          float stone = dot(tri(tRock, vWPos.zy * 0.06) * bw.x + tri(tRock, vWPos.xz * 0.06) * bw.y
                          + tri(tRock, vWPos.xy * 0.06) * bw.z, vec3(0.333));

          vec3 cGrass = groundGrass(vWPos.xz, tMacro);
          vec3 cDirt = mix(L(vec3(0.46, 0.38, 0.28)), L(vec3(0.5, 0.47, 0.42)), macro2.g);
          vec3 cRock = mix(L(vec3(0.46, 0.44, 0.41)), L(vec3(0.66, 0.63, 0.57)), smoothstep(0.25, 0.6, stone));
          // Layered strata across the cliffs, warped so they don't run perfectly level
          float strata = sin(vWPos.y * 1.1 + (macro2.r - 0.5) * 14.0 + macro.g * 10.0 + stone * 3.0);
          cRock *= 0.95 + smoothstep(0.3, 0.95, strata) * 0.08 * (0.4 + macro.r);
          cRock = mix(cRock, cRock * vec3(1.05, 1.0, 0.9), macro2.b);
          vec3 cSand = L(vec3(0.84, 0.79, 0.66));
          vec3 cSnow = L(vec3(0.93, 0.95, 0.97));

          vec3 col = cGrass;
          // Bare earth comes in patchily on steeper ground, not as one band at a set slope
          float patchy = (macro2.g - 0.5) * 0.22 + (macro.b - 0.5) * 0.12;
          float dirtW = smoothstep(0.66, 0.82, macro2.b) * 0.5 + smoothstep(0.24, 0.36, slope + patchy) * 0.75;
          col = mix(col, cDirt, clamp(dirtW, 0.0, 1.0));
          // Rock comes in with crisp edges, like painted cliff faces
          float rockW = smoothstep(0.33, 0.42, slope + (macro2.r - 0.5) * 0.3 + patchy * 0.5) + smoothstep(85.0, 105.0, h) * 0.7;
          col = mix(col, cRock, clamp(rockW, 0.0, 1.0));
          float sandW = 1.0 - smoothstep(0.9, 1.4, h);
          col = mix(col, cSand, sandW);
          float snowW = smoothstep(uSnowLine, uSnowLine + 25.0, h + (macro2.g - 0.5) * 20.0) * (1.0 - smoothstep(0.55, 0.78, slope + (macro2.r - 0.5) * 0.2));
          col = mix(col, cSnow, snowW);
          // Earthy, uneven surface: texture detail at three scales so the
          // ground never reads as a smooth painted shell
          float clod = dot(tri(tDirt, vWPos.xz * 0.045), vec3(0.333));
          float tuft = dot(tri(tGrass, vWPos.xz * 0.9), vec3(0.333));
          col *= 0.8 + grain * 0.32 + tuft * 0.14;
          col *= 1.0 + (clod - 0.5) * 0.35 + (macro2.r - 0.5) * 0.18;
          // Rock and dirt show their own grain more strongly
          col *= mix(1.0, 0.7 + stone * 0.6, clamp(rockW, 0.0, 1.0));
          col *= mix(1.0, 0.8 + clod * 0.4, clamp(dirtW, 0.0, 1.0) * (1.0 - clamp(rockW, 0.0, 1.0)));
          {
            // Crisp fine detail that a smooth texture can't give: soil flecks,
            // straw and pebbles on the ground, ripples and grains on the sand.
            // Faded out where it would shimmer at a distance.
            vec2 p = vWPos.xz;
            float aa = 1.0 - smoothstep(0.08, 0.3, length(fwidth(p)) * 9.0);
            float aa2 = 1.0 - smoothstep(0.08, 0.3, length(fwidth(p)) * 3.5);
            float soilW = (1.0 - sandW) * (1.0 - clamp(rockW, 0.0, 1.0)) * (1.0 - snowW);
            float dark = smoothstep(0.55, 0.75, vn(p * 14.0 + 3.1)) * 0.6 + smoothstep(0.5, 0.8, vn(p * 2.2 + 1.3)) * 0.4;
            float straw = smoothstep(0.74, 0.8, vn(p * vec2(34.0, 9.0) + 7.7)) * aa;
            float pebble = smoothstep(0.84, 0.9, vn(p * 22.0 - 1.9)) * aa;
            col *= 1.0 - dark * 0.22 * aa2 * soilW;
            col = mix(col, L(vec3(0.6, 0.55, 0.36)), straw * 0.35 * soilW);
            col = mix(col, L(vec3(0.5, 0.48, 0.44)), pebble * 0.45 * soilW);
            float rip = ripple(p);
            float grains = vn(p * 45.0) * aa;
            float dry = smoothstep(0.6, 1.2, vWPos.y);
            col *= 1.0 - sandW * aa2 * ((rip - 0.5) * 0.12 * dry + (grains - 0.5) * 0.16);
            col = mix(col, L(vec3(0.45, 0.44, 0.42)), smoothstep(0.86, 0.9, vn(p * 16.0 + 9.0)) * aa * sandW * 0.45);
            // Rock: cracks and lichen
            float crack = 1.0 - smoothstep(0.0, 0.05, abs(vn(p * 1.3 + vec2(vWPos.y * 0.8)) - 0.5));
            col *= 1.0 - crack * 0.35 * aa2 * clamp(rockW, 0.0, 1.0);
          }
          col *= contactShade(vWPos.xz, tShade);
          // Hollows darker, crests a touch lighter
          col *= clamp(1.0 - vCav * 0.22, 0.7, 1.1);
          // Wet sand / underwater darkening
          col *= mix(1.0, 0.6, 1.0 - smoothstep(-0.2, 0.6, vWPos.y));
          // Light fades with depth, so the deep sea floor is dark
          col *= mix(1.0, 0.1, smoothstep(-1.5, -16.0, vWPos.y));
          // Rain-soaked ground goes darker (sand and snow less so)
          float wetK = uWet * (1.0 - snowW) * (1.0 - sandW * 0.45) * smoothstep(-0.2, 0.6, vWPos.y);
          col *= 1.0 - wetK * 0.3;
          vWetK = wetK;
          diffuseColor.rgb *= col;
        `)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            // Bumpy, uneven ground: tilt the smooth mesh normal by the relief
            // so light and shade break up across the surface
            float dist = length(vWPos - cameraPosition);
            float near = 1.0 - smoothstep(12.0, 45.0, dist);
            float far = 1.0 - smoothstep(120.0, 400.0, dist);
            float rk = clamp((1.0 - normalize(vWNorm).y - 0.3) * 6.0, 0.0, 1.0);
            float e = 0.12;
            vec2 p = vWPos.xz;
            float sandN = 1.0 - smoothstep(0.9, 1.4, vWPos.y);
            float h0 = relief(p, near, rk);
            float gx = (relief(p + vec2(e, 0.0), near, rk) - h0) / e;
            float gz = (relief(p + vec2(0.0, e), near, rk) - h0) / e;
            float r0 = ripple(p);
            gx += (ripple(p + vec2(e, 0.0)) - r0) / e * 0.03 * sandN * near;
            gz += (ripple(p + vec2(0.0, e)) - r0) / e * 0.03 * sandN * near;
            vec3 nW = normalize(normalize(vWNorm) - vec3(gx, 0.0, gz) * 1.4 * far);
            normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          }`)
        .replace('#include <roughnessmap_fragment>', `
          float roughnessFactor = roughness;
          roughnessFactor = mix(0.55, roughnessFactor, smoothstep(-0.3, 0.8, vWPos.y));
          // and gains a dull sheen when wet
          roughnessFactor = mix(roughnessFactor, 0.5, vWetK * 0.7);`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    return mesh;
  }

  // RG half-float texture: R = height, G = grass density
  buildHeightTexture() {
    const data = new Uint16Array(N * N * 4);
    const toHalf = THREE.DataUtils.toHalfFloat;
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = ix * CELL - HALF, z = iz * CELL - HALF;
        const h = this.heights[i];
        const slope = this.slopeAt(x, z);
        const dens = this.noise2.fbm(x * 0.02, z * 0.02, 2) * 0.5 + 0.6;
        let g = (1 - smoothstep(0.2, 0.32, slope)) * smoothstep(1.5, 2.5, h) * (1 - smoothstep(75, 95, h));
        g *= clamp(dens, 0, 1);
        data[i * 4] = toHalf(h);
        data[i * 4 + 1] = toHalf(g);
        data[i * 4 + 2] = toHalf(0);
        data[i * 4 + 3] = toHalf(1);
      }
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }

  grassDensityAt(x, z) {
    const slope = this.slopeAt(x, z);
    const h = this.heightAt(x, z);
    return (1 - smoothstep(0.2, 0.32, slope)) * smoothstep(1.5, 2.5, h) * (1 - smoothstep(75, 95, h));
  }

  findSpawn(rand) {
    for (let r = 0; r < 400; r += 4) {
      for (let k = 0; k < 24; k++) {
        const a = rand() * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const h = this.heightAt(x, z);
        if (h > 4 && h < 20 && this.slopeAt(x, z) < 0.15) return new THREE.Vector3(x, h, z);
      }
    }
    return new THREE.Vector3(0, this.heightAt(0, 0), 0);
  }
}

const _n = new THREE.Vector3();
// Smooth maximum: joins two height fields without a crease where they meet
function smax(a, b, k) {
  const h = clamp(0.5 + 0.5 * (a - b) / k, 0, 1);
  return b + (a - b) * h + k * h * (1 - h);
}
export { CELL as TERRAIN_CELL, N as TERRAIN_N };
