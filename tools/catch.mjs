// The catch, from every side: does its whole face fill the view, in the middle, lit enough to see, while it holds
// you? Takes a picture of each at the moment it holds you.  node tools/catch.mjs
import { open } from './harness.mjs';
import { execSync } from 'child_process';
const [CW, CH] = (process.argv[2] || '1280x720').split('x').map(Number);
const { ev, shot, close, page } = await open({ w: CW, h: CH });
await ev(() => {
  const G = __G; G.game.startHeadless(); G.tune = { ...G.tune, shy: false, due: true }; G.director.cool = 1e9; if (G.partner) G.partner.enable(false); G.game.powerOn();
  G.director.insideT = 200; G.director.canHunt = () => true;
});
const cases = [
  ['front', { L: 0, x: 12, z: 20.7, yaw: -Math.PI / 2, ang: -Math.PI / 2 }],
  ['side', { L: 0, x: 12, z: 20.7, yaw: -Math.PI / 2, ang: 0 }],
  ['behind', { L: 0, x: 12, z: 20.7, yaw: -Math.PI / 2, ang: Math.PI / 2 }],
  ['stairs', { stair: true, x: 21.65, y: 1, z: 16.5, yaw: 0, ang: Math.PI }],
  ['dark', { L: -1, x: 30, z: 12, yaw: 0, ang: 0, dark: true }],
  ['exit sign', { L: 0, x: 17.2, z: 20.7, yaw: -Math.PI / 2, ang: -Math.PI / 2, dark: true }],
];
let bad = 0;
for (const [name, c] of cases) {
  const r = await ev((c) => {
    const G = __G, mo = G.monster, B = mo.brain, p = G.player, V = G.THREE.Vector3;
    G.state = 'play'; G.ui.fadeBlack(0, 0);
    const y = c.stair ? c.y : c.L * 4;
    G.game.tp(c.x, y, c.z, c.yaw, 0); p.vel.set(0, 0); G.flashlight.on = !c.dark;
    // it, a metre off on that side of you (yaw 0 faces -z; ang is the direction from you to it)
    const mx = c.x + Math.sin(c.ang) * 1.0, mz = c.z - Math.cos(c.ang) * 1.0;
    if (c.stair) { mo.appear(0, 17, 20.7, 0); B.where = 'stair'; mo.level = null; mo.pos.set(mx, y + 0.3, mz); }
    else { mo.appear(c.L, mx, mz, 0); B.where = 'floor'; }
    mo.yaw = Math.atan2(c.x - mx, c.z - mz);
    for (let i = 0; i < 3; i++) G.game.sim(1 / 30, () => G.world.updateVisibility());
    mo.kill();
    for (let t = 0; t < 0.95; t += 1 / 30) G.game.sim(1 / 30, () => G.world.updateVisibility());
    const f = mo.body.faceWorld(new V()), cam = G.cam;
    const FM = mo.body.s.face.matrixWorld, up = new V().setFromMatrixColumn(FM, 1).normalize();
    const sc = new V().setFromMatrixColumn(FM, 1).length();
    const a = f.clone().addScaledVector(up, 0.19 * sc).project(cam), b = f.clone().addScaledVector(up, -0.19 * sc).project(cam), m = f.clone().project(cam);
    const toCam = cam.position.clone().sub(f).normalize(), fn = new V().setFromMatrixColumn(FM, 2).normalize();
    G.game.paused = true;
    return { state: mo.state, cx: +m.x.toFixed(2), cy: +m.y.toFixed(2), h: +(Math.abs(a.y - b.y) / 2).toFixed(2), d: +cam.position.distanceTo(f).toFixed(2), facing: +fn.dot(toCam).toFixed(2), black: !!(mo.enc && mo.enc.black), lock: p.lockMove && p.lockLook };
  }, c);
  await page.waitForTimeout(1200);
  const file = await shot('catch-' + name.replace(' ', '-'));
  // how bright the middle of its face is on screen (0..255)
  let lum = -1;
  try { lum = +execSync(`python3 -c "from PIL import Image; im=Image.open('shots/catch-${name.replace(' ', '-')}.png').convert('L'); W,H=im.size; x=int((${r.cx}+1)/2*W); y=int((1-${r.cy})/2*H); c=im.crop((max(0,x-60),max(0,y-60),min(W,x+60),min(H,y+60))); print(sum(c.tobytes())/max(1,len(c.tobytes())))"`).toString().trim(); } catch (e) { /* no PIL */ }
  const fails = [];
  if (r.state !== 'kill') fails.push('not in its grip (' + r.state + ')');
  if (Math.abs(r.cx) > 0.25 || Math.abs(r.cy) > 0.3) fails.push('face off centre (' + r.cx + ', ' + r.cy + ')');
  if (r.h < 0.35) fails.push('face too small (' + r.h + ' of the view)');
  if (r.h > 0.95) fails.push('face too big to see whole (' + r.h + ' of the view)');
  if (r.facing < 0.85) fails.push('face not turned to you (' + r.facing + ')');
  if (r.black) fails.push('already black');
  if (!r.lock) fails.push('you could still move or look');
  if (lum >= 0 && lum < 20) fails.push('face too dark to read (' + lum.toFixed(0) + ')');
  console.log(`${name}: face at ${r.cx},${r.cy}, ${Math.round(r.h * 100)}% of the view high, ${r.d} m from your eye, turned to you ${r.facing}, brightness ${lum >= 0 ? lum.toFixed(0) : '-'}`);
  console.log(`== ${name}: ${fails.length ? 'FAIL' : 'ok'}`); for (const f of fails) console.log('  - ' + f);
  if (fails.length) bad++;
  // let the catch finish before the next
  await ev(() => { const G = __G; G.game.paused = false; for (let t = 0; t < 12 && !(G.state === 'play' && G.monster.state !== 'kill' && G.monster.state !== 'carry'); t += 1 / 30) G.game.sim(1 / 30, () => G.world.updateVisibility()); });
}
console.log(bad ? `${bad} failed` : 'all ok');
await close();
