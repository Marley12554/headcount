// Deaf mode, the other half: the music there is while you're chased or looked for has no place it comes from, so it isn't on the ring
// (ring.js). It's a soft warm glow in waves round the very edges of the screen, as strong as the music is at that moment and gone when it's
// gone. It's measured off the sound itself, not told: it can't know of a chase before the music does, or go on after it.
//
// Never more than three pulses in a second, whatever the drums do, and each is a swell in how far the waves reach, not a flash.
import { G } from './state.js';
import { ribbon, wave } from './ring.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const GLOW = [255, 150, 104], LOW = -46, HIGH = -8, GAP = 0.36; // (dB: the least of it you'd notice under everything else, and as much as there ever is. Seconds between pulses, at the least)

export class Edges {
  constructor() {
    const c = this.c = document.createElement('canvas'); c.id = 'soundEdges'; const hud = document.getElementById('hud'); hud.insertBefore(c, hud.firstChild); this.g = c.getContext('2d');
    this.v = 0; this.p = 0; this.lastP = -9; this.shown = false; this.boxT = -9; this.boxes = []; this.seed = 1; this.n = 0; this.t0 = 0;
  }
  remove() { this.c.remove(); const M = G.audio.mo; if (M && M.tap) { try { M.give.disconnect(M.tap); } catch { /* it wasn't joined */ } M.tap = null; } }
  // how loud the music is just now, 0..1
  level() {
    const A = G.audio, M = A.mo; if (!A.ok || !M || !M.give) return 0; if (!M.tap) { M.tap = A.ctx.createAnalyser(); M.tap.fftSize = 2048; M.give.connect(M.tap); this.buf = new Float32Array(2048); }
    if (A.ctx.state !== 'running') return 0; M.tap.getFloatTimeDomainData(this.buf || (this.buf = new Float32Array(2048))); let s = 0; for (let i = 0; i < 2048; i += 2) s += this.buf[i] * this.buf[i];
    this.db = 10 * Math.log10(s / 1024 + 1e-9); return clamp((this.db - LOW) / (HIGH - LOW));
  }
  update() {
    const t = G.t, M = G.audio.mo; if (!M || !(G.state === 'play' || G.state === 'cut')) { this.v = this.p = 0; return this.hide(); }
    if (!this.shown && M.scene === 'calm' && M.tap) return; // (nothing's playing)
    if ((this.n = (this.n + 1) % 2) && this.shown) return; const dt = clamp(t - this.t0, 0, 0.1), l = this.level(); this.t0 = t;
    const up = l - this.v; this.p *= Math.exp(-dt / 0.2); if (up > 0.07 && t - this.lastP > GAP) { this.p = clamp(0.35 + up * 2.2); this.lastP = t; this.seed = (this.seed * 31 + 7) % 65521; } else if (t < this.lastP) this.lastP = t;
    this.v += up * (1 - Math.exp(-dt / (up > 0 ? 0.16 : 0.32))); if (this.v < 0.02 && l <= 0) return this.hide(); this.draw(t);
  }
  hide() { if (this.shown) { this.shown = false; this.c.style.display = 'none'; } }
  draw(t) {
    const W = innerWidth, H = document.documentElement.clientHeight || innerHeight, k = clamp(H / 375, 0.85, 2.3), dpr = Math.min(1.5, devicePixelRatio || 1), g = this.g;
    if (this.W !== W || this.H !== H) { this.W = W; this.H = H; this.c.width = W * dpr; this.c.height = H * dpr; this.c.style.width = W + 'px'; this.c.style.height = H + 'px'; this.boxT = -9; }
    if (!this.shown) { this.shown = true; this.c.style.display = 'block'; this.boxT = -9; }
    // what mustn't be drawn over
    if (t - this.boxT > 0.6 || t < this.boxT) { this.boxT = t; this.boxes = []; for (const e of document.querySelectorAll('#touch .tb, #task, #hotbar .hs, #joy, #ptalk.show, #youtalk.show, #caption.show, #usePrompt.show, #stam.show')) { const r = e.getBoundingClientRect(); if (r.width) this.boxes.push(r); } }
    // the same soft waves as the ring's, lying along the edges and half off them, drifting slowly. They come and go along each side, so it never closes up into a frame
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const v = this.v, reach = v ** 1.3 * (0.82 + 0.3 * this.p), nx = Math.max(2, Math.round(W / (H * 0.75))), sides = [[0, W, nx], [1, W, nx], [2, H, 2], [3, H, 2]];
    for (const [side, len, n] of sides) for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const s = 977 * side + 131 * i + 17 * j + 5, here = wave(s, t * 0.4, 21), q = clamp(reach * (0.35 + 1.1 * here) - j * 0.12); if (q < 0.04) continue;
      const slot = len / n, mid = (i + 0.5 + (wave(s, t * 0.16, 2) - 0.5) * 0.5) * slot, half = slot * (0.3 + 0.34 * q) * (j ? 0.7 : 1), thick = (5 + 15 * q) * k * (j ? 0.6 : 1), base = j ? (4 + 9 * q) * k : 0, amp = (1 + 4 * q) * k;
      const at = (a, d) => { const x = mid + a * half; return side === 0 ? [x, d] : side === 1 ? [x, H - d] : side === 2 ? [d, x] : [W - d, x]; };
      const [ax, ay] = at(-1, -2), [bx, by] = at(1, base + amp + thick), x0 = Math.min(ax, bx) - 3, x1 = Math.max(ax, bx) + 3, y0 = Math.min(ay, by) - 3, y1 = Math.max(ay, by) + 3; if (this.boxes.some((r) => r.left < x1 && r.right > x0 && r.top < y1 && r.bottom > y0)) continue;
      const run = (u, f, c) => wave(s, u * f + t * 1.1 + 60, c) - 0.5; ribbon(g, at, (u) => base + run(u, 2.2, 5) * amp * 2, (u) => thick * (0.8 + run(u, 3.4, 9) * 0.6), GLOW, (0.2 + 0.26 * q) * (j ? 0.7 : 1), 7, 24);
    }
    g.globalAlpha = 1;
  }
}
