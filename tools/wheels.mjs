// Clyde's wheels by touch: a tap on a wedge, a slide from the middle onto one, and a tap on Cancel
//   npm run dev && CHROME_PATH=... node tools/wheels.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 844, h: 390 });
const r = await ev(() => {
  const G = __G, out = []; G.game.startHeadless(); G.state = 'play'; G.input.touchMode = true; document.body.classList.add('touch');
  G.game.tp(16, 12, 25.25, -Math.PI / 2, 0); const pa = G.partner; pa.enable(true); pa.place(15, 12, 25.6, -Math.PI / 2);
  const cmds = []; const c0 = pa.command.bind(pa); pa.command = (id) => { cmds.push(id); return c0(id); };
  const fire = (type, x, y, id = 7) => { const t = document.elementFromPoint(x, y) || document.body; t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })); };
  const centre = (g) => { const b = g.querySelector('.w').getBoundingClientRect(); const t = g.querySelector('text').getBoundingClientRect(); return [t.x + t.width / 2, t.y + t.height / 2]; };
  for (const [key, want] of [['T', 'wait'], ['T', 'follow'], ['Q', 'search']]) {
    pa.openWheel(key); const W = pa.wheel, i = W.items.findIndex((w) => w.id === want);
    const [x, y] = centre(W.opts[i]); fire('pointerdown', x, y); fire('pointerup', x, y);
    out.push(`${key} tap on ${want}: wheel ${pa.wheelOpen ? 'open' : 'shut'}, said ${cmds[cmds.length - 1]}`);
  }
  // a slide from the middle onto a choice, and a tap on Cancel
  pa.openWheel('T'); { const W = pa.wheel, i = W.items.findIndex((w) => w.id === 'hide'); const [x, y] = centre(W.opts[i]); const cx = innerWidth / 2, cy = innerHeight / 2; fire('pointerdown', cx, cy); for (let k = 1; k <= 5; k++) fire('pointermove', cx + (x - cx) * k / 5, cy + (y - cy) * k / 5); fire('pointerup', x, y); out.push(`slide onto hide: said ${cmds[cmds.length - 1]}, wheel ${pa.wheelOpen ? 'open' : 'shut'}`); }
  const n0 = cmds.length; pa.openWheel('T'); { const [x, y] = centre(pa.wheel.cancel); fire('pointerdown', x, y); fire('pointerup', x, y); out.push(`tap Cancel: wheel ${pa.wheelOpen ? 'open' : 'shut'}, new orders ${cmds.length - n0}`); }
  return out;
});
r.forEach((x) => console.log('  ' + x));
const bad = r.filter((x) => (/tap on (\w+): wheel shut, said (\w+)/.exec(x) || [0, 1, 1]).slice(1).reduce((a, b) => a !== b) || /wheel open/.test(x) || (/slide onto hide/.test(x) && !/said hide/.test(x)) || (/Cancel/.test(x) && !/new orders 0/.test(x)));
console.log(bad.length ? 'FAIL\n- ' + bad.join('\n- ') : 'ok');
await close();
