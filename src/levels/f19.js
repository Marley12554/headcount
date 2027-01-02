// 19: Executive. Carpet, walnut and glass. Every office looks onto the corridor and the corridor looks into
// every office. Haverly's corner office is the only room with solid walls, and the only one with a light on when you first see the place from the road (world/litroom.js).
import { chairPads, armPad, castor, lounger, thrownOver, heap, hungCoat } from '../world/soft.js';
import { outlineOn } from '../game/outline.js';
import { EXEC, floorName } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from '../game/keycolors.js';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep, takes } from '../game/save.js';
import { youSay } from '../game/earshot.js';
import { met } from '../game/met.js';
import { note, sign, plate, tween, wait, readNote, takeIntoHand } from '../game/things.js';
import { heldModel } from '../game/viewmodel.js';
import { coreDressing, emergency, screen, camPath } from './common.js';
import { mulberry32, clamp, easeInOut } from '../util.js';
import { wardrobeHide, cupboardHide } from './hideouts.js';
import { OFFICE_LIGHTS } from '../world/officelights.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 3.0;

defineMat('walnut', () => new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.42 }));
defineMat('walnut_dark', () => new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.4 }));
defineMat('brass', () => new THREE.MeshStandardMaterial({ color: 0x8a6c32, roughness: 0.32, metalness: 0.85 }));
defineMat('marble', () => new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.22 }));
defineMat('rug', () => new THREE.MeshStandardMaterial({ color: 0x2e2420, roughness: 1 }));
defineMat('rug2', () => new THREE.MeshStandardMaterial({ color: 0x1f2a2e, roughness: 1 }));
defineMat('piano', () => new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.16, metalness: 0.1 }));
defineMat('ivory', () => new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.4 }));
defineMat('bottle_g', () => new THREE.MeshStandardMaterial({ color: 0x18301c, roughness: 0.08, transparent: true, opacity: 0.82 }));
defineMat('bottle_a', () => new THREE.MeshStandardMaterial({ color: 0x4a2810, roughness: 0.08, transparent: true, opacity: 0.82 }));
defineMat('bottle_c', () => new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.05, transparent: true, opacity: 0.4 }));
defineMat('backdrop', () => new THREE.MeshStandardMaterial({ color: 0x77797b, roughness: 0.95, side: THREE.DoubleSide }));
defineMat('softbox', () => new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.9 }));
defineMat('lantern', () => new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffa850, emissiveIntensity: 2.2, roughness: 0.3, transparent: true, opacity: 0.92 }));
defineMat('opal_dead', () => new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.45 }));
defineMat('fireglass', () => new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05, metalness: 0.2 }));
defineMat('polo', () => new THREE.MeshStandardMaterial({ color: 0x1d3e6a, roughness: 0.9 }));
defineMat('cake_old', () => new THREE.MeshStandardMaterial({ color: 0x8a8264, roughness: 0.95 }));
defineMat('mold', () => new THREE.MeshStandardMaterial({ color: 0x3c4a2a, roughness: 1 }));

// shared state for this floor's set pieces (rebuilt with the floor)
const ST = { released: false, knocks: 0, drawerOpen: false, keyTaken: false, console: 'off', typing: 0 };

export const f19 = {
  level: EXEC, name: floorName(EXEC), H, reverb: 'office', wet: 0.26, lightningMul: 0.75,
  walls: ['wall_exec', 'wall_core', 'wall_rest', 'wall_white', 'wall_office2'],
  floors: ['fl_carpet_exec', 'fl_wood', 'fl_stone', 'fl_tile', 'fl_carpet_exec', 'fl_conc'],
  surf: ['carpet', 'wood', 'stone', 'tile', 'glass', 'conc'],
  ceils: ['ce_tile', 'ce_wood', 'ce_dark'],
  noiseMul: 0.7,
  regions: [
    [18, 13, 29, 23, { wall: 1 }],
    [23, 18, 28, 22, { wall: 2, floor: 3 }],
    [19, 6, 29, 12, { floor: 2, ceil: 1 }],
    [0, 6, 18, 28, { ceil: 1 }],
    [0, 13, 12, 17, { floor: 1 }],
    [37, 0, 46, 7, { ceil: 1 }],
    [8, 3, 12, 7, { floor: 4 }],
    [1, 9, 12, 11, { ceil: 0 }],
    [0, 30, 11, 35, { wall: 3, floor: 3 }],
    [13, 30, 23, 35, { wall: 4, floor: 5, ceil: 2 }],
  ],
  amb: (p) => {
    const inCEO = p.x > 36.5 && p.z < 8.5;
    return { room: inCEO ? 0.05 : 0.09, hum: G.flag('power') ? 0.008 : 0, wind: inCEO ? 0.16 : 0.12 };
  },
  // Haverly's door has frosted sidelights
  frosted: (cx, cz) => cz === 8 && (cx === 40 || cx === 42),
  // the COO's glass front was put through from the corridor side
  breakable: (cx, cz) => cz === 5 && (cx === 10 || cx === 11),
  draw(m) {
    m.perimeter('W');
    m.core(EXEC);
    // north offices: glass fronts on z = 5, solid dividers on the facade columns
    m.hline(1, 35, 5, 'G'); m.set(0, 5, '#');
    for (const x of [6, 12, 18, 24, 30]) m.vline(x, 1, 5);
    for (const x of [3, 9, 15, 28, 33]) m.set(x, 5, 'n');
    m.set(20, 5, 'x');
    // reception's logo wall, free standing in front of the offices
    m.hline(21, 27, 7);
    // Haverly's office and anteroom, then the boardroom
    m.vline(36, 1, 13);
    m.hline(37, 46, 8); m.set(41, 8, 'h'); m.set(40, 8, 'G'); m.set(42, 8, 'G');
    m.vline(36, 9, 12, 'G'); m.set(36, 10, 'a');
    m.hline(37, 46, 13); m.set(47, 13, '#'); m.set(47, 26, '#'); // (a wall meets the outside wall at a pier, not at a pane)
    m.vline(36, 14, 25, 'G'); m.set(36, 19, 'b');
    m.set(36, 26, '#'); m.hline(37, 46, 26); m.set(44, 26, 'd');
    // south: pantry, media room, offices
    m.hline(1, 11, 29); m.set(8, 29, 'c');
    m.hline(13, 23, 29); m.set(15, 29, 'm');
    m.hline(25, 29, 29, 'G'); m.set(27, 29, 'n');
    m.hline(31, 35, 29, 'G'); m.set(33, 29, 'n');
    m.hline(37, 46, 29, 'G'); m.set(39, 29, 'n'); m.set(47, 29, '#');
    for (const x of [12, 24, 30, 36]) m.vline(x, 29, 34);
    // the west half: records and the big meeting room on the outside wall, built off the facade's columns, and the lounge in the bay between
    // them, open to the hall with a window at its end. Each room has a second door, so there's a way through as well as round
    m.set(0, 8, '#'); m.hline(1, 13, 8); m.hline(1, 13, 12); m.vline(13, 8, 12);
    m.hline(1, 13, 18); m.hline(1, 13, 24); m.vline(13, 18, 24); m.vline(13, 19, 22, 'G');
    m.hline(30, 35, 13); m.vline(36, 27, 28);
    m.stairB();
    // doors last: a wall drawn later would cover them
    m.set(3, 8, 'i'); m.set(11, 12, 'j'); m.set(5, 24, 'l'); m.set(13, 21, 't');
    m.set(6, 4, 'y'); m.set(24, 4, 'y'); m.set(30, 31, 'y'); m.set(36, 31, 'y'); // offices that share a door
    m.set(33, 13, 'r'); m.set(36, 28, 'u'); m.set(39, 13, 'w'); m.set(12, 32, 'g');
  },
  doors: {
    n: { kind: 'glass' }, x: { kind: 'glass', hinge: 0 }, // (x opens back against the side wall: the guest chairs stand close on the other hand)
    a: { kind: 'glass' }, b: { kind: 'glass' },
    h: { kind: 'exec', name: 'haverly', monsterOk: false, hinge: 0, hooks: { before: () => haverlyDoorBefore() } },
    d: { kind: 'exec' }, y: { kind: 'exec' }, c: { kind: 'wood' }, m: { kind: 'wood' },
    i: { kind: 'wood' }, j: { kind: 'wood' }, g: { kind: 'wood' }, l: { kind: 'glass' }, t: { kind: 'glass' },
    r: { kind: 'exec' }, u: { kind: 'exec' }, w: { kind: 'exec' },
  },
  build(floor, B, g) {
    Object.assign(ST, { released: false, knocks: 0, drawerOpen: false, keyTaken: false, console: 'off', typing: 0, busy: false, pressing: false, denied: false, blink: -1 });
    ST.floor = floor;
    const r = mulberry32(1919);
    coreDressing(floor, B, g, { seed: 19 });
    reception(floor, B, g, r);
    lounge(floor, B, g, r);
    records(floor, B, g);
    meetingRoom(floor, B, g);
    // ---------------- north offices ----------------
    // back: the side wall the desk has behind it. seat: what's on the wall across from it
    execOffice(floor, B, g, { x0: 0, x1: 6, wz: 0, fz: 5, door: 3, name: 'W. OKONKWO', title: 'CHIEF FINANCIAL OFFICER', seed: 1, mess: 'boxes', back: 'E', seat: 'table' });
    execOffice(floor, B, g, { x0: 6, x1: 12, wz: 0, fz: 5, door: 9, name: 'K. LINDQVIST', title: 'CHIEF OPERATING OFFICER', seed: 2, mess: 'wrecked', back: 'E', seat: 'shelf' });
    conference(floor, B, g, r);
    execOffice(floor, B, g, { x0: 18, x1: 24, wz: 0, fz: 5, door: 20, name: 'H. BAPTISTE', title: 'GENERAL COUNSEL', seed: 4, back: 'W', seat: 'sofa', law: true });
    execOffice(floor, B, g, { x0: 24, x1: 30, wz: 0, fz: 5, door: 28, name: 'R. SATO', title: 'COMMUNICATIONS', seed: 5, mess: 'left', back: 'W', seat: 'board' });
    execOffice(floor, B, g, { x0: 30, x1: 36, wz: 0, fz: 5, door: 33, name: 'P. VANCE', title: 'CHIEF TECHNOLOGY OFFICER', seed: 6, back: 'E', seat: 'closet' });
    // ---------------- south offices ----------------
    execOffice(floor, B, g, { x0: 24, x1: 30, wz: 35, fz: 29, door: 27, name: 'L. ODUYA', title: 'STRATEGY', seed: 7, mess: 'left', back: 'W', seat: 'board' });
    execOffice(floor, B, g, { x0: 30, x1: 36, wz: 35, fz: 29, door: 33, name: 'M. GRANT', title: 'INVESTOR RELATIONS', seed: 8, mess: 'boxes', back: 'E', seat: 'shelf' });
    execOffice(floor, B, g, { x0: 36, x1: 47, wz: 35, fz: 29, door: 39, name: 'D. AMES', title: 'CHIEF PEOPLE OFFICER', seed: 9, mess: 'ames', back: 'E', seat: 'group' });
    haverlyOffice(floor, B, g, r);
    anteroom(floor, B, g, r);
    boardroom(floor, B, g, r);
    mediaRoom(floor, B, g, r);
    pantry(floor, B, g, r);
    stations(floor, B, g);
    // ---------------- emergency lighting: the core walls only ----------------
    emergency(floor, B, 20.5, 2.55, 12.9, FS, { dist: 8, flicker: 'buzz', intensity: 1.1 });
    emergency(floor, B, 29.9, 2.55, 15.5, FW, { dist: 8, flicker: 'dying', intensity: 1.0 });
    emergency(floor, B, 26.0, 2.55, 23.9, FN, { dist: 8, flicker: 'buzz', intensity: 1.0 });
    emergency(floor, B, 18.1, 2.55, 15.0, FE, { dist: 7, flicker: 'buzz', intensity: 0.9 });
    // corridor dressing
    P.plant(B, g, 29.4, 6.4, { seed: 1988, h: 1.4 }); // in reception's corner. (None out in the halls: they were only filling corners)
    P.frame(B, 29.625, 1.6, 19.5, FE, 1.2, 0.85, 'art2');
    P.frame(B, 25.9, 1.6, 23.625, FS, 1.3, 0.9, 'art1');
    P.frame(B, 21.0, 1.6, 23.625, FS, 0.9, 0.65, 'art3');
    P.papers(B, 32.4, 15.6, { n: 3, seed: 1911, spread: 1.0 });
  },
  afterBuild(floor) {
    floor.breakPane(10, 5); floor.breakPane(11, 5);
    const d = floor.doors.find((x) => x.name === 'haverly');
    ST.door = d;
    d.verb = () => (ST.released ? null : 'Knock'); // (it's held shut from the assistant's desk: there's nothing here to open)
  },
  onPower(floor) { if (floor.powerScreens) floor.powerScreens(); },
};

// ---------------- Haverly's door ----------------
function haverlyDoorBefore() {
  if (ST.released) return true;
  const d = ST.door;
  const pos = { x: d.mid.x, y: d.y + 1.2, z: d.mid.z };
  ST.knocks++; G.setFlag('execKnock'); if (G.flag('proof')) met('office');
  d.bump = 0.25;
  G.audio.play('knock', { pos, vol: 1.0 });
  G.noise(pos.x, d.y, pos.z, 34, 'knock');
  if (G.director && G.director.onEvent) G.director.onEvent('knock', pos);
  return false;
}

function releaseDoor() {
  if (ST.released) return;
  ST.released = true; G.setFlag('execOpen'); youSay('I think that unlocked something.', 2.6);
  const d = ST.door;
  const pos = { x: d.mid.x, y: d.y + 1.6, z: d.mid.z };
  G.audio.play('maglock', { pos, vol: 0.9 });
  G.noise(pos.x, d.y, pos.z, 12, 'door');
  d.monsterOk = true;
  // the operator takes a moment, then swings it in slowly on its own
  wait(0.7, () => {
    G.audio.play('operator', { pos, vol: 0.9, dur: 3.2 });
    d.open(d.mid.x, d.mid.z + 2, 0.32, true);
    G.audio.play('creak', { pos, vol: 0.25, dur: 1.2, f: 90, delay: 0.6 });
  });
}

// ---------------- furniture helpers ----------------
function execDesk(B, g, x, z, rot, { w = 1.9, d = 0.92, mat = 'walnut', drawer = false, id = null, knees = g } = {}) {
  P.knee(knees, { id, x, z, rot, w, d, x0: -w / 2 + 0.47, x1: w / 2 - 0.47, top: 0.71, gap: 0.32, box: [[0, 0.7, 0, w, 0.06, d], ...[-1, 1].map((s) => [s * (w / 2 - 0.24), 0, 0.02, 0.44, 0.71, d - 0.08]), [0, 0.32, d / 2 - 0.05, w - 0.9, 0.36, 0.03]] });
  B.push(x, 0, z, rot);
  B.box(mat, 0, 0.71, 0, w, 0.045, d);
  B.box('leather_blk', 0, 0.756, -0.05, w * 0.42, 0.004, d * 0.5); // blotter
  for (const s of [-1, 1]) {
    B.box(mat, s * (w / 2 - 0.24), 0, 0.02, 0.44, 0.71, d - 0.08);
    for (let k = 0; k < 3; k++) B.box('brass', s * (w / 2 - 0.24), 0.16 + k * 0.2, -d / 2 + 0.054, 0.1, 0.012, 0.012);
  }
  B.box(mat, 0, 0.32, d / 2 - 0.05, w - 0.9, 0.36, 0.03); // modesty panel
  if (!drawer) B.box(mat, 0, 0.58, -d / 2 + 0.06, w - 0.94, 0.12, 0.04);
  B.pop();
  P.foot(g, x, z, w, d, rot, 0.76);
}
function execChair(B, g, x, z, ry, { mat = 'leather_blk', tip = 0 } = {}) {
  // knocked over: it lies on its back and the edge of its base, lifted so nothing goes through the floor
  B.push(x, tip ? 0.316 : 0, z, ry, tip, 0);
  B.cyl('steel_dark', 0, 0.23, 0, 0.028, 0.028, 0.34, 8);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; B.box('steel', Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15, 0.3, 0.03, 0.045, -a); castor(B, Math.cos(a) * 0.29, Math.sin(a) * 0.29, -a + 0.4 + i); }
  chairPads(B, mat, { big: true, y: 0.4 }); B.box('plastic_dark', 0, 0.394, 0.01, 0.47, 0.014, 0.44);
  for (const s of [-1, 1]) { armPad(B, mat, s * 0.31, 0.625, 0.02, 0.07, 0.05, 0.4); for (const t of [-0.12, 0.14]) B.box('steel_dark', s * 0.31, 0.4, t, 0.022, 0.21, 0.03); B.box('steel_dark', s * 0.22, 0.392, 0.01, 0.2, 0.016, 0.29); }
  B.pop();
  if (g && !tip) g.rasterBox(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 1.0, { occ: false });
  if (g && tip) P.footAny(g, x + Math.sin(ry) * 0.5, z + Math.cos(ry) * 0.5, 0.66, 1.6, ry, 0.7, { occ: false });
}
function armchair(B, g, x, z, ry, mat = 'leather_ox') {
  B.push(x, 0, z, ry);
  lounger(B, mat, 0.76, { d: 0.74, h: 0.8, arm: 0.12, armH: 0.62, seat: 0.45, seats: 1, legs: 'walnut_dark', legH: 0.12, seed: Math.round(Math.abs(x * 7 + z * 13)) });
  B.pop();
  if (g) g.rasterBox(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.8, { occ: false });
}
function sofa(B, g, x, z, rot, { w = 2.2, mat = 'leather_ox' } = {}) {
  B.push(x, 0, z, rot);
  lounger(B, mat, w, { d: 0.86, h: 0.8, arm: 0.17, armH: 0.62, seat: 0.45, legs: 'walnut_dark', legH: 0.12, seed: Math.round(Math.abs(x * 7 + z * 13)) });
  B.pop();
  P.foot(g, x, z, w, 0.86, rot, 0.78);
}
function lowTable(B, g, x, z, w, d, { mat = 'walnut', glass = false } = {}) {
  B.box(mat, x, 0, z, w * 0.8, 0.36, d * 0.8);
  B.box(glass ? 'glass_int' : mat, x, 0.36, z, w, 0.04, d);
  if (g) g.rasterBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.42, { occ: false });
}
function floorLamp(B, x, z) {
  B.cyl('brass', x, 0.01, z, 0.16, 0.18, 0.03, 12);
  B.cyl('brass', x, 0.82, z, 0.012, 0.012, 1.6, 6);
  B.cyl('paper', x, 1.66, z, 0.16, 0.23, 0.3, 14);
}
function rug(B, x, z, w, d, mat = 'rug') { B.box(mat, x, 0.0, z, w, 0.006, d); }
function webcamMonitor(B, x, z, ry, { y = 0.756 } = {}) {
  B.push(x, y, z, ry);
  B.box('plastic_dark', 0, 0, 0, 0.22, 0.015, 0.16);
  B.box('plastic_dark', 0, 0, 0.03, 0.04, 0.24, 0.03);
  B.box('plastic_dark', 0, 0.2, 0, 0.6, 0.36, 0.03);
  B.box('screen_off', 0, 0.22, -0.017, 0.57, 0.32, 0.004);
  B.box('plastic_dark', 0, 0.56, 0.0, 0.06, 0.03, 0.03);
  B.box('led_cam', 0.022, 0.575, -0.016, 0.006, 0.006, 0.003);
  B.box('plastic_dark', 0, 0, -0.26, 0.44, 0.018, 0.14);
  B.pop();
}

// ---------------- the offices ----------------
// wz: z of the window wall, fz: z of the glass front; door: x cell of the door
// Whoever had it sat with a solid wall behind them, a credenza on it, the window at their shoulder and the door in view; the two
// chairs across the desk are for whoever came to see them. The wall across is for what they did there: read, draw, sit and talk.
// u: metres out from the wall behind the desk, v: metres in from the windows
function execOffice(floor, B, g, o) {
  const r = mulberry32(o.seed * 131 + 7), dir = o.fz > o.wz ? 1 : -1, E = o.back === 'E';
  const wx = o.x0 + 0.62, ex = o.x1 + 0.38, W = ex - wx, wall = dir > 0 ? 0.6 : o.wz + 0.4, deep = Math.abs((dir > 0 ? o.fz + 0.4 : o.fz + 0.6) - wall);
  const X = (u) => (E ? ex - u : wx + u), Z = (v) => wall + dir * v;
  const sit = E ? FE : FW, face = E ? FW : FE; // sit: a desk with its chair on the wall side (and whatever stands on the wall across); face: whatever has its back to the wall behind the desk
  const dv = o.seat === 'group' ? 2.5 : 2.15, du = 2.2, wrecked = o.mess === 'wrecked';
  const on = (lx, lz) => [X(du) + lx * Math.cos(sit) + lz * Math.sin(sit), Z(dv) - lx * Math.sin(sit) + lz * Math.cos(sit)]; // on the desk, in its own axes (-z: the sitter's side)
  const fr = (lx) => lx * (E ? 1 : -1) * dir; // along the desk: + is toward the corridor
  rug(B, X(2.75), Z(dv), 3.0, 2.7, o.seed % 2 ? 'rug' : 'rug2');
  if (wrecked) {
    // it came through the glass and into the desk: shoved off its place and round, everything on it thrown on ahead
    const a = sit + (E ? 1 : -1) * 0.42, x = X(du + 0.45), z = Z(dv - 0.35);
    execDesk(B, null, x, z, a, { id: 'd2:92,28', knees: g }); P.footAny(g, x, z, 1.9, 0.92, a, 0.76);
    execChair(B, g, X(1.0), Z(dv + 0.5), 1.2, { tip: 1.585 });
    armchair(B, g, X(4.25), Z(0.85), sit + 0.7); armchair(B, g, X(4.5), Z(2.5), sit - 0.5);
    B.box('plastic_dark', X(3.3), 0.006, Z(1.0), 0.6, 0.03, 0.36, 0.6);
    P.papers(B, X(3.0), Z(dv - 0.1), { n: 14, seed: 230, spread: 2.4, y: 0.0075 }); // on the rug
    const sc = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 });
    for (let i = 0; i < 4; i++) B.box(sc, x - 0.2 + i * 0.07, 0.756, z, 0.008, 0.002, 0.55, a + 0.15);
  } else {
    execDesk(B, g, X(du), Z(dv), sit, { id: 'e-desk' + o.seed });
    execChair(B, g, X(du - 0.95), Z(dv + (o.seed === 1 ? 0.5 : 0.82)), face + (r() - 0.5) * 0.7 + (E ? -1 : 1) * dir * 0.5);
    const [mx, mz] = on(fr(-0.42), 0.1); webcamMonitor(B, mx, mz, sit);
    const [tx, tz] = on(fr(0.68), 0.12); B.box('plastic_dark', tx, 0.756, tz, 0.2, 0.07, 0.18, sit + 0.2); // phone
    const [qx, qz] = on(fr(0.36), 0.3); B.box('walnut_dark', qx, 0.756, qz, 0.18, 0.14, 0.02, sit); // frame
    for (const k of [-1, 1]) armchair(B, g, X(du + 1.2), Z(dv + k * 0.52), sit + k * 0.1);
  }
  // behind the desk: shelves of law reports, or a credenza with a lamp on it and a picture over it
  if (o.law) P.bookshelf(B, g, X(0.2), Z(dv - 0.1), face, { w: 2.6, h: 2.2, d: 0.4, mat: 'walnut', seed: o.seed + 11, fill: 0.95 });
  else {
    B.box('walnut', X(0.23), 0, Z(dv), 0.46, 0.66, 1.9); B.box('walnut_dark', X(0.235), 0.66, Z(dv), 0.47, 0.02, 1.92);
    for (let k = 0; k < 4; k++) { B.box('walnut_dark', X(0.464), 0.06, Z(dv - 0.705 + k * 0.47), 0.008, 0.56, 0.45); B.box('brass', X(0.475), 0.5, Z(dv - 0.705 + k * 0.47), 0.012, 0.012, 0.1); }
    g.rasterBox(Math.min(X(0), X(0.48)), Math.min(Z(dv - 0.95), Z(dv + 0.95)), Math.max(X(0), X(0.48)), Math.max(Z(dv - 0.95), Z(dv + 0.95)), 0.7);
    const lz = Z(dv - 0.7); B.cyl('brass', X(0.24), 0.69, lz, 0.07, 0.08, 0.02, 10); B.cyl('brass', X(0.24), 0.87, lz, 0.01, 0.01, 0.36, 6); B.cyl('paper', X(0.24), 1.1, lz, 0.1, 0.15, 0.2, 12);
    if (o.seat !== 'group') P.frame(B, X(-0.005 + 0.01), 1.68, Z(dv), face, 1.2, 0.8, ['art1', 'art2', 'art3'][o.seed % 3]);
  }
  // the wall across
  const far = (u) => X(W - u), art = (v, w, h, k) => P.frame(B, far(0.005), 1.66, Z(v), sit, w, h, k);
  if (o.seat === 'shelf') P.bookshelf(B, g, far(0.2), Z(1.75), sit, { w: 1.8, h: 2.0, d: 0.4, mat: 'walnut', seed: o.seed + 11 });
  if (o.seat === 'closet') { wardrobeHide(floor, B, g, { id: 'e-closet' + o.seed, x: far(0.31), z: Z(0.85), rot: sit }); P.whiteboard(B, far(0.005), 1.0, Z(2.95), sit, 1.9, 1.1); }
  if (o.seat === 'sofa') { sofa(B, g, far(0.45), Z(1.7), sit, { w: 2.0 }); art(1.7, 1.3, 0.85, 'art1'); }
  if (o.seat === 'board') {
    P.whiteboard(B, far(0.005), 1.0, Z(1.85), sit, 2.2, 1.1);
    B.box('walnut', far(0.2), 0, Z(1.85), 0.4, 0.62, 1.8); g.rasterBox(Math.min(far(0), far(0.4)), Math.min(Z(0.95), Z(2.75)), Math.max(far(0), far(0.4)), Math.max(Z(0.95), Z(2.75)), 0.64);
    for (let k = 0; k < 3; k++) B.box('paper', far(0.2), 0.62 + k * 0.004, Z(1.5 + k * 0.03), 0.21, 0.004, 0.3, k * 0.1);
  }
  if (o.seat === 'table') { // a small round table in the corner by the windows
    const tx = far(0.95), tz = Z(1.25);
    B.cyl('walnut', tx, 0.715, tz, 0.48, 0.48, 0.035, 24); B.cyl('steel_dark', tx, 0.36, tz, 0.045, 0.045, 0.7, 10); B.cyl('steel_dark', tx, 0.01, tz, 0.3, 0.3, 0.02, 16);
    g.rasterBox(tx - 0.42, tz - 0.42, tx + 0.42, tz + 0.42, 0.75);
    execChair(B, g, tx, tz + dir * 0.72, dir > 0 ? FN : FS); execChair(B, g, tx, tz - dir * 0.72 + dir * 0.02, dir > 0 ? FS : FN);
  }
  if (o.seat === 'group') { // the big one: a sofa on the wall, two chairs across a low table from it
    rug(B, far(1.45), Z(1.75), 2.9, 2.7, 'rug2');
    sofa(B, g, far(0.45), Z(1.75), sit, { w: 2.2 }); lowTable(B, g, far(1.35), Z(1.75), 0.6, 1.2);
    for (const k of [-1, 1]) armchair(B, g, far(2.35), Z(1.75 + k * 0.52), face + k * 0.12);
    art(1.75, 1.5, 0.9, 'art1');
  }
  if (o.seat !== 'table') P.plant(B, g, far(o.seat === 'closet' ? 1.0 : 0.32), Z(o.seat === 'closet' ? 0.3 : 0.32), { seed: o.seed + 40, h: 1.4 });
  // nameplate on the glass beside the door
  const nx = o.door + (o.door + 1.6 < o.x1 && !wrecked ? 1.45 : -0.45);
  const nz = o.fz + 0.5 + dir * 0.102; // on the glass face, not inside the pane
  sign(B, o.name, nx, 1.58, nz, dir > 0 ? FN : FS, 0.5, 0.07, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 26px Georgia', grime: 0.05 });
  sign(B, o.title, nx, 1.5, nz, dir > 0 ? FN : FS, 0.5, 0.05, { bg: '#d9d2c0', fg: '#5a4a38', font: '18px Georgia', grime: 0.05 });
  // how they left: part way through packing up, or with a coat still on its hook
  if (o.mess === 'boxes') P.boxes(B, g, far(0.75), Z(deep - 0.55), { n: 4, seed: o.seed + 70, spread: 0.6 });
  if (o.mess === 'left') {
    const cz = Z(deep - 0.45); B.box('brass', far(0.03), 1.78, cz, 0.11, 0.02, 0.02); B.push(far(0.055), 1.79, cz, o.back === 'E' ? -Math.PI / 2 : Math.PI / 2); hungCoat(B, o.seed % 2 ? 'coat' : 'coat2', { l: 0.92, seed: o.seed }); B.pop();
    const [qx, qz] = on(fr(0.15), -0.2); B.cyl('mug', qx, 0.806, qz, 0.04, 0.035, 0.1, 10);
  }
  if (o.mess === 'ames') {
    P.boxes(B, g, X(0.8), Z(deep - 0.55), { n: 3, seed: 977, spread: 0.5 });
    const [qx, qz] = on(fr(0.1), -0.16); note(floor, 'f19_ames', qx, 0.758, qz, { ry: sit + 0.15 });
  }
}

function conference(floor, B, g, r) {
  // the small meeting room: a round table, four chairs, a dead screen on one wall and a board on the other
  const cx = 15.5, cz = 2.9;
  rug(B, cx, cz, 3.4, 3.2, 'rug2');
  B.cyl('walnut', cx, 0.715, cz, 0.75, 0.75, 0.04, 24);
  B.cyl('steel_dark', cx, 0.36, cz, 0.06, 0.06, 0.7, 10); B.cyl('steel_dark', cx, 0.01, cz, 0.4, 0.4, 0.02, 16);
  g.rasterBox(cx - 0.75, cz - 0.75, cx + 0.75, cz + 0.75, 0.75);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2, far = 0.98 + r() * 0.16; execChair(B, g, cx + Math.cos(a) * far, cz + Math.sin(a) * far, Math.atan2(Math.cos(a), Math.sin(a)) + (r() - 0.5) * 0.3); }
  B.box('walnut', 18.17, 0, cz, 0.42, 0.62, 1.8); g.rasterBox(17.96, cz - 0.9, 18.4, cz + 0.9, 0.64);
  B.box('plastic_dark', 18.375, 1.0, cz, 0.05, 0.75, 1.3); B.plane('screen_off', 18.345, 1.375, cz, 1.26, 0.71, FE);
  P.whiteboard(B, 12.62, 1.0, cz, FE, 1.8, 1.0);
  P.plant(B, g, 18.05, 0.95, { seed: 1964, h: 1.3 });
  sign(B, floorName(EXEC) + 'A', 14.0, 1.58, 5.602, FN, 0.2, 0.08, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 30px Georgia', grime: 0.05 });
}

// ---------------- reception & lounge ----------------
function reception(floor, B, g, r) {
  // logo wall: walnut with brass lettering
  B.box('walnut', 24.5, 0, 7.62, 6.1, H - 0.02, 0.02);
  sign(B, 'HAVERLY', 24.5, 1.95, 7.64, FN, 2.4, 0.38, { bg: null, fg: '#a08048', font: 'bold 52px Georgia', grime: 0 });
  sign(B, 'THE HAPPIEST COMPANY IN AMERICA', 24.5, 1.6, 7.64, FN, 1.6, 0.1, { bg: null, fg: '#8a7650', font: '28px Georgia', grime: 0 });
  // desk
  B.box('walnut', 24.5, 0, 9.1, 4.0, 1.08, 0.12);
  B.box('marble', 24.5, 1.08, 9.0, 4.1, 0.04, 0.42);
  B.box('walnut', 24.5, 0, 8.5, 4.0, 0.72, 0.1); B.box('walnut', 24.5, 0.72, 8.62, 4.0, 0.03, 0.6);
  for (const s of [-1, 1]) B.box('walnut', 24.5 + s * 1.95, 0, 8.75, 0.1, 1.08, 0.75);
  g.rasterBox(22.45, 8.4, 26.55, 9.2, 1.12);
  webcamMonitor(B, 25.2, 8.6, FN, { y: 0.75 });
  B.box('plastic_dark', 23.7, 0.75, 8.6, 0.2, 0.07, 0.18, 0.2);
  execChair(B, g, 24.8, 8.0, FS + 0.5);
  B.cyl('pot', 22.9, 1.12, 9.0, 0.06, 0.05, 0.12, 10);
  for (let i = 0; i < 3; i++) B.box('plant_dead', 22.9 + (r() - 0.5) * 0.05, 1.18, 9.0, 0.008, 0.25 + r() * 0.1, 0.008, 0, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4);
  // waiting area by the dead elevators
  // (backs to the core, looking at the desk they're waiting to be called from)
  armchair(B, g, 19.3, 12.9, FN, 'leather_blk');
  armchair(B, g, 20.9, 12.9, FN, 'leather_blk');
  lowTable(B, g, 20.1, 12.95, 0.55, 0.55, { glass: true });
  for (let i = 0; i < 3; i++) B.box(['paper', 'polo', 'leather_ox'][i], 20.1 + (r() - 0.5) * 0.2, 0.405 + i * 0.006, 12.95 + (r() - 0.5) * 0.2, 0.21, 0.005, 0.28, r());
  rug(B, 24.5, 11.0, 5.0, 2.4, 'rug2');
}

function lounge(floor, B, g, r) {
  // bar: a counter with its back bar on the meeting room's wall, the bottles along it against a dark panel
  const BX = 9.6;
  B.box('walnut_dark', BX, 0, 16.2, 5.0, 1.02, 0.5); B.box('marble', BX, 1.02, 16.1, 5.1, 0.04, 0.72);
  g.rasterBox(BX - 2.55, 15.74, BX + 2.55, 16.46, 1.06);
  B.box('walnut_dark', BX, 0, 18.14, 5.0, 0.82, 0.5); B.box('marble', BX, 0.82, 18.14, 5.0, 0.03, 0.54); B.box('walnut', BX, 0.85, 18.385, 5.0, 1.45, 0.03); B.box('walnut_dark', BX, 1.5, 18.27, 5.0, 0.03, 0.2);
  g.rasterBox(BX - 2.5, 17.87, BX + 2.5, 18.4, 0.86);
  for (let i = 0; i < 22; i++) {
    const x = BX - 2.2 + i * 0.21 + (r() - 0.5) * 0.05, h = 0.24 + r() * 0.12, m = ['bottle_g', 'bottle_a', 'bottle_c'][Math.floor(r() * 3)];
    if (r() < 0.12) { B.cyl(m, x, 0.885, 18.1 + (r() - 0.5) * 0.2, 0.035, 0.035, 0.26, 10, Math.PI / 2, r() * 3); continue; }
    // the neck goes on its own bottle (it used to take its own random offset and stand beside it)
    const up = i % 3 === 1 ? 0.68 : 0, bz = up ? 18.27 : 18.1 + (r() - 0.5) * 0.18; r();
    B.cyl(m, x, 0.85 + up + h / 2, bz, 0.035, 0.04, h, 10);
    B.cyl(m, x, 0.85 + up + h + 0.04, bz, 0.012, 0.025, 0.08, 8);
  }
  for (let i = 0; i < 5; i++) {
    const x = BX - 1.9 + i * 0.95;
    B.cyl('steel', x, 0.38, 15.35, 0.03, 0.03, 0.76, 8); B.cyl('steel', x, 0.01, 15.35, 0.18, 0.2, 0.02, 12);
    B.cyl('leather_blk', x, 0.79, 15.35, 0.19, 0.19, 0.07, 14);
  }
  g.rasterBox(BX - 2.1, 15.1, BX + 2.1, 15.6, 0.85, { occ: false });
  for (const x of [8.4, 10.8]) B.cyl('bottle_c', x, 1.12, 16.1, 0.035, 0.03, 0.12, 10);
  B.cyl('bottle_a', 9.4, 1.06 + 0.13, 16.15, 0.04, 0.045, 0.26, 10);
  // the seats, at the window end: two sofas and two chairs round one low table, the way through to the bar kept clear
  rug(B, 2.9, 15.5, 4.4, 4.6);
  sofa(B, g, 1.09, 15.5, FE); sofa(B, g, 3.3, 13.1, FS); lowTable(B, g, 3.0, 15.5, 1.3, 0.9);
  for (const k of [-1, 1]) armchair(B, g, 3.1 + k * 0.6, 17.5, FN + k * 0.1);
  B.cyl('glass_int', 2.7, 0.44, 15.35, 0.035, 0.03, 0.1, 10); B.cyl('glass_int', 3.3, 0.44, 15.65, 0.035, 0.03, 0.1, 10);
  floorLamp(B, 1.0, 13.2);
  // and somewhere to leave a coat, at the lounge's mouth
  wardrobeHide(floor, B, g, { id: 'e-guests', x: 12.9, z: 12.93, rot: FS });
  P.frame(B, 7.4, 1.6, 12.625, FS, 1.5, 0.9, 'art2');
  P.frame(B, 5.6, 1.7, 18.375, FN, 0.9, 0.65, 'art3');
  // awards cabinet on the core wall
  B.box('walnut', 18.18, 0, 15.0, 0.4, 2.1, 2.2); B.box('glass_int', 17.97, 0.3, 15.0, 0.01, 1.7, 2.1);
  for (let k = 0; k < 3; k++) {
    B.box('glass_int', 18.18, 0.6 + k * 0.5, 15.0, 0.36, 0.01, 2.1);
    for (let i = 0; i < 4; i++) {
      const z = 14.25 + i * 0.5;
      if (k === 1 && i === 2) continue;
      B.box('marble', 18.18, 0.61 + k * 0.5, z, 0.1, 0.05, 0.1);
      if ((i + k) % 2) B.box('brass', 18.18, 0.66 + k * 0.5, z, 0.07, 0.24, 0.02); else B.cyl('brass', 18.18, 0.76 + k * 0.5, z, 0.05, 0.02, 0.2, 10);
    }
  }
  g.rasterBox(17.95, 13.85, 18.4, 16.15, 2.1);
  sign(B, 'HAPPIEST WORKPLACE · 2021 · 2022 · 2023', 18.398, 2.25, 15.0, FE, 1.6, 0.1, { bg: '#1a120c', fg: '#a08048', font: '24px Georgia', grime: 0 });
}

// records: two runs of drawers with an aisle round them, and what they were part way through shredding
function records(floor, B, g) {
  // drawers down both long walls, and a low run under the window with a top to lay a file open on. They were part way through shredding it
  for (let k = 0; k < 13; k++) P.filing(B, g, 5.0 + k * 0.42, 8.93, FS, { h: 1.3 });
  for (let k = 0; k < 20; k++) P.filing(B, g, 2.2 + k * 0.42, 12.07, FN, { h: 1.3 });
  for (let k = 0; k < 4; k++) P.filing(B, g, 0.94, 9.87 + k * 0.42, FE, { h: 0.74, drawers: 2 });
  B.box('walnut', 0.95, 0.74, 10.5, 0.66, 0.03, 1.72);
  for (let i = 0; i < 3; i++) B.box('paper', 0.9 + (i % 2) * 0.1, 0.77, 10.0 + i * 0.45, 0.3, 0.012 + i * 0.006, 0.21, i * 0.3);
  cupboardHide(floor, B, g, { id: 'e-files', x: 11.3, z: 8.91, rot: FS });
  // the shredder, and the boxes waiting for it
  B.push(13.18, 0, 9.6, FW); B.box('plastic_dark', 0, 0, 0, 0.42, 0.62, 0.34); B.box('plastic_beige', 0, 0.62, 0, 0.44, 0.1, 0.36); B.box('black', 0, 0.721, 0, 0.3, 0.003, 0.02); B.pop();
  g.rasterBox(12.98, 9.36, 13.4, 9.84, 0.75);
  P.boxes(B, g, 13.0, 10.75, { n: 3, seed: 1952, spread: 0.35, ry: FW });
  P.papers(B, 12.3, 10.1, { n: 8, seed: 1953, spread: 0.9 });
  sign(B, 'RECORDS', 4.5, 1.6, 8.382, Math.PI, 0.4, 0.09, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 28px Georgia', grime: 0.05 });
  sign(B, 'RECORDS', 10.5, 1.6, 12.618, 0, 0.4, 0.09, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 28px Georgia', grime: 0.05 });
}

// the big one: a table for eight and a dead screen
function meetingRoom(floor, B, g) {
  // end on to the screen, so nobody sits with their back to it, and the two doors open on clear floor either side
  const r = mulberry32(1960), tx = 9.0, tz = 21.5;
  rug(B, tx, tz, 4.2, 5.0, 'rug2');
  B.box('walnut', tx, 0.71, tz, 1.3, 0.045, 3.6);
  for (const s of [-1, 1]) B.box('walnut_dark', tx, 0, tz + s * 1.2, 0.9, 0.71, 0.12);
  g.rasterBox(tx - 0.65, tz - 1.8, tx + 0.65, tz + 1.8, 0.76);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    if (i === 3 && s > 0) continue;
    execChair(B, g, tx + s * (0.95 + r() * 0.12), tz - 1.3 + i * 0.87, s * FW + (r() - 0.5) * 0.5);
  }
  for (let i = 0; i < 5; i++) B.box('paper', tx + (i % 2 ? 0.35 : -0.35), 0.756, tz - 1.3 + i * 0.62, 0.21, 0.003, 0.3, FW + r() * 0.5);
  for (let i = 0; i < 3; i++) B.cyl('glass_int', tx + (i % 2 ? -0.42 : 0.42), 0.806, tz - 0.9 + i * 0.9, 0.035, 0.03, 0.1, 10);
  B.cyl('plastic_dark', tx, 0.77, tz, 0.14, 0.16, 0.03, 3);
  B.box('plastic_dark', tx, 1.05, 18.625, 2.0, 1.15, 0.05); B.plane('screen_off', tx, 1.625, 18.652, 1.94, 1.09, FN);
  P.whiteboard(B, tx, 1.0, 24.38, FN, 2.2, 1.1);
  B.box('walnut', tx, 0, 24.16, 2.0, 0.8, 0.44); g.rasterBox(tx - 1.0, 23.93, tx + 1.0, 24.4, 0.82);
  for (let i = 0; i < 4; i++) B.cyl('porcelain', tx - 0.8 + i * 0.16, 0.835, 24.12, 0.04, 0.035, 0.07, 10);
  P.plant(B, g, 12.9, 19.1, { seed: 1961, h: 1.4 }); P.plant(B, g, 1.1, 24.0, { seed: 1962, h: 1.3 });
  // and by the windows, where they'd break off to: a sofa with its back to the glass and two chairs across a low table from it
  rug(B, 2.15, 21.2, 3.0, 2.9); sofa(B, g, 1.09, 21.2, FE); lowTable(B, g, 2.0, 21.2, 0.6, 1.3);
  for (const k of [-1, 1]) armchair(B, g, 3.05, 21.2 + k * 0.55, FW + k * 0.1);
  sign(B, floorName(EXEC) + 'B', 6.55, 1.6, 24.618, 0, 0.2, 0.08, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 30px Georgia', grime: 0.05 });
  sign(B, floorName(EXEC) + 'B', 13.618, 1.6, 18.85, FW, 0.2, 0.08, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 30px Georgia', grime: 0.05 });
}

// ---------------- Haverly ----------------
function haverlyOffice(floor, B, g, r) {
  const y = floor.y;
  // desk facing the door. His chair is turned to the window.
  const dx = 41.5, dz = 2.7;
  execDesk(B, g, dx, dz, FN, { w: 2.3, d: 1.0, mat: 'walnut_dark', drawer: true });
  execChair(B, g, 41.3, 1.55, 0.35, { mat: 'leather_ox' });
  // his jacket over the chair back
  B.push(41.3, 1.268, 1.55, 0.35); B.push(0, 0, 0.3, Math.PI, 0.1); thrownOver(B, 'coat', { w: 0.56, t: 0.055, front: 0.62, back: 0.3, sleeves: true, seed: 4 }); B.pop(); B.pop();
  rug(B, 41.5, 3.6, 4.6, 3.6);
  // the lantern: battery, warm. It went out with the ceiling lights, as you walked up to the building (world/litroom.js)
  const lx = 40.62, lz = 2.6;
  B.cyl('steel_dark', lx, 0.79, lz, 0.07, 0.08, 0.06, 12);
  B.cyl('lantern', lx, 0.9, lz, 0.055, 0.055, 0.16, 12);
  B.cyl('steel_dark', lx, 1.0, lz, 0.06, 0.05, 0.04, 12);
  B.geo('steel_dark', new THREE.TorusGeometry(0.05, 0.006, 6, 14, Math.PI), lx, 1.02, lz, 0);
  floor.fixture({ x: lx, y: 0.98, z: lz, color: 0xffa860, intensity: 2.4, dist: 8.5, on: () => !G.flag('lampOut'), flicker: 'steady', mat: M('lantern'), matInt: 2.2 });
  // his ceiling lights: opal bowls on brass rims. On when you first see the place from the road, and out before you're
  // in (world/litroom.js lights them there); up here they're always dead
  for (const [cx, cz] of OFFICE_LIGHTS) { B.cyl('brass', cx, 2.985, cz, 0.25, 0.25, 0.03, 28); B.cyl('opal_dead', cx, 2.94, cz, 0.215, 0.15, 0.08, 28); }
  // the letter, the console, empty bottles, a blanket on the couch
  note(floor, 'f19_letter', 41.2, 0.758, 2.45, { ry: Math.PI - 0.12 });
  // what it is: the face they made, and the badge nobody has
  note(floor, 'f15_ref', 41.75, 0.758, 2.42, { ry: Math.PI + 0.2, kind: 'photo' });
  note(floor, 'f15_badge', 42.42, 0.758, 2.98, { ry: 0.1 });
  // empties on the carpet: one roll decides lying or standing, so a lying one rests on the carpet and a
  // standing one stands on it (the old version rolled height and tilt separately)
  for (let i = 0; i < 5; i++) {
    const bx = 37.4 + r() * 0.9, lie = r() < 0.4, bz = 6.1 + r() * 1.3; r(); const ry = r() * 3;
    B.cyl('bottle_c', bx, lie ? 0.035 : 0.12, bz, 0.035, 0.035, 0.24, 10, lie ? Math.PI / 2 : 0, ry);
    g.rasterBox(bx - 0.14, bz - 0.14, bx + 0.14, bz + 0.14, 0.24, { occ: false, step: false });
  }
  sofa(B, g, 46.9, 4.6, FW, { w: 2.4, mat: 'leather_blk' });
  B.push(46.72, 0.468, 4.25, 0.1); heap(B, 'blanket', 0.72, 1.1, { h: 0.11, seed: 5 }); B.pop();
  B.box('paper', 46.6, 0.462, 5.4, 0.35, 0.12, 0.25, 0.3);
  P.bookshelf(B, g, 36.78, 4.0, FE, { w: 2.0, h: 2.4, d: 0.36, mat: 'walnut', seed: 19 });
  B.box('walnut', 36.87, 0, 6.75, 0.5, 0.86, 1.2); B.cyl('bottle_a', 36.85, 1.0, 6.5, 0.05, 0.06, 0.28, 10); B.cyl('bottle_c', 36.8, 0.99, 6.95, 0.04, 0.05, 0.26, 10); B.cyl('glass_int', 36.98, 0.905, 6.72, 0.035, 0.03, 0.09, 10);
  g.rasterBox(36.6, 6.15, 37.12, 7.35, 0.88);
  lowTable(B, g, 45.95, 4.6, 0.5, 1.1, { mat: 'walnut_dark' });
  P.plant(B, g, 46.9, 7.8, { seed: 1977, h: 1.6 });
  P.frame(B, 36.625, 1.65, 1.8, FE, 1.0, 1.3, 'team');
  // a wardrobe for his coats, against the wall he shares with the anteroom
  wardrobeHide(floor, B, g, { id: 'e-coats', x: 44.3, z: 8.08, rot: 0 });
  // the window: hand marks on the inside of the glass, too high and too long
  handprints(floor, B);
  // index console on the desk, facing his side
  const scr = screen(B, 0.5, 0.29, 42.35, 1.03, 2.558, FS, null, { res: 256 });
  B.box('plastic_dark', 42.35, 0.756, 2.62, 0.22, 0.015, 0.16); B.box('plastic_dark', 42.35, 0.756, 2.6, 0.04, 0.2, 0.03);
  B.box('plastic_dark', 42.35, 0.87, 2.572, 0.53, 0.32, 0.025);
  B.box('plastic_dark', 42.3, 0.758, 2.32, 0.44, 0.018, 0.14);
  consoleSetup(floor, scr);
  drawerSetup(floor, B, dx, dz);
}

function handprints(floor, B) {
  const t = canvasTex(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const r = mulberry32(4401);
    const hand = (x, y, a, s) => {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
      c.fillStyle = 'rgba(210,200,185,0.16)';
      c.beginPath(); c.ellipse(0, 0, 16, 20, 0, 0, 7); c.fill();
      for (let f = 0; f < 4; f++) {
        c.save(); c.rotate(-0.35 + f * 0.22); c.fillStyle = 'rgba(210,200,185,0.13)';
        c.fillRect(-3, -18, 6, -(62 + f * 6 + r() * 10)); c.restore();
      }
      c.save(); c.rotate(1.1); c.fillRect(-3, -10, 6, -34); c.restore();
      // drag streaks down from the palm
      c.fillStyle = 'rgba(200,190,170,0.08)';
      for (let k = 0; k < 4; k++) c.fillRect(-12 + k * 7, 10, 4, 30 + r() * 60);
      c.restore();
    };
    hand(110, 120, -0.1, 0.9); hand(250, 90, 0.08, 1.0); hand(380, 140, 0.2, 0.85);
  });
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, color: 0xffffff });
  B.plane(m, 40.4, 2.05, 0.535, 3.0, 1.2, FN);
}

// the drawer that holds the BMU key, and the key itself
function drawerSetup(floor, B, dx, dz) {
  const y = floor.y;
  const grp = new THREE.Group(); grp.position.set(dx, 0.585, dz - 0.44); floor.group.add(grp);
  const front = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.035), M('walnut_dark')); front.position.set(0, 0.06, -0.0175); grp.add(front);
  const pull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.014, 0.014), M('brass')); pull.position.set(0, 0.06, -0.044); grp.add(pull);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.52), M('walnut')); box.position.set(0, 0.045, 0.26); grp.add(box);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.002, 0.48), M('leather_blk')); inner.position.set(0, 0.092, 0.26); grp.add(inner);
  // key ring with a green tag, and the clutter that lives in drawers
  const key = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 6, 14), M('steel')); ring.rotation.x = Math.PI / 2; key.add(ring);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.003, 0.05), M('brass')); blade.position.set(0.012, 0, 0.03); key.add(blade);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 12), M('brass')); bow.position.set(0.012, 0, 0.005); key.add(bow);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.002, 0.066), keyMat('bmukey'));
  const tagF = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.064), plateMat('bmukey', 0.038, 0.064, 'BMU')); tagF.rotation.x = -Math.PI / 2; tagF.position.y = 0.0014; tag.add(tagF);
  const tagB = tagF.clone(); tagB.rotation.x = Math.PI / 2; tagB.position.y = -0.0014; tag.add(tagB);
  tag.position.set(-0.02, 0, -0.03); tag.rotation.y = 0.4; key.add(tag);
  key.position.set(0.15, 0.096, 0.2); key.rotation.y = -0.5; grp.add(key);
  heldModel('bmukey', key);
  for (let i = 0; i < 3; i++) { const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), M(i ? 'plastic_dark' : 'brass')); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.1 * i; pen.position.set(-0.35 + i * 0.03, 0.098, 0.3 + i * 0.02); grp.add(pen); }
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.01, 0.2), M('paper')); pad.position.set(-0.15, 0.098, 0.25); pad.rotation.y = 0.2; grp.add(pad);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  takes('bmukey', () => { ST.keyTaken = true; if (key.parent) key.parent.remove(key); });
  keep('f19', {
    save: () => ({ released: ST.released, knocks: ST.knocks, drawer: ST.drawerOpen, console: ST.console === 'typing' ? 'login' : ST.console }), busy: () => ST.busy || ST.pressing,
    load(v) {
      ST.released = !!v.released; ST.knocks = v.knocks || 0; ST.console = v.console || 'off';
      if (v.drawer) { ST.drawerOpen = true; grp.position.z = dz - 0.44 - 0.34; }
      if (ST.released && ST.door) { ST.door.monsterOk = true; if (!ST.door.isOpen) ST.door.open(ST.door.mid.x, ST.door.mid.z + 2, 0.32, true); }
      if (G.flag('indexOff')) M('led_cam').color.setHex(0x0b1a0f);
    },
  });
  const _w = new THREE.Vector3();
  floor.interact({
    pos: () => { front.getWorldPosition(_w); return _w.clone(); }, verb: () => (ST.drawerOpen ? 'Close' : 'Open'), radius: 0.2, reach: 1.7, looseAim: true,
    hlObj: () => (grp.position.z < dz - 0.45 ? [front, pull, box] : [front, pull]), enabled: () => !ST.busy,
    use() {
      ST.busy = true;
      const open = !ST.drawerOpen;
      const at = grp.getWorldPosition(new THREE.Vector3());
      G.audio.play('drawer', { pos: at, vol: 0.8, dur: 0.42 });
      G.noise(at.x, at.y, at.z, 3, 'drawer');
      const z0 = grp.position.z, z1 = open ? dz - 0.44 - 0.34 : dz - 0.44;
      tween(0.42, (k) => { grp.position.z = z0 + (z1 - z0) * easeInOut(k); }, () => { ST.drawerOpen = open; ST.busy = false; });
    },
  });
  floor.interact({
    pos: () => { key.getWorldPosition(_w); return _w.clone(); }, radius: 0.08, reach: 1.6,
    enabled: () => ST.drawerOpen && !ST.keyTaken && !ST.busy,
    use() {
      ST.keyTaken = true;
      floor.group.attach(key);
      takeIntoHand(key, { id: 'bmukey', name: 'Green BMU key', desc: 'Green tag. "BMU".', sound: 'keys' });
    },
    hlObj: key, itemName: 'Green BMU key', keyId: 'bmukey',
  });
}

// the Index admin console. Needs the password from 11; turning scoring off is the secret path.
function consoleSetup(floor, scr) {
  const y = floor.y;
  const draw = () => scr.draw((c, w, h) => {
    c.fillStyle = '#05070a'; c.fillRect(0, 0, w, h);
    const mono = (s, x, yy, col = '#9ec8d8', sz = 15) => { c.fillStyle = col; c.font = sz + 'px Courier New'; c.fillText(s, x, yy); };
    if (ST.console === 'login' || ST.console === 'typing') {
      mono('POSITIVE AFFECT INDEX', 24, 40, '#c8dce4', 18);
      mono('ADMIN CONSOLE · ' + floorName(EXEC), 24, 62, '#6a8a98', 13);
      mono('USER      wb-admin', 24, 120);
      const pw = ST.console === 'typing' ? '*'.repeat(ST.typing) : '';
      mono('PASSWORD  ' + pw + ((G.t * 2 | 0) % 2 ? '_' : ' '), 24, 148);
      if (ST.denied) mono('Password required.', 24, 196, '#d88a6a', 13);
      return;
    }
    if (ST.console === 'dash' || ST.console === 'confirm' || ST.console === 'offd') {
      const off = ST.console === 'offd';
      mono('POSITIVE AFFECT INDEX', 24, 34, '#c8dce4', 18);
      mono('4400 CAPSTAN', 24, 54, '#6a8a98', 13);
      mono('HEADCOUNT', 24, 96); mono(off ? '—' : '2', 260, 96, off ? '#6a8a98' : '#e8f0f0');
      mono('INDEX (AVG)', 24, 120); mono(off ? '—' : '100.0', 260, 120, off ? '#6a8a98' : '#e8f0f0');
      mono('REFERENCE', 24, 144); mono(off ? 'v41' : 'v41 · MATCH', 260, 144, '#e8f0f0');
      mono('SCORING', 24, 178);
      mono(off ? '[ OFF ]' : '[ ON  ]', 260, 178, off ? '#d88a6a' : '#7fe0a0', 17);
      if (ST.console === 'confirm') mono('Stop scoring at all sites?   > YES', 24, 218, '#e8d090', 13);
      if (off) mono('Scoring stopped.', 24, 218, '#6a8a98', 13);
    }
  });
  floor.powerScreens = () => { if (ST.console === 'off') ST.console = 'login'; draw(); scr.on(0.8); };
  floor.updaters.push(() => {
    if (!G.flag('power') || ST.console === 'off') return;
    // the blinking cursor only matters when you are looking
    const k = (G.t * 2 | 0) % 2;
    if (k !== ST.blink && (ST.console === 'login' || ST.console === 'typing')) { ST.blink = k; draw(); }
  });
  const pos = new THREE.Vector3(42.35, y + 1.03, 2.5);
  floor.interact({
    pos, radius: 0.28, reach: 1.7, hlObj: outlineOn(floor.group, [[42.35, 0.87, 2.565, 0.53, 0.32, 0.03], [42.35, 0.756, 2.6, 0.06, 0.13, 0.03], [42.35, 0.756, 2.62, 0.22, 0.016, 0.16], [42.3, 0.758, 2.32, 0.44, 0.02, 0.14]]),
    enabled: () => G.flag('power') && !ST.busy && ST.console !== 'offd',
    use() {
      const at = { x: pos.x, y: pos.y, z: pos.z };
      if (ST.console === 'login') {
        if (!G.secrets.cred) { ST.denied = true; G.audio.play('keyclick', { pos: at, n: 2, vol: 0.7 }); G.audio.play('deny', { pos: at, vol: 0.4, delay: 0.3 }); draw(); return; }
        // you know it: type it in
        ST.busy = true; ST.console = 'typing'; ST.typing = 0; ST.denied = false;
        const pw = 'Sm1leAlways!';
        for (let i = 0; i < pw.length; i++) wait(0.1 + i * 0.13, () => { ST.typing = i + 1; G.audio.play('keyclick', { pos: at, vol: 0.6 }); draw(); });
        wait(0.1 + pw.length * 0.13 + 0.35, () => { G.audio.play('keyclick', { pos: at, vol: 0.9 }); });
        wait(0.1 + pw.length * 0.13 + 0.9, () => { ST.console = 'dash'; ST.busy = false; G.audio.play('accept', { pos: at, vol: 0.4 }); draw(); });
        return;
      }
      if (ST.console === 'dash') { ST.console = 'confirm'; G.audio.play('keyclick', { pos: at, vol: 0.7 }); draw(); return; }
      if (ST.console === 'confirm') {
        ST.busy = true;
        G.audio.play('keyclick', { pos: at, vol: 0.9 });
        wait(0.5, () => {
          ST.console = 'offd'; ST.busy = false; draw();
          G.setFlag('indexOff');
          G.audio.play('clack', { pos: at, vol: 0.25 });
          // every desk camera in the building goes dark at once
          M('led_cam').color.setHex(0x0b1a0f);
          if (G.director && G.director.onEvent) G.director.onEvent('indexOff', at);
        });
      }
    },
  });
}

function anteroom(floor, B, g, r) {
  const y = floor.y;
  // M.'s desk guards the door: she faces the way in, the release is under her side of the top
  const dx = 44.1, dz = 10.7;
  P.desk(B, g, dx, dz, FE, { free: true, w: 1.8, d: 0.85, seed: 1940, dark: true, clutter: false, monitor: false });
  webcamMonitor(B, dx - 0.15, dz + 0.15, FE);
  execChair(B, g, dx + 0.75, dz + 0.1, FW + 0.3);
  // phone with its message light going
  B.box('plastic_dark', dx + 0.05, 0.76, dz - 0.55, 0.2, 0.07, 0.22, 0.3);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.012), new THREE.MeshBasicMaterial({ color: 0x220000 }));
  led.position.set(dx + 0.0, 0.835, dz - 0.6); floor.group.add(led);
  floor.updaters.push(() => { led.material.color.setHex((G.t * 1.2 % 1) < 0.5 ? 0xff2a10 : 0x220000); });
  note(floor, 'f19_assist', dx - 0.13, 1.06, dz + 0.36, { flat: false, ry: FW, w: 0.075, h: 0.075, kind: 'sticky', radius: 0.24, reach: 2.2 }); // (the one paper that says how: easy to pick out with a thumb)
  B.box('walnut_dark', dx + 0.1, 0.758, dz + 0.65, 0.16, 0.12, 0.02, FE, 0.2); // photo frame
  // her desk lamp, left on: the one light at that end of the floor, through the glass from the hall
  { const lx = dx - 0.1, lz = dz - 0.74; B.cyl('brass', lx, 0.768, lz, 0.075, 0.085, 0.02, 20); B.cyl('brass', lx, 0.93, lz, 0.009, 0.009, 0.32, 8);
    const m = new THREE.MeshStandardMaterial({ color: 0xd8c9a0, emissive: 0xffb868, emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide }), s = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.17, 24, 1, true), m); s.position.set(lx, 1.13, lz); floor.group.add(s);
    floor.fixture({ x: lx, y: 1.2, z: lz, color: 0xffb870, intensity: 5, dist: 11, on: () => G.flag('power'), flicker: 'steady', mat: m, matInt: 1.6 }); }
  // the release: a black box screwed under the top, a red button
  const bx = dx + 0.34, bz = dz - 0.45;
  B.box('plastic_dark', bx, 0.65, bz, 0.08, 0.06, 0.1);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.5 }));
  btn.position.set(bx + 0.046, 0.68, bz); btn.rotation.z = Math.PI / 2; floor.group.add(btn);
  floor.interact({
    pos: new THREE.Vector3(bx + 0.04, y + 0.64, bz), radius: 0.16, reach: 1.7, looseAim: true, hlObj: [btn, outlineOn(floor.group, [[bx, 0.65, bz, 0.08, 0.06, 0.1]])],
    enabled: () => !ST.pressing,
    use() {
      ST.pressing = true;
      const p = G.player, cam = G.cam;
      const e = p.eyePos(new THREE.Vector3());
      const yaw0 = p.yaw, pitch0 = p.pitch;
      // kneel, reach under, press
      const kx = bx + 0.75, kz = bz - 0.05;
      const toward = Math.atan2(-(bx - kx), -(bz - kz));
      camPath({
        dur: 1.6,
        keys: [
          { t: 0, x: e.x, y: e.y, z: e.z, yaw: yaw0, pitch: pitch0 },
          { t: 0.45, x: kx, y: y + 0.92, z: kz, yaw: toward, pitch: -0.42, roll: 0.03 },
          { t: 0.62, x: kx - 0.06, y: y + 0.9, z: kz, yaw: toward, pitch: -0.45, roll: 0.03 },
          { t: 1, x: kx, y: y + 1.55, z: kz, yaw: toward, pitch: -0.1 },
        ],
        events: [{ t: 0.55, fn: () => {
          G.audio.play('clack', { pos: { x: bx, y: y + 0.64, z: bz }, vol: 0.35 });
          btn.position.x -= 0.006; wait(0.25, () => { btn.position.x += 0.006; });
          if (!ST.released) wait(0.25, releaseDoor);
          else G.audio.play('maglock', { pos: { x: 41.5, y: y + 1.6, z: 8.5 }, vol: 0.4 });
        } }],
        end: { x: kx, y, z: kz, yaw: toward, pitch: -0.1 },
        onDone: () => { ST.pressing = false; },
      });
    },
  });
  // waiting chairs by the glass, a coat stand
  armchair(B, g, 37.05, 12.9, FN, 'leather_blk');
  armchair(B, g, 38.35, 12.9, FN, 'leather_blk');
  lowTable(B, g, 37.7, 12.95, 0.45, 0.45);
  // her files behind her, under the window
  B.box('walnut_dark', 47.13, 0, 10.9, 0.46, 0.66, 2.2); g.rasterBox(46.9, 9.8, 47.4, 12.0, 0.7);
  B.cyl('walnut_dark', 46.3, 0.9, 12.7, 0.02, 0.02, 1.8, 6); B.cyl('walnut_dark', 46.3, 0.02, 12.7, 0.2, 0.22, 0.04, 10);
  B.cyl('walnut_dark', 46.3, 1.74, 12.64, 0.008, 0.008, 0.14, 6, Math.PI / 2); B.push(46.3, 1.76, 12.58, 0.1); hungCoat(B, 'coat2', { l: 0.95, seed: 2, flat: false }); B.pop();
  g.rasterBox(46.05, 12.45, 46.55, 12.95, 1.8, { occ: false });
  P.plant(B, g, 47.0, 9.1, { seed: 1981, h: 1.4 });
  // his name by his own door
  for (const [x, z, ry] of [[40.05 - 0.55, 8.63, FN]]) plate(B, ['R. HAVERLY', 'CHIEF EXECUTIVE'], x, 1.62, z, ry, 0.72, 0.28, { bg: '#1a120c', fg: '#c9a860', cap: 0.06 });
  rug(B, 41.5, 10.8, 5.0, 2.6, 'rug2');
}

function boardroom(floor, B, g, r) {
  const y = floor.y;
  // long table; every chair turned toward the screen at the far end
  const tx = 41.5;
  B.box('walnut_dark', tx, 0.71, 19.4, 1.8, 0.05, 8.0);
  for (const z of [16.6, 22.2]) B.box('walnut_dark', tx, 0, z, 0.9, 0.71, 0.5);
  g.rasterBox(tx - 0.9, 15.4, tx + 0.9, 23.4, 0.76);
  for (let i = 0; i < 7; i++) {
    const z = 16.0 + i * 1.08;
    for (const s of [-1, 1]) execChair(B, g, tx + s * 1.25, z + (r() - 0.5) * 0.15, FS + s * (0.55 + r() * 0.2));
    B.box('paper', tx + 0.55 * (i % 2 ? 1 : -1), 0.762, z, 0.21, 0.003, 0.3, r() * 0.3);
    B.cyl('glass_int', tx + 0.7 * (i % 2 ? -1 : 1), 0.81, z + 0.2, 0.035, 0.03, 0.1, 10);
  }
  execChair(B, g, tx, 14.75, FS);
  // a conference phone in the middle
  B.cyl('plastic_dark', tx, 0.775, 19.4, 0.16, 0.18, 0.03, 3);
  // the display on the south wall, and what it shows with power
  B.box('plastic_dark', tx, 0.9, 26.37, 2.6, 1.5, 0.06);
  const scr = screen(B, 2.5, 1.4, tx, 1.65, 26.331, FS, null, { res: 256 });
  const prev = floor.powerScreens;
  floor.powerScreens = () => {
    if (prev) prev();
    scr.draw((c, w, h) => {
      c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2a2016'; c.font = 'bold 22px Georgia'; c.fillText('Positive Affect Index · 4400 Capstan', 18, 32);
      c.font = '14px Georgia'; c.fillStyle = '#6a5a48'; c.fillText('Building average, trailing 12 weeks', 18, 52);
      c.strokeStyle = '#c8c2b4'; c.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const yy = 80 + k * 30; c.beginPath(); c.moveTo(40, yy); c.lineTo(w - 20, yy); c.stroke(); c.fillStyle = '#8a7a68'; c.font = '11px Arial'; c.fillText(String(100 - k * 10), 14, yy + 4); }
      const pts = [62, 63, 61, 64, 66, 68, 71, 75, 82, 91, 97, 100];
      c.strokeStyle = '#1d3e6a'; c.lineWidth = 3; c.beginPath();
      pts.forEach((v, i) => { const xx = 40 + i * ((w - 60) / 11), yy = 80 + (100 - v) * 3; i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); });
      c.stroke();
      c.fillStyle = '#1d3e6a'; c.font = 'bold 16px Georgia'; c.fillText('100.0', w - 70, 72);
      c.fillStyle = '#6a5a48'; c.font = '12px Georgia'; c.fillText('Reference v41 deployed week 9.', 18, h - 18);
    });
    scr.on(0.7);
  };
  floor.fixture({ x: tx, y: 1.6, z: 24.9, color: 0xe8ecf4, intensity: 0.9, dist: 6, on: () => G.flag('power'), flicker: 'steady' });
  // credenza with a coffee service gone bad
  B.box('walnut', 47.1, 0, 19.4, 0.5, 0.9, 3.0); g.rasterBox(46.85, 17.9, 47.4, 20.9, 0.92);
  for (let i = 0; i < 3; i++) B.cyl('steel', 47.05, 1.05, 18.4 + i * 0.5, 0.08, 0.07, 0.3, 12);
  for (let i = 0; i < 6; i++) B.cyl('porcelain', 47.1 + (r() - 0.5) * 0.2, 0.93, 20.0 + i * 0.13, 0.04, 0.035, 0.07, 10);
  P.whiteboard(B, tx, 1.0, 13.62, FS, 2.4, 1.1);
  P.plant(B, g, 46.9, 25.0, { seed: 1990, h: 1.5 });
  wardrobeHide(floor, B, g, { id: 'e-board', x: 45.6, z: 13.94, rot: FS, mat: 'walnut_dark' }); // the board's coats
}

function mediaRoom(floor, B, g, r) {
  const y = floor.y;
  // a seamless paper backdrop in front of the south windows
  B.cyl('steel_dark', 18.0, 2.65, 34.6, 0.05, 0.05, 5.84, 10, 0, 0, Math.PI / 2);
  for (const x of [15.1, 20.9]) { B.cyl('steel_dark', x, 1.35, 34.6, 0.02, 0.02, 2.7, 6); B.cyl('steel_dark', x, 0.01, 34.6, 0.3, 0.3, 0.02, 8); }
  const bd = new THREE.PlaneGeometry(5.4, 3.6, 1, 12);
  const pa = bd.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const v = (pa.getY(i) + 1.8) / 3.6; // 0 bottom .. 1 top
    const yy = v < 0.3 ? Math.sin(v / 0.3 * Math.PI / 2) * 0.82 : 0.82 + (v - 0.3) / 0.7 * 1.8;
    const zz = v < 0.3 ? -(1 - Math.cos(v / 0.3 * Math.PI / 2)) * 0.82 - (0.3 - v) / 0.3 * 0.9 : 0;
    pa.setXYZ(i, pa.getX(i), yy, zz);
  }
  bd.computeVertexNormals();
  B.geo('backdrop', bd, 18.0, 0.0, 34.5, 0);
  g.rasterBox(15.2, 33.6, 20.8, 34.7, 2.7); // the paper starts on the floor at 33.6
  // stool on its mark, camera on sticks, teleprompter glass in front of the lens
  B.cyl('steel', 18.0, 0.36, 32.4, 0.02, 0.02, 0.72, 6); B.cyl('leather_blk', 18.0, 0.74, 32.4, 0.18, 0.17, 0.05, 14);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; B.box('steel', 18.0 + Math.cos(a) * 0.14, -0.005, 32.4 + Math.sin(a) * 0.14, 0.015, 0.72, 0.015, -a, 0.25); }
  B.box('paint_line', 17.9, 0.001, 32.4, 0.25, 0.002, 0.03); B.box('paint_line', 18.0, 0.001, 32.4, 0.03, 0.002, 0.25);
  g.rasterBox(17.8, 32.2, 18.2, 32.6, 0.78, { occ: false });
  const cx = 18.0, cz = 30.4;
  for (let i = 0; i < 3; i++) { const a = i * (Math.PI * 2 / 3) + 0.5; B.pipe('steel_dark', [cx + Math.cos(a) * 0.45, 0, cz + Math.sin(a) * 0.45], [cx, 1.2, cz], 0.012, 5); }
  B.box('plastic_dark', cx, 1.2, cz, 0.18, 0.2, 0.36);
  B.cyl('black', cx, 1.31, cz + 0.24, 0.05, 0.06, 0.14, 12, Math.PI / 2);
  g.rasterBox(cx - 0.45, cz - 0.45, cx + 0.45, cz + 0.45, 1.5, { occ: false });
  const tally = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.004), new THREE.MeshBasicMaterial({ color: 0x220000 }));
  tally.position.set(cx + 0.05, 1.43, cz + 0.181); floor.group.add(tally);
  // teleprompter: hood and a screen facing the stool
  B.box('black', cx, 1.18, cz + 0.33, 0.42, 0.3, 0.04);
  const tp = screen(B, 0.36, 0.22, cx, 1.31, cz + 0.352, FN, null, { res: 128 });
  const lines = ['Hi. I am part of', 'the Haverly family.', 'Every day', 'I choose to smile.', 'Smile.', 'Smile.', 'Keep smiling.', 'Do not stop.'];
  let li = -1;
  floor.updaters.push(() => {
    tally.material.color.setHex(G.flag('power') && (G.t % 2) < 1.4 ? 0xff1a08 : 0x220000);
    if (!G.flag('power')) return;
    const k = Math.floor(G.t / 2.6) % lines.length;
    if (k === li) return;
    li = k;
    tp.draw((c, w, h) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#e8e8e8'; c.font = 'bold 22px Arial'; c.textAlign = 'center';
      c.fillText(lines[k], w / 2, h / 2 - 6);
      c.fillStyle = '#777'; c.font = '14px Arial'; c.fillText(lines[(k + 1) % lines.length], w / 2, h / 2 + 22);
    });
    tp.on(0.9);
  });
  // the wardrobe: what they were filmed in
  wardrobeHide(floor, B, g, { id: 'e-media', x: 24.08, z: 33.3, rot: FW, mat: 'desk' });
  // two softboxes on stands, aimed at the stool, dead
  for (const [x, ry] of [[15.6, 0.7], [20.4, -0.7]]) {
    B.cyl('steel_dark', x, 0.85, 31.4, 0.015, 0.015, 1.7, 6);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; B.box('steel_dark', x + Math.cos(a) * 0.2, 0.0, 31.4 + Math.sin(a) * 0.2, 0.4, 0.02, 0.02, -a); }
    B.push(x, 1.75, 31.4, ry, -0.2); B.box('softbox', 0, -0.35, 0, 0.7, 0.7, 0.3); B.box('black', 0, -0.33, -0.16, 0.66, 0.66, 0.02); B.pop();
    g.rasterBox(x - 0.25, 31.15, x + 0.25, 31.65, 1.8, { occ: false });
  }
  // clothes rack of company polos, a makeup mirror
  B.box('steel', 24.1, 1.6, 31.2, 0.03, 0.03, 2.2); for (const z of [30.2, 32.2]) { B.box('steel', 24.1, 0, z, 0.03, 1.6, 0.03); B.box('steel', 24.1, 0, z, 0.44, 0.03, 0.03); }
  for (let i = 0; i < 8; i++) B.box('polo', 24.1, 0.98, 30.3 + i * 0.26, 0.42, 0.62, 0.04, 0, 0, (r() - 0.5) * 0.08);
  g.rasterBox(23.85, 30.1, 24.4, 32.3, 1.6, { occ: false });
  P.chair(B, g, 13.55, 30.6, FW, { seed: 1997 }); // at the mirror
  B.box('desk_dark', 12.9, 0, 30.6, 0.5, 0.74, 1.4); g.rasterBox(12.65, 29.9, 13.15, 31.3, 0.76);
  B.plane('mirror', 12.615, 1.35, 30.6, 1.2, 0.8, FW);
  for (let i = 0; i < 6; i++) B.sphere('ivory', 12.64, 0.95 + (i < 3 ? 0 : 0.8), 30.1 + (i % 3) * 0.5, 0.03);
  sign(B, 'STUDIO · RECORDING WHEN LIT', 15.5, 2.3, 29.38, FS, 1.0, 0.09, { bg: '#1a1a1a', fg: '#c83020', font: 'bold 22px Arial', grime: 0.2 });
}

function pantry(floor, B, g, r) {
  P.counter(B, g, 6.2, 29.9, FS, { w: 3.0 }); // (Stair B stands in the room's west end)
  P.fridge(B, g, 10.8, 29.98, FS);
  B.box('steel', 7.45, 0.92, 29.95, 0.3, 0.42, 0.3); // coffee machine
  // island with the catering nobody ate
  B.push(3.4, 0, 0, 0);
  B.box('walnut', 5.0, 0, 32.6, 2.6, 0.9, 1.0); B.box('marble', 5.0, 0.9, 32.6, 2.7, 0.04, 1.1);
  g.rasterBox(7.05, 32.05, 9.75, 33.15, 0.94);
  B.box('steel', 4.3, 0.94, 32.6, 0.9, 0.02, 0.6);
  B.box('cake_old', 4.3, 0.96, 32.6, 0.8, 0.09, 0.5);
  for (let i = 0; i < 9; i++) B.sphere('mold', 4.0 + r() * 0.6, 1.05, 32.4 + r() * 0.4, 0.03 + r() * 0.04, 1, 0.3, 1);
  const ct = label('', { w: 256, h: 96, bg: null, fg: '#c84a6a', lines: ['SMILE WEEK!', ':)'], font: 'bold 34px Arial', grime: 0 });
  B.plane(new THREE.MeshStandardMaterial({ map: ct, transparent: true, roughness: 0.9 }), 4.3, 1.052, 32.6, 0.7, 0.26, 0, -Math.PI / 2);
  for (let i = 0; i < 8; i++) B.cyl('porcelain', 5.6 + (i % 2) * 0.3, 0.94 + Math.floor(i / 2) * 0.012, 32.5 + (i % 2) * 0.1, 0.11, 0.1, 0.012, 14);
  B.pop();
  for (let i = 0; i < 3; i++) { const x = 7.5 + i * 0.9; B.cyl('steel', x, 0.34, 33.5, 0.025, 0.025, 0.68, 8); B.cyl('steel', x, 0.01, 33.5, 0.17, 0.19, 0.02, 12); B.cyl('leather_blk', x, 0.7, 33.5, 0.17, 0.17, 0.06, 14); g.rasterBox(x - 0.18, 33.32, x + 0.18, 33.68, 0.73, { occ: false }); }
  cupboardHide(floor, B, g, { id: 'e-pantry', x: 11.83, z: 29.91, rot: FS, mat: 'laminate' }); // brooms and aprons
  for (let i = 0; i < 2; i++) { B.sphere('trashbag', 4.75, 0.25, 31.0 + i * 0.52, 0.3, 1, 0.8, 1); }
  g.rasterBox(4.4, 30.7, 5.05, 31.85, 0.5, { occ: false });
  sign(B, 'PANTRY', 9.4, 1.6, 29.38, FS, 0.4, 0.09, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 28px Georgia', grime: 0.05 });
  sign(B, 'STUDIO', 16.4, 1.6, 29.38, FS, 0.4, 0.09, { bg: '#d9d2c0', fg: '#2a2016', font: 'bold 28px Georgia', grime: 0.05 });
}

// the halls: two assistants' desks outside the boardroom, and the copier by the studio
function stations(floor, B, g) {
  // each has the core's wall behind it, with its files on it, and looks across at the boardroom's glass
  for (const [z, seed] of [[17.4, 1970], [21.7, 1971]]) {
    P.desk(B, g, 31.7, z, FW, { free: true, w: 1.7, d: 0.8, seed, dark: true });
    execChair(B, g, 30.75, z + 0.95, FE + 0.5);
    for (let k = 0; k < 4; k++) P.filing(B, g, 29.93, z - 0.63 + k * 0.42, FE, { h: 0.74, drawers: 2, mat: 'walnut_dark' });
  }
  P.copier(B, g, 19.55, 29.07, FN); P.bin(B, g, 20.3, 29.15);
  cupboardHide(floor, B, g, { id: 'e-supply', x: 21.1, z: 29.09, rot: FN }); // its paper
}
