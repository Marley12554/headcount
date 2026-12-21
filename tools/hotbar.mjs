// the hotbar: one slot per thing carried (not the flashlight, which is always to hand), the newest taken is
// the one in hand, number keys and the scroll wheel change it, the key of the one in hand puts it away, and
// each slot shows a picture of the thing
import { open } from './harness.mjs';
const { ev, close, page } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {}; });
const st = () => ev(() => { const hb = document.getElementById('hotbar'); return { n: hb.children.length, sel: [...hb.children].findIndex((c) => c.classList.contains('sel')), held: __G.held, pics: hb.querySelectorAll('img').length, hidden: getComputedStyle(hb).display === 'none' }; });
const step = () => ev(() => { const G = __G; G.ui.update(1 / 30); G.input.endFrame(); G.ui.update(1 / 30); });
const fails = [];
await step(); let s = await st(); console.log('start', JSON.stringify(s)); if (s.n !== 0 || !s.hidden || s.held) fails.push('should start empty and hidden, nothing but the flashlight in hand');
await ev(() => { __G.give('genkey', 'Generator room key'); __G.give('card2', 'Elevator card'); }); await step();
s = await st(); console.log('two taken', JSON.stringify(s)); if (s.n !== 2 || s.sel !== 1 || s.held !== 'card2') fails.push('after taking two things, two slots with the last taken in hand');
if (s.pics !== 2) fails.push('the slots should show pictures of the things, found ' + s.pics);
await page.keyboard.press('Digit1'); await step(); s = await st(); console.log('1', JSON.stringify(s)); if (s.sel !== 0) fails.push('1 should pick the first slot');
await page.keyboard.press('Digit1'); await step(); s = await st(); console.log('1 again', JSON.stringify(s)); if (s.sel !== -1 || s.held) fails.push('1 again should put it away');
await page.keyboard.press('Digit1'); await step();
await page.mouse.move(480, 270); await page.mouse.wheel(0, 120); await step(); s = await st(); console.log('scroll down', JSON.stringify(s)); if (s.sel !== 1) fails.push('scrolling down should move to the next slot');
await page.mouse.wheel(0, -120); await step(); s = await st(); console.log('scroll up', JSON.stringify(s)); if (s.sel !== 0) fails.push('scrolling up should move back');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
