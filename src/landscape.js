import { W } from './data.js';

export const VIEW_W = 640, VIEW_H = 360;
export const UI_SCALE = VIEW_W / W;
export const ISLAND_X = -473, ISLAND_Y = -120;
export const ISLAND_W = 1672, ISLAND_H = 941;
export const DOOR = { x: 356, y: 394 };
export const BEACH = { x: 448, y: 525 };
export const BASKET = { x: 633, y: 437 };
export const COVE = { x: 650, y: 451 };
export const MEETING = { x: 414, y: 389 };
export const COVE_PATH = [[414,389],[451,434],[493,432],[545,399],[579,407],[616,442],[650,451]];
export const FISHING_SPOTS = [
  { name: '浅滩', x: BEACH.x, y: BEACH.y, dx: .18, dy: .98, water: [473,601] },
  { name: '礁石边', x: 105, y: 416, dx: -.85, dy: .52, water: [38,461] },
  { name: '深水岸', x: 675, y: 424, dx: .99, dy: .12, water: [789,439] },
];
export const ROOM_W = 543, ROOM_H = 309;
export const ROOM_FLOOR = 273;
export const BED = { x: 101, y: ROOM_FLOOR };

const shoreline = [
  [58,300], [81,271], [106,250], [151,210], [190,184], [228,169],
  [276,158], [328,146], [372,141], [401,151], [426,172], [461,185],
  [498,190], [524,197], [553,221], [571,241], [580,254], [612,263],
  [636,280], [638,298], [633,316], [644,330], [682,348], [708,370],
  [719,394], [712,414], [692,434], [677,454], [668,477], [647,490],
  [610,492], [581,505], [545,523], [515,537], [476,543], [437,532],
  [406,522], [362,516], [330,529], [305,528], [269,509], [241,504],
  [206,482], [163,474], [147,466], [133,449], [112,435], [91,425],
  [85,411], [91,394], [80,376], [62,356], [50,333],
];

export function fishingSpotAt(player) {
  return FISHING_SPOTS.find(spot => Math.hypot(player.x - spot.x, player.y - spot.y) <= 47);
}

export function waterZone(x, y) {
  let index = 0;
  for (let i = 1; i < FISHING_SPOTS.length; i++) {
    const [a, b] = FISHING_SPOTS[i].water;
    const [c, d] = FISHING_SPOTS[index].water;
    if (Math.hypot(x-a,y-b) < Math.hypot(x-c,y-d)) index = i;
  }
  return index;
}

function shoreTrace(ctx, polygon) {
  ctx.moveTo(...polygon[0]);
  for (let i = 1; i < polygon.length; i++) ctx.lineTo(...polygon[i]);
  ctx.closePath();
}

const obstacles = [
  [[239,289], [272,217], [422,209], [467,289], [467,362], [382,368], [333,368], [241,362]],
  [[121,371], [152,361], [177,366], [193,390], [132,397]],
  [[223,192], [247,194], [241,231], [201,231]],
  [[121,250], [145,248], [141,288], [119,291]],
  [[492,210], [523,204], [543,231], [529,240], [488,232]],
  [[573,468], [600,453], [617,462], [620,478], [581,488], [550,481]],
];

// Cast shadows stay on the ground and behind the large scenery.
export function clipShadowGround(ctx) {
  ctx.beginPath();
  for (const polygon of [shoreline, ...obstacles]) shoreTrace(ctx, polygon);
  ctx.clip('evenodd');
}

export function isLand(x, y) { return contains(x, y, shoreline); }

function contains(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Feet are centred on the player's position. The sprite can overlap scenery.
export function canStand(x, y) {
  for (const dx of [-6, 6]) {
    for (const dy of [-4, 4]) {
      if (!contains(x + dx, y + dy, shoreline)
        || obstacles.some(shape => contains(x + dx, y + dy, shape))) return false;
    }
  }
  return true;
}

