// Roof. Wind, rain, plant equipment and the drop. The building maintenance unit (BMU) is parked over
// Haverly's corner: key switch, slew the jib out over the parapet, open the gate, ride the cradle down the face.
import { outlineOn, standIn } from '../game/outline.js';
import { ROOF, ROOF_Y } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from '../game/keycolors.js';
import * as P from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { Builder } from '../world/builder.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { met, tryLine } from '../game/met.js';
import { note, plate, sign, tween, wait } from '../game/things.js';
import { emergency, camPath } from './common.js';
import { mulberry32, clamp, damp, lerp, smooth } from '../util.js';
import { makePuddle } from '../world/puddle.js';
import { boxHide } from './hideouts.js';
import { platformControls, angleAt, UP_T, OUT_T, ALL as SLEW_T } from './bmuctl.js';

const FN = 0, FS = Math.PI, FE = -Math.PI / 2, FW = Math.PI / 2;
const H = 3.4;

defineMat('bmu_white', () => new THREE.MeshStandardMaterial({ color: 0xb3ae9f, roughness: 0.5, metalness: 0.25 }));
defineMat('diamond', () => new THREE.MeshStandardMaterial({ color: 0x5f6163, roughness: 0.42, metalness: 0.7 }));
defineMat('rope', () => new THREE.MeshStandardMaterial({ color: 0x2c2c2a, roughness: 0.55, metalness: 0.6 }));
defineMat('membrane', () => new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.3 }));
defineMat('copper', () => new THREE.MeshStandardMaterial({ color: 0x3d5a48, roughness: 0.6, metalness: 0.5 }));
defineMat('em_beacon', () => new THREE.MeshStandardMaterial({ color: 0x3a2400, emissive: 0xffa020, emissiveIntensity: 0, roughness: 0.3, transparent: true, opacity: 0.85 }));
defineMat('em_avia', () => new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1a10, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('em_panel', () => new THREE.MeshStandardMaterial({ color: 0x2a1c00, emissive: 0xffb030, emissiveIntensity: 0, roughness: 0.4 }));
defineMat('em_go', () => new THREE.MeshStandardMaterial({ color: 0x0b2a10, emissive: 0x30ff60, emissiveIntensity: 0, roughness: 0.4 }));
defineMat('louver', () => {
  const t = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#3b3e3f'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { c.fillStyle = '#16191a'; c.fillRect(0, y, w, 4); c.fillStyle = '#5a5e5f'; c.fillRect(0, y + 4, w, 1); } }, { wrap: true });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.4 });
});

// ---- BMU geometry constants (roof local) ----
const PEND_UP = 0.16, PEND_DOWN = 0.05; // the hand box's two buttons, heights on it
const BX = 39.5, BZ = 3.0, PIV_Y = 3.2;  // slew pivot
const JIB = 3.25;                          // pivot to hoist beam
const STOW_Y = 0.35, LIFT_Y = 2.05, DECK_Y = 0.0; // platform floor heights (roof local)
const DOWN = 0.5, UP = 0.4;                // the platform's speeds, m/s
const AWAY = ROOF_Y - 1.9;                           // below this it won't come back up past here: you've left
const BOTTOM = 0.12;                       // platform floor world y at the plaza

// all moving state for the roof (rebuilt with the floor)
const ST = {};
function resetST() {
  Object.assign(ST, {
    on: false, s: 0, deployed: false, slewing: false, gate: 0, gateOpen: false, gateBusy: false,
    riding: false, py: 0, vy: 0, dir: 0, away: false, landed: false, steppedOff: false, endT: 0, ended: false,
    sway: 0, swayV: 0, swayZ: 0, swayZV: 0, bounce: 0, bounceV: 0,
  });
}
resetST();

export const roof = {
  level: ROOF, name: 'R', H, reverb: 'outside', wet: 0.22, lightningMul: 1, noCeiling: true,
  walls: ['wall_conc'], floors: ['fl_conc_wet'], surf: ['roof'], ceils: ['ce_conc'],
  facade: 'wall_conc', noiseMul: 0.85,
  amb: () => ({ room: 0, hum: 0 }),
  surface(x, z) {
    for (const p of ROOF_PUDDLES) { const s = p.at(x, z); if (s) return s; }
    return null;
  },
  draw(m) {
    m.perimeter('=', '=');
    m.core(ROOF);
    // nothing on the roof opens into the core except the stair door
    for (const [x, z] of [[27, 13], [28, 13], [23, 23], [27, 23]]) m.set(x, z, '#');
    m.fill(23, 18, 24, 22, 'X'); m.fill(26, 18, 28, 22, 'X');
  },
  build(floor, B, g) {
    resetST();
    ST.floor = floor;
    G.roofST = ST;
    buildParapet(floor, B, g);
    buildPlant(floor, B, g);
    buildBulkhead(floor, B, g);
    buildBMU(floor, B, g);
    walkway(B, g);
  },
};

// the pavers a flat roof has wherever people walk it for work, so they don't wear through the membrane: from the stair door round
// to the elevator machine room, and to the window platform
function walkway(B, g) {
  const r = mulberry32(88), lay = (x0, z0, x1, z1) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.66); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (g.boxFree(x - 0.31, z - 0.31, x + 0.31, z + 0.31)) B.box('wall_conc', x + (r() - 0.5) * 0.02, 0, z + (r() - 0.5) * 0.02, 0.6, 0.022, 0.6, (r() - 0.5) * 0.035); } };
  lay(17.6, 20.5, 16.4, 20.5); lay(16.4, 19.84, 16.4, 11.4); lay(17.06, 11.4, 32.9, 11.4); lay(32.9, 10.74, 32.9, 3.6); lay(33.56, 3.6, 36.4, 3.6); lay(31.0, 12.06, 31.0, 15.4);
}
const ROOF_PUDDLES = [];
const PUDDLES = [[12, 16, 2.2, 1.3], [26, 5, 1.6, 0.9], [33, 33, 2.4, 1.1], [44, 12, 1.2, 2.0], [16, 26, 1.4, 0.8], [6, 5, 1.0, 1.6]];

// ------------------------------------------------------------ parapet, edge, roof surface
function buildParapet(floor, B, g) {
  const ph = 1.1;
  // north edge has the BMU gate between 38.9 and 40.1
  B.box('wall_conc', 19.45, 0, 0.5, 38.9, ph, 0.3); B.box('wall_conc', 44.05, 0, 0.5, 7.9, ph, 0.3);
  B.box('wall_conc', 24, 0, 35.5, 48, ph, 0.3);
  B.box('wall_conc', 0.5, 0, 18, 0.3, ph, 34.7); B.box('wall_conc', 47.5, 0, 18, 0.3, ph, 34.7);
  // coping
  B.box('steel', 19.45, ph, 0.5, 38.9, 0.04, 0.38); B.box('steel', 44.05, ph, 0.5, 7.9, 0.04, 0.38);
  B.box('steel', 24, ph, 35.5, 48.08, 0.04, 0.38);
  B.box('steel', 0.5, ph, 18, 0.38, 0.04, 34.7); B.box('steel', 47.5, ph, 18, 0.38, 0.04, 34.7);
  // gate posts
  for (const x of [38.85, 40.15]) { B.box('steel_dark', x, 0, 0.55, 0.1, 1.09, 0.1); }
  // lightning protection: air terminals every 6 m on the coping, a copper conductor between them
  const term = (x, z) => { B.cyl('copper', x, ph + 0.2, z, 0.006, 0.009, 0.36, 5); B.box('copper', x, ph + 0.04, z, 0.05, 0.02, 0.05); };
  for (let x = 3; x < 47; x += 6) { if (x > 38 && x < 41) continue; term(x, 0.5); term(x, 35.5); }
  for (let z = 3; z < 35; z += 6) { term(0.5, z); term(47.5, z); }
  B.box('copper', 24, ph + 0.045, 0.6, 47, 0.008, 0.008); B.box('copper', 24, ph + 0.045, 35.4, 47, 0.008, 0.008);
  B.box('copper', 0.6, ph + 0.045, 18, 0.008, 0.008, 35); B.box('copper', 47.4, ph + 0.045, 18, 0.008, 0.008, 35);
  // the gate: a tube frame hinged on the west post, swings in over the roof
  // hinged just inside the parapet; opens right round and lies back along the inner face
  const gate = new THREE.Group(); gate.position.set(38.9, 0, 0.69);
  const gb = new Builder();
  for (const y of [0.1, 0.55, 1.05]) gb.box('yellow_metal', 0.6, y, 0, 1.18, 0.04, 0.04);
  for (const x of [0.03, 1.17]) gb.box('yellow_metal', x, 0.08, 0, 0.04, 1.0, 0.04);
  gb.box('steel_dark', 1.12, 0.92, 0.0, 0.08, 0.1, 0.07); // latch
  // on its street side it carries a piece of the building's own panel and cap, so that shut, the roof's edge runs straight through
  gb.box('facade_own', 0.575, -0.01, -0.33, 1.1, 1.06, 0.04); gb.box('frame', 0.575, 1.03, -0.33, 1.1, 0.13, 0.14);
  for (const x of [0.12, 1.0]) for (const y of [0.12, 0.98]) gb.box('steel_dark', x, y, -0.165, 0.05, 0.04, 0.31);
  gb.finish(gate);
  floor.group.add(gate);
  ST.gateMesh = gate;
  const latch = new THREE.Vector3(40.0, floor.y + 0.95, 0.5);
  floor.interact({
    pos: () => { const a = gate.rotation.y; return latch.set(38.9 + Math.cos(a) * 0.75, floor.y + 0.8, 0.69 - Math.sin(a) * 0.75); },
    hlObj: gate, framed: true, radius: 0.36, noOcclusion: true, // (the whole of the gate, from right up against it too)
    reach: 1.9, looseAim: true,
    enabled: () => !ST.gateBusy && !ST.riding, verb: () => (ST.gateOpen ? 'Close' : 'Open'),
    use: () => {
      ST.gateBusy = true;
      const open = !ST.gateOpen;
      const at = { x: 39.6, y: floor.y + 0.9, z: 0.6 };
      G.audio.play('clack', { pos: at, vol: 0.6 });
      G.audio.play('creak', { pos: at, vol: 0.5, delay: 0.1, dur: 0.8 });
      const a0 = gate.rotation.y, a1 = open ? -Math.PI + 0.06 : 0;
      tween(open ? 1.5 : 1.2, (k) => { const e = open ? 1 - (1 - k) * (1 - k) : k * k; gate.rotation.y = lerp(a0, a1, e); }, () => {
        ST.gateOpen = open; ST.gateBusy = false;
        if (!open) G.audio.play('clack', { pos: at, vol: 0.8 });
      });
    },
  });
  // puddles where the membrane has sagged; a few drains
  // (soft-edged and irregular, each with its damp ring: they were hard-edged ellipses)
  ROOF_PUDDLES.length = 0;
  PUDDLES.forEach(([x, z, rx, rz], i) => ROOF_PUDDLES.push(makePuddle(floor.group, { x, y: 0.006, z, rx: rx * 0.85, rz: rz * 0.85, seed: 40 + i, rot: (i * 0.7) % 1.2 }))); // above the membrane strips
  for (const [x, z] of [[12, 16], [33, 33], [44, 12]]) { B.cyl('steel_dark', x, 0.012, z, 0.16, 0.16, 0.02, 12); B.cyl('black', x, 0.015, z, 0.1, 0.1, 0.02, 10); }
  // membrane seams
  for (let z = 4; z < 35; z += 4) B.box('membrane', 24, 0.002, z, 46.4, 0.003, 0.05);
}

// ------------------------------------------------------------ plant: units, cooling tower, mast, dishes
function buildPlant(floor, B, g) {
  const r = mulberry32(2020);
  const fans = [];
  // bay: its near end is an empty filter section with a door in it, 1.2 m square
  const unit = (x0, z0, x1, z1, h, nFans, bay = 0) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    B.box('steel_dark', cx, 0, cz, w + 0.2, 0.25, d + 0.2); // curb
    if (!bay) B.box('unit_paint', cx, 0.25, cz, w, h - 0.25, d);
    else {
      B.box('unit_paint', cx + bay / 2, 0.25, cz, w - bay, h - 0.25, d); B.box('unit_paint', x0 + bay / 2, 0.25, cz - bay / 2, bay, h - 0.25, d - bay);
      boxHide(floor, B, g, { id: 'r-unit', kind: 'cabinet', reg: 'roof unit', x: x0 + bay / 2, z: z1 - bay / 2, rot: FS, w: bay, d: bay, h, base: 0.25, mat: 'unit_paint', stand: 0.85, swing: 1.7, az: -0.32, eye: 1.62, handle: 'steel_dark',
        vent: { type: 'h', u0: 0.18, u1: bay - 0.2, y0: 1.42, y1: 1.84, n: 6, b: 0.02, d: 0.02, tilt: 0.3 }, look: { range: 0.9, lean: 0.14 } });
    }
    B.box('louver', cx, 0.45, z0 - 0.005, w - 0.4, h * 0.45, 0.01);
    B.box('louver', cx + bay / 2, 0.45, z1 + 0.005, w - 0.4 - bay, h * 0.45, 0.01);
    B.box('painted_metal', cx, h, cz, w + 0.06, 0.05, d + 0.06);
    for (let i = 0; i < nFans; i++) {
      const fx = x0 + (i + 0.5) * w / nFans;
      B.cyl('steel_dark', fx, h + 0.12, cz, 0.62, 0.62, 0.22, 20);
      B.cyl('black', fx, h + 0.06, cz, 0.58, 0.58, 0.1, 20);
      // guard grille
      for (let k = -2; k <= 2; k++) B.box('steel', fx + k * 0.22, h + 0.24, cz, 0.012, 0.012, 1.18 - Math.abs(k) * 0.16);
      const blades = new THREE.Group(); blades.position.set(fx, h + 0.17, cz);
      const fb = new Builder();
      for (let k = 0; k < 4; k++) fb.box('painted_metal', 0, 0, 0, 0.12, 0.012, 1.04, k * Math.PI / 4, 0, 0.25);
      fb.cyl('steel_dark', 0, 0, 0, 0.07, 0.07, 0.06, 8);
      fb.finish(blades);
      floor.group.add(blades);
      fans.push({ g: blades, w: 0.2 + r() * 0.3, ph: r() * 6 });
    }
    // service panel with a data plate
    B.box('steel', x0 + bay + 0.8, 0.7, z1 + 0.012, 0.5, 0.3, 0.012);
    g.rasterBox(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, h + 0.25);
  };
  unit(3, 9, 9, 13, 1.9, 2);
  unit(31, 25.5, 36, 30, 2.1, 2, 1.2);
  unit(10, 28, 13, 30.5, 1.4, 1);
  // duct from RTU-1 turning down into the roof
  B.box('duct', 6, 0.25, 14.0, 1.0, 0.8, 2.0); B.box('duct', 6, 0.0, 15.2, 1.1, 1.05, 0.5); B.box('steel_dark', 6, 0, 15.2, 1.3, 0.12, 0.7);
  g.rasterBox(5.4, 13, 6.6, 15.5, 1.05);
  // cooling tower, SW corner: slatted, a water drip inside
  // (as big as three floors' cooling needs: it was the old tall tower's)
  B.box('steel_dark', 5, 0, 30, 4.4, 0.3, 4.4);
  B.box('louver', 5, 0.3, 30, 4.2, 1.6, 4.2);
  B.box('unit_paint', 5, 1.9, 30, 4.2, 0.6, 4.2);
  B.cyl('unit_paint', 5, 2.75, 30, 1.1, 1.2, 0.5, 24);
  B.cyl('black', 5, 3.0, 30, 1.0, 1.0, 0.02, 24);
  { const blades = new THREE.Group(); blades.position.set(5, 2.85, 30); const fb = new Builder(); for (let k = 0; k < 3; k++) fb.box('painted_metal', 0, 0, 0, 0.22, 0.02, 1.9, k * Math.PI / 3, 0, 0.2); fb.finish(blades); floor.group.add(blades); fans.push({ g: blades, w: 0.12, ph: 0 }); }
  for (let k = 0; k < 6; k++) B.box('steel', 3.0 + k * 0.8, 0, 27.86, 0.06, 2.5, 0.06);
  // ladder on its east face (cage), going nowhere you can climb in the rain
  for (let y = 0.3; y < 2.5; y += 0.3) B.box('steel', 7.18, y, 30, 0.034, 0.03, 0.45);
  for (const z of [29.78, 30.22]) B.box('steel', 7.18, 0, z, 0.04, 2.6, 0.04);
  g.rasterBox(2.75, 27.75, 7.3, 32.25, 2.5);
  const drip = { x: 5, y: floor.y + 1.0, z: 30 };
  floor.updaters.push(() => {
    if (!G.audio.ok) return;
    if (!floor.towerLoop) floor.towerLoop = G.audio.loop('water', drip, 0.0);
    const p = G.player, near = p.zone && p.zone.floor === floor ? Math.max(0, 1 - Math.hypot(p.pos.x - drip.x, p.pos.z - drip.z) / 14) : 0;
    floor.towerLoop.set(near * 0.5, 0.5);
  });
  // exhaust fans
  for (const [x, z] of [[14, 4], [26, 31], [44, 20], [10, 21]]) {
    B.box('steel_dark', x, 0, z, 0.9, 0.3, 0.9);
    B.cyl('painted_metal', x, 0.55, z, 0.32, 0.36, 0.5, 14);
    B.cyl('painted_metal', x, 0.9, z, 0.62, 0.3, 0.22, 16);
    B.cyl('painted_metal', x, 1.04, z, 0.1, 0.62, 0.08, 16);
    g.rasterBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 1.1);
  }
  // vent stacks
  for (const [x, z] of [[17, 10], [17.4, 10.2], [30.6, 12], [3.4, 17], [42, 33]]) { B.cyl('steel_dark', x, 0.55, z, 0.07, 0.07, 1.1, 8); B.cyl('steel_dark', x, 1.12, z, 0.11, 0.08, 0.06, 8); }
  // antenna mast with an obstruction light, guyed
  const mx = 44.5, mz = 30.5, mh = 8;
  B.box('wall_conc', mx, 0, mz, 1.4, 0.35, 1.4);
  for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]]) B.pipe('steel', [mx + dx, 0.35, mz + dz], [mx + dx * 0.4, mh, mz + dz * 0.4], 0.025, 6);
  for (let y = 0.8; y < mh - 0.5; y += 0.9) {
    const s = 0.25 * (1 - 0.6 * (y / mh));
    B.box('steel', mx, y, mz - s, s * 2, 0.02, 0.02); B.box('steel', mx, y, mz + s, s * 2, 0.02, 0.02);
    B.box('steel', mx - s, y, mz, 0.02, 0.02, s * 2); B.box('steel', mx + s, y, mz, 0.02, 0.02, s * 2);
  }
  B.box('steel', mx, mh, mz, 0.3, 0.025, 0.3); // the cap plate the four legs meet under
  B.cyl('steel', mx, mh + 1.025, mz, 0.015, 0.03, 2, 6);
  B.box('em_avia', mx, mh + 2.0, mz, 0.14, 0.12, 0.14);
  floor.fixture({ x: mx, y: mh + 1.9, z: mz, color: 0xff2010, intensity: 5, dist: 16, flicker: 'slowpulse', on: true, mat: M('em_avia'), matInt: 3 });
  for (const [ax, az] of [[38, 34.6], [46.8, 24], [46.8, 34.6]]) { B.pipe('steel', [mx, mh * 0.7, mz], [ax, 0.05, az], 0.006, 4); B.box('steel_dark', ax, 0, az, 0.2, 0.1, 0.2); g.rasterBox(ax - 0.15, az - 0.15, ax + 0.15, az + 0.15, 0.1, { occ: false, step: false }); }
  g.rasterBox(mx - 0.75, mz - 0.75, mx + 0.75, mz + 0.75, 2.5);
  // a satellite dish on a ballast frame
  for (const [x, z, s] of [[17.2, 33.4, 0.8]]) {
    B.box('steel_dark', x, 0, z, 1.4, 0.12, 1.4); for (const dx of [-0.5, 0.5]) B.box('wall_conc', x + dx, 0.12, z, 0.35, 0.18, 1.2);
    B.pipe('steel', [x, 0.12, z], [x, 1.32, z], 0.04, 8);
    const geo = new THREE.SphereGeometry(s, 18, 8, 0, Math.PI * 2, 0, 0.75); geo.rotateX(Math.PI / 2 - 0.5);
    B.geo('painted_metal', geo, x, 1.2 + s * 0.2, z - s * 0.3, Math.PI);
    B.pipe('steel', [x, 1.3, z], [x, 1.7, z - s * 0.9], 0.012, 4);
    g.rasterBox(x - 0.75, z - 0.75, x + 0.75, z + 0.75, 1.9);
  }
  // overhead pipe bridge from RTU-2 to the bulkhead: you walk under it
  for (const x of [30.4, 33.0]) { B.box('steel', x, 0, 24.6, 0.1, 2.35, 0.1); B.box('steel_dark', x, 0, 24.6, 0.3, 0.06, 0.3); g.rasterBox(x - 0.12, 24.48, x + 0.12, 24.72, 2.3, { occ: false }); }
  B.box('steel', 31.7, 2.3, 24.6, 3.0, 0.08, 0.5);
  B.box('steel', 29.7, 2.3, 24.6, 1.0, 0.08, 0.5);
  for (const [dx, mat] of [[-0.12, 'pipe_green'], [0.12, 'pipe_red']]) {
    const zz = 24.6 + dx, xx = 28.9 + dx;
    B.pipe(mat, [xx, 2.48, zz], [33.3, 2.48, zz], 0.07, 10); B.sphere(mat, xx, 2.48, zz, 0.08);
    B.pipe(mat, [xx, 2.48, zz], [xx, 2.48, 23.62], 0.07, 10);
    B.pipe(mat, [33.3, 2.48, zz], [33.3, 2.1, 25.5], 0.07, 10);
  }
  B.box('steel_dark', 28.9, 2.3, 23.62, 0.6, 0.36, 0.04);
  floor.updaters.push((dt) => {
    const t = G.t, gust = 0.6 + 0.4 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
    for (const f of fans) f.g.rotation.y += dt * f.w * (0.5 + gust) * 2.2;
  });
}

// ------------------------------------------------------------ bulkhead: the stair penthouse
function buildBulkhead(floor, B, g) {
  // cap over the core and its drip edge
  B.box('wall_conc', 24.0, H, 18.5, 11.5, 0.3, 10.5);
  B.box('steel', 24.0, H + 0.3, 18.5, 11.6, 0.05, 10.6);
  // caged bulb over the roof door (stair lighting circuit), a camera on the corner
  B.box('steel_dark', 18.32, 2.38, 20.5, 0.16, 0.06, 0.16);
  B.sphere('em_bulb', 18.27, 2.3, 20.5, 0.05);
  for (let k = 0; k < 4; k++) B.box('steel', 18.27 + (k < 2 ? -0.06 : 0.06), 2.22, 20.5 + (k % 2 ? -0.06 : 0.06), 0.008, 0.16, 0.008);
  floor.fixture({ x: 18.0, y: 2.2, z: 20.5, color: 0xffe2b8, intensity: 4, dist: 9, flicker: 'buzz', on: () => G.flag('power'), mat: M('em_bulb'), matInt: 2 });
  B.box('plastic_gray', 17.95, 2.9, 23.45, 0.1, 0.1, 0.24, 0.5);
  B.box('black', 17.9, 2.92, 23.3, 0.06, 0.06, 0.03, 0.5);
  B.box('led_red', 17.88, 2.97, 23.31, 0.008, 0.008, 0.008);
  sign(B, 'ROOF  ·  STAIR A', 18.395, 2.62, 20.5, FE, 0.6, 0.1, { bg: '#d8d3c2', fg: '#1a1a1a', font: 'bold 26px Arial', grime: 0.4 });
  // machine room door on the east face (dead, chained from inside)
  B.box('steel_dark', 29.615, 0, 15.5, 0.03, 2.18, 1.03);
  B.box('door_steel', 29.635, 0, 15.5, 0.05, 2.1, 0.95);
  B.box('steel', 29.68, 1.0, 15.85, 0.05, 0.04, 0.14);
  sign(B, 'ELEVATOR MACHINE ROOM', 29.662, 1.62, 15.5, FW, 0.5, 0.1, { bg: '#d8d3c2', fg: '#1a1a1a', font: 'bold 22px Arial', grime: 0.5 });
  floor.interact({ hlObj: outlineOn(floor.group, [[29.635, 0, 15.5, 0.06, 2.1, 0.95]]), pos: new THREE.Vector3(29.7, floor.y + 1.0, 15.85), radius: 0.18, reach: 1.8, use: () => { G.audio.play('locked', { pos: { x: 29.5, y: floor.y + 1, z: 15.8 }, vol: 0.8 }); G.audio.play('rattle', { pos: { x: 29.5, y: floor.y + 1, z: 15.8 }, vol: 0.3, delay: 0.05 }); } });
  // cable tray on the north face
  B.box('tray', 24, 2.6, 13.24, 11, 0.06, 0.3);
  for (let x = 19; x < 30; x += 1.5) B.box('steel', x, 2.66, 13.38, 0.03, 0.4, 0.03);
  // smoker's corner on the south face: one chair, a coffee can full of filters
  B.box('steel', 21.0, 0, 24.3, 0.46, 0.44, 0.04, 0.2); B.box('steel', 21.0, 0.44, 24.5, 0.46, 0.02, 0.44, 0.2);
  B.box('steel', 21.03, 0.44, 24.72, 0.46, 0.44, 0.02, 0.2, 0.15);
  g.rasterBox(20.7, 24.1, 21.3, 24.85, 0.85, { occ: false });
  B.cyl('steel', 21.8, 0.08, 24.3, 0.08, 0.08, 0.16, 12);
  sign(B, 'NO SMOKING', 20.2, 1.6, 24.005, 0, 0.36, 0.12, { bg: '#d8d3c2', fg: '#8a1a10', font: 'bold 26px Arial', grime: 0.5 });
  for (let k = 0; k < 7; k++) B.cyl('paper', 21.8 + (r7(k) - 0.5) * 0.1, 0.16, 24.3 + (r7(k + 9) - 0.5) * 0.1, 0.006, 0.006, 0.03, 5, 0.3, k, 0.5);
  for (let k = 0; k < 5; k++) B.cyl('paper', 21.4 + r7(k + 3) * 1.4, 0.006, 24.45 + r7(k + 5) * 0.8, 0.005, 0.005, 0.03, 5, 0, k, Math.PI / 2);
  // the guard's cap and torch, near the north edge. He went to look.
  B.cyl('plastic_dark', 25.4, 0.03, 1.2, 0.11, 0.12, 0.07, 14, 0.3, 0, 0.1);
  B.box('plastic_dark', 25.42, 0.012, 1.08, 0.18, 0.012, 0.12, 0.2, -0.1);
  B.cyl('steel_dark', 26.1, 0.03, 1.55, 0.025, 0.025, 0.26, 10, 0, 0.9, Math.PI / 2);
  B.cyl('steel', 26.0, 0.034, 1.67, 0.034, 0.034, 0.06, 10, 0, 0.9, Math.PI / 2);
  // ladder up the bulkhead to the cap, top section locked off
  for (let y = 0.3; y < 3.3; y += 0.3) B.box('steel', 29.69, y, 21.5, 0.034, 0.03, 0.45);
  for (const z of [21.28, 21.72]) B.box('steel', 29.69, 0, z, 0.04, H + 0.6, 0.04);
  B.box('steel_dark', 29.72, 0.6, 21.5, 0.02, 1.6, 0.5);
  g.rasterBox(29.6, 21.2, 29.85, 21.8, 2.0, { occ: false });
}
const r7 = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------ BMU
function buildBMU(floor, B, g) {
  const Y = floor.y;
  // track: two rails on sleepers, end stops
  for (const z of [2.4, 3.6]) { B.box('steel', 38.75, 0.06, z, 15.5, 0.08, 0.08); B.box('steel_dark', 38.75, 0, z, 15.5, 0.06, 0.18); }
  for (let x = 31.5; x < 46.5; x += 1.2) B.box('wall_conc', x, 0, 3.0, 0.25, 0.05, 1.6);
  for (const x of [31.0, 46.5]) { B.box('yellow_metal', x, 0, 3.0, 0.25, 0.35, 1.6); g.rasterBox(x - 0.15, 2.2, x + 0.15, 3.8, 0.35, { occ: false }); }
  // carriage and mast (static: it never travels in this story)
  B.box('bmu_white', BX, 0.18, BZ, 2.4, 0.7, 2.0);
  for (const [dx, dz] of [[-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]]) B.cyl('steel_dark', BX + dx, 0.17, BZ + dz, 0.16, 0.16, 0.12, 14, Math.PI / 2);
  B.box('bmu_white', BX, 0.88, BZ, 2.44, 0.04, 2.04);
  for (const z of [BZ - 1.0, BZ + 1.0]) B.box('yellow_metal', BX, 0.885, z, 2.46, 0.045, 0.06);
  B.box('bmu_white', BX, 0.9, BZ, 0.55, PIV_Y - 0.9 - 0.15, 0.55);
  B.cyl('steel_dark', BX, PIV_Y - 0.08, BZ, 0.42, 0.42, 0.16, 20);
  // hazard chevrons on the carriage ends
  const chev = new THREE.MeshStandardMaterial({ map: canvasTex(128, 32, (c, w, h) => { c.fillStyle = '#c9a227'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; for (let x = -32; x < w; x += 24) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 12, h); c.lineTo(x + 28, 0); c.lineTo(x + 16, 0); c.fill(); } }), roughness: 0.6 });
  for (const x of [BX - 1.205, BX + 1.205]) B.plane(chev, x, 0.42, BZ, 1.9, 0.18, x < BX ? -Math.PI / 2 : Math.PI / 2);
  sign(B, 'BMU-1', BX + 0.6, 0.65, BZ + 1.005, 0, 0.36, 0.11, { bg: null, fg: '#1a1a1a', font: 'bold 34px Arial' });
  sign(B, 'BMU-1', BX - 0.6, 0.65, BZ - 1.005, Math.PI, 0.36, 0.11, { bg: null, fg: '#1a1a1a', font: 'bold 34px Arial' });
  g.rasterBox(BX - 1.3, BZ - 1.1, BX + 1.3, BZ + 1.1, 2.4);
  // cradle where the platform is parked
  const cz = BZ + JIB;
  for (const dx of [-1.0, 1.0]) { B.box('steel_dark', BX + dx, 0, cz, 0.12, STOW_Y - 0.12, 0.9); B.box('steel_dark', BX + dx, 0, cz, 0.5, 0.06, 1.0); }
  B.box('steel_dark', BX, 0.06, cz, 2.2, 0.08, 0.1);
  g.rasterBox(BX - 1.3, cz - 0.5, BX + 1.3, cz + 0.5, 0.4);
  // stowed platform blocks walking until it's lifted away
  const platBlock = { collide(x, z, r) {
    if (ST.s > 1.2) return null;
    const cx = clamp(x, BX - 1.25, BX + 1.25), czz = clamp(z, cz - 0.45, cz + 0.45);
    const dx = x - cx, dz = z - czz, d = Math.hypot(dx, dz);
    if (d >= r) return null;
    if (d < 1e-6) return [0, r, r];
    return [dx / d * (r - d), dz / d * (r - d), r - d];
  }, blocksSeg() { return false; }, raycast() { return null; } };
  g.dyn.push(platBlock);

  // ---- control panel on the carriage's west end ----
  const px = BX - 1.2;
  B.box('painted_metal', px - 0.09, 0.85, BZ + 0.15, 0.16, 0.55, 0.62);
  B.box('steel_dark', px - 0.172, 0.88, BZ + 0.15, 0.005, 0.49, 0.56);
  const panelLamp = M('em_panel').clone(); panelLamp.emissiveIntensity = 0;
  B.cyl(panelLamp, px - 0.18, 1.3, BZ - 0.05, 0.022, 0.022, 0.02, 12, 0, 0, Math.PI / 2);
  sign(B, 'POWER', px - 0.177, 1.35, BZ - 0.05, FE, 0.09, 0.025, { bg: null, fg: '#ddd', font: 'bold 30px Arial' });
  // key switch
  // the key's colour round the switch, and its shape over it
  B.box(keyMat('bmukey'), px - 0.176, 1.04, BZ + 0.12, 0.003, 0.12, 0.12);
  B.plane(plateMat('bmukey', 0.1, 0.1), px - 0.178, 1.212, BZ + 0.12, 0.1, 0.1, FE);
  const ksw = new THREE.Group(); ksw.position.set(px - 0.18, 1.1, BZ + 0.12); ksw.rotation.z = Math.PI / 2;
  { const kb = new Builder(); kb.cyl('steel', 0, 0, 0, 0.03, 0.03, 0.02, 14); kb.box('black', 0, 0.011, 0, 0.006, 0.002, 0.022); kb.finish(ksw); }
  const keyMesh = new THREE.Group();
  { const kb = new Builder(); kb.box('brass', 0, 0.01, 0, 0.004, 0.035, 0.012); kb.box('brass', 0, 0.045, 0, 0.006, 0.03, 0.028); kb.box(keyMat('bmukey'), 0, 0.06, 0.02, 0.003, 0.05, 0.02, 0, 0.3); kb.finish(keyMesh); }
  keyMesh.visible = false; ksw.add(keyMesh);
  floor.group.add(ksw);
  ST.ksw = ksw;
  // beacon on the mast
  B.cyl('steel_dark', BX + 0.2, 2.4, BZ - 0.28, 0.05, 0.05, 0.06, 10);
  B.cyl('em_beacon', BX + 0.2, 2.5, BZ - 0.28, 0.05, 0.055, 0.14, 12);
  const beacon = floor.fixture({ x: BX + 0.2, y: 2.55, z: BZ - 0.45, color: 0xffa020, intensity: 5, dist: 11, flicker: 'blink', on: () => ST.on, mat: M('em_beacon'), matInt: 3 });

  // ---- slew assembly ----
  const piv = new THREE.Group(); piv.position.set(BX, PIV_Y, BZ);
  floor.group.add(piv);
  const jb = new Builder();
  // truss jib out to the hoist beam, counterweight behind
  jb.box('bmu_white', 0, 0.0, 1.0, 0.36, 0.38, 4.8);
  jb.box('steel_dark', 0, 0.38, 1.0, 0.38, 0.02, 4.82);
  for (let z = -1.2; z < 3.4; z += 0.5) jb.box('steel_dark', 0, 0.02, z, 0.37, 0.02, 0.02);
  jb.box('steel_dark', 0, -0.45, -1.115, 0.7, 0.55, 0.6);
  jb.box('bmu_white', 0, -0.16, JIB, 2.2, 0.16, 0.24);
  jb.box('steel_dark', 0, -0.28, JIB, 0.4, 0.14, 0.2);
  jb.finish(piv);
  // the platform (cradle)
  const plat = new THREE.Group(); plat.position.set(0, STOW_Y - PIV_Y, JIB);
  piv.add(plat);
  const pb = new Builder();
  pb.box('diamond', 0, -0.06, 0, 2.4, 0.06, 0.8);
  pb.box('steel_dark', 0, -0.16, 0, 2.38, 0.1, 0.7);
  for (const z of [-0.39, 0.39]) {
    pb.box('yellow_metal', 0, 0.0, z, 2.4, 0.15, 0.02);           // toe board
    pb.box('yellow_metal', 0, 1.06, z, 2.4, 0.045, 0.045);         // top rail
    pb.box('yellow_metal', 0, 0.55, z, 2.4, 0.035, 0.035);         // mid rail
    for (const x of [-0.6, 0, 0.6]) pb.box('yellow_metal', x, 0, z, 0.04, 1.06, 0.04);
  }
  for (const x of [-1.18, 1.18]) {
    // hoist units at each end, rope enters from above
    pb.box('bmu_white', x, 0, 0, 0.12, 1.3, 0.82);
    pb.box('steel_dark', x - Math.sign(x) * 0.14, 0.8, 0.0, 0.2, 0.5, 0.42);
    pb.box('yellow_metal', x, 1.3, 0, 0.1, 0.5, 0.06);
  }
  // building-side bump wheels
  for (const x of [-1.0, 1.0]) { pb.cyl('rubber', x, 0.54, -0.47, 0.07, 0.07, 0.06, 12, Math.PI / 2); pb.box('steel_dark', x, 0.52, -0.42, 0.04, 0.04, 0.1); }
  sign(pb, 'RATED 500 LB · 2 PERSONS', 0, 0.3, 0.405, 0, 0.6, 0.05, { bg: '#c9a227', fg: '#111', font: 'bold 22px Arial' });
  pb.finish(plat);
  // pendant: hangs off the building-side top rail, right hand
  const pend = new THREE.Group(); pend.position.set(0.42, 0.82, -0.37);
  // (UP over DOWN, each button with its word beside it, as hoist boxes have them)
  { const b = new Builder(); b.box('yellow_metal', 0, -0.02, 0, 0.17, 0.27, 0.06); b.cyl('cord', 0, 0.26, 0, 0.006, 0.006, 0.02, 6);
    for (const [k, w] of [[PEND_UP, 'UP'], [PEND_DOWN, 'DOWN']]) { b.cyl('plastic_dark', -0.05, k, 0.033, 0.021, 0.021, 0.014, 16, Math.PI / 2); plate(b, [w], 0.03, k, 0.0315, 0, 0.092, 0.046, { bg: '#141414', fg: '#f2ead8', cap: 0.022 }); }
    b.cyl('cord_red', 0, 0.255, 0.0, 0.022, 0.022, 0.02, 12); b.finish(pend); }
  plat.add(pend);
  // ropes
  const ropes = [];
  for (const x of [-1.0, 1.0]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true), M('rope'));
    m.castShadow = false; m.userData.moving = true; piv.add(m); ropes.push({ m, x });
  }
  ST.piv = piv; ST.plat = plat; ST.ropes = ropes; ST.pend = pend;
  const placeRopes = () => { // from the beam to the tops of its hoist arms, however it's hanging
    const q = plat.rotation.z, c = Math.cos(q), n = Math.sin(q);
    for (const r of ropes) { const bx = plat.position.x + r.x * c - 1.8 * n, by = plat.position.y + r.x * n + 1.8 * c, dx = r.x - bx, dy = -0.3 - by, len = dy > 0.05 ? Math.hypot(dx, dy) : 0.05; r.m.scale.y = len; r.m.position.set((r.x + bx) / 2, dy > 0.05 ? by + dy / 2 : by, JIB); r.m.rotation.z = dy > 0.05 ? -Math.atan2(dx, dy) : 0; }
  };
  // pose from how much of it is done, s (0..SLEW_T): lift, swing out through east, lower to deck height; and how it's swinging
  const pose = () => {
    const s = ST.s, y = s < UP_T ? lerp(STOW_Y, LIFT_Y, smooth(s / UP_T)) : s < UP_T + OUT_T ? LIFT_Y : lerp(LIFT_Y, DECK_Y, smooth((s - UP_T - OUT_T) / (SLEW_T - UP_T - OUT_T)));
    piv.rotation.y = angleAt(s);
    if (!ST.riding && !ST.landed) { const q = ST.q || 0, h = -0.2 - (y - PIV_Y); plat.position.set(h * Math.sin(q), y - PIV_Y + ST.bounce + h * (1 - Math.cos(q)), JIB); plat.rotation.z = q + ST.sway * 0.4; }
    placeRopes();
  };
  pose();
  ST.pose = pose;

  // ---- kept in a saved run ----
  keep('roof', {
    save: () => ({ on: ST.on, s: ST.s, deployed: ST.deployed, gate: ST.gateOpen, riding: ST.riding, py: ST.py, landed: ST.landed, off: ST.steppedOff }),
    busy: () => ST.gateBusy || ST.stepping,
    load(v) {
      Object.assign(ST, { on: v.on, s: v.s, deployed: v.deployed, gateOpen: v.gate, riding: v.riding, py: v.py, steppedOff: v.off, away: !!(v.riding && v.py <= AWAY) });
      if (v.on) { keyMesh.visible = true; ksw.rotation.x = -Math.PI / 2; panelLamp.emissiveIntensity = 2.2; }
      ST.gateMesh.rotation.y = v.gate ? -Math.PI + 0.06 : 0;
      pose();
      if (v.landed) { ST.landed = true; ST.py = BOTTOM; plat.position.y = ST.py - Y - PIV_Y; placeRopes(); if (G.world.ext) G.world.ext.box(BX - 1.25, -0.7, BX + 1.25, 0.2, 1.3); }
      piv.updateWorldMatrix(true, true); // (what you can use on it is placed by it, before it's first drawn)
    },
  });
  // ---- interactions on the panel ----
  let jig = 0;
  floor.interact({
    pos: new THREE.Vector3(px - 0.19, Y + 1.1, BZ + 0.12), radius: 0.09, reach: 1.7, looseAim: true, keyFor: () => 'bmukey', hlObj: [outlineOn(floor.group, [[px - 0.176, 1.04, BZ + 0.12, 0.012, 0.12, 0.12]]), ksw],
    enabled: () => !ST.on,
    use: () => {
      const at = { x: px - 0.2, y: Y + 1.1, z: BZ + 0.12 };
      if (!G.has('bmukey')) {
        G.audio.play('rattle', { pos: at, vol: 0.25 });
        jig = 0.35; G.setFlag('bmuTried'); met('platform'); tryLine('bmu', ['It needs a key.']);
        return;
      }
      ST.on = true;
      keyMesh.visible = true;
      G.take('bmukey'); // it stays in the switch
      G.audio.play('key', { pos: at, vol: 0.6 });
      tween(0.4, (k) => { ksw.rotation.x = -smooth(k) * Math.PI / 2; }, () => {
        G.audio.play('keyturn', { pos: at, vol: 0.9 });
        wait(0.35, () => {
          G.audio.play('contactor', { pos: { x: BX, y: Y + 1, z: BZ }, vol: 1.1 });
          panelLamp.emissiveIntensity = 2.2;
          // travel alarm: this is loud and it carries
          for (let i = 0; i < 4; i++) wait(0.5 + i * 0.95, () => { G.audio.play('alarmBeep', { pos: { x: BX, y: Y + 2.5, z: BZ }, vol: 1.6, rev: 1 }); G.noise(BX, Y + 1, BZ, 70, 'alarm'); });
          if (G.director && G.director.onEvent) G.director.onEvent('bmu', { x: BX, y: Y, z: BZ });
        });
      });
    },
  });
  floor.updaters.push((dt) => { if (jig > 0) { jig = Math.max(0, jig - dt); ksw.rotation.x = Math.sin(jig * 60) * 0.06 * jig; } });
  // lift it, swing it out over the edge, lower it to the gate: by hand (bmuctl.js)
  platformControls(floor, B, ST, { BX, BZ, px });
  floor.updaters.push((dt) => {
    // platform hangs on ropes: a little bounce after every stop, a slow sway in the wind
    ST.bounceV += (-ST.bounce * 60 - ST.bounceV * 5) * dt; ST.bounce += ST.bounceV * dt;
    if (!ST.riding && !ST.landed) pose();
    if (ST.s > 0.2 && !ST.landed) {
      const tw = G.t;
      const wind = (Math.sin(tw * 0.9) * 0.6 + Math.sin(tw * 2.3 + 1) * 0.25) * (ST.riding ? 1 : 0.5);
      ST.swayV += (-ST.sway * 4 - ST.swayV * 0.9 + wind * 0.05) * dt; ST.sway += ST.swayV * dt;
      ST.swayZV += (-ST.swayZ * 5 - ST.swayZV * 1.2 + Math.sin(tw * 1.3) * 0.02) * dt; ST.swayZ += ST.swayZV * dt;
      if (ST.riding) plat.rotation.z = ST.sway * 0.4; plat.rotation.x = ST.swayZ * 0.3;
    }
  });
  // board: step through the gate onto the platform
  floor.interact({
    pos: new THREE.Vector3(BX, Y + 0.7, -0.25), radius: 0.6, reach: 2.2, noOcclusion: true,
    enabled: () => ST.deployed && ST.gateOpen && !ST.riding && !ST.landed && !ST.slewing,
    verb: 'Get on', hlObj: plat, use: () => board(floor),
  });
  // pendant buttons
  const _w = new THREE.Vector3();
  const btn = (yy) => () => { pend.updateWorldMatrix(true, false); return _w.set(-0.03, yy, 0.031).applyMatrix4(pend.matrixWorld); };
  const knob = (yy) => { const m = standIn(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 20), pend); m.position.set(-0.05, yy, 0.033); m.rotation.x = Math.PI / 2; return m; }; // (the one button, not the box)
  let hoist = null;
  const hoistPos = () => { plat.updateWorldMatrix(true, false); return _w.set(0, 1.0, 0).applyMatrix4(plat.matrixWorld).clone(); };
  const top = () => (ST.away ? AWAY : ROOF_Y);
  const press = (dir) => ({
    hold: 9999, hoist: dir, verb: dir < 0 ? 'Down' : 'Up', radius: 0.06, reach: 1.6, looseAim: true, anyLevel: true, noOcclusion: true,
    progress: () => clamp((ROOF_Y - ST.py) / (ROOF_Y - BOTTOM), 0, 1),
    enabled: () => ST.riding && !ST.landed && !ST.stepping,
    onHoldStart: () => {
      const at = hoistPos();
      if (dir < 0 && ST.py <= BOTTOM + 0.001) return;
      if (dir > 0 && ST.py >= top() - 0.001) { G.audio.play('clack', { pos: at, vol: 0.4 }); return; }
      ST.dir = dir;
      G.audio.play('contactor', { pos: at, vol: 0.9 });
      if (!hoist) hoist = G.audio.loop('gondola', at, 0);
      hoist.set(0.9, 0.2);
    },
    onHold: () => {},
    onHoldCancel: () => {
      if (!ST.dir) return;
      ST.dir = 0;
      if (hoist) hoist.set(0, 0.08);
      G.audio.play('contactor', { pos: hoistPos(), vol: 0.8 });
      ST.bounceV += Math.abs(ST.vy) * 0.6 * (ST.vy < 0 ? -1 : 1);
    },
    use: () => {},
  });
  floor.interact({ ...press(-1), pos: btn(PEND_DOWN), hlObj: knob(PEND_DOWN) });
  floor.interact({ ...press(1), pos: btn(PEND_UP), hlObj: knob(PEND_UP) });
  // back onto the roof, if you lose your nerve at the top
  floor.interact({
    pos: new THREE.Vector3(BX, Y + 0.9, 0.55), radius: 0.5, reach: 1.6, anyLevel: true, noOcclusion: true,
    enabled: () => ST.riding && ST.py > ROOF_Y - 0.02 && !ST.dir && !ST.stepping,
    verb: 'Step back', hlObj: ST.gateMesh, use: () => unboard(floor),
  });
  // step off at the bottom: over the street-side rail
  floor.interact({
    pos: () => { plat.updateWorldMatrix(true, false); return _w.set(0, 0.95, 0.42).applyMatrix4(plat.matrixWorld); },
    radius: 0.55, reach: 1.6, anyLevel: true, noOcclusion: true,
    enabled: () => ST.riding && ST.landed && !ST.stepping,
    verb: 'Get off', hlObj: outlineOn(plat, [[0, 0, 0.39, 2.4, 1.105, 0.05]]), use: () => stepOff(floor), // (the rail you go over)
  });

  // ---- the gondola zone: the player stands on the platform while it moves ----
  const gz = {
    kind: 'gondola',
    get level() { return Math.round((ST.py - 1) / 4); },
    collide: (x, z) => [clamp(x, gz.px - 0.62, gz.px + 0.62), clamp(z, gz.pz - 0.06, gz.pz + 0.06)],
    ground: () => ST.py + ST.bounce,
    snap: true, noRun: true, speedMul: 0.55,
    surface: () => 'metal', reverb: 'outside', wet: 0.2, noiseMul: 0.6,
    px: BX, pz: -0.25,
    pre: (dt) => {
      // drive
      const want = ST.dir < 0 ? -DOWN : ST.dir > 0 ? UP : 0;
      ST.vy = damp(ST.vy, want, want ? 3.2 : 14, dt);
      const before = ST.py;
      ST.py = clamp(ST.py + ST.vy * dt, BOTTOM, top());
      if (!ST.away && ST.py <= AWAY) { ST.away = true; if (G.director) G.director.onEvent('away'); }
      if (ST.py <= BOTTOM && before > BOTTOM) land(floor);
      if (ST.py >= top() && before < top()) { ST.dir = 0; ST.vy = 0; if (hoist) hoist.set(0, 0.05); G.audio.play('contactor', { pos: hoistPos(), vol: 0.9 }); G.audio.play('clack', { pos: hoistPos(), vol: 0.6, delay: 0.1 }); }
      if (hoist) hoist.move(hoistPos());
      // carry the player with the platform's sway
      const ox = gz.px, oz = gz.pz;
      gz.px = BX - Math.sin(ST.sway) * 0.6; gz.pz = -0.25 + ST.swayZ * 0.3;
      G.player.pos.x += gz.px - ox; G.player.pos.z += gz.pz - oz;
      plat.position.y = ST.py - Y - PIV_Y + ST.bounce;
      plat.position.x = BX - gz.px; // piv is turned by π: world x = BX - local x
      plat.position.z = JIB - (gz.pz + 0.25);
      placeRopes();
      if (G.monster && G.monster.finaleUpdate) G.monster.finaleUpdate(dt, ST.py, ST.away);
    },
  };
  ST.gz = gz;
  // caught there, or the run begun again: it's back up at the roof's edge for next time. Once down, you're out
  ST.back = () => {
    if (hoist) hoist.set(0, 0.05);
    ST.stepping = false; ST.dir = 0; ST.vy = 0;
    if (ST.landed) { ST.riding = false; ST.steppedOff = true; return; }
    if (!ST.riding) return;
    ST.riding = false; ST.away = false; ST.py = ROOF_Y; plat.position.x = 0; plat.position.z = JIB; pose();
  };
  // after stepping off: walk away and it's over
  floor.updaters.push((dt) => {
    if (!ST.steppedOff || ST.ended) return;
    ST.endT += dt;
    const p = G.player;
    if (p.pos.z < -9 || ST.endT > 45) { ST.ended = true; if (G.game && G.game.ending) G.game.ending(); }
  });
}

function board(floor) {
  const p = G.player, e = p.eyePos(new THREE.Vector3());
  const Y = floor.y;
  ST.stepping = true;
  camPath({
    dur: 2.6,
    keys: [
      { t: 0, x: e.x, y: e.y, z: e.z, yaw: p.yaw, pitch: p.pitch },
      { t: 0.3, x: BX, y: Y + 1.62, z: 1.15, yaw: 0, pitch: -0.45 },
      { t: 0.62, x: BX, y: Y + 1.86, z: 0.45, yaw: 0.15, pitch: -0.7, roll: 0.03 },
      { t: 1, x: BX, y: Y + 1.6, z: -0.25, yaw: Math.PI, pitch: -0.05 },
    ],
    events: [
      { t: 0.32, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'roof', v: 0.8, pos: { x: BX, y: Y, z: 1.1 } }) },
      { t: 0.55, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'metal', v: 0.7, pos: { x: BX, y: Y + 0.15, z: 0.5 } }) },
      { t: 0.78, fn: () => { G.audio.play('step', { shoe: 'sneaker', surface: 'metal', v: 1.1, pos: { x: BX, y: Y, z: -0.25 } }); G.audio.play('creak', { pos: { x: BX, y: Y + 1, z: -0.25 }, vol: 0.6, dur: 0.9 }); ST.bounceV -= 0.6; ST.swayV += 0.05; } },
    ],
    end: { x: BX, y: Y + DECK_Y, z: -0.25, yaw: Math.PI, pitch: -0.05, special: ST.gz },
    onDone: () => { ST.riding = true; ST.stepping = false; ST.q = ST.qv = 0; ST.py = Y + DECK_Y; },
  });
}

function unboard(floor) {
  const p = G.player, e = p.eyePos(new THREE.Vector3());
  const Y = floor.y;
  ST.stepping = true;
  camPath({
    dur: 2.2,
    keys: [
      { t: 0, x: e.x, y: e.y, z: e.z, yaw: p.yaw, pitch: p.pitch },
      { t: 0.45, x: BX, y: Y + 1.86, z: 0.45, yaw: Math.PI, pitch: -0.6 },
      { t: 1, x: BX, y: Y + 1.62, z: 1.3, yaw: Math.PI, pitch: -0.1 },
    ],
    events: [{ t: 0.4, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'metal', v: 0.7, pos: { x: BX, y: Y + 0.1, z: 0.5 } }) }, { t: 0.85, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'roof', v: 0.8, pos: { x: BX, y: Y, z: 1.2 } }) }],
    end: { x: BX, y: Y, z: 1.3, yaw: Math.PI, pitch: -0.1, special: null },
    onDone: () => { ST.riding = false; ST.stepping = false; },
  });
}

function land(floor) {
  ST.landed = true; ST.dir = 0; ST.vy = 0;
  const at = { x: BX, y: 0.3, z: -0.25 };
  G.audio.play('bang', { pos: at, vol: 0.7 });
  G.audio.play('contactor', { pos: at, vol: 0.9, delay: 0.05 });
  G.audio.play('creak', { pos: at, vol: 0.5, delay: 0.2, dur: 1.2 });
  ST.bounceV -= 0.4;
  if (G.player) G.player.fear = Math.max(G.player.fear, 0.3);
  const ext = G.world.ext;
  if (ext) ext.box(BX - 1.25, -0.7, BX + 1.25, 0.2, 1.3);
  if (G.monster && G.monster.finaleLand) { G.monster.finaleUpdate(0, ST.py, true, true); G.monster.finaleLand(); }
}

function stepOff(floor) {
  const p = G.player, e = p.eyePos(new THREE.Vector3());
  ST.stepping = true;
  camPath({
    dur: 2.4,
    keys: [
      { t: 0, x: e.x, y: e.y, z: e.z, yaw: p.yaw, pitch: p.pitch },
      { t: 0.35, x: e.x, y: BOTTOM + 1.62, z: -0.3, yaw: 0, pitch: -0.4 },
      { t: 0.65, x: BX, y: BOTTOM + 1.95, z: -0.9, yaw: 0, pitch: -0.6, roll: -0.03 },
      { t: 1, x: BX, y: 1.62, z: -1.9, yaw: 0, pitch: -0.05 },
    ],
    events: [
      { t: 0.5, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'metal', v: 0.9, pos: { x: BX, y: 0.5, z: -0.6 } }) },
      { t: 0.92, fn: () => G.audio.play('step', { shoe: 'sneaker', surface: 'wet', v: 1.0, pos: { x: BX, y: 0, z: -1.8 } }) },
    ],
    end: { x: BX, y: 0, z: -1.9, yaw: 0, pitch: -0.05, special: null },
    onDone: () => { ST.riding = false; ST.stepping = false; ST.steppedOff = true; if (G.monster && G.monster.finaleOff) G.monster.finaleOff(); },
  });
}

export const roofState = ST;
