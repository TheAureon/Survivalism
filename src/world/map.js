// A hand-drawn map that fills in as you explore. The terrain is painted once
// into an offscreen canvas; a coarse grid of revealed cells decides what shows.
import { WORLD_SIZE, HALF, WATER_LEVEL } from './terrain.js';

const GRID = 128;            // reveal cells across the world
const CELL = WORLD_SIZE / GRID;
const PX = 512;              // painted map resolution
const PAPER = [226, 211, 178];

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export class WorldMap {
  constructor(terrain) {
    this.terrain = terrain;
    this.seen = new Uint8Array(GRID * GRID);
    this.timer = 0;
    this.base = null;      // painted terrain colours, built on first open
    this.landCells = null; // main-island land cells, for the Cartographer feat
  }

  // Mark the area around the player as seen. Height above the sea widens the view.
  update(dt, pos) {
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.timer = 0.5;
    const r = Math.min(130, 42 + Math.max(0, pos.y - WATER_LEVEL) * 0.9);
    const cr = Math.ceil(r / CELL);
    const cx = Math.floor((pos.x + HALF) / CELL), cz = Math.floor((pos.z + HALF) / CELL);
    let changed = false;
    for (let z = cz - cr; z <= cz + cr; z++) {
      if (z < 0 || z >= GRID) continue;
      for (let x = cx - cr; x <= cx + cr; x++) {
        if (x < 0 || x >= GRID) continue;
        const i = z * GRID + x;
        if (this.seen[i]) continue;
        if (Math.hypot(x - cx, z - cz) * CELL <= r) { this.seen[i] = 1; changed = true; }
      }
    }
    return changed;
  }

  // Share of the main island's land that has been seen (0..1)
  explored() {
    if (!this.landCells) {
      this.landCells = [];
      for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
        const wx = (x + 0.5) * CELL - HALF, wz = (z + 0.5) * CELL - HALF;
        if (Math.hypot(wx, wz) < 470 && this.terrain.heightAt(wx, wz) > WATER_LEVEL + 0.3) this.landCells.push(z * GRID + x);
      }
    }
    let n = 0;
    for (const i of this.landCells) n += this.seen[i];
    return n / Math.max(1, this.landCells.length);
  }

  paintBase() {
    const T = this.terrain;
    const h = new Float32Array(PX * PX);
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      h[y * PX + x] = T.heightAt((x + 0.5) / PX * WORLD_SIZE - HALF, (y + 0.5) / PX * WORLD_SIZE - HALF);
    }
    const out = new Uint8ClampedArray(PX * PX * 3);
    const step = WORLD_SIZE / PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const i = y * PX + x, v = h[i];
      const hl = h[y * PX + Math.max(0, x - 1)], hu = h[Math.max(0, y - 1) * PX + x];
      let c;
      if (v < WATER_LEVEL) {
        const d = clamp01(-v / 14);
        c = mix([150, 196, 190], [62, 104, 128], d);
        // Pale shoreline band
        if (v > -0.6) c = mix(c, [205, 214, 190], 0.5);
      } else {
        const slope = Math.hypot(v - hl, v - hu) / step;
        if (v < 1.6) c = [214, 199, 150];
        else if (v > 70) c = [232, 232, 226];
        else c = mix([120, 146, 92], [150, 152, 110], clamp01((v - 10) / 45));
        if (slope > 0.55 && v >= 1.6) c = mix(c, [140, 134, 124], clamp01((slope - 0.55) * 3));
        // Light from the north-west
        const shade = clamp01(0.5 + ((hl - v) + (hu - v)) * 0.35 / step);
        c = c.map((k) => k * (0.82 + shade * 0.36));
        // Contour lines every 10 m
        if (Math.floor(v / 10) !== Math.floor(hl / 10) || Math.floor(v / 10) !== Math.floor(hu / 10)) c = c.map((k) => k * 0.78);
      }
      // Coastline ink
      if ((v < WATER_LEVEL) !== (hl < WATER_LEVEL) || (v < WATER_LEVEL) !== (hu < WATER_LEVEL)) c = [70, 60, 46];
      out.set(c, i * 3);
    }
    this.base = out;
  }

  // Draw the map onto a canvas. marks: [{ x, z, type, label }], player: { x, z, yaw }
  draw(canvas, marks, player) {
    if (!this.base) this.paintBase();
    const ctx = canvas.getContext('2d');
    canvas.width = PX; canvas.height = PX;
    const img = ctx.createImageData(PX, PX);
    const d = img.data;
    const s = GRID / PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      // Soft edge: average the reveal grid around this pixel
      const gx = x * s - 0.5, gy = y * s - 0.5;
      const x0 = Math.max(0, Math.floor(gx)), y0 = Math.max(0, Math.floor(gy));
      const x1 = Math.min(GRID - 1, x0 + 1), y1 = Math.min(GRID - 1, y0 + 1);
      const fx = clamp01(gx - x0), fy = clamp01(gy - y0);
      const S = this.seen;
      const a = (S[y0 * GRID + x0] * (1 - fx) + S[y0 * GRID + x1] * fx) * (1 - fy)
        + (S[y1 * GRID + x0] * (1 - fx) + S[y1 * GRID + x1] * fx) * fy;
      const t = clamp01((a - 0.25) * 2);
      const i = y * PX + x;
      // Paper grain
      let hsh = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
      hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177);
      const g = ((hsh ^ (hsh >>> 16)) >>> 0) % 7;
      for (let k = 0; k < 3; k++) {
        const paper = PAPER[k] - g;
        d[i * 4 + k] = paper + (this.base[i * 3 + k] * 0.88 + paper * 0.12 - paper) * t;
      }
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    const toPx = (wx, wz) => [(wx + HALF) / WORLD_SIZE * PX, (wz + HALF) / WORLD_SIZE * PX];
    const seenAt = (wx, wz) => {
      const cx = Math.floor((wx + HALF) / CELL), cz = Math.floor((wz + HALF) / CELL);
      return cx >= 0 && cz >= 0 && cx < GRID && cz < GRID && this.seen[cz * GRID + cx];
    };
    ctx.font = 'italic 13px Georgia, serif';
    ctx.textAlign = 'center';
    for (const m of marks) {
      if (!m.always && !seenAt(m.x, m.z)) continue;
      const [px, py] = toPx(m.x, m.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = '#3b2f22';
      ctx.fillStyle = '#3b2f22';
      ctx.lineWidth = 1.6;
      if (m.type === 'fire') {
        ctx.fillStyle = m.lit ? '#d0662a' : '#6b5a48';
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(5, 0, 0, 4); ctx.quadraticCurveTo(-5, 0, 0, -6); ctx.fill();
      } else if (m.type === 'shelter') {
        ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(0, -5); ctx.lineTo(6, 4); ctx.closePath(); ctx.stroke();
      } else if (m.type === 'raft') {
        ctx.strokeRect(-6, -3, 12, 6);
      } else if (m.type === 'chest') {
        ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-5, -4, 10, 8); ctx.strokeRect(-5, -4, 10, 8);
      } else if (m.type === 'drift') {
        const c = '#' + (m.color ?? 0xd9c48c).toString(16).padStart(6, '0');
        ctx.fillStyle = c; ctx.strokeStyle = '#3b2f22';
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (m.type === 'cairn') {
        ctx.beginPath(); ctx.arc(0, 2, 3, 0, 7); ctx.arc(0, -3, 2, 0, 7); ctx.fill();
      } else if (m.type === 'beacon') {
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.stroke();
        ctx.fillStyle = m.lit ? '#d0662a' : '#3b2f22'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 7); ctx.fill();
      } else if (m.type === 'cross') {
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(5, 5); ctx.moveTo(5, -5); ctx.lineTo(-5, 5); ctx.stroke();
      } else if (m.type === 'ruin') {
        // A small broken arch; filled once searched
        ctx.beginPath(); ctx.moveTo(-6, 5); ctx.lineTo(-6, -2); ctx.arc(0, -2, 6, Math.PI, 0); ctx.lineTo(6, 5); ctx.stroke();
        if (m.done) { ctx.globalAlpha = 0.35; ctx.fillRect(-6, -2, 12, 7); ctx.globalAlpha = 1; }
      } else if (m.type === 'name') {
        ctx.font = 'italic 15px Georgia, serif';
      }
      if (m.label) {
        ctx.fillStyle = '#2c231a';
        ctx.fillText(m.label, 0, m.type === 'name' ? 0 : 18);
      }
      ctx.restore();
    }

    // You: an arrow pointing where you face
    const [px, py] = toPx(player.x, player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#b3261e';
    ctx.strokeStyle = '#fff6e0';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // Compass rose
    ctx.save();
    ctx.translate(PX - 36, 40);
    ctx.fillStyle = '#3b2f22';
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(5, 0); ctx.lineTo(0, 18); ctx.lineTo(-5, 0); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(5, 0); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('N', 0, -22);
    ctx.restore();
  }

  serialize() {
    let bin = '';
    for (let i = 0; i < this.seen.length; i += 8) {
      let b = 0;
      for (let k = 0; k < 8; k++) b |= this.seen[i + k] << k;
      bin += String.fromCharCode(b);
    }
    return btoa(bin);
  }

  restore(s) {
    if (!s) return;
    const bin = atob(s);
    for (let i = 0; i < bin.length; i++) {
      const b = bin.charCodeAt(i);
      for (let k = 0; k < 8; k++) if (i * 8 + k < this.seen.length) this.seen[i * 8 + k] = (b >> k) & 1;
    }
  }
}
