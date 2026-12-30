// The survivor's chronicle: records that outlive any one life, feats
// (milestones), and three small tasks set each dawn with a daily streak.
// Records and feats live in their own local storage key, so they survive
// death, "New game" and the save being erased. Feats also unlock
// keepsakes: things every new life starts with, so a death still moves
// you forward. The current life's tally,
// today's tasks and the streak go into the save game.
import { mulberry32 } from './noise.js';

const KEY = 'landfall-records';

export const FEATS = [
  { id: 'night1', name: 'First Light', desc: 'Survive your first night.' },
  { id: 'nights3', name: 'Castaway', desc: 'Survive 3 nights in one life.' },
  { id: 'nights7', name: 'Islander', desc: 'Survive 7 nights in one life.' },
  { id: 'nights14', name: 'Part of the Island', desc: 'Survive 14 nights in one life.' },
  { id: 'flake', name: 'Stone Age', desc: 'Knap a sharp flake.' },
  { id: 'knife', name: 'Keen Edge', desc: 'Craft a stone knife.' },
  { id: 'axe', name: 'Timber!', desc: 'Craft a stone axe.' },
  { id: 'fell1', name: 'Woodcutter', desc: 'Fell a tree.' },
  { id: 'fell25', name: 'Clear-cutter', desc: 'Fell 25 trees (all lives).' },
  { id: 'firering', name: 'Hearth', desc: 'Build a fire ring.' },
  { id: 'firestarter', name: 'Firestarter', desc: 'Light a fire with a bow drill.' },
  { id: 'shelter', name: 'Roof Over Your Head', desc: 'Build a lean-to.' },
  { id: 'cook', name: 'Hot Meal', desc: 'Cook meat over a fire.' },
  { id: 'boil', name: 'Clean Water', desc: 'Boil water.' },
  { id: 'deer', name: 'Hunter', desc: 'Kill a deer.' },
  { id: 'fish', name: 'Quick Hands', desc: 'Spear a fish.' },
  { id: 'rabbit', name: 'Snap Shot', desc: 'Kill a rabbit.' },
  { id: 'islands', name: 'Island Hopper', desc: 'Set foot on every outer island.' },
  { id: 'cartographer', name: 'Cartographer', desc: 'Explore most of the main island.' },
  { id: 'wolf', name: 'Wolfbane', desc: 'Kill a wolf.' },
  { id: 'boar', name: 'Tusker', desc: 'Kill a wild boar.' },
  { id: 'longshot', name: 'Bullseye', desc: 'Kill an animal with an arrow from over 30 m.' },
  { id: 'trapper', name: 'Trapper', desc: 'Catch a rabbit in a snare.' },
  { id: 'jerky', name: 'Provisions', desc: 'Dry meat or fish on a rack.' },
  { id: 'head', name: 'Clean Kill', desc: 'Kill an animal with a blow to the head.' },
  { id: 'thrown', name: 'Long Shot', desc: 'Kill an animal with a thrown weapon.' },
  { id: 'impale', name: 'Hold the Line', desc: 'Let a wolf run onto your braced spear.' },
  { id: 'block10', name: 'Iron Guard', desc: 'Block 10 bites (all lives).' },
  { id: 'thread', name: 'By a Thread', desc: 'Recover after falling below 10 health.' },
  { id: 'pack', name: 'Pack Mule', desc: 'Craft a pack.' },
  { id: 'coat', name: 'Dressed for Winter', desc: 'Craft the fur coat.' },
  { id: 'drift1', name: 'Beachcomber', desc: 'Search flotsam washed up at dawn.' },
  { id: 'drift10', name: 'Tide Reader', desc: 'Search 10 bundles of flotsam (all lives).' },
  { id: 'treasure', name: 'Sealed Tin', desc: 'Find a ship\'s tin in the flotsam.' },
  { id: 'streak3', name: 'Routine', desc: 'Finish every task 3 days running.' },
  { id: 'pages', name: 'Marlow\'s Story', desc: 'Find every journal page.' },
  { id: 'rescued', name: 'Landfall', desc: 'Be rescued.' },
  { id: 'ruins', name: 'Scavenger', desc: 'Search every ruin on the main island.' },
  { id: 'cabin', name: 'Homesteader', desc: 'Build a log cabin.' },
  { id: 'iron', name: 'Smith', desc: 'Forge an iron tool at a workbench.' },
  { id: 'wolfpack', name: 'Pack Breaker', desc: 'Kill every wolf of a hunting pack.' },
  { id: 'signal', name: 'Ahoy', desc: 'Signal a passing ship with a fire on the shore.' },
  { id: 'voyage', name: 'Home by Sea', desc: 'Finish Pell\'s boat and sail it home.' },
];

// How far along an unfinished feat is: [have, need]
const PROGRESS = {
  nights3: (c) => [c.life.nights, 3],
  nights7: (c) => [c.life.nights, 7],
  nights14: (c) => [c.life.nights, 14],
  fell25: (c) => [c.records.totalFelled, 25],
  block10: (c) => [c.records.blocks, 10],
  drift10: (c) => [c.records.drifts, 10],
  streak3: (c) => [c.streak, 3],
};

// Unlocked by the number of feats earned; each new life starts with them
export const KEEPSAKES = [
  { feats: 3, items: [['flake', 1]], text: 'a sharp flake' },
  { feats: 6, items: [['cordage', 3]], text: '3 cordage' },
  { feats: 10, items: [['bow_drill', 1]], text: 'a bow drill' },
  { feats: 14, items: [['waterskin', 1]], text: 'a waterskin' },
  { feats: 18, items: [['knife', 1]], text: 'a stone knife' },
  { feats: 23, items: [['bandage', 2], ['jerky', 2]], text: '2 bandages and 2 jerky' },
  { feats: 29, items: [['axe', 1]], text: 'a stone axe' },
];

// Daily tasks. `ev` is the event that counts, `of` narrows it.
const TASKS = [
  { id: 'wood', text: 'Gather {n} branches', ev: 'gain', of: 'wood', n: [6, 10] },
  { id: 'fiber', text: 'Gather {n} fibre', ev: 'gain', of: 'fiber', n: [10, 18] },
  { id: 'stone', text: 'Gather {n} stones', ev: 'gain', of: 'stone', n: [4, 7] },
  { id: 'berries', text: 'Pick {n} berries', ev: 'gain', of: 'berries', n: [8, 14] },
  { id: 'craft', text: 'Craft {n} things', ev: 'craft', n: [2, 4] },
  { id: 'fell', text: 'Fell {n} trees', ev: 'fell', n: [1, 3], needs: 'axe' },
  { id: 'hunt', text: 'Kill {n} animal', ev: 'kill', n: [1, 1], needs: 'blade' },
  { id: 'cook', text: 'Cook {n} meat', ev: 'gain', of: 'cooked_meat', n: [1, 2], needs: 'fire' },
  { id: 'boil', text: 'Boil water', ev: 'boil', n: [1, 1], needs: 'fire' },
  { id: 'fuel', text: 'Feed a fire {n} times', ev: 'fuel', n: [3, 5], needs: 'fire' },
  { id: 'explore', text: 'Walk {n} m', ev: 'walk', n: [400, 700] },
  { id: 'drift', text: 'Search the flotsam on the shore', ev: 'drift', n: [1, 1], needs: 'flotsam' },
];

const blankRecords = () => ({
  bestNights: 0, bestKills: 0, lives: 0, rescues: 0, fastestRescue: 0,
  totalKills: 0, totalNights: 0, totalFelled: 0, blocks: 0, bestStreak: 0, drifts: 0, feats: {},
});
const blankLife = () => ({ nights: 0, kills: 0, felled: 0, crafted: 0, walked: 0, recordNights: false, recordKills: false, lowest: 100 });

export class Chronicle {
  constructor() {
    this.records = { ...blankRecords(), ...this.load() };
    this.life = blankLife();
    this.tasks = null;   // { dawn, list: [{ id, text, ev, of, n, have, done }], all }
    this.streak = 0;
    this.dawn = null;    // last dawn index seen
    // Hooks set by the game
    this.onFeat = () => {};
    this.onTask = () => {};
    this.onAllTasks = () => {};
    this.onRecord = () => {};
    this.onKeepsake = () => {};
    this.has = () => true; // has('axe'|'blade'|'fire') — what tasks make sense yet
  }

  load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }

  persist() {
    try { localStorage.setItem(KEY, JSON.stringify(this.records)); } catch { /* storage unavailable */ }
  }

  get featCount() { return Object.keys(this.records.feats).length; }

  feat(id) {
    if (this.records.feats[id]) return;
    const f = FEATS.find((x) => x.id === id);
    if (!f) return;
    this.records.feats[id] = Date.now();
    this.persist();
    this.onFeat(f, this.featCount, FEATS.length);
    const k = KEEPSAKES.find((x) => x.feats === this.featCount);
    if (k) this.onKeepsake(k, this.nextKeepsake());
  }

  // [have, need] for a feat that counts up, or null
  featProgress(id) {
    const f = PROGRESS[id];
    if (!f || this.records.feats[id]) return null;
    const [have, need] = f(this);
    return [Math.min(have || 0, need), need];
  }

  keepsakes() { return KEEPSAKES.filter((k) => this.featCount >= k.feats); }
  nextKeepsake() { return KEEPSAKES.find((k) => this.featCount < k.feats) || null; }

  keepsakeLine() {
    const have = this.keepsakes(), next = this.nextKeepsake();
    const parts = [];
    if (have.length) parts.push(`Each life starts with ${have.map((k) => k.text).join(', ')}`);
    if (next) { const n = next.feats - this.featCount; parts.push(`${n} more feat${n === 1 ? '' : 's'} to keep ${next.text}`); }
    return parts.join('  ·  ');
  }

  // Everything the game reports goes through here
  event(ev, of = null, n = 1, extra = {}) {
    const L = this.life, R = this.records;
    if (ev === 'kill') {
      L.kills++; R.totalKills++;
      this.feat(of);
      if (extra.head) this.feat('head');
      if (extra.thrown) this.feat('thrown');
      if (L.kills > R.bestKills) {
        R.bestKills = L.kills;
        if (!L.recordKills && R.lives > 0) { L.recordKills = true; this.onRecord('kills', L.kills); }
      }
    } else if (ev === 'fell') {
      L.felled++; R.totalFelled++;
      this.feat('fell1');
      if (R.totalFelled >= 25) this.feat('fell25');
    } else if (ev === 'craft') {
      L.crafted++;
      if (of === 'flake') this.feat('flake');
      if (of === 'knife') this.feat('knife');
      if (of === 'axe') this.feat('axe');
      if (of === 'woven_pack' || of === 'hide_pack') this.feat('pack');
      if (of === 'fur_coat') this.feat('coat');
    } else if (ev === 'build') { if (of === 'campfire') this.feat('firering'); else if (of === 'shelter') this.feat('shelter'); }
    else if (ev === 'ignite') this.feat('firestarter');
    else if (ev === 'boil') this.feat('boil');
    else if (ev === 'gain' && of === 'cooked_meat') this.feat('cook');
    else if (ev === 'gain' && (of === 'jerky' || of === 'dried_fish')) this.feat('jerky');
    else if (ev === 'block') { R.blocks++; if (R.blocks >= 10) this.feat('block10'); }
    else if (ev === 'impale') this.feat('impale');
    else if (ev === 'walk') L.walked += n;
    else if (ev === 'page' && extra.all) this.feat('pages');
    else if (ev === 'drift') {
      R.drifts = (R.drifts || 0) + 1;
      this.feat('drift1');
      if (R.drifts >= 10) this.feat('drift10');
      if (of === 'treasure') this.feat('treasure');
    }
    this.progress(ev, of, n);
    if (ev !== 'walk') this.persist();
  }

  // Health tracking for "By a thread"
  health(h) {
    const L = this.life;
    L.lowest = Math.min(L.lowest, h);
    if (L.lowest < 10 && h > 35) { L.lowest = 100; this.feat('thread'); return true; }
    return false;
  }

  progress(ev, of, n) {
    if (!this.tasks) return;
    for (const t of this.tasks.list) {
      if (t.done || t.ev !== ev || (t.of && t.of !== of)) continue;
      t.have = Math.min(t.n, t.have + n);
      if (t.have >= t.n) {
        t.done = true;
        this.onTask(t);
        if (this.tasks.list.every((x) => x.done) && !this.tasks.all) {
          this.tasks.all = true;
          this.streak++;
          if (this.streak > this.records.bestStreak) { this.records.bestStreak = this.streak; this.persist(); }
          if (this.streak >= 3) this.feat('streak3');
          this.onAllTasks(this.streak);
        }
      }
    }
  }

  newTasks(dawn) {
    if (this.tasks && !this.tasks.all && this.tasks.dawn !== dawn) this.streak = 0;
    let h = Math.imul((dawn + 1000) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(this.records.lives + 7, 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f) >>> 0;
    const rand = mulberry32(h);
    const pool = TASKS.filter((t) => !t.needs || this.has(t.needs));
    const list = [];
    while (list.length < 3 && pool.length) {
      const t = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      const n = t.n[0] + Math.round(rand() * (t.n[1] - t.n[0]));
      const step = t.ev === 'walk' ? 50 : 1;
      const nn = Math.round(n / step) * step;
      list.push({ id: t.id, text: t.text.replace('{n}', nn), ev: t.ev, of: t.of || null, n: nn, have: 0, done: false });
    }
    this.tasks = { dawn, list, all: false };
  }

  // Called every frame with the hour count; returns true at a new dawn
  // `atDawn` runs before the new tasks are set (the tide comes in first)
  tick(totalHours, atDawn = null) {
    const dawn = Math.floor((totalHours - 6) / 24);
    if (this.dawn == null) {
      this.dawn = dawn;
      if (!this.tasks) this.newTasks(dawn);
      return false;
    }
    if (dawn <= this.dawn) return false;
    this.dawn = dawn;
    const L = this.life, R = this.records;
    L.nights++; R.totalNights++;
    this.feat('night1');
    if (L.nights >= 3) this.feat('nights3');
    if (L.nights >= 7) this.feat('nights7');
    if (L.nights >= 14) this.feat('nights14');
    let record = false;
    if (L.nights > R.bestNights) {
      R.bestNights = L.nights;
      // Every night of a first life is a "record": only announce it from the second life on
      if (R.lives > 0 && !L.recordNights) { record = true; L.recordNights = true; }
    }
    this.persist();
    const drift = atDawn?.() || null;
    this.newTasks(dawn);
    return { nights: L.nights, best: R.bestNights, record, streak: this.streak, drift };
  }

  // A life ends: returns a summary for the death screen
  endLife() {
    const R = this.records, L = this.life;
    R.lives++;
    this.persist();
    const s = { ...L, best: R.bestNights, bestKills: R.bestKills, lives: R.lives };
    this.life = blankLife();
    this.streak = 0;
    return s;
  }

  rescued(days) {
    const R = this.records;
    R.rescues++;
    if (!R.fastestRescue || days < R.fastestRescue) R.fastestRescue = days;
    this.feat('rescued');
    this.persist();
  }

  serialize() {
    return { life: { ...this.life }, tasks: this.tasks && { ...this.tasks, list: this.tasks.list.map((t) => ({ ...t })) }, streak: this.streak, dawn: this.dawn };
  }

  restore(d) {
    if (!d) return;
    this.life = { ...blankLife(), ...d.life };
    this.tasks = d.tasks || null;
    this.streak = d.streak || 0;
    this.dawn = d.dawn ?? null;
  }

  summary() {
    const R = this.records;
    const parts = [];
    if (R.bestNights) parts.push(`Best: ${R.bestNights} night${R.bestNights === 1 ? '' : 's'}`);
    parts.push(`Feats ${this.featCount}/${FEATS.length}`);
    if (R.bestStreak) parts.push(`Best streak ${R.bestStreak}`);
    if (R.rescues) parts.push(`Rescued ${R.rescues}×`);
    const next = this.nextKeepsake();
    if (next) parts.push(`Next keepsake in ${next.feats - this.featCount}`);
    return parts.join('  /  ');
  }
}
