// 15: Data Center. No elevator. The NOC with its wall of feeds, the IT office, the UPS room, and the hall:
// five rows of racks, two hot aisles closed in under frosted roofs, A-side power on the north wall,
// B-side on the south. Rack D07 runs every card reader in the building and it has stopped answering.
import { STACK, CLAIMS, RECORDS, PEOPLE, DATA, ROOF, floorName } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { note, sign, tween, wait } from '../game/things.js';
import { coreDressing, emergency, screen, pipeRun } from './common.js';
import { mulberry32, clamp, damp, easeInOut } from '../util.js';
import { STAIRS } from '../world/mapdraw.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 3.0;
const RD = 1.07, RH = 2.0, RW = 0.6;
// rack rows run along z; `face` is the side the fronts look at (+1 east, -1 west)
const ROWS = [
  { id: 'A', x: 31.4, face: -1 },
  { id: 'B', x: 33.67, face: 1 },
  { id: 'C', x: 36.14, face: -1 },
  { id: 'D', x: 38.41, face: 1 },
  { id: 'E', x: 40.88, face: -1 },
];
const SEGS = [{ z0: 3.0, n: 17, first: 1 }, { z0: 15.4, n: 17, first: 18 }];
const HOT = [{ x0: 31.935, x1: 33.135 }, { x0: 36.675, x1: 37.875 }];
const D07 = { x: 38.41, z: 3.0 + 6 * RW + RW / 2 }; // 6.9
const PDU_A = { x: 34.85, z: 1.0 }; // faces +z
const PDU_B = { x: 37.85, z: 35.0 }; // faces -z
const TRAY_Y = 2.44;

defineMat('rack', () => new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5, metalness: 0.5 }));
defineMat('rack_side', () => new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.45, metalness: 0.5 }));
defineMat('crac', () => new THREE.MeshStandardMaterial({ color: 0xa9aca6, roughness: 0.5, metalness: 0.3 }));
defineMat('ups', () => new THREE.MeshStandardMaterial({ color: 0x2c2f31, roughness: 0.45, metalness: 0.4 }));
defineMat('battery', () => new THREE.MeshStandardMaterial({ color: 0x0f1011, roughness: 0.35 }));
defineMat('cord_red', () => new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.5 }));
defineMat('cord_blue', () => new THREE.MeshStandardMaterial({ color: 0x1a3a8a, roughness: 0.5 }));
defineMat('tray', () => new THREE.MeshStandardMaterial({ color: 0x6a6e70, roughness: 0.45, metalness: 0.7 }));
defineMat('strip', () => new THREE.MeshStandardMaterial({ color: 0x7d878b, roughness: 0.45, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));

// rack faces: dark server fronts with LEDs on an emissive map. Four variants blink out of step.
function rackFace(seed, rear) {
  const r = mulberry32(seed);
  const base = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, w, h);
    let y = 6;
    while (y < h - 8) {
      const u = r() < 0.6 ? 6 : r() < 0.7 ? 12 : 24;
      if (r() < 0.12) { c.fillStyle = '#111213'; c.fillRect(3, y, w - 6, u); y += u + 1; continue; } // blanking panel
      c.fillStyle = rear ? '#1a1c1e' : r() < 0.5 ? '#2a2d30' : '#1e2124';
      c.fillRect(3, y, w - 6, u);
      if (!rear) { c.fillStyle = '#0a0a0a'; for (let x = 8; x < w - 10; x += 3) c.fillRect(x, y + 1, 1, u - 2); }
      else { c.fillStyle = '#333'; c.beginPath(); c.arc(14, y + u / 2, Math.min(5, u / 2 - 1), 0, 7); c.fill(); c.beginPath(); c.arc(w - 14, y + u / 2, Math.min(5, u / 2 - 1), 0, 7); c.fill(); }
      y += u + 1;
    }
    if (rear) { c.strokeStyle = '#050505'; c.lineWidth = 1.5; for (let i = 0; i < 14; i++) { c.beginPath(); const x0 = 6 + r() * 50; c.moveTo(x0, 0); c.bezierCurveTo(x0 + (r() - 0.5) * 30, 80, x0 + (r() - 0.5) * 30, 160, 6 + r() * 50, h); c.stroke(); } }
  });
  const em = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const y = 6 + r() * (h - 12), x = rear ? (r() < 0.5 ? 8 : w - 10) : 46 + r() * 12;
      const k = r();
      c.fillStyle = k < 0.7 ? '#3dff6a' : k < 0.9 ? '#4a8aff' : '#ffa020';
      c.fillRect(x, y, 2, 1.5);
    }
  });
  return new THREE.MeshStandardMaterial({ map: base, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 1, roughness: 0.4, metalness: 0.3 });
}

function pduMat(name, side) {
  const t = canvasTex(128, 320, (c, w, h) => {
    c.fillStyle = '#2a2c2e'; c.fillRect(0, 0, w, h);
    c.fillStyle = side === 'A' ? '#8a1410' : '#1a3a8a'; c.fillRect(0, 0, w, 26);
    c.fillStyle = '#eee'; c.font = 'bold 16px Arial'; c.textAlign = 'center'; c.fillText(name, w / 2, 19);
    c.fillStyle = '#111'; c.fillRect(14, 40, w - 28, 50);
    c.fillStyle = '#7fd08a'; c.font = '13px Courier New'; c.fillText(side === 'A' ? '14.2 A' : '13.8 A', w / 2, 70);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 3; col++) {
      const x = 18 + col * 34, y = 110 + row * 24;
      c.fillStyle = '#101112'; c.fillRect(x, y, 22, 16);
      c.fillStyle = '#000'; c.fillRect(x + 6, y + 4, 3, 7); c.fillRect(x + 13, y + 4, 3, 7);
    }
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}

export const f15 = {
  level: DATA, name: floorName(DATA), H, reverb: 'server', wet: 0.3, lightningMul: 0.35,
  walls: ['wall_server', 'wall_office', 'wall_core', 'wall_rest', 'wall_conc'],
  floors: ['fl_vinyl', 'fl_carpet', 'fl_raised', 'fl_tile', 'fl_conc'],
  surf: ['tile', 'carpet', 'raised', 'tile', 'conc'],
  ceils: ['ce_tile', 'ce_dark', 'ce_tile_dirty'],
  noiseMul: 0.5,
  monsterSilent: true,
  regions: [
    [18, 13, 29, 23, { wall: 2 }],
    [23, 18, 28, 22, { wall: 3, floor: 3 }],
    [29, 0, 47, 35, { wall: 0, floor: 2, ceil: 1 }],
    [0, 0, 14, 9, { wall: 1, floor: 1 }],
    [0, 12, 12, 24, { wall: 1, floor: 1 }],
    [0, 24, 15, 35, { wall: 4, floor: 4, ceil: 2 }],
    [15, 24, 29, 35, { floor: 4, ceil: 2 }],
  ],
  amb: (p) => {
    const inHall = p.x > 29.6;
    const hot = HOT.some((h) => p.x > h.x0 && p.x < h.x1 && p.z > 3 && p.z < 25.6);
    const ups = p.x < 15.4 && p.z > 24.6;
    return { room: 0.16, fans: hot ? 0.62 : inHall ? 0.42 : 0.1, hum: ups ? 0.14 : 0.03 };
  },
  draw(m) {
    m.perimeter('W');
    m.core(DATA);
    // the hall has no windows
    m.hline(29, 47, 0); m.hline(29, 47, 35); m.vline(47, 0, 35);
    m.vline(29, 0, 12); m.vline(29, 24, 35);
    m.set(29, 10, 'h'); m.set(29, 30, 'u');
    // NOC, glass to the corridor
    m.hline(1, 13, 9, 'G'); m.set(0, 9, '#'); m.set(14, 9, '#'); m.set(7, 9, 'n'); m.vline(14, 0, 8); m.set(14, 7, 'g');
    // IT office
    m.hline(0, 12, 12); m.vline(12, 13, 23); m.set(12, 18, 'i');
    // the corridor's doors: into the west end, and through to the stair side
    m.set(14, 10, '#'); m.set(14, 11, 'j'); m.hline(13, 18, 12); m.set(16, 12, 'l');
    // UPS room
    m.hline(0, 15, 24); m.vline(15, 25, 35); m.set(15, 29, 'b'); m.set(9, 24, 'd');
    m.stairB();
  },
  doors: {
    h: { kind: 'steel', name: 'hallN', lite: true }, u: { kind: 'steel', name: 'hallS', lite: true },
    n: { kind: 'glass' }, i: {}, b: { kind: 'steel' }, d: { kind: 'steel' }, g: {}, j: { lite: true }, l: { lite: true },
  },
  build(floor, B, g) {
    const r = mulberry32(1515);
    const y = floor.y;
    coreDressing(floor, B, g, { seed: 15 });
    // ---------------- corridor ----------------
    sign(B, 'DATA CENTER  ·  AUTHORIZED PERSONNEL ONLY', 29.398, 2.45, 10.5, -Math.PI / 2, 1.8, 0.14, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 22px Arial' });
    sign(B, floorName(DATA), 19.4, 1.95, 13.398, Math.PI, 0.3, 0.26, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 54px Arial' });
    B.box('plastic_dark', 29.37, 1.2, 9.45, 0.06, 0.15, 0.1);
    P.cooler(B, g, 17.7, 11.95);
    const plate = { bg: '#26292c', fg: '#d8d2c2', font: 'bold 30px Arial' };
    sign(B, 'NOC', 14.602, 1.55, 6.6, FW, 0.3, 0.12, plate); sign(B, 'STAIR A', 15.55, 1.55, 12.398, Math.PI, 0.4, 0.12, plate); sign(B, 'BATTERY ROOM', 8.45, 1.55, 24.398, Math.PI, 0.56, 0.12, plate);
    // stair side: kit that never got further than here
    P.pallet(B, g, 14.0, 14.3, 0.1); P.boxes(B, g, 14.0, 14.3, { n: 5, seed: 1510, spread: 0.6, y: 0.13 });
    P.pallet(B, g, 14.2, 22.0, -0.2); P.boxes(B, g, 14.2, 22.0, { n: 4, seed: 1511, spread: 0.6, y: 0.13 });
    // north staging bench: servers half built
    P.table(B, g, 19.0, 1.6, 0, { w: 2.4, d: 0.8, mat: 'laminate' });
    P.table(B, g, 23.0, 1.6, 0, { w: 2.4, d: 0.8, mat: 'laminate' });
    for (const [x, z] of [[18.5, 1.6], [19.5, 1.5], [22.6, 1.65]]) { B.box('rack_side', x, 0.74, z, 0.44, 0.09, 0.6); B.box('plastic_dark', x, 0.83, z, 0.4, 0.004, 0.56); }
    for (let i = 0; i < 6; i++) B.box('plastic_dark', 23.3 + i * 0.12, 0.74, 1.4 + r() * 0.3, 0.1, 0.025, 0.15, r());
    P.boxes(B, g, 26.5, 1.4, { n: 5, seed: 1501, spread: 1.0 });
    P.boxes(B, g, 15.9, 2.0, { n: 4, seed: 1502, spread: 0.8 });
    for (const [x, z, ry] of [[19.2, 2.4, 0.3], [23.4, 2.5, -0.4]]) P.chair(B, g, x, z, ry);
    crashCart(B, g, 25.6, 5.8, 0.4);
    // ---------------- NOC ----------------
    nocRoom(floor, B, g, r);
    // ---------------- IT office ----------------
    itOffice(floor, B, g, r);
    // ---------------- UPS room ----------------
    for (let i = 0; i < 4; i++) { B.box('ups', 2.0 + i * 1.3, 0, 25.4, 1.2, 1.9, 0.8); B.box('black', 2.0 + i * 1.3, 1.3, 25.81, 0.3, 0.18, 0.005); }
    g.rasterBox(1.35, 24.95, 6.55, 25.85, 1.9);
    for (let i = 0; i < 4; i++) floor.fixture({ x: 2.0 + i * 1.3, y: 1.4, z: 26.0, color: 0x40ff60, intensity: 0.15, dist: 1.2, on: () => G.flag('power'), flicker: 'steady' });
    for (const z of [28.6, 31.4]) {
      for (const s of [-1, 1]) B.box('steel_dark', 10.5, 0, z + s * 0.38, 6.0, 0.034, 0.034); // (they stop short of Stair B)
      for (let k = 0; k < 4; k++) B.box('steel_dark', 10.5, 0.05 + k * 0.42, z, 6.0, 0.03, 0.79);
      for (let x = 7.64; x < 13.4; x += 0.24) for (let k = 0; k < 4; k++) { B.box('battery', x, 0.08 + k * 0.42, z, 0.2, 0.3, 0.32); B.box('steel', x - 0.05, 0.38 + k * 0.42, z - 0.1, 0.03, 0.012, 0.03); B.box('cord_red', x + 0.05, 0.38 + k * 0.42, z - 0.1, 0.03, 0.012, 0.03); }
      for (const xx of [7.5, 10.5, 13.5]) B.box('steel_dark', xx, 0, z, 0.04, 1.75, 0.8);
      g.rasterBox(7.45, z - 0.42, 13.55, z + 0.42, 1.75);
    }
    sign(B, 'BATTERY ROOM · NO OPEN FLAME', 7.5, 2.2, 24.62, 0, 1.4, 0.14, { bg: '#c9a227', fg: '#111', font: 'bold 22px Arial' });
    B.box('painted_metal', 15.36, 0.6, 33.0, 0.08, 1.4, 0.8);
    emergency(floor, B, 4.7, 2.5, 31.7, FE, { dist: 7, flicker: 'buzz', intensity: 0.8 });
    // ---------------- staging (south) ----------------
    for (let i = 0; i < 5; i++) P.boxes(B, g, 17.5 + i * 1.8, 33.8 + r() * 0.6, { n: 3, seed: 1520 + i, spread: 0.6 });
    palletJack(B, g, 22.0, 30.0, 0.7);
    crashCart(B, g, 26.8, 26.4, 2.0);
    for (const [x, z] of [[18.2, 27.4], [19.2, 27.6]]) { B.cyl('plywood', x - 0.044, 0.4, z - 0.143, 0.4, 0.4, 0.06, 14, Math.PI / 2, 0.3); B.cyl('plywood', x + 0.044, 0.4, z + 0.143, 0.4, 0.4, 0.06, 14, Math.PI / 2, 0.3); B.cyl('cord_blue', x, 0.4, z, 0.3, 0.3, 0.3, 14, Math.PI / 2, 0.3); g.rasterBox(x - 0.45, z - 0.3, x + 0.45, z + 0.3, 0.85); }
    emergency(floor, B, 29.3, 2.5, 30.0, FE, { dist: 7, flicker: 'dying', intensity: 0.8 });
    // ---------------- the hall ----------------
    buildHall(floor, B, g, r);
  },
  onPower(floor) { if (floor.nocDraw) floor.nocDraw(); },
};

// ---------------- the hall ----------------
function buildHall(floor, B, g, r) {
  const y = floor.y;
  const faces = [0, 1, 2, 3].map((i) => rackFace(150 + i, false));
  const rears = [0, 1].map((i) => rackFace(160 + i, true));
  const blink = faces.map((m, i) => ({ m, ph: i * 1.7, sp: 0.7 + i * 0.37 }));
  const d07Front = rackFace(171, false), d07Rear = rackFace(172, true);
  floor.updaters.push((dt) => {
    const on = G.flag('power');
    for (const b of blink) b.m.emissiveIntensity = on ? 0.75 + 0.25 * Math.sign(Math.sin(G.t * b.sp * 6 + b.ph)) : 0;
    for (const m of rears) m.emissiveIntensity = on ? 0.8 : 0;
  });
  // racks
  for (const row of ROWS) {
    for (const seg of SEGS) {
      const z0 = seg.z0, z1 = z0 + seg.n * RW;
      B.box('rack', row.x, 0, (z0 + z1) / 2, RD, RH, z1 - z0);
      g.rasterBox(row.x - RD / 2, z0, row.x + RD / 2, z1, RH);
      for (let i = 0; i < seg.n; i++) {
        const zc = z0 + i * RW + RW / 2;
        const num = seg.first + i;
        const isD07 = row.id === 'D' && num === 7;
        const fx = row.x + row.face * (RD / 2 + 0.004), bx = row.x - row.face * (RD / 2 + 0.004);
        const fry = row.face > 0 ? FW : FE, bry = row.face > 0 ? FE : FW;
        B.plane(isD07 ? d07Front : faces[(i * 7 + row.x * 3 | 0) % 4], fx, 1.0, zc, RW - 0.04, RH - 0.06, fry);
        B.plane(isD07 ? d07Rear : rears[(i + num) % 2], bx, 1.0, zc, RW - 0.04, RH - 0.06, bry);
        // door frame lines between racks
        B.box('rack_side', fx + row.face * 0.004, 0, z0 + i * RW, 0.012, RH, 0.03);
        if (row.id === 'D') sign(B, 'D' + String(num).padStart(2, '0'), fx + row.face * 0.008, 1.9, zc, fry, 0.16, 0.06, { bg: '#e6e0cc', fg: '#111', font: 'bold 40px Arial', grime: 0.05 });
      }
      // end panels with the row name
      for (const [zz, ry, lab] of [[z0 - 0.01, FS, `${row.id}${String(seg.first).padStart(2, '0')}`], [z1 + 0.01, FN, `${row.id}${String(seg.first + seg.n - 1).padStart(2, '0')}`]]) {
        B.box('rack_side', row.x, 0, zz, RD + 0.03, RH + 0.02, 0.02);
        sign(B, 'ROW ' + row.id, row.x, 1.62, zz + (ry ? -0.012 : 0.012), ry, 0.5, 0.22, { bg: '#26292c', fg: '#e6e0cc', lines: ['ROW ' + row.id, lab], font: 'bold 30px Arial' });
      }
      // ladder tray over the row
      tray(B, row.x, z0 - 0.4, row.x, z1 + 0.4);
      // the bundle along the tray drops into the end racks at both ends (no cable stops past the tray)
      for (let k = 0; k < 3; k++) { const cx = row.x - 0.12 + k * 0.1; pipeRun(B, 'cord', [[cx, RH, z0 + 0.15], [cx, TRAY_Y + 0.03, z0 + 0.15], [cx, TRAY_Y + 0.03, z1 - 0.15], [cx, RH, z1 - 0.15]], 0.014); }
      // and every other rack sends one up into it
      for (let i = 0; i < seg.n; i += 2) B.pipe('cord', [row.x + 0.1, RH, z0 + i * RW + 0.3], [row.x + 0.07, TRAY_Y + 0.03, Math.min(z0 + i * RW + 0.5, z1 - 0.25)], 0.008, 3);
    }
  }
  // hot aisle containment: frosted roof and vinyl strip curtains at each end
  const curtains = [];
  for (const h of HOT) {
    for (const seg of SEGS) {
      const z0 = seg.z0, z1 = z0 + seg.n * RW;
      B.box('glass_frosted', (h.x0 + h.x1) / 2, RH, (z0 + z1) / 2, h.x1 - h.x0, 0.02, z1 - z0);
      for (let z = z0 + 1.2; z < z1; z += 1.2) B.box('rack_side', (h.x0 + h.x1) / 2, RH + 0.02, z, h.x1 - h.x0, 0.04, 0.04);
      for (const zz of [z0, z1]) {
        B.box('rack_side', (h.x0 + h.x1) / 2, RH - 0.08, zz, h.x1 - h.x0, 0.1, 0.05);
        curtains.push(new Curtain(floor, h.x0, h.x1, zz, RH - 0.08));
      }
    }
  }
  floor.updaters.push((dt) => { for (const c of curtains) c.update(dt); });
  // cross trays to the power on the walls
  tray(B, 31.0, 2.0, 42.0, 2.0);
  tray(B, 31.0, 26.4, 42.0, 26.4);
  tray(B, 38.41, 26.4, 38.41, 34.0);
  tray(B, 34.85, 2.0, 34.85, 1.4);
  // CRAC units on the east wall
  for (const zc of [6.0, 15.0, 24.0]) {
    B.box('crac', 46.9, 0, zc, 1.0, 2.1, 2.6);
    for (let k = 0; k < 10; k++) B.box('rack_side', 46.39, 0.3 + k * 0.17, zc, 0.01, 0.03, 2.4);
    B.box('black', 46.39, 1.75, zc - 0.8, 0.01, 0.14, 0.3);
    g.rasterBox(46.35, zc - 1.3, 47.4, zc + 1.3, 2.1);
  }
  // A-side PDUs on the north wall, B-side on the south
  for (let i = 0; i < 3; i++) {
    const xa = PDU_A.x + (i - 1) * 0.85, xb = PDU_B.x + (i - 1) * 0.85;
    B.box('ups', xa, 0, PDU_A.z, 0.8, 2.0, 0.8);
    B.plane(pduMat('PDU-A' + (i + 1), 'A'), xa, 1.05, PDU_A.z + 0.405, 0.7, 1.75, FN);
    B.box('ups', xb, 0, PDU_B.z, 0.8, 2.0, 0.8);
    B.plane(pduMat('PDU-B' + (i + 1), 'B'), xb, 1.05, PDU_B.z - 0.405, 0.7, 1.75, FS);
    for (let k = 0; k < 7; k++) {
      B.pipe('cord', [xa - 0.25 + k * 0.08, 1.2 - (k % 3) * 0.1, PDU_A.z + 0.43], [xa - 0.25 + k * 0.08, 2.0, PDU_A.z + 0.36], 0.008, 3);
      B.pipe('cord', [xb - 0.25 + k * 0.08, 1.2 - (k % 3) * 0.1, PDU_B.z - 0.43], [xb - 0.25 + k * 0.08, 2.0, PDU_B.z - 0.36], 0.008, 3);
    }
  }
  g.rasterBox(PDU_A.x - 1.3, PDU_A.z - 0.4, PDU_A.x + 1.3, PDU_A.z + 0.4, 2.0);
  g.rasterBox(PDU_B.x - 1.3, PDU_B.z - 0.4, PDU_B.x + 1.3, PDU_B.z + 0.4, 2.0);
  // tape library and a fire suppression cylinder bank by the south door
  B.box('crac', 32.0, 0, 33.8, 2.4, 2.0, 1.0); B.box('glass_int', 32.0, 0.9, 33.29, 1.8, 0.8, 0.01);
  for (let k = 0; k < 12; k++) B.box('plastic_dark', 31.2 + k * 0.14, 1.0, 33.4, 0.1, 0.5, 0.12);
  g.rasterBox(30.8, 33.3, 33.2, 34.3, 2.0);
  for (let k = 0; k < 4; k++) { B.cyl('cord_red', 44.6 + k * 0.5, 0.75, 34.8, 0.2, 0.2, 1.5, 14); B.sphere('cord_red', 44.6 + k * 0.5, 1.5, 34.8, 0.2, 1, 0.6, 1); }
  g.rasterBox(44.3, 34.5, 46.3, 35.1, 1.7);
  sign(B, 'CLEAN AGENT FIRE SUPPRESSION', 45.35, 2.1, 35.36, FS, 1.4, 0.12, { bg: '#8a1410', fg: '#eee', font: 'bold 20px Arial' });
  sign(B, 'A-SIDE POWER', PDU_A.x, 2.4, 0.62, FN, 0.9, 0.18, { bg: '#8a1410', fg: '#eee', font: 'bold 30px Arial' });
  sign(B, 'B-SIDE POWER', PDU_B.x, 2.4, 35.38, FS, 0.9, 0.18, { bg: '#1a3a8a', fg: '#eee', font: 'bold 30px Arial' });
  // lights: cold aisles only, half of them out
  const coldX = [30.24, 34.9, 39.64];
  for (const x of coldX) for (const z of [7.0, 19.0]) {
    B.box('steel', x, H - 0.05, z, 0.12, 0.05, 2.4);
    const lm = new THREE.MeshStandardMaterial({ color: 0x99a0a8, emissive: 0xcfe0ff, emissiveIntensity: 0, roughness: 0.4 });
    B.box(lm, x, H - 0.07, z, 0.1, 0.02, 2.3);
    const fl = r();
    if (fl < 0.3) continue;
    floor.fixture({ x, y: H - 0.2, z, color: 0xcfe0ff, intensity: 4.5, dist: 7, on: () => G.flag('power'), flicker: fl < 0.5 ? 'dying' : fl < 0.65 ? 'strobe' : 'buzz', mat: lm, matInt: 2 });
  }
  emergency(floor, B, 29.65, 2.5, 8.6, FW, { dist: 7 });
  emergency(floor, B, 29.65, 2.5, 31.6, FW, { dist: 7, flicker: 'dying' });
  // ---------------- D07 ----------------
  buildD07(floor, B, g, d07Front, d07Rear);
}

function tray(B, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
  B.push((x0 + x1) / 2, TRAY_Y, (z0 + z1) / 2, ry);
  for (const s of [-1, 1]) B.box('tray', s * 0.2, 0, 0, 0.02, 0.06, len);
  for (let a = -len / 2 + 0.15; a < len / 2; a += 0.3) B.box('tray', 0, 0, a, 0.4, 0.015, 0.025);
  B.pop();
  for (let a = 0.6; a < len; a += 1.8) {
    const t = a / len, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    for (const s of [-1, 1]) {
      const ox = Math.cos(ry) * 0.2 * s, oz = -Math.sin(ry) * 0.2 * s;
      B.box('steel', x + ox, TRAY_Y, z + oz, 0.008, H - TRAY_Y, 0.008);
    }
  }
}

// vinyl strip curtain across a hot aisle end. Strips swing out of the way of whoever walks through.
class Curtain {
  constructor(floor, x0, x1, z, top) {
    this.floor = floor; this.z = z; this.strips = [];
    const n = 6, w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const piv = new THREE.Group();
      piv.position.set(x0 + w * (i + 0.5), top, z);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.08, top - 0.04), M('strip'));
      m.position.y = -(top - 0.04) / 2;
      piv.add(m);
      floor.group.add(piv);
      this.strips.push({ piv, x: x0 + w * (i + 0.5), ang: 0 });
    }
    this.was = false;
  }
  update(dt) {
    const agents = [];
    const p = G.player;
    if (p && p.zone && p.zone.floor === this.floor) agents.push(p.pos);
    const mo = G.monster;
    if (mo && mo.active && mo.level === this.floor.level) agents.push(mo.pos);
    let any = false;
    for (const s of this.strips) {
      let target = 0;
      for (const a of agents) {
        const across = a.z - this.z, dx = Math.abs(a.x - s.x);
        if (Math.abs(across) < 0.7 && dx < 0.5) { target = -Math.sign(across || 1) * Math.min(1.2, (1 - Math.abs(across) / 0.7) * (1 - dx / 0.5) * 2.2); any = true; }
      }
      s.ang = damp(s.ang, target, target ? 10 : 3, dt);
      s.piv.rotation.x = -s.ang + Math.sin(G.t * 1.3 + s.x * 7) * 0.012;
    }
    if (any && !this.was && G.audio) G.audio.play('plastic', { pos: { x: this.strips[2].x, y: this.floor.y + 1.2, z: this.z }, vol: 0.4 });
    this.was = any;
  }
}

// ---------------- D07: access control ----------------
function buildD07(floor, B, g, frontM, rearM) {
  const y = floor.y;
  const fx = D07.x + RD / 2, bx = D07.x - RD / 2;
  const st = { a: true, b: true, offT: 0, state: 'frozen', bootT: 0, everMaint: false };
  floor.acx = st;
  // status display on the front
  const lcd = screen(B, 0.26, 0.1, fx + 0.012, 1.52, D07.z, FW, null, { res: 128 });
  B.box('plastic_dark', fx + 0.006, 1.46, D07.z, 0.01, 0.13, 0.3);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
  led.position.set(fx + 0.014, 1.42, D07.z + 0.12); floor.group.add(led);
  const draw = () => {
    const s = st.state;
    lcd.draw((c, w, h) => {
      c.fillStyle = s === 'off' ? '#000' : '#0a1410'; c.fillRect(0, 0, w, h);
      if (s === 'off') return;
      c.fillStyle = s === 'maint' ? '#ffb040' : s === 'lockdown' ? '#ff5040' : '#8fd8a0';
      c.font = 'bold 11px Courier New'; c.textAlign = 'left';
      c.fillText('ACX-01', 6, 13);
      c.font = '10px Courier New';
      if (s === 'frozen') { c.fillText('NOT RESPONDING', 6, 28); c.fillRect(6, 34, 44, 6); c.strokeStyle = '#8fd8a0'; c.strokeRect(6, 34, 110, 6); }
      else if (s === 'boot') { c.fillText('STARTING', 6, 28); c.fillRect(6, 34, 110 * clamp(st.bootT / 4, 0, 1), 6); }
      else if (s === 'lockdown') { c.fillText('LOCKDOWN', 6, 28); c.fillText('DOORS SECURED', 6, 41); }
      else if (s === 'maint') { c.fillText('MAINT MODE', 6, 28); c.fillText('ALL DOORS RELEASED', 6, 41); }
    });
    lcd.on(s === 'off' ? 0 : 0.9);
    led.material.color.setHex(s === 'maint' ? 0xffa020 : s === 'off' ? 0x050505 : s === 'boot' ? 0x3dff6a : 0xff2a1a);
    frontM.emissiveIntensity = s === 'off' ? 0 : 1; rearM.emissiveIntensity = s === 'off' ? 0 : 0.8;
    if (floor.nocDraw) floor.nocDraw();
  };
  floor.acxDraw = draw;
  wait(0.1, draw);
  // the note on the rack, and the power labels on the top
  note(floor, 'f15_sticky', fx + 0.008, 1.27, D07.z + 0.08, { flat: false, ry: FW });
  sign(B, 'PSU-A  >  PDU-A2  (RED)', fx + 0.01, 1.83, D07.z, FW, 0.34, 0.045, { bg: '#e6e0cc', fg: '#8a1410', font: 'bold 26px Arial', grime: 0.05 });
  sign(B, 'PSU-B  >  PDU-B2  (BLUE)', fx + 0.01, 1.775, D07.z, FW, 0.34, 0.045, { bg: '#e6e0cc', fg: '#1a3a8a', font: 'bold 26px Arial', grime: 0.05 });
  // rear: the two PSUs behind the locked rear door, LEDs through the perforations
  const psuLed = [];
  for (const [k, yy] of [[0, 1.02], [1, 1.14]]) {
    B.box('rack_side', bx - 0.02, yy, D07.z, 0.03, 0.08, 0.45);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0x3dff6a }));
    l.position.set(bx - 0.04, yy + 0.04, D07.z + 0.18); floor.group.add(l); psuLed.push(l);
    sign(B, k ? 'PSU B' : 'PSU A', bx - 0.04, yy + 0.04, D07.z - 0.12, FE, 0.08, 0.03, { bg: '#e6e0cc', fg: '#111', font: 'bold 30px Arial', grime: 0 });
  }
  B.box('steel', bx - 0.014, 1.0, D07.z - 0.27, 0.03, 0.08, 0.03); // rear door lock
  floor.interact({
    pos: new THREE.Vector3(bx - 0.04, y + 1.1, D07.z), radius: 0.3, reach: 1.6,
    use() { G.audio.play('locked', { pos: { x: bx, y: y + 1.1, z: D07.z }, vol: 0.6 }); },
  });
  // cords from the rack top to the two PDUs
  const tAz = D07.z - 0.05, tBz = D07.z + 0.05;
  const plugA = { x: PDU_A.x + 0.15, y: 1.32, z: PDU_A.z + 0.42, n: 1 };
  const plugB = { x: PDU_B.x - 0.15, y: 1.32, z: PDU_B.z - 0.42, n: -1 };
  path(B, 'cord_red', [[D07.x, RH, tAz], [D07.x, TRAY_Y + 0.03, tAz], [D07.x - 0.05, TRAY_Y + 0.03, 2.1], [plugA.x, TRAY_Y + 0.03, 2.05], [plugA.x, TRAY_Y + 0.03, 1.6], [plugA.x, 2.0, plugA.z + 0.02]]);
  path(B, 'cord_blue', [[D07.x, RH, tBz], [D07.x, TRAY_Y + 0.03, tBz], [D07.x + 0.05, TRAY_Y + 0.03, 26.4], [D07.x + 0.05, TRAY_Y + 0.03, 34.0], [plugB.x, TRAY_Y + 0.03, 34.3], [plugB.x, 2.0, plugB.z - 0.02]]);
  // where each cord drops over the tray edge, a loop hangs below it so it can be followed from the floor
  for (const [mat, pts] of [['cord_red', [[D07.x - 0.03, 2.2], [D07.x - 0.03, 2.6]]], ['cord_blue', [[D07.x + 0.07, 12.0], [D07.x + 0.07, 26.0]]]]) {
    const [[x0, z0], [x1, z1]] = pts;
    for (let k = 0; k < 6; k++) { const t0 = k / 6, t1 = (k + 1) / 6; const sag = (t) => -Math.sin(t * Math.PI) * 0.14; B.pipe(mat, [x0, TRAY_Y + sag(t0), z0 + (z1 - z0) * t0], [x1, TRAY_Y + sag(t1), z0 + (z1 - z0) * t1], 0.009, 4); }
  }
  for (const [p, mat, side] of [[plugA, 'cord_red', 'a'], [plugB, 'cord_blue', 'b']]) {
    const tail = new THREE.Group(); tail.position.set(p.x, 2.0, p.z + p.n * 0.02);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 2.0 - p.y - 0.03, 6), M(mat)); c.position.y = -(2.0 - p.y - 0.03) / 2; tail.add(c);
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.05), M('plastic_dark')); plug.position.set(0, -(2.0 - p.y), -p.n * 0.0); tail.add(plug);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.03), new THREE.MeshStandardMaterial({ map: label('D07-' + side.toUpperCase(), { w: 64, h: 32, bg: '#d9c766', fg: '#111', font: 'bold 20px Arial', grime: 0 }), roughness: 0.7, side: THREE.DoubleSide }));
    tag.position.set(0.035, -(2.0 - p.y) + 0.12, p.n * 0.012); tag.rotation.y = p.n > 0 ? 0 : Math.PI; tail.add(tag);
    tail.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    floor.group.add(tail);
    p.tail = tail;
    floor.interact({
      pos: new THREE.Vector3(p.x, y + p.y, p.z + p.n * 0.03), radius: 0.16, reach: 1.7,
      use() { togglePlug(floor, st, side, p, psuLed, draw); },
    });
  }
  keep('f15.acx', {
    save: () => ({ a: st.a, b: st.b, offT: st.offT, state: st.state, bootT: st.bootT, everMaint: st.everMaint, drained: !!st.drained }),
    load(v) {
      Object.assign(st, v);
      for (const [p, side] of [[plugA, 'a'], [plugB, 'b']]) { p.tail.rotation.x = st[side] ? 0 : p.n * 0.22; p.tail.position.y = st[side] ? 2.0 : 1.96; }
      psuLed.forEach((l, k) => l.material.color.setHex(st.state === 'off' ? 0x050505 : st[k ? 'b' : 'a'] ? 0x3dff6a : 0xffa020));
    },
    after: draw,
  });
  floor.updaters.push((dt) => {
    if (!st.a && !st.b) st.offT += dt;
    if (st.state === 'boot') {
      st.bootT += dt;
      if (Math.floor(st.bootT * 4) !== Math.floor((st.bootT - dt) * 4)) draw();
      if (st.bootT >= 4) finishBoot(floor, st, draw);
    }
  });
}

function togglePlug(floor, st, side, p, psuLed, draw) {
  const y = floor.y;
  const wp = { x: p.x, y: y + p.y, z: p.z };
  const now = !st[side];
  st[side] = now;
  // the plug comes out of the socket and hangs a hand's width lower, or goes back in
  const t0 = p.tail.rotation.x, t1 = now ? 0 : p.n * 0.22;
  const y0 = p.tail.position.y, y1 = now ? 2.0 : 1.96;
  tween(0.25, (k) => { const e = easeInOut(k); p.tail.rotation.x = t0 + (t1 - t0) * e; p.tail.position.y = y0 + (y1 - y0) * e; });
  G.audio.play(now ? 'clack' : 'unplug', { pos: wp, vol: 0.7 });
  psuLed[side === 'a' ? 0 : 1].material.color.setHex(now && (st.state !== 'off') ? 0x3dff6a : 0xffa020);
  if (!now) {
    if (!st.a && !st.b) {
      // both out: the rack winds down
      st.offT = 0; st.state = 'off'; draw();
      G.audio.play('fanDown', { pos: { x: D07.x, y: y + 1.2, z: D07.z }, vol: 0.9 });
      for (const l of psuLed) l.material.color.setHex(0x050505);
    }
  } else if (st.state === 'off') {
    // power back: it boots, into MAINT if it sat dark long enough
    st.drained = st.offT >= 10;
    st.state = 'boot'; st.bootT = 0; draw();
    G.audio.play('fanUp', { pos: { x: D07.x, y: y + 1.2, z: D07.z }, vol: 1.0 });
    G.audio.play('beep', { pos: { x: D07.x + 0.6, y: y + 1.5, z: D07.z }, vol: 0.6, delay: 0.4 });
    for (let k = 0; k < 2; k++) psuLed[k].material.color.setHex(st[k ? 'b' : 'a'] ? 0x3dff6a : 0xffa020);
  }
}

function finishBoot(floor, st, draw) {
  const y = floor.y;
  const maint = st.drained || st.everMaint;
  st.state = maint ? 'maint' : 'lockdown';
  draw();
  G.audio.play(maint ? 'accept' : 'deny', { pos: { x: D07.x + 0.6, y: y + 1.5, z: D07.z }, vol: 0.7 });
  if (maint && !st.everMaint) {
    st.everMaint = true;
    G.setFlag('maint');
    // every stair door in the building lets go, one after another, up and down the shaft
    const levels = [...G.world.floors.keys()].sort((a, b) => Math.abs(a - DATA) - Math.abs(b - DATA));
    levels.forEach((L, i) => {
      const d = 1.2 + i * 0.55 + Math.random() * 0.2;
      for (const s of STAIRS) if (s.has(L)) G.audio.play('unlock', { pos: { x: s.doorX, y: L * 4 + 1.1, z: s.doorZ }, vol: L === DATA ? 1 : 1.6, delay: d + (s.turn ? 0.07 : 0), rev: 1.4 });
    });
    if (G.director && G.director.onEvent) G.director.onEvent('maint');
  }
}

function path(B, mat, pts) { for (let i = 0; i < pts.length - 1; i++) B.pipe(mat, pts[i], pts[i + 1], 0.009, 4); }

// ---------------- rooms ----------------
function nocRoom(floor, B, g, r) {
  const y = floor.y;
  // video wall on the east wall
  B.box('black', 14.34, 0.95, 4.6, 0.12, 1.72, 4.5);
  const feeds = [
    { name: 'L · LOBBY', z: 3.1, yy: 2.1 }, { name: floorName(CLAIMS) + ' · CLAIMS', z: 4.6, yy: 2.1 }, { name: floorName(RECORDS) + ' · RECORDS', z: 6.1, yy: 2.1 },
    { name: floorName(PEOPLE) + ' · WC-2', wc: true, z: 3.1, yy: 1.35 }, { name: 'STAIR A', z: 4.6, yy: 1.35 }, { name: 'ACX', z: 6.1, yy: 1.35 },
  ];
  const scr = feeds.map((f) => screen(B, 1.42, 0.72, 14.278, f.yy, f.z, FE, null, { res: 128 }));
  floor.nocDraw = () => {
    feeds.forEach((f, i) => scr[i].draw((c, w, h) => {
      const rr = mulberry32(i * 13 + 5);
      c.fillStyle = '#0b0c0c'; c.fillRect(0, 0, w, h);
      if (f.name === 'ACX') {
        const a = floor.acx;
        c.fillStyle = '#8fd8a0'; c.font = '10px Courier New';
        c.fillText('ACX-01  ' + (a ? ({ frozen: 'NO HEARTBEAT', off: 'OFFLINE', boot: 'STARTING', lockdown: 'LOCKDOWN', maint: 'MAINT' }[a.state]) : ''), 8, 18);
        for (let k = 0; k < STACK.length; k++) { const L = STACK[k].level; c.fillStyle = a && a.state === 'maint' ? '#ffb040' : '#ff5040'; c.fillText((L === ROOF ? 'STAIR A  ' : 'STAIR A/B ') + floorName(L) + '  ' + (a && a.state === 'maint' ? 'OPEN' : 'SECURED'), 8, 34 + k * 9); }
        return;
      }
      // a grainy camera view: floor lines to a vanishing point, a few boxes
      const vx = w * (0.35 + rr() * 0.3), vy = h * 0.42;
      c.strokeStyle = '#3a3e3c'; c.lineWidth = 1;
      for (let k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(vx, vy); c.lineTo(w / 2 + k * w * 0.3, h); c.stroke(); }
      c.fillStyle = '#1c1f1e'; c.fillRect(0, 0, w, vy);
      for (let k = 0; k < 4; k++) { c.fillStyle = `rgba(80,86,84,${0.3 + rr() * 0.3})`; const bw = 8 + rr() * 26, bh = 10 + rr() * 30; c.fillRect(rr() * w, vy + 4 - bh * 0.3, bw, bh); }
      if (f.wc) { c.fillStyle = '#4a504c'; c.fillRect(w * 0.45, h * 0.5, 14, 18); c.fillRect(w * 0.45 + 1, h * 0.5 - 14, 12, 14); }
      const img = c.getImageData(0, 0, w, h); const d = img.data; for (let k = 0; k < d.length; k += 4) { const n = (rr() - 0.5) * 34; d[k] += n; d[k + 1] += n; d[k + 2] += n; } c.putImageData(img, 0, 0);
      c.fillStyle = '#d8d8d0'; c.font = '9px Courier New'; c.fillText(f.name, 5, 11);
      c.fillText('FACES 0', w - 50, 11);
      c.fillText('03:14:' + String(10 + i * 7).padStart(2, '0'), 5, h - 5);
    }));
    for (const s of scr) s.on(G.flag('power') ? 0.75 : 0);
  };
  floor.fixture({ x: 13.6, y: 1.7, z: 4.6, color: 0xb0c4cc, intensity: 1.6, dist: 6, on: () => G.flag('power'), flicker: 'steady' });
  // the console desk facing the wall
  B.box('desk_dark', 10.2, 0, 4.6, 0.8, 0.74, 4.6); B.box('laminate', 10.2, 0.74, 4.6, 0.9, 0.03, 4.7);
  g.rasterBox(9.75, 2.25, 10.65, 6.95, 0.77);
  for (let k = 0; k < 4; k++) {
    const z = 3.0 + k * 1.1;
    B.box('plastic_dark', 10.35, 0.77, z, 0.16, 0.02, 0.2); B.box('plastic_dark', 10.4, 0.79, z, 0.03, 0.15, 0.04);
    B.box('plastic_dark', 10.42, 0.9, z, 0.025, 0.34, 0.56);
    B.plane(M('screen_off'), 10.405, 1.07, z, 0.53, 0.31, FW);
    B.box('plastic_dark', 9.95, 0.77, z, 0.16, 0.015, 0.44);
    P.chair(B, g, 9.2, z + (r() - 0.5) * 0.3, FE + (r() - 0.5) * 0.6, { seed: 150 + k });
  }
  B.cyl('mug', 10.0, 0.82, 5.3, 0.04, 0.035, 0.1, 10);
  note(floor, 'f15_noc', 9.95, 0.77, 4.1, { ry: -Math.PI / 2 + 0.1 });
  // printer, with the last thing it printed in the tray
  B.box('plastic_gray', 1.5, 0, 7.4, 0.6, 0.9, 0.55); B.box('plastic_beige', 1.5, 0.9, 7.4, 0.5, 0.2, 0.45);
  B.box('plastic_dark', 1.5, 0.83, 7.1, 0.4, 0.02, 0.2);
  g.rasterBox(1.15, 7.05, 1.85, 7.75, 1.1);
  note(floor, 'f15_ref', 1.5, 0.85, 7.0, { ry: 0.05, kind: 'photo' });
  P.filing(B, g, 0.95, 5.2, FE, { h: 1.35 }); P.filing(B, g, 0.95, 5.65, FE, { h: 1.35 });
  P.plant(B, g, 1.2, 1.3, { seed: 151 });
  sign(B, 'NOC', 8.6, 2.3, 9.602, 0, 0.4, 0.16, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 40px Arial' });
  P.troffer(B, 4.5, H, 4.5); P.troffer(B, 7.5, H, 2.1);
}

function itOffice(floor, B, g, r) {
  const names = ['K. Osei', 'M. Lindqvist', 'P. Natarajan', 'D. Brandt', 'J. Wexler', 'A. Sato'];
  let i = 0;
  for (const [x, z, ry] of [[2.6, 14.6, FS], [6.6, 14.6, FS], [2.6, 18.0, FN], [6.6, 18.0, FN], [2.6, 21.4, FS], [6.6, 21.4, FS]]) {
    P.desk(B, g, x, z, ry, { seed: 1530 + i, w: 1.6 });
    const pz = z + (ry === FS ? -0.361 : 0.361);
    sign(B, names[i], x - 0.4, 0.6, pz, ry, 0.24, 0.06, { bg: '#c9c4b4', fg: '#222', font: 'bold 26px Arial', grime: 0.15 });
    P.chair(B, g, x + (r() - 0.5) * 0.4, z + (ry === FS ? 0.75 : -0.75), ry + Math.PI + (r() - 0.5) * 0.7, { seed: 1540 + i });
    i++;
  }
  // Priya's desk: the badge printout, and her cardigan over the chair
  note(floor, 'f15_badge', 2.95, 0.76, 18.15, { ry: 0.25 });
  B.push(2.6, 0, 17.25, FS + 0.1); B.box('fabric_blue', 0, 0.62, 0.25, 0.5, 0.42, 0.05, 0, -0.1); B.box('fabric_blue', -0.27, 0.35, 0.18, 0.06, 0.4, 0.08, 0, 0, 0.15); B.pop();
  crashCart(B, g, 10.6, 13.3, 0.2);
  for (let k = 0; k < 3; k++) P.boxes(B, g, 10.9, 20.6 + k * 0.9, { n: 2, seed: 1550 + k, spread: 0.3 });
  P.whiteboard(B, 4.6, 1.0, 12.62, FS, 2.4, 1.1);
  const wb = canvasTex(512, 232, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#1a2a6a'; c.lineWidth = 3; c.font = "20px 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive"; c.fillStyle = '#1a2a6a';
    const box = (x, y, t) => { c.strokeRect(x, y, 96, 40); c.fillText(t, x + 8, y + 26); };
    box(20, 20, 'CAMS'); box(200, 20, 'INGEST C'); box(380, 20, 'SCORE D'); box(200, 140, 'REF  E'); box(380, 140, 'ACX D07');
    c.beginPath(); c.moveTo(116, 40); c.lineTo(200, 40); c.moveTo(296, 40); c.lineTo(380, 40); c.moveTo(428, 60); c.lineTo(428, 140); c.moveTo(296, 160); c.lineTo(380, 160); c.stroke();
    c.fillStyle = '#7a1a10'; c.fillText('why does ACX read SCORE??', 150, 220);
  });
  B.plane(new THREE.MeshStandardMaterial({ map: wb, transparent: true, roughness: 0.5 }), 4.6, 1.57, 12.66, 2.34, 1.04, 0);
  P.plant(B, g, 11.2, 23.0, { seed: 1560 });
  P.troffer(B, 4.5, H, 16.2); P.troffer(B, 4.5, H, 20.4);
  const tr = new THREE.MeshStandardMaterial({ color: 0xc9c9c2, emissive: 0xf2f4ff, emissiveIntensity: 0, roughness: 0.5 });
  B.box(tr, 8.1, H - 0.035, 18.0, 0.56, 0.006, 1.16); B.box('steel', 8.1, H - 0.03, 18.0, 0.62, 0.03, 1.22);
  floor.fixture({ x: 8.1, y: H - 0.25, z: 18.0, color: 0xe8eeff, intensity: 7, dist: 7, on: () => G.flag('power'), flicker: 'dying', mat: tr, matInt: 2.5 });
}

function crashCart(B, g, x, z, ry) {
  B.push(x, 0, z, ry);
  for (const yy of [0.15, 0.85]) B.box('plastic_dark', 0, yy, 0, 0.6, 0.03, 0.45);
  for (const sx of [-0.27, 0.27]) for (const sz of [-0.2, 0.2]) { B.box('steel_dark', sx, 0.06, sz, 0.025, 0.82, 0.025); B.sphere('rubber', sx, 0.04, sz, 0.035); }
  B.box('plastic_dark', 0, 0.88, 0.05, 0.4, 0.28, 0.03, 0, -0.3);
  B.box('plastic_dark', 0, 0.88, -0.1, 0.42, 0.02, 0.16);
  B.box('rack_side', 0, 0.18, 0, 0.4, 0.15, 0.35);
  B.pop();
  P.foot(g, x, z, 0.65, 0.5, ry, 1.0, { occ: false });
}
function palletJack(B, g, x, z, ry) {
  B.push(x, 0, z, ry);
  for (const s of [-0.28, 0.28]) B.box('yellow_metal', s, 0, 0.2, 0.16, 0.06, 1.15);
  B.box('yellow_metal', 0, 0, -0.45, 0.7, 0.2, 0.2);
  B.pipe('yellow_metal', [0, 0.2, -0.5], [0, 1.15, -0.75], 0.02, 6);
  B.box('rubber', 0, 1.15, -0.76, 0.3, 0.04, 0.04);
  B.pop();
  P.footAny(g, x, z, 0.78, 1.6, ry, 0.3, { occ: false });
}
