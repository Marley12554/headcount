// Keeping up with you once it's done hiding: which floor you're on, by ear. A stair door shutting booms the length of its
// stairwell, the lift is heard through the building, and at night steps carry most of a floor. None of it tells it
// exactly where you are: it gets a floor (off by one, from far away) and roughly which side, and has to walk there and
// look like anyone would. When it has heard nothing, it goes through the floors in order from where it last knew of
// you, and doesn't come back to one it has just been over.
import { TOP } from '../world/tower.js';
import { G } from '../game/state.js';
import { stairAt, nearestStair } from '../world/mapdraw.js';
import { faint } from './shy.js';

const rand = (a, b) => a + Math.random() * (b - a);
const LIFT = [24.5, 13.4];
const floors = () => [...G.world.floors.keys()].filter((L) => L <= TOP).sort((a, b) => a - b);
const at = (F, y) => { let i = 0; for (let k = 1; k < F.length; k++) if (Math.abs(F[k] * 4 - y) < Math.abs(F[i] * 4 - y)) i = k; return i; };

// a sound it can't place, but can tell the floor of: { y, far } or null
function carries(B, n) {
  const mo = B.mo, me = B.myPlace(), dy = Math.abs(n.y - mo.pos.y), st = nearestStair(n.x, n.z);
  const well = !!stairAt(n.x, n.z, 0.05) && n.kind !== 'door', sdoor = n.kind === 'door' && n.r >= 7 && st.toDoor(n.x, n.z) < 2.5;
  if (n.kind === 'elevator') return dy <= 26 && Math.hypot(mo.pos.x - LIFT[0], mo.pos.z - LIFT[1]) < 30;
  if (me.where === 'shaft') return false;
  if (sdoor) return me.where === 'stair' ? dy <= (st === me.stair ? 45 : 9) : dy <= 17 && st.toDoor(mo.pos.x, mo.pos.z) < 30 - dy;
  if (me.where === 'stair' && st === me.stair) {
    if (well) return dy < Math.min(40, n.r * 3.5);
    // stood on a landing with its ear to that floor
    if (n.level === Math.round(mo.pos.y / 4) && dy < 1.5 && st.toDoor(n.x, n.z) < (n.r * 3.5 + 2) * 0.8) return true;
  }
  return (n.r >= 16 && n.kind !== 'step' && dy <= n.r) || faint(B, n);
}
export function hear(B, n) {
  if (!carries(B, n)) return;
  const K = B.k, F = floors(), dy = Math.abs(n.y - B.mo.pos.y), was = K.lead;
  const well = !!stairAt(n.x, n.z, 0.05) && n.kind !== 'door';
  let i = at(F, n.y);
  if (dy > 20 && Math.random() < 0.35) i = Math.max(0, Math.min(F.length - 1, i + (Math.random() < 0.5 ? 1 : -1)));
  // on the stairs: going up, or down, so it's the next floor that way
  let dir = 0;
  if (well) {
    if (was && was.well && G.t - was.t < 6) dir = Math.abs(n.y - was.y) > 0.25 ? Math.sign(n.y - was.y) : was.dir;
    if (dir && (F[i] * 4 - n.y) * dir < -0.5 && F[i + dir] !== undefined) i += dir;
  }
  const e = 2 + Math.hypot(n.x - B.mo.pos.x, n.z - B.mo.pos.z) * 0.15;
  if (!was || was.level !== F[i]) B.note(`far off: ${n.kind} by ${F[i]}`);
  K.lead = { level: F[i], y: n.y, x: n.x + rand(-e, e), z: n.z + rand(-e, e), t: G.t, well, dir };
}
// something newer than anything it has gone by so far (just fed, it isn't listening for more)
export function lead(B) {
  const q = B.k.lead; if (!q || G.t - q.t > 150 || q.t < (B.k.fedT ?? -1e9) + 150) return null;
  return G.t < (B.backoffUntil || 0) && q.level === B.backoffLevel ? null : q;
}
// it has heard you go to another floor than the one it's on its way to, or on: time to go there
export function stale(B) {
  const q = lead(B), d = B.dest; if (!q || G.t - q.t > 20) return false;
  return q.level !== (d && B.legs ? d.level : B.myPlace().level);
}
// how much it wants to be on each floor
export function pick(B, levels, level, away) {
  const K = B.k, F = floors(), q = lead(B), idx = (L) => { const i = F.indexOf(L); return i < 0 ? F.length : i; };
  // the last it knew of you, however long ago
  let last = q && !q.well ? { level: q.level, t: q.t } : null;
  for (const [L, t] of K.floorSeen) if (!last || t > last.t) last = { level: L, t };
  // doors left standing open on a floor: you've been, and the next one up is where you'd go from there
  let next = null; if (K.been) for (const L of K.been) { const i = idx(L) + 1; if (next === null || i > next) next = i; }
  let best = null, bs = -1e9;
  for (const L of levels) {
    if (!G.world.floors.has(L) || L === away || L > TOP) continue;
    let sc = Math.random() * 0.8 - Math.abs(idx(L) - idx(level)) * 0.22 + (L === level ? 0.5 : 0);
    if (q && q.level === L) sc += 5 * Math.exp(-(G.t - q.t) / 120);
    if (last) sc += 1.8 * Math.exp(-Math.abs(idx(L) - idx(last.level)) / 1.5) * Math.exp(-(G.t - last.t) / 500);
    if (next !== null) sc += idx(L) === next ? 1.4 : idx(L) === next + 1 ? 0.7 : 0;
    const c = K.cleared && K.cleared.get(L); if (c !== undefined && !(q && q.level === L && q.t > c)) sc -= 2.6 * Math.exp(-(G.t - c) / 260);
    if (sc > bs) { bs = sc; best = L; }
  }
  return best;
}
// gone over, and no sign of anyone
export function cleared(B, L) { (B.k.cleared || (B.k.cleared = new Map())).set(L, G.t); }
// what it notices going about a floor: an open door that it didn't open
export function look(B, d) {
  const K = B.k, L = B.mo.level; if (B.shy || L < 1 || (K.been && K.been.has(L)) || !d.isOpen || K.opened.has(d)) return;
  (K.been || (K.been = new Set())).add(L); B.note(`someone has been on ${L}: a door left open`);
}
