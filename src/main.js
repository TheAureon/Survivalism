import * as THREE from 'three';
import './world/matte.js';
import { loadModels } from './assets/assets.js';
import { createTextures } from './world/textures.js';
import { Terrain, WATER_LEVEL, WORLD_SIZE, TERRAIN_N } from './world/terrain.js';
import { Environment, DAY_LENGTH } from './world/environment.js';
import { Vegetation } from './world/vegetation.js';
import { Grass } from './world/grass.js';
import { Campfire, MAX_FUEL, BOIL_TIME } from './world/campfire.js';
import { Shelter } from './world/shelter.js';
import { Workbench, Cabin } from './world/homestead.js';
import { Raft } from './world/raft.js';
import { Fish } from './entities/fish.js';
import { WorldMap } from './world/map.js';
import { Decor } from './world/decor.js';
import { Music } from './music.js';
import { Glints } from './world/glint.js';
import { Tutorial } from './tutorial.js';
import { Ambient } from './world/ambient.js';
import { Islets } from './world/islets.js';
import { Voyage, STAGES, SPECIAL } from './world/voyage.js';
import { Events } from './world/events.js';
import { Ruins } from './world/ruins.js';
import { Flotsam, TIERS } from './world/flotsam.js';
import { Site, buildGhost } from './world/sites.js';
import { Snare, DryingRack, Chest, DRY_HOURS, RACK_SLOTS } from './world/camp.js';
import { Weather } from './world/weather.js';
import { Grade } from './world/grade.js';
import { TitleScene } from './world/titlescene.js';

const TITLE_TIME = 0.712; // the title screen is always shown in the golden hour
// Title shots take turns, each held for a few minutes; ?shot=name pins one
const TITLE_SHOTS = ['shore', 'aerial', 'camp', 'orbit'];
const TITLE_SHOT_PIN = new URLSearchParams(location.search).get('shot');
const TITLE_HOLD = 240; // seconds per shot
import { Player } from './entities/player.js';
import { Wildlife } from './entities/animals.js';
import { Input } from './input.js';
import { TOUCH, TouchControls } from './touch.js';
import { createItemMesh } from './entities/tools.js';
import { Inventory, ITEMS, RECIPES, REPAIRS, TOOL_STATS, QUICK_SLOTS, CARRY_LIMIT, spoil, createItem } from './items.js';
import { GroundItems } from './world/ground.js';
import { buildIcons } from './icons.js';
import { Survival } from './survival.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { mulberry32 } from './noise.js';
import { Lore, PAGES, BEACON_WOOD } from './world/lore.js';
import { readSave, writeSave, deleteSave, applySave, describeSave } from './save.js';
import { Goals, GOALS } from './goals.js';

// How forgiving the island is. 'Realistic' is the game as designed.
export const DIFFICULTY = {
  relaxed: { name: 'Relaxed', needs: 0.6, cold: 0.6, damage: 0.6, fail: 0.6, wolves: 0.5 },
  realistic: { name: 'Realistic', needs: 1, cold: 1, damage: 1, fail: 1, wolves: 1 },
  harsh: { name: 'Harsh', needs: 1.3, cold: 1.3, damage: 1.4, fail: 1.25, wolves: 1.6 },
};
const DIFF_ORDER = ['relaxed', 'realistic', 'harsh'];
// Crafting skill ranks, by the skill value at which each begins
const RANKS = [[0, 'Novice'], [0.12, 'Handy'], [0.3, 'Skilled'], [0.5, 'Practised'], [0.7, 'Expert'], [0.85, 'Master']];
const rankOf = (s) => RANKS.reduce((r, [min, name], i) => (s >= min ? i : r), 0);
import { Juice } from './juice.js';
import { Chronicle, FEATS } from './chronicle.js';

const AUTOSAVE_EVERY = 90; // real seconds

const SEED = 20261209;
const SLEEP_SPEED = 40; // game time runs this many times faster while asleep
const CRAFT_SPEED = 12; // ...and while you're busy crafting
const BLADES = ['iron_knife', 'knife', 'flake', 'iron_axe', 'axe', 'spear']; // best cutting tool first
// An iron tool does any job its stone version does
const BETTER = { axe: 'iron_axe', pickaxe: 'iron_pickaxe', knife: 'iron_knife' };
// Throwable items: launch speed (m/s), damage at full speed, sharp point?
const ARROW = { speed: 52, dmg: 30, sharp: true };
const THROWN = { spear: { speed: 24, dmg: 34, sharp: true }, stone: { speed: 19, dmg: 9, sharp: false }, flake: { speed: 15, dmg: 5, sharp: true } };
const BITE = 13;
const NO_DISMANTLE = new Set(['bandage', 'torch', 'cordage', 'flake', 'leather']);
const WATER_TEMP = 13; // °C
const TREES = new Set(['pine', 'oak', 'birch']);
const params = new URLSearchParams(location.search);
const _up = new THREE.Vector3(0, 1, 0);

function fmtMinutes(m) {
  m = Math.ceil(m);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim() : `${m} min`;
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    // Phones and tablets start on low quality; ?quality=high overrides it
    const low = params.get('quality') === 'low' || (TOUCH && params.get('quality') !== 'high');
    r.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, 1.5));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    // Neutral keeps hues true (ACES turns greens yellow); the grade adds the look
    r.toneMapping = THREE.NeutralToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 5000);
    this.scene.add(this.camera);
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      r.setSize(window.innerWidth, window.innerHeight);
      this.grade?.setSize(window.innerWidth, window.innerHeight);
    });

    const rand = mulberry32(SEED);
    this.textures = createTextures(SEED);
    const ani = r.capabilities.getMaxAnisotropy();
    for (const t of Object.values(this.textures)) t.anisotropy = Math.min(8, ani);

    this.terrain = new Terrain(SEED, this.textures);
    this.scene.add(this.terrain.mesh);
    this.env = new Environment(r, this.scene, this.textures);
    this.env.setTerrain(this.terrain.heightTexture, WORLD_SIZE, TERRAIN_N);
    this.grade = new Grade(r, this.scene, this.camera, { low });
    this.env.sun.shadow.camera.layers.enable(1); // first-person body still casts a shadow
    if (params.has('time')) this.env.time = parseFloat(params.get('time'));
    this.weather = new Weather(this.scene, params.get('weather') || 'clear');
    this.env.weather = this.weather;
    this.veg = new Vegetation(this.scene, this.terrain, this.textures, SEED + 1);
    this.decor = new Decor(this.scene, this.terrain, this.veg, SEED + 7);
    this.ambient = new Ambient(this.scene, this.terrain);
    this.grass = new Grass(this.scene, this.terrain, low ? { count: 40000, half: 30 } : undefined);
    // Things you can pick up lie in small bare patches, so they can be seen
    this.grass.clearAround(this.veg.objects.filter((o) => o.pickup).map((o) => [o.x, o.z]));
    this.glints = new Glints(this.scene, this.veg);
    if (low) this.env.sun.shadow.mapSize.set(1024, 1024);
    // The story places the wreck, a dead castaway's camp and the summit beacon;
    // you come ashore on the beach beside the wreck
    this.lore = new Lore(this.scene, this.terrain, this.veg, SEED + 5, this.terrain.findSpawn(rand));
    this.islets = new Islets(this.scene, this.terrain, this.textures);
    // Pell's unfinished boat up the beach, and Marlow's note about it
    this.voyage = new Voyage(this.scene, this.terrain, this.lore);
    this.events = new Events(this);
    this.ruins = new Ruins(this.scene, this.terrain, this.veg, this.lore, SEED + 19);
    this.lore.clear(this.voyage.x, this.voyage.z, 5);
    this.lore.placeNote('boat', this.voyage.notePos.x, this.voyage.notePos.z, 'stone');
    this.flotsam = new Flotsam(this.scene, this.terrain);
    this.fish = new Fish(this.scene, this.terrain);
    this.map = new WorldMap(this.terrain);
    this.spawnPoint = this.lore.landing.clone();
    // Clear a small area around spawn so the player does not start inside a tree
    for (const o of this.veg.query(this.spawnPoint.x, this.spawnPoint.z, 3)) if (o.radius > 0) this.veg.remove(o, 1e9);

    this.player = new Player(this.scene, this.camera, this.terrain, this.veg, this.spawnPoint);
    this.wildlife = new Wildlife(this.scene, this.terrain, this.veg, SEED + 2);
    this.campfires = [];
    this.shelters = [];
    this.benches = [];
    this.rafts = [];
    this.player.extraCollide = (pos, rad) => {
      for (const s of this.shelters) s.collide?.(pos, rad);
      for (const b of this.benches) {
        const dx = pos.x - b.x, dz = pos.z - b.z, d = Math.hypot(dx, dz), m = rad + b.radius;
        if (d < m && d > 1e-5) { pos.x = b.x + (dx / d) * m; pos.z = b.z + (dz / d) * m; }
      }
      for (const f of this.campfires) {
        const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz), m = rad + f.radius;
        if (d < m && d > 1e-5) { pos.x = f.x + (dx / d) * m; pos.z = f.z + (dz / d) * m; }
      }
    };

    this.input = new Input(this.canvas);
    if (TOUCH) this.touch = new TouchControls(this.input);
    this.ground = new GroundItems(this.scene, this.terrain);
    this.inv = new Inventory();
    this.inv.now = this.env.totalHours;
    this.inv.onOverflow = (it) => {
      this.ground.drop(it, this.player.pos.x, this.player.pos.z);
      this.hint('full', `No room to carry the ${ITEMS[it.id].name} — it's on the ground.`, 1);
    };
    this.stats = new Survival();
    buildIcons();
    this.ui = new UI(this.inv);
    this.setupStory();
    this.wearDefaultHat();
    this.sound = new Sound();
    this.music = new Music(this.sound);
    // Browsers keep sound off until the first click or key press: on the
    // title, that first touch starts the ambience and the music
    const unlock = () => { this.sound.init(); this.music.start(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    this.juice = new Juice(this.scene, this.camera);
    this.setupChronicle();
    const uiChange = this.inv.onChange;
    this.inv.onChange = () => { uiChange(); this.updateHeld(); this.updateOutfit(); };
    this.crafting = null;
    this.skill = 0; // crafting experience, 0..1 (kept through death)
    this.rank = 0;
    this.made = new Set(); // things crafted or built, for the goals
    this.felled = 0;
    this.goals = new Goals();
    this.tutorial = new Tutorial(this);
    this.difficulty = DIFFICULTY[localStorage.getItem('landfall-difficulty')] ? localStorage.getItem('landfall-difficulty') : 'realistic';
    this.swap = null;
    this.ui.available = (id) => this.inv.count(id) + this.groundCount(id);
    this.ui.nearby = () => this.ground.near(this.player.pos.x, this.player.pos.z, 2.5);
    this.ui.onCraft = (recipe) => this.startCraft(recipe);
    this.recipes = RECIPES; // handy for tools and tests
    this.ui.onRepair = (item) => this.startRepair(item);
    this.ui.onDismantle = (item) => this.startDismantle(item);
    this.ui.recipeStatus = (r) => this.recipeStatus(r);
    this.ui.craftInfo = () => ({ skill: this.skill, light: this.hasLight(), fire: this.nearLitFire() });
    this.ui.canRepair = (item) => this.repairStatus(item);
    this.ui.canDismantle = (item) => this.canDismantle(item);
    this.ui.onUse = (item) => this.useItem(item);
    this.ui.onDrop = (item) => this.dropItem(item);
    this.ui.onTake = (g, target, x, y, rot) => this.takeGround(g, target, x, y, rot);
    this.weather.onChange = (st) => this.ui.log(`The weather turns: ${st.name.toLowerCase()}`);
    this.weather.onForecast = (text) => { if (this.started) this.ui.log(text); };

    this.player.onSplash = (big) => this.sound.splash?.(big);
    this.player.onStep = (surface, running) => this.sound.step(surface === 'ground' ? this.groundSurface() : surface, running);
    this.player.onScrape = () => { this.sound.thud(); this.juice.shake(0.12); };
    this.veg.onTreeLand = (o) => {
      const d = Math.hypot(o.x - this.player.pos.x, o.z - this.player.pos.z);
      if (d > 40) return;
      this.sound.thud();
      this.juice.shake(0.45 * (1 - d / 40));
    };
    this.player.onLand = (fall) => {
      if (fall > 3.2 && Math.random() < (fall - 3.2) / 2.5) {
        this.stats.sprain(10 + Math.random() * 10);
        this.ui.log('You landed badly and sprained your ankle.');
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
    this.attackPower = 1;
    this.charge = null;     // LMB held: { t, wind } winding up a swing
    this.blocking = false;
    this.aiming = false;
    this.guard = 0;         // 0..1 guard/aim pose blend
    this.projectiles = [];  // thrown items in flight
    this.sites = [];        // structures being built
    this.snares = [];
    this.racks = [];
    this.chests = [];
    this.openChest = null;  // the storage chest shown in the inventory
    this.draw = 0;          // 0..1 how far the bow is drawn
    this.placing = null;    // { r, ghost } while choosing where to build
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
    this.updateOutfit();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setupMenus() {
    const menu = document.getElementById('menu');
    const play = document.getElementById('play');
    const nav = document.getElementById('title-nav');
    menu.classList.remove('loading');
    document.getElementById('loading').classList.add('hidden');
    nav.classList.remove('hidden');
    this.started = false;
    this.titleTime = 0;
    // Before the first start the camera flies over the island and the
    // survivor stands visible on the shore
    this.player.character.setLayer(0);
    this.player.viewModel.group.visible = false;

    const buttons = nav.querySelectorAll('button[data-panel]');
    const closePanels = () => {
      for (const b of buttons) b.classList.remove('active');
      for (const el of menu.querySelectorAll('.title-panel')) el.classList.remove('open');
    };
    for (const btn of buttons) {
      btn.onclick = () => {
        const panel = document.getElementById('panel-' + btn.dataset.panel);
        const open = !panel.classList.contains('open');
        closePanels();
        if (open) { panel.classList.add('open'); btn.classList.add('active'); }
      };
    }
    const start = () => {
      closePanels();
      if (!this.started) {
        this.started = true;
        this.exitTitleLook();
        if (!params.has('autoplay') && !this.loaded) this.playIntro();
        if (!this.loaded) this.grantKeepsakes();
        this.player.setMode(this.player.mode);
        this.player.updateCamera(1);
        this.refreshSaveMenu();
      }
    };
    play.onclick = () => { this.sound.init(); this.music.start(); this.input.lock(); };
    const newGame = document.getElementById('newgame');
    newGame.onclick = () => {
      // Two clicks: the first asks, the second erases the save
      if (!newGame.classList.contains('confirm')) {
        newGame.classList.add('confirm');
        newGame.textContent = 'New game: click again to erase your save';
        return;
      }
      deleteSave();
      this.saveData = null;
      if (this.started || this.loaded) { location.reload(); return; }
      this.refreshSaveMenu();
    };
    document.getElementById('savegame').onclick = () => {
      const btn = document.getElementById('savegame');
      btn.textContent = this.saveGame() ? 'Saved' : 'Could not save';
      setTimeout(() => { btn.textContent = 'Save game'; }, 1500);
      this.refreshSaveMenu();
    };
    const diffBtn = document.getElementById('difficulty');
    this.refreshDifficulty = () => { diffBtn.textContent = `Difficulty: ${this.diff.name}`; };
    diffBtn.onclick = () => {
      this.difficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(this.difficulty) + 1) % DIFF_ORDER.length];
      try { localStorage.setItem('landfall-difficulty', this.difficulty); } catch { /* storage unavailable */ }
      this.refreshDifficulty();
    };
    // HUD look: field journal, angular plates or clean
    const HUD_STYLES = [['journal', 'Field journal'], ['plates', 'Angular plates'], ['clean', 'Clean']];
    const hudBtn = document.getElementById('hudstyle');
    let hudStyle = 'journal';
    try { hudStyle = localStorage.getItem('landfall-hud') || 'journal'; } catch { /* storage unavailable */ }
    const applyHud = () => {
      const hud = document.getElementById('hud');
      for (const [k] of HUD_STYLES) { hud.classList.toggle(k, k === hudStyle); document.body.classList.toggle(`hud-${k}`, k === hudStyle); }
      hudBtn.textContent = `HUD: ${(HUD_STYLES.find(([k]) => k === hudStyle) || HUD_STYLES[0])[1]}`;
      this.ui._compassHalf = 0;
    };
    const tutBtn = document.getElementById('tutoggle');
    const showTut = () => { tutBtn.textContent = `Tutorial: ${this.tutorial.enabled ? 'On' : 'Off'}`; };
    showTut();
    tutBtn.onclick = () => { this.tutorial.setEnabled(!this.tutorial.enabled); showTut(); };
    hudBtn.onclick = () => {
      const i = HUD_STYLES.findIndex(([k]) => k === hudStyle);
      hudStyle = HUD_STYLES[(i + 1) % HUD_STYLES.length][0];
      try { localStorage.setItem('landfall-hud', hudStyle); } catch { /* storage unavailable */ }
      applyHud();
    };
    applyHud();
    document.getElementById('respawn').onclick = () => this.respawn();
    document.getElementById('loadsave').onclick = () => location.reload();
    this.saveData = readSave();
    this.refreshSaveMenu();
    // A saved game is loaded straight away, so the title screen shows your island
    if (this.saveData && !params.has('new')) this.loadGame(this.saveData);
    this.refreshDifficulty();
    this.updateGoals();
    this.enterTitleLook();
    requestAnimationFrame(() => menu.classList.add('ready'));
    window.addEventListener('pagehide', () => this.autoSave());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoSave(); });
    document.getElementById('ending-continue').onclick = () => {
      document.getElementById('ending').classList.add('gone');
      this.ended = false;
      this.autoSave();
      this.ui.showHud(true);
      this.sound.init();
      this.input.lock();
      if (params.has('autoplay')) this.running = true;
    };
    this.input.onLockChange = (locked) => {
      if (locked) {
        start();
        this.input.enabled = true;
        menu.classList.add('gone');
        this.ui.toggleInventory(false);
        this.ui.showHud(true);
        this.running = true;
      } else if (!this.ui.inventoryOpen && !this.ui.journalOpen && !this.ui.mapOpen && this.stats.alive && !this.ended) {
        menu.classList.remove('gone');
        menu.classList.add('paused');
        menu.querySelector('.eyebrow').textContent = 'Paused';
        play.textContent = 'Resume';
        this.ui.showHud(false);
        this.titleClock();
        this.running = false;
        this.autoSave();
        this.refreshSaveMenu();
      }
    };
    // If pointer lock is unavailable (e.g. automated testing) allow ?autoplay
    if (params.has('autoplay')) {
      start();
      this.input.locked = true;
      menu.classList.add('gone');
      this.ui.showHud(true);
      this.running = true;
    }
  }

  // The title screen borrows a clear golden-hour evening; the real time and
  // weather come back when play starts
  enterTitleLook() {
    const W = this.weather;
    this.titleReal = { time: this.env.time, cur: { ...W.cur }, wet: W.groundWet, snow: W.snowLine };
    W.groundWet = 0;
    W.snowLine = 140;
    this.titleShot = TITLE_SHOTS.includes(TITLE_SHOT_PIN) ? TITLE_SHOT_PIN : TITLE_SHOTS[0];
    this.titleHold = 0;
    this.env.time = this.titleShotTime();
    Object.assign(W.cur, { cloud: 0.3, rain: 0, wind: 2, fog: 0.8, sun: 1 });
    this.env.envTimer = 0;
    this.titleScene = new TitleScene(this.scene);
  }

  exitTitleLook() {
    if (!this.titleReal) return;
    this.env.time = this.titleReal.time;
    Object.assign(this.weather.cur, this.titleReal.cur);
    this.weather.groundWet = this.titleReal.wet;
    this.weather.snowLine = this.titleReal.snow;
    this.env.envTimer = 0;
    this.titleReal = null;
    this.titleScene.visible = false;
  }

  nextTitleShot() {
    const menu = document.getElementById('menu');
    this.titleCut = true;
    menu.classList.add('cut');
    setTimeout(() => {
      this.titleShot = TITLE_SHOTS[(TITLE_SHOTS.indexOf(this.titleShot) + 1) % TITLE_SHOTS.length];
      this.titleHold = 0;
      this.titleTime = 0;
      if (!this.started) { this.env.time = this.titleShotTime(); this.env.envTimer = 0; }
      menu.classList.remove('cut');
      this.titleCut = false;
    }, 1100);
  }

  // Golden hour, morning or evening, whichever puts the low sun where the shot looks
  titleShotTime() {
    if (this.titleShot === 'aerial') return 0.66; // a little higher sun to light the whole island
    if (this.titleShot !== 'shore') return TITLE_TIME;
    // Evening sun sits toward -x, morning sun toward +x
    return this.lore.seaward.x < 0 ? 0.716 : 0.284;
  }

  updateTitleCamera(dt) {
    // Every few minutes, fade through black to the next shot
    this.titleHold += dt;
    if (!TITLE_SHOT_PIN && this.titleHold > TITLE_HOLD && !this.titleCut) this.nextTitleShot();
    this.titleScene.points.visible = this.titleShot !== 'aerial';
    if (this.titleShot === 'orbit') return this.titleOrbit(dt);
    this.titleTime += dt;
    const t = this.titleTime, L = this.lore, cam = this.camera;
    const sp = this.loaded ? this.player.pos : this.spawnPoint;
    const H = (x, z) => Math.max(this.terrain.heightAt(x, z), WATER_LEVEL);
    // The player update doesn't run here, so stand the survivor in place
    this.player.character.root.position.set(sp.x, this.terrain.heightAt(sp.x, sp.z), sp.z);
    let focus;
    if (this.titleShot === 'aerial') {
      // High over the archipelago, circling slowly with every island below
      const a = 2.2 + t * 0.012, r = 900, x = Math.cos(a) * r, z = Math.sin(a) * r;
      cam.position.set(x, 680, z);
      cam.lookAt(Math.cos(a) * 60, -60, Math.sin(a) * 60);
      cam.rotateY(0.3);
      this.player.character.root.position.set(sp.x, this.terrain.heightAt(sp.x, sp.z), sp.z);
      focus = sp;
    } else if (this.titleShot === 'shore') {
      // Low on the sand behind the survivor, out past the wreck to the sun on the water
      const s = L.seaward, a = L.along;
      const back = 7 + Math.sin(t * 0.03) * 1.2, side = 3 + Math.sin(t * 0.017) * 1.5;
      const x = sp.x - s.x * back - a.x * side, z = sp.z - s.z * back - a.z * side;
      cam.position.set(x, H(x, z) + 1.9 + Math.sin(t * 0.05) * 0.15, z);
      // Aim beyond the survivor, then pan so they stand right of the title text
      cam.lookAt(sp.x + s.x * 80 + a.x * side * 0.4, 4, sp.z + s.z * 80 + a.z * side * 0.4);
      cam.rotateY(0.2);
      const yaw = Math.atan2(s.x, s.z);
      this.player.character.root.rotation.y = yaw;
      focus = sp;
    } else {
      // The old camp: Marlow's lean-to and cold fire ring among the trees
      const C = L.camp, a = 0.8 + Math.sin(t * 0.025) * 0.35, r = 9;
      const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      cam.position.set(x, H(x, z) + 2.2, z);
      cam.lookAt(C.x, C.y + 1.0, C.z);
      cam.rotateY(0.34);
      focus = C;
    }
    this.titleScene.update(dt, focus, this.terrain.heightAt(focus.x, focus.z), cam);
  }

  // Slow cinematic drift around the survivor, looking into the low sun
  titleOrbit(dt) {
    this.titleTime += dt;
    const sp = this.loaded ? this.player.pos : this.spawnPoint;
    this.player.character.root.position.set(sp.x, this.terrain.heightAt(sp.x, sp.z), sp.z);
    const t = this.titleTime;
    const sun = this.env.sunDir;
    const ang = Math.atan2(-sun.z, -sun.x) + 0.35 + Math.sin(t * 0.021) * 0.3;
    const r = 44 + Math.sin(t * 0.05) * 6;
    const x = sp.x + Math.cos(ang) * r, z = sp.z + Math.sin(ang) * r;
    const ground = Math.max(this.terrain.heightAt(x, z), WATER_LEVEL);
    const y = Math.max(ground + 14, this.terrain.heightAt(sp.x, sp.z) + 20) + Math.sin(t * 0.07) * 1.5;
    const cam = this.camera;
    cam.position.set(x, y, z);
    // Look past the survivor so they sit off-centre, right of the title text
    const look = new THREE.Vector3(sp.x, this.terrain.heightAt(sp.x, sp.z) + 1.2, sp.z);
    cam.lookAt(look);
    cam.rotateY(0.32);
    cam.rotateX(0.1);
    this.titleScene.update(dt, sp, this.terrain.heightAt(sp.x, sp.z), cam);
  }

  titleClock() {
    const el = document.getElementById('title-clock');
    if (!el) return;
    let clock = this.env.clockString();
    if (this.titleReal) {
      const h = this.titleReal.time * 24, m = Math.floor((h % 1) * 60);
      clock = `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    el.textContent = `Day ${this.env.day}  /  ${clock}  /  ${this.weather.name}`;
  }

  // ---------- story ----------
  setupStory() {
    const L = this.lore;
    this.journal = [];
    this.signal = 0;
    this.rescued = false;
    // Marlow's camp: her lean-to still stands, her fire ring is cold
    const C = L.camp;
    const yaw = Math.atan2(L.summit.x - C.x, L.summit.z - C.z);
    this.shelters.push(new Shelter(this.scene, this.textures, C.x, C.y, C.z, yaw));
    const fx = C.x + Math.sin(yaw) * -2.6, fz = C.z + Math.cos(yaw) * -2.6;
    const ring = new Campfire(this.scene, fx, this.terrain.heightAt(fx, fz), fz);
    ring.lit = false;
    ring.fuel = 0;
    ring.charMat.emissiveIntensity = 0;
    this.campfires.push(ring);
    L.placeNote('camp', C.x + Math.cos(yaw) * 1.4, C.z - Math.sin(yaw) * 1.4, 'stone');
    const knife = createItem('knife');
    knife.cond = 0.3;
    knife.maxCond = 0.6;
    this.ground.drop(knife, C.x + Math.cos(yaw) * 1.1, C.z - Math.sin(yaw) * 0.6, 0);
    // The beacon ring on the summit
    const S = L.summit;
    this.beacon = new Campfire(this.scene, S.x, S.y, S.z, { beacon: true, maxFuel: BEACON_WOOD * 0.75 });
    this.beacon.lit = false;
    this.beacon.fuel = 0;
    this.beacon.charMat.emissiveIntensity = 0;
    this.campfires.push(this.beacon);
    this.ui.journal = () => ({ found: this.journal, total: PAGES.length, objective: [this.objective(), this.boatLine()].filter(Boolean).join('  ·  ') });
  }

  // Where the story points you next, for the compass marker
  objectiveTarget() {
    if (this.rescued) return null;
    const L = this.lore;
    const note = (id) => L.notes.find((n) => n.id === id);
    if (this.journal.includes('beacon')) return L.summit;
    if (this.journal.includes('camp')) {
      const next = ['water', 'wolves', 'cold'].map(note).find((n) => n && !n.taken);
      return next || L.summit;
    }
    if (this.journal.includes('log')) return L.camp;
    return null;
  }

  // The second way home, once Pell's plan has been read
  boatLine() {
    const V = this.voyage;
    if (!V || this.rescued || !this.journal.includes('boat')) return '';
    if (V.ready) return 'Pell\'s boat is ready. Launch her on a fair day.';
    const parts = this.islets.caches.filter((c) => c.part && c.partTaken).length;
    return `Pell's boat: ${V.current.name} (stage ${V.stage + 1}/${STAGES.length}). Parts found on the islands: ${parts}/5.`;
  }

  objective() {
    if (this.rescued) return 'You were seen. A boat is coming.';
    if (this.journal.includes('beacon')) {
      const n = Math.round(this.beacon.fuel / 0.75);
      return this.beacon.lit ? 'Keep the beacon burning through a clear night.' : `Carry wood to the summit beacon and light it after dark (${Math.min(n, BEACON_WOOD)}/${BEACON_WOOD} wood).`;
    }
    if (this.journal.includes('camp')) return 'Follow Marlow\'s cairns uphill.';
    return 'Survive. Find out where you are.';
  }

  readNote(n) {
    this.lore.take(n);
    if (!this.journal.includes(n.id)) this.journal.push(n.id);
    this.sound.pickup();
    this.ui.log(`Journal page found (${this.journal.length}/${PAGES.length}). [J] to read.`);
    this.chron.event('page', n.id, 1, { all: this.journal.length >= PAGES.length });
    this.openJournal(n.id);
  }

  openJournal(id) {
    const open = !this.ui.journalOpen || id;
    this.ui.toggleJournal(!!open, id, (pid) => this.lore.pageText(pid));
    this.sound.book?.(!!open);
    this.input.enabled = !open;
    if (open) this.input.unlock();
    else {
      this.input.lock();
      setTimeout(() => { if (!this.input.locked && !params.has('autoplay')) this.input.onLockChange(false); }, 400);
    }
  }

  // The explorer's map: what you have seen, and the places you know of
  mapMarks() {
    const L = this.lore, marks = [];
    for (const o of this.terrain.islets) marks.push({ x: o.x, z: o.z - o.r * 0.6, type: 'name', label: o.name });
    marks.push({ x: L.wreck.x, z: L.wreck.z, type: 'cross', label: 'Wreck of the Calloway' });
    marks.push({ x: L.camp.x, z: L.camp.z, type: 'shelter', label: "Marlow's camp" });
    marks.push({ x: this.beacon.x, z: this.beacon.z, type: 'beacon', label: 'Beacon', lit: this.beacon.lit });
    for (const n of L.notes) if (['water', 'wolves', 'cold'].includes(n.id)) marks.push({ x: n.x, z: n.z, type: 'cairn' });
    for (const c of this.islets.caches) if (!c.looted || (c.part && !c.partTaken && this.journal.includes('boat'))) marks.push({ x: c.x, z: c.z, type: 'chest' });
    marks.push({ x: this.voyage.x, z: this.voyage.z, type: 'raft', label: 'Pell\'s boat', always: true });
    for (const f of this.campfires) marks.push({ x: f.x, z: f.z, type: 'fire', lit: f.lit });
    for (const sh of this.shelters) marks.push({ x: sh.x, z: sh.z, type: 'shelter' });
    for (const r of this.rafts) marks.push({ x: r.x, z: r.z, type: 'raft', always: true });
    for (const c of this.chests) marks.push({ x: c.x, z: c.z, type: 'chest' });
    for (const r of this.ruins.list) if (r.seen) marks.push({ x: r.x, z: r.z, type: 'ruin', label: r.name, always: true, done: r.looted });
    for (const o of this.flotsam.list) marks.push({ x: o.x, z: o.z, type: 'drift', tier: o.tier, color: TIERS[o.tier].color, always: true });
    return marks;
  }

  openMap(open) {
    if (open && (this.sleeping || !this.stats.alive)) return;
    this.ui.toggleMap(open);
    this.sound.page?.();
    if (open) {
      const p = this.player;
      this.map.timer = 0;
      this.map.update(0, p.pos);
      this.map.draw(document.getElementById('map-canvas'), this.mapMarks(), { x: p.pos.x, z: p.pos.z, yaw: p.yaw });
      document.getElementById('map-explored').textContent = `${Math.round(this.map.explored() * 100)}% of the island explored`;
      this.sound.pickup?.();
    }
    this.input.enabled = !open;
    if (open) this.input.unlock();
    else {
      this.input.lock();
      setTimeout(() => { if (!this.input.locked && !params.has('autoplay')) this.input.onLockChange(false); }, 400);
    }
  }

  boardRaft(r) {
    if (this.sleeping || this.crafting) return;
    this.player.raft = r;
    this.player.vel.set(0, 0, 0);
    this.sound.step('water', false);
    this.hint('raft', 'On the raft: [W]/[S] paddle, [A]/[D] steer, [E] step off. Paddling tires you slowly.', 1);
  }

  // Step off onto the nearest dry footing, or into the water if there is none
  leaveRaft() {
    const r = this.player.raft;
    if (!r) return;
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      for (const d of [1.6, 2.4, 3.2]) {
        const x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
        const h = this.terrain.heightAt(x, z);
        if (h > WATER_LEVEL - 0.5 && (!best || h > best.h)) best = { x, z, h };
      }
    }
    this.player.raft = null;
    r.speed = 0;
    if (best) {
      this.player.pos.set(best.x, Math.max(best.h, WATER_LEVEL - 0.4), best.z);
    } else {
      this.player.pos.set(r.x + Math.cos(r.yaw) * 1.6, WATER_LEVEL - 1.35, r.z - Math.sin(r.yaw) * 1.6);
      this.ui.log('You slip off the raft into deep water.');
    }
    this.player.vel.set(0, 0, 0);
    this.player.fallStartY = this.player.pos.y;
  }

  searchCache(c) {
    const got = this.islets.loot(c);
    for (const [id, n] of got) this.gain(id, n);
    this.sound.pickup();
    const part = got.find(([id]) => ITEMS[id].quest);
    const plain = got.filter(([id]) => !ITEMS[id].quest);
    if (plain.length) this.ui.log(`${c.text} ${plain.map(([id, n]) => `${n > 1 ? `${n} ` : ''}${ITEMS[id].name}`).join(', ')}.`);
    if (part) {
      const n = this.islets.caches.filter((k) => k.part && k.partTaken).length;
      this.ui.notice(`Under a false bottom, wrapped in oilskin: ${ITEMS[part[0]].name}. One of Pell's caches (${n}/5).`);
      this.sound.goal();
      if (!this.journal.includes('boat')) this.ui.log('Someone hid this here on purpose. There may be more on the other islands.');
    }
    this.chron.event?.('cache', c.name);
  }

  // Loose sticks and stones are picked up as you walk over them, if they fit
  autoGather(dt) {
    this.gatherTimer = (this.gatherTimer || 0) - dt;
    if (this.gatherTimer > 0 || this.player.swimming || this.player.raft || this.sleeping || this.crafting || !this.stats.alive) return;
    this.gatherTimer = 0.15;
    const p = this.player.pos;
    for (const o of this.veg.query(p.x, p.z, 1.4)) {
      if (!o.pickup || (o.kind !== 'stick' && o.kind !== 'stone')) continue;
      if (Math.hypot(o.x - p.x, o.z - p.z) > 1.4) continue;
      const it = createItem(o.resource, o.amount, this.inv.now);
      if (!this.inv.store(it, { allowHands: false })) {
        this.hint('autofull', 'Your pockets are full. Loose sticks and stones stay where they are.', 30);
        return;
      }
      this.veg.remove(o, 400);
      this.inv.changed();
      this.ui.pickup(o.resource, ITEMS[o.resource].name, o.amount);
      this.sound.pickup?.();
      this.chron.event?.('gain', o.resource, o.amount);
      return;
    }
  }

  searchRuin(o) {
    const got = this.ruins.loot(o);
    for (const [id, n] of got) this.gain(id, n);
    this.sound.record?.();
    this.juice.burst(new THREE.Vector3(o.x, o.y + 0.6, o.z), 'dust', 16, { speed: 2, up: 1.5, size: 0.1, life: 1.1, gravity: 2, spread: 1.2 });
    this.ui.toast(o.name, got.map(([id, n]) => `${n > 1 ? `${n} ` : ''}${ITEMS[id].name}`).join(', '), 'drift rare');
    this.ui.log(o.text);
    const done = this.ruins.list.filter((r) => r.looted).length;
    if (done === this.ruins.list.length) this.chron.feat?.('ruins');
    if (got.some(([id]) => id === 'iron') && !this.benches.length) this.hint('iron', 'Salvaged iron can be forged into tools at a workbench, beside a fire.');
  }

  searchCrate(c) {
    c.looted = true;
    c.coil.removeFromParent();
    this.inv.add('cordage', 3);
    this.inv.add('wood', 1);
    this.sound.pickup();
    this.ui.log('The crate held sodden flour, a coil of good rope and a broken stave. You cut the rope into usable lengths.');
  }

  // Flotsam on the beach: a small, random reward that is new every dawn
  searchFlotsam(o) {
    const got = this.flotsam.open(o);
    for (const [id, n] of got) this.inv.add(id, n);
    const T = TIERS[o.tier];
    const list = got.map(([id, n]) => `${n > 1 ? `${n} ` : ''}${ITEMS[id].name}`).join(', ');
    this.ui.toast(T.name, list, `drift ${o.tier}`);
    this.ui.log(`You cut open the ${T.name.toLowerCase()}: ${list}.`);
    const at = new THREE.Vector3(o.x, o.y + 0.4, o.z);
    if (o.tier === 'treasure' || o.tier === 'rare' || o.tier === 'supply') {
      this.sound.record();
      this.juice.burst(at, 'ember', o.tier === 'treasure' ? 40 : 22, { speed: 2.2, up: 3.5, size: 0.035, life: 1.3, gravity: 2 });
      this.juice.shake(o.tier === 'treasure' ? 0.3 : 0.15);
      this.juice.stop(0.06);
    } else {
      this.sound.task();
      this.juice.burst(at, 'wood', 10, { speed: 1.6, up: 2, size: 0.05, life: 0.7 });
    }
    this.chron.event('drift', o.tier);
  }

  // Keepsakes: what feats from earlier lives let every new life start with
  grantKeepsakes() {
    const ks = this.chron.keepsakes();
    if (!ks.length) return;
    for (const k of ks) for (const [id, n] of k.items) this.inv.add(id, n);
    this.ui.log(`You remember what the island taught you. You start with ${ks.map((k) => k.text).join(', ')}.`);
  }

  // The dawn tide, with better odds on a task streak
  driftAtDawn() {
    // Only a streak that is still alive (yesterday's tasks all done) counts
    const c = this.chron;
    const luck = c.tasks?.all ? Math.min(1, c.streak / 5) : 0;
    // The very first dawn always brings something worth opening
    const first = !this.chron.records.drifts && !this.flotsam.list.length;
    return this.flotsam.spawn(luck, first ? { tier: 'uncommon' } : {});
  }

  updateRafts(dt) {
    for (const r of this.rafts) if (r !== this.player.raft) r.update(dt, 0);
    if (!this.player.raft && this.player.onGround) {
      const o = this.islets.arrived(this.player.pos);
      if (o) {
        this.ui.notice(o.name);
        this.ui.log(`You set foot on ${o.name}. (${this.islets.visited.size} of ${this.terrain.islets.length} outer islands)`);
        this.sound.goal();
        this.chron.event?.('island', o.name);
        if (this.islets.visited.size >= this.terrain.islets.length) this.chron.feat('islands');
      }
    }
  }

  updateBeacon(gh) {
    const b = this.beacon;
    if (this.rescued || !b.lit) return;
    const p = this.player.pos;
    const near = Math.hypot(b.x - p.x, b.z - p.z) < 30;
    const clear = (1 - this.weather.rain) * (1 - Math.max(0, this.weather.cur.cloud - 0.6));
    if (!this.env.isNight) {
      if (near) this.hint('beacon-day', 'The beacon burns, but no ship will see it in daylight.', 30);
      return;
    }
    if (clear < 0.5 && near) this.hint('beacon-cloud', 'Low cloud and rain hide the beacon from the sea.', 30);
    this.signal += gh * clear;
    if (this.signal >= 1.5) this.rescue();
  }

  rescue() {
    this.rescued = true;
    this.showShip();
    this.chron.rescued(this.env.day);
    this.ui.log('Far out on the dark water, a light answers.');
    setTimeout(() => { if (this.stats.alive) this.showEnding(); else this.rescued = false; }, 9000);
  }

  // The rescue boat's light out at sea
  showShip() {
    if (this.shipLight) return;
    const L = this.lore;
    const x = L.wreck.x + L.seaward.x * 260, z = L.wreck.z + L.seaward.z * 260;
    const ship = new THREE.Group();
    ship.position.set(x, 4, z);
    const glowMat = new THREE.SpriteMaterial({ color: 0xffe2a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(glowMat);
    s.scale.setScalar(14);
    ship.add(s);
    const light = new THREE.PointLight(0xffd890, 60, 120, 1.5);
    ship.add(light);
    this.scene.add(ship);
    this.shipLight = ship;
  }

  // ---------- saving ----------
  loadGame(d) {
    try {
      applySave(this, d);
      this.tutorial.skipIntro();
      this.loaded = true;
      this.ui.log(`Game loaded: day ${this.env.day}, ${this.env.clockString()}.`);
    } catch (e) {
      console.error('Could not load the save', e);
      this.ui.notice('The save could not be loaded. Starting a new game.', true);
    }
  }

  saveGame() {
    if (!this.started || !this.stats.alive) return false;
    const ok = writeSave(this);
    this.saveTimer = AUTOSAVE_EVERY;
    if (ok) {
      this.saveData = readSave();
      const el = document.getElementById('saved');
      el.textContent = 'Game saved';
      el.classList.add('show');
      clearTimeout(this._savedFade);
      this._savedFade = setTimeout(() => el.classList.remove('show'), 1800);
    }
    return ok;
  }

  // Saves quietly when it is safe to: alive, awake and not mid-ending
  autoSave() {
    if (this.started && this.stats.alive && !this.sleeping && !this.ended) this.saveGame();
  }

  refreshSaveMenu() {
    const play = document.getElementById('play');
    const info = document.getElementById('save-info');
    const newGame = document.getElementById('newgame');
    const save = document.getElementById('savegame');
    newGame.classList.remove('confirm');
    newGame.textContent = 'New game';
    const d = this.saveData;
    if (!this.started) {
      play.textContent = d ? 'Continue' : 'Begin';
      newGame.classList.toggle('hidden', !d);
      save.classList.add('hidden');
    } else {
      newGame.classList.remove('hidden');
      save.classList.remove('hidden');
    }
    info.classList.toggle('hidden', !d);
    if (d) info.textContent = describeSave(d);
    const ri = document.getElementById('records-info');
    const any = this.chron.records.lives || this.chron.featCount;
    ri.classList.toggle('hidden', !any);
    if (any) ri.textContent = this.chron.summary();
    document.getElementById('loadsave').classList.toggle('hidden', !d);
  }

  showEnding(how = 'beacon') {
    const days = this.env.day;
    document.getElementById('ending-text').textContent = how === 'boat'
      ? `Six days north-east on Pell's chart, with the last of the water gone, you raised the lights of Port Arden. You were on the island for ${days} day${days === 1 ? '' : 's'}. You finished what Pell began, and Marlow's journal goes home with you.`
      : `A fishing boat out of Port Arden saw the fire on the summit and stood off the reef until dawn. You were on the island for ${days} day${days === 1 ? '' : 's'}. Marlow's journal goes home with you.`;
    const eb = document.querySelector('#ending .eyebrow');
    if (eb) eb.textContent = how === 'boat' ? 'Home by sea' : 'Rescued';
    document.getElementById('ending').classList.remove('gone');
    this.ended = true;
    this.running = false;
    this.ui.showHud(false);
    this.input.unlock();
  }

  playIntro() {
    const el = document.getElementById('intro');
    el.classList.remove('gone');
    el.classList.add('play');
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      el.classList.add('gone'); el.classList.remove('play'); window.removeEventListener('keydown', skip); window.removeEventListener('mousedown', skip);
      this.startWake();
    };
    // Lie on the sand under the opening lines
    this.waking = { t: -1, yaw: this.player.yaw };
    document.body.classList.add('waking');
    const skip = (e) => { if (e.type === 'mousedown' || e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') end(); };
    window.addEventListener('keydown', skip);
    window.addEventListener('mousedown', skip);
    setTimeout(end, 7500);
  }

  // ---------- waking on the beach ----------
  // Face the wreck, lie down in the surf line and open your eyes
  startWake() {
    const P = this.player, w = this.lore.wreck;
    const yaw = Math.atan2(-(w.x - P.pos.x), -(w.z - P.pos.z));
    this.waking = { t: 0, yaw };
    P.yaw = yaw; P.pitch = 0;
    document.getElementById('wake').classList.remove('gone');
    document.body.classList.add('waking');
    // Soaked through and chilled from the sea
    this.stats.wetness = Math.max(this.stats.wetness, 60);
    this.stats.bodyTemp = Math.min(this.stats.bodyTemp, 36.1);
    this.stats.stamina = Math.min(this.stats.stamina, 35);
    this.sound.cough?.();
  }

  // Runs instead of player control while waking: about 9 seconds
  updateWake(dt) {
    const W = this.waking, P = this.player, cam = this.camera;
    if (W.t < 0) { // still under the title cards: lie still, eyes shut
      P.viewModel.group.visible = false;
      cam.position.set(P.pos.x, P.pos.y + 0.17, P.pos.z);
      cam.rotation.set(0.03, W.yaw + 0.28, 1.1, 'YXZ');
      return true;
    }
    // Plays a little faster than it was first timed; moving cuts it short
    W.t += dt * 1.45;
    if (W.t > 1 && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((k) => this.input.down(k))) W.t = Math.max(W.t, 8.2);
    const t = W.t;
    const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    // Eyelids: two slow blinks, then open
    let open;
    if (t < 1.2) open = ease(t / 1.2) * 0.35;
    else if (t < 1.6) open = 0.35 * (1 - ease((t - 1.2) / 0.4));
    else if (t < 2.8) open = ease((t - 1.6) / 1.2) * 0.7;
    else if (t < 3.1) open = 0.7 * (1 - ease((t - 2.8) / 0.3)) + 0.1;
    else open = 0.1 + ease((t - 3.1) / 1.2) * 0.9;
    const lids = document.querySelectorAll('#wake .lid');
    lids[0].style.transform = `scaleY(${1 - open})`;
    lids[1].style.transform = `scaleY(${1 - open})`;
    document.getElementById('wake').style.setProperty('--vig', String(1 - ease((t - 4) / 5) * 0.9));
    // Body: lying on your side in the sand looking along the beach at the
    // wreck; push up to sitting, then stand
    const sit = ease((t - 3.4) / 2.0), stand = ease((t - 6.2) / 1.8);
    const eye = 0.17 + sit * 0.67 + stand * (1.62 - 0.84);
    const pitch = 0.03 * (1 - sit) + sit * (-0.25 * (1 - stand)) + Math.sin(t * 0.9) * 0.01 * (1 - sit);
    const yaw = W.yaw + 0.28 * (1 - sit) + Math.sin(t * 0.7) * 0.05 * (1 - stand);
    const roll = 1.1 * (1 - ease((t - 3.2) / 1.8)) + Math.sin(t * 1.3) * 0.04 * (1 - stand);
    cam.position.set(P.pos.x, P.pos.y + eye, P.pos.z);
    cam.rotation.set(pitch, yaw, roll, 'YXZ');
    P.viewModel.group.visible = t > 6.6;
    if (t > 3.6 && !W.coughed) { W.coughed = true; this.sound.cough?.(); }
    if (t >= 8.2) {
      this.waking = null;
      P.yaw = yaw; P.pitch = 0;
      P.viewModel.group.visible = true;
      document.getElementById('wake').classList.add('gone');
      document.body.classList.remove('waking');
      document.body.classList.add('woke');
      this.wokeAt = performance.now();
      this.ui.log('Soaked and shivering. Get dry: find shelter or make a fire.');
      setTimeout(() => this.ui.log('Wreckage has washed up on the beach. Search it with [E].'), 2500);
      return false;
    }
    return true;
  }

  // ---------- Pell's boat ----------
  partName(k) { return SPECIAL[k]?.name || ITEMS[k].name; }

  // How much of a provision the player can hand over
  voyageAvail(k) {
    if (k === 'food') return SPECIAL.food.ids.reduce((a, id) => a + this.have(id), 0);
    if (k === 'water') return [...this.inv.all()].filter((i) => i.id === 'waterskin' && i.boiled).reduce((a, i) => a + (i.water || 0), 0);
    return this.have(k);
  }

  voyagePrompt() {
    const V = this.voyage;
    if (V.ready) {
      return ['[E] Launch Pell\'s boat for Port Arden', () => this.launchVoyage()];
    }
    const st = V.current, miss = V.missing();
    if (miss.length) {
      const canAdd = miss.some(([k]) => this.voyageAvail(k) > 0);
      return [`Pell's boat: ${st.name} (stage ${V.stage + 1}/${STAGES.length}) — needs ${miss.map(([k, n]) => `${n} ${this.partName(k)}`).join(', ')}` + (canAdd ? '   [E] Add' : ''), () => this.deliverVoyage()];
    }
    const tools = st.tools.filter((t) => !this.findTool(t));
    if (tools.length) return [`Pell's boat: you need a ${ITEMS[tools[0]].name} to ${st.name.toLowerCase()}`, null];
    return [`[E] ${st.name} (${fmtMinutes(st.time * this.workFactor())})`, () => this.startJob({ kind: 'voyage', total: st.time * this.workFactor(), label: st.name })];
  }

  deliverVoyage() {
    const V = this.voyage;
    let moved = 0;
    for (const [k, n] of V.missing()) {
      let k2 = Math.min(n, this.voyageAvail(k));
      if (!k2) continue;
      moved += k2;
      V.have[k] = (V.have[k] || 0) + k2;
      if (k === 'food') {
        for (const id of SPECIAL.food.ids) { const t = Math.min(k2, this.have(id)); if (t) { this.consumeMaterial(id, t); k2 -= t; } }
      } else if (k === 'water') {
        for (const it of [...this.inv.all()]) {
          if (k2 <= 0) break;
          if (it.id !== 'waterskin' || !it.boiled || !it.water) continue;
          const t = Math.min(k2, it.water); it.water -= t; k2 -= t;
        }
        this.inv.changed();
      } else this.consumeMaterial(k, k2);
    }
    if (moved) { this.sound.craft(); this.ui.log(V.missing().length ? `Stowed. Still needed: ${V.missing().map(([k, n]) => `${n} ${this.partName(k)}`).join(', ')}.` : `Everything for "${V.current.name}" is here. [E] to start work.`); }
    else this.hint('voyage', `Still needed: ${V.missing().map(([k, n]) => `${n} ${this.partName(k)}`).join(', ')}.`);
  }

  finishVoyageStage() {
    const st = this.voyage.current;
    if (!st) return;
    for (const t of st.tools) this.wearItem(this.findTool(t), Math.max(1, Math.round(st.time / 30)));
    this.voyage.finishStage();
    this.skill += (1 - this.skill) * 0.05;
    this.sound.craft();
    this.sound.goal();
    this.juice.burst(new THREE.Vector3(this.voyage.x, this.voyage.y + 0.8, this.voyage.z), 'dust', 24, { speed: 2.5, up: 1.4, size: 0.12, life: 1.3, gravity: 2, spread: 2.5 });
    this.ui.notice(`Pell's boat, stage ${this.voyage.stage}/${STAGES.length}: ${st.done}`);
    this.chron.event?.('build', 'boat_stage');
  }

  launchVoyage() {
    const W = this.weather;
    if (!this.voyage.ready || this.voyage.launched) return;
    if (this.env.daylight < 0.35) return this.hint('launch', 'You would not find the passage through the reef in the dark. Wait for daylight.', 4);
    if (W.rain > 0.4 || W.wind > 11 || W.state === 'storm' || W.state === 'thunderstorm') return this.hint('launch', 'Not in this weather. Wait for a fair, steady wind.', 4);
    this.voyage.launched = true;
    this.ui.log('You push her down the sand and into the surf, scramble aboard, and let the wind fill the sail.');
    this.chron.rescued(this.env.day);
    this.chron.feat?.('voyage');
    this.rescued = true;
    setTimeout(() => { if (this.stats.alive) this.showEnding('boat'); }, 4000);
  }

  // What the feet land on, for footstep sounds
  groundSurface() {
    const p = this.player.pos, T = this.terrain;
    if (this.player.onRaft || this.rafts?.some?.((r) => r.riding)) return 'wood';
    const h = T.heightAt(p.x, p.z);
    if (h < WATER_LEVEL + 2.6) return 'sand';
    if (h > 150 || (this.terrain.snowAt?.(p.x, p.z) ?? 0) > 0.5) return 'snow';
    const sl = Math.hypot(T.heightAt(p.x + 1, p.z) - T.heightAt(p.x - 1, p.z), T.heightAt(p.x, p.z + 1) - T.heightAt(p.x, p.z - 1)) / 2;
    if (h > 90 || sl > 0.75) return 'rock';
    return 'grass';
  }

  // Throttled log so repeated failures do not spam
  hint(key, text, every = 3) {
    const now = performance.now() / 1000;
    if ((this.msgCooldown[key] || 0) > now) return;
    this.msgCooldown[key] = now + every;
    this.ui.log(text);
  }

  updateHeld() {
    this.player.setHeld(this.inv.handsId);
  }

  updateOutfit() {
    this.player.character.setHeadwear(this.inv.equip.head?.id || null);
    this.player.character.setPack?.(!!this.inv.equip.back);
    const has = this.inv.equip.body?.id === 'fur_coat';
    if (has !== this.hasCoat) {
      this.hasCoat = has;
      this.player.character.setOutfit(has);
      this.player.viewModel.setOutfit(has);
    }
  }

  // The straw hat is the default: you always start with one on
  wearDefaultHat() {
    if (!this.inv.equip.head) {
      this.inv.equip.head = createItem('straw_hat');
      this.inv.changed();
    }
  }

  respawn() {
    this.stats.reset();
    this.wearDefaultHat();
    this.crafting = this.swap = null;
    this.ui.crafting = null;
    this.player.respawn(this.spawnPoint);
    this.updateOutfit();
    this.updateHeld();
    this.endSleep(null);
    document.getElementById('death').classList.add('hidden');
    this.ui.log('You wake up on the shore again…');
    this.grantKeepsakes();
    this.input.lock();
    if (params.has('autoplay')) this.running = true;
  }

  die() {
    this.closeStorage();
    this.running = false;
    this.cancelCraft();
    this.closePanels();
    this.cancelPlacement();
    this.endSleep(null);
    // Everything you carried stays where you fell
    const p = this.player.pos;
    // Your hat stays on your head; everything else stays where you fell
    const hat = this.inv.equip.head;
    this.inv.equip.head = null;
    for (const it of this.inv.takeAll()) this.ground.drop(it, p.x, p.z, 0.9);
    this.inv.equip.head = hat;
    this.inv.changed();
    document.getElementById('death-cause').textContent = `You ${this.stats.cause || 'died'}. You survived ${Math.max(0, Math.floor(this.env.totalHours - this.startHours))} hours, until day ${this.env.day}.`;
    const L = this.chron.endLife();
    const rec = L.recordNights ? '<div class="rec">New record: longest life</div>' : '';
    const short = !L.recordNights && L.best > L.nights ? `<div class="dim">${L.best - L.nights} more night${L.best - L.nights === 1 ? '' : 's'} would have beaten your best (${L.best}).</div>` : '';
    document.getElementById('death-stats').innerHTML =
      `${rec}<div>Nights survived: <b>${L.nights}</b>  ·  Kills: <b>${L.kills}</b>  ·  Trees felled: <b>${L.felled}</b>  ·  Crafted: <b>${L.crafted}</b></div>${short}` +
      `<div class="dim">${this.chron.summary()}  ·  Lives: ${L.lives}. Your skill and feats carry over.</div>` +
      (this.chron.keepsakeLine() ? `<div class="keep">${this.chron.keepsakeLine()}</div>` : '');
    document.getElementById('death').classList.remove('hidden');
    this.refreshSaveMenu();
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
    const id = this.inv.handsId;
    return id && ITEMS[id].tool ? id : 'none';
  }

  gain(id, n) {
    if (n <= 0) return;
    this.inv.add(id, n);
    this.ui.pickup(id, ITEMS[id].name, n);
    // Gathering quickly climbs the pickup pitch
    const now = performance.now();
    this.pickStep = now - (this.lastPick || 0) < 1400 ? (this.pickStep || 0) + 1 : 0;
    this.lastPick = now;
    this.sound.pickupSeq(this.pickStep);
    this.chron.event('gain', id, n);
  }

  get diff() { return DIFFICULTY[this.difficulty]; }

  // You come ashore with some reserves: hunger, thirst, tiredness and cold
  // build up more slowly over the first two days, then at the full rate
  grace() {
    const days = (this.env.totalHours - (this.startHours ?? this.env.totalHours)) / 24;
    return days < 1 ? 0.55 : days < 2.5 ? 0.55 + (days - 1) / 1.5 * 0.45 : 1;
  }

  // ---------- goals and progress ----------
  updateGoals() {
    for (const goal of this.goals.update(this)) {
      this.ui.notice(`Goal complete: ${goal.text}`);
      this.sound.goal();
      if (!this.goals.current) this.ui.log('That is the basics. Marlow\'s journal will tell you the rest. [J]');
    }
    const r = rankOf(this.skill);
    if (r > this.rank) {
      this.rank = r;
      this.ui.notice(`Crafting skill: ${RANKS[r][1]}. Your hands are surer: fewer failures, better tools.`);
    }
    // Until the first few steps are done, daily tasks stay out of the way
    document.body.classList.toggle('early', this.goals.index < 3 && this.env.day <= 1);
    const goal = this.goals.current;
    if (goal) {
      const p = this.goals.progress(this, goal);
      this.ui.setGoal('First steps', `${goal.text}${p.of ? ` (${p.n}/${p.of})` : ''}`, goal.tip);
    } else this.ui.setGoal('Objective', this.objective(), this.boatLine());
    this.ui.playerPos = this.player.pos;
    this.ui.objective = this.objectiveTarget();
  }


  // How close the sea is, 0..1, sampled around the player now and then
  shoreNear() {
    this.shoreT = (this.shoreT || 0) - 1;
    if (this.shoreT > 0) return this.shoreV || 0;
    this.shoreT = 20;
    const P = this.player.pos;
    let best = 0;
    for (const r of [6, 14, 28]) for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      if (this.terrain.heightAt(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r) < 0) best = Math.max(best, 1 - r / 36);
    }
    this.shoreV = best;
    return best;
  }

  // ---------- chronicle: records, feats, daily tasks ----------
  setupChronicle() {
    const c = (this.chron = new Chronicle());
    c.has = (what) => {
      if (what === 'axe') return this.inv.count('axe') + this.inv.count('iron_axe') > 0;
      if (what === 'blade') return !!this.findTool('blade');
      if (what === 'flotsam') return this.flotsam.list.length > 0;
      if (what === 'fire') return this.campfires.some((f) => f !== this.beacon && f.lit) || this.inv.count('bow_drill') > 0;
      return true;
    };
    c.onFeat = (f, n, total) => {
      this.ui.toast(f.name, `${f.desc}  ·  feat ${n}/${total}`, 'feat');
      this.sound.feat();
    };
    c.onTask = (t) => {
      this.skill += (1 - this.skill) * 0.012;
      this.ui.toast('Task done', `${t.text}  ·  +skill`, 'task');
      this.sound.task();
    };
    c.onAllTasks = (streak) => {
      this.skill += (1 - this.skill) * 0.02;
      this.ui.toast(`All of today's tasks done`, `Daily streak: ${streak} day${streak === 1 ? '' : 's'}${streak >= c.records.bestStreak && streak > 1 ? ' (best yet!)' : ''}`, 'record');
      this.sound.allTasks();
    };
    c.onRecord = (kind, n) => {
      if (kind === 'kills') this.ui.toast('New record', `${n} kills in one life`, 'record');
      this.sound.record();
    };
    c.onKeepsake = (k) => {
      setTimeout(() => {
        this.ui.toast('Keepsake unlocked', `Every new life starts with ${k.text}`, 'record');
        this.sound.allTasks();
      }, 900);
    };
    this.ui.feats = () => ({ all: FEATS, have: Object.keys(c.records.feats), records: c.summary(), keep: c.keepsakeLine(), prog: (id) => c.featProgress(id) });
  }

  // Dawn: a banner for every night you live through
  announceDawn(d) {
    const sub = `You survived the night  ·  ${d.nights} night${d.nights === 1 ? '' : 's'} this life  ·  best ${d.best}`;
    const drift = d.drift ? `${d.drift.tier === 'rare' || d.drift.tier === 'treasure' ? 'Something glints' : 'Something has washed up'} on the shore` : '';
    this.ui.dawnBanner(this.env.day, sub, d.record ? 'New record' : d.streak > 1 ? `Task streak: ${d.streak} days${drift ? `  ·  ${drift}` : ''}` : drift);
    if (d.record) { this.sound.record(); this.juice.shake(0.15); } else this.sound.dawn();
    if (d.drift) this.hint('drift', 'The tide brought something in overnight. Look for the glint on the shore; it is marked on your map [M].', 1);
  }

  // Where a swing meets a tree, rock or bush (for particles)
  vegHitPoint(o) {
    const p = this.player.pos;
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1;
    const r = Math.max(o.radius, 0.25);
    const y = o.kind === 'rock' || o.kind === 'bush' ? o.y + Math.max(0.3, o.scale * 0.5) : p.y + 1.2;
    return new THREE.Vector3(o.x + (dx / d) * r, y, o.z + (dz / d) * r);
  }

  // Wear down a specific tool instance; it breaks at zero condition
  wearItem(item, amount = 1, loose = false) {
    if (!item || item.cond == null) return;
    const before = item.cond;
    item.cond -= amount / ITEMS[item.id].durability;
    if (item.cond <= 0) {
      if (!loose) this.inv.destroy(item);
      this.ui.log(item.id === 'torch' ? 'Your torch burned out.' : `Your ${ITEMS[item.id].name} broke!`);
    } else if (Math.floor(before * 20) !== Math.floor(item.cond * 20)) this.inv.changed();
  }

  wearTool(id, amount = 1) {
    if (this.inv.handsId === id) this.wearItem(this.inv.hands, amount);
  }

  // ---------- items on the ground ----------
  groundNear() { return this.ground.near(this.player.pos.x, this.player.pos.z, 2.5); }

  groundCount(id) {
    return this.groundNear().reduce((n, g) => n + (g.item.id === id ? g.item.qty : 0), 0);
  }

  dropItem(item) {
    const p = this.player.pos;
    this.inv.destroy(item);
    const dir = this.player.lookDir();
    const l = Math.hypot(dir.x, dir.z) || 1;
    this.ground.drop(item, p.x + (dir.x / l) * 0.8, p.z + (dir.z / l) * 0.8, 0.25);
    this.ui.log(`Dropped ${ITEMS[item.id].name}${item.qty > 1 ? ` ×${item.qty}` : ''}`);
    this.sound.pickup();
  }

  // Pick up a ground item, optionally to a specific place. Returns an error or null.
  takeGround(g, target, x, y, rot) {
    if (!this.ground.list.includes(g)) return null;
    const it = g.item;
    let err = null;
    if (target) err = this.inv.move(it, target, x, y, rot);
    else if (!this.inv.store(it)) err = `No room for the ${ITEMS[it.id].name}. Free your hands or make space.`;
    if (!err && (it.qty <= 0 || this.inv.locate(it))) this.ground.take(g);
    if (!err) this.sound.pickup();
    return err;
  }

  // Use up crafting materials: carried items first, then the pile on the ground
  consumeMaterial(id, n) {
    const have = Math.min(n, this.inv.count(id));
    if (have) this.inv.remove(id, have);
    n -= have;
    for (const g of this.groundNear()) {
      if (n <= 0) break;
      if (g.item.id !== id) continue;
      const take = Math.min(n, g.item.qty);
      g.item.qty -= take;
      n -= take;
      if (g.item.qty <= 0) this.ground.take(g);
    }
  }

  // ---------- crafting ----------
  findTool(kind) {
    const carried = [...this.inv.all()];
    if (kind === 'blade') {
      for (const id of BLADES) { const t = carried.find((it) => it.id === id); if (t) return t; }
      return null;
    }
    return carried.find((it) => it.id === BETTER[kind]) || carried.find((it) => it.id === kind) || null;
  }

  nearBench() { return this.benches.some((b) => b.near(this.player.pos.x, this.player.pos.z, 3)); }

  nearLitFire() { return !!this.campfires.find((f) => f.lit && Math.hypot(f.x - this.player.pos.x, f.z - this.player.pos.z) < 3.2); }

  hasLight() {
    const p = this.player.pos;
    return this.env.daylight > 0.22 || this.inv.handsId === 'torch'
      || this.campfires.some((f) => f.lit && Math.hypot(f.x - p.x, f.z - p.z) < 5);
  }

  have(id) { return this.inv.count(id) + this.groundCount(id); }

  // Cold, numb hands and exhaustion slow you down; practice speeds you up
  workFactor() {
    let k = 1 - 0.35 * this.skill;
    if (this.stats.bodyTemp < 35.5) k *= 1.5;
    else if (this.stats.bodyTemp < 36.2) k *= 1.2;
    if (this.stats.rest < 15) k *= 1.25;
    return k;
  }

  failChance(r) {
    if (!r.fail) return 0;
    // A first attempt never fails: you get one of each thing to learn on
    if (!this.made?.has(r.out)) return 0;
    return Math.min(0.9, r.fail * (1 - 0.75 * this.skill) * (this.stats.bodyTemp < 35.5 ? 1.6 : 1) * this.diff.fail);
  }

  // Everything that stands between you and crafting a recipe
  recipeStatus(r) {
    const needs = [];
    for (const [id, n] of Object.entries(r.cost)) needs.push({ text: `${n} ${ITEMS[id].name}`, ok: this.have(id) >= n, kind: 'mat' });
    for (const t of r.tools || []) {
      const tool = this.findTool(t);
      needs.push({ text: t === 'blade' ? (tool ? `blade (${ITEMS[tool.id].name})` : 'a blade') : ITEMS[t].name, ok: !!tool, kind: 'tool' });
    }
    if (r.bench) needs.push({ text: 'at a workbench', ok: this.nearBench(), kind: 'fire' });
    if (r.fire) needs.push({ text: 'next to a fire', ok: this.nearLitFire(), kind: 'fire' });
    needs.push({ text: 'light to see by', ok: this.hasLight(), kind: 'light', hidden: this.hasLight() });
    if (r.build) {
      // Laying out a site needs nothing: materials are brought to it later
      return { ok: this.hasLight(), place: true, needs, time: r.time * this.workFactor(), fail: 0 };
    }
    return { ok: needs.every((n) => n.ok), needs, time: r.time * this.workFactor(), fail: this.failChance(r) };
  }

  startJob(job) {
    if (this.crafting) return this.hint('craft', 'You are already working on something.');
    if (!this.hasLight()) return this.hint('craft', "It's too dark to work. Light a fire or hold a torch.");
    if (this.player.swimming) return;
    this.crafting = this.ui.crafting = { t: 0, ...job };
    this.ui.renderInventory();
  }

  startCraft(r) {
    if (r.build) return this.startPlacement(r);
    const st = this.recipeStatus(r);
    if (!st.ok) return this.hint('craft', `You need ${st.needs.filter((n) => !n.ok).map((n) => n.text).join(', ')}.`);
    this.startJob({ kind: 'craft', r, total: st.time, label: ITEMS[r.out].name });
  }

  repairStatus(item) {
    const rep = REPAIRS[item.id];
    if (!rep || item.cond == null) return null;
    const max = item.maxCond ?? 1;
    const ok = Object.entries(rep.cost).every(([id, n]) => this.have(id) >= n) && item.cond < max - 0.05;
    return { ok, max, cost: rep.cost };
  }

  startRepair(item) {
    const st = this.repairStatus(item);
    if (!st?.ok) return this.hint('craft', item.cond >= (st?.max ?? 1) - 0.05 ? "It doesn't need repairing." : 'You need cordage to repair it.');
    this.startJob({ kind: 'repair', item, total: REPAIRS[item.id].time * this.workFactor(), label: `Repairing ${ITEMS[item.id].name}` });
  }

  canDismantle(item) {
    return !NO_DISMANTLE.has(item.id) && RECIPES.some((r) => r.out === item.id) && !(item.grid?.slots.length);
  }

  startDismantle(item) {
    if (!this.canDismantle(item)) return this.hint('craft', item.grid?.slots.length ? 'Empty it first.' : "That can't be taken apart.");
    const r = RECIPES.find((x) => x.out === item.id);
    this.startJob({ kind: 'dismantle', item, r, total: r.time * 0.3 * this.workFactor(), label: `Taking apart ${ITEMS[item.id].name}` });
  }

  cancelCraft(msg) {
    if (!this.crafting) return;
    this.crafting = this.ui.crafting = null;
    this.ui.setProgress(null);
    if (msg) this.hint('craft', msg, 1);
  }

  // Progress in game minutes; game time runs faster while you work
  updateCraft(gameDt) {
    const c = this.crafting;
    if (!c) return;
    const i = this.input;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].some((k) => i.down(k)) || this.player.swimming) return this.cancelCraft('You stop working.');
    if (!this.hasLight()) return this.cancelCraft("It's too dark to keep working.");
    if (c.r?.fire && c.kind === 'craft' && !this.nearLitFire()) return this.cancelCraft('The fire went out — you stop.');
    c.t += gameDt * 24 * 60 / DAY_LENGTH;
    const left = Math.max(0, c.total - c.t);
    this.ui.setProgress(c.t / c.total);
    this.ui.setPrompt(`${c.label} — ${fmtMinutes(left)} left   [WASD] stop`);
    if (c.t < c.total) return;
    this.cancelCraft();
    if (c.kind === 'craft') this.finishCraft(c);
    else if (c.kind === 'butcher') this.finishButcher(c);
    else if (c.kind === 'build') this.finishBuild(c);
    else if (c.kind === 'voyage') this.finishVoyageStage();
    else if (c.kind === 'ignite') this.finishIgnite(c);
    else if (c.kind === 'repair') this.finishRepair(c.item);
    else this.finishDismantle(c);
  }

  finishCraft(c) {
    const r = c.r;
    const st = this.recipeStatus(r);
    if (!st.ok) return this.hint('craft', `Crafting failed — you no longer have ${st.needs.filter((n) => !n.ok).map((n) => n.text).join(', ')}.`);
    const tools = (r.tools || []).map((t) => this.findTool(t));
    const wearTools = () => {
      const carried = new Set(this.inv.all());
      for (const t of tools) if (t && carried.has(t)) this.wearItem(t, Math.max(1, Math.round(r.time / 15)));
    };
    if (Math.random() < st.fail) {
      // A botched attempt wastes the stone; other parts are kept
      const lost = r.cost.stone ? { stone: r.cost.stone } : r.cost;
      for (const [id, n] of Object.entries(lost)) this.consumeMaterial(id, n);
      wearTools();
      this.skill += (1 - this.skill) * 0.01;
      this.sound.mine();
      this.juice.shake(0.12);
      const what = Object.entries(lost).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ');
      const msg = r.out === 'flake'
        ? `Failed: the stone shattered into useless chips (${what} lost). Try again with another stone.`
        : `Failed: the ${ITEMS[r.out].name} came apart (${what} lost).`;
      this.ui.notice(msg, true);
      return this.ui.log(msg);
    }
    for (const [id, n] of Object.entries(r.cost)) this.consumeMaterial(id, n);
    wearTools();
    // Quality of tools depends on skill
    const quality = Math.min(1, 0.55 + 0.35 * this.skill + Math.random() * 0.15);
    const made = createItem(r.out, r.qty || 1, this.inv.now);
    if (ITEMS[r.out].durability) made.cond = made.maxCond = quality;
    if (!this.inv.store(made)) this.inv.onOverflow(made);
    this.skill += (1 - this.skill) * 0.025;
    this.made.add(r.out);
    if (r.bench) this.chron.feat?.('iron');
    this.sound.craft();
    if (quality > 0.9 && ITEMS[r.out].durability) this.sound.chime([7, 12], { base: 523.25, step: 0.08, gain: 0.06 });
    this.chron.event('craft', r.out);
    const q = ITEMS[r.out].durability ? ` (${quality > 0.9 ? 'fine' : quality > 0.72 ? 'decent' : 'crude'} work)` : '';
    const n = r.qty > 1 ? ` ×${r.qty}` : '';
    this.ui.notice(`Crafted ${ITEMS[r.out].name}${n}${q}`);
    this.ui.log(`Crafted ${ITEMS[r.out].name}${n}${q}`);
  }

  finishRepair(item) {
    const st = this.repairStatus(item);
    if (!st?.ok || !this.inv.locate(item)) return;
    for (const [id, n] of Object.entries(st.cost)) this.consumeMaterial(id, n);
    item.cond = Math.min(st.max, item.cond + 0.4 * (0.7 + 0.3 * this.skill));
    item.maxCond = Math.max(0.3, st.max - 0.1);
    this.skill += (1 - this.skill) * 0.02;
    this.inv.changed();
    this.sound.craft();
    this.ui.log(`Repaired ${ITEMS[item.id].name} (${Math.round(item.cond * 100)}%, at most ${Math.round(item.maxCond * 100)}% from now on)`);
  }

  finishDismantle(c) {
    if (!this.inv.locate(c.item) || !this.canDismantle(c.item)) return;
    const wear = c.item.cond ?? 1;
    this.inv.destroy(c.item);
    const got = [];
    for (const [id, n] of Object.entries(c.r.cost)) {
      if (id === 'flake' || id === 'stone' && wear < 0.5) continue; // edges and worn heads are spent
      const k = Math.floor(n * 0.5);
      if (k > 0) { this.inv.add(id, k); got.push(`${k} ${ITEMS[id].name}`); }
    }
    this.sound.chop();
    this.ui.log(got.length ? `Salvaged ${got.join(', ')}.` : 'Nothing worth salvaging.');
  }

  // Getting something out takes time: a backpack is slower than a pocket
  startSwap(item) {
    if (this.swap) return;
    if (item === this.inv.hands) {
      if (!this.inv.holster()) this.hint('hands', `No room to put the ${ITEMS[item.id].name} away. Drop it (G) or make space.`);
      return;
    }
    const where = this.inv.locate(item);
    const t = where === this.inv.equip.back?.grid ? 1.6 : where === this.inv.equip.body?.grid ? 0.6 : where === this.inv.pockets ? 0.4 : 0.3;
    this.swap = { item, t: 0, total: t };
  }

  updateSwap(dt) {
    const s = this.swap;
    if (!s) return;
    s.t += dt;
    this.ui.setProgress(s.t / s.total);
    if (s.t < s.total) return;
    this.swap = null;
    this.ui.setProgress(null);
    if (!this.inv.locate(s.item)) return;
    const err = this.inv.takeInHands(s.item);
    if (err) this.hint('hands', err);
  }

  tickGround() {
    const now = this.env.totalHours;
    for (const g of [...this.ground.list]) {
      const r = spoil(g.item, now);
      if (r === 'rotted') this.ground.take(g);
      if (g.item.grid) for (const p of [...g.item.grid.slots]) if (spoil(p.item, now) === 'rotted') g.item.grid.remove(p.item);
    }
  }

  // ---------- consumables ----------
  useItem(item) {
    if (!item) return;
    const id = item.id;
    const it = ITEMS[id];
    const s = this.stats;
    if (id === 'bedroll') { this.trySleep(); return; }
    if (it.capacity) {
      if (!item.water) return this.hint('empty', 'The waterskin is empty. Fill it at the shore [F].');
      if (s.water > 97) return this.hint('notthirsty', "You're not thirsty.");
      s.water = Math.min(100, s.water + 25);
      if (!item.boiled && Math.random() < 0.2) s.infectWater(10 + Math.random() * 8);
      item.water -= 1;
      if (!item.water) item.boiled = false;
      this.sound.drink();
      this.inv.changed();
      return;
    }
    if (it.treats === 'bleeding' && it.herb) {
      if (s.cond.bleeding <= 0.02) { this.hint('nobleed', 'You have no wounds to treat.'); return; }
      s.cond.bleeding = Math.max(0, s.cond.bleeding - 0.6);
      this.ui.log(s.cond.bleeding > 0.02 ? 'You press chewed yarrow into the wound. The bleeding slows.' : 'You press chewed yarrow into the wound. The bleeding stops.');
    } else if (it.treats === 'stomach') {
      const c = s.cond;
      if (c.foodPoisoning <= 0 && c.dysentery <= 0) {
        if (s.water > 97) { this.hint('nomint', 'Your stomach is fine.'); return; }
        s.water = Math.min(100, s.water + 2);
        this.ui.log('Fresh and sharp. Nothing much else.');
      } else {
        c.foodPoisoning *= 0.4;
        c.dysentery *= 0.5;
        this.ui.log('You chew the mint. Your stomach settles a little.');
      }
    } else if (it.treats === 'bleeding') {
      if (s.cond.bleeding <= 0.02) { this.hint('nobleed', 'You have no wounds to dress.'); return; }
      s.cond.bleeding = 0;
      s.health = Math.min(100, s.health + 5);
      this.ui.log('You dress your wounds. The bleeding stops.');
    } else if (it.treats === 'sprain') {
      if (s.cond.sprain <= 0 || s.cond.splinted) { this.hint('nosprain', s.cond.splinted ? 'Your ankle is already splinted.' : 'Nothing to splint.'); return; }
      s.cond.splinted = true;
      this.ui.log('You splint your ankle. It will heal faster.');
    } else if (it.food) {
      if (s.food > 96) { this.hint('fed', "You're full."); return; }
      s.food = Math.min(100, s.food + it.food);
      if (it.water) s.water = Math.min(100, s.water + it.water);
      if (it.poison && Math.random() < it.poison) {
        s.poison(4 + Math.random() * 4);
        this.hint('poison', 'Your stomach turns. That was a mistake…', 0);
      }
      this.sound.eat();
    } else return;
    this.inv.consume(item);
  }

  waterskins() { return [...this.inv.all()].filter((it) => ITEMS[it.id].capacity); }

  // Close the inventory or journal and give the controls back
  closePanels() {
    const open = this.ui.inventoryOpen || this.ui.journalOpen || this.ui.mapOpen;
    if (this.ui.mapOpen) this.ui.toggleMap(false);
    if (this.ui.inventoryOpen) this.ui.toggleInventory(false);
    if (this.ui.journalOpen) this.ui.toggleJournal(false);
    this.input.enabled = true;
    if (open && this.stats.alive) this.input.lock();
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
    this.closePanels();
    this.ui.showSleep(true, this.env.clockString(), forced ? 'You collapse from exhaustion…' : 'Sleeping…');
    const where = this.shelterAt(p.x, p.z) ? (this.shelterAt(p.x, p.z).kind === 'cabin' ? 'in the cabin' : 'in the lean-to') : this.inv.count('bedroll') ? 'on your bedroll' : 'on the hard ground';
    this.cancelCraft();
    this.swap = null;
    this.ui.log(`You lie down ${where}.`);
  }

  endSleep(reason) {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.player.sleeping = false;
    this.ui.showSleep(false);
    const hours = this.env.totalHours - this.sleepStart;
    if (reason) { this.ui.log(`${reason} (slept ${hours.toFixed(1)}h)`); this.autoSave(); }
  }

  sleepQuality() {
    const p = this.player.pos;
    let q = 6;
    if (this.inv.count('bedroll')) q = 11;
    const hut = this.shelterAt(p.x, p.z);
    if (hut) q += hut.kind === 'cabin' ? 6 : 3;
    if (this.stats.bodyTemp < 35.5) q *= 0.5;
    if (this.stats.cond.foodPoisoning > 0) q *= 0.6;
    return q;
  }

  updateSleep(gh) {
    const s = this.stats;
    const p = this.player.pos;
    this.ui.showSleep(true, this.env.clockString());
    if (this.input.hit('KeyZ') || this.input.hit('Space')) return this.endSleep('You get up.');
    if (s.rest >= 100) return this.endSleep('You wake up rested.');
    if (s.health < this.sleepStartHealth - 6) return this.endSleep('You wake up in pain!');
    if (s.bodyTemp < 34) return this.endSleep('You wake up shivering violently.');
    if (s.food < 4 || s.water < 4) return this.endSleep(s.food < 4 ? 'Hunger wakes you.' : 'Thirst wakes you.');
    // Wolves may find an unprotected sleeper at night
    const fireNear = this.campfires.some((f) => f.lit && Math.hypot(f.x - p.x, f.z - p.z) < 10);
    const hut = this.shelterAt(p.x, p.z);
    if (this.env.isNight && !fireNear && hut?.kind !== 'cabin' && Math.random() < gh * (hut ? 0.04 : 0.09) * this.diff.wolves) {
      this.wildlife.ambush(p.x, p.z);
      this.sound.howl();
      return this.endSleep('A growl wakes you — wolves!');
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
    let repeat = false;  // holding E repeats it

    const note = this.lore.noteNear(p);
    const crate = this.lore.crateNear(p);
    const plank = this.lore.driftNear(p);
    const cache = this.islets.cacheNear(p);
    const ruin = this.ruins.near(p);
    const drift = this.flotsam.near(p);
    const raft = this.player.raft || this.rafts.find((r) => r.near(p.x, p.z));
    if (this.player.raft) {
      prompt = '[E] Step off the raft';
      action = () => this.leaveRaft();
    } else if (cache) {
      prompt = '[E] Search the washed-up chest';
      action = () => this.searchCache(cache);
    } else if (ruin) {
      prompt = `[E] Search the ${ruin.name.toLowerCase().replace(/^the /, '')}`;
      action = () => this.searchRuin(ruin);
    } else if (drift) {
      prompt = `[E] Search the ${TIERS[drift.tier].name.toLowerCase()}`;
      action = () => this.searchFlotsam(drift);
    } else if (raft && !this.player.swimming) {
      prompt = '[E] Board the raft';
      action = () => this.boardRaft(raft);
    } else if (raft) {
      prompt = '[E] Climb onto the raft';
      action = () => this.boardRaft(raft);
    } else if (note) {
      prompt = note.id === 'log' ? '[E] Read the oilskin packet' : '[E] Read the page under the stone';
      action = () => this.readNote(note);
    } else if (crate) {
      prompt = '[E] Search the crate';
      action = () => this.searchCrate(crate);
    } else if (plank) {
      prompt = `[E] Take ${plank.name}`;
      action = () => {
        this.lore.takeDrift(plank);
        this.gain('wood', plank.wood);
        if (plank.wood > 2) this.ui.log('You break the spar into lengths you can carry.');
      };
    } else if (carcass) {
      const age = carcass.deadHours > 20 ? ', rotting' : carcass.deadHours > 10 ? ', going off' : '';
      prompt = `[E] Butcher the ${carcass.kind}${age}`;
      action = () => this.startButcher(carcass);
    } else if (this.voyage.near(p) && !this.voyage.launched && !this.player.swimming) {
      [prompt, action] = this.voyagePrompt();
    } else if (this.siteNear()) {
      const site = this.siteNear();
      const name = ITEMS[site.kind].name;
      if (!site.complete) {
        const miss = site.missing();
        const canAdd = miss.some(([id]) => this.have(id) > 0);
        prompt = `${name} site — needs ${miss.map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ')}` + (canAdd ? '   [E] Add materials' : '');
        action = () => this.deliver(site);
      } else {
        const tools = (site.r.tools || []).filter((t) => !this.findTool(t));
        prompt = tools.length ? `${name} site — you need a ${ITEMS[tools[0]].name} to build it` : `[E] Build the ${name} (${fmtMinutes(site.r.time * this.workFactor())})`;
        action = () => this.startBuild(site);
      }
      {
        const back = Object.values(site.have).some((n) => n > 0);
        if (back) {
          prompt += '   [F] Take materials back';
          action2 = () => {
            for (const [id, n] of Object.entries(site.have)) if (n) this.inv.add(id, n);
            site.remove();
            this.sites = this.sites.filter((o) => o !== site);
          };
        } else {
          prompt += '   [F] Remove site';
          action2 = () => { site.remove(); this.sites = this.sites.filter((o) => o !== site); };
        }
      }
    } else if (this.nearest(this.chests, 2.2)) {
      const c = this.nearest(this.chests, 2.2);
      prompt = `[E] Open the storage chest (${c.grid.slots.length} ${c.grid.slots.length === 1 ? 'thing' : 'things'} inside)`;
      action = () => this.openStorage(c);
    } else if (this.nearest(this.snares, 1.8)) {
      const sn = this.nearest(this.snares, 1.8);
      if (sn.state === 'caught') {
        prompt = `[E] Take the rabbit from the snare${sn.caughtHours > 14 ? ' (it has gone off)' : ''}`;
        action = () => this.checkSnare(sn);
      } else if (sn.state === 'sprung') {
        prompt = '[E] Reset the sprung snare';
        action = () => { sn.state = 'set'; sn.refresh(); this.sound.chop(); };
      } else prompt = 'Snare (set)';
      prompt += '   [F] Take it down';
      action2 = () => {
        sn.remove();
        this.snares = this.snares.filter((o) => o !== sn);
        this.gain('cordage', 1);
      };
    } else if (this.nearest(this.racks, 2.4)) {
      const rk = this.nearest(this.racks, 2.4);
      const lines = [];
      const ready = rk.ready.length;
      const wet = rk.hanging.length - ready;
      const raw = inv.count('raw_meat') + inv.count('raw_fish');
      if (ready) {
        lines.push(`[E] Take ${ready} dried`);
        action = () => {
          for (const f of rk.takeReady()) this.gain(f === 'fish' ? 'dried_fish' : 'jerky', 1);
        };
      } else if (raw && rk.hanging.length < RACK_SLOTS) {
        lines.push('[E] Hang raw meat and fish');
        action = () => {
          while (inv.count('raw_meat') && rk.add('meat')) inv.remove('raw_meat');
          while (inv.count('raw_fish') && rk.add('fish')) inv.remove('raw_fish');
          this.updateHeld();
          this.sound.pickup();
        };
      }
      if (wet) {
        const near = this.campfires.some((f) => f.lit && Math.hypot(f.x - rk.x, f.z - rk.z) < 4.5);
        lines.push(`Drying ${wet}… ${Math.round(rk.progress * 100)}%${near ? ' (smoking by the fire)' : this.weather.rain > 0.2 ? ' (rain is soaking it)' : ''}`);
      }
      if (!lines.length) lines.push(`Drying rack (${rk.hanging.length}/${RACK_SLOTS}) — bring raw meat or fish`);
      prompt = lines.join('   ');
    } else if (fire && fire.beacon) {
      const n = Math.min(BEACON_WOOD, Math.round(fire.fuel / 0.75));
      const lines = [fire.lit ? `The beacon is burning (${fire.fuel.toFixed(1)}h of fuel)` : `Old beacon: ${n}/${BEACON_WOOD} wood`];
      if (inv.count('wood') && fire.fuel < fire.maxFuel - 0.3) {
        lines.push('[E] Stack wood');
        action = () => {
          const k = Math.min(inv.count('wood'), Math.ceil((fire.maxFuel - fire.fuel) / 0.75));
          inv.remove('wood', k);
          fire.addFuel(k * 0.75);
          this.sound.chop();
          this.chron.event('fuel', null, k);
        };
      }
      if (!fire.lit && n >= BEACON_WOOD) {
        const how = inv.handsId === 'torch' ? 'from your torch' : `with the bow drill (${Math.round(this.igniteChance(fire) * 100)}% chance)`;
        lines.push(`[F] Light the beacon ${how}`);
        action2 = () => this.startIgnite(fire);
      } else if (!fire.lit && n > 0 && !inv.count('wood')) lines.push('Bring more wood');
      prompt = lines.join('   ');
    } else if (fire) {
      const lines = [];
      if (inv.count('wood') && fire.fuel < fire.maxFuel - 0.5) {
        lines.push(`[E] Add wood (${fire.fuel.toFixed(1)}h of fuel)`);
        action = () => {
          inv.remove('wood');
          fire.addFuel(1.2);
          this.sound.chop();
          if (fire.lit) this.juice.burst(new THREE.Vector3(fire.x, fire.y + 0.3, fire.z), 'ember', 8, { speed: 0.8, up: 2.5, size: 0.025, life: 1, gravity: -1 });
          this.chron.event('fuel');
        };
      } else lines.push(fire.lit ? `Fire: ${fire.fuel.toFixed(1)}h of fuel` : fire.fuel > 0.05 ? 'The fire is laid but not lit' : 'The fire is out — bring wood');
      const state = fire.meatState;
      if (!fire.lit) {
        if (fire.fuel > 0.05) {
          const how = inv.handsId === 'torch' ? 'from your torch' : `with the bow drill (${Math.round(this.igniteChance(fire) * 100)}% chance)`;
          lines.push(`[F] Light it ${how}`);
          action2 = () => this.startIgnite(fire);
        }
      } else if (state && state !== 'cooking') {
        lines.push(`[F] Take ${state === 'burnt' ? 'charred' : 'cooked'} meat`);
        action2 = () => this.takeMeat(fire);
      } else if (fire.boiling && fire.boiling.t >= BOIL_TIME) {
        lines.push('[F] Take boiled water');
        action2 = () => {
          // Pour into empty skins or ones already holding boiled water
          let n = fire.boiling.n;
          for (const w of this.waterskins()) {
            if (w.water && !w.boiled) continue;
            const add = Math.min(n, ITEMS.waterskin.capacity - w.water);
            if (add > 0) { w.water += add; w.boiled = true; n -= add; }
          }
          if (n === fire.boiling.n) return this.hint('boil', 'You need an empty waterskin to pour the boiled water into.');
          if (n > 0) this.ui.log('Some of the boiled water had nowhere to go and was spilled.');
          fire.boiling = null;
          this.inv.changed();
          this.sound.pickup();
          this.chron.event('boil');
        };
      } else if (fire.lit && (inv.count('raw_meat') || inv.count('raw_fish')) && fire.cooking.length < 4) {
        const what = inv.count('raw_meat') ? (inv.count('raw_fish') ? 'meat and fish' : 'meat') : 'fish';
        lines.push(`[F] Put ${what} on the spit${state ? ` (cooking ${Math.round(fire.cookProgress * 100)}%)` : ''}`);
        action2 = () => {
          while (inv.count('raw_meat') && fire.addMeat('meat')) inv.remove('raw_meat');
          while (inv.count('raw_fish') && fire.addMeat('fish')) inv.remove('raw_fish');
          this.updateHeld();
        };
      } else if (fire.lit && !fire.boiling && this.waterskins().some((w) => w.water && !w.boiled)) {
        lines.push('[F] Boil water');
        action2 = () => {
          let n = 0;
          for (const w of this.waterskins()) if (w.water && !w.boiled) { n += w.water; w.water = 0; }
          fire.boiling = { t: 0, n };
          this.inv.changed();
        };
      } else if (state === 'cooking') lines.push(`Cooking… ${Math.round(fire.cookProgress * 100)}%`);
      else if (fire.boiling) lines.push(`Boiling… ${Math.round(Math.min(1, fire.boiling.t / BOIL_TIME) * 100)}%`);
      prompt = lines.join('   ');
    } else if (this.groundTarget) {
      const g = this.groundTarget;
      const def = ITEMS[g.item.id];
      prompt = `[E] Pick up ${def.name}${g.item.qty > 1 ? ` ×${g.item.qty}` : ''} (${def.size.join('×')})`;
      action = () => { const err = this.takeGround(g); if (err) this.hint('full', err, 1); };
      repeat = true;
    } else if (target && target.pickup) {
      const names = { stick: 'stick', stone: 'stone', yarrow: 'yarrow', mint: 'wild mint', chanterelle: 'mushrooms', redcap: 'red mushrooms' };
      prompt = `[E] ${target.kind === 'stick' || target.kind === 'stone' ? 'Pick up' : 'Gather'} ${names[target.kind] || target.kind}`;
      action = () => {
        this.veg.remove(target, target.kind === 'stick' || target.kind === 'stone' ? 400 : 1500);
        this.gain(target.resource, target.amount);
      };
      repeat = true;
    } else if (target && target.kind === 'bush' && target.berries?.ready) {
      prompt = '[E] Pick berries';
      repeat = true;
      action = () => {
        if (this.veg.pickBerries(target)) this.gain('berries', 4 + Math.floor(Math.random() * 4));
      };
    } else if (this.canDrink()) {
      const skins = this.waterskins().filter((w) => w.water < ITEMS.waterskin.capacity);
      prompt = '[E] Drink (untreated)' + (skins.length ? `   [F] Fill waterskin${skins.length > 1 ? 's' : ''}` : '');
      repeat = true;
      action = () => {
        if (this.drinkCooldown > 0) return;
        if (this.stats.water > 97) return this.hint('notthirsty', "You're not thirsty.");
        this.drinkCooldown = 1.0;
        this.stats.water = Math.min(100, this.stats.water + 20);
        if (Math.random() < 0.07) this.stats.infectWater(10 + Math.random() * 8);
        this.sound.drink();
      };
      if (skins.length) action2 = () => {
        for (const w of skins) { w.water = ITEMS.waterskin.capacity; w.boiled = false; }
        this.inv.changed();
        this.ui.log('Filled with lake water — boil it before drinking.');
        this.sound.drink();
      };
    } else if (shelter) {
      prompt = '[E] Sleep in the lean-to';
      action = () => this.trySleep();
    } else if (target) {
      const names = { pine: 'Pine tree', oak: 'Oak tree', birch: 'Birch tree', rock: 'Rock', bush: 'Bush' };
      const verb = target.kind === 'rock' ? 'mine (pickaxe)' : target.kind === 'bush' ? 'cut fibre' : 'chop (axe)';
      prompt = `${names[target.kind]} — [LMB] ${verb}`;
    }

    const id = inv.handsId;
    if (!prompt && id) {
      const it = ITEMS[id];
      if (it.food) prompt = `[LMB] Eat ${it.name}`;
      else if (it.capacity) prompt = inv.hands.water ? `[LMB] Drink (${inv.hands.boiled ? 'boiled' : 'untreated'})` : 'Waterskin is empty';
      else if (it.treats) prompt = `[LMB] Apply ${it.name}`;
      else if (id === 'bedroll') prompt = '[LMB] Sleep';
      else if (id === 'bow') prompt = this.aiming ? `[LMB] Loose (${Math.round(this.draw * 100)}% draw)` : `[RMB] Draw   ${inv.count('arrow')} arrows`;
    }
    this.ui.setPrompt(prompt);
    if (this.useCooldown > 0) return;
    // Holding E repeats the action (gathering, drinking), a little slower than tapping
    if (!this.input.down('KeyE')) this.holdE = 0;
    if (action && (this.input.hit('KeyE') || repeat && this.input.down('KeyE') && (this.holdE = (this.holdE || 0) + 1) > 1)) { this.useCooldown = this.input.hit('KeyE') ? 0.3 : 0.45; action(); }
    else if (action2 && this.input.hit('KeyF')) { this.useCooldown = 0.3; action2(); }
  }

  nearest(list, r) {
    const p = this.player.pos;
    let best = null, bd = r;
    for (const o of list) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  openStorage(c) {
    this.openChest = c;
    c.isOpen = true;
    this.inv.open = c.grid;
    this.sound.chop();
    if (!this.ui.inventoryOpen) {
      this.ui.toggleInventory(true);
      this.input.enabled = false;
      this.input.unlock();
    } else this.ui.renderInventory();
  }

  closeStorage() {
    const c = this.openChest;
    if (!c) return;
    c.isOpen = false;
    this.openChest = null;
    this.inv.open = null;
    if (this.ui.inventoryOpen) this.ui.renderInventory();
  }

  checkSnare(sn) {
    const rotten = sn.caughtHours > 14;
    sn.state = Math.random() < 0.15 ? 'sprung' : 'set';
    sn.refresh();
    if (rotten) this.ui.log('The rabbit has been hanging too long and has gone off. You bury it.');
    else {
      this.gain('raw_meat', 1);
      this.chron.feat?.('trapper');
      this.chron.event?.('kill', 'snared', 1);
    }
    if (sn.state === 'sprung') this.ui.log('The noose snapped as you freed it. [E] Reset the snare.');
  }

  takeMeat(fire) {
    const OUT = {
      meat: { raw: 'raw_meat', cooked: 'cooked_meat', burnt: 'burnt_meat' },
      fish: { raw: 'raw_fish', cooked: 'cooked_fish', burnt: 'burnt_meat' },
    };
    for (const c of fire.takeMeat()) this.gain(OUT[c.food][c.state], 1);
    this.sound.pickup();
  }

  // ---------- combat ----------
  // Swing timing and cost depend on what you swing: heavier is slower and more tiring
  weaponWeight() {
    const id = this.inv.handsId;
    return id && ITEMS[id].tool ? ITEMS[id].weight : 0.4;
  }

  handlePrimary(dt) {
    const item = this.inv.hands;
    const id = item?.id;
    const it = id ? ITEMS[id] : null;
    const inp = this.input;
    this.attackCooldown -= dt;
    this.useCooldown -= dt;
    this.drinkCooldown -= dt;
    const busy = !!(this.swap || this.crafting);
    const st = this.stats;

    // Right mouse: guard (block / brace a spear) or ready a throw
    const right = inp.mouse.right && inp.enabled && !busy && this.attackTimer === 0;
    const arrows = id === 'bow' ? this.inv.count('arrow') : 0;
    if (right && id === 'bow' && !arrows) this.hint('arrows', 'You have no arrows. Craft some (3 at a time) by a fire.', 2);
    this.aiming = right && (!!THROWN[id] || arrows > 0);
    this.blocking = right && id !== 'bow' && (id === 'spear' || !THROWN[id]) && st.stamina > 2 && (!it || it.tool);
    // Drawing a bow takes a moment and holding it drawn is tiring
    if (this.aiming && id === 'bow') {
      this.draw = Math.min(1, this.draw + dt / 0.9);
      if (this.draw >= 1) st.stamina = Math.max(0, st.stamina - 2.5 * dt);
    } else this.draw = 0;
    if (this.blocking) st.stamina = Math.max(0, st.stamina - 2 * dt);
    this.player.blocking = this.blocking;
    this.player.aiming = this.aiming;
    this.guard += ((right ? 1 : 0) - this.guard) * Math.min(1, dt * 10);
    for (const r of [this.player.character, this.player.viewModel]) { r.guard = this.guard; r.aimPose = this.aiming; }
    this.player.viewModel.bowDraw = this.player.character.bowDraw = id === 'bow' && this.aiming && arrows ? this.draw || 0 : -1;

    const pressed = inp.mouse.leftPressed;
    if (id === 'bow' && this.aiming) {
      if (pressed && this.attackCooldown <= 0) this.shootArrow(item);
      this.animateAttack(dt);
      this.ui.setCharge(this.draw);
      return;
    }
    if (pressed && this.aiming && this.attackCooldown <= 0) { this.throwItem(item); return this.animateAttack(dt); }
    if (busy) { this.charge = null; return this.animateAttack(dt); }
    if (it && (it.food || it.capacity || it.treats || id === 'bedroll')) {
      if (pressed && this.attackCooldown <= 0) { this.useItem(item); this.attackCooldown = 0.6; }
      return this.animateAttack(dt);
    }
    if (it && !it.tool) {
      if (pressed) this.hint('hands', `Your hands are full (${it.name}). [H] put away · [G] drop`);
      return this.animateAttack(dt);
    }

    // Hold to wind up, release to swing: a full wind-up hits much harder
    if (!this.charge && (pressed || inp.mouse.left) && this.attackCooldown <= 0 && this.attackTimer === 0 && !this.blocking) {
      if (st.stamina < 4) this.hint('tired', 'Too exhausted to swing.');
      else this.charge = { t: 0, wind: 0.3 + this.weaponWeight() * 0.3 };
    }
    if (this.charge) {
      this.charge.t += dt;
      if (this.charge.t > this.charge.wind) st.stamina = Math.max(0, st.stamina - 1.5 * dt); // holding a raised weapon tires you
      const c = Math.min(1, this.charge.t / this.charge.wind);
      if (c >= 1 && !this.charge.ready) { this.charge.ready = true; this.sound.ready(); }
      this.ui.setCharge(c);
      if (!inp.mouse.left) {
        const power = 0.35 + 0.65 * Math.min(1, this.charge.t / this.charge.wind);
        const w = this.weaponWeight();
        this.charge = null;
        this.ui.setCharge(0);
        this.attackPower = power;
        this.attackTimer = 0.35;
        this.attackApplied = false;
        this.attackCooldown = 0.2 + w * 0.22;
        st.stamina = Math.max(0, st.stamina - (2 + w * 3) * (0.4 + power));
        this.sound.swing();
      }
    }
    this.animateAttack(dt);
  }

  animateAttack(dt) {
    if (!this.charge) this.ui.setCharge(0);
    let shown = this.attackTimer;
    if (this.attackTimer > 0) {
      this.attackTimer += dt / (0.35 + this.weaponWeight() * 0.12);
      if (!this.attackApplied && this.attackTimer > 0.45) {
        this.attackApplied = true;
        this.applyHit(this.attackPower);
      }
      if (this.attackTimer >= 1) this.attackTimer = 0;
      shown = this.attackTimer;
    } else if (this.charge) shown = 0.35 * Math.min(1, this.charge.t / this.charge.wind) || 0.0001;
    this.player.character.attack = shown;
    this.player.viewModel.attack = shown;
  }

  applyHit(power = 1) {
    const tool = this.heldTool();
    this.player.viewModel.impact?.(0.5 + power * 0.5);
    const [treeDmg, rockDmg, creatureDmg, reach] = TOOL_STATS[tool];
    const st = this.stats;
    const weak = (st.stamina < 10 ? 0.55 : 1) * (st.rest < 15 ? 0.75 : 1) * (st.bodyTemp < 35 ? 0.8 : 1);
    if (tool === 'spear' && this.spearFish(reach)) return;
    const hit = this.wildlife.rayHit(this.rayOrigin(), this.player.lookDir(), reach);
    if (hit) {
      const sharp = !!ITEMS[tool]?.blade || tool === 'pickaxe';
      this.strike(hit.a, hit.zone, creatureDmg * weak * power, sharp);
      if (tool !== 'none') this.wearTool(tool);
      else if (Math.random() < 0.3) { st.damage(2, 'hurt themself'); this.hint('fist', 'Punching an animal hurts your knuckles.'); }
      return;
    }
    const o = this.findTarget();
    if (!o) return;
    const work = weak * (0.5 + 0.5 * power);
    if (o.pickup) { this.veg.remove(o, 400); this.gain(o.resource, o.amount); return; }
    const at = this.vegHitPoint(o);
    const J = this.juice;
    if (o.kind === 'rock') {
      this.sound.mine();
      J.burst(at, 'stone', rockDmg < 0.5 ? 3 : 8, { speed: 3.5, size: 0.04, life: 0.5 });
      if (rockDmg < 0.5) { J.shake(0.08); return this.hint('rock', 'You need a pickaxe to break rock. Look for loose stones on the ground.'); }
      J.shake(0.1 + 0.12 * power);
      this.wearTool(tool);
      o.hp -= rockDmg * work;
      if (Math.random() < 0.5 * rockDmg) this.gain('stone', 1);
      if (o.hp <= 0) {
        this.veg.remove(o, 1200);
        this.gain('stone', 2 + Math.floor(o.scale * 2));
        this.sound.rockBreak();
        J.burst(at, 'stone', 22, { speed: 4.5, up: 3.5, size: 0.08, life: 1.1 });
        J.burst(at, 'dust', 14, { speed: 2, up: 1.5, size: 0.12, life: 1.2, gravity: 2 });
        J.shake(0.35);
        J.stop(0.05);
      }
    } else if (o.kind === 'bush') {
      this.sound.rustle();
      this.veg.shake(o, this.player.pos.x, this.player.pos.z, 1.4);
      J.burst(at, 'leaf', 7, { speed: 2, up: 2, size: 0.05, life: 0.9, gravity: 4 });
      o.hp -= 1;
      this.gain('fiber', ITEMS[tool]?.blade ? 2 : 1);
      if (tool !== 'none') this.wearTool(tool, 0.5);
      if (o.hp <= 0) this.veg.remove(o, 400);
    } else {
      this.sound.chop(power, treeDmg >= 0.5);
      this.veg.shake(o, this.player.pos.x, this.player.pos.z, treeDmg < 0.5 ? 0.4 : 0.6 + power * 0.7);
      J.burst(at, 'wood', treeDmg < 0.5 ? 2 : 6 + Math.round(power * 6), { speed: 3, size: 0.045, life: 0.7 });
      // Pale chips fly out of the cut, and a few leaves shake loose
      if (treeDmg >= 0.5) J.burst(at, 'chip', 3 + Math.round(power * 4), { speed: 3.5, up: 2.5, size: 0.06, life: 1.4 });
      if (o.kind !== 'pine' || Math.random() < 0.5) J.burst(new THREE.Vector3(o.x, o.y + 3 + o.scale * 2, o.z), 'leaf', 3 + Math.round(power * 3), { speed: 1, up: 0.5, size: 0.06, life: 2.4, gravity: 1.2, spread: 2.5 });
      if (treeDmg < 0.5) { J.shake(0.06); return this.hint('tree', "You can't fell a tree with that. Craft a stone axe; gather fallen sticks for now."); }
      J.shake(0.08 + 0.14 * power);
      if (power > 0.9) J.kick(-1.2);
      this.wearTool(tool);
      o.hp -= treeDmg * work;
      if (Math.random() < 0.2) this.gain('wood', 1);
      if (o.hp <= 0) {
        this.veg.remove(o, 1500);
        this.veg.fell(o, this.player.pos.x, this.player.pos.z);
        this.felled++;
        this.gain('wood', 4 + Math.floor(Math.random() * 3 + o.scale * 2));
        this.sound.treeFall();
        J.burst(at, 'leaf', 30, { speed: 3, up: 4, size: 0.07, life: 1.8, gravity: 2.5, spread: 1.6 });
        J.burst(at, 'wood', 14, { speed: 4, up: 3, size: 0.06, life: 1.1 });
        J.shake(0.5);
        J.kick(2.5);
        this.chron.event('fell');
      }
    }
  }

  // Wound an animal and tell the player what happened
  strike(a, zone, dmg, sharp, thrown = false) {
    const killed = this.wildlife.wound(a, dmg, zone, { sharp });
    this.sound.hitFlesh(sharp, killed);
    // Knock the animal back a little from the blow
    if (!thrown) {
      const dx = a.pos.x - this.player.pos.x, dz = a.pos.z - this.player.pos.z, d = Math.hypot(dx, dz) || 1;
      const push = Math.min(0.45, dmg / 60) / Math.max(0.4, a.sp.scale);
      a.pos.x += dx / d * push; a.pos.z += dz / d * push;
    }
    this.ui.hitMarker(zone === 'head', killed);
    a.lastHitByPlayer = this.env.totalHours;
    const J = this.juice;
    const at = new THREE.Vector3(a.pos.x, a.pos.y + (zone === 'head' ? 0.95 : zone === 'legs' ? 0.35 : 0.7), a.pos.z);
    J.burst(at, 'blood', killed ? 18 : sharp ? 9 : 5, { speed: 2.4, up: 2, size: 0.045, life: 0.8 });
    if (killed) {
      this.sound.kill(zone === 'head');
      J.stop(0.09);
      J.shake(0.35);
      J.kick(-4);
      this.chron.event('kill', a.kind, 1, { head: zone === 'head', thrown });
    } else {
      if (zone === 'head') this.sound.headHit();
      J.stop(0.035 + Math.min(0.04, dmg / 800));
      J.shake(0.12 + Math.min(0.2, dmg / 120));
    }
    if (killed) this.ui.log(`You killed the ${a.kind}${zone === 'head' ? ' with a blow to the head' : ''}. [E] to butcher it.`);
    else if (zone === 'legs' && a.crippled) this.hint('cripple', `You wounded its leg — the ${a.kind} is limping.`, 2);
    else if (a.bleed > 0.25 && a.sp.prey && a.sp.hp > 20) this.hint('trail', 'The deer is bleeding badly. Follow the blood trail.', 4);
  }

  throwItem(item) {
    const spec = THROWN[item.id];
    if (this.stats.stamina < 6) return this.hint('tired', 'Too exhausted to throw.');
    this.stats.stamina -= 4 + ITEMS[item.id].weight * 4;
    this.inv.destroy(item);
    const dir = this.player.lookDir();
    const pos = this.rayOrigin().addScaledVector(dir, 0.4);
    const mesh = createItemMesh(item.id);
    mesh.traverse((o) => { if (o.isLight) o.visible = false; });
    this.scene.add(mesh);
    this.projectiles.push({ item, spec, pos, vel: dir.clone().multiplyScalar(spec.speed), mesh, life: 6 });
    this.attackCooldown = 0.6;
    this.attackTimer = 0.4;
    this.attackApplied = true;
    this.sound.throwWhoosh();
  }

  shootArrow(bow) {
    const arrow = [...this.inv.all()].find((it) => it.id === 'arrow');
    if (!arrow) return;
    if (this.draw < 0.25) return this.hint('draw', 'Draw the bow further before you let go.', 2);
    let shot = arrow;
    if (arrow.qty > 1) { arrow.qty -= 1; shot = createItem('arrow', 1, this.inv.now); this.inv.changed(); }
    else this.inv.destroy(arrow);
    const d = this.draw;
    const spec = { speed: ARROW.speed * (0.35 + 0.65 * d), dmg: ARROW.dmg * (0.3 + 0.7 * d), sharp: true };
    const dir = this.player.lookDir();
    const pos = this.rayOrigin().addScaledVector(dir, 0.5);
    const mesh = createItemMesh('arrow');
    this.scene.add(mesh);
    this.projectiles.push({ item: shot, spec, pos, vel: dir.clone().multiplyScalar(spec.speed), mesh, life: 8, arrow: true, from: pos.clone() });
    this.wearItem(bow, 1);
    this.draw = 0;
    this.attackCooldown = 0.5;
    this.stats.stamina = Math.max(0, this.stats.stamina - 2 - d * 3);
    this.sound.throwWhoosh();
    this.juice.kick(-0.6 * d);
  }

  updateProjectiles(dt) {
    const dir = new THREE.Vector3();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.vel.y -= 9.8 * dt;
      pr.vel.multiplyScalar(1 - 0.02 * dt); // a little air drag
      // and the wind pushes it sideways
      pr.vel.x += this.weather.windX * 0.12 * dt;
      pr.vel.z += this.weather.windZ * 0.12 * dt;
      const step = pr.vel.length() * dt;
      dir.copy(pr.vel).normalize();
      let stop = null;
      const hit = this.wildlife.rayHit(pr.pos, dir, step);
      if (hit) {
        const dmg = pr.spec.dmg * Math.min(1, pr.vel.length() / pr.spec.speed);
        if (pr.arrow && hit.a.alive && Math.hypot(hit.a.pos.x - pr.from.x, hit.a.pos.z - pr.from.z) > 30) pr.long = true;
        this.strike(hit.a, hit.zone, dmg, pr.spec.sharp, true);
        if (pr.long && !hit.a.alive) { this.chron.feat?.('longshot'); this.ui.log('A long shot, cleanly made.'); }
        if (ITEMS[pr.item.id].durability) this.wearItem(pr.item, 2, true);
        if (pr.arrow && Math.random() < 0.25) pr.broken = true;
        stop = pr.pos.clone().addScaledVector(dir, hit.t);
      } else {
        const next = pr.pos.clone().addScaledVector(dir, step);
        // A spear plunging into the water can skewer a fish on the way down
        if (pr.item.id === 'spear' && !pr.fished && next.y < WATER_LEVEL && pr.pos.y >= WATER_LEVEL - 1.5) {
          const f = this.fish.near(next.x, next.y, next.z, 0.55);
          if (f) {
            pr.fished = true;
            this.fish.remove(f);
            this.fish.scare(f.x, f.z, 6);
            this.gain('raw_fish', 1);
            this.ui.log('Your thrown spear pins a fish. Wade out and fetch the spear.');
            this.chron.feat?.('fish');
            this.chron.event?.('fish');
            stop = next;
          } else if (pr.pos.y >= WATER_LEVEL) {
            this.fish.scare(next.x, next.z, 4);
            this.juice.burst(new THREE.Vector3(next.x, WATER_LEVEL, next.z), 'water', 8, { speed: 1.4, up: 2, size: 0.05, life: 0.5, gravity: 9 });
          }
        }
        if (!stop && next.y <= this.terrain.heightAt(next.x, next.z) + 0.02) { stop = next; if (pr.arrow && Math.random() < 0.08) pr.broken = true; }
        else if (this.veg.query(next.x, next.z, 0.15, []).some((o) => o.radius > 0 && next.y < o.y + (o.kind === 'rock' ? o.scale : 6))) {
          stop = pr.pos;
          if (ITEMS[pr.item.id].durability) this.wearItem(pr.item, 1, true);
        }
        pr.pos.copy(next);
      }
      if (stop || pr.life <= 0) {
        const at = stop || pr.pos;
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        if (pr.broken) this.hint('arrowbroke', 'An arrow snapped.', 1);
        else if (pr.item.cond == null || pr.item.cond > 0) this.ground.drop(pr.item, at.x, at.z, 0.2);
        continue;
      }
      pr.mesh.position.copy(pr.pos);
      pr.mesh.quaternion.setFromUnitVectors(_up, dir);
    }
  }

  // A wolf's lunge reaches you: block, brace a spear, or take the bite
  resolveBite(a) {
    const p = this.player.pos;
    const look = this.player.lookDir();
    const tx = a.pos.x - p.x, tz = a.pos.z - p.z, tl = Math.hypot(tx, tz) || 1;
    const ll = Math.hypot(look.x, look.z) || 1;
    const facing = (tx * look.x + tz * look.z) / (tl * ll) > 0.55;
    const st = this.stats;
    const held = this.inv.hands;
    const boar = a.kind === 'boar';
    const bite = BITE * (boar ? 1.3 : 1);
    if (this.blocking && facing) {
      if (held?.id === 'spear') {
        this.wearItem(held, 2);
        st.stamina = Math.max(0, st.stamina - 6);
        this.strike(a, 'body', 40, true);
        this.chron.event('impale');
        this.juice.shake(0.4);
        this.ui.log(`The ${a.kind} ran onto your braced spear!`);
        return;
      }
      const absorb = held ? 0.25 : 0.55;
      st.stamina -= 14;
      this.sound.block();
      this.juice.shake(0.22);
      this.juice.burst(new THREE.Vector3(a.pos.x, a.pos.y + 0.8, a.pos.z), 'ember', 6, { speed: 2.5, size: 0.03, life: 0.35 });
      if (st.stamina > 0) this.chron.event('block');
      if (held) this.wearItem(held, 1);
      if (st.stamina > 0) {
        a.stagger = 0.6;
        return this.takeBite(bite * absorb, false, boar ? 'You turn the tusks aside.' : 'You block the bite.');
      }
      st.stamina = 0;
      return this.takeBite(bite * 0.8, true, `The ${a.kind} breaks through your guard!`);
    }
    if (boar && Math.random() < 0.3) {
      // A boar's charge can knock you off your feet and twist an ankle
      st.sprain(6 + Math.random() * 6);
      this.ui.log('The boar knocks your legs out from under you. Your ankle twists.');
    }
    this.takeBite(bite * (facing ? 1 : 1.35), true, facing ? (boar ? 'The boar gores you!' : null) : boar ? 'Gored from behind!' : 'Bitten from behind!');
  }

  // A spear thrust into the shallows: a still fish is easy, a darting one
  // is mostly luck, and every attempt scatters the shoal
  spearFish(reach) {
    const origin = this.rayOrigin(), dir = this.player.lookDir();
    const hit = this.fish.rayHit(origin, dir, reach + 0.9);
    if (!hit) {
      // Did the thrust go into the water at all?
      const t = dir.y < -0.05 ? (WATER_LEVEL - origin.y) / dir.y : -1;
      const at = t > 0 ? origin.clone().addScaledVector(dir, t) : null;
      if (at && t < reach + 0.9 && this.terrain.heightAt(at.x, at.z) < WATER_LEVEL - 0.15) {
        this.fish.scare(at.x, at.z, 4);
        this.juice.burst(at, 'water', 10, { speed: 1.6, up: 2.2, size: 0.05, life: 0.6, gravity: 9 });
        this.sound.step('water', true);
        return true;
      }
      return false;
    }
    const f = hit.f;
    const at = new THREE.Vector3(f.x, WATER_LEVEL, f.z);
    this.juice.burst(at, 'water', 14, { speed: 2, up: 2.6, size: 0.05, life: 0.7, gravity: 9 });
    this.sound.step('water', true);
    const chance = (f.scared ? 0.25 : f.still > 0 ? 0.8 : 0.55) + this.skill * 0.25;
    if (Math.random() < chance) {
      this.fish.remove(f);
      this.fish.scare(f.x, f.z, 5);
      this.gain('raw_fish', 1);
      this.juice.burst(at, 'fish', 6, { speed: 1.2, up: 1.5, size: 0.04, life: 0.5 });
      this.juice.stop(0.04);
      this.sound.kill?.();
      this.ui.log('You spear a fish and pull it from the water, still flapping.');
      this.chron.feat?.('fish');
      this.chron.event?.('fish');
      this.wearTool('spear');
    } else {
      this.fish.scare(f.x, f.z, 5);
      this.hint('fishmiss', 'It darts away. Wait until a fish holds still, and keep your feet quiet in the water.', 3);
    }
    return true;
  }

  takeBite(dmg, canBleed, msg) {
    dmg *= this.diff.damage;
    this.stats.damage(dmg, 'were killed by wolves');
    if (canBleed && Math.random() < 0.55) { this.stats.bleed(0.35); this.hint('bleed', 'The bite tore your skin — you are bleeding!', 2); }
    else if (msg) this.hint('bite', msg, 1);
    this.ui.hurt(dmg);
    this.sound.hurt();
    this.juice.shake(0.25 + dmg / 40);
    this.juice.kick(3);
    this.cancelCraft('You are attacked!');
    this.charge = null;
    if (this.sleeping) this.endSleep('You are attacked!');
  }

  // Butchering is skilled, slow work: a knife is far better than a flake or an axe
  startButcher(a) {
    const blade = this.findTool('blade');
    if (!blade) return this.hint('skin', 'You need a blade to butcher it. Knap a sharp flake from a stone.');
    const base = { iron_knife: 20, knife: 30, flake: 45 }[blade.id] ?? 70;
    this.startJob({ kind: 'butcher', a, blade, total: base * (a.kind === 'wolf' ? 0.8 : a.kind === 'rabbit' ? 0.25 : a.kind === 'boar' ? 1.1 : 1) * this.workFactor(), label: `Butchering the ${a.kind}` });
  }

  finishButcher(c) {
    const a = c.a;
    if (a.harvested || a.alive) return;
    a.harvested = true;
    const knife = c.blade.id === 'knife' || c.blade.id === 'iron_knife';
    this.wearItem(c.blade, Math.round(c.total / 15));
    const meat = Math.max(1, a.sp.meat + (knife && a.sp.meat > 1 ? 1 : 0) - (a.bodyHits > 3 ? 1 : 0));
    const hide = a.deadHours > 20 ? 0 : Math.max(0, a.sp.hide - (a.bodyHits > 2 ? 1 : 0) - (knife ? 0 : Math.random() < 0.4 ? 1 : 0));
    this.gain(a.deadHours > 10 ? 'spoiled_meat' : 'raw_meat', meat);
    if (hide > 0) this.gain('hide', hide);
    this.skill += (1 - this.skill) * 0.015;
    this.sound.hitFlesh();
    if (a.kind === 'rabbit') this.ui.log('A small, lean carcass: one portion of meat.');
    else if (hide < a.sp.hide) this.ui.log(a.deadHours > 20 ? 'The hide had already rotted.' : 'Part of the hide was too cut up to keep.');
  }

  // ---------- building ----------
  startPlacement(r) {
    if (this.crafting) return this.hint('craft', 'You are already working on something.');
    this.cancelPlacement();
    const ghost = buildGhost(r.out, this.textures);
    this.scene.add(ghost);
    this.placing = { r, ghost };
    if (this.ui.inventoryOpen) {
      this.ui.toggleInventory(false);
      this.input.enabled = true;
      this.input.lock();
    }
    this.ui.log(`Choose where to build the ${ITEMS[r.out].name}: [LMB] place, [RMB] cancel.`);
  }

  cancelPlacement() {
    if (!this.placing) return;
    this.scene.remove(this.placing.ghost);
    this.placing = null;
  }

  // Where a structure would go and whether the ground there is suitable
  placementAt(kind) {
    const dir = this.player.lookDir();
    const len = Math.hypot(dir.x, dir.z) || 1;
    const dist = kind === 'cabin' ? 5 : kind === 'shelter' ? 3 : kind === 'raft' ? 3.6 : kind === 'workbench' ? 2.4 : kind === 'drying_rack' ? 2.6 : kind === 'snare' ? 1.6 : 2.2;
    const x = this.player.pos.x + (dir.x / len) * dist;
    const z = this.player.pos.z + (dir.z / len) * dist;
    const y = this.terrain.heightAt(x, z);
    const yaw = Math.atan2(this.player.pos.x - x, this.player.pos.z - z); // open side faces you
    let err = null;
    if (kind === 'raft') {
      // At the water's edge, with open water beyond it
      const fx = (dir.x / len), fz = (dir.z / len);
      if (y > WATER_LEVEL + 0.4 || y < WATER_LEVEL - 1.2) err = "Build it at the water's edge.";
      else if (this.terrain.heightAt(x + fx * 4, z + fz * 4) > WATER_LEVEL - 0.4) err = 'Face open water to launch it.';
      else if (this.rafts.some((o) => o.near(x, z, 4))) err = 'Too close to another raft.';
      return { x, y: Math.max(y, WATER_LEVEL), z, yaw, err };
    }
    if (y < WATER_LEVEL + 0.3 || this.terrain.slopeAt(x, z) > (kind === 'shelter' ? 0.2 : 0.35)) err = 'Find flatter, dry ground.';
    else if (this.veg.query(x, z, kind === 'shelter' ? 1.8 : 1).some((o) => o.radius > 0)) err = 'Too close to something.';
    else if ([...this.sites, ...this.campfires, ...this.shelters, ...this.snares, ...this.racks, ...this.chests].some((o) => Math.hypot(o.x - x, o.z - z) < (kind === 'shelter' ? 2.6 : kind === 'snare' ? 1 : 1.6))) err = 'Too close to another structure.';
    else if (kind === 'snare' && [...this.campfires, ...this.shelters].some((o) => Math.hypot(o.x - x, o.z - z) < 12)) err = 'Rabbits keep clear of a camp: set it further out.';
    return { x, y, z, yaw, err };
  }

  updatePlacement() {
    const pl = this.placing;
    if (!pl) return false;
    const at = this.placementAt(pl.r.out);
    pl.ghost.position.set(at.x, at.y, at.z);
    pl.ghost.rotation.y = at.yaw;
    pl.ghost.userData.mat.color.set(at.err ? 0xe05a40 : 0x9adf7a);
    this.ui.setPrompt(at.err ? `${at.err}   [RMB] cancel` : `[LMB] Lay out the ${ITEMS[pl.r.out].name}   [RMB] cancel`);
    if (this.input.mouse.right || this.input.hit('Escape')) { this.cancelPlacement(); return true; }
    if (this.input.mouse.leftPressed) {
      if (at.err) { this.hint('place', at.err, 1); return true; }
      this.sites.push(new Site(this.scene, this.textures, pl.r, at.x, at.y, at.z, at.yaw));
      this.cancelPlacement();
      this.sound.craft();
      this.ui.log('Site laid out. Bring the materials and press [E] to add them, then [E] to build.');
      this.attackCooldown = 0.4;
    }
    return true;
  }

  siteNear() {
    const p = this.player.pos;
    let best = null, bd = 2.8;
    for (const s of this.sites) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  // Bring everything useful you carry (and anything lying nearby) to the site
  deliver(site) {
    let moved = 0;
    for (const [id, n] of site.missing()) {
      const k = Math.min(n, this.have(id));
      if (!k) continue;
      this.consumeMaterial(id, k);
      site.have[id] += k;
      moved += k;
    }
    site.refresh();
    if (moved) this.sound.chop();
    else this.hint('site', `Still needed: ${site.missing().map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ')}.`);
  }

  startBuild(site) {
    for (const t of site.r.tools || []) {
      if (!this.findTool(t)) return this.hint('craft', `You need ${t === 'blade' ? 'a blade' : `a ${ITEMS[t].name}`} to build this.`);
    }
    this.startJob({ kind: 'build', site, total: site.r.time * this.workFactor(), label: `Building the ${ITEMS[site.kind].name}` });
  }

  finishBuild(c) {
    const s = c.site;
    if (!this.sites.includes(s)) return;
    for (const t of s.r.tools || []) this.wearItem(this.findTool(t), Math.max(1, Math.round(s.r.time / 20)));
    s.remove();
    this.sites = this.sites.filter((o) => o !== s);
    if (s.kind === 'campfire') {
      const f = new Campfire(this.scene, s.x, s.y, s.z);
      f.lit = false;
      f.fuel = s.r.cost.wood * 0.5;
      this.campfires.push(f);
      this.made.add('campfire');
      this.ui.log('The fire ring is ready. Light it [F] with a bow drill and tinder, or a burning torch.');
    } else if (s.kind === 'raft') {
      this.rafts.push(new Raft(this.scene, this.textures, this.terrain, s.x, s.z, s.yaw));
      this.made.add('raft');
      this.ui.log('The raft is lashed and ready. [E] Board it, [W]/[S] paddle, [A]/[D] steer.');
    } else if (s.kind === 'snare') {
      this.snares.push(new Snare(this.scene, s.x, s.y, s.z, s.yaw));
      this.ui.log('Snare set. Leave it alone for a while; rabbits come at dawn and dusk.');
    } else if (s.kind === 'drying_rack') {
      this.racks.push(new DryingRack(this.scene, s.x, s.y, s.z, s.yaw));
      this.ui.log('Drying rack built. [E] Hang raw meat or fish on it. A fire beside it speeds the drying.');
    } else if (s.kind === 'chest') {
      this.chests.push(new Chest(this.scene, s.x, s.y, s.z, s.yaw));
      this.ui.log('Storage chest built. [E] Open it to store things at camp.');
    } else if (s.kind === 'workbench') {
      this.benches.push(new Workbench(this.scene, s.x, s.y, s.z, s.yaw));
      this.ui.notice('Workbench built. With salvaged iron and a fire beside it, you can forge iron tools.');
    } else if (s.kind === 'cabin') {
      this.shelters.push(new Cabin(this.scene, s.x, s.y, s.z, s.yaw));
      this.ui.notice('The cabin is finished. A dry roof, thick walls, and a door the wolves cannot get through.');
      this.chron.feat?.('cabin');
    } else {
      this.shelters.push(new Shelter(this.scene, this.textures, s.x, s.y, s.z, s.yaw));
      this.ui.log('Lean-to built. Sleep and shelter from rain under it.');
    }
    this.skill += (1 - this.skill) * 0.03;
    this.sound.craft();
    this.juice.burst(new THREE.Vector3(s.x, s.y + 0.3, s.z), 'dust', 18, { speed: 2.5, up: 1.2, size: 0.12, life: 1.2, gravity: 2, spread: 1.5 });
    this.juice.shake(0.15);
    this.chron.event('build', s.kind);
  }

  // ---------- fire starting ----------
  igniteChance(fire) {
    const sheltered = this.shelters.some((s) => s.near(fire.x, fire.z, 3.5));
    let k = 0.6 + 0.35 * this.skill;
    if (!sheltered) k *= 1 - this.weather.rain * 0.7;
    if (this.weather.wind > 8 && !sheltered) k *= 0.7;
    if (this.stats.wetness > 60) k *= 0.6;
    if (this.stats.bodyTemp < 35.5) k *= 0.7;
    return Math.max(0.03, Math.min(0.95, k));
  }

  startIgnite(fire) {
    if (fire.fuel <= 0.05) return this.hint('fire', 'There is no wood in the fire ring. Add wood first [E].');
    if (this.inv.handsId === 'torch') {
      fire.ignite();
      this.made.add('fire');
      this.sound.fireCatch();
      this.juice.burst(new THREE.Vector3(fire.x, fire.y + 0.3, fire.z), 'ember', 16, { speed: 1.2, up: 3, size: 0.03, life: 1.2, gravity: -1 });
      return this.ui.log('You light the fire from your torch.');
    }
    const drill = this.findTool('bow_drill');
    if (!drill) return this.hint('fire', 'You need a bow drill (or a burning torch) to light a fire.');
    if (!this.inv.count('fiber')) return this.hint('fire', 'You need dry plant fibre as tinder.');
    this.startJob({ kind: 'ignite', fire, drill, total: 12 * this.workFactor(), label: 'Working the bow drill' });
  }

  finishIgnite(c) {
    const chance = this.igniteChance(c.fire);
    this.inv.remove('fiber', 1);
    this.wearItem(c.drill, 1);
    this.stats.stamina = Math.max(0, this.stats.stamina - 15);
    if (Math.random() < chance && c.fire.ignite()) {
      this.skill += (1 - this.skill) * 0.02;
      this.made.add('fire');
      this.sound.fireCatch();
      this.juice.burst(new THREE.Vector3(c.fire.x, c.fire.y + 0.3, c.fire.z), 'ember', 24, { speed: 1.4, up: 3, size: 0.03, life: 1.4, gravity: -1 });
      this.chron.event('ignite');
      this.ui.notice('The ember catches. The fire is lit.');
      this.ui.log('The ember catches the tinder: the fire is lit.');
    } else {
      this.skill += (1 - this.skill) * 0.008;
      this.ui.log(this.weather.rain > 0.3 ? 'The tinder is too damp. The ember dies.' : 'The ember dies before it catches. Try again.');
    }
  }

  handleKeys() {
    const inp = this.input;
    const inv = this.inv;
    if (!this.ui.inventoryOpen) {
      for (let i = 0; i < QUICK_SLOTS; i++) {
        if (!inp.hit(`Digit${i + 1}`)) continue;
        const it = inv.findByUid(inv.quick[i]);
        if (it) this.startSwap(it);
        else this.hint('quick', `Quick slot ${i + 1} is empty — bind items in the inventory (Tab).`);
      }
      if (inp.mouse.wheel) {
        // Cycle through bound quick-slot items
        const bound = inv.quick.map((u) => inv.findByUid(u)).filter(Boolean);
        if (bound.length) {
          const cur = bound.indexOf(inv.hands);
          const next = bound[(cur + inp.mouse.wheel + bound.length * 2) % bound.length];
          if (next && next !== inv.hands) this.startSwap(next);
        }
      }
      if (inp.hit('KeyH') && inv.hands) this.startSwap(inv.hands);
      if (inp.hit('KeyG') && inv.hands) this.dropItem(inv.hands);
    }
    if (!this.ui.inventoryOpen && !this.ui.mapOpen && (inp.hit('KeyJ') || (this.ui.journalOpen && inp.hit('Escape')))) {
      if (this.ui.journalOpen || inp.hit('KeyJ')) this.openJournal(this.ui.journalOpen ? null : this.journal[this.journal.length - 1]);
    }
    if (inp.hit('KeyV')) this.player.toggleMode();
    if (inp.hit('KeyZ')) this.trySleep();
    if (!this.ui.inventoryOpen && !this.ui.journalOpen && (inp.hit('KeyM') || (this.ui.mapOpen && inp.hit('Escape')))) this.openMap(!this.ui.mapOpen);
    if (inp.hit('KeyN')) { this.sound.setMuted(!this.sound.muted); this.ui.log(this.sound.muted ? 'Sound muted' : 'Sound on'); }
    if (!this.ui.journalOpen && !this.ui.mapOpen && (inp.hit('Tab') || inp.hit('KeyI') || (this.ui.inventoryOpen && inp.hit('Escape')))) {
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
    const gameDt = dt * (this.sleeping ? SLEEP_SPEED : this.crafting ? CRAFT_SPEED : 1);
    const gh = gameDt * 24 / DAY_LENGTH;
    const p = this.player.pos;
    this.startHours ??= this.env.totalHours;

    if (this.waking) {
      this.player.update(0, this.input, this.stats);
      this.updateWake(dt);
    } else if (!this.sleeping) {
      this.handleKeys();
      this.player.update(dt, this.input, this.stats);
      this.target = this.findTarget();
      this.groundTarget = this.ground.pick(this.rayOrigin(), this.player.lookDir(), 2.8);
      if (!this.updatePlacement()) {
        this.handleInteract();
        this.handlePrimary(dt);
      }
      this.updateSwap(dt);
      this.updateCraft(gameDt);
    } else {
      this.player.update(dt, this.input, this.stats);
      this.updateSleep(gh);
    }
    this.player.limp = this.stats.cond.sprain > 0;
    this.player.sway = this.stats.rest < 15 || this.stats.cond.foodPoisoning > 0 ? 1 : 0;

    const litFires = this.campfires.filter((f) => f.lit);
    this.updateBeacon(gh);
    this.updateRafts(dt);
    this.flotsam.update(dt, this.camera.position);
    for (const e of this.wildlife.update(dt, gh, this.player, this.env, litFires)) {
      const d = Math.hypot(e.a.pos.x - p.x, e.a.pos.z - p.z);
      if (e.type === 'bite') this.resolveBite(e.a);
      else if (e.type === 'growl') {
        this.sound.growl(e.a.kind);
        if (d < 6) this.hint(e.a.kind === 'boar' ? 'boarcharge' : 'growl', e.a.kind === 'boar' ? 'The boar lowers its head to charge. Block [RMB], brace a spear, or sidestep!' : 'The wolf crouches to lunge. Block [RMB] or get out of the way!', 6);
      } else if (e.type === 'grunt') {
        this.sound.growl('boar');
        if (d < 30) this.hint('boar', 'A wild boar! It will charge if you crowd it. Back away, or stand ready.', 4);
      }
      else if (e.type === 'died' && e.a.lastHitByPlayer != null && d < 80) this.ui.log(`The wounded ${e.a.kind} has collapsed somewhere nearby.`);
    }
    this.updateProjectiles(dt);
    this.fish.update(dt, this.player);
    if (!this.waking) this.events.update(dt, gh);
    this.autoGather(dt);
    for (const r of this.ruins.update(p)) this.ui.notice(`Discovered: ${r.name}. Marked on your map.`);
    if (this.map.update(dt, this.player.pos) && !this.chron.records.feats.cartographer && this.map.explored() > 0.7) this.chron.feat('cartographer');
    this.player.alive = this.stats.alive;
    this.player.safe = this.shelterAt(p.x, p.z)?.kind === 'cabin';

    // Thermal context
    const shelter = this.shelterAt(p.x, p.z);
    const canopy = this.underCanopy(p.x, p.z);
    const depth = WATER_LEVEL - this.terrain.heightAt(p.x, p.z);
    const holdingTorch = this.inv.handsId === 'torch';
    const ambient = this.weather.ambient(this.env.time, p.y);
    this.ui.ambient = ambient;
    const speed = this.player.speed;
    const events = this.stats.update(dt, gh, {
      activity: this.player.sprinting ? 'sprint' : speed > 0.6 || (this.player.raft && Math.abs(this.player.raft.speed) > 0.4) ? 'walk' : 'idle',
      swimming: this.player.swimming,
      inWater: !this.player.raft && (this.player.swimming || depth > 0.9),
      sleeping: this.sleeping,
      sleepQuality: this.sleepQuality(),
      ambient,
      waterTemp: WATER_TEMP,
      wind: this.weather.wind * (canopy ? 0.5 : 1),
      sheltered: !!shelter,
      rain: this.weather.rain * (this.weather.precipitation(ambient) === 'snow' ? 0.4 : 1),
      rainExposure: (canopy ? 0.35 : 1) * (1 - (ITEMS[this.inv.equip.head?.id]?.rainCover || 0)),
      sun: this.env.daylight * this.weather.cur.sun,
      insulation: 8 + (this.hasCoat ? ITEMS.fur_coat.warmth : 0) + (ITEMS[this.inv.equip.head?.id]?.warmth || 0) + (this.sleeping && this.inv.count('bedroll') ? 6 : 0) + (shelter ? (shelter.kind === 'cabin' ? 8 : 3) : 0),
      fireHeat: this.fireHeat() + (holdingTorch ? 3 : 0),
      carry: this.inv.weight,
      carryLimit: CARRY_LIMIT,
      needs: this.diff.needs * this.grace(),
      cold: this.diff.cold * (0.5 + 0.5 * this.grace()),
    });
    this.goalTimer = (this.goalTimer || 0) - dt;
    if (this.goalTimer <= 0) { this.goalTimer = 0.5; this.updateGoals(); }
    for (const e of events) {
      if (e === 'vomit') { this.ui.log('You throw up.'); this.sound.vomit(); this.ui.hurt(5); }
      if (e === 'collapse' && !this.sleeping) this.trySleep(true);
    }
    if (holdingTorch) this.wearTool('torch', gh * 60);
    for (const m of this.inv.tick(this.env.totalHours)) this.ui.log(m);
    this.groundTimer = (this.groundTimer || 0) - dt;
    if (this.groundTimer <= 0) { this.groundTimer = 3; this.tickGround(); }
    this.updateChronicle(dt);
    if (!this.stats.alive) this.die();

    this.weather.dayTime = this.env.time;
    this.weather.update(dt, gh, this.camera, !!shelter, ambient);
    this.handleWeatherEvents(!!shelter, canopy);
    // Mist and rain hide you: animals notice you later
    this.wildlife.visibility = 1 / (1 + Math.max(0, this.weather.cur.fog - 1) * 0.25) * (1 - this.weather.rain * 0.15);
    for (const f of this.campfires) {
      const sheltered = this.shelters.some((s) => s.near(f.x, f.z, 3.5));
      f.update(dt, gh, this.env.elapsed, this.weather.rain, sheltered);
    }
    this.updateCamp(dt, gh);
    this.env.update(dt, p, gameDt);
  }

  // Lightning: thunder that arrives late from far strikes, trees split on
  // the hills, and real danger on open high ground
  handleWeatherEvents(sheltered, canopy) {
    const W = this.weather;
    const p = this.player.pos;
    const exposed = W.storming && p.y > 60 && !sheltered && !canopy && !this.player.swimming;
    if (exposed) this.hint('lightning-high', 'Your hair prickles with static. Get off the high ground!', 90);
    while (W.events.length) {
      const e = W.events.shift();
      if (e.type !== 'strike') continue;
      let { x, z } = e;
      // Lightning finds the highest point around: you, if you stand on a bare summit
      if (exposed && Math.random() < 0.3) {
        const a = Math.random() * Math.PI * 2, r = Math.random() < 0.12 ? 0 : 7 + Math.random() * 20;
        x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r;
      }
      const y = Math.max(WATER_LEVEL, this.terrain.heightAt(x, z));
      const dist = W.strike(x, y, z, this.camera);
      // Sound travels at about 343 m/s
      setTimeout(() => this.sound.thunder(dist), (dist / 343) * 1000);
      const trees = this.veg.query(x, z, 6).filter((o) => TREES.has(o.kind));
      if (trees.length && dist < 600) {
        const o = trees[0];
        this.veg.remove(o, 3000);
        this.veg.fell(o, x + 1, z);
        setTimeout(() => this.sound.treeFall(), (dist / 343) * 1000);
        if (dist < 150) this.ui.log('A bolt splits a tree nearby.');
      }
      const hit = Math.hypot(x - p.x, z - p.z);
      if (hit < 3 && this.stats.alive) {
        this.stats.damage(55 * this.diff.damage, 'were struck by lightning');
        this.ui.hurt(60);
        this.juice.shake(1.2);
        this.ui.log('Lightning strikes you. The world goes white.');
      } else if (hit < 30) {
        this.juice.shake(0.6 * (1 - hit / 30));
        this.ui.log('Lightning cracks down right beside you!');
      }
    }
  }

  updateCamp(dt, gh) {
    const p = this.player.pos;
    const hour = this.env.time * 24;
    const dawnDusk = (hour > 5 && hour < 8.5) || (hour > 17 && hour < 20.5);
    for (const sn of this.snares) {
      if (sn.update(gh, Math.hypot(sn.x - p.x, sn.z - p.z), dawnDusk)) this.chron.event?.('snare');
    }
    const raining = this.weather.rain > 0.2;
    for (const rk of this.racks) {
      const nearFire = this.campfires.some((f) => f.lit && Math.hypot(f.x - rk.x, f.z - rk.z) < 4.5);
      const sheltered = this.shelters.some((s) => s.near(rk.x, rk.z, 3));
      const before = rk.ready.length;
      const rotted = rk.update(gh, { raining: raining && !sheltered, nearFire });
      if (rotted.length && Math.hypot(rk.x - p.x, rk.z - p.z) < 60) this.ui.log(`Meat on the drying rack rotted before it could dry (${rotted.length}).`);
      if (rk.ready.length > before) rk.refresh();
    }
    for (const c of this.chests) {
      c.animate(dt);
      // Chest contents keep spoiling while they sit in it
      if (c !== this.openChest) {
        for (const pl of [...c.grid.slots]) {
          const r = spoil(pl.item, this.env.totalHours);
          if (r === 'rotted') c.grid.remove(pl.item);
        }
      }
    }
    if (this.openChest && (!this.ui.inventoryOpen || Math.hypot(this.openChest.x - p.x, this.openChest.z - p.z) > 3.5)) this.closeStorage();
  }

  updateChronicle(dt) {
    const c = this.chron;
    const d = c.tick(this.env.totalHours, () => this.driftAtDawn());
    if (d && this.stats.alive) this.pendingDawn = d;
    if (this.pendingDawn && !this.sleeping) { this.announceDawn(this.pendingDawn); this.pendingDawn = null; }
    // Distance walked counts for the explore task
    if (this.player.onGround && !this.player.swimming && !this.sleeping) {
      this.walkAcc = (this.walkAcc || 0) + this.player.speed * dt;
      if (this.walkAcc >= 5) { c.event('walk', null, Math.floor(this.walkAcc)); this.walkAcc -= Math.floor(this.walkAcc); }
    }
    if (this.stats.alive && c.health(this.stats.health)) this.ui.toast('Close call', 'You pulled through.', 'close');
    // Heartbeat when badly hurt
    if (this.stats.alive && this.stats.health < 25) {
      this.beatT = (this.beatT || 0) - dt;
      if (this.beatT <= 0) { this.beatT = 0.6 + this.stats.health / 40; this.sound.heartbeat(); }
    }
    this.tasksT = (this.tasksT || 0) - dt;
    if (this.tasksT <= 0) { this.tasksT = 0.4; this.ui.renderTasks(c.tasks, c.streak); }
  }

  loop(time) {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.max(0, Math.min(this.timer.getDelta(), 0.05));
    const inp = this.input;

    if (this.running) {
      this.simulate(dt * this.juice.timeScale(dt));
      this.saveTimer = (this.saveTimer ?? AUTOSAVE_EVERY) - dt;
      if (this.saveTimer <= 0) this.autoSave();
    } else if (!this.started) {
      // Title screen: the world lives (wind, water, clouds) but time stands still
      this.env.update(dt, this.player.pos, 0);
      this.player.character.update?.(dt, { speed: 0, onGround: true });
      this.updateTitleCamera(dt);
      this.titleClock();
      this.weather.update(0, 0, this.camera, false);
      // A touch more cinematic than in play
      if (this.titleShot === 'aerial') this.scene.fog.density *= 0.2; // see every island
      this.env.grade.vignette += 0.14;
      this.env.grade.contrast += 0.05;
    } else {
      this.env.update(0, this.player.pos);
      this.player.updateCamera(1);
    }

    this.weather.updateRainbow(this.camera, this.env.sunDir, this.env.daylight);
    const t = this.env.elapsed;
    this.veg.update(dt, t);
    this.decor.update(this.camera.position);
    this.glints.update(dt, t, this.player.pos, this.env.daylight, this.running && this.started && !this.waking);
    this.tutorial.update(dt);
    if (this.running) this.ambient.update(dt, { player: this.player, daylight: this.env.daylight, wind: this.weather.wind, windX: this.weather.windX, windZ: this.weather.windZ, rain: this.weather.rain, camera: this.camera });
    this.grass.update(t, this.camera, this.env, this.scene);
    const fireDist = this.campfires.filter((f) => f.lit).reduce((m, f) => Math.min(m, Math.hypot(f.x - this.player.pos.x, f.z - this.player.pos.z)), Infinity);
    this.sound.update(dt, {
      daylight: this.env.daylight, fireDist, underwater: this.player.headUnderwater,
      wind: this.weather.wind, rain: this.weather.rain, sheltered: !!this.shelterAt(this.player.pos.x, this.player.pos.z), shore: this.shoreNear(),
    });
    // Music: full on the title, carried through the opening, then it fades
    // out over the first minute of play and comes back on the pause menu
    let mus = 0;
    if (!this.started) mus = 1;
    else if (this.waking) mus = 0.85;
    else if (!this.running && !this.ended) mus = 0.6;
    else if (this.wokeAt) mus = Math.max(0, 0.85 * (1 - (performance.now() - this.wokeAt) / 60000));
    this.music.set(mus);
    this.music.update();
    this.ui.update(dt, this.stats, this.env, this.player.yaw, this.player.headUnderwater, this.weather);
    this.refreshTimer -= dt;
    if (this.refreshTimer <= 0) { this.refreshTimer = 2; if (!this.ui.inventoryOpen) this.ui.refresh(); }

    this.juice.update(dt, (x, z) => this.terrain.heightAt(x, z));
    if (this.running) this.juice.applyCamera(dt, this.player.sprinting);
    this.grade.apply(this.env.grade);
    this.grade.render(this.camera);
    inp.endFrame();
  }
}

// Let the loading text paint before the heavy world generation
requestAnimationFrame(() => setTimeout(async () => {
  try {
    await loadModels();
    window.game = new Game();
  } catch (e) {
    document.getElementById('loading').textContent = 'Failed to start: ' + e.message;
    throw e;
  }
}, 30));
