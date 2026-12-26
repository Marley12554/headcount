// 11: People & Culture, gutted. Bare studs, poly sheeting with flaps, an abatement tent, the contractor's
// site office in the old training room, and three Wellbeing Conversation rooms walled up along the south corridor.
import { PEOPLE, CARD_SIGN, floorName } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep, takes } from '../game/save.js';
import { keyMat, plateMat } from '../game/keycolors.js';
import { note, pickup, sign, tween, wait, takeIntoHand } from '../game/things.js';
import { heldModel } from '../game/viewmodel.js';
import { Builder } from '../world/builder.js';
import { coreDressing, emergency, tileHole, camPath } from './common.js';
import { mulberry32, clamp, easeInOut } from '../util.js';
import { STAIRS } from '../world/mapdraw.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 2.8;
const SUB = 5;

defineMat('crowbar', () => new THREE.MeshStandardMaterial({ color: 0x5e1410, roughness: 0.45, metalness: 0.6 }));
defineMat('hardhat', () => new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4 }));
defineMat('hardhat_w', () => new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.4 }));
defineMat('blueprint', () => new THREE.MeshStandardMaterial({ color: 0x3a5a8a, roughness: 0.85, side: THREE.DoubleSide }));
defineMat('trashbag', () => new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.25, metalness: 0.1 }));
defineMat('wastebag', () => new THREE.MeshStandardMaterial({ color: 0xa88a1a, roughness: 0.3 }));
defineMat('cord', () => new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }));
defineMat('cord_orange', () => new THREE.MeshStandardMaterial({ color: 0x9a4a12, roughness: 0.6 }));
defineMat('gypsum', () => new THREE.MeshStandardMaterial({ color: 0xb4afa3, roughness: 1 }));
defineMat('gypsum_dust', () => new THREE.MeshStandardMaterial({ color: 0xcac6bc, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }));
defineMat('tyvek', () => new THREE.MeshStandardMaterial({ color: 0xdedcd6, roughness: 0.9, side: THREE.DoubleSide }));
defineMat('strap', () => new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.8 }));
defineMat('ringlight_off', () => new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 }));

// the three closed-in rooms: patch cell in the z = WCZ wall, room spans x0..x1. Stair B stands in the corner west of
// them, and a hall runs behind them, so they have no windows
const WC = [
  { n: 1, cx: 10, x0: 8.6, x1: 12.4 },
  { n: 2, cx: 14, x0: 12.6, x1: 16.4 },
  { n: 3, cx: 18, x0: 16.6, x1: 20.4, broken: true },
];
const WCZ = 26, WCE = WCZ + 7; // (WCE: their back wall)
const HOLES = [[5, 9], [9, 15], [2, 21], [14, 11], [21, 3], [27, 5], [31, 15], [36, 18], [41, 20], [44, 14], [16, 24], [24, 30], [22, 34], [6, 25], [11, 2]];

function blindsMat() {
  const t = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#3b3a36'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { const gr = c.createLinearGradient(0, y, 0, y + 8); gr.addColorStop(0, '#b9b4a6'); gr.addColorStop(0.7, '#8d897e'); gr.addColorStop(1, '#3b3a36'); c.fillStyle = gr; c.fillRect(0, y, w, 7); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
}

export const f11 = {
  level: PEOPLE, name: floorName(PEOPLE), H, reverb: 'reno', wet: 0.38, lightningMul: 0.85,
  walls: ['wall_reno', 'wall_office', 'wall_core', 'wall_rest', 'wall_reno_fin'],
  floors: ['fl_conc', 'fl_carpet', 'fl_vinyl', 'fl_tile', 'fl_carpet2'],
  surf: ['conc', 'carpet', 'tile', 'tile', 'carpet'],
  ceils: ['ce_tile_dirty', 'ce_conc', 'ce_tile', 'ce_dark'],
  doorKind: 'wood',
  regions: [
    [18, 13, 29, 23, { wall: 2, ceil: 2 }],
    [18, 8, 29, 12, { wall: 1, floor: 1, ceil: 2 }],
    [23, 18, 28, 22, { wall: 3, floor: 3, ceil: 2 }],
    [0, 24, 20, 25, { wall: 1 }],
    [5, 26, 7, 35, { wall: 1 }],
    [8, 34, 20, 35, { wall: 1 }],
    [8, WCZ, 20, WCE, { wall: 1, floor: 4, ceil: 2 }],
    [29, 24, 47, 35, { wall: 1, floor: 1, ceil: 2 }],
    [34, 1, 44, 9, { ceil: 3 }],
  ],
  skipCeil: (x, z) => HOLES.some(([a, b]) => a === x && b === z),
  amb: () => ({ room: 0.18 }),
  draw(m) {
    m.perimeter('W');
    m.core(PEOPLE);
    // elevator lobby, its opening closed with poly and two flaps
    m.vline(18, 8, 12); m.vline(29, 8, 12);
    m.hline(18, 21, 8); m.hline(26, 29, 8);
    m.hline(22, 25, 8, 'k'); m.set(23, 8, 'q'); m.set(24, 8, 'q');
    m.set(29, 11, 'q'); // and a way out to the east side cut through its wall
    // new offices framed along the north windows
    m.hline(1, 16, 6, 'f'); m.vline(6, 1, 5, 'f'); m.vline(11, 1, 5, 'f'); m.vline(16, 1, 5);
    m.set(3, 6, '.'); m.set(8, 6, '.'); m.set(13, 6, '.');
    // the last of them already has its board up on the east side, and a sheet hangs from there to the dust wall
    m.set(16, 7, 'k'); m.set(16, 8, 'q');
    // dust wall around the stair side of the old open office
    m.hline(13, 17, 9, 'k');
    m.vline(13, 9, 23, 'k'); m.set(13, 18, 'q');
    // what's left of two cubicle pods
    m.hline(1, 7, 12, 'p'); m.hline(1, 7, 17, 'p'); m.vline(4, 13, 16, 'p');
    // new stud partition up the old open office, and a dust sheet across it south of the pods
    m.vline(9, 10, 19, 'f'); m.set(9, 14, '.');
    m.hline(1, 12, 20, 'k'); m.set(0, 20, '#'); m.set(3, 20, 'q'); m.set(10, 20, 'q');
    // Wellbeing Conversation rooms, closed in
    m.hline(8, 20, WCZ); m.hline(8, 20, WCE); for (const x of [8, 12, 16, 20]) m.vline(x, WCZ, WCE);
    m.set(10, WCZ, 'h'); m.set(14, WCZ, 'i'); m.set(18, WCZ, 'j');
    // a sheet across the corridor between them and the core
    m.set(20, 24, 'k'); m.set(20, 25, 'q');
    // abatement containment
    m.vline(33, 1, 10, 'k'); m.vline(45, 1, 10, 'k'); m.hline(34, 44, 10, 'k');
    m.set(33, 5, 'q'); m.set(39, 10, 'q'); m.set(45, 4, 'q');
    // and a sheet down the demolished side
    m.vline(38, 12, 18, 'k'); m.set(38, 15, 'q');
    // training room, now the site office
    m.hline(29, 46, 24); m.vline(29, 24, 35);
    m.set(34, 24, 't'); m.set(43, 24, 'u'); m.set(29, 30, 'w');
    m.stairB();
  },
  doors: {
    h: { skip: true }, i: { skip: true }, j: { skip: true },
    t: {}, u: {}, w: {},
  },
  build(floor, B, g) {
    const r = mulberry32(1111);
    coreDressing(floor, B, g, { seed: 11 });
    // ---------------- elevator lobby ----------------
    sign(B, 'HAVERLY  ·  PEOPLE & CULTURE', 20.4, 1.95, 8.62, 0, 2.8, 0.2, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 30px Arial' });
    sign(B, floorName(PEOPLE), 27.6, 1.95, 8.62, 0, 0.36, 0.3, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 54px Arial' });
    // carpet protection, taped seams
    B.box('plywood', 23.5, 0.003, 10.5, 8.0, 0.006, 3.4);
    for (const x of [21.1, 23.5, 25.9]) B.box('yellow_metal', x, 0.007, 10.5, 0.05, 0.002, 3.4);
    // site board: permit, sign-in, the note about the stair door
    B.box('plywood', 18.613, 0.95, 10.4, 0.025, 1.15, 1.7);
    sign(B, 'BUILDING PERMIT', 18.628, 1.75, 9.95, FW, 0.42, 0.56, { bg: '#e6e0cc', fg: '#222', lines: ['CITY OF —', 'BUILDING PERMIT', 'INTERIOR ALT.', 'FLOOR ' + floorName(PEOPLE), 'KESSLER & DAUGHTERS', 'PERMIT # 23-0417'], font: 'bold 18px Arial' });
    sign(B, 'SIGN IN', 18.628, 1.35, 10.75, FW, 0.3, 0.4, { bg: '#ddd8ca', fg: '#333', lines: ['SITE SIGN-IN', 'R. OKAFOR   7:02', 'D. KESSLER  7:15', 'R. OKAFOR   7:01', 'R. OKAFOR   6:58', '—', '—'], font: '16px Courier New' });
    sign(B, 'HARD HAT AREA', 18.628, 1.25, 9.85, FW, 0.34, 0.22, { bg: '#c9a227', fg: '#111', lines: ['HARD HAT', 'AREA'], font: 'bold 26px Arial' });
    note(floor, 'f11_list', 18.632, 1.66, 10.95, { flat: false, ry: FW });
    P.workLight(B, 27.6, 9.6, 1.7);
    floor.fixture({ x: 27.6, y: 1.55, z: 9.45, color: 0xfff0d8, intensity: 5, dist: 7, on: () => G.flag('power'), flicker: 'buzz' });
    cord(B, [[27.62, 1.0, 9.6], [27.62, 0.02, 9.62], [28.4, 0.01, 10.6], [28.4, 0.01, 12.2]]); strip(B, 28.4, 12.33, 0);
    P.bucket(B, g, 19.3, 9.3); P.bucket(B, g, 19.7, 9.5);
    // ---------------- north: framed offices ----------------
    for (const [x, z, ry] of [[0.64, 3.0, FW], [11.41, 3.4, FE], [16.36, 2.0, FE]]) leanBoards(B, x, z, ry);
    P.drywallStack(B, g, 8.6, 3.2, 0, { n: 9 });
    P.ladder(B, g, 3.6, 2.2, 0.4);
    P.bucket(B, g, 7.2, 1.3);
    for (const [x, z, w, d] of [[2.51, 6.45, 0.1, 0.05], [7.4, 6.45, 0.1, 0.05], [12.4, 6.45, 0.1, 0.05], [6.45, 2.485, 0.05, 0.1], [11.45, 4.085, 0.05, 0.1]]) B.box('steel', x, 1.1, z, w, 0.1, d);
    B.box('yellow_metal', 9.8, 0, 5.1, 0.25, 0.08, 0.08, 0.6); B.box('plastic_dark', 9.75, 0.05, 5.15, 0.07, 0.18, 0.07, 0.6, 0.4);
    P.table(B, g, 13.6, 3.0, 0, { w: 1.8, d: 0.8, mat: 'plywood' });
    B.plane(M('blueprint'), 13.5, 0.75, 3.0, 0.9, 0.6, 0.1, -Math.PI / 2);
    for (let i = 0; i < 3; i++) B.cyl('blueprint', 14.1 + i * 0.03, 0.78, 2.8 + i * 0.1, 0.035, 0.035, 0.75, 8, 0, 0, Math.PI / 2);
    // ---------------- north staging: scissor lift ----------------
    scissorLift(B, g, 24.5, 3.4, 0.05);
    P.pallet(B, g, 29.5, 2.0, 0.3); P.boxes(B, g, 29.5, 2.0, { n: 4, seed: 1102, spread: 0.7, y: 0.13 });
    P.drywallStack(B, g, 20.5, 6.6, 0, { n: 14 });
    P.sawhorse(B, g, 30.6, 6.0, 1.5);
    for (let i = 0; i < 5; i++) bag(B, g, 17.0 + r() * 2.5, 1.0 + r() * 3.5, r);
    // ---------------- west: the old open office ----------------
    for (const [x, z, ry] of [[2.2, 10.6, FN], [5.6, 14.3, FE + 0.2]]) P.desk(B, g, x, z, ry, { seed: Math.round(x * 10), clutter: false, monitor: false });
    flippedDesk(B, g, 2.3, 15.0, 0.3);
    for (const [x, z] of [[10.2, 10.6], [10.2, 11.4]]) chairStack(B, g, x, z, r);
    for (let i = 0; i < 4; i++) B.box('part', 10.8 + i * 0.12, 0, 13.4, 0.06, 1.35, 1.5, 0, 0, -0.2 - i * 0.02);
    g.rasterBox(10.7, 12.6, 11.5, 14.2, 1.4); // the leaning panels, base to tipped top
    for (let i = 0; i < 3; i++) P.boxes(B, g, 1.1 + i * 0.6, 18.9, { n: 2, seed: 1110 + i, spread: 0.3 });
    carpetRolls(B, g, 5.2, 22.4);
    P.filing(B, g, 0.95, 23.0, FE, { h: 1.35 }); P.filing(B, g, 0.95, 23.45, FE, { h: 1.35, drawers: 3 });
    dumpster(B, g, 8.8, 21.5, 0.2);
    for (let i = 0; i < 6; i++) bag(B, g, 7.4 + r() * 2.6, 22.5 + r() * 0.8, r);
    P.papers(B, 4.5, 11.0, { n: 9, seed: 1120, spread: 3 });
    // a troffer left hanging by one corner
    B.push(6.9, H - 0.02, 9.2, 0.3, 0.55, 0.12); B.box('steel', 0, -0.03, 0.6, 0.62, 0.03, 1.22); B.box('em_troffer', 0, -0.035, 0.6, 0.56, 0.006, 1.16); B.pop();
    B.pipe('cord', [6.9, H - 0.02, 9.2], [7.1, H - 0.5, 9.9], 0.004, 3);
    // ---------------- stair side: scaffold, crowbar ----------------
    P.scaffold(B, g, 15.9, 21.9, 0, { w: 2.4, d: 1.2, h: 1.9 });
    B.box('hardhat_w', 16.6, 1.94, 21.95, 0.001, 0.001, 0.001);
    hardHat(B, 16.7, 1.94, 22.1, 'hardhat_w', 0.6);
    for (let i = 0; i < 7; i++) B.box('steel', 15.8 + r() * 0.8, 1.945, 21.6 + r() * 0.6, 0.006, 0.006, 0.04, r() * 3);
    P.bucket(B, g, 14.6, 20.2);
    leanBoards(B, 18.36, 15.2, FE);
    P.drywallStack(B, g, 15.7, 12.0, Math.PI / 2, { n: 6 });
    // what keeps the stair doors shut from this side: shims driven into the latch gap, a wedge at the sill
    floor.stairWedges = {};
    for (const st of STAIRS) {
      const wedges = new THREE.Group();
      const wedgeM = M('steel_dark');
      for (const [y, x] of [[0.82, 18.385], [1.42, 18.4]]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.014), wedgeM); s.position.set(x, y, 20.012); wedges.add(s); } // (their ends between the leaf's edge and the jamb)
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.12), M('plywood')); w2.position.set(18.405, 0.02, 20.6); w2.rotation.z = 0.12; wedges.add(w2);
      wedges.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      if (st.turn) { wedges.position.set(st.turn[0], 0, st.turn[1]); wedges.rotation.y = Math.PI; }
      floor.group.add(wedges);
      floor.stairWedges[st.id] = wedges;
    }
    buildCrowbar(floor);
    // ---------------- the south corridor and the closed-in rooms ----------------
    sign(B, 'WELLBEING CONVERSATIONS', 14.5, 2.3, WCZ + 0.38, FS, 1.6, 0.12, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 24px Arial' });
    for (const wc of WC) buildWC(floor, B, g, wc, r);
    note(floor, 'f11_evac', 19.2, 1.45, 24.02, { flat: false, ry: 0, w: 0.42, h: 0.3 });
    // the hall behind them, along the windows, and the landing outside Stair B: board and mud waiting for somebody
    leanBoards(B, 13.6, 33.64, FN); leanBoards(B, 14.9, 33.64, FN); leanBoards(B, 8.36, 30.4, FE);
    P.bucket(B, g, 17.4, 34.0); P.bucket(B, g, 17.75, 34.1); P.sawhorse(B, g, 10.2, 34.95, 0.04);
    for (let i = 0; i < 3; i++) bag(B, g, 5.1 + r() * 0.5, 32.4 + i * 0.75, r);
    stringLights(floor, B, [[7.0, 34.6], [19.0, 34.6]], 3.0, r);
    // ---------------- south staging ----------------
    P.drywallStack(B, g, 24.0, 31.0, 0, { n: 16 }); P.drywallStack(B, g, 24.0, 32.8, 0.04, { n: 11 });
    P.pallet(B, g, 26.6, 25.6, 0.2); P.boxes(B, g, 26.6, 25.6, { n: 5, seed: 1131, spread: 0.7, y: 0.13 });
    P.pallet(B, g, 26.9, 32.4, -0.3);
    for (let i = 0; i < 6; i++) B.box('ce_tile', 26.9, 0.13 + i * 0.016, 32.4, 0.6, 0.015, 1.2, -0.3 + (r() - 0.5) * 0.06);
    P.ladder(B, g, 26.0, 28.4, 1.1);
    P.sawhorse(B, g, 22.7, 26.9, 0); P.sawhorse(B, g, 22.7, 28.4, 0);
    B.box('door_wood', 22.7, 0.83, 27.65, 0.9, 0.045, 2.1); g.rasterBox(22.2, 26.5, 23.2, 28.8, 0.85, { occ: false });
    P.toolChest(B, g, 27.8, 34.6, FS);
    P.bucket(B, g, 24.4, 34.8); P.bucket(B, g, 24.8, 34.6);
    P.workLight(B, 24.0, 27.6, 1.75);
    floor.fixture({ x: 24.0, y: 1.6, z: 27.45, color: 0xfff0d8, intensity: 5, dist: 8, on: () => G.flag('power'), flicker: 'buzz' });
    cord(B, [[24.02, 1.05, 27.6], [24.02, 0.02, 27.62], [23.6, 0.01, 25.6], [19.0, 0.01, 25.5], [14.0, 0.01, 25.6], [13.6, 0.01, 23.9]]); strip(B, 13.58, 23.77, 0.1);
    // ---------------- east: demolished office ----------------
    for (const [x, z] of [[31.2, 13.0], [31.65, 13.0], [32.1, 13.0]]) P.filing(B, g, x, z, FS, { h: 1.35 });
    B.box('painted_metal', 32.1, 0.75, 12.62, 0.36, 0.14, 0.5); // a drawer left out
    for (let i = 0; i < 5; i++) P.boxes(B, g, 35 + i * 2.2, 16.5 + r() * 4, { n: 2, seed: 1140 + i, spread: 0.4, coll: true });
    tilePile(B, g, 42.6, 21.3, r);
    for (let i = 0; i < 7; i++) bag(B, g, 30.6 + r() * 2, 20.5 + r() * 2.4, r);
    hepa(B, g, 33.0, 11.4);
    // cable bundles hanging out of the ceiling holes
    for (const [cx, cz] of [[31, 15], [36, 18], [41, 20]]) for (let i = 0; i < 4; i++) {
      const x = cx + 0.25 + r() * 0.1, z = cz + 0.25 + r() * 0.1;
      B.pipe(i % 2 ? 'cord' : 'plastic_dark', [x, H + 0.1, z], [x + (r() - 0.5) * 0.4, H - 0.4 - r() * 0.9, z + (r() - 0.5) * 0.4], 0.006, 3);
    }
    // ---------------- abatement tent ----------------
    for (let i = 0; i < 9; i++) bag(B, g, 35 + r() * 8, 1.2 + r() * 2.5, r, 'wastebag');
    sign(B, 'DANGER', 33.465, 1.55, 3.2, FE, 0.5, 0.5, { bg: '#e6e0cc', fg: '#8a1a10', lines: ['DANGER', 'ASBESTOS', 'CANCER AND LUNG', 'DISEASE HAZARD', 'AUTHORIZED', 'PERSONNEL ONLY'], font: 'bold 20px Arial' });
    sign(B, 'DANGER', 40.5, 1.6, 10.465, FS, 0.5, 0.5, { bg: '#e6e0cc', fg: '#8a1a10', lines: ['DANGER', 'ASBESTOS', 'CANCER AND LUNG', 'DISEASE HAZARD', 'AUTHORIZED', 'PERSONNEL ONLY'], font: 'bold 20px Arial' });
    P.ladder(B, g, 38.6, 5.4, 2.2);
    tyvek(B, g, 44.0, 9.0);
    B.box('rubber', 40.6, 0, 7.7, 0.14, 0.08, 0.1, 0.6); B.cyl('plastic_beige', 40.68, 0.06, 7.76, 0.035, 0.035, 0.03, 8, Math.PI / 2, 0.6);
    // the grid with every tile gone, wires hanging out of the dark
    for (let x = 34.2; x < 44.5; x += 1.2) B.box('frame_light', x, H - 0.02, 5.0, 0.024, 0.025, 8.8);
    for (let z = 1.2; z < 9.6; z += 1.2) B.box('frame_light', 39.3, H - 0.02, z, 10.2, 0.025, 0.024);
    for (let i = 0; i < 10; i++) { const x = 34.5 + r() * 9.5, z = 1.0 + r() * 8.2; B.pipe('steel', [x, H, z], [x + (r() - 0.5) * 0.2, H - 0.3 - r() * 0.8, z], 0.003, 3); }
    B.push(41.4, H - 0.02, 3.6, 0.2, -0.7, 0.1); B.box('ce_tile_dirty', 0, -0.006, -0.3, 0.6, 0.012, 0.6); B.pop();
    // ---------------- site office (the old training room) ----------------
    P.table(B, g, 32.6, 27.0, 0, { w: 2.2, d: 0.9, mat: 'laminate' });
    P.table(B, g, 34.9, 27.0, 0, { w: 2.2, d: 0.9, mat: 'laminate' });
    B.plane(M('blueprint'), 34.6, 0.745, 27.0, 1.1, 0.75, 0.05, -Math.PI / 2);
    B.plane(M('blueprint'), 35.4, 0.747, 26.9, 0.8, 0.6, -0.3, -Math.PI / 2);
    for (let i = 0; i < 4; i++) B.cyl('blueprint', 31.8 + i * 0.05, 0.78, 26.7 + i * 0.12, 0.035, 0.035, 0.8, 8, 0, 0.1, Math.PI / 2);
    hardHat(B, 32.3, 0.74, 27.25, 'hardhat', 0.3); hardHat(B, 36.0, 0.74, 26.75, 'hardhat', 2.0);
    B.cyl('steel', 33.6, 0.88, 26.75, 0.045, 0.045, 0.28, 10); B.cyl('plastic_dark', 33.6, 1.03, 26.75, 0.035, 0.035, 0.04, 10);
    B.box('plastic_dark', 34.0, 0.74, 27.25, 0.07, 0.2, 0.04, 0.3); B.cyl('plastic_dark', 34.02, 1.0, 27.25, 0.006, 0.006, 0.16, 4);
    note(floor, 'f11_clip', 33.1, 0.745, 27.05, { ry: 0.15 });
    for (const [x, z, ry] of [[32.2, 26.15, FS + 0.4], [33.4, 27.9, 0.2], [35.4, 27.95, -0.5]]) P.chair(B, g, x, z, ry);
    P.toolChest(B, g, 30.4, 25.6, FW);
    P.cooler(B, g, 30.3, 34.6);
    // whiteboard schedule on the north wall
    P.whiteboard(B, 38.5, 1.0, 24.62, FS, 2.0, 1.1);
    B.plane(scheduleMat(), 38.5, 1.57, 24.66, 1.94, 1.04, 0);
    // what's left of the training: rows of chairs facing the screen, the rest stacked
    const tr = mulberry32(1150);
    for (let row = 0; row < 6; row++) for (let k = 0; k < 6; k++) {
      if (tr() < 0.4) continue;
      P.chair(B, g, 38.5 + row * 1.25, 27.2 + k * 1.25, FE + (tr() - 0.5) * 0.3, { seed: row * 6 + k });
    }
    for (const [x, z] of [[31.0, 31.0], [31.0, 32.0], [31.0, 33.0]]) chairStack(B, g, x, z, tr);
    projector(floor, B, g);
    // ---------------- lights ----------------
    stringLights(floor, B, [[1.5, 7.4], [31.5, 7.4]], 3.0, r);
    stringLights(floor, B, [[15.6, 10.4], [15.6, 19.4]], 3.0, r);
    stringLights(floor, B, [[1.5, 25.8], [28.5, 25.8]], 3.0, r);
    stringLights(floor, B, [[37.6, 12.0], [37.6, 22.5]], 3.5, r);
    emergency(floor, B, 46.95, 2.45, 30.0, FW, { dist: 8, flicker: 'dying', intensity: 0.9 });
    for (const [x, z] of [[33.3, 30.0], [39.3, 30.0], [44.1, 30.0], [33.3, 33.6]]) P.troffer(B, x, H, z);
    for (const wc of WC) P.troffer(B, wc.cx + 0.3, H, 30.4);
    // missing tiles all over
    for (const [cx, cz] of HOLES) tileHole(floor, B, cx + 0.2, cz + 0.2, { mat: 'ce_tile_dirty', void: true });
    for (const [cx, cz] of HOLES) if (r() < 0.7) B.box('ce_tile_dirty', cx + 0.3 + r() * 0.4, 0.002, cz + 0.3 + r() * 0.4, 0.6, 0.012, 0.6, r() * 0.8);
  },
  afterBuild(floor) {
    for (const wc of WC) wc.seal && wc.seal();
    floor.grid.buildNav(0.3);
    keep('f11.rooms', {
      save: () => ({ open: WC.filter((w) => w.isOpen && !w.broken).map((w) => w.n), knocked: !!floor.knockedBack }),
      load(v) { floor.knockedBack = v.knocked; for (const w of WC) if (v.open.includes(w.n) && !w.isOpen) { breakVisual(floor, null, w, 1, false); w.open(); } floor.grid.buildNav(0.3); },
      // the shims a forced stair door let go of, on the floor
      after() {
        for (const s of STAIRS) {
          const d = s.well && s.well.door(PEOPLE), wd = floor.stairWedges[s.id]; if (!d || d.lock || !wd) continue;
          for (const q of wd.children) { q.position.y = 0.012; q.position.x -= 0.1; q.rotation.z += 1.6; }
        }
      },
    });
  },
  onDoorPried(floor, st = STAIRS[0]) {
    // the stairwell pulls the air: every sheet on the floor breathes in once
    const f = floor || G.world.floors.get(PEOPLE);
    const wd = f.stairWedges && f.stairWedges[st.id];
    if (wd) {
      const parts = wd.children.slice();
      parts.forEach((p, i) => { const y0 = p.position.y; tween(0.35 + i * 0.08, (k) => { p.position.y = y0 + (0.012 - y0) * k * k; p.position.x -= 0.004; p.rotation.z += 0.08; }); });
      G.audio.play('clack', { pos: { x: st.X(18.3), y: f.y + 0.1, z: st.Z(20.8) }, vol: 0.4, delay: 0.35 });
    }
    for (const fl of f.flaps || []) {
      const cx = fl.axis === 'x' ? fl.a0 + 0.5 : fl.c, cz = fl.axis === 'x' ? fl.c : fl.a0 + 0.5;
      const d = Math.hypot(cx - st.doorX, cz - st.doorZ);
      // sheets lean toward the open door
      fl.gustDir = fl.axis === 'x' ? Math.sign(st.doorZ - fl.c || 1) : Math.sign(st.doorX - fl.c || 1);
      wait(d * 0.03, () => { fl.gust = 1; });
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
  const cz = WCZ + 4.5, tz = WCZ + 6.55;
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
    B.cyl('steel_dark', X, 0.8, tz + 0.52, 0.012, 0.012, 1.6, 6);
    B.geo('ringlight_off', new THREE.TorusGeometry(0.24, 0.025, 8, 28), X, 1.42, tz + 0.5, 0);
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
    note(floor, 'f11_transcript', X - 0.05, 0.5, cz + 0.05, { ry: 0.35 });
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
  // ---------------- the patch ----------------
  const patch = new THREE.Group();
  patch.position.set(X, 0, zc);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, dh, 0.2), M('wall_reno'));
  board.position.y = dh / 2; board.receiveShadow = true; board.castShadow = true;
  const uv = board.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * dh / 2.8);
  patch.add(board);
  // tape and mud along the seams, a touch lighter than the paint
  const tapeM = new THREE.MeshStandardMaterial({ color: 0xd6d2c6, roughness: 1 });
  for (const s of [-1, 1]) {
    // a few mm inside the board's edges, so the tape never shares the board's end or top faces
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, dh - 0.008, 0.004), tapeM); t1.position.set(0.465, dh / 2 - 0.004, s * 0.101); patch.add(t1);
    const t2 = t1.clone(); t2.position.x = -0.465; patch.add(t2);
    const t3 = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.056, 0.0044), tapeM); t3.position.set(0, dh - 0.034, s * 0.1012); patch.add(t3);
  }
  floor.group.add(patch);
  wc.patch = patch;
  const subs = [];
  for (let i = 0; i < SUB; i++) subs.push(g.si(wc.cx * SUB + i, WCZ * SUB + 2));
  wc.seal = () => {
    if (wc.broken) { breakVisual(floor, B, wc, -1, true); return; }
    for (const k of subs) { g.mv[k] = 1; g.lo0[k] = 0; g.hi0[k] = H; g.ol0[k] = 0; g.oh0[k] = H; }
  };
  wc.open = () => { for (const k of subs) { g.mv[k] = 0; g.lo0[k] = dh; g.hi0[k] = H; g.ol0[k] = dh; g.oh0[k] = H; } };
  if (wc.broken) { wc.open(); return; }
  // knock, or with the crowbar, break through
  const wp = { x: X, y: y + 1.1, z: WCZ + 0.3 };
  let strikeT = 0, strikes = 0;
  const it = floor.interact({
    pos: new THREE.Vector3(X, y + 1.1, WCZ + 0.36), radius: 0.48, reach: 1.5,
    enabled: () => !wc.isOpen,
    get hold() { return G.has('crowbar') ? 1.7 : 0; },
    onHoldStart() { strikeT = 0.0; strikes = 0; },
    onHold(k, dt) {
      strikeT -= dt;
      if (strikeT <= 0) {
        strikeT = 0.5;
        strikes++;
        G.audio.play('bang', { pos: wp, vol: 0.35 + strikes * 0.1 });
        G.audio.play('drywall', { pos: wp, vol: 0.15 + strikes * 0.05 });
        G.noise(wp.x, wp.y, wp.z, 16, 'drywall');
        G.player.shake = Math.max(G.player.shake, 0.012);
        // the board gives a little more each hit
        board.position.z = -0.006 * strikes; board.rotation.x = -0.004 * strikes;
      }
    },
    onHoldCancel() { board.position.z = 0; board.rotation.x = 0; },
    use() {
      if (!G.has('crowbar')) {
        G.audio.play('knock', { pos: wp, vol: 0.5, rev: 0.6 });
        G.noise(wp.x, wp.y, wp.z, 6, 'knock');
        G.player.shake = Math.max(G.player.shake, 0.003);
        if (!floor.knockedBack && wc.n !== 3) {
          floor.knockedBack = true;
          // something on the other side of WC-2 knocks back. Once.
          wait(1.9, () => G.audio.play('knock', { pos: { x: 14.5, y: y + 0.9, z: WCZ + 3.2 }, vol: 0.32, rev: 1.2, occl: 0.5 }));
        }
        return;
      }
      wc.isOpen = true;
      G.audio.play('drywall', { pos: wp, vol: 1.2 });
      G.audio.play('bang', { pos: wp, vol: 0.8 });
      G.noise(wp.x, wp.y, wp.z, 32, 'drywall');
      G.player.shake = 0.03;
      G.player.fear = Math.min(1, (G.player.fear || 0) + 0.05);
      breakVisual(floor, null, wc, 1, false);
      wc.open();
      g.buildNav(0.3);
    },
  });
  wc.it = it;
}

// rip the board out. dir: +1 = broken in from the corridor, -1 = broken out from inside the room
function breakVisual(floor, Bstatic, wc, dir, fromInside) {
  const g = floor.grid, dh = g.doorH;
  const X = wc.cx + 0.5, zc = WCZ + 0.5;
  floor.group.remove(wc.patch);
  wc.isOpen = true;
  const B = new Builder();
  const r = mulberry32(wc.n * 31 + 7);
  // what's left of the board: a sheet with a ragged hole torn through it
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0); shape.lineTo(0.5, 0); shape.lineTo(0.5, dh); shape.lineTo(-0.5, dh); shape.lineTo(-0.5, 0);
  const hole = new THREE.Path();
  const N = 30;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    // a squarish tear, so it stays wide all the way up to head height: you can actually walk through it
    const jx = 0.43 + (r() - 0.5) * 0.06, jy = 0.94 + (r() - 0.5) * 0.1;
    const ca = Math.cos(a), sa = Math.sin(a);
    let hx = Math.sign(ca) * Math.abs(ca) ** 0.55 * jx, hy = 1.02 + Math.sign(sa) * Math.abs(sa) ** 0.55 * jy;
    hx = Math.max(-0.46, Math.min(0.46, hx)); hy = Math.max(0.07 + r() * 0.04, Math.min(dh - 0.08, hy));
    if (i === 0) hole.moveTo(hx, hy); else hole.lineTo(hx, hy);
  }
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -0.008);
  const uvs = geo.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 0.5, uvs.getY(i) / 2.8);
  B.geo('wall_reno', geo, X, 0, zc + dir * 0.04, 0);
  // broken gypsum showing at the torn edge: the same hole, a hair larger, in bare core
  const edge = new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false, curveSegments: 1 });
  edge.scale(1.0, 1.0, 1.0); edge.translate(0, 0, dir > 0 ? 0.008 : -0.012);
  B.geo('gypsum', edge, X, 0, zc + dir * 0.04, 0);
  // debris: most of it lands on the side the blows were going
  for (let i = 0; i < 36; i++) {
    const far = r() < 0.78 ? dir : -dir;
    const d = 0.15 + r() * (far === dir ? 1.6 : 0.5);
    const q = r(), s = 0.025 + q * q * 0.2;
    const th = s > 0.12 ? 0.013 : 0.012 + r() * 0.02;
    B.box(r() < 0.35 ? 'wall_reno_fin' : 'gypsum', X + (r() - 0.5) * 1.3, 0.002, zc + far * d, s, th, s * (0.4 + r() * 0.8), r() * 6, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }
  for (let i = 0; i < 4; i++) B.box('gypsum_dust', X + (r() - 0.5) * 1.2, 0.001, zc + dir * (0.3 + r() * 1.0), 0.5 + r() * 0.5, 0.001, 0.4 + r() * 0.4, r() * 3);
  if (fromInside) {
    // scratches on the room side of the board, low and high
    const sc = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 1 });
    for (let i = 0; i < 18; i++) {
      const sx = (r() < 0.5 ? -1 : 1) * (0.53 + r() * 0.41), sy = 0.3 + r() * 1.9;
      B.box(sc, X + sx, sy, zc + 0.1015, 0.006, 0.12 + r() * 0.3, 0.003, 0, 0, (r() - 0.5) * 0.5);
    }
  }
  const grp = new THREE.Group();
  B.finish(grp);
  floor.group.add(grp);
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
  grp.position.set(14.92, 1.952, 21.72); grp.rotation.y = -0.62;
  floor.group.add(grp);
  heldModel('crowbar', grp);
  let taken = false;
  takes('crowbar', () => { taken = true; if (grp.parent) grp.parent.remove(grp); });
  floor.interact({
    pos: new THREE.Vector3(14.64, y + 1.9, 21.5), radius: 0.24, reach: 1.9, looseAim: true, hlObj: grp, itemName: 'Crowbar',
    enabled: () => !taken,
    use() {
      taken = true;
      const pl = G.player, cam = G.cam, p0 = cam.position.clone(), yaw = pl.yaw, pitch = pl.pitch;
      const pos = pl.pos.clone();
      // reach up on your toes and drag it off the edge
      const toward = Math.atan2(-(14.64 - p0.x), -(21.5 - p0.z));
      const up = Math.atan2(y + 1.9 - p0.y, Math.hypot(14.64 - p0.x, 21.5 - p0.z));
      camPath({
        dur: 1.05,
        keys: [
          { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw, pitch },
          { t: 0.45, x: p0.x, y: p0.y + 0.09, z: p0.z, yaw: toward, pitch: up + 0.05, roll: 0.02 },
          { t: 1, x: p0.x, y: p0.y, z: p0.z, yaw: toward, pitch: Math.max(pitch, up - 0.5) },
        ],
        events: [{ t: 0.4, fn: () => {
          G.audio.play('clack', { pos: { x: 14.8, y: y + 1.95, z: 21.6 }, vol: 0.5 });
          takeIntoHand(grp, { id: 'crowbar', name: 'Crowbar', desc: 'Ray\'s.' });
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
  g.rasterBox(x - s * 0.85, z - s * 0.8, x + s * 0.85, z + s * 0.8, s * 1.1, { occ: false });
}
// (x, z): 4 cm off the face they lean on; ry: the way to it
function leanBoards(B, x, z, ry) {
  B.push(x, 0, z, ry);
  for (let i = 0; i < 3; i++) B.box('wall_reno_fin', 0, 0, 0.06 + i * 0.018, 1.2, 2.38, 0.015, 0, -0.07);
  B.pop();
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
function flippedDesk(B, g, x, z, ry) {
  B.push(x, 0, z, ry);
  B.box('desk', 0, 0, 0, 1.6, 0.8, 0.04);
  B.box('steel_dark', -0.75, 0.04, 0.38, 0.05, 0.05, 0.7); B.box('steel_dark', 0.75, 0.04, 0.38, 0.05, 0.05, 0.7);
  B.box('painted_metal', 0.5, 0.05, 0.25, 0.4, 0.5, 0.42);
  B.pop();
  P.foot(g, x, z, 1.7, 0.5, ry, 0.85);
}
function carpetRolls(B, g, x, z) {
  for (let i = 0; i < 4; i++) B.cyl('fl_carpet', x + (i % 2) * 0.3, 0.14 + Math.floor(i / 2) * 0.26, z + (i % 2) * 0.13, 0.13, 0.13, 1.9, 12, Math.PI / 2, 0.1, 0);
  for (let i = 0; i < 10; i++) B.box('fl_carpet2', x + 1.2, i * 0.012, z - 0.1, 0.5, 0.011, 0.5, i * 0.04);
  // the rolls lie along z, side by side in x; the cut squares sit beside them
  g.rasterBox(x - 0.2, z - 1.0, x + 0.5, z + 1.1, 0.5, { occ: false });
  g.rasterBox(x + 0.9, z - 0.4, x + 1.5, z + 0.2, 0.15, { occ: false });
}
function dumpster(B, g, x, z, ry) {
  B.push(x, 0, z, ry);
  B.box('car_paint2', 0, 0.15, 0, 1.6, 0.85, 0.9);
  B.box('steel_dark', 0, 0.99, 0, 1.64, 0.03, 0.94);
  for (const sx of [-0.65, 0.65]) for (const sz of [-0.35, 0.35]) B.cyl('rubber', sx, 0.07, sz, 0.07, 0.07, 0.05, 8, Math.PI / 2);
  B.box('part', -0.2, 0.95, 0.05, 1.1, 0.04, 0.6, 0.3, 0.2, 0.1);
  B.box('ce_tile_dirty', 0.4, 1.0, -0.1, 0.6, 0.012, 0.6, 0.8, 0.3, 0);
  B.pop();
  P.foot(g, x, z, 1.7, 1.0, ry, 1.1);
}
function tilePile(B, g, x, z, r) {
  for (let i = 0; i < 22; i++) B.box(r() < 0.6 ? 'ce_tile_dirty' : 'ce_tile', x + (r() - 0.5) * 0.9, i * 0.013, z + (r() - 0.5) * 0.9, 0.6, 0.012, 0.6, r() * 3, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
  g.rasterBox(x - 0.75, z - 0.75, x + 0.75, z + 0.75, 0.3, { occ: false });
}
function hepa(B, g, x, z) {
  B.box('painted_metal', x, 0.08, z, 0.7, 0.9, 0.6);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.22, 0.22]) B.cyl('rubber', x + sx, 0.05, z + sz, 0.05, 0.05, 0.04, 8, Math.PI / 2);
  B.box('black', x, 0.35, z - 0.301, 0.5, 0.45, 0.004);
  for (let i = 0; i < 6; i++) B.cyl('flexduct', x + 0.1, 1.0 + i * 0.002, z - 0.15 - i * 0.27, 0.15, 0.15, 0.24, 12, Math.PI / 2 + 0.05 * i, 0, 0);
  g.rasterBox(x - 0.4, z - 0.35, x + 0.4, z + 0.35, 1.0);
}
function tyvek(B, g, x, z) {
  g.rasterBox(x - 0.3, z - 0.1, x + 0.3, z + 0.2, 1.9, { occ: false });
  B.box('steel', x, 1.8, z, 0.02, 0.02, 0.1); B.box('steel', x, 0, z - 0.07, 0.04, H, 0.04); // the tent's corner post, with the hook
  B.push(x, 0, z + 0.06, 0.1);
  B.box('tyvek', 0, 0.95, 0, 0.45, 0.85, 0.12); B.box('tyvek', -0.13, 0.15, 0, 0.16, 0.8, 0.1); B.box('tyvek', 0.13, 0.15, 0, 0.16, 0.8, 0.1);
  B.box('tyvek', -0.27, 1.05, 0, 0.1, 0.72, 0.09, 0, 0, 0.08); B.box('tyvek', 0.27, 1.05, 0, 0.1, 0.72, 0.09, 0, 0, -0.08);
  B.box('tyvek', 0, 1.78, -0.02, 0.24, 0.24, 0.1, 0, 0.3);
  B.pop();
}
function scissorLift(B, g, x, z, ry) {
  B.push(x, 0, z, ry);
  B.box('yellow_metal', 0, 0.12, 0, 2.3, 0.45, 0.8);
  for (const sx of [-0.85, 0.85]) for (const sz of [-0.42, 0.42]) B.cyl('rubber', sx, 0.15, sz, 0.15, 0.15, 0.12, 12, Math.PI / 2);
  for (const sz of [-0.36, 0.36]) for (let k = 0; k < 3; k++) {
    const yb = 0.57 + k * 0.3;
    B.push(0, yb + 0.15, sz, 0, 0, 0.25); B.box('steel_dark', 0, -0.03, 0, 2.0, 0.06, 0.05); B.pop();
    B.push(0, yb + 0.15, sz, 0, 0, -0.25); B.box('steel_dark', 0, -0.03, 0, 2.0, 0.06, 0.05); B.pop();
  }
  B.box('yellow_metal', 0, 1.47, 0, 2.4, 0.08, 0.85);
  for (const sz of [-0.4, 0.4]) { B.box('yellow_metal', 0, 2.503, sz, 2.4, 0.034, 0.034); B.box('yellow_metal', 0, 2.053, sz, 2.4, 0.034, 0.034); }
  for (const sx of [-1.18, 0, 1.18]) for (const sz of [-0.4, 0.4]) B.box('yellow_metal', sx, 1.55, sz, 0.04, 0.99, 0.04);
  for (const sx of [-1.18, 1.18]) B.box('yellow_metal', sx, 2.5, 0, 0.04, 0.04, 0.84);
  B.box('plastic_dark', 1.0, 1.55, 0.3, 0.2, 0.3, 0.14);
  B.pop();
  P.foot(g, x, z, 2.4, 0.9, ry, 2.55, { occ: false });
}
function scheduleMat() {
  const t = canvasTex(512, 276, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const mk = (s, x, y, sz, col, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.font = `${sz}px 'Segoe Print', 'Bradley Hand', 'Marker Felt', 'Comic Sans MS', cursive`; c.fillStyle = col; c.globalAlpha = 0.85; c.fillText(s, 0, 0); c.restore(); };
    mk(`FL ${floorName(PEOPLE)} — LOOK AHEAD`, 18, 36, 26, '#1a2a6a');
    mk('MON  demo N side / studs', 20, 78, 20, '#222');
    mk('TUE  abatement (tent) — KEEP SEALED', 20, 108, 20, '#222');
    mk('WED  board + tape N offices', 20, 138, 20, '#222');
    mk('THU  close in WC 1-2-3  (per R.H.)', 20, 168, 20, '#7a1a10');
    mk('FRI  paint', 20, 198, 20, '#222');
    c.strokeStyle = '#7a1a10'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 160); c.lineTo(380, 158); c.stroke();
    mk('done. dont go back in there', 250, 244, 20, '#7a1a10', -0.04);
  }, { srgb: true });
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5 });
}
function projector(floor, B, g) {
  // pull-down screen hung in front of the east windows
  B.box('steel_dark', 46.9, H - 0.08, 30.0, 0.08, 0.08, 2.6);
  B.box('emissive_white', 46.95, 1.0, 30.0, 0.005, H - 1.08, 2.4);
  B.box('steel_dark', 46.93, 0.98, 30.0, 0.03, 0.03, 2.45);
  B.box('plastic_beige', 40.2, 0.74, 30.0, 0.32, 0.12, 0.28);
  B.cyl('glass', 40.37, 0.8, 30.0, 0.035, 0.035, 0.02, 10, 0, 0, Math.PI / 2);
  P.table(B, g, 40.2, 30.0, 0, { w: 0.7, d: 0.5, mat: 'laminate' });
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
  B.plane(sm, 46.94, 1.84, 30.0, 2.3, 1.53, FE);
  floor.fixture({ x: 46.2, y: 1.8, z: 30.0, color: 0xdfe6ff, intensity: 1.5, dist: 6, on: () => G.flag('power'), flicker: 'steady', mat: sm, matInt: 0.55 });
  floor.fixture({ x: 40.5, y: 0.9, z: 30.0, color: 0xdfe6ff, intensity: 0.5, dist: 2, on: () => G.flag('power'), flicker: 'steady' });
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
