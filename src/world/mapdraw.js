// Small helper to author floor maps with drawing commands instead of hand-aligned ASCII.
export const MW = 48, MH = 36;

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
export const ELEV = { x0: 22.75, x1: 26.25, z0: 13.75, z1: 17.25, doorX: 24.5, doorZ: 13.5 };

export class MapDraw {
  constructor(w = MW, h = MH, fill = '.') {
    this.w = w; this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill(fill));
  }
  set(x, z, c) { if (x >= 0 && z >= 0 && x < this.w && z < this.h) this.g[z][x] = c; return this; }
  get(x, z) { return this.g[z] && this.g[z][x]; }
  hline(x0, x1, z, c = '#') { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, z, c); return this; }
  vline(x, z0, z1, c = '#') { for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, z, c); return this; }
  rect(x0, z0, x1, z1, c = '#') { this.hline(x0, x1, z0, c); this.hline(x0, x1, z1, c); this.vline(x0, z0, z1, c); this.vline(x1, z0, z1, c); return this; }
  fill(x0, z0, x1, z1, c) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, z, c); return this; }
  perimeter(c = 'W', corner = '#') {
    this.hline(0, this.w - 1, 0, c); this.hline(0, this.w - 1, this.h - 1, c);
    this.vline(0, 0, this.h - 1, c); this.vline(this.w - 1, 0, this.h - 1, c);
    for (const [x, z] of [[0, 0], [this.w - 1, 0], [0, this.h - 1], [this.w - 1, this.h - 1]]) this.set(x, z, corner);
    // structural columns every 6m on the facade
    if (c === 'W') for (let x = 6; x < this.w - 1; x += 6) { this.set(x, 0, '#'); this.set(x, this.h - 1, '#'); }
    if (c === 'W') for (let z = 6; z < this.h - 1; z += 6) { this.set(0, z, '#'); this.set(this.w - 1, z, '#'); }
    return this;
  }
  core(level) {
    CORE.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        let ch = row[i];
        if (ch === 'E' && level > 11) ch = '#';
        if (ch === 'E' && level < -2) ch = '#';
        // on the office floors the east room on the south side is the public restroom: an open doorway, no door
        // (its bent entry is built in coreDressing). The west room is the janitor's closet and keeps its door
        if (ch === 'D' && j === CORE.length - 1 && i === 9 && level >= 0 && level <= 18) ch = '.';
        this.set(CORE_X + i, CORE_Z + j, ch);
      }
    });
    return this;
  }
  rows() { return this.g.map((r) => r.join('')); }
  print() { return this.rows().map((r, i) => String(i).padStart(2) + ' ' + r).join('\n'); }
}
