// Staying with you wherever you are. On your floor he picks his own spot near you (partner.js, think and accompany).
// Everywhere else he used to walk your footsteps, dot by dot, because outside and in the stairwells there was no map
// for him to find his own way on, and between floors it was the easy way to end up behind you. It made him your shadow
// ("he is a partner not a shadow"), and after you'd wandered about he walked your loops. There is no trail any more:
//   outside: a spot of his own near you, walked to on the grid of the grounds (clydeoutside.js)
//   in the stairs: up or down the middle of the flights towards you, a few steps behind
//   between floors, or in from outside and back out: a way he works out himself (route.js)
//   the lift: in beside you if it's standing open, and out again after you
import { G } from './state.js';
import { STAIR, STAIRS, ELEV } from '../world/mapdraw.js';
import { planRoute, enterLegs, canPass } from './route.js';
import { wayIn, outRoute, nearYouOutside } from './clydeoutside.js';

// ---------------- the middle of a stairwell's flights, as one line from the bottom to the top ----------------
const lines = new Map();
function stairLine(st) {
  if (lines.has(st)) return lines.get(st);
  const pts = [], add = (x, z, y) => pts.push({ x: st.X(x), z: st.Z(z), y });
  for (let L = st.min; L <= st.max; L++) {
    const y = L * 4;
    add(19.1, STAIR.land + 0.35, y); add(19.35, 19.6, y); add(21.65, 19.6, y); // off the flight from below, across the landing
    if (L < st.max) { add(21.9, STAIR.land + 0.35, y); add(21.9, 14.5, y + 2); add(19.1, 14.5, y + 2); } // (up the wall side of each flight, not the middle where you walk)
  }
  let s = 0; pts.forEach((p, i) => { if (i) { const q = pts[i - 1]; s += Math.hypot(p.x - q.x, p.z - q.z); } p.s = s; });
  lines.set(st, pts); return pts;
}
// how far along that line somewhere is
export function along(st, x, y, z) {
  const P = stairLine(st); let best = 0, bd = 1e9;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; if (Math.min(a.y, b.y) - y > 1.6 || y - Math.max(a.y, b.y) > 1.6) continue;
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z) + 2 * Math.abs(a.y + (b.y - a.y) * t - y);
    if (d < bd) { bd = d; best = a.s + (b.s - a.s) * t; }
  }
  return best;
}
// one frame of walking along it to s
export function stairWalk(pa, st, to, dt, opt) {
  const P = stairLine(st), at = along(st, pa.pos.x, pa.pos.y, pa.pos.z), dir = Math.sign(to - at) || 1;
  // the next turning point on the way, or where it's going if that comes first
  let w = null;
  for (let i = dir > 0 ? 0 : P.length - 1; i >= 0 && i < P.length; i += dir) if ((P[i].s - at) * dir > 0.35) { w = P[i]; break; }
  if (!w || (w.s - to) * dir > 0) {
    let i = 1; while (i < P.length - 1 && P[i].s < to) i++;
    const a = P[i - 1], b = P[i], t = Math.max(0, Math.min(1, (to - a.s) / (b.s - a.s || 1)));
    w = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  return steerOn(pa, w.x, w.z, dt, opt);
}
// straight at a point; not getting on, it opens what's in the way and thinks again
function steerOn(pa, x, z, dt, opt) {
  const out = pa.steer(x, z, dt, opt);
  if (Math.abs(out.mz) > 0.1 && pa.speed < 0.3) {
    pa.stuckT += dt; if (pa.stuckT > 0.25) pa.openDoorAhead();
    if (pa.stuckT > 3) { pa.stuckT = 0; pa.way = null; pa.backT = 0.4; }
  } else pa.stuckT = 0;
  return out;
}

// ---------------- between floors ----------------
export const zkey = (z) => (z.kind === 'floor' ? 'f' + z.level : z.kind === 'stair' ? 's' + z.stair.id : z.kind);
// it can only plan on stairs it has found. A stair door it hasn't tried, it takes to be open until it finds out
export const wayOpts = (pa) => ({ cost: (s) => pa.memory.stairRisk(s), knows: (s, L) => pa.map.knowsStair(L, s), pass: (d, x, z) => canPass(d, x, z) || !(pa.lockedDoors && pa.lockedDoors.has(d)) && !d.barricade });
// In a stairwell, and no way on from it that it knows (the door it wanted is jammed, say): back off the stairs at the
// nearest floor it can get out on where there might be another way up that it hasn't found, and it looks for that. It doesn't
// know there is one. null: it has been round all those lately
export function stepOff(pa, st) {
  const L0 = Math.round(pa.pos.y / 4), o = wayOpts(pa), out = [], been = pa.map.off;
  for (let L = Math.max(st.min, L0 - 1); L <= Math.min(st.max, L0 + 1); L++) { // (a floor up or down from here, not the whole building)
    if (!G.world.floors.has(L) || G.t - (been.get(L) ?? -1e9) < 150 || !o.pass(st.door(L), ...st.landPt)) continue;
    if (STAIRS.some((s) => s !== st && s.has(L) && pa.map.knowsStair(L, s))) continue; // (it has found others there: it has already thought of them)
    out.push(L);
  }
  out.sort((a, b) => Math.abs(a - L0) - Math.abs(b - L0));
  for (const L of out) {
    const e = enterLegs(st, L); if (!e) continue; const w = e[e.length - 1];
    const r = planRoute({ level: L0, x: pa.pos.x, z: pa.pos.z, inStair: true }, { level: L, x: w.x, z: w.z }, { ...o, via: st }); if (r) { been.set(L, G.t); return r; }
  }
  return null;
}
// one frame of the way to {level, x, z} or {level, stair}
function goTo(pa, to, dt, opt) {
  const here = pa.zone, inStair = here.kind === 'stair', lvl = inStair ? Math.round(pa.pos.y / 4) : here.level;
  const key = zkey(here) + '>' + to.level + (to.stair ? to.stair.id : '');
  if (!pa.way || pa.way.key !== key || G.t - pa.way.t > 4) {
    const off = pa.way && pa.way.key === key && pa.way.off; // (on its way off these stairs: it sees that through)
    let r2 = planRoute({ level: lvl, x: pa.pos.x, z: pa.pos.z, inStair }, to, wayOpts(pa)), o2 = null; if (!r2 && inStair) r2 = o2 = off || stepOff(pa, here.stair);
    pa.way = { key, t: G.t, r: r2, off: o2 };
  }
  const r = pa.way.r;
  if (!r || !r.length) {
    // it doesn't know a way there: on from the edge of what it does know, till it finds the stairs
    if (!inStair) { const o = pa.explore(null, null, dt, opt); if (o) { pa.noWayT = 0; return o; } }
    // no way to you (a door only you could open): after a moment it says so, and waits where it is for you
    pa.noWayT = (pa.noWayT || 0) + dt;
    if (pa.noWayT > 3) { pa.noWayT = 0; pa.way = null; pa.say('noWay'); pa.setMode('wait'); pa.waitingForYou = true; }
    return null;
  }
  pa.noWayT = 0;
  if (inStair) {
    // up or down to the landing it gets off at, and out through that door
    const st = here.stair, f = r.find((w) => w.kind === 'floor');
    if (!f) return stairWalk(pa, st, along(st, st.landPt[0], to.level * 4, st.landPt[1]), dt, opt);
    return getOff(pa, st, f.level, dt, opt);
  }
  // to the stair door on this floor, then in through it
  const d = r[0], n = r[1];
  if (n && Math.hypot(d.x - pa.pos.x, d.z - pa.pos.z) < 0.55 || pa.way.in) { pa.way.in = true; return steerOn(pa, n.x, n.z, dt, { ...opt, run: false }); }
  return pa.pathTo(d.x, d.z, dt, { ...opt, stop: 0.5, exact: true, onArrive: (ok) => { if (ok === false) pa.way = null; else if (pa.way) pa.way.in = true; } });
}
function getOff(pa, st, L, dt, opt) {
  const p = pa.you(), onIt = Math.abs(pa.pos.y - L * 4) < 0.4 && Math.hypot(pa.pos.x - st.landPt[0], pa.pos.z - st.landPt[1]) < 2.2;
  if (!onIt) return stairWalk(pa, st, along(st, st.landPt[0], L * 4, st.landPt[1]), dt, opt);
  // you're standing in the doorway: it waits for you to go on
  if (Math.abs(p.pos.y - L * 4) < 0.6 && st.toDoor(p.pos.x, p.pos.z) < 0.8) return null;
  const e = enterLegs(st, L); if (!e) return null;
  // square to the opening first, then through it
  const [lx, lz] = st.landPt, off = Math.abs(pa.pos.z - lz);
  if (off > 0.35 && st.toDoor(pa.pos.x, pa.pos.z) > 0.8 && Math.hypot(lx - pa.pos.x, lz - pa.pos.z) > 0.35) return steerOn(pa, lx, lz, dt, { ...opt, run: false });
  return steerOn(pa, e[0].x, e[0].z, dt, { ...opt, run: false });
}

// both of you in the same stairwell: a few steps behind you, on the side it's coming from. It doesn't answer every step
// you take: it sets off once you've got some way ahead, and stops short of you
function inStairs(pa, st, dt, opt) {
  const p = pa.you(), me = along(st, pa.pos.x, pa.pos.y, pa.pos.z), you = along(st, p.pos.x, p.pos.y, p.pos.z), d = Math.abs(you - me);
  const dP = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z), level = Math.abs(p.pos.y - pa.pos.y) < 0.6;
  // the open space under the bottom flights, for either of you. (The way along the stairs doesn't know it: he used to
  // stand on the landing in plain sight while you hid in there)
  const well = G.world.stairs.find((w) => w.place === st), under = (q) => well.underB2(q.x, q.z, q.y), low = opt.crouch || well.crouchAt(pa.pos);
  if (level && under(p.pos)) {
    if (dP > 3) pa.stairGo = true; else if (dP < 1.9) pa.stairGo = false;
    return pa.stairGo ? steerOn(pa, p.pos.x, p.pos.z, dt, { ...opt, crouch: low, run: false }) : null;
  }
  if (under(pa.pos)) return level && dP < 1.9 ? null : steerOn(pa, st.landPt[0], st.landPt[1], dt, { ...opt, crouch: low, run: false });
  if (d > 3.2) pa.stairGo = true; else if (d < 2) pa.stairGo = false;
  // not left standing in the doorway: in, onto the landing
  if (!pa.stairGo && st.toDoor(pa.pos.x, pa.pos.z) < 0.9 && !(level && dP < 1.1 && Math.hypot(p.pos.x - st.landPt[0], p.pos.z - st.landPt[1]) < 0.9)) return steerOn(pa, st.landPt[0], st.landPt[1], dt, { ...opt, run: false });
  if (!pa.stairGo || (level && dP < 1.2)) return null;
  return stairWalk(pa, st, you - Math.sign(you - me) * 1.8, dt, { ...opt, run: opt.run && d > 6 });
}

// ---------------- the lift ----------------
const LIFT = { x: (ELEV.x0 + ELEV.x1) / 2, z: (ELEV.z0 + ELEV.z1) / 2, outZ: ELEV.doorZ - 1.1 };
function liftOpen(y) { const e = G.world.elev; return !!e && e.state === 'open' && Math.abs(e.y - y) < 0.4; }

// one frame of staying with you when you're not both on the same floor. null: it stands where it is
export function followYou(pa, dt, crouch) {
  const p = pa.you(), pz = p.zone, mz = pa.zone;
  if (!pz || !mz) return null;
  const both = zkey(pz) === zkey(mz), dP = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z), dy = Math.abs(p.pos.y - pa.pos.y);
  const calm = pa.tense < 0.4, opt = { crouch, run: calm && (dP > 5 || dy > 3 || p.speed > 2.6) };
  if (mz.kind === 'outside') {
    if (both) return nearYouOutside(pa, dt, crouch);
    const w = wayIn(pa); // (shut: the building looks after that, and lets it in after you)
    if (w) return outRoute(pa, w.x, w.z, dt, { run: calm, crouch, stop: 0.2 });
    // (it hasn't seen where the door is: to where you went out of sight)
    return pa.map.knowsWayIn() ? null : outRoute(pa, p.pos.x, p.pos.z, dt, { run: calm, crouch, stop: 1.5 });
  }
  pa.outStand = null;
  if (mz.kind === 'elev') {
    if (both) return null;
    // out after you, once it's standing open
    return liftOpen(pa.pos.y) && pz.kind !== 'elev' ? steerOn(pa, LIFT.x, LIFT.outZ, dt, { crouch }) : null;
  }
  if (mz.kind !== 'floor' && mz.kind !== 'stair') return null;
  if (pz.kind === 'outside') {
    // out by the bay's shutter, if that's still up
    const w = wayIn(pa); if (!w) return null;
    if (mz.kind === 'floor' && mz.level === w.level) {
      if (pa.pos.x > w.x - 1.2 && Math.abs(pa.pos.z - w.z) < 0.5) return steerOn(pa, w.out.x, w.out.z, dt, opt);
      return pa.pathTo(w.x - 0.7, w.z, dt, { ...opt, stop: 0.4, exact: true });
    }
    return goTo(pa, { level: w.level, x: w.x - 0.7, z: w.z }, dt, opt);
  }
  if (pz.kind === 'stair') {
    if (both) return inStairs(pa, pz.stair, dt, opt);
    // just in the door and right there: it doesn't come in on your heels
    if (!pa.find && dy < 1 && dP < 2.2 && mz.kind === 'floor' && pz.stair.toDoor(pa.pos.x, pa.pos.z) > 1.2) return null;
    return goTo(pa, { level: Math.max(pz.stair.min, Math.min(pz.stair.max, Math.round(p.pos.y / 4))), stair: pz.stair }, dt, opt);
  }
  if (pz.kind === 'floor') return goTo(pa, { level: pz.level, x: p.pos.x, z: p.pos.z }, dt, opt);
  if (pz.kind === 'elev') {
    // in beside you while it stands open here. Gone without it: it waits to see where you get out
    if (mz.kind !== 'floor' || !liftOpen(pa.pos.y)) return null;
    if (Math.abs(pa.pos.x - LIFT.x) < 0.45 && pa.pos.z > LIFT.outZ - 0.5) return steerOn(pa, LIFT.x + (p.pos.x > LIFT.x ? -0.9 : 0.9) * (pa.pos.z > ELEV.doorZ + 0.3 ? 1 : 0), LIFT.z, dt, { crouch });
    return pa.pathTo(LIFT.x, LIFT.outZ, dt, { ...opt, stop: 0.35, exact: true });
  }
  return null; // somewhere only you fit (a crawl): it waits for you to come out
}
