// Decides when the thing comes to look, how bold it is, and when it is allowed to stop looking.
// Nothing here is a scripted scare: it only chooses a kind of visit and lets the monster find its own spot.
import { UPPER, ROOF } from '../world/tower.js';
import { G } from '../game/state.js';
import { clamp } from '../util.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class Director {
  constructor() {
    this.boldness = 0.15;
    this.cool = 80;          // seconds until it may visit
    this.insideT = 0;        // time spent inside the building
    this.visited = new Set();
    this.encounters = 0;
    this.stairT = 0; this.wellDone = 0;
    this.pending = null;     // a forced event waiting to happen {t, fn}
    this.finale = false;
    this.hunts = 0;
    G.director = this;
  }
  get phase() {
    if (!G.flag('power')) return 0;
    if (G.flag('maint')) return 3;
    const up = UPPER.filter((L) => this.visited.has(L)).length;
    return up >= 2 ? 2 : 1;
  }
  canHunt() { return this.phase >= 2 && !this.finale; }
  // it no longer sends the thing anywhere: the thing walks the building on its own (see brain.js). This only
  // keeps time: how long you've been inside, which floors, and story beats waiting to land
  update(dt) {
    const mo = G.monster, p = G.player;
    if (!mo || G.state !== 'play') return;
    // you got on to the way down and thought better of it: it isn't over after all, and it's still in the building
    const R = G.roofST;
    if (this.finale && !mo.finale && R && !R.riding && !R.stepping && !R.landed && !R.steppedOff) {
      this.finale = false; mo.comeBack();
      if (R.on) this.arm('roof', rand(9, 14));
    }
    if (this.finale) return;
    const z = p.zone, k = z ? z.kind : 'outside';
    if (k !== 'outside' && k !== 'gondola') this.insideT += dt;
    if (k === 'floor') this.visited.add(z.level);
    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) { const f = this.pending.fn; this.pending = null; f(); }
    }
  }
  began() {
    this.encounters++;
    this.boldness = clamp(this.boldness + 0.06, 0.1, 0.92);
    this.cool = 9999; // held until the visit ends
  }
  nextCool() {
    const ph = this.phase;
    const [a, b] = ph === 0 ? [95, 150] : ph === 1 ? [45, 85] : ph === 2 ? [35, 70] : [25, 55];
    return rand(a, b);
  }
  onEnd(kind) {
    if (kind === 'relocate') return;
    this.cool = this.nextCool();
  }
  onNoticed(state, d) { this.boldness = clamp(this.boldness + 0.03, 0.1, 0.92); }
  onHunt() { this.hunts++; this.cool = 9999; }
  onKill() { this.boldness = clamp(this.boldness - 0.2, 0.1, 0.92); }
  onRespawn() { this.pending = null; }
  // something it will do about what you did, in t seconds
  arm(what, t, L) { this.pending = { what, t, L, fn: () => (what === 'roof' ? this.roofHunt() : this.forceHunt(L)) }; }
  // story beats elsewhere in the building
  onEvent(name, pos) {
    const mo = G.monster; if (!mo) return;
    const p = G.player, B = mo.brain;
    if (name === 'maint') { this.boldness = clamp(this.boldness + 0.15, 0.1, 0.92); }
    else if (name === 'knock' && pos) {
      // it hears that, if it's anywhere it could (the brain decides): a knock carries a long way
      const L = Math.round(pos.y / 4);
      const near = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 3;
      const at = near ? { x: p.pos.x, y: pos.y, z: p.pos.z } : pos;
      const n = { x: at.x, y: L * 4, z: at.z, r: 26, kind: 'knock', level: L, src: null };
      if (B.hears(n) || B.myPlace().level === L) B.heard(n);
    } else if (name === 'indexOff') {
      // it knows what was just done to it, and where: it comes for you, from wherever it is
      const L = p.zone && p.zone.level;
      this.arm('index', 5, L);
    } else if (name === 'bmu') {
      // the alarm on the roof. it comes up the stairs and out of the door, which it breaks open
      this.arm('roof', rand(4, 6));
    } else if (name === 'gondola') {
      this.finale = true; this.pending = null;
      if (mo.active && mo.state !== 'kill') mo.vanish();
    }
  }
  forceHunt(L) {
    const mo = G.monster, p = G.player;
    if (!p.zone || p.zone.kind !== 'floor' || p.zone.level !== L) return;
    mo.brain.told({ where: 'floor', level: L, x: p.pos.x, y: p.pos.y, z: p.pos.z }, 'hunt', 'it knows what you did, and where');
    this.hunts++;
  }
  roofHunt() {
    const mo = G.monster, p = G.player;
    if (this.finale) return;
    mo.brain.k.roofOpen = true;
    mo.brain.told({ where: 'floor', level: ROOF, x: p.pos.x, y: p.pos.y, z: p.pos.z }, 'hunt', 'the alarm: it knows where that is');
    this.hunts++;
  }
}
