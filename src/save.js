// Save games: the whole game state as plain data in the browser's local
// storage. The island itself is generated from a fixed seed, so only what
// has changed since a fresh start is stored.
import { Campfire } from './world/campfire.js';
import { Shelter } from './world/shelter.js';
import { Workbench, Cabin } from './world/homestead.js';
import { Site } from './world/sites.js';
import { Raft } from './world/raft.js';
import { Snare, DryingRack, Chest } from './world/camp.js';
import { Animal } from './entities/animals.js';
import { RECIPES, serializeItem, restoreItem } from './items.js';
import { mulberry32 } from './noise.js';

const KEY = 'landfall-save';
const VERSION = 1;
// Bumped whenever the island's shape changes: plant indices and heights in
// older saves no longer match, so those parts are re-fitted on load
const TERRAIN = 4;
const STAT_KEYS = ['health', 'food', 'water', 'rest', 'stamina', 'maxStamina', 'bodyTemp', 'wetness'];

export function readSave() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    return d && d.version === VERSION ? d : null;
  } catch { return null; }
}

export function deleteSave() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

export function writeSave(g) {
  try {
    localStorage.setItem(KEY, JSON.stringify(serialize(g)));
    return true;
  } catch { return false; }
}

function round(n, k = 100) { return Math.round(n * k) / k; }

function serialize(g) {
  const p = g.player;
  const ground = g.ground.list.map((o) => ({ item: serializeItem(o.item), x: round(o.x), z: round(o.z), ry: round(o.mesh.rotation.y) }));
  // Anything in flight lands where it is
  for (const pr of g.projectiles) ground.push({ item: serializeItem(pr.item), x: round(pr.pos.x), z: round(pr.pos.z), ry: 0 });
  return {
    version: VERSION,
    terrain: TERRAIN,
    savedAt: Date.now(),
    day: g.env.day,
    time: g.env.time,
    weather: g.weather.serialize(),
    player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, mode: p.mode },
    stats: { ...Object.fromEntries(STAT_KEYS.map((k) => [k, g.stats[k]])), cond: { ...g.stats.cond } },
    inv: g.inv.serialize(),
    skill: g.skill,
    difficulty: g.difficulty,
    progress: { goal: g.goals.index, made: [...g.made], felled: g.felled, rank: g.rank },
    chronicle: g.chron?.serialize(),
    startHours: g.startHours ?? g.env.totalHours,
    story: {
      journal: [...g.journal], signal: g.signal, rescued: g.rescued,
      notesTaken: g.lore.notes.filter((n) => n.taken).map((n) => n.id),
      crateLooted: !!g.lore.crate?.looted,
      driftTaken: (g.lore.driftwood || []).map((d, i) => d.taken ? i : -1).filter((i) => i >= 0),
    },
    ground,
    fires: g.campfires.map((f) => ({
      x: f.x, y: f.y, z: f.z, beacon: f.beacon, maxFuel: f.maxFuel, fuel: f.fuel, lit: f.lit,
      cooking: f.cooking.map((c) => ({ t: c.t, food: c.food })), boiling: f.boiling ? { ...f.boiling } : null,
    })),
    shelters: g.shelters.map((s) => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, kind: s.kind })),
    benches: g.benches.map((b) => b.serialize()),
    snares: g.snares.map((s) => s.serialize()),
    racks: g.racks.map((r) => r.serialize()),
    chests: g.chests.map((c) => c.serialize()),
    rafts: g.rafts.map((r) => ({ x: r.x, z: r.z, yaw: r.yaw, riding: r === p.raft })),
    islets: g.islets.serialize(),
    voyage: g.voyage?.serialize(),
    events: g.events?.serialize(),
    ruins: g.ruins?.serialize(),
    flotsam: g.flotsam?.serialize(),
    map: g.map.serialize(),
    sites: g.sites.map((s) => ({ kind: s.kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw, have: { ...s.have } })),
    veg: g.veg.serialize(),
    animals: g.wildlife.animals.map((a) => ({
      kind: a.kind, x: round(a.pos.x), z: round(a.pos.z), heading: round(a.heading), hp: a.hp, alive: a.alive,
      harvested: a.harvested, deadHours: a.deadHours, crippled: a.crippled, bodyHits: a.bodyHits,
    })),
  };
}

export function applySave(g, d) {
  const sameIsland = d.terrain === TERRAIN;
  const ground = (x, y, z) => (sameIsland ? y : g.terrain.heightAt(x, z));
  // Time and weather
  g.env.day = d.day;
  g.env.time = d.time;
  g.weather.restore(d.weather);
  g.inv.now = g.env.totalHours;

  // The survivor
  for (const k of STAT_KEYS) if (d.stats[k] != null) g.stats[k] = d.stats[k];
  Object.assign(g.stats.cond, d.stats.cond);
  g.skill = d.skill || 0;
  if (d.difficulty) g.difficulty = d.difficulty;
  if (d.progress) {
    g.goals.index = d.progress.goal;
    g.made = new Set(d.progress.made);
    g.felled = d.progress.felled || 0;
    g.rank = d.progress.rank || 0;
  } else if (d.story.journal.includes('camp')) g.goals.index = 99; // an older save well past the basics
  g.chron?.restore(d.chronicle);
  g.startHours = d.startHours;
  g.inv.restore(d.inv);
  const p = g.player;
  p.respawn({ x: d.player.x, y: d.player.y, z: d.player.z });
  const gy = g.terrain.heightAt(d.player.x, d.player.z);
  p.pos.y = sameIsland ? Math.max(d.player.y, gy) : gy; // no fall damage from a reshaped island
  p.fallStartY = p.pos.y;
  p.yaw = p.facing = d.player.yaw;
  p.pitch = d.player.pitch;
  p.mode = d.player.mode || 'fp';

  // Story
  g.journal = [...d.story.journal];
  g.signal = d.story.signal || 0;
  for (const n of g.lore.notes) if (d.story.notesTaken.includes(n.id) && !n.taken) g.lore.take(n);
  for (const i of d.story.driftTaken || []) { const dw = g.lore.driftwood?.[i]; if (dw && !dw.taken) g.lore.takeDrift(dw); }
  if (d.story.crateLooted && g.lore.crate && !g.lore.crate.looted) {
    g.lore.crate.looted = true;
    g.lore.crate.coil.removeFromParent();
  }

  // Items on the ground
  for (const o of [...g.ground.list]) g.ground.take(o);
  for (const o of d.ground) {
    const it = restoreItem(o.item);
    if (!it) continue;
    const placed = g.ground.drop(it, o.x, o.z, 0);
    placed.mesh.rotation.y = o.ry || 0;
  }

  // Fires, shelters and building sites
  for (const f of g.campfires) g.scene.remove(f.group);
  g.campfires = d.fires.map((s) => {
    const f = new Campfire(g.scene, s.x, ground(s.x, s.y, s.z), s.z, s.beacon ? { beacon: true, maxFuel: s.maxFuel } : { maxFuel: s.maxFuel });
    f.fuel = s.fuel;
    f.lit = s.lit;
    if (!f.lit) f.charMat.emissiveIntensity = 0;
    for (const c of s.cooking) {
      const t = typeof c === 'number' ? c : c.t; // older saves kept only the time
      f.addMeat(c.food || 'meat');
      f.cooking[f.cooking.length - 1].t = t;
    }
    f.boiling = s.boiling;
    return f;
  });
  g.beacon = g.campfires.find((f) => f.beacon) || g.beacon;
  // Rafts (built on an older map they could end up on land: they stay put)
  if (p.raft) p.raft = null;
  for (const r of g.rafts) r.remove();
  g.rafts = (d.rafts || []).map((s) => new Raft(g.scene, g.textures, g.terrain, s.x, s.z, s.yaw));
  const riding = (d.rafts || []).findIndex((s) => s.riding);
  if (riding >= 0) p.raft = g.rafts[riding];
  g.islets.restore(d.islets);
  g.voyage?.restore(d.voyage);
  g.events?.restore(d.events);
  g.ruins?.restore(d.ruins);
  g.flotsam?.restore(d.flotsam);
  g.map.restore(d.map);
  for (const s of g.shelters) g.scene.remove(s.group);
  g.shelters = d.shelters.map((s) => s.kind === 'cabin'
    ? new Cabin(g.scene, s.x, ground(s.x, s.y, s.z), s.z, s.yaw)
    : new Shelter(g.scene, g.textures, s.x, ground(s.x, s.y, s.z), s.z, s.yaw));
  for (const b of g.benches) b.remove();
  g.benches = (d.benches || []).map((b) => new Workbench(g.scene, b.x, ground(b.x, b.y, b.z), b.z, b.yaw));
  g.closeStorage();
  for (const o of [...g.snares, ...g.racks, ...g.chests]) o.remove();
  g.snares = (d.snares || []).map((s) => {
    const o = new Snare(g.scene, s.x, ground(s.x, s.y, s.z), s.z, s.yaw);
    o.state = s.state;
    o.caughtHours = s.caughtHours || 0;
    o.refresh();
    return o;
  });
  g.racks = (d.racks || []).map((s) => {
    const o = new DryingRack(g.scene, s.x, ground(s.x, s.y, s.z), s.z, s.yaw);
    o.hanging = (s.hanging || []).map((h) => ({ ...h }));
    o.refresh();
    return o;
  });
  g.chests = (d.chests || []).map((s) => {
    const o = new Chest(g.scene, s.x, ground(s.x, s.y, s.z), s.z, s.yaw);
    o.restoreItems(s.items);
    return o;
  });
  for (const s of g.sites) s.remove();
  g.sites = d.sites.flatMap((s) => {
    const r = RECIPES.find((rc) => rc.build && rc.out === s.kind);
    if (!r) return [];
    const site = new Site(g.scene, g.textures, r, s.x, ground(s.x, s.y, s.z), s.z, s.yaw);
    Object.assign(site.have, s.have);
    site.refresh();
    return [site];
  });

  // Plants and wildlife
  if (sameIsland) g.veg.restore(d.veg);
  const W = g.wildlife;
  for (const a of W.animals) g.scene.remove(a.root);
  W.animals = [];
  const rand = mulberry32(d.savedAt % 100000);
  for (const s of d.animals) {
    const a = new Animal(s.kind, rand, s.x, s.z);
    a.pos.y = g.terrain.heightAt(s.x, s.z);
    a.heading = s.heading;
    a.hp = s.hp;
    a.harvested = s.harvested;
    a.deadHours = s.deadHours;
    a.crippled = s.crippled;
    a.bodyHits = s.bodyHits;
    if (!s.alive) W.kill(a);
    W.animals.push(a);
    g.scene.add(a.root);
  }

  if (d.story.rescued) { g.rescued = true; g.showShip(); }
  g.updateOutfit();
  g.updateHeld();
}

// "Day 3, 14:20 - saved 5 minutes ago"
export function describeSave(d) {
  const h = Math.floor(d.time * 24), m = Math.floor((d.time * 24 - h) * 60);
  const mins = Math.round((Date.now() - d.savedAt) / 60000);
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 60 * 24 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} days ago`;
  return `Day ${d.day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}  /  saved ${ago}`;
}
