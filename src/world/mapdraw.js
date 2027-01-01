// Small helper to author floor maps with drawing commands instead of hand-aligned ASCII.
import { BOTTOM_FLOOR, ROOF, TOP, LIFT_TOP } from './tower.js';

export const MW = 48, MH = 36;
// inside the tower's outer walls, on every floor that stops at them
export const FOOT = { x0: 0.4, z0: 0.4, x1: 47.6, z1: 35.6 };

export const CORE = [
  // x 18..29, z 13..23
  '######E##ee#',
  '#sss#vvv#vv#',
  '#sss#vvv#vv#',
  '#sss#vvv#vv#',
  '#sss########',
  '#sss#..#...#',
  '#sss#..#...#',
  'Ssss#..#...#',
  '#####..#...#',
  'XXXX#..#...#',
  'XXXX#D###D##',
];
export const CORE_X = 18, CORE_Z = 13;
// stairwell interior (world) and elevator car rect
export const STAIR = { x0: 18.6, x1: 22.4, z0: 13.6, z1: 21.4, land: 18.4, mid: 15.3, wx0: 20.1, wx1: 20.9 };
// ---------- the stairwells ----------
// One stairwell is drawn, round STAIR above. Where each real one stands is a StairPlace: Stair A is right there, and
// Stair B is the same shaft turned half round into the south-west corner, so its door faces east into the building.
// Anything that has to do with stairs works in the drawn stairwell's own coordinates ("local") and turns them with
// X/Z, which go both ways (a half turn undoes itself). Which stairwell a point belongs to is never stored apart from
// the point: stairAt says which shaft it is inside of, nearestStair whose door it is nearest to.
export class StairPlace {
  constructor(id, min, max, turn = null) {
    this.id = id; this.name = 'STAIR ' + id; this.min = min; this.max = max; this.turn = turn; this.s = turn ? -1 : 1;
    const ax = this.X(STAIR.x0), bx = this.X(STAIR.x1), az = this.Z(STAIR.z0), bz = this.Z(STAIR.z1);
    this.x0 = Math.min(ax, bx); this.x1 = Math.max(ax, bx); this.z0 = Math.min(az, bz); this.z1 = Math.max(az, bz);
    this.out = -this.s;                                  // the world x direction from the door out onto the floor
    this.doorX = this.X(18.5); this.doorZ = this.Z(20.5); // the middle of the door cell
    this.mouth = this.at(18.3, 20.6);                    // in the doorway, on the floor's side
    this.floorPt = this.at(17.55, 20.6);                 // just outside the door, on the floor
    this.landPt = this.at(19.6, 20.6);                   // just inside it, on the landing
    this.well = null;                                    // the built Stairwell (world.addStair)
  }
  X(x) { return this.turn ? this.turn[0] - x : x; }
  Z(z) { return this.turn ? this.turn[1] - z : z; }
  at(x, z) { return [this.X(x), this.Z(z)]; }
  get doorCell() { return [Math.floor(this.doorX), Math.floor(this.doorZ)]; }
  inside(x, z, pad = 0) { return x > this.x0 - pad && x < this.x1 + pad && z > this.z0 - pad && z < this.z1 + pad; }
  has(L) { return L >= this.min && L <= this.max; }
  door(L) { return this.well ? this.well.door(L) : undefined; }
  toDoor(x, z) { return Math.hypot(x - this.doorX, z - this.doorZ); }
}
export const STAIRS = [new StairPlace('A', BOTTOM_FLOOR, ROOF), new StairPlace('B', BOTTOM_FLOOR, TOP, [23, 49])];
export const stairAt = (x, z, pad = 0) => STAIRS.find((s) => s.inside(x, z, pad)) || null;
// the stairwell whose door is nearest (on storey L, if given: only those that go there)
export const nearestStair = (x, z, L = null) => { let b = null, bd = 1e9; for (const s of STAIRS) if (L === null || s.has(L)) { const d = s.toDoor(x, z); if (d < bd) { bd = d; b = s; } } return b || STAIRS[0]; };
// the car's inside, the middle of its doorway, and half how wide that is (1.8 m, as a building this size has: the map's one cell for it is
// opened out by elevator.js). H: how high the doorway is
export const ELEV = { x0: 22.75, x1: 26.25, z0: 13.85, z1: 17.25, doorX: 24.5, doorZ: 13.5, half: 0.9, H: 2.1 };

export class MapDraw {
  // (x0, z0): the world cell of the map's north-west corner. Every x, z here is a world cell
  constructor(w = MW, h = MH, fill = '.', { x0 = 0, z0 = 0 } = {}) {
    this.w = w; this.h = h; this.x0 = x0; this.z0 = z0; this.x1 = x0 + w - 1; this.z1 = z0 + h - 1;
    this.g = Array.from({ length: h }, () => Array(w).fill(fill));
  }
  set(x, z, c) { if (x >= this.x0 && z >= this.z0 && x <= this.x1 && z <= this.z1) this.g[z - this.z0][x - this.x0] = c; return this; }
  get(x, z) { const r = this.g[z - this.z0]; return r && r[x - this.x0]; }
  hline(x0, x1, z, c = '#') { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, z, c); return this; }
  vline(x, z0, z1, c = '#') { for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, z, c); return this; }
  rect(x0, z0, x1, z1, c = '#') { this.hline(x0, x1, z0, c); this.hline(x0, x1, z1, c); this.vline(x0, z0, z1, c); this.vline(x1, z0, z1, c); return this; }
  fill(x0, z0, x1, z1, c) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, z, c); return this; }
  perimeter(c = 'W', corner = '#') {
    const { x0, z0, x1, z1 } = this;
    this.rect(x0, z0, x1, z1, c);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) this.set(x, z, corner);
    // structural columns every 6m on the facade
    if (c === 'W') for (let x = x0 + 6; x < x1; x += 6) { this.set(x, z0, '#'); this.set(x, z1, '#'); }
    if (c === 'W') for (let z = z0 + 6; z < z1; z += 6) { this.set(x0, z, '#'); this.set(x1, z, '#'); }
    return this;
  }
  core(level) {
    CORE.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        let ch = row[i];
        if (ch === 'E' && level > LIFT_TOP) ch = '#';
        if (ch === 'E' && level < BOTTOM_FLOOR) ch = '#';
        // on the office floors the east room on the south side is the public restroom: an open doorway, no door
        // (its bent entry is built in coreDressing). The west room is the janitor's closet and keeps its door
        if (ch === 'D' && j === CORE.length - 1 && i === 9 && level >= 0 && level <= TOP) ch = '.';
        this.set(CORE_X + i, CORE_Z + j, ch);
      }
    });
    return this;
  }
  // Stair B's shaft: the core's stairwell cells, turned half round into the south-west corner
  stairB() {
    const s = STAIRS[1];
    for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) this.set(...s.at(CORE_X + i + 0.5, CORE_Z + j + 0.5).map(Math.floor), CORE[j][i]);
    return this;
  }
  rows() { return this.g.map((r) => r.join('')); }
  // a blank map the size a level asks for (def.map: { w, h, x0, z0 }), or the tower's own outline
  static of(def) { const q = def.map || {}; return new MapDraw(q.w, q.h, '.', q); }
  print() { return this.rows().map((r, i) => String(i + this.z0).padStart(3) + ' ' + r).join('\n'); }
}
