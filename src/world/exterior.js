// The block around the tower: street, plaza, parking lot, garage ramp, alley, neighbours,
// skyline, rain, lightning, and the tower's facade shell above the lobby.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, tex, cnv, fbm, whiteNoise, cityWindows } from '../render/textures.js';
import { G } from '../game/state.js';
import { clamp, mulberry32, rr } from '../util.js';
import { pushBox } from './stair.js';
import * as P from './props.js';

// ---------- textures ----------
function brickTex() {
  const t = canvasTex(256, 256, (c, w, h) => {
    const r = mulberry32(44);
    c.fillStyle = '#2a1a15'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) {
      const ox = (y % 2) * 16;
      const k = 0.6 + r() * 0.4;
      c.fillStyle = `rgb(${92 * k | 0},${48 * k | 0},${38 * k | 0})`;
      c.fillRect(x * 32 + ox + 1, y * 16 + 1, 30, 14);
    }
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.25})`; c.beginPath(); c.arc(r() * w, r() * h, r() * 40, 0, 7); c.fill(); }
  }, { wrap: true });
  return t;
}
defineMat('brick', () => { const t = brickTex(); t.repeat.set(1, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); });
defineMat('granite', () => new THREE.MeshStandardMaterial({ color: 0x2c2b2a, roughness: 0.3, metalness: 0.1 }));
defineMat('curb', () => { const m = M('sidewalk').clone(); return m; });
defineMat('lamp_pole', () => new THREE.MeshStandardMaterial({ color: 0x222426, roughness: 0.6, metalness: 0.6 }));
defineMat('em_amber', () => new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffa020, emissiveIntensity: 0, roughness: 0.4 }));
defineMat('em_head', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff6e0, emissiveIntensity: 3, roughness: 0.3 }));
defineMat('em_bulb', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xdde6ff, emissiveIntensity: 2, roughness: 0.3 }));
defineMat('paint_line', () => new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.7 }));
defineMat('paint_yellow', () => new THREE.MeshStandardMaterial({ color: 0x8f7420, roughness: 0.7 }));
defineMat('puddle', () => new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.9 }));
defineMat('hoarding', () => {
  const t = canvasTex(512, 256, (c, w, h) => {
    const r = mulberry32(91);
    c.fillStyle = '#3d4236'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.1})`; c.fillRect(i * 64, 0, 2, h); }
    c.fillStyle = '#d8d2c0'; c.font = 'bold 34px Arial'; c.textAlign = 'center';
    c.fillText('HAVERLY PLACE · PHASE II', w / 2, 90);
    c.font = '18px Arial'; c.fillText('A Haverly Mutual Development', w / 2, 124);
    c.fillStyle = '#c9b25a'; c.fillRect(60, 160, w - 120, 4);
    c.fillStyle = '#ddd'; c.font = '14px Arial'; c.fillText('KESSLER & DAUGHTERS CONSTRUCTION · HARD HAT AREA', w / 2, 200);
    for (let i = 0; i < 200; i++) { c.fillStyle = `rgba(20,15,10,${r() * 0.3})`; c.fillRect(r() * w, r() * h, r() * 12, r() * 40); }
  }, { wrap: true });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
});
defineMat('chainlink', () => {
  const t = canvasTex(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(160,165,170,1)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
  }, { wrap: true });
  t.repeat.set(1, 1);
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
});
defineMat('storefront', () => {
  const t = canvasTex(512, 256, (c, w, h) => {
    const r = mulberry32(17);
    c.fillStyle = '#1b1c1d'; c.fillRect(0, 0, w, h);
    for (let y = 40; y < h; y += 6) { c.fillStyle = `rgba(120,124,128,${0.25 + r() * 0.1})`; c.fillRect(0, y, w, 3); }
    c.fillStyle = '#0d0d0d'; c.fillRect(0, 0, w, 40);
    const names = ['DRY CLEANING', 'PHARMACY', 'NAIL & BROW', 'DELI · GROCERY', 'CHECKS CASHED', 'FORMAL WEAR'];
    c.fillStyle = '#6d675a'; c.font = 'bold 22px Arial'; c.textAlign = 'center';
    c.fillText(names[Math.floor(r() * names.length)], w / 2, 28);
    for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(${40 + r() * 60},${30 + r() * 40},${30 + r() * 30},${r() * 0.35})`; c.font = `bold ${10 + r() * 30}px Arial`; c.fillText(['X', 'RK', '//', 'NO', 'ZEE', 'K8'][Math.floor(r() * 6)], r() * w, 60 + r() * 190); }
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.4 });
});
defineMat('grate', () => {
  const t = canvasTex(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(70,72,74,1)';
    for (let i = 0; i < 4; i++) { c.fillRect(i * 16, 0, 3, h); c.fillRect(0, i * 16, w, 2); }
  }, { wrap: true });
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.7 });
});

// facade window atlas: 4 variants, each one 1m wide window unit, one storey (4m) tall
function bayAtlas() {
  return canvasTex(512, 512, (c, w, h) => {
    const r = mulberry32(303);
    const cw = w / 4;
    for (let v = 0; v < 4; v++) {
      const x0 = v * cw;
      // spandrel concrete
      c.fillStyle = '#3c3c3e'; c.fillRect(x0, 0, cw, h);
      for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.12})`; c.fillRect(x0 + r() * cw, r() * h, 2 + r() * 6, 2 + r() * 30); }
      // window band (floor-local 0.85..2.55 of 4m) -> canvas y from top
      const yTop = h * (1 - 2.55 / 4), yBot = h * (1 - 0.85 / 4);
      const g = c.createLinearGradient(0, yTop, 0, yBot);
      const lit = v === 3;
      if (lit) { g.addColorStop(0, '#d79a52'); g.addColorStop(0.6, '#a86a33'); g.addColorStop(1, '#5a3418'); }
      else { g.addColorStop(0, '#16191d'); g.addColorStop(0.5, '#0b0d10'); g.addColorStop(1, '#090a0c'); }
      c.fillStyle = g; c.fillRect(x0 + 4, yTop, cw - 8, yBot - yTop);
      if (v === 1) { // blinds half down
        for (let y = yTop; y < yTop + (yBot - yTop) * 0.55; y += 4) { c.fillStyle = 'rgba(90,88,80,.7)'; c.fillRect(x0 + 4, y, cw - 8, 2); }
      }
      if (v === 2) { // something leaning against the glass
        c.fillStyle = 'rgba(40,38,34,.9)'; c.fillRect(x0 + cw * 0.3, yBot - 40, cw * 0.4, 40);
      }
      if (lit) { c.fillStyle = 'rgba(40,20,8,.8)'; c.fillRect(x0 + cw * 0.55, yBot - 46, 30, 46); c.fillRect(x0 + cw * 0.15, yBot - 22, cw * 0.4, 6); }
      // mullions and reflections
      c.fillStyle = '#232527'; c.fillRect(x0, yTop - 6, cw, 6); c.fillRect(x0, yBot, cw, 6); c.fillRect(x0, yTop, 4, yBot - yTop); c.fillRect(x0 + cw - 4, yTop, 4, yBot - yTop);
      if (!lit) { c.fillStyle = 'rgba(120,130,140,.05)'; c.beginPath(); c.moveTo(x0 + 10, yTop); c.lineTo(x0 + 50, yTop); c.lineTo(x0 + 20, yBot); c.lineTo(x0 + 4, yBot); c.fill(); }
    }
  }, { wrap: false });
}

// ---------- rain ----------
const RAIN_VS = `
uniform float time; uniform vec3 cam; uniform vec3 box;
attribute float end;
varying float vA; varying vec3 vW;
void main(){
  vec3 p = position;
  p.y -= time * 9.0;
  p.x -= time * 1.2;
  vec3 rel = mod(p - cam + box * 0.5, box) - box * 0.5;
  vec3 w = cam + rel;
  if (end > 0.5) { w.y += 0.32; w.x += 0.045; }
  vW = w;
  vA = 1.0 - smoothstep(box.x * 0.25, box.x * 0.5, length(rel.xz));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const RAIN_FS = `
uniform vec3 fpos; uniform vec3 fdir; uniform float fon; uniform float flash; uniform vec4 foot; uniform float roofY;
varying float vA; varying vec3 vW;
void main(){
  if (vW.x > foot.x && vW.x < foot.z && vW.z > foot.y && vW.z < foot.w && vW.y < roofY) discard;
  if (vW.y < -4.5) discard;
  vec3 d = vW - fpos; float L = length(d);
  float cone = smoothstep(0.82, 0.95, dot(d / L, fdir)) * fon * 3.0 / (1.0 + L * L * 0.08);
  float a = (0.07 + cone * 0.6 + flash * 0.35) * vA;
  gl_FragColor = vec4(vec3(0.62, 0.66, 0.7) * (1.0 + cone * 2.0 + flash * 2.0), a);
}`;

export class Exterior {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); this.group.name = 'exterior';
    this.shell = new THREE.Group(); this.shell.name = 'shell';
    scene.add(this.group); scene.add(this.shell);
    this.boxes = [];   // collision boxes {x0,z0,x1,z1,h}
    this.circles = []; // {x,z,r}
    this.doors = [];   // Door objects that also block outside
    this.dyn = [];
    this.fixtures = [];
    this.puddles = [];
    this.items = [];
    this.lightT = 18 + Math.random() * 10; this.lightning = 0; this.flashSeq = [];
    this.build();
    this.buildShell();
    this.buildRain();
    this.buildSky();
    const ext = this;
    this.zone = {
      kind: 'outside', level: 0,
      collide: (x, z, r) => ext.collide(x, z, r),
      ground: (x, z) => ext.ground(x, z),
      surface: (x, z) => ext.surface(x, z),
      raycast: (o, d, maxT) => ext.raycast(o, d, maxT),
      reverb: 'outside', wet: 0.22,
    };
  }
  box(x0, z0, x1, z1, h = 3) { this.boxes.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h }); }
  fx(o) { const f = { ext: true, ...o, pos: new THREE.Vector3(o.x, o.y, o.z) }; this.fixtures.push(f); return f; }
  // ---------- ground and surfaces ----------
  onRamp(x, z) { return x > 49 && x < 53 && z > 12 && z <= 28; }
  onApron(x, z) { return x > 47.6 && x < 53 && z > 28 && z < 34; }
  ground(x, z) {
    if (this.onRamp(x, z)) return -4 * (z - 12) / 16;
    if (this.onApron(x, z)) return -4;
    if (z > -29 && z < -17 && x > -40 && x < 90) return -0.15;
    if (x > 54 && x < 66 && z > -17 && z < 46) return -0.15;
    if (x < -4 && z > -14 && z < 46) return -0.15;
    return 0;
  }
  surface(x, z) {
    for (const p of this.puddles) if (Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) < 1) return 'puddle';
    // the ramp carries the runoff down into the garage; everywhere else is just rained-on
    if (this.onApron(x, z) || this.onRamp(x, z)) return 'wet';
    return this.ground(x, z) < -0.07 ? 'asphalt' : 'pavement';
  }
  collide(x, z, r) {
    // world bounds
    x = clamp(x, -29.5 + r, 65.5 - r); z = clamp(z, -32.8 + r, 43.6 - r);
    for (let it = 0; it < 3; it++) {
      // the tower itself, except where the side door stands open
      const sd = this.sideDoor;
      const gap = sd && !sd.shut && sd.door.openAmt > 0.6 && z > 8 + 0.05 && z < 9 - 0.05;
      if (!gap) [x, z] = pushBox(x, z, r, 0.4, 0.4, 47.6, 35.6);
      else { [x, z] = pushBox(x, z, r, 0.4, 0.4, 47.6, 8.0); [x, z] = pushBox(x, z, r, 0.4, 9.0, 47.6, 35.6); }
      for (const b of this.boxes) [x, z] = pushBox(x, z, r, b.x0, b.z0, b.x1, b.z1);
      for (const c of this.circles) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m) { if (d < 1e-6) x = c.x + m; else { x = c.x + dx / d * m; z = c.z + dz / d * m; } }
      }
      for (const d of this.doors) { const p = d.collide(x, z, r); if (p) { x += p[0]; z += p[1]; } }
    }
    return [x, z];
  }
  raycast(o, d, maxT) {
    let best = maxT, n = new THREE.Vector3();
    if (d.y < -1e-4) { const t = (this.ground(o.x, o.z) - o.y) / d.y; if (t > 0 && t < best) { best = t; n.set(0, 1, 0); } }
    const test = (x0, z0, x1, z1, h, y0 = 0) => {
      // slab test
      let t0 = 0, t1 = best, nn = null;
      for (const [oo, dd, a, b, ax] of [[o.x, d.x, x0, x1, 0], [o.y, d.y, y0, h, 1], [o.z, d.z, z0, z1, 2]]) {
        if (Math.abs(dd) < 1e-8) { if (oo < a || oo > b) return; continue; }
        let ta = (a - oo) / dd, tb = (b - oo) / dd, s = -1;
        if (ta > tb) { [ta, tb] = [tb, ta]; s = 1; }
        if (ta > t0) { t0 = ta; nn = [ax, s]; }
        t1 = Math.min(t1, tb);
        if (t0 > t1) return;
      }
      if (nn && t0 > 1e-4 && t0 < best) { best = t0; n.set(0, 0, 0); n.setComponent(nn[0], nn[1]); }
    };
    test(0.4, 0.4, 47.6, 35.6, 80);
    for (const b of this.boxes) test(b.x0, b.z0, b.x1, b.z1, b.h);
    if (best >= maxT) return null;
    return { t: best, n };
  }
  // ---------- build ----------
  build() {
    const B = new Builder();
    const g = null;
    // big ground: asphalt everywhere (streets + lot), then pavers / sidewalks on top. it stops at the
    // tower's footprint and at the garage ramp cut, so it never runs through the stair shaft, the lobby
    // or over the ramp (the tower has its own floors; the ramp goes below grade)
    for (const [x0, z0, x1, z1] of [
      [-110, -115, 150, 0.4],
      [-110, 0.4, 0.4, 35.6], [47.6, 0.4, 150, 12],
      [47.6, 12, 48.9, 34.3], [53.3, 12, 150, 34.3],
      [47.6, 34.3, 150, 35.6],
      [-110, 35.6, 150, 125],
    ]) B.flat('asphalt', x0, z0, x1, z1, -0.15);
    // lane paint
    for (let x = -36; x < 88; x += 6) B.box('paint_line', x, -0.149, -23, 3, 0.002, 0.14);
    B.box('paint_yellow', 26, -0.149, -22.88, 128, 0.002, 0.1); B.box('paint_yellow', 26, -0.149, -23.12, 128, 0.002, 0.1);
    // bay lines lie on the lot's asphalt, which is a curb below the sidewalk
    for (let x = -18; x < -4; x += 2.8) B.box('paint_line', x, -0.149, 4, 0.1, 0.002, 5);
    for (let x = -18; x < -4; x += 2.8) B.box('paint_line', x, -0.149, 20, 0.1, 0.002, 5);
    // crosswalk at the corner
    for (let k = 0; k < 7; k++) B.box('paint_line', 57 + k * 1.2, -0.149, -23, 0.6, 0.002, 10);
    // plaza (pavers) in front of the tower and around the east side
    B.flat('pavers', -4, -14, 54, 0.4, 0);
    // the north sidewalk stops at the side street's mouth instead of paving straight across it
    B.flat('sidewalk', -40, -17, 54, -14, 0); B.flat('sidewalk', 66, -17, 90, -14, 0);
    B.flat('sidewalk', -40, -33, 90, -29, 0);
    B.flat('sidewalk', 47.6, 0.4, 54, 12, 0); // east strip
    B.flat('sidewalk', 47.6, 12, 49, 28, 0);
    B.flat('sidewalk', 53.3, 12, 54, 34.3, 0);
    B.flat('sidewalk', 47.6, 34.3, 54, 35.6, 0);
    B.flat('sidewalk', -4, 35.6, 54, 44, 0); // alley
    B.flat('sidewalk', -4, 0.4, 0.4, 35.6, 0);
    // curbs along the parking lot and side street
    // each curb sits on the sidewalk side of the step, its face exactly where the street drops
    B.box('curb', -3.96, -0.17, 15, 0.08, 0.17, 58); B.box('curb', 53.96, -0.17, 13.5, 0.08, 0.17, 61);
    // curb faces
    B.box('curb', 6, -0.17, -16.96, 96, 0.17, 0.08); B.box('curb', 78, -0.17, -16.96, 24, 0.17, 0.08);
    B.box('curb', 24, -0.17, -29.04, 132, 0.17, 0.08);
    // -------- the plaza --------
    // fountain (dry) west of the entry
    B.cyl('granite', 11, 0.25, -7, 3.2, 3.3, 0.5, 32);
    B.cyl('ce_conc', 11, 0.51, -7, 2.9, 2.9, 0.02, 32);
    B.cyl('granite', 11, 0.9, -7, 0.35, 0.45, 1.0, 12);
    B.cyl('granite', 11, 1.45, -7, 0.9, 0.5, 0.12, 16);
    P.papers(B, 11, -7.5, { n: 9, seed: 3, spread: 3.5, y: 0.521 });
    this.circles.push({ x: 11, z: -7, r: 3.3 });
    // planters with dead shrubs
    for (const [x, z, w, d] of [[3, -3, 4, 1.6], [37, -3, 4, 1.6], [44, -9, 1.6, 5], [3, -11, 4, 1.6], [37, -11, 4, 1.6]]) {
      B.box('granite', x, 0, z, w, 0.55, d); B.box('soil', x, 0.55, z, w - 0.2, 0.02, d - 0.2);
      const r = mulberry32(x * 7 + z);
      for (let k = 0; k < 5; k++) { const px = x + (r() - 0.5) * (w - 0.6), pz = z + (r() - 0.5) * (d - 0.6); for (let j = 0; j < 6; j++) { B.push(px, 0.56, pz, r() * 6, 0, 0.3 + r() * 0.6); B.box('plant_dead', 0, 0, 0, 0.02, 0.5 + r() * 0.5, 0.02); B.pop(); } }
      this.box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.55);
    }
    // flagpoles (no flags), halyards slapping
    for (const x of [27, 30, 33]) { B.cyl('lamp_pole', x, 5, -13, 0.06, 0.09, 10, 8); this.circles.push({ x, z: -13, r: 0.15 }); }
    // monument sign
    B.box('granite', 42, 0, -13, 7, 1.1, 0.7);
    const sign = canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#2c2b2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#9b9384'; c.font = '300 50px Helvetica Neue, Arial'; c.textAlign = 'center'; c.fillText('HAVERLY MUTUAL', w / 2, 58); c.font = '16px Arial'; c.fillText('4400  CAPSTAN  AVENUE', w / 2, 84); });
    B.plane(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.35, metalness: 0.2 }), 42, 0.6, -13.36, 6.6, 1.0, Math.PI);
    this.box(38.5, -13.35, 45.5, -12.65, 1.1);
    // benches
    for (const [x, z] of [[18, -12], [30, -9]]) { B.box('desk_dark', x, 0.42, z, 2.0, 0.06, 0.5); B.box('lamp_pole', x - 0.8, 0, z, 0.06, 0.42, 0.4); B.box('lamp_pole', x + 0.8, 0, z, 0.06, 0.42, 0.4); this.box(x - 1, z - 0.25, x + 1, z + 0.25, 0.5); }
    // entrance canopy
    B.box('steel_dark', 24, 3.6, -1.4, 10, 0.25, 3.6);
    for (const x of [19.2, 28.8]) { B.cyl('steel_dark', x, 1.8, -2.9, 0.1, 0.1, 3.6, 10); this.circles.push({ x, z: -2.9, r: 0.14 }); }
    // side door canopy and a bulb that still works
    B.box('steel_dark', 48.4, 2.6, 8.5, 1.6, 0.12, 2.0);
    B.box('em_bulb', 48.1, 2.5, 8.5, 0.1, 0.1, 0.1);
    this.fx({ x: 48.3, y: 2.4, z: 8.5, color: 0xcfdcff, intensity: 7, dist: 8, flicker: 'dying', on: true, mat: M('em_bulb'), matInt: 2 });
    // -------- streetlights --------
    const lamp = (x, z, face, on, flick) => {
      // stands on whatever is under it (the lot and the side street are a curb below the sidewalk)
      const gy = this.ground(x, z);
      B.push(0, gy, 0);
      B.cyl('lamp_pole', x, 3.5, z, 0.07, 0.11, 7, 8);
      B.box('lamp_pole', x, 6.9, z + face * 0.8, 0.12, 0.12, 1.6);
      B.box('lamp_pole', x, 6.8, z + face * 1.55, 0.35, 0.12, 0.6);
      const m = on ? M('em_sodium') : M('plastic_gray');
      B.box(m, x, 6.79, z + face * 1.55, 0.3, 0.01, 0.5);
      B.pop();
      this.circles.push({ x, z, r: 0.15 });
      if (on) this.fx({ x, y: gy + 6.3, z: z + face * 1.55, color: 0xff9440, intensity: 80, dist: 24, flicker: flick || 'steady', on: true });
    };
    lamp(9, -16.6, -1, true, 'buzz'); lamp(33, -16.6, -1, true); lamp(50.5, -16.6, -1, false);
    lamp(20, -29.6, 1, false); lamp(44, -29.6, 1, true, 'dying'); lamp(-4, -29.6, 1, false);
    lamp(-15, 12, 0, true, 'slowpulse'); lamp(64.6, 10, -1, false); lamp(64.6, 34, -1, true, 'buzz');
    // traffic light at the corner, blinking amber
    B.cyl('lamp_pole', 53.5, 2.6, -16.6, 0.08, 0.1, 5.2, 8);
    B.box('plastic_dark', 53.5, 4.4, -16.85, 0.35, 1.0, 0.3);
    B.box('em_amber', 53.5, 4.85, -17.01, 0.2, 0.2, 0.02);
    this.circles.push({ x: 53.5, z: -16.6, r: 0.14 });
    this.fx({ x: 53.5, y: 4.8, z: -17.4, color: 0xffa020, intensity: 2.5, dist: 10, flicker: 'blink', on: true, mat: M('em_amber'), matInt: 3 });
    // street furniture
    B.box('steel_dark', 15, 0, -15.8, 0.5, 1.1, 0.4); this.box(14.75, -16, 15.25, -15.6, 1.1); // newspaper box
    B.box('door_fire', 39, 0, -16.2, 0.3, 0.7, 0.3); this.circles.push({ x: 39, z: -16.2, r: 0.2 }); // hydrant
    B.cyl('plastic_dark', 23, 0.45, -15.4, 0.3, 0.28, 0.9, 12); this.circles.push({ x: 23, z: -15.4, r: 0.32 });
    // bus shelter on the far side
    B.box('steel_dark', 8, 2.3, -31.6, 4, 0.1, 1.6); B.box('glass_int', 8, 0, -32.35, 4, 2.3, 0.04);
    B.box('steel_dark', 6.05, 0, -31.6, 0.08, 2.3, 1.6); B.box('desk_dark', 8, 0.45, -32.1, 3, 0.05, 0.4);
    for (const x of [6.9, 9.1]) B.box('steel_dark', x, 0, -32.12, 0.05, 0.45, 0.3); // bench legs
    this.box(6, -32.4, 10, -32.2, 2.3); this.box(6, -32.4, 6.1, -30.8, 2.3); this.box(6.5, -32.3, 9.5, -31.9, 0.5);
    // -------- the far side: storefronts --------
    for (let i = 0; i < 9; i++) {
      const x0 = -30 + i * 11, h = 7 + (i * 37 % 5) * 2.5;
      B.box(i % 2 ? 'brick' : 'wall_conc', x0 + 5.5, -0.15, -40, 11, h + 0.15, 14, 0, 0, 0, 0.5);
      B.plane('storefront', x0 + 5.5, 1.8, -32.995, 9, 3.4, Math.PI);
      B.box('steel_dark', x0 + 5.5, 3.6, -32.6, 10, 0.3, 0.8);
      const m = new THREE.MeshStandardMaterial({ map: cityWindows(i + 3, 0.02), roughness: 0.5, emissive: 0xffffff, emissiveMap: cityWindows(i + 3, 0.02), emissiveIntensity: 0.25 });
      if (h > 6) B.plane(m, x0 + 5.5, 4.2 + (h - 4.2) / 2, -32.995, 10.4, h - 4.6, Math.PI);
    }
    this.box(-40, -33.4, 90, -32.95, 20);
    // -------- west: parking lot --------
    B.push(0, -0.15, 0);
    P.car(B, null, -9.5, 4.5, 0, { paint: 'car_paint3' }); this.box(-10.4, 2.3, -8.6, 6.7, 1.4);
    P.car(B, null, -15.1, 20.5, Math.PI, { paint: 'car_paint2' }); this.box(-16, 18.3, -14.2, 22.7, 1.4);
    P.car(B, null, -12.3, 30.5, 0.08); this.box(-13.3, 28.2, -11.3, 32.8, 1.4);
    // booth + gate arm
    B.box('plastic_beige', -7, 0, -11.5, 1.6, 2.4, 1.6); B.box('glass_int', -7, 1.0, -12.31, 1.4, 1.1, 0.02); B.box('steel_dark', -7, 2.4, -11.5, 1.9, 0.1, 1.9);
    this.box(-7.8, -12.3, -6.2, -10.7, 2.4);
    B.box('yellow_metal', -9.3, 0, -10.5, 0.3, 1.0, 0.3); B.box('door_fire', -11.8, 0.92, -10.5, 4.8, 0.08, 0.08, 0, 0, -0.04);
    this.box(-9.45, -10.65, -9.15, -10.35, 1);
    B.pop();
    // chain-link fence on the west edge
    const fence = (x0, z0, x1, z1, h = 2.4) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
      const gy = this.ground((x0 + x1) / 2, (z0 + z1) / 2);
      B.push(0, gy, 0);
      const mm = M('chainlink').clone(); mm.map = mm.map.clone(); mm.map.repeat.set(len / 0.12, h / 0.12); mm.map.needsUpdate = true;
      B.plane(mm, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, len, h, -ang);
      for (let t = 0; t <= len; t += 3) { const px = x0 + (x1 - x0) * t / len, pz = z0 + (z1 - z0) * t / len; B.cyl('lamp_pole', px, h / 2, pz, 0.03, 0.03, h, 6); }
      B.pipe('lamp_pole', [x0, h, z0], [x1, h, z1], 0.025);
      B.pop();
      this.box(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, h);
    };
    fence(-30, -14, -30, 44);
    B.box('brick', -45, -0.15, 15, 28, 26.15, 70, 0, 0, 0, 0.5);
    // road closed barriers across the street ends
    const barrier = (x, z0, z1) => {
      // each block stands on whatever is under it: street, or the sidewalk a curb higher
      for (let z = z0; z < z1; z += 2.1) { const gy = Math.min(this.ground(x, z), this.ground(x, z + 2)); B.box('ce_conc', x, gy, z + 1, 0.6, 0.85, 2.0); B.box('door_fire', x, gy + 0.55, z + 1, 0.62, 0.12, 1.9); }
      this.box(x - 0.3, z0, x + 0.3, z1, 0.85);
    };
    barrier(-29.2, -33, -14);
    barrier(65.4, -33, -17);
    // -------- east: side street, garage ramp, hoarding --------
    // ramp walls (retaining, with a pipe rail on top)
    B.box('wall_conc', 48.9, -4, 20, 0.25, 5.0, 16.2); B.pipe('steel', [48.9, 1.0, 12], [48.9, 1.0, 28.1], 0.03);
    B.box('wall_conc', 48.3, -4, 28.1, 1.5, 5.0, 0.25); B.pipe('steel', [47.6, 1.0, 28.1], [49.0, 1.0, 28.1], 0.03);
    B.box('wall_conc', 53.15, -4, 23.15, 0.3, 5.0, 22.3); B.pipe('steel', [53.15, 1.0, 12], [53.15, 1.0, 34.3], 0.03);
    B.box('wall_conc', 50.45, -4, 34.15, 5.7, 5.0, 0.3);
    this.box(48.78, 12, 49.02, 28.2); this.box(47.6, 27.98, 49.02, 28.22); this.box(53.0, 12, 53.3, 34.3); this.box(47.6, 34.0, 53.3, 34.3);
    // ramp surface and apron
    const rampLen = Math.hypot(16, 4), rampAng = Math.atan2(4, 16);
    B.box('fl_conc_wet', 51, -2 - 0.12, 20, 4, 0.12, rampLen, 0, rampAng);
    B.box('fl_conc_wet', 50.3, -4.2, 31, 5.4, 0.2, 6);
    // garage roll-up door in the building wall below grade
    B.box('wall_conc', 47.5, -4, 31, 0.2, 4.0, 6.0);
    const rollTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#57595b'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, y, w, 2); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, y + 3, w, 2); } c.fillStyle = '#b8a040'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('GARAGE CLOSED', w / 2, 128); });
    B.plane(new THREE.MeshStandardMaterial({ map: rollTex, roughness: 0.5, metalness: 0.5 }), 47.39, -2.4, 31, 4.2, 3.2, Math.PI / 2);
    B.box('yellow_metal', 49.5, -4, 29.4, 0.25, 1.0, 0.25); B.box('yellow_metal', 49.5, -4, 32.6, 0.25, 1.0, 0.25);
    this.circles.push({ x: 49.5, z: 29.4, r: 0.18 }, { x: 49.5, z: 32.6, r: 0.18 });
    // hoarding along the far side of the side street
    { const hm = M('hoarding').clone(); hm.map = hm.map.clone(); hm.map.repeat.set(62 / 9, 1); hm.map.needsUpdate = true; B.plane(hm, 66.2, 1.225, 14, 62, 2.75, -Math.PI / 2); B.box('plywood', 66.35, -0.15, 14, 0.1, 2.75, 62); }
    for (let z = -17; z <= 45; z += 2.4) B.box('plywood', 66.15, -0.15, z, 0.1, 2.75, 0.1);
    this.box(66.1, -17, 66.6, 46);
    B.box('wall_conc', 80, -0.15, 14, 26, 18.15, 62, 0, 0, 0, 0.5); // dark half-built structure beyond
    // -------- back: alley and loading dock --------
    B.box('brick', 24, -0.15, 50.5, 120, 22.15, 13, 0, 0, 0, 0.5);
    this.box(-30, 43.9, 66, 46);
    fence(54, 43.6, 66, 43.6, 2.4);
    // dock platform
    B.box('wall_conc', 37, 0, 37.4, 14, 1.2, 3.6);
    B.box('rubber', 33, 0.4, 39.25, 0.6, 0.7, 0.12); B.box('rubber', 41, 0.4, 39.25, 0.6, 0.7, 0.12);
    this.box(30, 35.6, 44, 39.2, 1.2);
    // dumpster, pallets, box truck
    B.box('car_paint', 22, 0, 38.6, 3.2, 1.4, 1.6); B.box('plastic_dark', 22, 1.4, 38.6, 3.3, 0.06, 1.7, 0, 0.1);
    this.box(20.4, 37.8, 23.6, 39.4, 1.4);
    // two pallets, one on the other
    P.pallet(B, null, 26, 38.4, 0.3); P.pallet(B, null, 26.3, 38.5, 0.1, { y: 0.13 });
    this.box(25.2, 37.6, 27.1, 39.4, 0.26);
    B.box('car_paint3', 9, 0.4, 40.2, 7, 2.8, 2.4); B.box('car_paint3', 13.6, 0.4, 40.2, 2.2, 2.0, 2.3); B.box('car_glass', 14.65, 1.4, 40.2, 0.1, 0.8, 2.0);
    for (const x of [7, 11, 13.6]) for (const s of [-1, 1]) B.cyl('rubber', x, 0.4 * Math.cos(Math.PI / 14), 40.2 + s * 1.0, 0.4, 0.4, 0.3, 14, Math.PI / 2);
    this.box(5.5, 39, 14.8, 41.4, 3.2);
    // -------- puddles --------
    for (const [x, z, rx, rz] of [[24, -22, 2.5, 1.2], [36, -20, 1.6, 0.8], [15, -26.5, 3, 1.1], [-8, 10, 2.2, 1.4], [51, 31, 1.8, 1.2], [26, 41, 2, 1.0], [4, -9, 1.2, 0.8], [46, -24, 2.2, 0.9]]) {
      const y = this.ground(x, z) + 0.004;
      const geo = new THREE.CircleGeometry(1, 24); geo.scale(rx, rz, 1);
      B.geo('puddle', geo, x, y, z, 0, -Math.PI / 2);
      this.puddles.push({ x, z, rx, rz });
    }
    // -------- the player's car, engine running --------
    const cx = 27, cz = -27.2;
    B.push(0, -0.15, 0);
    P.car(B, null, cx, cz, -Math.PI / 2, { paint: 'car_paint2' });
    B.box('em_head', cx + 2.21, 0.55, cz - 0.65, 0.01, 0.1, 0.3); B.box('em_head', cx + 2.21, 0.55, cz + 0.65, 0.01, 0.1, 0.3);
    B.pop();
    this.box(cx - 2.2, cz - 0.9, cx + 2.2, cz + 0.9, 1.4);
    this.carPos = new THREE.Vector3(cx, 0.6, cz);
    for (const s of [-0.65, 0.65]) {
      const sp = new THREE.SpotLight(0xfff2d8, 0, 34, 0.42, 0.5, 1.4);
      sp.position.set(cx + 2.3, 0.62, cz + s);
      sp.target.position.set(cx + 14, -0.6, cz + s * 0.6 + 1.2);
      sp.castShadow = false;
      this.scene.add(sp); this.scene.add(sp.target);
      (this.heads ||= []).push(sp);
    }
    // -------- skyline --------
    const r = mulberry32(808);
    const SK = new Builder();
    const skm = [];
    for (let k = 0; k < 6; k++) {
      const tx = cityWindows(40 + k, 0.05 + k * 0.01).clone(); tx.repeat.set(1, 0.3); tx.needsUpdate = true;
      skm.push(new THREE.MeshStandardMaterial({ color: 0x5a5a5a, map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.55, roughness: 0.9 }));
    }
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, d = 150 + r() * 260;
      const x = 24 + Math.cos(a) * d, z = 18 + Math.sin(a) * d;
      const w = 18 + r() * 30, h = 20 + r() * (r() < 0.2 ? 140 : 60);
      SK.box(skm[i % 6], x, 0, z, w, h, w, a, 0, 0, 1 / 32);
    }
    SK.finish(this.group, { shadow: false });
    // neighbouring tall building west of the lot gets lit windows
    B.finish(this.group);
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }
  buildShell() {
    const atlas = bayAtlas();
    const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 0 });
    this.shellMat = mat;
    const litMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.4, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 1.1 });
    this.litMat = litMat;
    const pos = [], uv = [], nrm = [], idx = [];
    const pos2 = [], uv2 = [], nrm2 = [], idx2 = [];
    const r = mulberry32(5150);
    const built = new Set([3, 7, 10, 18]); // floors with real rooms behind the BMU drop (15 has a solid north wall)
    const quad = (P, U, N, I, a, b, c, d, n, u0, u1, v0, v1) => {
      const base = P.length / 3;
      P.push(...a, ...b, ...c, ...d);
      for (let k = 0; k < 4; k++) N.push(...n);
      U.push(u0, v0, u1, v0, u1, v1, u0, v1);
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const side = (axis, fixed, normal, cells, flip) => {
      for (let L = 1; L <= 19; L++) {
        const y0 = L === 1 ? 3.9 : L * 4, y1 = L * 4 + 4;
        const vy0 = L === 1 ? 0.1 / 4 : 0, vy1 = 1;
        for (const c of cells) {
          if (c.col) continue;
          const variant = r() < 0.12 ? 1 : r() < 0.06 ? 2 : 0;
          const lit = L === 18 && axis === 'z' && fixed < 1 && c.x >= 37 && c.x < 43;
          const gondola = axis === 'z' && fixed < 1 && c.x >= 37 && c.x < 42 && built.has(L);
          const u0 = ((lit ? 3 : variant) + 0.0) / 4, u1 = ((lit ? 3 : variant) + 1) / 4;
          const parts = gondola ? [[y0, L * 4 + 0.85, vy0, 0.85 / 4], [L * 4 + 2.55, y1, 2.55 / 4, vy1]] : [[y0, y1, vy0, vy1]];
          for (const [ya, yb, va, vb] of parts) {
            const P = lit ? pos2 : pos, U = lit ? uv2 : uv, N = lit ? nrm2 : nrm, I = lit ? idx2 : idx;
            if (axis === 'z') {
              const x0 = flip ? c.x + 1 : c.x, x1 = flip ? c.x : c.x + 1;
              quad(P, U, N, I, [x0, ya, fixed], [x1, ya, fixed], [x1, yb, fixed], [x0, yb, fixed], normal, u0, u1, va, vb);
            } else {
              const z0 = flip ? c.x + 1 : c.x, z1 = flip ? c.x : c.x + 1;
              quad(P, U, N, I, [fixed, ya, z0], [fixed, ya, z1], [fixed, yb, z1], [fixed, yb, z0], normal, u0, u1, va, vb);
            }
          }
        }
      }
    };
    const cellsAlong = (n) => { const a = []; for (let i = 1; i < n - 1; i++) a.push({ x: i, col: i % 6 === 0 }); return a; };
    side('z', 0.38, [0, 0, -1], cellsAlong(48), true);
    side('z', 35.62, [0, 0, 1], cellsAlong(48), false);
    side('x', 0.38, [-1, 0, 0], cellsAlong(36), false);
    side('x', 47.62, [1, 0, 0], cellsAlong(36), true);
    const mk = (P, U, N, I, m) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      geo.setIndex(I);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true;
      this.shell.add(mesh);
    };
    mk(pos, uv, nrm, idx, mat);
    mk(pos2, uv2, nrm2, idx2, litMat);
    // structural columns (pilasters) and corners, full height above the lobby
    const B = new Builder();
    for (let x = 6; x < 47; x += 6) { B.box('facade', x + 0.5, 3.9, 0.3, 1.0, 76.1, 0.24); B.box('facade', x + 0.5, 3.9, 35.7, 1.0, 76.1, 0.24); }
    for (let z = 6; z < 35; z += 6) { B.box('facade', 0.3, 3.9, z + 0.5, 0.24, 76.1, 1.0); B.box('facade', 47.7, 3.9, z + 0.5, 0.24, 76.1, 1.0); }
    for (const [x, z] of [[0.5, 0.5], [47.5, 0.5], [0.5, 35.5], [47.5, 35.5]]) B.box('facade', x, 3.9, z, 1.24, 76.1, 1.24);
    // slab edges every floor
    for (let L = 1; L <= 19; L++) {
      const y = L * 4 - 0.12;
      B.box('facade', 24, y, 0.32, 47.2, 0.14, 0.16); B.box('facade', 24, y, 35.68, 47.2, 0.14, 0.16);
      B.box('facade', 0.32, y, 18, 0.16, 0.14, 35.2); B.box('facade', 47.68, y, 18, 0.16, 0.14, 35.2);
    }
    B.finish(this.shell, { shadow: false });
    // a warm glow spilling from the lit office, visible from the street
    this.fx({ x: 39.5, y: 73.6, z: -0.6, color: 0xffa860, intensity: 3.0, dist: 9, on: () => !G.flag('lampOut'), flicker: 'steady' });
  }
  buildRain() {
    const N = 4200;
    const pos = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2);
    const box = [36, 22, 36];
    for (let i = 0; i < N; i++) {
      const x = Math.random() * box[0], y = Math.random() * box[1], z = Math.random() * box[2];
      for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.rainU = {
      time: { value: 0 }, cam: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...box) },
      fpos: { value: new THREE.Vector3() }, fdir: { value: new THREE.Vector3(0, 0, -1) }, fon: { value: 0 }, flash: { value: 0 },
      foot: { value: new THREE.Vector4(0.3, 0.3, 47.7, 35.7) }, roofY: { value: 80.02 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, uniforms: this.rainU, transparent: true, depthWrite: false });
    this.rain = new THREE.LineSegments(geo, mat);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }
  buildSky() {
    // low cloud deck lit from below by the city
    const t = canvasTex(512, 512, (c, w, h) => {
      const n = fbm(w, h, 4, 5, 77, 0.55);
      const img = c.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = n[i];
        img.data[i * 4] = 60 + v * 50; img.data[i * 4 + 1] = 44 + v * 36; img.data[i * 4 + 2] = 36 + v * 28; img.data[i * 4 + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }, { wrap: true });
    t.repeat.set(3, 3);
    this.cloudMat = new THREE.MeshBasicMaterial({ map: t, color: 0x2a2420, fog: false, side: THREE.DoubleSide });
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), this.cloudMat);
    cl.rotation.x = Math.PI / 2; cl.position.set(24, 96, 18);
    this.scene.add(cl);
    this.cloud = cl;
    this.hemi = new THREE.HemisphereLight(0x6a6258, 0x0a0a0c, 0.0);
    this.scene.add(this.hemi);
    // environment for wet outdoor surfaces only: low orange cloud glow, a band of city at the horizon
    const eq = canvasTex(256, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2a2018'); g.addColorStop(0.42, '#3c2c20'); g.addColorStop(0.5, '#4a3628'); g.addColorStop(0.53, '#0c0a09'); g.addColorStop(1, '#050505');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < 0.7 ? 'rgba(255,190,110,.5)' : 'rgba(170,200,255,.4)'; c.fillRect(Math.random() * w, h * 0.43 + Math.random() * h * 0.09, 1, 1); }
    }, { wrap: false });
    eq.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(G.renderer.r);
    const env = pm.fromEquirectangular(eq).texture;
    pm.dispose();
    this.env = env;
    for (const [k, v] of [['puddle', 1.0], ['asphalt', 0.7], ['pavers', 0.55], ['sidewalk', 0.45], ['car_paint', 0.8], ['car_paint2', 0.8], ['car_paint3', 0.8], ['car_glass', 1.0], ['granite', 0.4], ['curb', 0.3], ['glass', 0.6], ['lamp_pole', 0.4]]) {
      const m = M(k); m.envMap = env; m.envMapIntensity = v; m.needsUpdate = true;
    }
  }
  setVisible(ext, shell) {
    this.group.visible = ext; this.shell.visible = shell; this.rain.visible = ext; this.cloud.visible = ext;
    // the headlights stay in the scene and go dark instead: hiding a light changes the light count, and
    // every material in view would recompile for it (a freeze the first time you pass between inside and out)
    this.extVis = ext;
  }
  update(dt) {
    const t = (this.rainU.time.value += dt);
    const cam = G.cam;
    this.rainU.cam.value.copy(cam.position);
    const fl = G.flashlight;
    if (fl) { this.rainU.fpos.value.copy(fl.pos); this.rainU.fdir.value.copy(fl.dir); this.rainU.fon.value = fl.level; }
    this.cloudMat.map.offset.x = t * 0.0012; this.cloudMat.map.offset.y = t * 0.0005;
    // headlights
    for (const h of this.heads || []) h.intensity = G.flag('carOff') || this.extVis === false ? 0 : 110;
    // lightning: a few flickers, thunder after a delay
    this.lightT -= dt;
    if (this.lightT <= 0) {
      this.lightT = 24 + Math.random() * 40;
      const dist = 0.6 + Math.random() * 3.5;
      let tt = 0;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { tt += 0.05 + Math.random() * 0.12; this.flashSeq.push({ t: tt, v: (0.5 + Math.random() * 0.5) * (1.4 - dist * 0.25), d: 0.05 + Math.random() * 0.08 }); }
      if (G.audio) G.audio.play('thunder', { delay: dist * 1.2, vol: 1.1 - dist * 0.18, dist, rev: 0.4 });
      this.flashT = 0;
    }
    let L = 0;
    if (this.flashSeq.length) {
      this.flashT += dt;
      for (const f of this.flashSeq) if (this.flashT > f.t && this.flashT < f.t + f.d) L = Math.max(L, f.v);
      if (this.flashT > this.flashSeq[this.flashSeq.length - 1].t + 0.3) this.flashSeq = [];
    }
    this.lightning = L;
    G.lightning = L;
    this.hemi.intensity = 0.04 + L * 2.2;
    this.rainU.flash.value = L;
    this.cloudMat.color.setRGB(0.165 + L * 0.8, 0.14 + L * 0.8, 0.125 + L * 0.8);
  }
}
