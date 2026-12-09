import * as THREE from 'three';
import { createTextures } from './world/textures.js';
import { Terrain, WATER_LEVEL } from './world/terrain.js';
import { Environment, DAY_LENGTH } from './world/environment.js';
import { Vegetation } from './world/vegetation.js';
import { Grass } from './world/grass.js';
import { Campfire, MAX_FUEL, BOIL_TIME } from './world/campfire.js';
import { Shelter } from './world/shelter.js';
import { Weather } from './world/weather.js';
import { Player } from './entities/player.js';
import { Wildlife } from './entities/animals.js';
import { Input } from './input.js';
import { Inventory, ITEMS, TOOL_STATS, HOTBAR_SIZE, CARRY_LIMIT } from './items.js';
import { Survival } from './survival.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { mulberry32 } from './noise.js';

const SEED = 20261209;
const SLEEP_SPEED = 40; // game time runs this many times faster while asleep
const WATER_TEMP = 13; // °C
const TREES = new Set(['pine', 'oak', 'birch']);
const params = new URLSearchParams(location.search);

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    const low = params.get('quality') === 'low';
    r.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, 1.5));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 5000);
    this.scene.add(this.camera);
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      r.setSize(window.innerWidth, window.innerHeight);
    });

    const rand = mulberry32(SEED);
    this.textures = createTextures(SEED);
    const ani = r.capabilities.getMaxAnisotropy();
    for (const t of Object.values(this.textures)) t.anisotropy = Math.min(8, ani);

    this.terrain = new Terrain(SEED, this.textures);
    this.scene.add(this.terrain.mesh);
    this.env = new Environment(r, this.scene, this.textures);
    this.env.sun.shadow.camera.layers.enable(1); // first-person body still casts a shadow
    if (params.has('time')) this.env.time = parseFloat(params.get('time'));
    this.weather = new Weather(this.scene, params.get('weather') || 'clear');
    this.env.weather = this.weather;
    this.veg = new Vegetation(this.scene, this.terrain, this.textures, SEED + 1);
    this.grass = new Grass(this.scene, this.terrain, low ? { count: 40000, half: 30 } : undefined);
    if (low) this.env.sun.shadow.mapSize.set(1024, 1024);
    this.spawnPoint = this.terrain.findSpawn(rand);
    // Clear a small area around spawn so the player does not start inside a tree
    for (const o of this.veg.query(this.spawnPoint.x, this.spawnPoint.z, 3)) if (o.radius > 0) this.veg.remove(o, 1e9);

    this.player = new Player(this.scene, this.camera, this.terrain, this.veg, this.spawnPoint);
    this.wildlife = new Wildlife(this.scene, this.terrain, this.veg, SEED + 2);
    this.campfires = [];
    this.shelters = [];
    this.player.extraCollide = (pos, rad) => {
      for (const f of this.campfires) {
        const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz), m = rad + f.radius;
        if (d < m && d > 1e-5) { pos.x = f.x + (dx / d) * m; pos.z = f.z + (dz / d) * m; }
      }
    };

    this.input = new Input(this.canvas);
    this.inv = new Inventory();
    this.inv.now = this.env.totalHours;
    this.stats = new Survival();
    this.ui = new UI(this.inv);
    this.sound = new Sound();
    this.ui.onCraft = (recipe) => {
      if (this.inv.craft(recipe)) {
        this.sound.craft();
        this.ui.log(`Crafted ${ITEMS[recipe.out].icon} ${ITEMS[recipe.out].name}`);
        this.updateOutfit();
        this.updateHeld();
      }
    };
    this.ui.onUse = (id) => this.useItem(id);
    this.ui.onDrop = (id) => {
      this.inv.remove(id, 1);
      this.ui.log(`Dropped ${ITEMS[id].icon} ${ITEMS[id].name}`);
      this.updateOutfit();
      this.updateHeld();
    };
    this.weather.onChange = (st) => this.ui.log(`${st.icon} The weather turns: ${st.name.toLowerCase()}`);

    this.player.onStep = (surface, running) => this.sound.step(surface, running);
    this.player.onLand = (fall) => {
      if (fall > 3.2 && Math.random() < (fall - 3.2) / 2.5) {
        this.stats.sprain(10 + Math.random() * 10);
        this.ui.log('🦶 You landed badly and sprained your ankle.');
        this.ui.hurt(8);
        this.sound.hurt();
      }
      if (fall > 5.5) {
        const dmg = (fall - 5.5) * 9;
        this.stats.damage(dmg, 'fell to their death');
        if (fall > 7) this.stats.bleed(0.3);
        this.ui.hurt(dmg);
        this.sound.hurt();
      }
    };

    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.attackApplied = true;
    this.useCooldown = 0;
    this.drinkCooldown = 0;
    this.msgCooldown = {};
    this.target = null;
    this.running = false;
    this.sleeping = false;
    this.timer = new THREE.Timer();
    this.timer.connect?.(document);
    this.hasCoat = false;
    this.refreshTimer = 0;

    this.setupMenus();
    this.updateHeld();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setupMenus() {
    const menu = document.getElementById('menu');
    const play = document.getElementById('play');
    document.getElementById('loading').classList.add('hidden');
    play.classList.remove('hidden');
    play.onclick = () => { this.sound.init(); this.input.lock(); };
    document.getElementById('respawn').onclick = () => this.respawn();
    this.input.onLockChange = (locked) => {
      if (locked) {
        this.input.enabled = true;
        menu.classList.add('hidden');
        this.ui.toggleInventory(false);
        this.ui.showHud(true);
        this.running = true;
      } else if (!this.ui.inventoryOpen && this.stats.alive) {
        menu.classList.remove('hidden');
        play.textContent = 'Resume';
        this.running = false;
      }
    };
    // If pointer lock is unavailable (e.g. automated testing) allow ?autoplay
    if (params.has('autoplay')) {
      this.input.locked = true;
      menu.classList.add('hidden');
      this.ui.showHud(true);
      this.running = true;
    }
  }

  // Throttled log so repeated failures do not spam
  hint(key, text, every = 3) {
    const now = performance.now() / 1000;
    if ((this.msgCooldown[key] || 0) > now) return;
    this.msgCooldown[key] = now + every;
    this.ui.log(text);
  }

  updateHeld() {
    const id = this.inv.selectedItem;
    const visual = id && ITEMS[id].held ? id : null;
    this.player.setHeld(visual);
  }

  updateOutfit() {
    const has = this.inv.count('fur_coat') > 0;
    if (has !== this.hasCoat) {
      this.hasCoat = has;
      this.player.character.setOutfit(has);
      this.player.viewModel.setOutfit(has);
    }
  }

  respawn() {
    this.stats.reset();
    this.inv.clear();
    this.player.respawn(this.spawnPoint);
    this.updateOutfit();
    this.updateHeld();
    this.endSleep(null);
    document.getElementById('death').classList.add('hidden');
    this.ui.log('You wake up on the shore again…');
    this.input.lock();
    if (params.has('autoplay')) this.running = true;
  }

  die() {
    this.running = false;
    this.endSleep(null);
    document.getElementById('death-cause').textContent = `You ${this.stats.cause || 'died'}. You survived ${Math.max(0, Math.floor(this.env.totalHours - this.startHours))} hours, until day ${this.env.day}.`;
    document.getElementById('death').classList.remove('hidden');
    this.input.unlock();
  }

  // ---------- environment queries ----------
  rayOrigin() {
    const p = this.player.pos;
    return new THREE.Vector3(p.x, p.y + 1.6, p.z);
  }

  shelterAt(x, z) { return this.shelters.find((s) => s.covers(x, z)) || null; }

  underCanopy(x, z) {
    return this.veg.query(x, z, 2.2, []).some((o) => TREES.has(o.kind));
  }

  fireHeat() {
    const p = this.player.pos;
    let h = 0;
    for (const f of this.campfires) h = Math.max(h, f.heatAt(Math.hypot(f.x - p.x, f.z - p.z)));
    return h;
  }

  findTarget() {
    const origin = this.rayOrigin();
    const dir = this.player.lookDir();
    const tool = TOOL_STATS[this.heldTool()] || TOOL_STATS.none;
    const reach = tool[3] + 0.6;
    let best = null, bestT = Infinity;
    for (const o of this.veg.query(origin.x, origin.z, reach + 3, [])) {
      let t = Infinity;
      if (TREES.has(o.kind)) {
        const hx = dir.x, hz = dir.z, hl = Math.hypot(hx, hz) || 1e-6;
        const ox = o.x - origin.x, oz = o.z - origin.z;
        const th = (ox * hx + oz * hz) / hl;
        const d = Math.abs(ox * hz - oz * hx) / hl;
        if (th < 0 || d > o.radius + 0.35) continue;
        const t3 = th / hl;
        const y = origin.y + dir.y * t3;
        if (y < o.y - 0.5 || y > o.y + 5) continue;
        t = Math.max(0, t3 - o.radius);
      } else {
        let cy, r;
        if (o.kind === 'rock') { cy = o.y + o.scale * 0.35; r = o.scale * 0.9 + 0.2; }
        else if (o.kind === 'bush') { cy = o.y + 0.5 * o.scale; r = 0.85 * o.scale; }
        else { cy = o.y + 0.08; r = 0.5; }
        const cx = o.x - origin.x, cyy = cy - origin.y, cz = o.z - origin.z;
        const tc = cx * dir.x + cyy * dir.y + cz * dir.z;
        if (tc < 0) continue;
        const d2 = cx * cx + cyy * cyy + cz * cz - tc * tc;
        if (d2 > r * r) continue;
        t = Math.max(0, tc - r);
      }
      if (t <= reach && t < bestT) { best = o; bestT = t; }
    }
    return best;
  }

  canDrink() {
    const p = this.player.pos;
    if (WATER_LEVEL - this.terrain.heightAt(p.x, p.z) > 0.25) return true;
    const origin = this.rayOrigin();
    const dir = this.player.lookDir();
    for (let t = 0.5; t < 3.5; t += 0.25) {
      const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      if (y <= WATER_LEVEL + 0.1 && this.terrain.heightAt(x, z) < WATER_LEVEL - 0.05) return true;
      if (y < this.terrain.heightAt(x, z)) return false;
    }
    return false;
  }

  nearestFire(r) {
    const p = this.player.pos;
    let best = null, bd = r;
    for (const f of this.campfires) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  heldTool() {
    const id = this.inv.selectedItem;
    return id && ITEMS[id].tool ? id : 'none';
  }

  gain(id, n) {
    if (n <= 0) return;
    this.inv.add(id, n);
    this.ui.log(`+${n} ${ITEMS[id].icon} ${ITEMS[id].name}`);
  }

  wearTool(id, amount = 1) {
    if (this.inv.wear(id, amount)) {
      this.ui.log(id === 'torch' ? '🔥 Your torch burned out.' : `💥 Your ${ITEMS[id].name} broke!`);
      this.updateHeld();
    }
  }

  // ---------- consumables ----------
  useItem(id) {
    const it = ITEMS[id];
    const s = this.stats;
    if (!it || !this.inv.count(id)) return;
    if (id === 'bedroll') { this.trySleep(); return; }
    if (it.treats === 'bleeding') {
      if (s.cond.bleeding <= 0.02) { this.hint('nobleed', 'You have no wounds to dress.'); return; }
      s.cond.bleeding = 0;
      s.health = Math.min(100, s.health + 5);
      this.ui.log('🩹 You dress your wounds. The bleeding stops.');
    } else if (it.treats === 'sprain') {
      if (s.cond.sprain <= 0 || s.cond.splinted) { this.hint('nosprain', s.cond.splinted ? 'Your ankle is already splinted.' : 'Nothing to splint.'); return; }
      s.cond.splinted = true;
      this.ui.log('🦯 You splint your ankle. It will heal faster.');
    } else if (it.food) {
      if (s.food > 96) { this.hint('full', "You're full."); return; }
      s.food = Math.min(100, s.food + it.food);
      if (it.water) s.water = Math.min(100, s.water + it.water);
      if (it.poison && Math.random() < it.poison) {
        s.poison(4 + Math.random() * 4);
        this.hint('poison', '🤢 Your stomach turns. That was a mistake…', 0);
      }
      this.sound.eat();
    } else if (it.water) {
      if (s.water > 97) { this.hint('notthirsty', "You're not thirsty."); return; }
      s.water = Math.min(100, s.water + it.water);
      if (it.sickness && Math.random() < it.sickness) s.infectWater(10 + Math.random() * 8);
      this.sound.drink();
    } else return;
    this.inv.remove(id);
    this.updateHeld();
  }

  // ---------- sleep ----------
  trySleep(forced = false) {
    const s = this.stats;
    const p = this.player.pos;
    if (!forced) {
      if (this.player.swimming || WATER_LEVEL - this.terrain.heightAt(p.x, p.z) > 0.2) return this.hint('sleep', "You can't sleep in the water.");
      if (Math.abs(this.player.vel.y) > 2) return;
      if (this.wildlife.wolvesHunting(p, 35)) return this.hint('sleep', "You can't sleep with wolves hunting you!");
      if (s.cond.bleeding > 0.3) return this.hint('sleep', 'You need to stop the bleeding first.');
      if (s.bodyTemp < 34.5) return this.hint('sleep', "You're too cold to sleep. Get warm first.");
      if (s.rest > 92) return this.hint('sleep', "You're not tired.");
    }
    this.sleeping = true;
    this.player.sleeping = true;
    this.sleepStartHealth = s.health;
    this.sleepStart = this.env.totalHours;
    this.ui.toggleInventory(false);
    this.ui.showSleep(true, this.env.clockString(), forced ? 'You collapse from exhaustion…' : 'Sleeping…');
    const where = this.shelterAt(p.x, p.z) ? 'in the lean-to' : this.inv.count('bedroll') ? 'on your bedroll' : 'on the hard ground';
    this.ui.log(`😴 You lie down ${where}.`);
  }

  endSleep(reason) {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.player.sleeping = false;
    this.ui.showSleep(false);
    const hours = this.env.totalHours - this.sleepStart;
    if (reason) this.ui.log(`${reason} (slept ${hours.toFixed(1)}h)`);
  }

  sleepQuality() {
    const p = this.player.pos;
    let q = 6;
    if (this.inv.count('bedroll')) q = 11;
    if (this.shelterAt(p.x, p.z)) q += 3;
    if (this.stats.bodyTemp < 35.5) q *= 0.5;
    if (this.stats.cond.foodPoisoning > 0) q *= 0.6;
    return q;
  }

  updateSleep(gh) {
    const s = this.stats;
    const p = this.player.pos;
    this.ui.showSleep(true, this.env.clockString());
    if (this.input.hit('KeyZ') || this.input.hit('Space')) return this.endSleep('You get up.');
    if (s.rest >= 100) return this.endSleep('☀️ You wake up rested.');
    if (s.health < this.sleepStartHealth - 6) return this.endSleep('You wake up in pain!');
    if (s.bodyTemp < 34) return this.endSleep('🥶 You wake up shivering violently.');
    if (s.food < 4 || s.water < 4) return this.endSleep(s.food < 4 ? 'Hunger wakes you.' : 'Thirst wakes you.');
    // Wolves may find an unprotected sleeper at night
    const fireNear = this.campfires.some((f) => f.lit && Math.hypot(f.x - p.x, f.z - p.z) < 10);
    if (this.env.isNight && !fireNear && Math.random() < gh * (this.shelterAt(p.x, p.z) ? 0.04 : 0.09)) {
      this.wildlife.ambush(p.x, p.z);
      this.sound.howl();
      return this.endSleep('🐺 A growl wakes you — wolves!');
    }
  }

  // ---------- interaction ----------
  handleInteract() {
    const p = this.player.pos;
    const carcass = this.wildlife.nearestCarcass(p, 2.6);
    const fire = this.nearestFire(2.8);
    const shelter = this.shelterAt(p.x, p.z);
    const target = this.target;
    const inv = this.inv;
    let prompt = '';
    let action = null;   // E
    let action2 = null;  // F

    if (carcass) {
      prompt = `[E] Skin the ${carcass.kind}`;
      action = () => {
        const blade = ['axe', 'spear'].find((t) => inv.count(t));
        if (!blade) return this.hint('skin', 'You need a blade (axe or spear) to skin it.');
        carcass.harvested = true;
        this.gain('raw_meat', carcass.sp.meat);
        this.gain('hide', carcass.sp.hide);
        this.wearTool(blade, 2);
        this.sound.hitFlesh();
      };
    } else if (fire) {
      const lines = [];
      if (inv.count('wood') && fire.fuel < MAX_FUEL - 0.5) {
        lines.push(fire.lit ? `[E] Add wood (fuel ${fire.fuel.toFixed(1)}h)` : '[E] Rekindle fire (wood + fibre)');
        action = () => {
          if (!fire.lit) {
            if (!inv.count('fiber')) return this.hint('tinder', 'You need plant fibre as tinder to relight it.');
            inv.remove('fiber');
          }
          inv.remove('wood');
          fire.addFuel(1.2);
          this.sound.chop();
        };
      } else lines.push(fire.lit ? `Fire: ${fire.fuel.toFixed(1)}h of fuel` : 'The fire is out — bring wood');
      const state = fire.meatState;
      if (state && state !== 'cooking') {
        lines.push(`[F] Take ${state === 'burnt' ? 'charred' : 'cooked'} meat`);
        action2 = () => this.takeMeat(fire);
      } else if (fire.boiling && fire.boiling.t >= BOIL_TIME) {
        lines.push('[F] Take boiled water');
        action2 = () => { this.gain('water_clean', fire.boiling.n); fire.boiling = null; this.sound.pickup(); };
      } else if (fire.lit && inv.count('raw_meat') && fire.cooking.length < 4) {
        lines.push(`[F] Put meat on the spit${state ? ` (cooking ${Math.round(fire.cookProgress * 100)}%)` : ''}`);
        action2 = () => {
          while (inv.count('raw_meat') && fire.addMeat()) inv.remove('raw_meat');
          this.updateHeld();
        };
      } else if (fire.lit && inv.count('water_dirty') && !fire.boiling) {
        lines.push('[F] Boil water');
        action2 = () => { const n = inv.count('water_dirty'); inv.remove('water_dirty', n); fire.boiling = { t: 0, n }; };
      } else if (state === 'cooking') lines.push(`Cooking… ${Math.round(fire.cookProgress * 100)}%`);
      else if (fire.boiling) lines.push(`Boiling… ${Math.round(Math.min(1, fire.boiling.t / BOIL_TIME) * 100)}%`);
      prompt = lines.join('   ');
    } else if (target && target.pickup) {
      prompt = `[E] Pick up ${target.kind === 'stick' ? 'stick' : 'stone'}`;
      action = () => {
        this.veg.remove(target, 400);
        this.gain(target.resource, target.amount);
        this.sound.pickup();
      };
    } else if (target && target.kind === 'bush' && target.berries?.ready) {
      prompt = '[E] Pick berries';
      action = () => {
        if (this.veg.pickBerries(target)) { this.gain('berries', 4 + Math.floor(Math.random() * 4)); this.sound.pickup(); }
      };
    } else if (this.canDrink()) {
      const room = inv.waterCapacity - inv.waterCarried;
      prompt = '[E] Drink (untreated)' + (room > 0 ? '   [F] Fill waterskin' : '');
      action = () => {
        if (this.drinkCooldown > 0) return;
        if (this.stats.water > 97) return this.hint('notthirsty', "You're not thirsty.");
        this.drinkCooldown = 1.0;
        this.stats.water = Math.min(100, this.stats.water + 12);
        if (Math.random() < 0.07) this.stats.infectWater(10 + Math.random() * 8);
        this.sound.drink();
      };
      if (room > 0) action2 = () => { this.gain('water_dirty', room); this.sound.drink(); };
    } else if (shelter) {
      prompt = '[E] Sleep in the lean-to';
      action = () => this.trySleep();
    } else if (target) {
      const names = { pine: 'Pine tree', oak: 'Oak tree', birch: 'Birch tree', rock: 'Rock', bush: 'Bush' };
      const verb = target.kind === 'rock' ? 'mine (pickaxe)' : target.kind === 'bush' ? 'cut fibre' : 'chop (axe)';
      prompt = `${names[target.kind]} — [LMB] ${verb}`;
    }

    const id = inv.selectedItem;
    if (!prompt && id) {
      const it = ITEMS[id];
      if (it.food) prompt = `[LMB] Eat ${it.name}`;
      else if (it.water) prompt = `[LMB] Drink ${it.name}`;
      else if (it.treats) prompt = `[LMB] Apply ${it.name}`;
      else if (id === 'bedroll') prompt = '[LMB] Sleep';
      else if (it.placeable) prompt = `[LMB] Place ${it.name}`;
    }
    this.ui.setPrompt(prompt);
    if (this.useCooldown > 0) return;
    if (action && this.input.hit('KeyE')) { this.useCooldown = 0.3; action(); }
    else if (action2 && this.input.hit('KeyF')) { this.useCooldown = 0.3; action2(); }
  }

  takeMeat(fire) {
    const r = fire.takeMeat();
    this.gain('cooked_meat', r.cooked);
    this.gain('burnt_meat', r.burnt);
    this.gain('raw_meat', r.raw);
    this.sound.pickup();
  }

  handlePrimary(dt) {
    const id = this.inv.selectedItem;
    const it = id ? ITEMS[id] : null;
    this.attackCooldown -= dt;
    this.useCooldown -= dt;
    this.drinkCooldown -= dt;

    if ((this.input.mouse.left || this.input.mouse.leftPressed) && this.attackCooldown <= 0) {
      if (it && (it.food || it.water || it.treats || id === 'bedroll')) {
        if (this.input.mouse.leftPressed) { this.useItem(id); this.attackCooldown = 0.6; }
        return;
      }
      if (it && it.placeable) {
        if (this.input.mouse.leftPressed) this.place(id);
        return;
      }
      // Swing
      if (this.stats.stamina < 3) return this.hint('tired', 'Too exhausted to swing.');
      const tool = this.heldTool();
      this.attackCooldown = tool === 'spear' ? 0.85 : tool === 'none' ? 0.55 : 0.7;
      this.attackTimer = 0.0001;
      this.attackApplied = false;
      this.stats.stamina = Math.max(0, this.stats.stamina - (tool === 'none' ? 3 : 6));
      this.sound.swing();
    }

    if (this.attackTimer > 0) {
      this.attackTimer += dt / 0.55;
      if (!this.attackApplied && this.attackTimer > 0.45) {
        this.attackApplied = true;
        this.applyHit();
      }
      if (this.attackTimer >= 1) this.attackTimer = 0;
    }
    this.player.character.attack = this.attackTimer;
    this.player.viewModel.attack = this.attackTimer;
  }

  applyHit() {
    const tool = this.heldTool();
    const [treeDmg, rockDmg, creatureDmg, reach] = TOOL_STATS[tool];
    const weak = (this.stats.stamina < 10 ? 0.5 : 1) * (this.stats.rest < 15 ? 0.75 : 1);
    const a = this.wildlife.hit(this.rayOrigin(), this.player.lookDir(), reach, creatureDmg * weak);
    if (a) {
      this.sound.hitFlesh();
      if (tool !== 'none') this.wearTool(tool);
      if (!a.alive) this.ui.log(`You killed a ${a.kind}. [E] to skin it.`);
      return;
    }
    const o = this.findTarget();
    if (!o) return;
    if (o.pickup) { this.veg.remove(o, 400); this.gain(o.resource, o.amount); this.sound.pickup(); return; }
    if (o.kind === 'rock') {
      this.sound.mine();
      if (rockDmg < 0.5) return this.hint('rock', 'You need a pickaxe to break rock. Look for loose stones on the ground.');
      this.wearTool(tool);
      o.hp -= rockDmg * weak;
      if (Math.random() < 0.5 * rockDmg) this.gain('stone', 1);
      if (o.hp <= 0) { this.veg.remove(o, 1200); this.gain('stone', 2 + Math.floor(o.scale * 2)); }
    } else if (o.kind === 'bush') {
      this.sound.chop();
      o.hp -= 1;
      this.gain('fiber', 1);
      if (tool !== 'none') this.wearTool(tool, 0.5);
      if (o.hp <= 0) this.veg.remove(o, 400);
    } else {
      this.sound.chop();
      if (treeDmg < 0.5) return this.hint('tree', "You can't fell a tree with that. Craft a stone axe; gather fallen sticks for now.");
      this.wearTool(tool);
      o.hp -= treeDmg * weak;
      if (Math.random() < 0.2) this.gain('wood', 1);
      if (o.hp <= 0) {
        this.veg.remove(o, 1500);
        this.gain('wood', 4 + Math.floor(Math.random() * 3 + o.scale * 2));
        this.sound.treeFall();
      }
    }
  }

  place(id) {
    const dir = this.player.lookDir();
    const len = Math.hypot(dir.x, dir.z) || 1;
    const dist = id === 'shelter' ? 3 : 2.2;
    const x = this.player.pos.x + (dir.x / len) * dist;
    const z = this.player.pos.z + (dir.z / len) * dist;
    const y = this.terrain.heightAt(x, z);
    if (y < WATER_LEVEL + 0.3 || this.terrain.slopeAt(x, z) > (id === 'shelter' ? 0.2 : 0.35)) return this.hint('place', "Can't place that here — find flatter, dry ground.");
    if (this.veg.query(x, z, id === 'shelter' ? 1.8 : 1).some((o) => o.radius > 0)) return this.hint('place', 'Too close to something.');
    this.inv.remove(id);
    if (id === 'campfire') {
      this.campfires.push(new Campfire(this.scene, x, y, z));
      this.ui.log('🔥 Fire lit with ~2 hours of fuel. Add wood [E] to keep it burning.');
    } else {
      // Open side faces the player
      const yaw = Math.atan2(this.player.pos.x - x, this.player.pos.z - z);
      this.shelters.push(new Shelter(this.scene, this.textures, x, y, z, yaw));
      this.ui.log('⛺ Lean-to built. Sleep and shelter from rain under it.');
    }
    this.sound.craft();
    this.updateHeld();
  }

  handleKeys() {
    const inp = this.input;
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      if (inp.hit(`Digit${i + 1}`)) { this.inv.selected = i; this.ui.refresh(); this.updateHeld(); }
    }
    if (inp.mouse.wheel) {
      this.inv.selected = (this.inv.selected + inp.mouse.wheel + HOTBAR_SIZE) % HOTBAR_SIZE;
      this.ui.refresh();
      this.updateHeld();
    }
    if (inp.hit('KeyV')) this.player.toggleMode();
    if (inp.hit('KeyZ')) this.trySleep();
    if (inp.hit('KeyM')) { this.sound.setMuted(!this.sound.muted); this.ui.log(this.sound.muted ? 'Sound muted' : 'Sound on'); }
    if (inp.hit('Tab') || inp.hit('KeyI') || (this.ui.inventoryOpen && inp.hit('Escape'))) {
      const open = !this.ui.inventoryOpen && !inp.hit('Escape');
      this.ui.toggleInventory(open);
      inp.enabled = !open;
      if (open) inp.unlock();
      else {
        inp.lock();
        // Browsers may refuse to re-lock without a click: fall back to the pause menu
        setTimeout(() => { if (!inp.locked && !params.has('autoplay')) inp.onLockChange(false); }, 400);
      }
    }
  }

  simulate(dt) {
    const gameDt = this.sleeping ? dt * SLEEP_SPEED : dt;
    const gh = gameDt * 24 / DAY_LENGTH;
    const p = this.player.pos;
    this.startHours ??= this.env.totalHours;

    if (!this.sleeping) {
      this.handleKeys();
      this.player.update(dt, this.input, this.stats);
      this.target = this.findTarget();
      this.handleInteract();
      this.handlePrimary(dt);
    } else {
      this.player.update(dt, this.input, this.stats);
      this.updateSleep(gh);
    }
    this.player.limp = this.stats.cond.sprain > 0;
    this.player.sway = this.stats.rest < 15 || this.stats.cond.foodPoisoning > 0 ? 1 : 0;

    const litFires = this.campfires.filter((f) => f.lit);
    const dmg = this.wildlife.update(dt, this.player, this.env, litFires);
    if (dmg > 0) {
      this.stats.damage(dmg, 'were killed by wolves');
      for (let i = 0; i < this.wildlife.bites; i++) {
        if (Math.random() < 0.55) { this.stats.bleed(0.35); this.hint('bleed', '🩸 The bite tore your skin — you are bleeding!', 2); }
      }
      this.ui.hurt(dmg);
      this.sound.hurt();
      if (this.sleeping) this.endSleep('🐺 You are attacked!');
    }
    this.player.alive = this.stats.alive;

    // Thermal context
    const shelter = this.shelterAt(p.x, p.z);
    const canopy = this.underCanopy(p.x, p.z);
    const depth = WATER_LEVEL - this.terrain.heightAt(p.x, p.z);
    const holdingTorch = this.inv.selectedItem === 'torch';
    const ambient = this.weather.ambient(this.env.time, p.y);
    this.ui.ambient = ambient;
    const speed = this.player.speed;
    const events = this.stats.update(dt, gh, {
      activity: this.player.sprinting ? 'sprint' : speed > 0.6 ? 'walk' : 'idle',
      swimming: this.player.swimming,
      inWater: this.player.swimming || depth > 0.9,
      sleeping: this.sleeping,
      sleepQuality: this.sleepQuality(),
      ambient,
      waterTemp: WATER_TEMP,
      wind: this.weather.wind * (canopy ? 0.5 : 1),
      sheltered: !!shelter,
      rain: this.weather.rain,
      rainExposure: canopy ? 0.35 : 1,
      sun: this.env.daylight * this.weather.cur.sun,
      insulation: 8 + (this.hasCoat ? 10 : 0) + (this.sleeping && this.inv.count('bedroll') ? 6 : 0) + (shelter ? 3 : 0),
      fireHeat: this.fireHeat() + (holdingTorch ? 3 : 0),
      carry: this.inv.weight,
      carryLimit: CARRY_LIMIT,
    });
    for (const e of events) {
      if (e === 'vomit') { this.ui.log('🤢 You throw up.'); this.sound.vomit(); this.ui.hurt(5); }
      if (e === 'collapse' && !this.sleeping) this.trySleep(true);
    }
    if (holdingTorch) this.wearTool('torch', gh * 60);
    for (const m of this.inv.tick(this.env.totalHours)) this.ui.log(`🦴 ${m}`);
    if (!this.stats.alive) this.die();

    this.weather.update(dt, gh, this.camera, !!shelter);
    for (const f of this.campfires) {
      const sheltered = this.shelters.some((s) => s.near(f.x, f.z, 3.5));
      f.update(dt, gh, this.env.elapsed, this.weather.rain, sheltered);
    }
    this.env.update(dt, p, gameDt);
  }

  loop(time) {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.max(0, Math.min(this.timer.getDelta(), 0.05));
    const inp = this.input;

    if (this.running) this.simulate(dt);
    else {
      this.env.update(0, this.player.pos);
      this.player.updateCamera(1);
    }

    const t = this.env.elapsed;
    this.veg.update(dt, t);
    this.grass.update(t, this.camera, this.env, this.scene);
    const fireDist = this.campfires.filter((f) => f.lit).reduce((m, f) => Math.min(m, Math.hypot(f.x - this.player.pos.x, f.z - this.player.pos.z)), Infinity);
    this.sound.update(dt, {
      daylight: this.env.daylight, fireDist, underwater: this.player.headUnderwater,
      wind: this.weather.wind, rain: this.weather.rain, sheltered: !!this.shelterAt(this.player.pos.x, this.player.pos.z),
    });
    this.ui.update(dt, this.stats, this.env, this.player.yaw, this.player.headUnderwater, this.weather);
    this.refreshTimer -= dt;
    if (this.refreshTimer <= 0) { this.refreshTimer = 2; if (!this.ui.inventoryOpen) this.ui.refresh(); }

    this.renderer.render(this.scene, this.camera);
    inp.endFrame();
  }
}

// Let the loading text paint before the heavy world generation
requestAnimationFrame(() => setTimeout(() => {
  try {
    window.game = new Game();
  } catch (e) {
    document.getElementById('loading').textContent = 'Failed to start: ' + e.message;
    throw e;
  }
}, 30));
