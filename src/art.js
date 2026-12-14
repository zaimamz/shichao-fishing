import { PAL, W, H } from './data.js';
import { loadWorkshopFx } from './workshop-vfx.js';

import { ISLAND_X, ISLAND_Y, ISLAND_W, ISLAND_H, ROOM_W, ROOM_H, BASKET, clipShadowGround } from './landscape.js';

export { PAL };

const assets = {};
const fishShadows = new Map();
const islandShadowCache = new Map();
const files = {
  island: 'island-coastal.png',
  room: 'cottage-original.png',
  fish: 'coastal-fish-atlas.png',
  sprites: 'fisher-and-items.png',
  poses: 'fisher-poses.png',
  coastalStory: 'coastal-story.png',
  companion: 'companion-poses.png',
  notebookCover: 'notebook-cover.png',
  notebookPages: 'notebook-pages.png',
  brownChest: 'chest-brown-open.png',
  blueChest: 'chest-blue-open.png',
  orangeChest: 'chest-orange-open.png',
};

export async function loadArt() {
  await Promise.all([loadWorkshopFx(), ...Object.entries(files).map(async ([name, file]) => {
    const image = new Image();
    image.src = './assets/' + file;
    await image.decode();
    assets[name] = image;
  })]);
}

// Coastal sprites are centred horizontally and aligned by the bottom edge.
export function drawCoastalSprite(ctx, index, x, y, scale = 1) {
  ctx.drawImage(assets.coastalStory, (index % 5) * 128, Math.floor(index / 5) * 128, 128, 96,
    Math.round(x - 64 * scale), Math.round(y - 96 * scale), 128 * scale, 96 * scale);
}

export function drawCompanionSprite(c, x, y, index, dir, phase = null) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  if (dir<0 && index===1) c.scale(-1,1);
  const walking = phase !== null && isWalkStep(phase);
  const bodyWidth = index === 1 ? 40 : 36;
  const sx = index * 32;
  const leg = (left, span, dx, dy) => c.drawImage(assets.companion,
    sx + left, 34, span, 13, Math.round((left - 16) * bodyWidth / 32) + dx,
    -7 + dy, bodyWidth * span / 32, 7);
  if (walking) {
    const stride = Math.floor(phase / 2) % 2 === 0 ? 1 : -1;
    if (index === 1) {
      c.save();
      c.globalAlpha *= .75;
      leg(0, 32, -2 * stride, -1);
      c.restore();
      leg(0, 32, 2 * stride, 0);
    } else {
      leg(0, 16, -1, stride > 0 ? -1 : 0);
      leg(16, 16, 1, stride < 0 ? -1 : 0);
    }
  } else leg(0, 32, 0, 0);
  drawCompanionTop(c, index, walking ? -46 : -45, bodyWidth, walking ? 14 : 13);
  c.restore();
}

function drawCompanionTop(c, index, top, bodyWidth, bodyHeight) {
  const sx = index * 32;
  const headWidth = index === 1 ? 44 : 42;
  const headHeight = 25;
  c.drawImage(assets.companion, sx, 22, 32, 12, -bodyWidth / 2, top + headHeight, bodyWidth, bodyHeight);
  c.drawImage(assets.companion, sx, 0, 32, 22, -headWidth / 2, top, headWidth, headHeight);
}

export function drawTravelNotebook(c,x,y) {
  px(c,x-4,y-5,9,9,'#5b3b30');
  px(c,x-3,y-4,6,7,'#a36b4d');
  px(c,x-1,y-3,4,1,'#e3b881');
  px(c,x-4,y+2,7,1,'#edcf9d');
  px(c,x-5,y-1,2,3,'#ecbb99');
  px(c,x+4,y+1,2,3,'#ecbb99');
}

export function drawSeatedPassenger(c,x,y,sailor) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  if (!sailor) c.scale(-1, 1);
  const hip = { x: -2, y: -2 }, knee = { x: 8, y: 1 }, shin = { x: 9, y: 11 };
  armStroke(c, hip, knee, 8, sailor ? '#52382c' : '#263f38');
  armStroke(c, knee, shin, 7, sailor ? '#52382c' : '#263f38');
  armStroke(c, hip, knee, 6, sailor ? '#805137' : '#426b5f');
  armStroke(c, knee, shin, 5, sailor ? '#714933' : '#35584d');
  if(sailor) {
    drawCompanionTop(c, 1, -34, 40, 10);
    armStroke(c,{x:2,y:-8},{x:9,y:-4},4,'#354f65');
    px(c,8,-5,4,3,'#d8a685');
  } else {
    c.drawImage(assets.poses,84,48,24,28,-12,-27,24,27);
    drawTravelNotebook(c,5,-4);
  }
  c.restore();
}

export function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawIsland(ctx, period, time) {
  ctx.drawImage(assets.island, ISLAND_X, ISLAND_Y);
  if (period === 1) px(ctx, ISLAND_X, ISLAND_Y, ISLAND_W, ISLAND_H, 'rgba(181,80,38,.22)');
  if (period === 2) {
    px(ctx, ISLAND_X, ISLAND_Y, ISLAND_W, ISLAND_H, 'rgba(12,24,64,.61)');
    for (const [x, y] of [[291, 340], [430, 338], [394, 331]]) {
      px(ctx, x - 9, y - 7, 18, 8, 'rgba(239,176,83,.36)');
      px(ctx, x - 5, y - 4, 9, 3, '#f2c37f');
      px(ctx, x - 7, y, 15, 3, '#bc8753');
    }
  }
  ctx.save();
  for (let i = 0; i < 35; i++) {
    const x = 728 + ((i * 107) % 374) + Math.sin(time * .65 + i) * 4;
    const y = 99 + (i * 149) % 501;
    ctx.globalAlpha = (.5 + .5 * Math.sin(time * .85 + i)) * (period === 2 ? .18 : .23);
    px(ctx, x, y, 6 + (i * 2) % 15, 2, period === 1 ? '#ffd4ad' : '#cbe9d8');
  }
  ctx.restore();
}

export function drawIslandCover(ctx, period) {
  const scale = Math.max(W / ISLAND_W, H / ISLAND_H);
  ctx.save();
  ctx.translate((W - ISLAND_W * scale) / 2 - ISLAND_X * scale,
    (H - ISLAND_H * scale) / 2 - ISLAND_Y * scale);
  ctx.scale(scale, scale);
  ctx.drawImage(assets.island, ISLAND_X, ISLAND_Y);
  if (period === 1) px(ctx, ISLAND_X, ISLAND_Y, ISLAND_W, ISLAND_H, 'rgba(181,80,38,.22)');
  drawBasketShadow(ctx, period);
  drawIslandProps(ctx);
  ctx.restore();
}

export function drawNotebookCover(ctx, x, y, w, h) {
  ctx.drawImage(assets.notebookCover, x, y, w, h);
}

export function drawNotebookPages(ctx, x, y, w, h, side = null) {
  const page = assets.notebookPages;
  if (side === null) ctx.drawImage(page, x, y, w, h);
  else ctx.drawImage(page, side * page.width / 2, 0, page.width / 2, page.height, x, y, w, h);
}

export function drawChestArt(ctx, color, x, y, amount = 0, scale = 1) {
  const opened = assets[['brownChest','blueChest','orangeChest'][color]];
  if (amount <= 0) {
    drawCoastalSprite(ctx, 14 + color, x, y, scale);
    return;
  }
  const w = 38 * scale, body = 22 * scale, lid = 21 * scale, split = Math.round(opened.height * .44);
  const left = Math.round(x - w / 2), hinge = Math.round(y - body);
  ctx.drawImage(opened, 0, split, opened.width, opened.height - split, left, hinge, w, body);
  const rise = Math.max(2, Math.round(lid * (.36 + amount * .64)));
  ctx.drawImage(opened, 0, 0, opened.width, split, left, hinge - rise, w, rise);
}

export function drawRoom(ctx, period) {
  ctx.drawImage(assets.room, 0, 0);
  if (period === 1) px(ctx, 0, 0, ROOM_W, ROOM_H, 'rgba(149,66,34,.16)');
  if (period === 2) px(ctx, 0, 0, ROOM_W, ROOM_H, 'rgba(39,29,53,.28)');
}

function sprite(ctx, atlas, index, sw, sh, x, y, dw = sw, dh = sh) {
  const sx = index % 3 * 64 + Math.floor((64 - sw) / 2);
  const sy = (Math.floor(index / 3) + 1) * 48 - sh;
  ctx.drawImage(atlas, sx, sy, sw, sh, Math.round(x), Math.round(y), dw, dh);
}

const isWalkStep = phase => Math.floor(phase) % 2 === 0;

function playerFrame({ dir, facing, pose, walkPhase = 0, angling }) {
  const isWalking = pose === 'walk' && isWalkStep(walkPhase);
  const face = angling ? 'side' : facing;
  const index = face === 'side' ? (isWalking ? 3 : 1)
    : face === 'up' ? (isWalking ? 5 : 2) : (isWalking ? 4 : 0);
  const flip = face === 'side' ? dir < 0 : isWalking && Math.floor(walkPhase / 2) % 2 === 1;
  return { index, flip };
}

export function drawPlayer(ctx, x, y, options) {
  const { outdoor, angling } = options;
  const { index, flip } = playerFrame(options);
  const w = outdoor ? 24 : 48, h = outdoor ? 42 : 84;
  const half = Math.floor(w / 2);
  const shade = outdoor ? 10 : 18;
  px(ctx, x - shade, y - 3, shade * 2, 4, 'rgba(33,38,34,.18)');
  px(ctx, x - shade - 2, y - 2, shade * 2 + 4, 2, 'rgba(33,38,34,.17)');
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  const sx = index * 64 + (outdoor ? 20 : 8);
  const sy = outdoor ? 48 : 102;
  if (angling && outdoor) drawAngler(ctx, angling);
  else ctx.drawImage(assets.poses, sx, sy, w, h, -half, -h, w, h);
  if (options.smile && outdoor && index === 1) {
    px(ctx, 4, -22, 4, 1, '#edb189');
    px(ctx, 5, -22, 2, 1, '#703e30');
    px(ctx, 7, -23, 1, 1, '#703e30');
  }
  if (options.book && outdoor && facingSide(index)) drawTravelNotebook(ctx,6,-13);
  ctx.restore();
}

function facingSide(index) { return index===1 || index===3; }

function drawAngler(ctx, pose) {
  const sx = 84, sy = 48;
  const lean = pose.lean;
  const shift = row => Math.round(lean * Math.min(1, (36 - row) / 16));
  const shoulder = { x: -2 + shift(23), y: -17 + pose.lift };
  const hand = { x: pose.handX, y: pose.handY };

  // Boots and shins stay fixed while the upper body twists over them.
  ctx.drawImage(assets.poses, sx, sy + 35, 24, 7, -12, -7, 24, 7);
  paintArm(ctx, { x: shoulder.x + 3, y: shoulder.y }, { x: hand.x - 4, y: hand.y + 2 }, pose.elbow + 1, true);
  const twist = Math.round(pose.turn * 3);
  const headWidth = 24 - twist;
  ctx.drawImage(assets.poses, sx, sy, 24, 22,
    -12 + Math.round(lean + twist / 2), -42 + Math.round(pose.lift), headWidth, 22);
  for (let row = 22; row < 36; row++) {
    const y = row - 42 + Math.round(pose.lift * (36 - row) / 14), x = shift(row);
    const inset = row === 22 || row >= 34 ? 1 : 0;
    px(ctx, x - 5 + inset, y, 13 - inset * 2, 1, '#283d37');
    px(ctx, x - 4 + inset, y, 10 - inset * 2, 1, row < 25 ? '#e5c4a0' : '#426258');
    if (row > 23 && row < 34) px(ctx, x + 3, y, 3, 1, '#31534b');
    if (row === 26) px(ctx, x + 4, y, 2, 2, '#c89752');
  }
  paintArm(ctx, shoulder, hand, pose.elbow, false);
}

function paintArm(ctx, shoulder, hand, bend, far) {
  const elbow = {
    x: (shoulder.x + hand.x) / 2 - (hand.x > shoulder.x ? 2 : -1),
    y: (shoulder.y + hand.y) / 2 + bend,
  };
  armStroke(ctx, shoulder, elbow, far ? 3 : 5, '#70553e');
  armStroke(ctx, shoulder, elbow, far ? 2 : 3, far ? '#bd9e7a' : '#e6c6a2');
  armStroke(ctx, elbow, hand, far ? 2 : 3, far ? '#b77f61' : '#e7aa7a');
  px(ctx, hand.x - 1, hand.y - 1, far ? 3 : 4, 3, far ? '#d09971' : '#f2bb8a');
}

function armStroke(ctx, a, b, weight, color) {
  const length = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) || 1;
  for (let i = 0; i <= length; i++) {
    const t = i / length;
    px(ctx, a.x + (b.x - a.x) * t - weight / 2, a.y + (b.y - a.y) * t - weight / 2, weight, weight, color);
  }
}

export function drawFish(ctx, x, y, fish, scale = 1, phase = 0) {
  const index = fish.id;
  const w = Math.round(64 * scale * (1 - .04 * Math.sin(phase)));
  const h = Math.round(48 * scale);
  ctx.drawImage(assets.fish, index % 6 * 64, Math.floor(index / 6) * 48, 64, 48,
    Math.round(x - w / 2), Math.round(y - h / 2), w, h);
}

export function drawFishShadow(ctx, x, y, fish, scale) {
  let mask = fishShadows.get(fish.id);
  if (!mask) {
    mask = document.createElement('canvas');
    mask.width = 64;
    mask.height = 48;
    const c = mask.getContext('2d');
    drawFish(c, 32, 24, fish);
    c.globalCompositeOperation = 'source-in';
    px(c, 0, 0, 64, 48, '#485459');
    fishShadows.set(fish.id, mask);
  }
  const w = Math.round(64 * scale), h = Math.round(48 * scale);
  ctx.drawImage(mask, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
}

export function drawBasket(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  px(ctx, -8, 2, 16, 2, '#473f2c');
  px(ctx, -9, -6, 18, 8, '#5e4930');
  px(ctx, -7, -5, 14, 7, '#ac7841');
  px(ctx, -7, -5, 14, 2, '#d6a861');
  for (const dx of [-5, -1, 3, 6]) px(ctx, dx, -4, 1, 5, '#d6a861');
  px(ctx, -8, -8, 16, 4, '#715737');
  px(ctx, -6, -7, 12, 2, '#392f26');
  px(ctx, 3, -10, 4, 3, '#90a9ac');
  px(ctx, 5, -11, 3, 2, '#bfd0cc');
  px(ctx, -8, -3, 15, 2, '#477a8c');
  px(ctx, -5, -3, 5, 1, '#79a7b3');
  ctx.restore();
}

const basketLight = [
  { east: .61, south: .21, ink: '#52683b', cast: .49, contact: .39 },
  { east: .73, south: .24, ink: '#62523a', cast: .48, contact: .39 },
  { east: .51, south: .18, ink: '#202c3b', cast: .45, contact: .38 },
];

function shadowCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function castSilhouette(key, width, height, light, flip, paint) {
  const cached = islandShadowCache.get(key);
  if (cached) return cached;

  const sprite = shadowCanvas(width, height);
  const source = sprite.getContext('2d');
  source.imageSmoothingEnabled = false;
  if (flip) {
    source.translate(width, 0);
    source.scale(-1, 1);
  }
  paint(source);

  // World art is doubled from the island PNG. Build the mask on the original pixel grid.
  const half = width / 4;
  const crossSlope = -.46;
  const top = 1 + Math.ceil(half * Math.abs(crossSlope) + Math.max(0, -height * light.south / 2));
  const bottom = 1 + Math.ceil(half * Math.abs(crossSlope) + Math.max(0, height * light.south / 2));
  const layer = shadowCanvas(Math.ceil(width / 2 + height * light.east / 2) + 2, top + bottom + 1);
  const mask = layer.getContext('2d');
  mask.imageSmoothingEnabled = false;
  for (let row = height - 2; row >= 0; row -= 2) {
    const z = (height - 2 - row) / 2;
    for (let col = 0; col < width; col += 2) {
      const side = col / 2;
      const x = 1 + Math.round(side + z * light.east);
      const y = top + Math.round(z * light.south + (side - half) * crossSlope);
      mask.drawImage(sprite, col, row, 2, 2, x, y, 1, 1);
    }
  }
  mask.globalCompositeOperation = 'source-in';
  mask.fillStyle = light.ink;
  mask.fillRect(0, 0, layer.width, layer.height);
  const shadow = { layer, left: (1 + half) * 2, top: top * 2 };
  islandShadowCache.set(key, shadow);
  return shadow;
}

function drawCast(ctx, shadow, x, y, light, contactWidth, contactDepth) {
  ctx.save();
  ctx.globalAlpha = light.cast;
  const { layer, left, top } = shadow;
  ctx.drawImage(layer, Math.round(x - left), Math.round(y - top), layer.width * 2, layer.height * 2);
  ctx.globalAlpha = light.contact;
  for (let row = -contactDepth; row <= contactDepth; row += 2) {
    const ratio = row / (contactDepth + 1);
    const half = Math.round(contactWidth * Math.sqrt(1 - ratio * ratio) / 2) * 2;
    px(ctx, x - half, y + row, half * 2, 2, light.ink);
  }
  ctx.restore();
}

export function drawBasketShadow(ctx, period, basketBounce = 0) {
  const light = basketLight[period];
  ctx.save();
  clipShadowGround(ctx);
  const basket = castSilhouette(period + ":basket", 28, 16, light, false,
    c => drawBasket(c, 14, 12, 1.3));
  drawCast(ctx, basket, basketX(basketBounce), BASKET.y + 3, light, 10, 2);
  ctx.restore();
}

function basketX(bounce) {
  return BASKET.x + Math.sin(bounce * 78) * bounce * 14;
}

export function drawIslandProps(ctx, showRod = false, basketBounce = 0) {
  for (const [x, y] of [[325, 363], [380, 363]]) {
    px(ctx, x - 5, y - 7, 12, 4, '#bb7657');
    px(ctx, x - 4, y - 3, 9, 5, '#905b45');
    px(ctx, x - 1, y - 14, 4, 10, '#507846');
    px(ctx, x - 5, y - 12, 5, 4, '#648d44');
    px(ctx, x + 3, y - 11, 5, 4, '#83a056');
  }
  if (showRod) drawLooseRod(ctx, BASKET.x + 14, BASKET.y + 4);
  drawBasket(ctx, basketX(basketBounce), BASKET.y, 1.3);
}

function drawLooseRod(ctx, x, y) {
  // Bamboo shaft resting against the basket, with the reel above the handle.
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const dx = 13 * t + 6 * t * t, dy = -39 * t;
    px(ctx, x + dx, y + dy, i < 13 ? 3 : 2, 1, t < .26 ? '#574433' : '#775036');
    if (i > 12) px(ctx, x + dx + 1, y + dy, 1, 1, '#e1ba76');
  }
  px(ctx, x + 5, y - 10, 5, 5, '#533d29');
  px(ctx, x + 6, y - 9, 3, 3, '#c69551');
  px(ctx, x + 1, y - 5, 2, 4, '#a47652');
}

const quiltRidge = [
  [78, 209], [81, 201], [86, 196], [95, 195], [105, 198],
  [114, 198], [122, 196], [130, 197], [139, 201], [149, 204], [155, 207],
];

export function drawSleeper(ctx, time) {
  const breath = Math.sin(time * 1.8) > .52 ? 1 : 0;
  // Lift the actual quilt texture over the sleeper and blend it into the bed.
  // The pillow and the bottom edge of the quilt stay where they were painted.
  for (let i = 1; i < quiltRidge.length; i++) {
    const [left, high] = quiltRidge[i - 1];
    const [right, low] = quiltRidge[i];
    for (let x = left; x < right; x++) {
      const t = (x - left) / (right - left);
      const rise = x > 84 && x < 105 ? breath : 0;
      const y = Math.round(high + (low - high) * t) - rise;
      ctx.drawImage(assets.room, Math.max(82, x), 208, 1, 21, x, y, 1, 229 - y);
      px(ctx, x, y - 1, 1, 1, '#4b6455');
      px(ctx, x, y, 1, 1, '#819385');
    }
  }

  // A folded cuff and hand rest on the edge of the quilt.
  px(ctx, 71, 204, 12, 7, '#aa795a');
  px(ctx, 75, 204, 9, 6, '#dbc19b');
  px(ctx, 81, 207, 7, 5, '#a97758');
  px(ctx, 81, 207, 5, 3, '#edba8a');
  px(ctx, 80, 207, 1, 4, '#a99175');

  // The cheek stays anchored to the pillow while the quilt rises with each breath.
  ctx.save();
  ctx.translate(70, 202);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(assets.poses, 72, 102, 48, 44, -14, -18, 27, 25);
  px(ctx, 6, -3, 4, 4, '#eab385');
  px(ctx, 6, 0, 3, 1, '#674638');
  ctx.restore();
}

export function drawBobber(ctx, x, y, sink, airborne = false, hue = 0, scale = 1) {
  ctx.save();
  if (!airborne && sink > 1) ctx.globalAlpha *= Math.max(.19, 1 - sink * .09 / scale);
  ctx.translate(Math.round(x), Math.round(y + sink));
  ctx.scale(scale, scale);
  sprite(ctx, assets.sprites, 7, 6, 10, -3, -7);
  if (hue) {
    const color = { blue: '#65a6bf', green: '#9dc77e', gold: '#f1bb53' }[hue];
    px(ctx, -2, -3, 4, 2, color);
    px(ctx, -1, -4, 2, 1, color);
  }
  ctx.restore();
}

export function drawCoin(ctx, x, y, phase, radius, warm = false) {
  const size = radius * 2;
  const w = Math.max(3, Math.round(size * (.64 + .36 * Math.abs(Math.cos(phase)))));
  sprite(ctx, assets.sprites, 6, 12, 12, x - w / 2, y - radius, w, size);
  if (w >= 6) {
    px(ctx, x - 1, y - radius + 1, 2, 1, warm ? '#ffe4a0' : '#fff3c4');
    if (warm) px(ctx, x - Math.round(w / 4), y + 2, 2, 1, '#e19335');
  }
}

export function drawLantern(ctx, x, y) {
  sprite(ctx, assets.sprites, 8, 8, 13, x - 4, y - 13);
}

export function drawPlate(ctx, x, y, w, h, { fill = PAL.cream, tail, shadow = true } = {}) {
  const bx = Math.round(x), by = Math.round(y);
  if (shadow) px(ctx, bx + 2, by + 3, w, h, 'rgba(22,28,26,.36)');
  px(ctx, bx, by + 2, w, h - 4, PAL.ink);
  px(ctx, bx + 2, by, w - 4, h, PAL.ink);
  px(ctx, bx + 2, by + 2, w - 4, h - 4, fill);
  px(ctx, bx + 3, by + 2, w - 6, 1, '#fff8e4');
  if (tail === 'down') {
    px(ctx, bx + w / 2 - 3, by + h, 6, 1, PAL.ink);
    px(ctx, bx + w / 2 - 2, by + h + 1, 4, 1, PAL.ink);
    px(ctx, bx + w / 2 - 1, by + h + 2, 2, 1, PAL.ink);
  }
}

export function drawKeyCap(ctx, x, y) {
  px(ctx, x, y, 10, 10, '#8e7e60');
  px(ctx, x + 1, y + 1, 8, 7, '#fff8e4');
  px(ctx, x + 3, y + 2, 1, 5, PAL.ink);
  px(ctx, x + 3, y + 2, 4, 1, PAL.ink);
  px(ctx, x + 3, y + 4, 3, 1, PAL.ink);
  px(ctx, x + 3, y + 6, 4, 1, PAL.ink);
}
