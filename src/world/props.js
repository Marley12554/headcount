// Prop factories. All add geometry to a Builder B and rasterize collision into grid g.
// Coordinates are floor-local world meters. rot is in radians (multiples of PI/2 for colliders).
import { chairPads, armPad, castor, lounger } from './soft.js';
import { PEOPLE, floorName } from './tower.js';
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { lampGlass } from '../render/farlight.js';
import { defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';

export const R0 = 0, R90 = Math.PI / 2, R180 = Math.PI, R270 = -Math.PI / 2;

// footprint helper: local w (x) d (z), rotated
// every floor-standing prop with a front (doors, drawers, a screen, a seat) and every wall-mounted fitting
// records where it went, its size and which way its front faces, so the wall-prop check can find one that
// faces into its wall or stands off it. Call it right after B.push: front is local -z for all of them.
export function wallReg(B, kind, w, d, h, { mount = false, back = d / 2 } = {}) {
  const e = B.top.elements, fl = Math.hypot(e[8], e[10]) || 1;
  (globalThis.__WALL_PROPS || (globalThis.__WALL_PROPS = [])).push({ kind, L: B.level, x: e[12], y: e[13], z: e[14], fx: -e[8] / fl, fz: -e[10] / fl, w, d, h, mount, back });
}
export function foot(g, x, z, w, d, rot, h, opts) {
  const q = Math.round(rot / R90) & 1;
  const ww = q ? d : w, dd = q ? w : d;
  if (g) g.rasterBox(x - ww / 2, z - dd / 2, x + ww / 2, z + dd / 2, h, opts);
}

// footprint for any rotation: the axis-aligned box around the turned w x d rectangle
export function footAny(g, x, z, w, d, rot, h, opts) {
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  const ww = w * c + d * s, dd = w * s + d * c;
  if (!g) return;
  // square to the grid: the box itself. Turned: only the 20 cm cells whose middle is inside the turned
  // footprint, so its corners don't leave an invisible square around it
  if (Math.min(c, s) < 0.02) { g.rasterBox(x - ww / 2, z - dd / 2, x + ww / 2, z + dd / 2, h, opts); return; }
  const cr = Math.cos(rot), sr = Math.sin(rot), S = 5;
  let n = 0;
  for (let sz = Math.floor((z - dd / 2) * S); sz <= Math.floor((z + dd / 2) * S); sz++) for (let sx = Math.floor((x - ww / 2) * S); sx <= Math.floor((x + ww / 2) * S); sx++) {
    const cx = (sx + 0.5) / S, cz = (sz + 0.5) / S, dx = cx - x, dz = cz - z;
    const lx = dx * cr - dz * sr, lz = dx * sr + dz * cr; // into the prop's own axes
    if (Math.abs(lx) > w / 2 || Math.abs(lz) > d / 2) continue;
    g.rasterBox(cx - 0.09, cz - 0.09, cx + 0.09, cz + 0.09, h, opts); n++;
  }
  if (!n) g.rasterBox(x - ww / 2, z - dd / 2, x + ww / 2, z + dd / 2, h, opts); // thinner than a cell: block its box
}

// emissive materials
// things more than one floor has about
defineMat('rack', () => new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5, metalness: 0.5 }));
defineMat('cord_red', () => new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.5 }));
defineMat('tray', () => new THREE.MeshStandardMaterial({ color: 0x6a6e70, roughness: 0.45, metalness: 0.7 }));
defineMat('unit_paint', () => new THREE.MeshStandardMaterial({ color: 0x6f7a6c, roughness: 0.6, metalness: 0.3 }));
defineMat('led_off', () => new THREE.MeshBasicMaterial({ color: 0x220806 }));
defineMat('string', () => new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.9 }));
defineMat('lanyard', () => new THREE.MeshStandardMaterial({ color: 0x1a2a5a, roughness: 0.8 }));
defineMat('duct', () => new THREE.MeshStandardMaterial({ color: 0x8c9094, roughness: 0.45, metalness: 0.7 }));
defineMat('flexduct', () => new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.5, metalness: 0.4 }));
defineMat('mug', () => new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.3 }));
defineMat('em_screen', () => new THREE.MeshStandardMaterial({ color: 0x050607, emissive: 0x9fb8c8, emissiveIntensity: 0.0, roughness: 0.2 }));
defineMat('led_green', () => new THREE.MeshBasicMaterial({ color: 0x3dff6a }));
// every desk camera in the building shares this, so they can all go dark at once
defineMat('led_cam', () => new THREE.MeshBasicMaterial({ color: 0x3dff6a }));
defineMat('led_amber', () => new THREE.MeshBasicMaterial({ color: 0xffa020 }));
defineMat('led_red', () => new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
defineMat('led_blue', () => new THREE.MeshBasicMaterial({ color: 0x3a7dff }));
// an illuminated EXIT sign face: green letters and a running figure through a white diffuser, the letters
// lit from behind, the white only faintly (the way a real one reads in the dark: the green is what glows)
const exitFace = (lit) => canvasTex(512, 200, (c, w, h) => {
  c.fillStyle = lit ? '#0d1a10' : '#e8ece6'; c.fillRect(0, 0, w, h);
  c.fillStyle = lit ? '#1a3a20' : '#d4d8d2'; c.fillRect(10, 10, w - 20, h - 20);
  c.fillStyle = lit ? '#3dff6a' : '#127a32';
  c.font = 'bold 118px Arial'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText('EXIT', 170, h / 2 + 6);
  // running figure through a doorway
  c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = c.fillStyle;
  c.strokeRect(34, 36, 84, 128);
  c.beginPath(); c.arc(96, 62, 11, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(90, 78); c.lineTo(76, 112); c.lineTo(94, 132); c.lineTo(88, 158);
  c.moveTo(76, 112); c.lineTo(58, 136); c.lineTo(46, 136);
  c.moveTo(86, 86); c.lineTo(108, 102); c.moveTo(86, 86); c.lineTo(66, 92); c.lineTo(58, 104); c.stroke();
}, { wrap: false });
defineMat('em_exit', () => new THREE.MeshStandardMaterial({ map: exitFace(false), color: 0xffffff, emissive: 0xffffff, emissiveMap: exitFace(true), emissiveIntensity: 0, roughness: 0.4 }));
defineMat('em_troffer', () => new THREE.MeshStandardMaterial({ color: 0xc9c9c2, emissive: 0xf2f4ff, emissiveIntensity: 0, roughness: 0.5 }));
defineMat('em_lamp', () => new THREE.MeshStandardMaterial({ color: 0xf5e6c0, emissive: 0xffc070, emissiveIntensity: 3, roughness: 0.6, side: THREE.DoubleSide }));
defineMat('em_vend', () => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xd8e8ff, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('em_emerg', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff0d0, emissiveIntensity: 0, roughness: 0.4 }));
defineMat('em_sodium', () => lampGlass(new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xff9a40, emissiveIntensity: 4, roughness: 0.4 }))); // (far off, a soft light stands in for it: render/farlight.js)
defineMat('em_red', () => new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 3, roughness: 0.4 }));
defineMat('em_work', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff2dd, emissiveIntensity: 4, roughness: 0.4 }));

const posters = {};
function posterMat(kind) {
  if (posters[kind]) return posters[kind];
  const t = canvasTex(256, 360, (c, w, h) => drawPoster(c, w, h, kind));
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
  posters[kind] = m;
  return m;
}
function drawPoster(c, w, h, kind) {
  const r = mulberry32(kind.length * 31 + kind.charCodeAt(0));
  if (kind === 'smile') {
    c.fillStyle = '#e9e2cf'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d9a52a'; c.beginPath(); c.arc(w / 2, 130, 80, 0, 7); c.fill();
    c.strokeStyle = '#3a2a10'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, 125, 50, 0.25, Math.PI - 0.25); c.stroke();
    c.fillStyle = '#3a2a10'; c.beginPath(); c.arc(w / 2 - 26, 108, 7, 0, 7); c.arc(w / 2 + 26, 108, 7, 0, 7); c.fill();
    c.fillStyle = '#2b2b2b'; c.font = 'bold 28px Arial'; c.textAlign = 'center';
    c.fillText('YOUR INDEX', w / 2, 260); c.fillText('IS YOUR', w / 2, 292); c.fillText('IMPACT', w / 2, 324);
    c.font = '12px Arial'; c.fillText('HAVERLY MUTUAL · WELLBEING', w / 2, 350);
  } else if (kind === 'team') {
    c.fillStyle = '#1d3046'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2f0ea'; c.font = 'bold 30px Georgia'; c.textAlign = 'center';
    c.fillText('TOGETHER', w / 2, 80); c.font = 'italic 18px Georgia'; c.fillText('we are always here', w / 2, 112);
    for (let i = 0; i < 9; i++) { const x = 40 + (i % 3) * 88, y = 150 + Math.floor(i / 3) * 62; c.fillStyle = '#c9b49a'; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); c.strokeStyle = '#2b1d12'; c.lineWidth = 3; c.beginPath(); c.arc(x, y + 2, 10, 0.3, Math.PI - 0.3); c.stroke(); }
  } else if (kind === 'safety') {
    c.fillStyle = '#d9c33a'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.fillRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#d9c33a'; c.font = 'bold 32px Arial'; c.textAlign = 'center'; c.fillText('HEARING', w / 2, 84); c.fillText('PROTECTION', w / 2, 122); c.fillText('REQUIRED', w / 2, 160);
    c.font = '18px Arial'; c.fillStyle = '#eee'; c.fillText('This generator starts', w / 2, 236); c.fillText('without warning.', w / 2, 260);
  } else if (kind === 'index') {
    c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#163b5c'; c.fillRect(0, 0, w, 60); c.fillStyle = '#fff'; c.font = 'bold 19px Arial'; c.textAlign = 'left'; c.fillText('TEAM INDEX — WEEK 41', 12, 38);
    c.font = '15px Courier New'; c.fillStyle = '#222';
    const rows = [['CLAIMS A', '98.7'], ['CLAIMS B', '99.1'], ['INTAKE', '97.9'], ['RECORDS', '99.4'], ['IT', '96.2'], ['FACILITIES', '99.0'], ['EXEC', '100.0']];
    rows.forEach((rw, i) => { c.fillText(rw[0], 14, 100 + i * 30); c.fillText(rw[1], 190, 100 + i * 30); c.fillStyle = '#7aa0c0'; c.fillRect(14, 106 + i * 30, (parseFloat(rw[1]) - 95) * 40, 4); c.fillStyle = '#222'; });
    c.font = 'italic 13px Arial'; c.fillText('Company average: 99.1. Thank you.', 14, 330);
  } else if (kind === 'evac') {
    c.fillStyle = '#efeee6'; c.fillRect(0, 0, w, h); c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, 40);
    c.fillStyle = '#fff'; c.font = 'bold 18px Arial'; c.textAlign = 'center'; c.fillText('EVACUATION PLAN', w / 2, 27);
    c.strokeStyle = '#333'; c.lineWidth = 2; c.strokeRect(20, 60, w - 40, 230);
    for (let i = 0; i < 18; i++) { c.strokeRect(20 + r() * 180, 60 + r() * 190, 20 + r() * 40, 20 + r() * 30); }
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(w / 2, 180, 7, 0, 7); c.fill();
  } else if (kind === 'art1' || kind === 'art2' || kind === 'art3') {
    const hue = kind === 'art1' ? 210 : kind === 'art2' ? 30 : 150;
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `hsl(${hue},20%,30%)`); g.addColorStop(1, `hsl(${hue + 20},25%,12%)`); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { c.fillStyle = `hsla(${hue + r() * 40},30%,${30 + r() * 40}%,0.6)`; c.fillRect(r() * w, r() * h, 20 + r() * 120, 4 + r() * 60); }
  } else if (kind === 'notice') {
    c.fillStyle = '#ede8d8'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#222'; c.font = 'bold 20px Arial'; c.textAlign = 'center'; c.fillText('NOTICE', w / 2, 40);
    c.font = '13px Arial'; c.textAlign = 'left';
    const lines = ['Wellbeing Conversations are now', `held on Floor ${floorName(PEOPLE)} during the`, 'renovation.', '', 'If your Index is below 60 for five', 'consecutive days, you will receive', 'a calendar invitation.', '', 'Please do not decline.', '', 'Attendance is part of your Index.'];
    lines.forEach((l, i) => c.fillText(l, 18, 80 + i * 22));
  } else {
    c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h);
  }
}
export function poster(B, kind, x, y, z, w, h, ry) { B.plane(posterMat(kind), x, y, z, w, h, ry); }

// ---------------- office furniture ----------------
export function desk(B, g, x, z, rot, { w = 1.6, d = 0.8, seed = 1, clutter = true, monitor = true, pedestal = true, dark = false, webcam = true, free = false, packed = 0 } = {}) { // packed: archive boxes pushed in under it, so many, and then there's no getting in there yourself. free: meant to stand out in the room (it faces whoever comes in)
  const r = mulberry32(seed);
  const top = dark ? 'desk_dark' : 'desk';
  B.push(x, 0, z, rot); wallReg(B, free ? 'free desk' : 'desk', w, d, 0.76);
  B.box(top, 0, 0.72, 0, w, 0.04, d);
  B.box('steel_dark', -w / 2 + 0.03, 0, 0, 0.04, 0.72, d - 0.06);
  B.box('steel_dark', w / 2 - 0.03, 0, 0, 0.04, 0.72, d - 0.06);
  B.box(top, 0, 0.3, d / 2 - 0.05, w - 0.1, 0.4, 0.02); // modesty panel (back)
  if (pedestal) { B.box('plastic_gray', w / 2 - 0.25, 0, 0, 0.4, 0.68, d - 0.12); for (let i = 0; i < 3; i++) B.box('steel', w / 2 - 0.25, 0.12 + i * 0.2, -d / 2 + 0.045, 0.14, 0.015, 0.015); }
  if (monitor) {
    const mx = (r() - 0.5) * 0.2;
    B.box('plastic_dark', mx, 0.76, d / 2 - 0.25, 0.22, 0.015, 0.16);
    B.box('plastic_dark', mx, 0.76, d / 2 - 0.22, 0.04, 0.28, 0.03);
    B.box('plastic_dark', mx, 0.98, d / 2 - 0.25, 0.56, 0.34, 0.03);
    B.box('screen_off', mx, 1.0, d / 2 - 0.267, 0.53, 0.3, 0.005);
    if (webcam) { B.box('plastic_dark', mx, 1.32, d / 2 - 0.255, 0.06, 0.03, 0.03); B.box('led_cam', mx + 0.022, 1.335, d / 2 - 0.272, 0.006, 0.006, 0.003); }
    B.box('plastic_dark', mx, 0.76, d / 2 - 0.5, 0.44, 0.018, 0.14); // keyboard
    B.box('plastic_dark', mx + 0.32, 0.76, d / 2 - 0.48, 0.06, 0.02, 0.1); // mouse
  }
  if (clutter) {
    if (r() < 0.6) B.box('plastic_dark', -w / 2 + 0.25, 0.76, d / 2 - 0.2, 0.2, 0.06, 0.18); // phone
    const np = Math.floor(r() * 4);
    for (let i = 0; i < np; i++) B.box('paper', (r() - 0.5) * w * 0.7, 0.76 + i * 0.004, (r() - 0.5) * d * 0.5, 0.21, 0.003, 0.297, r() * 0.6 - 0.3);
    if (r() < 0.5) B.cyl(r() < 0.5 ? 'plastic_beige' : 'laminate', -w / 2 + 0.45 + r() * 0.2, 0.81, -d / 2 + 0.2, 0.04, 0.035, 0.1, 10);
    if (r() < 0.25) { B.box('desk_dark', w / 2 - 0.4, 0.76, d / 2 - 0.12, 0.16, 0.12, 0.02, 0.2, -0.2); } // photo frame
    if (r() < 0.3) for (let i = 0; i < 3; i++) B.box('cardboard', -w / 2 + 0.15 + i * 0.05, 0.76, d / 2 - 0.12, 0.04, 0.24, 0.18); // binders
  }
  for (let i = 0; i < packed; i++) { const up = i > 1, h = up ? 0.27 : 0.29; B.push(-w / 2 + 0.34 + (i % 2) * 0.44 + (r() - 0.5) * 0.03, up ? 0.29 : 0, 0.02 + (r() - 0.5) * 0.06, (r() - 0.5) * 0.08); B.box('cardboard', 0, 0, 0, 0.4, h, 0.5); B.box('paper', 0, 0.11, -0.2515, 0.14, 0.08, 0.003); B.pop(); }
  B.pop();
  foot(g, x, z, w, d, rot, 0.76); if (packed) return;
  const kr = pedestal ? w / 2 - 0.47 : w / 2 - 0.06;
  knee(g, { x, z, rot, w, d, x0: -w / 2 + 0.06, x1: kr, top: 0.72, gap: 0.3, box: [[0, 0.7, 0, w, 0.06, d], [-w / 2 + 0.03, 0, 0, 0.04, 0.72, d - 0.06], [pedestal ? w / 2 - 0.23 : w / 2 - 0.03, 0, 0, pedestal ? 0.44 : 0.04, 0.72, d - 0.06], [0, 0.3, d / 2 - 0.05, w - 0.1, 0.4, 0.02]] });
}
// a desk you could get down under: kept with the floor, and signed up as a hiding place once everything stands where it stands
// (levels/hideouts.js). Local: its open side is -z; x0, x1: the knee hole; top: the underside; gap: under the back panel (0: none)
export function knee(g, k) { if (g) (g.knees || (g.knees = [])).push(k); }

export function chair(B, g, x, z, ry, { seed = 1, coll = true } = {}) {
  B.push(x, 0, z, ry); if (coll) wallReg(B, 'chair', 0.5, 0.5, 0.9);
  officeChair(B);
  B.pop();
  if (coll && g) g.rasterBox(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 1.0, { occ: false });
}
// the chair itself, at the origin, its sitter facing -z
export function officeChair(B, mat = 'chair') {
  // gas lift from the star base up into the seat
  B.cyl('steel_dark', 0, 0.245, 0, 0.018, 0.018, 0.35, 10); B.cyl('plastic_dark', 0, 0.15, 0, 0.027, 0.032, 0.17, 10);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); B.box('plastic_dark', c * 0.14, 0.055, s * 0.14, 0.27, 0.026, 0.038, -a, 0, 0.05); castor(B, c * 0.265, s * 0.265, -a + 0.5 + i); }
  B.box('plastic_dark', 0, 0.408, 0, 0.3, 0.02, 0.3); B.box('plastic_dark', 0, 0.428, 0.01, 0.4, 0.012, 0.36); // seat plate on the lift, and the pan under the foam
  B.cyl('steel_dark', 0.2, 0.405, -0.02, 0.006, 0.006, 0.16, 6, 0, 0, Math.PI / 2); // its lever
  // back on a spine that comes out from under the seat
  B.box('plastic_dark', 0, 0.392, 0.17, 0.06, 0.022, 0.22); B.box('plastic_dark', 0, 0.4, 0.276, 0.06, 0.34, 0.018, 0, -0.06);
  chairPads(B, mat);
  // arms on posts from the seat
  for (const s of [-1, 1]) { B.box('plastic_dark', s * 0.262, 0.42, 0.02, 0.018, 0.16, 0.045); B.box('plastic_dark', s * 0.2, 0.405, 0.02, 0.14, 0.018, 0.045); armPad(B, 'plastic_dark', s * 0.262, 0.592, 0.01); }
}

export function filing(B, g, x, z, rot, { h = 1.3, drawers = 4, mat = 'painted_metal', w = 0.4 } = {}) {
  B.push(x, 0, z, rot); wallReg(B, 'filing cabinet', w, 0.6, h);
  B.box(mat, 0, 0, 0, w, h, 0.6);
  for (let i = 0; i < drawers; i++) { const y = 0.05 + (i * (h - 0.1)) / drawers; B.box(mat, 0, y + 0.02, -0.305, w - 0.04, (h - 0.1) / drawers - 0.03, 0.01); B.box('steel', 0, y + (h - 0.1) / drawers - 0.12, -0.32, 0.12, 0.02, 0.02); }
  B.pop();
  foot(g, x, z, w, 0.6, rot, h);
}

export function bookshelf(B, g, x, z, rot, { w = 1.0, h = 2.0, d = 0.4, seed = 2, mat = 'painted_metal', fill = 0.8 } = {}) {
  const r = mulberry32(seed);
  B.push(x, 0, z, rot); wallReg(B, 'bookshelf', w, d, h);
  B.box(mat, -w / 2 + 0.015, 0, 0, 0.03, h, d); B.box(mat, w / 2 - 0.015, 0, 0, 0.03, h, d); B.box(mat, 0, 0, d / 2 - 0.012, w - 0.008, h - 0.006, 0.02);
  const n = Math.round(h / 0.4);
  for (let i = 0; i <= n; i++) {
    const y = 0.003 + (i * (h - 0.036)) / n; // top and bottom boards a hair inside the sides
    B.box(mat, 0, y, 0, w - 0.03, 0.03, d - 0.024);
    if (i < n) {
      let cx = -w / 2 + 0.04;
      while (cx < w / 2 - 0.12) {
        if (r() < fill) {
          const bw = r() < 0.5 ? 0.06 + r() * 0.05 : 0.3 + r() * 0.1;
          const bh = 0.22 + r() * 0.12;
          if (cx + bw > w / 2 - 0.03) break;
          B.box(bw > 0.2 ? 'cardboard' : r() < 0.5 ? 'plastic_dark' : 'plastic_beige', cx + bw / 2, y + 0.03, 0, bw - 0.005, Math.min(bh, (h - 0.03) / n - 0.05), d * 0.85);
          cx += bw;
        } else cx += 0.1 + r() * 0.2;
      }
    }
  }
  B.pop();
  foot(g, x, z, w, d, rot, h);
}

// double-sided tall archive shelf, length along local x
export function stackShelf(B, g, x, z, rot, { len = 4, h = 2.3, d = 1.0, seed = 3, coll = true } = {}) {
  const r = mulberry32(seed);
  B.push(x, 0, z, rot); wallReg(B, 'stack shelf', len, d, h);
  for (let px = -len / 2; px <= len / 2 + 0.01; px += 1) B.box('painted_metal', Math.min(len / 2 - 0.02, Math.max(-len / 2 + 0.02, px)), 0, 0, 0.04, h, d);
  B.box('painted_metal', 0, 0, 0, len - 0.008, h - 0.006, 0.02);
  for (let i = 0; i < 6; i++) {
    const y = 0.08 + i * ((h - 0.15) / 5.2);
    B.box('painted_metal', 0, y, 0, len - 0.016, 0.025, d - 0.008);
    for (const side of [-1, 1]) {
      let cx = -len / 2 + 0.05;
      while (cx < len / 2 - 0.35) {
        const bw = 0.3 + r() * 0.08;
        const post = Math.floor(cx + len / 2 + 1e-6) - len / 2 + 1; // next upright
        if (post < len / 2 - 0.05 && cx + bw > post - 0.035) { cx = post + 0.035; continue; }
        if (r() < 0.82) B.box('cardboard', cx + bw / 2, y + 0.025, side * (d / 4 + 0.01), bw - 0.02, 0.25 + r() * 0.04, d / 2 - 0.06, (r() - 0.5) * 0.06);
        cx += bw;
      }
    }
  }
  B.pop();
  if (coll) foot(g, x, z, len, d, rot, h);
}

export function table(B, g, x, z, rot, { w = 3, d = 1.2, h = 0.74, mat = 'desk_dark', chairs = 0, seed = 4 } = {}) {
  const r = mulberry32(seed);
  B.push(x, 0, z, rot);
  B.box(mat, 0, h - 0.05, 0, w, 0.05, d);
  B.box('steel_dark', -w / 2 + 0.3, 0, 0, 0.08, h - 0.05, d * 0.6);
  B.box('steel_dark', w / 2 - 0.3, 0, 0, 0.08, h - 0.05, d * 0.6);
  B.pop();
  foot(g, x, z, w, d, rot, h);
  if (chairs) {
    const q = Math.round(rot / R90) & 1;
    const n = Math.floor((w - 0.4) / 0.8);
    for (let i = 0; i < n; i++) {
      const lx = -((n - 1) * 0.8) / 2 + i * 0.8;
      for (const s of [-1, 1]) {
        const ox = q ? 0 : lx, oz = q ? lx : 0;
        const px = x + (q ? s * (d / 2 + 0.35) : ox), pz = z + (q ? oz : s * (d / 2 + 0.35));
        chair(B, g, px, pz, (q ? (s > 0 ? R270 : R90) : (s > 0 ? R0 : R180)) + (r() - 0.5) * 0.5, { seed: seed + i, coll: true });
      }
    }
  }
}

export function couch(B, g, x, z, rot, { w = 2.0, mat = 'couch' } = {}) {
  B.push(x, 0, z, rot); wallReg(B, 'couch', w, 0.8, 0.8);
  lounger(B, mat, w, { d: 0.8, h: 0.8, arm: Math.min(0.18, w * 0.15), armH: 0.62, seat: 0.43, seed: Math.round(Math.abs(x * 7 + z * 13)) });
  B.pop();
  foot(g, x, z, w, 0.8, rot, 0.8);
}

export function plant(B, g, x, z, { seed = 5, dead = true, h = 1.2 } = {}) {
  const r = mulberry32(seed);
  B.cyl('pot', x, 0.22, z, 0.19, 0.15, 0.44, 12);
  B.cyl('soil', x, 0.43, z, 0.17, 0.17, 0.02, 12);
  const m = dead ? 'plant_dead' : 'plant';
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, l = h * (0.4 + r() * 0.6), tilt = 0.2 + r() * (dead ? 1.0 : 0.5);
    B.push(x, 0.44, z, a, 0, tilt);
    B.box(m, 0, 0, 0, 0.015, l, 0.015);
    for (let k = 0; k < 3; k++) B.box(m, 0.04, l * (0.4 + k * 0.2), 0, 0.12, 0.004, 0.05, 0, 0, dead ? -0.9 : -0.3);
    B.pop();
  }
  if (g) g.rasterBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.6, { occ: false });
}

// ---- lobby planting: low beds that nobody has watered in years ----
// dried leaf, three tones off one picture: long veins, brown blotches, a pale torn edge
const driedLeaf = (tint) => () => {
  const map = canvasTex(64, 256, (c, w, h) => {
    const r = mulberry32(431);
    c.fillStyle = '#b8ab8a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { c.strokeStyle = r() < 0.5 ? 'rgba(70,52,28,.28)' : 'rgba(236,224,190,.2)'; c.lineWidth = 0.6 + r() * 1.4; const x = r() * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + r() * 6 - 3, h * 0.3, x + r() * 6 - 3, h * 0.7, w / 2 + (x - w / 2) * 0.7, h); c.stroke(); }
    for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, q = 3 + r() * 15, gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(52,34,16,${0.2 + r() * 0.35})`); gr.addColorStop(1, 'rgba(52,34,16,0)'); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); }
    for (const x of [0, w - 4]) { c.fillStyle = 'rgba(226,208,160,.5)'; c.fillRect(x, 0, 4, h); }
    const tip = c.createLinearGradient(0, 0, 0, h * 0.3); tip.addColorStop(0, 'rgba(46,30,14,.8)'); tip.addColorStop(1, 'rgba(46,30,14,0)'); c.fillStyle = tip; c.fillRect(0, 0, w, h * 0.3); // the tip goes first
  });
  return new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.92 });
};
defineMat('leaf_tan', driedLeaf(0x857558));
defineMat('leaf_brown', driedLeaf(0x574836));
defineMat('leaf_olive', driedLeaf(0x5e6147));

// one leaf, from the origin up, bending toward +x. len and wid in metres; lean: angle off vertical at the foot, bend: how
// much more by the tip; kink: where along it (0..1) it has snapped and hangs. low(x): how far down it can hang at x
function leaf(B, mat, len, wid, { lean = 0.1, bend = 0.4, kink = 0, cup = 0.22, strap = true, low = null, n = 7 } = {}) {
  const pos = [], uv = [], idx = [];
  let x = 0, y = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let a = lean + bend * t * t + (kink && t > kink ? 1.9 * Math.min(1, (t - kink) * n * 0.7) : 0);
    a = Math.min(a, 3.0);
    if (i) { x += Math.sin(a) * len / n; y += Math.cos(a) * len / n; const lo = low ? low(x) : 0.006; if (y < lo) y = lo + 0.002 * (i % 2); }
    // a strap leaf keeps its width and comes to a point at the end; a blade is widest a third of the way up
    const half = wid / 2 * (strap ? Math.min(0.62 + t * 1.6, 1) * Math.pow(Math.max(0, 1 - Math.pow(t, 5)), 0.6) : Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8) + 0.0012;
    const nx = -Math.cos(a), ny = Math.sin(a); // across the leaf's face
    for (const k of [-1, 0, 1]) { const c = (k ? cup * half : 0); pos.push(x + nx * c, Math.max(y + ny * c, y), k * half); uv.push(0.5 + k * 0.5, 1 - t); }
    if (i) { const o = i * 3; for (const q of [0, 1]) idx.push(o - 3 + q, o + q, o - 2 + q, o - 2 + q, o + q, o + 1 + q); }
  }
  const N = pos.length / 3, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // both faces, each lit on its own side
  const nm = Array.from(g.attributes.normal.array), back = [];
  for (let i = 0; i < idx.length; i += 3) back.push(idx[i] + N, idx[i + 2] + N, idx[i + 1] + N);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(pos.concat(pos), 3));
  gg.setAttribute('normal', new THREE.Float32BufferAttribute(nm.concat(nm.map((v) => -v)), 3));
  gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv.concat(uv), 2)); gg.setIndex(idx.concat(back));
  B.add(mat, gg);
}
// a snake plant: stiff upright straps, the last thing alive in any lobby; here half of them have folded
function snakePlant(B, x, y, z, r, { size = 0.62, count = 11, low = null } = {}) {
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, rr = 0.02 + r() * 0.07, gone = r(), l = size * (0.55 + r() * 0.55);
    B.push(x + Math.cos(a) * rr, y - 0.02, z - Math.sin(a) * rr, a);
    leaf(B, gone < 0.3 ? 'leaf_brown' : gone < 0.6 ? 'leaf_tan' : 'leaf_olive', l, 0.045 + r() * 0.025, { lean: 0.03 + r() * 0.2, bend: 0.1 + r() * 0.3, kink: gone < 0.5 ? 0.35 + r() * 0.3 : 0, cup: 0.35, low: low && ((d) => low(x + Math.cos(a) * (rr + d), z - Math.sin(a) * (rr + d))) });
    B.pop();
  }
}
// something leafier that has gone over: thin stalks, long blades arching down to the soil and out over the rim
function wilted(B, x, y, z, r, { size = 0.5, count = 15, low = null } = {}) {
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, rr = r() * 0.05, l = size * (0.6 + r() * 0.6);
    B.push(x + Math.cos(a) * rr, y - 0.02, z - Math.sin(a) * rr, a);
    leaf(B, r() < 0.55 ? 'leaf_brown' : 'leaf_tan', l, 0.028 + r() * 0.03, { lean: 0.15 + r() * 0.5, bend: 1.5 + r() * 1.2, cup: 0.3, strap: false, n: 9, low: low && ((d) => low(x + Math.cos(a) * (rr + d), z - Math.sin(a) * (rr + d))) });
    B.pop();
  }
}
// leaves that have come off, lying flat
export function fallenLeaves(B, x, z, { n = 8, seed = 3, w = 1, d = 1, y = 0.003 } = {}) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    B.push(x + (r() - 0.5) * w, y + i * 0.0004, z + (r() - 0.5) * d, r() * Math.PI * 2);
    leaf(B, r() < 0.6 ? 'leaf_brown' : 'leaf_tan', 0.1 + r() * 0.16, 0.022 + r() * 0.025, { lean: Math.PI / 2, bend: 0, cup: 0.25, strap: r() < 0.4, n: 4, low: () => 0.001 });
    B.pop();
  }
}
// a long low planter in cast stone on a recessed foot, w along local x. plants: what stands in it from one end to the
// other, 's' snake plant, 'w' wilted, '.' a gap of bare soil
export function planterBox(B, g, x, z, rot, { w = 2.8, d = 0.6, h = 0.46, seed = 1, plants = 'sw.sw' } = {}) {
  const r = mulberry32(seed), rim = 0.05, soil = h - 0.045;
  B.push(x, 0, z, rot);
  B.box('steel_dark', 0, 0, 0, w - 0.1, 0.06, d - 0.1);
  for (const s of [-1, 1]) { B.wbox('curb', 0, 0.055, s * (d / 2 - rim / 2), w, h - 0.055, rim); B.wbox('curb', s * (w / 2 - rim / 2), 0.055, 0, rim, h - 0.055, d - rim * 2); }
  B.box('soil', 0, 0.055, 0, w - rim * 2, soil - 0.055, d - rim * 2);
  // where a leaf comes to rest: on the soil inside, on the rim, hanging free past it
  const ix = w / 2 - rim, iz = d / 2 - rim;
  const low = (px, pz) => { const ox = Math.abs(px) - ix, oz = Math.abs(pz) - iz, o = Math.max(ox, oz); return (o < -0.025 ? soil : o < rim + 0.02 ? h + 0.008 : 0.12) - (soil - 0.02); };
  const n = plants.length;
  for (let i = 0; i < n; i++) {
    const px = -w / 2 + rim + (i + 0.5) / n * (w - rim * 2) + (r() - 0.5) * 0.1, pz = (r() - 0.5) * Math.max(0, d - 0.42);
    if (plants[i] === 's') snakePlant(B, px, soil, pz, r, { size: 0.56 + r() * 0.26, count: 11 + (r() * 6 | 0), low });
    else if (plants[i] === 'w') wilted(B, px, soil, pz, r, { size: 0.46 + r() * 0.18, count: 18 + (r() * 7 | 0), low });
  }
  B.pop();
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < 2; i++) { const lx = (r() - 0.5) * (w - 0.5); fallenLeaves(B, x + lx * c, z - lx * s, { n: 3, seed: seed * 7 + i, w: 0.3, d: 0.16, y: soil + 0.002 }); }
  foot(g, x, z, w, d, rot, h, { occ: false });
}
// a slatted timber bench on two steel frames, w along local x
export function slatBench(B, g, x, z, rot, { w = 1.8, d = 0.42 } = {}) {
  B.push(x, 0, z, rot);
  for (let i = 0; i < 5; i++) B.box('desk', 0, 0.41, -d / 2 + (i + 0.5) * d / 5, w, 0.035, d / 5 - 0.02);
  for (const s of [-1, 1]) {
    const lx = s * (w / 2 - 0.22);
    B.box('steel_dark', lx, 0.375, 0, 0.05, 0.035, d - 0.03);
    for (const e of [-1, 1]) B.box('steel_dark', lx, 0, e * (d / 2 - 0.05), 0.05, 0.375, 0.03);
    B.box('steel_dark', lx, 0, 0, 0.05, 0.012, d - 0.13);
  }
  B.pop();
  foot(g, x, z, w, d, rot, 0.45, { occ: false });
}
// a round cast-stone pot with a lip, speckled, with a tide mark round the foot where it used to be watered
defineMat('pot_stone', () => {
  const map = canvasTex(256, 128, (c, w, h) => {
    const r = mulberry32(77); c.fillStyle = '#8d887d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { const x = r() * w, y = r() * h, q = 0.4 + r() * 1.1; c.fillStyle = r() < 0.6 ? `rgba(40,36,30,${0.1 + r() * 0.25})` : `rgba(226,220,204,${0.08 + r() * 0.2})`; for (const o of [0, -w, w]) c.fillRect(x + o, y, q, q); }
    const t = c.createLinearGradient(0, h * 0.62, 0, h); t.addColorStop(0, 'rgba(60,50,36,0)'); t.addColorStop(0.5, 'rgba(60,50,36,.34)'); t.addColorStop(1, 'rgba(44,36,26,.6)'); c.fillStyle = t; c.fillRect(0, h * 0.62, w, h * 0.38);
  });
  return new THREE.MeshStandardMaterial({ map, color: 0x8f8c86, roughness: 0.9 });
});
export function lobbyPot(B, g, x, z, { r0 = 0.24, h = 0.5, seed = 1, kind = 's' } = {}) {
  const r = mulberry32(seed), soil = h - 0.035;
  B.push(x, 0, z, r() * 6);
  B.add('pot_stone', new THREE.LatheGeometry([[0, 0.001], [r0 * 0.74, 0.001], [r0 * 0.76, 0.012], [r0 - 0.006, h - 0.045], [r0, h - 0.04], [r0, h - 0.004], [r0 - 0.004, h], [r0 - 0.026, h], [r0 - 0.03, h - 0.004], [r0 - 0.034, h - 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 28));
  B.pop();
  B.cyl('soil', x, soil - 0.01, z, r0 - 0.034, r0 - 0.034, 0.02, 24);
  const low = (px, pz) => { const o = Math.hypot(px - x, pz - z) - r0; return (o < -0.04 ? soil + 0.004 : o < 0.02 ? h + 0.008 : 0.1) - (soil - 0.02); };
  if (kind === 's') snakePlant(B, x, soil, z, r, { size: 0.72, count: 13, low }); else wilted(B, x, soil, z, r, { size: 0.55, count: 20, low });
  fallenLeaves(B, x, z, { n: 3, seed: seed * 3, w: r0 * 0.7, d: r0 * 0.7, y: soil + 0.004 });
  if (g) g.rasterBox(x - r0, z - r0, x + r0, z + r0, h, { occ: false });
}

export function bin(B, g, x, z) { B.cyl('plastic_dark', x, 0.17, z, 0.16, 0.13, 0.34, 10); if (g) g.rasterBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.35, { occ: false }); }

export function copier(B, g, x, z, rot) {
  B.push(x, 0, z, rot); wallReg(B, 'copier', 1.0, 0.6, 1.05);
  B.box('plastic_beige', 0, 0, 0, 1.0, 0.9, 0.6); B.box('plastic_gray', 0, 0.9, 0.05, 0.9, 0.15, 0.5); B.box('plastic_dark', 0.3, 1.05, -0.15, 0.25, 0.02, 0.15);
  B.box('plastic_gray', -0.55, 0.65, 0, 0.12, 0.05, 0.4);
  B.pop();
  foot(g, x, z, 1.0, 0.6, rot, 1.1);
}

export function vending(B, g, x, z, rot) {
  B.push(x, 0, z, rot); wallReg(B, 'vending machine', 1.0, 0.8, 1.9);
  B.box('plastic_dark', 0, 0, 0, 1.0, 1.9, 0.8);
  B.box('em_vend', -0.12, 0.5, -0.405, 0.65, 1.3, 0.01);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) B.box(['car_paint2', 'yellow_metal', 'plastic_beige', 'car_paint'][(i + j) % 4], -0.38 + j * 0.13, 0.62 + i * 0.25, -0.33, 0.09, 0.15, 0.06);
  B.box('steel', 0.33, 1.0, -0.405, 0.18, 0.5, 0.01);
  B.box('plastic_gray', -0.12, 0.12, -0.41, 0.6, 0.22, 0.02);
  B.pop();
  foot(g, x, z, 1.0, 0.8, rot, 1.9);
}

export function fridge(B, g, x, z, rot) {
  B.push(x, 0, z, rot); wallReg(B, 'fridge', 0.8, 0.7, 1.8);
  B.box('laminate', 0, 0, 0, 0.8, 1.8, 0.7); B.box('plastic_gray', 0, 1.15, -0.36, 0.78, 0.01, 0.01);
  B.box('steel', 0.32, 0.6, -0.37, 0.03, 0.4, 0.03); B.box('steel', 0.32, 1.25, -0.37, 0.03, 0.3, 0.03);
  B.pop();
  foot(g, x, z, 0.8, 0.8, rot, 1.8);
}

// a tap: up from its base at (x, y, z), over and down towards -z, a lever beside it
export function swanNeck(B, x, y, z, { h = 0.285, reach = 0.158 } = {}) {
  const k = reach / 0.158, N = [[0, 0], [0, h - 0.08], [-0.015 * k, h - 0.035], [-0.05 * k, h - 0.005], [-0.095 * k, h], [-0.135 * k, h - 0.02], [-0.155 * k, h - 0.06], [-0.158 * k, h - 0.1]]; B.cyl('steel', x, y + 0.008, z, 0.026, 0.026, 0.018, 14);
  for (let i = 0; i < N.length - 1; i++) { B.pipe('steel', [x, y + N[i][1], z + N[i][0]], [x, y + N[i + 1][1], z + N[i + 1][0]], 0.011, 10); if (i) B.sphere('steel', x, y + N[i][1], z + N[i][0], 0.0112); }
  B.cyl('steel', x + 0.1, y + 0.021, z, 0.016, 0.018, 0.045, 12); B.box('steel', x + 0.1, y + 0.042, z - 0.04, 0.014, 0.01, 0.1, 0, 0.2);
}
export function counter(B, g, x, z, rot, { w = 2.4, sink = true, micro = true } = {}) {
  B.push(x, 0, z, rot); wallReg(B, 'kitchen counter', w, 0.6, 0.92);
  B.box('laminate', 0, 0, 0, w, 0.88, 0.6); B.box('desk', 0, 0.88, 0, w + 0.02, 0.04, 0.62);
  for (let i = 0; i < Math.floor(w / 0.6); i++) { B.box('laminate', -w / 2 + 0.3 + i * 0.6, 0.06, -0.305, 0.56, 0.76, 0.01); B.box('steel', -w / 2 + 0.3 + i * 0.6, 0.72, -0.32, 0.14, 0.02, 0.02); }
  if (sink) { // the bowl's dark inside under a steel rim, and a swan neck on its deck with a lever beside it
    const X = -w / 4; B.box('steel', X, 0.915, 0, 0.56, 0.009, 0.46); B.box('steel_dark', X, 0.9245, -0.03, 0.46, 0.001, 0.34); B.cyl('steel', X, 0.9265, -0.03, 0.022, 0.022, 0.002, 12);
swanNeck(B, X, 0.924, 0.19);
  }
  if (micro) { B.box('plastic_dark', w / 4, 0.92, 0.05, 0.5, 0.3, 0.38); B.box('screen_off', w / 4 - 0.05, 0.96, -0.142, 0.3, 0.22, 0.005); }
  { // the coffee machine: a tank up the back, the basket out over the pot on its plate
    const X = w / 2 - 0.25, Y = 0.92; B.box('plastic_dark', X, Y, 0.08, 0.2, 0.035, 0.27); B.box('plastic_dark', X, Y + 0.035, 0.17, 0.2, 0.3, 0.09); B.box('plastic_dark', X, Y + 0.235, 0.06, 0.2, 0.1, 0.23); B.box('steel', X, Y + 0.262, -0.0565, 0.12, 0.05, 0.003); B.cyl('steel_dark', X, Y + 0.037, 0.035, 0.07, 0.07, 0.005, 20);
    B.cyl('glass_int', X, Y + 0.103, 0.035, 0.05, 0.068, 0.126, 20); B.cyl('plastic_dark', X, Y + 0.172, 0.035, 0.052, 0.052, 0.014, 20); B.box('plastic_dark', X, Y + 0.07, -0.052, 0.018, 0.09, 0.014); for (const y of [0.07, 0.15]) B.box('plastic_dark', X, Y + y, -0.036, 0.016, 0.012, 0.03);
  }
  B.pop();
  foot(g, x, z, w, 0.6, rot, 0.95);
}

export function cooler(B, g, x, z) {
  B.box('laminate', x, 0, z, 0.32, 1.0, 0.32); B.cyl('glass_int', x, 1.22, z, 0.14, 0.14, 0.45, 14); B.box('steel_dark', x, 0.75, z - 0.17, 0.08, 0.04, 0.03);
  if (g) g.rasterBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 1.4);
}

export function lockers(B, g, x, z, rot, { n = 4, mat = 'painted_metal' } = {}) {
  const w = n * 0.4;
  B.push(x, 0, z, rot); wallReg(B, 'lockers', n * 0.4, 0.5, 1.9);
  for (let i = 0; i < n; i++) {
    const lx = -w / 2 + 0.2 + i * 0.4;
    B.box(mat, lx, 0, 0, 0.39, 1.9, 0.5);
    // two short doors, one over the other: a bag and a coat each, no more than that
    B.box('steel_dark', lx, 0.95, -0.2505, 0.39, 0.012, 0.004);
    for (const y of [0.98, 0.04]) { for (let k = 0; k < 4; k++) B.box('steel_dark', lx, y + 0.68 + k * 0.045, -0.252, 0.2, 0.012, 0.005); B.box('steel', lx + 0.13, y + 0.4, -0.26, 0.02, 0.1, 0.02); }
  }
  B.pop();
  foot(g, x, z, w, 0.6, rot, 1.9);
}

// a pile of boxes: the bottom ones on the floor (or on whatever y is: a pallet's top) without
// overlapping each other, and any second layer sitting on top of one of them, never in mid-air
// cardboard boxes, the way people leave them: squared up in a short row or block, the rest stacked on top,
// each nudged a little (a few centimetres, a few degrees), never strewn. ry turns the whole block.
export function boxes(B, g, x, z, { n = 4, seed = 6, spread = 0.6, coll = true, y = 0, ry = 0 } = {}) {
  const r = mulberry32(seed);
  const SIZES = [[0.46, 0.34, 0.32], [0.52, 0.4, 0.36], [0.6, 0.42, 0.4], [0.4, 0.3, 0.26]];
  const nFloor = Math.max(1, Math.ceil(n * 0.6));
  // on a pallet (y > 0) the block keeps to the pallet's 1.2 x 1.0 deck
  const cols = spread < 0.5 || y > 0 ? Math.min(nFloor, 2) : Math.ceil(Math.sqrt(nFloor * 1.5));
  const rows = Math.ceil(nFloor / cols), cell = 0.62, cw = 0.48;
  const c = Math.cos(ry), sn = Math.sin(ry);
  const at = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  const base = [];
  let maxH = y, k = 0;
  for (let j = 0; j < rows && k < nFloor; j++) for (let i = 0; i < cols && k < nFloor; i++, k++) {
    const [w, d, h] = SIZES[Math.floor(r() * SIZES.length)];
    const lx = (i - (cols - 1) / 2) * cell + (r() - 0.5) * 0.04, lz = (j - (rows - 1) / 2) * cw + (r() - 0.5) * 0.04;
    const [bx, bz] = at(lx, lz);
    const a = ry + (r() - 0.5) * 0.1;
    B.box('cardboard', bx, y, bz, w, h, d, a);
    base.push({ x: bx, z: bz, w, d, top: y + h, a, up: false });
    maxH = Math.max(maxH, y + h);
  }
  for (; k < n; k++) {
    const b = base.find((p) => !p.up) ; if (!b) break;
    b.up = true;
    const w = b.w - 0.04 - r() * 0.06, d = b.d - 0.04 - r() * 0.04, h = 0.22 + r() * 0.14;
    B.box('cardboard', b.x + (r() - 0.5) * 0.04, b.top, b.z + (r() - 0.5) * 0.04, w, h, d, b.a + (r() - 0.5) * 0.12);
    maxH = Math.max(maxH, b.top + h);
  }
  // each box blocks its own footprint, not the square round the whole pile
  if (coll && g) for (const b of base) footAny(g, b.x, b.z, b.w, b.d, b.a, maxH, { surf: 'raised' });
}

// chairs round a table: n of them evenly spaced and facing it, tucked in; with mess, one or two pushed
// back and turned a little, the way a room looks when people got up and left
export function tableChairs(B, g, x, z, { n = 4, dist = 0.78, seed = 1, start = 0, mess = 0.5, chair = null } = {}) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * Math.PI * 2;
    const out = r() < mess * 0.5 ? 0.15 + r() * 0.2 : 0;
    const turn = out ? (r() - 0.5) * 0.7 : (r() - 0.5) * 0.12;
    const cx = x + Math.cos(a) * (dist + out), cz = z + Math.sin(a) * (dist + out);
    // facing the table: the chair's front is local -z, so turn it to look back along the spoke
    const ry = Math.atan2(Math.cos(a), Math.sin(a)) + turn;
    if (chair) chair(B, g, cx, cz, ry, i); else chairOf(B, g, cx, cz, ry, i);
  }
}
function chairOf(B, g, x, z, ry, i) { chair(B, g, x, z, ry, { seed: i }); }

export function papers(B, x, z, { n = 6, seed = 7, spread = 1.5, y = 0.002 } = {}) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) B.box('paper', x + (r() - 0.5) * spread, y + i * 0.0005, z + (r() - 0.5) * spread, 0.21, 0.002, 0.297, r() * Math.PI);
}

defineMat('em_troffer_on', () => new THREE.MeshStandardMaterial({ color: 0xc9c9c2, emissive: 0xf2f4ff, emissiveIntensity: 0, roughness: 0.5 }));
export function troffer(B, x, y, z, { lit = false, rot = 0, fit = false } = {}) {
  // a ceiling grid can land a plain fitting on top of a lit one placed first: keep the first
  B.push(x, 0, z, rot);
  const e = B.top.elements, wx = e[12], wy = e[13] + y, wz = e[14];
  const placed = B._troffers || (B._troffers = []);
  if (placed.some((t) => Math.abs(t.y - wy) < 0.05 && Math.hypot(t.x - wx, t.z - wz) < 0.9)) { B.pop(); return; }
  placed.push({ x: wx, y: wy, z: wz });
  const w = fit ? 0.5 : 0.6, l = fit ? 1 : 1.2; // (fit: two of our half-metre tiles, so it sits in the grid)
  B.box('steel', 0, y - 0.03, 0, w + 0.02, 0.03, l + 0.02);
  B.box(lit ? 'em_troffer_on' : 'em_troffer', 0, y - 0.035, 0, w - 0.04, 0.006, l - 0.04);
  B.pop();
}

export function rack(B, g, x, z, rot, { seed = 8, label = null } = {}) {
  const r = mulberry32(seed);
  B.push(x, 0, z, rot);
  B.box('rack', 0, 0, 0, 0.6, 2.1, 1.0);
  for (let u = 0; u < 16; u++) {
    if (r() < 0.25) continue;
    const y = 0.15 + u * 0.115;
    B.box('steel_dark', 0, y, -0.49, 0.48, 0.09, 0.02);
    const nl = 1 + Math.floor(r() * 4);
    for (let k = 0; k < nl; k++) B.box(r() < 0.7 ? 'led_green' : r() < 0.5 ? 'led_amber' : 'led_blue', -0.2 + k * 0.03 + r() * 0.05, y + 0.03, -0.502, 0.008, 0.008, 0.004);
  }
  B.box('steel_dark', 0, 2.08, 0, 0.6, 0.02, 1.0);
  B.pop();
  foot(g, x, z, 0.6, 1.0, rot, 2.1);
}

// ---- cars: one shaped body per kind, built once and shared by every car of that kind ----
// a side profile (length u along the car, front at +u, height v) is extruded across the width with
// rounded edges: a lower body with the wheel arches cut out, and a narrower cabin on top. Front is local -z.
const CAR_KINDS = {
  sedan: {
    L: 4.6, W: 1.8, wb: 1.36, wr: 0.32, arch: 0.4, rock: 0.22, belt: 0.95, roof: 1.42, cab: 1.5,
    lower: [[-2.27, 0.3], [-2.08, 0.22], 'archR', 'archF', [2.08, 0.22], [2.3, 0.32], [2.33, 0.55], [2.2, 0.72], [1.95, 0.8], [0.85, 0.95], [-1.5, 0.95], [-2.12, 0.9], [-2.3, 0.76], [-2.33, 0.5]],
    cabin: [[0.85, 0.9], [-0.05, 1.4], [-1.0, 1.42], [-1.55, 0.92], [-1.55, 0.9]],
    wind: [[0.8, 0.96], [0.0, 1.37]], rear: [[-1.05, 1.39], [-1.5, 0.96]],
    winF: [[0.66, 0.99], [-0.02, 1.335], [-0.31, 1.345], [-0.31, 0.99]],
    winR: [[-0.39, 0.99], [-0.39, 1.35], [-0.99, 1.36], [-1.36, 0.99]],
    seams: [0.86, -0.35, -0.95], handles: [0.3, -0.72], mirror: 0.68,
  },
  suv: {
    L: 4.7, W: 1.86, wb: 1.42, wr: 0.36, arch: 0.45, rock: 0.3, belt: 1.08, roof: 1.74, cab: 1.56,
    lower: [[-2.33, 0.36], [-2.12, 0.3], 'archR', 'archF', [2.12, 0.3], [2.33, 0.42], [2.37, 0.7], [2.25, 0.9], [1.95, 0.98], [1.15, 1.08], [-2.2, 1.08], [-2.35, 1.0], [-2.38, 0.6]],
    cabin: [[1.15, 1.03], [0.4, 1.68], [-2.05, 1.74], [-2.28, 1.12], [-2.28, 1.03]],
    wind: [[1.1, 1.1], [0.45, 1.64]], rear: [[-2.08, 1.69], [-2.25, 1.15]],
    winF: [[0.95, 1.12], [0.42, 1.6], [0.0, 1.62], [0.0, 1.12]],
    winR: [[-0.09, 1.12], [-0.09, 1.63], [-1.25, 1.65], [-1.25, 1.12]],
    winQ: [[-1.34, 1.12], [-1.34, 1.65], [-1.98, 1.67], [-2.14, 1.12]],
    seams: [1.16, -0.05, -1.29], handles: [0.55, -0.65], mirror: 0.98,
  },
};
const _carGeo = {};
function carGeo(kind) {
  if (_carGeo[kind]) return _carGeo[kind];
  const K = CAR_KINDS[kind];
  const shape = (pts) => {
    const s = new THREE.Shape();
    let first = true;
    for (const p of pts) {
      if (p === 'archR' || p === 'archF') {
        const cu = p === 'archR' ? -K.wb : K.wb, cv = K.wr, r = K.arch, a = Math.asin((cv - K.rock) / r);
        const x0 = cu - Math.sqrt(r * r - (cv - K.rock) ** 2);
        s.lineTo(x0, K.rock);
        s.absarc(cu, cv, r, Math.PI + a, -a, true);
        continue;
      }
      if (first) { s.moveTo(p[0], p[1]); first = false; } else s.lineTo(p[0], p[1]);
    }
    s.closePath();
    return s;
  };
  // extrude the profile across the width, then turn it so length runs along z (front at -z)
  const ext = (pts, width, bt, bs) => {
    const g = new THREE.ExtrudeGeometry(shape(pts), { depth: width - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -(width - 2 * bt) / 2);
    g.rotateY(Math.PI / 2);
    return g;
  };
  const lower = ext(K.lower, K.W, 0.09, 0.03);
  const cabin = ext(K.cabin, K.cab, 0.1, 0.035);
  // glass: windscreen and rear screen as quads on the raked faces, side windows as flat panels on the cabin sides
  const quad = ([a, b], w, out) => {
    const du = b[0] - a[0], dv = b[1] - a[1], len = Math.hypot(du, dv);
    const nu = dv / len * out, nv = -du / len * out; // outward normal in the profile
    const m = new THREE.Matrix4();
    const pa = new THREE.Vector3(0, a[1] + dv / 2 + nv * 0.042, -(a[0] + du / 2 + nu * 0.042));
    // orient: plane's local y along the rake direction (u->-z, v->y), normal outward
    const dir = new THREE.Vector3(0, dv, -du).normalize(), nrm = new THREE.Vector3(0, nv, -nu).normalize();
    const xax = new THREE.Vector3().crossVectors(dir, nrm).normalize();
    m.makeBasis(xax, dir, nrm); m.setPosition(pa);
    const q = new THREE.PlaneGeometry(w, len); q.applyMatrix4(m);
    return q;
  };
  const glass = [quad(K.wind, K.cab - 0.24, 1), quad(K.rear, K.cab - 0.3, 1)];
  const sideX = K.cab / 2 + 0.004;
  for (const w of [K.winF, K.winR, K.winQ]) {
    if (!w) continue;
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); w.forEach((p, k) => (k ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])));
      const g = new THREE.ShapeGeometry(sh);
      g.rotateY(Math.PI / 2); // profile u -> -z, facing +x
      if (s < 0) { g.scale(-1, 1, 1); const ix = g.index.array; for (let q = 0; q < ix.length; q += 3) { const tmp = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = tmp; } }
      g.computeVertexNormals();
      g.translate(s * sideX, 0, 0);
      glass.push(g);
    }
  }
  // where the nose and tail are at a given height (on the rounded surface), for the lights and grille
  const edge = (v, front) => {
    const pts = K.lower.filter((p) => typeof p !== 'string' && (front ? p[0] > 1.5 : p[0] < -1.5));
    for (let k = 0; k < pts.length - 1; k++) {
      const [a, b] = [pts[k], pts[k + 1]];
      if ((a[1] - v) * (b[1] - v) <= 0 && a[1] !== b[1]) { const u = a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]); return -(u + (front ? 0.03 : -0.03)); }
    }
    return front ? -K.L / 2 : K.L / 2;
  };
  return (_carGeo[kind] = { K, lower, cabin, glass, edge });
}

export function car(B, g, x, z, rot, { paint = 'car_paint', seed = 9, coll = true, kind = null, headMat = 'laminate' } = {}) {
  const C = carGeo(kind || (seed % 3 === 1 ? 'suv' : 'sedan')), K = C.K;
  B.push(x, 0, z, rot);
  // where every parked car went, in the world (the parking check reads these)
  { const e = B.top.elements; (globalThis.__PLACED_CARS || (globalThis.__PLACED_CARS = [])).push({ x: e[12], y: e[13], z: e[14], yaw: Math.atan2(e[8], e[10]), L: K.L, W: K.W }); }
  B.geo(paint, C.lower); B.geo(paint, C.cabin);
  for (const gl of C.glass) B.geo('car_glass', gl);
  const hw = K.W / 2, f = -K.L / 2, r = K.L / 2; // front and rear faces in local z
  // wheels: tyre, rim and hub, sitting in the arches
  for (const sx of [-1, 1]) for (const sz of [-K.wb, K.wb]) {
    const tx = sx * (hw - 0.13);
    B.cyl('rubber', tx, K.wr, sz, K.wr, K.wr, 0.22, 16, 0, 0, Math.PI / 2);
    B.cyl('steel', tx + sx * 0.112, K.wr, sz, K.wr * 0.62, K.wr * 0.62, 0.01, 16, 0, 0, Math.PI / 2);
    B.cyl('steel_dark', tx + sx * 0.118, K.wr, sz, 0.05, 0.05, 0.012, 10, 0, 0, Math.PI / 2);
  }
  // door seams and handles on both sides, mirrors on the front doors
  for (const sx of [-1, 1]) {
    const px = sx * (hw + 0.001);
    for (const u of K.seams) B.box('black', px, K.rock + 0.04, -u, 0.004, K.belt - K.rock - 0.06, 0.006);
    for (const u of K.handles) { B.box('plastic_dark', px + sx * 0.008, K.belt - 0.14, -u, 0.018, 0.028, 0.13); }
    B.box(paint, sx * (hw + 0.07), K.belt + 0.03, -K.mirror, 0.14, 0.11, 0.07);
    B.box('plastic_dark', sx * (hw + 0.02), K.belt + 0.06, -K.mirror, 0.06, 0.03, 0.04);
    B.box('car_glass', sx * (hw + 0.07), K.belt + 0.045, -K.mirror + 0.041, 0.11, 0.08, 0.003);
  }
  // bumpers, grille, plates, lights
  const bh = K.rock + 0.1;
  B.box('plastic_dark', 0, bh - 0.06, f - 0.02, K.W - 0.16, 0.2, 0.12);
  B.box('plastic_dark', 0, bh - 0.06, r + 0.02, K.W - 0.16, 0.2, 0.12);
  B.box('plastic_dark', 0, bh + 0.13, C.edge(bh + 0.2, true) + 0.012, 0.8, 0.14, 0.03); // grille
  B.box('laminate', 0, bh - 0.02, f - 0.085, 0.5, 0.11, 0.01); B.box('laminate', 0, bh - 0.02, r + 0.085, 0.5, 0.11, 0.01); // plates
  for (const sx of [-1, 1]) {
    B.box(headMat, sx * 0.6, bh + 0.24, C.edge(bh + 0.29, true) + 0.01, 0.34, 0.1, 0.03);
    B.box('em_red', sx * 0.64, bh + 0.33, C.edge(bh + 0.38, false) - 0.01, 0.3, 0.1, 0.03);
  }
  B.pop();
  if (coll) foot(g, x, z, K.W + 0.1, K.L + 0.2, rot, K.roof);
}

export function pillar(B, g, x, z, { s = 0.6, h = 2.8, mat = 'wall_conc' } = {}) {
  B.box(mat, x, 0, z, s, h - 0.006, s, 0, 0, 0, 1); // top a hair under the ceiling and any beam it carries
  if (g) g.rasterBox(x - s / 2, z - s / 2, x + s / 2, z + s / 2, h);
}

// a wall-mounted illuminated EXIT sign: housing on the wall, the lit face toward local -z
export function exitSign(B, x, y, z, ry) {
  B.push(x, y, z, ry); wallReg(B, 'exit sign', 0.36, 0.05, 0.16, { mount: true, back: 0.025 });
  B.box('plastic_gray', 0, 0, 0, 0.36, 0.16, 0.05);
  B.box('em_exit', 0, 0.02, -0.026, 0.33, 0.13, 0.003);
  B.pop();
}
// battery emergency light: a housing whose back sits 0.04 behind the mount point (on the wall), front
// toward local -z, with two round lamp heads on short necks on top, tipped down, and a test light
export function emergLight(B, x, y, z, ry) {
  B.push(x, y, z, ry); wallReg(B, 'emergency light', 0.3, 0.08, 0.12, { mount: true, back: 0.04 });
  B.box('plastic_beige', 0, 0, 0, 0.3, 0.12, 0.08);
  for (const s of [-1, 1]) {
    B.cyl('plastic_beige', s * 0.095, 0.1375, -0.005, 0.012, 0.012, 0.035, 8); // neck on the housing top
    B.push(s * 0.095, 0.172, -0.015, 0, -0.45, 0);
    B.cyl('plastic_beige', 0, 0, 0, 0.042, 0.038, 0.07, 14, Math.PI / 2);   // lamp head
    B.cyl('em_emerg', 0, 0, -0.036, 0.034, 0.034, 0.004, 14, Math.PI / 2);  // lens
    B.pop();
  }
  B.box('led_red', 0, 0.045, -0.042, 0.012, 0.012, 0.004);
  B.pop();
}
export function wallPanel(B, x, y, z, ry, { w = 0.5, h = 0.7, d = 0.12, mat = 'painted_metal' } = {}) {
  B.push(x, y, z, ry); wallReg(B, 'wall panel', w, d, h, { mount: true, back: d });
  B.box(mat, 0, 0, d / 2, w, h, d);
  B.box('steel', w / 2 - 0.05, h / 2, -0.005, 0.02, 0.08, 0.02);
  B.pop();
}
// an extinguisher standing at (x, z) on a floor at height y (its bottom), or hung on a wall hook when wall
// gives the wall's direction from it as [dx, dz]
export function extinguisher(B, x, y, z, wall = null) {
  B.cyl('door_fire', x, y + 0.25, z, 0.08, 0.08, 0.5, 12);
  B.cyl('plastic_dark', x, y + 0.55, z, 0.03, 0.05, 0.1, 8);
  if (wall) {
    // a bracket from the wall to the cylinder's back
    const [dx, dz] = wall;
    B.box('steel_dark', x + dx * 0.095, y + 0.3, z + dz * 0.095, Math.abs(dx) > 0.5 ? 0.03 : 0.1, 0.06, Math.abs(dz) > 0.5 ? 0.03 : 0.1);
  }
}
export function frame(B, x, y, z, ry, w, h, kind) {
  B.push(x, y, z, ry);
  B.box('desk_dark', 0, -h / 2 - 0.03, 0.012, w + 0.06, h + 0.06, 0.02);
  B.pop();
  B.push(x, y, z, ry);
  B.plane(posterMat(kind), 0, 0, -0.001, w, h, Math.PI);
  B.pop();
}
defineMat('wb_rail', () => new THREE.MeshStandardMaterial({ color: 0xa6a9ab, roughness: 0.45, metalness: 0.15 }));
defineMat('wb_face', () => new THREE.MeshStandardMaterial({ color: 0xcfcfc9, roughness: 0.3 }));
export function whiteboard(B, x, y, z, ry, w = 2, h = 1.1) {
  B.push(x, y, z, ry); wallReg(B, 'whiteboard', w, 0.02, h, { mount: true, back: 0.02 });
  // the board, an aluminium rail right round it that stands proud of its face, and a tray along the bottom with a pen and a rubber left on it
  const R = 0.034; B.box('wb_face', 0, 0.02, 0.006, w, h, 0.014);
  for (const s of [-1, 1]) B.box('wb_rail', s * (w / 2 + 0.005), 0.02 - R / 2, 0.003, R, h + R, 0.034);
  for (const v of [0.02 - R / 2, 0.02 + h - R / 2]) B.box('wb_rail', 0, v, 0.0035, w - R + 0.012, R, 0.033);
  B.box('wb_rail', 0, -0.012, -0.045, w * 0.62, 0.012, 0.07); B.box('wb_rail', 0, 0, -0.0775, w * 0.62, 0.016, 0.005);
  B.cyl('plastic_dark', w * 0.14, 0.009, -0.05, 0.009, 0.009, 0.13, 8, 0, 0, Math.PI / 2); B.box('plastic_dark', -w * 0.18, 0, -0.047, 0.13, 0.032, 0.048);
  B.pop();
}
export function stanchion(B, g, x, z) {
  B.cyl('steel', x, 0.02, z, 0.15, 0.15, 0.04, 14); B.cyl('steel', x, 0.5, z, 0.025, 0.025, 1.0, 8); B.cyl('steel', x, 1.0, z, 0.04, 0.04, 0.05, 10);
  if (g) g.rasterBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 1.0, { occ: false });
}
export function belt(B, x0, z0, x1, z1) { B.pipe('rubber', [x0, 0.95, z0], [x1, 0.95, z1], 0.025, 4); }

export function sawhorse(B, g, x, z, rot) {
  B.push(x, 0, z, rot);
  B.box('yellow_metal', 0, 0.75, 0, 1.2, 0.08, 0.08);
  for (const s of [-1, 1]) { B.box('yellow_metal', s * 0.5, -0.018, 0.15, 0.05, 0.8, 0.05, 0, -0.35); B.box('yellow_metal', s * 0.5, -0.018, -0.15, 0.05, 0.8, 0.05, 0, 0.35); }
  B.pop();
  foot(g, x, z, 1.2, 0.6, rot, 0.85, { occ: false });
}
export function drywallStack(B, g, x, z, rot, { n = 12 } = {}) {
  B.push(x, 0, z, rot);
  B.box('plywood', 0, 0, 0, 2.4, 0.08, 1.2);
  for (let i = 0; i < n; i++) B.box('wall_reno_fin', 0, 0.08 + i * 0.016, 0, 2.4, 0.015, 1.2);
  B.pop();
  foot(g, x, z, 2.4, 1.2, rot, 0.08 + n * 0.016, { occ: false, surf: 'wood' });
}
export function bucket(B, g, x, z) { B.cyl('plastic_beige', x, 0.2, z, 0.15, 0.13, 0.4, 12); if (g) g.rasterBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.4, { occ: false }); }
export function ladder(B, g, x, z, rot) {
  B.push(x, 0, z, rot);
  for (const s of [-1, 1]) { B.box('yellow_metal', s * 0.22, 0, -0.3, 0.05, 1.9, 0.05, 0, 0.18); B.box('yellow_metal', s * 0.22, 0, 0.3, 0.05, 1.9, 0.05, 0, -0.18); }
  for (let i = 0; i < 5; i++) B.box('yellow_metal', 0, 0.3 + i * 0.32, -0.4155 + i * 0.0582, 0.44, 0.03, 0.08); // (up the front rails)
  B.pop();
  foot(g, x, z, 0.6, 0.8, rot, 1.9, { occ: false });
}
export function scaffold(B, g, x, z, rot, { w = 2.4, d = 1.2, h = 2.0 } = {}) {
  B.push(x, 0, z, rot);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('rust', sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.05, h, 0.05);
  for (const y of [0.1, h / 2, h - 0.05]) { B.box('rust', 0, y, -d / 2 + 0.03, w, 0.04, 0.04); B.box('rust', 0, y, d / 2 - 0.03, w, 0.04, 0.04); }
  B.box('plywood', 0, h, 0, w, 0.04, d);
  B.pipe('rust', [-w / 2, 0.1, -d / 2], [w / 2, h, -d / 2], 0.02, 4);
  B.pop();
  // only legs collide; the walk-under is blocked anyway by low cross bars
  foot(g, x, z, w, d, rot, h + 0.05, { occ: false });
}
export function workLight(B, x, z, h = 1.6) {
  B.push(x, 0, z, 0);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; B.pipe('yellow_metal', [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [0, h * 0.6, 0], 0.012, 4); }
  B.box('yellow_metal', 0, h * 0.6, 0, 0.03, h * 0.4, 0.03);
  B.box('yellow_metal', 0, h - 0.05, 0, 0.3, 0.22, 0.1);
  B.box('em_work', 0, h - 0.04, -0.051, 0.26, 0.18, 0.005);
  B.pop();
}
export function toolChest(B, g, x, z, rot) {
  B.push(x, 0, z, rot); wallReg(B, 'tool chest', 0.9, 0.5, 0.95);
  B.box('car_paint2', 0, 0.1, 0, 0.9, 0.85, 0.5);
  for (let i = 0; i < 5; i++) B.box('steel', 0, 0.2 + i * 0.15, -0.255, 0.8, 0.012, 0.012);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.2, 0.2]) B.cyl('rubber', sx, 0.05, sz, 0.05, 0.05, 0.04, 8, Math.PI / 2);
  B.pop();
  foot(g, x, z, 1.0, 0.6, rot, 0.95);
}
export function pallet(B, g, x, z, rot, { y = 0 } = {}) {
  B.push(x, y, z, rot);
  for (let i = 0; i < 5; i++) B.box('plywood', -0.48 + i * 0.24, 0.1, 0, 0.12, 0.03, 1.2);
  for (const s of [-0.5, 0, 0.5]) B.box('plywood', 0, 0, s, 1.2, 0.1, 0.1);
  B.pop();
  footAny(g, x, z, 1.2, 1.2, rot, y + 0.13, { occ: false, surf: 'wood' });
}
