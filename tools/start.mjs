// The way in: from the car, down the ramp, the shutter lifted by hand, in with Clyde, and the building shuts behind you both.
// Then the safe room: crouched through both low ways and never standing, the thing never in or through by any route, no catch
// inside it, coming back there, and Clyde's own way in and out.   node tools/start.mjs [only=1,2,..]
import { open } from './harness.mjs';
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean), want = (n) => !only.length || only.includes(String(n));
const { ev, close } = await open({ w: 480, h: 270 });
let bad = 0; const show = (name, r) => { console.log(`== ${name}: ${r.fails.length ? 'FAIL' : 'ok'}`); for (const x of r.rows) console.log('   ' + x); for (const f of r.fails) { bad++; console.log('  - ' + f); } };
await ev(() => {
  window.requestAnimationFrame = () => 0; const G = __G, p = G.player, P = window.__P = {}; G.saves = false;
  document.getElementById('startBtn').click(); G.game.startHeadless(); G.monster.kill0 = G.monster.kill.bind(G.monster);
  P.frame = (keys = {}) => { G.input.keys = keys; G.input.mdx = G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  P.idle = (s, f) => { for (let t = 0; t < s; t += 1 / 30) { P.frame(); if (f && f()) return t; } return null; };
  P.go = (x, z, o = {}) => { let t = 0; const c = o.crouch ? { KeyC: true } : {}; for (; t < (o.max || 20); t += 1 / 30) { const dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < (o.tol || 0.35)) return t; p.yaw = Math.atan2(-dx, -dz); P.frame({ KeyW: true, ...c, ...(o.run ? { ShiftLeft: true } : {}) }); if (o.each) o.each(t); } return null; };
  P.at = () => `${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)} ${p.zone.kind}${p.zone.level ?? ''}`;
  P.pa = () => { const a = G.partner; return `${a.pos.x.toFixed(1)},${a.pos.y.toFixed(1)},${a.pos.z.toFixed(1)} ${a.zone && a.zone.kind} ${a.mode}`; };
});
if (want(1)) show('from the car to the bay', await ev(() => {
  const G = __G, P = __P, p = G.player, w = G.world.ext.way, rows = [], fails = [], pa = G.partner; G.game.settings.partner = true; pa.enable(true);
  G.game.tp(51, 0, 8, Math.PI); pa.place(52, 0, 6, Math.PI); P.idle(0.5);
  for (const [x, z] of [[51, 13], [51, 27], [50.5, 31]]) if (P.go(x, z) === null) fails.push(`stuck on the way to ${x},${z}: ${P.at()}`);
  rows.push(`at the foot of the ramp: ${P.at()}`); if (Math.abs(p.pos.y + 4) > 0.05) fails.push('not at the bottom of the ramp');
  P.go(47, 31, { max: 3 }); if (p.pos.x < 47.9) fails.push('walked through the shutter while it was down: ' + P.at());
  // by the key, the way a player does it
  p.yaw = Math.PI / 2; p.pitch = -0.5; let t = 0; G.input.pressed = { KeyE: true }; for (; t < 4 && !w.open; t += 1 / 30) P.frame({ KeyE: true });
  rows.push(`the shutter: ${w.open ? 'up' : 'still down'} after ${t.toFixed(1)} s of holding, ${(w.k * w.top).toFixed(2)} m`); if (!w.open) fails.push('it did not lift');
  P.idle(1); const t2 = P.go(44, 31); rows.push(`walked in: ${P.at()}, sealed ${!!G.flag('sealed')}, Clyde ${P.pa()}`); if (t2 === null || p.zone.kind !== 'floor') fails.push('did not get in');
  P.go(40, 31); const t3 = P.idle(25, () => G.flag('sealed')); rows.push(`shut behind you ${t3 === null ? 'never' : t3.toFixed(1) + ' s later'}, Clyde ${P.pa()}`); if (!G.flag('sealed')) fails.push('it never shut');
  if (pa.zone.kind !== 'floor') fails.push('Clyde was shut out'); P.idle(2); if (w.k !== 0) fails.push('the shutter is not down: ' + w.k);
  P.go(48, 31, { max: 4 }); if (p.pos.x > 47.2) fails.push('walked out through the shutter: ' + P.at());
  if (G.world.floors.get(0).shutterDoor.k !== 1) fails.push("the lobby's side door is not shuttered");
  return { rows, fails };
}));
if (want(2)) show('the low ways', await ev(() => {
  const G = __G, P = __P, p = G.player, rows = [], fails = []; G.partner.enable(false); if (!G.flag('sealed')) { G.world.floors.get(-1).lockdown(); P.idle(1.5); }
  const c = G.checkpoint; for (const [name, a, b] of [['to the bay', [34.4, 29.5], [37, 29.5]], ['to the storage room', [30.4, 29.5], [28.4, 29.6]]]) {
    G.game.tp(...[a[0], -4, a[1]]); P.idle(0.3); let least = 1; P.go(b[0], b[1], { max: 4, each: () => { if (Math.abs(p.pos.x - 35.5) < 0.12 || Math.abs(p.pos.x - 29.5) < 0.12) least = Math.min(least, p.crouchT); } }); rows.push(`${name}, walking at it without the crouch key: you get down by yourself, ${(least * 100).toFixed(0)}% at the bar`); if (least < 0.6) fails.push(name + ': walked through standing');
    G.game.tp(a[0], -4, a[1]); P.idle(0.3); let low = 9; const t = P.go(b[0], b[1], { crouch: true, max: 8, each: () => { if (Math.abs(p.pos.x - 35.5) < 0.2 || Math.abs(p.pos.x - 29.5) < 0.2) low = Math.min(low, 1.12 - p.eye); } }); rows.push(`${name}, crouched: ${t === null ? 'stuck at ' + P.at() : t.toFixed(1) + ' s'}, eyes ${(low * 100).toFixed(0)} cm under the bar`); if (t === null) fails.push('could not get through ' + name);
    const u = P.go(a[0], a[1], { crouch: true, max: 8 }); if (u === null) fails.push('could not get back in from ' + name);
    G.game.tp(c.x, -4, c.z); for (const [x, z] of [[30.6, 33.4], [30.8, 31.6], a, b]) if (P.go(x, z, { crouch: true, max: 10 }) === null) { fails.push(`from where you start, stuck on the way out ${name}: ${P.at()}`); break; }
  }
  // aimed badly, as on a phone: heading for the opening from an angle, pushing one way the whole time
  let ok = 0, n = 0; const miss = []; for (const [side, x, dir] of [['hatch', 35.5, 1], ['hatch', 35.5, -1], ['door', 29.5, 1], ['door', 29.5, -1]]) for (const off of [-0.7, -0.35, 0, 0.35, 0.7]) { n++;
    const sx = x - dir * 1.3, sz = 29.5 + off, w = G.world.floors.get(-1).grid.nearestWalkable(sx, sz, 0.1); if (!w) { n--; continue; } G.game.tp(sx, -4, sz, 0); P.idle(0.2); p.yaw = Math.atan2(-dir * 1.3, off); for (let t = 0; t < 4 && (p.pos.x - x) * dir < 0.5; t += 1 / 30) P.frame({ KeyW: true }); if ((p.pos.x - x) * dir >= 0.5) ok++; else miss.push(`${side} ${dir > 0 ? 'going east' : 'going west'} from ${off}: ${P.at()}`); }
  rows.push(`from an angle, pushing one way: through ${ok} of ${n}`); if (n < 14 || ok < n) fails.push(`missed the opening: ${miss.join('; ')} (${n} tried)`);
  return { rows, fails };
}));
if (want(3)) show('it can never get in', await ev(() => {
  const G = __G, P = __P, p = G.player, mo = G.monster, B = mo.brain, f = G.world.floors.get(-1), g = f.grid, rows = [], fails = [], S = f.safe, inS = (x, z) => x > S[0] + 0.2 && x < S[2] - 0.2 && z > S[1] + 0.2 && z < S[3];
  G.partner.enable(false); if (!G.flag('sealed')) { f.lockdown(); P.idle(1.5); } G.director.canHunt = () => true; G.tune = { ...G.tune, shy: false, due: true }; let kills = 0; mo.kill = () => { kills++; const s = mo.state; mo.kill0(); if (mo.state === s) kills--; };
  if (mo.candidates(-1).all.some((c) => inS(c[0], c[1]))) fails.push('it counts places in there among those it can go to');
  for (const [x, z] of [[37, 29.5], [28, 29.6], [38, 26], [30.5, 26]]) { const w = g.nearestWalkable(x, z, 2); g.navPrep(); if (g.findPath((w[0] + 0.5) * 0.2, (w[1] + 0.5) * 0.2, 32.4, 34)) fails.push(`a way in from ${x},${z}`); }
  // straight at the gaps, by force, and limbs: how far inside any part of it gets
  let deep = 0, part = ''; const watch = () => { const q = mo.body.points([]), a = (mo.body.arms || []).map((r) => r.hand || r.tip || r.pos).filter((v) => v && v.x !== undefined); for (const [x, , z] of q) if (inS(x, z)) { deep++; part = 'body'; } for (const v of a) if (inS(v.x, v.z)) { deep++; part = 'hand'; } if (inS(mo.pos.x, mo.pos.z)) { deep++; part = 'feet'; } };
  for (const [x, z, dx, name] of [[36.6, 29.5, -1, 'the bay'], [28.4, 29.5, 1, 'the storage room']]) {
    G.state = 'play'; G.game.tp(x + dx * 2.2, -4, z, dx > 0 ? Math.PI / 2 : -Math.PI / 2); mo.active = true; mo.appear(-1, x, z, Math.atan2(dx, 0)); B.where = 'floor'; const x0 = mo.pos.x; for (let i = 0; i < 90; i++) { mo.move(dx * 0.05, (i % 30 - 15) * 0.002); watch(); } rows.push(`pushed at it from ${name}: from x ${x0.toFixed(1)} to ${mo.pos.x.toFixed(2)}`);
    // you a step inside, right in front of it, and it wants you
    mo.appear(-1, x, z, Math.atan2(dx, 0)); B.where = 'floor'; B.believe({ who: 'player', where: 'floor', level: -1, x: p.pos.x, y: -4, z: p.pos.z, kind: 'seen', vx: 0, vz: 0 }); B.setPlan('hunt', 'test', { force: true });
    for (const d of [1.1, 0.75, 2.2]) { G.game.tp((dx > 0 ? 29.5 : 35.5) + dx * d, -4, z, dx > 0 ? Math.PI / 2 : -Math.PI / 2); P.idle(4, () => { watch(); return false; }); } rows.push(`you just inside, it hunting from ${name}: ${B.plan}, ${Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z).toFixed(1)} m off, caught ${kills}`);
  }
  if (kills) fails.push(`caught ${kills} times inside`); if (deep) fails.push(`its ${part} got in, ${deep} frames`);
  return { rows, fails };
}));
if (want(4)) show('caught, and back', await ev(() => {
  const G = __G, P = __P, p = G.player, mo = G.monster, B = mo.brain, rows = [], fails = [], c = G.checkpoint; if (!G.flag('sealed')) { G.world.floors.get(-1).lockdown(); P.idle(1.5); }
  for (let n = 0; n < 3; n++) {
    G.state = 'play'; const [x, z] = [[40, 31], [20, 10], [30, 26]][n]; G.game.tp(x, -4, z, 0); mo.active = true; mo.appear(-1, x - 1, z, Math.PI / 2); B.where = 'floor'; mo.kill0(); const t = P.idle(12, () => G.state === 'play' && mo.state !== 'kill' && mo.state !== 'carry');
    const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z), m = Math.hypot(mo.pos.x - 35.5, mo.pos.z - 31); rows.push(`caught at ${x},${z}: back ${t === null ? 'never' : t.toFixed(1) + ' s later'} at ${P.at()}, it's ${mo.level === -1 ? m.toFixed(0) + ' m from the gap' : 'on ' + mo.level}`); if (t === null || d > 0.4 || p.pos.y > -3.9) fails.push('not back in the safe room');
    let near = 99; P.idle(20, () => { if (mo.level === -1) near = Math.min(near, Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z)); return false; }); rows.push(`   the next 20 s it came no nearer than ${near.toFixed(1)} m (${B.plan})`); if (G.state !== 'play') fails.push('caught again in the safe room');
  }
  return { rows, fails };
}));
if (want(5)) show('Clyde', await ev(() => {
  const G = __G, P = __P, p = G.player, pa = G.partner, rows = [], fails = [], T = G.THREE; G.monster.active = false; G.director.canHunt = () => false; if (!G.flag('sealed')) { G.world.floors.get(-1).lockdown(); P.idle(1.5); }
  pa.enable(true); pa.searchCool = 1e9; G.game.tp(32.4, -4, 34, 0); pa.place(30.6, -4, 34.2, 0); pa.setMode('follow'); P.idle(2);
  const box = new T.Box3(); const v = new T.Vector3(); let hi = 0, who = '', clip = 0, cw = ''; const tall = () => { if (pa.pos.z > 28.6 && (Math.abs(pa.pos.x - 35.5) < 0.12 || Math.abs(pa.pos.x - 29.5) < 0.12)) { pa.root.updateMatrixWorld(true); pa.root.traverse((o) => { if (!o.isMesh || !o.visible || [].concat(o.material).some((m) => m.transparent || m.blending === T.AdditiveBlending)) return; box.setFromObject(o); const door = pa.pos.x < 32, half = door ? 0.35 : 0.46, line = door ? 29.5 : 35.5, q = o.geometry && o.geometry.attributes.position; const seen = (n) => { for (; n; n = n.parent) if (!n.visible) return false; return true; }; if (q && !o.isSkinnedMesh && seen(o)) for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.x - line) > (door ? 0.03 : 0.11)) continue; const c = Math.abs(v.z - 29.5) - half; if (c > clip) { clip = c; cw = `${door ? 'door' : 'hatch'}, ${o.name || (o.parent && o.parent.name) || '?'} ${o.geometry.type} ${[].concat(o.material)[0].type} at height ${(v.y + 4).toFixed(2)}, he stands at ${pa.pos.x.toFixed(2)},${pa.pos.z.toFixed(2)} facing ${pa.yaw.toFixed(2)}, that bit at ${v.x.toFixed(2)},${v.z.toFixed(2)}, speed ${pa.vel ? (pa.vel.x ?? 0).toFixed(2) + "," + (pa.vel.z ?? 0).toFixed(2) : pa.speed} ${pa.mode} gap ${(pa.gapT || 0).toFixed(2)}`; } }
    if (Math.abs((box.min.x + box.max.x) / 2 - (pa.pos.x < 32 ? 29.5 : 35.5)) < 0.12 && box.max.y + 4 > hi) { hi = box.max.y + 4; who = `${o.name || (o.parent && o.parent.name) || '?'} ck ${pa.crouchT.toFixed(2)} duck ${pa.duck.toFixed(2)}`; } }); } };
  for (const [name, way] of [['the bay', [[30.6, 33.4], [30.8, 31.6], [34.4, 29.5], [37, 29.5], [42, 31]]], ['the storage room', [[37, 29.5], [34.4, 29.5], [30.6, 29.6], [28.4, 29.6], [26, 30.8], [21, 30.5]]]]) {
    for (const [x, z] of way) if (P.go(x, z, { crouch: true, max: 12, each: tall }) === null) fails.push('you got stuck at ' + P.at());
    const t = P.idle(75, () => { tall(); return Math.hypot(pa.pos.x - p.pos.x, pa.pos.z - p.pos.z) < 5 && (name === 'the bay' ? pa.pos.x > 35.8 : pa.pos.x < 29.2); }); rows.push(`after you into ${name}: ${t === null ? 'never' : t.toFixed(1) + ' s'} (${P.pa()})`); if (t === null) fails.push(`he never came out into ${name}`);
  }
  // and coming at each from along one edge of it, both ways through
  let off = 0; for (const [x, to, tz] of [[34.5, 43, 31], [36.5, 30.8, 33.5], [30.5, 22, 29.5], [28.5, 34, 33.5]]) for (const z of [29.25, 29.75]) {
    G.game.tp(to, -4, tz, 0); pa.place(x, -4, z, to > x ? -Math.PI / 2 : Math.PI / 2); pa.setMode('follow'); pa.closeUntil = 0; pa.find = null; Object.assign(pa.u || (pa.u = {}), { x: to, y: -4, z: tz, t: G.t, how: 'heard' }); /* (he heard you go through) */ const side = Math.sign(to - x), mid = x > 32 ? 35.5 : 29.5;
    const t = P.idle(20, () => { tall(); return (pa.pos.x - mid) * side > 0.8; }); if (t !== null) off++; else rows.push(`  from ${x},${z} to you at ${to},${tz}: now ${P.pa()}`); }
  rows.push(`from one side of the gap: through ${off} of 8`); if (off < 7) fails.push('coming at it from one side he does not get through');
  rows.push(`his highest point going under: ${hi.toFixed(2)} m, the gap is 1.12 (${who})`); rows.push(`into the sides: ${(clip * 100).toFixed(1)} cm at worst (${cw})`); if (clip > 0.03) fails.push('he goes through the side of it'); if (hi > 1.13) fails.push('he goes through the bar'); if (!hi) fails.push('he was never seen going under');
  return { rows, fails };
}));
console.log(bad ? `${bad} FAILED` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
