import * as THREE from 'three';
import { G } from './state.js';
import { M } from '../render/materials.js';
import { Builder } from '../world/builder.js';
import { damp, easeOut, clamp } from '../util.js';

const OPEN_A = 1.52;

export class Door {
  constructor(o) {
    Object.assign(this, {
      kind: 'wood', lock: null, hinge: 0, w: 0.94, h: 2.08, swingSide: 0, monsterOk: true, level: 0, name: '',
      theta: 0, target: 0, speed: 1, vis: 'floor', reader: null, chainGap: 0,
    }, o);
    const cx = o.cx, cz = o.cz;
    this.y = o.y;
    if (this.axis === 'x') {
      this.c = cz + 0.5; // plane z
      this.hx = this.hinge ? cx + 0.97 : cx + 0.03; this.hz = this.c;
      this.base = this.hinge ? Math.PI : 0;
      this.mid = new THREE.Vector3(cx + 0.5, o.y, this.c);
    } else {
      this.c = cx + 0.5;
      this.hz = this.hinge ? cz + 0.97 : cz + 0.03; this.hx = this.c;
      this.base = this.hinge ? Math.PI / 2 : -Math.PI / 2;
      this.mid = new THREE.Vector3(this.c, o.y, cz + 0.5);
    }
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.pivot.position.set(this.hx, o.y, this.hz);
    this.pivot.rotation.y = this.base;
    this.root.add(this.pivot);
    this.buildMesh();
    this.tip = new THREE.Vector2();
    this.updateTip();
  }
  buildMesh() {
    const B = new Builder();
    const w = this.w, h = this.h, t = 0.045;
    const k = this.kind;
    const mat = k === 'fire' ? 'door_fire' : k === 'steel' ? 'door_steel' : k === 'glass' ? 'frame' : k === 'exec' ? 'desk_dark' : 'door_wood';
    if (k === 'glass') {
      B.box('frame', w / 2, 0, 0, w, 0.12, t); B.box('frame', w / 2, h - 0.08, 0, w, 0.08, t);
      B.box('frame', 0.03, 0, 0, 0.06, h, t); B.box('frame', w - 0.03, 0, 0, 0.06, h, t);
      B.box('glass_int', w / 2, 0.12, 0, w - 0.12, h - 0.2, 0.01);
      B.box('steel', w - 0.12, 0.9, -0.06, 0.03, 0.5, 0.03); B.box('steel', w - 0.12, 0.9, 0.06, 0.03, 0.5, 0.03);
    } else {
      B.box(mat, w / 2, 0, 0, w, h, t, 0, 0, 0, 1);
      if (k === 'fire' || k === 'steel') {
        B.box('steel', w / 2, 0.02, -t / 2 - 0.003, w - 0.04, 0.25, 0.004);
        B.box('steel', w / 2, 0.02, t / 2 + 0.003, w - 0.04, 0.25, 0.004);
      }
      if (k === 'fire') {
        B.box('glass_int', w * 0.68, 1.35, 0, 0.18, 0.5, t + 0.006);
        B.box('steel', w / 2, 0.95, -0.06, w * 0.8, 0.06, 0.05); // push bar (one side)
        B.box('steel', w * 0.88, 0.98, 0.05, 0.12, 0.025, 0.025); // pull handle other side
        B.box('steel_dark', w * 0.3, h - 0.1, 0.06, 0.4, 0.05, 0.05); // closer
      } else {
        for (const s of [-1, 1]) {
          B.box('steel', w - 0.08, 0.95, s * 0.045, 0.04, 0.04, 0.03);
          B.box('steel', w - 0.16, 0.97, s * 0.07, 0.14, 0.022, 0.022);
        }
        if (k === 'wood') B.box('steel', w - 0.08, 0.83, 0, 0.03, 0.06, t + 0.006);
      }
    }
    B.finish(this.pivot);
    // frame (static)
    const F = new Builder();
    const fm = this.kind === 'exec' ? 'desk_dark' : 'frame';
    if (this.axis === 'x') {
      const cx = this.mid.x, z = this.c;
      F.box(fm, cx - 0.5 + 0.015, this.y, z, 0.03, h + 0.02, 0.24);
      F.box(fm, cx + 0.5 - 0.015, this.y, z, 0.03, h + 0.02, 0.24);
      F.box(fm, cx, this.y + h, z, 1.0, 0.03, 0.24);
    } else {
      const cz = this.mid.z, x = this.c;
      F.box(fm, x, this.y, cz - 0.5 + 0.015, 0.24, h + 0.02, 0.03);
      F.box(fm, x, this.y, cz + 0.5 - 0.015, 0.24, h + 0.02, 0.03);
      F.box(fm, x, this.y + h, cz, 0.24, 0.03, 1.0);
    }
    if (this.reader) {
      const s = this.reader.side; // which side of the plane the reader faces (+1/-1)
      const along = this.hinge ? -0.68 : 0.68 + 0.0;
      let rx, rz;
      if (this.axis === 'x') { rx = this.mid.x + (this.hinge ? -0.68 : 0.68); rz = this.c + s * 0.12; }
      else { rz = this.mid.z + (this.hinge ? -0.68 : 0.68); rx = this.c + s * 0.12; }
      F.box('plastic_dark', rx, this.y + 1.15, rz, this.axis === 'x' ? 0.09 : 0.03, 0.13, this.axis === 'x' ? 0.03 : 0.09);
      this.readerPos = new THREE.Vector3(rx, this.y + 1.2, rz);
      this.led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2a10 }));
      this.led.position.set(rx + (this.axis === 'z' ? s * 0.02 : 0), this.y + 1.24, rz + (this.axis === 'x' ? s * 0.02 : 0));
      this.root.add(this.led);
    }
    F.finish(this.root);
  }
  setLed(ok) { if (this.led) this.led.material.color.setHex(ok ? 0x30ff50 : 0xff2a10); }
  updateTip() {
    const a = this.base + this.theta;
    this.tip.set(this.hx + Math.cos(a) * this.w, this.hz - Math.sin(a) * this.w);
  }
  sideOf(x, z) { return this.axis === 'x' ? Math.sign(z - this.c) || 1 : Math.sign(x - this.c) || 1; }
  // choose open angle that moves the tip away from side s
  angleAway(s) {
    for (const th of [OPEN_A, -OPEN_A]) {
      const a = this.base + th;
      const tx = this.hx + Math.cos(a) * this.w, tz = this.hz - Math.sin(a) * this.w;
      const side = this.axis === 'x' ? Math.sign(tz - this.c) : Math.sign(tx - this.c);
      if (side === -s) return th;
    }
    return OPEN_A;
  }
  get isOpen() { return Math.abs(this.target) > 0.1; }
  get openAmt() { return Math.abs(this.theta) / OPEN_A; }
  open(fromX, fromZ, speed = 1, quiet = false) {
    const s = this.swingSide ? -this.swingSide : this.sideOf(fromX, fromZ);
    this.target = this.angleAway(s);
    this.speed = speed;
    const pos = { x: this.mid.x, y: this.y + 1, z: this.mid.z };
    if (G.audio) G.audio.play('doorOpen', { pos, heavy: this.kind === 'fire' || this.kind === 'steel', dur: 0.9 / speed, quiet, occl: 0 });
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
        if (G.audio) G.audio.play('doorClose', { pos, heavy: this.kind === 'fire' || this.kind === 'steel', vol: this.quietClose ? 0.4 : 1 });
        G.noise(pos.x, this.y, pos.z, this.quietClose ? 3 : 8, 'door');
      }
    }
    if (prev !== this.theta) { this.pivot.rotation.y = this.base + this.theta; this.updateTip(); }
  }
  // ----- physics interface (floor-local == world xz) -----
  collide(x, z, r) {
    const ax = this.hx, az = this.hz, bx = this.tip.x, bz = this.tip.y;
    const dx = bx - ax, dz = bz - az;
    const L2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / L2;
    t = clamp(t, 0, 1);
    const px = ax + dx * t, pz = az + dz * t;
    const ex = x - px, ez = z - pz;
    const d = Math.hypot(ex, ez);
    const rr = r + 0.03;
    if (d >= rr || d < 1e-6) return null;
    return [ex / d * (rr - d), ez / d * (rr - d), rr - d];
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
  blocksSeg(ax, ay, az, bx, by, bz) {
    const t = this.segHit(ax, az, bx, bz);
    if (t < 0) return false;
    const y = ay + (by - ay) * t;
    if (this.kind === 'glass') return false;
    return y < this.h && y > 0;
  }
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
}

// interaction handler for a standard door. returns interactable def
export function doorInteract(door, hooks = {}) {
  return {
    door,
    pos: () => new THREE.Vector3(door.mid.x, door.y + 1.0, door.mid.z),
    radius: 0.55,
    level: door.level,
    hint: 'door',
    use() {
      const p = G.player.pos;
      if (door.isOpen) { door.close(1, G.player.crouching); return; }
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
  const A = G.audio, ui = G.ui;
  const pos = { x: door.mid.x, y: door.y + 1, z: door.mid.z };
  const rattle = () => { door.jiggle = 0.25; A && A.play('locked', { pos }); };
  switch (lock.type) {
    case 'key':
      if (G.has(lock.id)) { A && A.play('keys', { pos }); A && A.play('unlock', { pos, delay: 0.25 }); door.lock = null; if (lock.msg) ui.caption(lock.msg); return true; }
      rattle(); if (lock.hint) ui.caption(lock.hint); return false;
    case 'card':
      if (lock.side && side !== lock.side) { if (lock.free) return true; rattle(); return false; }
      if ((lock.flag && G.flag(lock.flag)) || (lock.card && G.has(lock.card))) {
        A && A.play('accept', { pos: door.readerPos || pos }); A && A.play('unlock', { pos, delay: 0.2 }); door.setLed(true);
        if (!lock.keep) door.lock = null; return true;
      }
      A && A.play('deny', { pos: door.readerPos || pos }); door.setLed(false);
      if (door.led) { door.led.material.color.setHex(0xff0000); }
      return false;
    case 'oneway':
      if (side === lock.side) { door.lock = lock.persist ? lock : null; return true; }
      rattle(); if (lock.hint) ui.caption(lock.hint); return false;
    case 'blocked':
      door.jiggle = 0; door.theta = 0; door.target = 0.0;
      door.chainGap = 0; A && A.play('blocked', { pos });
      door.bump = 0.3;
      if (lock.hint) ui.caption(lock.hint);
      return false;
    case 'chain':
      A && A.play('chain', { pos }); door.jiggle = 0.3; if (lock.hint) ui.caption(lock.hint); return false;
    case 'thumb':
      if (side === lock.side) { A && A.play('unlock', { pos }); door.lock = null; return true; }
      rattle(); return false;
    case 'flag':
      if (G.flag(lock.flag)) { door.lock = null; A && A.play('unlock', { pos }); return true; }
      rattle(); if (lock.hint) ui.caption(lock.hint); return false;
    case 'jammed':
      if (G.has('crowbar') && lock.crowbar) { lock.crowbar(); return false; }
      door.jiggle = 0.15; A && A.play('rattle', { pos }); if (lock.hint) ui.caption(lock.hint); return false;
    case 'never':
    default:
      rattle(); if (lock.hint) ui.caption(lock.hint); return false;
  }
}
