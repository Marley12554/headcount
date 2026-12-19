// Turn an interactable into a hold-to-pry interaction while a condition holds
// (crowbar in hand, lock still on). Tapping still runs the normal use().
import { G } from './state.js';

export function pryable(it, { sec = 2.4, can, pos, onDone, onTick, sound = 'pry', noise = 14 }) {
  const baseUse = it.use.bind(it);
  let creakT = 0, started = false;
  Object.defineProperty(it, 'hold', { get: () => (can() ? sec : 0), configurable: true });
  it.onHoldStart = () => {
    started = true; creakT = 0;
    const p = pos();
    G.audio.play('clack', { pos: p, vol: 0.6 });
  };
  it.onHold = (k, dt) => {
    creakT -= dt;
    if (creakT <= 0) {
      creakT = 0.38 + Math.random() * 0.25;
      G.audio.play('creak', { pos: pos(), vol: 0.35 + k * 0.5, f: 140 + k * 120 });
    }
    G.player.shake = Math.max(G.player.shake, 0.002 + k * 0.004);
    if (onTick) onTick(k, dt);
  };
  it.onHoldCancel = () => { if (started) G.audio.play('clack', { pos: pos(), vol: 0.3 }); started = false; if (onTick) onTick(0, 0); };
  it.use = () => {
    if (can() && started) {
      started = false;
      const p = pos();
      G.audio.play(sound, { pos: p, vol: 1.2 });
      G.noise(p.x, p.y, p.z, noise, 'pry');
      onDone();
      return;
    }
    baseUse();
  };
  return it;
}
