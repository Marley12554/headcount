// The new body (the user's picture: the cut-out face and the black stick skeleton, see sprawler.js) driven the way
// the old one was: the monster sets where its feet are and which way it faces, how low it is, where its head
// should be (to lean round a corner) and where its hands should go (to hook a frame, take hold of you), and the
// limbs find their own holds on the walls, floor and ceiling around that. Same fields and calls as body.js.
import * as THREE from 'three';
import { G } from '../game/state.js';
import { Sprawler } from './sprawler.js';
import { stairSolid } from './brain.js';
import { clamp, damp } from '../util.js';
import { nearLow } from '../world/shutter.js';

export const FACE_OFF = new THREE.Vector3(0, 0, 0); // the face is the head here: no offset
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tv = V(), tv2 = V();
const DUCK = 0.88;                  // and with a shutter to go under
const HEAD = 1.5;                   // its head, against the size the face was drawn at (when it has you it fills your view anyway)
const STAND = 2.0;                  // face height standing
const ARM_LIMB = ['overhead', 'wallArm'];

// sight lines and holds in the stairwell, where there's no floor grid: marched through its concrete
const STAIR_GRID = {
  raycast(ox, oy, oz, dx, dy, dz, maxT = 3) {
    const st = 0.06;
    for (let t = st; t < maxT; t += st) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (stairSolid(x, y, z)) return { t, nx: -dx, ny: -dy, nz: -dz };
    }
    return null;
  },
};

export class NewBody {
  constructor(scene) {
    this.s = new Sprawler(scene);
    // where the monster says it is (its feet) and which way it faces; nothing hangs off this but the limbs read it
    this.root = new THREE.Group(); this.root.name = 'monsterRoot'; scene.add(this.root);
    this.face = new THREE.Object3D(); this.root.add(this.face);
    this.speed = 0; this.gait = 'walk'; this.phase = 0; this.t = 0;
    this.crouch = 0; this.stoop = 0; this.duck = 0; this.tilt = 0; this.jaw = 0;
    this.headGoal = null; this.look = V(); this.lookW = 0; this.pitchMax = 1.1; this.yawMax = 1.05;
    this._yaw = 0; this._pitch = 0; this.headTurnRate = 0;
    this.arms = [{ sx: 1, mode: 'hang', w: 0, grip: 0, target: V(), pole: V() }, { sx: -1, mode: 'hang', w: 0, grip: 0, target: V(), pole: V() }];
    this.head = V(); this.fresh = true; this.spreadT = 0;
    this.s.spread = 1; this.s.side = 1;
  }
  place(x, y, z, yaw) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.fresh = true; }
  show(on) { this.root.visible = on; this.s.root.visible = on; }
  setVariant() {}
  setJaw() {}
  headWorld(v = V()) { return v.copy(this.head); }
  faceWorld(v = V()) { return this.s.face.getWorldPosition(v); }
  handWorld(i, v = V()) { const L = this.s.limbs.find((q) => q.name === ARM_LIMB[i]); return v.copy(L.J[L.len.length]); }
  // what a ray through its body meets: the floor grid where it is, the stairwell's concrete in the stairs
  surfaces() {
    const mo = G.monster, B = mo && mo.brain;
    if (B && B.where === 'stair') return { grid: STAIR_GRID, fy: 0 };
    const f = mo && mo.floor;
    return f ? { grid: f.grid, fy: f.y } : null;
  }
  // the points that give the body away (for the sight tests): head, shoulders, the middle, the hips
  points(out = []) {
    out.length = 0;
    const P = this.s.bodyPoints();
    for (const k of ['shoulder', 'shoulderL', 'mid', 'pelvis']) out.push([P[k].x, P[k].y, P[k].z]);
    return out;
  }
  update(dt, still = false) {
    this.t += dt;
    const sp = this.speed, run = this.gait === 'run';
    if (sp > 0.05) this.phase += (sp / (run ? 1.25 : 0.82)) * Math.PI * dt;
    const R = this.root, yaw = R.rotation.y;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    // a shutter jammed part way down: it gets right down on the way there and stays down till it's all through
    { const mo = G.monster, B = mo && mo.brain, f = mo && mo.floor, d = B && B.where === 'floor' && f && f.lows ? nearLow(f, R.position.x, R.position.z) : 9;
      this.duck = damp(this.duck, clamp((1.25 + sp * 0.16 - d) / 0.6, 0, 1), 14, dt); this.s.low = this.duck; }
    // the head: where it was told, or standing (lower when low, bent forward under a door frame)
    let hx, hy, hz;
    R.updateMatrixWorld(true);
    if (this.headGoal) {
      // root space, as the old body took it (+z ahead, +y up)
      const w = R.localToWorld(tv2.copy(this.headGoal)); hx = w.x; hy = w.y; hz = w.z;
    } else {
      // running, it drops low and pushes its head out ahead, like something running you down
      const rn = run ? clamp((sp - 2) / 3, 0, 1) : 0;
      const lift = STAND - this.crouch * 0.85 - this.stoop * 0.45 - rn * 0.3;
      const ahead = 0.1 + this.stoop * 0.25 + rn * 0.4;
      hx = R.position.x + fx * ahead; hz = R.position.z + fz * ahead; hy = R.position.y + lift;
    }
    // its head not in a wall either (unless it's been told to put it round an edge)
    { const S0 = !this.headGoal && this.s.grid && !this.fresh; if (S0) { const q = V(hx, hy, hz); this.s.keepOut(q, V(R.position.x, hy, R.position.z), 0.24); hx = q.x; hz = q.z; } }
    hy = Math.min(hy, R.position.y + STAND + 1 - this.duck * (STAND + 1 - DUCK));
    if (this.fresh) this.head.set(hx, hy, hz);
    else { const k = 1 - Math.exp(-12 * dt); this.head.x += (hx - this.head.x) * k; this.head.y += (hy - this.head.y) * k; this.head.z += (hz - this.head.z) * k; }
    // the look, held in the body's frame, only so far round (it's a neck)
    let lyaw = 0, lpitch = 0;
    if (this.lookW > 0) {
      const lp = R.worldToLocal(tv2.copy(this.look)), hl = R.worldToLocal(V().copy(this.head));
      lp.sub(hl);
      lyaw = Math.atan2(lp.x, lp.z); lpitch = Math.atan2(lp.y, Math.hypot(lp.x, lp.z));
      lyaw = clamp(lyaw, -this.yawMax, this.yawMax) * this.lookW; lpitch = clamp(lpitch, -this.pitchMax, this.pitchMax) * this.lookW;
    }
    const k = still ? 14 : 7, dyw = lyaw - this._yaw;
    this._yaw += dyw * (1 - Math.exp(-k * dt)); this._pitch += (lpitch - this._pitch) * (1 - Math.exp(-k * dt));
    this.headTurnRate = Math.abs(dyw) * k;
    // how far its body spreads to the side: as far as the room around it lets it
    const S = this.surfaces();
    this.spreadT -= dt;
    if (S && this.spreadT <= 0) {
      this.spreadT = 0.25;
      const y = R.position.y + 1.1 - S.fy;
      const l = S.grid.raycast(R.position.x, y, R.position.z, -rx, 0, -rz, 1.4), r = S.grid.raycast(R.position.x, y, R.position.z, rx, 0, rz, 1.4);
      const fl = l ? l.t : 1.4, fr = r ? r.t : 1.4;
      // the hips go out to the roomier side, no further than the room there allows
      this.s.side = fl > fr ? 1 : -1;
      // how much it spreads: the room allows it, but moving it draws in (running, tight under itself), and even
      // standing it shifts from one pose to another
      const moveK = run && sp > 2.5 ? 0.3 : sp > 0.3 ? 0.7 : 0.85 + Math.sin(this.t * 0.23) * 0.15;
      this.wantSpread = clamp((Math.max(fl, fr) - 0.3) / 0.8, 0, 1) * (1 - this.crouch * 0.4) * moveK;
    }
    // up on the walls and the ceiling, all of it spread: only now and then (climb: 0 or 1, the monster's to say)
    this.s.wild = this.fresh ? (this.climb ? 1 : 0) : damp(this.s.wild ?? 0, this.climb ? 1 : 0, 1.6, dt);
    this.s.spread = damp(this.s.spread, (this.wantSpread ?? 1) * this.s.wild, 3, dt);
    this.s.root0 = R.position;
    // which way it's going, whichever way it's turned
    { const g = this.go0 || (this.go0 = R.position.clone()), dx = R.position.x - g.x, dz = R.position.z - g.z, l = Math.hypot(dx, dz); if (l > 0.004 && l < 1) { const G0 = this.s.goDir || (this.s.goDir = V(fx, 0, fz)); G0.lerp(V(dx / l, 0, dz / l), 1 - Math.exp(-10 * dt)); if (G0.lengthSq() > 1e-4) G0.normalize(); } else if (sp < 0.1) this.s.goDir = null; g.copy(R.position); }
    // its hands: where it's been told to put them (a door frame, you), else wherever they find a hold
    const fwd = tv.set(fx, 0, fz);
    if (S) {
      // open doors' leaves near it, for its limbs to keep out of (and hold on to)
      this.leafT = (this.leafT || 0) - dt;
      if (this.leafT <= 0) {
        this.leafT = 0.2; const lv = [], mo = G.monster;
        if (mo && mo.brain && mo.brain.where === 'floor') for (const d of mo.doors()) if (d.tip && Math.abs(d.theta) > 0.05 && Math.hypot(d.mid.x - R.position.x, d.mid.z - R.position.z) < 5) lv.push([d.hx, d.hz, d.tip.x, d.tip.y, d.y]);
        this.s.leaves = lv;
      }
      this.s.set(this.head, fwd, S.grid, S.fy, this.fresh);
      for (let i = 0; i < 2; i++) {
        const a = this.arms[i], L = this.s.limbs.find((q) => q.name === ARM_LIMB[i]);
        if (a.mode === 'ik') { L.plant = { p: V().copy(a.target), n: V().subVectors(this.head, a.target).normalize() }; L.step = null; L.via = null; L.held = true; L.elbow = a.elbow || null; }
        else if (L.held) { L.held = false; L.plant = null; L.elbow = null; }
      }
    }
    this.fresh = false;
    this.s.speed = sp;
    // which way its face points: the body's heading turned by its neck. When it has you, straight into your eyes,
    // and lit from within enough to read however your light falls
    const mo = G.monster, caught = mo && mo.state === 'kill';
    { const Y = yaw + this._yaw, Pi = this._pitch; this.s.faceDir = (this.s.faceDir || V()).set(Math.sin(Y) * Math.cos(Pi), Math.sin(Pi), Math.cos(Y) * Math.cos(Pi)); }
    if (caught && G.cam) this.s.faceDir.subVectors(G.cam.position, this.head).normalize();
    this.s.glow = damp(this.s.glow || 0, caught ? (mo.enc && mo.enc.screamed ? 1.05 : 0.65) : 0, caught ? 8 : 3, dt);
    // its jaw: dropping as your stare loses its hold, wide open when it runs at you or has you
    { const B = mo && mo.brain, pl = B && B.plan; this.s.jawDrop = caught || (mo && mo.state === 'take' && mo.enc.screamed) || pl === 'hunt' ? 1 : pl === 'stare' || pl === 'ground' ? (this.stareJaw || 0) : 0; }
    // what its eyes are on: what it's looking at; else you, if it can see you; else nothing in particular
    { const B = G.monster && G.monster.brain; this.s.gaze = caught && G.cam ? G.cam.position : this.lookW > 0.2 ? this.look : B && B.seeP && G.player ? G.player.eyePos(this._gz || (this._gz = V())) : null; }
    if (G.cam && G.cam.fov) { const el = G.renderer && G.renderer.domElement, h = (el && el.height) || innerHeight; this.s.pxK = Math.tan((G.cam.fov * Math.PI) / 360) / Math.max(200, h / 2); }
    this.s.update(dt, G.cam ? G.cam.position : null);
    // the face a little bigger as it lunges or opens on you
    this.headK = damp(this.headK ?? HEAD, caught ? 1 : HEAD, 12, dt); this.s.headK = this.headK;
    const sc = this.headK + clamp(this.jaw - 0.85, 0, 0.5) * 0.5;
    this.s.face.scale.setScalar(sc);
    this.s.root.visible = this.root.visible;
    this.face.position.set(0, 0, 0);
  }
}
