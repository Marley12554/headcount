// What Clyde knows of the place. He starts with nothing: no floor plan, no idea where the stairs are. What he has
// walked through or can see from where he stands (walls and shut doors in the way of his view) he remembers, a square
// metre at a time, floor by floor and outside; and a map on a wall, if he has stood and read it, as far as that map
// goes. He plans his ways only through that. Towards anywhere else he goes to the edge of what he knows nearest to it,
// and looks on from there. (The user: he should map it out as he explores, not have a blueprint.)
import { G } from './state.js';
import { STAIRS } from '../world/mapdraw.js';
import { SS, SUB } from '../world/grid.js';

const READ_MAPS = true;       // he learns a floor from a map on the wall
const SEE = 18, SEE_OUT = 34; // how far he makes out the shape of a place, indoors and out (m)
const WALLS = '#GWXe';       // letters of the floor's map that are wall (thin ones: there's a strip to stand on either side in the same square)
const RAYS = 9, RAYS_OUT = 4; // looks per frame

export class ClydeMap {
  constructor(pa) { this.pa = pa; this.forget(); }
  forget() { this.floors = new Map(); this.out = null; this.read = new Set(); this.k = 0; this.tried = new Map(); this.off = new Map(); this.boardT = 0; this.n = 0; this.again = 0; this.wait = 0; }
  bits(L) { let b = this.floors.get(L); if (!b) { const f = G.world.floors.get(L); if (!f || !f.grid) return null; b = new Uint8Array(f.grid.W * f.grid.Hc); this.floors.set(L, b); } return b; }
  mark(L, g, b, cx, cz) { if (!g.inC(cx, cz)) return; const i = g.ci(cx, cz); if (!b[i]) { b[i] = 1; this.n++; } }
  knows(L, x, z) { const b = this.floors.get(L), f = G.world.floors.get(L); if (!b || !f) return false; const cx = Math.floor(x), cz = Math.floor(z); return f.grid.inC(cx, cz) && !!b[f.grid.ci(cx, cz)]; }
  // does he know where that stairwell's door is on that floor
  knowsStair(L, st) { const [a, b] = st.doorCell; return this.knows(L, a + 0.5, b + 0.5) || this.knows(L, st.floorPt[0], st.floorPt[1]) && this.knows(L, st.mouth[0], st.mouth[1]); }

  // the floor as he knows it, for finding ways on: the real floor's map with everything he hasn't seen shut off, and the
  // doors he has found locked. (A lock he hasn't tried he finds out about the way you do)
  grid(f) {
    if (this.vf === f && this.v) { this.shut(); return this.v; }
    const g = f.grid, v = Object.create(g);
    v._g = v._p = v._st = v._hi = v._hf = null; v._gen = 0;
    v.navCell = new Uint8Array(g.W * g.Hc); v.navPrep = () => this.shut();
    this.v = v; this.vf = f; this.shut(); return v;
  }
  shut() {
    const f = this.vf, g = f.grid, a = this.v.navCell, b = this.bits(f.level), locked = this.pa.lockedDoors;
    for (let i = 0; i < a.length; i++) a[i] = b[i] ? 0 : 1;
    if (f._doorMap) for (const [k, d] of f._doorMap) if (!d.isOpen && (!d.monsterOk || d.lock && locked && locked.has(d))) { const c = k.indexOf(','); a[g.ci(+k.slice(0, c), +k.slice(c + 1))] = 1; }
  }

  // ---------- seeing ----------
  look(dt) {
    const pa = this.pa, z = pa.zone; if (!z) return;
    if (z.kind === 'floor') { this.see(z.floor, RAYS); this.readBoard(z.floor, dt); }
    else if (z.kind === 'outside') this.seeOut(RAYS_OUT);
    else if (z.kind === 'stair') {
      // out through a stair door that's standing open, from the landing
      const st = z.stair, L = Math.round(pa.pos.y / 4), d = st.door(L), f = G.world.floors.get(L);
      if (f && f.grid && d && d.openAmt > 0.4 && Math.abs(pa.pos.y - L * 4) < 0.5 && st.toDoor(pa.pos.x, pa.pos.z) < 2.4) this.see(f, 5, { x: st.floorPt[0], z: st.floorPt[1], a: Math.atan2(-st.out, 0), spread: 1.1, far: 9 });
    }
  }
  // a few looks across what's in front of him each frame, a little of everything close by behind him too
  // (every third one low down: a hatch at the foot of a wall is a way on too, and at eye level it's only wall)
  see(f, n, from = null) {
    const pa = this.pa, g = f.grid, b = this.bits(f.level); if (!b) return;
    const ox = from ? from.x : pa.pos.x, oz = from ? from.z : pa.pos.z, oy = pa.crouchT > 0.5 ? 0.95 : 1.5;
    const cx = Math.floor(ox), cz = Math.floor(oz); this.mark(f.level, g, b, cx, cz);
    const a0 = from ? from.a : pa.yaw + (pa.headYaw || 0);
    for (let k = 0; k < n; k++) {
      this.k = (this.k + 0.618034) % 1;
      const back = !from && k === 0, a = back ? this.k * 6.2832 : a0 + (this.k - 0.5) * 2 * (from ? from.spread : 1.6), far = from ? from.far : back ? 3.5 : SEE;
      const dx = -Math.sin(a), dz = -Math.cos(a), h = g.raycast(ox, k % 3 === 1 ? 0.7 : oy, oz, dx, 0, dz, far), t1 = h ? h.t + 0.12 : far;
      for (let t = 0.4; t < t1; t += 0.45) this.mark(f.level, g, b, Math.floor(ox + dx * t), Math.floor(oz + dz * t));
      if (h) this.mark(f.level, g, b, Math.floor(ox + dx * t1), Math.floor(oz + dz * t1));
      // through a hatch standing open, low down: what's behind it too (the floor's map stops every look there, for the thing's sake)
      if (h && k % 3 === 1 && f.holes && f.holes.has(g.ci(Math.floor(ox + dx * t1), Math.floor(oz + dz * t1)))) {
        let t2 = t1; while (t2 < t1 + 1.6 && f.holes.has(g.ci(Math.floor(ox + dx * t2), Math.floor(oz + dz * t2)))) t2 += 0.1;
        const x2 = ox + dx * t2, z2 = oz + dz * t2; if (g.inC(Math.floor(x2), Math.floor(z2)) && !WALLS.includes(g.ch(Math.floor(x2), Math.floor(z2)))) { const h2 = g.raycast(x2, 0.7, z2, dx, 0, dz, 5), t3 = h2 ? h2.t + 0.1 : 5; for (let t = 0; t < t3; t += 0.45) this.mark(f.level, g, b, Math.floor(x2 + dx * t), Math.floor(z2 + dz * t)); }
      }
    }
  }
  // outside: metre squares over the grounds
  outBits() { const e = G.world.ext, q = e.bounds; if (!this.out) { this.ow = Math.ceil(q.x1 - q.x0) + 2; this.oh = Math.ceil(q.z1 - q.z0) + 2; this.out = new Uint8Array(this.ow * this.oh); } return this.out; }
  oi(x, z) { const q = G.world.ext.bounds, i = Math.floor(x - q.x0) + 1, j = Math.floor(z - q.z0) + 1; return i < 0 || j < 0 || i >= this.ow || j >= this.oh ? -1 : j * this.ow + i; }
  knowsOut(x, z) { const b = this.outBits(), i = this.oi(x, z); return i >= 0 && !!b[i]; }
  seeOut(n) {
    const pa = this.pa, e = G.world.ext, b = this.outBits(), ox = pa.pos.x, oz = pa.pos.z, o = { x: ox, y: pa.pos.y + 1.5, z: oz }, d = { x: 0, y: 0, z: 0 }, a0 = pa.yaw + (pa.headYaw || 0);
    const put = (x, z) => { const i = this.oi(x, z); if (i >= 0 && !b[i]) { b[i] = 1; this.n++; } };
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) put(ox + u, oz + v);
    for (let k = 0; k < n; k++) {
      this.k = (this.k + 0.618034) % 1; const a = a0 + (this.k - 0.5) * 3.4; d.x = -Math.sin(a); d.z = -Math.cos(a);
      const h = e.raycast(o, d, SEE_OUT), t1 = h ? h.t + 0.2 : SEE_OUT;
      for (let t = 0.5; t < t1; t += 0.5) put(ox + d.x * t, oz + d.z * t);
    }
  }
  // the way in at the foot of the ramp: has he seen it
  knowsWayIn() { const w = G.world.ext.way; return !!w && (this.knowsOut(w.x + 1, w.z) || this.knows(w.level, w.x - 1.1, w.z) || this.knows(w.level, w.x - 0.1, w.z)); }

  // ---------- a map on the wall ----------
  // he has to stand at it, facing it, for a moment. He learns what it shows: the rooms it names and the halls, with the
  // walls and doors round them. What it leaves blank stays blank to him
  boardAt(f) {
    const at = f.signs && f.signs.at, pa = this.pa; if (!READ_MAPS || !at || this.read.has(f.level)) return null;
    for (const b of at) { const dx = b.x - pa.pos.x, dz = b.z - pa.pos.z, d = Math.hypot(dx, dz); if (d < 2.6 && -(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) > 0.2) return { b, d, a: Math.atan2(-dx, -dz) }; }
    return null;
  }
  // one it can see from where it is that it hasn't read, a few steps off: somewhere to stand in front of it
  boardToRead(f) {
    const at = f.signs && f.signs.at, pa = this.pa; if (!READ_MAPS || !at || this.read.has(f.level)) return null;
    for (const b of at) { const x = b.x + Math.sin(b.ry) * 1.25, z = b.z + Math.cos(b.ry) * 1.25; if (Math.hypot(x - pa.pos.x, z - pa.pos.z) < 7 && this.knows(f.level, x, z) && !f.grid.losBlocked(pa.pos.x, 1.5, pa.pos.z, b.x + Math.sin(b.ry) * 0.3, 1.5, b.z + Math.cos(b.ry) * 0.3)) return { x, z, b }; }
    return null;
  }
  readBoard(f, dt) {
    const q = this.boardAt(f), pa = this.pa; let off = 9;
    if (q) { off = Math.abs(Math.atan2(Math.sin(q.a - pa.yaw - (pa.headYaw || 0)), Math.cos(q.a - pa.yaw - (pa.headYaw || 0)))); }
    this.board = q && pa.tense < 0.3 && !(pa.speed > 1.2) ? q : null; // (something to turn his head to: partner.js, updateLook)
    this.boardT = q && off < 0.6 && pa.speed < 0.8 ? this.boardT + dt : 0;
    if (this.boardT > 1.6) { this.read.add(f.level); this.boardT = 0; this.board = null; this.learnBoard(f); }
  }
  learnBoard(f) {
    const W = f.signs.way, g = f.grid, b = this.bits(f.level); if (!W) return;
    for (const r of W.rooms) {
      if (r.kind === 'closed' || r.kind === 'stair' || r.kind === 'lift') continue;
      for (const s of W.plan.region(r.at[0], r.at[1])) { const [x, z] = s.split(',').map(Number); if (W.plan.kind(x, z) === 'wall') continue; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (!u && !v || ['wall', 'door'].includes(W.plan.kind(x + u, z + v))) this.mark(f.level, g, b, x + u, z + v); }
    }
  }

  // ---------- the edge of what he knows ----------
  // somewhere he can walk to from which he'd see something new, the best for getting to (gx, gz); null if there's nowhere left
  edge(f, gx, gz, keep = null) {
    const v = this.grid(f), g = f.grid, W = g.W, N = W * g.Hc, b = this.bits(f.level), pa = this.pa;
    const spot = new Int32Array(N).fill(-2), HALF = [2, 1, 3, 0, 4];
    // where in a cell he can stand (-1: nowhere)
    const stand = (i) => { if (spot[i] !== -2) return spot[i]; const cx = i % W + g.X0, cz = ((i / W) | 0) + g.Z0; if (WALLS.includes(g.ch(cx, cz))) return (spot[i] = -1); for (const a of HALF) for (const c of HALF) if (v.navOk(cx * SUB + a, cz * SUB + c)) return (spot[i] = g.si(cx * SUB + a, cz * SUB + c)); return (spot[i] = -1); };
    const q = [], dist = new Int16Array(N).fill(-1), w = v.nearestWalkable(pa.pos.x, pa.pos.z, 1.5); if (!w) return null;
    let s = g.ci(Math.floor(w[0] / SUB), Math.floor(w[1] / SUB));
    // (up against a wall, in its square: from the open square beside it)
    if (WALLS.includes(g.ch(Math.floor(w[0] / SUB), Math.floor(w[1] / SUB)))) { let bd = 9, bs = -1; for (let v2 = -1; v2 <= 1; v2++) for (let u = -1; u <= 1; u++) { const cx = Math.floor(w[0] / SUB) + u, cz = Math.floor(w[1] / SUB) + v2; if (!g.inC(cx, cz) || WALLS.includes(g.ch(cx, cz)) || !b[g.ci(cx, cz)]) continue; const d = Math.hypot(cx + 0.5 - pa.pos.x, cz + 0.5 - pa.pos.z); if (d < bd && v.walkLine(pa.pos.x, pa.pos.z, cx + 0.5, cz + 0.5)) { bd = d; bs = g.ci(cx, cz); } } if (bs >= 0) s = bs; }
    dist[s] = 0; q.push(s);
    const C = [], D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let a = 0; a < q.length; a++) {
      const i = q[a], cx = i % W, cz = (i / W) | 0; let open = 0;
      for (const [u, w2] of D) {
        const nx = cx + u, nz = cz + w2; if (nx < 0 || nz < 0 || nx >= W || nz >= g.Hc) continue;
        const j = nz * W + nx;
        if (!b[j]) { if (g.rows[nz][nx] !== ' ') open++; continue; }
        if (dist[j] < 0 && stand(j) >= 0) { dist[j] = dist[i] + 1; q.push(j); }
      }
      if (open) { const key = f.level + ':' + i, bad = this.tried.get(key) > G.t; if (!bad) C.push({ i, key, open, x: cx + g.X0 + 0.5, z: cz + g.Z0 + 0.5, d: dist[i] }); }
    }
    // (looking for the stairs: on by the way that opens up most, not into every corner on the way)
    for (const c of C) c.s = (gx === null ? c.d * 0.6 - c.open * 2 - Math.min(12, this.dark(g, b, c.x, c.z)) * 0.8 : Math.hypot(c.x - gx, c.z - gz) * 1.1 + c.d * 0.45) - (keep === c.key ? 3 : 0);
    C.sort((a, c) => a.s - c.s);
    for (const c of C.slice(0, 3)) {
      const si = stand(c.i); if (si < 0) continue; const [sx, sz] = g.sOf(si), x = (sx + 0.5) * SS, z = (sz + 0.5) * SS;
      if (Math.hypot(x - pa.pos.x, z - pa.pos.z) < 0.5) { this.give(c.key); continue; } // (stood there and it's still dark to him: it's nothing he can see from here)
      const ac = pa.avoidCost(x, z), path = v.findPath(pa.pos.x, pa.pos.z, x, z, 60000, ac) || (ac ? v.findPath(pa.pos.x, pa.pos.z, x, z) : null); if (path) return { x, z, key: c.key, path };
      this.tried.set(c.key, G.t + 3);
    }
    // nowhere left it hasn't been to the edge of lately: round them once more before it gives up
    if (this.tried.size && !(this.again > G.t)) { this.again = G.t + 30; this.tried.clear(); return this.edge(f, gx, gz); }
    return null;
  }
  // a door he has just put his hand to is still swinging: there's a way on in a moment. (He used to take the shut room for a
  // dead end in that second, and sit down in it)
  soon() { for (const t of this.tried.values()) if (t > G.t && t < G.t + 1.7) return true; return false; }
  // how much round a spot it hasn't seen
  dark(g, b, x, z) { let n = 0; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const cx = Math.floor(x) + u, cz = Math.floor(z) + v; if (g.inC(cx, cz) && !b[g.ci(cx, cz)] && g.ch(cx, cz) !== ' ') n++; } return n; }
  // (a shut door there is no dead end: he opens it, and looks. Only one he finds locked is)
  give(key) {
    const pa = this.pa, f = pa.zone && pa.zone.floor, [L, i] = key.split(':').map(Number);
    if (f && f._doorMap && f.level === L) for (const [k, d] of f._doorMap) {
      const c = k.indexOf(','); if (f.grid.ci(+k.slice(0, c), +k.slice(c + 1)) !== i || !d.monsterOk) continue;
      if (Math.hypot(d.mid.x - pa.pos.x, d.mid.z - pa.pos.z) > 1.5) break;
      if (!d.isOpen && (!d.lock || pa.opensHere(d))) { G.noiseSrc = 'partner'; d.open(pa.pos.x, pa.pos.z, 1, pa.tense > 0.5); G.noiseSrc = null; this.tried.set(key, G.t + 0.9); this.wait = G.t + 1; return; } // (and waits while it swings, rather than set off somewhere else and come back)
      if (!d.isOpen && d.lock) (pa.lockedDoors || (pa.lockedDoors = new Set())).add(d);
      break;
    }
    // stood in it and nothing to see: a sheet of plastic, a corner. What he could put an arm out and feel is open, he goes on into
    if (f && f.grid && f.level === L) {
      const g = f.grid, b = this.bits(L), cx = i % g.W + g.X0, cz = ((i / g.W) | 0) + g.Z0; let more = 0;
      if (Math.hypot(cx + 0.5 - pa.pos.x, cz + 0.5 - pa.pos.z) < 1.1) for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + u, nz = cz + w; if (!g.inC(nx, nz) || b[g.ci(nx, nz)] || !g.walkLine(pa.pos.x, pa.pos.z, nx + 0.5, nz + 0.5)) continue;
        this.mark(L, g, b, nx, nz); more++;
      }
      if (more) { this.tried.set(key, G.t + 1.6); return; }
    }
    this.tried.set(key, G.t + 90);
  }
  // for tests that are about something else
  learnAll() { for (const [L, f] of G.world.floors) if (f.grid) this.bits(L).fill(1); this.outBits().fill(1); }

  // ---------- in the save: a bit a square ----------
  save() {
    const pack = (b) => { const o = new Uint8Array(Math.ceil(b.length / 8)); b.forEach((v, i) => { if (v) o[i >> 3] |= 1 << (i & 7); }); let s = ''; for (const c of o) s += String.fromCharCode(c); return b.length + '.' + btoa(s); }, F = {};
    for (const [L, b] of this.floors) if (b.some((v) => v)) F[L] = pack(b);
    return { F, out: this.out && this.out.some((v) => v) ? pack(this.out) : null, read: [...this.read] };
  }
  load(d) {
    this.forget(); this.v = this.vf = null; if (!d || typeof d !== 'object') return;
    // (a floor whose size has changed in a newer build starts empty again)
    const put = (s, b) => { try { const k = s.indexOf('.'); if (+s.slice(0, k) !== b.length) return; const t = atob(s.slice(k + 1)); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i >> 3) >> (i & 7) & 1; } catch (e) { b.fill(0); } };
    for (const L in d.F || {}) { const b = this.bits(+L); if (b) put(d.F[L], b); }
    if (d.out) put(d.out, this.outBits());
    for (const L of d.read || []) if (G.world.floors.has(+L)) this.read.add(+L);
  }
}
// the stairwells whose door he knows on a floor
export const knownStairs = (pa, L) => STAIRS.filter((s) => s.has(L) && pa.map.knowsStair(L, s));
