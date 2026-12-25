// Clyde outdoors. Indoors each floor has a walk map; outside there wasn't one, so out there he used to walk in your
// footsteps, or press at the tower wall towards you. Here he finds his own way: a
// walk map of the grounds made on demand from the same collision you walk with, a route on it to where he's going,
// and the side door when where he's going is inside. Orders given out here are carried out out here.
import { G } from './state.js';

const S = 0.35; // grid step; laid so the side door's middle (z 8.5) is a row, so the 1 m doorway is never missed

// a cell is open if Clyde stands there without the walls pushing him off it
function openAt(zone, x, z, r) {
  G.probing = true; const c = zone.collide(x, z, r, 0); G.probing = false;
  return Math.abs(c[0] - x) + Math.abs(c[1] - z) < 1e-3;
}

// can he walk straight from a to b outside (nothing pushes him off the line)?
export function outLine(pa, ax, az, bx, bz) {
  const zone = pa.zone, L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.25), r = pa.r + 0.03;
  for (let i = 1; i <= n; i++) { const t = i / n; if (!openAt(zone, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}

// has it seen the ground between
const seenLine = (pa, x, z) => { const L = Math.hypot(x - pa.pos.x, z - pa.pos.z), n = Math.ceil(L); for (let i = 1; i <= n; i++) if (!pa.map.knowsOut(pa.pos.x + (x - pa.pos.x) * i / n, pa.pos.z + (z - pa.pos.z) * i / n)) return false; return true; };
// A* on a grid over the box round the two ends (with room to go round things); returns points, or null
export function outPath(pa, tx, tz) {
  const zone = pa.zone, r = pa.r + 0.03, ax = pa.pos.x, az = pa.pos.z;
  const M = 14, x0 = Math.min(ax, tx) - M, x1 = Math.max(ax, tx) + M, z0 = Math.min(az, tz) - M, z1 = Math.max(az, tz) + M;
  const ox = Math.floor(x0 / S) * S, oz = 8.5 + Math.floor((z0 - 8.5) / S) * S;
  const W = Math.ceil((x1 - ox) / S) + 1, H = Math.ceil((z1 - oz) / S) + 1;
  if (W * H > 160000) return null;
  const cell = new Int8Array(W * H); // 0 unknown, 1 open, 2 shut
  const isOpen = (i, j) => { const k = j * W + i; if (!cell[k]) cell[k] = pa.map.knowsOut(ox + i * S, oz + j * S) && openAt(zone, ox + i * S, oz + j * S, r) ? 1 : 2; return cell[k] === 1; };
  const near = (x, z) => {
    const ci = Math.round((x - ox) / S), cj = Math.round((z - oz) / S);
    let best = null, bd = 1e9;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= W || j >= H || !isOpen(i, j)) continue;
      const d = Math.hypot(ox + i * S - x, oz + j * S - z); if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  };
  // (somewhere it hasn't seen, or can't get to: as near as it can get by ground it knows)
  const s = near(ax, az), g = near(tx, tz) || [Math.round((tx - ox) / S), Math.round((tz - oz) / S)]; if (!s) return null;
  let gk = g[1] * W + g[0], bk = -1, bh = 1e9;
  const gs = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
  const heap = []; // [f, k]
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, rr = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const sk = s[1] * W + s[0]; gs[sk] = 0; push(0, sk);
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let n = 0;
  while (heap.length && n++ < 60000) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1;
    if (k === gk) break;
    const i = k % W, j = (k / W) | 0, hh = Math.hypot(g[0] - i, g[1] - j); if (hh < bh - 0.01) { bh = hh; bk = k; }
    for (const [di, dj, c] of D) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni; if (done[nk] || !isOpen(ni, nj)) continue;
      if (di && dj && (!isOpen(i + di, j) || !isOpen(i, j + dj))) continue; // no cutting a corner
      const ng = gs[k] + c; if (ng >= gs[nk]) continue;
      gs[nk] = ng; from[nk] = k; push(ng + Math.hypot(g[0] - ni, g[1] - nj), nk);
    }
  }
  if (!done[gk]) { if (bk < 0) return null; gk = bk; }
  const pts = []; for (let k = gk; k >= 0; k = from[k]) pts.push([ox + (k % W) * S, oz + ((k / W) | 0) * S]);
  pts.reverse();
  // pulled tight: from each point, on to the furthest one it can walk straight to
  const out = []; let a = [ax, az];
  for (let i = 0; i < pts.length;) {
    let j = pts.length - 1; while (j > i && !outLine(pa, a[0], a[1], pts[j][0], pts[j][1])) j--;
    out.push(pts[j]); a = pts[j]; i = j + 1;
  }
  return out;
}

// where to head to get in: the doorway of an open way into the building, just inside it (the side door, propped)
export function wayIn(pa) {
  const ext = G.world.ext, sd = ext && ext.sideDoor;
  if (!pa.map.knowsSideDoor()) return null; // (it hasn't seen one)
  if (!sd || sd.shut || !sd.door || sd.door.openAmt < 0.6) return null;
  return { x: 46.9, z: 8.5, out: { x: 48.9, z: 8.5 } };
}

// walk a route outside to a point: straight when nothing's between, otherwise round on the grid. Returns an intent
export function outRoute(pa, tx, tz, dt, { run = false, crouch = false, stop = 0.4, slow = false } = {}) {
  const d = Math.hypot(tx - pa.pos.x, tz - pa.pos.z);
  if (d < stop) { pa.outR = null; return null; }
  pa.outRT = (pa.outRT || 0) - dt;
  const R = pa.outR;
  // (you moving is a point that moves: the way round is only looked for again once it has moved a step or two, or
  // when it's on the last leg, not every frame)
  const moved = R ? Math.hypot(R.tx - tx, R.tz - tz) : 0;
  const stale = !R || moved > 1 || moved > 0 && R.i >= R.pts.length - 1 && !(R.none && pa.outRT > 0) || pa.outRT <= 0 && (pa.outStuck || 0) > 0.8;
  if (stale) {
    pa.outRT = 1.2;
    if (seenLine(pa, tx, tz) && outLine(pa, pa.pos.x, pa.pos.z, tx, tz)) pa.outR = { tx, tz, pts: [[tx, tz]], i: 0 };
    else { const pts = outPath(pa, tx, tz); pa.outR = pts ? { tx, tz, pts, i: 0, none: Math.hypot(pts[pts.length - 1][0] - tx, pts[pts.length - 1][1] - tz) > 1 } : { tx, tz, pts: [[tx, tz]], i: 0, none: true }; }
  }
  const r = pa.outR;
  if (r.none && r.i >= r.pts.length - 1 && Math.hypot(r.pts[r.i][0] - pa.pos.x, r.pts[r.i][1] - pa.pos.z) < 0.5) { if (pa.outRT <= 0) pa.outR = null; return { mx: 0, mz: 0, crouch, run: false }; }
  while (r.i < r.pts.length - 1 && Math.hypot(r.pts[r.i][0] - pa.pos.x, r.pts[r.i][1] - pa.pos.z) < 0.45) r.i++;
  const [px, pz] = r.pts[r.i];
  const out = pa.steer(px, pz, dt, { run, crouch, slow });
  // not getting anywhere: open a door if there is one, and look again for a way
  if (Math.abs(out.mz) > 0.1 && pa.speed < 0.3) { pa.outStuck = (pa.outStuck || 0) + dt; if (pa.outStuck > 0.25) pa.openDoorAhead(); if (pa.outStuck > 2) { pa.outR = null; pa.outStuck = 0; } }
  else pa.outStuck = 0;
  return out;
}

// an order out here (Search over there): it walks over, looks round, says so, and comes back to you
export function startOutsideLook(pa, aim) {
  const p = G.player;
  let x, z;
  if (aim) { const ap = pa.aimPoint({ ...aim, level: -99 }); x = ap.x; z = ap.z; }
  else { x = p.pos.x + p.fwd.x * 6; z = p.pos.z + p.fwd.z * 6; }
  // (nothing between you and it: aimed over the fence, it's the near side of the fence)
  // a spot it can stand on, pulled back towards you off whatever the aim hit
  const dx = x - p.pos.x, dz = z - p.pos.z, L = Math.hypot(dx, dz) || 1;
  let spot = null;
  for (let k = Math.min(L, 30); k > 1.5; k -= 0.5) {
    const sx = p.pos.x + dx / L * k, sz = p.pos.z + dz / L * k;
    if (openAt(pa.zone, sx, sz, pa.r + 0.1) && outLine(pa, p.pos.x, p.pos.z, sx, sz)) { spot = { x: sx, z: sz }; break; }
  }
  if (!spot) { pa.say('checkNo', { now: true }); return; }
  pa.setMode('outlook'); pa.goal = spot; pa.at = false; pa.lookT = 0; pa.outR = null;
  pa.say('check', { now: true });
}
export function doOutsideLook(pa, dt) {
  const p = G.player;
  if (!pa.zone || pa.zone.kind !== 'outside') { pa.setMode('follow'); return { mx: 0, mz: 0, crouch: false, run: false }; }
  if (!pa.at) {
    const o = outRoute(pa, pa.goal.x, pa.goal.z, dt, { run: Math.hypot(pa.goal.x - pa.pos.x, pa.goal.z - pa.pos.z) > 4 && pa.tense < 0.4, stop: 0.5 });
    if (o && !(pa.outR && pa.outR.none && (pa.outStuck || 0) > 1.5)) return o;
    pa.at = true; pa.lookT = 0;
  }
  pa.lookT += dt; pa.lookSweep = Math.sin(pa.lookT * 1.3) * 0.85;
  if (pa.lookT > 3.2) {
    pa.lookSweep = 0;
    pa.say(Math.hypot(pa.pos.x - pa.goal.x, pa.pos.z - pa.goal.z) < 1.5 ? 'clearOut' : 'noWay', { now: true });
    pa.setMode('follow'); pa.outStand = null;
  }
  return { mx: 0, mz: 0, crouch: false, run: false };
}
// Both of you out here: a spot of its own near you, beside you or a little behind, that it keeps while it's any good. You
// can turn about, double back or go round a lamp post and it doesn't copy it; it comes along once you've gone somewhere.
// You stay put a while: it drifts off a few steps now and then and has a look round
export function nearYouOutside(pa, dt, crouch) {
  const p = pa.you(), zone = pa.zone, pv = Math.hypot(p.vel.x, p.vel.y), moving = pv > 0.6, close = pa.closeUntil > G.t;
  const dP = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z);
  pa.lingerT = moving ? 0 : (pa.lingerT || 0) + dt;
  // you're walking over to it: it waits for you
  if (moving && dP < 7 && ((pa.pos.x - p.pos.x) * p.vel.x + (pa.pos.z - p.pos.z) * p.vel.y) / (dP * pv || 1) > 0.6) { pa.outStand = { x: pa.pos.x, z: pa.pos.z }; pa.outR = null; return null; }
  const stroll = !close && pa.tense < 0.3 && pa.lingerT > (pa.strollAt || 8);
  const st = pa.outStand, dS = st ? Math.hypot(st.x - p.pos.x, st.z - p.pos.z) : 1e9, pref = close ? 1.7 : 2.6;
  pa.outStandT = (pa.outStandT || 0) - dt;
  const bad = dS > (st && st.far || (close ? 2.8 : moving ? 3.4 : 4.2)) || dS < 0.9;
  if (stroll || (bad && (pa.outStandT <= 0 || !st))) {
    pa.outStandT = 0.7;
    if (stroll) { pa.lingerT = 0.01; pa.strollAt = 7 + Math.random() * 9; }
    const fx = moving ? p.vel.x / pv : 0, fz = moving ? p.vel.y / pv : 0;
    const ax = p.pos.x + (moving ? p.vel.x * 1.1 : 0), az = p.pos.z + (moving ? p.vel.y * 1.1 : 0), C = [];
    // (which side of you it likes changes now and then, not every step)
    if (!pa.sideT || G.t > pa.sideT) { pa.sideT = G.t + 12 + Math.random() * 25; pa.sideL = Math.random() < 0.5 ? -1 : 1; }
    for (const r of stroll ? [3, 4, 5] : [1.7, 2.4, 3.1]) for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6 + r, x = ax + Math.cos(a) * r, z = az + Math.sin(a) * r;
      const rx = x - ax, rz = z - az, al = rx * fx + rz * fz, side = rx * fz - rz * fx, dm = Math.hypot(x - pa.pos.x, z - pa.pos.z);
      let s = stroll ? Math.random() * 2 : -0.55 * (r - pref) * (r - pref);
      if (moving) { if (al > 0.3 && Math.abs(side) < 1.3) s -= 1.6; if (al < -0.3 && Math.abs(side) < 0.9) s -= 0.7; s -= 0.35 * Math.max(0, al - 0.5) + 0.25 * Math.max(0, -al - 1.5); if (side * pa.sideL > 0) s += 0.35; }
      s -= 0.18 * dm;
      C.push({ x, z, s });
    }
    C.sort((a, b) => b.s - a.s);
    let pick = null;
    for (const c of C) if (openAt(zone, c.x, c.z, pa.r + 0.25) && outLine(pa, p.pos.x, p.pos.z, c.x, c.z)) { pick = c; break; }
    // (you're somewhere tight: straight to you, and in behind)
    pa.outStand = pick ? { x: pick.x, z: pick.z, far: stroll ? 6 : 0 } : { x: p.pos.x, z: p.pos.z, on: true };
  }
  const q = pa.outStand; if (!q) return null;
  if (q.on && dP < 2) return null;
  const d = Math.hypot(q.x - pa.pos.x, q.z - pa.pos.z);
  if (d < 0.45) { pa.outR = null; return null; }
  const run = pa.tense < 0.4 && (dP > (close ? 3 : 3.8) || (p.speed > 2.6 && d > 2.5));
  return outRoute(pa, q.x, q.z, dt, { run, crouch, stop: 0.45, slow: d < 1.4 && !moving });
}
