// The grounds under your feet: walking with the real keys, does the height follow what's drawn?
//   1. every garden bed, across and along: you go up onto it and down again, smoothly, nothing stops you; soil and plants underfoot
//   2. Clyde walks after you over a bed and stands on the soil, not in it
//   3. every material is where it's drawn, and every way still works: road to the entrance, on to the side door, car park to
//      the plaza, round the whole fence line; nowhere lets you out
// usage: npm run dev && CHROME_PATH=... node tools/yard.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
const out = await ev(() => {
  const G = __G, p = G.player, E = G.world.ext, rows = [], fails = [];
  G.game.startHeadless(); G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false;
  const surfs = [], f0 = p.footstep.bind(p); p.footstep = () => { surfs.push(p.zone.surface(p.pos.x, p.pos.z, p.pos.y)); f0(); };
  const frame = (k) => { G.input.keys = k; G.input.mdx = G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const put = (x, z) => { G.game.tp(x, E.ground(x, z), z, 0, 0); p.vel.set(0, 0); p.stamina = 1; p.exhausted = false; };
  // walk to a point; the biggest change of height in one frame, the highest and lowest you stood, how far feet and ground parted
  const W = { step: 0, hi: -9, lo: 9, off: 0 };
  const walk = (x, z, keys = { KeyW: true }, tol = 0.35, sec = 40) => {
    let t = 0, best = 1e9, st = 0;
    while (t < sec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < tol) return true;
      if (d < best - 0.02) { best = d; st = 0; } else if ((st += 1 / 30) > 1.5) return false;
      const y0 = p.pos.y; p.yaw = Math.atan2(-dx, -dz); frame(keys); t += 1 / 30;
      W.step = Math.max(W.step, Math.abs(p.pos.y - y0)); W.hi = Math.max(W.hi, p.pos.y); W.lo = Math.min(W.lo, p.pos.y); W.off = Math.max(W.off, Math.abs(p.pos.y - E.ground(p.pos.x, p.pos.z)));
    }
    return false;
  };
  G.partner.enable(false);
  for (const [x, z, w, d] of [[3.56, -3, 4, 1.6], [39.5, -3, 4, 1.6], [44.94, -7, 1.6, 5], [3.56, -11, 4, 1.6], [39.5, -11, 4, 1.6]]) {
    for (const [ax, az, bx, bz] of [[x - w / 2 - 1.2, z, x + w / 2 + 1.2, z], [x + 0.3, z - d / 2 - 1.2, x + 0.3, z + d / 2 + 1.2]]) for (const run of [false, true]) {
      put(ax, az); Object.assign(W, { step: 0, hi: -9, lo: 9, off: 0 }); surfs.length = 0;
      const ok = walk(bx, bz, run ? { KeyW: true, ShiftLeft: true } : { KeyW: true });
      if (!ok) fails.push(`bed ${x},${z}: stopped at ${p.pos.x.toFixed(2)},${p.pos.z.toFixed(2)}`);
      if (W.hi < 0.135 || W.hi > 0.16) fails.push(`bed ${x},${z}: highest you stood was ${W.hi.toFixed(3)} m`);
      if (W.step > 0.09) fails.push(`bed ${x},${z}: jumped ${W.step.toFixed(3)} m in a frame`);
      if (!run) rows.push(`bed ${x},${z} ${ax === bx ? 'across' : 'along'}: up to ${W.hi.toFixed(2)} m, ${W.step.toFixed(3)} m a frame at most, underfoot: ${[...new Set(surfs)].join(' ')}`);
    }
  }
  // Clyde
  const pa = G.partner; pa.enable(true); put(39.6, -6.2); pa.place(39.4, 0, -0.6, 0); pa.setMode('follow');
  { let hi = -9, off = 0; walk(39.6, -11.5, { KeyW: true }); for (let t = 0; t < 14; t += 1 / 30) { frame({}); if (Math.abs(pa.pos.x - 39.5) < 2 && (Math.abs(pa.pos.z + 3) < 0.8 || Math.abs(pa.pos.z + 11) < 0.8)) { hi = Math.max(hi, pa.pos.y); } off = Math.max(off, Math.abs(pa.pos.y - E.ground(pa.pos.x, pa.pos.z))); }
    rows.push(`Clyde ends at ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)}, stood as high as ${hi.toFixed(2)} on a bed, feet off the ground by ${off.toFixed(2)} at most (on a step)`);
    if (hi > -9 && (hi < 0.12 || hi > 0.17)) fails.push('Clyde sinks into a bed or floats over it'); }
  pa.enable(false);
  // ways
  const way = (name, pts, keys) => { put(...pts[0]); surfs.length = 0; for (const q of pts.slice(1)) if (!walk(...q, keys)) { fails.push(`${name}: stopped at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} on the way to ${q}`); return; } rows.push(`${name}: through, underfoot: ${[...new Set(surfs)].join(' ')}`); };
  const run = { KeyW: true, ShiftLeft: true };
  way('road to the entrance and on to the side door', [[24, -40], [24, -22], [24, -6], [36, -7], [51, -7], [50.5, 8.5], [48.6, 8.5]]);
  way('car park to the plaza', [[-9, 12], [-3, 12], [-3, 0], [6, -7.5]]);
  way("Stair B's exit to the car park", [[-0.4, 28.5], [-6, 28.5]]);
  way('round the back', [[-3, 36], [-3, 43.2], [28, 43.4], [50, 40]]);
  way('along the fence', [[17, -32], [17, -30], [-20, -30], [-26.5, -26], [-26.5, 40], [-20, 43.5], [-6, 43.5]]);
  // nothing lets you out: pushing at the fence on foot, all the way round, and at the walls from the beds beside them
  let out = 0;
  for (const [x, z, dx, dz] of [[-10, -29, 0, -1], [45, -29, 0, -1], [-25, 5, -1, 0], [64, 20, 1, 0], [-15, 42, 0, 1], [60, 36, 1, 0], [3.5, -2, 0, 1], [39.5, -2, 0, 1], [-1, 10, 1, 0], [-1, 8.5, 1, 0], [10, 43.3, 0, -1]]) {
    put(x, z); for (let t = 0; t < 4; t += 1 / 30) { p.yaw = Math.atan2(-dx, -dz) + Math.sin(t * 3) * 0.7; frame({ KeyW: true, ShiftLeft: true }); }
    if (!E.inClearing(p.pos.x, p.pos.z) || (p.pos.x > 0.4 && p.pos.x < 47.6 && p.pos.z > 0.4 && p.pos.z < 35.6)) { out++; fails.push(`got out or into the building at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); }
  }
  rows.push(`pushed at the fence and walls in 11 places: ${out} ways through`);
  return { rows, fails };
});
out.rows.forEach((r) => console.log('  ' + r)); console.log(out.fails.length ? 'FAIL\n  - ' + [...new Set(out.fails)].join('\n  - ') : 'PASS');
await close(); process.exit(out.fails.length ? 1 : 0);
