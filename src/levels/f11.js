// People & Culture: reception, offices, the open office and the claims team at the back, a kitchen, records, training. Half way through
// a refit when everybody left: three offices on the east side are bare studs, and the three Wellbeing Conversation rooms off the
// south hall are walled up.
import { PEOPLE, CARD_SIGN, floorName } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep, takes } from '../game/save.js';
import { keyMat, plateMat } from '../game/keycolors.js';
import { note, readNote, paperMaterial, pickup, sign, tween, wait, takeIntoHand } from '../game/things.js';
import { heldModel } from '../game/viewmodel.js';
import { PROOF } from '../game/notes.js';
import { Builder } from '../world/builder.js';
import { coreDressing, emergency, tileHole, camPath, powerTroffers, cubeRowX, cubeDesksX } from './common.js';
import { cafeChair, roundTable } from './lobbywing.js';
import { jamDoor } from './jam.js';
import { mulberry32, clamp, easeInOut } from '../util.js';
import { boarded, brokenOut } from './patch.js';
import { STAIRS } from '../world/mapdraw.js';
import { lockerHide, cupboardHide, wardrobeHide } from './hideouts.js';
import { hide, outline } from '../game/hiding.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 3.2;
const SUB = 5;

defineMat('crowbar', () => new THREE.MeshStandardMaterial({ color: 0x5e1410, roughness: 0.45, metalness: 0.6 }));
defineMat('hardhat', () => new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4 }));
defineMat('hardhat_w', () => new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.4 }));
defineMat('blueprint', () => new THREE.MeshStandardMaterial({ color: 0x3a5a8a, roughness: 0.85, side: THREE.DoubleSide }));
defineMat('trashbag', () => new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.25, metalness: 0.1 }));
defineMat('cord', () => new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }));
defineMat('cord_orange', () => new THREE.MeshStandardMaterial({ color: 0x9a4a12, roughness: 0.6 }));
defineMat('gypsum', () => new THREE.MeshStandardMaterial({ color: 0xb4afa3, roughness: 1 }));
defineMat('gypsum_dust', () => new THREE.MeshStandardMaterial({ color: 0xcac6bc, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }));
defineMat('strap', () => new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.8 }));
defineMat('ringlight_off', () => new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 }));

// the three closed-in rooms: patch cell in the z = WCZ wall, room spans x0..x1. The claims team's wall is behind them, so they have
// no windows
const WC = [
  { n: 1, cx: 10, x0: 8.6, x1: 12.4 },
  { n: 2, cx: 14, x0: 12.6, x1: 16.4 },
  { n: 3, cx: 18, x0: 16.6, x1: 20.4, broken: true },
];
const WCZ = 26, WCE = WCZ + 5; // (WCE: their back wall)
// one tile off the ceiling, lying on the floor: its face, a board's thickness of edge
function fallenTile(B, x, z, ry) {
  const q = new THREE.PlaneGeometry(0.47, 0.47); q.rotateX(-Math.PI / 2); const uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, 0.03 + uv.getX(i) * 0.44, 0.03 + uv.getY(i) * 0.44);
  B.box('gypsum', x, 0.002, z, 0.47, 0.012, 0.47, ry); B.geo('ce_tile_dirty', q, x, 0.0175, z, ry);
}
const HOLES = [[14, 9], [25, 9], [15, 20], [6, 25], [22, 33], [31, 31], [6, 34], [40, 25]];
// the ceiling's own lights. DEAD never come on again; LIT do, with the power
const DEAD = [[3.5, 4.5], [9.5, 4.5], [15.5, 2.5], [21.5, 2.5], [33.5, 4.5], [39.5, 2.5], [44.5, 7.5], [3.5, 7.9], [13.5, 7.9], [33.5, 8.5], [5, 9.6], [8, 9.6], [5, 13.4], [11, 13.4], [8, 16.6], [5, 19.9], [11, 19.9], [21.5, 9.5], [31.2, 14.5], [31.2, 22.5],
  [3.5, 25], [10.5, 25], [22.5, 25], [34.5, 25], [45, 25], [27.4, 29.5], [34, 31.8], [43.5, 29.5], [35.5, 34.5], [40, 40.5], [44.5, 34.5], [10.5, 33.5], [28, 33.5], [10, 36.1], [16, 36.1], [25, 36.1], [13, 38.9], [22, 38.9], [28, 38.9], [10, 41.2], [22.5, 41.2], [3.5, 36.5]];
const LIT = [[24.5, 2.5], [27.8, 9.5, 'dying'], [9, 7.9], [11, 9.6, 'dying'], [8, 13.4], [15.6, 17.5], [5, 16.6, 'blink'], [31.2, 8.5], [31.2, 19, 'dying'], [41.5, 5.6], [16.5, 25, 'dying'], [28, 25], [24.6, 29.9], [36.5, 28.6, 'dying'], [40, 36.5], [35.5, 40.5, 'blink'], [16.5, 33.5], [13, 36.1, 'dying'], [22, 36.1], [16, 41.2], [3.2, 40.5, 'dying']];

function blindsMat() {
  const t = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#3b3a36'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { const gr = c.createLinearGradient(0, y, 0, y + 8); gr.addColorStop(0, '#b9b4a6'); gr.addColorStop(0.7, '#8d897e'); gr.addColorStop(1, '#3b3a36'); c.fillStyle = gr; c.fillRect(0, y, w, 7); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
}

export const f11 = {
  level: PEOPLE, name: floorName(PEOPLE), H, reverb: 'office', wet: 0.34, lightningMul: 0.85,
  // the building's two lower storeys run on past the tower at the back: this one over the lobby's back rooms and the loading dock
  map: { w: 48, h: 43 }, foot: [[0.4, 0.4, 47.6, 42.6]],
  walls: ['wall_office', 'wall_reno', 'wall_core', 'wall_rest', 'wall_reno_fin'],
  floors: ['fl_carpet', 'fl_conc', 'fl_vinyl', 'fl_tile', 'fl_carpet2', 'fl_stone'],
  surf: ['carpet', 'conc', 'tile', 'tile', 'carpet', 'tile'],
  ceils: ['ce_tile', 'ce_dark', 'ce_tile_dirty', 'ce_conc'],
  doorKind: 'wood',
  regions: [
    [18, 13, 29, 23, { wall: 2, ceil: 0 }],
    [18, 7, 35, 9, { floor: 4 }], [18, 10, 31, 12, { floor: 4 }], [19, 1, 29, 6, { floor: 4 }],                     // reception and the elevators
    [18, 10, 29, 12, { floor: 5 }], [22, 4, 26, 9, { floor: 5 }],                   // stone in front of the elevators, and from there to the desk
    [23, 18, 28, 22, { wall: 3, floor: 3, ceil: 0 }],
    [13, 1, 17, 5, { floor: 2 }],                                                   // copy and mail
    [37, 1, 46, 9, { floor: 4 }], [31, 1, 35, 5, { floor: 4 }],                     // conference, interviews
    [33, 11, 47, 22, { wall: 1, floor: 1, ceil: 1 }],                               // where they were building
    [8, WCZ, 20, WCE, { wall: 0, floor: 4, ceil: 2 }],
    [21, 27, 28, 31, { floor: 2 }],                                                 // the kitchen
    [33, 27, 39, 31, { floor: 2 }], [41, 27, 46, 31, { floor: 2 }],                 // records, supplies
    [33, 33, 46, 41, { floor: 4 }],                                                 // training
  ],
  skipCeil: (x, z, i, j) => i === 1 && j === 0 && HOLES.some(([a, b]) => a === x && b === z), // (one tile, a quarter of the square)
  amb: () => ({ room: 0.18 }),
  draw(m) {
    m.perimeter('W');
    m.core(PEOPLE);
    // north: two offices, copy and mail, reception open to the elevators, the interview room, the conference room
    m.hline(1, 18, 6); m.vline(6, 1, 5); m.vline(12, 1, 5); m.vline(18, 1, 5);
    m.set(4, 6, 'a'); m.set(10, 6, 'b'); m.set(16, 6, 'c');
    m.vline(30, 1, 5); m.hline(30, 36, 6); m.set(30, 4, 'd'); m.vline(36, 1, 9); m.set(36, 8, 'g');
    // west: the open office, and the wall between it and the south hall
    m.hline(1, 15, 23); m.set(0, 23, '#');
    cubeRowX(m, 3, 12, 11); cubeRowX(m, 3, 12, 18);
    // east: three more offices being framed when the work stopped, sheets across the two ways in
    m.hline(32, 46, 10); m.set(47, 10, '#'); m.set(38, 10, 'n'); m.vline(32, 10, 23); m.hline(32, 46, 23); m.set(47, 23, '#');
    m.vline(41, 11, 22, 'f'); m.hline(42, 46, 14, 'f'); m.hline(42, 46, 18, 'f'); m.set(41, 12, '.'); m.set(41, 16, '.'); m.set(41, 21, '.');
    for (const z of [13, 14]) m.set(32, z, 'q'); for (const x of [37, 38]) m.set(x, 23, 'q');
    // south of the hall: the Wellbeing Conversation rooms, closed in; the kitchen; records, supplies and the training room
    m.hline(8, 29, WCZ); m.hline(8, 20, WCE); for (const x of [8, 12, 16, 20]) m.vline(x, WCZ, WCE); m.vline(29, WCZ, WCE);
    m.set(10, WCZ, 'h'); m.set(14, WCZ, 'i'); m.set(18, WCZ, 'j'); m.set(24, WCZ, '.'); m.set(25, WCZ, '.');
    m.hline(32, 46, 26); m.set(47, 26, '#'); m.vline(32, 26, 41); m.hline(32, 46, 32); m.set(47, 32, '#'); m.vline(40, 26, 32);
    m.set(36, 26, 'l'); m.set(43, 26, 't'); m.set(36, 32, 'm'); m.set(32, 37, 'u');
    // the claims team, along the back
    cubeRowX(m, 8, 17, 37); cubeRowX(m, 20, 29, 37);
    m.stairB();
  },
  doors: {
    h: { skip: true }, i: { skip: true }, j: { skip: true },
    a: {}, b: {}, c: {}, d: { lite: true }, g: { lite: true }, n: {}, l: {}, t: {}, m: {}, u: { lite: true },
  },
  build(floor, B, g) {
    const r = mulberry32(1111);
    coreDressing(floor, B, g, { seed: 11 });
    // ---------------- reception: the desk faces the elevators, the company's name on its front, and somewhere to wait beside it ----------------
    for (const [x, s] of [[23.4, 5], [25.6, 9]]) { P.desk(B, g, x, 3.35, FN, { w: 2.1, d: 0.8, seed: s, dark: true, free: true }); P.chair(B, g, x + (s - 7) * 0.12, 2.4, FS + (s - 7) * 0.2, { seed: s }); }
    B.box('desk_dark', 24.5, 0, 3.84, 4.6, 1.06, 0.06); B.box('walnut_dark', 24.5, 1.06, 3.76, 4.7, 0.045, 0.34); for (const s of [-1, 1]) B.box('desk_dark', 24.5 + s * 2.27, 0, 3.4, 0.06, 1.06, 0.84);
    g.rasterBox(22.15, 3.6, 26.85, 3.95, 1.1); for (const s of [-1, 1]) g.rasterBox(24.5 + s * 2.27 - 0.1, 2.95, 24.5 + s * 2.27 + 0.1, 3.9, 1.1);
    sign(B, 'HAVERLY  ·  PEOPLE & CULTURE', 24.5, 0.62, 3.878, 0, 3.0, 0.22, { bg: '#26201a', fg: '#d8d2c2', font: 'bold 30px Arial' });
    B.box('fl_carpet_exec', 20.5, 0.002, 3.3, 3.2, 0.004, 3.8);
    P.couch(B, g, 19.05, 3.3, FE, { w: 2.4 }); lowTable(B, g, 20.55, 3.3, 0.7, 1.2); P.lobbyPot(B, g, 19.1, 1.15, { r0: 0.26, h: 0.56, seed: 61, kind: 's' });
    P.papers(B, 20.55, 3.2, { n: 3, seed: 12, spread: 0.35, y: 0.392 });
    P.frame(B, 18.62, 1.65, 4.9, FE, 0.5, 0.7, 'team');
    // two armchairs close the seating off from the hall, and planters stand in line with the walls either side: the way in is between them
    for (const x of [20.0, 21.15]) P.couch(B, g, x, 5.32, FN, { w: 0.98 });
    P.planterBox(B, g, 20.2, 6.02, 0, { w: 3.1, d: 0.5, h: 0.62, seed: 63, plants: 'sw.sws' }); P.planterBox(B, g, 28.75, 6.02, 0, { w: 2.9, d: 0.5, h: 0.62, seed: 66, plants: 'w.sw' });
    wardrobeHide(floor, B, g, { id: 'p-visitors', x: 30.08, z: 1.75, rot: FW }); P.cooler(B, g, 30.15, 2.9);
    // brass where the stone meets the carpet
    for (const x of [22, 27]) B.box('brass', x, 0.001, 7.0, 0.03, 0.004, 6.0); for (const [a, b] of [[18.0, 22], [27, 30]]) B.box('brass', (a + b) / 2, 0.001, 10, b - a, 0.004, 0.03); for (const x of [18, 30]) B.box('brass', x, 0.001, 11.7, 0.03, 0.004, 3.4);
    // the wall beside the elevators: the company's name, and a bench under it between two pots
    sign(B, 'HAVERLY', 21.2, 1.92, 13.38, FS, 1.7, 0.3, { bg: '#26201a', fg: '#d8d2c2', font: 'bold 60px Arial' }); sign(B, 'PEOPLE & CULTURE', 21.2, 1.66, 13.38, FS, 1.7, 0.14, { bg: '#26201a', fg: '#d8d2c2', font: 'bold 44px Arial' });
    P.slatBench(B, g, 21.2, 13.14, FN, { w: 1.9 }); for (const [x, s] of [[19.85, 67], [22.55, 68]]) P.lobbyPot(B, g, x, 13.1, { r0: 0.24, h: 0.52, seed: s, kind: s === 67 ? 's' : 'w' });
    // ---------------- two offices: one as it was, one packed up ----------------
    plateBy(B, 5.35, 6.612, 0, 'R. HOLLIS', 'DIRECTOR, PEOPLE');
    P.desk(B, g, 3.6, 2.7, FN, { w: 1.8, d: 0.8, seed: 41, dark: true, free: true }); P.chair(B, g, 3.5, 1.75, FS + 0.2, { seed: 41 });
    for (const x of [3.1, 4.2]) P.chair(B, g, x, 3.75, FN + (x - 3.6) * 0.3, { seed: x * 10 | 0 });
    P.bookshelf(B, g, 6.19, 2.4, FW, { w: 1.8, h: 2.0, d: 0.4, seed: 43, mat: 'walnut', fill: 0.85 }); wardrobeHide(floor, B, g, { id: 'p-coats', x: 6.08, z: 4.3, rot: FW });
    P.plant(B, g, 1.0, 1.0, { seed: 44 }); P.frame(B, 1.9, 1.6, 6.38, 0, 0.6, 0.84, 'art2');
    plateBy(B, 11.35, 6.612, 0, '', 'EMPLOYEE RELATIONS');
    P.desk(B, g, 9.5, 2.7, FN, { w: 1.8, d: 0.8, seed: 51, dark: true, clutter: false, monitor: false, free: true }); P.chair(B, g, 9.5, 1.95, FS, { seed: 51 });
    P.boxes(B, g, 11.7, 1.25, { n: 4, seed: 1115, spread: 0.4 }); P.boxes(B, null, 9.3, 2.75, { n: 1, seed: 1117, coll: false, y: 0.76 });
    P.bookshelf(B, g, 6.81, 2.4, FE, { w: 1.8, h: 2.0, d: 0.4, seed: 53, mat: 'walnut', fill: 0.12 }); P.filing(B, g, 6.91, 4.1, FE, { h: 1.3 }); P.filing(B, g, 6.91, 4.52, FE, { h: 1.3 });
    // ---------------- copy and mail ----------------
    plateBy(B, 17.35, 6.612, 0, '', 'COPY  ·  MAIL');
    mailWall(B, g, 12.61, 2.9, r);
    P.copier(B, g, 18.08, 1.7, FW); P.copier(B, g, 18.08, 2.95, FW); P.bookshelf(B, g, 18.18, 4.5, FW, { w: 1.4, h: 2.0, d: 0.42, seed: 55, fill: 0.9 });
    P.table(B, g, 15.3, 1.05, 0, { w: 2.0, d: 0.7, mat: 'laminate' }); P.papers(B, 15.2, 1.05, { n: 5, seed: 56, spread: 0.7, y: 0.742 }); P.bin(B, g, 13.9, 0.95);
    cupboardHide(floor, B, g, { id: 'p-paper', x: 13.4, z: 6.11, rot: FN });
    // ---------------- interviews: one chair this side, two that side ----------------
    plateBy(B, 30.388, 5.35, FE, '', 'INTERVIEWS');
    P.table(B, g, 33.5, 2.9, 0, { w: 1.8, d: 0.9 }); P.chair(B, g, 33.5, 2.05, FS, { seed: 71 }); for (const x of [33.0, 34.0]) P.chair(B, g, x, 3.75, FN + (x - 33.5) * 0.3, { seed: x });
    B.box('paper', 33.9, 0.74, 2.8, 0.12, 0.07, 0.1); B.box('paper', 33.9, 0.81, 2.8, 0.03, 0.025, 0.02); P.papers(B, 33.3, 3.1, { n: 2, seed: 72, spread: 0.2, y: 0.742 });
    P.frame(B, 36.38, 1.6, 3.0, FW, 0.7, 0.98, 'art1'); P.plant(B, g, 35.9, 1.05, { seed: 73 });
    // ---------------- the conference room ----------------
    plateBy(B, 36.388, 9.35, FE, '', 'CONFERENCE');
    P.table(B, g, 42, 4.4, 0, { w: 6.4, d: 1.5, chairs: 1, seed: 74 }); P.chair(B, g, 38.25, 4.4, FE, { seed: 75 });
    B.box('plastic_dark', 36.66, 1.15, 4.4, 0.06, 0.95, 1.65); B.box('screen_off', 36.695, 1.18, 4.4, 0.006, 0.88, 1.58); B.box('steel_dark', 36.62, 1.4, 4.4, 0.04, 0.4, 0.5);
    P.whiteboard(B, 42.6, 1.0, 10.38, 0, 2.4, 1.1); wardrobeHide(floor, B, g, { id: 'p-meeting', x: 40.4, z: 10.08, rot: FN });
    B.box('walnut_dark', 45.6, 0, 10.14, 2.2, 0.78, 0.46); for (let i = 0; i < 4; i++) { B.box('walnut', 44.79 + i * 0.54, 0.05, 9.904, 0.52, 0.68, 0.012); B.box('brass', 44.79 + i * 0.54 + (i % 2 ? -0.2 : 0.2), 0.45, 9.89, 0.02, 0.1, 0.016); } g.rasterBox(44.5, 9.88, 46.7, 10.4, 0.8);
    B.cyl('steel', 45.1, 0.92, 10.15, 0.07, 0.08, 0.28, 12); for (let i = 0; i < 5; i++) B.cyl('mug', 45.5 + (i % 3) * 0.12, 0.83, 10.08 + Math.floor(i / 3) * 0.14, 0.04, 0.035, 0.1, 10);
    // ---------------- the open office: twelve desks, back to back ----------------
    cubeDesksX(B, g, 3, 12, 11, { seed: 1121, cb: packed([1, 4, 5]) }); cubeDesksX(B, g, 3, 12, 18, { seed: 1122, cb: packed([2, 3, 6]) });
    // along the core: the staff files, a row of fireproof cabinets with one gone from it (jam.js). The week's figures over them
    P.frame(B, 18.38, 1.95, 15.6, FW, 0.5, 0.7, 'index');
    // the south wall: low shelves, and where the coats went
    P.bookshelf(B, g, 2.4, 23.18, FN, { w: 2.0, h: 1.2, d: 0.42, seed: 1124, fill: 0.7 }); P.bookshelf(B, g, 4.5, 23.18, FN, { w: 2.0, h: 1.2, d: 0.42, seed: 1125, fill: 0.5 });
    wardrobeHide(floor, B, g, { id: 'p-hall', x: 8.2, z: 23.08, rot: FN, mat: 'laminate', handle: 'steel' }); P.plant(B, g, 9.4, 23.05, { seed: 1126 }); P.plant(B, g, 15.4, 23.05, { seed: 1127 });
    P.whiteboard(B, 12.4, 1.0, 23.38, 0, 2.4, 1.1);
    P.papers(B, 14.6, 15.0, { n: 7, seed: 1120, spread: 2.2 });
    // ---------------- the offices they were building ----------------
    siteWork(floor, B, g, r);
    buildCrowbar(floor);
    // ---------------- the south hall and the closed-in rooms ----------------
    sign(B, 'WELLBEING CONVERSATIONS', 14.5, 2.3, WCZ + 0.38, FS, 1.6, 0.12, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 24px Arial' });
    for (const wc of WC) buildWC(floor, B, g, wc, r);
    note(floor, 'f11_evac', 19.2, 1.5, 24.02, { flat: false, ry: 0, w: 0.56, h: 0.46 });
    P.plant(B, g, 46.9, 24.05, { seed: 81 }); P.plant(B, g, 1.1, 24.0, { seed: 82 }); P.slatBench(B, g, 1.05, 25.1, FE, { w: 1.2 });
    cupboardHide(floor, B, g, { id: 'p-cleaner', x: 3.3, z: 23.9, rot: FS }); // the cleaner's, by the stairs
    P.frame(B, 9.0, 1.6, 23.62, FS, 0.6, 0.84, 'art3'); P.frame(B, 12.0, 1.6, 23.62, FS, 0.6, 0.84, 'art1'); for (const [z, k] of [[16.4, 'art2'], [20.4, 'art1']]) P.frame(B, 29.62, 1.6, z, FE, 0.6, 0.84, k);
    // ---------------- the kitchen: everything along the one wall, tables in front, open to the claims team ----------------
    P.fridge(B, g, 29.03, 27.15, FW); P.counter(B, g, 29.09, 29.35, FW, { w: 3.0 }); wallCupboards(B, 29.2, 29.35, 3.0);
    P.vending(B, g, 21.02, 27.6, FE); P.cooler(B, g, 20.85, 28.5); P.bin(B, g, 20.85, 29.0);
    for (const [x, z, s] of [[24.6, 28.6, 3], [24.6, 31.1, 8]]) { roundTable(B, g, x, z, 0.5); P.tableChairs(B, g, x, z, { n: 4, seed: s, start: Math.PI / 4, chair: (b, gr, cx, cz, ry) => cafeChair(b, gr, cx, cz, ry, 'fabric_blue') }); }
    B.cyl('mug', 24.75, 0.79, 28.45, 0.04, 0.035, 0.1, 10); P.papers(B, 24.5, 31.2, { n: 1, seed: 9, spread: 0.1, y: 0.742 });
    sign(B, 'KITCHEN', 23.2, 1.6, WCZ + 0.38, FS, 0.5, 0.13, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 34px Arial' });
    // ---------------- staff records: shelves either side of a straight way through ----------------
    plateBy(B, 37.35, 26.388, FS, '', 'STAFF RECORDS'); plateBy(B, 37.35, 32.612, 0, '', 'STAFF RECORDS');
    P.stackShelf(B, g, 34.55, 29.5, Math.PI / 2, { len: 4, seed: 1131 }); P.stackShelf(B, g, 38.3, 29.5, Math.PI / 2, { len: 4, seed: 1132 });
    P.bookshelf(B, g, 32.81, 29.5, FE, { w: 4.4, h: 2.3, d: 0.4, seed: 1133, fill: 0.9 });
    P.filing(B, g, 40.09, 27.6, FW, { h: 1.35 }); P.filing(B, g, 40.09, 28.02, FW, { h: 1.35 }); P.filing(B, g, 40.09, 28.44, FW, { h: 1.35 });
    P.papers(B, 36.6, 30.6, { n: 9, seed: 1134, spread: 1.0 });
    // ---------------- supplies ----------------
    plateBy(B, 44.55, 26.388, FS, '', 'SUPPLIES');
    P.bookshelf(B, g, 40.81, 28.0, FE, { w: 2.0, h: 2.1, d: 0.4, seed: 1135, fill: 0.8 }); P.bookshelf(B, g, 40.81, 30.4, FE, { w: 2.0, h: 2.1, d: 0.4, seed: 1136, fill: 0.7 });
    P.bookshelf(B, g, 43.0, 32.19, FN, { w: 2.0, h: 2.1, d: 0.4, seed: 1137, fill: 0.6 }); cupboardHide(floor, B, g, { id: 'p-supply', x: 45.2, z: 32.11, rot: FN });
    for (let i = 0; i < 2; i++) chairStack(B, g, 46.9 - 0.05, 27.1 + i * 0.7, r); P.boxes(B, g, 46.6, 30.0, { n: 4, seed: 1138, spread: 0.4, ry: Math.PI / 2 });
    // ---------------- the training room: rows of chairs facing the screen ----------------
    plateBy(B, 32.388, 38.55, FE, '', 'TRAINING');
    const tr = mulberry32(1150);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 6; k++) { if (k === 3 && row === 2 || row === 0 && k === 4) continue; cafeChair(B, g, 36.2 + row * 1.25, 34.5 + k * 0.95 + (k > 2 ? 0.75 : 0), FE + (tr() - 0.5) * 0.14, 'fabric_blue'); }
    projector(floor, B, g, 37.55);
    P.desk(B, g, 45.4, 34.6, FE, { w: 1.5, d: 0.7, seed: 1151, free: true }); P.chair(B, g, 46.2, 34.7, FW, { seed: 1152 });
    P.table(B, g, 34.3, 42.05, 0, { w: 2.0, d: 0.6, mat: 'laminate' }); for (let i = 0; i < 3; i++) B.box('paper', 33.7 + i * 0.5, 0.74, 42.05, 0.22, 0.05 + i * 0.03, 0.3);
    P.whiteboard(B, 41.4, 1.0, 32.62, FS, 2.4, 1.1); for (const z of [33.15, 33.9]) chairStack(B, g, 32.95, z, tr);
    // ---------------- the claims team ----------------
    cubeDesksX(B, g, 8, 17, 37, { seed: 1141, cb: packed([1, 3, 4, 6]) }); cubeDesksX(B, g, 20, 29, 37, { seed: 1142, cb: packed([2, 3, 5, 6]) });
    sign(B, 'CLAIMS SUPPORT', 14.5, 2.2, 31.62, 0, 1.4, 0.16, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 30px Arial' });
    P.copier(B, g, 10.0, 31.92, FS); P.bookshelf(B, g, 12.0, 31.81, FS, { w: 2.0, h: 1.3, d: 0.4, seed: 1143, fill: 0.7 }); P.whiteboard(B, 17.6, 1.0, 31.62, FS, 2.4, 1.1);
    for (let i = 0; i < 3; i++) P.filing(B, g, 32.09, 39.4 + i * 0.42, FW, { h: 1.35 }); P.plant(B, g, 32.0, 41.9, { seed: 83 });
    wardrobeHide(floor, B, g, { id: 'p-claims', x: 32.08, z: 34.2, rot: FW, mat: 'laminate', handle: 'steel' });
    P.papers(B, 18.6, 35.6, { n: 6, seed: 1144, spread: 1.6 });
    // by the west windows, where they ate lunch: a couch under the window, one against the stairwell's wall, a low table between
    B.box('fl_carpet_exec', 3.3, 0.002, 38.5, 4.2, 0.004, 3.8);
    P.couch(B, g, 1.03, 39.0, FE, { w: 2.2 }); P.couch(B, g, 3.5, 36.03, FS, { w: 2.2 }); lowTable(B, g, 3.2, 38.6, 1.2, 1.2); P.lobbyPot(B, g, 1.2, 41.7, { r0: 0.28, h: 0.62, seed: 64, kind: 's' }); P.lobbyPot(B, g, 1.2, 36.3, { r0: 0.22, h: 0.4, seed: 65, kind: 'w' });
    P.papers(B, 3.2, 38.6, { n: 3, seed: 14, spread: 0.4, y: 0.392 }); P.fallenLeaves(B, 1.9, 41.0, { n: 6, seed: 33, w: 0.8, d: 0.6 });
    // what holds the stair doors shut (jam.js)
    floor.jams = Object.fromEntries(STAIRS.map((st) => [st.id, jamDoor(floor, g, st)]));
    // ---------------- lights: the ceiling's own, a few of which still come on ----------------
    // (each in two tiles of the grid, the long way along z)
    const inGrid = ([x, z, f]) => [Math.floor(x * 2) / 2 + 0.25, Math.round(z * 2) / 2, f];
    for (const q of DEAD) { const [x, z] = inGrid(q); P.troffer(B, x, H, z, { fit: true }); }
    powerTroffers(floor, B, LIT.map(inGrid), { fit: true });
    for (const wc of WC) P.troffer(B, wc.cx + 0.25, H, 29.0, { fit: true });
    emergency(floor, B, 46.95, 2.5, 25.6, FW, { dist: 9, flicker: 'dying', intensity: 0.9 }); emergency(floor, B, 6.5, 2.5, 23.9, 0, { dist: 9, intensity: 0.9 });
    // a tile down here and there, where something's leaked
    for (const [cx, cz] of HOLES) tileHole(floor, B, cx + 0.5, cz, { void: true, s: 0.5, cut: false });
    for (const [cx, cz] of HOLES) fallenTile(B, cx + 0.55 + r() * 0.3, cz + 0.1 + r() * 0.3, r() * 0.8);
  },
  afterBuild(floor) {
    for (const wc of WC) wc.seal && wc.seal();
    floor.grid.buildNav(0.3);
    keep('f11.rooms', {
      save: () => ({ open: WC.filter((w) => w.isOpen && !w.broken).map((w) => w.n), knocked: !!floor.knockedBack, hurt: Object.fromEntries(WC.filter((w) => w.hurt).map((w) => [w.n, w.hurt()])) }),
      load(v) { floor.knockedBack = v.knocked; for (const w of WC) if (w.mend) w.mend(v.open.includes(w.n) ? [1, 3] : (v.hurt && v.hurt[w.n]) || [0, 0]); floor.grid.buildNav(0.3); }, // (runs saved before you did it by hand have no `hurt`)
      after() { for (const q of Object.values(floor.jams)) q.put(); },
    });
  },
  onDoorPried(floor, st = STAIRS[0]) {
    // the stairwell pulls the air: every sheet on the floor breathes in once
    const f = floor || G.world.floors.get(PEOPLE);
    if (f.jams && f.jams[st.id]) f.jams[st.id].free();
    for (const d of f.drapes || []) for (const s of d.sheets) {
      const m = (s.a0 + s.a1) / 2, x = s.ax ? m : s.c, z = s.ax ? s.c : m;
      // sheets lean toward the open door
      wait(Math.hypot(x - st.doorX, z - st.doorZ) * 0.03, () => d.gust(s, Math.sign((s.ax ? st.doorZ : st.doorX) - s.c || 1)));
    }
  },
};

// ---------------- the rooms ----------------
function buildWC(floor, B, g, wc, r) {
  const y = floor.y, X = wc.cx + 0.5, zc = WCZ + 0.5;
  const dh = g.doorH;
  // room plate beside a door that isn't there any more
  sign(B, 'WC-' + wc.n, X + 0.85, 1.55, WCZ + 0.38, FS, 0.2, 0.12, { bg: '#c9c4b4', fg: '#222', font: 'bold 34px Arial' });
  B.box('plastic_dark', X + 0.85, 1.48, WCZ + 0.392, 0.24, 0.16, 0.012);
  // inside: a blind down over the far wall, as if there were a window behind it, and a chair facing a screen
  const bm = blindsMat();
  bm.map.repeat.set(1, 3.4);
  B.plane(bm, (wc.x0 + wc.x1) / 2, 1.7, WCE + 0.39, wc.x1 - wc.x0 - 0.1, 1.72, FS);
  const cz = WCZ + 3.2, tz = WCZ + 4.55;
  P.table(B, g, X, tz, 0, { w: 1.0, d: 0.5, mat: 'desk_dark' });
  // monitor, facing the chair
  B.box('plastic_dark', X, 0.74, tz + 0.05, 0.22, 0.02, 0.16); B.box('plastic_dark', X, 0.76, tz + 0.08, 0.04, 0.12, 0.03);
  B.box('plastic_dark', X, 0.84, tz + 0.06, 0.6, 0.36, 0.035);
  const scr = canvasTex(256, 160, (c, w, h) => {
    c.fillStyle = wc.n === 2 ? '#0d0f10' : '#050505'; c.fillRect(0, 0, w, h);
    if (wc.n === 2) { c.fillStyle = 'rgba(200,205,200,0.55)'; c.font = '13px Arial'; c.textAlign = 'center'; c.fillText('PLEASE REMAIN SEATED', w / 2, h / 2 + 4); }
  });
  const scrM = new THREE.MeshStandardMaterial({ map: scr, roughness: 0.2, emissive: 0xffffff, emissiveMap: scr, emissiveIntensity: 0 });
  B.plane(scrM, X, 1.02, tz + 0.04, 0.56, 0.32, FS);
  if (wc.n === 2) floor.fixture({ x: X, y: 1.02, z: tz - 0.25, color: 0x9aa4ac, intensity: 0.5, dist: 2.4, on: () => G.flag('power'), flicker: 'steady', mat: scrM, matInt: 0.6 });
  // webcam on top, ring light behind
  B.box('plastic_dark', X, 1.2, tz + 0.06, 0.08, 0.04, 0.04); B.cyl('glass', X, 1.22, tz + 0.035, 0.012, 0.012, 0.01, 8, Math.PI / 2); B.box('led_cam', X + 0.03, 1.235, tz + 0.038, 0.006, 0.006, 0.004);
  // ring light on a stand behind the monitor
  if (!wc.broken) {
    B.cyl('steel_dark', X, 0.8, tz + 0.5, 0.012, 0.012, 1.6, 6);
    B.geo('ringlight_off', new THREE.TorusGeometry(0.24, 0.025, 8, 28), X, 1.42, tz + 0.48, 0);
  } else {
    // knocked over
    B.push(X - 0.9, 0.03, tz - 0.2, 0.7, 0, Math.PI / 2 - 0.05); B.cyl('steel_dark', 0, 0.8, 0, 0.012, 0.012, 1.6, 6); B.pop();
    B.geo('ringlight_off', new THREE.TorusGeometry(0.24, 0.025, 8, 28).rotateX(Math.PI / 2), X - 1.5, 0.03, tz - 1.0, 0);
    for (let i = 0; i < 14; i++) B.box('glass_int', X - 1.5 + (r() - 0.5) * 0.8, 0.003, tz - 1.0 + (r() - 0.5) * 0.8, 0.03, 0.003, 0.02, r() * 6);
  }
  B.box('paper', X - 0.3, 0.74, tz - 0.05, 0.12, 0.07, 0.1); B.box('paper', X - 0.3, 0.81, tz - 0.05, 0.03, 0.025, 0.02); // tissues
  // the chair, with straps on the arms
  if (!wc.broken) {
    P.chair(B, g, X, cz, FS, { seed: wc.n * 7 });
    for (const s of [-1, 1]) { B.box('strap', X + s * 0.26, 0.6, cz - 0.05, 0.06, 0.035, 0.07); if (wc.n === 2) B.box('strap', X + s * 0.26, 0.565, cz - 0.05, 0.07, 0.01, 0.075); }
  } else {
    B.push(X + 0.5, 0, cz + 0.4, 1.9, 0, Math.PI / 2); B.box('chair', 0, 0.25, 0, 0.5, 0.08, 0.5); B.box('chair', 0, 0.3, 0.22, 0.48, 0.55, 0.06); B.pop();
    g.rasterBox(X + 0.2, cz + 0.1, X + 0.8, cz + 0.7, 0.55, { occ: false }); // the chair on its side
    for (let i = 0; i < 2; i++) B.box('strap', X + 0.1 + i * 0.6, 0.005, cz - 0.4 + i * 0.3, 0.06, 0.006, 0.28, r() * 3); // cut through
  }
  // notes
  if (wc.n === 1) note(floor, 'f11_cred', X + 0.24, 0.72, tz + 0.02, { flat: false, ry: FS });
  if (wc.n === 2) {
    // the record of what they did to whoever sat here. It's what you came for, so it's not a note like the others: a folder with a
    // red spine and tab, and you take it with you (then you look at what you've got)
    const file = pickup(floor, {
      id: PROOF.id, name: PROOF.name, desc: PROOF.desc, x: X + 0.03, y: 0.743, z: tz - 0.12, radius: 0.2, reach: 1.9,
      build(grp) {
        const f = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); f.add(m); return m; }; f.rotation.y = Math.PI + 0.1; grp.add(f);
        const card = new THREE.MeshStandardMaterial({ color: 0xa98752, roughness: 0.9 }), red = new THREE.MeshStandardMaterial({ color: 0x8e1d14, roughness: 0.8 });
        add(new THREE.BoxGeometry(0.245, 0.003, 0.325), card, 0, 0.0015, 0); add(new THREE.BoxGeometry(0.022, 0.0042, 0.3252), red, -0.1116, 0.0021, 0); add(new THREE.BoxGeometry(0.03, 0.002, 0.085), red, 0.135, 0.0015, -0.085);
        add(new THREE.PlaneGeometry(0.2, 0.283), paperMaterial('f11_transcript'), 0.012, 0.0042, 0).rotation.x = -Math.PI / 2;
        add(new THREE.BoxGeometry(0.05, 0.004, 0.012), M('steel'), 0.012, 0.006, -0.139);
      },
      onTake() { G.setFlag('proof'); wait(0.25, () => { if (G.state === 'play') readNote('f11_transcript'); }); },
    });
    file.verb = 'Take the session file';
    // somebody's card, taken off them with the rest: on its lanyard, on the desk in front of the screen. It opens the executive floor
    pickup(floor, {
      id: 'card2', name: 'Blue access card', desc: 'On a lanyard. Executive · Floor ' + CARD_SIGN,
      x: X + 0.3, y: 0.743, z: tz - 0.12, radius: 0.16, reach: 1.7,
      build(grp) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.003, 0.086), keyMat('card2')); c.rotation.y = 0.35; grp.add(c);
        const cf = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.084), plateMat('card2', 0.052, 0.084, CARD_SIGN)); cf.rotation.order = 'YXZ'; cf.rotation.set(-Math.PI / 2, 0.35, 0); cf.position.y = 0.0019; grp.add(cf);
        // the ribbon, dropped in a loop
        const at = [[0.014, 0.045], [0.05, 0.09], [0.03, 0.15], [-0.06, 0.17], [-0.13, 0.12], [-0.1, 0.05], [-0.03, 0.05]].map(([a, b]) => new THREE.Vector3(a, 0.003, b));
        const rb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at, true), 40, 0.004, 5, true), M('strap')); rb.scale.y = 0.4; grp.add(rb);
      },
    });
  }
  // the way out of here for one of them, left where they sat
  if (wc.n === 3) note(floor, 'f8_letter', X + 0.2, 0.745, tz - 0.12, { ry: 0.25 });
  // ---------------- the way in, boarded over (patch.js) ----------------
  const subs = [];
  for (let i = 0; i < SUB; i++) subs.push(g.si(wc.cx * SUB + i, WCZ * SUB + 2));
  wc.seal = () => {
    if (wc.broken) { wc.isOpen = true; brokenOut(floor, wc, X, zc); return; }
    for (const k of subs) { g.mv[k] = 1; g.lo0[k] = 0; g.hi0[k] = H; g.ol0[k] = 0; g.oh0[k] = H; }
  };
  wc.open = () => { for (const k of subs) { g.mv[k] = 0; g.lo0[k] = dh; g.hi0[k] = H; g.ol0[k] = dh; g.oh0[k] = H; } };
  if (wc.broken) { wc.open(); return; }
  boarded(floor, wc, X, zc, {
    knock(wp) {
      G.audio.play('knock', { pos: wp, vol: 0.5, rev: 0.6 });
      G.noise(wp.x, wp.y, wp.z, 6, 'knock');
      G.player.shake = Math.max(G.player.shake, 0.003);
      if (floor.knockedBack) return;
      floor.knockedBack = true;
      // something on the other side of WC-2 knocks back. Once.
      wait(1.9, () => G.audio.play('knock', { pos: { x: 14.5, y: y + 0.9, z: WCZ + 3.2 }, vol: 0.32, rev: 1.2, occl: 0.5 }));
    },
  });
}

// ---------------- where they were building ----------------
// a big bare room over the old claims floor, three offices framed down its window side, the ceiling's tiles out. The first of the
// three has the contractor's table in it
function siteWork(floor, B, g, r) {
  const X0 = 32.6, X1 = 47.4, Z0 = 10.6, Z1 = 23.4;
  sign(B, 'BUILDING PERMIT', 32.388, 1.62, 12.0, FE, 0.42, 0.56, { bg: '#a39e8e', fg: '#111', lines: ['CITY OF \u2014', 'BUILDING PERMIT', 'INTERIOR ALT.', 'FLOOR ' + floorName(PEOPLE), 'KESSLER & DAUGHTERS', 'PERMIT # 23-0417'], font: 'bold 18px Arial' });
  sign(B, 'HARD HAT AREA', 32.388, 1.62, 15.75, FE, 0.5, 0.32, { bg: '#c9a227', fg: '#111', lines: ['HARD HAT', 'AREA'], font: 'bold 26px Arial' }); sign(B, 'HARD HAT AREA', 36.1, 1.62, 23.612, 0, 0.5, 0.32, { bg: '#c9a227', fg: '#111', lines: ['HARD HAT', 'AREA'], font: 'bold 26px Arial' });
  // the ceiling's grid, most of its tiles out
  for (let x = X0 + 0.6; x < X1; x += 1.2) B.box('frame_light', x, H - 0.02, (Z0 + Z1) / 2, 0.024, 0.025, Z1 - Z0); for (let z = Z0 + 0.6; z < Z1; z += 0.6) B.box('frame_light', (X0 + X1) / 2, H - 0.021, z, X1 - X0, 0.024, 0.022);
  const left = new Set(); for (let i = 0; i < 20; i++) { const a = Math.floor(r() * 11), c = Math.floor(r() * 20), k = a * 50 + c; if (left.has(k)) continue; left.add(k); B.box(r() < 0.5 ? 'ce_tile' : 'ce_tile_dirty', X0 + 1.2 + a * 1.2, H - 0.004, Z0 + 0.9 + c * 0.6, 1.17, 0.012, 0.57); }
  for (const [x, z] of [[36.8, 13.2], [38.4, 18.9], [43.6, 19.9]]) for (let i = 0; i < 4; i++) { const a = x + r() * 0.1, c = z + r() * 0.1; B.pipe(i % 2 ? 'cord' : 'plastic_dark', [a, H, c], [a + (r() - 0.5) * 0.4, H - 0.4 - r() * 0.7, c + (r() - 0.5) * 0.4], 0.006, 3); }
  // the crew's lockers by the door through to the conference room, their cupboard, board stood ready along the wall
  P.lockers(B, g, 34.0, Z0 + 0.26, FS, { n: 4 }); lockerHide(floor, B, g, { id: 'p-lockers', x: 35.07, z: Z0 + 0.27, rot: FS });
  cupboardHide(floor, B, g, { id: 'p-site', x: X0 + 0.286, z: 21.4, rot: FE }); boardsHide(floor, B, g, X0, 17.0);
  // the scaffold stands under the part of the ceiling they were at
  P.scaffold(B, g, 38.6, 16.4, 0, { w: 2.4, d: 1.2, h: 1.9 }); hardHat(B, 39.4, 1.94, 16.6, 'hardhat_w', 0.6);
  for (let i = 0; i < 7; i++) B.box('steel', 38.5 + r() * 0.8, 1.945, 16.1 + r() * 0.6, 0.006, 0.006, 0.04, r() * 3);
  P.workLight(B, 36.6, 19.6, 1.75); floor.fixture({ x: 36.6, y: 1.6, z: 19.45, color: 0xfff0d8, intensity: 5, dist: 8, on: () => G.flag('power'), flicker: 'buzz' });
  cord(B, [[36.62, 1.05, 19.6], [36.62, 0.02, 19.62], [34.6, 0.01, 20.2], [33.9, 0.01, 22.5]]); strip(B, 33.9, 22.66, 0);
  // the bench they cut on: a door laid over two trestles; and what they'd swept up, bagged, by the way out
  P.sawhorse(B, g, 39.7, 20.2, 0); P.sawhorse(B, g, 39.7, 21.7, 0); B.box('door_wood', 39.7, 0.83, 20.95, 0.9, 0.045, 2.1); g.rasterBox(39.2, 19.9, 40.2, 22.0, 0.85, { occ: false });
  for (let i = 0; i < 5; i++) bag(B, g, 33.3 + (i % 3) * 0.64 + 0.9, 23.0 - Math.floor(i / 3) * 0.62, r); leanBoards(B, 40.3, Z1 - 0.04, FN);
  // the first of the new offices: their table, with the drawings on it and the week on the wall
  P.table(B, g, 44.4, Z0 + 0.5, 0, { w: 2.4, d: 0.9, mat: 'laminate' }); B.plane(M('blueprint'), 45.0, 0.745, Z0 + 0.5, 1.0, 0.7, 0.05, -Math.PI / 2);
  for (let i = 0; i < 4; i++) B.cyl('blueprint', 46.3 + i * 0.08, 0.4, Z0 + 0.14 + (i % 2) * 0.05, 0.035, 0.035, 0.8, 8);
  hardHat(B, 43.5, 0.74, Z0 + 0.3, 'hardhat', 0.3); B.cyl('steel', 45.5, 0.88, Z0 + 0.25, 0.045, 0.045, 0.28, 10); B.cyl('plastic_dark', 45.5, 1.03, Z0 + 0.25, 0.035, 0.035, 0.04, 10);
  note(floor, 'f11_clip', 44.05, 0.745, Z0 + 0.6, { ry: 0.15 }); P.chair(B, g, 44.3, Z0 + 1.5, FN + 0.3); P.toolChest(B, g, 42.45, Z0 + 0.27, FS);
  P.whiteboard(B, 44.4, 1.05, Z0 + 0.02, FS, 2.0, 1.1); B.plane(scheduleMat(), 44.4, 1.62, Z0 + 0.06, 1.94, 1.04, 0);
  // the second has the board for them all; the third, the carpet, and the ladder where they'd got to
  P.drywallStack(B, g, 45.3, 16.5, Math.PI / 2, { n: 14 }); P.bucket(B, g, 46.9, 14.95); P.bucket(B, g, 46.55, 14.9); carpetRolls(B, g, 46.0, 20.6); P.ladder(B, g, 43.3, 20.1, 0.4);
  stringLights(floor, B, [[34.0, 12.4], [40.6, 12.4]], 3.3, r); stringLights(floor, B, [[35.4, 14.8], [35.4, 22.6]], 3.5, r); stringLights(floor, B, [[44.4, 12.6], [44.4, 21.6]], 3.0, r);
}
// some of them had their files boxed up for the move and shoved under the desk
const packed = (which) => (q) => { if (which.includes(q.i)) q.desk = { packed: 2 + q.i % 3 }; };
// a name and what the room is, beside its door: dark plastic, white letters. ry as for a sign
function plateBy(B, x, z, ry, name, room) { sign(B, room, x, 1.55, z, ry, 0.34, name ? 0.15 : 0.1, { bg: '#26292c', fg: '#d8d2c2', lines: name ? [name, room] : [room], font: `bold ${name ? 20 : 26}px Arial` }); }
function lowTable(B, g, x, z, w, d) { B.box('desk_dark', x, 0.34, z, w, 0.05, d); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('steel_dark', x + a * (w / 2 - 0.06), 0, z + b * (d / 2 - 0.06), 0.035, 0.34, 0.035); g.rasterBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.4, { occ: false }); }
// wall cupboards over a counter that faces -x: x is the middle of them
function wallCupboards(B, x, z, w) { const n = Math.round(w / 0.6); B.box('laminate', x, 1.5, z, 0.38, 0.72, w); for (let i = 0; i < n; i++) { const c = z - w / 2 + 0.3 + i * 0.6; B.box('laminate', x - 0.196, 1.515, c, 0.012, 0.69, 0.57); B.box('steel', x - 0.212, 1.54, c + (i % 2 ? -0.2 : 0.2), 0.02, 0.12, 0.014); } }
// the post: a counter along the wall with pigeonholes over it, its back at x, facing +x
function mailWall(B, g, x, z, r) {
  const w = 3.8, n = 9; B.box('laminate', x + 0.32, 0, z, 0.62, 0.86, w - 0.04); B.box('desk', x + 0.33, 0.86, z, 0.66, 0.04, w); g.rasterBox(x, z - w / 2, x + 0.66, z + w / 2, 0.95);
  B.box('laminate', x + 0.01, 1.25, z, 0.016, 1.0, w); for (let j = 0; j <= 4; j++) B.box('laminate', x + 0.17, 1.25 + j * 0.245, z, 0.32, 0.02, w); for (let i = 0; i <= n; i++) B.box('laminate', x + 0.17, 1.25, z - w / 2 + i * (w - 0.02) / n + 0.01, 0.318, 1.0, 0.018);
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if (r() < 0.45) B.box('paper', x + 0.17, 1.27 + j * 0.245, z - w / 2 + (i + 0.5) * w / n, 0.27, 0.02 + r() * 0.09, 0.3);
  B.box('cardboard', x + 0.34, 0.9, z + 1.2, 0.4, 0.26, 0.5, 0.1); B.box('plastic_gray', x + 0.34, 0.9, z - 1.3, 0.34, 0.16, 0.42);
}

// ---------------- the crowbar ----------------
function buildCrowbar(floor) {
  const y = floor.y;
  const grp = new THREE.Group();
  const cm = M('crowbar');
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.82, 8), cm); shaft.rotation.z = Math.PI / 2; grp.add(shaft);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI * 1.15), cm); hook.position.set(-0.41, -0.055, 0); hook.rotation.z = Math.PI / 2; grp.add(hook);
  const claw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.03), M('steel_dark')); claw.position.set(-0.43, -0.112, 0); claw.rotation.z = 0.5; grp.add(claw);
  const chisel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.028), M('steel_dark')); chisel.position.set(0.43, -0.006, 0); chisel.rotation.z = -0.25; grp.add(chisel);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // lying on the deck, hook end over the edge
  grp.position.set(37.62, 1.952, 16.22); grp.rotation.y = -0.62;
  floor.group.add(grp);
  heldModel('crowbar', grp);
  let taken = false;
  takes('crowbar', () => { taken = true; if (grp.parent) grp.parent.remove(grp); });
  floor.interact({
    pos: new THREE.Vector3(37.34, y + 1.9, 16.0), radius: 0.24, reach: 1.9, looseAim: true, hlObj: grp, itemName: 'Crowbar',
    enabled: () => !taken,
    use() {
      taken = true;
      const pl = G.player, cam = G.cam, p0 = cam.position.clone(), yaw = pl.yaw, pitch = pl.pitch;
      const pos = pl.pos.clone();
      // reach up on your toes and drag it off the edge
      const toward = Math.atan2(-(37.34 - p0.x), -(16.0 - p0.z));
      const up = Math.atan2(y + 1.9 - p0.y, Math.hypot(37.34 - p0.x, 16.0 - p0.z));
      camPath({
        dur: 1.05,
        keys: [
          { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw, pitch },
          { t: 0.45, x: p0.x, y: p0.y + 0.09, z: p0.z, yaw: toward, pitch: up + 0.05, roll: 0.02 },
          { t: 1, x: p0.x, y: p0.y, z: p0.z, yaw: toward, pitch: Math.max(pitch, up - 0.5) },
        ],
        events: [{ t: 0.4, fn: () => {
          G.audio.play('clack', { pos: { x: 37.5, y: y + 1.95, z: 16.1 }, vol: 0.5 });
          takeIntoHand(grp, { id: 'crowbar', name: 'Crowbar', desc: 'Somebody wrote "Ray" on it.' });
        } }],
        end: { x: pos.x, y: pos.y, z: pos.z, yaw: toward, pitch: Math.max(pitch, up - 0.5) },
      });
    },
  });
}

// ---------------- props for this floor ----------------
function cord(B, pts, mat = 'cord_orange') { for (let i = 0; i < pts.length - 1; i++) B.pipe(mat, pts[i], pts[i + 1], 0.007, 4); }
// the power strip a cord's plugged into, lying on the floor
function strip(B, x, z, ry) { B.box('plastic_dark', x, 0, z, 0.07, 0.045, 0.28, ry); for (let k = 0; k < 3; k++) B.box('plastic_gray', x, 0.045, z - 0.08 + k * 0.08, 0.04, 0.004, 0.04, ry); }
function bag(B, g, x, z, r, mat = 'trashbag') {
  const s = 0.28 + r() * 0.12;
  B.sphere(mat, x, s * 0.55, z, s, 1, 0.75 + r() * 0.25, 0.9);
  B.box(mat, x, s * 1.1, z, 0.06, 0.1, 0.05, r() * 3);
  g.rasterBox(x - s * 0.85, z - s * 0.8, x + s * 0.85, z + s * 0.8, s * 1.1, { occ: false, step: false });
}
// (x, z): 4 cm off the face they lean on; ry: the way to it
function leanBoards(B, x, z, ry) {
  B.push(x, 0, z, ry);
  for (let i = 0; i < 3; i++) B.box('wall_reno_fin', 0, 0, 0.06 + i * 0.018, 1.2, 2.38, 0.015, 0, -0.07);
  B.pop();
}
// a whole order of wallboard stood against the end wall, feet well out: there's a space behind it, open at the near end
function boardsHide(floor, B, g, wx, z) {
  const foot = 0.74;
  for (const [dz, n] of [[-0.62, 5], [0.6, 4]]) for (let i = 0; i < n; i++) { B.push(wx + foot + i * 0.017, 0, z + dz + (i % 2) * 0.03, FE); B.box('wall_reno_fin', 0, 0.004, 0, 1.2, 2.4, 0.014, 0, 0.27); B.pop(); }
  B.box('plywood', wx + foot + 0.16, 0, z, 0.09, 0.09, 2.5); // the batten that keeps their feet
  g.rasterBox(wx, z - 1.3, wx + 0.95, z + 1.25, 2.3);
  const all = outline([[wx + 0.44, 0, z, 0.88, 2.33, 2.5]]); floor.group.add(all);
  hide(floor, { id: 'p-boards', kind: 'boards', mat: 'cloth', front: { x: wx + 0.72, z: z + 2.0 }, at: { x: wx + 0.33, y: 0, z: z + 0.35 }, eye: 0.82, yaw: Math.PI, inYaw: 0, outYaw: Math.PI, door: false, markR: 0.3, reach: 1.9,
    look: { range: 0.95, up: 0.3, down: 0.4, lean: 0.07 }, obj: all, hit: [wx, 0.05, z + 1.0, wx + 0.75, 1.7, z + 1.4] });
}
function hardHat(B, x, y, z, mat, ry) {
  const geo = new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  B.geo(mat, geo, x, y + 0.01, z, ry, 0, 0, 1);
  B.cyl(mat, x, y + 0.01, z, 0.15, 0.15, 0.01, 14);
}
function chairStack(B, g, x, z, r) {
  for (let i = 0; i < 5; i++) {
    const ry = (r() - 0.5) * 0.1;
    B.push(x, i * 0.11, z, ry);
    B.box('fabric_blue', 0, 0.42, 0, 0.46, 0.05, 0.44); B.box('fabric_blue', 0, 0.47, 0.2, 0.44, 0.38, 0.04, 0, -0.12);
    B.box('steel_dark', 0, 0, -0.2, 0.46, 0.02, 0.02); B.box('steel_dark', 0, 0, 0.2, 0.46, 0.02, 0.02);
    for (const s of [-1, 1]) { B.box('steel_dark', s * 0.22, 0, -0.2, 0.02, 0.44, 0.02); B.box('steel_dark', s * 0.22, 0, 0.2, 0.02, 0.44, 0.02); }
    B.pop();
  }
  g.rasterBox(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 1.4, { occ: false });
}
function carpetRolls(B, g, x, z) {
  for (let i = 0; i < 4; i++) B.cyl('fl_carpet', x + (i % 2) * 0.3, 0.14 + Math.floor(i / 2) * 0.26, z + (i % 2) * 0.13, 0.13, 0.13, 1.9, 12, Math.PI / 2, 0.1, 0);
  for (let i = 0; i < 10; i++) B.box('fl_carpet2', x + 1.2, i * 0.012, z - 0.1, 0.5, 0.011, 0.5, i * 0.04);
  // the rolls lie along z, side by side in x; the cut squares sit beside them
  g.rasterBox(x - 0.2, z - 1.0, x + 0.5, z + 1.1, 0.5, { occ: false });
  g.rasterBox(x + 0.92, z - 0.38, x + 1.48, z + 0.18, 0.12, { occ: false, surf: 'carpet' });
}
function scheduleMat() {
  const t = canvasTex(512, 276, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const mk = (s, x, y, sz, col, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.font = `${sz}px 'Segoe Print', 'Bradley Hand', 'Marker Felt', 'Comic Sans MS', cursive`; c.fillStyle = col; c.globalAlpha = 0.85; c.fillText(s, 0, 0); c.restore(); };
    mk(`FL ${floorName(PEOPLE)} — LOOK AHEAD`, 18, 36, 26, '#1a2a6a');
    mk('MON  demo / studs, 3 offices', 20, 78, 20, '#222');
    mk('TUE  ceiling grid down / wire', 20, 108, 20, '#222');
    mk('WED  board + tape 3 offices', 20, 138, 20, '#222');
    mk('THU  close in WC 1-2-3  (per R.H.)', 20, 168, 20, '#7a1a10');
    mk('FRI  paint', 20, 198, 20, '#222');
    c.strokeStyle = '#7a1a10'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 160); c.lineTo(380, 158); c.stroke();
    mk('done. dont go back in there', 250, 244, 20, '#7a1a10', -0.04);
  }, { srgb: true });
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5 });
}
function projector(floor, B, g, Z) {
  // pull-down screen hung in front of the east windows
  B.box('steel_dark', 46.9, H - 0.08, Z, 0.08, 0.08, 2.6);
  B.box('emissive_white', 46.95, 1.0, Z, 0.005, H - 1.08, 2.4);
  B.box('steel_dark', 46.93, 0.98, Z, 0.03, 0.03, 2.45);
  B.box('plastic_beige', 41.6, 0.74, Z, 0.32, 0.12, 0.28);
  B.cyl('glass', 41.77, 0.8, Z, 0.035, 0.035, 0.02, 10, 0, 0, Math.PI / 2);
  P.table(B, g, 41.6, Z, 0, { w: 0.7, d: 0.5, mat: 'laminate' });
  const slide = canvasTex(512, 340, (c, w, h) => {
    c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3a55'; c.fillRect(0, 0, w, 54);
    c.fillStyle = '#f2f0ea'; c.font = 'bold 26px Arial'; c.fillText('Wellbeing Conversations · Pilot', 20, 36);
    c.fillStyle = '#333'; c.font = '17px Arial';
    c.fillText('Average Index per session', 24, 92);
    const bars = [52, 58, 67, 74, 83, 91, 97];
    bars.forEach((v, i) => { c.fillStyle = i === bars.length - 1 ? '#a03020' : '#5a6a85'; c.fillRect(40 + i * 62, 300 - v * 1.8, 40, v * 1.8); c.fillStyle = '#333'; c.font = '13px Arial'; c.fillText(String(v), 46 + i * 62, 294 - v * 1.8); });
    c.fillStyle = '#333'; c.font = '13px Arial'; c.fillText('Participants retained: 14 of 31', 24, 330);
  });
  const sm = new THREE.MeshStandardMaterial({ map: slide, emissive: 0xffffff, emissiveMap: slide, emissiveIntensity: 0, roughness: 0.9 });
  B.plane(sm, 46.94, 1.84, Z, 2.3, 1.53, FE);
  floor.fixture({ x: 46.2, y: 1.8, z: Z, color: 0xdfe6ff, intensity: 1.5, dist: 6, on: () => G.flag('power'), flicker: 'steady', mat: sm, matInt: 0.55 });
  floor.fixture({ x: 41.9, y: 0.9, z: Z, color: 0xdfe6ff, intensity: 0.5, dist: 2, on: () => G.flag('power'), flicker: 'steady' });
}
// temporary construction lights: caged bulbs on a sagging cord
function stringLights(floor, B, [[ax, az], [bx, bz]], step, r) {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
  const hy = H - 0.06, by = H - 0.32;
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    B.box('steel', x, hy, z, 0.02, 0.06, 0.02);
    if (i < pts.length - 1) {
      const [x2, z2] = pts[i + 1];
      const segs = 5;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const sag = (t) => -Math.sin(t * Math.PI) * 0.22;
        B.pipe('cord_orange', [x + (x2 - x) * t0, hy + sag(t0), z + (z2 - z) * t0], [x + (x2 - x) * t1, hy + sag(t1), z + (z2 - z) * t1], 0.006, 3);
      }
    }
    // bulb hangs on a short drop at each hook
    B.pipe('cord', [x, hy, z], [x, by + 0.08, z], 0.005, 3);
    B.box('plastic_dark', x, by + 0.04, z, 0.05, 0.06, 0.05);
    const roll = r();
    const dead = roll < 0.18;
    const flick = roll < 0.3 ? 'dying' : roll < 0.4 ? 'blink' : 'buzz';
    const bm = new THREE.MeshStandardMaterial({ color: 0x555048, emissive: 0xffd6a0, emissiveIntensity: 0, roughness: 0.3 });
    B.sphere(dead ? 'glass' : bm, x, by - 0.01, z, 0.04, 1, 1.2, 1);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B.pipe('steel_dark', [x + Math.cos(a) * 0.055, by + 0.04, z + Math.sin(a) * 0.055], [x + Math.cos(a) * 0.04, by - 0.08, z + Math.sin(a) * 0.04], 0.003, 3); }
    // the cage's two rings: the top one clamped round the socket, a small one closing it at the bottom
    for (const [ry, rr] of [[by + 0.04, 0.055], [by - 0.08, 0.04]]) { const tg = new THREE.TorusGeometry(rr, 0.004, 4, 16); tg.rotateX(Math.PI / 2); B.geo('steel_dark', tg, x, ry, z); }
    B.box('steel_dark', x, by + 0.035, z, 0.11, 0.006, 0.006); B.box('steel_dark', x, by + 0.035, z, 0.006, 0.006, 0.11);
    if (!dead) floor.fixture({ x, y: by - 0.06, z, color: 0xffd2a0, intensity: 3.2, dist: 5.5, on: () => G.flag('power'), flicker: flick, mat: bm, matInt: 3 });
  }
}
