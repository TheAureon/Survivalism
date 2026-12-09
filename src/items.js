// Item definitions, recipes and the inventory (weight, spoilage, durability).

// weight in kg. spoil: game hours until it goes off (spoilsTo: what it becomes,
// null = rots away). durability: uses before the item breaks.
export const ITEMS = {
  wood: { name: 'Wood', icon: '🪵', weight: 1.5, desc: 'Logs and branches. Fuel and building material.' },
  stone: { name: 'Stone', icon: '🪨', weight: 2, desc: 'Rough stone for tools and fire rings.' },
  fiber: { name: 'Plant Fibre', icon: '🌿', weight: 0.1, desc: 'Cordage and tinder.' },
  hide: { name: 'Animal Hide', icon: '🟫', weight: 1, desc: 'Raw hide.' },
  berries: { name: 'Berries', icon: '🫐', weight: 0.05, food: 4, water: 2, spoil: 48, spoilsTo: null, held: true, desc: 'A small snack. Rots in ~2 days.' },
  raw_meat: { name: 'Raw Meat', icon: '🥩', weight: 0.5, food: 12, spoil: 20, spoilsTo: 'spoiled_meat', poison: 0.6, held: true, desc: 'Cook it! Eating it raw will likely make you ill. Spoils in under a day.' },
  cooked_meat: { name: 'Cooked Meat', icon: '🍖', weight: 0.4, food: 30, spoil: 72, spoilsTo: 'spoiled_meat', held: true, desc: 'Filling and safe. Keeps for ~3 days.' },
  burnt_meat: { name: 'Charred Meat', icon: '🥓', weight: 0.3, food: 10, spoil: 96, spoilsTo: null, held: true, desc: 'Left on the fire too long. Barely edible.' },
  spoiled_meat: { name: 'Spoiled Meat', icon: '🦴', weight: 0.5, food: 8, poison: 1, held: true, desc: 'Rotten. Eating this will make you sick.' },
  water_dirty: { name: 'Untreated Water', icon: '🫗', weight: 0.5, water: 25, sickness: 0.2, held: true, desc: 'Lake water in a waterskin. Boil it at a fire to make it safe.' },
  water_clean: { name: 'Boiled Water', icon: '💧', weight: 0.5, water: 25, held: true, desc: 'Safe drinking water.' },
  bandage: { name: 'Bandage', icon: '🩹', weight: 0.05, held: true, treats: 'bleeding', desc: 'Stops bleeding and dresses wounds.' },
  splint: { name: 'Splint', icon: '🦯', weight: 0.5, held: true, treats: 'sprain', desc: 'Supports a sprained ankle so it heals much faster.' },
  axe: { name: 'Stone Axe', icon: '🪓', weight: 1.5, tool: true, held: true, durability: 90, desc: 'Fells trees. Needed to skin animals.' },
  pickaxe: { name: 'Stone Pickaxe', icon: '⛏️', weight: 2, tool: true, held: true, durability: 90, desc: 'Breaks rock into usable stone.' },
  spear: { name: 'Spear', icon: '🔱', weight: 1.5, tool: true, held: true, durability: 40, desc: 'Long reach, heavy damage. Can skin animals.' },
  torch: { name: 'Torch', icon: '🔥', weight: 0.5, tool: true, held: true, durability: 240, burns: true, desc: 'Light and a little warmth. Burns ~4 hours while held.' },
  campfire: { name: 'Campfire Kit', icon: '🏕️', weight: 6, placeable: true, held: true, desc: 'Place to make a fire ring (2h of fuel). Add wood to keep it going.' },
  shelter: { name: 'Lean-to Kit', icon: '⛺', weight: 8, placeable: true, held: true, desc: 'Place a lean-to: keeps rain off, blocks wind, good sleep.' },
  bedroll: { name: 'Bedroll', icon: '🛏️', weight: 2.5, held: true, desc: 'Sleep anywhere in relative comfort.' },
  waterskin: { name: 'Waterskin', icon: '👝', weight: 0.3, desc: 'Lets you carry 3 portions of water. Fill at the shore.' },
  fur_coat: { name: 'Fur Coat', icon: '🧥', weight: 2.5, wearable: true, desc: 'Worn automatically. Much warmer, especially at night.' },
};

export const RECIPES = [
  { out: 'axe', count: 1, cost: { wood: 3, stone: 2, fiber: 2 } },
  { out: 'pickaxe', count: 1, cost: { wood: 3, stone: 3, fiber: 2 } },
  { out: 'spear', count: 1, cost: { wood: 3, stone: 1, fiber: 2 } },
  { out: 'torch', count: 1, cost: { wood: 1, fiber: 2 } },
  { out: 'campfire', count: 1, cost: { wood: 4, stone: 5, fiber: 1 } },
  { out: 'shelter', count: 1, cost: { wood: 10, fiber: 8 } },
  { out: 'bandage', count: 1, cost: { fiber: 3 } },
  { out: 'splint', count: 1, cost: { wood: 2, fiber: 3 } },
  { out: 'waterskin', count: 1, cost: { hide: 1, fiber: 2 } },
  { out: 'bedroll', count: 1, cost: { hide: 3, fiber: 4 } },
  { out: 'fur_coat', count: 1, cost: { hide: 4, fiber: 4 } },
];

// [treeDamage, rockDamage, creatureDamage, reach]
export const TOOL_STATS = {
  none: [0, 0, 6, 2.2],
  axe: [1, 0.3, 18, 2.5],
  pickaxe: [0.3, 1, 15, 2.5],
  spear: [0.2, 0.2, 34, 3.4],
  torch: [0, 0, 8, 2.3],
};

export const HOTBAR_SIZE = 8;
export const CARRY_LIMIT = 25;
export const WATERSKIN_CAPACITY = 3;

export class Inventory {
  constructor() {
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.selected = 0;
    this.onChange = null;
    this.now = 0; // game hours, kept in sync by the game
    this.clear(true);
  }

  count(id) { return this.counts[id] || 0; }

  add(id, n = 1) {
    this.counts[id] = this.count(id) + n;
    const def = ITEMS[id];
    if (def.spoil) {
      const list = (this.ages[id] ||= []);
      for (let i = 0; i < n; i++) list.push(this.now);
    }
    if (def.durability && this.dur[id] === undefined) this.dur[id] = def.durability;
    if (def.held && !this.hotbar.includes(id)) {
      const free = this.hotbar.indexOf(null);
      if (free >= 0) this.hotbar[free] = id;
    }
    this.onChange?.();
  }

  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    this.counts[id] -= n;
    if (this.ages[id]) this.ages[id].splice(0, n); // oldest first
    if (this.counts[id] <= 0) {
      delete this.counts[id];
      delete this.ages[id];
      delete this.dur[id];
      const i = this.hotbar.indexOf(id);
      if (i >= 0) this.hotbar[i] = null;
    }
    this.onChange?.();
    return true;
  }

  // Wear a tool; returns true if one broke.
  wear(id, amount = 1) {
    if (!ITEMS[id]?.durability || !this.count(id)) return false;
    this.dur[id] -= amount;
    if (this.dur[id] > 0) return false;
    this.remove(id, 1);
    if (this.count(id)) this.dur[id] = ITEMS[id].durability;
    return true;
  }

  durabilityFraction(id) {
    const d = ITEMS[id]?.durability;
    return d && this.count(id) ? Math.max(0, this.dur[id] / d) : null;
  }

  // 0..1 freshness of the oldest unit
  freshness(id) {
    const def = ITEMS[id];
    const list = this.ages[id];
    if (!def.spoil || !list?.length) return null;
    return Math.max(0, 1 - (this.now - list[0]) / def.spoil);
  }

  // Convert spoiled food. Returns a list of messages.
  tick(now) {
    this.now = now;
    const msgs = [];
    for (const id of Object.keys(this.ages)) {
      const def = ITEMS[id];
      const list = this.ages[id];
      let n = 0;
      while (list.length && now - list[0] >= def.spoil) { list.shift(); n++; }
      if (!n) continue;
      this.counts[id] -= n;
      if (this.counts[id] <= 0) {
        delete this.counts[id]; delete this.ages[id];
        const i = this.hotbar.indexOf(id);
        if (i >= 0) this.hotbar[i] = null;
      }
      if (def.spoilsTo) { this.add(def.spoilsTo, n); msgs.push(`${n} ${def.name} spoiled`); }
      else msgs.push(`${n} ${def.name} rotted away`);
      this.onChange?.();
    }
    return msgs;
  }

  get weight() {
    let w = 0;
    for (const [id, n] of Object.entries(this.counts)) w += (ITEMS[id].weight || 0) * n;
    return w;
  }

  get waterCapacity() { return this.count('waterskin') * WATERSKIN_CAPACITY; }
  get waterCarried() { return this.count('water_dirty') + this.count('water_clean'); }

  canCraft(r) { return Object.entries(r.cost).every(([id, n]) => this.count(id) >= n); }

  craft(r) {
    if (!this.canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.cost)) this.remove(id, n);
    this.add(r.out, r.count);
    return true;
  }

  get selectedItem() { return this.hotbar[this.selected]; }

  clear(silent = false) {
    this.counts = {};
    this.ages = {};
    this.dur = {};
    this.hotbar.fill(null);
    if (!silent) this.onChange?.();
  }
}
