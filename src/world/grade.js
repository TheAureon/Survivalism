// Final image: the scene is rendered, then tone-mapped and colour-graded in
// display space in a single full-screen step. The grade follows the time of day
// (set from Environment): warm low sun, cool moonlight, a gentle contrast
// curve, saturation, split toning, a soft vignette and dither.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Tone mapping and conversion to the screen's colours (exactly what three's
// OutputPass does), followed straight away by the grade. These used to be two
// passes, with the in-between picture written to and read back from a
// full-size, 4x multisampled buffer; doing both in one pass gives the same
// picture without that round trip.
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    toneMappingExposure: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uShadow: { value: new THREE.Color(0, 0, 0) },
    uHigh: { value: new THREE.Color(0, 0, 0) },
    uSat: { value: 1 },
    uContrast: { value: 0 },
    uVignette: { value: 0.3 },
    uSeed: { value: 0 },
  },
  vertexShader: /* glsl */`
    precision highp float;
    uniform mat4 modelViewMatrix;
    uniform mat4 projectionMatrix;
    attribute vec3 position;
    attribute vec2 uv;
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    uniform vec3 uTint, uShadow, uHigh;
    uniform float uSat, uContrast, uVignette, uSeed;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
    void main() {
      vec4 o = texture2D(tDiffuse, vUv);
      // Output: tone mapping, then the screen's colour space
      #ifdef NEUTRAL_TONE_MAPPING
        o.rgb = NeutralToneMapping(o.rgb);
      #elif defined( ACES_FILMIC_TONE_MAPPING )
        o.rgb = ACESFilmicToneMapping(o.rgb);
      #elif defined( AGX_TONE_MAPPING )
        o.rgb = AgXToneMapping(o.rgb);
      #elif defined( LINEAR_TONE_MAPPING )
        o.rgb = LinearToneMapping(o.rgb);
      #endif
      #ifdef SRGB_TRANSFER
        o = sRGBTransferOETF(o);
      #endif
      // Grade
      vec3 c = o.rgb;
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

class FinalPass extends Pass {
  constructor() {
    super();
    this.uniforms = THREE.UniformsUtils.clone(FinalShader.uniforms);
    this.material = new THREE.RawShaderMaterial({
      name: 'FinalShader', uniforms: this.uniforms,
      vertexShader: FinalShader.vertexShader, fragmentShader: FinalShader.fragmentShader,
    });
    this.quad = new FullScreenQuad(this.material);
    this.key = null;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    const key = renderer.outputColorSpace + '/' + renderer.toneMapping;
    if (key !== this.key) {
      this.key = key;
      const d = (this.material.defines = {});
      if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) d.SRGB_TRANSFER = '';
      const tm = renderer.toneMapping;
      if (tm === THREE.NeutralToneMapping) d.NEUTRAL_TONE_MAPPING = '';
      else if (tm === THREE.ACESFilmicToneMapping) d.ACES_FILMIC_TONE_MAPPING = '';
      else if (tm === THREE.AgXToneMapping) d.AGX_TONE_MAPPING = '';
      else if (tm === THREE.LinearToneMapping) d.LINEAR_TONE_MAPPING = '';
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export class Grade {
  constructor(renderer, scene, camera, { low = false } = {}) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: low ? 0 : 4 });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    this.pass = new FinalPass();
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
