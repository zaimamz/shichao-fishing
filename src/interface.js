import { W, H, FISH, PAL, RODS, ROD_COSTS, PERIODS, JOURNAL_PAGE_SIZE } from './data.js';
import { FISH_CFG } from './fishing.js';
import * as art from './art.js';
import { FISHING_SPOTS } from './landscape.js';

const pageSize = JOURNAL_PAGE_SIZE;
const muted = '#58716b';
const paper = '#f4e7ca';
export class Interface {
  reset(ctx) {
    this.ctx = ctx;
    this.labels = [];
    this.targets = [];
  }

  label(text, x, y, size = 10, options = {}) {
    this.labels.push({ text, x, y, size, options });
  }

  button(text, x, y, width, height, action, options = {}) {
    art.drawPlate(this.ctx, x, y, width, height, { fill: options.fill || paper, shadow: options.shadow });
    this.label(text, x + width / 2, y + height / 2, options.size || 11,
      { align: 'center', weight: 800, color: options.color });
    if (action) this.target(x, y, width, height, action);
  }

  target(x, y, width, height, action, draggable = false) {
    this.targets.push({ x, y, width, height, action, draggable });
  }

  hit(x, y) {
    this.drag = null;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (x < t.x || x > t.x + t.width || y < t.y || y > t.y + t.height) continue;
      if (t.draggable) this.drag = t.action;
      t.action(x, y);
      return true;
    }
    return false;
  }

  drawLabels(layer, fade = 0) {
    for (const { text, x, y, size, options } of this.labels) {
      const c = layer.ctx;
      c.save();
      c.globalAlpha = (options.alpha ?? 1) * (1 - fade);
      c.translate(Math.round(x), Math.round(y));
      if (options.scale) c.scale(options.scale, options.scale);
      layer.text(text, 0, 0, size, options.color || PAL.ink, options);
      c.restore();
    }
  }

  cover(game) {
    const c = this.ctx;
    art.drawIslandCover(c, 1, game.time);
    // Warm pixel reflections keep the title screen moving while the picture stays legible.
    for (let i = 0; i < 15; i++) {
      const x = 285 + ((i * 43) % 165);
      const y = 174 + ((i * 19) % 70);
      const wave = .18 + .16 * Math.sin(game.time * 2 + i);
      art.px(c, x, y, 4 + i % 9, 1, 'rgba(255,221,153,' + wave + ')');
    }
    const bob = Math.sin(game.time * 2.5);
    art.drawBobber(c, 319, 173, bob);
    art.px(c, 314, 179, 11, 1, '#e1d6ae88');
    art.px(c, 316, 181, 7, 1, '#e1d6ae44');
    const shade = c.createLinearGradient(235, 0, 480, 0);
    shade.addColorStop(0, '#112e3d00');
    shade.addColorStop(1, '#183845c8');
    art.px(c, 0, 0, W, H, shade);
    art.px(c, 327, 121, 104, 1, '#e5c98695');
    art.px(c, 365, 124, 28, 1, '#e5c98670');
    this.label('拾潮', 379, 71, 39,
      { align: 'center', weight: 900, color: '#fcf2ce', halo: '#254d50', shadow: true });
    this.label('海岸鱼志', 379, 106, 17,
      { align: 'center', weight: 700, color: '#ffe2a1', halo: '#29494c', shadow: true });
    this.button(game.hasSave ? '继续游戏' : '开始游戏', 326, 143, 106, 28,
      () => game.begin(), { size: 12, fill: '#f5e0a9' });
    if (game.hasSave) {
      this.button('重新开始', 326, 177, 106, 23, () => game.openRestart(), { size: 10 });
    }
    if (!game.touch) this.label('E / Enter', 379, game.hasSave ? 214 : 188, 8, { align: 'center', color: '#f3e5c2', halo: '#315b60', numeric: true });
    this.button('声音设置', 341, game.hasSave ? 225 : 206, 76, 19,
      () => game.openSoundSettings(), { size: 9, fill: '#e1d8bd', shadow: false });
    this.musicIcon(game);
  }

  musicIcon(game) {
    const c = this.ctx, x = 450, y = 24;
    const playing = !!game.sound.ok;
    const enabled = game.sound.settings.enabled;
    for (let dy = -13; dy <= 13; dy++) {
      const dx = Math.floor(Math.sqrt(13 ** 2 - dy ** 2));
      art.px(c, x - dx, y + dy, 2 * dx + 1, 1, '#e8d19b');
    }
    for (let dy = -11; dy <= 11; dy++) {
      const dx = Math.floor(Math.sqrt(11 ** 2 - dy ** 2));
      art.px(c, x - dx, y + dy, 2 * dx + 1, 1, '#234a50');
    }
    c.save();
    c.translate(x, y);
    if (playing) c.rotate(game.time * 2.8);
    const ink = playing ? '#f8e6ab' : '#9eb6b4';
    art.px(c, -5, 2, 6, 4, ink);
    art.px(c, -4, 1, 4, 6, ink);
    art.px(c, -1, -8, 2, 12, ink);
    art.px(c, 1, -8, 3, 2, ink);
    art.px(c, 3, -6, 2, 3, ink);
    c.restore();
    if (!enabled) for (let n = -7; n <= 7; n++) art.px(c, x + n, y + n, 2, 1, '#f2cf97');
    this.target(x - 20, y - 15, 39, 30, () => game.sound.toggle());
  }

  hud(game) {
    const c = this.ctx;
    const e = game.economy;
    const h = e.hud;
    const grow = Math.round(e.enlarge * 3);
    if (e.flash > 0) {
      c.globalAlpha = e.flash;
      art.px(c, h.x - 2 - grow, h.y - 2 - grow, h.w + 4 + grow * 2, h.h + 4 + grow * 2, PAL.gold);
      c.globalAlpha = 1;
    }
    art.drawPlate(c, h.x - grow, h.y - grow, h.w + grow * 2, h.h + grow * 2);
    art.drawCoin(c, h.x + 16, h.y + 14, Math.sin(game.time * 2) * 0.75, 6);
    game.fx.draw(c, "hud");
    const warmth = e.warmth;
    const color = "rgb(" + Math.round(41 + 124 * warmth) + "," + Math.round(61 + 37 * warmth) + "," + Math.round(59 - 33 * warmth) + ")";
    this.label(
      Math.round(e.shown).toLocaleString("zh-CN"),
      h.x + h.w - 8,
      h.y + 14,
      14,
      { align: "right", weight: 800, color, scale: e.pop, numeric: true }
    );

    if (game.hasRod) {
      const canUpgrade = game.level < RODS.length && e.coins >= ROD_COSTS[game.level - 1];
      const short = game.level >= 5 ? '三叉竿' : game.level >= 3 ? '双叉竿' : '鱼竿';
      this.button(short + ' Lv.' + game.level, 372, 40, 100, 19, () => game.togglePanel('rod'),
        { size: 9, fill: canUpgrade ? '#f5d992' : '#eee5cb' });
      if (canUpgrade) art.px(c, 383, 46, 3, 5, '#ab6d31');
      if (game.story.progress.lucky > 0) {
        this.label('幸运 · ' + game.story.progress.lucky + ' 竿', 412, 73, 8,
          { align: 'right', color: '#fff3d4', halo: '#254c50' });
      }
    }

    this.button('菜单', 420, game.hasRod ? 64 : 42, 52, 18,
      () => game.openMenu(), { size: 9, fill: '#e8e0c8' });

    art.drawPlate(c, 8, 8, 98, 24, { fill: game.unlockFlash > 0 ? '#f4d68a' : PAL.cream });
    art.drawBasket(c, 25, 23, .72);
    this.label('图鉴 ' + game.species + '/' + FISH.length, 39, 20, 10, { weight: 800 });
    this.target(8, 8, 98, 24, () => game.togglePanel('journal'));
    this.label('第 ' + game.day + ' 天 · ' + PERIODS[game.period].name, 12, 42, 9,
      { weight: 700, color: '#fff3d4', halo: '#254c50' });

    for (const fl of e.floaters) {
      const t = fl.t / fl.life;
      this.label(fl.text, fl.x, fl.y - Math.round(18 * t) + 10, fl.big ? 15 : 12,
        { align: 'center', weight: 900, alpha: 1 - t * t, halo: '#fff3c4', color: '#a5621a' });
    }
  }

  menu(game) {
    const c = this.ctx;
    art.drawPlate(c, 144, 43, 192, 185, { fill: '#f4e5c4' });
    this.label('游戏暂停', 240, 66, 15, { align: 'center', weight: 900 });
    this.button('继续游戏', 171, 82, 138, 25, () => game.closePanel(), { fill: '#f2d18a' });
    this.button('声音设置', 171, 114, 138, 24, () => game.openSoundSettings());
    this.button('保存并返回首页', 171, 146, 138, 24, () => game.returnToTitle());
    this.button('重新开始', 171, 178, 138, 24, () => game.openRestart());
    if (!game.touch) this.label('Esc 返回游戏', 240, 214, 8, { align: 'center', color: muted });
  }

  soundPanel(game) {
    const c = this.ctx;
    const settings = game.sound.settings;
    art.drawPlate(c, 105, 34, 270, 202, { fill: '#f4e5c4' });
    this.label('声音设置', 124, 54, 15, { weight: 900 });
    this.button('返回', 318, 44, 44, 20, () => game.closePanel(), { size: 9 });
    this.label('总声音', 127, 88, 11);
    this.button(settings.enabled ? '开启' : '静音', 287, 76, 66, 23,
      () => game.sound.setEnabled(!settings.enabled), { fill: settings.enabled ? '#f2d18a' : '#ded3bb' });
    for (const [i, [id, label]] of [['guitar','背景音乐'], ['surf','海浪'], ['effects','音效']].entries()) {
      const y = 120 + i * 32, start = 205, width = 102;
      const value = settings[id];
      this.label(label, 127, y, 10, { weight: 800 });
      art.px(c, start, y - 2, width, 5, '#b8a887');
      art.px(c, start, y - 2, width * value, 5, '#527d6c');
      art.px(c, start + width * value - 3, y - 6, 6, 13, '#d59b55');
      this.label(Math.round(value * 100) + '%', 350, y, 9, { align: 'right', numeric: true });
      this.target(start - 5, y - 11, width + 10, 22,
        x => game.sound.setLevel(id, Math.round(Math.max(0, Math.min(1, (x - start) / width)) * 100) / 100), true);
    }
    this.label('M 切换总声音', 240, 215, 8, { align: 'center', color: muted });
  }

  discovery(fish, age) {
    const c = this.ctx, x = W / 2, y = 130;
    const progress = Math.min(1, age / .25);
    const visible = Math.min(progress * 2, 1, (1.5 - age) / .16);
    c.save();
    c.globalAlpha = visible;
    art.px(c, 0, 0, W, H, '#08252e55');
    const light = c.createRadialGradient(x, y, 20, x, y, 117);
    light.addColorStop(0, '#4ce3c854');
    light.addColorStop(.63, '#35c7c62a');
    light.addColorStop(1, '#35c7c600');
    art.px(c, x - 118, y - 118, 236, 236, light);
    for (let i = 0; i < 136; i++) {
      if ((i + 11) % 35 > 24) continue;
      const a = i * Math.PI * 2 / 136 + age * .28;
      art.px(c, x + Math.cos(a) * 112, y + Math.sin(a) * 53, 2, 1, i % 2 ? '#7ee8d0a6' : '#42c7b989');
    }
    for (const [i, [dx, dy]] of [[-98,-46],[83,-47],[-93,40],[98,34]].entries()) {
      const sparkle = 3 + Math.round(2 * (.5 + .5 * Math.sin(age * 5 + i)));
      const color = i % 2 ? '#ffe4a3' : '#a9f5ed';
      art.px(c, x + dx - sparkle, y + dy, sparkle * 2 + 1, 1, color);
      art.px(c, x + dx, y + dy - sparkle, 1, sparkle * 2 + 1, color);
      art.px(c, x + dx - 1, y + dy - 1, 3, 3, color);
    }
    const size = 1.25 + 2.1 * (1 - (1 - progress) ** 3);
    art.drawFish(c, x, y + 15 * (1 - progress), fish, size);
    for (const sign of [-1, 1]) {
      art.px(c, x + (sign < 0 ? -86 : 51), 54, 35, 1, '#7ce4bc');
      art.px(c, x + (sign < 0 ? -99 : 86), 56, 13, 1, '#5bcba891');
    }
    c.restore();
    this.label('新图鉴', x, 55, 22, { align: 'center', weight: 900, color: '#91efbe', halo: '#133c49', alpha: visible });
    this.label(fish.name, x, 205, 25, { align: 'center', weight: 900, color: '#fbe5ae', halo: '#133c49', alpha: visible });
  }

  restart(game) {
    const c = this.ctx;
    this.labels.length = 0;
    this.targets.length = 0;
    this.target(0, 0, W, H, () => {});
    art.px(c, 0, 0, W, H, '#142d33aa');
    art.drawPlate(c, 108, 78, 264, 114, { fill: '#f4e5c4' });
    this.label('重新开始？', 240, 101, 16, { align: 'center', weight: 900 });
    this.label('当前的金币、鱼竿和图鉴进度会清空。', 240, 130, 10, { align: 'center', color: muted });
    this.button('取消', 130, 154, 87, 25, () => game.cancelRestart());
    this.button('开始新游戏', 240, 154, 110, 25, () => game.confirmRestart(), { fill: '#f2d18a' });
  }

  touchControls(game) {
    const c = this.ctx;
    c.globalAlpha = .76;
    if (!game.sleeping) for (const [arrow, x, y] of [['↑',42,175],['←',12,204],['→',72,204],['↓',42,233]]) {
      art.drawPlate(c, x, y, 28, 27, { fill: '#e5e9d8', shadow: false });
      this.label(arrow, x + 14, y + 13, 14, { align: 'center', weight: 800, alpha: .9 });
    }
    const waiting = game.fishing.state === 'BITE';
    art.drawPlate(c, 392, 211, 76, 43, { fill: waiting ? '#f5ce75' : '#f5ebcd' });
    this.label(game.sleeping ? '起床' : waiting ? '提竿' : game.fishing.state === 'FIGHT' ? '收线' : '交互 / 钓鱼',
      430, 232, 10, { align: 'center', weight: 800, alpha: .95 });
    c.globalAlpha = 1;
  }

  prompt(game, prompt) {
    const key = !game.touch && prompt.key !== false;
    const width = Math.max(61, prompt.text.length * 9 + (key ? 23 : 15));
    const height = prompt.bar === undefined ? 20 : 26;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const x = Math.round(clamp(prompt.x - width / 2, 4, W - width - 4));
    const y = Math.round(clamp(prompt.y - height, 62, H - height));
    const c = this.ctx;
    art.drawPlate(c, x, y, width, height, { tail: prompt.tail === false ? undefined : 'down', fill: prompt.hot ? '#fee6aa' : PAL.cream });
    if (key) art.drawKeyCap(c, x + 5, y + 5);
    this.label(prompt.text, key ? x + 19 : x + width / 2, y + 10, 9,
      { align: key ? 'left' : 'center', weight: 800 });
    if (prompt.bar !== undefined) {
      art.px(c, x + 6, y + 16, width - 12, 5, '#d6c6a9');
      art.px(c, x + 7, y + 17, (width - 14) * prompt.bar, 3, '#699b86');
    }
  }

  catchCard(items, age, progress) {
    const c = this.ctx;
    const alpha = 1 - progress;
    const x = 123, width = 206, y = Math.round(49 - progress * 6);
    c.globalAlpha = alpha;
    art.drawPlate(c, x, y, width, 15 + items.length * 27);
    for (const [i, fish] of items.entries()) {
      const cy = y + 16 + i * 27;
      art.drawFish(c, x + 28, cy, fish, .57);
      if (i > 0) art.px(c, x + 11, cy - 13, width - 22, 1, '#d3c4a4');
      art.drawCoin(c, x + width - 68, cy, 0, 4);
      this.label(fish.name, x + 56, cy, 11, { weight: 800, alpha });
      this.label('+' + Math.round(fish.price * Math.min(1, age / FISH_CFG.priceLock)), x + width - 13, cy, 12,
        { align: 'right', weight: 800, numeric: true, color: '#915624', alpha });
    }
    c.globalAlpha = 1;
  }

  toast(toast) {
    const c = this.ctx;
    const { text, time, duration } = toast;
    const alpha = Math.min(1, time * 10, (duration - time) * 4);
    const width = Math.max(70, 18 + text.length * 9);
    c.globalAlpha = alpha;
    art.drawPlate(c, 240 - width / 2, 234, width, 19);
    c.globalAlpha = 1;
    this.label(text, 240, 244, 9, { align: 'center', alpha, weight: 700 });
  }

  panel(game) {
    this.labels.length = 0;
    this.targets.length = 0;
    art.px(this.ctx, 0, 0, W, H, '#142d33aa');
    this.target(0, 0, W, H, () => {});
    if (game.panelName === 'menu') this.menu(game);
    if (game.panelName === 'sound') this.soundPanel(game);
    if (game.panelName === 'rod') this.rodPanel(game);
    if (game.panelName === 'journal') this.journal(game);
    if (['note', 'letter', 'notebook', 'boarding', 'ending'].includes(game.panelName)) game.story.drawPanel(this);
  }

  rodPanel(game) {
    const c = this.ctx;
    const level = game.level, next = RODS[level], cost = ROD_COSTS[level - 1];
    const gap = next ? Math.max(0, cost - game.economy.coins) : 0;
    art.drawPlate(c, 103, 44, 274, 184, { fill: '#f4e5c4' });
    art.px(c, 112, 78, 256, 1, '#c6a779');
    this.label('鱼竿升级', 120, 63, 16, { weight: 900 });
    this.button('×', 346, 52, 23, 21, () => game.togglePanel('rod'), { size: 14, shadow: false });
    art.drawCoin(c, 274, 63, 0, 5);
    this.label(game.economy.coins.toLocaleString('zh-CN'), 333, 63, 11,
      { align: 'right', numeric: true, weight: 800, color: '#915624' });
    c.save();
    c.translate(122, 159);
    c.scale(1.7, 1.7);
    game.fishing.drawRods(c, 0, 0, -55, 0, level, null);
    c.restore();
    this.label(RODS[level - 1].title + ' · Lv.' + level, 176, 105, 13, { weight: 800 });
    this.label(next ? next.part : '已解锁全部鱼竿形态', 176, 133, 10, { color: muted });
    if (next) {
      const milestone = level < 3 ? 'Lv.3 解锁双叉竿 · 一次钓两条' :
        level < 5 ? 'Lv.5 解锁三叉竿 · 一次钓三条' :
          level < 8 ? 'Lv.8 解锁远投鱼' : 'Lv.9、10 更容易补齐图鉴';
      if (![2, 4, 7].includes(level)) this.label(milestone, 176, 153, 9, { color: muted });
      art.drawCoin(c, 137, 192, 0, 6);
      this.label(cost.toLocaleString('zh-CN'), 151, 192, 15, { weight: 800, numeric: true });
      this.button(gap ? '还差 ' + gap.toLocaleString('zh-CN') + ' 金币' : '升到 Lv.' + (level + 1),
        232, 179, 120, 28, gap ? null : () => game.buyRod(), { fill: gap ? '#ded3bb' : '#f2d18a' });
    }
  }


  journal(game) {
    if (game.selectedFish) {
      this.fishDetail(game);
      return;
    }
    const c = this.ctx;
    coastFrame(c, 21, 17, 438, 236, '#092e38', '#668d89', '#a2c2aa');
    this.label('海岸鱼志', 40, 35, 16, { weight: 900, color: '#f5e1af' });
    this.label('已收集 ' + game.species + '/24 种 · 累计钓获 ' + game.totalFish + ' 条', 151, 37, 9,
      { color: '#aed1c6', weight: 700 });
    this.button('×', 424, 26, 22, 21, () => game.togglePanel('journal'), { size: 14, shadow: false });
    const pages = Math.ceil(FISH.length / pageSize), page = game.journalPage;
    const subset = FISH.slice(page * pageSize, (page + 1) * pageSize);
    for (const [index, fish] of subset.entries()) {
      const x = 40 + index * 101;
      this.fishCard(fish, game.counts[fish.id], x, 58, 90, 144);
      this.target(x, 58, 94, 148, () => { game.selectedFish = fish; });
    }
    this.button('上一页', 120, 221, 54, 20, page > 0 ? () => game.changeJournalPage(-1) : null,
      { size: 9, fill: page > 0 ? paper : '#85928a', shadow: false });
    this.label((page + 1) + ' / ' + pages, 240, 231, 10, { align: 'center', numeric: true, color: '#c9dccf' });
    this.button('下一页', 306, 221, 54, 20, page + 1 < pages ? () => game.changeJournalPage(1) : null,
      { size: 9, fill: page + 1 < pages ? paper : '#85928a', shadow: false });
  }

  fishDetail(game) {
    const fish = game.selectedFish, count = game.counts[fish.id];
    this.button('返回', 108, 38, 42, 20, () => { game.selectedFish = null; }, { size: 9, shadow: false });
    this.fishCard(fish, count, 174, 27, 132, 190, true);
    const time = fish.period === null ? '' : ' · ' + PERIODS[fish.period].name + '抛竿';
    const text = (fish.level === 8 ? '用 Lv.8 或更高级的鱼竿远投'
      : '用 Lv.' + fish.level + ' 或更高级的鱼竿') + time;
    this.label(text, 240, 232, 9, { align: 'center', color: '#b3d4c6', halo: '#13303a' });
    if (count) this.label('常在' + FISHING_SPOTS[fish.zone].name + '出没', 240, 250, 10,
      { align: 'center', color: '#f3daa2', halo: '#13303a' });
  }

  fishCard(fish, count, x, y, w, h, large = false) {
    const c = this.ctx, on = count > 0, mid = x + w / 2;
    const edge = on ? '#d9ab4f' : '#9da9ad';
    const bright = on ? '#f5d274' : '#c8cfd0';
    const inner = on ? '#4b9b96' : '#6e797e';
    const color = on ? '#f9e3b2' : '#bdc7c8';
    coastFrame(c, x, y, w, h, on ? '#07323b' : '#222d33', edge, bright);
    this.label(fish.name, mid, y + h * .144, large ? 17 : 12,
      { align: 'center', weight: 900, color, halo: on ? '#092b36' : '#242b31' });

    const inset = large ? 9 : 7, top = Math.round(y + h * .25), windowH = Math.round(h * .48);
    const fishY = top + windowH / 2;
    coastFrame(c, x + inset, top, w - inset * 2, windowH,
      on ? '#093a43' : '#273238', inner, on ? '#5cb2a5' : '#859196');
    for (const [dx, dy, len] of [[-26,-19,16],[13,-13,15],[-22,19,17],[12,24,16]]) {
      const stretch = large ? 1.24 : .96;
      drawWave(c, mid + dx * stretch, fishY + dy * stretch, len, on ? '#327775' : '#59656a');
    }
    const scale = large ? 1.9 : 1.25;
    if (on) art.drawFish(c, mid, fishY, fish, scale);
    else {
      art.drawFishShadow(c, mid, fishY, fish, scale);
      drawLock(c, mid, fishY);
    }

    const ruleY = Math.round(y + h * .83);
    art.px(c, x + inset, ruleY, w - inset * 2, 1, edge);
    art.px(c, mid - 1, ruleY - 2, 3, 5, bright);
    art.px(c, mid - 3, ruleY, 7, 1, bright);
    const priceY = Math.round(y + h * .907);
    if (!on) c.filter = 'grayscale(1)';
    art.drawCoin(c, mid - 21, priceY, 0, large ? 6 : 5);
    c.filter = 'none';
    this.label(on ? fish.price + ' 金币' : '—', mid - 10, priceY, large ? 12 : 9,
      { weight: 800, color });
    if (on) this.badge(x + w - 3, y + h - 4, count, large);
  }

  badge(x, y, count, large) {
    const c = this.ctx;
    const radius = large ? 12 : count >= 100 ? 10 : 9;
    for (let dy = -radius; dy <= radius; dy++) {
      const dx = Math.floor(Math.sqrt(radius * radius - dy * dy));
      art.px(c, x - dx, y + dy, 2 * dx + 1, 1, '#4adad2');
    }
    const inner = radius - 2;
    for (let dy = -inner; dy <= inner; dy++) {
      const dx = Math.floor(Math.sqrt(inner * inner - dy * dy));
      art.px(c, x - dx, y + dy, 2 * dx + 1, 1, '#153640');
    }
    this.label(count >= 1000 ? '999+' : String(count), x, y, large ? 11 : 9,
      { align: 'center', numeric: true, color: '#8bf1e2', weight: 800 });
  }
}

function coastFrame(ctx, x, y, w, h, fill, edge, glint) {
  art.px(ctx, x + 5, y, w - 10, h, edge);
  art.px(ctx, x, y + 5, w, h - 10, edge);
  art.px(ctx, x + 2, y + 2, w - 4, h - 4, edge);
  art.px(ctx, x + 2, y + 6, w - 4, h - 12, fill);
  art.px(ctx, x + 6, y + 2, w - 12, h - 4, fill);
  art.px(ctx, x + 4, y + 4, w - 8, h - 8, fill);
  for (const hx of [1, -1]) for (const vy of [1, -1]) {
    ctx.save();
    ctx.translate(x + (hx < 0 ? w : 0), y + (vy < 0 ? h : 0));
    ctx.scale(hx, vy);
    art.px(ctx, 2, 5, 6, 1, glint);
    art.px(ctx, 7, 5, 1, 3, glint);
    art.px(ctx, 3, 7, 5, 1, glint);
    art.px(ctx, 4, 3, 1, 2, glint);
    ctx.restore();
  }
}

function drawWave(ctx, x, y, len, ink) {
  for (let i = 0; i < len; i++) {
    const dy = Math.sin(i / (len - 1) * Math.PI * 2) * 1.8;
    art.px(ctx, x + i, y + dy, 1, 1, ink);
  }
}

function drawLock(ctx, x, y) {
  art.px(ctx, x - 4, y - 6, 8, 2, '#c0c9ca');
  art.px(ctx, x - 5, y - 4, 2, 5, '#c0c9ca');
  art.px(ctx, x + 3, y - 4, 2, 5, '#c0c9ca');
  art.px(ctx, x - 6, y, 12, 8, '#b4c0c1');
  art.px(ctx, x - 1, y + 2, 2, 4, '#454f56');
}
