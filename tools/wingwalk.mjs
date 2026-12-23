// A walk round the lobby's back wing with Clyde behind you: in by the service hall, through the kitchen, the cafe, the
// back hall and the lockers and out again, opening every door on the way by hand. He has to keep up and end beside you,
// and the thing in the building has to have a way on foot to every room of it.
// usage: npm run dev && CHROME_PATH=... node tools/wingwalk.mjs      (about a minute)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G, rows = [], fails = [], f = G.world.floors.get(0), g = f.grid, p = G.player, pa = G.partner;
  G.game.startHeadless(); G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false;
  const frame = (keys) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  G.game.tp(14.5, 0, 26, Math.PI, 0); pa.enable(true); pa.searchCool = 1e9; for (let i = 0; i < 60; i++) frame({});
  let worst = 0, t = 0;
  const go = (name, x, z) => {
    const path = g.findPath(p.pos.x, p.pos.z, x, z); if (!path) { fails.push(`no path to ${name}`); return; }
    const t0 = t;
    // square through each doorway: a path may clip its jamb by less than a shoulder
    for (let i = 1; i < path.length; i++) for (const q of f.doors) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], X = q.axis === 'x', m = X ? q.mid.z : q.mid.x, a = X ? az : ax, b = X ? bz : bx; if ((a - m) * (b - m) >= 0) continue;
      const k = (m - a) / (b - a), at = X ? ax + (bx - ax) * k : az + (bz - az) * k; if (Math.abs(at - (X ? q.mid.x : q.mid.z)) > 0.6) continue;
      const s = Math.sign(b - a) * 0.75; path.splice(i, 0, X ? [q.mid.x, m - s] : [m - s, q.mid.z], X ? [q.mid.x, m + s] : [m + s, q.mid.z]); i += 2; break;
    }
    for (const [wx, wz] of path) {
      let st = 0, best = 1e9;
      for (;;) {
        const dx = wx - p.pos.x, dz = wz - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.25) break;
        if (d < best - 0.01) { best = d; st = 0; } else st++;
        const door = f.doors.find((q) => q.openAmt < 0.5 && Math.hypot(q.mid.x - p.pos.x, q.mid.z - p.pos.z) < 1.5 && (q.mid.x - p.pos.x) * dx + (q.mid.z - p.pos.z) * dz > 0);
        if (door && !door.asked) { door.asked = 1; G.game.aim(door.mid.x, 1.05, door.mid.z); frame({}); G.game.press(); for (let i = 0; i < 20; i++) frame({}); t += 0.7; continue; }
        if (door) door.asked = 0;
        p.yaw = Math.atan2(-dx, -dz); p.pitch = 0; frame({ KeyW: true }); t += 1 / 30;
        if (st > 240) { fails.push(`stuck on the way to ${name} at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); return; }
      }
      worst = Math.max(worst, Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z));
    }
    for (let i = 0; i < 75; i++) frame({}); const d = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
    rows.push(`${name}: ${(t - t0).toFixed(0)} s, Clyde ${d.toFixed(1)} m behind`); if (d > 6) fails.push(`Clyde is ${d.toFixed(1)} m off at ${name}, at ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} (${pa.mode})`);
  };
  for (const s of [['service hall', 12, 30], ['kitchen', 10.3, 34], ['cafe', 19.5, 34], ['back hall', 24, 40.3], ['back door', 28.2, 40.5], ['back hall west', 12, 40.3], ['lockers', 3, 40.5], ['west hall', 7, 33], ['loading', 36, 31], ['wellness', 42, 26]]) go(...s);
  rows.push(`furthest he fell behind: ${worst.toFixed(1)} m`);
  const way = []; for (const [n, x, z] of [['kitchen', 10.3, 34], ['cafe', 19.5, 34], ['back hall', 24, 40.3], ['lockers', 3, 40.5], ['wellness', 42, 26]]) if (!g.findPath(24, 5, x, z)) way.push(n);
  if (way.length) fails.push('nothing can walk to: ' + way.join(', '));
  return { rows, fails };
});
r.rows.forEach((l) => console.log('  ' + l)); r.fails.forEach((l) => console.log('  FAIL ' + l)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
