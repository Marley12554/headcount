// What holds floor 2's stair doors shut. Nobody did it and nobody put up a sheet about it: years of a leak over the door rotted
// through what was hung from the slab, and it came down. Its foot is on the floor, its top end has driven the head of the door's
// frame down onto the leaf, so the door gives half an inch either way and stops dead. A crowbar lifts the head off it (see
// setupPry in game.js), and the thing goes over with a crash and lies along the wall.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { canvasTex } from '../render/textures.js';
import { mulberry32 } from '../util.js';
import { Builder } from '../world/builder.js';
import { tween } from '../game/things.js';
import { PEOPLE } from '../world/tower.js';
import { SD } from '../world/stair.js';

const FOOT = [17.5, 0.055, 20.62], TOP = [18.36, 2.1, 20.38], DUCT_TOP = [18.25, 2.1, 20.38], BOX = [17.4, 20.3, 18.4, 20.75]; // (stairwell A's own coordinates)

// water that's come down a wall for years: brown at the top, thinning as it runs
function stain(seed, { w = 256, h = 512, runs = 26, foot = false } = {}) {
  const t = canvasTex(w, h, (c) => {
    const r = mulberry32(seed); c.clearRect(0, 0, w, h);
    const run = (x, y0, len, wide, a) => { const g = c.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, `rgba(58,45,27,${a})`); g.addColorStop(0.35, `rgba(78,62,38,${a * 0.6})`); g.addColorStop(1, 'rgba(84,68,44,0)'); c.fillStyle = g; let q = x; for (let y = y0; y < y0 + len; y += 4) { q += (r() - 0.5) * 0.9; const k = 1 - (y - y0) / len; c.fillRect(q - wide * k / 2, y, wide * (0.35 + 0.65 * k), 4.5); } };
    for (let i = 0; i < runs; i++) { const u = r(), x = w * (0.12 + 0.76 * (u + r()) / 2); run(x, r() * h * 0.04, h * (0.35 + r() * 0.64), 4 + r() * 26, 0.22 + r() * 0.36); }
    // rust coming through the paint: blisters, thickest where the water sits
    if (foot) for (let i = 0; i < 760; i++) { const k = r() * r(), y = foot ? h * (1 - k * 0.5) : h * k * 0.5, s = 0.7 + r() * r() * r() * 13; c.fillStyle = `rgba(${62 + r() * 44 | 0},${36 + r() * 22 | 0},${16 + r() * 10 | 0},${0.25 + r() * 0.5})`; c.beginPath(); c.ellipse(w * (0.04 + 0.92 * r()), y, s, s * (0.6 + r() * 0.8), r() * 3, 0, 7); c.fill(); }
    // (nothing of it reaches the sheet's sides, or they'd show)
    c.globalCompositeOperation = 'destination-in'; const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.14, '#000'); g.addColorStop(0.86, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, { srgb: true });
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// the thing itself, along +y from its foot: an old iron drain, or a length of duct
function fallen(duct, LEN) {
  const B = new Builder();
  if (duct) {
    B.box('steel', 0, 0, 0, 0.3, LEN, 0.16); for (const y of [0.0, 0.94, LEN - 0.04]) B.box('steel_dark', 0, y, 0, 0.34, 0.04, 0.2); // sheet metal, its flanges
    B.box('rust', 0, LEN - 0.3, 0, 0.304, 0.24, 0.164); B.box('rust', 0, 0.06, 0, 0.304, 0.16, 0.164); B.box('black', 0, LEN - 0.002, 0, 0.26, 0.004, 0.12);
    B.box('steel_dark', 0.05, 1.5, 0.082, 0.03, 0.42, 0.004, 0, 0, 0.25); // a strap it hung by
  } else {
    B.cyl('rust', 0, LEN / 2, 0, 0.055, 0.055, LEN, 18); for (const y of [0.05, 1.12]) B.cyl('rust', 0, y, 0, 0.078, 0.072, 0.11, 18);
    B.cyl('black', 0, LEN + 0.001, 0, 0.042, 0.042, 0.002, 14); B.cyl('steel_dark', 0, 1.62, 0, 0.066, 0.066, 0.03, 16); B.box('steel_dark', 0.075, 1.606, 0, 0.05, 0.03, 0.028); // the clamp it hung by
  }
  const g = new THREE.Group(); B.finish(g); return g;
}

export function jamDoor(floor, g, st) {
  const duct = !!st.turn, root = new THREE.Group(), door = () => st.well && st.well.door(PEOPLE), seed = duct ? 77 : 31, r = mulberry32(seed);
  if (st.turn) { root.position.set(st.turn[0], 0, st.turn[1]); root.rotation.y = Math.PI; }
  floor.group.add(root);
  const stairs = new THREE.Group(), C = new Builder(); // (what's on the stairs' side of the wall belongs to the stairwell, or it isn't drawn from there)
  const box = [st.X(BOX[0]), st.Z(BOX[1]), st.X(BOX[2]), st.Z(BOX[3])], bx = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
  g.rasterBox(...bx, 1.9, { occ: false });
  // what's left hanging where it came from, and what came down with it
  const B = new Builder(), H = floor.def.H;
  B.box('steel_dark', 17.42, H - 0.02, 20.5, 0.03, 0.36, 0.004, 0, 0, 0.12); B.box('steel_dark', 17.62, H - 0.1, 20.46, 0.03, 0.44, 0.004, 0.4, 0, -0.2);
  for (let k = 0; k < 15; k++) { const s = 0.02 + r() * r() * 0.09, a = r() * 6.3, d = 0.25 + r() * 0.55; B.box(r() < 0.45 ? 'ce_tile_dirty' : 'wall_reno', 17.75 + Math.cos(a) * d * 0.8, 0.001, 20.55 + Math.sin(a) * d, s * 1.5, s * 0.35, s, r() * 3); }
  B.box('ce_tile_dirty', 17.2, 0.002, 20.05, 0.42, 0.014, 0.3, 0.5); B.box('ce_tile_dirty', 17.02, 0.002, 20.95, 0.24, 0.014, 0.36, -0.3);
  for (let k = 0; k < 9; k++) { const q = 0.015 + r() * r() * 0.05; C.box('wall_stair', S0 + 0.06 + r() * r() * 0.5, 0.001, 20.1 + r() * 1.0, q * 1.6, q * 0.3, q, r() * 3); }
  // the head of the frame, bent down in the middle over the leaf, on both its faces (the leaf's 4.5 cm thick, at x 18.5)
  const lips = (drop, x, to) => {
    const L = new Builder(), q = new THREE.Group(), z0 = SD.a0 + 0.03, z1 = SD.a1 - 0.03, zm = TOP[2] + 0.02;
    for (const [a, b] of [[z0, zm], [zm, z1]]) { const w = b - a, t = Math.atan2(drop, w) * (a === z0 ? 1 : -1); L.push(x, 2.17 - drop / 2, (a + b) / 2, 0); L.box('frame', 0, -0.045, 0, 0.1, 0.09, Math.hypot(w, drop) + 0.012, 0, t); L.pop(); }
    L.box('rust', x, 2.126 - drop, zm, 0.104, 0.1, 0.034, 0, 0); // where it folded, the paint's off
    L.finish(q); to.add(q); return q;
  };
  B.finish(root); C.finish(stairs); const [IN, OUT] = [18.5 - 0.08, 18.5 + 0.08], bent = [lips(0.1, IN, root), lips(0.1, OUT, stairs)], freed = [lips(0, IN, root), lips(0, OUT, stairs)];
  // rust and water down the wall over the door and the leaf itself, each side
  const wall = stain(seed), leaf = stain(seed + 1, { runs: 16, foot: true });
  for (const [x, ry, up] of [[S0 + 0.004, Math.PI / 2, 3.72], [18.4 - 0.004, -Math.PI / 2, H]]) { const h = up - 2.21, m = new THREE.Mesh(new THREE.PlaneGeometry(1.35, h), wall); m.position.set(x, 2.21 + h / 2, 20.55); m.rotation.y = ry; m.receiveShadow = true; (x > 18.5 ? stairs : root).add(m); }
  let painted = false; const paint = () => { const d = door(); if (!d || painted) return; painted = true; stairs.position.y = floor.y; st.well.group.add(stairs); d.onGive = () => jam.knock(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w - 0.01, d.h - 0.02), leaf); m.position.set(d.w / 2, d.h / 2, s * 0.0262); if (s < 0) m.rotation.y = Math.PI; m.receiveShadow = true; d.pivot.add(m); } };
  // it, leaning; and where it ends up: along the wall, clear of the door
  const top = duct ? DUCT_TOP : TOP, D = new THREE.Vector3(top[0] - FOOT[0], top[1] - FOOT[1], top[2] - FOOT[2]), it = fallen(duct, D.length()), up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()), flat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1));
  const P0 = new THREE.Vector3(...FOOT), P1 = new THREE.Vector3(18.4 - (duct ? 0.19 : 0.1), duct ? 0.1 : 0.079, 19.86);
  root.add(it);
  const pose = (k) => { it.position.lerpVectors(P0, P1, k); it.quaternion.slerpQuaternions(up, flat, k); it.position.y += Math.sin(k * Math.PI) * 0.12; [root, stairs].forEach((o, i) => { o.add(k ? freed[i] : bent[i]); o.remove(k ? bent[i] : freed[i]); }); };
  pose(0);
  // (the door's swing was measured with the thing leaning in its way: measured again without it, or it opens a hand's width from the stairs)
  const clear = () => { g.clearBox(...bx); g.buildNav(0.3); const d = door(); if (d) d.limitSwingSide(g, st.out); };
  const jam = {
    // somebody's shoulder against the door, from either side: it knocks, and grit comes off it
    knock() { let t = 0; tween(0.35, (u) => { t = Math.sin(u * 30) * (1 - u) * 0.006; if (!jam.off) it.position.x = P0.x + t; }); },
    // the bar's had the head up off the leaf
    free() { if (jam.off) return; jam.off = true; tween(0.55, (u) => pose(u * u)); G.audio.play('bang', { pos: { x: st.X(18.1), y: floor.y + 0.1, z: st.Z(19) }, vol: 0.9, delay: 0.5 }); G.audio.play('rattle', { pos: { x: st.X(18.1), y: floor.y + 0.1, z: st.Z(19) }, vol: 0.5, delay: 0.6 }); clear(); },
    // a run put back
    put() { paint(); const d = door(), off = !!d && !d.lock; if (off) { pose(1); clear(); } else { pose(0); if (jam.off) { g.rasterBox(...bx, 1.9, { occ: false }); g.buildNav(0.3); } } jam.off = off; },
  };
  floor.updaters.push(() => { if (!painted) paint(); }); // (the stairwells are built after the floors)
  return jam;
}
const S0 = 18.6;
