'use client';
// Ambient soundscapes generated live with the Web Audio API: no audio files to host or license.

export const SOUNDS = [
  { id: 'rain', name: 'Soft rain', desc: 'Gentle, steady rainfall' },
  { id: 'ocean', name: 'Ocean waves', desc: 'Slow swells on the shore' },
  { id: 'wind', name: 'Forest wind', desc: 'Breeze through the trees' },
  { id: 'bowls', name: 'Singing bowls', desc: 'Warm drone with soft chimes' },
  { id: 'alpha', name: 'Alpha waves', desc: '10 Hz binaural focus · headphones' },
  { id: 'theta', name: 'Theta waves', desc: '6 Hz binaural calm · headphones' },
  { id: 'brown', name: 'Deep focus', desc: 'Low brown noise' },
  { id: 'silence', name: 'Silence', desc: 'Bells only' },
];

function noise(ctx, color) {
  const len = ctx.sampleRate * 6;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else if (color === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w * 0.5;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

function lfo(ctx, freq, depth, target, nodes) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  nodes.push(o);
}

export class Ambience {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.layer = null;
    this.scheduled = [];
  }

  async resume() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setVolume(v) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }

  play(id) {
    this.stopLayer();
    if (id === 'silence') return;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    const nodes = [];
    const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
    const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

    if (id === 'rain') {
      const n = noise(ctx, 'pink'); nodes.push(n);
      chain(n, filt('highpass', 500), filt('lowpass', 6500), out);
      const n2 = noise(ctx, 'white'); nodes.push(n2);
      const g2 = ctx.createGain(); g2.gain.value = 0.05;
      chain(n2, filt('bandpass', 3500, 0.4), g2, out);
      n.start(); n2.start();
    } else if (id === 'ocean') {
      const n = noise(ctx, 'brown'); nodes.push(n);
      const lp = filt('lowpass', 700);
      const swell = ctx.createGain(); swell.gain.value = 0.55;
      chain(n, lp, swell, out);
      lfo(ctx, 0.075, 0.45, swell.gain, nodes);
      lfo(ctx, 0.075, 450, lp.frequency, nodes);
      n.start();
    } else if (id === 'wind') {
      const n = noise(ctx, 'pink'); nodes.push(n);
      const bp = filt('bandpass', 500, 0.6);
      const g = ctx.createGain(); g.gain.value = 0.8;
      chain(n, bp, g, out);
      lfo(ctx, 0.05, 280, bp.frequency, nodes);
      lfo(ctx, 0.11, 0.35, g.gain, nodes);
      n.start();
    } else if (id === 'brown') {
      const n = noise(ctx, 'brown'); nodes.push(n);
      chain(n, filt('lowpass', 450), out);
      n.start();
    } else if (id === 'bowls') {
      [[110, 0.16], [110.6, 0.12], [165, 0.07], [220, 0.05], [329.6, 0.025]].forEach(([f, a], i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = a;
        lfo(ctx, 0.07 + i * 0.03, a * 0.5, g.gain, nodes);
        o.connect(g).connect(out); o.start(); nodes.push(o);
      });
      this.chimeTimer = setInterval(() => this.bell({ freq: [196, 247, 294, 330][Math.floor(Math.random() * 4)], gain: 0.18, dest: out }), 14000);
    } else if (id === 'alpha' || id === 'theta') {
      const base = id === 'alpha' ? 200 : 150, beat = id === 'alpha' ? 10 : 6;
      const merger = ctx.createChannelMerger(2);
      [base, base + beat].forEach((f, ch) => {
        const o = ctx.createOscillator(); o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = 0.22;
        o.connect(g).connect(merger, 0, ch); o.start(); nodes.push(o);
      });
      merger.connect(out);
      const n = noise(ctx, 'brown'); nodes.push(n);
      const ng = ctx.createGain(); ng.gain.value = 0.35;
      chain(n, filt('lowpass', 400), ng, out);
      n.start();
    }
    out.gain.setTargetAtTime(1, ctx.currentTime, 1.2); // fade in
    this.layer = { out, nodes };
  }

  stopLayer() {
    clearInterval(this.chimeTimer);
    const l = this.layer;
    if (!l) return;
    this.layer = null;
    const t = this.ctx.currentTime;
    l.out.gain.cancelScheduledValues(t);
    l.out.gain.setTargetAtTime(0, t, 0.6); // fade out
    setTimeout(() => {
      l.nodes.forEach((n) => { try { n.stop(); } catch {} });
      l.out.disconnect();
    }, 3000);
  }

  // Singing-bowl style bell. `at` is an AudioContext time, so it rings even if the tab is in the background.
  bell({ at = this.ctx.currentTime, freq = 262, gain = 0.5, dest = this.master } = {}) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = gain;
    out.connect(dest);
    const made = [];
    [[1, 1, 7], [2.76, 0.45, 4], [5.4, 0.22, 2.5], [8.93, 0.1, 1.5]].forEach(([ratio, amp, dur]) => {
      const o = ctx.createOscillator();
      o.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(amp, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + dur + 0.1);
      made.push(o);
    });
    return made;
  }

  scheduleBell(secondsFromNow) {
    this.cancelScheduled();
    const at = this.ctx.currentTime + secondsFromNow;
    this.scheduled = [...this.bell({ at }), ...this.bell({ at: at + 2.2, freq: 262 })];
  }

  cancelScheduled() {
    this.scheduled.forEach((o) => { try { o.stop(); } catch {} });
    this.scheduled = [];
  }

  close() {
    this.stopLayer();
    this.cancelScheduled();
    setTimeout(() => this.ctx.close().catch(() => {}), 3200);
  }
}
