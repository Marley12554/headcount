// the hotbar: one slot per thing carried, the newest taken is the one in hand, number keys and the scroll
// wheel change it, and it hides while the bag is open
import { open } from './harness.mjs';
const { ev, close, page } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {}; });
const st = () => ev(() => { const hb = document.getElementById('hotbar'); return { n: hb.children.length, sel: [...hb.children].findIndex((c) => c.classList.contains('sel')), held: __G.held }; });
const step = () => ev(() => { const G = __G; G.ui.update(1 / 30); G.input.endFrame(); G.ui.update(1 / 30); });
const fails = [];
await step(); let s = await st(); console.log('start', JSON.stringify(s)); if (s.n !== 1 || s.sel !== 0) fails.push('should start with the flashlight alone, in hand');
await ev(() => { __G.give('a_key', 'Test key'); __G.give('b_card', 'Test card'); }); await step();
s = await st(); console.log('two taken', JSON.stringify(s)); if (s.n !== 3 || s.sel !== 2) fails.push('after taking two things, three slots with the last taken in hand');
await page.keyboard.press('Digit1'); await step(); s = await st(); console.log('1', JSON.stringify(s)); if (s.sel !== 0) fails.push('1 should pick the first slot');
await page.mouse.move(480, 270); await page.mouse.wheel(0, 120); await step(); s = await st(); console.log('scroll down', JSON.stringify(s)); if (s.sel !== 1) fails.push('scrolling down should move to the next slot');
await page.mouse.wheel(0, -120); await step(); s = await st(); console.log('scroll up', JSON.stringify(s)); if (s.sel !== 0) fails.push('scrolling up should move back');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
