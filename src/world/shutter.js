// Fire shutters that came down with the lockdown and jammed part way: a run of 'H' cells on a floor's map. The
// grid (K.LOW) lets everyone walk through below SHUT and stops sight and light above it. Here: what they look like,
// getting down to go under one, and how near something is to one.
import { G } from '../game/state.js';
import { SHUT, HOLE } from './grid.js';
import { sign } from '../game/things.js';
import { pushBox } from './stair.js';

const HEAD = 2.3; // the lintel's underside, where the curtain comes out

// (and the low ways through a wall that only you and Clyde fit: 'L' cells, lowWays below)
// a floor's runs of cells: { axis, a0, a1, c, hole }, the line's ends and where it stands across
function runsOf(g) {
  const out = [];
  for (const { cx, cz, axis, hole = false } of g.lowCells || []) {
    const a = axis === 'x' ? cx : cz, c = (axis === 'x' ? cz : cx) + 0.5, r = out.find((q) => q.axis === axis && q.hole === hole && q.c === c && (q.a1 === a || q.a0 === a + 1));
    if (r) { r.a0 = Math.min(r.a0, a); r.a1 = Math.max(r.a1, a + 1); } else out.push({ axis, a0: a, a1: a + 1, c, hole });
  }
  return out;
}
// how far a point is from the nearest one's curtain, on the floor
export function nearLow(f, x, z, hole = null) { // (hole: only the low ways through)
  let d = 99;
  for (const r of f.lows || []) { if (hole !== null && r.hole !== hole) continue; const a = r.axis === 'x' ? x : z, c = r.axis === 'x' ? z : x; d = Math.min(d, Math.hypot(Math.max(r.a0 - a, 0, a - r.a1), c - r.c)); }
  return d;
}
// you're under one, or about to walk into one: get down (the faster you come, the sooner)
export function ducks(f, p, b = null) {
  for (const r of f.lows) {
    const a = r.axis === 'x' ? p.x : p.z, d = (r.axis === 'x' ? p.z : p.x) - r.c;
    if (a < r.a0 || a > r.a1) continue;
    const v = b ? (r.axis === 'x' ? b.vel.y : b.vel.x) * -Math.sign(d) : 0;
    if (Math.abs(d) < 0.42 + ((b && b.reach) || 0) + (v > 0.3 ? 0.12 + v * 0.17 : 0)) return true;
  }
  return false;
}

// side: which face its coil box hangs on (+1 or -1, across the line)
export function fireShutters(floor, B, g, { side = () => 1 } = {}) {
  const H = g.ceil; floor.lows = runsOf(g);
  floor.lows.forEach((r) => {
    if (r.hole) return;
    const len = r.a1 - r.a0, mid = (r.a0 + r.a1) / 2, s = side(r), X = r.axis === 'x';
    // local x runs along it, local z across it
    B.push(X ? mid : r.c, 0, X ? r.c : mid, X ? 0 : -Math.PI / 2);
    B.wbox('wall_conc', 0, HEAD, 0, len, H - HEAD, 0.2);
    // the coil box, bolted to the lintel, and its bracket plates
    B.box('painted_metal', 0, HEAD + 0.02, s * 0.27, len - 0.16, 0.34, 0.34);
    for (const e of [-1, 1]) B.box('steel_dark', e * (len / 2 - 0.06), HEAD - 0.02, s * 0.27, 0.05, 0.42, 0.4);
    // the guides it ran down in, floor to lintel
    for (const e of [-1, 1]) { B.box('steel_dark', e * (len / 2 - 0.045), 0, 0, 0.09, HEAD, 0.14); B.box('yellow_metal', e * (len / 2 - 0.045), 0, 0, 0.1, 0.9, 0.15); }
    // the curtain: interlocking slats, and a heavy bottom bar, striped
    const w = len - 0.1;
    B.box('painted_metal', 0, SHUT + 0.09, 0, w, HEAD - SHUT - 0.09, 0.024);
    for (let y = SHUT + 0.17; y < HEAD - 0.03; y += 0.105) B.box('steel_dark', 0, y, 0, w, 0.014, 0.036);
    B.box('steel_dark', 0, SHUT, 0, w, 0.1, 0.07);
    const k = Math.round(w / 0.3); for (let i = 0; i < k; i += 2) B.box('yellow_metal', -w / 2 + (i + 0.5) * w / k, SHUT + 0.015, 0, w / k, 0.07, 0.078);
    B.box('door_fire', 0, 1.75, 0, 1.56, 0.22, 0.05); // the plate its warning is on
    for (const q of [-1, 1]) sign(B, 'FIRE SHUTTER · KEEP CLEAR', 0, 1.86, q * 0.03, q > 0 ? 0 : Math.PI, 1.5, 0.16, { bg: '#8a1f17', fg: '#e8e2d2', font: 'bold 40px Arial' });
    // keep-clear lines on the floor either side
    for (const q of [-1, 1]) B.box('paint_yellow', 0, 0.001, q * 0.45, len - 0.1, 0.003, 0.08);
    B.pop();
    // someone still standing can't walk through it: they come up against the bar until they're down
    g.dyn.push({ low: r, collide(x, z, rr) {
      const b = G.collAgent; if (!b || !(b.crouchT < 0.62)) return null;
      const q = X ? pushBox(x, z, rr, r.a0, r.c - 0.035, r.a1, r.c + 0.035) : pushBox(x, z, rr, r.c - 0.035, r.a0, r.c + 0.035, r.a1);
      const dx = q[0] - x, dz = q[1] - z; return dx || dz ? [dx, dz, Math.hypot(dx, dz)] : null;
    } });
  });
}

// The low ways through: what each looks like is drawn by whoever's room it is (draw(run, B), pushed to its middle, x along
// it). You have to be down to go through; the thing never fits, whatever it does (nor its arms: the grid stops those)
export function lowWays(floor, B, g, draw) {
  if (!floor.lows) floor.lows = runsOf(g);
  floor.holes = new Set((g.lowCells || []).filter((q) => q.hole).map((q) => g.ci(q.cx, q.cz)));
  for (const r of floor.lows) {
    if (!r.hole) continue;
    const X = r.axis === 'x', mid = (r.a0 + r.a1) / 2;
    B.push(X ? mid : r.c, 0, X ? r.c : mid, X ? 0 : -Math.PI / 2); draw(r, B, r.a1 - r.a0); B.pop();
    g.dyn.push({ low: r, collide(x, z, rr) {
      const b = G.collAgent; if (G.probing || b && b.crouchT >= 0.62) return null;
      const q = X ? pushBox(x, z, rr, r.a0, r.c - 0.05, r.a1, r.c + 0.05) : pushBox(x, z, rr, r.c - 0.05, r.a0, r.c + 0.05, r.a1);
      const dx = q[0] - x, dz = q[1] - z; return dx || dz ? [dx, dz, Math.hypot(dx, dz)] : null;
    } });
  }
}
