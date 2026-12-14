export const W = 480, H = 270;
export const JOURNAL_PAGE_SIZE = 4;

export const PAL = {
  ink: '#293d3b', cream: '#f7eed5', gold: '#edbd64',
  goldD: '#9d6a35', goldL: '#fff3c4', red: '#c9584c',
};

export const PERIODS = [{ name: '清晨' }, { name: '黄昏' }, { name: '夜晚' }];

export const FISH = [
  ['小银鱼', 18, 30], ['金尾鲫', 24, 24], ['苔纹鱼', 27, 21], ['竹针鱼', 30, 18],
  ['橙斑鲷', 36, 16], ['蓝背沙丁', 42, 13], ['沙纹比目鱼', 54, 9], ['圆刺河豚', 75, 6],
  ['赤鳍鲷', 54, 21], ['浪纹鱼', 63, 18], ['金斑鲈', 72, 15], ['紫燕尾', 84, 13],
  ['焰尾鱼', 102, 10], ['夜线鱼', 132, 7],
  ['霜翼鱼', 108, 16], ['赤金鳞', 126, 14], ['翡翠菱鱼', 144, 12], ['紫星斑', 168, 9], ['红绸鱼', 210, 7],
  ['灯笼鱼', 180, 34], ['熔岩石鱼', 225, 28], ['霓带鱼', 285, 23], ['星幕鱼', 375, 16], ['月纹银鱼', 1000, 5],
].map(([name, price, weight], id) => {
  const level = id < 8 ? 1 : id < 14 ? 3 : id < 19 ? 5 : 8;
  const period = id === 12 ? 1 : id === 13 ? 2 : null;
  const zone = [0,0,1,0,2,1,0,2,1,0,2,0,1,2,0,1,1,2,2,2,1,1,0,2][id];
  return { id, name, price, weight, level, period, zone, rarity: price >= 180 ? 3 : price >= 54 ? 2 : 1 };
});

export const RODS = [
  { title: '竹竿', part: '竹竿与红白浮漂', grip: '#a07b50', reel: '#ad8762', tip: '#a8865e' },
  { title: '蓝缠竿', part: '握柄缠上蓝布', grip: '#467f99', reel: '#ad8762', tip: '#a8865e' },
  { title: '双叉竿', part: '两组鱼线，一次钓两条', grip: '#467f99', reel: '#d99c4f', tip: '#a8865e' },
  { title: '银尖双叉竿', part: '两根竿尖换上亮银色', grip: '#467f99', reel: '#d99c4f', tip: '#e1e4dc' },
  { title: '三叉竿', part: '三组鱼线，一次钓三条', grip: '#467f99', reel: '#d99c4f', tip: '#e1e4dc' },
  { title: '铜箍三叉竿', part: '分叉处加装黄铜箍', grip: '#3e7694', reel: '#e7aa55', tip: '#e1e4dc' },
  { title: '青纹三叉竿', part: '青色竿纹，缩短咬钩等待', grip: '#37778b', reel: '#e7aa55', tip: '#bbd9cc' },
  { title: '探潮三叉竿', part: '延长远投竿尖，解锁 5 种鱼', grip: '#37778b', reel: '#e1aa63', tip: '#9adeca' },
  { title: '绿金三叉竿', part: '提高未收集鱼的出现机会', grip: '#507e5d', reel: '#edde87', tip: '#a7ecd4' },
  { title: '金漂三叉竿', part: '金色远投浮漂，更容易遇到新鱼', grip: '#507e5d', reel: '#edde87', tip: '#ffe1a0' },
];
export const ROD_COSTS = [150, 350, 650, 1200, 2200, 3300, 4800, 7000, 10000];
export const rodLines = level => level >= 5 ? 3 : level >= 3 ? 2 : 1;

export function rollFish(level, line, random, { period = 0, counts = [], repeats = 0, lucky = false, drawn = [], zone = null } = {}) {
  const isFar = level >= 8 && line === 2;
  const pool = FISH.filter(fish => (isFar ? fish.level === 8 : fish.level <= level && fish.level < 8)
    && (fish.period === null || fish.period === period));
  const missing = pool.filter(fish => !counts[fish.id] && !drawn.includes(fish));
  if (repeats >= 15 && missing.length) return missing[Math.floor(random() * missing.length)];
  const boost = (1 + Math.min(14, repeats) * .1 + Math.max(0, level - 8) * .35) * (lucky ? 1.5 : 1);
  const weights = pool.map(fish => fish.weight * (missing.includes(fish) ? boost : 1)
    * (fish.zone === zone ? 2.35 : 1));
  let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return pool.find((_, index) => (draw -= weights[index]) < 0) || pool[0];
}
