// Sky, sun/moon lighting, fog, stars, water and the day/night cycle.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WORLD_SIZE, WATER_LEVEL } from './terrain.js';
import { smoothstep, lerp, mulberry32 } from '../noise.js';

// Height fog: haze collects over low ground and the sea, so distant hills
// fade in layers while their tops stay clear against the sky.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying float vFogY;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogY = cameraPosition.y + (transpose(mat3(viewMatrix)) * mvPosition.xyz).y;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogH = mix(0.3, 1.0, exp(-max(vFogY, 0.0) / 40.0));
    float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth * fogH);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

export const DAY_LENGTH = 14 * 60; // seconds of real time per in-game day

export class Environment {
  constructor(renderer, scene, textures) {
    this.renderer = renderer;
    this.scene = scene;
    this.time = 0.37; // a new game starts mid-morning. 0..1, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
    this.day = 1;
    this.elapsed = 0;

    // Sky dome
    this.sky = new Sky();
    this.sky.scale.setScalar(4000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3;
    u.rayleigh.value = 2.2;
    u.mieCoefficient.value = 0.0025;
    u.mieDirectionalG.value = 0.85;
    u.cloudCoverage.value = 0.45;
    u.cloudDensity.value = 0.5;
    u.cloudScale.value = 0.00025;
    u.cloudSpeed.value = 0.00003;
    // Painterly gradient over the physical sky: a deeper, cleaner blue
    // overhead fading to the pale horizon (the deepening eases off at dusk)
    this.skyDeep = { value: 1 };
    this.sky.material.uniforms.uDeep = this.skyDeep;
    this.sky.material.fragmentShader = this.sky.material.fragmentShader
      .replace('void main() {', 'uniform float uDeep;\nvoid main() {')
      .replace('vec3 texColor = ( Lin + L0 ) * 0.04 + sundiscColor + vec3( 0.0, 0.0003, 0.00075 );', `
        vec3 texColor = ( Lin + L0 ) * 0.04 + sundiscColor + vec3( 0.0, 0.0003, 0.00075 );
        // (before the clouds are laid over, so they stay white)
        float up = smoothstep(0.0, 0.25, direction.y);
        float lum = dot(texColor, vec3(0.299, 0.587, 0.114));
        // A gentle blue even at the horizon, deepening quickly above it
        texColor = mix(texColor, lum * vec3(0.7, 0.88, 1.22), 0.6 * uDeep * step(0.0, direction.y));
        texColor = mix(texColor, lum * vec3(0.5, 0.78, 1.5), up * 0.55 * uDeep);`)
      .replace('gl_FragColor = vec4( texColor, 1.0 );', `
        // Dim the whole upper sky, clouds included, so it is not a white glare
        texColor *= mix(1.0, mix(0.5, 0.36, smoothstep(0.0, 0.3, direction.y)), uDeep * step(0.0, direction.y));
        gl_FragColor = vec4( texColor, 1.0 );`);
    scene.add(this.sky);

    // Separate scene used to bake the sky into an environment map
    this.envScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(4000);
    this.envSky.material.uniforms = THREE.UniformsUtils.clone(u);
    this.envSky.material.uniforms.showSunDisc.value = 0;
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.envTimer = 0;

    // Stars
    const rand = mulberry32(99);
    const starPos = [];
    for (let i = 0; i < 2500; i++) {
      const v = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
      if (v.y < -0.1) { i--; continue; }
      starPos.push(v.x * 1800, v.y * 1800, v.z * 1800);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.renderOrder = -1;
    scene.add(this.stars);

    // Moon
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xdfe6f0, fog: false, transparent: true })
    );
    scene.add(this.moon);

    // Overcast layer: a grey dome inside the sky that fades in under heavy cloud
    this.overcastMat = new THREE.MeshBasicMaterial({ color: 0x8a9096, transparent: true, opacity: 0, side: THREE.BackSide, fog: false, depthWrite: false });
    this.overcast = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), this.overcastMat);
    this.overcast.renderOrder = -1;
    scene.add(this.overcast);

    // Lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70;
    sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 2;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xa9c8ff, 0x5a4a30, 0.6);
    scene.add(this.hemi);

    scene.fog = new THREE.FogExp2(0xaac4dd, 0.0022);

    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3(); // direction of the active shadow-casting light
    this.lightColor = new THREE.Color();
    this.ambientColor = new THREE.Color();
    // Colour grade for the final image, read by Grade each frame
    this.grade = { tint: new THREE.Color(1, 1, 1), shadow: new THREE.Color(), high: new THREE.Color(), sat: 1.1, contrast: 0.15, vignette: 0.3 };

    this.water = this.createWater(textures);
    scene.add(this.water);
    // Deep seabed past the edge of the island's terrain, so the open sea
    // stays dark instead of showing the sky through the water.
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000, 48, 48).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0.045, 0.045, 0.04), roughness: 1 }),
    );
    bed.position.y = -22.6;
    scene.add(bed);

    this.update(0, new THREE.Vector3());
  }

  createWater(textures) {
    // It follows the camera; split into modest triangles, since one huge
    // quad loses depth precision and swallows things floating at the surface
    const geo = new THREE.PlaneGeometry(12000, 12000, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const normal = textures.waterNormal;
    this.waterNormal2 = normal.clone();
    this.waterUniforms = {
      uHeight: { value: null }, uWorld: { value: 1 }, uTexN: { value: 1 },
    };
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.0,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      transparent: true,
      opacity: 1,
      ior: 1.33,
      specularIntensity: 0.55,
      envMapIntensity: 0.55,
    });
    this.waterTime = { value: 0 };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.tNormal2 = { value: this.waterNormal2 };
      shader.uniforms.uTime = this.waterTime;
      Object.assign(shader.uniforms, this.waterUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D tNormal2; uniform float uTime; varying vec3 vWaterPos;
          uniform sampler2D uHeight; uniform float uWorld; uniform float uTexN;
          float seaDepth(vec2 xz) {
            vec2 uv = ((xz + uWorld * 0.5) / uWorld * (uTexN - 1.0) + 0.5) / uTexN;
            if (uTexN < 2.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 30.0;
            return -texture2D(uHeight, uv).r;
          }
          vec3 Lw(vec3 c) { return pow(c, vec3(2.2)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // Colour by depth: clear turquoise over the sand, deep blue offshore,
            // and a band of foam that laps at the shore
            float depth = seaDepth(vWaterPos.xz);
            vec3 shallow = Lw(vec3(0.46, 0.68, 0.66));
            vec3 mid = Lw(vec3(0.2, 0.42, 0.5));
            vec3 deep = Lw(vec3(0.09, 0.2, 0.3));
            vec3 wc = mix(shallow, mid, smoothstep(0.2, 2.5, depth));
            wc = mix(wc, deep, smoothstep(2.5, 14.0, depth));
            float n = texture2D(tNormal2, vWaterPos.xz * 0.05 + vec2(uTime * 0.01, 0.0)).r;
            float lap = sin(uTime * 1.3 + depth * 9.0 + n * 6.0) * 0.5 + 0.5;
            float foam = (1.0 - smoothstep(0.05, 0.32 + lap * 0.18, depth + (n - 0.5) * 0.2)) * step(-0.05, depth);
            foam = max(foam, smoothstep(0.62, 0.7, n) * (1.0 - smoothstep(0.3, 0.9, depth)) * 0.6);
            diffuseColor.rgb = mix(wc, vec3(0.92, 0.96, 0.97), clamp(foam, 0.0, 1.0));
            diffuseColor.a = mix(mix(0.55, 0.93, smoothstep(0.0, 4.0, depth)), 1.0, foam);
          }`)
        .replace('#include <normal_fragment_maps>', `
          vec2 wuv = vWaterPos.xz;
          vec3 n1 = texture2D( normalMap, wuv * 0.055 + vec2(uTime * 0.012, uTime * 0.006) ).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D( tNormal2, wuv * 0.019 + vec2(-uTime * 0.004, uTime * 0.007) ).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D( normalMap, wuv * 0.21 + vec2(uTime * -0.02, uTime * 0.017) ).xyz * 2.0 - 1.0;
          vec3 mapN = normalize(vec3((n1.xy + n2.xy + n3.xy * 0.5) * normalScale, 1.0));
          normal = normalize( tbn * mapN );`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = WATER_LEVEL;
    mesh.receiveShadow = true;
    return mesh;
  }

  // The water reads the terrain's height map to colour itself by depth
  setTerrain(heightTexture, world, n) {
    this.waterUniforms.uHeight.value = heightTexture;
    this.waterUniforms.uWorld.value = world;
    this.waterUniforms.uTexN.value = n;
  }

  get hours() { return (this.time * 24) % 24; }
  get isNight() { return this.daylight < 0.25; }

  // Total in-game hours since the start (day 1, 00:00 = 0)
  get totalHours() { return (this.day - 1) * 24 + this.time * 24; }

  // dt: real seconds (animation); gameDt: seconds of game time (larger while sleeping)
  update(dt, focus, gameDt = dt) {
    this.elapsed += dt;
    this.time += gameDt / DAY_LENGTH;
    const w = this.weather;
    if (this.time >= 1) { this.time -= 1; this.day++; }

    const ang = (this.time - 0.25) * Math.PI * 2; // 0 at sunrise
    this.sunDir.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.35 + Math.cos(ang) * 0.1).normalize();
    const sunH = this.sunDir.y;
    const daylight = smoothstep(-0.12, 0.25, sunH);
    this.daylight = daylight;

    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.time.value = this.elapsed;
    const eu = this.envSky.material.uniforms;
    eu.sunPosition.value.copy(this.sunDir);
    eu.time.value = this.elapsed;

    // Sun / moon light (single shadow-casting light)
    const moonDir = _v.copy(this.sunDir).negate();
    const warm = 1 - smoothstep(0.0, 0.35, sunH);
    if (sunH > -0.05) {
      this.lightDir.copy(this.sunDir);
      // Warm white at midday, deep gold near the horizon
      this.lightColor.setRGB(1, lerp(0.95, 0.58, warm), lerp(0.86, 0.3, warm));
      this.sun.intensity = 4.0 * smoothstep(-0.05, 0.12, sunH) * (w ? w.cur.sun : 1);
    } else {
      this.lightDir.copy(moonDir);
      this.lightColor.setRGB(0.5, 0.62, 1.0);
      this.sun.intensity = 0.6 * smoothstep(-0.05, 0.2, moonDir.y) * (w ? Math.max(0.15, 1 - w.cur.cloud * 0.8) : 1);
    }
    this.sun.color.copy(this.lightColor);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 250);
    this.sun.target.position.copy(focus);
    // Snap shadow camera to texels to reduce shimmering
    this.sun.target.updateMatrixWorld();

    this.moon.position.copy(focus).addScaledVector(moonDir, 1600);
    this.moon.material.opacity = 1 - daylight * 0.85;
    this.stars.position.copy(focus);
    this.starMat.opacity = 1 - smoothstep(0.0, 0.4, daylight);
    this.sky.position.copy(focus);

    // Ambient
    // Sky fill: blue by day, warmer at golden hour, moonlit blue at night;
    // the ground colour is the light bounced off grass and earth
    const golden = warm * daylight;
    // Twilight: the sky still glows after the sun drops, so lift the fill
    const twilight = smoothstep(-0.2, 0.0, sunH) * (1 - smoothstep(0.05, 0.3, sunH));
    this.hemi.intensity = (lerp(0.22, 0.6, daylight) + twilight * 0.35) * (w ? lerp(1, 0.85, w.cur.cloud) : 1);
    this.hemi.color.setRGB(lerp(0.32, 0.84, daylight), lerp(0.4, 0.86, daylight), lerp(0.75, 0.9, daylight))
      .lerp(_c1.setRGB(1.0, 0.7, 0.55), Math.max(golden, twilight) * 0.5);
    this.hemi.groundColor.setRGB(lerp(0.08, 0.36, daylight), lerp(0.08, 0.32, daylight), lerp(0.1, 0.2, daylight));
    this.ambientColor.copy(this.hemi.color).multiplyScalar(this.hemi.intensity);

    // Fog colour approximates the sky at the horizon
    const fogDay = _c1.setRGB(0.66, 0.75, 0.86);
    const fogSunset = _c2.setRGB(0.92, 0.62, 0.42);
    const fogNight = _c3.setRGB(0.025, 0.035, 0.07);
    const fc = this.scene.fog.color;
    fc.copy(fogDay).lerp(fogSunset, golden * 0.85);
    fc.lerp(fogNight, 1 - daylight);
    // Fairly strong haze: distant hills and islands fall back in soft layers
    this.scene.fog.density = lerp(0.003, 0.0021, daylight) * (w ? w.cur.fog : 1);
    const mist = w ? clamp01((w.cur.fog - 3) / 5) : 0;
    if (w) {
      // Grey the fog under heavy cloud; a pale, milky white in mist
      fc.lerp(_c1.setRGB(0.42, 0.45, 0.48).multiplyScalar(0.15 + daylight * 0.85), clamp01(w.cur.cloud - 0.5) * 1.4 * (1 - mist));
      fc.lerp(_c1.setRGB(0.7, 0.73, 0.75).multiplyScalar(0.06 + daylight * 0.94), mist * 0.85);
      u.cloudCoverage.value = w.cur.cloud;
      u.cloudDensity.value = 0.4 + w.cur.cloud * 0.6;
      eu.cloudCoverage.value = w.cur.cloud;
      eu.cloudDensity.value = u.cloudDensity.value;
      u.cloudSpeed.value = eu.cloudSpeed.value = 0.00002 + w.cur.wind * 0.000006;
    }

    // Exposure: let the eye adapt a bit at night
    const gloom = w ? clamp01((w.cur.cloud - 0.45) / 0.55) : 0;
    this.renderer.toneMappingExposure = lerp(1.18, 0.88, daylight) * lerp(1, 0.68, gloom) * (1 + twilight * 0.35);
    // Lightning lights up the whole landscape for an instant
    const flash = w ? w.flash : 0;
    if (flash > 0) {
      this.hemi.intensity += flash * 2.2;
      this.hemi.color.lerp(_c1.setRGB(0.85, 0.9, 1.0), clamp01(flash));
      this.renderer.toneMappingExposure *= 1 + flash * 0.5;
      fc.lerp(_c1.setRGB(0.55, 0.58, 0.68), clamp01(flash) * 0.6);
    }
    u.rayleigh.value = eu.rayleigh.value = lerp(2.3, 0.5, gloom);
    this.skyDeep.value = daylight * (1 - golden * 0.7) * (1 - gloom);
    this.overcast.position.copy(focus);
    this.overcastMat.opacity = Math.max(gloom * 0.9, mist * 0.92);
    this.overcastMat.color.setRGB(0.5, 0.53, 0.56).multiplyScalar(0.06 + daylight * 0.94).lerp(fc, mist);
    this.starMat.opacity *= 1 - gloom;
    this.moon.material.opacity *= 1 - gloom;
    u.turbidity.value = eu.turbidity.value = lerp(1.8, 12, gloom);

    // Re-bake environment map every few seconds
    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 2.5;
      const rt = this.pmrem.fromScene(this.envScene, 0, 1, 5000);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = lerp(0.03, 0.09, daylight);
    }

    // Colour grade by time of day and weather
    const G = this.grade;
    const night = 1 - daylight;
    G.tint.setRGB(1.03, 1.0, 0.95)
      .lerp(_c1.setRGB(1.06, 0.98, 0.88), golden)     // warm low sun
      .lerp(_c1.setRGB(0.86, 0.94, 1.12), night * 0.9) // moonlit blue
      .lerp(_c1.setRGB(0.97, 1.0, 1.03), gloom * 0.7); // cool overcast
    // Cool shadows, warm light: the split that makes a painted landscape glow
    G.shadow.setRGB(0.006, 0.008, 0.016).lerp(_c1.setRGB(0.035, 0.005, 0.05), golden).lerp(_c1.setRGB(0.0, 0.012, 0.05), night);
    G.high.setRGB(0.025, 0.012, -0.016).lerp(_c1.setRGB(0.045, 0.016, -0.03), golden).multiplyScalar(1 - night);
    G.sat = lerp(0.9, 0.64, night) * lerp(1, 0.85, gloom) + golden * 0.04;
    G.contrast = lerp(0.2, 0.1, night) * lerp(1, 0.6, gloom);
    G.vignette = lerp(0.16, 0.4, night);

    this.water.position.x = Math.round(focus.x / 50) * 50;
    this.water.position.z = Math.round(focus.z / 50) * 50;
    this.waterTime.value = this.elapsed;
  }

  clockString() {
    const h = Math.floor(this.hours);
    const m = Math.floor((this.hours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

const _v = new THREE.Vector3();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
