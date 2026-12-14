import { RODS, rodLines, rollFish } from './data.js';
import { drawBobber, drawFish, px, PAL } from './art.js';
import { FISHING_SPOTS, ISLAND_X, ISLAND_Y, ISLAND_W, ISLAND_H, isLand, waterZone } from './landscape.js';

export const FISH_CFG = {
  charge: .62, release: 2 / 60, nibble: .7, bite: .62, sink: 2 / 60, hook: .12,
  appraise: 1.15, priceLock: .88, land: .55, warning: .75, red: .90,
  protection: .60, breakTime: 1.2,
};

const cfg = FISH_CFG;
const hookFlex = 11.5;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const mix = (a, b, t) => a + (b - a) * t;
const out = t => 1 - (1 - clamp(t)) ** 3;
const bracket = (a, b, r) => a + (b - a) * r();

const ready = { lean: 0, lift: 0, handX: 13, handY: -21, elbow: 5, turn: 0 };
const wind = { lean: -5, lift: 0, handX: -5, handY: -28, elbow: 4, turn: .9 };
const cast = { lean: 5, lift: 1, handX: 21, handY: -21, elbow: 1, turn: 0 };
const pull = { lean: .8, lift: 0, handX: 13, handY: -22, elbow: 4, turn: 0 };
const reel = { lean: -3, lift: -2, handX: 12, handY: -27, elbow: 4, turn: .12 };
const raise = { lean: -4, lift: -3, handX: 11, handY: -32, elbow: 3, turn: .18 };

function blendPose(from, to, t) {
  return {
    lean: mix(from.lean, to.lean, t), lift: mix(from.lift, to.lift, t),
    handX: mix(from.handX, to.handX, t), handY: mix(from.handY, to.handY, t),
    elbow: mix(from.elbow, to.elbow, t), turn: mix(from.turn, to.turn, t),
  };
}

export class Fishing {
  constructor({ fx, sound, rnd, getLevel, fishOptions }) {
    Object.assign(this, { fx, sound, rnd, getLevel, fishOptions });
    this.state = 'IDLE';
    this.time = 0;
    this.age = 0;
    this.freeze = 0;
    this.onEvent = () => {};
  }

  get active() { return this.state !== 'IDLE'; }

  event(type) { this.onEvent(type, this); }

  start(x, y, spot = FISHING_SPOTS[0]) {
    if (this.active) return;
    this.x = Math.round(x);
    this.y = Math.round(y);
    this.spot = spot;
    this.dir = spot.dx < 0 ? -1 : 1;
    this.level = this.getLevel();
    this.power = 0;
    this.rodAngle = -25;
    this.bend = -2;
    this.go('CHARGE');
    this.event('charge');
  }

  go(state) {
    this.state = state;
    this.age = 0;
    if (state === 'IDLE' || state === 'LAND') this.sound.reel(false, 0);
    if (state === 'IDLE') {
      this.result = null;
      this.bobs = null;
      this.freeze = 0;
    }
  }

  update(dt, input) {
    this.time += dt;
    if (!this.active) return;
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.age += dt;
    switch (this.state) {
      case 'CHARGE':
        if (!input.down) { this.release(); break; }
        this.power = clamp((input.hold || 0) / cfg.charge);
        this.rodAngle = mix(-25, -74, out(this.power));
        this.bend = -2 - 6 * this.power;
        break;
      case 'RELEASE':
        this.rodAngle = mix(this.releaseAngle, 12, out(this.age / cfg.release));
        this.bend = 10;
        if (this.age >= cfg.release) this.go('FLIGHT');
        break;
      case 'FLIGHT': {
        const t = clamp(this.age / this.flightTime);
        this.rodAngle = mix(12, -27, out(t));
        this.bend = 6 * (1 - t);
        for (const bob of this.bobs) {
          bob.x = mix(this.x + 33 * this.dir, bob.target, t);
          bob.y = mix(this.y - 30, bob.surface, t) - this.arc * 4 * t * (1 - t);
        }
        if (t >= 1) {
          this.splash();
          this.event('splash');
          this.go('WAIT');
        }
        break;
      }
      case 'WAIT':
        const breath = Math.sin(this.time * 2.5);
        this.rodAngle = -28 + breath * 1.3;
        this.bend = 1.5 + breath;
        for (const [i, bob] of this.bobs.entries()) bob.y = bob.surface + Math.sin(this.time * 2.6 + i) * .8;
        if (this.age >= this.wait) this.go('NIBBLE');
        break;
      case 'NIBBLE': {
        const t = this.age / cfg.nibble;
        this.rodAngle = -28 + Math.sin(t * this.nibbles * Math.PI * 2) * 2;
        this.bend = 2;
        for (const [i, bob] of this.bobs.entries()) bob.y = bob.surface + 5 * Math.max(0, Math.sin(t * this.nibbles * Math.PI * 2 + i * .4)) ** 5;
        if (t < 1) break;
        this.go('BITE');
        this.sound.bite();
        this.fx.spawn('ui/exclamation', { x: this.bobs[0].x, y: this.bobs[0].surface - 22, scale: .8 });
        for (const bob of this.bobs) this.fx.spawn('water/ripples', { x: bob.x, y: bob.surface, scale: .53, alpha: .8 });
        break;
      }
      case 'BITE': {
        const tug = out(this.age / .12);
        this.rodAngle = mix(-28, -30, tug);
        this.bend = mix(2, 4, tug);
        for (const bob of this.bobs) bob.y = bob.surface + 16 * out(this.age / cfg.sink);
        if (input.pressed && this.age <= cfg.bite) this.hook();
        else if (this.age >= cfg.bite) this.fail('miss');
        break;
      }
      case 'HOOK':
        this.rodAngle = mix(this.hookAngle, -38, out(this.age / cfg.hook));
        this.bend = mix(this.hookBend, hookFlex, out(this.age / cfg.hook));
        if (this.age >= cfg.hook) this.go('FIGHT');
        break;
      case 'FIGHT':
        this.fight(dt, input.down);
        break;
      case 'LAND':
        this.rodAngle = mix(this.landAngle, -45, out(this.age / cfg.land));
        this.bend = mix(this.landBend, 1, out(this.age / cfg.land));
        if (this.age >= cfg.land) {
          if (this.result.chest) {
            this.event('chest');
            this.go('IDLE');
          } else {
            this.go('APPRAISE');
            this.event('appraise');
          }
        }
        break;
      case 'APPRAISE':
        if (this.age >= cfg.priceLock && this.age - dt < cfg.priceLock) this.sound.price();
        if (this.age >= cfg.appraise) {
          this.event('accept');
          this.go('IDLE');
        }
        break;
    }
  }

  release() {
    this.releaseAngle = this.rodAngle;
    this.releasePose = blendPose(ready, wind, out(this.power));
    this.flightTime = mix(.5, .8, this.power);
    this.arc = mix(33, 65, this.power);
    this.bobs = Array.from({ length: rodLines(this.level) }, (_, line) => this.castTarget(line));
    const items = [];
    this.castOptions = this.fishOptions();
    for (const [line, bob] of this.bobs.entries()) {
      items.push(rollFish(this.level, line, this.rnd, {
        ...this.castOptions, drawn: items, zone: waterZone(bob.target, bob.surface),
      }));
    }
    this.result = { items, price: items.reduce((sum, fish) => sum + fish.price, 0) };
    this.wait = bracket(1.5, 3.9, this.rnd) * (.955 ** (this.level - 1));
    this.nibbles = this.rnd() < .5 ? 1 : 2;
    this.go('RELEASE');
    this.sound.cast();
    this.event('cast');
  }

  castTarget(line) {
    const { dx, dy } = this.spot;
    const side = [0, 22, -22][line];
    const reach = mix(84, 185, this.power) + (this.level - 1) * 2.5
      + (line === 2 && this.level >= 8 ? 30 : line === 1 ? -15 : 0);
    const point = distance => ({
      x: clamp(this.x + dx * distance - dy * side, ISLAND_X + 12, ISLAND_X + ISLAND_W - 12),
      y: clamp(this.y + dy * distance + dx * side, ISLAND_Y + 12, ISLAND_Y + ISLAND_H - 14),
    });
    let edge = 32;
    while (edge < 275) {
      const p = point(edge);
      if (!isLand(p.x, p.y)) break;
      edge += 4;
    }
    const near = point(edge + 9), target = point(Math.max(edge + 23, reach));
    return { x: this.x + 33 * this.dir, y: this.y - 30, surface: target.y, targetY: target.y, target: target.x, near };
  }

  addSchoolCatch(point) {
    const { items } = this.result;
    const fish = rollFish(this.level, 0, this.rnd, { ...this.castOptions, drawn: items, zone: waterZone(point.x, point.y) });
    items.push(fish);
    this.result.price += fish.price;
    this.wait *= .52;
  }

  splash(audible = true) {
    for (const bob of this.bobs) {
      this.fx.spawn('water/splash', { x: bob.x, y: bob.surface, scale: .65 + this.power * .29, alpha: .85 });
      this.fx.spawn('water/ripples', { x: bob.x, y: bob.surface + 1, scale: .65, alpha: .7 });
    }
    if (audible) this.sound.floatSplash(this.power);
  }

  hook() {
    this.distance = 1;
    this.tension = .2;
    this.nextTug = bracket(1.25, 1.75, this.rnd);
    this.tugAge = Infinity;
    this.pulling = true;
    this.breakAge = 0;
    this.hookAngle = this.rodAngle;
    this.hookBend = this.bend;
    this.go('HOOK');
    const bob = this.bobs[0];
    this.sound.hook();
    this.fx.spawn('impacts/hit-spark', { x: bob.x, y: bob.surface - 3, scale: .66, alpha: .65 });
    this.fx.spawn('water/splash', { x: bob.x, y: bob.surface, scale: .8, alpha: .8 });
  }

  fight(dt, pulling) {
    this.pulling = !!pulling;
    this.tugAge += dt;
    if (this.age >= this.nextTug) {
      this.nextTug = this.age + bracket(1.4, 2.1, this.rnd);
      this.tugAge = 0;
      const bob = this.bobs[0];
      this.fx.spawn('water/rain-splash', { x: bob.x, y: bob.surface, scale: .59, alpha: .8 });
      this.sound.tug();
    }
    const tugLoad = this.tugAge >= .18 && this.tugAge < .42 ? .19 : 0;
    this.tension = clamp(this.tension + ((pulling ? .14 : -.24) + tugLoad) * dt, 0,
      this.age < cfg.protection ? .74 : 1);
    if (pulling) this.distance = clamp(this.distance - .17 * dt);
    const tug = Math.sin(Math.PI * clamp((this.tugAge - .12) / .48));
    this.rodAngle = mix(this.rodAngle, pulling ? -38 : -34, 1 - Math.exp(-dt * 9));
    const flex = hookFlex + (this.tension - .2) * 5.5 + tug * 1.8;
    this.bend = mix(this.bend, flex, 1 - Math.exp(-dt * 12));
    this.sound.reel(pulling, this.tension);
    for (const [i, bob] of this.bobs.entries()) {
      bob.x = mix(bob.near.x, bob.target, this.distance);
      bob.surface = mix(bob.near.y, bob.targetY, this.distance);
      bob.y = bob.surface + Math.sin(this.time * 9 + i) * .6;
    }
    this.breakAge = this.tension >= cfg.red ? this.breakAge + dt : 0;
    if (this.breakAge >= cfg.breakTime) this.fail('snap');
    else if (this.distance <= 0) {
      this.landAngle = this.rodAngle;
      this.landBend = this.bend;
      this.landPose = this.actorPose();
      this.go('LAND');
      this.freeze = .05;
      this.sound.land();
      this.event('land');
      this.splash(false);
    }
  }

  fail(type) {
    const bob = this.bobs[0];
    const snap = type === 'snap';
    this.fx.spawn(snap ? 'lightning/spark-arc' : 'water/drip', {
      x: bob.x, y: bob.surface, scale: .67, alpha: .75,
    });
    if (snap) this.sound.snap();
    this.go('IDLE');
    this.event(type);
  }

  fishPositions() {
    const landed = this.state === 'APPRAISE';
    const t = landed ? 1 : clamp(this.age / cfg.land);
    return this.result.items.map((_, i) => {
      const bob = this.bobs[i] ?? this.bobs[0];
      return {
        x: mix(bob.x, this.x + (25 + i * 20) * this.dir, t),
        y: mix(bob.y, this.y - 42 - (i % 2) * 13, t) - 37 * 4 * t * (1 - t),
        size: mix(.39, .69, t),
      };
    });
  }

  actorPose() {
    const breath = Math.sin(this.time * 2.5);
    const still = {
      ...ready, lean: breath * .8, lift: breath * .65,
      handY: ready.handY + breath * .8,
    };
    switch (this.state) {
      case 'CHARGE':
        return blendPose(ready, wind, out(this.power));
      case 'RELEASE':
        return blendPose(this.releasePose, cast, out((this.age + 1 / 60) / cfg.release));
      case 'FLIGHT':
        return blendPose(cast, still, out(this.age / .25));
      case 'BITE':
        return blendPose(still, pull, out(this.age / .065));
      case 'HOOK':
        return blendPose(pull, reel, out(this.age / cfg.hook));
      case 'FIGHT': {
        const windUp = mix(1, this.pulling ? 1 : .86, out(this.age / .35));
        const posed = blendPose(still, reel, windUp);
        posed.handY += this.pulling ? Math.sin(this.time * 10) * .45 : 0;
        return posed;
      }
      case 'LAND':
        return blendPose(this.landPose, raise, out(this.age / .32));
      case 'APPRAISE':
        return blendPose(raise, still, .52 * out(this.age / .55));
      default:
        return still;
    }
  }

  draw(ctx, angler = null, rig = null, showCatch = true) {
    if (!this.active) {
      if (angler?.facing === 'side') this.drawRods(ctx, angler.x, angler.y, -21, 0, this.getLevel(), null, angler.dir, 1.75);
      return;
    }
    if (this.state === 'LAND' || this.state === 'APPRAISE') {
      const angle = this.state === 'LAND' ? this.rodAngle : mix(-45, -33, out(this.age / .55));
      this.drawRods(ctx, this.x, this.y, angle, this.bend, this.level, null, this.dir, 1.75, rig);
      if (showCatch && !this.result.chest) for (const [i, p] of this.fishPositions().entries()) drawFish(ctx, p.x, p.y, this.result.items[i], p.size, this.time * 8 + i);
      return;
    }
    this.drawRods(ctx, this.x, this.y, this.rodAngle, this.bend, this.level, this.bobs, this.dir, 1.75, rig);
    if (this.state === 'CHARGE') {
      for (let line = 0; line < rodLines(this.level); line++) {
        const { target, surface } = this.castTarget(line);
        px(ctx, target - 9, surface - 3, 5, 2, '#e1f0d8b8');
        px(ctx, target + 4, surface - 3, 5, 2, '#e1f0d8b8');
        px(ctx, target - 5, surface + 3, 10, 1, '#e1f0d8b8');
      }
    }
    if (!this.bobs) return;
    for (const [i, bob] of this.bobs.entries()) {
      const hue = i === 2 && this.level === 10 ? 'gold' : i === 1 ? 'blue' : i === 2 || this.level >= 9 ? 'green' : null;
      if (this.state === 'FIGHT') {
        ctx.globalAlpha = .25 + (1 - this.distance) * .32;
        pixelShadow(ctx, bob.x, bob.y + 14, this.time * 7 + i);
        ctx.globalAlpha = 1;
      }
      if (this.level >= 9) {
        px(ctx, bob.x - 7, bob.y - 7, 14, 7, i === 2 ? '#f5cb6144' : '#b4ff9d44');
      }
      drawBobber(ctx, bob.x, bob.surface, bob.y - bob.surface, this.state === 'FLIGHT' || this.state === 'RELEASE', hue, 2);
    }
    if (this.state === 'FIGHT') this.drawTension(ctx);
  }

  drawRods(ctx, x, y, angle, bend, level, bobs, dir = 1, scale = 1, rig = null) {
    const look = RODS[level - 1];
    const count = rodLines(level);
    const len = (26 + Math.floor((level - 1) / 2)) * scale;
    const theta = angle * Math.PI / 180;
    ctx.save();
    const originY = Math.round(y + (rig?.handY ?? -11 * scale));
    ctx.translate(Math.round(x), originY);
    if (dir < 0) ctx.scale(-1, 1);
    const grip = { x: rig?.handX ?? 5 * scale, y: 0 };
    const joint = len * .49;
    const middle = rodArc(ctx, grip, 0, joint, theta, bend, 0, len, '#67533b');
    px(ctx, grip.x - 1, grip.y - 1, 5 * scale, 2 * scale, look.grip);
    const reelSize = (level >= 7 ? 3 : 2) * scale;
    px(ctx, grip.x + 1, grip.y + 1, reelSize + 1, reelSize, look.reel);
    px(ctx, grip.x + 1, grip.y + reelSize, 1, 1, "#604437");
    if (level >= 6) px(ctx, middle.x - 1, middle.y - 1, 2, 2, look.reel);
    for (let i = 0; i < count; i++) {
      const size = len + (i === 2 && level >= 8 ? 8 * scale : i === 1 ? -5 * scale : 0);
      const spread = count === 1 ? 0 : [count === 3 ? 0 : -.08, .32, -.31][i];
      const tip = rodArc(ctx, middle, joint, size, theta, bend, spread, len, look.tip);
      px(ctx, tip.x, tip.y, 1, 1, level >= 8 ? "#b9f1d6" : "#e1c49b");
      const bob = bobs?.[i];
      if (!bob) continue;
      const taut = this.state === 'HOOK' || this.state === 'FIGHT' || this.state === 'BITE';
      const end = { x: (bob.x - x) * dir, y: (taut ? bob.surface + 7 : bob.y - 3 * scale) - originY };
      const sag = taut ? 0 : 5 * scale;
      pixelCurve(ctx, tip, { x: (tip.x + end.x) / 2, y: (tip.y + end.y) / 2 + sag }, end, i === 2 ? "#eddaa0" : "#dae2c8");
    }
    ctx.restore();
  }

  drawTension(ctx) {
    const bob = this.bobs[0], x = Math.round(bob.x) - 16, y = Math.round(bob.y) + 32;
    const colors = this.tension >= cfg.red ? ['#bc5146','#ffb9a2']
      : this.tension >= cfg.warning ? ['#c58442','#ffdc9b'] : ['#6aa391','#a9dbbb'];
    const fill = Math.max(1, Math.round(30 * this.tension));
    px(ctx, x - 1, y - 1, 34, 9, PAL.ink);
    px(ctx, x, y, 32, 7, PAL.cream);
    px(ctx, x + 1, y + 1, fill, 5, colors[0]);
    px(ctx, x + 1, y + 1, fill, 1, colors[1]);
    px(ctx, x + 23, y + 1, 1, 5, '#ab9277');
    px(ctx, x + 28, y + 1, 1, 5, '#9d6b5d');
    px(ctx, x + 15, y - 3, 3, 2, PAL.ink);
  }
}

function rodArc(ctx, start, from, to, angle, bend, spread, baseLength, color) {
  const steps = Math.ceil((to - from) * 2);
  const segment = (to - from) / steps;
  let { x, y } = start;
  const points = [start];
  for (let i = 0; i < steps; i++) {
    const distance = from + segment * (i + .5);
    const flex = clamp((distance / baseLength - .34) / .66);
    const fork = from ? (i + .5) / steps : 0;
    const heading = clamp(angle + bend * .092 * flex ** 1.65 + spread * fork ** 2, -Math.PI / 2, Math.PI * .40);
    x += Math.cos(heading) * segment;
    y += Math.sin(heading) * segment;
    points.push({ x, y });
  }
  for (const point of points) px(ctx, point.x, point.y + 1, 1, 1, '#574332');
  for (const point of points) px(ctx, point.x, point.y, 1, 1, color);
  return { x, y };
}

function pixelCurve(ctx, a, b, c, color) {
  const length = Math.hypot(a.x - b.x, a.y - b.y) + Math.hypot(b.x - c.x, b.y - c.y);
  const samples = Math.ceil(length / .33) || 1;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples, u = 1 - t;
    px(ctx, a.x * u * u + 2 * b.x * u * t + c.x * t * t, a.y * u * u + 2 * b.y * u * t + c.y * t * t, 1, 1, color);
  }
}

function pixelShadow(ctx, x, y, time) {
  px(ctx, x - 5, y - 2, 11, 4, '#244347');
  px(ctx, x - 3, y - 3, 7, 6, '#244347');
  px(ctx, x + 6, y - 2 + Math.sin(time), 3, 4, '#244347');
}
