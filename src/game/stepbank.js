// The footsteps you and Clyde make: recordings (stepClips.js), a different one every time. What's lying on a floor and isn't
// in the recordings (water, broken glass, gravel, dry stems) is laid over them from steps.js.
import { STEP_CLIPS, LEAD, WALK, RUN } from './stepClips.js';
import { renderStep } from './steps.js';
const LEVEL = 0.105; // (what brings the recordings down to where a step sits in the game)
const rr = (a, b) => a + Math.random() * (b - a);
// which recording each floor uses, how fast it's played, how loud, and what lies on it
const FLOOR = {
  conc: ['concrete'], roof: ['concrete', 1.03], asphalt: ['concrete', 0.95, 0.95], pavement: ['paving'], brick: ['paving', 0.92], stone: ['ceramic', 0.96], tile: ['ceramic'],
  raised: ['lino', 0.93], plenum: ['lino', 0.88, 0.8], wood: ['wood'], carpet: ['carpet', 1, 0.85], metal: ['metal', 1, 1.05], soil: ['soil', 1, 0.95], grass: ['grass', 1, 0.8],
  crop: ['soil', 1, 0.8, 0.8], gravel: ['paving', 0.95, 0.7, 1], glass: ['ceramic', 1, 0.9, 0.9], wet: ['concrete', 1, 0.95, 0.7], water: ['soil', 0.95, 0.7, 0.8], puddle: ['concrete', 0.97, 0.85, 0.9],
};
export class StepBank {
  constructor(audio) { this.A = audio; this.sets = {}; this.bits = new Map(); this.last = {}; this.load(); }
  async load() {
    const ctx = this.A.ctx;
    for (const k in STEP_CLIPS) try {
      const s = atob(STEP_CLIPS[k]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const b = await ctx.decodeAudioData(u.buffer), x = b.getChannelData(0), sr = b.sampleRate, out = [];
      // (browsers don't agree on how much silence an mp3 starts with, so each step is found by ear in its slot)
      let off = 0; while (off < 0.2 * sr && Math.abs(x[off + Math.floor(LEAD * sr * 0.6)]) < 0.03) off++; off = Math.max(0, off / sr + LEAD * 0.6 - LEAD - 0.03 - 0.004);
      for (let i = 0; i < 16; i++) {
        const t = LEAD + off + (i < 8 ? i * WALK : 8 * WALK + (i - 8) * RUN), a = Math.floor(t * sr), n = Math.floor((i < 8 ? WALK : RUN) * sr); let pk = 0; for (let j = a; j < a + n && j < x.length; j++) pk = Math.max(pk, Math.abs(x[j]));
        let j = a; while (j < a + n && Math.abs(x[j] || 0) < pk * 0.05) j++; const s0 = Math.max(0, j - Math.floor(0.003 * sr)), len = Math.min(a + n - s0, x.length - s0), c = ctx.createBuffer(1, len, sr), y = c.getChannelData(0); for (let q = 0; q < len; q++) y[q] = x[s0 + q] * Math.min(1, q / (0.002 * sr), (len - q) / (0.02 * sr)); out.push(c);
      }
      this.sets[k] = out;
    } catch (e) { console.warn('steps', k, e.message); }
    this.ready = true;
  }
  // d: where it goes in. o: { surface, v (how hard), run 0..1, soft (crouched), foot 0|1, low: how much heavier than yours (Clyde) }
  play(d, t, o) {
    const F = FLOOR[o.surface] || FLOOR.conc, set = this.sets[F[0]] || this.sets.concrete; if (!set) return false;
    const A = this.A, run = (o.run || 0) >= 0.5 && !o.soft, key = F[0] + (run ? 'r' : 'w') + (o.low ? 'c' : ''), old = this.last[key] || (this.last[key] = []), foot = (o.foot || 0) & 1;
    let i, n = 0; do i = foot + 2 * Math.floor(Math.random() * 4); while (old.includes(i) && n++ < 12); old.push(i); if (old.length > 3) old.shift();
    const s = A.src(set[(run ? 8 : 0) + i], false, (F[1] || 1) * rr(0.95, 1.05) * (o.low || 1) * (o.soft ? 0.94 : 1)), g = A.gain(LEVEL * (run ? 1.3 : o.soft ? 1.24 : 1.05) * (o.v ?? 1) * (F[2] ?? 1) * rr(0.84, 1.1)); s.connect(g);
    // no two land quite alike: a shade brighter or duller each time. Crouched, the foot is let down: the front of it eased in and the tap gone
    const f = A.filt('lowpass', o.soft ? rr(1500, 2100) : rr(5200, 9000) * (o.low ? 0.6 : 1), 0.5); g.connect(f); f.connect(d);
    if (o.soft) { const v = g.gain.value; g.gain.setValueAtTime(v * 0.12, t); g.gain.linearRampToValueAtTime(v, t + 0.028); }
    s.start(t);
    if (F[3]) { const lvl = o.soft ? 2 : run ? 1 : 0, k = o.surface + lvl; let p = this.bits.get(k); if (!p) this.bits.set(k, p = []); if (p.length < 5) { const sr = A.ctx.sampleRate, x = renderStep(sr, o.surface, { v: 1, run: lvl === 1 ? 1 : 0, soft: lvl === 2 ? 1 : 0, foot, bits: true }), b = A.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0); p.push(b); } const q = A.src(p[p.length < 5 ? p.length - 1 : Math.floor(Math.random() * 5)], false, rr(0.94, 1.06)), h = A.gain((o.v ?? 1) * F[3]); q.connect(h); h.connect(d); q.start(t); }
    return true;
  }
}
