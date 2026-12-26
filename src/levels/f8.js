// 8: Records. A windowless mobile storage room (ten units on rails, one aisle open at a time), tall static
// stacks with blind ends, the records office, the reading room, and a cage of boxes nobody came back for.
import { RECORDS, DATA, floorName } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from '../game/keycolors.js';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep, takes } from '../game/save.js';
import { note, sign, tween, wait, readNote, paperMaterial, takeIntoHand } from '../game/things.js';
import { heldModel } from '../game/viewmodel.js';
import { Builder } from '../world/builder.js';
import { coreDressing, emergency, powerTroffers, exitFixture } from './common.js';
import { mulberry32, clamp, easeInOut } from '../util.js';
import { pushBox } from '../world/stair.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 2.8;
const SS114 = { z: 5.6, shelf: 2 };
// mobile storage: unit i sits in slot s (s = i below the gap, i + 1 above it). Slot s spans x0 + s .. x0 + s + 1.
const CS = { x0: 0.7, z0: 1.0, z1: 9.0, n: 10, h: 2.35, startGap: 3, broken: 7 };

defineMat('unit_paint', () => new THREE.MeshStandardMaterial({ color: 0x6f7a6c, roughness: 0.6, metalness: 0.3 }));
defineMat('unit_end', () => new THREE.MeshStandardMaterial({ color: 0x8a8e7e, roughness: 0.55, metalness: 0.2 }));
defineMat('wheel', () => new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.4, metalness: 0.6 }));
defineMat('box_old', () => new THREE.MeshStandardMaterial({ color: 0x7a6447, roughness: 0.95 }));
defineMat('lamp_green', () => new THREE.MeshStandardMaterial({ color: 0x1d4a2a, roughness: 0.35, metalness: 0.2 }));
defineMat('led_off', () => new THREE.MeshBasicMaterial({ color: 0x220806 }));

function boxLabelMat(text, seed) {
  const t = label(text, { w: 128, h: 64, bg: '#e6e0cc', fg: '#222', font: 'bold 26px Courier New', grime: 0.3, seed });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
}

export const f8 = {
  level: RECORDS, name: floorName(RECORDS), H, reverb: 'office', wet: 0.32, lightningMul: 0.5,
  walls: ['wall_records', 'wall_office', 'wall_core', 'wall_rest', 'wall_base'],
  floors: ['fl_lino', 'fl_carpet', 'fl_vinyl', 'fl_tile', 'fl_conc'],
  surf: ['tile', 'carpet', 'tile', 'tile', 'conc'],
  ceils: ['ce_tile_dirty', 'ce_tile'],
  regions: [
    [18, 13, 29, 23, { wall: 2 }],
    [18, 8, 29, 12, { wall: 1, floor: 1, ceil: 1 }],
    [0, 0, 14, 12, { wall: 4, floor: 4 }],
    [0, 12, 10, 22, { wall: 1, floor: 1, ceil: 1 }],
    [0, 22, 12, 35, { wall: 1, floor: 1, ceil: 1 }],
    [23, 18, 28, 22, { wall: 3, floor: 3, ceil: 1 }],
  ],
  amb: () => ({ room: 0.14 }),
  draw(m) {
    m.perimeter('W');
    m.core(RECORDS);
    m.vline(18, 8, 12); m.vline(29, 8, 12);
    m.hline(18, 21, 8); m.hline(26, 29, 8);
    // mobile storage, windows blocked
    m.rect(0, 0, 14, 12); m.set(14, 10, 'a');
    // records office
    m.vline(10, 13, 22); m.hline(0, 12, 22); m.set(10, 17, 'b'); m.set(0, 22, '#');
    // reading room
    m.vline(12, 23, 35); m.set(12, 28, 'c');
    m.stairB();
    // the stacks in three fire compartments, the doors between them facing the ends of ranges; the lift lobby opens on
    // the first as well as the corridor
    m.hline(30, 46, 12); m.set(31, 12, 'g'); m.set(42, 12, 'h');
    m.hline(30, 46, 23); m.set(36, 23, 'i'); m.set(44, 23, 'j');
    m.set(29, 11, '.');
    m.hline(15, 17, 12); m.set(16, 12, 'l');           // and one across the west corridor
    m.set(8, 22, 'd');                                 // records office to reading room
  },
  doors: {
    a: { kind: 'steel', name: 'mobile' },
    b: {}, c: {}, d: {}, l: { kind: 'fire' },
    g: { kind: 'fire' }, h: { kind: 'fire' }, i: { kind: 'fire' }, j: { kind: 'fire' },
  },
  build(floor, B, g) {
    const r = mulberry32(808);
    coreDressing(floor, B, g, { seed: 8 });
    // ---------------- elevator lobby ----------------
    sign(B, 'HAVERLY  ·  RECORDS & ARCHIVE', 20.3, 1.95, 8.62, 0, 2.8, 0.2, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 30px Arial' });
    sign(B, '8', 27.7, 1.95, 8.62, 0, 0.3, 0.3, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 54px Arial' });
    P.plant(B, g, 19.25, 9.25, { seed: 81 });
    sign(B, 'ARCHIVE HOURS  8:00 – 4:30\nRETURNS: CAGE, SOUTH', 18.63, 1.6, 10.6, FW, 0.7, 0.3, { bg: '#e6e0cc', fg: '#222', lines: ['ARCHIVE HOURS', '8:00 – 4:30', 'RETURNS: CAGE (SOUTH)', 'MOBILE STORAGE: WEST'], font: 'bold 20px Arial' });
    P.papers(B, 24.2, 10.8, { n: 4, seed: 83, spread: 1.4 });
    // ---------------- archive services (north) ----------------
    B.box('desk', 21.5, 0, 4.0, 3.2, 1.05, 0.7); B.box('desk_dark', 21.5, 1.05, 4.0, 3.3, 0.04, 0.8); g.rasterBox(19.85, 3.6, 23.15, 4.4, 1.1);
    B.box('desk', 23.3, 0, 5.1, 0.7, 1.05, 2.2); B.box('desk_dark', 23.3, 1.05, 5.1, 0.8, 0.04, 2.3); g.rasterBox(22.9, 4.0, 23.7, 6.2, 1.1);
    P.chair(B, g, 21.0, 3.1, FS + 0.4); P.chair(B, g, 22.4, 3.0, FS - 0.2);
    B.box('plastic_dark', 21.0, 1.09, 4.05, 0.5, 0.34, 0.06); B.box('screen_off', 21.0, 1.12, 4.02, 0.46, 0.28, 0.005);
    for (const [x, z] of [[17.0, 3.0], [16.2, 6.0], [26.0, 2.5], [27.6, 5.5]]) cart(B, g, x, z, r() * 0.6 - 0.3, r);
    P.filing(B, g, 15.3, 0.91, FS, { h: 1.35 }); P.filing(B, g, 15.75, 0.91, FS, { h: 1.35 }); P.filing(B, g, 16.2, 0.91, FS, { h: 1.35, drawers: 3 });
    // microfiche reader
    B.box('desk', 27.0, 0, 1.0, 1.4, 0.74, 0.7); g.rasterBox(26.3, 0.6, 27.7, 1.4, 0.76);
    B.box('plastic_beige', 27.0, 0.74, 1.05, 0.55, 0.5, 0.5); B.box('screen_off', 27.0, 0.88, 0.79, 0.4, 0.32, 0.01, 0, -0.15);
    // ---------------- west corridor: check-in ----------------
    B.box('desk', 13.0, 0, 17.0, 0.7, 1.05, 3.0); B.box('desk_dark', 13.0, 1.05, 17.0, 0.8, 0.04, 3.1); g.rasterBox(12.6, 15.45, 13.4, 18.55, 1.1);
    P.chair(B, g, 12.1, 16.6, FE + 0.5);
    B.box('plastic_dark', 13.0, 1.09, 18.1, 0.3, 0.05, 0.24, 0.3);
    sign(B, 'RECORDS CHECK-IN', 13.352, 0.8, 17.0, FW, 0.8, 0.12, { bg: '#2a2c2e', font: 'bold 26px Arial' });
    for (const [x, z] of [[15.4, 14.0], [16.6, 21.6], [11.4, 21.2]]) cart(B, g, x, z, r() * 3, r);
    P.bookshelf(B, g, 10.85, 14.3, FE, { w: 1.4, h: 2.0, seed: 86 }); P.bookshelf(B, g, 10.85, 20.5, FE, { w: 1.6, h: 2.0, seed: 87 });
    P.poster(B, 'index', 18.38, 1.55, 16.8, 0.5, 0.7, -Math.PI / 2);
    // ---------------- records office ----------------
    P.desk(B, g, 4.0, 15.0, FS, { seed: 801, w: 1.6 }); P.chair(B, g, 4.1, 15.9, FS + 0.3);
    P.desk(B, g, 4.0, 19.6, FN, { seed: 802, w: 1.6 }); P.chair(B, g, 3.7, 18.8, 0.6);
    for (let i = 0; i < 6; i++) P.filing(B, g, 9.6, 13.2 + i * 0.45, FW, { h: 1.35, drawers: 4 });
    B.box('painted_metal', 1.5, 0, 21.55, 2.0, 0.88, 1.2); g.rasterBox(0.5, 20.95, 2.5, 22.15, 0.92); // plan chest, its top just under the window sill
    for (let i = 0; i < 5; i++) B.box('steel', 1.5, 0.1 + i * 0.16, 20.94, 0.4, 0.02, 0.02);
    // the transfer log on its clipboard by the door
    B.box('desk_dark', 10.39, 1.3, 16.0, 0.02, 0.34, 0.25);
    note(floor, 'f8_log', 10.372, 1.47, 16.0, { flat: false, ry: -Math.PI / 2, w: 0.22, h: 0.3 });
    P.papers(B, 5.5, 17.2, { n: 7, seed: 88, spread: 2 });
    P.plant(B, g, 1.2, 13.2, { seed: 89 });
    // ---------------- reading room ----------------
    for (const [x, z] of [[4.0, 25.2], [8.6, 33.2], [8.6, 25.6], [8.6, 29.4]]) { // (Stair B has the corner)
      P.table(B, g, x, z, 0, { w: 2.2, d: 1.0, mat: 'desk' });
      for (const dx of [-0.55, 0.55]) {
        B.box('steel', x + dx, 0.74, z, 0.08, 0.02, 0.12);
        B.cyl('steel', x + dx, 0.95, z, 0.008, 0.008, 0.42, 6);
        B.box('lamp_green', x + dx, 1.12, z - 0.05, 0.36, 0.08, 0.14, 0, 0.3);
      }
      for (const [dx, dz, ry] of [[-0.5, -0.85, FS], [0.6, 0.85, FN]]) if (r() < 0.75) P.chair(B, g, x + dx + r() * 0.2, z + dz, ry + (r() - 0.5) * 0.6);
    }
    // one chair turned to the window
    P.chair(B, g, 6.2, 33.8, FS + 0.15);
    for (let i = 0; i < 5; i++) P.bookshelf(B, g, 11.6, 23.3 + i * 1.05, FW, { w: 1.0, h: 2.0, seed: 90 + i, fill: 0.9 });
    P.bookshelf(B, g, 11.6, 31.5, FW, { w: 1.6, h: 2.0, seed: 96 }); P.bookshelf(B, g, 11.6, 33.4, FW, { w: 1.6, h: 2.0, seed: 97 });
    P.papers(B, 6.0, 31.8, { n: 3, seed: 98, spread: 0.8 });
    // ---------------- returns: the cage ----------------
    const cage = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0);
      B.box('chainlink_b', (x0 + x1) / 2, 0, (z0 + z1) / 2, Math.max(w, 0.01), 2.5, Math.max(d, 0.01), 0, 0, 0, 0.4);
      B.box('steel_dark', (x0 + x1) / 2, 2.5, (z0 + z1) / 2, Math.max(w, 0.04), 0.04, Math.max(d, 0.04));
      g.rasterBox(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, 2.5, { occ: false });
    };
    cage(15.0, 27.0, 27.0, 27.0); cage(15.0, 27.0, 15.0, 35.4); cage(27.0, 27.0, 27.0, 35.4);
    for (let x = 15.0; x <= 27.01; x += 2.0) B.box('steel_dark', x, 0, 27.0, 0.05, 2.5, 0.05);
    sign(B, 'RETURNS — SEPARATED STAFF  ·  DO NOT OPEN', 21.0, 2.1, 26.96, FS, 2.0, 0.14, { bg: '#e6e0cc', fg: '#7a1a10', font: 'bold 22px Arial' });
    B.box('steel', 22.0, 1.0, 26.98, 0.08, 0.14, 0.04); // padlock hasp
    const ss = mulberry32(114);
    let ssn = 40;
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
      const bx = 16.0 + i * 1.25, bz = 28.4 + row * 2.2;
      const st = 1 + Math.floor(ss() * 4);
      for (let k = 0; k < st; k++) {
        const ry = (ss() - 0.5) * 0.2;
        const jx = bx + (ss() - 0.5) * 0.08, jz = bz + (ss() - 0.5) * 0.08;
        B.box('box_old', jx, k * 0.32, jz, 0.42, 0.32, 0.32, ry);
        // the label on the box's own front face (turned and shifted with it), 3 mm proud
        if (k === st - 1 || ss() < 0.4) B.plane(boxLabelMat('SS-' + String(ssn).padStart(3, '0'), ssn), jx - Math.sin(ry) * 0.165, k * 0.32 + 0.16, jz - Math.cos(ry) * 0.165, 0.2, 0.1, FS + ry);
        ssn++;
      }
      g.rasterBox(bx - 0.25, bz - 0.2, bx + 0.25, bz + 0.2, st * 0.32, { occ: false });
    }
    cart(B, g, 18.0, 25.5, 0.2, r); cart(B, g, 24.6, 25.3, -0.4, r);
    P.table(B, g, 15.5, 24.6, 0, { w: 1.8, d: 0.8, mat: 'laminate' });
    B.box('box_old', 15.1, 0.74, 24.6, 0.42, 0.31, 0.32, 0.3); B.box('cardboard', 16.0, 0.74, 24.5, 0.42, 0.02, 0.32, -0.2);
    // ---------------- east stacks ----------------
    for (const x of [31.6, 34.2, 36.8, 39.4, 42.0, 44.6]) {
      // (a range that ends at a fire door stops short of it)
      const n = x === 31.6 || x === 42.0, s = x === 36.8 || x === 44.6;
      for (const [z0, z1] of [[1.5, n ? 10.5 : 11.2], [n ? 14.5 : 13.8, s ? 21.5 : 22.2], [s ? 25.5 : 24.8, 33.5]]) {
        P.stackShelf(B, g, x, (z0 + z1) / 2, Math.PI / 2, { len: z1 - z0, h: 2.35, d: 1.0, seed: Math.round(x * 10 + z0) });
        // end panel with a range label
        const lab = String.fromCharCode(65 + Math.round((x - 31.6) / 2.6)) + (z0 < 5 ? '1' : z0 < 20 ? '2' : '3');
        for (const [zz, ry] of [[z0 - 0.015, FS], [z1 + 0.015, 0]]) {
          B.box('unit_end', x, 0, zz, 1.02, 2.35, 0.03);
          sign(B, 'RANGE ' + lab, x, 1.9, zz + (ry ? -0.02 : 0.02), ry, 0.5, 0.12, { bg: '#e6e0cc', fg: '#222', font: 'bold 26px Arial' });
        }
      }
    }
    // what's behind each fire door, on the side you come from
    const range = (t, x, z, ry) => { sign(B, t, x, 1.62, z, ry, 0.62, 0.2, { bg: '#2a2c2e', lines: t.split('|'), font: 'bold 26px Arial' }); };
    for (const x of [31.5, 42.5]) { range('RANGES|A2 TO F2', x - 1.12, 12.39, FS); range('RANGES|A1 TO F1', x + 1.12, 12.61, FN); }
    for (const x of [36.5, 44.5]) { range('RANGES|A3 TO F3', x - 1.12, 23.39, FS); range('RANGES|A2 TO F2', x + 1.12, 23.61, FN); }
    P.papers(B, 38.1, 17.0, { n: 5, seed: 99, spread: 0.9 }); P.papers(B, 32.9, 27.5, { n: 3, seed: 100, spread: 0.9 });
    cart(B, g, 46.55, 8.4, 1.5, r); cart(B, g, 46.55, 28.0, 1.6, r);
    // a box down in an aisle, spilled
    B.box('box_old', 35.5, 0, 18.0, 0.42, 0.31, 0.32, 0.7); P.footAny(g, 35.5, 18.0, 0.42, 0.32, 0.7, 0.31, { occ: false }); for (let i = 0; i < 6; i++) B.box('paper', 35.4 + r() * 0.6, 0.002, 17.6 + r() * 1.0, 0.21, 0.002, 0.297, r() * 6);
    // ---------------- mobile storage ----------------
    buildMobile(floor, B, g);
    // ---------------- lights ----------------
    powerTroffers(floor, B, [[24.3, 11.4], [14.1, 18.0, 'dying'], [21.3, 24.6], [35.7, 7.8], [40.5, 18.0, 'dying'], [33.3, 29.4], [21.9, 2.4]], { dist: 8, intensity: 1.15 });
    emergency(floor, B, 13.85, 2.45, 6.0, -Math.PI / 2, { dist: 7, flicker: 'dying', intensity: 0.9 });
    for (let z = 1.8; z < 35; z += 3.0) for (let x = 1.5; x < 47; x += 3.0) {
      const sx = Math.round((x - 0.3) / 0.6) * 0.6 + 0.3, sz = Math.round(z / 0.6) * 0.6;
      if (sx > 17.6 && sx < 30.0 && sz > 12.8 && sz < 23.8) continue;
      const c = g.ch(Math.floor(sx), Math.floor(sz));
      if (c !== '.') continue;
      if ([[24.3, 11.4], [14.1, 18.0], [21.3, 24.6], [35.7, 7.8], [40.5, 18.0], [33.3, 29.4], [21.9, 2.4]].some(([a, b]) => Math.abs(a - sx) < 1.5 && Math.abs(b - sz) < 1.5)) continue;
      P.troffer(B, sx, H, sz);
    }
  },
};

function cart(B, g, x, z, ry, r) {
  B.push(x, 0, z, ry);
  B.box('steel_dark', 0, 0.12, 0, 0.9, 0.03, 0.45); B.box('steel_dark', 0, 0.55, 0, 0.9, 0.03, 0.45); B.box('steel_dark', 0, 0.95, 0, 0.9, 0.03, 0.45);
  for (const [lx, lz] of [[-0.43, -0.2], [0.43, -0.2], [-0.43, 0.2], [0.43, 0.2]]) { B.box('steel_dark', lx, 0.08, lz, 0.025, 0.9, 0.025); B.cyl('rubber', lx, 0.05, lz, 0.045, 0.045, 0.03, 8, Math.PI / 2); }
  for (let i = 0; i < 6; i++) if (r() < 0.7) B.box(r() < 0.5 ? 'box_old' : 'cardboard', -0.3 + (i % 3) * 0.3, (i < 3 ? 0.135 : 0.565), 0, 0.27, 0.26 + r() * 0.06, 0.34, (r() - 0.5) * 0.2);
  B.pop();
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  const hw = 0.45 * c + 0.23 * s, hd = 0.45 * s + 0.23 * c;
  g.rasterBox(x - hw, z - hd, x + hw, z + hd, 1.0, { occ: false });
}

// ---------------- mobile shelving ----------------
function buildMobile(floor, B, g) {
  const y = floor.y;
  const st = { gap: CS.startGap, moving: false, t: 0 };
  floor.mobile = st;
  // rails in the floor
  for (const zz of [CS.z0 + 1.2, (CS.z0 + CS.z1) / 2, CS.z1 - 1.2]) B.box('steel', CS.x0 + 5.5, 0, zz, 11.2, 0.012, 0.05);
  // the instruction plate, and a warning sign
  B.box('unit_end', 14.39, 1.1, 8.2, 0.02, 0.5, 0.38);
  note(floor, 'f8_plate', 14.372, 1.35, 8.2, { flat: false, ry: -Math.PI / 2, kind: 'card', w: 0.3, h: 0.22 });
  sign(B, 'MOBILE STORAGE  ·  KEEP AISLES CLEAR', 14.398, 2.15, 6.0, -Math.PI / 2, 1.6, 0.14, { bg: '#c9a227', fg: '#111', font: 'bold 24px Arial' });
  const units = [];
  const slotOf = (i) => (i < st.gap ? i : i + 1);
  const rr = mulberry32(77);
  for (let i = 0; i < CS.n; i++) {
    const ub = new Builder();
    const len = CS.z1 - CS.z0, zc = (CS.z0 + CS.z1) / 2;
    // carriage, uprights, back panel, shelves
    ub.box('unit_paint', 0.5, 0, zc, 0.98, 0.1, len);
    for (let z = CS.z0; z <= CS.z1 + 0.01; z += 1.0) ub.box('unit_paint', 0.5, 0.1, Math.min(CS.z1 - 0.02, Math.max(CS.z0 + 0.02, z)), 0.98, CS.h - 0.1, 0.04);
    ub.box('unit_paint', 0.5, 0.1, zc, 0.02, CS.h - 0.1, len);
    ub.box('unit_paint', 0.5, CS.h - 0.02, zc, 0.98, 0.02, len);
    for (let k = 0; k < 6; k++) {
      const sy = 0.12 + k * 0.38;
      ub.box('unit_paint', 0.5, sy, zc, 0.98, 0.02, len);
      for (const side of [-1, 1]) {
        let z = CS.z0 + 0.05;
        while (z < CS.z1 - 0.35) {
          const bw = 0.3 + rr() * 0.06;
          const skip = i === CS.broken && side === 1 && k === 2 && z + bw > SS114.z - 0.2 && z < SS114.z + 0.2;
          const room = (k < 5 ? 0.36 : CS.h - 0.03 - (sy + 0.02)) - 0.01; // under the shelf above, or the top
          const rail = Math.floor(z - CS.z0 + 1e-6) + CS.z0 + 1; // next divider panel (one every metre)
          if (z + bw > rail - 0.035) { z = rail + 0.035; continue; } // boxes stay inside their bay
          if (!skip && rr() < 0.84) ub.box(rr() < 0.7 ? 'box_old' : 'cardboard', 0.5 + side * 0.24, sy + 0.02, z + bw / 2, 0.44, Math.min(room, 0.27 + rr() * 0.05), bw - 0.02, (rr() - 0.5) * 0.05);
          z += bw;
        }
      }
    }
    // end panels; the south one carries the wheel, number and bay letters
    for (const zz of [CS.z0 - 0.02, CS.z1 + 0.02]) ub.box('unit_end', 0.5, 0.02, zz, 1.0, CS.h, 0.04);
    ub.box('unit_end', 0.5, CS.h, zc, 1.0, 0.03, len + 0.08);
    const grp = new THREE.Group();
    ub.finish(grp);
    const num = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#e6e0cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1a'; c.font = 'bold 92px Arial'; c.textAlign = 'center'; c.fillText(String(i + 1), w / 2, 98); });
    const numM = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: num, roughness: 0.7 }));
    numM.position.set(0.5, 1.78, CS.z1 + 0.045); grp.add(numM);
    for (const [lx, t] of [[0.17, 'A'], [0.83, 'B']]) {
      const lt = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#2a2c2e'; c.fillRect(0, 0, w, h); c.fillStyle = '#e6e0cc'; c.font = 'bold 44px Arial'; c.textAlign = 'center'; c.fillText(t, w / 2, 48); });
      const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 }));
      lm.position.set(lx, 1.78, CS.z1 + 0.045); grp.add(lm);
    }
    // handwheel: rim, three spokes, a knob. Unit 8 (i = 7) lost its spokes; they're on the floor.
    const wheel = new THREE.Group();
    wheel.position.set(0.5, 1.1, CS.z1 + 0.1);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12), M('wheel')); hub.rotation.x = Math.PI / 2; hub.position.z = -0.03; wheel.add(hub); // reaches back to the unit's end panel
    if (i !== CS.broken) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.016, 8, 28), M('wheel')); wheel.add(rim);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.02), M('steel')); const a = (k / 3) * Math.PI * 2; sp.position.set(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0); sp.rotation.z = -a; wheel.add(sp); }
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8), M('plastic_dark')); kn.rotation.x = Math.PI / 2; kn.position.set(0, 0.2, 0.05); wheel.add(kn);
    } else {
      const stub = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.02), M('steel')); stub.position.set(0, 0.05, 0.01); stub.rotation.z = 0.4; wheel.add(stub);
    }
    wheel.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    grp.add(wheel);
    // anti-pinch light
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), M('led_off').clone());
    led.position.set(0.5, 1.45, CS.z1 + 0.045); grp.add(led);
    grp.position.set(CS.x0 + slotOf(i), 0, 0);
    floor.group.add(grp);
    units.push({ i, grp, wheel, led, x: CS.x0 + slotOf(i) });
  }
  // the broken wheel's rim on the floor beside it
  B.geo('wheel', new THREE.TorusGeometry(0.2, 0.016, 8, 28).rotateX(Math.PI / 2), CS.x0 + 8.4, 0.016, CS.z1 + 1.1);
  B.box('steel', CS.x0 + 8.8, 0.01, CS.z1 + 0.9, 0.02, 0.02, 0.2, 0.7);
  // SS-114 on unit 8 (i = 7), Bay B, third shelf; the letter tucked into unit 3 (i = 2), Bay A
  const target = units[CS.broken];
  const boxGrp = new THREE.Group();
  const bz = SS114.z, by = 0.12 + SS114.shelf * 0.38 + 0.02;
  boxGrp.position.set(0.74, by, bz);
  const body = new THREE.Group(); boxGrp.add(body);
  // an open-top box: floor, four walls, so the contents show once the lid is off
  const wallM = M('box_old');
  for (const [w, h, d, px, py, pz] of [[0.44, 0.01, 0.34, 0, 0.005, 0], [0.01, 0.3, 0.34, -0.215, 0.15, 0], [0.01, 0.3, 0.34, 0.215, 0.15, 0], [0.44, 0.3, 0.01, 0, 0.15, -0.165], [0.44, 0.3, 0.01, 0, 0.15, 0.165]]) {
    const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallM); mm.position.set(px, py, pz); mm.castShadow = true; mm.receiveShadow = true; body.add(mm);
  }
  // handhold cutout on the front face
  const hh = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.035, 0.11), M('black')); hh.position.set(0.219, 0.24, 0); body.add(hh);
  // contents: a tangle of old badges and lanyards
  const cr = mulberry32(1140);
  const lanyardCols = [0x1a2a5a, 0x5a1a1a, 0x1a4a2a, 0x2a2a2a, 0x6a5a1a];
  for (let k = 0; k < 16; k++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.003, 0.086), M('card_white'));
    c.position.set(-0.16 + cr() * 0.32, 0.17 + cr() * 0.025, -0.12 + cr() * 0.24); c.rotation.set((cr() - 0.5) * 0.5, cr() * 6, (cr() - 0.5) * 0.5); body.add(c);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.22), new THREE.MeshStandardMaterial({ color: lanyardCols[k % 5], roughness: 0.85 }));
    l.position.set(-0.16 + cr() * 0.32, 0.17 + cr() * 0.025, -0.1 + cr() * 0.2); l.rotation.set((cr() - 0.5) * 0.4, cr() * 6, 0); body.add(l);
  }
  const fill = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.32), M('cardboard')); fill.position.y = 0.09; body.add(fill);
  const lid = new THREE.Group(); lid.position.set(0, 0.3, 0);
  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.36), M('cardboard')); lidTop.position.y = 0.006; lid.add(lidTop);
  for (const [w, d, px, pz] of [[0.463, 0.01, 0, 0.1765], [0.463, 0.01, 0, -0.1765], [0.01, 0.363, 0.2265, 0], [0.01, 0.363, -0.2265, 0]]) { // skirt 1.5 mm outside the lid's edge
    const sk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), M('cardboard')); sk.position.set(px, -0.012, pz); lid.add(sk);
  }
  lid.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  boxGrp.add(lid);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), boxLabelMat('SS-114', 114)); lab.position.set(0.222, 0.13, 0); lab.rotation.y = Math.PI / 2; boxGrp.add(lab);
  // the one that still has the data center stripe
  const badge = new THREE.Group();
  const bc = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.003, 0.086), keyMat('badge3')); badge.add(bc);
  const bface = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.084), plateMat('badge3', 0.052, 0.084, 'IT · ' + floorName(DATA))); bface.rotation.x = -Math.PI / 2; bface.position.y = 0.0019; badge.add(bface);
  const bback = bface.clone(); bback.rotation.x = Math.PI / 2; bback.position.y = -0.0019; badge.add(bback);
  const bly = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.2), M('lanyard')); bly.position.set(0, -0.002, -0.14); bly.rotation.y = 0.3; badge.add(bly);
  badge.position.set(0.09, 0.255, 0.03); badge.rotation.set(-0.08, 0.5, 0.05);
  boxGrp.add(badge);
  heldModel('badge3', badge);
  target.grp.add(boxGrp);
  const boxState = { open: false, taken: false, busy: false };
  const _w = new THREE.Vector3();
  floor.interact({
    pos: () => { body.getWorldPosition(_w); _w.x += 0.2; _w.y += 0.2; return _w.clone(); }, radius: 0.22, reach: 1.6,
    enabled: () => !boxState.open && !boxState.busy,
    use() {
      boxState.busy = true;
      const at = boxGrp.getWorldPosition(new THREE.Vector3());
      G.audio.play('paper', { pos: at, vol: 0.7, dur: 0.5 });
      G.noise(at.x, at.y, at.z, 3, 'box');
      // pull it half off the shelf, then lift the lid back onto the shelf behind it
      tween(0.55, (k) => { boxGrp.position.x = 0.74 + easeInOut(k) * 0.3; }, () => {
        G.audio.play('paper', { pos: at, vol: 0.5 });
        tween(0.45, (k) => {
          const e = easeInOut(k);
          lid.position.set(-0.26 * e, 0.3 + Math.sin(e * Math.PI) * 0.045, 0.02 * e);
          lid.rotation.z = Math.sin(e * Math.PI) * 0.12 - e * 0.06;
        }, () => { boxState.open = true; boxState.busy = false; readNote('f8_box'); });
      });
    },
  });
  floor.interact({
    pos: () => { badge.getWorldPosition(_w); return _w.clone(); }, radius: 0.1, reach: 1.6,
    enabled: () => boxState.open && !boxState.taken,
    use() {
      boxState.taken = true;
      floor.group.attach(badge);
      takeIntoHand(badge, { id: 'badge3', name: 'Yellow IT access badge', desc: 'P. Natarajan · Data Center · ' + floorName(DATA) });
    },
    hlObj: badge, itemName: 'Yellow IT access badge', keyId: 'badge3',
  });
  // S. Tran's letter, slid in front of the boxes on unit 3, Bay A
  const letterU = units[2];
  const ly = 0.12 + 3 * 0.38 + 0.15;
  const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.22), paperMaterial('typed', 'f8_letter'));
  lp.position.set(0.018, ly, 3.35); lp.rotation.y = -Math.PI / 2 + 0.05; lp.rotation.z = 0.12;
  letterU.grp.add(lp);
  floor.interact({ pos: () => new THREE.Vector3(letterU.grp.position.x + 0.02, y + ly, 3.35), radius: 0.14, reach: 1.6, use: () => readNote('f8_letter') });
  // ---------------- moving ----------------
  const rect = (u, x) => [x + 0.01, CS.z0 - 0.04, x + 0.99, CS.z1 + 0.06];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const rasterAll = () => { for (const u of units) { const [a, b, c, d] = rect(u, u.x); g.rasterBox(a, b, c, d, CS.h); } };
  rasterAll();
  const occupied = (slot) => {
    const x0 = CS.x0 + slot, x1 = x0 + 1;
    const ins = (p) => p && p.x > x0 - 0.25 && p.x < x1 + 0.25 && p.z > CS.z0 - 0.1 && p.z < CS.z1 + 0.15;
    const pl = G.player;
    if (pl.zone && pl.zone.floor === floor && ins(pl.pos)) return true;
    const mo = G.monster;
    if (mo && mo.active && mo.level === floor.level && ins(mo.pos)) return true;
    return false;
  };
  const moving = [];
  g.dyn.push({
    collide(x, z, r) {
      let best = null;
      for (const u of moving) {
        const q = pushBox(x, z, r, u.x, CS.z0 - 0.04, u.x + 1, CS.z1 + 0.06);
        if (q[0] === x && q[1] === z) continue;
        const dx = q[0] - x, dz = q[1] - z, d = Math.hypot(dx, dz);
        if (!best || d > best[2]) best = [dx, dz, d];
      }
      return best;
    },
  });
  const flashLed = (u, col, t) => { u.led.material.color.setHex(col); wait(t, () => u.led.material.color.setHex(0x220806)); };
  st.turn = (i, who = 'player') => {
    const u = units[i];
    const at = { x: u.x + 0.5, y: y + 1.1, z: CS.z1 + 0.2 };
    if (st.moving) return false;
    if (i === CS.broken) { G.audio.play('clack', { pos: at, vol: 0.25 }); G.audio.play('rattle', { pos: at, vol: 0.4 }); return false; }
    const gap = st.gap;
    const newGap = gap <= i ? i + 1 : i;
    // units that move: those between the open aisle and this one
    const mv = gap <= i ? units.filter((v) => v.i >= gap && v.i <= i) : units.filter((v) => v.i >= i && v.i < gap);
    const dir = gap <= i ? -1 : 1;
    if (occupied(gap)) {
      G.audio.play('deny', { pos: at, vol: 0.7 });
      for (const v of mv) flashLed(v, 0xff2a1a, 1.4);
      return false;
    }
    st.moving = true;
    for (const v of mv) { const [a, b, c, d] = rect(v, v.x); g.clearBox(a, b, c, d); moving.push(v); }
    const x0s = mv.map((v) => v.x);
    for (const v of mv) flashLed(v, 0xffa020, 2.6);
    G.audio.play('shelf', { pos: at, dur: 2.2, vol: 1.0 });
    G.noise(at.x, y + 1, at.z, 16, 'shelf');
    // a box left pulled out into the closing aisle gets shoved back onto its shelf
    const tSlot = Math.round(target.x - CS.x0);
    const shove = gap === tSlot + 1 && boxGrp.position.x > 0.75 ? { bx: boxGrp.position.x, lp: lid.position.clone(), lr: lid.rotation.z } : null;
    if (shove) { boxState.busy = true; wait(0.9, () => G.audio.play('paper', { pos: boxGrp.getWorldPosition(new THREE.Vector3()), vol: 0.6 })); }
    const spin = units[i].wheel;
    tween(2.3, (k) => {
      const e = easeInOut(k);
      mv.forEach((v, j) => { v.x = x0s[j] + dir * e; v.grp.position.x = v.x; });
      spin.rotation.z = -dir * e * Math.PI * 6;
      if (shove) {
        const q = clamp((e - 0.4) / 0.5, 0, 1);
        boxGrp.position.x = shove.bx + (0.74 - shove.bx) * q;
        lid.position.set(shove.lp.x * (1 - q), 0.3 + (shove.lp.y - 0.3) * (1 - q), shove.lp.z * (1 - q));
        lid.rotation.z = shove.lr * (1 - q);
      }
    }, () => {
      if (shove) { boxState.open = false; boxState.busy = false; }
      moving.length = 0;
      st.gap = newGap;
      st.moving = false;
      for (const v of mv) { const [a, b, c, d] = rect(v, v.x); g.rasterBox(a, b, c, d, CS.h); }
      g.buildNav(0.3);
    });
    return true;
  };
  takes('badge3', () => { boxState.taken = true; if (badge.parent) badge.parent.remove(badge); });
  keep('f8.shelves', {
    save: () => ({ gap: st.gap, box: boxState.open ? r3(boxGrp.position.x) : 0 }), busy: () => st.moving || boxState.busy,
    load(v) {
      if (v.gap !== st.gap && v.gap >= 0 && v.gap <= units.length) {
        for (const u of units) { const [a, b, c, d] = rect(u, u.x); g.clearBox(a, b, c, d); }
        st.gap = v.gap;
        for (const u of units) { u.x = CS.x0 + u.i + (u.i >= v.gap ? 1 : 0); u.grp.position.x = u.x; }
        rasterAll(); g.buildNav(0.3);
      }
      if (v.box) { boxState.open = true; boxGrp.position.x = v.box; lid.position.set(-0.26, 0.3, 0.02); lid.rotation.z = -0.06; }
    },
  });
  for (const u of units) {
    floor.interact({
      pos: () => new THREE.Vector3(u.x + 0.5, y + 1.1, CS.z1 + 0.12), radius: 0.24, reach: 1.8,
      use: () => st.turn(u.i),
    });
  }
}
