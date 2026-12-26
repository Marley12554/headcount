// The service bay at the foot of the outside ramp, and the dispatch office beside it. This is where a run starts: the
// roller shutter lifts by hand (the power's out), and comes down for good with the lockdown once you're in.
// The office is the safe room. Its door is welded and its counter shutter is jammed, so the only ways in are two low
// gaps you crouch through, into two different rooms. The thing doesn't fit, and its arms don't reach (grid.js, 'L'). You come
// back here after a catch, in the corner behind the partition, where nothing outside can see you.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { HOLE } from '../world/grid.js';
import { lowWays } from '../world/shutter.js';
import { sign, wait, note } from '../game/things.js';
import { slatTex } from './lobby.js';
import * as P from '../world/props.js';

const N = Math.PI, S = 0, W = -Math.PI / 2, EE = Math.PI / 2;
export const WAY = { x: 47.6, z0: 29, z1: 33, z: 31, top: 3.2, ajar: 0.12 }; // the shutter's opening; ajar: how far up it's stuck when you arrive
// where you start again (and Clyde, after he's been caught): the corner behind the partition
export const SAFE = { x0: 29.4, z0: 28.4, x1: 35.6, z1: 35.4, you: [32.4, 34.0], clyde: [30.6, 34.2] };

export function drawBay(m) {
  m.rect(29, 28, 47, 35); m.set(38, 28, 'm');
  m.vline(35, 28, 35); m.hline(32, 35, 32);         // the office, and the partition in it
  m.vline(47, 29, 32, '.');                         // the shutter's opening
  m.vline(35, 29, 30, 'L'); m.set(29, 29, 'L');     // the two low ways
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
    pos, radius: 0.95, reach: 2.2, hold: 1.7, noOcclusion: true, verb: 'Lift',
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
  return w;
}

export function buildBay(floor, B, g) {
  const H = g.ceil, y = floor.y;
  // ---- the opening, from the inside: lintel, guides, coil box
  B.box('wall_conc', 47.5, WAY.top, WAY.z, 0.2, H - WAY.top, WAY.z1 - WAY.z0);
  for (const s of [-1, 1]) B.box('steel_dark', 47.44, 0, WAY.z + s * 1.96, 0.12, WAY.top, 0.08);
  B.box('painted_metal', 47.12, WAY.top - 0.42, WAY.z, 0.5, 0.42, WAY.z1 - WAY.z0 + 0.3);
  B.box('yellow_metal', 46.9, 0, 28.86, 0.16, 1.0, 0.16); B.box('yellow_metal', 46.9, 0, 33.24, 0.16, 1.0, 0.16); // bollards
  g.rasterBox(46.8, 28.76, 47.0, 28.96, 1.0); g.rasterBox(46.8, 33.14, 47.0, 33.34, 1.0);
  P.exitSign(B, 47.375, 3.0, 34.2, EE);
  const way = () => G.world && G.world.ext && G.world.ext.way;
  g.dyn.push({
    collide: (x, z, r) => { const w = way(); return w ? w.collide(x, z, r) : null; },
    blocksSeg: (...a) => { const w = way(); return !!w && w.blocksSeg(...a); },
    raycast: (...a) => { const w = way(); return w ? w.raycast(...a) : null; },
  });
  // ---- the bay: where a truck backed up to, with what it brought still standing about
  for (const z of [29.2, 32.8]) B.box('paint_yellow', 43.2, 0.001, z, 7.6, 0.003, 0.1);
  for (let x = 40; x < 47; x += 1.1) B.box('paint_yellow', x, 0.0012, 31, 0.5, 0.003, 0.08, 0.6);
  B.box('rubber', 39.6, 0, 31, 0.16, 0.12, 3.0); g.rasterBox(39.5, 29.5, 39.7, 32.5, 0.12, { mv: 0, occ: false }); // wheel stop
  P.pallet(B, g, 44.6, 34.5, 0.04); P.pallet(B, g, 44.62, 34.52, 0.1, { y: 0.13 }); P.boxes(B, g, 42.6, 34.5, { n: 4, seed: 31, spread: 0.6 });
  for (const [x, z] of [[40.9, 34.8], [40.2, 34.75], [40.55, 34.2]]) { B.cyl('door_fire', x, 0.44, z, 0.29, 0.29, 0.88, 20); B.cyl('steel_dark', x, 0.89, z, 0.27, 0.27, 0.02, 20); g.rasterBox(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 0.9); }
  sign(B, 'DIESEL', 40.55, 0.5, 33.905, N, 0.3, 0.1, { bg: '#e6e0cc', fg: '#8a1a10' });
  P.stackShelf(B, g, 44.0, 28.98, 0, { len: 4, h: 2.0, d: 0.6, seed: 77 });
  // the hose they filled the tank with: a reel on the wall, and the line it feeds
  B.cyl('steel_dark', 36.9, 1.35, 35.2, 0.42, 0.42, 0.24, 24, Math.PI / 2); B.cyl('rubber', 36.9, 1.35, 35.18, 0.36, 0.36, 0.26, 24, Math.PI / 2); B.cyl('steel', 36.9, 1.35, 35.03, 0.05, 0.05, 0.05, 12, Math.PI / 2);
  sign(B, 'FUEL DELIVERIES', 36.9, 2.05, 35.37, N, 0.9, 0.13, { bg: '#8a1f17', fg: '#e8e2d2' });
  sign(B, 'CHOCK WHEELS  ·  ENGINE OFF', 42.4, 2.05, 35.37, N, 1.3, 0.13, { bg: '#c9a227', fg: '#141414' });
  P.extinguisher(B, 39.2, 1.0, 28.62, 0);
  P.bucket(B, g, 46.4, 34.4);

  // ---- the two low ways
  lowWays(floor, B, g, (r, B2, len) => {
    const top = 2.3;
    if (len > 1.5) { // the counter: its shutter came down and jammed
      B2.wbox('wall_conc', 0, top, 0, len, H - top, 0.2);
      for (const e of [-1, 1]) B2.box('steel_dark', e * (len / 2 - 0.04), 0, 0, 0.08, top, 0.16);
      B2.box('painted_metal', 0, HOLE + 0.08, 0, len - 0.1, top - HOLE - 0.08, 0.024);
      for (let yy = HOLE + 0.16; yy < top - 0.03; yy += 0.105) B2.box('steel_dark', 0, yy, 0, len - 0.1, 0.014, 0.036);
      B2.box('steel_dark', 0, HOLE, 0, len - 0.1, 0.09, 0.07);
      for (let i = 0; i < 6; i += 2) B2.box('yellow_metal', -len / 2 + 0.05 + (i + 0.5) * (len - 0.1) / 6, HOLE + 0.012, 0, (len - 0.1) / 6, 0.065, 0.078);
      // a jack stand wedged under each end, holding it there
      for (const e of [-1, 1]) { B2.box('door_fire', e * (len / 2 - 0.14), 0, 0, 0.1, HOLE, 0.1); B2.box('steel_dark', e * (len / 2 - 0.14), 0, 0, 0.18, 0.03, 0.2); }
      for (const q of [-1, 1]) sign(B2, 'DISPATCH', 0, 1.85, q * 0.026, q > 0 ? 0 : N, 0.8, 0.16, { bg: '#1c2a38', fg: '#e8e2d2' });
    } else { // the door: welded into its frame with a strap across, and its lower panel gone
      B2.wbox('wall_conc', 0, 2.16, 0, len, H - 2.16, 0.2);
      for (const e of [-1, 1]) B2.box('steel_dark', e * (len / 2 - 0.035), 0, 0, 0.07, 2.16, 0.22);
      B2.box('steel_dark', 0, 2.09, 0, len, 0.07, 0.22);
      B2.box('door_steel', 0, HOLE, 0, len - 0.14, 2.09 - HOLE, 0.045);
      for (const e of [-1, 1]) B2.box('door_steel', e * (len / 2 - 0.1), 0, 0, 0.06, HOLE, 0.045); // the stiles left either side of the hole
      for (const q of [-1, 1]) {
        B2.box('rust', 0, 1.42, q * 0.045, len + 0.24, 0.11, 0.014); B2.box('rust', 0, 1.86, q * 0.045, len + 0.24, 0.11, 0.014);
        for (const e of [-1, 1]) for (const yy of [1.42, 1.86]) for (const d of [0.02, 0.09]) B2.cyl('steel_dark', e * (len / 2 + 0.07), yy + d, q * 0.055, 0.012, 0.012, 0.012, 8, Math.PI / 2);
        for (let i = 0; i < 7; i++) B2.box('steel_dark', (i % 2 ? 1 : -1) * (len / 2 - 0.072), 1.2 + i * 0.13, q * 0.028, 0.016, 0.07, 0.01, 0, 0, 0.2); // weld beads
      }
      B2.box('door_steel', 0.2, 0.012, -0.95, 0.72, 0.02, 0.9, 0.35); // the panel, on the floor
    }
  });

  // ---- the office
  P.desk(B, g, 34.72, 30.0 + 1.35, W, { seed: 12, w: 1.1, monitor: false }); // under the counter's end
  P.filing(B, g, 31.0, 28.9, N, { h: 1.3 }); P.filing(B, g, 31.45, 28.9, N, { h: 1.3 });
  P.poster(B, 'safety', 33.4, 1.6, 28.602, 0.5, 0.7, 0);
  // behind the partition: somebody has been sleeping here
  B.box('steel_dark', 33.9, 0.3, 34.98, 1.95, 0.04, 0.72); for (const [x, z] of [[33.0, 34.68], [34.8, 34.68], [33.0, 35.28], [34.8, 35.28]]) B.box('steel_dark', x, 0, z, 0.04, 0.3, 0.04);
  B.box('fabric_blue', 33.9, 0.34, 34.98, 1.9, 0.09, 0.7); B.box('fabric_blue', 34.55, 0.43, 34.98, 0.4, 0.09, 0.5, 0.05); g.rasterBox(32.92, 34.62, 34.88, 35.38, 0.55);
  B.box('desk_dark', 35.05, 0, 33.3, 0.5, 0.5, 0.5); g.rasterBox(34.8, 33.05, 35.3, 33.55, 0.5); // a crate for a table
  P.boxes(B, g, 30.1, 35.0, { n: 3, seed: 21, spread: 0.3 });
  // a battery lantern on the crate, and a battery light on the wall by the ways out. Neither needs the building
  B.cyl('plastic_dark', 35.05, 0.53, 33.3, 0.09, 0.1, 0.06, 16); B.cyl('em_lamp', 35.05, 0.64, 33.3, 0.06, 0.06, 0.16, 16); B.cyl('plastic_dark', 35.05, 0.74, 33.3, 0.08, 0.06, 0.05, 16);
  floor.fixture({ x: 34.85, y: 0.95, z: 33.35, color: 0xffd9a0, intensity: 7, dist: 7, on: true, flicker: 'steady' });
  P.emergLight(B, 32.6, 2.5, 28.62, 0);
  floor.fixture({ x: 32.6, y: 2.3, z: 28.9, color: 0xffeccc, intensity: 7, dist: 8, on: true, flicker: 'steady' });
  P.emergLight(B, 37.2, 2.7, 28.62, 0);
  for (const x of [32.6, 37.2]) for (const s of [-1, 1]) B.box('em_work', x + s * 0.1, (x < 35 ? 2.5 : 2.7) + 0.02, 28.74, 0.07, 0.05, 0.02);
  floor.fixture({ x: 37.2, y: 2.5, z: 28.95, color: 0xffeccc, intensity: 6, dist: 10, on: true, flicker: 'buzz' });
  note(floor, 'safe_note', 31.4, 1.45, 35.385, { flat: false, ry: N });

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
}
