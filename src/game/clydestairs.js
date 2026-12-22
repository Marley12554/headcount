// You go first, in the stairwell. On a floor "first" means a few steps ahead of you; on the stairs it means down
// (or up) the next flight before you, to the next landing, where it stops and looks on down the flight until you've
// caught up, then takes the next one. (It used to drop the order the moment either of you was on the stairs: said
// "Me first", then just followed; or, already on a landing, "Get me on the same floor first.")
import { G } from './state.js';
import { stairDoorSpot } from './route.js';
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

export function startStairLead(pa) {
  const p = G.player;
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
  const back = (p.pos.y - pa.pos.y) * pa.slStep < -6;
  if ((pz && pz.kind === 'floor' && !stairLeadWanted(pa) && Math.hypot(p.pos.x - DOOR_FLOOR[0], p.pos.z - DOOR_FLOOR[1]) > 4) || back) { pa.setMode('follow'); return idle(); }
  const w = pa.route && pa.route[pa.ri];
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
