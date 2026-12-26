// Scripted playtest in a headless browser: real movement through the game's own physics (keys held, the
// game's step function), not teleports, wherever the point is whether you can get somewhere.
//   1. climb the stairwell from B2 to the roof door, flight by flight, checking every landing height
//   2. walk out through the stair door onto every playable floor, opening it with E like a player
//   3. push through a lobby turnstile both ways and watch the arm turn and the player slow
//   3b. outside: walk from the car at the gate to every place the game uses outside and back
//   4. screenshots of the places that were reported broken, into shots/
// usage: npm run dev && CHROME_PATH=... node tools/playtest.mjs
import { open } from './harness.mjs';
import fs from 'fs';
fs.mkdirSync('shots', { recursive: true });
const { page, ev, close } = await open({ w: 960, h: 540 });
await ev(() => {
  const G = __G;
  G.game.startHeadless(); G.director.cool = 1e9;
  if (G.monster) { G.monster.active = false; G.monster.update = () => {}; }
  const P = window.__P = {};
  P.place = (x, y, z, yaw = 0, pitch = 0) => { G.game.tp(x, y, z, yaw, pitch); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  // walk toward (x, z) with W held, steering every step; ok when within tol
  P.walkTo = (x, z, tol = 0.35, maxSec = 12) => {
    const p = G.player, inp = G.input;
    let t = 0, best = 1e9, stuckT = 0;
    while (t < maxSec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < tol) return { ok: true, t };
      if (d < best - 0.02) { best = d; stuckT = 0; } else stuckT += 1 / 30;
      if (stuckT > 2.5) return { ok: false, t, at: [p.pos.x.toFixed(2), p.pos.y.toFixed(2), p.pos.z.toFixed(2)], left: d.toFixed(2) };
      p.yaw = Math.atan2(-dx, -dz);
      inp.keys = { KeyW: true }; inp.pressed = {}; inp.mdx = 0; inp.mdy = 0;
      G.game.sim(1 / 30);
      t += 1 / 30;
    }
    inp.keys = {};
    return { ok: false, t, timeout: true, at: [p.pos.x.toFixed(2), p.pos.y.toFixed(2), p.pos.z.toFixed(2)] };
  };
  P.idle = (sec) => { G.input.keys = {}; G.game.sim(sec); };
  P.pressE = () => { const inp = G.input; inp.pressed = { KeyE: true }; inp.keys = { KeyE: true }; G.game.sim(1 / 30); inp.pressed = {}; inp.keys = {}; G.game.sim(1 / 30); };
});
const out = [];
const log = (s) => { out.push(s); console.log(s); };

// ---- 1. the stairwell, B2 to the top ----
const climb = await ev(() => {
  const G = __G, P = __P, S = { x0: 18.6, x1: 22.4, land: 18.4, mid: 15.3 }, res = [];
  P.place(21.65, -4, 19.6, Math.PI);
  for (let L = -1; L < 3; L++) {
    const legs = [[21.65, 18.0], [21.65, 14.5], [19.35, 14.5], [19.35, 19.3]];
    for (const [x, z] of legs) { const r = P.walkTo(x, z, 0.3, 10); if (!r.ok) { res.push(`L${L}: stuck on the way to ${x},${z} at ${r.at} (${r.left || 'timeout'} m left)`); return res; } }
    const y = G.player.pos.y;
    if (Math.abs(y - (L + 1) * 4) > 0.05) res.push(`L${L + 1}: landing at y ${y.toFixed(3)}, expected ${(L + 1) * 4}`);
  }
  res.push(`climbed B2 to the roof landing on foot, ${G.player.pos.y.toFixed(2)} m`);
  return res;
});
climb.forEach(log);

// ---- 2. out through every playable floor's stair door ----
const exits = await ev(() => {
  const G = __G, P = __P, res = [];
  let ok = 0;
  for (const [L, d] of G.world.stair.doors) {
    const f = G.world.floors.get(L);
    if (!f || d.barricade) continue;
    const lock = d.lock; d.lock = null; d.setAngle(0);
    P.place(19.6, L * 4, 20.6, -Math.PI / 2);
    // aim at the leaf's middle and press E, like a player
    G.game.aim(18.55, L * 4 + 1.1, (d.a0 + d.a1) / 2); P.pressE();
    P.idle(1.0);
    const r = P.walkTo(17.3, 20.6, 0.3, 6);
    if (r.ok) ok++; else res.push(`L${L}: couldn't walk out of the stairwell (at ${r.at}, door open ${d.openAmt.toFixed(2)})`);
    // and back in
    const r2 = P.walkTo(19.6, 20.6, 0.3, 6);
    if (!r2.ok) res.push(`L${L}: couldn't walk back into the stairwell (at ${r2.at})`);
    d.lock = lock; d.setAngle(0);
  }
  res.push(`walked out of the stairwell onto ${ok} floors and back`);
  return res;
});
exits.forEach(log);

// ---- 3. a lobby turnstile ----
const ts = await ev(() => {
  const G = __G, P = __P, f = G.world.floors.get(0), L = f.turnstiles && f.turnstiles[2];
  if (!L) return ['no turnstiles found'];
  const res = [];
  const [vx, vz] = L.walk;
  for (const dir of [1, -1]) {
    const sx = L.wx - vx * dir * 1.1, sz = L.wz - vz * dir * 1.1, ex = L.wx + vx * dir * 1.1, ez = L.wz + vz * dir * 1.1;
    P.place(sx, 0, sz, Math.atan2(-vx * dir, -vz * dir));
    const a0 = L.angle; let minV = 9, t = 0, maxV = 0;
    const p = G.player, inp = G.input;
    while (t < 5) {
      const dx = ex - p.pos.x, dz = ez - p.pos.z; if (Math.hypot(dx, dz) < 0.2) break;
      p.yaw = Math.atan2(-dx, -dz);
      const px = p.pos.x, pz = p.pos.z;
      inp.keys = { KeyW: true }; G.game.sim(1 / 30); t += 1 / 30;
      const v = Math.hypot(p.pos.x - px, p.pos.z - pz) * 30; // how fast you actually moved
      if (Math.abs((p.pos.x - L.wx) * vx + (p.pos.z - L.wz) * vz) < 0.25) minV = Math.min(minV, v); else maxV = Math.max(maxV, v);
    }
    inp.keys = {}; P.idle(1.5);
    res.push(`turnstile, walking ${dir > 0 ? 'in' : 'out'}: through in ${t.toFixed(1)} s, arm turned ${((L.angle - a0) * 180 / Math.PI).toFixed(0)} deg, speed ${maxV.toFixed(2)} m/s in the open, ${minV.toFixed(2)} m/s pushing the arm`);
  }
  return res;
});
ts.forEach(log);

// ---- 3b. outside: on foot from the car at the gate to every place the game uses outside, and back ----
const outside = await ev(() => {
  const G = __G, P = __P, res = [];
  P.place(27.5, -0.15, -41.3, Math.PI);
  // the earlier sections walk through the lobby, which seals the side door behind you (the story does
  // that once you're inside); this section starts a fresh arrival, so the side door is open again
  if (G.flag('sealed')) {
    delete G.flags.sealed; G.world.ext.sideDoor.shut = false;
    const sh = G.world.floors.get(0).shutterDoor; if (sh) { sh.k = sh.target = 0; sh.mesh.scale.y = 0.0001; }
  }
  const legs = [
    ['up the road in', [[27.5, -31], [27.5, -22]]],
    ['onto the plaza', [[27.5, -16], [24, -1.2]]],
    ['to where the gondola lands', [[39.5, -1.6]]],
    ['round to the side door', [[50, 2], [49.4, 8.5, 0.1]]],
    ['in through the side door', [[46.4, 8.5]], 'floor'],
    ['back out', [[49.4, 8.5]], 'outside'],
    ['down the garage ramp', [[51, 11.5], [51, 27], [50.4, 31.5]]],
    ['back up the ramp to the service drive', [[51, 12.5], [58, 10], [58, 41]]],
    ['to the loading dock', [[46, 40.2], [31, 40.2]]],
    ['through to the parking lot', [[30.6, 43.3], [-2, 43.3], [-13, 38], [-13, 6]]],
    ['across the lot by the crossing, and up a ramp to the plaza', [[-13, -2.1], [-35, -2.1], [-35, 38], [-13, 38], [-13, -2.3], [-7, -2.3], [-1, -2.3]]],
    ['down the other ramp and out by the drive', [[-1, -10.1], [-7, -10.1], [-13, -13]]],
    ['round the drive back to the car', [[-13, -22], [24, -24], [27.5, -38]]],
  ];
  let ok = 0, t = 0;
  for (const [name, pts, zone] of legs) {
    let bad = null;
    for (const [x, z, tol] of pts) { const r = P.walkTo(x, z, tol || 0.4, 40); t += r.t; if (!r.ok) { bad = `stuck on the way to ${x},${z} at ${r.at}${r.left ? ' (' + r.left + ' m left)' : ''}`; break; } }
    if (!bad && zone && G.player.zone.kind !== zone) bad = `ended up in zone ${G.player.zone.kind}, expected ${zone}`;
    if (bad) res.push(`outside, ${name}: ${bad}`); else ok++;
  }
  res.push(`outside: walked ${ok}/${legs.length} legs from the car at the gate round the whole campus and back (${t.toFixed(0)} s of walking)`);
  return res;
});
outside.forEach(log);

// ---- 4. screenshots ----
await ev(() => { const G = __G; G.game.powerOn(); G.flashlight.on = true; G.game.paused = true; });
const shots = [
  ['lobby_security_door', 0, 9.6, 16.2, 10.4, 1.5, 16.2],
  ['lobby_turnstiles', 0, 33.5, 10.4, 29.4, 1.0, 10.4],
  ['lobby_stair_door', 0, 16.2, 20.6, 18.5, 1.2, 20.6],
  ['stairwell_ground_flight', 0, 21.6, 19.8, 21.6, 1.6, 15.5],
  ['stairwell_door_closer_B1', -1, 19.8, 20.6, 18.5, 2.15, 20.6],
  ['door_handles_close', -1, 19.3, 20.2, 18.5, 1.0, 20.9],
  ['B1_parking_core', -1, 26, 26, 25, 1.5, 22],
  ['B1_service_rooms', -1, 24, 25.5, 24, 1.3, 20],
  ['B2_corridor_doors', -2, 15, 12, 15, 1.4, 16],
  ['floor4_office_door', 3, 12, 25, 12.5, 1.2, 27.5],
  ['floor8_doorway', 7, 16, 18.5, 18.5, 1.2, 20.6],
  ['floor15_datacenter_door', 14, 27.5, 10.5, 29.4, 1.6, 10.5],
  ['floor19_exec_offices', 18, 14, 8.5, 14, 1.4, 5.6],
];
for (const [name, L, x, z, tx, ty, tz] of shots) {
  await ev(([L, x, z, tx, ty, tz]) => { const G = __G; G.game.tp(x, L * 4, z); G.game.aim(tx, L * 4 + ty, tz); }, [L, x, z, tx, ty, tz]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/${name}.png` });
  log('shot shots/' + name + '.png');
}
fs.writeFileSync('shots/playtest.txt', out.join('\n') + '\n');
await close();
