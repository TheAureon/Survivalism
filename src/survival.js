// Health, hunger, thirst, stamina and body warmth.
import { clamp } from './noise.js';

export class Survival {
  constructor() { this.reset(); }

  reset() {
    this.health = 100;
    this.food = 85;
    this.water = 80;
    this.stamina = 100;
    this.warmth = 100;
    this.staminaDelay = 0;
    this.speedFactor = 1;
    this.alive = true;
    this.cause = '';
    this.daysSurvived = 0;
  }

  damage(n, cause) {
    if (!this.alive) return;
    this.health -= n;
    if (this.health <= 0) { this.health = 0; this.alive = false; this.cause = cause; }
  }

  update(dt, ctx) {
    if (!this.alive) return;
    const { sprinting, swimming, night, nearFire, hasCoat, inWater, torch } = ctx;
    const exertion = sprinting ? 1.6 : swimming ? 1.4 : 1;
    this.food = clamp(this.food - 0.085 * exertion * dt, 0, 100);
    this.water = clamp(this.water - 0.13 * exertion * dt, 0, 100);

    if (sprinting) { this.stamina -= 16 * dt; this.staminaDelay = 1; }
    else if (swimming) { this.stamina -= 3 * dt; this.staminaDelay = 0.5; }
    else {
      this.staminaDelay -= dt;
      if (this.staminaDelay <= 0) this.stamina += (this.food > 10 ? 15 : 6) * dt;
    }
    this.stamina = clamp(this.stamina, 0, 100);
    if (swimming && this.stamina <= 0) this.damage(4 * dt, 'drowned');

    let target = night ? (hasCoat ? 60 : 8) : 100;
    if (torch) target = Math.max(target, 35);
    if (inWater) target = Math.min(target, hasCoat ? 45 : 25);
    if (nearFire) target = 100;
    const rate = target > this.warmth ? 4 : 1.1;
    this.warmth += Math.sign(target - this.warmth) * Math.min(Math.abs(target - this.warmth), rate * dt);

    if (this.food <= 0) this.damage(0.8 * dt, 'starved');
    if (this.water <= 0) this.damage(1.2 * dt, 'died of thirst');
    if (this.warmth < 15) this.damage(0.5 * dt, 'froze to death');
    if (this.food > 50 && this.water > 50 && this.warmth > 40 && this.health < 100) {
      this.health = Math.min(100, this.health + 0.35 * dt);
    }
    this.speedFactor = (this.food <= 0 || this.water <= 0 ? 0.8 : 1) * (this.warmth < 25 ? 0.85 : 1);
  }
}
