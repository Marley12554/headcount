// Getting about: it is always somewhere in the building and gets anywhere only on foot. Along the floors, through doors, up
// and down the stairs, and up the lift shaft to a floor the stairs don't reach. Also what a line of sight is, from any
// place in the building to any other. What it wants is brain.js.
import { held } from '../levels/recall.js';
import { BOTTOM_FLOOR, LIFT, LIFT_TOP, ROOF, ROOF_Y } from '../world/tower.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { emit } from '../game/events.js';
import { planRoute } from '../game/route.js';
import { STAIR as S, STAIRS, stairAt, nearestStair } from '../world/mapdraw.js';
import { clamp, damp, dampAngle } from '../util.js';

export const SS = 0.2;
const SHAFT = new Set(LIFT);     // floors with a lift landing
export const LANDING = [24.5, 12.85], IN_SHAFT = [24.5, 15.5];
// can it see you through the window in a shut door (you and Clyde always can)
export const SEES_THROUGH_DOOR_GLASS = true;

// is this point inside a stairwell's concrete (landings, flights, walls), or out of any stairwell? the well itself is open.
export function stairSolid(x, y, z) {
  const st = stairAt(x, z); if (!st) return true;
  x = st.X(x); z = st.Z(z);
  if (x > S.wx0 && x < S.wx1 && z > S.mid && z < S.land) return false;
  const yl = y - Math.floor(y / 4) * 4;
  if (z >= S.land) return yl > 3.76 || yl < 0.02;
  if (z <= S.mid) return yl > 1.76 && yl < 2.02;
  const run = S.land - S.mid;
  const fl = x >= S.wx1 ? 2 * (S.land - z) / run : 2 + 2 * (z - S.mid) / run;
  return (yl > fl - 0.5 && yl < fl + 0.02) || (yl + 4 > fl - 0.5 && yl + 4 < fl + 0.02);
}
// (a little past the door side: someone stepping through it is on the stairs)
export const inStairXZ = (x, z) => stairAt(x, z, 0.05);
// whose doorway is this near (within r of its door), on this storey
export const byStairDoor = (x, z, r, L = null) => { const s = nearestStair(x, z, L); return Math.hypot(x - s.mouth[0], z - s.mouth[1]) < r ? s : null; };

// where something is: a floor, the stairs, the lift shaft (or the car), or out of the building
// stood on the way down, or getting on or off it, before it has gone down out of reach: as good as on the roof, at the open
// gate. Nothing about being there keeps you safe; setting off does
export const RIDE_LOW = ROOF_Y - 1.8, GATE_Z = 1.25;
export function atTheGate(pos) { const R = G.roofST; return !!(R && (R.riding || R.stepping) && !R.landed && pos.y > RIDE_LOW && pos.z < 1); }
// how far in from the edge to go to get to someone there, or just where they are
export const zTo = (pos) => (atTheGate(pos) ? GATE_Z : pos.z);
// someone's place with where to go to get to them
export function whereabouts(pos, zone) { return { ...placeOf(pos, zone), x: pos.x, y: pos.y, z: zTo(pos) }; }
export function placeOf(pos, zone) {
  const k = zone ? zone.kind : 'outside';
  if (k !== 'floor' && atTheGate(pos)) return { where: 'floor', level: ROOF };
  if (k === 'floor' || k === 'plenum') return { where: 'floor', level: zone.level };
  if (k === 'stair') return { where: 'stair', level: Math.round(pos.y / 4), stair: zone.stair || nearestStair(pos.x, pos.z) };
  // (in the lift with its doors open: that's only a small room off that floor)
  if (k === 'elev') { const el = G.world.elev; return { where: el && !el.moving && el.doorT >= 0.5 ? 'floor' : 'elev', level: Math.round(pos.y / 4) }; }
  return { where: 'outside', level: null };
}

// the safe room: somewhere it doesn't fit into
// the low way into the safe room nearest to (q.x, q.z): where to stand outside it (x, z), and a point just inside (ix, iz); the
// middle of it (cx, cz), which way is in (nx, nz), half as wide as it is (hw)
export const denWay = (f, q) => {
  let best = null, bd = 1e9; const S = f && f.safe; if (!S) return null;
  for (const r of f.lows || []) { if (!r.hole) continue; const X = r.axis === 'x', m = (r.a0 + r.a1) / 2, o = (X ? r.c > (S[1] + S[3]) / 2 : r.c > (S[0] + S[2]) / 2) ? 1 : -1, at = (k) => (X ? [m, r.c + o * k] : [r.c + o * k, m]), [x, z] = at(0.95), [ix, iz] = at(-0.7), [nx, nz] = X ? [0, -o] : [-o, 0], [cx, cz] = at(0), d = Math.hypot(x - q.x, z - q.z); if (d < bd) { bd = d; best = { x, z, ix, iz, cx, cz, nx, nz, hw: (r.a1 - r.a0) / 2 }; } }
  return best;
};
export const inSafe = (p) => { const q = p.zone && p.zone.kind === 'floor' && p.zone.floor && p.zone.floor.safe; return !!q && p.pos.x > q[0] && p.pos.x < q[2] && p.pos.z > q[1] && p.pos.z < q[3]; };

export class Nav {
  constructor(mo) {
    this.mo = mo; this.where = 'floor';
    this.legs = null; this.li = 0; this.legPath = null;
  }
  // the monster's own place, kept up as it moves
  myPlace() { const p = { where: this.where, level: this.where === 'floor' ? this.mo.level : Math.round(this.mo.pos.y / 4) }; if (p.where === 'stair') p.stair = this.stair; return p; }
  // the stairwell it is in, or whose door it is nearest to. Always worked out from where it stands
  get stair() { return nearestStair(this.mo.pos.x, this.mo.pos.z); }
  headPos(v = tv) { return this.mo.body.headWorld(v); }
  facing() { return this.mo.yaw + (this.mo.body._yaw || 0); }
  // a clear line between a and b, each in its own place. Only the stairwell, its open doors and a shared floor
  // let sight through (the lift shaft and the car keep it in)
  // glass: through a door's window too (it can; SEES_THROUGH_DOOR_GLASS switches that off for it alone)
  lineClear(a, pa, b, pb, glass = SEES_THROUGH_DOOR_GLASS) {
    const o = { doorGlass: glass };
    if (pa.where === 'floor' && pb.where === 'floor') {
      if (pa.level !== pb.level) return false;
      const f = G.world.floors.get(pa.level); if (!f) return false;
      return !f.grid.losBlocked(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z, o);
    }
    if (pa.where === 'stair' && pb.where === 'stair') {
      const n = Math.ceil(a.distanceTo(b) / 0.15);
      for (let k = 1; k < n; k++) { const t = k / n; if (stairSolid(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false; }
      return true;
    }
    // one on a floor, one in the stairs: only through that floor's open stair door, the stair one on its landing
    if ((pa.where === 'floor' && pb.where === 'stair') || (pa.where === 'stair' && pb.where === 'floor')) {
      const [fp, sp, fl] = pa.where === 'floor' ? [a, b, pa.level] : [b, a, pb.level];
      const st = nearestStair(sp.x, sp.z), d = st.door(fl);
      if (!d) return false;
      if (Math.abs(sp.y - (fl * 4 + 1.5)) > 1.6 || st.Z(sp.z) < S.land - 0.2) return false;
      const f = G.world.floors.get(fl); if (!f) return false;
      if (d.openAmt < 0.35) { // shut, or nearly: through its window, if the line between them goes that way
        if (!glass || d.barricade || !d.throughWindow(fp.x, fp.y - f.y, fp.z, sp.x, sp.y - f.y, sp.z)) return false;
        const mx = st.mouth[0], t = (mx - fp.x) / (sp.x - fp.x); // up to the doorway on the floor's side; the landing beyond is clear
        return t > 0 && t < 1 && !f.grid.losBlocked(fp.x, fp.y - f.y, fp.z, mx, fp.y - f.y + (sp.y - fp.y) * t, fp.z + (sp.z - fp.z) * t, o);
      }
      return !f.grid.losBlocked(fp.x, fp.y - f.y, fp.z, st.mouth[0], sp.y - f.y, st.mouth[1]);
    }
    return false;
  }
  // walk to a place anywhere in the building. speed in m/s; run: doors are rammed, not opened
  // stairs: { via, cost } says which stairwell to take, or how much it would rather not take each (see planRoute)
  go(dest, { speed = 1.2, stopAt = 0.45, stairs = null, run = false } = {}) {
    // (off the edge of the roof, at the gate: as far as the edge, where it can look over. It stopped some way short, looked at
    // nothing and went away: you could stand there for good, a little way down)
    if (dest && dest.where === 'floor' && dest.level === ROOF && dest.z < GATE_Z) { dest = { ...dest, z: GATE_Z }; stopAt = Math.min(stopAt, 0.45); }
    this.goOpts = { speed, stopAt, stairs, run }; this.callT = undefined;
    this.legs = this.shutOut(dest) ? null : this.planLegs(dest);
    this.li = 0; this.legPath = null; this.dest = dest;
    this.mo.path = null;
    return !!this.legs;
  }
  // is that place behind a locked door, from here (it can't be got to: no use setting off)
  shutOut(dest) {
    const mo = this.mo, on = this.where === 'floor' && G.world.floors.get(mo.level); let mine = 0;
    if (on) { const P = on.parts(); mine = P.cut && on.partAt(mo.pos.x, mo.pos.z) || P.main; on.penned = mine !== P.main; } // (shut in by a lock, wherever it's off to: it gets itself out)
    const f = dest.where === 'floor' && G.world.floors.get(dest.level); if (!f) return false;
    const P = f.parts(); if (!P.cut) return false;
    const to = f.partAt(dest.x, dest.z);
    return !!to && to !== (f === on ? mine : P.main) && !(f === on && f.penned);
  }
  arrived() { return this.legs && this.li >= this.legs.length; }
  planLegs(dest) {
    const mo = this.mo, me = this.myPlace();
    const pass = (d) => !d || d.monsterOk !== false && (!d.lock || d.lock.type !== 'jammed' && (d.lock.type !== 'chain' || this.k.roofOpen || d.isOpen)); // (what's come down against floor 2's doors stops it as it stops you: it has the lift shaft)
    const from = { level: me.level, x: mo.pos.x, z: mo.pos.z, inStair: me.where === 'stair' };
    if (me.where === 'shaft') {
      // finish the climb to the nearest landing first, then plan the rest from that floor
      const L = this.shaftLevel();
      return [{ kind: 'shaft', x: IN_SHAFT[0], y: L * 4, z: IN_SHAFT[1] }, { kind: 'pry', level: L }, { kind: 'floor', level: L, x: LANDING[0], z: LANDING[1], unpry: L, enter: true }, { kind: 'replan' }];
    }
    if (dest.where === 'stair') {
      // which stairwell: the one named, or the one the point is in; else the one it's in, or the nearest that goes there
      const st = dest.stair || (dest.x !== undefined ? nearestStair(dest.x, dest.z) : from.inStair && me.stair.has(dest.level) ? me.stair : nearestStair(mo.pos.x, mo.pos.z, dest.level));
      const [lx, lz] = st.landPt, only = { via: st };
      if (from.inStair && me.stair !== st) {
        // it's in the other one: out onto a floor first, then in by that one's door
        return this.stairLegs(from, { level: dest.level, x: lx, z: lz, stair: st }, pass);
      }
      // somewhere on the landing of the floor it's on (or the landing it's on): through the door and across, no more
      const onLanding = dest.x !== undefined && Math.abs((dest.y ?? dest.level * 4) - dest.level * 4) < 0.35 && st.Z(dest.z) > 18.2;
      const across = onLanding ? [{ kind: 'stair', level: dest.level, x: st.X(clamp(st.X(dest.x), 18.9, 22.1)), z: st.Z(clamp(st.Z(dest.z), 18.7, 21.1)), y: dest.level * 4 }] : [];
      // somewhere on a flight: the way up (or down) the stairs as far as where they are on it, then to them
      if (dest.x !== undefined && dest.y !== undefined && !onLanding) {
        const up = dest.y > dest.level * 4, nl = dest.level + (up ? 1 : 0), lo = up ? dest.level : dest.level - 1;
        const r2 = this.stairLegs(from, { level: up ? nl + 0 : lo, x: lx, z: lz }, pass, only) || this.stairLegs(from, { level: dest.level, x: lx, z: lz }, pass, only);
        if (r2) {
          const going = r2.filter((w) => w.kind === 'stair');
          const ys = going.map((w) => w.y), climbing = ys.length > 1 && ys[ys.length - 1] > ys[0];
          const i = r2.findIndex((w) => w.kind === 'stair' && (climbing ? w.y > dest.y + 0.05 : w.y < dest.y - 0.05));
          if (i > 0) return [...r2.slice(0, i), { kind: 'stair', level: dest.level, x: dest.x, z: dest.z, y: dest.y }];
        }
      }
      // a landing or flight by a floor it can't get onto (no floor there, or the route ends short of it): up or down
      // the stairs toward a floor beyond it that it can reach, stopping where they are
      if (!G.world.floors.has(dest.level) || (dest.y !== undefined && !onLanding)) {
        const th = this.stairThrough(from, dest, pass, st);
        if (th) return th;
      }
      if (!from.inStair && from.level === dest.level) {
        const dr = st.door(dest.level);
        if (dr && !pass(dr) && !dr.isOpen) return null;
        return [{ kind: 'floor', level: dest.level, x: st.X(17.5), z: st.Z(20.7), door: true }, { kind: 'stair', level: dest.level, x: lx, z: lz, y: dest.level * 4 }, ...across];
      }
      if (from.inStair && Math.abs(mo.pos.y - dest.level * 4) < 0.35 && st.Z(mo.pos.z) > 18.2) return [{ kind: 'stair', level: dest.level, x: lx, z: lz, y: dest.level * 4 }, ...across].slice(across.length ? 1 : 0);
      const r = this.stairLegs(from, { level: dest.level, x: lx, z: lz }, pass, only);
      if (!r) return null;
      // the stairs part only: stop on that landing
      const cut = r.findIndex((w) => w.kind === 'stair' && w.level === dest.level && Math.abs(w.y - dest.level * 4) < 0.1 && w.x === lx);
      return cut >= 0 ? [...r.slice(0, cut + 1), ...across] : r;
    }
    const to = { level: dest.level, x: dest.x, z: dest.z };
    if (from.level === to.level && !from.inStair) return [{ kind: 'floor', level: to.level, x: to.x, z: to.z }];
    const r = this.stairLegs(from, to, pass);
    if (r) return r;
    return this.shaftLegs(from, to, pass) || this.callLegs(from, to);
  }
  // a route on the stairs past a point (dest.y, on a flight or a landing with no floor), toward the first floor beyond it
  // in that direction that it can get to, cut where the point is
  stairThrough(from, dest, pass, st) {
    // its own floor's stair door has to let it through
    if (!from.inStair) { const dr = st.door(from.level); if (dr && !dr.isOpen && !pass(dr)) return null; }
    const y = dest.y ?? dest.level * 4, myY = from.inStair ? this.mo.pos.y : from.level * 4, up = y > myY + 0.05;
    const levels = [...G.world.floors.keys()].filter((L) => (up ? L * 4 >= y - 0.05 : L * 4 <= y + 0.05) && L !== from.level && st.has(L)).sort((a, b) => (up ? a - b : b - a));
    const px = dest.x ?? st.landPt[0], pz = dest.z ?? st.landPt[1];
    for (const L of levels) {
      // (the doors of the floors beyond don't matter: it stops on the stairs short of them)
      const r = this.stairLegs(from, { level: L, x: st.X(17.5), z: st.Z(20.7) }, () => true, { via: st });
      if (!r) continue;
      const i = r.findIndex((w) => w.kind === 'stair' && (up ? w.y > y + 0.05 : w.y < y - 0.05) || w.kind === 'floor' && w.level === L);
      if (i < 0) continue;
      return [...r.slice(0, i), { kind: 'stair', level: Math.round(y / 4), x: px, z: pz, y }];
    }
    return null;
  }
  // opts.via: only by that stairwell; opts.cost(place): so many metres dearer, or Infinity for not that one (see route.js)
  stairLegs(from, to, pass, opts = null) {
    const r = planRoute(from, to, { ...(this.goOpts && this.goOpts.stairs), ...opts, pass: (d) => pass(d) });
    // on the stairs already: a point it is past (between it and the next) is not gone back to
    if (r && from.inStair) {
      const P = this.mo.pos, dd = (a, q) => Math.hypot(a.x - q.x, (a.y ?? 0) - (q.y ?? 0), a.z - q.z);
      while (r.length > 1 && r[0].kind === 'stair' && r[1].kind === 'stair' && dd(P, r[0]) < 2.5 && dd(P, r[1]) < dd(r[0], r[1]) - 0.05) r.shift();
      // the route may start from a landing it has already left behind (it's partway up a flight): start it from the
      // piece of the stairs it is on
      let bi = -1, bd = 1.3;
      for (let i = 0; i + 1 < r.length; i++) {
        const a = r[i], q = r[i + 1]; if (a.kind !== 'stair' || q.kind !== 'stair') continue;
        const ax = a.x, ay = a.y ?? 0, az = a.z, vx = q.x - ax, vy = (q.y ?? 0) - ay, vz = q.z - az, l2 = vx * vx + vy * vy + vz * vz || 1;
        const t = clamp(((P.x - ax) * vx + (P.y - ay) * vy + (P.z - az) * vz) / l2, 0, 1);
        const dseg = Math.hypot(P.x - ax - vx * t, P.y - ay - vy * t, P.z - az - vz * t);
        if (dseg < bd) { bd = dseg; bi = i; }
      }
      if (bi > 0) r.splice(0, bi + 1);
    }
    return r;
  }
  // the lift shaft: prise the landing doors, climb, prise the ones on the floor it wants (only between floors
  // that have a landing, and not through the car)
  shaftLegs(from, to, pass) {
    // the car was in its way just now: not that way for a while
    if (this.k.carBlockT && G.t - this.k.carBlockT < 40 && from.level !== undefined && this.where !== 'shaft') return null;
    // where to get into it: here if it can, or by the stairs to another landing, so long as the car isn't stood in between
    const el = G.world.elev, car = el && !el.moving ? el.level : null, clear = (L) => car === null || car < Math.min(L, to.level) || car > Math.max(L, to.level);
    let pre = null, start = null;
    if (!SHAFT.has(to.level)) { /* nothing opens there: only by way of another floor */ }
    else if (!from.inStair && SHAFT.has(from.level) && clear(from.level)) { start = from.level; pre = [{ kind: 'floor', level: start, x: LANDING[0], z: LANDING[1] }]; }
    else for (const L of [...SHAFT].filter((L) => L !== to.level && L !== from.level && G.world.floors.has(L) && clear(L)).sort((a, b) => Math.abs(a - from.level) - Math.abs(b - from.level))) {
      const r = planRoute(from, { level: L, x: LANDING[0], z: LANDING[1] }, { pass }); if (r) { pre = r; start = L; break; }
    }
    const climb = (A, Z) => [
      { kind: 'pry', level: A },
      { kind: 'shaft', x: IN_SHAFT[0], y: A * 4, z: IN_SHAFT[1], unpry: A },
      { kind: 'shaft', x: IN_SHAFT[0] - 1.2, y: A * 4 + 0.3, z: IN_SHAFT[1] + 1.4 },
      { kind: 'shaft', x: IN_SHAFT[0] - 1.2, y: Z * 4 + 0.3, z: IN_SHAFT[1] + 1.4, climb: true },
      { kind: 'shaft', x: IN_SHAFT[0], y: Z * 4, z: IN_SHAFT[1] },
      { kind: 'pry', level: Z },
      { kind: 'floor', level: Z, x: LANDING[0], z: LANDING[1], unpry: Z, enter: true }];
    if (!pre && !from.inStair && SHAFT.has(from.level)) {
      // the car's in the way, and its own stair doors are blocked: up (or down) the shaft to another floor first, and by the stairs from there
      const A = from.level, free = (L) => car === null || car < Math.min(L, A) || car > Math.max(L, A);
      for (const M of [...SHAFT].filter((L) => L !== A && L !== to.level && G.world.floors.has(L) && free(L)).sort((a, b) => Math.abs(a - A) - Math.abs(b - A))) {
        const r = planRoute({ level: M, x: LANDING[0], z: LANDING[1] }, to, { pass }); if (r) return [{ kind: 'floor', level: A, x: LANDING[0], z: LANDING[1] }, ...climb(A, M), ...r];
      }
    }
    if (!pre) return null;
    return [...pre, ...climb(start, to.level), { kind: 'floor', level: to.level, x: to.x, z: to.z }];
  }
  // the only way there is the shaft, and the car's stood in it at that floor: it has the car away from there, the way anyone would
  callLegs(from, to) {
    const el = G.world.elev, p = G.player; if (!el || el.moving || el.level !== to.level && el.level !== from.level || from.inStair || !SHAFT.has(from.level) || !G.flag('power') || this.goOpts && this.goOpts.called) return null;
    if (Math.abs(p.pos.y - el.y) < 1.5 && el.playerInside(p.pos) || held()) return null;
    // (stood at its own floor instead: sent off the other way)
    const Ls = [...SHAFT].filter((L) => G.world.floors.has(L)), C = el.level !== from.level ? from.level : to.level > from.level ? Math.min(...Ls) : Math.max(...Ls); if (C === el.level) return null;
    return [{ kind: 'floor', level: from.level, x: LANDING[0] + 0.7, z: LANDING[1] }, { kind: 'call', level: C }, { kind: 'replan' }];
  }
  shaftLevel() { return clamp(Math.round(this.mo.pos.y / 4), BOTTOM_FLOOR, LIFT_TOP); }
  // one step of whatever leg it is on. Returns true while moving
  walk(dt) {
    const mo = this.mo, b = mo.body;
    if (!this.legs || this.li >= this.legs.length) { b.speed = damp(b.speed, 0, 8, dt); return false; }
    const w = this.legs[this.li], o = this.goOpts;
    // stood in the lift: out of it first, the way it came in
    if (this.where === 'floor' && G.world.elev && G.world.elev.playerInside(mo.pos)) {
      const X = LANDING[0], off = mo.pos.x - X, z = Math.abs(off) > 0.5 && mo.pos.z > 14.35;
      mo.path = [[mo.pos.x, mo.pos.z], [X + clamp(off, -0.4, 0.4), z ? 14.3 : LANDING[1]]]; mo.pi = 1; mo.doorWait = null; mo.followPath(dt, Math.min(o.speed, 2.2), { stopAt: 0.1, quietDoors: false }); this.legPath = null; return true;
    }
    const last = this.li === this.legs.length - 1;
    if (w.kind === 'floor') {
      if (this.where === 'shaft') {
        // out through the gap it made, onto the landing
        return this.straight(dt, { x: w.x, y: w.level * 4, z: w.z }, 0.9, () => { this.where = 'floor'; mo.level = w.level; mo.pos.y = w.level * 4; this.li++; this.legPath = null; });
      }
      // in through the stair door: straight through the doorway and a couple of steps on, clear of its leaf
      if ((w.enter || w.straight) && (this.where === 'stair' || this.throughDoor)) {
        this.throughDoor = !w.straight;
        if (this.where === 'stair' && Math.abs(mo.pos.y - w.level * 4) < 0.6) { const dr = this.stair.door(w.level); if (dr && dr.openAmt < 0.5) { this.stairDoor(o.speed > 3); b.speed = damp(b.speed, 0, 8, dt); return this.wontOpen(dt); } }
        return this.straight(dt, { x: w.x, y: w.level * 4, z: w.z }, Math.min(o.speed, 2), () => { this.where = 'floor'; mo.level = w.level; mo.pos.y = w.level * 4; this.li++; this.legPath = null; });
      }
      this.throughDoor = false;
      if (this.where !== 'floor' || mo.level !== w.level) {
        // coming off the stairs or out of the shaft onto this floor
        if (Math.abs(mo.pos.y - w.level * 4) < 0.6) { this.where = 'floor'; mo.level = w.level; mo.pos.y = w.level * 4; }
        else { this.li++; return true; }
      }
      if (w.unpry !== undefined) this.pry(w.unpry, Math.max(0, (this.pryHold || 0) - dt)), this.pryHold = Math.max(0, (this.pryHold || 0) - dt);
      const f = mo.floor;
      // pressing on and getting nowhere (something in the way the map doesn't know of): go round it
      if (b.speed <= 0.4 && this.stuck) { this.stuck.t = this.stuck.r = 0; this.stuck.x = mo.pos.x; this.stuck.z = mo.pos.z; } // (setting off again after standing about isn't getting nowhere)
      if (mo.waitT <= 0 && b.speed > 0.4) {
        const sk = this.stuck || (this.stuck = { x: mo.pos.x, z: mo.pos.z, t: 0, n: 0, bad: [] });
        // (how far it has been from where it was, not where it ends up: out and back again isn't stuck)
        sk.t += dt; sk.r = Math.max(sk.r || 0, Math.hypot(mo.pos.x - sk.x, mo.pos.z - sk.z));
        if (sk.t > 1.5) {
          if (sk.r < 0.25) {
            sk.n++; sk.bad.push([mo.pos.x, mo.pos.z, G.t]); if (sk.bad.length > 8) sk.bad.shift();
            let dn = null; for (const dd of mo.doors()) if (Math.hypot(dd.mid.x - mo.pos.x, dd.mid.z - mo.pos.z) < 1.6) dn = dd;
            const why = dn ? `door ${dn.kind} open ${dn.isOpen} ${dn.openAmt.toFixed(2)}${dn.closing ? ' closing' : ''}` : 'no door';
            this.note(`stuck at ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} on ${mo.level} (${why})`);
            (this.stuckLog || (this.stuckLog = [])).push({ level: mo.level, x: mo.pos.x, z: mo.pos.z, t: G.t, why, plan: this.plan, to: [w.x.toFixed(1), w.z.toFixed(1)], next: mo.path && mo.path[mo.pi] ? mo.path[mo.pi].map((v) => +v.toFixed(1)) : null, st: mo.state, dP: +Math.hypot(G.player.pos.x - mo.pos.x, G.player.pos.z - mo.pos.z).toFixed(1), pi: mo.pi, plen: mo.path ? mo.path.length : 0, blk: (() => { const n = mo.path && mo.path[mo.pi]; if (!n) return null; const dx = n[0] - mo.pos.x, dz = n[1] - mo.pos.z, l = Math.hypot(dx, dz) || 1; const g = mo.floor.grid; g.agent = 'monster'; const c = g.collide(mo.pos.x + dx / l * 0.15, mo.pos.z + dz / l * 0.15, 0.26); g.agent = null; return [+(c[0] - mo.pos.x).toFixed(2), +(c[1] - mo.pos.z).toFixed(2), +(dx / l * 0.15).toFixed(2), +(dz / l * 0.15).toFixed(2)]; })(), recent: this.log.slice(-4) }); if (this.stuckLog.length > 40) this.stuckLog.shift();
            // an open door's leaf across a narrow way: it pushes it to, and goes on
            if (dn && dn.isOpen && dn.tip && !dn.closing && !dn.lock && !inStairXZ(dn.mid.x, dn.mid.z)) {
              const vx = dn.tip.x - dn.hx, vz = dn.tip.y - dn.hz, t = clamp(((mo.pos.x - dn.hx) * vx + (mo.pos.z - dn.hz) * vz) / (vx * vx + vz * vz || 1), 0, 1);
              if (Math.hypot(mo.pos.x - dn.hx - vx * t, mo.pos.z - dn.hz - vz * t) < 0.5) { G.noiseSrc = 'monster'; dn.close(0.8, true); G.noiseSrc = null; this.k.openedT.set(dn, G.t); }
            }
            // its goal is just beside it (by an open door's leaf, say): that is near enough
            if (last && Math.hypot(w.x - mo.pos.x, w.z - mo.pos.z) < 1.3) { sk.n = 0; sk.t = sk.r = 0; this.li++; this.legPath = null; return false; }
            if (sk.n >= 3) { sk.n = 0; this.legs = null; return false; }
            this.legPath = null;
          } else sk.n = 0;
          sk.t = 0; sk.r = 0; sk.x = mo.pos.x; sk.z = mo.pos.z;
        }
      }
      if (!this.legPath || !mo.path || this.legPath.w !== w || (o.repath && (this.repT -= dt) <= 0)) {
        this.repT = o.repath || 99;
        const ex0 = this.wayCost(), bad = this.stuck ? this.stuck.bad.filter((q) => G.t - q[2] < 30) : [];
        const ex = bad.length ? (sx, sz) => { const x = (sx + 0.5) * SS, z = (sz + 0.5) * SS; let c = ex0 ? ex0(sx, sz) : 0; for (const q of bad) if (Math.hypot(x - q[0], z - q[1]) < 0.8) c += 25; return c; } : ex0; if (bad.length && ex0) ex.fair = ex0.fair;
        const pth = f.grid.findPath(mo.pos.x, mo.pos.z, w.x, w.z, 30000, ex) || f.grid.findPath(mo.pos.x, mo.pos.z, w.x, w.z, 30000);
        if (!pth) { this.legs = null; this.note('no way to ' + w.level + ' ' + w.x.toFixed(1) + ',' + w.z.toFixed(1)); return false; }
        this.legPath = { w, seen: this.reseen || new Set() }; this.reseen = null; mo.path = pth;
        // (from a spot tight against something, first out to where the way starts, or it presses into the corner of it)
        mo.pi = pth.length > 1 && f.grid.walkLine(mo.pos.x, mo.pos.z, pth[1][0], pth[1][1]) ? 1 : 0;
        // doors already standing open near it when the way was made are allowed for
        for (const dd of mo.doors()) if (dd.openAmt > 0.9 && Math.hypot(dd.mid.x - mo.pos.x, dd.mid.z - mo.pos.z) < 2.4) this.legPath.seen.add(dd);
      }
      const d = Math.hypot(w.x - mo.pos.x, w.z - mo.pos.z);
      const pe = mo.path[mo.path.length - 1], dEnd = pe ? Math.hypot(pe[0] - mo.pos.x, pe[1] - mo.pos.z) : d;
      if (d < (last ? o.stopAt : 0.4) || dEnd < (last ? o.stopAt + 0.1 : 0.45) || mo.pi >= mo.path.length) { this.li++; this.legPath = null; return !last; }
      // at the stair door with it already open: straight through (its leaf stands in the way of the last step)
      if (w.door && d < 1.7) { const dr = this.stair.door(mo.level); if (dr && dr.openAmt > 0.5) { this.li++; this.legPath = null; return true; } }
      if (w.door || (this.legs[this.li + 1] && this.legs[this.li + 1].kind === 'stair')) this.stairDoor(o.speed > 3);
      const before = this.doorStates();
      mo.followPath(dt, o.speed, { stopAt: last ? o.stopAt : 0.05, quietDoors: o.speed < 3 });
      this.markOpened(before);
      // a door it has just opened swings its leaf into the room: once it stands open, the way on is worked out again
      // round the leaf (the path it had was made with the door shut)
      for (const dd of mo.doors()) if (dd.openAmt > 0.9 && Math.hypot(dd.mid.x - mo.pos.x, dd.mid.z - mo.pos.z) < 2.4) {
        const rp = this.legPath && (this.legPath.seen || (this.legPath.seen = new Set()));
        if (rp && !rp.has(dd)) { const keep = rp; this.legPath = null; this.reseen = keep; keep.add(dd); break; }
      }
      this.patrolMark();
      return true;
    }
    if (w.kind === 'stair') {
      if (this.where === 'floor') {
        // through the stair door first
        const dr = nearestStair(w.x, w.z).door(mo.level);
        if (dr && !dr.isOpen) { this.stairDoor(o.speed > 3); b.speed = damp(b.speed, 0, 8, dt); return this.wontOpen(dt); }
        if (dr && dr.openAmt < 0.5) { b.speed = damp(b.speed, 0, 8, dt); return this.wontOpen(dt); }
        // (in by the middle of the doorway, not across the frame of it)
        { const st = nearestStair(w.x, w.z), [mx, mz] = st.mouth, lx = st.X(mo.pos.x); if (lx < 18.0 && Math.abs(mo.pos.z - mz) > 0.08) this.legs.splice(this.li, 0, { kind: 'stair', level: mo.level, x: st.X(18.0), z: mz, y: mo.level * 4 }); }
        this.where = 'stair'; mo.level = null; return true;
      }
      // up or down the flights it can't take at full stretch
      const T = G.tune || {}, cap = T.stairCap === undefined ? 4.9 : T.stairCap;
      return this.straight(dt, w, Math.min(o.speed, cap), () => { this.li++; });
    }
    if (w.kind === 'pry') {
      // prise the lift's landing doors apart, slowly, then slip through the gap
      const el = G.world.elev;
      if (el && el.moving) { b.speed = 0; return true; } // (not in under it, or on top of it)
      if (el && el.level === w.level) { b.speed = 0; this.waitCar = (this.waitCar || 0) + dt; if (this.waitCar > 6) { this.waitCar = 0; this.legs = null; } return true; }
      this.waitCar = 0;
      this.pryT = (this.pryT || 0) + dt;
      this.pry(w.level, clamp(this.pryT / 1.3, 0, 1));
      b.speed = 0;
      if (!this.prying) { this.prying = true; emit('mon:door', { x: LANDING[0], y: w.level * 4 + 1, z: 13.4, how: 'pry' }); if (G.audio) G.audio.play('pry', { pos: { x: LANDING[0], y: w.level * 4 + 1, z: 13.4 }, vol: 0.6, through: true }); }
      // (the car's come to stand in its way since it set off: it isn't going in there only to wait under it)
      const up = this.where === 'floor' && el && !el.moving && this.legs.slice(this.li).find((q) => q.climb); if (up && el.y > Math.min(up.y, mo.pos.y) - 2.6 && el.y < Math.max(up.y, mo.pos.y) + 2.6) { this.pryT = 0; this.prying = false; this.pryHold = 0; this.pry(w.level, 0); this.k.carBlockT = G.t; this.note('the car is in the way'); this.legs = this.planLegs(this.dest); this.li = 0; this.legPath = null; return !!this.legs; }
      if (this.pryT > 1.4) { this.pryT = 0; this.prying = false; this.pryHold = 1.2; this.li++; }
      return true;
    }
    if (w.kind === 'call') {
      const el = G.world.elev; b.speed = damp(b.speed, 0, 8, dt); if (this.callT === undefined) { this.callT = 0; b.push = 1; el.call(w.level, el.landing.get(w.level)); this.note(`calls the lift to ${w.level}`); }
      this.callT += dt; if (!el.moving && el.level === w.level || this.callT > 25) { this.callT = undefined; this.goOpts.called = el.level !== w.level; this.k.carBlockT = null; this.li++; }
      return true;
    }
    if (w.kind === 'replan') { this.legs = this.planLegs(this.dest); this.li = 0; this.legPath = null; return !!this.legs; }
    if (w.kind === 'shaft') {
      if (this.where !== 'shaft') { this.where = 'shaft'; mo.level = null; }
      if (w.unpry !== undefined) { this.pryHold = Math.max(0, (this.pryHold || 0) - dt); this.pry(w.unpry, clamp(this.pryHold / 1.2, 0, 1)); }
      // the car is in the way: wait for it to move
      const el = G.world.elev;
      if (w.climb && el && Math.min(mo.pos.y, w.y) - 0.5 < el.y + 2.6 && Math.max(mo.pos.y, w.y) + 2.6 > el.y) {
        b.speed = 0; this.carWait = (this.carWait || 0) + dt;
        // it won't wait for ever: back out the way it came and think again
        if (this.carWait > 15) { this.carWait = 0; this.k.carBlockT = G.t; this.note('the car is in the way'); this.legs = this.planLegs(this.dest); this.li = 0; return !!this.legs; }
        return true;
      }
      this.carWait = 0;
      return this.straight(dt, w, w.climb ? 1.4 : 1.0, () => { this.li++; });
    }
    this.li++;
    return true;
  }
  straight(dt, w, speed, done) {
    const mo = this.mo, b = mo.body;
    const dx = w.x - mo.pos.x, dz = w.z - mo.pos.z, dy = w.y - mo.pos.y, d = Math.hypot(dx, dz, dy);
    if (d < 0.25) { done(); return true; }
    const v = b.speed > speed ? damp(b.speed, speed, 6, dt) : Math.min(speed, b.speed + (speed > 3 ? 6 : 2.6) * dt), st = Math.min(d, v * dt);
    mo.pos.x += dx / d * st; mo.pos.z += dz / d * st; mo.pos.y += dy / d * st;
    if (Math.hypot(dx, dz) > 0.05) mo.yaw = dampAngle(mo.yaw, Math.atan2(dx, dz), speed > 2 ? 9 : 4, dt);
    b.speed = v; b.gait = speed > 3 ? 'run' : 'walk';
    // its weight on the landing door as it goes through
    if (this.where === 'stair') this.stairDoor(speed > 3);
    return true;
  }
  // a stair door that stays put, whatever it does: something else, then
  wontOpen(dt) { if (G.t - (this.doorT1 ?? -9) > 0.5) this.doorT0 = G.t; this.doorT1 = G.t; if (G.t - this.doorT0 < 4) return true; this.doorT0 = G.t; this.legs = null; this.note('that door will not open'); return false; }
  stairDoor(loud) {
    const mo = this.mo, L = Math.round(mo.pos.y / 4), d = this.stair.door(L);
    // (one standing half to, where somebody shouldered past it or it caught on something swinging shut, isn't open: it's pushed on)
    if (!d || d.monsterOk === false || (d.isOpen && (Math.abs(d.target) > 0.8 || G.t - (d.monT ?? -9) < 1.5))) return;
    if (Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z) < 1.7 && Math.abs(mo.pos.y - L * 4) < 0.6) { d.monT = G.t; G.noiseSrc = 'monster'; d.open(mo.pos.x, mo.pos.z, loud ? 1.5 : 0.5, !loud); G.noiseSrc = null; mo.holdOpen(d, !loud); this.k.opened.add(d); this.k.openedT.set(d, G.t); if (this.where === 'floor') mo.doorWait = d; }
  }
  pry(L, amt) {
    const el = G.world.elev, ld = el && el.landing.get(L);
    if (ld) ld.pry = amt;
  }
  doorStates() { const m = new Map(); for (const d of this.mo.doors()) m.set(d, d.isOpen); return m; }
  markOpened(before) { for (const [d, o] of before) if (!o && d.isOpen) this.k.opened.add(d); }
  patrolMark() {
    const mo = this.mo; if (mo.level === null) return;
    let m = this.k.patrol.get(mo.level); if (!m) this.k.patrol.set(mo.level, m = new Map());
    m.set(Math.floor(mo.pos.x / 4) * 100 + Math.floor(mo.pos.z / 4), G.t);
  }
  // an open door's leaf stands out into the room where the map has nothing: its paths go round it
  avoidCost() {
    const mo = this.mo, leaves = [];
    for (const d of mo.doors()) if (d.isOpen && Math.abs(d.theta) > 0.25 && d.tip && Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z) < 25) {
      // right up against one already: along it, on its own side, is the way out (only not through it)
      const vx = d.tip.x - d.hx, vz = d.tip.y - d.hz, px = mo.pos.x - d.hx, pz = mo.pos.z - d.hz, t = clamp((px * vx + pz * vz) / (vx * vx + vz * vz || 1), 0, 1);
      leaves.push([d.hx / SS, d.hz / SS, d.tip.x / SS, d.tip.y / SS, Math.hypot(px - vx * t, pz - vz * t) < 0.4 ? Math.sign(vx * pz - vz * px) : 0]);
    }
    if (!leaves.length) return null;
    const LR = 0.34 / SS, ox = mo.pos.x / SS, oz = mo.pos.z / SS, OUT = 0.7 / SS;
    return (sx, sz) => {
      const cx = sx + 0.5, cz = sz + 0.5;
      for (const l of leaves) { const vx = l[2] - l[0], vz = l[3] - l[1], t = Math.max(0, Math.min(1, ((cx - l[0]) * vx + (cz - l[1]) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(cx - l[0] - vx * t, cz - l[1] - vz * t) < LR && !(l[4] && Math.hypot(cx - ox, cz - oz) < OUT && (vx * (cz - l[1]) - vz * (cx - l[0])) * l[4] > 0)) return 1e6; }
      return 0;
    };
  }
  // how far it would have to walk to reach this point on its own floor (1e9: no way)
  reach(pos) {
    const mo = this.mo; if (this.where !== 'floor' || !mo.floor) return 1e9;
    const pth = mo.floor.grid.findPath(mo.pos.x, mo.pos.z, pos.x, zTo(pos), 16000);
    if (!pth) return 1e9;
    let L = 0; for (let i = 1; i < pth.length; i++) L += Math.hypot(pth[i][0] - pth[i - 1][0], pth[i][1] - pth[i - 1][1]);
    return L;
  }
  awayFrom(at, also) {
    const mo = this.mo, L = mo.level;
    if (this.where !== 'floor' || L === null) return null;
    const cands = mo.candidates(L).all;
    let best = null, bs = -1e9;
    for (let n = 0; n < 60; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      let sc = Math.min(28, Math.hypot(c[0] - at.x, c[1] - at.z));
      if (also && also.level === L) sc = Math.min(sc, Math.hypot(c[0] - also.x, c[1] - also.z) * 1.2);
      sc += Math.random() * 2;
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: L, x: best[0], z: best[1] };
  }
  // keeps off the walls where there's room to (it's wide), as well as round the open doors
  wayCost() {
    const g = this.mo.floor && this.mo.floor.grid, leaf = this.avoidCost(); if (!g) return leaf;
    const f = (sx, sz) => { const l = leaf ? leaf(sx, sz) : 0; if (l >= 1e6) return l; const c = g.clear[g.si(sx, sz)]; return l + (c < 2.4 ? 1.8 : c < 3.2 ? 0.8 : c < 4.2 ? 0.3 : 0); }; f.fair = true; return f;
  }
}
