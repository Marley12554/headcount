// Stair A door rules per level, and the visible reason each sealed floor stays sealed.
import * as THREE from 'three';
import { Builder } from '../world/builder.js';
import { STAIR as S } from '../world/mapdraw.js';
import { SD } from '../world/stair.js';
import { G } from '../game/state.js';
import { label } from '../render/textures.js';

const BUILT = new Set([-2, -1, 0, 3, 7, 10, 14, 18, 20]);
const SEALS = ['boards', 'chain', 'welded', 'tape', 'reader', 'boards', 'chain', 'tape', 'welded', 'reader', 'chain', 'boards', 'tape', 'welded'];

export function stairConfig() {
  const doors = {};
  let si = 0;
  for (let L = -2; L <= 20; L++) {
    if (L === -2) doors[L] = { lock: null, plate: 'MECHANICAL' };
    else if (L === -1) doors[L] = { lock: null, plate: 'PARKING' };
    else if (L === 0) doors[L] = { lock: null, plate: 'LOBBY · EXIT' };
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
      B.box('steel_dark', df + 0.008, y + 0.9, ac, 0.016, 0.12, a1 - a0 - 0.12);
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

export { BUILT };
