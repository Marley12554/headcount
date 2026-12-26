// The task on the screen (src/game/objectives.js), all the way through a run: each comes in by itself, is ticked off by the
// thing it's about, waits while you're reading, and goes before the next; each makes its two sounds once; what's done is in
// the save, and a run put back shows where it was with no sound. And on a phone and a computer, the longest one clears
// everything else on the screen. usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/objectives.mjs   (about 2 minutes; LAYOUT=1: only
// the screens)
import { open } from './harness.mjs';
let bad = 0; const say = (r) => { r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); }); };
if (!process.env.LAYOUT) {
  const { page, ev, close } = await open({ w: 320, h: 180, query: 'save' });
  const run = (again) => ev((again) => {
    const G = __G, T = G.tower, out = [], fails = [], heard = []; window.requestAnimationFrame = () => 0;
    G.audio.play = (n) => { if (/^task/.test(n)) heard.push(n); };
    const el = document.getElementById('task'), now = () => [el.classList.contains('show') && !el.classList.contains('none') ? el.querySelector('b span').textContent.trim() : '', el.classList.contains('done') && !el.classList.contains('none') ? 'done' : ''].join('|');
    const expect = (what, want, snd) => { const n = now(), h = heard.splice(0).join(); out.push(`${what}: ${n} [${h}]`); if (n !== want || h !== snd) fails.push(`${what}: wanted ${want} [${snd}], got ${n} [${h}]`); };
    const quiet = () => { G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.canHunt = () => false; };
    const W = { in: 'Find a way into the building', gen: 'Find and start the generator', lift: 'Take the elevator to floor 2', proof: 'Get into the interview rooms and find the proof', office: "Get into Haverly's office on floor 3 and find a way out", roof: 'Escape from the roof' };
    if (again) { document.getElementById('contBtn').click(); while (G.game.holdT > 0) G.game.sim(1 / 30); quiet(); G.game.sim(0.2); expect('put back', W.proof + '|', ''); G.game.sim(6); expect('and later', W.proof + '|', ''); }
    else {
      document.getElementById('startBtn').click(); quiet(); G.game.settings.partner = false;
      G.game.sim(3); expect('the first moments', '|', ''); G.game.sim(3); expect('first', W.in + '|', 'taskNew');
      const step = (set, a, b) => { set(); G.game.sim(0.8); expect(a + ' done', W[a] + '|done', 'taskDone'); G.game.sim(3.2); if (b) expect(b, W[b] + '|', 'taskNew'); };
      step(() => { G.game.tp(40, T.BASEMENT * 4, 31); G.setFlag('sealed'); }, 'in', 'gen');
      step(() => G.game.powerOn(), 'gen', 'lift'); step(() => G.game.tp(24, T.PEOPLE * 4, 10.5), 'lift', 'proof');
      G.Save.write ? G.Save.write() : 0; G.game.sim(2);
      out.push('saved: ' + Object.keys(JSON.parse(localStorage.getItem('headcount.run') || '{"flags":{}}').flags || {}).filter((k) => k.startsWith('obj.')).join());
      return { out, fails };
    }
    G.ui.openNote({ style: 'print', html: 'x' }); G.setFlag('proof'); G.game.sim(1); expect('proof, still reading', '|', ''); G.ui.closeNote();
    const step = (set, a, b) => { set(); G.game.sim(0.8); expect(a + ' done', W[a] + '|done', 'taskDone'); G.game.sim(3.2); expect(b || 'nothing left', (b ? W[b] : '') + '|', b ? 'taskNew' : ''); };
    step(() => {}, 'proof', 'office'); step(() => G.give('bmukey', 'Green key', ''), 'office', 'roof'); G.take('bmukey'); G.game.sim(0.5); expect('the key used up', W.roof + '|', '');
    step(() => { G.roofST.landed = true; }, 'roof', null);
    return { out, fails };
  }, again);
  say(await run(false));
  await page.evaluate(() => { try { window.dispatchEvent(new Event('pagehide')); } catch (e) { /* ignore */ } });
  await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
  say(await run(true)); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
{
  const { page, ev, close } = await open({ w: 1280, h: 720 });
  await ev(() => { const G = __G; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.game.playT = 50; for (const k of ['in', 'gen', 'lift', 'proof']) G.setFlag('obj.' + k); G.setFlag('sealed'); G.game.sim(0.3); }); // the longest one
  for (const [w, h, touch] of [[1280, 720], [1920, 1080], [667, 375, true], [874, 402, true], [956, 440, true]]) {
    await page.setViewportSize({ width: w, height: h });
    say(await ev(([w, h, touch]) => {
      const out = [], fails = []; if (touch) document.body.classList.add('touch', 'playing', 'partnerOn'); window.dispatchEvent(new Event('resize'));
      const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, el = document.getElementById('task'), a = box(el);
      if (!el.classList.contains('show')) fails.push('not showing');
      if (a[0] < w / 2 || a[2] > w || a[1] < 0) fails.push(`off its corner: ${a.map(Math.round)}`);
      for (const q of [...document.querySelectorAll('.tb, #fps')]) { const s = getComputedStyle(q); if (s.display === 'none' || q.id === 'tbClose') continue; const c = box(q); if (c[2] - c[0] > 0 && a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1]) fails.push(`${w}x${h}: over ${q.id}`); }
      if (!document.fonts.check('20px Hand')) fails.push('no handwriting');
      out.push(`${w}x${h}${touch ? ' phone' : ''}: ${a.map(Math.round).join()}`); return { out, fails };
    }, [w, h, !!touch]));
  }
  await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
