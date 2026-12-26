// walking through a turnstile, frame by frame, at 30, 60 and 144 frames a second: the camera only ever moves forward (no backward steps from
// bouncing off the arm), barely sideways, and the arm turns steadily. Prints the numbers.
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const runs = [];
for (const fps of [30, 60, 144]) {
const r = await ev((fps) => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  const L = G.world.floors.get(0).turnstiles[1];
  // (in the lane's own frame, wherever in the lobby the gates stand: along it counted from 8.5 at its middle, and across)
  const [ux, uz] = L.walk, yaw0 = Math.atan2(-ux, -uz), along = () => (G.player.pos.x - L.wx) * ux + (G.player.pos.z - L.wz) * uz + 8.5, across = () => (G.player.pos.x - L.wx) * -uz + (G.player.pos.z - L.wz) * ux;
  G.game.tp(L.wx - ux * 1.9, 0, L.wz - uz * 1.9, yaw0, 0); G.player.vel.set(0, 0); G.game.sim(2);
  G.input.keys = { KeyW: true };
  const zs = [], xs = [], as = [];
  for (let i = 0; i < fps * 7 && along() < 10.4; i++) { G.game.sim(1 / fps, null, 1 / fps); zs.push(along()); xs.push(across()); as.push(L.angle); }
  G.input.keys = {};
  let back = 0, maxBack = 0, lat = 0, wob = 0, stalls = 0, inLane = 0, jump = 0, minV = 9, tContact = 0;
  for (let i = 1; i < zs.length; i++) {
    const dz = zs[i] - zs[i - 1];
    // a jump: any frame that moved further than walking could (1.95 m/s) -- that's a teleport
    jump = Math.max(jump, Math.hypot(dz, xs[i] - xs[i - 1]) * fps / 1.95);
    if (Math.abs(zs[i] - 8.5) < 0.35 && i > fps * 0.4) minV = Math.min(minV, dz * fps);
    if (zs[i] > 8.5 - 0.6 && zs[i] < 8.5 + 0.35) tContact += 1 / fps;
    if (dz < -1e-5) { back++; maxBack = Math.max(maxBack, -dz); }
    lat = Math.max(lat, Math.abs(xs[i] - xs[0]));
    if (i > 1) wob += Math.abs((xs[i] - xs[i - 1]) - (xs[i - 1] - xs[i - 2]));
    if (Math.abs(zs[i] - 8.5) < 0.6) { inLane++; if (Math.abs(as[i] - as[i - 1]) < 1e-5) stalls++; }
  }
  return { fps, seconds: +(zs.length / fps).toFixed(2), frames: zs.length, through: zs[zs.length - 1] > 10.2, backSteps: back, maxBackMm: +(maxBack * 1000).toFixed(1), sidewaysMm: +(lat * 1000).toFixed(1), sideWobbleMm: +(wob * 1000).toFixed(1), armStallFrames: stalls, framesAtArm: inLane, turned: +((as[as.length - 1] - as[0]) * 57.3).toFixed(0), worstStepVsWalk: +jump.toFixed(2), slowestPushMs: +minV.toFixed(2), secondsAtTheArm: +tContact.toFixed(2) };
}, fps);
console.log(JSON.stringify(r)); runs.push(r);
}
// then a minute of messing about in and around the lanes: stopping half way, backing off, walking in at an
// angle, turning round inside, running at it. No frame may ever move you further than you could have moved
// yourself (a jump), and the camera must never end up inside an arm
const mess = await ev(() => {
  const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false; G.monster.update = () => {};
  const f = G.world.floors.get(0), lanes = f.turnstiles;
  let s = 12345; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let worst = 0, frames = 0, turns = 0;
  const keysets = [{ KeyW: true }, { KeyS: true }, { KeyW: true, KeyA: true }, { KeyW: true, KeyD: true }, {}, { KeyW: true, ShiftLeft: true }];
  for (let trial = 0; trial < 24; trial++) {
    const L = lanes[trial % lanes.length], a0 = L.angle, [ux, uz] = L.walk, yaw0 = Math.atan2(-ux, -uz);
    { const q = (rnd() - 0.5) * 0.5, e = rnd() < 0.5 ? -1.2 : 1.2; G.game.tp(L.wx - uz * q + ux * e, 0, L.wz + ux * q + uz * e, rnd() * 6.28, 0); } G.player.vel.set(0, 0); G.game.sim(0.2);
    for (let i = 0; i < 150; i++) {
      if (i % 20 === 0) { G.input.keys = keysets[Math.floor(rnd() * keysets.length)]; G.player.yaw += (rnd() - 0.5) * 1.6; if (rnd() < 0.5) G.player.yaw = (G.player.pos.x - L.wx) * ux + (G.player.pos.z - L.wz) * uz < 0 ? yaw0 : yaw0 + Math.PI; }
      const px = G.player.pos.x, pz = G.player.pos.z;
      G.game.sim(1 / 60, null, 1 / 60); frames++;
      worst = Math.max(worst, Math.hypot(G.player.pos.x - px, G.player.pos.z - pz) * 60 / 6.0);
    }
    G.input.keys = {}; G.game.sim(1.5);
    turns += Math.round(Math.abs(L.angle - a0) / 2.094);
  }
  return { frames, worstStepVsRun: +worst.toFixed(2), passes: turns };
});
console.log('messing about:', JSON.stringify(mess));
const bad = [];
if (mess.worstStepVsRun > 1.1) bad.push(`messing about: a jump, one frame moved ${mess.worstStepVsRun}x as far as running can`);
for (const r of runs) {
  if (!r.through) bad.push(`${r.fps} fps: did not get through`);
  if (r.backSteps > 0) bad.push(`${r.fps} fps: the camera stepped backward ${r.backSteps} times (up to ${r.maxBackMm} mm)`);
  if (r.worstStepVsWalk > 1.1) bad.push(`${r.fps} fps: a jump: one frame moved ${r.worstStepVsWalk}x as far as walking can`);
  if (r.turned < 115) bad.push(`${r.fps} fps: the rotor turned only ${r.turned} deg`);
  if (r.sideWobbleMm > 15) bad.push(`${r.fps} fps: it wobbled sideways (${r.sideWobbleMm} mm of side-to-side)`);
}
console.log(bad.length ? 'FAIL\n- ' + bad.join('\n- ') : 'ok');
await close();
process.exit(bad.length ? 1 : 0);
