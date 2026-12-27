// The first part of the night, before you've seen it properly: it doesn't want to be seen. It goes by its ears (and by
// your light, on the walls), and is gone by a way you can't see before you get there. What you have of it is what that
// leaves: steps somewhere, a door moving, a door left open. It only ever walks, as always; if you do come on it, or
// it has nowhere left to go, it's really there, and as dangerous as ever.
//
// When this ends: the power comes on, and about a minute later (Brain.shy). Being caught sight of before that doesn't
// make it any bolder. After it, it follows you about and lets you have one look, from a distance; from the second one
// on, or once you've been on two of the upper floors, it hunts.
import { LIFT as LIFT_FLOORS, LIFT_TOP, TOP, BASEMENT } from '../world/tower.js';
import { G } from '../game/state.js';
import { STAIRS, stairAt, nearestStair } from '../world/mapdraw.js';
import { clamp, damp } from '../util.js';
import { drawBack, fresh, leanTo } from './leave.js';
import { ground } from './ground.js';

const SS = 0.2, LAND = [24.5, 12.85];
const LIFT = new Set(LIFT_FLOORS);
const rand = (a, b) => a + Math.random() * (b - a);
const inStair = (x, z) => stairAt(x, z, 0.05);
// the stairwells that come out on this floor, and how far a point is from one's door (on the floor's side)
const wells = (L) => STAIRS.filter((s) => s.well && s.has(L) && s.door(L));
const toDoor = (s, x, z) => Math.hypot(x - s.floorPt[0], z - s.floorPt[1]);
// which stairwell someone it knows of is in
const wellOf = (q) => (q.where === 'stair' ? q.stair || nearestStair(q.x, q.z) : null);

// ---------- what it can tell ----------
// a sound too faint to know what it was, but enough to know someone is there and about where: in an empty building at
// night, listening for nothing else, it hears a walk from most of a floor away; someone creeping only when they're near
export function faint(B, n) {
  const mo = B.mo, me = B.myPlace(), nStair = inStair(n.x, n.z) && n.kind !== 'door', far = n.r * 3.5 + 2;
  const flat = Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z);
  if (me.where === 'shaft') return false;
  if (n.kind === 'pipes') return true; // (the lines go up through every floor)
  const st = nearestStair(n.x, n.z);
  // in one stairwell it hears that one, and what goes on outside its doors; the other is a building away
  if (me.where === 'stair') return st === me.stair && (nStair || toDoor(st, n.x, n.z) < 6) ? Math.hypot(flat, (n.y - mo.pos.y) * 0.7) < n.r * 3 + 2 : false;
  if (nStair) {
    // through this floor's door to that stairwell
    const sd = st.door(mo.level), k = sd && sd.openAmt > 0.3 ? 1 : 0.6; if (!sd) return false;
    return Math.abs(n.y - mo.pos.y) < 7 && toDoor(st, mo.pos.x, mo.pos.z) + Math.abs(n.y - mo.pos.y) * 2 < far * k;
  }
  if (n.level === mo.level) return flat < Math.min(45, far);
  // overhead, or underneath
  return Math.abs(n.level - mo.level) === 1 && n.r >= 4 && flat < n.r * 1.3;
}
// your light, where it falls on something it can see: someone is coming, from about there
function glow(B) {
  const mo = B.mo, fl = G.flashlight, p = G.player, f = mo.floor;
  if (!f || B.where !== 'floor' || !fl.on || !(fl.level > 0.5) || !p.zone || p.zone.kind !== 'floor' || p.zone.level !== mo.level) return false;
  const h = B.headPos(B._gv || (B._gv = mo.pos.clone())), fc = B.facing();
  for (const a of [0, -0.3, 0.3]) {
    const c = Math.cos(a), s = Math.sin(a), dx = fl.dir.x * c - fl.dir.z * s, dz = fl.dir.x * s + fl.dir.z * c;
    const hit = f.grid.raycast(fl.pos.x, fl.pos.y - f.y, fl.pos.z, dx, fl.dir.y, dz, 24); if (!hit || hit.t < 0.65) continue;
    const t = hit.t - 0.25;
    const x = fl.pos.x + dx * t, y = fl.pos.y + fl.dir.y * t, z = fl.pos.z + dz * t, ex = x - h.x, ez = z - h.z, d = Math.hypot(ex, ez);
    if (d > 26 || (d > 5 && (Math.sin(fc) * ex + Math.cos(fc) * ez) / d < -0.35)) continue;
    if (!f.grid.losBlocked(h.x, h.y - f.y, h.z, x, y - f.y, z)) return true;
  }
  return false;
}
// two pairs of feet don't sound alike (one of them is metal), so it keeps track of each of you
export function sense(B, noises, dt) {
  const K = B.k, p = G.player, N = K.near || (K.near = {});
  for (const n of noises) {
    if ((n.kind === 'pipes' || n.kind === 'generator') && !G.flag('power')) drawn(B, n);
    const st = n.kind !== 'door' ? inStair(n.x, n.z) : null, e = clamp(Math.hypot(n.x - B.mo.pos.x, n.z - B.mo.pos.z) * 0.12, 0.3, 3.5), who = n.src === 'partner' ? 'partner' : 'player', q = N[who];
    const x = n.x + rand(-e, e) * 0.5, z = n.z + rand(-e, e) * 0.5, dtq = q && q.level === n.level && q.where === (st ? 'stair' : 'floor') && wellOf(q) === st ? n.t - q.t : 0;
    const v = dtq > 0.2 && dtq < 4 ? [clamp((x - q.x) / dtq, -4.5, 4.5), clamp((z - q.z) / dtq, -4.5, 4.5)] : q && dtq <= 0.2 && dtq > 0 ? [q.vx, q.vz] : [0, 0];
    N[who] = { who, where: st ? 'stair' : 'floor', stair: st, level: n.level, x, y: n.y, z, t: G.t, vx: damp(q ? q.vx : 0, v[0], 2, 0.5), vz: damp(q ? q.vz : 0, v[1], 2, 0.5), how: 'heard' };
  }
  if ((B.glowT = (B.glowT || 0) - dt) <= 0) {
    B.glowT = 0.2;
    if (B.seeP) N.player = { who: 'player', where: p.zone && p.zone.kind === 'floor' ? 'floor' : 'stair', level: B.myPlace().level, x: p.pos.x, y: p.pos.y, z: p.pos.z, t: G.t, vx: p.vel.x, vz: p.vel.y, how: 'seen' };
    // breathing, clothes: a few steps off, however quietly they go
    else if (B.where === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === B.mo.level && Math.hypot(p.pos.x - B.mo.pos.x, p.pos.z - B.mo.pos.z) < 5 && !B.mo.blockedTo(p.pos)) N.player = { who: 'player', where: 'floor', level: B.mo.level, x: p.pos.x, y: p.pos.y, z: p.pos.z, t: G.t, vx: p.vel.x, vz: p.vel.y, how: 'heard' };
    // the stairwell carries even that: a flight or so
    else if (B.where === 'stair' && p.zone && (inStair(p.pos.x, p.pos.z) === B.stair || toDoor(B.stair, p.pos.x, p.pos.z) < 3) && Math.hypot(p.pos.x - B.mo.pos.x, (p.pos.y - B.mo.pos.y) * 1.3, p.pos.z - B.mo.pos.z) < 9) N.player = { who: 'player', where: inStair(p.pos.x, p.pos.z) ? 'stair' : 'floor', level: Math.round(p.pos.y / 4), x: p.pos.x, y: p.pos.y, z: p.pos.z, t: G.t, vx: p.vel.x, vz: p.vel.y, how: 'heard' };
    else if (glow(B)) N.player = { who: 'player', where: 'floor', level: B.mo.level, x: p.pos.x + rand(-2, 2), y: p.pos.y, z: p.pos.z + rand(-2, 2), t: G.t, vx: p.vel.x, vz: p.vel.y, how: 'light' };
    if (B.seePa) { const a = G.partner; N.partner = { who: 'partner', where: 'floor', level: B.mo.level, x: a.pos.x, y: a.pos.y, z: a.pos.z, t: G.t, vx: 0, vz: 0, how: 'seen' }; }
  }
}
// everyone it knows of, freshest first: what it has seen or heard itself, or found (a door left open)
function known(B, maxAge = 25) {
  const N = B.k.near || {}, b = B.k.belief, out = [];
  if (N.player) out.push(N.player);
  if (N.partner) out.push(N.partner);
  if (b && !out.some((q) => q.who === b.who && q.t >= b.t - 1)) out.push(b);
  return out.filter((q) => G.t - q.t < maxAge).sort((a, c) => c.t - a.t);
}
export function threat(B, maxAge) { return known(B, maxAge)[0] || null; }
// the ones that matter to it, where it is now
function threats(B) { return known(B).filter((q) => concerns(B, q)); }
// does it matter to it, where it is now
function concerns(B, q) {
  const me = B.myPlace();
  if (me.where === 'shaft') return false;
  const w = wellOf(q), dy = Math.abs((w ? q.y ?? q.level * 4 : q.level * 4) - B.mo.pos.y);
  if (me.where === 'stair') return w ? w === me.stair && dy < 14 : dy < 5 && toDoor(me.stair, q.x, q.z) < 14;
  return w ? w.has(me.level) && dy < 5 : q.level === me.level;
}

// ---------- where to be instead ----------
// how far (in steps of 0.2 m) every part of the floor is from here, on foot
const QX = { q: null };
function distances(f, from, theirs, out) {
  const g = f.grid, N = g.SW * g.SH, W = g.SW;
  if (!out || out.length !== N) out = new Uint16Array(N);
  out.fill(65535);
  if (!QX.q || QX.q.length < N) QX.q = new Int32Array(N);
  const q = QX.q, shut = new Set();
  // a door that's locked to them (it isn't, to it)
  if (theirs && f._doorMap) for (const [k, d] of f._doorMap) if (d.lock && !d.isOpen) { const c = k.indexOf(','); shut.add(g.ci(+k.slice(0, c), +k.slice(c + 1))); }
  if (g.navPrep) g.navPrep();
  const X = g.sx0, Z = g.sz0; let a = 0, b = 0;
  for (const o of from) { const s = g.nearestWalkable(o.x, o.z, 2), i = s ? g.si(s[0], s[1]) : -1; if (i >= 0 && out[i]) { out[i] = 0; q[b++] = i; } }
  while (a < b) {
    const c = q[a++], cx = c % W + X, cz = ((c / W) | 0) + Z, d = out[c] + 1;
    for (let k = 0; k < 4; k++) {
      const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = cz + (k === 2 ? 1 : k === 3 ? -1 : 0), i = (nz - Z) * W + nx - X;
      if (!g.navOk(nx, nz) || out[i] !== 65535) continue;
      if (shut.size && shut.has(g.ci(Math.floor(nx / 5), Math.floor(nz / 5)))) continue;
      out[i] = d; q[b++] = i;
    }
  }
  return out;
}
const at = (f, D, x, z) => { const w = f.grid.nearestWalkable(x, z, 1); return w ? D[f.grid.si(w[0], w[1])] * SS : 1e5; };
// the same, as a function of a place (for the brain, later in the night)
export function distancesFrom(B, from, theirs = false) { const f = B.mo.floor, k = theirs ? 'dQ' : 'dP', D = B[k] = distances(f, from, theirs, B[k]); return (x, z) => at(f, D, x, z); }
// the places they could be looking from within the next few seconds: where they are, and round about as far as they
// could have walked, more of it the way they're going
function eyes(f, Q, D) {
  const g = f.grid, out = [], c = B0.cands;
  for (const q of Q) {
    const v = Math.hypot(q.vx || 0, q.vz || 0), R = clamp(6 + v * 1.2 + (G.t - q.t) * 1.2, 6, 15), top = out.length + (Q.length > 1 ? 9 : 14);
    out.push([q.x, q.z, 3]);
    // where they'll be, going on as they are
    if (v > 0.5) for (const k of [1.2, 2.4]) { const w = g.nearestWalkable(q.x + q.vx * k, q.z + q.vz * k, 1); if (w) out.push([(w[0] + 0.5) * SS, (w[1] + 0.5) * SS, 2]); }
    for (let n = 0; n < 90 && out.length < top; n++) {
      const s = c[(Math.random() * c.length) | 0], dx = s[0] - q.x, dz = s[1] - q.z, l = Math.hypot(dx, dz); if (l > R * 1.3) continue;
      const ahead = v > 0.4 ? (dx * q.vx + dz * q.vz) / (l * v || 1) : 0;
      if (D[g.si(Math.floor(s[0] * 5), Math.floor(s[1] * 5))] * SS < R * (1 + ahead * 0.5)) out.push([s[0], s[1], 1 + ahead * 0.6]);
    }
  }
  return out;
}
// anyone on the stairs is about to come in by that stairwell's door
const comingIn = (Q) => Q.map((q) => { const w = wellOf(q); return w ? { ...q, x: w.floorPt[0], z: w.floorPt[1], vx: 0, vz: 0 } : q; });
// the stairs it would rather not take: any that someone it knows of is in, or by the door of, or was a moment ago
export function shun(B) {
  const Q = known(B, 40);
  return (s) => { let c = 0; for (const q of Q) { const w = wellOf(q), old = (G.t - q.t) / 40; if (w ? w === s : toDoor(s, q.x, q.z) < 9 && nearestStair(q.x, q.z) === s) c = Math.max(c, 120 * (1 - old)); } return c; };
}
const B0 = { cands: null };
function exposure(f, E, x, z) {
  let s = 0, w = 0;
  for (const e of E) { w += e[2]; if (!f.grid.losBlocked(e[0], 1.6, e[1], x, 1.5, z, { ignoreDyn: true }) || !f.grid.losBlocked(e[0], 1.6, e[1], x, 2.2, z, { ignoreDyn: true })) s += e[2]; }
  return s / w;
}
// how much of its floor can see this spot (0: a nook, 1: the middle of everything)
function open(B, level, c) {
  const M = B.openM || (B.openM = new Map()), k = level * 1e6 + Math.floor(c[0] * 5) * 1000 + Math.floor(c[1] * 5);
  let v = M.get(k); if (v !== undefined) return v;
  const f = G.world.floors.get(level), C = B.mo.candidates(level).all; let n = 0, s = 0;
  for (let i = 7; n < 24 && i < C.length * 3; i += 97) { const q = C[i % C.length], d = Math.hypot(q[0] - c[0], q[1] - c[1]); if (d > 24 || d < 2) continue; n++; if (!f.grid.losBlocked(q[0], 1.6, q[1], c[0], 1.6, c[1], { ignoreDyn: true })) s++; }
  M.set(k, v = n ? s / n : 1); return v;
}
// somewhere to go to ground on a floor: a corner little of it can see, not by the stairs or the lifts
export function nook(B, level, tries = 26) {
  const C = B.mo.candidates(level).all, mo = B.mo, W = wells(level); let best = null, bs = -1e9;
  for (let n = 0; n < tries; n++) {
    const c = C[(Math.random() * C.length) | 0]; if (!c) continue;
    const dS = Math.min(...W.map((s) => toDoor(s, c[0], c[1])), 99), here = level === mo.level ? Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z) : 0;
    const sc = -open(B, level, c) * 5 + Math.min(dS, 14) * 0.12 - Math.max(0, here - 18) * 0.08 + Math.random();
    if (sc > bs) { bs = sc; best = c; }
  }
  return best && { where: 'floor', level, x: best[0], z: best[1] };
}
// on the stairs, with someone there: off them by the nearest door that isn't past them, to somewhere quiet on that floor
export function offTheStairs(B, at) {
  const st = B.stair, y = B.mo.pos.y, up = y - at.y > 0.3 ? 1 : y - at.y < -0.3 ? -1 : 0, ok = (l) => { const d = st.has(l) && st.door(l); return d && d.monsterOk !== false && !(Math.abs(at.y - l * 4) < 1.5 && toDoor(st, at.x, at.z) < 5); };
  const near = [...G.world.floors.keys()].filter(ok).sort((a, b) => Math.abs(a * 4 - y) - Math.abs(b * 4 - y)), L = near.find((l) => !up || (l * 4 - y) * up > -0.5) ?? near[0];
  return L === undefined ? null : nook(B, L, 14);
}
// which other floor to go off to (st: by that stairwell, so one that it goes to)
function otherFloor(B, L, st = null) {
  const me = B.myPlace().level, K = B.k; let best = null, bs = -1e9;
  for (const q of G.world.floors.keys()) {
    if (q === L || q >= TOP || (q === me && B.where === 'floor') || (st && !st.has(q))) continue;
    const d = Math.abs(q - me), s = K.floorSeen.get(q), sc = -d * 0.22 + (s !== undefined && G.t - s < 90 ? -1.5 : 0) + Math.random() * 1.6;
    if (sc > bs) { bs = sc; best = q; }
  }
  return best;
}

// going there, along the way it would walk: is it in anyone's sight, or cutting across in front of them
function wayThere(f, E, mine, their, late, x, z, calm) {
  const g = f.grid, W = g.SW, w = g.nearestWalkable(x, z, 1); if (!w) return 1;
  let i = g.si(w[0], w[1]), n = 0, bad = 0, k = 0;
  while (mine[i] > 0 && n++ < 400) {
    let b = i; for (const j of [i + 1, i - 1, i + W, i - W]) if (mine[j] < mine[b]) b = j;
    if (b === i) break; i = b;
    if (n % 9) continue;
    const m = mine[i] * SS, t = their[i] * SS - late; if (m < 0.8) break;
    k++; if (calm ? t < 5 : m * 0.7 + 1.5 > t) bad += 1.5; else { const q = g.sOf(i); bad += exposure(f, E, (q[0] + 0.5) * SS, (q[1] + 0.5) * SS); }
  }
  return k ? bad / k + Math.min(bad, 4) * 0.25 : 0;
}
// the way out: {dest, legs?, why, cornered}. A spot here they can't see from anywhere they'll be in the next moments and
// that it gets to well before they could, or off this floor altogether, by the stairs or up the lift shaft
// restless: it has lain here long enough (you've settled on its floor): it moves on, off the floor if it can
function wayOut(B, Q, restless = false) {
  const mo = B.mo, f = mo.floor, g = f.grid, cands = mo.candidates(mo.level).all, W = g.SW; B0.cands = cands;
  const T = comingIn(Q), late = clamp((G.t - Q[0].t) * 1.2, 0, 8), taken = new Set(Q.map(wellOf));
  const mine = B.dM = distances(f, [mo.pos], false, B.dM), their = B.dT = distances(f, T, true, B.dT), E = eyes(f, T, their);
  const near = at(f, their, mo.pos.x, mo.pos.z) - late;
  // someone who isn't going anywhere won't be at the stairs before it just because they're nearer: then it only has to
  // go unseen, and not right past them
  const calm = restless && Q.every((q) => !wellOf(q) && Math.hypot(q.vx || 0, q.vz || 0) < 0.6);
  const ok = (m, t) => (calm ? t > 7 : m * 0.85 + 2.5 < t - late);
  let list = [];
  const tryIt = (x, z, m, t, extra, o) => { list.push([-exposure(f, E, x, z) * 7 - m * 0.06 + Math.min(t, 30) * 0.1 + extra + Math.random() * 0.4, x, z, o]); };
  for (let n = 0, k = 0; n < 130 && k < 34; n++) {
    const c = cands[(Math.random() * cands.length) | 0], i = g.si(Math.floor(c[0] * 5), Math.floor(c[1] * 5)), m = mine[i] * SS, t = their[i] * SS;
    if (m > 45 || !ok(m, t) || t < 11 || (restless && m < 9)) continue;
    k++; tryIt(c[0], c[1], m, t, -open(B, mo.level, c) * 1.5, { dest: { where: 'floor', level: mo.level, x: c[0], z: c[1] }, why: 'out of their way, on this floor' });
  }
  // off the floor: better, when they're this near, or have been about here a while
  const leave = (near < 30 ? 3.5 : 1.8) + (restless ? 4 : 0);
  // by either stairwell, but not the one they're in: there it would only meet them
  for (const st of wells(mo.level)) {
    if (taken.has(st) || st.door(mo.level).monsterOk === false) continue;
    const [sx, sz] = st.floorPt, ms = at(f, mine, sx, sz), ts = at(f, their, sx, sz); if (!ok(ms + 2, ts)) continue;
    const L2 = otherFloor(B, mo.level, st), to = L2 !== null && nook(B, L2, 14);
    if (to) tryIt(sx, sz, ms, Math.max(ts, 20), leave, { dest: to, via: st, why: 'off this floor, by stairwell ' + st.id });
  }
  const ml = at(f, mine, LAND[0], LAND[1]), tl = at(f, their, LAND[0], LAND[1]), el = G.world.elev;
  if (LIFT.has(mo.level) && !(el && Math.abs(el.y - mo.pos.y) < 5) && ok(ml + 8, tl)) {
    const L3 = [...LIFT].filter((l) => l !== mo.level && l < LIFT_TOP && !Q.some((q) => q.level === l) && G.world.floors.has(l)).sort((a, b) => Math.abs(a - mo.level) - Math.abs(b - mo.level) + rand(-1, 1))[0];
    const up = L3 !== undefined && nook(B, L3, 14), legs = up && B.shaftLegs({ level: mo.level }, up, () => true);
    if (legs) tryIt(LAND[0], LAND[1], ml, Math.max(tl, 20), leave - 0.5, { dest: up, legs, why: 'off this floor, up the lift shaft' });
  }
  const pick = () => {
    let best = null, bs = -1e9;
    list.sort((a, b) => b[0] - a[0]);
    for (const c of list.slice(0, 9)) { const w = wayThere(f, E, mine, their, late, c[1], c[2], calm), sc = c[0] - w * 6; if (restless && w > 0.45) continue; if (sc > bs) { bs = sc; best = c[3]; } }
    return best && { ...best, near };
  };
  if (list.length || restless) return pick();
  // nothing it can get to first: the least bad corner, and still
  for (let n = 0; n < 60; n++) {
    const c = cands[(Math.random() * cands.length) | 0], i = g.si(Math.floor(c[0] * 5), Math.floor(c[1] * 5)), m = mine[i] * SS, t = their[i] * SS;
    if (m > 14 || m > t + 1) continue;
    tryIt(c[0], c[1], m, t, 0, { dest: { where: 'floor', level: mo.level, x: c[0], z: c[1] }, why: 'nowhere left to go: into a corner', cornered: true });
  }
  return list.length ? pick() : null;
}

// ---------- deciding ----------
// the two of you have all but walked into each other round a corner, you weren't coming at it, and it has somewhere to go:
// it goes (once: stay on it and it takes you, as it would any time)
export function slipsBy(B) {
  const K = B.k;
  if ((B.pApproach || 0) > 0.6 || (B.plan === 'avoid' && (B.pd.cornered || B.planT > 1.5))) return false;
  if (B.plan !== 'avoid' && G.t - (K.slipT ?? -1e9) < 30) return false;
  if (B.plan !== 'avoid') K.slipT = G.t;
  return true;
}
// true if it has settled what to do (the rest of Brain.decide is for later in the night)
export function decide(B) {
  const mo = B.mo, p = G.player, K = B.k;
  if (B.plan === 'hunt') {
    // it was made to go for you (you had it cornered, or something set it off): it sees that through, then it's gone again
    if (B.seeP || B.seePa || B.planT < 5 || (K.belief && G.t - K.belief.t < 6)) return true;
  }
  if (sneaking(B)) return true;
  // right in front of each other: it stops hiding (ground.js)
  if (ground(B)) return true;
  // how long it has been lying low in about the same place
  { const n = K.pin; if (!n || B.where !== 'floor' || n.level !== mo.level || Math.hypot(mo.pos.x - n.x, mo.pos.z - n.z) > 6) K.pin = { level: mo.level, x: mo.pos.x, z: mo.pos.z, t: G.t, wait: rand(35, 65) }; }
  const q = threats(B)[0];
  if (q) { if (B.plan !== 'avoid') B.setPlan('avoid', q.how === 'light' ? 'a light, coming this way' : B.seeP ? 'someone, there' : 'someone is coming'); return true; }
  if (B.plan === 'avoid' && B.legs && !B.arrived()) return true;
  if (B.plan === 'dormant') return true;
  if (B.plan !== 'roam') B.setPlan('roam', 'nobody near: about its own business, out of sight');
  return true;
}
export function doAvoid(B, dt) {
  const mo = B.mo, bd = mo.body, d = B.pd, Q = threats(B), q = Q[0], p = G.player;
  d.look = (d.look || 0) - dt;
  if (B.where === 'floor' && q && d.look <= 0) {
    d.look = B.seeP ? 0.3 : 0.5;
    const moving = B.legs && !B.arrived();
    let go = !moving && !d.held;
    if (d.on !== q.t) {
      // new word of them: is where it is (or is going) still good?
      d.on = q.t;
      const f = mo.floor, T = comingIn(Q); B0.cands = mo.candidates(mo.level).all;
      const D = B.dT = distances(f, T, true, B.dT), E = eyes(f, T, D), here = at(f, D, mo.pos.x, mo.pos.z);
      const coming = T.some((o) => { const v = Math.hypot(o.vx || 0, o.vz || 0), l = Math.hypot(mo.pos.x - o.x, mo.pos.z - o.z) || 1; return v > 0.6 && ((mo.pos.x - o.x) * o.vx + (mo.pos.z - o.z) * o.vz) / (v * l) > 0.3; });
      if (!moving) {
        // out of sight of anywhere they'll be, and not in their way: it stays put, listening
        const e = exposure(f, E, mo.pos.x, mo.pos.z); d.held = here > (coming ? 18 : 12) && e < 0.08; go = !d.held; if (d.held) B.legs = null;
      } else if (B.goOpts) {
        // nearer than it thought: quicker
        if (here < 28 || B.seeP) B.goOpts.speed = Math.max(B.goOpts.speed, here < 18 || B.seeP ? 4.2 : 3);
        d.re = (d.re || 0) - 0.5;
        // it has picked its way out and it goes by it. (Only if you've got across it does it think again, and not twice in a moment)
        const across = (mo.path || []).slice(mo.pi, mo.pi + 26).some((w) => Math.hypot(w[0] - p.pos.x, w[1] - p.pos.z) < 2.2);
        if (d.re <= 0 && (!B.seeP && !B.noticed || across) && G.t - (d.pickT ?? -9) > 3) {
          if (!d.off && B.dest) go = at(f, D, B.dest.x, B.dest.z) < 8 || exposure(f, E, B.dest.x, B.dest.z) > 0.3;
          else { const w = B.legs[B.li]; go = !!w && w.kind === 'floor' && w.level === mo.level && at(f, D, w.x, w.z) < Math.hypot(w.x - mo.pos.x, w.z - mo.pos.z) + 3; }
        }
      }
    }
    // you're staying, it seems: it slips off while you're busy (or tries again in a bit, if you'd see it go)
    const pin = B.k.pin, bored = !!pin && !moving && !B.seeP && G.t - pin.t > pin.wait;
    if (go || bored) {
      const w = wayOut(B, Q, bored) || (go && bored ? wayOut(B, Q) : null);
      if (bored && !w) pin.wait += 12;
      if (w) {
        if (d.why !== w.why) B.note('avoid: ' + w.why); d.why = w.why; d.cornered = !!w.cornered; d.off = w.dest.level !== mo.level; d.held = false; d.re = 1.5;
        d.pickT = G.t; const speed = w.near < 18 || B.seeP ? 4.2 : w.near < 28 ? 3 : 1.8;
        if (B.go(w.dest, { speed, sneak: 2, stopAt: 0.4, stairs: w.via ? { via: w.via } : { cost: shun(B) } }) && w.legs) { B.legs = w.legs; B.li = 0; }
      }
    }
  } else if (B.where === 'stair' && q && d.look <= 0) {
    d.look = 1;
    // on the stairs, and someone else is, or is about to be: off them by the nearest door on the side away from them
    const st = B.stair, s = Q.find((o) => wellOf(o) === st) || q, y = s.where === 'stair' ? s.y ?? s.level * 4 : s.level * 4, gap = mo.pos.y - y, up = d.up && gap * d.up > -1.2 ? d.up : gap > 0.3 ? 1 : gap < -0.3 ? -1 : Math.random() < 0.5 ? 1 : -1;
    if (!d.off || !B.legs || B.arrived() || d.up !== up) {
      const L = [...G.world.floors.keys()].filter((l) => { const k = st.has(l) && st.door(l); return k && k.monsterOk !== false && !Q.some((o) => o.level === l && o.where !== 'stair') && (up > 0 ? l * 4 >= mo.pos.y - 0.5 : l * 4 <= mo.pos.y + 0.5); }).sort((a, b) => Math.abs(a * 4 - mo.pos.y) - Math.abs(b * 4 - mo.pos.y))[0];
      const to = L !== undefined && nook(B, L, 14);
      if (to && B.go(to, { speed: 3, sneak: 2, stopAt: 0.4, stairs: { via: st } })) { d.off = true; d.up = up; B.note('avoid: off the stairs, onto ' + L); }
    }
  }
  if (B.noticed && !d.back && B.where === 'floor' && B.legs && !B.arrived() && fresh(B) && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) > 5) d.back = {};
  if (d.back && drawBack(B, dt, d.back, d.calm ? { stare: [0.1, 0.3], slow: 0.7, max: 6, quick: 2.4, calm: true } : { stare: [0.25, 0.6], max: 1.8 })) return;
  if (B.legs && !B.arrived()) { bd.crouch = damp(bd.crouch, 0.2, 2, dt); if (!B.walk(dt) && !B.legs) d.held = false; return; }
  // there: down, still, listening toward them
  bd.speed = damp(bd.speed, 0, 8, dt); bd.crouch = damp(bd.crouch, 0.45, 1.5, dt);
  if (q) { bd.lookW = 1; bd.look.set(q.x, (q.y ?? 0) + 1.4, q.z); }
}
// nobody near: it moves about the building, corner to corner, and stops a long while in each to listen. Not on the floor
// they were last on, if it knows
export function roamDest(B, only) {
  const mo = B.mo, q = threat(B, 240), me = B.myPlace(), L0 = me.where === 'floor' ? mo.level : me.level;
  let level = L0;
  // before the power's on they're down there, finding their way about in the dark. A few minutes in, every so often, it
  // comes down too, to somewhere far off from them and out of sight: near enough to hear. If they come its way, it's gone
  const D = G.director, down = !only && !G.flag('power') && L0 !== BASEMENT && D && D.insideT > 170 && G.t > (B.k.downAt || 0) && (!q || q.level === BASEMENT);
  if (down) {
    B.k.downAt = G.t + rand(100, 160);
    let best = null; for (let i = 0; i < 8; i++) { const n = nook(B, BASEMENT, 12); if (n && (!q || Math.hypot(n.x - q.x, n.z - q.z) > 20)) { best = n; break; } }
    if (best) { B.pd.n = 0; B.note('down to where they are, and out of their way'); return best; }
  }
  const pin = B.k.pin, stay = q && q.level === L0 && G.t - q.t < 60 && !(pin && G.t - pin.t > pin.wait);
  // (where it lay to begin with is where people go first, for the power: it doesn't stay there)
  if (!stay && (L0 === BASEMENT || (B.pd.n || 0) >= 2 || (q && q.level === L0) || !G.world.floors.has(L0))) {
    let bs = -1e9;
    for (const L of only || G.world.floors.keys()) {
      if (L >= TOP || !G.world.floors.has(L) || (q && q.level === L && G.t - q.t < 150)) continue;
      // near them, by a floor or two, rather than off at the other end of the building
      const sc = -Math.abs(L - (q ? q.level : L0)) * 0.12 - (L === L0 ? 0.5 : 0) - (L === BASEMENT ? 0.45 : 0) + Math.random();
      if (sc > bs) { bs = sc; level = L; }
    }
    if (level !== L0) B.pd.n = 0;
  }
  return nook(B, level);
}

// ---------- somebody at the generator ----------
// Getting the generator going is slow, loud work with your back to the room, and it hears that: the fuel knocking in the
// lines first, then the pump, then the engine. Some nights it comes to see. It waits near by, and while you work it comes in
// the way anyone would, by the door, a stage at a time: first only its head, round the frame, and it stands there and looks.
// Get off it and turn round, and there it is, staring, and it draws its head back and is gone (leave.js). That's what keeps it
// off: it doesn't stay to be looked at. You hear it at every stage, and Clyde says so if he sees it. Only somebody who has had it breathing down
// their neck for a while and still won't look round is taken, once at most; and some nights it never comes at all.
// (the places: levels/b2.js for the room, levels/genpanel.js for where you stand)
const GEN = { door: [28.6, 10.5], stand: [31.4, 5], right: [[28.1, 10.5], [29.12, 10.62], [30.5, 9.2], [30.9, 7.7]], lean: [30.05, 1.84, 10.42], left: [[44.8, 4.6], [37.6, 1.6], [32.3, 1.5], [31.6, 2.4]] };
const genFloor = () => { const f = G.world.floors.get(BASEMENT); return f && f.gen && f.gen.panel ? f : null; };
const inRoom = (x, z) => x > 29.6 && z > 0.6 && z < 12.4;
// what it's like tonight
function drawn(B, n) {
  const K = B.k, S = K.sneak; if (S) { S.heardAt = G.t; if (n.kind === 'generator') S.loud = (S.loud || 0) + 1; if (!S.over || S.again === undefined || G.t < S.again) return; }
  const had = S && S.had, r = Math.random();
  K.sneak = { mood: had ? (r < 0.6 ? 'none' : 'door') : S ? (r < 0.4 ? 'door' : 'right') : r < 0.2 ? 'none' : r < 0.56 ? 'door' : r < 0.88 ? 'right' : 'left', bold: !had && Math.random() < 0.55, heardAt: G.t, had, times: S ? S.times + 1 : 1, signs: 0, seen: 0 };
  B.note(`the generator: ${K.sneak.mood}${K.sneak.bold ? ', bold' : ''}`);
}
const over = (B, S, why) => { S.over = true; if (S.again === undefined && S.times < 3 && !S.had && Math.random() < 0.6) S.again = G.t + rand(9, 22); B.note('the generator: ' + why); };
// a place to wait, out of sight of the hall outside the room and of the way they'd come to it from where they are now
function waitNear(B, f) {
  const g = f.grid, C = B.mo.candidates(BASEMENT).all, D = B.dT = distances(f, [{ x: GEN.door[0], z: GEN.door[1] }], false, B.dT), p = G.player.pos; let best = null, bs = -1e9;
  const way = []; if (!f.gen.panel.open && G.player.zone && G.player.zone.level === BASEMENT) { const q = g.findPath(p.x, p.z, GEN.door[0], GEN.door[1]) || []; let l = 9; for (let i = 0; i < q.length; i++) { if (i) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (l > 2) { way.push(q[i]); l = 0; } } }
  for (let i = 0; i < 90; i++) {
    const c = C[(Math.random() * C.length) | 0], d = at(f, D, c[0], c[1]); if (d < 7 || d > 26 || inRoom(c[0], c[1])) continue;
    if (!g.losBlocked(GEN.door[0], 1.6, GEN.door[1], c[0], 1.6, c[1], { ignoreDyn: true }) || !g.losBlocked(25, 1.6, 10.5, c[0], 1.6, c[1], { ignoreDyn: true })) continue;
    if (way.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 5 || !g.losBlocked(q[0], 1.6, q[1], c[0], 1.6, c[1], { ignoreDyn: true }))) continue;
    const s = -open(B, BASEMENT, c) * 4 - d * 0.06 + Math.min(Math.hypot(c[0] - p.x, c[1] - p.z), 14) * 0.12 + Math.random(); if (s > bs) { bs = s; best = c; }
  }
  return best && { where: 'floor', level: BASEMENT, x: best[0], z: best[1] };
}
// (Continue puts you back in front of the panel, not at it: it was behind you when you closed the game, and it still is. It
// gives you a moment to get back to it, or not)
const seat = { used: false, t: null };
const grace = (f) => { if (f.gen.panel.open) seat.used = true; if (seat.used) return false; if (seat.t === null || G.t < seat.t) seat.t = G.t; return G.t - seat.t < 8; };
// true while that's what it's about (called from decide)
export function sneaking(B) {
  const S = B.k.sneak, f = genFloor(), mo = B.mo, p = G.player; if (!S || !f) return false;
  const at_ = f.gen.panel.open, here = B.where === 'floor' && mo.level === BASEMENT, d = here ? Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) : 99, on = B.plan === 'sneakup';
  if (!S.over && (G.flag('power') || S.mood === 'none' || G.t - S.heardAt > 150)) over(B, S, S.mood === 'none' ? 'not tonight' : 'that was that');
  if (S.over && !(on && B.pd.phase === 'out' && !G.flag('power'))) return false;
  if (B.where === 'shaft') return false;
  if (on && (B.pd.phase === 'out' || (B.pd.phase === 'come' && B.pd.i >= 1))) return true; // (in the doorway, or going: it sees that through)
  if (on && B.pd.phase === 'come' && grace(f) && d > 2.2) return true; if (at_) seat.used = true;
  // you're about, and not at it: it keeps out of your way like any other time, and comes back to this
  if (!at_ && (d < 8 || (here && B.seeP) || (B.where === 'stair' && !on && threats(B).length))) { S.off = G.t + 4; return false; }
  if (!on && G.t < (S.off || 0) && !at_) return false;
  if (!on && B.seeP && B.noticed) return false;
  if (!on) B.setPlan('sneakup', 'somebody is at the generator', { phase: 'wait', i: -1, look: 0 });
  return true;
}
export function doSneakup(B, dt) {
  const mo = B.mo, bd = mo.body, d = B.pd, S = B.k.sneak || {}, f = genFloor(), p = G.player; if (!f) return;
  const P = f.gen.panel, here = B.where === 'floor' && mo.level === BASEMENT, dist = here ? Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) : 99, side = S.mood === 'left' ? 'left' : 'right';
  const st = GEN[side], last = S.mood === 'door' ? 1 : st.length - 1, say = (k, v = 1, o = {}) => { if (G.audio) G.audio.play(k, { pos: mo.face, vol: v * (f.gen.running || f.gen.cranking ? 1 : 0.45), ...o }); }; // (you have to be able to hear it over the engine)
  const walk = () => { if (B.legs && !B.arrived()) { bd.crouch = damp(bd.crouch, 0.15, 2, dt); return B.walk(dt) || !!B.legs; } bd.speed = damp(bd.speed, 0, 8, dt); return false; };
  const to = (q, speed, o = {}) => B.go(q.where ? q : { where: 'floor', level: BASEMENT, x: q[0], z: q[1] }, { speed, sneak: false, stopAt: 0.3, stairs: { cost: shun(B) }, ...o });
  const leave = (why, quick, wait = 0) => { d.phase = 'out'; d.quick = quick; d.set = false; d.back = quick ? {} : null; d.wait = wait; over(B, S, why); };
  if (d.phase === 'out') {
    const back = () => d.back && drawBack(B, dt, d.back, { wait: d.wait });
    // away, by the door, and off to somewhere quiet
    if (!d.set && side === 'left' && inRoom(mo.pos.x, mo.pos.z) && mo.pos.x < 43 && mo.pos.z < 3.6) { if (!d.round) { d.round = true; to(st[0], d.quick ? 3.4 : 1.8); } if (back() || walk()) return; }
    if (!d.set) { d.set = true; const q = waitNear(B, f) || nook(B, BASEMENT); if (!q || !to(q, d.quick ? 3.6 : 1.9)) { B.setPlan('avoid', 'the generator: no way off but the usual'); return; } }
    if (!back() && !walk()) B.setPlan('roam', 'back to its own business', { force: true });
    return;
  }
  // stepping off it is the only way to look round: it can't tell what you'll see, so that holds it off for a while
  if (!P.open) { S.lastLook = G.t; S.warn = 0; S.slack = 0; }
  // reading the notepad there, you've your nose in it: it gives you longer, not for ever. The same signs come, further apart
  const busy = P.open && !!P.reading; if (busy && S.t0 !== undefined) S.slack = (S.slack || 0) + dt * 0.6;
  // looked at: what counts is how long, all told, this time
  const saw = P.open && B.noticed;
  if (saw) { if (!d.saw) { d.saw = true; d.look = 0; d.did = null; } d.look += dt; }
  else if (d.saw && (d.unseen = (d.unseen || 0) + dt) > 0.25) { d.saw = false; d.unseen = 0; d.turned = true; }
  if (saw) d.unseen = 0;
  if (d.saw) {
    if (d.look > 0.18 && !d.did) {
      S.seen++; S.signs++; S.lastLook = G.t; S.warn = 0; if (S.t0 === undefined) S.t0 = G.t;
      const stay = S.seen === 1 ? 0.62 : S.seen === 2 ? 0.4 : 0.15; d.did = Math.random() < stay ? 'stay' : 'go'; d.hold = rand(1.3, 2.6);
    }
    if (d.did === 'go' || (d.did && d.look > d.hold)) { leave(d.did === 'go' ? 'seen: gone' : 'stared at: gone', true); return; }
    if (d.did) S.lastLook = G.t;
    bd.speed = damp(bd.speed, 0, 12, dt); bd.lookW = 1; bd.look.copy(p.eyePos(B._sv || (B._sv = mo.pos.clone()))); return; // stock still, looking back at you
  }
  if (d.turned) { // you've turned back to it: next time you look, it's somewhere else
    d.turned = false; d.legs = null;
    if (Math.random() < (S.seen === 1 ? 0.4 : 0.7)) { leave('seen, and they turned back: gone while they did', false); return; }
    d.dwell = rand(0.6, 2);
  }
  if (d.phase === 'wait') {
    // near by, until there's somebody at it. (Behind the generator, if the room's open and there's time to get in there first)
    if (!d.set) {
      d.set = true; let q = null; const shut = f.doors.some((o) => o.name === 'gen' && o.lock);
      if (side === 'left' && !shut && !P.open) { const D = B.dT = distances(f, [p.pos], true, B.dT), M = here ? B.dM = distances(f, [mo.pos], false, B.dM) : null; if (M && at(f, M, ...GEN.door) + 6 < at(f, D, ...GEN.door)) q = { where: 'floor', level: BASEMENT, x: st[0][0], z: st[0][1] }; }
      d.inside = !!q;
      // else on the stairs, behind the door on to that floor: the one it would come by anyway
      if (!q && !P.open && !(here && dist > 26)) { const c = shun(B), w = wells(BASEMENT).sort((a, b) => c(a) + toDoor(a, ...GEN.door) - c(b) - toDoor(b, ...GEN.door))[0]; if (w) q = { where: 'stair', level: BASEMENT, stair: w }; }
      if (!q && P.open) q = { where: 'floor', level: BASEMENT, x: GEN.door[0] - 3.5, z: GEN.door[1] };
      q = q || waitNear(B, f); if (!q || !to(q, here ? 1.7 : 2.6, { sneak: 2 })) d.set = false;
    }
    walk(); bd.crouch = damp(bd.crouch, 0.4, 1.5, dt);
    // (it hears you go in, and the door; you're not coming out for a bit)
    if (P.open || (inRoom(p.pos.x, p.pos.z) && G.flag('fuelValve') && p.pos.z < 9)) { d.at = (d.at || 0) + dt; if (d.go === undefined) d.go = rand(0.2, 2.5); if (d.at > d.go) { d.phase = 'come'; d.i = d.inside ? 0 : -1; d.dwell = 0; } }
    return;
  }
  // you've stepped away from it: that's that, for now (what it does about you is for the rest of it: decide)
  if (!P.open && d.phase === 'come' && grace(f)) { bd.speed = damp(bd.speed, 0, 8, dt); return; }
  if (!P.open && !(d.i < 1 && dist > 9 && inRoom(p.pos.x, p.pos.z))) { bd.speed = damp(bd.speed, 0, 8, dt); d.away = (d.away || 0) + dt; if (d.i >= 1 || d.away > 0.35) { d.away = 0; if (dist < 9) leave('they left it: so does it', true, d.i >= 1 ? 3.5 : 0); else { d.phase = 'wait'; d.set = false; } } return; }
  if (B.legs && !B.arrived()) { if (!walk() && !B.legs) d.dwell = 0.5; return; }
  // stood there
  bd.speed = damp(bd.speed, 0, 8, dt); bd.crouch = damp(bd.crouch, 0, 1.5, dt); bd.lookW = 1; bd.look.copy(p.eyePos(B._sv || (B._sv = mo.pos.clone())));
  if (d.i === 1 && side === 'right') leanTo(B, { x: GEN.lean[0], y: f.y + GEN.lean[1], z: GEN.lean[2] }, dt); else bd.headGoal = null;
  if (d.i >= 0 && d.on !== d.i) { d.on = d.i; d.dwell = !d.i ? rand(0.3, 1.8) : d.i === 1 && last > 1 && side === 'right' ? rand(5, 9) : d.i === last ? (S.mood === 'door' ? rand(8, 17) : rand(5, 10)) : rand(2.5, 6);
    if (d.i >= 1) { S.signs++; if (S.t0 === undefined) S.t0 = G.t; if (d.i === 1 || Math.random() < 0.6) say('mjaw', d.i === 1 ? 2.8 : 2.5, { dur: rand(0.6, 1.1) }); else say('mbreath', 4); } }
  // at your back, and you've not looked round for all that: one last thing to hear, a moment to do something about it, and then
  if (S.warn > 0) { S.warn -= busy ? dt * 0.6 : dt; if (S.warn <= 0) { S.had = true; over(B, S, 'they would not look round'); B.believe({ who: 'player', where: 'floor', level: BASEMENT, x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); B.setPlan('hunt', 'they had every warning'); } return; }
  // he has shouted that it's there: it stays as it is, eyes on you, to see if you'll look (once a visit)
  { const J = G.partner && G.partner.jobWarn; if (J && J.n && G.t - J.t < 2.5 && !S.called) { S.called = true; d.dwell = Math.max(d.dwell, 4.5); } }
  if (!P.open || (d.dwell -= busy ? dt * 0.4 : dt) > 0) return;
  if (d.i < last) { d.i++; bd.headGoal = null; if (!to(st[d.i], d.i === 0 ? (side === 'left' ? 2.9 : dist > 12 ? 2.6 : 1.7) : side === 'left' && d.i === 1 ? 1.6 : 1.15, { stopAt: 0.25 })) leave('no way in', false); return; }
  if (S.mood !== 'door' && S.bold && S.signs === 3) { S.signs++; say('mbreath', 4.5); d.dwell = rand(1.6, 2.6); return; } // (one more thing to hear first)
  if (S.mood !== 'door' && S.bold && S.signs >= 4 && G.t - S.t0 - (S.slack || 0) > 12 && G.t - (S.lastLook ?? -1e9) - (S.slack || 0) > 7) { S.warn = rand(3.4, 4.6); say('mjaw', 3.2); say('mbreath', 4); say('mjaw', 3.2, { delay: 1.3, dur: 0.8 }); S.signs++; return; }
  leave('long enough', false);
}
