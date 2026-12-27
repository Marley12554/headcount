// The thing that walks the building. It decides for itself where to stand so that only its face shows,
// moves only while it isn't being watched, and keeps its distance until it decides not to.
import { BOTTOM_FLOOR, BMU, TOP, ROOF, ROOF_Y , PEOPLE } from '../world/tower.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { HIP } from './body.js';
import { NewBody, FACE_OFF } from './newbody.js';
import { frontToYou } from './leave.js';
import { STAIR as S, STAIRS, nearestStair } from '../world/mapdraw.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';
import { Brain, stairSolid, placeOf, whereabouts, SEES_THROUGH_DOOR_GLASS } from './brain.js';
import { nearLow } from '../world/shutter.js';
import { SHUT } from '../world/grid.js';
import { hookMonsterSteps } from '../game/mstep.js';
import { HeadOff, playTear } from './headoff.js';

const SUBN = 5, SS = 0.2;
// the kill, in seconds from the moment it has you: its hands on your shoulders, up off the floor, the scream with its
// face coming into yours, and black at the top of it. Short on purpose: drawn out, it loses its peak
const K_LIFT = 0.24, K_SCREAM = 0.72, K_BLACK = 1.32, K_BACK = 1.5;
const K_RAISE = 0.42;              // how far it lifts you (less under a low ceiling)
// the same done to Clyde, a little slower to read from outside: then his head off, and the rest of him dropped
const C_LIFT = 0.42, C_SCREAM = 0.95, C_REACH = 1.4, C_TEAR = 1.55, C_DROP = 1.85, C_DONE = 2.35;
const FACE_UP = 0.165;             // face centre above the head joint
const STAND_FACE = HIP + 0.04 + 0.64 + 0.03 + 0.22 + FACE_UP; // ~2.42
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const vv = new THREE.Vector3(), vp = new THREE.Vector3();
const smooth = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
const rand = (a, b) => a + Math.random() * (b - a);

export class Monster {
  constructor(scene) {
    this.body = new NewBody(scene);
    this.active = false; this.level = null; this.state = 'absent'; this.t = 0;
    this.pos = new THREE.Vector3(); this.yaw = 0;
    this.path = null; this.pi = 0; this.repathT = 0;
    this.trail = []; this.trailMode = false; this.ti = 0;
    this.lastKnown = null; this.lostT = 0;
    this.enc = null;               // current encounter data
    this.presence = 0; this.breathV = 0;
    this.stepPhase = 0; this.clickT = 0; this.waitT = 0;
    this.face = new THREE.Vector3();
    this.cands = new Map();
    this.brain = new Brain(this);
    this.spawned = false;
    G.monster = this;
    this.headOff = new HeadOff(scene);
  }
  get floor() { return this.level === null ? null : G.world.floors.get(this.level); }

  // ================= helpers =================
  eye(v = tv) { return G.player.eyePos(v); }
  playerLevel() {
    const p = G.player, L = Math.round(p.pos.y / 4);
    return Math.abs(p.pos.y - L * 4) < 1.7 ? L : null;
  }
  playerOnFloor() { const z = G.player.zone; return z && z.kind === 'floor' ? z.level : null; }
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
  get canSeeAny() { return true; }

  // ================= lifecycle =================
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
    this.trail.length = 0;
    this.presence = 0;
    if (G.audio && G.audio.ok) G.audio.setPresence(0);
    if (this.breath) this.breath.set(0, 0.2);
    this.finale = null; this.prey = null;
    if (G.player) { G.player.fear = 0; }
  }
  // debug: what is it doing
  info() { return { state: this.state, active: this.active, level: this.level, pos: this.pos.toArray().map((v) => +v.toFixed(2)), enc: this.enc && this.enc.kind }; }
  // root-space goal for the head joint that puts the face centre at `face` (world), looking toward `at` (world)
  headGoalFor(face, at, out = new THREE.Vector3()) {
    const b = this.body;
    const fl = b.root.worldToLocal(tv.copy(face));
    const al = b.root.worldToLocal(tv2.copy(at));
    const yaw = Math.atan2(al.x - fl.x, al.z - fl.z);
    const ox = Math.sin(yaw) * FACE_OFF.z, oz = Math.cos(yaw) * FACE_OFF.z;
    return out.set(fl.x - ox, fl.y - FACE_OFF.y, fl.z - oz);
  }
  setState(s, enc) { this.state = s; this.t = 0; if (enc !== undefined) this.enc = enc; }

  // ================= candidate spots =================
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
  hiddenFrom(E, x, y0, z, heights, level) {
    for (const h of heights) { tv2.set(x, y0 + h, z); if (this.clear(E, tv2, level)) return false; }
    return true;
  }
  // a place to stand hidden with the face leaning out into view
  findPeek(level, { dmin = 4, dmax = 14, behind = 0.5 } = {}) {
    const f = G.world.floors.get(level), g = f.grid, y0 = f.y;
    const E = this.eye(new THREE.Vector3());
    const fw = G.player.fwd;
    const list = this.candidates(level).wall;
    const found = [];
    let bestS = -1e9;
    const tries = Math.min(110, list.length);
    for (let n = 0; n < tries; n++) {
      const c = list[(Math.random() * list.length) | 0];
      const dx = c[0] - E.x, dz = c[1] - E.z, d = Math.hypot(dx, dz);
      if (d < dmin || d > dmax) continue;
      const tx = -dx / d, tz = -dz / d;   // toward the player
      if (bestS > 3) break;
      for (const h of [2.25, 1.95, 1.7, 1.3, 1.0]) {
        const cr = h < 1.4 ? 1 : 0;
        const hs = cr ? [0.25, 0.6, h - 0.35] : [0.35, 0.95, 1.5, h - 0.4];
        if (!this.hiddenFrom(E, c[0], y0, c[1], hs, level)) continue;
        for (const sd of [1, -1]) {
          const sx = -tz * sd, sz = tx * sd;
          // the shoulder on the open side must stay hidden too
          tv2.set(c[0] + sx * 0.2, y0 + (cr ? 0.7 : 1.45), c[1] + sz * 0.2);
          if (this.clear(E, tv2, level)) continue;
          for (const lean of [0.3, 0.42, 0.55, 0.7]) {
            const hx = c[0] + sx * lean + tx * 0.1, hz = c[1] + sz * lean + tz * 0.1, hy = y0 + h;
            tv2.set(hx, hy, hz);
            if (!this.clear(E, tv2, level)) continue;
            // the neck mustn't pass through the wall it is leaning round, nor the head sit inside it
            tv3.set(c[0], hy - 0.3, c[1]);
            if (!this.clear(tv3, tv2, level)) continue;
            tv3.set(hx + sx * 0.12, hy, hz + sz * 0.12);
            if (!this.clear(tv2, tv3, level)) continue;
            tv3.set(hx - sx * 0.08, hy + 0.12, hz - sz * 0.08);
            if (!this.clear(tv2, tv3, level)) continue;
            if (g.losBlocked(hx, hy - y0 + 0.2, hz, hx, hy - y0 - 0.2, hz)) continue;
            // score: behind or beside the player, middle distance, not lit
            const ahead = -(tx * fw.x + tz * fw.z); // 1 = straight ahead
            let sc = (1 - ahead) * behind * 4 - Math.abs(d - 7.5) * 0.35 - lean * 1.5 + (h > 2 ? 0.6 : h < 1.4 ? 0.3 : 0) + Math.random() * 1.2;
            tv2.set(hx, hy, hz); if (this.lit(tv2) && !G.flashlight.on) sc -= 3;
            bestS = Math.max(bestS, sc);
            found.push({ sc, x: c[0], z: c[1], y: y0, h, cr, side: [sx, sz], lean, head: new THREE.Vector3(hx, hy, hz), yaw: Math.atan2(tx, tz) });
            break;
          }
        }
      }
    }
    found.sort((a, b) => b.sc - a.sc);
    const out = found.slice(0, 6);
    for (const f of out) f.hand = this.findGrip(f, E, level);
    return out;
  }
  // the edge the head leans round: hook the fingers on it if there is one at hand height
  findGrip(spot, E, level) {
    const hy = spot.y + spot.h - (spot.cr ? 0.25 : 0.42);
    const a = tv2.set(spot.x, hy, spot.z), b = tv3.set(spot.head.x, hy, spot.head.z);
    if (this.clear(E, a, level) || !this.clear(E, b, level)) return null;
    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) {
      const m = (lo + hi) / 2;
      const p = new THREE.Vector3().lerpVectors(a, b, m);
      if (this.clear(E, p, level)) hi = m; else lo = m;
    }
    const p = new THREE.Vector3().lerpVectors(a, b, lo);
    // fingers hook over the edge: a little toward the player of the hidden side
    const toE = new THREE.Vector3(E.x - p.x, 0, E.z - p.z).normalize();
    p.addScaledVector(toE, 0.05);
    return p;
  }
  // somewhere hidden, behind the player, with a way to them
  findHidden(level, { dmin = 8, dmax = 15, behind = 1, needPath = true } = {}) {
    const f = G.world.floors.get(level), g = f.grid, y0 = f.y;
    const E = this.eye(new THREE.Vector3());
    const fw = G.player.fwd;
    const list = this.candidates(level).all;
    let best = null, bestS = -1e9;
    for (let n = 0; n < 70; n++) {
      const c = list[(Math.random() * list.length) | 0];
      const dx = c[0] - E.x, dz = c[1] - E.z, d = Math.hypot(dx, dz);
      if (d < dmin || d > dmax) continue;
      if (!this.hiddenFrom(E, c[0], y0, c[1], [0.4, 1.2, 1.9, 2.45], level)) continue;
      const ahead = (dx * fw.x + dz * fw.z) / d;
      const sc = -ahead * behind * 3 - Math.abs(d - (dmin + dmax) / 2) * 0.2 + Math.random();
      if (sc > bestS) { bestS = sc; best = { x: c[0], z: c[1], y: y0, d }; }
    }
    if (best && needPath) {
      const p = g.findPath(best.x, best.z, G.player.pos.x, G.player.pos.z, 20000);
      if (!p) return null;
      best.path = p;
    }
    return best;
  }
  // a dark spot down a long sight line, out of view for now
  findStand(level) {
    const f = G.world.floors.get(level), y0 = f.y;
    const E = this.eye(new THREE.Vector3());
    const fw = G.player.fwd;
    const list = this.candidates(level).all;
    let best = null, bestS = -1e9;
    for (let n = 0; n < 90; n++) {
      const c = list[(Math.random() * list.length) | 0];
      const dx = c[0] - E.x, dz = c[1] - E.z, d = Math.hypot(dx, dz);
      if (d < 11 || d > 22) continue;
      const ahead = (dx * fw.x + dz * fw.z) / d;
      if (ahead > 0.25) continue; // out of view when it arrives
      tv2.set(c[0], y0 + STAND_FACE, c[1]); if (!this.clear(E, tv2, level)) continue;
      tv2.set(c[0], y0 + 1.3, c[1]); if (!this.clear(E, tv2, level)) continue;
      if (this.lit(tv2.set(c[0], y0 + 1.6, c[1]))) continue;
      const sc = -Math.abs(d - 15) * 0.3 - ahead + Math.random();
      if (sc > bestS) { bestS = sc; best = { x: c[0], z: c[1], y: y0, d, yaw: Math.atan2(-dx, -dz) }; }
    }
    return best;
  }
  // somewhere far from the player to walk off to
  findAway(level) {
    const f = G.world.floors.get(level), y0 = f.y;
    const E = this.eye(new THREE.Vector3());
    const list = this.candidates(level).all;
    let best = null, bestS = -1e9;
    for (let n = 0; n < 50; n++) {
      const c = list[(Math.random() * list.length) | 0];
      const d = Math.hypot(c[0] - E.x, c[1] - E.z);
      const hidden = this.hiddenFrom(E, c[0], y0, c[1], [1.2, 2.2], level);
      // away from them, not past them
      const ax = c[0] - this.pos.x, az = c[1] - this.pos.z, al = Math.hypot(ax, az) || 1;
      const bx = this.pos.x - E.x, bz = this.pos.z - E.z, bl = Math.hypot(bx, bz) || 1;
      const sc = Math.min(d, 20) * 0.2 + (hidden ? 3 : 0) + Math.random() + 3 * (ax * bx + az * bz) / (al * bl);
      if (sc > bestS) { bestS = sc; best = { x: c[0], z: c[1] }; }
    }
    return best;
  }

  // ================= encounters (called by the director) =================
  startPeek(level, opts = {}) {
    const list = this.findPeek(level, opts);
    const E = this.eye(new THREE.Vector3());
    for (const sp of list) {
      this.appear(level, sp.x, sp.z, sp.yaw);
      const b = this.body;
      b.crouch = sp.cr;
      this.setState('peek', { spot: sp, out: 1, noticedT: 0, reaction: null, unseenT: 0, holdT: rand(16, 26), relocate: opts.relocate || 0, kind: 'peek', gasped: false });
      // pose it fully leaned out, then check what actually shows
      for (let i = 0; i < 14; i++) { this.poseLean(1); b.update(0.1, true); }
      let ok = this.canSee(b.headWorld(this.face));
      if (ok) for (const p of this.bodyPoints(this._bp || (this._bp = []))) { if (this.clear(E, tv2.set(p[0], p[1], p[2]))) { ok = false; break; } }
      if (ok && sp.hand) { const hw = b.handWorld(b.arms[0].mode === 'ik' ? 0 : 1); if (hw.distanceTo(sp.hand) > 0.12) sp.hand = null; }
      if (!ok) continue;
      // start hidden and lean out from there
      this.enc.out = 0;
      for (let i = 0; i < 10; i++) { this.poseLean(0); b.update(0.1, true); }
      return true;
    }
    this.vanish();
    return false;
  }
  startCreep(level) {
    const sp = this.findHidden(level, { dmin: 9, dmax: 16 });
    if (!sp) return false;
    this.appear(level, sp.x, sp.z, Math.atan2(G.player.pos.x - sp.x, G.player.pos.z - sp.z));
    this.path = sp.path; this.pi = 1;
    this.setState('creep', { kind: 'creep', noticedT: 0, reaction: null, waitT: 0, closeT: 0, gasped: false, maxT: 70 });
    return true;
  }
  startStand(level) {
    const sp = this.findStand(level);
    if (!sp) return false;
    this.appear(level, sp.x, sp.z, sp.yaw);
    this.setState('stand', { kind: 'stand', noticedT: 0, reaction: null, unseenT: 0, holdT: rand(25, 40), gasped: false });
    return true;
  }
  // it stepped out at you (from a peek, a stand, a creep): from here it's a hunt. `from` only places it, for tests
  startHunt(level, from = null) {
    if (this.state === 'take' && this.enc && !this.enc.held) { this.enc.held = true; this.enc.pa.taken(); }
    if (from) { this.appear(level, from.x, from.z, Math.atan2(G.player.pos.x - from.x, G.player.pos.z - from.z), from.y); this.brain.where = 'floor'; }
    const p = G.player;
    this.brain.believe({ who: 'player', ...whereabouts(p.pos, p.zone), kind: 'seen', vx: p.vel.x, vz: p.vel.y });
    this.brain.huntNow('it decided');
    this.body.jaw = Math.max(this.body.jaw, 0.6);
    if (G.audio) G.audio.play('mjaw', { pos: this.face, vol: 0.8 });
    if (G.director) G.director.onHunt();
    return true;
  }
  // something heard at a place (a knock at a door): it comes to see, from wherever it is
  startInvestigate(level, at) {
    const f = G.world.floors.get(level); if (!f) return false;
    this.brain.heard({ x: at.x, y: f.y, z: at.z, r: 14, kind: 'knock', level, src: null });
    return true;
  }
  // in the stairwell: a face over the rail, floors above (or below), looking down the well
  // leaning out over a mid-landing rail, so the face hangs out in the open well where the main landings
  // above and below can see it
  startWell() {
    const p = G.player, pl = Math.round(p.pos.y / 4);
    const opts = [];
    for (const dL of [2, 3, -2, -3]) { const L = pl + dL; if (L >= BOTTOM_FLOOR && L <= TOP) opts.push(L); }
    if (!opts.length) return false;
    const L = opts[(Math.random() * opts.length) | 0];
    const up = L > pl;
    const y0 = L * 4 + 2;
    const x = rand(S.wx0 + 0.15, S.wx1 - 0.15), z = S.mid - 0.42;
    this.level = null; this.active = true;
    this.pos.set(x, y0, z);
    this.yaw = 0;
    const b = this.body;
    b.place(x, y0, z, 0);
    b.crouch = 0; b.stoop = 0; b.jaw = 0.1; b.speed = 0;
    b.headGoal = new THREE.Vector3(0, up ? 1.25 : 1.45, up ? 0.85 : 0.7);
    b.lookW = 1; b.look.copy(this.eye(tv)); b.pitchMax = 1.5;
    for (const a of b.arms) { a.mode = 'ik'; a.w = 1; a.grip = 0.7; a.target.set(x + a.sx * 0.25, y0 + 1.05, S.mid - 0.02); a.pole.set(x + a.sx * 0.6, y0 + 0.6, z - 0.4); }
    b.show(true);
    for (let i = 0; i < 6; i++) b.update(0.1, true);
    this.setState('well', { kind: 'well', L, y0, up, noticedT: 0, unseenT: 0, holdT: rand(18, 28), gone: false });
    return true;
  }

  // ---- the same scenes, walked to: it is already where it will lean out from (or stand, or creep from) ----
  beginPeek(sp) {
    const b = this.body;
    this.yaw = sp.yaw; b.crouch = sp.cr;
    this.setState('peek', { spot: sp, out: 0, noticedT: 0, reaction: null, unseenT: 0, holdT: rand(16, 26), relocate: 0, kind: 'peek', gasped: false });
    b.speed = 0;
    return true;
  }
  beginStand(sp) {
    this.yaw = sp.yaw;
    this.setState('stand', { kind: 'stand', noticedT: 0, reaction: null, unseenT: 0, holdT: rand(25, 40), gasped: false });
    this.body.speed = 0;
    return true;
  }
  beginCreep() {
    const g = this.floor && this.floor.grid; if (!g) return false;
    const p = G.player.pos, np = g.findPath(this.pos.x, this.pos.z, p.x, p.z, 20000);
    if (!np) return false;
    this.path = np; this.pi = 1;
    this.setState('creep', { kind: 'creep', noticedT: 0, reaction: null, waitT: 0, closeT: 0, gasped: false, maxT: 70 });
    return true;
  }
  // over the rail of the half landing it's on, looking down (or up) the well at you
  beginWell() {
    const p = G.player, up = this.pos.y > p.pos.y;
    const y0 = Math.floor(this.pos.y / 4) * 4 + 2;
    const T = this.brain.stair, x = T.X(clamp(T.X(this.pos.x), S.wx0 + 0.15, S.wx1 - 0.15)), z = T.Z(S.mid - 0.42);
    this.setState('well', { kind: 'well', L: Math.round(y0 / 4), y0, up, tx: x, tz: z, at: false, noticedT: 0, unseenT: 0, holdT: rand(14, 22), gone: false });
    return true;
  }
  wellPose() {
    const e = this.enc, b = this.body, x = this.pos.x, y0 = e.y0, z = this.pos.z, T = this.brain.stair, s = T.s;
    this.yaw = T.turn ? Math.PI : 0;
    b.crouch = 0; b.stoop = 0; b.jaw = 0.1; b.speed = 0;
    b.headGoal = new THREE.Vector3(0, e.up ? 1.25 : 1.45, e.up ? 0.85 : 0.7);
    b.lookW = 1; b.look.copy(this.eye(tv)); b.pitchMax = 1.5;
    for (const a of b.arms) { a.mode = 'ik'; a.w = 1; a.grip = 0.7; a.target.set(x + a.sx * 0.25 * s, y0 + 1.05, T.Z(S.mid - 0.02)); a.pole.set(x + a.sx * 0.6 * s, y0 + 0.6, z - 0.4 * s); }
  }

  // ================= per frame =================
  // which way round from there (yaw, from you to it) there's the room to hold you in front of its face: how far it has to turn
  openWay(e, yaw) {
    const f = this.brain.where === 'floor' && this.floor, S = f && f.grid; if (!S) return 0;
    const room = (a) => { const h = S.raycast(e.x, e.y - f.y, e.z, -Math.sin(a), 0, -Math.cos(a), 1.6); return h ? h.t : 1.6; };
    if (room(yaw) >= 1.1) return 0; let best = 0, br = room(yaw);
    for (const o of [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9]) for (const s of [1, -1]) { const r = room(yaw + o * s); if (r >= 1.1) return o * s; if (r > br + 0.15) { br = r; best = o * s; } }
    return best;
  }
  // its first place: up above, well away from the bay you come in by, before anyone is inside. From then on it only ever walks
  spawn() {
    this.spawned = true;
    const f = G.world && G.world.floors.get(PEOPLE); if (!f) return;
    const c = this.candidates(PEOPLE).all;
    let best = null, bd = -1;
    for (const q of c) { const d = nearestStair(q[0], q[1], PEOPLE).toDoor(q[0], q[1]); if (d > bd) { bd = d; best = q; } }
    if (!best) return;
    this.appear(PEOPLE, best[0], best[1], 0);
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
    // its head and eyes go to what it's paying attention to (see brain.attention); a plan may point them itself after
    { const at = B.attention(tv2); if (at) { b.look.copy(at); b.lookW = 1; } else b.lookW = 0; }
    const s = this.state === 'kill' || this.state === 'take' || this.state === 'carry' ? null : (this.state === 'well' ? this.senseWell() : this.sense());
    const yaw0 = this.yaw, x0 = this.pos.x, z0 = this.pos.z;
    B.update(dt);
    frontToYou(this, s, yaw0, x0, z0, dt);
    switch (this.state) {
      case 'peek': this.doPeek(dt, s); break;
      case 'creep': this.doCreep(dt, s); break;
      case 'stand': this.doStand(dt, s); break;
      case 'well': this.doWell(dt, s); break;
      case 'kill': this.doKill(dt); break;
      case 'take': this.doTake(dt); break;
      case 'carry': this.doCarry(dt); break;
    }
    if (!this.active) { this.updateAudio(dt, null); return; }
    if (s) this.react(dt, s);
    this.solid();
    // the head turns only so far on that neck: past that the body comes round, slowly
    if (b.lookW > 0 && b.speed < 0.3 && !b.headGoal && this.state !== 'kill' && this.state !== 'take' && this.state !== 'well') {
      const want = Math.atan2(b.look.x - this.pos.x, b.look.z - this.pos.z);
      if (Math.abs(angDiff(this.yaw, want)) > 0.85) this.yaw = dampAngle(this.yaw, want, 1.6, dt);
    }
    const still = this.body.speed < 0.05 && (this.state === 'peek' || this.state === 'stand' || this.state === 'creep' || this.state === 'well' || this.state === 'stalk' || this.state === 'ambush');
    b.root.position.copy(this.pos);
    b.root.rotation.y = this.yaw;
    b.update(dt, still);
    // drawn only where it could be seen from where you are (it's still there either way)
    const w = G.world, where = B.where;
    // (going through the stair door or into the shaft it isn't gone the moment its middle is through: what's still this side is)
    const onF = where === 'floor' && !!(w.visLevels && w.visLevels.has(this.level)); if (onF) this.onFloorT = this.t;
    b.root.visible = onF || (where === 'stair' && w.stairSeen(B.stair)) || (where !== 'floor' && this.t - (this.onFloorT ?? -9) < 2.5 && this.t >= (this.onFloorT ?? 0) && !!(w.visLevels && w.visLevels.has(Math.round(this.pos.y / 4))));
    this.updateAudio(dt, s);
  }
  // nothing of it moves: only drawn, if it could be seen from where you are
  rest(dt = 0) {
    const b = this.body, w = G.world, where = this.brain.where; if (!this.active || this.finale) return;
    b.root.position.copy(this.pos); b.root.rotation.y = this.yaw; const v = b.speed; b.speed = 0; b.update(dt, true); b.speed = v;
    b.root.visible = where === 'floor' ? !!(w.visLevels && w.visLevels.has(this.level)) : where === 'stair' ? w.stairSeen(this.brain.stair) : false;
  }
  solid() {
    if (this.state === 'kill' || this.state === 'well' || this.state === 'carry') return;
    const pz = placeOf(G.player.pos, G.player.zone), me = this.brain.myPlace();
    if (pz.where !== me.where || (me.where === 'floor' && pz.level !== me.level)) return;
    const p = G.player.pos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), r = 0.52;
    // touching it is never safe, whatever it was doing
    if (d < r + 0.06 && Math.abs(p.y - this.pos.y) < 1.2 && G.state === 'play' && !this.blockedTo(p)) { this.kill(); return; }
    if (d < r && d > 1e-4) {
      const z = G.player.zone, nx = this.pos.x + dx / d * r, nz = this.pos.z + dz / d * r;
      const c = z && z.collide ? z.collide(nx, nz, G.player.r, p.y) : [nx, nz];
      p.x = c[0]; p.z = c[1];
    }
  }
  // the player's reaction to seeing it: a breath in, a flinch
  react(dt, s) {
    const p = G.player, e = this.enc;
    if (s.noticed && e && !e.gasped && (s.lit || s.d < 5) && s.d < 11) {
      e.gasped = true;
      G.audio.play('gasp', { vol: clamp(1.2 - s.d / 12, 0.35, 1) });
      p.flinch = 1;
      if (G.director) G.director.onNoticed(this.state, s.d);
    }
    const target = s.noticed ? clamp((10 - s.d) / 7, 0.15, 1) : (this.state === 'hunt' ? 0.8 : 0);
    p.fear = damp(p.fear || 0, target, target > (p.fear || 0) ? 3 : 0.6, dt);
  }
  poseLean(out) {
    const e = this.enc, sp = e.spot, b = this.body;
    // the head goal in root space, from straight up (hidden) to the lean-out point
    const hidden = new THREE.Vector3(0, sp.h - FACE_UP, -0.06);
    const lg = this.headGoalFor(sp.head, this.eye(new THREE.Vector3()));
    b.headGoal = hidden.lerp(lg, out);
    b.tilt = damp(b.tilt, -Math.sign(lg.x) * 0.35 * out, 2, G.dt || 0.016);
    const grip = sp.hand && out > 0.55;
    const a = b.arms[lg.x > 0 ? 0 : 1];
    for (const arm of b.arms) arm.mode = 'hang';
    if (grip) {
      a.mode = 'ik'; a.grip = 0.9; a.target.copy(sp.hand);
      a.pole.set(sp.x - sp.side[0] * 0.4, sp.y + sp.h - 1.1, sp.z - sp.side[1] * 0.4);
    }
  }

  // ---- peek ----
  doPeek(dt, s) {
    const e = this.enc;
    this.body.speed = 0;
    if (!e.reaction) {
      // ease out from behind the edge, a little at a time, mostly while not being looked at
      const rate = s.noticed ? 0 : (s.onScreen ? 0.12 : 0.45);
      e.out = Math.min(1, e.out + rate * dt);
      this.poseLean(e.out);
      if (s.bodyVis && !s.faceVis) { this.withdrawFrom(e); return; }
      if (s.noticed) {
        e.noticedT += dt;
        if (e.noticedT > 0.08) e.reaction = this.chooseReaction(s);
      } else {
        e.unseenT += dt;
        if (e.unseenT > e.holdT || this.tooClose(2.6)) e.reaction = { kind: 'withdraw', t: 0, delay: 0 };
      }
      return;
    }
    const r = e.reaction; r.t += dt;
    if (r.kind === 'withdraw') {
      if (r.t < r.delay) return;
      // seen: slowly, its eyes on you till the edge takes them. (You're coming at it, or haven't seen it: quicker)
      e.out = Math.max(0, e.out - dt * (this.tooClose(4) || this.brain.pApproach > 1.6 ? 4.5 : r.slow || s.noticed ? 0.7 : 1.6));
      this.poseLean(e.out);
      if (e.out <= 0) this.goneWhenUnseen(e.relocate < 2 && !s.noticed && Math.random() < 0.5 ? 'relocate' : null);
    } else if (r.kind === 'stare') {
      // hold. perfectly still. when the player has had enough or looks away, it goes
      if (s.noticed) r.watched += dt; else r.away += dt;
      if (r.watched > r.dur) { e.reaction = { kind: 'withdraw', t: 0, delay: 0, slow: true }; return; }
      if (r.away > 1.4) { e.reaction = { kind: 'withdraw', t: 0, delay: 0 }; }
    } else if (r.kind === 'step') {
      // the jaw lets go first
      this.body.jaw = Math.min(1, this.body.jaw + dt * 0.6);
      if (r.t > 0.3 && !r.creaked) { r.creaked = true; G.audio.play('mjaw', { pos: this.face, vol: 0.7 }); }
      if (r.t > r.dur) { this.body.headGoal = null; this.body.crouch = 0; for (const a of this.body.arms) a.mode = 'hang'; this.startHunt(this.level); }
    }
  }
  chooseReaction(s) {
    const D = G.director, bold = D ? D.boldness : 0.2, due = this.brain.due;
    const r = Math.random();
    if (due && bold > 0.45 && r < (bold - 0.3) * 0.55) return { kind: 'step', t: 0, dur: rand(1.6, 3) };
    if (r < 1 - bold * 0.9 && s.d > 5) return { kind: 'withdraw', t: 0, delay: rand(0.12, 0.5) };
    return { kind: 'stare', t: 0, watched: 0, away: 0, dur: rand(2.5, 6) };
  }
  tooClose(r) { return Math.hypot(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z) < r; }
  withdrawFrom(e) { e.reaction = { kind: 'withdraw', t: 0, delay: 0 }; }
  // the scene is over: it decides again from where it stands (it doesn't go anywhere it couldn't walk)
  goneWhenUnseen(then = null) {
    if (this.body.pitchMax > 1.2) this.body.pitchMax = 1.1;
    if (G.director) G.director.onEnd('end');
    this.brain.resume(then === 'relocate' ? 'leaned back; somewhere else next' : 'the scene is over');
  }

  // ---- creep: it moves only while it isn't being watched ----
  doCreep(dt, s) {
    const e = this.enc, b = this.body, p = G.player;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (e.reaction) return this.creepReaction(dt, s);
    if (s.noticed) { e.noticedT += dt; if (e.noticedT > 0.1) { e.reaction = this.chooseReaction(s); e.reaction.fromCreep = true; } b.speed = 0; return; }
    // caught in the corner of an eye: freeze mid-step. Not in a doorway or against a frame, where it stood half
    // in the wall: there it finishes the step into open floor first
    if (s.glimpsed && !this.tight()) { b.speed = 0; return; }
    if (this.t > e.maxT) { this.goneWhenUnseen(); return; }
    if (d < 1.75 || e.closeT > 0) {
      // right behind them. wait. then come closer, and lean in over the shoulder into the edge of their view.
      b.speed = 0;
      e.closeT += dt;
      this.yaw = dampAngle(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 3, dt);
      if (e.closeT > 4.5) {
        // come in behind one shoulder (the side it is already on), then lean round into the edge of their view
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = -fz, rz = fx;
        if (!e.side) {
          const g = this.floor.grid, rel = (this.pos.x - p.pos.x) * rx + (this.pos.z - p.pos.z) * rz;
          const ok = (sd) => { const tx = p.pos.x - fx * 0.8 + rx * 0.5 * sd, tz = p.pos.z - fz * 0.8 + rz * 0.5 * sd; return g.navOk(Math.floor(tx * 5), Math.floor(tz * 5)) && !g.losBlocked(this.pos.x, 1, this.pos.z, tx, 1, tz); };
          const pref = rel >= 0 ? 1 : -1;
          e.side = ok(pref) ? pref : ok(-pref) ? -pref : 2; // 2: no room either side, it only stands there
        }
        if (e.side === 2) { /* stays behind them, breathing */ }
        else {
          const tx = p.pos.x - fx * 0.8 + rx * 0.5 * e.side, tz = p.pos.z - fz * 0.8 + rz * 0.5 * e.side;
          const td = Math.hypot(tx - this.pos.x, tz - this.pos.z);
          if (td > 0.12 && !e.leaning) {
            const st = Math.min(td, 0.4 * dt);
            this.move((tx - this.pos.x) / td * st, (tz - this.pos.z) / td * st);
            b.speed = 0.4;
          } else {
            e.leaning = true;
            const E = this.eye(new THREE.Vector3()), goal = E.clone();
            goal.x += rx * 0.42 * e.side + fx * 0.3; goal.z += rz * 0.42 * e.side + fz * 0.3;
            goal.y -= 0.05;
            // never closer than this to their eye
            const gx = goal.x - E.x, gz = goal.z - E.z, gd = Math.hypot(gx, gz);
            if (gd < 0.46) { goal.x = E.x + gx / gd * 0.46; goal.z = E.z + gz / gd * 0.46; }
            const lg = this.headGoalFor(goal, E);
            if (!b.headGoal) b.headGoal = new THREE.Vector3(0, STAND_FACE - FACE_UP, 0.1);
            b.headGoal.lerp(lg, 1 - Math.exp(-0.5 * dt));
            if (Math.hypot(tx - this.pos.x, tz - this.pos.z) > 0.45) { e.leaning = false; b.headGoal = null; }
          }
        }
      }
      if (e.closeT > 18 || d > 3.2) { b.headGoal = null; this.goneWhenUnseen(); }
      return;
    }
    // follow the path; refresh it as the player moves
    this.repathT -= dt;
    if (this.repathT <= 0 || !this.path) {
      this.repathT = 1.0;
      const g = this.floor.grid;
      const np = g.findPath(this.pos.x, this.pos.z, p.pos.x, p.pos.z, 20000);
      if (np) { this.path = np; this.pi = 1; }
    }
    const sp = d < 6 ? 0.85 : 1.25;
    this.followPath(dt, sp, { stopAt: 1.6, quietDoors: true });
  }
  creepReaction(dt, s) {
    const e = this.enc, r = e.reaction, b = this.body;
    r.t += dt; b.speed = 0;
    if (r.kind === 'withdraw' || r.kind === 'stare') {
      if (s.noticed) r.watched = (r.watched || 0) + dt; else r.away = (r.away || 0) + dt;
      if (r.kind === 'withdraw' && r.t > r.delay + 1.2 || r.watched > (r.dur || 5)) {
        // back away, still facing them, out of the light
        this.goneWhenUnseen();
        return;
      }
      if ((r.away || 0) > 0.6) this.goneWhenUnseen();
    } else if (r.kind === 'step') {
      b.jaw = Math.min(1, b.jaw + dt * 0.7);
      if (r.t > 0.3 && !r.creaked) { r.creaked = true; G.audio.play('mjaw', { pos: this.face, vol: 0.7 }); }
      if (r.t > Math.min(r.dur, 1.4)) { b.headGoal = null; this.startHunt(this.level); this.enc.windup = 0.5; }
    }
  }

  // ---- stand: at the far end of a sight line, in the dark ----
  doStand(dt, s) {
    const e = this.enc, b = this.body;
    b.speed = 0;
    b.tilt = damp(b.tilt, 0.25, 0.5, dt);
    if (!e.reaction) {
      if (s.noticed) { e.noticedT += dt; if (e.noticedT > 0.1) e.reaction = this.chooseReaction(s); }
      else { e.unseenT += dt; if (e.unseenT > e.holdT) this.goneWhenUnseen(); }
      if (this.tooClose(4)) this.goneWhenUnseen();
      return;
    }
    const r = e.reaction; r.t += dt;
    if (r.kind === 'step') {
      b.jaw = Math.min(1, b.jaw + dt * 0.6);
      if (r.t > 0.3 && !r.creaked) { r.creaked = true; G.audio.play('mjaw', { pos: this.face, vol: 0.6 }); }
      if (r.t > r.dur) this.startHunt(this.level);
      return;
    }
    if (s.noticed) r.watched = (r.watched || 0) + dt; else r.away = (r.away || 0) + dt;
    if ((r.watched || 0) > (r.dur || 3)) this.goneWhenUnseen();
    else if ((r.away || 0) > 0.5) this.goneWhenUnseen();
  }

  // the AI partner as prey. Returns true when this frame's hunt was after it. With no partner (or one that
  // isn't on this floor) nothing here runs and the hunt is exactly as before
  partnerSense() {
    const pa = G.partner;
    if (!pa || this.level === null || !pa.huntable(this.level)) return null;
    const dPa = Math.hypot(pa.pos.x - this.pos.x, pa.pos.z - this.pos.z);
    const seePa = dPa < 32 && this.clear(tv.set(this.pos.x, this.pos.y + 2.3, this.pos.z), pa.headPos(tv3), this.level, SEES_THROUGH_DOOR_GLASS);
    let heardPa = false;
    for (const n of G.noises) if (n.src === 'partner' && G.t - n.t < 0.3 && n.level === this.level && Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < n.r) heardPa = true;
    return { pa, dPa, seePa, heardPa };
  }
  takePartner(pa) {
    this.prey = null;
    this.setState('take', { kind: 'take', pa, held: false });
    pa.seized(this);
    if (G.audio) G.audio.play('mjaw', { pos: this.face, vol: 1 });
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
    const e = this.enc, b = this.body, pa = e.pa, t = this.t;
    b.speed = 0; b.gait = 'walk';
    const dx = this.pos.x - pa.pos.x, dz = this.pos.z - pa.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (!e.held) {
      this.pos.x = pa.pos.x + ux * lerp(d, 0.85, Math.min(1, dt * 12));
      this.pos.z = pa.pos.z + uz * lerp(d, 0.85, Math.min(1, dt * 12));
      this.yaw = Math.atan2(-dx, -dz);
      if (e.up === undefined) { const h = pa.headPos(tv3); e.up = this.headroom(h.x, h.y, h.z, K_RAISE); if (G.audio) G.audio.play('hit', { pos: { x: h.x, y: h.y, z: h.z }, vol: 0.5 }); }
      pa.lift = e.up * smooth((t - C_LIFT) / (C_SCREAM - C_LIFT));
    }
    const h = pa.headPos(new THREE.Vector3()); h.y += e.held ? e.up : pa.lift;
    if (t < C_DROP) {
      const sc = t > C_SCREAM ? 1 : 0, near = lerp(0.46, 0.34, clamp((t - C_SCREAM) / 0.3, 0, 1));
      const goal = h.clone(); goal.x += ux * near; goal.z += uz * near; goal.y += 0.06;
      if (sc) { goal.x += (Math.random() - 0.5) * 0.035; goal.y += (Math.random() - 0.5) * 0.035; }
      b.headGoal = this.headGoalFor(goal, h, b.headGoal || new THREE.Vector3());
      b.look.copy(h); b.lookW = 1;
      b.s.bite = sc ? lerp(0.9, -1, clamp((t - C_SCREAM) / 0.08, 0, 1)) : 0.9 * smooth(t / 0.3);
      if (sc && !e.screamed) { e.screamed = true; if (G.audio) { G.audio.play('mjaw', { pos: this.face, vol: 1 }); G.audio.blare({ pos: { x: h.x + ux * 0.4, y: h.y, z: h.z + uz * 0.4 } }); } }
      // its hands on his shoulders; at the end one of them goes to his head, and wrenches it off
      const rx = uz, rz = -ux, k = smooth((t - C_REACH) / (C_TEAR - C_REACH)), y = smooth((t - C_TEAR) / 0.2);
      for (const a of b.arms) {
        a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6);
        this.reach(a, h, ux, uz, rx, rz, 0.34, 0.08, 0.24, 0.82, 0.26, 0.0);
        if (a === b.arms[0] && k > 0) { a.target.lerp(tv.set(h.x + rx * a.sx * (0.13 + 0.45 * y), h.y + 0.1 + 0.2 * y, h.z + rz * a.sx * (0.13 + 0.45 * y)), k); a.elbow.y += 0.3 * k; }
      }
    }
    if (t > C_TEAR && !e.torn) { e.torn = true; if (G.audio) G.audio.blareEnd(); this.headOff.tear(pa, b.handWorld(0, tv)); pa.lightsOut(); }
    if (e.torn && !e.tossed) this.headOff.carry(b.handWorld(0, tv), dt);
    if (t > C_TEAR + 0.2 && !e.tossed) { e.tossed = true; this.headOff.toss(tv.set(-uz * 1.4 - ux * 0.4, 1.3, ux * 1.4 - uz * 0.4)); }
    if (t > C_DROP && !e.held) { e.held = true; pa.taken(); this.letGo(); }
    if (e.held && this.state === 'take') b.s.bite = damp(b.s.bite, 0, 6, dt);
    if (t > C_DONE) { b.s.bite = 0; this.brain.tookHim(); }
  }
  letGo() { const b = this.body; b.headGoal = null; for (const a of b.arms) { a.mode = 'hang'; a.elbow = null; } }
  // an arm round to someone's shoulder, from its own side: out past its face, the elbow wide, and in. at: their eyes;
  // u: from them to it; r: its right. The hand (side, ahead of them, below their eyes), then the elbow the same way
  reach(a, at, ux, uz, rx, rz, hs, ha, hb, es, ea, eb) {
    const s = a.sx; // (its right arm is its right-hand one: crossed over, they'd come across its face)
    a.target.set(at.x + rx * s * hs + ux * ha, at.y - hb, at.z + rz * s * hs + uz * ha);
    (a.elbow = a.elbow || new THREE.Vector3()).set(at.x + rx * s * es + ux * ea, at.y - eb, at.z + rz * s * es + uz * ea);
  }
  // ---- the well ----
  senseWell() {
    const s = this._sw || (this._sw = {});
    const face = this.body.headWorld(this.face);
    const v = this.view(face);
    s.d = v.d; s.ang = v.ang; s.onScreen = v.on;
    // clear sight only straight up/down the open well
    const E = this.eye(tv3);
    let vis = v.on && G.player.zone && G.player.zone.kind === 'stair';
    if (vis) {
      for (let k = 1; k < 28 && vis; k++) {
        const t = k / 28;
        if (stairSolid(lerp(E.x, face.x, t), lerp(E.y, face.y, t), lerp(E.z, face.z, t))) vis = false;
      }
    }
    s.faceVis = vis; s.bodyVis = false; s.glimpsed = vis;
    s.lit = vis ? this.lit(face) : 0;
    s.noticed = vis && (v.ang < 0.2 || (s.lit && v.ang < 0.4));
    return s;
  }
  doWell(dt, s) {
    const e = this.enc, b = this.body;
    if (!e.at) {
      // the last steps to the rail
      const dx = e.tx - this.pos.x, dz = e.tz - this.pos.z, d = Math.hypot(dx, dz);
      this.pos.y = damp(this.pos.y, e.y0, 6, dt);
      if (d > 0.04) { const st = Math.min(d, 0.9 * dt); this.pos.x += dx / d * st; this.pos.z += dz / d * st; this.yaw = dampAngle(this.yaw, this.brain.stair.turn ? Math.PI : 0, 5, dt); b.speed = 0.9; return; }
      e.at = true; this.pos.y = e.y0; this.wellPose();
    }
    // you've come too close, or left the stairs, or looked long enough: it pulls back off the rail, and goes
    // on (it is still on that half landing)
    const p = G.player;
    if (!e.gone && (Math.abs(p.pos.y - e.y0) < 3 || (p.zone && p.zone.kind !== 'stair'))) e.gone = true;
    if (s.noticed && !e.gone) {
      e.noticedT += dt;
      if (e.noticedT > 0.35) e.gone = true;
    } else if (!e.gone) { e.unseenT += dt; if (e.unseenT > e.holdT) e.gone = true; }
    if (!e.gone) return;
    e.goneT = (e.goneT || 0) + dt;
    b.headGoal.z = damp(b.headGoal.z, 0.05, 9, dt);
    b.headGoal.y = damp(b.headGoal.y, STAND_FACE - FACE_UP, 9, dt);
    for (const a of b.arms) a.mode = 'hang';
    if (e.goneT > 0.5) {
      // back from the rail onto the landing, then whatever it was doing
      const T = this.brain.stair, tz = S.mid - 1.0, lz = T.Z(this.pos.z);
      if (lz > tz + 0.05) { this.pos.z = T.Z(Math.max(tz, lz - 0.9 * dt)); b.speed = 0.6; return; }
      b.pitchMax = 1.1; b.headGoal = null;
      this.goneWhenUnseen();
    }
  }

  // ---- movement ----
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
  // is anything solid (a wall, a shut or half-shut door) between it and that point, at body height
  blockedTo(q) {
    const f = this.floor; if (!f || this.brain.where !== 'floor') return false;
    return f.grid.losBlocked(this.pos.x, 0.9, this.pos.z, q.x, 0.9, q.z) || f.grid.losBlocked(this.pos.x, 1.5, this.pos.z, q.x, 1.5, q.z);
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
      if (!quietDoors && G.audio) G.audio.play('bang', { pos: { x: door.mid.x, y: (door.y ?? this.pos.y) + 1, z: door.mid.z }, vol: 1 });
      G.noiseSrc = 'monster'; door.open(this.pos.x, this.pos.z, quietDoors ? 0.45 : 1.15, quietDoors); G.noiseSrc = null; this.holdOpen(door, quietDoors);
      this.brain.k.opened.add(door); this.brain.k.openedT.set(door, G.t);
      this.waitT = quietDoors ? 0.9 : 0.85;
      this.doorWait = door;
      return;
    }
    // a door it has just opened, still swinging: out of the leaf's way, and through once it's open
    if (this.doorWait) {
      const dw = this.doorWait;
      if ((dw.openAmt ?? 1) < 0.8 && Math.hypot(dw.mid.x - this.pos.x, dw.mid.z - this.pos.z) < 1.8 && this.t < 1e9) {
        const pu = dw.collide && dw.collide(this.pos.x, this.pos.z, 0.32);
        if (pu) { this.pos.x += pu[0]; this.pos.z += pu[1]; }
        b.speed = damp(b.speed, 0, 10, dt);
        this.doorWaitT = (this.doorWaitT || 0) + dt;
        if (this.doorWaitT < 3) return;
      }
      this.doorWait = null; this.doorWaitT = 0;
    }
    // stoop under door heads
    b.stoop = damp(b.stoop, this.nearDoorway() ? 0.75 : 0.05, 6, dt);
    // it's heavy at speed: it has to come round to a new heading before it can run on, so corners, doorways and
    // dodges cost it ground (a straight is where it gains)
    const T = G.tune || {};
    let cap = speed;
    if (speed > 2 && T.corner !== false) {
      // (going backwards, its eyes on you: what counts is which way it was going, not which way it's turned)
      const turn = Math.abs(angDiff(G.t - (this.backT ?? -9) < 0.6 ? this.trav ?? this.yaw : this.yaw, Math.atan2(dx, dz)));
      cap = speed * (1 - clamp((turn - 0.2) / 1.1, 0, 0.6));
      if (this.nearDoorway()) cap = Math.min(cap, speed * 0.6);
    }
    // folding itself down under a jammed shutter costs it about what ducking costs you
    if (b.duck > 0.3) cap = Math.min(cap, 2.2);
    const v = damp(b.speed, cap, b.speed > cap ? 9 : 4, dt);
    const st = Math.min(d, v * dt);
    this.move(dx / (d || 1) * st, dz / (d || 1) * st);
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), speed > 2 ? 7 : 4, dt);
    this.trav = G.t - (this.backT ?? -9) < 0.6 ? dampAngle(this.trav ?? this.yaw, Math.atan2(dx, dz), 7, dt) : this.yaw;
    b.speed = v;
    b.gait = speed > 2 ? 'run' : 'walk';
    this.footsteps(dt, speed > 2 ? 1 : 0.12);
  }
  doors() {
    const f = this.floor; if (!f) return [];
    const list = f.doors.slice();
    for (const s of STAIRS) { const sd = s.door(this.level); if (sd) list.push(sd); }
    return list;
  }
  doorAhead(nx, nz) {
    for (const d of this.doors()) {
      if (d.isOpen) continue;
      if (d.lock && (d.monsterOk === false || !d.stairDoor && !(this.floor && this.floor.penned))) continue;
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z;
      const dist = Math.hypot(ox, oz);
      if (dist > 1.05) continue;
      if ((ox * nx + oz * nz) / (dist || 1) < 0.3) continue;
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
  // too close to a wall or a frame to stand there without its shoulders in it
  tight() {
    const g = this.floor && this.floor.grid; if (!g) return false;
    const i = g.si(Math.floor(this.pos.x / SS), Math.floor(this.pos.z / SS));
    return g.clear[i] !== undefined && g.clear[i] < 2.0;
  }
  nearDoorway() {
    for (const d of this.doors()) if (Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 1.0) return true;
    return false;
  }
  footsteps(dt, vol) {
    // each hand and foot sounds as it actually lands (mstep.js); this only says how quietly it's going
    this.stepVol = vol;
    if (this.stepsHooked || (this.stepsHooked = hookMonsterSteps(this, G))) return;
    const ph = this.body.phase, k = Math.floor(ph / Math.PI);
    if (k !== this.stepPhase) {
      this.stepPhase = k;
      const f = this.floor;
      if (f && f.def.monsterSilent) return;
      if (G.audio) G.audio.play('mstep', { pos: { x: this.pos.x, y: this.pos.y + 0.05, z: this.pos.z }, vol, v: vol });
    }
  }

  // ================= death =================
  // it has you: your head snapped round to it, its hands on your shoulders, up off the floor to its face, and it
  // screams, its face coming in until it's all there is. Black at the top of that. What it does then (your head,
  // your body let fall) you only hear
  // (in the safe room nothing of it reaches you, whatever else is going on)
  kill() {
    if (this.state === 'kill') return;
    const p = G.player, sf = p.zone && p.zone.floor && p.zone.floor.safe; if (sf && p.pos.x > sf[0] && p.pos.x < sf[2] && p.pos.z > sf[1] && p.pos.z < sf[3]) return;
    this.brain.onKill('player');
    this.setState('kill', { kind: 'kill' });
    G.state = 'cut';
    G.ui.closeNote();
    p.lockMove = true; p.lockLook = true;
    const b = this.body;
    const e = this.eye(new THREE.Vector3());
    const yaw0 = p.yaw, pitch0 = p.pitch;
    const tgtYaw = Math.atan2(-(this.pos.x - p.pos.x), -(this.pos.z - p.pos.z));
    let t = 0; const c0 = G.cam.position.clone(), fov0 = p.baseFov;
    this.enc.turn = this.openWay(e, tgtYaw);
    this.enc.up = this.headroom(e.x, e.y, e.z, K_RAISE); this.enc.lift = 0;
    const enc = this.enc;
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
      // the view closing in on the face, hard as the scream starts
      const zoom = 1 - 0.1 * smooth(t / 0.25) - 0.16 * smooth((t - K_SCREAM) / 0.12), cf = fov0 * zoom; if (Math.abs(G.cam.fov - cf) > 0.01) { G.cam.fov = cf; G.cam.updateProjectionMatrix(); }
      const cam = G.cam, sh = p.shake || 0;
      cam.position.set(p.pos.x + fx / fl * pull, eyeY, p.pos.z + fz / fl * pull); if (k < 1) cam.position.lerp(c0, (1 - k) * (1 - k)); // (from wherever they were: over a panel, a note)
      cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; cam.position.z += (Math.random() - 0.5) * sh;
      cam.rotation.order = 'YXZ';
      cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh * 1.5, p.yaw + (Math.random() - 0.5) * sh * 1.5, (Math.random() - 0.5) * sh + Math.sin(Math.PI * k) * 0.16 * enc.way);
      cam.updateMatrixWorld();
      p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      return true;
    };
    p.vel.set(0, 0); p.shake = 0.035; p.encShake = 0.03;
    G.audio.play('hit', { vol: 0.6 });
    if (G.director) G.director.onKill();
  }
  doKill(dt) {
    const b = this.body, p = G.player, E = this.enc, t = this.t;
    b.speed = 0; b.gait = 'run';
    // a jolt as it takes hold, steady while it lifts you, and then the scream shakes everything
    p.encShake = t < 0.2 ? 0.03 : t < K_SCREAM ? 0.005 : lerp(0.02, 0.05, clamp((t - K_SCREAM) / (K_BLACK - K_SCREAM), 0, 1));
    E.lift = E.up * smooth((t - K_LIFT) / (K_SCREAM - K_LIFT));
    const e = this.eye(new THREE.Vector3()); e.y += E.lift;
    let dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z; const d = Math.hypot(dx, dz) || 1;
    // no room for its face where it is (it had you up against a wall): it swings round to where there is
    if (E.turn) { const w = E.turn * Math.min(1, dt * 14), c = Math.cos(w), n = Math.sin(w), x = dx * c + dz * n; dz = dz * c - dx * n; dx = x; E.turn -= w; }
    const ux = dx / d, uz = dz / d;
    this.pos.x = p.pos.x + ux * lerp(d, 0.72, Math.min(1, dt * 22));
    this.pos.z = p.pos.z + uz * lerp(d, 0.72, Math.min(1, dt * 22));
    this.yaw = Math.atan2(-dx, -dz);
    // its face: held off, shut, while it lifts you; then the jaw goes, and it comes in faster and faster
    const z = clamp((t - K_SCREAM - 0.05) / (K_BLACK - K_SCREAM - 0.17), 0, 1), sc = t > K_SCREAM;
    const goal = e.clone(); goal.x += ux * lerp(0.6, 0.2, z * z); goal.z += uz * lerp(0.6, 0.2, z * z); goal.y -= 0.02;
    if (sc) { goal.x += (Math.random() - 0.5) * 0.02; goal.y += (Math.random() - 0.5) * 0.02; goal.z += (Math.random() - 0.5) * 0.02; }
    b.headGoal = this.headGoalFor(goal, e, b.headGoal || new THREE.Vector3());
    b.s.bite = sc ? lerp(0.9, -1, clamp((t - K_SCREAM) / 0.08, 0, 1)) : 0.9 * smooth(t / 0.22);
    b.tilt = damp(b.tilt, 0.3, 6, dt);
    if (t > K_SCREAM - 0.3 && !E.creak) { E.creak = true; G.audio.play('mjaw', { pos: this.face, vol: 1.2, dur: 0.2 }); }
    if (t > K_SCREAM - 0.13 && !E.hush) { E.hush = true; G.audio.setDuck(0, 0.02); } // everything stops for a moment
    if (sc && !E.screamed) { E.screamed = true; G.audio.blare(); }
    const rx = uz, rz = -ux; // right of the line from it to the player
    // its hands on your shoulders, at the edges of what you can see, its arms coming round from either side
    for (const a of b.arms) {
      a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6);
      this.reach(a, e, ux, uz, rx, rz, 0.33, 0.2, 0.25, 0.85, 1.0, 0.02);
    }
    if (t >= K_BLACK && !E.black) {
      // black, at the height of the blare: everything else is cut with it, the blare holds on for half a second more
      E.black = true;
      G.ui.fadeBlack(1, 0);
      G.audio.setDuck(0.0, 0.012); G.audio.blareEnd();
      G.deaths++;
      p.encShake = 0; p.shake = 0;
      this.letGo(); b.s.bite = 0;
      this.setState('carry', { kind: 'carry', black: true, away: null, blackT: 0 });
    }
  }
  // ================= after a catch =================
  // Black. A beat of nothing, your head, the rest of you hitting the floor. It's already on its way: if where you'll
  // come back is near, it walks off from there (really walks, only quicker than real time: you're not there to see)
  doCarry(dt) {
    const B = this.brain, E = this.enc, b = this.body, ck = G.checkpoint;
    G.state = 'cut'; b.speed = 0;
    E.blackT += dt;
    if (E.blackT > 0.22 && !E.quiet) { E.quiet = true; G.audio.setDuck(0.8, 0.01); }
    if (E.blackT > 0.3 && !E.tear) { E.tear = true; G.audio.play('tear', { vol: 0.8 }); playTear('bcrunch', { vol: 0.8 }); }
    if (E.blackT > 0.78 && !E.drop) { E.drop = true; G.audio.play('hit', { vol: 0.8 }); playTear('hknock', { vol: 0.6 }); }
    if (E.drop && !E.off) {
      const far = !(B.where === 'floor' && this.level === (ck.L ?? 0)) || Math.hypot(this.pos.x - ck.x, this.pos.z - ck.z) > 24;
      if (far) E.off = true;
      else {
        if (!E.away) { E.away = this.farFrom(ck); if (!E.away || !B.go(E.away, { speed: 2.4 })) E.off = true; E.simT = 0; B.plan = 'carry'; B.why = 'done with you: off somewhere'; }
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
    b.s.bite = 0;
    // it has already gone off: it carries on with that
    if (this.carried) { if (this.breath) this.breath.set(0, 0.2); this.presence = 0; return; }
    this.brain.afterRespawn(ck);
    if (this.breath) this.breath.set(0, 0.2);
    this.presence = 0;
  }

  // ================= audio and dread =================
  updateAudio(dt, s) {
    const A = G.audio; if (!A || !A.ok) return;
    const p = G.player;
    let pres = 0, br = 0;
    if (this.active && this.state !== 'kill') {
      const d = this.pos.distanceTo(p.pos);
      const mp = this.brain.myPlace(), pp = placeOf(p.pos, p.zone);
      const near = clamp((14 - d) / 11, 0, 1) * (mp.where === pp.where && mp.level === pp.level ? 1 : 0.3);
      const aware = this.brain.seeP || this.state === 'peek' || this.state === 'stand' || this.state === 'creep' || this.state === 'stalk' || this.state === 'approach';
      pres = this.state === 'hunt' ? 1 : this.state === 'well' ? 0.35 : near * (this.state === 'creep' ? 0.9 : aware ? 0.6 : 0.25);
      br = clamp((3.8 - d) / 2.6, 0, 1) * (this.state === 'hunt' ? 0.6 : 1);
    }
    if (this.finale && this.finale.cur) pres = 0.5;
    this.presence = damp(this.presence, pres, pres > this.presence ? 0.5 : 0.35, dt);
    A.setPresence(this.presence);
    if (!this.breath && br > 0) this.breath = A.loop('breath', this.face, 0);
    if (this.breath) { this.breath.move(this.face); this.breathV = damp(this.breathV, br * 0.55, 3, dt); this.breath.set(this.breathV, 0.1); }
    // neck clicks when the head turns fast
    this.clickT -= dt;
    if (this.active && this.body.headTurnRate > 2.2 && this.clickT <= 0 && this.state !== 'hunt' && s && s.faceVis) { this.clickT = 1.3; A.play('mclick', { pos: this.face, vol: 0.5 }); }
    // heart
    this.heartT = (this.heartT || 0) - dt;
    if ((p.fear || 0) > 0.45 && this.heartT <= 0) { this.heartT = 1.05 - p.fear * 0.45; A.play('heart', { v: p.fear, vol: 0.8 }); }
  }

  // ================= the way down =================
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
    const x = 39.5 + [0.25, -0.55, 0.45, -0.2][i % 4], z = F.variant === 'gone' ? 3.2 : 1.08;
    this.level = L; this.active = true;
    this.pos.set(x, L * 4, z); this.yaw = Math.PI;
    b.place(x, L * 4, z, Math.PI);
    b.show(true); b.speed = 0; b.stoop = 0; b.tilt = [0.1, 0.4, -0.15, 0.28][i % 4];
    b.crouch = i === 2 ? 0.75 : 0;
    b.jaw = F.variant === 'gone' ? 0 : [0.3, 0.5, 0.35, 0.8][i % 4];
    b.headGoal = F.variant === 'gone' ? null : new THREE.Vector3(0, (i === 2 ? 1.2 : STAND_FACE - FACE_UP - 0.1), 0.35 + (i === 1 ? 0.18 : 0));
    // hands flat on the glass
    for (const a of b.arms) {
      if (F.variant === 'gone' || i === 1) { a.mode = 'hang'; continue; }
      a.mode = 'ik'; a.w = 1; a.grip = 0.15;
      const hh = i === 2 ? 1.05 : 1.75 + a.sx * 0.12;
      a.target.set(x + a.sx * 0.38, L * 4 + hh, 0.66);
      a.pole.set(x + a.sx * 0.9, L * 4 + hh - 0.6, z + 0.3);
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
    this.pos.set(39.35, 0, 1.55); this.yaw = Math.PI;
    b.place(39.35, 0, 1.55, Math.PI); b.show(true);
    b.crouch = 0; b.stoop = 0.1; b.tilt = 0.22; b.jaw = 0.6;
    b.headGoal = new THREE.Vector3(0, STAND_FACE - FACE_UP - 0.15, 0.4);
    for (const a of b.arms) { a.mode = 'ik'; a.w = 1; a.grip = 0.75; a.target.set(39.35 + a.sx * 0.42, 1.55 + a.sx * 0.1, 0.95); a.pole.set(39.35 + a.sx, 1.0, 1.5); }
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
    B.legs = null; B.k.belief = null; B.setPlan('roam', 'where it was', { force: true });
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
