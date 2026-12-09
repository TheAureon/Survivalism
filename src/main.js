import * as THREE from 'three';
import { createTextures } from './world/textures.js';
import { Terrain, WATER_LEVEL } from './world/terrain.js';
import { Environment } from './world/environment.js';
import { Vegetation } from './world/vegetation.js';
import { Grass } from './world/grass.js';
import { Campfire } from './world/campfire.js';
import { Player } from './entities/player.js';
import { Wildlife } from './entities/animals.js';
import { Input } from './input.js';
import { Inventory, ITEMS, TOOL_STATS, HOTBAR_SIZE } from './items.js';
import { Survival } from './survival.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { mulberry32 } from './noise.js';

const SEED = 20261209;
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
    this.veg = new Vegetation(this.scene, this.terrain, this.textures, SEED + 1);
    this.grass = new Grass(this.scene, this.terrain, low ? { count: 40000, half: 30 } : undefined);
    if (low) this.env.sun.shadow.mapSize.set(1024, 1024);
    this.spawnPoint = this.terrain.findSpawn(rand);
    // Clear a small area around spawn so the player does not start inside a tree
    for (const o of this.veg.query(this.spawnPoint.x, this.spawnPoint.z, 3)) if (o.radius > 0) this.veg.remove(o, 1e9);

    this.player = new Player(this.scene, this.camera, this.terrain, this.veg, this.spawnPoint);
    this.wildlife = new Wildlife(this.scene, this.terrain, this.veg, SEED + 2);
    this.campfires = [];
    this.player.extraCollide = (pos, rad) => {
      for (const f of this.campfires) {
        const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz), m = rad + f.radius;
        if (d < m && d > 1e-5) { pos.x = f.x + (dx / d) * m; pos.z = f.z + (dz / d) * m; }
      }
    };

    this.input = new Input(this.canvas);
    this.inv = new Inventory();
    this.stats = new Survival();
    this.ui = new UI(this.inv);
    this.sound = new Sound();
    this.ui.onCraft = (recipe) => {
      if (this.inv.craft(recipe)) {
        this.sound.craft();
        this.ui.log(`Crafted ${ITEMS[recipe.out].icon} ${ITEMS[recipe.out].name}`);
        this.updateOutfit();
      }
    };

    this.player.onStep = (surface, running) => this.sound.step(surface, running);
    this.player.onLand = (fall) => {
      if (fall > 5.5) {
        const dmg = (fall - 5.5) * 9;
        this.stats.damage(dmg, 'fell to their death');
        this.ui.hurt(dmg);
        this.sound.hurt();
      }
    };

    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.attackApplied = true;
    this.useCooldown = 0;
    this.target = null;
    this.running = false;
    this.timer = new THREE.Timer();
    this.timer.connect?.(document);
    this.hasCoat = false;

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
    document.getElementById('death').classList.add('hidden');
    this.ui.log('You wake up on the shore again…');
    this.input.lock();
    if (params.has('autoplay')) this.running = true;
  }

  die() {
    this.running = false;
    document.getElementById('death-cause').textContent = `You ${this.stats.cause || 'died'}. Survived until day ${this.env.day}.`;
    document.getElementById('death').classList.remove('hidden');
    this.input.unlock();
  }

  // ---------- interaction ----------
  rayOrigin() {
    const p = this.player.pos;
    return new THREE.Vector3(p.x, p.y + 1.6, p.z);
  }

  findTarget() {
    const origin = this.rayOrigin();
    const dir = this.player.lookDir();
    const tool = TOOL_STATS[this.heldTool()] || TOOL_STATS.none;
    const reach = tool[3] + 0.6;
    let best = null, bestT = Infinity;
    for (const o of this.veg.query(origin.x, origin.z, reach + 3, [])) {
      let t = Infinity;
      if (o.kind === 'pine' || o.kind === 'oak' || o.kind === 'birch') {
        // ray vs vertical cylinder (XZ projection)
        const hx = dir.x, hz = dir.z, hl = Math.hypot(hx, hz) || 1e-6;
        const ox = o.x - origin.x, oz = o.z - origin.z;
        const th = (ox * hx + oz * hz) / hl; // horizontal distance along ray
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
    this.inv.add(id, n);
    this.ui.log(`+${n} ${ITEMS[id].icon} ${ITEMS[id].name}`);
  }

  handleInteract() {
    const p = this.player.pos;
    const carcass = this.wildlife.nearestCarcass(p, 2.6);
    const fire = this.nearestFire(2.8);
    const target = this.target;
    let prompt = '';
    let action = null;

    if (carcass) {
      prompt = `[E] Skin the ${carcass.kind}`;
      action = () => {
        carcass.harvested = true;
        this.gain('raw_meat', carcass.sp.meat);
        this.gain('hide', carcass.sp.hide);
        this.sound.hitFlesh();
      };
    } else if (fire && this.inv.count('raw_meat') > 0) {
      prompt = `[E] Cook meat (${this.inv.count('raw_meat')})`;
      action = () => {
        const n = this.inv.count('raw_meat');
        this.inv.remove('raw_meat', n);
        this.gain('cooked_meat', n);
        this.sound.craft();
      };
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
        if (this.veg.pickBerries(target)) { this.gain('berries', 3); this.sound.pickup(); }
      };
    } else if (this.canDrink()) {
      prompt = '[E] Drink water';
      action = () => {
        this.stats.water = Math.min(100, this.stats.water + 18);
        this.sound.drink();
      };
    } else if (target) {
      const names = { pine: 'Pine tree', oak: 'Oak tree', birch: 'Birch tree', rock: 'Rock', bush: 'Bush' };
      const verb = target.kind === 'rock' ? 'mine' : target.kind === 'bush' ? 'gather fibre' : 'chop';
      prompt = `${names[target.kind]} — [LMB] ${verb}`;
    }

    const id = this.inv.selectedItem;
    if (!prompt && id) {
      const it = ITEMS[id];
      if (it.food || it.health) prompt = `[LMB] ${id === 'bandage' ? 'Use' : 'Eat'} ${it.name}`;
      else if (it.placeable) prompt = `[LMB] Place ${it.name}`;
    }
    this.ui.setPrompt(prompt);
    if (action && this.input.hit('KeyE') && this.useCooldown <= 0) {
      this.useCooldown = 0.35;
      action();
    }
  }

  handlePrimary(dt) {
    const id = this.inv.selectedItem;
    const it = id ? ITEMS[id] : null;
    this.attackCooldown -= dt;
    this.useCooldown -= dt;

    if ((this.input.mouse.left || this.input.mouse.leftPressed) && this.attackCooldown <= 0) {
      if (it && (it.food || it.health) && !it.tool) {
        if (this.input.mouse.leftPressed) {
          this.inv.remove(id);
          if (it.food) this.stats.food = Math.min(100, this.stats.food + it.food);
          if (it.water) this.stats.water = Math.min(100, this.stats.water + it.water);
          if (it.health > 0) this.stats.health = Math.min(100, this.stats.health + it.health);
          if (it.health < 0) { this.stats.damage(-it.health, 'got food poisoning'); this.ui.hurt(10); this.ui.log('That raw meat did not agree with you…'); }
          id === 'bandage' ? this.sound.pickup() : this.sound.eat();
          this.attackCooldown = 0.6;
          this.updateHeld();
        }
        return;
      }
      if (it && it.placeable) {
        if (this.input.mouse.leftPressed) this.placeCampfire();
        return;
      }
      // Swing
      const tool = this.heldTool();
      this.attackCooldown = tool === 'spear' ? 0.8 : tool === 'none' ? 0.5 : 0.65;
      this.attackTimer = 0.0001;
      this.attackApplied = false;
      this.stats.stamina = Math.max(0, this.stats.stamina - 4);
      this.sound.swing();
    }

    if (this.attackTimer > 0) {
      const dur = this.attackCooldown > 0 ? 0.55 : 0.55;
      this.attackTimer += dt / dur;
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
    const tired = this.stats.stamina < 5 ? 0.5 : 1;
    const a = this.wildlife.hit(this.rayOrigin(), this.player.lookDir(), reach, creatureDmg * tired);
    if (a) {
      this.sound.hitFlesh();
      if (!a.alive) this.ui.log(`You killed a ${a.kind}. [E] to skin it.`);
      return;
    }
    const o = this.findTarget();
    if (!o || o.pickup) {
      if (o && o.pickup) { this.veg.remove(o, 400); this.gain(o.resource, o.amount); this.sound.pickup(); }
      return;
    }
    if (o.kind === 'rock') {
      this.sound.mine();
      o.hp -= rockDmg * tired;
      if (rockDmg >= 1 || Math.random() < 0.35) this.gain('stone', 1);
      if (o.hp <= 0) { this.veg.remove(o, 900); this.gain('stone', 2); }
    } else if (o.kind === 'bush') {
      this.sound.chop();
      o.hp -= 1;
      this.gain('fiber', 1);
      if (o.hp <= 0) this.veg.remove(o, 300);
    } else {
      this.sound.chop();
      o.hp -= treeDmg * tired;
      if (treeDmg >= 1 && Math.random() < 0.6) this.gain('wood', 1);
      if (o.hp <= 0) {
        this.veg.remove(o, 900);
        this.gain('wood', 3 + Math.floor(Math.random() * 3));
        this.sound.treeFall();
      }
    }
  }

  placeCampfire() {
    const dir = this.player.lookDir();
    const len = Math.hypot(dir.x, dir.z) || 1;
    const x = this.player.pos.x + (dir.x / len) * 2.2;
    const z = this.player.pos.z + (dir.z / len) * 2.2;
    const y = this.terrain.heightAt(x, z);
    if (y < WATER_LEVEL + 0.3 || this.terrain.slopeAt(x, z) > 0.35) { this.ui.log('Cannot place a fire here.'); return; }
    if (this.veg.query(x, z, 1).some((o) => o.radius > 0)) { this.ui.log('Too close to something.'); return; }
    this.inv.remove('campfire');
    this.campfires.push(new Campfire(this.scene, x, y, z));
    this.ui.log('Campfire lit. Stay close to keep warm.');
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

  loop(time) {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const inp = this.input;

    if (this.running) {
      this.handleKeys();
      this.player.update(dt, inp, this.stats);
      this.target = this.findTarget();
      this.handleInteract();
      this.handlePrimary(dt);

      const fire = this.nearestFire(6.5);
      const dmg = this.wildlife.update(dt, this.player, this.env, this.campfires);
      if (dmg > 0) {
        this.stats.damage(dmg, 'were killed by wolves');
        this.ui.hurt(dmg);
        this.sound.hurt();
      }
      this.player.alive = this.stats.alive;
      const depth = WATER_LEVEL - this.terrain.heightAt(this.player.pos.x, this.player.pos.z);
      this.stats.update(dt, {
        sprinting: this.player.sprinting,
        swimming: this.player.swimming,
        night: this.env.isNight,
        nearFire: !!fire,
        hasCoat: this.hasCoat,
        inWater: depth > 0.8,
        torch: this.inv.selectedItem === 'torch',
      });
      if (!this.stats.alive) this.die();
      this.env.update(dt, this.player.pos);
    } else {
      this.env.update(0, this.player.pos);
      this.player.updateCamera(1);
    }

    const t = this.env.elapsed;
    this.veg.update(dt, t);
    this.grass.update(t, this.camera, this.env, this.scene);
    for (const f of this.campfires) f.update(dt, t);
    const fireDist = this.campfires.reduce((m, f) => Math.min(m, Math.hypot(f.x - this.player.pos.x, f.z - this.player.pos.z)), Infinity);
    this.sound.update(dt, { daylight: this.env.daylight, fireDist, underwater: this.player.headUnderwater });
    this.ui.update(dt, this.stats, this.env, this.player.yaw, this.player.headUnderwater);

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
