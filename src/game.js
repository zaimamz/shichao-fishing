import { W, H, FISH, PAL, RODS, ROD_COSTS, JOURNAL_PAGE_SIZE } from './data.js';
import * as art from './art.js';
import { Fishing, FISH_CFG } from './fishing.js';
import { Economy } from './economy.js';
import { Fx } from './fx.js';
import { Interface } from './interface.js';
import { CoastalStory } from './coastal-story.js';
import {
  VIEW_W, VIEW_H, UI_SCALE, ISLAND_W, DOOR, BASKET, BED,
  ROOM_W, ROOM_H, ROOM_FLOOR, FISHING_SPOTS, COVE,
  fishingSpotAt, canStand,
} from './landscape.js';

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const fadeTime = .30;
const rodReach = 34;
const saveKey = 'shichao-coastal-fish-journal-v1';

const at = (p, spot, radius) => Math.hypot(p.x - spot.x, p.y - spot.y) <= radius;
const emptyInput = {};

function readSave() {
  try {
    return JSON.parse(localStorage.getItem(saveKey));
  } catch {
    return null;
  }
}

function counter(value, upper = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) ? clamp(Math.floor(value), 0, upper) : 0;
}

export class Game {
  constructor({ ctx, sound }) {
    Object.assign(this, { ctx, sound });
    this.rnd = seededRandom(Date.now());
    this.fx = new Fx(this.rnd);
    this.ui = new Interface();
    this.economy = new Economy({
      fx: this.fx, sound, rnd: this.rnd,
      onBest: () => { if (!this.toast) this.say('今天最好的一笔'); },
    });
    this.fishing = new Fishing({
      fx: this.fx, sound, rnd: this.rnd,
      getLevel: () => this.level,
      fishOptions: () => ({ period: this.period, counts: this.counts,
        repeats: this.story.progress.repeats, lucky: this.story.progress.lucky > 0 }),
    });
    this.fishing.onEvent = (type, f) => this.onFishEvent(type, f);
    this.scene = 'title';
    this.time = 0;
    this.player = { ...BED, facing: 'down', dir: 1, phase: 0, moving: false };
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.fade = 0;
    this.sleeping = false;
    this.story = new CoastalStory(this);
    this.resetProgress();
    this.savedGame = readSave();
    this.hasSave = !!this.savedGame;
  }

  resetProgress() {
    this.period = 0;
    this.day = 1;
    this.dayCatches = 0;
    this.level = 1;
    this.hasRod = false;
    this.counts = FISH.map(() => 0);
    this.unlockFlash = 0;
    this.journalPage = 0;
  }

  get species() { return this.counts.filter(n => n > 0).length; }
  get totalFish() { return this.counts.reduce((sum, n) => sum + n, 0); }

  begin() {
    if (this.scene !== 'title') return;
    this.scene = 'room';
    Object.assign(this.player, BED, { facing: 'down', dir: 1, phase: 0, moving: false });
    if (this.savedGame) {
      const save = this.savedGame;
      this.level = Math.max(1, counter(save.level, RODS.length));
      this.day = Math.max(1, counter(save.day));
      this.period = counter(save.period, 2);
      this.dayCatches = counter(save.dayCatches, 2);
      this.counts = FISH.map((_, i) => counter(save.counts?.[i]));
      this.economy.shown = this.economy.coins = counter(save.coins);
    }
    this.story.restore(this.savedGame?.story);
    this.hasRod = this.savedGame?.hasRod ?? (this.level > 1 || this.totalFish > 0);
    this.sleeping = true;
    this.snapCamera();
    this.sound.ui();
    this.setupAtmosphere();
    this.fade = .7;
    this.save();
  }

  openRestart() {
    if (this.transition || this.restartOpen) return;
    this.restartOpen = true;
    this.player.moving = false;
    this.sound.reel(false, 0);
    this.sound.ui();
  }

  cancelRestart() {
    this.restartOpen = false;
  }

  confirmRestart() {
    if (!this.restartOpen) return;
    this.restartOpen = false;
    this.savedGame = null;
    this.hasSave = false;
    this.panelName = null;
    this.selectedFish = null;
    this.clearCatchIntro();
    this.cashout = null;
    this.toast = null;
    this.fishing.go('IDLE');
    this.economy.reset();
    this.resetProgress();
    this.scene = 'title';
    this.begin();
  }

  openMenu() {
    if (this.scene === 'title' || this.transition || this.restartOpen || this.story.voyage !== null
        || (this.panelName && this.panelName !== 'menu')) return;
    this.panelName = 'menu';
    this.player.moving = false;
    this.sound.reel(false, 0);
    this.sound.ui();
  }

  openSoundSettings() {
    this.panelName = 'sound';
    this.sound.ui();
  }

  returnToTitle() {
    if (this.panelName !== 'menu') return;
    this.save();
    this.clearCatchIntro();
    this.fishing.go('IDLE');
    this.cashout = null;
    this.economy.reset();
    this.toast = null;
    this.fx.clear();
    this.panelName = null;
    this.selectedFish = null;
    this.scene = 'title';
    this.fade = 0;
    this.sound.ui();
  }

  save() {
    if (this.scene === 'title' || this.debug) return;
    const pending = this.economy.payments;
    const unbanked = pending ? pending.coins.slice(pending.next).reduce((sum, coin) => sum + coin.amount, 0) : 0;
    const appraisal = this.fishing.state === 'APPRAISE' && !pending ? this.fishing.result.price : 0;
    const earned = unbanked || appraisal || this.cashout;
    const save = {
      coins: this.economy.coins + unbanked + appraisal,
      level: this.level, day: this.day,
      period: Math.min(2, this.period + (earned && this.dayCatches >= 3 ? 1 : 0)), dayCatches: this.dayCatches % 3,
      hasRod: this.hasRod, counts: this.counts.slice(), story: this.story.progress,
    };
    this.savedGame = save;
    this.hasSave = true;
    try {
      localStorage.setItem(saveKey, JSON.stringify(save));
    } catch {
      // Browsers can disallow local storage, but the session remains playable.
    }
  }

  setupAtmosphere() {
    this.fx.clear();
    if (this.scene !== 'shore') return;
    const loop = (name, alpha, options) => this.fx.loop('weather/' + name, { alpha, ...options });
    const islandAir = { x: 386, y: 475, scale: 2.45, clip: [150, 100, 484, 276] };
    if (this.period === 2) {
      loop('clouds', .12, { x: 552, y: 503, scale: 3.2, clip: [0, 0, ISLAND_W, 152] });
      loop('fireflies', .37, islandAir);
      this.fx.loop('fire/candle', { x: 391, y: 307, scale: .54, alpha: .42 });
    } else {
      loop('god-rays', this.period === 1 ? .07 : .06, { x: 450, y: 310, scale: 2.4 });
      if (this.period === 1) {
        loop('cherry-blossoms', .12, { x: 453, y: 310, scale: 2.2 });
        loop('fireflies', .22, islandAir);
      } else {
        loop('falling-leaves', .11, { x: 453, y: 310, scale: 2.2 });
      }
    }
  }

  togglePanel(name) {
    if (this.scene === 'title' || (this.panelName && this.panelName !== name) || this.transition
        || this.sleeping || this.fishing.active || this.economy.payments || this.story.busy) return;
    if (name === 'rod' && !this.hasRod) {
      this.say('先到屋外鱼篓旁拿鱼竿');
      return;
    }
    this.panelName = this.panelName === name ? null : name;
    this.selectedFish = null;
    this.player.moving = false;
    this.sound.ui();
  }

  closePanel() {
    if (this.panelName === 'notebook') this.story.notebook.close();
    else if (this.panelName === 'meeting') {
      this.story.dialogue.stage = 'waiting';
      this.panelName = null;
    }
    else if (this.panelName === 'ending') this.story.revisit();
    else if (this.selectedFish) this.selectedFish = null;
    else if (this.panelName === 'sound') this.panelName = this.scene === 'title' ? null : 'menu';
    else if (this.panelName) this.panelName = null;
    else this.openMenu();
  }

  changeJournalPage(offset) {
    this.journalPage = clamp(this.journalPage + offset, 0, Math.ceil(FISH.length / JOURNAL_PAGE_SIZE) - 1);
    this.selectedFish = null;
  }

  buyRod() {
    const cost = ROD_COSTS[this.level - 1];
    if (!this.hasRod || !cost || this.economy.coins < cost || this.fishing.active || this.economy.payments || this.story.busy) return;
    this.economy.coins -= cost;
    this.economy.shown = this.economy.coins;
    this.level++;
    this.sound.buy([3, 5, 8].includes(this.level));
    this.save();
    if ([3, 5, 8].includes(this.level)) {
      this.panelName = null;
      this.say(RODS[this.level - 1].title + '已解锁', 2.4);
    }
  }

  say(text, duration = 1.8) {
    this.toast = { text, duration, time: 0 };
  }

  moveScene(scene, x, y, sleep = false) {
    this.transition = { scene, x, y, sleep };
    if (sleep) this.sound.ui();
    else this.sound.door();
  }

  finishTransition() {
    const { scene, x, y, sleep } = this.transition;
    this.transition = null;
    this.scene = scene;
    Object.assign(this.player, { x, y, facing: 'down', moving: false, phase: 0 });
    this.sleeping = sleep;
    if (sleep) {
      this.day++;
      this.period = 0;
      this.dayCatches = 0;
      this.economy.best = 0;
      this.say('第 ' + this.day + ' 天 · 清晨');
      this.save();
    }
    this.snapCamera();
    if (scene === 'shore' && !this.hasRod) this.say('沿小路去岸边，鱼竿在鱼篓旁', 3.4);
    this.setupAtmosphere();
  }

  wakeUp() {
    this.sleeping = false;
    this.sound.ui();
    if (!this.story.progress.note) this.say('床边留着一张纸条', 2.8);
    else if (!this.hasRod) this.say('去屋外鱼篓旁拿鱼竿', 2.8);
    this.save();
  }

  takeRod() {
    if (this.hasRod || this.scene !== 'shore' || !at(this.player, BASKET, rodReach)) return;
    this.hasRod = true;
    this.sound.ui();
    this.fx.spawn('pickups/collect-burst', { x: BASKET.x + 14, y: BASKET.y - 11, scale: .44, alpha: .75 });
    this.say('拿到鱼竿了，到沙岸抛竿', 2.3);
    this.save();
  }

  interaction() {
    const p = this.player;
    if (this.scene === 'room') {
      if (this.sleeping) {
        return { text: '起床', x: 72, y: 177, act: () => this.wakeUp() };
      }
      const storyAction = this.story.interaction();
      if (storyAction) return storyAction;
      if (p.x < 155) return { text: '睡到第二天', act: () => this.moveScene('room', BED.x, BED.y, true) };
      if (p.x > 438) return { text: '出门', act: () => this.moveScene('shore', DOOR.x, DOOR.y) };
      if (this.hasRod && Math.abs(p.x - 285) < 22) return { text: '看看鱼竿', act: () => this.togglePanel('rod') };
      return null;
    }
    if (at(p, DOOR, 24)) {
      return { text: '进屋', act: () => this.moveScene('room', 467, ROOM_FLOOR) };
    }
    if (!this.hasRod && at(p, BASKET, rodReach)) {
      return { text: '拿起鱼竿', act: () => this.takeRod() };
    }
    const storyAction = this.story.interaction();
    if (storyAction) return storyAction;
    const spot = fishingSpotAt(p);
    if (!spot) return null;
    if (!this.hasRod) return { text: '鱼竿在鱼篓旁', key: false };
    return { text: '按住抛竿', act: () => this.fishing.start(p.x, p.y, spot) };
  }

  onFishEvent(type, f) {
    if (type === 'charge') this.fx.loop('arcane/spell-charge', { x: f.x + 11*f.dir, y: f.y - 22, alpha: .4, scale: .52, tag: 'gameplay', group: 'charge' });
    if (type === 'cast') {
      if (this.story.progress.lucky > 0) {
        this.story.progress.lucky--;
        this.save();
      }
      this.fx.stop('charge');
      this.fx.spawn('melee/whip-crack', { x: f.x + 34*f.dir, y: f.y - 25, flip: f.dir<0, alpha: .42, scale: .7 });
    }
    if (type === 'splash') this.story.checkSchool(f);
    if (type === 'land') {
      f.result.chest = this.story.rollChest(f);
      if (!f.result.chest) this.fx.spawn('pickups/loot-beam', { x: f.x + 23*f.dir, y: f.y - 24, scale: .54, alpha: .34 });
    }
    if (type === 'miss') this.say('鱼溜走了', 1.35);
    if (type === 'snap') this.say('线断了，记得松一松线', 1.6);
    if (type === 'appraise') this.recordCatch(f);
    if (type === 'accept') {
      const drop = this.catchPoint(f);
      const p = this.screen(drop.x, drop.y - 7);
      const rarity = Math.max(...f.result.items.map(fish => fish.rarity));
      this.cashout = { items: f.result.items };
      this.economy.pay(f.result.price, p.x, p.y, rarity);
    }
  }

  catchPoint(fishing) {
    return at(fishing, BASKET, 83) ? BASKET : { x: fishing.x - 27 * fishing.dir, y: fishing.y + 3 };
  }

  recordCatch(fishing) {
    const { items } = fishing.result;
    const news = [];
    for (const fish of items) {
      if (!this.counts[fish.id]) news.push(fish);
      this.counts[fish.id]++;
    }
    this.story.recordCatch(news.length > 0);
    this.dayCatches += items.length;
    this.catchIntro = {
      age: 0, index: 0, news, positions: fishing.fishPositions(), items, drop: this.catchPoint(fishing),
      stage: news.length ? 'discovery' : 'basket', hitBasket: false,
      complete: news.length > 0 && this.species === FISH.length,
    };
    if (news.length) this.celebrateDiscovery();
    this.save();
  }

  celebrateDiscovery() {
    this.unlockFlash = 1.5;
    this.sound.discover();
  }

  clearCatchIntro() {
    this.catchIntro = null;
    this.basketBounce = 0;
  }

  updateCatchIntro(dt) {
    const intro = this.catchIntro;
    intro.age += dt;
    if (intro.stage === 'discovery') {
      if (intro.age < 1.5) return;
      intro.age = 0;
      intro.index++;
      if (intro.index < intro.news.length) this.celebrateDiscovery();
      else intro.stage = 'basket';
      return;
    }
    if (!intro.hitBasket && intro.age >= .34) {
      intro.hitBasket = true;
      this.basketBounce = .23;
      this.sound.basket();
    }
    if (intro.age >= .57) {
      this.clearCatchIntro();
      this.sound.card();
      if (intro.complete) this.story.finishCollection();
    }
  }

  finishPayout() {
    this.cashout = null;
    if (this.dayCatches >= 3) {
      this.dayCatches %= 3;
      if (this.period < 2) {
        this.period++;
        this.setupAtmosphere();
      }
    }
    this.save();
  }

  move(dt, input) {
    const p = this.player;
    const dx = Number(!!input.right) - Number(!!input.left);
    const dy = this.scene === 'shore' ? Number(!!input.south) - Number(!!input.up) : 0;
    const pace = (this.scene === 'shore' ? 57 : 100) * dt / (Math.hypot(dx, dy) || 1);
    const beforeX = p.x, beforeY = p.y;
    if (this.scene === 'room') p.x = clamp(p.x + dx * pace, 55, 508);
    else {
      if (canStand(p.x + dx * pace, p.y)) p.x += dx * pace;
      if (canStand(p.x, p.y + dy * pace)) p.y += dy * pace;
    }
    p.moving = beforeX !== p.x || beforeY !== p.y;
    if (!p.moving) return;
    p.facing = dx ? 'side' : dy < 0 ? 'up' : 'down';
    if (dx) p.dir = dx;
    p.phase += dt * 13;
    if (Math.floor(p.phase) % 4 === 1 && Math.floor(p.phase - dt * 13) % 4 === 0) this.sound.step(this.scene === 'room');
  }

  snapCamera() {
    Object.assign(this.camera, this.cameraTarget());
  }

  cameraTarget() {
    const p = this.player;
    const room = this.scene === 'room';
    const escortView = room ? null : this.story.escortView();
    const zoom = 1.28;
    const left = (escortView?.x ?? p.x) - VIEW_W / (2 * zoom);
    const top = (escortView?.y ?? p.y) - (room ? 49 : 23) - VIEW_H / (2 * zoom);
    return { x:room?clamp(left,0,ROOM_W-VIEW_W/zoom):left,
      y:room?clamp(top,0,ROOM_H-VIEW_H/zoom):top, zoom };
  }

  followCamera(dt) {
    const target=this.cameraTarget(), camera=this.camera;
    const blend=1-Math.exp(-dt*13);
    camera.x += (target.x - camera.x) * blend;
    camera.y += (target.y - camera.y) * blend;
  }

  screen(x, y) {
    const camera=this.camera, scale=camera.zoom/UI_SCALE;
    return { x:(x-Math.round(camera.x))*scale,y:(y-Math.round(camera.y))*scale };
  }

  update(dt, input = emptyInput) {
    if (this.panelName === 'notebook') {
      this.story.notebook.update(dt);
      return;
    }
    if (this.panelName === 'meeting') {
      this.story.dialogue.age += dt;
      this.fx.update(dt);
      this.fade=clamp(this.fade-dt/fadeTime);
      return;
    }
    if (this.restartOpen || this.panelName) return;
    this.time += dt;
    if (this.scene === 'title') {
      if (input.pressed) this.begin();
      return;
    }
    this.story.update(dt);
    if (this.story.voyage !== null) return;
    if (this.toast && (this.toast.time += dt) >= this.toast.duration) this.toast = null;
    this.basketBounce = Math.max(0, (this.basketBounce || 0) - dt);
    this.unlockFlash = Math.max(0, this.unlockFlash - dt);
    this.fade = clamp(this.fade + dt * (this.transition ? 1 : -1) / fadeTime);
    if (this.transition && this.fade >= 1 - 1e-8) this.finishTransition();

    this.fx.update(dt);
    this.economy.update(dt);
    if (this.cashout && !this.economy.payments) this.finishPayout();

    const wasFishing = this.fishing.active;
    if (this.scene === 'shore') {
      if (this.catchIntro) this.updateCatchIntro(dt);
      else this.fishing.update(dt, input);
    }
    if (input.pressed && !wasFishing && !this.transition && !this.economy.payments && !this.story.escort && this.fade < .4) {
      if (this.scene === 'shore' && this.story.progress.box) this.story.openChest();
      else if (!this.story.busy) this.interaction()?.act?.();
    }
    if (this.sleeping || this.transition || this.panelName || this.fishing.active || this.economy.payments || this.story.busy || this.fade > .4) this.player.moving = false;
    else this.move(dt, input);
    this.followCamera(dt);
  }

  updateSound() {
    const distance = Math.min(...[...FISHING_SPOTS,COVE].map(spot => Math.hypot(this.player.x-spot.x,this.player.y-spot.y)));
    const state = this.fishing.state;
    const waiting = state === 'WAIT' || state === 'NIBBLE' || state === 'BITE';
    const harvest = state === 'LAND' || state === 'APPRAISE' || !!this.economy.payments;
    this.sound.updateCoast(this.scene, distance, waiting || harvest || !!this.panelName || this.story.endingHint > 0);
  }

  draw() {
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    this.ui.reset(c);
    if (this.scene === 'title') {
      c.save();
      c.scale(UI_SCALE, UI_SCALE);
      this.ui.cover(this);
      if (this.restartOpen) this.ui.restart(this);
      else if (this.panelName) this.ui.panel(this);
      c.restore();
      return;
    }
    if (this.story.voyage !== null) {
      this.story.drawVoyage(c, this.camera);
      c.save();
      c.scale(UI_SCALE, UI_SCALE);
      if (this.panelName === 'ending') this.story.drawPanel(this.ui);
      else if (this.story.endingTitleOpacity > 0) this.ui.label('拾潮 · 海岸鱼志', W / 2, H - 23, 15,
        { align: 'center', color: PAL.cream, halo: PAL.ink, alpha: this.story.endingTitleOpacity });
      c.restore();
      return;
    }
    const p = this.player, f = this.fishing;
    const rig = f.active ? f.actorPose() : null;
    const shore = this.scene === 'shore';
    const pose = {
      dir: f.active ? f.dir : p.dir, facing: p.facing, outdoor: shore,
      pose: p.moving ? 'walk' : 'stand', walkPhase: p.phase, angling: rig,
      smile: this.panelName === 'meeting' || !!this.story.escort || this.story.dialogue?.stage==='dock',
      book: this.story.boarding && !f.active,
    };
    const cx = Math.round(this.camera.x), cy = Math.round(this.camera.y);
    const zoom=this.camera.zoom;
    const bounds = shore ? [cx, cy, VIEW_W/zoom, VIEW_H/zoom] : [0, 0, ROOM_W, ROOM_H];
    c.save();
    c.scale(zoom,zoom);
    c.translate(-cx,-cy);
    if (shore) {
      art.drawIsland(c, this.period, this.time);
      art.drawBasketShadow(c, this.period, this.basketBounce);
      art.drawIslandProps(c, !this.hasRod, this.basketBounce);
    } else {
      art.drawRoom(c, this.period);
    }
    this.fx.draw(c, 'back', bounds);
    this.story.drawWorld(c);
    if (shore && (f.active || this.cashout) && !at(f, BASKET, 83)) {
      const drop = this.catchPoint(f);
      art.drawBasket(c, drop.x, drop.y, 1.3);
    }
    if (this.sleeping) art.drawSleeper(c, this.time);
    else art.drawPlayer(c, p.x, p.y, pose);
    if (shore && this.hasRod && (!pose.book || f.active)) f.draw(c, f.active ? null : p, rig, f.state !== 'APPRAISE');
    this.fx.draw(c, 'front', bounds);
    const payment = this.economy.payments;
    if (this.catchIntro?.stage === 'basket' && !this.catchIntro.hitBasket) {
      const t = clamp(this.catchIntro.age / .34);
      for (const [i, p] of this.catchIntro.positions.entries()) {
        const drop = this.catchIntro.drop;
        art.drawFish(c, p.x + (drop.x - p.x) * t,
          p.y + (drop.y - 9 - p.y) * t - Math.sin(Math.PI * t) * 28,
          this.catchIntro.items[i], p.size * (1 - .75 * t));
      }
    }
    c.restore();

    c.save();
    c.scale(UI_SCALE, UI_SCALE);
    if (this.panelName === 'meeting') {
      this.story.drawDialogue(this.ui);
      c.restore();
      return;
    }
    if (this.panelName === 'boarding') {
      this.story.drawPanel(this.ui);
      c.restore();
      return;
    }
    if (this.restartOpen || this.panelName) {
      if (this.restartOpen) this.ui.restart(this);
      else this.ui.panel(this);
      c.restore();
      return;
    }

    const discovery = this.catchIntro?.stage === 'discovery' ? this.catchIntro : null;
    if (discovery) this.ui.discovery(discovery.news[discovery.index], discovery.age);
    this.ui.hud(this);
    if (this.economy.whiteFrame) {
      art.px(c, 0, 0, W, H, 'rgba(255,255,255,.06)');
      this.economy.whiteFrame = false;
    }
    this.economy.draw(c);
    if (f.state === 'APPRAISE' && !this.catchIntro) this.ui.catchCard(f.result.items, f.age, 0);
    else if (payment?.age < .12) this.ui.catchCard(this.cashout.items, FISH_CFG.appraise, payment.age / .12);
    else if (!this.transition && !payment && !this.story.busy && !this.story.escort) {
      const prompt = this.prompt();
      if (prompt) this.ui.prompt(this, prompt);
    }
    if (this.toast && !discovery) this.ui.toast(this.toast);
    if (!discovery) this.story.drawHud(this.ui);
    if (this.touch && !discovery) this.ui.touchControls(this);
    if (this.fade > 0) art.px(c, 0, 0, W, H, 'rgba(17,30,37,' + this.fade + ')');
    c.restore();
  }

  prompt() {
    const f = this.fishing;
    const p = this.player;
    if (!f.active) {
      const action = this.interaction();
      if (action) {
        const pos = this.screen(action.x ?? p.x, action.y ?? (p.y - (this.scene === 'shore' ? 55 : 97)));
        return { ...pos, text: action.text, key: action.key };
      }
    }
    if (f.state === 'CHARGE') return { ...this.screen(f.x - 8, f.y - 55), text: '松手抛竿', bar: f.power, key: false };
    if (f.state === 'BITE') return { ...this.screen(f.bobs[0].x, f.bobs[0].surface - 32), text: '提竿！', hot: true };
    if (f.state === 'FIGHT') {
      const danger = f.tension > FISH_CFG.warning;
      return { ...this.screen(f.bobs[0].x, f.bobs[0].surface - 34), text: danger ? '松手降张力' : '按住收线', key: !danger };
    }
    return null;
  }

  drawText(text) {
    this.ui.drawLabels(text, this.scene === 'title' || this.restartOpen ? 0 : this.fade);
  }
}

function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
