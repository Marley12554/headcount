// The generator's main breaker: a moulded case one, as big as they come, with a short thick lever standing out of it. What one really
// does (Siemens' own course on them: "an over-center toggle mechanism that is a quick-make and quick-break design"): the lever loads a
// spring as you push it, harder and harder, and nothing has happened yet; let go and it drops back. Get it past the middle and it isn't
// yours any more: the spring throws it the rest of the way, all at once, however slowly you were pushing.
//   push     your hand's on it: where your finger would have it (radians from level, up)
//   over     it went past the middle on this frame;  landed: 1 it has just hit ON, -1 it's back at OFF (hit: how hard)
//   busy     it's out of your hands: going over, on, or throwing itself off (trip)
import * as THREE from 'three';
import { M } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { clamp } from '../util.js';

export const SWING = 0.72, REACH = 0.19; // how far it goes either side of level, and how long it is, pivot to grip
const MID = 0.1, FIGHT = 0.26; // where it goes over, and how far behind your finger it hangs at its stiffest

export function breaker(floor, B, X, Y, Z) { // X: the panel it's bolted to (you're on the -x side), Y, Z: its middle
  const D = 0.07, F = X - D, W = 0.24, H = 0.29, SW = 0.066, SH = 0.2, front = (s, w, h, y, z, draw) => B.plane(new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(w * s), Math.round(h * s), draw), roughness: 0.55 }), F - 0.0012, y, z, w, h, -Math.PI / 2);
  // the case, round the slot its lever works in, on a steel back plate
  B.box('steel_dark', X - 0.003, Y - H / 2 - 0.008, Z, 0.006, H + 0.016, W + 0.016); B.box('plastic_dark', X - 0.012, Y - H / 2, Z, 0.012, H, W);
  for (const s of [-1, 1]) { B.box('plastic_dark', X - D / 2, Y - H / 2, Z + s * (W + SW) / 4, D, H, (W - SW) / 2); B.box('plastic_dark', X - D / 2, s > 0 ? Y + SH / 2 : Y - H / 2, Z, D, (H - SH) / 2, SW); }
  for (const s of [-1, 1]) { B.box('steel', F - 0.003, Y - SH / 2 - 0.006, Z + s * (SW / 2 + 0.003), 0.006, SH + 0.012, 0.006); B.box('steel', F - 0.003, s > 0 ? Y + SH / 2 : Y - SH / 2 - 0.006, Z, 0.006, 0.006, SW); } // (a steel lip round it)
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.cyl('steel', F - 0.002, Y + a * (H / 2 - 0.014), Z + b * (W / 2 - 0.014), 0.0075, 0.0075, 0.006, 12, 0, 0, Math.PI / 2);
  for (let k = 0; k < 7; k++) B.box('steel_dark', F - 0.001, Y + H / 2 - 0.034, Z - 0.03 + k * 0.01, 0.004, 0.024, 0.004); // where the arc blows out
  const side = (W - SW) / 2 - 0.02, mid = (W + SW) / 4, tag = (y, z, bg, big, small) => front(1600, side, 0.07, y, z, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = '#f1ede0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${Math.round(h * 0.5)}px Arial`; c.fillText(big, w / 2, h * 0.36); c.font = `bold ${Math.round(h * 0.24)}px Arial`; c.fillText(small, w / 2, h * 0.8); });
  tag(Y + 0.075, Z - mid, '#8e1f1a', 'ON', 'I'); tag(Y - 0.075, Z - mid, '#1d5a2b', 'OFF', 'O'); // (red's live, green's safe: as they're marked)
  front(1600, side, 0.11, Y, Z + mid, (c, w, h) => { c.fillStyle = '#c9c5b6'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.textBaseline = 'middle'; [['MAIN', 0.15, 0.17], ['BREAKER', 0.33, 0.145], ['800 A', 0.6, 0.15], ['480 V', 0.79, 0.15]].forEach(([s, y, k]) => { c.font = `bold ${Math.round(h * k)}px Arial`; c.fillText(s, w / 2, h * y, w * 0.9); }); c.fillRect(w * 0.1, h * 0.46, w * 0.8, 3); });
  // the lever: a thick moulded root in the slot, a steel bar out of it, and a fat red grip across the end
  const arm = new THREE.Group(); arm.position.set(X - 0.045, Y, Z); arm.rotation.z = SWING; floor.group.add(arm);
  const put = (geo, mat, x, y = 0, z = 0) => { const m = new THREE.Mesh(geo, M(mat)); m.position.set(x, y, z); arm.add(m); return m; }, cyl = (r0, r1, h, n, mat, x, along) => { const m = put(new THREE.CylinderGeometry(r0, r1, h, n), mat, x); m.rotation[along] = Math.PI / 2; return m; };
  cyl(0.036, 0.036, SW - 0.004, 22, 'plastic_dark', 0, 'x'); // (a drum: it fills the slot however the lever stands)
  put(new THREE.BoxGeometry(0.075, 0.034, 0.046), 'plastic_dark', -0.045); put(new THREE.BoxGeometry(0.1, 0.018, 0.028), 'steel', -0.125); cyl(0.026, 0.026, 0.034, 20, 'steel', -REACH, 'x');
  cyl(0.0205, 0.0205, 0.15, 22, 'door_fire', -REACH, 'x'); for (const s of [-1, 1]) { const e = put(new THREE.SphereGeometry(0.0205, 18, 10), 'door_fire', -REACH, 0, s * 0.075); e.scale.z = 0.5; for (let k = 0; k < 4; k++) put(new THREE.TorusGeometry(0.0205, 0.0022, 6, 22), 'rubber', -REACH, 0, s * (0.03 + k * 0.011)); }

  // ---------------- what flies off it ----------------
  const soft = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); [[0, 1], [0.2, 0.52], [0.45, 0.17], [0.72, 0.035], [1, 0]].forEach(([k, a]) => g.addColorStop(k, `rgba(255,255,255,${a})`)); c.clearRect(0, 0, w, w); c.fillStyle = g; c.fillRect(0, 0, w, w); }), quad = new THREE.PlaneGeometry(1, 1);
  const pool = (n, glow) => Array.from({ length: n }, () => { const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, ...(glow ? { blending: THREE.AdditiveBlending } : {}) })); m.rotation.y = -Math.PI / 2; m.visible = false; m.castShadow = m.receiveShadow = false; floor.group.add(m); return { m, t: 0, T: 0 }; });
  const dust = pool(12, false), glow = pool(11, true);
  const fly = (set, x, y, z, T, s0, s1, op, col, v, drag = 3, fall = 0) => { const p = set.find((q) => q.t <= 0); if (!p) return; p.t = p.T = T; Object.assign(p, { s0, s1, op, v, drag, fall }); p.m.position.set(x, y, z); p.m.material.color.setRGB(...col); p.m.visible = true; pose(p); };
  const pose = (p) => { const k = 1 - p.t / p.T, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** 2); p.m.scale.set(s, s, 1); p.m.material.opacity = p.op * Math.min(1, k * 12 + 0.3) * (1 - k); };
  const fx = (dt) => { for (const p of dust.concat(glow)) if (p.t > 0) { p.t -= dt; if (p.t <= 0) { p.m.visible = false; continue; } const q = Math.exp(-p.drag * dt); for (let i = 0; i < 3; i++) p.v[i] *= q; p.v[1] -= p.fall * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; pose(p); } };
  const r = (a, b) => a + Math.random() * (b - a);
  // years of dust jumping off the top of the case and out of the slot
  const shed = (k = 1) => { for (let i = 0; i < 7; i++) fly(dust, F - r(0, 0.03), Y + (i < 4 ? H / 2 + 0.004 : r(-0.06, 0.06)), Z + r(-0.1, 0.1), r(0.7, 1.3), 0.02, r(0.09, 0.16), 0.2 * k, [0.34, 0.31, 0.26], [-r(0.05, 0.3), r(-0.05, 0.16), r(-0.12, 0.12)], 2.6, 0.1); };
  // the contacts meeting under load: one blue-white flash in the slot, and a few sparks out of the top
  const arc = (k = 1) => { fly(glow, F - 0.012, Y + 0.05, Z, 0.11, 0.42, 0.6, 0.8 * k, [0.55, 0.75, 1], [0, 0, 0]); fly(glow, F - 0.014, Y + 0.07, Z, 0.07, 0.16, 0.2, k, [1, 1, 1], [0, 0, 0]); for (let i = 0; i < 8 * k; i++) fly(glow, F - 0.01, Y + H / 2 - 0.02, Z + r(-0.03, 0.03), r(0.18, 0.42), 0.011, 0.004, 1, [1, 0.72, 0.34], [-r(0.2, 0.9), r(0.1, 0.9), r(-0.6, 0.6)], 1.2, 5); };
  // what blows off a relief valve: a short white breath of it
  const mist = (x, y, z) => fly(dust, x, y, z, r(0.35, 0.6), 0.012, r(0.07, 0.12), 0.24, [0.5, 0.52, 0.52], [-r(0.35, 0.7), r(-0.05, 0.12), r(-0.14, 0.14)], 3.4, -0.12);

  // ---------------- how it moves ----------------
  const o = { a: -SWING, v: 0, busy: false, off: false, rest: true, over: false, landed: 0, hit: 0, load: 0, push: null, dust: shed, arc, mist, fx,
    get tip() { return [X - 0.045 - Math.cos(o.a) * REACH, Y + Math.sin(o.a) * REACH]; },
    set(on) { o.a = on ? SWING : -SWING; o.v = 0; o.busy = on; o.rest = true; arm.rotation.z = -o.a; },
    trip() { o.v = -13; o.busy = o.off = true; o.rest = false; },
    tick(dt) {
      o.over = false; o.landed = 0;
      if (o.push !== null && !o.busy) { // against its spring: it hangs further and further behind your finger, most of all just short of the middle
        const k = clamp((o.a + SWING) / (MID + SWING), 0, 1), lag = FIGHT * (0.25 + 0.75 * Math.sin(Math.PI / 2 * k)) * clamp((o.push + SWING) / 0.3, 0, 1);
        o.a += clamp((clamp(o.push - lag, -SWING, SWING) - o.a) * (1 - Math.exp(-20 * dt)), -9 * dt, (6.5 - 2.5 * k) * dt); o.load = k; o.v = 0; o.rest = false;
        if (o.a >= MID) { o.over = o.busy = true; o.off = false; o.v = 5; }
      } else if (!o.rest) for (let n = Math.ceil(dt / 0.008), h = dt / n; n-- > 0 && !o.rest;) {
        // let go of short of the middle, it drops; past it, or thrown off, the spring has it. It knocks back off its stop once, and lies still
        const up = o.busy && !o.off; o.v += (up ? 230 : o.busy ? -120 : -48) * h; o.a += o.v * h; o.load = 0;
        if (up ? o.a >= SWING : o.a <= -SWING) {
          o.a = up ? SWING : -SWING; if (Math.abs(o.v) > 4) { o.landed = up ? 1 : -1; o.hit = Math.abs(o.v); o.v *= -0.15; } else { if (!o.landed && Math.abs(o.v) > 1 && !up && !o.busy) { o.landed = -1; o.hit = Math.abs(o.v); } o.v = 0; o.rest = true; if (!up) o.busy = o.off = false; }
        }
      }
      arm.rotation.z = -o.a;
    },
  };
  arm.rotation.z = SWING;
  return o;
}
