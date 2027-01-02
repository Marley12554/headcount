// Look sensitivity: 1 to 10 as they always were, 20 twice as fast as 10, by mouse and by finger, a fast flick not cut short; the job cursor no faster than at 10.
//   NO_DRAW=1 node tools/looksens.mjs
import { open } from './harness.mjs';
const { page, ev, close } = await open({ w: 874, h: 402 }); const say = (ok, t, m = '') => console.log(`${ok ? '  ok  ' : 'FAIL  '}${t} ${m}`);
await ev(() => { const G = __G; window.requestAnimationFrame = () => 0; document.getElementById('startBtn').click(); G.game.startHeadless && G.game.startHeadless(); G.game.paused = false; window.F = (n) => { for (let i = 0; i < n; i++) G.game.frame(1 / 60); }; F(3); G.input.locked = true; });
const set = (v) => ev((v) => { const e = document.getElementById('sSens'); e.value = v; e.dispatchEvent(new Event('input')); return [+e.value, document.getElementById('sSensN').textContent, __G.input.sens]; }, v);
const mouse = () => ev(() => { const p = __G.player, a = p.yaw; for (let i = 0; i < 6; i++) { for (let j = 0; j < 4; j++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 90, movementY: 0 })); F(1); } return a - p.yaw; });
const cdp = await page.context().newCDPSession(page), T = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 150, id: 1 }] });
const touch = async () => { await ev(() => { document.body.classList.add('touch', 'playing'); __G.input.touchMode = true; }); const a = await ev(() => __G.player.yaw), turns = []; await T('touchStart', 820); let last = a; for (let x = 740; x >= 420; x -= 80) { await T('touchMove', x); const y = await ev(() => { F(1); return __G.player.yaw; }); turns.push(+(y - last).toFixed(3)); last = y; } await T('touchEnd'); return [last - a, turns]; };
const out = {}; for (const v of [6, 10, 20]) { const s = await set(v); out[v] = { s, m: await mouse(), t: null }; } for (const v of [6, 10, 20]) { await set(v); out[v].t = await touch(); }
say(Math.abs(out[6].s[2] - 2.4) < 1e-6 && Math.abs(out[10].s[2] - 4) < 1e-6 && Math.abs(out[10].m - 2160 * 0.0088) < 0.01, '6 and 10 are what they were', JSON.stringify([out[6].s, out[10].s]));
say(Math.abs(out[20].m / out[10].m - 2) < 0.01, 'mouse at 20: twice 10, none of a fast flick lost', out[20].m.toFixed(2) + ' rad');
say(Math.abs(out[20].t[0] / out[10].t[0] - 2) < 0.02 && new Set(out[20].t[1]).size <= 2, 'finger at 20: twice 10, the same with every step of the swipe', JSON.stringify(out[20].t));
say(await ev(() => { const I = __G.input, U = __G.ui, go = (s) => { I.sens = s; U.vcx = 0.3; I.mdx = 100; I.locked = true; U.moveCursor(); I.mdx = 0; return (U.vcx - 0.3) * innerWidth; }, a = go(0.4), b = go(8); return Math.abs(a - b) < 0.01 && Math.abs(a - 100 * I.curPx()) < 0.01; }), 'the job cursor has nothing to do with the look setting');
await close(); process.exit();
