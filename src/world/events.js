// Events that break up the routine: a wolf pack that hunts on some nights,
// and a ship that passes by day and drops supplies if you signal it with a
// fire on the shore. The game calls update() every frame with game hours.
import * as THREE from 'three';
import { WATER_LEVEL } from './terrain.js';

const SHIP_HOURS = 3.2;     // how long a passing ship stays in sight
const SIGNAL_NEEDED = 0.6;  // hours a shore fire must burn while it passes

export class Events {
  constructor(game) {
    this.g = game;
    this.pack = null;        // { phase: 'warn' | 'hunt', t, wolves }
    this.ship = null;        // { t, from, to, signal, dropped }
    this.lastPackDay = 0;
    this.lastShipDay = 0;
    this.packChecked = -1;   // night (day number) already rolled for a pack
    this.shipChecked = -1;
  }

  get day() { return this.g.env.day; }

  update(dt, gh) {
    const g = this.g, env = g.env;
    if (!g.stats.alive || g.ended) return;
    const hour = env.hours;
    // ---------- wolf pack ----------
    // Rolled once each night, from the second night on
    const night = hour >= 20.5 || hour < 4;
    const nightId = hour < 4 ? this.day - 1 : this.day;
    if (night && !this.pack && this.packChecked !== nightId && this.day >= 2) {
      this.packChecked = nightId;
      const chance = Math.min(0.6, 0.28 * g.diff.wolves + (this.day - this.lastPackDay > 4 ? 0.2 : 0));
      if (Math.random() < chance) this.startPack();
    }
    if (this.pack) this.updatePack(dt, gh);

    // ---------- passing ship ----------
    if (!this.ship && hour > 8 && hour < 15 && this.shipChecked !== this.day && this.day >= 2) {
      this.shipChecked = this.day;
      if (this.day - this.lastShipDay >= 2 && Math.random() < 0.45) this.startShip();
    }
    if (this.ship) this.updateShip(dt, gh);
  }

  // ---------- the pack ----------
  startPack() {
    const g = this.g;
    this.lastPackDay = this.day;
    this.pack = { phase: 'warn', t: 0, wolves: [] };
    g.sound.howl?.();
    setTimeout(() => g.sound.howl?.(), 1400);
    g.ui.notice('Howls rise all around you, close and answering one another. The pack is hunting tonight.', true);
    g.ui.log('Get to a fire, or get your spear ready.');
  }

  updatePack(dt, gh) {
    const g = this.g, P = this.pack, p = g.player.pos;
    P.t += dt;
    if (P.phase === 'warn') {
      if (P.t > 25) {
        // Three wolves close in from different sides
        P.phase = 'hunt';
        P.t = 0;
        const fire = g.campfires.find((f) => f.lit && Math.hypot(f.x - p.x, f.z - p.z) < 10);
        for (let i = 0; i < 3; i++) {
          const a = g.wildlife.ambush(p.x, p.z);
          if (!a) continue;
          a.packHunter = true;
          P.wolves.push(a);
        }
        g.sound.growl?.('wolf');
        g.ui.log(fire ? 'Eyes shine at the edge of the firelight. They will not come into the light.' : 'Shapes move between the trees. Here they come.');
      }
      return;
    }
    const alive = P.wolves.filter((a) => a.alive);
    const killed = P.wolves.length - alive.length;
    if (!alive.length || g.env.hours >= 5 && g.env.hours < 20) {
      if (P.wolves.length && !alive.length) {
        g.ui.notice('The pack is broken. The night goes quiet.');
        g.chron.feat?.('wolfpack');
        g.sound.goal?.();
      } else if (P.wolves.length) {
        g.ui.notice(killed ? `Dawn. The pack slinks off, ${killed} fewer than it came.` : 'Dawn. The pack gives up and melts back into the woods.');
        for (const a of alive) { a.state = 'flee'; a.stateTime = 20; a.packHunter = false; }
      }
      this.pack = null;
    }
  }

  // ---------- the ship ----------
  startShip() {
    const g = this.g, L = g.lore;
    this.lastShipDay = this.day;
    // Crosses the sea off the landing beach, side to side
    const c = new THREE.Vector3(L.wreck.x + L.seaward.x * 330, 0, L.wreck.z + L.seaward.z * 330);
    const along = new THREE.Vector3(L.along.x, 0, L.along.z);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const from = c.clone().addScaledVector(along, -420 * dir), to = c.clone().addScaledVector(along, 420 * dir);
    this.ship = { t: 0, from, to, signal: 0, dropped: false, mesh: buildShip() };
    g.scene.add(this.ship.mesh);
    g.ui.notice('A sail! A ship is passing far out to sea. Light a fire on the shore to signal her.', true);
    g.sound.play?.('gull', { gain: 0.4 });
  }

  // A lit fire near the water, with smoke a lookout could see
  shoreFire() {
    const g = this.g;
    return g.campfires.find((f) => f.lit && f.fuel > 0.1 && g.terrain.heightAt(f.x, f.z) < 4.5) || null;
  }

  updateShip(dt, gh) {
    const g = this.g, S = this.ship;
    S.t += gh / SHIP_HOURS;
    const k = Math.min(1, S.t);
    S.mesh.position.lerpVectors(S.from, S.to, k);
    S.mesh.position.y = WATER_LEVEL + Math.sin(performance.now() * 0.0012) * 0.3;
    S.mesh.lookAt(S.to.x, S.mesh.position.y, S.to.z);
    S.mesh.rotation.z = Math.sin(performance.now() * 0.0009) * 0.04;
    const fire = this.shoreFire();
    if (fire && !S.dropped) {
      S.signal += gh;
      if (S.signal > SIGNAL_NEEDED) this.dropSupplies(fire);
    }
    if (k >= 1) {
      if (!S.dropped) g.ui.log('The sail dips below the horizon. Next time, have a fire burning on the beach.');
      g.scene.remove(S.mesh);
      this.ship = null;
    }
  }

  dropSupplies(fire) {
    const g = this.g, S = this.ship;
    S.dropped = true;
    // The barrel washes up on the beach nearest the fire
    const T = g.terrain;
    let best = null;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      for (let d = 3; d < 30; d += 1) {
        const x = fire.x + Math.cos(ang) * d, z = fire.z + Math.sin(ang) * d, y = T.heightAt(x, z);
        if (y < WATER_LEVEL + 0.4) { if (!best || d < best.d) best = { x: x - Math.cos(ang) * 1.5, z: z - Math.sin(ang) * 1.5, d, yaw: ang }; break; }
      }
    }
    const spot = best || { x: fire.x + 2, z: fire.z, yaw: 0 };
    const items = [['iron', 3 + Math.floor(Math.random() * 3)], ['jerky', 3], ['bandage', 2], ['cordage', 4]];
    if (Math.random() < 0.5) items.push(['waterskin', 1]);
    if (Math.random() < 0.35) items.push(['knife', 1]);
    g.flotsam.place({ x: spot.x, y: T.heightAt(spot.x, spot.z), z: spot.z, yaw: spot.yaw, tier: 'supply', items });
    g.ui.notice('The ship dips her flag and heaves something over the side. A barrel is drifting in toward your fire.');
    g.chron.feat?.('signal');
    g.sound.goal?.();
  }

  serialize() {
    return { lastPackDay: this.lastPackDay, lastShipDay: this.lastShipDay, packChecked: this.packChecked, shipChecked: this.shipChecked };
  }

  restore(d) {
    if (!d) return;
    Object.assign(this, { lastPackDay: d.lastPackDay || 0, lastShipDay: d.lastShipDay || 0, packChecked: d.packChecked ?? -1, shipChecked: d.shipChecked ?? -1 });
  }
}

// A small trading ketch, seen from far off: dark hull, two masts, pale sails
function buildShip() {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 0.9 });
  const sail = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 1, side: THREE.DoubleSide });
  const h = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 16), hull);
  h.position.y = 0.6;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5, 4), hull);
  bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.55);
  bow.position.set(0, 0.6, 10.2);
  g.add(h, bow);
  for (const [z, ht, w] of [[3, 15, 9], [-4, 11, 7]]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, ht, 6), hull);
    mast.position.set(0, ht / 2 + 1.5, z);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, ht * 0.75, 3, 3), sail);
    const pos = s.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w + 0.5) * Math.PI) * 0.9);
    s.geometry.computeVertexNormals();
    s.rotation.y = Math.PI / 2;
    s.position.set(0.4, ht * 0.55 + 1.5, z - 0.3);
    g.add(mast, s);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}
