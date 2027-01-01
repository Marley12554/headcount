import { BASEMENT, PEOPLE, ROOF } from './tower.js';
import { officeChair } from './props.js';
import * as THREE from 'three';
import { Builder } from './builder.js';
import * as P from './props.js';
import { floorDrain } from './drain.js';
import { STAIR as S } from './mapdraw.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { Door, doorInteract, HEAD, JAMB } from '../game/doors.js';
import { G, floorName } from '../game/state.js';
import { clamp } from '../util.js';

// the stair door opening on every floor, along z in the west wall of the shaft (x = 18.5)
export const SD = { a0: 20.0, a1: 21.2 };
const NST = 12;
// how far the flight's straight underside sits below the line through the steps' inner corners (vertical)
const WAIST = 0.2;

// One flight as one solid piece of concrete, the way a cast stair is: a sawtooth of risers and treads on top, a
// straight underside running parallel to the pitch, and flat sides, with no gaps and nothing poking through
// (it used to be a stack of separate step blocks laid over a sloped slab, and from below or beside you could see
// the blocks sticking out of the slab and the slivers between them). Local frame: u along the climb (0 at the
// bottom riser, run at the top), v up (0 at the foot, 2 at the top), z across the flight (0..w)
function flightGeometry(run, w, uv = 0.6) {
  const t = run / NST, h = 2 / NST;
  const prof = [[0, -WAIST], [0, h]];
  for (let k = 1; k < NST; k++) prof.push([k * t, k * h], [k * t, (k + 1) * h]);
  prof.push([run, 2], [run, 2 - WAIST]);
  const pos = [], nrm = [], uvs = [], idx = [];
  const vtx = (p, n, a, b) => { pos.push(...p); nrm.push(...n); uvs.push(a * uv, b * uv); return pos.length / 3 - 1; };
  // a flat four-sided face, wound so it faces along n
  const quad = (a, b, c, d, n, ua) => {
    const i0 = vtx(a, n, ...ua[0]), i1 = vtx(b, n, ...ua[1]), i2 = vtx(c, n, ...ua[2]), i3 = vtx(d, n, ...ua[3]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) idx.push(i0, i1, i2, i0, i2, i3); else idx.push(i0, i2, i1, i0, i3, i2);
  };
  // the top: each riser faces down the flight (-u), each tread faces up
  for (let i = 0; i < prof.length - 1; i++) {
    const [u0, v0] = prof[i], [u1, v1] = prof[i + 1];
    if (i === prof.length - 2) { // the top end, against the landing
      quad([u0, v0, 0], [u1, v1, 0], [u1, v1, w], [u0, v0, w], [1, 0, 0], [[v0, 0], [v1, 0], [v1, w], [v0, w]]);
    } else if (u0 === u1) {
      quad([u0, v0, 0], [u1, v1, 0], [u1, v1, w], [u0, v0, w], [-1, 0, 0], [[v0, 0], [v1, 0], [v1, w], [v0, w]]);
    } else {
      quad([u0, v0, 0], [u1, v1, 0], [u1, v1, w], [u0, v0, w], [0, 1, 0], [[u0, 0], [u1, 0], [u1, w], [u0, w]]);
    }
  }
  // the underside, straight up the slope
  const L = Math.hypot(run, 2), nu = [2 / L, -run / L, 0];
  quad([run, 2 - WAIST, 0], [0, -WAIST, 0], [0, -WAIST, w], [run, 2 - WAIST, w], nu, [[L, 0], [0, 0], [0, w], [L, w]]);
  // the two sides: the profile, filled
  const tris = THREE.ShapeUtils.triangulateShape(prof.map(([u, v]) => new THREE.Vector2(u, v)), []);
  for (const [z, nz] of [[0, -1], [w, 1]]) {
    const base = pos.length / 3;
    for (const [u, v] of prof) vtx([u, v, z], [0, 0, nz], u, v);
    for (const [a, b, c] of tris) {
      const A = prof[a], B = prof[b], C = prof[c];
      const cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); // +: counter-clockwise seen from +z
      if ((cz >= 0) === (nz > 0)) idx.push(base + a, base + b, base + c); else idx.push(base + a, base + c, base + b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

defineMat('stair_nosing', () => new THREE.MeshStandardMaterial({ color: 0x9c8a2a, roughness: 0.7 }));

function numberTex(L) {
  return canvasTex(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(30,28,24,0.85)';
    c.font = 'bold 190px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(floorName(L), w / 2, h / 2 + 8);
    // weathering
    for (let i = 0; i < 300; i++) { c.clearRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); }
  });
}
function plateTex(L, line2, T) {
  return canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = '#e8e2d0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b1b1b'; c.fillRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#e8e2d0'; c.textAlign = 'center';
    c.font = 'bold 24px Arial'; c.fillText(T.name, w / 2, 40);
    c.font = 'bold 64px Arial'; c.fillText(floorName(L), w / 2, 108);
    c.font = '15px Arial'; c.fillText(line2, w / 2, 152);
    c.font = '13px Arial'; c.fillText(L === ROOF ? '' : T.max === ROOF ? 'ROOF ACCESS' : 'NO ROOF ACCESS', w / 2, 175);
  });
}

// Built in the drawn stairwell's own coordinates (S), then stood where its place says: this.group is turned, and
// everything asked from outside comes in and goes out in world coordinates. Doors live in the world directly.
export class Stairwell {
  constructor(scene, cfg, place) {
    this.cfg = cfg; // {doors: {L: {...}}}; a lock's or reader's side is -1 for the floor side of the door, 1 for the stair side
    this.place = place; this.id = place.id; place.well = this;
    this.min = place.min; this.max = place.max;
    this.group = new THREE.Group();
    this.group.name = 'stair';
    if (place.turn) { this.group.position.set(place.turn[0], 0, place.turn[1]); this.group.rotation.y = Math.PI; }
    scene.add(this.group);
    this.doors = new Map();
    this.items = [];
    this.fixtures = [];
    this.build();
  }
  build() {
    const B = new Builder(), T = this.place, STAIR_MIN = this.min, STAIR_MAX = this.max;
    const yTop = STAIR_MAX * 4 + 3.4;
    const yBot = STAIR_MIN * 4 - 0.25;
    const run = S.land - S.mid, tread = run / NST;
    for (let L = STAIR_MIN; L <= STAIR_MAX; L++) {
      const y = L * 4;
      // floor landing slab
      B.box('stair_conc', (S.x0 + S.x1) / 2, y - 0.22, (S.land + S.z1) / 2, S.x1 - S.x0, 0.22, S.z1 - S.land, 0, 0, 0, 0.5);
      B.box('stair_nosing', (S.x0 + S.x1) / 2, y - 0.002, S.land + 0.03, S.x1 - S.x0 - 0.012, 0.008, 0.05);
      if (L < STAIR_MAX) {
        // mid landing
        B.box('stair_conc', (S.x0 + S.x1) / 2, y + 2 - 0.22, (S.z0 + S.mid) / 2, S.x1 - S.x0, 0.22, S.mid - S.z0, 0, 0, 0, 0.5);
        // east flight up (z land->mid), west flight up (mid->land)
        for (const flight of ['E', 'W']) {
          const x0 = flight === 'E' ? S.wx1 : S.x0, x1 = flight === 'E' ? S.x1 : S.wx0;
          const xc = (x0 + x1) / 2, w = x1 - x0;
          const base = flight === 'E' ? y : y + 2;
          // the flight, one piece: it runs 3 mm into the shaft wall so its side there is hidden behind the wall
          // (a face flush with the wall would flicker against it). East climbs toward -z, west toward +z
          const fw = w + 0.003;
          if (flight === 'E') B.geo('stair_conc', flightGeometry(run, fw), S.wx1, base, S.land, Math.PI / 2);
          else B.geo('stair_conc', flightGeometry(run, fw), S.wx0, base, S.mid, -Math.PI / 2);
          for (let i = 0; i < NST; i++) {
            const top = base + (i + 1) / 6;
            const zc = flight === 'E' ? S.land - (i + 0.5) * tread : S.mid + (i + 0.5) * tread;
            B.box('stair_nosing', xc, top - 0.004, flight === 'E' ? zc + tread / 2 - 0.03 : zc - tread / 2 + 0.03, w - 0.012, 0.009, 0.05);
          }
          // inner rail (along well edge) with balusters
          const rx = flight === 'E' ? S.wx1 + 0.03 : S.wx0 - 0.03;
          const zA = flight === 'E' ? S.land : S.mid, zB = flight === 'E' ? S.mid : S.land;
          B.pipe('steel_dark', [rx, base + 1.0, zA], [rx, base + 3.0, zB], 0.025, 6);
          for (let k = 0; k <= 15; k++) {
            const t = k / 15;
            const zz = zA + (zB - zA) * t, yy = base + 2 * t;
            B.box('steel_dark', rx, yy, zz, 0.018, 1.0, 0.018);
          }
          // wall handrail
          const wxr = flight === 'E' ? S.x1 - 0.06 : S.x0 + 0.06;
          B.pipe('steel', [wxr, base + 0.95, zA], [wxr, base + 2.95, zB], 0.02, 6);
          // the wall rail turns back into the wall at both ends, on a round wall flange
          const wx = flight === 'E' ? S.x1 : S.x0;
          for (const [yy, zz] of [[base + 0.95, zA], [base + 2.95, zB]]) {
            B.pipe('steel', [wxr, yy, zz], [wx, yy, zz], 0.02, 6);
            B.sphere('steel', wxr, yy, zz, 0.022);
            B.cyl('steel', wx + (flight === 'E' ? -0.004 : 0.004), yy, zz, 0.035, 0.035, 0.008, 12, 0, 0, Math.PI / 2);
          }
        }
        // short rails across the well at landing edges. Not at the bottom landing (B2): nothing drops away there,
        // and that short fenced-off piece walled off the open space under the stairs, which you can walk into
        const bottom = L === STAIR_MIN;
        if (!bottom) B.pipe('steel_dark', [S.wx0 - 0.03, y + 1.0, S.land - 0.02], [S.wx1 + 0.03, y + 1.0, S.land - 0.02], 0.025, 6);
        B.pipe('steel_dark', [S.wx0 - 0.03, y + 3.0, S.mid + 0.02], [S.wx1 + 0.03, y + 3.0, S.mid + 0.02], 0.025, 6);
        for (let k = 0; k < 4; k++) {
          if (!bottom) B.box('steel_dark', S.wx0 + 0.1 + k * 0.2, y, S.land - 0.02, 0.018, 1.0, 0.018);
          B.box('steel_dark', S.wx0 + 0.1 + k * 0.2, y + 2, S.mid + 0.02, 0.018, 1.0, 0.018);
        }
        // newel posts at the well's corners, where the rails meet (at the bottom, only the one at the foot of the
        // flight up, which its rail starts from)
        for (const xx of [S.wx0 - 0.03, S.wx1 + 0.03]) {
          if (!bottom || xx > S.wx1) B.box('steel_dark', xx, y, S.land - 0.02, 0.05, 1.04, 0.05);
          B.box('steel_dark', xx, y + 2, S.mid + 0.02, 0.05, 1.04, 0.05);
        }
      }
      // the top landing: no flight goes up from it, so its whole edge past the head of the last flight is a drop, over the well and
      // on to the wall. The rail carries on across it (you were stopped there, but by nothing you could see)
      else {
        const z = S.land - 0.02, a = S.wx0 - 0.03, m = S.wx1 + 0.03, b = S.x1;
        B.pipe('steel_dark', [a, y + 1.0, z], [b, y + 1.0, z], 0.025, 6);
        for (const xx of [a, m]) B.box('steel_dark', xx, y, z, 0.05, 1.04, 0.05);
        for (const [p, q] of [[a, m], [m, b]]) { const n = Math.max(1, Math.round((q - p) / 0.2)); for (let k = 1; k < n; k++) B.box('steel_dark', p + (q - p) * k / n, y, z, 0.018, 1.0, 0.018); }
        B.cyl('steel_dark', b - 0.004, y + 1.0, z, 0.045, 0.045, 0.008, 12, 0, 0, Math.PI / 2); // (its flange on the wall)
      }
      // big number on east wall facing the door
      const nm = new THREE.MeshStandardMaterial({ map: numberTex(L), transparent: true, roughness: 0.9, depthWrite: false });
      B.plane(nm, S.x1 - 0.005, y + 1.75, this.id === 'B' && L === 0 ? 19.2 : 19.9, 0.95, 0.95, -Math.PI / 2); // (beside the exit door, where there is one)
      // sign plate by the door (stair side)
      const cfg = this.cfg.doors[L] || {};
      const pm = new THREE.MeshStandardMaterial({ map: plateTex(L, cfg.plate, T), roughness: 0.5 });
      B.plane(pm, S.x0 + 0.005, y + 1.55, 19.55, 0.34, 0.255, Math.PI / 2);
      // emergency light at landing
      P.emergLight(B, S.x0 + 0.04, y + 2.45, SD.a0 + 0.6, -Math.PI / 2);
      this.fixtures.push({ pos: new THREE.Vector3(T.X(S.x0 + 0.4), y + 2.4, T.Z(SD.a0 + 0.6)), color: 0xffe2b8, intensity: 10, dist: 9, stair: this, level: L, on: () => G.flag('power') && L !== PEOPLE, flicker: L === BASEMENT ? 'dying' : L % 5 === 2 ? 'buzz' : 'steady' });
    }
    // shaft walls (inner faces) with door openings on west wall
    const wall = 'wall_stair';
    const yb = yBot, yt = yTop;
    const panel = (mat, x, y0, z, w, h, ry) => B.plane(mat, x, y0 + h / 2, z, w, h, ry);
    // north, south, east: full planes (split in chunks to keep uv scale sane)
    for (let y0 = yb; y0 < yt; y0 += 4) {
      const h = Math.min(4, yt - y0);
      panel(wall, (S.x0 + S.x1) / 2, y0, S.z0, S.x1 - S.x0, h, 0);
      panel(wall, (S.x0 + S.x1) / 2, y0, S.z1, S.x1 - S.x0, h, Math.PI);
      panel(wall, S.x1, y0, (S.z0 + S.z1) / 2, S.z1 - S.z0, h, -Math.PI / 2);
    }
    for (let L = STAIR_MIN; L <= STAIR_MAX; L++) {
      const y = L * 4;
      const y0 = L === STAIR_MIN ? yb : y - 0.2, y1 = L === STAIR_MAX ? yt : y + 3.8;
      const dw = SD.a1 - SD.a0, dc = (SD.a0 + SD.a1) / 2;
      panel(wall, S.x0, y0, (S.z0 + SD.a0) / 2, SD.a0 - S.z0, y1 - y0, Math.PI / 2);
      panel(wall, S.x0, y0, (SD.a1 + S.z1) / 2, S.z1 - SD.a1, y1 - y0, Math.PI / 2);
      panel(wall, S.x0, y + HEAD, dc, dw, y1 - (y + HEAD), Math.PI / 2);
      if (y0 < y) panel(wall, S.x0, y0, dc, dw, y - y0, Math.PI / 2);

    }
    // ceiling at top & pit floor
    B.box('ce_conc', (S.x0 + S.x1) / 2, yt - 0.006, (S.z0 + S.z1) / 2, S.x1 - S.x0, 0.2, S.z1 - S.z0);
    // the bottom of the well: the lowest floor's concrete carries on under the first flights and the well (the
    // landing slab only covers the landing), so looking down over the rail you see a floor, not a black void;
    // a floor drain in the corner under the return flight, and a strip of dust and grit along the walls
    const yp = STAIR_MIN * 4;
    B.box('stair_conc', (S.x0 + S.x1) / 2, yp - 0.3, (S.z0 + S.land) / 2, S.x1 - S.x0, 0.3, S.land - S.z0, 0, 0, 0, 0.5);
    floorDrain(B, S.x0 + 0.62, yp, S.z0 + 0.62);
    B.finish(this.group);
    // make wall material double-check: planes face inward already
    // doors for each level
    for (let L = STAIR_MIN; L <= STAIR_MAX; L++) {
      const cfg = this.cfg.doors[L] || { lock: { type: 'oneway', side: -1, hint: '' } };
      const [dcx, dcz] = T.doorCell, da = [T.Z(SD.a0), T.Z(SD.a1)].sort((a, b) => a - b);
      const turned = (o) => (o && o.side && T.turn ? { ...o, side: -o.side } : o);
      // the stair doors swing both ways and open away from whoever opens them, from either side (the user's
      // call: a door you have to pull toward you plays badly). Before, they swung the escape way only
      const d = new Door({ cx: dcx, cz: dcz, axis: 'z', a0: da[0], a1: da[1], y: L * 4, level: L, kind: 'fire', hinge: T.turn ? 0 : 1, lock: turned(cfg.lock) ?? null, swingSide: 0, twoWay: true, monsterOk: cfg.monsterOk !== false, reader: turned(cfg.reader) || null, name: (T.turn ? 'stairB' : 'stair') + L, stairDoor: true, stairSide: T.s, papered: !!(cfg.lock && cfg.lock.type === 'never') });
      this.doors.set(L, d);
      d.root.name = 'stairdoor' + (T.turn ? 'B' : '') + L; d.stair = this;
      this.group.parent.add(d.root);
      const it = doorInteract(d, cfg.hooks || {});
      it.anyZone = true;
      this.items.push(it);
      d.interactable = it;
      // barricade on the stair side
      if (cfg.barricade) {
        const bb = new Builder();
        bb.box('painted_metal', S.x0 + 0.35, L * 4, 20.5, 0.6, 1.3, 0.5, 0.1);
        bb.box('painted_metal', S.x0 + 0.35, L * 4 + 1.3, 20.4, 0.55, 1.3, 0.45, -0.15, 0, 0.05);
        bb.box('desk', S.x0 + 0.75, L * 4, 20.6, 0.8, 0.75, 1.5, 0.3);
        bb.push(S.x0 + 0.95, L * 4 + 1.4, 20.35, 0.6, Math.PI - 0.12); bb.push(0, -0.5, 0); officeChair(bb); bb.pop(); bb.pop(); // upside down on it
        bb.box('cardboard', S.x0 + 0.5, L * 4, 19.75, 0.5, 0.45, 0.45, 0.3);
        bb.finish(this.group);
        d.barricade = true;
      }
    }
  }
  door(L) { return this.doors.get(L); }
  // ---- zone functions ----
  // on the floor at the very bottom (B2), not up on the stairs: the open space under the flight and the half
  // landing, and the bottom of the well, are floor you can walk on
  underB2(x, z, y) { return this.under(this.place.X(x), this.place.Z(z), y); }
  under(x, z, y) { return y < this.min * 4 + 0.9 && x < S.wx1 && z < S.land; }
  // the low end of that space, under the half landing (1.8 m of headroom): you crouch to get in there
  crouchAt(p) { return p.y < this.min * 4 + 0.9 && this.place.X(p.x) < S.wx1 + 0.1 && this.place.Z(p.z) < S.mid + 0.3; }
  ground(x, z, y) {
    x = this.place.X(x); z = this.place.Z(z);
    if (this.under(x, z, y)) return this.min * 4;
    let r;
    if (z >= S.land) r = 4 * Math.round(y / 4);
    else if (z <= S.mid) r = 4 * Math.round((y - 2) / 4) + 2;
    else {
      const t = clamp((S.land - z) / (S.land - S.mid), 0, 1);
      if (x >= (S.wx0 + S.wx1) / 2) { const k = Math.round((y - 2 * t) / 4); r = 4 * k + 2 * t; }
      else { const w = 2 + 2 * (1 - t); const k = Math.round((y - w) / 4); r = 4 * k + w; }
    }
    return clamp(r, this.min * 4, this.max * 4);
  }
  collide(x, z, r, y) {
    const T = this.place, STAIR_MIN = this.min, STAIR_MAX = this.max;
    x = T.X(x); z = T.Z(z);
    const L = Math.round(y / 4);
    const nearLanding = Math.abs(y - L * 4) < 0.35;
    const d = this.doors.get(L);
    const doorOpen = d && nearLanding && d.openAmt > 0.55;
    for (let it = 0; it < 3; it++) {
      // outer bounds
      if (!(doorOpen && z > SD.a0 + 0.05 && z < SD.a1 - 0.05)) x = Math.max(x, S.x0 + r);
      else if (x < S.x0 + r) { z = clamp(z, SD.a0 + JAMB + r, SD.a1 - JAMB - r); }
      x = Math.min(x, S.x1 - r); z = clamp(z, S.z0 + r, S.z1 - r);
      // well (at the very bottom it's floor; there, the side of the flight up and its rail are the edge instead)
      if (y >= STAIR_MIN * 4 + 0.9) [x, z] = pushBox(x, z, r, S.wx0, S.mid, S.wx1, S.land);
      else [x, z] = pushBox(x, z, r, S.wx1 - 0.03, S.z0 - 1, S.wx1 + 0.03, S.land - 0.02);
      // top: no flight above roof landing
      if (y > STAIR_MAX * 4 - 0.6) [x, z] = pushBox(x, z, r, S.wx1, S.mid - 0.02, S.x1 + 1, S.land - 0.05);
      // barricades
      if (d && d.barricade && nearLanding) [x, z] = pushBox(x, z, r, S.x0 - 1, 19.5, S.x0 + 1.2, 21.5);
      if (d && nearLanding) { const p = d.collide(T.X(x), T.Z(z), r); if (p) { x += p[0] * T.s; z += p[1] * T.s; } }
    }
    return [T.X(x), T.Z(z)];
  }
}

function pushBox(x, z, r, x0, z0, x1, z1) {
  const cx = clamp(x, x0, x1), cz = clamp(z, z0, z1);
  let dx = x - cx, dz = z - cz;
  const d = Math.hypot(dx, dz);
  if (d >= r) return [x, z];
  if (d < 1e-6) {
    const l = x - x0, rr = x1 - x, t = z - z0, b = z1 - z;
    const m = Math.min(l, rr, t, b);
    if (m === l) return [x0 - r, z]; if (m === rr) return [x1 + r, z]; if (m === t) return [x, z0 - r]; return [x, z1 + r];
  }
  return [cx + dx / d * r, cz + dz / d * r];
}
export { pushBox };
