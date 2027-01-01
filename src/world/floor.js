import * as THREE from 'three';
import { FloorGrid, buildGridMeshes, buildPlanes, K, SUB, SS } from './grid.js';
import { Builder } from './builder.js';
import { M } from '../render/materials.js';
import { Door, doorInteract, HEAD } from '../game/doors.js';
import { G, levelY } from '../game/state.js';
import * as P from './props.js';
import { STAIR, STAIRS, FOOT, nearestStair } from './mapdraw.js';
import { clamp, damp } from '../util.js';
import { sign } from '../game/things.js';
import { cutOpening } from './elevator.js';

// hanging plastic sheet geometry with soft vertical folds
function sheetGeo(w, h, seed) {
  const geo = new THREE.PlaneGeometry(w, h, 10, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const fold = Math.sin(x * 9 + seed) * 0.025 + Math.sin(x * 23 + seed * 3) * 0.008;
    p.setZ(i, fold * (0.4 + 0.6 * (0.5 - y / h)));
  }
  geo.computeVertexNormals();
  return geo;
}

// plastic flap doorway: two sheets hinged at the top that swing away from whoever pushes through
class Flap {
  constructor(floor, sc) {
    this.floor = floor; this.sc = sc;
    const H = floor.grid.ceil;
    this.axis = sc.axis;
    this.c = sc.axis === 'x' ? sc.cz + 0.5 : sc.cx + 0.5;
    this.a0 = sc.axis === 'x' ? sc.cx : sc.cz;
    this.H = H;
    this.parts = [];
    for (let k = 0; k < 2; k++) {
      const piv = new THREE.Group();
      const m = new THREE.Mesh(sheetGeo(0.5, H - 0.02, k * 2 + sc.cx), M('plastic'));
      m.position.set(0, -(H - 0.02) / 2, 0);
      piv.add(m);
      const along = this.a0 + 0.25 + k * 0.5;
      if (sc.axis === 'x') { piv.position.set(along, H, this.c); }
      else { piv.position.set(this.c, H, along); piv.rotation.y = Math.PI / 2; }
      floor.group.add(piv);
      this.parts.push({ piv, ang: 0, along });
    }
    this.wasOpen = false;
  }
  update(dt) {
    const agents = [];
    const p = G.player;
    if (p && p.zone && p.zone.floor === this.floor) agents.push(p.pos);
    const mo = G.monster;
    if (mo && mo.active && mo.level === this.floor.level) agents.push(mo.pos);
    let any = false;
    for (const part of this.parts) {
      let target = 0;
      for (const a of agents) {
        const across = this.axis === 'x' ? a.z - this.c : a.x - this.c;
        const along = this.axis === 'x' ? a.x : a.z;
        const da = Math.abs(along - part.along);
        if (Math.abs(across) < 0.75 && da < 0.7) {
          const push = (1 - Math.abs(across) / 0.75) * (1 - Math.max(0, da - 0.2) / 0.5);
          target = -Math.sign(across || 1) * Math.min(1.25, push * 1.6);
          any = true;
        }
      }
      if (this.gust > 0) target = target || this.gustDir * Math.min(1.1, this.gust * 1.4) * (0.85 + 0.15 * Math.sin(G.t * 9 + part.along));
      part.ang = damp(part.ang, target, target ? 9 : 2.5, dt);
      if (this.axis === 'x') part.piv.rotation.x = -part.ang; else part.piv.rotation.z = part.ang;
    }
    if (this.gust > 0) {
      if (!this.gusting && G.audio) G.audio.play('plastic', { pos: { x: this.axis === 'x' ? this.a0 + 0.5 : this.c, y: this.floor.y + 1.2, z: this.axis === 'x' ? this.c : this.a0 + 0.5 }, vol: 0.5 });
      this.gusting = true;
      this.gust = Math.max(0, this.gust - dt * 0.6);
    } else this.gusting = false;
    if (any && !this.wasOpen && G.audio) G.audio.play('plastic', { pos: { x: this.axis === 'x' ? this.a0 + 0.5 : this.c, y: this.floor.y + 1.2, z: this.axis === 'x' ? this.c : this.a0 + 0.5 }, vol: 0.6 });
    this.wasOpen = any;
  }
}

export class Floor {
  constructor(def, map) {
    this.def = def;
    this.level = def.level;
    this.y = def.y ?? levelY(def.level);
    this.name = def.name;
    const rows = map.rows();
    this.grid = new FloorGrid(rows, { H: def.H || 2.8, y: this.y, level: this.level, partH: def.partH || 1.35, x0: map.x0, z0: map.z0 });
    // the ground this floor covers, inside its outer walls: rectangles [x0, z0, x1, z1]. The tower's own outline,
    // unless the level says it runs on past it
    this.foot = def.foot || [[FOOT.x0, FOOT.z0, FOOT.x1, FOOT.z1]];
    this.grid.floor = this;
    this.group = new THREE.Group();
    this.group.position.y = this.y;
    this.group.name = 'floor' + this.level;
    this.doors = [];
    this.fixtures = [];
    this.items = [];
    this.updaters = [];
    this.peekExtra = [];
    this.pal = { wall: def.walls || ['wall_office'], floor: def.floors || ['fl_carpet'], ceil: def.ceils || ['ce_tile'] };
    const g = this.grid;
    // default materials
    g.cellMat.fill(0); g.floorMat.fill(0); g.ceilMat.fill(0);
    for (const r of def.regions || []) g.region(r[0], r[1], r[2], r[3], r[4]);
    this.B = new Builder();
    this.B.level = this.level; // which floor its pieces are on (the wall-prop registry reads it)
    // distance from a point (floor-local) back along (dx, dz) to a wall of this floor, for seating signs
    this.B.mount = (x, y, z, dx, dz, maxT) => { const h = this.grid.raycast(x, y, z, dx, 0, dz, maxT); return h && h.ny === 0 ? h.t : null; };
  }
  wx(x) { return x; }
  inside(x, z) { for (const r of this.foot) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return true; return false; }
  surfaceAt(x, z) {
    const g = this.grid, cx = Math.floor(x), cz = Math.floor(z);
    if (!g.inC(cx, cz)) return 'conc';
    return (this.def.surf || [])[g.floorMat[g.ci(cx, cz)]] || 'carpet';
  }
  // add a lit fixture to the light pool
  fixture(o) {
    const fx = { level: this.level, ...o, pos: new THREE.Vector3(o.x, this.y + o.y, o.z) };
    this.fixtures.push(fx);
    return fx;
  }
  interact(it) { it.level = it.level ?? this.level; this.items.push(it); return it; }
  // (a generator: each yield is a place where the loading screen may stop for a breath, see game/inpieces.js)
  *build() {
    const def = this.def, g = this.grid, B = this.B;
    if (def.excl) g.excl = def.excl;
    else if (def.core !== false) g.excl = [[STAIR.x0, STAIR.z0, STAIR.x1, STAIR.z1], [22.6, 13.6, 26.4, 17.4]];
    const sb = STAIRS[1], hasB = g.ch(...sb.doorCell) === 'S';
    if (hasB) g.excl = [...(g.excl || []), [sb.x0, sb.z0, sb.x1, sb.z1]];
    this.prepareDoorways(); cutOpening(g);
    if (def.build) def.build(this, B, g);
    yield;
    // doors
    for (const dc of g.doorCells) {
      const ch = dc.ch;
      if (ch === 'S' || ch === 'E') continue; // created by stairwell / elevator
      if (ch === 'e') { this.deadElevator(dc); continue; }
      const o = (def.doors && def.doors[ch]) || {};
      if (o.skip) continue;
      const d = new Door({ cx: dc.cx, cz: dc.cz, axis: dc.axis, a0: dc.a0, a1: dc.a1, y: this.y, level: this.level, kind: o.kind || def.doorKind || 'wood', hinge: dc.hinge, lock: o.lock || null, blank: o.blank || 0, swingSide: o.swingSide || 0, monsterOk: o.monsterOk !== false, name: o.name || '', reader: o.reader || null, lite: !!o.lite });
      this.addDoor(d, o);
    }
    // a widened opening that furniture now crowds goes back to the plain cell width
    for (const d of this.doors) {
      const dc = g.doorCells.find((c) => c.cx === Math.floor(d.axis === 'x' ? d.mid.x : d.c) && c.cz === Math.floor(d.axis === 'x' ? d.c : d.mid.z));
      if (dc && dc.widened && !this.stripClear(dc)) this.unwiden(dc, d);
    }
    // each leaf swings only as far as the room lets it
    for (const d of this.doors) d.limitSwing(g);
    yield;
    // walls
    const pal = this.pal;
    const matFor = (kind, cm, outside, horiz) => {
      if (kind === K.PART) return horiz ? 'part_cap' : 'part';
      if (kind === K.GLASS) return 'frame';
      if (kind === K.DOOR) return horiz ? 'frame' : outside ? (def.facade || 'facade') : pal.wall[cm] || pal.wall[0];
      if (kind === K.WINDOW && horiz) return 'laminate';
      if (outside) return def.facade || 'facade';
      return pal.wall[cm] || pal.wall[0];
    };
    // painted wood in the offices, dark stone under the lobby's stone, a rubber strip in the service rooms; bare concrete and tile have none
    const baseFor = (cm) => { const k = pal.wall[cm] || pal.wall[0]; return def.base && def.base[k] !== undefined ? def.base[k] : /conc|rest|tile|reno$/.test(k) ? null : /lobby|stone/.test(k) ? 'base_stone' : /core|wall_base/.test(k) ? 'base_rubber' : 'base_wood'; };
    const geos = buildGridMeshes(g, matFor, baseFor);
    for (const [m, geo] of Object.entries(geos)) {
      const mesh = new THREE.Mesh(geo, M(m));
      mesh.receiveShadow = true; mesh.castShadow = !M(m).transparent;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    yield;
    // floors & ceilings
    const skipF = (x, z) => { const c = g.ch(x, z); return c === 's' || c === 'v' || c === ' ' || c === 'X'; };
    const skipFl = def.skipFloor ? (x, z) => skipF(x, z) || def.skipFloor(x, z) : skipF;
    const skipCe = def.skipCeil ? (x, z) => skipF(x, z) || def.skipCeil(x, z) : skipF;
    const fl = buildPlanes(g, g.floorMat, 0, true, skipFl);
    for (const [m, geo] of Object.entries(fl)) {
      const key = pal.floor[m] || pal.floor[0];
      const mesh = new THREE.Mesh(geo, M(key)); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.group.add(mesh);
    }
    if (!def.noCeiling) {
      const ce = buildPlanes(g, g.ceilMat, g.ceil, false, skipCe);
      for (const [m, geo] of Object.entries(ce)) {
        const key = pal.ceil[m] || pal.ceil[0];
        if (key === 'none') continue;
        const mesh = new THREE.Mesh(geo, M(key)); mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; this.group.add(mesh);
      }
    }
    yield;
    this.windows();
    this.sheets();
    yield;
    B.finish(this.group);
    yield;
    g.buildNav(0.3);
    yield;
    if (Floor.furnished) Floor.furnished(this);
    if (def.afterBuild) def.afterBuild(this);
    // the thing in the building has no keys either: a room's locked door is a wall to it (stair doors are its own business,
    // see monster.js). Unless a lock has it shut in: then it gets out, and the door locks behind it
    g.navBlock = (sx, sz) => {
      const cx = Math.floor(sx / SUB), cz = Math.floor(sz / SUB);
      if (this.holes && this.holes.has(g.ci(cx, cz))) return true;
      const d = this.doorAt(cx, cz);
      return !!d && this.shutTo(d);
    };
    // the same, as a per-cell table the path search rebuilds before each search (a handful of doors)
    g.navPrep = () => {
      const a = g.navCell || (g.navCell = new Uint8Array(g.W * g.Hc));
      a.fill(0);
      if (this.holes) for (const i of this.holes) a[i] = 1;
      if (this._doorMap) for (const [k, d] of this._doorMap) if (this.shutTo(d)) { const c = k.indexOf(','); a[g.ci(+k.slice(0, c), +k.slice(c + 1))] = 1; }
    };
    this.peeks = null;
    return this;
  }
  shutTo(d) { return !d.monsterOk || !!d.lock && !d.isOpen && !this.penned; }
  // the floor as its locked doors (and one that's shut to the thing for its own reasons) divide it: a number for each part,
  // and which part is the main one (the biggest). split: there's more than one, if only a pocket behind a wall
  parts() {
    const g = this.grid; let sig = g.navN + ':'; for (const d of this.doors) sig += d.lock ? 1 : d.monsterOk ? 0 : 2;
    if (this._parts && this._parts.sig === sig) return this._parts;
    const W = g.SW, N = W * g.SH, id = new Int16Array(N), shut = new Set(), q = new Int32Array(N), size = [0]; let n = 0;
    if (this.holes) for (const i of this.holes) shut.add(i);
    if (this._doorMap) for (const [k, d] of this._doorMap) if (d.lock || !d.monsterOk) { const c = k.indexOf(','); shut.add(g.ci(+k.slice(0, c), +k.slice(c + 1))); }
    const X = g.sx0, Z = g.sz0, ok = (i, sx, sz) => g.walk[i] && !id[i] && !(shut.size && shut.has(g.ci(Math.floor(sx / SUB), Math.floor(sz / SUB))));
    for (let i = 0; i < N; i++) {
      if (!ok(i, i % W + X, ((i / W) | 0) + Z)) continue;
      let a = 0, b = 0; id[i] = ++n; q[b++] = i;
      while (a < b) { const c = q[a++], x = c % W, z = (c / W) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + u, nz = z + v; if (nx < 0 || nz < 0 || nx >= W || nz >= g.SH) continue; const j = nz * W + nx; if (ok(j, nx + X, nz + Z)) { id[j] = n; q[b++] = j; } } }
      size[n] = b;
    }
    let main = 0; for (let k = 1; k <= n; k++) if (size[k] > (size[main] || 0)) main = k;
    return (this._parts = { sig, id, main, cut: shut.size > 0, split: n > 1 });
  }
  // which part a place is in (0: nowhere to stand near it)
  partAt(x, z) {
    const g = this.grid, P = this.parts(), sx = Math.floor(x * SUB), sz = Math.floor(z * SUB);
    for (let r = 0; r <= 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !g.in(sx + dx, sz + dz)) continue; const v = P.id[g.si(sx + dx, sz + dz)]; if (v) return v; }
    return 0;
  }
  doorAt(cx, cz) {
    if (!this._doorMap) { this._doorMap = new Map(); }
    return this._doorMap.get(cx + ',' + cz);
  }
  // Doorways that get a real door: the header goes up to door height, and where the wall beside the
  // hinge side is plain solid wall the opening is widened by one 0.2 m subcell into it (1.2 m opening,
  // a 1.1 m leaf). Done before the level's own build, so furniture placed later sees the final walls.
  prepareDoorways() {
    const def = this.def, g = this.grid, H = g.ceil;
    for (const dc of g.doorCells) {
      const ch = dc.ch;
      dc.a0 = dc.axis === 'x' ? dc.cx : dc.cz; dc.a1 = dc.a0 + 1;
      if (ch === 'E' || ch === 'e') continue;
      const o = (def.doors && def.doors[ch]) || {};
      if (o.skip) continue;
      dc.hinge = ch === 'S' ? (nearestStair(dc.cx + 0.5, dc.cz + 0.5).turn ? 0 : 1) : (o.hinge ?? ((dc.cx + dc.cz) % 2));
      // door header at frame height across the cell
      for (let i = 0; i < SUB; i++) {
        const sx = dc.axis === 'x' ? dc.cx * SUB + i : dc.cx * SUB + 2, sz = dc.axis === 'x' ? dc.cz * SUB + 2 : dc.cz * SUB + i;
        g.setSub(sx, sz, K.DOOR, [[HEAD, H]], { mv: 0, occ: true });
      }
      if (o.narrow) continue;
      // the arm subcell of the neighbouring wall cell that touches this doorway, on side s (-1 low, +1 high)
      const armOf = (s) => {
        const nx = dc.axis === 'x' ? dc.cx + s : dc.cx, nz = dc.axis === 'x' ? dc.cz : dc.cz + s;
        if (g.ch(nx, nz) !== '#') return null;
        const k = s < 0 ? SUB - 1 : 0;
        const sx = dc.axis === 'x' ? nx * SUB + k : nx * SUB + 2, sz = dc.axis === 'x' ? nz * SUB + 2 : nz * SUB + k;
        if (g.k[g.si(sx, sz)] !== K.WALL) return null;
        // the next one in must be wall too, so the end of the wall stays a wall and not a stub
        const sx2 = dc.axis === 'x' ? sx + s : sx, sz2 = dc.axis === 'x' ? sz : sz + s;
        if (g.k[g.si(sx2, sz2)] !== K.WALL) return null;
        // nothing already stands right beside the doorway there (both faces of the wall)
        for (const off of [-1, 1]) {
          const px = dc.axis === 'x' ? sx : sx + off, pz = dc.axis === 'x' ? sz + off : sz;
          if (g.k[g.si(px, pz)] !== K.EMPTY) return null;
        }
        return { sx, sz };
      };
      const hs = dc.hinge ? 1 : -1;
      let side = hs, arm = armOf(hs);
      if (!arm) { side = -hs; arm = armOf(-hs); }
      if (!arm) continue;
      g.setSub(arm.sx, arm.sz, K.DOOR, [[HEAD, H]], { mv: 0, occ: true });
      if (side < 0) dc.a0 -= SS; else dc.a1 += SS;
      dc.widened = side;
    }
  }
  // the 0.2 m strip a widening added, and 0.9 m either side of it, is free to walk through
  stripClear(dc) {
    const g = this.grid;
    const lo = dc.widened < 0 ? dc.a0 : dc.a1 - SS, hi = lo + SS;
    const c = dc.axis === 'x' ? dc.cz + 0.5 : dc.cx + 0.5;
    return dc.axis === 'x' ? g.boxFree(lo, c - 0.9, hi, c + 0.9) || this.onlyDoorSub(lo, c - 0.9, hi, c + 0.9) : g.boxFree(c - 0.9, lo, c + 0.9, hi) || this.onlyDoorSub(c - 0.9, lo, c + 0.9, hi);
  }
  onlyDoorSub(x0, z0, x1, z1) {
    const g = this.grid;
    const sx0 = Math.ceil(x0 * SUB - 0.5 + 1e-4), sx1 = Math.floor(x1 * SUB - 0.5 - 1e-4);
    const sz0 = Math.ceil(z0 * SUB - 0.5 + 1e-4), sz1 = Math.floor(z1 * SUB - 0.5 - 1e-4);
    for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
      const i = g.si(sx, sz);
      if (g.mv[i]) return false;
      if (g.k[i] !== K.EMPTY && g.k[i] !== K.DOOR && g.k[i] !== K.STAIR) return false;
    }
    return true;
  }
  unwiden(dc, d) {
    const g = this.grid, H = g.ceil;
    const lo = dc.widened < 0 ? dc.a0 : dc.a1 - SS;
    const sx = dc.axis === 'x' ? Math.round(lo * SUB) : dc.cx * SUB + 2, sz = dc.axis === 'x' ? dc.cz * SUB + 2 : Math.round(lo * SUB);
    g.setSub(sx, sz, K.WALL, [[0, H]]);
    if (dc.widened < 0) dc.a0 += SS; else dc.a1 -= SS;
    dc.widened = 0;
    // rebuild the door at the plain width
    const i = this.doors.indexOf(d);
    const nd = new Door({ cx: dc.cx, cz: dc.cz, axis: dc.axis, a0: dc.a0, a1: dc.a1, y: this.y, level: this.level, kind: d.kind, lite: d.lite, blank: d.blank, hinge: d.hinge, lock: d.lock, swingSide: d.swingSide, monsterOk: d.monsterOk, name: d.name, reader: d.reader });
    this.group.remove(d.root);
    this.grid.dyn = this.grid.dyn.filter((x) => x !== d);
    this.doors.splice(i, 1);
    this.items = this.items.filter((x) => x !== d.interactable);
    const o = (this.def.doors && this.def.doors[dc.ch]) || {};
    this.addDoor(nd, o);
  }
  addDoor(d, o = {}) {
    // the door lives in this floor's group (which sits at the floor's height); its own coordinates are world
    d.root.position.y = -this.y;
    this.group.add(d.root);
    this.doors.push(d);
    this.grid.dyn.push(d);
    if (!this._doorMap) this._doorMap = new Map();
    const cx = Math.floor(d.mid.x), cz = Math.floor(d.mid.z);
    this._doorMap.set(cx + ',' + cz, d);
    if (o.noInteract) return d;
    const it = doorInteract(d, o.hooks || {});
    this.interact(it);
    d.interactable = it;
    return d;
  }
  deadElevator(dc) {
    // two closed steel panels, static
    const B = this.B, g = this.grid;
    const x = dc.cx + 0.5, z = dc.cz + 0.5;
    const toPair = g.ch(dc.cx + 1, dc.cz) === 'e' ? 1 : -1;
    if (this.def.pried && this.def.pried(dc.cx, dc.cz)) {
      // forced apart from inside the shaft: leaves bent outward, a black gap between them
      const off = -toPair * 0.19;
      B.box('steel', x + off, 0, z - 0.03, 1.0, 2.15, 0.06, toPair * 0.06);
      B.box('steel_dark', x + off + toPair * 0.49, 0.1, z - 0.07, 0.03, 1.9, 0.05, toPair * 0.3);
      if (toPair > 0) {
        B.box('black', x + 0.5, 0, z + 0.12, 0.5, 2.15, 0.02);
        for (let k = 0; k < 5; k++) B.box('steel_dark', x + 0.5 + (k % 2 ? 0.17 : -0.17), 0.25 + k * 0.4, z - 0.03, 0.04, 0.012, 0.02, 0, 0, (k % 2 ? 1 : -1) * 0.6);
      }
    } else {
      B.box('steel', x, 0, z, 1.0, 2.15, 0.06);
      B.box('steel_dark', x + toPair * 0.5, 0, z, 0.02, 2.15, 0.07);
    }
    for (let i = 0; i < SUB; i++) {
      const sx = dc.cx * SUB + i, sz = dc.cz * SUB + 2;
      const k = g.si(sx, sz); g.mv[k] = 1; g.ol0[k] = 0; g.oh0[k] = g.ceil;
    }
  }
  windows() {
    const g = this.g || this.grid, B = this.B, H = g.ceil;
    for (let cz = g.Z0; cz < g.Z1; cz++) for (let cx = g.X0; cx < g.X1; cx++) {
      const c = g.ch(cx, cz);
      if (c !== 'W' && c !== 'G') continue;
      const sx = cx * SUB + 2, sz = cz * SUB + 2;
      const axX = g.k[g.si(cx * SUB, sz)] === (c === 'W' ? K.WINDOW : K.GLASS);
      const y0 = c === 'W' ? 0.85 : 0.06, y1 = c === 'W' ? 2.55 : H - 0.06;
      let mat = c === 'W' ? 'glass' : (this.def.frosted && this.def.frosted(cx, cz) ? 'glass_frosted' : 'glass_int');
      if (this.def.glassMat) { const gm = this.def.glassMat(cx, cz, c); if (gm === false) continue; if (gm) mat = gm; }
      const brk = this.def.breakable && this.def.breakable(cx, cz);
      if (brk) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.0, y1 - y0), M(mat));
        pane.position.set(cx + 0.5, (y0 + y1) / 2, cz + 0.5);
        if (!axX) pane.rotation.y = Math.PI / 2;
        this.group.add(pane);
        this.panes = this.panes || new Map();
        this.panes.set(cx + ',' + cz, { mesh: pane, axX, cx, cz, y0, y1 });
        // the post on this pane's low edge. Between two breakable panes it is its own mesh, so it can go
        // once both are put through (it would otherwise stand in the opening, holding nothing)
        const prevBrk = axX ? this.def.breakable(cx - 1, cz) : this.def.breakable(cx, cz - 1);
        const mb = prevBrk ? new Builder() : B;
        if (axX) mb.box('frame', cx + 0.02, y0, cz + 0.5, 0.04, y1 - y0, 0.12); else mb.box('frame', cx + 0.5, y0, cz + 0.02, 0.12, y1 - y0, 0.04);
        if (prevBrk) { const grp = new THREE.Group(); mb.finish(grp, { shadow: false }); this.group.add(grp); this.panes.get(cx + ',' + cz).post = grp; }
        continue;
      }
      if (axX) {
        B.plane(mat, cx + 0.5, (y0 + y1) / 2, cz + 0.5, 1.0, y1 - y0, 0);
        B.box('frame', cx + 0.02, y0, cz + 0.5, 0.04, y1 - y0, 0.12);
        if (c === 'W') { B.box('frame', cx + 0.5, y0, cz + 0.5, 1.0, 0.05, 0.14); B.box('frame', cx + 0.5, y1 - 0.05, cz + 0.5, 1.0, 0.05, 0.14); }
      } else {
        B.plane(mat, cx + 0.5, (y0 + y1) / 2, cz + 0.5, 1.0, y1 - y0, Math.PI / 2);
        B.box('frame', cx + 0.5, y0, cz + 0.02, 0.12, y1 - y0, 0.04);
        if (c === 'W') { B.box('frame', cx + 0.5, y0, cz + 0.5, 0.14, 0.05, 1.0); B.box('frame', cx + 0.5, y1 - 0.05, cz + 0.5, 0.14, 0.05, 1.0); }
      }
    }
  }
  sheets() {
    const g = this.grid, B = this.B, H = g.ceil;
    this.flaps = [];
    let seed = 1;
    for (const sc of g.sheetCells || []) {
      const { cx, cz, ch, axis } = sc;
      const ax = axis === 'x';
      if (ch === 'k') {
        seed++;
        const geo = sheetGeo(1.0, H - 0.04, seed);
        if (ax) B.geo('plastic', geo, cx + 0.5, (H - 0.04) / 2 + 0.03, cz + 0.5, 0); else B.geo('plastic', geo, cx + 0.5, (H - 0.04) / 2 + 0.03, cz + 0.5, Math.PI / 2);
        // tape line at the ceiling
        if (ax) B.box('steel_dark', cx + 0.5, H - 0.05, cz + 0.5, 1.0, 0.05, 0.03); else B.box('steel_dark', cx + 0.5, H - 0.05, cz + 0.5, 0.03, 0.05, 1.0);
      } else if (ch === 'f') {
        // metal studs at 40cm with top/bottom track
        for (let k = 0; k < 3; k++) {
          const a = (k === 0 ? 0.0 : k === 1 ? 0.4 : 0.8) + 0.02;
          if (ax) B.box('steel', cx + a + 0.02, 0, cz + 0.5, 0.04, H, 0.09); else B.box('steel', cx + 0.5, 0, cz + a + 0.02, 0.09, H, 0.04);
        }
        if (ax) { B.box('steel', cx + 0.5, 0, cz + 0.5, 1.0, 0.04, 0.1); B.box('steel', cx + 0.5, H - 0.04, cz + 0.5, 1.0, 0.04, 0.1); }
        else { B.box('steel', cx + 0.5, 0, cz + 0.5, 0.1, 0.04, 1.0); B.box('steel', cx + 0.5, H - 0.04, cz + 0.5, 0.1, 0.04, 1.0); }
      } else if (ch === 'q') {
        const f = new Flap(this, sc);
        this.flaps.push(f);
        if (ax) B.box('steel_dark', cx + 0.5, H - 0.05, cz + 0.5, 1.0, 0.05, 0.03); else B.box('steel_dark', cx + 0.5, H - 0.05, cz + 0.5, 0.03, 0.05, 1.0);
      }
    }
    if (this.flaps.length) this.updaters.push((dt) => { for (const f of this.flaps) f.update(dt); });
  }
  breakPane(cx, cz) {
    const p = this.panes && this.panes.get(cx + ',' + cz);
    if (!p || p.broken) return false;
    p.broken = true;
    this.group.remove(p.mesh);
    const g = this.grid;
    // open the cell line for movement and sight; keep the bottom frame as a lip
    for (let i = 0; i < SUB; i++) {
      const sx = p.axX ? cx * SUB + i : cx * SUB + 2, sz = p.axX ? cz * SUB + 2 : cz * SUB + i;
      const k = g.si(sx, sz);
      g.mv[k] = 0; g.ol0[k] = 1; g.oh0[k] = 0;
    }
    // shards on both sides, a few still stuck in the frame
    const B = new Builder();
    for (let n = 0; n < 46; n++) {
      const side = Math.random() < 0.7 ? 1 : -1;
      const a = Math.random(), d = (0.1 + Math.random() * 1.4) * side * (p.side || 1);
      const x = p.axX ? cx + 0.08 + a * 0.84 : cx + 0.5 + d, z = p.axX ? cz + 0.5 + d : cz + 0.08 + a * 0.84;
      const s = 0.03 + Math.random() * 0.12;
      B.box('glass_int', x, 0.003, z, s, 0.004, s * (0.4 + Math.random()), Math.random() * 6);
    }
    // a few shards still stuck in the frame, against each post that is still standing
    const key = (d) => p.axX ? (cx + d) + ',' + cz : cx + ',' + (cz + d);
    const lo = this.panes.get(key(-1)), hi = this.panes.get(key(1));
    if (lo && lo.broken) { if (p.post) { this.group.remove(p.post); p.post = null; } if (lo.stuckHi) { this.group.remove(lo.stuckHi); lo.stuckHi = null; } }
    if (hi && hi.broken) { if (hi.post) { this.group.remove(hi.post); hi.post = null; } if (hi.stuckLo) { this.group.remove(hi.stuckLo); hi.stuckLo = null; } }
    const stuck = (lowEdge) => {
      const SB = new Builder();
      for (let n = 0; n < 4; n++) {
        const a = lowEdge ? 0.03 + Math.random() * 0.02 : 0.95 + Math.random() * 0.02; // against the frame post
        const y = p.y0 + Math.random() * (p.y1 - p.y0);
        const s = 0.05 + Math.random() * 0.12;
        if (p.axX) SB.box('glass_int', cx + a, y, cz + 0.5, s * 0.5, s, 0.008, 0, 0, Math.random() - 0.5);
        else SB.box('glass_int', cx + 0.5, y, cz + a, 0.008, s, s * 0.5, 0, Math.random() - 0.5);
      }
      const grp = new THREE.Group(); SB.finish(grp, { shadow: false }); this.group.add(grp); return grp;
    };
    if (!(lo && lo.broken)) p.stuckLo = stuck(true);
    if (!(hi && hi.broken)) p.stuckHi = stuck(false);
    B.finish(this.group, { shadow: false });
    g.buildNav(0.3);
    return true;
  }
  // standard ceiling troffers over a rect (cells), spacing
  troffers(x0, z0, x1, z1, { sx = 3, sz = 3, mat = 'em_troffer', avoid = null } = {}) {
    const g = this.grid;
    for (let z = z0 + 1; z <= z1; z += sz) for (let x = x0 + 1; x <= x1; x += sx) {
      if (g.ch(x, z) !== '.' && g.ch(x, z) !== 'p') continue;
      if (avoid && avoid(x, z)) continue;
      P.troffer(this.B, x + 0.5, g.ceil, z + 0.5);
    }
  }
  update(dt) {
    for (const d of this.doors) d.update(dt);
    for (const u of this.updaters) u(dt);
  }
}
