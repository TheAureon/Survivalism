// DOM-based HUD, spatial inventory (drag & drop grids), crafting and menus.
import { PAGES } from './world/lore.js';
import { ITEMS, RECIPES, QUICK_SLOTS, CARRY_LIMIT, itemSize, itemWeight, freshness } from './items.js';
import { ICONS, ICONS_SQ } from './icons.js';
import { TOUCH, keyText } from './touch.js';

const $ = (id) => document.getElementById(id);
const CELL = 44;
const SLOT_NAMES = { head: 'Head', hands: 'Hands', back: 'Back', body: 'Body' };

// An item picture that fits its box
const icon = (id, cls = 'fit') => `<img class="${cls}" src="${ICONS_SQ[id]}" draggable="false" alt="">`;

const fmtTime = (m) => { m = Math.ceil(m); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

const freshColor = (f) => (f > 0.5 ? '#7c4' : f > 0.2 ? '#db4' : '#d54');
const condColor = (c) => (c < 0.25 ? '#e06040' : '#9ad06a');

// Small overlays drawn on an item tile: stack size, condition, freshness, water
function badges(it, now) {
  let h = '';
  if (it.qty > 1) h += `<span class="q">${it.qty}</span>`;
  if (it.cond != null) h += `<div class="dur"><div style="width:${it.cond * 100}%;background:${condColor(it.cond)}"></div></div>`;
  const f = freshness(it, now);
  if (f !== null) h += `<div class="fresh" style="background:${freshColor(f)}"></div>`;
  if (ITEMS[it.id].capacity) h += `<span class="q${it.water && !it.boiled ? ' unsafe' : ''}">${it.water}/${ITEMS[it.id].capacity}</span>`;
  return h;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// "[E] Pick up" -> key cap + text
const keycaps = (s) => esc(s || '').replace(/\[([^\[\]]{1,14})\]/g, '<kbd>$1</kbd>');

// Line-drawn weather symbols (no emoji)
const WX_ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 18z"/>',
  partly: '<path d="M8.5 4.5v1.6M3.6 9.4h1.6M5 6l1.1 1.1M12 6l-1.1 1.1"/><path d="M6.4 11.6a3.2 3.2 0 0 1 5.5-3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 .5-7 4.8 4.8 0 0 0-9.2 1.2A2.9 2.9 0 0 0 9 19z"/>',
  rain: '<path d="M7 14h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  storm: '<path d="M7 13h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 13z"/><path d="M12.5 14l-2.5 4h3l-2 4"/>',
  snow: '<path d="M7 13h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 13z"/><path d="M8 17h.01M12 16h.01M16 17h.01M10 20h.01M14 20h.01"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  wind: '<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>',
};
function weatherIcon(label, daylight) {
  const l = label.toLowerCase();
  const k = l.includes('thunder') ? 'storm' : l.includes('snow') || l.includes('blizzard') || l.includes('sleet') ? 'snow'
    : l.includes('rain') ? 'rain' : l.includes('fog') ? 'fog' : l.includes('wind') ? 'wind'
    : l.includes('overcast') ? 'cloud' : l.includes('cloudy') ? 'partly' : daylight > 0.25 ? 'sun' : 'moon';
  return `<svg viewBox="0 0 24 24">${WX_ICONS[k]}</svg>`;
}

export class UI {
  constructor(inventory) {
    this.inv = inventory;
    this.bars = {};
    for (const el of document.querySelectorAll('.stat')) {
      this.bars[el.dataset.stat] = { el, fill: el.querySelector('.bar div:not(.cap)') };
    }
    this.promptEl = $('prompt');
    this.progressEl = $('progress');
    this.logEl = $('log');
    this.damageEl = $('damage');
    this.underwaterEl = $('underwater');
    this.damageFlash = 0;
    // Hooks set by the game
    this.onCraft = null;    // (recipe)
    this.onUse = null;      // (item)
    this.onDrop = null;     // (item)
    this.onTake = null;     // (groundEntry, target?) -> error | null
    this.nearby = () => []; // ground entries within reach
    this.available = (id) => inventory.count(id);
    this.crafting = null;   // { r, t, total } while crafting

    const labels = ['N', '·', 'NE', '·', 'E', '·', 'SE', '·', 'S', '·', 'SW', '·', 'W', '·', 'NW', '·'];
    const strip = $('compass-strip');
    const cls = (l) => (l === '·' ? 't' : l === 'N' ? 'c nn' : l.length === 1 ? 'c' : '');
    strip.innerHTML = [...labels, ...labels, ...labels].map((l) => `<span class="${cls(l)}">${l === '·' ? '|' : l}</span>`).join('');
    this.objEl = $('compass-obj');
    this.objective = null; // { x, z } shown on the compass
    this.playerPos = null;
    this.crossEl = $('crosshair');
    this.compassStrip = strip;

    this.hotbarEl = $('hotbar');
    for (let i = 0; i < QUICK_SLOTS; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      this.hotbarEl.appendChild(d);
    }
    this.selected = null; // { item, g? }
    this.hover = null;
    this.drag = null;
    this.ghost = $('drag-ghost');
    this.setupDrag();
    inventory.onChange = () => this.refresh();
    this.refresh();
  }

  // ---------- HUD quick slots ----------
  refresh() {
    const inv = this.inv;
    [...this.hotbarEl.children].forEach((el, i) => {
      const it = inv.findByUid(inv.quick[i]);
      el.className = 'slot' + (it && it === inv.hands ? ' sel' : '') + (it ? '' : ' empty');
      el.innerHTML = `<span class="n">${i + 1}</span>` + (it ? `${icon(it.id)}${badges(it, inv.now)}` : '');
      el.title = it ? ITEMS[it.id].name : '';
    });
    const h = inv.hands;
    // A row of empty slots says nothing: show it once something is in it
    this.hotbarEl.classList.toggle('bare', !h && !inv.quick.some((q) => inv.findByUid(q)));
    const sig = (h && h.uid) + ':' + inv.quick.join(',');
    if (sig !== this._hotSig) { this._hotSig = sig; this._hotT = 0; }
    $('hands-label').textContent = h ? `In hands: ${ITEMS[h.id].name}${h.qty > 1 ? ` ×${h.qty}` : ''}` : '';
    if (this.inventoryOpen && !this.drag) this.renderInventory();
  }

  // ---------- inventory panel ----------
  // rot: null = fit the picture into the box, otherwise draw it at grid scale (rotated if set)
  tile(it, w, h, attrs = '', rot = null) {
    const [bw, bh] = ITEMS[it.id].size;
    const pic = rot === null ? icon(it.id)
      : `<img class="gi" src="${ICONS[it.id]}" draggable="false" alt="" style="width:${bw * CELL - 4}px;height:${bh * CELL - 4}px;transform:translate(-50%,-50%) rotate(${rot ? 90 : 0}deg)">`;
    return `<div class="item${this.selected?.item === it ? ' sel' : ''}" ${attrs} style="width:${w * CELL - 2}px;height:${h * CELL - 2}px">
      ${pic}${badges(it, this.inv.now)}</div>`;
  }

  renderInventory() {
    const inv = this.inv;
    this.items = [];            // index -> { item, g? }
    const ref = (item, g) => { this.items.push({ item, g }); return this.items.length - 1; };

    const w = inv.weight;
    const wEl = $('weight');
    wEl.textContent = `${w.toFixed(1)} / ${CARRY_LIMIT} kg`;
    wEl.classList.toggle('over', w > CARRY_LIMIT);

    // Equipment slots
    $('equip').innerHTML = Object.keys(SLOT_NAMES).map((k) => {
      const it = inv.equip[k];
      return `<div class="eslot" data-slot="${k}"><span class="lbl">${SLOT_NAMES[k]}</span>
        ${it ? this.tile(it, 2, 2, `data-ref="${ref(it)}"`) : ''}</div>`;
    }).join('');

    // Quick slots
    $('quick').innerHTML = inv.quick.map((uid, i) => {
      const it = inv.findByUid(uid);
      return `<div class="qslot" data-q="${i}"><span class="n">${i + 1}</span>${it ? `<span data-ref="${ref(it)}" class="qi">${icon(it.id)}</span>` : ''}</div>`;
    }).join('');

    // Storage grids
    this.grids = inv.containers;
    $('grids').innerHTML = this.grids.map((c, ci) => {
      const owner = c === inv.open ? 'Storage chest' : c === inv.pockets ? 'Pockets' : c === inv.equip.body?.grid ? `${c.name} — pockets` : `${c.name}`;
      const slots = c.slots.map((p) => {
        const [sw, sh] = itemSize(p.item, p.rot);
        return `<div class="pos" style="left:${p.x * CELL}px;top:${p.y * CELL}px">${this.tile(p.item, sw, sh, `data-ref="${ref(p.item)}"`, p.rot)}</div>`;
      }).join('');
      return `<div class="gwrap"><h3>${owner} <span class="dim">${c.w}×${c.h} · ${c.weight.toFixed(1)} kg</span></h3>
        <div class="grid" data-c="${ci}" style="width:${c.w * CELL}px;height:${c.h * CELL}px">${slots}</div></div>`;
    }).join('') + (inv.equip.back ? '' : '<p class="dim">No backpack — craft a woven pack or hide backpack to carry more.</p>');

    // Ground nearby
    const near = this.nearby();
    $('nearby').innerHTML = near.length
      ? near.map((g) => `<div class="near" data-ref="${ref(g.item, g)}"><span class="i">${icon(g.item.id)}</span>${ITEMS[g.item.id].name}${g.item.qty > 1 ? ` ×${g.item.qty}` : ''}
          <span class="dim">${itemWeight(g.item).toFixed(1)} kg</span></div>`).join('')
      : '<div class="dim">Nothing on the ground here. Drag items out of the panel to drop them.</div>';

    // Crafting
    const cr = this.crafting;
    const info = this.craftInfo?.() || { skill: 0 };
    $('craft-skill').textContent = `skill ${Math.round(info.skill * 100)}%`;
    $('craft-env').innerHTML = [
      info.light ? '' : '<span class="miss">Too dark to work</span>',
      info.fire ? 'By a fire' : '',
    ].filter(Boolean).join(' · ');
    $('recipes').innerHTML = RECIPES.map((r, i) => {
      const it = ITEMS[r.out];
      const st = this.recipeStatus?.(r) || { ok: false, needs: [], time: r.time, fail: 0 };
      const mats = st.needs.filter((n) => n.kind === 'mat').map((n) => `<span class="${n.ok ? '' : 'miss'}">${n.text}</span>`).join(', ');
      const reqs = st.needs.filter((n) => n.kind !== 'mat' && !n.hidden).map((n) => `<span class="${n.ok ? 'okr' : 'miss'}">${n.text}</span>`).join(' · ');
      const busy = cr && cr.kind === 'craft' && cr.r === r;
      const extra = [r.build ? `${fmtTime(st.time)} of work once the materials are there` : fmtTime(st.time)];
      if (st.fail > 0.005) extra.push(`${Math.round(st.fail * 100)}% chance to fail and lose the ${r.cost.stone ? 'stone' : 'materials'}`);
      return `<div class="recipe${st.ok ? '' : ' locked'}${r.out === this.tutRecipe ? ' tut' : ''}" title="${it.desc}${r.note ? ' ' + r.note : ''}"><div class="i">${icon(r.out)}</div>
        <div class="info"><b>${it.name}${r.qty > 1 ? ` ×${r.qty}` : ''}</b> <span class="dim">${r.build ? 'built on site' : `${it.size.join('×')} · ${it.weight} kg`}</span>
        <div class="cost">${mats}</div>${reqs ? `<div class="reqs">Needs ${reqs}</div>` : ''}
        <div class="dim">${extra.join(' · ')}</div>
        ${busy ? `<div class="cbar"><div style="width:${(cr.t / cr.total) * 100}%"></div></div>` : ''}</div>
        <button data-r="${i}" ${st.ok && !cr ? '' : 'disabled'}>${busy ? 'Working' : r.build ? 'Build' : 'Craft'}</button></div>`;
    }).join('');
    for (const b of $('recipes').querySelectorAll('button')) b.onclick = () => this.onCraft?.(RECIPES[+b.dataset.r]);
    // The tutorial's recipe: bring it into view the first time it is lit
    const lit = $('recipes').querySelector('.recipe.tut');
    if (lit && this._tutShown !== this.tutRecipe) { this._tutShown = this.tutRecipe; lit.scrollIntoView({ block: 'nearest' }); }
    if (cr && cr.kind !== 'craft') {
      $('recipes').insertAdjacentHTML('afterbegin', `<div class="recipe"><div class="info"><b>${cr.label}</b><div class="cbar"><div style="width:${(cr.t / cr.total) * 100}%"></div></div></div></div>`);
    }

    if (this.selected && !this.stillThere(this.selected)) this.selected = null;
    this.renderDetails();
  }

  stillThere(sel) {
    if (sel.g) return this.nearby().includes(sel.g);
    return [...this.inv.all()].includes(sel.item);
  }

  renderDetails() {
    const el = $('details');
    const sel = this.selected;
    if (!sel) {
      el.innerHTML = TOUCH
        ? '<div class="dim">Tap an item for details and actions. Drag to move it; tap with a second finger while dragging to rotate it. Drop it on a quick slot to bind it, or outside the panel to put it on the ground.</div>'
        : '<div class="dim">Click an item for details. Drag to move, <b>R</b> rotates while dragging, drop outside the panel to put it on the ground. Hover an item and press <b>1–8</b> to bind a quick slot.</div>';
      return;
    }
    const { item: it, g } = sel;
    const def = ITEMS[it.id];
    const inv = this.inv;
    const meta = [`${def.size.join('×')}`, `${itemWeight(it).toFixed(2)} kg`];
    if (it.qty > 1) meta.push(`${it.qty}/${def.stack}`);
    if (it.cond != null) meta.push(`${Math.round(it.cond * 100)}% condition${it.maxCond != null && it.maxCond < 0.995 ? ` (max ${Math.round(it.maxCond * 100)}%)` : ''}`);
    const f = freshness(it, inv.now);
    if (f !== null) meta.push(f > 0.5 ? 'fresh' : f > 0.2 ? 'going off' : 'nearly spoiled');
    if (def.capacity) meta.push(`${it.water}/${def.capacity} water${it.water ? (it.boiled ? ', boiled' : ', untreated') : ''}`);
    if (it.grid) meta.push(`${it.grid.w}×${it.grid.h} storage${it.grid.slots.length ? `, ${it.grid.slots.length} items inside` : ''}`);
    const acts = [];
    if (g) {
      acts.push(['take', 'Pick up'], ['hold', 'Hold']);
    } else {
      const use = def.food ? 'Eat' : def.treats ? 'Apply' : it.id === 'bedroll' ? 'Sleep' : def.capacity && it.water ? 'Drink' : null;
      if (use) acts.push(['use', use]);
      if (inv.hands === it) acts.push(['holster', 'Put away']); else acts.push(['hold', 'Hold']);
      if (def.slot && inv.equip[def.slot] !== it) acts.push(['wear', 'Wear']);
      if (def.slot && inv.equip[def.slot] === it) acts.push(['unwear', 'Take off']);
      if (it.qty > 1) acts.push(['split', 'Split']);
      const rep = this.canRepair?.(it);
      if (rep && it.cond < rep.max - 0.05) acts.push(['repair', `Repair (${Object.entries(rep.cost).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ')})`, !rep.ok]);
      if (this.canDismantle?.(it)) acts.push(['dismantle', 'Take apart']);
      acts.push(['drop', 'Drop']);
    }
    el.innerHTML = `<div class="dh"><span class="i">${icon(it.id)}</span><div><b>${def.name}</b><div class="dim">${meta.join(' · ')}</div></div></div>
      <div class="desc">${def.desc}</div>
      <div class="acts">${acts.map(([a, l, off]) => `<button data-a="${a}" class="${a === 'drop' ? 'drop' : ''}" ${off || (this.crafting && (a === 'repair' || a === 'dismantle')) ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    for (const b of el.querySelectorAll('button')) b.onclick = () => this.action(b.dataset.a, sel);
  }

  action(a, { item, g }) {
    const inv = this.inv;
    let err = null;
    if (a === 'take') err = this.onTake?.(g);
    else if (a === 'hold') err = g ? this.onTake?.(g, 'hands') : inv.takeInHands(item);
    else if (a === 'use') this.onUse?.(item);
    else if (a === 'holster') err = inv.holster() ? null : 'No room to put it away.';
    else if (a === 'wear') err = inv.move(item, ITEMS[item.id].slot);
    else if (a === 'unwear') {
      const slot = ITEMS[item.id].slot;
      inv.equip[slot] = null;
      if (!inv.store(item, { merge: false })) { inv.equip[slot] = item; err = `Nowhere to put the ${ITEMS[item.id].name}. Drop it instead.`; }
      inv.changed();
    } else if (a === 'split') err = inv.split(item);
    else if (a === 'repair') this.onRepair?.(item);
    else if (a === 'dismantle') this.onDismantle?.(item);
    else if (a === 'drop') { this.onDrop?.(item); this.selected = null; }
    if (err) this.log(err);
    this.refresh();
  }

  // ---------- drag & drop ----------
  refAt(el) {
    const r = el?.closest?.('[data-ref]');
    return r ? this.items[+r.dataset.ref] : null;
  }

  setupDrag() {
    const panel = $('inventory');
    panel.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      // On a touch screen a second finger rotates what the first is dragging
      if (this.drag) { if (this.drag.active && e.pointerId !== this.drag.id) { e.preventDefault(); this.rotateDrag(); } return; }
      const ref = this.refAt(e.target);
      if (!ref) return;
      e.preventDefault();
      this.drag = { ...ref, id: e.pointerId, sx: e.clientX, sy: e.clientY, active: false, rot: this.rotOf(ref.item) };
    });
    panel.addEventListener('pointerover', (e) => { this.hover = this.refAt(e.target); });
    panel.addEventListener('dblclick', (e) => {
      const ref = this.refAt(e.target);
      if (!ref) return;
      if (ref.g) this.action('take', ref);
      else if (ITEMS[ref.item.id].slot && this.inv.equip[ITEMS[ref.item.id].slot] !== ref.item) this.action('wear', ref);
      else this.action(this.inv.hands === ref.item ? 'holster' : 'hold', ref);
    });
    window.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      if (!d.active && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) {
        d.active = true;
        this.ghost.classList.remove('hidden');
        this.drawGhost();
      }
      if (d.active) this.moveGhost(e.clientX, e.clientY);
    });
    window.addEventListener('pointercancel', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.drag = null;
      this.ghost.classList.add('hidden');
    });
    window.addEventListener('pointerup', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      this.ghost.classList.add('hidden');
      if (!d.active) { this.selected = { item: d.item, g: d.g }; this.renderInventory(); return; }
      this.dropAt(d, e.clientX, e.clientY);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.inventoryOpen) return;
      if (e.code === 'KeyR' && this.drag?.active) this.rotateDrag();
      const m = /^Digit([1-8])$/.exec(e.code);
      if (m && this.hover && !this.hover.g) { this.inv.setQuick(+m[1] - 1, this.hover.item); }
    });
  }

  rotateDrag() {
    this.drag.rot = !this.drag.rot;
    this.drawGhost();
    this.moveGhost(this.drag.x, this.drag.y);
  }

  rotOf(item) {
    for (const c of this.inv.containers) { const p = c.find(item); if (p) return p.rot; }
    return false;
  }

  drawGhost() {
    const d = this.drag;
    const [w, h] = itemSize(d.item, d.rot);
    d.w = w; d.h = h;
    this.ghost.style.width = `${w * CELL}px`;
    this.ghost.style.height = `${h * CELL}px`;
    const [bw, bh] = ITEMS[d.item.id].size;
    this.ghost.innerHTML = `<img class="gi" src="${ICONS[d.item.id]}" alt="" style="width:${bw * CELL - 4}px;height:${bh * CELL - 4}px;transform:translate(-50%,-50%) rotate(${(w !== bw) ? 90 : 0}deg)">`;
  }

  // Where the ghost would land: { grid, c, x, y } | { slot } | { quick } | { ground } | null
  targetAt(mx, my, d = this.drag) {
    this.ghost.style.display = 'none';
    const el = document.elementFromPoint(mx, my);
    this.ghost.style.display = '';
    if (!el) return { ground: true };
    const q = el.closest('.qslot');
    if (q) return { quick: +q.dataset.q };
    const s = el.closest('.eslot');
    if (s) return { slot: s.dataset.slot };
    if (el.closest('#nearby-wrap') || !el.closest('#inventory')) return { ground: true };
    const gEl = [...document.querySelectorAll('#grids .grid')].find((g) => {
      const r = g.getBoundingClientRect();
      return mx >= r.left - CELL / 2 && mx <= r.right + CELL / 2 && my >= r.top - CELL / 2 && my <= r.bottom + CELL / 2;
    });
    if (gEl) {
      const r = gEl.getBoundingClientRect();
      const c = this.grids[+gEl.dataset.c];
      const x = Math.max(0, Math.min(c.w - d.w, Math.round((mx - r.left) / CELL - d.w / 2)));
      const y = Math.max(0, Math.min(c.h - d.h, Math.round((my - r.top) / CELL - d.h / 2)));
      return { grid: gEl, c, x, y, r };
    }
    return null;
  }

  moveGhost(mx, my) {
    const d = this.drag;
    d.x = mx; d.y = my;
    const t = this.targetAt(mx, my);
    let ok = !!t, left = mx - (d.w * CELL) / 2, top = my - (d.h * CELL) / 2;
    if (t?.c) {
      left = t.r.left + t.x * CELL;
      top = t.r.top + t.y * CELL;
      ok = t.c.fits(d.item, t.x, t.y, d.rot) || t.c.slots.some((p) => p.item.id === d.item.id && p.item !== d.item && ITEMS[p.item.id].stack > 1);
      if (t.c === d.item.grid) ok = false;
    } else if (t?.slot) ok = t.slot === 'hands' || ITEMS[d.item.id].slot === t.slot;
    else if (t?.quick != null) ok = !d.g;
    else if (t?.ground) ok = !d.g;
    this.ghost.style.left = `${left}px`;
    this.ghost.style.top = `${top}px`;
    this.ghost.className = ok ? 'ok' : 'bad';
    this.ghost.dataset.where = t?.ground && !d.g ? 'drop' : '';
  }

  dropAt(d, mx, my) {
    const t = this.targetAt(mx, my, d);
    const inv = this.inv;
    let err = null;
    if (!t) return this.refresh();
    if (t.ground) { if (!d.g) this.onDrop?.(d.item); }
    else if (t.quick != null) { if (!d.g) inv.setQuick(t.quick, d.item); }
    else if (d.g) err = this.onTake?.(d.g, t.slot ?? t.c, t.x, t.y, d.rot);
    else err = inv.move(d.item, t.slot ?? t.c, t.x, t.y, d.rot);
    if (err) this.log(err);
    this.refresh();
  }

  toggleInventory(show) {
    $('inventory').classList.toggle('hidden', !show);
    document.body.classList.toggle('menu-open', !!show);
    if (show) this.renderInventory();
    else { this.drag = null; this.ghost.classList.add('hidden'); }
  }

  // Marlow's journal and the ship's log: pages you have found, in story order
  toggleJournal(show, id, textFn) {
    const el = $('journal');
    el.classList.toggle('hidden', !show);
    if (!show) return;
    this.pageText = textFn || this.pageText;
    const info = this.journal?.() || { found: [], total: PAGES.length, objective: '' };
    if (id) this.journalPage = id;
    if (this.journalPage !== '__feats' && !info.found.includes(this.journalPage)) this.journalPage = info.found[info.found.length - 1];
    $('journal-objective').textContent = info.objective;
    $('journal-count').textContent = `${info.found.length} of ${info.total} pages`;
    const list = $('journal-list');
    list.innerHTML = '';
    for (const pg of PAGES) {
      const b = document.createElement('button');
      const have = info.found.includes(pg.id);
      b.textContent = have ? pg.title : 'Missing page';
      b.disabled = !have;
      b.className = pg.id === this.journalPage ? 'active' : '';
      b.onclick = () => this.toggleJournal(true, pg.id);
      list.appendChild(b);
    }
    const feats = this.feats?.();
    if (feats) {
      const b = document.createElement('button');
      b.textContent = `Feats (${feats.have.length}/${feats.all.length})`;
      b.className = `feats-btn${this.journalPage === '__feats' ? ' active' : ''}`;
      b.onclick = () => this.toggleJournal(true, '__feats');
      list.appendChild(b);
    }
    const page = $('journal-page');
    page.innerHTML = '';
    if (this.journalPage === '__feats' && feats) {
      const h = document.createElement('h3');
      h.textContent = 'Feats';
      const from = document.createElement('div');
      from.className = 'from';
      from.textContent = feats.records;
      const keep = document.createElement('div');
      keep.className = 'keep';
      keep.textContent = feats.keep || '';
      const grid = document.createElement('div');
      grid.className = 'feats';
      for (const f of feats.all) {
        const d = document.createElement('div');
        const got = feats.have.includes(f.id);
        d.className = got ? 'got' : '';
        d.innerHTML = '<b></b><span></span>';
        d.firstChild.textContent = got ? f.name : '???';
        d.lastChild.textContent = f.desc;
        const pr = !got && feats.prog?.(f.id);
        if (pr && pr[0] > 0) {
          const bar = document.createElement('i');
          bar.className = 'prog';
          bar.style.setProperty('--p', (pr[0] / pr[1]).toFixed(3));
          bar.dataset.n = `${pr[0]}/${pr[1]}`;
          d.appendChild(bar);
        }
        grid.appendChild(d);
      }
      page.append(h, from, keep, grid);
      return;
    }
    const pg = PAGES.find((x) => x.id === this.journalPage);
    if (!pg) {
      page.innerHTML = '<p class="dim">You have found no pages yet.</p>';
      return;
    }
    const h = document.createElement('h3');
    h.textContent = pg.title;
    const from = document.createElement('div');
    from.className = 'from';
    from.textContent = pg.from;
    page.append(h, from);
    for (const line of this.pageText(pg.id)) {
      const para = document.createElement('p');
      para.textContent = line;
      page.appendChild(para);
    }
  }

  get mapOpen() { return !$('map').classList.contains('hidden'); }

  toggleMap(open) { $('map').classList.toggle('hidden', !open); }

  get journalOpen() { return !$('journal').classList.contains('hidden'); }

  get inventoryOpen() { return !$('inventory').classList.contains('hidden'); }

  // Key names in square brackets become key caps
  setPrompt(text) {
    if (this._prompt === text) return;
    this._prompt = text;
    this.promptEl.innerHTML = keycaps(keyText(text));
    this.crossEl.classList.toggle('target', !!text);
  }

  setProgress(v) {
    this.progressEl.style.opacity = v === null ? 0 : 1;
    if (v !== null) this.progressEl.firstChild.style.width = `${Math.round(v * 100)}%`;
  }

  // A short message in the middle of the screen (craft results)
  notice(text, bad = false) {
    const el = $('notice');
    el.textContent = keyText(text);
    el.classList.toggle('bad', bad);
    el.classList.remove('show');
    void el.offsetWidth; // restart the animation
    el.classList.add('show');
  }

  log(text) {
    const d = document.createElement('div');
    d.innerHTML = keycaps(keyText(text));
    this.logEl.appendChild(d);
    setTimeout(() => d.remove(), 4000);
    while (this.logEl.children.length > 6) this.logEl.firstChild.remove();
  }

  hitMarker(head, kill) {
    const el = $('hitmarker');
    el.className = '';
    void el.offsetWidth; // restart the animation
    el.className = `show${head ? ' head' : ''}${kill ? ' kill' : ''}`;
  }

  setGoal(title, text, tip) {
    const key = title + text;
    if (key === this._goalKey) return;
    const el = $('goal');
    if (this._goalKey && title === 'First steps') { el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh'); }
    this._goalKey = key;
    $('goal-title').textContent = title;
    $('goal-text').textContent = text;
    $('goal-tip').textContent = keyText(tip);
  }

  // "+3 Branches" beside the crosshair; repeat pickups of the same thing add up
  pickup(id, name, n) {
    const box = $('pickups');
    this._picks ??= {};
    let p = this._picks[id];
    if (!p || !p.el.isConnected) {
      const el = document.createElement('div');
      box.appendChild(el);
      p = this._picks[id] = { el, n: 0 };
      while (box.children.length > 4) box.firstChild.remove();
    }
    p.n += n;
    p.el.textContent = `+${p.n} ${name}`;
    p.el.className = '';
    void p.el.offsetWidth;
    p.el.className = p.n > n ? 'show bump' : 'show';
    clearTimeout(p.timer);
    p.timer = setTimeout(() => { p.el.remove(); delete this._picks[id]; }, 1600);
  }

  // Feat / task / record toasts under the compass
  toast(title, sub = '', kind = 'feat') {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    const b = document.createElement('b');
    b.textContent = title;
    el.appendChild(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; el.appendChild(s); }
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 4200);
  }

  dawnBanner(day, sub, rec) {
    const el = $('dawn');
    el.querySelector('.dawn-day').textContent = `Day ${day}`;
    el.querySelector('.dawn-sub').textContent = sub;
    el.querySelector('.dawn-rec').textContent = rec || '';
    el.className = '';
    void el.offsetWidth;
    el.className = 'show';
  }

  renderTasks(tasks, streak) {
    const html = tasks ? `<div class="tasks-head">Today${streak ? ` <span class="streak">streak ${streak}</span>` : ''}</div>` + tasks.list.map((t) =>
      `<div class="task${t.done ? ' done' : ''}"><i></i>${t.text}${t.done || t.n === 1 ? '' : ` <span>${t.have}/${t.n}</span>`}</div>`).join('') : '';
    if (html !== this._tasksHtml) {
      this._tasksHtml = html;
      this._tasksT = 0;
      $('tasks').innerHTML = html;
      const j = $('journal-tasks');
      if (j) j.innerHTML = tasks ? tasks.list.map((t) => `<div class="task${t.done ? ' done' : ''}"><i></i>${t.text}${t.done ? '' : ` (${t.have}/${t.n})`}</div>`).join('') : '';
    }
  }

  // Wind-up ring around the crosshair: grows with the swing, glows when full
  setCharge(v) {
    const el = $('charge');
    if (v <= 0) { if (this._charge !== 0) { el.className = ''; this._charge = 0; } return; }
    this._charge = v;
    el.style.setProperty('--c', v.toFixed(3));
    el.className = v >= 1 ? 'on full' : 'on';
  }

  hurt(amount) { this.damageFlash = Math.min(1, this.damageFlash + amount / 25); }

  update(dt, stats, env, yaw, underwater, weather) {
    // Fade pieces that have not changed for a while
    this._tasksT = (this._tasksT || 0) + dt;
    this._hotT = (this._hotT || 0) + dt;
    this._playT = (this._playT || 0) + dt;
    $('tasks').classList.toggle('idle', this._tasksT > 12);
    this.hotbarEl.classList.toggle('idle', this._hotT > 8);
    $('mode-hint').classList.toggle('idle', this._playT > 45);
    for (const k of ['health', 'food', 'water', 'rest', 'stamina', 'warmth']) {
      const v = stats[k];
      const b = this.bars[k];
      b.fill.style.width = `${v.toFixed(1)}%`;
      const n = String(Math.round(v));
      b.num ||= b.el.querySelector('.num');
      if (b.num && b.num.textContent !== n) b.num.textContent = n;
      b.el.classList.toggle('low', v < 20 && k !== 'stamina');
      // A full, steady bar fades back; stamina disappears entirely when rested
      const moving = Math.abs(v - (b.last ?? v)) > 0.02 * dt * 60;
      b.last = v;
      b.still = moving ? 0 : (b.still || 0) + dt;
      const full = k === 'stamina' ? v >= stats.maxStamina - 0.5 : v > 65;
      b.el.classList.toggle('gone', k === 'stamina' && full && b.still > 1.5 && stats.maxStamina > 99);
      b.el.classList.toggle('calm', full && b.still > 1.5);
    }
    this.bars.stamina.el.querySelector('.cap').style.width = `${100 - stats.maxStamina}%`;
    $('body-temp').textContent = `${stats.bodyTemp.toFixed(1)}°C`;
    if (weather) {
      const amb = this.ambient ?? 0;
      const label = weather.label ? weather.label(amb) : weather.name;
      const html = `<b>${label}</b> ${Math.round(amb)}°C <span style="opacity:.7">· feels ${Math.round(stats.feelsLike)}°</span>`;
      if (html !== this._wxHtml) { $('weather').innerHTML = html; this._wxHtml = html; }
      const ico = weatherIcon(label, env.daylight);
      if (ico !== this._wxIco) { $('weather-ico').innerHTML = ico; this._wxIco = ico; }
    }
    this._condT = (this._condT || 0) - dt;
    if (this._condT <= 0) {
      this._condT = 0.25;
      const html = stats.conditions.map((c) => `<div class="${c.bad ? 'bad' : ''}">${c.label}</div>`).join('');
      if (html !== this._condHtml) { $('conditions').innerHTML = html; this._condHtml = html; }
    }
    // Keep the open panel current (nearby items, crafting progress, spoilage)
    this._panelT = (this._panelT || 0) - dt;
    if (this.inventoryOpen && !this.drag && this._panelT <= 0) {
      this._panelT = this.crafting ? 0.2 : 1;
      this.renderInventory();
    }
    $('clock-time').textContent = env.clockString();
    $('clock-day').textContent = `Day ${env.day}`;
    let deg = ((-yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    const px = (deg / 360) * 16 * 30;
    // Half the compass width (narrower on phones)
    const cw = (this._compassEl ||= $('compass')).offsetWidth;
    if (cw) this._compassHalf = cw / 2;
    const half = this._compassHalf || 180;
    this.compassStrip.style.transform = `translateX(${half - 15 - px - 16 * 30}px)`;
    // Objective marker: bearing relative to where you face, and distance
    const o = this.objective, pp = this.playerPos;
    let show = false;
    if (o && pp) {
      const dx = o.x - pp.x, dz = o.z - pp.z;
      const dist = Math.hypot(dx, dz);
      let rel = (Math.atan2(dx, -dz) * 180) / Math.PI - deg;
      rel = ((rel + 540) % 360) - 180;
      const x = rel * (480 / 360);
      if (dist > 6) {
        show = true;
        // Off to the side: pinned at the edge, so it still shows which way to turn
        const lim = half * 0.62, cx = Math.max(-lim, Math.min(lim, x));
        this.objEl.classList.toggle('edge', cx !== x);
        this.objEl.style.transform = `translateX(${cx.toFixed(1)}px)`;
        const t = dist < 1000 ? `${Math.round(dist / 5) * 5} m` : `${(dist / 1000).toFixed(1)} km`;
        if (this.objEl.lastChild.textContent !== t) this.objEl.lastChild.textContent = t;
      }
    }
    this.objEl.classList.toggle('on', show);

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.5);
    const lowHp = stats.health < 25 ? 0.25 + Math.sin(performance.now() * 0.006) * 0.1 : 0;
    this.damageEl.style.opacity = Math.max(this.damageFlash, lowHp);
    this.underwaterEl.style.opacity = underwater ? 1 : 0;
  }

  showSleep(show, clock, title = 'Sleeping…') {
    $('sleep').classList.toggle('hidden', !show);
    if (show) { $('sleep-time').textContent = clock; $('sleep-title').textContent = title; }
  }

  showHud(v) { $('hud').classList.toggle('hidden', !v); }
}

