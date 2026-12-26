// Getting away from a job when you see it behind you, or hear it: a moment to take that in, the mouse up to the red X and a
// click, and then you run. One function, run in the page. Used by sneakup.mjs and workup.mjs (escape).
// o: tick (one frame; false when it's over), a (the job), f (the floor), R (a random number between two), out (what's noted down)
export const getOut = () => {
  window.getOut = ({ tick, a, f, R, out, how }) => {
    const G = __G, mo = G.monster, p = G.player, I = G.input, g = f.grid, wait = (s) => { for (let t = 0; t < s; t += 1 / 30) if (!tick()) return false; return true; };
    const e = out.esc = { how, d0: +mo.pos.distanceTo(p.pos).toFixed(1), t: G.t, off: null, held: false, near: 99 }; a.side = 0; a.hand = false;
    if (!wait(R(0.35, 0.8) + R(0.4, 1))) { e.held = true; return; } // (caught before the click landed)
    I.workBack = true; if (!tick()) { e.held = true; return; } e.stuck = a.open; a.side = undefined; a.hand = undefined; e.off = +(G.t - e.t).toFixed(1); e.d1 = +mo.pos.distanceTo(p.pos).toFixed(1); out.working = false;
    const C = mo.candidates(p.zone.level).all, end = G.t + 25; let path = null, i = 1, to = null, stuck = 0, turn = 0;
    while (G.t < end) {
      if (!path || i >= path.length || turn <= 0) { let b = null, bs = -1e9; for (let k = 0; k < 60; k++) { const c = C[(Math.random() * C.length) | 0], dx = c[0] - p.pos.x, dz = c[1] - p.pos.z, d = Math.hypot(dx, dz), m = Math.max(0.1, mo.pos.distanceTo(p.pos)), s = Math.min(30, Math.hypot(c[0] - mo.pos.x, c[1] - mo.pos.z)) - 0.5 * Math.abs(d - 16) - 14 * (dx * (mo.pos.x - p.pos.x) + dz * (mo.pos.z - p.pos.z)) / (d * m + 0.1); if (s > bs) { bs = s; b = c; } } to = b; path = g.findPath(p.pos.x, p.pos.z, to[0], to[1]); i = 1; turn = 5; if (!path) { if (!tick()) return; continue; } }
      turn -= 1 / 30; while (i < path.length && Math.hypot(path[i][0] - p.pos.x, path[i][1] - p.pos.z) < 0.45) i++; if (i >= path.length) continue; const q = path[i];
      p.yaw = Math.atan2(-(q[0] - p.pos.x), -(q[1] - p.pos.z)); p.pitch = -0.1; I.keys = { KeyW: true, ShiftLeft: true }; for (const o of f.doors) if (!o.isOpen && Math.hypot(o.mid.x - p.pos.x, o.mid.z - p.pos.z) < 1.4 && !(o.lock && o.lock.type !== 'oneway')) o.open(p.pos.x, p.pos.z);
      const x = p.pos.x, z = p.pos.z; if (!tick()) return; e.near = Math.min(e.near, +mo.pos.distanceTo(p.pos).toFixed(1)); stuck = Math.hypot(p.pos.x - x, p.pos.z - z) < 0.01 ? stuck + 1 : 0; if (stuck > 25) { path = null; stuck = 0; }
    } I.keys = {}; e.away = true;
  };
};
export const escLine = (e) => (!e ? ', never had cause to get out' : `, ${e.how} it at ${e.d0} m: ${e.held ? 'CAUGHT before the X' : `off in ${e.off} s${e.stuck ? ' (THE X DID NOTHING)' : ''}, it was ${e.d1} m off, ${e.away ? 'got away' : 'CAUGHT running'}`}`);
export const escSum = (rows) => { const E = rows.map((r) => r.esc).filter(Boolean); return `== getting out: ${E.length} of ${rows.length} had cause to (${E.filter((e) => e.how === 'saw').length} saw it, ${E.filter((e) => e.how === 'heard').length} heard it); caught before the X ${E.filter((e) => e.held).length}, caught running ${E.filter((e) => !e.held && !e.away).length}, got away ${E.filter((e) => e.away).length}; the X did nothing ${E.filter((e) => e.stuck).length}`; };
