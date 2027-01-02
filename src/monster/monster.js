// The thing that walks the building: its body in the world. Where it stands, how it moves, the doors it goes through, and what
// happens when it has hold of someone. What it wants is brain.js, the way there nav.js, and how it looks hulk.js.
import { BMU, ROOF, ROOF_Y, EXEC } from '../world/tower.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { emit } from '../game/events.js';
import { Hulk, FACE_H } from './hulk.js';
import { STAIRS, nearestStair } from '../world/mapdraw.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';
import { Brain, placeOf, whereabouts, inSafe } from './brain.js';
import { nearLow } from '../world/shutter.js';
import { SHUT } from '../world/grid.js';
import { HeadOff, playTear } from './headoff.js';

const SS = 0.2;
// the kill, in seconds from the moment it has you: its hands on your shoulders, up off the floor, the scream with its
// face coming into yours, and black at the top of it. Short on purpose: drawn out, it loses its peak
const K_LIFT = 0.24, K_SCREAM = 0.72, K_BLACK = 1.32, K_BACK = 1.5, K_ROAR = 0; // (K_ROAR: when it screams: on the very frame it has you, straight out of the chase, with the jolt and its face filling the view)
const K_RAISE = 0.42;              // how far it lifts you (less under a low ceiling)
// the same done to Clyde, a little slower to read from outside: then his head off, and the rest of him dropped
const C_LIFT = 0.42, C_SCREAM = 0.95, C_REACH = 1.4, C_TEAR = 1.55, C_DROP = 1.85, C_DONE = 2.35;
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const vv = new THREE.Vector3(), vp = new THREE.Vector3();
const smooth = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };

export class Monster {
  constructor(scene) {
    this.body = new Hulk(scene);
    this.active = false; this.level = null; this.state = 'absent'; this.mode = 'patrol'; this.modeT0 = 0; this.t = 0;
    this.pos = new THREE.Vector3(); this.yaw = 0;
    this.path = null; this.pi = 0; this.waitT = 0;
    this.enc = null; this.prey = null; this.encounter = 0;
    this.presence = 0; this.breathV = 0;
    this.face = new THREE.Vector3();
    this.cands = new Map();
    this.brain = new Brain(this);
    this.spawned = false;
    G.monster = this;
    this.headOff = new HeadOff(scene);
  }
  get modeT() { return G.t - this.modeT0; }
  get floor() { return this.level === null ? null : G.world.floors.get(this.level); }
  eye(v = tv) { return G.player.eyePos(v); }
  // line of sight on the monster's floor between two world points
  clear(a, b, level = this.level, doorGlass = true) {
    const f = G.world.floors.get(level); if (!f) return false;
    return !f.grid.losBlocked(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z, { doorGlass });
  }
  // can the player see this world point (ignoring view direction)?
  canSee(pt) { // through door windows as well, whatever it can do itself
    const p = G.player, B = this.brain;
    return B.lineClear(this.eye(tv3), placeOf(p.pos, p.zone), pt, B.myPlace(), true);
  }
  view(pt) {
    const cam = G.cam;
    vv.copy(pt).sub(cam.position); const d = vv.length(); vv.divideScalar(d || 1);
    const ang = Math.acos(clamp(vv.dot(G.player.fwd), -1, 1));
    vp.copy(pt).project(cam);
    const on = vp.z < 1 && Math.abs(vp.x) < 1.05 && Math.abs(vp.y) < 1.05;
    return { d, ang, on };
  }
  lit(pt) {
    const fl = G.flashlight;
    if (fl.on && fl.level > 0.5) {
      tv.copy(pt).sub(fl.pos); const d = tv.length();
      if (d < 24 && tv.dot(fl.dir) / (d || 1) > Math.cos(0.5)) return 1;
    }
    for (const L of G.lights.lights) {
      if (L.l.intensity > 0.08 && L.l.position.distanceTo(pt) < L.l.distance * 0.5) return 0.6;
    }
    return 0;
  }
  bodyPoints(out = []) {
    // shoulders, the middle, the hips: what gives the body away (from the posed rig)
    this.body.points(out);
    out.push([this.pos.x, this.pos.y + 0.4, this.pos.z]);
    return out;
  }
  // how the player relates to it right now
  sense() {
    const s = this._s || (this._s = {});
    const face = this.body.headWorld(this.face);
    const v = this.view(face);
    s.d = v.d; s.ang = v.ang; s.onScreen = v.on;
    s.faceVis = v.on && this.canSee(face);
    s.bodyVis = false;
    if (this.canSeeAny) {
      for (const p of this.bodyPoints(this._bp || (this._bp = []))) {
        tv2.set(p[0], p[1], p[2]);
        const vv = this.view(tv2);
        if (vv.on && this.canSee(tv2)) { s.bodyVis = true; break; }
      }
    }
    s.glimpsed = s.faceVis || s.bodyVis;
    const lit = s.glimpsed ? this.lit(face) : 0;
    s.lit = lit;
    // noticed: being looked at, and enough light (or close enough, or dead centre: the eyes catch)
    s.noticed = s.faceVis && ((lit > 0 && v.ang < 0.42) || (v.d < 3.2 && v.ang < 0.6) || (v.ang < 0.11 && v.d < 15))
      || (s.bodyVis && lit > 0 && v.ang < 0.35 && v.d < 12);
    return s;
  }
  appear(level, x, z, yaw, y = null) {
    const f = G.world.floors.get(level);
    this.level = level; this.active = true; this.spawned = true;
    this.pos.set(x, y ?? (f ? f.y : level * 4), z);
    this.yaw = yaw;
    const b = this.body;
    b.place(this.pos.x, this.pos.y, this.pos.z, yaw);
    b.speed = 0; b.headGoal = null; b.crouch = 0; b.stoop = 0; b.tilt = 0; b.jaw = 0;
    for (const a of b.arms) { a.mode = 'hang'; a.w = 0; }
    b.lookW = 1; b.look.copy(this.eye(tv)); b.pitchMax = 1.1;
    b._yaw = 0; b._pitch = 0;
    b.show(true);
    // settle the rig before the first frame anyone could see it
    for (let i = 0; i < 6; i++) b.update(0.1, true);
    this.path = null; this.trailMode = false;
  }
  vanish() {
    this.active = false; this.state = 'absent'; this.enc = null;
    this.body.show(false); this.body.speed = 0;
    this.level = null; this.path = null; this.trailMode = false;
  }
  // (tests: park it out of the way; nothing in play calls this any more)
  reset() {
    this.spawned = true;
    this.vanish();
    this.presence = 0;
    if (G.audio && G.audio.ok) G.audio.setPresence(0);
    this.finale = null; this.prey = null;
    if (G.player) { G.player.fear = 0; }
  }
  // debug: what is it doing
  info() { return { state: this.state, active: this.active, level: this.level, pos: this.pos.toArray().map((v) => +v.toFixed(2)), enc: this.enc && this.enc.kind }; }
  // root-space goal that puts the middle of its face at `face` (world)
  headGoalFor(face, at, out = new THREE.Vector3()) { return out.copy(this.body.root.worldToLocal(tv.copy(face))); }
  setState(s, enc) { this.state = s; this.t = 0; if (enc !== undefined) this.enc = enc; }
  // subcells near walls, where something could stand and lean out
  candidates(level) {
    const f = G.world.floors.get(level), g = f.grid, P = f.parts(), out = [];
    if (this.cands.has(level)) {
      // not the ones behind a locked door, for as long as it's locked
      const r = this.cands.get(level); if (!P.split) return r;
      if (r.sig !== P.sig) { const inIt = (c) => P.id[g.si(Math.floor(c[0] / SS), Math.floor(c[1] / SS))] === P.main; r.sig = P.sig; r.open = { wall: r.wall.filter(inIt), all: r.all.filter(inIt) }; }
      return r.open;
    }
    for (let sz = g.sz0 + 1; sz < g.sz1 - 1; sz += 2) for (let sx = g.sx0 + 1; sx < g.sx1 - 1; sx += 2) {
      const i = g.si(sx, sz);
      if (!g.walk[i]) continue;
      const c = g.clear[i];
      if (c > 2.4 && c < 4.6) out.push([(sx + 0.5) * SS, (sz + 0.5) * SS]);
    }
    // places to stand in the open: room for its shoulders and hanging arms (0.45 m clear all round), so never
    // in a doorway or against a frame, where it stood half inside the wall
    const all = [];
    for (let sz = g.sz0 + 1; sz < g.sz1 - 1; sz += 3) for (let sx = g.sx0 + 1; sx < g.sx1 - 1; sx += 3) { const i = g.si(sx, sz); if (g.walk[i] && g.clear[i] >= 2.3) all.push([(sx + 0.5) * SS, (sz + 0.5) * SS]); }
    const r = { wall: out, all };
    this.cands.set(level, r);
    return P.split ? this.candidates(level) : r;
  }
  // it has seen you (tests; from: put down there first)
  startHunt(level, from = null) {
    if (this.state === 'take' && this.enc && !this.enc.held) { this.enc.held = true; this.enc.pa.taken(); }
    if (from) { this.appear(level, from.x, from.z, Math.atan2(G.player.pos.x - from.x, G.player.pos.z - from.z), from.y); this.brain.where = 'floor'; }
    const p = G.player; this.brain.believe({ who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: p.vel.x, vz: p.vel.y }); this.brain.lastSee = G.t;
    this.brain.hunt('player', 'it decided'); return true;
  }
  // (tests) put it in a mode: patrol, investigate, spot, chase, search
  force(mode, at = null) {
    const B = this.brain, p = G.player, b = at ? { who: 'player', where: 'floor', level: at.level ?? this.level, x: at.x, y: (at.level ?? this.level) * 4, z: at.z, kind: 'heard', loud: 10, sound: 'test', t: G.t } : { who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: 0, vz: 0, t: G.t };
    if (mode === 'spot' || mode === 'chase') { B.believe(b); B.lastSee = G.t; B.hunt('player', 'forced'); if (mode === 'chase') B.pd.dur = 0; }
    else B.setPlan(mode, 'forced', mode === 'patrol' ? { force: true } : { force: true, from: G.t, b });
  }
  // something heard at a place (a knock at a door): it comes to see, from wherever it is
  startInvestigate(level, at) {
    const f = G.world.floors.get(level); if (!f) return false;
    this.brain.heard({ t: G.t, x: at.x, y: f.y, z: at.z, r: 14, kind: 'knock', level, src: null });
    return true;
  }
  // which way round from there (yaw, from you to it) there's the room to hold you in front of its face: how far it has to turn
  openWay(e, yaw) {
    const f = this.brain.where === 'floor' && this.floor, S = f && f.grid; if (!S) return 0;
    const room = (a) => { const h = S.raycast(e.x, e.y - f.y, e.z, -Math.sin(a), 0, -Math.cos(a), 1.6); return h ? h.t : 1.6; };
    if (room(yaw) >= 1.1) return 0; let best = 0, br = room(yaw);
    for (const o of [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9]) for (const s of [1, -1]) { const r = room(yaw + o * s); if (r >= 1.1) return o * s; if (r > br + 0.15) { br = r; best = o * s; } }
    return best;
  }
  // how far back from someone its feet are while it has them: its head and shoulders hang a long way out ahead of it, so it needs
  // the room, and where there isn't any it stands up straighter over them
  standOff(e, yaw) {
    const f = this.brain.where === 'floor' && this.floor, h = f && f.grid.raycast(e.x, e.y - f.y, e.z, -Math.sin(yaw), 0, -Math.cos(yaw), 1.9);
    return clamp((h ? h.t : 1.9) - 0.25, 1.2, 1.42);
  }
  // its first place: up above, well away from the bay you come in by, before anyone is inside. From then on it only ever walks
  spawn() {
    this.spawned = true;
    const f = G.world && G.world.floors.get(EXEC); if (!f) return;
    const c = this.candidates(EXEC).all;
    let best = null, bd = -1;
    for (const q of c) { const d = nearestStair(q[0], q[1], EXEC).toDoor(q[0], q[1]); if (d > bd) { bd = d; best = q; } }
    if (!best) return;
    this.appear(EXEC, best[0], best[1], 0);
    this.brain.where = 'floor';
    this.brain.setPlan('dormant', 'waiting above', { force: true });
  }
  update(dt) {
    this.headOff.update(dt);
    if (!this.spawned && G.world && G.world.floors.size && !this.finale) this.spawn();
    if (this.finale) { this.updateFinale(dt); this.updateAudio(dt, null); return; }
    this.shutBehind(dt);
    if (!this.active) { this.updateAudio(dt, null); return; }
    this.t += dt;
    const b = this.body, B = this.brain;
    { const at = B.attention(tv2); if (at) { b.look.copy(at); b.lookW = 1; } else b.lookW = 0; }
    const s = ['kill', 'take', 'carry'].includes(this.state) ? null : this.sense();
    B.update(dt);
    if (this.state === 'kill') this.doKill(dt); else if (this.state === 'take') this.doTake(dt); else if (this.state === 'carry') this.doCarry(dt);
    if (!this.active) { this.updateAudio(dt, null); return; }
    if (s) this.react(dt, s);
    this.solid(); this.solidHim(dt);
    // the head turns only so far on that neck: past that the body comes round
    if (b.lookW > 0 && b.speed < 0.3 && !b.headGoal && !b.den && this.state !== 'kill' && this.state !== 'take' && this.mode !== 'spot') {
      const want = Math.atan2(b.look.x - this.pos.x, b.look.z - this.pos.z);
      if (Math.abs(angDiff(this.yaw, want)) > 0.9) this.yaw = dampAngle(this.yaw, want, 2.2, dt);
    }
    // (over something low that's lying there its feet go up on it, hulk.js, and the rest of it with them)
    this.lift = damp(this.lift || 0, B.where === 'floor' && this.floor ? this.floor.grid.topAt(this.pos.x, this.pos.z, 0.3) * 0.85 : 0, 9, dt);
    b.root.position.copy(this.pos); b.root.position.y += this.lift; b.root.rotation.y = this.yaw; b.mode = this.mode; b.hunting = B.plan === 'hunt' || this.state === 'kill' || this.state === 'take';
    b.update(dt, false); b.headWorld(this.face);
    // drawn only where it could be seen from where you are (it's still there either way)
    const w = G.world, where = B.where;
    // (going through the stair door or into the shaft it isn't gone the moment its middle is through: what's still this side is)
    const onF = where === 'floor' && !!(w.visLevels && w.visLevels.has(this.level)); if (onF) this.onFloorT = this.t;
    b.show(onF || (where === 'stair' && w.stairSeen(B.stair)) || (where !== 'floor' && this.t - (this.onFloorT ?? -9) < 2.5 && this.t >= (this.onFloorT ?? 0) && !!(w.visLevels && w.visLevels.has(Math.round(this.pos.y / 4)))));
    this.updateAudio(dt, s);
  }
  // nothing of it moves: only drawn, if it could be seen from where you are
  rest(dt = 0) {
    const b = this.body, w = G.world, where = this.brain.where; if (!this.active || this.finale) return;
    b.root.position.copy(this.pos); b.root.rotation.y = this.yaw; const v = b.speed; b.speed = 0; b.update(dt, true); b.speed = v;
    b.show(where === 'floor' ? !!(w.visLevels && w.visLevels.has(this.level)) : where === 'stair' ? w.stairSeen(this.brain.stair) : false);
  }
  // you can't walk through it. Bumping into it is as bad as it sounds: after you already, it has you; not yet, it does now
  solid() {
    if (['kill', 'take', 'carry'].includes(this.state) || G.hiding.state !== 'out') return;
    const p = G.player, pz = placeOf(p.pos, p.zone), me = this.brain.myPlace(); if (pz.where !== me.where || (me.where === 'floor' && pz.level !== me.level) || inSafe(p)) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), r = 0.62; if (d >= r + 0.06 || Math.abs(p.pos.y - this.pos.y) > 1.2 || G.state !== 'play' || this.blockedTo(p.pos)) return;
    if (this.mode === 'chase') { this.kill(); return; }
    const B = this.brain; if (this.mode !== 'spot') { B.believe({ who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: 0, vz: 0 }); B.lastSee = G.t; B.hunt('player', 'they walked into it'); }
    if (d < r && d > 1e-4) { const z = p.zone, c = z && z.collide ? z.collide(this.pos.x + dx / d * r, this.pos.z + dz / d * r, p.r, p.pos.y) : [this.pos.x + dx / d * r, this.pos.z + dz / d * r]; p.pos.x = c[0]; p.pos.z = c[1]; }
  }
  // nor does it go through Clyde. He's right there in front of it: it has him. If it had him not long ago it shoulders him out of
  // its way instead, to whichever side he's on, and what it can't shift of him it goes round
  solidHim(dt) {
    const pa = G.partner; if (!pa || !pa.enabled || !pa.alive || pa.dead || pa.seizedBy || ['kill', 'take', 'carry'].includes(this.state) || !pa.zone || G.state !== 'play') return;
    const where = this.brain.where, pz = placeOf(pa.pos, pa.zone), same = where === 'floor' ? pz.where === 'floor' && pz.level === this.level : where === 'stair' && pa.zone.kind === 'stair'; if (!same || Math.abs(pa.pos.y - this.pos.y) > 1.2) return;
    const B = this.brain, dx = pa.pos.x - this.pos.x, dz = pa.pos.z - this.pos.z, d = Math.hypot(dx, dz), r = 0.66, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ahead = (dx * fx + dz * fz) / (d || 1);
    if (d > 1.15 || pa.nook && pa.nook.st === 'in' || this.blockedTo(pa.pos)) return;
    // (a step further off, and only what's in front of it: that's the grab. You nearer still, and in reach: you first)
    const p = G.player, dy = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), yz = placeOf(p.pos, p.zone), you = yz.where === 'floor' && yz.level === this.level && !inSafe(p) && G.hiding.state === 'out' && dy < d + 0.5;
    if (where === 'floor' && pa.huntable(this.level) && !you && !B.rip && ahead > 0.1 && G.t > (B.k.tookT ?? -999) + 60) { this.takePartner(pa); return; }
    if (d >= r) return;
    const s = dx * fz - dz * fx >= 0 ? 1 : -1, Z = pa.zone, x0 = pa.pos.x, z0 = pa.pos.z, need = r - d, go = Math.min(need + 0.02, (1.5 + this.body.speed) * dt), ux = d > 1e-3 ? dx / d : 0, uz = d > 1e-3 ? dz / d : 0;
    const shove = (k) => { const x = ux * 0.5 + fz * k, z = uz * 0.5 - fx * k, l = Math.hypot(x, z) || 1, c = Z.collide ? Z.collide(x0 + x / l * go, z0 + z / l * go, pa.r, pa.pos.y) : [x0 + x / l * go, z0 + z / l * go]; return c; };
    let c = shove(s); if (Math.hypot(c[0] - x0, c[1] - z0) < go * 0.4) { const q = shove(-s); if (Math.hypot(q[0] - x0, q[1] - z0) > Math.hypot(c[0] - x0, c[1] - z0)) c = q; }
    pa.pos.x = c[0]; pa.pos.z = c[1]; if (!(this.shovedT > G.t - 2)) { this.shovedT = G.t; if (G.audio && G.audio.ok) G.audio.play('bag', { pos: { x: pa.pos.x, y: pa.pos.y + 1, z: pa.pos.z }, vol: 0.9 }); } if (pa.danger) pa.danger.start('clyde');
    // (against a wall, say: it's the one that gives)
    const ax = this.pos.x - pa.pos.x, az = this.pos.z - pa.pos.z, e = Math.hypot(ax, az); if (e < r - 0.06) { const k = (r - 0.06 - e), bx = e > 1e-3 ? ax / e : -fz * s, bz = e > 1e-3 ? az / e : fx * s; if (where === 'floor') this.move(bx * k, bz * k); }
  }
  // the player's reaction to seeing it: a breath in, a flinch
  react(dt, s) {
    const p = G.player;
    if (s.noticed && (s.lit || s.d < 5) && s.d < 14 && G.t - (this.gaspT ?? -99) > 40) { this.gaspT = G.t; if (this.mode !== 'spot') p.flinch = 1; }
    const target = this.mode === 'spot' || this.mode === 'chase' ? 0.85 : s.noticed ? clamp((14 - s.d) / 9, 0.15, 1) : 0;
    p.fear = damp(p.fear || 0, target, target > (p.fear || 0) ? 3 : 0.6, dt);
  }
  takePartner(pa) {
    const hid = pa.nook ? pa.nook.s : null, den = this.brain.pd.den && this.body.k.den > 0.25 ? this.brain.pd.den : null; this.brain.onKill('clyde'); this.setState('take', { kind: 'take', pa, held: false });
    if (hid) Object.assign(this.enc, { pre: 0.34, drag: { x0: pa.pos.x, z0: pa.pos.z, x: hid.front.x, z: hid.front.z, yaw0: pa.yaw } }); // (hauled out of it first, as you are)
    if (den) { const h = pa.headPos(tv3).y - pa.pos.y; this.haulFrom(den, pa.pos, h); this.enc.h = h; }
    pa.seized(this);
    emit('mon:grab', { who: 'clyde' });
  }
  // how far up someone can be lifted from (x, y, z) before their head meets the ceiling
  headroom(x, y, z, want) {
    const S = this.body.surfaces(); if (!S) return want;
    const h = S.grid.raycast(x, y - S.fy, z, 0, 1, 0, want + 0.3), up = h ? clamp(h.t - 0.3, 0, want) : want;
    return this.floor && nearLow(this.floor, x, z) < 0.35 ? Math.min(up, clamp(SHUT - 0.15 - (y - S.fy), 0, want)) : up;
  }
  // the same as with you, seen from outside: hands on his shoulders, up off the floor, the scream in his face, his
  // head torn off, the rest of him dropped. Then it goes straight back to looking for you
  doTake(dt) {
    const e = this.enc, b = this.body, pa = e.pa, t = this.t - (e.pre || 0);
    if (t < 0 && e.drag) { const D = e.drag, u = smooth(1 + t / e.pre), dx = this.pos.x - pa.pos.x, dz = this.pos.z - pa.pos.z; pa.pos.x = lerp(D.x0, D.x, u); pa.pos.z = lerp(D.z0, D.z, u); b.speed = 0; b.gait = 'walk'; this.yaw = Math.atan2(-dx, -dz); const h = pa.headPos(new THREE.Vector3()), d = Math.hypot(dx, dz) || 1; b.look.copy(h); b.lookW = 1; for (const a of b.arms) { a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6); this.reach(a, h, dx / d, dz / d, dz / d, -dx / d, 0.34, 0.08, 0.24, 0.82, 0.26, 0.0); } return; }
    if (t < 0) { this.haul(pa.pos, () => {}, e.h); b.look.copy(pa.headPos(tv3)); b.lookW = 1; return; }
    b.speed = 0; b.gait = 'walk';
    const dx = this.pos.x - pa.pos.x, dz = this.pos.z - pa.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (!e.held) {
      if (e.dist === undefined) { const h = pa.headPos(tv3); e.dist = this.standOff(h, Math.atan2(-dx, -dz)); }
      this.pos.x = pa.pos.x + ux * lerp(d, e.dist, Math.min(1, dt * 12));
      this.pos.z = pa.pos.z + uz * lerp(d, e.dist, Math.min(1, dt * 12)); b.closeIn = clamp((1.42 - e.dist) / 0.62, 0, 1);
      this.yaw = Math.atan2(-dx, -dz);
      if (e.said === undefined) { e.said = true; const h = pa.headPos(tv3); if (e.up === undefined) e.up = this.headroom(h.x, h.y, h.z, K_RAISE); if (G.audio) G.audio.play('hit', { pos: { x: h.x, y: h.y, z: h.z }, vol: 0.5 }); }
      pa.lift = e.up * smooth((t - C_LIFT) / (C_SCREAM - C_LIFT));
    }
    const h = pa.headPos(new THREE.Vector3()); h.y += e.held ? e.up : pa.lift;
    if (t < C_DROP) {
      const sc = t > C_SCREAM ? 1 : 0, near = lerp(0.46, 0.34, clamp((t - C_SCREAM) / 0.3, 0, 1));
      const goal = h.clone(); goal.x += ux * near; goal.z += uz * near; goal.y += 0.06;
      if (sc) { goal.x += (Math.random() - 0.5) * 0.035; goal.y += (Math.random() - 0.5) * 0.035; }
      b.headGoal = this.headGoalFor(goal, h, b.headGoal || new THREE.Vector3());
      b.look.copy(h); b.lookW = 1;
      b.bite = sc ? lerp(0.9, -1, clamp((t - C_SCREAM) / 0.08, 0, 1)) : 0.9 * smooth(t / 0.3);
      if (sc && !e.screamed) { e.screamed = true; emit('mon:kill', { who: 'clyde' }); if (G.audio) { G.audio.blare({ pos: { x: h.x + ux * 0.4, y: h.y, z: h.z + uz * 0.4 } }); } }
      // its hands on his shoulders; at the end one of them goes to his head, and wrenches it off
      const rx = uz, rz = -ux, k = smooth((t - C_REACH) / (C_TEAR - C_REACH)), y = smooth((t - C_TEAR) / 0.2);
      for (const a of b.arms) {
        a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6);
        this.reach(a, h, ux, uz, rx, rz, 0.34, 0.08, 0.24, 0.82, 0.26, 0.0);
        if (a === b.arms[0] && k > 0) { a.target.lerp(tv.set(h.x + rx * a.sx * (0.13 + 0.45 * y), h.y + 0.1 + 0.2 * y, h.z + rz * a.sx * (0.13 + 0.45 * y)), k); a.elbow.y += 0.3 * k; }
      }
    }
    if (t > C_TEAR && !e.torn) { e.torn = true; this.headOff.tear(pa, b.handWorld(0, tv)); pa.lightsOut(); }
    if (e.torn && !e.tossed) this.headOff.carry(b.handWorld(0, tv), dt);
    if (t > C_TEAR + 0.2 && !e.tossed) { e.tossed = true; this.headOff.toss(tv.set(-uz * 1.4 - ux * 0.4, 1.3, ux * 1.4 - uz * 0.4)); }
    if (t > C_DROP && !e.held) { e.held = true; pa.taken(); this.letGo(); }
    if (e.held && this.state === 'take') b.bite = damp(b.bite, 0, 6, dt);
    if (t > C_DONE) { b.bite = 0; this.brain.tookHim(); }
  }
  letGo() { const b = this.body; b.headGoal = null; for (const a of b.arms) { a.mode = 'hang'; a.elbow = null; } }
  // an arm round to someone's shoulder, from its own side: out past its face, the elbow wide, and in. at: their eyes;
  // u: from them to it; r: its right. The hand (side, ahead of them, below their eyes), then the elbow the same way
  reach(a, at, ux, uz, rx, rz, hs, ha, hb, es, ea, eb) {
    const s = a.sx; // (its right arm is its right-hand one: crossed over, they'd come across its face)
    a.target.set(at.x + rx * s * hs + ux * ha, at.y - hb, at.z + rz * s * hs + uz * ha);
    (a.elbow = a.elbow || new THREE.Vector3()).set(at.x + rx * s * es + ux * ea, at.y - eb, at.z + rz * s * es + uz * ea);
  }
  // a step on its floor, pushed out of walls and door leaves. A long step (a rush) goes in short pieces, each less
  // than its own width, so it can't come out the far side of a thin door it ran into
  move(dx, dz) {
    const f = this.floor;
    if (!f) { this.pos.x += dx; this.pos.z += dz; return; }
    const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 0.1));
    let x = this.pos.x, z = this.pos.z;
    f.grid.agent = 'monster';
    for (let i = 0; i < n; i++) { const c = f.grid.collide(x + dx / n, z + dz / n, 0.26); x = c[0]; z = c[1]; }
    f.grid.agent = null;
    this.pos.x = x; this.pos.z = z;
  }
  // is anything solid (a wall, a shut or half-shut door) between it and that point
  blockedTo(q) {
    const f = this.floor; if (!f || this.brain.where !== 'floor') return false;
    // (over a gate or a counter it reaches, and in under a half-shut shutter; through a pane of glass or a door it can't)
    const dx = q.x - this.pos.x, dz = q.z - this.pos.z, d = Math.hypot(dx, dz); if (d < 0.05) return false;
    const el = G.world.elev; if (el && (el.playerInside(q) || el.playerInside(this.pos))) return f.grid.losBlocked(this.pos.x, 1.45, this.pos.z, q.x, 1.3, q.z) && f.grid.losBlocked(this.pos.x, 0.6, this.pos.z, q.x, 0.6, q.z); // (into the lift, or out of it)
    f.grid.agent = 'monster'; const at = (y) => !!f.grid.raycast(this.pos.x, y, this.pos.z, dx / d, 0, dz / d, d); const r = at(1.45) && at(0.6); f.grid.agent = null; return r;
  }
  followPath(dt, speed, { stopAt = 0.5, quietDoors = true } = {}) {
    const b = this.body, P = this.path;
    if (!P || this.pi >= P.length) { b.speed = damp(b.speed, 0, 8, dt); return; }
    if (this.waitT > 0) { this.waitT -= dt; b.speed = damp(b.speed, 0, 10, dt); return; }
    let tgt = P[this.pi];
    let dx = tgt[0] - this.pos.x, dz = tgt[1] - this.pos.z, d = Math.hypot(dx, dz);
    while (d < 0.25 && this.pi < P.length - 1) { this.pi++; tgt = P[this.pi]; dx = tgt[0] - this.pos.x; dz = tgt[1] - this.pos.z; d = Math.hypot(dx, dz); }
    const last = this.pi === P.length - 1;
    if (last && d < stopAt) { b.speed = damp(b.speed, 0, 8, dt); return; }
    // doors on the way
    const door = this.doorAhead(dx / (d || 1), dz / (d || 1));
    if (door) {
      // eased open when it's being quiet; in a rush it slams into the door first and then rips it open, so a door
      // you shut behind you buys you a second, and you hear it hit
      const at = { x: door.mid.x, y: (door.y ?? this.pos.y) + 1, z: door.mid.z, door }; b.push = 1; door.monT = G.t;
      if (!quietDoors && !(G.t - (door.hitT ?? -9) < 2.5) && !door.isOpen && (door.openAmt ?? 1) < 0.1) { door.hitT = G.t; door.bump = 0.3; emit('mon:door', { ...at, how: 'bang' }); this.waitT = 0.45; b.speed *= 0.2; return; }
      emit('mon:door', { ...at, how: 'open' });
      G.noiseSrc = 'monster'; door.open(this.pos.x, this.pos.z, quietDoors ? 0.6 : 2.4, quietDoors); G.noiseSrc = null; this.holdOpen(door, quietDoors);
      this.brain.k.opened.add(door); this.brain.k.openedT.set(door, G.t);
      this.waitT = quietDoors ? 0.8 : 0.32;
      this.doorWait = door;
      return;
    }
    // a door it has just opened, still swinging: out of the leaf's way, and through once it's open
    if (this.doorWait) {
      const dw = this.doorWait;
      if ((dw.openAmt ?? 1) < (quietDoors ? 0.75 : 0.55) && Math.hypot(dw.mid.x - this.pos.x, dw.mid.z - this.pos.z) < 1.8 && this.t < 1e9) {
        const pu = dw.collide && dw.collide(this.pos.x, this.pos.z, 0.32);
        if (pu) { this.pos.x += pu[0]; this.pos.z += pu[1]; }
        b.speed = damp(b.speed, 0, 10, dt);
        this.doorWaitT = (this.doorWaitT || 0) + dt;
        if (this.doorWaitT < 3) return;
      }
      if (!quietDoors && dw.isOpen) dw.speed = Math.max(dw.speed || 0, 4.5); // (and as it goes through, its shoulder throws it the rest of the way)
      this.doorWait = null; this.doorWaitT = 0;
    }
    const nd = this.nearDoorway(); b.stoop = damp(b.stoop, nd ? 1 : 0, 7, dt); // (down and in, to fit through a door)
    // it's heavy at speed: it has to come round to a new heading before it can run on, so corners, doorways and
    // dodges cost it ground (a straight is where it gains)
    const T = G.tune || {};
    let cap = speed;
    if (speed > 3 && T.corner !== false) {
      const turn = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      cap = speed * (1 - clamp((turn - 0.25) / 1.2, 0, 0.62));
      if (nd) cap = Math.min(cap, speed * 0.72);
    } else if (speed <= 3) cap = speed * (1 - clamp((Math.abs(angDiff(this.yaw, Math.atan2(dx, dz))) - 0.4) / 1.2, 0, 0.75)); // (and walking it turns first, and then goes: never along sideways)
    // folding itself down under a jammed shutter costs it about what ducking costs you
    if (b.duck > 0.3) cap = Math.min(cap, 2.2);
    const v = b.speed > cap ? damp(b.speed, cap, 7, dt) : Math.min(cap, b.speed + (speed > 3 ? 5.6 - 0.36 * b.speed : 2.4) * dt); // (all that weight takes about a second to get going)
    const st = Math.min(d, v * dt);
    this.move(dx / (d || 1) * st, dz / (d || 1) * st);
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), speed > 3 ? 7.5 : 3.2, dt);
    b.speed = v;
    b.gait = speed > 3 ? 'run' : 'walk';
  }
  doors() {
    const f = this.floor; if (!f) return [];
    const list = f.doors.slice();
    for (const s of STAIRS) { const sd = s.door(this.level); if (sd) list.push(sd); }
    return list;
  }
  doorAhead(nx, nz) {
    for (const d of this.doors()) {
      if (d.isOpen && (Math.abs(d.target) > 0.8 || G.t - (d.monT ?? -9) < 1.5)) continue; // (half open is in its way)
      if (d.lock && (d.monsterOk === false || !d.stairDoor && !(this.floor && this.floor.penned))) continue;
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z;
      const dist = Math.hypot(ox, oz);
      if (dist > 1.4) continue; const to = (ox * nx + oz * nz) / (dist || 1);
      if (to < (dist > 1.05 ? 0.86 : 0.3)) continue; // (its head's a good way out in front of it: it stops short of a door it's going through)
      return d;
    }
    return null;
  }
  // a locked door it has got open (a stair door, or one that had it shut in) doesn't stay open: once it's through, the closer
  // swings the leaf to behind it and the lock catches again. Never on anyone standing in the way of it
  holdOpen(d, quiet = true) { if (d.lock) (this.held || (this.held = new Map())).set(d, { t: 0, side: d.sideOf(this.pos.x, this.pos.z), quiet }); }
  shutBehind(dt) {
    if (!this.held || !this.held.size) return;
    const pa = G.partner, near = (q, r) => q && Math.abs(q.y - d.y) < 1.5 && Math.hypot(q.x - d.mid.x, q.z - d.mid.z) < r; let d;
    for (const [k, h] of this.held) {
      d = k; h.t += dt;
      if (!d.lock || !d.isOpen) { this.held.delete(d); continue; }
      const gone = !near(this.pos, 1.3) && (d.sideOf(this.pos.x, this.pos.z) !== h.side || Math.abs(this.pos.y - d.y) > 1.5);
      if (!gone && h.t < 5 || near(this.pos, 0.8) || near(G.player && G.player.pos, 0.8) || pa && pa.enabled && near(pa.pos, 0.8)) continue;
      G.noiseSrc = 'monster'; d.close(1.1, h.quiet); G.noiseSrc = null; this.brain.k.openedT.set(d, G.t); this.held.delete(d); if (this.floor) this.floor.penned = false;
    }
  }
  nearDoorway() {
    for (const d of this.doors()) if (Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 1.0) return true;
    return false;
  }
  // it has you: your head snapped round to it, its hands on your shoulders, up off the floor to its face, and it
  // screams, its face coming in until it's all there is. Black at the top of that. What it does then (your head,
  // your body let fall) you only hear
  // (in the safe room nothing of it reaches you, whatever else is going on)
  kill() {
    if (this.state === 'kill' || this.state === 'carry') return;
    const p = G.player, sf = p.zone && p.zone.floor && p.zone.floor.safe, den = this.brain.pd.den && this.body.k.den > 0.25 ? this.brain.pd.den : null; if (!den && sf && p.pos.x > sf[0] && p.pos.x < sf[2] && p.pos.z > sf[1] && p.pos.z < sf[3]) return;
    const hid = G.hiding.inside; if (hid && G.hiding.release) G.hiding.release();
    this.brain.onKill('player');
    this.setState('kill', { kind: 'kill' });
    G.state = 'cut';
    G.ui.closeNote();
    p.lockMove = true; p.lockLook = true;
    const b = this.body;
    const e = this.eye(new THREE.Vector3());
    const yaw0 = p.yaw, pitch0 = p.pitch;
    // out of a hiding place: hauled out of it, to where you'd have stood in front of it
    if (hid) { this.enc.drag = { x0: p.pos.x, z0: p.pos.z, e0: p.eye, x: hid.front.x, z: hid.front.z }; e.set(hid.front.x, p.pos.y + 1.55, hid.front.z); }
    const tx = hid ? hid.front.x : p.pos.x, tz = hid ? hid.front.z : p.pos.z, tgtYaw = hid && Math.hypot(this.pos.x - tx, this.pos.z - tz) < 0.3 ? Math.atan2(p.pos.x - tx, p.pos.z - tz) : Math.atan2(-(this.pos.x - tx), -(this.pos.z - tz));
    let t = 0; const c0 = G.cam.position.clone(), fov0 = p.baseFov;
    this.enc.turn = this.openWay(e, tgtYaw); this.enc.dist = this.standOff(e, tgtYaw + this.enc.turn);
    this.enc.up = this.headroom(e.x, e.y, e.z, K_RAISE); this.enc.lift = 0;
    const enc = this.enc; enc.from = this.pos.clone(); enc.where = this.brain.where; if (den) this.haulFrom(den, p.pos, p.eye);
    const pre = enc.pre || 0;
    p.camAnim = (dt) => {
      t += dt;
      // your head wrenched round to it: fast, a touch past, and then held there. Nothing you do has any say in it (this sets
      // the whole of where you look, every frame), and it's worked out from where your eyes are now, not where they were
      const k = clamp(t / 0.2, 0, 1), q = k - 1, kk = 1 + 1.45 * q * q * q + 0.45 * q * q, eyeY = p.pos.y + p.eye + enc.lift;
      // held on its face (the middle of it, not its skull), so the whole face is what you see
      const f = b.faceWorld ? b.faceWorld(new THREE.Vector3()) : b.headWorld(new THREE.Vector3());
      const fx = f.x - p.pos.x, fz = f.z - p.pos.z, fl = Math.hypot(fx, fz) || 1, fy = Math.atan2(-fx, -fz);
      // the way round, picked once: from right behind you it mustn't change its mind half way
      const turn = angDiff(yaw0, fy); if (enc.way === undefined) enc.way = Math.sign(turn) || 1; const by = Math.abs(turn) > 2.6 && Math.sign(turn) !== enc.way ? turn + enc.way * Math.PI * 2 : turn;
      p.yaw = yaw0 + by * kk;
      // and pulled in toward it as you're lifted
      const pull = 0.035 * smooth(t / 0.3), pt = Math.atan2(f.y - eyeY, Math.max(0.05, fl - pull));
      p.pitch = lerp(pitch0, pt, kk);
      // the view closing in on the face, all at once as it screams
      const zoom = 1 - 0.1 * smooth(t / 0.25) - 0.16 * smooth((t - pre - K_ROAR + 0.02) / 0.05), cf = fov0 * zoom; if (Math.abs(G.cam.fov - cf) > 0.01) { G.cam.fov = cf; G.cam.updateProjectionMatrix(); }
      const cam = G.cam, sh = p.shake || 0;
      cam.position.set(p.pos.x + fx / fl * pull, eyeY, p.pos.z + fz / fl * pull); if (k < 1) cam.position.lerp(c0, (1 - k) * (1 - k)); // (from wherever they were: over a panel, a note)
      cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; cam.position.z += (Math.random() - 0.5) * sh;
      cam.rotation.order = 'YXZ';
      cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh * 1.5, p.yaw + (Math.random() - 0.5) * sh * 1.5, (Math.random() - 0.5) * sh + Math.sin(Math.PI * k) * 0.16 * enc.way);
      cam.updateMatrixWorld();
      p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      return true;
    };
    p.vel.set(0, 0); p.shake = 0; p.encShake = 0;
    emit('mon:grab', { who: 'player' }); if (pre) G.audio.play('hit', { vol: 0.6 });
    if (G.director) G.director.onKill();
  }
  doKill(dt) {
    const b = this.body, p = G.player, E = this.enc, t = this.t - (E.pre || 0);
    if (t < 0) { this.haul(p.pos, (y) => { p.eye = y; }, 1.55); p.encShake = 0.02; b.look.copy(this.eye(tv3)); b.lookW = 1; return; }
    b.speed = 0; b.gait = 'run';
    // a jolt with the scream, and then it shakes everything
    p.encShake = t < K_SCREAM ? 0.01 : lerp(0.01, 0.05, clamp((t - K_SCREAM) / (K_BLACK - K_SCREAM), 0, 1));
    E.lift = E.up * smooth((t - K_LIFT) / (K_SCREAM - K_LIFT));
    if (E.drag) { const D = E.drag, k = smooth(t / 0.26); p.pos.x = lerp(D.x0, D.x, k); p.pos.z = lerp(D.z0, D.z, k); p.eye = lerp(D.e0, 1.55, k); }
    const e = this.eye(new THREE.Vector3()); e.y += E.lift;
    let dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z; const d = Math.hypot(dx, dz) || 1;
    // no room for its face where it is (it had you up against a wall): it swings round to where there is
    if (E.turn) { const w = E.turn * Math.min(1, dt * 14), c = Math.cos(w), n = Math.sin(w), x = dx * c + dz * n; dz = dz * c - dx * n; dx = x; E.turn -= w; }
    const ux = dx / d, uz = dz / d;
    this.pos.x = p.pos.x + ux * lerp(d, E.dist, Math.min(1, dt * 22));
    this.pos.z = p.pos.z + uz * lerp(d, E.dist, Math.min(1, dt * 22)); b.closeIn = clamp((1.42 - E.dist) / 0.62, 0, 1);
    this.yaw = Math.atan2(-dx, -dz);
    // its face: held off, shut, while it lifts you; then the jaw goes, and it comes in faster and faster
    const z = clamp((t - K_SCREAM - 0.05) / (K_BLACK - K_SCREAM - 0.17), 0, 1), sc = t > K_SCREAM;
    const goal = e.clone(); goal.x += ux * lerp(0.62, 0.34, z * z); goal.z += uz * lerp(0.62, 0.34, z * z); goal.y -= 0.02;
    if (sc) { goal.x += (Math.random() - 0.5) * 0.02; goal.y += (Math.random() - 0.5) * 0.02; goal.z += (Math.random() - 0.5) * 0.02; }
    b.headGoal = this.headGoalFor(goal, e, b.headGoal || new THREE.Vector3());
    b.bite = lerp(0.9, -1, clamp((t - K_ROAR + 0.02) / 0.05, 0, 1)); // (its jaw goes as the scream does)
    b.tilt = damp(b.tilt, 0.3, 6, dt); b.look.copy(e); b.lookW = 1;
    if (t >= K_ROAR && !E.roar) { E.roar = true; G.audio.blare(); G.audio.setDuck(0, 0.015); p.shake = 0.06; } // (the chase runs straight into it, and only then falls away under it)
    if (sc && !E.screamed) { E.screamed = true; emit('mon:kill', { who: 'player' }); }
    const rx = uz, rz = -ux; // right of the line from it to the player
    // its hands on your shoulders, at the edges of what you can see, its arms coming round from either side
    for (const a of b.arms) {
      a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6);
      this.reach(a, e, ux, uz, rx, rz, 0.33, 0.2, 0.25, 0.85, 1.0, 0.02);
    }
    if (t >= K_BLACK && !E.black) {
      // black. The scream goes on over it, and stops; then you hear yourself dropped
      E.black = true;
      G.ui.fadeBlack(1, 0);
      G.audio.setDuck(0.0, 0.012);
      G.deaths++;
      p.encShake = 0; p.shake = 0;
      this.letGo(); b.bite = 0;
      if (E.where === this.brain.where) this.pos.copy(E.from); // (it leaned in after you, or swung round with you: back on its feet where it stood)
      this.setState('carry', { kind: 'carry', black: true, away: null, blackT: 0 });
    }
  }
  // It has someone while it's down at a low opening (brain.js, doDen): before the rest of it, half a second of getting them out of
  // there and itself up, all in one go. In the opening: dragged out along the floor by the shoulders, and up; out here with it: its
  // head comes out of the hole and round to them. at: where they are; eye: how high their eyes are
  haulFrom(w, at, eye) {
    const E = this.enc, B = this.brain, [q, l] = B.denAt(w, at), inn = q > -0.45, out = inn ? { x: w.cx - w.nx * 0.95, z: w.cz - w.nz * 0.95 } : { x: at.x, z: at.z };
    const a = inn ? Math.atan2(w.nx, w.nz) : Math.atan2(at.x - this.pos.x, at.z - this.pos.z), e = new THREE.Vector3(out.x, this.pos.y + 1.55, out.z); // (a: the way it'll be facing them)
    const turn = this.openWay(e, a); E.turn = 0; E.dist = this.standOff(e, a + turn);
    E.pre = inn ? 0.55 : 0.42; E.haul = { w, inn, x0: at.x, z0: at.z, e0: eye, out, a: a + turn, x: this.pos.x, z: this.pos.z, yaw: this.yaw, l }; E.up = this.headroom(e.x, e.y, e.z, K_RAISE); this.brain.pd.den = null;
  }
  haul(at, setEye, top) {
    const E = this.enc, H = E.haul, b = this.body, O = b.low, u = clamp(this.t / E.pre, 0, 1), s = smooth(u), w = H.w; b.speed = 0; b.gait = 'walk'; b.bite = 0.9 * smooth(u); O.scream = 0; O.claw = 0; O.in = -0.4;
    // them: along the floor and straight out through the opening first, and only then up
    const k = smooth(u / 0.85), y = Math.min(H.e0, 0.8), ey = H.inn ? lerp(lerp(H.e0, y, smooth(u / 0.15)), top, smooth((u - 0.5) / 0.5)) : lerp(H.e0, top, s);
    if (H.inn) { const m = smooth(u / 0.3) * (1 - 0), q0 = (H.x0 - w.cx) * w.nx + (H.z0 - w.cz) * w.nz, qq = lerp(q0, -0.95, k), l = H.l * (1 - m); at.x = w.cx + w.nx * qq + w.nz * l; at.z = w.cz + w.nz * qq - w.nx * l; } setEye(ey);
    // it: back and up, to where it stands with them
    const X = H.out.x - Math.sin(H.a) * E.dist, Z = H.out.z - Math.cos(H.a) * E.dist, g = smooth(H.inn ? u : (u - 0.12) / 0.88); this.pos.x = lerp(H.x, X, g); this.pos.z = lerp(H.z, Z, g);
    this.yaw = H.yaw + angDiff(H.yaw, H.a) * smooth((u - (H.inn ? 0 : 0.2)) / 0.75); b.den = 1 - smooth((u - (H.inn ? 0.12 : 0.02)) / 0.62); // (it rises as it goes: no snap to its feet) O.w = Math.max(0.6, (w.cx - this.pos.x) * w.nx + (w.cz - this.pos.z) * w.nz);
    // its face stays on theirs, and its hands go to their shoulders and don't leave them
    const ux = -Math.sin(H.a), uz = -Math.cos(H.a), e = new THREE.Vector3(at.x, this.pos.y + ey, at.z), h = smooth(H.inn ? u / 0.3 : (u - 0.35) / 0.5);
    if (h > 0) { const goal = tv3.set(e.x + ux * 0.62, e.y - 0.02, e.z + uz * 0.62); const L = this.headGoalFor(goal, e, b.headGoal || new THREE.Vector3()); if (!b.headGoal) { H.h0 = b.pt.head.clone(); b.headGoal = L; } L.lerpVectors(H.h0, L.clone(), h); }
    const rx = uz, rz = -ux, v = smooth(H.inn ? u / 0.2 : (u - 0.3) / 0.45); if (v > 0) for (const a of b.arms) { if (a.mode !== 'ik') { a.mode = 'ik'; b.handWorld(b.arms.indexOf(a), a.t0 = new THREE.Vector3()); } a.grip = Math.min(1, u * 2); this.reach(a, e, ux, uz, rx, rz, 0.33, 0.2, 0.25, 0.85, 1.0, 0.02); a.target.lerpVectors(a.t0, a.target.clone(), v); }
  }
  // Black. A beat of nothing, your head, the rest of you hitting the floor. It's already on its way: if where you'll
  // come back is near, it walks off from there (really walks, only quicker than real time: you're not there to see)
  doCarry(dt) {
    const B = this.brain, E = this.enc, b = this.body, ck = G.checkpoint;
    G.state = 'cut'; b.speed = 0;
    E.blackT += dt;
    if (E.blackT > 0.22 && !E.quiet) { E.quiet = true; G.audio.setDuck(0.06, 0.01); }
    if (E.blackT > 0.3 && !E.tear) { E.tear = true; G.audio.play('tear', { vol: 0.8 }); playTear('bcrunch', { vol: 0.8 }); }
    if (E.blackT > 1.0 && !E.drop) { E.drop = true; G.audio.setDuck(0.8, 0.01); G.audio.play('hit', { vol: 0.8 }); playTear('hknock', { vol: 0.6 }); emit('mon:gone', {}); }
    if (E.drop && !E.off) {
      const far = !(B.where === 'floor' && this.level === (ck.L ?? 0)) || Math.hypot(this.pos.x - ck.x, this.pos.z - ck.z) > 24;
      if (far) E.off = true;
      else {
        if (!E.away) { E.away = this.farFrom(ck); if (!E.away || !B.go(E.away, { speed: 2.6 })) E.off = true; E.simT = 0; B.plan = 'carry'; B.why = 'done with you: off somewhere'; }
        for (let i = 0, n = Math.max(1, Math.round(dt * 30 * 26)); i < n && !E.off; i++) if (!B.walk(1 / 30) || (E.simT += 1 / 30) > 40) E.off = true;
      }
    }
    if (E.blackT > K_BACK && E.off) {
      // you come back at your checkpoint; it goes on its way through the building, knowing nothing of where you are.
      // (Every death goes through G.game.respawn, so a life counter hooks on there.)
      // It keeps clear of where you come back for a little, unless it sees you
      this.carried = true;
      B.afterRespawn(ck);
      G.audio.setDuck(1, 1.5);
      G.game.respawn();
      this.carried = false;
    }
  }
  // somewhere on its floor a long way from p (where you come back), that it can walk to
  farFrom(p) {
    if (this.brain.where !== 'floor' || this.level === null) return { where: 'stair', level: (this.level ?? 0) - 1 };
    const cands = this.candidates(this.level).all; let best = null, bd = 0;
    for (let n = 0; n < 60; n++) { const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue; const d = Math.hypot(c[0] - p.x, c[1] - p.z); if (d > bd) { bd = d; best = c; } }
    return best && { where: 'floor', level: this.level, x: best[0], z: best[1] };
  }
  // you're back (at your checkpoint): it isn't. It's where it was, done with you for now
  onPlayerRespawn(ck) {
    const b = this.body;
    if (!this.active) return;
    b.headGoal = null; b.tilt = 0; for (const a of b.arms) a.mode = 'hang';
    if (this.state === 'kill' || this.state === 'hunt' || this.state === 'take') this.state = 'fed';
    b.bite = 0;
    // it has already gone off: it carries on with that
    if (this.carried) { this.presence = 0; return; }
    this.brain.afterRespawn(ck);
    this.presence = 0;
  }
  // what it adds to the dread, whatever you can hear of it (the sound of it is monstersound's: it listens to the events)
  updateAudio(dt, s) {
    const A = G.audio; if (!A || !A.ok) return; const p = G.player; let pres = 0;
    if (this.active && this.state !== 'kill') {
      const d = this.pos.distanceTo(p.pos), mp = this.brain.myPlace(), pp = placeOf(p.pos, p.zone), near = clamp((14 - d) / 11, 0, 1) * (mp.where === pp.where && mp.level === pp.level ? 1 : 0.3);
      pres = this.brain.plan === 'hunt' ? 1 : near * (this.mode === 'search' ? 0.7 : 0.35);
    }
    if (this.finale && this.finale.cur) pres = 0.5;
    this.presence = damp(this.presence, pres, pres > this.presence ? 0.8 : 0.35, dt); A.setPresence(this.presence);
  }
  finaleStart(variant) {
    this.vanish();
    this.finale = { variant, beats: variant === 'gone' ? BMU.slice(0, 1) : BMU.slice(), i: 0, cur: null, lobby: false };
    this.body.setVariant(variant === 'gone' ? 'slack' : 'grin');
  }
  // every frame of the ride. It's still itself, wherever it really is, until you've set off for good and can't see it
  finaleUpdate(dt, py, away, force = false) {
    if (!this.finale) {
      if (!away || (!force && (this.state === 'kill' || this.state === 'take' || this.state === 'carry' || this.inYourSight()))) return;
      const real = this.active ? this.whereNow() : null;
      this.finaleStart(G.flag('indexOff') ? 'gone' : 'full'); this.finale.real = real;
    }
    const F = this.finale;
    F.py = py;
  }
  updateFinale(dt) {
    const F = this.finale, b = this.body, p = G.player;
    const py = F.py ?? p.pos.y;
    b.look.copy(this.eye(tv2)); b.lookW = 1;
    // One window after another, a floor apart. It's in the next one by the time the deck is 1.9 m over that floor: the head of
    // the window still hides it there, and the last one's sill has all but hidden it above. Sooner, if you aren't looking
    // at either. (One that it missed, because it was still about up here: it isn't there)
    while (F.beats[F.i] !== undefined && py < F.beats[F.i] * 4 + 1.2) F.i++;
    const next = F.beats[F.i], over = next === undefined ? 9 : py - next * 4;
    if (over < 2.8) {
      const seen = (L) => this.view(tv2.set(39.5, L * 4 + 1.7, 0.8)).on;
      if (over <= 1.9 || !((F.cur !== null && seen(F.cur)) || seen(next))) { this.placeBeat(next, F.i); F.cur = next; F.i++; }
    }
    if (F.lobbyOn) this.placeLobbyPose();
    b.root.position.copy(this.pos); b.root.rotation.y = this.yaw;
    if (this.active) b.update(dt, true);
  }
  placeBeat(L, i) {
    const b = this.body, F = this.finale;
    const x = 39.5 + [0.25, -0.55, 0.45, -0.2][i % 4], z = F.variant === 'gone' ? 3.2 : 1.62;
    this.level = L; this.active = true;
    this.pos.set(x, L * 4, z); this.yaw = Math.PI;
    b.place(x, L * 4, z, Math.PI);
    b.show(true); b.speed = 0; b.stoop = 0; b.tilt = [0.1, 0.4, -0.15, 0.28][i % 4];
    b.crouch = i === 2 ? 0.75 : 0;
    b.jaw = F.variant === 'gone' ? 0 : [0.3, 0.5, 0.35, 0.8][i % 4];
    b.headGoal = F.variant === 'gone' ? null : new THREE.Vector3(0, [1.62, 1.72, 1.12, 1.66][i % 4], i === 1 ? 0.72 : 0.80);
    // hands flat on the glass
    for (const a of b.arms) {
      if (F.variant === 'gone' || i === 1) { a.mode = 'hang'; continue; }
      a.mode = 'ik'; a.w = 1; a.grip = 0.15;
      const hh = i === 2 ? 0.95 : 1.45 + a.sx * 0.16;
      a.target.set(x + a.sx * 0.62, L * 4 + hh, 0.66);
      a.pole.set(x + a.sx * 1.2, L * 4 + hh - 0.4, z + 0.1);
    }
    for (let k = 0; k < 5; k++) b.update(0.1, true);
  }
  placeLobbyPose() {
    const b = this.body;
    b.jaw = damp(b.jaw, 1.05, 0.8, G.dt);
  }
  finaleLand() {
    const F = this.finale; if (!F) return;
    if (F.variant === 'gone') { this.vanish(); this.finale = F; F.done = true; return; }
    // the last of it: behind the lobby grille, right where the platform touches down
    const b = this.body;
    this.level = 0; this.active = true;
    this.pos.set(39.35, 0, 1.95); this.yaw = Math.PI;
    b.place(39.35, 0, 1.95, Math.PI); b.show(true);
    b.crouch = 0; b.stoop = 0.1; b.tilt = 0.22; b.jaw = 0.6;
    b.headGoal = new THREE.Vector3(0, 1.64, 0.80);
    for (const a of b.arms) { a.mode = 'ik'; a.w = 1; a.grip = 0.75; a.target.set(39.35 + a.sx * 0.62, 1.4 + a.sx * 0.14, 0.95); a.pole.set(39.35 + a.sx * 1.2, 1.0, 1.9); }
    F.lobbyOn = true;
    G.audio.play('mjaw', { pos: { x: 39.35, y: 2.2, z: 1.4 }, vol: 0.6, delay: 0.6 });
    for (let k = 0; k < 5; k++) b.update(0.1, true);
  }
  finaleOff() { /* it stays where it is. it doesn't follow you out. */ }
  // the run's begun again from the side door with the ride half way down: it's where it was when you set off
  finaleUndo() {
    const R = this.finale && this.finale.real; if (!this.finale) return;
    this.finale = null; this.body.setVariant('grin');
    if (R) this.putBack(R); else { this.vanish(); this.spawned = false; }
  }
  // where it is, to the step; and there again
  whereNow() { return { where: this.brain.where, L: this.level ?? Math.round(this.pos.y / 4), x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw }; }
  putBack(q) {
    const B = this.brain, on = q.where === 'floor';
    B.where = q.where; this.appear(q.L, q.x, q.z, q.yaw, q.y); if (!on) this.level = null;
    B.legs = null; B.k.belief = null; B.setPlan('patrol', 'where it was', { force: true });
  }
  // could you see it now, any of it? (looking up from the ride: the roof's edge hides what's behind it)
  inYourSight() {
    if (!this.active || !this.body.root.visible) return false;
    const e = G.player.eyePos(new THREE.Vector3());
    for (const p of [this.body.headWorld(new THREE.Vector3()).toArray(), ...this.bodyPoints([])]) {
      if (!this.view(tv2.set(p[0], p[1], p[2])).on) continue;
      if (this.level === ROOF && e.y < ROOF_Y && p[2] > 0.05 && e.z < 0 && (p[1] - e.y) / (p[2] - e.z) < (ROOF_Y - e.y) / -e.z) continue;
      return true;
    }
    return false;
  }
}
