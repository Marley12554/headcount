// What holds floor 2's stair doors shut, both of them: a fireproof filing cabinet, full, that somebody dragged out of the row it
// stood in and across the door, so that what was on the stairs stayed there. You can see the gap it left and the marks it made.
// By hand it rocks and that's all. A crowbar under one end walks it clear (see setupPry in game.js): then the stairs are yours,
// and everything else's. It ends up beside the door, along the wall.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { canvasTex } from '../render/textures.js';
import { defineMat } from '../render/materials.js';
import { mulberry32, damp } from '../util.js';
import { Builder } from '../world/builder.js';
import { tween, wait } from '../game/things.js';
import { youSay } from '../game/earshot.js';
import { PEOPLE } from '../world/tower.js';
import { SD } from '../world/stair.js';

defineMat('file_steel', () => new THREE.MeshStandardMaterial({ color: 0x6d6a5e, roughness: 0.55, metalness: 0.25 }));
defineMat('file_face', () => new THREE.MeshStandardMaterial({ color: 0x787467, roughness: 0.5, metalness: 0.25 }));

// (stairwell A's own coordinates, the floor to the west of its door)
const W = 1.2, D = 0.56, HT = 1.38, X = 18.4 - D / 2 - 0.015, DOOR = (SD.a0 + SD.a1) / 2, ASIDE = SD.a0 - 0.05 - W / 2;
const ROW = [14.05, 15.27, 17.71], GAP = 16.49; // where they stood along the wall, and where this one did

// one of them, its back at +x: four drawers as wide as it is, a card in each, a lock, and the plate that says what it's for
function cabinet(B, x, z, seed) {
  const r = mulberry32(seed), F = -D / 2; B.push(x, 0, z, -Math.PI / 2); // (turned so that local -z, its front, looks along -x)
  B.push(0, 0, 0, Math.PI);
  B.box('steel_dark', 0, 0, 0.02, W - 0.06, 0.07, D - 0.08); B.box('file_steel', 0, 0.07, 0, W, HT - 0.07, D);
  for (let i = 0; i < 4; i++) {
    const y = 0.1 + i * 0.312; B.box('file_face', 0, y, F - 0.009, W - 0.05, 0.298, 0.018);
    B.box('steel_dark', 0, y + 0.206, F - 0.0185, 0.34, 0.05, 0.004); B.box('steel', 0, y + 0.246, F - 0.03, 0.34, 0.012, 0.026);
    for (const s of [-1, 1]) if (r() < 0.9) { B.box('steel', s * 0.38, y + 0.2, F - 0.0195, 0.13, 0.062, 0.005); B.box('paper', s * 0.38, y + 0.206, F - 0.024, 0.115, 0.048, 0.004); }
  }
  B.cyl('steel', W / 2 - 0.07, HT - 0.055, F - 0.012, 0.014, 0.014, 0.02, 12, Math.PI / 2); B.box('brass', -W / 2 + 0.11, HT - 0.07, F - 0.002, 0.1, 0.034, 0.005);
  B.pop(); B.pop();
}
// the marks: both ends of it, out of the row, along and in to the door. A sheet on the floor, x 16.1..18.4, z 15.7..21.3
const MX0 = 16.1, MX1 = 18.4, MZ0 = 15.7, MZ1 = 21.3;
function marks(seed) {
  const S = 180, w = Math.round((MX1 - MX0) * S), h = Math.round((MZ1 - MZ0) * S), t = canvasTex(w, h, (c) => {
    const r = mulberry32(seed); c.clearRect(0, 0, w, h); const P = [], A = [[X, GAP, 0], [X - 0.55, GAP + 0.15, 0.2], [X - 0.85, GAP + 1.2, 0.75], [X - 0.8, GAP + 2.6, 0.55], [X - 0.45, DOOR - 0.35, 0.15], [X - 0.02, DOOR, 0]];
    const cv = new THREE.CatmullRomCurve3(A.map((q) => new THREE.Vector3(...q))); for (let i = 0; i <= 160; i++) P.push(cv.getPoint(i / 160));
    for (const e of [-1, 1]) for (let k = 0; k < 9; k++) {
      const off = e * (W / 2 - 0.05) + (r() - 0.5) * 0.09, dx = (r() - 0.5) * (D - 0.1), from = Math.floor(r() * 30), to = 160 - Math.floor(r() * 24), dark = r() < 0.6;
      c.strokeStyle = dark ? `rgba(14,13,12,${0.16 + r() * 0.3})` : `rgba(150,146,134,${0.08 + r() * 0.16})`; c.lineWidth = 1.5 + r() * 5; c.lineCap = 'round'; c.beginPath();
      for (let i = from; i <= to; i++) { const p = P[i], a = p.z, x = (p.x + dx * Math.cos(a) + off * Math.sin(a) - MX0) * S + (r() - 0.5), y = (p.y + off * Math.cos(a) - dx * Math.sin(a) - MZ0) * S + (r() - 0.5) * 2; if (i === from || r() < 0.03) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke();
    }
    // where it had stood for years: the floor under it never saw the light, and there's fluff round the edge of that
    const gx = (X - D / 2 - MX0) * S, gz = (GAP - W / 2 - MZ0) * S; c.fillStyle = 'rgba(10,12,16,0.34)'; c.fillRect(gx, gz, D * S, W * S);
    for (let i = 0; i < 260; i++) { const q = r() * 2 * (D + W), on = q < D ? [q, 0] : q < D + W ? [0, q - D] : q < 2 * D + W ? [q - D - W, W] : [D, q - 2 * D - W]; c.fillStyle = `rgba(150,145,132,${0.12 + r() * 0.3})`; c.beginPath(); c.arc(gx + on[0] * S + (r() - 0.5) * 7, gz + on[1] * S + (r() - 0.5) * 7, 0.6 + r() * 2.2, 0, 7); c.fill(); }
  }, { srgb: true });
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// what you say about it, leaning on it with nothing in your hands. (Two stand in the building: what it is is said once, over either)
const said = { n: 0, t: -99, lever: false };
function sayHeavy() {
  if (G.state !== 'play' || G.t - said.t < (said.n === 1 ? 7 : 3)) return; said.t = G.t; const n = said.n++;
  if (n === 0) { youSay('Somebody dragged this across the door. I guess to keep that thing on the stairs.', 4.2); wait(4.4, () => { if (G.state === 'play') youSay('It\'s full of files. I can\'t move it by hand.', 3.2); }); }
  else if (n === 1) youSay('It\'s way too heavy. And if I did move it, that thing could come up this way too.', 4.6);
  else youSay(['It won\'t move. It\'s too heavy.', 'I can\'t push this by hand.', 'It\'s too heavy.'][n % 3], 2.6);
}

export function jamDoor(floor, g, st) {
  const root = new THREE.Group(), door = () => st.well && st.well.door(PEOPLE), seed = st.turn ? 77 : 31;
  if (st.turn) { root.position.set(st.turn[0], 0, st.turn[1]); root.rotation.y = Math.PI; }
  floor.group.add(root);
  const box = (z) => { const a = [st.X(X - D / 2 - 0.02), st.Z(z - W / 2)], b = [st.X(18.4), st.Z(z + W / 2)]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  const SHUT = box(DOOR), FREE = box(ASIDE), block = (b) => g.rasterBox(...b, HT, { occ: false });
  // the ones still in their row, and the marks
  const B = new Builder(); ROW.forEach((z, i) => { cabinet(B, X, z, seed + i); g.rasterBox(...box(z), HT, { occ: false }); });
  B.finish(root);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(MX1 - MX0, MZ1 - MZ0).rotateX(-Math.PI / 2), marks(seed)); sheet.position.set((MX0 + MX1) / 2, 0.004, (MZ0 + MZ1) / 2); sheet.receiveShadow = true; root.add(sheet);
  // it: hung from its far bottom edge, so the bar can have the near end up
  const it = new THREE.Group(), body = new THREE.Group(), C = new Builder(); cabinet(C, 0, W / 2, seed + 9); C.finish(body); it.add(body); it.position.set(X, 0, 0); root.add(it);
  const at = (z, tip = 0) => { it.position.z = z - W / 2; it.rotation.x = -tip; };
  block(SHUT); at(DOOR);
  const here = () => ({ x: st.X(X - 0.2), y: floor.y + 0.1, z: st.Z(DOOR) });
  const clear = () => { g.clearBox(...SHUT); block(FREE); g.buildNav(0.3); const d = door(); if (d) d.limitSwingSide(g, st.out); };
  let tip = 0, want = 0, rock = 0, hooked = false;
  const jam = {
    off: false,
    // your shoulder against it from the floor: it rocks a hair and comes back down
    push(side) {
      if (jam.off || side !== st.out) return false; // (from the stairs it's the door you try, and that meets it)
      rock = 1; G.audio.play('bang', { pos: here(), vol: 0.22 }); G.audio.play('creak', { pos: here(), vol: 0.22, dur: 0.5, f: 110 }); G.player.shake = Math.max(G.player.shake, 0.003); G.noise(here().x, floor.y, here().z, 5, 'rattle'); sayHeavy(); return true;
    },
    // the door knocks on its back
    knock() { if (!jam.off) rock = 0.5; },
    // the bar's under one end: k, how far along. Let go and it drops back
    lever(k) { want = k > 0 ? 0.012 + k * 0.05 : 0; if (k > 0) it.userData.k = k; },
    start(side) { if (jam.off || said.lever || side !== st.out || G.state !== 'play') return; said.lever = true; youSay('If I lever this over, we can use the stairs. So can that thing.', 4.2); },
    free() {
      if (jam.off) return; jam.off = true; want = 0; const z0 = DOOR; clear();
      const thud = (dt, v) => { G.audio.play('bang', { pos: here(), vol: v, delay: dt }); G.audio.play('creak', { pos: here(), vol: 0.5, dur: 0.35, f: 90, delay: Math.max(0, dt - 0.3) }); };
      thud(0.34, 0.7); thud(0.74, 0.7); thud(1.15, 1);
      // three heaves, each up on its end and down a bit further along
      tween(1.2, (u) => { const n = Math.min(2, Math.floor(u * 3)), q = u * 3 - n, e = q * q * (3 - 2 * q); at(z0 + (ASIDE - z0) * (n + e) / 3, u >= 1 ? 0 : Math.sin(q * Math.PI) * 0.05); }, () => at(ASIDE));
    },
    ready: () => hook(),
    // a run put back
    put() { hook(); const d = door(), off = !!d && !d.lock; tip = want = rock = 0; if (off) { at(ASIDE); clear(); } else { at(DOOR); if (jam.off) { g.clearBox(...FREE); block(SHUT); g.buildNav(0.3); } } jam.off = off; },
  };
  // (how far the door swings is worked out with this moved clear, before any run's put back: it's locked till then, and a door saved wide
  // open has to come back wide open)
  const hook = () => { const d = door(); if (!d || hooked) return; hooked = true; g.clearBox(...SHUT); block(FREE); d.limitSwingSide(g, st.out); g.clearBox(...FREE); block(SHUT); d.onGive = () => jam.knock(); d.onPush = (side) => jam.push(side);
    // from the floor it's the cabinet you've got your shoulder to, not the door behind it
    const atIt = () => !jam.off && Math.sign(G.player.pos.x - st.doorX) === st.out;
    if (d.interactable) { d.interactable.hlObj = () => (atIt() ? it : d.pivot); const was = d.verb; d.verb = () => (atIt() ? 'Push' : was ? was() : null); } };
  floor.updaters.push((dt) => { // (the stairwells are built after the floors)
    if (!hooked) hook(); if (jam.off) return;
    if (tip === want && !rock) return;
    const was = tip; tip = damp(tip, want, want > tip ? 7 : 22, dt); if (Math.abs(tip - want) < 1e-4) { tip = want; if (!want && was > 1e-4) G.audio.play('bang', { pos: here(), vol: 0.3 }); }
    rock = Math.max(0, rock - dt * 2.4); at(DOOR, tip + (rock ? Math.abs(Math.sin(rock * 11)) * rock * 0.006 : 0));
  });
  return jam;
}
