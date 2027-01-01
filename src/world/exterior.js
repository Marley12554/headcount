// The campus around the tower, in the woods at the end of a private road: the road in and its gate and
// gatehouse, the plaza, the parking lot (carpark.js), the service entrance and its ramp (service.js), the loading dock, a
// chain-link fence round the clearing with the forest behind it, rain, lightning, and the tower's facade shell above
// the lobby.
import { BMU, EXEC, ROOF, ROOF_Y } from './tower.js';
import './facade.js';
import * as THREE from 'three';
import { Builder } from './builder.js';
import { M, defineMat } from '../render/materials.js';
import { canvasTex, tex, cnv, fbm, whiteNoise, label } from '../render/textures.js';
import { Forest, fbm2, floorTex } from './forest.js';
import { antiTile } from '../render/antitile.js';
import { chainlink } from '../render/chainlink.js';
import { Grass } from './grass.js';
import { G } from '../game/state.js';
import { clamp, mulberry32, rr, smooth } from '../util.js';
import { pushBox } from './stair.js';
import * as P from './props.js';
import { makePuddle } from './puddle.js';
import { RAMP_X, RAMPS, buildLot, islandRects, ISLANDS, LOT_E, LOT_W, onIsland, onRampUp, rampY } from './carpark.js';
import { YARD_W, buildService, canopy } from './service.js';
import { RAMP, APRON, rampDown } from './ramp.js';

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
defineMat('hydrant_red', () => new THREE.MeshStandardMaterial({ color: 0x8e1810, roughness: 0.55, metalness: 0.15 }));
defineMat('hydrant_cap', () => new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.5, metalness: 0.4 }));
defineMat('hivis', () => new THREE.MeshStandardMaterial({ color: 0xb8c21c, roughness: 0.8 }));
defineMat('brick', () => { const t = brickTex(); t.repeat.set(1, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); });
defineMat('granite', () => new THREE.MeshStandardMaterial({ color: 0x2c2b2a, roughness: 0.3, metalness: 0.1 }));
// flagpoles: brushed aluminium gone dull, a gilt ball, white rope gone grey. Little metalness: out here there's nothing bright
// for a metal to reflect, and it would only go black
defineMat('flagpole', () => new THREE.MeshStandardMaterial({ color: 0x6b6f72, roughness: 0.55, metalness: 0.25 }));
defineMat('flagpole_ball', () => new THREE.MeshStandardMaterial({ color: 0xb8892c, roughness: 0.35, metalness: 0.35 }));
defineMat('halyard', () => new THREE.MeshStandardMaterial({ color: 0x8a8475, roughness: 1 }));
defineMat('lamp_pole', () => new THREE.MeshStandardMaterial({ color: 0x222426, roughness: 0.6, metalness: 0.6 }));
defineMat('em_amber', () => new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffa020, emissiveIntensity: 0, roughness: 0.4 }));
defineMat('em_head', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff6e0, emissiveIntensity: 1.6, roughness: 0.3 }));
defineMat('em_bulb', () => new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xdde6ff, emissiveIntensity: 2, roughness: 0.3 }));
defineMat('paint_line', () => new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.7 }));
defineMat('paint_yellow', () => new THREE.MeshStandardMaterial({ color: 0x8f7420, roughness: 0.7 }));
defineMat('puddle', () => new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.9 }));
defineMat('chainlink', () => chainlink());
// what the grounds have gone back to where nobody mows: thatch, dead grass and bare dirt
defineMat('turf', () => antiTile(new THREE.MeshStandardMaterial({ map: floorTex(), color: 0xd8d2c2, roughness: 1 }), { size: 2.6, world: true, dirt: 0.45, turf: 1 }));
// the clearing: everything inside the fence. R1 is the campus, R2 the road in up to its gate
const R1 = [LOT_W - 1, -31, 66, 44], R2 = [14, -47, 32, -31];
// rough grass inside the fence, at the plaza's height
// the back wing's outline on the ground (levels/lobbywing.js), and over it and the loading dock the second storey, the tower's full
// width (levels/f11.js): from UNDER, its underside, to a flat roof at BACK_Y
const WING = [0.4, 35.0, 29.6, 42.6], BACK = [0.4, 35.6, 47.6, 42.6], UNDER = 3.66, BACK_Y = 8.0;
const BACK_POSTS = [[32.3, 42.15], [44.9, 42.15], [44.9, 39.0]]; // what holds its corner up, over the dock
const VERGES = [[R1[0], -31, 19, -29], [29, -31, 66, -29], [R1[0], -29, LOT_W, 43], [R1[0], 43, -4, 44], [54, 43, 66, 44], [65, -29, 66, 43], [14, -47, 19, -31], [29, -47, 32, -31]];
// the rest of the ground at that height. LAWN: grass and dirt (the strip between the plaza and the road, the ground along
// the tower's blind west side and behind the lobby's back wing, where nobody ever had to walk). WALKS: poured concrete, only
// where the site needs a way: car park to plaza (with a spur to Stair B's exit), plaza to the side door, round the service
// ramp and the service lane at the back. The plaza is brick, and runs out to the road in front of the entrance; the car park's
// two ramps come up through its west edge
const LAWN = [[-4, -17, 18, -14], [30, -17, YARD_W, -14], [-2.2, 0.4, 0.4, 27.5], [-2.2, 29.5, 0.4, 35.6], [-4, 35.6, 0.4, 42.6], [-4, 42.6, 29.6, 44]];
const WALKS = [[-4, 0.4, -2.2, 35.6], [-2.2, 27.5, 0.4, 29.5], [47.6, 0.4, YARD_W, RAMP.z0], [47.6, RAMP.z0, 49, APRON.n - 0.1], [53.3, RAMP.z0, 54, 34.3], [47.6, 34.3, 54, 35.6], [29.6, 35.6, 54, 44]];
const PLAZA = [[RAMP_X[1], -14, YARD_W, 0.4], [18, -17, 30, -14], ...[-14, ...RAMPS.flat(), 0.4].reduce((o, z, i, a) => (i % 2 ? [...o, [LOT_E, a[i - 1], RAMP_X[1], z]] : o), [])];
// the garden beds, [middle x, z, width, depth]: a low granite edge you step up over, and soil
const BEDS = [[3.56, -3, 4, 1.6], [39.5, -3, 4, 1.6], [44.94, -7, 1.6, 5], [3.56, -11, 4, 1.6], [39.5, -11, 4, 1.6]], BED_H = 0.15;
const inBed = (x, z, m = 0) => BEDS.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 - m && Math.abs(z - bz) < d / 2 - m);
// forest floor at the same height just outside it, before the ground starts to roll
const OUTSTRIPS = [[R1[0] - 2.5, -33.5, R1[0], 46.5], [R1[0], 44, 68.5, 46.5], [66, -33.5, 68.5, 44], [R1[0], -33.5, 11.5, -31], [11.5, -49.5, 14, -31], [34.5, -33.5, 66, -31], [32, -49.5, 34.5, -31], [14, -49.5, 19.5, -47], [28.5, -49.5, 32, -47]];
// the road out, past the gate, away through the trees
const ROAD = [[24, -47], [24, -78], [27.5, -112], [38, -150], [56, -198], [82, -252], [112, -310]];
const rectDist = (R, x, z) => {
  const dx = Math.max(R[0] - x, 0, x - R[2]), dz = Math.max(R[1] - z, 0, z - R[3]);
  if (dx || dz) return Math.hypot(dx, dz);
  return -Math.min(x - R[0], R[2] - x, z - R[1], R[3] - z);
};
const FOG_RAIN = 0x191a1f, FOG_IN = 0x0b0a09;
// a clear night: the sky at the horizon, which the far trees fade into (the sky dome meets it exactly there,
// so there's no pale band where the woods end)
const FOG_CLEAR = 0x10141d;
const FOG_WOODS = () => (G.rain ? FOG_RAIN : FOG_CLEAR);
// the clear night sky: deepening blue-black overhead, stars thinning toward the horizon, a dim crescent moon
const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`;
const SKY_FS = `
uniform vec3 horizon, zenith, moonDir; uniform float time;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float stars(vec3 d, float scale, float keep){
  // a cube map of cells; one star at a random spot in some of them
  vec3 a = abs(d); vec2 uv; float f;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; f = d.x > 0.0 ? 1.0 : 2.0; }
  else if (a.y > a.z) { uv = d.xz / a.y; f = d.y > 0.0 ? 3.0 : 4.0; }
  else { uv = d.xy / a.z; f = d.z > 0.0 ? 5.0 : 6.0; }
  vec2 g = uv * scale, c = floor(g), o = fract(g);
  float r = h21(c + f * 17.0);
  if (r < keep) return 0.0;
  vec2 sp = vec2(h21(c + f * 3.1 + 7.0), h21(c + f * 5.7 + 11.0)) * 0.7 + 0.15;
  float dd = length(o - sp) * 300.0 / scale;
  float mag = pow(h21(c * 1.7 + f), 6.0);
  float tw = 0.85 + 0.15 * sin(time * (1.3 + r * 3.0) + r * 40.0);
  return smoothstep(1.4, 0.0, dd) * (0.08 + mag * 0.9) * tw;
}
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, h));
  float ext = smoothstep(0.02, 0.25, h);
  col += vec3(0.78, 0.82, 0.95) * (stars(d, 300.0, 0.988) * 0.6 + stars(d, 110.0, 0.975)) * ext * 0.55;
  // the moon: a thin crescent, lit from below the horizon on one side
  float md = acos(clamp(dot(d, moonDir), -1.0, 1.0));
  float R = 0.014;
  if (md < R * 1.2) {
    vec3 up = normalize(cross(cross(moonDir, vec3(0.0, 1.0, 0.0)), moonDir));
    vec3 rt = normalize(cross(moonDir, up));
    vec2 q = vec2(dot(d - moonDir, rt), dot(d - moonDir, up)) / R;
    float disk = smoothstep(1.0, 0.93, length(q));
    float shadow = smoothstep(1.0, 0.9, length(q - vec2(0.42, 0.24)));
    col += vec3(0.62, 0.62, 0.56) * disk * (1.0 - shadow) + vec3(0.02, 0.02, 0.025) * disk * shadow;
  }
  // a faint haze round it
  col += vec3(0.05, 0.055, 0.07) * exp(-md * 18.0) * 0.5;
  gl_FragColor = vec4(col, 1.0);
}`;
const inRect = (R, x, z) => x >= R[0] && x <= R[2] && z >= R[1] && z <= R[3];
defineMat('grate', () => {
  const t = canvasTex(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(70,72,74,1)';
    for (let i = 0; i < 4; i++) { c.fillRect(i * 16, 0, 3, h); c.fillRect(0, i * 16, w, 2); }
  }, { wrap: true });
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.7 });
});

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
  if (vW.x > 0.3 && vW.x < 47.7 && vW.z > 35.0 && vW.z < 42.7 && vW.y < 8.1 && (vW.x < 29.7 || vW.y > -0.3)) discard; // the back of the building, and the dry ground under it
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
    this.R1 = R1; this.R2 = R2; this.ROAD = ROAD;
    // where the crickets sing: in the grass and trees just past the fence all the way round, along both sides
    // of the road out, and a far ring deep in the woods. Never on the building or the paved lot.
    {
      const near = [], far = [], [x0, z0, x1, z1] = R1;
      let k = 0;
      const ring = (out, step, list, jit) => {
        const per = [[x0 - out, z0 - out, x1 + out, z0 - out], [x1 + out, z0 - out, x1 + out, z1 + out], [x1 + out, z1 + out, x0 - out, z1 + out], [x0 - out, z1 + out, x0 - out, z0 - out]];
        for (const [ax, az, bx, bz] of per) {
          const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step));
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n, h = Math.sin(++k * 12.9898) * 43758.5453, fr = h - Math.floor(h);
            const x = ax + (bx - ax) * t + (fr - 0.5) * jit, z = az + (bz - az) * t + (fr - 0.5) * jit;
            // keep the road out clear: the gate opening and the road's own strip
            if (z < z0 && x > R2[0] - 2 && x < R2[2] + 2 && out < 20) continue;
            list.push({ x, y: 0.3, z });
          }
        }
      };
      ring(6, 19, near, 4);
      // both sides of the road, out past the gate
      for (let i = 1; i < 4; i++) { const [ax, az] = ROAD[i - 1], [bx, bz] = ROAD[i]; const mx = (ax + bx) / 2, mz = (az + bz) / 2, l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l; near.push({ x: mx + nx * 9, y: 0.3, z: mz + nz * 9 }, { x: mx - nx * 9, y: 0.3, z: mz - nz * 9 }); }
      ring(42, 45, far, 10);
      this.cricketSpots = { near, far };
    }
    // where the player can be: the fence's outline (the audits read this too)
    this.bounds = { x0: R1[0], x1: R1[2], z0: R2[1], z1: R1[3] };
    const ext = this;
    this.site = {
      center: [24, 18], radius: 280,
      dist: (x, z) => Math.min(rectDist(R1, x, z), rectDist(R2, x, z)),
      roadDist: (x, z) => ext.roadDist(x, z),
      height: (x, z) => ext.terrain(x, z),
      // the rolling floor mesh: sunk under the clearing and the road, flush under the strips by the fence
      floorY: (x, z) => {
        const d = ext.site.dist(x, z);
        if (d < 0.5) return -9; // below the garage ramp's apron, and below B2 (at -6 it cut through the bottom stairwell's mid landing)
        if (z < -46 && ext.roadDist(x, z) < 5.6) return -0.35;
        if (d < 3.2) return -0.08;
        return ext.terrain(x, z);
      },
    };
    this.zone = {
      kind: 'outside', level: 0,
      collide: (x, z, r) => ext.collide(x, z, r),
      ground: (x, z) => ext.ground(x, z),
      surface: (x, z) => ext.surface(x, z),
      raycast: (o, d, maxT) => ext.raycast(o, d, maxT),
      reverb: 'outside', wet: 0.22,
    };
  }
  // everything out there, in pieces with a breath between them (see game/inpieces.js)
  async make(breathe) {
    this.forest = new Forest(this.group, this.site); await breathe();
    this.build(); await breathe();
    this.buildShell(); await breathe();
    this.buildRain(); await breathe();
    this.buildSky(); await breathe();
  }
  box(x0, z0, x1, z1, h = 3) { const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h }; this.boxes.push(b); return b; }
  fx(o) { const f = { ext: true, ...o, pos: new THREE.Vector3(o.x, o.y, o.z) }; this.fixtures.push(f); return f; }
  // ---------- ground and surfaces ----------
  onRamp(x, z) { return x > 49 && x < 53 && z > RAMP.z0 && z <= RAMP.z1; }
  // (a little in under the wall too: the step in through the shutter is still on it)
  onApron(x, z) { return x > (z < 28 ? 47.6 : 46.6) && x < 53 && z > RAMP.z1 && z < 34; }
  // the strip of rough grass inside the fence (and the road's shoulders up to the gate)
  onVerge(x, z) {
    if (inRect(R1, x, z)) return !(x > LOT_W && x < 65 && z > -29 && z < 43) && !(x > 19 && x < 29 && z < -29) && !(x > -4 && x < 54 && z > 35.6);
    if (inRect(R2, x, z)) return x < 19 || x > 29;
    return false;
  }
  // inside the fence (the campus or the road in up to its gate)
  inClearing(x, z) { return inRect(R1, x, z) || inRect(R2, x, z); }
  roadDist(x, z) {
    let best = 1e9;
    for (let k = 0; k < ROAD.length - 1; k++) {
      const [ax, az] = ROAD[k], [bx, bz] = ROAD[k + 1], vx = bx - ax, vz = bz - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
    return best;
  }
  // the woods' ground: level by the fence and along the road out, rolling further in
  terrain(x, z) {
    const d = this.site.dist(x, z);
    if (d <= 0) return 0;
    let h = (fbm2(x / 80, z / 80, 3) - 0.45) * 9 + (fbm2(x / 20, z / 20, 9) - 0.5) * 1.4;
    h *= smooth(clamp((d - 3) / 35, 0, 1));
    h *= smooth(clamp((this.roadDist(x, z) - 6) / 24, 0, 1));
    return h;
  }
  ground(x, z) {
    if (this.onRamp(x, z)) return rampDown(z);
    if (this.onApron(x, z)) return -4;
    const inside = inRect(R1, x, z) || inRect(R2, x, z);
    if (!inside) return this.terrain(x, z);
    if (this.onVerge(x, z)) return 0;
    if (inBed(x, z)) return BED_H;
    if (onRampUp(x, z)) return rampY(x);
    if (onIsland(x, z)) return 0;
    if (x > -4 && x < (z < RAMP.z0 ? YARD_W : 54) && z > -17 && z < 44) return 0; // plaza, walks, the lane at the back
    return -0.15; // drives, lot, the road in
  }
  surface(x, z) {
    for (const p of this.puddles) { const s = p.at(x, z); if (s) return s; }
    // the ramp carries the runoff down into the garage; everywhere else is just rained-on
    if (G.rain && (this.onApron(x, z) || this.onRamp(x, z))) return 'wet';
    if (this.onVerge(x, z) || LAWN.some((R) => inRect(R, x, z))) return 'grass';
    if (!this.inClearing(x, z)) return 'grass';
    if (inBed(x, z)) return !inBed(x, z, 0.14) ? 'pavement' : this.grass && this.grass.thick(x, z) ? 'crop' : 'soil';
    if (onIsland(x, z)) return 'grass';
    if (onRampUp(x, z)) return 'pavement';
    if (PLAZA.some((R) => inRect(R, x, z))) return 'brick';
    if (this.onApron(x, z) || this.onRamp(x, z)) return 'conc';
    return this.ground(x, z) < -0.07 ? 'asphalt' : 'pavement';
  }
  collide(x, z, r) {
    // the fence's outline (the runs themselves are boxes too, for the road's narrower part)
    const b = this.bounds;
    x = clamp(x, b.x0 + 0.05 + r, b.x1 - 0.05 - r); z = clamp(z, b.z0 + 0.05 + r, b.z1 - 0.05 - r);
    for (let it = 0; it < 3; it++) {
      // the tower itself, except where the bay's shutter stands open (on its own side: without the x, the same strip was
      // open in the west wall too, and you could walk in through it from the car park)
      const wy = this.way, gap = x > 40 && wy && wy.open && z > wy.z0 + 0.05 && z < wy.z1 - 0.05;
      if (!gap) [x, z] = pushBox(x, z, r, 0.4, 0.4, 47.6, 35.6);
      else { [x, z] = pushBox(x, z, r, 0.4, 0.4, 47.6, wy.z0); [x, z] = pushBox(x, z, r, 0.4, wy.z1, 47.6, 35.6); }
      [x, z] = pushBox(x, z, r, ...WING);
      for (const b of this.boxes) [x, z] = pushBox(x, z, r, b.x0, b.z0, b.x1, b.z1);
      for (const c of this.circles) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m) { if (d < 1e-6) x = c.x + m; else { x = c.x + dx / d * m; z = c.z + dz / d * m; } }
      }
      if (this.way) { const p = this.way.collide(x, z, r); if (p) x += p[0]; }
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
    test(0.4, 0.4, 47.6, 35.6, ROOF_Y);
    test(...WING, 4.42); test(...BACK, BACK_Y + 0.42, UNDER);
    for (const b of this.boxes) if (!b.see) test(b.x0, b.z0, b.x1, b.z1, b.h);
    if (best >= maxT) return null;
    return { t: best, n };
  }
  // ---------- what grows ----------
  // rough grass on the open ground, thinner towards bare patches and thicker by the fence and walls; the beds' tall dry stands
  // with gaps of soil between; weeds along the curbs and where the walls meet the ground, and a few up between the bricks
  plantGrass() {
    const g = this.grass = new Grass(this.group), r = mulberry32(4471);
    const thin = islandRects();
    for (const R of [...LAWN, ...VERGES, ...thin]) {
      const [x0, z0, x1, z1] = R, n = Math.round((x1 - x0) * (z1 - z0) * (thin.includes(R) ? 9 : 17));
      for (let k = 0; k < n; k++) {
        const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), f = fbm2(x / 2.3, z / 2.3, 21, 2);
        if (r() > clamp((f - 0.3) * 4.5, 0.1, 1)) continue;
        g.add('lawn', x, 0, z, (0.65 + r() * 0.6) * (0.75 + f * 0.7), r() * 6.28, 0.7 + r() * 0.5);
      }
    }
    for (const [x, z, w, d] of BEDS) {
      const W = w - 0.55, D = d - 0.55, nx = Math.max(2, Math.round(W / 0.4)), nz = Math.max(2, Math.round(D / 0.4));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        if (r() < 0.24) continue;
        const px = x + ((i + 0.5) / nx - 0.5) * W + (r() - 0.5) * 0.24, pz = z + ((j + 0.5) / nz - 0.5) * D + (r() - 0.5) * 0.24;
        g.add('bed', px, BED_H - 0.012, pz, 0.75 + r() * 0.4, r() * 6.28, 0.48 + r() * 0.36);
      }
      for (let k = 0; k < 14; k++) g.add('lawn', x + (r() - 0.5) * (w - 0.35), BED_H - 0.012, z + (r() - 0.5) * (d - 0.35), 0.5 + r() * 0.5, r() * 6.28, 0.8);
    }
    // in the cracks: [from x, z, to x, z, how many]
    for (const [x0, z0, x1, z1, n] of [[-3.9, -13.9, -3.9, 35, 46], [53.88, RAMP.z0 + 0.2, 53.88, 34, 18], [0.6, 0.3, 18, 0.3, 26], [30, 0.3, 47, 0.3, 24], [47.7, 1, 47.7, 7.4, 8], [47.7, 9.6, 47.7, APRON.n - 0.4, 14], [30, 35.75, 53, 35.75, 20], [18, -14, 18, -16.8, 5], [30, -14, 30, -16.8, 5]])
      for (let k = 0; k < n; k++) { const t = r(), x = x0 + (x1 - x0) * t + (r() - 0.5) * 0.06, z = z0 + (z1 - z0) * t + (r() - 0.5) * 0.06; if (onRampUp(Math.max(x, LOT_E + 0.01), z)) continue; g.add('lawn', x, 0, z, 0.3 + r() * 0.6, r() * 6.28, 0.7 + r() * 0.5); }
    for (let k = 0; k < 90; k++) {
      const x = -3.5 + r() * 52, z = Math.round((-13.8 + r() * 13.8) * 10) / 10;
      if (onRampUp(x, z) || Math.abs(x - 24) < 3 || Math.hypot(x - 11, z + 7) < 3.4 || inBed(x, z, -0.1)) continue;
      g.add('lawn', x, 0, z, 0.22 + r() * 0.35, r() * 6.28, 0.7 + r() * 0.4);
    }
    // up through the joints of the concrete (they're 1.5 m apart, from 0)
    for (const [x0, z0, x1, z1] of WALKS) for (let k = 0; k < (x1 - x0) * (z1 - z0) * 0.35; k++) {
      let x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (r() < 0.5) x = Math.round(x / 1.5) * 1.5; else z = Math.round(z / 1.5) * 1.5;
      if (x > x0 && x < x1 && z > z0 && z < z1) g.add('lawn', x, 0, z, 0.2 + r() * 0.4, r() * 6.28, 0.7 + r() * 0.4);
    }
  }
  // three flagpoles in a row by the drive, the middle one taller, their flags long gone: a tapered pole out of a flared collar on
  // a round footing, a pulley and a gilt ball at the top, and the rope still on each, down one side and tied off on its cleat
  flagpoles(B) {
    for (const [i, x] of [27, 30, 33].entries()) {
      const z = -13, H = i === 1 ? 10.6 : 9.6, r0 = 0.085, r1 = 0.042, side = i === 1 ? -1 : 1; // (it tapers above 3 m, as they do)
      B.cyl('ce_conc', x, 0.06, z, 0.36, 0.38, 0.12, 24);
      B.cyl('flagpole', x, 0.135, z, 0.2, 0.225, 0.03, 24); B.cyl('flagpole', x, 0.2, z, 0.098, 0.19, 0.1, 24); B.cyl('flagpole', x, 0.27, z, 0.098, 0.098, 0.04, 20);
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; B.cyl('steel_dark', x + Math.cos(a) * 0.285, 0.13, z + Math.sin(a) * 0.285, 0.017, 0.017, 0.03, 6); }
      B.cyl('flagpole', x, 1.6, z, r0, r0, 2.96, 16); B.cyl('flagpole', x, (3 + H) / 2, z, r1, r0, H - 3, 16);
      // the head: a cap, the pulley's arm and wheel out over the rope, a short neck and the ball
      B.cyl('flagpole', x, H + 0.03, z, 0.062, 0.062, 0.08, 16); B.cyl('flagpole', x, H + 0.1, z, 0.022, 0.03, 0.07, 10); B.sphere('flagpole_ball', x, H + 0.24, z, 0.125);
      const out = 0.13; B.box('flagpole', x + side * 0.09, H + 0.0, z, 0.12, 0.035, 0.05); B.cyl('steel_dark', x + side * out, H - 0.035, z, 0.045, 0.045, 0.022, 14, Math.PI / 2);
      // the cleat, at chest height: a stem and two horns
      const cy = 1.32, cx = x + side * (r0 + 0.045); B.box('flagpole', x + side * (r0 + 0.018), cy - 0.02, z, 0.05, 0.04, 0.03); B.cyl('flagpole', cx, cy, z, 0.011, 0.011, 0.19, 8);
      // the rope: over the wheel and down, both falls a hand apart where they leave it and together at the cleat, a little slack in them
      const top = H - 0.035, N = 14, rope = 0.0085;
      for (const s of [-1, 1]) {
        let p = [x + side * out + s * 0.045, top, z];
        for (let k = 1; k <= N; k++) { const t = k / N, y = top + (cy - top) * t, sag = Math.sin(Math.PI * t) * (s > 0 ? 0.07 : 0.03); const q = [x + side * (out + (r0 + 0.045 - out) * t + sag) + s * 0.045 * (1 - t), y, z + s * 0.012 * t + (s > 0 ? 0.03 : -0.02) * Math.sin(Math.PI * t)]; B.pipe('halyard', p, q, rope, 5); p = q; }
        // the snap hooks a flag would clip to, brought down and left there
        const hy = s > 0 ? 2.05 : 2.6, t = (hy - top) / (cy - top), hx = x + side * (out + (r0 + 0.045 - out) * t + Math.sin(Math.PI * t) * (s > 0 ? 0.07 : 0.03)) + s * 0.045 * (1 - t); B.cyl('flagpole_ball', hx, hy, z + (s > 0 ? 0.03 : -0.02) * Math.sin(Math.PI * t) + s * 0.012 * t, 0.014, 0.014, 0.07, 8);
      }
      // figure-eights round the horns, and the tail left hanging
      for (let k = 0; k < 4; k++) { const d = 0.012 + k * 0.012, e = k % 2 ? 1 : -1; B.pipe('halyard', [cx + side * d, cy + 0.075, z - e * 0.018], [cx + side * d, cy - 0.075, z + e * 0.018], rope, 5); }
      B.pipe('halyard', [cx + side * 0.02, cy - 0.07, z + 0.02], [cx + side * 0.035, cy - 0.52, z + 0.035], rope, 5); B.pipe('halyard', [cx + side * 0.035, cy - 0.52, z + 0.035], [cx + side * 0.03, cy - 0.68, z + 0.01], rope, 5); B.sphere('halyard', cx + side * 0.03, cy - 0.685, z + 0.01, 0.016);
      this.circles.push({ x, z, r: 0.38 });
    }
  }
  // ---------- build ----------
  build() {
    const B = new Builder(); B.zstep = 0.0012; B.zsteps = 4;
    // ground: asphalt under the whole clearing (it stops at the tower's footprint and at the garage ramp cut,
    // so it never runs through the stair shaft, the lobby or over the ramp), paving and grass on top
    for (const [x0, z0, x1, z1] of [
      [R1[0], -31, 66, 0.4], [14, -47, 32, -31],
      [R1[0], 0.4, 0.4, 35.6], [47.6, 0.4, 66, RAMP.z0],
      [47.6, RAMP.z0, 48.9, APRON.n - 0.1], [53.3, RAMP.z0, 66, 34.3], [47.6, 34.3, 66, 35.6], [R1[0], 35.6, 66, 44],
    ]) B.flat('asphalt', x0, z0, x1, z1, -0.15);
    // paint: the front drive's centre line, the road in
    { const x0 = LOT_W + 1, x1 = 65; for (const z of [-22.88, -23.12]) B.box('paint_yellow', (x0 + x1) / 2, -0.149, z, x1 - x0, 0.002, 0.1); }
    for (let z = -46; z < -30; z += 6) B.box('paint_yellow', 24, -0.149, z + 1.5, 0.1, 0.002, 3);
    // plaza (pavers) in front of the tower and around the east side. The paving lies 3 mm proud of the tower's
    // floor slab, which runs out under the wall to the facade line: at 0 they flickered against each other at
    // every column base and doorway. The curbs stand 3 mm proud of the paving for the same reason
    for (const v of PLAZA) B.flat('pavers', ...v, 0.003);
    for (const v of WALKS) B.flat('sidewalk', ...v, 0.003);
    for (const v of [...LAWN, ...VERGES, ...ISLANDS]) B.flat('turf', ...v, 0.003);
    this.plantGrass();
    // each curb sits on the raised side of the step, its face exactly where the asphalt drops
    { const e = [-17, ...RAMPS.flat(), 43]; for (let i = 0; i < e.length; i += 2) B.box('curb', LOT_E + 0.05, -0.165, (e[i] + e[i + 1]) / 2, 0.06, 0.167, e[i + 1] - e[i] - 0.04); } // (open at the car park's ramps)
    B.box('curb', YARD_W - 0.04, -0.17, (RAMP.z0 - 17) / 2, 0.08, 0.176, RAMP.z0 + 17); B.box('curb', 53.96, -0.17, (RAMP.z0 + 43) / 2, 0.08, 0.176, 43 - RAMP.z0); B.box('curb', 53.65, -0.17, RAMP.z0 + 0.04, 0.54, 0.176, 0.08);
    B.box('curb', (YARD_W - 4) / 2, -0.17, -16.96, YARD_W + 4, 0.176, 0.08);
    B.box('curb', (LOT_W + 19) / 2, -0.17, -29.04, 19 - LOT_W, 0.176, 0.08); B.box('curb', 47, -0.17, -29.04, 36, 0.176, 0.08);
    B.box('curb', LOT_W - 0.04, -0.17, 7, 0.08, 0.176, 72); B.box('curb', 65.04, -0.17, 7, 0.08, 0.176, 72);
    B.box('curb', (LOT_W + LOT_E) / 2, -0.17, 43.04, LOT_E - LOT_W, 0.176, 0.08); B.box('curb', 59.5, -0.17, 43.04, 11, 0.176, 0.08);
    B.box('curb', 18.96, -0.17, -38, 0.08, 0.176, 18); B.box('curb', 29.04, -0.17, -38, 0.08, 0.176, 18);
    // -------- the plaza --------
    // fountain (dry) west of the entry
    B.cyl('granite', 11, 0.25, -7, 3.2, 3.3, 0.5, 32);
    B.cyl('ce_conc', 11, 0.51, -7, 2.9, 2.9, 0.02, 32);
    B.cyl('granite', 11, 0.9, -7, 0.35, 0.45, 1.0, 12);
    B.cyl('granite', 11, 1.45, -7, 0.9, 0.5, 0.12, 16);
    P.papers(B, 11, -7.5, { n: 9, seed: 3, spread: 3.5, y: 0.526 });
    this.circles.push({ x: 11, z: -7, r: 3.3 });
    // garden beds, each centred on a bay of the facade behind it (between two pilasters), so it lines up with the building
    // from the plaza. Across the plaza they're centred on its middle line (z -7, halfway between the street side at -14 and
    // the tower at 0.4, through the fountain): the pairs either side of it, the long one at the east end on it. A step high,
    // no more, so you can walk up onto them and through what grows there (ground() has their height, plantGrass the plants)
    for (const [x, z, w, d] of BEDS) {
      B.box('soil_bed', x, 0.02, z, w - 0.2, BED_H - 0.032, d - 0.2);
      for (const e of [-1, 1]) { B.box('granite', x, 0, z + e * (d / 2 - 0.06), w, BED_H, 0.12); B.box('granite', x + e * (w / 2 - 0.06), 0, z, 0.12, BED_H, d - 0.24); }
    }
    this.flagpoles(B);
    // monument sign
    B.box('granite', 42, 0, -13, 7, 1.1, 0.7);
    const sign = canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#2c2b2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#9b9384'; c.font = '300 50px Helvetica Neue, Arial'; c.textAlign = 'center'; c.fillText('HAVERLY MUTUAL', w / 2, 58); c.font = '16px Arial'; c.fillText('4400  CAPSTAN  AVENUE', w / 2, 84); });
    B.plane(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.35, metalness: 0.2 }), 42, 0.6, -13.355, 6.6, 1.0, Math.PI);
    this.box(38.5, -13.35, 45.5, -12.65, 1.1);
    // benches
    for (const [x, z] of [[18, -12], [30, -9]]) { B.box('desk_dark', x, 0.42, z, 2.0, 0.06, 0.5); B.box('lamp_pole', x - 0.8, 0, z, 0.06, 0.42, 0.4); B.box('lamp_pole', x + 0.8, 0, z, 0.06, 0.42, 0.4); this.box(x - 1, z - 0.25, x + 1, z + 0.25, 0.5); }
    // entrance canopy
    B.box('steel_dark', 24, 3.6, -1.4, 10, 0.25, 3.6);
    for (const x of [19.2, 28.8]) { B.cyl('steel_dark', x, 1.8, -2.9, 0.1, 0.1, 3.6, 10); this.circles.push({ x, z: -2.9, r: 0.14 }); }
    // side door canopy, its bulb long gone: it's an exit, and nothing about it should call you over
    canopy(B, 47.63, 2.74, 8.5, Math.PI / 2, { w: 1.7, d: 1.12 });
    // Stair B's exit on the west side: a flush steel door with no handle out here (it only opens from the stairs), a
    // small canopy and a sign
    for (const s of [-1, 1]) B.box('steel_dark', 0.36, 0, 28.5 + s * 0.56, 0.1, 2.18, 0.08);
    B.box('steel_dark', 0.36, 2.1, 28.5, 0.1, 0.08, 1.2);
    B.box('door_steel', 0.375, 0, 28.5, 0.05, 2.1, 1.04);
    canopy(B, 0.37, 2.74, 28.5, -Math.PI / 2, { w: 1.5, d: 0.9, rod: 0.62 });
    B.plane(new THREE.MeshStandardMaterial({ map: label('EXIT ONLY  ·  NO ENTRY', { w: 512, h: 96, bg: '#1d2a22', fg: '#cfe8d8', font: 'bold 40px Arial' }), roughness: 0.6 }), 0.345, 1.55, 28.5, 0.6, 0.11, -Math.PI / 2);
    // -------- the service yard: where the east drive ends at the back fence --------
    // The service drive round the east side turns west along the back to the loading dock; past the turn it used
    // to run on into the fence for no reason. That end is now the building's bin store, east of the turn and
    // clear of the way to the dock: a concrete pad in a three-sided block enclosure open to the drive, a big
    // dumpster, the recycling carts and a stack of pallets inside, and a hatched no-parking box in front of it
    {
      const Y = -0.15, X0 = 59.4, X1 = 64.6, Z0 = 37.4, Z1 = 42.8, H = 1.8, T = 0.2;
      B.box('ce_conc', (X0 + X1) / 2, Y, (Z0 + Z1) / 2, X1 - X0, 0.035, Z1 - Z0);
      B.box('wall_conc', X0 + T / 2, Y, (Z0 + Z1) / 2, T, H, Z1 - Z0); this.box(X0, Z0, X0 + T, Z1, H);
      B.box('wall_conc', X1 - T / 2, Y, (Z0 + Z1) / 2, T, H, Z1 - Z0); this.box(X1 - T, Z0, X1, Z1, H);
      B.box('wall_conc', (X0 + X1) / 2, Y, Z1 - T / 2, X1 - X0 - 2 * T, H, T); this.box(X0, Z1 - T, X1, Z1, H);
      for (const x of [X0 + T / 2, X1 - T / 2]) B.box('wall_conc', x, Y + H, (Z0 + Z1) / 2, T + 0.04, 0.06, Z1 - Z0 + 0.04); // caps
      B.box('wall_conc', (X0 + X1) / 2, Y + H, Z1 - T / 2, X1 - X0 - 2 * T - 0.02, 0.06, T + 0.04);
      // steel bollards guarding the open end's corners
      for (const x of [X0 + 0.35, X1 - 0.35]) { B.cyl('yellow_metal', x, Y + 0.5, Z0 - 0.25, 0.08, 0.08, 1.0, 12); this.circles.push({ x, z: Z0 - 0.25, r: 0.1 }); }
      // two front-load dumpsters against the back wall, lids shut, fork pockets on the sides
      for (const [x, lidUp] of [[60.85, 0.12]]) {
        const W = 2.0, D = 1.25, Hd = 1.25, z = Z1 - T - 0.15 - D / 2;
        B.box('dumpster', x, Y + 0.12, z, W, Hd, D);
        B.box('dumpster', x, Y + 0.12 + Hd - 0.06, z, W + 0.06, 0.08, D + 0.06); // rolled rim
        B.box('rubber', x, Y + 0.12 + Hd + 0.02, z - D / 4, W - 0.06, 0.04, D / 2 + 0.02, 0, -lidUp); // lids, the front one a little open
        B.box('rubber', x, Y + 0.12 + Hd + 0.02, z + D / 4, W - 0.06, 0.04, D / 2 - 0.02);
        for (const sx of [-1, 1]) B.box('steel_dark', x + sx * (W / 2 + 0.05), Y + 0.75, z, 0.1, 0.14, D * 0.7); // fork pockets
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('rubber', x + sx * (W / 2 - 0.15), Y + 0.06, z + sz * (D / 2 - 0.15), 0.06, 0.06, 0.06, 10, Math.PI / 2);
        this.box(x - W / 2 - 0.1, z - D / 2, x + W / 2 + 0.1, z + D / 2, Y + 1.45);
      }
      // the recycling carts by the east wall
      for (const [x, z, ry] of [[63.0, 42.05, 0.1], [63.8, 42.0, -0.08]]) {
        B.box('recycle_blue', x, Y + 0.08, z, 0.6, 0.95, 0.7, ry); B.box('recycle_blue', x, Y + 1.03, z, 0.64, 0.05, 0.74, ry);
        this.box(x - 0.35, z - 0.4, x + 0.35, z + 0.4, Y + 1.08);
      }
      // pallets stacked inside, by the east wall
      for (let k = 0; k < 4; k++) {
        const py = Y + 0.035 + k * 0.112, ry = (k % 2 ? 0.05 : -0.03);
        for (const dz of [-0.5, 0, 0.5]) B.box('plywood', 63.6, py, 38.7 + dz, 1.0, 0.09, 0.1, ry);
        for (let j = 0; j < 5; j++) B.box('plywood', 63.6 + (j - 2) * 0.24, py + 0.09, 38.7, 0.14, 0.022, 1.2, ry);
      }
      this.box(63.05, 38.05, 64.15, 39.35, Y + 0.45);
      // no parking: a yellow-hatched box on the drive in front of it
      const hz0 = 34.4, hz1 = Z0 - 0.4;
      for (const [x0, z0, x1, z1] of [[X0, hz0, X1, hz0 + 0.1], [X0, hz1 - 0.1, X1, hz1], [X0, hz0, X0 + 0.1, hz1], [X1 - 0.1, hz0, X1, hz1]]) B.box('paint_yellow', (x0 + x1) / 2, Y + 0.001, (z0 + z1) / 2, x1 - x0, 0.002, z1 - z0);
      for (let x = X0 + 0.8; x < X1 - 0.3; x += 1.0) B.box('paint_yellow', x, Y + 0.001, (hz0 + hz1) / 2, 0.1, 0.002, (hz1 - hz0) * 1.12, 0.7);
    }
    // -------- sodium lights: along the drives and the road in (the car park has its own) --------
    // axis: the arm reaches along z (face +-1) or along x
    const lamp = (x, z, face, on, flick, axis = 'z') => {
      // stands on whatever is under it (the drives are a curb below the verges and the plaza)
      const gy = this.ground(x, z);
      B.push(x, gy, z, axis === 'x' ? Math.PI / 2 : 0);
      B.cyl('lamp_pole', 0, 3.5, 0, 0.07, 0.11, 7, 8);
      B.box('lamp_pole', 0, 6.9, face * 0.8, 0.12, 0.12, 1.6);
      B.box('lamp_pole', 0, 6.8, face * 1.55, 0.35, 0.12, 0.6);
      const m = on ? M('em_sodium') : M('plastic_gray');
      B.box(m, 0, 6.79, face * 1.55, 0.3, 0.01, 0.5);
      B.pop();
      this.circles.push({ x, z, r: 0.15 });
      const hx = axis === 'x' ? x + face * 1.55 : x, hz = axis === 'x' ? z : z + face * 1.55;
      // high-pressure sodium: warm, but its light falls off within a few metres of the pole
      if (on) this.fx({ x: hx, y: gy + 6.3, z: hz, color: 0xffbe85, intensity: 45, dist: 15, flicker: flick || 'steady', on: true });
    };
    lamp(9, -16.6, -1, true, 'buzz'); lamp(33, -16.6, -1, true); lamp(44.2, -16.6, -1, true);
    lamp(12, -29.8, 1, false); lamp(44, -29.8, 1, true, 'dying'); lamp(-4, -29.8, 1, false);
    lamp(-28, -29.8, 1, false); lamp(64.6, 10, -1, false); lamp(64.6, 34, -1, true, 'buzz');
    lamp(16.6, -38.5, 1, true, 'steady', 'x'); lamp(31.4, -33, -1, false, null, 'x');
    // a hydrant and a bin at the plaza's edge
    // (the hydrant used to be a plain box in the fire door paint, which the flashlight washed out to pink)
    {
      const hx = 39, hz = -16.2, R = 'hydrant_red', S = 'hydrant_cap';
      B.cyl(R, hx, 0.03, hz, 0.15, 0.15, 0.06, 16); // bolt flange on the slab
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; B.cyl('steel_dark', hx + Math.cos(a) * 0.125, 0.07, hz + Math.sin(a) * 0.125, 0.012, 0.012, 0.025, 6); }
      B.cyl(R, hx, 0.36, hz, 0.1, 0.11, 0.6, 16); // barrel
      B.cyl(R, hx, 0.5, hz, 0.115, 0.115, 0.04, 16); // the break flange half way up
      B.cyl(R, hx, 0.69, hz, 0.12, 0.12, 0.06, 16); // bonnet rim
      B.cyl(R, hx, 0.76, hz, 0.03, 0.11, 0.08, 16); // dome
      B.cyl('steel_dark', hx, 0.82, hz, 0.022, 0.022, 0.04, 5); // operating nut, five-sided
      // two hose nozzles out the sides and the big pumper nozzle facing the road, each capped, each cap on a chain
      for (const s of [-1, 1]) {
        B.cyl(R, hx + s * 0.14, 0.52, hz, 0.038, 0.038, 0.1, 12, 0, 0, Math.PI / 2);
        B.cyl(S, hx + s * 0.205, 0.52, hz, 0.044, 0.044, 0.035, 6, 0, 0, Math.PI / 2);
        B.box('steel_dark', hx + s * 0.16, 0.44, hz + 0.05, 0.08, 0.006, 0.006, 0, 0, s * 0.8);
      }
      B.cyl(R, hx, 0.44, hz - 0.14, 0.055, 0.055, 0.09, 14, Math.PI / 2);
      B.cyl(S, hx, 0.44, hz - 0.2, 0.062, 0.062, 0.035, 6, Math.PI / 2);
      this.circles.push({ x: hx, z: hz, r: 0.2 });
    }
    B.cyl('plastic_dark', 23, 0.45, -15.4, 0.3, 0.28, 0.9, 12); this.circles.push({ x: 23, z: -15.4, r: 0.32 });
    // -------- west: the parking lot --------
    buildLot(this, B);
    // -------- chain-link fence round the clearing, the forest right behind it --------
    // a mesh panel the length of the run (texture in diamonds, the same everywhere), line posts at most 3 m
    // apart, heavier terminal posts at the ends and a top rail; all of it
    // stands on the verge, and the collision is the run itself
    const MESH = 0.06, FH = 2.4;
    const panel = (x0, z0, x1, z1, y0, y1, u0 = 0) => {
      const len = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0], 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([u0, y0 / MESH, u0 + len / MESH, y0 / MESH, u0 + len / MESH, y1 / MESH, u0, y1 / MESH], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      B.add('chainlink', geo);
    };
    const post = (x, z, r, top, foot = 0) => {
      B.cyl('lamp_pole', x, (top + foot - 0.06) / 2, z, r, r, top - foot + 0.06, 10);
      B.cyl('lamp_pole', x, top + 0.015, z, r + 0.007, r + 0.007, 0.03, 10);
    };
    const fence = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      panel(x0, z0, x1, z1, 0.05, FH - 0.02);
      const n = Math.max(1, Math.ceil(len / 3 - 1e-6));
      for (let i = 0; i <= n; i++) {
        const t = i / n * len, term = i === 0 || i === n;
        post(x0 + ux * t, z0 + uz * t, term ? 0.036 : 0.024, term ? FH + 0.06 : FH + 0.02);
      }
      B.pipe('lamp_pole', [x0, FH, z0], [x1, FH, z1], 0.021);
      // you can't walk through chain-link, but you see (and shine a light) straight through it
      this.box(Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, FH).see = true;
    };
    fence(R1[0], R1[1], R1[0], R1[3]);   // west
    fence(R1[0], R1[3], R1[2], R1[3]);   // north
    fence(R1[2], R1[3], R1[2], R1[1]);   // east
    fence(R1[2], R1[1], R2[2], R1[1]);   // south, east of the road
    fence(R2[2], R2[3], R2[2], R2[1]);   // along the road in, east side
    fence(R2[0], R2[1], R2[0], R2[3]);   // along the road in, west side
    fence(R2[0], R1[1], R1[0], R1[1]);   // south, west of the road
    // the gate: two chain-link leaves on heavy posts, shut across the road and chained in the middle
    const GZ = R2[1], GX0 = 18.55, GX1 = 29.45;
    fence(R2[0], GZ, GX0, GZ); fence(GX1, GZ, R2[2], GZ);
    for (const x of [GX0, GX1]) post(x, GZ, 0.05, 2.7, -0.15);
    const leaf = (xa, xb, hingeX) => {
      const y0 = -0.03, y1 = 2.3, yr = 1.15;
      B.pipe('lamp_pole', [xa, y0, GZ], [xb, y0, GZ], 0.021); B.pipe('lamp_pole', [xa, y1, GZ], [xb, y1, GZ], 0.021);
      B.pipe('lamp_pole', [xa, yr, GZ], [xb, yr, GZ], 0.018);
      B.pipe('lamp_pole', [xa, y0, GZ], [xa, y1, GZ], 0.021); B.pipe('lamp_pole', [xb, y0, GZ], [xb, y1, GZ], 0.021);
      const hb = hingeX < (xa + xb) / 2 ? xa : xb, lb = hb === xa ? xb : xa;
      B.pipe('lamp_pole', [hb, y0, GZ], [lb, yr, GZ], 0.014); B.pipe('lamp_pole', [hb, yr, GZ], [lb, y1, GZ], 0.014);
      panel(Math.min(xa, xb) + 0.02, GZ, Math.max(xa, xb) - 0.02, GZ, y0 + 0.02, y1 - 0.02);
      // hinges round the post
      for (const y of [0.3, 2.0]) B.box('steel_dark', (hingeX + hb) / 2, y, GZ, Math.abs(hb - hingeX) + 0.08, 0.06, 0.07);
    };
    leaf(GX0 + 0.09, 23.975, GX0); leaf(24.025, GX1 - 0.09, GX1);
    // a chain wrapped twice round the two middle uprights, and its padlock
    for (const [y, a] of [[1.02, 0.08], [1.08, -0.06]]) {
      B.box('steel', 24, y, GZ - 0.035, 0.12, 0.012, 0.012, a); B.box('steel', 24, y, GZ + 0.035, 0.12, 0.012, 0.012, -a);
      for (const x of [23.95, 24.05]) B.box('steel', x, y, GZ, 0.012, 0.012, 0.08);
    }
    B.box('steel', 24.0, 0.93, GZ - 0.04, 0.012, 0.1, 0.012);
    B.box('steel_dark', 24.0, 0.83, GZ - 0.045, 0.05, 0.06, 0.025);
    // -------- the gatehouse, on the west shoulder just inside the gate --------
    // a small prefab guard booth: ribbed metal wall panels over a dark kick band, aluminium-framed windows
    // with mullions and sills, a framed steel door with its lever, a flat roof with an overhang, fascia,
    // gutter and downspout, grime run down from the sills; inside, the guard's counter and things
    {
      const x0 = 14.8, x1 = 18.4, z0 = -45.9, z1 = -42.1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
      const Y = 0.14, H = 2.5, lo = 1.0, hi = 2.2, t = 0.08;
      const panelTex = canvasTex(512, 512, (c, w, h) => {
        const r = mulberry32(41);
        c.fillStyle = '#b3ab95'; c.fillRect(0, 0, w, h);
        // ribbed panels: a shallow rib every 1/8, a deeper seam every 1/2
        for (let x = 0; x < w; x += w / 8) { c.fillStyle = 'rgba(255,250,235,0.18)'; c.fillRect(x + 2, 0, 3, h); c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x + 5, 0, 2, h); }
        for (let x = 0; x < w; x += w / 2) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(x, 0, 3, h); }
        // dirt: rain-washed streaks from the top, splash grime near the bottom
        for (let i = 0; i < 70; i++) { const x = r() * w, len = 40 + r() * 260; const g = c.createLinearGradient(0, 0, 0, len); g.addColorStop(0, `rgba(60,52,38,${0.12 + r() * 0.2})`); g.addColorStop(1, 'rgba(60,52,38,0)'); c.fillStyle = g; c.fillRect(x, 0, 1 + r() * 3, len); }
        const gb = c.createLinearGradient(0, h * 0.7, 0, h); gb.addColorStop(0, 'rgba(50,44,32,0)'); gb.addColorStop(1, 'rgba(50,44,32,0.5)'); c.fillStyle = gb; c.fillRect(0, h * 0.7, w, h * 0.3);
        for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(40,34,24,${r() * 0.12})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
      });
      panelTex.wrapS = panelTex.wrapT = THREE.RepeatWrapping;
      const panel = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.7, metalness: 0.15 });
      const kick = 'steel_dark', frame = 'steel_dark', trim = 'painted_metal';
      const streakTex = canvasTex(128, 256, (c, w, h) => {
        const r = mulberry32(42); c.clearRect(0, 0, w, h);
        for (let i = 0; i < 22; i++) { const x = r() * w, len = h * (0.3 + r() * 0.7); const g = c.createLinearGradient(0, 0, 0, len); g.addColorStop(0, `rgba(40,30,18,${0.35 + r() * 0.3})`); g.addColorStop(1, 'rgba(40,30,18,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + r() * 5, len); }
      });
      const streak = new THREE.MeshStandardMaterial({ map: streakTex, transparent: true, depthWrite: false, roughness: 1 });
      // slab and corner posts
      B.box('ce_conc', cx, 0, cz, W + 0.3, Y, D + 0.3);
      for (const [x, z] of [[x0 + 0.05, z0 + 0.05], [x1 - 0.05, z0 + 0.05], [x0 + 0.05, z1 - 0.05], [x1 - 0.05, z1 - 0.05]]) {
        B.box('steel_dark', x, Y, z, 0.1, H, 0.1);
        B.box(trim, x, Y + 0.25, z, 0.13, H - 0.25, 0.13); // corner trim
      }
      // a wall run between two points along x or z: kick band, panelled wall with a window opening, framed glazing
      const wallRun = (ax, az, bx, bz, win, outN) => {
        const alongX = az === bz, L = alongX ? Math.abs(bx - ax) : Math.abs(bz - az);
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, sx = alongX ? L : t, sz = alongX ? t : L;
        const box = (m, y, h, a0 = 0, a1 = L, d = 0, th = t, uv = 0) => {
          const c0 = (alongX ? Math.min(ax, bx) : Math.min(az, bz)) + (a0 + a1) / 2, len = a1 - a0;
          const ox = alongX ? 0 : d * outN, oz = alongX ? d * outN : 0;
          B.box(m, alongX ? c0 : mx + ox, y, alongX ? mz + oz : c0, alongX ? len : th, h, alongX ? th : len, 0, 0, 0, uv);
        };
        box(kick, Y, 0.25, 0, L, 0, t + 0.01);
        if (!win) { box(panel, Y + 0.25, H - 0.25, 0, L, 0, t, 0.5); return; }
        const [w0, w1, n] = win;
        box(panel, Y + 0.25, lo - 0.25, 0, L, 0, t, 0.5);
        box(panel, Y + hi, H - hi, 0, L, 0, t, 0.5);
        if (w0 > 0) box(panel, Y + lo, hi - lo, 0, w0, 0, t, 0.5);
        if (w1 < L) box(panel, Y + lo, hi - lo, w1, L, 0, t, 0.5);
        box('glass_int', Y + lo, hi - lo, w0, w1, 0, 0.012);
        // frame: sill (sloped out past the wall), head, jambs, and mullions dividing the panes
        box(frame, Y + lo - 0.03, 0.03, w0 - 0.04, w1 + 0.04, 0.025, t + 0.07);
        box(frame, Y + hi, 0.04, w0 - 0.02, w1 + 0.02, 0, t + 0.02);
        box(frame, Y + lo, hi - lo, w0, w0 + 0.045, 0, t + 0.02);
        box(frame, Y + lo, hi - lo, w1 - 0.045, w1, 0, t + 0.02);
        for (let k = 1; k < n; k++) { const a = w0 + (w1 - w0) * k / n; box(frame, Y + lo, hi - lo, a - 0.02, a + 0.02, 0, t + 0.02); }
        box(frame, Y + lo + 0.62, 0.03, w0, w1, 0, t + 0.02); // transom rail
        // grime run down the wall from the sill
        const cxs = (alongX ? Math.min(ax, bx) : Math.min(az, bz)) + (w0 + w1) / 2, sw = (w1 - w0) * 0.9;
        const off = t / 2 + 0.004;
        B.plane(streak, alongX ? cxs : mx + outN * off, Y + lo - 0.36, alongX ? mz + outN * off : cxs, sw, 0.62, alongX ? (outN > 0 ? 0 : Math.PI) : (outN > 0 ? Math.PI / 2 : -Math.PI / 2));
      };
      // west: solid; east (the road): three panes; south: two panes; north: the door, then one pane
      B.box(kick, x0 + t / 2, Y, cz, t + 0.01, 0.25, D - 0.2); B.box(panel, x0 + t / 2 + 0.006, Y + 0.25, cz, t, H - 0.25, D - 0.2, 0, 0, 0, 0.5); // panels sit 6 mm inside the post faces
      wallRun(x1 - t / 2 - 0.006, z0 + 0.1, x1 - t / 2 - 0.006, z1 - 0.1, [0.2, D - 0.4, 3], 1);
      wallRun(x0 + 0.1, z0 + t / 2 + 0.006, x1 - 0.1, z0 + t / 2 + 0.006, [0.3, W - 0.5, 2], -1);
      const dx0 = 15.2, dx1 = 16.1;
      // north wall: panel left of the door, the door in its frame, then a window to the corner
      B.box(kick, (x0 + 0.1 + dx0) / 2, Y, z1 - t / 2, dx0 - x0 - 0.1, 0.25, t + 0.01);
      B.box(panel, (x0 + 0.1 + dx0) / 2, Y + 0.25, z1 - t / 2 - 0.006, dx0 - x0 - 0.1, H - 0.25, t, 0, 0, 0, 0.5);
      wallRun(dx1, z1 - t / 2 - 0.006, x1 - 0.1, z1 - t / 2 - 0.006, [0.12, x1 - 0.1 - dx1 - 0.12, 1], 1);
      B.box(panel, (dx0 + dx1) / 2, Y + 2.1, z1 - t / 2 - 0.006, dx1 - dx0, H - 2.1, t, 0, 0, 0, 0.5);
      // door frame, leaf, kick plate, lever and rose both sides, a closer arm, a vision panel
      for (const x of [dx0 + 0.025, dx1 - 0.025]) B.box(frame, x, Y, z1 - t / 2, 0.05, 2.1, t + 0.03);
      B.box(frame, (dx0 + dx1) / 2, Y + 2.06, z1 - t / 2, dx1 - dx0, 0.05, t + 0.03);
      const lx0 = dx0 + 0.05, lx1 = dx1 - 0.05, lw = lx1 - lx0, lcx = (lx0 + lx1) / 2;
      B.box('door_steel', lcx, Y, z1 - t / 2, lw, 2.06, 0.045);
      B.box('steel', lcx, Y + 0.02, z1 - t / 2, lw - 0.04, 0.22, 0.05); // kick plate
      B.box('glass_int', lcx, Y + 1.35, z1 - t / 2, 0.2, 0.5, 0.05);
      B.box(frame, lcx, Y + 1.33, z1 - t / 2, 0.24, 0.02, 0.055); B.box(frame, lcx, Y + 1.85, z1 - t / 2, 0.24, 0.02, 0.055);
      for (const s of [-1, 1]) {
        const zf = z1 - t / 2 + s * 0.0225;
        B.cyl('steel', lx1 - 0.08, Y + 1.0, zf + s * 0.006, 0.028, 0.028, 0.012, 12, Math.PI / 2); // rose
        B.box('steel', lx1 - 0.08, Y + 0.99, zf + s * 0.03, 0.03, 0.02, 0.05); // lever neck
        B.box('steel', lx1 - 0.15, Y + 0.99, zf + s * 0.052, 0.14, 0.022, 0.018); // lever
      }
      B.box(frame, lcx + 0.12, Y + 2.0, z1 - t / 2 - 0.06, 0.26, 0.05, 0.05); // the closer, inside, on the head
      B.box('door_steel', lcx + 0.12, Y + 2.0, z1 - t / 2 - 0.035, 0.03, 0.04, 0.03);
      // roof: slab with an overhang, fascia all round, a gutter along the back and its downspout
      B.box('steel_dark', cx, Y + H, cz, W + 0.5, 0.14, D + 0.5);
      for (const [x, z, w, d] of [[cx, z0 - 0.25, W + 0.54, 0.02], [cx, z1 + 0.25, W + 0.54, 0.02], [x0 - 0.25, cz, 0.02, D + 0.5], [x1 + 0.25, cz, 0.02, D + 0.5]]) B.box(trim, x, Y + H - 0.06, z, w, 0.24, d);
      const gx = x0 - 0.33, gy = Y + H + 0.02;
      B.pipe(frame, [gx, gy, z0 - 0.2], [gx, gy, z1 + 0.2], 0.06, 10);
      for (const z of [z0 - 0.2, z1 + 0.2]) B.cyl(frame, gx, gy, z + (z < cz ? -0.004 : 0.004), 0.062, 0.062, 0.008, 12, Math.PI / 2); // end caps
      for (let z = z0; z <= z1 + 0.01; z += D / 3) B.box(frame, gx + 0.04, gy - 0.065, z, 0.1, 0.012, 0.02); // gutter brackets
      B.pipe(frame, [gx, gy - 0.04, z1 - 0.3], [gx, 0.28, z1 - 0.3], 0.035, 8);
      B.pipe(frame, [gx, 0.28, z1 - 0.3], [gx - 0.22, 0.08, z1 - 0.3], 0.035, 8);
      B.sphere(frame, gx, 0.28, z1 - 0.3, 0.04);
      B.box('ce_conc', gx - 0.3, 0, z1 - 0.3, 0.3, 0.06, 0.22); // splash block
      for (const y of [0.9, 1.9]) B.box(frame, gx + 0.03, y, z1 - 0.3, 0.06, 0.02, 0.04); // straps to the wall
      B.plane(streak, x0 + 0.0106, Y + H - 0.5, z0 + 0.6, 0.8, 0.9, -Math.PI / 2); // rust run from the gutter, 2 mm off the panel (which sits 6 mm in from the posts) once lifted
      // a wall pack over the door, long dead
      B.box(trim, (dx0 + dx1) / 2, Y + 2.25, z1 + 0.06, 0.22, 0.16, 0.12);
      B.box('glass_int', (dx0 + dx1) / 2, Y + 2.24, z1 + 0.125, 0.16, 0.1, 0.01);
      // inside: the counter under the road window with a monitor, keyboard, phone, logbook and a mug;
      // an office chair pushed back; a coat hook with a hi-vis vest; a calendar; a light fixture; a heater
      B.box('desk_dark', x1 - 0.33, Y + 0.9, cz, 0.5, 0.05, D - 0.5);
      B.box('desk_dark', x1 - 0.33, Y, cz - D / 2 + 0.3, 0.5, 0.9, 0.04);
      B.box('desk_dark', x1 - 0.33, Y, cz + D / 2 - 0.3, 0.5, 0.9, 0.04);
      B.box('desk_dark', x1 - 0.15, Y + 0.1, cz, 0.04, 0.8, D - 0.6); // modesty panel
      B.box('plastic_dark', x1 - 0.4, Y + 0.95, cz + 0.4, 0.38, 0.28, 0.06, 0.3); // monitor
      B.box('plastic_dark', x1 - 0.37, Y + 0.95, cz + 0.39, 0.04, 0.06, 0.04, 0.3); // its neck
      B.box('plastic_dark', x1 - 0.37, Y + 0.95, cz + 0.39, 0.14, 0.012, 0.14, 0.3);
      B.box('plastic_dark', x1 - 0.52, Y + 0.95, cz + 0.2, 0.14, 0.018, 0.42, 0.15); // keyboard
      B.box('plastic_beige', x1 - 0.32, Y + 0.95, cz - 0.55, 0.18, 0.06, 0.2, -0.2); // desk phone
      B.box('plastic_dark', x1 - 0.3, Y + 1.01, cz - 0.6, 0.05, 0.03, 0.18, -0.2); // its handset
      B.box('paper', x1 - 0.42, Y + 0.95, cz - 0.15, 0.3, 0.012, 0.22, 0.1); // the logbook, open
      B.box('fabric_blue', x1 - 0.42, Y + 0.95, cz - 0.15, 0.31, 0.006, 0.225, 0.1);
      B.cyl('plastic_beige', x1 - 0.25, Y + 0.995, cz - 1.05, 0.04, 0.035, 0.09, 10); // mug
      for (let k = 0; k < 4; k++) B.box('paper', x1 - 0.45 + k * 0.03, Y + 0.952 + k * 0.004, cz + 0.95 - k * 0.04, 0.21, 0.003, 0.29, k * 0.2);
      // the chair, pushed back and turned
      const chx = x1 - 1.05, chz = cz - 0.25;
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; B.box('plastic_dark', chx + Math.cos(a) * 0.14, Y + 0.03, chz + Math.sin(a) * 0.14, 0.28, 0.03, 0.04, -a); B.sphere('rubber', chx + Math.cos(a) * 0.27, Y + 0.025, chz + Math.sin(a) * 0.27, 0.025); }
      B.cyl('steel', chx, Y + 0.26, chz, 0.022, 0.022, 0.42, 8);
      B.box('fabric_blue', chx, Y + 0.47, chz, 0.46, 0.08, 0.46, 0.5);
      B.box('fabric_blue', chx - 0.21, Y + 0.55, chz + 0.1, 0.06, 0.55, 0.42, 0.5);
      // hook and vest on the west wall, a calendar beside it
      B.box('steel', x0 + t + 0.02, Y + 1.7, cz + 0.9, 0.04, 0.03, 0.03);
      B.box('hivis', x0 + t + 0.035, Y + 1.05, cz + 0.9, 0.03, 0.66, 0.42);
      const calTex = canvasTex(128, 192, (c, w, h) => {
        c.fillStyle = '#e8e4d6'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a2a1a'; c.fillRect(0, 0, w, 52); c.fillStyle = '#eee'; c.font = 'bold 18px Arial'; c.textAlign = 'center'; c.fillText('OCTOBER', w / 2, 32);
        c.strokeStyle = '#9a968a'; for (let i = 0; i <= 7; i++) { c.beginPath(); c.moveTo(6 + i * 16.6, 64); c.lineTo(6 + i * 16.6, 184); c.stroke(); } for (let j = 0; j <= 5; j++) { c.beginPath(); c.moveTo(6, 64 + j * 24); c.lineTo(122, 64 + j * 24); c.stroke(); }
        c.strokeStyle = '#a01010'; c.lineWidth = 2; for (let i = 0; i < 11; i++) { const x = 6 + (i % 7) * 16.6, y = 64 + Math.floor(i / 7) * 24; c.beginPath(); c.moveTo(x + 3, y + 3); c.lineTo(x + 14, y + 21); c.stroke(); }
      });
      B.plane(new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.8 }), x0 + t + 0.0105, Y + 1.45, cz - 0.7, 0.3, 0.45, Math.PI / 2);
      B.box('plastic_beige', cx, Y + H - 0.05, cz, 1.0, 0.05, 0.25); // ceiling fixture
      B.box('glass_int', cx, Y + H - 0.065, cz, 0.94, 0.015, 0.2);
      B.box('plastic_beige', x0 + 0.45, Y, z0 + 0.45, 0.35, 0.45, 0.18, 0.4); // space heater
      B.box('steel_dark', x0 + 0.45, Y + 0.12, z0 + 0.45, 0.28, 0.22, 0.185, 0.4);
      // the notice by the window, for whoever drives in: the guard signs them in the log
      const nt = canvasTex(256, 176, (c, w, h) => {
        c.fillStyle = '#1d3a2c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8d4c4'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#e4e0d0'; c.textAlign = 'center'; c.font = 'bold 40px Arial'; c.fillText('STOP', w / 2, 56); c.font = 'bold 22px Arial'; c.fillText('ALL VISITORS', w / 2, 90);
        c.fillText('SIGN IN HERE', w / 2, 120); c.font = '16px Arial'; c.fillText('Photo ID required', w / 2, 150);
        const r = mulberry32(5); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.25})`; c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 8); }
      });
      B.plane(new THREE.MeshStandardMaterial({ map: nt, roughness: 0.5, metalness: 0.2 }), x1 + 0.006, Y + 0.5, cz - 0.75, 0.56, 0.385, Math.PI / 2);
      this.box(x0 - 0.15, z0 - 0.15, x1 + 0.15, z1 + 0.15, Y + H + 0.14);
    }
    // -------- east: service drive, garage ramp --------
    // ramp walls (retaining, with a pipe rail on top)
    const rz = RAMP.z0, nz = APRON.n - 0.12, wallS = (x, z0, z1, w) => B.box('ramp_wall', x, -4, (z0 + z1) / 2, w, 5.0, z1 - z0);
    wallS(48.9, rz, nz - 0.125, 0.25); // (stops at the cross wall instead of running into it: their tops flickered)
    B.pipe('steel', [48.9, 1.0, rz + 0.8], [48.9, 1.0, nz], 0.03); // (from behind the sign frame's leg)
    B.box('ramp_wall', 48.3, -4, nz, 1.5, 5.0, 0.25); B.pipe('steel', [47.6, 1.0, nz], [49.0, 1.0, nz], 0.03);
    wallS(53.15, rz, 34.3, 0.3); B.pipe('steel', [53.15, 1.0, rz + 0.8], [53.15, 1.0, 34.3], 0.03);
    B.box('ramp_wall', 50.3, -4, 34.15, 5.4, 5.0, 0.3); // (stops at the side wall)
    this.box(48.78, rz, 49.02, APRON.n); this.box(47.6, APRON.n - 0.24, 49.02, APRON.n); this.box(53.0, rz, 53.3, 34.3); this.box(47.6, 34.0, 53.3, 34.3);
    buildService(this, B); // (the ramp itself, and what's round its mouth)
    // the apron at the bottom
    B.box('ramp_floor', 50.3, -4.2, (RAMP.z1 + 34) / 2, 5.4, 0.203, 34 - RAMP.z1); // 3 mm over the slab edge it meets
    // garage roll-up door in the building wall below grade
    // (either side of the opening and over it: a hair inside the tower's own wall faces and under its floor, so the two never share a face)
    B.box('ramp_wall', 47.5, -4, (APRON.n + 29) / 2 - 0.1, 0.18, 3.99, 29.2 - APRON.n); B.box('ramp_wall', 47.5, -4, 33.5, 0.18, 3.99, 1.0); B.box('ramp_wall', 47.5, -0.77, 31, 0.14, 0.76, 3.94); // (inside the bay's own lintel, which is 0.2 thick)
    // the frame, seen from the ramp: guide rails, a steel head, and the coil housing over it. The curtain itself moves (levels/bay.js)
    for (const s of [-1, 1]) {
      B.box('steel_dark', 47.66, -4, 31 + s * 2.2, 0.12, 3.4, 0.2); // jamb
      B.box('steel', 47.7, -4, 31 + s * 2.075, 0.08, 3.2, 0.06); // guide rail the curtain runs in
      B.box('steel_dark', 47.66, -4, 31 + s * 2.16, 0.1, 0.12, 0.12); // rail foot
    }
    B.box('steel_dark', 47.66, -0.8, 31, 0.12, 0.2, 4.6); // head
    // the coil housing over the opening, on brackets to the wall
    B.box('steel', 47.95, -0.6, 31, 0.6, 0.62, 4.7);
    for (const z of [28.85, 33.15]) B.box('steel_dark', 47.79, -0.668, z, 0.38, 0.06, 0.06);
    // a steel post set in front of each side of the frame, so a van that's a bit off scrapes that and not the shutter's rails
    for (const [x, z, r] of APRON.posts) {
      B.cyl('yellow_metal', x, -3.5, z, r, r, 1.0, 16); B.cyl('yellow_metal', x, -2.99, z, r * 0.6, r, 0.03, 16);
      this.circles.push({ x, z, r: r + 0.01 });
    }
    // a post by the front entrance sending couriers round to the ramp instead of the front desk (the frame, lights and signs at its top are in service.js)
    const face = (lines, x, y, z, w, h) => B.plane(new THREE.MeshStandardMaterial({ map: label('', { w: 1024, h: Math.round(1024 * h / w), bg: '#1b2a3a', fg: '#f4eeda', lines, font: 'bold 82px Arial', grime: 0.25 }), roughness: 0.6 }), x, y, z, w, h, Math.PI);
    B.cyl('steel_dark', 42.6, 0.95, -1.6, 0.035, 0.035, 1.9, 12); this.circles.push({ x: 42.6, z: -1.6, r: 0.08 });
    B.box('steel_dark', 42.6, 1.42, -1.656, 1.3, 0.46, 0.04); face(['\u2190  ALL DELIVERIES', 'SERVICE ENTRANCE'], 42.6, 1.65, -1.681, 1.24, 0.4); // (on the front of its post: the post used to stand across the words)
    // -------- back: service lane and loading dock --------
    // dock platform, from the back wing's end wall
    B.box('wall_conc', 36.8, 0, 37.4, 14.4, 1.2, 3.6);
    B.box('rubber', 33, 0.4, 39.25, 0.6, 0.7, 0.12); B.box('rubber', 41, 0.4, 39.25, 0.6, 0.7, 0.12);
    this.box(29.6, 35.6, 44, 39.2, 1.2);
    // the box truck, across from the platform. (The bins and the pallets have their own place, the block enclosure)
    {
      const X = 28.2, Z = 42.35; // (from where it used to stand, at x 9, z 40.2)
      B.box('car_paint3', 9 + X, 0.4, Z, 7, 2.8, 2.4); B.box('car_paint3', 13.6 + X, 0.4, Z, 2.2, 2.0, 2.3); B.box('car_glass', 14.66 + X, 1.4, Z, 0.1, 0.8, 2.0);
      for (const x of [7, 11, 13.6]) for (const s of [-1, 1]) B.cyl('rubber', x + X, 0.4 * Math.cos(Math.PI / 14), Z + s * 1.004, 0.4, 0.4, 0.3, 14, Math.PI / 2);
      this.box(5.5 + X, Z - 1.2, 14.8 + X, Z + 1.2, 3.2);
    }
    // -------- the back wing's outside --------
    // its walls are the lobby's own (the grid's outer faces). Over it, and out over the dock on concrete columns, the second storey's
    // back part (its outside is in buildShell). Here: that storey's underside, its flat roof with a coping round it, which floor 3
    // looks out on, the plant up there, rain pipes down the back, and the steel door by the dock, flush and without a handle
    B.box('ce_conc', 38.6, UNDER, 39.1, 17.9, 3.94 - UNDER, 6.9);
    for (const z of [36.9, 39.3, 41.7]) B.box('wall_conc', 38.6, UNDER - 0.3, z, 17.7, 0.3, 0.34); // the beams under it
    for (const [x, z] of BACK_POSTS) { B.box('wall_conc', x, 0, z, 0.46, UNDER - 0.3, 0.46); B.box('yellow_metal', x, 0.02, z, 0.49, 1.1, 0.49); this.box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, UNDER); }
    B.box('ce_conc', 24, BACK_Y - 0.2, 39.14, 47.0, 0.24, 6.9);
    for (const [x, z, w, d] of [[24, 42.62, 47.5, 0.24], [0.38, 39.1, 0.24, 6.8], [47.62, 39.1, 0.24, 6.8]]) B.box('wall_conc', x, BACK_Y - 0.1, z, w, 0.5, d);
    for (const [x, z, w, h, d] of [[6.5, 39.6, 2.2, 1.0, 1.5], [20.5, 39.2, 1.6, 0.9, 1.6], [12.2, 38.6, 0.9, 0.7, 0.9], [37.5, 39.8, 2.2, 1.0, 1.5]]) {
      B.box('steel_dark', x, BACK_Y + 0.04, z, w + 0.1, 0.12, d + 0.1); B.box('painted_metal', x, BACK_Y + 0.16, z, w, h, d);
      for (let k = 0; k < 6; k++) B.box('steel_dark', x, BACK_Y + 0.28 + k * (h - 0.25) / 6, z + d / 2 + 0.004, w * 0.8, 0.05, 0.012);
    }
    for (const x of [7.5, 21.5]) { B.box('steel_dark', x, 0.12, 42.72, 0.1, BACK_Y - 0.22, 0.1); for (const y of [0.6, 2.0, 3.3, 5.0, 6.8]) B.box('steel_dark', x, y, 42.68, 0.2, 0.04, 0.08); }
    for (const s of [-1, 1]) B.box('steel_dark', 29.64, 0, 40.5 + s * 0.56, 0.1, 2.18, 0.08);
    B.box('steel_dark', 29.64, 2.1, 40.5, 0.1, 0.08, 1.2); B.box('door_steel', 29.625, 0, 40.5, 0.05, 2.1, 1.04); canopy(B, 29.62, 2.74, 40.5, Math.PI / 2, { w: 1.5, d: 0.9, rod: 0.62 });
    B.plane(new THREE.MeshStandardMaterial({ map: label('EXIT ONLY  \u00b7  DELIVERIES AT DOCK', { w: 640, h: 96, bg: '#1d2a22', fg: '#cfe8d8', font: 'bold 34px Arial' }), roughness: 0.6 }), 29.655, 1.55, 40.5, 0.7, 0.105, Math.PI / 2);
    // -------- puddles (only after rain) --------
    if (G.rain) for (const [x, z, rx, rz] of [[24, -22, 2.5, 1.2], [36, -20, 1.6, 0.8], [15, -26.5, 3, 1.1], [-8, 10, 2.2, 1.4], [51, 31, 1.8, 1.2], [33, 40.3, 2, 0.7], [4, -9, 1.2, 0.8], [46, -24, 2.2, 0.9]]) {
      // soft-edged and irregular, with a damp ring (they were hard-edged ellipses)
      const y = this.ground(x, z) + 0.004;
      this.puddles.push(makePuddle(this.group, { x, y, z, rx: rx * 0.85, rz: rz * 0.85, seed: 70 + this.puddles.length }));
    }
    // -------- the player's car, stopped inside the gate, headlights on --------
    const cx = 25.8, cz = -42.2;
    B.push(0, -0.15, 0);
    P.car(B, null, cx, cz, Math.PI, { paint: 'car_paint2', kind: 'sedan', headMat: 'em_head' });
    B.pop();
    this.box(cx - 0.9, cz - 2.2, cx + 0.9, cz + 2.2, 1.4);
    this.carPos = new THREE.Vector3(cx, 0.6, cz);
    for (const s of [-0.65, 0.65]) {
      // low beams: they reach the ground a few metres ahead and light the road toward the tower
      const sp = new THREE.SpotLight(0xfff2d8, 0, 40, 0.34, 0.65, 1.3);
      sp.position.set(cx + s, 0.62, cz + 2.3);
      sp.target.position.set(cx + s * 0.6 - 0.8, -0.2, cz + 26);
      sp.castShadow = false;
      this.scene.add(sp); this.scene.add(sp.target);
      (this.heads ||= []).push(sp);
    }
    // -------- the woods --------
    // forest floor just past the fence (the rolling ground takes over a few metres out), and the road out
    // past the gate, running away into the trees
    const ff = this.forest.mats.floor;
    for (const v of OUTSTRIPS) B.flat(ff, ...v, 0);
    {
      const pts = this.ROAD, acc = { p: [], n: [], u: [], i: [] };
      let s = 0, prev = null;
      const sample = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 3);
        for (let i = (k ? 1 : 0); i <= n; i++) sample.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
      }
      for (let i = 0; i < sample.length; i++) {
        const [x, z] = sample[i], [nx2, nz2] = sample[Math.min(sample.length - 1, i + 1)], [px2, pz2] = sample[Math.max(0, i - 1)];
        if (prev) s += Math.hypot(x - prev[0], z - prev[1]);
        prev = [x, z];
        const tx = nx2 - px2, tz = nz2 - pz2, tl = Math.hypot(tx, tz), ox = -tz / tl, oz = tx / tl;
        const w = 4.5 - 0.8 * smooth(clamp(s / 40, 0, 1)), y = s < 5 ? -0.15 + 0.15 * smooth(s / 5) : 0;
        for (const side of [-1, 1]) { acc.p.push(x + ox * w * side, y, z + oz * w * side); acc.n.push(0, 1, 0); acc.u.push(side * w, -s); }
        if (i) { const b = i * 2; acc.i.push(b - 2, b, b - 1, b - 1, b, b + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.u, 2));
      // wound so it faces up
      const idx = acc.i; for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx);
      B.add('asphalt', geo);
    }
    B.finish(this.group);
    this.forest.buildFloor();
    this.grass.build();
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }
  // the storeys above the lobby: flat skin (facade.js), with the mullions, ledges and roof edge that stand off it
  buildShell() {
    // The openings on the front that show a real room: where the roof's window platform comes down past a built floor, and
    // the one lit room's own windows. There the glass is a separate piece, put away whenever the room behind is drawn
    const plugs = new Map(), sets = { all: { P: [], K: [], N: [], I: [] } };
    const built = new Set(BMU); // the floors with a window behind the BMU drop (the data center has a solid north wall)
    const quad = (g, a, b, c, d, n, kind) => {
      const k = g.P.length / 3; g.P.push(...a, ...b, ...c, ...d);
      for (let i = 0; i < 4; i++) { g.N.push(...n); g.K.push(kind); }
      g.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const B = new Builder(); B.zstep = 0.0012; B.zsteps = 4;
    // blank: the cells of Stair B's shaft, which stands in the south-west corner on every storey: no windows there
    const side = (axis, n, fixed, out, blank, flip, from = 1, to = ROOF - 1) => {
      const normal = axis === 'z' ? [0, 0, out] : [out, 0, 0], at = (s, y) => (axis === 'z' ? [s, y, fixed] : [fixed, y, s]);
      const kindOf = (c, L) => {
        if (blank(c)) return 1;
        if (c === 0 || c === n - 1 || c % 6 === 0) return 3;
        const front = axis === 'z' && out < 0;
        const lit = L === EXEC && (front ? c >= 37 && c < 47 : axis === 'x' && out > 0 && c < 8); // (the room at the corner: litroom.js)
        const gap = front && c >= 37 && c < 42 && built.has(L);
        return gap ? 'gap' : lit ? 'lit' : 0;
      };
      for (let L = from; L <= to; L++) {
        const y0 = L === 1 ? 3.9 : L * 4, y1 = L * 4 + 4, wa = L * 4 + 0.85, wb = L * 4 + 2.55;
        const put = (g, a, b, ya, yb, k) => { const s0 = Math.max(a, 0.38), s1 = Math.min(b, n - 0.38), [l, r] = flip ? [s1, s0] : [s0, s1]; quad(g, at(l, ya), at(r, ya), at(r, yb), at(l, yb), normal, k); };
        for (let c = 0; c < n;) {
          const k = kindOf(c, L); let e = c + 1; while (e < n && kindOf(e, L) === k) e++; // (as long a piece as it can be)
          if (typeof k === 'number') put(sets.all, c, e, y0, y1, k);
          else {
            put(sets.all, c, e, y0, wa, 2); put(sets.all, c, e, wb, y1, 2);
            const id = k === 'gap' ? L : 'room'; if (!plugs.has(id)) plugs.set(id, { P: [], K: [], N: [], I: [] });
            put(plugs.get(id), c, e, wa, wb, 2);
          }
          c = e;
        }
        // the mullions between the panes, and a ledge and a head running the length of each row of glass
        const box = (s, w, y, h, d) => (axis === 'z' ? B.box('frame', s, y, fixed + out * d / 2, w, h, d) : B.box('frame', fixed + out * d / 2, y, s, d, h, w));
        for (let c = 1; c < n; c++) if (!blank(c) && !blank(c - 1)) box(c, 0.05, wa, 1.7, 0.09);
        let a = 0; while (a < n) { if (blank(a)) { a++; continue; } let e = a; while (e < n && !blank(e)) e++; const s0 = Math.max(a, 0.38), s1 = Math.min(e, n - 0.38), m = (s0 + s1) / 2, w = s1 - s0 + (s0 < 1 ? 0.1 : 0) + (s1 > n - 1 ? 0.1 : 0); box(m, w, wa - 0.05, 0.05, 0.14); box(m, w, wb, 0.05, 0.1); a = e; }
      }
    };
    side('z', 48, 0.38, -1, () => false, true);
    side('z', 48, 35.62, 1, (c) => c < 5, false, 2);
    side('x', 36, 0.38, -1, (c) => c > 26, false, 2); side('x', 36, 47.62, 1, () => false, true, 2);
    // the second storey runs on over the back
    side('z', 48, BACK[3] + 0.02, 1, () => false, false, 1, 1);
    side('x', 43, 0.38, -1, (c) => c > 26 && c < 36, false, 1, 1); side('x', 43, 47.62, 1, () => false, true, 1, 1);
    const mk = (g) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.N, 3)); geo.setAttribute('kind', new THREE.Float32BufferAttribute(g.K, 1)); geo.setIndex(g.I);
      const mesh = new THREE.Mesh(geo, M('facade_win')); mesh.receiveShadow = true; this.shell.add(mesh); return mesh;
    };
    mk(sets.all);
    this.plugs = new Map(); for (const [id, g] of plugs) this.plugs.set(mk(g), id);
    // the band that finishes the lobby's glass off and carries the storeys above
    B.box('frame', 24, 3.8, 0.29, 47.42, 0.2, 0.22); B.box('frame', 24, 3.8, 42.71, 47.42, 0.2, 0.22);
    B.box('frame', 0.29, 3.8, 21.5, 0.22, 0.2, 42.64); B.box('frame', 47.71, 3.8, 21.5, 0.22, 0.2, 42.64);
    // the roof's edge: the panels go on up over the parapet, under a metal cap. (Open at the window platform's gate, which has
    // a piece of the same panel on it: see roof.js)
    for (const [x0, x1] of [[0.38, 38.9], [40.1, 47.62]]) { B.box('facade', (x0 + x1) / 2, ROOF_Y - 0.01, 0.36, x1 - x0, 1.06, 0.05); B.box('frame', (x0 + x1) / 2, ROOF_Y + 1.03, 0.36, x1 - x0 + 0.02, 0.13, 0.2); }
    B.box('facade', 24, ROOF_Y - 0.01, 35.64, 47.24, 1.06, 0.05); B.box('frame', 24, ROOF_Y + 1.03, 35.64, 47.4, 0.13, 0.2);
    for (const [x, o] of [[0.36, -1], [47.64, 1]]) { B.box('facade', x, ROOF_Y - 0.01, 18, 0.05, 1.06, 35.24); B.box('frame', x + o * 0.002, ROOF_Y + 1.03, 18, 0.2, 0.13, 35.4); }
    // over the stairs and the lift, set well back: the lift's machine room and the building's air plant, in the same panels
    // with louvres in them. It stands on the stair head's flat top (roof.js)
    {
      const y = ROOF_Y + 3.75, h = 2.5, x0 = 19.2, x1 = 28.8, z0 = 14.2, z1 = 22.8, cx = 24, cz = 18.5;
      B.box('facade', cx, y, cz, x1 - x0, h, z1 - z0); B.box('frame', cx, y + h, cz, x1 - x0 + 0.24, 0.16, z1 - z0 + 0.24); B.box('steel_dark', cx, y - 0.02, cz, x1 - x0 + 0.1, 0.16, z1 - z0 + 0.1);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 11; k++) { const yy = y + 0.45 + k * 0.155; for (const x of [21.4, 26.6]) B.box('louvre', x, yy, (s < 0 ? z0 : z1) + s * 0.03, 3.4, 0.03, 0.09, 0, s * 0.6); B.box('louvre', (s < 0 ? x0 : x1) + s * 0.03, yy, cz, 0.09, 0.03, 5.6, 0, 0, -s * 0.6); }
        for (const x of [21.4, 26.6]) B.box('louvre_in', x, y + 0.4, (s < 0 ? z0 : z1) + s * 0.004, 3.5, 1.72, 0.012);
        B.box('louvre_in', (s < 0 ? x0 : x1) + s * 0.004, y + 0.4, cz, 0.012, 1.72, 5.7);
      }
      for (const [x, z] of [[21, 20.5], [26.8, 16.4]]) { B.cyl('painted_metal', x, y + h + 0.55, z, 0.3, 0.3, 0.8, 14); B.cyl('steel_dark', x, y + h + 0.99, z, 0.42, 0.42, 0.1, 14); }
    }
    this.nameUp();
    B.finish(this.shell, { shadow: false });
    // a warm glow spilling from the lit office, visible from outside
    this.fx({ x: 39.8, y: EXEC * 4 + 1.6, z: -1.5, color: 0xffdfb4, intensity: 1.6, dist: 8, on: () => !G.flag('lampOut'), flicker: 'steady' });
  }
  // the company's name across the top of the front, in metal letters stood off the panels. Two have gone, leaving their
  // clean shapes and their fixings behind, and one has dropped on its last pin
  nameUp() {
    const W = 14, H = 1.5, X = 21, Y = ROOF_Y - 0.2, GONE = [2, 10], SLIP = 6, TEXT = 'HAVERLY MUTUAL';
    const draw = (ghost) => canvasTex(2048, 220, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.font = 'bold 172px Helvetica Neue, Helvetica, Arial'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      const gap = 14, ws = [...TEXT].map((q) => c.measureText(q).width + gap), all = ws.reduce((a, b) => a + b, -gap), k = Math.min(1, (w - 40) / all); let x = (w - all * k) / 2;
      [...TEXT].forEach((q, i) => {
        c.save(); c.translate(x, 176); c.scale(k, 1); x += ws[i] * k;
        if (ghost) { if (GONE.includes(i) || i === SLIP) { c.fillStyle = 'rgba(205,203,194,0.34)'; c.fillText(q, 0, 0); c.fillStyle = 'rgba(20,14,8,0.9)'; for (const [dx, dy] of [[0.22, -20], [0.7, -20], [0.3, -104], [0.66, -104]]) { c.fillRect(dx * (ws[i] - gap), dy, 5, 5); c.fillStyle = 'rgba(70,38,18,0.45)'; c.fillRect(dx * (ws[i] - gap) + 1, dy + 5, 3, 44); c.fillStyle = 'rgba(20,14,8,0.9)'; } } } else if (!GONE.includes(i)) { if (i === SLIP) { c.translate(14, -112); c.rotate(0.2); c.translate(-6, 126); } c.fillStyle = '#fff'; c.fillText(q, 0, 0); }
        c.restore();
      });
    });
    const put = (m, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); o.rotation.y = Math.PI; o.position.set(X, Y, z); this.shell.add(o); return o; };
    put(new THREE.MeshStandardMaterial({ map: draw(true), transparent: true, depthWrite: false, roughness: 0.7, color: 0x8a8880 }), 0.33);
    // cut from thick plate: a few of the same face one behind the other, all one piece
    const face = draw(false), geo = new THREE.BufferGeometry(), P = [], N = [], U = [], C = [], I = [], n = 7;
    for (let i = 0; i < n; i++) { const z = 0.32 - i * 0.018, k = P.length / 3, q = i === n - 1 ? 1 : 0.3; for (const [a, b] of [[1, 0], [0, 0], [0, 1], [1, 1]]) { P.push(X - W / 2 + a * W, Y - H / 2 + b * H, z); N.push(0, 0, -1); U.push(1 - a, b); C.push(q, q, q); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    for (const [k, v, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, w)); geo.setIndex(I);
    this.shell.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: face, alphaTest: 0.5, vertexColors: true, color: 0x23211e, roughness: 0.42, metalness: 0.35 })));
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
      foot: { value: new THREE.Vector4(0.3, 0.3, 47.7, 35.7) }, roofY: { value: ROOF_Y + 0.02 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, uniforms: this.rainU, transparent: true, depthWrite: false });
    this.rain = new THREE.LineSegments(geo, mat);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }
  buildSky() {
    // low cloud deck, dim: no town for miles to light it from below
    const t = canvasTex(512, 512, (c, w, h) => {
      const n = fbm(w, h, 4, 5, 77, 0.55);
      const img = c.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = n[i];
        img.data[i * 4] = 50 + v * 42; img.data[i * 4 + 1] = 48 + v * 40; img.data[i * 4 + 2] = 50 + v * 42; img.data[i * 4 + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }, { wrap: true });
    t.repeat.set(3, 3);
    this.cloudMat = new THREE.MeshBasicMaterial({ map: t, color: 0x1e1e22, fog: false, side: THREE.DoubleSide });
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), this.cloudMat);
    cl.rotation.x = Math.PI / 2; cl.position.set(24, 96, 18);
    this.scene.add(cl);
    this.cloud = cl;
    this.hemi = new THREE.HemisphereLight(0x6a6258, 0x0a0a0c, 0.0);
    this.scene.add(this.hemi);
    if (!G.rain) {
      // moonlight and starlight: a faint cool fill from the open sky, enough to make out the treeline
      this.hemi.color.setHex(0x7c8db0); this.hemi.groundColor.setHex(0x0b0c10);
      this.hemiBase = 0.18;
      this.skyU = { horizon: { value: new THREE.Color(FOG_CLEAR) }, zenith: { value: new THREE.Color(0x02030a) }, time: { value: 0 },
        moonDir: { value: new THREE.Vector3(-0.62, 0.36, -0.7).normalize() } };
      const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false }));
      sky.frustumCulled = false; sky.renderOrder = -10; sky.name = 'sky';
      this.scene.add(sky);
      this.sky = sky;
    }
    // environment for wet outdoor surfaces only: the dim cloud deck, and the treeline black against it
    const eq = canvasTex(256, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      if (G.rain) { g.addColorStop(0, '#1c1c1e'); g.addColorStop(0.4, '#26262a'); g.addColorStop(0.5, '#2c2c30'); g.addColorStop(0.53, '#0a0a0a'); g.addColorStop(1, '#050505'); }
      else { g.addColorStop(0, '#030409'); g.addColorStop(0.45, '#0b0e15'); g.addColorStop(0.5, '#0d1018'); g.addColorStop(0.53, '#060606'); g.addColorStop(1, '#030303'); }
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = mulberry32(31);
      c.fillStyle = '#08090a'; c.beginPath(); c.moveTo(0, h * 0.53);
      for (let x = 0; x <= w; x += 2) c.lineTo(x, h * (0.5 - 0.012 - r() * 0.035 - (x % 6 === 0 ? r() * 0.03 : 0)));
      c.lineTo(w, h * 0.53); c.fill();
    }, { wrap: false });
    eq.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(G.renderer.r);
    const env = pm.fromEquirectangular(eq).texture;
    pm.dispose();
    this.env = env;
    for (const [k, v] of [['puddle', 1.0], ['asphalt', 0.7], ['pavers', 0.55], ['sidewalk', 0.45], ['car_paint', 0.8], ['car_paint2', 0.8], ['car_paint3', 0.8], ['car_glass', 1.0], ['granite', 0.4], ['curb', 0.3], ['glass', 0.6], ['lamp_pole', 0.4]]) {
      const m = M(k); m.envMap = env; m.envMapIntensity = v; m.needsUpdate = true;
    }
    if (!G.rain) {
      // dry ground: matte asphalt and concrete, only the faintest sheen
      const a = M('asphalt'); a.roughness = 0.88; a.roughnessMap = null; a.envMapIntensity = 0.12; a.needsUpdate = true;
      for (const k of ['pavers', 'sidewalk', 'granite', 'curb']) M(k).envMapIntensity *= 0.3;
      const w = M('fl_conc_wet'); w.roughness = 0.85; w.roughnessMap = null; w.needsUpdate = true;
    }
  }
  setVisible(ext, shell) {
    this.group.visible = ext; this.shell.visible = shell; this.rain.visible = ext && G.rain; this.cloud.visible = ext && G.rain;
    if (this.sky) this.sky.visible = ext;
    // the headlights stay in the scene and go dark instead: hiding a light changes the light count, and
    // every material in view would recompile for it (a freeze the first time you pass between inside and out)
    this.extVis = ext;
    // out among the trees the fog closes in, so the woods fade into it; inside, it stays as it was
    // (a little lighter than the trees, the way mist is at night, so the treeline stands out against it)
    const f = this.scene.fog;
    if (f && this.fogExt !== ext) {
      this.fogExt = ext;
      f.near = ext ? (G.rain ? 28 : 45) : 40; f.far = ext ? (G.rain ? 1150 : 1300) : 420; f.color.setHex(ext ? FOG_WOODS() : FOG_IN);
      if (this.scene.background && this.scene.background.isColor) this.scene.background.setHex(ext ? FOG_WOODS() : 0x0c0a09);
    }
  }
  update(dt) {
    const t = (this.rainU.time.value += dt);
    const cam = G.cam;
    if (this.grass && this.extVis !== false) this.grass.update(dt, cam.position, [G.player && G.player.pos, G.partner && G.partner.zone && G.partner.zone.ext && G.partner.pos]);
    this.rainU.cam.value.copy(cam.position);
    const fl = G.flashlight;
    if (fl) { this.rainU.fpos.value.copy(fl.pos); this.rainU.fdir.value.copy(fl.dir); this.rainU.fon.value = fl.level; }
    this.cloudMat.map.offset.x = t * 0.0012; this.cloudMat.map.offset.y = t * 0.0005;
    if (this.sky) { this.sky.position.copy(cam.position); this.skyU.time.value = t; }
    // headlights
    for (const h of this.heads || []) h.intensity = G.flag('carOff') || this.extVis === false ? 0 : 26;
    // lightning: a few flickers, thunder after a delay
    if (G.rain) this.lightT -= dt;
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
    this.hemi.intensity = (this.hemiBase ?? 0.04) + L * 2.2;
    this.rainU.flash.value = L;
    this.cloudMat.color.setRGB(0.118 + L * 0.8, 0.118 + L * 0.8, 0.133 + L * 0.8);
    // the mist lights up with the sky
    if (G.rain && this.fogExt && this.scene.fog) { this.scene.fog.color.setHex(FOG_WOODS()).offsetHSL(0, 0, L * 0.2); if (this.scene.background && this.scene.background.isColor) this.scene.background.copy(this.scene.fog.color); }
  }
}
