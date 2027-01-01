// A first-timer who knows nothing: no sound, no Clyde, a phone's screen, and nobody in the building. They see what a phone
// shows them (walls and shut doors in the way), read a sign once its letters are big enough on that screen, pick up what's in
// front of them, and otherwise go and look where they haven't been. How long is each thing to find, and where do they get stuck?
// It's a model of somebody looking, not somebody: it never overlooks a thing it can see, and never misreads one.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/lost.mjs [seeds=1,2,3] [log]
import { open } from './harness.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), log = process.argv.includes('log');
const { ev, page, close } = await open({ w: 812, h: 375 });
const all = [];
for (const seed of arg('seeds', '1,2,3').split(',').map(Number)) {
  if (all.length) { await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 280000 }); }
  const r = await ev((seed) => {
    const G = __G, T = G.tower, p = G.player, W = G.world; window.requestAnimationFrame = () => 0;
    let q = seed * 7919 + 1; const rnd = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    G.game.startHeadless(); G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.canHunt = () => false; G.director.cool = 1e9; G.partner.enable(false); G.setFlag('sealed');
    for (const f of W.floors.values()) for (const d of f.doors) if (d.name !== 'haverly') d.monsterOk = true; // (Clyde's kind of map leaves out the doors that only you open)
    // ---- eyes, and what they've seen (the same kind of map Clyde makes for himself)
    const me = { pos: p.pos, yaw: 0, headYaw: 0, crouchT: 0, tense: 0, speed: 0, lockedDoors: new Set(), avoidCost: () => null, opensHere: () => false, get zone() { return p.zone; } }, M = new G.partner.map.constructor(me);
    let time = 0; const out = [], stuck = [], bumps = [], looked = new Map(), px = 375 / 2 / Math.tan((G.cam.fov * Math.PI / 180) / 2);
    const floor = () => W.floors.get(p.level ?? Math.round(p.pos.y / 4)), held = () => { const x = p.pos.x, y = p.pos.y, z = p.pos.z; G.game.sim(1 / 30, () => {}); p.pos.set(x, y, z); p.vel.set(0, 0); }, tick = (dt) => { held(); G.t += Math.max(0, dt - 1 / 30); time += dt; };
    // (they're held where they are while the doors move: whether you fit through somewhere is other tests' business)
    const lineTo = (x, y, z, far, wide) => { const f = floor(), dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d > far) return 0; if (d > 0.9 && Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - me.yaw), Math.cos(Math.atan2(-dx, -dz) - me.yaw))) > wide) return 0; const k = Math.max(0, 1 - 0.35 / Math.max(d, 0.01)); return f.grid.losBlocked(p.pos.x, 1.6, p.pos.z, p.pos.x + dx * k, Math.min(Math.max(y, 1.25), 1.9), p.pos.z + dz * k) ? 0 : d || 0.01; };
    const sees = (o, wide = 0.95) => o.clear ? o.clear(p.pos) && Math.hypot(o.x - p.pos.x, o.z - p.pos.z) < 5 : lineTo(o.x, o.y, o.z, o.far || 6, wide) > 0 && (!o.from || o.from(p.pos));
    // a sign: big enough on the screen (7 px capitals), not too much from the side, in the torch's reach
    const reads = (s, wide = 0.95) => { const d = lineTo(s.x + Math.sin(s.ry) * 0.2, s.y, s.z + Math.cos(s.ry) * 0.2, 14, wide); if (!d) return false; if (s.line) return d < 3.5; const c = ((p.pos.x - s.x) * Math.sin(s.ry) + (p.pos.z - s.z) * Math.cos(s.ry)) / Math.hypot(p.pos.x - s.x, p.pos.z - s.z); return (s.flag || c > 0.35) && s.cap / d * px >= 7; };
    // what they've been close enough to, to notice something small lying there
    const cells = (f) => { let b = looked.get(f.level); if (!b) looked.set(f.level, b = new Uint8Array(f.grid.W * f.grid.Hc)); return b; };
    const glance = () => { const f = floor(), g = f.grid, b = cells(f); for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) { const cx = Math.floor(p.pos.x) + u, cz = Math.floor(p.pos.z) + v; if (u * u + v * v > 17 || !g.inC(cx, cz) || b[g.ci(cx, cz)]) continue; const a = Math.atan2(-(cx + 0.5 - p.pos.x), -(cz + 0.5 - p.pos.z)) - me.yaw; if (u * u + v * v > 1 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.9) continue; if (!g.losBlocked(p.pos.x, 1.6, p.pos.z, cx + 0.5, 1.6, cz + 0.5)) b[g.ci(cx, cz)] = 1; } };
    const unlooked = (f) => { const g = f.grid, b = cells(f), k = M.bits(f.level), C = []; for (let i = 0; i < b.length; i++) if (k[i] && !b[i] && !skip.has(f.level + ':' + i)) { const cx = i % g.W + g.X0, cz = ((i / g.W) | 0) + g.Z0; if (g.navOk(cx * 5 + 2, cz * 5 + 2)) C.push({ i, x: cx + 0.5, z: cz + 0.5, d: Math.hypot(cx + 0.5 - p.pos.x, cz + 0.5 - p.pos.z) }); } C.sort((a, c) => a.d - c.d);
      for (const c of C) { const w = M.grid(f).findPath(p.pos.x, p.pos.z, c.x, c.z); if (w && Math.hypot(w[w.length - 1][0] - c.x, w[w.length - 1][1] - c.z) < 0.8) { let l = 0; for (let j = 1; j < w.length; j++) l += Math.hypot(w[j][0] - w[j - 1][0], w[j][1] - w[j - 1][1]); return { path: w, len: l, id: f.level + ':' + c.i }; } skip.add(f.level + ':' + c.i); } return null; }, skip = new Set();
    let goal = null; const known = {}; // what the signs have told them: name -> where
    const ALL = []; // everything there'll be to find, by floor: what they pass on the way to something else, they remember
    const notice = (wide) => { const L = Math.round(p.pos.y / 4); for (const g of ALL) if (g.L === L) { if (!g.seen && sees(g, wide)) g.seen = true; for (const s of g.signs || []) if (!known[s.t] && reads(s, wide)) { known[s.t] = s; time += 0.8; } } return !!goal && sees(goal, wide); };
    const lookRound = () => { const y0 = me.yaw; for (let k = 0; k < 12; k++) { me.yaw = y0 + k * 0.5236; M.see(floor(), 40); glance(); tick(0.12); if (notice(0.6)) return true; } me.yaw = y0; return false; };
    // along a way, looking about as they go. true if they see what they're after
    const go = (path, near = 0.3, blind = false) => {
      let ox = 0, oz = 0, bump = 0; for (let j = 1; j < path.length; j++) for (let guard = 0; guard < 400; guard++) {
        const dx = path[j][0] - p.pos.x, dz = path[j][1] - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.12) break; const s = Math.min(d, 0.19);
        for (const dr of floor().doors) if (!dr.isOpen && Math.hypot(dr.mid.x - p.pos.x - dx / d * 0.5, dr.mid.z - p.pos.z - dz / d * 0.5) < 0.65) { if (dr.lock && !opens(dr)) { me.lockedDoors.add(dr); tick(1.5); return 'locked'; } dr.lock = null; dr.open(p.pos.x, p.pos.z, 1); for (let k = 0; k < 24; k++) held(); time += 0.8; }
        if (guard % 12 === 0) { if (guard && Math.hypot(p.pos.x - ox, p.pos.z - oz) < 0.4) { bumps.push(`${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); if (d < 1.2 || ++bump > 6) return 'bump'; G.game.tp(path[j][0], p.pos.y, path[j][1], me.yaw, 0); break; } ox = p.pos.x; oz = p.pos.z; }
        G.game.tp(p.pos.x + dx / d * s, p.pos.y, p.pos.z + dz / d * s, me.yaw = Math.atan2(-dx, -dz), 0); M.see(floor(), 14); glance(); tick(0.1); if (!blind && notice()) return 'seen';
      } return 'there'; };
    const opens = (d) => { const l = d.lock; if (l.type === 'key') return G.has(l.id); if (l.type === 'card') return !!l.card && G.has(l.card); if (l.type === 'oneway' || l.type === 'thumb') return d.sideOf(p.pos.x, p.pos.z) === l.side; if (l.type === 'jammed') return G.has('crowbar'); return false; };
    // find it: seen, go to it. Read where it is, make for there. Neither: a map on the wall, or somewhere new
    const find = (g, limit = 600) => { goal = g; M.tried.clear(); M.again = 0; const t0 = time, f = floor(); let how = 'looking', legs = 0, odd = 0, hunch = null; 
      if (g.told) known[g.told.t] = g.told;
      if (g.seen) how = 'passed it before'; else if (!lookRound()) for (; time - t0 < limit;) {
        const s = (g.signs || []).concat(g.told ? [g.told] : []).map((o) => known[o.t]).find(Boolean); let e = null;
        if (s) { how = 'sign ' + s.t; const v = M.grid(f), w = v.findPath(p.pos.x, p.pos.z, s.to ? s.to[0] : s.x + Math.sin(s.ry), s.to ? s.to[1] : s.z + Math.cos(s.ry)); if (w && !s.been) { const o = go(w); if (o === 'seen') break; if (g.door && o === 'there' && Math.hypot(g.door[0] - p.pos.x, g.door[1] - p.pos.z) < 2) { const d = f.doors.find((q) => Math.hypot(q.mid.x - g.door[0], q.mid.z - g.door[1]) < 0.7); if (d && d.lock && !opens(d)) { me.lockedDoors.add(d); tick(1.5); out.push([g.name, +(time - t0).toFixed(0), 'its door, locked (' + s.t + ')', legs]); return 'locked'; } } if (o === 'there') s.been = true; if (lookRound()) break; } }
        const b = M.boardToRead(f); if (b) { const w = M.grid(f).findPath(p.pos.x, p.pos.z, b.x, b.z); if (w && go(w) === 'seen') break; M.read.add(f.level); M.learnBoard(f); tick(5); if (g.room) { known[g.room.t] = Object.assign({ ry: 0 }, g.room); (g.signs = g.signs || []).push(g.room); } continue; }
        // (no two people start the same way: half go by whatever opens up, half keep on at one side of the building for a while)
        if (legs % 5 === 0) hunch = rnd() < 0.5 ? [f.grid.X0 + rnd() * f.grid.W, f.grid.Z0 + rnd() * f.grid.Hc] : null;
        e = M.edge(f, s ? s.x : hunch ? hunch[0] : null, s ? s.z : hunch ? hunch[1] : 0);
        // something small: over the room they're in before the next one
        if ((g.far || 6) <= 6 || !e) { const u = unlooked(f); let l = 1e9; if (e) { l = 0; for (let j = 1; j < e.path.length; j++) l += Math.hypot(e.path[j][0] - e.path[j - 1][0], e.path[j][1] - e.path[j - 1][1]); } if (u && u.len < l + 2) { const o = go(u.path); skip.add(u.id); legs++; if (o === 'seen' || lookRound()) break; continue; } }
        if (!e) { for (let k = 0; k < 40; k++) tick(0.1); e = M.edge(f, null, 0); if (!e) { stuck.push(`${g.name}: nowhere new left to look, at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); return false; } }
        const end = e.path[e.path.length - 1]; if (Math.hypot(end[0] - e.x, end[1] - e.z) > 1) { M.tried.set(e.key, G.t + 240); time += 0.2; G.t += 0.2; if (++odd > 300) { stuck.push(`${g.name}: no way on, at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); return false; } continue; }
        const o = go(e.path); legs++; if (o === 'seen') break; if (o === 'locked' && g.door && Math.hypot(g.door[0] - p.pos.x, g.door[1] - p.pos.z) < 2) { out.push([g.name, +(time - t0).toFixed(0), 'its door, locked', legs]); return 'locked'; } if (o === 'there') { M.give(e.key); if (lookRound()) break; } if (rnd() < 0.15) tick(1 + rnd() * 2);
      }
      const secs = time - t0; if (secs >= limit) { stuck.push(`${g.name}: still not found after ${limit} s`); out.push([g.name, secs, 'NOT FOUND']); G.game.tp(...g.stand, 0); return false; }
      if (how === 'looking' || !known[(g.signs || [{}])[0] && how.slice(5)]) how = how === 'looking' ? 'looking' : how; out.push([g.name, +secs.toFixed(0), how, legs]);
      const w = M.grid(f).findPath(p.pos.x, p.pos.z, g.at ? g.at[0] : g.x, g.at ? g.at[1] : g.z) || f.grid.findPath(p.pos.x, p.pos.z, g.at ? g.at[0] : g.x, g.at ? g.at[1] : g.z); if (w && !g.far2) { const o = go(w, 0.3, true); if (o === 'locked') return 'locked'; } return true; };
    const back = (x, z, name) => { const t0 = time, w = M.grid(floor()).findPath(p.pos.x, p.pos.z, x, z) || floor().grid.findPath(p.pos.x, p.pos.z, x, z); goal = null; if (w) go(w, 0.3, true); if (name) out.push([name, +(time - t0).toFixed(0), 'knows the way', 0]); };
    // the painted lines on the floor: a name on one is read from close by, and then they follow the line, to where it ends
    const LN = (L, t) => (W.floors.get(L).signs.lines || []).filter((l) => l.text === t && l.names).flatMap((l) => l.names.map(([s0], i) => { const g = l.seg.find((q) => s0 >= q.a && s0 <= q.a + q.l) || l.seg[l.seg.length - 1], full = (W.floors.get(L).signs.lines || []).find((o) => o.text === t && !o.quiet) || l, e = full.pts[full.pts.length - 1]; return { t: `line: ${t} ${l.quiet ? 'b' : 'a'}${i}`, line: 1, x: g.q[0] + g.d[0] * (s0 - g.a), y: 1.3, z: g.q[1] + g.d[1] * (s0 - g.a), ry: 0, cap: 0.1, to: e }; }));
    const E = Math.PI / 2, item = (f) => { const it = G.interact.items.find(f), o = typeof it.pos === 'function' ? it.pos() : it.pos; return { x: o.x, y: o.y - Math.round((o.y - 1) / 4) * 4, z: o.z }; };
    const nw = W.floors.get(-1).doors.find((d) => d.name === 'fuel').hinge === 0; // (the build with the clues in the building)
    const N = (L, g) => Object.assign(g, { L });
    const GEN = [{ t: 'GENERATOR', x: 29.4, y: 2.42, z: 10.5, ry: -E, cap: 0.15 }], gen = { x: 32.1, y: 1.2, z: 5 }, room = { t: 'map: GENERATOR', x: 28.4, z: 10.5, to: [28.4, 10.5] };
    const valve = { x: 44.7, y: 1.25, z: 14.5 };
    const SEC = { t: 'SECURITY', x: 8.5, y: 2.42, z: 12.4, ry: Math.PI, cap: 0.1 };
    const wall = { x: 14.5, y: 1.1, z: 26.3 }, two = item((q) => q.patch === 2), one = item((q) => q.patch === 1);
    const hd = W.floors.get(2).doors.find((d) => d.before || d.name === 'haverly') || { mid: { x: 41.5, z: 8.5 } };
    ALL.push(
      N(-1, { name: 'the generator', ...gen, at: [31.2, 5], signs: GEN.concat(LN(-1, 'GENERATOR')), room, door: [29.5, 10.5], stand: [28.4, -4, 10.5] }),
      N(-1, { name: 'its red key', ...item((q) => q.keyId === 'genkey'), x: 28.8, far: 5, signs: nw ? [{ t: 'FACILITIES OFFICE', x: 20.5, y: 2.42, z: 8.6, ry: 0, cap: 0.1, to: [20.5, 7.2] }] : [], stand: [28, -4, 5] }),
      N(-1, { name: 'the fuel valve', ...valve, at: [43.6, 14.7], far: 5, clear: nw ? (o) => o.x > 40.6 && o.x < 44 && o.z > 13 && o.z < 17 : (o) => o.x > 41.9 && o.x < 44 && o.z > 15.4 && o.z < 17, signs: nw ? [{ t: 'FUEL STORAGE', x: 40.4, y: 2.5, z: 15.5, ry: -E, cap: 0.16, to: [39.6, 15.4] }] : [], stand: [43.6, -4, 14.7] }),
      N(-1, { name: 'the elevator', x: 24.5, y: 1.2, z: 13.4, at: [24.6, 12.4], far: 9, signs: [], stand: [24.6, -4, 12.4] }),
      N(-1, { name: 'a stair door up', x: 18.4, y: 1.2, z: 20.5, at: [17.2, 20.6], far: 8, signs: [{ t: 'STAIR A', x: 18.4, y: 2.32, z: 19.7, ry: -E, cap: 0.12, flag: true, to: [17.2, 20.6] }], stand: [17.2, -4, 20.6] }),
      N(0, { name: 'the switch in security', ...item((q) => q.verb === 'Turn' && q.level === 0), at: [9.4, 16.2], far: 5, signs: [SEC], stand: [9.4, 0, 16.2] }),
      N(1, { name: 'the walled-up rooms', x: one.x, y: 1.2, z: one.z - 0.3, at: [12.5, 25.2], far: 7, signs: [{ t: 'WELLBEING CONVERSATIONS', x: 14.5, y: 2.3, z: 26.4, ry: Math.PI, cap: 0.05 }], stand: [12.5, 4, 25.2] }),
      N(1, { name: 'the crowbar', ...item((q) => q.itemName === 'Crowbar'), y: 1.85, at: [14.2, 20.9], far: 6, stand: [14.2, 4, 20.6] }),
      N(2, { name: 'his door', x: hd.mid.x, y: 1.2, z: hd.mid.z + 0.3, at: [hd.mid.x, hd.mid.z + 1.1], far: 8, signs: [{ t: 'R. HAVERLY', x: 39.3, y: 1.6, z: 8.62, ry: 0, cap: 0.05 }], stand: [hd.mid.x, 8, hd.mid.z + 1.1] }),
      N(2, { name: 'the note about the release', x: 43.97, y: 1.06, z: 11.06, at: [43.2, 11.3], far: 3.2, stand: [43.2, 8, 11.3] }),
      N(2, { name: 'his green key', x: 41.6, y: 0.75, z: 2.5, at: [41.6, 3.5], far: 5, stand: [41.6, 8, 3.5] }),
      N(3, { name: 'the platform', x: 38.0, y: 1.2, z: 3.0, at: [37.2, 3.1], far: 12, signs: [], stand: [37.2, 12, 3.1] }),
    );
    // ---- the basement
    G.game.tp(38.5, -4, 30.5, 0, 0); M.see(floor(), 60);
    let g = find(ALL[0]);
    if (g !== true) { find(ALL[1]); }
    G.give('genkey', 'Key', ''); me.lockedDoors.clear(); if (g !== true) { back(28.6, 10.5); back(31.2, 5, 'back to the generator with it'); } else back(31.2, 5);
    tick(14); // the card on it, and a try at it: dry
    find(ALL[2]); tick(6); G.setFlag('fuelValve');
    back(31.2, 5, 'back to the generator'); tick(50); G.game.powerOn();
    // ---- up. The elevator's on hold: what does it say about it?
    find(ALL[3]);
    const plateHere = reads({ x: 25.56, y: 1.5, z: 13.38, ry: Math.PI, cap: 0.034 }, 1.5); tick(4);
    find(ALL[4]); tick(12); G.game.tp(17, 0, 20.6, E, 0);
    find(ALL[5]); tick(3); G.setFlag('liftReset'); back(24.6, 12.4, 'back to the elevator'); tick(14);
    // ---- the people floor
    G.game.tp(24.6, 4, 12.3, 0, 0); M.v = M.vf = null;
    find(ALL[6]); tick(3);
    find(ALL[7]); G.give('crowbar', 'Crowbar', ''); back(14.5, 25.3, 'back to the wall'); tick(35 + 15);
    back(24.6, 12.4, 'back to the elevator'); G.give('card2', 'Card', ''); tick(12);
    // ---- the top floor
    G.game.tp(24.6, 8, 12.3, 0, 0); M.v = M.vf = null;
    find(ALL[8]); tick(4);
    find(ALL[9]); tick(6); back(45.2, 10.3, 'round the desk'); tick(6); hd.lock = null; hd.monsterOk = true; hd.open(hd.mid.x, hd.mid.z + 2, 1, true); for (let k = 0; k < 60; k++) held(); back(41.5, 7.2);
    find(ALL[10]); tick(10); G.give('bmukey', 'Key', '');
    // ---- the roof
    back(17.2, 20.6, 'back to Stair A'); tick(12); G.game.tp(16.9, 12, 20.6, E, 0); M.v = M.vf = null;
    find(ALL[11]);
    return { bumps, out, stuck, time, plateHere, px: +px.toFixed(0), nw };
  }, seed);
  all.push(r); console.log(`seed ${seed} (${r.nw ? 'clues in the building' : 'the lines tell you'}): ${(r.time / 60).toFixed(1)} min of finding and walking${r.stuck.length ? '; STUCK: ' + r.stuck.join('; ') : '; never stuck'}`);
  if (log && r.bumps.length) console.log('    bumped at', r.bumps.join(' '));
  if (log) for (const o of r.out) console.log('   ', o[0].padEnd(32), String(Math.round(o[1])).padStart(4) + ' s ', o[2], o[3] ? `(${o[3]} looks)` : '');
}
const names = [...new Set(all.flatMap((r) => r.out.map((o) => o[0])))];
console.log('\nseconds to find, each run:'); for (const n of names) { const v = all.map((r) => { const o = r.out.find((x) => x[0] === n); return o ? Math.round(o[1]) : '-'; }); console.log('  ' + n.padEnd(32), v.map((x) => String(x).padStart(4)).join(' ')); }
console.log(all.some((r) => r.stuck.length) ? 'STUCK somewhere' : 'ok: nobody got stuck'); process.exitCode = all.some((r) => r.stuck.length) ? 1 : 0;
await close();
