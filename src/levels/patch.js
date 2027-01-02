// A doorway they boarded over: plasterboard, taped and painted, the frame gone from behind it. Knock on it; or with the
// crowbar, stand at it and go through it by hand (game/handson.js):
//   hit    hold to swing the bar back, let go to swing it in. The further back, the harder it lands, and the further it's
//          heard: four good ones do it, or a lot of small ones
//   pull   the claw's behind the edge: hold to lean on it till that side tears off, three times
// What's broken stays broken if you stop. (levels/f11.js has the rooms)
import { outlineOn } from '../game/outline.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { M } from '../render/materials.js';
import { Builder } from '../world/builder.js';
import { buildHand, GRIP } from '../game/hands.js';
import { handsOn, ease, halfW } from '../game/handson.js';
import { wait } from '../game/things.js';
import { jotter } from '../game/jotter.js';
import { ready } from '../game/ready.js';
import { mulberry32, clamp, damp, lerp } from '../util.js';

const T = 0.016, FRONT = -0.092; // the board's thickness, and where it hangs: flush with the corridor's wall
const HITS = [0.16, 0.36, 0.56, 0.78, 1]; // how much of a beating each piece in the middle takes before it goes
const PULLS = 3;

// the hole: a squarish tear, so it stays wide all the way up to head height: you can actually walk through it
function tear(r, dh) {
  const pts = [], N = 30;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, jx = 0.43 + (r() - 0.5) * 0.06, jy = 0.94 + (r() - 0.5) * 0.1, ca = Math.cos(a), sa = Math.sin(a);
    const hx = Math.sign(ca) * Math.abs(ca) ** 0.55 * jx, hy = 1.02 + Math.sign(sa) * Math.abs(sa) ** 0.55 * jy;
    pts.push([clamp(hx, -0.46, 0.46), clamp(hy, 0.07 + r() * 0.04, dh - 0.08)]);
  }
  return pts;
}
const flatUV = (geo) => { const u = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.5, p.getY(i) / 2.8); };
// what's left of the board: a sheet with that hole torn through it, and bare gypsum showing at the edge
function sheet(B, X, z, dh, hole, dir) {
  const shape = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.5, dh], [-0.5, dh]].map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 1 }); geo.translate(0, 0, -T / 2); flatUV(geo); B.geo('wall_reno', geo, X, 0, z, 0);
  const edge = new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false, curveSegments: 1 }); edge.translate(0, 0, dir > 0 ? 0.008 : -0.012); B.geo('gypsum', edge, X, 0, z, 0);
}
// bits on the floor: most of them on the side the blows were going. part: which third of them (all, without it)
function rubble(B, X, zc, dir, r, part) {
  for (let i = 0; i < 40; i++) {
    const far = r() < 0.78 ? dir : -dir, d = 0.15 + r() * (far === dir ? 1.6 : 0.5), q = r(), s = 0.025 + q * q * (part === undefined ? 0.2 : 0.09), th = s > 0.12 ? 0.013 : 0.012 + r() * 0.02, mat = r() < 0.35 ? 'wall_reno_fin' : 'gypsum';
    const a = [X + (r() - 0.5) * 1.3, 0.002, zc + far * d, s, th, s * (0.4 + r() * 0.8), r() * 6, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
    if (i < 36 && (part === undefined || i % 3 === part)) B.box(mat, ...a);
    if (i >= 36 && (part === undefined || (i % 3) === part)) B.box('gypsum_dust', a[0], 0.001, zc + dir * (0.3 + q), 0.5 + a[3], 0.001, 0.4 + a[5], a[6]);
  }
}
const into = (floor, B) => { const grp = new THREE.Group(); B.finish(grp); floor.group.add(grp); return grp; };

// the one that was broken out of, from the inside
export function brokenOut(floor, wc, X, zc) {
  const B = new Builder(), r = mulberry32(wc.n * 31 + 7), dh = floor.grid.doorH;
  sheet(B, X, zc - 0.04, dh, tear(r, dh), -1); rubble(B, X, zc, -1, r);
  // scratches on the room side of the board, low and high
  const sc = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const sx = (r() < 0.5 ? -1 : 1) * (0.53 + r() * 0.41), sy = 0.3 + r() * 1.9;
    B.box(sc, X + sx, sy, zc + 0.1015, 0.006, 0.12 + r() * 0.3, 0.003, 0, 0, (r() - 0.5) * 0.5);
  }
  into(floor, B);
}

// a polygon cut down to the side of a line nearer to p than to q (for breaking the board into pieces)
function nearer(poly, p, q) {
  const nx = q[0] - p[0], ny = q[1] - p[1], c = nx * (p[0] + q[0]) / 2 + ny * (p[1] + q[1]) / 2, out = [], d = (v) => nx * v[0] + ny * v[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
    if (da <= 0) out.push(a);
    if ((da < 0) !== (db < 0) && da !== db) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return out;
}

// ---------------- the ones that are still shut ----------------
// wc: { n } and gets isOpen, open() (the way through, from the caller), hurt() and mend(v) for the saved run.
// X, zc: the middle of the doorway. You stand north of it, in the corridor
export function boarded(floor, wc, X, zc, { opened, knock }) {
  const g = floor.grid, y = floor.y, dh = g.doorH, FZ = zc + FRONT - T / 2; // the face of the board
  const r = mulberry32(wc.n * 31 + 7), hole = tear(r, dh), wp = { x: X, y: y + 1.15, z: zc - 0.2 };
  // whole: one sheet each side, taped and painted
  const whole = new THREE.Group(), tapeM = new THREE.MeshStandardMaterial({ color: 0xd6d2c6, roughness: 1 }), tape = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, dh, 0.2), M('wall_reno')); board.position.set(X, dh / 2, zc); board.receiveShadow = board.castShadow = true; whole.add(board);
  { const u = board.geometry.attributes.uv, p = board.geometry.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.5, (p.getY(i) + dh / 2) / 2.8); }
  // tape and mud along the seams, a touch lighter than the paint
  // (a few mm inside the board's edges, so the tape never shares the board's end or top faces)
  for (const s of [-1, 1]) {
    const to = s < 0 ? tape : whole, add = (w, h, d, x, yy, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tapeM); m.position.set(X + x, yy, zc + z); m.receiveShadow = true; to.add(m); };
    for (const e of [-1, 1]) add(0.03, dh - 0.008, 0.004, e * 0.4815, dh / 2 - 0.004, s * 0.101);
    add(0.99, 0.056, 0.0044, 0, dh - 0.034, s * 0.1012);
  }
  floor.group.add(whole, tape);

  // ---- the same board in pieces, made the first time it's hit ----
  let pcs = null, rest = null, bits = null, crumbs = [], holds = [];
  function smash() {
    if (pcs) return;
    whole.visible = false;
    const B = new Builder(); sheet(B, X, zc + FRONT, dh, hole, 1); rest = into(floor, B);
    // a spread of points, and the piece of board nearest to each
    const seeds = [], q = mulberry32(wc.n * 77 + 5);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) seeds.push([(i - 1) * 0.28 + (q() - 0.5) * 0.17, 0.26 + j * 0.375 + (q() - 0.5) * 0.2]);
    pcs = seeds.map((p) => {
      let poly = hole; for (const o of seeds) if (o !== p && poly.length) poly = nearer(poly, p, o);
      if (poly.length < 3) return null;
      let cx = 0, cy = 0; for (const v of poly) { cx += v[0] / poly.length; cy += v[1] / poly.length; }
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([a, b]) => new THREE.Vector2(a, b))), { depth: T, bevelEnabled: false, curveSegments: 1 }); geo.translate(0, 0, -T / 2); flatUV(geo); geo.translate(-cx, -cy, 0); geo.scale(1.005, 1.005, 1); // (a hair over its size: no light through the joins till it's hit)
      const m = new THREE.Mesh(geo, [M('wall_reno'), M('gypsum')]); m.castShadow = m.receiveShadow = true; m.rotation.order = 'YXZ'; floor.group.add(m);
      return { m, cx, cy, poly, tilt: [(q() - 0.5) * 0.5, (q() - 0.5) * 0.5], spin: [(q() - 0.5) * 2, q() * 6], land: [(q() - 0.5) * 0.5, q()], push: 0, gone: -1 };
    }).filter(Boolean);
    // the middle goes first, from the hits; the rest comes away in three pulls: this side, that side, and the top
    const mid = pcs.slice().sort((a, b) => Math.hypot(a.cx, (a.cy - 1.18) * 0.8) - Math.hypot(b.cx, (b.cy - 1.18) * 0.8));
    mid.forEach((c, i) => { c.at = i < HITS.length ? HITS[i] : 0; c.pull = i < HITS.length ? -1 : c.cy > 1.52 ? 2 : c.cx < 0 ? 0 : 1; });
    // where the bar gets behind each of those three: over the edge of it nearest the hole
    holds = [0, 1, 2].map((n) => {
      let best = null, bd = 9; for (const c of pcs) if (c.pull === n) c.poly.forEach((a, i) => { const b = c.poly[(i + 1) % c.poly.length], dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(-((a[0]) * dx + (a[1] - 1.12) * dy) / (dx * dx + dy * dy || 1), 0.15, 0.85), x = a[0] + dx * k, yy = a[1] + dy * k, d = Math.hypot(x, yy - 1.12); if (d < bd) { bd = d; const e = Math.hypot(c.cx - x, c.cy - yy) || 1; best = [-(x - (c.cx - x) / e * 0.022), yy - (c.cy - yy) / e * 0.022 - 1.52]; } });
      return best || EDGES[n];
    });
    // splinters off each blow: one mesh, thrown and gone to the floor
    bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M('gypsum'), 36); bits.frustumCulled = false; bits.castShadow = false; bits.v = []; bits.count = 0; floor.group.add(bits);
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function spray(x, yy, n, dir) { for (let i = 0; i < n; i++) bits.v.push({ p: [x + (Math.random() - 0.5) * 0.14, yy + (Math.random() - 0.5) * 0.14, FZ + dir * 0.03], v: [(Math.random() - 0.5) * 1.6, Math.random() * 1.4, dir * (0.4 + Math.random() * 1.3)], s: 0.005 + Math.random() ** 3 * 0.028, r: Math.random() * 6, w: (Math.random() - 0.5) * 20, t: 0 }); while (bits.v.length > 36) bits.v.shift(); }
  function flyBits(dt) {
    if (!bits || !bits.v.length) return;
    bits.v = bits.v.filter((b) => b.t < 6); // (small enough by then that nobody misses it)
    bits.v.forEach((b, i) => { b.t += dt; if (b.p[1] > 0.01) { b.v[1] -= 9.8 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; b.r += b.w * dt; if (b.p[1] < 0.008) b.p[1] = 0.008; } const s = b.s * clamp((6 - b.t) * 2, 0, 1); bits.setMatrixAt(i, _m.compose(_p.set(...b.p), _q.setFromEuler(_e.set(b.r, b.r * 0.7, 0)), _s.set(s, s * 0.5, s * 0.8))); });
    bits.count = bits.v.length; bits.instanceMatrix.needsUpdate = true;
  }
  // where a piece ends up: on the floor, on one side or the other
  const floorAt = (c) => ({ x: X + c.cx * 0.8 + c.land[0] * 0.8, y: 0.012 + c.land[1] * 0.012, z: c.pull < 0 ? zc + 0.35 + c.land[1] * 0.8 : FZ - 0.16 - c.land[1] * 0.3, ry: c.spin[1] });
  function fall(c, now) { if (c.gone < 0) c.gone = now ? 9 : 0; }
  // every piece, where it should be by now
  function place(dt, bend) {
    for (const c of pcs) {
      const m = c.m;
      if (c.gone < 0) {
        // still up: knocked in a little more with every blow near it, or coming away with the bar
        const b = c.pull === wc.p && wc.d >= 1 ? bend : 0, k = c.push;
        m.position.set(X + c.cx, c.cy, zc + FRONT + k * 0.035 - b * 0.075); m.rotation.set(c.tilt[0] * k * 0.55 + (c.pull === 2 ? 1 : 0) * b * 0.3, c.tilt[1] * k * 0.55 + (c.pull === 0 ? 1 : c.pull === 1 ? -1 : 0) * b * 0.32, 0);
      } else if (c.gone < 9) {
        if (!c.f) { const e = floorAt(c), v0 = c.pull < 0 ? 0.2 : 0.7; c.f = { x: m.position.x, y: m.position.y, z: m.position.z, rx: m.rotation.x, ry: m.rotation.y, e, v0, T: (v0 + Math.sqrt(v0 * v0 + 2 * 9.8 * Math.max(0.05, m.position.y - e.y))) / 9.8 }; }
        const f = c.f; c.gone = Math.min(8.9, c.gone + dt); const t = Math.min(c.gone, f.T), k = t / f.T; m.position.set(lerp(f.x, f.e.x, k), f.y + f.v0 * t - 4.9 * t * t, lerp(f.z, f.e.z, k)); m.rotation.set(lerp(f.rx, (c.pull < 0 ? 1 : -1) * Math.PI / 2, k), lerp(f.ry, f.ry + c.spin[0], k), 0);
        if (c.gone >= f.T) { c.gone = 9; if (c.near !== true) { c.near = true; G.audio.play('drywall', { pos: { x: f.e.x, y, z: f.e.z }, vol: 0.12 }); } }
      }
      if (c.gone >= 9) { const e = floorAt(c); m.position.set(e.x, e.y, e.z); m.rotation.set((c.pull < 0 ? 1 : -1) * Math.PI / 2, c.f ? c.f.ry + c.spin[0] : e.ry, 0); }
    }
  }
  // wc.d: the beating it's had, 0 to 1. wc.p: how many of the three sides are off
  wc.d = 0; wc.p = 0;
  function judge(now) {
    if (wc.d > 0) smash(); if (!pcs) return;
    for (const c of pcs) {
      if (c.pull < 0) { c.push = clamp(wc.d / c.at, 0, 1); if (wc.d >= c.at - 1e-6) fall(c, now); } else { c.push = clamp((wc.d - 0.3) * 0.6, 0, 0.45); if (c.pull < wc.p) fall(c, now); }
    }
    for (const [i, on] of [[0, wc.d > 0.3], [1, wc.p > 0], [2, wc.p > 1]]) if (on && !crumbs[i]) { const B = new Builder(); rubble(B, X, zc, 1, mulberry32(wc.n * 31 + 9), i); crumbs[i] = into(floor, B); }
    tape.visible = wc.d < 1;
    if (now) place(0, 0);
  }
  function through() {
    wc.isOpen = true; wc.open(); g.buildNav(0.3); if (opened) opened();
  }

  // ---------------- the bar in your hand ----------------
  // where your eyes are, looking at the board, and a frame there to hold things in: ahead is -z, right is x
  const EYE = [X, 1.52, FZ - 0.93];
  const rig = new THREE.Group(); rig.position.set(...EYE); rig.rotation.y = Math.PI; rig.visible = false; floor.group.add(rig);
  let arm = null;
  const TIP = new THREE.Vector3(0, -0.105, -0.585); // the claw, from the fist
  function hands() {
    if (arm) return; arm = new THREE.Group(); const fist = buildHand(GRIP.bar); fist.scale.setScalar(1.12);
    const bar = new THREE.Group(), src = G.viewmodel.model('crowbar'); if (src) { const c = src.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true; bar.add(c); } // (without how it sits in your hand elsewhere)
    bar.position.set(0, 0, -0.16); bar.rotation.y = -Math.PI / 2; arm.add(fist, bar);
    arm.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); fist.traverse((o) => { o.receiveShadow = false; }); rig.add(arm);
  }
  // (the arm, and the board's own stuff as it looks in bits: a lot of small pieces are drawn another way from one)
  ready(() => { hands(); const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), M('gypsum'), 1); m.castShadow = false; m.setMatrixAt(0, new THREE.Matrix4()); return m; });
  // held ready, drawn right back, and (worked out from where it lands) in the board
  const READY = { p: [0.21, -0.25, -0.33], r: [0.62, 0.16, -0.2] }, BACK = { p: [0.33, 0.0, -0.2], r: [1.5, 0.3, -0.35] }, DOWN = { p: [0.34, -0.62, -0.2], r: [0.3, 0.1, -0.2] };
  const _t = new THREE.Vector3(), landed = (x, yy, deep, up, across = 0.3) => { // the claw at (x across, yy up) on the board
    const rx = up, ry = across, rz = -0.12; _t.copy(TIP).applyEuler(_e.set(rx, ry, rz, 'YXZ')); return { p: [x - _t.x, yy - _t.y, -(FZ - EYE[2]) - deep - _t.z], r: [rx, ry, rz] };
  };
  const mix = (a, b, k) => ({ p: a.p.map((v, i) => lerp(v, b.p[i], k)), r: a.r.map((v, i) => lerp(v, b.r[i], k)) });
  const setArm = (q) => { arm.position.set(...q.p); arm.rotation.set(q.r[0], q.r[1], q.r[2], 'YXZ'); };
  // where the blows go: round the middle, never twice running in the same place
  const SPOTS = [[0.02, -0.28], [-0.12, -0.44], [0.13, -0.42], [-0.03, -0.12], [0.1, -0.24], [-0.13, -0.26]], EDGES = [[-0.13, -0.34], [0.14, -0.4], [0.0, -0.02]];

  // ---------------- doing it ----------------
  // w: how far back the bar is. sw: a swing on its way in (0 to 1), then back out. lean: how hard you're pulling
  let w = 0, sw = -1, pow = 0, spot = 0, ang = 0, lean = 0, ripT = 0, letGo = false, doneT = 0, hid = 0, creakT = 0, creaks = 0, kick = 0, held = READY;
  const REACH = 0.55;
  function hit() {
    const [sx, sy] = SPOTS[spot % SPOTS.length]; spot++;
    wc.d = Math.min(1, wc.d + 0.055 + 0.215 * pow); if (wc.d > 0.985) wc.d = 1; judge(false); at.shake = 0.004 + 0.016 * pow; kick = pow;
    spray(X - sx, EYE[1] + sy, 3 + Math.round(pow * 7), -1);
    G.audio.play('bang', { pos: wp, vol: 0.18 + pow * 0.5 }); G.audio.play('drywall', { pos: wp, vol: 0.12 + pow * 0.42 });
    G.noise(wp.x, wp.y, wp.z, 7 + 17 * pow, 'drywall');
    if (wc.d >= 1) letGo = true;
  }
  function rip() {
    const [sx, sy] = holds[wc.p]; wc.p++; judge(false); letGo = true; lean = 0; ripT = 0.34; at.shake = 0.011; kick = -0.7; spray(X - sx, EYE[1] + sy, 9, -1);
    G.audio.play('drywall', { pos: wp, vol: 0.75 }); G.audio.play('bang', { pos: wp, vol: 0.3 }); G.noise(wp.x, wp.y, wp.z, 18, 'drywall');
    if (wc.p >= PULLS) { G.player.fear = Math.min(1, (G.player.fear || 0) + 0.05); doneT = 0; wait(0.25, () => { if (!wc.isOpen) through(); }); }
  }
  function work(dt, press, away) {
    if (!press) letGo = false; const go = press && !letGo;
    if (wc.p >= PULLS) doneT += dt;
    // swinging: back as long as you hold it, in when you let go
    if (sw >= 0) {
      const was = sw; sw += dt / (sw < 1 ? 0.085 : 0.3); if (was < 1 && sw >= 1) hit(); if (sw >= 2) { sw = -1; w = 0; }
    } else if (wc.d < 1) {
      if (go) { w = Math.min(1, w + dt / REACH); } else if (w > 0) { if (away) w = Math.max(0, w - dt / 0.3); else if (w > 0.12) { pow = w; sw = 0; G.audio.play('swing', { pos: wp, vol: 0.15 + w * 0.4 }); } else w = Math.max(0, w - dt / 0.3); }
    } else if (wc.p < PULLS) {
      if (ripT > 0) ripT -= dt;
      else if (go) { lean = Math.min(1, lean + dt / 0.85); creakT -= dt; if (creakT <= 0) { creakT = 0.3; if (creaks++ % 3 === 0) G.audio.play('creak', { pos: wp, vol: 0.22 + lean * 0.3, dur: 0.95 }); G.noise(wp.x, wp.y, wp.z, 8, 'drywall'); } at.shake = Math.max(at.shake, 0.0015 + lean * 0.003); if (lean >= 1) rip(); }
      else lean = Math.max(0, lean - dt / 0.35);
    }
    kick = damp(kick, 0, 9, dt);
    // the arm
    hid = damp(hid, away || wc.p >= PULLS ? 1 : 0, away ? 11 : 7, dt); const [sx, sy] = SPOTS[spot % SPOTS.length]; let q;
    if (sw >= 0) { const [hx, hy] = SPOTS[(spot + (sw < 1 ? 0 : SPOTS.length - 1)) % SPOTS.length], in_ = landed(hx, hy, 0.012 + pow * 0.03, 0.5), from = mix(READY, BACK, ease(pow)); q = sw < 1 ? mix(from, in_, sw * sw) : mix(in_, READY, ease(sw - 1)); if (sw < 1) q.p[1] += 0.10 * pow * Math.sin(Math.PI * sw); }
    else if (wc.d < 1) q = mix(READY, BACK, ease(w)); // (w > 0 only while it's held)
    else { const [ex, ey] = holds[Math.min(wc.p, PULLS - 1)], hook = landed(ex, ey, 0.045, 0.24, 0.42), b = lean + (ripT > 0 ? 0 : 0); hook.p[2] += 0.085 * b; hook.p[1] -= 0.05 * b; hook.r[0] += 0.28 * b; q = ripT > 0 ? mix(READY, hook, 1 - ease(ripT / 0.34)) : hook; if (letGo && ripT <= 0 && lean === 0) q = hook; }
    held = { p: held.p.map((v, i) => (sw >= 0 ? q.p[i] : damp(v, q.p[i], 22, dt))), r: held.r.map((v, i) => (sw >= 0 ? q.r[i] : damp(v, q.r[i], 22, dt))) };
    setArm(hid > 0.002 ? mix(held, DOWN, ease(hid)) : held); rig.visible = hid < 0.985; void sx; void sy;
  }
  // what the crew left for whoever takes these down again: one note, by the middle one
  const pad = wc.n !== 2 ? null : jotter(floor, 'f11_patch', X + 0.69, 1.3, FZ - 0.004, { ry: Math.PI, w: 0.2, h: 0.142, tilt: -0.035, hang: 'tape', ink: '#2b2a2c' });
  const at = wc.at = handsOn({
    stand: [X, zc - 1.1], off: [X - 0.3, X + 0.3, zc - 1.45, zc - 0.75], corner: [X - 0.5, y + 1.95, FZ], pad, dim: 0.27,
    eye(dt, out) { out.x = X; out.y = y + EYE[1] - 0.012 * Math.max(0, kick); out.z = EYE[2] + 0.03 * kick - 0.02 * w - 0.035 * lean; out.yaw = Math.PI + clamp(0.75 - halfW(), 0, 0.2); /* (in a narrow window, a little towards the notepad) */ out.pitch = -0.17 + 0.03 * w - 0.025 * kick; return out; },
    enter() { hands(); letGo = true; w = lean = 0; sw = -1; ripT = 0; hid = 1; held = READY; setArm(DOWN); rig.visible = true; },
    close() { rig.visible = false; w = lean = 0; sw = -1; },
    over: () => wc.p >= PULLS, work, done: () => wc.p >= PULLS && doneT > 0.8,
  });
  floor.updaters.push((dt) => { const on = at.tick(dt); if (!pcs) return; if (!on && lean) lean = 0; if (!on && !pcs.some((c) => c.gone >= 0 && c.gone < 9) && !bits.v.length) return; place(dt, ease(lean)); flyBits(dt); });

  wc.it = floor.interact({
    pos: new THREE.Vector3(X, y + 1.1, zc - 0.14), radius: 0.48, reach: 1.5, enabled: () => !wc.isOpen && !at.open, patch: wc.n, hlObj: outlineOn(floor.group, [[X, 0, zc, 1.0, dh, 0.2]]),
    verb: () => (G.has('crowbar') ? 'Break through' : 'Knock'),
    use() { if (G.has('crowbar')) at.enter(); else knock(wp); },
  });
  // for the saved run
  wc.hurt = () => [Math.round(wc.d * 1000) / 1000, wc.p];
  wc.mend = ([d, p]) => { wc.d = d; wc.p = p; judge(true); if (p >= PULLS && !wc.isOpen) { wc.isOpen = true; wc.open(); } };
}
