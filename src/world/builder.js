// Accumulates primitive geometries per material and merges them into a few meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from '../render/materials.js';
import { standIn } from '../game/outline.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

const boxCache = new Map();
function unitBox() { if (!boxCache.has('b')) boxCache.set('b', new THREE.BoxGeometry(1, 1, 1)); return boxCache.get('b'); }

// Every box, cylinder and pipe is made a hair bigger than asked, by one of six steps (0.4 to 2.4 mm a side) taken in
// turn, so two parts that were built to share a face (a cushion flush with its couch, a trim flush with its
// frame, the same box placed twice) never sit in exactly the same plane: there the depth buffer can't pick one
// and the surface flickers (z-fighting). Neighbouring parts get different steps, so one always wins. Too small
// to see; collision comes from the grid, not from these
// Flat planes (signs, notes, labels, screens) stand just clear of the biggest step off where they're put, toward
// the side they face, so they always win over the surface they're laid on (upright ones a builder seats on the
// wall behind are seated 2 mm proud of it instead).
// Outdoors, where you look from much further away and the depth buffer is coarser, the exterior's builders use
// four steps of 1.2 mm (zstep, zsteps)
let inflN = 0;
function solid(list, group) {
  const geo = mergeGeometries(list.map((g) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', (g.index ? g.toNonIndexed() : g).attributes.position.clone()); return q; }), false);
  return standIn(geo, group);
}

export class Builder {
  static trace = (typeof location !== 'undefined' && /[?&]trace\b/.test(location.search)) ? [] : null;
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.noShadow = new Set(); this.zstep = 0.0004; this.zsteps = 6; }
  inflate() { return this.zstep * (1 + (inflN++ % this.zsteps)); }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    const m = new THREE.Matrix4().compose(_p, _q, _s);
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  add(mat, geo, m = null) {
    const g = geo.index ? geo.clone() : geo.clone();
    const mm = this.top.clone();
    if (m) mm.multiply(m);
    g.applyMatrix4(mm);
    if (!g.attributes.uv) { const n = g.attributes.position.count; g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); }
    const g2 = g.index ? g : g;
    let arr = this.parts.get(mat);
    if (!arr) { arr = []; this.parts.set(mat, arr); }
    // strip extra attributes to keep merge compatible
    for (const k of Object.keys(g2.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g2.deleteAttribute(k);
    arr.push(g2.index ? g2 : g2);
    if (this.taps) for (const t of this.taps) t.push(g2);
    if (Builder.trace) {
      // debug (?trace): remember where every piece came from, so an audit hit can be traced to its source
      g2.computeBoundingBox(); const bb = g2.boundingBox;
      const frames = (new Error().stack || '').split('\n').slice(2, 9).map((l) => l.trim());
      const st = frames.map((l) => (l.split(' ')[1] || '?')).filter((n) => !n.startsWith('Builder.')).slice(0, 4).join(' < ');
      // the line of the bundle that made this piece (first frame outside the builder), as "line:col"
      const at = (frames.find((l) => !/Builder\./.test(l)) || '').match(/:(\d+):(\d+)\)?$/);
      globalThis.__BUILD_TRACE = Builder.trace;
      const rec = [typeof mat === 'string' ? mat : (mat.name || mat.type), bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z, st, at ? +at[1] : 0, this._inPipe ? 1 : 0, g2.index ? g2.index.count : g2.attributes.position.count];
      Builder.trace.push(rec);
      // per-builder list, handed to the meshes at finish() so audits can place each piece in the world
      if (!this.pieceMap) this.pieceMap = new Map();
      let pl = this.pieceMap.get(mat); if (!pl) this.pieceMap.set(mat, pl = []);
      pl.push(rec);
    }
    return this;
  }
  // the same pieces again as one plain shape, for the line round what you can use (game/outline.js): everything added between this and
  // calling what it gives back, which puts the shape in a group
  tap() {
    const t = []; (this.taps || (this.taps = [])).push(t);
    return (group) => { this.taps.splice(this.taps.indexOf(t), 1); return solid(t, group); };
  }
  // and for something nobody has said the shape of: the small pieces round where you aim at it
  around(x, y, z, r, group) {
    const b = new THREE.Box3(), c = new THREE.Vector3(), q = new THREE.Vector3(), L = [];
    for (const [, arr] of this.parts) for (const g of arr) { g.computeBoundingBox(); b.copy(g.boundingBox); b.getCenter(c); b.getSize(q); if (c.distanceTo(q.clone().set(x, y, z)) < r * 1.15 && Math.max(q.x, q.y, q.z) < r * 3 + 0.3) L.push(g); }
    return L.length ? solid(L, group) : null;
  }
  // box centered at x, bottom at y (y = bottom), size w(x), h(y), d(z)
  box(mat, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, uvScale = 0) {
    const k = this.inflate();
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y + h / 2, z); _s.set(w + 2 * k, h + 2 * k, d + 2 * k);
    _m.compose(_p, _q, _s);
    let geo = unitBox();
    if (uvScale) {
      geo = new THREE.BoxGeometry(1, 1, 1);
      const uv = geo.attributes.uv, n = geo.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
        const sx = nx > 0.5 ? d : w, sy = ny > 0.5 ? d : h;
        uv.setXY(i, uv.getX(i) * sx * uvScale, uv.getY(i) * sy * uvScale);
      }
    }
    return this.add(mat, geo, _m.clone());
  }
  // a box with the walls' uv (u = metres / 2, v = metres / 2.8 on every face), so tiled wall materials keep
  // their tiles square and the same size on it as on the grid walls
  wbox(mat, x, y, z, w, h, d, ry = 0) {
    const k = this.inflate();
    _e.set(0, ry, 0); _q.setFromEuler(_e); _p.set(x, y + h / 2, z); _s.set(w + 2 * k, h + 2 * k, d + 2 * k);
    _m.compose(_p, _q, _s);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const uv = geo.attributes.uv, n = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const su = nx > 0.5 ? d : w, sv = ny > 0.5 ? d : h;
      uv.setXY(i, uv.getX(i) * su / 2, uv.getY(i) * sv / 2.8);
    }
    return this.add(mat, geo, _m.clone());
  }
  cyl(mat, x, y, z, rt, rb, h, seg = 12, rx = 0, ry = 0, rz = 0) {
    const k = this.inflate();
    const geo = new THREE.CylinderGeometry(rt + k, rb + k, h + 2 * k, seg, 1);
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    return this.add(mat, geo, _m.clone());
  }
  // cylinder between two points
  pipe(mat, a, b, r, seg = 8) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    if (Builder.trace) {
      // debug (?trace): remember each pipe's two ends, so the audit can find runs that stop in midair
      const pa = va.clone().applyMatrix4(this.top), pb = vb.clone().applyMatrix4(this.top);
      const frames = (new Error().stack || '').split('\n').slice(2, 8).map((l) => l.trim());
      const st = frames.map((l) => (l.split(' ')[1] || '?')).filter((n) => !n.startsWith('Builder.') && !/pipeRun|pipeHelp/.test(n)).slice(0, 3).join(' < ');
      const at = (frames.find((l) => !/Builder\.|pipeRun|pipeHelp/.test(l)) || '').match(/:(\d+):(\d+)\)?$/);
      if (!this.pipeMap) this.pipeMap = new Map();
      let pl = this.pipeMap.get(mat); if (!pl) this.pipeMap.set(mat, pl = []);
      pl.push([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, r, st, at ? +at[1] : 0]);
    }
    const len = va.distanceTo(vb), k = this.inflate();
    const geo = new THREE.CylinderGeometry(r + k, r + k, len, seg, 1, true);
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const dir = vb.clone().sub(va).normalize();
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    _m.compose(mid, _q, _s.set(1, 1, 1));
    this._inPipe = true; this.add(mat, geo, _m.clone()); this._inPipe = false;
    return this;
  }
  sphere(mat, x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 10) {
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.75 | 0));
    _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz));
    return this.add(mat, geo, _m.clone());
  }
  plane(mat, x, y, z, w, h, ry = 0, rx = 0, rz = 0) {
    const geo = new THREE.PlaneGeometry(w, h);
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    const mm = _m.clone();
    // lifted off what it's laid on, unless it's an upright one that finish() seats on the wall behind (2 mm proud)
    const up = Math.abs(new THREE.Vector3(0, 0, 1).transformDirection(this.top.clone().multiply(mm)).y) < 0.2;
    if (!(this.mount && up)) geo.translate(0, 0, this.zstep * (this.zsteps + 1.5)); // clear of the biggest step
    this.add(mat, geo, mm);
    // remember upright planes (signs, posters, notes, labels) so finish() can seat them on what's behind
    if (this.mount) {
      const full = this.top.clone().multiply(mm);
      const n = new THREE.Vector3(0, 0, 1).transformDirection(full);
      if (Math.abs(n.y) < 0.2) {
        const arr = this.parts.get(mat);
        const c = new THREE.Vector3().setFromMatrixPosition(full);
        (this.planes || (this.planes = [])).push({ geo: arr[arr.length - 1], c, n, rec: this.pieceMap ? this.pieceMap.get(mat).at(-1) : null, hw: w / 2, hh: h / 2 });
      }
    }
    return this;
  }
  // seat each upright plane on the nearest surface behind it (a wall, or a board / box it is pinned to),
  // 2 mm proud of it, when that surface is within 6 cm. Planes that hang free stay where they are.
  seatPlanes() {
    if (!this.planes || !this.mount) return;
    const boxes = [];
    for (const [, arr] of this.parts) for (const g of arr) { if (this.planes.some((p) => p.geo === g)) continue; g.computeBoundingBox(); boxes.push(g.boundingBox); }
    for (const p of this.planes) {
      const bx = -p.n.x, bz = -p.n.z, l = Math.hypot(bx, bz); if (l < 1e-6) continue;
      let dx = bx / l, dz = bz / l;
      if (Math.abs(dx) < 1e-6) dx = 0; if (Math.abs(dz) < 1e-6) dz = 0;
      let best = this.mount(p.c.x, p.c.y, p.c.z, dx, dz, 0.15);
      // boxes behind: ray from slightly in front of the plane, against each box the plane's centre lines up with
      for (const b of boxes) {
        if (p.c.y < b.min.y - 1e-3 || p.c.y > b.max.y + 1e-3) continue;
        let t0 = -0.002, t1 = best ?? 0.15;
        let ok = true;
        for (const [o, d, lo, hi] of [[p.c.x, dx, b.min.x, b.max.x], [p.c.z, dz, b.min.z, b.max.z]]) {
          if (Math.abs(d) < 1e-6) { if (o < lo - 1e-3 || o > hi + 1e-3) { ok = false; break; } continue; }
          let a = (lo - o) / d, c = (hi - o) / d; if (a > c) { const tt = a; a = c; c = tt; }
          t0 = Math.max(t0, a); t1 = Math.min(t1, c);
          if (t0 > t1) { ok = false; break; }
        }
        if (ok && t0 > -0.002 && (best === null || t0 < best)) best = Math.max(0, t0);
      }
      if (best === null) continue;
      // seat it 2 mm proud of whatever is behind it: forward when it sits closer than that (or inside the
      // inflated face of the box it hangs on), back when it floats further off
      const mv = best - 0.002;
      if (Math.abs(mv) < 0.0003) continue;
      p.geo.translate(dx * mv, 0, dz * mv);
      p.c.x += dx * mv; p.c.z += dz * mv;
      if (p.rec) { p.rec[1] += dx * mv; p.rec[4] += dx * mv; p.rec[3] += dz * mv; p.rec[6] += dz * mv; }
    }
    // a label seated on the same wall as the panel it's stuck to would share its plane: step the smaller one
    // out 1.5 mm in front of the bigger (repeat for a stack: a note on a sign on a poster)
    const ps = this.planes.filter((p) => Math.hypot(p.n.x, p.n.z) > 0.9).sort((a, b) => b.hw * b.hh - a.hw * a.hh);
    for (let i = 1; i < ps.length; i++) {
      const p = ps[i], l = Math.hypot(p.n.x, p.n.z), nx = p.n.x / l, nz = p.n.z / l;
      for (let pass = 0; pass < 4; pass++) {
        let bumped = false;
        for (let j = 0; j < i; j++) {
          const q = ps[j], ql = Math.hypot(q.n.x, q.n.z);
          if (nx * q.n.x / ql + nz * q.n.z / ql < 0.999) continue;
          const ox = p.c.x - q.c.x, oz = p.c.z - q.c.z, depth = ox * nx + oz * nz;
          if (Math.abs(depth) > 0.0012) continue;
          const lat = Math.abs(-ox * nz + oz * nx), dy = Math.abs(p.c.y - q.c.y);
          if (lat > p.hw + q.hw || dy > p.hh + q.hh) continue;
          const mv = 0.0015 - depth;
          p.geo.translate(nx * mv, 0, nz * mv); p.c.x += nx * mv; p.c.z += nz * mv;
          if (p.rec) { p.rec[1] += nx * mv; p.rec[4] += nx * mv; p.rec[3] += nz * mv; p.rec[6] += nz * mv; }
          bumped = true;
        }
        if (!bumped) break;
      }
    }
    this.planes = null;
  }
  // horizontal rectangle with UVs in meters (for floor materials)
  flat(mat, x0, z0, x1, z1, y, up = true) {
    const geo = new THREE.BufferGeometry();
    const p = up ? [x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0] : [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1];
    const u = up ? [x0, -z1, x1, -z1, x1, -z0, x0, -z0] : [x0, z0, x1, z0, x1, z1, x0, z1];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    return this.add(mat, geo, null);
  }
  geo(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    return this.add(mat, geo, _m.clone());
  }
  finish(group, { shadow = true } = {}) {
    this.seatPlanes();
    for (const [mat, arr] of this.parts) {
      if (!arr.length) continue;
      const norm = arr.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(norm, false);
      if (!merged) { console.warn('merge failed', mat); continue; }
      const material = typeof mat === 'string' ? M(mat) : mat;
      const mesh = new THREE.Mesh(merged, material);
      const isEm = typeof mat === 'string' && (mat.startsWith('em_') || mat.startsWith('led') || mat === 'glass' || mat === 'glass_int' || mat === 'plastic');
      mesh.castShadow = shadow && !isEm && !material.transparent;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      group.add(mesh);
      if (this.pieceMap) mesh.userData.pieces = this.pieceMap.get(mat) || [];
      if (this.pipeMap && this.pipeMap.get(mat)) mesh.userData.pipes = this.pipeMap.get(mat);
    }
    this.pieceMap = null; this.pipeMap = null;
    this.parts.clear();
    return group;
  }
}
