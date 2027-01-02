import { held } from '../levels/recall.js';
import { LIFT as LEVELS, CARD, LIFT_SIGN, CARD_SIGN } from './tower.js';
import * as THREE from 'three';
import { KEYS, plateMat } from '../game/keycolors.js';
import { Builder } from './builder.js';
import { ELEV as E } from './mapdraw.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex } from '../render/textures.js';
import { G, floorName } from '../game/state.js';
import { plate } from '../game/things.js';
import { clamp, mulberry32 } from '../util.js';
import { pushBox } from './stair.js';
import { K, SUB } from './grid.js';


// the leaves: brushed steel gone dull, rust eating in from the edges and up from the track, run down from the top, and long scores where
// they've rubbed along. One sheet to a leaf
const rustAt = (c, r, x, y, s, a) => { for (let i = 0; i < 16; i++) { const d = Math.pow(r(), 1.7) * s, t = r() * 6.3; c.fillStyle = `rgba(${84 + r() * 42 | 0},${56 + r() * 26 | 0},${30 + r() * 14 | 0},${a * (0.25 + r() * 0.6)})`; c.beginPath(); c.ellipse(x + Math.cos(t) * d, y + Math.sin(t) * d, 0.8 + r() * s * 0.16, 0.8 + r() * s * 0.13, r() * 3, 0, 7); c.fill(); } };
defineMat('lift_leaf', () => {
  const t = canvasTex(512, 1024, (c, w, h) => {
    const r = mulberry32(411); c.fillStyle = '#6f7270'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { c.fillStyle = `rgba(${r() < 0.5 ? '40,42,44' : '190,194,196'},${0.03 + r() * 0.07})`; c.fillRect(0, y, w, 1); }
    for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(${r() < 0.7 ? '50,44,36' : '170,172,168'},${0.02 + r() * 0.05})`; c.beginPath(); c.ellipse(r() * w, r() * h, 20 + r() * 90, 14 + r() * 60, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 90; i++) { const x = r() * w, l = 80 + Math.pow(r(), 1.5) * 760, g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(104,62,32,${0.2 + r() * 0.42})`); g.addColorStop(1, 'rgba(104,62,32,0)'); c.fillStyle = g; c.fillRect(x, 0, 1.5 + r() * 7, l); }
    // up from the track
    { const g = c.createLinearGradient(0, h, 0, h - 210); g.addColorStop(0, 'rgba(70,50,31,0.85)'); g.addColorStop(0.35, 'rgba(88,64,38,0.45)'); g.addColorStop(1, 'rgba(88,64,38,0)'); c.fillStyle = g; c.fillRect(0, h - 210, w, 210); }
    for (let i = 0; i < 170; i++) rustAt(c, r, r() * w, h - Math.pow(r(), 1.9) * 380, 12 + r() * 40, 0.85);
    for (let i = 0; i < 260; i++) { const e = Math.pow(r(), 2.4) * 80; rustAt(c, r, r() < 0.5 ? e : w - e, r() * h, 6 + r() * 20, 0.75); }
    for (let i = 0; i < 60; i++) rustAt(c, r, r() * w, r() * h, 8 + r() * 34, 0.65);
    for (let i = 0; i < 34; i++) rustAt(c, r, r() * w, r() * 40, 8 + r() * 18, 0.7);
    // scored, the way they go
    for (let i = 0; i < 44; i++) { const y = (r() < 0.6 ? 0.72 + r() * 0.26 : r()) * h, x = r() * w, l = 40 + r() * 340; c.strokeStyle = r() < 0.55 ? `rgba(200,204,206,${0.15 + r() * 0.3})` : `rgba(28,22,18,${0.2 + r() * 0.35})`; c.lineWidth = 0.7 + r() * 1.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 5); c.stroke(); }
  });
  return new THREE.MeshStandardMaterial({ map: t, color: 0xbcb8b2, roughness: 0.66, metalness: 0.4 });
});
// the track they run in: a plate brown with it, worn bright where feet go
defineMat('lift_sill', () => {
  const t = canvasTex(512, 128, (c, w, h) => {
    const r = mulberry32(97); c.fillStyle = '#5c5148'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) rustAt(c, r, r() * w, r() * h, 8 + r() * 30, 0.8);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(168,170,168,${0.05 + r() * 0.12})`; c.beginPath(); c.ellipse(w * (0.25 + r() * 0.5), r() * h, 10 + r() * 60, 3 + r() * 9, 0, 0, 7); c.fill(); }
    for (const y of [20, 42, 64, 86, 108]) { c.fillStyle = 'rgba(14,11,9,0.75)'; c.fillRect(0, y, w, 3); c.fillStyle = 'rgba(190,176,160,0.16)'; c.fillRect(0, y + 3, w, 1.5); }
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.35 });
});

const ROWS = Math.ceil(LEVELS.length / 2); // of buttons

// ---------- how it's put together, from the hall in (z) ----------
//   13.40 to 13.60  the hall's wall, cut through: the opening, its steel lining, and you can stand in it
//   13.615 to 13.655 the landing's two leaves, behind that wall. They slide along the back of it, into the hoistway's own wall
//   13.70 to 13.74  the car's two leaves, across its front the same way
//   13.76 to 13.85  the car's front wall, cut the same; then the car
// A leaf is a little wider and taller than its half of the opening, so there's never a crack round it, and open it's all the way out of sight
const X = E.doorX, HW = E.half, DH = E.H, LAP = 0.02, LEAF = HW + LAP, TRAVEL = HW + LAP;
const CALL = X + HW + 0.32; // the call button
const Z_LAND = 13.635, Z_CAR = 13.72, Z_FRONT = 13.76;
// ---------- how it moves ----------
const DOOR_A = 0.9;
// The doors, old and rusted on their tracks: they don't glide. Shutting, they set off, catch on the rust and strain at it, shaking, tear
// loose, catch again, then drag themselves the last third, and drop home. Opening, they're stuck shut for a moment first. Two seconds to open
// and four to shut, all told, whatever they do on the way. (all in shares of their way, or of it a second)
// where they catch, for how long (s); and how fast they go, from there on down
const TUG = 0.07; // (the last third goes in tugs, each so long)
const SHUTS = { catches: [[0.72, 0.34], [0.38, 0.5]], speed: (d) => (d > 0.72 ? 0.62 : d > 0.38 ? 0.5 : d > 0.1 ? 0.075 + 0.21 * Math.abs(Math.sin((0.38 - d) / TUG * Math.PI)) : 0.36) };
const OPENS = { catches: [[0.05, 0.26]], speed: (d) => (d < 0.05 ? 0.3 : 0.84) };
const DWELL = 5, AGAIN = 2.5, SOON = 0.5;         // s stood open: as it gets there or is called, after something was in the way, once it's told to shut
const PRISED = 0.62;                                // how far it forces the landing's doors (a share of their way)
const SPEED = 1.5, GETGO = 1.7, REST = 0.45;      // the car: m/s, s to get up to it (and to stop), and a moment with the doors shut before it goes
// how far along a trip of d metres it is, t seconds in: gently up to speed, along, and gently to a stop
const tripT = (d) => (d >= SPEED * GETGO ? d / SPEED + GETGO : 2 * d / (SPEED * 1) );
function tripAt(d, t) {
  const T = tripT(d), ta = d >= SPEED * GETGO ? GETGO : T / 2, v = d / (T - ta), ramp = (u) => v * ta * (u * u * u - u * u * u * u / 2);
  if (t <= 0) return 0; if (t >= T) return d;
  return t < ta ? ramp(t / ta) : t > T - ta ? d - ramp((T - t) / ta) : v * ta / 2 + v * (t - ta);
}

// with no power a button is a bit of plastic on a spring: it clicks, and that's all it does
const dead = (pos) => { if (G.flag('power')) return false; G.audio && G.audio.play('keyclick', { pos, vol: 0.7 }); return true; };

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
    this.calls = new Set(); // the floors it's wanted at
    this.dir = 1; this.doorV = 0; this.rest = 0; this.dwell = DWELL; this.soon = false;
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
    // front wall with its opening, and the sill. The doors run across the outside of it
    const fz = (Z_FRONT + z0) / 2, ft = z0 - Z_FRONT, l = X - HW, r = X + HW;
    B.box('steel', (x0 - 0.06 + l) / 2, 0, fz, l - x0 + 0.06, H, ft);
    B.box('steel', (r + x1 + 0.06) / 2, 0, fz, x1 + 0.06 - r, H, ft);
    B.box('steel', X, DH, fz, HW * 2, H - DH, ft);
    B.box('lift_sill', X, -0.1, (13.68 + z0) / 2, HW * 2 + 0.1, 0.1, z0 - 13.68); B.box('black', X, 0.0002, Z_CAR, HW * 2, 0.003, 0.012);
    // the far ends and the top of the slot they run in: dark, like the hoistway
    for (const x of [x0 - 0.055, x1 + 0.055]) B.box('black', x, 0, 13.72, 0.01, H, 0.08);
    B.box('black', X, DH + 0.06, 13.72, x1 - x0 + 0.1, 0.01, 0.08);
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
    const DY = 64 + ROWS * 36 + 26, DX = 34, DR = 0.032; // (the two door buttons' row; the first column; how big a button is)
    const pnl = canvasTex(512, 1280, (c, w, h) => { c.scale(4, 4); w = 128; h = 320;
      c.fillStyle = '#2a2c2e'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#777'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#ddd'; c.font = 'bold 15px Arial'; c.textAlign = 'center';
      // a dark ring round each button (which floor it is, or what it does, is on its own face), on blue where it wants the card
      const ring = (x, y) => { c.fillStyle = '#0c0d0e'; c.beginPath(); c.arc(x, y, DR / 0.0025 + 2, 0, 7); c.fill(); };
      LEVELS.forEach((L, i) => { const x = DX + (i % 2) * 60, y = 64 + (ROWS - 1 - Math.floor(i / 2)) * 36 - 5; if (CARD.includes(L)) { c.fillStyle = KEYS.card2.css; c.fillRect(x - 22, y - 17.5, 44, 35); } ring(x, y); });
      for (let i = 0; i < 2; i++) ring(DX + i * 60, DY - 5); c.fillStyle = '#fff';
      c.font = '9px Arial'; c.fillText('HAVERLY MUTUAL', w / 2, 20); c.fillText(LIFT_SIGN, w / 2, 32);
      c.fillStyle = '#111'; c.fillRect(30, 296, 68, 12);
    });
    const pm = new THREE.MeshStandardMaterial({ map: pnl, roughness: 0.4, metalness: 0.4 });
    const px = x1 - 0.42, pz = z0 + 0.0;
    B.plane(pm, px, 1.25, pz + 0.002, 0.32, 0.8, 0);
    // the card's plate under its slot: the two floors that need it are on the same blue
    B.plane(plateMat('card2', 0.16, 0.15, CARD_SIGN), px, 0.755, pz + 0.004, 0.17, 0.16, 0);
    B.finish(this.car);
    // buttons, with what each is for cut dark into its face, so it goes in with it. Lit, the face glows round it
    const knob = (col, cy, draw) => {
      const bx = px - 0.16 + (DX + col * 60) / 128 * 0.32, by = 1.25 + 0.4 - (cy - 5) / 320 * 0.8;
      const face = canvasTex(256, 256, (c, w) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.fillStyle = '#08080a'; c.translate(128, 128); draw(c); });
      const mat = new THREE.MeshLambertMaterial({ color: 0x77797b, map: face, emissive: 0xffb050, emissiveMap: face, emissiveIntensity: 0 });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(DR, DR, 0.012, 28, 1, true), mat), cap = new THREE.Mesh(new THREE.CircleGeometry(DR, 28), mat);
      cap.rotation.x = -Math.PI / 2; cap.position.y = 0.006; m.add(cap);
      m.rotation.x = Math.PI / 2;
      m.position.set(bx, by, pz + 0.008);
      this.car.add(m);
      return { m, mat };
    };
    const inCar = (z) => z && z.kind === 'elev';
    LEVELS.forEach((L, i) => {
      const { m, mat } = knob(i % 2, 64 + (ROWS - 1 - Math.floor(i / 2)) * 36, (c) => { c.font = 'bold 136px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(floorName(L), 0, 8); }), btn = { L, mesh: m, mat, lit: 0 };
      this.buttons.push(btn);
      this.items.push({
        pos: () => m.getWorldPosition(new THREE.Vector3()), radius: 0.075, reach: 1.5, noOcclusion: true, verb: () => `Press ${floorName(btn.L)}`, // (the nearest to the crosshair wins: a thumb needn't be dead on)
        zoneTest: inCar, hlObj: m,
        use: () => this.press(btn),
        keyFor: () => (CARD.includes(L) && G.flag('power') ? 'card2' : null),
      });
    });
    // doors open, doors shut
    this.dbtns = [true, false].map((open, i) => {
      // a bar down the middle and an arrowhead either side, pointing out (open) or in (shut)
      const sign = (c) => {
        c.fillRect(-7, -72, 14, 144);
        for (const k of [-1, 1]) { const tip = k * (open ? 100 : 22), base = k * (open ? 26 : 92); c.beginPath(); c.moveTo(tip, 0); c.lineTo(base, -52); c.lineTo(base, 52); c.fill(); }
      };
      const { m, mat } = knob(i, DY, sign), b = { open, mesh: m, mat, lit: 0 };
      this.items.push({ pos: () => m.getWorldPosition(new THREE.Vector3()), radius: 0.075, reach: 1.5, noOcclusion: true, verb: open ? 'Open doors' : 'Close doors', zoneTest: inCar, hlObj: m, use: () => this.pressDoor(b) });
      return b;
    });
    // car indicator above door inside
    this.ind = canvasTex(128, 48, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); });
    const im = new THREE.MeshBasicMaterial({ map: this.ind });
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), im);
    ind.position.set(X, 2.25, E.z0 + 0.01);
    this.car.add(ind);
    // car doors
    this.cdoors = [-1, 1].map((k) => this.leaf(k, 0, Z_CAR, this.car));
    this.drawInd('L');
  }
  // one leaf of a pair, k: -1 the west one, 1 the east one. The two meet in a strip of dark rubber
  leaf(k, y, z, into) {
    const m = new THREE.Group(), h = DH + LAP * 2, p = new THREE.Mesh(new THREE.BoxGeometry(LEAF - 0.003, h, 0.04), M('lift_leaf'));
    p.position.y = h / 2 + 0.004; p.castShadow = p.receiveShadow = true; m.add(p);
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.008, h, 0.042), M('rubber')); e.position.set(-k * (LEAF / 2 - 0.004), h / 2 + 0.004, 0); m.add(e);
    m.position.set(X + k * LEAF / 2, y, z); into.add(m); return { m, s: k };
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
    // frame: two jambs and a header in brushed steel, standing 3 cm proud of the wall
    B.box('steel', X - HW - 0.07, y, 13.385, 0.14, DH + 0.15, 0.05); B.box('steel', X + HW + 0.07, y, 13.385, 0.14, DH + 0.15, 0.05);
    B.box('steel', X, y + DH - 0.012, 13.385, HW * 2, 0.162, 0.05);
    // the returns: dark steel lining the cut through the wall. The leaves go in behind them
    B.box('steel_dark', X - HW + 0.006, y, 13.485, 0.012, DH, 0.232); B.box('steel_dark', X + HW - 0.006, y, 13.485, 0.012, DH, 0.232);
    B.box('steel_dark', X, y + DH - 0.012, 13.485, HW * 2, 0.012, 0.232);
    // sill at the floor: a brushed plate with the leaves' guide groove
    B.box('lift_sill', X, y, 13.52, HW * 2, 0.005, 0.31); B.box('black', X, y + 0.0005, Z_LAND, HW * 2, 0.006, 0.008);
    // the slot behind the wall that the leaves go into: dark at its ends and over the top
    for (const q of [X - 1.885, X + 1.885]) B.box('black', q, y, 13.64, 0.01, DH + 0.2, 0.08);
    B.box('black', X, y + DH + 0.07, 13.64, 3.76, 0.01, 0.08);
    // call panel: a plate with the button set in a bezel
    B.box('steel', CALL, y + 0.94, 13.385, 0.12, 0.32, 0.03); B.cyl('steel_dark', CALL, y + 1.1, 13.368, 0.032, 0.032, 0.006, 18, Math.PI / 2);
    B.finish(grp);
    const panels = [-1, 1].map((k) => this.leaf(k, y, Z_LAND, grp));
    const cmat = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.3, metalness: 0.6 });
    const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 14), cmat);
    cb.rotation.x = Math.PI / 2; cb.position.set(CALL, y + 1.1, 13.361);
    grp.add(cb);
    const ind = canvasTex(128, 48, (c) => { c.fillStyle = '#050505'; c.fillRect(0, 0, 128, 48); });
    const indm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.11), new THREE.MeshBasicMaterial({ map: ind }));
    indm.rotation.y = Math.PI; indm.position.set(X, y + 2.42, 13.398);
    grp.add(indm);
    floor.group.parent ? floor.group.parent.add(grp) : this.scene.add(grp);
    grp.name = 'landing' + L;
    const land = { L, grp, panels, cmat, ind, floor, open: 0 };
    this.landing.set(L, land);
    // the leaves are solid, as far across as they are, and so is the wall they go into. (gap: half of what's open between them)
    const self = this, gap = () => (self.level === L && !self.moving ? self.gap() : 0);
    floor.grid.dyn.push({
      collide(x, zz, r) {
        if (zz < 13.6 - r || zz > 14.4 || x < X - 2 || x > X + 2) return null;
        const h = gap(); let a = x, c = zz;
        if (h < r) [a, c] = pushBox(a, c, r, X - 2, 13.61, X + 2, 14.4);
        else { [a, c] = pushBox(a, c, r, X - 2, 13.61, X - h, 14.4); [a, c] = pushBox(a, c, r, X + h, 13.61, X + 2, 14.4); }
        const dx = a - x, dz = c - zz, d = Math.hypot(dx, dz);
        return d > 1e-6 ? [dx, dz, d] : null;
      },
      blocksSeg(ax, ay, az, bx, by, bz) {
        if ((az - Z_LAND) * (bz - Z_LAND) > 0) return false;
        const t = (Z_LAND - az) / (bz - az), x = ax + (bx - ax) * t, yy = ay + (by - ay) * t;
        return Math.abs(x - X) < HW && Math.abs(x - X) >= gap() && yy < DH;
      },
      raycast(ox, oy, oz, dx, dy, dz, maxT) {
        if (!dz) return null; const t = (Z_LAND - 0.02 * Math.sign(dz) - oz) / dz; if (!(t > 1e-4 && t < maxT)) return null;
        const x = Math.abs(ox + dx * t - X), yy = oy + dy * t;
        return x < HW && x >= gap() && yy > 0 && yy < DH ? { t, nx: 0, ny: 0, nz: -Math.sign(dz) } : null;
      },
    });
    floor.grid.shaftOpen = (sx, sz) => self.level === L && !self.moving && self.doorT > 0.1 && sx >= 23 * 5 && sx < 26 * 5;
    this.items.push({
      pos: new THREE.Vector3(CALL, y + 1.1, 13.33), radius: 0.13, reach: 1.7, level: L, hlObj: cb,
      use: () => this.call(L, land),
    });
  }
  // half of what's open between the leaves
  gap() { return this.moving ? 0 : Math.max(0, HW * Math.min(1, this.doorT * TRAVEL / HW)); }
  // the power's back: called to the lobby and held there, doors open, till the switch in the security room is turned
  recall() { if (held()) { this.calls.clear(); if (this.level !== 0 || this.moving) this.goTo(0); else this.openDoors(); this.drawInd('HOLD'); } }
  released() { this.openTimer = DWELL; this.drawInd(floorName(this.level)); G.audio && G.audio.play('ding', { pos: { x: X, y: this.y + 2.3, z: 13.4 }, vol: 0.8 }); }
  allowed(L) {
    if (!G.flag('power') || held()) return false;
    if (LEVELS.includes(L) && !CARD.includes(L)) return true;
    if (CARD.includes(L) && G.has('card2')) return true;
    return false;
  }
  call(L, land) {
    const A = G.audio, pos = { x: CALL, y: L * 4 + 1.1, z: 13.3 };
    if (dead(pos)) { if (this.onDead) this.onDead(); return; }
    A && A.play('beep', { pos, vol: 0.6 });
    if (held()) { A && A.play('deny', { pos, vol: 0.6 }); if (this.onHeld) this.onHeld(L); return; }
    if (this.level === L && !this.moving) { this.openDoors(); return; }
    land.cmat.emissiveIntensity = 1.5;
    this.goTo(L);
  }
  press(btn) {
    const A = G.audio, pos = { x: E.x1 - 0.42, y: this.y + 1.2, z: E.z0 + 0.1 }; btn.in = 0.22;
    if (dead(pos)) return;
    A && A.play('beep', { pos, vol: 0.5 });
    if (!this.allowed(btn.L)) {
      btn.flash = 0.6; if (held()) { if (this.onHeld) this.onHeld(this.level); } else if (this.onBadge) this.onBadge();
      A && A.play('deny', { pos, vol: 0.7 });
      return;
    }
    if (btn.L === this.level && !this.moving) { this.openDoors(); return; }
    btn.lit = 1;
    this.goTo(btn.L);
  }
  // the two door buttons. Open: back they come, or they stand open a while longer. Shut: it stops waiting, that's all. They go no faster for it
  pressDoor(b) {
    const pos = { x: E.x1 - 0.42, y: this.y + 1, z: E.z0 + 0.1 }; b.in = 0.22; if (dead(pos)) return;
    G.audio && G.audio.play('beep', { pos, vol: 0.4 });
    b.lit = 0.4; if (this.moving) return;
    if (b.open) this.openDoors(); else if (!held()) { this.soon = true; this.openTimer = Math.min(this.openTimer, SOON); }
  }
  // wanted at L. Anything it has already been asked for it does too, on the way or afterwards, as they all do
  goTo(L) { if (!this.moving && L === this.level) { this.openDoors(); return; } this.calls.add(L); }
  next() {
    if (!this.calls.size) return null; const C = [...this.calls], on = C.filter((L) => (L - this.level) * this.dir > 0), l = on.length ? on : C;
    return l.reduce((a, b) => (Math.abs(b - this.level) < Math.abs(a - this.level) ? b : a));
  }
  openDoors(dwell = DWELL) {
    if (this.moving) return; this.soon = false; this.dwell = dwell;
    if (this.state === 'open') { this.openTimer = Math.max(this.openTimer, dwell); return; }
    if (this.state === 'opening') return;
    const from = this.doorT; this.state = 'opening';
    if (from < 0.02) { G.audio && G.audio.play('ding', { pos: { x: X, y: this.y + 2.3, z: 13.4 }, vol: 0.6 }); G.noise(X, this.y, 13.4, 10, 'elevator'); }
    G.audio && G.audio.play('elevDoor', { pos: { x: X, y: this.y + 1, z: 13.65 }, vol: 0.8 });
  }
  startMove() {
    if (this.target === null) return;
    this.state = 'moving'; this.moving = true; this.doorV = 0;
    this.from = this.y; this.to = this.target * 4; this.dir = Math.sign(this.to - this.from) || this.dir;
    this.dur = tripT(Math.abs(this.to - this.from));
    this.mt = 0;
    if (!this.motor && G.audio) this.motor = G.audio.loop('motor', { x: X, y: this.y, z: 15.5 }, 0.0);
  }
  playerInside(p) {
    return p.x > E.x0 && p.x < E.x1 && p.z > E.z0 && p.z < E.z1;
  }
  // everybody with a body, and how big round
  bodies() {
    const out = [], p = G.player, pa = G.partner, mo = G.monster;
    if (p && p.pos && G.state !== 'title') out.push({ b: p, r: p.r });
    if (pa && pa.enabled && pa.pos) out.push({ b: pa, r: pa.r || 0.3 });
    if (mo && mo.active && mo.spawned !== false) out.push({ b: mo, r: 0.45, mo: true });
    return out;
  }
  // stood in this car (or in its doorway, at this floor)
  aboard() { return this.bodies().filter(({ b }) => this.playerInside(b.pos) && Math.abs(b.pos.y - this.y) < 1).map((q) => q.b); }
  // is there somebody where the doors go? (the light curtain between the two pairs of them: it sees whatever's in it, whoever it is)
  blocked() {
    for (const { b, r, mo } of this.bodies()) if (mo && !this.climber() && this.playerInside(b.pos) && Math.abs(b.pos.y - this.y) < 1 || Math.abs(b.pos.y - this.y) < 1 && Math.abs(b.pos.x - X) < HW + r * 0.5 && b.pos.z > 13.6 - r * 0.9 && b.pos.z < 13.78 + r * 0.9) return b;
    return null;
  }
  // in the hoistway, on its own: the car stays where it is till it's out again (it would go through it)
  climber() { const mo = G.monster; return !!(mo && mo.active && mo.brain && mo.brain.where === 'shaft'); }
  // the landing's doors, prised: with it in them they stay that far apart, and they slide to behind it, no faster than a door does
  prise(dt) {
    const mo = G.monster;
    for (const [lv, ld] of this.landing) {
      let to = ld.pry || 0; if (!to && !ld.pried) continue;
      if (ld.pried > 0.05 && mo && mo.active && Math.abs(mo.pos.y - lv * 4) < 1.5 && Math.abs(mo.pos.x - X) < 1.3 && mo.pos.z > 13 && mo.pos.z < 14.3) to = 1;
      ld.pried = to > (ld.pried || 0) ? Math.min(to, (ld.pried || 0) + dt / 0.9) : Math.max(to, ld.pried - dt / 1.1);
    }
  }
  // the leaves, pushed along towards where they're going (see SHUTS, OPENS)
  drive(to, dt) {
    const S = to ? OPENS : SHUTS, dir = to ? 1 : -1, sound = (n, o) => G.audio && G.audio.play(n, { pos: { x: X, y: this.y + (n === 'liftDrag' ? 0.3 : 1.9), z: 13.65 }, ref: 2.6, ...o });
    if (this.way !== dir) { // (just set off this way: what's still ahead of them to catch on, never in quite the same place twice)
      this.way = dir; this.stuck = 0; const j = (Math.random() - 0.5) * 0.12; this.ahead = S.catches.map(([at, t], i) => [at + (i ? 1 : -1) * (to ? 0 : j * 0.4), t + (i ? j : -j)]).filter(([at]) => (at - this.doorT) * dir > 0.02);
    }
    if (this.stuck > 0) {
      // held, and the motor pulling: it shakes harder till it lets go
      this.stuck -= dt; this.doorV = 0; this.shake = 0.0025 + 0.0065 * (1 - Math.max(0, this.stuck) / this.hold);
      if (this.stuck <= 0) { this.doorV = dir * (to ? 0.3 : 0.24); this.shake = 0.009; sound('liftFree', { vol: 1.3 }); }
      return false;
    }
    const d = to - this.doorT, v = dir * Math.min(S.speed(this.doorT), Math.sqrt(2 * DOOR_A * 0.75 * Math.abs(d)) + 0.04), a = DOOR_A * 2.6 * dt;
    this.doorV += clamp(v - this.doorV, -a, a); this.doorT = clamp(this.doorT + this.doorV * dt, 0, 1);
    const n = this.ahead[0]; if (n && (this.doorT - n[0]) * dir >= 0) { this.ahead.shift(); this.doorT = n[0]; this.doorV = 0; this.stuck = this.hold = n[1]; this.shake = 0.007; sound('liftStick', { vol: 1.7, dur: n[1] }); return false; }
    // (dragging: a tremble all the way, and a groan to each tug)
    const slow = !to && this.doorT < 0.38 && this.doorT > 0.1; if (slow) { const q = Math.floor((0.38 - this.doorT) / TUG + 0.25); if (q !== this.tug) { this.tug = q; sound('liftDrag', { vol: 1.5 - q * 0.15, dur: 0.34 }); } } else this.tug = -1; this.shake = Math.max(slow ? 0.0022 : 0.0006, (this.shake || 0) - dt * 0.05);
    if (Math.abs(to - this.doorT) < 0.002) { this.doorT = to; this.doorV = 0; this.shake = to ? 0.003 : 0.0045; return true; }
    return false;
  }
  update(dt) {
    this.prise(dt);
    const A = G.audio, at = { x: X, y: this.y + 1, z: 13.65 };
    if (this.target === undefined) this.target = null;
    if (held() && this.state === 'idle' && !this.moving && this.level === 0) this.openDoors();
    if (this.state === 'opening') {
      if (this.drive(1, dt)) { this.state = 'open'; this.openTimer = this.soon ? SOON : this.dwell; }
    } else if (this.state === 'open') {
      if (held()) this.openTimer = DWELL;
      else if (this.blocked()) this.openTimer = Math.max(this.openTimer, this.soon ? SOON : 1.5);
      else this.openTimer -= dt;
      if (this.openTimer <= 0) { this.state = 'closing'; this.soon = false; A && A.play('elevDoor', { pos: at, vol: 0.8 }); }
    } else if (this.state === 'closing') {
      if (held() || this.blocked()) this.openDoors(AGAIN);
      else if (this.drive(0, dt)) { this.state = 'idle'; this.rest = REST; A && A.play('elevShut', { pos: at, vol: 1, ref: 2.2 }); }
    } else if (this.state === 'moving') {
      this.mt += dt;
      const D = Math.abs(this.to - this.from), t = this.mt * tripT(D) / (this.dur || 1); // (dur: a run saved on the old, quicker lift finishes its trip)
      this.y = this.from + Math.sign(this.to - this.from) * tripAt(D, t);
      const lv = Math.round(this.y / 4);
      if (lv !== this.shownLevel) { this.shownLevel = lv; this.drawInd(held() ? 'HOLD' : floorName(lv)); }
      if (t >= tripT(D)) {
        this.y = this.to; this.level = Math.round(this.to / 4); this.moving = false; this.target = null; this.calls.delete(this.level);
        for (const b of this.buttons) if (b.L === this.level) b.lit = 0;
        const ld = this.landing.get(this.level); if (ld) ld.cmat.emissiveIntensity = 0;
        this.state = 'idle';
        this.openDoors();
        if (this.onArrive) this.onArrive(this.level);
      }
    } else {
      this.rest -= dt; if (this.calls.size && this.rest <= 0 && !this.climber()) { this.target = this.next(); this.calls.delete(this.target); this.startMove(); }
    }
    // the motor as hard as it's working, and the rollers as fast as the doors go
    const v = this.moving ? Math.abs(this.y - (this.y0 ?? this.y)) / Math.max(dt, 1e-3) / SPEED : 0; this.y0 = this.y;
    if (this.motor) { this.motor.move({ x: X, y: this.y + 1, z: 15.5 }); const w = this.moving ? 0.1 + 0.15 * Math.min(1, v) : 0; if (w !== this.motorW) { this.motorW = w; this.motor.set(w, 0.15); } }
    if (this.state !== 'opening' && this.state !== 'closing') { this.way = 0; this.stuck = 0; if (this.shake) this.shake = Math.max(0, this.shake - dt * 0.03); }
    this.shakeT = (this.shakeT || 0) + dt; { const k = this.stuck > 0 ? 0.0065 : this.shake > 0.002 ? 0.003 : 0; this.rack = (this.rack || 0) + (k * (this.way || 1) - (this.rack || 0)) * Math.min(1, dt * (this.stuck > 0 ? 14 : 7)); }
    const dv = Math.round(Math.abs(this.doorV) / 0.5 * 20) / 20;
    if (dv && !this.rollers && A) this.rollers = A.loop('liftDoors', at, 0);
    if (this.rollers) { this.rollers.move(at); if (dv !== this.rollV) { this.rollV = dv; this.rollers.set(Math.min(1, dv) * 0.5, 0.06); } }
    this.pose();
    for (const b of [...this.buttons, ...this.dbtns]) {
      if (b.flash > 0) { b.flash -= dt; b.mat.emissiveIntensity = Math.sin(b.flash * 30) > 0 ? 1.2 : 0; }
      else b.mat.emissiveIntensity = b.lit ? 1.4 : 0;
    }
    for (const b of this.dbtns) b.lit = Math.max(0, b.lit - dt);
    // in under the thumb, and out again
    for (const b of [...this.buttons, ...this.dbtns]) { b.in = Math.max(0, (b.in || 0) - dt); b.mesh.position.z = E.z0 + 0.008 - 0.005 * clamp(b.in / 0.06, 0, 1); }
  }
  // everything where it is
  pose() {
    // (k: the two never quite in step, and always a hair further open than shut, so they don't shake into each other. They lean as they bind)
    const sh = this.shake || 0, st = this.shakeT || 0, lag = this.doorV < 0 ? -this.doorV * 0.022 : 0;
    const put = (d, op, on) => { const k = on ? sh * (0.5 + 0.5 * Math.sin(st * 83 + d.s * 1.9) * Math.sin(st * 29 + d.s)) + (d.s > 0 ? lag : 0) : 0; d.m.position.x = X + d.s * (LEAF / 2 + Math.min(1, op + k) * TRAVEL); d.m.rotation.z = on && op > 0.004 ? d.s * (this.rack || 0) * (1 + 0.25 * Math.sin(st * 71 + d.s)) : 0; };
    for (const d of this.cdoors) put(d, this.doorT, true);
    for (const [lv, ld] of this.landing) {
      const op = lv === this.level && !this.moving ? this.doorT : 0;
      ld.open = op;
      // prised a little way apart from inside the shaft (or the hall) by something that came through
      const pr = Math.max(op, (ld.pried || 0) * PRISED);
      for (const d of ld.panels) put(d, pr, lv === this.level && !this.moving);
    }
    this.car.position.y = this.y;
    this.fixture.pos.set(X, this.y + 2.2, 15.5);
  }
  // zone
  ground() { return this.y; }
  collide(x, z, r) {
    x = clamp(x, E.x0 + r, E.x1 - r); z = Math.min(z, E.z1 - r);
    if (z >= E.z0 + r) return [x, z];
    // at the front: the wall, and as much of the doors as is across
    const h = this.gap();
    if (h < r) return [x, E.z0 + r];
    for (let k = 0; k < 3; k++) { [x, z] = pushBox(x, z, r, E.x0 - 1, 13.61, X - h, E.z0); [x, z] = pushBox(x, z, r, X + h, 13.61, E.x1 + 1, E.z0); }
    return [x, z];
  }
}
// The map leaves one cell of the core's wall for the lift. The rest of a real one's width is cut out of the wall either side, with the wall
// over it kept: before the floor's walls are made (floor.js)
export function cutOpening(g) {
  if (g.ch(24, 13) !== 'E') return;
  for (let sx = Math.round((X - HW) * SUB); sx < Math.round((X + HW) * SUB); sx++) g.setSub(sx, 13 * SUB + 2, K.DOOR, [[DH, g.ceil]], { mv: 0, occ: true });
}
