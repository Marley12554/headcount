// A way from one place in the building to another, on foot, for anything that walks it (Clyde, the thing in the
// building): along a floor, out through that floor's stair door, up or down the flights, and in through the stair
// door of the floor it wants. Returns waypoints; a floor leg is walked with that floor's own pathfinding.
import { G } from './state.js';

// the stairwell's turning points on each storey (see world/stair.js): the landing by the door, the foot of the
// flight up (east side), the half landing, the top of the flight (west side)
const DOOR_FLOOR = [17.55, 20.6], DOOR_STAIR = [19.6, 20.6];
const UP = [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]]; // from a landing to the one above
const DOWN = [[19.35, 18.0], [19.35, 14.5], [21.65, 14.5], [21.65, 19.3]]; // from a landing to the one below

export function stairDoorSpot(level) {
  const f = G.world.floors.get(level); if (!f || !f.grid) return null;
  const w = f.grid.nearestWalkable(DOOR_FLOOR[0], DOOR_FLOOR[1], 1.2);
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

// from {level, x, z, inStair} to {level, x, z}. null if there's no way (no floor there, no grid, a stair door
// it can't get through)
export function planRoute(from, to, { pass = canPass } = {}) {
  const out = [];
  if (from.level === to.level && !from.inStair) {
    out.push({ kind: 'floor', level: to.level, x: to.x, z: to.z });
    return out;
  }
  const st = G.world.stair;
  if (!from.inStair) {
    const d0 = stairDoorSpot(from.level); if (!d0) return null;
    if (st && !pass(st.door(from.level), d0.x, d0.z)) return null;
    out.push({ kind: 'floor', level: from.level, x: d0.x, z: d0.z, door: true });
    out.push({ kind: 'stair', level: from.level, x: DOOR_STAIR[0], z: DOOR_STAIR[1], y: from.level * 4 });
  } else {
    // somewhere on the flights: back to the nearest landing first
    out.push({ kind: 'stair', level: from.level, x: DOOR_STAIR[0], z: DOOR_STAIR[1], y: from.level * 4, landing: true });
  }
  const step = to.level > from.level ? 1 : -1;
  for (let L = from.level; L !== to.level; L += step) {
    const legs = step > 0 ? UP : DOWN;
    if (step > 0) out.push({ kind: 'stair', level: L, x: 21.65, z: 19.6, y: L * 4 }); // across the landing first, clear of the well
    else out.push({ kind: 'stair', level: L, x: 19.35, z: 19.6, y: L * 4 });
    legs.forEach(([x, z], i) => out.push({ kind: 'stair', level: L, x, z, y: L * 4 + step * (i < 1 ? 0 : i < 3 ? 2 : 4) }));
    out.push({ kind: 'stair', level: L + step, x: DOOR_STAIR[0], z: DOOR_STAIR[1], y: (L + step) * 4 });
  }
  const d1 = stairDoorSpot(to.level); if (!d1) return null;
  if (st && !pass(st.door(to.level), DOOR_STAIR[0], DOOR_STAIR[1])) return null;
  out.push({ kind: 'floor', level: to.level, x: d1.x, z: d1.z, door: true, enter: true });
  // a couple of steps straight on into the floor first, clear of the door leaf (it swings out this side)
  const f1 = G.world.floors.get(to.level), w = f1 && f1.grid.nearestWalkable(d1.x - 1.6, d1.z - 0.3, 1.0);
  if (w) out.push({ kind: 'floor', level: to.level, x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2, straight: true });
  out.push({ kind: 'floor', level: to.level, x: to.x, z: to.z });
  return out;
}
