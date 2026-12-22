// The head coming off, as anyone but the one it happens to sees it: torn away in the monster's hand with a spray of
// sparks (it's Clyde's), thrown, bouncing and lying where it stops, till he's back on his feet. The kill itself (the
// grab, the lift, the scream) is in monster.js.
// Nothing passes through a wall or the floor: what flies is kept out of walls by the floor's own collision and
// lands on its ground.
import * as THREE from 'three';
import { G } from '../game/state.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tv = V(), tq = new THREE.Quaternion();

// ---- sounds (dry, physical; registered on the game's audio) ----
const SOUNDS = {
  bcrunch(d, t, o) { // a neck going: a dense crackle over a low thump
    const v = o.v ?? 1;
    this.thump(d, t, { f: 85, vol: 0.55 * v, dur: 0.12 });
    for (let i = 0; i < 7; i++) this.noiseBurst(d, t + Math.random() * 0.07, { dur: 0.012 + Math.random() * 0.012, f: 900 + Math.random() * 1600, q: 2.5, vol: (0.35 + Math.random() * 0.3) * v });
  },
  bmetal(d, t, o) { // the same on a robot's neck: crushed sheet metal and a snapped cable
    const v = o.v ?? 1;
    this.noiseBurst(d, t, { dur: 0.06, f: 1700, q: 1.4, vol: 0.5 * v });
    for (let i = 0; i < 6; i++) this.noiseBurst(d, t + Math.random() * 0.08, { dur: 0.01, f: 2500 + Math.random() * 2500, q: 4, vol: 0.3 * v });
    this.thump(d, t, { f: 110, vol: 0.35 * v, dur: 0.08 });
  },
  hpop(d, t, o) { // a cartoon pop: a short burst and a quick rising blip
    const v = o.v ?? 1;
    this.noiseBurst(d, t, { dur: 0.035, f: 1400, q: 0.8, vol: 0.55 * v });
    this.tone(d, t, { f: 320, f2: 980, dur: 0.07, vol: 0.32 * v, type: 'sine' });
  },
  hknock(d, t, o) { // a head landing: a dull knock (a robot's: a hollow tin clank)
    const v = o.v ?? 1;
    if (o.metal) { this.noiseBurst(d, t, { dur: 0.04, f: 1300, q: 2, vol: 0.45 * v }); this.tone(d, t, { f: 640 + Math.random() * 120, dur: 0.09, vol: 0.12 * v, type: 'triangle' }); }
    else { this.thump(d, t, { f: 95, vol: 0.6 * v, dur: 0.09 }); this.noiseBurst(d, t, { dur: 0.025, f: 650, q: 1, vol: 0.3 * v }); }
  },
  sparks(d, t, o) { this.clicks(d, t, 6 + Math.floor(Math.random() * 6), { spread: 0.03, f: 4200, vol: 0.18 * (o.v ?? 1), dur: 0.008 }); },
};

// ---- sparks: a handful of short bright streaks that fall and fade ----
class Sparks {
  constructor(scene) {
    this.n = 160; this.p = []; const pos = new Float32Array(this.n * 6);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false; this.lines.visible = false; scene.add(this.lines);
  }
  burst(at, n, dir) {
    for (let i = 0; i < n && this.p.length < this.n; i++) {
      const v = V((Math.random() - 0.5) * 2.4, Math.random() * 2.2 + 0.4, (Math.random() - 0.5) * 2.4);
      if (dir) v.addScaledVector(dir, 1.2);
      this.p.push({ x: at.clone(), v, life: 0.25 + Math.random() * 0.4 });
    }
  }
  update(dt) {
    const a = this.geo.attributes.position.array;
    this.p = this.p.filter((s) => (s.life -= dt) > 0);
    let k = 0;
    for (const s of this.p) {
      s.v.y -= 9.8 * dt; s.x.addScaledVector(s.v, dt);
      a[k++] = s.x.x; a[k++] = s.x.y; a[k++] = s.x.z;
      a[k++] = s.x.x - s.v.x * 0.025; a[k++] = s.x.y - s.v.y * 0.025; a[k++] = s.x.z - s.v.z * 0.025;
    }
    for (; k < a.length; k++) a[k] = 0;
    this.geo.attributes.position.needsUpdate = true; this.geo.setDrawRange(0, this.p.length * 2);
    this.lines.visible = this.p.length > 0;
  }
}

// ---- something thrown: a point with a spin, kept out of walls and landing on the ground where it is ----
class Tumbler {
  constructor(pos, vel, spin, r, metal) { this.pos = pos.clone(); this.vel = vel.clone(); this.spin = spin.clone(); this.q = new THREE.Quaternion(); this.r = r; this.metal = metal; this.rest = 0; this.zone = null; this.knockT = 0; }
  step(dt, quat) {
    if (quat) this.q.copy(quat);
    this.zone = G.world.zoneFor(this.pos, this.zone);
    const z = this.zone;
    const ground = z && z.ground ? z.ground(this.pos.x, this.pos.z) : this.pos.y - 1;
    this.vel.y -= 9.8 * dt;
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    let [cx, cz] = z && z.collide ? z.collide(nx, nz, this.r) : [nx, nz];
    // pushed back by a wall: it bounces off it
    if (Math.abs(cx - nx) > 1e-4 || Math.abs(cz - nz) > 1e-4) {
      const px = cx - nx, pz = cz - nz, L = Math.hypot(px, pz) || 1, ux = px / L, uz = pz / L, vn = this.vel.x * ux + this.vel.z * uz;
      if (vn < 0) { this.vel.x -= 1.6 * vn * ux; this.vel.z -= 1.6 * vn * uz; this.vel.x *= 0.7; this.vel.z *= 0.7; this.spin.multiplyScalar(0.7); this.knock(Math.abs(vn)); }
    }
    this.pos.x = cx; this.pos.z = cz; this.pos.y += this.vel.y * dt;
    const floor = ground + this.r * 0.85;
    let onFloor = false;
    if (this.pos.y <= floor) {
      this.pos.y = floor; onFloor = true;
      if (this.vel.y < -0.6) this.knock(-this.vel.y);
      this.vel.y = this.vel.y < -0.6 ? -this.vel.y * 0.32 : 0;
      this.vel.x *= Math.exp(-9 * dt); this.vel.z *= Math.exp(-9 * dt); this.spin.multiplyScalar(Math.exp(-8 * dt));
    }
    // headroom: never through the ceiling
    if (z && z.ground && this.pos.y > ground + 2.5) { this.pos.y = ground + 2.5; this.vel.y = Math.min(0, this.vel.y); }
    const w = this.spin.length();
    if (w > 1e-4) { tq.setFromAxisAngle(tv.copy(this.spin).multiplyScalar(1 / w), w * dt); this.q.premultiply(tq); }
    this.rest = onFloor && Math.hypot(this.vel.x, this.vel.y, this.vel.z) < 0.25 ? this.rest + dt : 0;
    this.knockT -= dt;
    return onFloor;
  }
  knock(v) { if (this.knockT > 0 || v < 0.8 || !G.audio) return; this.knockT = 0.12; G.audio.play('hknock', { pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z }, vol: Math.min(1, v / 3), metal: this.metal }); }
}

// the tear's own sounds, put on the game's audio the first time one is needed
export const playTear = (n, o = {}) => { if (!G.audio) return; if (!G.audio.sounds.bcrunch) Object.assign(G.audio.sounds, SOUNDS); G.audio.play(n, o); };

export class HeadOff {
  constructor(scene) { this.scene = scene; this.sparks = null; this.h = null; }
  // off his neck, into the monster's hand (at `hand`): a copy of it, his own hidden
  tear(pa, hand) {
    const neck = pa.head.parent.getWorldPosition(V());
    if (!this.sparks) this.sparks = new Sparks(this.scene);
    this.clear();
    pa.head.updateMatrixWorld(true);
    const mesh = pa.head.clone(true);
    pa.head.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    this.scene.add(mesh); pa.head.visible = false;
    this.h = { mesh, pa, off: mesh.position.clone().sub(hand), last: mesh.position.clone(), vel: V(), body: null };
    this.sparks.burst(neck, 40, null);
    playTear('bmetal', { pos: neck, vol: 1 }); playTear('hpop', { pos: neck, vol: 0.8 }); playTear('sparks', { pos: neck, vol: 1 });
  }
  // while it's in the hand
  carry(hand, dt) {
    const h = this.h; if (!h || h.body) return;
    h.mesh.position.copy(hand).add(h.off);
    h.vel.lerp(tv.subVectors(h.mesh.position, h.last).multiplyScalar(1 / Math.max(dt, 1 / 120)), 0.5); h.last.copy(h.mesh.position);
  }
  // let go, with the throw the hand gave it
  toss(dir) {
    const h = this.h; if (!h || h.body) return;
    const v = h.vel.clone().clampLength(0, 2).multiplyScalar(0.4).add(dir);
    h.body = new Tumbler(h.mesh.position, v, V((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10), 0.13, true);
    h.body.q.copy(h.mesh.quaternion);
  }
  clear() { if (this.h) { this.scene.remove(this.h.mesh); this.h.pa.head.visible = true; this.h = null; } }
  update(dt) {
    const h = this.h;
    if (this.sparks) {
      this.sparks.update(dt);
      // the stump still fizzes now and then while he lies there
      if (h && h.pa.dead && h.pa.deadT < 4 && Math.random() < dt * 2.5) {
        const n = h.pa.head.parent.getWorldPosition(V()); this.sparks.burst(n, 4, null); playTear('sparks', { pos: n, vol: 0.5 });
      }
    }
    if (!h) return;
    if (!h.body && h.pa.dead) this.toss(tv.set(0, 0.5, 0)); // (it was called away with the head still in its hand)
    if (h.body) { if (h.body.rest < 0.5) h.body.step(dt); h.mesh.position.copy(h.body.pos); h.mesh.quaternion.copy(h.body.q); }
    h.mesh.visible = h.pa.root.visible;
    if (h.pa.alive && !h.pa.seizedBy) this.clear(); // his head's back on when he's up again
  }
}
