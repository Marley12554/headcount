// Clyde and the lift. He uses it the way anybody does: walks up to it, presses the button, stands to one side while it comes, lets
// whoever's in it out, gets in, presses his floor (or leaves that to you), moves over to make room, and gets off where he's going.
// He takes it with you, after you when you've gone without him, and by himself when it's a better way to you than the stairs.
// He knows where it is once he's seen it on that floor (clydemap.js), hasn't a card, and while it's out of use he takes the stairs.
//
// pa.trip: what he's doing about it, or null. { how: 'go' walking to it, 'wait' called and waiting, 'in' getting in, 'ride', 'out' getting off,
// to: the floor he wants (null: wherever you take it), t: how long this part has taken }
import { G } from './state.js';
import { ELEV as E } from '../world/mapdraw.js';
import { LIFT, CARD } from '../world/tower.js';
import { held } from '../levels/recall.js';
import { withYou } from './clydefind.js';

const X = E.doorX, BTN = X + E.half + 0.32; // the call button
const HALL = 12.35, IN = E.z0 + 0.95;
const lift = () => G.world.elev;
const inCar = (q) => !!(q && q.zone && q.zone.kind === 'elev');
const working = () => !!lift() && G.flag('power') && !held();
const here = (pa) => { const e = lift(); return !e.moving && Math.abs(e.y - pa.pos.y) < 0.5; };
const open = (pa) => here(pa) && lift().doorT > 0.55 && lift().state !== 'closing';
const serves = (L) => LIFT.includes(L) && !CARD.includes(L);
const knows = (pa, L) => pa.map.knows(L, X, 12.5) || pa.map.knows(L, X, 13.2);

const len = (r, from) => { let n = 0, q = from; for (const w of r) { n += Math.hypot(w.x - q.x, ((w.y ?? w.level * 4) - (q.y ?? q.level * 4)) * 1.5, w.z - q.z); q = w; } return n; };
// is the lift the way to take to floor L from here? (stairs: the way he'd go on foot, or null)
export function liftBetter(pa, L, to, stairs) {
  const z = pa.zone; if (!working() || !z || z.kind !== 'floor' || z.level === L || !serves(L) || !LIFT.includes(z.level) || !knows(pa, z.level) || pa.tripNo > G.t) return false;
  if (!stairs) return true;
  const e = lift(), d = Math.hypot(pa.pos.x - X, pa.pos.z - HALL) * 1.25, on = Math.hypot((to.x ?? X) - X, (to.z ?? HALL) - HALL) * 1.25;
  return d + on + 8 + Math.abs(e.y / 4 - z.level) * 5 + Math.abs(L - z.level) * 5 < len(stairs, { x: pa.pos.x, z: pa.pos.z, y: pa.pos.y });
}
export function startTrip(pa, to) { if (pa.trip && pa.trip.to === to) return; pa.trip = { how: 'go', to, t: 0, all: 0 }; pa.path = null; }
const drop = (pa, rest = 0) => { pa.trip = null; pa.path = null; if (rest) pa.tripNo = G.t + rest; };
const press = (fn) => { G.noiseSrc = 'partner'; fn(); G.noiseSrc = null; };
const inWay = (q) => Math.abs(q.pos.x - X) < E.half + 0.1 && q.pos.z > 12.9 && q.pos.z < 14.4; // in the doorway, or about to be

// straight to a point and stood still there, facing the doors in the end
function to(pa, x, z, dt, near = 0.16, opt = {}) {
  const d = Math.hypot(x - pa.pos.x, z - pa.pos.z);
  if (d < near) return { mx: 0, mz: 0, crouch: !!opt.crouch, run: false };
  return pa.steer(x, z, dt, { slow: d < 0.9, loose: d < 0.6, ...opt });
}
// where to stand in the car: a back corner, the one you're not in. Never in front of the doors or the buttons
function corner(pa) {
  const p = G.player, mine = pa.trip && pa.trip.side;
  const q = inCar(p) && Math.abs(p.pos.y - pa.pos.y) < 1 ? p.pos : null;
  let s = mine || (q && q.x < X ? 1 : -1);
  if (q && Math.hypot(q.x - (X + s * 1.15), q.z - (E.z1 - 0.7)) < 0.95) s = -s;
  if (pa.trip) pa.trip.side = s;
  return [X + s * 1.15, E.z1 - 0.7];
}
// Stood in it the way anybody rides one with a friend: back to the wall, turned partly to the doors and partly to you, and square to the
// doors when they're about to open. The last yard to his place he does sideways or backwards, turning as he goes: never nose to the wall
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function settle(pa, x, z, dt) {
  const e = lift(), p = G.player, d = Math.hypot(x - pa.pos.x, z - pa.pos.z); if (d > 1.1) return pa.steer(x, z, dt, { slow: d < 1.6 });
  let fx = (X - pa.pos.x) * 0.5, fz = -1; const n = Math.hypot(fx, fz); fx /= n; fz /= n;
  if (inCar(p) && Math.abs(p.pos.y - pa.pos.y) < 1 && !(e.state === 'opening' || e.state === 'open')) { const dx = p.pos.x - pa.pos.x, dz = p.pos.z - pa.pos.z, m = Math.hypot(dx, dz) || 1; fx += dx / m * 0.9; fz += dz / m * 0.9; }
  const s = Math.sign(x - X); if (fx * s > 0) fx = 0; if (fz > 0) fz = 0; // (into the car, whatever's what)
  if (Math.hypot(fx, fz) < 0.05) fz = -1;
  pa.yaw += Math.max(-3.2 * dt, Math.min(3.2 * dt, turn(pa.yaw, Math.atan2(-fx, -fz)) * Math.min(1, 7 * dt)));
  if (d < 0.14 || d < 0.3 && pa.speed < 0.05) return { mx: 0, mz: 0, crouch: false, run: false };
  const dx = x - pa.pos.x, dz = z - pa.pos.z, k = Math.min(0.55, d * 1.6) / d, cs = Math.cos(pa.yaw), sn = Math.sin(pa.yaw); return { mx: k * (dx * cs - dz * sn), mz: k * (dx * sn + dz * cs), crouch: false, run: false };
}
// and where his eyes go meanwhile: the doors, mostly, and you now and then. They open: whatever's out there. [x, y, z]
export function rideLook(pa) {
  const e = lift(), p = G.player; if (!e || !pa.zone || pa.zone.kind !== 'elev' || !pa.trip || pa.trip.how !== 'ride') return null;
  if (e.state === 'opening' || e.state === 'open' || !inCar(p) || Math.abs(p.pos.y - pa.pos.y) > 1) return [X, pa.pos.y + 1.5, E.z0 - 1];
  const T = pa.trip; if (!(T.eyeT > G.t)) { T.eye = !T.eye; T.eyeT = G.t + (T.eye ? 1.5 + Math.random() * 1.5 : 2.5 + Math.random() * 3); }
  return T.eye ? [p.pos.x, p.pos.y + 1.55, p.pos.z] : [X, pa.pos.y + 1.9, E.z0]; // (the number over the doors)
}
// through the doorway, in or out, down the middle third of it
function through(pa, z, dt, crouch) {
  const out = z < 13.5, before = out ? pa.pos.z > E.z0 + 0.2 : pa.pos.z < 13.2, off = pa.pos.x - X;
  if (before && Math.abs(off) > 0.5) return pa.steer(X + Math.sign(off) * 0.3, out ? E.z0 + 0.75 : 12.7, dt, { crouch });
  return pa.steer(X + Math.max(-0.35, Math.min(0.35, off)), z, dt, { crouch });
}

// Never stood in its doorway, whatever he's been told and however he feels: the doors wait for him, and so does everybody else. Told to
// wait there, or to hide, or stopped by a scare half way in, he used to stay put, and the lift never left. Stood still on the sill, or
// that long getting over it: all the way in if you're in there and he's with you, else all the way out and to one side; and if
// somebody's in his way, the other way. (what he means to do this frame, or null: that's fine)
const SILL = [13.05, E.z0 + 0.4], onSill = (q) => Math.abs(q.pos.x - X) < E.half + 0.2 && q.pos.z > SILL[0] && q.pos.z < SILL[1];
export function offSill(pa, dt, want) {
  const e = lift(), k = pa.zone && pa.zone.kind, S = pa.sill, lv = Math.round(pa.pos.y / 4); if (!e || k !== 'floor' && k !== 'elev' || !LIFT.includes(lv)) { pa.sill = null; return null; }
  const on = onSill(pa), stays = ['wait', 'hide', 'flee'].includes(pa.mode) || pa.hideHere;
  if (!on && !(S && S.way === 'out' && stays && S.t - S.at < 7)) { pa.sill = null; return null; }
  const s = S || (pa.sill = { t: 0, still: 0, way: null, n: 0 }); s.t += dt; s.still = Math.hypot(want.mx, want.mz) < 0.1 || pa.speed < 0.15 ? s.still + dt : 0;
  if (!s.way) {
    if (s.still < 0.3 && s.t < 1.5) return null;
    s.z = pa.pos.z; s.way = here(pa) && inCar(G.player) && Math.abs(G.player.pos.y - pa.pos.y) < 1 && !stays && e.gap() > 0.45 || k === 'elev' && !stays ? 'in' : 'out'; s.at = s.t;
  }
  // not getting anywhere that way
  if (on && s.t - s.at > 1.2) { const got = Math.abs(pa.pos.z - s.z) > 0.15; s.at = s.t; s.z = pa.pos.z; if (!got && s.n++ < 9) s.way = s.way === 'in' ? 'out' : 'in'; if (s.way === 'in' && e.gap() < 0.45 && k !== 'elev') s.way = 'out'; }
  const crouch = !!want.crouch && pa.tense > 0.75; pa.path = null;
  // (straight there, forwards or backwards as he stands: no turning round in it)
  const go = (x, z) => { const dx = x - pa.pos.x, dz = z - pa.pos.z, k = 0.75 / (Math.hypot(dx, dz) || 1), cs = Math.cos(pa.yaw), sn = Math.sin(pa.yaw); return { mx: k * (dx * cs - dz * sn), mz: k * (dx * sn + dz * cs), crouch, run: false }; }, mid = X + Math.max(-0.45, Math.min(0.45, pa.pos.x - X));
  if (s.way === 'in') return go(mid, IN + 0.3);
  // (out of it, and then not in front of it either, if that's where he's to stay)
  if (on) { if (pa.trip) pa.trip = null; return go(mid, HALL - 0.2); }
  const x = X + (s.side || (s.side = pa.pos.x < X ? -1 : 1)) * 1.45; if (Math.hypot(x - pa.pos.x, HALL - pa.pos.z) < 0.3) { pa.sill = null; return null; }
  return to(pa, x, HALL, dt, 0.25, { crouch });
}

// one frame of it. null: nothing to do with the lift just now
export function liftStep(pa, dt) {
  const e = lift(), z = pa.zone, p = G.player; if (!e || !z) { pa.trip = null; return null; }
  const still = { mx: 0, mz: 0, crouch: pa.crouchNow && pa.tense > 0.75, run: false };
  let T = pa.trip;
  if (z.kind === 'elev' || (T && (T.how === 'out' || T.how === 'in') && pa.pos.z > 13.35 && Math.abs(pa.pos.x - X) < 1.2 && pa.pos.z < 14.2)) {
    if (!T) T = pa.trip = { how: 'ride', to: null, t: 0, all: 0 };
    T.t += dt; T.all += dt;
    const you = inCar(p) && Math.abs(p.pos.y - pa.pos.y) < 1, lv = Math.round(pa.pos.y / 4), yz = pa.you().zone;
    // what's out there, with the doors open: he wants them shut
    if (here(pa) && e.state === 'open' && !held() && pa.seeing && pa.tense > 0.5 && !(T.shut > G.t) && Math.hypot(p.pos.x - X, p.pos.z - 13) > 1.4) { T.shut = G.t + 1.5; press(() => e.pressDoor(e.dbtns[1])); }
    // is this where he gets off? you've got off here (or were never on), or it's the floor he was after, or you want him out there
    const order = !['follow', 'seek', 'wait'].includes(pa.mode), yours = withYou(pa) && yz && yz.kind === 'floor' ? yz.level : null;
    let off = false;
    // (in it together: wherever you take it. A floor he was after before that is old news: he used to stay in for it when you got off)
    if (you) { T.to = null; T.gone = 0; off = order; }
    else {
      T.gone = (T.gone || 0) + dt; const told = pa.mode === 'wait' && !pa.waitingForYou;
      off = T.to !== null && lv === T.to && (yours === null || yours === lv) || !told && (yours === lv || order || yours === null && (T.to === null || here(pa) && T.shared === lv) && T.gone > 0.4);
      if (off && yours === lv) T.to = null;
    }
    if (you && here(pa)) T.shared = lv; // (the floor you were both last at the door of)
    if (T.how === 'in' && pa.pos.z > IN - 0.25) { T.how = 'ride'; T.t = 0; }
    if (off && !e.moving && T.how !== 'in') {
      if (!here(pa)) return still;
      if (e.doorT < 0.95 && T.how !== 'out') { if (e.state === 'idle' || e.state === 'closing') { if (!(T.press > G.t)) { T.press = G.t + 1; press(() => e.pressDoor(e.dbtns[0])); } } return to(pa, X + (pa.pos.x < X ? -0.45 : 0.45), IN + 0.25, dt); }
      // (you first, if you're on your way out as well)
      if (T.how !== 'out' && inWay(p) && T.t < 4 && p.speed > 0.2) return still;
      T.how = 'out'; return through(pa, HALL - 0.2, dt);
    }
    if (T.how === 'out') return through(pa, HALL - 0.2, dt); // (begun: he sees it through)
    if (T.how === 'in') return through(pa, IN + 0.3, dt);
    // on his own, and it isn't going anywhere: his floor
    if (!you && T.to === null && yours !== null && yours !== lv) T.to = yours;
    if (!you && T.to !== null && !e.moving && !e.calls.has(T.to) && lv !== T.to && T.t > 0.6) {
      if (!working() || !serves(T.to)) { T.to = null; return still; }
      // (over to the buttons first)
      const bx = E.x1 - 0.62, bz = E.z0 + 0.62; if (Math.hypot(pa.pos.x - bx, pa.pos.z - bz) > 0.3 && T.t < 6) return to(pa, bx, bz, dt, 0.28);
      const b = e.buttons.find((q) => q.L === T.to); press(() => { b.lit = 1; b.in = 0.22; G.audio && G.audio.play('beep', { pos: { x: E.x1 - 0.42, y: pa.pos.y + 1.2, z: E.z0 + 0.1 }, vol: 0.5 }); e.goTo(T.to); }); T.t = 0;
    }
    const [cx, cz] = corner(pa); return settle(pa, cx, cz, dt);
  }
  if (z.kind !== 'floor') { pa.trip = null; return null; }
  if (!T) return null;
  T.t += dt; T.all += dt;
  if (T.how === 'ride') { pa.trip = null; return null; }
  if (T.how === 'out') { if (pa.pos.z > 12.75 && T.t < 8) return through(pa, HALL - 0.2, dt); arrived(pa); return null; }
  // not any more: you're on this floor after all, it's been stopped, or it's taking for ever
  const yz = pa.you().zone, youIn = inCar(p) && here(pa) && withYou(pa);
  if (T.to === null ? !yz || yz.kind !== 'elev' : withYou(pa) && yz && yz.kind === 'floor' && yz.level === z.level) { drop(pa); return null; }
  if (!working() && !youIn || T.all > 75) { drop(pa, 60); return null; }
  if (T.to === null && !here(pa)) { drop(pa); return null; } // (you've gone without him: clydefollow.js works out what next)
  const near = Math.hypot(pa.pos.x - X, pa.pos.z - HALL);
  if (T.how === 'go') {
    if (near > 2.2 || pa.path && near > 1.9) return pa.pathTo(X + (pa.pos.x < X ? -0.6 : 0.6), HALL, dt, { run: pa.tense < 0.3 && near > 6, stop: 0.4, exact: true, onArrive: (ok) => { if (ok === false) drop(pa, 60); } });
    T.how = 'wait'; T.t = 0; pa.path = null;
  }
  if (T.how === 'wait') {
    if (open(pa) || here(pa) && e.state === 'opening') {
      // it's here: whoever's getting off gets off
      const coming = inWay(p) && Math.abs(p.pos.y - pa.pos.y) < 1, mo = G.monster, it = mo && mo.active && mo.pos.y > pa.pos.y - 1 && mo.pos.y < pa.pos.y + 1 && inWay(mo);
      if (e.doorT > 0.6 && !it && (!coming || T.let > 1.6)) { T.how = 'in'; T.t = 0; return through(pa, IN + 0.3, dt); }
      if (coming) T.let = (T.let || 0) + dt;
    } else if (!(T.press > G.t) && !e.calls.has(z.level) && !(e.moving && e.target === z.level)) {
      // the button: near enough to reach it
      if (Math.hypot(pa.pos.x - BTN, pa.pos.z - 12.95) > 0.4 && T.t < 5) return to(pa, BTN, 12.9, dt, 0.35);
      T.press = G.t + 3; T.t = 1; press(() => e.call(z.level, e.landing.get(z.level)));
    }
    // and to one side of it, out of the way of the doors
    return to(pa, X + 1.35, HALL, dt, 0.25);
  }
  // getting in, and they're shutting on him: they'd come back, but he isn't one to jump for it unless he's in them already
  if (T.how === 'in') {
    if (T.t > 6 || (e.gap() < 0.4 || !here(pa)) && pa.pos.z < 13.35) { T.how = 'wait'; T.t = 0; return still; }
    return through(pa, IN + 0.3, dt);
  }
  return null;
}
// off it, and on a floor he's only just come to: you're about somewhere
function arrived(pa) {
  const T = pa.trip, u = pa.u, L = pa.zone.level; pa.trip = null; pa.path = null; pa.way = null; pa.route = null;
  if (u && !withYou(pa) && u.zone && (u.zone.kind === 'elev' || T.to === L && Math.abs(u.y - L * 4) > 2)) Object.assign(u, { x: X, y: L * 4, z: HALL - 1.5, zone: G.world.zones.get(L), vx: 0, vz: 0, speed: 0, how: 'guess' });
}

// ---------------- you're in it and he isn't (clydefollow.js) ----------------
export function afterYou(pa, dt, crouch) {
  const e = lift(), z = pa.zone; if (!e || z.kind !== 'floor') return null;
  // it's stood here: in with you
  if (here(pa)) { startTrip(pa, null); return liftStep(pa, dt); }
  if (pa.pos.y === undefined) return null;
  // gone up or down with you. If he's by it he can see on the sign over the doors where it stops; otherwise he goes there and looks
  if (Math.hypot(pa.pos.x - X, pa.pos.z - HALL) > 4) return knows(pa, z.level) ? pa.pathTo(X + 1.2, HALL, dt, { crouch, stop: 0.6, run: pa.tense < 0.3 }) : pa.explore(X, HALL, dt, { crouch, run: pa.tense < 0.3 }); // (never seen it: to where the noise came from)
  // (stood watching the sign, not off looking for you round the corner)
  if (e.moving || e.state === 'closing' && e.calls.size) return { mx: 0, mz: 0, crouch, run: false };
  const L = e.level; if (L === z.level) return null;
  Object.assign(pa.u, { x: X, y: L * 4, z: HALL - 1.5, zone: G.world.zones.get(L), vx: 0, vz: 0, speed: 0, how: 'guess' });
  // (that's where you got off. The same way, unless it can't be had)
  if (working() && serves(L) && LIFT.includes(z.level) && !(pa.tripNo > G.t)) startTrip(pa, L);
  return null;
}
// the way to another floor: by the lift, if that's better than what he'd walk. True: he's set off for it
export function takeLift(pa, L, at) {
  if (pa.trip) return pa.trip.to === L;
  const z = pa.zone; if (!z || z.kind !== 'floor') return false;
  const r = pa.way && pa.way.r !== undefined ? pa.way.r : pa.route;
  if (!liftBetter(pa, L, at, r && r.length ? r : null)) return false;
  startTrip(pa, L); return true;
}
