import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';

const _v = new THREE.Vector3(), _e = new THREE.Vector3();

// Interactable: {pos: Vector3|fn, radius, level|zoneTest, use(), hold?: seconds, onHold(p), enabled(): bool, reach, hint}
export class Interact {
  constructor() { this.items = []; this.target = null; this.holdT = 0; this.holding = null; this.cooldown = 0; }
  add(it) { it.reach = it.reach || 2.1; it.radius = it.radius || 0.3; this.items.push(it); return it; }
  remove(it) { this.items = this.items.filter((x) => x !== it); }
  update(dt) {
    const p = G.player;
    this.cooldown -= dt;
    if (!p || p.lockMove || p.camAnim || G.ui.reading || G.state !== 'play') {
      this.target = null; this.holding = null; G.ui.setReticle(0, 0); return;
    }
    const eye = p.eyePos(_e);
    const fwd = p.fwd;
    let best = null, bestT = 1e9;
    const lvl = p.zone ? p.zone.level : 0;
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) continue;
      if (it.level !== undefined && it.level !== null && it.level !== lvl && !(it.anyLevel)) continue;
      if (it.zoneTest && !it.zoneTest(p.zone)) continue;
      const pos = typeof it.pos === 'function' ? it.pos() : it.pos;
      if (it.hitTest) {
        // things with a real shape (doors): the crosshair has to be on the thing itself
        const tHit = it.hitTest(eye, fwd);
        if (tHit < 0 || tHit > it.reach) continue;
        if (G.world && !it.noOcclusion) {
          const hit = G.world.raycast(eye, fwd, tHit + 0.01, it.door || null);
          if (hit && hit.t < tHit - 0.03) continue;
        }
        const score = 0.15 * tHit + (it.bias || 0); // (bias: something lying on it goes first)
        if (score < bestT) { bestT = score; best = it; }
        continue;
      }
      _v.subVectors(pos, eye);
      const dist = _v.length();
      if (dist > it.reach + it.radius) continue;
      // ray-sphere
      const tca = _v.dot(fwd);
      if (tca < -it.radius) continue;
      const d2 = dist * dist - tca * tca;
      const rad = it.radius * (it.looseAim ? 1.6 : 1);
      if (d2 > rad * rad) continue;
      const tHit = tca - Math.sqrt(Math.max(0, rad * rad - d2));
      if (tHit > it.reach) continue;
      // occlusion
      if (G.world && !it.noOcclusion) {
        const hit = G.world.raycast(eye, fwd, Math.max(0.05, tca - it.radius * 0.5));
        if (hit && hit.t < tca - it.radius - 0.05) continue;
        if (!it.throughGlass && G.world.glassBlocks(eye, pos)) continue;
        if (G.world.wallBlocks(eye, pos)) continue; // (something hung on the other side of the wall you're looking at)
      }
      // what the crosshair is most nearly on wins, not whichever invisible sphere is nearest the eye
      const score = Math.sqrt(Math.max(0, d2)) + 0.15 * tHit;
      if (score < bestT) { bestT = score; best = it; }
    }
    this.target = best;
    let prog = 0;
    if (best && best.hold) {
      if (input.down('KeyE') && this.holding === best) {
        this.holdT += dt;
        prog = best.progress ? best.progress() : Math.min(1, this.holdT / best.hold);
        if (best.onHold) best.onHold(prog, dt);
        if (this.holdT >= best.hold) { this.holding = null; this.holdT = 0; best.use(); this.cooldown = 0.3; }
      } else if (input.hit('KeyE') && this.cooldown <= 0) {
        this.holding = best; this.holdT = 0; if (best.onHoldStart) best.onHoldStart();
      } else if (!input.down('KeyE')) {
        if (this.holding && this.holding.onHoldCancel) this.holding.onHoldCancel();
        this.holding = null; this.holdT = 0;
      }
    } else {
      if (this.holding && this.holding.onHoldCancel) this.holding.onHoldCancel();
      this.holding = null; this.holdT = 0;
      if (best && input.hit('KeyE') && this.cooldown <= 0) { this.cooldown = 0.25; best.use(); }
    }
    if (best && best.progress && !prog) prog = best.progress();
    G.ui.setReticle(best ? 1 : 0, prog);
  }
}
