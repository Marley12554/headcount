// B1: parking. Pillars, a few cars nobody came back for, and the fuel fill room above Fuel Storage.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { G } from '../game/state.js';
import { note, sign, pipeLabel, tween, wait } from '../game/things.js';
import { coreDressing, serviceRooms, emergency, powerTroffers, exitFixture, screen, climb, pipeRun } from './common.js';
import { mulberry32 } from '../util.js';
import { pushBox } from '../world/stair.js';

defineMat('paint_stall', () => new THREE.MeshStandardMaterial({ color: 0x8f8c80, roughness: 0.8 }));
defineMat('em_carhead', () => new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffeedd, emissiveIntensity: 0, roughness: 0.3 }));

const HATCH = { x0: 46.0, z0: 15.0, x1: 47.0, z1: 16.0 };

export const b1 = {
  level: -1, name: 'B1', H: 3.0, reverb: 'garage', wet: 0.5, noWindows: true,
  walls: ['wall_conc', 'wall_base', 'wall_rest', 'wall_core'],
  floors: ['fl_conc', 'fl_tile', 'fl_lino'],
  surf: ['conc', 'tile', 'conc'],
  ceils: ['ce_conc', 'ce_tile_dirty'],
  regions: [
    [18, 10, 29, 12, { wall: 3, floor: 1, ceil: 1 }],
    [23, 18, 28, 22, { wall: 1, floor: 0 }],
    [41, 13, 46, 17, { wall: 1, floor: 2 }],
    [44, 24, 46, 26, { wall: 1, floor: 2, ceil: 1 }],
  ],
  skipFloor: (x, z) => x === 46 && z === 15,
  amb: () => ({ room: 0.28, hum: G.flag('power') ? 0.02 : 0, rainIn: 0.02 }),
  draw(m) {
    m.perimeter('#');
    m.core(-1);
    // glass elevator vestibule
    m.hline(17, 30, 9, 'G'); m.vline(17, 9, 13, 'G'); m.vline(30, 9, 13, 'G');
    m.set(17, 9, '#'); m.set(30, 9, '#'); m.set(17, 13, '#'); m.set(30, 13, '#');
    m.set(24, 9, 'b');
    // fuel fill room
    m.rect(40, 12, 47, 18); m.set(40, 15, 'a');
    // parking booth by the gate
    m.rect(43, 23, 47, 27, 'G'); m.set(43, 23, '#'); m.set(43, 27, '#'); m.vline(47, 23, 27, '#');
    m.set(43, 25, 'c');
  },
  doors: {
    a: { kind: 'steel' },
    b: { kind: 'glass' },
    c: {},
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(31);
    coreDressing(floor, B, g, { seed: 5, restrooms: false });
    serviceRooms(floor, B, g, { seed: 5 });
    sign(B, 'P1 · PARKING', 18.398, 2.2, 17.0, -Math.PI / 2, 0.7, 0.12, { bg: '#2a2c2e' });
    // ---------------- structure ----------------
    const pillars = [];
    for (const x of [6, 12, 36, 42]) for (const z of [6, 12, 18, 24, 30]) {
      if (x === 42 && z <= 18 && z >= 12) continue;
      if (x === 42 && z === 24) continue;
      pillars.push([x, z]);
    }
    for (const [x, z] of [[18, 6], [24, 6], [30, 6], [18, 30], [24, 30], [30, 30], [30, 18], [30, 24]]) pillars.push([x, z]);
    for (const [x, z] of pillars) {
      P.pillar(B, g, x, z, { s: 0.6, h: H, mat: 'wall_conc' });
      B.box('yellow_metal', x, 0, z, 0.64, 0.9, 0.64); // bumper paint
      sign(B, String.fromCharCode(65 + Math.floor(x / 6)) + (z / 6), x, 1.9, z - 0.305, Math.PI, 0.3, 0.3, { bg: '#c9a227', fg: '#111', font: 'bold 44px Arial' });
    }
    for (const x of [6, 12, 36]) B.box('wall_conc', x, H - 0.42, 18, 0.5, 0.42, 35.2);
    pipeRun(B, 'pipe_red', [[1, H - 0.15, 8.5], [46.4, H - 0.15, 8.5]], 0.06);
    pipeRun(B, 'pipe_red', [[1, H - 0.15, 27.5], [42.6, H - 0.15, 27.5]], 0.06);
    for (let x = 3; x < 46; x += 3) { B.box('pipe_red', x, H - 0.3, 8.5, 0.03, 0.15, 0.03); B.box('pipe_red', x, H - 0.3, 27.5, 0.03, 0.15, 0.03); }
    // ---------------- stall lines and drive arrows ----------------
    const stallRow = (x0, x1, z0, z1) => { for (let x = x0; x <= x1 + 0.01; x += 2.7) B.flat('paint_stall', x - 0.05, z0, x + 0.05, z1, 0.004); };
    stallRow(1.2, 16.0, 0.6, 5.4); stallRow(25.5, 39.0, 0.6, 5.4);
    stallRow(1.2, 16.0, 30.6, 35.4); stallRow(25.5, 41.7, 30.6, 35.4);
    for (let z = 11; z < 27; z += 2.7) B.flat('paint_stall', 0.6, z - 0.05, 5.0, z + 0.05, 0.004);
    B.flat('paint_yellow', 30.6, 28.9, 47.3, 29.0, 0.004); B.flat('paint_yellow', 30.6, 33.7, 47.3, 33.8, 0.004);
    // ---------------- cars ----------------
    const cars = [
      [3.3, 3.0, R0, 'car_paint'], [8.7, 3.2, R180, 'car_paint3'], [14.1, 3.0, R0, 'car_paint2'],
      [28.2, 3.1, R0, 'car_paint3'], [36.3, 3.0, R180, 'car_paint'],
      [6.0 - 3.3, 33.0, R180, 'car_paint2'], [11.4, 33.1, R0, 'car_paint'], [33.6, 33.0, R180, 'car_paint3'],
      [2.8, 15.0, R90, 'car_paint'], [2.8, 20.4, R270, 'car_paint3'],
    ];
    cars.forEach(([x, z, rot, paint], i) => P.car(B, g, x, z, rot, { paint, seed: i }));
    // one with a ticket under the wiper
    note(floor, 'b1_ticket', 14.1 + 0.3, 1.02, 3.0 - 1.08, { ry: 0.1, kind: 'card', w: 0.1, h: 0.16, tilt: -0.6, noOcclusion: true, reach: 1.6 });
    // a car with its alarm still armed: blinking LED on the dash. It goes off if you lean on it.
    const alarmCars = [cars[1], cars[7]];
    alarmCars.forEach(([x, z, rot], i) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.02), M('led_red').clone());
      const fz = rot === R180 ? 1 : -1;
      led.position.set(x + 0.3, 0.86, z + fz * 0.9); floor.group.add(led);
      const heads = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.02), M('em_carhead').clone());
      heads.position.set(x, 0.62, z + fz * 2.215); floor.group.add(heads);
      const st = { t: 0, armed: true, led, heads };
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
    // hatch opening: liners, ladder top, lid hinged on the west edge
    for (const [x0, z0, x1, z1] of [[46, 15, 46.03, 16], [46.97, 15, 47, 16], [46, 15, 47, 15.03], [46, 15.97, 47, 16]]) B.box('steel_dark', (x0 + x1) / 2, -0.6, (z0 + z1) / 2, x1 - x0, 0.6, z1 - z0);
    for (const z of [15.25, 15.75]) { B.box('yellow_metal', 46.85, -0.6, z, 0.05, 1.5, 0.05); B.box('yellow_metal', 47.2, 0.85, z, 0.7, 0.04, 0.04); }
    B.pipe('yellow_metal', [46.85, 0.9, 15.25], [46.85, 0.9, 15.75], 0.025, 6);
    for (const [x0, z0, x1, z1] of [[45.96, 14.96, 46.0, 16.04], [47.0, 14.96, 47.04, 16.04], [45.96, 14.96, 47.04, 15.0], [45.96, 16.0, 47.04, 16.04]]) B.box('steel', (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.006, z1 - z0);
    const lid = new THREE.Group(); lid.position.set(46.0, 0.005, 15.5);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.03, 0.98), M('steel')); lidM.position.set(0.49, 0.015, 0); lidM.castShadow = true; lid.add(lidM);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.22), M('steel_dark')); hand.position.set(0.86, 0.05, 0); lid.add(hand);
    floor.group.add(lid);
    floor.hatchLid = lid;
    const setLid = (k) => { lid.rotation.z = k * 1.95; };
    if (G.flag('hatchOpen')) setLid(1);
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
      pos: new THREE.Vector3(46.86, floor.y + 0.05, 15.5), radius: 0.3, reach: 2.0,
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
    // gate arm, down
    B.box('yellow_metal', 44.6, 0, 28.6, 0.35, 1.0, 0.35); B.box('steel', 44.6, 0.95, 31.0, 0.08, 0.08, 4.6);
    for (let k = 0; k < 6; k++) B.box('door_fire', 44.6, 0.951, 29.3 + k * 0.8, 0.082, 0.082, 0.3);
    g.rasterBox(44.4, 28.4, 44.8, 33.4, 1.0, { occ: false });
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
        if (floor.boothScr) floor.boothScr.draw((c, w, h) => { c.fillStyle = '#100404'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff5040'; c.font = 'bold 18px Courier New'; c.fillText('GATE 1', 10, 28); c.fillText('LOCKDOWN', 10, 54); c.font = '13px Courier New'; c.fillText('AUTH: EXEC 19', 10, 80); });
      },
    });
    // hung from the slab on two rods
    B.box('painted_metal', 46.5, 2.12, 28.9, 1.24, 0.18, 0.02);
    for (const x of [46.0, 47.0]) B.cyl('steel_dark', x, (2.3 + H) / 2, 28.9, 0.008, 0.008, H - 2.3, 6);
    sign(B, 'GARAGE CLOSED AFTER 22:00', 46.5, 2.21, 28.912, 0, 1.2, 0.14, { bg: '#2a2c2e' });
    // ---------------- lights ----------------
    // (the stair door's exit sign and glow come from coreDressing; the lone green glows that stood here with
    // no sign and no door are gone)
    powerTroffers(floor, B, [[9, 9], [21, 7.5], [33, 9], [9, 21], [9, 27], [21, 27], [33, 27, 'dying'], [39, 21], [24, 11.5], [44, 15.5]], { dist: 9, intensity: 1.3 });
    emergency(floor, B, 0.55, 2.4, 18, Math.PI / 2, { dist: 8, flicker: 'dying' });
    emergency(floor, B, 30.0, 2.4, 29.3, 0, { dist: 8 });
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
