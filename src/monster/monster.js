// The thing that walks the building. It decides for itself where to stand so that only its face shows,
// moves only while it isn't being watched, and keeps its distance until it decides not to.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { Body, HIP, FACE_OFF } from './body.js';
import { STAIR as S } from '../world/mapdraw.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';

const SUBN = 5, SS = 0.2;
// is this point inside the stairwell's concrete (landings, flights, walls)? the well itself is open.
function stairSolid(x, y, z) {
  if (x < S.x0 || x > S.x1 || z < S.z0 || z > S.z1) return true;
  if (x > S.wx0 && x < S.wx1 && z > S.mid && z < S.land) return false;
  const yl = y - Math.floor(y / 4) * 4;
  if (z >= S.land) return yl > 3.76 || yl < 0.02;
  if (z <= S.mid) return yl > 1.76 && yl < 2.02;
  const run = S.land - S.mid;
  const fl = x >= S.wx1 ? 2 * (S.land - z) / run : 2 + 2 * (z - S.mid) / run;
  return (yl > fl - 0.5 && yl < fl + 0.02) || (yl + 4 > fl - 0.5 && yl + 4 < fl + 0.02);
}
const FACE_UP = 0.165;             // face centre above the head joint
const STAND_FACE = HIP + 0.04 + 0.64 + 0.03 + 0.22 + FACE_UP; // ~2.42
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3();
const vv = new THREE.Vector3(), vp = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);

export class Monster {
  constructor(scene) {
    this.body = new Body(scene);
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
    G.monster = this;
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
    if (this.level === null || this.playerLevel() !== this.level) return false;
    return this.clear(this.eye(tv3), pt);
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
    // hips, mid-back, neck base, shoulders: what gives the body away (from the posed rig)
    out.length = 0;
    const b = this.body;
    const h = b.hips.getWorldPosition(new THREE.Vector3()), c = b.chest.getWorldPosition(new THREE.Vector3());
    out.push([h.x, h.y, h.z], [(h.x + c.x) / 2, (h.y + c.y) / 2, (h.z + c.z) / 2], [c.x, c.y - 0.08, c.z]);
    for (const a of b.arms) { const s = a.s.getWorldPosition(tv3); out.push([s.x, s.y, s.z]); }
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
    this.level = level; this.active = true;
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
  reset() {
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
  startHunt(level, from = null) {
    if (this.state === 'take' && this.enc && !this.enc.held) { this.enc.held = true; this.enc.pa.taken(); }
    if (from) {
      this.appear(level, from.x, from.z, Math.atan2(G.player.pos.x - from.x, G.player.pos.z - from.z), from.y);
    }
    this.lastKnown = G.player.pos.clone();
    this.lostT = 0; this.repathT = 0;
    this.setState('hunt', { kind: 'hunt', windup: from ? 0 : 0.8, huntT: 0 });
    this.body.jaw = Math.max(this.body.jaw, 0.6);
    if (G.audio) G.audio.play('mjaw', { pos: this.face, vol: 0.8 });
    if (G.director) G.director.onHunt();
    return true;
  }
  // stand hidden somewhere near a noise and come and look
  startInvestigate(level, at) {
    const f = G.world.floors.get(level); if (!f) return false;
    // a spot it could actually walk from: the same side of every locked door as the noise
    let sp = null, p = null;
    for (let k = 0; k < 6 && !p; k++) {
      sp = this.findHidden(level, { dmin: k < 3 ? 6 : 4, dmax: k < 3 ? 18 : 26, behind: 0.3, needPath: false });
      if (sp) p = f.grid.findPath(sp.x, sp.z, at.x, at.z, 20000);
    }
    if (!p) return false;
    this.appear(level, sp.x, sp.z, 0);
    this.path = p; this.pi = 1;
    this.lastKnown = new THREE.Vector3(at.x, f.y, at.z);
    this.setState('search', { kind: 'search', lookT: 0, walk: 1.1 });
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

  // ================= per frame =================
  update(dt) {
    this.recordTrail();
    if (this.finale) { this.updateFinale(dt); this.updateAudio(dt, null); return; }
    if (!this.active) { this.updateAudio(dt, null); return; }
    this.t += dt;
    const b = this.body;
    b.look.copy(this.eye(tv2));
    // the player left: drop whatever this was (a hunt follows)
    if (this.state !== 'hunt' && this.state !== 'kill' && this.state !== 'take' && this.state !== 'well' && this.level !== null && this.playerLevel() !== this.level) {
      const s0 = this.sense();
      if (!s0.glimpsed) { this.vanish(); this.updateAudio(dt, null); return; }
    }
    const s = this.state === 'kill' || this.state === 'take' ? null : (this.state === 'well' ? this.senseWell() : this.sense());
    switch (this.state) {
      case 'peek': this.doPeek(dt, s); break;
      case 'creep': this.doCreep(dt, s); break;
      case 'stand': this.doStand(dt, s); break;
      case 'hunt': this.doHunt(dt, s); break;
      case 'search': this.doSearch(dt, s); break;
      case 'leave': this.doLeave(dt, s); break;
      case 'watchgone': this.doWatchGone(dt, s); break;
      case 'well': this.doWell(dt, s); break;
      case 'kill': this.doKill(dt); break;
      case 'take': this.doTake(dt); break;
    }
    if (!this.active) { this.updateAudio(dt, null); return; }
    if (s) this.react(dt, s);
    this.solid();
    const still = this.body.speed < 0.05 && (this.state === 'peek' || this.state === 'stand' || this.state === 'creep' || this.state === 'well' || this.state === 'watchgone');
    b.root.position.copy(this.pos);
    b.root.rotation.y = this.yaw;
    b.update(dt, still);
    this.updateAudio(dt, s);
  }
  solid() {
    if (this.state === 'kill' || this.state === 'well' || this.level === null || this.playerLevel() !== this.level) return;
    const p = G.player.pos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), r = 0.52;
    // touching it is never safe, whatever it was doing
    if (d < r + 0.06 && Math.abs(p.y - this.pos.y) < 1.2 && G.state === 'play') { this.kill(); return; }
    if (d < r && d > 1e-4) {
      const z = G.player.zone, nx = this.pos.x + dx / d * r, nz = this.pos.z + dz / d * r;
      const c = z && z.collide ? z.collide(nx, nz, G.player.r, p.y) : [nx, nz];
      p.x = c[0]; p.z = c[1];
    }
  }
  recordTrail() {
    const p = G.player.pos, tr = this.trail, last = tr[tr.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 0.35 || Math.abs(p.y - last.y) > 0.3) {
      const z = G.player.zone;
      tr.push({ x: p.x, y: p.y, z: p.z, kind: z ? z.kind : 'x' });
      if (tr.length > 260) tr.shift();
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
  // leave the scene the moment nobody is looking
  goneWhenUnseen(then = null) {
    this.setState('watchgone', { kind: 'gone', then, unseenT: 0, prevLevel: this.level, relocate: (this.enc && this.enc.relocate) || 0 });
  }
  doWatchGone(dt, s) {
    const e = this.enc;
    this.body.speed = 0;
    if (s.glimpsed) { e.unseenT = 0; return; }
    e.unseenT += dt;
    if (e.unseenT > 0.25) {
      const L = this.level, then = e.then, rel = e.relocate;
      this.vanish();
      if (G.director) G.director.onEnd(then === 'relocate' ? 'relocate' : 'end');
      // a relocation that finds nowhere to stand (or the player has left the floor) ends the visit, so the
      // next one is scheduled. Before, the director stayed held for a visit that never came, for good
      if (then === 'relocate') {
        const ok = L !== null && this.playerOnFloor() === L && this.startPeek(L, { dmin: 3.5, dmax: 10, relocate: rel + 1 });
        if (!ok && G.director) G.director.onEnd('end');
      }
    }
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
        this.setState('leave', { kind: 'leave', backing: true, walk: 0.6 });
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
    if ((r.watched || 0) > (r.dur || 3)) this.setState('leave', { kind: 'leave', backing: false, walk: 0.9 });
    else if ((r.away || 0) > 0.5) this.goneWhenUnseen();
  }

  // ---- hunt ----
  doHunt(dt, s) {
    const e = this.enc, b = this.body, p = G.player;
    e.huntT += dt;
    if (e.windup > 0) { e.windup -= dt; b.speed = 0; b.jaw = Math.min(1, b.jaw + dt); return; }
    b.gait = 'run';
    b.jaw = damp(b.jaw, 0.85, 2, dt);
    const sameLevel = this.level !== null && this.playerLevel() === this.level;
    const seeP = sameLevel && this.clear(tv.set(this.pos.x, this.pos.y + 2.3, this.pos.z), this.eye(tv2)) && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 32;
    // hearing: loud steps nearby give the player away even round corners
    let heard = false;
    for (const n of G.noises) if (n.src !== 'partner' && G.t - n.t < 0.3 && n.level === this.level && Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < n.r) heard = true;
    // the partner, when there is one: it goes after whichever of you it has, the nearer one when it has both
    if (this.huntPartner(dt, seeP, heard)) return;
    if (seeP || heard) { this.lastKnown.copy(p.pos); this.lostT = 0; } else this.lostT += dt;
    // reach
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dh = Math.hypot(dx, dz);
    if (dh < 0.95 && Math.abs(p.pos.y - this.pos.y) < 1.2 && (seeP || dh < 0.7) && G.state === 'play') { this.kill(); return; }
    // the player is on another floor or in the stairs: follow exactly where they went
    const onFloorNav = this.level !== null && this.playerOnFloor() === this.level && !this.trailMode;
    if (!onFloorNav) {
      if (!this.trailMode) this.enterTrail();
      if (this.trailMode) { this.followTrail(dt, 3.6); return; }
    }
    this.huntOn(dt);
  }
  // after what it last knew: give up when it's lost it a while, otherwise head there
  huntOn(dt) {
    const e = this.enc;
    if (this.lostT > 4.5 || e.huntT > 45) {
      this.prey = null;
      this.setState('search', { kind: 'search', lookT: 0, walk: 1.3 });
      this.path = null;
      return;
    }
    this.repathT -= dt;
    if (this.repathT <= 0 || !this.path) {
      this.repathT = 0.35;
      const tgt = this.lastKnown;
      const np = this.floor.grid.findPath(this.pos.x, this.pos.z, tgt.x, tgt.z, 30000);
      if (np) { this.path = np; this.pi = 1; }
    }
    const fl = this.floor;
    this.followPath(dt, fl && fl.level === 20 ? 3.3 : 3.75, { stopAt: 0.5, quietDoors: false });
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
  huntPartner(dt, seeP, heard) {
    const ps = this.partnerSense();
    if (!ps) { if (this.prey) { this.prey = null; this.lostT = Math.max(this.lostT, 1.5); } return false; }
    const { pa, dPa, seePa, heardPa } = ps, p = G.player;
    const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.prey === pa) { if ((seeP || heard) && dP < dPa * 0.6) this.prey = null; }
    else if ((seePa || heardPa) && (!(seeP || heard) || dPa < dP * 0.8)) { this.prey = pa; this.path = null; this.repathT = 0; }
    if (this.prey !== pa) return false;
    if (seePa || heardPa) { this.lastKnown.copy(pa.pos); this.lostT = 0; } else this.lostT += dt;
    // you, right there, are still in reach
    if (dP < 0.95 && Math.abs(p.pos.y - this.pos.y) < 1.2 && seeP && G.state === 'play') { this.kill(); return true; }
    if (dPa < 0.95 && Math.abs(pa.pos.y - this.pos.y) < 1.2 && G.state === 'play') { this.takePartner(pa); return true; }
    this.huntOn(dt);
    return true;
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
    if (this.t > 1.15 && !e.held) {
      e.held = true; pa.taken();
      if (G.audio) G.audio.play('sting', { pos: { x: this.pos.x, y: this.pos.y + 1.5, z: this.pos.z }, vol: 0.45 });
      for (const a of b.arms) a.mode = 'hang';
      b.headGoal = null;
    }
    if (e.held) b.jaw = damp(b.jaw, 0.7, 1.5, dt);
    if (this.t > 2.6) {
      this.lastKnown.copy(G.player.pos); this.lostT = 0;
      this.setState('search', { kind: 'search', lookT: 0, walk: 1.3 });
      this.path = null;
    }
  }
  enterTrail() {
    const tr = this.trail;
    let bi = -1, bd = 3.5;
    for (let i = Math.max(0, tr.length - 200); i < tr.length; i++) {
      const c = tr[i], d = Math.hypot(c.x - this.pos.x, c.z - this.pos.z) + Math.abs(c.y - this.pos.y) * 2;
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi < 0) { this.lostT = 99; return; }
    this.trailMode = true; this.ti = bi;
  }
  followTrail(dt, speed) {
    const tr = this.trail, b = this.body;
    if (this.ti >= tr.length) {
      // caught up with where they are
      this.trailMode = false;
      const L = this.playerOnFloor();
      if (L !== null && Math.abs(this.pos.y - L * 4) < 0.6) { this.level = L; this.path = null; this.repathT = 0; }
      else this.lostT += dt;
      return;
    }
    const c = tr[this.ti];
    if (c.kind !== 'floor' && c.kind !== 'stair') { this.trailMode = false; this.lostT = 99; return; }
    const Lp = this.playerOnFloor();
    if (Lp !== null && c.kind === 'floor' && Math.abs(this.pos.y - Lp * 4) < 0.35) {
      this.trailMode = false; this.level = Lp; this.pos.y = Lp * 4; this.path = null; this.repathT = 0; return;
    }
    const dx = c.x - this.pos.x, dz = c.z - this.pos.z, dy = c.y - this.pos.y, d = Math.hypot(dx, dz, dy);
    if (d < 0.3) { this.ti++; return; }
    const st = Math.min(d, speed * dt);
    this.pos.x += dx / d * st; this.pos.z += dz / d * st; this.pos.y += dy / d * st;
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
    b.speed = speed;
    // which floor is it on now (for doors, sight, the shelving on 8)
    const L = Math.round(this.pos.y / 4);
    this.level = Math.abs(this.pos.y - L * 4) < 0.5 && G.world.floors.has(L) && c.kind === 'floor' ? L : (c.kind === 'floor' ? L : this.level);
    this.stairDoorAhead(speed > 2);
    if (this.level !== null && c.kind === 'floor') {
      const dd = this.doorAhead(dx / (d || 1), dz / (d || 1));
      if (dd) dd.open(this.pos.x, this.pos.z, 1.6, false);
    }
    this.footsteps(dt, speed > 2 ? 1 : 0.2);
    if (G.state !== 'play') return;
    const p = G.player, dh = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (dh < 0.95 && Math.abs(p.pos.y - this.pos.y) < 1.0) this.kill();
  }
  stairDoorAhead(loud) {
    const st = G.world.stair; if (!st) return;
    const L = Math.round(this.pos.y / 4), d = st.door(L);
    if (!d || d.isOpen || d.lock && d.monsterOk === false) return;
    if (Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 1.1 && Math.abs(this.pos.y - L * 4) < 0.6) d.open(this.pos.x, this.pos.z, loud ? 1.5 : 0.5, !loud);
  }

  // ---- search: go to where they were, look around ----
  doSearch(dt, s) {
    const e = this.enc, b = this.body, p = G.player;
    b.gait = 'walk';
    b.jaw = damp(b.jaw, 0.25, 0.8, dt);
    const sameLevel = this.level !== null && this.playerLevel() === this.level;
    if (sameLevel) {
      const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      const sees = this.clear(tv.set(this.pos.x, this.pos.y + 2.3, this.pos.z), this.eye(tv2));
      let heard = false;
      for (const n of G.noises) if (n.src !== 'partner' && G.t - n.t < 0.3 && n.level === this.level && Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < n.r * 0.8) heard = true;
      const lit = G.flashlight.on || this.lit(G.player.pos);
      if (G.director && G.director.canHunt() && ((sees && dP < (lit ? 14 : 6) && (G.player.crouching ? dP < 4 : true)) || heard)) { this.startHunt(this.level); return; }
    }
    {
      const ps = this.partnerSense();
      if (ps && G.director && G.director.canHunt()) {
        const { pa, dPa, seePa } = ps;
        let heardPa = false;
        for (const n of G.noises) if (n.src === 'partner' && G.t - n.t < 0.3 && n.level === this.level && Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < n.r * 0.8) heardPa = true;
        if ((seePa && dPa < (pa.lightOn ? 14 : 6) && (pa.crouching ? dPa < 4 : true)) || heardPa) { this.startHunt(this.level); this.prey = pa; this.lastKnown.copy(pa.pos); return; }
      }
    }
    if (!this.lastKnown || this.level === null) { this.goneWhenUnseen(); return; }
    const dk = Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z);
    if (dk > 0.8 && e.lookT === 0) {
      this.repathT -= dt;
      if (this.repathT <= 0 || !this.path) { this.repathT = 2; const np = this.floor.grid.findPath(this.pos.x, this.pos.z, this.lastKnown.x, this.lastKnown.z, 20000); this.path = np; this.pi = 1; if (!np) e.lookT = 0.01; }
      if (this.path) this.followPath(dt, e.walk || 1.3, { stopAt: 0.6, quietDoors: true });
      if (this.t > 25) e.lookT = 0.01;
      return;
    }
    // look around: the head goes where the body doesn't
    b.speed = 0;
    e.lookT += dt;
    b.lookW = 1;
    const a = this.yaw + Math.sin(e.lookT * 0.9) * 2.2;
    b.look.set(this.pos.x + Math.sin(a) * 4, this.pos.y + 1.6, this.pos.z + Math.cos(a) * 4);
    if (e.lookT > 6) this.setState('leave', { kind: 'leave', backing: false, walk: 1.15 });
  }
  // ---- leave: walk off and go when unseen ----
  doLeave(dt, s) {
    const e = this.enc, b = this.body;
    b.gait = 'walk';
    b.jaw = damp(b.jaw, 0.05, 0.5, dt);
    b.headGoal = null; for (const a of b.arms) a.mode = 'hang';
    b.crouch = damp(b.crouch, 0, 2, dt);
    if (!e.target) {
      this.path = null;
      const P = G.player.pos;
      for (let k = 0; k < 6 && !this.path && this.level !== null; k++) {
        e.target = this.findAway(this.level);
        if (!e.target) break;
        const pth = this.floor.grid.findPath(this.pos.x, this.pos.z, e.target.x, e.target.z, 20000);
        const segD = (a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1e-9, t = clamp(((P.x - a[0]) * vx + (P.z - a[1]) * vz) / l2, 0, 1); return Math.hypot(a[0] + vx * t - P.x, a[1] + vz * t - P.z); };
        const lim = Math.min(1.1, Math.hypot(this.pos.x - P.x, this.pos.z - P.z) - 0.1);
        if (pth && !pth.some((q, i) => i > 0 && segD(pth[i - 1], q) < lim)) { this.path = pth; this.pi = 1; }
      }
      if (!this.path) { e.target = true; this.goneWhenUnseen(); return; }
    }
    const p = G.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (!s.glimpsed && (d > 7 || this.t > 2.5)) { this.vanish(); if (G.director) G.director.onEnd('end'); return; }
    if (this.t > 30) { this.goneWhenUnseen(); return; }
    if (e.backing) {
      // keep the face on them while it goes
      const tgt = this.path && this.path[this.pi];
      if (tgt) {
        const dx = tgt[0] - this.pos.x, dz = tgt[1] - this.pos.z, dd = Math.hypot(dx, dz);
        if (dd < 0.25) this.pi++;
        else { const st = Math.min(dd, (e.walk || 0.6) * dt); this.move(dx / dd * st, dz / dd * st); b.speed = e.walk || 0.6; }
        this.yaw = dampAngle(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 2, dt);
        if (this.pi >= this.path.length) this.goneWhenUnseen();
      }
      return;
    }
    this.followPath(dt, e.walk || 1.1, { stopAt: 0.3, quietDoors: true });
    if (this.path && this.pi >= this.path.length) this.goneWhenUnseen();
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
    const e = this.enc;
    if (G.player.zone && G.player.zone.kind !== 'stair') { if (!s.glimpsed) { this.vanish(); return; } }
    if (!e.gone && Math.abs(G.player.pos.y - e.y0) < 3) { if (!s.glimpsed) { this.vanish(); if (G.director) G.director.onEnd('end'); return; } e.gone = true; }
    if (e.gone) {
      if (!s.glimpsed) { this.vanish(); if (G.director) G.director.onEnd('end'); return; }
      // still in sight: back away from the rail, out of the gap
      const b = this.body;
      e.goneT = (e.goneT || 0) + dt;
      if (e.goneT > 0.6 && this.pos.z > S.z0 + 0.3) { this.pos.z -= 0.7 * dt; b.root.position.z = this.pos.z; b.speed = 0.5; }
      for (const a of b.arms) a.mode = 'hang';
      return;
    }
    if (s.noticed) {
      e.noticedT += dt;
      // it pulls back from the rail the instant it is seen. then it's not there.
      if (e.noticedT > 0.35) {
        const b = this.body;
        b.headGoal.z = damp(b.headGoal.z, 0.05, 9, dt);
        b.headGoal.y = damp(b.headGoal.y, STAND_FACE - FACE_UP, 9, dt);
        for (const a of b.arms) a.mode = 'hang';
        if (e.noticedT > 0.8) e.gone = true;
      }
    } else {
      e.unseenT += dt;
      if (e.unseenT > e.holdT) { this.vanish(); if (G.director) G.director.onEnd('end'); }
    }
  }

  // ---- movement ----
  move(dx, dz) {
    const f = this.floor;
    let x = this.pos.x + dx, z = this.pos.z + dz;
    if (f) { f.grid.agent = 'monster'; const c = f.grid.collide(x, z, 0.26); f.grid.agent = null; x = c[0]; z = c[1]; }
    this.pos.x = x; this.pos.z = z;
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
      door.open(this.pos.x, this.pos.z, quietDoors ? 0.45 : 1.6, quietDoors);
      this.waitT = quietDoors ? 0.9 : 0.25;
      return;
    }
    // stoop under door heads
    b.stoop = damp(b.stoop, this.nearDoorway() ? 0.75 : 0.05, 6, dt);
    const v = damp(b.speed, speed, 4, dt);
    const st = Math.min(d, v * dt);
    this.move(dx / (d || 1) * st, dz / (d || 1) * st);
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), speed > 2 ? 9 : 4, dt);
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
    const ph = this.body.phase, k = Math.floor(ph / Math.PI);
    if (k !== this.stepPhase) {
      this.stepPhase = k;
      const f = this.floor;
      if (f && f.def.monsterSilent) return;
      if (G.audio) G.audio.play('mstep', { pos: { x: this.pos.x, y: this.pos.y + 0.05, z: this.pos.z }, vol, v: vol });
    }
  }

  // ================= death =================
  kill() {
    if (this.state === 'kill') return;
    const p = G.player;
    this.setState('kill', { kind: 'kill' });
    G.state = 'cut';
    G.ui.closeNote();
    p.lockMove = true; p.lockLook = true;
    const b = this.body;
    // turn the player round to it
    const e = this.eye(new THREE.Vector3());
    const yaw0 = p.yaw, pitch0 = p.pitch;
    const tgtYaw = Math.atan2(-(this.pos.x - p.pos.x), -(this.pos.z - p.pos.z));
    let t = 0;
    p.camAnim = (dt) => {
      t += dt;
      const k = clamp(t / 0.22, 0, 1), kk = 1 - (1 - k) * (1 - k);
      p.yaw = yaw0 + angDiff(yaw0, tgtYaw) * kk;
      const f = b.headWorld(new THREE.Vector3());
      const pt = Math.atan2(f.y - e.y, Math.hypot(f.x - e.x, f.z - e.z));
      p.pitch = lerp(pitch0, pt, kk);
      const cam = G.cam;
      cam.position.set(p.pos.x, p.pos.y + p.eye, p.pos.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(p.pitch + (Math.random() - 0.5) * 0.004, p.yaw + (Math.random() - 0.5) * 0.004, 0);
      cam.updateMatrixWorld();
      p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      return true;
    };
    G.audio.play('gasp', { vol: 1 });
    G.audio.play('mjaw', { pos: this.face, vol: 1 });
    if (G.director) G.director.onKill();
  }
  doKill(dt) {
    const b = this.body, p = G.player;
    b.speed = 0; b.gait = 'walk';
    // close the last of the distance, face to face, and open
    const e = this.eye(new THREE.Vector3());
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    const want = 0.95;
    this.pos.x = p.pos.x + dx / d * lerp(d, want, Math.min(1, dt * 6));
    this.pos.z = p.pos.z + dz / d * lerp(d, want, Math.min(1, dt * 6));
    this.yaw = Math.atan2(-dx, -dz);
    const goal = e.clone().addScaledVector(new THREE.Vector3(dx / d, 0, dz / d), 0.34); goal.y -= 0.03;
    b.headGoal = this.headGoalFor(goal, e, b.headGoal && b.headGoal !== goal ? b.headGoal : new THREE.Vector3());
    b.jaw = Math.min(1.2, b.jaw + dt * 1.1);
    b.tilt = damp(b.tilt, 0.3, 2, dt);
    const rx = dz / d, rz = -dx / d; // right of the line from it to the player
    for (const a of b.arms) {
      a.mode = 'ik'; a.grip = Math.min(1, (a.grip || 0) + dt * 2);
      a.target.set(p.pos.x - rx * a.sx * 0.26 + dx / d * 0.05, p.pos.y + 1.35, p.pos.z - rz * a.sx * 0.26 + dz / d * 0.05);
      a.pole.set(this.pos.x - rx * a.sx * 0.8, this.pos.y + 1.2, this.pos.z - rz * a.sx * 0.8);
    }
    if (this.t > 1.05 && !this.enc.black) {
      this.enc.black = true;
      G.ui.fadeBlack(1, 0);
      G.audio.setDuck(0.0, 0.05);
      G.audio.play('sting', { vol: 0.9 });
      G.deaths++;
    }
    if (this.t > 3.4 && !this.enc.respawned) {
      this.enc.respawned = true;
      G.audio.setDuck(1, 1.5);
      G.game.respawn();
    }
  }

  // ================= audio and dread =================
  updateAudio(dt, s) {
    const A = G.audio; if (!A || !A.ok) return;
    const p = G.player;
    let pres = 0, br = 0;
    if (this.active && this.state !== 'kill') {
      const d = this.pos.distanceTo(p.pos);
      const near = clamp((14 - d) / 11, 0, 1);
      pres = this.state === 'hunt' ? 1 : this.state === 'well' ? 0.35 : near * (this.state === 'creep' ? 0.9 : 0.6);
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
