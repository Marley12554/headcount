// The walk from the car to the building, Clyde off: everything that makes a sound out there, and how loud it reaches you.
//   node tools/approach.mjs [min=4]
import { open } from './harness.mjs';
const arg = (k, d) => +((process.argv.find((a) => a.startsWith(k + '=')) || '').split('=')[1] || d);
const { ev, close } = await open({ w: 480, h: 270 });
const r = await ev(async (min) => {
  window.requestAnimationFrame = () => 0; const G = __G, p = G.player; G.saves = false; document.getElementById('startBtn').click(); G.game.startHeadless(); G.game.settings.partner = false; if (G.partner) G.partner.enable(false);
  const A = G.audio, M = A.mo || G.mosound || Object.values(A).find((v) => v && v.somewhere); await new Promise((r) => setTimeout(r, 2500));
  const log = [], fall = (d, ref = 1.2, roll = 1.1) => ref / (ref + roll * Math.max(0, d - ref)); const at = () => `${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`;
  const mo = () => { const m = G.monster; return `it ${m.pos.x.toFixed(0)},${m.pos.y.toFixed(0)},${m.pos.z.toFixed(0)} ${m.active ? m.mode : 'inactive'}`; };
  const p0 = A.play.bind(A); A.play = (n, o = {}) => { if (n !== 'step') { const d = o.pos ? Math.hypot(o.pos.x - p.pos.x, (o.pos.y ?? 0) - p.pos.y - 1.6, o.pos.z - p.pos.z) : 0; log.push(`${G.t.toFixed(1)} play ${n} vol ${(o.vol ?? 1).toFixed(2)} d ${d.toFixed(0)} reach ${((o.vol ?? 1) * (o.pos ? fall(d, o.ref, o.roll) : 1)).toFixed(3)} you ${at()}`); } return p0(n, o); };
  const say0 = M.say.bind(M); M.say = (k, o = {}) => { const q = say0(k, o); if (q) log.push(`${G.t.toFixed(1)} VOICE ${k} vol ${(o.vol ?? 1).toFixed(2)} near ${M.near.toFixed(4)} reach ${((o.vol ?? 1) * M.near).toFixed(3)} how ${M.far.how}/${M.far.voice.how || ''} d ${M.far.d.toFixed(0)} fc ${Math.round(M.far.voice.fc)} you ${at()} ${mo()}`); return q; };
  const step = (k) => { G.input.keys = k; G.input.mdx = G.input.mdy = 0; G.game.sim(1 / 30, () => G.world.updateVisibility()); G.input.pressed = {}; };
  const pts = [[22, -16], [22, -8], [10, -10], [34, -10], [46, -8], [51, 4], [44, -14], [22, -14], [51, 10], [51, 26]]; let n = 0, stuck = 0, maxThud = 0; const zones = {};
  log.push('start at ' + at() + ' ' + mo());
  for (let t = 0; t < min * 60; t += 1 / 30) { const [x, z] = pts[n % pts.length], dx = x - p.pos.x, dz = z - p.pos.z; if (Math.hypot(dx, dz) < 1 || stuck > 25) { n++; stuck = 0; } stuck += 1 / 30; p.yaw = Math.atan2(-dx, -dz); step({ KeyW: true }); maxThud = Math.max(maxThud, M.thud); zones[p.zone.kind] = 1 + (zones[p.zone.kind] || 0); }
  return { log, maxThud, zones, loops: Object.keys(A.loops || {}), end: mo(), wind: A.levels || null };
}, arg('min', 4));
const cnt = {}; for (const l of r.log) { const k = l.split(' ').slice(1, 3).join(' '); cnt[k] = (cnt[k] || 0) + 1; }
console.log(r.log.slice(0, 60).join('\n')); console.log(cnt, 'its steps at most', r.maxThud, r.zones, r.loops, r.end); await close();
