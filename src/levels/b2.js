// B2: mechanical. The generator won't run until fuel reaches it; the fuel valve is in a room
// that was locked from the inside. The pipe overhead shows the way.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { note, pickup, sign, pipeLabel, tween, wait } from '../game/things.js';
import { coreDressing, serviceRooms, emergency, powerTroffers, exitFixture, screen, climb, pipeRun, pipeCap, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeTrapeze, pipeHelpCyl, sprinklerHead } from './common.js';
import { mulberry32, clamp, damp, easeOut } from '../util.js';
import { b2North } from './b2north.js';
import { makePuddle } from '../world/puddle.js';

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

// the pump room is flooded wall to wall. Out in the corridor there's only a puddle, under a leaking joint in the
// heating return overhead (it used to be a second sheet of water, a sharp-edged rectangle the length of the corridor)
const FLOOD = [[29.6, 28.6, 46.5, 35]];
const inFlood = (x, z) => FLOOD.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
const LEAK = { x: 37.85, z: 26.6 };
let corridorPuddle = null;

export const b2 = {
  // the basement runs 16 m out under the front plaza (see b2north.js)
  map: { w: 48, h: 52, z0: -16 }, foot: [[0.4, -15.6, 47.6, 35.6]],
  level: -2, name: 'B2', H: 3.4, reverb: 'garage', wet: 0.4, noWindows: true,
  walls: ['wall_conc', 'wall_base', 'wall_rest', 'wall_core'],
  floors: ['fl_conc', 'fl_conc_wet', 'fl_tile', 'fl_lino'],
  surf: ['conc', 'wet', 'tile', 'conc'],
  ceils: ['ce_conc', 'ce_tile_dirty'],
  regions: [
    [17, 1, 28, 7, { wall: 1, floor: 3, ceil: 1 }],
    [23, 18, 28, 22, { wall: 1, floor: 0 }],
    [11, 13, 17, 27, { wall: 3 }],
    [13, 9, 28, 12, { wall: 3 }],
    [29, 28, 47, 35, { floor: 1 }],
  ],
  surface(x, z) { if (inFlood(x, z)) return 'water'; return (corridorPuddle && corridorPuddle.at(x, z)) || null; },
  skipCeil: (x, z) => x === 46 && z === 15,
  // the room tone only. What else you hear down here comes from where it is: the water in the pump room, the
  // drip in the corridor, the transformer and the transfer switch once there's power, the generator. (There used
  // to be a hiss everywhere on the floor, a band of noise standing in for the water, which read as static)
  amb: () => ({ room: 0.3, water: 0, hum: G.flag('power') ? 0.006 : 0 }),
  draw(m) {
    m.perimeter('#');
    m.core(-2);
    m.rect(0, 0, 12, 12); m.set(12, 10, 't'); m.set(12, 4, 'x');
    m.rect(16, 0, 29, 8); m.set(20, 8, 'r'); // the office, and a hall past its west end to the tunnels
    m.rect(29, 0, 47, 12); m.set(29, 10, 'g'); m.set(34, 12, 'h');
    m.rect(40, 12, 47, 18); m.set(40, 15, 'u');
    m.rect(40, 18, 47, 24); m.set(40, 21, 'i');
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
    m.rect(29, 28, 47, 35); m.set(38, 28, 'm');
    // doors in walls two rooms share go in after both are drawn, or the second room's wall covers them (the boiler
    // room's door to the cages was lost that way until now)
    for (const [x, z] of [[18, -10], [24, -13], [28, -10], [33, -13], [29, 30]]) m.set(x, z, 'a');
    m.set(11, 30, 'w');
  },
  doors: {
    a: { kind: 'steel' }, b: { kind: 'steel', lite: true },
    c: { kind: 'steel', lock: { type: 'oneway', side: 1 }, name: 'genback' }, // out of the generator room only
    t: { kind: 'steel' }, x: { kind: 'steel' }, r: {},
    g: { kind: 'steel', lock: { type: 'key', id: 'genkey' }, name: 'gen' },
    h: { kind: 'steel', lock: { type: 'oneway', side: -1 } },
    u: { kind: 'steel', lock: { type: 'oneway', side: 1 }, name: 'fuel' },
    i: { kind: 'steel' }, y: { kind: 'steel' }, w: { kind: 'steel' }, z: { kind: 'steel', lite: true }, n: { kind: 'steel' }, m: { kind: 'steel' },
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(22);
    coreDressing(floor, B, g, { seed: 3, restrooms: false });
    serviceRooms(floor, B, g, { seed: 3 });
    sign(B, 'B2 · MECHANICAL', 18.398, 2.3, 17.0, -Math.PI / 2, 0.8, 0.12, { bg: '#2a2c2e' });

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
    P.papers(B, 15, 18, { n: 3, seed: 51, spread: 2 });
    B.box('cardboard', 13.6, 0, 22, 0.6, 0.45, 0.5, 0.2); B.box('cardboard', 13.5, 0.45, 22.05, 0.5, 0.35, 0.45, -0.1);
    g.rasterBox(13.2, 21.65, 14.0, 22.35, 0.8, { occ: false });
    P.bucket(B, g, 16.6, 13.6);
    B.box('yellow_metal', 16.8, 0, 24.6, 0.5, 0.9, 0.4); g.rasterBox(16.5, 24.35, 17.1, 24.85, 0.9, { occ: false }); // mop cart
    P.extinguisher(B, 11.71, 0.9, 16, [-1, 0]);

    // ---------------- electrical ----------------
    for (let i = 0; i < 4; i++) {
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
    P.boxes(B, g, 9.8, 10.8, { n: 3, seed: 52, spread: 0.5 });
    B.box('plastic_dark', 8.05, 0.08, 7.65, 0.18, 0.06, 0.05, 0.6); // dead flashlight, on the end of the mattress
    P.papers(B, 8.5, 9.5, { n: 5, seed: 53, spread: 0.8 });
    note(floor, 'b2_camp', 8.0, 0.13, 9.1, { ry: 0.5 });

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
    P.desk(B, g, 25.6, 3.2, R0, { seed: 54, w: 1.6 });
    P.chair(B, g, 25.5, 2.4, Math.PI + 0.5);
    note(floor, 'b2_memo', 25.3, 0.76, 3.1, { ry: 0.25 });
    note(floor, 'b2_dave', 25.42, 1.05, 3.33, { flat: false, ry: Math.PI });
    P.filing(B, g, 27.6, 0.91, R180, { h: 1.3 });
    P.filing(B, g, 28.02, 0.91, R180, { h: 1.3 }); // side by side, backs to the wall
    P.lockers(B, g, 16.855, 6.0, R270, { n: 4 }); // back to the wall at x 16.6
    // key board: one empty hook labelled FUEL STOR
    B.box('desk_dark', 29.38, 1.3, 4.5, 0.04, 0.6, 1.0);
    const tags = ['GEN RM', 'ELEC', 'BOILER', 'FUEL STOR', 'PUMP', 'CAGES'];
    tags.forEach((tg, i) => {
      const z = 4.15 + (i % 3) * 0.33, y = 1.75 - Math.floor(i / 3) * 0.3;
      B.box('steel', 29.335, y, z, 0.05, 0.008, 0.008);
      if (tg !== 'FUEL STOR' && tg !== 'GEN RM') B.box('yellow_metal', 29.33, y - 0.074, z, 0.005, 0.07, 0.02);
      sign(B, tg, 29.357, y - 0.13, z, -Math.PI / 2, 0.14, 0.03, { bg: '#e6e0cc', fg: '#111', font: 'bold 22px Arial' });
    });
    P.bin(B, g, 21.5, 6.8);
    P.poster(B, 'safety', 29.395, 1.6, 2.2, 0.5, 0.7, -Math.PI / 2);
    P.whiteboard(B, 18.2, 1.1, 8.38, 0, 2.2, 1.0);

    // ---------------- generator room ----------------
    // its door had no sign, so it read as one more plant-room door; a plate over it on the corridor side
    const gen = floor.gen = { primes: 0, running: false, fuel: 0, cranking: false };
    B.box('steel_dark', 38, 0, 5, 7.0, 0.25, 3.6); // skid
    B.box('gen_body', 38, 0.25, 5, 6.4, 1.9, 3.0);
    B.box('gen_body', 34.6, 0.25, 5, 0.6, 2.1, 3.2); // radiator
    for (let k = 0; k < 14; k++) B.box('steel_dark', 34.28, 0.45 + k * 0.13, 5, 0.02, 0.04, 2.8);
    B.box('steel_dark', 39.5, 2.15, 5, 2.4, 0.4, 1.2);
    pipeRun(B, 'rust', [[40.2, 2.55, 5], [40.2, H - 0.3, 5], [47.4, H - 0.3, 5]], 0.14);
    pipeCollar(B, 'rust', [47.4, H - 0.3, 5], [40.2, H - 0.3, 5], 0.14); // the exhaust goes out through the wall
    pipeHangers(B, [40.2, H - 0.3, 5], [47.4, H - 0.3, 5], 0.14, H, { step: 2.4, from: 1.2 });
    sign(B, 'DANGER · AUTOMATIC START', 38, 1.6, 3.48, Math.PI, 1.4, 0.16, { bg: '#c9a227', fg: '#111' });
    g.rasterBox(34.2, 3.1, 41.6, 6.9, 2.3);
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
    pipeRun(B, 'pipe_yellow', [[44.5, 1.6, 9.5], [44.5, 2.7, 9.5], [41.0, 2.7, 9.5], [41.0, 2.7, 6.0], [41.0, 1.5, 6.0]], 0.04);
    pipeRun(B, 'pipe_yellow', [[44.5, 2.7, 9.5], [44.5, 2.95, 9.5], [44.5, 2.95, 11.6], [32.2, 2.95, 11.6], [32.2, 2.95, 12.7]], 0.045);
    pipeLabel(B, 'FUEL SUPPLY ▶ DAY TANK', 38, 2.95, 11.6, Math.PI, { w: 0.9, r: 0.045 });
    // the generator's control cabinet, standing on the floor facing the door: lamps along the top, four
    // gauges, the hand-priming lever on its quadrant plate, START and STOP. Its face is at x 32.15
    const FX = 32.15;
    B.box('steel_dark', 32.45, 0, 5, 0.64, 0.08, 0.99); // plinth
    B.box('painted_metal', 32.45, 0.08, 5, 0.6, 1.62, 0.95);
    g.rasterBox(32.1, 4.5, 32.75, 5.5, 1.7);
    // lower door: seam, hinge side, a quarter-turn latch, louvres
    for (const [y0, y1] of [[0.12, 0.13], [0.84, 0.85]]) B.box('steel_dark', FX - 0.001, y0, 5, 0.004, y1 - y0, 0.88);
    for (const z of [4.565, 5.435]) B.box('steel_dark', FX - 0.001, 0.12, z, 0.004, 0.73, 0.01);
    B.cyl('steel', FX - 0.008, 0.5, 5.36, 0.016, 0.016, 0.016, 10, 0, 0, Math.PI / 2);
    for (let k = 0; k < 6; k++) B.box('steel_dark', FX - 0.006, 0.2 + k * 0.045, 4.85, 0.012, 0.012, 0.36);
    // raised bezel round the controls
    for (const [y, h] of [[0.9, 0.015], [1.685, 0.015]]) B.box('steel_dark', FX - 0.006, y, 5, 0.012, h, 0.9);
    for (const z of [4.557, 5.443]) B.box('steel_dark', FX - 0.006, 0.9, z, 0.012, 0.8, 0.015);
    // lamps in bezels, their legend under them
    const lamps = { fuel: new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M('lamp_off_red').clone()), primed: new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M('lamp_off_green').clone()), run: new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M('lamp_off_amber').clone()) };
    [['fuel', 4.75], ['primed', 5.0], ['run', 5.25]].forEach(([k, z]) => { lamps[k].position.set(FX - 0.012, 1.625, z); floor.group.add(lamps[k]); B.cyl('steel_dark', FX - 0.006, 1.625, z, 0.032, 0.032, 0.012, 14, 0, 0, Math.PI / 2); });
    sign(B, 'LOW FUEL     PRIMED      RUN', FX - 0.002, 1.565, 5.0, -Math.PI / 2, 0.66, 0.045, { bg: '#25282a', font: 'bold 18px Arial' });
    // gauges: volts, frequency, oil pressure, coolant temperature; needles at rest until it runs
    const GAUGES = [['VOLTS AC', 0, 600, 4.66], ['FREQ Hz', 0, 80, 4.88], ['OIL PSI', 0, 100, 5.10], ['TEMP °F', 100, 250, 5.32]];
    const needles = [];
    for (const [name, lo, hi, z] of GAUGES) {
      const dial = canvasTex(128, 128, (c, w, h) => {
        c.fillStyle = '#2b2e30'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2); c.fillStyle = '#e6e4dc'; c.beginPath(); c.arc(0, 0, 62, 0, 7); c.fill();
        c.strokeStyle = '#1a1a1a'; c.fillStyle = '#1a1a1a'; c.lineWidth = 2;
        for (let k = 0; k <= 10; k++) { const an = -2.2 + 4.4 * k / 10, r0 = k % 5 ? 48 : 42; c.beginPath(); c.moveTo(Math.sin(an) * r0, -Math.cos(an) * r0); c.lineTo(Math.sin(an) * 56, -Math.cos(an) * 56); c.stroke(); }
        c.fillStyle = '#a3261a'; c.beginPath(); c.arc(0, 0, 56, -Math.PI / 2 + 1.5, -Math.PI / 2 + 2.2); c.arc(0, 0, 50, -Math.PI / 2 + 2.2, -Math.PI / 2 + 1.5, true); c.fill();
        c.fillStyle = '#1a1a1a'; c.font = 'bold 13px Arial'; c.textAlign = 'center'; c.fillText(name, 0, 30);
        c.font = '11px Arial'; c.fillText(String(lo), -34, 42); c.fillText(String(hi), 34, 42);
      });
      B.cyl('steel', FX - 0.01, 1.42, z, 0.056, 0.056, 0.02, 20, 0, 0, Math.PI / 2); // bezel
      B.plane(new THREE.MeshStandardMaterial({ map: dial, roughness: 0.8 }), FX - 0.0205, 1.42, z, 0.078, 0.078, -Math.PI / 2);
      B.cyl('glass_int', FX - 0.021, 1.42, z, 0.046, 0.046, 0.001, 20, 0, 0, Math.PI / 2);
      const nd = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.038, 0.003), M('door_fire')); nd.geometry.translate(0, 0.016, 0);
      nd.position.set(FX - 0.023, 1.42, z); nd.rotation.x = -2.2; floor.group.add(nd); needles.push(nd);
    }
    // START (green, guarded) and STOP (red mushroom) with their plates
    const sb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 16), M('lamp_off_green').clone()); sb.rotation.z = Math.PI / 2; sb.position.set(FX - 0.02, 1.17, 5.17); floor.group.add(sb);
    B.cyl('steel_dark', FX - 0.008, 1.17, 5.17, 0.042, 0.042, 0.016, 16, 0, 0, Math.PI / 2); // guard ring
    B.cyl('steel_dark', FX - 0.01, 1.17, 5.35, 0.022, 0.022, 0.02, 12, 0, 0, Math.PI / 2);
    B.cyl('door_fire', FX - 0.03, 1.17, 5.35, 0.04, 0.035, 0.022, 16, 0, 0, Math.PI / 2); // mushroom head
    sign(B, 'START', FX - 0.002, 1.095, 5.17, -Math.PI / 2, 0.11, 0.03, { bg: '#25282a', font: 'bold 22px Arial' });
    sign(B, 'STOP', FX - 0.002, 1.095, 5.35, -Math.PI / 2, 0.11, 0.03, { bg: '#25282a', font: 'bold 22px Arial' });
    // the hand-priming lever: a heavy steel handle on a pivot boss, swinging across a quadrant plate from REST
    // (up) down to its stop, and sprung back. Each full pull pumps fuel up the line
    const LP = { x: FX - 0.035, y: 1.2, z: 4.66 }, REST = -0.5, DOWN = 0.75;
    const quad = canvasTex(192, 192, (c, w, h) => {
      c.fillStyle = '#2b2e30'; c.fillRect(0, 0, w, h); const cx = 30, cy = 96; // the pivot, left middle
      c.strokeStyle = '#c9a227'; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, 120, REST, DOWN); c.stroke();
      for (const an of [REST, DOWN]) { c.beginPath(); c.moveTo(cx + Math.cos(an) * 108, cy + Math.sin(an) * 108); c.lineTo(cx + Math.cos(an) * 134, cy + Math.sin(an) * 134); c.stroke(); }
      c.fillStyle = '#e4e0d0'; c.font = 'bold 17px Arial'; c.fillText('REST', cx + Math.cos(REST) * 80, cy + Math.sin(REST) * 80 - 8); c.fillText('PRIME', cx + Math.cos(DOWN) * 70, cy + Math.sin(DOWN) * 70 + 22);
      c.font = 'bold 12px Arial'; c.fillText('PULL FULLY DOWN', 50, 20);
    });
    B.plane(new THREE.MeshStandardMaterial({ map: quad, roughness: 0.6 }), FX - 0.001, LP.y, LP.z + 0.15 - 0.033, 0.3, 0.3, -Math.PI / 2);
    B.cyl('steel_dark', FX - 0.015, LP.y, LP.z, 0.032, 0.032, 0.03, 14, 0, 0, Math.PI / 2); // pivot boss
    B.cyl('steel_dark', FX - 0.012, LP.y - Math.sin(-DOWN) * -0.0 - Math.sin(DOWN) * 0.215, LP.z + Math.cos(DOWN) * 0.215, 0.009, 0.009, 0.024, 8, 0, 0, Math.PI / 2); // the stop pin
    const lever = new THREE.Group(); lever.position.set(LP.x, LP.y, LP.z); lever.rotation.x = REST;
    const lm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.03, 0.2), M('steel')); lm.position.z = 0.1; lever.add(lm);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.075, 12), M('plastic_dark')); grip.rotation.x = Math.PI / 2; grip.position.z = 0.235; lever.add(grip);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 12), M('steel')); hub.rotation.z = Math.PI / 2; lever.add(hub);
    floor.group.add(lever); gen.lever = lever;
    // the instruction card and the warning, on the side you see as you come in
    note(floor, 'b2_panel', 32.3, 1.35, 5.4785, { flat: false, ry: 0, kind: 'card', w: 0.13, h: 0.18 });
    sign(B, 'WARNING · MAY START AUTOMATICALLY', 32.55, 1.38, 5.477, 0, 0.36, 0.09, { bg: '#c9a227', fg: '#111', font: 'bold 22px Arial' });
    // conduit from the cabinet's top over to the generator
    pipeRun(B, 'steel_dark', [[32.6, 1.7, 4.8], [32.6, 2.6, 4.8], [35.5, 2.6, 4.8], [35.5, 2.15, 4.8]], 0.022);
    const fuelK = () => gen.fuel;
    floor.updaters.push((dt) => {
      const pw = G.flag('power');
      const fuelOk = G.flag('fuelValve');
      gen.fuel = damp(gen.fuel, fuelOk ? 1 : 0, 0.25, dt);
      needle.rotation.z = 1.2 - fuelK() * 2.3;
      lamps.fuel.material.emissiveIntensity = gen.fuel < 0.6 ? 2.0 * (G.t % 1.2 < 0.6 ? 1 : 0.2) : 0;
      lamps.primed.material.emissiveIntensity = gen.primes >= 5 ? 2.0 : 0;
      lamps.run.material.emissiveIntensity = pw ? 2.2 : gen.cranking ? (Math.random() < 0.5 ? 1 : 0.2) : 0;
      sb.material.emissiveIntensity = pw ? 0.3 : 0;
      // the gauges come up once it runs: volts and frequency to the middle of the scale, oil pressure, then temperature slowly
      const run = gen.running ? 1 : 0;
      gen.gk = damp(gen.gk || 0, run, 1.2, dt); gen.tk = damp(gen.tk || 0, run, 0.08, dt);
      needles[0].rotation.x = -2.2 + 4.4 * 0.8 * gen.gk; needles[1].rotation.x = -2.2 + 4.4 * 0.75 * gen.gk;
      needles[2].rotation.x = -2.2 + 4.4 * 0.55 * gen.gk + (run ? Math.sin(G.t * 9) * 0.01 : 0); needles[3].rotation.x = -2.2 + 4.4 * 0.5 * gen.tk;
    });
    // the panel's own little light so the labels are readable once the battery bus is live: battery only
    floor.interact({
      pos: new THREE.Vector3(LP.x - 0.01, floor.y + LP.y - Math.sin(REST) * 0.235, LP.z + Math.cos(REST) * 0.235), radius: 0.09, reach: 1.7,
      enabled: () => !G.flag('power') && !gen.pulling,
      use() {
        // pulled down with weight (slow off the top, speeding up), a hard stop with a heavy clunk, a moment
        // held there, then the spring brings it back up with a lighter knock at REST
        gen.pulling = true;
        const T_DOWN = 0.34, T_HOLD = 0.08, T_UP = 0.3, T = T_DOWN + T_HOLD + T_UP;
        const p = { x: 32.1, y: floor.y + 1.15, z: 4.75 };
        for (const tt of [0.11, 0.2, 0.27]) G.audio.play('leverTick', { pos: p, vol: 0.5, delay: tt });
        G.audio.play('leverClunk', { pos: p, vol: 1.0, delay: T_DOWN });
        G.audio.play('leverClunk', { pos: p, vol: 0.35, delay: T, light: true });
        tween(T, (k) => {
          const t = k * T;
          let a;
          if (t < T_DOWN) { const u = t / T_DOWN; a = REST + (DOWN - REST) * u * u; }
          else if (t < T_DOWN + T_HOLD) a = DOWN;
          else { const u = (t - T_DOWN - T_HOLD) / T_UP; a = DOWN - (DOWN - REST) * easeOut(u); }
          lever.rotation.x = a;
        }, () => { lever.rotation.x = REST; gen.pulling = false; });
        G.audio.play('pump', { pos: p, vol: gen.fuel > 0.5 ? 0.9 : 0.55, delay: T_DOWN });
        if (gen.fuel > 0.5) { gen.primes++; if (gen.primes === 5) G.audio.play('clack', { pos: p, vol: 0.35, delay: 0.25 }); }
        else { gen.primes = 0; }
      },
    });
    keep('b2.gen', {
      save: () => ({ fuel: gen.fuel, primes: gen.primes }), busy: () => gen.pulling || (gen.running && !G.flag('power')),
      load: (v) => { gen.fuel = v.fuel || 0; gen.primes = v.primes || 0; },
      after: () => { if (G.flag('power')) { gen.running = true; gen.gk = gen.tk = 1; floor.genLoop = G.audio.loop('generator', { x: 38, y: floor.y + 1.2, z: 5 }, 0); } },
    });
    let crankT = 0;
    floor.interact({
      pos: new THREE.Vector3(FX - 0.03, floor.y + 1.17, 5.17), radius: 0.06, reach: 1.7,
      enabled: () => !G.flag('power'),
      hold: 3.2,
      onHoldStart() { gen.cranking = true; crankT = 0; },
      onHold(k, dt) {
        crankT -= dt;
        if (crankT <= 0) { crankT = 1.0; G.audio.play('crank', { pos: { x: 38, y: floor.y + 1, z: 5 }, n: 8, vol: 1.1 }); }
        G.player.shake = Math.max(G.player.shake, 0.002);
      },
      onHoldCancel() { gen.cranking = false; },
      use() {
        gen.cranking = false;
        const p = { x: 38, y: floor.y + 1, z: 5 };
        if (gen.fuel > 0.6 && gen.primes >= 5) {
          G.audio.play('sputter', { pos: p, vol: 1.2 });
          G.noise(38, floor.y, 5, 40, 'generator');
          wait(0.55, () => {
            gen.running = true;
            floor.genLoop = G.audio.loop('generator', { x: 38, y: floor.y + 1.2, z: 5 }, 1.4);
            G.audio.play('clack', { pos: { x: 31, y: floor.y + 2, z: 0.9 }, vol: 1, delay: 1.6 }); // transfer switch
            wait(1.7, () => G.game.powerOn());
          });
        } else {
          G.audio.play('sputter', { pos: p, vol: 0.7 });
          if (gen.fuel > 0.6) gen.primes = Math.max(0, gen.primes - 2);
        }
      },
    });
    // transfer switch cabinet and conduit
    B.box('painted_metal', 31, 0.4, 0.95, 1.6, 1.9, 0.7); g.rasterBox(30.2, 0.6, 31.8, 1.3, 2.3);
    sign(B, 'AUTOMATIC TRANSFER SWITCH', 31, 2.05, 1.31, 0, 1.0, 0.1, { bg: '#c9a227', fg: '#111' });
    pipeRun(B, 'steel_dark', [[31.6, 2.3, 0.9], [31.6, H - 0.15, 0.9], [29.6, H - 0.15, 0.9]], 0.05);
    P.bucket(B, g, 45.5, 1.4); B.box('plastic_dark', 46.0, 0, 2.3, 0.5, 0.6, 0.35); g.rasterBox(45.75, 2.1, 46.25, 2.5, 0.6, { occ: false });
    P.boxes(B, g, 45.6, 11.3, { n: 2, seed: 55, spread: 0.3 });

    // ---------------- chiller plant (open area east of core) ----------------
    for (const [x, z, w, d] of [[33.4, 17.0, 3.0, 1.8], [36.6, 21.0, 3.4, 1.6]]) {
      B.box('painted_metal', x, 0, z, w, 1.9, d);
      for (let k = 0; k < 6; k++) B.box('steel_dark', x - w / 2 + 0.25 + k * (w - 0.5) / 5, 1.9, z, 0.08, 0.2, d * 0.8);
      g.rasterBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.9);
    }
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
    P.toolChest(B, g, 31.2, 22.2, R90);
    P.ladder(B, g, 38.8, 16.2, 0.4);
    P.papers(B, 35, 19, { n: 4, seed: 56, spread: 2 });

    // ---------------- fuel storage ----------------
    B.cyl('painted_metal', 43.4, 0.95, 16.8, 0.85, 0.85, 4.4, 20, 0, 0, Math.PI / 2);
    for (const x of [41.6, 45.2]) B.box('steel_dark', x, 0, 16.8, 0.2, 0.3, 1.4);
    g.rasterBox(41.1, 15.9, 45.7, 17.6, 1.8);
    sign(B, 'DIESEL · 2000 GAL', 43.4, 1.0, 15.93, Math.PI, 0.9, 0.14, { bg: '#c9a227', fg: '#111' });
    // the supply line comes through the wall over the door, runs along the wall above the door head (it used to
    // drop beside the door and cross the doorway at chest height), comes down in the corner past the south jamb
    // and goes into the tank's end. The valve is on the drop, its wheel facing you as you come in
    const VX = 40.75, VZ = 16.8, VY = 1.25;
    pipeRun(B, 'pipe_yellow', [[40.3, 2.95, 14.5], [VX, 2.95, 14.5], [VX, 2.95, VZ], [VX, 0.95, VZ], [41.25, 0.95, VZ]], 0.045);
    pipeRun(B, 'pipe_yellow', [[43.4, 1.8, 16.8], [43.4, H, 16.8]], 0.05); // up through the slab to the fill room
    pipeCollar(B, 'pipe_yellow', [43.4, H, 16.8], [43.4, 1.8, 16.8], 0.05);
    pipeLabel(B, 'FILL ▲ FROM B1', 43.4, 2.6, 16.8, Math.PI / 2, { w: 0.5, r: 0.05, axis: 'y' });
    // valve wheel on the supply line: the body on the drop, the stem out toward the room, the wheel facing north
    const WZ = VZ - 0.18;
    const wheel = new THREE.Group(); wheel.position.set(VX, VY, WZ); // (the floor's group sits at the floor's height)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.017, 8, 24), M('pipe_red')); wheel.add(rim);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), M('pipe_red')); sp.rotation.z = (k / 3) * Math.PI; wheel.add(sp); }
    floor.group.add(wheel);
    B.box('pipe_yellow', VX, VY - 0.1, VZ, 0.16, 0.2, 0.12);
    B.cyl('steel', VX, VY, VZ - 0.115, 0.015, 0.015, 0.11, 8, Math.PI / 2); // stem out to the wheel
    sign(B, 'FUEL SUPPLY VALVE · NORMALLY OPEN', 40.502, 1.65, 17.45, Math.PI / 2, 0.55, 0.06, { bg: '#e6e0cc', fg: '#111', font: 'bold 18px Arial' });
    B.box('steel_dark', VX + 0.115, VY - 0.25, VZ - 0.05, 0.07, 0.18, 0.02); // tag, wired to the valve body
    let turnS = 0;
    keep('b2.valve', { save: () => null, load() {}, after: () => { if (G.flag('fuelValve')) wheel.rotation.z = Math.PI * 3; } });
    floor.interact({
      pos: new THREE.Vector3(VX, floor.y + VY, WZ), radius: 0.2, reach: 1.7,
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
        // fuel moves: gurgle runs along the pipe toward the generator
        const pts = [[VX, 2.9, 15.6], [36, 2.9, 14.5], [32.2, 2.9, 13], [38, 2.9, 11.6], [44.5, 2.5, 9.5]];
        pts.forEach((q, i) => G.audio.play('gurgle', { pos: { x: q[0], y: floor.y + q[1], z: q[2] }, dur: 2.2, delay: i * 1.1, vol: 0.9 - i * 0.1 }));
      },
    });
    // ladder to the hatch above
    for (const z of [15.25, 15.75]) { B.box('yellow_metal', 46.85, 0, z, 0.05, H, 0.05); for (const y of [0.4, 1.8, 3.0]) B.box('yellow_metal', 47.13, y, z, 0.55, 0.04, 0.04); }
    for (let y = 0.3; y < H; y += 0.3) B.box('yellow_metal', 46.85, y, 15.5, 0.04, 0.03, 0.5);
    for (const [x0, z0, x1, z1] of [[46, 15, 46.02, 16], [46.98, 15, 47, 16], [46, 15, 47, 15.02], [46, 15.98, 47, 16]]) B.box('wall_conc', (x0 + x1) / 2, H, (z0 + z1) / 2, x1 - x0 + 0.008, 0.62, z1 - z0 + 0.008);
    g.rasterBox(46.75, 15.15, 47.4, 15.85, H, { occ: false });
    floor.interact({
      pos: new THREE.Vector3(46.85, floor.y + 1.5, 15.5), radius: 0.35, reach: 1.7,
      use() {
        const up = () => climb({
          p0: { x: 46.3, y: floor.y + 1.62, z: 15.5 }, p1: { x: 46.45, y: -4 + 1.62, z: 15.5 }, yaw0: -Math.PI / 2, yaw1: Math.PI / 2,
          pitch0: 0.5, pitch1: 0, dur: 2.8, end: { x: 45.55, y: -4, z: 15.5, yaw: Math.PI / 2 },
        });
        if (!G.flag('hatchOpen')) {
          // shoulder the lid open from below
          G.audio.play('creak', { pos: { x: 46.5, y: -4, z: 15.5 }, f: 90, vol: 0.5, dur: 0.8 });
          G.setFlag('hatchOpen');
          const b1f = G.world.floors.get(-1);
          if (b1f && b1f.setHatch) tween(0.9, (k) => { b1f.setHatch(1 - Math.pow(1 - k, 3)); });
        }
        up();
      },
    });
    P.boxes(B, g, 41.9, 13.4, { n: 3, seed: 57, spread: 0.5 });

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
    B.box('painted_metal', 1.1, 0, 25.6, 1.0, 1.8, 1.2); g.rasterBox(0.6, 25.0, 1.6, 26.2, 1.8);
    P.toolChest(B, g, 9.95, 29.2, R270);
    B.box('desk', 9.8, 0, 33.4, 1.2, 0.9, 0.6); g.rasterBox(9.2, 33.05, 10.4, 33.75, 0.95);
    P.ladder(B, g, 1.8, 20.5, 1.2);
    P.bucket(B, g, 8.6, 14.0);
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
      if (fill() < 0.5) { P.chair(B, g, x + 0.8, 32.7, fill() * 6); }
    }
    B.box('plastic_gray', 26.4, 0, 33.6, 1.0, 1.4, 0.5); // fake tree box
    sign(B, 'HOLIDAY', 26.4, 1.1, 33.34, Math.PI, 0.3, 0.08, { bg: '#e6e0cc', fg: '#8a1a10' });
    P.boxes(B, g, 15.8, 29.2, { n: 3, seed: 59, spread: 0.6 });
    P.stackShelf(B, g, 25.5, 29.2, R0, { len: 4, h: 1.9, d: 0.6, seed: 60 });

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
      corridorPuddle = makePuddle(floor.group, { x: LEAK.x + 0.25, y: 0, z: LEAK.z + 0.1, rx: 1.35, rz: 0.85, seed: 22, satellites: 3 });
      const dropMat = new THREE.MeshStandardMaterial({ color: 0x9aa8aa, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 });
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), dropMat);
      drop.userData.fx = true; drop.visible = false; floor.group.add(drop);
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x9aa4a6, roughness: 0.08, transparent: true, opacity: 0, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.026, 32), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.userData.fx = true; ring.visible = false; ring.renderOrder = 3; floor.group.add(ring);
      const st = { t: 0, next: 1.5, fall: -1, ringT: -1 };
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
            if (here) { G.audio.play('drip', { pos: { x: land.x, y: floor.y + land.y, z: land.z }, vol: 1.1, rev: 1.2 }); st.ringT = 0; ring.position.set(land.x, land.y + 0.001, land.z); }
          }
        }
        // the ring it leaves on the water
        if (st.ringT >= 0) {
          st.ringT += dt;
          const u = st.ringT / 0.9;
          ring.visible = u < 1; ring.scale.setScalar(1 + u * 7); ringMat.opacity = 0.55 * (1 - u) * (1 - u);
          if (u >= 1) st.ringT = -1;
        }
      });
    }

    // ---------------- what you hear down here, from where it is ----------------
    // the water in the pump room (a slow trickle into the floor drain), the transformer in the electrical room
    // and the transfer switch humming once there's power, and the generator, loud in its room and muffled
    // through the walls (it used to come through them at full strength and carry up to B1)
    {
      const loops = {};
      const lv = { water1: 0, water2: 0, xfmr: 0, ats: 0 };
      floor.updaters.push((dt) => {
        if (!G.audio || !G.audio.ok) return;
        const p = G.player, here = p.zone && p.zone.floor === floor, L = Math.round(p.pos.y / 4);
        const inRoom = (x0, z0, x1, z1) => p.pos.x > x0 && p.pos.x < x1 && p.pos.z > z0 && p.pos.z < z1;
        const pw = G.flag('power');
        if (here && !loops.water1) {
          loops.water1 = G.audio.loop('water', { x: 42, y: floor.y + 0.1, z: 31.5 }, 0);
          loops.water2 = G.audio.loop('water', { x: 34.5, y: floor.y + 0.2, z: 32.2 }, 0);
          loops.xfmr = G.audio.loop('hum', { x: 24.3, y: floor.y + 0.8, z: 18.2 }, 0);
          loops.ats = G.audio.loop('hum', { x: 31, y: floor.y + 1.4, z: 1.1 }, 0);
        }
        if (!loops.water1) return;
        const inPump = inRoom(29, 28.4, 47, 35), inElec = inRoom(22.5, 17.5, 25.5, 23.5), inGen = inRoom(29, 0, 47, 12);
        const tgt = {
          water1: here ? (inPump ? 0.5 : 0.2) : 0, water2: here ? (inPump ? 0.35 : 0.12) : 0,
          xfmr: here && pw ? (inElec ? 0.5 : 0.18) : 0, ats: here && pw ? (inGen ? 0.35 : 0.1) : 0,
        };
        for (const k in tgt) if (Math.abs(tgt[k] - lv[k]) > 1e-3) { lv[k] = tgt[k]; loops[k].set(tgt[k], 0.5); }
        loops.water1.occl(inPump ? 0 : 0.7); loops.water2.occl(inPump ? 0 : 0.7);
        loops.xfmr.occl(inElec ? 0 : 0.75); loops.ats.occl(inGen ? 0 : 0.75);
        const gl = floor.genLoop;
        if (gl) {
          // (from the stairwell on this level it's behind its door, from B1 through the slab)
          const v = here ? (inGen ? 1.4 : 0.9) : L === -2 ? 0.6 : L === -1 ? 0.25 : 0, o = here ? (inGen ? 0 : 0.7) : L === -2 ? 0.85 : 0.92;
          if (gl.lastV !== v) { gl.lastV = v; gl.set(v, 0.6); }
          if (gl.lastO !== o) { gl.lastO = o; gl.occl(o); }
        }
      });
    }

    // ---------------- pump room (flooded) ----------------
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M('water'));
    for (const [a, b, c, d] of FLOOD) {
      const w = water.clone(); w.scale.set(c - a, d - b, 1); w.rotation.x = -Math.PI / 2; w.position.set((a + c) / 2, 0.07, (b + d) / 2); floor.group.add(w);
    }
    for (const x of [33, 37]) { B.box('painted_metal', x, 0, 32.5, 1.2, 1.1, 1.2); B.cyl('door_fire', x, 1.35, 32.5, 0.3, 0.3, 0.5, 14); g.rasterBox(x - 0.6, 31.9, x + 0.6, 33.1, 1.6); }
    // the sump pumps' discharge lines run up and out through the east wall
    pipeRun(B, 'rust', [[33, 1.6, 32.5], [33, H - 0.3, 32.5], [47.4, H - 0.3, 32.5]], 0.1);
    pipeRun(B, 'rust', [[37, 1.6, 32.5], [37, H - 0.5, 32.5], [37, H - 0.5, 29.2], [47.4, H - 0.5, 29.2]], 0.08);
    pipeCollar(B, 'rust', [47.4, H - 0.3, 32.5], [33, H - 0.3, 32.5], 0.1); pipeCollar(B, 'rust', [47.4, H - 0.5, 29.2], [37, H - 0.5, 29.2], 0.08);
    pipeHangers(B, [33, H - 0.3, 32.5], [47.4, H - 0.3, 32.5], 0.1, H, { step: 3, from: 1.5 });
    pipeHangers(B, [37, H - 0.5, 29.2], [47.4, H - 0.5, 29.2], 0.08, H, { step: 3, from: 1.5 });
    for (const x of [33, 37]) pipeValve(B, 'rust', [x, 2.1, 32.5], [x, 2.6, 32.5], x === 33 ? 0.1 : 0.08, [0, 0, -1]);
    B.cyl('steel_dark', 42, 0.03, 31.5, 0.35, 0.35, 0.05, 16); // floor drain
    sign(B, 'SUMP PUMP 1', 33, 0.8, 31.898, Math.PI, 0.4, 0.08, { bg: '#e6e0cc', fg: '#111' });
    P.bucket(B, g, 44.8, 34.2);
    B.box('cardboard', 40.5, 0, 33.0, 0.5, 0.03, 0.4, 0.8); // sodden box, flattened

    b2North(floor, B, g);

    // ---------------- lights ----------------
    // (the stair door's exit sign and glow come from coreDressing; the lone green glows are gone)
    powerTroffers(floor, B, [[20, 10.5], [15, 15], [15, 25.5], [26, 25.5], [35, 25.5, 'dying'], [35, 16], [22, 4], [6, 6], [38, 8.5], [5, 20], [5, 30], [20, 30.5], [44, 15]], { dist: 7, intensity: 1.0 });
    emergency(floor, B, 30.2, 2.6, 10.8, -Math.PI / 2, { dist: 7 });
    emergency(floor, B, 19.0, 2.6, 24.5, Math.PI, { dist: 7, flicker: 'dying' });
    floor.troffers(12, 0, 46, 34, { sx: 4, sz: 4, avoid: (x, z) => x > 29 || (x > 17 && x < 30 && z > 12 && z < 24) });
  },
};
