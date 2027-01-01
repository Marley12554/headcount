// Doors: the handle or push bar, and the leaf coming home into its frame. Real recordings (doorClips.js), a different one each time.
// They were made out of short pure tones before, and that's what it sounded like: clicks that had nothing to do with a door. In these the
// latch is part of the thud, as it is in life. The hinges between them are creakbank.js.
import { DOOR_CLIPS } from './doorClips.js';
const rr = (a, b) => a + Math.random() * (b - a), O = (k, n) => Array.from({ length: n }, (_, i) => k + 'O' + (i + 1)), S = (k, n) => Array.from({ length: n }, (_, i) => k + 'S' + (i + 1));
// for each door: its handle and its closing. [takes, how fast they're played, how loud (the loudest 50 ms of every clip is 0.16), how dull]
export const DOORS = {
  // the stair doors and plant room doors: hollow steel, heavy
  fire:  { open: [O('fire', 4), 0.96, 0.85, 6000], shut: [S('heavy', 5), 0.95, 1.25, 5000] },
  steel: { open: [O('steel', 3), 1, 0.72, 6000], shut: [S('heavy', 5), 1.04, 1.15, 5500] },
  // office doors: solid core on dry butt hinges
  wood:  { open: [O('wood', 4), 1, 0.5, 6500], shut: [S('wood', 5), 1, 0.9, 6500] },
  exec:  { open: [O('wood', 3), 0.9, 0.42, 3500], shut: [S('exec', 2).concat('woodS2'), 0.94, 0.95, 3500] },
  // aluminium and glass on pivots, and the low gate at reception
  glass: { open: [O('glass', 2), 1, 0.45, 5000], shut: [S('glass', 3), 1, 0.8, 6000] },
  gate:  { open: [O('gate', 1), 1, 0.3, 4500], shut: [S('gate', 2), 1, 0.5, 5000] },
};
export class DoorBank {
  constructor(audio) { this.A = audio; this.set = {}; this.last = {}; this.load(); }
  async load() {
    for (const k in DOOR_CLIPS) try {
      const s = atob(DOOR_CLIPS[k]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      const b = await this.A.ctx.decodeAudioData(u.buffer), x = b.getChannelData(0); let a = 0; while (a < x.length - 1 && Math.abs(x[a]) < 0.003) a++;
      this.set[k] = { b, at: Math.max(0, a / b.sampleRate - 0.003) };
    } catch (e) { console.warn('door', k, e.message); }
    this.ready = true;
  }
  // quiet: eased open or shut by hand. What's left is the weight of it, with the latch nearly gone
  play(d, t, kind, what, quiet = false) {
    const [takes, rate, vol, dull] = (DOORS[kind] || DOORS.wood)[what === 'shut' ? 'shut' : 'open'], can = takes.filter((k) => this.set[k]); if (!can.length) return;
    const fresh = can.filter((k) => this.last[what] !== k), k = this.last[what] = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : can[0];
    const A = this.A, C = this.set[k], s = A.src(C.b, false, rate * rr(0.96, 1.04) * (quiet ? 0.94 : 1)), f = A.filt('lowpass', quiet ? (what === 'shut' ? 700 : 900) : dull, 0.5), g = A.gain(vol * rr(0.88, 1.06) * (quiet ? 0.42 : 1));
    s.connect(f); f.connect(g); g.connect(d); s.start(t, C.at); return k;
  }
}
