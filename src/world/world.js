// World: owns floors, stairwell, elevator, exterior. Picks the zone the player is in,
// decides what gets drawn, and answers raycasts / sight checks in world coordinates.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { STAIR, ELEV } from './mapdraw.js';
import { clamp } from '../util.js';

export const FOOT = { x0: 0.4, z0: 0.4, x1: 47.6, z1: 35.6 };
export const inFoot = (x, z) => x > FOOT.x0 && x < FOOT.x1 && z > FOOT.z0 && z < FOOT.z1;
export const inStair = (x, z) => x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z < STAIR.z1;
export const inCar = (x, z) => x > ELEV.x0 && x < ELEV.x1 && z > ELEV.z0 && z < ELEV.z1;

const _n = new THREE.Vector3();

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
    this.stair = null; this.elev = null; this.ext = null; this.shell = null;
    this.special = null; // forced zone (plenum crawl, gondola)
    this.visLevels = new Set();
    this.stairVis = false; this.carVis = false; this.extVis = true;
  }
  addFloor(f) {
    this.floors.set(f.level, f);
    this.scene.add(f.group);
    this.zones.set(f.level, this.floorZone(f));
  }
  floorZone(f) {
    const def = f.def;
    return {
      kind: 'floor', level: f.level, floor: f,
      collide: (x, z, r) => f.grid.collide(x, z, r),
      // the last collide ended still overlapping something (a gap too narrow to stand in)
      stuck: () => f.grid.lastResidual > 0.02,
      ground: (x, z) => f.y + (def.groundAt ? def.groundAt(x, z) : 0),
      surface: (x, z) => (def.surface && def.surface(x, z)) || f.surfaceAt(x, z),
      reverb: def.reverb || 'office', wet: def.wet ?? 0.3,
      noiseMul: def.noiseMul,
    };
  }
  setStair(stair) {
    this.stair = stair;
    const w = this;
    this.stairZone = {
      kind: 'stair',
      get level() { return Math.round(G.player.pos.y / 4); },
      collide: (x, z, r, y) => stair.collide(x, z, r, y),
      ground: (x, z, y) => stair.ground(x, z, y),
      crouchAt: (p) => stair.crouchAt(p),
      surface: () => 'conc', reverb: 'stair', wet: 0.55,
    };
    // stair doors also live in each built floor's collision / sight
    for (const [L, f] of this.floors) {
      const d = stair.door(L);
      if (!d || f.def.core === false && !f.def.stairDoor) continue;
      f.grid.dyn.push(d);
      // how far it can swing out onto this floor before it meets a wall or furniture there
      d.limitSwingSide(f.grid, -1);
      if (!f._doorMap) f._doorMap = new Map();
      f._doorMap.set('18,20', d);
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
    if (inStair(x, z) && y > -8.6 && y < 80.6) return this.stairZone;
    if (this.elev && inCar(x, z) && Math.abs(y - this.elev.y) < 1.2) return this.elevZone;
    if (!inFoot(x, z)) return this.ext ? this.ext.zone : cur;
    const L = Math.round(y / 4);
    return this.zones.get(L) || cur;
  }
  floorAt(L) { return this.floors.get(L); }
  // ---------- visibility ----------
  updateVisibility() {
    const p = G.player, zone = p.zone;
    const vis = this.visLevels; vis.clear();
    let stairVis = false, carVis = false, extVis = false, shellVis = false;
    const k = zone ? zone.kind : 'outside';
    const pl = Math.round(p.pos.y / 4);
    if (k === 'floor') {
      vis.add(zone.level);
      const d = this.stair && this.stair.door(zone.level);
      if (d && (d.openAmt > 0.003 || Math.hypot(p.pos.x - 18.5, p.pos.z - 20.5) < 2.5)) stairVis = true;
      if (zone.level >= 0) extVis = true;
      if (zone.level === 20) { shellVis = true; }
    } else if (k === 'stair') {
      stairVis = true;
      if (this.floors.has(pl) && Math.abs(p.pos.y - pl * 4) < 2.2) {
        const d = this.stair.door(pl);
        if (d && d.openAmt > 0.003) { vis.add(pl); if (pl >= 0) extVis = true; if (pl === 20) shellVis = true; }
      }
    } else if (k === 'elev') {
      carVis = true;
      const L = Math.round(this.elev.y / 4);
      if (!this.elev.moving && this.elev.doorT > 0.003 && this.floors.has(L)) { vis.add(L); if (L >= 0) extVis = true; }
    } else if (k === 'outside') {
      extVis = true; shellVis = true; vis.add(0); vis.add(20);
    } else if (k === 'plenum') {
      vis.add(zone.level);
    } else if (k === 'gondola') {
      extVis = true; shellVis = true; vis.add(0); vis.add(20);
      for (const L of this.floors.keys()) if (L > 0 && L < 20 && Math.abs(L * 4 - p.pos.y) < 9) vis.add(L);
    }
    if (this.elev && !carVis) {
      for (const L of vis) if (Math.abs(this.elev.y - L * 4) < 3.9) carVis = true;
    }
    for (const [L, f] of this.floors) f.group.visible = vis.has(L);
    if (this.stair) {
      this.stair.group.visible = stairVis;
      for (const [L, d] of this.stair.doors) d.root.visible = stairVis || vis.has(L);
    }
    if (this.elev) {
      this.elev.car.visible = carVis;
      for (const [L, ld] of this.elev.landing) ld.grp.visible = vis.has(L);
    }
    if (this.ext) {
      this.ext.setVisible(extVis, shellVis);
      // a floor's gondola opening shows that floor's rooms when they're drawn, and a pane when they aren't
      if (this.ext.plugs) for (const [m, L] of this.ext.plugs) m.visible = !vis.has(L);
    }
    this.stairVis = stairVis; this.carVis = carVis; this.extVis = extVis; this.shellVis = shellVis;
  }
  fixtureVisible(fx) {
    const z = G.player && G.player.zone;
    if (z && z.kind === 'plenum') return !!fx.plenum;
    if (fx.plenum) return false;
    if (fx.stair) return this.stairVis;
    if (fx.elev) return this.carVis;
    if (fx.ext) return this.extVis;
    return this.visLevels.has(fx.level);
  }
  levelVisible(L) { return this.visLevels.has(L); }
  // ---------- queries ----------
  glassBlocks(a, b) {
    const zone = G.player && G.player.zone;
    if (!zone || zone.kind !== 'floor') return false;
    const f = zone.floor;
    return f.grid.glassSeg(a.x, a.y - f.y, a.z, b.x, b.y - f.y, b.z);
  }
  raycast(o, d, maxT = 30, skip = null) {
    const zone = G.player && G.player.zone;
    const k = zone ? zone.kind : 'outside';
    if (k === 'floor' || k === 'plenum') {
      const f = zone.floor;
      if (k === 'plenum' && zone.raycast) return zone.raycast(o, d, maxT);
      const h = f.grid.raycast(o.x, o.y - f.y, o.z, d.x, d.y, d.z, maxT, skip);
      if (!h) return null;
      return { t: h.t, n: _n.set(h.nx, h.ny, h.nz) };
    }
    if (k === 'stair') {
      const g = this.stair.ground(o.x, o.z, o.y - 1.5);
      const h = insideBoxRay(o, d, maxT, STAIR.x0, g, STAIR.z0, STAIR.x1, g + 3.6, STAIR.z1);
      let tt = h ? h.t : maxT, n = h ? [h.n.x, h.n.y, h.n.z] : [0, 0, 0];
      // through an open stair door: the ray carries on into that floor
      if (h && h.n.x === 1) {
        const hy = o.y + d.y * h.t, hz = o.z + d.z * h.t, L = Math.round(hy / 4);
        const sd = this.stair.door(L), f = this.floors.get(L);
        if (sd && f && sd.openAmt > 0.05 && hz > sd.a0 + 0.04 && hz < sd.a1 - 0.04 && hy > L * 4 && hy < L * 4 + 2.15) {
          const px = o.x + d.x * h.t;
          const h2 = f.grid.raycast(px - 0.005, hy - f.y, hz, d.x, d.y, d.z, maxT - h.t, skip);
          if (h2) { tt = h.t + h2.t; n = [h2.nx, h2.ny, h2.nz]; } else { tt = maxT; n = [0, 0, 0]; }
        }
      }
      // the stair doors themselves (an open leaf stands in the stairwell)
      for (const L of [Math.floor(o.y / 4), Math.ceil(o.y / 4)]) {
        const sd = this.stair.door(L);
        if (!sd || sd === skip) continue;
        const hd = sd.raycast(o.x, o.y - L * 4, o.z, d.x, d.y, d.z, tt);
        if (hd && hd.t < tt) { tt = hd.t; n = [hd.nx, hd.ny, hd.nz]; }
      }
      if (tt >= maxT) return null;
      return { t: tt, n: _n.set(n[0], n[1], n[2]) };
    }
    if (k === 'elev') {
      const y = this.elev.y;
      return insideBoxRay(o, d, maxT, ELEV.x0, y, ELEV.z0, ELEV.x1, y + 2.4, ELEV.z1);
    }
    if (zone && zone.raycast) return zone.raycast(o, d, maxT);
    return null;
  }
  update(dt) {
    for (const f of this.floors.values()) f.update(dt);
    if (this.stair) for (const d of this.stair.doors.values()) d.update(dt);
    if (this.elev) this.elev.update(dt);
    if (this.ext) this.ext.update(dt);
  }
}
