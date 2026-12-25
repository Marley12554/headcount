// What the map boards call the rooms on each floor. at: any open cell in the room; kind: see Wayfinding. A room that
// isn't here is hatched on the map and has no name (STAFF ONLY in the key), so leave out what players should find
// for themselves. Rooms that aren't built yet may be listed: a board leaves out what isn't in the floor's own map.
import { Wayfinding, SIGN_RED, LINE, lane } from '../world/wayfinding.js';
import { floorName } from '../game/state.js';

export const ROOMS = {
  0: [
    { at: [24, 5], text: 'LOBBY', kind: 'hall', big: true, box: [10, 1, 36, 11] }, { at: [5, 16], text: 'SECURITY' }, { at: [38, 18], text: 'RECEPTION', kind: 'hall', box: [30, 13, 46, 22] }, { at: [36, 32], text: 'LOADING' },
    { at: [12, 35], text: 'KITCHEN' }, { at: [21, 35], text: 'STAFF CAFE' }, { at: [3, 40], text: 'LOCKERS', box: [1, 36, 4, 41] }, { at: [20, 40], text: 'BACK HALL', kind: 'hall', box: [6, 39, 28, 41] }, { at: [20, 29], text: 'SERVICE HALL', kind: 'hall', box: [18, 29, 28, 30] },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
  '-1': [
    { at: [8, 4], text: 'PARKING', kind: 'hall', big: true, box: [1, 1, 16, 17] }, { at: [6, -8], text: 'PARKING NORTH', kind: 'hall', big: true, box: [1, -15, 19, -1] }, { at: [24, 11], text: 'ELEVATORS', kind: 'hall' },
    { at: [17, -12], text: 'FOUNTAIN PUMPS' }, { at: [22, -14], text: 'TENANT STORAGE' }, { at: [41, -12], text: 'BIKE ROOM' }, { at: [35, -8], text: 'SERVICE TUNNEL', kind: 'tunnel' },
    { at: [26, -8], text: 'SERVICE TUNNEL', kind: 'tunnel' }, { at: [28, -3], text: 'WORKSHOP' }, { at: [39, -3], text: 'ROAD SALT' }, { at: [45, 25], text: 'BOOTH' },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
  '-2': [
    { at: [35, 5], text: 'GENERATOR', big: true }, { at: [6, 5], text: 'ELECTRICAL' }, { at: [5, 20], text: 'BOILER ROOM' }, { at: [22, 10], text: 'CORRIDOR', kind: 'hall' }, { at: [35, 20], text: '', kind: 'hall' },
    { at: [3, -10], text: 'COOLING PLANT' }, { at: [4, -2], text: 'WEST TUNNEL', kind: 'tunnel', box: [1, -3, 12, -1] }, { at: [20, -8], text: 'MIDDLE TUNNEL', kind: 'tunnel', box: [14, -9, 23, -1] }, { at: [40, -2], text: 'EAST TUNNEL', kind: 'tunnel', box: [30, -9, 46, -1] },
    { at: [18, -13], text: 'PIPE STORE' }, { at: [28, -13], text: 'WATER AND POWER IN' }, { at: [23, -3], text: 'WATER TANKS' }, { at: [36, -10], text: 'OLD STORAGE' }, { at: [8, 30], text: '', kind: 'hall' },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
};

const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // the way a sign faces
const GREEN = '#24553a', NAMES = { 0: 'LOBBY', '-1': 'PARKING', '-2': 'MECHANICAL' };
// what hangs where. x, z: on the wall's face or up to 15 cm off it (it's seated on the wall)
const PUT = {
  0: (w) => {
    w.board({ x: 21.9, z: 13.4, ry: N }).board({ x: 18.4, z: 17.6, ry: W }).board({ x: 4.6, z: 30.6, ry: E });
    w.sign({ text: 'STAIR A', icon: 'stair', arrow: 'right', x: 20.2, y: 2.5, z: 13.4, ry: N, cap: 0.1, bg: GREEN });
    w.sign({ text: 'STAIR A', icon: 'stair', x: 18.4, y: 2.42, z: 19.6, ry: W, cap: 0.1, bg: GREEN, flag: true });
    w.sign({ text: 'SECURITY', x: 8.5, y: 2.42, z: 12.4, ry: N, cap: 0.1 });
    w.sign({ text: ['SERVICE', 'STAIR B'], icon: 'stair', x: 14.5, y: 2.5, z: 28.4, ry: N, cap: 0.085 });
    w.sign({ text: 'SERVICE', x: 24.5, y: 2.42, z: 28.4, ry: N, cap: 0.1 });
    // the back wing
    w.board({ x: 47.4, z: 12.5, ry: W, w: 0.94, h: 0.72 }).board({ x: 26.6, z: 37.2, ry: E });
    w.sign({ text: 'KITCHEN', x: 11.5, y: 2.42, z: 31.4, ry: N, cap: 0.1 }).sign({ text: 'KITCHEN', x: 12.5, y: 2.42, z: 38.6, ry: S, cap: 0.1 });
    w.sign({ text: 'STAFF CAFE', x: 19.5, y: 2.42, z: 31.4, ry: N, cap: 0.1 }).sign({ text: 'STAFF CAFE', x: 23.5, y: 2.42, z: 38.6, ry: S, cap: 0.1 });
    w.sign({ text: 'LOCKERS', x: 5.6, y: 2.4, z: 38.6, ry: E, cap: 0.1, flag: true });
    w.sign({ text: 'LOBBY', x: 14.5, y: 2.42, z: 28.6, ry: S, cap: 0.1 }).sign({ text: 'LOBBY', x: 24.5, y: 2.42, z: 28.6, ry: S, cap: 0.1 });
    w.sign({ text: 'LOADING', x: 30.4, y: 2.42, z: 31.5, ry: W, cap: 0.12 });
    w.sign({ text: 'STAIR B', icon: 'stair', x: 4.6, y: 2.42, z: 29.45, ry: E, cap: 0.12, bg: GREEN, flag: true });
  },
  '-1': (w) => {
    w.board({ x: 20.9, z: 13.4, ry: N }).board({ x: 18.4, z: 19.07, ry: W, w: 0.86, h: 0.66 }).board({ x: 4.6, z: 30.6, ry: E });
    w.sign({ text: 'STAIR A', icon: 'stair', x: 18.4, y: 2.4, z: 19.7, ry: W, cap: 0.13, bg: GREEN, flag: true });
    w.sign({ text: 'STAIR B', icon: 'stair', x: 4.6, y: 2.4, z: 29.45, ry: E, cap: 0.13, bg: GREEN, flag: true });
    w.painted({ text: 'ELEVATOR', arrow: 'left', x: 18.4, y: 1.7, z: 16.1, ry: W, cap: 0.16, band: '#2c4a63' });
    w.painted({ text: 'STAIR B', arrow: 'left', x: 20.0, y: 1.7, z: 24, ry: S, cap: 0.2, band: GREEN });
  },
  '-2': (w) => {
    w.board({ x: 20.9, z: 13.4, ry: N }).board({ x: 18.4, z: 18.4, ry: W }).board({ x: 4.6, z: 30.6, ry: E });
    w.sign({ text: 'STAIR A', icon: 'stair', x: 18.4, y: 2.32, z: 19.7, ry: W, bg: GREEN, flag: true });
    w.sign({ text: 'STAIR B', icon: 'stair', x: 4.6, y: 2.32, z: 29.45, ry: E, bg: GREEN, flag: true });
    w.sign({ text: 'GENERATOR', x: 29.4, y: 2.42, z: 10.5, ry: W, cap: 0.15, bg: SIGN_RED });
    w.sign({ text: 'GENERATOR', arrow: 'right', x: 18.4, y: 2.32, z: 14.0, ry: W, bg: SIGN_RED, flag: true });
    w.sign({ text: 'ELECTRICAL', x: 12.6, y: 2.42, z: 10.5, ry: E });
    w.sign({ text: ['BOILER ROOM', 'STAIR B'], icon: 'stair', x: 11.6, y: 2.48, z: 18.5, ry: E, cap: 0.09 });
    w.sign({ text: 'STAIR B', icon: 'stair', x: 8.5, y: 2.42, z: 26.4, ry: N, bg: GREEN });
    w.sign({ text: 'BOILER ROOM', x: 8.5, y: 2.42, z: 26.6, ry: S, cap: 0.1 });
    // under the plaza: every door off the tunnels, on the tunnel's side, and the tunnels' own names
    w.sign({ text: 'TUNNELS', x: 14.5, y: 2.42, z: 0.6, ry: S }).sign({ text: 'ELEVATORS', x: 14.5, y: 2.42, z: 0.4, ry: N });
    w.sign({ text: 'ELECTRICAL', x: 10.5, y: 2.42, z: 0.4, ry: N });
    w.sign({ text: 'COOLING PLANT', x: 6.5, y: 2.42, z: -3.4, ry: S, cap: 0.1 }).sign({ text: 'COOLING PLANT', x: 13.6, y: 2.42, z: -7.5, ry: E, cap: 0.1 });
    w.sign({ text: 'WATER TANKS', x: 23.5, y: 2.42, z: -5.6, ry: N, cap: 0.1 }).sign({ text: 'WATER TANKS', x: 17.4, y: 2.42, z: -2.5, ry: W, cap: 0.1 });
    w.sign({ text: 'PIPE STORE', x: 18.5, y: 2.42, z: -9.4, ry: S }).sign({ text: 'WATER AND POWER IN', x: 28.5, y: 2.42, z: -9.4, ry: S, cap: 0.09 });
    w.sign({ text: 'OLD STORAGE', x: 33.4, y: 2.42, z: -7.5, ry: W, cap: 0.1 }).sign({ text: 'OLD STORAGE', x: 40.5, y: 2.42, z: -3.4, ry: S, cap: 0.1 });
    w.painted({ text: 'WEST TUNNEL', x: 10.4, y: 1.7, z: -3.4, ry: S }).painted({ text: 'MIDDLE TUNNEL', x: 20.2, y: 1.7, z: -5.6, ry: N }).painted({ text: 'EAST TUNNEL', x: 36.2, y: 1.7, z: -3.4, ry: S });
    plantLines(w);
  },
};
// B2's floor lines: from both stairs and the elevators to the plant a contractor would be sent to, side by side until each
// turns off for its door. (Fuel Storage has none on purpose, like the maps: that one you follow the yellow pipe to.)
// p: how far apart they run, painted; the maps spread them wider
function plantLines(w) {
  const X = 14.4, routes = (p) => {
    const z = 20.5, hall = 10.6, b = [[5.05, 28.4], [8.4, 28.4], [8.4, 25.4], [9.8, 25.4], [9.8, 18.5], [X - p, 18.5]];
    return {
      // Stair A's door: west, then north up the corridor
      boiler: [[17.75, z + 1.5 * p], [X - 2 * p, z + 1.5 * p], [X - 2 * p, 18.5 + 2 * p], [12.15, 18.5 + 2 * p]],
      electrical: [[17.75, z + 0.5 * p], [X - p, z + 0.5 * p], [X - p, hall - p], [13.05, hall - p]],
      cooling: [[17.75, z - 0.5 * p], [X, z - 0.5 * p], [X, -2.6]],
      generator: [[17.75, z - 1.5 * p], [X + p, z - 1.5 * p], [X + p, hall], [28.95, hall]],
      // the elevators: the ones that go west join the others at the corner
      electrical2: [[27.9, hall - p], [X - p, hall - p]], cooling2: [[27.9, hall - 2 * p], [X, hall - 2 * p]],
      // Stair B's door: through the boiler room, stopping at the edge of the bundle
      electrical3: lane(b, p), cooling3: b, generator3: lane(b, -p),
      // past the tunnels' door the violet one divides
      plant: [[X, -2.6], [X, -7.4], [13.95, -7.4]], tanks: [[X + 0.12, -2.6], [16.95, -2.6]],
    };
  };
  const R = routes(0.2), M = routes(0.34), to = (k, text, color, o = {}) => w.line(R[k], { map: M[k], text, color, ...o }), q = { quiet: true, end: false };
  const C = 'COOLING AND TANKS';
  to('boiler', 'BOILER ROOM', LINE.orange, { names: [[4.6]] });
  to('electrical', 'ELECTRICAL', LINE.white, { names: [[5.4], [11.5]] });
  to('cooling', C, LINE.violet, { names: [[5.7], [12.1], [18.5]], heads: [15.6, 22], end: false });
  to('generator', 'GENERATOR', LINE.red, { names: [[5.8], [12.5], [19.5], [26]], heads: [14.8, 22.8] });
  to('electrical2', 'ELECTRICAL', LINE.white, { ...q, names: [[4.4, true], [10.6, true]] });
  to('cooling2', C, LINE.violet, { ...q, names: [[4.4, true], [10.6, true]] });
  to('electrical3', 'ELECTRICAL', LINE.white, { ...q, names: [[1.7], [11.2]] });
  to('cooling3', C, LINE.violet, { ...q, names: [[1.7], [11.2]] });
  to('generator3', 'GENERATOR', LINE.red, { ...q, names: [[1.7], [11.2]] });
  to('plant', 'COOLING PLANT', LINE.violet, { quiet: true, names: [[2.3]], heads: [0.8] });
  to('tanks', 'WATER TANKS', LINE.violet, { quiet: true, names: [[1.1, true]] });
}
// called for each floor by coreDressing
export function putSigns(floor, B, g) {
  const L = floor.level, put = PUT[L]; if (!put) return;
  const w = new Wayfinding({ code: floorName(L), name: NAMES[L], map: { rows: g.rows, x0: g.X0, z0: g.Z0 }, foot: floor.foot, rooms: ROOMS[L], seed: 3 + L });
  put(w); w.seat(B.mount); floor.signs = w.finish(B); floor.signs.way = w; floor.signs.loose = w.loose || []; floor.signs.lines = w.lines; floor.signs.at = w.boards.map((b) => ({ x: b.x, z: b.z, ry: b.ry }));
}
