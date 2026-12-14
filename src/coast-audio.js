const eighth = .44;
const lookahead = .18;

// Original eight-bar fingerpicking pattern in D, with open strings and a few rests.
const melody = [
  [[50, 66], [57], [64], [69], [62], [66], [64], []],
  [[47, 62], [54], [66], [], [59, 69], [62], [66], [64]],
  [[43, 62], [55], [59], [67], [57, 66], [], [62], [59]],
  [[45, 64], [52], [62], [], [57, 69], [64], [61], []],
  [[50, 66], [57], [64], [71], [62, 69], [66], [64], []],
  [[47, 62], [54], [66], [69], [59], [66], [62], []],
  [[43, 67], [55], [59], [66], [57, 64], [59], [62], []],
  [[45, 64], [52], [61], [62], [57, 66], [64], [], []],
].flat();

export function coastMix(scene, shoreDistance, duck, volume) {
  const closeness = Math.max(0, Math.min(1, 1 - shoreDistance / 330));
  const near = closeness * closeness * (3 - 2 * closeness);
  const surf = scene === 'room' ? .0035 : scene === 'title' ? .011 : .007 + near * .013;
  const brightness = scene === 'room' ? 350 : scene === 'title' ? 980 : 590 + near * 1170;
  const music = scene === 'title' ? .91 : scene === 'room' ? .40 : .51;
  return { surf: surf * volume.surf * (duck ? .65 : 1), brightness, title: scene === 'title',
    music: music * volume.guitar * (duck ? .37 : 1) };
}

export class CoastAudio {
  constructor(context, destination) {
    this.ctx = context;
    this.destination = destination;
    this.notes = new Map();
    this.step = 0;
    this.lastMix = -Infinity;
  }

  setRecording(buffer) {
    // The captured track is quiet at the source. Bring up its peak with headroom
    // left for fishing cues, and retain the original audio file unchanged.
    let peak = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    }
    this.recording = buffer;
    this.recordingGain = Math.min(5, .68 / Math.max(.001, peak));
  }

  start() {
    const { ctx } = this;
    this.startTime = ctx.currentTime;
    this.surf = ctx.createGain();
    this.titleMusic = ctx.createGain();
    this.gameMusic = ctx.createGain();
    this.surf.gain.value = this.titleMusic.gain.value = this.gameMusic.gain.value = 0;
    this.titleMusic.connect(this.destination);

    const water = ctx.createBufferSource();
    water.buffer = rollingNoise(ctx);
    water.loop = true;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 65;
    this.breaker = ctx.createBiquadFilter();
    this.breaker.type = 'lowpass';
    this.breaker.Q.value = .3;
    this.breaker.frequency.value = 980;
    this.foam = ctx.createBiquadFilter();
    this.foam.type = 'bandpass';
    this.foam.frequency.value = 1420;
    this.foam.Q.value = .65;
    this.foamAmount = ctx.createGain();
    this.foamAmount.gain.value = .02;
    water.connect(high).connect(this.breaker).connect(this.surf);
    water.connect(this.foam).connect(this.foamAmount).connect(this.surf);
    this.surf.connect(this.destination);

    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 2100;
    body.Q.value = .25;
    body.connect(this.gameMusic).connect(this.destination);
    this.nylonFilter = body;
    water.start();
  }

  update(mix) {
    const { ctx } = this;
    if (this.startTime === undefined) this.start();
    const now = ctx.currentTime;
    const synth = !mix.title || this.useSynth;
    const mode = mix.title ? (synth ? 'title-synth' : 'title-recording') : 'game';
    const modeChanged = this.mode !== mode;
    if (modeChanged) {
      this.mode = mode;
      this.firstNote = now;
      this.step = 0;
      if (!mix.title && this.recordingSource) {
        this.recordingSource.stop(now);
        this.recordingSource = null;
      }
    }
    if (modeChanged || now - this.lastMix >= .037) {
      this.lastMix = now;
      const t = now - this.startTime;
      const mainSwell = .5 + .5 * Math.sin(t * (2 * Math.PI / 7.7) - 1.0);
      const smallerSwell = .5 + .5 * Math.sin(t * (2 * Math.PI / 4.9) + 1.2);
      this.surf.gain.setTargetAtTime(mix.surf * (.32 + .52 * mainSwell ** 2 + .16 * smallerSwell), now, .11);
      this.breaker.frequency.setTargetAtTime(mix.brightness * (.72 + .28 * mainSwell), now, .18);
      this.foamAmount.gain.setTargetAtTime((mix.brightness / 2000) * (.024 + .077 * mainSwell ** 3), now, .19);
      this.titleMusic.gain.setTargetAtTime(synth ? 0 : mix.music, now, .075);
      this.gameMusic.gain.setTargetAtTime(synth ? mix.music : 0, now, .075);
    }

    if (!synth) {
      if (this.recording && !this.recordingSource) {
        const source = ctx.createBufferSource();
        source.buffer = this.recording;
        source.loop = true;
        const trim = ctx.createGain();
        trim.gain.value = this.recordingGain;
        source.connect(trim).connect(this.titleMusic);
        source.start(now + .004);
        this.recordingSource = source;
      }
      return;
    }

    // If a background tab skips frames, continue on the original beat.
    const earliest = Math.max(0, Math.ceil((now - this.firstNote - .025) / eighth));
    this.step = Math.max(this.step, earliest);
    while (this.firstNote + this.step * eighth < now + lookahead) {
      const index = this.step % melody.length;
      const group = melody[index];
      const time = Math.max(now + .004, this.firstNote + this.step * eighth);
      for (const [voice, note] of group.entries()) {
        this.pluck(note, time + .025 * voice, index % 8 === 0 ? .27 : .19);
      }
      this.step++;
    }
  }

  pluck(note, at, volume) {
    const { ctx } = this;
    if (!this.notes.has(note)) this.notes.set(note, nylonString(ctx, note));
    const source = ctx.createBufferSource();
    source.buffer = this.notes.get(note);
    const dynamics = ctx.createGain();
    dynamics.gain.value = volume;
    source.connect(dynamics).connect(this.nylonFilter);
    source.start(at);
  }
}

function rollingNoise(ctx) {
  const size = ctx.sampleRate * 6;
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 16448133;
  let previous = 0;
  let longNoise = 0;
  for (let i = 0; i < size; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 0x80000000 - 1;
    previous = .77 * previous + .23 * white;
    longNoise = .993 * longNoise + .007 * white;
    const edge = Math.min(1, i / 180, (size - 1 - i) / 180);
    samples[i] = (.72 * white + .70 * previous + 1.4 * longNoise) * edge;
  }
  return buffer;
}

function nylonString(ctx, midi) {
  const rate = ctx.sampleRate;
  const duration = midi < 56 ? 2.15 : 1.7;
  const buffer = ctx.createBuffer(1, Math.round(rate * duration), rate);
  const sound = buffer.getChannelData(0);
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const tau = 2 * Math.PI;
  const partials = [1, .53, .25, .16, .08, .045];
  // Each partial loses energy at its own rate, like a plucked nylon string.
  for (let i = 0; i < sound.length; i++) {
    const t = i / rate;
    let chord = 0;
    for (let partial = 0; partial < partials.length; partial++) {
      const n = partial + 1;
      const decay = Math.exp(-t * (2.35 + n * .63));
      chord += partials[partial] * decay * Math.sin(tau * hz * n * (1 + n * n * .00012) * t);
    }
    const contact = .046 * Math.exp(-t * 95) * Math.sin(tau * 1460 * t);
    const gain = Math.min(1, t / .006, (duration - t) / .12);
    sound[i] = gain * (.43 * chord + contact);
  }
  return buffer;
}
