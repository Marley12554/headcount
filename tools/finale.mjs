// usage: node tools/finale.mjs [off]   (NO_DRAW=1: no pictures, a couple of minutes). Ends PASS or FAILED.
// f19 (knock, release, drawer, key, console) -> roof (key, slew, gate, board) -> ride down -> finale -> ending
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
const INDEX_OFF = process.argv[2] === 'off';
let bad = 0; const must = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; return ok; };
await ev(() => {
  const G = __G, g = G.game; g.startHeadless(); g.powerOn(); G.flashlight.toggle(true);
  G.director.cool = 1e9; G.director.insideT = 1e9; G.secrets.cred = true;
  G.log = []; const m = G.monster, ss = m.setState.bind(m);
  m.setState = (s, enc) => { G.log.push([+G.t.toFixed(1), s, enc && enc.kind]); ss(s, enc); };
  // find a spot from which this item is the interaction target
  G.reach = (it, L) => {
    const f = G.world.floors.get(L), gr = f.grid, P = typeof it.pos === 'function' ? it.pos() : it.pos;
    for (const r of [0.8, 1.05, 1.3, 0.6]) for (let k = 0; k < 24; k++) {
      const a = k / 24 * 6.283, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
      if (!gr.navOk(Math.floor(x * 5), Math.floor(z * 5)) && gr.blockedAt(Math.floor(x * 5), Math.floor(z * 5))) continue;
      const c = gr.collide(x, z, 0.3); if (Math.hypot(c[0] - x, c[1] - z) > 0.01) continue;
      G.game.tp(x, f.y, z); G.game.aim(P.x, P.y, P.z); G.player.updateCamera(0);
      G.interact.update(0);
      if (G.interact.target === it) return [x, z];
    }
    return null;
  };
  G.itemNear = (L, x, y, z, pred) => { let best = null, bd = 1e9; for (const it of G.interact.items) { if (it.level !== L && it.level !== undefined && !it.anyLevel) continue; const P = typeof it.pos === 'function' ? it.pos() : it.pos; const d = Math.hypot(P.x - x, P.y - y, P.z - z); if (d < bd && (!pred || pred(it))) { bd = d; best = it; } } return bd < 0.5 ? G.interact.items.indexOf(best) : -1; };
});
const tapE = async () => { await page.keyboard.down('KeyE'); await gwait(0.12); await page.keyboard.up('KeyE'); await gwait(0.1); };
const holdE = async (sec) => { await page.keyboard.down('KeyE'); await gwait(sec); await page.keyboard.up('KeyE'); await gwait(0.1); };
const use = async (label, L, idx, how = 'tap', sec = 0) => {
  const spot = await ev(({ L, idx }) => __G.reach(__G.interact.items[idx], L), { L, idx });
  if (!spot) return must(false, 'reach ' + label + ' ' + idx);
  await gwait(0.05);
  const tgt = await ev((idx) => __G.interact.target === __G.interact.items[idx], idx);
  if (!tgt) return must(false, 'target lost ' + label);
  if (how === 'tap') await tapE(); else await holdE(sec);
  console.log('used', label, JSON.stringify(spot.map((v) => +v.toFixed(2))));
  return true;
};
// ---------------- 19 ----------------
const Y19 = 8;
const doorI = await ev(() => { const d = __G.world.floors.get(2).doors.find((x) => x.name === 'haverly'); return __G.itemNear(2, d.mid.x, 9, d.mid.z); });
const [drawerI, keyI, conI] = await ev(() => { const dI = __G.itemNear(2, 41.5, 8.6, 2.2); const kI = __G.itemNear(2, 41.6, 8.7, 2.5, (it) => it !== __G.interact.items[dI]); return [dI, kI, __G.itemNear(2, 42.4, 9, 2.5, (it) => it !== __G.interact.items[dI] && it !== __G.interact.items[kI])]; });
console.log('drawer/key/console', drawerI, keyI, conI);
console.log('haverly door item', doorI);
await use('knock', 2, doorI);
console.log(' after knock', JSON.stringify(await ev(() => { const d = __G.world.floors.get(2).doors.find((x) => x.name === 'haverly'); return { open: d.isOpen, pend: __G.director.pending && +__G.director.pending.t.toFixed(1) }; })));
await shot('e_knock');
await ev(() => { __G.director.pending = null; });
const btnI = await ev(() => __G.itemNear(2, 44.5, 8.64, 10.35));
await use('release button', 2, btnI);
await gwait(1.8); await shot('e_kneel');
await gwait(2.5);
console.log(' after release', JSON.stringify(await ev(() => { const d = __G.world.floors.get(2).doors.find((x) => x.name === 'haverly'); return { open: d.isOpen, amt: +d.openAmt.toFixed(2), lock: !!d.lock }; })));
await shot('e_dooropen');
await use('drawer', 2, drawerI);
await gwait(0.6);
await ev((i) => { const P = __G.interact.items[i].pos(); __G.game.aim(P.x, P.y, P.z); }, keyI);
await use('bmu key', 2, keyI);
await shot('e_key');
await gwait(0.8);
must(await ev(() => __G.has('bmukey')), 'the roof key in hand');
await use('console login', 2, conI); await gwait(3.0); await shot('e_console');
await use('console dash', 2, conI); await gwait(0.4);
console.log(' console state ok');
if (INDEX_OFF) {
  await use('console confirm', 2, conI); await gwait(1.5);
  must(await ev(() => __G.flag('indexOff')), 'scoring turned off');
  await shot('e_consoleoff');
  await gwait(5);
  console.log(' after indexOff', JSON.stringify(await ev(() => ({ st: __G.monster.state, log: __G.log.slice(-3) }))));
  await ev(() => __G.monster.vanish());
}
// ---------------- roof ----------------
await ev(() => { __G.director.pending = null; });
const ksI = await ev(() => __G.itemNear(3, 38.1, 13.1, 3.1));
const slI = await ev(() => __G.itemNear(3, 38.08, 13.05, 3.33));
const gateI = await ev(() => __G.itemNear(3, 40.0, 13, 0.7));
const boardI = await ev(() => __G.itemNear(3, 39.5, 12.7, -0.25));
console.log('roof items', ksI, slI, gateI, boardI);
await use('key switch', 3, ksI);
await gwait(1.5);
// swinging it out is worked by hand (levels/bmuctl.js): hold to lift, let go, hold to swing it, let it settle, hold to lower.
// Real presses of the space bar, going by what the thing itself is doing
must(!(await ev(() => { const g = __G.interact.items.find((q) => q.platform); return __G.roofST.deployed || !g; })), 'still in when you come to it');
await use('slew', 3, slI); await gwait(0.6);
must(await ev(() => !!__G.atWork), 'at the controls');
{ let on = 0, was = 0; const t9 = await ev(() => __G.t);
  for (let i = 0; i < 9000; i++) {
    const [s, w, a, dep, trip, t] = await ev(() => { const R = __G.roofST; return [R.s, R.w, Math.hypot(R.q, R.qv / 2.4), R.deployed, R.trip, __G.t]; }); if (dep || t - t9 > 90) break;
    const k = trip ? 0 : s < 1.5 ? 1 : s < 6.5 ? (s < 4.5 || w < 0.12 ? 2 : 0) : a < 0.08 || s > 6.6 ? 3 : 0; was = on; on = k;
    if (on !== was) { await page.keyboard.up('Space'); if (on) { await gwait(0.1); await page.keyboard.down('Space'); } } await new Promise((q) => setTimeout(q, 12));
  }
  await page.keyboard.up('Space'); must(await ev(() => __G.roofST.deployed), `swung out by hand, ${(await ev(() => __G.t) - t9).toFixed(0)} s`); await gwait(1.6); must(await ev(() => !__G.atWork), 'and off the controls again');
}
await shot('e_slewed');
await use('gate', 3, gateI); await gwait(2); // it takes 1.5 s to swing round, and only then can you board
const tKey = await ev(() => __G.t);
await use('board', 3, boardI); await gwait(3.2);
console.log(' boarded', JSON.stringify(await ev(() => ({ zone: __G.player.zone && __G.player.zone.kind, fin: __G.director.finale, mon: __G.monster.state, log: __G.log.slice(-4) }))));
await shot('e_aboard');
must(await ev(() => __G.player.zone && __G.player.zone.kind === 'gondola'), 'standing on the platform');
// ride down: hold the lower button
const downI = await ev(() => { const its = __G.interact.items.filter((it) => it.hold === 9999 && it.anyLevel && it.radius === 0.045); return its.map((it) => __G.interact.items.indexOf(it)); });
console.log('pendant items', downI);
const pressDown = async (sec) => {
  await ev((i) => { const it = __G.interact.items[i]; const P = it.pos(); __G.game.aim(P.x, P.y, P.z); }, downI[0]);
  await gwait(0.05);
  const ok = await ev((i) => __G.interact.target === __G.interact.items[i], downI[0]);
  if (!ok) { console.log('FAIL pendant not targeted'); return; }
  await holdE(sec);
};
let shots = 0;
for (let k = 0; k < 80; k++) {
  await ev((i) => { const it = __G.interact.items[i]; const P = it.pos(); __G.game.aim(P.x, P.y, P.z); }, downI[0]);
  await page.keyboard.down('KeyE');
  await gwait(1.0);
  const r = await ev(() => { const m = __G.monster, F = m.fin; const p = __G.player; return { py: +p.pos.y.toFixed(1), st: m.state, act: m.active, vis: m.body.root.visible, beat: F && F.i, mpos: m.active ? [+m.pos.x.toFixed(1), +m.pos.y.toFixed(1), +m.pos.z.toFixed(1)] : null }; });
  if (k % 3 === 0 || r.vis) console.log(' ride', k, JSON.stringify(r));
  if (r.vis && shots < 4) {
    await page.keyboard.up('KeyE');
    // look at it through the glass
    await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y, f.z); });
    await gwait(0.1); await shot('e_beat' + shots++); await gwait(0.3);
    continue;
  }
  if (r.py < 0.2) break;
}
await page.keyboard.up('KeyE');
await gwait(1.0);
console.log(' landed', JSON.stringify(await ev(() => ({ py: __G.player.pos.y, mon: __G.monster.state, vis: __G.monster.body.root.visible, mpos: __G.monster.pos }))));
await ev(() => { const P = __G.monster.body.headWorld(); __G.game.aim(P.x, P.y, P.z); }); await gwait(0.6); await shot('e_lobby');
must(await ev(() => __G.player.pos.y < 1), 'at the bottom');
const offI = await ev(() => __G.interact.items.findIndex((it) => it.anyLevel && it.radius === 0.55));
await ev((i) => { const P = __G.interact.items[i].pos(); __G.game.aim(P.x, P.y, P.z); }, offI);
await gwait(0.05);
await tapE(); await gwait(3);
console.log(' stepped off', JSON.stringify(await ev(() => ({ pos: __G.player.pos, zone: __G.player.zone && __G.player.zone.kind, st: __G.state }))));
must(await ev(() => __G.player.zone && __G.player.zone.kind === 'outside'), 'off the platform, in the street');
await shot('e_street');
// walk away from the building
await ev(() => { __G.player.yaw = 0; __G.player.pitch = 0; });
// (a knee-high planter stands straight ahead: along the front of it first, then past its end)
await page.keyboard.down('KeyA');
for (let k = 0; k < 12; k++) { await gwait(0.4); if (await ev(() => __G.player.pos.x < 37)) break; }
await page.keyboard.up('KeyA');
await page.keyboard.down('KeyW');
let took = 0;
for (let k = 0; k < 20; k++) { await gwait(1); took++; const s = await ev(() => ({ x: +__G.player.pos.x.toFixed(1), z: +__G.player.pos.z.toFixed(1), st: __G.state })); if (k % 3 === 0) console.log(' walk', JSON.stringify(s)); if (s.st === 'end') break; }
await page.keyboard.up('KeyW');
await new Promise((q) => setTimeout(q, 4000));
must(took < 20, 'the ending came from walking away, ' + took + ' s on');
console.log(' end', JSON.stringify(await ev(() => ({ st: __G.state, text: document.getElementById('endText').innerText }))));
must(await ev(() => __G.state === 'end' && document.getElementById('endText').innerText.trim().length > 20), 'the ending is on the screen');
await shot('e_end');
await close();
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0);
