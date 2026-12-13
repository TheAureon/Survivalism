// Final image: the scene is rendered, tone-mapped by OutputPass, then
// colour-graded in display space. The grade follows the time of day
// (set from Environment): warm low sun, cool moonlight, a gentle contrast
// curve, saturation, split toning, a soft vignette and dither.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uShadow: { value: new THREE.Color(0, 0, 0) },
    uHigh: { value: new THREE.Color(0, 0, 0) },
    uSat: { value: 1 },
    uContrast: { value: 0 },
    uVignette: { value: 0.3 },
    uSeed: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec3 uTint, uShadow, uHigh;
    uniform float uSat, uContrast, uVignette, uSeed;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c *= uTint;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Split toning: colour the shadows and the highlights separately
      c += uShadow * (1.0 - smoothstep(0.0, 0.45, l));
      c += uHigh * smoothstep(0.45, 1.0, l);
      c = clamp(c, 0.0, 1.0);
      // Soft S-curve for contrast
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      vec2 d = vUv - 0.5;
      d.x *= 1.25;
      c *= 1.0 - uVignette * smoothstep(0.12, 0.62, dot(d, d) * 2.2);
      c += (hash(vUv * 1000.0) - 0.5) / 255.0; // dither against banding in the sky
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export class Grade {
  constructor(renderer, scene, camera, { low = false } = {}) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: low ? 0 : 4 });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(new OutputPass());
    this.pass = new ShaderPass(GradeShader);
    this.composer.addPass(this.pass);
    this.u = this.pass.uniforms;
  }

  setSize(w, h) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  // Values come from Environment.grade
  apply(g) {
    const u = this.u;
    u.uTint.value.copy(g.tint);
    u.uShadow.value.copy(g.shadow);
    u.uHigh.value.copy(g.high);
    u.uSat.value = g.sat;
    u.uContrast.value = g.contrast;
    u.uVignette.value = g.vignette;
  }

  render(camera) {
    this.renderPass.camera = camera;
    this.u.uSeed.value = (this.u.uSeed.value + 0.618) % 10;
    this.composer.render();
  }
}
