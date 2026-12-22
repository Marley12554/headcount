// The kill: after its face has held yours a moment, it bites at the neck and tears the head off. Cartoonish on
// purpose: the head pops off. Hooked into the catch through G.catchBite (called once at the end of the face hold;
// it returns how many more seconds the catch waits before the dark, or before Clyde goes down).
//  - you (no body to show): it drops to your neck, the jaw gapes and snaps shut, it yanks your head up, the head
//    pops off and the view is the head: thrown, tumbling, bouncing on the floor, rolling to rest looking up at it.
//  - Clyde (seen from outside): it leans in, mouth down over his head to his neck, bites, tears up and back with a
//    couple of shakes, and his head comes off with a spray of sparks, flies, bounces and lies where it stops.
// Nothing passes through a wall or the floor: what flies is kept out of walls by the floor's own collision and
// lands on its ground.
import * as THREE from 'three';
import { G } from '../game/state.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tv = V(), tv2 = V(), tq = new THREE.Quaternion(), te = new THREE.Euler();
const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const BITE_YOU = 2.95, BITE_CLYDE = 0.85;
const DIVE = 0.24, SNAP = 0.3, POP = 0.62;              // you: dive to the neck, jaw shut, head off
const C_DOWN = 0.32, C_SNAP = 0.38, C_POP = 0.74;       // Clyde: the same beats, a little slower to read from outside

// ---- sounds (dry, physical; registered on the game's audio) ----
const SOUNDS = {
  bcrunch(d, t, o) { // jaws shutting on a neck: a dense crackle over a low thump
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

export function installBite(mo) {
  const st = { who: null };
  let sparks = null, clydeHead = null;
  const regSounds = () => { if (G.audio && !G.audio.sounds.bcrunch) Object.assign(G.audio.sounds, SOUNDS); };
  const play = (n, o = {}) => { regSounds(); if (G.audio) G.audio.play(n, o); };
  const scene = () => mo.body.s.root.parent;

  G.catchBite = (who, m, pa) => {
    if (who === 'player') { Object.assign(st, { who, t0: m.t, popped: false, snapped: false, head: null, settle: null }); return BITE_YOU; }
    if (who === 'partner' && pa && pa.head) { Object.assign(st, { who, t0: m.t, pa, popped: false, snapped: false, prevMouth: null }); return BITE_CLYDE; }
    return 0;
  };

  // where its teeth are: the face's centre, a little down (the picture's mouth sits low on the face)
  const mouth = (out) => { const f = mo.body.s.face; f.updateMatrixWorld(true); return f.localToWorld(out.set(0, -0.07, 0.03)); };

  // ---- you ----
  const kill0 = mo.doKill.bind(mo);
  mo.doKill = (dt) => {
    kill0(dt);
    if (st.who !== 'player' || mo.state !== 'kill') return;
    const b = mo.body, p = G.player, T = mo.t - st.t0;
    const e = mo.eye(V()), dx = mo.pos.x - p.pos.x, dz = mo.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (!st.popped) {
      // dive: from holding your face to the side of your neck, the jaw gaping as it goes
      const neck = V(p.pos.x + ux * 0.1, e.y - 0.3, p.pos.z + uz * 0.1);
      const hold = V(e.x + ux * 0.3, e.y - 0.02, e.z + uz * 0.3);
      const k = ss(0, DIVE, T);
      const goal = hold.lerp(V(neck.x + ux * 0.05, neck.y + 0.07, neck.z + uz * 0.05), k);
      // the yank: up and back toward it, with two hard shakes
      const yk = ss(SNAP, POP, T), shake = T > SNAP ? Math.sin((T - SNAP) * 34) * 0.07 * (1 - yk * 0.5) : 0;
      goal.x += ux * 0.18 * yk - uz * shake; goal.z += uz * 0.18 * yk + ux * shake; goal.y += 0.32 * yk;
      b.headGoal = mo.headGoalFor(goal, e, b.headGoal || V());
      b.s.bite = T < DIVE ? -k : T < SNAP ? -1 + 2 * ss(DIVE, SNAP, T) : 1;
      if (T >= DIVE + 0.02 && !st.snapped) { st.snapped = true; play('bcrunch', { vol: 1 }); p.shake = 0.07; p.encShake = 0.05; }
      if (T >= SNAP) {
        // your head is in its mouth: the view goes where its mouth goes, jerked about
        if (!st.held) {
          st.held = true; st.roll = 0;
          p.camAnim = st.camFn = (dt2) => {
            const cam = G.cam, m = mouth(tv2);
            // just in front of its teeth on your side, looking back past it
            cam.position.set(m.x - ux * 0.32, m.y + 0.05, m.z - uz * 0.32);
            st.roll += dt2 * 2.5;
            cam.rotation.order = 'YXZ';
            cam.rotation.set(-0.35 + Math.sin(mo.t * 40) * 0.08, Math.atan2(ux, uz) + Math.PI + Math.sin(mo.t * 31) * 0.12, Math.sin(st.roll) * 0.5);
            cam.updateMatrixWorld(); p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
            return true;
          };
        }
      }
      for (const a of b.arms) { a.mode = 'ik'; }
      if (T >= POP) {
        // off: the head flies, the view tumbling with it
        st.popped = true; play('hpop', { vol: 1 }); p.shake = 0;
        const cam = G.cam, side = Math.random() < 0.5 ? -1 : 1;
        st.head = new Tumbler(cam.position, V(-ux * 0.9 - uz * side * 0.45, 1.9, -uz * 0.9 + ux * side * 0.45), V((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 4, side * 8), 0.11, false);
        st.head.q.copy(cam.quaternion);
        p.camAnim = st.camFn = (dt2) => {
          const H = st.head; if (!H) return false;
          if (H.rest > 0.15) {
            // come to rest on its side, turned so it can see what did it
            if (!st.settle) { st.settle = { t: 0, q0: H.q.clone() }; }
            const S = st.settle; S.t = Math.min(1, S.t + dt2 * 2.2);
            const f = mo.body.faceWorld(tv2), yaw = Math.atan2(-(f.x - H.pos.x), -(f.z - H.pos.z));
            const pit = Math.atan2(f.y - H.pos.y, Math.hypot(f.x - H.pos.x, f.z - H.pos.z)) * 0.6;
            tq.setFromEuler(te.set(pit, yaw, side * 1.35, 'YXZ'));
            H.q.copy(S.q0).slerp(tq, ss(0, 1, S.t));
          } else H.step(dt2);
          const cam = G.cam; cam.position.copy(H.pos); cam.quaternion.copy(H.q); cam.updateMatrixWorld();
          p.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
          return true;
        };
      }
    } else {
      // it straightens with your head gone, and looks down at where it rolled
      b.headGoal = null; b.s.bite = Math.max(-0.4, (b.s.bite || 0) - dt * 3);
      for (const a of b.arms) a.mode = 'hang';
      if (st.head) { b.look.copy(st.head.pos); b.lookW = 1; }
    }
  };

  // ---- Clyde ----
  const take0 = mo.doTake.bind(mo);
  mo.doTake = (dt) => {
    take0(dt);
    if (st.who !== 'partner' || mo.state !== 'take') return;
    const b = mo.body, pa = st.pa, T = mo.t - st.t0;
    if (T < 0) return;
    const neck = pa.head.parent ? pa.head.parent.getWorldPosition(V()) : pa.headPos(V());
    if (st.neck0 === undefined) st.neck0 = neck.clone();
    const N = st.neck0;
    const dx = pa.pos.x - mo.pos.x, dz = pa.pos.z - mo.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; // toward him
    if (!st.popped) {
      // over his head first, then down to the side of his neck
      const over = V(N.x - ux * 0.08, N.y + 0.5, N.z - uz * 0.08), bite = V(N.x - ux * 0.14, N.y + 0.09, N.z - uz * 0.14);
      const k1 = ss(0, C_DOWN * 0.55, T), k2 = ss(C_DOWN * 0.45, C_DOWN, T);
      const goal = V().copy(pa.headPos(V())).addScaledVector(V(-ux, 0, -uz), 0.34).lerp(over, k1).lerp(bite, k2);
      const yk = ss(C_SNAP, C_POP, T), shake = T > C_SNAP ? Math.sin((T - C_SNAP) * 30) * 0.09 * (1 - yk * 0.4) : 0;
      goal.x += -ux * 0.3 * yk + uz * shake; goal.z += -uz * 0.3 * yk - ux * shake; goal.y += 0.42 * yk;
      b.headGoal = mo.headGoalFor(goal, N, b.headGoal || V());
      b.look.copy(N); b.lookW = 1; b.s.gaze = N;
      b.s.bite = T < C_DOWN ? -ss(0, C_DOWN, T) : T < C_SNAP ? -1 + 2 * ss(C_DOWN, C_SNAP, T) : 1;
      if (T >= C_SNAP && !st.snapped) {
        st.snapped = true; play('bmetal', { pos: N, vol: 1 });
        // the head is in its teeth: a copy of it rides with the mouth (his own is hidden), sparks from the stump
        if (!sparks) sparks = new Sparks(scene());
        if (clydeHead) { clydeHead.mesh.parent && clydeHead.mesh.parent.remove(clydeHead.mesh); clydeHead = null; }
        pa.head.updateMatrixWorld(true);
        const copy = pa.head.clone(true);
        pa.head.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
        scene().add(copy);
        const m = mouth(V()), fq = mo.body.s.face.getWorldQuaternion(new THREE.Quaternion());
        clydeHead = { mesh: copy, pa, off: copy.position.clone().sub(m).applyQuaternion(fq.clone().invert()), qoff: fq.clone().invert().multiply(copy.quaternion), body: null };
        pa.head.visible = false;
        sparks.burst(N, 26, null); play('sparks', { pos: N, vol: 1 });
      }
      if (clydeHead && !clydeHead.body) {
        // carried in its teeth
        const m = mouth(V()), fq = mo.body.s.face.getWorldQuaternion(new THREE.Quaternion());
        clydeHead.mesh.position.copy(m).add(tv.copy(clydeHead.off).applyQuaternion(fq));
        clydeHead.mesh.quaternion.copy(fq).multiply(clydeHead.qoff);
        if (st.prevMouth) st.vel = tv2.subVectors(clydeHead.mesh.position, st.prevMouth).multiplyScalar(1 / Math.max(dt, 1 / 120)).clone();
        st.prevMouth = clydeHead.mesh.position.clone();
        if (Math.random() < dt * 30) { sparks.burst(N, 2, null); }
      }
      if (T >= C_POP) {
        st.popped = true;
        play('hpop', { pos: clydeHead ? clydeHead.mesh.position : N, vol: 1 });
        if (clydeHead) {
          const side = Math.random() < 0.5 ? -1 : 1, v = (st.vel || V()).clone().multiplyScalar(0.5);
          v.add(V(uz * side * 1.3 - ux * 0.6, 1.6, -ux * side * 1.3 - uz * 0.6));
          clydeHead.body = new Tumbler(clydeHead.mesh.position, v, V((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10), 0.13, true);
          clydeHead.body.q.copy(clydeHead.mesh.quaternion);
          sparks.burst(N, 30, null); play('sparks', { pos: N, vol: 1 });
        }
      }
    } else {
      b.s.bite = Math.max(-0.3, (b.s.bite || 0) - dt * 3);
      if (clydeHead && clydeHead.body) { b.look.copy(clydeHead.body.pos); b.lookW = 1; b.s.gaze = clydeHead.body.pos; }
    }
  };

  // ---- every frame: what's still flying, the sparks; Clyde's head back on when he's up again ----
  const upd0 = mo.update.bind(mo);
  mo.update = (dt) => {
    upd0(dt);
    if (sparks) {
      sparks.update(dt);
      // a stump still fizzing now and then while he lies there
      if (clydeHead && clydeHead.pa.dead && clydeHead.pa.deadT < 4 && Math.random() < dt * 2.5) {
        const n = clydeHead.pa.head.parent.getWorldPosition(V()); sparks.burst(n, 4, null); play('sparks', { pos: n, vol: 0.5 });
      }
    }
    if (clydeHead && clydeHead.body) {
      const H = clydeHead.body;
      if (H.rest < 0.5) H.step(dt);
      clydeHead.mesh.position.copy(H.pos); clydeHead.mesh.quaternion.copy(H.q);
    }
    if (clydeHead && clydeHead.pa.alive && !clydeHead.pa.seizedBy) {
      clydeHead.mesh.parent && clydeHead.mesh.parent.remove(clydeHead.mesh);
      clydeHead.pa.head.visible = true; clydeHead = null;
    }
    // the catch ended some other way than the usual dark and respawn (a restart, a test): give the camera back
    if (st.who === 'player' && mo.state !== 'kill' && mo.state !== 'carry') {
      const p = G.player;
      if (p && st.camFn && p.camAnim === st.camFn) { p.camAnim = null; p.shake = 0; p.encShake = 0; }
      st.who = null; st.head = null; st.held = false; st.camFn = null;
    }
    if (st.who === 'partner' && mo.state !== 'take') { st.who = null; }
  };
}
