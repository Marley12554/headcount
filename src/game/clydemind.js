// What Clyde remembers, and what he makes of it.
//
// Not a heat map: a list of things that happened, each where and when, and what came of it. A sighting is kept as
// one event with where it was first and last seen and which way it was going; a scare, a close call, being found
// in a hiding place, getting caught, a door that wouldn't open, a room he looked in. What he believes is worked out
// from those whenever he needs it, with the reason attached, so he can say why (and so he can be wrong: he only
// knows what he saw or heard himself).
import { nearestStair } from '../world/mapdraw.js';
import { G } from './state.js';

// how bad a place is to go back to, by what happened there
const BAD = { died: 1.0, playerCaught: 0.9, hidFound: 0.8, nearMiss: 0.7, chase: 0.5 };

export class Memory {
  constructor() { this.ev = []; }
  clear() { this.ev.length = 0; }
  add(e) { e.t = e.t ?? G.t; this.ev.push(e); if (this.ev.length > 200) this.ev.shift(); return e; }

  // a sighting: the same one carries on while it keeps seeing it (or saw it a moment ago)
  sighting(level, x, z, state) {
    const last = this.lastOf('seen', level);
    if (last && G.t - last.tLast < 3) {
      // which way it's going: from where it was a little while back (a metre or more), not frame to frame
      const dx = x - last.ax, dz = z - last.az, d = Math.hypot(dx, dz);
      if (d > 0.8) { last.hx = dx / d; last.hz = dz / d; last.ax = x; last.az = z; }
      last.x1 = x; last.z1 = z; last.tLast = G.t; if (state === 'hunt' || state === 'kill') last.hunting = true;
      return last;
    }
    return this.add({ kind: 'seen', level, x0: x, z0: z, x1: x, z1: z, ax: x, az: z, tLast: G.t, hx: 0, hz: 0, hunting: state === 'hunt', near: nearStair(level, x, z) });
  }
  heard(level, x, z) {
    const last = this.lastOf('heard', level);
    if (last && G.t - last.t < 4 && Math.hypot(last.x - x, last.z - z) < 5) { last.x = x; last.z = z; last.t = G.t; return last; }
    return this.add({ kind: 'heard', level, x, z, near: nearStair(level, x, z) });
  }
  lastOf(kind, level) { for (let i = this.ev.length - 1; i >= 0; i--) { const e = this.ev[i]; if (e.kind === kind && (level === undefined || e.level === level)) return e; } return null; }
  // the most recent thing it saw or heard of it, on a floor (or anywhere)
  lastContact(level) {
    for (let i = this.ev.length - 1; i >= 0; i--) { const e = this.ev[i]; if ((e.kind === 'seen' || e.kind === 'heard') && (level === undefined || e.level === level)) return e; }
    return null;
  }
  // how many metres longer he'd rather walk than go by that stairwell: he saw or heard it there, not long ago
  stairRisk(st) {
    let c = 0;
    for (const e of this.ev) if ((e.kind === 'seen' || e.kind === 'heard') && e.near) { const [x, z] = e.near.split(',').map(Number), age = G.t - (e.tLast ?? e.t); if (age < 150 && nearestStair(x, z) === st) c = Math.max(c, 90 * (1 - age / 150)); }
    return c;
  }
  // where it probably is now on this floor, from the last time he saw or heard it: where it was, moved on the way
  // it was going for a few seconds, and a circle of doubt that grows with time. null if it's been too long to guess
  estimate(level) {
    const e = this.lastContact(level); if (!e) return null;
    const t = e.kind === 'seen' ? e.tLast : e.t, age = G.t - t;
    if (age > 150) return null;
    const x = e.kind === 'seen' ? e.x1 : e.x, z = e.kind === 'seen' ? e.z1 : e.z;
    const k = Math.min(age, 6) * 1.1;
    return { x: x + (e.hx || 0) * k, z: z + (e.hz || 0) * k, r: Math.min(22, 2.5 + age * 0.35), age, conf: Math.exp(-age / 60), seen: e.kind === 'seen', e };
  }
  // places on a floor tied to something bad, each with how much it still counts: a later calm pass through the
  // same place takes some of it away (he's been back since and it was fine), and very old ones count for less
  badPlaces(level) {
    const out = [];
    for (const e of this.ev) {
      if (e.level !== level || !BAD[e.kind]) continue;
      let w = BAD[e.kind];
      for (const s of this.ev) if (s.kind === 'safePass' && s.level === level && s.t > e.t && Math.hypot(s.x - e.x, s.z - e.z) < 4) w *= 0.6;
      if (G.t - e.t > 600) w *= 0.6;
      if (w > 0.15) out.push({ x: e.x, z: e.z, w, e });
    }
    // a place it has been seen at twice or more (its way in, its way round): worth a look before going through
    const seen = this.ev.filter((e) => e.kind === 'seen' && e.level === level);
    const used = new Map();
    for (const s of seen) if (s.near) used.set(s.near, (used.get(s.near) || 0) + 1);
    for (const [k, n] of used) if (n >= 2) { const [x, z] = k.split(',').map(Number); out.push({ x, z, w: 0.45, e: { kind: 'route', n } }); }
    return out;
  }
  badNear(level, x, z, r = 4) {
    let best = null;
    for (const b of this.badPlaces(level)) { const d = Math.hypot(b.x - x, b.z - z); if (d < r && (!best || b.w > best.w)) best = b; }
    return best;
  }
  hideVerdict(level, x, z) {
    let ok = 0, bad = 0;
    for (const e of this.ev) if (e.level === level && Math.hypot(e.x - x, e.z - z) < 1.8) { if (e.kind === 'hidOk') ok++; else if (e.kind === 'hidFound') bad++; }
    return { ok, bad };
  }
  // when, in words
  static ago(t) {
    const a = G.t - t;
    return a < 20 ? 'just now' : a < 90 ? 'a minute ago' : a < 240 ? 'a few minutes ago' : 'a while back';
  }
}

// a stair door is the way between floors it's likely to use; a sighting near it is "at the stairs"
export function nearStair(level, x, z) {
  const s = nearestStair(x, z, level), [a, b] = s.at(17.6, 20.6);
  return Math.hypot(x - a, z - b) < 5 ? `${a.toFixed(1)},${b.toFixed(1)}` : null;
}
