// Two small checks: the talk wheel can be cancelled (back to the middle, right-click, Esc) and pausing freezes
// the world (the clock, light flicker). usage: npm run dev && CHROME_PATH=... node tools/pausewheel.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 960, h: 540 });
const r = await ev(() => {
  const G = __G, I = G.input, pa = G.partner, fails = [], rows = [];
  G.game.startHeadless(); G.game.powerOn(); G.monster.active = false; G.director.cool = 1e9; pa.enable(true);
  const f = G.world.floors.get(1), w = f.grid.nearestWalkable(30, 20, 6); G.game.tp((w[0] + 0.5) * 0.2, f.y, (w[1] + 0.5) * 0.2, 0); pa.place((w[0] + 0.5) * 0.2 + 1, f.y, (w[1] + 0.5) * 0.2, 0); // (near enough to hear you)
  const step = (keys, extra = {}) => { I.keys = keys; Object.assign(I, extra); G.game.sim(1 / 30); pa.updateWheel(); I.endFrame(); };
  const cmds = []; const c0 = pa.command.bind(pa); pa.command = (id) => { cmds.push(id); return c0(id); };
  const tries = {
    'let go without moving': () => { pa.openWheel(); step({ KeyT: true }); step({}); },
    'the Cancel slot at the bottom': () => { pa.openWheel(); step({ KeyT: true }, { mdx: 0, mdy: 90 }); step({}); },
    'right then left through the middle (should pick the left one)': () => { pa.openWheel(); step({ KeyT: true }, { mdx: 90, mdy: 0 }); step({ KeyT: true }, { mdx: -100, mdy: 0 }); step({ KeyT: true }, { mdx: -80, mdy: 0 }); rows.push('  passing the middle, sel ' + pa.wheelSel); step({}); },
    'right-click': () => { pa.openWheel(); step({ KeyT: true }, { mdx: 80 }); step({ KeyT: true }, { rclicked: true }); },
    'Esc': () => { pa.openWheel(); step({ KeyT: true }, { mdx: 80 }); I.pressed.Escape = true; step({ KeyT: true }); },
    'picking one (should pick)': () => { pa.openWheel(); step({ KeyT: true }, { mdx: 80 }); step({}); },
  };
  for (const [name, fn] of Object.entries(tries)) {
    cmds.length = 0; fn();
    rows.push(`wheel, ${name}: open ${pa.wheelOpen}, said ${cmds.join(',') || 'nothing'}`);
    if (pa.wheelOpen) fails.push(`the wheel stayed open (${name})`);
    const picks = name.includes('should pick');
    if (picks ? !cmds.length : cmds.length) fails.push(`wrong result for ${name}`);
    if (name.includes('left one') && cmds[0] !== 'talk') fails.push(`the swipe to the left picked ${cmds[0]}, not Talk`);
  }
  // pause: the clock and the lights stand still
  const lights = []; G.scene.traverse((o) => { if (o.isLight && o.visible) lights.push(o); });
  G.game.paused = true; const t0 = G.t, before = lights.map((l) => l.intensity);
  for (let i = 0; i < 40; i++) G.game.frame(1 / 30);
  const changed = lights.filter((l, i) => Math.abs(l.intensity - before[i]) > 1e-6).length;
  rows.push(`paused for 40 frames: clock moved ${(G.t - t0).toFixed(3)} s, ${changed} of ${lights.length} lights changed`);
  if (G.t !== t0) fails.push('the clock ran while paused');
  if (changed) fails.push(`${changed} lights kept changing while paused`);
  G.game.paused = false;
  return { rows, fails };
});
r.rows.forEach((s) => console.log('  ' + s));
console.log(r.fails.length ? 'FAIL\n- ' + r.fails.join('\n- ') : 'ok');
await close();
