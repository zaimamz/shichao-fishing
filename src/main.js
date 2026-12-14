import { Game } from './game.js';
import { Sound } from './audio.js';
import { loadArt } from './art.js';
import { W, H, FISH, RODS } from './data.js';
import { VIEW_W, VIEW_H, BEACH, MEETING, COVE, ROOM_FLOOR, fishingSpotAt } from './landscape.js';

const stage = document.getElementById('stage');
const view = document.getElementById('view');
const textCanvas = document.getElementById('text');
const hint = document.getElementById('hint');
const ctx = view.getContext('2d');
const sound = new Sound();
const game = new Game({ ctx, sound });
game.touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

class TextLayer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);
    this.ctx.textBaseline = 'middle';
  }

  clear() { this.ctx.clearRect(0, 0, W, H); }

  text(str, x, y, size, color, options) {
    const c = this.ctx;
    const family = options.numeric ? 'Consolas, Menlo, monospace' : '"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif';
    c.font = (options.weight ?? 600) + ' ' + size + 'px ' + family;
    c.textAlign = options.align ?? 'left';
    if (options.halo) {
      c.lineWidth = Math.max(1, size * .12);
      c.strokeStyle = options.halo;
      c.lineJoin = 'round';
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
}

const text = new TextLayer(textCanvas);
function fit() {
  const available = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const scale = available >= 1 ? Math.floor(available) : available;
  stage.style.width = VIEW_W * scale + 'px';
  stage.style.height = VIEW_H * scale + 'px';
  text.resize();
}
window.addEventListener('resize', fit);
fit();

function harness() {
  const qs = new URLSearchParams(location.search);
  const preview=qs.get('preview');
  if (preview === 'ending' || preview === 'boat') {
    game.debug = true;
    game.scene = 'shore';
    game.hasRod = true;
    game.counts.fill(1);
    game.story.progress.book = true;
    const place=preview==='boat'?COVE:MEETING;
    Object.assign(game.player,{ x:place.x-26, y:place.y+2, facing:'side', dir:1 });
    game.setupAtmosphere();
    if (preview==='boat') {
      game.story.companion={ ...COVE, dir:1, moving:false, phase:0 };
      game.story.dialogue={ stage:'dock', age:0 };
      game.story.open('boarding');
    } else game.story.meet();
    game.snapCamera();
    return false;
  }
  if (!qs.has('scene') && !qs.has('to')) return false;
  const target = qs.get('to')?.toUpperCase();
  game.debug = true;
  game.hasRod = qs.get('rod') === '1' || (!!target && qs.get('rod') !== '0');
  game.scene = target || qs.get('scene') === 'shore' ? 'shore' : qs.get('scene') === 'room' ? 'room' : 'title';
  game.sleeping = game.scene === 'room' && qs.get('sleep') === '1';
  game.player.x = Number(qs.get('x') ?? (game.scene === 'room' ? 115 : BEACH.x));
  game.player.y = Number(qs.get('y') ?? (game.scene === 'room' ? ROOM_FLOOR : BEACH.y));
  game.period = Math.max(0, Math.min(2, Number(qs.get('period')) || 0));
  game.level = Math.max(1, Math.min(RODS.length, Math.trunc(Number(qs.get('level')) || 1)));
  game.economy.coins = Math.max(0, Number(qs.get('coins')) || 0);
  game.economy.shown = game.economy.coins;
  game.snapCamera();
  game.setupAtmosphere();
  const seen = Number(qs.get('seen')) || 0;
  for (let i = 0; i < seen && i < FISH.length; i++) game.counts[i] = i === 0 ? 12 : 1 + i % 4;
  if (qs.has('panel')) {
    game.panelName = qs.get('panel');
    if (game.panelName === 'notebook') game.story.notebook.open();
    if (game.panelName === 'letter') game.story.progress.letters[0] = 2;
    game.changeJournalPage((Number(qs.get('page')) || 1) - 1);
    if (qs.has('detail')) game.selectedFish = FISH[Number(qs.get('detail'))];
  }
  if (!target) return qs.get('freeze') === '1';

  game.previewCatch = qs.get('chest') === '1' ? 'chest' : 'fish';
  const f = game.fishing;
  f.start(game.player.x, game.player.y, fishingSpotAt(game.player));
  let sampleFish = qs.has('fish') ? FISH[Number(qs.get('fish'))] : null;
  const simulate = { down: false, pressed: false, hold: 0 };
  for (let i = 0; i < 1800 && f.state !== target; i++) {
    if (f.state === 'CHARGE') {
      simulate.hold += 1 / 60;
      simulate.down = simulate.hold < .55;
    } else {
      simulate.down = f.state === 'FIGHT' && f.tension < .58;
    }
    simulate.pressed = f.state === 'BITE' && f.age > .10;
    game.update(1 / 60, simulate);
    if (sampleFish && f.result) {
      f.result.items[0] = sampleFish;
      f.result.price = f.result.items.reduce((sum, item) => sum + item.price, 0);
      sampleFish = null;
    }
    if (!f.active) break;
  }
  game.previewCatch = null;
  if (qs.get('pay') === '1' && f.state === 'APPRAISE') {
    for (let i = 0; i < 420 && f.state === 'APPRAISE'; i++) game.update(1 / 60);
  }
  for (let i = 0; i < Math.min(600, Number(qs.get('frames')) || 0); i++) {
    game.update(1 / 60, { down: qs.get('down') === '1', hold: (i + 1) / 60 });
  }
  return qs.get('play') !== '1';
}

const keys = new Set();
const moves = {
  left: ['arrowleft', 'a'],
  right: ['arrowright', 'd'],
  up: ['arrowup', 'w'],
  south: ['arrowdown', 's'],
};
const actionKeys = ['e', ' ', 'enter'];
const capturedKeys = new Set([...Object.values(moves).flat(), ...actionKeys, 'i', 'u', 'escape', '1', '2', '3']);
const input = { down: false, pressed: false, hold: 0 };
let paused = false;
let actionPointer = null;
let movePointer = null;
let sliderPointer = null;
let touchMove = null;

function startAction() {
  input.pressed = true;
  input.hold = 0;
  hint.classList.add('gone');
}

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (capturedKeys.has(key)) event.preventDefault();
  if (event.repeat || keys.has(key)) return;
  keys.add(key);
  sound.wake();
  if (game.restartOpen) {
    if (key === 'escape') game.cancelRestart();
    if (key === 'enter') game.confirmRestart();
    return;
  }
  if (game.panelName === 'meeting') {
    if (['1','2','3'].includes(key)) game.story.chooseDialogue(Number(key)-1);
    else if (actionKeys.includes(key) && ['seen','missed','reply'].includes(game.story.dialogue.stage)) {
      game.story.chooseDialogue(0);
    } else if (key==='escape') game.closePanel();
    return;
  }
  if (game.panelName === 'notebook' && ['arrowleft','arrowright'].includes(key)) {
    game.story.notebook.turn(key === 'arrowright' ? 1 : -1);
  } else if (game.panelName === 'journal' && ['arrowleft','arrowright'].includes(key) && !game.selectedFish) {
    game.changeJournalPage(key === 'arrowright' ? 1 : -1);
  } else if (actionKeys.includes(key)) {
    if (game.panelName === 'rod') game.buyRod();
    else if (game.panelName === 'letter') game.story.finishLetter();
    else if (!game.panelName) startAction();
  } else if (key === 'i') {
    game.togglePanel('journal');
  } else if (key === 'u') {
    game.togglePanel('rod');
  } else if (key === 'escape') {
    game.closePanel();
  } else if (key === 'm') {
    const muted = sound.toggle();
    if (game.scene !== 'title') game.say(muted ? '静音' : '声音开', 1);
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  actionPointer = null;
  movePointer = null;
  touchMove = null;
  sliderPointer = null;
  game.ui.drag = null;
  input.pressed = false;
});

function point(event) {
  const rect = stage.getBoundingClientRect();
  return { x: (event.clientX - rect.x) * W / rect.width, y: (event.clientY - rect.y) * H / rect.height };
}

function updateTouchMove(pos) {
  const dx = pos.x - 56, dy = pos.y - 218;
  touchMove = { left: dx < -9, right: dx > 9, up: dy < -9, south: dy > 9 };
}

window.addEventListener('pointerdown', event => {
  if (event.button === 0 && !stage.contains(event.target)) sound.wake();
});
stage.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  const pos = point(event);
  sound.wake();
  if (game.ui.hit(pos.x, pos.y)) {
    if (game.ui.drag) {
      sliderPointer = event.pointerId;
      stage.setPointerCapture(sliderPointer);
    }
    return;
  }
  if (event.pointerType === 'touch' && game.scene !== 'title' && !game.sleeping && !game.panelName && pos.x < 114 && pos.y > 174) {
    movePointer = event.pointerId;
    stage.setPointerCapture(event.pointerId);
    updateTouchMove(pos);
  } else if (actionPointer === null) {
    actionPointer = event.pointerId;
    startAction();
  }
});
stage.addEventListener('pointermove', event => {
  if (event.pointerId === sliderPointer) game.ui.drag?.(point(event).x);
  if (event.pointerId === movePointer) updateTouchMove(point(event));
});
for (const name of ['pointerup', 'pointercancel']) {
  window.addEventListener(name, event => {
    if (name === 'pointerup' && event.pointerType !== 'mouse') sound.wake();
    if (event.pointerId === sliderPointer) { sliderPointer = null; game.ui.drag = null; }
    if (event.pointerId === actionPointer) actionPointer = null;
    if (event.pointerId === movePointer) {
      movePointer = null;
      touchMove = null;
    }
  });
}

let last, acc = 0;
const step = 1 / 60;
function frame(now) {
  const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
  last = now;
  acc += dt;
  for (const [direction, buttonKeys] of Object.entries(moves)) {
    input[direction] = buttonKeys.some(key => keys.has(key)) || !!touchMove?.[direction];
  }
  input.down = actionKeys.some(key => keys.has(key)) || actionPointer !== null;
  while (acc >= step) {
    acc -= step;
    input.hold = input.down ? input.hold + step : 0;
    if (!paused) game.update(step, input);
    input.pressed = false;
  }
  game.updateSound();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  game.draw();
  text.clear();
  game.drawText(text);
  requestAnimationFrame(frame);
}

if (game.touch) hint.textContent = '左下移动 · 按右下按钮交互或钓鱼';
setTimeout(() => hint.classList.add('gone'), 9000);
sound.wake();
loadArt().then(() => {
  paused = harness();
  requestAnimationFrame(frame);
}).catch(error => {
  hint.textContent = '图片加载失败，请把 assets 文件夹和 index.html 放在同一目录。';
  hint.classList.remove('gone');
  console.error(error);
});
