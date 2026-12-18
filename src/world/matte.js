// Takes the plastic look off every lit material at once.
//
// Two things make flat-shaded, vertex-coloured models read as plastic: every
// facet is one perfectly even colour, and every surface carries the same faint
// glossy sheen. This patches the standard and Lambert shaders, before any
// material compiles, to (1) break each surface up with a soft world-space
// mottling, like grain in wood, bark, stone or cloth, and (2) cut the
// specular sheen to a trace. Physical materials (the sea) are left alone, and
// a material can opt out with defines.MATTE_OFF.
import * as THREE from 'three';

const NOISE = /* glsl */`
varying vec3 vMatteW;
float matteHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float matteNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(matteHash(i), matteHash(i + vec3(1, 0, 0)), f.x),
                 mix(matteHash(i + vec3(0, 1, 0)), matteHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(matteHash(i + vec3(0, 0, 1)), matteHash(i + vec3(1, 0, 1)), f.x),
                 mix(matteHash(i + vec3(0, 1, 1)), matteHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const GRAIN = /* glsl */`
#if !defined( PHYSICAL ) && !defined( MATTE_OFF )
  {
    // Broad blotches plus a fine grain, stretched a little vertically like
    // bark and weathered wood
    vec3 mp = vMatteW * vec3(1.0, 0.55, 1.0);
    float broad = matteNoise(mp * 2.2);
    float fine = matteNoise(mp * 9.0);
    float speck = matteNoise(mp * 31.0);
    float m = broad * 0.4 + fine * 0.35 + speck * 0.25;
    // Darker in the hollows of the grain, a touch warmer on the raised parts
    diffuseColor.rgb *= mix(vec3(0.74), vec3(1.1, 1.08, 1.04), m);
  }
#endif
`;

const DULL = /* glsl */`
#if !defined( PHYSICAL ) && !defined( MATTE_OFF )
  material.specularColor *= 0.35;
  material.specularColorBlended *= 0.35;
  material.specularF90 *= 0.45;
#endif
`;

for (const lib of ['standard', 'lambert']) {
  const L = THREE.ShaderLib[lib];
  L.vertexShader = L.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMatteW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n\tvMatteW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;');
  let fs = L.fragmentShader
    .replace('#include <common>', '#include <common>\n' + NOISE)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + GRAIN);
  if (lib === 'standard') fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + DULL);
  L.fragmentShader = fs;
}
// MeshPhysicalMaterial shares the standard shader source but has its own entry
const P = THREE.ShaderLib.physical;
P.vertexShader = THREE.ShaderLib.standard.vertexShader;
P.fragmentShader = THREE.ShaderLib.standard.fragmentShader;
