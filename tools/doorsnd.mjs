// The doors as they're heard in the game: a door of each kind, opened and shut at an ordinary pace and then eased, recorded as it leaves for
// the speaker. Says how loud each is, and how much of it is sharp. A folder gets the recordings (.webm), and when things happened in them.
//   npm run dev && NO_DRAW=1 node tools/doorsnd.mjs [folder] [kinds, e.g. steel,wood]
import fs from 'fs'; import { execFileSync } from 'child_process'; import { open } from './harness.mjs';
const dir = process.argv[2] || '/tmp/doors', kinds = (process.argv[3] || 'fire,steel,wood,exec,glass,gate').split(','), SR = 44100; fs.mkdirSync(dir, { recursive: true });
const { ev, close, errs } = await open({ w: 320, h: 180 }); let bad = 0;
await ev(async () => { const G = __G; G.game.startHeadless(); G.game.powerOn(); G.world.floors.get(0).sealInstant(); G.director.cool = 1e9; G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; if (G.partner) G.partner.enable(false); G.audio.init(); await new Promise((q) => setTimeout(q, 6500)); });
for (const kind of kinds) {
  const r = await ev(async (kind) => {
    const G = __G, A = G.audio, wait = (s) => new Promise((q) => setTimeout(q, s * 1000)); let d = null, L = 0;
    for (const [l, f] of G.world.floors) { const c = (f.doors || []).filter((x) => x.kind === kind && !x.lock && !(x.broken) && x.mid); if (c.length && (!d || l === (kind === 'wood' ? 1 : -1))) { d = c[0]; L = l; } }
    if (!d) { for (const s of G.world.stairs) if (kind === 'fire') { d = s.door(-1); L = -1; } } if (!d) return null;
    const px = d.axis === 'x' ? d.mid.x : d.mid.x + 1.5, pz = d.axis === 'x' ? d.mid.z + 1.5 : d.mid.z; d.setAngle(0); d.crk = false; G.game.tp(px, d.y, pz, Math.atan2(-(d.mid.x - px), -(d.mid.z - pz)) , 0); await wait(1.5);
    const o = A.ctx.createMediaStreamDestination(), m = new MediaRecorder(o.stream, { audioBitsPerSecond: 256000 }), c = [], at = []; A.gate.connect(o); m.ondataavailable = (e) => c.push(e.data); let t0;
    await new Promise((q) => { m.onstart = () => { t0 = performance.now(); q(); }; m.start(); });
    const snd = d.sound.bind(d); d.sound = (w, p) => { at.push([w, !!(p && p.quiet), (performance.now() - t0) / 1000]); return snd(w, p); };
    await wait(0.8); for (const [v, q] of [[1, false], [0.5, true]]) { d.open(px, pz, v, q); await wait(q ? 2.6 : 1.7); d.close(v, q); await wait(q ? 2.8 : 2); }
    delete d.sound; await new Promise((q) => { m.onstop = q; m.stop(); }); A.gate.disconnect(o); const u = new Uint8Array(await new Blob(c).arrayBuffer()); let s = ''; for (const x of u) s += String.fromCharCode(x); return { s: btoa(s), at, L };
  }, kind);
  if (!r) { console.log(kind, 'no such door'); continue; }
  const f = `${dir}/${kind}`; fs.writeFileSync(f + '.webm', Buffer.from(r.s, 'base64')); fs.writeFileSync(f + '.json', JSON.stringify(r.at));
  const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f + '.webm', '-f', 'f32le', '-ac', '1', '-ar', '' + SR, '-'], { maxBuffer: 1e9 }), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))), dB = (v) => (20 * Math.log10(v + 1e-9)).toFixed(0);
  for (const [w, q, t] of r.at) {
    const a = Math.max(0, Math.floor((t - 0.05) * SR)), z = Math.min(x.length, a + Math.floor(0.9 * SR)), N = 2205; let pk = 0, m = 0, at = 0, lp = 0, lp2 = 0, hi = 0, all = 0, hpk = 0; const k = 1 - Math.exp(-6.283 * 2000 / SR);
    for (let i = a; i + N < z; i += N >> 1) { let e = 0; for (let j = i; j < i + N; j++) e += x[j] * x[j]; if (e > m) { m = e; at = i; } } for (let i = a; i < z; i++) { lp += k * (x[i] - lp); lp2 += k * (lp - lp2); const h = x[i] - lp2; hi += h * h; all += x[i] * x[i]; pk = Math.max(pk, Math.abs(x[i])); hpk = Math.max(hpk, Math.abs(h)); }
    m = Math.sqrt(m / N); const crest = pk / m; if (pk > 0.9) bad++;
    console.log(`${kind.padEnd(6)} floor ${r.L} ${w.padEnd(5)} ${q ? 'eased ' : 'normal'} loudest 50 ms ${dB(m)} dB at ${((at / SR) - t).toFixed(2)} s, peak ${pk.toFixed(2)} (${crest.toFixed(1)}x), sharp part ${(hi / all * 100).toFixed(0)}%, its peak ${hpk.toFixed(2)}`);
  }
}
console.log(errs.length ? errs.slice(0, 5).join('\n') : 'no errors', bad ? `${bad} FAIL: too near the limit` : 'PASS'); await Promise.race([close(), new Promise((q) => setTimeout(q, 1500))]); process.exit(bad ? 1 : 0);
