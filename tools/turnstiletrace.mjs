// walking through a turnstile, frame by frame, at 30, 60 and 144 frames a second: the camera only ever moves forward (no backward steps from
// bouncing off the arm), barely sideways, and the arm turns steadily. Prints the numbers.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const runs = [];
for (const fps of [30, 60, 144]) {
const r = await ev((fps) => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  const L = G.world.floors.get(0).turnstiles[1];
  L.angle = L.rest; L.w = 0; G.game.tp(L.x, 0, 6.6, Math.PI, 0); G.player.vel.set(0, 0); G.game.sim(0.3);
  G.input.keys = { KeyW: true };
  const zs = [], xs = [], as = [];
  for (let i = 0; i < fps * 7 && G.player.pos.z < 10.4; i++) { G.game.sim(1 / fps, null, 1 / fps); zs.push(G.player.pos.z); xs.push(G.player.pos.x); as.push(L.angle); }
  G.input.keys = {};
  let back = 0, maxBack = 0, lat = 0, wob = 0, stalls = 0, inLane = 0;
  for (let i = 1; i < zs.length; i++) {
    const dz = zs[i] - zs[i - 1];
    if (dz < -1e-5) { back++; maxBack = Math.max(maxBack, -dz); }
    lat = Math.max(lat, Math.abs(xs[i] - xs[0]));
    if (i > 1) wob += Math.abs((xs[i] - xs[i - 1]) - (xs[i - 1] - xs[i - 2]));
    if (Math.abs(zs[i] - 8.5) < 0.6) { inLane++; if (Math.abs(as[i] - as[i - 1]) < 1e-5) stalls++; }
  }
  return { fps, seconds: +(zs.length / fps).toFixed(2), frames: zs.length, through: zs[zs.length - 1] > 10.2, backSteps: back, maxBackMm: +(maxBack * 1000).toFixed(1), sidewaysMm: +(lat * 1000).toFixed(1), sideWobbleMm: +(wob * 1000).toFixed(1), armStallFrames: stalls, framesAtArm: inLane, turned: +((as[as.length - 1] - as[0]) * 57.3).toFixed(0) };
}, fps);
console.log(JSON.stringify(r)); runs.push(r);
}
const bad = [];
for (const r of runs) {
  if (!r.through) bad.push(`${r.fps} fps: did not get through`);
  if (r.backSteps > 0) bad.push(`${r.fps} fps: the camera stepped backward ${r.backSteps} times (up to ${r.maxBackMm} mm)`);
  if (r.sideWobbleMm > 15) bad.push(`${r.fps} fps: it wobbled sideways (${r.sideWobbleMm} mm of side-to-side)`);
}
console.log(bad.length ? 'FAIL\n- ' + bad.join('\n- ') : 'ok');
await close();
process.exit(bad.length ? 1 : 0);
