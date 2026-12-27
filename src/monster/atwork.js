// Somebody working at something with their back to the room, later in the night: breaking through a boarded-up doorway
// (levels/patch.js), or swinging the platform out on the roof (levels/bmuctl.js). It hears that. While they're at it, it
// doesn't go about them the way it does at other times (behind you, close, and you not knowing, would be the end of you): it
// comes in on foot, a stage at a time, from one side or the other, and stands; step off and turn round and there it is, or it's nearer
// than it was, or it's going. Stepping off the work is what keeps it off. Only somebody who has had every sign of it and still won't look
// round is taken. Some nights it only listens from round a corner. The generator, before the power, is the same idea with
// its own places: shy.js.
//
// It's about the work, not a safe spot: step away from it and you're anybody in the building. On the roof, once the platform's
// out, there's no more waiting: it knows where you are, and when you leave the controls it comes.
import { PEOPLE, ROOF, ROOF_Y } from '../world/tower.js';
import { G } from '../game/state.js';
import { nearestStair } from '../world/mapdraw.js';
import { damp } from '../util.js';
import { faint } from './shy.js';
import { drawBack } from './leave.js';

const rand = (a, b) => a + Math.random() * (b - a);
// stand: where you are. right, left: ways in that a look over that shoulder shows, each from out of sight to close behind you
// (more than one: whichever it can get to without crossing behind your back). quick: how fast it gets there, and moves up.
// back: somewhere to go when nowhere better turns up. then: how long after you leave it (the roof) before it comes for you: long enough to get to the platform, if you don't hang about
const SITES = {
  wall1: { L: PEOPLE, back: [11.5, 15], stand: [10.5, 25.3], quick: [4.2, 2.1], loud: 0.5,
    right: [[[5.5, 28.1], [5.5, 25.4], [7.8, 24.9]], [[7.6, 21.6], [6.9, 24.3], [7.9, 24.9]]],
    left: [[[17.0, 21.4], [16.6, 24.8], [13.2, 24.9]], [[11.6, 19.6], [13.5, 24.0], [13.1, 24.9]]] },
  wall2: { L: PEOPLE, back: [11.5, 15], stand: [14.5, 25.3], quick: [4.2, 2.1], loud: 0.5,
    right: [[[11.5, 19.6], [10.9, 24.1], [11.9, 24.9]], [[5.5, 28.1], [6.6, 25.2], [11.8, 24.9]]],
    left: [[[17.4, 19.6], [17.7, 24.0], [17.1, 24.9]], [[19.5, 27], [19.6, 25.2], [17.2, 25.0]]] },
  roof: { L: ROOF, back: [21, 26], stand: [37.3, 3.1], quick: [5, 3.2], loud: 0.8, then: [10, 14],
    right: [[[31.2, 23.4], [32.0, 12.9], [34.6, 8.0], [36.0, 5.6]]],
    left: [[[16.6, 13.6], [24.0, 1.8], [29.6, 1.4], [34.7, 2.2]]] },
};
export const KINDS = new Set(['drywall', 'motor', 'alarm']);
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// which of them you're standing at, if you are
export function siteNow() {
  const p = G.player, z = p && p.zone; if (!G.atWork || !z || z.kind !== 'floor') return null;
  for (const k in SITES) if (SITES[k].L === z.level && flat(SITES[k].stand, [p.pos.x, p.pos.z]) < 0.9) return k;
  return null;
}
const siteOf = (n) => { let b = null, bd = 6; for (const k in SITES) if (SITES[k].L === n.level) { const d = flat(SITES[k].stand, [n.x, n.z]); if (d < bd) { bd = d; b = k; } } return b; };
export const spots = (id, side) => SITES[id][side][0];

// what it's like tonight
function ensure(B, id) {
  const K = B.k, S = K.work; if (S && S.site === id && !(S.over && (G.t > (S.again ?? 1e9) || G.t - S.heardAt > 60))) return S;
  const had = !!(S && S.had), again = S && S.site === id, r = Math.random();
  K.work = { site: id, mood: r < (had ? 0.5 : 0.14) ? 'none' : r < (had ? 0.8 : 0.26) ? 'far' : r < (had ? 0.9 : 0.64) ? 'right' : 'left', bold: !had && Math.random() < 0.55, heardAt: G.t, had, times: again ? S.times + 1 : 1, signs: 0, seen: 0 };
  B.note(`somebody at work (${id}): ${K.work.mood}${K.work.bold ? ', bold' : ''}`); return K.work;
}
export function heard(B, n, hears) {
  if (!KINDS.has(n.kind) || B.shy) return; const id = siteOf(n); if (!id || !(hears || faint(B, n) || (id === 'roof' && n.r > 60))) return;
  ensure(B, id).heardAt = G.t;
}
const over = (B, S, why) => { S.over = true; if (S.again === undefined && S.times < 3 && !S.had && Math.random() < 0.6) S.again = G.t + rand(4, 10); B.note('at their work: ' + why); };

// does it get there without going by right behind them?
function clear(B, from, to, id, room = 3.6) {
  const f = G.world.floors.get(SITES[id].L), q = f.grid.findPath(from[0], from[1], to[0], to[1], 40000); if (!q) return null; let l = 0;
  for (let i = 1; i < q.length; i++) { const d = flat(q[i], q[i - 1]); l += d; for (let k = 0; k <= d; k += 0.5) { const t = d ? k / d : 0; if (flat([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * t, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * t], SITES[id].stand) < room) return null; } }
  return l;
}
const here = (B, id) => B.where === 'floor' && B.mo.level === SITES[id].L;
const startAt = (B, id) => { if (here(B, id)) return [B.mo.pos.x, B.mo.pos.z]; const s = B.where === 'stair' && B.stair.has(SITES[id].L) ? B.stair : nearestStair(B.mo.pos.x, B.mo.pos.z, SITES[id].L); return s.floorPt; };
function wayIn(B, S) {
  const id = S.site, at = startAt(B, id), order = S.mood === 'left' ? ['left', 'right'] : S.mood === 'right' ? ['right', 'left'] : Math.random() < 0.5 ? ['left', 'right'] : ['right', 'left'];
  for (const side of order) { let b = null, bl = 1e9; for (const w of SITES[id][side]) { const l = clear(B, at, w[0], id); if (l !== null && l < bl) { bl = l; b = w; } } if (b) return { side, pts: b.map((q) => [...q]) }; }
  return null;
}
// somewhere to listen from, that they can't see however they turn
function corner(B, id) {
  const s = SITES[id], f = G.world.floors.get(s.L), C = B.mo.candidates(s.L).all, at = startAt(B, id); let best = null, bs = -1e9;
  for (let i = 0; i < 160; i++) { const c = C[(Math.random() * C.length) | 0], d = flat(c, s.stand); if (d < 9 || d > (s.L === ROOF ? 40 : 30) || !f.grid.losBlocked(s.stand[0], 1.55, s.stand[1], c[0], 1.7, c[1])) continue; const v = -flat(c, at) * 0.1 - Math.abs(d - 14) * 0.08 + Math.random(); if (v > bs) { bs = v; best = c; } }
  return best || s.back;
}

// (Continue puts you back in front of the work, not at it: it was behind you when you closed the game, and it still is. It
// gives you a moment to get back to it, or not)
const seat = { used: false, t: null };
const grace = (now) => { if (now) seat.used = true; if (seat.used) return false; if (seat.t === null || G.t < seat.t) seat.t = G.t; return G.t - seat.t < 8; };

// true while that's what it's about (called from decide)
export function mind(B) {
  if (G.state !== 'play' || B.shy || B.plan === 'hunt' || B.plan === 'fed' || B.where === 'shaft') return false;
  const mo = B.mo, p = G.player, K = B.k, now = siteNow(), b = K.belief, on = B.plan === 'sneakup' && B.pd.site;
  if (now) {
    const known = B.seeP || (b && b.who === 'player' && b.level === SITES[now].L && G.t - b.t < 10);
    if (!(K.work && K.work.site === now) && !known) return false;
    ensure(B, now); if (!on || B.pd.site !== now) B.setPlan('sneakup', 'somebody is at work there', { force: true, site: now, phase: 'pick', i: -1, look: 0 });
    return true;
  }
  if (!on) return false;
  // right up against each other, and you're not at it: that's never safe
  const d = here(B, B.pd.site) ? Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) : 99;
  return !(d < 2.2 && B.pd.phase !== 'come' && (B.pApproach || 0) > 0.3);
}
// the alarm on the roof: it knows where that is, and comes up. If they're at the controls by then, the way it does with
// somebody at work; if they aren't, or once they leave them, it comes for them
export function alarm(B) {
  if (B.plan === 'hunt' && B.seeP) return;
  const S = ensure(B, 'roof'); S.heardAt = G.t; B.setPlan('sneakup', 'the alarm: it knows where that is', { force: true, site: 'roof', phase: 'pick', i: -1, look: 0 });
}
// (it has had them once over this: the next time it's as likely to come and see as to run at them)
const after = (B, why) => { const p = G.player, S = B.k.work, easy = S && S.had && Math.random() < 0.6; B.told({ where: 'floor', level: ROOF, x: p.pos.x, y: ROOF_Y, z: Math.max(p.pos.z, 1.25) }, easy ? 'investigate' : 'hunt', why); if (easy) return; if (G.director) G.director.hunts++; };

export function doWork(B, dt) {
  const mo = B.mo, bd = mo.body, d = B.pd, id = d.site, W = SITES[id], S = B.k.work, p = G.player; if (!W || !S || S.site !== id) { B.setPlan('roam', 'that is over', { force: true }); return; }
  const now = siteNow() === id, P = now ? G.atWork : null, in_ = here(B, id), dist = in_ ? Math.hypot(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z) : 99, roof = id === 'roof';
  const say = (k, v = 1, o = {}) => { if (G.audio) G.audio.play(k, { pos: mo.face, vol: v * W.loud, ...o }); };
  const walk = () => { if (B.legs && !B.arrived()) { bd.crouch = damp(bd.crouch, 0.15, 2, dt); return B.walk(dt) || !!B.legs; } bd.speed = damp(bd.speed, 0, 8, dt); return false; };
  const to = (q, speed) => B.go({ where: 'floor', level: W.L, x: q[0], z: q[1] }, { speed, sneak: false, stopAt: 0.3 });
  const still = () => { bd.speed = damp(bd.speed, 0, 8, dt); bd.lookW = 1; bd.look.copy(p.eyePos(B._sv || (B._sv = mo.pos.clone()))); };
  const leave = (why, quick, wait = 0) => { d.phase = 'out'; d.quick = quick; d.set = false; d.back = quick ? {} : null; d.wait = wait; over(B, S, why); };
  const held = grace(now);

  // you've stepped away from it, or finished
  if (!now && !held) {
    d.away = (d.away || 0) + dt;
    if (roof && !G.roofST.deployed) {
      // off it with the job half done (they saw it, or heard it, and thought better of it): that's what it wanted. It draws
      // back, and it's about up there as it is anywhere; they'll have to come back to it
      if (d.away > (S.arrived ? 0.5 : 12) && d.phase !== 'out') {
        B.rest(60, 100); if (in_ && dist < 16) leave('they have got off it', true, 2.5); else { S.over = true; B.setPlan('roam', 'nobody at it', { force: true }); return; } }
    } else if (roof) {
      // it isn't stood right at your shoulder when you turn round: it's gone from there first, and then it comes
      const R = G.roofST; if (d.away > (S.arrived || R.deployed ? 0.5 : 5) && in_ && d.phase !== 'out') { leave('they are leaving it', dist < 14); d.go = G.t + rand(...W.then); }
      if (d.go !== undefined && G.t > d.go && (dist > 9 || G.t > d.go + 2.5)) { S.over = true; after(B, 'they have left the controls: it comes for them'); return; }
    } else if (d.away > 0.5 && d.phase !== 'out') {
      // it has had its look at them: a while before it's after them again, wherever they go next. (They've their hands full)
      if (B.k.dueAt !== undefined) B.k.dueAt = Math.max(B.k.dueAt, G.t + rand(90, 150));
      if (S.arrived && Math.random() < 0.7) d.off = true;
      if (dist < 10) leave('they left it: so does it', true, 2.5); else { S.over = true; if (d.off) B.leaveFloor(rand(50, 80)); B.setPlan('roam', 'they are done there', { force: true }); return; } }
  } else d.away = 0;

  if (d.phase === 'out') {
    if (!d.set) { d.set = true; let c = null; for (let i = 0; i < 5 && !c; i++) { const q = corner(B, id); if (!in_ || clear(B, [mo.pos.x, mo.pos.z], q, id, Math.min(3.6, dist - 0.3)) !== null) c = q; } c = c || (d.way && d.way[0]) || W.back; if (!to(c, d.quick ? 3.8 : 2)) { if (now) d.phase = 'hold'; else B.setPlan('roam', 'no corner to go to', { force: true }); return; } }
    if ((d.back && drawBack(B, dt, d.back, { wait: d.wait })) || walk()) return;
    if (now) { d.phase = 'hold'; d.set = true; d.there = true; } else if (!roof || !G.roofST.deployed) { if (d.off) B.leaveFloor(rand(50, 80)); B.setPlan('roam', 'back to its own business', { force: true }); } else still();
    return;
  }
  // stepping off it is the only way to look round: it can't tell what you'll see, so that holds it off for a while
  if (!now) { S.lastLook = G.t; S.warn = 0; S.slack = 0; }
  // reading the notepad there, you've your nose in it: it gives you longer, not for ever. The same signs come, further apart
  const busy = !!P && !!P.reading; if (busy && S.t0 !== undefined) S.slack = (S.slack || 0) + dt * 0.6;
  const saw = !!P && B.noticed;
  if (saw) { if (!d.saw) { d.saw = true; d.look = 0; d.did = null; } d.look += dt; d.unseen = 0; }
  else if (d.saw && (d.unseen = (d.unseen || 0) + dt) > 0.25) { d.saw = false; d.unseen = 0; d.turned = true; }
  if (d.saw) {
    if (d.look > 0.18 && !d.did) { S.seen++; S.signs++; S.lastLook = G.t; S.warn = 0; if (S.t0 === undefined) S.t0 = G.t; const stay = S.seen === 1 ? 0.62 : S.seen === 2 ? 0.4 : 0.15; d.did = Math.random() < stay ? 'stay' : 'go'; d.hold = rand(1.3, 2.6); }
    if (d.did === 'go' || (d.did && d.look > d.hold)) { leave(d.did === 'go' ? 'seen: gone' : 'stared at: gone', true); return; }
    if (d.did) S.lastLook = G.t; still(); return; // stock still, looking back at you
  }
  if (d.turned) { // you've turned back to it: next time you look, it's somewhere else
    d.turned = false; d.legs = null; if (Math.random() < (S.seen === 1 ? 0.35 : 0.65)) { leave('seen, and they turned back: gone while they did', false); return; } d.dwell = rand(0.4, 1.4);
  }
  if (d.phase === 'pick') {
    const w = S.mood === 'none' ? null : wayIn(B, S); if (!w) { d.phase = 'hold'; d.set = false; if (S.mood !== 'none' && (d.tries = (d.tries || 0) + 1) < 4) d.retry = G.t + 3; /* (not from here without crossing behind them: from somewhere else, perhaps) */ } else { d.phase = 'come'; d.way = w.pts; d.side = w.side; d.i = !roof && in_ && clear(B, [mo.pos.x, mo.pos.z], w.pts[1], id, 3) !== null ? 0 : -1; d.on = d.i; /* (the work at a wall is short: no going round by a corner first, if it needn't) */ d.dwell = rand(0, 0.3); B.note(`comes in on their ${w.side}`); }
  }
  if (d.phase === 'hold') {
    // out of sight, listening, until they're done with it or it thinks better of it
    if (S.over && S.again !== undefined && G.t > S.again && now) { ensure(B, id); d.phase = 'pick'; return; }
    if (d.retry && G.t > d.retry && now && !S.over) { d.retry = 0; d.phase = 'pick'; return; }
    if (!d.set) { d.set = true; const c = corner(B, id); d.there = !c || !to(c, roof ? W.quick[0] : 2); } if (in_) S.arrived = true;
    if (!walk()) still(); bd.crouch = damp(bd.crouch, 0.4, 1.5, dt); return;
  }
  if (B.legs && !B.arrived()) { if (!walk() && !B.legs) d.dwell = 0.4; if (in_) S.arrived = true; return; }
  still(); bd.crouch = damp(bd.crouch, 0, 1.5, dt); if (held) return;
  const last = S.mood === 'far' ? Math.min(1, d.way.length - 1) : d.way.length - 1;
  if (d.i >= 0 && d.on !== d.i) {
    d.on = d.i; d.dwell = !d.i ? rand(0, 0.3) : d.i === last ? (S.mood === 'far' ? rand(4, 8) : S.bold ? rand(1.8, 3.6) : rand(4, 8)) : roof ? rand(0.5, 1.6) : rand(1.2, 2.8);
    if (d.i >= 1) { S.signs++; if (S.t0 === undefined) S.t0 = G.t; if (d.i === 1 || Math.random() < 0.6) say('mjaw', d.i === 1 ? 2.8 : 2.5, { dur: rand(0.6, 1.1) }); else say('mbreath', 4); }
  }
  // at your back, and you've not looked round for all that: one last thing to hear, a moment to do something about it, and then
  if (S.warn > 0) { S.warn -= busy ? dt * 0.6 : dt; if (S.warn <= 0) { S.had = true; over(B, S, 'they would not look round'); B.believe({ who: 'player', where: 'floor', level: W.L, x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); B.setPlan('hunt', 'they had every warning'); } return; }
  // he has shouted that it's there: it stays as it is, eyes on you, to see if you'll look (once a visit)
  { const J = G.partner && G.partner.jobWarn; if (J && J.n && G.t - J.t < 2.5 && !S.called) { S.called = true; d.dwell = Math.max(d.dwell, 4.5); } }
  if (!now || (d.dwell -= busy ? dt * 0.4 : dt) > 0) return;
  if (d.i < last) { d.i++; const far = d.i ? flat(d.way[d.i], [mo.pos.x, mo.pos.z]) : 99; if (!to(d.way[d.i], d.i === 0 || far > 9 ? W.quick[0] : W.quick[1] * (far > 6 ? 1.5 : 1))) leave('no way in', false); return; }
  if (S.mood !== 'far' && S.bold && S.signs === 2) { S.signs++; say('mbreath', 4.5); d.dwell = rand(1.6, 2.6); return; } // (one more thing to hear first)
  if (S.mood !== 'far' && S.bold && S.signs >= 3 && G.t - S.t0 - (S.slack || 0) > 7 && G.t - (S.lastLook ?? -1e9) - (S.slack || 0) > 6) { S.warn = rand(3.4, 4.6); say('mjaw', 3.2); say('mbreath', 4); say('mjaw', 3.2, { delay: 1.3, dur: 0.8 }); S.signs++; return; }
  if (S.mood !== 'far' && S.bold && G.t - (S.lastLook ?? -1e9) - (S.slack || 0) <= 6 && !(S.stood > 2)) { S.stood = (S.stood || 0) + 1; d.dwell = 2; return; } // (looked round a moment ago: it waits a bit)
  leave('long enough', false);
}
