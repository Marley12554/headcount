import { held } from '../levels/recall.js';
import { LIFT as LEVELS, CARD, LIFT_SIGN, CARD_SIGN } from './tower.js';
import * as THREE from 'three';
import { KEYS, plateMat } from '../game/keycolors.js';
import { Builder } from './builder.js';
import { ELEV as E } from './mapdraw.js';
import { M } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { G, floorName } from '../game/state.js';
import { plate } from '../game/things.js';
import { clamp, damp, easeInOut } from '../util.js';
import { pushBox } from './stair.js';


const ROWS = Math.ceil(LEVELS.length / 2); // of buttons

export class Elevator {
  constructor(scene, servedFloors) {
    this.scene = scene;
    this.served = servedFloors; // set of levels with landing doors that exist (floors built)
    this.car = new THREE.Group(); this.car.name = 'elevcar';
    scene.add(this.car);
    this.y = 0; this.level = 0; this.target = null;
    this.state = 'idle'; this.doorT = 0; this.openTimer = 0;
    this.landing = new Map(); // level -> {group, panels, collider}
    this.items = [];
    this.buttons = [];
    this.queueDir = 0;
    this.buildCar();
    this.motor = null;
    this.fixture = { pos: new THREE.Vector3(), color: 0xfff0dc, intensity: 9, dist: 6, elev: true, on: () => G.flag('power'), flicker: 'buzz' };
  }
  buildCar() {
    const B = new Builder();
    const x0 = E.x0, x1 = E.x1, z0 = E.z0, z1 = E.z1, H = 2.4;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.box('fl_lift', cx, -0.12, cz, x1 - x0, 0.12, z1 - z0);
    B.box('steel', cx, H, cz, x1 - x0, 0.08, z1 - z0);
    B.box('em_troffer', cx, H - 0.006, cz, 1.2, 0.006, 1.2);
    // walls (brushed steel panels)
    B.box('steel', x0 - 0.03, 0, cz, 0.06, H, z1 - z0);
    B.box('steel', x1 + 0.03, 0, cz, 0.06, H, z1 - z0);
    B.box('steel', cx, 0, z1 + 0.03, x1 - x0 + 0.12, H, 0.06);
    // front wall with opening x [24, 25]
    B.box('steel', (x0 + 24) / 2 - 0.03, 0, z0 - 0.03, 24 - x0 + 0.06, H, 0.06);
    B.box('steel', (25 + x1) / 2 + 0.03, 0, z0 - 0.03, x1 - 25 + 0.06, H, 0.06);
    B.box('steel', 24.5, 2.12, z0 - 0.03, 1.0, H - 2.12, 0.06);
    // handrail
    B.pipe('steel', [x0 + 0.06, 0.92, z0 + 0.3], [x0 + 0.06, 0.92, z1 - 0.2], 0.022);
    B.pipe('steel', [x0 + 0.2, 0.92, z1 - 0.06], [x1 - 0.2, 0.92, z1 - 0.06], 0.022);
    B.pipe('steel', [x1 - 0.06, 0.92, z0 + 0.3], [x1 - 0.06, 0.92, z1 - 0.2], 0.022);
    // each rail's ends turn back into the wall it's on
    for (const [ax, az, wx, wz] of [[x0 + 0.06, z0 + 0.3, x0, z0 + 0.3], [x0 + 0.06, z1 - 0.2, x0, z1 - 0.2], [x1 - 0.06, z0 + 0.3, x1, z0 + 0.3], [x1 - 0.06, z1 - 0.2, x1, z1 - 0.2],
      [x0 + 0.2, z1 - 0.06, x0 + 0.2, z1], [x1 - 0.2, z1 - 0.06, x1 - 0.2, z1]]) {
      B.pipe('steel', [ax, 0.92, az], [wx, 0.92, wz], 0.022);
      B.sphere('steel', ax, 0.92, az, 0.024);
    }
    // wall brackets holding the rails
    for (const t of [0.25, 0.75]) {
      const zz = z0 + 0.3 + (z1 - 0.2 - z0 - 0.3) * t, xx = x0 + 0.2 + (x1 - 0.2 - x0 - 0.2) * t;
      B.box('steel', x0 + 0.025, 0.91, zz, 0.05, 0.02, 0.02); B.box('steel', x1 - 0.025, 0.91, zz, 0.05, 0.02, 0.02);
      B.box('steel', xx, 0.91, z1 - 0.025, 0.02, 0.02, 0.05);
    }
    // panel on front-right inner wall
    const pnl = canvasTex(128, 320, (c, w, h) => {
      c.fillStyle = '#2a2c2e'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#777'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#ddd'; c.font = 'bold 15px Arial'; c.textAlign = 'center';
      LEVELS.forEach((L, i) => { const col = i % 2, row = ROWS - 1 - Math.floor(i / 2); if (CARD.includes(L)) { c.fillStyle = KEYS.card2.css; c.fillRect(34 + col * 60 - 27, 64 + row * 36 - 22, 57, 33); } c.fillStyle = '#fff'; c.fillText(floorName(L), 34 + col * 60, 64 + row * 36); });
      c.font = '9px Arial'; c.fillText('HAVERLY MUTUAL', w / 2, 20); c.fillText(LIFT_SIGN, w / 2, 32);
      c.fillStyle = '#111'; c.fillRect(30, 296, 68, 12);
    });
    const pm = new THREE.MeshStandardMaterial({ map: pnl, roughness: 0.4, metalness: 0.4 });
    const px = x1 - 0.3, pz = z0 + 0.0; // (clear of the open doors: they slid across the left half of it)
    B.plane(pm, px, 1.25, pz + 0.002, 0.32, 0.8, 0);
    // the card's plate under its slot: the two floors that need it are on the same blue
    B.plane(plateMat('card2', 0.16, 0.15, CARD_SIGN), px, 0.755, pz + 0.004, 0.17, 0.16, 0);
    B.finish(this.car);
    // buttons
    LEVELS.forEach((L, i) => {
      const col = i % 2, row = ROWS - 1 - Math.floor(i / 2);
      const bx = px - 0.16 + (34 + col * 60) / 128 * 0.32 + 0.045, by = 1.25 + 0.4 - (64 + row * 36 - 5) / 320 * 0.8;
      const mat = new THREE.MeshStandardMaterial({ color: 0x8a8c8e, roughness: 0.3, metalness: 0.7, emissive: 0xffb050, emissiveIntensity: 0 });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 14), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(bx, by, pz + 0.008);
      this.car.add(m);
      const btn = { L, mesh: m, mat, lit: 0 };
      this.buttons.push(btn);
      this.items.push({
        pos: () => m.getWorldPosition(new THREE.Vector3()), radius: 0.075, reach: 1.5, noOcclusion: true, verb: () => (btn.L === this.level && !this.moving ? 'Open doors' : `Press ${floorName(btn.L)}`), // (the nearest to the crosshair wins: a thumb needn't be dead on)
        zoneTest: (z) => z && z.kind === 'elev',
        use: () => this.press(btn),
        keyFor: () => (CARD.includes(L) && G.flag('power') ? 'card2' : null),
      });
    });
    // car indicator above door inside
    this.ind = canvasTex(128, 48, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); });
    const im = new THREE.MeshBasicMaterial({ map: this.ind });
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), im);
    ind.position.set(24.5, 2.25, E.z0 + 0.01);
    this.car.add(ind);
    // car doors
    this.cdoors = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.52, 2.1, 0.03), M('steel'));
      p.position.set(24.5 + s * 0.25, 1.05, E.z0 + 0.04);
      p.castShadow = true; p.receiveShadow = true;
      this.car.add(p); this.cdoors.push({ m: p, s });
    }
    this.drawInd('L');
  }
  drawInd(txt) {
    const c = this.ind.userData.canvas.getContext('2d');
    c.fillStyle = '#050505'; c.fillRect(0, 0, 128, 48);
    if (G.flag && G.flag('power')) { c.fillStyle = '#ff5a2a'; c.font = 'bold 34px Courier New'; c.textAlign = 'center'; c.fillText(txt, 64, 36); }
    this.ind.needsUpdate = true;
    for (const l of this.landing.values()) if (l.ind) {
      const cc = l.ind.userData.canvas.getContext('2d');
      cc.fillStyle = '#050505'; cc.fillRect(0, 0, 128, 48);
      if (G.flag('power')) { cc.fillStyle = '#ff5a2a'; cc.font = 'bold 34px Courier New'; cc.textAlign = 'center'; cc.fillText(txt, 64, 36); }
      l.ind.needsUpdate = true;
    }
  }
  addLanding(L, floor) {
    const y = L * 4;
    const grp = new THREE.Group();
    const B = new Builder();
    const z = 13.5 - 0.15;
    // The opening is 1 m (x 24 to 25) and 2.12 m high; the hall's wall face is at z 13.4. The leaves run in
    // a slot 1 cm behind the wall face (z 13.41 to 13.44) and slide into the wall either side, out of sight.
    // frame: two jambs and a header in brushed steel, standing 3 cm proud of the wall
    B.box('steel', 23.93, y, 13.345, 0.14, 2.27, 0.05); B.box('steel', 25.07, y, 13.345, 0.14, 2.27, 0.05);
    B.box('steel', 24.5, y + 2.12, 13.345, 1.28, 0.15, 0.05);
    // the returns: dark steel lining the cut through the wall, so no raw wall edge shows round the leaves
    B.box('steel_dark', 23.985, y, 13.5, 0.03, 2.135, 0.24); B.box('steel_dark', 25.015, y, 13.5, 0.03, 2.135, 0.24);
    B.box('steel_dark', 24.5, y + 2.12, 13.5, 1.06, 0.03, 0.24);
    // sill at the floor: a brushed plate with the leaves' guide groove
    B.box('steel', 24.5, y, 13.39, 1.14, 0.006, 0.16); B.box('black', 24.5, y + 0.0005, 13.425, 1.06, 0.006, 0.008);
    // call panel: a plate with the button set in a bezel
    B.box('steel', 25.56, y + 0.94, 13.385, 0.12, 0.32, 0.03); B.cyl('steel_dark', 25.56, y + 1.1, 13.368, 0.032, 0.032, 0.006, 18, Math.PI / 2);
    // what the HOLD on the sign over the doors means, engraved, over the call button (the switch is by the security desk: recall.js)
    B.box('steel', 25.56, y + 1.36, 13.39, 0.4, 0.27, 0.02); plate(B, ['IF ON HOLD:', 'RELEASE AT', 'LOBBY SECURITY'], 25.56, y + 1.495, 13.378, Math.PI, 0.38, 0.25, { bg: '#5a1510', fg: '#f2ead8', cap: 0.045 });
    B.finish(grp);
    const panels = [];
    for (const s of [-1, 1]) {
      // each leaf fills its half of the opening, a 6 mm seam between them; a dark rubber strip on the meeting edge
      const p = new THREE.Group();
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.494, 2.115, 0.03), M('steel'));
      leaf.position.y = 2.115 / 2; leaf.castShadow = true; leaf.receiveShadow = true; p.add(leaf);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 2.115, 0.032), M('rubber'));
      edge.position.set(-s * 0.243, 2.115 / 2, 0); p.add(edge);
      p.position.set(24.5 + s * 0.25, y, 13.425);
      grp.add(p); panels.push({ m: p, s });
    }
    const cmat = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.3, metalness: 0.6 });
    const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 14), cmat);
    cb.rotation.x = Math.PI / 2; cb.position.set(25.56, y + 1.1, 13.361);
    grp.add(cb);
    const ind = canvasTex(128, 48, (c) => { c.fillStyle = '#050505'; c.fillRect(0, 0, 128, 48); });
    const indm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.11), new THREE.MeshBasicMaterial({ map: ind }));
    indm.rotation.y = Math.PI; indm.position.set(24.5, y + 2.42, 13.398);
    grp.add(indm);
    floor.group.parent ? floor.group.parent.add(grp) : this.scene.add(grp);
    grp.name = 'landing' + L;
    const land = { L, grp, panels, cmat, ind, floor, open: 0 };
    this.landing.set(L, land);
    // collider for closed landing doors
    const self = this;
    floor.grid.dyn.push({
      collide(x, zz, r) {
        if (land.open > 0.8 && self.level === L && !self.moving) return null;
        const res = pushBox(x, zz, r, 24, 13.32, 25, 13.42);
        if (res[0] === x && res[1] === zz) return null;
        const dx = res[0] - x, dz = res[1] - zz;
        return [dx, dz, Math.hypot(dx, dz)];
      },
      blocksSeg(ax, ay, az, bx, by, bz) {
        if (land.open > 0.5 && self.level === L) return false;
        if ((az - 13.4) * (bz - 13.4) > 0) return false;
        const t = (13.4 - az) / (bz - az); const x = ax + (bx - ax) * t, yy = ay + (by - ay) * t;
        return x > 24 && x < 25 && yy < 2.1;
      },
    });
    floor.grid.shaftOpen = (sx, sz) => self.level === L && !self.moving && land.open > 0.8 && sx >= 23 * 5 && sx < 26 * 5;
    this.items.push({
      pos: new THREE.Vector3(25.56, y + 1.1, z - 0.02), radius: 0.13, reach: 1.7, level: L,
      use: () => this.call(L, land),
    });
  }
  // the power's back: called to the lobby and held there, doors open, till the switch in the security room is turned
  recall() { if (held()) { this.openTimer = 1e9; if (this.level !== 0 || this.moving) this.goTo(0); else this.openDoors(); this.drawInd('HOLD'); } }
  released() { this.openTimer = 6; this.drawInd(floorName(this.level)); G.audio && G.audio.play('ding', { pos: { x: 24.5, y: this.y + 2.3, z: 13.4 }, vol: 0.8 }); }
  allowed(L) {
    if (!G.flag('power') || held()) return false;
    if (LEVELS.includes(L) && !CARD.includes(L)) return true;
    if (CARD.includes(L) && G.has('card2')) return true;
    return false;
  }
  call(L, land) {
    const A = G.audio;
    A && A.play('beep', { pos: { x: 25.55, y: L * 4 + 1.1, z: 13.3 }, vol: 0.6 });
    if (!G.flag('power')) { A && A.play('buzz', { pos: { x: 25.55, y: L * 4 + 1.1, z: 13.3 }, dur: 0.05, vol: 0.2 }); return; }
    if (held()) { A && A.play('deny', { pos: { x: 25.55, y: L * 4 + 1.1, z: 13.3 }, vol: 0.6 }); if (this.onHeld) this.onHeld(L); return; }
    land.cmat.emissiveIntensity = 1.5;
    if (this.level === L && !this.moving) { this.openDoors(); return; }
    this.goTo(L);
  }
  press(btn) {
    const A = G.audio;
    const p = this.car.position;
    A && A.play('beep', { pos: { x: E.x1 - 0.3, y: this.y + 1.2, z: E.z0 + 0.1 }, vol: 0.5 });
    if (!G.flag('power')) return;
    if (!this.allowed(btn.L)) {
      btn.flash = 0.6; if (held() && this.onHeld) this.onHeld(this.level);
      A && A.play('deny', { pos: { x: E.x1 - 0.3, y: this.y + 1.2, z: E.z0 + 0.1 }, vol: 0.7 });
      return;
    }
    if (btn.L === this.level && !this.moving) { this.openDoors(); return; }
    btn.lit = 1;
    this.goTo(btn.L);
  }
  goTo(L) {
    this.target = L;
    if (this.state === 'open' || this.state === 'opening') { this.state = 'closing'; G.audio && G.audio.play('elevDoor', { pos: { x: 24.5, y: this.y + 1, z: 13.6 }, vol: 0.8 }); }
    else if (this.state === 'idle') this.startMove();
  }
  openDoors() {
    if (this.state === 'open' || this.state === 'opening') { this.openTimer = 6; return; }
    this.state = 'opening';
    G.audio && G.audio.play('ding', { pos: { x: 24.5, y: this.y + 2.3, z: 13.4 }, vol: 0.6 });
    G.audio && G.audio.play('elevDoor', { pos: { x: 24.5, y: this.y + 1, z: 13.6 }, vol: 0.8, delay: 0.3 });
    G.noise(24.5, this.y, 13.4, 10, 'elevator');
  }
  startMove() {
    this.state = 'moving'; this.moving = true;
    this.from = this.y; this.to = this.target * 4;
    this.dur = Math.max(2.5, Math.abs(this.to - this.from) / 3.6 + 1.6);
    this.mt = 0;
    if (!this.motor && G.audio) this.motor = G.audio.loop('motor', { x: 24.5, y: this.y, z: 15.5 }, 0.0);
    this.motor && this.motor.set(0.25, 0.5);
  }
  playerInside(p) {
    return p.x > E.x0 && p.x < E.x1 && p.z > E.z0 && p.z < E.z1;
  }
  update(dt) {
    const doorSpeed = 1 / 1.4;
    const L = this.level;
    const land = this.landing.get(L);
    if (this.state === 'opening') {
      this.doorT = Math.min(1, this.doorT + dt * doorSpeed);
      if (this.doorT >= 1) { this.state = 'open'; this.openTimer = 7; }
    } else if (this.state === 'open') {
      const p = G.player.pos;
      const inDoor = Math.abs(p.x - 24.5) < 0.8 && p.z > 12.6 && p.z < 14.3 && Math.abs(p.y - this.y) < 1;
      if (!inDoor && !held()) this.openTimer -= dt;
      if (this.openTimer <= 0 || (this.target !== null && this.target !== L)) { this.state = 'closing'; G.audio && G.audio.play('elevDoor', { pos: { x: 24.5, y: this.y + 1, z: 13.6 }, vol: 0.8 }); }
    } else if (this.state === 'closing') {
      const p = G.player.pos;
      const inDoor = Math.abs(p.x - 24.5) < 0.6 && p.z > 13.0 && p.z < 14.1 && Math.abs(p.y - this.y) < 1;
      if (inDoor) { this.state = 'opening'; }
      else {
        this.doorT = Math.max(0, this.doorT - dt * doorSpeed);
        if (this.doorT <= 0) { this.state = 'idle'; if (this.target !== null && this.target !== L) this.startMove(); else this.target = null; }
      }
    } else if (this.state === 'moving') {
      this.mt += dt;
      const t = clamp(this.mt / this.dur, 0, 1);
      this.y = this.from + (this.to - this.from) * easeInOut(t);
      const lv = Math.round(this.y / 4);
      if (lv !== this.shownLevel) { this.shownLevel = lv; this.drawInd(held() ? 'HOLD' : floorName(lv)); }
      if (t >= 1) {
        this.y = this.to; this.level = this.target; this.moving = false; this.target = null;
        for (const b of this.buttons) if (b.L === this.level) b.lit = 0;
        const ld = this.landing.get(this.level); if (ld) ld.cmat.emissiveIntensity = 0;
        this.motor && this.motor.set(0, 0.3);
        this.state = 'idle';
        this.openDoors();
        if (this.onArrive) this.onArrive(this.level);
      }
    }
    if (this.motor) this.motor.move({ x: 24.5, y: this.y + 1, z: 15.5 });
    // animate doors
    const o = easeInOut(this.doorT);
    for (const d of this.cdoors) d.m.position.x = 24.5 + d.s * (0.25 + o * 0.47);
    for (const [lv, ld] of this.landing) {
      const op = lv === this.level && !this.moving ? o : 0;
      ld.open = op;
      // prised a little way apart from inside the shaft (or the hall) by something that came through
      const pr = Math.max(op, (ld.pry || 0) * 0.42);
      for (const d of ld.panels) d.m.position.x = 24.5 + d.s * (0.25 + pr * 0.47);
    }
    this.car.position.y = this.y;
    this.fixture.pos.set(24.5, this.y + 2.2, 15.5);
    for (const b of this.buttons) {
      if (b.flash > 0) { b.flash -= dt; b.mat.emissiveIntensity = Math.sin(b.flash * 30) > 0 ? 1.2 : 0; }
      else b.mat.emissiveIntensity = b.lit ? 1.4 : 0;
    }
  }
  // zone
  ground() { return this.y; }
  collide(x, z, r) {
    const open = this.doorT > 0.8 && !this.moving;
    x = clamp(x, E.x0 + r, E.x1 - r);
    if (!(open && x > 24 + r * 0.6 && x < 25 - r * 0.6)) z = Math.max(z, E.z0 + r);
    else if (z < E.z0 + r) x = clamp(x, 24 + r * 0.9, 25 - r * 0.9);
    z = Math.min(z, E.z1 - r);
    return [x, z];
  }
}
