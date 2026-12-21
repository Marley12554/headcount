import * as THREE from 'three';
import { Builder } from './builder.js';
import * as P from './props.js';
import { STAIR as S } from './mapdraw.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { Door, doorInteract, HEAD, JAMB } from '../game/doors.js';
import { G, floorName } from '../game/state.js';
import { clamp } from '../util.js';

export const STAIR_MIN = -2, STAIR_MAX = 20;
// the stair door opening on every floor, along z in the west wall of the shaft (x = 18.5)
export const SD = { a0: 20.0, a1: 21.2 };
const NST = 12;

defineMat('stair_nosing', () => new THREE.MeshStandardMaterial({ color: 0x9c8a2a, roughness: 0.7 }));
defineMat('stair_conc', () => { const m = M('fl_conc').clone(); return m; });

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
function plateTex(L, line2) {
  return canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = '#e8e2d0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b1b1b'; c.fillRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#e8e2d0'; c.textAlign = 'center';
    c.font = 'bold 24px Arial'; c.fillText('STAIR A', w / 2, 40);
    c.font = 'bold 64px Arial'; c.fillText(floorName(L), w / 2, 108);
    c.font = '15px Arial'; c.fillText(line2, w / 2, 152);
    c.font = '11px Arial'; c.fillText(L === 20 ? '' : 'ROOF ACCESS ▲', w / 2, 174);
  });
}

export class Stairwell {
  constructor(scene, cfg) {
    this.cfg = cfg; // {doors: {L: {...}} , floors: Map}
    this.group = new THREE.Group();
    this.group.name = 'stair';
    scene.add(this.group);
    this.doors = new Map();
    this.items = [];
    this.fixtures = [];
    this.build();
  }
  build() {
    const B = new Builder();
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
          for (let i = 0; i < NST; i++) {
            const top = base + (i + 1) / 6;
            const zc = flight === 'E' ? S.land - (i + 0.5) * tread : S.mid + (i + 0.5) * tread;
            B.box('stair_conc', xc, top - 0.326, zc, w, 0.326, tread + 0.002, 0, 0, 0, 0.6);
            B.box('stair_nosing', xc, top - 0.004, flight === 'E' ? zc + tread / 2 - 0.03 : zc - tread / 2 + 0.03, w - 0.012, 0.009, 0.05);
          }
          // sloped soffit under the flight. rotation about x by +ang tips local +z downward, which is the
          // way the east flight falls (it climbs toward -z); the west flight climbs toward +z
          const ang = Math.atan2(2, run);
          const midY = base + 1 - 0.3;
          B.box('stair_conc', xc, midY - 0.08, (S.land + S.mid) / 2, w - 0.012, 0.16, Math.hypot(run, 2), 0, flight === 'E' ? ang : -ang);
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
        // short rails across the well at landing edges
        B.pipe('steel_dark', [S.wx0 - 0.03, y + 1.0, S.land - 0.02], [S.wx1 + 0.03, y + 1.0, S.land - 0.02], 0.025, 6);
        B.pipe('steel_dark', [S.wx0 - 0.03, y + 3.0, S.mid + 0.02], [S.wx1 + 0.03, y + 3.0, S.mid + 0.02], 0.025, 6);
        for (let k = 0; k < 4; k++) {
          B.box('steel_dark', S.wx0 + 0.1 + k * 0.2, y, S.land - 0.02, 0.018, 1.0, 0.018);
          B.box('steel_dark', S.wx0 + 0.1 + k * 0.2, y + 2, S.mid + 0.02, 0.018, 1.0, 0.018);
        }
        // newel posts at the well's corners, where the rails meet
        for (const xx of [S.wx0 - 0.03, S.wx1 + 0.03]) {
          B.box('steel_dark', xx, y, S.land - 0.02, 0.05, 1.04, 0.05);
          B.box('steel_dark', xx, y + 2, S.mid + 0.02, 0.05, 1.04, 0.05);
        }
      }
      // big number on east wall facing the door
      const nm = new THREE.MeshStandardMaterial({ map: numberTex(L), transparent: true, roughness: 0.9, depthWrite: false });
      B.plane(nm, S.x1 - 0.005, y + 1.75, 19.9, 0.95, 0.95, -Math.PI / 2);
      // sign plate by the door (stair side)
      const cfg = this.cfg.doors[L] || {};
      const pm = new THREE.MeshStandardMaterial({ map: plateTex(L, cfg.plate || 'NO RE-ENTRY'), roughness: 0.5 });
      B.plane(pm, S.x0 + 0.005, y + 1.55, 19.55, 0.34, 0.255, Math.PI / 2);
      // emergency light at landing
      P.emergLight(B, S.x0 + 0.04, y + 2.45, SD.a0 + 0.6, -Math.PI / 2);
      this.fixtures.push({ pos: new THREE.Vector3(S.x0 + 0.4, y + 2.4, SD.a0 + 0.6), color: 0xffe2b8, intensity: 10, dist: 9, stair: true, level: L, on: () => G.flag('power') && L !== 10, flicker: L === 7 ? 'dying' : L % 5 === 2 ? 'buzz' : 'steady' });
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
    B.box('ce_conc', (S.x0 + S.x1) / 2, yt, (S.z0 + S.z1) / 2, S.x1 - S.x0, 0.2, S.z1 - S.z0);
    // the bottom of the well: the lowest floor's concrete carries on under the first flights and the well (the
    // landing slab only covers the landing), so looking down over the rail you see a floor, not a black void;
    // a floor drain in the corner under the return flight, and a strip of dust and grit along the walls
    const yp = STAIR_MIN * 4;
    B.box('stair_conc', (S.x0 + S.x1) / 2, yp - 0.3, (S.z0 + S.land) / 2, S.x1 - S.x0, 0.3, S.land - S.z0, 0, 0, 0, 0.5);
    B.box('steel_dark', S.x0 + 0.45, yp, S.z0 + 0.45, 0.22, 0.004, 0.22);
    for (let k = 0; k < 6; k++) B.box('black', S.x0 + 0.37 + k * 0.032, yp + 0.0005, S.z0 + 0.45, 0.012, 0.0045, 0.18);
    B.finish(this.group);
    // make wall material double-check: planes face inward already
    // doors for each level
    for (let L = STAIR_MIN; L <= STAIR_MAX; L++) {
      const cfg = this.cfg.doors[L] || { lock: { type: 'oneway', side: -1, hint: '' } };
      // the stair doors swing both ways and open away from whoever opens them, from either side (the user's
      // call: a door you have to pull toward you plays badly). Before, they swung the escape way only
      const d = new Door({ cx: 18, cz: 20, axis: 'z', a0: SD.a0, a1: SD.a1, y: L * 4, level: L, kind: 'fire', hinge: 1, lock: cfg.lock ?? null, swingSide: 0, twoWay: true, monsterOk: cfg.monsterOk !== false, reader: cfg.reader || null, name: 'stair' + L });
      d.stairDoor = true;
      this.doors.set(L, d);
      d.root.name = 'stairdoor' + L;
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
        bb.box('chair', S.x0 + 0.9, L * 4 + 0.75, 20.4, 0.5, 0.5, 0.5, 0.6, 0.4);
        bb.box('cardboard', S.x0 + 0.5, L * 4, 19.75, 0.5, 0.45, 0.45, 0.3);
        bb.finish(this.group);
        d.barricade = true;
      }
    }
  }
  door(L) { return this.doors.get(L); }
  // ---- zone functions ----
  ground(x, z, y) {
    let r;
    if (z >= S.land) r = 4 * Math.round(y / 4);
    else if (z <= S.mid) r = 4 * Math.round((y - 2) / 4) + 2;
    else {
      const t = clamp((S.land - z) / (S.land - S.mid), 0, 1);
      if (x >= (S.wx0 + S.wx1) / 2) { const k = Math.round((y - 2 * t) / 4); r = 4 * k + 2 * t; }
      else { const w = 2 + 2 * (1 - t); const k = Math.round((y - w) / 4); r = 4 * k + w; }
    }
    return clamp(r, STAIR_MIN * 4, STAIR_MAX * 4);
  }
  collide(x, z, r, y) {
    const L = Math.round(y / 4);
    const nearLanding = Math.abs(y - L * 4) < 0.35;
    const d = this.doors.get(L);
    const doorOpen = d && nearLanding && d.openAmt > 0.55;
    for (let it = 0; it < 3; it++) {
      // outer bounds
      if (!(doorOpen && z > SD.a0 + 0.05 && z < SD.a1 - 0.05)) x = Math.max(x, S.x0 + r);
      else if (x < S.x0 + r) { z = clamp(z, SD.a0 + JAMB + r, SD.a1 - JAMB - r); }
      x = Math.min(x, S.x1 - r); z = clamp(z, S.z0 + r, S.z1 - r);
      // well
      [x, z] = pushBox(x, z, r, S.wx0, S.mid, S.wx1, S.land);
      // bottom: no flight below B2
      if (y < STAIR_MIN * 4 + 0.6) [x, z] = pushBox(x, z, r, S.x0 - 1, S.mid - 0.02, S.wx0, S.land - 0.05);
      // top: no flight above roof landing
      if (y > STAIR_MAX * 4 - 0.6) [x, z] = pushBox(x, z, r, S.wx1, S.mid - 0.02, S.x1 + 1, S.land - 0.05);
      // barricades
      if (d && d.barricade && nearLanding) [x, z] = pushBox(x, z, r, S.x0 - 1, 19.5, S.x0 + 1.2, 21.5);
      if (d && nearLanding) { const p = d.collide(x, z, r); if (p) { x += p[0]; z += p[1]; } }
    }
    return [x, z];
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
