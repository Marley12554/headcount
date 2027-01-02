// World: owns floors, stairwell, elevator, exterior. Picks the zone the player is in,
// decides what gets drawn, and answers raycasts / sight checks in world coordinates.
import { ROOF, EXEC } from './tower.js';
import { lampLit } from './litroom.js';
import { catchShadows } from '../render/shadows.js';
import * as THREE from 'three';
import { G } from '../game/state.js';
import { STAIR, STAIRS, ELEV, FOOT, stairAt } from './mapdraw.js';
export { FOOT };
import { clamp } from '../util.js';
import { ducks } from './shutter.js';
import { HEAD } from '../game/doors.js';
import { SD } from './stair.js';
import { stairSolid } from '../monster/nav.js';

// is (x, z) inside the building at this level? (a level with no floor built has the tower's own outline)
export const inFoot = (x, z, L = 0) => { const f = G.world && G.world.floors.get(L); return f ? f.inside(x, z) : x > FOOT.x0 && x < FOOT.x1 && z > FOOT.z0 && z < FOOT.z1; };
export const inCar = (x, z) => x > ELEV.x0 && x < ELEV.x1 && z > ELEV.z0 && z < ELEV.z1;

const _n = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector4();
// how far off the stairwell still shows through a stair door's window: clear up to PEEK0, gone by PEEK1 (metres)
const PEEK0 = 11, PEEK1 = 15;

// ray against the inside of an axis-aligned box (walls + floor + ceiling)
export function insideBoxRay(o, d, maxT, x0, y0, z0, x1, y1, z1) {
  let best = maxT, nx = 0, ny = 0, nz = 0;
  const test = (t, a, b, c) => { if (t > 1e-4 && t < best) { best = t; nx = a; ny = b; nz = c; } };
  if (d.x > 0) test((x1 - o.x) / d.x, -1, 0, 0); else if (d.x < 0) test((x0 - o.x) / d.x, 1, 0, 0);
  if (d.y > 0) test((y1 - o.y) / d.y, 0, -1, 0); else if (d.y < 0) test((y0 - o.y) / d.y, 0, 1, 0);
  if (d.z > 0) test((z1 - o.z) / d.z, 0, 0, -1); else if (d.z < 0) test((z0 - o.z) / d.z, 0, 0, 1);
  if (best >= maxT) return null;
  return { t: best, n: _n.set(nx, ny, nz) };
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.floors = new Map();
    this.zones = new Map();
    this.stairs = [];  // the stairwells, A first (each one's place is its .place, see STAIRS in mapdraw.js)
    this.stair = null; // Stair A, the one the story's doors are on
    this.elev = null; this.ext = null; this.shell = null;
    this.special = null; // forced zone (plenum crawl, gondola)
    this.visLevels = new Set();
    this.farLevels = new Set(); // seen through a stair door that stands open on another landing than yours
    this.peekLevels = new Set(); // seen only through a shut stair door's window (a stairwell's own .peek is the same for it)
    this.stairVis = false; this.carVis = false; this.extVis = true;
  }
  addFloor(f) {
    this.floors.set(f.level, f);
    catchShadows(f.group); this.scene.add(f.group);
    this.zones.set(f.level, this.floorZone(f));
  }
  floorZone(f) {
    const def = f.def;
    return {
      kind: 'floor', level: f.level, floor: f,
      collide: (x, z, r) => f.grid.collide(x, z, r),
      // the last collide ended still overlapping something (a gap too narrow to stand in)
      stuck: () => f.grid.lastResidual > 0.02,
      ground: (x, z) => f.y + (def.groundAt ? def.groundAt(x, z) : 0) + f.grid.topAt(x, z), // (and up on anything low that's lying there)
      surface: (x, z) => f.grid.topAt(x, z) > 0 && f.grid.topSurf.get(f.grid.si(Math.floor(x * 5), Math.floor(z * 5))) || (def.surface && def.surface(x, z)) || f.surfaceAt(x, z),
      reverb: def.reverb || 'office', wet: def.wet ?? 0.3,
      noiseMul: def.noiseMul,
      crouchAt: (p, b) => !!f.lows && ducks(f, p, b),
    };
  }
  addStair(stair) {
    const place = stair.place, cell = place.doorCell;
    this.stairs.push(stair); if (place.id === 'A') this.stair = stair;
    stair.vis = false; stair.peek = 0;
    stair.zone = {
      kind: 'stair', stair: place,
      get level() { return Math.round(G.player.pos.y / 4); },
      collide: (x, z, r, y) => stair.collide(x, z, r, y),
      ground: (x, z, y) => stair.ground(x, z, y),
      crouchAt: (p) => stair.crouchAt(p),
      surface: () => 'conc', reverb: 'stair', wet: 0.55,
    };
    if (place.id === 'A') this.stairZone = stair.zone;
    // stair doors also live in each built floor's collision / sight
    for (const [L, f] of this.floors) {
      const d = stair.door(L);
      if (!d || f.def.core === false && !f.def.stairDoor || f.grid.ch(...cell) !== 'S') continue;
      f.grid.dyn.push(d);
      // how far it can swing out onto this floor before it meets a wall or furniture there
      d.limitSwingSide(f.grid, place.out);
      if (!f._doorMap) f._doorMap = new Map();
      f._doorMap.set(cell.join(), d);
    }
  }
  setElevator(elev) {
    this.elev = elev;
    this.elevZone = {
      kind: 'elev',
      get level() { return Math.round(elev.y / 4); },
      collide: (x, z, r) => elev.collide(x, z, r),
      ground: () => elev.y, snap: true,
      surface: () => 'tile', reverb: 'elevator', wet: 0.3,
    };
  }
  zoneFor(pos, cur) {
    if (this.special) return this.special;
    const { x, y, z } = pos;
    const st = stairAt(x, z);
    if (st && st.well && y > st.min * 4 - 0.6 && y < st.max * 4 + 0.6) return st.well.zone;
    if (this.elev && inCar(x, z) && Math.abs(y - this.elev.y) < 1.2) return this.elevZone;
    const L = Math.round(y / 4);
    if (!inFoot(x, z, L)) return this.ext ? this.ext.zone : cur;
    return this.zones.get(L) || cur;
  }
  floorAt(L) { return this.floors.get(L); }
  // is this stairwell (its place) being drawn?
  stairSeen(place) { return !!(place && place.well && place.well.vis); }
  // ---------- visibility ----------
  // through a shut stair door's window: { k: how clearly (0..1), inView: it's on screen }, or null when nothing could be
  // seen through it from where you stand (behind something, too far off, or along the door)
  peek(d, zone) {
    if (!d || !d.dark || d.barricade) return null;
    const e = G.player.eyePos(_e), w = d.windowPos(_w);
    const across = Math.abs(e.x - w.x), dist = e.distanceTo(w);
    if (dist > PEEK1 || across < dist * 0.2) return null;
    if (zone.kind === 'floor') { const f = zone.floor; if (f.grid.losBlocked(e.x, e.y - f.y, e.z, w.x + d.stair.place.out * 0.12, w.y - f.y, w.z)) return null; }
    // where the window is on the screen (-1..1 each way): nothing beyond it needs drawing outside that
    const cam = G.cam, rect = [1, 1, -1, -1]; cam.updateMatrixWorld();
    for (const dy of [-0.25, 0.25]) for (const dz of [-0.09, 0.09]) {
      _c.set(w.x, w.y + dy, w.z + dz).applyMatrix4(cam.matrixWorldInverse);
      if (_c.z > -0.06) { if (dist > 0.8) return { k: 1, inView: false, rect }; rect[0] = rect[1] = -1; rect[2] = rect[3] = 1; continue; } // your nose against it
      _c.applyMatrix4(cam.projectionMatrix);
      rect[0] = Math.min(rect[0], _c.x - 0.03); rect[1] = Math.min(rect[1], _c.y - 0.03); rect[2] = Math.max(rect[2], _c.x + 0.03); rect[3] = Math.max(rect[3], _c.y + 0.03);
    }
    const inView = rect[0] < 1 && rect[2] > -1 && rect[1] < 1 && rect[3] > -1;
    const k = Math.min(1, Math.max(0, (PEEK1 - dist) / (PEEK1 - PEEK0)));
    return { k, inView, rect };
  }
  // through a stair door standing open on another landing than yours: where the doorway is on the screen, and whether any of it is to
  // be seen past the concrete between. (Only the floor of the landing you were nearest to used to be drawn, so an open doorway half a
  // flight up or down was a black hole, but for the patch of it behind the leaf's window: "a pitch black door to another floor")
  through(d) {
    const T = d.stair.place, e = G.player.eyePos(_e), y0 = d.level * 4, x = T.X(STAIR.x0), z0 = T.Z(SD.a0), z1 = T.Z(SD.a1);
    const cam = G.cam, rect = [1, 1, -1, -1]; cam.updateMatrixWorld(); let front = 0, cut = false;
    for (const y of [y0, y0 + HEAD]) for (const z of [z0, z1]) {
      _c.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (_c.z > -0.06) { cut = true; continue; }
      front++; _c.applyMatrix4(cam.projectionMatrix);
      rect[0] = Math.min(rect[0], _c.x - 0.02); rect[1] = Math.min(rect[1], _c.y - 0.02); rect[2] = Math.max(rect[2], _c.x + 0.02); rect[3] = Math.max(rect[3], _c.y + 0.02);
    }
    let seen = false;
    if (front) {
      if (cut) { rect[0] = rect[1] = -1; rect[2] = rect[3] = 1; }
      if (rect[0] < 1 && rect[2] > -1 && rect[1] < 1 && rect[3] > -1) for (let j = 0; j < 6 && !seen; j++) for (let i = 0; i < 4 && !seen; i++) {
        const px = x - T.out * 0.03, py = y0 + 0.06 + (HEAD - 0.1) * j / 5, pz = z0 + (z1 - z0) * (0.04 + 0.92 * i / 3), n = Math.ceil(Math.hypot(px - e.x, py - e.y, pz - e.z) / 0.12); seen = true;
        for (let q = 1; q < n; q++) { const t = q / n; if (stairSolid(e.x + (px - e.x) * t, e.y + (py - e.y) * t, e.z + (pz - e.z) * t)) { seen = false; break; } }
      }
    }
    d.seenT = seen ? 0.25 : Math.max(0, (d.seenT || 0) - 1 / 60); // (and a moment longer, so the last sliver of it doesn't flicker)
    return d.seenT > 0 && front ? rect : null;
  }
  // the bay's shutter is up (or a hand's width off the floor) and you're somewhere you could see through under it
  throughWay(p) { const w = this.ext && this.ext.way; return !!w && w.k > 0.01 && p.x > 35 && p.x < 58 && p.z > 6 && p.z < 37 && (p.x > w.x || p.y < -2); }
  updateVisibility() {
    const p = G.player, zone = p.zone;
    const vis = this.visLevels; vis.clear();
    this.peekLevels.clear(); this.farLevels.clear(); for (const s of this.stairs) { s.vis = false; s.peek = 0; }
    let carVis = false, extVis = false, shellVis = false;
    const k = zone ? zone.kind : 'outside';
    const pl = Math.round(p.pos.y / 4);
    if (k === 'floor') {
      vis.add(zone.level);
      for (const s of this.stairs) {
        const d = s.door(zone.level); if (!d) continue;
        if (d.openAmt > 0.003 || s.place.toDoor(p.pos.x, p.pos.z) < 2.5) s.vis = true;
        const q = s.vis ? null : this.peek(d, zone);
        d.setPeek(s.vis ? 1 : q ? q.k : 0);
        if (q) { s.peek = q.k; s.group.userData.rect = q.rect; if (q.inView) s.vis = true; }
      }
      if (zone.level >= 0 || this.throughWay(p.pos)) extVis = true;
      if (zone.level === ROOF) { shellVis = true; }
    } else if (k === 'stair') {
      const S = zone.stair.well; S.vis = true;
      if (this.floors.has(pl) && Math.abs(p.pos.y - pl * 4) < 2.2) {
        const d = S.door(pl);
        if (d && d.openAmt > 0.003) { vis.add(pl); if (pl >= 0) extVis = true; if (pl === ROOF) shellVis = true; }
      }
      // through the doors standing open on the other landings
      const far = this.farLevels;
      for (const [L, d] of S.doors) {
        if (vis.has(L) || d.openAmt <= 0.003 || !this.floors.has(L)) { d.seenT = 0; continue; }
        const rect = this.through(d); if (!rect) { d.setPeek(0); continue; }
        vis.add(L); far.add(L); this.floors.get(L).group.userData.rect = rect; d.setPeek(1); if (L >= 0) extVis = true; if (L === ROOF) shellVis = true;
      }
      // through the windows of the doors on the landings just above and below
      for (const L of new Set([Math.floor((p.pos.y + 1) / 4), Math.ceil((p.pos.y + 1) / 4)])) {
        const d = S.door(L); if (!d || !d.dark || far.has(L) || (d.openAmt > 0.003 && !vis.has(L))) continue;
        const open = vis.has(L), q = open || !this.floors.has(L) ? null : this.peek(d, zone);
        d.setPeek(open ? 1 : q ? q.k : 0);
        if (q) { this.peekLevels.add(L); this.floors.get(L).group.userData.rect = q.rect; if (q.inView) { vis.add(L); if (L === ROOF) extVis = shellVis = true; } } // not the grounds outside: that's the far side of the floor's own windows
      }
    } else if (k === 'elev') {
      carVis = true;
      const L = Math.round(this.elev.y / 4);
      if (!this.elev.moving && this.elev.doorT > 0.003 && this.floors.has(L)) { vis.add(L); if (L >= 0) extVis = true; }
    } else if (k === 'outside') {
      extVis = true; shellVis = true; vis.add(0); vis.add(ROOF); if (this.throughWay(p.pos)) vis.add(this.ext.way.level);
    } else if (k === 'plenum') {
      vis.add(zone.level);
    } else if (k === 'gondola') {
      extVis = true; shellVis = true; vis.add(0); vis.add(ROOF);
      for (const L of this.floors.keys()) if (L > 0 && L < ROOF && Math.abs(L * 4 - p.pos.y) < 6) vis.add(L);
    }
    if (this.elev && !carVis) {
      for (const L of vis) if (Math.abs(this.elev.y - L * 4) < 3.9) carVis = true;
    }
    // what's only seen through a small window is drawn last, and only inside the window's own patch of the screen
    for (const [L, f] of this.floors) { f.group.visible = vis.has(L); this.drawLast(f.group, this.peekLevels.has(L) || this.farLevels.has(L)); }
    for (const s of this.stairs) {
      this.drawLast(s.group, s.peek > 0);
      s.group.visible = s.vis;
      for (const [L, d] of s.doors) d.root.visible = s.vis || vis.has(L);
    }
    if (this.elev) {
      this.elev.car.visible = carVis;
      for (const [L, ld] of this.elev.landing) ld.grp.visible = vis.has(L);
    }
    if (this.ext) {
      this.ext.setVisible(extVis, shellVis);
      // a floor's gondola opening shows that floor's rooms when they're drawn, and a pane when they aren't
      const lit = !!this.ext.room && lampLit(); if (this.ext.room) this.ext.room.visible = lit && !vis.has(EXEC); // (the one lit window: the room itself)
      if (this.ext.plugs) for (const [m, L] of this.ext.plugs) m.visible = L === 'room' ? !lit || vis.has(EXEC) : !vis.has(L) && !(lit && L === EXEC);
    }
    this.stairVis = this.stairs.some((s) => s.vis); this.carVis = carVis; this.extVis = extVis; this.shellVis = shellVis;
  }
  drawLast(root, on) {
    if (!!root.userData.last === on) return;
    root.userData.last = on; root.traverse((o) => {
      if (o.isGroup) o.renderOrder = on ? 1 : 0;
      if (!o.isMesh) return;
      if (on) {
        o.onBeforeRender = (r) => {
          const c = root.userData.rect, t = r.getRenderTarget(); if (!t) return;
          const x0 = Math.max(0, Math.floor((c[0] + 1) / 2 * t.width)), y0 = Math.max(0, Math.floor((c[1] + 1) / 2 * t.height));
          r.state.scissor(_s.set(x0, y0, Math.max(0, Math.min(t.width, Math.ceil((c[2] + 1) / 2 * t.width)) - x0), Math.max(0, Math.min(t.height, Math.ceil((c[3] + 1) / 2 * t.height)) - y0)));
          r.state.setScissorTest(true);
        };
        o.onAfterRender = (r) => { r.state.setScissorTest(false); };
      } else { delete o.onBeforeRender; delete o.onAfterRender; }
    });
  }
  fixtureVisible(fx) {
    const z = G.player && G.player.zone;
    if (z && z.kind === 'plenum') return !!fx.plenum;
    if (fx.plenum) return false;
    if (fx.stair) return fx.stair.peek ? fx.stair.peek * 0.35 : fx.stair.vis;
    if (fx.elev) return this.carVis;
    if (fx.ext) return this.extVis;
    return this.peekLevels.has(fx.level) ? 0.35 : this.visLevels.has(fx.level);
  }
  levelVisible(L) { return this.visLevels.has(L); }
  // ---------- queries ----------
  glassBlocks(a, b) {
    const zone = G.player && G.player.zone;
    if (!zone || zone.kind !== 'floor') return false;
    const f = zone.floor;
    return f.grid.glassSeg(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z);
  }
  wallBlocks(a, b) {
    const zone = G.player && G.player.zone; if (!zone || zone.kind !== 'floor') return false;
    const f = zone.floor; return f.grid.wallSeg(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z);
  }
  raycast(o, d, maxT = 30, skip = null) {
    const zone = G.player && G.player.zone;
    const k = zone ? zone.kind : 'outside';
    if (k === 'floor' || k === 'plenum') {
      const f = zone.floor;
      if (k === 'plenum' && zone.raycast) return zone.raycast(o, d, maxT);
      const h = f.grid.raycast(o.x, o.y - f.y, o.z, d.x, d.y, d.z, maxT, skip, true); // (true: yours, through a low opening too)
      if (!h) return null;
      // in at the lift, standing open: on to the inside of the car
      if (d.z > 0 && this.elev && this.elev.level === zone.level) {
        const c = this.intoCar(o, d, maxT); if (c && c.t > h.t) return c;
      }
      return { t: h.t, n: _n.set(h.nx, h.ny, h.nz) };
    }
    if (k === 'stair') {
      const T = zone.stair, st = T.well, g = st.ground(o.x, o.z, o.y - 1.5);
      const h = insideBoxRay(o, d, maxT, T.x0, g, T.z0, T.x1, g + 3.6, T.z1);
      let tt = h ? h.t : maxT, n = h ? [h.n.x, h.n.y, h.n.z] : [0, 0, 0];
      // through an open stair door: the ray carries on into that floor
      if (h && h.n.x === -T.out) {
        const hy = o.y + d.y * h.t, hz = o.z + d.z * h.t, L = Math.round(hy / 4);
        const sd = st.door(L), f = this.floors.get(L);
        if (sd && f && sd.openAmt > 0.05 && hz > sd.a0 + 0.04 && hz < sd.a1 - 0.04 && hy > L * 4 && hy < L * 4 + 2.15) {
          const px = o.x + d.x * h.t;
          const h2 = f.grid.raycast(px + T.out * 0.005, hy - f.y, hz, d.x, d.y, d.z, maxT - h.t, skip, true);
          if (h2) { tt = h.t + h2.t; n = [h2.nx, h2.ny, h2.nz]; } else { tt = maxT; n = [0, 0, 0]; }
        }
      }
      // the stair doors themselves (an open leaf stands in the stairwell)
      for (const L of [Math.floor(o.y / 4), Math.ceil(o.y / 4)]) {
        const sd = st.door(L);
        if (!sd || sd === skip) continue;
        const hd = sd.raycast(o.x, o.y - L * 4, o.z, d.x, d.y, d.z, tt);
        if (hd && hd.t < tt) { tt = hd.t; n = [hd.nx, hd.ny, hd.nz]; }
      }
      if (tt >= maxT) return null;
      return { t: tt, n: _n.set(n[0], n[1], n[2]) };
    }
    if (k === 'elev') {
      const e = this.elev, y = e.y, h = insideBoxRay(o, d, maxT, ELEV.x0, y, ELEV.z0, ELEV.x1, y + 2.4, ELEV.z1);
      if (!h || h.n.z !== 1) return h;
      // at its front: out between the doors onto the floor, as far apart as they are, or up against one
      const q = Math.abs(o.x + d.x * h.t - ELEV.doorX), hy = o.y + d.y * h.t - y; if (q > ELEV.half || hy > ELEV.H) return h;
      const f = this.floors.get(e.level), t = h.t + 0.11 / Math.max(0.05, -d.z), x = Math.abs(o.x + d.x * t - ELEV.doorX); if (e.moving || !f || x >= e.gap()) return t < maxT ? { t, n: _n.set(0, 0, 1) } : null;
      const t0 = h.t + 0.262 / Math.max(0.05, -d.z), h2 = f.grid.raycast(o.x + d.x * t0, o.y + d.y * t0 - f.y, o.z + d.z * t0, d.x, d.y, d.z, maxT - t0, skip, true);
      return h2 ? { t: t0 + h2.t, n: _n.set(h2.nx, h2.ny, h2.nz) } : null;
    }
    if (zone && zone.raycast) return zone.raycast(o, d, maxT);
    return null;
  }
  // a ray from the hall between the lift's doors: where it meets the inside of the car
  intoCar(o, d, maxT) {
    const e = this.elev, at = (z) => { const t = (z - o.z) / d.z; return Math.abs(o.x + d.x * t - ELEV.doorX) < e.gap() && o.y + d.y * t - e.y < ELEV.H && o.y + d.y * t > e.y; };
    if (e.gap() < 0.02 || !at(13.5) || !at(ELEV.z0)) return null;
    const t0 = (ELEV.z0 + 0.001 - o.z) / d.z; if (t0 <= 0 || t0 >= maxT) return null;
    _c.set(o.x + d.x * t0, o.y + d.y * t0, o.z + d.z * t0); const h = insideBoxRay(_c, d, maxT - t0, ELEV.x0, e.y, ELEV.z0, ELEV.x1, e.y + 2.4, ELEV.z1);
    return h ? { t: t0 + h.t, n: h.n } : null;
  }
  update(dt) {
    for (const f of this.floors.values()) f.update(dt);
    for (const s of this.stairs) { for (const d of s.doors.values()) d.update(dt); if (s.exitShutter) s.exitShutter.visible = !!G.flag('sealed'); }
    if (this.ext) this.ext.update(dt);
  }
}
