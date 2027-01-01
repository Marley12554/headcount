// Hung cloth and plastic sheet: a run of it on a rail that anybody can walk through, anywhere along it.
//
// It's worked out as cloth, a few hundred points a sheet: columns of points hanging from hooks that slide on the rail, each column
// a chain under its own weight, each held to its neighbours by the stuff between them. Whoever walks through (you, Clyde, it) is an
// upright egg no point may be inside, and points that would be are moved along the rail, never up: to the left of where they came
// through, or to the right. So it opens like a curtain, piles up in folds at their sides, drags a little way after them, and swings
// shut and settles by itself. Nothing is worked out for a sheet that's hanging still.
//
// Put one up from a floor's map (every 'k' or 'q' cell in a row is one run, see Floor.sheets), or anywhere, with
//   hang(floor, { axis: 'x' or 'z' (which way the rail runs), c: where it is across, a0, a1: from and to along it,
//                 top, bottom (heights), mat: 'plastic', full: how deep its folds are (1), sound: 'plastic' or null })
// It's all in the way of sight on the grid or not as the map says; it never stops anyone.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { clamp } from '../util.js';

const DX = 0.125, ROWS = 9, SUB2 = 2; // points apart along the rail; points down; quads drawn between two columns
const GRAV = 7.5, DRAG = 1.25, CLOTH = 30, RUB = 2.2; // (a sheet weighs little for its size: the air slows it)
const PACK = 0.016, VMAX = 7;

// who can push a sheet on this floor: where they are, how tall, how wide, and how fast they're going
const WHO = ['you', 'clyde', 'it'].map((id) => ({ id, on: false, x: 0, z: 0, h: 0, r: 0, vx: 0, vz: 0, px: 0, pz: 0, t: -1 }));
function bodies(floor, dt) {
  const p = G.player, c = G.partner, m = G.monster, set = (w, on, q, h, r) => {
    if (!on) { w.on = false; return; }
    const gone = !w.on || w.floor !== floor || Math.hypot(q.x - w.px, q.z - w.pz) > 1.5; // (just arrived: no speed yet)
    w.vx = gone ? 0 : clamp((q.x - w.px) / dt, -VMAX, VMAX); w.vz = gone ? 0 : clamp((q.z - w.pz) / dt, -VMAX, VMAX);
    w.on = true; w.floor = floor; w.x = w.px = q.x; w.z = w.pz = q.z; w.h = h; w.r = r;
  };
  set(WHO[0], !!(p && p.zone && p.zone.floor === floor), p && p.pos, p ? p.eye + 0.2 : 0, 0.36);
  set(WHO[1], !!(c && c.on !== false && c.root && c.root.visible && Math.abs(c.pos.y - floor.y) < 1.2), c && c.pos, c ? 2.0 - 0.7 * (c.crouchT || 0) : 0, 0.42);
  set(WHO[2], !!(m && m.active && m.level === floor.level), m && m.pos, 2.3, 0.5);
  return WHO;
}

class Sheet {
  constructor(o, a0, a1, r0, r1, seed) {
    Object.assign(this, { c: o.c, a0, a1, r0, r1, top: o.top, bot: o.bottom ?? 0.03, full: o.full ?? 1, seed });
    const n = this.n = Math.max(3, Math.round((a1 - a0) / DX)), N = (n + 1) * ROWS;
    this.dx = (a1 - a0) / n; this.dy = (this.top - this.bot) / (ROWS - 1);
    this.X = new Float32Array(N); this.Z = new Float32Array(N); this.VX = new Float32Array(N); this.VZ = new Float32Array(N); this.X0 = new Float32Array(N); this.Z0 = new Float32Array(N);
    this.split = [null, null, null]; this.torn = new Uint8Array(n); this.awake = false; this.still = 0; this.blow = 0; this.blowTo = 1; this.open = 0;
    // folds: the same wherever the sheet is moved to, since they're in the stuff itself
    const q = this.cols = n * SUB2 + 1; this.fold = new Float32Array(q); for (let i = 0; i < q; i++) { const x = a0 + i * this.dx / SUB2; this.fold[i] = Math.sin(x * 9 + seed * 1.7) * 0.72 + Math.sin(x * 23.5 + seed * 3.1) * 0.28; }
    this.verts = n * (SUB2 + 1) * ROWS; this.quads = n * SUB2 * (ROWS - 1);
  }
  near(w) { const along = this.ax ? w.x : w.z, across = (this.ax ? w.z : w.x) - this.c; return Math.abs(across) < w.r + 0.34 && along > this.a0 - w.r - 0.15 && along < this.a1 + w.r + 0.15; }
  step(dt, who) {
    const { n, X, Z, VX, VZ, X0, Z0, dx, dy, a0 } = this, R = ROWS, g = GRAV / dy; X0.set(X); Z0.set(Z);
    const blow = this.blow > 0 ? this.blowTo * this.blow * 9 : 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j < R; j++) {
      const k = i * R + j, below = R - 1 - j; let fx = 0, fz = 0;
      if (j) { const t = (below + 1) * g; fx += t * (X[k - 1] - X[k]); fz += t * (Z[k - 1] - Z[k]); } else fx -= 9 * X[k]; // (the hooks run back along the rail a little way: the rest of the sheet pulls them)
      if (below) { const t = below * g * (j ? 1 : 0.3); fx += t * (X[k + 1] - X[k]); if (j) fz += t * (Z[k + 1] - Z[k]); }
      for (let s = -1; s < 2; s += 2) if (i + s >= 0 && i + s <= n && !this.torn[s < 0 ? i - 1 : i]) { const q = k + s * R; fx += CLOTH * (X[q] - X[k]) + RUB * (VX[q] - VX[k]); fz += CLOTH * (Z[q] - Z[k]) + RUB * (VZ[q] - VZ[k]); }
      if (j) { fx += RUB * (VX[k - 1] - VX[k]); fz += RUB * (VZ[k - 1] - VZ[k]); } if (below) { fx += RUB * (VX[k + 1] - VX[k]); fz += RUB * (VZ[k + 1] - VZ[k]); }
      if (blow && j) fz += blow * (0.7 + 0.3 * Math.sin(G.t * 8 + (a0 + i * dx) * 2.1)) * j / R;
      const d = j ? DRAG + (this.calm ? 2.6 : 0) : 7; VX[k] += (fx - d * VX[k]) * dt; VZ[k] += (fz - d * VZ[k]) * dt;
      X[k] += VX[k] * dt; if (j) Z[k] += VZ[k] * dt;
    }
    let open = 0;
    for (let b = 0; b < who.length; b++) {
      const w = who[b]; if (!w.on || !this.near(w)) { this.split[b] = null; continue; }
      const p = this.ax ? w.x : w.z, across = (this.ax ? w.z : w.x) - this.c, vz = this.ax ? w.vz : w.vx, rx = w.r + 0.05, rz = w.r + 0.3, d = across / rz; if (Math.abs(d) >= 1) continue;
      const half = rx * Math.sqrt(1 - d * d);
      // where it parts: where they came at it, or at its edge when that's within reach
      if (this.split[b] === null || Math.abs(p - this.split[b].p) > 0.9) this.split[b] = { p, i: p - a0 < 0.42 ? -0.5 : this.a1 - p < 0.42 ? n + 0.5 : Math.round((p - a0) / dx - 0.5) + 0.5 };
      const s = this.split[b].i; open = Math.max(open, half); if (s > 0 && s < n) this.torn[Math.floor(s)] = 1;
      for (let j = 0; j < R; j++) {
        const y = this.top - j * dy, t = y < w.h ? 1 : Math.max(0.2, 1 - 0.8 * (y - w.h) / Math.max(0.2, this.top - w.h)), h = half * t, L = p - h, Q = p + h; // over their heads it closes toward the rail
        let lim = L; for (let i = Math.floor(s); i >= 0; i--) { const k = i * R + j, at = a0 + i * dx; if (at + X[k] > lim) { X0[k] += (lim - at - X[k]) * 0.75; X[k] = lim - at; if (j) Z[k] += (vz * 0.45 - VZ[k]) * Math.min(1, dt * 9) * dt; } lim = at + X[k] - PACK; }
        lim = Q; for (let i = Math.ceil(s); i <= n; i++) { const k = i * R + j, at = a0 + i * dx; if (at + X[k] < lim) { X0[k] += (lim - at - X[k]) * 0.75; X[k] = lim - at; if (j) Z[k] += (vz * 0.45 - VZ[k]) * Math.min(1, dt * 9) * dt; } lim = at + X[k] + PACK; }
      }
    }
    // it doesn't stretch, and it can't pass through itself: anywhere but where it's parted, two columns are never further apart than they
    // hang, nor the wrong way round
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) if (!this.torn[i]) for (let j = 0; j < R; j++) {
      const k = i * R + j, q = k + R; let ex = dx + X[q] - X[k], ez = Z[q] - Z[k]; const l = Math.hypot(ex, ez);
      if (l > dx * 1.03) { const m = (l - dx * 1.03) / l / 2; X[k] += ex * m; X[q] -= ex * m; if (j) { Z[k] += ez * m; Z[q] -= ez * m; } } else if (ex < PACK) { const m = (PACK - ex) / 2; X[k] -= m; X[q] += m; }
    }
    // (and the two sides are one again once they've come back together all the way down)
    for (let i = 0; i < n; i++) if (this.torn[i] && !this.split.some((s) => s && Math.floor(s.i) === i)) { let w = 0; for (let j = 0; j < R; j++) w = Math.max(w, Math.abs(X[(i + 1) * R + j] - X[i * R + j]), Math.abs(Z[(i + 1) * R + j] - Z[i * R + j])); if (w < 0.045) this.torn[i] = 0; }
    // never past the ends of its rail; and what the pushing did is its speed now
    let most = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j < R; j++) { const k = i * R + j, at = a0 + i * dx; X[k] = clamp(X[k], this.r0 + Math.min(i * 0.004, 0.1) - at, this.r1 - Math.min((n - i) * 0.004, 0.1) - at); VX[k] = clamp((X[k] - X0[k]) / dt, -VMAX, VMAX); if (j) VZ[k] = clamp((Z[k] - Z0[k]) / dt, -VMAX, VMAX); most = Math.max(most, Math.abs(X[k]), Math.abs(Z[k]), Math.abs(VX[k]) * 0.15, Math.abs(VZ[k]) * 0.15); }
    this.open = open; this.calm = !open && most < 0.07; return most; // (the last of a swing dies away sooner)
  }
  rest() { this.torn.fill(0); for (const k of ['X', 'Z', 'VX', 'VZ']) this[k].fill(0); this.awake = false; this.open = 0; }
  // the points into the drawing. Each strip between two columns has its own edges, so where two columns have been pushed apart the
  // stuff between them isn't pulled across the gap: it stays with the left one and folds back on to it
  draw(P, N, o) {
    const { n, X, Z, dx, dy, a0, fold } = this, R = ROWS, most = dx * 1.5;
    // (as long as it ever was: a part that leans hangs that much less far down)
    const Y = this.Y || (this.Y = new Float32Array(X.length)); for (let i = 0; i <= n; i++) { let y = this.top; for (let j = 0; j < R; j++) { const k = i * R + j; if (j) { const a = X[k] - X[k - 1], b = Z[k] - Z[k - 1]; y -= Math.sqrt(Math.max(dy * dy * 0.2, dy * dy - a * a - b * b)); } Y[k] = y; } }
    // packed together, its folds stand out. How much, at each column: the strips on both sides of it have to agree, or there's a crack between them
    const A = this.A || (this.A = new Float32Array(X.length)), wide = (i, j) => (i < 0 || i >= n || this.torn[i] ? -1 : clamp((dx + X[(i + 1) * R + j] - X[i * R + j]) / dx, 0, 1));
    for (let i = 0; i <= n; i++) for (let j = 0; j < R; j++) { const a = wide(i - 1, j), b = wide(i, j), w = a < 0 ? (b < 0 ? 1 : b) : b < 0 ? a : (a + b) / 2; A[i * R + j] = (0.024 + 0.085 * (1 - w)) * this.full * (0.4 + 0.6 * j / (R - 1)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) {
      const k = i * R + j, q = k + R, xa = a0 + i * dx + X[k], xb = xa + dx + X[q] - X[k], za = Z[k], zb = Z[q], gap = Math.hypot(xb - xa, zb - za), keep = !this.torn[i] || gap <= most ? 1 : Math.max(0.02, most - (gap - most) * 1.2) / gap;
      const up = j ? k - 1 : k, dn = j < R - 1 ? k + 1 : k;
      const sx = (X[dn] - X[up]) / ((dn - up) * dy), sz = (Z[dn] - Z[up]) / ((dn - up) * dy); // how far it leans, going down
      for (let s = 0; s <= SUB2; s++) {
        const f = s / SUB2, u = i * SUB2 + s, x = xa + (xb - xa) * f * keep, a = A[k] + (A[q] - A[k]) * f, z = za + (zb - za) * f * keep + fold[u] * a, y = Y[k] + (Y[q] - Y[k]) * f * keep, v = (o + (i * (SUB2 + 1) + s) * R + j) * 3;
        const u0 = Math.max(0, u - 1), u1 = Math.min(this.cols - 1, u + 1), tx = Math.max(0.01, (xb - xa) * keep / SUB2) * (u1 - u0), tz = (zb - za) * keep / SUB2 * (u1 - u0) + (fold[u1] - fold[u0]) * a;
        // along it (tx, 0, tz), down it (sx, -1, sz): square to both
        let nx = tz, ny = tx * sz - tz * sx, nz = -tx; nx = -nx; nz = -nz; const l = Math.hypot(nx, ny, nz) || 1;
        if (this.ax) { P[v] = x; P[v + 1] = y; P[v + 2] = this.c + z; N[v] = nx / l; N[v + 1] = ny / l; N[v + 2] = nz / l; }
        else { P[v] = this.c + z; P[v + 1] = y; P[v + 2] = x; N[v] = nz / l; N[v + 1] = ny / l; N[v + 2] = nx / l; }
      }
    }
  }
}

// every sheet on a floor is one drawing; only the ones being walked through are written again
export class Drapes {
  constructor(floor) { this.floor = floor; this.sheets = []; this.time = 0; }
  // one run, in widths a metre and a half or so across, each hung a hand's width over the next
  add(o) {
    const len = o.a1 - o.a0, n = Math.max(1, Math.round(len / 1.5)), ends = []; for (let k = 0; k <= n; k++) ends.push(o.a0 + (k === 0 || k === n ? len * k / n : Math.round((len * k / n + 0.17 * Math.sin(k * 2.3 + o.c)) * 8) / 8));
    for (let k = 0; k < n; k++) { const s = new Sheet(o, ends[k], ends[k + 1] + (k < n - 1 ? 0.08 : 0), o.a0, o.a1, this.sheets.length + 1); s.ax = o.axis === 'x'; s.sound = o.sound === undefined ? 'plastic' : o.sound; s.mat = o.mat || 'plastic'; this.sheets.push(s); }
    return this;
  }
  build() {
    this.lots = [];
    for (const mat of new Set(this.sheets.map((s) => s.mat))) {
      const list = this.sheets.filter((s) => s.mat === mat), V = list.reduce((a, s) => a + s.verts, 0), Q = list.reduce((a, s) => a + s.quads, 0), P = new Float32Array(V * 3), N = new Float32Array(V * 3), U = new Float32Array(V * 2), I = new Uint32Array(Q * 6); let o = 0, q = 0;
      for (const s of list) {
        s.at = o; s.draw(P, N, o);
        for (let i = 0; i < s.n; i++) for (let k = 0; k <= SUB2; k++) for (let j = 0; j < ROWS; j++) {
          const v = o + (i * (SUB2 + 1) + k) * ROWS + j; U[v * 2] = (i + k / SUB2) * s.dx; U[v * 2 + 1] = 1 - j / (ROWS - 1);
          if (k < SUB2 && j < ROWS - 1) { const b = v + ROWS; I.set([v, v + 1, b, b, v + 1, b + 1], q); q += 6; }
        }
        o += s.verts;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere(); geo.boundingSphere.radius += 1;
      for (const k of ['position', 'normal']) geo.attributes[k].setUsage(THREE.DynamicDrawUsage);
      const mesh = new THREE.Mesh(geo, M(mat)); mesh.name = 'drapes'; mesh.castShadow = false; mesh.receiveShadow = true; this.floor.group.add(mesh); const lot = { geo, list }; for (const s of list) s.lot = lot; this.lots.push(lot);
    }
    return this;
  }
  // a breath of air through one: from its near side to its far one (to: which way, +1 or -1 across it)
  gust(s, to, k = 1) { s.blow = k; s.blowTo = to; s.awake = true; s.still = 0; this.say(s, 0.5); }
  say(s, vol) { if (!s.sound || !G.audio || (s.said && G.t - s.said < 0.9)) return; s.said = G.t; const a = (s.a0 + s.a1) / 2; G.audio.play(s.sound, { pos: { x: s.ax ? a : s.c, y: this.floor.y + 1.2, z: s.ax ? s.c : a }, vol }); }
  update(dt) {
    if (dt <= 0) return; const who = bodies(this.floor, dt); dt = Math.min(dt, 0.06); let any = false;
    for (const s of this.sheets) {
      let by = false; for (const w of who) if (w.on && s.near(w)) by = true;
      if (!by && !s.awake) continue;
      if (!s.awake) { s.awake = true; s.still = 0; }
      const was = s.open, k = Math.ceil(dt / 0.0125); let most = 0; for (let i = 0; i < k; i++) most = s.step(dt / k, who);
      s.blow = Math.max(0, s.blow - dt * 0.7); if (s.open > 0.05 && was <= 0.05) this.say(s, 0.6);
      s.still = by || s.blow > 0 || most > 0.006 ? 0 : s.still + dt; if (s.still > 0.25) s.rest();
      const A = s.lot.geo.attributes; s.draw(A.position.array, A.normal.array, s.at);
      for (const a of [A.position, A.normal]) { a.addUpdateRange(s.at * 3, s.verts * 3); a.needsUpdate = true; }
      any = true;
    }
    this.busy = any;
  }
}
// one on its own, or several: hang(floor, {...}, {...})
export function hang(floor, ...runs) { const d = new Drapes(floor); for (const o of runs) d.add(o); d.build(); floor.updaters.push((dt) => d.update(dt)); (floor.drapes || (floor.drapes = [])).push(d); return d; }

// the map's cells, joined up into runs
export function runsOf(cells) {
  const lines = new Map(); for (const s of cells) { const x = s.axis === 'x', c = (x ? s.cz : s.cx) + 0.5, key = s.axis + c; if (!lines.has(key)) lines.set(key, { axis: s.axis, c, at: [] }); lines.get(key).at.push(x ? s.cx : s.cz); }
  const out = []; for (const { axis, c, at } of lines.values()) { at.sort((a, b) => a - b); let a0 = at[0], e = a0; for (const v of [...at.slice(1), Infinity]) { if (v === e + 1) { e = v; continue; } out.push({ axis, c, a0, a1: e + 1 }); a0 = e = v; } }
  return out;
}
// the one that's within by metres of a place, or null. Nobody stops in one who has anywhere else to stand
export function sheetAt(floor, x, z, by = 0.95) {
  for (const d of (floor && floor.drapes) || []) for (const s of d.sheets) { const a = s.ax ? x : z; if (Math.abs((s.ax ? z : x) - s.c) < by && a > s.a0 - 0.2 && a < s.a1 + 0.2) return s; }
  return null;
}
