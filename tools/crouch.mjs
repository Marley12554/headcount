// crouch: held by default, toggled with the setting on; the corner figure shows exactly while crouching;
// Default puts the setting back to hold
import { open } from './harness.mjs';
const { ev, close, page } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; if (G.monster) { G.monster.active = false; G.monster.update = () => {}; } G.game.tp(24, 0, 7, Math.PI); });
const st = () => ev(() => ({ crouch: !!__G.player.crouching, shown: document.getElementById('crouchInd').classList.contains('show') }));
const fails = [];
// the software renderer draws a frame every few seconds, so the game is stepped by hand: one step reads
// the key presses, then they're cleared as the end of a frame does, then a few more steps
const step = () => ev(() => { const G = __G; G.game.sim(1 / 30); G.input.endFrame(); G.game.sim(0.2); G.ui.update(0.016); });
const expect = async (want, what) => { await page.waitForTimeout(50); await step(); const s = await st(); console.log(what, JSON.stringify(s)); if (s.crouch !== want || s.shown !== want) fails.push(`${what}: crouching ${s.crouch}, figure ${s.shown}, wanted ${want}`); };
await expect(false, 'standing');
await page.keyboard.down('ControlLeft'); await expect(true, 'hold: Ctrl down');
await page.keyboard.up('ControlLeft'); await expect(false, 'hold: Ctrl up');
await page.keyboard.down('KeyC'); await expect(true, 'hold: C down'); await page.keyboard.down('KeyW'); await expect(true, 'hold: C and W'); await page.keyboard.up('KeyW');
await page.keyboard.up('KeyC'); await expect(false, 'hold: C up');
// Ctrl+W: asked before the tab closes, only while Ctrl is down in play
const asks = () => ev(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
if (await asks()) fails.push('leaving asks with no Ctrl down');
await page.keyboard.down('ControlLeft'); if (!(await asks())) fails.push('Ctrl down in play: leaving does not ask'); await page.keyboard.up('ControlLeft');
await ev(() => { __G.game.paused = true; }); await page.keyboard.down('ControlLeft'); if (await asks()) fails.push('paused: leaving asks'); await page.keyboard.up('ControlLeft'); await ev(() => { __G.game.paused = false; });
await ev(() => { const G = __G; G.game.settings.crouchToggle = true; G.game.applySettings(); });
await page.keyboard.press('KeyC'); await expect(true, 'toggle: C pressed');
await page.waitForTimeout(600); await expect(true, 'toggle: still down after letting go');
await page.keyboard.press('KeyC'); await expect(false, 'toggle: C again');
await page.keyboard.press('ControlLeft'); await expect(true, 'toggle: Ctrl pressed');
await ev(() => document.getElementById('defaultsBtn').click());
const d = await ev(() => __G.game.settings.crouchToggle); if (d !== false) fails.push('Default did not put crouch back to hold');
await page.keyboard.press('KeyC'); await expect(false, 'after Default: a tap of C is not a toggle');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
