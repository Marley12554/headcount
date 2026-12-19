// B2: mechanical. The generator won't run until fuel reaches it; the fuel valve is in a room
// that was locked from the inside. The pipe overhead shows the way.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { R0, R90, R180, R270 } from '../world/props.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, label } from '../render/textures.js';
import { G } from '../game/state.js';
import { note, pickup, sign, pipeLabel, tween, wait } from '../game/things.js';
import { coreDressing, serviceRooms, emergency, powerTroffers, exitFixture, screen, climb, pipeRun } from './common.js';
import { mulberry32, clamp, damp } from '../util.js';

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
defineMat('fabric_blue', () => new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: 1 }));
defineMat('lamp_off_red', () => new THREE.MeshStandardMaterial({ color: 0x3a0806, emissive: 0xff2010, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('lamp_off_green', () => new THREE.MeshStandardMaterial({ color: 0x06300c, emissive: 0x30ff50, emissiveIntensity: 0, roughness: 0.3 }));
defineMat('lamp_off_amber', () => new THREE.MeshStandardMaterial({ color: 0x3a2406, emissive: 0xffa020, emissiveIntensity: 0, roughness: 0.3 }));

const FLOOD = [[29.6, 28.6, 46.5, 35], [36, 24.6, 46.5, 28.6]];
const inFlood = (x, z) => FLOOD.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);

export const b2 = {
  level: -2, name: 'B2', H: 3.4, reverb: 'garage', wet: 0.4, noWindows: true,
  walls: ['wall_conc', 'wall_base', 'wall_rest', 'wall_core'],
  floors: ['fl_conc', 'fl_conc_wet', 'fl_tile', 'fl_lino'],
  surf: ['conc', 'wet', 'tile', 'conc'],
  ceils: ['ce_conc', 'ce_tile_dirty'],
  regions: [
    [13, 1, 28, 7, { wall: 1, floor: 3, ceil: 1 }],
    [23, 18, 28, 22, { wall: 1, floor: 0 }],
    [11, 13, 17, 27, { wall: 3 }],
    [13, 9, 28, 12, { wall: 3 }],
    [29, 28, 47, 35, { floor: 1 }],
    [36, 24, 46, 27, { floor: 1 }],
  ],
  surface(x, z) { if (inFlood(x, z)) return 'water'; return null; },
  skipCeil: (x, z) => x === 46 && z === 15,
  amb: (p) => ({ room: 0.32, water: inFlood(p.x, p.z) ? 0.12 : 0.04, hum: G.flag('power') ? 0.03 : 0 }),
  draw(m) {
    m.perimeter('#');
    m.core(-2);
    m.rect(0, 0, 12, 12); m.set(12, 10, 't'); m.set(12, 4, 'x');
    m.rect(12, 0, 29, 8); m.set(20, 8, 'r');
    m.rect(29, 0, 47, 12); m.set(29, 10, 'g'); m.set(34, 12, 'h');
    m.rect(40, 12, 47, 18); m.set(40, 15, 'u');
    m.rect(40, 18, 47, 24); m.set(40, 21, 'i');
    m.rect(0, 12, 11, 35); m.set(11, 18, 'y'); m.set(11, 31, 'w');
    m.rect(11, 28, 29, 35); m.set(20, 28, 'n');
    m.rect(29, 28, 47, 35); m.set(38, 28, 'm');
  },
  doors: {
    t: { kind: 'steel' }, x: { kind: 'steel' }, r: {},
    g: { kind: 'steel', lock: { type: 'key', id: 'genkey' }, name: 'gen' },
    h: { kind: 'steel', lock: { type: 'oneway', side: -1 } },
    u: { kind: 'steel', lock: { type: 'oneway', side: 1 }, name: 'fuel' },
    i: { kind: 'steel' }, y: { kind: 'steel' }, w: { kind: 'steel' }, n: { kind: 'steel' }, m: { kind: 'steel' },
  },
  build(floor, B, g) {
    const H = g.ceil;
    const r = mulberry32(22);
    coreDressing(floor, B, g, { seed: 3, restrooms: false });
    serviceRooms(floor, B, g, { seed: 3 });
    sign(B, 'B2 · MECHANICAL', 18.398, 2.3, 17.0, -Math.PI / 2, 0.8, 0.12, { bg: '#2a2c2e' });

    // ---------------- corridors: pipes overhead ----------------
    pipeRun(B, 'pipe_green', [[13, H - 0.25, 10.0], [28.6, H - 0.25, 10.0]], 0.07);
    pipeRun(B, 'steel_dark', [[13, H - 0.45, 11.6], [17.4, H - 0.45, 11.6], [17.4, H - 0.45, 26.6], [39.5, H - 0.45, 26.6]], 0.05);
    pipeRun(B, 'pipe_red', [[12.6, H - 0.2, 26.0], [46.4, H - 0.2, 26.0]], 0.08);
    pipeLabel(B, 'SPRINKLER', 24, H - 0.2, 26.0, Math.PI, { r: 0.08, color: '#8a1f17', fg: '#eee' });
    pipeLabel(B, 'CHW RETURN', 15, H - 0.25, 10.0, Math.PI, { r: 0.07, color: '#2f4a33', fg: '#eee' });
    for (let x = 14; x < 29; x += 3) B.box('steel_dark', x, H - 0.35, 10.0, 0.05, 0.35, 0.05);
    for (let z = 14; z < 27; z += 3) B.box('steel_dark', 17.4, H - 0.45, z, 0.05, 0.45, 0.05);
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
    sign(B, 'MAIN SWITCHGEAR · 480V', 5.4, 2.05, 1.752, 0, 1.2, 0.14, { bg: '#c9a227', fg: '#111' });
    for (const z of [4.5, 7.0]) { B.box('painted_metal', 0.9, 0.8, z, 0.6, 1.5, 1.6); g.rasterBox(0.6, z - 0.8, 1.2, z + 0.8, 2.3); }
    // someone was sleeping down here
    B.box('couch', 8.2, 0, 8.4, 0.8, 0.08, 2.0, 0.15); P.footAny(g, 8.2, 8.4, 0.8, 2.0, 0.15, 0.13, { occ: false });
    B.box('fabric_blue', 8.15, 0.08, 8.6, 0.75, 0.05, 1.4, 0.15);
    B.box('plastic_beige', 7.2, 0, 10.6, 0.14, 0.1, 0.14);
    // empty cans: lying ones rest on their side, standing ones on their base
    for (let k = 0; k < 6; k++) { const cx = 6.8 + r() * 0.8, cz = 9.6 + r() * 0.9, lie = r() < 0.4; B.cyl('steel', cx, lie ? 0.04 : 0.055, cz, 0.04, 0.04, 0.11, 8, lie ? Math.PI / 2 : 0, r() * 3); }
    P.boxes(B, g, 9.8, 10.8, { n: 3, seed: 52, spread: 0.5 });
    B.box('plastic_dark', 8.05, 0.08, 7.65, 0.18, 0.06, 0.05, 0.6); // dead flashlight, on the end of the mattress
    P.papers(B, 8.5, 9.5, { n: 5, seed: 53, spread: 0.8 });
    note(floor, 'b2_camp', 8.0, 0.13, 9.1, { ry: 0.5 });

    // ---------------- maintenance office ----------------
    B.box('desk', 16, 0, 1.0, 5.6, 0.92, 0.75); B.box('laminate', 16, 0.92, 1.0, 5.7, 0.05, 0.8);
    g.rasterBox(13.1, 0.6, 18.9, 1.4, 0.97);
    B.box('door_steel', 16, 1.2, 0.615, 5.4, 1.1, 0.03); // pegboard
    for (let k = 0; k < 18; k++) B.box(r() < 0.5 ? 'steel' : 'car_paint2', 13.6 + r() * 4.8, 1.3 + r() * 0.85, 0.64, 0.03 + r() * 0.05, 0.12 + r() * 0.2, 0.02, 0, 0, r() - 0.5);
    P.toolChest(B, g, 19.8, 1.1, R180);
    P.desk(B, g, 23.5, 3.2, R0, { seed: 54, w: 1.6 });
    P.chair(B, g, 23.4, 2.4, Math.PI + 0.5);
    note(floor, 'b2_memo', 23.2, 0.76, 3.1, { ry: 0.25 });
    note(floor, 'b2_dave', 23.32, 1.05, 3.33, { flat: false, ry: Math.PI });
    P.filing(B, g, 27.6, 1.0, R180, { h: 1.3 });
    P.filing(B, g, 27.6, 1.7, R180, { h: 1.3 });
    P.lockers(B, g, 13.4, 6.0, R90, { n: 4 });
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
    P.whiteboard(B, 17.5, 1.1, 8.38, 0, 2.2, 1.0);

    // ---------------- generator room ----------------
    const gen = floor.gen = { primes: 0, running: false, fuel: 0, cranking: false };
    B.box('steel_dark', 38, 0, 5, 7.0, 0.25, 3.6); // skid
    B.box('gen_body', 38, 0.25, 5, 6.4, 1.9, 3.0);
    B.box('gen_body', 34.6, 0.25, 5, 0.6, 2.1, 3.2); // radiator
    for (let k = 0; k < 14; k++) B.box('steel_dark', 34.28, 0.45 + k * 0.13, 5, 0.02, 0.04, 2.8);
    B.box('steel_dark', 39.5, 2.15, 5, 2.4, 0.4, 1.2);
    pipeRun(B, 'rust', [[40.2, 2.55, 5], [40.2, H - 0.3, 5], [46.4, H - 0.3, 5]], 0.14);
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
    // control panel on a pedestal, facing the door
    B.box('steel_dark', 32.4, 0, 5, 0.3, 0.9, 0.3);
    B.box('painted_metal', 32.45, 0.9, 5, 0.6, 0.8, 0.95);
    g.rasterBox(32.1, 4.5, 32.75, 5.5, 1.7);
    const lamps = { fuel: new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), M('lamp_off_red').clone()), primed: new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), M('lamp_off_green').clone()), run: new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), M('lamp_off_amber').clone()) };
    [['fuel', 5.25], ['primed', 5.0], ['run', 4.75]].forEach(([k, z]) => { lamps[k].position.set(32.14, 1.58, z); floor.group.add(lamps[k]); });
    sign(B, 'LOW FUEL     PRIMED      RUN', 32.143, 1.5, 5.0, -Math.PI / 2, 0.66, 0.05, { bg: '#25282a', font: 'bold 18px Arial' });
    sign(B, 'PRIME', 32.143, 1.02, 4.72, -Math.PI / 2, 0.16, 0.045, { bg: '#25282a', font: 'bold 22px Arial' });
    sign(B, 'START', 32.143, 1.2, 5.25, -Math.PI / 2, 0.16, 0.045, { bg: '#25282a', font: 'bold 22px Arial' });
    note(floor, 'b2_panel', 32.143, 1.4, 5.47, { flat: false, ry: -Math.PI / 2, kind: 'card', w: 0.13, h: 0.18 });
    // prime lever
    const lever = new THREE.Group(); lever.position.set(32.15, 1.12, 4.72);
    const lm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), M('steel')); lm.position.x = -0.1; lever.add(lm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), M('door_fire')); knob.position.x = -0.2; lever.add(knob);
    floor.group.add(lever);
    // start button
    const sb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), M('lamp_off_green').clone()); sb.rotation.z = Math.PI / 2; sb.position.set(32.14, 1.3, 5.25); floor.group.add(sb);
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
    });
    // the panel's own little light so the labels are readable once the battery bus is live: battery only
    floor.interact({
      pos: new THREE.Vector3(31.95, floor.y + 1.12, 4.72), radius: 0.1, reach: 1.7,
      enabled: () => !G.flag('power'),
      use() {
        tween(0.32, (k) => { lever.rotation.z = Math.sin(k * Math.PI) * 0.9; });
        const p = { x: 32.1, y: floor.y + 1.1, z: 4.7 };
        G.audio.play('pump', { pos: p, vol: gen.fuel > 0.5 ? 0.9 : 0.55 });
        if (gen.fuel > 0.5) { gen.primes++; if (gen.primes === 5) G.audio.play('clack', { pos: p, vol: 0.35, delay: 0.25 }); }
        else { gen.primes = 0; }
      },
    });
    let crankT = 0;
    floor.interact({
      pos: new THREE.Vector3(32.12, floor.y + 1.3, 5.25), radius: 0.08, reach: 1.7,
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
    pipeRun(B, 'pipe_green', [[31.9, 1.4, 17.0], [30.4, 1.4, 17.0], [30.4, H - 0.6, 17.0], [30.4, H - 0.6, 12.8]], 0.09);
    pipeRun(B, 'pipe_green', [[38.3, 1.2, 21.0], [39.4, 1.2, 21.0], [39.4, H - 0.6, 21.0], [39.4, H - 0.6, 13.0]], 0.09);
    // the fuel line: through the generator room wall, down the plant, into Fuel Storage
    pipeRun(B, 'pipe_yellow', [[32.2, 2.95, 12.7], [32.2, 2.95, 14.5], [39.9, 2.95, 14.5], [40.3, 2.95, 14.5]], 0.045);
    pipeLabel(B, '◀ FUEL SUPPLY', 36, 2.95, 14.5, 0, { w: 0.7, r: 0.045 });
    for (let x = 33; x < 40; x += 2.5) B.box('steel_dark', x, 3.0, 14.5, 0.04, H - 3.0, 0.04);
    P.toolChest(B, g, 31.2, 22.2, R90);
    P.ladder(B, g, 38.8, 16.2, 0.4);
    P.papers(B, 35, 19, { n: 4, seed: 56, spread: 2 });

    // ---------------- fuel storage ----------------
    B.cyl('painted_metal', 43.4, 0.95, 16.8, 0.85, 0.85, 4.4, 20, 0, 0, Math.PI / 2);
    for (const x of [41.6, 45.2]) B.box('steel_dark', x, 0, 16.8, 0.2, 0.3, 1.4);
    g.rasterBox(41.1, 15.9, 45.7, 17.6, 1.8);
    sign(B, 'DIESEL · 2000 GAL', 43.4, 1.0, 15.93, Math.PI, 0.9, 0.14, { bg: '#c9a227', fg: '#111' });
    pipeRun(B, 'pipe_yellow', [[40.3, 2.95, 14.5], [41.3, 2.95, 14.5], [41.3, 1.25, 14.5], [41.3, 1.25, 16.0]], 0.045);
    pipeRun(B, 'pipe_yellow', [[43.4, 1.8, 16.8], [43.4, H - 0.1, 16.8]], 0.05);
    pipeLabel(B, 'FILL ▲ FROM B1', 43.4, 2.6, 16.8, Math.PI / 2, { w: 0.5, r: 0.05, axis: 'y' });
    // valve wheel on the supply line
    const wheel = new THREE.Group(); wheel.position.set(41.55, floor.y + 1.25, 15.2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.017, 8, 24), M('pipe_red')); rim.rotation.y = Math.PI / 2; wheel.add(rim);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), M('pipe_red')); sp.rotation.x = (k / 3) * Math.PI; wheel.add(sp); }
    wheel.position.y = 1.25; floor.group.add(wheel);
    B.box('pipe_yellow', 41.38, 1.15, 15.2, 0.12, 0.2, 0.16);
    B.cyl('steel', 41.495, 1.25, 15.2, 0.015, 0.015, 0.12, 8, 0, 0, Math.PI / 2); // stem out to the wheel
    sign(B, 'FUEL SUPPLY VALVE · NORMALLY OPEN', 40.502, 1.65, 15.2, Math.PI / 2, 0.55, 0.06, { bg: '#e6e0cc', fg: '#111', font: 'bold 18px Arial' });
    B.box('steel_dark', 41.38, 1.0, 15.315, 0.02, 0.18, 0.07); // tag, wired to the valve body
    let turnS = 0;
    floor.interact({
      pos: new THREE.Vector3(41.55, floor.y + 1.25, 15.2), radius: 0.2, reach: 1.7,
      enabled: () => !G.flag('fuelValve'),
      hold: 2.4,
      onHoldStart() { turnS = 0; },
      onHold(k, dt) {
        wheel.rotation.x = -k * Math.PI * 3;
        turnS -= dt;
        if (turnS <= 0) { turnS = 0.45; G.audio.play('valve', { pos: { x: 41.5, y: floor.y + 1.2, z: 15.2 }, dur: 0.4 }); }
      },
      onHoldCancel() { tween(0.3, (k) => { wheel.rotation.x *= 0.85; }); },
      use() {
        G.setFlag('fuelValve');
        wheel.rotation.x = -Math.PI * 3;
        // fuel moves: gurgle runs along the pipe toward the generator
        const pts = [[41.3, 2.9, 14.5], [36, 2.9, 14.5], [32.2, 2.9, 13], [38, 2.9, 11.6], [44.5, 2.5, 9.5]];
        pts.forEach((q, i) => G.audio.play('gurgle', { pos: { x: q[0], y: floor.y + q[1], z: q[2] }, dur: 2.2, delay: i * 1.1, vol: 0.9 - i * 0.1 }));
      },
    });
    // ladder to the hatch above
    for (const z of [15.25, 15.75]) { B.box('yellow_metal', 46.85, 0, z, 0.05, H, 0.05); for (const y of [0.4, 1.8, 3.0]) B.box('yellow_metal', 47.13, y, z, 0.55, 0.04, 0.04); }
    for (let y = 0.3; y < H; y += 0.3) B.box('yellow_metal', 46.85, y, 15.5, 0.04, 0.03, 0.5);
    for (const [x0, z0, x1, z1] of [[46, 15, 46.02, 16], [46.98, 15, 47, 16], [46, 15, 47, 15.02], [46, 15.98, 47, 16]]) B.box('wall_conc', (x0 + x1) / 2, H, (z0 + z1) / 2, x1 - x0, 0.62, z1 - z0);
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
          if (b1f && b1f.hatchLid) tween(0.9, (k) => { b1f.hatchLid.rotation.z = 1.95 * (1 - Math.pow(1 - k, 3)); });
        }
        up();
      },
    });
    P.boxes(B, g, 41.9, 13.4, { n: 3, seed: 57, spread: 0.5 });
    B.box('steel', 40.55, 0.95, 15.5, 0.05, 0.06, 0.8); // crash bar plate

    // ---------------- riser room ----------------
    pipeRun(B, 'pipe_red', [[44, 0, 21], [44, H, 21]], 0.11);
    pipeRun(B, 'pipe_red', [[44, 1.3, 21], [46.3, 1.3, 21], [46.3, 1.3, 19]], 0.07);
    B.cyl('pipe_red', 44, 1.3, 21, 0.16, 0.16, 0.25, 12);
    B.box('door_fire', 42, 0.8, 24.275, 0.9, 1.1, 0.25); g.rasterBox(41.55, 24.15, 42.45, 24.4, 1.9);
    sign(B, 'FIRE PUMP CONTROLLER', 42, 2.05, 24.398, Math.PI, 0.7, 0.1, { bg: '#5a1510', fg: '#eee' });
    g.rasterBox(43.8, 20.8, 44.2, 21.2, H);
    P.extinguisher(B, 47.3, 0.9, 23.2, [1, 0]);

    // ---------------- boiler room ----------------
    for (const z of [17, 23.5]) {
      B.cyl('painted_metal', 5.0, 1.15, z, 1.15, 1.15, 2.3, 20, 0, 0, Math.PI / 2);
      B.box('steel_dark', 5.0, 0, z, 3.6, 0.15, 1.6);
      pipeRun(B, 'rust', [[6.2, 2.0, z], [6.2, H - 0.2, z]], 0.16);
      g.rasterBox(3.0, z - 1.2, 7.0, z + 1.2, 2.3);
    }
    pipeRun(B, 'rust', [[6.2, H - 0.2, 17], [6.2, H - 0.2, 23.5], [6.2, H - 0.2, 33.6], [10.4, H - 0.2, 33.6]], 0.16);
    pipeRun(B, 'pipe_green', [[2.0, H - 0.4, 13.6], [2.0, H - 0.4, 34.2]], 0.08);
    for (let z = 15; z < 34; z += 3) B.box('steel_dark', 2.0, H - 0.4, z, 0.05, 0.4, 0.05);
    B.box('painted_metal', 1.6, 0, 29, 1.0, 1.8, 1.2); g.rasterBox(1.0, 28.3, 2.2, 29.7, 1.8);
    P.toolChest(B, g, 9.6, 27.2, R270);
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
    P.boxes(B, g, 13.0, 29.5, { n: 3, seed: 59, spread: 0.6 });
    P.stackShelf(B, g, 25.5, 29.2, R0, { len: 4, h: 1.9, d: 0.6, seed: 60 });

    // ---------------- pump room (flooded) ----------------
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M('water'));
    for (const [a, b, c, d] of FLOOD) {
      const w = water.clone(); w.scale.set(c - a, d - b, 1); w.rotation.x = -Math.PI / 2; w.position.set((a + c) / 2, 0.07, (b + d) / 2); floor.group.add(w);
    }
    for (const x of [33, 37]) { B.box('painted_metal', x, 0, 32.5, 1.2, 1.1, 1.2); B.cyl('door_fire', x, 1.35, 32.5, 0.3, 0.3, 0.5, 14); g.rasterBox(x - 0.6, 31.9, x + 0.6, 33.1, 1.6); }
    pipeRun(B, 'rust', [[33, 1.6, 32.5], [33, H - 0.3, 32.5], [46.3, H - 0.3, 32.5]], 0.1);
    pipeRun(B, 'rust', [[37, 1.6, 32.5], [37, H - 0.5, 32.5], [37, H - 0.5, 29.2], [46.3, H - 0.5, 29.2]], 0.08);
    B.cyl('steel_dark', 42, 0.03, 31.5, 0.35, 0.35, 0.05, 16); // floor drain
    sign(B, 'SUMP PUMP 1', 33, 0.8, 31.898, Math.PI, 0.4, 0.08, { bg: '#e6e0cc', fg: '#111' });
    P.bucket(B, g, 44.8, 34.2);
    B.box('cardboard', 40.5, 0, 33.0, 0.5, 0.03, 0.4, 0.8); // sodden box, flattened

    // ---------------- lights ----------------
    for (const [x, z] of [[17.0, 20.5], [12.9, 10.5], [28.3, 10.5], [11.9, 18.5], [20.5, 28.1]]) exitFixture(floor, x, 2.3, z);
    powerTroffers(floor, B, [[20, 10.5], [15, 15], [15, 25.5], [26, 25.5], [35, 25.5, 'dying'], [35, 16], [20, 4], [6, 6], [38, 8.5], [5, 20], [5, 30], [20, 30.5], [44, 15]], { dist: 7, intensity: 1.0 });
    emergency(floor, B, 30.2, 2.6, 10.8, -Math.PI / 2, { dist: 7 });
    emergency(floor, B, 19.0, 2.6, 24.5, Math.PI, { dist: 7, flicker: 'dying' });
    floor.troffers(12, 0, 46, 34, { sx: 4, sz: 4, avoid: (x, z) => x > 29 || (x > 17 && x < 30 && z > 12 && z < 24) });
  },
};
