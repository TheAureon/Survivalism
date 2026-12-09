// Item definitions, recipes and the inventory.

export const ITEMS = {
  wood: { name: 'Wood', icon: '🪵', desc: 'Logs and branches.' },
  stone: { name: 'Stone', icon: '🪨', desc: 'Rough stone.' },
  fiber: { name: 'Plant Fiber', icon: '🌿', desc: 'Tough fibres from bushes.' },
  hide: { name: 'Animal Hide', icon: '🟫', desc: 'Raw hide from animals.' },
  berries: { name: 'Berries', icon: '🫐', desc: 'Eat: +12 food, +4 water.', food: 12, water: 4, held: true },
  raw_meat: { name: 'Raw Meat', icon: '🥩', desc: 'Eat raw (risky) or cook at a campfire.', food: 10, health: -8, held: true },
  cooked_meat: { name: 'Cooked Meat', icon: '🍖', desc: 'Eat: +35 food, +5 health.', food: 35, health: 5, held: true },
  bandage: { name: 'Bandage', icon: '🩹', desc: 'Use: +30 health.', health: 30, held: true },
  axe: { name: 'Stone Axe', icon: '🪓', desc: 'Chops trees much faster. Decent weapon.', tool: true, held: true },
  pickaxe: { name: 'Stone Pickaxe', icon: '⛏️', desc: 'Mines rock much faster.', tool: true, held: true },
  spear: { name: 'Spear', icon: '🔱', desc: 'Long reach, heavy damage. Best for hunting.', tool: true, held: true },
  torch: { name: 'Torch', icon: '🔥', desc: 'Lights your way at night.', tool: true, held: true },
  campfire: { name: 'Campfire', icon: '🏕️', desc: 'Place it: warmth, light, cooking. Wolves avoid fire.', placeable: true, held: true },
  fur_coat: { name: 'Fur Coat', icon: '🧥', desc: 'Worn automatically. Keeps you warm at night.', wearable: true },
};

export const RECIPES = [
  { out: 'axe', count: 1, cost: { wood: 3, stone: 2, fiber: 1 } },
  { out: 'pickaxe', count: 1, cost: { wood: 3, stone: 3, fiber: 1 } },
  { out: 'spear', count: 1, cost: { wood: 4, stone: 1, fiber: 2 } },
  { out: 'torch', count: 1, cost: { wood: 1, fiber: 2 } },
  { out: 'campfire', count: 1, cost: { wood: 5, stone: 4 } },
  { out: 'bandage', count: 1, cost: { fiber: 3 } },
  { out: 'fur_coat', count: 1, cost: { hide: 4, fiber: 3 } },
];

// Damage / harvest power by held item: [treeDamage, rockDamage, creatureDamage, reach]
export const TOOL_STATS = {
  none: [1, 0.5, 8, 2.2],
  axe: [3, 1, 18, 2.5],
  pickaxe: [1, 3, 15, 2.5],
  spear: [0.5, 0.5, 34, 3.4],
  torch: [0.5, 0.2, 10, 2.3],
};

export const HOTBAR_SIZE = 8;

export class Inventory {
  constructor() {
    this.counts = {};
    this.hotbar = new Array(HOTBAR_SIZE).fill(null);
    this.selected = 0;
    this.onChange = null;
  }

  count(id) { return this.counts[id] || 0; }

  add(id, n = 1) {
    this.counts[id] = this.count(id) + n;
    if (ITEMS[id].held && !this.hotbar.includes(id)) {
      const free = this.hotbar.indexOf(null);
      if (free >= 0) this.hotbar[free] = id;
    }
    this.onChange?.();
  }

  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    this.counts[id] -= n;
    if (this.counts[id] <= 0) {
      delete this.counts[id];
      const i = this.hotbar.indexOf(id);
      if (i >= 0) this.hotbar[i] = null;
    }
    this.onChange?.();
    return true;
  }

  canCraft(r) { return Object.entries(r.cost).every(([id, n]) => this.count(id) >= n); }

  craft(r) {
    if (!this.canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.cost)) this.remove(id, n);
    this.add(r.out, r.count);
    return true;
  }

  get selectedItem() { return this.hotbar[this.selected]; }

  clear() {
    this.counts = {};
    this.hotbar.fill(null);
    this.onChange?.();
  }
}
