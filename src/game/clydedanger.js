// Clyde and the thing in the building: what he hears of it, and what he does when it comes.
//
// He only ever knows what reached him. Its steps, its scream, a door going in: each is carried to where he's standing through what's
// between (carry.js), and what's left of it is all he has, so round a corner he has a rough idea, through a floor he
// knows it's above him and no more, and when it creeps he may know nothing. He's no detector: he can be wrong, and he can be late.
//
// When it comes for one of you he doesn't trot along behind: he runs his own way, out of yours, gets down somewhere and
// keeps his mouth shut until he hasn't heard it for a while. Then he comes and looks for you. If he saw where you
// hid he keeps away from there while it's about. And now and then, if it's nosing round your hiding place and he's well off with
// another way out, he makes a noise.
import { G } from './state.js';
import { on } from './events.js';
import { told } from './clydefind.js';
import { hears, placeOf, placeAt } from './carry.js';
import { getIn } from './clydehide.js';

const CARRY = { run: 34, lunge: 34, walk: 19, stalk: 10 };       // m its steps carry in the open, by how it's moving
const QUIET = [11, 17];                                          // s of hearing nothing before he believes it
const DRAW_COOL = 220;                                           // s between one time he draws it off and the next
const rr = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Danger {
  constructor(pa) { this.pa = pa; this.reset(); }
  reset() { this.last = null; this.chaseT = -1e9; this.who = null; this.on = false; this.low = null; this.youHid = null; this.drewT = this.drewT ?? -1e9; this.goal = null; this.planT = 0; this.stepT = 0; this.elseT = this.elseT ?? -1e9; this.nearT = -1e9; this.shoutN = null; }
  get up() { const pa = this.pa; return pa.enabled && pa.alive && !pa.dead && !pa.seizedBy && !!pa.zone; }
  // how well he hears something made there, 0..1
  hear(e, r, air = false) {
    const pa = this.pa, h = pa.headPos(); if (Math.hypot(e.x - h.x, e.y - h.y, e.z - h.z) > r * 1.3) return 0;
    const src = { x: e.x, y: e.y + 0.9, z: e.z }; return hears(h, placeOf(pa.pos, pa.zone), src, placeAt(src, e.where, e.level), r, air);
  }
  // something of it reached him. h: how clearly. threat: how bad it sounds
  sensed(e, h, threat) {
    const pa = this.pa, L = e.level ?? Math.round(e.y / 4), off = (1 - h) * 6;
    if (h > 0.42 || threat >= 0.8) this.nearT = G.t;
    this.last = { t: G.t, x: e.x + rr(-off, off), z: e.z + rr(-off, off), level: L, h, threat };
    if (!pa.onFloor || L !== pa.level) { // on another floor: he knows that much, and it's nothing to run from
      if (h > 0.12 && threat < 0.9 && G.t - this.elseT > 110 && pa.tense < 0.3) { this.elseT = G.t; pa.say(L > pa.pos.y / 4 ? 'aboveUs' : 'belowUs'); }
      return;
    }
    const seen = pa.mem && pa.mem.kind === 'seen' && G.t - pa.mem.t < 3;
    if (!seen) { pa.mem = { x: this.last.x, z: this.last.z, t: G.t, kind: 'heard', level: L, threat }; pa.memory.heard(L, this.last.x, this.last.z); }
    if (threat < 0.9 && !this.on && !this.low) pa.onHeard();
  }
  step(e) {
    if (!this.up || G.t - this.stepT < 0.3) return; const h = this.hear(e, (CARRY[e.gait] || 17) * (0.65 + 0.35 * Math.min(1, e.force ?? 0.7))); if (h < 0.05) return;
    this.stepT = G.t; const run = e.gait === 'run' || e.gait === 'lunge'; if (run) this.chaseT = G.t;
    this.sensed(e, h, run ? 0.8 : h > 0.6 ? 0.6 : 0.35);
    if (run && h > 0.3 && !this.on && this.pa.onFloor && this.last.level === this.pa.level) this.start(null);
  }
  // it has seen one of you, and says so
  scream(e) {
    if (!this.up) return; const at = { ...e, level: e.level ?? G.monster.level, y: e.y ?? G.monster.pos.y }, h = this.hear(at, 60, true); if (h < 0.03) return;
    const pa = this.pa; this.chaseT = G.t; this.sensed(at, h, 1); this.who = pa.seeing && e.who === 'clyde' ? 'me' : null;
    // on another floor from it he goes to ground where he is, and listens
    if (pa.zone.kind === 'outside') return;
    this.start(e.who);
  }
  start(who) {
    const pa = this.pa; if (this.on || G.state !== 'play') return;
    // (shut in somewhere, or on his way in: there he stays, and not a sound)
    if (pa.nook && pa.nook.st !== 'out going') { this.lie(this.low && this.low.told); pa.setMode('wait'); pa.hideHere = true; return; }
    if (G.t < (this.heedT ?? -1) && who !== 'clyde') { const m = this.it(); if (!m || dist(m, pa.pos) > 5) return; } if (pa.mode === 'flee' || pa.mode === 'hide' || pa.hideHere) { /* already seeing to it */ }
    pa.coverFailed = []; this.on = true; this.low = null; this.goal = null; this.planT = 0; this.t0 = G.t; this.was = null; void who;
    pa.endCheckQuiet(); pa.resumeSeek = null; pa.fleeUrgent = true; pa.setMode('flee'); pa.fleeT = 0; pa.fleeGoal = null; pa.pauseT = 0; pa.mapT = 0;
    // (once for each time it comes. Whether he'd shouted the time before has nothing to do with it)
    const p = G.player, n = G.monster.encounter; if (!this.youHid && (this.shoutN !== n || G.t - this.shoutT > 40) && p.zone === pa.zone && dist(p.pos, pa.pos) < 13) { this.shoutN = n; this.shoutT = G.t; pa.warnedRun = true; pa.say('spotted', { now: true }); }
  }
  off() { if (!this.on) return; this.on = false; this.goal = null; this.was = null; }
  // where it is, as far as he knows
  it() { const pa = this.pa, m = pa.threatAt() || (pa.mem && G.t - pa.mem.t < 12 ? pa.mem : null) || (this.last && this.last.level === pa.level && G.t - this.last.t < 12 ? this.last : null); return m; }
  you() { const pa = this.pa, q = pa.lastSawP; return this.youHid ? this.youHid.at : q && q.level === pa.level && G.t - q.t < 25 ? q : null; }
  // somewhere to go to ground: away from it, not past it, and not where you are
  pickCover() {
    const pa = this.pa, m = this.it(), y = this.you();
    return pa.findCover({ from: m, clear: m ? 7 : 0, avoid: y ? { x: y.x, z: y.z, r: 5.5 } : null, own: true });
  }
  // one frame of getting away
  escape(dt) {
    const pa = this.pa, m = this.it(), me = pa.pos; if (!pa.onFloor) return this.lowOnStairs(dt);
    this.planT -= dt; const near = m ? dist(m, me) : 99;
    // it has come round between him and where he was going
    if (this.goal && m && near < 11 && (this.lookT = (this.lookT || 0) - dt) <= 0) { this.lookT = 0.35; if (near > 1.5 && pa.path && this.past(pa.path, m, 2.8)) { this.goal = null; this.planT = 0; } }
    if (!this.goal || (this.planT <= 0 && m && (dist(this.goal, m) < 5 || (near < 9 && this.toward(m))))) {
      this.planT = 1.2; const c = this.pickCover();
      this.goal = c || this.away(m) || null; pa.path = null; if (!this.goal) { this.down(); return pa.idle(dt, true); }
      this.goal.cover = !!c;
    }
    const g = this.goal, dg = dist(g, me);
    // (you got to it first, or it's in bits)
    if (g.spot && (g.spot.taken || g.spot.broken || G.hiding.inside === g.spot)) { this.goal = null; this.planT = 0; return pa.idle(dt, false); }
    // as good as there (something's in the way of the last foot of it), or getting nowhere
    if (!this.was || dist(this.was, me) > 0.35) this.was = { x: me.x, z: me.z, t: G.t };
    if (G.t - this.was.t > 0.8 && G.t - this.t0 > 1) { if (dg < (g.spot ? 0.45 : 1.1)) { this.down(g, near); return pa.idle(dt, true); } if (G.t - this.was.t > 1.6) { (pa.coverFailed = pa.coverFailed || []).push(g); this.goal = null; this.was = null; this.planT = 0; return pa.idle(dt, false); } }
    if (G.t - this.t0 > 22) { this.down(); return pa.idle(dt, true); }
    return pa.pathTo(g.x, g.z, dt, { run: dg > 2.5 || near < 8, crouch: dg < 1.4 && near > 6 && g.cover && !g.spot, stop: g.spot ? 0.2 : 0.4, exact: !!g.spot, onArrive: (ok) => {
      if (ok === false) { (pa.coverFailed = pa.coverFailed || []).push(g); this.goal = null; this.planT = 0; return; }
      if (!g.cover && m && dist(m, pa.pos) < 14 && G.t - m.t < 3) { this.goal = null; this.planT = 0; return; } // (still right behind him: on)
      this.down(g, near);
    } });
  }
  toward(m) { const pa = this.pa, g = this.goal, a = Math.hypot(g.x - pa.pos.x, g.z - pa.pos.z) || 1, b = dist(m, pa.pos) || 1; return ((g.x - pa.pos.x) * (m.x - pa.pos.x) + (g.z - pa.pos.z) * (m.z - pa.pos.z)) / (a * b) > 0.5; }
  // no cover worth the name: as far from it as he can get by a way that doesn't go past it
  away(m) {
    const pa = this.pa, g = pa.kg, y = this.you(); let best = null, bs = -1e9; if (!m) return null; const a0 = Math.atan2(pa.pos.z - m.z, pa.pos.x - m.x);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2]) for (const r of [14, 8]) {
      const w = g.nearestWalkable(pa.pos.x + Math.cos(a0 + da) * r, pa.pos.z + Math.sin(a0 + da) * r, 3); if (!w) continue; const x = (w[0] + 0.5) * 0.2, z = (w[1] + 0.5) * 0.2, s = Math.hypot(x - m.x, z - m.z) - (y && Math.hypot(x - y.x, z - y.z) < 5 ? 6 : 0) - Math.abs(da); if (s <= bs) continue;
      const P = g.findPath(pa.pos.x, pa.pos.z, x, z, 15000); if (!P || this.past(P, m)) continue; bs = s; best = { x, z };
    }
    return best;
  }
  past(P, m, r = 3.2) { const pa = this.pa; for (const q of P) if (Math.hypot(q[0] - pa.pos.x, q[1] - pa.pos.z) > 0.9 && Math.hypot(q[0] - m.x, q[1] - m.z) < r) return true; return false; }
  // in a stairwell when it kicks off: if it's in there with him he gets out of its way, otherwise he stays where he is, low
  lowOnStairs(dt) { this.down(); return this.pa.idle(dt, true); }
  down(g = null, near = 99) { const pa = this.pa; this.on = false; this.goal = null; if (g && g.spot) getIn(pa, g.spot, near < 12); pa.setMode('wait'); pa.hideHere = true; this.lie(false); }
  // lying low, from now. told: you asked him to, so it's a while whatever he hears, and as long as you're hiding too
  lie(told) { this.low = { t: G.t, need: rr(...QUIET), told: !!told }; }
  // every time he takes stock (a few times a second)
  think(dt) {
    const pa = this.pa, H = G.hiding, p = G.player; if (!this.up) { this.on = false; this.low = null; return; }
    // you've come out and he sees it, or he sees you somewhere else
    if (this.youHid && (!H || H.state === 'out') && pa.lastSawP && G.t - pa.lastSawP.t < 0.5) this.youHid = null;
    if (this.youHid && G.t - this.youHid.t > 240) this.youHid = null;
    if (!this.low) return;
    if (!pa.hideHere || pa.mode !== 'wait') { this.low = null; return; } // (you told him something else)
    // (its steps a good way off, on their own, don't keep him down for ever: half a minute of nothing nearer, and he goes)
    const seenAgo = pa.mem && pa.mem.kind === 'seen' ? G.t - pa.mem.t : 1e9, near = Math.min(G.t - (this.nearT ?? -1e9), seenAgo), ago = near > 26 && G.t - this.low.t > (this.low.told ? 100 : 20) ? near : Math.min(G.t - (this.last ? this.last.t : -1e9), seenAgo);
    // it's coming his way and he's as good as found: off again
    const m = pa.threatAt(); if (m && pa.seeing && dist(m, pa.pos) < 5 && G.monster.prey === 'clyde') { this.start('clyde'); return; }
    this.draw(H, p); if (!this.low) return;
    const o = this.low; if (o.told && (G.t - o.t < (o.out ? 1.5 : 25) || this.youHid && H && H.state !== 'out' && G.t - o.t < 150)) return;
    if (ago > (o.out ? Math.min(7, o.need) : o.need)) {
      this.low = null; pa.hideHere = false; pa.wasScared = false; const y = this.you(), L = pa.lastSawP;
      if (this.youHid && dist(this.youHid.at, pa.pos) < 9) { pa.setMode('follow'); pa.say('allClear'); }
      else if (L && G.t - L.t < 400 && !(L.level === pa.level && dist(L, pa.pos) < 4)) pa.startSeek(this.youHid ? { ...this.youHid.at, level: this.youHid.level } : L, null);
      else pa.setMode('follow'); void y;
    }
  }
  // it's nosing about where he knows you're hiding, and he's well away, with somewhere else to go: he gives it something else to think about
  draw(H, p) {
    const pa = this.pa, y = this.youHid; if (pa.nook || !y || !H || H.state !== 'in' || G.t - this.drewT < DRAW_COOL || G.t - this.low.t < 5 || !this.last || G.t - this.last.t > 2.5 || !pa.onFloor || y.level !== pa.level) return; void p;
    if (this.thought === G.monster.encounter) return; const m = this.last; if (dist(m, y.at) > 7.5 || dist(m, pa.pos) < 11 || dist(y.at, pa.pos) < 9) return;
    this.thought = G.monster.encounter; if (Math.random() < 0.45) return; // (he doesn't always have it in him)
    const to = pa.findCover({ from: m, clear: 9, avoid: { x: pa.pos.x, z: pa.pos.z, r: 7 } }); if (!to) return;
    this.drewT = G.t; const h = pa.pos; G.noiseSrc = 'partner'; G.noise(h.x, h.y, h.z, 24, 'thing'); G.noiseSrc = null;
    if (G.audio) { G.audio.play('bang', { pos: { x: h.x, y: h.y + 1, z: h.z }, vol: 0.55, through: true }); G.audio.play('rattle', { pos: { x: h.x, y: h.y + 1, z: h.z }, vol: 0.5, delay: 0.25, through: true }); }
    this.on = true; this.low = null; this.t0 = G.t; this.was = null; pa.fleeUrgent = true; pa.setMode('flee'); pa.fleeT = 0; this.goal = { ...to, cover: true }; this.planT = 3;
  }
  // near where you're hiding, or lying low himself, he doesn't make a sound (what he'd say waits, and is gone)
  mum(kind) {
    const pa = this.pa, H = G.hiding, in_ = H && H.state !== 'out', d = dist(G.player.pos, pa.pos), lately = this.last && G.t - this.last.t < 20 || pa.mem && G.t - pa.mem.t < 20;
    if (kind === 'allClear') return false; if (this.low || (this.on && kind !== 'spotted')) return true;
    return !!(in_ && lately && d < 13);
  }
  // no torch either, with it about and you in there close by
  dark() { const pa = this.pa, H = G.hiding; return !!(H && H.state !== 'out' && (this.last && G.t - this.last.t < 20 || pa.mem && G.t - pa.mem.t < 20) && dist(G.player.pos, pa.pos) < 13); }
  // you're in there: he keeps off, so as not to give you away. A frame of that, or null if there's nothing to it
  keepOff(dt, crouch) {
    const pa = this.pa, y = this.youHid; if (!y || !G.hiding || G.hiding.state === 'out' || !pa.onFloor || y.level !== pa.level) return null;
    const d = dist(y.at, pa.pos); if (d > 3.6) { if (d > 9) return pa.pathTo(y.at.x, y.at.z, dt, { crouch, stop: 6 }); return pa.idle(dt, crouch); }
    if (!this.offT || G.t - this.offT.t > 4) { const g = pa.kg, a0 = Math.atan2(pa.pos.z - y.at.z, pa.pos.x - y.at.x); let b = null; for (const da of [0, 0.7, -0.7, 1.4, -1.4, 2.2]) { const w = g.nearestWalkable(y.at.x + Math.cos(a0 + da) * 5, y.at.z + Math.sin(a0 + da) * 5, 1.5); if (w && g.findPath(pa.pos.x, pa.pos.z, (w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 6000)) { b = { x: (w[0] + 0.5) * 0.2, z: (w[1] + 0.5) * 0.2 }; break; } } this.offT = { t: G.t, b }; pa.path = null; }
    const b = this.offT.b; return b ? pa.pathTo(b.x, b.z, dt, { crouch, stop: 0.5 }) : pa.idle(dt, crouch);
  }
}

// what happens in the building, to him (one lot of ears: there's one of him)
let wired = false;
export function wireDanger() {
  if (wired) return; wired = true; const D = () => (G.partner && G.partner.enabled ? G.partner.danger : null), to = (f) => (e) => { const d = D(); if (d) f(d, e || {}); };
  on('mon:step', to((d, e) => d.step(e)));
  on('mon:spot', to((d, e) => d.scream(e)));
  on('mon:door', to((d, e) => { if (d.up && e.how !== 'open') { const q = { ...e, level: G.monster.level }, h = d.hear(q, 34); if (h > 0.05) d.sensed(q, h, 0.6); } }));
  on('hide:enter', to((d, e) => { const pa = d.pa, s = e.spot, L = pa.lastSawP; if (!s || !d.up || !L || G.t - L.t > 0.6) return; d.youHid = { t: G.t, level: s.level, at: s.front || s.at, spot: s }; }));
  // (he knows where you were, and he hears you getting out of it: no need to go looking)
  // (or he didn't know, and hears a door go or somebody getting up: that's you, or he'd have heard more than that)
  on('hide:leave', to((d, e) => { const y = d.youHid, pa = d.pa, s = e.spot; if (!d.up) return; if (s && s.front && d.low && (d.hear({ x: s.front.x, y: s.y, z: s.front.z, level: s.level }, 12) > 0.05 || y && y.level === pa.level)) d.low.out = true; if (y && y.level === pa.level && dist(y.at, pa.pos) < 11 || s && s.front && d.hear({ x: s.front.x, y: s.y, z: s.front.z, level: s.level }, 12) > 0.08) told(pa); }));
  on('hide:out', to((d) => { if (d.pa.lastSawP && G.t - d.pa.lastSawP.t < 1) d.youHid = null; }));
}
