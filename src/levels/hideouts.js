// What you can hide in: lockers, cupboards, wardrobes, the empty section of a machine, a crate, a restroom stall, the space
// under a desk. Each is a real, hollow thing with a working door, built where such a thing would stand anyway, and it signs
// itself up with game/hiding.js. All of them face local -z (their back is +z) before `rot` turns them, like the props do.
import { hungCoat } from '../world/soft.js';
import * as THREE from 'three';
import { Builder } from '../world/builder.js';
import { HIDING, hide } from '../game/hiding.js';
import { outline } from '../game/outline.js';
import { foot, wallReg } from '../world/props.js';
import { gripOn, WIDE } from '../game/hidemoves.js';
import { Floor } from '../world/floor.js';
import { clamp, lerp, smooth } from '../util.js';
import { M, defineMat } from '../render/materials.js';

const place = (x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }); };
// the box [x0, y0, z0, x1, y1, z1] round a local one
function boxOf(at, lx0, lz0, lx1, lz1, y0, y1) {
  const q = [at(lx0, lz0), at(lx1, lz0), at(lx0, lz1), at(lx1, lz1)], X = q.map((p) => p.x), Z = q.map((p) => p.z);
  return [Math.min(...X), y0, Math.min(...Z), Math.max(...X), y1, Math.max(...Z)];
}
defineMat('hide_in', () => new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 1 })); // the inside of one, never lit enough to see by
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a leaf w wide, from its hinge along local +x (dir 1) or -x (dir -1), its outer face to -z, with an opening [u0, u1] x [v0, v1]
// filled by blades: 'h' level ones, 'v' upright ones, null nothing. Heights are from the leaf's own bottom edge
function leaf(B, { w, h, t = 0.02, dir = 1, mat, vent = null, handle = 'steel', slots = [], trim = null }) {
  const bx = (u0, u1, v0, v1, m = mat, z = 0, d = t) => { B.box(m, dir * (u0 + u1) / 2, v0, z, u1 - u0, v1 - v0, d, 0, 0, 0, 1); if (m === mat && !z) B.box('hide_in', dir * (u0 + u1) / 2, v0 + 0.002, t / 2 + 0.004, u1 - u0 - 0.004, v1 - v0 - 0.004, 0.003); };
  const V = [vent, ...slots].filter(Boolean).sort((a, b) => a.v0 - b.v0);
  let y = 0;
  for (const q of V) {
    if (q.v0 > y) bx(0, w, y, q.v0);
    bx(0, q.u0, q.v0, q.v1); bx(q.u1, w, q.v0, q.v1); y = q.v1;
    if (q.type === 'h') { const n = q.n, p = (q.v1 - q.v0) / n; for (let i = 0; i < n; i++) B.box(q.mat || mat, dir * (q.u0 + q.u1) / 2, q.v0 + (i + 0.5) * p - q.b / 2, -0.004, q.u1 - q.u0 + 0.01, q.b, q.d || 0.02, 0, q.tilt ?? 0.5); }
    if (q.type === 'v') { const n = q.n, p = (q.u1 - q.u0) / n; for (let i = 0; i < n; i++) B.box(q.mat || mat, dir * (q.u0 + (i + 0.5) * p), q.v0 - 0.005, 0, q.b, q.v1 - q.v0 + 0.01, q.d || t); }
  }
  if (y < h) bx(0, w, y, h);
  if (trim) for (const [u0, u1, v0, v1] of trim) bx(u0, u1, v0, v1, mat, -t / 2 - 0.003, 0.008);
  if (handle) { const hx = dir * (w - 0.055), hy = 0.88; B.box(handle, hx, hy, -t / 2 - 0.022, 0.022, 0.13, 0.014); for (const e of [0.012, 0.106]) B.box(handle, hx, hy + e, -t / 2 - 0.009, 0.016, 0.012, 0.018); }
}

// a hollow box with a door or a pair of them. Everything a kind needs to look like itself is in the options:
//   w, d, h: outside; base: how high its floor is; mat; vent: see leaf(); two: a pair of doors; gap: how far a pair stands short of
//   meeting when shut; swing: how far a door opens; stand: how far out in front you stand; eye; extra(B): what else is part of it
export function boxHide(floor, B, g, o) {
  const { id, kind = 'cabinet', x, z, rot, w = 0.92, d = 0.52, h = 1.95, base = 0.08, mat = 'painted_metal', side = mat, t = 0.02, two = false, gap = 0, swing = 1.75, stand = 0.78, eye = 1.6, vent = null, slots = [], hinge = 1, handle = 'steel', front = 0, trim = null, reg = kind, top = true, back = true } = o;
  const at = place(x, z, rot), H2 = d / 2;
  B.push(x, 0, z, rot); wallReg(B, reg, w, d, h);
  const s = 0.018;
  if (back) B.box(side, 0, base, H2 - s / 2, w - 0.004, h - base - 0.003, s, 0, 0, 0, 1);
  for (const q of [-1, 1]) B.box(side, q * (w / 2 - s / 2), 0, 0, s, h, d, 0, 0, 0, 1);
  if (top) B.box(side, 0, h - s, 0, w, s, d, 0, 0, 0, 1);
  B.box(side, 0, 0, 0.01, w - 0.01, base, d - 0.03, 0, 0, 0, 1);
  // and dark inside
  B.box('hide_in', 0, base, H2 - s - 0.004, w - 2 * s, h - base - s, 0.003); for (const q of [-1, 1]) B.box('hide_in', q * (w / 2 - s - 0.004), base, 0, 0.003, h - base - s, d - 2 * s); if (top) B.box('hide_in', 0, h - s - 0.006, 0, w - 2 * s, 0.003, d - 2 * s);
  if (o.extra) o.extra(B);
  B.pop();
  // the doors, each on its own hinge
  const lw = two ? (w - 0.012) / 2 - gap / 2 : w - 0.012, leaves = [], dh = h - base - s - 0.008, root = new THREE.Group(); root.position.set(x, 0, z); root.rotation.y = rot;
  for (const q of two ? [1, -1] : [hinge]) {
    const pv = new THREE.Group(); pv.position.set(-q * (w / 2 - 0.006), base + 0.004, -H2 - t / 2 + front); const LB = new Builder();
    leaf(LB, { w: lw, h: dh, t, dir: q, mat, vent: vent && { ...vent, v0: vent.y0 - base, v1: vent.y1 - base }, slots: slots.map((k) => ({ ...k, v0: k.y0 - base, v1: k.y1 - base })), handle, trim });
    // (a wide one has a pull on its back, as far along it as an arm goes)
    if (lw - 0.012 > WIDE + 0.25) { LB.box('steel', q * WIDE, 0.94, t / 2 + 0.03, 0.02, 0.16, 0.014); for (const e of [0.006, 0.142]) LB.box('steel', q * WIDE, 0.94 + e, t / 2 + 0.012, 0.014, 0.012, 0.026); }
    if (o.leafExtra) o.leafExtra(LB, q, lw, dh);
    LB.finish(pv); outline([[q * lw / 2, 0, 0, lw, dh, t]], pv); root.add(pv); leaves.push([pv, q]); // (the outline takes the leaf whole, not the gaps in its vents)
  }
  // the inside of a door, its handle: not drawn from across the building
  const small = []; for (const [pv] of leaves) pv.traverse((m) => { if (m.isMesh && m.material === M('hide_in')) { m.castShadow = false; small.push(m); } else if (m.isMesh && handle && m.material === M(handle) && handle !== mat) small.push(m); });
  outline([[0, 0, 0, w, h, d]], root); floor.group.add(root);
  foot(g, x, z, w, d + 0.06, rot, h);
  const F = at(0, -H2 - stand), A = at(o.ax || 0, o.az ?? -0.06);
  return hide(floor, {
    id, kind, mat: o.sound || 'metal', front: { x: F.x, z: F.z }, at: { x: A.x, y: 0, z: A.z }, eye, yaw: wrap(rot), door: true, rest: o.rest ?? 0.09, obj: root,
    grips: leaves.map(([pv, q]) => gripOn(pv, { out: handle ? [q * (lw - 0.055), 0.945, -t / 2 - 0.022] : [q * (lw - 0.006), 1.0, -t / 2], hold: [q * (lw - 0.012), 1.02, t / 2 + 0.008], push: [q * lw * 0.6, 1.12, t / 2] })), small, reach: o.reach || 1.95,
    look: { range: 0.75, up: 0.45, down: 0.5, lean: 0.07, ...(o.look || {}) },
    hit: boxOf(at, -w / 2, -H2 - 0.09, w / 2, H2, 0.05, h),
    // (solo { i, w }: only door i of the pair is being opened, and the other stays as it is)
    set(k) { const one = two && this.solo; leaves.forEach(([pv, q], i) => { const j = one && one.i !== i ? lerp(k, Math.min(k, this.rest), one.w) : k; pv.rotation.y = q * swing * (two && i ? j * lerp(0.35, 1, smooth(clamp((j - 0.09) / 0.25, 0, 1))) : j); }); },
    tilt(k) { const [pv, q] = leaves[0]; pv.rotation.z = -q * 0.09 * k; pv.position.y = base + 0.004 - 0.02 * k; },
  });
}

// ---------- the kinds ----------
// one steel locker in a run of them, tall enough to stand in: louvres at the top, where your eyes are, and by your feet
export const lockerHide = (floor, B, g, o) => boxHide(floor, B, g, {
  kind: 'locker', w: 0.5, d: 0.52, h: 1.9, base: 0.1, stand: 0.8, t: 0.016, swing: 1.8, reg: 'lockers',
  vent: { type: 'h', u0: 0.08, u1: 0.41, y0: 1.47, y1: 1.76, n: 9, b: 0.013, d: 0.016, tilt: 0.55 },
  slots: [{ type: 'h', u0: 0.1, u1: 0.39, y0: 0.24, y1: 0.36, n: 4, b: 0.014, d: 0.016, tilt: 0.55 }],
  extra: (b) => { b.box('steel', 0, 1.8, 0.05, 0.46, 0.014, 0.014); for (const x of [-0.12, 0.12]) { b.box('steel', x, 1.755, 0.05, 0.008, 0.05, 0.008); b.box('steel', x, 1.755, 0.035, 0.008, 0.008, 0.035); } },
  ...o,
});
// a steel storage cupboard, a pair of doors that don't quite meet any more
export const cupboardHide = (floor, B, g, o) => boxHide(floor, B, g, {
  kind: 'cabinet', w: 0.96, d: 0.56, h: 1.98, base: 0.07, two: true, gap: 0.065, az: -0.11, stand: 0.8, swing: 1.7, eye: 1.58, look: { range: 0.8, lean: 0.12 }, ...o,
});
// a wooden wardrobe with louvred doors, a rail and what was left on it pushed to one end
export const wardrobeHide = (floor, B, g, o) => {
  const wood = o.mat || 'walnut';
  return boxHide(floor, B, g, {
    kind: 'closet', w: 1.1, d: 0.62, h: 2.06, base: 0.09, two: true, gap: 0.012, stand: 0.85, swing: 1.65, sound: 'wood', handle: 'brass', t: 0.024,
    vent: { type: 'h', u0: 0.07, u1: 0.46, y0: 1.24, y1: 1.94, n: 15, b: 0.022, d: 0.02, tilt: 0.7 },
    slots: [{ type: 'h', u0: 0.07, u1: 0.46, y0: 0.2, y1: 1.12, n: 20, b: 0.034, d: 0.02, tilt: 0.7 }],
    ax: -0.12, az: -0.1, look: { range: 0.85, lean: 0.12 },
    extra: (b) => { b.cyl('brass', 0, 1.86, 0.02, 0.012, 0.012, 1.06, 8, 0, 0, Math.PI / 2); if (o.coats !== false) for (const [x, k] of [[0.42, 1], [0.35, 0.92]]) { b.push(x, 1.77, 0.03, Math.PI / 2 + 0.1 * (x - 0.38)); hungCoat(b, k < 1 ? 'coat2' : 'coat', { l: 0.98 * k, w: 0.43, d: 0.07, sleeves: false, flat: false, hanger: true, seed: k * 9 }); b.pop(); b.box('steel', x, 1.75, 0.03, 0.006, 0.12, 0.006); } },
    ...o, mat: wood,
  });
};

// under a desk: down in the knee hole with your back against its panel, the top over your head, looking out of the open side; and if
// there's room behind it, round and down on your elbows to see out under the panel. Every desk that's been put up with a knee hole
// (props.knee) gets this once the floor is furnished, wherever it stands: k is in the desk's own axes, its open side -z
export function kneeHide(floor, g, k) {
  const { x, z, rot, d, x0, x1, top = 0.72, gap = 0 } = k, at = place(x, z, rot), mid = (x0 + x1) / 2, back = (k.back ?? d / 2 - 0.06);
  const walk = (p) => { const i = Math.floor(p.x * 5), j = Math.floor(p.z * 5); return g.in(i, j) && g.walk[g.si(i, j)] && (g.clear ? g.clear[g.si(i, j)] / 5 : 1) >= 0.42; };
  // where you stand to get in: straight out from it, or as near to that as the chair lets you
  let F = null, best = 9;
  for (const o of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8]) for (const s of [0.6, 0.7, 0.8, 0.95, 1.1, 1.25]) { const p = at(mid + o, -d / 2 - s), c = Math.abs(o) * 0.9 + Math.abs(s - 0.7); if (c < best && walk(p)) { best = c; F = p; } }
  if (!F || x1 - x0 < 0.5) { HIDING_NO.list.push([floor.level, x, z, F ? 'narrow' : 'no way in']); return null; }
  const eye = k.eye ?? Math.min(0.56, top - 0.25), az = back - 0.17, A = at(mid, az), bk = at(mid, d / 2 + 0.05), e = at(mid, d / 2 + 1.05);
  const see = gap >= 0.2 && !g.raycast(bk.x, 0.15, bk.z, e.x - bk.x, 0, e.z - bk.z, 1);
  const box = k.box || [[0, 0, 0, k.w, top + 0.04, d]], obj = outline(box); obj.position.set(x, 0, z); obj.rotation.y = rot; floor.group.add(obj);
  const n = (v) => Math.round(v * 10);
  return hide(floor, {
    id: k.id || `d${floor.level}:${n(x)},${n(z)}`, kind: 'desk', mat: 'cloth', front: { x: F.x, z: F.z }, at: { x: A.x, y: 0, z: A.z }, eye, yaw: wrap(rot), inYaw: wrap(rot + Math.PI), outYaw: wrap(rot),
    door: false, span: x1 - x0, top: top + 0.04, open: d / 2 + az, bias: 0.45, reach: 2.3, obj, low: see ? { eye: gap - 0.06, fwd: 0.18 } : null, look: { range: see ? 2.85 : 1.3, up: 0.35, down: 0.55, lean: Math.min(0.1, (x1 - x0) / 2 - 0.2) },
    hit: boxOf(at, -k.w / 2, -d / 2, k.w / 2, d / 2, 0.04, top + 0.05),
  });
}
export const HIDING_NO = { list: [] }; // (tests: desks there's no getting under)
export function kneesHide(floor) { for (const k of floor.grid.knees || []) kneeHide(floor, floor.grid, k); }
Floor.furnished = kneesHide; HIDING.no = HIDING_NO.list;
