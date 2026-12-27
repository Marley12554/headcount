// Clyde behind the leaf of an open stair door, or off somewhere having run from something, and you go up the stairs: he
// comes after you, round the leaf and through the door. Both stairwells, several floors.
// usage: npm run dev && CHROME_PATH=... node tools/clydedoor.mjs      (about a minute)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const out = await ev(() => { const G = __G, I = G.input, p = G.player, pa = G.partner, o = []; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.game.powerOn(); const quiet = () => { G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false; }; quiet(); pa.enable(true);
  const fr = (k) => { quiet(); I.keys = k; I.mdx = I.mdy = 0; G.game.sim(1 / 30, () => {}); I.pressed = {}; };
  const walk = (x, z, s = 5) => { for (let t = 0; t < s; t += 1 / 30) { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.3) return true; p.yaw = Math.atan2(-dx, -dz); fr({ KeyW: true }); } return false; };
  for (const w of G.world.stairs) for (const L of [-1, 0, 2]) /* (floor 2's doors are jammed for good) */ for (const mode of ['follow', 'flee']) { const T = w.place, d = w.door(L), lk = d.lock; d.lock = null; d.setAngle(0); d.target = 0;
    const a = T.at(17.0, 20.6), n = T.at(18.05, 21.55); pa.setMode('wait'); G.game.tp(a[0], L * 4, a[1], 0, 0); pa.place(...T.at(16.2, 22.6).toSpliced(1, 0, L * 4), 0); for (let i = 0; i < 10; i++) fr({});
    // opened from the stairs' side, so its leaf stands out on the floor
    const in1 = T.at(19.6, 20.6); d.open(in1[0], in1[1], 1); for (let i = 0; i < 40; i++) fr({}); const g = G.world.floors.get(L).grid, c = g.collide(n[0], n[1], 0.28); pa.place(c[0], L * 4, c[1], 0); pa.setMode(mode === 'flee' ? 'flee' : 'follow'); pa.fleeT = 0; pa.fleeGoal = null; pa.lastSawP = { t: G.t, x: p.pos.x, z: p.pos.z, level: L };
    walk(...T.at(19.6, 20.6)); const u = L === -1 ? 21.6 : 19.4; if (L === -1) walk(...T.at(21.6, 19.6)); walk(...T.at(u, 18.0)); walk(...T.at(u, 14.6), 6); /* (down a flight, or, from the bottom floor, up one) */ let t = 0; for (; t < 40; t += 1 / 30) { fr({}); if (pa.zone && pa.zone.kind === 'stair' && Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 4.5) break; }
    o.push(`${T.id} ${L} ${mode}: leaf ${(d.theta * 57.3).toFixed(0)}, he ${t < 40 ? 'came in ' + t.toFixed(0) + ' s' : 'NEVER came: ' + pa.mode + ' at ' + T.X(pa.pos.x).toFixed(2) + ',' + T.Z(pa.pos.z).toFixed(2) + ' ' + (pa.zone && pa.zone.kind) + ' stuck ' + pa.stuckT.toFixed(1)}`); d.lock = lk; }
  return o; }); await close();
console.log(out.join('\n')); const bad = out.filter((l) => l.includes('NEVER')).length; console.log(bad ? `FAIL: ${bad} of ${out.length}` : 'all ok'); process.exit(bad ? 1 : 0);
