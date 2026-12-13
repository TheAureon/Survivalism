// Physiology: calories, hydration, rest, stamina, core body temperature,
// wetness and medical conditions. Rates are per in-game hour (`gh`) except
// stamina, which works in real seconds.
import { clamp } from './noise.js';

export const COMFORT_TEMP = 20; // feels-like °C at which the body neither gains nor loses heat

export class Survival {
  constructor() { this.reset(); }

  reset() {
    this.health = 100;
    this.food = 75;
    this.water = 70;
    this.rest = 85;
    this.stamina = 100;
    this.maxStamina = 100;
    this.bodyTemp = 37;
    this.wetness = 0;
    this.feelsLike = 20;
    this.cond = { bleeding: 0, sprain: 0, splinted: false, foodPoisoning: 0, dysentery: 0 };
    this.staminaDelay = 0;
    this.speedFactor = 1;
    this.canSprint = true;
    this.canJump = true;
    this.alive = true;
    this.cause = '';
    this.lastDamageCause = '';
  }

  // Warmth bar maps core temperature 31..37 °C to 0..100
  get warmth() { return clamp((this.bodyTemp - 31) / 6 * 100, 0, 100); }

  damage(n, cause) {
    if (!this.alive || n <= 0) return;
    this.health -= n;
    this.lastDamageCause = cause;
    if (this.health <= 0) { this.health = 0; this.alive = false; this.cause = cause; }
  }

  bleed(severity) { this.cond.bleeding = Math.min(1, this.cond.bleeding + severity); }
  sprain(hours) { this.cond.sprain = Math.max(this.cond.sprain, hours); this.cond.splinted = false; }
  poison(hours) { this.cond.foodPoisoning = Math.max(this.cond.foodPoisoning, hours); }
  infectWater(hours) { this.cond.dysentery = Math.max(this.cond.dysentery, hours); }

  get conditions() {
    const c = this.cond, list = [];
    if (c.bleeding > 0.02) list.push({ id: 'bleeding', label: c.bleeding > 0.5 ? 'Heavy bleeding' : 'Bleeding', bad: true });
    if (c.sprain > 0) list.push({ id: 'sprain', label: `Sprained ankle${c.splinted ? ' (splinted)' : ''} ${Math.ceil(c.sprain)}h`, bad: true });
    if (c.foodPoisoning > 0) list.push({ id: 'poison', label: `Food poisoning ${Math.ceil(c.foodPoisoning)}h`, bad: true });
    if (c.dysentery > 0) list.push({ id: 'dysentery', label: `Dysentery ${Math.ceil(c.dysentery)}h`, bad: true });
    if (this.bodyTemp < 33) list.push({ id: 'hypo2', label: 'Severe hypothermia', bad: true });
    else if (this.bodyTemp < 35) list.push({ id: 'hypo1', label: 'Hypothermia', bad: true });
    else if (this.bodyTemp < 36.2) list.push({ id: 'cold', label: 'Cold, shivering', bad: false });
    if (this.wetness > 15) list.push({ id: 'wet', label: `Wet ${Math.round(this.wetness)}%`, bad: this.wetness > 60 });
    if (this.rest < 15) list.push({ id: 'exhausted', label: 'Exhausted', bad: true });
    else if (this.rest < 35) list.push({ id: 'tired', label: 'Tired', bad: false });
    if (this.food < 15) list.push({ id: 'starving', label: this.food <= 0 ? 'Starving' : 'Very hungry', bad: true });
    if (this.water < 15) list.push({ id: 'thirst', label: this.water <= 0 ? 'Dehydrated' : 'Very thirsty', bad: true });
    if (this.overburdened) list.push({ id: 'weight', label: 'Overburdened', bad: false });
    return list;
  }

  // dt: real seconds (stamina). gh: in-game hours elapsed. Returns events.
  update(dt, gh, ctx) {
    const events = [];
    if (!this.alive) return events;
    const c = this.cond;
    const { activity, swimming, inWater, sleeping } = ctx;

    // ---------- thermal ----------
    let feels = ctx.ambient - ctx.wind * (ctx.sheltered ? 0.15 : 0.6) - (this.wetness / 100) * 9 + ctx.insulation;
    // A fire makes up a cold deficit; it can't push you far past comfortable
    feels += Math.min(ctx.fireHeat, Math.max(0, 30 - feels));
    if (activity === 'sprint') feels += 6;
    else if (activity === 'walk') feels += 2;
    if (inWater) feels = ctx.waterTemp - 8 + ctx.insulation * 0.25 + (swimming ? 3 : 0);
    this.feelsLike = feels;
    let dT;
    if (feels < COMFORT_TEMP) dT = (feels - COMFORT_TEMP) * 0.05 * (ctx.cold ?? 1);
    else dT = this.bodyTemp < 37 ? Math.min(2.5, (feels - COMFORT_TEMP) * 0.2 + 0.3) : -0.2;
    this.bodyTemp = clamp(this.bodyTemp + dT * gh, 26, 37);
    if (this.bodyTemp > 36.99 && feels >= COMFORT_TEMP) this.bodyTemp = 37;

    // ---------- wetness ----------
    if (inWater) this.wetness = Math.min(100, this.wetness + (swimming ? 400 : 120) * gh);
    else if (ctx.rain > 0 && !ctx.sheltered) this.wetness = Math.min(100, this.wetness + ctx.rain * ctx.rainExposure * 45 * gh);
    else this.wetness = Math.max(0, this.wetness - (6 + ctx.sun * 10 + ctx.fireHeat * 2.5) * gh);

    // ---------- metabolism ----------
    const rates = {
      idle: [3, 4, -4], walk: [4, 5, -4.5], sprint: [9, 10, -8], swim: [8, 6, -7], sleep: [1.8, 2, 0],
    }[sleeping ? 'sleep' : swimming ? 'swim' : activity];
    let foodRate = rates[0], waterRate = rates[1];
    if (this.bodyTemp < 36) foodRate += 2.5; // shivering burns calories
    if (c.dysentery > 0) { waterRate += 7; foodRate += 1; }
    if (feels > 30) waterRate += 3; // sweating by the fire / sprinting in the sun
    const needs = ctx.needs ?? 1; // difficulty
    this.food = clamp(this.food - foodRate * needs * gh, 0, 100);
    this.water = clamp(this.water - waterRate * needs * gh, 0, 100);
    this.rest = clamp(this.rest + (sleeping ? ctx.sleepQuality : rates[2] * needs) * gh, 0, 100);

    // ---------- conditions ----------
    if (c.bleeding > 0) {
      this.damage(16 * c.bleeding * gh, 'bled out');
      c.bleeding = Math.max(0, c.bleeding - 0.22 * gh); // slow natural clotting
    }
    if (c.sprain > 0) c.sprain = Math.max(0, c.sprain - (c.splinted ? 3 : 1) * gh);
    if (c.sprain <= 0) c.splinted = false;
    if (c.foodPoisoning > 0) {
      c.foodPoisoning = Math.max(0, c.foodPoisoning - gh);
      if (Math.random() < 1.4 * gh) {
        this.food = Math.max(0, this.food - 10);
        this.water = Math.max(0, this.water - 12);
        this.stamina *= 0.3;
        events.push('vomit');
      }
    }
    if (c.dysentery > 0) c.dysentery = Math.max(0, c.dysentery - gh);

    // ---------- damage / healing ----------
    if (this.food <= 0) this.damage(4 * gh, 'starved to death');
    if (this.water <= 0) this.damage(10 * gh, 'died of dehydration');
    if (this.bodyTemp < 33) this.damage((33 - this.bodyTemp) * 7 * gh, 'froze to death');
    const healthy = c.bleeding <= 0.02 && c.foodPoisoning <= 0 && c.dysentery <= 0;
    if (healthy && this.food > 25 && this.water > 25 && this.bodyTemp > 36 && this.health < 100) {
      this.health = Math.min(100, this.health + (sleeping ? 8 : 3) * gh);
    }

    // ---------- stamina (real time) ----------
    let maxS = 100;
    if (this.rest < 35) maxS *= 0.45 + 0.55 * (this.rest / 35);
    if (this.food < 5) maxS *= 0.6;
    if (this.water < 5) maxS *= 0.6;
    if (c.foodPoisoning > 0) maxS *= 0.6;
    if (this.bodyTemp < 35) maxS *= 0.7;
    if (ctx.carry > ctx.carryLimit) maxS *= 0.75;
    this.maxStamina = maxS;
    if (!sleeping) {
      if (activity === 'sprint') { this.stamina -= (ctx.carry > ctx.carryLimit ? 20 : 14) * dt; this.staminaDelay = 1; }
      else if (swimming) { this.stamina -= 2.5 * dt; this.staminaDelay = 0.5; }
      else {
        this.staminaDelay -= dt;
        if (this.staminaDelay <= 0) this.stamina += 12 * (this.bodyTemp < 35 ? 0.5 : 1) * dt;
      }
    } else this.stamina = maxS;
    this.stamina = clamp(this.stamina, 0, maxS);
    if (swimming && this.stamina <= 0) this.damage(30 * dt, 'drowned');

    // ---------- movement limits ----------
    const over = ctx.carry - ctx.carryLimit;
    this.overburdened = over > 0;
    this.speedFactor = (c.sprain > 0 ? (c.splinted ? 0.75 : 0.6) : 1)
      * (this.bodyTemp < 35 ? 0.85 : 1)
      * (this.rest < 15 ? 0.85 : 1)
      * (this.food <= 0 || this.water <= 0 ? 0.8 : 1)
      * (over > 0 ? Math.max(0.45, 1 - over * 0.04) : 1);
    this.canSprint = c.sprain <= 0 && over < 8 && this.stamina > 2;
    this.canJump = c.sprain <= 0 && over < 8;
    if (this.rest <= 0) events.push('collapse');
    return events;
  }
}
