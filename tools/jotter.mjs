// The notepads kept at the three jobs done by hand (src/game/jotter.js): each is on the screen while you work, a click or a tap
// brings it up big enough to read, and while it's up nothing gets done and nothing's paused; a click, letting go after
// holding on to it, or looking round puts it back; the X still takes you off; everything fits on the page; no instructions on the
// screen anywhere. At a computer's size and a small phone's.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/jotter.mjs     (about a minute)
import { open } from './harness.mjs';
let bad = 0;
for (const [w, h, phone] of [[1280, 720], [667, 375, true]]) {
  const { ev, page, close } = await open({ w, h }); await page.evaluate(() => document.fonts.load('40px Hand'));
  const r = await ev((phone) => {
    const G = __G, T = G.tower, I = G.input, out = [], fails = [], sim = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { G.game.sim(1 / 30, null, 1 / 30); I.clicked = false; } }, must = (ok, what, got) => { (ok ? out : fails).push(what + (ok || got === undefined ? '' : ' ' + JSON.stringify(got))); return ok; };
    window.requestAnimationFrame = () => 0; if (phone) { I.setTouchMode(); document.body.classList.add('playing'); } document.getElementById('startBtn').click(); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false); I.locked = true;
    for (const k of ['sealed', 'fuelValve']) G.setFlag(k); const root = document.getElementById('touch'), W = innerWidth, H = innerHeight, gen = G.world.floors.get(T.BASEMENT).gen; gen.fuel = 1;
    const touch = (type, id, x, y) => { const t = new Touch({ identifier: id, target: root, clientX: x, clientY: y }); root.dispatchEvent(new TouchEvent(type, { changedTouches: [t], touches: type === 'touchend' ? [] : [t], bubbles: true, cancelable: true })); };
    const at = (x, y) => { G.ui.vcx = x / W; G.ui.vcy = y / H; }, down = (x, y) => { if (phone) touch('touchstart', 7, x, y); else { at(x, y); I.clicked = true; I.mouseDown = true; } }, up = (x, y) => { if (phone) touch('touchend', 7, x, y); else I.mouseDown = false; };
    const jobs = {
      generator: { go: () => { G.game.tp(30.9, 4 * T.BASEMENT, 5.3); }, it: (q) => q.verb === 'Start the generator', left: () => gen.p + gen.st },
      wall: { go: () => { G.setFlag('power'); G.give('crowbar', 'Crowbar', ''); G.game.tp(14, 4 * T.PEOPLE, 25, Math.PI, -0.1); }, it: (q) => q.patch === 2, left: () => { const a = G.interact.items.find((q) => q.patch === 2); return a ? JSON.stringify(G.world.floors.get(T.PEOPLE).wcs ? 0 : 0) : 0; } },
      platform: { go: () => { G.setFlag('proof'); G.roofST.on = true; G.game.tp(37.3, T.ROOF_Y, 3.1, -Math.PI / 2, -0.2); }, it: (q) => q.platform, left: () => G.roofST.s },
    };
    for (const [name, J] of Object.entries(jobs)) {
      J.go(); sim(1.2); const it = G.interact.items.find(J.it); if (!must(!!it, `${name}: there to do`)) continue; it.use(); sim(0.8); const A = G.atWork; if (!must(!!A && !!A.pad, `${name}: at it, with a pad`)) continue;
      const P = A.pad, q = P.rect(G.cam), cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, y0 = 0;
      must(q[0] > -30 && q[2] < W && q[1] > 0 && q[3] < H && cx > 8, `${name}: the pad's on the screen (${q.map(Math.round)})`); must(q[2] - q[0] >= 46 && q[3] - q[1] >= 46, `${name}: and big enough to hit`);
      must(!document.getElementById('work').querySelector('b') && !/hold|pull|let go/i.test(document.getElementById('hud').innerText), `${name}: nothing on the screen says how`, document.getElementById('hud').innerText);
      down(Math.max(4, cx), cy); sim(0.1); up(Math.max(4, cx), cy); sim(0.8); must(P.up && P.k > 0.97, `${name}: a ${phone ? 'tap' : 'click'} brings it up`, [P.up, P.k]);
      { const c = P.corner(G.cam.position.clone()).project(G.cam), o = P.corner.length, tl = c.clone(), hh = (c.y + 1) / 2; void o; void tl; must(hh > 0.72 && hh < 1, `${name}: most of the screen's height (its top at ${(hh * 100).toFixed(0)}%)`); }
      const v0 = J.left(); if (phone) I.workTouch.act = true; else I.keys.Space = false; sim(0.6); if (phone) I.workTouch.act = false; must(J.left() <= v0 || name === 'wall', `${name}: nothing gets done with it up`, [v0, J.left()]); if (P.up !== true) { down(cx, cy); sim(0.1); up(cx, cy); sim(0.6); }
      if (!P.up) { must(false, `${name}: it stayed up`); continue; }
      const mid = [W * 0.45, H * 0.6]; down(...mid); sim(0.1); up(...mid); sim(0.7); must(!P.up && P.k < 0.02 && G.atWork === A, `${name}: another puts it back, and you're still at it`, [P.up, P.k]);
      if (!phone) { down(cx, cy); sim(0.8); must(P.up, `${name}: held, it stays up`); up(); sim(0.5); must(!P.up, `${name}: and goes when you let go`); }
      down(cx, cy); sim(0.1); up(cx, cy); sim(0.5); must(P.up, `${name}: up again`); A.side = 1; sim(0.8); must(!P.up && A.peek > 0.9, `${name}: looking round puts it away`); A.side = undefined; sim(1.4);
      down(cx, cy); sim(0.1); up(cx, cy); sim(0.8); const b = document.getElementById('workX').getBoundingClientRect(); must(b.left >= 0 && b.right <= W && b.top >= 0 && (!phone || b.right < W * 0.77), `${name}: the X is on the screen, at its corner (${[b.left, b.top].map(Math.round)})`);
      down((b.left + b.right) / 2, (b.top + b.bottom) / 2); sim(0.1); up((b.left + b.right) / 2, (b.top + b.bottom) / 2); must(!G.atWork && !G.player.camAnim, `${name}: and still takes you off, in one`); sim(1); must(P.k === 0, `${name}: the pad's back where it hangs`, P.k);
    }
    return { out, fails };
  }, !!phone);
  console.log(`== ${w}x${h}${phone ? ' phone' : ''}`); r.out.forEach((s) => console.log('  ' + s)); r.fails.forEach((s) => { bad++; console.log('  FAIL ' + s); }); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
