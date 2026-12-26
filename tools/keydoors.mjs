// Locked doors and the thing in the building. It used to open any lock and leave the door standing open: you could walk into
// the generator room with no key, and the key was then used up on it later. Now: a room's locked door stays shut to it too,
// and a locked stair door it goes through swings shut behind it, still locked.
// usage: npm run dev && CHROME_PATH=... node tools/keydoors.mjs [minutes=8]
import { open } from './harness.mjs';
const mins = +(process.argv.find((a) => a.startsWith('minutes=')) || 'minutes=8').slice(8);
const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0; const must = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const r = await ev((mins) => {
  window.requestAnimationFrame = () => 0; const G = __G, mo = G.monster, B = mo.brain, out = []; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.director.cool = 1e9;
  const say = (ok, t) => out.push([ok, t]), sim = (s, f) => G.game.sim(s, f), away = () => { G.game.tp(45.4, 0, 8.5, Math.PI / 2, 0); };
  let a0 = 11; Math.random = () => { a0 = (a0 * 16807) % 2147483647; return a0 / 2147483647; };
  // 1. sent to the far side of every locked door in the rooms, from this side: does the door stay shut?
  for (const f of G.world.floors.values()) for (const d of f.doors) { if (!d.lock || d.lock.type === 'never') continue; // (never: the street door, nothing beyond it to come from)
    const g = f.grid, side = (s, k) => { const x = d.axis === 'x' ? d.mid.x : d.c + s * k, z = d.axis === 'x' ? d.c + s * k : d.mid.z, w = g.nearestWalkable(x, z, 1.2); return w && [(w[0] + .5) * .2, (w[1] + .5) * .2]; };
    const w = f.def.name + ' ' + (d.name || d.lock.type) + ` ${d.mid.x.toFixed(1)},${d.mid.z.toFixed(1)} (${d.lock.type})`, L0 = d.lock; let bad1 = 0;
    const P = f.parts ? f.parts() : null, part = (q) => (P ? f.partAt(q[0], q[1]) : 0), did = [];
    for (const s of [1, -1]) { const p = side(s, 1.4), q = side(-s, 1.4); if (!p || !q || Math.hypot(p[0] - q[0], p[1] - q[1]) < 1) continue; const inside = P && part(p) !== P.main; if (inside && d.lock.type === 'exit') continue; /* (its far side is the grounds: it's never out there) */ let opened = 0;
      away(); mo.reset(); mo.active = true; mo.appear(f.level, p[0], p[1], 0); B.where = 'floor'; B.plan = 'goto';
      for (let t = 0; t < 14; t += 1 / 30) { if (t === 0 || !B.legs && t < 6) B.go({ where: 'floor', level: f.level, x: q[0], z: q[1] }, { speed: 2.2 }); if (B.legs) B.walk(1 / 30); if (mo.shutBehind) mo.shutBehind(1 / 30); G.t += 1 / 30; d.update(1 / 30); if (d.openAmt > .1) opened = 1; }
      const shutNow = !d.isOpen && d.openAmt < .02, okd = inside ? shutNow : !opened; if (d.monsterOk === false && opened) bad1 = 1; if (!okd) bad1 = 1; did.push(inside ? `from inside ${opened ? 'it gets out' : 'it stays in'}, door ${shutNow ? 'shut and locked again' : 'LEFT OPEN, lock still on it'}` : `from outside ${opened ? 'IT OPENED IT' + (shutNow ? '' : ' AND LEFT IT OPEN, lock still on it') : 'stays shut to it'}`); d.setAngle(0); }
    say(did.length > 0 && !bad1 && d.lock === L0, `${w}: ${did.join('; ') || 'NOT TRIED from either side'}`); d.lock = L0; }
  // 2. left to itself, with you in the lobby and then downstairs: is a locked door ever found standing open?
  mo.reset(); const seen = {}; let left = 0; const all = () => { const o = []; for (const f of G.world.floors.values()) o.push(...f.doors); for (const s of G.world.stairs) for (const d of s.doors.values()) o.push(d); return o; }, D = all(), since = new Map();
  for (const [L, x, z] of [[0, 12, 20.7], [-1, 14, 20], [-1, 30, 25]]) { const w = G.world.floors.get(L).grid.nearestWalkable(x, z, 2); if (!w) { say(false, `nowhere to stand on ${L} at ${x},${z}`); continue; } G.game.tp((w[0] + .5) * .2, L * 4, (w[1] + .5) * .2, 0, 0); G.state = 'play';
    sim(mins * 20, () => { if (G.state !== 'play') { return; } for (const d of D) if (d.lock && d.lock.type !== 'never' && d.openAmt > .15) { const t = (since.get(d) || 0) + 1 / 30; since.set(d, t); const k = `${d.level + (d.level >= 0 ? 1 : 0)} ${d.name || d.lock.type}`; seen[k] = Math.max(seen[k] || 0, t); } else since.delete(d); }); }
  const long = Object.entries(seen).map(([k, v]) => `${k} ${v.toFixed(1)} s`); say(!Object.values(seen).some((v) => v > 5), `${mins} minutes left to itself: locked doors seen open: ${long.join(', ') || 'none'}`);
  return out;
}, mins);
r.forEach(([ok, t]) => must(ok, t)); console.log(bad ? `${bad} FAILED` : 'all ok'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
