// Floor grid: ASCII map -> 0.2m subgrid with vertical solid intervals.
// Drives wall meshes, collision, line of sight, raycasts and monster navigation.
import * as THREE from 'three';

export const SUB = 5;
export const SS = 1 / SUB;
export const STEP = 0.345; // as high as anybody steps up without climbing

// kinds
export const K = {
  EMPTY: 0, WALL: 1, WINDOW: 2, GLASS: 3, DOOR: 4, PART: 5, FILL: 6, PROP: 7, RAIL: 8,
  STAIR: 9, SHAFT: 10, PLASTIC: 11, STUD: 12, OUT: 13, LOW: 14,
};
// how high the bottom edge of a jammed fire shutter ('H' on a map) hangs: you, Clyde and the thing all have to get
// down to go under, and nobody standing sees past it (shutter.js draws it and makes whoever walks into it duck)
export const SHUT = 1.3;
// a low way through ('L' on a map): you and Clyde can crouch through; it's a wall to the thing, body, arms and eyes
export const HOLE = 1.12;

const WALLISH = new Set(['#', 'W', 'G', 'X']);
export function isDoorChar(ch) { return ch === 'D' || ch === 'S' || ch === 'E' || ch === 'e' || (ch >= 'a' && ch <= 'z' && !'spfkvoq'.includes(ch)); }
// a cell of open floor (not a wall, a door, a shaft or outside)
const openCell = (ch) => ch !== ' ' && ch !== 's' && ch !== 'v' && !WALLISH.has(ch) && !isDoorChar(ch);
const connects = (ch) => WALLISH.has(ch) || isDoorChar(ch) || ch === 'k' || ch === 'f' || ch === 'q' || ch === 'H' || ch === 'L';

export class FloorGrid {
  // (x0, z0) is the world cell the map's first character stands on. Every cell (cx, cz) and subcell (sx, sz)
  // a caller passes in or gets back is a world one, floor(x) and floor(x * SUB), and may be negative on a floor
  // that runs north or west of the tower. Only the arrays start at 0: si/ci turn a world index into theirs,
  // sOf turns one back, and in/inC say whether it's on the map at all.
  constructor(rows, { H = 2.8, y = 0, level = 0, doorH = 2.1, partH = 1.35, x0 = 0, z0 = 0 } = {}) {
    this.rows = rows;
    this.W = rows[0].length;
    this.Hc = rows.length;
    this.X0 = x0; this.Z0 = z0; this.X1 = x0 + this.W; this.Z1 = z0 + this.Hc; // cells, X1/Z1 just past the end
    this.sx0 = x0 * SUB; this.sz0 = z0 * SUB; this.sx1 = this.X1 * SUB; this.sz1 = this.Z1 * SUB;
    for (const r of rows) if (r.length !== this.W) throw new Error('row length mismatch: ' + r.length + ' vs ' + this.W + ' :: ' + r);
    this.ceil = H; this.y = y; this.level = level; this.doorH = doorH; this.partH = partH;
    this.SW = this.W * SUB; this.SH = this.Hc * SUB;
    const N = this.SW * this.SH;
    this.k = new Uint8Array(N);
    this.mv = new Uint8Array(N); // movement block
    this.top = new Float32Array(N); // how high you stand on what's there: something low enough to step up on (STEP), else 0
    this.lo0 = new Float32Array(N).fill(1); this.hi0 = new Float32Array(N).fill(0);
    this.lo1 = new Float32Array(N).fill(1); this.hi1 = new Float32Array(N).fill(0);
    this.ol0 = new Float32Array(N).fill(1); this.oh0 = new Float32Array(N).fill(0); // occlusion interval (single)
    this.topSurf = new Map(); // what that sounds like, where it isn't what the floor does
    this.rend = new Uint8Array(N); // renders faces
    this.dyn = []; // dynamic blockers (doors etc) : objects with intersectSeg / collide
    this.cellMat = new Array(this.W * this.Hc).fill(0); // wall material id per cell
    this.floorMat = new Array(this.W * this.Hc).fill(0);
    this.ceilMat = new Array(this.W * this.Hc).fill(0);
    this.doorCells = [];
    this.parse();
  }
  ch(cx, cz) { return this.inC(cx, cz) ? this.rows[cz - this.Z0][cx - this.X0] : ' '; }
  si(sx, sz) { return (sz - this.sz0) * this.SW + sx - this.sx0; }
  ci(cx, cz) { return (cz - this.Z0) * this.W + cx - this.X0; }
  sOf(i) { return [i % this.SW + this.sx0, ((i / this.SW) | 0) + this.sz0]; }
  in(sx, sz) { return sx >= this.sx0 && sz >= this.sz0 && sx < this.sx1 && sz < this.sz1; }
  inC(cx, cz) { return cx >= this.X0 && cz >= this.Z0 && cx < this.X1 && cz < this.Z1; }

  setSub(sx, sz, kind, iv, { mv = 1, occ = true, rend = true } = {}) {
    if (!this.in(sx, sz)) return;
    const i = this.si(sx, sz);
    this.k[i] = kind; this.mv[i] = mv ? 1 : 0; this.rend[i] = rend ? 1 : 0; this.top[i] = 0;
    this.lo0[i] = iv[0] ? iv[0][0] : 1; this.hi0[i] = iv[0] ? iv[0][1] : 0;
    this.lo1[i] = iv[1] ? iv[1][0] : 1; this.hi1[i] = iv[1] ? iv[1][1] : 0;
    if (occ === true && iv[0]) {
      this.ol0[i] = iv[0][0]; this.oh0[i] = iv[1] ? iv[1][1] : iv[0][1];
      if (iv[1] && kind === K.WINDOW) { this.ol0[i] = 1; this.oh0[i] = 0; }
    } else if (Array.isArray(occ)) { this.ol0[i] = occ[0]; this.oh0[i] = occ[1]; } else { this.ol0[i] = 1; this.oh0[i] = 0; }
  }

  parse() {
    const H = this.ceil;
    const full = [[0, H]];
    for (let cz = this.Z0; cz < this.Z1; cz++) for (let cx = this.X0; cx < this.X1; cx++) {
      const c = this.ch(cx, cz);
      const bx = cx * SUB, bz = cz * SUB;
      const nE = this.ch(cx + 1, cz), nW = this.ch(cx - 1, cz), nN = this.ch(cx, cz - 1), nS = this.ch(cx, cz + 1);
      const armWall = (kind = K.WALL, iv = full, opts = {}) => {
        if (connects(nE) || (kind === K.PART && nE === 'p')) for (let i = 3; i < 5; i++) this.setSub(bx + i, bz + 2, kind, iv, opts);
        if (connects(nW) || (kind === K.PART && nW === 'p')) for (let i = 0; i < 2; i++) this.setSub(bx + i, bz + 2, kind, iv, opts);
        if (connects(nN) || (kind === K.PART && nN === 'p')) for (let i = 0; i < 2; i++) this.setSub(bx + 2, bz + i, kind, iv, opts);
        if (connects(nS) || (kind === K.PART && nS === 'p')) for (let i = 3; i < 5; i++) this.setSub(bx + 2, bz + i, kind, iv, opts);
      };
      const axisX = () => (connects(nE) || connects(nW) || nE === 'p' || nW === 'p') && !(connects(nN) && connects(nS) && !connects(nE) && !connects(nW));
      if (c === '#') {
        this.setSub(bx + 2, bz + 2, K.WALL, full);
        armWall();
      } else if (c === 'X') {
        for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) this.setSub(bx + i, bz + j, K.FILL, full);
      } else if (c === 'W' || c === 'G') {
        const kind = c === 'W' ? K.WINDOW : K.GLASS;
        const iv = c === 'W' ? [[0, 0.85], [2.55, H]] : [[0, 0.06], [H - 0.06, H]];
        const ax = axisX();
        for (let i = 0; i < SUB; i++) {
          if (ax) this.setSub(bx + i, bz + 2, kind, iv, { occ: kind === K.WINDOW ? true : false });
          else this.setSub(bx + 2, bz + i, kind, iv, { occ: kind === K.WINDOW ? true : false });
        }
        // perpendicular wall arms
        if (ax) {
          if (nN === '#') for (let i = 0; i < 2; i++) this.setSub(bx + 2, bz + i, K.WALL, full);
          if (nS === '#') for (let i = 3; i < 5; i++) this.setSub(bx + 2, bz + i, K.WALL, full);
        } else {
          if (nE === '#') for (let i = 3; i < 5; i++) this.setSub(bx + i, bz + 2, K.WALL, full);
          if (nW === '#') for (let i = 0; i < 2; i++) this.setSub(bx + i, bz + 2, K.WALL, full);
        }
      } else if (c === 'H') {
        const ax = nE === 'H' || nW === 'H' || !(nN === 'H' || nS === 'H') && (connects(nE) || connects(nW));
        for (let i = 0; i < SUB; i++) this.setSub(ax ? bx + i : bx + 2, ax ? bz + 2 : bz + i, K.LOW, [[SHUT, H]], { mv: 0, occ: [SHUT - 0.1, H], rend: false }); // (a hand's width lower for limbs feeling their way under)
        (this.lowCells || (this.lowCells = [])).push({ cx, cz, axis: ax ? 'x' : 'z' });
      } else if (c === 'L') {
        const ax = nE === 'L' || nW === 'L' || !(nN === 'L' || nS === 'L') && (connects(nE) || connects(nW));
        for (let i = 0; i < SUB; i++) this.setSub(ax ? bx + i : bx + 2, ax ? bz + 2 : bz + i, K.LOW, [[HOLE, H]], { mv: 0, occ: [0, H], rend: false });
        (this.lowCells || (this.lowCells = [])).push({ cx, cz, axis: ax ? 'x' : 'z', hole: true });
      } else if (c === 'q') {
        const same = (n) => n === 'f' || n === 'k' || n === 'q' || connects(n);
        const ax = same(nE) || same(nW);
        this.sheetCells = this.sheetCells || [];
        this.sheetCells.push({ cx, cz, ch: c, axis: ax ? 'x' : 'z' });
        for (let i = 0; i < SUB; i++) {
          if (ax) this.setSub(bx + i, bz + 2, K.PLASTIC, [], { mv: 0, occ: [0, H], rend: false });
          else this.setSub(bx + 2, bz + i, K.PLASTIC, [], { mv: 0, occ: [0, H], rend: false });
        }
      } else if (isDoorChar(c)) {
        const ax = connects(nE) || connects(nW);
        for (let i = 0; i < SUB; i++) {
          if (ax) this.setSub(bx + i, bz + 2, K.DOOR, [[this.doorH, H]], { mv: 0, occ: true });
          else this.setSub(bx + 2, bz + i, K.DOOR, [[this.doorH, H]], { mv: 0, occ: true });
        }
        this.doorCells.push({ cx, cz, ch: c, axis: ax ? 'x' : 'z' });
      } else if (c === 'p') {
        const iv = [[0, this.partH]];
        this.setSub(bx + 2, bz + 2, K.PART, iv);
        armWall(K.PART, iv);
      } else if (c === 's') {
        for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) this.setSub(bx + i, bz + j, K.STAIR, [], { mv: 0, occ: false, rend: false });
      } else if (c === 'v') {
        for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) this.setSub(bx + i, bz + j, K.SHAFT, [[0, H]], { mv: 1, occ: true, rend: false });
      } else if (c === '=') {
        const ax = nE === '=' || nW === '=' || connects(nE) || connects(nW);
        for (let i = 0; i < SUB; i++) {
          if (ax) this.setSub(bx + i, bz + 2, K.RAIL, [[0, 1.05]], { mv: 1, occ: false, rend: false });
          else this.setSub(bx + 2, bz + i, K.RAIL, [[0, 1.05]], { mv: 1, occ: false, rend: false });
        }
      } else if (c === 'f' || c === 'k') {
        // studs: solid but see-through. plastic sheeting: blocks sight (you see shapes, not detail), and you walk through it anywhere (drape.js)
        const kind = c === 'f' ? K.STUD : K.PLASTIC;
        const same = (n) => n === 'f' || n === 'k' || n === 'q' || connects(n);
        const ax = same(nE) || same(nW);
        const occ = c === 'k' ? [0, H] : false, mv = c === 'k' ? 0 : 1;
        for (let i = 0; i < SUB; i++) {
          if (ax) this.setSub(bx + i, bz + 2, kind, [], { mv, occ, rend: false });
          else this.setSub(bx + 2, bz + i, kind, [], { mv, occ, rend: false });
        }
        this.sheetCells = this.sheetCells || [];
        this.sheetCells.push({ cx, cz, ch: c, axis: ax ? 'x' : 'z' });
      }
    }
    // walls touching the grid edge / outside: anything '.' is floor; ' ' = outside (no floor)
  }

  // material regions
  region(x0, z0, x1, z1, { wall, floor, ceil } = {}) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (!this.inC(x, z)) continue;
      const i = this.ci(x, z);
      if (wall !== undefined) this.cellMat[i] = wall;
      if (floor !== undefined) this.floorMat[i] = floor;
      if (ceil !== undefined) this.ceilMat[i] = ceil;
    }
  }

  // rasterize a prop footprint (world coords relative to floor). subcells whose centers lie inside.
  // Anything standing on the floor and no higher than a step isn't in the way: you step up on it and over it (and so do Clyde and it). surf: what it sounds like underfoot
  // step: false is for the few low things nobody could put a foot on (a stuffed bag, a bottle)
  rasterBox(x0, z0, x1, z1, h, { mv = 1, occ = true, kind = K.PROP, y0 = 0, step = true, surf = null } = {}) {
    let sx0 = Math.ceil(x0 * SUB - 0.5 + 1e-4), sx1 = Math.floor(x1 * SUB - 0.5 - 1e-4);
    let sz0 = Math.ceil(z0 * SUB - 0.5 + 1e-4), sz1 = Math.floor(z1 * SUB - 0.5 - 1e-4);
    // a box thinner than a cell that misses every cell centre (a glass panel, a rail) still has to block:
    // it takes the cell its middle is in
    if (sx1 < sx0) { sx0 = sx1 = Math.floor((x0 + x1) / 2 * SUB); this.thinFixed = (this.thinFixed || 0) + 1; }
    if (sz1 < sz0) { sz0 = sz1 = Math.floor((z0 + z1) / 2 * SUB); this.thinFixed = (this.thinFixed || 0) + 1; }
    for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
      if (!this.in(sx, sz)) continue;
      const i = this.si(sx, sz);
      if (this.k[i] !== K.EMPTY && this.k[i] !== K.PROP) continue;
      const was = this.k[i] === K.PROP && this.mv[i], low = mv && step && kind === K.PROP && !was && y0 <= Math.max(0.02, this.top[i] + 0.02) && y0 + h <= STEP && y0 + h > 0.02;
      this.top[i] = low ? Math.max(this.top[i], y0 + h) : 0; if (low && surf) this.topSurf.set(i, surf);
      this.k[i] = kind; this.mv[i] = mv && !low ? 1 : 0; this.rend[i] = 0;
      this.lo0[i] = y0; this.hi0[i] = y0 + h; this.lo1[i] = 1; this.hi1[i] = 0;
      if (occ) { this.ol0[i] = y0; this.oh0[i] = y0 + h; } else { this.ol0[i] = 1; this.oh0[i] = 0; }
    }
  }
  clearBox(x0, z0, x1, z1) {
    const sx0 = Math.ceil(x0 * SUB - 0.5 + 1e-4), sx1 = Math.floor(x1 * SUB - 0.5 - 1e-4);
    const sz0 = Math.ceil(z0 * SUB - 0.5 + 1e-4), sz1 = Math.floor(z1 * SUB - 0.5 - 1e-4);
    for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
      if (!this.in(sx, sz)) continue;
      const i = this.si(sx, sz);
      if (this.k[i] !== K.PROP) continue;
      this.k[i] = K.EMPTY; this.mv[i] = 0; this.top[i] = 0; this.lo0[i] = 1; this.hi0[i] = 0; this.ol0[i] = 1; this.oh0[i] = 0;
    }
  }
  // how high what's underfoot is at x, z: the highest of it within r (you're up as soon as some of your foot is on it)
  topAt(x, z, r = 0.14) {
    let t = 0;
    for (let sz = Math.floor((z - r) * SUB); sz <= Math.floor((z + r) * SUB); sz++) for (let sx = Math.floor((x - r) * SUB); sx <= Math.floor((x + r) * SUB); sx++) if (this.in(sx, sz)) t = Math.max(t, this.top[this.si(sx, sz)]);
    return t;
  }
  // is a world-rect free of movement blockers?
  boxFree(x0, z0, x1, z1) {
    const sx0 = Math.ceil(x0 * SUB - 0.5 + 1e-4), sx1 = Math.floor(x1 * SUB - 0.5 - 1e-4);
    const sz0 = Math.ceil(z0 * SUB - 0.5 + 1e-4), sz1 = Math.floor(z1 * SUB - 0.5 - 1e-4);
    for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
      if (!this.in(sx, sz)) return false;
      const i = this.si(sx, sz);
      if (this.mv[i] || (this.k[i] !== K.EMPTY && this.k[i] !== K.STAIR)) return false;
    }
    return true;
  }

  blockedAt(sx, sz) {
    if (!this.in(sx, sz)) return true;
    const i = this.si(sx, sz);
    if (!this.mv[i]) return false;
    if (this.k[i] === K.SHAFT && this.shaftOpen && this.shaftOpen(sx, sz)) return false;
    return true;
  }

  // circle collision, returns [x,z]. lastResidual is how far the result still overlaps something:
  // non-zero when the spot is a gap narrower than the circle (the pushes from either side just
  // alternate), so a mover can refuse that step instead of wedging itself into the gap
  collide(x, z, r) {
    this.lastResidual = 0;
    for (let it = 0; it < 7; it++) {
      const [best, bx, bz] = this.deepest(x, z, r);
      if (best <= 1e-5) return [x, z];
      if (it === 6) { this.lastResidual = best; break; }
      x += bx; z += bz;
    }
    return [x, z];
  }
  // the deepest overlap at (x,z) and the push that clears it: [depth, dx, dz]
  deepest(x, z, r) {
    {
      let best = 0, bx = 0, bz = 0;
      const sx0 = Math.floor((x - r) * SUB), sx1 = Math.floor((x + r) * SUB);
      const sz0 = Math.floor((z - r) * SUB), sz1 = Math.floor((z + r) * SUB);
      for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
        if (!this.blockedAt(sx, sz)) continue;
        const ax = sx * SS, az = sz * SS, cx = Math.max(ax, Math.min(x, ax + SS)), cz = Math.max(az, Math.min(z, az + SS));
        let dx = x - cx, dz = z - cz;
        const d = Math.hypot(dx, dz);
        let pen, nx, nz;
        if (d < 1e-6) {
          // inside a blocked cell: get out the shortest way to open space, measured across the whole
          // blocked run (not this cell's nearest side, which ties at a cell center and made the push
          // bounce back and forth between neighbours without ever leaving)
          // an opening only counts if the player fits in it (a crack between two shelves doesn't)
          let m = 1e9;
          const fit = Math.ceil((2 * r) / SS - 1e-6);
          for (const [ux, uz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            let n = 1, run = 0, start = 1;
            for (; n < 60; n++) {
              if (this.blockedAt(sx + ux * n, sz + uz * n)) { run = 0; continue; }
              if (run === 0) start = n;
              if (++run >= fit) break;
            }
            if (run < fit) continue;
            const edge = ux < 0 ? x - (sx - start + 1) * SS : ux > 0 ? (sx + start) * SS - x : uz < 0 ? z - (sz - start + 1) * SS : (sz + start) * SS - z;
            if (edge < m - 1e-6) { m = edge; nx = ux; nz = uz; }
          }
          if (m > 1e8) { m = 0; nx = 1; nz = 0; }
          pen = r + m;
        } else {
          if (d >= r) continue;
          pen = r - d; nx = dx / d; nz = dz / d;
        }
        if (pen > best) { best = pen; bx = nx * pen; bz = nz * pen; }
      }
      for (const o of this.dyn) {
        const p = o.collide && o.collide(x, z, r);
        if (p && p[2] > best) { best = p[2]; bx = p[0]; bz = p[1]; }
      }
      return [best, bx, bz];
    }
  }

  // line of sight between two points (floor-local y). returns true if blocked.
  losBlocked(ax, ay, az, bx, by, bz, { ignoreDyn = false, doorGlass = true } = {}) {
    const dx = bx - ax, dz = bz - az, dy = by - ay;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return false;
    let sx = Math.floor(ax * SUB), sz = Math.floor(az * SUB);
    const ex = Math.floor(bx * SUB), ez = Math.floor(bz * SUB);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tdx = Math.abs(SS / (dx || 1e-9)), tdz = Math.abs(SS / (dz || 1e-9));
    let tmx = dx > 0 ? ((sx + 1) * SS - ax) / dx : dx < 0 ? (sx * SS - ax) / dx : Infinity;
    let tmz = dz > 0 ? ((sz + 1) * SS - az) / dz : dz < 0 ? (sz * SS - az) / dz : Infinity;
    let t0 = 0;
    for (let n = 0; n < 2000; n++) {
      const t1 = Math.min(tmx, tmz, 1);
      if (this.in(sx, sz)) {
        const i = this.si(sx, sz);
        if (this.oh0[i] > this.ol0[i] && !(this.k[i] === K.SHAFT && this.shaftOpen && this.shaftOpen(sx, sz))) { // (in at the lift, stood open: its doors see to the rest)
          const y0 = ay + dy * t0, y1 = ay + dy * t1;
          const ylo = Math.min(y0, y1), yhi = Math.max(y0, y1);
          if (yhi > this.ol0[i] && ylo < this.oh0[i]) return true;
        }
      }
      if (sx === ex && sz === ez) break;
      if (t1 >= 1) break;
      if (tmx < tmz) { t0 = tmx; tmx += tdx; sx += stepX; } else { t0 = tmz; tmz += tdz; sz += stepZ; }
    }
    if (!ignoreDyn) for (const o of this.dyn) if (o.blocksSeg && o.blocksSeg(ax, ay, az, bx, by, bz, doorGlass)) return true;
    return false;
  }

  // does the segment pass through intact glass (interior glass or a window)? stops `stop` m short of b.
  glassSeg(ax, ay, az, bx, by, bz, stop = 0.15) {
    let dx = bx - ax, dz = bz - az, dy = by - ay;
    const len = Math.hypot(dx, dz);
    if (len < stop + 1e-3) return false;
    const f = (len - stop) / len;
    dx *= f; dz *= f; dy *= f;
    let sx = Math.floor(ax * SUB), sz = Math.floor(az * SUB);
    const ex = Math.floor((ax + dx) * SUB), ez = Math.floor((az + dz) * SUB);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tdx = Math.abs(SS / (dx || 1e-9)), tdz = Math.abs(SS / (dz || 1e-9));
    let tmx = dx > 0 ? ((sx + 1) * SS - ax) / dx : dx < 0 ? (sx * SS - ax) / dx : Infinity;
    let tmz = dz > 0 ? ((sz + 1) * SS - az) / dz : dz < 0 ? (sz * SS - az) / dz : Infinity;
    let t0 = 0;
    for (let n = 0; n < 2000; n++) {
      const t1 = Math.min(tmx, tmz, 1);
      if (this.in(sx, sz)) {
        const i = this.si(sx, sz), kk = this.k[i];
        if ((kk === K.GLASS || kk === K.WINDOW) && this.mv[i]) {
          const y = ay + dy * (t0 + t1) / 2;
          const lo = kk === K.GLASS ? 0.06 : 0.85, hi = kk === K.GLASS ? this.ceil - 0.06 : 2.55;
          if (y > lo && y < hi) return true;
        }
      }
      if (sx === ex && sz === ez) break;
      if (t1 >= 1) break;
      if (tmx < tmz) { t0 = tmx; tmx += tdx; sx += stepX; } else { t0 = tmz; tmz += tdz; sz += stepZ; }
    }
    return false;
  }

  // raycast in floor-local coords; returns {t, nx, ny, nz} or null. includes floor and ceiling planes.
  raycast(ox, oy, oz, dx, dy, dz, maxT = 30, skip = null, thruLow = false) {
    // a component that is zero but for rounding (an axis-aligned ray turned by a rotation) must not step
    if (Math.abs(dx) < 1e-9) dx = 0; if (Math.abs(dz) < 1e-9) dz = 0;
    let best = maxT, nx = 0, ny = 0, nz = 0;
    if (dy < -1e-6) { const t = (0 - oy) / dy; if (t > 0 && t < best) { best = t; ny = 1; } }
    if (dy > 1e-6) { const t = (this.ceil - oy) / dy; if (t > 0 && t < best) { best = t; ny = -1; nx = 0; nz = 0; } }
    const hl = Math.hypot(dx, dz);
    if (hl > 1e-6) {
      let sx = Math.floor(ox * SUB), sz = Math.floor(oz * SUB);
      const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
      const tdx = Math.abs(SS / (dx || 1e-9)), tdz = Math.abs(SS / (dz || 1e-9));
      let tmx = dx > 0 ? ((sx + 1) * SS - ox) / dx : dx < 0 ? (sx * SS - ox) / dx : Infinity;
      let tmz = dz > 0 ? ((sz + 1) * SS - oz) / dz : dz < 0 ? (sz * SS - oz) / dz : Infinity;
      let t0 = 0, lastAxis = -1;
      for (let n = 0; n < 1000 && t0 < best; n++) {
        if (this.in(sx, sz)) {
          const i = this.si(sx, sz);
          const t1 = Math.min(tmx, tmz);
          // (something hanging over the cell it starts in, a header or a jammed shutter, is still in the way going up)
          // (a low way through is a wall to the thing, all the way down, but only its header is really there. thruLow: the ray goes
          // through the opening, as your light, hands and eyes do. The flashlight took it for a wall in your face, and dimmed)
          const lo = thruLow && this.k[i] === K.LOW ? this.lo0[i] : this.ol0[i];
          if (this.oh0[i] > lo && (n > 0 || (dy > 0 && oy < lo))) {
            const y0 = oy + dy * t0, y1 = oy + dy * t1;
            if (Math.max(y0, y1) > lo && Math.min(y0, y1) < this.oh0[i]) {
              if (t0 < best) {
                best = t0; ny = 0;
                if (lastAxis === 0) { nx = -stepX; nz = 0; } else { nz = -stepZ; nx = 0; }
                // coming up under a hanging one
                if (y0 < lo - 0.01 && dy > 0) { best = (lo - oy) / dy; nx = 0; nz = 0; ny = -1; }
                // hitting the top of a low object
                if (y0 > this.oh0[i] - 0.01 && dy < 0) { best = (this.oh0[i] - oy) / dy; nx = 0; nz = 0; ny = 1; }
              }
              break;
            }
          }
        } else break;
        if (tmx < tmz) { t0 = tmx; tmx += tdx; sx += stepX; lastAxis = 0; } else { t0 = tmz; tmz += tdz; sz += stepZ; lastAxis = 1; }
      }
    }
    for (const o of this.dyn) if (o.raycast && o !== skip) {
      const h = o.raycast(ox, oy, oz, dx, dy, dz, best);
      if (h && h.t < best) { best = h.t; nx = h.nx; ny = h.ny; nz = h.nz; }
    }
    if (best >= maxT) return null;
    return { t: best, nx, ny, nz };
  }

  // is there a wall (or a thing as tall) standing between a and b? One b is set into, or hangs on, isn't between
  wallSeg(ax, ay, az, bx, by, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.04)); let run = false;
    for (let i = 1; i <= n; i++) {
      const u = i / n, sx = Math.floor((ax + (bx - ax) * u) * SUB), sz = Math.floor((az + (bz - az) * u) * SUB), y = ay + (by - ay) * u; if (!this.in(sx, sz)) { if (run) return true; continue; }
      const j = this.si(sx, sz), lo = this.k[j] === K.LOW ? this.lo0[j] : this.ol0[j], on = this.oh0[j] - lo > 1.9 && y > lo && y < this.oh0[j];
      if (run && !on) return true; run = on;
    }
    return false;
  }

  // ---------- navigation ----------
  buildNav(radius = 0.3) {
    this.navN = (this.navN || 0) + 1;
    const N = this.SW * this.SH;
    const INF = 1e9;
    const d = new Float32Array(N).fill(INF);
    for (let i = 0; i < N; i++) {
      const k = this.k[i];
      // (outside the building isn't somewhere to walk to: on a floor bigger than the tower's 48 x 36 there can be a lot of it)
      if (this.mv[i] || k === K.STAIR || k === K.SHAFT || this.rows[((i / this.SW) | 0) / SUB | 0][(i % this.SW) / SUB | 0] === ' ') d[i] = 0;
    }
    // chamfer distance transform
    const W = this.SW, Hh = this.SH;
    for (let z = 0; z < Hh; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (z > 0) v = Math.min(v, d[i - W] + 1);
      if (x > 0 && z > 0) v = Math.min(v, d[i - W - 1] + 1.414);
      if (x < W - 1 && z > 0) v = Math.min(v, d[i - W + 1] + 1.414);
      d[i] = v;
    }
    for (let z = Hh - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
      const i = z * W + x; let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
      if (z < Hh - 1) v = Math.min(v, d[i + W] + 1);
      if (x < W - 1 && z < Hh - 1) v = Math.min(v, d[i + W + 1] + 1.414);
      if (x > 0 && z < Hh - 1) v = Math.min(v, d[i + W - 1] + 1.414);
      d[i] = v;
    }
    this.clear = d;
    const need = (radius + 0.1) / SS;
    this.walk = new Uint8Array(N);
    for (let i = 0; i < N; i++) this.walk[i] = d[i] >= need ? 1 : 0;
    this.navRadius = radius;
  }
  // monster-blocked doors set by game: function(sx,sz) -> bool
  navOk(sx, sz) {
    if (!this.in(sx, sz)) return false;
    const i = this.si(sx, sz);
    if (!this.walk[i]) return false;
    // doors the monster can't use: a per-cell table (rebuilt at the start of every path search), so the
    // search doesn't build a string key and look up a Map for every neighbour it tries
    if (this.navCell) { if (this.navCell[this.ci(Math.floor(sx / SUB), Math.floor(sz / SUB))]) return false; }
    else if (this.navBlock && this.navBlock(sx, sz)) return false;
    return true;
  }
  // ok(x, z), if given: only somewhere it says yes to
  nearestWalkable(x, z, maxR = 8, ok = null) {
    const sx = Math.floor(x * SUB), sz = Math.floor(z * SUB);
    if (this.navOk(sx, sz)) return [sx, sz];
    for (let r = 1; r < maxR * SUB; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        if (this.navOk(sx + dx, sz + dz) && (!ok || ok((sx + dx + 0.5) / SUB, (sz + dz + 0.5) / SUB))) return [sx + dx, sz + dz];
      }
    }
    return null;
  }
  // extra(sx, sz), if given, adds a cost to stepping onto that subcell: a place to give a wide berth, for a
  // reason the caller knows (somewhere it was seen, a marked danger), without walling it off
  findPath(x0, z0, x1, z1, maxNodes = 60000, extra = null) {
    if (this.navPrep) this.navPrep();
    const s = this.nearestWalkable(x0, z0, 2), g = this.nearestWalkable(x1, z1, 3);
    if (!s || !g) return null;
    const W = this.SW, N = W * this.SH;
    // the callers' limits were set on the tower's own 48 x 36 outline. A bigger floor needs more: a search meant to
    // cross a floor gets all of it, a short one the same share as before
    maxNodes = maxNodes >= 20000 ? N : maxNodes * N / 43200;
    if (!this._g || this._g.length !== N) { this._g = new Float32Array(N); this._p = new Int32Array(N); this._st = new Uint32Array(N); this._gen = 0; this._hi = new Int32Array(1024); this._hf = new Float32Array(1024); }
    const gs = this._g, par = this._p, st = this._st;
    const gen = (this._gen += 2);
    const X = this.sx0, Z = this.sz0, si = this.si(s[0], s[1]), gi = this.si(g[0], g[1]);
    // binary heap in typed arrays: no garbage per step (the old one swapped through temporary arrays,
    // which on a long search was most of its time and fed the garbage collector)
    let heap = this._hi, hf = this._hf, hn = 0;
    const push = (i, f) => {
      if (hn === heap.length) { const a = new Int32Array(hn * 2); a.set(heap); const b = new Float32Array(hn * 2); b.set(hf); heap = this._hi = a; hf = this._hf = b; }
      let c = hn++;
      while (c > 0) { const p = (c - 1) >> 1; if (hf[p] <= f) break; heap[c] = heap[p]; hf[c] = hf[p]; c = p; }
      heap[c] = i; hf[c] = f;
    };
    const pop = () => {
      const top = heap[0]; hn--;
      if (hn > 0) {
        const li = heap[hn], lf = hf[hn]; let c = 0;
        for (;;) { const l = c * 2 + 1, r = l + 1; let m = -1, mf = lf; if (l < hn && hf[l] < mf) { m = l; mf = hf[l]; } if (r < hn && hf[r] < mf) m = r; if (m < 0) break; heap[c] = heap[m]; hf[c] = hf[m]; c = m; }
        heap[c] = li; hf[c] = lf;
      }
      return top;
    };
    const h = (i) => { const x = i % W + X, z = ((i / W) | 0) + Z; const ddx = Math.abs(x - g[0]), ddz = Math.abs(z - g[1]); return (ddx + ddz) + (1.414 - 2) * Math.min(ddx, ddz); };
    gs[si] = 0; par[si] = -1; st[si] = gen; push(si, h(si));
    let n = 0, found = false;
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    while (hn > 0 && n++ < maxNodes) {
      const c = pop();
      if (st[c] === gen + 1) continue;
      st[c] = gen + 1;
      if (c === gi) { found = true; break; }
      const cx = c % W + X, cz = ((c / W) | 0) + Z;
      for (let k = 0; k < 8; k++) {
        const ddx = DX[k], ddz = DZ[k], cost = DC[k];
        const nx = cx + ddx, nz = cz + ddz;
        if (!this.navOk(nx, nz)) continue;
        if (ddx && ddz && (!this.navOk(cx + ddx, cz) || !this.navOk(cx, cz + ddz))) continue;
        const ni = (nz - Z) * W + nx - X;
        if (st[ni] === gen + 1) continue;
        const ex = extra ? extra(nx, nz) : 0;
        if (ex >= 1e6) continue; // (shut to this walker: a locked door it knows of)
        const ng = gs[c] + cost + (this.clear[ni] < 4 ? 0.4 : 0) + (this.top[ni] > 0.05 ? 0.5 : 0) + ex; // (round something lying there, if that's as easy)
        if (st[ni] !== gen || ng < gs[ni]) { gs[ni] = ng; par[ni] = c; st[ni] = gen; push(ni, ng + h(ni)); }
      }
    }
    if (!found) return null;
    const pts = [];
    for (let c = gi; c !== -1; c = par[c]) pts.push([(c % W + X + 0.5) * SS, (((c / W) | 0) + Z + 0.5) * SS]);
    pts.reverse();
    return this.smoothPath(pts, extra);
  }
  walkLine(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / (SS * 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(1, n);
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!this.navOk(Math.floor(x * SUB), Math.floor(z * SUB))) return false;
    }
    return true;
  }
  // a shortcut is taken only where it's walkable and, with an extra cost, no dearer than the path it skips
  // (or the straight line would cut back through the place the path went round)
  smoothPath(pts, extra = null) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    const lineCost = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / SS); let c = 0; for (let k = 1; k <= n; k++) { const t = k / n; c += extra(Math.floor((ax + (bx - ax) * t) * SUB), Math.floor((az + (bz - az) * t) * SUB)); } return c; };
    // (extra.fair: a cost it pays nearly everywhere, like keeping off the walls. Then a shortcut needn't be free, only no dearer than the way it skips)
    let sum = null; if (extra && extra.fair) { sum = [0]; for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / SS * extra(Math.floor(pts[i][0] * SUB), Math.floor(pts[i][1] * SUB))); }
    let a = 0;
    while (a < pts.length - 1) {
      let b = pts.length - 1;
      while (b > a + 1 && (!this.walkLine(pts[a][0], pts[a][1], pts[b][0], pts[b][1]) || (extra && lineCost(pts[a][0], pts[a][1], pts[b][0], pts[b][1]) > 0.5 + (sum ? (sum[b] - sum[a]) * 1.05 : 0)))) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }
}

// ---------- mesh generation from grid ----------
// matFor(kind, cellMatId, outside) -> material key; returns map of key -> BufferGeometry
// baseFor(cellMatId): what the baseboard of a room with those walls is made of, null for a room that has none. It runs round the whole
// room, under its windows too: a piece of it on one wall reads as a mistake
const BASE_H = 0.11, BASE_T = { base_wood: 0.018, base_stone: 0.026, base_rubber: 0.008 }; // (not two alike: where two kinds meet at a corner, neither lies in the other's face)
export function buildGridMeshes(g, matFor, baseFor = () => null) {
  const H = g.ceil;
  const bases = new Map();
  const runs = new Map(); // key -> {dir, plane, lo, hi, mat, segs:[[a,b]]}
  const tops = new Map();
  const ivOf = (i) => {
    const r = [];
    if (g.hi0[i] > g.lo0[i]) r.push([g.lo0[i], g.hi0[i]]);
    if (g.hi1[i] > g.lo1[i]) r.push([g.lo1[i], g.hi1[i]]);
    return r;
  };
  const subtract = (A, B) => {
    let res = A.map((a) => a.slice());
    for (const b of B) {
      const nr = [];
      for (const a of res) {
        if (b[1] <= a[0] || b[0] >= a[1]) { nr.push(a); continue; }
        if (b[0] > a[0]) nr.push([a[0], b[0]]);
        if (b[1] < a[1]) nr.push([b[1], a[1]]);
      }
      res = nr;
    }
    return res.filter((a) => a[1] - a[0] > 0.005);
  };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let sz = g.sz0; sz < g.sz1; sz++) for (let sx = g.sx0; sx < g.sx1; sx++) {
    const i = g.si(sx, sz);
    if (!g.rend[i]) continue;
    const A = ivOf(i);
    if (!A.length) continue;
    const kind = g.k[i];
    const cx = Math.floor(sx / SUB), cz = Math.floor(sz / SUB);
    for (let d = 0; d < 4; d++) {
      const [ddx, ddz] = dirs[d];
      const nx = sx + ddx, nz = sz + ddz;
      let B = [], outside = false;
      if (!g.in(nx, nz)) outside = true;
      else {
        const ni = g.si(nx, nz);
        if (g.rend[ni] || g.k[ni] === K.SHAFT || g.k[ni] === K.FILL) B = ivOf(ni);
        if (g.k[ni] === K.SHAFT) B = [[0, H]];
      }
      const ex = subtract(A, B);
      if (!ex.length) continue;
      // facing cell material
      let mcx = Math.floor(nx / SUB), mcz = Math.floor(nz / SUB);
      if (!outside && (mcx === cx && mcz === cz)) { mcx = cx + ddx; mcz = cz + ddz; }
      if (!outside) {
        const chn = g.ch(mcx, mcz);
        if (chn === ' ') outside = true;
        if (WALLISH.has(chn) || chn === 'p') { // try the subcell's own cell
          const c2x = Math.floor(nx / SUB), c2z = Math.floor(nz / SUB);
          mcx = c2x; mcz = c2z;
          // in a room's inside corner that's a wall cell too: the room is the open cell across the corner
          if (WALLISH.has(g.ch(mcx, mcz))) {
            const q = (v) => { const m = ((v % SUB) + SUB) % SUB; return m > 2 ? 1 : m < 2 ? -1 : 0; };
            const dx = ddx || q(nx), dz = ddz || q(nz);
            if (dx && dz && openCell(g.ch(c2x + dx, c2z + dz))) { mcx = c2x + dx; mcz = c2z + dz; }
          }
        }
      }
      // and in a doorway, the room is the one on that side of the door
      if (!outside && isDoorChar(g.ch(mcx, mcz))) {
        const q = (v) => { const m = ((v % SUB) + SUB) % SUB; return m > 2 ? 1 : m < 2 ? -1 : 0; }, dx = q(nx), dz = q(nz);
        if (dx && openCell(g.ch(mcx + dx, mcz))) mcx += dx; else if (dz && openCell(g.ch(mcx, mcz + dz))) mcz += dz;
      }
      const cm = outside ? -1 : g.cellMat[g.ci(Math.max(g.X0, Math.min(g.X1 - 1, mcx)), Math.max(g.Z0, Math.min(g.Z1 - 1, mcz)))];
      // stairwell-facing faces are drawn by the stairwell
      if (!outside && g.ch(Math.floor(nx / SUB), Math.floor(nz / SUB)) === 's') continue;
      if (!outside && g.excl && g.excl.some((e) => (nx + 0.5) * SS > e[0] && (nx + 0.5) * SS < e[2] && (nz + 0.5) * SS > e[1] && (nz + 0.5) * SS < e[3])) continue;
      const mat = matFor(kind, cm, outside);
      if (!mat) continue;
      const plane = ddx ? (ddx > 0 ? (sx + 1) * SS : sx * SS) : (ddz > 0 ? (sz + 1) * SS : sz * SS);
      const along = ddx ? sz : sx;
      for (const [lo, hi] of ex) {
        const key = `${d}|${plane.toFixed(3)}|${lo.toFixed(3)}|${hi.toFixed(3)}|${mat}`;
        let r = runs.get(key);
        if (!r) { r = { d, plane, lo, hi, mat, segs: [] }; runs.set(key, r); }
        r.segs.push(along);
        const bm = lo < 0.01 && hi > 0.5 && (kind === K.WALL || kind === K.FILL || kind === K.WINDOW) && !outside ? baseFor(cm) : null;
        if (bm) {
          const kb = `${d}|${plane.toFixed(3)}|${bm}`;
          let rb = bases.get(kb);
          if (!rb) { rb = { d, plane, mat: bm, segs: [] }; bases.set(kb, rb); }
          rb.segs.push(along);
        }
      }
    }
    // horizontal faces (tops/bottoms of intervals not at floor/ceil)
    for (const [lo, hi] of A) {
      const mat = matFor(kind, g.cellMat[g.ci(cx, cz)], false, true);
      if (!mat) continue;
      if (hi < H - 0.005) { const key = `T|${hi.toFixed(3)}|${mat}|${sz}`; let r = tops.get(key); if (!r) { r = { y: hi, up: true, mat, sz, segs: [] }; tops.set(key, r); } r.segs.push(sx); }
      if (lo > 0.005) { const key = `B|${lo.toFixed(3)}|${mat}|${sz}`; let r = tops.get(key); if (!r) { r = { y: lo, up: false, mat, sz, segs: [] }; tops.set(key, r); } r.segs.push(sx); }
    }
  }
  const buckets = new Map();
  const getB = (m) => { let b = buckets.get(m); if (!b) { b = { p: [], n: [], u: [], idx: [] }; buckets.set(m, b); } return b; };
  const quad = (b, v0, v1, v2, v3, nrm, uv) => {
    const base = b.p.length / 3;
    for (const v of [v0, v1, v2, v3]) b.p.push(v[0], v[1], v[2]);
    for (let k = 0; k < 4; k++) b.n.push(nrm[0], nrm[1], nrm[2]);
    for (const t of uv) b.u.push(t[0], t[1]);
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const merge = (arr) => {
    arr.sort((a, b) => a - b);
    const out = [];
    let s = arr[0], e = arr[0];
    for (let k = 1; k < arr.length; k++) { if (arr[k] === e + 1) e = arr[k]; else if (arr[k] !== e) { out.push([s, e + 1]); s = e = arr[k]; } }
    out.push([s, e + 1]);
    return out;
  };
  for (const r of runs.values()) {
    const b = getB(r.mat);
    const off = 0;
    for (const [a0, a1] of merge(r.segs)) {
      const A0 = a0 * SS, A1 = a1 * SS;
      const y0 = r.lo, y1 = r.hi;
      if (r.d === 0) { // +x facing
        const x = r.plane + off;
        quad(b, [x, y0, A1], [x, y0, A0], [x, y1, A0], [x, y1, A1], [1, 0, 0], [[-A1 / 2, y0 / 2.8], [-A0 / 2, y0 / 2.8], [-A0 / 2, y1 / 2.8], [-A1 / 2, y1 / 2.8]]);
      } else if (r.d === 1) { // -x
        const x = r.plane - off;
        quad(b, [x, y0, A0], [x, y0, A1], [x, y1, A1], [x, y1, A0], [-1, 0, 0], [[A0 / 2, y0 / 2.8], [A1 / 2, y0 / 2.8], [A1 / 2, y1 / 2.8], [A0 / 2, y1 / 2.8]]);
      } else if (r.d === 2) { // +z
        const z = r.plane + off;
        quad(b, [A0, y0, z], [A1, y0, z], [A1, y1, z], [A0, y1, z], [0, 0, 1], [[A0 / 2, y0 / 2.8], [A1 / 2, y0 / 2.8], [A1 / 2, y1 / 2.8], [A0 / 2, y1 / 2.8]]);
      } else { // -z
        const z = r.plane - off;
        quad(b, [A1, y0, z], [A0, y0, z], [A0, y1, z], [A1, y1, z], [0, 0, -1], [[-A1 / 2, y0 / 2.8], [-A0 / 2, y0 / 2.8], [-A0 / 2, y1 / 2.8], [-A1 / 2, y1 / 2.8]]);
      }
    }
  }
  // the baseboards: a board with a face, a sloped top and two ends. Each runs its own thickness past the end of its wall, so two
  // meet at an outside corner, and run into the next wall at an inside one
  for (const r of bases.values()) {
    const b = getB(r.mat), sx = r.d === 0 ? 1 : r.d === 1 ? -1 : 0, sz = r.d === 2 ? 1 : r.d === 3 ? -1 : 0, flip = r.d === 1 || r.d === 2;
    // (a: along the wall, o: out from it)
    const P = (a, y, o) => (sx ? [r.plane + sx * o, y, a] : [a, y, r.plane + sz * o]), N = (a, y, o) => (sx ? [sx * o, y, a] : [a, y, sz * o]);
    const face = (q, n, u) => (flip ? quad(b, ...q, n, u) : quad(b, q[1], q[0], q[3], q[2], n, [u[1], u[0], u[3], u[2]]));
    const T = BASE_T[r.mat] || 0.018, H1 = BASE_H - 0.02, H2 = BASE_H;
    for (const [s0, s1] of merge(r.segs)) {
      const A0 = s0 * SS - T, A1 = s1 * SS + T, uv = (v0, v1) => [[A0, v0], [A1, v0], [A1, v1], [A0, v1]];
      face([P(A0, 0, T), P(A1, 0, T), P(A1, H1, T), P(A0, H1, T)], N(0, 0, 1), uv(0, H1));
      face([P(A0, H1, T), P(A1, H1, T), P(A1, H2, 0.004), P(A0, H2, 0.004)], N(0, 0.573, 0.819), uv(H1, H2));
      for (const [a, e] of [[A0, -1], [A1, 1]]) { const q = [P(a, 0, 0), P(a, 0, T), P(a, H1, T), P(a, H2, 0)], u = [[0, 0], [T, 0], [T, H1], [0, H2]], n = N(e, 0, 0); if ((e < 0) === flip) quad(b, ...q, n, u); else quad(b, q[1], q[0], q[3], q[2], n, [u[1], u[0], u[3], u[2]]); }
    }
  }
  for (const r of tops.values()) {
    const b = getB(r.mat);
    const z0 = r.sz * SS, z1 = z0 + SS;
    for (const [a0, a1] of merge(r.segs)) {
      const x0 = a0 * SS, x1 = a1 * SS, y = r.y;
      if (r.up) quad(b, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]);
      else quad(b, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    }
  }
  const out = {};
  for (const [m, b] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    geo.setIndex(b.idx);
    geo.computeTangents && false;
    out[m] = geo;
  }
  return out;
}

// floor or ceiling quads by material map; greedy rectangles over cells
export function buildPlanes(g, matArr, y, up, skip) {
  const W = g.W, H = g.Hc, X = g.X0, Z = g.Z0; // (x, z below count from the map's corner)
  // worked in quarter cells: under a wall or a door the material changes along the wall's middle, so each room's
  // floor and ceiling run right up to its own walls. A quarter takes the open cell it's nearest to
  const W2 = W * 2, H2 = H * 2, mat = new Int16Array(W2 * H2);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const cx = x + X, cz = z + Z, own = skip(cx, cz) ? -1 : (matArr[z * W + x] ?? -1), ch = g.ch(cx, cz);
    const wall = own >= 0 && (WALLISH.has(ch) || isDoorChar(ch));
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      let m = own >= 0 && skip(cx, cz, i, j) ? -1 : own; // (a quarter can be missing by itself: a tile out of the ceiling)
      if (wall) for (const [dx, dz] of [[0, j * 2 - 1], [i * 2 - 1, 0], [i * 2 - 1, j * 2 - 1]]) {
        if (!openCell(g.ch(cx + dx, cz + dz)) || skip(cx + dx, cz + dz)) continue;
        const o = matArr[(z + dz) * W + x + dx]; if (o >= 0) m = o; break;
      }
      mat[(z * 2 + j) * W2 + x * 2 + i] = m;
    }
  }
  const used = new Uint8Array(W2 * H2);
  const buckets = new Map(), all = [], onX = new Map(), onZ = new Map(); // every corner, by the line it's on
  for (let z = 0; z < H2; z++) for (let x = 0; x < W2; x++) {
    const i = z * W2 + x, m = mat[i];
    if (used[i] || m < 0) continue;
    let w = 1;
    while (x + w < W2 && !used[i + w] && mat[i + w] === m) w++;
    let h = 1;
    outer: while (z + h < H2) {
      for (let k = 0; k < w; k++) { const j = (z + h) * W2 + x + k; if (used[j] || mat[j] !== m) break outer; }
      h++;
    }
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) used[(z + dz) * W2 + x + dx] = 1;
    let b = buckets.get(m); if (!b) { b = { p: [], n: [], u: [], idx: [] }; buckets.set(m, b); }
    let rects = [[x / 2 + X, z / 2 + Z, (x + w) / 2 + X, (z + h) / 2 + Z]];
    for (const e of g.excl || []) {
      const nr = [];
      for (const r of rects) {
        if (e[0] >= r[2] || e[2] <= r[0] || e[1] >= r[3] || e[3] <= r[1]) { nr.push(r); continue; }
        if (e[1] > r[1]) nr.push([r[0], r[1], r[2], e[1]]);
        if (e[3] < r[3]) nr.push([r[0], e[3], r[2], r[3]]);
        const zz0 = Math.max(r[1], e[1]), zz1 = Math.min(r[3], e[3]);
        if (e[0] > r[0]) nr.push([r[0], zz0, e[0], zz1]);
        if (e[2] < r[2]) nr.push([e[2], zz0, r[2], zz1]);
      }
      rects = nr;
    }
    for (const r of rects) {
      all.push([b, r]);
      for (const x of [r[0], r[2]]) for (const z of [r[1], r[3]]) { if (!onX.has(x)) onX.set(x, new Set()); onX.get(x).add(z); if (!onZ.has(z)) onZ.set(z, new Set()); onZ.get(z).add(x); }
    }
  }
  // where another piece's corner touches the middle of an edge, the edge gets a point there too: without it the two don't quite meet,
  // and a row of black specks shows along the seam
  const mids = (m, k, a, c) => [...m.get(k)].filter((v) => v > a && v < c).sort((p, q) => p - q);
  for (const [b, [x0, z0, x1, z1]] of all) {
    const n = mids(onZ, z0, x0, x1), e = mids(onX, x1, z0, z1), s = mids(onZ, z1, x0, x1).reverse(), w = mids(onX, x0, z0, z1).reverse();
    const ring = [[x0, z0], ...n.map((x) => [x, z0]), [x1, z0], ...e.map((z) => [x1, z]), [x1, z1], ...s.map((x) => [x, z1]), [x0, z1], ...w.map((z) => [x0, z])];
    const base = b.p.length / 3, N = ring.length, hub = N > 4; if (hub) ring.push([(x0 + x1) / 2, (z0 + z1) / 2]);
    for (const [x, z] of ring) { b.p.push(x, y, z); b.n.push(0, up ? 1 : -1, 0); b.u.push(x, up ? -z : z); }
    const tri = (i, j, k) => { if (up) b.idx.push(base + i, base + k, base + j); else b.idx.push(base + i, base + j, base + k); };
    if (hub) for (let i = 0; i < N; i++) tri(N, i, (i + 1) % N); else { tri(0, 1, 2); tri(0, 2, 3); }
  }
  const out = {};
  for (const [m, b] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    geo.setIndex(b.idx);
    out[m] = geo;
  }
  return out;
}
