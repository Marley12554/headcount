// The elevator's fire recall. In an alarm a building's elevators are called to the lobby and held there with their doors open
// until somebody at the security desk sets them going again, and that's how this one comes back with the power. So the
// lobby is somewhere you have to stop: the switch is in the security room.
import { outlineOn } from '../game/outline.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { keep } from '../game/save.js';
import { sign, tween } from '../game/things.js';

export const held = () => !!G.flag('power') && !G.flag('liftReset');

export function recallSwitch(floor, B) {
  const X = 10.35, Y = 1.32, Z = 16.2, H = -Math.PI / 2; // on the wall by the key cabinet, facing the desk
  B.box('door_fire', X, Y, Z, 0.09, 0.44, 0.34); B.box('steel', X - 0.048, Y + 0.2, Z, 0.004, 0.2, 0.28);
  sign(B, 'ELEVATOR 1', X - 0.052, Y + 0.375, Z, H, 0.28, 0.055, { bg: '#8a1f17', fg: '#f2ead8' });
  sign(B, 'FIRE RECALL', X - 0.052, Y + 0.33, Z, H, 0.24, 0.035, { bg: '#8a1f17', fg: '#f2ead8' });
  sign(B, 'HOLD      RUN', X - 0.053, Y + 0.255, Z, H, 0.24, 0.035, { bg: '#c9c4b4', fg: '#141414' });
  const knob = new THREE.Group(); knob.position.set(X - 0.055, Y + 0.13, Z);
  const k = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.03, 20), M('plastic_dark')); k.rotation.z = Math.PI / 2; knob.add(k);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.075, 0.016), M('yellow_metal')); fin.position.x = -0.018; knob.add(fin); floor.group.add(knob);
  const lamp = (z, c) => { const m = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: c, emissiveIntensity: 0, roughness: 0.4 }), q = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), m); q.position.set(X - 0.052, Y + 0.05, z); floor.group.add(q); return m; };
  const red = lamp(Z - 0.08, 0xff3018), green = lamp(Z + 0.08, 0x30ff60), at = (on) => { knob.rotation.x = on ? -0.75 : 0.75; };
  at(false);
  floor.updaters.push(() => { const on = G.flag('power'); red.emissiveIntensity = held() ? (Math.sin(G.t * 6) > 0 ? 4 : 0.3) : 0; green.emissiveIntensity = on && !held() ? 3 : 0; });
  const pos = new THREE.Vector3(X - 0.07, floor.y + Y + 0.13, Z);
  floor.interact({ hlObj: [outlineOn(floor.group, [[X, Y, Z, 0.1, 0.44, 0.34]]), knob], pos, radius: 0.16, reach: 1.8, verb: 'Turn', enabled: () => !G.flag('liftReset'),
    use() {
      G.audio.play('clack', { pos, vol: 0.8 });
      if (!G.flag('power')) { tween(0.15, (u) => { knob.rotation.x = 0.75 - Math.sin(u * Math.PI) * 0.5; }); return; }
      tween(0.18, (u) => { knob.rotation.x = 0.75 - 1.5 * u; }); G.setFlag('liftReset');
      G.audio.play('beep', { pos, vol: 0.5, delay: 0.2 }); if (G.world.elev) G.world.elev.released();
    } });
  keep('lobby.recall', { save: () => undefined, load() {}, after: () => at(!!G.flag('liftReset')) });
}
