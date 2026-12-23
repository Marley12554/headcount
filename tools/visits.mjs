// the visits keep coming: a player who stays on one basement floor for 10 minutes before the power is on
// still gets visited every couple of minutes (a relocation that found nowhere to stand used to stall them
// for good). Prints each visit; fails if a floor gets fewer than 3.
import { open } from './harness.mjs';
let bad = 0;
const { ev, close } = await open({ w: 320, h: 180 });
await ev(() => { const G = __G; G.game.startHeadless(); G.tune = { ...G.tune, shy: false }; G.flashlight.toggle(true); });
for (const [lvl, x, y, z] of [[-1, 24, -4, 12], [-2, 24, -8, 12]]) {
  const r = await ev(([x, y, z]) => {
    const G = __G, D = G.director, mo = G.monster; mo.vanish(); D.insideT = 0; D.cool = 80; D.encounters = 0; D.pending = null;
    G.game.tp(x, y, z, 0.5);
    const log = []; let last = mo.state, tries = 0;
    const origPeek = mo.startPeek.bind(mo), origCreep = mo.startCreep.bind(mo), origStand = mo.startStand.bind(mo);
    mo.startPeek = (...a) => { tries++; const ok = origPeek(...a); log.push('peek ' + ok); return ok; };
    mo.startStand = (...a) => { tries++; const ok = origStand(...a); log.push('stand ' + ok); return ok; };
    for (let t = 0; t < 600; t += 1) {
      G.game.sim(1);
      G.player.yaw += 0.7; // look around now and then
      if (mo.state !== last) { log.push(`t${t} ${last}->${mo.state}`); last = mo.state; }
    }
    mo.startPeek = origPeek; mo.startStand = origStand;
    return { zone: G.player.zone && G.player.zone.kind + ' ' + G.player.zone.level, phase: D.phase, tries, encounters: D.encounters, log: log.slice(0, 40) };
  }, [x, y, z]);
  console.log(lvl, JSON.stringify(r));
  if (r.encounters < 3) { bad++; console.log('FAIL: only', r.encounters, 'visits on', lvl); }
}
await close();
console.log(bad ? 'FAIL' : 'ok');
process.exit(bad ? 1 : 0);
