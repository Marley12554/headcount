// It isn't afraid of you. It doesn't want you to know where it is, and that's all its keeping out of sight ever is. So once
// you're right there and you both know it, there's nothing left to hide, and it doesn't run: it stops dead, turns its face on
// you, and stands. That's your warning, and it says so (a breath, its jaw starting to creak open). Back away from it and it
// goes, slowly, its eyes on you all the way. Stay, or come nearer, and it takes you.
import { G } from '../game/state.js';
import { clamp, damp, dampAngle } from '../util.js';

export const NEAR = 2.8; // m: this close there's no hiding
const OFF = 3.5; // m: and this far off again is backing away
const NOT = new Set(['hunt', 'fed', 'take', 'stare', 'approach', 'goto', 'dormant', 'carry']);
const dist = (B) => Math.hypot(G.player.pos.x - B.mo.pos.x, G.player.pos.z - B.mo.pos.z);

// called from both ways it has of deciding: true if it's standing its ground (or has just begun to)
export function ground(B) {
  if (B.plan === 'ground') return true;
  const p = G.player, mo = B.mo, K = B.k;
  if (NOT.has(B.plan) || G.state !== 'play' || G.atWork || B.where !== 'floor' || mo.state === 'peek' || mo.state === 'well') return false;
  if (!p.zone || p.zone.kind !== 'floor' || p.zone.level !== mo.level || !(B.seeP || B.noticed)) return false;
  // (coming at it fast, it's as good as here a step sooner)
  if (dist(B) > NEAR + clamp((B.pApproach || 0) - 1, 0, 2) * 0.4) return false;
  if (!B.noticed && dist(B) > 1.7) return false; // you haven't seen it: it goes by, or keeps still, and you never know
  const again = G.t - (K.groundT ?? -99) < 25; K.groundN = (K.groundN || 0) + 1; K.groundT = G.t;
  B.setPlan('ground', 'right in front of each other: no use hiding now', { force: true, budget: again ? 1.5 : K.groundN === 1 ? 3.8 : 2.7, seen: 0 });
  return true;
}
export function doGround(B, dt) {
  const mo = B.mo, b = mo.body, p = G.player, d = B.pd, l = dist(B), say = (k, o) => { if (G.audio) G.audio.play(k, { pos: mo.face, ...o }); };
  B.legs = null; B.k.groundT = G.t; b.speed = damp(b.speed, 0, 16, dt); b.crouch = damp(b.crouch, 0, 3, dt); b.stoop = damp(b.stoop, 0.25, 2, dt);
  b.lookW = 1; p.eyePos(b.look); mo.yaw = dampAngle(mo.yaw, Math.atan2(p.pos.x - mo.pos.x, p.pos.z - mo.pos.z), 7, dt);
  if (!d.said) { d.said = true; say('mbreath', { vol: 3 }); }
  if (B.noticed || l < 1.5) { d.seen += dt; d.lost = 0; } else d.lost = (d.lost || 0) + dt;
  if (d.seen > 0.35 && !d.creak) { d.creak = true; say('mjaw', { vol: 2.2, dur: 1.1 }); }
  const k = clamp(d.seen / d.budget, 0, 1); b.stareJaw = k * 0.85;
  const go = (why) => { b.stareJaw = 0; B.believe({ who: 'player', where: 'floor', level: mo.level, x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); B.setPlan('hunt', why, { force: true }); };
  if (l < OFF) {
    d.off = 0;
    if (d.seen > 0.7 && (l < 1.25 || ((B.pApproach || 0) > 0.9 && l < 2.3))) return go('they came right up to it');
    if (k >= 1) return go('they would not back away');
  } else d.off = (d.off || 0) + dt;
  if (d.off > 0.2 || (d.lost || 0) > 3.5) { b.stareJaw = 0; B.setPlan(B.shy ? 'avoid' : 'retreat', 'they backed away: so does it, watching them', { force: true, back: {}, calm: true }); }
}
