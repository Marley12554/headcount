// Everything you can use gets the white line round the whole of it (src/game/highlight.js). For each one: it has a shape of its own (not
// the ball of last resort), and from every side E works on it from, some of it is in sight and has the line. Draws, so no NO_DRAW.
//   node tools/outlines.mjs [part/of]   e.g. 1/2 and 2/2 side by side, or '#71', '#65-75' for those
import { open } from './harness.mjs';
const one = (process.argv[2] || '')[0] === '#' ? process.argv[2].slice(1).split('-').map(Number) : null, [part, of] = (one === null && process.argv[2] || '1/1').split('/').map(Number);
const { ev, close } = await open({ w: 480, h: 270 });
const N = await ev(() => {
  const G = __G; window.requestAnimationFrame = () => 0; G.game.startHeadless(); G.setFlag('obj.in'); G.monster.active = false; G.monster.update = () => {}; G.director.update = () => {}; if (G.partner) G.partner.enable(false);
  const draw = G.renderer.render.bind(G.renderer), none = () => {}, buf = new Uint8Array(4 * 4096 * 2048);
  window.look = (n, last, f) => { for (let i = 0; i < n; i++) { G.renderer.render = last && i === n - 1 ? draw : none; f(); G.game.frame(1 / 60); } };
  window.seen = () => { const m = G.renderer.mask, w = m.width, h = m.height; G.renderer.r.readRenderTargetPixels(m, 0, 0, w, h, buf); let r = 0, g = 0; for (let i = 0; i < w * h * 4; i += 4) { if (buf[i] > 127) r++; if (buf[i + 1] > 127) g++; } return [r, g]; };
  return G.interact.items.length;
});
let bad = 0, tried = 0, never = [];
for (let i = part - 1; i < N; i += of) {
  if (one && (i < one[0] || i > (one[1] ?? one[0]))) continue;
  const r = await ev((i) => {
    const G = __G, it = G.interact.items[i], P = G.player, H = G.highlight, F = G.world.floors.get(it.level), q = (typeof it.pos === 'function' ? it.pos() : it.pos).clone ? (typeof it.pos === 'function' ? it.pos() : it.pos) : { ...it.pos };
    const name = [it.door ? 'door' : it.isNote ? 'note' : it.isPickup ? 'pickup' : it.spot ? 'hide' : 'thing', it.level ?? 'out', it.itemName || it.name || (it.door && it.door.name) || '', [q.x, q.y, q.z].map((v) => v.toFixed(2)).join(',')].join(' ');
    H.setTarget(null); H.setTarget(it); const shape = it.low || (H.meshes.length && H.objs[0] !== H.ball); H.setTarget(null);
    const was = it.enabled, out = []; it.enabled = () => true;
    for (let a = 0; a < 8; a++) for (const d of [1.1, 0.7]) {
      const X = q.x + Math.cos(a * Math.PI / 4 + 0.1) * d, Z = q.z + Math.sin(a * Math.PI / 4 + 0.1) * d, y = F ? F.y : q.y - 1.1;
      if (F && F.grid) { let no = false; for (let k = 0; k < 8 && !no; k++) no = F.grid.blockedAt(Math.floor((X + Math.cos(k * 0.785) * 0.25) * 5), Math.floor((Z + Math.sin(k * 0.785) * 0.25) * 5)); if (no) continue; } // (nobody fits there)
      const at = () => { P.pos.set(X, y, Z); P.vel.set(0, 0); const x = q.x - X, z = q.z - Z; P.yaw = Math.atan2(-x, -z); P.pitch = Math.atan2(q.y - G.cam.position.y, Math.hypot(x, z)); };
      P.zone = null; G.game.tp(X, y, Z, 0, 0); look(3, false, at); if (G.interact.target !== it) continue;
      look(12, true, at); if (G.interact.target !== it) continue;
      const [all, vis] = seen(); out.push([a * 45, d, all, vis, H.side]); break;
    }
    it.enabled = was; return { name, shape: !!shape, out };
  }, i).catch((e) => ({ name: '#' + i, err: String(e).slice(0, 160), out: [] }));
  tried++; if (tried % 20 === 0) console.log(`(${tried})`);
  if (r.err || !r.shape) { bad++; console.log('FAIL', r.name, r.err || 'has no shape for its line'); }
  if (!r.out.length) never.push(r.name);
  const no = r.out.filter((q) => q[3] < 6), t = no.map((q) => q[0] + ' degrees').join(', ');
  if (no.length && no.length * 2 >= r.out.length) { bad++; console.log('FAIL', r.name, `E works from ${r.out.length} sides and there's no line from ${t}`); } else if (no.length) console.log('    ', r.name, `is behind something from ${t}`);
}
console.log(`${tried} things, ${never.length} not reached by this test: ${never.join('; ')}`);
console.log(bad ? `FAILED ${bad}` : 'all ok'); await close(); process.exit(bad ? 1 : 0);
