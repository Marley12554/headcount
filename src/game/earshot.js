// Talking is out loud, both ways. What you say to Clyde (the talk and mark wheels) and what he says back only
// carries as far as a voice would: down a corridor, round into the next room muffled, out through an open stair
// door and up and down the stairwell with an echo, hardly at all through a shut door, not through a slab. His
// caption shows only when you could hear him, and looks the way he'd sound: smaller and fainter with distance,
// soft and partly lost through a door or a wall, spread out when it comes down the stairwell. What you say shows as
// your own caption first; if he couldn't hear you, he just doesn't answer.
import * as THREE from 'three';
import { G } from './state.js';
import { stairAt, nearestStair, ELEV } from '../world/mapdraw.js';

const placeOf = (pos, zone) => {
  let k = zone ? zone.kind : 'outside';
  if (k === 'elev') return { k, L: Math.round(pos.y / 4) };
  if (k === 'plenum') return { k: 'floor', L: zone.level, floor: zone.floor, over: true }; // (up over the ceiling of a floor)
  if (k === 'gondola') k = 'outside';
  if (k === 'floor') return { k: 'floor', L: zone.level, floor: zone.floor };
  if (k === 'stair' || (k !== 'outside' && k !== 'plenum' && stairAt(pos.x, pos.z))) return { k: 'stair', L: Math.round(pos.y / 4), st: nearestStair(pos.x, pos.z) };
  return { k, L: Math.round(pos.y / 4) };
};
const doorOpen = (st, L) => { const d = st.door(L); return !d || d.openAmt > 0.3; };

// out of the lift, or into it: how far it is from the car to somewhere just outside its doors on floor L. Stood there with them open,
// it's straight through; shut, it's muffled and much shorter; up or down the shaft, or going, next to nothing
const MOUTH = { x: ELEV.doorX, z: 13.3 };
function outOfCar(q, L) {
  const e = G.world.elev, leg = Math.hypot(q.x - MOUTH.x, q.z - MOUTH.z); if (!e) return { d: leg, shut: false, open: true };
  if (e.moving || Math.abs(e.y - L * 4) > 0.5) return { d: leg * 2.5 + 5 + Math.abs(e.y - L * 4) * 2.4, k: 2.5, open: false };
  return e.gap() > 0.12 ? { d: leg, k: 1, open: true } : { d: leg * 2.6 + 2, k: 2.6, open: false };
}

// how well a voice at a carries to b: { a: 0 (not at all) .. 1 (right there), muffled, echo }
// r: how far the voice carries in the open (a normal voice about 22 m, a whisper 6 m)
export function earshot(aPos, aZone, bPos, bZone, r = 22) {
  const A = placeOf(aPos, aZone), B = placeOf(bPos, bZone);
  let d = 1e9, muffled = false, echo = false;
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const well = (p, q) => Math.hypot(p.x - q.x, p.z - q.z, (p.y - q.y) * 0.6);
  if (A.k === 'elev' || B.k === 'elev') {
    const inA = A.k === 'elev', O = inA ? B : A, cp = inA ? aPos : bPos, op = inA ? bPos : aPos;
    if (A.k === B.k) d = flat(aPos, bPos); // (both in it)
    else if (O.k === 'outside') { muffled = true; d = flat(aPos, bPos) * 2.6 + Math.abs(cp.y - op.y) * 2; }
    else {
      // through its doors, and on from there as from anywhere else on that floor
      const c = outOfCar(cp, O.L); let on = flat(op, MOUTH); muffled = !c.open;
      if (O.k === 'floor') { const g = O.floor && O.floor.grid, fy = O.floor ? O.floor.y : 0; if (O.over || g && g.losBlocked(op.x, op.y + (op.y - fy > 1 ? 0 : 1.5) - fy, op.z, MOUTH.x, 1.5, MOUTH.z, { doorGlass: false })) { muffled = true; on *= c.open ? 2.2 : 1.5; } }
      else { const M = O.st.at(18.5, 20.6), L = Math.round(cp.y / 4), e = G.world.elev, lv = e && !e.moving ? L : O.L; on = Math.hypot(M[0] - MOUTH.x, M[1] - MOUTH.z) * 1.4 + Math.hypot(op.x - M[0], op.z - M[1], (op.y - lv * 4) * 0.6) / 1.5; echo = Math.abs(op.y - lv * 4) > 2.5; muffled = true; const q = outOfCar(cp, lv); c.d = q.d; c.k = q.k; if (!doorOpen(O.st, lv)) on *= 2.6; }
      d = c.d + on * (c.k > 1 ? 1.6 : 1);
    }
  } else if (A.k === 'floor' && B.k === 'floor') {
    if (A.L === B.L) {
      d = flat(aPos, bPos); if (A.over !== B.over) { d *= 1.6; muffled = true; }
      // round a corner or through a wall: muffled, and it doesn't carry as far
      const g = A.floor && A.floor.grid, fy = A.floor ? A.floor.y : 0;
      if (!muffled && g && g.losBlocked(aPos.x, aPos.y + 1.5 - fy, aPos.z, bPos.x, bPos.y + 1.5 - fy, bPos.z, { doorGlass: false })) { muffled = true; d *= 2.2; }
    }
  } else if (A.k === 'stair' && B.k === 'stair') {
    // the stairwell carries it up and down, with an echo the further it goes (from one stairwell to the other: not at all)
    if (A.st === B.st) d = well(aPos, bPos) / 1.5; echo = Math.abs(aPos.y - bPos.y) > 2.5;
  } else if ((A.k === 'floor' && B.k === 'stair') || (A.k === 'stair' && B.k === 'floor')) {
    const F = A.k === 'floor' ? A : B, fp = A.k === 'floor' ? aPos : bPos, sp = A.k === 'floor' ? bPos : aPos;
    const st = (A.k === 'floor' ? B : A).st, M = st.at(18.5, 20.6); // the stair door, where the stairwell and the floor meet
    const m = { x: M[0], y: F.L * 4, z: M[1] };
    d = flat(fp, m) + well(m, sp) / 1.5;
    echo = Math.abs(sp.y - F.L * 4) > 2.5;
    if (!doorOpen(st, F.L)) { muffled = true; d *= 2.6; }
  } else if (A.k === 'stair' || B.k === 'stair') { // (and the other outside: through the shaft's own wall)
    muffled = true; d = Math.hypot(aPos.x - bPos.x, aPos.y - bPos.y, aPos.z - bPos.z) * 3.5;
  } else { // (outside, both of you or one)
    const up = A.k !== B.k && Math.max(A.k === 'floor' ? A.L : -9, B.k === 'floor' ? B.L : -9) > 0;
    d = up ? Math.hypot(aPos.x - bPos.x, aPos.y - bPos.y, aPos.z - bPos.z) * 1.3 : flat(aPos, bPos);
    if (A.k !== B.k) {
      // in and out: through the bay's open shutter it carries, through the glass it's muffled
      const w = G.world.ext && G.world.ext.way, open = w && w.open && (A.k === 'floor' ? A : B).L === w.level;
      const viaDoor = open ? Math.hypot(aPos.x - w.x, aPos.z - w.z) + Math.hypot(bPos.x - w.x, bPos.z - w.z) : 1e9;
      if (open && viaDoor < d * 1.4 + 4) d = viaDoor; else { muffled = true; d *= 2.6; }
    }
  }
  const a = Math.max(0, Math.min(1, 1 - d / r));
  return { a, muffled, echo };
}

// the player's voice to Clyde, and Clyde's to the player
export function youReach(pa) { const p = G.player; return earshot(p.eyePos(new THREE.Vector3()), p.zone, pa.headPos(new THREE.Vector3()), pa.zone, 22); }
export function clydeReach(pa, whisper) { const p = G.player; return earshot(pa.headPos(new THREE.Vector3()), pa.zone, p.eyePos(new THREE.Vector3()), p.zone, whisper ? 6 : 22); }

// some of the letters lost, the further and more muffled it is (the same ones each time for a given line)
export function garble(text, lost) {
  if (lost <= 0.02) return text;
  let h = 7, out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]; h = (h * 31 + ch.charCodeAt(0) + i) % 9973;
    out += /[a-z0-9]/i.test(ch) && (h % 100) / 100 < lost ? '·' : ch;
  }
  return out;
}
// how his caption looks for what reached you: classes on the caption, and how much of it is lost
export function styleCaption(el, h) {
  const far = h.a < 0.55, faint = h.a < 0.28;
  el.classList.toggle('far', far); el.classList.toggle('faint', faint);
  el.classList.toggle('muffled', h.muffled); el.classList.toggle('echo', h.echo);
  el.style.setProperty('--aud', (0.35 + 0.65 * Math.min(1, h.a / 0.6)).toFixed(2));
  return h.muffled ? Math.max(0, 0.45 - h.a) * 0.9 + (faint ? 0.15 : 0) : faint ? (0.28 - h.a) * 1.4 : 0;
}

// what you say, as your own caption: a line, for a moment, above where his go
let youEl = null, youT = -99;
export const youLast = () => youT;
export function youSay(text, dur = 2.6) {
  if (!youEl) {
    const lines = document.getElementById('lines'); if (!lines) return;
    youEl = document.createElement('div'); youEl.id = 'youtalk'; youEl.innerHTML = '<b class="who">You</b><span></span>'; lines.insertBefore(youEl, document.getElementById('ptalk') || document.getElementById('hotName'));
  }
  youEl.querySelector('span').textContent = text;
  youEl.classList.add('show'); youT = G.t;
  clearTimeout(youSay.tm); youSay.tm = setTimeout(() => { youEl.classList.remove('show'); }, dur * 1000);
}
