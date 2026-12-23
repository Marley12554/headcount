// The player's body reacting to the monster: one danger value, 0..1, that drives the heartbeat (heartbeat.js) and
// the tunnel vision (the renderer's final pass). It comes up fast when the monster is onto you and settles slowly
// once you've lost it. Only reads the monster; never changes what it does.
import { G } from './state.js';
import { HEARTBEAT_ON, HeartClock, renderBeat, smoothDanger } from './heartbeat.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const placeOf = (pos, zone) => {
  const k = zone ? zone.kind : 'outside';
  if (k === 'floor' || k === 'plenum') return { where: 'floor', level: zone.level };
  if (k === 'stair' || k === 'elev') return { where: k, level: Math.round(pos.y / 4), stair: zone.stair };
  return { where: 'outside', level: null };
};
// the audio is scheduled this far ahead, and the throb at the edges of the view waits the same, so they land together
const LAG = 0.05;

export class Heart {
  constructor() { this.clock = new HeartClock(); this.danger = 0; this.want = 0; this.forced = null; this.why = ''; }
  reset() { this.danger = 0; this.want = 0; this.clock.reset(); }
  // how bad it is right now, before smoothing
  target() {
    const mo = G.monster, p = G.player;
    if (!mo || !p) return 0;
    if (mo.state === 'kill' || mo.state === 'carry') { this.why = 'caught'; return 1; }
    if (!mo.active || (G.state !== 'play' && G.state !== 'cut')) { this.why = ''; return clamp((p.fear || 0) * 0.7, 0, 1); }
    const B = mo.brain || {}, plan = B.plan;
    const me = B.myPlace ? B.myPlace() : { where: 'floor', level: mo.level }, pp = placeOf(p.pos, p.zone);
    const same = me.where === pp.where && (me.where === 'stair' ? me.stair === pp.stair : me.level === pp.level);
    const d = same ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) + Math.max(0, Math.abs(mo.pos.y - p.pos.y) - 1.5) : Infinity;
    const close = clamp((16 - d) / 13, 0, 1); // 1 within 3 m, nothing past 16 m
    const bel = B.k && B.k.belief, age = bel && bel.who === 'player' ? G.t - bel.t : Infinity;
    let t = 0, why = '';
    const up = (v, w) => { if (v > t) { t = v; why = w; } };
    // it sees you
    if (B.seeP) up(0.45 + 0.45 * close, 'it sees you');
    // it's coming for you (or charging), seeing you or only just lost sight of you
    if ((plan === 'hunt' || mo.state === 'hunt') && (B.seeP || age < 6)) up(0.8 + 0.2 * close, 'it is coming for you');
    // it's coming on under your stare
    if (plan === 'stare') up(0.6 + 0.35 * close, 'it comes on while you look');
    // it knows where you are and is working its way in
    if (plan === 'stalk' && age < 5 && same) up(0.25 + 0.4 * close, 'it is creeping in on you');
    // it's hunting around where it last had you, close by
    if ((plan === 'search' || plan === 'investigate') && age < 12 && same) up(0.2 + 0.35 * close, 'it is looking for you');
    // close, whatever it knows
    if (same) up(0.4 * clamp((7 - d) / 5, 0, 1), 'it is close');
    // you've seen it
    up(clamp((p.fear || 0) * 0.75, 0, 1), 'you saw it');
    this.why = why;
    return t;
  }
  update(dt) {
    if (!(dt > 0)) return;
    this.want = this.forced ?? this.target();
    this.danger = this.forced ?? smoothDanger(this.danger, this.want, dt);
    const beats = this.clock.step(dt, this.danger);
    const A = G.audio;
    if (HEARTBEAT_ON && A && A.ok && beats.length) {
      const now = A.ctx.currentTime, sr = A.ctx.sampleRate;
      for (const b of beats) A.heartBeat(renderBeat(sr, b.part, b.k), b.vol, now + LAG + b.at - dt);
    }
    const U = G.renderer && G.renderer.uniforms;
    if (U && U.tunnel) {
      U.tunnel.value = clamp((this.danger - 0.05) / 0.95, 0, 1);
      U.tpulse.value = this.clock.level > 0 || this.danger > 0.05 ? this.clock.pulse(LAG) : 0;
    }
  }
  info() { return { danger: +this.danger.toFixed(3), want: +this.want.toFixed(3), why: this.why, bpm: Math.round(this.clock.bpm), level: +this.clock.level.toFixed(2), on: HEARTBEAT_ON }; }
}
