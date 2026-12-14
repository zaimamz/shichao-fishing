import { W, H, FISH, PAL } from './data.js';
import { drawCoastalSprite as sprite, drawCompanionSprite, drawSeatedPassenger, drawChestArt, drawNotebookCover, drawIsland,
  drawIslandProps, drawPlayer, drawPlate, px } from './art.js';
import { BEACH, COVE, COVE_PATH, MEETING, FISHING_SPOTS, VIEW_W, VIEW_H, canStand } from './landscape.js';
import { Notebook, LETTERS, NOTE, STICKERS, wrapText } from './notebook.js';
import { drawWorkshopFx } from './workshop-vfx.js';

const BED_NOTE = { x: 143, y: 198 };
const TABLE = { x: 351, y: 197 };
const BOTTLE = { x: 678, y: 408 };
const BOAT = { x: 718, y: 474 };
const SHORE_STEP = { x: 671, y: 450 };
const BOARD_STEP = { x: BOAT.x - 24, y: BOAT.y - 17 };
const SAIL_AT = 5.3;
const SAIL_DURATION = 11.6;
const OFFSHORE_AT = SAIL_AT + SAIL_DURATION;
const ENDING_AT = OFFSHORE_AT + 1.1;
const PASSENGERS = [
  { role: 'sailor', delay: .20, duration: 1.9, seatX: -16 },
  { role: 'player', delay: 1.55, duration: 3.10, seatX: 21 },
];
const SHELL_POINTS = [[695,380],[685,409],[664,437],[650,470],[610,484],[557,496],
  [525,513],[484,527],[451,521],[391,504],[334,514],[267,493]]
  .filter(([x, y]) => canStand(x, y));
const SHELL_NAMES = ['白贝壳', '粉扇贝', '蓝纹海螺'];
const SHELL_PRICES = [15, 25, 40];
const BOX_NAMES = ['褐色宝箱', '蓝色宝箱', '橙色宝箱'];
const BOX_ODDS = [[.85, .10], [.55, .30], [.25, .50]];
const LETTER_THRESHOLDS = [0,5,10,15,20];
const BOAT_REPLIES = [
  ['看来我的杀伤力有点大哦。','那你好过分哦，走吧我们回小镇吧！'],
  ['走吧，我们回家。','好！我还给你留了几个橘子。上船前我偷偷剥了一个……有点酸。回家再吃，肯定就甜了！'],
  ['我想再看看小岛。','好呀，你慢慢看。等你回来'],
];
const mix = (a, b, t) => a + (b - a) * t;
const limit = (t, max = 1) => Math.max(0, Math.min(max, t));
const near = (p, q, range) => Math.hypot(p.x - q.x, p.y - q.y) <= range;
const smooth = t => t * t * (3 - 2 * t);

export class CoastalStory {
  constructor(game) {
    this.game = game;
    this.notebook = new Notebook(this);
    this.restore();
  }

  restore(save) {
    const caught = this.game.counts?.some(Boolean);
    this.progress = {
      note: false, lastDay: caught ? this.game.day : 0,
      validDays: caught ? 1 : 0, letters: [0,0,0,0,0], book: false, finished: false,
      shellDay: 0, shells: [], dry: 0, opened: false, box: null,
      owned: [], pageStickers: {}, lucky: 0, repeats: 0,
      ...save,
    };
    const s = this.progress;
    if (save && !Array.isArray(save.letters)) {
      s.letters[0] = [0,1,3,4][save.letter] ?? 0;
      s.validDays = save.letter > 0 ? 2 : s.lastDay > 0 ? 1 : 0;
      if (save.sticker != null) s.pageStickers[0] = save.sticker;
    }
    delete s.letter;
    delete s.sticker;
    this.school = null;
    this.schoolWait = 7;
    this.wave = 0;
    this.bobIn = 0;
    this.endingHint = 0;
    this.boxAge = Infinity;
    this.openedBox = null;
    this.voyage = null;
    this.companion = null;
    this.escort = null;
    this.dialogue = null;
    this.letterDelay = 0;
  }

  get complete() { return this.game.species === FISH.length; }
  get boarding() { return this.complete && this.progress.book && !this.progress.finished; }
  get busy() { return this.game.scene === 'shore' && !!(this.progress.box || this.openedBox || this.voyage !== null); }
  get letterId() { return this.progress.letters.findIndex(state => state > 0 && state < 4); }
  get endingTitleOpacity() { return limit((this.voyage - OFFSHORE_AT) / .55); }

  recordCatch(hasNew) {
    const g = this.game, s = this.progress;
    if (s.lastDay !== g.day) {
      s.validDays = Math.min(2, s.validDays + 1);
      s.lastDay = g.day;
    }
    s.repeats = hasNew ? 0 : Math.min(15, s.repeats + 1);
  }

  queueLetter() {
    const g = this.game, s = this.progress;
    if (s.validDays < 2 || this.letterId >= 0) return;
    const next = s.letters.indexOf(0);
    if (next < 0 || g.species < LETTER_THRESHOLDS[next]) return;
    s.letters[next] = 1;
    this.bobIn = 3;
    g.save();
  }

  rollChest(fishing) {
    const g = this.game, s = this.progress;
    if (g.previewCatch === 'fish') return false;
    if (g.previewCatch !== 'chest' && s.dry < 15 && g.rnd() >= .08) {
      s.dry++;
      return false;
    }
    s.dry = 0;
    const roll = s.opened ? g.rnd() : 0;
    const color = roll < .60 ? 0 : roll < .90 ? 1 : 2;
    const [gold, lucky] = BOX_ODDS[color];
    const prize = s.opened ? g.rnd() : 0;
    const missing = STICKERS.map((_, i) => i).filter(i => !s.owned.includes(i));
    if (prize >= gold + lucky && missing.length) {
      s.box = { color, sticker: missing[Math.floor(g.rnd() * missing.length)] };
    } else if (prize >= gold && prize < gold + lucky) {
      s.box = { color, lucky: true };
    } else {
      const range = g.level < 3 ? [50, 120] : g.level < 5 ? [120, 260] : g.level < 8 ? [260, 500] : [500, 900];
      s.box = { color, coins: Math.floor(mix(range[0], range[1] + 1, g.rnd())) };
    }
    s.box.position = { x: fishing.x + 26 * fishing.dir, y: fishing.y + 3 };
    this.boxAge = 0;
    g.save();
    return true;
  }

  finishCollection() {
    this.endingHint = 4.7;
    this.game.sound.homecoming();
  }

  update(dt) {
    const g = this.game, s = this.progress;
    this.endingHint = Math.max(0, this.endingHint - dt);
    if (this.voyage !== null) {
      const past = this.voyage;
      this.voyage += dt;
      const crossed = time => past < time && this.voyage >= time;
      if (crossed(SAIL_AT)) g.sound.homecoming();
      if (this.voyage >= ENDING_AT) {
        s.finished = true;
        g.panelName = 'ending';
        g.save();
      }
      return;
    }
    if (g.scene !== 'shore') return;
    if (g.period === 1 && s.shellDay !== g.day) {
      const available = SHELL_POINTS.map((_, i) => i);
      const count = 4 + Math.floor(g.rnd() * 3);
      s.shells = Array.from({ length: count }, () => {
        const at = available.splice(Math.floor(g.rnd() * available.length), 1)[0];
        return { at, kind: Math.floor(g.rnd() * 3) };
      });
      s.shellDay = g.day;
      this.wave = 2.2;
      g.sound.tide();
      g.save();
    }
    this.wave = Math.max(0, this.wave - dt);
    if (!g.fishing.active && !g.cashout && !g.economy.payments) {
      if (s.box || this.openedBox) this.updateBox(dt);
      this.bobIn = Math.max(0, this.bobIn - dt);
      this.letterDelay = Math.max(0, this.letterDelay - dt);
      if (!this.busy && this.letterDelay === 0) this.queueLetter();
    }
    this.updateCompanion(dt);
    if (this.school) {
      this.school.age += dt;
      if (this.school.age >= 15) {
        this.school = null;
        this.schoolWait = 14 + g.rnd() * 12;
      }
    } else if (g.hasRod && !this.busy && (this.schoolWait -= dt) <= 0) {
      const spot = FISHING_SPOTS.find(spot => near(g.player, spot, 100));
      if (spot) this.school = { age: 0, x: spot.water[0], y: spot.water[1] };
    }
  }

  schoolPosition() {
    const { age, x, y } = this.school;
    return { x: x + Math.sin(age * .47) * 21, y: y + Math.sin(age * 1.1) * 6 };
  }

  checkSchool(fishing) {
    if (!this.school) return;
    const point = this.schoolPosition();
    if (!fishing.bobs.some(bob => near({ x: bob.x, y: bob.surface }, point, 31))) return;
    fishing.addSchoolCatch(point);
    this.school = null;
    this.schoolWait = 14 + this.game.rnd() * 12;
    this.game.fx.spawn('water/ripples', { ...point, scale: 1.35, alpha: .9 });
    this.game.sound.floatSplash(.45);
  }

  updateBox(dt) {
    if (!this.openedBox) return;
    this.boxAge += dt;
    if (this.boxAge >= .30 && this.progress.box === this.openedBox) this.awardChest();
    if (this.boxAge >= 2.25) {
      this.openedBox = null;
      this.boxAge = Infinity;
    }
  }

  chestPosition(box) {
    const p = this.game.player;
    return this.boxAge === Infinity ? { x: p.x + 29, y: p.y + 4 } : box.position ?? { x: p.x + 29, y: p.y + 4 };
  }

  openChest() {
    const g = this.game, s = this.progress;
    if (g.scene !== 'shore' || !s.box || this.openedBox || g.fishing.active || g.cashout || g.economy.payments) return;
    const box = s.box;
    box.position = this.chestPosition(box);
    this.openedBox = box;
    this.boxAge = 0;
    g.sound.card();
  }

  awardChest() {
    const g = this.game, s = this.progress, box = this.openedBox;
    s.box = null;
    s.opened = true;
    if (box.coins) g.economy.coins += box.coins;
    else if (box.lucky) s.lucky += 5;
    else if (!s.owned.includes(box.sticker)) s.owned.push(box.sticker);
    g.fx.spawn('pickups/collect-burst', { x: box.position.x, y: box.position.y - 25, scale: .7 });
    g.sound.discover();
    g.save();
  }

  meet() {
    const g = this.game, p = g.player;
    const resumed = this.dialogue?.stage === 'waiting';
    this.companion = { ...MEETING, dir: p.x < MEETING.x ? -1 : 1, moving: false, phase: 0 };
    p.facing = 'side';
    p.dir = p.x < MEETING.x ? 1 : -1;
    p.moving = false;
    this.dialogue = { age: 0, stage: resumed ? 'invite' : 'bottle' };
    g.panelName = 'meeting';
    g.sound.ui();
  }

  chooseDialogue(index) {
    const g = this.game, d = this.dialogue;
    if (g.panelName !== 'meeting') return;
    if (d.stage === 'bottle' && (index === 0 || index === 1)) {
      d.stage = index === 0 ? 'seen' : 'missed';
    } else if (d.stage === 'seen' || d.stage === 'missed') {
      if (d.age < .76) return;
      d.stage = 'invite';
    } else if (d.stage === 'invite' && BOAT_REPLIES[index]) {
      d.choice = index;
      d.stage = 'reply';
    } else if (d.stage === 'reply') {
      if (d.choice === 2) {
        d.stage = 'waiting';
        g.panelName = null;
      } else {
        this.escort = { waypoint: 1, elapsed: 0, waiting: false, looking: false };
        d.stage = 'escort';
        g.panelName = null;
        g.say('跟着他去岸边', 3.2);
      }
    } else return;
    d.age = 0;
    g.sound.ui();
  }

  updateCompanion(dt) {
    const route = this.escort;
    if (!route) return;
    const { companion: npc, game: { player } } = this;
    route.elapsed += dt;
    route.waiting = !near(player, npc, route.waiting ? 39 : 65);
    route.looking = route.waiting || (route.elapsed > 1 && (route.elapsed - 1) % 2.15 > 1.83);
    npc.moving = false;
    const target = COVE_PATH[route.waypoint];
    if (target && !route.looking) {
      const dx = target[0] - npc.x, dy = target[1] - npc.y;
      const distance = Math.hypot(dx, dy);
      const advance = Math.min(distance, 54 * dt);
      if (distance > 0) {
        npc.x += dx * advance / distance;
        npc.y += dy * advance / distance;
        npc.dir = Math.abs(dx) > 1 ? Math.sign(dx) : npc.dir;
        npc.facing = Math.abs(dx) > 1 ? 'side' : dy < 0 ? 'up' : 'down';
        npc.moving = true;
        npc.phase += dt * 13;
      }
      if (distance <= advance) route.waypoint++;
    }
    if (route.waypoint === COVE_PATH.length && near(player, COVE, 36)) {
      this.escort=null;
      npc.moving=false;
      this.dialogue.stage='dock';
    }
  }

  escortView() {
    const npc = this.companion;
    const player = this.game.player;
    const atBoat = this.dialogue?.stage === 'dock' && near(player, COVE, 70);
    if (!npc || (!this.escort && !atBoat)) return null;
    return {
      x: (player.x + npc.x) / 2,
      y: (player.y + npc.y) / 2,
    };
  }

  interaction() {
    const g = this.game, s = this.progress, p = g.player;
    const letterId = this.letterId;
    const letter = s.letters[letterId];
    if (g.scene === 'room') {
      if (Math.abs(p.x - TABLE.x) <= 35) {
        if (letter === 2) return { text: '读带回来的信', act: () => this.open('letter') };
        if (letter === 3) return { text: '把来信贴进手记', act: () => this.open('notebook', letterId) };
        const text = this.complete && !s.book && !s.finished ? '带上海风手记' : '翻看海风手记';
        return { text, act: () => this.open('notebook') };
      }
      if (!s.note && p.x >= 137 && p.x <= 185 && !g.sleeping) {
        return { text: '看看床头纸条', act: () => this.open('note') };
      }
      return null;
    }
    if (s.box) return { text: '打开宝箱', act: () => this.openChest() };
    if (this.boarding && (!this.companion || this.dialogue?.stage === 'waiting') && near(p, MEETING, 36)) {
      return { text: '和他说话', act: () => this.meet() };
    }
    if (this.boarding && this.dialogue?.stage === 'dock' && near(p, COVE, 38) && near(p, this.companion, 62)) {
      return { text: '上船', x: COVE.x+15, y: COVE.y-61, act: () => this.open('boarding') };
    }
    if (letter === 1 && this.bobIn <= 0 && near(p, BOTTLE, 21)) {
      return { text: '拾起漂流瓶', act: () => {
        s.letters[letterId] = 2;
        this.open('letter');
      } };
    }
    if (s.shellDay !== g.day || this.wave > .65) return null;
    const shell = s.shells.find(item => {
      const [x, y] = SHELL_POINTS[item.at];
      return near(p, { x, y }, 13);
    });
    if (!shell) return null;
    return { text: '拾起' + SHELL_NAMES[shell.kind], act: () => {
      s.shells = s.shells.filter(item => item !== shell);
      const [x, y] = SHELL_POINTS[shell.at];
      g.fx.spawn('pickups/collect-burst', { x, y: y - 5, scale: .4, alpha: .7 });
      g.economy.coins += SHELL_PRICES[shell.kind];
      g.sound.card();
      g.say(SHELL_NAMES[shell.kind] + ' · +' + SHELL_PRICES[shell.kind] + ' 金币');
      g.save();
    } };
  }

  open(panel, archive = -1) {
    const g = this.game, s = this.progress;
    if (panel === 'note') s.note = true;
    if (panel === 'notebook') this.notebook.open(archive);
    g.panelName = panel;
    g.player.moving = false;
    g.sound.card();
    g.save();
  }

  finishLetter() {
    const id = this.letterId;
    if (id < 0) return;
    this.progress.letters[id] = 3;
    this.letterDelay = 1.8;
    this.game.panelName = null;
    this.game.say('把这封信，也收进屋里的本子吧', 3.2);
    this.game.save();
  }

  startVoyage() {
    this.game.panelName = null;
    this.game.player.moving = false;
    this.boardFrom = { player: { ...this.game.player }, sailor: { ...(this.companion ?? COVE) } };
    this.voyage = 0;
  }

  revisit() {
    const g = this.game;
    this.voyage = null;
    this.companion = null;
    this.escort = null;
    this.dialogue = null;
    g.panelName = null;
    Object.assign(g.player, BEACH, { moving: false, facing: 'down' });
    g.snapCamera();
    g.fade = .8;
    g.save();
  }

  drawWorld(c) {
    const g = this.game, s = this.progress, time = g.time;
    if (g.scene === 'room') {
      if (!s.note) drawBook(c, BED_NOTE.x, BED_NOTE.y, false);
      if ((!s.book || s.finished) && g.panelName !== 'notebook') {
        drawNotebookCover(c, TABLE.x-8, TABLE.y-12, 17, 12);
        if (this.complete && !s.book) star(c, TABLE.x + 12, TABLE.y - 12, Math.sin(time * 3) > 0 ? 4 : 2, '#fff3ba');
      }
      return;
    }
    if (this.boarding) {
      drawBoat(c, BOAT.x, BOAT.y);
      this.drawCompanion(c);
    }
    if (s.letters[this.letterId] === 1) {
      const delay = (this.bobIn / 3) ** 2;
      sprite(c, 11, BOTTLE.x + 23 * delay, BOTTLE.y + 82 * delay + Math.sin(time * 4) * 2, .38);
    }
    if (this.wave > 0) drawTide(c, this.wave);
    if (s.shellDay === g.day && this.wave <= .65) {
      for (const { at, kind } of s.shells) {
        const point = SHELL_POINTS[at];
        if (!point) continue;
        const [x, y] = point;
        sprite(c, 5 + kind, x, y + 2, .83);
        for (let i = 0; i < 3; i++) {
          const phase = (time + at * .37 + i * .38) % 1.7;
          const size = Math.round(Math.sin(Math.PI * limit(phase / .52)) * (i === 1 ? 2 : 3));
          if (size) star(c, x + [-8, 3, 9][i], y - [12, 16, 5][i], size, i === 1 ? '#ffdb92' : '#fff3d0');
        }
      }
    }
    drawFishingWater(c, time);
    if (this.school) drawSchool(c, this.schoolPosition(), this.school.age);
    const box = s.box || this.openedBox;
    if (box) {
      const p = this.chestPosition(box);
      const f = g.fishing;
      if (f.state === 'LAND' && f.result?.chest) {
        const t = limit(f.age / .55);
        const bob = f.bobs[0];
        drawChestArt(c, box.color, mix(bob.x, p.x, t),
          mix(bob.surface + 14, p.y, t) - 45 * Math.sin(Math.PI * t), 0, mix(.76, 1, t));
      } else if (!f.active) drawChestArt(c, box.color, p.x, p.y, this.openedBox ? limit(this.boxAge / .3) : 0);
    }
  }

  drawCompanion(c) {
    const npc = this.companion ?? MEETING;
    const d=this.dialogue;
    const turn=d?.stage==='seen' && d.age<.76 ? Math.min(4,Math.floor(d.age/.15)) : -1;
    const looking=this.escort?.looking || (this.escort && !npc.moving) || d?.stage==='dock';
    const player = this.game.player;
    const facing = looking || this.game.panelName==='meeting' ? 'side' : npc.facing;
    const index = turn>=0 ? [0,1,2,1,0][turn] : facing==='side' ? 1 : facing==='up' ? 2 : 0;
    const dir = turn===3 ? -npc.dir : looking ? (player.x < npc.x ? -1 : 1) : npc.dir;
    px(c,npc.x-9,npc.y-1,18,3,'#3c302c44');
    drawCompanionSprite(c,npc.x,npc.y,index,dir,npc.moving && !looking ? npc.phase : null);
    if (this.game.panelName === 'meeting' && d.stage === 'bottle') {
      const direction = npc.x < this.game.player.x ? -1 : 1;
      drawWorkshopFx(c, 'sparks', d.age, npc.x + direction * 24, npc.y - 53, .66, .66, .83);
    }
    if (d?.stage==='missed' && d.age<.92) {
      for (let i=0;i<3;i++) {
        const t=(d.age+i*.19)%1;
        const x=npc.x+15+i*4, y=npc.y-53+t*17;
        px(c,x,y,2,4,'#83cdec');
        px(c,x,y,1,2,'#e5f8ff');
      }
    }
  }

  drawHud(ui) {
    if (this.endingHint > 0) {
      ui.button('图鉴 24/24 · 回屋带上海风手记', 126, 210, 228, 20, null, { size: 10 });
    }
    if (this.game.scene === 'shore' && this.progress.box && !this.openedBox && !this.game.fishing.active) {
      ui.button('打开' + BOX_NAMES[this.progress.box.color] + '  [E]', 173, 192, 134, 23,
        () => this.openChest(), { size: 10, fill: '#efcf91' });
    }
    if (this.openedBox && this.boxAge >= .30) {
      const box = this.openedBox;
      const message = box.coins ? '+' + box.coins + ' 金币'
        : box.lucky ? '幸运贝壳 · 接下来 5 竿更容易遇到新鱼' : '获得手记贴纸 · ' + STICKERS[box.sticker];
      ui.button(BOX_NAMES[box.color] + '  ' + message, 89, 198, 302, 22, null, { size: 10 });
    }
  }

  voyageCamera(camera) {
    const t = this.voyage;
    const boat = voyageBoat(t);
    const positions = PASSENGERS.map(passenger => {
      const { role, delay, duration, seatX } = passenger;
      const amount = limit((t - delay) / duration);
      return amount < 1
        ? pointAlong(boardingPath(this.boardFrom[role], seatX), amount)
        : { x: boat.x + seatX, y: boat.waterY - 12 };
    });
    const zoom = mix(camera.zoom, .84, smooth(boat.travel));
    const follow = smooth(limit(t / 1.2));
    const pairX = (positions[0].x + positions[1].x) / 2;
    const x = mix(camera.x + VIEW_W / (2 * camera.zoom), pairX - 66 * boat.travel, follow);
    const y = mix(camera.y + VIEW_H / (2 * camera.zoom), (positions[0].y + positions[1].y) / 2 - 22, follow);
    return { x: x - VIEW_W / (2 * zoom), y: y - VIEW_H / (2 * zoom), zoom };
  }

  drawVoyage(c, initialCamera) {
    const t = this.voyage;
    const {x, y} = voyageBoat(t);
    const camera = this.voyageCamera(initialCamera);
    const left = Math.round(camera.x * camera.zoom) / camera.zoom;
    const top = Math.round(camera.y * camera.zoom) / camera.zoom;
    c.save();
    c.scale(camera.zoom, camera.zoom);
    c.translate(-left, -top);
    drawIsland(c, this.game.period, this.game.time);
    drawIslandProps(c);
    const wakeInterval = .42;
    for (let emitted = SAIL_AT + Math.floor((t - SAIL_AT) / wakeInterval) * wakeInterval;
      emitted >= SAIL_AT && emitted > t - 1.5; emitted -= wakeInterval) {
      if (emitted > OFFSHORE_AT - .65) continue;
      const point = voyageBoat(emitted);
      const age = t - emitted;
      drawWorkshopFx(c, 'wake', age, point.x - 43 - age * 10, point.y + 3 + age * 3,
        .78, .62, .75 * limit(1 - age / 1.5));
    }
    drawBoat(c,x,y);
    const board = ({ role, delay, duration, seatX }) => {
      const actor = this.boardFrom[role];
      const sailor = role === 'sailor';
      const amount=limit((t-delay)/duration), seatY=y-21;
      const path = boardingPath(actor, seatX);
      const seat = path.at(-1);
      const beforeStep = Math.hypot(actor.x - SHORE_STEP.x, actor.y - SHORE_STEP.y);
      const across = Math.hypot(SHORE_STEP.x - BOARD_STEP.x, SHORE_STEP.y - BOARD_STEP.y);
      const toSeat = Math.hypot(BOARD_STEP.x - seat.x, BOARD_STEP.y - seat.y);
      const footfall = delay + duration * (beforeStep + across) / (beforeStep + across + toSeat);
      if (amount>=1) {
        drawSeatedPassenger(c,x+seatX,seatY,sailor);
        return footfall;
      }
      const p=pointAlong(path,amount);
      const stepping=t>delay;
      const step=limit((p.x-SHORE_STEP.x)/(BOARD_STEP.x-SHORE_STEP.x));
      const lift=stepping ? Math.sin(Math.PI*step)*6 : 0;
      const feetY=p.y-lift;
      if(sailor) drawCompanionSprite(c,p.x,feetY,1,1,stepping?(t-delay)*11:null);
      else drawPlayer(c,p.x,feetY,{outdoor:true,dir:amount>.96?-1:1,facing:'side',pose:stepping&&amount<=.96?'walk':'stand',
        walkPhase:(t-delay)*12,smile:true,book:true});
      return footfall;
    };
    const footfalls = PASSENGERS.map(board);
    // Repaint the near rail in front of the seated characters.
    if (t>1.65) {
      c.save();
      c.beginPath();
      c.moveTo(x-39,y-17); c.lineTo(x-23,y-11); c.lineTo(x+21,y-11);
      c.lineTo(x+48,y-23); c.lineTo(x+55,y); c.lineTo(x-49,y+2); c.closePath();
      c.clip();
      drawBoat(c,x,y);
      c.restore();
    }
    for (const footfall of footfalls) {
      drawWorkshopFx(c, 'splash', t - footfall, BOARD_STEP.x - 10, BOAT.y, .60, .60, .85);
    }
    c.restore();
  }

  drawPanel(ui) {
    const g = this.game, c = ui.ctx, panel = g.panelName;
    const heading = (title, lines) => {
      drawPlate(c, 70, 32, 340, 204, { fill: '#f5e8ce' });
      ui.label(title, 95, 57, 16, { weight: 900 });
      px(c, 95, 73, 290, 1, '#c59f73');
      c.save();
      c.font='600 10px "Microsoft YaHei UI", sans-serif';
      const rows=lines.flatMap(line=>wrapText(c,line,278));
      c.restore();
      for (const [i, line] of rows.entries()) ui.label(line, 95, 91 + i * 16, 10);
      ui.button('×', 374, 45, 21, 20, () => g.closePanel(), { shadow: false });
    };
    if (panel === 'note') {
      heading('床头的纸条', NOTE);
      ui.button('记下了', 206, 192, 68, 24, () => g.closePanel());
    } else if (panel === 'letter') {
      const [title, lines] = LETTERS[this.letterId];
      heading(title, lines);
      ui.button('收好来信', 198, 192, 84, 24, () => this.finishLetter());
    } else if (panel === 'notebook') {
      this.notebook.draw(ui);
    } else if (panel === 'boarding') {
      drawPlate(c,44,199,392,64,{fill:'#f5e8ce'});
      ui.label('准备好了，我们就出发。',64,217,10);
      ui.button('再待一会儿',112,233,105,22,()=>g.closePanel(),{size:9});
      ui.button('上船',264,233,104,22,()=>this.startVoyage(),{size:10,fill:'#edce8d'});
    } else if (panel === 'ending') {
      drawPlate(c,43,211,394,51,{fill:'#f5e8ce'});
      ui.label('鱼志写满了，我们回家吧。',58,227,12,{weight:900});
      ui.label('24/24 种 · 第 '+g.day+' 天 · 钓获 '+g.totalFish+' 条',58,246,9);
      ui.button('重访小岛',339,226,84,22,()=>this.revisit(),{size:9});
    }
  }

  drawDialogue(ui) {
    const d=this.dialogue, c=ui.ctx;
    const lines={
      bottle:'你有没有看到漂流瓶？',
      seen:'你看，这次就不是漂流瓶了吧，是我整一个人哟！',
      missed:'好吧...我还以为漂流瓶真的可以飘到你那里。',
      invite:'我我我……我在船上练了一路，一见你就忘词了呀。',
      reply:BOAT_REPLIES[d.choice]?.[1],
    };
    drawPlate(c,18,179,444,86,{fill:'#f7ead1'});
    ui.label('男主',35,193,10,{weight:900,color:'#875a38'});
    c.save();
    c.font='600 11px "Microsoft YaHei UI", sans-serif';
    const rows=wrapText(c,lines[d.stage],407);
    c.restore();
    for (const [i,line] of rows.entries()) ui.label(line,35,207+i*14,11);
    const options=d.stage==='bottle'?['看到了','没看到']
      :d.stage==='invite'?BOAT_REPLIES.map(reply=>reply[0])
      :[d.stage==='reply' && d.choice===2?'待会儿见':'继续'];
    if ((d.stage==='seen'||d.stage==='missed') && d.age<.76) return;
    const width=options.length===3?131:options.length===2?130:76;
    const x=options.length===1?369:240-(options.length*width+(options.length-1)*6)/2;
    options.forEach((label,i)=>ui.button(label,x+i*(width+6),235,width,22,
      ()=>this.chooseDialogue(i),{size:options.length===3?9:10,fill:i===0?'#eed29a':'#eee1c4'}));
  }
}

function drawBook(c, x, y, closed) {
  px(c, x - 8, y - 5, 16, 5, closed ? '#633f2b' : '#ad8e6b');
  px(c, x - 8, y - 7, 15, 4, closed ? '#8d5344' : '#f8e4bf');
  px(c, x - 6, y - 5, 11, 2, closed ? '#e1c296' : '#c6a67e');
}

function drawBoat(c,x,y) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  c.scale(-1,1);
  sprite(c,3,0,0);
  c.restore();
}

function voyageBoat(time) {
  const travel = limit((time - SAIL_AT) / SAIL_DURATION) ** 1.4;
  const waterY = mix(BOAT.y, 413, travel);
  return {
    x: mix(BOAT.x, 880, travel),
    y: waterY + Math.sin(time * 2.7) * Math.min(1.5, travel * 9),
    waterY,
    travel,
  };
}

function boardingPath(actor, seatX) {
  return [actor, SHORE_STEP, BOARD_STEP, { x: BOAT.x + seatX, y: BOAT.y - 12 }];
}

function pointAlong(points,t) {
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
  let remaining=t*lengths.reduce((sum,length)=>sum+length,0);
  for (const [i,length] of lengths.entries()) {
    if(remaining<=length && length>0) {
      const a=points[i],b=points[i+1],ratio=remaining/length;
      return {x:mix(a.x,b.x,ratio),y:mix(a.y,b.y,ratio)};
    }
    remaining-=length;
  }
  return points.at(-1);
}

function drawTide(c, wave) {
  const retreat = limit((2.2 - wave) / 2.2);
  const shore = [{ x: 346, y: 525 }, { x: 391, y: 519 }, { x: 440, y: 535 },
    { x: 473, y: 547 }, { x: 520, y: 541 }, { x: 580, y: 510 }, { x: 606, y: 498 }];
  c.save();
  c.globalAlpha = Math.sin(Math.PI * retreat) * .62;
  for (let i = 0; i < 44; i++) {
    const {x, y: edge} = pointAlong(shore, i / 43);
    const y = edge + retreat * 12;
    px(c, x, y - 3, 7, 5, '#97cad0');
    px(c, x, y, 6, 2, '#f2e2bf');
  }
  c.restore();
}

function star(c, x, y, size, color) {
  px(c, x - size, y, size * 2 + 1, 1, color);
  px(c, x, y - size, 1, size * 2 + 1, color);
}

function drawSchool(c, point, age) {
  c.save();
  c.globalAlpha = .65 * limit(Math.min(age, 15 - age));
  for (let i = 0; i < 5; i++) {
    const x = point.x + (i % 3 - 1) * 17 + Math.sin(age * 2 + i) * 5;
    const y = point.y + Math.floor(i / 3) * 14 - 7 + Math.sin(age * 4 + i) * 3;
    px(c, x - 6, y, 13, 3, '#235e68');
    px(c, x - 3, y - 1, 7, 5, '#235e68');
    px(c, x + 6, y - 2, 3, 6, '#235e68');
    if ((age + i * .27) % 1.3 < .45) px(c, x - 5, y - 5, 5, 1, '#d3f1d9');
  }
  c.restore();
}

function drawFishingWater(c, time) {
  const [[sx,sy],[rx,ry],[dx,dy]] = FISHING_SPOTS.map(spot => spot.water);
  for (let i=0;i<4;i++) {
    const slide = (time*31+i*19) % 83;
    px(c, sx - 34 + slide, sy + i*8, 5, 2, '#286c725e');
    const drift = (time * .77 + i*.29) % 1;
    c.strokeStyle = 'rgba(188,224,210,' + (1-drift)*.55 + ')';
    c.lineWidth=1; c.beginPath();
    c.ellipse(rx+i*13, ry+3-i*4, 2+drift*8, 1+drift*3, 0, 0, Math.PI*2); c.stroke();
  }
  const x = dx + Math.sin(time*.52)*53, y = dy + Math.sin(time*.82)*12;
  px(c,x-13,y,25,5,'#235c6a86');
  px(c,x-7,y-2,13,9,'#235c6a86');
  px(c,x+11,y-3,6,11,'#235c6a86');
}
