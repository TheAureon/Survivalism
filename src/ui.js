// DOM-based HUD, inventory/crafting panel and menus.
import { ITEMS, RECIPES, HOTBAR_SIZE } from './items.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(inventory) {
    this.inv = inventory;
    this.bars = {};
    for (const el of document.querySelectorAll('.stat')) {
      this.bars[el.dataset.stat] = { el, fill: el.querySelector('.bar div') };
    }
    this.promptEl = $('prompt');
    this.progressEl = $('progress');
    this.logEl = $('log');
    this.damageEl = $('damage');
    this.underwaterEl = $('underwater');
    this.damageFlash = 0;
    this.onCraft = null;

    // Compass strip: repeat headings so it can scroll seamlessly
    const labels = ['N', '·', 'NE', '·', 'E', '·', 'SE', '·', 'S', '·', 'SW', '·', 'W', '·', 'NW', '·'];
    const strip = $('compass-strip');
    strip.innerHTML = [...labels, ...labels, ...labels].map((l) => `<span>${l}</span>`).join('');
    this.compassStrip = strip;

    this.hotbarEl = $('hotbar');
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      this.hotbarEl.appendChild(d);
    }
    inventory.onChange = () => this.refresh();
    this.refresh();
  }

  refresh() {
    const inv = this.inv;
    [...this.hotbarEl.children].forEach((el, i) => {
      const id = inv.hotbar[i];
      el.className = 'slot' + (i === inv.selected ? ' sel' : '');
      el.innerHTML = `<span class="n">${i + 1}</span>` + (id ? `${ITEMS[id].icon}<span class="c">${inv.count(id) > 1 ? inv.count(id) : ''}</span>` : '');
      el.title = id ? ITEMS[id].name : '';
    });
    if (!$('inventory').classList.contains('hidden')) this.renderInventory();
  }

  renderInventory() {
    const inv = this.inv;
    const items = Object.keys(inv.counts);
    $('inv-items').innerHTML = items.length
      ? items.map((id) => `<div class="inv${ITEMS[id].held ? ' held' : ''}" data-id="${id}" title="${ITEMS[id].desc}">
          <div class="i">${ITEMS[id].icon}</div>${ITEMS[id].name}<br><b>${inv.count(id)}</b></div>`).join('')
      : '<div style="color:#888;grid-column:1/-1">Empty. Gather resources from the world.</div>';
    for (const el of $('inv-items').querySelectorAll('.inv.held')) {
      el.onclick = () => {
        const id = el.dataset.id;
        const old = inv.hotbar.indexOf(id);
        if (old >= 0) inv.hotbar[old] = inv.hotbar[inv.selected];
        inv.hotbar[inv.selected] = id;
        inv.onChange?.();
      };
    }
    $('recipes').innerHTML = RECIPES.map((r, i) => {
      const it = ITEMS[r.out];
      const cost = Object.entries(r.cost).map(([id, n]) =>
        `<span class="${inv.count(id) < n ? 'miss' : ''}">${ITEMS[id].icon} ${n} ${ITEMS[id].name}</span>`).join(' · ');
      return `<div class="recipe"><div class="i">${it.icon}</div>
        <div class="info"><b>${it.name}</b>${inv.count(r.out) ? ` <span style="color:#888">(have ${inv.count(r.out)})</span>` : ''}
        <div class="cost">${cost}</div><div class="desc">${it.desc}</div></div>
        <button data-r="${i}" ${inv.canCraft(r) ? '' : 'disabled'}>Craft</button></div>`;
    }).join('');
    for (const b of $('recipes').querySelectorAll('button')) {
      b.onclick = () => this.onCraft?.(RECIPES[+b.dataset.r]);
    }
  }

  toggleInventory(show) {
    $('inventory').classList.toggle('hidden', !show);
    if (show) this.renderInventory();
  }

  get inventoryOpen() { return !$('inventory').classList.contains('hidden'); }

  setPrompt(text) { if (this.promptEl.textContent !== text) this.promptEl.textContent = text; }

  setProgress(v) {
    this.progressEl.style.opacity = v === null ? 0 : 1;
    if (v !== null) this.progressEl.firstChild.style.width = `${Math.round(v * 100)}%`;
  }

  log(text) {
    const d = document.createElement('div');
    d.textContent = text;
    this.logEl.appendChild(d);
    setTimeout(() => d.remove(), 4000);
    while (this.logEl.children.length > 6) this.logEl.firstChild.remove();
  }

  hurt(amount) { this.damageFlash = Math.min(1, this.damageFlash + amount / 25); }

  update(dt, stats, env, yaw, underwater) {
    for (const k of ['health', 'food', 'water', 'stamina', 'warmth']) {
      const v = stats[k];
      this.bars[k].fill.style.width = `${v.toFixed(1)}%`;
      this.bars[k].el.classList.toggle('low', v < 20 && k !== 'stamina');
    }
    $('clock-time').textContent = env.clockString();
    $('clock-day').textContent = `Day ${env.day}`;
    // Compass: heading in degrees, 0 = north (-Z)
    let deg = ((-yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    const px = (deg / 360) * 16 * 30; // 16 labels x 30px
    this.compassStrip.style.transform = `translateX(${180 - 15 - px - 16 * 30}px)`;

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.5);
    const lowHp = stats.health < 25 ? 0.25 + Math.sin(performance.now() * 0.006) * 0.1 : 0;
    this.damageEl.style.opacity = Math.max(this.damageFlash, lowHp);
    this.underwaterEl.style.opacity = underwater ? 1 : 0;
  }

  showHud(v) { $('hud').classList.toggle('hidden', !v); }
}
