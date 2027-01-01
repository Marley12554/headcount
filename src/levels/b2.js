// The basement: mechanical. The generator won't run until fuel reaches it, and the valve is shut, in Fuel Storage.
// The pipe overhead shows the way.
import { BASEMENT, floorName } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { note, pickup, sign, pipeLabel, tween } from '../game/things.js';
import { coreDressing, serviceRooms, emergency, powerTroffers, exitFixture, screen, pipeRun, pipeCap, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeTrapeze, pipeHelpCyl, sprinklerHead } from './common.js';
import { mulberry32, clamp } from '../util.js';
import { keyMat, plateMat } from '../game/keycolors.js';
import { b2North } from './b2north.js';
import { cornerMarks } from './b2marks.js';
import { drawBay, buildBay } from './bay.js';
import { controlCabinet } from './genpanel.js';
import { generatorSet, fuelFeed } from './genset.js';
import { makePuddle } from '../world/puddle.js';
import { boxHide, lockerHide, cupboardHide } from './hideouts.js';

defineMat('pipe_red', () => new THREE.MeshStandardMaterial({ color: 0x8a1f17, roughness: 0.55, metalness: 0.3 }));
defineMat('pipe_green', () => new THREE.MeshStandardMaterial({ color: 0x2f4a33, roughness: 0.6, metalness: 0.3 }));
defineMat('pipe_yellow', () => new THREE.MeshStandardMaterial({ color: 0x9a7a1e, roughness: 0.6, metalness: 0.3 }));
defineMat('gen_body', () => new THREE.MeshStandardMaterial({ color: 0x47533f, roughness: 0.55, metalness: 0.35 }));
defineMat('chainlink_b', () => {
  const t = canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = '#9aa0a2'; c.lineWidth = 3;
    for (let i = -h; i < w + h; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.stroke(); }
  }, { wrap: true });
  t.repeat.set(4, 4);
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.7 });
});
defineMat('pipe_blue', () => new THREE.MeshStandardMaterial({ color: 0x2b4a68, roughness: 0.55, metalness: 0.3 }));
defineMat('tank_steel', () => new THREE.MeshStandardMaterial({ color: 0x8b9294, roughness: 0.5, metalness: 0.45 }));
defineMat('fabric_blue', () => new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: 1 }));
defineMat('lamp_off_red', () => new THREE.MeshStandardMaterial({ color: 0x3a0806, emissive: 0xff2010, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('lamp_off_green', () => new THREE.MeshStandardMaterial({ color: 0x06300c, emissive: 0x30ff50, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('lamp_off_amber', () => new THREE.MeshStandardMaterial({ color: 0x3a2406, emissive: 0xffa020, emissiveIntensity: 0, roughness: 0.3 }));

// out in the corridor there's a puddle, under a leaking joint in the heating return overhead (it used to be a sheet of
// water with sharp edges, the length of the corridor)
const LEAK = { x: 37.85, z: 26.6 };
let corridorPuddle = null;

// an empty switchgear section: a full-height door with a vent, a deep steel cubicle, the bus stubs still at the back
function cubicle(floor, B, g) {
  B.box('painted_metal', 7.92, 0, 1.3, 0.94, 2.2, 0.9); B.box('steel_dark', 7.92, 1.3, 1.76, 0.8, 0.02, 0.02);
  for (const x of [7.62, 8.2]) B.cyl('glass_int', x, 1.6, 1.76, 0.08, 0.08, 0.02, 12, Math.PI / 2);
  boxHide(floor, B, g, { id: 'b-switchgear', kind: 'cabinet', reg: 'switchgear', x: 8.87, z: 1.3, rot: R180, w: 0.96, d: 0.9, h: 2.2, base: 0.1, stand: 0.8, swing: 1.7, az: -0.17, eye: 1.6, handle: 'steel_dark',
    vent: { type: 'h', u0: 0.2, u1: 0.75, y0: 1.46, y1: 1.78, n: 9, b: 0.015, d: 0.018, tilt: 0.45 }, slots: [{ type: 'h', u0: 0.2, u1: 0.75, y0: 0.24, y1: 0.42, n: 5, b: 0.016, d: 0.018, tilt: 0.45 }],
    look: { range: 0.85, lean: 0.12 }, extra: (b) => { for (const k of [-0.2, 0, 0.2]) { b.box('brass', k, 0.7, 0.4, 0.05, 1.2, 0.012); b.cyl('plastic_dark', k, 1.0, 0.41, 0.025, 0.025, 0.05, 8, Math.PI / 2); } } });
}
// the filter section of an air handler, its racks out: you'd service the filters from in here
function filterBay(floor, B, g, x, z, w, d) {
  boxHide(floor, B, g, { id: 'b-airhandler', kind: 'cabinet', reg: 'air handler', x, z, rot: R180, w, d, h: 1.9, base: 0.1, stand: 0.8, swing: 1.7, az: -0.62, eye: 1.56, handle: 'steel_dark',
    vent: { type: 'h', u0: 0.16, u1: w - 0.18, y0: 1.36, y1: 1.72, n: 8, b: 0.02, d: 0.02, tilt: 0.6 }, look: { range: 0.85, lean: 0.12 },
    extra: (b) => { for (const k of [-w / 2 + 0.06, w / 2 - 0.06]) b.box('steel', k, 0.1, -0.05, 0.03, 1.75, 0.04); b.box('steel', 0, 1.0, -0.05, w - 0.1, 0.03, 0.04); } });
}

export const b2 = {
  // the basement runs 16 m out under the front plaza (see b2north.js)
  map: { w: 48, h: 52, z0: -16 }, foot: [[0.4, -15.6, 47.6, 35.6]],
  level: BASEMENT, name: floorName(BASEMENT), H: 3.4, reverb: 'garage', wet: 0.4, noWindows: true, facade: 'wall_conc',
  walls: ['wall_conc', 'wall_base', 'wall_rest', 'wall_core', 'wall_core_red', 'wall_core_orange', 'wall_conc_violet', 'wall_conc_slate'],
  floors: ['fl_conc', 'fl_conc_wet', 'fl_tile', 'fl_lino'],
  surf: ['conc', 'wet', 'tile', 'conc'],
  ceils: ['ce_conc', 'ce_tile_dirty'],
  regions: [
    [17, 1, 28, 7, { wall: 1, floor: 3, ceil: 1 }],
    [23, 18, 28, 22, { wall: 1, floor: 0 }],
    // the corridors, each side of the core its own colour, the same as the floor line that ends there: orange along the boilers, red to
    // the generator, violet to the tunnels and in them, and slate by the service bay, where no line goes. The rooms stay bare
    [12, 13, 17, 23, { wall: 5 }],
    [13, 9, 28, 12, { wall: 4 }],
    [12, 24, 46, 27, { wall: 7 }],
    [13, 1, 15, 8, { wall: 6 }], [1, -3, 16, -1, { wall: 6 }], [14, -9, 16, -4, { wall: 6 }], [17, -9, 32, -7, { wall: 6 }], [30, -6, 32, -4, { wall: 6 }], [30, -3, 46, -1, { wall: 6 }],
    [29, 28, 35, 35, { floor: 0 }],
  ],
  surface(x, z) { return (corridorPuddle && corridorPuddle.at(x, z)) || null; },
  // the room tone only. What else you hear down here comes from where it is: the
  // drip in the corridor, the transformer and the transfer switch once there's power, the generator. (There used
  // to be a hiss everywhere on the floor, a band of noise standing in for the water, which read as static)
  amb: () => ({ room: 0.3, water: 0, hum: G.flag('power') ? 0.006 : 0 }),
  draw(m) {
    m.perimeter('#');
    m.core(BASEMENT);
    m.rect(0, 0, 12, 12); m.set(12, 10, 't'); m.set(12, 4, 'x');
    m.rect(16, 0, 29, 8); m.set(20, 8, 'r'); // the office, and a hall past its west end to the tunnels
    m.rect(29, 0, 47, 12); m.set(29, 10, 'g'); m.set(34, 12, 'h');
    m.rect(40, 12, 47, 18); m.set(40, 15, 'u');
    m.rect(40, 18, 47, 24); m.set(40, 21, 'i'); m.set(42, 18, 'a'); // (a second way out of fuel storage, through the riser room)
    m.rect(0, 12, 11, 35); m.set(11, 18, 'y');
    // under the plaza
    m.hline(0, 47, 0); m.set(10, 0, 'a'); m.set(14, 0, 'b'); m.set(40, 0, 'c');
    m.rect(0, -16, 13, -4); m.set(6, -4, 'a'); m.set(13, -8, 'a');              // cooling plant
    m.rect(17, -6, 29, 0); m.set(23, -6, 'a'); m.set(17, -3, 'a');              // water tanks (the tunnel goes round them)
    m.rect(13, -16, 24, -10);         // pipe store
    m.rect(24, -16, 33, -10);        // street mains
    m.rect(33, -16, 47, -4); m.set(33, -8, 'a'); m.set(40, -4, 'a'); m.vline(38, -13, -7); m.vline(42, -13, -7); // old storage
    m.vline(24, -9, -7); m.set(24, -8, 'b');                                    // a fire door half way along the middle tunnel
    m.hline(0, 11, 26); m.set(8, 26, 'z'); m.stairB(); // Stair B in the corner, off its own small lobby south of the boilers
    m.rect(11, 28, 29, 35); m.set(20, 28, 'n');
    drawBay(m);
    // doors in walls two rooms share go in after both are drawn, or the second room's wall covers them (the boiler
    // room's door to the cages was lost that way until now)
    for (const [x, z] of [[18, -10], [24, -13], [28, -10], [33, -13]]) m.set(x, z, 'a');
    m.set(11, 30, 'w');
  },
  doors: {
    a: { kind: 'steel' }, b: { kind: 'steel', lite: true },
    c: { kind: 'steel', lock: { type: 'oneway', side: 1 }, name: 'genback' }, // out of the generator room only
    t: { kind: 'steel' }, x: { kind: 'steel' }, r: {},
    g: { kind: 'steel', lock: { type: 'key', id: 'genkey' }, name: 'gen' },
    h: { kind: 'steel', lock: { type: 'oneway', side: -1 } },
    u: { kind: 'steel', name: 'fuel', hinge: 0 },
    i: { kind: 'steel' }, y: { kind: 'steel' }, w: { kind: 'steel' }, z: { kind: 'steel', lite: true }, n: { kind: 'steel' }, m: { kind: 'steel' },
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(22);
    coreDressing(floor, B, g, { seed: 3, restrooms: false });
    serviceRooms(floor, B, g, { seed: 3 });
    sign(B, floorName(BASEMENT) + ' · MECHANICAL', 18.398, 2.3, 17.0, -Math.PI / 2, 0.8, 0.12, { bg: '#2a2c2e' });

    // ---------------- corridors: pipes overhead ----------------
    // chilled water: drops out of the slab, runs the corridor, and goes back up (around the switchgear room)
    pipeRun(B, 'pipe_green', [[13, H, 10.0], [13, H - 0.25, 10.0], [28.6, H - 0.25, 10.0], [28.6, H, 10.0]], 0.07);
    for (const x of [13, 28.6]) pipeCollar(B, 'pipe_green', [x, H, 10.0], [x, H - 0.25, 10.0], 0.07);
    pipeHangers(B, [13, H - 0.25, 10.0], [28.6, H - 0.25, 10.0], 0.07, H, { step: 3, from: 1.5 });
    // heating water, supply over return: from the boiler room headers, through its wall, along the
    // corridors, and up a riser into the slab to the floors above
    const HWS = H - 0.45, HWR = H - 0.75;
    for (const [mat, y] of [['steel_dark', HWS], ['rust', HWR]]) {
      const pts = [[8.6, y, 24.6], [8.6, y, 13.2], [17.4, y, 13.2], [17.4, y, 26.6], [39.5, y, 26.6], [39.5, H, 26.6]];
      pipeRun(B, mat, pts, 0.07);
      pipeCap(B, mat, pts[0], pts[1], 0.07);
      pipeCollar(B, mat, [39.5, H, 26.6], [39.5, y, 26.6], 0.07);
      for (const x of [11.4, 11.6]) pipeCollar(B, mat, [x, y, 13.2], [x === 11.4 ? 8.6 : 17.4, y, 13.2], 0.07);
    }
    pipeTrapeze(B, [11.6, 0, 13.2], [17.4, 0, 13.2], 0.07, [HWS, HWR], H, { step: 2.5, from: 1.2 });
    pipeTrapeze(B, [17.4, 0, 13.2], [17.4, 0, 26.6], 0.07, [HWS, HWR], H, { step: 3, from: 1.5 });
    pipeTrapeze(B, [17.4, 0, 26.6], [39.5, 0, 26.6], 0.07, [HWS, HWR], H, { step: 3, from: 1.5 });
    pipeTrapeze(B, [8.6, 0, 24.6], [8.6, 0, 13.2], 0.07, [HWS, HWR], H, { step: 3, from: 2.5 });
    pipeLabel(B, 'HW SUPPLY', 26, HWS, 26.6, Math.PI, { r: 0.07, color: '#3a3d40', fg: '#eee' });
    pipeLabel(B, 'HW RETURN', 26, HWR, 26.6, Math.PI, { r: 0.07, color: '#5a3a20', fg: '#eee' });
    // sprinkler: the fire pump in the riser room feeds the main; it runs the south corridor with its heads,
    // and up past the core to the riser by the stairwell, which carries on up through the slab to B1
    const SY = H - 0.2;
    pipeRun(B, 'pipe_red', [[46.6, SY, 26.0], [18.25, SY, 26.0], [18.25, SY, 14.6], [18.25, H, 14.6]], 0.08);
    pipeCap(B, 'pipe_red', [46.6, SY, 26.0], [18.25, SY, 26.0], 0.08);
    pipeCollar(B, 'pipe_red', [18.25, H, 14.6], [18.25, SY, 14.6], 0.08);
    pipeHangers(B, [46.6, SY, 26.0], [18.25, SY, 26.0], 0.08, H, { step: 3, from: 1.2 });
    pipeHangers(B, [18.25, SY, 26.0], [18.25, SY, 14.6], 0.08, H, { step: 3, from: 1.5 });
    for (let x = 20.0; x < 46; x += 3) sprinklerHead(B, [x, SY, 26.0], 0.08);
    for (let z = 16.0; z < 25; z += 3) sprinklerHead(B, [18.25, SY, z], 0.08);
    pipeLabel(B, 'SPRINKLER', 24, SY, 26.0, Math.PI, { r: 0.08, color: '#8a1f17', fg: '#eee' });
    pipeLabel(B, 'CHW RETURN', 15, H - 0.25, 10.0, Math.PI, { r: 0.07, color: '#2f4a33', fg: '#eee' });
    P.extinguisher(B, 11.71, 0.9, 16, [-1, 0]);

    // ---------------- electrical ----------------
    // (the last section's right half was never fitted out: a door on an empty cubicle, the bus stubs at its back)
    cubicle(floor, B, g);
    for (let i = 0; i < 3; i++) {
      const x = 2.4 + i * 2.0;
      B.box('painted_metal', x, 0, 1.3, 1.9, 2.2, 0.9);
      B.box('steel_dark', x, 1.3, 1.76, 1.7, 0.02, 0.02);
      for (let k = 0; k < 3; k++) B.cyl('glass_int', x - 0.5 + k * 0.5, 1.6, 1.76, 0.08, 0.08, 0.02, 12, Math.PI / 2);
      B.box(i === 2 ? 'lamp_off_amber' : 'plastic_dark', x + 0.7, 1.9, 1.755, 0.05, 0.05, 0.01);
    }
    g.rasterBox(1.4, 0.8, 9.4, 1.8, 2.2);
    sign(B, 'MAIN SWITCHGEAR · 480V', 5.4, 2.05, 1.758, 0, 1.2, 0.14, { bg: '#c9a227', fg: '#111' }); // (it spans the gap between two cabinets, so it can't be seated on one: 8 mm out from their faces)
    for (const z of [4.5, 7.0]) { B.box('painted_metal', 0.9, 0.8, z, 0.6, 1.5, 1.6); g.rasterBox(0.6, z - 0.8, 1.2, z + 0.8, 2.3); }
    // someone was sleeping down here
    B.box('couch', 8.2, 0, 8.4, 0.8, 0.08, 2.0, 0.15); // (a mattress on the floor: you walk over it; it used to stop you dead, with a box wider than the mattress)
    B.box('fabric_blue', 8.15, 0.08, 8.6, 0.75, 0.05, 1.4, 0.15);
    B.box('plastic_beige', 7.2, 0, 10.6, 0.14, 0.1, 0.14);
    // empty cans: lying ones rest on their side, standing ones on their base
    for (let k = 0; k < 6; k++) { const cx = 6.8 + r() * 0.8, cz = 9.6 + r() * 0.9, lie = r() < 0.4; B.cyl('steel', cx, lie ? 0.04 : 0.055, cz, 0.04, 0.04, 0.11, 8, lie ? Math.PI / 2 : 0, r() * 3); }
    B.box('plastic_dark', 8.05, 0.08, 7.65, 0.18, 0.06, 0.05, 0.6); // dead flashlight, on the end of the mattress
    P.papers(B, 8.5, 9.5, { n: 5, seed: 53, spread: 0.8 });

    // ---------------- maintenance office ----------------
    B.box('desk', 19.7, 0, 1.0, 5.6, 0.92, 0.75); B.box('laminate', 19.7, 0.92, 1.0, 5.7, 0.05, 0.8);
    g.rasterBox(16.8, 0.6, 22.6, 1.4, 0.97);
    // the tool pegboard over the bench: perforated hardboard in a frame, a shadow board with each tool's
    // outline painted on it, the tools hung on pegs in their places, two of them gone
    {
      const SH = 3.7, PX0 = 13.3 + SH, PY0 = 1.2, PW = 5.4, PH = 1.1, PZ = 0.63; // board front face
      const tools = [
        ['saw', 13.75], ['hammer', 14.3], ['hammer', 14.6, 0.85], ['wrench', 14.95, 0.24], ['wrench', 15.1, 0.21], ['wrench', 15.24, 0.18], ['wrench', 15.36, 0.15],
        ['gone', 15.55, 0.16, 'screwdriver'], ['screwdriver', 15.7], ['screwdriver', 15.82], ['screwdriver', 15.94], ['pliers', 16.2], ['pliers', 16.45],
        ['tape', 16.75], ['gone', 17.05, 0.3, 'hammer'], ['clamp', 17.4], ['clamp', 17.7], ['level', 18.15],
      ].map(([k, u, ...o]) => [k, u + SH, ...o]);
      const pxm = 380, cw = Math.round(PW * pxm), ch = Math.round(PH * pxm);
      const board = canvasTex(cw, ch, (c, w, h) => {
        c.fillStyle = '#7a6448'; c.fillRect(0, 0, w, h);
        const rr = mulberry32(141);
        for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${rr() < 0.5 ? '40,28,16' : '160,140,110'},${rr() * 0.08})`; c.fillRect(rr() * w, rr() * h, 2 + rr() * 30, 1 + rr() * 2); }
        // painted outlines of each tool, where it hangs
        c.fillStyle = '#e8e2d2';
        const U = (u) => (u - PX0) * pxm, V = (v) => h - v * pxm;
        for (const t of tools) {
          const kind = t[0] === 'gone' ? t[3] : t[0], u = t[1];
          const sh = { saw: [0.14, 0.42, 0.25], hammer: [0.13, 0.33, 0.55], wrench: [0.05, (t[2] || 0.2) + 0.04, 0.5], screwdriver: [0.035, 0.24, 0.5], pliers: [0.07, 0.2, 0.55], tape: [0.09, 0.09, 0.6], clamp: [0.12, 0.26, 0.5], level: [0.07, 0.6, 0.35] }[kind];
          const vc = kind === 'hammer' && t[0] !== 'gone' && t[2] ? t[2] : sh[2];
          c.fillRect(U(u) - sh[0] / 2 * pxm - 4, V(vc + sh[1] / 2) - 4, sh[0] * pxm + 8, sh[1] * pxm + 8);
        }
        // the holes: a one-inch grid
        c.fillStyle = 'rgba(20,14,8,0.85)';
        for (let y = 10; y < h; y += 9.65) for (let x = 10; x < w; x += 9.65) { c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill(); }
      });
      B.box(new THREE.MeshStandardMaterial({ map: board, roughness: 0.85 }), 16 + SH, PY0, 0.615, PW, PH, 0.03);
      for (const [x, y, w, h] of [[16 + SH, PY0 - 0.02, PW + 0.06, 0.03], [16 + SH, PY0 + PH - 0.01, PW + 0.06, 0.03], [PX0 - 0.015, PY0, 0.03, PH], [PX0 + PW + 0.015, PY0, 0.03, PH]]) B.box('desk_dark', x, y, 0.62, w, h, 0.04);
      const peg = (u, v) => B.cyl('steel', u, PY0 + v, PZ + 0.025, 0.004, 0.004, 0.05, 6, Math.PI / 2);
      for (const t of tools) {
        const [kind, u] = t, y = (v) => PY0 + v;
        if (kind === 'gone') { peg(u, t[3] === 'hammer' ? 0.72 : 0.62); continue; }
        if (kind === 'hammer') {
          const v = t[2] || 0.55;
          B.box('desk', u, y(v - 0.16), PZ + 0.016, 0.028, 0.3, 0.024); B.box('steel_dark', u, y(v + 0.14), PZ + 0.022, 0.13, 0.035, 0.034);
          peg(u - 0.04, v + 0.12); peg(u + 0.04, v + 0.12);
        } else if (kind === 'wrench') {
          const L = t[2];
          B.box('steel', u, y(0.5 - L / 2), PZ + 0.008, 0.02, L, 0.007);
          B.box('steel', u - 0.016, y(0.5 + L / 2 - 0.035), PZ + 0.008, 0.012, 0.045, 0.008); B.box('steel', u + 0.016, y(0.5 + L / 2 - 0.035), PZ + 0.008, 0.012, 0.045, 0.008);
          B.cyl('steel', u, y(0.5 - L / 2 + 0.005), PZ + 0.008, 0.017, 0.017, 0.008, 10, Math.PI / 2);
          peg(u, 0.5 + L / 2 - 0.02);
        } else if (kind === 'screwdriver') {
          B.cyl(u < 15.8 + SH ? 'door_fire' : 'yellow_metal', u, y(0.62), PZ + 0.02, 0.014, 0.012, 0.1, 10);
          B.cyl('steel', u, y(0.5), PZ + 0.02, 0.003, 0.003, 0.14, 6);
          peg(u - 0.02, 0.6); peg(u + 0.02, 0.6);
        } else if (kind === 'pliers') {
          for (const sgn of [-1, 1]) {
            B.box('steel_dark', u + sgn * 0.014, y(0.62), PZ + 0.008, 0.012, 0.06, 0.008, 0, 0, sgn * 0.12);
            B.box('door_fire', u + sgn * 0.022, y(0.47), PZ + 0.009, 0.016, 0.13, 0.012, 0, 0, -sgn * 0.12);
          }
          B.cyl('steel', u, y(0.585), PZ + 0.012, 0.009, 0.009, 0.006, 8, Math.PI / 2);
          peg(u, 0.665);
        } else if (kind === 'tape') {
          B.box('yellow_metal', u, y(0.55), PZ + 0.02, 0.08, 0.08, 0.04); B.box('plastic_dark', u, y(0.57), PZ + 0.041, 0.04, 0.04, 0.002); peg(u, 0.63);
        } else if (kind === 'clamp') {
          B.box('steel_dark', u - 0.05, y(0.4), PZ + 0.01, 0.015, 0.24, 0.012); // bar
          B.box('door_fire', u, y(0.63), PZ + 0.012, 0.1, 0.022, 0.016); B.box('door_fire', u, y(0.43), PZ + 0.012, 0.1, 0.022, 0.016);
          B.box('plastic_dark', u + 0.04, y(0.47), PZ + 0.012, 0.025, 0.1, 0.02);
          peg(u - 0.05, 0.66);
        } else if (kind === 'saw') {
          B.box('steel', u, y(0.06), PZ + 0.004, 0.11, 0.33, 0.002); B.box('desk', u, y(0.39), PZ + 0.01, 0.12, 0.12, 0.022);
          peg(u, 0.47);
        } else if (kind === 'level') {
          B.box('yellow_metal', u, y(0.05), PZ + 0.012, 0.055, 0.6, 0.022); B.box('glass_int', u, y(0.33), PZ + 0.024, 0.03, 0.05, 0.002); peg(u, 0.62);
        }
      }
    }
    for (let k = 0; k < 108; k++) r(); // (keeps the rest of the floor's random dressing as it was)
    P.toolChest(B, g, 23.4, 0.86, R180);
    P.desk(B, g, 25.6, 1.03, R180, { seed: 54, w: 1.6 }); // on the wall, between the tool chest and the files
    P.chair(B, g, 25.75, 1.85, 0.4);
    note(floor, 'b2_memo', 26.05, 0.76, 1.2, { ry: Math.PI + 0.25 });
    P.filing(B, g, 27.6, 0.91, R180, { h: 1.3 });
    P.filing(B, g, 28.02, 0.91, R180, { h: 1.3 }); // side by side, backs to the wall
    P.lockers(B, g, 16.855, 5.75, R270, { n: 3 }); // back to the wall at x 16.6
    lockerHide(floor, B, g, { id: 'b-lockers', x: 16.866, z: 6.6, rot: R270 });
    // key board. The generator room's key is on its own, on a big red tag
    B.box('desk_dark', 29.38, 1.3, 4.5, 0.04, 0.6, 1.0);
    const tags = ['GEN RM', 'ELEC', 'BOILER', 'FUEL STOR', 'BAY', 'CAGES'];
    tags.forEach((tg, i) => {
      const z = 4.15 + (i % 3) * 0.33, y = 1.75 - Math.floor(i / 3) * 0.3;
      B.box('steel', 29.335, y, z, 0.05, 0.008, 0.008);
      if (tg !== 'GEN RM') B.box('yellow_metal', 29.33, y - 0.074, z, 0.005, 0.07, 0.02);
      sign(B, tg, 29.357, y - 0.13, z, -Math.PI / 2, 0.14, 0.03, { bg: '#e6e0cc', fg: '#111', font: 'bold 22px Arial' });
    });
    pickup(floor, {
      id: 'genkey', name: 'Red generator room key', desc: 'Brass. Red tag: GEN RM · ' + floorName(BASEMENT), x: 29.318, y: 1.745, z: 4.15, radius: 0.2,
      build(grp) {
        // a heavier brass key than the rest, on its own big red tag with a white label band, so it stands out
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), M('steel')); ring.rotation.y = Math.PI / 2; grp.add(ring);
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.004, 10), M('yellow_metal')); bow.rotation.z = Math.PI / 2; bow.position.y = -0.022; grp.add(bow);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.036, 0.008), M('yellow_metal')); blade.position.y = -0.05; grp.add(blade);
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.072, 0.04), keyMat('genkey')); tag.position.set(-0.002, -0.056, 0.023); grp.add(tag);
        for (const d of [-1, 1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.07), plateMat('genkey', 0.038, 0.07, 'GEN RM')); f.rotation.y = d * Math.PI / 2; f.position.set(-0.002 + d * 0.0024, -0.056, 0.023); f.userData.flipHeld = true; grp.add(f); }
      },
    });
    P.bin(B, g, 21.5, 6.8);
    P.poster(B, 'safety', 29.395, 1.6, 9.45, 0.5, 0.7, -Math.PI / 2);
    P.whiteboard(B, 18.2, 1.1, 8.38, 0, 2.2, 1.0);

    // ---------------- generator room ----------------
    // its door had no sign, so it read as one more plant-room door; a plate over it on the corridor side
    generatorSet(B, g, H);
    // day tank and gauge
    B.cyl('painted_metal', 44.5, 0.8, 9.5, 0.7, 0.7, 1.6, 18);
    g.rasterBox(43.7, 8.7, 45.3, 10.3, 1.6);
    sign(B, 'DAY TANK · DIESEL', 44.5, 1.3, 8.79, Math.PI, 0.6, 0.1, { bg: '#c9a227', fg: '#111' });
    B.cyl('glass_int', 44.5, 1.0, 8.78, 0.09, 0.09, 0.02, 16, Math.PI / 2);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.075, 0.004), M('door_fire'));
    needle.geometry.translate(0, 0.03, 0);
    needle.position.set(44.5, 1.0, 8.765); needle.rotation.z = 1.2;
    floor.group.add(needle);
    // supply line: day tank -> generator, and the long run out to Fuel Storage
    fuelFeed(B, H);
    pipeRun(B, 'pipe_yellow', [[44.5, 2.7, 9.5], [44.5, 2.95, 9.5], [44.5, 2.95, 11.6], [32.2, 2.95, 11.6], [32.2, 2.95, 12.7]], 0.045);
    pipeLabel(B, 'FUEL SUPPLY ▶ DAY TANK', 38, 2.95, 11.6, Math.PI, { w: 0.9, r: 0.045 });
    // its control cabinet, and starting it (genpanel.js)
    const gen = controlCabinet(floor, B, g, needle);
    // transfer switch cabinet and conduit
    B.box('painted_metal', 31, 0.4, 0.95, 1.6, 1.9, 0.7); g.rasterBox(30.2, 0.6, 31.8, 1.3, 2.3);
    sign(B, 'AUTOMATIC TRANSFER SWITCH', 31, 2.05, 1.31, 0, 1.0, 0.1, { bg: '#c9a227', fg: '#111' });
    pipeRun(B, 'steel_dark', [[31.6, 2.3, 0.9], [31.6, H - 0.15, 0.9], [29.6, H - 0.15, 0.9]], 0.05);

    // ---------------- air handlers (open area east of core): they push the air for the lobby and the floors above, cooled
    // by the chilled water that comes to them from the cooling plant ----------------
    for (const [x, z, w, d] of [[33.4, 17.0, 3.0, 1.8], [36.6, 21.0, 3.4, 1.6]]) {
      // (the first one's filter section stands empty: a hollow bay with its access door)
      const bay = x < 35 ? w / 3 : 0;
      B.box('painted_metal', x - bay / 2, 0, z, w - bay, 1.9, d);
      if (bay) filterBay(floor, B, g, x + w / 3, z, bay, d);
      B.box('steel_dark', x, 0, z, w + 0.04, 0.1, d + 0.04); // its base rail
      // sections bolted together: fan, coil, filters. A door into each, with two latches; the filters' end is a louvre
      for (const q of [-1, 1]) {
        const f = z + q * d / 2;
        for (const e of [-1, 0, 1]) { if (bay && e === 1 && q === 1) continue; const cx = x + e * w / 3; B.box('steel_dark', cx + w / 6, 0.1, f, 0.014, 1.8, 0.012); if (e === -1) B.box('steel_dark', cx - w / 6, 0.1, f, 0.014, 1.8, 0.012); B.box('steel_dark', cx, 0.28, f, w / 3 - 0.2, 0.012, 0.008); B.box('steel_dark', cx, 1.42, f, w / 3 - 0.2, 0.012, 0.008);
          for (const e2 of [-1, 1]) B.box('steel_dark', cx + e2 * (w / 6 - 0.1), 0.28, f, 0.012, 1.15, 0.008); for (const yy of [0.5, 1.15]) B.box('steel', cx + w / 6 - 0.17, yy, f + q * 0.015, 0.025, 0.12, 0.03); }
        B.box('steel_dark', x, 1.89, f, w, 0.02, 0.012);
      }
      for (let k = 0; k < 11; k++) B.box('steel_dark', x + w / 2 + 0.006, 0.3 + k * 0.13, z, 0.012, 0.05, d - 0.3);
      // the supply duct, up into the slab
      B.box('steel', x - w / 3, 1.9, z, 0.9, H - 1.9, 0.6); for (const yy of [1.9, 2.6, H - 0.05]) B.box('steel_dark', x - w / 3, yy, z, 0.96, 0.05, 0.66);
      g.rasterBox(x - w / 3 - 0.45, z - 0.3, x - w / 3 + 0.45, z + 0.3, H);
      g.rasterBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.9);
    }
    sign(B, 'AIR HANDLER 1', 33.4, 1.55, 16.09, Math.PI, 0.6, 0.1, { bg: '#e6e0cc', fg: '#111' }); sign(B, 'AIR HANDLER 2', 36.6, 1.55, 20.19, Math.PI, 0.6, 0.1, { bg: '#e6e0cc', fg: '#111' });
    // chilled water supply and return risers, up into the slab
    pipeRun(B, 'pipe_green', [[31.9, 1.4, 17.0], [30.4, 1.4, 17.0], [30.4, H - 0.6, 17.0], [30.4, H - 0.6, 13.0], [30.4, H, 13.0]], 0.09);
    pipeRun(B, 'pipe_green', [[38.3, 1.2, 21.0], [39.4, 1.2, 21.0], [39.4, H - 0.6, 21.0], [39.4, H - 0.6, 13.0], [39.4, H, 13.0]], 0.09);
    for (const x of [30.4, 39.4]) { pipeCollar(B, 'pipe_green', [x, H, 13.0], [x, H - 0.6, 13.0], 0.09); pipeHangers(B, [x, H - 0.6, 21.0 - (x === 30.4 ? 4 : 0)], [x, H - 0.6, 13.0], 0.09, H, { step: 2.5, from: 1.2 }); }
    pipeValve(B, 'pipe_green', [30.4, 2.0, 17.0], [30.4, H - 0.6, 17.0], 0.09, [1, 0, 0]);
    pipeValve(B, 'pipe_green', [39.4, 2.0, 21.0], [39.4, H - 0.6, 21.0], 0.09, [-1, 0, 0]);
    // the fuel line: through the generator room wall, down the plant, into Fuel Storage
    pipeRun(B, 'pipe_yellow', [[32.2, 2.95, 12.7], [32.2, 2.95, 14.5], [39.9, 2.95, 14.5], [40.3, 2.95, 14.5]], 0.045);
    pipeLabel(B, '◀ FUEL SUPPLY', 36, 2.95, 14.5, 0, { w: 0.7, r: 0.045 });
    // a steel sleeve wherever it goes through a wall, both sides, so it reads as one pipe from room to room
    for (const [p, q] of [[[32.2, 2.95, 12.4], [32.2, 2.95, 11.6]], [[32.2, 2.95, 12.6], [32.2, 2.95, 14.5]], [[40.4, 2.95, 14.5], [39, 2.95, 14.5]], [[40.6, 2.95, 14.5], [42, 2.95, 14.5]]]) pipeCollar(B, 'steel_dark', p, q, 0.05);
    for (let x = 33; x < 40; x += 2.5) B.box('steel_dark', x, 3.0, 14.5, 0.04, H - 3.0, 0.04);
    P.ladder(B, g, 38.8, 16.2, 0.4);

    // ---------------- fuel storage ----------------
    // the tank lies along the back wall, broadside to you as you come in, with the whole front of the room clear (it used to lie across
    // it, its end almost against the door wall, and the valve was down that gap: "cramped", the user, Dec 2026)
    const TX = 46.3, TZ = 15.1, TR = 0.85; // its middle; 2.2 m each way from there, and 25 cm off the wall behind
    B.cyl('painted_metal', TX, 0.95, TZ, TR, TR, 4.4, 48, Math.PI / 2);
    for (const z of [TZ - 1.5, TZ + 1.5]) B.box('steel_dark', TX, 0, z, 1.4, 0.3, 0.2);
    g.rasterBox(TX - TR, TZ - 2.2, 47.4, TZ + 2.2, 1.8);
    sign(B, 'DIESEL · 2000 GAL', TX - TR - 0.02, 1.0, TZ + 1.05, -Math.PI / 2, 0.9, 0.14, { bg: '#c9a227', fg: '#111' });
    // the supply line comes through the wall over the door, crosses straight over the room, and comes down in front of the tank and
    // into its side. The valve is on the drop, in the open, its wheel facing you as you come in
    const VX = 44.9, VZ = 14.5, VY = 1.25;
    pipeRun(B, 'pipe_yellow', [[40.3, 2.95, VZ], [VX, 2.95, VZ], [VX, 0.95, VZ], [TX - TR + 0.12, 0.95, VZ]], 0.045);
    pipeHangers(B, [40.6, 2.95, VZ], [VX, 2.95, VZ], 0.045, H, { step: 2, from: 1.2 });
    pipeCollar(B, 'pipe_yellow', [TX - TR - 0.01, 0.95, VZ], [VX, 0.95, VZ], 0.045);
    B.box('steel_dark', VX, 0, VZ, 0.05, 0.9, 0.05); B.box('steel_dark', VX, 0, VZ, 0.18, 0.015, 0.18); // the stand under its elbow
    g.rasterBox(VX - 0.1, VZ - 0.1, TX - TR, VZ + 0.1, 1.4);
    // the fill line: up out of the tank, south through the riser room, over the corridor, into the service bay, where a tank van
    // parks and couples on (bay.js). Bare steel, not yellow: the yellow one is the supply to the generator
    const FY = H - 0.45, FZ = TZ + 1.6;
    pipeRun(B, 'steel_dark', [[TX, 1.75, FZ], [TX, FY, FZ], [43.4, FY, FZ], [43.4, FY, 28.9], [46.4, FY, 28.9], [46.4, 1.05, 28.9]], 0.05);
    pipeCollar(B, 'steel_dark', [TX, 1.8, FZ], [TX, FY, FZ], 0.05);
    for (const [z, to] of [[18.4, 16.8], [18.6, 24], [24.4, 19], [24.6, 28], [28.4, 25], [28.6, 28.9]]) pipeCollar(B, 'steel_dark', [43.4, FY, z], [43.4, FY, to], 0.05);
    pipeHangers(B, [43.4, FY, 18.8], [43.4, FY, 28.2], 0.05, H, { step: 2.8, from: 1.0 });
    pipeHangers(B, [TX, FY, FZ], [43.4, FY, FZ], 0.05, H, { step: 2.8, from: 1.4 });
    // valve wheel on the supply line: the body on the drop, the stem out toward the door, the wheel on its end
    const WX = VX - 0.2;
    const mount = new THREE.Group(), wheel = new THREE.Group(); mount.position.set(WX, VY, VZ); mount.rotation.y = -Math.PI / 2; mount.add(wheel); // (the floor's group sits at the floor's height)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.017, 10, 40), M('pipe_red')); wheel.add(rim);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), M('pipe_red')); sp.rotation.z = (k / 3) * Math.PI; wheel.add(sp); }
    floor.group.add(mount);
    B.box('pipe_yellow', VX, VY - 0.1, VZ, 0.12, 0.2, 0.16);
    B.cyl('steel', VX - 0.125, VY, VZ, 0.015, 0.015, 0.15, 8, 0, 0, Math.PI / 2); // stem out to the wheel
    sign(B, 'FUEL SUPPLY VALVE · NORMALLY OPEN', TX - TR - 0.02, 1.0, TZ + 0.12, -Math.PI / 2, 0.55, 0.06, { bg: '#e6e0cc', fg: '#111', font: 'bold 18px Arial' });
    B.box('steel_dark', VX - 0.05, VY - 0.27, VZ + 0.115, 0.02, 0.18, 0.07); // tag, wired to the valve body
    let turnS = 0;
    keep('b2.valve', { save: () => null, load() {}, after: () => { if (G.flag('fuelValve')) wheel.rotation.z = Math.PI * 3; } });
    floor.interact({
      pos: new THREE.Vector3(WX, floor.y + VY, VZ), radius: 0.3, reach: 1.9, verb: 'Turn the valve',
      enabled: () => !G.flag('fuelValve'),
      hold: 2.4,
      onHoldStart() { turnS = 0; },
      onHold(k, dt) {
        wheel.rotation.z = k * Math.PI * 3;
        turnS -= dt;
        if (turnS <= 0) { turnS = 0.45; G.audio.play('valve', { pos: { x: VX, y: floor.y + VY, z: VZ }, dur: 0.4 }); }
      },
      onHoldCancel() { tween(0.3, (k) => { wheel.rotation.z *= 0.85; }); },
      use() {
        G.setFlag('fuelValve');
        wheel.rotation.z = Math.PI * 3;
        // fuel moves: gurgle runs along the pipe toward the generator, and the lines knock all the way up the building
        G.noise(VX, floor.y, VZ, 22, 'pipes');
        const pts = [[VX, 2.4, VZ], [36, 2.9, 14.5], [32.2, 2.9, 13], [38, 2.9, 11.6], [44.5, 2.5, 9.5]];
        pts.forEach((q, i) => G.audio.play('gurgle', { pos: { x: q[0], y: floor.y + q[1], z: q[2] }, dur: 2.2, delay: i * 1.1, vol: 0.9 - i * 0.1 }));
      },
    });

    // ---------------- riser room ----------------
    // the fire pump on its skid, with the city water coming up through the floor into it; its discharge
    // climbs to the riser, which turns out through the room's wall to the sprinkler main
    B.box('steel_dark', 46.0, 0, 19.6, 1.6, 0.15, 0.9);
    B.cyl('painted_metal', 45.65, 0.62, 19.6, 0.24, 0.24, 0.7, 16, 0, 0, Math.PI / 2); // motor
    B.cyl('pipe_red', 46.35, 0.55, 19.6, 0.3, 0.3, 0.32, 18, 0, 0, Math.PI / 2); // volute
    B.box('steel_dark', 45.65, 0.15, 19.6, 0.5, 0.25, 0.4); B.box('steel_dark', 46.35, 0.15, 19.6, 0.3, 0.12, 0.4);
    g.rasterBox(45.2, 19.15, 46.8, 20.05, 0.9);
    pipeRun(B, 'pipe_red', [[46.35, 0, 20.4], [46.35, 0.55, 20.4], [46.35, 0.55, 19.9]], 0.08); // suction
    pipeCollar(B, 'pipe_red', [46.35, 0, 20.4], [46.35, 0.55, 20.4], 0.08);
    pipeRun(B, 'pipe_red', [[46.35, 0.85, 19.6], [46.35, 1.3, 19.6], [46.35, 1.3, 21], [44, 1.3, 21]], 0.07); // discharge
    pipeValve(B, 'pipe_red', [46.35, 1.3, 20.3], [46.35, 1.3, 21], 0.07, [1, 0, 0], 'pipe_red');
    pipeRun(B, 'pipe_red', [[44, 0, 21], [44, SY, 21], [44, SY, 26.0]], 0.11);
    pipeCollar(B, 'pipe_red', [44, 0, 21], [44, SY, 21], 0.11);
    for (const z of [24.4, 24.6]) pipeCollar(B, 'pipe_red', [44, SY, z], [44, SY, z === 24.4 ? 21 : 26.0], 0.11);
    B.cyl('pipe_red', 44, 1.3, 21, 0.16, 0.16, 0.25, 12);
    pipeFlange(B, 'pipe_red', [44, 0.5, 21], [44, SY, 21], 0.11);
    pipeValve(B, 'pipe_red', [44, 2.0, 21], [44, SY, 21], 0.11, [-1, 0, 0], 'pipe_red');
    B.box('door_fire', 42, 0.8, 24.275, 0.9, 1.1, 0.25); g.rasterBox(41.55, 24.15, 42.45, 24.4, 1.9);
    sign(B, 'FIRE PUMP CONTROLLER', 42, 2.05, 24.398, Math.PI, 0.7, 0.1, { bg: '#5a1510', fg: '#eee' });
    g.rasterBox(43.8, 20.8, 44.2, 21.2, H);
    P.extinguisher(B, 47.3, 0.9, 23.2, [1, 0]);

    // ---------------- boiler room ----------------
    // two fire-tube boilers. Each has its flue up from the back into one breeching, which goes up through
    // the slab as the chimney; its supply leaves the top through a valve to the supply header, and its
    // return comes down from the return header through a valve and the circulator pump into its front.
    // The headers run out through the wall, and an expansion tank hangs off the return.
    const BF = 4.05, BY = H - 0.55;
    for (const z of [17, 23.5]) {
      B.cyl('painted_metal', 5.0, 1.15, z, 1.15, 1.15, 2.3, 20, 0, 0, Math.PI / 2);
      B.box('steel_dark', 5.0, 0, z, 3.6, 0.15, 1.6);
      g.rasterBox(3.0, z - 1.2, 7.0, z + 1.2, 2.3);
      // flue
      pipeRun(B, 'rust', [[BF, 2.1, z], [BF, BY, z]], 0.14);
      pipeHelpCyl(B, 'rust', [BF, 2.15, z], [BF, 2.38, z], 0.19, 14); // the boiler's flue collar
      pipeFlange(B, 'rust', [BF, 2.9, z], [BF, BY, z], 0.14);
      // supply: up out of the top, over, and down into the header from above
      const zs = z + 0.35, zr = z - 0.35;
      pipeRun(B, 'steel_dark', [[5.6, 2.1, zs], [5.6, H - 0.25, zs], [8.6, H - 0.25, zs], [8.6, HWS, zs]], 0.07);
      pipeValve(B, 'steel_dark', [7.1, H - 0.25, zs], [8.6, H - 0.25, zs], 0.07, [0, -1, 0]);
      pipeHangers(B, [5.6, H - 0.25, zs], [8.6, H - 0.25, zs], 0.07, H, { step: 1.5, from: 0.6 });
      // return: down from the header, through its valve and pump, into the boiler's front low down
      pipeRun(B, 'rust', [[8.6, HWR, zr], [8.6, 0.6, zr], [6.1, 0.6, zr]], 0.07);
      pipeValve(B, 'rust', [8.6, 1.95, zr], [8.6, 0.6, zr], 0.07, [1, 0, 0]);
      pipeHelpCyl(B, 'rust', [8.6, 1.05, zr], [8.6, 1.45, zr], 0.11, 14); // inline circulator
      pipeHelpCyl(B, 'pipe_green', [8.6, 1.25, zr], [8.95, 1.25, zr], 0.09, 14); // its motor
      pipeHelpCyl(B, 'steel_dark', [8.95, 1.25, zr], [8.99, 1.25, zr], 0.07, 12);
      for (const yy of [1.05, 1.45]) pipeFlange(B, 'rust', [8.6, yy, zr], [8.6, 0.6, zr], 0.07);
      B.box('steel_dark', 8.6, 0, zr, 0.24, 0.6, 0.06); // pipe stand under the return elbow
      g.rasterBox(8.4, zr - 0.15, 9.1, zr + 0.15, 2.4);
    }
    // the breeching, end caps, and the chimney up through the slab
    pipeRun(B, 'rust', [[BF, BY, 16.6], [BF, BY, 23.9]], 0.2);
    pipeCap(B, 'rust', [BF, BY, 16.6], [BF, BY, 23.9], 0.2);
    pipeCap(B, 'rust', [BF, BY, 23.9], [BF, BY, 16.6], 0.2);
    pipeRun(B, 'rust', [[BF, BY, 20.25], [BF, H, 20.25]], 0.22);
    B.sphere('rust', BF, BY, 20.25, 0.24);
    pipeCollar(B, 'rust', [BF, H, 20.25], [BF, BY, 20.25], 0.22);
    pipeHangers(B, [BF, BY, 16.6], [BF, BY, 23.9], 0.2, H, { step: 2.4, from: 1.2 });
    // the water treatment cupboard, by the door
    cupboardHide(floor, B, g, { id: 'b-boiler', x: 11.1, z: 14.6, rot: R90 });
    // expansion tank hung off the return header's end
    pipeRun(B, 'rust', [[8.6, HWR, 24.3], [8.6, HWR - 0.3, 24.3]], 0.03);
    pipeHelpCyl(B, 'painted_metal', [8.6, HWR - 0.3, 24.3], [8.6, HWR - 0.95, 24.3], 0.2, 16);
    for (const s of [-1, 1]) B.box('steel_dark', 8.6 + s * 0.215, HWR - 0.85, 24.3, 0.012, H - HWR + 0.85, 0.03);
    B.box('steel_dark', 8.6, HWR - 0.97, 24.3, 0.45, 0.02, 0.05);
    sign(B, 'EXPANSION TANK', 8.6, HWR - 0.6, 24.095, Math.PI, 0.28, 0.06, { bg: '#e6e0cc', fg: '#111' });
    // a condenser line runs along the west wall, through the room from wall to wall
    pipeRun(B, 'pipe_green', [[2.0, H - 0.4, 12.6], [2.0, H - 0.4, 26.4]], 0.08);
    for (const z of [12.6, 26.4]) pipeCollar(B, 'pipe_green', [2.0, H - 0.4, z], [2.0, H - 0.4, 20], 0.08);
    pipeHangers(B, [2.0, H - 0.4, 12.6], [2.0, H - 0.4, 26.4], 0.08, H, { step: 3, from: 1.4 });
    P.ladder(B, g, 1.8, 20.5, 1.2);
    sign(B, 'BOILER 1', 5.0, 1.15, 15.847, Math.PI, 0.4, 0.1, { bg: '#e6e0cc', fg: '#111' });
    sign(B, 'BOILER 2', 5.0, 1.15, 22.347, Math.PI, 0.4, 0.1, { bg: '#e6e0cc', fg: '#111' });

    // ---------------- storage cages ----------------
    const cage = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0);
      B.box('chainlink_b', (x0 + x1) / 2, 0, (z0 + z1) / 2, Math.max(w, 0.01), 2.4, Math.max(d, 0.01), 0, 0, 0, 0.4);
      B.box('steel_dark', (x0 + x1) / 2, 2.4, (z0 + z1) / 2, Math.max(w, 0.04), 0.04, Math.max(d, 0.04));
      g.rasterBox(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, 2.4, { occ: false });
    };
    for (const x of [12.0, 15.2, 18.4, 21.6, 24.8, 28.0]) cage(x, 31.8, x, 34.4);
    for (const [a, b] of [[12.0, 13.0], [14.2, 16.2], [17.4, 19.4], [20.6, 22.6], [23.8, 25.8], [27.0, 28.0]]) cage(a, 31.8, b, 31.8);
    const fill = mulberry32(58);
    for (const x of [13.6, 16.8, 20.0, 23.2, 26.4]) {
      P.boxes(B, g, x, 33.4, { n: 2 + Math.floor(fill() * 4), seed: x | 0, spread: 0.8 });
      if (fill() < 0.5) { P.chair(B, g, x + 1.2, 34.0, (fill() - 0.5) * 0.4); }
    }
    B.box('plastic_gray', 26.4, 0, 33.6, 1.0, 1.4, 0.5); // fake tree box
    sign(B, 'HOLIDAY', 26.4, 1.1, 33.34, Math.PI, 0.3, 0.08, { bg: '#e6e0cc', fg: '#8a1a10' });
    P.boxes(B, g, 15.8, 28.85, { n: 3, seed: 59, spread: 0.6 });
    P.stackShelf(B, g, 25.5, 28.9, R0, { len: 4, h: 1.9, d: 0.6, seed: 60 });

    // ---------------- the leak in the corridor ----------------
    // a coupling on the heating return has let go a little: a crusted, dark ring round the joint, a stain run
    // down the pipe's underside, and a drop forming under it every couple of seconds that falls into the
    // puddle it has made on the floor. The drip you hear is that drop, from there
    {
      const HWR = H - 0.75, r = 0.07, y0 = HWR - r * 1.32 - 0.006; // the drop hangs off the coupling's underside
      pipeHelpCyl(B, 'rust', [LEAK.x - 0.06, HWR, LEAK.z], [LEAK.x + 0.06, HWR, LEAK.z], r * 1.32, 16);
      for (const sx of [-1, 1]) pipeHelpCyl(B, 'steel_dark', [LEAK.x + sx * 0.06, HWR, LEAK.z], [LEAK.x + sx * 0.068, HWR, LEAK.z], r * 1.4, 16);
      const crust = new THREE.MeshStandardMaterial({ color: 0x3b2614, roughness: 0.95 });
      B.box(crust, LEAK.x, HWR - r * 1.32 - 0.004, LEAK.z, 0.16, 0.006, 0.05); // the wet crust under the joint
      B.box(crust, LEAK.x + 0.16, HWR - r - 0.002, LEAK.z, 0.3, 0.004, 0.035); // the stain run along the underside
      corridorPuddle = makePuddle(floor.group, { x: LEAK.x + 0.25, y: 0, z: LEAK.z + 0.1, rx: 1.35, rz: 0.85, seed: 22, satellites: 3, drips: true });
      floor.leakPuddle = corridorPuddle; // (for the tests)
      const dropMat = new THREE.MeshStandardMaterial({ color: 0x9aa8aa, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 });
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), dropMat);
      drop.userData.fx = true; drop.visible = false; floor.group.add(drop);
      // the splash: a bead thrown back up out of the middle and a few smaller ones round it, back in the water within a fifth of a second
      const SPL = 5, bits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0035, 8, 6), dropMat, SPL), bm = new THREE.Matrix4(), bit = [];
      bits.userData.fx = true; bits.visible = false; bits.frustumCulled = false; floor.group.add(bits);
      const splash = () => {
        bit.length = 0; const a0 = Math.random() * 6.28;
        for (let i = 0; i < SPL; i++) { const a = a0 + i * 1.57 + Math.random() * 0.8, v = i ? 0.16 + Math.random() * 0.16 : 0.02; bit.push({ x: land.x, y: land.y, z: land.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: i ? 0.45 + Math.random() * 0.4 : 0.95, s: i ? 0.55 + Math.random() * 0.4 : 1.25 }); }
        bits.visible = true;
      };
      const st = { t: 0, next: 1.5, fall: -1 };
      const land = { x: LEAK.x, y: 0.006, z: LEAK.z }; // in the floor's group; the sound wants it in the world
      floor.updaters.push((dt) => {
        const here = G.player.zone && G.player.zone.floor === floor;
        // forming: the drop swells under the joint, a little longer as it gets heavy
        if (st.fall < 0) {
          st.t += dt;
          const k = Math.min(1, st.t / st.next);
          drop.visible = here && k > 0.25;
          drop.position.set(LEAK.x, y0 - 0.009 * k * 1.4, LEAK.z);
          drop.scale.set(0.5 + 0.5 * k, 0.5 + 0.9 * k, 0.5 + 0.5 * k);
          if (k >= 1) { st.fall = 0; st.v = 0; }
        } else {
          // falling: 2.6 m, about seven tenths of a second
          st.v += 9.8 * dt; drop.position.y -= st.v * dt; drop.scale.set(0.8, 1.5, 0.8);
          if (drop.position.y <= land.y) {
            st.fall = -1; st.t = 0; st.next = 1.4 + Math.random() * 2.2; drop.visible = false;
            if (here) { G.audio.play('drip', { pos: { x: land.x, y: floor.y + land.y, z: land.z }, vol: 1.1, rev: 1.2 }); corridorPuddle.drop(land.x, land.z); splash(); }
          }
        }
        // the waves it sends out over the water, and the splash
        corridorPuddle.update(dt);
        if (bits.visible) {
          let up = 0;
          bit.forEach((b, i) => {
            b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
            const on = b.y >= land.y || b.vy > 0; if (on) up++;
            bits.setMatrixAt(i, bm.makeScale(on ? b.s : 0, on ? b.s : 0, on ? b.s : 0).setPosition(b.x, b.y, b.z));
          });
          bits.instanceMatrix.needsUpdate = true; bits.visible = up > 0;
        }
      });
    }

    // ---------------- what you hear down here, from where it is ----------------
    // the transformer in the electrical room
    // and the transfer switch humming once there's power, and the generator, loud in its room and muffled
    // through the walls (it used to come through them at full strength and carry up to B1)
    {
      const loops = {};
      const lv = { xfmr: 0, ats: 0 };
      floor.updaters.push((dt) => {
        if (!G.audio || !G.audio.ok) return;
        const p = G.player, here = p.zone && p.zone.floor === floor, L = Math.round(p.pos.y / 4);
        const inRoom = (x0, z0, x1, z1) => p.pos.x > x0 && p.pos.x < x1 && p.pos.z > z0 && p.pos.z < z1;
        const pw = G.flag('power');
        if (here && !loops.xfmr) {
          loops.xfmr = G.audio.loop('hum', { x: 24.3, y: floor.y + 0.8, z: 18.2 }, 0);
          loops.ats = G.audio.loop('hum', { x: 31, y: floor.y + 1.4, z: 1.1 }, 0);
        }
        if (!loops.xfmr) return;
        const inElec = inRoom(22.5, 17.5, 25.5, 23.5), inGen = inRoom(29, 0, 47, 12);
        const tgt = {
          xfmr: here && pw ? (inElec ? 0.5 : 0.18) : 0, ats: here && pw ? (inGen ? 0.35 : 0.1) : 0,
        };
        for (const k in tgt) if (Math.abs(tgt[k] - lv[k]) > 1e-3) { lv[k] = tgt[k]; loops[k].set(tgt[k], 0.5); }
        loops.xfmr.occl(inElec ? 0 : 0.75); loops.ats.occl(inGen ? 0 : 0.75);
        const gl = floor.genLoop;
        if (gl) {
          // (from the stairwell on this level it's behind its door, from the lobby through the slab)
          const v = here ? (inGen ? 1.4 : 0.9) : L === BASEMENT ? 0.6 : L === 0 ? 0.25 : 0, o = here ? (inGen ? 0 : 0.7) : L === BASEMENT ? 0.85 : 0.92;
          if (gl.lastV !== v) { gl.lastV = v; gl.set(v, 0.6); }
          if (gl.lastO !== o) { gl.lastO = o; gl.occl(o); }
        }
      });
    }

    // ---------------- the service bay, and the office where you start ----------------
    buildBay(floor, B, g);

    cornerMarks(floor, B, g);
    b2North(floor, B, g);

    // ---------------- lights ----------------
    // (the stair door's exit sign and glow come from coreDressing; the lone green glows are gone)
    powerTroffers(floor, B, [[20, 10.5], [15, 15], [15, 25.5], [26, 25.5], [35, 25.5, 'dying'], [35, 16], [22, 4], [6, 6], [38, 8.5], [5, 20], [5, 30], [20, 30.5], [44, 15]], { dist: 7, intensity: 1.0, rows: { x0: 12, z0: 0, x1: 34, z1: 34, s: 4 } });
    emergency(floor, B, 30.2, 2.6, 10.8, -Math.PI / 2, { dist: 7 });
    emergency(floor, B, 19.0, 2.6, 24.5, Math.PI, { dist: 7, flicker: 'dying' });
    floor.troffers(12, 0, 46, 34, { sx: 4, sz: 4, avoid: (x, z) => x > 29 || (x > 17 && x < 30 && z > 12 && z < 24) });
  },
};
