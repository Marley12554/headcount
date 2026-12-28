// What the building itself does to a sound: a slab over your head or under your feet with something heavy on it, and the stairwells.
//
// Over you. A footfall upstairs doesn't come from a point: it sets the whole slab going, and what you get is a dull push from the ceiling
// all round you, leaning to the side it's on. What tells you it's up is the ceiling: whatever hangs there ticks as it goes by, where it is.
// Under you: a short knock, right under your feet, and nothing above it.
// Neither has your own room's echo on it, which is what a thing on your own floor has.
//
// The stairwells are bare concrete shafts, five storeys of them, and everything in one rings: a few hard returns off the walls and the
// landings, then a long tail. That goes with whatever is IN the shaft. In there with it, you're in the middle of it (the 'stair' reverb,
// audio.js); out on a floor, it comes to you out of the stair door, as much as the door lets by (spill).
import { STAIRS } from '../world/mapdraw.js';
import { G } from './state.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), rr = (a, b) => a + Math.random() * (b - a);
// a short dull bloom, not the same in the two ears, so that it has no one place
function bloomIR(ctx, sec = 0.17) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), F = [70, 95, 130, 180, 240];
  // (as strong in one ear as in the other, or everything overhead would lean one way: of a few tries, scaled, the one nearest alike)
  const make = () => { const d = new Float32Array(n); let s = 0, s2 = 0; for (let i = 0; i < n; i++) { const t = i / sr; s += (Math.random() * 2 - 1 - s) * 0.06; s2 += (s - s2) * 0.06; d[i] = s2 * Math.min(1, t / 0.004) * Math.exp(-t / 0.045); } return d; };
  const pow = (d) => F.map((f) => { let c = 0, q = 0; const w = 2 * Math.PI * f / sr; for (let i = 0; i < n; i += 4) { c += d[i] * Math.cos(w * i); q += d[i] * Math.sin(w * i); } return c * c + q * q; });
  const L = make(), pl = pow(L); let best = null, bv = 1e9; for (let k = 0; k < 14; k++) { const d = make(), p = pow(d); let sl = 0, sr2 = 0; for (let i = 0; i < F.length; i++) { sl += pl[i]; sr2 += p[i]; } const g = Math.sqrt(sl / sr2); let e = 0; for (let i = 0; i < F.length; i++) e += Math.abs(Math.log(p[i] * g * g / pl[i])) * (i < 3 ? 2 : 1); if (e < bv) { bv = e; best = d.map((x) => x * g); } }
  b.copyToChannel(L, 0); b.copyToChannel(best, 1); return b;
}
// the shaft: walls 3.8 and 7.8 m apart, a landing every 4 m, a lid on top. Hard returns first, each a little duller, then the tail
export function shaftIR(ctx, sec = 3) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
  const HITS = [[11, 0.8, -0.6], [17, 0.6, 0.7], [23, 0.72, 0.1], [34, 0.5, -0.5], [47, 0.62, 0.4], [70, 0.44, -0.2], [94, 0.4, 0.3], [118, 0.27, -0.4], [141, 0.24, 0.5], [188, 0.15, 0]];
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let s = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, k = 0.55 * Math.exp(-t / 0.7) + 0.07; s += (Math.random() * 2 - 1 - s) * k; d[i] = s * 0.062 * Math.sqrt(1 / k) * Math.min(1, t / 0.05) * Math.exp(-t * 6.9 / 2.5) * clamp((sec - t) / 0.3); }
    for (const [ms, v, p] of HITS) { const at = Math.floor((ms + c * 0.6 * p) / 1000 * sr), w = Math.max(3, Math.floor(sr * (0.00012 + ms * 0.000003))), g = v * (1 + (c ? p : -p) * 0.5) / Math.sqrt(w); for (let i = -w; i <= w; i++) if (at + i >= 0) d[at + i] += g * 0.7 * (0.5 + 0.5 * Math.cos(Math.PI * i / w)); }
  }
  return b;
}
// how much of the shaft's echo your own noises raise: all of it in there, a little at its open door. (in: standing in it)
export function shaftNear(pos, zone) {
  if (zone && zone.kind === 'stair') return { in: true, k: 1 };
  if (!zone || zone.kind !== 'floor') return { in: false, k: 0 };
  let k = 0, st = null; for (const s of STAIRS) { const d = s.toDoor(pos.x, pos.z); if (d > 4 || !s.has(zone.level)) continue; const q = s.door(zone.level), v = (q ? clamp((q.openAmt - 0.1) / 0.5) : 1) * clamp(1 - (d - 0.5) / 3.5); if (v > k) { k = v; st = s; } }
  return { in: false, k, st };
}
export class Space {
  constructor(A, dest) {
    this.A = A; const ctx = A.ctx, g = (v) => A.gain(v), pk = (f, q, db) => { const b = A.filt('peaking', f, q); b.gain.value = db; return b; };
    const hrtf = () => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.rolloffFactor = 0; return p; };
    // over: leaned, then spread
    this.over = g(1); const bloom = ctx.createConvolver(); bloom.buffer = bloomIR(ctx); const w = g(1.25), dry = g(0.22), body = pk(105, 0.9, 5); this.over.connect(body); body.connect(bloom); bloom.connect(w); w.connect(dest); body.connect(dry); dry.connect(dest);
    // under: the thud and the knock, both at your feet
    this.under = g(1); const lo = A.filt('lowpass', 120, 0.6), kn = A.filt('bandpass', 330, 2.2), kg = g(1.5), p = this.feetP = hrtf(); this.under.connect(lo); lo.connect(p); this.under.connect(kn); kn.connect(kg); kg.connect(p); p.connect(dest);
    // the shaft, heard from outside it
    this.spill = g(1); const conv = ctx.createConvolver(); conv.normalize = true; conv.buffer = A.irs.stair; const sp = this.doorP = hrtf(), sg = g(1); this.spill.connect(conv); conv.connect(sg); sg.connect(sp); sp.connect(dest);
    this.pool = {};
  }
  set(p, x, y, z, tc = 0.05) { const t = this.A.ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, t, tc); p.positionY.setTargetAtTime(y, t, tc); p.positionZ.setTargetAtTime(z, t, tc); } else p.setPosition(x, y, z); }
  // which side of you something over or under you is on: -1 left .. 1 right, nought when it's right on top of you
  lean(x, z) {
    const L = this.A.lis; if (!L) return 0; const dx = x - L.p.x, dz = z - L.p.z, h = Math.hypot(dx, dz) || 1, rx = L.f.y * L.u.z - L.f.z * L.u.y, rz = L.f.x * L.u.y - L.f.y * L.u.x, r = Math.hypot(rx, rz) || 1;
    return clamp((dx * rx + dz * rz) / (h * r) * Math.min(1, h / 7) * 0.75, -0.75, 0.75);
  }
  follow(ear) { this.set(this.feetP, ear.x, ear.y - 1.6, ear.z); }
  at(st, ear) { this.set(this.doorP, st.doorX, ear.y - 0.2, st.doorZ); }
  // ---------- what hangs from the ceiling ----------
  // tile: lay-in panels and light lenses in a steel grid. pipe: conduit and pipes in their straps under bare concrete. wood: boards
  tick(kind) {
    const P = this.pool[kind] || (this.pool[kind] = []); if (P.length >= 7) { let i; do i = Math.floor(Math.random() * P.length); while (i === P.last); P.last = i; return P[i]; }
    const sr = this.A.ctx.sampleRate, n = Math.floor(sr * 0.42), x = new Float32Array(n), M = { tile: [[1450, 7, 0.5], [2650, 5, 0.8], [4300, 4, 1], [7300, 3, 1]], pipe: [[640, 12, 1], [1130, 9, 0.8], [2300, 5, 0.55], [5200, 2.5, 0.35]], wood: [[420, 14, 1], [870, 10, 0.8], [1700, 6, 0.4], [3900, 2.5, 0.2]] }[kind];
    const hits = kind === 'tile' ? 4 + Math.floor(Math.random() * 5) : kind === 'pipe' ? 2 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 2); let t = 0.004, v = 1;
    for (let h = 0; h < hits; h++) {
      const a = Math.floor(t * sr), det = rr(0.9, 1.12), m = M.map(([f, ms, g]) => [2 * Math.PI * f * det * rr(0.96, 1.04) / sr, ms / 1000 * sr, g * rr(0.4, 1), rr(0, 6.3)]);
      for (let i = 0; i < sr * 0.05 && a + i < n; i++) { let s = 0; for (const [w, d, g, p] of m) s += g * Math.exp(-i / d) * Math.sin(w * i + p); x[a + i] += v * (s * 0.5 + (Math.random() * 2 - 1) * 0.5 * Math.exp(-i / (sr * 0.0011))) * Math.min(1, i / 12); }
      t += (kind === 'tile' ? rr(0.016, 0.05) : rr(0.05, 0.13)) * (1 + h * 0.12); v *= rr(0.5, 0.85);
    }
    let pk = 0; for (const q of x) pk = Math.max(pk, Math.abs(q)); for (let i = 0; i < n; i++) x[i] /= pk || 1;
    const b = this.A.ctx.createBuffer(1, n, sr); b.copyToChannel(x, 0); P.push(b); P.last = P.length - 1; return b;
  }
  // something heavy has come down at (x, z) on the floor over yours. k: how heavy, 0..1.3
  overhead(x, z, k) {
    const p = G.player, f = p && p.zone && p.zone.kind === 'floor' && (p.zone.floor || G.world.floors.get(p.zone.level)); if (!f || !f.grid || f.def.noCeiling) return;
    const h = Math.hypot(x - p.pos.x, z - p.pos.z), v = k * clamp(1 - h / 8); if (v < 0.05 || Math.random() > 0.7 + 0.5 * v) return;
    // (one hung frame: it's the near part of it you hear. A little this side of where the foot came down)
    const u = Math.min(1, h / 5) * 0.4, X = x + (p.pos.x - x) * u + rr(-0.5, 0.5), Z = z + (p.pos.z - z) * u + rr(-0.5, 0.5), g = f.grid, i = g.ci(Math.floor(X), Math.floor(Z)), m = (f.pal.ceil[g.ceilMat[i] || 0] || f.pal.ceil[0]) + '';
    const kind = /wood/.test(m) ? 'wood' : /conc|dark/.test(m) ? 'pipe' : 'tile', A = this.A;
    const d = A.out({ pos: { x: X, y: f.y + g.ceil, z: Z }, vol: v * rr(0.7, 1.1) * (kind === 'tile' ? 0.4 : 0.42), rev: 0.05, ref: 1.5, roll: 1 }), s = A.src(this.tick(kind), false, rr(0.92, 1.08)); s.connect(d); s.start(A.ctx.currentTime + rr(0.012, 0.04)); this.ticked = G.t;
  }
}
