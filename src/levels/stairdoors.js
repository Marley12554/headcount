// The stair doors' rules per level, for each stairwell, and the visible reason each sealed floor stays sealed.
import * as THREE from 'three';
import { Builder } from '../world/builder.js';
import { STAIR as S } from '../world/mapdraw.js';
import { SD } from '../world/stair.js';
import { G } from '../game/state.js';
import { label } from '../render/textures.js';
import * as P from '../world/props.js';
import { slatTex } from './lobby.js';

const BUILT = new Set([-2, -1, 0, 3, 7, 10, 14, 18, 20]);
const SEALS = ['boards', 'chain', 'welded', 'tape', 'reader', 'boards', 'chain', 'tape', 'welded', 'reader', 'chain', 'boards', 'tape', 'welded'];

// (a side here is -1 for the floor's side of the door and 1 for the stairs', whichever way the stairwell stands)
export function stairConfig(place) {
  const doors = {};
  let si = place.id === 'B' ? 5 : 0;
  for (let L = place.min; L <= place.max; L++) {
    if (L === -2) doors[L] = { lock: null, plate: 'MECHANICAL' };
    else if (L === -1) doors[L] = { lock: null, plate: 'PARKING' };
    else if (L === 0) doors[L] = { lock: null, plate: 'LOBBY · EXIT' };
    else if (L === 3 && place.id === 'B') doors[L] = { lock: { type: 'oneway', side: -1 }, plate: 'CLAIMS' }; // (Stair A's is barricaded)
    else if (L === 3) doors[L] = { lock: { type: 'blocked' }, barricade: true, plate: 'CLAIMS', monsterOk: false };
    else if (L === 7) doors[L] = { lock: { type: 'oneway', side: -1 }, plate: 'RECORDS' };
    else if (L === 10) doors[L] = { lock: { type: 'jammed' }, plate: 'PEOPLE & CULTURE' };
    else if (L === 14) doors[L] = { lock: { type: 'card', side: 1, card: 'badge3', free: true, keep: true }, reader: { side: 1 }, plate: 'DATA CENTER' };
    else if (L === 18) doors[L] = { lock: { type: 'card', side: 1, flag: 'maint', free: true, keep: true }, reader: { side: 1 }, plate: 'EXECUTIVE' };
    else if (L === 20) doors[L] = { lock: { type: 'chain', side: 1 }, plate: 'ROOF', chain: true };
    else doors[L] = { lock: { type: 'never' }, plate: 'NO RE-ENTRY', seal: SEALS[si++ % SEALS.length], monsterOk: false };
  }
  return { doors };
}

// meshes that explain why a sealed floor is sealed. Added on the stair side of each door.
export function decorateSeals(stair) {
  const B = new Builder();
    const tape = new THREE.MeshStandardMaterial({ map: label('CAUTION  CAUTION  CAUTION', { w: 512, h: 32, bg: '#c9a227', fg: '#111', font: 'bold 22px Arial', grime: 0.2 }), roughness: 0.6, side: THREE.DoubleSide });
  const abate = new THREE.MeshStandardMaterial({ map: label('', { w: 256, h: 256, bg: '#e6e0cc', fg: '#8a1a10', lines: ['DANGER', 'ASBESTOS', 'ABATEMENT', 'AUTHORIZED', 'PERSONNEL ONLY'], font: 'bold 30px Arial', grime: 0.3 }), roughness: 0.7 });
  const oos = new THREE.MeshStandardMaterial({ map: label('', { w: 256, h: 128, bg: '#e6e0cc', fg: '#222', lines: ['FLOOR CLOSED', 'NO ACCESS', 'SEE FACILITIES'], font: 'bold 26px Arial', grime: 0.3 }), roughness: 0.7 });
  // the shaft's wall face is at S.x0; the closed leaf's stair-side face is just inside the opening
  const wf = S.x0, df = 18.5 + 0.0225, a0 = SD.a0, a1 = SD.a1, ac = (a0 + a1) / 2;
  for (const [L, d] of stair.doors) {
    const cfg = stair.cfg.doors[L];
    if (!cfg || !cfg.seal && !cfg.chain) continue;
    const y = L * 4;
    const seal = cfg.seal || 'chainroof';
    if (seal === 'boards') {
      // plywood screwed to the wall face either side of the opening
      B.box('plywood', wf + 0.014, y + 0.05, ac, 0.02, 2.0, a1 - a0 + 0.3);
      B.box('plywood', wf + 0.035, y + 0.4, ac, 0.03, 0.18, a1 - a0 + 0.5, 0, 0.9);
      B.box('plywood', wf + 0.035, y + 0.4, ac, 0.03, 0.18, a1 - a0 + 0.5, 0, -0.9);
      for (let k = 0; k < 6; k++) B.box('steel', wf + 0.022, y + 0.3 + k * 0.33, a0 - 0.08 + (k % 2) * (a1 - a0 + 0.16), 0.006, 0.012, 0.012);
    } else if (seal === 'chain' || seal === 'chainroof') {
      // a chain run between two eye bolts in the wall, across the door at handle height, padlocked
      const za = a0 - 0.1, zb = a1 + 0.1, yc = y + 1.02;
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
    } else if (seal === 'welded') {
      // beads along the latch edge and the head, and a flat bar welded across the leaf
      for (let k = 0; k < 9; k++) B.box('rust', df + 0.012, y + 0.15 + k * 0.22, a0 + 0.06, 0.024, 0.12, 0.05);
      for (let k = 0; k < 4; k++) B.box('rust', df + 0.012, y + 2.08, a0 + 0.15 + k * 0.28, 0.024, 0.05, 0.12);
      B.box('steel_dark', df + 0.011, y + 0.9, ac, 0.018, 0.12, a1 - a0 - 0.12);
    } else if (seal === 'tape') {
      for (const [yy, rot, k] of [[1.5, 0.45, 0], [1.1, -0.4, 1], [0.6, 0.32, 2]]) B.plane(tape, wf + 0.004 + k * 0.0015, y + yy, ac, (a1 - a0) / Math.cos(rot) + 0.1, 0.07, Math.PI / 2, 0, rot);
      B.plane(abate, df + 0.002, y + 1.4, ac, 0.42, 0.42, Math.PI / 2);
    } else if (seal === 'reader') {
      B.box('plastic_dark', wf + 0.015, y + 1.15, a0 - 0.12, 0.03, 0.13, 0.09);
      B.plane(oos, df + 0.002, y + 1.45, ac, 0.4, 0.2, Math.PI / 2);
    }
  }
  B.finish(stair.group);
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
  const at = new THREE.Vector3(T.X(wx - 0.12), 1.05, T.Z(zc)), it = { pos: at, radius: 0.4, reach: 1.6, anyZone: true, enabled: () => !!G.flag('sealed'), use() { G.audio.play('rattle', { pos: at, vol: 0.7 }); G.noise(at.x, 0, at.z, 8, 'rattle'); } };
  G.interact.add(it);
}

export { BUILT };
