// The service bay at the foot of the outside ramp, and the dispatch office beside it. This is where a run starts: the
// roller shutter lifts by hand (the power's out), and comes down for good with the lockdown once you're in.
// The office is the safe room. Its door is welded and its counter is shuttered, so the only ways in are two low gaps (an
// access hatch in the wall with its panel off, and the hole where the door's louver was). You crouch through, into two different rooms. The thing doesn't fit, and its arms don't reach (grid.js, 'L'). You come
// back here after a catch, in the corner behind the partition, where nothing outside can see you.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { HOLE } from '../world/grid.js';
import { lowWays } from '../world/shutter.js';
import { sign, wait, note } from '../game/things.js';
import { slatTex } from './lobby.js';
import { shuttered } from '../game/met.js';
import * as P from '../world/props.js';
import { cot } from '../world/soft.js';

const N = Math.PI, S = 0, W = -Math.PI / 2, EE = Math.PI / 2;
export const WAY = { x: 47.6, z0: 29, z1: 33, z: 31, top: 3.2, ajar: 0.12 }; // the shutter's opening; ajar: how far up it's stuck when you arrive
// where you start again (and Clyde, after he's been caught): the corner behind the partition
export const SAFE = { x0: 29.4, z0: 28.4, x1: 35.6, z1: 35.4, you: [32.4, 34.0], clyde: [30.6, 34.2] };

export function drawBay(m) {
  m.rect(29, 28, 47, 35); m.set(38, 28, 'm');
  m.vline(35, 28, 35); m.hline(32, 35, 32);         // the office, and the partition in it
  m.vline(47, 29, 32, '.');                         // the shutter's opening
  m.set(35, 29, 'L'); m.set(29, 29, 'L');           // the two low ways
}

// the roller shutter: one curtain, drawn from both sides (this floor's, and the grounds'), and what stops you when it's down
export function makeWay(ext) {
  const w = { ...WAY, level: -1, y: -4, k: WAY.ajar, target: WAY.ajar, speed: 1, shut: false, meshes: [],
    get open() { return this.k > 0.62; },
    curtain(group, y, x) { // hung from the head at height y + top
      const m = new THREE.MeshStandardMaterial({ map: slatTex(false).clone(), roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
      m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set((this.z1 - this.z0 + 0.2) / 0.8, 1); m.map.needsUpdate = true;
      const geo = new THREE.PlaneGeometry(this.z1 - this.z0 + 0.2, this.top); geo.translate(0, -this.top / 2, 0);
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y + this.top, this.z); mesh.rotation.y = Math.PI / 2; mesh.receiveShadow = true; group.add(mesh);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(this.z1 - this.z0 + 0.1, 0.1, 0.07), M('steel')); bar.rotation.y = Math.PI / 2; group.add(bar);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.05), M('yellow_metal')); grip.rotation.y = Math.PI / 2; group.add(grip);
      this.meshes.push({ m, mesh, bar, grip, y, x }); this.lay();
    },
    lay() {
      for (const q of this.meshes) {
        const h = Math.max(0.02, (1 - this.k) * this.top), at = q.y + this.top - h;
        q.mesh.scale.y = h / this.top; q.m.map.repeat.y = h / 0.8;
        q.bar.position.set(q.x, at + 0.05, this.z); q.grip.position.set(q.x + (q.x > 47.55 ? 0.07 : -0.07), at + 0.09, this.z);
      }
    },
    collide(x, z, r) {
      if (this.open || x < 46.8 || x > 48.4 || z < this.z0 - r || z > this.z1 + r) return null;
      const out = x > 47.55; // (whichever side of it you're on)
      if (out ? x - r < 47.72 : x + r > 47.38) return [out ? 47.72 + r - x : 47.38 - r - x, 0, 1];
      return null;
    },
    blocksSeg(ax, ay, az, bx, by, bz) {
      if ((ax - 47.5) * (bx - 47.5) > 0) return false;
      const t = (47.5 - ax) / (bx - ax || 1e-9), z = az + (bz - az) * t, y = ay + (by - ay) * t; return z > this.z0 && z < this.z1 && y > this.k * this.top;
    },
    raycast(ox, oy, oz, dx, dy, dz, maxT) { // (oy over the bay's floor)
      if (Math.abs(dx) < 1e-6) return null;
      const t = (47.5 - ox) / dx; if (t < 0 || t > maxT) return null;
      const z = oz + dz * t, y = oy + dy * t; if (z < this.z0 || z > this.z1 || y < this.k * this.top || y > this.top) return null;
      return { t, nx: -Math.sign(dx), ny: 0, nz: 0 };
    },
    update(dt) {
      if (this.k === this.target) return;
      this.k = this.k < this.target ? Math.min(this.target, this.k + dt * this.speed) : Math.max(this.target, this.k - dt * this.speed);
      this.lay();
      if (this.k === 0 && this.shut) { G.audio.play('bang', { pos: { x: 47.4, y: -3.8, z: this.z }, vol: 1.2 }); G.noise(47, -4, this.z, 25, 'bang'); }
    },
    set(k, shut) { this.k = this.target = k; this.shut = shut; this.lay(); },
  };
  ext.way = w;
  // lifted by hand from outside: it's heavy, it rattles, and let go of it drops back
  let from = w.ajar, rattle = 0;
  const pos = () => new THREE.Vector3(47.72, w.y + 0.95, Math.max(w.z0 + 0.4, Math.min(w.z1 - 0.4, G.player.pos.z))); // (anywhere along it)
  G.interact.add({
    pos, radius: 0.95, reach: 2.2, hold: 1.7, noOcclusion: true, verb: 'Lift', framed: true, hlObj: () => { const q = w.meshes.find((m) => m.x > 47.55); return q && [q.mesh, q.bar, q.grip]; }, // (all of it, this side's)
    zoneTest: (z) => !!z && z.kind === 'outside', enabled: () => !w.shut && !w.open && w.target < 1,
    onHoldStart() { from = w.k; rattle = 0; G.audio.play('clack', { pos: pos(), vol: 0.7 }); },
    onHold(k, dt) {
      w.k = w.target = from + (0.6 - from) * k * k * (3 - 2 * k); w.lay();
      rattle -= dt; if (rattle <= 0) { rattle = 0.13 + Math.random() * 0.1; G.audio.play('rattle', { pos: pos(), vol: 0.35 + k * 0.3 }); }
      G.player.shake = Math.max(G.player.shake, 0.002);
    },
    onHoldCancel() { if (w.k > w.ajar) { w.target = w.ajar; w.speed = 1.6; G.audio.play('rattle', { pos: pos(), vol: 0.6 }); } },
    use() { w.target = 1; w.speed = 1.1; G.audio.play('shutter', { pos: pos(), dur: 0.5, vol: 0.7 }); G.noise(47.6, -4, w.z, 12, 'shutter'); },
  });
  // from the inside, once it's down: shut for good
  G.interact.add({
    pos: () => new THREE.Vector3(47.28, w.y + 0.95, Math.max(w.z0 + 0.4, Math.min(w.z1 - 0.4, G.player.pos.z))), radius: 0.95, reach: 2.2, noOcclusion: true, verb: 'Lift', framed: true, hlObj: () => { const q = w.meshes.find((m) => m.x < 47.55); return q && [q.mesh, q.bar, q.grip]; },
    zoneTest: (z) => !!z && z.kind === 'floor' && z.level === w.level, enabled: () => w.shut && w.k === 0,
    use() { G.audio.play('rattle', { pos: pos(), vol: 0.7 }); G.player.shake = Math.max(G.player.shake, 0.003); G.noise(47.3, w.y, w.z, 8, 'rattle'); shuttered(); },
  });
  return w;
}

export function buildBay(floor, B, g) {
  const H = g.ceil, y = floor.y;
  // ---- the opening, from the inside: lintel, guides, coil box
  B.box('wall_conc', 47.5, WAY.top, WAY.z, 0.2, H - WAY.top, WAY.z1 - WAY.z0);
  for (const s of [-1, 1]) B.box('steel_dark', 47.44, 0, WAY.z + s * 1.96, 0.12, WAY.top, 0.08);
  B.box('painted_metal', 47.12, WAY.top - 0.42, WAY.z, 0.5, 0.42, WAY.z1 - WAY.z0 + 0.3);
  for (const z of [28.86, 33.24]) { B.cyl('yellow_metal', 46.9, 0.5, z, 0.08, 0.08, 1.0, 16); B.cyl('yellow_metal', 46.9, 1.0, z, 0.05, 0.08, 0.03, 16); } // bollards
  g.rasterBox(46.8, 28.76, 47.0, 28.96, 1.0); g.rasterBox(46.8, 33.14, 47.0, 33.34, 1.0);
  P.exitSign(B, 47.375, 3.0, 34.2, EE);
  const way = () => G.world && G.world.ext && G.world.ext.way;
  g.dyn.push({
    collide: (x, z, r) => { const w = way(); return w ? w.collide(x, z, r) : null; },
    blocksSeg: (...a) => { const w = way(); return !!w && w.blocksSeg(...a); },
    raycast: (...a) => { const w = way(); return w ? w.raycast(...a) : null; },
  });
  // ---- the bay: where a van pulled in, with what it brought still standing about
  for (const z of [29.2, 32.8]) B.box('paint_yellow', 43.2, 0.001, z, 7.6, 0.003, 0.1);
  B.box('rubber', 39.6, 0, 31, 0.15, 0.12, 1.83); g.rasterBox(39.5, 30.08, 39.7, 31.92, 0.12, { mv: 0, occ: false }); // wheel stop
  P.pallet(B, g, 44.6, 34.74, 0); P.pallet(B, g, 44.62, 34.72, 0.05, { y: 0.13 }); P.pallet(B, g, 43.1, 34.74, 0); P.boxes(B, g, 43.1, 34.74, { n: 3, seed: 31, spread: 0.25, y: 0.13 }); // along the wall, the last delivery still on its pallet
  P.stackShelf(B, g, 44.0, 28.9, 0, { len: 4, h: 2.0, d: 0.6, seed: 77 });
  // the diesel tank's fill point, by the shutter: a capped coupling on the end of the line that runs to it (b2.js)
  B.cyl('steel_dark', 46.4, 1.02, 28.95, 0.06, 0.06, 0.1, 16); B.cyl('steel', 46.4, 1.0, 29.03, 0.055, 0.055, 0.14, 16, Math.PI / 2); B.cyl('door_fire', 46.4, 1.0, 29.12, 0.065, 0.065, 0.05, 16, Math.PI / 2);
  sign(B, '', 46.72, 1.5, 28.61, 0, 0.36, 0.17, { lines: ['DIESEL FILL', 'TANK 1'], bg: '#c9a227', fg: '#141414' }); // (beside the pipe, not behind it)
  sign(B, 'CHOCK WHEELS  ·  ENGINE OFF', 42.4, 2.05, 35.37, N, 1.3, 0.13, { bg: '#c9a227', fg: '#141414' });
  P.extinguisher(B, 39.2, 1.0, 28.62, 0);

  // ---- the dispatch window: a counter in a solid wall, and its roller shutter shut, on both faces
  for (const q of [1, -1]) {
    const f = 35.5 + q * 0.1, X = (d) => f + q * d, z = 31.42, w = 1.5, sill = 1.07, top = 2.2;
    B.box('steel_dark', X(0.012), sill + 0.05, z, 0.02, top - sill - 0.06, w); // (behind the slats)
    B.box('painted_metal', X(0.03), sill + 0.05, z, 0.02, top - sill - 0.05, w - 0.08);
    for (let yy = sill + 0.12; yy < top - 0.02; yy += 0.075) B.box('steel_dark', X(0.044), yy, z, 0.01, 0.012, w - 0.08);
    B.box('steel', X(0.035), sill + 0.04, z, 0.04, 0.05, w - 0.08);
    for (const e of [-1, 1]) B.box('steel_dark', X(0.035), sill, z + e * (w / 2), 0.07, top - sill, 0.07);
    B.box('painted_metal', X(0.11), top, z, 0.22, 0.24, w + 0.14);
    B.box(q > 0 ? 'steel' : 'desk', X(0.15), sill - 0.04, z, 0.3, 0.04, w + 0.2); // the counter
    for (const e of [-0.5, 0.5]) B.box('steel_dark', X(0.1), sill - 0.22, z + e, 0.2, 0.18, 0.025);
    g.rasterBox(Math.min(f, X(0.3)), z - w / 2 - 0.1, Math.max(f, X(0.3)), z + w / 2 + 0.1, sill);
  }
  sign(B, 'DISPATCH', 35.835, 2.32, 31.42, EE, 0.8, 0.15, { bg: '#1c2a38', fg: '#e8e2d2' });
  sign(B, 'DRIVERS: SIGN IN HERE', 35.603, 0.72, 31.42, EE, 0.7, 0.1, { bg: '#e6e0cc', fg: '#1c1c1c' });

  // ---- the two low ways
  lowWays(floor, B, g, (r, B2, len) => {
    if (r.c > 32) { // an access hatch, about 3 ft by 3 ft 8: a steel frame set in the wall, its panel off (local -z is the bay)
      B2.wbox('wall_conc', 0, HOLE + 0.012, 0, len, H - HOLE - 0.012, 0.2); // (its underside is inside the steel's, not level with it: they flickered)
      for (const e of [-1, 1]) B2.box('steel', e * (len / 2 - 0.02), 0, 0, 0.04, HOLE, 0.215);
      B2.box('steel', 0, HOLE, 0, len, 0.03, 0.215);
      for (const q of [-1, 1]) {
        for (const e of [-1, 1]) B2.box('steel', e * (len / 2 + 0.015), 0, q * 0.106, 0.07, HOLE + 0.05, 0.012);
        B2.box('steel', 0, HOLE - 0.004, q * 0.106, len - 0.04, 0.054, 0.012);
      }
      for (const e of [-1, 1]) for (const yy of [0.1, 0.42, 0.74, 1.05]) B2.cyl('steel_dark', e * (len / 2 + 0.02), yy, -0.114, 0.011, 0.011, 0.01, 8, Math.PI / 2); // the holes its screws were in
      sign(B2, 'ACCESS HATCH  ·  KEEP CLEAR', 0, HOLE + 0.14, -0.103, N, 0.7, 0.09, { bg: '#c9a227', fg: '#141414' });
    } else { // the office door, 3 ft by 7: welded into its frame with straps across, and the louver in its lower half knocked out
      const T = 2.13, L = len - 0.1;
      B2.wbox('wall_conc', 0, T + 0.05, 0, len, H - T - 0.05, 0.2);
      for (const e of [-1, 1]) B2.box('steel_dark', e * (len / 2 - 0.025), 0, 0, 0.05, T + 0.05, 0.22);
      B2.box('steel_dark', 0, T, 0, len, 0.05, 0.22);
      B2.box('door_steel', 0, HOLE, 0, L, T - HOLE, 0.045);
      for (const e of [-1, 1]) B2.box('door_steel', e * (L / 2 - 0.045), 0, 0, 0.09, HOLE, 0.045); // the stiles
      for (const q of [-1, 1]) {
        // the louver's own frame, still round the hole, and the stubs of its blades
        for (const e of [-1, 1]) B2.box('steel', e * (L / 2 - 0.085), 0.02, q * 0.027, 0.03, HOLE - 0.024, 0.01); B2.box('steel', 0, HOLE - 0.004, q * 0.027, L - 0.14, 0.034, 0.01);
        for (const yy of [1.36, 1.86]) { B2.box('rust', 0, yy, q * 0.045, len + 0.24, 0.1, 0.014); for (const e of [-1, 1]) for (const d of [0.02, 0.08]) B2.cyl('steel_dark', e * (len / 2 + 0.07), yy + d, q * 0.055, 0.012, 0.012, 0.012, 8, Math.PI / 2); }
        for (let i = 0; i < 7; i++) B2.box('steel_dark', (i % 2 ? 1 : -1) * (len / 2 - 0.052), 1.2 + i * 0.13, q * 0.028, 0.016, 0.07, 0.01, 0, 0, 0.2); // weld beads
        sign(B2, 'DISPATCH OFFICE', 0, 1.68, q * 0.0245, q > 0 ? 0 : N, 0.42, 0.08, { bg: '#1c2a38', fg: '#e8e2d2' });
      }
      B2.box('steel', -L / 2 + 0.12, 0.93, 0.02, 0.07, 0.012, 0.05, 0, 0.5, 0.35); B2.box('steel', L / 2 - 0.12, 0.31, 0.02, 0.06, 0.012, 0.05, 0, -0.4, -0.3);
      // the louver, bent, on the floor of the room outside
      B2.push(0.3, 0.02, 1.25, 0.5); for (const e of [-1, 1]) { B2.box('steel', e * 0.35, 0, 0, 0.03, 0.025, 1.06); B2.box('steel', 0, 0, e * 0.52, 0.73, 0.025, 0.03); } for (let i = 0; i < 11; i++) if (i !== 4 && i !== 7) B2.box('steel', 0, 0.004, -0.45 + i * 0.09, 0.68, 0.006, 0.06, 0, 0.5); B2.pop();
    }
  });
  // the hatch's panel, on the bay's floor where it was dropped
  B.push(37.0, 0, 30.5, 0.35); B.box('painted_metal', 0, 0, 0, 1.0, 0.018, 1.18); for (const e of [-1, 1]) { B.box('steel', e * 0.485, 0.018, 0, 0.03, 0.006, 1.18); B.box('steel', 0, 0.018, e * 0.575, 1.0, 0.006, 0.03); B.box('steel_dark', e * 0.28, 0.018, 0, 0.03, 0.03, 0.16); } B.pop();

  // ---- the office
  P.desk(B, g, 34.6, 31.42, EE, { free: true, seed: 12, w: 1.1, monitor: false }); // under the counter
  P.chair(B, g, 33.95, 31.35, EE + 0.25);
  P.filing(B, g, 31.0, 28.9, N, { h: 1.3 }); P.filing(B, g, 31.45, 28.9, N, { h: 1.3 });
  // behind the partition: somebody has been sleeping here
  B.push(33.9, 0, 34.98); cot(B, { seed: 3 }); B.pop(); g.rasterBox(32.92, 34.62, 34.88, 35.38, 0.55);
  // a slatted crate for a table: boards with gaps, held by a post in each corner
  B.push(35.05, 0, 33.3, 0.06); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('desk', a * 0.215, 0.005, b * 0.215, 0.04, 0.475, 0.04);
  for (let i = 0; i < 4; i++) { const y0 = 0.02 + i * 0.116; for (const s of [-1, 1]) { B.box('desk', 0, y0, s * 0.243, 0.5, 0.096, 0.014); B.box('desk', s * 0.243, y0, 0, 0.014, 0.096, 0.472); } B.box('desk', 0, 0.48, -0.188 + i * 0.1253, 0.5, 0.016, 0.112, (i % 2 ? 1 : -1) * 0.004); }
  B.pop(); g.rasterBox(34.8, 33.05, 35.3, 33.55, 0.5); // a crate for a table
  // a battery lantern on the crate, and a battery light on the wall by the ways out. Neither needs the building
  B.cyl('plastic_dark', 35.05, 0.53, 33.3, 0.09, 0.1, 0.06, 16); B.cyl('em_lamp', 35.05, 0.64, 33.3, 0.06, 0.06, 0.16, 16); B.cyl('plastic_dark', 35.05, 0.74, 33.3, 0.08, 0.06, 0.05, 16);
  floor.fixture({ x: 34.85, y: 0.95, z: 33.35, color: 0xffd9a0, intensity: 7, dist: 7, on: true, flicker: 'steady' });
  floor.fixture({ x: 32.6, y: 2.3, z: 28.9, color: 0xffeccc, intensity: 7, dist: 8, on: true, flicker: 'steady' });
  // (two battery lights on the north wall, their own lenses lit: the rest of the building's come on with the power)
  for (const [x, y] of [[32.6, 2.5], [37.2, 2.7]]) {
    P.emergLight(B, x, y, 28.64, N); B.push(x, y, 28.64, N);
    for (const s of [-1, 1]) { B.push(s * 0.095, 0.172, -0.015, 0, -0.45, 0); B.cyl('em_work', 0, 0, -0.039, 0.034, 0.034, 0.004, 14, Math.PI / 2); B.pop(); }
    B.pop();
  }
  floor.fixture({ x: 37.2, y: 2.5, z: 28.95, color: 0xffeccc, intensity: 6, dist: 10, on: true, flicker: 'buzz' });

  floor.safe = [SAFE.x0, SAFE.z0, SAFE.x1, SAFE.z1];
  // ---- the lockdown: the shutter drops behind you, and every other way out of the building with it
  floor.lockdown = () => {
    if (G.flag('sealed')) return;
    G.setFlag('sealed');
    const w = way(); if (w) { w.shut = true; w.target = 0; w.speed = 1.6; G.audio.play('shutter', { pos: { x: 47.3, y: y + 1.5, z: WAY.z }, dur: 0.6, vol: 1.2 }); }
    // upstairs, the same: heard through the slab, or seen if you've run on up there
    const L = G.world.floors.get(0), p = G.player;
    if (p.zone && p.zone.kind === 'floor' && p.zone.level === 0) L.lockdown(); else { L.sealInstant(); for (let i = 0; i < 4; i++) wait(0.7 + i * 0.35, () => G.audio.play('shutter', { pos: { x: 14 + i * 8, y: 2, z: 2 }, dur: 1.4, vol: 0.5, occl: 0.8 })); }
  };
  // the tests: open the building again for a fresh walk in
  floor.unseal = () => { delete G.flags.sealed; way().set(WAY.ajar, false); G.world.floors.get(0).unseal(); };
}
