// How much Clyde talks over somebody's first run through the building (the same walk as firstrun.mjs), what about, whether you could
// read it, and whether he keeps quiet when he should: every line he really says, with where you both are and how well it reached you.
// usage: npm run dev && CHROME_PATH=... node tools/clydetalk.mjs [seeds=1] [part=1] (how much of each stage) [log] (every line)
import { open } from './harness.mjs';
import { walk } from './walker.mjs';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) || `${k}=${d}`).slice(k.length + 1), log = process.argv.includes('log');
const seeds = arg('seeds', '1').split(',').map(Number), k = +arg('part', '1');
const stages = [{ L: -1, secs: 440 * k }, { L: 0, secs: 80 * k, power: true }, { L: 1, secs: 500 * k, job: ['wall', 250 * k] }, { L: 2, secs: 320 * k, job: ['roof', 25] }];
const { ev, page, close } = await open({ w: 320, h: 180 }), all = [];
const hook = () => { const pa = __G.partner; if (pa.talkLog) return; const G = __G, LG = pa.talkLog = window.__TL = [], u0 = pa.updateTalk; let c0 = null, rec = null;
  pa.updateTalk = function (dt) { u0.call(this, dt); const c = this.cur, el = this.ui.talk;
    if (c && c !== c0) { const mo = G.monster, z = (q) => (q ? q.kind + (q.level ?? '') : '-'), B = mo.brain; rec = { t: G.t, kind: c.by || c.kind, text: c.text, w: !!c.whisper, me: z(this.zone), you: z(G.player.zone), d: +this.pos.distanceTo(G.player.pos).toFixed(1), dm: mo.active ? +mo.pos.distanceTo(G.player.pos).toFixed(1) : 99, same: B.where === 'floor' && mo.level === Math.round(G.player.pos.y / 4), plan: B.plan, hid: G.hiding && G.hiding.state !== 'out', T: 0, shown: 0 }; LG.push(rec); }
    if (c && rec) { rec.T += dt; if (el.classList.contains('show') && !el.classList.contains('gone') && !(c.lost > 0.25)) rec.shown += dt; } c0 = c; };
  const d0 = G.game.sim; pa.alone = { t: 0, with: 0 }; G.game.sim = function (dt, ...a) { const r = d0.call(this, dt, ...a); if (G.state === 'play') { pa.alone.t += dt; if (pa.enabled && pa.alive && !pa.dead && pa.pos.distanceTo(G.player.pos) < 10) pa.alone.with += dt; } return r; }; };
for (const seed of seeds) {
  await page.reload(); await page.waitForFunction(() => window.__G && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 }); await ev(hook);
  let r, err = ''; for (let n = 0; n < 40; n++) { r = await ev(walk, ['walk', seed + n * 1000, 2, true, 'first', false, false, false, 'hide', n > 0, null, n > 0, { stages, wait: 4, gen: true, work: true, pad: true }]); if (r.over) break; }
  const [L, A] = await ev(() => [__TL, __G.partner.alone]), min = A.t / 60; all.push({ L, A });
  const gaps = L.map((q, i) => q.t - (i ? L[i - 1].t : L[0].t)).sort((a, b) => a - b), kinds = {}; for (const q of L) kinds[q.kind || q.text] = (kinds[q.kind || q.text] || 0) + 1;
  const seen = {}, rep = []; for (const q of L) { if (seen[q.text] !== undefined) rep.push([q.text, Math.round(q.t - seen[q.text])]); seen[q.text] = q.t; }
  const unread = L.filter((q) => q.shown < q.T * 0.5);
  console.log(`seed ${seed}: ${min.toFixed(1)} min (${(A.with / 60).toFixed(1)} with him near), ${L.length} lines, ${(L.length / min).toFixed(2)} a minute; longest silence ${Math.round(gaps[gaps.length - 1])} s; ${L.length - Object.keys(seen).length} said before${rep.length ? ', soonest after ' + Math.min(...rep.map((q) => q[1])) + ' s' : ''}; not readable ${unread.length}; ${err}`);
  const near = L.filter((q) => q.same && q.dm < 14), hid = L.filter((q) => q.hid); console.log(`   with it within 14 m on your floor: ${near.length} (${near.filter((q) => !q.w).length} out loud), while you hid ${hid.length}`);
  console.log('   ' + Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${a} ${b}`).join(', '));
  if (log) for (const q of L) console.log(`   ${(q.t / 60).toFixed(2)} ${q.kind || ''}${''} [${q.me}, you ${q.you}, ${q.d} m${q.same && q.dm < 25 ? ', it ' + q.dm + ' m ' + q.plan : ''}${q.w ? ', whisper' : ''}${q.hid ? ', HID' : ''}${q.shown < q.T * 0.5 ? ', UNREAD ' + (q.shown / q.T).toFixed(2) : ''}] ${q.text}`);
}
const m = all.reduce((a, q) => a + q.A.t, 0) / 60, n = all.reduce((a, q) => a + q.L.length, 0); console.log(`== ${n} lines in ${m.toFixed(0)} min: ${(n / m).toFixed(2)} a minute`);
await close(); process.exit(0);
