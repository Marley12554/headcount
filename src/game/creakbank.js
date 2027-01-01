// The creak of a hinge, from recordings (creakClips.js): a different one each time, short, and well under the handle and the latch.
// A slow door's creak is a longer piece, never a slower one: slowed down, they'd come down to where a voice is.
import { CREAK_CLIPS } from './creakClips.js';
const rr = (a, b) => a + Math.random() * (b - a);
// how fast each door's are played, how loud (against 0.16, the loudest 50 ms of every clip), how dull
const KIND = { fire: [0.9, 0.4, 3200], steel: [1, 0.38, 3600], wood: [1.06, 0.28, 3800], exec: [0.98, 0.18, 2800], glass: [1, 0.14, 3000], gate: [1.12, 0.22, 4200] };
export class CreakBank {
  constructor(audio) { this.A = audio; this.set = {}; this.last = {}; this.load(); }
  async load() {
    for (const k in CREAK_CLIPS) try {
      const s = atob(CREAK_CLIPS[k]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      const b = await this.A.ctx.decodeAudioData(u.buffer), x = b.getChannelData(0), n = x.length; let a = 0, z = n - 1; while (a < n && Math.abs(x[a]) < 0.004) a++; while (z > a && Math.abs(x[z]) < 0.004) z--;
      this.set[k] = { b, at: a / b.sampleRate, len: (z - a) / b.sampleRate };
    } catch (e) { console.warn('creak', k, e.message); }
    this.ready = true;
  }
  // d: where it goes in. dur: how long the door swings. vol: against the door's own level
  play(d, t, kind, dur, vol = 1) {
    const K = KIND[kind] || KIND.wood, old = this.last[kind] || (this.last[kind] = []), can = Object.keys(this.set); if (!can.length) return false;
    const fresh = can.filter((k) => !old.includes(k)), name = (fresh.length ? fresh : can)[Math.floor(Math.random() * (fresh.length || can.length))]; old.push(name); if (old.length > 2) old.shift();
    const C = this.set[name], A = this.A, rate = K[0] * rr(0.96, 1.05), whole = C.len / rate, T = Math.min(whole, 0.85, Math.max(0.28, dur * rr(0.6, 0.75))), off = C.at + rr(0, whole - T) * rate * (Math.random() < 0.5 ? 0 : 1);
    const s = A.src(C.b, false, rate), g = A.gain(0), f = A.filt('lowpass', K[2] * rr(0.85, 1.1), 0.5), v = K[1] * vol * rr(0.85, 1.08), up = Math.min(0.05, T * 0.2), down = Math.min(0.22, T * 0.4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.setValueAtTime(v, t + T - down); g.gain.linearRampToValueAtTime(0, t + T);
    s.connect(g); g.connect(f); f.connect(d); s.start(t, off); s.stop(t + T + 0.03); return true;
  }
}
