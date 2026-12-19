// Stair A door rules per level, and the visible reason each sealed floor stays sealed.
import * as THREE from 'three';
import { Builder } from '../world/builder.js';
import { STAIR as S } from '../world/mapdraw.js';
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
  const x = S.x0 + 0.03; // stair side face of the door plane (x=18.5 + leaf)
  const tape = new THREE.MeshStandardMaterial({ map: label('CAUTION  CAUTION  CAUTION', { w: 512, h: 32, bg: '#c9a227', fg: '#111', font: 'bold 22px Arial', grime: 0.2 }), roughness: 0.6, side: THREE.DoubleSide });
  const abate = new THREE.MeshStandardMaterial({ map: label('', { w: 256, h: 256, bg: '#e6e0cc', fg: '#8a1a10', lines: ['DANGER', 'ASBESTOS', 'ABATEMENT', 'AUTHORIZED', 'PERSONNEL ONLY'], font: 'bold 30px Arial', grime: 0.3 }), roughness: 0.7 });
  const oos = new THREE.MeshStandardMaterial({ map: label('', { w: 256, h: 128, bg: '#e6e0cc', fg: '#222', lines: ['FLOOR CLOSED', 'NO ACCESS', 'SEE FACILITIES'], font: 'bold 26px Arial', grime: 0.3 }), roughness: 0.7 });
  for (const [L, d] of stair.doors) {
    const cfg = stair.cfg.doors[L];
    if (!cfg || !cfg.seal && !cfg.chain) continue;
    const y = L * 4;
    const seal = cfg.seal || 'chainroof';
    if (seal === 'boards') {
      B.box('plywood', x + 0.03, y + 0.05, 20.5, 0.02, 2.0, 1.15);
      B.box('plywood', x + 0.06, y + 0.4, 20.5, 0.03, 0.18, 1.5, 0, 0.9);
      B.box('plywood', x + 0.06, y + 0.4, 20.5, 0.03, 0.18, 1.5, 0, -0.9);
      for (let k = 0; k < 6; k++) B.box('steel', x + 0.08, y + 0.3 + k * 0.33, 20.0 + (k % 2) * 1.0, 0.01, 0.01, 0.01);
    } else if (seal === 'chain' || seal === 'chainroof') {
      for (let k = 0; k < 14; k++) {
        const t = k / 13;
        B.push(x + 0.06, y + 1.05 + Math.sin(t * Math.PI) * -0.12, 20.18 + t * 0.62, 0, k * 0.8, 0);
        B.box('steel_dark', 0, 0, 0, 0.012, 0.03, 0.05);
        B.pop();
      }
      B.box('yellow_metal', x + 0.08, y + 0.86, 20.5, 0.03, 0.08, 0.06);
      B.box('steel', x + 0.075, y + 0.95, 20.5, 0.02, 0.05, 0.03);
    } else if (seal === 'welded') {
      for (let k = 0; k < 9; k++) B.box('rust', x + 0.01, y + 0.15 + k * 0.22, 21.0 - 0.02, 0.03, 0.12, 0.06);
      for (let k = 0; k < 4; k++) B.box('rust', x + 0.01, y + 2.08, 20.1 + k * 0.25, 0.03, 0.06, 0.12);
      B.box('steel_dark', x + 0.05, y + 0.95, 20.4, 0.06, 0.12, 1.2);
    } else if (seal === 'tape') {
      for (const [yy, rot] of [[1.5, 0.5], [1.1, -0.45], [0.6, 0.35]]) B.plane(tape, x + 0.05, y + yy, 20.5, 1.3, 0.07, -Math.PI / 2, 0, rot);
      B.plane(abate, x + 0.04, y + 1.4, 20.5, 0.42, 0.42, -Math.PI / 2);
    } else if (seal === 'reader') {
      B.box('plastic_dark', x + 0.05, y + 1.15, 21.15, 0.03, 0.13, 0.09);
      B.plane(oos, x + 0.04, y + 1.45, 20.55, 0.4, 0.2, -Math.PI / 2);
    }
  }
  B.finish(stair.group);
}

export { BUILT };
