// The thing's mind. It is always somewhere in the building and gets anywhere only on foot: along the floors, through
// doors, up and down the stairs, and up the lift shaft to the floor the stairs don't reach. It knows only what it
// has seen or heard itself, keeps a record of you (where you hid, how you leave a floor, what you do when you see
// it), and picks what to do from that, for a reason it could give.
import { BOTTOM_FLOOR, LIFT, LIFT_TOP, TOP, ROOF, ROOF_Y , PEOPLE } from '../world/tower.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { emit } from '../game/events.js';
import { planRoute, stairDoorSpot } from '../game/route.js';
import { STAIR as S, STAIRS, stairAt, nearestStair, ELEV as EV } from '../world/mapdraw.js';
import { clamp, damp, angDiff, dampAngle } from '../util.js';
import * as Shy from './shy.js';
import * as Work from './atwork.js';
import * as Trail from './trail.js';
import { drawBack, fresh } from './leave.js';
import { ground, doGround } from './ground.js';

const SS = 0.2;
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const SHAFT = new Set(LIFT);     // floors with a lift landing
const LANDING = [24.5, 12.85], IN_SHAFT = [24.5, 15.5];
// flat out after you: slower than your sprint, faster than anything you can keep up once your breath goes
// can it see you through the window in a shut door (you and Clyde always can)
export const SEES_THROUGH_DOOR_GLASS = true;
const HUNT_SPEED = 4.9, WINDED_SPEED = 2.9, CHARGE_SECS = 6.5, WINDED_SECS = 3.4;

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
const inStairXZ = (x, z) => stairAt(x, z, 0.05);
// whose doorway is this near (within r of its door), on this storey
const byStairDoor = (x, z, r, L = null) => { const s = nearestStair(x, z, L); return Math.hypot(x - s.mouth[0], z - s.mouth[1]) < r ? s : null; };

// where something is: a floor, the stairs, the lift shaft (or the car), or out of the building
// stood on the way down, or getting on or off it, before it has gone down out of reach: as good as on the roof, at the open
// gate. Nothing about being there keeps you safe; setting off does
const RIDE_LOW = ROOF_Y - 1.8, GATE_Z = 1.25;
export function atTheGate(pos) { const R = G.roofST; return !!(R && (R.riding || R.stepping) && !R.landed && pos.y > RIDE_LOW && pos.z < 1); }
// how far in from the edge to go to get to someone there, or just where they are
const zTo = (pos) => (atTheGate(pos) ? GATE_Z : pos.z);
// someone's place with where to go to get to them
export function whereabouts(pos, zone) { return { ...placeOf(pos, zone), x: pos.x, y: pos.y, z: zTo(pos) }; }
export function placeOf(pos, zone) {
  const k = zone ? zone.kind : 'outside';
  if (k !== 'floor' && atTheGate(pos)) return { where: 'floor', level: ROOF };
  if (k === 'floor' || k === 'plenum') return { where: 'floor', level: zone.level };
  if (k === 'stair') return { where: 'stair', level: Math.round(pos.y / 4), stair: zone.stair || nearestStair(pos.x, pos.z) };
  if (k === 'elev') return { where: 'elev', level: Math.round(pos.y / 4) };
  return { where: 'outside', level: null };
}

// the safe room: somewhere it doesn't fit into
export const inSafe = (p) => { const q = p.zone && p.zone.kind === 'floor' && p.zone.floor && p.zone.floor.safe; return !!q && p.pos.x > q[0] && p.pos.x < q[2] && p.pos.z > q[1] && p.pos.z < q[3]; };
const CALM = { stare: [0.1, 0.3], slow: 0.7, max: 6, quick: 2.4, calm: true }; // (stood its ground, and going now in its own time)
export class Brain {
  constructor(mo) {
    this.mo = mo;
    this.plan = 'dormant'; this.why = ''; this.planT = 0; this.decideT = 0; this.senseT = 0;
    this.where = 'floor';
    this.legs = null; this.li = 0; this.legGoal = null; this.legPath = 0;
    this.lastNoiseT = 0;
    // what it knows
    this.k = {
      belief: null,              // the latest on where you (or Clyde) are: {who, where, level, x, y, z, t, kind, vx, vz}
      hides: [],                 // places it found you hiding {level, x, z, n, t}
      exits: new Map(),          // level -> {stair, elev}: how it has known you to leave that floor
      floorSeen: new Map(),      // level -> when it last had any sign of you there
      react: { ran: 0, hid: 0, stared: 0 },  // what you did, the times you saw it
      doors: new Map(),          // door -> open as it last saw it
      opened: new Set(),         // doors it opened itself (not a sign of anyone)
      openedT: new Map(),        // ... and when (their closing a little later is its own doing too)
      patrol: new Map(),         // level -> Map(cell -> when it last walked there)
      lostAt: null, kills: [],
      dull: [],                  // sounds it went to and found nothing behind: the same again there is ignored a while
      searched: [],
    };
    this.seeP = false; this.seePa = false; this.noticed = false; this.noticedT = 0;
    this.watchReact = null; this.pd = {};
    this.nextGlimpse = 60;
    this.log = [];
  }
  // the first part of the night, when it keeps out of your way and your sight (shy.js): until the power has been on about a
  // minute. After that it's round you, then after you
  get shy() {
    const D = G.director;
    if (!D || D.finale || D.canHunt() || (G.tune && G.tune.shy === false)) return false;
    if (!G.flag('power')) return true;
    if (this.k.bolderAt === undefined) { this.k.bolderAt = G.t + rand(45, 80); this.nextGlimpse = this.k.bolderAt; this.k.noticedN = 0; }
    return G.t < this.k.bolderAt;
  }
  // it goes for you once you've been on two of the upper floors, or from the second time you've seen it (the first is only a
  // glimpse, and what you caught sight of while it was keeping out of your way doesn't count)
  get canHunt() { const D = G.director; if (!D) return false; if (D.finale) return false; return D.canHunt() || ((this.k.noticedN || 0) >= 2 && !this.shy); }
  // It's a stalker, not a guard dog. Seeing you, or hearing you close, is no reason to come at you: it follows, keeps out of
  // sight, waits in places, and gets closer. It goes for you when it's had enough of that: a good while since the last time
  // (longer when that ended with it having you), and it has been about you, near, for long enough since that you'll have had
  // some sign of it. Noise brings that on sooner. Walking up to it is another matter: that's never safe
  get due() {
    if (!this.canHunt) return false; if (G.roofST && G.roofST.on && G.roofST.deployed && !(this.k.work && this.k.work.had)) return true; // (your way off the roof is there to take: no more waiting, until it's had you for it. Till then: atwork.js)
    if (G.tune && G.tune.due !== undefined) return G.tune.due;
    const K = this.k; if (K.dueAt === undefined) this.rest(150, 230);
    return G.t > K.dueAt && K.about > 35;
  }
  rest(a, b) { this.k.dueAt = G.t + rand(a, b); this.k.about = 0; this.k.hurry = 0; }
  // the time it has spent near someone it knows is there, and what they've done to bring it on
  waitItOut(dt) {
    const K = this.k, b = K.belief; if (K.dueAt === undefined) return;
    if (b && G.t - b.t < 8 && this.plan !== 'hunt' && this.plan !== 'fed' && Math.hypot(b.x - this.mo.pos.x, b.z - this.mo.pos.z) < 22 && Math.abs((b.y ?? b.level * 4) - this.mo.pos.y) < 3) K.about += dt;
  }
  info() {
    const b = this.k.belief;
    return { plan: this.plan, why: this.why, where: this.where, level: this.mo.level,
      belief: b && { who: b.who, kind: b.kind, where: b.where, level: b.level, age: +(G.t - b.t).toFixed(1) },
      seeP: this.seeP, seePa: this.seePa, hides: this.k.hides.length, react: { ...this.k.react }, legs: this.legs ? this.legs.length - this.li : 0 };
  }
  note(s) { this.log.push(`${G.t.toFixed(1)} ${s}`); if (this.log.length > 200) this.log.shift(); }
  setPlan(p, why, data = {}) {
    if (this.plan === p && !data.force) { this.why = why; return false; }
    this.note(`${this.plan} -> ${p}: ${why}`);
    if (this.plan === 'hunt' && p !== 'fed' && this.planT > 1) this.rest(150, 240); // it had its go at you, and you got away
    this.plan = p; this.why = why; this.planT = 0; this.pd = data; this.legs = null;
    if (p === 'search' || p === 'investigate') this.foundThis = false;
    const mo = this.mo;
    mo.state = p; mo.t = 0; mo.enc = { kind: p };
    { // (a stand-in until the new one lands: its old plans told as the new modes)
      const M = { hunt: 'chase', search: 'search', investigate: 'investigate', fed: 'fed' }, to = M[p] || 'patrol', from = mo.mode || 'patrol';
      if (to !== from) {
        mo.mode = to; emit('mon:mode', { from, to, why }); const at = { x: mo.pos.x, y: mo.pos.y, z: mo.pos.z, level: mo.level };
        if (to === 'chase') { mo.encounter = (mo.encounter || 0) + 1; mo.prey = this.k.belief && this.k.belief.who === 'partner' ? 'clyde' : 'player'; emit('mon:spot', { who: mo.prey, first: true, d: Math.hypot(G.player.pos.x - at.x, G.player.pos.z - at.z), ...at }); emit('mon:chase', { who: mo.prey }); }
        else if (to === 'search') emit('mon:search', at); else if (from === 'search' || from === 'chase') { mo.prey = null; emit('mon:giveup', at); }
      }
    }
    // it comes on two long legs and its knuckles. Once in a long while, from far enough off, it comes along the walls
    mo.body.climb = p === 'hunt' && this.where === 'floor' && G.t - (this.k.climbT ?? -1e9) > 400 && Math.hypot(G.player.pos.x - mo.pos.x, G.player.pos.z - mo.pos.z) > 5.5 && Math.random() < (G.tune && G.tune.climb !== undefined ? G.tune.climb : 0.25) ? 1 : 0; if (mo.body.climb) this.k.climbT = G.t;
    mo.body.crouch = 0; mo.body.headGoal = null; for (const a of mo.body.arms) a.mode = 'hang';
    this.lunge = null;
    return true;
  }

  // ================= where it is =================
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

  // can it see this one: how far it can make them out depends on their light, the room's light and how low they are
  seeWho(pos, zone, { light = false, crouch = false, fast = false } = {}) {
    const mo = this.mo, me = this.myPlace(), them = placeOf(pos, zone);
    if (them.where === 'outside') return false;
    if (them.where === 'elev') { const el = G.world.elev; if (!el || el.moving || el.doorT < 0.5) return false; them.where = 'floor'; }
    const h = this.headPos(tv), c = tv2.set(pos.x, pos.y + (crouch ? 0.7 : 1.2), pos.z);
    const d = h.distanceTo(c);
    let range = light ? 30 : (mo.lit(c) ? 17 : crouch ? 4.5 : 9);
    if (fast) range += 4;
    if (d > range) return false;
    // its view: wide, but not behind it (a light pointed at it always shows)
    const f = this.facing(), fx = Math.sin(f), fz = Math.cos(f), dx = c.x - h.x, dz = c.z - h.z, dl = Math.hypot(dx, dz) || 1;
    if (d > 2.2 && (fx * dx + fz * dz) / dl < Math.cos(1.25) && !light) return false;
    if (this.lineClear(h, me, c, them)) return true;
    // the head and shoulders over a low partition
    c.y = pos.y + (crouch ? 1.0 : 1.62);
    return this.lineClear(h, me, c, them);
  }

  // ================= senses =================
  perceive(dt) {
    const mo = this.mo, p = G.player, K = this.k;
    this.senseT -= dt;
    if (this.senseT <= 0) {
      this.senseT = 0.1;
      const fl = G.flashlight;
      this.seeP = G.state === 'play' && this.seeWho(p.pos, p.zone, { light: fl.on && fl.level > 0.5, crouch: p.crouching, fast: p.speed > 3 });
      if (this.seeP) this.believe({ who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: p.vel.x, vz: p.vel.y });
      const pa = G.partner;
      this.seePa = !!(pa && pa.active !== false && pa.huntable && mo.level !== null && pa.huntable(mo.level) && this.seeWho(pa.pos, pa.zone, { light: pa.lightOn, crouch: pa.crouching }));
      if (this.seePa && !this.seeP) this.believe({ who: 'partner', where: 'floor', level: mo.level, x: pa.pos.x, y: pa.pos.y, z: pa.pos.z, kind: 'seen', vx: pa.vel ? pa.vel.x : 0, vz: pa.vel ? pa.vel.y : 0 });
      this.traces();
    }
    // hearing: every noise since the last look, if it carried this far
    const shy = this.shy, faint = shy ? [] : null;
    for (const n of G.noises) {
      if (n.t <= this.lastNoiseT) continue;
      if (n.src === 'monster' || this.ownDoor(n)) continue;
      const h = this.hears(n); if (h) this.heard(n); Work.heard(this, n, h);
      if (shy && (h || Shy.faint(this, n))) faint.push(n);
      if (!shy) Trail.hear(this, n);
    }
    if (shy) Shy.sense(this, faint, dt);
    if (G.noises.length) this.lastNoiseT = Math.max(this.lastNoiseT, G.noises[G.noises.length - 1].t);
    // coming at it: how fast you've been closing on it
    { const dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z, dl = Math.hypot(dx, dz) || 1; this.pApproach = damp(this.pApproach || 0, (p.vel.x * dx + p.vel.y * dz) / dl, 3, dt); }
    // being looked at: what you do about it goes on the record
    const s = mo._s;
    const nowNoticed = !!(s && s.noticed);
    if (nowNoticed && !this.noticed) {
      this.noticedT = 0; this.watchReact = { t: 0, x: p.pos.x, z: p.pos.z, seen: 0 };
      // a new time you've seen it (not the same look, broken for a moment)
      if (!shy && G.t - (K.noticedEnd ?? -1e9) > 6) { K.noticedN = (K.noticedN || 0) + 1; K.looked = true; }
    }
    if (!nowNoticed && this.noticed) K.noticedEnd = G.t;
    this.noticed = nowNoticed;
    if (nowNoticed) this.noticedT += dt;
    if (this.watchReact) {
      const w = this.watchReact; w.t += dt; if (nowNoticed) w.seen += dt;
      if (w.t > 2.5) {
        const moved = Math.hypot(p.pos.x - w.x, p.pos.z - w.z);
        if (moved > 5.5) K.react.ran++;
        else if (p.crouching || !this.seeP) K.react.hid++;
        else if (w.seen > 1.6) K.react.stared++;
        this.watchReact = null;
      }
    }
  }
  // a door it went through, swinging shut behind it a little later
  ownDoor(n) {
    if (n.kind !== 'door') return false;
    for (const [d, t] of this.k.openedT) if (G.t - t < 25 && Math.hypot(d.mid.x - n.x, d.mid.z - n.z) < 1.5 && Math.abs((d.y ?? n.y) - n.y) < 1.5) return true;
    return false;
  }
  hears(n) {
    const mo = this.mo, me = this.myPlace();
    const nst = nearestStair(n.x, n.z), nStair = inStairXZ(n.x, n.z) && n.kind !== 'door';
    const nearDoor = nst.toDoor(n.x, n.z) < 5;
    const dy = Math.abs(n.y - mo.pos.y);
    if (me.where === 'shaft') return n.kind === 'elevator' || (Math.hypot(n.x - LANDING[0], n.z - LANDING[1]) < 6 && dy < 3 && n.r > 4);
    if (me.where === 'floor') {
      if (nStair) {
        if (nearDoor && n.level === mo.level && Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z) < n.r) return true;
        // with its door open, the stairwell carries sound out onto this floor: the way it goes, through the doorway
        const sd = nst.door(mo.level), M = nst.mouth;
        if (!sd || sd.openAmt < 0.3) return false;
        const inW = Math.hypot(n.x - M[0], n.z - M[1], n.y - mo.pos.y), outW = Math.hypot(mo.pos.x - M[0], mo.pos.z - M[1]);
        return inW + outW < n.r * 1.2;
      }
      // the lift: the car arriving rings up and down the shaft, heard from near its landing
      if (n.kind === 'elevator') return Math.hypot(LANDING[0] - mo.pos.x, LANDING[1] - mo.pos.z) < 9 && Math.abs(n.level - mo.level) <= 4;
      if (n.level === mo.level) return Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z) < n.r;
      // something loud through the slab, from the floor just above or below
      return n.r >= 10 && Math.abs(n.level - mo.level) === 1 && Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z) < n.r * 0.35;
    }
    if (me.where === 'stair') {
      // the stairwell carries sound up and down (its own; the other one is a building away)
      const st = me.stair;
      if (nStair && nst !== st) return false;
      if (nStair || (nearDoor && nst === st)) return dy < 11 && Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z, dy * 0.6) < n.r * 1.6;
      // from a landing, the floor behind its door (muffled unless the door's open)
      const L = Math.round(mo.pos.y / 4);
      if (n.level === L && Math.abs(mo.pos.y - L * 4) < 1 && st.Z(mo.pos.z) > S.land - 0.3) {
        const d = st.door(L), k = d && d.openAmt > 0.3 ? 1 : 0.55;
        return Math.hypot(n.x - st.mouth[0], n.z - st.mouth[1]) < n.r * k;
      }
      return false;
    }
    return false;
  }
  heard(n) {
    const K = this.k, partner = n.src === 'partner';
    const nStair = inStairXZ(n.x, n.z) && n.kind !== 'door';
    const err = clamp(n.r * 0.1, 0.4, 2.5);
    const x = n.x + (Math.random() - 0.5) * err, z = n.z + (Math.random() - 0.5) * err;
    // the stair door, or the lift: that's how they leave (or come onto) this floor
    if (n.kind === 'door' && nearestStair(n.x, n.z).toDoor(n.x, n.z) < 2.5) this.exitSeen(n.level, 'stair', nearestStair(n.x, n.z));
    if (n.kind === 'elevator') this.exitSeen(n.level, 'elev');
    if (K.dull.some((q) => q.kind === n.kind && q.level === n.level && Math.hypot(q.x - n.x, q.z - n.z) < 3.5 && G.t - q.t < 120) && n.r < 20) return;
    const b = K.belief;
    // a fresh sighting outweighs a sound
    if (b && b.kind === 'seen' && G.t - b.t < 1.5) return;
    if (!partner && n.r >= 9 && !Work.KINDS.has(n.kind) /* (that has its own visit: atwork.js) */ && K.dueAt !== undefined && (K.hurry || 0) < 80) { K.hurry = (K.hurry || 0) + 5; K.dueAt -= 5; }
    if (this.debugHear) this.note(`heard ${n.kind} r ${n.r} on ${n.level} at ${Math.hypot(n.x - this.mo.pos.x, n.z - this.mo.pos.z).toFixed(1)} m`);
    // a run of sounds close together is someone moving about: it can follow that like a trail
    this.heardRun = (this.heardRun || []).filter((q) => G.t - q.t < 10); this.heardRun.push({ t: G.t, x: n.x, z: n.z, level: n.level });
    const prev = this.heardRun.length > 1 ? this.heardRun[this.heardRun.length - 2] : null;
    const vx = prev && G.t - prev.t > 0.2 && prev.level === n.level ? clamp((n.x - prev.x) / (G.t - prev.t), -3, 3) : 0, vz = prev && G.t - prev.t > 0.2 && prev.level === n.level ? clamp((n.z - prev.z) / (G.t - prev.t), -3, 3) : 0;
    this.believe({ who: partner ? 'partner' : 'player', where: nStair ? 'stair' : 'floor', level: n.level, x, y: nStair ? n.y : n.level * 4, z, kind: 'heard', loud: n.r, sound: n.kind, sx: n.x, sz: n.z, vx, vz, run: this.heardRun.length });
  }
  exitSeen(level, how, st = null) {
    const e = this.k.exits.get(level) || { stair: 0, elev: 0, by: {} }; e[how]++; this.k.exits.set(level, e);
    if (st) e.by[st.id] = (e.by[st.id] || 0) + 1;
  }
  // the stairwell it has known you to leave that floor by; if it doesn't know, the one nearest where it last had you
  exitStair(L) {
    const e = this.k.exits.get(L), by = (e && e.by) || {}, b = this.k.belief, at = b && b.level === L ? b : this.mo.pos;
    return STAIRS.filter((s) => s.well && s.has(L)).sort((p, q) => (by[q.id] || 0) - (by[p.id] || 0) || p.toDoor(at.x, at.z) - q.toDoor(at.x, at.z))[0] || STAIRS[0];
  }
  // went to a sound and nothing was there
  nothingThere(b) { if (b) { const K = this.k; (K.empties || (K.empties = [])).push({ level: b.level, x: b.x, z: b.z, t: G.t }); if (K.empties.length > 12) K.empties.shift(); } if (b && b.kind === 'heard') { this.k.dull.push({ kind: b.sound, level: b.level, x: b.sx ?? b.x, z: b.sz ?? b.z, t: G.t }); if (this.k.dull.length > 20) this.k.dull.shift(); } }
  believe(b) {
    b.t = G.t;
    const K = this.k;
    K.belief = b;
    if (b.where === 'floor') K.floorSeen.set(b.level, G.t);
  }
  // signs: a door it last saw shut that someone has opened since
  traces() {
    const mo = this.mo, K = this.k;
    if (this.where !== 'floor' || mo.level === null) return;
    this.traceT = (this.traceT || 0) - 0.1;
    if (this.traceT > 0) return;
    this.traceT = 0.5;
    const f = mo.floor; if (!f) return;
    const h = this.headPos(tv);
    for (const d of mo.doors()) {
      const dd = Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z);
      if (dd > 10) continue;
      if (f.grid.losBlocked(h.x, h.y - f.y, h.z, d.mid.x, 1.2, d.mid.z, { ignoreDyn: true })) continue;
      const was = K.doors.get(d), open = d.isOpen;
      Trail.look(this, d);
      if (was === false && open && !K.opened.has(d) && (!K.belief || G.t - K.belief.t > 6)) {
        this.note(`door found open on ${mo.level}`);
        this.believe({ who: 'player', where: 'floor', level: mo.level, x: d.mid.x, y: f.y, z: d.mid.z, kind: 'trace', vx: 0, vz: 0 });
      }
      K.doors.set(d, open);
      if (!open) K.opened.delete(d);
    }
  }

  // ================= deciding =================
  decide() {
    const mo = this.mo, K = this.k, p = G.player, b = K.belief, age = b ? G.t - b.t : 1e9;
    const canHunt = this.canHunt, due = this.due;
    // it has just had someone: it's off away from there, and carries on unless they come right up to it (you have to
    // come back past the place: it isn't stood there waiting for you)
    if (this.plan === 'fed' && G.t < this.fedUntil && !((this.seeP || this.seePa) && Math.hypot(this.prey().pos.x - mo.pos.x, this.prey().pos.z - mo.pos.z) < 6)) return;
    if (this.plan === 'goto') return; // (held: walking where it was sent, for tests)
    if (Work.mind(this)) return; // (somebody at work with their back to it)
    const seeing = this.seeP || this.seePa;
    if (!due && ground(this)) return;
    // you're in the room it can't get into, and it knows: it has a look and a listen at the way in, and then there's nothing for
    // it there. It goes off, and off that floor. (It doesn't sit outside: nobody would ever come out)
    if (inSafe(p) && this.where === 'floor' && mo.level === p.zone.level && b && b.who === 'player' && age < 20 && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 16) {
      if (G.t < (this.backoffUntil || 0) && this.plan === 'roam') return;
      K.outsideT = (K.outsideT || 0) + 0.3;
      if (K.outsideT > (K.outsideFor || 12)) { K.outsideT = 0; K.outsideFor = rand(9, 17); this.leaveFloor(rand(70, 110)); return this.setPlan('roam', 'in there it can not reach them: it goes', { force: true }); }
    } else if (K.outsideT && !inSafe(p)) K.outsideT = 0;
    // biding its time, and you're coming its way without knowing: it hears that, and is gone from there before you round the
    // corner (there's nothing to earn in being tripped over)
    const near = G.state === 'play' && this.where === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level ? Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) : 99, coming = this.pApproach || 0;
    if (!this.shy && !due && !(this.noticed && near < 4.5) && near < (coming > 0.8 ? 7.5 : 3.5) && !['hunt', 'fed', 'stare'].includes(this.plan) && (coming < 0.5 || G.t - Math.max(K.noticedEnd ?? -1e9, this.noticed ? G.t : -1e9) > 3) && (this.plan !== 'retreat' || this.planT > (near < 2.6 ? 0.5 : 1.5)) && G.t > (this.giveT || 0) && (this.seeP || (b && b.who === 'player' && age < 1.5) || (near < 4 && !mo.blockedTo(p.pos)))) {
      const c = this.giveWay(p); if (c) { this.giveT = G.t + 1.5; this.setPlan('retreat', 'they are coming this way: gone before they get here', { force: true, spot: c, quick: near < 5 }); return; }
    }
    if (!this.shy && !due && this.where === 'stair' && !['hunt', 'fed', 'stare'].includes(this.plan) && (this.plan !== 'retreat' || this.planT > 2) && mo.pos.distanceTo(p.pos) < 5 && placeOf(p.pos, p.zone).where === 'stair' && nearestStair(p.pos.x, p.pos.z) === this.stair) {
      const c = Shy.offTheStairs(this, p.pos); if (c) return this.setPlan('retreat', 'on the stairs, and they are too: off by the next door', { force: true, spot: c, quick: true });
    }
    // you've walked right up to it (seen or not, it knows you're there at arm's length): nothing lets its prey
    // bump into it. It takes you
    if (G.state === 'play' && (due || coming > 0.3 || this.shy) && this.where === 'floor' && p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level && this.plan !== 'hunt' && this.plan !== 'fed' && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 1.8 && Math.abs(p.pos.y - mo.pos.y) < 1.2 && !mo.blockedTo(p.pos) && !(this.shy && Shy.slipsBy(this))) {
      this.believe({ who: 'player', where: 'floor', level: mo.level, x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 });
      return this.setPlan('hunt', 'they walked right up to it');
    }
    if (this.shy && Shy.decide(this)) return;
    if (this.plan === 'avoid') this.setPlan('roam', 'done keeping out of the way');
    // still in the building's lower parts until someone has been inside a while
    if (this.plan === 'dormant') return;
    if (seeing) {
      const who = this.prey();
      const d = Math.hypot(who.pos.x - mo.pos.x, who.pos.z - mo.pos.z);
      // found you, out looking: wherever that was is somewhere you hide
      if (who === p && (this.plan === 'search' || this.plan === 'investigate') && !this.foundThis && (p.crouching || p.speed < 0.4)) { this.foundThis = true; this.foundAt(mo.level, p.pos.x, p.pos.z); this.note('found you hiding'); }
      // right there and you're not looking (or it's Clyde, or it is already after you): it takes you
      if (d < 3.4 && ((who !== p && (due || !canHunt)) || this.plan === 'hunt' || (due && !this.noticed) || (d < 2.6 && (this.pApproach || 0) > 0.8 && this.noticed && this.noticedT > 0.8 && !due))) return this.setPlan('hunt', 'close enough to take');
      // right there and you've seen it: you walked into it. It slips back out of sight to come at you its own way,
      // unless your stare has nothing left, or you've slipped it too often
      if (d < 3.4 && who === p && due && this.noticed && this.plan !== 'stare') {
        if (this.stareSpent() || (K.dodges || 0) >= 4) return this.setPlan('hunt', (K.dodges || 0) >= 4 ? 'it has had enough of being slipped' : 'your stare has nothing left');
        if (this.plan !== 'retreat') { this.dodged(); return this.setPlan('retreat', 'walked into: it slips back to come at them its own way'); }
        return;
      }
      // too early to take them, and they've wandered right by it without knowing: it slips away before they do
      if (d < 5 && who === p && !due && !this.noticed && !['retreat', 'hunt', 'approach', 'watch'].includes(this.plan)) {
        // the second time they've blundered this close in a short while: it leaves this floor to them for now
        const near = (this.slips = (this.slips || []).filter((t) => G.t - t < 30)); near.push(G.t);
        if (near.length >= 2) { this.slips = []; this.backoffUntil = G.t + rand(40, 70); this.backoffLevel = mo.level; this.legs = null; return this.setPlan('roam', 'they keep coming this way; it leaves them this floor a while'); }
        return this.setPlan('retreat', 'too close; slip away before they see');
      }
      // and walking at it is never a way to make it go: it comes to meet you
      // (unless it's on its way already: run to where it was and it's gone, or looking back at you from the next corner)
      if (who === p && d < 7 && due && G.t - (K.drewT ?? -99) > 6 && (this.pApproach || 0) > 0.8 && this.noticed && this.noticedT > (due ? 0.6 : 1.2)) return this.setPlan('hunt', 'they came at it');
      // once it has gone for you it doesn't change its mind while it can still see you
      if (this.plan === 'hunt' && this.planT < 8) return;
      if (due) {
        const unaware = who === p ? !this.noticed && !this.lookingAtMe() : true;
        if (this.plan === 'hunt') return;
        // you're looking at it: near enough, it comes on under your stare (see doStare); far off, it ducks out of
        // sight and comes round another way. Slip it often enough and it stops bothering with any of that
        if (who === p && this.noticed) {
          if ((K.dodges || 0) >= 5 && d < 12 && this.reach(who.pos) < 18) return this.setPlan('hunt', 'slipped too often: it just comes');
          if (this.plan === 'stare') return;
          if (d < 10 && this.reach(who.pos) < 16) return this.setPlan('stare', 'seen, close: it comes on, slowly, while they look');
          if (this.plan !== 'retreat') { this.dodged(); return this.setPlan('retreat', 'seen: it ducks away to come round another way'); }
          return;
        }
        // you haven't seen it: close enough to pounce before you turn, it does; else it keeps on getting closer
        if (unaware && d < 4.2 && this.reach(who.pos) < 6) return this.setPlan('hunt', 'close enough to pounce before they know');
        if (who !== p && d < 14 && this.reach(who.pos) < 22) return this.setPlan('hunt', 'it can reach him before he knows');
        if (this.plan === 'stare') return;
        if (this.plan !== 'stalk') return this.setPlan('stalk', 'they have not seen it: it works its way in');
        return;
      }
      // leaving them be: it carries on away from them, even seen
      if (!due && G.t < (this.backoffUntil || 0) && this.plan === 'roam') return;
      if (this.noticed && who === p) {
        // what you did the other times decides it
        const R = K.react;
        if (due && R.stared >= 2 && R.stared > R.ran + R.hid) return this.setPlan('approach', 'they only ever stand and look');
        if (this.plan === 'watch') return;
        // seen again so soon after slipping away: this floor's no good for staying hidden on, for now
        const recent = (this.retreats || []).filter((t) => G.t - t < 25);
        if (recent.length >= 2) {
          this.retreats = [];
          // too early to do anything about them, and they keep catching sight of it: it lets them be a while
          this.backoffUntil = G.t + rand(50, 80); this.backoffLevel = mo.level;
          this.setPlan('roam', 'seen too often; it leaves them for another floor a while'); this.legs = null; return;
        }
        if (this.plan !== 'retreat') (this.retreats || (this.retreats = [])).push(G.t);
        return this.setPlan('retreat', 'seen: back out of sight and come at them another way');
      }
      if (this.plan === 'retreat' && this.planT < 6) return;
      if (this.plan === 'watch' && this.planT < 12) return;
      // only Clyde there, keeping still, and you nowhere about: it watches him a while, then goes off to find you (he
      // doesn't move while it's there, so otherwise the two of them stay like that)
      if (who !== p && !(p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level)) {
        if (G.t - (this.himT ?? -1e9) > 8) this.himSince = G.t, this.himFor = rand(25, 45);
        this.himT = G.t;
        if (G.t - this.himSince > this.himFor) { this.leaveFloor(rand(60, 90)); return this.setPlan('roam', 'only the robot, and it does nothing: it leaves him', { force: true }); }
      }
      if (!due && G.t < (this.backoffUntil || 0)) { if (this.plan === 'retreat' && this.planT < 22) return; if (this.plan !== 'roam') this.setPlan('roam', 'keeping away from them for now'); return; }
      return this.setPlan('stalk', due ? 'watching; waiting for its moment' : 'watching them');
    }
    // still on its way to where it last had you (into the stairwell after you, say): it keeps on there; the hunt
    // itself decides what to do when it gets there
    if (this.plan === 'hunt' && b && (age < 7 || (age < 15 && this.legs && !this.arrived()))) return;
    if (this.plan === 'stare' && (this.pd.away || 0) < 3) return;
    // watching from cover and they step behind something: it waits a little for them to show again before it goes looking
    if (this.plan === 'stalk' && b && b.kind === 'seen' && age < 4) return;
    if (this.plan === 'watch' && this.planT < 4) return;
    if (this.plan === 'retreat' && this.planT < (this.pd.back ? 22 : 8) && this.legs) return;
    if (b && age < 30) {
      if (this.plan === 'search' && this.pd.from === b.t) return;
      if (b.kind === 'seen' || this.plan === 'hunt') {
        if (canHunt && this.searchedFor === b.t) return this.plan === 'roam' || this.plan === 'ambush' ? undefined : this.setPlan('roam', 'searched there already');
        if (due || this.plan === 'hunt') return this.setPlan('search', this.plan === 'hunt' ? 'lost them; they went somewhere near' : 'saw them a moment ago', { from: b.t });
        if (G.t < (this.backoffUntil || 0)) return this.plan === 'roam' ? undefined : this.setPlan('roam', 'keeping away from them for now');
        return this.setPlan('stalk', 'they are near; keep close and out of sight');
      }
      if (this.plan === 'investigate' && this.pd.from === b.t) return;
      if (!due && G.t < (this.backoffUntil || 0) && this.plan === 'roam') return; // lying low: it hears you, and lets you be
      if (this.lookedInto === b.t) return; // it has been and looked: the same sound or door again is nothing new
      // someone moving about close by, heard again and again: that's them, near. Keep with them by ear
      const dB = Math.hypot(b.x - mo.pos.x, b.z - mo.pos.z) + Math.abs((b.level ?? 0) - (this.myPlace().level ?? 0)) * 6;
      if (b.kind === 'heard' && (b.run || 0) >= 3 && age < 2 && dB < 14) {
        if (G.t < (this.backoffUntil || 0)) return;
        if (this.plan !== 'stalk') return this.setPlan('stalk', 'it can hear them moving about, close');
        return;
      }
      // voices, or a lot of noise, somewhere off from it: not straight there (they'd hear it coming), but round to
      // where they'll have to come through next, to wait for them out of sight
      const noisy = b.kind === 'heard' && (b.sound === 'voice' || (b.run || 0) >= 4);
      if (canHunt && noisy && dB > 9 && age < 3 && this.plan !== 'ambush' && G.t - (this.noisyAmbushT ?? -1e9) > 50) {
        this.noisyAmbushT = G.t;
        return this.setPlan('ambush', b.sound === 'voice' ? 'voices over there: it waits where they will come through' : 'a lot of noise over there: it waits where they will come through', { from: b.t, level: b.level, near: { where: b.where, level: b.level, x: b.x, y: b.y, z: b.z } });
      }
      if (this.plan === 'ambush' && this.pd.near && this.planT < 55) return;
      if (this.plan === 'stalk' && age < 8) return;
      if (this.plan === 'search' && age > 6) return;
      // it went to look twice round here and found nothing, and here's another sound: someone is about and keeping out of
      // sight. Not another walk to the spot: stay near, quiet, and wait for them to show (or go through the hiding places)
      const empt = (this.k.empties || []).filter((q) => q.level === b.level && G.t - q.t < 45 && Math.hypot(q.x - b.x, q.z - b.z) < 7);
      if (b.kind === 'heard' && empt.length >= 2 && G.t - (this.noisyT || -1e9) > 40) {
        this.noisyT = G.t;
        this.k.empties = (this.k.empties || []).filter((q) => !empt.includes(q));
        if (canHunt) return this.setPlan('search', 'noises here again and again: someone is hiding near', { from: b.t });
        return this.setPlan('stalk', 'noises here again and again: someone is about; keep close and quiet');
      }
      return this.setPlan('investigate', b.kind === 'trace' ? 'a door that was shut is open' : 'heard something', { from: b.t });
    }
    if ((this.plan === 'search' || this.plan === 'ambush') && this.where !== 'shaft' && age > 12 && Trail.stale(this) && Trail.lead(this).level !== (b ? b.level : null)) return this.setPlan('roam', 'heard them on another floor');
    if (this.plan === 'search' || this.plan === 'ambush' || this.plan === 'investigate') return;
    const gone = Trail.lead(this), moved = b && gone && gone.level !== b.level && gone.t > b.t; // heard since, on another floor
    if (b && age < 150 && b.where === 'floor' && canHunt && !moved && !this.ambushedFor(b)) return this.setPlan('ambush', 'they have to leave that floor some way', { from: b.t, level: b.level });
    if (this.plan !== 'roam') this.setPlan('roam', 'nothing to go on: walk the building and listen');
  }
  ambushedFor(b) { return this.lastAmbush === b.t; }
  // off this floor for a while, whatever it last saw or heard here
  leaveFloor(sec) { this.backoffUntil = G.t + sec; this.backoffLevel = this.mo.level; this.k.belief = null; this.legs = null; }
  // it has just taken Clyde. If you're about, it goes on looking for you; if there's been no sign of you, there's nothing
  // more for it here and it goes elsewhere
  tookHim() {
    const p = G.player, near = p.zone && p.zone.level === this.mo.level && Math.hypot(p.pos.x - this.mo.pos.x, p.pos.z - this.mo.pos.z) < 30, b = this.k.belief;
    if (near || (b && b.who === 'player' && G.t - b.t < 20)) this.setPlan('search', 'it has the robot; the other one was with it', { force: true, from: b ? b.t : G.t });
    else { this.leaveFloor(rand(60, 90)); this.setPlan('roam', 'it has the robot, and nobody else is here', { force: true }); }
  }
  // each time you get away from it (it ducked out of your sight, or your stare held it and you left): it counts, and
  // after a few it stops waiting. The count wears off slowly
  dodged() { const K = this.k; K.dodges = Math.max(0, (K.dodges || 0) - Math.floor((G.t - (K.dodgeT ?? G.t)) / 90)) + 1; K.dodgeT = G.t; }
  // how long your stare holds it back this time: a while, the first time; less every time after
  stareBudget() { return Math.max(1.1, 7 * Math.pow(0.62, this.k.stares || 0)); }
  stareSpent() { return (this.k.stares || 0) >= 5; }
  prey() {
    const p = G.player, pa = G.partner, mo = this.mo;
    if (this.seeP && this.seePa) {
      const dP = Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z), dA = Math.hypot(pa.pos.x - mo.pos.x, pa.pos.z - mo.pos.z);
      return dA < dP ? pa : p;
    }
    return this.seePa && !this.seeP ? pa : p;
  }
  // where its attention is, for its head and eyes: you, whenever it can see you (it nearly always can when it
  // knows you're there); else Clyde; else where it thinks you are, if that's fresh; else what the plan is about (the
  // spot it's searching, the sound it's going to, the doorway it's waiting on); else nothing (it looks where it's going)
  attention(out) {
    const mo = this.mo, p = G.player, K = this.k, b = K.belief;
    if (this.seeP) { this.attnWhy = 'you'; return p.eyePos(out); }
    if (this.seePa && G.partner) { this.attnWhy = 'Clyde'; return G.partner.headPos(out); }
    if (b && G.t - b.t < 6) { this.attnWhy = 'where it last had you'; return out.set(b.x, (b.y ?? 0) + 1.5, b.z); }
    const pd = this.pd;
    if (this.plan === 'ambush' && pd.at) { this.attnWhy = 'the way you will come'; return out.set(pd.at.x, mo.pos.y + 1.4, pd.at.z); }
    if ((this.plan === 'investigate' || this.plan === 'search') && b) { this.attnWhy = 'what it heard'; return out.set(b.sx ?? b.x, (b.y ?? 0) + 1.2, b.sz ?? b.z); }
    this.attnWhy = 'ahead';
    return null;
  }
  lookingAtMe() {
    const p = G.player, h = this.headPos(tv3), e = p.eyePos(tv2), dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz) || 1;
    return (dx * p.fwd.x + dy * p.fwd.y + dz * p.fwd.z) / d > 0.8;
  }
  // how far it would have to walk to reach this point on its own floor (1e9: no way)
  reach(pos) {
    const mo = this.mo; if (this.where !== 'floor' || !mo.floor) return 1e9;
    const pth = mo.floor.grid.findPath(mo.pos.x, mo.pos.z, pos.x, zTo(pos), 16000);
    if (!pth) return 1e9;
    let L = 0; for (let i = 1; i < pth.length; i++) L += Math.hypot(pth[i][0] - pth[i - 1][0], pth[i][1] - pth[i - 1][1]);
    return L;
  }

  // ================= per frame =================
  update(dt) {
    const mo = this.mo;
    this.planT += dt;
    this.perceive(dt); this.waitItOut(dt);
    // its wind: a flat-out run takes it out of it (a heavy thing, built for the rush, not the chase)
    const K0 = this.k; if (K0.wind === undefined) K0.wind = 1;
    if (this.plan !== 'hunt' || (mo.body && mo.body.speed < 3.5)) K0.wind = Math.min(1, K0.wind + dt / 4);
    if (this.plan !== 'hunt' && K0.windedT > 0) K0.windedT = Math.max(0, K0.windedT - dt);
    // the actions it does with its whole body run themselves; this waits for them to hand back
    if (mo.state === 'peek' || mo.state === 'stand' || mo.state === 'creep' || mo.state === 'well' || mo.state === 'kill' || mo.state === 'take' || mo.state === 'carry') return false;
    // stood in the open gate at the roof's edge, where it leaned out for you: back in from there first
    if (this.where === 'floor' && mo.level === ROOF && mo.pos.z < 1) { this.legs = null; this.straight(dt, { x: mo.pos.x, y: ROOF_Y, z: GATE_Z }, 1.2, () => {}); return true; }
    this.decideT -= dt;
    if (this.decideT <= 0) { this.decideT = 0.3; this.decide(); }
    this.encShake = 0;
    switch (this.plan) {
      case 'dormant': this.doDormant(dt); break;
      case 'roam': this.doRoam(dt); break;
      case 'avoid': Shy.doAvoid(this, dt); break;
      case 'sneakup': if (this.pd.site) Work.doWork(this, dt); else Shy.doSneakup(this, dt); break;
      case 'investigate': this.doInvestigate(dt); break;
      case 'search': this.doSearch(dt); break;
      case 'ambush': this.doAmbush(dt); break;
      case 'stalk': this.doStalk(dt); break;
      case 'approach': this.doApproach(dt); break;
      case 'retreat': this.doRetreat(dt); break;
      case 'watch': this.doWatch(dt); break;
      case 'hunt': this.doHunt(dt); break;
      case 'stare': this.doStare(dt); break;
      case 'ground': doGround(this, dt); break;
      case 'fed': this.doFed(dt); break;
      case 'goto': this.walk(dt); break;
    }
    G.player.encShake = this.encShake;
    return true;
  }

  // ================= getting about =================
  workSpots(id, side) { return Work.spots(id, side); } // (for tests)
  // walk to a place anywhere in the building. speed in m/s; sneak keeps it out of your sight where it can
  // stairs: { via, cost } says which stairwell to take, or how much it would rather not take each (see planRoute)
  go(dest, { speed = 1.2, sneak = false, stopAt = 0.45, stairs = null } = {}) {
    // (off the edge of the roof, at the gate: as far as the edge, where it can look over. It stopped some way short, looked at
    // nothing and went away: you could stand there for good, a little way down)
    if (dest && dest.where === 'floor' && dest.level === ROOF && dest.z < GATE_Z) { dest = { ...dest, z: GATE_Z }; stopAt = Math.min(stopAt, 0.45); }
    this.goOpts = { speed, sneak, stopAt, stairs };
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
    const pass = (d) => !d || d.monsterOk !== false && (!d.lock || d.lock.type !== 'chain' || this.k.roofOpen || d.isOpen);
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
    return this.shaftLegs(from, to, pass);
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
    if (!SHAFT.has(to.level)) return null;
    // the car was in its way just now: not that way for a while
    if (this.k.carBlockT && G.t - this.k.carBlockT < 40 && from.level !== undefined && this.where !== 'shaft') return null;
    let pre = [], start = from.level;
    if (from.inStair || !SHAFT.has(from.level)) {
      // by the stairs to the nearest floor with a landing, then the shaft
      const cands = [...SHAFT].filter((L) => L !== to.level && G.world.floors.has(L)).sort((a, b) => Math.abs(a - from.level) - Math.abs(b - from.level));
      let got = null;
      for (const L of cands) { const r = planRoute(from, { level: L, x: LANDING[0], z: LANDING[1] }, { pass }); if (r) { got = r; start = L; break; } }
      if (!got) return null;
      pre = got;
    } else pre = [{ kind: 'floor', level: start, x: LANDING[0], z: LANDING[1] }];
    return [...pre,
      { kind: 'pry', level: start },
      { kind: 'shaft', x: IN_SHAFT[0], y: start * 4, z: IN_SHAFT[1], unpry: start },
      { kind: 'shaft', x: IN_SHAFT[0] - 1.2, y: start * 4 + 0.3, z: IN_SHAFT[1] + 1.4 },
      { kind: 'shaft', x: IN_SHAFT[0] - 1.2, y: to.level * 4 + 0.3, z: IN_SHAFT[1] + 1.4, climb: true },
      { kind: 'shaft', x: IN_SHAFT[0], y: to.level * 4, z: IN_SHAFT[1] },
      { kind: 'pry', level: to.level },
      { kind: 'floor', level: to.level, x: LANDING[0], z: LANDING[1], unpry: to.level, enter: true },
      { kind: 'floor', level: to.level, x: to.x, z: to.z }];
  }
  shaftLevel() { return clamp(Math.round(this.mo.pos.y / 4), BOTTOM_FLOOR, LIFT_TOP); }

  // one step of whatever leg it is on. Returns true while moving
  walk(dt) {
    const mo = this.mo, b = mo.body;
    if (!this.legs || this.li >= this.legs.length) { b.speed = damp(b.speed, 0, 8, dt); return false; }
    const w = this.legs[this.li], o = this.goOpts;
    const last = this.li === this.legs.length - 1;
    if (w.kind === 'floor') {
      if (this.where === 'shaft') {
        // out through the gap it made, onto the landing
        return this.straight(dt, { x: w.x, y: w.level * 4, z: w.z }, 0.9, () => { this.where = 'floor'; mo.level = w.level; mo.pos.y = w.level * 4; this.li++; this.legPath = null; });
      }
      // in through the stair door: straight through the doorway and a couple of steps on, clear of its leaf
      if ((w.enter || w.straight) && (this.where === 'stair' || this.throughDoor)) {
        this.throughDoor = !w.straight;
        if (this.where === 'stair' && Math.abs(mo.pos.y - w.level * 4) < 0.6) { const dr = this.stair.door(w.level); if (dr && dr.openAmt < 0.5) { this.stairDoor(o.speed > 2); b.speed = damp(b.speed, 0, 8, dt); return true; } }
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
        const ex0 = o.sneak ? this.sneakCost(o.sneak === 2) : this.avoidCost(), bad = this.stuck ? this.stuck.bad.filter((q) => G.t - q[2] < 30) : [];
        const ex = bad.length ? (sx, sz) => { const x = (sx + 0.5) * SS, z = (sz + 0.5) * SS; let c = ex0 ? ex0(sx, sz) : 0; for (const q of bad) if (Math.hypot(x - q[0], z - q[1]) < 0.8) c += 25; return c; } : ex0;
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
      if (w.door || (this.legs[this.li + 1] && this.legs[this.li + 1].kind === 'stair')) this.stairDoor(o.speed > 2);
      const before = this.doorStates();
      mo.followPath(dt, o.speed, { stopAt: last ? o.stopAt : 0.05, quietDoors: o.speed < 2 });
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
        if (dr && !dr.isOpen) { this.stairDoor(o.speed > 2); b.speed = damp(b.speed, 0, 8, dt); return true; }
        if (dr && dr.openAmt < 0.5) { b.speed = damp(b.speed, 0, 8, dt); return true; }
        this.where = 'stair'; mo.level = null;
      }
      // up or down the flights it can't take at full stretch
      const T = G.tune || {}, cap = T.stairCap === undefined ? 3.9 : T.stairCap;
      return this.straight(dt, w, Math.min(o.speed, cap), () => { this.li++; });
    }
    if (w.kind === 'pry') {
      // prise the lift's landing doors apart, slowly, then slip through the gap
      const el = G.world.elev;
      if (el && el.level === w.level && !el.moving) { b.speed = 0; this.waitCar = (this.waitCar || 0) + dt; if (this.waitCar > 20) { this.legs = null; } return true; }
      this.waitCar = 0;
      this.pryT = (this.pryT || 0) + dt;
      this.pry(w.level, clamp(this.pryT / 1.3, 0, 1));
      b.speed = 0;
      if (this.pryT < 0.05 && G.audio) G.audio.play('pry', { pos: { x: LANDING[0], y: w.level * 4 + 1, z: 13.4 }, vol: 0.6 });
      if (this.pryT > 1.4) { this.pryT = 0; this.pryHold = 1.2; this.li++; }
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
    const v = damp(b.speed, speed, 4, dt), st = Math.min(d, v * dt);
    mo.pos.x += dx / d * st; mo.pos.z += dz / d * st; mo.pos.y += dy / d * st;
    if (Math.hypot(dx, dz) > 0.05) mo.yaw = dampAngle(mo.yaw, Math.atan2(dx, dz), speed > 2 ? 9 : 4, dt);
    b.speed = v; b.gait = speed > 2 ? 'run' : 'walk';
    mo.footsteps(dt, speed > 2 ? 1 : 0.15);
    // its weight on the landing door as it goes through
    if (this.where === 'stair') this.stairDoor(speed > 2);
    return true;
  }
  stairDoor(loud) {
    const mo = this.mo, L = Math.round(mo.pos.y / 4), d = this.stair.door(L);
    if (!d || d.isOpen || d.monsterOk === false) return;
    if (Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z) < 1.7 && Math.abs(mo.pos.y - L * 4) < 0.6) { G.noiseSrc = 'monster'; d.open(mo.pos.x, mo.pos.z, loud ? 1.5 : 0.5, !loud); G.noiseSrc = null; mo.holdOpen(d, !loud); this.k.opened.add(d); this.k.openedT.set(d, G.t); if (this.where === 'floor') mo.doorWait = d; }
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
  // path costs: out of your sight where it can manage it, and well round you
  sneakCost(hard = false) {
    const p = G.player, mo = this.mo, f = mo.floor, pp = placeOf(p.pos, p.zone);
    if (!f || pp.where !== 'floor' || pp.level !== mo.level) return this.avoidCost();
    const E = p.eyePos(new THREE.Vector3()), g = f.grid, cache = new Map(), leaf = this.avoidCost();
    return (sx, sz) => {
      if (leaf && leaf(sx, sz) >= 1e6) return 1e6;
      const cx = Math.floor(sx / 5), cz = Math.floor(sz / 5), k = cx * 1000 + cz;
      let v = cache.get(k);
      if (v === undefined) {
        const x = cx + 0.5, z = cz + 0.5, dd = Math.hypot(x - E.x, z - E.z);
        v = dd > 30 ? 0 : (g.losBlocked(x, 1.5, z, E.x, E.y - f.y, E.z, { ignoreDyn: true }) ? 0 : hard ? 6 : 2.5) + (dd < 3 ? 6 : hard && dd < 7 ? 3 : 0);
        cache.set(k, v);
      }
      // and along the walls, not across the middle of a room, where it would stand out against everything
      return v + (g.clear[g.si(sx, sz)] > 8 ? 0.7 : 0);
    };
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

  // ================= plans =================
  doDormant(dt) {
    // up where it starts until someone has been in the building a while
    const D = G.director;
    if (D && D.insideT > 60) { this.setPlan('roam', 'someone is in the building'); return; }
    this.doRoam(dt, [PEOPLE]);
  }
  // no lead: walk the floors you've been on lately and the parts it hasn't walked in a while; stop and listen
  doRoam(dt, onlyLevels = null) {
    const mo = this.mo, b = mo.body;
    // it has heard you somewhere else in the building: that's where it's going now
    if (!onlyLevels && !this.shy && Trail.stale(this) && this.where !== 'shaft' && G.t - (this.turnedT ?? -1e9) > 6) {
      this.turnedT = G.t; this.pd.pause = 0; this.pd.n = 0;
      const d = this.roamDest(null, Trail.lead(this).level);
      if (d && this.go(d, { speed: rand(1.7, 2.1), sneak: true })) this.note(`off to ${d.level}: it heard them there`);
    }
    if (this.pd.pause > 0) {
      this.pd.pause -= dt; b.speed = damp(b.speed, 0, 6, dt);
      this.lookAround(dt, 2.0);
      return;
    }
    if (!this.legs || this.arrived()) {
      if (this.legs && this.arrived()) { const lis = this.dest && this.dest.where === 'stair'; this.pd.pause = lis ? rand(14, 26) : this.shy ? rand(8, 20) : rand(1.5, 4); this.pd.n = (this.pd.n || 0) + 1; this.legs = null; return; }
      // now and then it goes and listens in the stairwell, where the sounds of every floor carry
      this.pd.k = (this.pd.k || 0) + 1;
      const b0 = this.k.belief, idle = !b0 || G.t - b0.t > 75;
      if (!onlyLevels && !this.shy && this.pd.k % (idle ? 3 : 5) === 0) {
        const L = this.myPlace().level, opts = [...G.world.floors.keys()].filter((q) => q >= BOTTOM_FLOOR && q <= TOP).sort((a, b) => Math.abs(a - L) - Math.abs(b - L)).slice(0, 4);
        const q = Trail.lead(this), ls = q && opts.includes(q.level) ? q.level : Trail.pick(this, opts, L, null) ?? L;
        const wells = STAIRS.filter((s) => s.well && s.has(ls) && s.has(L));
        if (this.go({ where: 'stair', level: ls, stair: wells[(Math.random() * wells.length) | 0] }, { speed: 1.2, sneak: true })) return;
      }
      const dest = this.shy ? Shy.roamDest(this, onlyLevels) : this.roamDest(onlyLevels);
      if (!dest || !this.go(dest, { speed: rand(1.0, 1.25), sneak: this.shy ? 2 : true, stairs: this.shy ? { cost: Shy.shun(this) } : null })) { this.pd.pause = 2; return; }
    }
    b.crouch = damp(b.crouch, 0, 2, dt);
    this.walk(dt);
  }
  roamDest(onlyLevels, to) {
    const mo = this.mo, K = this.k, me = this.myPlace();
    // which floor: where there was any sign of you, recently, counts most; staying put a while counts too
    let level = me.where === 'floor' ? mo.level : me.level;
    const levels = onlyLevels || [...G.world.floors.keys()];
    const b0 = K.belief, idle = !b0 || G.t - b0.t > 75;
    const away = G.t < (this.backoffUntil || 0) ? this.backoffLevel : null;
    if (to !== undefined) level = to;
    else if ((this.pd.n || 0) >= (idle ? 2 : 3) || !levels.includes(level) || onlyLevels || level === away) {
      if (idle && !onlyLevels && me.where === 'floor' && (this.pd.n || 0) >= 2) Trail.cleared(this, level);
      let best = null, bs = -1e9;
      if (!onlyLevels) best = Trail.pick(this, levels, level, away);
      else for (const L of levels) { const sc = Math.random() * 1.5 + (L === level ? 0.6 : 0); if (G.world.floors.has(L) && L !== away && sc > bs) { bs = sc; best = L; } }
      if (best !== level) this.pd.n = 0;
      level = best;
    }
    const lq = onlyLevels ? null : Trail.lead(this), hq = lq && lq.level === level && !lq.well && G.t - lq.t < 45 ? lq : null;
    // somewhere by a wall to stop and listen, not out in the middle of the floor
    const C = mo.candidates(level), cands = C.wall.length > 20 ? C.wall : C.all, pm = K.patrol.get(level);
    let best = null, bs = -1e9;
    for (let n = 0; n < 40; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const last = pm && pm.get(Math.floor(c[0] / 4) * 100 + Math.floor(c[1] / 4));
      const stale = last === undefined ? 1 : clamp((G.t - last) / 200, 0, 1);
      const d = level === mo.level ? Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z) : 10;
      // towards where it heard you, but not right to it: near enough to hear better
      const sc = stale * 3 - Math.abs(d - 14) * 0.08 + Math.random() - (hq ? Math.abs(Math.hypot(c[0] - hq.x, c[1] - hq.z) - 7) * 0.25 : 0);
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level, x: best[0], z: best[1] };
  }
  lookAround(dt, rate = 1) {
    const mo = this.mo, b = mo.body;
    this.lookPh = (this.lookPh || 0) + dt * 0.8 * rate;
    b.lookW = 1;
    const a = mo.yaw + Math.sin(this.lookPh) * 0.95;
    b.look.set(mo.pos.x + Math.sin(a) * 4, mo.pos.y + 1.6, mo.pos.z + Math.cos(a) * 4);
  }
  // go to where the sound was (quickly if it was loud and it is hunting by now), then search there
  doInvestigate(dt) {
    const mo = this.mo, b = this.k.belief;
    if (!b) { this.setPlan('roam', 'nothing there'); return; }
    if (!this.legs) {
      const fast = this.due && (b.loud || 0) >= 10;
      if (!this.go(b, { speed: fast ? 2.6 : 1.35, sneak: !fast, stopAt: 1.2 })) { this.setPlan('roam', 'cannot get there'); return; }
    }
    if (!this.walk(dt) || this.arrived()) {
      if (this.canHunt) this.setPlan('search', 'nothing in sight where the sound was', { from: b.t, force: true });
      else { this.pd.look = (this.pd.look || 0) + dt; mo.body.speed = 0; this.lookAround(dt); if (this.pd.look > 4) { this.lookedInto = b.t; this.nothingThere(b); this.setPlan('roam', 'looked; nothing'); } }
    }
  }
  // lost them: go through the places near where they were that someone could be out of sight in, the ones it has
  // found you in before first, then the way you were heading
  doSearch(dt) {
    const mo = this.mo, K = this.k, b = K.belief;
    if (!b) { this.setPlan('roam', 'nothing to search from'); return; }
    if (!this.pd.spots) {
      this.searchedFor = b.t;
      this.pd.spots = this.searchSpots(b);
      if (!this.pd.spots.length) this.pd.spots = [b.where === 'floor' ? { where: 'floor', level: b.level, x: b.x, z: b.z } : { where: 'stair', level: b.level, stair: nearestStair(b.x, b.z) }];
      this.pd.i = 0; this.pd.look = 0;
      K.lostAt = { level: b.level, x: b.x, z: b.z, t: G.t };
      this.note(`search ${this.pd.spots.length} spots on ${b.level}`);
    }
    const sp = this.pd.spots[this.pd.i];
    if (!sp) {
      // came up empty: they will have to leave that floor some way
      this.nothingThere(b);
      this.setPlan(this.canHunt && b.where === 'floor' ? 'ambush' : 'roam', 'searched and found nothing', { from: b.t, level: b.level });
      return;
    }
    if (this.pd.look > 0) {
      this.pd.look -= dt; mo.body.speed = damp(mo.body.speed, 0, 8, dt); this.lookAround(dt, 1.5);
      if (this.pd.look <= 0) { this.pd.i++; this.legs = null; }
      return;
    }
    if (!this.legs && !this.go(sp, { speed: 1.5, sneak: false, stopAt: 0.7 })) { this.pd.i++; return; }
    if (!this.walk(dt) || this.arrived()) this.pd.look = rand(1.2, 2);
  }
  searchSpots(b) {
    const mo = this.mo, K = this.k, out = [];
    if (b.where === 'stair') return [{ where: 'stair', level: b.level, stair: nearestStair(b.x, b.z) }];
    const f = G.world.floors.get(b.level); if (!f) return out;
    const g = f.grid;
    for (const h of K.hides) if (h.level === b.level && Math.hypot(h.x - b.x, h.z - b.z) < 20) out.push({ where: 'floor', level: b.level, x: h.x, z: h.z, sc: 10 + h.n });
    const vl = Math.hypot(b.vx || 0, b.vz || 0);
    const cands = mo.candidates(b.level).wall;
    for (let n = 0; n < 160 && out.length < 40; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const dx = c[0] - b.x, dz = c[1] - b.z, d = Math.hypot(dx, dz);
      if (d < 1.5 || d > 13) continue;
      // somewhere out of sight of where they were
      if (!g.losBlocked(b.x, 1.4, b.z, c[0], 1.0, c[1], { ignoreDyn: true })) continue;
      const ahead = vl > 0.3 ? (dx * b.vx + dz * b.vz) / (d * vl) : 0;
      out.push({ where: 'floor', level: b.level, x: c[0], z: c[1], sc: 5 - d * 0.25 + ahead * 2.5 + Math.random() });
    }
    out.sort((a, c) => c.sc - a.sc);
    // spread out: not two spots on top of each other
    const pick = [];
    for (const s of out) { if (pick.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 3)) pick.push(s); if (pick.length >= 5) break; }
    return pick;
  }
  // wait out of sight by the way off the floor you have used, listening
  doAmbush(dt) {
    const mo = this.mo, K = this.k;
    if (!this.pd.spot && this.pd.near && !this.pd.tried) {
      // waiting for them where it expects them next: a landing they'll come down (or up) to, or a doorway on their
      // way out of that floor
      this.pd.tried = true;
      const w = this.waitFor(this.pd.near);
      if (w) { this.pd.spot = w.spot; this.pd.at = w.at; this.pd.how = w.how; this.note(`ambush ${w.how}`); this.go(w.spot, { speed: 2.2, sneak: true, stopAt: 0.35 }); }
    }
    if (!this.pd.spot) {
      const L = this.pd.level ?? (K.belief && K.belief.level);
      if (L === undefined || L === null) { this.setPlan('roam', 'no floor to watch'); return; }
      const ex = K.exits.get(L) || { stair: 0, elev: 0 };
      // the way off that floor: the stairs, unless they're shut there, or it has known you take the lift
      const st = this.exitStair(L), sd = st.door(L), stairShut = !sd || sd.barricade || (sd.lock && sd.lock.type === 'never');
      const how = SHAFT.has(L) && (stairShut || ex.elev > ex.stair) ? 'elev' : 'stair';
      const at = how === 'elev' ? { x: LANDING[0], z: LANDING[1] } : stairDoorSpot(L, st);
      this.pd.spot = at && this.ambushSpot(L, at);
      this.pd.at = at; this.pd.how = how; this.lastAmbush = this.pd.from;
      if (!this.pd.spot) { this.setPlan('roam', 'nowhere to wait'); return; }
      this.note(`ambush on ${L} by the ${how}`);
      this.go(this.pd.spot, { speed: 1.6, sneak: true, stopAt: 0.3 });
    }
    if (this.legs && !this.arrived()) { this.walk(dt); return; }
    // there: still, low, the head on the way they'd come
    const b = mo.body;
    b.speed = damp(b.speed, 0, 8, dt); b.crouch = damp(b.crouch, 0.45, 1.5, dt);
    b.lookW = 1; b.look.set(this.pd.at.x, mo.pos.y + 1.4, this.pd.at.z);
    mo.yaw = dampAngle(mo.yaw, Math.atan2(this.pd.at.x - mo.pos.x, this.pd.at.z - mo.pos.z), 1.5, dt);
    this.pd.wait = (this.pd.wait || 0) + dt;
    if (this.pd.wait > 55) this.setPlan('roam', 'waited; nobody came');
  }
  // where to wait for someone heard at n: on the stairs, the landing between them and it (they come to it, it doesn't
  // go to them); on a floor, beside the first doorway on their way to the stairs, on the far side of it from them
  waitFor(n) {
    const mo = this.mo, myY = this.where === 'stair' ? mo.pos.y : (mo.level ?? 0) * 4;
    if (n.where === 'stair') {
      const y = n.y ?? n.level * 4, below = myY < y;
      let L = below ? Math.floor((y - 0.3) / 4) : Math.ceil((y + 0.3) / 4);
      L = clamp(L, BOTTOM_FLOOR, ROOF);
      // a corner of that landing by its door, low down
      const st = nearestStair(n.x, n.z); L = clamp(L, st.min, st.max);
      return { spot: { where: 'stair', level: L, x: st.X(19.2), y: L * 4, z: st.Z(21.05) }, at: { x: st.X(below ? 21.65 : 19.35), z: st.Z(below ? 18 : 19.3) }, how: 'on the landing ' + (below ? 'below' : 'above') + ' them' };
    }
    const L = n.level, f = G.world.floors.get(L); if (!f) return null;
    const g = f.grid, out = stairDoorSpot(L, nearestStair(n.x, n.z, L)), pth = out && g.findPath(n.x, n.z, out.x, out.z, 30000);
    if (pth) {
      const doors = f.doors.filter((d) => !d.lock && Math.hypot(d.mid.x - n.x, d.mid.z - n.z) > 3.5);
      for (let i = 0; i < pth.length; i++) {
        const [x, z] = pth[i];
        const d = doors.find((q) => Math.hypot(q.mid.x - x, q.mid.z - z) < 0.8);
        if (!d) continue;
        // the far side of the doorway, beside it, out of the line through it
        const nx = pth[Math.min(pth.length - 1, i + 6)][0] - x, nz = pth[Math.min(pth.length - 1, i + 6)][1] - z, nl = Math.hypot(nx, nz) || 1;
        const ux = nx / nl, uz = nz / nl;
        for (const side of [1, -1]) {
          const sx = d.mid.x + ux * 1.1 + uz * side * 1.0, sz = d.mid.z + uz * 1.1 - ux * side * 1.0;
          const c = g.nearestWalkable(sx, sz, 0.6); if (!c) continue;
          const cx = (c[0] + 0.5) * SS, cz = (c[1] + 0.5) * SS;
          // not seen through the doorway from their side
          if (!g.losBlocked(d.mid.x - ux * 2, 1.5, d.mid.z - uz * 2, cx, 1.2, cz, { ignoreDyn: true })) continue;
          return { spot: { where: 'floor', level: L, x: cx, z: cz }, at: { x: d.mid.x, z: d.mid.z }, how: 'by a doorway on their way out' };
        }
      }
    }
    const at = out; if (!at) return null;
    const sp = this.ambushSpot(L, at);
    return sp && { spot: sp, at, how: 'by the stairs' };
  }
  ambushSpot(L, at) {
    const mo = this.mo, f = G.world.floors.get(L); if (!f) return null;
    const g = f.grid, cands = mo.candidates(L).all;
    let best = null, bs = -1e9;
    for (let n = 0; n < 120; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const d = Math.hypot(c[0] - at.x, c[1] - at.z);
      if (d < 2.5 || d > 8) continue;
      // it can see the way off the floor, from somewhere off the obvious line to it
      if (g.losBlocked(c[0], 1.6, c[1], at.x, 1.2, at.z, { ignoreDyn: true })) continue;
      const sc = -Math.abs(d - 5) + (g.clear[g.si(Math.floor(c[0] * 5), Math.floor(c[1] * 5))] < 3.2 ? 1.5 : 0) + Math.random();
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: L, x: best[0], z: best[1] };
  }
  // you are near: keep within reach, out of sight, behind you; now and then let itself be seen, on purpose
  doStalk(dt) {
    const mo = this.mo, K = this.k, b = K.belief, p = G.player;
    if (!b) { this.setPlan('roam', 'lost them'); return; }
    const pp = placeOf(p.pos, p.zone);
    const same = this.where === 'floor' && pp.where === 'floor' && pp.level === mo.level && b.level === mo.level;
    // a glimpse, when it's been long enough since the last one and you're on its floor
    if (same && G.t > this.nextGlimpse && G.t - b.t < 6 && this.glimpse(dt)) return;
    if (this.where === 'stair' && pp.where === 'stair' && G.t > this.nextGlimpse && this.wellGlimpse()) return;
    // where to wait: 9 to 15 m off, out of your sight, behind you if it can. Where it is will do while it's
    // still hidden there and at about that distance, and it moves only while you face away from it
    this.pd.reT = (this.pd.reT || 0) - dt;
    if (this.pd.reT <= 0 && this.legs && this.arrived() && same) {
      const E = p.eyePos(tv2), d = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
      const hid = mo.hiddenFrom(E, mo.pos.x, mo.floor.y, mo.pos.z, [0.6, 1.4, 2.3], mo.level);
      if (hid && d > 8 && d < 20) this.pd.reT = rand(2, 4);
    }
    // you've got your back to it, nothing between: it comes straight in behind you, low and quiet; if you start to
    // turn it goes still
    if (same && this.due && mo.floor && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 16 && mo.floor.grid.walkLine(mo.pos.x, mo.pos.z, p.pos.x, zTo(p.pos))) {
      const bd = mo.body;
      if (this.facedBy(80)) { bd.speed = damp(bd.speed, 0, 10, dt); bd.crouch = damp(bd.crouch, 0.5, 3, dt); bd.lookW = 1; bd.look.copy(p.eyePos(tv)); this.pd.creep = false; return; }
      if (!this.pd.creep || !this.legs || (this.pd.creepT = (this.pd.creepT || 0) - dt) <= 0) { this.pd.creep = true; this.pd.creepT = 0.5; this.go({ where: 'floor', level: mo.level, x: p.pos.x, z: zTo(p.pos) }, { speed: 1.15, sneak: false, stopAt: 2.5 }); }
      bd.crouch = damp(bd.crouch, 0.5, 2, dt); bd.lookW = 1; bd.look.copy(p.eyePos(tv));
      if (this.legs) this.walk(dt);
      return;
    }
    this.pd.creep = false;
    const facingMe = same && this.facedBy(55);
    if (this.planT < (this.pd.hold ?? 0) || (facingMe && this.legs && this.arrived())) { const bd = mo.body; bd.speed = damp(bd.speed, 0, 8, dt); bd.lookW = 1; bd.look.set(b.x, b.y + 1.5, b.z); return; }
    if (!this.legs || (this.arrived() && this.pd.reT <= 0) || this.pd.reT < -8) {
      this.pd.reT = rand(3, 6);
      const spot = same ? this.stalkSpot(b) : null;
      if (spot && this.due) this.pd.band = Math.max(3.6, (this.pd.band ?? 14) - rand(2.5, 4));
      const dest = spot || (b.where === 'stair' ? { where: 'stair', level: b.level, stair: nearestStair(b.x, b.z) } : { where: 'floor', level: b.level, x: b.x, z: b.z });
      if (!spot && Math.hypot(b.x - mo.pos.x, b.z - mo.pos.z) < 10 && same) { this.legs = []; this.li = 0; }
      else if (!this.go(dest, { speed: same ? 1.3 : 1.8, sneak: this.due ? true : 2, stopAt: spot ? 0.4 : 9 })) { this.legs = []; this.li = 0; }
    }
    if (this.legs && !this.arrived()) { mo.body.crouch = damp(mo.body.crouch, 0.25, 2, dt); this.walk(dt); return; }
    const bd = mo.body;
    bd.speed = damp(bd.speed, 0, 8, dt); bd.crouch = damp(bd.crouch, 0.35, 1.5, dt);
    bd.lookW = 1; bd.look.set(b.x, b.y + 1.5, b.z);
  }
  // out of your sight where you are and where you'll be in a moment (a few steps on the way you're going or facing):
  // a spot you'd see into the second you walk on is no hiding place
  hiddenAhead(E, x, y, z, hs, level) {
    const mo = this.mo, p = G.player;
    if (!mo.hiddenFrom(E, x, y, z, hs, level)) return false;
    const v = p.vel ? Math.hypot(p.vel.x, p.vel.y) : 0, fw = p.fwd;
    const pts = [[fw.x * 2.5, fw.z * 2.5]];
    if (v > 0.3) pts.push([p.vel.x / v * 3, p.vel.y / v * 3]);
    const f = G.world.floors.get(level);
    for (const [ox, oz] of pts) {
      const qx = E.x + ox, qz = E.z + oz;
      if (f && f.grid.walkLine && !f.grid.walkLine(E.x, E.z, qx, qz)) continue;
      if (!mo.hiddenFrom(new THREE.Vector3(qx, E.y, qz), x, y, z, hs, level)) return false;
    }
    return true;
  }
  stalkSpot(b) {
    const mo = this.mo, f = G.world.floors.get(b.level); if (!f) return null;
    const E = G.player.eyePos(new THREE.Vector3()), fw = G.player.fwd, cands = mo.candidates(b.level).all;
    // how close it dares come: in the hunting part of the night it works in nearer each time it moves unseen
    const band = this.canHunt ? (this.pd.band ?? 13) : 18, lo = this.canHunt ? Math.max(3.2, band - 4) : 14, hi = this.canHunt ? band + 3 : 24;
    let best = null, bs = -1e9;
    for (let n = 0; n < 70; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const dx = c[0] - E.x, dz = c[1] - E.z, d = Math.hypot(dx, dz);
      if (d < lo || d > hi) continue;
      if (!this.hiddenAhead(E, c[0], f.y, c[1], [0.5, 1.3, 2.2], b.level)) continue;
      const ahead = (dx * fw.x + dz * fw.z) / d, dm = Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z);
      const sc = -ahead * 2 - Math.abs(d - band) * 0.25 - dm * 0.06 + Math.random() * 0.6;
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: b.level, x: best[0], z: best[1] };
  }
  // a glimpse it has to walk to: a corner to lean round, the dark end of a long view, or right up behind you
  glimpse(dt) {
    const mo = this.mo, p = G.player, L = mo.level, D = G.director;
    const phase = D ? D.phase : 1, K0 = this.k;
    if (!this.pd.gl) {
      const slow = p.speed < 0.6, away = !this.lookingAtMe();
      const kinds = [];
      if (phase >= 1 && K0.looked && slow && away && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 16) kinds.push('creep');
      kinds.push('peek', 'peek'); // (it looks round at you. It doesn't stand out where you'll see it: it doesn't want to be seen)
      const kind = kinds[(Math.random() * kinds.length) | 0];
      let spot = null;
      if (kind === 'peek') {
        for (const sp of mo.findPeek(L, phase === 0 || !K0.looked ? { dmin: 9, dmax: 16, behind: 0.6 } : { dmin: 4, dmax: 13, behind: 1 })) {
          if (Math.hypot(sp.x - mo.pos.x, sp.z - mo.pos.z) > 18) continue;
          spot = sp; break;
        }
      } else if (kind === 'stand') {
        const sp = mo.findStand(L); if (sp && Math.hypot(sp.x - mo.pos.x, sp.z - mo.pos.z) < 22) spot = sp;
      } else spot = { x: mo.pos.x, z: mo.pos.z };
      if (!spot) { this.nextGlimpse = G.t + 8; return false; }
      this.pd.gl = { kind, spot };
      if (kind !== 'creep') this.go({ where: 'floor', level: L, x: spot.x, z: spot.z }, { speed: 1.3, sneak: true, stopAt: 0.2 });
      this.note('going to show itself: ' + kind);
    }
    const gl = this.pd.gl;
    if (gl.kind !== 'creep' && this.legs && !this.arrived()) { mo.body.crouch = damp(mo.body.crouch, 0.3, 2, dt); this.walk(dt); if (this.planT > 25) { this.pd.gl = null; this.nextGlimpse = G.t + 10; } return true; }
    if (!this.legs && gl.kind !== 'creep') { this.pd.gl = null; this.nextGlimpse = G.t + 10; return false; }
    // there: hand over to the body
    this.pd.gl = null;
    this.nextGlimpse = G.t + (D ? D.nextCool() : 60) * 2.2;
    const ok = gl.kind === 'peek' ? mo.beginPeek(gl.spot) : gl.kind === 'stand' ? mo.beginStand(gl.spot) : mo.beginCreep();
    if (!ok) this.nextGlimpse = G.t + 10; else { this.k.looked = true; this.note('glimpse: ' + gl.kind); }
    return true;
  }
  wellGlimpse() {
    const mo = this.mo, p = G.player, dy = mo.pos.y - p.pos.y;
    if (Math.abs(dy) < 6 || Math.abs(dy) > 14) return false;
    // only from a half landing, which it is on as it goes up or down
    if (this.stair.Z(mo.pos.z) > S.mid + 0.2) return false;
    this.nextGlimpse = G.t + (G.director ? G.director.nextCool() : 60) * 2.2;
    return mo.beginWell();
  }
  // they keep standing and watching: so it comes, slowly, while being watched
  doApproach(dt) {
    const mo = this.mo, p = G.player;
    if (!this.legs || (this.pd.reT = (this.pd.reT || 0) - dt) <= 0) { this.pd.reT = 0.6; this.go({ where: 'floor', level: mo.level, x: p.pos.x, z: p.pos.z }, { speed: 0.7, stopAt: 0.6 }); }
    this.walk(dt);
    mo.body.jaw = damp(mo.body.jaw, 0.5, 0.6, dt);
    mo.body.lookW = 1; mo.body.look.copy(p.eyePos(tv));
    this.encShake = 0.002;
  }
  // it has stopped hiding from you: perfectly still, looking back at you, for as long as you look
  doWatch(dt) {
    const mo = this.mo, b = mo.body, p = G.player;
    b.speed = damp(b.speed, 0, 8, dt); b.crouch = damp(b.crouch, 0, 2, dt);
    b.lookW = 1; b.look.copy(p.eyePos(tv));
    b.jaw = damp(b.jaw, 0.35, 0.4, dt);
    this.pd.away = this.noticed ? 0 : (this.pd.away || 0) + dt;
    if (this.pd.away > 2.5) { this.nextGlimpse = Math.max(this.nextGlimpse, G.t + 45); this.setPlan('retreat', 'you looked away', { force: true }); }
  }
  // seen when it didn't mean to be: out of sight, fast, and then it comes another way (it doesn't leave)
  doRetreat(dt) {
    const mo = this.mo;
    if (this.pd.spot && !this.legs) { if (!this.go(this.pd.spot, { speed: this.pd.quick ? 3.4 : 2.3, sneak: true, stopAt: 0.3 })) this.pd.spot = null; }
    if (!this.pd.spot) {
      this.pd.spot = this.coverSpot();
      if (!this.pd.spot) {
        // nowhere to go: it stays, perfectly still, looking back
        mo.body.speed = damp(mo.body.speed, 0, 8, dt); mo.body.lookW = 1; mo.body.look.copy(G.player.eyePos(tv));
        if (this.planT > 4) this.setPlan('stalk', 'held still; still watching');
        return;
      }
      this.go(this.pd.spot, { speed: 2.7, sneak: true, stopAt: 0.3 });
      this.nextGlimpse = Math.max(this.nextGlimpse, G.t + 25);
    }
    // you've seen it: it looks back at you a moment, and draws back out of your sight, its head last
    if (this.pd.back === undefined) this.pd.back = this.legs && this.noticed && fresh(this) && this.where === 'floor' ? {} : null;
    if (this.noticed && !this.pd.kept) {
      this.pd.kept = true;
      // you've had your look at it: it keeps well away a good while, so the next one isn't the same one over again
      // (its moment had come and you saw it first: that's spoiled, for a bit. Not if you've done it to it again and again)
      if (this.due && (this.k.dodges || 0) < 4 && !(G.roofST && G.roofST.on) && !(G.tune && G.tune.due)) this.k.dueAt = G.t + rand(30, 55);
      if (!this.due && G.t > (this.backoffUntil || 0)) { this.backoffUntil = G.t + rand(45, 80); this.backoffLevel = mo.level; }
    }
    if (this.pd.back && drawBack(this, dt, this.pd.back, this.pd.calm ? CALM : undefined)) return;
    // (nearly on it: it doesn't dawdle)
    if (this.goOpts && !this.due && Math.abs(G.player.pos.y - mo.pos.y) < 4.5 && Math.hypot(G.player.pos.x - mo.pos.x, G.player.pos.z - mo.pos.z) < 5) this.goOpts.speed = 4.2;
    if (!this.walk(dt) || this.arrived()) {
      // it was seen going in there. It doesn't stay there: out of your sight, it goes on to somewhere else altogether, so where
      // you last saw it tells you nothing
      if (this.pd.back && !this.pd.moved) { this.pd.moved = true; const e = this.elsewhere(); if (e && this.go(e, { speed: 2.2, sneak: 2, stopAt: 0.4 })) { this.pd.spot = e; this.note('and on, to somewhere else'); return; } }
      if (!this.due && G.t < (this.backoffUntil || 0)) { this.setPlan('roam', 'out of sight; it leaves them be'); this.legs = null; return; }
      this.setPlan('stalk', 'out of sight again', { hold: rand(8, 14) }); this.legs = []; this.li = 0;
    }
  }
  // are you facing its way (within this many degrees), whether or not you can see it
  facedBy(deg) {
    const p = G.player, mo = this.mo, dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    return (dx * p.fwd.x + dz * p.fwd.z) / (d * (Math.hypot(p.fwd.x, p.fwd.z) || 1)) > Math.cos(deg / 57.3);
  }
  // somewhere near that it gets to before you could, out of your sight, and not where you're heading
  giveWay(p) {
    const mo = this.mo, f = mo.floor, g = f.grid, cands = mo.candidates(mo.level).all, E = p.eyePos(new THREE.Vector3()), v = p.vel, sp = Math.hypot(v.x, v.y) || 1;
    const D = Shy.distancesFrom(this, [mo.pos]), T = Shy.distancesFrom(this, [p.pos], true); let best = null, bs = -1e9;
    for (let n = 0, k = 0; n < 160 && k < 30; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const m = D(c[0], c[1]), t = T(c[0], c[1]); if (m > 26 || m < 2 || t < 9 || m * 0.62 + 1.2 > t) continue;
      k++; const ahead = ((c[0] - p.pos.x) * v.x + (c[1] - p.pos.z) * v.y) / (sp * (Math.hypot(c[0] - p.pos.x, c[1] - p.pos.z) || 1));
      const sc = (mo.hiddenFrom(E, c[0], f.y, c[1], [0.6, 1.4, 2.3], mo.level) ? 4 : 0) - ahead * 3 - m * 0.08 + Math.min(t, 18) * 0.1 + Math.random(); if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: mo.level, x: best[0], z: best[1] };
  }
  // a long way round from where it is, out of sight of where you are, and not near where you last saw it
  elsewhere() {
    const mo = this.mo, f = mo.floor; if (!f || this.where !== 'floor') return null;
    const E = G.player.eyePos(new THREE.Vector3()), P = G.player.pos, cands = mo.candidates(mo.level).all, D = Shy.distancesFrom(this, [mo.pos]); let best = null, bs = -1e9;
    for (let n = 0; n < 90; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue; const m = D(c[0], c[1]), dp = Math.hypot(c[0] - P.x, c[1] - P.z);
      if (m < 10 || m > 38 || dp < 9 || !this.hiddenAhead(E, c[0], f.y, c[1], [0.6, 1.4, 2.3], mo.level)) continue;
      const sc = Math.min(dp, 20) * 0.08 - m * 0.03 + Math.random(); if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: mo.level, x: best[0], z: best[1] };
  }
  coverSpot() {
    if (this.where === 'stair') return Shy.offTheStairs(this, G.player.pos);
    const mo = this.mo, f = mo.floor; if (!f || this.where !== 'floor') return null;
    const E = G.player.eyePos(new THREE.Vector3()), cands = mo.candidates(mo.level).all, P = G.player.pos;
    let best = null, bs = -1e9;
    for (let n = 0; n < 80; n++) {
      const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue;
      const dm = Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z); if (dm < 2 || dm > 14) continue;
      if (!this.hiddenAhead(E, c[0], f.y, c[1], [0.6, 1.4, 2.3], mo.level)) continue;
      // not past them
      const ax = c[0] - mo.pos.x, az = c[1] - mo.pos.z, bx = mo.pos.x - P.x, bz = mo.pos.z - P.z;
      const away = (ax * bx + az * bz) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1);
      if (away < -0.2) continue;
      const sc = -dm * 0.3 + away + Math.random() * 0.5;
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level: mo.level, x: best[0], z: best[1] };
  }
  // you're looking at it, near: it comes on anyway, low and slow like a cat, never quite stopping, smiling, its jaw
  // dropping as your stare loses its hold on it. When the jaw is all the way open the stare does nothing and it runs
  // at you. Look away and it comes on faster; out of your sight a while and it goes back to stalking
  doStare(dt) {
    const mo = this.mo, K = this.k, p = G.player, bd = mo.body;
    if (!this.pd.budget) { this.pd.budget = this.stareBudget(); this.pd.held = 0; this.pd.away = 0; K.stares = (K.stares || 0) + 1; this.note(`stared at: ${this.pd.budget.toFixed(1)} s of hold`); }
    const d = Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z);
    const looked = this.noticed && this.seeP;
    if (looked) { this.pd.held += dt * (d < 3 ? 1.6 : 1); this.pd.away = 0; } else this.pd.away += dt;
    const k = clamp(this.pd.held / this.pd.budget, 0, 1);
    bd.stareJaw = k;
    if (k >= 1) { bd.stareJaw = 1; this.setPlan('hunt', 'its jaw is all the way open: the stare no longer holds it'); return; }
    if (!this.seeP && this.pd.away > 3) { bd.stareJaw = 0; this.dodged(); this.setPlan('stalk', 'they got out of its sight'); return; }
    if (!looked && d < 4.2) { bd.stareJaw = 0; this.setPlan('hunt', 'they looked away, and it is close enough'); return; }
    // toward you: under your eyes barely moving, low; with your eyes off it, quicker
    this.pd.reT = (this.pd.reT || 0) - dt;
    if (!this.legs || this.pd.reT <= 0) { this.pd.reT = 0.6; this.go({ where: 'floor', level: mo.level, x: p.pos.x, z: zTo(p.pos) }, { speed: 1, stopAt: 0.6 }); }
    this.goOpts.speed = looked ? 0.28 + k * 0.25 : 1.25;
    bd.crouch = damp(bd.crouch, looked ? 0.55 : 0.4, 2, dt);
    bd.lookW = 1; bd.look.copy(p.eyePos(tv));
    if (this.legs) this.walk(dt);
  }
  // after you (or Clyde): straight at you while it can see you, to where you were when it can't, and the last
  // few metres in one rush
  doHunt(dt) {
    const mo = this.mo, K = this.k, p = G.player, b = K.belief;
    const bd = mo.body;
    this.encShake = this.seeP ? 0.004 : 0.0015;
    bd.jaw = damp(bd.jaw, 0.85, 2, dt);
    if (this.lunge) return this.doLunge(dt);
    if (!b) { this.setPlan('search', 'lost them'); return; }
    const prey = b.who === 'partner' && G.partner ? G.partner : p;
    const seen = prey === p ? this.seeP : this.seePa;
    const d = Math.hypot(prey.pos.x - mo.pos.x, prey.pos.z - mo.pos.z), dy = Math.abs(prey.pos.y - mo.pos.y);
    // Clyde in its way (nearer than whoever it's after, and right there): it takes him
    const pa = G.partner;
    if (prey === p && pa && pa.huntable && mo.level !== null && pa.huntable(mo.level) && G.state === 'play') {
      const dA = Math.hypot(pa.pos.x - mo.pos.x, pa.pos.z - mo.pos.z);
      if (dA < 1.4 && dA < d && Math.abs(pa.pos.y - mo.pos.y) < 1.2 && !mo.blockedTo(pa.pos)) { mo.takePartner(pa); return; }
    }
    // you're on the way down, or half way on to it: it leans out through the open gate and has you
    if (prey === p && d < 2.1 && dy < 1.25 && mo.level === ROOF && atTheGate(p.pos) && Math.abs(mo.pos.x - p.pos.x) < 0.7 && G.state === 'play' && !mo.blockedTo(p.pos)) { mo.kill(); return; }
    // in reach, nothing between: take them
    if (d < 0.95 && dy < 1.2 && G.state === 'play' && !mo.blockedTo(prey.pos)) { if (prey === p) mo.kill(); else mo.takePartner(prey); return; }
    if (seen && d < 3.2 && dy < 0.8 && this.where === 'floor' && mo.floor && mo.floor.grid.walkLine(mo.pos.x, mo.pos.z, prey.pos.x, prey.pos.z) && !mo.blockedTo(prey.pos)) {
      this.lunge = { t: 0, prey, x0: mo.pos.x, z0: mo.pos.z };
      bd.jaw = 1.1;
      if (G.audio) G.audio.play('mjaw', { pos: mo.face, vol: 1 });
      return;
    }
    // it has just seen you see it: a moment, still, looking straight at you, then it comes
    if (this.pd.stare && this.planT < this.pd.stare) {
      bd.speed = damp(bd.speed, 0, 10, dt); bd.lookW = 1; bd.look.copy(prey === p ? p.eyePos(tv) : prey.headPos(tv));
      mo.yaw = dampAngle(mo.yaw, Math.atan2(prey.pos.x - mo.pos.x, prey.pos.z - mo.pos.z), 6, dt);
      bd.jaw = damp(bd.jaw, 1.05, 4, dt);
      if (!this.pd.stared) { this.pd.stared = true; if (G.audio) G.audio.play('mjaw', { pos: mo.face, vol: 0.9 }); }
      return;
    }
    // winded, and you've got out of its sight and gone quiet: it can't keep it up blind. It stops, heaving, and listens, and
    // you have a chance to be gone
    this.pd.unseen = seen ? 0 : (this.pd.unseen || 0) + dt;
    if (K.windedT > 0 && this.pd.unseen > 1.6 && G.t - b.t > 1.0 && !(G.tune && G.tune.wind === false)) { this.setPlan('search', 'winded, and lost sight of them', { from: b.t }); return; }
    // where it's going: you, if it can see you; else where you were, a little on the way you were going
    this.pd.reT = (this.pd.reT || 0) - dt;
    if (!this.legs || this.pd.reT <= 0 || this.arrived()) {
      this.pd.reT = 0.35;
      let tgt;
      if (seen) tgt = whereabouts(prey.pos, prey.zone);
      else {
        const k = clamp(G.t - b.t, 0, 1.5);
        tgt = { where: b.where, level: b.level, x: b.x + (b.vx || 0) * k, y: b.y, z: b.z + (b.vz || 0) * k };
        const f = G.world.floors.get(b.level);
        if (f && b.where === 'floor') { const w = f.grid.nearestWalkable(tgt.x, tgt.z, 2); if (w) { tgt.x = (w[0] + 0.5) * SS; tgt.z = (w[1] + 0.5) * SS; } else { tgt.x = b.x; tgt.z = b.z; } }
        if (this.arrived() && !seen) {
          // they went into the stairwell (lost by its door, or the door was heard): after them, onto the landing,
          // where it can hear which way they went
          const byDoor = b.where === 'floor' && byStairDoor(b.x, b.z, 4.5, b.level);
          if ((byDoor || b.where === 'stair') && this.where !== 'stair' && !this.pd.toStair) { this.pd.toStair = true; tgt = { where: 'stair', level: b.where === 'stair' ? Math.round(b.y / 4) : b.level, stair: nearestStair(b.x, b.z, b.level) }; }
          else if (this.where === 'stair' && (this.pd.stairWait = (this.pd.stairWait || 0) + 0.35) < 2.5) { bd.speed = damp(bd.speed, 0, 8, dt); return; }
          else { this.setPlan('search', 'got there; they are gone', { from: b.t }); return; }
        }
      }
      if (tgt.where === 'elev' || tgt.where === 'outside') tgt = { where: 'floor', level: b.level, x: b.x, z: b.z };
      // the same place as before, more or less, and still on its way there: keep to the way it has
      const lt = this.pd.lastTgt;
      if (this.legs && !this.arrived() && lt && lt.where === tgt.where && lt.level === tgt.level && Math.hypot(lt.x - tgt.x, lt.z - tgt.z, (lt.y ?? 0) - (tgt.y ?? 0)) < 0.8) { bd.gait = 'run'; this.walk(dt); return; }
      this.pd.lastTgt = tgt;
      const fast = G.world.floors.get(tgt.level);
      if (seen) { this.pd.toStair = false; this.pd.stairWait = 0; }
      if (!this.go(tgt, { speed: fast && tgt.level === ROOF ? 4.6 : this.huntSpeed(), stopAt: 0.5 })) { this.setPlan('search', 'no way to where they went', { from: b.t }); return; }
    }
    bd.gait = 'run';
    this.winding(dt);
    if (this.goOpts) this.goOpts.speed = this.huntSpeed();
    this.walk(dt);
  }
  // HUNT_SPEED while it has the wind for it; then a few seconds of a heavy, labouring lope (you hear it), and it
  // comes on again. It never stops, so the gap you make is what you get.
  huntSpeed() { return this.k.windedT > 0 ? WINDED_SPEED : (G.tune && G.tune.huntSpeed) || HUNT_SPEED; }
  winding(dt) {
    const K = this.k, bd = this.mo.body;
    if (K.windedT > 0) {
      K.windedT -= dt; K.wind = Math.min(1, K.wind + dt / 6);
      if ((this.pantT = (this.pantT || 0) - dt) <= 0) { this.pantT = 1.3; if (G.audio) G.audio.play('mbreath', { pos: this.mo.face, v: 1.4 }); }
      if (K.windedT <= 0) { K.windedT = 0; this.note('got its wind back'); }
      return;
    }
    if (bd.speed > 3.5) K.wind -= dt / (G.tune && G.tune.wind === false ? 1e9 : CHARGE_SECS);
    if (K.wind <= 0) { K.wind = 0; K.windedT = WINDED_SECS; this.pantT = 0; this.note('winded'); }
  }
  doLunge(dt) {
    const mo = this.mo, L = this.lunge, bd = mo.body, prey = L.prey, p = G.player;
    L.t += dt;
    this.encShake = 0.014;
    bd.gait = 'run';
    if (L.t < 0.14) { bd.speed = 0; mo.yaw = dampAngle(mo.yaw, Math.atan2(prey.pos.x - mo.pos.x, prey.pos.z - mo.pos.z), 14, dt); bd.lookW = 1; bd.look.copy(prey === p ? p.eyePos(tv) : prey.headPos(tv)); return; }
    const dx = prey.pos.x - mo.pos.x, dz = prey.pos.z - mo.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.9 && Math.abs(prey.pos.y - mo.pos.y) < 1.2 && G.state === 'play' && !mo.blockedTo(prey.pos)) { this.lunge = null; if (prey === p) mo.kill(); else mo.takePartner(prey); return; }
    // a door shut (or swinging shut) in the way of the rush: the rush is spent against it
    if (mo.blockedTo(prey.pos) && d < 1.6) { this.lunge = null; this.pd.reT = 0; this.legs = null; return; }
    if (L.t > 0.62) { this.lunge = null; this.pd.reT = 0; this.legs = null; return; }
    const sp = 8.5, st = Math.min(d, sp * dt), x0 = mo.pos.x, z0 = mo.pos.z;
    mo.move(dx / (d || 1) * st, dz / (d || 1) * st);
    mo.yaw = dampAngle(mo.yaw, Math.atan2(dx, dz), 12, dt);
    bd.speed = sp;
    mo.footsteps(dt, 1);
    // stopped dead against something: the rush is spent
    if (Math.hypot(mo.pos.x - x0, mo.pos.z - z0) < st * 0.3) { this.lunge = null; this.pd.reT = 0; this.legs = null; }
  }
  // it took someone: it stays with that a while, then goes off. It doesn't know where you'll be next
  doFed(dt) {
    const mo = this.mo;
    if (this.planT < 3) { mo.body.speed = damp(mo.body.speed, 0, 6, dt); mo.body.jaw = damp(mo.body.jaw, 0.4, 0.8, dt); return; }
    if (!this.legs) {
      const away = this.pd.at && this.awayFrom(this.pd.at, this.pd.alsoAway);
      if (!away || !this.go(away, { speed: 1.9 })) { this.legs = []; }
    }
    if (this.legs.length && !this.arrived()) this.walk(dt);
    else mo.body.speed = damp(mo.body.speed, 0, 6, dt);
    // (walk drops the way it had when there turns out to be none)
    if (G.t >= this.fedUntil && (!this.legs || this.arrived() || !this.legs.length)) this.setPlan('roam', 'done there');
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

  // ================= what happened =================
  // the body hands back after a glimpse, a creep, a stare. It doesn't vanish: it decides again from where it is
  resume(why) {
    const mo = this.mo;
    mo.body.headGoal = null; mo.body.crouch = 0; for (const a of mo.body.arms) a.mode = 'hang';
    this.plan = 'resume'; this.legs = null;
    this.setPlan(this.seeP && this.noticed && !this.due ? 'retreat' : 'stalk', why, { force: true });
  }
  // the body went straight to a hunt (it stepped out at you)
  huntNow(why) { this.setPlan('hunt', why, { force: true }); }
  // you were found somewhere out of sight: that's a hiding place
  foundAt(level, x, z) {
    const K = this.k;
    const h = K.hides.find((q) => q.level === level && Math.hypot(q.x - x, q.z - z) < 2.5);
    if (h) { h.n++; h.t = G.t; } else K.hides.push({ level, x, z, n: 1, t: G.t });
    if (K.hides.length > 24) K.hides.shift();
  }
  onKill(who) {
    const mo = this.mo, K = this.k, p = G.player;
    const at = { level: mo.level, x: mo.pos.x, z: mo.pos.z };
    if (who === 'player') { K.kills.push(at); this.rest(330, 450); } else this.rest(110, 170);
    this.lastAt = at;
  }
  // you came back (at your checkpoint). It knows nothing of that: it was busy where it took you
  afterRespawn(ck) {
    const K = this.k;
    K.belief = null;
    this.fedUntil = G.t + 24; K.fedT = G.t; K.lead = null;
    if (this.k.work && G.t - this.k.work.heardAt < 90) { this.k.work.had = true; this.leaveFloor(rand(100, 150)); } // (it doesn't sit up there waiting for them to come back)
    this.setPlan('fed', 'it has had you', { force: true, at: this.lastAt || { x: this.mo.pos.x, z: this.mo.pos.z }, alsoAway: ck ? { level: ck.L, x: ck.x, z: ck.z } : null });
  }
  // the director's story beats
  told(b, plan, why) {
    this.believe({ who: 'player', vx: 0, vz: 0, kind: 'seen', ...b });
    this.setPlan(plan, why, { force: true, from: G.t });
  }
}
