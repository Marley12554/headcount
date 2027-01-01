// Hung sheets (world/drape.js): walk through every one of them, at five places along it, slow, running and at a slant, as you, as
// Clyde and as it. Nothing of a sheet may be inside whoever's walking; it must part, and hang still again after; and how long the
// working out takes. Then you, really walking, and Clyde after you.
// usage: npm run dev && NO_DRAW=1 CHROME_PATH=... node tools/drape.mjs      (about a minute)
import { open } from './harness.mjs'; const { ev, close } = await open({ w: 320, h: 180 }); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t); };
const r = await ev(() => {
  const G = __G, P = G.player; G.game.startHeadless(); G.game.frame = () => {}; window.requestAnimationFrame = () => 0; G.audio.play = () => {}; const mo = G.monster, pa = G.partner; mo.update = () => {}; pa.enable(false); const out = []; let ms = 0, steps = 0, worstMs = 0;
  for (const f of G.world.floors.values()) for (const D of f.drapes || []) {
    const runs = new Map(); for (const s of D.sheets) { const k = s.ax + '|' + s.c + '|' + s.r0; if (!runs.has(k)) runs.set(k, s); }
    for (const s of runs.values()) {
      const res = { at: `floor ${f.level}, ${s.ax ? 'z' : 'x'} ${s.c}, from ${s.r0} to ${s.r1}`, inside: 0, where: '', open: 9, rest: 0, nan: false };
      for (const who of ['you', 'clyde', 'it']) for (const [v, slant] of [[1.4, 0], [4.6, 0], [2.6, 0.8]]) for (const u of [0.08, 0.3, 0.5, 0.71, 0.93]) {
        const L = s.r1 - s.r0, p0 = Math.max(s.r0 + Math.min(0.56, L / 2), Math.min(s.r1 - Math.min(0.56, L / 2), s.r0 + L * u)), R = { you: 0.36, clyde: 0.42, it: 0.5 }[who], H = { you: 1.8, clyde: 2, it: 2.3 }[who], far = f.y - 50;
        G.game.tp(s.ax ? p0 : s.c, far, s.ax ? s.c : p0, 0, 0); mo.active = who === 'it'; mo.level = f.level; pa.root.visible = who === 'clyde'; P.zone = { floor: who === 'you' ? f : null }; P.eye = 1.62; for (const q of D.sheets) q.rest();
        let c = -1.4 * (v > 2 && v < 3 ? -1 : 1), dir = -Math.sign(c), p = p0 - slant * 0.7, mo1 = 0; const body = who === 'you' ? P.pos : who === 'it' ? mo.pos : pa.pos, put = () => { body.x = s.ax ? p : s.c + c; body.z = s.ax ? s.c + c : p; body.y = f.y; };
        for (let i = 0; Math.abs(c) < 1.5 && i < 300; i++) {
          c += dir * v / 60; p = Math.max(s.r0 + Math.min(R + 0.06, L / 2), Math.min(s.r1 - Math.min(R + 0.06, L / 2), p + slant * v / 60)); put(); const t = performance.now(); D.update(1 / 60); const e = performance.now() - t; ms += e; steps++; worstMs = Math.max(worstMs, e);
          for (const q of D.sheets) { if (q.ax !== s.ax || q.c !== s.c || !q.awake) continue; mo1 = Math.max(mo1, q.open); for (let a = 0; a < q.X.length; a++) { const y = q.top - (a % 9) * q.dy, x = q.a0 + Math.floor(a / 9) * q.dx + q.X[a]; if (!isFinite(x + q.Z[a])) res.nan = true; if (y < H - 0.1) { const d = Math.hypot(x - p, q.Z[a] * 0 - c * 0), k = R * Math.sqrt(Math.max(0, 1 - (c / R) ** 2)) - d; if (k > res.inside) { res.inside = k; res.where = `${who} at ${v} m/s, ${p.toFixed(2)}, ${c.toFixed(2)} across`; } } } }
        }
        res.open = Math.min(res.open, mo1); P.zone = { floor: null }; mo.active = false; pa.root.visible = false; let t = 0; for (; t < 15 && D.sheets.some((q) => q.awake); t += 1 / 60) D.update(1 / 60); res.rest = Math.max(res.rest, t);
      }
      out.push(res);
    }
  }
  return { out, ms: ms / steps, worstMs, sheets: [...G.world.floors.values()].map((f) => [f.level, (f.drapes || []).reduce((a, d) => a + d.sheets.length, 0), (f.drapes || []).reduce((a, d) => a + d.sheets.reduce((b, s) => b + s.verts, 0), 0)]).filter((q) => q[1]) };
});
for (const q of r.out) say(q.inside < 0.07 && q.open > 0.3 && q.rest < 12 && !q.nan, `${q.at}: parts ${q.open.toFixed(2)} m either side, at most ${(q.inside * 100).toFixed(0)} cm inside anybody${q.inside > 0.03 ? ` (${q.where})` : ''}, still again in ${q.rest.toFixed(1)} s${q.nan ? ', NOT A NUMBER' : ''}`);
console.log(`working it out: ${r.ms.toFixed(2)} ms a frame on this machine, ${r.worstMs.toFixed(1)} at worst; level, sheets, points drawn: ${JSON.stringify(r.sheets)}`);
console.log(bad ? 'FAILED' : 'all ok'); await close(); process.exit(0);
