// Procedural, tileable textures generated on a canvas at startup.
import * as THREE from 'three';
import { TileNoise, mulberry32, clamp } from '../noise.js';

function makeOctaves(rand, basePeriod, octaves) {
  const list = [];
  for (let o = 0; o < octaves; o++) list.push(new TileNoise(rand, basePeriod << o));
  return list;
}

// u, v in [0,1). Returns 0..1
function fbm(octs, u, v, gain = 0.5, sx = 1, sy = 1) {
  let amp = 1, sum = 0, norm = 0;
  for (const n of octs) {
    sum += n.sample(u * n.period * sx, v * n.period * sy) * amp;
    norm += amp;
    amp *= gain;
  }
  return sum / norm;
}

function canvasTexture(size, painter, { srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  painter(img.data, size, ctx);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function put(d, i, r, g, b) {
  d[i] = clamp(r, 0, 255);
  d[i + 1] = clamp(g, 0, 255);
  d[i + 2] = clamp(b, 0, 255);
  d[i + 3] = 255;
}

export function createTextures(seed = 7) {
  const rand = mulberry32(seed);
  const o4 = makeOctaves(rand, 4, 6);
  const o8 = makeOctaves(rand, 8, 5);
  const o16 = makeOctaves(rand, 16, 4);
  const S = 512;

  const grass = canvasTexture(S, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o8, u, v, 0.55);
      const m = fbm(o4, u, v, 0.5);
      const fine = o16[3].sample(u * 128, v * 128);
      const i = (y * size + x) * 4;
      const l = 0.55 + n * 0.55 + (fine - 0.5) * 0.35;
      const dry = clamp((m - 0.45) * 2.5, 0, 1);
      put(d, i,
        (52 + dry * 45) * l,
        (78 + dry * 20) * l,
        (26 + dry * 8) * l);
    }
  });
  // Blade strokes on top for detail
  {
    const ctx = grass.image.getContext('2d');
    for (let k = 0; k < 9000; k++) {
      const x = rand() * S, y = rand() * S;
      const len = 3 + rand() * 7;
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.2;
      const l = 0.6 + rand() * 0.7;
      ctx.strokeStyle = `rgba(${(60 + rand() * 40) * l | 0},${(95 + rand() * 40) * l | 0},${(25 + rand() * 15) * l | 0},0.55)`;
      ctx.lineWidth = 1;
      for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
        ctx.stroke();
      }
    }
    grass.needsUpdate = true;
  }

  const dirt = canvasTexture(S, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o8, u, v, 0.6);
      const p = o16[3].sample(u * 128, v * 128);
      const pebble = p > 0.78 ? (p - 0.78) * 4 : 0;
      const i = (y * size + x) * 4;
      const l = 0.6 + n * 0.6 + pebble * 0.6;
      put(d, i, 92 * l, 70 * l, 48 * l);
    }
  });

  const rock = canvasTexture(S, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o4, u, v, 0.55);
      const r = Math.abs(fbm(o8, u, v, 0.5) - 0.5) * 2;
      const crack = r < 0.06 ? 0.55 + r * 7 : 1;
      const speck = o16[3].sample(u * 128, v * 128);
      const lichen = clamp((fbm(o8, u + 0.3, v, 0.5) - 0.6) * 4, 0, 1);
      const i = (y * size + x) * 4;
      const l = (0.55 + n * 0.6 + (speck - 0.5) * 0.25) * crack;
      put(d, i,
        (112 - lichen * 20) * l,
        (108 + lichen * 8) * l,
        (102 - lichen * 30) * l);
    }
  });

  const sand = canvasTexture(S, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o8, u, v, 0.5);
      const g = o16[3].sample(u * 128, v * 128);
      const ripple = Math.sin((v + n * 0.08) * Math.PI * 2 * 24) * 0.04;
      const i = (y * size + x) * 4;
      const l = 0.82 + n * 0.25 + (g - 0.5) * 0.2 + ripple;
      put(d, i, 198 * l, 178 * l, 136 * l);
    }
  });

  const snow = canvasTexture(256, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o8, u, v, 0.5);
      const i = (y * size + x) * 4;
      const l = 0.88 + n * 0.14;
      put(d, i, 235 * l, 240 * l, 250 * l);
    }
  });

  const bark = canvasTexture(256, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(o8, u, v, 0.55, 4, 0.25);
      const g = fbm(o4, u, v, 0.5);
      const furrow = Math.pow(Math.abs(Math.sin((u * 14 + n * 1.5) * Math.PI)), 0.6);
      const i = (y * size + x) * 4;
      const l = 0.35 + furrow * 0.55 + (g - 0.5) * 0.3;
      put(d, i, 88 * l, 66 * l, 48 * l);
    }
  });

  // Water normal map from a tileable height field
  const waterNormal = canvasTexture(256, (d, size) => {
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      h[y * size + x] = fbm(o8, x / size, y / size, 0.5);
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const hl = h[y * size + ((x - 1 + size) % size)], hr = h[y * size + ((x + 1) % size)];
      const hd = h[((y - 1 + size) % size) * size + x], hu = h[((y + 1) % size) * size + x];
      const nx = (hl - hr) * 6, ny = (hd - hu) * 6, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      put(d, i, (nx / len * 0.5 + 0.5) * 255, (ny / len * 0.5 + 0.5) * 255, (nz / len * 0.5 + 0.5) * 255);
    }
  }, { srgb: false });

  // Macro variation (non-color data)
  const macro = canvasTexture(256, (d, size) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const i = (y * size + x) * 4;
      put(d, i, fbm(o4, u, v, 0.6) * 255, fbm(o8, u + 0.5, v, 0.5) * 255, fbm(o16, u, v + 0.5, 0.5) * 255);
    }
  }, { srgb: false });

  const leaves = foliageTexture(rand, 'broad');
  const needles = foliageTexture(rand, 'needle');
  return { grass, dirt, rock, sand, snow, bark, waterNormal, macro, leaves, needles };
}

// Alpha-tested foliage cards: a cluster of broad leaves, or a pine branch spray.
function foliageTexture(rand, kind) {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, S, S);
  if (kind === 'broad') {
    // twigs
    g.strokeStyle = 'rgb(70,52,35)';
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(S / 2, S / 2);
      const a = rand() * Math.PI * 2;
      g.lineTo(S / 2 + Math.cos(a) * 90, S / 2 + Math.sin(a) * 90);
      g.stroke();
    }
    for (let i = 0; i < 95; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 100;
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      const len = 16 + rand() * 12, w = len * (0.45 + rand() * 0.15);
      const rot = a + (rand() - 0.5) * 1.2;
      const l = 0.75 + rand() * 0.5;
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = `rgb(${(70 + rand() * 30) * l | 0},${(110 + rand() * 35) * l | 0},${(35 + rand() * 20) * l | 0})`;
      g.beginPath();
      g.ellipse(0, 0, len, w / 2, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(30,50,15,0.5)`;
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = `rgba(190,210,140,0.35)`;
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(len, 0);
      g.stroke();
      g.restore();
    }
  } else {
    // pine branch: twig along x from the left edge, needles on both sides
    const twig = (x0, y0, x1, y1, w, needleLen) => {
      g.strokeStyle = 'rgb(80,58,38)';
      g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const n = Math.hypot(x1 - x0, y1 - y0) / 2.2;
      const dx = (x1 - x0), dy = (y1 - y0), L = Math.hypot(dx, dy);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const px = x0 + dx * t, py = y0 + dy * t;
        const fall = needleLen * (1 - t * 0.55);
        for (const side of [-1, 1]) {
          const ang = Math.atan2(dy, dx) + side * (0.9 + rand() * 0.4);
          const l = 0.7 + rand() * 0.6;
          g.strokeStyle = `rgb(${(28 + rand() * 20) * l | 0},${(70 + rand() * 30) * l | 0},${(30 + rand() * 18) * l | 0})`;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(ang) * fall, py + Math.sin(ang) * fall);
          g.stroke();
        }
      }
      return L;
    };
    twig(0, S / 2, S - 8, S / 2, 4, 30);
    for (let i = 0; i < 9; i++) {
      const t = 0.12 + i * 0.09;
      const x = t * S, side = i % 2 ? 1 : -1;
      const len = (1 - t) * 110 + 20;
      twig(x, S / 2, x + len * 0.8, S / 2 + side * len * 0.55, 2, 20);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
