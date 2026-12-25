// A way from one place in the building to another, on foot, for anything that walks it (Clyde, the thing in the
// building): along a floor, out through a stair door, up or down the flights, and in through the stair door of the
// floor it wants. There are two stairwells: it takes whichever comes out shorter for where it is and where it's going,
// or out of one, across a floor and up the other where that's the only way. Returns waypoints; a floor leg is walked
// with that floor's own pathfinding.
import { G } from './state.js';
import { STAIRS, nearestStair } from '../world/mapdraw.js';

// the stairwell's turning points on each storey, in the drawn stairwell's coordinates (a StairPlace turns them into
// the world's; see world/mapdraw.js and stair.js): the foot of the flight up (east side), the half landing, the top of
// the flight (west side)
const UP = [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]]; // from a landing to the one above
const DOWN = [[19.35, 18.0], [19.35, 14.5], [21.65, 14.5], [21.65, 19.3]]; // from a landing to the one below

// just outside stairwell st's door on that floor, where someone can stand
export function stairDoorSpot(level, st = STAIRS[0]) {
  const f = G.world.floors.get(level); if (!f || !f.grid || !st.door(level)) return null;
  const w = f.grid.nearestWalkable(st.floorPt[0], st.floorPt[1], 1.2);
  return w ? { x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 } : null;
}

// can whoever this is (no keys, no cards) get through a door from this side: it's open, or not locked, or locked
// in a way that opens from here (a one-way door from its open side, a thumb turn, a reader that lets you out),
// or the thing that unlocks it has already happened
export function canPass(d, fromX, fromZ) {
  if (!d) return true;
  if (d.isOpen || !d.lock) return true;
  const L = d.lock, side = d.sideOf(fromX, fromZ);
  switch (L.type) {
    case 'oneway': case 'thumb': return side === L.side;
    case 'card': return (L.side && side !== L.side && L.free) || !!(L.flag && G.flag && G.flag(L.flag));
    case 'flag': return !!(G.flag && G.flag(L.flag));
    default: return false;
  }
}

// from storey L's landing in stairwell st to the next one up (step 1) or down (-1), ending on that landing
export function flightLegs(st, L, step) {
  // across the landing first, clear of the well
  const out = [{ kind: 'stair', level: L, x: st.X(step > 0 ? 21.65 : 19.35), z: st.Z(19.6), y: L * 4 }];
  (step > 0 ? UP : DOWN).forEach(([x, z], i) => out.push({ kind: 'stair', level: L, x: st.X(x), z: st.Z(z), y: L * 4 + step * (i < 1 ? 0 : i < 3 ? 2 : 4) }));
  out.push(landing(st, L + step));
  return out;
}
export const landing = (st, L) => ({ kind: 'stair', level: L, x: st.landPt[0], z: st.landPt[1], y: L * 4 });
// in through st's door onto floor L: the doorway, then a couple of steps straight on, clear of the door's leaf (it
// swings out this side)
export function enterLegs(st, L) {
  const d = stairDoorSpot(L, st); if (!d) return null;
  const out = [{ kind: 'floor', level: L, x: d.x, z: d.z, door: true, enter: true }];
  const w = G.world.floors.get(L).grid.nearestWalkable(d.x + st.out * 1.6, d.z - st.s * 0.3, 1.0);
  if (w) out.push({ kind: 'floor', level: L, x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2, straight: true });
  return out;
}

const FLIGHT = 10;    // walking one storey, in metres
const CROSS = 1.25;   // a floor is never crossed in a straight line
// from {level, x, z, inStair} to {level, x, z}, or to a landing: {level, stair}. null if there's no way (no floor there,
// no grid, stair doors it can't get through).
// knows(st, L): does it know where that stairwell's door is on that floor. via: only by this stairwell. cost(st): how many metres longer it would rather walk than take that one; Infinity: not that one
export function planRoute(from, to, { pass = canPass, via = null, cost = null, knows = null } = {}) {
  if (from.level === to.level && !from.inStair && !to.stair) return [{ kind: 'floor', level: to.level, x: to.x, z: to.z }];
  const mine = from.inStair ? nearestStair(from.x, from.z) : null;
  const extra = (s) => (cost ? cost(s) || 0 : 0);
  const S = STAIRS.filter((s) => s.well && (s === mine || ((!via || s === via) && extra(s) < 1e6)));
  // can it get in off that floor, and out onto it
  const inOK = new Map(), outOK = new Map(), key = (s, L) => s.id + L;
  const canIn = (s, L) => { const k = key(s, L); if (!inOK.has(k)) { const p = stairDoorSpot(L, s); inOK.set(k, !!p && (!knows || knows(s, L)) && pass(s.door(L), p.x, p.z)); } return inOK.get(k); };
  const canOut = (s, L) => { const k = key(s, L); if (!outOK.has(k)) outOK.set(k, !!stairDoorSpot(L, s) && pass(s.door(L), s.landPt[0], s.landPt[1])); return outOK.get(k); };
  // landings, by how far they are to walk to (there are a few dozen: a plain search)
  const best = new Map(), open = [];
  const reach = (s, L, d, back) => { if (!s.has(L)) return; const k = key(s, L), q = best.get(k); if (q && q.d <= d) return; const n = { s, L, d, back, done: false }; best.set(k, n); open.push(n); };
  if (mine) reach(mine, from.level, 0, null);
  else for (const s of S) if (s.has(from.level) && canIn(s, from.level)) reach(s, from.level, s.toDoor(from.x, from.z) * CROSS + extra(s), null);
  let end = null, endD = Infinity;
  while (open.length) {
    let i = 0; for (let k = 1; k < open.length; k++) if (open[k].d < open[i].d) i = k;
    const n = open.splice(i, 1)[0]; if (n.done || best.get(key(n.s, n.L)) !== n) continue;
    n.done = true;
    if (n.d >= endD) break;
    if (n.L === to.level) {
      if (to.stair) { if (n.s === to.stair) { end = n; endD = n.d; } }
      else if (canOut(n.s, n.L)) { const d = n.d + n.s.toDoor(to.x, to.z) * CROSS; if (d < endD) { end = n; endD = d; } }
    }
    reach(n.s, n.L + 1, n.d + FLIGHT, n); reach(n.s, n.L - 1, n.d + FLIGHT, n);
    if (S.length > 1 && G.world.floors.has(n.L) && canOut(n.s, n.L)) for (const s of S) if (s !== n.s && s.has(n.L) && canIn(s, n.L)) reach(s, n.L, n.d + n.s.toDoor(s.doorX, s.doorZ) * CROSS + extra(s), n);
  }
  if (!end) return null;
  const way = []; for (let n = end; n; n = n.back) way.push(n); way.reverse();
  const out = [], goIn = (s, L) => { const d = stairDoorSpot(L, s); out.push({ kind: 'floor', level: L, x: d.x, z: d.z, door: true }, landing(s, L)); };
  if (mine) out.push({ ...landing(mine, from.level), landing: true }); // somewhere on the flights: back to the nearest landing first
  else goIn(way[0].s, way[0].L);
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i];
    if (a.s === b.s) out.push(...flightLegs(a.s, a.L, b.L - a.L));
    else { out.push(...enterLegs(a.s, a.L)); goIn(b.s, b.L); } // off by this door, across the floor, in by the other
  }
  if (!to.stair) out.push(...enterLegs(end.s, end.L), { kind: 'floor', level: to.level, x: to.x, z: to.z });
  return out;
}
