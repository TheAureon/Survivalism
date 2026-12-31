// The tutorial: a lesson card with key caps that ticks itself off when you
// do the thing, a marker over where to go next, and the right recipe lit up
// in the crafting list. It walks alongside the "First steps" goals and can
// be switched off from the menu.
import * as THREE from 'three';
import { TOUCH, keyText } from './touch.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const caps = (s) => esc(keyText(s)).replace(/\[([^\[\]]{1,14})\]/g, '<kbd>$1</kbd>');
const _v = new THREE.Vector3();

export class Tutorial {
  constructor(game) {
    this.g = game;
    this.enabled = true;
    try { this.enabled = localStorage.getItem('landfall-tutorial') !== 'off'; } catch { /* storage unavailable */ }
    this.step = 0;           // intro lessons before the goals take over
    this.look = 0;           // radians turned
    this.walked = 0;
    this.lastYaw = null;
    this.lastPos = null;
    this.finishT = 0;        // the closing card, after the last goal
    this.card = document.getElementById('tutorial');
    this.marker = document.getElementById('tut-marker');
    this.key = '';
  }

  setEnabled(on) {
    this.enabled = on;
    try { localStorage.setItem('landfall-tutorial', on ? 'on' : 'off'); } catch { /* storage unavailable */ }
    if (!on) this.hide();
  }

  // A loaded game has already been through the opening lessons
  skipIntro() { this.step = 2; if (!this.g.goals.current) this.finishT = -1; }

  hide() {
    this.card.classList.add('gone');
    this.marker.classList.add('gone');
    this.g.ui.tutRecipe = null;
    this.key = '';
  }

  nearest(list, p, test = () => true) {
    let best = null, bd = Infinity;
    for (const o of list) {
      if (!test(o)) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  vegNear(kind, r = 60) {
    const p = this.g.player.pos;
    return this.nearest(this.g.veg.query(p.x, p.z, r), p, (o) => o.alive && (typeof kind === 'string' ? o.kind === kind : kind(o)));
  }

  quickKey(id) {
    const inv = this.g.inv;
    const i = inv.quick.findIndex((u) => inv.findByUid(u)?.id === id);
    return i >= 0 ? `[${i + 1}]` : null;
  }

  // What to show now: { text, sub, at (world point), recipe }
  lesson() {
    const g = this.g, P = g.player, inv = g.inv;
    if (this.step === 0) return { text: TOUCH ? 'Drag anywhere on the right to look around' : 'Move the mouse to look around', sub: 'The wreck is behind you, the island ahead.' };
    if (this.step === 1) return { text: TOUCH ? 'Use the stick on the left to walk' : 'Walk with [W] [A] [S] [D]', sub: TOUCH ? '' : 'Hold [Shift] to run. [Space] jumps.' };
    const goal = g.goals.current;
    if (!goal) return null;
    const bag = TOUCH ? '[Bag]' : '[Tab]';
    switch (goal.id) {
      case 'wood': {
        const p = P.pos;
        const drift = this.nearest((g.lore.driftwood || []), p, (d) => !d.taken);
        const stick = this.vegNear('stick');
        const t = drift && (!stick || Math.hypot(drift.x - p.x, drift.z - p.z) < Math.hypot(stick.x - p.x, stick.z - p.z) + 15) ? drift : stick;
        return { text: 'Walk up to driftwood or a fallen stick and press [E]', sub: 'Things you can pick up glint as you get close.', at: t && { x: t.x, y: (t.y ?? g.terrain.heightAt(t.x, t.z)), z: t.z } };
      }
      case 'stone': return { text: 'Walk over loose stones to pick them up', sub: 'They lie in small bare patches of grass.', at: this.vegNear('stone') };
      case 'fiber': return { text: 'Face a bush and press [LMB] to pull fibre', sub: 'Each pull gives a little. Keep going.', at: this.vegNear('bush'), lift: 0.9 };
      case 'flake':
        return g.ui.inventoryOpen
          ? { text: 'Press Craft on Sharp Flake', sub: 'It is lit up in the list on the right. A stone can shatter: try again if it does.', recipe: 'flake' }
          : { text: `Open your bag with ${bag} to craft`, sub: 'Knock a sharp flake off a stone: your first blade.', recipe: 'flake' };
      case 'cordage': {
        const c = g.lore.crate;
        if (c && !c.looted) return { text: 'Search the crate on the beach with [E]', sub: 'There is good rope in it.', at: { x: c.x, y: c.y + 0.5, z: c.z } };
        return g.ui.inventoryOpen ? { text: 'Press Craft on Cordage', sub: 'Three fibres twist into a cord.', recipe: 'cordage' } : { text: `Open your bag with ${bag} and craft Cordage`, recipe: 'cordage' };
      }
      case 'axe':
        return g.ui.inventoryOpen
          ? { text: 'Press Craft on Stone Axe', sub: 'Stone, a branch and cord, shaped with your flake.', recipe: 'axe' }
          : { text: `Open your bag with ${bag} and make a Stone Axe`, sub: 'Missing something? The recipe shows it in red.', recipe: 'axe' };
      case 'tree': {
        const tree = this.vegNear((o) => o.kind === 'pine' || o.kind === 'oak' || o.kind === 'birch', 80);
        if (inv.handsId !== 'axe' && !String(inv.handsId).endsWith('axe')) {
          const k = this.quickKey('axe') || this.quickKey('iron_axe');
          return { text: k ? `Take the axe in hand with ${k}` : `Put the axe in your hands from your bag ${bag}`, sub: 'Number keys pick up what is in your quick slots.', at: tree, lift: 2.5 };
        }
        return { text: 'Hold [LMB] to wind up, release to chop', sub: 'A full swing bites deepest. Keep at it until the tree falls.', at: tree, lift: 2.5 };
      }
      case 'ring': {
        const site = g.sites.find((s) => s.kind === 'campfire');
        if (g.placing) return { text: 'Look at open ground and press [LMB] to place the fire ring', sub: '[RMB] cancels. Red means the spot will not do.' };
        if (site) return { text: 'Bring stones, wood and fibre to the site and press [E]', sub: 'The ring builds once everything is there.', at: site };
        return g.ui.inventoryOpen
          ? { text: 'Press Build on Fire Ring', sub: 'You then choose where it goes.', recipe: 'campfire' }
          : { text: `Open your bag with ${bag} and build a Fire Ring`, sub: 'Pick a spot near the beach, out of the water.', recipe: 'campfire' };
      }
      case 'fire': {
        const ring = this.nearest(g.campfires, P.pos, (f) => !f.lit && !f.beacon);
        if (!inv.count('bow_drill') && inv.handsId !== 'torch') {
          return g.ui.inventoryOpen ? { text: 'Press Craft on Bow Drill', sub: 'Two branches and a cord.', recipe: 'bow_drill' } : { text: `Make a Bow Drill in your bag ${bag}`, sub: 'It turns a spindle fast enough to make an ember.', recipe: 'bow_drill' };
        }
        return { text: 'Face the fire ring and press [F] to light it', sub: 'Keep some fibre for tinder. Wind and rain make it harder.', at: ring, lift: 0.6 };
      }
      case 'camp': return { text: 'Follow the gold marker on the compass inland', sub: 'Someone camped here before you. [J] opens the journal.', at: g.lore.camp, lift: 2 };
      default: return { text: goal.text, sub: goal.tip };
    }
  }

  update(dt) {
    const g = this.g;
    const live = this.enabled && g.started && g.running && !g.waking && !g.sleeping && g.stats.alive;
    if (!live) {
      this.card.classList.add('gone');
      this.marker.classList.add('gone');
      g.ui.tutRecipe = null;
      document.body.classList.remove('tut-on');
      return;
    }
    const P = g.player;
    // The opening lessons tick off as you do them
    if (this.step < 2) {
      if (this.lastYaw != null) this.look += Math.abs(P.yaw - this.lastYaw) + Math.abs(P.pitch - (this.lastPitch || 0));
      this.lastYaw = P.yaw; this.lastPitch = P.pitch;
      if (this.lastPos) this.walked += Math.hypot(P.pos.x - this.lastPos.x, P.pos.z - this.lastPos.z);
      this.lastPos = { x: P.pos.x, z: P.pos.z };
      if (this.step === 0 && this.look > 1.6) this.advance();
      else if (this.step === 1 && this.walked > 6) this.advance();
      // Someone who already knows the controls skips straight on
      if (this.step === 0 && this.walked > 6) { this.step = 1; this.advance(); }
    }
    let L = this.lesson();
    if (!L && !g.goals.current) {
      if (!this.finishT) this.finishT = 14;
      this.finishT -= dt;
      L = this.finishT > 0 ? { text: "That's the basics.", sub: TOUCH ? 'The journal and map buttons hold the rest. Good luck.' : '[J] journal, [M] map, [V] switch view, [Z] sleep. Good luck.' } : null;
    }
    document.body.classList.toggle('tut-on', !!L);
    if (!L) { this.hide(); return; }
    const key = L.text + '|' + (L.sub || '');
    if (key !== this.key) {
      this.key = key;
      this.card.innerHTML = `<div class="tut-text">${caps(L.text)}</div>${L.sub ? `<div class="tut-sub">${caps(L.sub)}</div>` : ''}`;
      this.card.classList.remove('gone', 'fresh');
      void this.card.offsetWidth;
      this.card.classList.add('fresh');
    }
    if (g.ui.tutRecipe !== (L.recipe || null)) { g.ui.tutRecipe = L.recipe || null; if (g.ui.inventoryOpen) g.ui.renderInventory(); }
    this.placeMarker(L.at, L.lift ?? 0.4);
  }

  advance() {
    this.step++;
    this.g.sound.task?.();
  }

  // The marker sits over the target, or at the screen's edge pointing to it
  placeMarker(at, lift) {
    const m = this.marker;
    if (!at || this.g.ui.inventoryOpen) { m.classList.add('gone'); return; }
    const cam = this.g.camera, P = this.g.player.pos;
    const y = (at.y ?? this.g.terrain.heightAt(at.x, at.z)) + lift;
    const dist = Math.hypot(at.x - P.x, at.z - P.z);
    if (dist < 1.8) { m.classList.add('gone'); return; }
    _v.set(at.x, y, at.z).project(cam);
    const behind = _v.z > 1;
    let sx = _v.x, sy = _v.y;
    if (behind) { sx = -sx; sy = -sy; }
    const off = behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.85;
    if (off) {
      const k = Math.max(Math.abs(sx) / 0.92, Math.abs(sy) / 0.85, 1e-3);
      sx /= k; sy /= k;
      if (behind && Math.abs(sy) < 0.6 && Math.abs(sx) < 0.9) { sx = Math.sign(sx || 1) * 0.92; }
    }
    m.classList.remove('gone');
    m.classList.toggle('edge', off);
    m.style.left = `${((sx + 1) / 2) * 100}%`;
    m.style.top = `${((1 - sy) / 2) * 100}%`;
    m.querySelector('span').textContent = `${Math.round(dist)} m`;
  }
}
