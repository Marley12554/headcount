// behaviour: creep (incl. over-the-shoulder), hunt -> kill -> respawn, well sighting
import { open } from './harness.mjs';
const { page, ev, gwait, shot, close } = await open();
await ev(() => { const g = __G.game; g.startHeadless(); g.powerOn(); __G.flashlight.toggle(true); __G.director.cool = 1e9; __G.director.insideT = 1e9; });
const st = () => ev(() => { const m = __G.monster, p = __G.player; return { st: m.state, act: m.active, d: +Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z).toFixed(2), closeT: m.enc && m.enc.closeT && +m.enc.closeT.toFixed(1), re: m.enc && m.enc.reaction && m.enc.reaction.kind, gs: __G.state, fear: +p.fear.toFixed(2) }; });
// ---------- creep ----------
let crept = false;
for (let attempt = 0; attempt < 4 && !crept; attempt++) {
  await ev((a) => { __G.monster.vanish(); const spots = [[24, 9], [10, 6], [30, 28], [40, 20]]; const s = spots[a]; __G.game.tp(s[0], 12, s[1], a * 1.3); }, attempt);
  await gwait(0.3);
  const ok = await ev(() => { const m = __G.monster, p = __G.player; const r = m.startCreep(3); if (r) { /* face the player away from it */ p.yaw = Math.atan2(-(p.pos.x - m.pos.x), -(p.pos.z - m.pos.z)) + Math.PI; p.pitch = 0; } return r; });
  console.log('creep start', ok, JSON.stringify(await st()));
  if (!ok) continue;
  // keep the player facing away from it the whole time
  let close = false;
  for (let i = 0; i < 60; i++) {
    await ev(() => { const m = __G.monster, p = __G.player; if (!(m.enc && m.enc.closeT > 0)) p.yaw = Math.atan2(-(m.pos.x - p.pos.x), -(m.pos.z - p.pos.z)) + Math.PI; });
    await gwait(0.5);
    const s = await st();
    if (i % 4 === 0) console.log(' ', i, JSON.stringify(s));
    if (s.st !== 'creep') { console.log('left creep', JSON.stringify(s)); break; }
    if (s.closeT > 11) { close = true; break; }
  }
  if (!close) continue;
  crept = true;
  const g = await ev(() => { const m = __G.monster, p = __G.player, f = m.body.headWorld(); const E = p.eyePos(); const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); const dx = f.x - E.x, dz = f.z - E.z; return { fd: +Math.hypot(dx, dz).toFixed(2), fy: +(f.y - E.y).toFixed(2), ang: +(Math.acos((dx * fx + dz * fz) / Math.hypot(dx, dz)) * 57.3).toFixed(0), side: m.enc.side, lean: m.enc.leaning }; });
  console.log('over shoulder face offset', JSON.stringify(g));
  await shot('c_noglance');
  // glance toward it: 50 degrees toward the side it is on
  await ev(() => { const m = __G.monster, p = __G.player, f = m.body.headWorld(); const want = Math.atan2(-(f.x - p.pos.x), -(f.z - p.pos.z)); let dd = want - p.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); p.yaw += dd * 0.55; });
  await gwait(0.05); await shot('c_shoulder0');
  await ev(() => {}); 
  await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y, f.z); });
  await gwait(0.05); await shot('c_turn');
  for (let i = 0; i < 8; i++) { await gwait(0.5); console.log(' after look', JSON.stringify(await st())); }
}
console.log('creep reached shoulder:', crept);
// ---------- hunt -> kill -> respawn ----------
await ev(() => { __G.monster.vanish(); __G.setFlag && __G.setFlag('maint'); __G.game.tp(24, 12, 9, Math.PI); });
await gwait(0.3);
const hs = await ev(() => { const m = __G.monster, g = __G.world.floors.get(3).grid, p = __G.player; let best = null; for (let k = 0; k < 400; k++) { const x = 2 + Math.random() * 44, z = 2 + Math.random() * 32; const sx = Math.floor(x * 5), sz = Math.floor(z * 5); if (!g.walk[g.si(sx, sz)]) continue; const d = Math.hypot(x - p.pos.x, z - p.pos.z); if (d > 9 && d < 13) { const path = g.findPath(x, z, p.pos.x, p.pos.z, 20000); if (path) { best = { x, z, y: 12 }; break; } } } if (!best) return null; m.startHunt(3, best); return best; });
console.log('hunt from', JSON.stringify(hs));
let killedAt = null, shotKill = false;
for (let i = 0; i < 200; i++) {
  await gwait(0.1);
  const s = await st();
  if (i % 8 === 0 || s.st === 'kill') console.log(' h', i, JSON.stringify(s));
  if (s.st === 'kill' && !shotKill) { await page.waitForFunction(() => __G.monster.t > 0.6, null, { timeout: 60000, polling: 50 }); await shot('k_face'); shotKill = true; killedAt = i; }
  if (shotKill && s.gs === 'play') { console.log('respawned', JSON.stringify(await ev(() => ({ pos: __G.player.pos, cp: __G.checkpoint, deaths: __G.deaths, mon: __G.monster.active })))); break; }
}
// ---------- well ----------
await ev(() => { __G.monster.vanish(); __G.game.tp(20.5, 14, 14.6, Math.PI); });
await gwait(0.5);
const w = await ev(() => { const m = __G.monster; const ok = m.startWell(); return ok && { L: m.enc.L, up: m.enc.up, zone: __G.player.zone.kind }; });
console.log('well', JSON.stringify(w));
if (w) {
  await gwait(0.3);
  // look up/down the well at it
  await ev(() => { const f = __G.monster.body.headWorld(); __G.game.aim(f.x, f.y, f.z); });
  await gwait(0.05); await shot('w_look');
  const s1 = await ev(() => { const m = __G.monster; const s = m._sw; return { faceVis: s && s.faceVis, noticed: s && s.noticed, st: m.state }; });
  console.log('well sense', JSON.stringify(s1));
  for (let i = 0; i < 6; i++) { await gwait(0.4); console.log(' w', JSON.stringify(await st())); }
}
await close();
