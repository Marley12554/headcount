// The notepads kept at the three jobs done by hand (src/game/jotter.js): each is on the screen while you work, a click or a tap
// brings it up big enough to read, and while it's up nothing gets done and nothing's paused; a click, letting go after
// holding on to it, or looking round puts it back; the X still takes you off; everything fits on the page; no instructions on the
// screen anywhere. At a computer's size and a small phone's.
// usage: npm run dev && CHROME_PATH=... NO_DRAW=1 node tools/jotter.mjs [sizes]     (about a minute; sizes: a dozen more screens)
import { open } from './harness.mjs';
let bad = 0;
const all = process.argv.includes('sizes'); for (const [w, h, phone] of all ? [[1600, 900], [2560, 1440], [3440, 1440], [1366, 768], [1024, 768], [900, 900], [1280, 600], [956, 440, true], [874, 402, true], [844, 390, true], [812, 375, true], [1024, 768, true]] : [[1280, 720], [667, 375, true]]) {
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
      const box = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, xw = box('workX');
      down(Math.max(4, cx), cy); sim(0.1); up(Math.max(4, cx), cy); sim(0.8); must(P.up && P.k > 0.97, `${name}: a ${phone ? 'tap' : 'click'} brings it up`, [P.up, P.k]);
      // where it is on the screen, held up, with what holds it: clear of the X and the task, and the X hasn't stirred
      const now = () => { const [a, b] = P.size, r = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = P.group.localToWorld(G.cam.position.clone().set(x * (a / 2 + P.out[0]), y * b / 2 + (y > 0 ? P.out[1] : 0), 0)).project(G.cam), sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H; r[0] = Math.min(r[0], sx); r[1] = Math.min(r[1], sy); r[2] = Math.max(r[2], sx); r[3] = Math.max(r[3], sy); } return r.map(Math.round); };
      { const r = now(), xb = box('workX'), tk = document.getElementById('task'), t = [tk.offsetLeft, tk.offsetTop, tk.offsetLeft + tk.offsetWidth, tk.offsetTop + tk.offsetHeight], apart = (a, b) => Math.max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3]);
        must(Math.hypot(xb[0] - xw[0], xb[1] - xw[1]) < 2, `${name}: the X is where it was`, [xw, xb]); must(apart(r, xb) >= 5, `${name}: the page doesn't touch the X (${apart(r, xb).toFixed(0)} px)`, [r, xb]); must(apart(r, t) >= 4, `${name}: nor the task (${apart(r, t).toFixed(0)} px)`, [r, t]);
        must(r[0] >= 0 && r[1] >= 0 && r[2] <= W && r[3] <= H, `${name}: all of it on the screen (${r})`); must((r[2] - r[0]) / W > 0.36 || (r[3] - r[1]) / H > 0.6, `${name}: and big enough to read: ${r[2] - r[0]} by ${r[3] - r[1]} px`); }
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
