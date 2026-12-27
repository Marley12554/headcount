// Face to face with it. Right there: does it stop dead and look at you, does backing off let you go, does staying get you taken,
// and never at once? Further off: does it look, draw back and get out of sight, never with its back to you, and not come to rest
// where you last saw it? In the corridors, the generator room and Fuel Storage, before the power and after. No part of it in a
// wall, and no hand or foot anywhere it didn't travel to.   node tools/close.mjs [stay|back|toward|far|chase]
import { open } from './harness.mjs';
const only = process.argv[2]; const { ev, close } = await open({ w: 480, h: 270 });
const r = await ev((only) => {
  const G = __G, mo = G.monster, B = mo.brain, p = G.player, rows = []; let bad = 0; G.game.startHeadless(); G.director.cool = 1e9; if (G.partner) G.partner.enable(false);
  const F = G.world.floors.get(-1), g = F.grid; for (const d of F.doors) d.lock = null; F.doors.filter((d) => d.name === 'gen' || d.name === 'fuel').forEach((d) => d.open(d.mid.x - 1, d.mid.z, 1, false));
  // [where you stand, where it is when it's near, and when it's far]
  const spots = { corridor: [[22, 10.6], [19.7, 10.6], [14.5, 10.6]], 'generator room': [[31.4, 6.5], [30.9, 8.9], [30.2, 11]], 'fuel storage': [[42.6, 15], [42, 13.2], [36, 11]], hall: [[17.6, 24], [17.6, 21.7], [17.6, 17]] };
  const T = G.THREE, f = new T.Vector3();
  for (const power of [false, true]) for (const [name, [me, near, far]] of Object.entries(spots)) for (const what of ['stay', 'back', 'toward', 'far', 'chase']) {
    if (only && only !== what) continue;
    G.state = 'play'; G.game.paused = false; G.ui.fadeBlack(0, 0); if (power) G.setFlag('power'); G.tune = { ...(G.tune || {}), shy: !power, due: false }; G.director.insideT = 400;
    const it = what === 'far' || what === 'chase' ? far : near; G.input.keys = {}; p.vel.set(0, 0); p.crouchT = 0; G.game.tp(me[0], -4, me[1], Math.atan2(-(it[0] - me[0]), -(it[1] - me[1])), 0); if (!G.flashlight.on) G.flashlight.toggle();
    mo.appear(-1, it[0], it[1], Math.atan2(me[0] - it[0], me[1] - it[1])); B.where = 'floor'; B.k.groundT = B.k.drewT = -99; B.k.groundN = 0; B.k.belief = null; B.backoffUntil = 0; B.setPlan('roam', 'test', { force: true }); G.deaths = 0;
    let t = 0, tG = null, caught = null, moved = 0, back = 0, clip = 0, big = 0, long = 0, prev = null, hidT = 0, gone = null, plans = [], lastSeen = null, x0 = mo.pos.x, z0 = mo.pos.z, D = 0, cw, cws = {}, at0 = null; const dt = 1 / 30;
    while (t < 16) {
      const dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z; if (gone === null) { p.yaw = Math.atan2(-dx, -dz); p.pitch = 0; }
      G.input.keys = what === 'back' && t > 1 && t < 5 ? { KeyS: true } : what === 'toward' && t > 0.9 ? { KeyW: true } : what === 'chase' && t > 0.5 && t < 5 ? { KeyW: true, ShiftLeft: true } : {};
      G.game.sim(dt, () => {}); t += dt; if (mo.state === 'kill' || G.state !== 'play') { caught = t; break; }
      if (B.plan !== plans[plans.length - 1]) plans.push(B.plan); if (tG === null && B.plan === 'ground') tG = t; if (tG === null || t < tG + 0.8) moved = Math.max(moved, Math.hypot(mo.pos.x - x0, mo.pos.z - z0));
      const S = mo.body.s, s = mo._s, tips = S.limbs.map((L) => L.J[L.len.length].clone()); for (const L of S.limbs) { let l = 0; for (let i = 0; i < L.len.length; i++) l += L.J[i].distanceTo(L.J[i + 1]); const k = l / L.reach; if (k > 1.12) long++; } if (prev && B.where === 'floor') tips.forEach((q, i) => { const d = q.distanceTo(prev[i]); if (d > big) big = d; }); prev = tips; if (B.where === 'floor' && mo.level === -1 && S.clipCount(cw = [])) { clip++; for (const k of cw) cws[k] = (cws[k] || 0) + 1; if (!at0) at0 = `${mo.pos.x.toFixed(1)},${mo.pos.z.toFixed(1)}`; }
      if (s && s.glimpsed && s.d < 25) { hidT = 0; lastSeen = [mo.pos.x, mo.pos.z]; f.copy(p.eyePos(f)).sub(S.face.position); f.y = 0; f.normalize(); const a = Math.acos(Math.max(-1, Math.min(1, (f.x * S.faceDir.x + f.z * S.faceDir.z) / (Math.hypot(S.faceDir.x, S.faceDir.z) || 1)))) * 57.3; if (a > 75 && t > 0.6) back += dt; } else { hidT += dt; if (gone === null && hidT > 0.7) gone = t - 0.7; }
    }
    if (lastSeen) D = Math.hypot(mo.pos.x - lastSeen[0], mo.pos.z - lastSeen[1]);
    const w = []; if (what === 'stay' || what === 'back' || what === 'toward') { if (tG === null || tG > 0.6) w.push('did not stand its ground'); if (moved > 0.7) w.push('moved ' + moved.toFixed(1) + ' m first'); }
    if (what === 'stay' && (caught === null || caught < 2.4)) w.push(caught ? 'too soon' : 'never took them'); if (what === 'toward' && (caught === null || caught < 1.4)) w.push(caught ? 'too soon' : 'never took them'); if (what === 'back' && caught !== null) w.push('taken though they backed away');
    if (what === 'far' && (gone === null || gone > 7)) w.push('still in sight'); if (what === 'far' && lastSeen && gone > 0.1 && D < 4) w.push('stayed where last seen'); if (back > 0.25) w.push('its back to them ' + back.toFixed(1) + ' s'); if (clip > 2) w.push('in a wall ' + clip + ' frames from ' + at0 + ' ' + JSON.stringify(cws)); if (long > 2) w.push('a limb longer than it is ' + long); if (big > 0.75) w.push('a hand jumped ' + big.toFixed(2));
    if (w.length) bad++; rows.push(`${w.length ? 'FAIL' : 'ok  '} ${power ? 'power' : 'dark '} ${name}, ${what}: ground ${tG === null ? '-' : tG.toFixed(1)}, taken ${caught === null ? '-' : caught.toFixed(1)}, out of sight ${gone === null ? '-' : gone.toFixed(1)}, ended ${D.toFixed(0)} m from there, back ${back.toFixed(1)}, clip ${clip}, hand ${big.toFixed(2)} | ${plans.join('>')} ${what === 'far' && tG !== null ? '{' + B.log.slice(-7).join(' / ') + '}' : ''}${w.length ? '<< ' + w.join('; ') : ''}`);
    for (let i = 0; i < 400 && G.state !== 'play'; i++) G.game.sim(1 / 30, () => {});
  }
  return { rows, bad };
}, only);
r.rows.forEach((x) => console.log(x)); console.log(r.bad ? r.bad + ' failed' : 'all ok'); await close(); process.exit(r.bad ? 1 : 0);
