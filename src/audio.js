// 游戏音频：合成环境与音效，播放从录屏提取的配乐音轨。
import { CoastAudio, coastMix } from './coast-audio.js';
import homeTrack from '../assets/home-bgm.m4a';

const settingsKey = 'shichao-sound-v2';
const defaultLevel = .8;
const masterLevel = .82;
const effectsBoost = 1.7;

function loadSettings() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(settingsKey)); } catch {}
  const level = (id, fallback) => Number.isFinite(stored?.[id]) ? Math.max(0, Math.min(1, stored[id])) : fallback;
  return { enabled: stored?.enabled !== false, guitar: level('guitar', defaultLevel),
    surf: level('surf', defaultLevel), effects: level('effects', defaultLevel) };
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.settings = loadSettings();
    this.muted = !this.settings.enabled;
    this.master = null;
  }
  wake() {
    if (this.muted) return;
    this.prepare();
    this.resume();
  }

  prepare() {
    if (this.ctx || this.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = masterLevel;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 10;
    limiter.ratio.value = 5;
    limiter.attack.value = .003;
    limiter.release.value = .13;
    this.master.connect(limiter).connect(this.ctx.destination);
    this.effects = this.ctx.createGain();
    this.effects.gain.value = this.settings.effects * effectsBoost;
    this.effects.connect(this.master);
    this.coast = new CoastAudio(this.ctx, this.master);
    const raw = atob(homeTrack.slice(homeTrack.indexOf(',') + 1));
    const data = Uint8Array.from(raw, char => char.charCodeAt(0));
    this.ctx.decodeAudioData(data.buffer).then(buffer => this.coast.setRecording(buffer))
      .catch(() => { this.coast.useSynth = true; });
    this.noise = (() => {
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    })();
  }

  resume() {
    if (this.muted || !this.ctx || this.ctx.state === 'running') return;
    this.ctx.resume().catch(() => {});
  }

  updateCoast(scene, distance, duck) {
    if (this.ctx?.state === 'running') this.coast.update(coastMix(scene, distance, duck, this.settings));
  }

  saveSettings() {
    try { localStorage.setItem(settingsKey, JSON.stringify(this.settings)); } catch {}
  }

  setLevel(id, value) {
    if (this.settings[id] === value) return;
    this.settings[id] = value;
    if (id === 'effects' && this.effects) this.effects.gain.setTargetAtTime(value * effectsBoost, this.ctx.currentTime, .03);
    this.saveSettings();
  }

  get ok() { return this.ctx && !this.muted && this.ctx.state === 'running'; }
  setEnabled(enabled) {
    this.muted = !enabled;
    this.settings.enabled = enabled;
    this.saveSettings();
    if (this.master) this.master.gain.setTargetAtTime(enabled ? masterLevel : 0, this.ctx.currentTime, .03);
    if (enabled) this.wake();
    else this.reel(false, 0);
  }

  toggle() {
    this.setEnabled(this.muted);
    return this.muted;
  }
  noiseBurst(dur, gain, freq, q = 1, type = 'lowpass', delay = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.effects);
    src.start(t); src.stop(t + dur + 0.02);
  }
  tone(freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.effects);
    o.start(t); o.stop(t + dur + 0.02);
  }
  floatSplash(power) {
    this.noiseBurst(.09, .12 + power * .06, 1700, .8, 'bandpass');
    this.tone(290 - power * 40, .14, .16 + power * .035, 'sine', 125);
    this.noiseBurst(.16, .075 + power * .05, 1150, .9, 'lowpass', .026);
    this.tone(465, .075, .047, 'sine', 710, .065);
  }
  cast() {
    this.noiseBurst(.16, .08, 2200, 1.4, 'bandpass');
    this.tone(230, .11, .018, 'sine', 510);
  }
  bite() {
    this.noiseBurst(.045, .032, 2340, 1.15, 'bandpass');
    this.tone(780, .105, .17, 'sine', 465);
    this.tone(1290, .057, .065, 'triangle', 760);
  }

  discover() {
    this.tone(523, .21, .075, 'sine', 589);
    this.tone(740, .34, .055, 'sine', null, .19);
    this.tone(880, .36, .033, 'triangle', null, .39);
    this.tone(1760, .13, .009, 'sine', null, .39);
  }

  basket() {
    this.tone(126, .12, .063, 'sine', 69);
    this.noiseBurst(.23, .057, 990, 1.4, 'bandpass');
  }

  card() { this.noiseBurst(.09, .029, 1560, .9, 'bandpass'); }
  paper() {
    this.noiseBurst(.13, .031, 1130, .86, 'bandpass');
    this.noiseBurst(.10, .014, 1900, .8, 'bandpass', .064);
  }
  tide() {
    this.noiseBurst(.9, .085, 690, .85);
    this.noiseBurst(1.25, .052, 405, .75, 'lowpass', .66);
  }
  homecoming() {
    this.tone(392, .38, .045, 'sine');
    this.tone(494, .38, .041, 'sine', null, .17);
    this.tone(587.33, .72, .033, 'sine', null, .36);
  }
  price() { this.tone(480, .083, .042, 'triangle'); }

  coinLaunch() {
    this.tone(1180, .09, .048, 'sine', 970);
    this.tone(1430, .11, .047, 'sine', 1310, .11);
  }

  hook() { this.tone(160, .13, .12, 'triangle', 420); this.noiseBurst(0.1, 0.09, 900); }
  tug() { this.noiseBurst(0.12, 0.07, 700, 0.8); }
  coin(i, last) {
    const pitch = 880 * 2 ** (Math.min(i, 7) / 12);
    if (last) {
      this.tone(pitch, .24, .091, 'sine');
      this.tone(pitch * 2, .15, .022, 'sine');
    } else {
      this.tone(pitch, .064, .029 * .94 ** i, 'sine');
    }
  }
  thump() { this.tone(98, .16, .048, 'sine', 47); }
  reel(on, tension) {
    if (!this.ok || !on) {
      if (this.reelSource) {
        this.reelSource.stop();
        this.reelSource = null;
      }
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.reelSource) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 6;
      const gain = this.ctx.createGain();
      gain.gain.value = .032;
      source.connect(filter).connect(gain).connect(this.effects);
      source.start();
      this.reelSource = source;
      this.reelFilter = filter;
    }
    this.reelFilter.frequency.setTargetAtTime(330 + tension * 860, now, .03);
  }
  snap() { this.noiseBurst(0.3, 0.12, 3000, 2, 'highpass'); this.tone(300, 0.2, 0.06, 'sawtooth', 80); }
  buy(milestone = false) {
    this.noiseBurst(.085, .11, 610, 3, 'bandpass');
    this.tone(594, .19, .053, 'triangle', null, .14);
    this.tone(milestone ? 997 : 794, .28, milestone ? .059 : .042, 'triangle', null, .29);
  }
  land() {
    this.noiseBurst(.095, .08, 1190, 3, 'bandpass');
    this.noiseBurst(.19, .065, 1850, .7, 'lowpass');
    this.tone(484, .125, .042, 'sine', 351, .13);
    this.tone(570, .115, .029, 'sine', 402, .23);
    this.tone(507, .10, .018, 'sine', 328, .35);
  }
  step(wood) {
    this.noiseBurst(wood ? .10 : .14, wood ? .052 : .041, wood ? 440 : 1380,
      wood ? 2 : .8, 'bandpass');
    if (wood) this.tone(162, .068, .028, 'sine', 97);
  }
  door() {
    this.tone(315, .064, .052, 'triangle', 222);
    this.noiseBurst(.24, .067, 510, 3.2, 'bandpass');
    this.tone(132, .23, .018, 'sine', 99, .061);
  }
  ui() { this.tone(660, 0.075, 0.047, 'sine'); }
}
