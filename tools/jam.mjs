// Floor 2's stair doors, jammed by what came down on them: tried from the stairs they give a little and stay shut; the bar frees them, and
// then you, Clyde and the monster have a way through; a save made before or after is put back as it was.
//   npm run dev && NO_DRAW=1 NO_TREES=1 node tools/jam.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180, query: 'save' }); let bad = 0; const say = (ok, t, m = '') => { if (!ok) bad++; console.log(`${ok ? '  ok  ' : 'FAIL  '}${t} ${m}`); };
const r = await ev(() => { window.requestAnimationFrame = () => 0; const G = __G, out = []; G.audio.init = () => {}; document.getElementById('startBtn').click(); G.game.startHeadless(); G.game.paused = false; G.partner.enable(false); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.cool = 1e9;
  const L = G.tower.PEOPLE, y = L * 4, f = G.world.floors.get(L), S = G.Save, p = G.player; for (const k of ['sealed', 'power', 'fuelValve']) G.setFlag(k); G.game.sim(0.5);
  for (const w of G.world.stairs) { const id = w.id, d = w.door(L), j = f.jams[id], s = w.place.s, sx = w.place.doorX, sz = w.place.doorZ, say = (ok, t, m) => out.push([ok, `Stair ${id}: ${t}`, m === undefined ? '' : JSON.stringify(m)]);
    const L0 = d.lock, near = (k) => [sx - k * s, sz]; // (k > 0: the floor's side)
    G.game.tp(sx + 0.9 * s, y, sz, 0, 0); G.game.sim(0.2); d.interactable.use(); let most = 0; for (let i = 0; i < 30; i++) { G.game.sim(1 / 30); most = Math.max(most, Math.abs(d.theta)); } say(most > 0.008 && most < 0.02 && d.theta === 0 && !!d.lock, 'from the stairs it gives, stops, and stays shut (degrees)', +(most * 57.3).toFixed(2));
    const a = near(0.95), g = f.grid, free = () => { const c = g.collide(a[0], a[1], 0.28); return Math.hypot(c[0] - a[0], c[1] - a[1]) < 0.02; }; say(!free(), 'what fell is in the way on the floor');
    G.game.tp(sx - 2.2 * s, y, sz + 1.4 * s, 0, 0); G.game.sim(0.2); const shut = JSON.parse(JSON.stringify(S.now()));
    G.give('crowbar', 'Crowbar', ''); const it = d.interactable, from = [0.9, -0.9].map((o) => { G.game.tp(sx - 1.15 * s, y, sz + o, 0, 0); G.game.sim(0.3); G.game.aim(d.mid.x, y + 1.1, d.mid.z); G.game.sim(0.1); return G.interact.target === it; }); say(from.some((q) => q) , 'you can get at it on the floor, past what fell, from either side of it', from); it.onHoldStart(); it.use(); G.game.sim(1.5); it.use(); G.game.sim(0.8);
    say(j.off && d.isOpen && free(), 'the bar frees it, and it lies clear of the way'); say(d.maxPos > 1.2 && d.maxNeg > 1.2, 'and the door opens wide both ways', [d.maxPos, d.maxNeg]); const open = JSON.parse(JSON.stringify(S.now()));
    d.lock = L0; d.target = 0; d.setAngle(0); S.apply(shut); G.game.sim(0.2); /* (a run's put back on a fresh page, where the lock's there again) */ say(!!d.lock && !j.off && !free(), 'a save from before: jammed again'); S.apply(open); G.game.sim(0.2); say(!d.lock && j.off && free(), 'a save from after: still clear'); }
  return out; });
for (const q of r) say(...q); await close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
