// Getting the platform out over the edge by hand (src/levels/bmuctl.js): careful, careless, hammering at it, stopping half way,
// with a thumb. However it's done it gets there, and being careful is quieter.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/roofwork.mjs    (about 40 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 874, h: 402 });
const r = await ev(() => {
  const G = __G, T = G.tower, R = G.roofST, I = G.input, out = [], fails = [], ok = (c, s) => { (c ? out : fails).push(s); }, sim = (s) => G.game.sim(s); window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.state = 'play';
  G.monster.reset(); G.monster.update = () => {}; G.director.update = () => {}; G.director.onEvent = () => {}; if (G.partner) G.partner.enable(false); for (const k of ['power', 'sealed', 'proof']) G.setFlag(k); G.game.playT = 50; R.on = true;
  const it = G.interact.items.find((q) => q.platform), amp = () => Math.hypot(R.q, R.qv / 2.4); let loud = []; const N = G.noise; G.noise = function (x, y, z, r2) { loud.push(r2); return N.apply(this, arguments); };
  const begin = (s = 0) => { if (R.ctl.open) R.ctl.leave(); Object.assign(R, { s, deployed: false, w: 0, q: 0, qv: 0, trip: false }); G.game.tp(37.3, T.ROOF_Y, 3.1, -Math.PI / 2, -0.1); sim(0.2); it.use(); R.ctl.side = 0; R.ctl.hand = false; sim(0.6); loud = []; };
  const run = (hand, max = 90) => { let t = 0, most = 0; while (t < max && !R.deployed) { R.ctl.hand = hand(t); sim(1 / 30); t += 1 / 30; most = Math.max(most, Math.abs(R.q)); } R.ctl.hand = false; return { t, most, bangs: loud.filter((q) => q > 36).length }; };
  // let go in between, as you do when it says so
  const tidy = (want) => { let was = 0; return () => { const w = want(); if (w !== was) { was = w; return false; } return w > 0; }; };
  begin(); const good = run(tidy(() => (R.s < 1.5 ? 1 : R.s < 6.5 ? (R.s < 4.5 || (R.w < 0.12 && true) ? 2 : 0) : amp() < 0.08 || R.s > 6.6 ? 3 : 0))); ok(R.deployed && good.t < 18 && !good.bangs, `careful: out in ${good.t.toFixed(1)} s, swinging ${(good.most * 57).toFixed(0)} degrees at most, nothing hit`);
  sim(2); ok(!R.ctl.open, 'and you\'re let go');
  begin(); const mean = run(tidy(() => (R.s < 1.5 ? 1 : R.s < 6.5 ? 2 : amp() < 0.08 || R.s > 6.6 ? 3 : 0))); ok(R.deployed && mean.t < 30 && mean.bangs, `flat out into the stop, then waiting: ${mean.t.toFixed(1)} s, ${(mean.most * 57).toFixed(0)} degrees, and a bang`);
  begin(); const rush = run((t) => t % 1.5 < 1.35); ok(R.deployed && rush.t < 50 && rush.bangs, `never waiting: ${rush.t.toFixed(1)} s, and ${rush.bangs} bang${rush.bangs > 1 ? 's' : ''}`);
  begin(); const mash = run((t) => t % 0.5 < 0.25); ok(R.deployed && mash.t < 60, `hammering at it: ${mash.t.toFixed(1)} s`);
  // stopping half way
  begin(); { const h = tidy(() => (R.s < 1.5 ? 1 : 2)); for (let t = 0; t < 9 && R.s < 3.5; t += 1 / 30) { R.ctl.hand = h(); sim(1 / 30); } } R.ctl.hand = undefined; R.ctl.side = undefined; const s0 = R.s, w0 = R.w; R.ctl.leave(); sim(1.5); ok(w0 > 0.3 && !R.w && R.s < s0 + 0.6 && !R.slewing, `step off with it moving: the brake holds it (${s0.toFixed(1)} to ${R.s.toFixed(1)})`); const s1 = R.s; sim(8); ok(R.s === s1, 'and it stays there');
  const sv = JSON.parse(JSON.stringify(G.Save.now())); ok(JSON.stringify(sv).includes(`"s":${R.s}`), 'half way is in the saved run');
  it.use(); sim(0.7); R.ctl.side = 1; R.ctl.hand = true; const s2 = R.s; sim(1.5); ok(R.s === s2, 'the lever does nothing while you look round'); R.ctl.side = 0; R.ctl.hand = false; sim(1);
  // a thumb
  I.setTouchMode(); R.ctl.side = R.ctl.hand = undefined; const th = (on) => { I.workIds.clear(); if (on) I.workIds.set(1, 'act'); I.workHeld(); }; const h = tidy(() => (R.s < 6.5 ? (R.s < 4.5 || (R.w < 0.12 && true) ? 2 : 0) : amp() < 0.08 || R.s > 6.6 ? 3 : 0)); let t = 0; for (; t < 40 && !R.deployed; t += 1 / 30) { th(h()); sim(1 / 30); } th(false); ok(R.deployed, `a thumb does it, from half way: ${t.toFixed(1)} s${R.deployed ? '' : ' ' + JSON.stringify({ s: R.s, w: R.w, amp: amp(), trip: R.trip, open: R.ctl.open, touch: I.workTouch, ids: [...I.workIds], peek: R.ctl.peek, inv: G.ui.invOpen, st: G.state })}`); sim(2);
  // and on to it
  R.gateOpen = true; R.gateMesh.rotation.y = -3.08; G.game.tp(39.5, T.ROOF_Y, 1.3, 0); sim(0.2); const b = G.interact.items.find((q) => q.pos && q.pos.x === 39.5 && q.radius === 0.6 && q.enabled && q.enabled()); ok(!!b, 'it can be boarded'); if (b) { b.use(); sim(3); ok(R.riding && Math.abs(G.player.pos.y - T.ROOF_Y) < 0.1, 'and you\'re standing on it'); }
  return { out, fails };
});
r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => console.log('  FAIL ' + s)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
