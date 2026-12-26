// A long, varied walk with Clyde along, looking for the quirks a cleverer brain can bring: spinning on the spot,
// dithering (changing his mind back and forth about where to stand), stopping in doorways, standing stuck pushing
// at something, jumps, losing you, and talking too much. You walk, stop, look round, sprint, crouch, turn back,
// on three floors; now and then you tell him something.
// usage: npm run dev && CHROME_PATH=... node tools/clydelong.mjs [minutes=6]
import { open } from './harness.mjs';
const mins = Number((process.argv.find((a) => a.startsWith('minutes=')) || 'minutes=6').slice(8));
const seed = Number((process.argv.find((a) => a.startsWith('seed=')) || 'seed=12345').slice(5));
const { ev, close } = await open({ w: 640, h: 360 });
const r = await ev(([mins, seed]) => {
  const G = __G, pa = G.partner, I = G.input;
  G.game.startHeadless(); G.game.powerOn(); G.monster.reset(); G.monster.active = false; G.director.cool = 1e9; G.director.canHunt = () => false;
  pa.enable(true);
  let rnd = seed; const rand = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  const ad = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const said = []; const s0 = pa.say.bind(pa); pa.say = (k, o) => { said.push([G.t, k]); return s0(k, o); };
  const M = { frames: 0, spin: 0, ditherSwitches: 0, stillFrames: 0, doorIdle: 0, idleFrames: 0, stuckMax: 0, jumps: 0, apartMax: 0, far: [], notSeenStill: 0, standSwitch: 0, worst: [] };
  let stuck = 0, turnWin = [], lastYaw = pa.yaw, lastPos = pa.pos.clone(), lastStand = null, switchTimes = [], apart = 0;
  const frame = (keys) => {
    I.keys = keys; I.mdx = 0; I.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); I.pressed = {};
    M.frames++;
    const toYou = Math.atan2(-(G.player.pos.x - pa.pos.x), -(G.player.pos.z - pa.pos.z)), watching = !pa.moving && Math.abs(ad(pa.yaw, toYou)) < Math.abs(ad(lastYaw, toYou)); // (stood still and turning to watch you walk past him isn't spinning)
    const dy = watching ? 0 : Math.abs(ad(lastYaw, pa.yaw)); lastYaw = pa.yaw;
    const mv = Math.hypot(pa.pos.x - lastPos.x, pa.pos.z - lastPos.z); const jumped = pa.pos.distanceTo(lastPos) > 0.6; if (jumped) { M.jumps++; M.worst.push(`jump ${pa.pos.distanceTo(lastPos).toFixed(1)} m to ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.mode}`); } lastPos.copy(pa.pos);
    (M.ring = M.ring || []).push(`${pa.yaw.toFixed(2)} ${pa.pos.x.toFixed(2)},${pa.pos.z.toFixed(2)} sp ${pa.speed.toFixed(2)} st ${pa.stand ? pa.stand.x.toFixed(1) + ',' + pa.stand.z.toFixed(1) : '-'} path ${pa.path ? pa.path.slice(pa.pi, pa.pi + 1).map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ') : '-'} you ${G.player.pos.x.toFixed(1)},${G.player.pos.z.toFixed(1)}`); if (M.ring.length > 70) M.ring.shift();
    turnWin.push(mv < 0.02 ? dy : 0); if (turnWin.length > 60) turnWin.shift(); const sp = turnWin.reduce((a, b) => a + b, 0); if (sp > M.spin) { M.spin = sp; }
    if (sp > 4 && !M.spinLogged) { M.spinLogged = true; M.spinRing = M.ring.slice(); const p = G.player; M.worst.push(`spin ${sp.toFixed(1)} at ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.mode} ${pa.goalName}; you ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} v ${Math.hypot(p.vel.x, p.vel.y).toFixed(1)}; stand ${pa.stand ? pa.stand.x.toFixed(1) + ',' + pa.stand.z.toFixed(1) : '-'}; moving ${pa.moving} speed ${pa.speed.toFixed(2)} peek ${!!pa.peek} lookWant ${pa.lookWant === undefined ? '-' : pa.lookWant.toFixed(2)}`); }
    const p = G.player, pStill = Math.hypot(p.vel.x, p.vel.y) < 0.2;
    if (pa.stand !== lastStand) { const moved = !lastStand || !pa.stand || Math.hypot(pa.stand.x - lastStand.x, pa.stand.z - lastStand.z) > 0.6; if (lastStand && pStill && pa.mode === 'follow' && moved && pa.stand && !pa.stand.stay) { switchTimes.push(G.t); } lastStand = pa.stand; }
    switchTimes = switchTimes.filter((t) => G.t - t < 10); if (switchTimes.length >= 4) { M.ditherSwitches++; M.worst.push(`dither: ${switchTimes.length} new spots in 10 s with you still, at ${pa.pos.x.toFixed(1)},${pa.pos.z.toFixed(1)}`); switchTimes = []; }
    if (pa.speed < 0.15 && pa.mode === 'follow' && G.player.zone === pa.zone) { M.idleFrames++; let inD = null; for (const d of pa.doors()) if (Math.hypot(d.mid.x - pa.pos.x, d.mid.z - pa.pos.z) < 0.9) { M.doorIdle++; inD = d; break; } M.doorRun = inD ? (M.doorRun || 0) + 1 : 0; M.doorMax = Math.max(M.doorMax || 0, M.doorRun / 30); if (M.doorRun === 60) { const p = G.player; M.worst.push(`doorway idle at ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} door ${inD.name || ''}@${inD.mid.x.toFixed(1)},${inD.mid.z.toFixed(1)} open ${inD.isOpen} ${pa.goalName} stand ${pa.stand ? pa.stand.x.toFixed(1) + ',' + pa.stand.z.toFixed(1) + ' why ' + (pa.stand.why || '') : '-'} pause ${(pa.pauseT || 0).toFixed(1)} you ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} v ${Math.hypot(p.vel.x, p.vel.y).toFixed(1)}`); } }
    const wants = pa.mode === 'follow' && pa.moving && !(pa.stand && Math.hypot(pa.stand.x - pa.pos.x, pa.stand.z - pa.pos.z) < 0.45); /* (stood where he means to be isn't stuck) */ stuck = wants && pa.speed < 0.2 ? stuck + 1 / 30 : 0; if (stuck > M.stuckMax) { M.stuckMax = stuck; } if (stuck > 2 && !M.stuckLogged) { M.stuckLogged = true; const p = G.player; M.worst.push(`stuck at ${pa.pos.x.toFixed(2)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(2)} yaw ${pa.yaw.toFixed(2)} ${pa.goalName}; stand ${pa.stand ? pa.stand.x.toFixed(2) + ',' + pa.stand.z.toFixed(2) : '-'} path ${pa.path ? JSON.stringify(pa.path.slice(pa.pi, pa.pi + 3).map((q) => q.map((v) => +v.toFixed(2)))) : '-'}; you ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); }
    const dP = Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) + Math.abs(p.pos.y - pa.pos.y) * 2; apart = dP > 12 ? apart + 1 / 30 : 0; M.apartMax = Math.max(M.apartMax, apart); if (apart > 20 && !M.apartLogged) { M.apartLogged = true; M.worst.push(`apart: him ${pa.pos.x.toFixed(1)},${pa.pos.y.toFixed(1)},${pa.pos.z.toFixed(1)} ${pa.mode}/${pa.goalName} ${pa.zone ? pa.zone.kind : '-'}; you ${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}`); }
  };
  const floors = [-1, 0, 1, 2];
  const out = [];
  for (const L of floors) {
    const f = G.world.floors.get(L), g = f.grid, Y = L * 4; for (const d of f.doors) d.lock = null; // (this walker goes through locked doors, which he can't)
    // random walkable spots, reachable from the start
    const s = g.nearestWalkable(30, 12, 8); G.game.tp((s[0] + 0.5) * 0.2, Y, (s[1] + 0.5) * 0.2, 0, 0); pa.place(G.player.pos.x + 1.5, Y, G.player.pos.z + 0.5, 0); pa.setMode('follow'); pa.closeUntil = 0; lastPos.copy(pa.pos); lastYaw = pa.yaw;
    const until = G.t + mins * 60 / floors.length;
    while (G.t < until) {
      // somewhere to go
      let tx, tz; for (let k = 0; k < 40; k++) { const w = g.nearestWalkable(4 + rand() * 44, 2 + rand() * 44, 1); if (w) { tx = (w[0] + 0.5) * 0.2; tz = (w[1] + 0.5) * 0.2; if (g.findPath(G.player.pos.x, G.player.pos.z, tx, tz, 20000)) break; } tx = null; }
      if (tx == null) continue;
      const path = g.findPath(G.player.pos.x, G.player.pos.z, tx, tz, 20000); if (!path) continue;
      const mode = rand(); const keys = mode < 0.2 ? { KeyW: true, ShiftLeft: true } : mode < 0.3 ? { KeyW: true, ControlLeft: true } : { KeyW: true };
      for (const [x, z] of path) {
        let t = 0; while (t < 12) { const p = G.player, dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 0.4) break; p.yaw = Math.atan2(-dx, -dz); frame(keys); t += 1 / 30; }
      }
      // stop and look round, sometimes long; sometimes turn to look at him; sometimes an order
      const pause = rand() * 9; const y0 = G.player.yaw;
      for (let t = 0; t < pause; t += 1 / 30) { G.player.yaw = y0 + Math.sin(t * 0.7) * 1.4; frame({}); }
      const r2 = rand();
      if (r2 < 0.15) { const h = pa.headPos(new G.THREE.Vector3()); G.game.aim(h.x, h.y, h.z); for (let t = 0; t < 4; t += 1 / 30) frame({}); }
      else if (r2 < 0.22) { pa.command('follow'); }
      else if (r2 < 0.27) { pa.command('free'); }
      else if (r2 < 0.31) { pa.command('hide'); for (let t = 0; t < 4; t += 1 / 30) frame({}); pa.command('free'); }
      else if (r2 < 0.34) { pa.command('lead'); }
    }
    out.push(`floor ${L}: done`);
  }
  const lines = said.length, perMin = lines / (M.frames / 30 / 60);
  const kinds = {}; for (const [, k] of said) kinds[k] = (kinds[k] || 0) + 1;
  return { M, perMin, kinds, out, minutes: M.frames / 30 / 60 };
}, [mins, seed]);
const M = r.M, fails = [];
console.log(`${r.minutes.toFixed(1)} minutes on floors ${r.out.map((o) => o.split(' ')[1].slice(0, -1)).join(', ')}`);
console.log(`spinning on the spot: worst ${M.spin.toFixed(1)} rad in 2 s`);
console.log(`dithering (4+ new spots in 10 s while you stood still): ${M.ditherSwitches}`);
console.log(`standing idle in a doorway: ${M.idleFrames ? (100 * M.doorIdle / M.idleFrames).toFixed(1) : 0}% of idle time`);
console.log(`longest stuck wanting to move: ${M.stuckMax.toFixed(1)} s`);
console.log(`jumps: ${M.jumps}; longest more than 40 ft from you: ${M.apartMax.toFixed(0)} s`);
console.log(`lines: ${r.perMin.toFixed(1)} a minute: ${Object.entries(r.kinds).map(([k, n]) => k + ' ' + n).join(', ')}`);
for (const w of [...new Set(r.M.worst)].slice(0, 12)) console.log('  ' + w);
if (r.M.spinRing) console.log(r.M.spinRing.filter((x, i) => i % 3 === 0).join('\n'));
if (M.spin > 4) fails.push('spun on the spot');
if (M.ditherSwitches) fails.push('dithered about where to stand');
if (M.idleFrames && (M.doorIdle / M.idleFrames > 0.06 || M.doorMax > 4)) fails.push(`stood in doorways (${M.doorMax.toFixed(1)} s at most)`); // (a breath in one while you run past is nothing; stopping there is)
if (M.stuckMax > 2.5) fails.push('got stuck');
if (M.jumps) fails.push('jumped');
if (M.apartMax > 85) fails.push('lost you for a long time'); // (he has no map and no line to you: go off quietly and he looks for up to 80 s, then waits. It used to be 25, from when he always knew where you were)
if (r.perMin > 6) fails.push('talked too much');
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok');
await close();
