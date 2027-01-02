// Getting into every hiding place and out, from in front, from either side, close to, running and crouched, with the flashlight in hand and
// with something else: never more than two hands, the light stays in the hand it's in, the other one has a real arm (it reaches by leaning,
// never by getting longer), is on the door whenever it's meant to be, and the head moves like a head.
// usage: npm run dev && NO_DRAW=1 NO_TREES=1 CHROME_PATH=... node tools/hidehands.mjs [part 1/3] [id]
import { open } from './harness.mjs';
const [part, id] = process.argv.slice(2); const { ev, close } = await open({ w: 320, h: 180 });
const r = await ev(([part, id]) => {
  const G = __G, H = G.hiding, P = G.player, V = G.viewmodel, out = []; G.game.startHeadless(); G.game.powerOn(); G.setFlag('sealed');
  G.monster.reset(); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  const step = (sec, each) => G.game.sim(sec, () => { V.update(1 / 60); if (each) each(); }, 1 / 60), A = H.arms(), worst = {}; const top = (k, v, s) => { if (!(worst[k] && worst[k][0] >= v)) worst[k] = [+v.toFixed(3), s]; };
  const [pi, pn] = part ? part.split('/').map(Number) : [1, 1]; if (!G.inv.crowbar) { G.give ? G.give('crowbar') : 0; }
  const spots = H.spots.filter((s, i) => (id ? s.id === id : i % pn === pi - 1));
  for (const s of spots) {
    const fx = s.at.x - s.front.x, fz = s.at.z - s.front.z, D = Math.hypot(fx, fz), ux = fx / D, uz = fz / D, yaw = Math.atan2(-ux, -uz), g = s.floor.grid; let n = 0; const bad = new Set();
    for (const held of [null, 'crowbar']) for (const [a, b, turn, run, crouch] of [[0, 0, 0], [0, 0, 0, 4.2], [0, 0, 0.3, 0, 1], [-0.5, 0.5, 0.6, 4.2], [-0.5, -0.5, -0.6], [0.15, 0.4, 0.9], [0.15, -0.4, -0.9]]) {
      const x = s.front.x + ux * a + Math.cos(yaw) * b, z = s.front.z + uz * a - Math.sin(yaw) * b; if (g.blockedAt(Math.floor(x * 5), Math.floor(z * 5)) || (g.clear && g.clear[g.si(Math.floor(x * 5), Math.floor(z * 5))] / 5 < 0.35)) continue;
      const tag = `${s.id} ${s.kind} ${held ? 'right' : 'left'} hand, from ${a},${b}${run ? ' running' : ''}${crouch ? ' crouched' : ''}`; G.held = held; G.flashlight.on = true; P.crouching = !!crouch; G.game.tp(x, s.y, z, yaw + turn, 0); if (s.set) { s.solo = null; s.want = null; s.set(s.k = s.rest); } step(0.3);
      P.crouching = !!crouch; if (run) { P.vel.set(ux * run, uz * run); P.speed = run; } if (!H.enter(s)) { continue; } n++;
      let c0 = null, v0 = null, lit = null, prev = null;
      const watch = (way) => () => { if (window.dbg && H.state === 'out') window.dbg.push([G.cam.position.toArray(), P.eye, P.pos.toArray(), P.crouching, P.forced]);
        const c = G.cam.position, t = H.t; if (c0) { const d = c.distanceTo(c0); top('head m/s', d * 60, tag + ` ${way} ${t.toFixed(2)}`); const v = [c.x - c0.x, c.y - c0.y, c.z - c0.z]; if (v0) { const j = Math.hypot(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]) * 60; top('head jolt m/s', j, tag + ` ${way} ${t.toFixed(2)}`); if (j > 1.7) bad.add(`${way}: head jolts ${j.toFixed(1)} m/s at ${t.toFixed(2)}`); } v0 = v; if (d > 0.12) bad.add(`${way}: head jumps ${d.toFixed(2)} m at ${t.toFixed(2)}`); } c0 = c.clone();
        const torchR = V.R.visible && V.shownR === '_flashlight' && V.raiseR > 0.02, torchL = V.L.visible, itemR = V.R.visible && V.shownR && V.shownR !== '_flashlight' && V.raiseR > 0.02, wR = A[1].g.visible && A[1].k > 0.05, wL = A[-1].g.visible && A[-1].k > 0.05;
        if ((torchR || itemR) && wR) bad.add(`${way}: two right hands at ${t.toFixed(2)}`); if (torchL && wL) bad.add(`${way}: two left hands at ${t.toFixed(2)}`); if (torchR && torchL) bad.add(`${way}: two flashlights`);
        if (held ? torchR : torchL) bad.add(`${way}: the light changed hands at ${t.toFixed(2)}`);
        const o = A[held ? 1 : -1], m = H.now; if (!o.g.visible || !m) { prev = null; return; }
        const up = o.shoulder.distanceTo(o.elbow), fo = o.elbow.distanceTo(o.wrist); if (Math.abs(up - 0.3) > 0.004 || Math.abs(fo - 0.265) > 0.004) bad.add(`${way}: arm ${up.toFixed(3)} + ${fo.toFixed(3)} at ${t.toFixed(2)}`);
        const q = m.q && m.q.leant || 0; top('lean m', q, tag + ` ${way} ${t.toFixed(2)}`); if (m.mv.touching(t) && o.miss > 0.012) { top('short by m', o.miss, tag + ` ${way} ${t.toFixed(2)}`); bad.add(`${way}: hand ${(o.miss * 100).toFixed(0)} cm short at ${t.toFixed(2)}`); }
        if (q > 0.32) bad.add(`${way}: leans ${q.toFixed(2)} m at ${t.toFixed(2)}`);
        const w = o.hand.position; if (prev) { const d = w.distanceTo(prev) * 60; top('hand m/s', d, tag + ` ${way} ${t.toFixed(2)}`); if (d > 9) bad.add(`${way}: hand flies ${d.toFixed(1)} m/s at ${t.toFixed(2)}`); } prev = w.clone();
      };
      step(2.6, watch('in')); if (H.state !== 'in') { bad.add('not in after 2.6 s'); H.release(); continue; } top('in s', H.dur, tag); if (V.R.visible && V.shownR && V.raiseR > 0.02 || V.L.visible || A[1].g.visible || A[-1].g.visible) bad.add(`a hand left showing once hidden: ${V.R.visible && V.shownR && V.raiseR} ${V.L.visible} ${A[1].g.visible} ${A[-1].g.visible}`);
      c0 = v0 = prev = null; H.leave(); step(1.7, watch('out')); if (H.state !== 'out') { bad.add('not out after 1.7 s'); H.release(); } top('out s', H.dur, tag); if (A[1].g.visible || A[-1].g.visible) bad.add('an arm left over'); step(0.1);
    }
    out.push(bad.size ? `FAIL ${s.id} (${s.kind}, ${s.level}, ${n} goes): ` + [...bad].slice(0, 9).join('; ') : `ok ${s.id} ${s.kind} ${n} goes`);
  }
  G.held = null; return { out, worst };
}, [part, id]);
const seen = {}; for (const l of r.out) if (l.startsWith('FAIL')) { const k = l.match(/\((\w+)/)[1]; (seen[k] = seen[k] || [l, 0])[1]++; if (l.split(';').length > seen[k][0].split(';').length) seen[k][0] = l; }
for (const [l, n] of Object.values(seen)) console.log(l + (n > 1 ? ` (and ${n - 1} more of its kind)` : '')); console.log(r.out.filter((l) => l.startsWith('ok')).length, 'of', r.out.length, 'ok'); console.log(JSON.stringify(r.worst)); await close(); process.exit();
