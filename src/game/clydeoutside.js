// Clyde outdoors. Indoors each floor has a walk map; outside there wasn't one, so out there he walked straight at
// your footsteps, and once your steps went in through the side door he pressed at the tower wall towards you (in a
// playtest: stuck in the narrow walk by the garage ramp, walking into the windows). Here he finds his own way: a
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

// A* on a grid over the box round the two ends (with room to go round things); returns points, or null
export function outPath(pa, tx, tz) {
  const zone = pa.zone, r = pa.r + 0.03, ax = pa.pos.x, az = pa.pos.z;
  const M = 14, x0 = Math.min(ax, tx) - M, x1 = Math.max(ax, tx) + M, z0 = Math.min(az, tz) - M, z1 = Math.max(az, tz) + M;
  const ox = Math.floor(x0 / S) * S, oz = 8.5 + Math.floor((z0 - 8.5) / S) * S;
  const W = Math.ceil((x1 - ox) / S) + 1, H = Math.ceil((z1 - oz) / S) + 1;
  if (W * H > 160000) return null;
  const cell = new Int8Array(W * H); // 0 unknown, 1 open, 2 shut
  const isOpen = (i, j) => { const k = j * W + i; if (!cell[k]) cell[k] = openAt(zone, ox + i * S, oz + j * S, r) ? 1 : 2; return cell[k] === 1; };
  const near = (x, z) => {
    const ci = Math.round((x - ox) / S), cj = Math.round((z - oz) / S);
    let best = null, bd = 1e9;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= W || j >= H || !isOpen(i, j)) continue;
      const d = Math.hypot(ox + i * S - x, oz + j * S - z); if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  };
  const s = near(ax, az), g = near(tx, tz); if (!s || !g) return null;
  const gk = g[1] * W + g[0];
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
    const i = k % W, j = (k / W) | 0;
    for (const [di, dj, c] of D) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni; if (done[nk] || !isOpen(ni, nj)) continue;
      if (di && dj && (!isOpen(i + di, j) || !isOpen(i, j + dj))) continue; // no cutting a corner
      const ng = gs[k] + c; if (ng >= gs[nk]) continue;
      gs[nk] = ng; from[nk] = k; push(ng + Math.hypot(g[0] - ni, g[1] - nj), nk);
    }
  }
  if (!done[gk]) return null;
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
  if (!sd || sd.shut || !sd.door || sd.door.openAmt < 0.6) return null;
  return { x: 46.9, z: 8.5, out: { x: 48.9, z: 8.5 } };
}

// walk a route outside to a point: straight when nothing's between, otherwise round on the grid. Returns an intent
export function outRoute(pa, tx, tz, dt, { run = false, crouch = false, stop = 0.4 } = {}) {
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
    if (outLine(pa, pa.pos.x, pa.pos.z, tx, tz)) pa.outR = { tx, tz, pts: [[tx, tz]], i: 0 };
    else { const pts = outPath(pa, tx, tz); pa.outR = pts ? { tx, tz, pts, i: 0 } : { tx, tz, pts: [[tx, tz]], i: 0, none: true }; }
  }
  const r = pa.outR;
  while (r.i < r.pts.length - 1 && Math.hypot(r.pts[r.i][0] - pa.pos.x, r.pts[r.i][1] - pa.pos.z) < 0.45) r.i++;
  const [px, pz] = r.pts[r.i];
  const out = pa.steer(px, pz, dt, { run, crouch });
  // not getting anywhere: open a door if there is one, and look again for a way
  if (Math.abs(out.mz) > 0.1 && pa.speed < 0.3) { pa.outStuck = (pa.outStuck || 0) + dt; if (pa.outStuck > 0.25) pa.openDoorAhead(); if (pa.outStuck > 2) { pa.outR = null; pa.outStuck = 0; } }
  else pa.outStuck = 0;
  return out;
}

// following you while it's outside: along your footsteps, but only ever to one it can actually get to, round
// things on the grid when it has to, and in by the door when your steps went inside
export function followOutside(pa, dt, crouch, gap) {
  const cr = pa.crumbs, p = G.player;
  let c = cr[pa.ci]; if (!c) return null;
  const runIt = (b) => pa.tense < 0.4 && (b > gap + 2.5 || p.speed > 2.6);
  const behind = pa.cum - c.cum;
  // your steps went in (or into the stairs): the way in first
  if (c.kind !== 'outside') {
    const w = wayIn(pa);
    if (!w) return null; // shut: the building looks after that (it lets it in after you)
    // already through: the floor takes over next frame
    return outRoute(pa, w.x, w.z, dt, { run: runIt(behind), crouch, stop: 0.2 }) || { mx: 0, mz: 0, crouch, run: false };
  }
  // the furthest of your next steps outside it can walk straight to
  let t = c, tk = pa.ci;
  for (let k = pa.ci + 1; k < Math.min(cr.length - 1, pa.ci + 14); k++) {
    const n = cr[k]; if (n.jump || n.kind !== 'outside' || Math.abs(n.y - pa.pos.y) > 0.6) break;
    if (pa.cum - n.cum < gap) break;
    if (!outLine(pa, pa.pos.x, pa.pos.z, n.x, n.z)) break;
    t = n; tk = k;
  }
  if (Math.hypot(t.x - pa.pos.x, t.z - pa.pos.z) < 0.5) { pa.ci = tk + 1; return null; }
  const o = outRoute(pa, t.x, t.z, dt, { run: runIt(behind), crouch, stop: 0.3 });
  if (!o) { pa.ci = tk + 1; return null; }
  return o;
}

// an order out here (Search over there): it walks over, looks round, says so, and comes back to you
export function startOutsideLook(pa, aim) {
  const p = G.player;
  let x, z;
  if (aim) { const ap = pa.aimPoint({ ...aim, level: -99 }); x = ap.x; z = ap.z; }
  else { x = p.pos.x + p.fwd.x * 6; z = p.pos.z + p.fwd.z * 6; }
  // a spot it can stand on, pulled back towards you off whatever the aim hit
  const dx = x - p.pos.x, dz = z - p.pos.z, L = Math.hypot(dx, dz) || 1;
  let spot = null;
  for (let k = Math.min(L, 30); k > 1.5; k -= 0.5) {
    const sx = p.pos.x + dx / L * k, sz = p.pos.z + dz / L * k;
    if (openAt(pa.zone, sx, sz, pa.r + 0.1)) { spot = { x: sx, z: sz }; break; }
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
    pa.setMode('follow'); pa.ci = pa.crumbs.length; pa.offTrail = true; pa.outBack = true;
  }
  return { mx: 0, mz: 0, crouch: false, run: false };
}
// back to you after a look out here, or whenever it's off your line outside with you outside too
export function backToYou(pa, dt, crouch) {
  const p = G.player, d = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z);
  if (d < 2.4) { pa.outBack = false; return null; }
  return outRoute(pa, p.pos.x, p.pos.z, dt, { run: d > 6 && pa.tense < 0.4, crouch, stop: 2.2 });
}

// the whole of following while it's outside (null: it stands where it is this frame)
export function outsideFollow(pa, dt, crouch, gap) {
  const cr = pa.crumbs, p = G.player, pz = p.zone;
  while (pa.ci < cr.length - 1 && cr[pa.ci].jump) pa.ci++;
  const c = cr[pa.ci], behind = c ? pa.cum - c.cum : 0;
  if (pz && pz.kind !== 'outside') {
    // you're in. It doesn't walk the rest of your trail out here (a run round the plaza first, say) once you're
    // inside: only the last few steps of it, else straight round to the way in. And if it isn't getting any nearer
    // the door for a while, whatever the reason, it drops the trail and goes straight there
    const w = wayIn(pa);
    if (w) {
      const dd = Math.hypot(w.x - pa.pos.x, w.z - pa.pos.z);
      if (pa.inBest === undefined || dd < pa.inBest - 0.5) { pa.inBest = dd; pa.inBestT = G.t; }
      else if (G.t - pa.inBestT > 6) { pa.inDirect = G.t + 20; pa.inBest = dd; pa.inBestT = G.t; pa.outR = null; }
    }
    if (c && c.kind === 'outside' && behind >= gap && behind < 12 && !(pa.inDirect > G.t)) return followOutside(pa, dt, crouch, gap);
    if (!w) return null;
    return outRoute(pa, w.x, w.z, dt, { run: pa.tense < 0.4, crouch, stop: 0.2 });
  }
  pa.inBest = undefined;
  // both out here
  // it's meant to be coming to you, not walking every step you took: once your trail is a good deal longer than the
  // way to you (you went round in loops, or it picked your trail up at an old step), or it's away from you and getting
  // nowhere, it leaves the trail and comes straight to you, round whatever is between
  const dP = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z);
  if (dP < 4 || !pa.outAt || Math.hypot(pa.pos.x - pa.outAt.x, pa.pos.z - pa.outAt.z) > 1.8) pa.outAt = { x: pa.pos.x, z: pa.pos.z, t: G.t };
  const nowhere = G.t - pa.outAt.t > 3;
  if (!pa.outBack && !(pa.noCut > G.t) && (nowhere || c && behind > dP + 4)) { pa.outBack = true; pa.outR = null; pa.outAt.t = G.t; }
  // (no way there that it can find: your steps are the better bet)
  if (pa.outBack && c && !pa.offTrail && pa.outR && pa.outR.none) { pa.outBack = false; pa.outR = null; pa.noCut = G.t + 5; }
  if (pa.outBack || pa.offTrail || !c) { const b = backToYou(pa, dt, crouch); if (b) return b; pa.outBack = false; pa.rejoin(); return null; }
  if (behind < gap) return null;
  return followOutside(pa, dt, crouch, gap);
}
