import { drawCoin } from './art.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const step = 1 / 60;
export class Economy {
  constructor({ fx, sound: sound, rnd, onBest }) {
    Object.assign(this, { fx, sound: sound, rnd, onBest });
    this.hud = { x: 372, y: 8, w: 100, h: 28 };
    this.reset();
  }
  reset() {
    this.coins = 0;
    this.shown = 0;
    this.best = 0;
    this.payments = null;
    this.pop = 1;
    this.flash = 0;
    this.warmth = 0;
    this.enlarge = 0;
    this.floaters = [];
    this.whiteFrame = false;
  }
  pay(price, fromX, fromY, rarity) {
    const count = clamp(4 + Math.round(price / 28), 5, 14);
    const rest = price % count;
    const base = Math.floor(price / count);
    this.payments = {
      price,
      fromX,
      fromY,
      rarity,
      age: 0,
      next: 0,
      burst: false,
      coins: Array.from({ length: count }, (_, i) => {
        const sx = fromX + this.rnd() * 16 - 8;
        const sy = fromY + this.rnd() * 16 - 8;
        const last = i === count - 1;
        return {
          sx,
          sy,
          cx: sx + this.rnd() * 60 - 30,
          cy: sy - 40 - this.rnd() * 30,
          tx: this.hud.x + 16,
          ty: this.hud.y + 14,
          start: 0.18 + i * 0.035,
          duration: 0.463 + i * 5e-3 + this.rnd() * 4e-3,
          amount: base + (i < rest ? 1 : 0),
          phase: this.rnd() * Math.PI * 2,
          radius: last || i % 4 === 3 ? 6 : 5,
          last: last
        };
      })
    };
  }
  update(dt) {
    this.pop = 1 + (this.pop - 1) * Math.max(0, 1 - dt / 0.055);
    this.flash = Math.max(0, this.flash - dt / 0.14);
    this.warmth = Math.max(0, this.warmth - dt / 0.4);
    this.enlarge = Math.max(0, this.enlarge - dt / 0.3);
    for (const floater of this.floaters) floater.t += dt;
    this.floaters = this.floaters.filter((floater) => floater.t < floater.life);
    const payment = this.payments;
    if (!payment) {
      const gap = this.coins - this.shown;
      this.shown = Math.abs(gap) > 0.5 ? this.shown + gap * Math.min(1, dt * 9) : this.coins;
      return;
    }
    payment.age += dt;
    if (payment.age >= 0.18 && payment.age - dt < 0.18) this.sound.coinLaunch();
    if (!payment.burst && payment.age >= 0.12) {
      payment.burst = true;
      this.whiteFrame = true;
      this.fx.spawn("pickups/collect-burst", { x: payment.fromX, y: payment.fromY, scale: 0.66, alpha: 0.8, tag: "hud" });
    }
    while (payment.next < payment.coins.length) {
      const i = payment.next;
      const coin = payment.coins[i];
      if (payment.age < coin.start + coin.duration) break;
      this.deposit(coin, i, payment.rarity);
      payment.next++;
      if (coin.last) this.finish(payment);
    }
  }
  deposit(coin, i, rarity) {
    this.coins += coin.amount;
    this.shown += coin.amount;
    this.pop = 1.25;
    this.flash = 1;
    this.warmth = 1;
    this.sound.coin(i, coin.last);
    this.fx.spawn("impacts/hit-spark", { x: coin.tx, y: coin.ty, scale: 0.3, palette: "gold", alpha: 0.8, tag: "hud" });
    if (rarity === 3) {
      this.fx.spawn("water/ripples", { x: coin.tx, y: coin.ty, scale: 0.35, palette: "gold", alpha: 0.24, duration: 0.19, tag: "hud" });
    }
  }
  finish(payment) {
    this.shown = this.coins;
    const { price } = payment;
    const x = this.hud.x + this.hud.w - 24;
    const y = this.hud.y + this.hud.h + 24;
    this.floaters.push({ x, y, text: "+" + price, t: 0, life: 1.2, big: price >= 100 });
    if (price >= 180) {
      this.fx.spawn("ui/confetti", { x: x - 24, y: y - 28, alpha: 0.75, scale: 0.8, tag: "hud" });
      this.enlarge = 1;
      this.sound.thump();
    }
    if (price > this.best) {
      this.best = price;
      this.onBest();
    }
    this.payments = null;
  }
  draw(ctx) {
    const payment = this.payments;
    if (!payment) return;
    for (const coin of payment.coins.slice(payment.next)) {
      const t = (payment.age - coin.start) / coin.duration;
      if (t < 0 || t >= 1) continue;
      const previous = t - step / coin.duration;
      if (previous >= 0) {
        const ghost = flightPoint(coin, previous);
        ctx.globalAlpha = 0.25;
        drawCoin(ctx, ghost.x, ghost.y, coin.phase + previous * 8, coin.radius, payment.rarity === 3);
        ctx.globalAlpha = 1;
      }
      const p = flightPoint(coin, t);
      drawCoin(ctx, p.x, p.y, coin.phase + t * 8, coin.radius, payment.rarity === 3);
    }
  }
}

function flightPoint(coin, t) {
  const { sx, sy, cx, cy, tx, ty, phase } = coin;
  const u = 1 - t;
  const dx = u * (cx - sx) + t * (tx - cx);
  const dy = u * (cy - sy) + t * (ty - cy);
  const wiggle = Math.sin(t * Math.PI * 4 + phase) * u / (Math.hypot(dx, dy) || 1);
  return {
    x: u * u * sx + 2 * u * t * cx + t * t * tx - dy * wiggle,
    y: u * u * sy + 2 * u * t * cy + t * t * ty + dx * wiggle
  };
}

