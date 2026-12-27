// The lit corner office seen from the grounds: on at the start and on the title, out once as you walk up (whichever way you
// come), out for good, never on again with the power, and out by the time you're indoors if you never looked.
//   NO_DRAW=1 node tools/litwindow.mjs
import { open } from './harness.mjs'; process.env.NO_TREES = '1';
const h = await open({ w: 874, h: 402 }); const { ev } = h;
await ev(() => { const G = __G; window.requestAnimationFrame = () => 0; G.saves = false; G.game.startHeadless(); G.monster.reset(); G.monster.active = false; G.director.canHunt = () => false; G.partner.enable(false);
  window.__fresh = () => { delete G.flags.lampOut; G.game.sim(1 / 30, () => G.world.updateVisibility()); };
  window.__vis = () => [G.world.ext.room.visible, [...G.world.ext.plugs].map(([m, L]) => L + ':' + m.visible).join()].join(' ');
  window.__walk = (pts, look) => { const p = G.player; let k = 1; p.setPose(pts[0][0], G.world.ext.zone.ground ? p.pos.y : 0, pts[0][1], 0); G.game.tp(pts[0][0], 0, pts[0][1], 0); __fresh(); const lit0 = !G.flag('lampOut'); let t = 0;
    while (k < pts.length && t < 90) { const [x, z] = pts[k], dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.6) { k++; continue; } const yaw = look === undefined ? Math.atan2(-dx, -dz) : look; p.yaw = yaw; p.pitch = 0.05; G.input.keys = look === undefined ? { KeyW: true } : {}; if (look !== undefined) p.setPose(p.pos.x + dx / Math.hypot(dx, dz) * 0.06, p.pos.y, p.pos.z + dz / Math.hypot(dx, dz) * 0.06, look); G.game.sim(1 / 30, () => G.world.updateVisibility()); t += 1 / 30; if (G.flag('lampOut')) break; }
    G.input.keys = {}; const out = G.flag('lampOut'), v = G.cam.position.clone().set(39.5, 9.7, 0.4).project(G.cam); return { lit0, out, at: [p.pos.x.toFixed(1), p.pos.z.toFixed(1)], zone: p.zone.kind, m: Math.hypot(39.5 - p.pos.x, 0.4 - p.pos.z).toFixed(1), screen: [v.x.toFixed(2), v.y.toFixed(2)], vis: __vis(), t: t.toFixed(1) }; };
});
const S = (n, v, ok) => console.log(ok === undefined ? '      ' : ok ? '  ok  ' : 'FAIL  ', n, JSON.stringify(v));
let v = await ev(() => { __fresh(); return __vis(); }); S('on at the start, the dark panes out of the way', v, v === 'true 1:true,2:false,room:false');
for (const [n, pts] of [['to the front doors', [[27.5, -41], [27, -28], [24.5, -12], [24, -2]]], ['to the ramp', [[27.5, -41], [27, -27], [40, -25.5], [50, -14], [51, 6], [51, 14]]], ['by the far side', [[62, -30], [60, -10], [58, 6], [51, 14]]]]) { v = await ev((p) => __walk(p), pts); S('walking up ' + n + ': it goes out, on your screen', v, v.lit0 && v.out && Math.abs(v.screen[0]) < 1 && Math.abs(v.screen[1]) < 1); }
v = await ev(() => { __G.game.sim(1, () => __G.world.updateVisibility()); return __vis(); }); S('then dark panes like the rest', v, v === 'false 1:true,2:true,room:true');
v = await ev(() => __walk([[45, -24], [51, -10], [51, 16]], 0)); S('never looking: still on', v.at, !v.out);
v = await ev(() => { __G.game.tp(44, -4, 26, 0); __G.game.sim(0.1); return [__G.player.zone.kind, __G.flag('lampOut')]; }); S('indoors: out', v, v[1]);
v = await ev(() => { __G.game.powerOn(); __G.game.sim(3, () => __G.world.updateVisibility()); return [__G.flag('lampOut'), __G.world.ext.room.visible]; }); S('the power on: still out', v, v[0] && !v[1]);
await h.close(); process.exit();
