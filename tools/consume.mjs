// used-up items leave the bag and the hotbar: the B2 generator room key once it opens its door, the roof BMU
// key once it's turned in the panel. Tools and cards that keep working (crowbar, extinguisher, elevator card,
// data center badge) stay.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {}; });
const step = () => ev(() => { const G = __G; G.ui.update(1 / 30); G.input.endFrame(); G.ui.update(1 / 30); });
const st = () => ev(() => { const hb = document.getElementById('hotbar'); return { inv: [...__G.invOrder], slots: hb.children.length, held: __G.held }; });
const fails = [];
// the generator room key, in hand, used on its door
await ev(() => { __G.give('genkey', 'Generator room key'); }); await step();
let s = await st(); console.log('genkey taken', JSON.stringify(s));
if (s.held !== 'genkey') fails.push('the key just taken should be in hand');
await ev(() => {
  const G = __G, f = G.world.floors.get(-2);
  const d = f.doors.find((x) => x.lock && x.lock.type === 'key' && x.lock.id === 'genkey');
  const it = f.items.find((i) => i.door === d);
  G.game.tp(d.mid.x + 0.7, -8, d.mid.z + 0.7, 0);
  it.use();
});
await step();
s = await st(); console.log('after the door', JSON.stringify(s));
const unlocked = await ev(() => { const f = __G.world.floors.get(-2); return !f.doors.some((x) => x.lock && x.lock.id === 'genkey'); });
if (!unlocked) fails.push('the generator room door should be unlocked');
if (s.inv.includes('genkey')) fails.push('the generator room key should be gone from the bag');
if (s.slots !== s.inv.length + 1) fails.push('the hotbar should match the bag');
if (s.held !== '_flashlight') fails.push('with the key used, the flashlight should be back in hand, got ' + s.held);
// the roof BMU key, turned in its panel
await ev(() => { __G.give('bmukey', 'BMU key'); }); await step();
const bmu = await ev(() => {
  const G = __G;
  for (const [L, f] of G.world.floors) for (const it of f.items) if (it.radius === 0.09 && it.looseAim && it.reach === 1.7) { it.use(); return L; }
  return null;
});
for (let i = 0; i < 3; i++) await step();
s = await st(); console.log('after the BMU panel (floor ' + bmu + ')', JSON.stringify(s));
if (bmu === null) fails.push('could not find the BMU key switch');
if (s.inv.includes('bmukey')) fails.push('the BMU key should be gone from the bag once turned in the panel');
// tools stay
await ev(() => { __G.give('crowbar', 'Crowbar'); __G.give('card2', 'Elevator card'); }); await step();
s = await st(); if (!s.inv.includes('crowbar') || !s.inv.includes('card2')) fails.push('tools and cards should stay');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
process.exit(fails.length ? 1 : 0);
