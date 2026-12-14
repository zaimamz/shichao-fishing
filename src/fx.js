import { W, H } from './data.js';
// pixelFX 适配层：把特效画进一个独立小画布，再叠到世界画布上。
// 全部特效来自 vendor/pixelfx（MIT），只保留治愈系会用到的那些。
import { createFrame, clearFrame, createFx } from '../vendor/pixelfx/src/core/index.js';
import { registry } from '../vendor/pixelfx/src/fx/index.js';

export const RAMP = {
  cream: ['#4a4238', '#8b7a60', '#c7ae86', '#e8d9b6', '#f7efd9'],
  water: ['#2f4f56', '#4c7d84', '#6fa6a8', '#a3cfc6', '#e2f0dc'],
  gold: ['#4a3a20', '#8a6a34', '#c99b45', '#f3c96b', '#fff6cf'],
  pink: ['#5c4340', '#9a6a63', '#c98d7c', '#e8b7a2', '#f7e2cd'],
  leaf: ['#3d4a3a', '#5d7a55', '#82a06c', '#a8c08c', '#e6e6b8'],
  night: ['#1c2a38', '#2f4557', '#4b6b7f', '#7fa0b0', '#cfe0e4'],
};

// 每种特效的默认观感：缩放 / 调色 / 光强 / 裁剪时长 / 层级
export const LOOK = {
  'spawn/poof':               [0.55, 'cream', 0.18, 0.55, 'front'],
  'arcane/spell-charge':      [0.40, 'water', 0.16, 0,    'front'],
  'melee/whip-crack':         [0.75, 'cream', 0.22, 0.34, 'front'],
  'impacts/hit-spark':        [0.55, 'cream', 0.18, 0.26, 'front'],
  'water/splash':             [1.05, 'water', 0.28, 0.95, 'back'],
  'water/ripples':            [0.90, 'water', 0.16, 0,    'back'],
  'water/bubbles':            [0.70, 'water', 0.16, 0.80, 'back'],
  'water/drip':               [0.80, 'water', 0.16, 0.45, 'back'],
  'water/rain-splash':        [0.70, 'water', 0.18, 0.40, 'back'],
  'ui/exclamation':           [0.42, 'cream', 0.20, 0.60, 'front'],
  'lightning/spark-arc':      [0.30, 'cream', 0.12, 0.14, 'front'],
  'pickups/collect-burst':    [0.85, 'gold',  0.22, 1.05, 'front'],
  'pickups/loot-beam':        [0.90, 'gold',  0.34, 1.20, 'back'],
  'ui/confetti':              [0.95, 'pink',  0.20, 2.00, 'front'],
  'weather/god-rays':         [1.5,  'gold',  0.16, 0,    'back'],
  'weather/cherry-blossoms':  [1.5,  'pink',  0.15, 0,    'front'],
  'weather/falling-leaves':   [1.5,  'leaf',  0.16, 0,    'front'],
  'weather/fireflies':        [1.5,  'gold',  0.20, 0,    'front'],
  'weather/clouds':           [1.5,  'night', 0.14, 0,    'back'],
  'weather/shooting-stars':   [1.5,  'cream', 0.16, 0,    'back'],
  'fire/campfire':            [0.55, 'gold',  0.30, 0,    'back'],
  'fire/candle':              [0.35, 'gold',  0.24, 0,    'back'],
  'transitions/iris':         [1.5,  'cream', 0.15, 1.05, 'front'],
  'status/sleep':             [0.62, 'cream', 0.16, 1.20, 'front'],
  'holy/heal':                [0.62, 'gold',  0.20, 1.15, 'front'],
  'holy/blessing':            [0.55, 'gold',  0.18, 1.65, 'front'],
  'critters/fish-school':     [0.85, 'water', 0.14, 0,    'back'],
  'critters/butterfly':       [0.42, 'pink',  0.16, 0,    'front'],
  'critters/bird':            [0.50, 'cream', 0.14, 0,    'back'],
  'critters/frog':            [0.40, 'leaf',  0.16, 0,    'back'],
  'critters/jellyfish':       [0.50, 'water', 0.16, 0,    'back'],
  'critters/wisp':            [0.40, 'water', 0.14, 0,    'back'],
  'nature/healing-bloom':     [0.50, 'leaf',  0.20, 2.20, 'back'],
  'nature/leaf-storm':        [0.60, 'leaf',  0.16, 1.30, 'front'],
};

const MAX = 14, MAX_WEATHER = 3;

function makeSurface(w, h) {
  const mk = (draw) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.imageSmoothingEnabled = false;
    const img = cx.createImageData(w, h);
    return { cv, cx, img };
  };
  return { w, h, color: mk(), light: mk() };
}

function blit(frame, surf) {
  const n = frame.w * frame.h, C = frame.color, L = frame.light;
  const cd = surf.color.img.data, ld = surf.light.img.data;
  for (let i = 0; i < n; i++) {
    const c = C[i], j = i << 2;
    cd[j] = c & 255; cd[j + 1] = (c >>> 8) & 255; cd[j + 2] = (c >>> 16) & 255; cd[j + 3] = c >>> 24;
    const l = L[i] & 0xffffff;
    if (l) {
      ld[j] = l & 255; ld[j + 1] = (l >>> 8) & 255; ld[j + 2] = (l >>> 16) & 255; ld[j + 3] = 255;
    } else {
      ld[j] = 0; ld[j + 1] = 0; ld[j + 2] = 0; ld[j + 3] = 0;
    }
  }
  surf.color.cx.putImageData(surf.color.img, 0, 0);
  surf.light.cx.putImageData(surf.light.img, 0, 0);
}

export class Fx {
  constructor(rnd) {
    this.rnd = rnd;
    this.list = [];
    this.pool = new Map();
    this.seed = 1;
  }

  surface(w, h) {
    const key = w + 'x' + h;
    const q = this.pool.get(key) || [];
    this.pool.set(key, q);
    return q.pop() || makeSurface(w, h);
  }

  spawn(id, o = {}) {
    const mod = registry[id];
    if (!mod) return null;
    const look = LOOK[id] || [1, 'cream', 0.2, 0, 'front'];
    const [dScale, dPal, dLight, dCut, dPass] = look;
    const {
      x = 240, y = 135, scale = dScale, palette = dPal, light = dLight,
      alpha = 1, ageStart = 0, duration = dCut, tag = 'fx', group = null,
      text = null, label = null, durationScale = 1, layer = tag === 'hud' ? 'hud' : dPass, clip = null,
    } = o;

    const [w, h] = mod.meta.size;
    const origin = mod.meta.origin || [w / 2, h / 2];
    const frame = createFrame(w, h);
    const opts = {
      x: origin[0], y: origin[1], light,
      palette: RAMP[palette] || palette,
      seed: Math.floor(this.rnd() * 2 ** 30),
    };
    if (text !== null) opts.text = text;
    if (label !== null) opts.label = label;
    const fx = createFx(mod, opts);
    if (ageStart) fx.update(ageStart);

    const e = {
      id, frame, fx, origin, x, y, scale, alpha, duration, durationScale,
      pass: layer, renderPass: dPass, clip, tag, group, age: 0, stopping: false, surf: null,
    };
    this.list.push(e);
    this.trim();
    return e;
  }

  loop(id, o = {}) {
    const e = this.spawn(id, { ...o, duration: 0, tag: o.tag ?? 'weather' });
    return e;
  }

  trim() {
    const weather = this.list.filter(e => e.tag === 'weather');
    if (weather.length > MAX_WEATHER) this.remove(weather[0]);
    if (this.list.length <= MAX) return;
    this.remove(this.list.find(e => e.stopping) || this.list.find(e => e.tag === 'weather') || this.list[0]);
  }

  stop(group) {
    for (const e of this.list) if (e.group === group) { e.fx.stop(); e.stopping = true; }
  }

  clear() {
    while (this.list.length) this.remove(this.list[this.list.length - 1]);
  }

  remove(effect) {
    if (effect.surf) {
      this.pool.get(effect.surf.w + 'x' + effect.surf.h).push(effect.surf);
    }
    this.list.splice(this.list.indexOf(effect), 1);
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.age += dt;
      e.fx.update(dt / e.durationScale);
      if (e.duration && e.age >= e.duration && !e.stopping) { e.fx.stop(); e.stopping = true; }
      if (e.fx.done()) {
        this.remove(e);
      }
    }
  }

  draw(ctx, pass, [vx, vy, vw, vh] = [0, 0, W, H]) {
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    for (const e of this.list) {
      if (e.pass !== pass) continue;
      const left = Math.round(e.x - e.origin[0] * e.scale);
      const top = Math.round(e.y - e.origin[1] * e.scale);
      const w = Math.round(e.frame.w * e.scale);
      const h = Math.round(e.frame.h * e.scale);
      if (left > vx + vw || top > vy + vh || left + w < vx || top + h < vy) continue;
      // Reuse the ambient texture between updates while the camera still moves every frame.
      const ambientFrame = e.tag === 'weather' ? Math.floor(e.age * 20) : null;
      if (!e.surf || ambientFrame === null || e.ambientFrame !== ambientFrame) {
        clearFrame(e.frame);
        e.fx.draw(e.frame, e.renderPass === 'back' ? undefined : 'front');
        if (!e.surf) e.surf = this.surface(e.frame.w, e.frame.h);
        blit(e.frame, e.surf);
        e.ambientFrame = ambientFrame;
      }
      if (e.clip) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(...e.clip);
        ctx.clip();
      }
      ctx.globalAlpha = e.alpha;
      ctx.drawImage(e.surf.color.cv, 0, 0, e.frame.w, e.frame.h, left, top, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(e.surf.light.cv, 0, 0, e.frame.w, e.frame.h, left, top, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (e.clip) ctx.restore();
    }
    ctx.imageSmoothingEnabled = prevSmooth;
  }
}
