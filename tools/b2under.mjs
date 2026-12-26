// Under the stairs at B2: the space under the bottom flights is floor you can walk into (it used to be shut off by
// an invisible wall and a short piece of railing), and you crouch on your own at the low end under the half landing
//   1. you walk from the B2 landing in under the flight, then on into the low end: on the floor all the way,
//      crouched at the end, and standing again when you come back out
//   2. the stairs still work: from the B2 landing up the first flight to the half landing, and from B1 back down
//      to B2, on the steps all the way, never dropping into the space below
//   3. Clyde follows you in there and back out, on his own feet
// usage: npm run dev && CHROME_PATH=... node tools/b2under.mjs
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 640, h: 360 });
const res = await ev(() => {
  const G = __G, p = G.player, pa = G.partner, rows = [], fails = [];
  G.game.startHeadless(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.director.canHunt = () => false;
  const frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = 0; G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const place = (x, y, z) => { G.game.tp(x, y, z, 0, 0); p.vel.set(0, 0); p.stamina = 1; };
  const walkTo = (x, z, watch, maxSec = 20) => {
    let t = 0, best = 1e9, st = 0;
    while (t < maxSec) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.25) return true;
      if (d < best - 0.01) { best = d; st = 0; } else st += 1 / 30;
      if (st > 2) return false;
      p.yaw = Math.atan2(-dx, -dz); frame({ KeyW: true }); t += 1 / 30; if (watch) watch();
    }
    return false;
  };
  // 1
  if (pa) pa.enable(false);
  place(19.4, -4, 20.6);
  let minY = 1e9, maxY = -1e9; const w = () => { minY = Math.min(minY, p.pos.y); maxY = Math.max(maxY, p.pos.y); };
  const in1 = walkTo(19.4, 17.0, w), in2 = walkTo(19.4, 14.3, w);
  for (let i = 0; i < 20; i++) frame({});
  const crouchedIn = p.crouching, eyeIn = p.crouchT;
  const out1 = walkTo(19.4, 17.4, w), out2 = walkTo(19.4, 20.4, w);
  for (let i = 0; i < 20; i++) frame({});
  rows.push(`in under the flight ${in1}, into the low end ${in2} (crouched ${crouchedIn}, ${eyeIn.toFixed(2)}), back out ${out1 && out2} (crouched ${p.crouching}); feet between ${minY.toFixed(2)} and ${maxY.toFixed(2)}`);
  if (!(in1 && in2)) fails.push(`couldn't walk in under the stairs (stopped at ${p.pos.x.toFixed(2)},${p.pos.z.toFixed(2)})`);
  if (!crouchedIn) fails.push("didn't crouch under the half landing");
  if (!(out1 && out2)) fails.push("couldn't walk back out");
  if (p.crouching) fails.push('still crouched back out on the landing');
  if (minY < -4.01 || maxY > -3.99) fails.push(`left the floor under the stairs (feet ${minY.toFixed(2)} to ${maxY.toFixed(2)})`);
  // 2: up the first flight, and down from B1
  place(21.65, -4, 19.6); let jump = 0, prevY = p.pos.y;
  const j = () => { jump = Math.max(jump, Math.abs(p.pos.y - prevY)); prevY = p.pos.y; };
  const up = walkTo(21.65, 14.5, j); const yUp = p.pos.y;
  rows.push(`up the first flight: ${up}, at ${yUp.toFixed(2)} on the half landing, biggest one-frame step ${jump.toFixed(3)} m`);
  if (!up || Math.abs(yUp + 2) > 0.05) fails.push(`the first flight up from the basement doesn't reach the half landing (${p.pos.x.toFixed(2)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(2)})`);
  place(19.35, 0, 19.3); jump = 0; prevY = p.pos.y;
  const d1 = walkTo(19.35, 14.5, j), yMid = p.pos.y, d2 = walkTo(21.65, 14.5, j), d3 = walkTo(21.65, 19.6, j), yBot = p.pos.y;
  rows.push(`down from B1: half landing ${d1} at ${yMid.toFixed(2)}, bottom ${d2 && d3} at ${yBot.toFixed(2)}, biggest one-frame step ${jump.toFixed(3)} m`);
  if (!(d1 && d2 && d3) || Math.abs(yMid + 2) > 0.05 || Math.abs(yBot + 4) > 0.05) fails.push('the way down from the lobby to the basement is broken');
  if (jump > 0.2) fails.push(`a jump of ${jump.toFixed(2)} m on the stairs`);
  // 3: Clyde
  if (pa) {
    pa.enable(true); place(19.6, -4, 20.8); pa.place(20.6, -4, 20.9, 0); pa.setMode('follow'); for (let i = 0; i < 30; i++) frame({});
    let paMin = 1e9, paMax = -1e9, tele = 0, px = pa.pos.x, pz = pa.pos.z;
    const wc = () => { paMin = Math.min(paMin, pa.pos.y); paMax = Math.max(paMax, pa.pos.y); if (Math.hypot(pa.pos.x - px, pa.pos.z - pz) > 0.6) tele++; px = pa.pos.x; pz = pa.pos.z; };
    walkTo(19.4, 16.8, wc); walkTo(19.4, 14.4, wc);
    for (let t = 0; t < 6; t += 1 / 30) { frame({}); wc(); }
    const dIn = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z), atIn = `${pa.pos.x.toFixed(2)},${pa.pos.y.toFixed(2)},${pa.pos.z.toFixed(2)}`;
    walkTo(19.4, 20.4, wc); walkTo(19.6, 20.9, wc);
    for (let t = 0; t < 6; t += 1 / 30) { frame({}); wc(); }
    const dOut = Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z);
    rows.push(`Clyde: ${dIn.toFixed(1)} m from you in the low end (at ${atIn}), ${dOut.toFixed(1)} m back out on the landing; feet ${paMin.toFixed(2)} to ${paMax.toFixed(2)}, ${tele} jumps`);
    if (dIn > 3.2) fails.push(`Clyde didn't follow you in under the stairs (${dIn.toFixed(1)} m off)`);
    if (dOut > 3.2) fails.push(`Clyde didn't come back out with you (${dOut.toFixed(1)} m off)`);
    if (paMin < -4.01 || paMax > -3.6 || tele) fails.push('Clyde left the floor or jumped');
  }
  return { rows, fails };
});
console.log(res.rows.map((r) => '  ' + r).join('\n'));
console.log(res.fails.length ? '== under the stairs: FAIL\n' + res.fails.map((f) => '  - ' + f).join('\n') : '== under the stairs: ok');
await close();
process.exit(res.fails.length ? 1 : 0);
