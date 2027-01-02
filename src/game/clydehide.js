// Clyde hiding. Told to, or off on his own with the thing about, he does what you'd do: into the nearest closet or cabinet in the room
// he's in, the doors pulled to behind him. No such place, and he gets down behind something solid there, where he shows least, and least
// of all from the door. Out of the room only if there's nothing in it, never towards what he has heard or seen, never in the lift's
// recess, a doorway or anybody's way through. He knows only the places he has laid eyes on (clydemap.js).
//
// pa.nook: the place he's in, or getting in or out of. { s (hiding.js's), st: 'in going' | 'in' | 'out going', t, pace, pose, k (how far
// into the pose he is, 0..1), x0, z0 (where he set off from), to (where he comes out) }. s.taken is 'clyde' for as long.
import { G } from './state.js';
import { emit } from './events.js';
import { HIDING, latch } from './hiding.js';
import { ELEV as E } from '../world/mapdraw.js';
import { clamp, lerp, smooth, dampAngle, angDiff } from '../util.js';

const SS = 0.2, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), mid = (w) => ({ x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS });
// what he can fold himself into (he's 0.7 m across the shoulders: a single locker, or the gap behind a few boards, is no good to him)
const POSE = { closet: 'stand', cabinet: 'stand', crate: 'stand', stall: 'sit', desk: 'tuck' };
const fits = (s) => { if (s.fitsHim === undefined) s.fitsHim = !!POSE[s.kind] && (s.kind !== 'desk' || (s.span || 0) >= 1.02 && !chairBy(s)); return s.fitsHim; };
// (a chair pushed in, between him and the knee hole: you'd slip by it)
function chairBy(s) { const g = s.floor.grid, d = dist(s.front, s.at), k = (d - (s.open || 0.6) - 0.02) / d, x = lerp(s.front.x, s.at.x, k), z = lerp(s.front.z, s.at.z, k), rx = (s.at.z - s.front.z) / d * 0.22, rz = -(s.at.x - s.front.x) / d * 0.22; return [1, -1, 0].some((b) => g.losBlocked(s.front.x + rx * b, 0.3, s.front.z + rz * b, x + rx * b, 0.3, z + rz * b)); }
const shutIn = (s) => !s.broken && !s.tearing && !s.taken && HIDING.inside !== s;

// what he has to go by about where it is: seen or heard, the last half minute. null: nothing
export function knownOf(pa) {
  if (pa.seeing && G.monster) return { x: G.monster.pos.x, z: G.monster.pos.z, seen: true, bad: pa.mem && G.t - pa.mem.t < 1 ? pa.mem.threat ?? 1 : 1, age: 0 };
  const m = pa.mem && pa.mem.level === pa.level && G.t - pa.mem.t < 30 ? pa.mem : null, l = pa.danger.last, h = l && l.level === pa.level && G.t - l.t < 30 && (!m || l.t > m.t) ? l : null, q = h || m;
  return q ? { x: q.x, z: q.z, seen: q.kind === 'seen' && G.t - q.t < 4, bad: q.threat ?? 0.5, age: G.t - q.t } : null;
}

// how far on foot from somewhere to everywhere, in m (1e9: no way). doors: whose openings it doesn't go through
function walkFrom(pa, g, at, max, doors, from = null) {
  const w = g.navOk(Math.floor(at.x / SS), Math.floor(at.z / SS)) ? null : g.nearestWalkable(at.x, at.z, 1.5), o = w ? mid(w) : at, F = pa.spread(g, doors, from, max, o, new Uint16Array((2 * Math.ceil(max / SS) + 1) ** 2)), X = Math.floor(o.x / SS) - F.r, Z = Math.floor(o.z / SS) - F.r;
  const cell = (i, j) => (i < 0 || j < 0 || i >= F.w || j >= F.w ? 0 : F.d[j * F.w + i]);
  return (x, z) => { const i = Math.floor(x / SS) - X, j = Math.floor(z / SS) - Z; let v = cell(i, j); if (!v) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = cell(i + a, j + b); if (q && (!v || q < v)) v = q; } return v ? v * 0.04 : 1e9; };
}
// in front of the lifts: their recesses, and the hall people stand in
const atLifts = (x, z) => x > E.x0 - 0.6 && x < E.x1 + 4.2 && z > E.doorZ - 1.7 && z < E.z0 + 0.9;

// Where to. o: { from, clear, avoid: {x, z, r}, own: his own idea, not your order, not: a place to leave out }.
// { x, z, spot?, ok } or null: nowhere worth the name
export function pickHide(pa, o = {}) {
  const f = pa.zone && pa.zone.floor; if (!f) return null;
  if (pa.map.v) pa.map.shut();
  const g = pa.kg, L = pa.level, me = pa.pos, p = G.player, doors = pa.doors(), locked = doors.filter((d) => d.lock && !d.isOpen), T = o.from || knownOf(pa);
  const way = walkFrom(pa, g, me, 18, locked, T), room = walkFrom(pa, g, me, 16, doors), its = T ? walkFrom(pa, g, T, 26, locked) : null;
  const inRoom = (x, z) => room(x, z) < 1e9, itsWith = !!T && inRoom(T.x, T.z), away = (x, z) => Math.hypot(T.x - x, T.z - z), d0 = T ? dist(T, me) : 0, w0 = T ? its(me.x, me.z) : 0, pace = T ? (T.bad >= 0.8 ? 6 : 2.2) : 0;
  // is that on the way to it? With walls between and him staying in the room he's in, only if it could be there first
  const towards = (x, z, w, same) => {
    if (!T) return false; if (o.clear && away(x, z) < o.clear && !(same && !itsWith && its(x, z) > o.clear + 3)) return true;
    const i = its(x, z); if (same && !itsWith && T.age > 5) return false; /* (it would have been in here by now) */ if (same && !itsWith) return i < 1e9 && i / pace < w / 2.6 + 2.2 && i < w0 + 0.5;
    return away(x, z) < d0 - 0.8 || w0 < 1e9 && i < w0 - 0.8;
  };
  const failed = (q) => pa.coverFailed && pa.coverFailed.some((c) => dist(c, q) < 1);
  const kept = (x, z) => o.avoid && Math.hypot(o.avoid.x - x, o.avoid.z - z) < o.avoid.r;

  // ---- a real one
  const near = p && p.zone === pa.zone && HIDING.state === 'out' ? p : null, all = [];
  if (!(T && T.seen && d0 < 9 && itsWith)) for (const s of HIDING.spots) { // (it's in here with him: it would only see him get in. Out in the hall, what counts is whether it sees the place from there: below)
    if (s.level !== L || !fits(s) || !shutIn(s) || s === o.not || !pa.map.knows(L, s.front.x, s.front.z)) continue;
    const w = way(s.front.x, s.front.z); if (w > 16) continue; all.push({ s, w, same: inRoom(s.front.x, s.front.z), you: near ? dist(near.pos, s.front) : 99 });
  }
  // yours first: one you're making for; and with it after you, or him off on his own account, the one nearest you
  const ux = near ? Math.hypot(near.vel.x, near.vel.y) : 0, making = (c) => c.you < 4 && (ux > 0.6 ? ((c.s.front.x - near.pos.x) * near.vel.x + (c.s.front.z - near.pos.z) * near.vel.y) / (ux * (c.you || 1)) > 0.8 || c.you < 0.6 : c.you < 1.7 && near.fwd && ((c.s.at.x - near.pos.x) * near.fwd.x + (c.s.at.z - near.pos.z) * near.fwd.z) / (dist(near.pos, c.s.at) || 1) > 0.75);
  const yours = near && (o.own || T && T.bad >= 0.8 && T.age < 8) ? all.reduce((b, c) => (c.you < 12 && (!b || c.you < b.you) ? c : b), null) : null;
  const real = all.filter((c) => c !== yours && !(near && making(c)) && !failed(c.s.front) && !kept(c.s.front.x, c.s.front.z) && !towards(c.s.front.x, c.s.front.z, c.w, c.same) && !pa.memory.hideVerdict(L, c.s.front.x, c.s.front.z).bad && !(T && T.seen && !f.grid.losBlocked(T.x, 1.7, T.z, c.s.front.x, 1.2, c.s.front.z)))
    .map((c) => ({ ...c, c: c.w + (c.s.kind === 'desk' ? 3 : c.s.kind === 'stall' ? 1.5 : 0) + (o.own && T ? -0.3 * Math.min(10, away(c.s.front.x, c.s.front.z)) : 0), ok: pa.memory.hideVerdict(L, c.s.front.x, c.s.front.z).ok })).sort((a, b) => a.c - a.ok * 3 - (b.c - b.ok * 3));
  // (out of the room: nor by it on the way there)
  const goes = (x, z, same) => { const P = g.findPath(me.x, me.z, x, z, 40000); return !!P && (same || !T || o.clear || P.every((q) => away(q[0], q[1]) > Math.min(d0 - 1, 12))); };
  const take = (same) => { let n = 0; for (const c of real) { if (c.same !== same || c.w > (same ? 14 : 16)) continue; if (++n > 4) break; if (goes(c.s.front.x, c.s.front.z, same)) return { x: c.s.front.x, z: c.s.front.z, spot: c.s, ok: c.ok }; } return null; };
  const a = take(true); if (a) return a; pa.hideLater = all.some((c) => c.same && c !== yours); // (one in here, when it's safe to go to it)

  // ---- or low behind something
  const cands = [], R = 70, sx0 = Math.floor(me.x / SS), sz0 = Math.floor(me.z / SS);
  for (let dz = -R; dz <= R; dz += 3) for (let dx = -R; dx <= R; dx += 3) {
    const sx = sx0 + dx, sz = sz0 + dz; if (!g.navOk(sx, sz)) continue; const c = g.clear[g.si(sx, sz)]; if (c === undefined || c < 1.7 || c > 4) continue;
    const x = (sx + 0.5) * SS, z = (sz + 0.5) * SS, w = way(x, z); if (w > 15 || w > Math.hypot(x - me.x, z - me.z) * 3 + 3 || atLifts(x, z) || kept(x, z) || failed({ x, z })) continue;
    const same = inRoom(x, z); if (towards(x, z, w, same) || doors.some((d) => Math.hypot(d.mid.x - x, d.mid.z - z) < 1.7)) continue;
    if (HIDING.spots.some((h) => h.level === L && h.front && Math.hypot(h.front.x - x, h.front.z - z) < 1.2)) continue; // (not in front of somewhere you might want)
    let shut = 0; for (let k = 0; k < 8; k++) { const b = k * Math.PI / 4; if (g.losBlocked(x, 0.6, z, x + Math.cos(b) * 1.5, 0.6, z + Math.sin(b) * 1.5)) shut++; } if (shut < 2) continue;
    const v = pa.memory.hideVerdict(L, x, z); if (v.bad) { pa.hideAvoided = true; continue; }
    cands.push({ x, z, w, same, ok: v.ok, s: shut - w * 0.15 + v.ok * 2 });
  }
  cands.sort((b, c) => c.s - b.s);
  const best = (same, most) => {
    const list = []; for (const c of cands) { if (c.same !== same || list.some((q) => dist(q, c) < 0.9)) continue; list.push(c); if (list.length >= 36) break; }
    // what he'd show from: round the room (every metre or so), and from its doors above all. Down on his haunches he comes to 1.1 m
    for (const c of list) {
      const sees = (x, z) => !f.grid.losBlocked(x, 1.6, z, c.x, 0.95, c.z, { ignoreDyn: true }) || !f.grid.losBlocked(x, 1.6, z, c.x, 0.5, c.z, { ignoreDyn: true }); let n = 0, k = 0; c.sees = sees;
      for (let v = -7; v <= 7; v++) for (let u = -7; u <= 7; u++) { const x = c.x + u * 1.25, z = c.z + v * 1.25, r = Math.hypot(x - c.x, z - c.z); if (r > 9 || r < 1 || !g.navOk(Math.floor(x / SS), Math.floor(z / SS)) || (same ? room(x, z) : way(x, z)) > 1e8) continue; n++; if (sees(x, z)) k++; }
      c.door = 0; for (const d of doors) if (dist(d.mid, c) < 13) for (const s of [-0.5, 0.5]) { const x = d.mid.x + (d.axis === 'x' ? 0 : s), z = d.mid.z + (d.axis === 'x' ? s : 0); if (sees(x, z)) { c.door = 1; break; } }
      c.show = n ? k / n : 1; c.v = -c.show * 11 - c.door * 2.5 - c.w * 0.22 + c.ok * 2 + (T ? Math.min(12, away(c.x, c.z)) * 0.15 - (sees(T.x, T.z) ? 5 : 0) : 0);
    }
    list.sort((b, c) => c.v - b.v); let n = 0;
    for (const c of list) {
      if (c.show > most || ++n > 5) continue;
      // (somewhere else: by that room, not by this one)
      if (!same) { const R = walkFrom(pa, g, c, 9, doors); let q = 0, k = 0; for (let v = -7; v <= 7; v++) for (let u = -7; u <= 7; u++) { const x = c.x + u * 1.25, z = c.z + v * 1.25, l = Math.hypot(x - c.x, z - c.z); if (l > 9 || l < 1 || !g.navOk(Math.floor(x / SS), Math.floor(z / SS)) || R(x, z) > 1e8) continue; q++; if (c.sees(x, z)) k++; } if (q && k / q > most) continue; }
      if (goes(c.x, c.z, same)) return { x: c.x, z: c.z, ok: c.ok, show: c.show }; }
    return null;
  };
  return best(true, 0.5) || take(false) || best(false, 0.5) || best(true, 0.7);
}

// nowhere to hide: then at least out of the doorway, and out of its sight if he knows where it is, in the room he's in. { x, z } or null: here will do
export function asideOf(pa) {
  const f = pa.zone && pa.zone.floor; if (!f) return null; const g = pa.kg, me = pa.pos, doors = pa.doors(), T = knownOf(pa), room = walkFrom(pa, g, me, 7, doors.filter((d) => dist(d.mid, me) > 0.7)), its = T ? dist(T, me) : 0;
  const bad = (x, z) => doors.some((d) => Math.hypot(d.mid.x - x, d.mid.z - z) < 1.4) * 3 + atLifts(x, z) * 3 + (T && [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([a, b]) => !f.grid.losBlocked(T.x, 1.8, T.z, x + a, 0.8, z + b)) ? 4 : 0), b0 = bad(me.x, me.z); if (!b0) return null;
  let best = null, v = b0 - 0.5; for (let dz = -30; dz <= 30; dz += 2) for (let dx = -30; dx <= 30; dx += 2) {
    const sx = Math.floor(me.x / SS) + dx, sz = Math.floor(me.z / SS) + dz; if (!g.navOk(sx, sz)) continue; const x = (sx + 0.5) * SS, z = (sz + 0.5) * SS, w = room(x, z); if (w > 6 || T && Math.hypot(T.x - x, T.z - z) < its - 0.8) continue;
    const c = g.clear[g.si(sx, sz)], q = bad(x, z) + w * 0.3 + (c > 3 ? 0.6 : 0); if (q < v) { v = q; best = { x, z }; } }
  return best && g.findPath(me.x, me.z, best.x, best.z, 20000) ? best : null;
}

// ---------------- in, and out ----------------
const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
// where his feet come to rest in there, and how far up off the floor (it has a floor of its own)
function seatOf(s) {
  if (s.seat) return s.seat; const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), h = s.hit, kind = POSE[s.kind]; // (f: on into it)
  // under a desk he's along it, shoulders between its open side and its panel, his head to one end
  if (kind === 'tuck') { const out = (s.open - 0.17) / 2, yaw = s.yaw + Math.PI / 2, b = 0.39; return (s.seat = { x: s.at.x - fx * out + Math.sin(yaw) * b, z: s.at.z - fz * out + Math.cos(yaw) * b, y: 0, yaw }); }
  // stood in a closet: further back than you, for the sake of his knees
  const d = (fz > 0.5 ? s.at.z - h[2] : fz < -0.5 ? h[5] - s.at.z : fx > 0.5 ? s.at.x - h[0] : h[3] - s.at.x) - 0.09, k = kind === 'stand' ? Math.max(0, 0.318 - d) : 0;
  return (s.seat = { x: s.at.x + fx * k, z: s.at.z + fz * k, y: kind === 'stand' ? Math.min(0.065, h[4] - 1.915) : 0, yaw: s.yaw });
}
// he's stood in front of it: in he gets. hurry: with something on his heels
export function getIn(pa, s, hurry = false) {
  if (!shutIn(s) || !fits(s)) return false;
  s.taken = 'clyde'; s.rate = hurry ? 4.5 : 3;
  pa.nook = { s, st: 'in going', t: 0, pace: hurry ? 0.75 : 1, pose: POSE[s.kind], k: 0, x0: pa.pos.x, z0: pa.pos.z, yaw0: pa.yaw, did: 0 }; pa.path = null; pa.goal = null;
  G.noiseSrc = 'partner'; G.noise(s.mid.x, s.y, s.mid.z, hurry ? (s.door ? 16 : 7) : 4.5, 'hide'); G.noiseSrc = null;
  emit('clyde:hide', { spot: s }); return true;
}
function getOut(pa, pace = 1) {
  const n = pa.nook, s = n.s, p = G.player, g = s.floor.grid; if (n.st === 'out going') return;
  // in front of it; you're stood there, and it's out past you, to whichever side there's floor
  let to = { x: s.front.x, z: s.front.z }; if (p.zone === pa.zone && dist(p.pos, to) < 0.85) {
    const fx = (s.front.x - s.at.x), fz = (s.front.z - s.at.z), l = Math.hypot(fx, fz) || 1, rx = fz / l, rz = -fx / l; let bd = -1;
    for (const k of [0.75, -0.75, 1, -1, 1.25, -1.25]) for (const b of [0, -0.2, 0.35]) { const q = { x: s.front.x + rx * k + fx / l * b, z: s.front.z + rz * k + fz / l * b }, d = Math.min(1.1, dist(q, p.pos)); if (d > bd + 0.05 && g.walkLine(s.front.x, s.front.z, q.x, q.z)) { bd = d; to = q; } }
  }
  Object.assign(n, { st: 'out going', t: 0, pace, x0: pa.pos.x, z0: pa.pos.z, yaw0: pa.yaw, to, did: 0 }); s.rate = pace < 1 ? 5 : 3;
  G.noiseSrc = 'partner'; G.noise(s.mid.x, s.y, s.mid.z, 4.5, 'hide'); G.noiseSrc = null;
}
// out of it, with nothing shown: put somewhere else, or it has hold of him
export function dropNook(pa) { const n = pa.nook; if (!n) return; n.s.taken = null; n.s.rate = 0; if (!n.s.broken && !n.s.tearing) n.s.want = n.s.rest; pa.nook = null; }
// back in it at once (a saved game)
export function putIn(pa, id) {
  const s = HIDING.spots.find((q) => q.id === id); if (!s || !shutIn(s) || !fits(s) || s.level !== pa.level) return false;
  const q = seatOf(s); s.taken = 'clyde'; pa.nook = { s, st: 'in', t: 0, pace: 1, pose: POSE[s.kind], k: 1, x0: q.x, z0: q.z, yaw0: q.yaw, did: 9 }; pa.pos.x = q.x; pa.pos.z = q.z; pa.pos.y = s.y; pa.yaw = q.yaw; pa.vel.set(0, 0); pa.speed = 0; if (s.set) { s.want = null; s.set(s.k = s.shut || 0); } return true;
}
// you want the one he's in: it's yours. He's out as fast as he can, and finds himself another
export function giveUp(pa, s) { const n = pa.nook; if (!n || n.s !== s) return false; if (n.st !== 'out going') { getOut(pa, 0.72); n.yield = true; pa.say('hideYours', { now: true }); } return true; }

// a frame of it. true: that's all he's doing
export function nookStep(pa, dt) {
  const n = pa.nook, s = n.s, q = seatOf(s), face = yawTo(s.front, s.at); pa.vel.set(0, 0); pa.speed = 0; pa.moving = false; pa.stuckT = 0; pa.crouching = n.pose === 'tuck'; pa.crouchT = 0; pa.stamina = Math.min(1, pa.stamina + dt / 3);
  n.t += dt; const t = n.t / n.pace, u = (a, b) => smooth(clamp((t - a) / (b - a), 0, 1)), move = (x, z) => { const m = Math.hypot(x - pa.pos.x, z - pa.pos.z); pa.phase += m * 3.2; pa.speed = Math.min(1.2, m / Math.max(dt, 1e-3)); pa.pos.x = x; pa.pos.z = z; };
  const once = (k, at, fn) => { if (n.did === k && t >= at) { n.did++; fn(); } }, step = () => { G.noiseSrc = null; pa.crouching = true; pa.footstep(); };
  if (n.st === 'in going') {
    // the door, a turn, back into it, and the door after him
    const door = s.door && s.rest < 0.6, a = Math.max(door ? 0.34 : 0.04, Math.hypot(n.x0 - s.front.x, n.z0 - s.front.z) / 1.1), low = n.pose === 'tuck', b = a + 0.3, c = b + Math.max(0.45, dist(s.front, q) / (low ? 1.5 : 1.9));
    once(0, 0, () => { if (door) { s.want = 1; latch(s, 'Open'); } }); once(1, b + 0.08, step); once(2, c - 0.14, step); once(3, c - 0.05, () => { if (s.door) s.want = s.shut || 0; }); once(4, c + 0.16, () => { latch(s, 'Shut'); });
    pa.yaw = t < a ? dampAngle(pa.yaw, face, 12 / n.pace, dt) : dampAngle(pa.yaw, q.yaw, 13 / n.pace, dt);
    n.reach = s.door ? Math.max(u(0, 0.12) * (1 - u(a, a + 0.15)) * (door ? 1 : 0), u(c - 0.2, c - 0.05) * (1 - u(c + 0.2, c + 0.4))) : 0;
    const e = u(0, a), v = u(b - 0.06, c); move(lerp(lerp(n.x0, s.front.x, e), q.x, v), lerp(lerp(n.z0, s.front.z, e), q.z, v)); n.k = low ? u(a + 0.05, b + 0.3) : u(b, c); n.in = v;
    if (t >= c + 0.42) { n.st = 'in'; n.t = 0; n.k = 1; n.in = 1; n.reach = 0; pa.yaw = q.yaw; move(q.x, q.z); pa.speed = 0; if (s.set) { s.want = null; s.set(s.k = s.shut || 0); } }
    return true;
  }
  if (n.st === 'in') {
    pa.pos.x = q.x; pa.pos.z = q.z; pa.yaw = q.yaw; n.k = n.in = 1; n.reach = 0;
    // told something else, or it has gone quiet
    if (!s.tearing && !s.broken && G.state === 'play' && !(pa.mode === 'wait' && pa.hideHere)) getOut(pa, pa.tense > 0.5 ? 0.75 : 1);
    return true;
  }
  const door = s.door, D1 = Math.hypot(n.x0 - s.front.x, n.z0 - s.front.z), D2 = dist(s.front, n.to), f1 = D1 / (D1 + D2 * 0.8), a = door ? 0.2 : 0, c = a + Math.max(0.5, (D1 + D2 * 0.8) / (n.pose === 'tuck' ? 1.7 : 2.2)), v = u(a, c);
  once(0, 0, () => { if (door) { s.want = 1; latch(s, 'Open'); } }); once(1, a + 0.12, step); once(2, c - 0.08, step);
  // (by way of the front of it: round the door's edge, not through it)
  const k = Math.min(1, v / f1), h = f1 > 0.98 ? 0 : clamp((v - f1) / (1 - f1), 0, 1), x = lerp(lerp(n.x0, s.front.x, k), n.to.x, h), z = lerp(lerp(n.z0, s.front.z, k), n.to.z, h); move(x, z); n.in = 1 - v; n.k = n.pose === 'tuck' ? 1 - u(a + 0.25, c + 0.1) : 1 - v; n.reach = door ? u(0, 0.1) * (1 - u(a + 0.1, a + 0.3)) : 0;
  if (t < c + 0.08) return true;
  const y = n.yield; dropNook(pa); pa.path = null;
  if (y) { pa.coverFailed = [{ x: s.front.x, z: s.front.z }]; pa.hideTries = 0; const w = pickHide(pa, { not: s, avoid: { x: s.front.x, z: s.front.z, r: 1.2 } }); if (w) { pa.setMode('hide'); pa.goal = w; } else { pa.setMode('wait'); pa.hideHere = true; } }
  return false;
}

// how he holds himself in there, laid over whatever he'd be doing otherwise (partner.js, animate)
export function posed(pa) {
  const n = pa.nook; if (!n) return; const k = n.k, L = (a, b) => lerp(a, b, k), set = (hipY, hip, knee, ankle, torso, head, sh, el, shz, splay = 0) => {
    pa.hips.position.y = L(pa.hips.position.y, hipY); pa.hips.rotation.z *= 1 - k;
    for (const q of pa.legs) { q.hip.rotation.x = L(q.hip.rotation.x, hip); q.hip.rotation.z = k * splay * q.s; q.knee.rotation.x = L(q.knee.rotation.x, knee); q.ankle.rotation.x = L(q.ankle.rotation.x, ankle); }
    pa.torso.rotation.x = L(pa.torso.rotation.x, torso); pa.torso.rotation.y *= 1 - k; pa.head.rotation.x = L(pa.head.rotation.x, head + pa.headPitch * 0.3); pa.head.rotation.y *= 1 - k * 0.75; pa.head.rotation.z *= 1 - k;
    for (const q of pa.arms) { q.sh.rotation.x = L(q.sh.rotation.x, sh); q.sh.rotation.z = L(q.sh.rotation.z, q.s * shz); q.el.rotation.x = L(q.el.rotation.x, el); }
  };
  if (n.pose === 'stand') set(0.85, 0.5, -1.02, 0.52, 0, 0, 0.0, 0.12, 0.0);
  else if (n.pose === 'sit') set(0.55, 1.6, -1.6, 0, -0.2, 0.1, 0.55, 0.9, 0.0);
  else set(0.15, 2.5, -2.9, 0.42, -1.12, -0.34, 0.9, 2.0, -0.02, 0.32);
  // a hand out to the door
  if (n.reach > 0) { const r = n.reach, q = pa.arms[1]; q.sh.rotation.x = lerp(q.sh.rotation.x, 1.15, r); q.el.rotation.x = lerp(q.el.rotation.x, 0.45, r); }
}
export const nookLift = (pa) => (pa.nook ? seatOf(pa.nook.s).y * smooth(clamp((pa.nook.in || 0) * 1.6 - 0.3, 0, 1)) : 0);
void angDiff;
