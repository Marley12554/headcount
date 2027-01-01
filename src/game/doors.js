import * as THREE from 'three';
import { KEYS, keyMat, keyPlate, plateMat } from './keycolors.js';
import { G } from './state.js';
import { sayShut } from './doorlines.js';
import { M } from '../render/materials.js';
import { Builder } from '../world/builder.js';
import { damp, easeOut, clamp } from '../util.js';

const OPEN_A = 1.52;
// Door geometry. A doorway is the opening [a0, a1] along the wall it sits in; the frame jambs take JAMB
// at each end, the leaf hangs GAP inside the jamb on its hinge side. Leaf height H_LEAF is a 7 ft door;
// the frame head runs from the top of the leaf to the wall header at HEAD (the grid's door header height).
export const JAMB = 0.045, GAP = 0.004, H_LEAF = 2.13, HEAD = 2.2, LEAF_T = 0.045;
// The window in a door that has one: its centre along the leaf (as a share of its width, from the hinge), its sill,
// width and height. The sill is above your eyes when you crouch
const LITE = { at: 0.68, y: 1.35, w: 0.18, h: 0.5 };
const _m4 = new THREE.Matrix4(), _o = new THREE.Vector3(), _d = new THREE.Vector3();

export class Door {
  constructor(o) {
    Object.assign(this, {
      kind: 'wood', lock: null, hinge: 0, h: H_LEAF, swingSide: 0, monsterOk: true, level: 0, name: '',
      theta: 0, target: 0, speed: 1, vis: 'floor', reader: null, chainGap: 0, blank: 0,
    }, o);
    const cx = o.cx, cz = o.cz;
    this.y = o.y;
    // the opening along the wall. defaults to the doorway cell
    this.a0 = o.a0 ?? (o.axis === 'x' ? cx : cz);
    this.a1 = o.a1 ?? this.a0 + 1;
    this.w = this.a1 - this.a0 - 2 * (JAMB + GAP);
    const hA = this.hinge ? this.a1 - JAMB - GAP : this.a0 + JAMB + GAP;
    const am = (this.a0 + this.a1) / 2;
    if (this.axis === 'x') {
      this.c = cz + 0.5; // plane z
      this.hx = hA; this.hz = this.c;
      this.base = this.hinge ? Math.PI : 0;
      this.mid = new THREE.Vector3(am, o.y, this.c);
      this.zs = this.hinge ? -1 : 1; // world side (along z) the leaf's local +z faces
    } else {
      this.c = cx + 0.5;
      this.hz = hA; this.hx = this.c;
      this.base = this.hinge ? Math.PI / 2 : -Math.PI / 2;
      this.mid = new THREE.Vector3(this.c, o.y, am);
      this.zs = this.hinge ? 1 : -1; // world side (along x) the leaf's local +z faces
    }
    // how far the leaf can swing each way before it meets a wall or furniture (set by limitSwing)
    this.maxPos = OPEN_A; this.maxNeg = OPEN_A;
    // fire doors have a window; others where the level asks for one (lite: true)
    if (this.kind === 'fire') this.lite = true;
    this.win = this.lite ? { u0: this.w * LITE.at - LITE.w / 2, u1: this.w * LITE.at + LITE.w / 2, y0: LITE.y, y1: LITE.y + LITE.h } : null;
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.pivot.position.set(this.hx, o.y, this.hz);
    this.pivot.rotation.y = this.base;
    this.root.add(this.pivot);
    this.buildMesh();
    this.tip = new THREE.Vector2();
    this.updateTip();
  }
  // which side of the leaf (local z sign) faces world side s (+1/-1 across the wall plane)
  localSide(s) { return s * this.zs; }
  buildMesh() {
    const B = new Builder();
    const w = this.w, h = this.h, t = LEAF_T, ht = t / 2;
    const k = this.kind;
    const mat = k === 'fire' ? 'door_fire' : k === 'steel' ? 'door_steel' : k === 'glass' ? 'frame' : k === 'exec' ? 'desk_dark' : 'door_wood';
    const hw = k === 'exec' ? 'brass' : 'steel';
    // hinge knuckles on the hinge edge, three of them
    for (const y of k === 'gate' ? [0.2, 0.85] : [0.25, 1.05, 1.85]) B.cyl(hw, -0.004, y, 0, 0.011, 0.011, 0.1, 8);
    // lever set: rose flush on the face, a neck, the lever pointing back toward the hinge. both faces alike
    const lever = (s, x = w - 0.075, y = 0.98) => {
      B.cyl(hw, x, y, s * (ht + 0.006), 0.028, 0.028, 0.012, 14, Math.PI / 2);
      B.cyl(hw, x, y, s * (ht + 0.012 + 0.024), 0.009, 0.009, 0.05, 8, Math.PI / 2);
      B.box(hw, x - 0.055, y - 0.011, s * (ht + 0.054), 0.135, 0.022, 0.02);
    };
    // vertical pull handle on two standoffs
    const pull = (s, x, y0 = 0.82, y1 = 1.18, face = ht) => {
      for (const y of [y0, y1]) B.cyl('steel', x, y, s * (face + 0.032), 0.009, 0.009, 0.064, 8, Math.PI / 2);
      B.cyl('steel', x, (y0 + y1) / 2, s * (face + 0.064), 0.014, 0.014, y1 - y0 + 0.08, 10);
    };
    if (k === 'gate') {
      // a waist-high panel in the counter: dark laminate, a capping rail along the top, a recessed pull
      B.box('desk_dark', w / 2, 0.04, 0, w, h - 0.08, t, 0, 0, 0, 1);
      B.box('desk_dark', w / 2, h - 0.05, 0, w + 0.02, 0.05, t + 0.04);
      for (const s of [-1, 1]) B.box('steel', w - 0.09, h - 0.3, s * (ht + 0.011), 0.04, 0.12, 0.018);
    } else if (k === 'glass') {
      // aluminium storefront leaf: wide stile on the latch side carries the pulls
      B.box('frame', w / 2, 0, 0, w, 0.12, t); B.box('frame', w / 2, h - 0.08, 0, w, 0.08, t);
      B.box('frame', 0.03, 0, 0, 0.06, h, t); B.box('frame', w - 0.05, 0, 0, 0.1, h, t);
      B.box('glass_int', (0.06 + w - 0.1) / 2, 0.12, 0, w - 0.16, h - 0.2, 0.01);
      for (const s of [-1, 1]) pull(s, w - 0.05, 0.75, 1.25);
    } else {
      if (this.win) this.buildLite(B, mat);
      else B.box(mat, w / 2, 0, 0, w, h, t, 0, 0, 0, 1);
      // kick plates, flush on both faces
      if (k === 'fire' || k === 'steel') for (const s of [-1, 1]) B.box('steel', w / 2, 0.02, s * (ht + 0.002), w - 0.04, 0.25, 0.004);
      if (k === 'fire') {
        // a door that swings both ways (the stair doors: they open away from whoever opens them) has a push
        // plate on each face and no handle to pull; its closer is a spring in the floor, so nothing on the head
        if (this.twoWay) {
          for (const s of [-1, 1]) B.box('steel', w - 0.2, 0.95, s * (ht + 0.002), 0.12, 0.34, 0.004);
        }
        // push side: panic bar on two housings that sit on the face. pull side: a pull handle.
        const ps = this.swingSide ? this.localSide(-this.swingSide) : -1;
        if (!this.twoWay) {
        const f = ps * ht;
        B.box('steel_dark', w - 0.15, 0.9, f + ps * 0.035, 0.2, 0.15, 0.07);   // latch housing
        B.box('steel_dark', 0.13, 0.92, f + ps * 0.03, 0.08, 0.11, 0.06);       // hinge-end bracket
        B.box('steel', (0.13 + w - 0.15) / 2, 0.95, f + ps * 0.05, w - 0.33, 0.05, 0.04); // the bar
        pull(-ps, w - 0.08);
        this.pullLocal = -ps;
        }
      } else {
        // (blank: the world side with no handle. Only a guard plate over the latch, so nobody jimmies it)
        const none = this.blank ? this.localSide(this.blank) : 0;
        for (const s of [-1, 1]) if (s !== none) lever(s);
        if (none) { B.box('steel', w - 0.035, 0.84, none * (ht + 0.003), 0.07, 0.3, 0.006); for (const y of [0.88, 1.1]) B.cyl('steel_dark', w - 0.05, y, none * (ht + 0.008), 0.006, 0.006, 0.004, 8, Math.PI / 2); }
        if (k === 'wood' || k === 'exec') for (const s of [-1, 1]) B.cyl(hw, w - 0.075, 0.84, s * (ht + 0.004), 0.018, 0.018, 0.008, 12, Math.PI / 2); // key cylinder
      }
    }
    this.lockPlates(B, w, ht);
    // a surface closer on the pull face of a one-way door: body on the top rail, arm to the frame head
    if (this.swingSide && k !== 'glass' && k !== 'gate') {
      const pl = this.pullLocal ?? this.localSide(this.swingSide);
      this.pullLocal = pl;
      B.box('steel_dark', 0.27, h - 0.125, pl * (ht + 0.0275), 0.3, 0.075, 0.055);
      B.cyl('steel_dark', 0.14, h - 0.045, pl * (ht + 0.035), 0.012, 0.012, 0.02, 8); // spindle
      this.closer = true;
    }
    B.finish(this.pivot);
    // frame (static): two jambs and a head, filling the opening up to the wall header
    const F = new Builder();
    const fm = this.kind === 'exec' ? 'desk_dark' : 'frame';
    const yb = this.y;
    if (this.kind === 'gate') {
      // no frame: it hangs off a post at the counter's end, the other side latches to the wall
      if (this.axis === 'x') F.box('desk_dark', this.a0 + 0.02, yb, this.c, 0.06, this.h, 0.14);
      else F.box('desk_dark', this.c, yb, this.a0 + 0.02, 0.14, this.h, 0.06);
    } else if (this.axis === 'x') {
      const z = this.c;
      F.box(fm, this.a0 + JAMB / 2, yb, z, JAMB, HEAD, 0.24);
      F.box(fm, this.a1 - JAMB / 2, yb, z, JAMB, HEAD, 0.24);
      F.box(fm, (this.a0 + this.a1) / 2, yb + h, z, this.a1 - this.a0, HEAD - h, 0.24);
    } else {
      const x = this.c;
      F.box(fm, x, yb, this.a0 + JAMB / 2, 0.24, HEAD, JAMB);
      F.box(fm, x, yb, this.a1 - JAMB / 2, 0.24, HEAD, JAMB);
      F.box(fm, x, yb + h, (this.a0 + this.a1) / 2, 0.24, HEAD - h, this.a1 - this.a0);
    }
    if (this.closer) {
      // the shoe the closer arm runs to, on the face of the frame head
      const pw = this.pullLocal * this.zs; // world side of the pull face
      const along = this.hinge ? -1 : 1;
      const sa = (this.axis === 'x' ? this.hx : this.hz) + along * 0.46;
      const so = this.c + pw * 0.135;
      if (this.axis === 'x') F.box('steel_dark', sa, yb + h - 0.065, so, 0.07, 0.095, 0.03);
      else F.box('steel_dark', so, yb + h - 0.065, sa, 0.03, 0.095, 0.07);
      this.shoe = this.axis === 'x' ? new THREE.Vector2(sa, so + pw * 0.02) : new THREE.Vector2(so + pw * 0.02, sa);
      const geo = new THREE.BoxGeometry(1, 1, 1);
      this.arm1 = new THREE.Mesh(geo, M('steel_dark')); this.arm2 = new THREE.Mesh(geo, M('steel_dark'));
      for (const a of [this.arm1, this.arm2]) { a.castShadow = true; a.receiveShadow = true; this.root.add(a); }
    }
    if (this.reader) {
      const s = this.reader.side; // which side of the plane the reader faces (+1/-1)
      // on the wall just past the latch-side jamb
      const along = this.hinge ? this.a0 - 0.09 : this.a1 + 0.09;
      let rx, rz;
      if (this.axis === 'x') { rx = along; rz = this.c + s * 0.115; }
      else { rz = along; rx = this.c + s * 0.115; }
      F.box('plastic_dark', rx, this.y + 1.15, rz, this.axis === 'x' ? 0.09 : 0.03, 0.13, this.axis === 'x' ? 0.03 : 0.09);
      const kid = this.lock && KEYS[this.lock.card] ? this.lock.card : null;
      if (kid) {
        // a plate in the badge's colour behind the reader, its shape over it
        const ry = this.axis === 'x' ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2, off = this.c + s * 0.106;
        const at = (y, w, h, m, o = 0) => F.plane(m, this.axis === 'x' ? rx : off + s * o, this.y + y, this.axis === 'x' ? off + s * o : rz, w, h, ry);
        at(1.27, 0.15, 0.36, keyMat(kid)); at(1.37, 0.13, 0.13, plateMat(kid, 0.13, 0.13), 0.002);
      }
      this.readerPos = new THREE.Vector3(rx, this.y + 1.2, rz);
      this.led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2a10 }));
      this.led.position.set(rx + (this.axis === 'z' ? s * 0.02 : 0), this.y + 1.24, rz + (this.axis === 'x' ? s * 0.02 : 0));
      this.root.add(this.led);
    }
    F.finish(this.root);
    this.updateArm();
  }
  // what the lock takes, on the door itself. A key's colour and shape, big at eye height and again round the lock. A door
  // with no key has nothing on it: you find out by trying it, and say so (doorlines.js). (The stair doors that never open
  // show why they don't: boards, a chain, a weld)
  lockPlates(B, w, ht) {
    const l = this.lock, k = this.kind; if (!l) return;
    if (l.type === 'key' && KEYS[l.id]) {
      for (const s of [-1, 1]) {
        keyPlate(B, l.id, w * 0.44, 1.5, s * ht, 0.3, 0.34, s, KEYS[l.id].color.toUpperCase() + ' KEY');
        B.box(keyMat(l.id), w - 0.085, 0.79, s * (ht + 0.002), 0.12, 0.29, 0.004); // the escutcheon the lever and the lock sit on
        B.cyl('steel', w - 0.075, 0.84, s * (ht + 0.006), 0.021, 0.021, 0.01, 14, Math.PI / 2);
        B.box('black', w - 0.075, 0.831, s * (ht + 0.0115), 0.004, 0.018, 0.001);
      }
    } else if (l.type === 'card' && KEYS[l.card]) {
      const s = this.localSide(l.side || 1);
      keyPlate(B, l.card, w * 0.27, 1.5, s * ht, 0.26, 0.3, s, KEYS[l.card].color.toUpperCase() + ' BADGE');
    }
  }
  // the leaf with a real opening through it, a pane of wired safety glass in the middle of its thickness, and a
  // steel bead round the opening on both faces (it used to be a solid slab with the glass buried inside it)
  buildLite(B, mat) {
    const w = this.w, h = this.h, t = LEAF_T, { u0, u1, y0, y1 } = this.win;
    const s = new THREE.Shape([[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(new THREE.Path([[u0, y0], [u0, y1], [u1, y1], [u1, y0]].map(([x, y]) => new THREE.Vector2(x, y))));
    const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -t / 2);
    B.add(mat, geo);
    const cx = (u0 + u1) / 2, vw = u1 - u0, vh = y1 - y0;
    const pane = new THREE.PlaneGeometry(vw + 0.004, vh + 0.004); pane.translate(cx, (y0 + y1) / 2, 0);
    B.add('glass_wired', pane);
    for (const q of [-1, 1]) {
      const z = q * (t / 2 + 0.004);
      B.box('steel_dark', cx, y0 - 0.02, z, vw + 0.04, 0.02, 0.008); B.box('steel_dark', cx, y1, z, vw + 0.04, 0.02, 0.008);
      B.box('steel_dark', u0 - 0.01, y0, z, 0.02, vh, 0.008); B.box('steel_dark', u1 + 0.01, y0, z, 0.02, vh, 0.008);
    }
    // behind the pane, for a stair door: while what's on the far side isn't being drawn, plain dark (one sheet for
    // each way of looking, so it never covers the wires). World.updateVisibility fades it (setPeek)
    if (this.stairDoor) {
      const g = new THREE.PlaneGeometry(vw + 0.004, vh + 0.004);
      this.dark = [1, -1].map((side) => { // side: the local z you look from
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x040405, transparent: true, depthWrite: false }));
        m.position.set(cx, (y0 + y1) / 2, -side * 0.005); if (side < 0) m.rotation.y = Math.PI;
        m.renderOrder = -1; this.pivot.add(m); return m;
      });
      // a floor that was closed off: the glass papered over from the inside
      if (this.papered) {
        const p = new THREE.Mesh(g, M('door_paper')); const side = this.localSide(this.stairSide || 1); // you're in the stairs
        p.position.set(cx, (y0 + y1) / 2, -side * 0.004); if (side < 0) p.rotation.y = Math.PI; this.pivot.add(p);
        for (const m of this.dark) m.visible = false;
        this.dark = null; this.win = { ...this.win, shut: true };
      }
    }
  }
  // how much of the far side shows through the window: 0 dark .. 1 clear
  setPeek(k) { if (this.dark && k !== this.peek) { this.peek = k; for (const m of this.dark) { m.visible = k < 0.999; m.material.opacity = 1 - k; } } }
  // does the straight line a -> b go through the window's opening? (heights from this door's own floor). Both faces of
  // the leaf count, so looking along the door you see less and less through it, as with a real one
  throughWindow(ax, ay, az, bx, by, bz) {
    const q = this.win; if (!q || q.shut) return false;
    const lx = (this.tip.x - this.hx) / this.w, lz = (this.tip.y - this.hz) / this.w; // along the leaf
    const dA = (ax - this.hx) * -lz + (az - this.hz) * lx, dB = (bx - this.hx) * -lz + (bz - this.hz) * lx; // off it
    if (dA * dB >= 0) return false;
    const uA = (ax - this.hx) * lx + (az - this.hz) * lz, uB = (bx - this.hx) * lx + (bz - this.hz) * lz;
    const t = dA / (dA - dB), dt = LEAF_T / 2 / Math.abs(dA - dB);
    const u = uA + (uB - uA) * t, y = ay + (by - ay) * t, su = Math.abs(uB - uA) * dt, sy = Math.abs(by - ay) * dt;
    return u - su > q.u0 && u + su < q.u1 && y - sy > q.y0 && y + sy < q.y1;
  }
  // the middle of the window in the world
  windowPos(v) { const q = this.win, k = (q.u0 + q.u1) / 2 / this.w; return v.set(this.hx + (this.tip.x - this.hx) * k, this.y + (q.y0 + q.y1) / 2, this.hz + (this.tip.y - this.hz) * k); }
  // closer arm: two links from the spindle on the leaf to the shoe on the frame, elbow out from the wall
  updateArm() {
    if (!this.closer) return;
    const a = this.base + this.theta, ca = Math.cos(a), sa = Math.sin(a);
    const lx = 0.14, lz = this.pullLocal * (LEAF_T / 2 + 0.035);
    const sx = this.hx + ca * lx + sa * lz, sz = this.hz - sa * lx + ca * lz;
    const fx = this.shoe.x, fz = this.shoe.y;
    const L1 = 0.27, L2 = 0.28;
    let dx = fx - sx, dz = fz - sz; const d = Math.max(1e-4, Math.hypot(dx, dz));
    let ex, ez;
    if (d >= L1 + L2 - 1e-4) { ex = sx + dx / d * L1; ez = sz + dz / d * L1; }
    else {
      const aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
      const px = sx + dx / d * aa, pz = sz + dz / d * aa;
      // the elbow that sits further out on the pull side
      const pw = this.pullLocal * this.zs;
      const c1x = px - dz / d * hh, c1z = pz + dx / d * hh, c2x = px + dz / d * hh, c2z = pz - dx / d * hh;
      const out = (x, z) => (this.axis === 'x' ? (z - this.c) : (x - this.c)) * pw;
      if (out(c1x, c1z) >= out(c2x, c2z)) { ex = c1x; ez = c1z; } else { ex = c2x; ez = c2z; }
    }
    const y = this.y + this.h - 0.045;
    const link = (m, x0, z0, x1, z1, yy) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      m.position.set((x0 + x1) / 2, yy, (z0 + z1) / 2);
      m.rotation.set(0, Math.atan2(-(z1 - z0), x1 - x0), 0);
      m.scale.set(L + 0.02, 0.014, 0.024);
    };
    link(this.arm1, sx, sz, ex, ez, y);
    link(this.arm2, ex, ez, fx, fz, y + 0.013);
  }
  setLed(ok) { if (this.led) this.led.material.color.setHex(ok ? 0x30ff50 : 0xff2a10); }
  updateTip() {
    const a = this.base + this.theta;
    this.tip.set(this.hx + Math.cos(a) * this.w, this.hz - Math.sin(a) * this.w);
  }
  sideOf(x, z) { return this.axis === 'x' ? Math.sign(z - this.c) || 1 : Math.sign(x - this.c) || 1; }
  // choose open angle that moves the tip away from side s, as far as the room allows
  angleAway(s) {
    for (const th of [OPEN_A, -OPEN_A]) {
      const a = this.base + th;
      const tx = this.hx + Math.cos(a) * this.w, tz = this.hz - Math.sin(a) * this.w;
      const side = this.axis === 'x' ? Math.sign(tz - this.c) : Math.sign(tx - this.c);
      if (side === -s) return th > 0 ? this.maxPos : -this.maxNeg;
    }
    return this.maxPos;
  }
  // world side (+1/-1 across the wall plane) the leaf ends up on when opened by angle th
  sideFor(th) {
    const a = this.base + th;
    const tx = this.hx + Math.cos(a) * this.w, tz = this.hz - Math.sin(a) * this.w;
    return this.axis === 'x' ? Math.sign(tz - this.c) : Math.sign(tx - this.c);
  }
  // the same, for the swing that lands the leaf on world side `side` only (a stair door: the floor's grid
  // knows the floor side; the stairwell side is the stair's own landing, built for it)
  limitSwingSide(g, side) {
    const keepP = this.maxPos, keepN = this.maxNeg;
    this.limitSwing(g);
    if (this.sideFor(0.8) !== side) this.maxPos = keepP;
    if (this.sideFor(-0.8) !== side) this.maxNeg = keepN;
  }
  // find how far the leaf can swing each way before its outer part meets something solid in grid g
  limitSwing(g) {
    const blocked = (th) => {
      const a = this.base + th, ca = Math.cos(a), sa = Math.sin(a);
      for (let u = 0.18; u <= this.w + 0.001; u += 0.06) for (const off of [-0.09, 0, 0.09]) {
        const x = this.hx + ca * u + sa * off, z = this.hz - sa * u + ca * off;
        const sx = Math.floor(x * 5), sz = Math.floor(z * 5);
        if (!g.in(sx, sz)) continue; // outside the building: the exterior's business
        if (g.blockedAt(sx, sz) || g.top[g.si(sx, sz)] > 0.02) return true; // (you step over a pallet; a door doesn't)
      }
      return false;
    };
    for (const sgn of [1, -1]) {
      let lim = OPEN_A;
      for (let th = 0.05; th <= OPEN_A + 1e-6; th += 0.025) if (blocked(sgn * th)) { lim = th - 0.06; break; }
      if (sgn > 0) this.maxPos = Math.max(0.3, lim); else this.maxNeg = Math.max(0.3, lim);
    }
  }
  get isOpen() { return Math.abs(this.target) > 0.1; }
  get openAmt() { return Math.abs(this.theta) / OPEN_A; }
  // some doors creak and most don't, the same ones every time: down in the plant rooms and the stairs more than in the offices, and
  // none in the lobby, where they hang on good closers. One that does, does it opening, and not every time
  get creaky() {
    if (this.crk === undefined) { const v = Math.abs(Math.sin(this.mid.x * 12.99 + this.mid.z * 78.23 + this.y * 3.7) * 43758.5) % 1; this.crk = this.y > -0.5 && this.y < 0.5 ? false : v < ({ fire: 0.45, steel: 0.45, gate: 0.3, wood: 0.3, exec: 0.12 }[this.kind] || 0); }
    return this.crk;
  }
  // whoever's doing it, it's heard from where the door is, as far as it carries
  sound(what, { dur = 0.9, quiet = false, vol = 1 } = {}) {
    const creak = what !== 'shut' && this.creaky && Math.random() < 0.65; if (what === 'swing' && !creak) return;
    if (this.y > -0.5 && this.y < 0.5) vol *= 0.72;
    if (G.audio) G.audio.play('door', { what, creak, kind: this.kind, dur, quiet, vol, pos: { x: this.mid.x, y: this.y + 1, z: this.mid.z }, through: this.axis === 'x' ? [0, 1] : [1, 0], ref: 1.8, rev: 0.4 });
  }
  open(fromX, fromZ, speed = 1, quiet = false) {
    const s = this.swingSide ? -this.swingSide : this.sideOf(fromX, fromZ);
    this.target = this.angleAway(s);
    this.speed = speed; this.everOpen = true;
    const pos = { x: this.mid.x, y: this.y + 1, z: this.mid.z };
    this.sound(Math.abs(this.theta) > 0.2 ? 'swing' : 'open', { dur: 0.9 / speed, quiet });
    G.noise(pos.x, this.y, pos.z, quiet ? 3 : 7, 'door');
  }
  close(speed = 1, quiet = false) {
    this.target = 0; this.speed = speed;
    this.closing = true; this.quietClose = quiet;
  }
  update(dt) {
    const prev = this.theta;
    if (this.bump > 0) {
      this.bump -= dt;
      const p = 1 - Math.max(0, this.bump) / 0.3;
      const s = this.angleAway(G.player ? this.sideOf(G.player.pos.x, G.player.pos.z) : 1) > 0 ? 1 : -1;
      this.theta = Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.035 * s;
      if (this.bump <= 0) this.theta = 0;
    } else if (this.give > 0) {
      this.give -= dt; const p = 1 - Math.max(0, this.give) / 0.42, s = this.angleAway(G.player ? this.sideOf(G.player.pos.x, G.player.pos.z) : 1) > 0 ? 1 : -1;
      this.theta = this.give <= 0 ? 0 : 0.013 * s * (p < 0.14 ? p / 0.14 : p < 0.5 ? 1 - Math.sin((p - 0.14) * 40) * 0.12 * (0.5 - p) : 1 - (p - 0.5) / 0.5);
    } else if (this.jiggle > 0) {
      this.jiggle -= dt;
      this.theta = Math.sin(this.jiggle * 60) * 0.008 * (this.jiggle * 4) + (this.chainGap || 0);
    } else if (this.theta !== this.target) {
      const rate = 3.2 * this.speed;
      const d = this.target - this.theta;
      const step = Math.sign(d) * Math.min(Math.abs(d), rate * dt * (0.35 + 0.65 * Math.min(1, Math.abs(d) / 0.6)));
      this.theta += step;
      if (Math.abs(this.target - this.theta) < 0.002) this.theta = this.target;
      if (this.closing && this.theta === 0) {
        this.closing = false;
        const pos = { x: this.mid.x, y: this.y + 1, z: this.mid.z };
        this.sound('shut', { quiet: this.quietClose });
        G.noise(pos.x, this.y, pos.z, this.quietClose ? 3 : 8, 'door');
      }
    }
    if (this.theta === this.target && Math.abs(this.theta) > 0.3 && !this.shove(dt) && this.loose > 0) this.settle(dt);
    if (prev !== this.theta) { this.pivot.rotation.y = this.base + this.theta; this.updateTip(); this.updateArm(); }
  }
  // a door standing open gives when somebody walks into it: it swings on round out of your way, or shut if that's the way you
  // push it, and never stops you dead in a narrow place (a stair landing with something behind you). Clyde has his own way round one
  shove(dt) {
    for (const b of [G.player]) {
      if (!b || !b.pos || !b.vel || Math.abs(b.pos.y - this.y) > 0.8 || b.tucked) continue;
      const dx = this.tip.x - this.hx, dz = this.tip.y - this.hz, ex = b.pos.x - this.hx, ez = b.pos.z - this.hz, u = (ex * dx + ez * dz) / (this.w * this.w);
      if (u < 0.12 || u > 1.25) continue;
      const off = (ex * -dz + ez * dx) / this.w, into = -(b.vel.x * -dz + b.vel.y * dx) / this.w * (Math.sign(off) || 1), reach = (b.r || 0.3) + 0.085;
      if (Math.abs(off) > reach || into < 0.25) continue;
      // (off > 0: they're on the side the leaf turns toward as theta grows less)
      const way = off > 0 ? 1 : -1, th = clamp(this.theta + way * Math.min(3, into / Math.max(0.3, u * this.w)) * dt, -this.maxNeg, this.maxPos);
      this.theta = th; this.target = Math.abs(th) < 0.12 ? 0 : th; this.speed = 0.6; if (!this.target) this.closing = true; else this.loose = 0.7;
      return true;
    }
    return false;
  }
  // left part way by a shove, it doesn't stay there half across the way through: once nobody's by it, it goes on open, or shut
  settle(dt) {
    for (const b of [G.player, G.partner && G.partner.enabled ? G.partner : null, G.monster && G.monster.active ? G.monster : null]) if (b && b.pos && Math.abs(b.pos.y - this.y) < 1.5 && Math.hypot(b.pos.x - this.mid.x, b.pos.z - this.mid.z) < 1.7) return;
    if ((this.loose -= dt) > 0) return;
    const s = Math.sign(this.theta), max = s > 0 ? this.maxPos : this.maxNeg; this.loose = 0; this.speed = 0.4;
    if (Math.abs(this.theta) > max * 0.5) this.target = s * max; else { this.target = 0; this.closing = true; this.quietClose = true; }
  }
  // set the leaf to an angle right away (scripts, tests)
  setAngle(th) { this.theta = this.target = th; this.pivot.rotation.y = this.base + th; this.updateTip(); this.updateArm(); }
  // ----- physics interface (floor-local == world xz) -----
  collide(x, z, r) {
    let best = null, bd = 0;
    // the leaf: a capsule along hinge -> tip, as thick as the leaf plus its hardware
    {
      const ax = this.hx, az = this.hz, bx = this.tip.x, bz = this.tip.y;
      const dx = bx - ax, dz = bz - az;
      const L2 = dx * dx + dz * dz;
      let t = ((x - ax) * dx + (z - az) * dz) / L2;
      t = clamp(t, 0, 1);
      const px = ax + dx * t, pz = az + dz * t;
      const ex = x - px, ez = z - pz;
      const d = Math.hypot(ex, ez);
      const rr = r + 0.06;
      if (d < rr && d > 1e-6) { bd = rr - d; best = [ex / d * bd, ez / d * bd, bd]; }
    }
    // the jambs
    for (const [p0, p1] of [[this.a0, this.a0 + JAMB], [this.a1 - JAMB, this.a1]]) {
      const x0 = this.axis === 'x' ? p0 : this.c - 0.12, x1 = this.axis === 'x' ? p1 : this.c + 0.12;
      const z0 = this.axis === 'x' ? this.c - 0.12 : p0, z1 = this.axis === 'x' ? this.c + 0.12 : p1;
      const cx = clamp(x, x0, x1), cz = clamp(z, z0, z1);
      const ex = x - cx, ez = z - cz, d = Math.hypot(ex, ez);
      if (d >= r || d < 1e-6) continue;
      const pen = r - d;
      if (pen > bd) { bd = pen; best = [ex / d * pen, ez / d * pen, pen]; }
    }
    return best;
  }
  segHit(ax, az, bx, bz) {
    // returns param along A->B where it crosses the leaf, or -1
    const x1 = this.hx, z1 = this.hz, x2 = this.tip.x, z2 = this.tip.y;
    const d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1);
    if (Math.abs(d) < 1e-9) return -1;
    const t = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d;
    const u = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d;
    if (t < 0 || t > 1 || u < 0 || u > 1) return -1;
    return t;
  }
  // glass: whether a line may go through the door's window (sight does, a voice doesn't)
  blocksSeg(ax, ay, az, bx, by, bz, glass = true) {
    const t = this.segHit(ax, az, bx, bz);
    if (t < 0) return false;
    const y = ay + (by - ay) * t;
    if (this.kind === 'glass') return false;
    if (glass && this.win && this.throughWindow(ax, ay, az, bx, by, bz)) return false;
    return y < this.h && y > 0;
  }
  // a hand, a limb or an aim stops at the glass: only sight goes through a window
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    const t = this.segHit(ox, oz, ox + dx * maxT, oz + dz * maxT);
    if (t < 0) return null;
    const tt = t * maxT, y = oy + dy * tt;
    if (y < 0 || y > this.h) return null;
    const ex = this.tip.x - this.hx, ez = this.tip.y - this.hz;
    let nx = -ez, nz = ex; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
    return { t: tt, nx, ny: 0, nz };
  }
  // distance along a world ray (eye, unit dir) to the leaf or its hardware, from either side, or -1
  rayHit(eye, dir) {
    const pv = this.pivot;
    pv.updateWorldMatrix(true, false);
    _m4.copy(pv.matrixWorld).invert();
    _o.copy(eye).applyMatrix4(_m4);
    _d.copy(dir).transformDirection(_m4);
    const lo = [-0.02, 0, -0.1], hi = [this.w + 0.02, this.h, 0.1];
    let t0 = 0, t1 = 1e9;
    const o = [_o.x, _o.y, _o.z], d = [_d.x, _d.y, _d.z];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return -1; continue; }
      let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > t0) t0 = a; if (b < t1) t1 = b;
      if (t0 > t1) return -1;
    }
    return t0;
  }
}

// interaction handler for a standard door. returns interactable def
export function doorInteract(door, hooks = {}) {
  return {
    door,
    pos: () => new THREE.Vector3(door.mid.x, door.y + 1.0, door.mid.z),
    radius: 0.55,
    // aim at any part of the leaf, from either side, open or shut
    hitTest: (eye, dir) => door.rayHit(eye, dir),
    scripted: !!hooks.before,
    level: door.level,
    hint: 'door',
    use() {
      const p = G.player.pos;
      // a key door that stands open is open: it doesn't lock itself again when you push it to, and no key is used up on it
      if (door.isOpen) { if (door.lock && door.lock.type === 'key') door.lock = null; door.close(1, G.player.crouching); return; }
      if (hooks.before && hooks.before() === false) return;
      const lock = door.lock;
      if (lock) {
        const side = door.sideOf(p.x, p.z);
        const res = checkLock(door, lock, side);
        if (res !== true) return;
      }
      door.open(p.x, p.z, 1, G.player.crouching);
      if (hooks.after) hooks.after();
    },
  };
}

export function checkLock(door, lock, side) {
  const ok = tryLock(door, lock, side); if (ok !== true) sayShut(door, lock, side); return ok;
}
function tryLock(door, lock, side) {
  const A = G.audio, ui = G.ui;
  const pos = { x: door.mid.x, y: door.y + 1, z: door.mid.z };
  door.tried = true; // (from now on the words by the crosshair say it's locked)
  const rattle = () => { door.jiggle = 0.25; A && A.play('locked', { pos }); };
  switch (lock.type) {
    case 'key':
      if (G.has(lock.id)) {
        A && A.play('keys', { pos }); A && A.play('unlock', { pos, delay: 0.25 }); door.lock = null; if (lock.msg) ui.caption(lock.msg);
        // a key that has done its one job stays in the lock: it leaves the bag and the hotbar
        if (!lock.keepKey) G.take(lock.id);
        return true;
      }
      rattle(); return false;
    case 'card':
      // from the free side it opens without a card, and stays unlocked after: you let yourself through it,
      // so it isn't locked again behind you when it shuts
      if (lock.side && side !== lock.side) {
        if (lock.free) { door.lock = null; door.setLed(true); A && A.play('unlock', { pos, vol: 0.6 }); return true; }
        rattle(); return false;
      }
      if ((lock.flag && G.flag(lock.flag)) || (lock.card && G.has(lock.card))) {
        A && A.play('accept', { pos: door.readerPos || pos }); A && A.play('unlock', { pos, delay: 0.2 }); door.setLed(true);
        if (!lock.keep) door.lock = null; return true;
      }
      A && A.play('deny', { pos: door.readerPos || pos }); door.setLed(false);
      if (door.led) { door.led.material.color.setHex(0xff0000); }
      return false;
    case 'oneway':
      if (side === lock.side) { door.lock = lock.persist ? lock : null; return true; }
      rattle(); return false;
    case 'blocked':
      door.jiggle = 0; door.theta = 0; door.target = 0.0;
      door.chainGap = 0; A && A.play('blocked', { pos });
      door.bump = 0.3;
      return false;
    case 'chain':
      A && A.play('chain', { pos }); door.jiggle = 0.3; return false;
    case 'thumb':
      if (side === lock.side) { A && A.play('unlock', { pos }); door.lock = null; return true; }
      rattle(); return false;
    case 'flag':
      if (G.flag(lock.flag)) { door.lock = null; A && A.play('unlock', { pos }); return true; }
      rattle(); return false;
    case 'jammed':
      if (G.has('crowbar') && lock.crowbar) { lock.crowbar(); return false; }
      if (door.onPush && door.onPush(side)) { door.saidT = G.t; return false; } // (it's on your side: you're pushing that, not the door)
      // it gives half an inch, meets what's against it and stops
      door.give = 0.42; A && A.play('bang', { pos, vol: 0.55 }); A && A.play('creak', { pos, vol: 0.3, dur: 0.4, f: 150, delay: 0.06 }); G.noise(pos.x, door.y, pos.z, 6, 'rattle');
      if (door.onGive) door.onGive(); return false;
    case 'never':
    default:
      rattle(); return false;
  }
}
