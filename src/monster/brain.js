// The thing's mind, and there isn't much to it: it walks the building, it goes to what it hears, and when it sees you it
// comes. It knows only what it has seen or heard itself. How it gets about is nav.js; what its body does is hulk.js.
//
//   patrol       from place to place, floor to floor, stopping to listen
//   investigate  to about where a sound was; a look round
//   hunt         it has seen you: it rears up (mode 'spot'), then runs you down (mode 'chase'). It doesn't stop while it
//                can see you, and goes to where it last could when it can't
//   search       round there, the places near it, for 15 to 25 seconds
//   fed          it has just had someone: off away from there
import { BOTTOM_FLOOR, TOP, ROOF, ROOF_Y, EXEC } from '../world/tower.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { emit, on } from '../game/events.js';
import { HIDING, hidden } from '../game/hiding.js';
import { STAIR as S, STAIRS, nearestStair } from '../world/mapdraw.js';
import { clamp, damp, lerp, dampAngle } from '../util.js';
import { Nav, SS, LANDING, stairSolid, placeOf, whereabouts, atTheGate, inSafe, denWay, inStairXZ, byStairDoor, GATE_Z, SEES_THROUGH_DOOR_GLASS } from './nav.js';
export { stairSolid, placeOf, whereabouts, atTheGate, inSafe, SEES_THROUGH_DOOR_GLASS };

const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (l) => l[(Math.random() * l.length) | 0];
// metres a second. You sprint at 6.0 for 7.5 seconds and walk at 1.95 (player.js)
export const SPEED = { patrol: 1.45, cross: 1.9, investigate: 2.1, rush: 3.7, search: 1.8, chase: 6.5 };
// how long it stands there, reared up and screaming, before it comes, the first time it sees you: next to nothing with you right
// in front of it (the scream goes on as it comes), your head start from further off. And the times after, in the same go
const ROAR = [0.2, 1.52], NEAR = 2.5, FAR = 6.5, BARK = 0.4;
const SCREAM = 1.45;               // how long the scream itself lasts
const KEEPS = 0.65;                // seconds it still knows which way you went, once you're round a corner

export class Brain extends Nav {
  constructor(mo) {
    super(mo);
    this.plan = 'dormant'; this.why = ''; this.planT = 0; this.decideT = 0; this.senseT = 0; this.pd = {};
    this.lastNoiseT = 0;
    // what it knows
    this.k = {
      belief: null,              // the latest on where you (or Clyde) are: {who, where, level, x, y, z, t, kind, vx, vz}
      floorSeen: new Map(),      // level -> when it last had any sign of anyone there
      doors: new Map(),          // door -> open as it last saw it
      opened: new Set(),         // doors it opened itself (not a sign of anyone)
      openedT: new Map(),        // ... and when (their closing a little later is its own doing too)
      patrol: new Map(),         // level -> Map(cell -> when it last walked there)
      kills: [],
      dull: [],                  // sounds it went to and found nothing behind: the same again there is ignored a while
      saw: null,                 // the hiding place it saw you get into {id, t}
      sawHim: null,              // and Clyde, the same
      spotN: {},                 // hiding places it has heard someone get into: id -> when
      contactT: null,            // when it last had anything to do with you
      reliefT: 0,                // until when it keeps off the floor you're on (it has just been after you)
    };
    this.seen = 0; this.seenPa = 0;       // how far along it is to making you out, 0 to 1 (and Clyde)
    this.vis = false; this.seeP = false; this.seePa = false; this.lastSee = -99;
    this.enc = false;                     // it's after you: from when it sees you until it gives up
    this.log = [];
    on('hide:enter', ({ spot }) => this.wentIn(spot));
    on('clyde:hide', ({ spot }) => this.himIn(spot));
  }
  info() {
    const b = this.k.belief;
    return { plan: this.plan, why: this.why, where: this.where, level: this.mo.level, belief: b && { who: b.who, kind: b.kind, where: b.where, level: b.level, age: +(G.t - b.t).toFixed(1) },
      seeP: this.seeP, seen: +this.seen.toFixed(2), seePa: this.seePa, enc: this.enc, saw: this.k.saw && this.k.saw.id, legs: this.legs ? this.legs.length - this.li : 0 };
  }
  note(s) { this.log.push(`${G.t.toFixed(1)} ${s}`); if (this.log.length > 200) this.log.shift(); }
  setPlan(p, why, data = {}) {
    if (this.plan === p && !data.force) { this.why = why; return false; }
    this.note(`${this.plan} -> ${p}: ${why}`);
    const mo = this.mo;
    this.plan = p; this.why = why; this.planT = 0; this.pd = data; this.legs = null; this.lunge = null;
    mo.state = p; mo.t = 0; mo.enc = { kind: p };
    const b = mo.body; b.headGoal = null; b.sniff = 0; for (const a of b.arms) { a.mode = 'hang'; a.elbow = null; }
    this.setMode(p === 'hunt' ? (data.phase === 'spot' ? 'spot' : 'chase') : p === 'dormant' || p === 'goto' ? 'patrol' : p, why);
    return true;
  }
  setMode(m, why = '') {
    const mo = this.mo, from = mo.mode || 'patrol'; if (m === from) return;
    mo.mode = m; mo.modeT0 = G.t; emit('mon:mode', { from, to: m, why });
  }
  at(o = {}) { const p = this.mo.pos; return { x: p.x, y: p.y, z: p.z, level: this.mo.level ?? Math.round(p.y / 4), ...o }; }

  // ================= senses =================
  // how clearly it can see someone, or 0: how long it would take it to be sure of them (seconds)
  sight(pos, zone, { light = false, crouch = false, fast = false } = {}) {
    const mo = this.mo, me = this.myPlace(), them = placeOf(pos, zone);
    if (them.where === 'outside') return 0;
    if (them.where === 'elev') return 0; // (its doors shut, or on its way)
    const h = this.headPos(tv), c = tv2.set(pos.x, pos.y + (crouch ? 0.7 : 1.2), pos.z), d = h.distanceTo(c);
    // how far off it makes you out: with a torch in your hand, by the light where you are, or only as a shape in the dark. Standing in
    // plain view down a hall, it does, whatever the light: that takes it longer, that's all. Down low in the dark it has to be nearer
    const lit = light || mo.lit(c) > 0; let range = light ? 40 : lit ? 32 : 25;
    if (crouch) range *= light ? 0.6 : lit ? 0.5 : 0.36;
    if (fast) range += 4;
    if (this.plan === 'hunt') range = Math.max(range, light ? 40 : lit ? 32 : 25) - (crouch ? 8 : 0); // (it has you: it keeps you further than it would have picked you out)
    if (d > range) return 0;
    // 70 degrees either side of where its head is turned; nothing behind it
    const f = this.facing(), dx = c.x - h.x, dz = c.z - h.z, dl = Math.hypot(dx, dz) || 1, cos = (Math.sin(f) * dx + Math.cos(f) * dz) / dl;
    if (cos < 0.34 && d > (this.plan === 'hunt' ? 3 : 0.9)) return 0;
    if (!this.lineClear(h, me, c, them)) { c.y = pos.y + (crouch ? 1.0 : 1.62); if (!this.lineClear(h, me, c, them)) return 0; } // (the head and shoulders over a low partition)
    const k = clamp((d - 3) / 27, 0, 1), base = lerp(0.3, light ? 1.5 : 2.1, Math.pow(k, 0.8)) * (lit ? 1 : 1.25) * (fast ? 0.6 : 1); // (near a second at mid distance; the far end of a hall takes it a good look)
    if (d < 3.2 && cos > 0.5) crouch = false; // (down low is no help right under its nose)
    return (d < 3.2 && cos > 0.5 ? 0.3 : base) * (crouch ? (lit ? 1.5 : 1.9) : 1) * (cos < 0.7 ? 1.7 : 1) * (['search', 'investigate', 'hunt'].includes(this.plan) ? 0.5 : 1);
  }
  perceive(dt) {
    const mo = this.mo, p = G.player, K = this.k;
    this.senseT -= dt;
    if (this.senseT <= 0) {
      const st = 0.1; this.senseT = st;
      const fl = G.flashlight, play = G.state === 'play', out = hidden() || inSafe(p);
      const T = play && !out ? this.sight(p.pos, p.zone, { light: fl.on && fl.level > 0.5, crouch: p.crouching, fast: p.speed > 3 }) : 0;
      this.vis = T > 0;
      // it takes it a moment to be sure what it's looking at: next to nothing up close, a second or two at the far end of a hall
      this.seen = clamp(this.seen + (T > 0 ? st / T : -st / 1.6), 0, 1);
      this.seeP = this.vis && (this.seen >= 1 || this.plan === 'hunt');
      if (this.seeP) { this.lastSee = G.t; this.believe({ who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: p.vel.x, vz: p.vel.y }); if (HIDING.state === 'entering' && HIDING.inside) this.sawIn(HIDING.inside); }
      const pa = G.partner, can = play && pa && pa.active !== false && pa.huntable && mo.level !== null && pa.huntable(mo.level);
      const Ta = can ? this.sight(pa.pos, pa.zone, { light: pa.lightOn, crouch: pa.crouching }) : 0;
      this.seenPa = clamp(this.seenPa + (Ta > 0 ? st / (Ta * 1.6) : -st / 1.6), 0, 1); this.seePa = Ta > 0 && this.seenPa >= 1;
      if (this.seePa) { this.lastSeePa = G.t; if (pa.nook && pa.nook.st === 'in going') this.himIn(pa.nook.s); }
      if (this.seePa && !this.seeP && !(this.plan === 'hunt' && this.prey() === p)) this.believe({ who: 'partner', where: 'floor', level: mo.level, x: pa.pos.x, y: pa.pos.y, z: pa.pos.z, kind: 'seen', vx: pa.vel ? pa.vel.x : 0, vz: pa.vel ? pa.vel.y : 0 });
      this.traces();
    }
    // round a corner a moment ago: it saw which way you went
    if (this.plan === 'hunt' && !this.vis && G.t - this.lastSee < KEEPS && K.belief && K.belief.kind === 'seen' && K.belief.who === 'player' && !hidden() && !inSafe(p)) { const w = whereabouts(p.pos, p.zone); if (w.where === 'floor' || w.where === 'stair') Object.assign(K.belief, w, { vx: p.vel.x, vz: p.vel.y }); }
    for (const n of G.noises) {
      if (n.t <= this.lastNoiseT || n.src === 'monster' || this.ownDoor(n)) continue;
      if (G.t < this.k.reliefT && this.fromSafe(n)) continue; // (it has been at that way in and it can't get through it: you moving about in there doesn't fetch it back)
      // (just after it has given up on you it's off, and has to be told twice)
      if (this.hears(G.t < (this.k.deafT ?? -1) && n.r < 14 ? { ...n, r: n.r * 0.45 } : n)) this.heard(n);
    }
    if (G.noises.length) this.lastNoiseT = Math.max(this.lastNoiseT, G.noises[G.noises.length - 1].t);
  }
  // a door it went through, swinging shut behind it a little later
  ownDoor(n) {
    if (n.kind !== 'door') return false;
    for (const [d, t] of this.k.openedT) if (G.t - t < 25 && Math.hypot(d.mid.x - n.x, d.mid.z - n.z) < 1.5 && Math.abs((d.y ?? n.y) - n.y) < 1.5) return true;
    return false;
  }
  // did that carry to where it is
  hears(n) {
    const mo = this.mo, me = this.myPlace(), nst = nearestStair(n.x, n.z), nStair = inStairXZ(n.x, n.z) && n.kind !== 'door', nearDoor = nst.toDoor(n.x, n.z) < 5, dy = Math.abs(n.y - mo.pos.y);
    if (me.where === 'shaft') return n.kind === 'elevator' || (Math.hypot(n.x - LANDING[0], n.z - LANDING[1]) < 6 && dy < 3 && n.r > 4);
    if (me.where === 'floor') {
      if (nStair) {
        if (nearDoor && n.level === mo.level && Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z) < n.r) return true;
        // with its door open, the stairwell carries sound out onto this floor: the way it goes, through the doorway
        const sd = nst.door(mo.level), M = nst.mouth; if (!sd || sd.openAmt < 0.3) return false;
        return Math.hypot(n.x - M[0], n.z - M[1], n.y - mo.pos.y) + Math.hypot(mo.pos.x - M[0], mo.pos.z - M[1]) < n.r * 1.2;
      }
      // the lift: the car arriving rings up and down the shaft, heard from near its landing
      if (n.kind === 'elevator') return Math.hypot(LANDING[0] - mo.pos.x, LANDING[1] - mo.pos.z) < (n.level === mo.level ? 16 : 9) && Math.abs(n.level - mo.level) <= 4;
      const d = Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z);
      if (n.level === mo.level) {
        if (d >= n.r) return false; if (d < n.r * 0.65 || !mo.floor) return true;
        const f = mo.floor; return !f.grid.losBlocked(mo.pos.x, 1.5, mo.pos.z, n.x, Math.max(0.5, n.y - f.y + 0.5), n.z); // (walls and shut doors take about a third off it)
      }
      // something loud through the slab, from the floor just above or below
      return n.r >= 10 && Math.abs(n.level - mo.level) === 1 && d < n.r * 0.35;
    }
    // the stairwell carries sound up and down (its own; the other one is a building away)
    const st = me.stair; if (nStair && nst !== st) return false;
    if (nStair || (nearDoor && nst === st)) return dy < 11 && Math.hypot(n.x - mo.pos.x, n.z - mo.pos.z, dy * 0.6) < n.r * 1.6;
    // from a landing, the floor behind its door (muffled unless the door's open)
    const L = Math.round(mo.pos.y / 4);
    if (n.level === L && Math.abs(mo.pos.y - L * 4) < 1 && st.Z(mo.pos.z) > S.land - 0.3) { const d = st.door(L), k = d && d.openAmt > 0.3 ? 1 : 0.55; return Math.hypot(n.x - st.mouth[0], n.z - st.mouth[1]) < n.r * k; }
    return false;
  }
  heard(n) {
    const K = this.k, partner = n.src === 'partner', nStair = inStairXZ(n.x, n.z) && n.kind !== 'door', b = K.belief, d = Math.hypot(n.x - this.mo.pos.x, n.z - this.mo.pos.z);
    if (partner && n.kind === 'hide' && this.plan === 'hunt' && this.mo.prey === 'clyde' && G.partner.nook && G.partner.nook.s.door && n.r > 8 && G.t - (this.lastSeePa ?? -99) < 3) return this.himIn(G.partner.nook.s, true); // (the same with him)
    if (this.plan === 'hunt' && (this.vis || partner || this.k.saw)) return;
    // right behind you, and that was a door banged shut on somebody: it knows which (in slowly, or under something with no door, there's nothing much to hear)
    if (n.kind === 'hide' && this.plan === 'hunt' && HIDING.inside && HIDING.inside.door && n.r > 8 && G.t - this.lastSee < 3) return this.sawIn(HIDING.inside);
    if (K.dull.some((q) => q.kind === n.kind && q.level === n.level && Math.hypot(q.x - n.x, q.z - n.z) < 3.5 && G.t - q.t < 90)) return;
    if (b && b.kind === 'seen' && G.t - b.t < 0.5) return;        // a fresh sighting outweighs a sound
    if (b && b.kind === 'heard' && G.t - b.t < 2 && n.r < (b.loud || 0) * 0.5) return; // and a loud one a faint one
    // roughly where: worse from further off
    const err = clamp(d * 0.14, 0.4, 3), x = n.x + rand(-err, err), z = n.z + rand(-err, err), prev = b && b.kind === 'heard' && b.level === n.level && G.t - b.t < 3 ? b : null, dt = prev ? Math.max(0.3, G.t - prev.t) : 1;
    if (this.debugHear) this.note(`heard ${n.kind} r ${n.r} on ${n.level} at ${d.toFixed(1)} m`);
    if (this.plan !== 'hunt' && (!prev || G.t - (this.hearT ?? -99) > 6)) { this.hearT = G.t; emit('mon:hear', this.at({ kind: n.kind, loud: n.r, tx: x, tz: z })); }
    this.believe({ who: partner ? 'partner' : 'player', where: nStair ? 'stair' : 'floor', level: n.level, x, y: nStair ? n.y : n.level * 4, z, kind: 'heard', loud: n.r, sound: n.kind, sx: n.x, sz: n.z, vx: prev ? clamp((n.x - prev.sx) / dt, -4, 4) : 0, vz: prev ? clamp((n.z - prev.sz) / dt, -4, 4) : 0 });
  }
  // went to a sound and nothing was there
  nothingThere(b) { const D = this.k.dull; if (b && b.kind === 'heard') { D.push({ kind: b.sound, level: b.level, x: b.sx ?? b.x, z: b.sz ?? b.z, t: G.t }); if (D.length > 20) D.shift(); } }
  believe(b) { b.t = G.t; const K = this.k; K.belief = b; if (b.where === 'floor') K.floorSeen.set(b.level, G.t); }
  // signs: a door it last saw shut that someone has opened since
  traces() {
    const mo = this.mo, K = this.k; if (this.where !== 'floor' || mo.level === null || this.plan === 'hunt') return;
    this.traceT = (this.traceT || 0) - 0.1; if (this.traceT > 0) return; this.traceT = 0.5;
    const f = mo.floor; if (!f) return; const h = this.headPos(tv);
    for (const d of mo.doors()) {
      if (Math.hypot(d.mid.x - mo.pos.x, d.mid.z - mo.pos.z) > 10 || f.grid.losBlocked(h.x, h.y - f.y, h.z, d.mid.x, 1.2, d.mid.z, { ignoreDyn: true })) continue;
      const was = K.doors.get(d), open = d.isOpen;
      if (was === false && open && !K.opened.has(d) && (!K.belief || G.t - K.belief.t > 6)) { this.note(`door found open on ${mo.level}`); this.believe({ who: 'player', where: 'floor', level: mo.level, x: d.mid.x, y: f.y, z: d.mid.z, kind: 'trace', vx: 0, vz: 0 }); }
      K.doors.set(d, open); if (!open) K.opened.delete(d);
    }
  }
  // you're getting into a hiding place. If it can see you doing it (or could a moment ago), it knows which one
  wentIn(spot) {
    const mo = this.mo, K = this.k; if (!mo.active || !spot) return;
    if (this.vis && (this.seen > 0.5 || this.plan === 'hunt') || (this.enc && G.t - this.lastSee < KEEPS)) return this.sawIn(spot);
    // the same one again and again, right by it: that isn't hiding
    if (mo.level === spot.level && Math.hypot(spot.front.x - mo.pos.x, spot.front.z - mo.pos.z) < 7 && G.t - (K.spotN[spot.id] ?? -99) < 20 && ['search', 'investigate', 'hunt'].includes(this.plan)) return this.sawIn(spot);
    K.spotN[spot.id] = G.t;
  }
  sawIn(spot) {
    if (this.k.saw && this.k.saw.id === spot.id) { this.k.saw.t = G.t; return; }
    this.k.saw = { id: spot.id, t: G.t }; this.note('saw them get in: ' + spot.id);
    if (this.plan !== 'hunt') this.hunt('player', 'it saw where they hid'); else { this.legs = null; this.pd.reT = 0; }
  }
  // Clyde getting into one: what goes for you goes for him
  himIn(spot, heard = false) {
    const mo = this.mo, K = this.k; if (!mo.active || !spot || K.sawHim && K.sawHim.id === spot.id) return;
    if (!heard && !this.seePa && !(this.plan === 'hunt' && mo.prey === 'clyde' && G.t - (this.lastSeePa ?? -99) < KEEPS)) return;
    if (G.t < (K.tookT ?? -999) + 60 || this.plan === 'hunt' && mo.prey !== 'clyde') return; // (it has just had him, or it's after you)
    K.sawHim = { id: spot.id, t: G.t }; this.note('saw Clyde get in: ' + spot.id);
    if (this.plan !== 'hunt') this.hunt('clyde', 'it saw where Clyde hid'); else { this.legs = null; this.pd.reT = 0; }
  }
  himSpot() { const q = this.k.sawHim, n = G.partner && G.partner.nook; return q && n && n.s.id === q.id && n.st !== 'out going' ? n.s : null; }
  sawSpot() { const s = this.k.saw; return s ? HIDING.spots.find((q) => q.id === s.id) || null : null; }

  // ================= deciding =================
  decide() {
    const mo = this.mo, K = this.k, p = G.player, b = K.belief;
    if (this.plan === 'hunt' || this.plan === 'goto') return;
    // it has just had someone: it's off away from there, unless they come right by it
    if (this.plan === 'fed' && G.t < this.fedUntil && !(this.seeP && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 6)) return;
    if (this.seeP) return this.hunt('player', 'it sees you');
    // Clyde: if he's near enough to be worth it, and not over and over
    if (this.seePa && G.t > (K.himT ?? 0) && G.partner && Math.hypot(G.partner.pos.x - mo.pos.x, G.partner.pos.z - mo.pos.z) < 13) { K.himT = G.t + rand(70, 120); if (Math.random() < 0.6) return this.hunt('clyde', 'it sees Clyde'); }
    if (!b || this.plan === 'dormant' || b.t <= (this.pd.from ?? -1) + 0.25 || G.t - b.t > 6) return;
    if (b.kind === 'seen') return; // (only what it's already on to)
    if (this.plan === 'search') return this.again(b);
    if (this.plan === 'investigate' && (this.pd.look || 0) <= 0 && b.level === (this.pd.b || b).level && Math.hypot(b.x - this.pd.b.x, b.z - this.pd.b.z) < 2) { this.pd.b = b; this.pd.from = b.t; return; }
    this.setPlan('investigate', b.kind === 'trace' ? 'a door that was shut is open' : 'it heard ' + b.sound, { force: true, from: b.t, b, rush: (b.loud || 0) >= 14 });
  }
  hunt(who, why) {
    const first = !this.enc, mo = this.mo, K = this.k;
    if (first) { this.enc = true; mo.encounter = (mo.encounter || 0) + 1; if (G.director) G.director.onHunt(); }
    mo.prey = who; K.contactT = G.t; K.met = true;
    // (it hears you well enough to turn on you, or bumps into you: no less sudden)
    const P = who === 'player' ? G.player : G.partner, d = Math.hypot(P.pos.x - mo.pos.x, P.pos.z - mo.pos.z);
    this.setPlan('hunt', why, { force: true, phase: 'spot', dur: first ? lerp(ROAR[0], ROAR[1], clamp((d - NEAR) / (FAR - NEAR), 0, 1)) : lerp(0.12, BARK, clamp((d - NEAR) / 3, 0, 1)), first });
    emit('mon:spot', this.at({ who, first, d }));
  }
  huntNow(why) { this.enc = this.enc || false; this.hunt(this.k.belief && this.k.belief.who === 'partner' ? 'clyde' : 'player', why); }
  prey() { return this.mo.prey === 'clyde' && G.partner ? G.partner : G.player; }
  // it has given up on you
  // the more often it has had you, the longer it's gone for after (someone who's stuck needs the time, not another scare)
  ease() { return 1 + 0.18 * Math.min(5, G.deaths || 0); }
  giveUp(why) {
    const K = this.k, mo = this.mo, was = this.enc; this.enc = false; mo.prey = null; K.saw = null; K.sawHim = null; K.belief = null; K.contactT = G.t; this.seen = 0;
    if (was) { K.reliefT = G.t + rand(170, 240) * this.ease(); K.deafT = G.t + 75; emit('mon:giveup', this.at()); }
    this.setPlan('patrol', why, { force: true, leave: was });
  }
  // where its attention is, for its head
  attention(out) {
    const mo = this.mo, p = G.player, b = this.k.belief, pd = this.pd;
    if (this.plan === 'hunt' && pd.den && pd.lookAt) return out.copy(pd.lookAt);
    if (this.plan === 'hunt') { const P = this.prey(), s = this.sawSpot(); if (s && mo.prey === 'player') return out.set(s.at.x, (s.at.y ?? mo.pos.y) + 1.2, s.at.z); if (this.vis || G.t - this.lastSee < KEEPS || (P !== p && this.seePa)) return P === p ? p.eyePos(out) : P.headPos(out); return b ? out.set(b.x, (b.y ?? mo.pos.y) + 1.4, b.z) : null; }
    if (this.seen > 0.25 && this.vis) return p.eyePos(out);          // (something there: it's looking to see what)
    if (pd.lookAt) return out.copy(pd.lookAt);
    if (b && G.t - b.t < 3 && b.kind !== 'trace') return out.set(b.x, (b.y ?? mo.pos.y) + 1.3, b.z);
    return null;
  }

  // ================= per frame =================
  update(dt) {
    const mo = this.mo; this.planT += dt; this.perceive(dt);
    if (mo.state === 'kill' || mo.state === 'take' || mo.state === 'carry') return false; // (its whole body's at something: monster.js)
    // stood in the open gate at the roof's edge, where it leaned out for you: back in from there first
    if (this.where === 'floor' && mo.level === ROOF && mo.pos.z < 1 && this.plan !== 'hunt') { this.legs = null; this.straight(dt, { x: mo.pos.x, y: ROOF_Y, z: GATE_Z }, 1.2, () => {}); return true; }
    if (this.offFloor(dt)) return true;
    this.decideT -= dt; if (this.decideT <= 0) { this.decideT = 0.1; this.decide(); }
    this.encShake = 0;
    // (down at a low opening, and something else to do: its head out of there and up on its feet first)
    { const bd = mo.body; if (bd.den && !(this.plan === 'hunt' && this.pd.den)) { this.outOfThere(); } if (!bd.den && bd.k.den > 0.15) { this.stand(dt, 14); return true; } }
    switch (this.plan) {
      case 'dormant': this.doDormant(dt); break;
      case 'patrol': this.doPatrol(dt); break;
      case 'investigate': this.doInvestigate(dt); break;
      case 'hunt': this.doHunt(dt); break;
      case 'search': this.doSearch(dt); break;
      case 'fed': this.doFed(dt); break;
      case 'goto': this.walk(dt); break;
    }
    G.player.encShake = this.encShake;
    return true;
  }
  // wedged somewhere nobody can walk (up against a thing it has just torn open, a door leaf behind it): out to the nearest floor
  // there is, before anything else, or no way it works out would ever start
  offFloor(dt) {
    const mo = this.mo, f = this.where === 'floor' && mo.floor; if (!f || this.lunge || this.rip || mo.body.den) { this.offT = 0; return false; }
    if (f.grid.nearestWalkable(mo.pos.x, mo.pos.z, 0.3) || G.world.elev && G.world.elev.playerInside(mo.pos)) { this.offT = 0; return false; }
    if ((this.offT = (this.offT || 0) + dt) < 0.6) return false;
    const w = f.grid.nearestWalkable(mo.pos.x, mo.pos.z, 3); if (!w) return false;
    if (this.offT - dt < 0.6) this.note(`off the floor at ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} on ${mo.level}`);
    const x = (w[0] + 0.5) * SS, z = (w[1] + 0.5) * SS, d = Math.hypot(x - mo.pos.x, z - mo.pos.z) || 1, k = Math.min(1, 1.2 * dt / d); mo.pos.x += (x - mo.pos.x) * k; mo.pos.z += (z - mo.pos.z) * k; mo.body.speed = 1.2; this.legs = null; return true;
  }
  stand(dt, k = 8) { const b = this.mo.body; b.speed = damp(b.speed, 0, k, dt); if (b.speed < 0.05) b.speed = 0; }
  // stood still, its head going slowly from one side to the other
  lookAround(dt, rate = 1) {
    const mo = this.mo, v = this._la || (this._la = new THREE.Vector3()); this.lookPh = (this.lookPh || 0) + dt * 1.1 * rate;
    const a = mo.yaw + Math.sin(this.lookPh) * 1.1; v.set(mo.pos.x + Math.sin(a) * 4, mo.pos.y + 1.4, mo.pos.z + Math.cos(a) * 4); this.pd.lookAt = v;
  }
  sniff(spot = null) { emit('mon:sniff', this.at({ spot })); }

  // ================= patrol =================
  doDormant(dt) {
    // up where it starts until someone has been in the building a while
    const D = G.director; if (D && D.insideT > (G.tune && G.tune.wakeAt !== undefined ? G.tune.wakeAt : 60)) { this.k.contactT = G.t - 140; this.setPlan('patrol', 'someone is in the building'); return; }
    this.doPatrol(dt, [EXEC]);
  }
  // It isn't told where you are. But the longer it has been without any sign of anyone, the more its rounds take in the floor
  // you're on, and roughly your part of it: 0 for the first minute, all of it after about three
  get pull() {
    const K = this.k, D = G.director, p = G.player; if (K.contactT === null) K.contactT = G.t;
    if (!p.zone || p.zone.kind === 'outside' || inSafe(p) || G.t < K.reliefT) return 0;
    const quiet = D && D.insideT < 150 && !G.flag('power') ? 0.4 : 1, T = G.tune && G.tune.pull !== undefined ? G.tune.pull : 1;
    return clamp((G.t - K.contactT - 190) / 180, 0, 1) * quiet * T;
  }
  yourFloor() { const p = G.player, z = p.zone; return z ? (z.kind === 'floor' || z.kind === 'plenum' ? z.level : Math.round(p.pos.y / 4)) : null; }
  floors() { return [...G.world.floors.keys()].filter((L) => L >= BOTTOM_FLOOR && (L <= TOP || (L === ROOF && this.k.roofOpen))); }
  pickFloor(levels, here) {
    const K = this.k, yours = this.yourFloor(), pull = this.pull; let best = here, bs = -1e9;
    for (const L of levels) {
      const s = K.floorSeen.get(L), last = K.floorDone && K.floorDone.get(L);
      let sc = rand(0, 1.6) - Math.abs(L - here) * 0.25 + (L === here ? 0.4 : 0) - (last !== undefined ? 1.8 * Math.exp(-(G.t - last) / 150) : 0) + (s !== undefined ? 0.9 * Math.exp(-(G.t - s) / 160) : 0);
      if (L === yours) sc += pull * 4 - 1.4 - (G.t < K.reliefT ? 4 : 0); // (left to itself, a little less often where you are)
      if (L === ROOF && L !== yours) sc -= 3;
      if (L !== here) sc += 2.3 * (1 - Math.exp(-(last === undefined ? 999 : G.t - last) / 350)); // (where it hasn't been in a while)
      if (L === yours && !K.met && G.director && G.director.insideT > 90) sc += 3; // (the first time, it comes to find out)
      if (sc > bs) { bs = sc; best = L; }
    }
    return best;
  }
  patrolDest(only) {
    const mo = this.mo, K = this.k, me = this.myPlace(), p = G.player, levels = only || this.floors(), yours = this.yourFloor();
    let level = me.level, pull = this.pull;
    if (!levels.includes(level) || (this.pd.n || 0) >= (this.pd.stay ?? (this.pd.stay = 3 + Math.floor(rand(0, 4)))) || this.pd.leave || (!this.k.met && level !== yours && G.director && G.director.insideT > 90) || (level !== yours && pull > 0.8 && Math.random() < 0.5)) {
      (K.floorDone || (K.floorDone = new Map())).set(level, G.t);
      const L = this.pickFloor(levels.length > 1 ? levels.filter((q) => q !== level || !this.pd.leave) : levels, level); this.pd.leave = false; this.pd.stay = undefined;
      this.pd.n = 0; level = L;
    }
    const C = mo.candidates(level), cands = C.all.length > 30 ? C.all : C.wall, pm = K.patrol.get(level), safe = G.world.floors.get(level).safe;
    const bl = level === yours && pull > 0 ? { x: p.pos.x + rand(-9, 9), z: p.pos.z + rand(-9, 9) } : null;
    let best = null, bs = -1e9;
    for (let n = 0; n < 50; n++) {
      const c = pickOne(cands); if (!c) continue;
      const last = pm && pm.get(Math.floor(c[0] / 4) * 100 + Math.floor(c[1] / 4)), stale = last === undefined ? 1 : clamp((G.t - last) / 160, 0, 1), d = level === mo.level ? Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z) : 15;
      let sc = stale * 2.2 - Math.abs(d - 17) * 0.07 + rand(0, 1.2);
      if (bl) sc += pull * 2.4 * (1 - Math.min(1, Math.hypot(c[0] - bl.x, c[1] - bl.z) / 20));
      if (safe) { const q = Math.hypot(c[0] - (safe[0] + safe[2]) / 2, c[1] - (safe[1] + safe[3]) / 2); if (q < 12) sc -= G.t < K.reliefT || inSafe(p) ? 6 : 1.5; } // (it doesn't hang about outside there)
      if (level === yours && G.t < K.reliefT) sc += Math.min(24, Math.hypot(c[0] - p.pos.x, c[1] - p.pos.z)) * 0.2;
      if (sc > bs) { bs = sc; best = c; }
    }
    return best && { where: 'floor', level, x: best[0], z: best[1] };
  }
  doPatrol(dt, only = null) {
    const mo = this.mo, pd = this.pd;
    // it thinks it can see something: it stops, and looks. If that's all there is, it goes to see
    if (this.seen > 0.3 && this.vis && !pd.what) { pd.what = G.t; this.note('what is that'); emit('mon:hear', this.at({ kind: 'glimpse', loud: 0 })); }
    if (pd.what) {
      this.stand(dt); const p = G.player; if (this.vis) { pd.gx = p.pos.x; pd.gz = p.pos.z; mo.yaw = dampAngle(mo.yaw, Math.atan2(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z), 3, dt); }
      if (this.seen <= 0.05 || G.t - pd.what > 3) { pd.what = 0; if (mo.level !== null && pd.gx !== undefined) this.setPlan('investigate', 'it thought it saw something', { force: true, from: G.t, b: { kind: 'trace', where: 'floor', level: mo.level, x: pd.gx, y: mo.pos.y, z: pd.gz, t: G.t } }); }
      return;
    }
    if ((pd.ambT = pd.ambT ?? rand(15, 50)) < 0) { pd.ambT = rand(25, 70); emit('mon:amb', this.at()); } pd.ambT -= dt;
    if (pd.pause > 0) { pd.pause -= dt; this.stand(dt); this.lookAround(dt); if (pd.pause <= 0) pd.lookAt = null; return; }
    if (!this.legs || this.arrived()) {
      if (this.legs) { this.legs = null; pd.n = (pd.n || 0) + 1; if (Math.random() < 0.55) { pd.pause = rand(1.4, 4.5); if (Math.random() < 0.3) this.sniff(); return; } }
      // now and then onto the stairs to stand and listen, where the sounds of every floor carry
      const L = this.myPlace().level;
      if (!only && Math.random() < 0.1) { const w = STAIRS.filter((s) => s.well && s.has(L)); if (w.length && this.go({ where: 'stair', level: L, stair: pickOne(w) }, { speed: SPEED.patrol })) return; }
      const to = this.patrolDest(only); if (!to || !this.go(to, { speed: pd.brisk ? 2.6 : to.level === L ? SPEED.patrol : SPEED.cross })) { pd.pause = 1; pd.n = (pd.n || 0) + 1; return; }
      pd.turn = Math.random() < 0.18 ? rand(4, 10) : 0;
    }
    // it stops half way, listens, and goes somewhere else
    if (pd.turn > 0 && this.where === 'floor' && (pd.turn -= dt) <= 0) { this.legs = null; pd.pause = rand(1, 3); return; }
    this.walk(dt);
  }

  // ================= investigate =================
  doInvestigate(dt) {
    const mo = this.mo, pd = this.pd, b = pd.b; if (!b) { this.setPlan('patrol', 'nothing there'); return; }
    // (stock still for a moment first, its head round to where that came from)
    if (this.planT < (pd.rush ? 0.35 : 0.7) && !pd.go) { this.stand(dt); return; }
    if (!(pd.look > 0)) {
      if (!this.legs) { if (!this.go(b, { speed: pd.speed || (pd.rush ? SPEED.rush : SPEED.investigate), stopAt: 1.1 })) { this.nothingThere(b); this.setPlan('patrol', 'no way there'); return; } pd.go = true; }
      if (this.walk(dt) && !this.arrived()) return;
      pd.look = rand(2.5, 4.5); this.sniff(); return;
    }
    pd.look -= dt; this.stand(dt); this.lookAround(dt, 1.3); mo.body.sniff = 1;
    if (pd.look > 0) return;
    this.nothingThere(b); if (this.enc) this.giveUp('nothing where that was'); else this.setPlan('patrol', 'nothing where that was');
  }

  // ================= search =================
  doSearch(dt) {
    const mo = this.mo, pd = this.pd, K = this.k;
    if (!pd.spots) { const b = pd.b || K.belief; if (!b) return this.giveUp('nothing to search from'); pd.until = pd.until ?? G.t + rand(15, 25); pd.most = pd.most ?? G.t + 45; pd.spots = this.searchSpots(b); pd.i = 0; pd.look = pd.look ?? rand(0.5, 1); this.legs = null; emit('mon:search', this.at()); this.note(`search ${pd.spots.length} places on ${b.level}`); }
    if (G.t > pd.until && !(pd.look > 0)) return this.giveUp('it can not find them');
    if (pd.look > 0) {
      pd.look -= dt; this.stand(dt, 6); mo.body.sniff = pd.at ? 1 : 0;
      if (pd.at) { mo.yaw = dampAngle(mo.yaw, Math.atan2(pd.at.at.x - mo.pos.x, pd.at.at.z - mo.pos.z), 4, dt); (pd.lookAt || (pd.lookAt = new THREE.Vector3())).set(pd.at.at.x, (pd.at.at.y ?? mo.pos.y) + 1.1, pd.at.at.z); }
      else this.lookAround(dt, 2);
      if (pd.look <= 0) { pd.lookAt = null; pd.at = null; }
      return;
    }
    const sp = pd.spots[pd.i]; if (!sp) { pd.spots = null; if (pd.b) pd.b = { ...pd.b, ...(mo.level !== null ? { where: 'floor', level: mo.level, x: mo.pos.x, z: mo.pos.z } : {}) }; return; }
    if (!this.legs) { const far = mo.level === sp.level ? Math.hypot(sp.x - mo.pos.x, sp.z - mo.pos.z) > 7 : true; if (!this.go(sp, { speed: far ? SPEED.rush * 0.9 : SPEED.search, stopAt: sp.hide ? 0.3 : 0.8 })) { pd.i++; this.legs = null; return; } }
    if (this.walk(dt) && !this.arrived()) { if (this.goOpts && this.where === 'floor' && Math.hypot(sp.x - mo.pos.x, sp.z - mo.pos.z) < 5) this.goOpts.speed = SPEED.search; return; }
    this.legs = null; pd.i++;
    if (sp.hide) { pd.at = sp.hide; pd.look = rand(1.8, 3.4); this.sniff(sp.hide); } else pd.look = rand(0.7, 1.7);
  }
  // a sound while it's searching: straight to that, and round there
  again(b) {
    const pd = this.pd; if (pd.look > 0.4 && Math.hypot(b.x - this.mo.pos.x, b.z - this.mo.pos.z) > 12) pd.look = 0.4;
    pd.from = b.t; pd.b = b; pd.until = Math.min(pd.most ?? G.t + 40, Math.max(pd.until ?? 0, G.t + 11)); pd.look = 0; pd.at = null; pd.lookAt = null; this.legs = null;
    pd.spots = [{ where: b.where, level: b.level, x: b.x, y: b.y, z: b.z, ...(b.where === 'stair' ? { stair: nearestStair(b.x, b.z) } : {}) }, ...this.searchSpots(b)]; pd.i = 0;
  }
  // places near there someone could be, the way they were going first
  searchSpots(b) {
    const mo = this.mo, out = [], up = () => Math.random() < 0.5;
    if (b.where === 'stair') { const st = nearestStair(b.x, b.z), L = clamp(Math.round((b.y ?? b.level * 4) / 4), st.min, st.max), d = up() ? 1 : -1; return [L, L + d, L - d].filter((q) => q >= st.min && q <= st.max && (q <= TOP || this.k.roofOpen)).map((q) => ({ where: 'stair', level: q, stair: st })); }
    const f = G.world.floors.get(b.level); if (!f) return out; const g = f.grid, vl = Math.hypot(b.vx || 0, b.vz || 0), ahead = (x, z, d) => (vl > 0.5 ? ((x - b.x) * b.vx + (z - b.z) * b.vz) / (d * vl || 1) : 0);
    for (const h of HIDING.spots) if (h.level === b.level) { const d = Math.hypot(h.front.x - b.x, h.front.z - b.z); if (d < 15) out.push({ where: 'floor', level: b.level, x: h.front.x, z: h.front.z, hide: h, sc: 3.4 - d * 0.22 + ahead(h.front.x, h.front.z, d) + rand(0, 3) }); }
    out.sort((p, q) => q.sc - p.sc); out.length = Math.min(out.length, 3); // (not every one of them: it doesn't know the place that well)
    const cands = mo.candidates(b.level).all;
    for (let n = 0, k = 0; n < 160 && k < 30; n++) {
      const c = pickOne(cands); if (!c) continue; const d = Math.hypot(c[0] - b.x, c[1] - b.z); if (d < 2.5 || d > 15) continue;
      if (!g.losBlocked(b.x, 1.4, b.z, c[0], 1.0, c[1], { ignoreDyn: true })) continue; // somewhere out of sight of where they were
      k++; out.push({ where: 'floor', level: b.level, x: c[0], z: c[1], sc: 4 - d * 0.2 + ahead(c[0], c[1], d) * 2.2 + rand(0, 2) });
    }
    out.sort((p, q) => q.sc - p.sc); const pick = [];
    for (const s of out) { if (pick.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 3)) pick.push(s); if (pick.length >= 6) break; }
    // in an order that makes sense on foot
    const way = []; let at = { x: b.x, z: b.z }; while (pick.length) { let i = 0, bd = 1e9; pick.forEach((q, j) => { const d = Math.hypot(q.x - at.x, q.z - at.z) - q.sc; if (d < bd) { bd = d; i = j; } }); at = pick.splice(i, 1)[0]; way.push(at); }
    return way;
  }

  // ================= hunt =================
  doHunt(dt) {
    const mo = this.mo, K = this.k, pd = this.pd, p = G.player, bd = mo.body, prey = this.prey(), isP = prey === p, near = G.state === 'play';
    if (pd.phase === 'spot') {
      // up, wide, and at you with everything it has. Then it comes
      this.stand(dt, 12); this.encShake = pd.first ? 0.012 : 0.005;
      const tx = isP && K.belief && !this.vis ? K.belief.x : prey.pos.x, tz = isP && K.belief && !this.vis ? K.belief.z : prey.pos.z;
      mo.yaw = dampAngle(mo.yaw, Math.atan2(tx - mo.pos.x, tz - mo.pos.z), 9, dt);
      bd.roar = clamp(this.planT / 0.16, 0, 1) * (pd.first ? 1 : 0.5);
      if (this.planT < pd.dur) return;
      pd.phase = 'chase'; pd.t0 = G.t; this.setMode('chase');
    }
    // still screaming as it comes; and once that's done, there's only the running
    if (pd.first) { bd.roar = this.lunge ? 0 : clamp((SCREAM - this.planT) / 0.5, 0, 1) * 0.75; } else bd.roar = 0;
    if (!pd.told && this.planT >= (pd.first ? SCREAM : BARK)) { pd.told = true; emit('mon:chase', { who: mo.prey }); }
    this.encShake = this.vis ? 0.004 : 0.0015; K.contactT = G.t;
    if (pd.den && isP) return this.doDen(dt);
    if (this.lunge) return this.doLunge(dt);
    // you turn up while it's after him: you're the one it wants
    if (!isP && this.seeP && !this.rip) { mo.prey = 'player'; K.sawHim = null; pd.reT = 0; pd.t0 = G.t; return; }
    // it saw which one he got into
    const his = isP ? null : this.himSpot(); if (!isP && this.rip) return this.doRip(dt); if (!isP && K.sawHim && !his) K.sawHim = null;
    if (his) { if (G.t - K.sawHim.t > 14 || !this.toRip(dt, his)) { K.sawHim = null; this.lost('he got away'); } return; }
    if (!isP && (!prey.huntable || mo.level === null || !prey.huntable(mo.level) || G.t - pd.t0 > 9)) return this.lost('he got away');
    const spot = isP ? this.sawSpot() : null, d = Math.hypot(prey.pos.x - mo.pos.x, prey.pos.z - mo.pos.z), dy = Math.abs(prey.pos.y - mo.pos.y), vis = isP ? this.vis : this.seePa;
    if (spot && !(HIDING.inside === spot && HIDING.state !== 'leaving') && (this.vis || G.t - K.saw.t > 14)) K.saw = null; // (out again: after you)
    if (this.rip) return this.doRip(dt);
    if (spot && K.saw) {
      if (HIDING.state === 'in' || !this.vis) { if (!this.toRip(dt, spot)) K.saw = null; return; }
    }
    // (Clyde in its way: monster.js, solidHim)
    // you're on the way down, or half way on to it: it leans out through the open gate and has you
    if (isP && d < 2.1 && dy < 1.25 && mo.level === ROOF && atTheGate(p.pos) && Math.abs(mo.pos.x - p.pos.x) < 0.7 && near && !mo.blockedTo(p.pos)) { mo.kill(); return; }
    const free = !hidden() || !isP;
    if (free && d < 1.05 && dy < 1.2 && near && !(isP && inSafe(p)) && !mo.blockedTo(prey.pos)) { if (isP) mo.kill(); else mo.takePartner(prey); return; }
    if (free && vis && d < 2.95 && dy < 0.8 && !(pd.first && this.planT < 0.9) && G.t - (this.lungeT ?? -9) > 2.6 && this.where === 'floor' && mo.floor && mo.floor.grid.walkLine(mo.pos.x, mo.pos.z, prey.pos.x, prey.pos.z) && !mo.blockedTo(prey.pos)) { this.lunge = { t: 0, prey }; this.lungeT = G.t; emit('mon:lunge', { who: mo.prey }); return; }
    // gone into the one place it can't follow, with it right behind you: it knows where that is, and it's coming anyway
    if (isP && inSafe(p) && !vis && this.where === 'floor' && mo.level === p.zone.level && pd.den === undefined) {
      const q = K.belief, w = q && G.t - this.lastSee < 4 ? denWay(p.zone.floor, q) : null; pd.den = w && Math.hypot(w.x - q.x, w.z - q.z) < 9 ? { ...w, ph: 'run', t: G.t, at: G.t } : null;
      if (pd.den) { this.note('went in where it cannot'); this.legs = null; return this.doDen(dt); }
    } else if (pd.den === null && !inSafe(p)) pd.den = undefined;
    const b = K.belief;
    pd.unseen = vis ? 0 : (pd.unseen || 0) + dt; if (vis) pd.said = false; else if (pd.unseen > 1.2 && !pd.said) { pd.said = true; emit('mon:lost', this.at()); }
    if (!isP && !vis && pd.unseen > 3) return this.lost('he got away');
    if (!b) return this.lost('no idea where they went');
    if (!vis && G.t - b.t > 14) return this.lost('it has been too long');
    pd.reT = (pd.reT || 0) - dt;
    if (!this.legs || pd.reT <= 0 || this.arrived()) {
      let tgt;
      if (vis) { tgt = whereabouts(prey.pos, prey.zone); pd.toStair = false; pd.stairWait = 0; pd.reT = 0.22; }
      else {
        pd.reT = 0.3; tgt = { where: b.where, level: b.level, x: b.x, y: b.y, z: b.z };
        const f = G.world.floors.get(b.level);
        if (f && b.where === 'floor') { const k = clamp(G.t - b.t, 0, 0.8), w = f.grid.nearestWalkable(b.x + (b.vx || 0) * k, b.z + (b.vz || 0) * k, 1.5); if (w) { const x = (w[0] + 0.5) * SS, z = (w[1] + 0.5) * SS; if (!f.grid.losBlocked(b.x, 1, b.z, x, 1, z)) { tgt.x = x; tgt.z = z; } } }
        if (this.arrived()) {
          // they went into the stairwell (lost by its door, or the door was heard): after them, onto the landing, where it can
          // hear which way they went
          const byDoor = b.where === 'floor' && byStairDoor(b.x, b.z, 4.5, b.level);
          if ((byDoor || b.where === 'stair') && this.where !== 'stair' && !pd.toStair) { pd.toStair = true; tgt = { where: 'stair', level: b.where === 'stair' ? Math.round(b.y / 4) : b.level, stair: nearestStair(b.x, b.z, b.level) }; }
          else if (this.where === 'stair' && (pd.stairWait = (pd.stairWait || 0) + 0.3) < 1.2) { this.stand(dt); return; }
          else return this.lost('got there; they are gone');
        }
      }
      if (tgt.where === 'elev' || tgt.where === 'outside') tgt = { where: 'floor', level: b.level, x: b.x, z: b.z };
      const lt = pd.lastTgt; // the same place as before, more or less, and still on its way there: keep to the way it has
      if (!(this.legs && !this.arrived() && lt && lt.where === tgt.where && lt.level === tgt.level && Math.hypot(lt.x - tgt.x, lt.z - tgt.z, (lt.y ?? 0) - (tgt.y ?? 0)) < 0.5)) {
        pd.lastTgt = tgt; if (!this.go(tgt, { speed: this.speed(), stopAt: vis ? 0.4 : 0.8, run: true })) { if ((pd.fail = (pd.fail || 0) + 1) > 6 || !vis) return this.lost('no way to where they went'); this.stand(dt); return; }
        pd.fail = 0;
      }
    }
    // held up, with you in plain sight (a door you're stood in the way of, a leaf at an awkward angle): past whatever it is by another
    // way, and if all there is between you is a door that's ajar, round the edge of it
    if (vis && this.where === 'floor' && !(mo.waitT > 0)) { const q = pd.held || (pd.held = { x: mo.pos.x, z: mo.pos.z, t: 0 }); q.t += dt; if (Math.hypot(mo.pos.x - q.x, mo.pos.z - q.z) > 0.25) { q.x = mo.pos.x; q.z = mo.pos.z; q.t = 0; } }
    if (pd.held && pd.held.t > 1.4) {
      const dr = mo.doors().find((o) => Math.hypot(o.mid.x - mo.pos.x, o.mid.z - mo.pos.z) < 1.8 && (o.openAmt ?? 0) > 0.12); this.note(`held up at ${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)} on ${mo.level}, ${d.toFixed(1)} m off${dr ? ', a door ajar' : ''}`);
      pd.held.t = 0; if (dr) { dr.monT = G.t; if (free && d < 2 && dy < 0.8 && near && !(isP && inSafe(p))) { if (isP) mo.kill(); else mo.takePartner(prey); return; } } mo.doorWait = null; this.legs = null; pd.reT = 0; pd.round = G.t + 2;
    }
    // nothing in between: straight at you, not from point to point
    if (vis && !(pd.round > G.t) && this.where === 'floor' && mo.floor && dy < 0.8 && d < 12 && placeOf(prey.pos, prey.zone).where === 'floor' && mo.floor.grid.walkLine(mo.pos.x, mo.pos.z, prey.pos.x, prey.pos.z)) { mo.path = [[mo.pos.x, mo.pos.z], [prey.pos.x, prey.pos.z]]; mo.pi = 1; mo.doorWait = null; bd.gait = 'run'; mo.followPath(dt, this.speed(), { stopAt: 0.2, quietDoors: false }); this.legPath = null; return; }
    // you're in the lift and it's standing open: in between the doors, and in after you
    if (vis && this.where === 'floor' && mo.floor && dy < 0.8 && prey.zone && prey.zone.kind === 'elev' && Math.hypot(mo.pos.x - LANDING[0], mo.pos.z - LANDING[1]) < 6) {
      const X = LANDING[0], side = Math.abs(mo.pos.x - X) > 0.5 && mo.pos.z < 14.2, to = side ? [X, LANDING[1]] : mo.pos.z < 13.9 ? [X + clamp(prey.pos.x - X, -0.4, 0.4), 14.3] : [prey.pos.x, prey.pos.z];
      if (mo.pos.z > 13.2 || mo.floor.grid.walkLine(mo.pos.x, mo.pos.z, X, LANDING[1])) { mo.path = [[mo.pos.x, mo.pos.z], to]; mo.pi = 1; mo.doorWait = null; bd.gait = side || mo.pos.z < 12 ? 'run' : 'walk'; mo.followPath(dt, side || mo.pos.z < 12 ? this.speed() : Math.min(this.speed(), 2.2), { stopAt: 0.15, quietDoors: false }); this.legPath = null; return; }
    }
    if (this.goOpts) this.goOpts.speed = this.speed(); this.walk(dt);
  }
  // (from a standstill, right by you: a stride or two before it's at full speed)
  outOfThere() { const bd = this.mo.body, O = bd.low; bd.den = 0; O.in = -0.4; O.scream = 0; O.claw = 0; }
  fromSafe(n) { const f = n.level === undefined || n.level === null ? this.mo.floor : G.world.floors.get(n.level), q = f && f.safe; return !!q && n.x > q[0] && n.x < q[2] && n.z > q[1] && n.z < q[3] && Math.abs(n.y - f.y) < 2.5; }
  // how far into the room (past the middle of the wall) and how far to one side of the opening someone is
  denAt(w, q) { const dx = q.x - w.cx, dz = q.z - w.cz; return [dx * w.nx + dz * w.nz, dx * w.nz - dz * w.nx]; }
  // The way into the safe room is too low for it. It hits the wall going flat out, gets down, puts its head in and looks at you; an
  // arm in after you, once or a few times; screams, and goes. In there you're safe, all of it, right up to the wall: nothing of it
  // gets nearer than a foot to anyone inside. In the opening itself, or out where it is, you're not
  doDen(dt) {
    const mo = this.mo, K = this.k, pd = this.pd, w = pd.den, bd = mo.body, O = bd.low, p = G.player, dn = bd.k.den, t = G.t - w.at, to = (ph) => { w.ph = ph; w.at = G.t; w.did = 0; };
    const yaw = Math.atan2(w.nx, w.nz), [q, l] = this.denAt(w, p.pos), same = p.zone && p.zone.kind === 'floor' && p.zone.level === mo.level, into = same && Math.abs(l) < w.hw + 0.1 && q > -0.45 && q < 0.1;
    if (w.ph === 'run') {
      if (!inSafe(p) && this.vis) { pd.den = undefined; this.legs = null; pd.reT = 0; return; }
      const far = Math.hypot(w.x - mo.pos.x, w.z - mo.pos.z);
      if (far < 0.5 || far < 1.2 && this.legs && this.arrived() || t > 9) { if (far > 1.6) return this.lost('no way to where they went'); mo.path = null; this.legs = null; to('down'); bd.push = 1; emit('mon:door', { x: w.cx, y: mo.pos.y + 1.3, z: w.cz, how: 'bang' }); w.jolt = 1; w.swings = 1 + Math.floor(rand(0, 2.7)); w.arm = Math.random() < 0.5 ? 1 : -1; w.stare = rand(0.5, 1.3); return; }
      if (!this.legs && !this.go({ where: 'floor', level: mo.level, x: w.x, z: w.z }, { speed: this.speed(), stopAt: 0.25, run: true })) { pd.den = null; return; }
      this.goOpts.speed = this.speed(); this.walk(dt); return;
    }
    // you: in the way in, or out here with it. From how it is, no getting up first
    const free = !hidden() && G.state === 'play' && same;
    if (free && w.ph !== 'up' && (into && dn > 0.4 || !inSafe(p) && q < -0.1 && Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) < 1.7 && !mo.blockedTo(p.pos))) { mo.kill(); return; }
    const pa = G.partner; if (pa && pa.huntable && pa.huntable(mo.level) && G.t > (K.tookT ?? -999) + 60 && w.ph !== 'up') { const [a, b] = this.denAt(w, pa.pos); if (dn > 0.4 && Math.abs(b) < w.hw + 0.1 && a > -0.45 && a < 0.1 || a <= -0.45 && Math.hypot(pa.pos.x - mo.pos.x, pa.pos.z - mo.pos.z) < 1 && !mo.blockedTo(pa.pos)) { mo.takePartner(pa); return; } }
    // squarely in front of it
    bd.gait = 'walk'; this.stand(dt, 16); { const bk = w.back || 0, dx = w.x - w.nx * bk - mo.pos.x, dz = w.z - w.nz * bk - mo.pos.z, d = Math.hypot(dx, dz), m = Math.min(d, 1.5 * dt); if (d > 0.01) { mo.pos.x += dx / d * m; mo.pos.z += dz / d * m; } } mo.yaw = dampAngle(mo.yaw, yaw, 11, dt);
    O.w = Math.max(0.6, (w.cx - mo.pos.x) * w.nx + (w.cz - mo.pos.z) * w.nz); w.jolt = Math.max(0, (w.jolt || 0) - dt * 3); this.encShake = 0.02 * w.jolt;
    // how far in: short of whoever's nearest, always
    let room = 9; for (const o of [p, pa && pa.enabled && pa.alive ? pa : null]) { if (!o) continue; const [a, b] = this.denAt(w, o.pos); if (a > 0 && Math.abs(b) < 1.3) room = Math.min(room, Math.hypot(a - 0.1, Math.max(0, Math.abs(b) - 0.4))); }
    const deep = Math.min(0.24, room - 0.62), arm = Math.min(0.62, room - 0.42), gone = !inSafe(p) && !into;
    pd.lookAt = same ? { x: p.pos.x, y: p.pos.y + p.eye, z: p.pos.z } : { x: w.ix, y: mo.pos.y + 0.7, z: w.iz };
    w.back = clamp(-0.12 - (w.ph === 'up' ? -0.42 : w.ph === 'down' && dn < 0.8 ? -0.4 : deep), 0, 0.5); // (somebody coming at it: all of it backs off, not only its head)
    O.scream = 0; O.claw = 0; O.hx = -w.arm * 0.13; O.hy = 0.64;
    if (gone && w.ph !== 'up') to('up'); // (out by the other way: up, and after you)
    if (w.ph === 'down') { bd.den = 1; O.in = dn > 0.8 ? deep : -0.4; if (dn > 0.93 && t > 0.75) to('look'); return; }
    if (w.ph === 'look') { O.in = deep; if (t > w.stare) to(w.swings > 0 ? 'claw' : 'scream'); return; }
    if (w.ph === 'claw') {
      // (how the arm goes is its body's business: hulk.js, CLAW. Here: which one, how far, and when it comes down)
      const D = 1.3, u = t / D, s = w.arm, go = arm > 0.08; O.in = Math.min(deep, go ? -0.06 : 0.1); O.hx = -s * 0.19; if (go) O.hy = 0.73; w.side = w.side || 1;
      if (go) {
        O.claw = s; O.u = clamp(u, 0, 1); O.arm = arm; O.side = w.side;
        if (u > 0.37 && !w.did) { w.did = 1; const X = w.cx + w.nx * arm, Z = w.cz + w.nz * arm; emit('mon:step', { x: X, y: mo.pos.y, z: Z, n: { x: 0, y: 1, z: 0 }, limb: 'fist', side: -s, drag: 0, gait: 'stalk', speed: 1, force: 0.75, where: 'floor', level: mo.level }); this.encShake = 0.006; }
        if (u > 0.52 && w.did === 1) { w.did = 2; emit('mon:scuff', { x: w.cx + w.nx * arm * 0.7, y: mo.pos.y, z: w.cz + w.nz * arm * 0.7, dur: 0.45, speed: 1 }); }
      }
      if (u >= 1) { w.swings--; w.side = -w.side; to(w.swings > 0 ? (Math.random() < 0.4 ? 'look' : 'claw') : 'scream'); w.stare = rand(0.25, 0.6); } return;
    }
    if (w.ph === 'scream') {
      if (!w.did) { w.did = 1; emit('mon:roar', this.at()); }
      O.in = Math.min(deep + 0.06, room - 0.6); O.hx = 0; O.scream = clamp(t / 0.12, 0, 1) * clamp((1.55 - t) / 0.3, 0, 1); this.encShake = 0.012 * O.scream * clamp(1.4 - Math.max(0, q) / 5, 0.3, 1); if (t > 1.6) to('up'); return;
    }
    // up: its head out first, then the rest of it
    O.in = -0.42; if (t > 0.25) bd.den = 0; pd.lookAt = null; if (t < 0.4 || bd.k.den > 0.15) return;
    if (gone) { pd.den = undefined; this.legs = null; pd.reT = 0; if (!this.vis && G.t - this.lastSee > 1) K.belief = null; if (!this.vis) return this.lost('out by the other way'); return; }
    this.giveUp('it can not get in there'); K.reliefT = G.t + rand(60, 90); K.deafT = Math.max(K.deafT || 0, G.t + 45); this.pd.brisk = true;
  }
  speed() { const T = G.tune || {}, pd = this.pd, k = this.plan === 'hunt' && pd.first && pd.dur < 1 ? lerp(0.5, 1, clamp((this.planT - pd.dur) / 0.7, 0, 1)) : 1; return k * (T.huntSpeed || SPEED.chase) * (this.mo.level === ROOF ? 0.9 : this.mo.level === EXEC ? 0.955 : 1); }
  lost(why) { const b = this.k.belief; this.k.saw = null; this.k.sawHim = null; this.rip = null; this.setPlan('search', why, { force: true, from: b ? b.t : G.t, b: b && { ...b } }); }
  // the last couple of metres, all at once. It goes where you were when it went: step out of the way and it's past you
  doLunge(dt) {
    const mo = this.mo, L = this.lunge, bd = mo.body, prey = L.prey, p = G.player, dx = prey.pos.x - mo.pos.x, dz = prey.pos.z - mo.pos.z, d = Math.hypot(dx, dz) || 1;
    L.t += dt; this.encShake = 0.014; bd.gait = 'run'; bd.lunge = clamp(L.t / 0.12, 0, 1);
    const end = () => { this.lunge = null; bd.lunge = 0; this.pd.reT = 0; this.legs = null; };
    if (d < 1.28 && Math.abs(prey.pos.y - mo.pos.y) < 1.2 && G.state === 'play' && !(prey === p && (hidden() || inSafe(p))) && !mo.blockedTo(prey.pos)) { end(); if (prey === p) mo.kill(); else mo.takePartner(prey); return; }
    if (L.t < 0.12) { mo.yaw = dampAngle(mo.yaw, Math.atan2(dx, dz), 16, dt); L.ux = dx / d; L.uz = dz / d; mo.move(L.ux * bd.speed * dt * 0.8, L.uz * bd.speed * dt * 0.8); return; }
    // (it can bend its way a little after you, no more)
    const k = 1 - Math.exp(-3 * dt); L.ux += (dx / d - L.ux) * k; L.uz += (dz / d - L.uz) * k; const l = Math.hypot(L.ux, L.uz) || 1, sp = 8.4, x0 = mo.pos.x, z0 = mo.pos.z;
    mo.move(L.ux / l * sp * dt, L.uz / l * sp * dt); mo.yaw = dampAngle(mo.yaw, Math.atan2(L.ux, L.uz), 12, dt); bd.speed = sp;
    if (L.t > 0.5 || Math.hypot(mo.pos.x - x0, mo.pos.z - z0) < sp * dt * 0.3) { end(); bd.speed = 2; mo.waitT = 0.25; }
  }
  // up to a hiding place it knows somebody's in, and at it. false: no way there
  toRip(dt, spot) {
    const mo = this.mo, pd = this.pd, st = this.ripFrom(spot);
    // (there, or as near as it's going to get: it has come for you, and it isn't going to stand about outside)
    const far = mo.level === spot.level ? Math.hypot(st.x - mo.pos.x, st.z - mo.pos.z) : 9; pd.atIt = far < 1.6 ? (pd.atIt || 0) + dt : 0;
    if (far < 0.5 || far < 0.9 && this.legs && this.arrived() || pd.atIt > 1.6 && !mo.doorWait) { this.rip = { t: 0, spot }; this.doRip(dt); return true; }
    if (!this.legs || this.arrived() || (pd.reT = (pd.reT || 0) - dt) <= 0) { pd.reT = 0.6; if (!this.go({ where: 'floor', level: spot.level, x: st.x, z: st.z }, { speed: this.speed(), stopAt: 0.3, run: true })) return false; }
    this.goOpts.speed = this.speed() * (Math.hypot(spot.front.x - mo.pos.x, spot.front.z - mo.pos.z) < 3 ? 0.6 : 1); this.walk(dt); return true;
  }
  // where it stands to get at a hiding place: back from it by the length of its neck, as far as there's floor
  ripFrom(s) {
    if (s.ripAt) return s.ripAt; const g = G.world.floors.get(s.level).grid, ux = s.front.x - s.at.x, uz = s.front.z - s.at.z, l = Math.hypot(ux, uz) || 1; let b = { x: s.front.x, z: s.front.z };
    for (let k = 0.1; k <= 0.85; k += 0.1) { const x = s.front.x + ux / l * k, z = s.front.z + uz / l * k; if (!g.walkLine(s.front.x, s.front.z, x, z)) break; b = { x, z }; }
    return (s.ripAt = b);
  }
  // the door of the place it saw you get into, torn open; and you with it
  doRip(dt) {
    const mo = this.mo, R = this.rip, s = R.spot, p = G.player, bd = mo.body; R.t += dt;
    this.stand(dt, 14); mo.yaw = dampAngle(mo.yaw, Math.atan2(s.at.x - mo.pos.x, s.at.z - mo.pos.z), 12, dt); bd.rip = clamp(R.t / 0.3, 0, 1); this.encShake = 0.01;
    if (!R.go && R.t > 0.3) { R.go = true; emit('mon:rip', { spot: s }); if (s.burst) s.burst(); }
    if (mo.prey !== 'clyde' && HIDING.inside !== s && R.t < 0.3 && this.vis) { this.rip = null; bd.rip = 0; this.k.saw = null; this.pd.reT = 0; return; }
    if (R.t < 0.62) return;
    this.rip = null; bd.rip = 0; this.k.saw = null; this.k.sawHim = null;
    const pa = G.partner; if (mo.prey === 'clyde' && pa && pa.nook && pa.nook.s === s && pa.alive && !pa.dead && G.state === 'play') { mo.takePartner(pa); return; }
    if (HIDING.inside === s && G.state === 'play') mo.kill(); else { this.pd.reT = 0; if (!this.vis) this.lost('nobody in there'); }
  }

  // ================= after =================
  // it took someone: off away from there. It doesn't know where you'll be next
  doFed(dt) {
    if (this.planT < 1.5) { this.stand(dt, 6); return; }
    if (!this.legs) {
      // off that floor altogether, if there's a way: it has been there, and had what there was
      const mo = this.mo, L0 = this.pd.at ? this.pd.at.level : mo.level, ck = this.pd.alsoAway, Ls = this.floors().filter((L) => L !== L0 && L !== ROOF && !(ck && L === ck.level)).sort(() => Math.random() - 0.5); let ok = false;
      for (const L of Ls) { const c = pickOne(mo.candidates(L).all); if (c && this.go({ where: 'floor', level: L, x: c[0], z: c[1] }, { speed: SPEED.cross })) { ok = true; break; } }
      if (!ok) { const away = this.pd.at && this.awayFrom(this.pd.at, this.pd.alsoAway); if (!away || !this.go(away, { speed: SPEED.cross })) this.legs = []; }
    }
    if (this.legs && this.legs.length && !this.arrived()) this.walk(dt);
    else { // about up there on its own, slowly, till it's hungry again
      const pd = this.pd, mo = this.mo; pd.idle = (pd.idle ?? rand(3, 7)) - dt; this.stand(dt, 6); this.lookAround(dt, 0.6);
      if (pd.idle <= 0 && G.t < this.fedUntil && mo.level !== null && mo.level !== this.yourFloor()) { pd.idle = undefined; const c = pickOne(mo.candidates(mo.level).all); if (c) this.go({ where: 'floor', level: mo.level, x: c[0], z: c[1] }, { speed: SPEED.patrol }); }
    }
    if (G.t >= this.fedUntil && (!this.legs || this.arrived() || !this.legs.length)) this.setPlan('patrol', 'done there', { force: true });
  }
  onKill(who) {
    const mo = this.mo, K = this.k, at = { level: mo.level, x: mo.pos.x, z: mo.pos.z }; if (who === 'player') K.kills.push(at); else K.tookT = G.t;
    this.lastAt = at; this.enc = false; this.rip = null; this.lunge = null; mo.body.lunge = 0; mo.body.rip = 0; mo.body.roar = 0; mo.body.low.scream = 0; this.setMode('attack');
  }
  // you came back (at your checkpoint). It knows nothing of that: it was busy where it took you
  afterRespawn(ck) {
    const K = this.k; K.belief = null; K.saw = null; K.sawHim = null; this.seen = 0; this.vis = this.seeP = false; this.enc = false; this.mo.prey = null; K.contactT = G.t + 30; K.reliefT = G.t + rand(200, 270) * this.ease(); this.fedUntil = G.t + 105; K.deafT = G.t + 135; K.floorSeen.clear(); { const L = this.lastAt ? this.lastAt.level : this.mo.level; if (L !== null && L !== undefined) (K.floorDone || (K.floorDone = new Map())).set(L, G.t); }
    this.setPlan('fed', 'it has had you', { force: true, at: this.lastAt || { x: this.mo.pos.x, z: this.mo.pos.z }, alsoAway: ck ? { level: ck.L, x: ck.x, z: ck.z } : null });
  }
  // it has just taken Clyde. If you're about it goes on looking for you
  tookHim() {
    const p = G.player, near = p.zone && p.zone.level === this.mo.level && Math.hypot(p.pos.x - this.mo.pos.x, p.pos.z - this.mo.pos.z) < 25; this.mo.prey = null;
    if (near) this.setPlan('search', 'it has him; the other one was with him', { force: true, from: G.t, b: { who: 'player', kind: 'trace', where: 'floor', level: this.mo.level, x: this.mo.pos.x, y: this.mo.pos.y, z: this.mo.pos.z, t: G.t } });
    else this.giveUp('it has him');
  }
  // something it can't miss, and knows the place of: it comes, at a run
  alarm(at, why) { if (this.plan === 'hunt' || this.mo.state === 'kill' || this.mo.state === 'carry') return; const b = { who: 'player', kind: 'alarm', vx: 0, vz: 0, ...at, t: G.t }; this.believe(b); this.setPlan('investigate', why, { force: true, from: G.t, b, rush: true, speed: 4.1 }); }
}
