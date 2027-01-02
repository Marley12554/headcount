// The stair doors' rules per level, for each stairwell, and the chain on the roof's.
import { outline } from '../game/outline.js';
import { BASEMENT, PEOPLE, EXEC, ROOF } from '../world/tower.js';
import * as THREE from 'three';
import { Builder } from '../world/builder.js';
import { STAIR as S } from '../world/mapdraw.js';
import { SD } from '../world/stair.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import * as P from '../world/props.js';
import { slatTex } from './lobby.js';
import { shuttered } from '../game/met.js';


// (a side here is -1 for the floor's side of the door and 1 for the stairs', whichever way the stairwell stands)
export function stairConfig(place) {
  const doors = {};
  for (let L = place.min; L <= place.max; L++) {
    if (L === BASEMENT) doors[L] = { lock: null, plate: 'MECHANICAL' };
    else if (L === 0) doors[L] = { lock: null, plate: 'LOBBY · EXIT' };
    else if (L === PEOPLE) doors[L] = { lock: { type: 'jammed' }, plate: 'PEOPLE & CULTURE' };
    else if (L === EXEC) doors[L] = { lock: { type: 'card', side: 1, card: 'card2', free: true, keep: true }, reader: { side: 1 }, plate: 'EXECUTIVE' };
    else if (L === ROOF) doors[L] = { lock: { type: 'chain', side: 1 }, plate: 'ROOF', chain: true };
  }
  return { doors };
}

// the padlocked chain across the roof door, on the stair side
export function roofChain(stair) {
  if (!stair.cfg.doors[ROOF]) return;
  const B = new Builder(), wf = S.x0, y = ROOF * 4, ac = (SD.a0 + SD.a1) / 2; // (the shaft's wall face is at S.x0)
  // run between two eye bolts in the wall, across the door at handle height
  const za = SD.a0 - 0.1, zb = SD.a1 + 0.1, yc = y + 1.02;
  for (const zz of [za, zb]) { B.cyl('steel', wf + 0.02, yc, zz, 0.008, 0.008, 0.04, 6, 0, 0, Math.PI / 2); B.cyl('steel', wf + 0.045, yc, zz, 0.02, 0.02, 0.008, 10, 0, 0, Math.PI / 2); }
  const n = 22;
  for (let k = 0; k <= n; k++) {
    const t = k / n, zz = za + (zb - za) * t, yy = yc - Math.sin(t * Math.PI) * 0.1;
    B.push(wf + 0.05, yy, zz, 0, 0, k % 2 ? 0 : Math.PI / 2);
    B.box('steel_dark', 0, -0.012, 0, 0.012, 0.024, 0.07);
    B.pop();
  }
  B.box('yellow_metal', wf + 0.05, yc - 0.1 - 0.12, ac, 0.03, 0.08, 0.06);
  B.box('steel', wf + 0.05, yc - 0.1 - 0.04, ac, 0.02, 0.05, 0.03);
  // it hangs there only as long as it holds the door; broken, it's a heap at the foot of the jamb
  const hang = new THREE.Group(), heap = new THREE.Group(), H = new Builder(); stair.group.add(hang, heap); B.finish(hang);
  for (let k = 0; k <= n; k++) { const a = k * 0.9, q = 0.03 + (k % 7) * 0.011; H.push(wf + 0.13 + Math.cos(a) * q, y + 0.012 + (k % 4) * 0.011, za + 0.02 + Math.sin(a) * q * 1.5, a, 0, k % 2 ? 0 : Math.PI / 2); H.box('steel_dark', 0, -0.012, 0, 0.012, 0.024, 0.07); H.pop(); }
  H.box('yellow_metal', wf + 0.2, y, za + 0.1, 0.06, 0.03, 0.08, 0.6);
  H.finish(heap);
  const d = stair.door(ROOF); stair.onRoofChain = () => { const on = !!(d && d.lock && d.lock.type === 'chain'); hang.visible = on; heap.visible = !on; }; stair.onRoofChain();
  keep('stair.chain.' + stair.place.id, { save: () => undefined, load() {}, after: () => stair.onRoofChain(), reset: () => stair.onRoofChain() });
}

// Stair B's way out at ground level: a steel exit door in the shaft's west wall, across the landing from its door in.
// It's one of the building's exterior openings, so the lockdown brings a shutter down over it like the rest, and that
// happens before anyone can have walked this far.
export function westExit(stair) {
  const B = new Builder(), T = stair.place, wx = S.x1, zc = 20.5;
  for (const s of [-1, 1]) B.box('steel_dark', wx - 0.03, 0, zc + s * 0.56, 0.06, 2.18, 0.08);
  B.box('steel_dark', wx - 0.03, 2.1, zc, 0.06, 0.08, 1.2);
  B.box('door_steel', wx - 0.015, 0, zc, 0.03, 2.1, 1.04);
  B.box('steel', wx - 0.07, 0.98, zc, 0.04, 0.05, 0.8);
  for (const s of [-1, 1]) B.box('steel', wx - 0.045, 0.97, zc + s * 0.38, 0.03, 0.07, 0.04);
  B.box('steel_dark', wx - 0.11, 2.3, zc, 0.2, 0.2, 1.36); // the shutter's housing, and its guides
  for (const s of [-1, 1]) B.box('steel_dark', wx - 0.11, 0, zc + s * 0.65, 0.06, 2.3, 0.05);
  P.exitSign(B, wx - 0.025, 2.72, zc, Math.PI / 2);
  B.finish(stair.group);
  const m = new THREE.MeshStandardMaterial({ map: slatTex(false), roughness: 0.5, metalness: 0.6 });
  m.map.repeat.set(1.26 / 0.8, 2.3 / 0.8);
  const sh = stair.exitShutter = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.3), m);
  sh.position.set(wx - 0.11, 1.15, zc); sh.rotation.y = -Math.PI / 2; sh.visible = false; stair.group.add(sh);
  const outer = outline([[0.37, 0, T.Z(zc), 0.07, 2.1, 1.04]]); stair.group.parent ? stair.group.parent.add(outer) : 0; // (the same door from the yard, where there's no shutter)
  const at = new THREE.Vector3(T.X(wx - 0.12), 1.05, T.Z(zc)), it = { pos: at, radius: 0.4, reach: 1.6, anyZone: true, framed: true, hlObj: () => (G.player.pos.x < 0.5 ? outer : sh), enabled: () => !!G.flag('sealed'), use() { G.audio.play('rattle', { pos: at, vol: 0.7 }); G.noise(at.x, 0, at.z, 8, 'rattle'); shuttered(); } };
  G.interact.add(it);
}
