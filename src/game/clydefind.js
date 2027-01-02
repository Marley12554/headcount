// Where Clyde thinks you are. He knows it only while he can see you or hear you; after that it's the last place he saw or
// heard you and the way you were going. Following (partner.js, clydefollow.js) works from that, never from where you
// really are. Lost, he goes there, has a look round, tries the places nearby he hasn't seen, and in the end waits, then
// goes and looks again. He isn't told: no walls seen through, no floor plan (clydemap.js).
import { sheetAt } from '../world/drape.js';
import * as THREE from 'three';
import { G } from './state.js';
import { earshot, youReach } from './earshot.js';
import { stairWalk, along, followYou, zkey } from './clydefollow.js';
import { outRoute, wayIn } from './clydeoutside.js';
import { canPass } from './route.js';
import { held } from '../levels/recall.js';

const ev = new THREE.Vector3(), dv = new THREE.Vector3(), hv = new THREE.Vector3();
const ang = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

function sees(pa) {
  const p = G.player, pz = p.zone, mz = pa.zone; if (!pz || !mz || !p.pos) return false;
  if (G.hiding && G.hiding.state === 'in') return false; // (shut away)
  const h = pa.headPos(hv), e = p.eyePos(ev), d = Math.hypot(e.x - h.x, e.z - h.z), dy = Math.abs(p.pos.y - pa.pos.y), off = ang(pa.yaw + (pa.headYaw || 0), Math.atan2(-(e.x - h.x), -(e.z - h.z)));
  if (pz.kind === 'floor' && mz.kind === 'floor') return pz.level === mz.level && d < 30 && (off < 1.75 || d < 3) && !mz.floor.grid.losBlocked(h.x, h.y - mz.floor.y, h.z, e.x, Math.max(0.7, e.y - 0.15 - mz.floor.y), e.z);
  if (pz.kind === 'outside' && mz.kind === 'outside') {
    if (d > 45 || (off > 1.75 && d > 3)) return false;
    dv.set(e.x - h.x, e.y - h.y, e.z - h.z); const l = dv.length() || 1; dv.multiplyScalar(1 / l); const q = G.world.ext.raycast(h, dv, l); return !q || q.t > l - 0.5;
  }
  if (pz.kind === 'stair' && mz.kind === 'stair') return pz.stair === mz.stair && dy < 2.4;
  if (pz.kind === 'stair' && mz.kind === 'floor') return dy < 1 && d < 14 && (off < 1.75 || d < 3) && pa.throughStairDoor(e);
  if (pz.kind === 'floor' && mz.kind === 'stair') { const D = mz.stair.door(pz.level); return dy < 1 && (!D || D.openAmt > 0.3) && mz.stair.toDoor(p.pos.x, p.pos.z) < 6 && mz.stair.toDoor(pa.pos.x, pa.pos.z) < 2.4; }
  if (pz.kind === 'elev' || mz.kind === 'elev') return dy < 0.8 && d < 4 && (pz.kind === mz.kind || (G.world.elev && G.world.elev.doorT > 0.3 && Math.abs((pz.kind === 'elev' ? pa : p).pos.x - 24.5) < 1.6));
  // in at the bay's shutter, or out of it
  const w = G.world.ext && G.world.ext.way;
  if (!w || !w.open || dy > 2) return false;
  return Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 11 && Math.hypot(pa.pos.x - w.x, pa.pos.z - w.z) < 11 && ang(Math.atan2(p.pos.z - w.z, p.pos.x - w.x), Math.atan2(pa.pos.z - w.z, pa.pos.x - w.x)) > 1.9;
}
// where you are, as somebody would go to find you: getting in or out of a hiding place, or in it, that's in front of it. (Inside is solid
// to anyone walking. He'd take the inside for the spot, find no way to it, or one round through the next room, and go and look elsewhere)
export function whereYouAre() { const H = G.hiding, s = H && H.state !== 'out' && H.inside; return s && s.front ? s.front : G.player.pos; }
function put(pa, how, err = 0) {
  const p = G.player, at = whereYouAre(), u = pa.u || (pa.u = {});
  // (heard: roughly there. How far out the guess is changes now and then, not every step)
  if (err && !(u.errT > G.t)) { u.errT = G.t + 1; const a = Math.random() * 6.283; u.ex = Math.cos(a); u.ez = Math.sin(a); }
  u.x = at.x + (err ? u.ex * err : 0); u.z = at.z + (err ? u.ez * err : 0); u.y = p.pos.y; u.zone = p.zone; u.vx = p.vel.x; u.vz = p.vel.y; u.speed = p.speed; u.t = G.t; u.how = how;
  if (how === 'seen') u.seenT = G.t;
}
// The lift setting off from his floor, and he isn't in it and hasn't seen or heard you for a bit: that's you gone in it, or sent for it. It's an
// old winch and a pair of steel doors, you hear it several rooms off. So he goes to it, and sees over its doors where it stopped
// (clydelift.js). He used to look all over the floor you'd left for a minute and more
function heardLift(pa) {
  const e = G.world.elev, on = !!(e && e.moving), was = pa.liftOn, z = pa.zone; pa.liftOn = on;
  if (!on || was !== false || held() || z.kind !== 'floor' || Math.abs(e.y - z.level * 4) > 1.5 || pa.u && G.t - pa.u.t < 2) return;
  if (pa.mode !== 'follow' && !(pa.mode === 'wait' && pa.waitingForYou)) return;
  const at = { x: 24.5, y: z.level * 4 + 1.2, z: 12.6 }; if (earshot(at, z, pa.headPos(hv), z, 85).a < 0.04) return;
  pa.u = { ...(pa.u || {}), x: at.x, y: z.level * 4, z: 15, zone: G.world.elevZone, vx: 0, vz: 0, speed: 0, t: G.t - 2, how: 'guess' }; pa.find = null; pa.path = null;
  if (pa.mode === 'wait') { pa.waitingForYou = false; pa.hideHere = false; pa.setMode('follow'); }
}
// a few times a second
export function noticeYou(pa) {
  const p = G.player; if (!p.zone || !pa.zone) return;
  heardLift(pa);
  if (sees(pa)) { put(pa, 'seen'); return; }
  // your steps: a walk carries round a corner, a run further, creeping hardly at all, standing still not
  const r = p.speed < 0.4 ? 0 : p.crouching ? 4 : p.speed > 2.6 ? 26 : 14; if (!r) return;
  const e = earshot(p.eyePos(ev), p.zone, pa.headPos(hv), pa.zone, r);
  if (e.a > 0.05) put(pa, 'heard', Math.min(4, Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) * (e.muffled ? 0.16 : 0.08)));
}
// you spoke to him, and he heard you: he knows where that came from
export function heardYouSpeak(pa) { if (youReach(pa).a > 0.04) put(pa, 'heard', 0.4); }
// told where you are, outright (tests; not used in play)
export const told = (pa) => put(pa, 'heard');
export const withYou = (pa) => !!pa.u && G.t - pa.u.t < 0.9;

// you, as far as he knows: the real thing while he's looking at you, else someone standing where he thinks you are
export function youAsKnown(pa) {
  const p = G.player, u = pa.u; if (!u || (u.how === 'seen' && G.t - u.t < 0.5)) return p;
  let q = pa.guess; if (!q) { q = pa.guess = Object.create(p); q.pos = new THREE.Vector3(); q.vel = new THREE.Vector2(); for (const k of ['zone', 'speed']) Object.defineProperty(q, k, { value: null, writable: true }); }
  const on = G.t - u.t < 0.9 ? 1 : 0;
  q.pos.set(u.x, u.y, u.z); q.vel.set(u.vx * on, u.vz * on); q.speed = u.speed * on; q.zone = u.zone; return q;
}

// ---------------- lost you ----------------
const start = (pa) => { pa.find = { t: 0, at: false, look: 0, n: 0, stair: false, goal: null }; };
// a spot just clear of the doorway he's standing in: through it the way he was going, else back the way he came
export function offDoorway(pa, ok = null) {
  const d = [...pa.doors()].find((q) => Math.hypot(q.mid.x - pa.pos.x, q.mid.z - pa.pos.z) < 1.1); if (!d) return null;
  const x = d.axis === 'x', fx = -Math.sin(pa.yaw), fz = -Math.cos(pa.yaw), on = Math.sign(x ? fz : fx) || 1, g = pa.kg;
  for (const s of [on, -on]) for (const along of [0.9, -0.9, 0]) for (const r of [1.6, 2.1]) {
    const w = g.nearestWalkable(d.mid.x + (x ? along : s * r), d.mid.z + (x ? s * r : along), 0.4); if (!w) continue;
    const q = { x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 }; if (ok && !ok(q)) continue; if (!pa.nearLeaf(q.x, q.z, 0.4) && Math.hypot(q.x - d.mid.x, q.z - d.mid.z) > 1.3 && g.findPath(pa.pos.x, pa.pos.z, q.x, q.z, 6000)) return q;
  }
  return null;
}
// the nearest place he knows how to get to with a clear look at the spot (null: he can see it from here)
function vantage(pa, u) {
  const g = pa.kg, F = pa.zone.floor.grid, hy = pa.headPos(hv).y - pa.zone.floor.y, blocked = (x, z) => F.losBlocked(x, hy, z, u.x, 1.45, u.z) || F.losBlocked(x, hy, z, u.x, 0.95, u.z); // (stood or crouched)
  if (!blocked(pa.pos.x, pa.pos.z)) return null;
  const C = [];
  for (const r of [0.8, 1.4, 2.1, 3, 4]) for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6 + r, w = g.nearestWalkable(u.x + Math.cos(a) * r, u.z + Math.sin(a) * r, 0.3); if (!w) continue;
    const x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2; if (Math.hypot(x - pa.pos.x, z - pa.pos.z) > 0.6 && !blocked(x, z) && !blocked(x + 0.3, z) && !blocked(x - 0.3, z) && !blocked(x, z + 0.3) && !blocked(x, z - 0.3)) C.push({ x, z, s: Math.hypot(x - pa.pos.x, z - pa.pos.z) + r * 0.5 });
  }
  C.sort((a, b) => a.s - b.s); let best = null, bl = 11; // (a few steps round, not a walk through three rooms)
  for (const c of C.slice(0, 6)) {
    const p = g.findPath(pa.pos.x, pa.pos.z, c.x, c.z, 12000); if (!p || Math.hypot(p[p.length - 1][0] - c.x, p[p.length - 1][1] - c.z) > 0.6) continue;
    let n = 0; for (let k = 1; k < p.length; k++) n += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); if (n < bl) { bl = n; best = c; }
  }
  return best;
}
// it lost you at a hanging sheet: you went through it, so that's where he goes too, and looks from the other side (not from in it)
function beyond(pa, same, u, x, z) {
  if (!same || u.how === 'guess' || pa.zone.kind !== 'floor') return [x, z];
  const s = sheetAt(pa.zone.floor, x, z, 1.3); if (!s) return [x, z];
  const v = s.ax ? u.vz : u.vx, side = Math.abs(v) > 0.25 ? Math.sign(v) : -Math.sign((s.ax ? pa.pos.z : pa.pos.x) - s.c) || 1, at = s.c + side * 1.7, w = pa.kg.nearestWalkable(s.ax ? x : at, s.ax ? at : z, 0.6) || pa.zone.floor.grid.nearestWalkable(s.ax ? x : at, s.ax ? at : z, 0.6);
  return w ? [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2] : [x, z];
}
export function findYou(pa, dt, crouch) {
  const mz = pa.zone, calm = pa.tense < 0.4; if (!mz) return null;
  // not a sign of you yet since he was put here: you can't be far. He looks round about where he is. (He stood there till you came by)
  if (!pa.u) pa.u = { x: pa.pos.x, y: pa.pos.y, z: pa.pos.z, zone: mz, vx: 0, vz: 0, speed: 0, t: G.t - 5, how: 'guess' };
  const u = pa.u;
  if (!pa.find) start(pa);
  const F = pa.find; F.t += dt; pa.lookSweep = 0;
  // long enough: it stays put a while, where you might come back to
  if (F.t > 80) { pa.find = null; pa.setMode('wait'); pa.waitingForYou = true; pa.waitT = 0; if (!pa.apartSaid) { pa.apartSaid = true; pa.say('separated'); } return null; }
  const guess = (x, y, z, zone) => { Object.assign(u, { x, y, z, zone, vx: 0, vz: 0, how: 'guess' }); F.at = false; F.look = 0; F.goal = null; F.step = null; F.stepT = 0; };
  const same = u.zone && zkey(u.zone) === zkey(mz);
  if (!F.at) {
    // to where it last had you, and a step or two on the way you were going
    const lead = u.how === 'guess' ? 0 : 1.1, [x, z] = beyond(pa, same, u, u.x + u.vx * lead, u.z + u.vz * lead), d = Math.hypot(x - pa.pos.x, z - pa.pos.z), there = (ok) => { F.at = true; F.look = F.looked ? 1.1 : 0; F.looked = true; /* (a good look the first time; after that a glance does, or it adds up to him standing about) */ F.miss = ok === false ? (F.miss || 0) + 1 : 0; }; // (miss: no way through to there that he could make out)
    // as near as he could get, but there's a machine, a shelf or the end of a wall between him and the very spot: he looks behind it
    // before he looks anywhere else. (You could stand still two steps from him while he searched the whole floor)
    const look = () => {
      if (u.how !== 'guess' && (F.vanned || 0) < 3 && Math.hypot(u.x - pa.pos.x, u.z - pa.pos.z) > 0.9) { F.vanned = (F.vanned || 0) + 1; const v = vantage(pa, u); if (v) { F.van = v; F.vanT = 0; pa.path = null; return; } }
      there(true);
    };
    if (same && mz.kind === 'floor' && F.van) { // (round to where he can see the spot)
      const v = F.van; if (Math.hypot(v.x - pa.pos.x, v.z - pa.pos.z) < 0.45 || (F.vanT += dt) > 9) { F.van = null; look(); return null; }
      return pa.pathTo(v.x, v.z, dt, { crouch, stop: 0.35, exact: true, onArrive: () => { F.van = null; look(); } });
    }
    if (same && mz.kind === 'floor') return pa.pathTo(x, z, dt, { run: calm && d > 3, crouch, stop: x !== u.x + u.vx * lead || z !== u.z + u.vz * lead ? 0.4 : 0.9, onArrive: (ok) => (ok === false ? there(false) : look()) });
    if (same && mz.kind === 'outside') { if (d < 1.2 || F.t > 40) { there(); return null; } return outRoute(pa, x, z, dt, { run: calm && d > 3, crouch, stop: 1 }); }
    if (same && mz.kind === 'stair') { const st = mz.stair, me = along(st, pa.pos.x, pa.pos.y, pa.pos.z), to = along(st, u.x, u.y, u.z); if (Math.abs(me - to) < 0.6) { there(); return null; } return stairWalk(pa, st, to, dt, { run: calm, crouch }); }
    const o = followYou(pa, dt, crouch); if (o) { F.idle = 0; return o; }
    if (pa.mode !== 'follow') return null;
    if ((F.idle = (F.idle || 0) + dt) > 4) { F.idle = 0; there(); }
    return null;
  }
  // there, and you're not: a look round
  // (not from the doorway, where he'd be in the way: a step on into the room first, or back out of it)
  if (mz.kind === 'floor' && F.look < 2.2 && !(F.stepT > 4)) {
    if (!F.step) F.step = offDoorway(pa);
    if (F.step) { F.stepT = (F.stepT || 0) + dt; const s = F.step; if (Math.hypot(s.x - pa.pos.x, s.z - pa.pos.z) > 0.4) return pa.pathTo(s.x, s.z, dt, { crouch, stop: 0.35, exact: true, onArrive: () => { F.stepT = 9; } }); F.stepT = 9; }
  }
  F.look += dt;
  if (F.look < 2.2) { pa.lookSweep = Math.sin(F.look * 2.6) * 1.2; return null; }
  if (mz.kind === 'floor') {
    const f = mz.floor;
    if (!F.goal) {
      // round about, places it hasn't seen first; the stairs, if that's where it lost you; then just round about
      const e = pa.map.edge(f, u.x, u.z);
      const st = !F.stair && F.n > 0 && G.world.stairs.map((s) => s.place).find((s) => s.has(f.level) && pa.map.knowsStair(f.level, s) && s.toDoor(u.x, u.z) < 9 && canPass(s.door(f.level), ...s.floorPt));
      if (st) { F.stair = true; F.n++; guess(st.landPt[0], f.level * 4, st.landPt[1], st.well.zone); return null; }
      if (e && Math.hypot(e.x - u.x, e.z - u.z) < 14 + F.t * 0.3) { F.goal = { x: e.x, z: e.z }; pa.map.give(e.key); }
      else { const g = pa.kg; for (let k = 0; k < 12 && !F.goal; k++) { const a = Math.random() * 6.283, r = 3 + Math.random() * (5 + F.t * 0.2), w = g.nearestWalkable(u.x + Math.cos(a) * r, u.z + Math.sin(a) * r, 1); if (w) F.goal = { x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 }; } }
      F.n++; pa.path = null; if (!F.goal) { F.look = 0; return null; }
    }
    return pa.pathTo(F.goal.x, F.goal.z, dt, { crouch, stop: 0.6, run: calm && F.n < 4, onArrive: () => { F.goal = null; F.look = 0.9; F.step = null; F.stepT = 0;
      // he never got to where he last had you: he's found out a bit more of the way, so there again (he used to look everywhere but there)
      if (F.miss && F.miss < 7) { F.at = false; F.look = 0; } } });
  }
  if (mz.kind === 'stair') {
    // it listens on the stairs, then looks out onto the floor by the nearest door it can go through
    if (F.look < 4.5) { pa.lookSweep = Math.sin(F.look * 1.4) * 1; return null; }
    const st = mz.stair, y = pa.pos.y / 4, L = [...G.world.floors.keys()].filter((q) => st.has(q) && st.door(q) && Math.abs(q - y) < 2.2 && canPass(st.door(q), ...st.landPt)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
    if (L !== undefined) { F.stair = true; guess(st.floorPt[0] + st.out * 2, L * 4, st.floorPt[1], G.world.zones.get(L)); } else F.look = 0;
    return null;
  }
  if (mz.kind === 'outside') {
    // in, if it knows the way in; otherwise round about
    if (wayIn(pa)) { const w = G.world.ext.way; guess(w.x - 3, w.y, w.z, G.world.zones.get(w.level)); return null; }
    if (!F.goal) { const a = Math.random() * 6.283, r = 4 + Math.random() * 9; F.goal = { x: u.x + Math.cos(a) * r, z: u.z + Math.sin(a) * r, t: G.t }; pa.outR = null; }
    const o = outRoute(pa, F.goal.x, F.goal.z, dt, { crouch, stop: 1 }); if (!o || G.t - F.goal.t > 7) { F.goal = null; F.look = 0.6; } return o;
  }
  return null;
}
// waiting because it lost you: after a while (soon, on the stairs in front of a door that's locked: there's nothing to wait there for) it goes and tries another floor it has been on, or the next one, and back
export function lookAgain(pa, dt) {
  pa.waitT = (pa.waitT || 0) + dt; if (pa.waitT < (pa.zone && pa.zone.kind === 'stair' ? 6 : 40) || pa.tense > 0.2 || !pa.zone) return false;
  pa.waitT = 0; const L = Math.round(pa.pos.y / 4), all = [...G.world.floors.keys()].sort((a, b) => a - b), i = all.indexOf(L);
  const C = all.filter((q, k) => pa.map.floors.has(q) || Math.abs(k - i) === 1);
  pa.beenLooking = pa.beenLooking || {}; C.sort((a, b) => (pa.beenLooking[a] || 0) - (pa.beenLooking[b] || 0) || Math.abs(a - L) - Math.abs(b - L));
  for (const q of C) {
    pa.beenLooking[q] = G.t;
    for (const s of G.world.stairs) { const st = s.place, d = st.has(q) && st.door(q); if (q !== L && !(d && canPass(d, ...st.landPt))) continue; const z = G.world.zones.get(q); pa.u = { x: st.floorPt[0] + st.out * 3, y: q * 4, z: st.floorPt[1], zone: z, vx: 0, vz: 0, speed: 0, t: G.t - 5, how: 'guess' }; pa.find = null; pa.waitingForYou = false; pa.hideHere = false; pa.setMode('follow'); return true; }
  }
  return false;
}
