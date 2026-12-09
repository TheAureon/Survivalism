// DOM-based HUD, inventory/crafting panel and menus.
import { ITEMS, RECIPES, HOTBAR_SIZE, CARRY_LIMIT } from './items.js';

const $ = (id) => document.getElementById(id);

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
      let extra = '';
      const dur = id ? inv.durabilityFraction(id) : null;
      if (dur !== null) extra += `<div class="dur"><div style="width:${dur * 100}%;background:${dur < 0.25 ? '#e06040' : '#9ad06a'}"></div></div>`;
      const fresh = id ? inv.freshness(id) : null;
      if (fresh !== null) extra += `<div class="fresh" style="background:${fresh > 0.5 ? '#7c4' : fresh > 0.2 ? '#db4' : '#d54'}"></div>`;
      el.innerHTML = `<span class="n">${i + 1}</span>` + (id ? `${ITEMS[id].icon}<span class="c">${inv.count(id) > 1 ? inv.count(id) : ''}</span>${extra}` : '');
      el.title = id ? ITEMS[id].name : '';
    });
    if (!$('inventory').classList.contains('hidden')) this.renderInventory();
  }

  renderInventory() {
    const inv = this.inv;
    const items = Object.keys(inv.counts);
    const w = inv.weight;
    const wEl = $('weight');
    wEl.textContent = `${w.toFixed(1)} / ${CARRY_LIMIT} kg` + (inv.waterCapacity ? ` · water ${inv.waterCarried}/${inv.waterCapacity}` : '');
    wEl.classList.toggle('over', w > CARRY_LIMIT);
    $('inv-items').innerHTML = items.length
      ? items.map((id) => {
        const it = ITEMS[id];
        const meta = [];
        const f = inv.freshness(id);
        if (f !== null) meta.push(f > 0.5 ? 'fresh' : f > 0.2 ? 'going off' : 'nearly spoiled');
        const d = inv.durabilityFraction(id);
        if (d !== null) meta.push(`${Math.round(d * 100)}% condition`);
        meta.push(`${(it.weight * inv.count(id)).toFixed(1)} kg`);
        const usable = it.food || it.water || it.treats || id === 'bedroll';
        return `<div class="inv${it.held ? ' held' : ''}" data-id="${id}" title="${it.desc}">
          <div class="i">${it.icon}</div>${it.name}<br><b>${inv.count(id)}</b>
          <div class="meta">${meta.join(' · ')}</div>
          <div class="acts">${usable ? `<button data-use="${id}">${id === 'bedroll' ? 'Sleep' : it.treats ? 'Apply' : it.water && !it.food ? 'Drink' : 'Eat'}</button>` : ''}<button class="drop" data-drop="${id}">Drop</button></div></div>`;
      }).join('')
      : '<div style="color:#888;grid-column:1/-1">Empty. Gather resources from the world.</div>';
    for (const el of $('inv-items').querySelectorAll('.inv.held')) {
      el.onclick = (e) => {
        if (e.target.tagName === 'BUTTON') return;
        const id = el.dataset.id;
        const old = inv.hotbar.indexOf(id);
        if (old >= 0) inv.hotbar[old] = inv.hotbar[inv.selected];
        inv.hotbar[inv.selected] = id;
        inv.onChange?.();
      };
    }
    for (const b of $('inv-items').querySelectorAll('button[data-use]')) b.onclick = () => this.onUse?.(b.dataset.use);
    for (const b of $('inv-items').querySelectorAll('button[data-drop]')) b.onclick = () => this.onDrop?.(b.dataset.drop);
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

  update(dt, stats, env, yaw, underwater, weather) {
    for (const k of ['health', 'food', 'water', 'rest', 'stamina', 'warmth']) {
      const v = stats[k];
      this.bars[k].fill.style.width = `${v.toFixed(1)}%`;
      this.bars[k].el.classList.toggle('low', v < 20 && k !== 'stamina');
    }
    this.bars.stamina.el.querySelector('.cap').style.width = `${100 - stats.maxStamina}%`;
    $('body-temp').textContent = `${stats.bodyTemp.toFixed(1)}°C`;
    if (weather) {
      const amb = this.ambient ?? 0;
      $('weather').textContent = `${weather.icon} ${weather.name} · ${Math.round(amb)}°C · feels ${Math.round(stats.feelsLike)}°C`;
    }
    this._condT = (this._condT || 0) - dt;
    if (this._condT <= 0) {
      this._condT = 0.25;
      const html = stats.conditions.map((c) => `<div class="${c.bad ? 'bad' : ''}">${c.icon} ${c.label}</div>`).join('');
      if (html !== this._condHtml) { $('conditions').innerHTML = html; this._condHtml = html; }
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

  showSleep(show, clock, title = 'Sleeping…') {
    $('sleep').classList.toggle('hidden', !show);
    if (show) { $('sleep-time').textContent = clock; $('sleep-title').textContent = title; }
  }

  showHud(v) { $('hud').classList.toggle('hidden', !v); }
}
