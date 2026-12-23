// Small helper to author floor maps with drawing commands instead of hand-aligned ASCII.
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
export const ELEV = { x0: 22.75, x1: 26.25, z0: 13.75, z1: 17.25, doorX: 24.5, doorZ: 13.5 };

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
  print() { return this.rows().map((r, i) => String(i + this.z0).padStart(3) + ' ' + r).join('\n'); }
}
