import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// Models and sounds are inlined as data URLs so the single-file build
// (npm run build:single) still runs when opened straight from disk.
const MIME = { glb: 'model/gltf-binary', mp3: 'audio/mpeg', ogg: 'audio/ogg', webp: 'image/webp' };
function inlineBinary() {
  return {
    name: 'inline-binary',
    enforce: 'pre',
    load(id) {
      const m = id.match(/\.(glb|mp3|ogg|webp)$/);
      if (!m) return null;
      const b64 = readFileSync(id).toString('base64');
      return `export default "data:${MIME[m[1]]};base64,${b64}";`;
    },
  };
}

export default defineConfig({ plugins: [inlineBinary()] });
