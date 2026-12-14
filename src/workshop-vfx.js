import sparks from '../assets/workshop-vfx/warm-sparks/sheet.json';
import splash from '../assets/workshop-vfx/boarding-splash/sheet.json';
import wake from '../assets/workshop-vfx/stern-wake/sheet.json';

const effects = { sparks, splash, wake };

export async function loadWorkshopFx() {
  await Promise.all(Object.entries(effects).map(async ([name, effect]) => {
    const folders = { sparks: 'warm-sparks', splash: 'boarding-splash', wake: 'stern-wake' };
    const image = new Image();
    image.src = './assets/workshop-vfx/' + folders[name] + '/sheet.png';
    await image.decode();
    effect.image = image;
  }));
}

export function drawWorkshopFx(ctx, name, age, x, y, sx, sy, opacity) {
  if (age < 0 || opacity <= 0) return;
  const { image, frames, meta } = effects[name];
  if (!image) return;
  let time = age * 1000;
  let frame;
  for (const entry of frames) {
    if (time < entry.duration) {
      frame = entry.frame;
      break;
    }
    time -= entry.duration;
  }
  if (!frame) return;
  const { anchor } = meta.gameWorkshop;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h,
    Math.round(x - anchor.x * sx), Math.round(y - anchor.y * sy),
    Math.round(frame.w * sx), Math.round(frame.h * sy));
  ctx.restore();
}
