// What you say when the next thing to do changes (src/game/goals.js): walks a run's states in order and checks each line
// comes, once, after what sets it off (none says how a thing's done, or where it is: 'null' is a step where nothing's said); that a line whose moment has passed is dropped; and that a note open holds it back.
// usage: npm run dev && CHROME_PATH=... node tools/goals.mjs      (about 40 s)
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(() => {
  const G = __G, out = [], fails = [], T = G.tower; G.game.startHeadless(); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false); G.director.canHunt = () => false;
  const text = () => { const e = document.querySelector('#youtalk span'); return e ? e.textContent : ''; };
  let prev = text(); const run = (sec) => { const got = []; for (let t = 0; t < sec; t += 0.25) { G.game.sim(0.25, () => {}); const n = text(); if (n !== prev) { got.push(n); prev = n; } } return got; };
  const step = (name, set, want, sec = 9) => { set(); const got = run(sec); out.push(`${name}: ${got.join(' | ') || '(nothing)'}`);
    if (want === null ? got.length : !got.some((g) => g.includes(want))) fails.push(`${name}: wanted ${want === null ? 'nothing' : '"' + want + '"'}, got ${JSON.stringify(got)}`); };
  const at = (L, x, z) => G.game.tp(x, L * 4, z);
  const B = T.BASEMENT, P = T.PEOPLE, X = T.EXEC, R = T.ROOF;
  run(3);
  step('shut in', () => { at(B, 40, 31); G.setFlag('sealed'); }, 'locked in');
  step('no fuel', () => G.setFlag('noFuel'), 'not getting any fuel');
  step('not primed', () => { G.setFlag('fuelValve'); G.setFlag('noPrime'); }, 'have fuel now' /* (the card on the panel says how) */);
  step('power', () => G.game.powerOn(), null);
  step('which floor', () => { G.readNote('g_memo'); G.ui.closeNote(); }, 'Floor 2');
  step('lift', () => G.setFlag('liftReset'), 'The elevator works');
  step('people floor', () => at(P, 24, 10.5), null, 8);
  step('the walled rooms', () => at(P, 14.5, 25), null, 6);
  step('crowbar', () => G.give('crowbar', 'Crowbar', ''), null, 6);
  step('blue card', () => G.give('card2', 'Blue access card', ''), 'badge');
  G.ui.openNote({ style: 'print', html: 'x' }); step('proof, still reading', () => G.setFlag('proof'), null, 3); G.ui.closeNote();
  step('proof', () => {}, 'This is the proof', 4);
  step('up', () => {}, 'another way', 9);
  step('exec floor', () => at(X, 24, 10.5), null, 8);
  step('knock', () => G.setFlag('execKnock'), 'not answering', 6);
  step('green key', () => G.give('bmukey', 'Green BMU key', ''), 'a door key', 6);
  step('roof, with everything', () => at(R, 34, 20), null, 8);
  const once = Object.keys(G.flags).filter((k) => k.startsWith('say.')).length; out.push(once + ' lines used up');
  // a second time round nothing's said again
  step('again', () => at(P, 14.5, 25), null, 8);
  return { out, fails };
});
r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => console.log('  FAIL ' + s)); console.log(r.fails.length ? `${r.fails.length} FAILED` : 'all ok');
await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(r.fails.length ? 1 : 0);
