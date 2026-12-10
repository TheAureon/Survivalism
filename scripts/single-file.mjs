// Builds one self-contained, playable HTML file: the Vite build with its
// script and stylesheet inlined, so it runs when opened straight from disk.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
let html = readFileSync(join(dist, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="\/?([^"]+)"[^>]*>/g, (_, href) =>
  `<style>\n${readFileSync(join(dist, href), 'utf8')}\n</style>`);

html = html.replace(/<script type="module"[^>]*src="\/?([^"]+)"[^>]*><\/script>/g, (_, src) => {
  // A literal "</script" inside the code would end the tag early
  const js = readFileSync(join(dist, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

if (/src="\/assets|href="\/assets/.test(html)) throw new Error('An asset was not inlined');
mkdirSync('standalone', { recursive: true });
writeFileSync('standalone/index.html', html);
console.log(`standalone/index.html: ${(html.length / 1024).toFixed(0)} KB`);
