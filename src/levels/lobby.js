// Ground floor: atrium, security office, mail room, café, service hall, loading.
import { recliner } from '../world/soft.js';
import { outlineOn } from '../game/outline.js';
import { BASEMENT, EXEC, floorName as numberOf } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from '../game/keycolors.js';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { noPower, shuttered } from '../game/met.js';
import { note, pickup, sign, tween, wait } from '../game/things.js';
import { coreDressing, emergency, powerTroffers, exitFixture, screen } from './common.js';
import { pushBox } from '../world/stair.js';
import { mulberry32 } from '../util.js';
import { boxHide, cupboardHide, wardrobeHide } from './hideouts.js';
for (const [n, c] of [['black', 0x2b2c2d], ['grey', 0x7d8080], ['white', 0xd8d8d0]]) defineMat('keytag_' + n, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
import { Door } from '../game/doors.js';
import { recallSwitch } from './recall.js';
import { drawWing, dressWing, valuesBoard, WING, WING_DOORS, WING_REGIONS, WING_LIGHTS, BACK_DOOR } from './lobbywing.js';

export function slatTex(grille) {
  return canvasTex(128, 256, (c, w, h) => {
    if (grille) {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#8a8d90';
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 3, h);
      for (let y = 0; y < h; y += 24) c.fillRect(0, y, w, 4);
    } else {
      c.fillStyle = '#6c6f71'; c.fillRect(0, 0, w, h);
      // roller shutter slats, about 7.5 cm each (24 px of a 0.8 m tile): a rounded steel profile, a dark joint
      // where one slat hooks into the next, and a row of small vents along each
      for (let y = 0; y < h; y += 24) {
        const gr = c.createLinearGradient(0, y, 0, y + 24);
        gr.addColorStop(0, '#4a4d4f'); gr.addColorStop(0.18, '#7d8183'); gr.addColorStop(0.55, '#6e7274'); gr.addColorStop(0.86, '#55585a'); gr.addColorStop(1, '#2c2e2f');
        c.fillStyle = gr; c.fillRect(0, y, w, 24);
        c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(0, y + 22, w, 2);
        c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, y + 4, w, 1);
        c.fillStyle = 'rgba(0,0,0,.45)'; for (let x = 6; x < w; x += 16) c.fillRect(x, y + 11, 7, 2);
      }
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(60,40,20,${Math.random() * 0.15})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 10 + Math.random() * 40); }
    }
  }, { wrap: true });
}

// a mail cart: a steel frame on four wheels, a push bar at one end, a canvas bag hung in it, and a wire tray over that for what goes out first
defineMat('cart_bag', () => new THREE.MeshStandardMaterial({ color: 0x5b5a4c, roughness: 0.95 }));
function mailCart(B, g, x, z, mail) {
  const W = 0.6, L = 1.0, T = 0.86; B.push(x, 0, z, 0); P.wallReg(B, 'mail cart', W, L, 1.0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    B.cyl('steel', a * (W / 2 - 0.02), 0.14 + (T - 0.14) / 2, b * (L / 2 - 0.02), 0.013, 0.013, T - 0.14, 8); B.cyl('rubber', a * (W / 2 - 0.02), 0.055, b * (L / 2 - 0.02), 0.055, 0.055, 0.03, 16, 0, 0, Math.PI / 2); B.box('steel_dark', a * (W / 2 - 0.02), 0.06, b * (L / 2 - 0.02), 0.045, 0.09, 0.03);
  }
  for (const y of [0.16, T]) { for (const a of [-1, 1]) B.pipe('steel', [a * (W / 2 - 0.02), y, -L / 2 + 0.02], [a * (W / 2 - 0.02), y, L / 2 - 0.02], 0.013, 8); for (const b of [-1, 1]) B.pipe('steel', [-W / 2 + 0.02, y, b * (L / 2 - 0.02)], [W / 2 - 0.02, y, b * (L / 2 - 0.02)], 0.013, 8); }
  for (const a of [-1, 1]) B.pipe('steel', [a * (W / 2 - 0.02), T, L / 2 - 0.02], [a * (W / 2 - 0.02), 1.02, L / 2 + 0.06], 0.012, 8); B.pipe('steel', [-W / 2 + 0.02, 1.02, L / 2 + 0.06], [W / 2 - 0.02, 1.02, L / 2 + 0.06], 0.014, 8);
  // the bag, open at the top, its hem over the frame's top rail
  const w = W - 0.09, l = L - 0.09, y0 = 0.2, h = T - y0 - 0.005; B.box('cart_bag', 0, y0, 0, w - 0.05, 0.012, l - 0.05);
  for (const a of [-1, 1]) { B.box('cart_bag', a * w / 2, y0, 0, 0.012, h, l, 0, 0, -a * 0.035); B.box('cart_bag', 0, y0, a * l / 2, w, h, 0.012, 0, a * 0.035); B.box('cart_bag', a * (W / 2 - 0.02), T - 0.05, 0, 0.036, 0.068, l); B.box('cart_bag', 0, T - 0.05, a * (L / 2 - 0.02), w, 0.068, 0.036); }
  if (mail) { const r = mulberry32(77); for (let i = 0; i < 16; i++) B.box(i % 5 ? 'paper' : 'cardboard', (r() - 0.5) * 0.08, 0.215 + i * 0.013, (r() - 0.5) * 0.46, 0.2 + r() * 0.06, 0.012, 0.27, (r() - 0.5) * 0.7); }
  B.pop(); g.rasterBox(x - W / 2, z - L / 2, x + W / 2, z + L / 2 + 0.08, 0.95, { occ: false });
}

export const lobby = {
  level: 0, name: 'Lobby', H: 3.9, reverb: 'hall', wet: 0.4,
  map: { w: 48, h: 43 }, foot: [[0.4, 0.4, 47.6, 35.6], [WING.x0, WING.z0, WING.x1, WING.z1]], // the back wing runs on past the tower (lobbywing.js)
  walls: ['wall_lobby', 'wall_stone', 'wall_office', 'wall_rest', 'wall_base', 'wall_core'],
  floors: ['fl_stone', 'fl_vinyl', 'fl_conc', 'fl_tile', 'fl_carpet'],
  surf: ['stone', 'tile', 'conc', 'tile', 'carpet'],
  ceils: ['ce_lobby', 'ce_tile', 'ce_conc'],
  base: { wall_core: 'base_stone' }, // the halls round the core have the lobby's stone floor
  regions: [
    [0, 0, 47, 12, { wall: 1 }],
    [1, 13, 9, 26, { wall: 2, floor: 1, ceil: 1 }],
    [11, 12, 17, 28, { wall: 5 }],
    [11, 24, 39, 27, { wall: 5 }],
    ...WING_REGIONS,
    [31, 29, 46, 34, { wall: 4, floor: 2, ceil: 2 }],
    [23, 18, 28, 22, { wall: 3, floor: 3, ceil: 1 }],
    [30, 14, 46, 22, { wall: 0, floor: 3 }], [29, 13, 47, 13, { wall: 1 }], // (the stone ends at the counter)
    [41, 24, 46, 27, { wall: 2, floor: 4, ceil: 1 }],
  ],
  glassMat: (cx, cz) => (cz === 0 ? 'glass' : null),
  draw(m) {
    m.rect(0, 0, 47, 35, 'W');
    for (const x of [0, 47]) for (const z of [0, 6, 12, 18, 24, 30, 35]) m.set(x, z, '#');
    drawWing(m);
    for (let x = 1; x < 47; x++) m.set(x, 0, x % 6 === 0 ? '#' : 'G');
    m.hline(30, 47, 35, '#');
    m.vline(0, 28, 35, '#'); m.vline(47, 23, 35, '#');
    m.core(0);
    m.set(29, 12, '#');
    // security office + mail room
    m.rect(0, 12, 10, 20);
    for (let x = 2; x <= 6; x++) m.set(x, 12, 'G');
    m.set(8, 12, 'a');
    m.rect(0, 20, 10, 27);
    m.set(5, 20, 'b'); m.set(7, 27, 'c');
    // back wall, service hall doors
    m.hline(10, 47, 28);
    m.set(14, 28, 'd'); m.set(24, 28, 'i');
    m.stairB(); // its door opens onto the hall's west end, outside the mail room's back door
    // café south wall + staff door
    m.hline(29, 47, 23);
    m.set(31, 23, 'l'); // off to the side, behind the reception desk's west end
    // wellness room
    m.rect(40, 23, 47, 28);
    m.set(40, 25, 'j'); // (its own door and no other: the way through it to loading is gone, loading has one from the hallway)
    // loading
    m.vline(30, 28, 35);
    m.set(30, 31, 'n'); m.set(35, 28, 'y');
    // side entrance
    m.set(47, 8, 'h');
  },
  doors: {
    a: { lock: { type: 'thumb', side: 1 }, name: 'security' },
    b: {}, c: {}, d: { lite: true }, i: { lite: true }, // the doors out to the service hall have a window, as such doors do
    l: { lock: { type: 'oneway', side: 1 } },
    j: {},
    n: { kind: 'steel', lite: true },
    h: { kind: 'steel', name: 'side', monsterOk: false, blank: 1 }, // a fire exit: nothing to take hold of on the outside
    y: { kind: 'steel', lite: true }, ...WING_DOORS,
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(7);
    coreDressing(floor, B, g, { seed: 1 });
    // ---------------- atrium ----------------
    // company wall above the elevator lobby
    const logo = canvasTex(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#b8ae98'; c.font = '300 92px Helvetica Neue, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HAVERLY  MUTUAL', w / 2, h / 2); });
    B.plane(new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.3, metalness: 0.8 }), 23.5, 3.25, 13.37, 7, 0.88, Math.PI);
    // the gates: on the east side of the elevator lobby, lanes running east-west, so from the side door you
    // walk straight through toward the lifts. Four cabinets make three lanes, wall to wall, across the 3.8 m
    // between the front glass (z 8.5) and the core wall (z 12.3). Built in the turnstiles' own frame (x across
    // the lane, z along the walk) and turned a quarter turn into place
    const GATE_X = 29.4, TZ = 8.5, ROT = -Math.PI / 2;
    const toW = (lx, lz) => [GATE_X + TZ - lz, lx];
    const wbox = (mat, lx, y, lz, w, h, d, rz = 0) => { const [x, z] = toW(lx, lz); B.box(mat, x, y, z, w, h, d, ROT, 0, rz); };
    const cabs = [8.62, 9.82, 11.02, 12.22];
    for (const cx of cabs) {
      // free-standing stainless cabinets, 1 m high, 0.28 wide, 1.2 long, one each side of every lane
      wbox('steel', cx, 0, TZ, 0.28, 1.0, 1.2); wbox('plastic_dark', cx, 1.0, TZ, 0.3, 0.02, 1.22);
      wbox('led_red', cx, 1.02, TZ - 0.45, 0.04, 0.005, 0.02);
      // the rotor's mounting face, cut at 45 degrees across the lane-side top corner
      if (cx !== cabs[cabs.length - 1]) wbox('steel_dark', cx + 0.128, 0.84, TZ, 0.02, 0.2, 0.26, -Math.PI / 4);
      g.rasterBox(GATE_X - 0.6, cx - 0.15, GATE_X + 0.6, cx + 0.15, 1.0, { occ: false });
    }
    // a tripod rotor on each cabinet, turning into the lane to its north
    floor.turnstiles = buildTurnstiles(floor, g, cabs.slice(0, -1), { line: GATE_X });
    const glassRun = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0);
      B.box('glass_int', (x0 + x1) / 2, 0.02, (z0 + z1) / 2, Math.max(w, 0.02), 1.0, Math.max(d, 0.02));
      B.box('steel', (x0 + x1) / 2, 1.0, (z0 + z1) / 2, Math.max(w, 0.04), 0.03, Math.max(d, 0.04));
      g.rasterBox(Math.min(x0, x1) - 0.06, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, Math.max(z0, z1) + 0.06, 1.0, { occ: false });
    };
    // where the gates used to be: one run of glass along the whole front of the elevator lobby, into the
    // first cabinet, and down the west side as before
    glassRun(10.6, 8.5, 28.8, 8.5);
    glassRun(10.6, 8.5, 10.6, 12.3);
    // ---- the front hall is the same either side of the doors: a mat to walk in over, a planter under the glass and a bench before it in
    // the next bay, and a place to sit in each corner, against the windows, so the middle stays open to walk through
    B.box('mat_rubber', 24, 0.001, 2.1, 4.2, 0.012, 2.4); for (const s of [-1, 1]) { B.box('steel', 24, 0.001, 2.1 + s * 1.215, 4.26, 0.014, 0.03); B.box('steel', 24 + s * 2.115, 0.001, 2.1, 0.03, 0.014, 2.46); }
    for (const [x, seed, plants] of [[15, 146, 'w.swsws'], [33, 148, 'sw.wssw']]) {
      P.planterBox(B, g, x, 0.98, 0, { w: 4.4, d: 0.6, seed, plants });
      for (const s of [-1, 1]) P.slatBench(B, g, x + s * 1.1, 1.58, 0, { w: 1.8 });
      P.fallenLeaves(B, x - 1.6, 2.1, { n: 7, seed: seed - 114, w: 1.0, d: 0.5 });
    }
    // west: two couches facing each other and one across the end, its back to the window, round a low table
    const lowTable = (x, z, w, d) => { B.box('desk_dark', x, 0.34, z, w, 0.05, d); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('steel_dark', x + a * (w / 2 - 0.06), 0, z + b * (d / 2 - 0.06), 0.035, 0.34, 0.035); g.rasterBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.4, { occ: false }); };
    B.box('fl_carpet_exec', 3.5, 0.002, 5.6, 5.0, 0.004, 5.2);
    P.couch(B, g, 1.5, 5.6, -R90, { w: 2.2 }); P.couch(B, g, 3.9, 3.7, R180, { w: 2.2 }); P.couch(B, g, 3.9, 7.5, R0, { w: 2.2 }); lowTable(3.9, 5.6, 1.5, 0.75);
    P.lobbyPot(B, g, 1.25, 1.35, { r0: 0.28, h: 0.62, seed: 54, kind: 's' }); P.lobbyPot(B, g, 1.95, 1.2, { r0: 0.22, h: 0.4, seed: 55, kind: 'w' });
    P.fallenLeaves(B, 2.0, 2.0, { n: 5, seed: 31, w: 0.7, d: 0.6 });
    // east: a couch under each window, meeting at the corner
    B.box('fl_carpet_exec', 43.9, 0.002, 3.5, 4.4, 0.004, 4.4);
    P.couch(B, g, 43.0, 1.35, R180, { w: 2.2 }); P.couch(B, g, 46.5, 4.0, R90, { w: 2.2 }); lowTable(43.9, 3.6, 0.9, 0.9);
    P.lobbyPot(B, g, 46.4, 1.35, { r0: 0.28, h: 0.62, seed: 51, kind: 's' }); P.lobbyPot(B, g, 45.65, 1.2, { r0: 0.23, h: 0.42, seed: 52, kind: 'w' });
    P.fallenLeaves(B, 45.6, 2.0, { n: 6, seed: 34, w: 0.7, d: 0.6 });
    // the elevator hall: a long planter along the glass at its west end, benches in front, facing the lifts
    P.planterBox(B, g, 11.0, 10.4, R90, { w: 3.2, d: 0.6, seed: 145, plants: 'sws.ws' });
    P.slatBench(B, g, 11.6, 9.5, R90, { w: 1.4 }); P.slatBench(B, g, 11.6, 11.25, R90, { w: 1.4 });
    P.fallenLeaves(B, 12.1, 10.3, { n: 7, seed: 31, w: 0.5, d: 1.8 });
    // directory board on the core
    B.box('desk_dark', 20.2, 1.1, 13.38, 1.2, 1.2, 0.04);
    note(floor, 'g_directory', 20.2, 1.7, 13.33, { flat: false, ry: Math.PI, w: 1.0, h: 1.0, kind: 'typed' });
    // all-staff memo pinned on the board next to it
    B.box('cardboard', 26.4, 1.0, 13.39, 0.9, 0.8, 0.02);
    note(floor, 'g_memo', 26.3, 1.45, 13.34, { flat: false, ry: Math.PI + 0.03 });
    // index poster, by the staff's own way through to the back
    P.poster(B, 'smile', 26.3, 1.6, 28.398, 0.7, 1.0, Math.PI);
    // front doors: chained (static glass doors in the curtain wall)
    for (const x of [22, 23, 24, 25]) {
      B.box('frame', x + 0.5, 0, 0.5, 1.0, 0.1, 0.14); B.box('frame', x + 0.03, 0, 0.5, 0.06, 2.4, 0.14);
      B.box('frame', x + 0.5, 2.35, 0.5, 1.0, 0.08, 0.14);
      B.box('steel', x + (x % 2 ? 0.12 : 0.88), 0.85, 0.62, 0.03, 0.6, 0.03);
      for (const yy of [0.95, 1.35]) B.box('steel', x + (x % 2 ? 0.12 : 0.88), yy, 0.592, 0.02, 0.03, 0.05); // standoffs to the stile
    }
    B.box('frame', 26.03, 0, 0.5, 0.06, 2.4, 0.14);
    for (const xc of [23, 25]) {
      // chain through both pull handles, sagging, links alternating flat and edge-on, padlock at the low point
      for (let k = 0; k < 9; k++) { B.push(xc - 0.12 + k * 0.03, 1.0 - Math.sin(Math.PI * k / 8) * 0.05, 0.62, 0, (k % 2) * Math.PI / 2, 0); B.box('steel_dark', 0, -0.006, 0, 0.04, 0.012, 0.02); B.pop(); }
      B.box('yellow_metal', xc, 0.874, 0.62, 0.06, 0.07, 0.025);
      // (the pair of doors, chain and all. Once the grille's down in front of them, still them: you see them through it)
      floor.interact({ hlObj: outlineOn(floor.group, [[xc, 0, 0.55, 2.0, 2.43, 0.24]]), hlBias: 0.6, pos: new THREE.Vector3(xc, 1.0, 0.65), radius: 0.4, reach: 1.8, use() { G.audio.play('chain', { pos: { x: xc, y: 1, z: 0.6 } }); G.audio.play('rattle', { pos: { x: xc, y: 1, z: 0.6 }, vol: 0.4 }); if (G.flag('sealed')) shuttered(); else if (G.game && G.game.frontLine) G.game.frontLine(); } });
    }
    // ---------------- security office (x1..9, z13..19) ----------------
    // (drawers either side of a knee hole, a panel along the back of it)
    for (const [a, b] of [[2.0, 5.05], [6.15, 7.0]]) B.box('desk', (a + b) / 2, 0, 13.55, b - a, 0.9, 0.6);
    B.box('desk', 5.6, 0, 13.27, 1.12, 0.9, 0.03); B.box('desk', 5.6, 0.78, 13.55, 1.12, 0.12, 0.6); B.box('laminate', 4.5, 0.9, 13.5, 5.1, 0.04, 0.7);
    g.rasterBox(2.0, 13.2, 7.0, 13.9, 0.94);
    P.knee(g, { id: 'l-security', x: 5.6, z: 13.55, rot: R180, w: 1.9, d: 0.68, x0: -0.55, x1: 0.55, top: 0.78, back: 0.265, box: [[0, 0.88, 0, 1.9, 0.06, 0.7], [0.75, 0, 0, 0.4, 0.9, 0.6], [-0.75, 0, 0, 0.4, 0.9, 0.6], [0, 0.78, 0, 1.1, 0.12, 0.6], [0, 0, 0.28, 1.1, 0.9, 0.03]] });
    const monitors = [];
    for (let i = 0; i < 4; i++) {
      const x = 2.8 + i * 1.1;
      B.box('plastic_dark', x, 0.94, 13.75, 0.6, 0.42, 0.08);
      monitors.push(screen(B, 0.55, 0.36, x, 1.15, 13.797, 0, null));
    }
    floor.cctv = monitors;
    P.chair(B, g, 4.2, 14.45, 0.35);
    note(floor, 'g_guard', 5.6, 0.94, 13.65, { ry: 0.2 });
    B.box('plastic_dark', 6.6, 0.94, 13.6, 0.08, 0.25, 0.05); // radio
    B.cyl('plastic_beige', 3.2, 0.99, 13.5, 0.04, 0.035, 0.1, 10);
    // lockdown panel + headcount display on the east wall
    B.box('plastic_gray', 10.36, 1.1, 15.4, 0.08, 0.7, 1.0);
    const panel = screen(B, 0.9, 0.55, 10.31, 1.48, 15.4, -Math.PI / 2, null);
    floor.lockPanel = panel;
    floor.interact({
      hlObj: outlineOn(floor.group, [[10.36, 1.1, 15.4, 0.1, 0.7, 1.0]]), pos: new THREE.Vector3(10.3, 1.45, 15.4), radius: 0.4, reach: 1.8,
      use() {
        G.audio.play(G.flag('power') ? 'beep' : 'clack', { pos: { x: 10.3, y: 1.4, z: 15.4 }, vol: 0.5 });
        if (G.flag('power')) floor.drawLock(true); else noPower();
      },
    });
    B.box('plastic_dark', 10.375, 2.04, 15.4, 0.05, 0.22, 0.54);
    const head = screen(B, 0.5, 0.2, 10.342, 2.15, 15.4, -Math.PI / 2, null);
    floor.headcount = head;
    // key cabinet with its door hanging open (it used to be turned the wrong way, 19 degrees from shut, so the
    // cabinet read as a blank grey box). A header across the top carries the KEYS plate, where it reads with
    // the door open, and the keypad with its status light, lit green while the cabinet stands open
    {
      // a steel key cabinet: a shallow box with rolled front edges, a printed hook board inside, five rows of
      // six hooks, keys on most of them (brass and nickel, round and square bows) with coloured tags, a few
      // empty hooks, and the door with its cam lock and a key register taped inside
      const kr = mulberry32(77), X0 = 10.30, XB = 10.384, Y0 = 1.2, Y1 = 1.9, Z0 = 17.325, Z1 = 17.875;
      const ROWS = [1.80, 1.68, 1.56, 1.44, 1.32], COLS = [0, 1, 2, 3, 4, 5].map((c) => 17.39 + c * 0.088);
      const GEN = [4, 3]; // the Generator room key's hook (row, column)
      B.box('door_steel', 10.392, Y0, 17.6, 0.016, Y1 - Y0, Z1 - Z0); // back
      for (const y of [Y0, Y1 - 0.014]) B.box('door_steel', 10.35, y, 17.6, 0.1, 0.014, Z1 - Z0);
      for (const z of [Z0 + 0.007, Z1 - 0.007]) B.box('door_steel', 10.35, Y0, z, 0.1, Y1 - Y0, 0.014);
      for (const z of [Z0 + 0.007, Z1 - 0.007]) B.cyl('door_steel', X0 + 0.002, (Y0 + Y1) / 2, z, 0.008, 0.008, Y1 - Y0, 8);
      for (const y of [Y0 + 0.007, Y1 - 0.007]) B.cyl('door_steel', X0 + 0.002, y, 17.6, 0.008, 0.008, Z1 - Z0, 8, Math.PI / 2);
      // the hook board, numbered above each hook
      const board = canvasTex(256, 328, (c, w, h) => {
        c.fillStyle = '#6f726e'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e4e2da'; c.font = 'bold 13px Arial'; c.textAlign = 'center';
        ROWS.forEach((y, ri) => COLS.forEach((z, ci) => {
          const u = (z - 17.35) / 0.5 * w, v = (1.87 - y) / 0.64 * h;
          c.fillText(String(ri * 6 + ci + 1), u, v - 7);
          c.fillStyle = '#4a4c49'; c.fillRect(u - 4, v - 2, 8, 3); c.fillStyle = '#e4e2da';
        }));
      });
      B.plane(new THREE.MeshStandardMaterial({ map: board, roughness: 0.85 }), XB - 0.0035, 1.55, 17.6, 0.5, 0.64, -Math.PI / 2); // clear of the back's largest inflation
      // (plain tags: colours are kept for the keys that open something, keycolors.js)
      const TAGS = ['keytag_black', 'keytag_white', 'keytag_grey', 'keytag_white', 'keytag_black', 'keytag_grey'];
      ROWS.forEach((hy, ri) => COLS.forEach((z, ci) => {
        B.box('steel', 10.36, hy, z, 0.045, 0.006, 0.006); // the hook, out from the board
        B.box('steel', 10.339, hy, z, 0.004, 0.016, 0.006); // its upturned tip
        if (ri === GEN[0] && ci === GEN[1]) return; // the Generator room key hangs here (a pickup, below)
        if (kr() < 0.3) return; // an empty hook
        const brass = kr() < 0.55, km = brass ? 'yellow_metal' : 'steel', x = 10.345;
        B.cyl('steel', x, hy - 0.002, z, 0.012, 0.012, 0.002, 10, 0, 0, Math.PI / 2); // split ring over the hook
        if (kr() < 0.5) B.cyl(km, x, hy - 0.022, z, 0.009, 0.009, 0.003, 8, 0, 0, Math.PI / 2); // round bow
        else B.box(km, x, hy - 0.031, z, 0.003, 0.017, 0.016); // square bow
        const len = 0.024 + kr() * 0.014;
        B.box(km, x, hy - 0.03 - len, z, 0.002, len + 0.001, 0.006); // blade
        for (let k = 0; k < 3; k++) B.box(km, x, hy - 0.034 - k * len / 3 - kr() * 0.004, z + 0.0035, 0.002, 0.003, 0.002 + kr() * 0.002); // cuts
        B.box(TAGS[(ri + ci * 2) % TAGS.length], x - 0.002, hy - 0.055, z + 0.013, 0.003, 0.04, 0.018); // tag
      }));
      // the door: rolled edges all round, a cam lock on its face, the key register taped inside
      B.push(10.29, Y0, 17.32, 1.9);
      B.box('door_steel', 0.27, 0, 0, 0.55, 0.7, 0.02);
      for (const y of [0.007, 0.693]) B.cyl('door_steel', 0.275, y, 0, 0.011, 0.011, 0.55, 8, 0, 0, Math.PI / 2);
      for (const x of [0.007, 0.543]) B.cyl('door_steel', x, 0.35, 0, 0.011, 0.011, 0.7, 8);
      B.cyl('steel', 0.49, 0.35, 0.013, 0.012, 0.012, 0.008, 12, Math.PI / 2);
      B.box('steel_dark', 0.49, 0.346, 0.0175, 0.0025, 0.009, 0.001);
      const reg = canvasTex(192, 256, (c, w, h) => {
        c.fillStyle = '#e6e1d2'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; c.font = 'bold 15px Arial'; c.textAlign = 'center';
        c.fillText('KEY REGISTER', w / 2, 22); c.font = '9px Arial'; c.textAlign = 'left';
        c.strokeStyle = '#8a857a'; c.lineWidth = 1;
        for (let k = 0; k < 15; k++) { const y = 40 + k * 14; c.beginPath(); c.moveTo(10, y + 3); c.lineTo(w - 10, y + 3); c.stroke(); c.fillText(String(k + 1), 12, y); }
        c.fillText('28   GEN RM · ' + numberOf(BASEMENT), 12, 40 + 15 * 14);
      });
      B.plane(new THREE.MeshStandardMaterial({ map: reg, roughness: 0.9 }), 0.27, 0.4, -0.0136, 0.3, 0.4, Math.PI); // clear of the door's largest inflation
      B.pop();
    }
    B.box('steel_dark', 10.335, 1.9, 17.6, 0.13, 0.14, 0.55);
    sign(B, 'KEYS', 10.268, 1.97, 17.52, -Math.PI / 2, 0.24, 0.085, { bg: '#d8d2c0', fg: '#141414', font: 'bold 44px Arial' });
    B.box('plastic_dark', 10.264, 1.925, 17.79, 0.012, 0.06, 0.07); // keypad
    for (let k = 0; k < 6; k++) B.box('plastic_gray', 10.257, 1.935 + Math.floor(k / 3) * 0.022, 17.77 + (k % 3) * 0.02, 0.004, 0.014, 0.014);
    B.box('led_green', 10.264, 2.005, 17.79, 0.008, 0.012, 0.012); // status light
    floor.fixture({ x: 10.12, y: 1.86, z: 17.6, color: 0x7dffa8, intensity: 0.45, dist: 1.5, on: true, flicker: 'steady' });
    recallSwitch(floor, B);
    P.filing(B, g, 0.92, 18.6, -R90, { h: 1.3 });
    P.filing(B, g, 0.92, 18.18, -R90, { h: 1.3 });
    P.lockers(B, g, 3.5, 20.145, R0, { n: 4 }); // back to the wall at z 20.4
    P.bin(B, g, 0.84, 17.75);
    // ---------------- mail room ----------------
    // two pigeonhole units side by side, west of the back door
    for (const x of [1.75, 4.05]) {
      B.box('desk', x, 0, 27.2, 2.2, 1.9, 0.4);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { B.box('desk_dark', x - 1.05 + j * 0.25, 0.4 + i * 0.25, 26.99, 0.01, 0.24, 0.02); if (r() < 0.4) B.box('paper', x - 0.95 + j * 0.25, 0.42 + i * 0.25, 27.1, 0.2, 0.02, 0.25); }
      g.rasterBox(x - 1.1, 27.0, x + 1.1, 27.4, 1.9); // back on the wall at 27.4
    }
    P.table(B, g, 1.08, 24.3, R90, { w: 3.6, d: 0.95, mat: 'laminate' }); // the sorting table, along the wall, a step from the pigeonholes
    P.boxes(B, g, 2.0, 21.4, { n: 6, seed: 11, spread: 1.0 }); // parcels waiting, squared up in the corner
    B.box('cardboard', 0.95, 0.74, 25.4, 0.4, 0.3, 0.3, 0.3); B.box('cardboard', 0.9, 0.74, 24.7, 0.35, 0.2, 0.5, -0.1);
    note(floor, 'g_mail', 1.25, 0.745, 23.5, { ry: -Math.PI / 2 - 0.2 });
    // mail carts
    for (const [x, z, k] of [[9.98, 22.0, 1], [9.98, 23.35, 0]]) mailCart(B, g, x, z, k);
    // the mail room's envelopes and tape
    cupboardHide(floor, B, g, { id: 'l-mail', x: 8.3, z: 20.9, rot: R180 });
    // ---------------- reception ----------------
    // where the café was: a long desk facing the way in from the side door, so you pass it before the gates,
    // with a back counter and the staff door behind it, and a few chairs to wait in by the windows
    const DZ = 13.9; // the desk's front face
    // wall to wall now: the counter runs from the west wall to a swing gate at the east wall, with a glass
    // screen on top and a slot to pass things through. Behind it is staff only
    // (the counter used to stop 0.38 m short of the core wall, and the gate 0.45 m short of the east wall: both
    // gaps were blocked by collision you couldn't see, so they read as walkways. Now the counter starts at the
    // core wall's face and a short fixed end piece runs from the gate to the east wall's face)
    const RX0 = 29.6, RX1 = 45.8, GATE1 = 46.95, EWALL = 47.4; // the counter's ends; the gate, then the end piece, to the east wall
    const RM = (RX0 + RX1) / 2, RW = RX1 - RX0;
    B.wbox('wall_stone', RM, 0, DZ, RW, 1.08, 0.12);
    B.box('desk_dark', RM, 1.08, DZ - 0.05, RW + 0.04, 0.05, 0.42);
    B.box('desk_dark', 37.5, 0.72, DZ + 0.45, 7.16, 0.04, 0.8);
    for (const x of [33.74, 41.26]) B.wbox('wall_stone', x, 0, DZ + 0.6, 0.12, 0.72, 1.3);
    g.rasterBox(RX0, DZ - 0.15, RX1, DZ + 0.15, 1.1);
    // the fixed end piece between the gate and the east wall, the same front and top as the counter
    B.wbox('wall_stone', (GATE1 + EWALL) / 2, 0, DZ, EWALL - GATE1, 1.08, 0.12);
    B.box('desk_dark', (GATE1 + EWALL) / 2, 1.08, DZ - 0.05, EWALL - GATE1, 0.05, 0.42);
    g.rasterBox(GATE1, DZ - 0.15, EWALL, DZ + 0.15, 1.1);
    // the screen: glass in a thin steel frame from the counter top to just over head height, a gap at the
    // bottom in the middle for passing paper through
    const GZ = DZ + 0.12, GY0 = 1.13, GY1 = 2.05, SLOT0 = 37.3, SLOT1 = 37.7;
    for (const [a, b] of [[RX0, SLOT0], [SLOT1, RX1]]) B.box('glass_int', (a + b) / 2, GY0, GZ, b - a, GY1 - GY0, 0.012);
    B.box('glass_int', (SLOT0 + SLOT1) / 2, GY0 + 0.1, GZ, SLOT1 - SLOT0, GY1 - GY0 - 0.1, 0.012);
    B.box('steel', RM, GY1, GZ, RW, 0.03, 0.04);
    for (let x = RX0; x <= RX1 + 1e-3; x += RW / 6) B.box('steel', Math.min(RX1 - 0.015, Math.max(RX0 + 0.015, x)), GY0, GZ, 0.03, GY1 - GY0, 0.035);
    B.box('steel', (SLOT0 + SLOT1) / 2, GY0 + 0.1, GZ, SLOT1 - SLOT0 + 0.03, 0.012, 0.035);
    g.rasterBox(RX0, GZ - 0.04, RX1, GZ + 0.04, GY1, { occ: false, y0: GY0 });
    for (const x of [35.2, 37.5, 39.8]) {
      B.box('plastic_dark', x, 0.76, DZ + 0.6, 0.5, 0.32, 0.03); B.box('screen_off', x, 0.79, DZ + 0.581, 0.47, 0.27, 0.004); B.box('plastic_dark', x, 0.76, DZ + 0.7, 0.18, 0.02, 0.14);
    }
    P.knee(g, { id: 'l-reception', x: 37.75, z: DZ + 0.45, rot: R180, w: 1.8, d: 0.8, x0: -0.6, x1: 0.6, top: 0.72, back: 0.38 });
    P.chair(B, g, 36.2, DZ + 1.3, 0.4); P.chair(B, g, 39.7, DZ + 1.3, -0.3);
    B.box('plastic_dark', 40.7, 0.76, DZ + 0.35, 0.22, 0.07, 0.2);
    P.papers(B, 37.8, DZ + 0.5, { n: 4, seed: 3, spread: 0.6, y: 0.762 });
    note(floor, 'g_visitor', 36.9, 1.13, DZ - 0.1, { ry: 0.1 });
    // visitors sign themselves in on the public side of the glass: a small screen on a stand, and the badge printer next to it
    {
      const TX = 39.4, TZ = DZ - 0.1;
      B.cyl('steel_dark', TX, 1.136, TZ, 0.085, 0.085, 0.012, 20); B.box('steel_dark', TX, 1.14, TZ + 0.03, 0.03, 0.14, 0.02);
      B.box('plastic_dark', TX, 1.2, TZ, 0.31, 0.215, 0.016, 0, 0.35);
      floor.kiosk = screen(B, 0.285, 0.19, TX, 1.307, TZ - 0.047, Math.PI, null, { rx: 0.35 });
      B.box('plastic_gray', TX - 0.42, 1.13, TZ, 0.17, 0.13, 0.19); B.box('black', TX - 0.42, 1.19, TZ - 0.096, 0.11, 0.012, 0.002); sign(B, 'TAKE YOUR BADGE', TX - 0.42, 1.235, TZ - 0.0965, Math.PI, 0.13, 0.02, { bg: '#16181a', fg: '#9aa3a8', font: 'bold 20px Arial' });
    }
    // what the company says it stands for, on the wall everybody signing in looks at
    // (low enough that the rail along the counter's glass doesn't cross it from where you'd stand)
    valuesBoard(B, 40.2, 1.72, 23.4, R180, 0.72);
    // the back counter and its cupboards under it (east of the staff door, clear of its swing)
    B.box('desk_dark', 40.2, 0, 23.09, 3.6, 0.9, 0.6); B.box('laminate', 40.2, 0.9, 23.07, 3.7, 0.04, 0.66);
    g.rasterBox(38.35, 22.74, 42.05, 23.4, 1.0);
    P.papers(B, 40.6, 23.05, { n: 3, seed: 9, spread: 0.4, y: 0.942 });
    // the desk staff's coats
    wardrobeHide(floor, B, g, { id: 'l-coats', x: 44.0, z: 23.07, rot: R0, mat: 'desk_dark', handle: 'steel' });
    // down the west wall: the copier, the visitors' files, a shelf for parcels somebody's coming back for. Two desks under the east windows
    P.copier(B, g, 30.05, 16.4, -R90); for (let i = 0; i < 3; i++) P.filing(B, g, 29.93, 17.6 + i * 0.42, -R90, { h: 1.3 });
    P.bookshelf(B, g, 29.84, 20.1, -R90, { w: 1.6, h: 2.0, d: 0.42, seed: 12, fill: 0.5 });
    P.desk(B, g, 46.98, 17.2, R90, { seed: 41 }); P.chair(B, g, 46.1, 17.25, -R90 + 0.25, { seed: 41 });
    P.desk(B, g, 46.98, 19.9, R90, { seed: 42 }); P.chair(B, g, 46.05, 19.8, -R90 - 0.2, { seed: 42 });
    P.plant(B, g, 46.85, 22.8, { seed: 21 });
    // somewhere for visitors to wait to be fetched: a couch under the east windows, clear of the gate at the counter's end
    P.couch(B, g, 46.98, 10.9, R90, { w: 2.0 });
    P.plant(B, g, 30.2, 13.25, { seed: 23 });
    // the gate in the counter: waist high, hung off the counter's end, opens away from you like any door
    {
      const d = new Door({ cx: 45, cz: DZ - 0.5, axis: 'x', a0: RX1, a1: GATE1, y: floor.y, level: floor.level, kind: 'gate', h: 1.08, hinge: 0, swingSide: 0, name: 'reception gate' });
      d.limitSwing(g);
      floor.addDoor(d, {});
    }
    // ---------------- wellness room ----------------
    // a recliner with its back to the end wall, and what's been set up in front of it
    B.push(46.4, 0, 25.5, R90); recliner(B, 'leather', { seed: 2 }); B.pop();
    g.rasterBox(45.2, 24.95, 46.95, 26.05, 1.0);
    B.cyl('steel_dark', 44.3, 0.7, 25.5, 0.015, 0.015, 1.4, 6); for (let k = 0; k < 3; k++) { const a = k * 2.094; B.pipe('steel_dark', [44.3, 0.3, 25.5], [44.3 + Math.cos(a) * 0.28, 0.012, 25.5 + Math.sin(a) * 0.28], 0.009, 6); }
    B.box('plastic_dark', 44.3, 1.4, 25.5, 0.08, 0.06, 0.08); B.box('led_red', 44.342, 1.43, 25.5, 0.005, 0.008, 0.008);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 8, 30), M('plastic_gray')); ring.position.set(44.3, 1.42, 25.5); ring.rotation.y = Math.PI / 2; floor.group.add(ring);
    g.rasterBox(44.1, 25.3, 44.5, 25.7, 1.5, { occ: false });
    B.box('walnut', 46.95, 0, 24.3, 0.5, 0.55, 0.5); g.rasterBox(46.7, 24.05, 47.2, 24.55, 0.55, { occ: false }); B.box('paper', 46.95, 0.55, 24.3, 0.12, 0.07, 0.22);
    wardrobeHide(floor, B, g, { id: 'l-wellness', x: 42.2, z: 23.93, rot: R180, mat: 'desk', handle: 'steel', coats: false }); // blankets, a yoga mat, once
    sign(B, 'WELLNESS ROOM', 40.398, 1.6, 24.55, -Math.PI / 2, 0.4, 0.1, { bg: '#2c2a26' });
    P.plant(B, g, 46.85, 27.1, { seed: 13, dead: true });
    P.counter(B, g, 43.0, 28.09, 0, { w: 1.8, micro: false }); // somewhere to wash your hands and fill a glass
    // ---------------- service hall and the back wing ----------------
    dressWing(floor, B, g);
    // ---------------- loading ----------------
    // roll-up dock doors against the north wall (face at z 35.4), the coil box on top against it too; they
    // used to hang 0.4 m out in the room
    for (const x of [34, 40]) {
      B.box('painted_metal', x, 0, 35.35, 3.2, 3.2, 0.1);
      const st = M('steel_dark'); B.box(st, x, 3.2, 35.25, 3.4, 0.3, 0.3);
      sign(B, 'DOCK ' + (x === 34 ? 1 : 2), x, 3.0, 35.28, Math.PI, 0.5, 0.14, { bg: '#c9a227', fg: '#111' });
    }
    // the floor in front of each dock door is striped to be kept clear; what came in waits between them, against the wall
    for (const x of [34, 40]) { for (const s of [-1, 1]) B.box('yellow_metal', x + s * 1.65, 0.002, 33.75, 0.08, 0.002, 2.7); B.box('yellow_metal', x, 0.002, 32.4, 3.38, 0.002, 0.08); for (let k = 0; k < 6; k++) B.box('yellow_metal', x - 1.05 + k * 0.42, 0.002, 33.75, 0.07, 0.0015, 2.75, 0.38); }
    P.pallet(B, g, 37, 34.7, 0.03); P.boxes(B, g, 37, 34.7, { n: 6, seed: 31, spread: 0.9, y: 0.13, ry: 0.03 });
    for (let k = 0; k < 4; k++) P.pallet(B, g, 31.25, 33.6, Math.PI / 2 + [0.02, -0.03, 0.01, 0.04][k], { y: k * 0.13 }); // empties, stacked to go back
    // a tall crate that never got unpacked, stood on end against the wall: one side's been levered off and leans in place
    boxHide(floor, B, g, { id: 'l-crate', kind: 'crate', sound: 'wood', x: 44.7, z: 34.9, rot: R0, w: 1.12, d: 0.98, h: 2.1, base: 0.12, mat: 'plywood', t: 0.022, stand: 0.8, swing: 1.6, az: -0.3, handle: null, rest: 0.05,
      vent: { type: 'v', u0: 0.03, u1: 1.08, y0: 0.2, y1: 1.98, n: 7, b: 0.108 }, trim: [[0.02, 1.09, 0.06, 0.16], [0.02, 1.09, 0.92, 1.02], [0.02, 1.09, 1.8, 1.9]], look: { range: 0.9, lean: 0.16 },
      extra: (b) => { for (const s of [-1, 1]) for (const y of [0.2, 1.05, 1.9]) b.box('plywood', s * 0.575, y, 0, 0.025, 0.1, 0.98); b.box('cardboard', 0.3, 0.12, 0.3, 0.34, 0.24, 0.3); } });
    // what had come in and been signed for, on the shelf by the door to the hallway
    P.stackShelf(B, g, 38.6, 28.9, 0, { len: 4, h: 2.0, d: 0.6, seed: 78 });
    // the pallet jack, parked along the east wall
    B.box('yellow_metal', 46.95, 0.04, 31.0, 0.16, 0.06, 1.15); B.box('yellow_metal', 46.6, 0.04, 31.0, 0.16, 0.06, 1.15); B.box('yellow_metal', 46.775, 0.04, 31.68, 0.5, 0.36, 0.26); B.cyl('steel_dark', 46.775, 0.78, 31.82, 0.018, 0.018, 0.78, 8, 0.12); B.box('rubber', 46.775, 1.16, 31.86, 0.34, 0.035, 0.035);
    for (const x of [46.6, 46.95]) B.cyl('rubber', x, 0.04, 30.5, 0.04, 0.04, 0.1, 10, 0, 0, Math.PI / 2); B.cyl('rubber', 46.775, 0.08, 31.78, 0.08, 0.08, 0.16, 12, 0, 0, Math.PI / 2);
    g.rasterBox(46.45, 30.4, 47.6, 31.95, 1.15);
    // ---------------- lights ----------------
    // exit signs only over real ways out, each with its own green glow: the side door, the front doors (chained),
    // and the back hall's door to the dock (its own, in lobbywing.js; the stair doors' come from coreDressing). There used to be green
    // glows on bare walls with no sign and no door
    exitFixture(floor, 47 - 0.5, 2.95, 8.9);
    P.exitSign(B, 47.375, 2.86, 8.5, Math.PI / 2); // over the side door, on the wall above the shutter housing
    P.exitSign(B, 24.0, 2.55, 0.625, Math.PI); exitFixture(floor, 24.0, 2.45, 0.9); // over the front doors
    powerTroffers(floor, B, [[24, 10.5], [12, 6], [36, 6], [24, 2.4, 'dying'], [14, 25.5], [32, 25.5], [5, 16.5], [38, 31], [38, 17]], { dist: 8, intensity: 1.2, rows: { x0: 0, z0: 0, x1: 46, z1: 34, s: 4 } });
    powerTroffers(floor, B, WING_LIGHTS, { dist: 8, intensity: 1.2 });
    floor.troffers(0, 0, 46, 34, { sx: 4, sz: 4, avoid: (x, z) => (x > 17 && x < 30 && z > 12 && z < 24) || (x < 30 && z > 28) });
    // ---------------- shutters ----------------
    buildShutters(floor, B, g);
    // screens wake up with emergency power
    floor.drawLock = (touched) => {
      panel.on(0.9);
      panel.draw((c, w, h) => {
        c.fillStyle = '#140404'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#ff4a3a'; c.font = 'bold 30px Arial'; c.fillText('LOCKDOWN ACTIVE', 22, 48);
        c.font = '19px Courier New'; c.fillStyle = '#e8c8c0';
        ['ENGAGED   02:02', 'AUTH      HAVERLY R.', 'SOURCE    EXEC ' + numberOf(EXEC), '', touched ? 'RELEASE AVAILABLE AT SOURCE ONLY' : 'ALL EXTERIOR OPENINGS SECURED'].forEach((l, i) => c.fillText(l, 22, 92 + i * 28));
      });
    };
    let camT = 0, camGone = false, camSeen = 0;
    keep('lobby.cam', { save: () => camGone || camSeen > 1.2, load: (v) => { camGone = !!v; } });
    const drawCam = (scr, n, figure) => scr.draw((c, w, h) => {
      c.fillStyle = '#0b0d0c'; c.fillRect(0, 0, w, h);
      // corridor in perspective
      c.strokeStyle = 'rgba(160,175,165,.35)'; c.lineWidth = 2;
      const vx = w * (0.45 + (n % 3) * 0.05), vy = h * 0.42;
      for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(vx + (x ? 20 : -20), vy + (y ? 14 : -14)); c.stroke(); }
      c.strokeRect(vx - 20, vy - 14, 40, 28);
      if (figure) { c.fillStyle = 'rgba(205,205,195,.55)'; c.fillRect(vx - 3, vy - 12, 6, 25); c.fillRect(vx - 2, vy - 17, 4, 5); }
      const img = c.getImageData(0, 0, w, h);
      for (let i = 0; i < img.data.length; i += 4) { const v = (Math.random() - 0.5) * 40; img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v; }
      c.putImageData(img, 0, 0);
      c.fillStyle = 'rgba(220,230,220,.8)'; c.font = '16px Courier New'; c.fillText('CAM ' + n, 8, 20);
      c.fillText('02:31:0' + Math.floor(Math.random() * 10), w - 120, h - 10);
    });
    floor.updaters.push((dt) => {
      if (!G.flag('power')) return;
      const p = G.player;
      const inOffice = p.zone && p.zone.floor === floor && p.pos.x < 10 && p.pos.z > 12.5 && p.pos.z < 20;
      if (!inOffice) { if (camSeen > 1.2) camGone = true; return; }
      camT -= dt;
      if (camT > 0) return;
      camT = 0.12;
      // looking at monitor 4 (cam 6) from the desk
      const look = p.pos.z < 16.5 && p.fwd.z < -0.6 && p.fwd.x > -0.2;
      if (look) camSeen += 0.12;
      const k = Math.floor(G.t * 8) % 4;
      drawCam(monitors[k], [3, 4, 5, 6][k], k === 3 && !camGone);
    });
    floor.onPower = () => {
      for (const m of monitors) m.on(0.7);
      floor.drawLock(false);
      head.on(0.8);
      head.draw((c, w, h) => { c.fillStyle = '#020a04'; c.fillRect(0, 0, w, h); c.fillStyle = '#7dff9a'; c.font = 'bold 34px Courier New'; c.fillText('IN BUILDING', 16, 52); c.font = 'bold 64px Courier New'; c.fillText('2', w - 70, 82); });
      const kiosk = floor.kiosk; kiosk.on(0.8);
      kiosk.draw((c, w, h) => {
        c.fillStyle = '#0c1620'; c.fillRect(0, 0, w, h); c.fillStyle = '#e6eef4'; c.textAlign = 'center';
        c.font = '22px Arial'; c.fillText('VISITOR CHECK-IN', w / 2, 42);
        c.strokeStyle = 'rgba(230,238,244,.6)'; c.lineWidth = 3; c.beginPath(); c.ellipse(w / 2, h / 2 + 6, 46, 62, 0, 0, Math.PI * 2); c.stroke();
        c.font = '17px Arial'; c.fillText('Please look at the camera and smile', w / 2, h - 22);
      });
    };
  },
};

function buildShutters(floor, B, g) {
  const H = g.ceil;
  const sections = [];
  const solid = slatTex(false), grille = slatTex(true);
  const add = (geoW, geoH, x, yTop, z, ry, grilleType, housing = true) => {
    const m = new THREE.MeshStandardMaterial({ map: (grilleType ? grille : solid).clone(), roughness: 0.5, metalness: 0.6, alphaTest: grilleType ? 0.5 : 0, side: THREE.DoubleSide });
    m.map.repeat.set(geoW / 0.8, 0.0001); m.map.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(geoW, geoH); geo.translate(0, -geoH / 2, 0);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, yTop, z); mesh.rotation.y = ry; mesh.scale.y = 0.0001;
    mesh.castShadow = false; mesh.receiveShadow = true;
    floor.group.add(mesh);
    const s = { mesh, m, h: geoH, k: 0, target: 0, w: geoW, speed: 1 };
    sections.push(s);
    // housing (the side walls' shutters share one continuous housing, built below)
    if (housing) B.box('steel_dark', x, yTop, z, ry ? 0.16 : geoW + 0.1, 0.2, ry ? geoW + 0.1 : 0.16);
    return s;
  };
  // front grille, one per bay
  const bays = [[1, 6], [7, 12], [13, 18], [19, 24], [25, 30], [31, 36], [37, 42], [43, 47]];
  for (const [a, b] of bays) add(b - a, H - 0.25, (a + b) / 2, H - 0.2, 0.86, 0, true);
  // side windows: contiguous runs of W cells on x=0 and x=47. Every shutter on a side wall rolls down from the
  // same line (2.6 m), the side door's too, so their housings make one straight run along the wall instead of
  // boxes at two heights butting into each other and the exit sign
  const spans = { 0: [], 47: [] };
  for (const [x, zx] of [[0, 0.68], [47, 47.32]]) {
    let run = null;
    for (let z = 1; z <= 35; z++) {
      const c = g.ch(x, z);
      if (c === 'W') { if (!run) run = [z, z]; else run[1] = z; }
      if (c !== 'W' && run) { add(run[1] - run[0] + 1, 1.72, zx, 2.6, (run[0] + run[1] + 1) / 2, Math.PI / 2, false, false); spans[x].push([run[0], run[1] + 1]); run = null; }
    }
  }
  // side door: its shutter comes down from the same housing, in front of the door's own frame, to the floor
  const door = add(1.1, 2.6, 47.31, 2.6, 8.5, Math.PI / 2, false, false);
  spans[47].push([7.95, 9.05]);
  for (const [x, zx] of [[0, 0.68], [47, 47.32]]) {
    const list = spans[x].sort((a, b) => a[0] - b[0]), merged = [];
    for (const sp of list) { const last = merged[merged.length - 1]; if (last && sp[0] - last[1] < 1.6) last[1] = Math.max(last[1], sp[1]); else merged.push([...sp]); }
    for (const [a, b] of merged) B.box('steel_dark', zx, 2.6, (a + b) / 2, 0.16, 0.2, b - a + 0.1);
  }
  door.door = true;
  const dock = add(1.26, 2.3, 29.29, 2.3, BACK_DOOR, Math.PI / 2, false, false); // the back hall's door to the dock
  // what E is on at either, once its shutter's down, is the shutter
  const behind = (it, sh) => { if (!it) return; const was = it.hlObj; it.hlObj = () => (sh.k > 0.5 ? sh.mesh : was || (it.door && it.door.pivot)); };
  behind(floor.backDoorItem, dock); behind((floor.doors.find((d) => d.name === 'side') || {}).interactable, door);
  floor.shutters = sections;
  floor.shutterDoor = door;
  // collision once the door shutter is down
  g.dyn.push({
    collide(x, z, r) {
      if (door.k < 0.5) return null;
      const res = pushBox(x, z, r, 47.22, 7.9, 47.4, 9.1);
      if (res[0] === x && res[1] === z) return null;
      const dx = res[0] - x, dz = res[1] - z; return [dx, dz, Math.hypot(dx, dz)];
    },
    blocksSeg(ax, ay, az, bx, by, bz) {
      if (door.k < 0.5 || (ax - 47.31) * (bx - 47.31) > 0) return false;
      const t = (47.31 - ax) / (bx - ax); const zz = az + (bz - az) * t;
      return zz > 7.9 && zz < 9.1;
    },
    raycast(ox, oy, oz, dx, dy, dz, maxT) {
      if (door.k < 0.5 || Math.abs(dx) < 1e-6) return null;
      const t = (47.31 - ox) / dx; if (t < 0 || t > maxT) return null;
      const zz = oz + dz * t, yy = oy + dy * t;
      if (zz < 7.9 || zz > 9.1 || yy > 2.6) return null;
      return { t, nx: -Math.sign(dx), ny: 0, nz: 0 };
    },
  });
  floor.updaters.push((dt) => {
    for (const s of sections) {
      if (s.k === s.target) continue;
      s.k = Math.min(s.target, s.k + dt * s.speed / (s.h / 2.2));
      s.mesh.scale.y = Math.max(0.0001, s.k);
      s.m.map.repeat.y = Math.max(0.0001, s.k) * s.h / 0.8;
      if (s.k >= s.target && s.door) { G.audio.play('bang', { pos: { x: 47.2, y: 0.2, z: 8.5 }, vol: 1.2 }); G.noise(47, 0, 8.5, 25, 'bang'); }
    }
  });
  // (called from the bay, where you come in: levels/bay.js)
  floor.lockdown = () => {
    if (door.target) return;
    door.target = 1; door.speed = 3.0;
    G.audio.play('shutter', { pos: { x: 47.2, y: 2, z: 8.5 }, dur: 0.75, vol: 1.2 });
    let i = 0;
    for (const s of sections) {
      if (s === door) continue;
      const delay = 0.6 + i * 0.18; i++;
      wait(delay, () => { s.target = 1; s.speed = 1; });
      if (i % 3 === 1) G.audio.play('shutter', { pos: { x: s.mesh.position.x, y: 3, z: s.mesh.position.z }, dur: 2.2, vol: 0.9, delay });
    }
  };
  // (tests: back to before the building shut, so a walk in from outside can be run again)
  floor.unseal = () => { for (const s of sections) { s.k = s.target = 0; s.mesh.scale.y = 0.0001; s.m.map.repeat.y = 0.0001; } };
  floor.sealInstant = () => { for (const s of sections) { s.k = s.target = 1; s.mesh.scale.y = 1; s.m.map.repeat.y = s.h / 0.8; } };
}

// Tripod turnstiles. Each lane has a rotor on the cabinet to its west: three arms 120 degrees apart, the
// one across the lane at rest. There is no slow zone: the arms are solid, so you stop against one, and the
// only way through is to push it round. The rotor has weight and friction: your push spins it up over a
// moment rather than at once, so for that moment the arm holds you back, and it coasts a little when you
// let go. Past a third of a turn it indexes on to the next stop and the next arm comes round behind you.
// Arms turn, without blocking, for the monster.
function buildTurnstiles(floor, g, cabXs, { line = null } = {}) {
  // The rotors work in their own frame: x across the lane, z along the walk, the gate line at z 8.5. With a
  // line given, that frame is turned a quarter turn: x across becomes world z, walking +z becomes walking west
  // (world -x), the gate line at world x = line.
  const TZ0 = 8.5;
  const toL = line === null ? (x, z) => [x, z] : (x, z) => [z, TZ0 + line - x];
  const toW = line === null ? (x, z) => [x, z] : (x, z) => [line + TZ0 - z, x];
  const dW = line === null ? (dx, dz) => [dx, dz] : (dx, dz) => [-dz, dx];
  const frame = new THREE.Group(); if (line !== null) { frame.rotation.y = -Math.PI / 2; frame.position.set(line + TZ0, 0, 0); } floor.group.add(frame);
  // a real tripod turnstile: the rotor's axis leans 45 degrees out of the cabinet's top corner, down
  // toward the lane, and the three arms sit on a cone round it at 45 degrees. So the arm at the top of
  // the cone is level, across the lane at waist height, and the other two hang down along the cabinet.
  // Push the level arm and it swings forward and down; the next one rises behind it and levels off.
  const ARM = 0.6, HUB_Y = 0.93, Z = 8.5, STEP = Math.PI * 2 / 3, WMAX = 1.6;
  // The mechanism, as real tripod turnstiles are built: the rotor indexes 120 degrees a passage; a cam and a
  // spring centre it, so let go before halfway (60 degrees) and it springs back, push past halfway and it
  // finishes the turn by itself to the next stop; a hydraulic damper keeps it smooth and caps how fast it can
  // be shoved round; an anti-reverse ratchet stops it going back once it's past halfway. A light push turns it.
  const HALF = Math.PI / 3;
  const W_PUSH = 4.6;     // the damper's limit while you push it (rad/s): at the hip, about walking pace less a third
  const ACCEL = 34;       // how fast the rotor's weight lets it pick up speed (rad/s^2): the small catch as you meet it
  const W_DONE = 4.2;     // the spring finishing the turn by itself past halfway (rad/s), easing into the stop
  const W_BACK = 2.2;     // springing back to the stop when let go before halfway (rad/s)
  const S2 = Math.SQRT1_2;
  const axis = new THREE.Vector3(S2, -S2, 0); // down and out over the lane
  // arm direction at rotor angle ph (0: level, pointing across the lane): (x across, y up, z along the walk)
  const armDir = (ph) => [0.5 + 0.5 * Math.cos(ph), -0.5 + 0.5 * Math.cos(ph), S2 * Math.sin(ph)];
  const lanes = [];
  const armGeo = new THREE.CylinderGeometry(0.019, 0.019, ARM, 10); armGeo.translate(0, ARM / 2, 0); // along +y from the hub
  const capGeo = new THREE.SphereGeometry(0.024, 10, 8); capGeo.translate(0, ARM, 0);
  const hubGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.07, 20); hubGeo.translate(0, 0.035, 0);
  const up = new THREE.Vector3(0, 1, 0);
  for (const cx of cabXs) {
    // the hub sits on the cabinet's lane-side top corner, on a plate cut at 45 degrees
    const hx = cx + 0.13;
    const rotor = new THREE.Group();
    rotor.position.set(hx, HUB_Y, Z);
    const hub = new THREE.Mesh(hubGeo, M('steel')); hub.quaternion.setFromUnitVectors(up, axis); hub.castShadow = true; rotor.add(hub);
    const spin = new THREE.Group(); rotor.add(spin);
    for (let k = 0; k < 3; k++) {
      const [dx, dy, dz] = armDir(k * STEP);
      const a = new THREE.Mesh(armGeo, M('steel')); a.quaternion.setFromUnitVectors(up, new THREE.Vector3(dx, dy, dz)); a.castShadow = true; spin.add(a);
      const c = new THREE.Mesh(capGeo, M('steel')); c.quaternion.copy(a.quaternion); spin.add(c);
    }
    frame.add(rotor);
    // wx, wz: the lane's middle in the world; walk: the world direction a pass with dir +1 goes; across: along the gate line
    const [wx, wz] = toW(cx + 0.6, Z), walk = dW(0, 1), across = dW(1, 0);
    lanes.push({ x: cx + 0.6, z: Z, hx, x0: cx + 0.14, x1: cx + 1.2 - 0.14, angle: 0, rest: 0, w: 0, contact: false, spin, clicked: 0, wx, wz, walk, across });
  }
  // arm k's direction projected on the ground (x, z) at rotor angle a; not unit length
  const dirXZ = (a, k) => { const d = armDir(a + k * STEP); return [d[0], d[2]]; };
  // distance from (x, z) to arm k's projected segment; s is how far along the arm (0 hub .. 1 tip)
  const armDist = (L, k, x, z) => {
    const [dx, dz] = dirXZ(L.angle, k);
    const ex = dx * ARM, ez = dz * ARM, ll = ex * ex + ez * ez;
    const s = ll > 1e-6 ? Math.max(0, Math.min(1, ((x - L.hx) * ex + (z - L.z) * ez) / ll)) : 0;
    const px = L.hx + ex * s, pz = L.z + ez * s;
    return { d: Math.hypot(x - px, z - pz), px, pz, s };
  };
  const R_ARM = 0.025;
  // The arm you push: the one that was level at the last stop, now turned (A - home). Only it holds you.
  // The other two hang down beside the cabinet; one of them rises behind you as you go through, low and
  // behind, which is why it never takes part in holding you (before, an arm switching back on as it rose,
  // already inside you, threw you out of it: the jump)
  const segs = (L, A) => { const d = armDir(A - L.home); return [[L.hx, L.z, L.hx + d[0] * ARM, L.z + d[2] * ARM]]; };
  // the arm rising into the stop behind you, where it is above knee height
  const riser = (L) => { if (!L.dir) return null; const d = armDir(L.dir * (L.off - Math.PI * 2 / 3)); return d[1] > -0.55 ? [L.hx, L.z, L.hx + d[0] * ARM, L.z + d[2] * ARM] : null; };
  const segD = (x, z, s) => {
    const vx = s[2] - s[0], vz = s[3] - s[1], ll = vx * vx + vz * vz;
    const t = ll > 1e-9 ? Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / ll)) : 0;
    return Math.hypot(x - s[0] - vx * t, z - s[1] - vz * t);
  };
  // is a body of radius r at (x, z) clear of every arm at rotor angle A
  const clear = (L, A, x, z, r) => { for (const s of segs(L, A)) if (segD(x, z, s) < r + R_ARM - 1e-4) return false; return true; };
  const near = (L, x, z, r) => x > L.x0 - r - 0.05 && x < L.x1 + r + 0.05 && Math.abs(z - L.z) < ARM + r + 0.05;
  // the turn (0..120 degrees past the stop, in this pass's direction) that would let a body stand at (x, z):
  // the least that clears it, searched up to lim. null: none does
  const needTurn = (L, dir, x, z, r, from, lim) => {
    for (let a = from; ; a = Math.min(lim, a + 0.02)) {
      if (clear(L, L.home + dir * a, x, z, r)) return a;
      if (a >= lim) return null;
    }
  };
  for (const L of lanes) { L.home = L.angle; L.off = 0; L.dir = 0; L.w = 0; L.want = -1; }
  // The arms never shove you. You can only be held back along your own step this frame: the rotor gives as
  // far as its damper and weight allow, and you get as far as that lets you. (Pushed out sideways from a
  // turning arm, or an arm swinging into you, is what made you jump.)
  g.dyn.push({
    name: 'turnstiles',
    collide(wx, wz, r) {
      if (g.agent === 'monster' || G.probing) return null; // (a probe for clear space, not a body pushing)
      const [x, z] = toL(wx, wz);
      const dt = Math.min(0.05, G.dt || 1 / 60);
      for (const L of lanes) {
        if (!near(L, x, z, r)) continue;
        const A = L.home + L.dir * L.off;
        if (clear(L, A, x, z, r)) continue;
        // whoever this is (you, or the AI partner): where they were last frame
        const prev = (L.prevs && L.prevs.get(G.collAgent || G.player)) || { x, z };
        // which way this pass goes: away from the side you came from (fixed until the turn ends)
        const dir = L.dir || (prev.z < L.z ? 1 : -1);
        // the most the rotor can turn this frame
        const lim = Math.min(Math.PI * 2 / 3, L.off + Math.min(W_PUSH, Math.abs(L.w) + ACCEL * dt) * dt + 1e-4);
        const a = needTurn(L, dir, x, z, r, L.off, lim);
        if (a !== null) { if (!L.dir) L.dir = dir; L.want = Math.max(L.want, a); continue; }
        // it can't turn far enough this frame: you get as far along your step as it lets you
        const Alim = L.home + dir * lim;
        if (!clear(L, Alim, prev.x, prev.z, r)) return null; // never shove: if even where you were is blocked, leave it
        let lo = 0, hi = 1;
        for (let n = 0; n < 14; n++) { const m = (lo + hi) / 2; if (clear(L, Alim, prev.x + (x - prev.x) * m, prev.z + (z - prev.z) * m, r)) lo = m; else hi = m; }
        if (!L.dir) L.dir = dir;
        L.want = Math.max(L.want, lim);
        const tx = prev.x + (x - prev.x) * lo, tz = prev.z + (z - prev.z) * lo;
        const d = Math.hypot(tx - x, tz - z), [ex, ez] = dW(tx - x, tz - z);
        return [ex, ez, Math.max(d, 1e-5)];
      }
      return null;
    },
  });
  floor.updaters.push((dt) => {
    dt = Math.min(0.05, dt);
    const p = G.player, onFloor = p && p.zone && p.zone.floor === floor;
    const mo = G.monster, moHere = mo && mo.active && mo.level === 0;
    // the bodies that push through: you, and the AI partner when it's with you on this floor
    const pa = G.partner, bodies = [];
    if (onFloor) bodies.push(p);
    if (pa && pa.enabled && !pa.dead && pa.zone && pa.zone.floor === floor) bodies.push(pa);
    // everyone's position in the rotors' frame
    const lp = new Map(); for (const b of bodies) { const [x, z] = toL(b.pos.x, b.pos.z); lp.set(b, { x, z }); }
    const mp = moHere ? (([x, z]) => ({ x, z }))(toL(mo.pos.x, mo.pos.z)) : null;
    for (const L of lanes) {
      const ins = bodies.filter((b) => near(L, lp.get(b).x, lp.get(b).z, b.r));
      // the monster walks through too: it turns the rotor, it isn't held by it
      if (moHere && near(L, mp.x, mp.z, 0.26)) {
        const dir = L.dir || (mp.z < L.z ? 1 : -1);
        const a = needTurn(L, dir, mp.x, mp.z, 0.26, L.off, Math.PI * 2 / 3);
        if (a !== null && a > L.off) { if (!L.dir) L.dir = dir; L.want = Math.max(L.want, a); }
      }
      const pushed = L.want > L.off + 1e-4;
      L.contact = pushed || ins.some((b) => !clear(L, L.home + L.dir * L.off, lp.get(b).x, lp.get(b).z, b.r + 0.04));
      const o0 = L.off;
      if (pushed) {
        // turned by the push, as far as the damper and the rotor's weight let it go this frame
        L.w = Math.min(W_PUSH, L.w + ACCEL * dt);
        L.off = Math.min(L.want, L.off + L.w * dt);
        L.pushT = 0.12;
      } else if (L.off > 0) {
        if ((L.pushT || 0) > 0) { L.pushT -= dt; L.w = 0; }
        else if (L.off >= HALF) {
          // past halfway the spring carries it on to the next stop, easing in
          L.w = Math.min(W_DONE, 0.6 + (Math.PI * 2 / 3 - L.off) * 7);
          L.off = Math.min(Math.PI * 2 / 3, L.off + L.w * dt);
        } else {
          // before halfway it springs back to the stop it left
          L.w = Math.min(W_BACK, 0.3 + L.off * 5);
          L.off = Math.max(0, L.off - L.w * dt);
        }
        // a turning arm stops against you rather than swinging into you: the one you pushed, or the next one
        // rising into place behind you
        for (const b of ins) { const q = lp.get(b), rs = riser(L); if (!clear(L, L.home + L.dir * L.off, q.x, q.z, b.r) || (rs && segD(q.x, q.z, rs) < b.r + R_ARM)) { L.off = o0; L.w = 0; } }
      }
      if (L.off >= Math.PI * 2 / 3 - 1e-4) {
        // home on the next stop: the cam drops into its notch
        L.home += L.dir * Math.PI * 2 / 3; L.off = 0; L.dir = 0; L.w = 0;
        if (G.audio) { const [ax, az] = toW(L.hx, L.z); G.audio.play('turnstile', { kind: 'stop', pos: { x: ax, y: 1, z: az }, vol: 0.9, rev: 0.1 }); }
        L.turnSnd = null;
      } else if (L.off <= 0 && !pushed) {
        L.off = 0; L.dir = 0; L.w = 0;
        // it sprang back to the stop it left: the ratchet run stops with it
        const n = L.turnSnd && L.turnSnd.node;
        if (n && G.audio && G.audio.ctx) { const tt = G.audio.ctx.currentTime; n.g.gain.setTargetAtTime(0, tt, 0.02); n.s.stop(tt + 0.15); }
        L.turnSnd = null;
      }
      // the ratchet runs from the moment the arm starts to turn
      if (o0 <= 0 && L.off > 0 && G.audio) { const [ax, az] = toW(L.hx, L.z); L.turnSnd = { kind: 'turn', pos: { x: ax, y: 1, z: az }, vol: 0.8, rev: 0.1 }; G.audio.play('turnstile', L.turnSnd); }
      L.angle = L.home + L.dir * L.off;
      L.spin.quaternion.setFromAxisAngle(axis, L.angle);
      L.want = -1;
      if (!L.prevs) L.prevs = new Map();
      L.prevs.clear();
      for (const b of bodies) L.prevs.set(b, lp.get(b));
    }
  });
  return lanes;
}
