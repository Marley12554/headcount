// Shared dressing for the core (stair door side, elevator lobby face, restrooms) and small helpers.
import * as THREE from 'three';
import * as P from '../world/props.js';
import { defineMat, M } from '../render/materials.js';
import { sign } from '../game/things.js';
import { G, floorName } from '../game/state.js';
import { mulberry32, easeInOut, lerp, clamp, angDiff } from '../util.js';
import { canvasTex } from '../render/textures.js';

defineMat('mirror', () => new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.04, metalness: 1.0 }));
defineMat('porcelain', () => new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.25 }));
defineMat('stall', () => new THREE.MeshStandardMaterial({ color: 0x5e6a70, roughness: 0.45, metalness: 0.2 }));

export function exitFixture(floor, x, y, z) {
  floor.fixture({ x, y, z, color: 0x40ff70, intensity: 1.1, dist: 3.5, on: true, flicker: 'steady' });
}

// restrooms, signage, exit sign at the stair door. Called for every floor that has the standard core.
export function coreDressing(floor, B, g, { restrooms = true, seed = 1, wall = 'wall_rest', sign2 = null } = {}) {
  const r = mulberry32(seed * 91);
  const L = floor.level;
  // stair door, floor side
  P.exitSign(B, 18.37, 2.3, 20.5, Math.PI / 2);
  exitFixture(floor, 18.1, 2.2, 20.5);
  sign(B, 'STAIR A', 18.39, 1.62, 19.72, -Math.PI / 2, 0.36, 0.1, { bg: '#1d2a22', fg: '#cfe8d8' });
  // floor number + elevator signage on the core's north face
  sign(B, floorName(L), 23.2, 1.55, 13.385, Math.PI, 0.22, 0.22, { font: 'bold 44px Arial', bg: '#202224' });
  if (L <= 11) sign(B, 'LOW RISE  B2 – 12', 24.5, 2.55, 13.385, Math.PI, 0.9, 0.11, { bg: '#202224', font: 'bold 22px Arial' });
  sign(B, 'OUT OF SERVICE', 27.95, 2.33, 13.385, Math.PI, 0.6, 0.12, { bg: '#e0d8c0', fg: '#8a1a10', font: 'bold 24px Arial', grime: 0.4 });
  // fire extinguisher cabinet beside the stair door
  B.box('door_fire', 18.36, 0.9, 22.3, 0.06, 0.7, 0.36);
  B.box('glass_int', 18.33, 1.0, 22.3, 0.01, 0.5, 0.28);
  if (!restrooms) return;
  // public restrooms: no doors, and a tiled privacy wall just inside each doorway that you walk round,
  // so nobody in the hall can see in. Men's doorway x 23..24, women's x 27..28, both in the south wall (z 23.4)
  const H = g.ceil;
  for (const [x0, x1] of [[22.6, 24.4], [26.6, 29.4]]) {
    B.box(wall, (x0 + x1) / 2, 0, 22.3, x1 - x0, H - 0.004, 0.1);
    B.box('steel', x0 === 22.6 ? x1 - 0.003 : x0 + 0.003, 0.002, 22.3, 0.014, H - 0.01, 0.108); // a steel edge on the end you turn round
    g.rasterBox(x0, 22.2, x1, 22.4, H);
  }
  // ---- men's: x 22.6..25.4, z 17.6..23.4, door at x 23..24 on the south wall
  sign(B, 'MEN', 24.6, 1.6, 23.62, 0, 0.2, 0.2, { bg: '#2a2c2e', font: 'bold 40px Arial' });
  sign(B, 'WOMEN', 28.6, 1.6, 23.62, 0, 0.26, 0.2, { bg: '#2a2c2e', font: 'bold 34px Arial' });
  const stalls = (x0, x1, n) => {
    const w = (x1 - x0) / n;
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * w;
      if (i > 0 && i < n) { B.box('stall', x, 0.15, 18.35, 0.03, 1.75, 1.5); g.rasterBox(x - 0.05, 17.6, x + 0.05, 19.1, 1.9); }
    }
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * w;
      // front panel pieces and an inward-swung door
      B.box('stall', xa + 0.08, 0.15, 19.1, 0.16, 1.75, 0.03);
      B.box('stall', xa + w - 0.08, 0.15, 19.1, 0.16, 1.75, 0.03);
      g.rasterBox(xa, 19.05, xa + 0.16, 19.15, 1.9); g.rasterBox(xa + w - 0.16, 19.05, xa + w, 19.15, 1.9);
      const open = 0.5 + r() * 0.9;
      B.push(xa + 0.17, 0.15, 19.1, -open);
      B.box('stall', (w - 0.34) / 2, 0, 0, w - 0.34, 1.7, 0.03);
      B.pop();
      // toilet
      const tx = xa + w / 2;
      B.box('porcelain', tx, 0, 17.95, 0.38, 0.42, 0.55); B.box('porcelain', tx, 0.42, 17.78, 0.4, 0.38, 0.18);
      g.rasterBox(tx - 0.2, 17.6, tx + 0.2, 18.25, 0.45, { occ: false });
    }
  };
  stalls(22.6, 25.4, 2);
  stalls(25.6, 29.4, 3);
  // sinks + mirrors
  for (const [x0, x1, wx, face] of [[22.6, 25.4, 22.62, 1], [25.6, 29.4, 29.38, -1]]) {
    const cx = face > 0 ? x0 + 0.28 : x1 - 0.28;
    B.box('laminate', cx, 0.82, 21.2, 0.56, 0.06, 2.0);
    B.box('wall_rest', cx, 0, 21.2, 0.5, 0.82, 1.9);
    const wallX = face > 0 ? x0 : x1;
    for (const z of [20.6, 21.8]) {
      B.cyl('porcelain', cx, 0.86, z, 0.17, 0.12, 0.06, 14);
      // faucet: a stem up from the counter by the wall, a spout out over the bowl
      B.box('steel', wallX + face * 0.05, 0.88, z, 0.03, 0.13, 0.03);
      B.box('steel', wallX + face * 0.11, 0.985, z, 0.13, 0.025, 0.025);
    }
    B.plane('mirror', wx + face * 0.012, 1.55, 21.2, 1.9, 0.9, face > 0 ? Math.PI / 2 : -Math.PI / 2);
    g.rasterBox(face > 0 ? x0 : x1 - 0.58, 20.15, face > 0 ? x0 + 0.58 : x1, 22.25, 0.88, { occ: false });
    B.box('plastic_gray', face > 0 ? x0 + 0.15 : x1 - 0.15, 0, 22.9, 0.3, 0.7, 0.3);
    B.box('steel', face > 0 ? x0 + 0.05 : x1 - 0.05, 1.2, 22.5, 0.1, 0.35, 0.28);
  }
  P.papers(B, 24, 20.2, { n: 3, seed: seed + 4, spread: 1.0 });
}

// Below ground the two core rooms that are restrooms on the office floors are service rooms instead:
// an electrical room (west, x 22.6..25.4) and a storage room (east, x 25.6..29.4), z 17.6..23.4,
// doors on the south wall. H is the floor's ceiling height.
export function serviceRooms(floor, B, g, { seed = 1 } = {}) {
  const r = mulberry32(seed * 57);
  const H = g.ceil;
  sign(B, 'ELECTRICAL', 24.75, 1.6, 23.62, 0, 0.5, 0.12, { bg: '#2a2c2e', font: 'bold 30px Arial' });
  sign(B, 'STORAGE', 28.75, 1.6, 23.62, 0, 0.4, 0.12, { bg: '#2a2c2e', font: 'bold 30px Arial' });
  // ---- electrical: plywood backboard on the west wall with two panelboards, conduit up into the slab
  B.box('plywood', 22.61, 0.3, 19.6, 0.02, 2.3, 2.6);
  for (const z of [18.9, 20.2]) {
    B.box('painted_metal', 22.67, 1.05, z, 0.1, 1.15, 0.5);
    B.box('painted_metal', 22.725, 1.1, z, 0.01, 1.05, 0.44); // door
    B.box('steel', 22.735, 1.6, z + 0.17, 0.01, 0.08, 0.025); // latch
    B.plane('paper', 22.731, 1.85, z - 0.05, 0.2, 0.26, Math.PI / 2); // circuit directory
    for (const dz of [-0.15, 0, 0.15]) B.cyl('steel_dark', 22.67, (2.2 + H) / 2, z + dz, 0.022, 0.022, H - 2.2, 8);
  }
  // dry-type transformer on a housekeeping pad against the north wall
  B.box('wall_conc', 24.3, 0, 18.25, 1.3, 0.1, 1.0);
  B.box('painted_metal', 24.3, 0.1, 18.2, 1.0, 1.15, 0.75);
  for (let k = 0; k < 6; k++) B.box('steel_dark', 23.9 + k * 0.16, 0.25, 18.575, 0.08, 0.5, 0.01);
  B.cyl('steel_dark', 24.0, (1.25 + H) / 2, 18.0, 0.035, 0.035, H - 1.25, 10);
  g.rasterBox(23.65, 17.6, 24.95, 18.75, 1.25);
  // a fused disconnect on the east wall by the door
  B.box('painted_metal', 25.34, 1.2, 22.4, 0.12, 0.5, 0.35);
  B.box('steel_dark', 25.27, 1.42, 22.4, 0.02, 0.05, 0.2);
  B.cyl('steel_dark', 25.34, (1.7 + H) / 2, 22.4, 0.02, 0.02, H - 1.7, 8);
  B.box('yellow_metal', 24.0, 0.004, 20.5, 1.4, 0.004, 0.06); // painted keep-clear line
  // ---- storage: shelving on both long walls, a mop bucket, a couple of cones
  bookshelfAt(B, g, 25.9, 19.4, -Math.PI / 2, 2.4, seed * 3 + 1);
  bookshelfAt(B, g, 29.1, 19.4, Math.PI / 2, 2.4, seed * 3 + 2);
  P.bucket(B, g, 27.5, 18.1);
  B.cyl('steel_dark', 27.65, 0.75, 18.1, 0.012, 0.012, 1.3, 6, 0, 0, 0.12); // mop handle, resting in the bucket
  for (const [x, z] of [[28.7, 22.6], [28.95, 22.9]]) { B.cyl('door_fire', x, 0.25, z, 0.03, 0.12, 0.46, 10); B.box('door_fire', x, 0, z, 0.3, 0.02, 0.3); }
  g.rasterBox(28.5, 22.4, 29.2, 23.1, 0.5, { occ: false });
  P.boxes(B, g, 26.25, 22.4, { n: 3, seed: seed + 9, spread: 0.4 }); // clear of the door's way in (x 26.9..27.9)
  void r;
}
function bookshelfAt(B, g, x, z, rot, len, seed) {
  // a steel shelving unit, back to the wall
  P.bookshelf(B, g, x, z, rot, { w: len, h: 2.1, d: 0.6, seed, mat: 'painted_metal', fill: 0.7 });
}

// a gently blinking work/emergency light fixture pair helper
export function emergency(floor, B, x, y, z, ry, { dist = 8, intensity = 1.6, flicker = 'buzz', on = () => G.flag('power'), snap = true } = {}) {
  // mount flush on the nearest wall, lamps facing the room (snap: false when x, z, ry already put it on a column)
  const m = snap ? wallMount(floor.grid, x, y, z, 0.04) : null;
  if (m) { x = m.x; z = m.z; ry = m.ry; }
  P.emergLight(B, x, y, z, ry);
  const fx = x + (m || !snap ? -Math.sin(ry) * 0.12 : 0), fz = z + (m || !snap ? -Math.cos(ry) * 0.12 : 0);
  floor.fixture({ x: fx, y: y - 0.15, z: fz, color: 0xffeccc, intensity: intensity * 5, dist, on, flicker });
}

// nearest wall within reach of (x, z) at height y: returns a point `off` in front of it and the ry that faces away
export function wallMount(g, x, y, z, off = 0.02, reach = 0.9) {
  let best = null;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const h = g.raycast(x, y, z, dx, 0, dz, reach);
    if (h && h.ny === 0 && (!best || h.t < best.t)) best = { t: h.t, dx, dz };
  }
  if (!best) return null;
  const wx = x + best.dx * best.t, wz = z + best.dz * best.t;
  // front faces away from the wall: (-sin ry, -cos ry) = (-dx, -dz)
  return { x: wx - best.dx * off, z: wz - best.dz * off, ry: Math.atan2(best.dx, best.dz) };
}

// lit troffers that only come back on emergency power
export function powerTroffers(floor, B, list, { intensity = 1.4, dist = 7, flicker = 'buzz' } = {}) {
  for (const [x, z, fl] of list) {
    P.troffer(B, x, floor.grid.ceil, z, { lit: true });
    floor.fixture({ x, y: floor.grid.ceil - 0.25, z, color: 0xe8eeff, intensity: intensity * 7, dist: dist * 1.3, on: () => G.flag('power'), flicker: fl || flicker });
  }
}

// a flat screen whose canvas can be redrawn; lit by emissive
export function screen(B, w, h, x, y, z, ry, draw, { res = 256, rx = 0 } = {}) {
  const t = canvasTex(Math.round(res * w / h), res, (c, cw, ch) => { c.fillStyle = '#020303'; c.fillRect(0, 0, cw, ch); });
  const m = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0, roughness: 0.55 });
  B.plane(m, x, y, z, w, h, ry, rx);
  const scr = {
    t, m,
    draw(fn) { const c = t.userData.canvas.getContext('2d'); fn(c, t.userData.canvas.width, t.userData.canvas.height); t.needsUpdate = true; },
    on(v = 1) { m.emissiveIntensity = v; },
  };
  if (draw) scr.draw(draw);
  return scr;
}

// scripted camera move for ladders and hatches: eye positions p0 -> p1 (world), fades through black at the middle
// when the move crosses a slab. Ends with the player standing at end {x,y,z,yaw}.
export function climb({ p0, p1, yaw0, yaw1 = yaw0, pitch0 = -0.5, pitch1 = 0, dur = 2.6, fade = true, end, onDone, steps = 6 }) {
  const pl = G.player, cam = G.cam;
  let t = 0, faded = false, back = false, lastRung = -1;
  pl.lockMove = true;
  if (G.flashlight) G.flashlight.q.copy(cam.quaternion);
  pl.camAnim = (dt) => {
    t += dt;
    const k = Math.min(1, t / dur), e = easeInOut(k);
    const x = lerp(p0.x, p1.x, e), y = lerp(p0.y, p1.y, e), z = lerp(p0.z, p1.z, e);
    const rung = Math.floor(k * steps);
    if (rung !== lastRung && k < 0.98) { lastRung = rung; G.audio.play('step', { surface: 'metal', v: 0.6, pos: { x, y: y - 1, z }, rev: 0.4 }); }
    const bob = Math.sin(k * Math.PI * steps) * 0.025;
    if (fade && !faded && k > 0.4) { faded = true; G.ui.fadeBlack(1, 220); }
    if (fade && faded && !back && k > 0.56) { back = true; G.ui.fadeBlack(0, 380); }
    const yw = yaw0 + angDiff(yaw0, yaw1) * smoothK(k, 0.75, 1);
    const pt = lerp(pitch0, pitch1, smoothK(k, 0.1, 0.9));
    cam.position.set(x, y + bob, z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pt, yw, Math.sin(k * Math.PI * steps * 0.5) * 0.01);
    cam.updateMatrixWorld();
    pl.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    pl.pos.set(x, y - 1.62, z);
    if (k >= 1) {
      pl.setPose(end.x, end.y, end.z, end.yaw ?? yw, pt);
      pl.zone = G.world.zoneFor(pl.pos, pl.zone);
      pl.eye = 1.62;
      pl.lockMove = false;
      if (onDone) onDone();
      return false;
    }
    return true;
  };
}
function smoothK(k, a, b) { const t = clamp((k - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// pipe run with a label band every few meters; pts are [x,y,z] in floor-local space
export function pipeRun(B, mat, pts, r = 0.06) {
  for (let i = 0; i < pts.length - 1; i++) B.pipe(mat, pts[i], pts[i + 1], r, 8);
  for (let i = 1; i < pts.length - 1; i++) B.sphere(mat, pts[i][0], pts[i][1], pts[i][2], r * 1.15);
}

// ---- pipe fittings: so a run always starts and stops at something ----
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fm = new THREE.Matrix4(), _fy = new THREE.Vector3(0, 1, 0);
// a solid (closed) cylinder from a to b; a fitting, not a pipe (the pipe audit doesn't treat it as a run)
export function pipeHelpCyl(B, mat, a, b, r, seg = 12) {
  _fa.set(...a); _fb.set(...b);
  const len = Math.max(1e-4, _fa.distanceTo(_fb));
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  _fq.setFromUnitVectors(_fy, _fb.clone().sub(_fa).normalize());
  _fm.compose(_fa.clone().add(_fb).multiplyScalar(0.5), _fq, new THREE.Vector3(1, 1, 1));
  B.add(mat, geo, _fm.clone());
}
const unitDir = (p, q) => { const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
const along = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
// a screwed cap on the end p of a run that comes from q
export function pipeCap(B, mat, p, q, r) {
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.02), along(p, d, r * 0.55), r * 1.2, 12);
  pipeHelpCyl(B, mat, along(p, d, r * 0.55), along(p, d, r * 0.75), r * 0.9, 12);
}
// an escutcheon plate where a pipe at p, running from q, goes into a wall, floor, ceiling or beam
export function pipeCollar(B, mat, p, q, r) {
  // a run's own end collar and a hand-placed one can land on the same spot: one collar only
  const seen = B._collars || (B._collars = []);
  if (seen.some((c) => Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) < 0.03 && Math.abs(c[3] - r) < 0.02)) return;
  seen.push([p[0], p[1], p[2], r]);
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.012), along(p, d, 0.004), r * 1.9, 16);
  pipeHelpCyl(B, mat, along(p, d, -0.05), along(p, d, 0.0), r * 1.15, 12);
}
// a flanged joint ring on a run at p (flanges every so often on a big pipe)
export function pipeFlange(B, mat, p, q, r) {
  const d = unitDir(p, q);
  pipeHelpCyl(B, mat, along(p, d, -0.015), along(p, d, 0.015), r * 1.45, 14);
}
// a gate valve with its handwheel, on a run at p (q: a point further along the run); wheel faces 'up'
export function pipeValve(B, mat, p, q, r, up = [0, 1, 0], wheel = 'steel_dark') {
  const d = unitDir(q, p);
  pipeHelpCyl(B, mat, along(p, d, -r * 1.3), along(p, d, r * 1.3), r * 1.35, 12);
  pipeHelpCyl(B, mat, along(p, d, -r * 1.5), along(p, d, -r * 1.3), r * 1.6, 14);
  pipeHelpCyl(B, mat, along(p, d, r * 1.3), along(p, d, r * 1.5), r * 1.6, 14);
  const s0 = along(p, up, r * 1.2), s1 = along(p, up, r * 1.2 + 0.16);
  pipeHelpCyl(B, mat, s0, along(p, up, r * 1.2 + 0.08), r * 0.75, 10); // bonnet
  pipeHelpCyl(B, 'steel', along(p, up, r * 1.2 + 0.08), s1, 0.012, 6); // stem
  const geo = new THREE.TorusGeometry(Math.max(0.07, r * 1.6), 0.012, 6, 18);
  _fq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...up));
  _fm.compose(new THREE.Vector3(...s1), _fq, new THREE.Vector3(1, 1, 1));
  B.add(wheel, geo, _fm.clone());
  for (let k = 0; k < 3; k++) {
    const ang = k * Math.PI * 2 / 3, rr = Math.max(0.07, r * 1.6);
    // three spokes in the wheel's plane
    const e1 = new THREE.Vector3(1, 0, 0).applyQuaternion(_fq), e2 = new THREE.Vector3(0, 1, 0).applyQuaternion(_fq);
    const tip = new THREE.Vector3(...s1).addScaledVector(e1, Math.cos(ang) * rr).addScaledVector(e2, Math.sin(ang) * rr);
    pipeHelpCyl(B, wheel, s1, [tip.x, tip.y, tip.z], 0.007, 5);
  }
}
// clevis hangers along a straight run a -> b (horizontal), rods up to the slab at ceilY, every 'step' metres
export function pipeHangers(B, a, b, r, ceilY, { step = 3, from = 1.0, mat = 'steel_dark' } = {}) {
  const d = unitDir(b, a), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const side = Math.abs(d[0]) > 0.5 ? [0, 0, 1] : [1, 0, 0];
  for (let t = from; t < len - 0.3; t += step) {
    const p = along(a, d, t);
    const top = p[1] + r + 0.03;
    B.box(mat, p[0], top, p[2], 0.012, ceilY - top, 0.012); // threaded rod into the slab
    B.box(mat, p[0], ceilY - 0.008, p[2], 0.05, 0.008, 0.05); // its anchor plate
    // the clevis: a strap around the pipe, from the rod down under it
    const w = r + 0.012;
    B.box(mat, p[0] + side[0] * w, p[1] - r - 0.012, p[2] + side[2] * w, 0.03 * (side[0] ? 0.4 : 1) + 0.006, 2 * r + 0.045, 0.03 * (side[2] ? 0.4 : 1) + 0.006);
    B.box(mat, p[0] - side[0] * w, p[1] - r - 0.012, p[2] - side[2] * w, 0.03 * (side[0] ? 0.4 : 1) + 0.006, 2 * r + 0.045, 0.03 * (side[2] ? 0.4 : 1) + 0.006);
    B.box(mat, p[0], p[1] - r - 0.017, p[2], side[0] ? 2 * w + 0.012 : 0.03, 0.012, side[2] ? 2 * w + 0.012 : 0.03);
    B.box(mat, p[0], p[1] + r + 0.017, p[2], side[0] ? 2 * w + 0.012 : 0.03, 0.012, side[2] ? 2 * w + 0.012 : 0.03);
  }
}
// trapeze hangers for two pipes stacked one over the other along a horizontal run a -> b: two rods down
// from the slab either side, with a strut under each pipe; ys are the two pipes' heights (top first)
export function pipeTrapeze(B, a, b, r, ys, ceilY, { step = 3, from = 1.0, mat = 'steel_dark' } = {}) {
  const d = unitDir(b, a), len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const sx = Math.abs(d[0]) > 0.5 ? 0 : 1, sz = 1 - sx, o = r + 0.07;
  for (let t = from; t < len - 0.3; t += step) {
    const p = along(a, d, t), lo = Math.min(...ys) - r - 0.04;
    for (const s of [-1, 1]) {
      B.box(mat, p[0] + s * o * sx, lo, p[2] + s * o * sz, 0.012, ceilY - lo, 0.012);
      B.box(mat, p[0] + s * o * sx, ceilY - 0.008, p[2] + s * o * sz, 0.05, 0.008, 0.05);
    }
    for (const y of ys) B.box(mat, p[0], y - r - 0.04, p[2], sx ? 2 * o + 0.05 : 0.042, 0.04, sz ? 2 * o + 0.05 : 0.042);
  }
}
// an upright sprinkler head standing on a run at p (pipe radius r)
export function sprinklerHead(B, p, r, { down = false } = {}) {
  const s = down ? -1 : 1, y0 = p[1] + s * r * 0.8;
  pipeHelpCyl(B, 'brass', [p[0], y0, p[2]], [p[0], y0 + s * 0.035, p[2]], 0.011, 8);
  pipeHelpCyl(B, 'brass', [p[0], y0 + s * 0.035, p[2]], [p[0], y0 + s * 0.07, p[2]], 0.006, 6);
  pipeHelpCyl(B, 'brass', [p[0], y0 + s * 0.068, p[2]], [p[0], y0 + s * 0.076, p[2]], 0.026, 12); // deflector
}

// ---- cubicles ----
// a row of back-to-back cubicles along x: spine at zc, side partitions every w cells, depth cells each side
export function cubeRowX(m, x0, x1, zc, { w = 3, depth = 2, sides = [-1, 1] } = {}) {
  for (let x = x0; x <= x1; x++) m.set(x, zc, 'p');
  for (let x = x0; x <= x1; x += w) for (const s of sides) for (let d = 1; d <= depth; d++) m.set(x, zc + s * d, 'p');
}
export function cubeRowZ(m, z0, z1, xc, { w = 3, depth = 2, sides = [-1, 1] } = {}) {
  for (let z = z0; z <= z1; z++) m.set(xc, z, 'p');
  for (let z = z0; z <= z1; z += w) for (const s of sides) for (let d = 1; d <= depth; d++) m.set(xc + s * d, z, 'p');
}
// desks + chairs in cubicles made by cubeRowX. Desk backs onto the spine. cb(info) may return false to skip
// the default furniture, or decorate around it. info: {x, z (desk centre), rot, s, i, cx (cubicle centre along x)}
export function cubeDesksX(B, g, x0, x1, zc, { w = 3, sides = [-1, 1], seed = 1, cb } = {}) {
  const r = mulberry32(seed);
  let i = 0;
  for (let x = x0; x + w <= x1; x += w) for (const s of sides) {
    const cx = x + w / 2 + 0.5, dz = zc + 0.5 + s * 0.48;
    const rot = s < 0 ? 0 : Math.PI;
    i++;
    const info = { x: cx, z: dz, rot, s, i, axis: 'x' };
    if (cb && cb(info) === false) continue;
    P.desk(B, g, cx, dz, rot, { seed: seed * 31 + i, w: 1.7, d: 0.7 });
    if (r() < 0.86) P.chair(B, g, cx + (r() - 0.5) * 0.5, dz + s * (0.78 + r() * 0.3), (s < 0 ? Math.PI : 0) + (r() - 0.5) * 1.4, { seed: i });
    if (r() < 0.3) P.bin(B, g, cx + (r() < 0.5 ? -1.12 : 1.12), dz + s * 0.05);
    if (r() < 0.3) P.papers(B, cx, dz + s * 1.25, { n: 2 + Math.floor(r() * 4), seed: seed + i, spread: 0.7 });
  }
}
export function cubeDesksZ(B, g, z0, z1, xc, { w = 3, sides = [-1, 1], seed = 1, cb } = {}) {
  const r = mulberry32(seed);
  let i = 0;
  for (let z = z0; z + w <= z1; z += w) for (const s of sides) {
    const cz = z + w / 2 + 0.5, dx = xc + 0.5 + s * 0.48;
    const rot = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    i++;
    const info = { x: dx, z: cz, rot, s, i, axis: 'z' };
    if (cb && cb(info) === false) continue;
    P.desk(B, g, dx, cz, rot, { seed: seed * 31 + i, w: 1.7, d: 0.7 });
    if (r() < 0.86) P.chair(B, g, dx + s * (0.78 + r() * 0.3), cz + (r() - 0.5) * 0.5, (s < 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 1.4, { seed: i });
    if (r() < 0.3) P.bin(B, g, dx + s * 0.05, cz + (r() < 0.5 ? -1.12 : 1.12));
    if (r() < 0.3) P.papers(B, dx + s * 1.25, cz, { n: 2 + Math.floor(r() * 4), seed: seed + i, spread: 0.7 });
  }
}
// rect minus holes -> list of rects (grid split on the hole edges)
export function rectMinus(x0, z0, x1, z1, holes) {
  const xs = [x0, x1], zs = [z0, z1];
  for (const h of holes) { if (h[0] > x0 && h[0] < x1) xs.push(h[0]); if (h[2] > x0 && h[2] < x1) xs.push(h[2]); if (h[1] > z0 && h[1] < z1) zs.push(h[1]); if (h[3] > z0 && h[3] < z1) zs.push(h[3]); }
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const out = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let run = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], c = zs[j], d = zs[j + 1];
      if (b - a < 1e-4 || d - c < 1e-4) continue;
      const mx = (a + b) / 2, mz = (c + d) / 2;
      const inHole = holes.some((h) => mx > h[0] && mx < h[2] && mz > h[1] && mz < h[3]);
      if (inHole) { if (run) { out.push(run); run = null; } continue; }
      if (run && Math.abs(run[2] - a) < 1e-4) run[2] = b; else { if (run) out.push(run); run = [a, c, b, d]; }
    }
    if (run) out.push(run);
  }
  return out;
}
// a 2ft ceiling tile opening (x0,z0 on the 0.6m tile grid) inside one ceiling cell the floor def skips.
// Fills the rest of the cell, adds the T-bar grid around it. Returns the hole rect.
export function tileHole(floor, B, x0, z0, { mat = 'ce_tile', void: voidAbove = false } = {}) {
  const H = floor.grid.ceil;
  const cx = Math.floor(x0 + 0.01), cz = Math.floor(z0 + 0.01);
  const hole = [x0, z0, x0 + 0.6, z0 + 0.6];
  for (const r of rectMinus(cx, cz, cx + 1, cz + 1, [hole])) B.flat(mat, r[0], r[1], r[2], r[3], H, false);
  // T-bar edges (they hang 2cm below the tile face)
  B.box('frame_light', x0 + 0.3, H - 0.02, z0, 0.62, 0.025, 0.024);
  B.box('frame_light', x0 + 0.3, H - 0.02, z0 + 0.6, 0.62, 0.025, 0.024);
  B.box('frame_light', x0, H - 0.02, z0 + 0.3, 0.024, 0.025, 0.62);
  B.box('frame_light', x0 + 0.6, H - 0.02, z0 + 0.3, 0.024, 0.025, 0.62);
  if (voidAbove) {
    B.box('black', x0 + 0.3, H + 0.45, z0 + 0.3, 0.6, 0.02, 0.6);
    for (const [x, z, w, d] of [[x0 + 0.3, z0, 0.6, 0.01], [x0 + 0.3, z0 + 0.6, 0.6, 0.01], [x0, z0 + 0.3, 0.01, 0.6], [x0 + 0.6, z0 + 0.3, 0.01, 0.6]]) B.box('black', x, H, z, w, 0.45, d);
  }
  (floor.ceilHoles ||= []).push({ x: x0 + 0.3, z: z0 + 0.3, hole });
  return hole;
}
// a ceiling tile as a movable mesh with world-aligned UVs (so its pattern matches the ceiling around it)
export function tileMesh(x0, z0, { top = 'ce_tile_dirty', bottom = 'ce_tile' } = {}) {
  const grp = new THREE.Group();
  const mk = (mat, up) => {
    const geo = new THREE.PlaneGeometry(0.6, 0.6);
    geo.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) { const wx = x0 + 0.3 + pos.getX(i), wz = z0 + 0.3 + pos.getZ(i); uv.setXY(i, wx, up ? -wz : wz); }
    const m = new THREE.Mesh(geo, M(mat)); m.position.y = up ? 0.012 : 0; m.receiveShadow = true; m.castShadow = true;
    grp.add(m);
  };
  mk(bottom, false); mk(top, true);
  return grp;
}
// keyframed first-person camera move. keys: [{t:0..1, x, y, z (eye, world), yaw, pitch}].
// events: [{t, fn}] fired once. end: {x, y, z, yaw, pitch, eye, forced, special}
export function camPath({ keys, dur, end, events = [], onDone, shake = 0 }) {
  const pl = G.player, cam = G.cam;
  let t = 0;
  const fired = new Set();
  pl.lockMove = true;
  if (G.flashlight) G.flashlight.q.copy(cam.quaternion);
  pl.camAnim = (dt) => {
    t += dt;
    const k = Math.min(1, t / dur);
    events.forEach((e, i) => { if (!fired.has(i) && k >= e.t) { fired.add(i); e.fn(); } });
    let i = 0;
    while (i < keys.length - 2 && k > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    const u = clamp((k - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
    const e = b.ease === 'in' ? u * u : b.ease === 'out' ? 1 - (1 - u) * (1 - u) : b.ease === 'lin' ? u : u * u * (3 - 2 * u);
    const x = lerp(a.x, b.x, e), y = lerp(a.y, b.y, e), z = lerp(a.z, b.z, e);
    const yw = a.yaw + angDiff(a.yaw, b.yaw) * e, pt = lerp(a.pitch, b.pitch, e);
    const sh = shake * (b.shake ?? 1);
    cam.position.set(x + (Math.random() - 0.5) * sh, y + (Math.random() - 0.5) * sh, z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pt, yw, lerp(a.roll || 0, b.roll || 0, e));
    cam.updateMatrixWorld();
    pl.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    pl.pos.set(x, y - 1.62, z);
    if (k >= 1) {
      if ('special' in end) G.world.special = end.special;
      pl.setPose(end.x, end.y, end.z, end.yaw ?? yw, end.pitch ?? pt);
      pl.forced = end.forced ?? null;
      pl.eye = end.eye ?? 1.62;
      pl.zone = G.world.zoneFor(pl.pos, pl.zone);
      pl.lockMove = false;
      if (onDone) onDone();
      return false;
    }
    return true;
  };
}
