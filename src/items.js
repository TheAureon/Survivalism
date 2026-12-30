// Item definitions, recipes and a spatial (grid-based) inventory.
//
// Every item in the world is an individual instance with its own condition,
// freshness, stack size and (for packs/coats) its own storage grid. Items
// occupy w×h cells and must physically fit in a container.

// size: [w, h] in grid cells. stack: max per stack. weight: kg per unit.
// spoil: game hours until it goes off (spoilsTo: what it becomes, null = rots away).
// durability: uses before it breaks. grid: storage it provides when equipped.
export const ITEMS = {
  wood: { name: 'Branches', size: [1, 2], stack: 3, weight: 1.5, desc: 'Firewood and building material.' },
  stone: { name: 'Stone', size: [1, 1], stack: 3, weight: 1.2, desc: 'Fist-sized stones for tools and fire rings.' },
  fiber: { name: 'Plant Fibre', size: [1, 1], stack: 15, weight: 0.05, desc: 'Cordage and tinder.' },
  hide: { name: 'Raw Hide', size: [2, 2], stack: 1, weight: 1.5, spoil: 36, spoilsTo: null, desc: 'A fresh, wet hide. Scrape and dry it by a fire to make leather before it rots (~1.5 days).' },
  compass: { name: 'Brass Compass', size: [1, 1], stack: 1, weight: 0.2, quest: true, desc: 'The Wren\'s boat compass, wrapped in oilskin. For Pell\'s boat.' },
  sea_chart: { name: 'Sea Chart', size: [1, 2], stack: 1, weight: 0.1, quest: true, desc: 'A chart of these waters with a course pencilled north-east to Port Arden. For Pell\'s boat.' },
  pitch: { name: 'Pot of Pitch', size: [1, 1], stack: 1, weight: 1.2, quest: true, desc: 'Pine pitch, boiled down and sealed in a clay pot. Pays the seams of a hull.' },
  sailcloth: { name: 'Sailcloth', size: [2, 2], stack: 1, weight: 2.5, quest: true, desc: 'A folded boat sail from the Wren, still sound.' },
  oars: { name: 'Pair of Oars', size: [1, 5], stack: 1, weight: 3.5, quest: true, desc: 'Two ash oars, lashed together.' },
  leather: { name: 'Cured Hide', size: [2, 2], stack: 2, weight: 0.9, desc: 'Scraped and dried hide. Used for packs, clothing and waterskins.' },
  cordage: { name: 'Cordage', size: [1, 1], stack: 10, weight: 0.03, desc: 'Plant fibre twisted into cord. Lashes tools and structures together.' },
  flake: { name: 'Sharp Flake', size: [1, 1], stack: 1, weight: 0.1, tool: true, blade: true, durability: 25, desc: 'A razor-edged stone flake knapped from a larger stone. Cuts, but dulls and breaks quickly.' },
  knife: { name: 'Stone Knife', size: [1, 2], stack: 1, weight: 0.25, tool: true, blade: true, durability: 120, desc: 'A hafted stone blade. The best tool for skinning, scraping and cutting.' },
  berries: { name: 'Berries', size: [1, 1], stack: 15, weight: 0.02, food: 2, water: 1, spoil: 48, spoilsTo: null, desc: 'A handful of berries. Rots in ~2 days.' },
  raw_meat: { name: 'Raw Meat', size: [1, 1], stack: 1, weight: 0.6, food: 12, spoil: 20, spoilsTo: 'spoiled_meat', poison: 0.6, desc: 'Cook it! Eaten raw it will likely make you ill. Spoils in under a day.' },
  cooked_meat: { name: 'Cooked Meat', size: [1, 1], stack: 1, weight: 0.45, food: 30, spoil: 72, spoilsTo: 'spoiled_meat', desc: 'Filling and safe. Keeps for ~3 days.' },
  raw_fish: { name: 'Raw Fish', size: [1, 2], stack: 1, weight: 0.5, food: 9, spoil: 14, spoilsTo: 'spoiled_meat', poison: 0.35, desc: 'Fresh from the shallows. Cook it on the spit; it spoils fast.' },
  cooked_fish: { name: 'Cooked Fish', size: [1, 2], stack: 1, weight: 0.4, food: 24, spoil: 48, spoilsTo: 'spoiled_meat', desc: 'Flaky and safe. Keeps for ~2 days.' },
  burnt_meat: { name: 'Charred Meat', size: [1, 1], stack: 1, weight: 0.35, food: 10, spoil: 96, spoilsTo: null, desc: 'Left on the fire too long. Barely edible.' },
  spoiled_meat: { name: 'Spoiled Meat', size: [1, 1], stack: 1, weight: 0.6, food: 8, poison: 1, desc: 'Rotten. Eating this will make you sick.' },
  bandage: { name: 'Bandage', size: [1, 1], stack: 4, weight: 0.05, treats: 'bleeding', desc: 'Stops bleeding and dresses wounds.' },
  splint: { name: 'Splint', size: [1, 3], stack: 1, weight: 0.5, treats: 'sprain', desc: 'Supports a sprained ankle so it heals much faster.' },
  waterskin: { name: 'Waterskin', size: [1, 2], stack: 1, weight: 0.3, capacity: 3, desc: 'Holds 3 portions of water (+0.5 kg each). Fill at the shore, boil at a fire.' },
  axe: { name: 'Stone Axe', size: [1, 3], stack: 1, weight: 1.5, tool: true, blade: true, durability: 90, desc: 'Fells trees and cuts poles. A crude blade in a pinch.' },
  iron: { name: 'Salvaged Iron', size: [1, 1], stack: 4, weight: 0.4, desc: "Bolts, spikes and strapping from wrecks and ruins. Forged at a workbench into tools that cut far better than stone." },
  iron_axe: { name: 'Iron Axe', size: [1, 3], stack: 1, weight: 1.4, tool: true, blade: true, durability: 260, desc: 'A forged iron bit. Fells a tree in half the strokes of a stone axe and lasts far longer.' },
  iron_pickaxe: { name: 'Iron Pickaxe', size: [2, 3], stack: 1, weight: 1.8, tool: true, durability: 260, desc: 'Breaks rock quickly and turns up more stone.' },
  iron_knife: { name: 'Iron Knife', size: [1, 2], stack: 1, weight: 0.2, tool: true, blade: true, durability: 320, desc: 'A keen iron blade. Butchers faster and cleaner than stone, and a good weapon in close.' },
  workbench: { name: 'Workbench', size: [3, 3], stack: 1, weight: 0, structure: true, desc: 'A heavy plank bench with a block to hammer on. Iron is forged here, beside a fire.' },
  cabin: { name: 'Log Cabin', size: [3, 3], stack: 1, weight: 0, structure: true, desc: 'Four log walls and a shingle roof. Warm, dry and safe from wolves while you sleep.' },
  pickaxe: { name: 'Stone Pickaxe', size: [2, 3], stack: 1, weight: 2, tool: true, durability: 90, desc: 'Breaks rock into usable stone.' },
  spear: { name: 'Spear', size: [1, 6], stack: 1, weight: 1.5, tool: true, blade: true, durability: 40, desc: 'Long reach, heavy damage. Too long for most packs — carry it in your hands.' },
  bow: { name: 'Hunting Bow', size: [1, 5], stack: 1, weight: 0.7, tool: true, durability: 160, desc: 'A sapling stave strung with cord. Hold [RMB] to draw, [LMB] to loose an arrow. A full draw flies flat and hits hard.' },
  arrow: { name: 'Arrow', size: [1, 3], stack: 6, weight: 0.04, desc: 'A straight shaft with a fire-hardened point and fibre fletching. Often survives a shot; go and fetch it.' },
  yarrow: { name: 'Yarrow', size: [1, 1], stack: 10, weight: 0.02, treats: 'bleeding', herb: true, desc: 'Feathery leaves and white flower heads. Chewed and pressed into a wound, it slows bleeding.' },
  mint: { name: 'Wild Mint', size: [1, 1], stack: 10, weight: 0.02, treats: 'stomach', herb: true, spoil: 96, spoilsTo: null, desc: 'Square stems and a sharp smell. Chewing it settles an upset stomach and eases sickness.' },
  chanterelle: { name: 'Chanterelle', size: [1, 1], stack: 8, weight: 0.03, food: 4, spoil: 60, spoilsTo: null, desc: 'A golden, funnel-shaped mushroom that smells faintly of apricots. Safe and good to eat.' },
  redcap: { name: 'Red Cap', size: [1, 1], stack: 8, weight: 0.03, food: 2, poison: 0.9, spoil: 60, spoilsTo: null, desc: 'A striking red mushroom flecked with white. Bright colours in the forest are often a warning.' },
  jerky: { name: 'Jerky', size: [1, 1], stack: 4, weight: 0.15, food: 20, spoil: 480, spoilsTo: null, desc: 'Meat cut thin and dried. Light, and keeps for weeks.' },
  dried_fish: { name: 'Dried Fish', size: [1, 2], stack: 2, weight: 0.12, food: 16, spoil: 360, spoilsTo: null, desc: 'Split and dried on the rack. Keeps for about two weeks.' },
  torch: { name: 'Torch', size: [1, 2], stack: 1, weight: 0.5, tool: true, durability: 240, desc: 'Light and a little warmth. Burns ~4 hours in your hands.' },
  // Structures: built on site, never carried
  campfire: { name: 'Fire Ring', size: [2, 2], stack: 1, weight: 0, structure: true, desc: 'A ring of stones with a laid fire. Light it with a bow drill and tinder, or a burning torch.' },
  raft: { name: 'Raft', size: [3, 3], stack: 1, weight: 0, structure: true, desc: 'Seven logs lashed under cross beams, with a paddle: carries you across open water.' },
  snare: { name: 'Snare', size: [1, 1], stack: 1, weight: 0, structure: true, desc: 'A cord noose on a bent stick, set on a game trail. Catches rabbits while you are away. Check it now and then.' },
  drying_rack: { name: 'Drying Rack', size: [3, 3], stack: 1, weight: 0, structure: true, desc: 'A pole frame to hang raw meat and fish on. Dries them into food that keeps for weeks. Faster beside a fire; rain spoils the work.' },
  chest: { name: 'Storage Chest', size: [3, 3], stack: 1, weight: 0, structure: true, grid: [6, 5], desc: 'A lashed wooden box with a lid. Keeps 6×5 of your things at camp.' },
  shelter: { name: 'Lean-to', size: [3, 3], stack: 1, weight: 0, structure: true, desc: 'A pole frame thatched with boughs: keeps rain off, blocks wind, good sleep.' },
  bow_drill: { name: 'Bow Drill', size: [1, 3], stack: 1, weight: 0.5, tool: true, durability: 12, desc: 'Bow, spindle and hearth board. With dry tinder and effort it makes an ember. Harder in wind and rain.' },
  bedroll: { name: 'Bedroll', size: [3, 2], stack: 1, weight: 2.5, desc: 'Sleep anywhere in relative comfort (must be carried).' },
  woven_pack: { name: 'Woven Pack', size: [3, 3], stack: 1, weight: 1, slot: 'back', grid: [5, 4], desc: 'A basket pack of woven fibre. 5×4 storage when worn on your back.' },
  hide_pack: { name: 'Hide Backpack', size: [3, 4], stack: 1, weight: 2.5, slot: 'back', grid: [6, 6], desc: 'A sturdy hide backpack. 6×6 storage when worn on your back.' },
  straw_hat: { name: 'Straw Hat', size: [2, 2], stack: 1, weight: 0.15, slot: 'head', warmth: 0.5, rainCover: 0.12, desc: 'A wide-brimmed hat of woven grass. Shades your eyes and sheds a little rain.' },
  fur_cap: { name: 'Fur Cap', size: [2, 2], stack: 1, weight: 0.35, slot: 'head', warmth: 3, rainCover: 0.05, desc: 'A close cap of cured hide, fur side in. Keeps your head warm on cold nights.' },
  fur_coat: { name: 'Fur Coat', size: [3, 3], stack: 1, weight: 2.5, slot: 'body', grid: [4, 2], warmth: 10, desc: 'Worn on the body: much warmer, and has 4×2 pockets.' },
};

// time: game minutes. tools: needed but not used up (worn a little).
// fire: must be next to a lit fire. fail: base chance the attempt is spoiled
// (lower with skill). The world keeps going while you work.
export const RECIPES = [
  { out: 'cordage', time: 10, cost: { fiber: 3 } },
  { out: 'flake', time: 10, cost: { stone: 1 }, fail: 0.2, note: 'Knapping: the stone may shatter.' },
  { out: 'knife', time: 25, cost: { flake: 1, wood: 1, cordage: 1 }, tools: ['blade'] },
  { out: 'leather', time: 120, cost: { hide: 1 }, tools: ['blade'], fire: true, note: 'Scrape the hide, then dry it by the fire.' },
  { out: 'axe', time: 45, cost: { stone: 2, wood: 1, cordage: 2 }, tools: ['blade'], fail: 0.15, note: 'Shaping the head may fail.' },
  { out: 'pickaxe', time: 60, cost: { stone: 3, wood: 1, cordage: 2 }, tools: ['blade'], fail: 0.15, note: 'Shaping the head may fail.' },
  { out: 'spear', time: 40, cost: { wood: 2, flake: 1, cordage: 1 }, tools: ['blade'], fire: true, note: 'The shaft is fire-hardened.' },
  { out: 'torch', time: 5, cost: { wood: 1, fiber: 2 }, fire: true, note: 'Lit from a fire.' },
  { out: 'bow_drill', time: 30, cost: { wood: 2, cordage: 1 }, tools: ['blade'] },
  { out: 'bandage', time: 10, cost: { fiber: 3 } },
  { out: 'splint', time: 15, cost: { wood: 2, cordage: 1 }, tools: ['blade'] },
  { out: 'waterskin', time: 60, cost: { leather: 1, cordage: 1 }, tools: ['blade'] },
  { out: 'campfire', time: 15, cost: { stone: 6, wood: 3, fiber: 1 }, build: true, note: 'Built on site. The wood laid in it burns for about 1.5 hours once lit.' },
  { out: 'woven_pack', time: 150, cost: { fiber: 10, cordage: 4, wood: 2 } },
  { out: 'hide_pack', time: 180, cost: { leather: 3, cordage: 4, wood: 2 }, tools: ['blade'] },
  { out: 'bedroll', time: 90, cost: { leather: 2, fiber: 6, cordage: 2 }, tools: ['blade'] },
  { out: 'fur_coat', time: 240, cost: { leather: 4, cordage: 3 }, tools: ['blade'] },
  { out: 'straw_hat', time: 60, cost: { fiber: 8, cordage: 1 }, note: 'Woven from long grass and lashed at the band.' },
  { out: 'fur_cap', time: 60, cost: { leather: 1, cordage: 1 }, tools: ['blade'] },
  { out: 'bow', time: 90, cost: { wood: 2, cordage: 3 }, tools: ['blade'], fail: 0.2, note: 'The stave may crack while it is being bent.' },
  { out: 'arrow', qty: 3, time: 40, cost: { wood: 1, fiber: 2, flake: 1 }, tools: ['blade'], fire: true, note: 'Makes 3. The points are hardened in the fire.' },
  { out: 'snare', time: 15, cost: { cordage: 2, wood: 1 }, tools: ['blade'], build: true, note: 'Set it in grass or woods, away from your camp.' },
  { out: 'drying_rack', time: 60, cost: { wood: 6, cordage: 4 }, tools: ['blade'], build: true, note: 'Built on site. Best beside a fire.' },
  { out: 'chest', time: 120, cost: { wood: 10, cordage: 4 }, tools: ['axe'], build: true, note: 'Built on site. Planks are split with an axe.' },
  { out: 'raft', time: 240, cost: { wood: 14, cordage: 6 }, tools: ['axe'], build: true, note: "Built on site at the water's edge, facing open water. Logs are cut and notched with an axe." },
  { out: 'workbench', time: 120, cost: { wood: 8, cordage: 4, stone: 2 }, tools: ['axe'], build: true, note: 'Built on site. Unlocks iron tools.' },
  { out: 'iron_knife', time: 45, cost: { iron: 1, wood: 1, cordage: 1 }, bench: true, fire: true, note: 'Heated in the fire and hammered at the bench.' },
  { out: 'iron_axe', time: 75, cost: { iron: 2, wood: 1, cordage: 1 }, tools: ['blade'], bench: true, fire: true, note: 'Heated in the fire and hammered at the bench.' },
  { out: 'iron_pickaxe', time: 75, cost: { iron: 2, wood: 1, cordage: 1 }, tools: ['blade'], bench: true, fire: true, note: 'Heated in the fire and hammered at the bench.' },
  { out: 'cabin', time: 600, cost: { wood: 30, stone: 8, cordage: 8, iron: 2 }, tools: ['axe'], build: true, note: 'A long job on site. Warmer than a lean-to, and wolves cannot reach you inside.' },
  { out: 'shelter', time: 120, cost: { wood: 9, cordage: 4, fiber: 6 }, tools: ['axe'], build: true, note: 'Built on site; poles are cut to length with an axe.' },
];

// What it takes to repair a tool (restores condition, but each repair lowers
// the most it can be restored to)
export const REPAIRS = {
  axe: { cost: { cordage: 1 }, time: 20 },
  pickaxe: { cost: { cordage: 1 }, time: 20 },
  spear: { cost: { cordage: 1 }, time: 15 },
  knife: { cost: { cordage: 1 }, time: 15 },
  iron_axe: { cost: { cordage: 1 }, time: 20 },
  iron_pickaxe: { cost: { cordage: 1 }, time: 20 },
  iron_knife: { cost: { cordage: 1 }, time: 15 },
  bow: { cost: { cordage: 1 }, time: 20 },
};

// [treeDamage, rockDamage, creatureDamage, reach]
export const TOOL_STATS = {
  none: [0, 0, 6, 2.2],
  axe: [1, 0.3, 18, 2.5],
  pickaxe: [0.3, 1, 15, 2.5],
  spear: [0.2, 0.2, 34, 3.4],
  torch: [0, 0, 8, 2.3],
  knife: [0.1, 0, 14, 2.2],
  iron_axe: [2, 0.4, 24, 2.5],
  iron_pickaxe: [0.4, 2, 18, 2.5],
  iron_knife: [0.15, 0, 20, 2.2],
  flake: [0, 0, 9, 2.1],
  bow: [0, 0, 5, 2.2],
};

export const QUICK_SLOTS = 8;
export const CARRY_LIMIT = 25;
export const POCKETS = [4, 2];

let nextUid = 1;

export function createItem(id, qty = 1, now = 0) {
  const def = ITEMS[id];
  const it = { uid: nextUid++, id, qty };
  if (def.durability) it.cond = 1;
  if (def.spoil) it.born = now;
  if (def.capacity) it.water = 0, it.boiled = false;
  if (def.grid) it.grid = new Container(def.name, def.grid[0], def.grid[1]);
  return it;
}

// Plain-data copies of items for the save file, and back again
export function serializeItem(it) {
  const o = { ...it };
  if (it.grid) o.grid = it.grid.slots.map((p) => ({ item: serializeItem(p.item), x: p.x, y: p.y, rot: p.rot }));
  return o;
}

export function restoreItem(o) {
  if (!o || !ITEMS[o.id]) return null;
  const it = createItem(o.id, o.qty);
  const { grid, ...rest } = o;
  Object.assign(it, rest);
  if (grid && it.grid) for (const p of grid) { const c = restoreItem(p.item); if (c) it.grid.place(c, p.x, p.y, p.rot); }
  nextUid = Math.max(nextUid, it.uid + 1);
  return it;
}

export function itemWeight(it) {
  const def = ITEMS[it.id];
  let w = def.weight * it.qty + (it.water || 0) * 0.5;
  if (it.grid) w += it.grid.weight;
  return w;
}

export function itemSize(it, rot = false) {
  const [w, h] = ITEMS[it.id].size;
  return rot ? [h, w] : [w, h];
}

export function freshness(it, now) {
  const def = ITEMS[it.id];
  if (!def.spoil) return null;
  return Math.max(0, 1 - (now - it.born) / def.spoil);
}

// Advance spoilage of one item. Returns 'spoiled', 'rotted' or null.
export function spoil(it, now) {
  const def = ITEMS[it.id];
  if (!def.spoil || now - it.born < def.spoil) return null;
  if (def.spoilsTo) { it.id = def.spoilsTo; delete it.born; return 'spoiled'; }
  return 'rotted';
}

const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

// A w×h grid of cells holding placed items: { item, x, y, rot }
export class Container {
  constructor(name, w, h) {
    this.name = name;
    this.w = w;
    this.h = h;
    this.slots = [];
  }

  get weight() { return this.slots.reduce((s, p) => s + itemWeight(p.item), 0); }

  fits(item, x, y, rot, ignore = null) {
    const [w, h] = itemSize(item, rot);
    if (x < 0 || y < 0 || x + w > this.w || y + h > this.h) return false;
    for (const p of this.slots) {
      if (p.item === ignore || p.item === item) continue;
      const [pw, ph] = itemSize(p.item, p.rot);
      if (x < p.x + pw && x + w > p.x && y < p.y + ph && y + h > p.y) return false;
    }
    return true;
  }

  findSpot(item) {
    for (const rot of [false, true]) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.fits(item, x, y, rot)) return { x, y, rot };
      }
    }
    return null;
  }

  place(item, x, y, rot) { this.slots.push({ item, x, y, rot }); }
  remove(item) { this.slots = this.slots.filter((p) => p.item !== item); }
  find(item) { return this.slots.find((p) => p.item === item) || null; }
  itemAt(cx, cy) {
    return this.slots.find((p) => {
      const [w, h] = itemSize(p.item, p.rot);
      return cx >= p.x && cx < p.x + w && cy >= p.y && cy < p.y + h;
    }) || null;
  }
}

export class Inventory {
  constructor() {
    this.pockets = new Container('Pockets', POCKETS[0], POCKETS[1]);
    this.equip = { head: null, hands: null, back: null, body: null };
    this.quick = new Array(QUICK_SLOTS).fill(null); // item uids
    this.now = 0;
    this.onChange = null;
    this.onOverflow = null; // (item) => void: called with items that do not fit
    this.open = null;       // a storage chest the player has open, shown with their own grids
  }

  // Grids in search order: hands-free storage first
  get containers() {
    const list = [this.pockets];
    if (this.equip.body?.grid) list.push(this.equip.body.grid);
    if (this.equip.back?.grid) list.push(this.equip.back.grid);
    if (this.open) list.push(this.open);
    return list;
  }

  // Every item the player carries, including equipment and nested contents
  *all() {
    for (const c of this.containers) for (const p of c.slots) yield p.item;
    for (const k of ['head', 'back', 'body', 'hands']) if (this.equip[k]) yield this.equip[k];
    if (this.equip.hands?.grid) for (const p of this.equip.hands.grid.slots) yield p.item;
  }

  get hands() { return this.equip.hands; }
  get handsId() { return this.equip.hands?.id || null; }

  locate(item) {
    for (const c of this.containers) if (c.find(item)) return c;
    for (const [slot, it] of Object.entries(this.equip)) if (it === item) return slot;
    return null;
  }

  count(id) {
    let n = 0;
    for (const it of this.all()) if (it.id === id) n += it.qty;
    return n;
  }

  get weight() {
    let w = this.pockets.weight;
    for (const it of Object.values(this.equip)) if (it) w += itemWeight(it);
    return w;
  }

  changed() { this.onChange?.(); }

  serialize() {
    const ser = (c) => c.slots.map((p) => ({ item: serializeItem(p.item), x: p.x, y: p.y, rot: p.rot }));
    const equip = {};
    for (const [k, it] of Object.entries(this.equip)) equip[k] = it ? serializeItem(it) : null;
    return { pockets: ser(this.pockets), equip, quick: [...this.quick] };
  }

  restore(d) {
    this.pockets.slots = [];
    for (const p of d.pockets || []) { const it = restoreItem(p.item); if (it) this.pockets.place(it, p.x, p.y, p.rot); }
    for (const k of Object.keys(this.equip)) this.equip[k] = restoreItem(d.equip?.[k]);
    this.quick = new Array(QUICK_SLOTS).fill(null).map((_, i) => d.quick?.[i] ?? null);
    this.changed();
  }

  // Put an item instance somewhere sensible: merge stacks, then free space,
  // then empty hands. Returns true if stored.
  store(item, { merge = true, allowHands = true } = {}) {
    const def = ITEMS[item.id];
    const full = item.grid?.slots.length > 0; // a loaded pack can't be stuffed into another
    if (merge && def.stack > 1) {
      for (const c of this.containers) {
        for (const p of c.slots) {
          const o = p.item;
          if (o.id !== item.id || o.qty >= def.stack || c === this.open) continue;
          const n = Math.min(def.stack - o.qty, item.qty);
          o.qty += n;
          item.qty -= n;
          if (def.spoil) o.born = Math.min(o.born, item.born);
          if (item.qty <= 0) { this.changed(); return true; }
        }
      }
    }
    for (const c of full ? [] : this.containers) {
      if (c === item.grid || c === this.open) continue; // new things go on you, not into an open chest
      const spot = c.findSpot(item);
      if (spot) { c.place(item, spot.x, spot.y, spot.rot); this.autoQuick(item); this.changed(); return true; }
    }
    if (def.slot && !this.equip[def.slot] && !this.equip.hands) {
      // A pack or coat you pick up empty-handed gets worn straight away
      this.equip[def.slot] = item;
      this.changed();
      return true;
    }
    if (allowHands && !this.equip.hands) {
      this.equip.hands = item;
      this.autoQuick(item);
      this.changed();
      return true;
    }
    return false;
  }

  // Add new items by id. Anything that does not fit is passed to onOverflow.
  add(id, n = 1) {
    const def = ITEMS[id];
    let left = n;
    let stored = 0;
    while (left > 0) {
      const q = Math.min(def.stack, left);
      const it = createItem(id, q, this.now);
      left -= q;
      if (this.store(it)) stored += q;
      else this.onOverflow?.(it);
    }
    return stored;
  }

  autoQuick(item) {
    const def = ITEMS[item.id];
    if (!(def.tool || def.capacity || def.treats)) return;
    if (this.quick.includes(item.uid)) return;
    const free = this.quick.indexOf(null);
    if (free >= 0) this.quick[free] = item.uid;
  }

  findByUid(uid) {
    if (uid == null) return null;
    for (const it of this.all()) if (it.uid === uid) return it;
    for (const it of Object.values(this.equip)) if (it?.uid === uid) return it;
    return null;
  }

  // Detach an item from wherever it is (grid or equipment slot)
  detach(item) {
    for (const c of this.containers) if (c.find(item)) { c.remove(item); return true; }
    if (this.equip.hands?.grid?.find(item)) { this.equip.hands.grid.remove(item); return true; }
    for (const k of Object.keys(this.equip)) if (this.equip[k] === item) { this.equip[k] = null; return true; }
    return false;
  }

  // Remove an item instance entirely (consumed, broken, dropped)
  destroy(item) {
    this.detach(item);
    const q = this.quick.indexOf(item.uid);
    if (q >= 0) this.quick[q] = null;
    this.changed();
  }

  // Consume n units of an id (oldest / most worn first). Returns false if not enough.
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    const list = [...this.all()].filter((it) => it.id === id)
      .sort((a, b) => (a.born ?? 0) - (b.born ?? 0) || (a.cond ?? 1) - (b.cond ?? 1));
    for (const it of list) {
      const take = Math.min(it.qty, n);
      it.qty -= take;
      n -= take;
      if (it.qty <= 0) this.destroy(it);
      if (n <= 0) break;
    }
    this.changed();
    return true;
  }

  // Use up one unit of a specific instance
  consume(item) {
    item.qty -= 1;
    if (item.qty <= 0) this.destroy(item);
    else this.changed();
  }

  // Move the hands item back into storage. Returns false if there is no room.
  holster() {
    const it = this.equip.hands;
    if (!it) return true;
    this.equip.hands = null;
    if (this.store(it, { merge: false, allowHands: false })) return true;
    this.equip.hands = it;
    return false;
  }

  // Take an item into the hands (from storage or the ground). Whatever was held
  // is put away. Returns an error string or null.
  takeInHands(item) {
    if (this.equip.hands === item) return null;
    const prev = this.equip.hands;
    const c = this.containers.find((k) => k.find(item));
    const from = c ? { c, ...c.find(item) } : Object.keys(this.equip).find((k) => this.equip[k] === item);
    this.detach(item);
    this.equip.hands = item;
    if (prev && !this.store(prev, { merge: false, allowHands: false })) {
      // No room for what we were holding: undo
      this.equip.hands = prev;
      if (from?.c) from.c.place(item, from.x, from.y, from.rot);
      else if (from) this.equip[from] = item;
      this.changed();
      return `No room to put away the ${ITEMS[prev.id].name}.`;
    }
    this.autoQuick(item);
    this.changed();
    return null;
  }

  // Spoil food; returns messages
  tick(now) {
    this.now = now;
    const msgs = [];
    for (const it of [...this.all()]) {
      const name = ITEMS[it.id].name;
      const r = spoil(it, now);
      if (!r) continue;
      if (r === 'rotted') this.destroy(it);
      msgs.push(r === 'rotted' ? `${name} rotted away` : `${name} has spoiled`);
      this.changed();
    }
    return msgs;
  }

  // Move an item (from the inventory or the ground) to a grid position or an
  // equipment slot ('hands' | 'back' | 'body'). Returns an error string or null.
  move(item, target, x = 0, y = 0, rot = false) {
    const def = ITEMS[item.id];
    if (target instanceof Container) {
      if (target === item.grid) return "You can't put that inside itself.";
      if (item.grid?.slots.length) return `Empty the ${def.name} first.`;
      if (!target.fits(item, x, y, rot)) {
        // Dropped onto a matching stack: merge as much as fits
        const [w, h] = itemSize(item, rot);
        const hits = target.slots.filter((p) => p.item !== item && overlaps(x, y, w, h, p.x, p.y, ...itemSize(p.item, p.rot)));
        const o = hits.length === 1 ? hits[0].item : null;
        if (o && o.id === item.id && def.stack > 1) {
          const n = Math.min(def.stack - o.qty, item.qty);
          if (n <= 0) return 'That stack is full.';
          o.qty += n;
          item.qty -= n;
          if (def.spoil) o.born = Math.min(o.born, item.born);
          if (item.qty <= 0) this.destroy(item);
          this.changed();
          return null;
        }
        return 'It does not fit there.';
      }
      this.detach(item);
      target.place(item, x, y, rot);
      this.changed();
      return null;
    }
    if (this.equip[target] === item) return null;
    if (target === 'hands') return this.takeInHands(item);
    if (def.slot !== target) return `The ${def.name} can't be worn there.`;
    const old = this.equip[target];
    if (old) {
      // Swap: the piece you were wearing goes where the new one came from,
      // or anywhere it fits
      if (old.grid?.slots.length) return `Empty the ${ITEMS[old.id].name} first.`;
      const where = this.locate(item);
      const from = where instanceof Container ? where : null; // a grid, or null (hands, ground)
      const spot = from?.slots.find((p) => p.item === item);
      this.detach(item);
      this.equip[target] = null;
      if (where === 'hands') this.equip.hands = old; // straight swap from your hands
      else if (from && from.fits(old, spot.x, spot.y, false)) from.place(old, spot.x, spot.y, false);
      else if (!this.store(old, { merge: false })) {
        this.detach(item);
        this.equip[target] = old;
        if (from) from.place(item, spot.x, spot.y, spot.rot); // an item from the ground just stays there
        this.changed();
        return `No room to put the ${ITEMS[old.id].name} away. Take it off and drop it first.`;
      }
    } else this.detach(item);
    this.equip[target] = item;
    this.changed();
    return null;
  }

  // Split a stack in two. Returns an error string or null.
  split(item) {
    if (item.qty < 2) return null;
    const n = Math.floor(item.qty / 2);
    const part = createItem(item.id, n, this.now);
    if (item.born != null) part.born = item.born;
    item.qty -= n;
    if (this.store(part, { merge: false, allowHands: false })) return null;
    item.qty += n;
    return 'No room to split the stack.';
  }

  setQuick(i, item) {
    const j = this.quick.indexOf(item.uid);
    if (j >= 0) this.quick[j] = this.quick[i];
    this.quick[i] = item.uid;
    this.changed();
  }

  canCraft(r) { return Object.entries(r.cost).every(([id, n]) => this.count(id) >= n); }

  // Everything is dropped (death)
  takeAll() {
    const items = [];
    for (const c of [this.pockets]) { for (const p of c.slots) items.push(p.item); c.slots = []; }
    for (const k of Object.keys(this.equip)) { if (this.equip[k]) items.push(this.equip[k]); this.equip[k] = null; }
    this.quick.fill(null);
    this.changed();
    return items;
  }
}
