// All sound is made on the fly: engine, wind, tyres, chimes. Nothing to download.
import { clamp, lerp } from './util.js';
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { navigator.audioSession && (navigator.audioSession.type = 'ambient'); } catch { }
    const c = this.c = new C(), out = this.out = c.createGain(); out.gain.value = this.on ? .8 : 0; const cp = c.createDynamicsCompressor(); out.connect(cp).connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const nz = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; };
    this.wind = nz('bandpass', 500, .4); this.road = nz('lowpass', 180, .5); this.tyre = nz('bandpass', 1500, 5); this.whoosh = nz('bandpass', 900, .7);
    // engine: a waveform shaped like uneven firing pulses, doubled and pushed through a soft clip
    const n = 24, re = new Float32Array(n), im = new Float32Array(n), A = [0, .5, .32, .9, .38, .3, .75, .2, .22, .5, .14, .12, .3, .1, .08, .2, .06, .05, .12, .04, .04, .07, .03, .02]; for (let i = 1; i < n; i++) { im[i] = A[i] * Math.cos(i * 1.7); re[i] = A[i] * Math.sin(i * 1.7); }
    const w = c.createPeriodicWave(re, im), mix = c.createGain(), sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.4); sh.curve = cv; this.osc = [1, 1.006, .5].map((r, i) => { const o = c.createOscillator(); o.setPeriodicWave(w); const g = c.createGain(); g.gain.value = [.3, .24, .2][i]; o.connect(g).connect(mix); o.start(); return { o, r }; });
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = .8; this.eg = c.createGain(); this.eg.gain.value = 0; mix.connect(sh).connect(this.lp).connect(this.eg).connect(out); this.gear = 1; this.rpm = 900;
  }
  update(v, gas, slip, boost, dt, play) {
    if (!this.c) return; const t = this.c.currentTime, k = .05, G = [0, 17, 28, 40, 52, 66, 90]; let g = this.gear; if (v > G[g] && g < 6) g++; else if (g > 1 && v < G[g - 1] * .86) g--; if (g !== this.gear) { this.gear = g; this.cut = .11; } this.cut = Math.max(0, (this.cut || 0) - dt);
    const tgt = 1500 + 6200 * clamp(v / G[g]) ** 1.1; this.rpm = lerp(this.rpm, play ? tgt : 1100 + gas * 3500, 1 - Math.exp(-dt * 12)); const f = this.rpm / 60 * 1.5; for (const { o, r } of this.osc) o.frequency.setTargetAtTime(f * r, t, .015);
    this.lp.frequency.setTargetAtTime(500 + this.rpm * (.25 + gas * .5) + boost * 1200, t, k); this.eg.gain.setTargetAtTime(this.quiet ? 0 : (.05 + .10 * gas) * (this.cut > 0 ? .3 : 1), t, .03);
    const q = this.quiet ? 0 : 1; this.wind.g.gain.setTargetAtTime(q * .20 * (v / 80) ** 2, t, .1); this.wind.b.frequency.setTargetAtTime(300 + v * 11, t, .1); this.road.g.gain.setTargetAtTime(q * .3 * clamp(v / 60), t, .1); this.tyre.g.gain.setTargetAtTime(q * .15 * clamp(slip), t, .05); this.tyre.b.frequency.setTargetAtTime(1050 + 500 * slip, t, .1); this.whoosh.g.gain.setTargetAtTime(q * .2 * boost, t, .08);
  }
  note(f, len = .25, vol = .2, when = 0, type = 'sine') { if (!this.c) return; const t = this.c.currentTime + when, o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + .05); }
  thud() { this.note(70, .22, .5, 0, 'triangle'); this.note(180, .07, .2, 0, 'square'); }
  toggle(v) { this.on = v; if (this.c) this.out.gain.setTargetAtTime(v ? .8 : 0, this.c.currentTime, .05); }
}
