import { drawCoastalSprite, drawNotebookCover, drawNotebookPages, px } from './art.js';

export const LETTERS = [
  ['海风寄来的第一封信', ['夜里风大，记得关好门窗']],
  ['码头的橘子', ['今天我帮码头的人捡了一筐橘子，他为了感谢送了我几个，不过还是青的，等我带你回家差不多就熟了！']],
  ['一个熟悉的背影', ['我今天看到有个人的背影好像你，我我我，我的小心脏呀...']],
  ['船尾的灯', ['我今天终于让船上的旧灯亮起来了！！！']],
  ['下次见', ['嘿嘿，下次再见到就不是漂流瓶了哟！']],
];
export const NOTE = ['我先回港口啦。', '岛边的鱼，你慢慢认。', '鱼志写满后，带上那本手记。', '我来接你。'];
export const STICKERS = ['小船', '粉扇贝', '海星', '漂流瓶', '紫尾鱼', '船灯'];
const duration = { zoom: .28, cover: .51, turn: .45, paste: .66, close: .51, return: .28 };
const smooth = t => t * t * (3 - 2 * t);
const spine = 240, top = 21, pageW = 173, pageH = 218;

export function wrapText(c, source, width) {
  const rows = [];
  let line = '';
  for (const character of source) {
    if (line && c.measureText(line + character).width > width) {
      if (/^[，。！？、；：！…)]$/.test(character) && line.length > 1) {
        rows.push(line.slice(0, -1));
        line = line.slice(-1);
      } else {
        rows.push(line);
        line = '';
      }
    }
    line += character;
  }
  if (line) rows.push(line);
  return rows;
}

export class Notebook {
  constructor(story) { this.story = story; }

  get game() { return this.story.game; }
  get progress() { return this.story.progress; }
  get archived() { return this.progress.letters.flatMap((state, id) => state === 4 ? [id] : []); }
  get lastPage() { return Math.ceil((this.archived.length + (this.archive >= 0 ? 1 : 0)) / 2); }

  open(archive = -1) {
    this.page = 0;
    this.archive = archive;
    this.activeSide = 1;
    this.pick = false;
    this.setPhase('zoom');
  }

  setPhase(phase) {
    this.phase = phase;
    this.age = 0;
  }

  turn(step) {
    if (this.phase !== 'read') return;
    const destination = this.page + step;
    if (destination < 0 || destination > this.lastPage) return;
    this.next = destination;
    this.setPhase('turn');
    this.game.sound.paper();
  }

  pageIndex(spread, side) { return spread === 0 ? side - 1 : spread*2 - 1 + side; }

  archiveNext() {
    if (this.archive < 0) return;
    if (this.page < this.lastPage) this.turn(1);
    else {
      this.setPhase('paste');
      this.game.sound.paper();
    }
  }

  close(pick = false) {
    if (this.phase !== 'read') return;
    this.pick = pick;
    this.setPhase('close');
    this.game.sound.paper();
  }

  update(dt) {
    if (this.phase === 'read') return;
    this.age += dt;
    if (this.age < duration[this.phase]) return;
    switch (this.phase) {
      case 'zoom':
        this.setPhase('cover');
        this.game.sound.paper();
        break;
      case 'cover':
        this.setPhase('read');
        this.archiveNext();
        break;
      case 'turn':
        this.page = this.next;
        this.activeSide = this.archived[this.pageIndex(this.page, 1) - 1] === undefined ? 0 : 1;
        this.setPhase('read');
        this.archiveNext();
        break;
      case 'paste':
        this.progress.letters[this.archive] = 4;
        this.archive = -1;
        this.activeSide = this.archived.length % 2 ? 0 : 1;
        this.setPhase('read');
        this.game.save();
        break;
      case 'close':
        this.setPhase('return');
        break;
      case 'return':
        this.game.panelName = null;
        this.setPhase('read');
        if (this.pick) {
          this.progress.book = true;
          this.game.say('带上手记了 · 出门看看', 3.2);
          this.game.save();
        }
        break;
    }
  }

  draw(ui) {
    const c = ui.ctx;
    const phase = this.phase;
    const time = phase === 'read' ? 1 : smooth(Math.min(1, this.age / duration[phase]));
    if (phase === 'zoom' || phase === 'return') {
      const amount = phase === 'zoom' ? time : 1 - time;
      const table = this.game.screen(347, 197);
      const w = 19 + (pageW - 19) * amount, h = 14 + (pageH - 14) * amount;
      drawNotebookCover(c, table.x + (spine - table.x) * amount, table.y + (top - table.y) * amount, w, h);
      return;
    }
    const cover = phase === 'cover' ? time : phase === 'close' ? 1 - time : null;
    if (cover !== null && cover < .45) this.drawPage(c, 1, this.pageIndex(this.page, 1));
    else {
      drawNotebookPages(c, spine-pageW, top, pageW*2, pageH);
      if (phase === 'turn') {
        const forward = this.next > this.page;
        this.drawText(c, 0, this.pageIndex(forward ? this.page : this.next, 0));
        this.drawText(c, 1, this.pageIndex(forward ? this.next : this.page, 1));
        this.turningSheet(c, time, forward);
      } else {
        const pasteSide = this.archived.length % 2;
        for (let side=0;side<2;side++) {
          this.drawText(c, side, this.pageIndex(this.page, side), phase === 'paste' && side === pasteSide ? time : null);
        }
      }
    }
    if (cover !== null) {
      c.save();
      c.translate(spine, top);
      const width = Math.cos(cover * Math.PI);
      c.scale(Math.abs(width) || .002, 1);
      drawNotebookCover(c, width > 0 ? 0 : -pageW, 0, pageW, pageH);
      c.restore();
    }
    if (phase !== 'read') return;
    if (this.page > 0) ui.button('‹', 25, 115, 29, 25, () => this.turn(-1), { size: 16 });
    if (this.page < this.lastPage) ui.button('›', 425, 115, 29, 25, () => this.turn(1), { size: 16 });
    ui.button('合上', 376, 12, 45, 19, () => this.close(), { size: 9 });
    if (this.story.complete && !this.progress.book && !this.progress.finished) {
      ui.button('带上手记', 352, 246, 83, 20, () => this.close(true), { size: 9 });
    }
    for (let side=0;side<2;side++) {
      if (this.archived[this.pageIndex(this.page,side)-1] !== undefined) {
        ui.target(spine+(side-1)*pageW + 30,63,112,127,()=>{ this.activeSide=side; });
      }
    }
    const id = this.archived[this.pageIndex(this.page,this.activeSide)-1];
    if (id !== undefined) for (const [index, sticker] of this.progress.owned.entries()) {
      const x = 82 + index * 26;
      drawCoastalSprite(c, 8 + sticker, x, 265, .39);
      ui.target(x-11, 241, 22, 26, () => {
        const pageStickers = this.progress.pageStickers;
        pageStickers[id] = pageStickers[id] === sticker ? null : sticker;
        this.game.sound.paper();
        this.game.save();
      });
    }
  }

  drawPage(c, side, index) {
    drawNotebookPages(c, spine + (side - 1)*pageW, top, pageW, pageH, side);
    this.drawText(c, side, index);
  }

  drawText(c, side, index, paste = null) {
    if (index < 0) return;
    const id = paste !== null ? this.archive : this.archived[index - 1];
    const record = index === 0 ? ['床头的纸条', NOTE] : LETTERS[id];
    if (!record) return;
    const x = spine + (side - 1)*pageW + 39;
    c.save();
    if (paste !== null) {
      c.translate((1-paste) * 14, (paste-1) * 14);
      c.globalAlpha *= paste;
      px(c, x-6, 65, 112, 101, '#fff0d5');
      px(c, x-8, 62, 15, 5, '#dbb580');
      px(c, x+97, 62, 15, 5, '#dbb580');
    }
    c.textBaseline = 'middle';
    c.fillStyle = '#614631';
    c.font = '700 10px "Microsoft YaHei UI", sans-serif';
    const title = wrapText(c,record[0],104);
    for (const [row,line] of title.entries()) c.fillText(line,x,79+row*12);
    c.font = '600 8px "Microsoft YaHei UI", sans-serif';
    const lines = record[1].flatMap(line => wrapText(c,line,104));
    for (const [row,line] of lines.entries()) c.fillText(line,x,99+(title.length-1)*12+row*13);
    const sticker = this.progress.pageStickers[id];
    if (sticker != null) drawCoastalSprite(c, 8 + sticker, x + 78, 181, .48);
    c.restore();
  }

  turningSheet(c, time, forward) {
    const width = Math.cos(time * Math.PI) * (forward ? 1 : -1);
    const side = width > 0 ? 1 : 0;
    c.save();
    c.translate(spine, 0);
    c.scale(Math.max(.004, Math.abs(width)), 1);
    c.transform(1, (forward ? -1 : 1) * Math.sin(time*Math.PI) * .16, 0, 1, 0, 0);
    c.translate(-spine, 0);
    this.drawPage(c, side, this.pageIndex(time < .5 ? this.page : this.next, side));
    px(c, spine + (side-1)*pageW, top, pageW, pageH, 'rgba(83,49,28,' + (1-Math.abs(width))*.25 + ')');
    c.restore();
  }
}
