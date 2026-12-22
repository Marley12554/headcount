// You go first, in the stairwell. On a floor "first" means a few steps ahead of you; on the stairs it means down
// (or up) the next flight before you, to the next landing, where it stops and looks on down the flight until you've
// caught up, then takes the next one. (It used to drop the order the moment either of you was on the stairs: said
// "Me first", then just followed; or, already on a landing, "Get me on the same floor first.")
import { G } from './state.js';
import { stairDoorSpot, canPass } from './route.js';
import { STAIR_MIN, STAIR_MAX } from '../world/stair.js';

const DOOR_FLOOR = [17.55, 20.6], DOOR_STAIR = [19.6, 20.6];
// the flights' turning points, as in route.js: from a landing to the one above, and to the one below
const UP = [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]], DOWN = [[19.35, 18.0], [19.35, 14.5], [21.65, 14.5], [21.65, 19.3]];

// is this a Go first for the stairs: you're on them, or in the stair doorway looking out onto them
export function stairLeadWanted(pa) {
  const p = G.player, pz = p.zone, mz = pa.zone;
  if (!pz || !mz || (mz.kind !== 'floor' && mz.kind !== 'stair')) return false;
  if (Math.abs(p.pos.y - pa.pos.y) > 2.6 || Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) > 14) return false;
  if (pz.kind === 'stair') return true;
  if (pz.kind !== 'floor') return false;
  const dx = DOOR_STAIR[0] - p.pos.x, dz = DOOR_STAIR[1] - p.pos.z, d = Math.hypot(dx, dz);
  return d < 3.2 && (p.fwd.x * dx + p.fwd.z * dz) / (Math.hypot(p.fwd.x, p.fwd.z) * d || 1) > 0.5;
}

// the landing one storey on from you, the way you're looking
function nextLanding(y, step) {
  const L = step < 0 ? Math.ceil(y / 4 - 0.25) - 1 : Math.floor(y / 4 + 0.25) + 1;
  return L >= STAIR_MIN && L <= STAIR_MAX ? L : null;
}

// from where it is to storey L's landing (every storey has one, whether or not its floor can be walked)
function routeTo(pa, L) {
  const here = pa.zone, out = [];
  let lvl = Math.round(pa.pos.y / 4);
  if (here.kind === 'floor') {
    const d0 = stairDoorSpot(here.level); if (!d0) return null;
    lvl = here.level;
    out.push({ kind: 'floor', level: lvl, x: d0.x, z: d0.z, door: true });
  }
  out.push({ kind: 'stair', level: lvl, x: DOOR_STAIR[0], z: DOOR_STAIR[1], y: lvl * 4 });
  const step = L > lvl ? 1 : -1;
  for (let k = lvl; k !== L; k += step) {
    out.push({ kind: 'stair', level: k, x: step > 0 ? 21.65 : 19.35, z: 19.6, y: k * 4 });
    (step > 0 ? UP : DOWN).forEach(([x, z], i) => out.push({ kind: 'stair', level: k, x, z, y: k * 4 + step * (i < 1 ? 0 : i < 3 ? 2 : 4) }));
    out.push({ kind: 'stair', level: k + step, x: DOOR_STAIR[0], z: DOOR_STAIR[1], y: (k + step) * 4 });
  }
  // already on the near landing, or past it on the flight it's taking: it doesn't go back to it
  if (here.kind === 'stair' && Math.abs(pa.pos.y - lvl * 4) < 0.5) out.shift();
  while (out.length > 1 && here.kind === 'stair' && out[0].kind === 'stair' && (out[0].y - pa.pos.y) * step < -0.5) out.shift();
  return out;
}

// On a landing facing that storey's door (one that opens onto a floor you can walk): "first" is through the door,
// not on down the stairs. (On the B1 landing, facing the B1 door, he said "Fine, down" and took the next flight.)
// The door wins whenever it's anywhere in front of you; a flight only when the door is off to the side or behind
function doorAhead(pa) {
  const p = G.player, pz = p.zone, st = G.world.stair;
  if (!pz || pz.kind !== 'stair' || !st) return null;
  const L = Math.round(p.pos.y / 4);
  if (Math.abs(p.pos.y - L * 4) > 0.5 || Math.hypot(p.pos.x - DOOR_STAIR[0], p.pos.z - DOOR_STAIR[1]) > 2.6) return null;
  const f = G.world.floors.get(L), d = st.door(L);
  if (!f || !f.grid || !d || !canPass(d, DOOR_STAIR[0], DOOR_STAIR[1])) return null;
  const fl = Math.hypot(p.fwd.x, p.fwd.z) || 1, dx = d.mid.x - p.pos.x, dz = d.mid.z - p.pos.z, dl = Math.hypot(dx, dz) || 1;
  const cos = (p.fwd.x * dx + p.fwd.z * dz) / (fl * dl);
  return cos > Math.cos(75 * Math.PI / 180) ? { L, f, d } : null;
}
// through that door and a few steps on into the floor, where it waits for you and then goes on ahead as on any floor
function doorRoute(pa, L, f) {
  const r = routeTo(pa, L) || [];
  const d1 = stairDoorSpot(L); if (!d1) return null;
  r.push({ kind: 'floor', level: L, x: d1.x, z: d1.z, door: true, enter: true });
  const g = f.grid;
  const w = g.nearestWalkable(d1.x - 1.6, d1.z - 0.3, 1.0); if (w) r.push({ kind: 'floor', level: L, x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2, straight: true });
  const w2 = g.nearestWalkable(d1.x - 4.0, d1.z, 1.5); if (w2) r.push({ kind: 'floor', level: L, x: (w2[0] + 0.5) * 0.2, z: (w2[1] + 0.5) * 0.2 });
  return r;
}

export function startStairLead(pa) {
  const p = G.player;
  const da = doorAhead(pa);
  if (da) {
    const route = doorRoute(pa, da.L, da.f);
    if (!route) { pa.say('noWay', { now: true }); return; }
    pa.setMode('stairlead'); pa.slStep = 0; pa.slDoor = da.L; pa.slTo = da.L; pa.route = route; pa.ri = 0; pa.slWaitT = 0; pa.stuckT = 0;
    pa.say('lead', { now: true });
    return;
  }
  pa.slDoor = null;
  let step = p.fwd.y < -0.15 ? -1 : p.fwd.y > 0.15 ? 1 : 0;
  if (!step) step = G.world.floors.has(Math.round(p.pos.y / 4) - 1) ? -1 : 1;
  const L = nextLanding(p.pos.y, step);
  if (L === null) { pa.say('leadStairEnd', { now: true }); return; }
  const route = routeTo(pa, L);
  if (!route) { pa.say('noWay', { now: true }); return; }
  pa.setMode('stairlead'); pa.slStep = step; pa.slTo = L; pa.route = route; pa.ri = 0; pa.slWaitT = 0; pa.stuckT = 0;
  pa.say(step < 0 ? 'leadDown' : 'leadUp', { now: true });
}

export function doStairLead(pa, dt) {
  const p = G.player, pz = p.zone, here = pa.zone;
  const idle = (c = pa.tense > 0.4) => pa.idle(dt, c);
  if (!here || (here.kind !== 'floor' && here.kind !== 'stair')) { pa.setMode('follow'); return idle(); }
  // something it has just seen or heard: it stops going first and comes back to you
  if (pa.mem && G.t - pa.mem.t < 3 && Math.abs(pa.mem.level - Math.round(pa.pos.y / 4)) <= 1) { pa.say(pa.mem.kind === 'seen' ? 'leadNoSeen' : 'leadNoHeard'); pa.setMode('follow'); return idle(true); }
  // you've gone off onto a floor (not just through the doorway behind it), or turned back the other way well behind it
  const back = pa.slStep !== 0 && (p.pos.y - pa.pos.y) * pa.slStep < -6;
  // (off the stairs onto a floor, and not stood in the doorway looking out at them: going first on the stairs is over)
  if ((pa.slDoor == null && pz && pz.kind === 'floor' && !stairLeadWanted(pa)) || back) { pa.setMode('follow'); return idle(); }
  const w = pa.route && pa.route[pa.ri];
  if (!w && pa.slDoor != null) {
    // through the door and in: it waits for you to come in, then goes on ahead on the floor
    pa.slWaitT += dt; pa.lookSweep = Math.sin(pa.slWaitT * 1.1) * 0.7;
    if (pz && pz.kind === 'floor' && pz.level === pa.slDoor && here.kind === 'floor') { pa.lookSweep = 0; pa.slDoor = null; pa.setMode('lead'); pa.leadT = 0; pa.leadGoal = null; pa.leadHead = null; }
    else if (pa.slWaitT > 40) { pa.lookSweep = 0; pa.slDoor = null; pa.setMode('follow'); }
    return idle();
  }
  if (!w) {
    // on the landing: it looks on down (or up) the next flight and waits for you to catch up
    pa.slWaitT += dt; pa.lookSweep = Math.sin(pa.slWaitT * 1.1) * 0.6;
    const near = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) < 3.2 && Math.abs(p.pos.y - pa.pos.y) < 1.3;
    if (near && pa.slWaitT > 1.2) {
      const L = nextLanding(pa.pos.y, pa.slStep);
      if (L === null) { pa.lookSweep = 0; pa.say('leadStairEnd'); pa.setMode('follow'); return idle(); }
      const r = routeTo(pa, L); if (!r) { pa.setMode('follow'); return idle(); }
      pa.lookSweep = 0; pa.route = r; pa.ri = 0; pa.slTo = L; pa.slWaitT = 0;
    }
    return idle();
  }
  // walking it: floor legs on the floor's own paths, the flights and doorways straight from point to point
  if (w.kind === 'floor' && here.kind === 'floor' && here.level === w.level && !w.straight && !w.enter) {
    return pa.pathTo(w.x, w.z, dt, { stop: 0.5, crouch: pa.tense > 0.5, onArrive: (ok) => { if (ok === false) { pa.setMode('follow'); return; } pa.ri++; } });
  }
  const d = Math.hypot(w.x - pa.pos.x, w.z - pa.pos.z);
  // (you're standing on the turning point, on the landing, say: near it is as good, and it goes on round you)
  const youOn = Math.hypot(w.x - p.pos.x, w.z - p.pos.z) < 0.9 && (w.y === undefined || Math.abs(p.pos.y - w.y) < 0.9);
  if ((d < 0.45 || (youOn && d < 1.4)) && (w.y === undefined || Math.abs(pa.pos.y - w.y) < 0.9)) { pa.ri++; return idle(); }
  const out = pa.steer(w.x, w.z, dt, { crouch: pa.tense > 0.5 });
  if (Math.abs(out.mz) > 0.1 && pa.speed < 0.3) {
    pa.stuckT += dt; if (pa.stuckT > 0.25) pa.openDoorAhead();
    // a turning point it can't quite stand on (a barricade on that landing, say) but is right by: on to the next
    if (pa.stuckT > 0.5 && d < 0.95 && (w.y === undefined || Math.abs(pa.pos.y - w.y) < 0.9)) { pa.ri++; pa.stuckT = 0; return idle(); }
    if (pa.stuckT > 4) { pa.stuckT = 0; pa.route = routeTo(pa, pa.slTo); pa.ri = 0; if (!pa.route) pa.setMode('follow'); } } else pa.stuckT = 0;
  return out;
}
