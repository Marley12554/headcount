// The thing that walks the building. It decides for itself where to stand so that only its face shows,
// moves only while it isn't being watched, and keeps its distance until it decides not to.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { HIP } from './body.js';
import { NewBody, FACE_OFF } from './newbody.js';
import { STAIR as S } from '../world/mapdraw.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';
import { Brain, stairSolid, placeOf } from './brain.js';
import { hookMonsterSteps } from '../game/mstep.js';
import { installBite } from './bite.js';

const SUBN = 5, SS = 0.2;
// how long it holds you, face to face, before it goes in and everything goes black
const KILL_HOLD = 1.15;
const FACE_UP = 0.165;             // face centre above the head joint
const STAND_FACE = HIP + 0.04 + 0.64 + 0.03 + 0.22 + FACE_UP; // ~2.42
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const vv = new THREE.Vector3(), vp = new THREE.Vector3();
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
    installBite(this); // the kill: bite at the neck, the head comes off (bite.js)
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
  clear(a, b, level = this.level) {
    const f = G.world.floors.get(level); if (!f) return false;
    return !f.grid.losBlocked(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z);
  }
  // can the player see this world point (ignoring view direction)?
  canSee(pt) {
    const p = G.player, B = this.brain;
    return B.lineClear(this.eye(tv3), placeOf(p.pos, p.zone), pt, B.myPlace());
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
    if (this.cands.has(level)) return this.cands.get(level);
    const f = G.world.floors.get(level), g = f.grid, out = [];
    for (let sz = 1; sz < g.SH - 1; sz += 2) for (let sx = 1; sx < g.SW - 1; sx += 2) {
      const i = g.si(sx, sz);
      if (!g.walk[i]) continue;
      const c = g.clear[i];
      if (c > 2.4 && c < 4.6) out.push([(sx + 0.5) * SS, (sz + 0.5) * SS]);
    }
    // places to stand in the open: room for its shoulders and hanging arms (0.45 m clear all round), so never
    // in a doorway or against a frame, where it stood half inside the wall
    const all = [];
    for (let sz = 1; sz < g.SH - 1; sz += 3) for (let sx = 1; sx < g.SW - 1; sx += 3) { const i = g.si(sx, sz); if (g.walk[i] && g.clear[i] >= 2.3) all.push([(sx + 0.5) * SS, (sz + 0.5) * SS]); }
    const r = { wall: out, all };
    this.cands.set(level, r);
    return r;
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
    this.brain.believe({ who: 'player', ...placeOf(p.pos, p.zone), x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'seen', vx: p.vel.x, vz: p.vel.y });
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
    for (const dL of [2, 3, -2, -3]) { const L = pl + dL; if (L >= -2 && L <= 19) opts.push(L); }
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
    const x = clamp(this.pos.x, S.wx0 + 0.15, S.wx1 - 0.15), z = S.mid - 0.42;
    this.setState('well', { kind: 'well', L: Math.round(y0 / 4), y0, up, tx: x, tz: z, at: false, noticedT: 0, unseenT: 0, holdT: rand(14, 22), gone: false });
    return true;
  }
  wellPose() {
    const e = this.enc, b = this.body, x = this.pos.x, y0 = e.y0, z = this.pos.z;
    this.yaw = 0;
    b.crouch = 0; b.stoop = 0; b.jaw = 0.1; b.speed = 0;
    b.headGoal = new THREE.Vector3(0, e.up ? 1.25 : 1.45, e.up ? 0.85 : 0.7);
    b.lookW = 1; b.look.copy(this.eye(tv)); b.pitchMax = 1.5;
    for (const a of b.arms) { a.mode = 'ik'; a.w = 1; a.grip = 0.7; a.target.set(x + a.sx * 0.25, y0 + 1.05, S.mid - 0.02); a.pole.set(x + a.sx * 0.6, y0 + 0.6, z - 0.4); }
  }

  // ================= per frame =================
  // its first place: low in the building, before anyone is inside. From then on it only ever walks
  spawn() {
    this.spawned = true;
    const f = G.world && G.world.floors.get(-2); if (!f) return;
    const c = this.candidates(-2).all;
    let best = null, bd = -1;
    for (const q of c) { const d = Math.hypot(q[0] - 18.5, q[1] - 20.5); if (d > bd) { bd = d; best = q; } }
    if (!best) return;
    this.appear(-2, best[0], best[1], 0);
    this.brain.where = 'floor';
    this.brain.setPlan('dormant', 'waiting below', { force: true });
  }
  update(dt) {
    if (!this.spawned && G.world && G.world.floors.size && !this.finale) this.spawn();
    if (this.finale) { this.updateFinale(dt); this.updateAudio(dt, null); return; }
    if (!this.active) { this.updateAudio(dt, null); return; }
    this.t += dt;
    const b = this.body, B = this.brain;
    // its head and eyes go to what it's paying attention to (see brain.attention); a plan may point them itself after
    { const at = B.attention(tv2); if (at) { b.look.copy(at); b.lookW = 1; } else b.lookW = 0; }
    const s = this.state === 'kill' || this.state === 'take' || this.state === 'carry' ? null : (this.state === 'well' ? this.senseWell() : this.sense());
    B.update(dt);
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
    b.root.visible = where === 'floor' ? !!(w.visLevels && w.visLevels.has(this.level)) : where === 'stair' ? !!w.stairVis : false;
    this.updateAudio(dt, s);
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
      e.out = Math.max(0, e.out - dt * (r.slow ? 0.7 : 4.5));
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
    const D = G.director, bold = D ? D.boldness : 0.2, canHunt = D ? D.canHunt() : false;
    const r = Math.random();
    if (canHunt && bold > 0.45 && r < (bold - 0.3) * 0.55) return { kind: 'step', t: 0, dur: rand(1.6, 3) };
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
    const seePa = dPa < 32 && this.clear(tv.set(this.pos.x, this.pos.y + 2.3, this.pos.z), pa.headPos(tv3));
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
  // the same as with you: it closes the last of the distance face to face, opens, takes hold. Then the
  // lights in it go out, and it goes back to looking for you
  doTake(dt) {
    const e = this.enc, b = this.body, pa = e.pa;
    b.speed = 0; b.gait = 'walk';
    const h = pa.headPos(new THREE.Vector3());
    const dx = this.pos.x - pa.pos.x, dz = this.pos.z - pa.pos.z, d = Math.hypot(dx, dz) || 1;
    if (!e.held) {
      this.pos.x = pa.pos.x + dx / d * lerp(d, 0.95, Math.min(1, dt * 6));
      this.pos.z = pa.pos.z + dz / d * lerp(d, 0.95, Math.min(1, dt * 6));
      this.yaw = Math.atan2(-dx, -dz);
      const goal = h.clone().addScaledVector(new THREE.Vector3(dx / d, 0, dz / d), 0.34); goal.y -= 0.03;
      b.headGoal = this.headGoalFor(goal, h, b.headGoal && b.headGoal !== goal ? b.headGoal : new THREE.Vector3());
      b.jaw = Math.min(1.2, b.jaw + dt * 1.1);
      b.tilt = damp(b.tilt, 0.3, 2, dt);
      const rx = dz / d, rz = -dx / d;
      for (const a of b.arms) {
        a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 2);
        a.target.set(pa.pos.x - rx * a.sx * 0.24 + dx / d * 0.05, pa.pos.y + 1.3, pa.pos.z - rz * a.sx * 0.24 + dz / d * 0.05);
        a.pole.set(this.pos.x - rx * a.sx * 0.8, this.pos.y + 1.2, this.pos.z - rz * a.sx * 0.8);
      }
    }
    if (this.t > 1.15 && e.bite === undefined) e.bite = (G.catchBite && G.catchBite('partner', this, pa)) || 0;
    if (this.t > 1.15 + (e.bite || 0) && !e.held) {
      e.held = true; pa.taken();
      if (G.audio) G.audio.play('sting', { pos: { x: this.pos.x, y: this.pos.y + 1.5, z: this.pos.z }, vol: 0.45 });
      for (const a of b.arms) a.mode = 'hang';
      b.headGoal = null;
    }
    if (e.held) b.jaw = damp(b.jaw, 0.7, 1.5, dt);
    if (this.t > 2.6 + (e.bite || 0)) {
      b.headGoal = null; for (const a of b.arms) a.mode = 'hang';
      this.brain.setPlan('search', 'it has the robot; the other one was with it', { force: true, from: this.brain.k.belief ? this.brain.k.belief.t : G.t });
    }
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
      if (d > 0.04) { const st = Math.min(d, 0.9 * dt); this.pos.x += dx / d * st; this.pos.z += dz / d * st; this.yaw = dampAngle(this.yaw, 0, 5, dt); b.speed = 0.9; return; }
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
      const tz = S.mid - 1.0;
      if (this.pos.z > tz + 0.05) { this.pos.z = Math.max(tz, this.pos.z - 0.9 * dt); b.speed = 0.6; return; }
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
      G.noiseSrc = 'monster'; door.open(this.pos.x, this.pos.z, quietDoors ? 0.45 : 1.15, quietDoors); G.noiseSrc = null;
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
      const turn = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      cap = speed * (1 - clamp((turn - 0.2) / 1.1, 0, 0.6));
      if (this.nearDoorway()) cap = Math.min(cap, speed * 0.6);
    }
    const v = damp(b.speed, cap, b.speed > cap ? 9 : 4, dt);
    const st = Math.min(d, v * dt);
    this.move(dx / (d || 1) * st, dz / (d || 1) * st);
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), speed > 2 ? 7 : 4, dt);
    b.speed = v;
    b.gait = speed > 2 ? 'run' : 'walk';
    this.footsteps(dt, speed > 2 ? 1 : 0.12);
  }
  doors() {
    const f = this.floor; if (!f) return [];
    const list = f.doors.slice();
    const sd = G.world.stair && G.world.stair.door(this.level);
    if (sd) list.push(sd);
    return list;
  }
  doorAhead(nx, nz) {
    for (const d of this.doors()) {
      if (d.isOpen) continue;
      if (d.lock && d.monsterOk === false) continue;
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z;
      const dist = Math.hypot(ox, oz);
      if (dist > 1.05) continue;
      if ((ox * nx + oz * nz) / (dist || 1) < 0.3) continue;
      return d;
    }
    return null;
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
  // the catch: your head is snapped round to it, the face fills the view, the jaw drops, a shriek, the screen
  // shakes, then black. Fast: under a second from contact to black
  kill() {
    if (this.state === 'kill') return;
    const p = G.player;
    this.brain.onKill('player');
    this.setState('kill', { kind: 'kill' });
    G.state = 'cut';
    G.ui.closeNote();
    p.lockMove = true; p.lockLook = true;
    const b = this.body;
    const e = this.eye(new THREE.Vector3());
    const yaw0 = p.yaw, pitch0 = p.pitch;
    const tgtYaw = Math.atan2(-(this.pos.x - p.pos.x), -(this.pos.z - p.pos.z));
    let t = 0;
    p.camAnim = (dt) => {
      t += dt;
      const k = clamp(t / 0.09, 0, 1), kk = 1 - (1 - k) * (1 - k);
      // held on its face (the middle of it, not its skull), so the whole face is what you see
      const f = b.faceWorld ? b.faceWorld(new THREE.Vector3()) : b.headWorld(new THREE.Vector3());
      const fy = Math.atan2(-(f.x - e.x), -(f.z - e.z));
      p.yaw = yaw0 + angDiff(yaw0, fy) * kk;
      const pt = Math.atan2(f.y - e.y, Math.hypot(f.x - e.x, f.z - e.z));
      p.pitch = lerp(pitch0, pt, kk);
      const cam = G.cam, sh = p.shake || 0;
      cam.position.set(p.pos.x + (Math.random() - 0.5) * sh, p.pos.y + p.eye + (Math.random() - 0.5) * sh, p.pos.z + (Math.random() - 0.5) * sh);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh * 1.5, p.yaw + (Math.random() - 0.5) * sh * 1.5, (Math.random() - 0.5) * sh);
      cam.updateMatrixWorld();
      p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      return true;
    };
    p.shake = 0.035; p.encShake = 0.03;
    G.audio.play('scare', { vol: 1 });
    G.audio.play('mjaw', { pos: this.face, vol: 1 });
    if (G.director) G.director.onKill();
  }
  doKill(dt) {
    const b = this.body, p = G.player;
    b.speed = 0; b.gait = 'run';
    // a jolt as it takes hold, then only a tremble, so you can see what has you
    p.encShake = this.t < 0.25 ? 0.03 : 0.007;
    // the last of the distance in a blink, face to face, the jaw dropping wide: held where its whole face fills
    // most of your view, then, just before the dark, right in
    const e = this.eye(new THREE.Vector3());
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    const want = 0.72;
    this.pos.x = p.pos.x + dx / d * lerp(d, want, Math.min(1, dt * 22));
    this.pos.z = p.pos.z + dz / d * lerp(d, want, Math.min(1, dt * 22));
    this.yaw = Math.atan2(-dx, -dz);
    // the bite: a hook for a kill animation of its own (G.catchBite(who, monster) returns how many seconds it
    // needs before the dark; nothing set, it's the lunge in and black)
    if (this.t >= KILL_HOLD && this.enc.bite === undefined) this.enc.bite = (G.catchBite && G.catchBite('player', this)) || 0;
    const near = this.t < KILL_HOLD ? 0.52 : lerp(0.52, 0.3, clamp((this.t - KILL_HOLD) / 0.12, 0, 1));
    const goal = e.clone().addScaledVector(new THREE.Vector3(dx / d, 0, dz / d), near); goal.y -= 0.02;
    b.headGoal = this.headGoalFor(goal, e, b.headGoal && b.headGoal !== goal ? b.headGoal : new THREE.Vector3());
    b.jaw = Math.min(1.25, b.jaw + dt * 5);
    b.tilt = damp(b.tilt, 0.3, 6, dt);
    const rx = dz / d, rz = -dx / d; // right of the line from it to the player
    // its hands on your shoulders, its arms coming round from either side (never across its own face)
    for (const a of b.arms) {
      a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 6);
      a.target.set(e.x - rx * a.sx * 0.42 - dx / d * 0.05, e.y - 0.25, e.z - rz * a.sx * 0.42 - dz / d * 0.05);
      a.pole.set(this.pos.x - rx * a.sx * 1.3, this.pos.y + 1.6, this.pos.z - rz * a.sx * 1.3);
    }
    if (this.t > KILL_HOLD + 0.13 + (this.enc.bite || 0) && !this.enc.black) {
      this.enc.black = true;
      G.ui.fadeBlack(1, 0);
      G.audio.setDuck(0.0, 0.04);
      G.audio.play('sting', { vol: 0.9 });
      G.deaths++;
    }
    if (this.t > 2.8 + (this.enc.bite || 0) && !this.enc.respawned) {
      this.enc.respawned = true;
      p.encShake = 0; p.shake = 0;
      // it takes you away with it, down to its den, and you come to there. Else you're back at your checkpoint
      if (this.startCarry()) return;
      G.audio.setDuck(1, 1.5);
      G.game.respawn();
    }
  }
  // ================= after a catch: it drags you off to its den =================
  // The bottom basement floor, its far corner from the stairs. It really walks there (down the stairs, through the
  // doors, all of it) while the screen is black, only quicker than real time: you've blacked out
  denSpot() {
    if (this.den !== undefined) return this.den;
    this.den = null;
    const f = G.world.floors.get(-2); if (!f) return null;
    const g = f.grid, cands = this.candidates(-2).wall;
    let best = null, bd = -1;
    for (const c of cands) {
      const d = Math.hypot(c[0] - 17.5, c[1] - 20.7);
      if (d <= bd || d > 40) continue;
      if (!g.findPath(16.5, 20.7, c[0], c[1], 30000)) continue;
      bd = d; best = c;
    }
    if (best) this.den = { L: -2, x: best[0], y: -8, z: best[1] };
    return this.den;
  }
  startCarry() {
    const D = G.director, B = this.brain;
    if ((D && D.finale) || this.finale) return false;
    const den = this.denSpot();
    const go = den && B.go({ where: 'floor', level: -2, x: den.x, z: den.z }, { speed: 2.4, stopAt: 0.6 });
    B.plan = 'carry'; B.why = go ? 'it has you: down to its den' : 'it has you: off somewhere away from where you came in';
    // no way down to its den from here: it still takes you off, away from where you'll come back
    this.setState('carry', { kind: 'carry', simT: 0, dragT: 0, phase: go ? 'go' : 'away' });
    for (const a of this.body.arms) a.mode = 'hang';
    this.body.headGoal = null;
    G.audio.setDuck(0.35, 1);
    return true;
  }
  doCarry(dt) {
    const B = this.brain, b = this.body, E = this.enc;
    G.state = 'cut';
    // the time it takes, squeezed: about sixteen of its seconds to each of yours
    const n = Math.max(1, Math.round(dt * 30 * 16));
    for (let i = 0; i < n; i++) {
      E.simT += 1 / 30;
      if (E.phase === 'go') {
        let moving = B.walk(1 / 30);
        // its way was cut (the lift car sitting in the shaft, say): it works out another, a few times
        if (!moving && !(B.legs && B.arrived()) && (E.tries = (E.tries || 0) + 1) <= 4) moving = B.go({ where: 'floor', level: -2, x: this.den.x, z: this.den.z }, { speed: 2.4, stopAt: 0.6 });
        const there = B.where === 'floor' && this.level === -2 && Math.hypot(this.pos.x - this.den.x, this.pos.z - this.den.z) < 1.5;
        // there, or as far as it could get: it leaves you where it is (in the shaft it finishes the climb first)
        if (there || ((!moving || E.simT > 150) && B.where !== 'shaft')) { E.phase = there ? 'drop' : 'away'; E.dropT = 0; G.audio.play('hit', { vol: 0.35 }); break; }
      } else if (E.phase === 'away') {
        // it couldn't take you far, and that's near where you'll come back: it goes off a good way first
        const ck = G.checkpoint, far = !(B.where === 'floor' && this.level === (ck.L ?? 0)) || Math.hypot(this.pos.x - ck.x, this.pos.z - ck.z) > 24;
        if (!E.away && !far) { E.away = this.farFrom(ck); if (!E.away || !B.go(E.away, { speed: 2.4 })) E.away = 'none'; }
        if (far || E.away === 'none' || !B.walk(1 / 30) || (E.awayT = (E.awayT || 0) + 1 / 30) > 60) { E.phase = 'drop'; E.dropT = 0; break; }
      } else break;
    }
    // what you hear of it, out cold: being dragged, its steps, now and then a knock on a step
    E.dragT -= dt;
    if ((E.phase === 'go' || E.phase === 'away') && E.dragT <= 0) {
      E.dragT = 0.35 + Math.random() * 0.25;
      G.audio.play('mdrag', { vol: 0.5 });
      if (Math.random() < 0.5) G.audio.play('mstep', { vol: 0.35 });
      if (B.where === 'stair' && Math.random() < 0.35) G.audio.play('knock', { vol: 0.25 });
    }
    // there, in the dark: it eats. Then you're back where you came in, and it's down there, busy with what's left
    if (E.phase === 'drop') {
      E.dropT += dt; b.speed = 0;
      E.eatT = (E.eatT ?? 0) - dt;
      if (E.eatT <= 0 && E.dropT < 1.6) { E.eatT = 0.28 + Math.random() * 0.2; G.audio.play(Math.random() < 0.5 ? 'tear' : 'mjaw', { vol: 0.45 }); }
      if (E.dropT > 2.0) this.afterEating();
    }
  }
  // somewhere on its floor a long way from p (where you come back), that it can walk to
  farFrom(p) {
    if (this.brain.where !== 'floor' || this.level === null) return { where: 'stair', level: (this.level ?? 0) - 1 };
    const cands = this.candidates(this.level).all; let best = null, bd = 0;
    for (let n = 0; n < 60; n++) { const c = cands[(Math.random() * cands.length) | 0]; if (!c) continue; const d = Math.hypot(c[0] - p.x, c[1] - p.z); if (d > bd) { bd = d; best = c; } }
    return best && { where: 'floor', level: this.level, x: best[0], z: best[1] };
  }
  // the death done: you come back at your checkpoint (where you came in, or the last landing you reached), it stays
  // where it took you, eating, a good while before it walks the building again. (Every death goes through
  // G.game.respawn, so a life counter hooks on there.)
  afterEating() {
    const B = this.brain;
    this.setState('fed', { kind: 'fed' });
    B.k.belief = null; B.fedUntil = G.t + 40;
    B.setPlan('fed', 'it is eating', { force: true, at: { x: this.pos.x, z: this.pos.z }, eat: true });
    this.carried = true;
    G.audio.setDuck(1, 1.5);
    G.game.respawn();
    this.carried = false;
  }
  // you're back (at your checkpoint): it isn't. It's where it was, done with you for now
  onPlayerRespawn(ck) {
    const b = this.body;
    if (!this.active) return;
    b.headGoal = null; b.tilt = 0; for (const a of b.arms) a.mode = 'hang';
    if (this.state === 'kill' || this.state === 'hunt' || this.state === 'take') this.state = 'fed';
    // it dragged you down here and has already gone off: it carries on with that
    if (this.carried) { this.state = 'fed'; if (this.breath) this.breath.set(0, 0.2); this.presence = 0; return; }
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
    this.finale = { variant, beats: variant === 'gone' ? [18] : [18, 10, 7, 3], i: 0, cur: null, lobby: false };
    this.body.setVariant(variant === 'gone' ? 'slack' : 'grin');
  }
  finaleUpdate(dt, py) {
    if (!this.finale) this.finaleStart(G.flag('indexOff') ? 'gone' : 'full');
    const F = this.finale;
    F.py = py;
  }
  updateFinale(dt) {
    const F = this.finale, b = this.body, p = G.player;
    const py = F.py ?? p.pos.y;
    b.look.copy(this.eye(tv2)); b.lookW = 1;
    // next beat comes up as the platform nears its floor, provided the last one isn't in sight
    const next = F.beats[F.i];
    if (next !== undefined && py < next * 4 + 5.2 && py > next * 4 - 1) {
      const curOn = F.cur !== null && this.view(b.headWorld(this.face)).on && py > F.cur * 4 - 3;
      if (!curOn) { this.placeBeat(next, F.i); F.cur = next; F.i++; }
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
  finaleCancel() { if (this.finale) { this.vanish(); this.finale = null; this.body.setVariant('grin'); } }
}
