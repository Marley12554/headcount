// B1: parking. Pillars, a few cars nobody came back for, and the fuel fill room above Fuel Storage.
import { EXEC, floorName as numberOf } from '../world/tower.js';
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { G } from '../game/state.js';
import { keep } from '../game/save.js';
import { note, sign, pipeLabel, tween, wait } from '../game/things.js';
import { coreDressing, serviceRooms, emergency, powerTroffers, exitFixture, screen, climb, pipeRun, pipeCap, pipeCollar, pipeFlange, pipeValve, pipeHangers, pipeHelpCyl, sprinklerHead } from './common.js';
import { mulberry32 } from '../util.js';
import { cnv, normalFromHeight } from '../render/textures.js';
import { pushBox } from '../world/stair.js';
import { fireShutters } from '../world/shutter.js';
import { drawNorth, NORTH_REGIONS, NORTH_DOORS, buildNorth, NORTH_LIGHTS } from './b1north.js';

defineMat('paint_stall', () => new THREE.MeshStandardMaterial({ color: 0x8f8c80, roughness: 0.8 }));
defineMat('arm_white', () => new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.5 }));
defineMat('em_carhead', () => new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffeedd, emissiveIntensity: 0, roughness: 0.3 }));

const HATCH = { x0: 46.0, z0: 15.0, x1: 47.0, z1: 16.0 };

export const b1 = {
  map: { w: 48, h: 52, z0: -16 }, foot: [[0.4, -15.6, 47.6, 35.6]], // it runs on north, out under the plaza
  level: -1, name: 'B1', H: 3.0, reverb: 'garage', wet: 0.5, noWindows: true,
  walls: ['wall_conc', 'wall_base', 'wall_rest', 'wall_core'],
  floors: ['fl_conc', 'fl_tile', 'fl_lino', 'fl_conc_wet'],
  surf: ['conc', 'tile', 'conc', 'conc'],
  ceils: ['ce_conc', 'ce_tile_dirty'],
  regions: [
    [18, 10, 29, 12, { wall: 3, floor: 1, ceil: 1 }],
    [23, 18, 28, 22, { wall: 1, floor: 0 }],
    [41, 13, 46, 17, { wall: 1, floor: 2 }],
    [44, 24, 46, 26, { wall: 1, floor: 2, ceil: 1 }],
    ...NORTH_REGIONS,
  ],
  skipFloor: (x, z) => x === 46 && z === 15,
  amb: () => ({ room: 0.28, hum: G.flag('power') ? 0.02 : 0, rainIn: 0.02 }),
  draw(m) {
    m.perimeter('#');
    m.core(-1); m.stairB();
    // glass elevator vestibule
    m.hline(17, 30, 9, 'G'); m.vline(17, 9, 13, 'G'); m.vline(30, 9, 13, 'G');
    m.set(17, 9, '#'); m.set(30, 9, '#'); m.set(17, 13, '#'); m.set(30, 13, '#');
    m.set(24, 9, 'b');
    // fuel fill room
    m.rect(40, 12, 47, 18); m.set(40, 15, 'a');
    // parking booth by the gate
    m.rect(43, 23, 47, 27, 'G'); m.set(43, 23, '#'); m.set(43, 27, '#'); m.vline(47, 23, 27, '#');
    m.set(43, 25, 'c');
    drawNorth(m);
    // the fire shutters that came down with the lockdown, and jammed: they cut the ring road into four
    m.hline(1, 17, 18); m.hline(6, 12, 18, 'H');
    m.vline(22, 24, 34); m.vline(22, 24, 29, 'H');
    m.vline(30, 1, 8); m.vline(30, 6, 8, 'H');
    m.hline(30, 39, 18); m.hline(33, 38, 18, 'H');
  },
  doors: {
    a: { kind: 'steel' },
    b: { kind: 'glass' },
    c: {},
    ...NORTH_DOORS,
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(31);
    coreDressing(floor, B, g, { seed: 5, restrooms: false });
    serviceRooms(floor, B, g, { seed: 5 });
    sign(B, 'P1 · PARKING', 18.398, 2.2, 17.0, -Math.PI / 2, 0.7, 0.12, { bg: '#2a2c2e' });
    // ---------------- structure ----------------
    // A working garage, laid out to the usual numbers: 90-degree stalls 2.7 m wide and 5.5 m deep, drive aisles of
    // 6.2 to 8.8 m, one ring road round the core. The slab spans from the outer walls to the core on deep beams, so
    // there is no column in any aisle: the columns are pilasters against the outer walls, each in its own 0.7 m strip
    // between groups of three stalls, so none stands in a stall or in front of one. (Before, a 6 m grid of free
    // columns stood at the ends of stalls and in the aisles, which were too narrow to drive, and a car parked
    // between others couldn't have pulled out.)
    const pillars = [];
    const WCOL = [9.45, 18.5, 27.25], SCOL = [14.65, 22.5, 29.55], NCOL = [40.25];
    for (const z of WCOL) pillars.push([0.6, z, 'W', Math.PI / 2, 0.905, z]);
    for (const x of SCOL) pillars.push([x, 35.4, 'S', Math.PI, x, 35.095]);
    for (const x of NCOL) pillars.push([x, 0.6, 'N', 0, x, 0.905]);
    floor.pillars = pillars.map(([x, z]) => [x, z]); // (the parking check reads these)
    pillars.forEach(([x, z, side, ry, sx, sz], i) => {
      P.pillar(B, g, x, z, { s: 0.6, h: H, mat: 'wall_conc' });
      B.box('yellow_metal', x, 0, z, 0.64, 0.9, 0.64); // bumper paint
      const n = pillars.slice(0, i).filter((q) => q[2] === side).length + 1;
      sign(B, side + n, sx, 1.9, sz, ry, 0.3, 0.3, { bg: '#c9a227', fg: '#111', font: 'bold 44px Arial' });
    });
    // the beams the slab spans on: from the west wall to the core over the west aisle, and from the core to the
    // south and north walls, each on its line of pilasters
    for (const z of WCOL) B.box('wall_conc', 9.43, H - 0.42, z, 17.04, 0.42, 0.5); // (from the pilaster's face to the core, so the two never share a face)
    for (const x of SCOL) B.box('wall_conc', x, H - 0.42, 29.57, 0.5, 0.42, 11.04);
    for (const x of NCOL) B.box('wall_conc', x, H - 0.42, 6.43, 0.5, 0.42, 11.04);
    fireShutters(floor, B, g, { side: (r) => (r.axis === 'x' ? 1 : -1) });
    // ---------------- sprinklers ----------------
    // the riser comes up through the slab beside the stairwell, with its valve and gauge; a cross main
    // takes it to the two branch lines, which run the length of the garage on hangers, through sleeves
    // in the beams, with upright heads, and end in caps
    const SY = H - 0.15, RX = 18.25, RZ = 14.6, CX = 16.5;
    pipeRun(B, 'pipe_red', [[RX, 0, RZ], [RX, SY, RZ], [CX, SY, RZ]], 0.08);
    pipeCollar(B, 'pipe_red', [RX, 0, RZ], [RX, SY, RZ], 0.08);
    pipeValve(B, 'pipe_red', [RX, 1.35, RZ], [RX, SY, RZ], 0.08, [-1, 0, 0], 'pipe_red');
    pipeFlange(B, 'pipe_red', [RX, 0.55, RZ], [RX, SY, RZ], 0.08);
    pipeHelpCyl(B, 'steel', [RX - 0.08, 1.75, RZ], [RX - 0.16, 1.75, RZ], 0.012, 6); // gauge on its nipple
    pipeHelpCyl(B, 'steel', [RX - 0.16, 1.75, RZ - 0.05], [RX - 0.16, 1.75, RZ + 0.05], 0.045, 14);
    for (const y of [0.9, 2.0]) B.box('steel_dark', RX + 0.11, y, RZ, 0.06, 0.04, 0.2); // wall clamps
    g.rasterBox(RX - 0.2, RZ - 0.12, 18.4, RZ + 0.12, H);
    pipeLabel(B, 'SPRINKLER RISER', RX, 2.3, RZ, -Math.PI / 2, { r: 0.08, axis: 'y', w: 0.5, color: '#8a1f17', fg: '#eee' });
    pipeRun(B, 'pipe_red', [[CX, SY, 8.5], [CX, SY, 27.5]], 0.07);
    pipeHangers(B, [CX, SY, 8.5], [CX, SY, 27.5], 0.07, H, { step: 3, from: 1.5 });
    for (const z of [8.5, 27.5]) {
      const x0 = z === 8.5 ? 0.9 : 5.1, x1 = z === 8.5 ? 46.4 : 42.6; // (the south one starts at Stair B's wall)
      B.pipe('pipe_red', [x0, SY, z], [x1, SY, z], 0.06, 8);
      pipeCap(B, 'pipe_red', [x0, SY, z], [x1, SY, z], 0.06);
      pipeCap(B, 'pipe_red', [x1, SY, z], [x0, SY, z], 0.06);
      pipeHangers(B, [x0, SY, z], [x1, SY, z], 0.06, H, { step: 3, from: 0.6 });
      for (let x = z === 8.5 ? 2.4 : 8.4; x < x1; x += 3) sprinklerHead(B, [x, SY, z], 0.06);
      B.sphere('pipe_red', CX, SY, z, 0.085); // the tee where the cross main meets it
      // sleeves where it goes through the beams
      for (const bx of z === 8.5 ? NCOL : SCOL) for (const sx of [-1, 1]) pipeCollar(B, 'pipe_red', [bx + sx * 0.25, SY, z], [bx + sx * 2, SY, z], 0.06);
    }
    // and where they go through the fire walls: over the north aisle's shutter, and the cross main past the west beam
    for (const q of [-1, 1]) { pipeCollar(B, 'pipe_red', [30.5 + q * 0.1, SY, 8.5], [30.5 + q * 2, SY, 8.5], 0.06); pipeCollar(B, 'pipe_red', [CX, SY, 18.5 + q * 0.25], [CX, SY, 18.5 + q * 2], 0.07); }
    // ---------------- stall lines, walkways and drive arrows ----------------
    // Four rows of stalls, each backing onto a wall, each opening onto an aisle with nothing parked across it:
    //  west wall (facing east, onto the west aisle, x 5.8 to 12.4), south wall (facing north, onto the south aisle,
    //  z 24 to 30.2), north wall east of the core (facing south), and two against the core's west face. The corners
    //  where two rows would have boxed a car in are hatched instead. One way round: in from the street door, west
    //  along the south aisle, north up the west aisle, east along the north aisle, south down the east aisle and out.
    const lines = floor.stallLines = []; // [x0, z0, x1, z1] (the parking check reads these)
    const line = (x0, z0, x1, z1) => { lines.push([x0, z0, x1, z1]); B.flat('paint_stall', x0, z0, x1, z1, 0.004); };
    const ROW_W = [[1.0, 3.7, 6.4, 9.1], [9.8, 12.5, 15.2, 17.9], [19.1, 21.8, 24.5]]; // (Stair B stands in the corner past them)
    for (const grp of ROW_W) for (const z of grp) line(0.5, z - 0.05, 5.8, z + 0.05);
    const ROW_S = [[6.2, 8.9, 11.6, 14.3], [15.0, 17.7, 20.4], [23.8, 26.5, 29.2]];
    for (const grp of ROW_S) for (const x of grp) line(x - 0.05, 30.2, x + 0.05, 35.5);
    const ROW_N = [[31.8, 34.5, 37.2, 39.9], [40.6, 43.3, 46.0]];
    for (const grp of ROW_N) for (const x of grp) line(x - 0.05, 0.5, x + 0.05, 5.8);
    for (const z of [12.9, 15.6, 18.3]) line(12.4, z - 0.05, 17.8, z + 0.05);
    // hatched: nowhere to park (outside Stair B's door; the strip by the booth; in front of the stair door)
    const hatch = (x0, z0, x1, z1, mat = 'paint_yellow') => {
      for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.1], [x0, z1 - 0.1, x1, z1], [x0, z0, x0 + 0.1, z1], [x1 - 0.1, z0, x1, z1]]) B.flat(mat, a, b, c, d, 0.004);
      for (let x = x0 + 0.45; x < x1 - 0.3; x += 0.6) B.flat(mat, x, z0 + 0.1, x + 0.12, z1 - 0.1, 0.004);
    };
    hatch(4.7, 27.5, 6.1, 35.5); hatch(40.3, 19.3, 47.2, 22.8); hatch(12.5, 18.9, 17.8, 22.3, 'paint_stall');
    hatch(20.5, 30.2, 22.15, 35.5); hatch(22.85, 30.2, 23.7, 35.5); lines.push([22.05, 30.2, 22.15, 35.5], [22.85, 30.2, 22.95, 35.5]); // either side of the fire wall
    hatch(46.1, 0.6, 47.3, 5.8); // the way to the service tunnel's door
    // a zebra crossing over the west aisle from the stair door to the west stalls
    for (let x = 6.1; x < 12.2; x += 0.9) B.flat('paint_stall', x, 19.4, x + 0.45, 21.4, 0.004);
    // drive arrows: a shaft and a stepped head, pointing the way round
    const arrow = (x, z, dx, dz) => {
      const L = 1.6, w = 0.16, al = Math.abs(dx) > 0;
      const r = (cx, cz, hx, hz) => B.flat('paint_stall', cx - hx, cz - hz, cx + hx, cz + hz, 0.004);
      if (al) r(x - dx * 0.3, z, L / 2, w / 2); else r(x, z - dz * 0.3, w / 2, L / 2);
      for (let k = 0; k < 4; k++) { const o = 0.5 + k * 0.12, hw = 0.42 - k * 0.11; if (al) r(x + dx * o, z, 0.06, hw); else r(x, z + dz * o, hw, 0.06); }
    };
    arrow(25, 27.1, -1, 0); arrow(12.5, 27.1, -1, 0);
    arrow(9.1, 27, 0, -1); arrow(9.1, 12, 0, -1);
    arrow(13, 5, 1, 0); arrow(26, 5, 1, 0);
    arrow(35.6, 13, 0, 1); arrow(35.6, 21, 0, 1);
    arrow(36, 30.15, 1, 0); arrow(36, 32.55, -1, 0);
    for (let x = 31.2; x < 41.5; x += 1.6) B.flat('paint_yellow', x, 31.3, x + 0.8, 31.4, 0.004); // the lane's centre line, in and out
    B.flat('paint_yellow', 30.6, 28.9, 47.3, 29.0, 0.004); B.flat('paint_yellow', 30.6, 33.7, 47.3, 33.8, 0.004);
    // ---------------- cars ----------------
    // each in the middle of its stall, square to its lines, with an aisle in front of it to back out into
    const cars = [
      [3.05, 5.05, R90, 'car_paint'], [10.25, 32.95, R0, 'car_paint3'], [35.85, 3.05, R0, 'car_paint2'],
      [3.05, 13.85, R270, 'car_paint3'], [3.05, 23.15, R90, 'car_paint'],
      [19.05, 32.95, R180, 'car_paint2'], [41.95, 3.05, R180, 'car_paint'], [27.85, 32.95, R0, 'car_paint3'],
      [15.15, 14.25, R90, 'car_paint'],
    ];
    cars.forEach(([x, z, rot, paint], i) => P.car(B, g, x, z, rot, { paint, seed: i }));
    // one with a ticket under the wiper
    note(floor, 'b1_ticket', cars[2][0] + 0.3, 1.02, cars[2][1] - 1.08, { ry: 0.1, kind: 'card', w: 0.1, h: 0.16, tilt: -0.6, noOcclusion: true, reach: 1.6 });
    // a car with its alarm still armed: blinking LED on the dash. It goes off if you lean on it.
    const alarmCars = [cars[1], cars[7]];
    const sts = []; keep('b1.cars', { save: () => sts.map((q) => q.armed), load: (v) => sts.forEach((q, i) => { q.armed = v[i] !== false; }) });
    alarmCars.forEach(([x, z, rot], i) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.02), M('led_red').clone());
      const fz = rot === R180 ? 1 : -1;
      led.position.set(x + 0.3, 0.86, z + fz * 0.9); floor.group.add(led);
      const heads = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.02), M('em_carhead').clone());
      heads.position.set(x, 0.62, z + fz * 2.215); floor.group.add(heads);
      const st = { t: 0, armed: true, led, heads }; sts.push(st);
      floor.updaters.push((dt) => {
        led.visible = st.armed && (G.t % 1.6) < 0.08;
        if (st.t > 0) {
          st.t -= dt;
          const on = (st.t % 0.7) < 0.35;
          heads.material.emissiveIntensity = on ? 2.5 : 0;
          st.fx.on = on;
          st.beep = (st.beep || 0) - dt;
          if (st.beep <= 0) { st.beep = 0.7; G.audio.play('alarmBeep', { pos: { x, y: floor.y + 1, z }, vol: 2.0, rev: 1 }); G.noise(x, floor.y, z, 45, 'alarm'); }
          if (st.t <= 0) { heads.material.emissiveIntensity = 0; st.fx.on = false; }
        }
        // bumped into?
        const p = G.player;
        if (st.armed && p.zone && p.zone.floor === floor && p.speed > 2.6) {
          const lx = Math.abs(p.pos.x - x), lz = Math.abs(p.pos.z - z);
          const [hw, hd] = rot === R0 || rot === R180 ? [0.9, 2.2] : [2.2, 0.9];
          if (lx < hw + 0.36 && lz < hd + 0.36) trigger();
        }
      });
      st.fx = floor.fixture({ x, y: 0.7, z: z + fz * 2.6, color: 0xfff0e0, intensity: 30, dist: 14, on: false });
      const trigger = () => { if (!st.armed) return; st.armed = false; st.t = 14; st.beep = 0; };
      floor.interact({ pos: new THREE.Vector3(x + 0.95, floor.y + 0.95, z), radius: 0.35, reach: 1.6, enabled: () => st.armed, use: () => { G.audio.play('rattle', { pos: { x, y: floor.y + 1, z }, vol: 0.4 }); trigger(); } });
    });
    // ---------------- vestibule ----------------
    B.box('plastic_gray', 19.0, 0, 11.6, 0.5, 0.6, 0.5); P.plant(B, g, 28.6, 10.0, { seed: 9 });
    P.poster(B, 'smile', 17.504, 1.6, 11.5, 0.5, 0.7, Math.PI / 2); // taped to the vestibule glass, between two mullions
    P.papers(B, 23, 11, { n: 3, seed: 61, spread: 1 });
    // ---------------- fuel fill room ----------------
    B.cyl('pipe_yellow', 43.4, H / 2, 16.8, 0.06, 0.06, H, 10);
    B.cyl('pipe_yellow', 43.4, 0.9, 16.8, 0.1, 0.1, 0.18, 12);
    B.cyl('steel', 43.4, 1.0, 16.8, 0.11, 0.11, 0.04, 12);
    B.box('door_fire', 43.4, 1.25, 18.39, 0.5, 0.3, 0.02);
    sign(B, 'DIESEL FILL', 43.4, 1.36, 18.378, Math.PI, 0.45, 0.1, { bg: '#c9a227', fg: '#111' });
    g.rasterBox(43.2, 16.6, 43.6, 17.0, 1.1);
    note(floor, 'b1_fill', 40.52, 1.5, 16.75, { flat: false, ry: Math.PI / 2, kind: 'card' });
    P.bucket(B, g, 41.7, 13.5); B.box('cardboard', 42.4, 0, 13.3, 0.5, 0.4, 0.4, 0.3); P.footAny(g, 42.4, 13.3, 0.5, 0.4, 0.3, 0.4, { occ: false });
    // ---- the floor hatch down to B2 ----
    // A real floor access hatch: a steel diamond-plate lid sitting flush in a recessed angle frame, hinged on
    // its east edge (against the wall, so it opens up to lean on it and leaves the way in clear), a flush lift
    // ring in a pocket by the free edge; a yellow round-tube guardrail bolted to the floor round the opening
    // on the two open sides, the west side left open where you step onto the ladder. (The old one had a rail
    // frame made of flat sticks standing up through the closed lid.)
    for (const [x0, z0, x1, z1] of [[46, 15, 46.03, 16], [46.97, 15, 47, 16], [46, 15, 47, 15.03], [46, 15.97, 47, 16]]) B.box('steel_dark', (x0 + x1) / 2, -0.59, (z0 + z1) / 2, x1 - x0, 0.59, z1 - z0);
    // the ladder's rails stop just under the floor
    for (const z of [15.25, 15.75]) B.box('yellow_metal', 46.85, -0.6, z, 0.05, 0.57, 0.05);
    // the frame: a steel angle round the edge, its top flush with the floor, a ledge inside that the lid rests on
    for (const [x0, z0, x1, z1] of [[45.94, 14.94, 46.0, 16.06], [47.0, 14.94, 47.0, 16.06], [45.94, 14.94, 47.0, 15.0], [45.94, 16.0, 47.0, 16.06]]) if (x1 > x0) B.box('steel', (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.006, z1 - z0);
    for (const [x0, z0, x1, z1] of [[46.0, 15.0, 46.04, 16.0], [46.96, 15.0, 47.0, 16.0], [46.0, 15.0, 47.0, 15.04], [46.0, 15.96, 47.0, 16.0]]) B.box('steel_dark', (x0 + x1) / 2, -0.04, (z0 + z1) / 2, x1 - x0, 0.01, z1 - z0);
    // the guardrail: posts on base plates bolted down, a top rail at 1.07 m and a mid rail, north and south
    {
      const R = 0.021;
      for (const z of [14.9, 16.1]) {
        for (const x of [45.96, 46.94]) {
          B.cyl('yellow_metal', x, 0.535, z, R, R, 1.07, 12);
          B.box('steel_dark', x, 0, z, 0.12, 0.01, 0.12);
          for (const [dx, dz] of [[-0.04, -0.04], [0.04, -0.04], [-0.04, 0.04], [0.04, 0.04]]) B.cyl('steel', x + dx, 0.014, z + dz, 0.008, 0.008, 0.008, 6);
        }
        for (const y of [1.07, 0.53]) B.cyl('yellow_metal', 46.45, y, z, R, R, 0.98, 12, 0, 0, Math.PI / 2);
        g.rasterBox(45.92, z - 0.04, 46.98, z + 0.04, 1.1, { occ: false });
      }
    }
    // diamond plate: raised lozenges in alternating directions, from a height map
    const plate = (() => {
      const W = 128, h = new Float32Array(W * W), c = cnv(W, W), x = c.getContext('2d');
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const cx = (i % 32) - 16, cz = (j % 32) - 16, flip = ((Math.floor(i / 32) + Math.floor(j / 32)) % 2) ? 1 : -1;
        const u = (cx + flip * cz) * 0.7071, v = (cx - flip * cz) * 0.7071;
        const d = (u * u) / 100 + (v * v) / 6;
        h[j * W + i] = d < 1 ? 1 - d * 0.6 : 0;
      }
      const img = x.createImageData(W, W);
      for (let k = 0; k < W * W; k++) { const v = 110 + h[k] * 40 + (Math.random() - 0.5) * 18; img.data[k * 4] = v; img.data[k * 4 + 1] = v + 2; img.data[k * 4 + 2] = v + 6; img.data[k * 4 + 3] = 255; }
      x.putImageData(img, 0, 0);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(3, 3);
      const nrm = new THREE.CanvasTexture(normalFromHeight(h, W, W, 3)); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.repeat.set(3, 3);
      return new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 0.45, metalness: 0.6 });
    })();
    // the lid: its group sits on the hinge line along the east edge, the plate hangs off to the west
    const lid = new THREE.Group(); lid.position.set(46.975, -0.004, 15.5);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.95), plate); lidM.position.set(-0.48, -0.015, 0); lidM.castShadow = true; lid.add(lidM);
    for (const z of [-0.3, 0.3]) { const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), M('steel_dark')); hg.rotation.x = Math.PI / 2; hg.position.set(0, -0.012, z); lid.add(hg); }
    // the lift ring, lying flat in its pocket near the free edge
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.004, 0.12), M('steel_dark')); pocket.position.set(-0.86, 0.0005, 0); lid.add(pocket);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 6, 16), M('steel')); ring.rotation.x = Math.PI / 2; ring.position.set(-0.86, 0.004, 0); lid.add(ring);
    floor.group.add(lid);
    floor.hatchLid = lid;
    // k: 0 shut, 1 open (up past upright, resting against the wall)
    const setLid = floor.setHatch = (k) => { lid.rotation.z = -k * 1.585; };
    keep('b1.hatch', { save: () => null, load() {}, after: () => setLid(G.flag('hatchOpen') ? 1 : 0) });
    // closed lid is walkable; open hole blocks the cell so you don't walk into it
    const hole = {
      collide(x, z, rr) {
        if (!G.flag('hatchOpen')) return null;
        const q = pushBox(x, z, rr, HATCH.x0, HATCH.z0, HATCH.x1, HATCH.z1);
        if (q[0] === x && q[1] === z) return null;
        const dx = q[0] - x, dz = q[1] - z; return [dx, dz, Math.hypot(dx, dz)];
      },
    };
    g.dyn.push(hole);
    let creakT = 0;
    floor.interact({
      pos: new THREE.Vector3(46.12, floor.y + 0.03, 15.5), radius: 0.3, reach: 2.0,
      enabled: () => !G.flag('hatchOpen'),
      hold: 1.3,
      onHold(k, dt) { setLid(Math.sin(G.t * 30) * 0.004 + k * 0.05); creakT -= dt; if (creakT <= 0) { creakT = 0.5; G.audio.play('creak', { pos: { x: 46.6, y: floor.y, z: 15.5 }, f: 110, vol: 0.4 }); } },
      onHoldCancel() { setLid(0); G.audio.play('clack', { pos: { x: 46.6, y: floor.y, z: 15.5 }, vol: 0.5 }); },
      use() {
        G.setFlag('hatchOpen');
        tween(0.9, (k) => setLid(0.05 + 0.95 * (1 - Math.pow(1 - k, 3))), () => G.audio.play('bang', { pos: { x: 46, y: floor.y + 0.6, z: 15.5 }, vol: 0.7 }));
        G.audio.play('creak', { pos: { x: 46.6, y: floor.y, z: 15.5 }, f: 90, vol: 0.5, dur: 0.8 });
        G.noise(46.6, floor.y, 15.5, 10, 'hatch');
      },
    });
    floor.interact({
      pos: new THREE.Vector3(46.5, floor.y - 0.2, 15.5), radius: 0.45, reach: 2.2, noOcclusion: true,
      enabled: () => G.flag('hatchOpen'),
      use() {
        climb({
          p0: { x: 45.7, y: floor.y + 1.62, z: 15.5 }, p1: { x: 46.45, y: -8 + 1.62, z: 15.5 }, yaw0: -Math.PI / 2, yaw1: Math.PI / 2,
          pitch0: -0.9, pitch1: 0, dur: 3.0, end: { x: 46.0, y: -8, z: 15.5, yaw: Math.PI / 2 },
        });
      },
    });
    // ---------------- parking booth ----------------
    B.box('desk', 45.5, 0, 24.0, 1.6, 0.85, 0.6); B.box('laminate', 45.5, 0.85, 24.0, 1.7, 0.04, 0.65);
    g.rasterBox(44.65, 23.65, 46.4, 24.35, 0.9);
    B.box('plastic_dark', 45.9, 0.89, 24.0, 0.4, 0.3, 0.06);
    const boothScr = screen(B, 0.36, 0.25, 45.9, 1.04, 24.035, 0, null, { res: 128 });
    floor.boothScr = boothScr;
    P.chair(B, g, 45.4, 25.0, 0.3);
    B.box('plastic_dark', 44.85, 0.89, 23.9, 0.06, 0.2, 0.05);
    P.papers(B, 45.3, 24.0, { n: 3, seed: 62, spread: 0.4, y: 0.892 });
    // ---------------- the way out ----------------
    // The exit lane runs east along the north side to the street door (z 28.9 to 33.8). On its south side,
    // between the lane and the attendant's booth, a curbed island carries the pay station (where a driver
    // heading out has their window) and, past it, the barrier's own cabinet; the arm reaches across the lane
    // to a rest post. A height bar hangs over the lane's mouth.
    const IZ0 = 27.15, IZ1 = 28.75, IX0 = 42.2, IX1 = 46.9, IH = 0.15;
    B.box('wall_conc', (IX0 + IX1) / 2, 0, (IZ0 + IZ1) / 2, IX1 - IX0, IH, IZ1 - IZ0);
    // painted curb: the top edge and the nose
    B.box('paint_yellow', (IX0 + IX1) / 2, IH, IZ1 - 0.06, IX1 - IX0, 0.004, 0.12);
    B.box('paint_yellow', IX0 + 0.06, IH, (IZ0 + IZ1) / 2, 0.12, 0.004, IZ1 - IZ0);
    B.box('paint_yellow', (IX0 + IX1) / 2, 0.02, IZ1 + 0.003, IX1 - IX0, IH - 0.04, 0.006);
    B.box('paint_yellow', IX0 - 0.003, 0.02, (IZ0 + IZ1) / 2, 0.006, IH - 0.04, IZ1 - IZ0);
    g.rasterBox(IX0, IZ0, IX1, IZ1, IH, { occ: false });
    // a bollard on the island's nose, where a car would clip it first
    B.cyl('yellow_metal', IX0 + 0.3, IH + 0.5, (IZ0 + IZ1) / 2, 0.09, 0.09, 1.0, 14);
    B.cyl('yellow_metal', IX0 + 0.3, IH + 1.0, (IZ0 + IZ1) / 2, 0.06, 0.09, 0.04, 14);
    for (const y of [0.35, 0.75]) B.cyl('plastic_dark', IX0 + 0.3, IH + y, (IZ0 + IZ1) / 2, 0.093, 0.093, 0.08, 14);
    // pay station: a pedestal and a head angled up toward a driver's window (about 1.05 m), facing the lane
    {
      const kx = 43.7, kz = 28.3, y0 = IH;
      B.box('steel_dark', kx, y0, kz, 0.42, 0.75, 0.32);
      B.box('painted_metal', kx, y0 + 0.75, kz + 0.02, 0.48, 0.55, 0.36);
      B.box('painted_metal', kx, y0 + 1.3, kz + 0.02, 0.5, 0.05, 0.42); // hood over the face
      const face = kz + 0.2;
      B.box('plastic_dark', kx, y0 + 0.82, face + 0.002, 0.4, 0.44, 0.012);
      const scr = screen(B, 0.16, 0.1, kx - 0.08, y0 + 1.15, face + 0.011, 0, null, { res: 64 });
      floor.payScr = scr;
      B.box('steel', kx + 0.1, y0 + 1.04, face + 0.012, 0.1, 0.012, 0.01);        // ticket slot
      B.box('plastic_gray', kx - 0.08, y0 + 0.96, face + 0.013, 0.14, 0.09, 0.012); // card reader
      for (let i = 0; i < 4; i++) B.box('steel_dark', kx + 0.1, y0 + 0.88 + i * 0.022, face + 0.012, 0.09, 0.008, 0.006); // intercom grille
      B.cyl('led_red', kx + 0.1, y0 + 0.86, face + 0.016, 0.014, 0.014, 0.012, 10, Math.PI / 2);   // call button
      sign(B, 'PAY HERE · PRESS FOR HELP', kx, y0 + 1.37, face + 0.036, 0, 0.44, 0.06, { bg: '#1f2a33', fg: '#e8e4da', font: 'bold 18px Arial' });
      g.rasterBox(kx - 0.25, kz - 0.17, kx + 0.25, kz + 0.25, y0 + 1.35);
    }
    // the barrier: its own cabinet on the island past the pay station, the arm across the lane at bumper height
    // to a fork rest on the far side, short of the wall so you can still walk round its end
    {
      const bx = 45.6, bz = 28.35, y0 = IH, ay = y0 + 0.88, len = 5.05;
      B.box('painted_metal', bx, y0, bz, 0.34, 0.95, 0.3);
      B.box('steel_dark', bx, y0 + 0.95, bz, 0.36, 0.04, 0.32);
      B.cyl('steel_dark', bx, ay, bz + 0.17, 0.07, 0.07, 0.06, 14, Math.PI / 2); // the pivot hub
      const z0 = bz + 0.2, z1 = z0 + len;
      B.box('arm_white', bx, ay - 0.04, (z0 + z1) / 2, 0.08, 0.08, len);
      for (let k = 0; k < 6; k++) B.box('door_fire', bx, ay - 0.043, z0 + 0.45 + k * 0.82, 0.086, 0.086, 0.4); // stripes stand 3 mm proud of the arm
      B.box('led_red', bx, ay - 0.03, z1 - 0.02, 0.03, 0.03, 0.02);
      // the rest post: a short yellow fork the arm's end sits in
      const rz = z1 - 0.12;
      B.box('yellow_metal', bx, 0, rz, 0.08, ay - 0.08, 0.08);
      B.box('yellow_metal', bx - 0.06, ay - 0.08, rz, 0.02, 0.1, 0.06); B.box('yellow_metal', bx + 0.06, ay - 0.08, rz, 0.02, 0.1, 0.06);
      B.box('steel_dark', bx, 0, rz, 0.2, 0.01, 0.2);
      g.rasterBox(bx - 0.2, bz - 0.17, bx + 0.2, bz + 0.17, y0 + 0.99);
      g.rasterBox(bx - 0.06, z0, bx + 0.06, z1, ay + 0.04, { occ: false });
    }
    // height bar over the lane's mouth, hung from the slab on rods, striped
    {
      const hx = 40.5, hz0 = 29.05, hz1 = 33.65, hy = 2.15;
      for (let k = 0; k < 8; k++) { const za = hz0 + (hz1 - hz0) * k / 8; B.box(k % 2 ? 'plastic_dark' : 'yellow_metal', hx, hy, za + (hz1 - hz0) / 16, 0.1, 0.12, (hz1 - hz0) / 8); }
      // two hanger rods from the bar up to the slab, each with a plate at the top
      for (const z of [hz0 + 0.25, hz1 - 0.25]) { B.box('steel_dark', hx, hy + 0.12, z, 0.016, H - hy - 0.12, 0.016); B.box('steel_dark', hx, H - 0.01, z, 0.1, 0.01, 0.1); }
      sign(B, 'CLEARANCE 6\' 10"', hx - 0.056, hy + 0.06, (hz0 + hz1) / 2, -Math.PI / 2, 0.9, 0.1, { bg: '#c9a227', fg: '#111', font: 'bold 26px Arial' });
      sign(B, 'CLEARANCE 6\' 10"', hx + 0.056, hy + 0.06, (hz0 + hz1) / 2, Math.PI / 2, 0.9, 0.1, { bg: '#c9a227', fg: '#111', font: 'bold 26px Arial' });
    }
    // roll-up door from the inside, with its control station
    // (the curtain sits against the wall, whose face is at x 47.4; it stood 5 cm out)
    B.box('painted_metal', 47.35, 0, 31.5, 0.1, 2.9, 5.0);
    for (let k = 0; k < 30; k++) B.box('steel_dark', 47.29, 0.05 + k * 0.095, 31.5, 0.02, 0.02, 4.9);
    B.box('steel_dark', 47.15, 2.7, 31.5, 0.5, 0.3, 5.4);
    B.box('painted_metal', 47.34, 1.1, 34.4, 0.12, 0.35, 0.2);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12), M('led_green').clone()); btn.rotation.z = Math.PI / 2; btn.position.set(47.27, 1.35, 34.4); floor.group.add(btn);
    floor.interact({
      pos: new THREE.Vector3(47.25, floor.y + 1.3, 34.4), radius: 0.12, reach: 1.6,
      use() {
        const p = { x: 47.2, y: floor.y + 1.3, z: 34.4 };
        if (!G.flag('power')) { G.audio.play('clack', { pos: p, vol: 0.3 }); return; }
        G.audio.play('deny', { pos: p });
        if (floor.boothScr) floor.boothScr.draw((c, w, h) => { c.fillStyle = '#100404'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff5040'; c.font = 'bold 18px Courier New'; c.fillText('GATE 1', 10, 28); c.fillText('LOCKDOWN', 10, 54); c.font = '13px Courier New'; c.fillText('AUTH: EXEC ' + numberOf(EXEC), 10, 80); });
      },
    });
    // hung from the slab on two rods
    B.box('painted_metal', 46.5, 2.12, 28.9, 1.24, 0.18, 0.02);
    for (const x of [46.0, 47.0]) B.cyl('steel_dark', x, (2.3 + H) / 2, 28.9, 0.008, 0.008, H - 2.3, 6);
    sign(B, 'GARAGE CLOSED AFTER 22:00', 46.5, 2.21, 28.912, 0, 1.2, 0.14, { bg: '#2a2c2e' });
    buildNorth(floor, B, g);
    // ---------------- lights ----------------
    // (the stair door's exit sign and glow come from coreDressing; the lone green glows that stood here with
    // no sign and no door are gone)
    powerTroffers(floor, B, [[9, 9], [21, 7.5], [33, 9], [9, 21], [9, 27], [21, 27], [33, 27, 'dying'], [39, 21], [24, 11.5], [44, 15.5], ...NORTH_LIGHTS], { dist: 9, intensity: 1.3 });
    emergency(floor, B, 0.7, 2.4, 22.65, -Math.PI / 2, { dist: 8, flicker: 'dying' });
    emergency(floor, B, 26.0, 2.4, 24.04, Math.PI, { dist: 8 }); // on the core's south wall, over the south aisle
    for (let z = 3; z < 35; z += 6) for (let x = 3; x < 46; x += 6) { if (x > 16 && x < 31 && z > 8 && z < 24) continue; if (x > 39 && z > 11 && z < 28) continue; P.troffer(B, x, H, z, { rot: Math.PI / 2 }); }
  },
  onPower(floor) {
    floor.boothScr.on(0.9);
    floor.boothScr.draw((c, w, h) => {
      c.fillStyle = '#031006'; c.fillRect(0, 0, w, h); c.fillStyle = '#56ff7a'; c.font = 'bold 14px Courier New';
      ['GATE LOG', '23:40 00000 IN', '23:41 00000 IN', '23:41 00000 IN', '23:41 00000 IN'].forEach((l, i) => c.fillText(l, 8, 20 + i * 17));
    });
  },
};
