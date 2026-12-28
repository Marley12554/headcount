// 4: Claims. Open office. Low cubicle walls you can see over, a glass manager's office, the copy room
// with its tile off, a break room, and the town hall where the Smile Week party never got cleaned up.
import { CLAIMS, CARD, CARD_SIGN, floorName } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from '../game/keycolors.js';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { note, pickup, sign, tween, wait } from '../game/things.js';
import { coreDressing, emergency, powerTroffers, exitFixture, screen, cubeRowX, cubeRowZ, cubeDesksX, cubeDesksZ, rectMinus, tileHole, tileMesh, camPath } from './common.js';
import { mulberry32, clamp, damp } from '../util.js';
import { pushBox } from '../world/stair.js';
import { insideBoxRay } from '../world/world.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2; // which way a prop's front faces

defineMat('frosting', () => new THREE.MeshStandardMaterial({ color: 0xcfc8b4, roughness: 0.7 }));
defineMat('cake', () => new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }));
defineMat('balloon_red', () => new THREE.MeshStandardMaterial({ color: 0x7a1410, roughness: 0.35 }));
defineMat('balloon_blue', () => new THREE.MeshStandardMaterial({ color: 0x1a2e6a, roughness: 0.35 }));
defineMat('mylar', () => new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.22, metalness: 1.0 }));
defineMat('string', () => new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.9 }));
defineMat('lanyard', () => new THREE.MeshStandardMaterial({ color: 0x1a2a5a, roughness: 0.8 }));
defineMat('card_white', () => new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.35 }));
defineMat('cork', () => new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.95 }));
defineMat('coat', () => new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.95 }));
defineMat('coat2', () => new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.95 }));
defineMat('blanket', () => new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 1 }));
defineMat('duct', () => new THREE.MeshStandardMaterial({ color: 0x8c9094, roughness: 0.45, metalness: 0.7 }));
defineMat('flexduct', () => new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.5, metalness: 0.4 }));
defineMat('mug', () => new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.3 }));

const H = 2.8;
// the space above the office and copy room ceiling. Walls on this side stop at the grid.
const PL = { x0: 0.6, x1: 8.4, z0: 12.6, z1: 26.4, top: 3.8 };
const DUCT = { x0: 6.45, x1: 7.85, y0: H + 0.2, y1: H + 0.8 };
const COPY_HOLE = [3.0, 25.2, 3.6, 25.8];
const OFFICE_HOLE = [3.0, 15.0, 3.6, 15.6];
const snapX = (x) => Math.round((x - 0.3) / 0.6) * 0.6 + 0.3; // troffers sit on the 2ft grid
const snapZ = (z) => Math.round(z / 0.6) * 0.6;

const STAFF = ['Kayla M.', 'Ben O.', 'Rachel T.', 'Marcus L.', 'Sunil T.', 'Priscilla W.', 'Dan F.', 'Noor A.', 'Grant H.', 'Jess K.', 'Omar B.', 'Tina R.', 'Wes P.', 'Hollis D.', 'Yuki S.', 'Carmen V.', 'Russ E.', 'Ada N.', 'Brett C.', 'Imani J.', 'Phil G.', 'Sasha L.', 'Kev O.', 'Mona Z.', 'Ivan T.', 'Dee R.', 'Lou F.', 'Ange P.', 'Theo W.', 'Bea C.', 'Rob M.', 'June K.'];
const GONE = ['D. Ferreira', 'H. Imbert', 'T. Gill', 'A. Kowalczyk', 'J. Oyelaran'];

function cafeChair(B, g, x, z, ry, mat = 'plastic_dark') {
  B.push(x, 0, z, ry);
  for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B.box('steel_dark', lx, 0, lz, 0.025, 0.44, 0.025);
  B.box(mat, 0, 0.44, 0, 0.42, 0.04, 0.42);
  B.box(mat, 0, 0.48, 0.2, 0.42, 0.38, 0.03, 0, -0.08);
  B.pop();
  if (g) g.rasterBox(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 0.85, { occ: false });
}
function roundTable(B, g, x, z, r = 0.55) {
  B.cyl('laminate', x, 0.72, z, r, r, 0.035, 22);
  B.cyl('steel_dark', x, 0.36, z, 0.04, 0.04, 0.7, 8);
  B.cyl('steel_dark', x, 0.015, z, 0.26, 0.26, 0.03, 14);
  g.rasterBox(x - r * 0.8, z - r * 0.8, x + r * 0.8, z + r * 0.8, 0.75, { occ: false });
}
function mug(B, x, y, z, mat = 'mug') { B.cyl(mat, x, y + 0.05, z, 0.04, 0.035, 0.1, 10); B.box(mat, x + 0.045, y + 0.03, z, 0.015, 0.05, 0.01); }
function deskPlant(B, x, y, z, dead = true) {
  B.cyl('pot', x, y + 0.05, z, 0.06, 0.05, 0.1, 10);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; B.box(dead ? 'plant_dead' : 'plant', x + Math.cos(a) * 0.03, y + 0.1, z + Math.sin(a) * 0.03, 0.01, 0.16 + (i % 2) * 0.06, 0.01, a, 0, 0.3 + (i % 3) * 0.25); }
}
function coatOnChairUnused(B, x, z, ry, mat = 'coat') {
  B.push(x, 0, z, ry);
  B.box(mat, 0, 0.62, 0.25, 0.5, 0.5, 0.05, 0, -0.1);
  B.box(mat, 0, 0.3, 0.29, 0.46, 0.34, 0.04, 0, 0.05);
  B.box(mat, -0.27, 0.35, 0.18, 0.06, 0.45, 0.08, 0, 0, 0.15);
  B.pop();
}
function marker(c, text, x, y, size, color, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.font = `${size}px 'Segoe Print', 'Bradley Hand', 'Noteworthy', 'Marker Felt', 'Comic Sans MS', cursive`;
  c.fillStyle = color; c.globalAlpha = 0.86; c.fillText(text, 0, 0);
  c.restore();
}

export const f4 = {
  level: CLAIMS, name: floorName(CLAIMS), H, reverb: 'office', wet: 0.3, lightningMul: 0.65,
  walls: ['wall_office', 'wall_office2', 'wall_white', 'wall_rest', 'wall_core'],
  floors: ['fl_carpet', 'fl_carpet2', 'fl_vinyl', 'fl_tile', 'fl_lino'],
  surf: ['carpet', 'carpet', 'tile', 'tile', 'tile'],
  ceils: ['ce_tile', 'ce_tile_dirty'],
  regions: [
    [18, 13, 29, 23, { wall: 4 }],
    [18, 8, 29, 12, { wall: 1, floor: 1 }],
    [0, 12, 8, 20, { wall: 2, floor: 1 }],
    [1, 21, 7, 25, { wall: 0, floor: 4, ceil: 1 }],
    [1, 27, 12, 34, { wall: 2, floor: 2 }],
    [14, 27, 28, 34, { wall: 1, floor: 1 }],
    [23, 18, 28, 22, { wall: 3, floor: 3, ceil: 1 }],
    [40, 23, 46, 25, { wall: 1, floor: 2 }],
  ],
  skipCeil: (x, z) => (x === 3 && (z === 15 || z === 25)) || (x === 37 && z === 18) || (x === 16 && z === 10),
  breakable: (cx, cz) => (cz === 12 && cx >= 1 && cx <= 7) || (cx === 8 && cz >= 13 && cz <= 19 && cz !== 16),
  pried: (cx, cz) => cz === 13 && (cx === 27 || cx === 28),
  amb: () => ({ room: 0.1 }),
  draw(m) {
    m.perimeter('W');
    m.core(CLAIMS);
    // elevator lobby
    m.vline(18, 8, 12); m.vline(29, 8, 12);
    m.hline(18, 21, 8); m.hline(26, 29, 8);
    // manager's office, glass on two sides
    m.hline(1, 7, 12, 'G'); m.set(8, 12, '#');
    m.vline(8, 13, 19, 'G'); m.set(8, 16, 'm');
    m.hline(0, 8, 20);
    // copy room
    m.vline(8, 21, 26); m.set(8, 23, 'c');
    // break room
    m.hline(0, 13, 26); m.set(11, 26, 'b');
    m.vline(13, 27, 35);
    // town hall, glass front
    m.hline(14, 28, 26); m.hline(22, 26, 26, 'G'); m.set(20, 26, 'r'); m.set(29, 26, '#');
    m.vline(29, 27, 35);
    // cubicles
    cubeRowX(m, 2, 11, 4); cubeRowX(m, 17, 26, 4); cubeRowX(m, 32, 44, 4);
    cubeRowX(m, 32, 44, 10);
    cubeRowZ(m, 13, 22, 13);
    cubeRowZ(m, 14, 20, 34); cubeRowZ(m, 14, 20, 41);
    cubeRowZ(m, 28, 31, 34); cubeRowZ(m, 28, 31, 41);
    // the north desks are three bays, not one room 46 m long: a wall you can walk round and one with a door
    m.vline(15, 3, 8); m.hline(15, 17, 8); m.vline(30, 1, 8);
    m.hline(14, 17, 26); // (the town hall's glass starts past the west aisle)
    // across the east side: the phone room and the print room
    m.rect(32, 22, 39, 26); m.hline(39, 46, 22); m.hline(39, 46, 26);
    m.set(30, 18, '#'); m.set(31, 24, '#'); // short walls into the long aisle beside the lifts
    // every door after the walls
    m.set(29, 11, 'x'); // the lift lobby's way out east
    m.set(16, 8, 'w'); m.set(30, 7, 'i');
    m.set(13, 33, 'g'); m.set(29, 28, 'h');
    m.set(35, 22, 'j'); m.set(37, 26, 'l'); m.set(39, 24, 'u'); m.set(44, 22, 'n'); m.set(42, 26, 't');
    m.stairB();
  },
  doors: {
    m: { kind: 'glass', lock: { type: 'thumb', side: -1 }, name: 'gwen' },
    c: {}, b: {},
    r: { lite: true }, h: { lite: true }, x: { lite: true },
    w: {}, i: {}, g: {}, j: { lite: true }, l: { lite: true }, u: {}, n: {}, t: {},
  },
  build(floor, B, g) {
    const r = mulberry32(404);
    coreDressing(floor, B, g, { seed: 4 });
    let staffI = 0;
    const nextName = () => STAFF[staffI++ % STAFF.length];
    const nameplate = (text, x, y, z, ry) => sign(B, text, x, y, z, ry, 0.24, 0.06, { bg: '#c9c4b4', fg: '#222', font: 'bold 26px Arial', grime: 0.15 });
    const cubeExtras = (info, gone) => {
      // personal effects on and around a desk. info.x/z is the desk centre, s the side of the spine
      const { x, z, s, axis } = info;
      const along = (d) => (axis === 'x' ? [x + d, z] : [x, z + d]);
      const k = r();
      if (gone) return;
      if (k < 0.18) { const [px, pz] = along(-0.62); deskPlant(B, px, 0.74, pz, r() < 0.8); }
      else if (k < 0.32) { const [px, pz] = along(-0.55); mug(B, px, 0.76, pz); }
      if (r() < 0.12) {
        const mat = r() < 0.5 ? 'coat' : 'coat2';
        if (axis === 'x') { const zc = z - s * 0.48; B.box(mat, x - 0.5, 1.0, zc, 0.42, 0.4, 0.26, (r() - 0.5) * 0.15); }
        else { const xc = x - s * 0.48; B.box(mat, xc, 1.0, z - 0.5, 0.26, 0.4, 0.42, (r() - 0.5) * 0.15); }
      }
    };
    const spineName = (info, name) => {
      const { x, z, s, axis } = info;
      if (axis === 'x') { const zc = z - s * 0.48; nameplate(name, x + 0.55, 1.22, zc + s * 0.115, s < 0 ? Math.PI : 0); }
      else { const xc = x - s * 0.48; nameplate(name, xc + s * 0.115, 1.22, z + 0.55, s < 0 ? -Math.PI / 2 : Math.PI / 2); }
    };
    // a cleared desk: separated staff. Box of their things on the chair, nameplate still up.
    const cleared = (info, name) => {
      const { x, z, rot, s, axis } = info;
      P.desk(B, g, x, z, rot, { seed: 900 + info.i, w: 1.7, d: 0.7, clutter: false, monitor: false });
      const bx = axis === 'x' ? x : x + s * 0.9, bz = axis === 'x' ? z + s * 0.9 : z;
      B.box('cardboard', bx, 0, bz, 0.45, 0.32, 0.34, 0.2);
      B.box('cardboard', bx + 0.02, 0.32, bz - 0.02, 0.4, 0.02, 0.3, 0.9);
      g.rasterBox(bx - 0.25, bz - 0.25, bx + 0.25, bz + 0.25, 0.36, { occ: false });
      B.box('screen_off', x, 0.74, z, 0.5, 0.012, 0.32, 0.1); // monitor face down on the desk
      spineName(info, name);
    };
    let goneI = 0;
    const genericCb = (seedOff) => (info) => {
      const q = r();
      if (q < 0.07 && goneI < GONE.length) { cleared(info, GONE[goneI++]); return false; }
      if (q < 0.12) { // empty cubicle, chair only, maybe on its side
        const cx = info.axis === 'x' ? info.x : info.x + info.s * 0.9, cz = info.axis === 'x' ? info.z + info.s * 0.9 : info.z;
        if (r() < 0.5) { B.push(cx, 0.26, cz, r() * 6, 0, Math.PI / 2); P.chair(B, null, 0, 0, 0); B.pop(); g.rasterBox(cx - 0.6, cz - 0.6, cx + 0.6, cz + 0.6, 0.6); }
        else P.chair(B, g, cx, cz, r() * 6);
        return false;
      }
      spineName(info, nextName());
      cubeExtras(info, false);
      return true;
    };
    // ---------------- open office: cubicle pods ----------------
    cubeDesksX(B, g, 2, 11, 4, { seed: 11, cb: genericCb(1) });
    cubeDesksX(B, g, 17, 26, 4, { seed: 12, cb: genericCb(2) });
    cubeDesksX(B, g, 32, 44, 4, { seed: 13, cb: genericCb(3) });
    cubeDesksX(B, g, 32, 44, 10, { seed: 14, cb: genericCb(4) });
    cubeDesksZ(B, g, 14, 20, 34, { seed: 15, cb: genericCb(5) });
    cubeDesksZ(B, g, 14, 20, 41, { seed: 16, cb: genericCb(6) });
    cubeDesksZ(B, g, 28, 31, 34, { seed: 18, cb: genericCb(7) });
    cubeDesksZ(B, g, 28, 31, 41, { seed: 19, cb: genericCb(8) });
    // west pod, by Gwen's office. Lena sat with her back to the glass.
    let lena = null;
    cubeDesksZ(B, g, 13, 22, 13, {
      seed: 17,
      cb: (info) => {
        if (info.i === 3) { lena = info; return false; }
        if (info.i === 1) { cleared(info, 'M. Szabo'); return false; }
        spineName(info, nextName());
        cubeExtras(info, false);
        return true;
      },
    });
    // partition end caps, so the cubicle runs read as furniture
    // ---------------- Lena's desk ----------------
    {
      const { x, z } = lena; // x ~13.02, z 18.0, front faces west
      P.desk(B, g, x, z, FW, { seed: 300, w: 1.7, d: 0.7, clutter: false, monitor: false });
      spineName(lena, 'Lena M.');
      // her chair, squared up to the desk and pushed in, the way nobody leaves a chair
      P.chair(B, g, x - 0.5, z, FE);
      // laptop: base + lid leaning back, still on
      const lx = x + 0.08, lz = z + 0.05;
      B.box('plastic_dark', lx, 0.74, lz, 0.24, 0.018, 0.34, 0);
      B.box('plastic_dark', lx + 0.16, 0.75, lz, 0.012, 0.22, 0.34, 0, 0, -0.26);
      const scr = screen(B, 0.3, 0.19, lx + 0.152, 0.862, lz, -Math.PI / 2, null, { res: 160, rx: -0.26 });
      floor.lenaScr = scr;
      B.box('paper', lx + 0.19, 0.962, lz + 0.1, 0.008, 0.012, 0.05, 0, 0, -0.26); // torn tape on the lid edge
      const drawLaptop = (faces = 1, idx = 0) => scr.draw((c, w, h) => {
        c.fillStyle = '#0a1520'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#12304a'; c.fillRect(0, 0, w, 22);
        c.fillStyle = '#9fc4e0'; c.font = 'bold 13px Arial'; c.fillText('Index', 8, 15); c.textAlign = 'right'; c.fillText('L. MARSH', w - 8, 15); c.textAlign = 'left';
        c.strokeStyle = faces > 1 ? '#e0e4e8' : '#5a7a92'; c.setLineDash([5, 4]); c.lineWidth = 2; c.strokeRect(18, 34, 70, 84);
        if (faces > 1) c.strokeRect(150, 38, 64, 78);
        c.setLineDash([]);
        c.fillStyle = '#5a7a92'; c.font = '11px Arial'; c.fillText(faces > 1 ? 'FACES: 2' : 'FACES: 1', 18, 132);
        c.fillStyle = '#e8eef2'; c.font = 'bold 40px Arial'; c.textAlign = 'right'; c.fillText(idx.toFixed(1), w - 14, 100); c.textAlign = 'left';
        c.fillStyle = '#7fa6c0'; c.font = '12px Arial'; c.fillText(faces > 1 ? 'Thank you!' : 'Please look at the camera :)', 18, h - 10);
      });
      floor.drawLaptop = drawLaptop;
      drawLaptop(1, 0);
      scr.on(0.75);
      floor.fixture({ x: lx - 0.2, y: 0.95, z: lz, color: 0xbcd6ff, intensity: 0.35, dist: 2.2, on: true, flicker: 'steady' });
      note(floor, 'f4_email', x - 0.15, 0.742, z - 0.48, { ry: Math.PI / 2 + 0.12 });
      note(floor, 'f4_sticky', x - 0.9, 1.08, 16.62, { flat: false, ry: 0 });
      mug(B, x - 0.1, 0.76, z + 0.62, 'mug');
      B.box('cardboard', x + 0.1, 0.74, z - 0.62, 0.2, 0.03, 0.28, 0.1); // tissue box
      B.box('card_white', x + 0.1, 0.77, z - 0.62, 0.05, 0.03, 0.03);
    }
    // ---------------- benching desks (hot desks) ----------------
    for (let i = 0; i < 5; i++) {
      const x = 3.0 + i * 1.7;
      P.desk(B, g, x, 9.15, FN, { seed: 500 + i, w: 1.6, d: 0.7, pedestal: false });
      P.desk(B, g, x, 9.85, FS, { seed: 520 + i, w: 1.6, d: 0.7, pedestal: false });
      if (r() < 0.8) P.chair(B, g, x + (r() - 0.5) * 0.4, 8.35 - r() * 0.3, Math.PI + (r() - 0.5) * 1.2, { seed: i });
      if (r() < 0.7) P.chair(B, g, x + (r() - 0.5) * 0.4, 10.65 + r() * 0.3, (r() - 0.5) * 1.2, { seed: i + 9 });
    }
    B.box('part', 6.4, 0.76, 9.5, 8.4, 0.36, 0.03);
    // ---------------- elevator lobby ----------------
    P.whiteboard(B, 18.62, 0.95, 10.6, FE, 2.2, 1.1);
    const wb = canvasTex(1024, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      marker(c, 'SMILE WEEK  ·  FLOOR ' + floorName(CLAIMS), 40, 70, 54, '#1b3a8a', -0.01);
      const rows = [['1', 'Kayla M.', '97.2  ★'], ['2', 'Ben O.', '96.8'], ['3', 'Rachel T.', '96.1'], ['4', 'Marcus L.', '95.9']];
      rows.forEach((rw, i) => { marker(c, rw[0] + '.', 60, 140 + i * 52, 36, '#222', 0.01); marker(c, rw[1], 120, 140 + i * 52, 36, '#222', -0.005); marker(c, rw[2], 440, 140 + i * 52, 36, '#1b3a8a', 0.01); });
      marker(c, '...', 120, 345, 36, '#222');
      marker(c, '41.  Sunil T.   58.3', 60, 395, 32, '#222'); marker(c, '42.  Lena M.   55.0', 60, 440, 32, '#222');
      c.strokeStyle = 'rgba(170,20,20,.85)'; c.lineWidth = 6; c.beginPath(); c.moveTo(50, 384); c.lineTo(440, 380); c.moveTo(50, 430); c.lineTo(440, 428); c.stroke();
      marker(c, "We're 0.4 behind 8.", 600, 200, 40, '#a81c1c', -0.04);
      marker(c, 'Come on people!!', 620, 252, 40, '#a81c1c', -0.04);
      c.strokeStyle = 'rgba(168,28,28,.85)'; c.lineWidth = 7;
      c.beginPath(); c.arc(790, 390, 70, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(790, 395, 44, 0.25, Math.PI - 0.25); c.stroke();
      c.fillStyle = 'rgba(168,28,28,.85)'; c.beginPath(); c.arc(765, 368, 7, 0, 7); c.fill(); c.beginPath(); c.arc(815, 368, 7, 0, 7); c.fill();
    });
    B.plane(new THREE.MeshStandardMaterial({ map: wb, transparent: true, roughness: 0.4 }), 18.635, 1.52, 10.6, 2.16, 1.06, FW);
    note(floor, 'f4_board', 18.66, 1.52, 10.6, { mesh: false, radius: 0.75, reach: 2.6 });
    sign(B, 'HAVERLY  ·  CLAIMS', 20.0, 1.95, 8.62, 0, 2.2, 0.22, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 34px Arial' });
    sign(B, '4', 27.7, 1.95, 8.62, 0, 0.3, 0.3, { bg: '#26292c', fg: '#d8d2c2', font: 'bold 54px Arial' });
    // bench + plants
    B.box('desk_dark', 22.0, 0.42, 11.6, 1.6, 0.06, 0.45); for (const dx of [-0.7, 0.7]) B.box('steel_dark', 22.0 + dx, 0, 11.6, 0.05, 0.42, 0.4);
    g.rasterBox(21.2, 11.37, 22.8, 11.83, 0.48, { occ: false });
    P.plant(B, g, 19.25, 9.25, { seed: 41 }); P.plant(B, g, 28.75, 9.25, { seed: 42, h: 1.4 });
    // banner over the lobby opening, both faces
    const ban = canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h);
      const cols = ['#c0392b', '#d68910', '#1f618d', '#239b56'];
      'SMILE WEEK!'.split('').forEach((ch, i) => { c.fillStyle = cols[i % 4]; c.font = 'bold 92px Arial'; c.fillText(ch, 40 + i * 86, 100); });
    });
    const banM = new THREE.MeshStandardMaterial({ map: ban, roughness: 0.8 });
    B.plane(banM, 23.95, 2.42, 8.58, 3.6, 0.42, 0, 0, 0.02);
    B.plane('paper', 23.95, 2.42, 8.56, 3.6, 0.42, Math.PI, 0, -0.02);
    for (const dx of [-1.8, 1.8]) B.box('string', 23.95 + dx, 2.6, 8.57, 0.004, 0.2, 0.004);
    // in front of the forced doors: a shoe, and drag marks
    B.box('leather', 28.3, 0, 12.75, 0.11, 0.09, 0.27, 0.7);
    B.box('leather', 28.3 + 0.03, 0.04, 12.66, 0.09, 0.06, 0.08, 0.7);
    g.rasterBox(28.1, 12.55, 28.5, 12.95, 0.1, { occ: false });
    for (let i = 0; i < 4; i++) B.box('black', 27.95 + i * 0.07, 0.002, 12.2, 0.02, 0.001, 1.6, 0.05 * i);
    P.papers(B, 23.5, 11.4, { n: 5, seed: 71, spread: 1.6 });
    // ---------------- Gwen's office ----------------
    P.desk(B, g, 4.3, 16.4, FW, { seed: 77, w: 1.9, d: 0.9, dark: true, clutter: false, webcam: true });
    P.chair(B, g, 3.45, 16.55, FE + 0.3);
    P.chair(B, g, 5.6, 15.9, FW + 0.25); P.chair(B, g, 5.65, 17.0, FW - 0.2);
    B.box('desk_dark', 0.95, 0, 16.4, 0.6, 0.7, 2.4); g.rasterBox(0.65, 15.2, 1.25, 17.6, 0.72);
    P.frame(B, 0.95, 0.83, 15.7, FE, 0.16, 0.2, 'art2');
    P.frame(B, 0.95, 0.82, 16.3, FE + 0.2, 0.14, 0.18, 'art1');
    deskPlant(B, 0.95, 0.7, 17.2, true);
    P.bookshelf(B, g, 2.1, 20.18, FN, { w: 1.6, h: 2.0, seed: 33 });
    P.bookshelf(B, g, 3.75, 20.18, FN, { w: 1.6, h: 2.0, seed: 34, fill: 0.6 });
    P.filing(B, g, 6.9, 20.08, FN, { h: 1.3, drawers: 4 });
    P.plant(B, g, 1.3, 13.3, { seed: 51, h: 1.5 });
    // coat stand with her coat still on it
    B.cyl('steel_dark', 7.6, 0.9, 13.3, 0.015, 0.015, 1.8, 8); B.cyl('steel_dark', 7.6, 0.01, 13.3, 0.2, 0.2, 0.02, 12);
    B.box('coat2', 7.6, 0.75, 13.38, 0.42, 1.0, 0.12, 0.3); B.box('coat2', 7.6, 1.55, 13.32, 0.2, 0.2, 0.1, 0.3);
    g.rasterBox(7.35, 13.05, 7.85, 13.55, 1.8);
    // desk things: phone with a blinking message light, closed laptop, papers
    B.box('plastic_dark', 3.95, 0.765, 17.05, 0.2, 0.06, 0.22, 0.3);
    const vm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.012), M('led_red'));
    vm.position.set(3.9, 0.83, 17.12); floor.group.add(vm);
    floor.updaters.push(() => { vm.visible = (G.t % 2.2) < 0.25; });
    B.box('plastic_dark', 4.4, 0.765, 16.9, 0.24, 0.02, 0.33, 0.1);
    for (let i = 0; i < 3; i++) B.box('paper', 4.05 + i * 0.05, 0.766 + i * 0.002, 16.0, 0.21, 0.002, 0.297, 0.2 - i * 0.3);
    sign(B, 'G. PRUITT  ·  CLAIMS MANAGER', 8.602, 1.55, 15.6, FW, 0.5, 0.07, { bg: '#c9c4b4', fg: '#222', font: 'bold 24px Arial' });
    // the card
    pickup(floor, {
      id: 'card2', name: 'Blue elevator card', desc: `G. Pruitt · Claims · Floors ${CARD.map(floorName).join(', ')}`,
      x: 4.6, y: 0.765, z: 15.85, radius: 0.14, reach: 1.7,
      build(grp) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.003, 0.086), keyMat('card2')); c.rotation.y = 0.35; grp.add(c);
        const cf = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.084), plateMat('card2', 0.052, 0.084, CARD_SIGN)); cf.rotation.order = 'YXZ'; cf.rotation.set(-Math.PI / 2, 0.35, 0); cf.position.y = 0.0019; grp.add(cf);
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.012), M('steel')); st.position.set(-0.012, 0.002, -0.05); grp.add(st);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const s = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.002, 0.07), M('lanyard'));
          s.position.set(-0.02 + Math.cos(a) * 0.1, 0.001, -0.17 + Math.sin(a) * 0.12); s.rotation.y = -a; grp.add(s);
        }
      },
    });
    // ---------------- copy room ----------------
    P.copier(B, g, 3.3, 25.5, FN);
    tileHole(floor, B, 3.0, 25.2, { mat: 'ce_tile_dirty' });
    const lean = tileMesh(3.0, 25.2); lean.position.set(4.55, 0.31, 26.36); lean.rotation.x = -(Math.PI / 2 - 0.14); floor.group.add(lean);
    note(floor, 'f4_copy', 2.98, 1.052, 25.38, { ry: 0.2 });
    B.box('paper', 2.73, 0.69, 25.5, 0.2, 0.004, 0.28, 0.1, 0, 0.2); // jammed sheet in the output tray
    P.papers(B, 3.8, 24.6, { n: 14, seed: 81, spread: 1.8 });
    P.bookshelf(B, g, 2.4, 20.82, FS, { w: 2.4, h: 1.9, seed: 82, fill: 0.95 });
    B.box('painted_metal', 7.92, 0, 21.3, 0.46, 2.0, 0.9); g.rasterBox(7.69, 20.85, 8.4, 21.75, 2.0);
    B.box('steel', 7.68, 1.0, 21.05, 0.02, 0.12, 0.02); B.box('steel', 7.68, 1.0, 21.55, 0.02, 0.12, 0.02);
    P.table(B, g, 6.4, 25.95, 0, { w: 1.8, d: 0.7, mat: 'laminate' });
    B.box('steel_dark', 6.0, 0.74, 25.95, 0.45, 0.02, 0.4, 0.05); B.box('steel', 6.18, 0.76, 25.8, 0.04, 0.03, 0.42, 0.05, 0, 0.3);
    for (let i = 0; i < 4; i++) B.box('card_white', 6.95, 0.74 + i * 0.055, 25.95, 0.3, 0.054, 0.22, (i % 2) * 0.08);
    P.bin(B, g, 7.8, 24.6); P.bin(B, g, 7.8, 25.2);
    P.poster(B, 'safety', 8.38, 1.55, 22.2, 0.45, 0.6, -Math.PI / 2);
    // ---------------- break room ----------------
    P.counter(B, g, 6.0, 26.92, FS, { w: 2.6 }); // (Stair B stands in the room's west end)
    B.box('laminate', 6.0, 1.42, 26.78, 2.6, 0.72, 0.34); B.box('steel_dark', 6.0, 1.41, 26.95, 2.6, 0.01, 0.01);
    P.fridge(B, g, 7.75, 26.98, FS);
    sign(B, 'PLEASE LABEL YOUR FOOD', 7.75, 1.35, 27.372, 0, 0.36, 0.1, { bg: '#e8e2d0', fg: '#222', font: 'bold 20px Arial' });
    B.box('plastic_dark', 7.08, 0.92, 27.0, 0.22, 0.36, 0.25); B.cyl('glass_int', 7.08, 1.0, 26.93, 0.06, 0.06, 0.12, 12); // coffee maker
    mug(B, 5.5, 0.92, 27.1); mug(B, 5.8, 0.92, 26.95, 'plastic_beige'); mug(B, 6.2, 0.92, 27.12);
    P.vending(B, g, 12.47, 29.0, FW); P.vending(B, g, 12.47, 30.15, FW);
    floor.fixture({ x: 11.6, y: 1.25, z: 30.0, color: 0xbcd2ff, intensity: 3.2, dist: 5.5, on: () => G.flag('power'), flicker: 'buzz' });
    P.cooler(B, g, 12.6, 31.4);
    // four tables on an even grid
    const TX = [6.7, 9.5], TZ = [30.3, 32.9];
    for (const tz of TZ) for (const tx of TX) roundTable(B, g, tx, tz);
    for (const tz of TZ) for (const tx of TX) {
      const n = 3 + Math.floor(r() * 2);
      P.tableChairs(B, g, tx, tz, { n, dist: 0.82, seed: Math.round(tx * 10 + tz), start: r() < 0.5 ? 0 : Math.PI / 4, mess: 0.6, chair: (B, g, x, z, ry) => cafeChair(B, g, x, z, ry) });
    }
    B.box('cardboard', 9.5, 0.74, 30.3, 0.42, 0.04, 0.42, 0.4); mug(B, 6.9, 0.74, 30.0); mug(B, 9.7, 0.74, 32.7, 'plastic_beige');
    P.couch(B, g, 10.2, 34.95, FN, { w: 2.0 });
    B.box('cork', 9.75, 1.0, 26.612, 1.5, 0.9, 0.02);
    for (let i = 0; i < 7; i++) B.plane('paper', 9.2 + (i % 4) * 0.36, 1.2 + Math.floor(i / 4) * 0.42 + r() * 0.05, 26.624, 0.2, 0.27, 0, 0, (r() - 0.5) * 0.2);
    P.poster(B, 'smile', 13.398, 1.55, 32.2, 0.5, 0.7, -Math.PI / 2);
    P.bin(B, g, 8.55, 26.95);
    emergency(floor, B, 12.86, 2.45, 28.6, -Math.PI / 2, { dist: 7, flicker: 'buzz', intensity: 1.3 });
    // the extinguisher, on its bracket by the door
    B.box('steel_dark', 13.385, 1.0, 27.75, 0.03, 0.16, 0.12);
    sign(B, 'FIRE EXTINGUISHER', 13.398, 1.82, 27.75, -Math.PI / 2, 0.34, 0.1, { bg: '#9e1c12', fg: '#f2ece0', font: 'bold 22px Arial' });
    pickup(floor, {
      id: 'extinguisher', name: 'Fire extinguisher', desc: 'Heavy. Half full.',
      x: 13.292, y: 0.62, z: 27.75, radius: 0.2, reach: 1.8,
      build(grp) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 14), M('door_fire')); body.position.y = 0.24; grp.add(body);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.08, 10), M('steel_dark')); top.position.y = 0.52; grp.add(top);
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.03), M('steel')); hd.position.set(0.03, 0.58, 0); grp.add(hd);
        const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), M('rubber')); hose.position.set(-0.08, 0.36, 0.02); hose.rotation.z = 0.15; grp.add(hose);
        const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.16, 14, 1, true), M('paper')); lbl.position.y = 0.24; grp.add(lbl);
      },
    });
    // ---------------- town hall ----------------
    P.table(B, g, 21.0, 31.0, 0, { w: 7.2, d: 1.4, mat: 'desk_dark', chairs: 1, seed: 9 });
    // the cake, one slice gone, going grey
    B.box('cardboard', 19.6, 0.74, 30.95, 0.55, 0.01, 0.42);
    B.geo('cake', new THREE.CylinderGeometry(0.19, 0.19, 0.09, 24, 1, false, 0.4, Math.PI * 2 - 0.8), 19.6, 0.795, 30.95);
    B.geo('frosting', new THREE.CylinderGeometry(0.195, 0.195, 0.02, 24, 1, false, 0.4, Math.PI * 2 - 0.8), 19.6, 0.85, 30.95);
    const cakeTop = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#cfc8b4'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a2a2a'; c.font = 'bold 15px Georgia'; c.textAlign = 'center'; c.fillText('CONGRATS', 64, 56); c.fillText('KAYLA', 64, 76); c.fillStyle = 'rgba(90,110,70,.35)'; c.beginPath(); c.arc(40, 92, 16, 0, 7); c.fill(); });
    B.geo(new THREE.MeshStandardMaterial({ map: cakeTop, roughness: 0.7 }), new THREE.CircleGeometry(0.19, 24, -Math.PI / 2 + 0.4, Math.PI * 2 - 0.8).rotateX(-Math.PI / 2), 19.6, 0.861, 30.95);
    for (const th of [0.4, -0.4]) { B.box('cake', 19.6 + 0.095 * Math.sin(th), 0.75, 30.95 + 0.095 * Math.cos(th), 0.004, 0.09, 0.19, th); B.box('frosting', 19.6 + 0.095 * Math.sin(th), 0.84, 30.95 + 0.095 * Math.cos(th), 0.006, 0.02, 0.19, th); }
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; B.cyl('card_white', 21 + Math.cos(a) * 1.7 * (1 + (i % 2) * 0.5), 0.745, 31 + Math.sin(a) * 0.45, 0.1, 0.09, 0.01, 14); }
    for (const [hx, hy, hz, rz] of [[22.6, 0.75, 30.7, 0], [18.2, 0.5, 32.05, 0], [24.4, 0.065, 33.1, 1.5]]) {
      B.push(hx, hy, hz, 0, 0, rz); B.geo('balloon_blue', new THREE.ConeGeometry(0.065, 0.17, 10), 0, 0.085, 0); B.pop();
    }
    g.rasterBox(24.2, 32.95, 24.6, 33.25, 0.13, { occ: false }); // the hat on the floor
    // banner taped inside the glass
    const kb = canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#efe6cc'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f3f8a'; c.font = 'bold 62px Arial'; c.fillText('CONGRATULATIONS KAYLA!', 30, 70);
      c.fillStyle = '#b8401c'; c.font = 'bold 34px Arial'; c.fillText(`97.2  ·  #1 ON FLOOR ${floorName(CLAIMS)}  ·  :)`, 220, 116);
    });
    B.plane(new THREE.MeshStandardMaterial({ map: kb, roughness: 0.8 }), 24.6, 2.15, 26.612, 4.4, 0.55, 0, 0, -0.004);
    B.plane('paper', 24.6, 2.15, 26.388, 4.4, 0.55, Math.PI, 0, 0.004);
    // balloons: three still up, sagging; two dead on the floor
    const balloons = [];
    for (const [bx, by, bz, mat, s] of [[22.8, 2.45, 29.4, 'mylar', 1], [16.4, 2.2, 33.6, 'balloon_red', 0.85], [25.9, 1.75, 32.9, 'balloon_red', 0.7]]) {
      const grp = new THREE.Group(); grp.position.set(bx, by, bz);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 16, 12), M(mat)); b.scale.set(1, mat === 'mylar' ? 1 : 1.12, mat === 'mylar' ? 0.32 : 1); b.castShadow = true; grp.add(b);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.004, by - 0.05, 0.004), M('string')); st.position.y = -(by - 0.05) / 2 - 0.2 * s; grp.add(st);
      floor.group.add(grp); balloons.push({ grp, ph: r() * 6, y: by });
    }
    floor.updaters.push((dt) => { for (const bl of balloons) { bl.grp.rotation.y = Math.sin(G.t * 0.17 + bl.ph) * 0.6; bl.grp.position.y = bl.y + Math.sin(G.t * 0.4 + bl.ph) * 0.015; } });
    B.sphere('balloon_red', 14.3, 0.06, 28.1, 0.11, 1.3, 0.45, 1); B.sphere('balloon_blue', 27.9, 0.05, 34.6, 0.1, 1.2, 0.4, 0.9);
    g.rasterBox(14.1, 27.95, 14.5, 28.25, 0.1, { occ: false }); g.rasterBox(27.7, 34.45, 28.1, 34.75, 0.1, { occ: false });
    // projector screen + projector, TV that wakes up when someone comes in
    B.box('steel_dark', 13.64, 2.55, 31.0, 0.08, 0.08, 2.6); B.plane('card_white', 13.605, 1.75, 31.0, 2.4, 1.5, FW);
    B.box('plastic_gray', 20.6, 2.52, 31.0, 0.36, 0.12, 0.3); B.box('steel_dark', 20.6, 2.64, 31.0, 0.03, 0.16, 0.03);
    B.box('plastic_dark', 29.37, 0.95, 31.0, 0.06, 1.0, 1.7);
    const tv = screen(B, 1.6, 0.9, 29.335, 1.45, 31.0, FE, null, { res: 288 });
    let tvOn = false;
    keep('f4.tv', { save: () => tvOn, load: (v) => { if (v) { tvOn = true; drawTV(); tv.on(0.85); } } });
    const tvFx = floor.fixture({ x: 28.8, y: 1.45, z: 31.0, color: 0xa8c4ff, intensity: 2.2, dist: 6.5, on: () => tvOn, flicker: 'steady' });
    const drawTV = () => tv.draw((c, w, h) => {
      c.fillStyle = '#071019'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#0f2a44'; c.fillRect(0, 0, w, 46);
      c.fillStyle = '#a8c8e8'; c.font = 'bold 24px Arial'; c.fillText(`FLOOR ${floorName(CLAIMS)}  ·  LIVE INDEX`, 20, 31);
      c.fillStyle = '#ff5a4a'; c.beginPath(); c.arc(w - 30, 23, 8, 0, 7); c.fill();
      c.fillStyle = '#7fa6c0'; c.font = '20px Arial'; c.fillText('FACES DETECTED', 26, 100);
      c.fillStyle = '#e8eef2'; c.font = 'bold 64px Arial'; c.fillText('1', 26, 168);
      c.fillStyle = '#7fa6c0'; c.font = '20px Arial'; c.fillText('FLOOR AVERAGE', 270, 100);
      c.fillStyle = '#e8eef2'; c.font = 'bold 64px Arial'; c.fillText('0.0', 270, 168);
      c.fillStyle = '#7fa6c0'; c.font = 'bold 24px Arial'; c.fillText('Please smile  :)', 26, 236);
      for (let i = 0; i < 42; i++) { c.fillStyle = i === 41 ? '#c8d8e8' : '#1a2836'; c.fillRect(270 + (i % 14) * 16, 200 + Math.floor(i / 14) * 18, 12, 14); }
    });
    floor.updaters.push(() => {
      const p = G.player;
      if (tvOn || !G.flag('power') || !p.zone || p.zone.floor !== floor) return;
      if (p.pos.x > 13.4 && p.pos.x < 28.6 && p.pos.z > 27.2 && p.pos.z < 35) {
        tvOn = true; drawTV();
        G.audio.play('buzz', { pos: { x: 28.7, y: floor.y + 1.45, z: 31 }, dur: 0.25 });
        G.audio.play('clack', { pos: { x: 28.7, y: floor.y + 1.45, z: 31 }, vol: 0.3 });
        tween(1.2, (k) => tv.on(k < 0.15 ? (Math.random() < 0.5 ? 0.9 : 0.05) : 0.85));
      }
    });
    emergency(floor, B, 13.14, 2.45, 28.4, Math.PI / 2, { dist: 7, flicker: 'dying', intensity: 1.0 });
    // ---------------- around the core ----------------
    for (const z of [14.0, 14.45, 14.9]) P.filing(B, g, 18.1, z, FW, { h: 1.05, drawers: 3 });
    P.copier(B, g, 30.1, 17.0, FE);
    P.plant(B, g, 30.1, 22.6, { seed: 61 }); P.plant(B, g, 17.8, 12.2, { seed: 62 });
    P.poster(B, 'evac', 25.0, 1.55, 23.62, 0.45, 0.6, 0);
    P.poster(B, 'index', 18.38, 1.55, 16.8, 0.5, 0.7, -Math.PI / 2);
    P.cooler(B, g, 29.95, 21.0);
    // window aisles
    P.couch(B, g, 46.95, 20.0, FW, { w: 2.0, mat: 'couch' });
    P.plant(B, g, 47.0, 18.4, { seed: 63, h: 1.6 }); P.plant(B, g, 47.0, 21.6, { seed: 64 });
    P.plant(B, g, 15.9, 1.2, { seed: 65 }); P.plant(B, g, 31.0, 1.2, { seed: 66, h: 1.5 });
    P.copier(B, g, 15.95, 4.6, FE);
    phoneRoom(floor, B, g); printRoom(floor, B, g); bays(floor, B, g);
    P.papers(B, 37.0, 13.4, { n: 6, seed: 91, spread: 2 }); P.papers(B, 10.5, 23.5, { n: 4, seed: 92, spread: 1.2 });
    // missing tiles: black above
    tileHole(floor, B, 37.2, 18.0, { void: true });
    tileHole(floor, B, 16.2, 10.2, { void: true });
    B.box('ce_tile', 37.6, 0.002, 18.7, 0.4, 0.015, 0.3, 0.6); B.box('ce_tile', 37.2, 0.002, 18.1, 0.25, 0.015, 0.2, 2.1);
    B.box('ce_tile', 16.4, 0.002, 10.9, 0.58, 0.015, 0.58, 0.3);
    // ---------------- the restroom note ----------------
    note(floor, 'f4_lena', 28.4, 0.0, 18.75, { ry: 0.7 }); // on the floor of the east stall
    // ---------------- ceiling: light fixtures on the 2ft grid ----------------
    const lit = [[24.0, 11.0], [9.5, 7.4, 'dying'], [31.2, 7.4], [38.3, 13.4], [36.0, 24.3, 'dying'], [43.2, 24.3], [16.5, 18.0], [21.3, 24.6]].map(([x, z, f]) => [snapX(x), snapZ(z), f]);
    powerTroffers(floor, B, lit, { dist: 8, intensity: 1.2 });
    const holes = [[3.3, 15.3], [3.3, 25.5], [37.5, 18.3], [16.5, 10.5]];
    for (let z = 1.8; z < 35; z += 3.0) for (let x = 1.5; x < 47; x += 3.0) {
      const sx = snapX(x), sz = snapZ(z);
      if (sx > 17.6 && sx < 30.0 && sz > 12.8 && sz < 23.8) continue;
      if (lit.some(([lx, lz]) => Math.abs(lx - sx) < 1.5 && Math.abs(lz - sz) < 1.5)) continue;
      if (holes.some(([hx, hz]) => Math.abs(hx - sx) < 0.8 && Math.abs(hz - sz) < 1.1)) continue;
      const c = g.ch(Math.floor(sx), Math.floor(sz));
      if (c !== '.' && c !== 'p') continue;
      if ([[-0.35, 0], [0.35, 0], [0, -0.65], [0, 0.65]].some(([a, b]) => '#Gwigjlnuthbcr'.includes(g.ch(Math.floor(sx + a), Math.floor(sz + b))) && g.blockedAt(Math.floor((sx + a) * 5), Math.floor((sz + b) * 5)))) continue; // (none cut by a wall)
      P.troffer(B, sx, H, sz);
    }
    // ---------------- plenum (above the copy room and the office) ----------------
    buildPlenum(floor, B, g);
  },
  afterBuild(floor) {
    keep('f4.glass', { save: () => [...(floor.panes || [])].filter(([, q]) => q.broken).map(([k, q]) => [k, q.side || 1]), load: (v) => { for (const [k, side] of v) { const q = floor.panes.get(k); if (q && !q.broken) { q.side = side; floor.breakPane(q.cx, q.cz); } } } });
    // ---------------- glass: knock on it, or put something through it ----------------
    for (const [key, pane] of floor.panes || []) {
      const px = pane.axX ? pane.cx + 0.5 : pane.cx + 0.5, pz = pane.cz + 0.5;
      floor.interact({
        pos: new THREE.Vector3(px, floor.y + 1.35, pz), radius: 0.48, reach: 1.25, throughGlass: true,
        enabled: () => !pane.broken,
        use() {
          const pl = G.player;
          const wp = { x: px, y: floor.y + 1.35, z: pz };
          if (!G.has('extinguisher')) {
            G.audio.play('knock', { pos: wp, vol: 0.55, rev: 0.6 });
            G.noise(px, floor.y + 1, pz, 7, 'knock');
            pl.shake = 0.004;
            return;
          }
          const cam = G.cam, p0 = cam.position.clone(), yaw = pl.yaw, pitch = pl.pitch;
          const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
          const eye = pl.eye, forced = pl.forced, pos = pl.pos.clone();
          camPath({
            dur: 0.8,
            keys: [
              { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw, pitch },
              { t: 0.42, x: p0.x - fx * 0.16, y: p0.y + 0.05, z: p0.z - fz * 0.16, yaw: yaw + 0.06, pitch: pitch + 0.1, roll: 0.07 },
              { t: 0.56, ease: 'in', x: p0.x + fx * 0.2, y: p0.y - 0.06, z: p0.z + fz * 0.2, yaw: yaw - 0.04, pitch: pitch - 0.06, roll: -0.05 },
              { t: 1, x: p0.x, y: p0.y, z: p0.z, yaw, pitch },
            ],
            events: [{
              t: 0.56, fn: () => {
                pane.side = pane.axX ? Math.sign(pz - pos.z) || 1 : Math.sign(px - pos.x) || 1;
                floor.breakPane(pane.cx, pane.cz);
                G.audio.play('glass', { pos: wp, vol: 1.0, rev: 1 });
                G.noise(px, floor.y + 1, pz, 38, 'glass');
                pl.fear = Math.min(1, (pl.fear || 0) + 0.1);
                pl.shake = 0.02;
              },
            }],
            end: { x: pos.x, y: pos.y, z: pos.z, yaw, pitch, eye, forced },
          });
        },
      });
    }
  },
  onPower(floor) {
    if (floor.lenaScr) floor.lenaScr.on(0.75);
  },
};

// ---------- the rooms across the east side ----------
// carrels for taking calls: a shelf with fabric sides, a phone, a chair
function phoneRoom(floor, B, g) {
  const r = mulberry32(2204);
  const carrel = (x, z, rot, k) => {
    B.push(x, 0, z, rot);
    B.box('desk', 0, 0.72, 0.02, 1.02, 0.03, 0.6);
    for (const s of [-1, 1]) { B.box('part', s * 0.525, 0, 0.0, 0.035, 1.5, 0.66); B.box('part_cap', s * 0.525, 1.5, 0.0, 0.04, 0.02, 0.67); }
    B.box('part', 0, 0.75, 0.31, 1.02, 0.75, 0.03);
    B.box('plastic_dark', -0.22, 0.75, 0.08, 0.2, 0.05, 0.22, 0.12); B.box('plastic_dark', -0.27, 0.8, 0.08, 0.055, 0.035, 0.2, 0.12); // phone and handset
    if (k % 2) { B.cyl('plastic_dark', 0.2, 0.765, 0.06, 0.075, 0.075, 0.012, 14); B.box('plastic_dark', 0.2, 0.77, -0.02, 0.05, 0.03, 0.05); } // a headset, put down
    else B.box('paper', 0.18, 0.7505, 0.02, 0.21, 0.002, 0.297, 0.15);
    B.plane('paper', 0.12, 1.2, 0.293, 0.2, 0.27, Math.PI, 0, (r() - 0.5) * 0.12);
    B.pop();
    g.rasterBox(x - 0.54, z - 0.34, x + 0.54, z + 0.34, 1.5);
    const back = rot === FN ? -1 : 1;
    cafeChair(B, g, x + (r() - 0.5) * 0.3, z + back * (0.78 + r() * 0.15), (rot === FN ? Math.PI : 0) + (r() - 0.5) * 0.9);
  };
  for (const [i, x] of [33.4, 34.5, 35.6].entries()) carrel(x, 26.06, FN, i);
  for (const [i, x] of [37.2, 38.3].entries()) carrel(x, 22.94, FS, i + 3);
  B.box('cork', 32.615, 1.05, 24.4, 0.02, 0.9, 1.3);
  for (let i = 0; i < 5; i++) B.plane('paper', 32.627, 1.28 + (i % 2) * 0.4, 23.95 + (i >> 1) * 0.42 + (i % 2) * 0.1, 0.2, 0.27, Math.PI / 2, 0, (r() - 0.5) * 0.2);
  sign(B, 'CALLS MAY BE RECORDED', 39.398, 1.55, 23.2, -Math.PI / 2, 0.5, 0.12, { bg: '#c9c4b4', fg: '#222', font: 'bold 24px Arial' });
  P.bin(B, g, 33.0, 23.0); P.papers(B, 36.4, 24.6, { n: 5, seed: 221, spread: 1.3 });
}
function printRoom(floor, B, g) {
  P.copier(B, g, 40.9, 22.95, FS); P.copier(B, g, 42.4, 22.95, FS);
  // shelves of paper, and the counter with the guillotine
  P.bookshelf(B, g, 44.5, 26.18, FN, { w: 2.2, h: 1.9, seed: 226, fill: 0.7 });
  P.table(B, g, 40.55, 26.0, 0, { w: 1.7, d: 0.7, mat: 'laminate' });
  B.box('steel_dark', 40.3, 0.74, 26.0, 0.5, 0.02, 0.42, 0.04); B.box('steel', 40.52, 0.76, 25.85, 0.04, 0.03, 0.46, 0.04, 0, 0.25);
  for (let i = 0; i < 5; i++) B.box('card_white', 41.1, 0.74 + i * 0.055, 26.05, 0.3, 0.054, 0.22, ((i * 3) % 4 - 1.5) * 0.05);
  P.boxes(B, g, 46.7, 23.4, { n: 4, seed: 227, spread: 0.4 });
  P.bin(B, g, 45.9, 26.1); P.papers(B, 42.6, 24.3, { n: 9, seed: 228, spread: 1.4 });
  sign(B, 'CLEAR JAMS BEFORE YOU GO', 41.65, 1.62, 22.602, 0, 0.7, 0.14, { bg: '#e8e2d0', fg: '#222', font: 'bold 19px Arial', grime: 0.05 });
}
// what stands along the new walls in the north bays
function bays(floor, B, g) {
  for (const z of [3.9, 4.35, 4.8, 5.25]) P.filing(B, g, 15.13, z, FW, { h: 1.3 });
  P.whiteboard(B, 30.38, 0.95, 4.4, FW, 2.2, 1.1);
  P.filing(B, g, 30.87, 2.4, FE, { h: 1.05, drawers: 3 }); P.filing(B, g, 30.87, 2.85, FE, { h: 1.05, drawers: 3 });
  P.poster(B, 'team', 30.602, 1.55, 4.6, 0.5, 0.7, Math.PI / 2);
}

function buildPlenum(floor, B, g) {
  const y = floor.y;
  const officeTile = tileMesh(OFFICE_HOLE[0], OFFICE_HOLE[1]);
  officeTile.position.set(OFFICE_HOLE[0] + 0.3, H, OFFICE_HOLE[1] + 0.3);
  floor.group.add(officeTile);
  const st = { open: false };
  floor.plenumState = st;
  // office tile edges from below
  {
    const [x0, z0] = OFFICE_HOLE;
    for (const r of rectMinus(3, 15, 4, 16, [OFFICE_HOLE])) B.flat('ce_tile', r[0], r[1], r[2], r[3], H, false);
    B.box('frame_light', x0 + 0.3, H - 0.02, z0, 0.62, 0.025, 0.024); B.box('frame_light', x0 + 0.3, H - 0.02, z0 + 0.6, 0.62, 0.025, 0.024);
    B.box('frame_light', x0, H - 0.02, z0 + 0.3, 0.024, 0.025, 0.62); B.box('frame_light', x0 + 0.6, H - 0.02, z0 + 0.3, 0.024, 0.025, 0.62);
  }
  // the back of the ceiling: tile tops and the grid, holes left open
  const top = H + 0.014;
  for (const r of rectMinus(PL.x0, PL.z0, PL.x1, PL.z1, [COPY_HOLE, OFFICE_HOLE])) B.flat('ce_tile_dirty', r[0], r[1], r[2], r[3], top, true);
  for (let x = 0.6; x <= PL.x1 + 0.01; x += 0.6) B.box('frame_light', x, top, (PL.z0 + PL.z1) / 2, 0.018, 0.028, PL.z1 - PL.z0);
  for (let z = 12.6; z <= PL.z1 + 0.01; z += 0.6) B.box('frame_light', (PL.x0 + PL.x1) / 2, top, z, PL.x1 - PL.x0, 0.028, 0.018);
  // slab, perimeter, the wall tops you crawl over
  B.box('ce_conc', (PL.x0 + PL.x1) / 2, PL.top, (PL.z0 + PL.z1) / 2, PL.x1 - PL.x0 + 0.2, 0.2, PL.z1 - PL.z0 + 0.2);
  B.box('wall_conc', PL.x0 - 0.05, H, (PL.z0 + PL.z1) / 2, 0.1, PL.top - H, PL.z1 - PL.z0 + 0.2);
  B.box('wall_base', PL.x1 + 0.05, H, (PL.z0 + PL.z1) / 2, 0.1, PL.top - H, PL.z1 - PL.z0 + 0.2);
  B.box('wall_base', (PL.x0 + PL.x1) / 2, H, PL.z0 - 0.05, PL.x1 - PL.x0, PL.top - H, 0.1);
  B.box('wall_base', (PL.x0 + PL.x1) / 2, H, PL.z1 + 0.05, PL.x1 - PL.x0, PL.top - H, 0.1);
  B.box('steel', 4.5, top, 20.5, 7.8, 0.04, 0.12);
  // hanger wires from the slab to the grid
  for (let x = 1.2; x < PL.x1; x += 1.2) for (let z = 13.2; z < PL.z1 - 0.1; z += 1.2) B.box('steel', x, top, z, 0.004, PL.top - top, 0.004);
  // main supply duct, with seams and straps, two flex drops
  B.box('duct', (DUCT.x0 + DUCT.x1) / 2, DUCT.y0, (PL.z0 + PL.z1) / 2, DUCT.x1 - DUCT.x0, DUCT.y1 - DUCT.y0, PL.z1 - PL.z0);
  for (let z = 13.2; z < PL.z1 - 0.1; z += 1.2) {
    B.box('steel_dark', (DUCT.x0 + DUCT.x1) / 2, DUCT.y0 - 0.01, z, DUCT.x1 - DUCT.x0 + 0.03, DUCT.y1 - DUCT.y0 + 0.02, 0.025);
    B.box('steel', DUCT.x0 - 0.01, DUCT.y1, z + 0.3, 0.02, PL.top - DUCT.y1, 0.03); B.box('steel', DUCT.x1 + 0.01, DUCT.y1, z + 0.3, 0.02, PL.top - DUCT.y1, 0.03);
  }
  for (const z of [17.4, 23.4]) {
    B.pipe('flexduct', [DUCT.x0, H + 0.5, z], [6.2, H + 0.32, z + 0.2], 0.11, 10);
    B.pipe('flexduct', [6.2, H + 0.32, z + 0.2], [6.15, top, z + 0.35], 0.11, 10);
    B.box('steel', 6.15, top, z + 0.35, 0.34, 0.03, 0.34);
  }
  // cable tray overhead, cables, a switch still blinking on emergency power
  B.box('steel', 2.1, 3.48, (PL.z0 + PL.z1) / 2, 0.36, 0.02, PL.z1 - PL.z0);
  B.box('steel', 1.93, 3.48, (PL.z0 + PL.z1) / 2, 0.015, 0.07, PL.z1 - PL.z0); B.box('steel', 2.27, 3.48, (PL.z0 + PL.z1) / 2, 0.015, 0.07, PL.z1 - PL.z0);
  for (let i = 0; i < 6; i++) B.pipe(i % 2 ? 'lanyard' : 'plastic_gray', [1.98 + i * 0.05, 3.52, PL.z0], [1.98 + i * 0.05, 3.52, PL.z1], 0.016, 5);
  for (let z = 13.4; z < PL.z1; z += 2.4) B.box('steel', 2.1, 3.5, z, 0.02, PL.top - 3.5, 0.02);
  B.box('plastic_dark', 2.1, 3.44, 22.6, 0.3, 0.04, 0.44);
  const leds = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.008), M(i % 3 ? 'led_green' : 'led_amber')); l.position.set(1.948, 3.46, 22.46 + i * 0.05); floor.group.add(l); leds.push(l); }
  floor.updaters.push(() => { leds.forEach((l, i) => { l.visible = Math.sin(G.t * (7 + i * 3.1) + i) > -0.2; }); });
  // sprinkler main and an I-beam you duck under
  B.pipe('pipe_red', [PL.x0, 3.62, 18.9], [PL.x1, 3.62, 18.9], 0.04, 10);
  for (const x of [2.4, 5.4]) { B.pipe('pipe_red', [x, 3.62, 18.9], [x, top + 0.05, 18.9], 0.015, 6); }
  B.box('steel_dark', (PL.x0 + PL.x1) / 2, 3.5, 21.6, PL.x1 - PL.x0, 0.3, 0.12); B.box('steel_dark', (PL.x0 + PL.x1) / 2, 3.47, 21.6, PL.x1 - PL.x0, 0.03, 0.3);
  // someone lived up here for a few days
  B.box('blanket', 1.5, top + 0.01, 13.9, 1.3, 0.06, 0.8, 0.25);
  B.box('blanket', 1.2, top + 0.05, 13.6, 0.5, 0.08, 0.4, 0.9);
  for (const [bx, bz, rr] of [[2.5, 13.3, 0], [2.7, 13.5, 1.57], [0.95, 14.6, 1.2]]) { if (rr) B.cyl('glass_int', bx, top + 0.04, bz, 0.035, 0.035, 0.22, 10, 0, 0, rr); else B.cyl('glass_int', bx, top + 0.11, bz, 0.035, 0.035, 0.22, 10); }
  B.box('cardboard', 2.2, top, 14.6, 0.3, 0.06, 0.2, 0.4);
  B.box('plastic_dark', 1.95, top + 0.012, 14.15, 0.075, 0.009, 0.15, 0.5);
  note(floor, 'f4_plenum', 1.95, top + 0.018, 14.15, { mesh: false, radius: 0.12, reach: 1.4 });
  // ---------------- the crawl zone ----------------
  const zone = {
    kind: 'plenum', level: floor.level, floor, forceCrouch: true, noRun: true, speedMul: 0.8,
    reverb: 'small', wet: 0.5, noiseMul: 0.7,
    collide(x, z, r) {
      x = clamp(x, PL.x0 + r, 6.0 - r); z = clamp(z, PL.z0 + r, PL.z1 - r);
      const holes = st.open ? [COPY_HOLE, OFFICE_HOLE] : [COPY_HOLE];
      for (const h of holes) { const q = pushBox(x, z, r * 0.45, h[0], h[1], h[2], h[3]); x = q[0]; z = q[1]; }
      for (const [px, pz] of [[2.4, 18.9], [5.4, 18.9]]) { const q = pushBox(x, z, r * 0.6, px - 0.03, pz - 0.03, px + 0.03, pz + 0.03); x = q[0]; z = q[1]; }
      return [x, z];
    },
    ground: () => y + H + 0.03,
    surface: () => 'plenum',
    raycast(o, d, maxT) {
      let best = insideBoxRay(o, d, maxT, PL.x0, y + top, PL.z0, PL.x1, y + PL.top, PL.z1);
      // the duct is a box you look at from outside
      const t = rayBoxOutside(o, d, DUCT.x0, y + DUCT.y0, PL.z0, DUCT.x1, y + DUCT.y1, PL.z1);
      if (t && (!best || t.t < best.t)) best = t;
      return best;
    },
  };
  floor.plenumZone = zone;
  keep('f4.tile', { save: () => st.open, load: (v) => { if (v) { st.open = true; officeTile.position.set(officeTile.position.x + 0.62, H + 0.035, officeTile.position.z + 0.04); officeTile.rotation.y = 0.06; } } });
  let creakT = 0;
  floor.updaters.push((dt) => {
    const p = G.player;
    if (p.zone !== zone) return;
    // the grid complains under you
    if (p.speed > 0.3) {
      creakT -= dt;
      if (creakT <= 0) {
        creakT = 1.6 + Math.random() * 2.2;
        G.audio.play('creak', { pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, f: 220 + Math.random() * 80, vol: 0.18, dur: 0.3 });
        G.noise(p.pos.x, p.pos.y - 1, p.pos.z, 4, 'grid');
      }
    }
  });
  // ---------------- getting in and out ----------------
  const climbUp = () => {
    const pl = G.player, cam = G.cam;
    const p0 = cam.position;
    camPath({
      dur: 2.7,
      keys: [
        { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw: pl.yaw, pitch: pl.pitch },
        { t: 0.3, x: 3.3, y: y + 2.05, z: 25.32, yaw: 0, pitch: 0.55 },
        { t: 0.42, x: 3.3, y: y + 2.1, z: 25.42, yaw: 0, pitch: 0.95 },
        { t: 0.68, x: 3.3, y: y + H + 0.3, z: 25.5, yaw: 0, pitch: 0.15 },
        { t: 1, x: 3.3, y: y + H + 0.48, z: 24.75, yaw: 0, pitch: -0.08 },
      ],
      events: [
        { t: 0.02, fn: () => G.audio.play('climb', { pos: { x: 3.3, y: y + 1, z: 25.5 }, vol: 0.6 }) },
        { t: 0.28, fn: () => G.audio.play('creak', { pos: { x: 3.3, y: y + 1, z: 25.5 }, f: 300, vol: 0.25, dur: 0.3 }) },
        { t: 0.6, fn: () => { G.audio.play('tile', { pos: { x: 3.3, y: y + H, z: 25.5 }, vol: 0.5 }); G.noise(3.3, y + 2, 25.5, 6, 'climb'); } },
      ],
      end: { x: 3.3, y: y + H + 0.03, z: 24.75, yaw: 0, pitch: -0.08, eye: 0.45, forced: 0.45, special: zone },
    });
  };
  const climbDownCopy = () => {
    const pl = G.player, cam = G.cam, p0 = cam.position;
    camPath({
      dur: 2.2,
      keys: [
        { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw: pl.yaw, pitch: pl.pitch },
        { t: 0.28, x: 3.3, y: y + H + 0.42, z: 25.48, yaw: Math.PI, pitch: -1.1 },
        { t: 0.62, x: 3.3, y: y + 2.05, z: 25.45, yaw: Math.PI, pitch: -0.6 },
        { t: 1, x: 3.3, y: y + 1.62, z: 24.45, yaw: Math.PI, pitch: 0 },
      ],
      events: [
        { t: 0.3, fn: () => G.audio.play('tile', { pos: { x: 3.3, y: y + H, z: 25.5 }, vol: 0.4 }) },
        { t: 0.66, fn: () => G.audio.play('creak', { pos: { x: 3.3, y: y + 1, z: 25.5 }, f: 300, vol: 0.25, dur: 0.3 }) },
        { t: 0.95, fn: () => { G.audio.play('step', { shoe: 'sneaker', surface: 'tile', v: 1.1, pos: { x: 3.3, y, z: 24.5 } }); G.noise(3.3, y, 24.5, 6, 'land'); } },
      ],
      end: { x: 3.3, y, z: 24.45, yaw: Math.PI, pitch: 0, special: null },
    });
  };
  const dropOffice = () => {
    const pl = G.player, cam = G.cam, p0 = cam.position, yaw = pl.yaw;
    camPath({
      dur: 2.0, shake: 0.0,
      keys: [
        { t: 0, x: p0.x, y: p0.y, z: p0.z, yaw, pitch: pl.pitch },
        { t: 0.32, x: 3.3, y: y + H + 0.4, z: 15.3, yaw, pitch: -1.2 },
        { t: 0.55, x: 3.3, y: y + 2.25, z: 15.3, yaw, pitch: -0.5 },
        { t: 0.7, ease: 'in', x: 3.3, y: y + 0.85, z: 15.32, yaw, pitch: -0.35, shake: 0 },
        { t: 1, x: 3.3, y: y + 1.62, z: 15.32, yaw, pitch: 0 },
      ],
      events: [
        { t: 0.4, fn: () => G.audio.play('creak', { pos: { x: 3.3, y: y + H, z: 15.3 }, f: 260, vol: 0.3, dur: 0.4 }) },
        { t: 0.7, fn: () => { G.audio.play('climb', { pos: { x: 3.3, y, z: 15.3 }, vol: 0.9 }); G.audio.play('step', { shoe: 'sneaker', surface: 'carpet', v: 1.4, pos: { x: 3.3, y, z: 15.3 } }); G.noise(3.3, y, 15.3, 10, 'land'); G.player.shake = 0.03; } },
      ],
      end: { x: 3.3, y, z: 15.32, yaw, pitch: 0, special: null },
    });
  };
  // copy room side
  for (const [px, py, pz, rad] of [[3.42, 1.12, 25.62, 0.22], [3.3, H - 0.05, 25.5, 0.34]]) {
    floor.interact({ pos: new THREE.Vector3(px, y + py, pz), radius: rad, reach: 2.0, enabled: () => G.player.zone !== zone, use: climbUp });
  }
  // in the plenum
  floor.interact({ pos: new THREE.Vector3(3.3, y + H - 0.05, 25.5), radius: 0.32, reach: 1.6, noOcclusion: true, enabled: () => G.player.zone === zone, use: climbDownCopy });
  floor.interact({
    pos: new THREE.Vector3(3.3, y + top + 0.01, 15.3), radius: 0.3, reach: 1.5, noOcclusion: true,
    enabled: () => G.player.zone === zone && !st.open,
    use() {
      st.open = true;
      G.audio.play('tile', { pos: { x: 3.3, y: y + H, z: 15.3 }, vol: 0.45 });
      G.noise(3.3, y + H, 15.3, 4, 'tile');
      const sx = officeTile.position.x, sz = officeTile.position.z;
      tween(0.9, (k) => {
        const lift = Math.min(1, k * 4);
        const slide = Math.max(0, (k - 0.2) / 0.8);
        officeTile.position.set(sx + 0.62 * (1 - (1 - slide) ** 2), H + 0.035 * lift, sz + 0.04 * slide);
        officeTile.rotation.y = 0.06 * slide;
      });
    },
  });
  floor.interact({ pos: new THREE.Vector3(3.3, y + H - 0.1, 15.3), radius: 0.3, reach: 1.6, noOcclusion: true, enabled: () => G.player.zone === zone && st.open, use: dropOffice });
}

// ray vs axis-aligned box seen from outside (slab test)
function rayBoxOutside(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = -Infinity, tmax = Infinity, axis = -1, sgn = 0;
  const lo = [x0, y0, z0], hi = [x1, y1, z1], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) return null; continue; }
    let t0 = (lo[a] - oo[a]) / dd[a], t1 = (hi[a] - oo[a]) / dd[a];
    let s = -1;
    if (t0 > t1) { const tt = t0; t0 = t1; t1 = tt; s = 1; }
    if (t0 > tmin) { tmin = t0; axis = a; sgn = s; }
    if (t1 < tmax) tmax = t1;
    if (tmin > tmax) return null;
  }
  if (tmin < 1e-4) return null;
  const n = new THREE.Vector3(); if (axis >= 0) n.setComponent(axis, sgn);
  return { t: tmin, n };
}
