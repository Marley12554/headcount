// You go through a door with Clyde behind you and stop, right in the doorway or a step past it. He mustn't stand there pushing to get
// by, and he doesn't stay planted in the doorway himself. Every door on every floor, from both sides.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/clydedoorstop.mjs [level=-1] [detail]
import { open } from './harness.mjs';
const lv = process.argv.find((a) => a.startsWith('level=')), det = process.argv.includes('detail');
const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0, all = 0;
for (const L of lv ? [+lv.slice(6)] : [-1, 0, 1, 2]) {
  const r = await ev((L) => { const G = __G, I = G.input, p = G.player, pa = G.partner, o = []; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); pa.enable(true); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.canHunt = () => false; pa.map.learnAll();
    const f = G.world.floors.get(L), g = f.grid, fr = (k) => { I.keys = k; I.mdx = I.mdy = 0; G.game.sim(1 / 30, () => {}); I.pressed = {}; }, ok = (x, z) => { const w = g.nearestWalkable(x, z, 0.35); return w && [(w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2]; };
    for (const d of f.doors) d.lock = null;
    for (const d of f.doors) for (const s of [1, -1]) for (const past of [0, 0.75]) { const X = d.axis === 'x', at = (k) => (X ? [d.mid.x, d.mid.z + s * k] : [d.mid.x + s * k, d.mid.z]), a = ok(...at(-1.7)), c = ok(...at(-2.9)), e = ok(...at(0.9)); if (!a || !c || !e || !g.findPath(c[0], c[1], e[0], e[1], 3000)) continue;
      for (const q of f.doors) { q.setAngle(0); q.target = 0; } G.game.tp(a[0], L * 4, a[1], 0, 0); pa.place(c[0], L * 4, c[1], 0); pa.command('follow'); pa.lockedDoors = null; pa.setMode('follow'); d.open(a[0], a[1], 2); for (let i = 0; i < 20; i++) fr({});
      const T = at(past); for (let t = 0; t < 4; t += 1 / 30) { const dx = T[0] - p.pos.x, dz = T[1] - p.pos.z; if (Math.hypot(dx, dz) < 0.12) break; p.yaw = Math.atan2(-dx, -dz); fr({ KeyW: true }); }
      let st = 0, sm = 0, il = 0, im = 0, why = ''; for (let t = 0; t < 12; t += 1 / 30) { fr({}); const want = pa.mode === 'follow' && pa.moving && !(pa.stand && Math.hypot(pa.stand.x - pa.pos.x, pa.stand.z - pa.pos.z) < 0.45); st = want && pa.speed < 0.2 ? st + 1 / 30 : 0; const inD = Math.hypot(d.mid.x - pa.pos.x, d.mid.z - pa.pos.z) < 0.9 && pa.speed < 0.15; il = inD ? il + 1 / 30 : 0; if (st > sm || il > im) why = `him ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)} stand ${pa.stand ? pa.stand.x.toFixed(1) + ',' + pa.stand.z.toFixed(1) + ' ' + (pa.stand.why || '') : '-'} path ${pa.path ? pa.path.slice(pa.pi, pa.pi + 2).map((q) => q.map((v) => v.toFixed(1))).join(' ') : '-'} ${pa.mode}/${pa.goalName}`; sm = Math.max(sm, st); im = Math.max(im, il); }
      o.push({ at: `${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)}`, s, past, sm, im, you: `${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`, why }); }
    return o; }, L);
  const f = r.filter((q) => q.sm > 1.5 || q.im > 3); all += r.length; bad += f.length; console.log(`floor ${L}: ${r.length} stops, ${f.length} bad; worst pushing ${Math.max(0, ...r.map((q) => q.sm)).toFixed(1)} s, worst stood in the doorway ${Math.max(0, ...r.map((q) => q.im)).toFixed(1)} s`);
  for (const q of f.slice(0, det ? 40 : 4)) console.log(`   door ${q.at} side ${q.s}, you ${q.past ? 'just past it' : 'in it'} (${q.you}): pushed ${q.sm.toFixed(1)} s, in the doorway ${q.im.toFixed(1)} s; ${q.why}`);
}
console.log(bad ? `${bad} of ${all}: too many` : 'ok'); await close(); process.exit(0);
