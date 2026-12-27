// pictures of a catch as you'd see it, for looking at: node tools/killpics.mjs out where ang [w h]
import { open } from './harness.mjs';
const [out = '/tmp/kp/a', where = 'hall', ang = '0', w = '844', h = '390'] = process.argv.slice(2);
const { ev, page, close } = await open({ w: +w, h: +h, query: '' });
await ev(([where, ang]) => { window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, B = mo.brain, p = G.player; G.game.startHeadless(); G.partner.enable(false); G.director.cool = 1e9;
  const [L, x, z] = { hall: [0, 12, 20.7], dark: [-1, 30, 12], wall: [-1, 30, 10.8], work: [1, 20, 12] }[where]; G.game.tp(x, L * 4, z, 0, 0); G.flashlight.on = where !== 'dark'; for (let i = 0; i < 20; i++) G.game.sim(1 / 30, () => G.world.updateVisibility());
  const mx = x + Math.sin(ang) * 1.1, mz = z - Math.cos(ang) * 1.1; mo.appear(L, mx, mz, Math.atan2(x - mx, z - mz)); B.where = 'floor'; mo.kill(); }, [where, +ang * Math.PI / 180]);
let last = 0; const info = [];
for (const t of [0.1, 0.3, 0.5, 0.75, 0.95, 1.2]) { const s = await ev((dt) => { for (let q = 0; q < dt - 1e-4; q += 1 / 30) __G.game.sim(1 / 30, () => __G.world.updateVisibility()); __G.game.paused = true; __G.game.frame(1 / 60); const F = __G.flashlight, r = __G.monster.state + ' ' + __G.monster.t.toFixed(2) + ' on ' + F.on + ' bounce ' + F.bounce.intensity.toFixed(2) + ' spot ' + F.spot.intensity.toFixed(1) + ' spill ' + F.spill.intensity.toFixed(1) + ' d ' + F.bounce.position.distanceTo(__G.monster.face).toFixed(2); return r; }, t - last); last = t; info.push(s); await page.screenshot({ path: `${out}-${t}.png`, timeout: 200000 }); await ev(() => { __G.game.paused = false; }); }
console.log(info.join(', ')); await close();
