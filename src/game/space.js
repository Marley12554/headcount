// What the building itself does to a sound: a slab over your head or under your feet with something heavy on it, and the stairwells.
//
// Over you. A footfall upstairs doesn't come from a point: it sets the whole slab going, and what you get is a dull push from the ceiling
// all round you, leaning to the side it's on. What tells you it's up is the ceiling: whatever hangs there ticks as it goes by, where it is.
// Under you: a short hollow knock with a pitch to it, right under your feet, and nothing above it.
// Neither has your own room's echo on it, which is what a thing on your own floor has.
//
// The stairwells are bare concrete shafts, five storeys of them, and everything in one rings: a few hard returns off the walls and the
// landings, then a long tail. In there you're in the middle of it; out on a floor it comes to you out of the stair door, as much as the door lets by.
import { STAIRS } from '../world/mapdraw.js';
import { wayToStair } from './carry.js';
import { G } from './state.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), rr = (a, b) => a + Math.random() * (b - a);
// a short dull bloom, not the same in the two ears, so that it has no one place
function bloomIR(ctx, sec = 0.2) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), L = b.getChannelData(0); let s = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; s += (Math.random() * 2 - 1 - s) * 0.06; s2 += (s - s2) * 0.06; L[i] = s2 * Math.min(1, t / 0.004) * Math.exp(-t / 0.045); }
  // the other ear's is the same one smeared in time (all-pass): just as strong at every pitch, or everything overhead would lean one way
  let x = Float32Array.from(L); for (const ms of [2.3, 5.9, 9.7]) { const D = Math.floor(ms / 1000 * sr), y = new Float32Array(n), g = 0.62; for (let i = 0; i < n; i++) y[i] = -g * x[i] + (i >= D ? x[i - D] + g * y[i - D] : 0); x = y; }
  b.copyToChannel(x, 1); return b;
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
// ---------- the stairwell's echo ----------
// It belongs to the shaft, not to you: one echo, always the same one, with two things to settle it. How much of a sound gets into the shaft goes
// by where the sound is made, and how much of the shaft's ringing gets to you goes by where you are. Both change a little with every step: at the
// open door half of all you can point at is stairwell, a couple of paces off it's a small window, and with the door shut it's a dull murmur. So there
// is no line at the door. And what's already ringing goes on ringing when you walk out, from behind you, out of the doorway.
const WET = 0.55, OUT = 1.5, REACH = 1, LEAK = 0.4; // (REACH: m, how far off the open door the shaft has shrunk to a third of itself. LEAK: through the shut steel door. OUT: one doorway has to make up for what comes from all round)
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ajar = (st, L) => { const q = st.door(L); return q ? ease((q.openAmt - 0.04) / 0.5) : 1; };
// where a point is to a stairwell's door: n: m in through it (less than nought: out on the floor), d: m to the opening itself, in: in the shaft
function atDoor(st, x, y, z) {
  const n = st.X(x) - 18.5, off = Math.abs(st.Z(z) - 20.5), lat = Math.max(0, off - 0.45), L = Math.round((y - 0.8) / 4), dy = Math.max(0, Math.abs(y - L * 4 - 1.05) - 1.05);
  return { n, lat, L, d: Math.hypot(n, lat, dy), in: n >= 0 && st.inside(x, z, 0.3), o: st.has(L) ? ajar(st, L) : 0 };
}
// how much of everything round a point is stairwell, 0..1 (as an opening 1 m about is seen from there; half of it, right in the doorway)
function share(q) {
  const w = 0.5 * (1 - q.d / Math.hypot(q.d, REACH)) * q.o; if (q.in) return 1 - w;
  return q.n >= 0 ? 0 : w * (q.lat ? -q.n / Math.hypot(q.n, q.lat) : 1);
}
export class Space {
  constructor(A, dest) {
    this.A = A; const ctx = A.ctx, g = (v) => A.gain(v), pk = (f, q, db) => { const b = A.filt('peaking', f, q); b.gain.value = db; return b; };
    const hrtf = () => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.rolloffFactor = 0; return p; };
    // over: leaned, then spread
    this.over = g(1); const bloom = ctx.createConvolver(); bloom.buffer = bloomIR(ctx); const w = g(1.4), dry = g(0.25), body = pk(105, 0.9, 5); this.over.connect(body); body.connect(bloom); bloom.connect(w); w.connect(dest); body.connect(dry); dry.connect(dest);
    // under: the thud and the knock, both at your feet
    this.under = g(1); const lo = A.filt('lowpass', 120, 0.6), kn = A.filt('bandpass', 235, 7), kg = g(3.2), p = this.feetP = hrtf(); this.under.connect(lo); lo.connect(p); this.under.connect(kn); kn.connect(kg); kg.connect(p); { const k2 = A.filt('bandpass', 470, 4), g2 = g(1.6); this.under.connect(k2); k2.connect(g2); g2.connect(p); } p.connect(dest); // (the slab's second note, which a phone can play)
    // the shaft: one echo, heard all round you (round) and out of its doorway (door), as much of each as where you stand has it
    this.well = g(1); const conv = this.conv = ctx.createConvolver(); conv.normalize = true; conv.buffer = A.irs.stair; this.round = g(0); this.doorLp = A.filt('lowpass', 12000, 0.5); this.door = g(0); this.doorP = hrtf();
    conv.connect(this.round); this.round.connect(A.box); conv.connect(this.doorLp); this.doorLp.connect(this.door); this.door.connect(this.doorP); this.doorP.connect(dest);
    this.st = STAIRS[0]; this.share = 0; this.ear = 0; this.room = 1; this.way = 99; this.wayT = 0; this.rang = -9; this.on = false;
    this.pool = {};
  }
  set(p, x, y, z, tc = 0.05) { const t = this.A.ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, t, tc); p.positionY.setTargetAtTime(y, t, tc); p.positionZ.setTargetAtTime(z, t, tc); } else p.setPosition(x, y, z); }
  // which side of you something over or under you is on: -1 left .. 1 right, nought when it's right on top of you
  lean(x, z) {
    const L = this.A.lis; if (!L) return 0; const dx = x - L.p.x, dz = z - L.p.z, h = Math.hypot(dx, dz) || 1, rx = L.f.y * L.u.z - L.f.z * L.u.y, rz = L.f.x * L.u.y - L.f.y * L.u.x, r = Math.hypot(rx, rz) || 1;
    return clamp((dx * rx + dz * rz) / (h * r) * Math.min(1, h / 7) * 0.75, -0.75, 0.75);
  }
  follow(ear) { this.set(this.feetP, ear.x, ear.y - 1.6, ear.z); }
  // ---------- the shaft's echo ----------
  get t() { return this.A.ctx.currentTime; }
  // something has gone into it. It's only worked out while there's something in it (an echo nobody hears still costs a phone its battery)
  stir() { this.rang = this.t; if (!this.on) { this.on = true; this.well.connect(this.conv); } }
  // every frame: how much of the shaft you have round you, and how much comes to you out of its door
  update(dt, p, e) {
    const t = this.t, ringing = t - this.rang < this.conv.buffer.duration + 0.5; if (this.on && !ringing) { this.on = false; this.well.disconnect(this.conv); }
    const k = p.zone ? p.zone.kind : '', was = this.st, mine = k === 'stair' ? p.zone.stair : null; let st = mine || this.st;
    if (!mine && !ringing) { let b = 1e9; for (const q of STAIRS) { const d = q.toDoor(e.x, e.z); if (d < b) { b = d; st = q; } } }
    this.st = st; if (k !== 'stair' && k !== 'floor') { this.share = 0; this.ear = 0; this.q = null; } else {
      const q = this.q = atDoor(st, e.x, e.y, e.z), v = this.share = share(q);
      if (q.in) { this.way = 0; this.ear = Math.sqrt(v); } else {
        if ((this.wayT -= dt) <= 0 || was !== st || this.wayL !== q.L) { this.wayT = ringing ? 0.2 : 0.5; this.wayL = q.L; this.far = st.has(q.L) ? (q.d < 1.2 && q.n < 0 ? 0 : wayToStair(e, q.L, st) - q.d) : 1e3; }
        const far = Math.max(0, this.far), w = this.way = q.d + far;
        this.ear = Math.SQRT1_2 * (1 + (w / REACH) ** 2) ** -0.25 * 10 ** (-Math.min(14, far * 0.6) / 20) * (LEAK + (1 - LEAK) * q.o) * (far > 90 ? 0 : 1);
      }
    }
    this.room = Math.sqrt(clamp((0.96 - this.share) / 0.96)); const o = this.q ? this.q.o : 0, to = (a, v) => a.setTargetAtTime(v, t, 0.05);
    to(this.A.roomG.gain, this.room); if (!this.on) return;
    to(this.round.gain, WET * this.share); to(this.door.gain, WET * OUT * Math.sqrt(Math.max(0, this.ear ** 2 - this.share ** 2))); to(this.doorLp.frequency, 650 * (11000 / 650) ** o / (1 + (this.way / 12) ** 1.35));
    this.set(this.doorP, st.X(20.1), e.y - 0.2, st.Z(20.5)); // (a little way in from the door, so that you don't walk through it in the doorway)
  }
  // a sound made at p: how much of it goes into the shaft (s), and how loud it is in there by the time it's where you'd hear it from: d, the way to
  // you, or to the door that's nearest you; n: storeys' height between. inWall: it's the shaft's own door that makes it
  into(p, inWall = false) {
    const e = this.A.lis && this.A.lis.p; if (!e) return null; let st = null, b = 1e9; for (const q of STAIRS) { const d = q.inside(p.x, p.z, 0.3) ? 0 : q.toDoor(p.x, p.z); if (d < b) { b = d; st = q; } } if (b > 9) return null;
    const q = atDoor(st, p.x, p.y, p.z); if (!st.has(q.L)) return null; let v = inWall && q.d < 0.6 ? 1 : share(q); if (v < 0.004) return null;
    if (!q.in && q.d > 1.2 && wayToStair(p, q.L, st, true) > q.d + 1) return null; // (there's a wall between)
    if (st !== this.st) { if (this.q && this.q.in || this.t - this.rang < 3 && this.ear > 0.1) return null; this.st = st; this.wayT = 0; this.round.gain.value = this.door.gain.value = 0; }
    const m = this.q && this.q.in ? [e.x, e.z] : [st.X(18.6), st.Z(20.5 + clamp(st.Z(e.z) - 20.5, -0.45, 0.45))], dy = p.y - e.y;
    const own = q.in || v === 1; return { s: Math.sqrt(v), in: own, n: Math.abs(dy + 1.6), d: own ? Math.hypot(p.x - m[0], p.z - m[1], dy * 1.15) : Math.hypot(1.6, (this.q && this.q.in ? this.q.n : 0) + q.d * 0.5) }; // (from out on the floor, most of the way to the door is in s already)
  }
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
