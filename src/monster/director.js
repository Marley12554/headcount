// Decides when the thing comes to look, how bold it is, and when it is allowed to stop looking.
// Nothing here is a scripted scare: it only chooses a kind of visit and lets the monster find its own spot.
import { G } from '../game/state.js';
import { clamp } from '../util.js';

const UPPER = [3, 7, 10, 14, 18];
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
  update(dt) {
    const mo = G.monster, p = G.player;
    if (!mo || G.state !== 'play' || this.finale) return;
    const z = p.zone, k = z ? z.kind : 'outside';
    if (k !== 'outside' && k !== 'gondola') this.insideT += dt;
    if (k === 'floor') this.visited.add(z.level);
    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) { const f = this.pending.fn; this.pending = null; f(); }
      return;
    }
    if (mo.active) return;
    // loud things bring it sooner
    for (const n of G.noises) if (G.t - n.t < dt * 1.5 && n.r > 9) this.cool -= n.r * 0.15;
    this.cool -= dt;
    // the stairwell: only ever a face looking down (or up) the well
    if (k === 'stair') {
      this.stairT += dt;
      if (this.cool <= 0 && this.stairT > 3 && this.insideT > 120 && p.pitch !== undefined && this.wellDone < 3 && Math.random() < dt * 0.25) {
        if (mo.startWell()) { this.wellDone++; this.began(); }
      }
      return;
    }
    this.stairT = 0;
    if (k !== 'floor' || z.level === 20) return;
    if (this.insideT < 75 || this.cool > 0) return;
    if (p.camAnim || p.lockMove) return;
    const L = z.level, ph = this.phase;
    const r = Math.random();
    let ok = false;
    if (ph === 0) {
      // before the lights: only ever far off, and gone when looked at
      ok = r < 0.7 ? mo.startPeek(L, { dmin: 9, dmax: 16, behind: 0.6 }) : mo.startStand(L);
    } else {
      const wPeek = ph === 1 ? 0.45 : 0.35, wCreep = ph === 1 ? 0.35 : 0.45;
      if (r < wPeek) ok = mo.startPeek(L, { dmin: 4, dmax: 13, behind: 1 });
      else if (r < wPeek + wCreep) ok = mo.startCreep(L);
      else ok = mo.startStand(L);
      if (!ok) ok = mo.startPeek(L, { dmin: 4, dmax: 15, behind: 0.5 });
    }
    if (ok) this.began();
    else this.cool = 4; // nowhere to stand right now: try again shortly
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
  onRespawn() { this.cool = 40; this.pending = null; }
  // story beats elsewhere in the building
  onEvent(name, pos) {
    const mo = G.monster; if (!mo) return;
    const p = G.player;
    if (name === 'maint') { this.boldness = clamp(this.boldness + 0.15, 0.1, 0.92); if (!mo.active) this.cool = Math.min(this.cool, 12); }
    else if (name === 'knock' && pos) {
      // something heard that. it comes to see what it was.
      if (mo.active || this.phase < 1) return;
      const L = Math.round(pos.y / 4);
      // where the knocking came from: whoever was standing at the door, not the room behind it
      const near = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 3;
      const at = near ? { x: p.pos.x, y: pos.y, z: p.pos.z } : { x: pos.x, y: pos.y, z: pos.z };
      let tries = 0;
      const go = () => {
        if (mo.active || !p.zone || p.zone.kind !== 'floor' || p.zone.level !== L) return;
        if (mo.startInvestigate(L, at)) this.began();
        else if (++tries < 4) this.pending = { t: 1.5, fn: go };
      };
      this.pending = { t: rand(5, 9), fn: go };
    } else if (name === 'indexOff') {
      // it knows what was just done to it
      const L = p.zone && p.zone.level;
      this.pending = { t: 5, fn: () => this.forceHunt(L) };
    } else if (name === 'bmu') {
      // the alarm on the roof. it comes up the stairs and out of the door.
      this.pending = { t: rand(9, 12), fn: () => this.roofHunt() };
    } else if (name === 'gondola') {
      this.finale = true; this.pending = null;
      if (mo.active && mo.state !== 'kill') mo.vanish();
    }
  }
  forceHunt(L) {
    const mo = G.monster, p = G.player;
    if (!p.zone || p.zone.kind !== 'floor' || p.zone.level !== L) return;
    if (mo.active) { if (mo.state !== 'hunt' && mo.state !== 'kill') mo.startHunt(L); return; }
    const sp = mo.findHidden(L, { dmin: 10, dmax: 18, behind: 0.6 });
    if (sp) { mo.startHunt(L, sp); this.began(); }
  }
  roofHunt() {
    const mo = G.monster, p = G.player, st = G.world.stair;
    if (this.finale || mo.active) return;
    const d = st && st.door(20);
    if (!p.zone || p.zone.kind !== 'floor' || p.zone.level !== 20 || !d) { this.pending = { t: 6, fn: () => this.roofHunt() }; return; }
    // through the stair door, which it opens
    mo.startHunt(20, { x: 17.4, y: 80, z: 20.5 });
    d.open(17.4, 20.5, 1.4, false);
    this.began();
  }
}
