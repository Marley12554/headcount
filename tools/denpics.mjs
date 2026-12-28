// The thing at the way into the safe room, from outside it and from in there: node tools/denpics.mjs outdir scene cam [w h] [side=hatch|door]
// scenes: safe (you stay in), in (you go back into the opening), beside / behind (you're out there with it), clyde
// cams: you, side, back, top, room, close
import { open } from './harness.mjs';
const [out = '/tmp/dp', scene = 'safe', cam = 'side', w = '480', h = '300'] = process.argv.slice(2), side = process.argv.includes('side=door') ? 1 : 0;
const { ev, page, close } = await open({ w: +w, h: +h }); let seed = +(process.argv.find((a) => a.startsWith('seed=')) || 'seed=1').slice(5);
await ev(([scene, cam, side, seed]) => {
  window.requestAnimationFrame = () => 0; let s = seed; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const G = __G; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed'); G.partner.enable(scene === 'clyde'); G.tune = { ...(G.tune || {}), wakeAt: 0 }; const mo = G.monster, B = mo.brain, p = G.player, C = side ? 29.5 : 35.5, o = side ? -1 : 1; window.P0 = scene === 'close' ? [C - o * 0.45, 29.5] : [C - o * 2.2, 30.0];
  G.game.tp(P0[0], -4, P0[1], Math.atan2(-(C - P0[0]), -(29.5 - P0[1])), 0); G.game.sim(0.3); G.flashlight.on = true; p.lockLook = true;
  mo.appear(-1, C + o * 2.6, 30.4, 0); mo.level = -1; B.where = 'floor'; mo.yaw = Math.atan2(-o, 0); B.setPlan('patrol', 'test', { force: true }); B.k.deafT = 0; B.believe({ who: 'player', where: 'floor', level: -1, x: C + o * 0.5, y: -4, z: 29.5, kind: 'seen', vx: 0, vz: 0 }); B.lastSee = G.t; B.hunt('player', 'test'); B.planT = 2; B.pd.dur = 0.1; mo.body.speed = 5;
  const T = { side: [C + o * 1.0, 1.1, 32.4, C + o * 0.5, 0.7, 29.5], back: [C + o * 3.4, 1.7, 30.6, C, 0.7, 29.5], top: [C + o * 1.2, 2.55, 31.2, C + o * 0.3, 0.4, 29.5], room: [C - o * 2.6, 1.5, 31.2, C, 0.6, 29.5], close: [C - o * 0.9, 0.8, 30.6, C, 0.6, 29.5] }[cam];
  if (T) { const c = G.cam, R = G.renderer, f = R.render.bind(R); R.render = (a, b, t) => { c.position.set(T[0], T[1] - 4, T[2]); c.up.set(0, 1, 0); c.lookAt(T[3], T[4] - 4, T[5]); c.fov = 72; c.near = 0.03; c.updateProjectionMatrix(); c.updateMatrixWorld(); G.ambient.intensity = 1.6; f(a, b, t); }; }
  window.N = 0; window.PHASES = []; window.STEP = (n) => { for (let i = 0; i < n; i++) { N++; const w = B.pd.den; const t = w ? w.ph : '-';
      if (w && ['look', 'claw'].includes(w.ph) && !window.WENT) { window.W0 = window.W0 || G.t; if (G.t - W0 > 0.5) { window.WENT = true; if (scene === 'in') window.GO = [C + o * 0.4, 29.5]; if (scene === 'beside') { G.game.tp(C + o * 1.5, -4, 30.9, 0, 0); } if (scene === 'behind') G.game.tp(C + o * 2.2, -4, 29.6, 0, 0); if (scene === 'clyde') { G.partner.place(C - o * 0.02, -4, 29.5, 0); } } }
      if (window.GO && G.state === 'play') { p.lockLook = false; p.yaw = Math.atan2(-(GO[0] - p.pos.x), -(GO[1] - p.pos.z)); G.input.keys = { KeyW: true, KeyC: true }; p.crouching = true; } else if (cam === 'you' && G.state === 'play') { p.yaw = Math.atan2(-(mo.face.x - p.pos.x), -(mo.face.z - p.pos.z)); p.pitch = Math.atan2(mo.face.y - p.pos.y - p.eye, Math.hypot(mo.face.x - p.pos.x, mo.face.z - p.pos.z)); }
      G.game.sim(1 / 30, () => G.world.updateVisibility());  } return `${t0()} ${mo.state} ${B.plan} ${(B.pd.den || {}).ph} den ${mo.body.k.den.toFixed(2)} din ${mo.body.k.din.toFixed(2)}`; };
  window.t0 = () => (N / 30).toFixed(2);
}, [scene, cam, side, seed]);
const n = +(process.argv.find((a) => a.startsWith('n=')) || 'n=20').slice(2), every = +(process.argv.find((a) => a.startsWith('every=')) || 'every=8').slice(6), skip = +(process.argv.find((a) => a.startsWith('skip=')) || 'skip=0').slice(5);
if (skip) await ev((k) => STEP(k), skip);
for (let i = 0; i < n; i++) { console.log(await ev((k) => STEP(k), every)); await ev(() => { const G = __G; G.game.paused = true; G.game.frame(1 / 1000); G.game.paused = false; }); await page.screenshot({ path: `${out}/${scene}-${cam}-${String(i).padStart(2, '0')}.png` }); }
await close();
