// The elevator's fire recall. In an alarm a building's elevators are called to the lobby and held there with their doors open
// until somebody at the security desk sets them going again, and that's how this one comes back with the power. So the
// lobby is somewhere you have to stop: the switch is in the security room.
import { outlineOn } from '../game/outline.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { keep } from '../game/save.js';
import { canvasTex } from '../render/textures.js';
import { youSay } from '../game/earshot.js';
import { tween } from '../game/things.js';

export const held = () => !!G.flag('power') && !G.flag('liftReset');

// The switch itself is a plain one: it turns whether there's power or not, and stays where it's put. With none it does nothing else:
// no lamp, no beep. Left at RUN, there's nothing to hold the elevator for when the power does come.
let set = null;
export function recallPowered() { if (set && set.run && !G.flag('liftReset')) { G.setFlag('liftReset'); G.setFlag('say.lift'); } } // (and nothing to say about it from the generator: goals.js)

const HOLD = -0.75, RUN = 0.75, KY = 0.115; // which way the knob points (about x: at the words on its plate), and its height on the panel
export function recallSwitch(floor, B) {
  const X = 10.35, Y = 1.32, Z = 16.2, H = -Math.PI / 2; // on the wall by the key cabinet, facing the desk
  B.box('door_fire', X, Y, Z, 0.09, 0.44, 0.34);
  // one printed plate: what it is, its power lamp, and the two ways the knob goes, each with a lamp of its own
  const W = 0.3, T = 0.4, S = 2048, LAMP = 0.245, face = canvasTex(W * S, T * S, (c, w, h) => {
    const at = (z) => w / 2 + z * S, up = (y) => h - (y - 0.02) * S, txt = (t, z, y, cap, fg, al = 'center') => { c.fillStyle = fg; c.textAlign = al; c.font = `bold ${cap / 0.716 * S}px Arial`; c.fillText(t, at(z), up(y - cap / 2)); };
    c.fillStyle = '#1b1c1c'; c.fillRect(0, 0, w, h); /* (dark, or your own light bleaches it and a lit lamp doesn't show) */ c.fillStyle = '#7d1a13'; c.fillRect(0, 0, w, up(0.325));
    txt('ELEVATOR 1', 0, 0.387, 0.027, '#f4eeda'); txt('FIRE RECALL', 0, 0.349, 0.019, '#f4eeda');
    txt('POWER', -0.03, 0.29, 0.024, '#f4eeda', 'left');
    c.strokeStyle = '#d8d2c0';
    txt('HOLD', -0.088, 0.205, 0.025, '#f4eeda'); txt('RUN', 0.088, 0.205, 0.025, '#f4eeda');
    c.lineWidth = 0.005 * S; for (const a of [HOLD, RUN]) { c.beginPath(); for (const r of [0.06, 0.082]) c.lineTo(at(Math.sin(a) * r), up(KY + Math.cos(a) * r)); c.stroke(); }
    c.lineWidth = 0.003 * S; c.beginPath(); c.arc(at(0), up(KY), 0.06 * S, -Math.PI / 2 + HOLD, -Math.PI / 2 + RUN); c.stroke();
    for (const z of [-0.137, 0.137]) for (const y of [0.033, 0.407]) { c.fillStyle = '#77756c'; c.beginPath(); c.arc(at(z), up(y), 0.0045 * S, 0, 7); c.fill(); }
  });
  B.plane(new THREE.MeshLambertMaterial({ map: face }), X - 0.0465, Y + 0.22, Z, W, T, H);
  const knob = new THREE.Group(); knob.position.set(X - 0.055, Y + KY, Z);
  const k = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.047, 0.03, 28), M('plastic_dark')); k.rotation.z = Math.PI / 2; knob.add(k);
  // the grip right across it, with a white line on the end that points
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.088, 0.02), M('plastic_dark')); fin.position.x = -0.025; knob.add(fin);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.04, 0.009), new THREE.MeshLambertMaterial({ color: 0xffffff })); line.position.set(-0.0405, 0.022, 0); knob.add(line); floor.group.add(knob);
  // a lamp: a lens in a steel ring, its own dark color with nothing behind it
  const lamp = (y, z, c, dark, r = 0.0135) => { const m = new THREE.MeshStandardMaterial({ color: dark, emissive: c, emissiveIntensity: 0, roughness: 0.3 }), q = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), m); q.scale.x = 0.6; q.position.set(X - 0.05, Y + y, Z + z); floor.group.add(q); B.cyl('steel', X - 0.049, Y + y, Z + z, r + 0.004, r + 0.004, 0.006, 20, 0, 0, Math.PI / 2); return m; };
  const amber = lamp(0.29, -0.06, 0xffb640, 0x1e1608, 0.017), red = lamp(LAMP, -0.09, 0xff3018, 0x2c0805), green = lamp(LAMP, 0.09, 0x30ff60, 0x06210d);
  const sw = set = { run: false }, at = (a) => { knob.rotation.x = a; }; let turn = 0, said = null;
  at(HOLD);
  floor.updaters.push(() => { const on = G.flag('power'); amber.emissiveIntensity = on ? 2.5 : 0; red.emissiveIntensity = held() ? (Math.sin(G.t * 6) > 0 ? 4 : 0.3) : 0; green.emissiveIntensity = on && !held() ? 3 : 0; });
  const pos = new THREE.Vector3(X - 0.07, floor.y + Y + KY, Z);
  floor.interact({ hlObj: [outlineOn(floor.group, [[X, Y, Z, 0.1, 0.44, 0.34]]), knob], pos, radius: 0.16, reach: 1.8, verb: 'Turn', enabled: () => !G.flag('liftReset'),
    use() {
      sw.run = !!G.flag('power') || !sw.run; G.audio.play('clack', { pos, vol: 0.8 });
      const n = ++turn, a = knob.rotation.x, b = sw.run ? RUN : HOLD; tween(0.18, (u) => { if (n === turn) at(a + (b - a) * u * u * (3 - 2 * u)); });
      if (!G.flag('power')) { if (said === null || G.t - said > 25) { youSay(said === null ? 'Nothing. There\'s no power.' : 'Still no power.', 2.8); said = G.t; } return; }
      G.setFlag('liftReset');
      G.audio.play('beep', { pos, vol: 0.5, delay: 0.2 }); if (G.world.elev) G.world.elev.released();
    } });
  keep('lobby.recall', { save: () => (sw.run ? 1 : undefined), load: (v) => { sw.run = !!v; }, after: () => { if (G.flag('liftReset')) sw.run = true; at(sw.run ? RUN : HOLD); } }); // (older runs have only the flag)
}
