// The new creature from the user's picture (driven in the game through newbody.js).
// The face is cut straight from the picture and always turns to face the camera. The body is the picture's
// skeleton in 3D: stick-thin matte black limbs with knobbly joints, the same joints and proportions, long
// fingers and toes with claws. Every hand and foot is planted on a wall, the floor or the ceiling; as the body
// moves, a limb that has been left too far behind lets go and steps to a new hold ahead (inverse kinematics,
// FABRIK, on each limb).
import { G } from '../game/state.js';
import * as THREE from 'three';
import faceURL from './sprawler_face.png';
import eyeURL from './sprawler_eye.png';
import { buildJaw, buildSkull, updateJaw } from './jaw.js';

// matte black, and untouched by the haze, so it stays a hard black shape at any distance: something laid over the
// corridor rather than part of it
// (unlit: a lit black still went pale gray under the flashlight; the picture's body is a flat black shape)
// flat black that ignores the room's light (it shouldn't belong there), with only a faint cold edge where a
// limb turns away from you, so it reads as a thin round shape and not a cut-out
const BLACK = new THREE.ShaderMaterial({
  uniforms: { rim: { value: new THREE.Color(0x0c0d0f) } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 rim; varying vec3 vN; varying vec3 vV;
    void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(rim * pow(f, 3.2), 1.0); }`,
});
// the same black for the head, whose shape follows the jaw (jaw.js)
const BLACK_HEAD = new THREE.ShaderMaterial({
  uniforms: BLACK.uniforms, fragmentShader: BLACK.fragmentShader,
  vertexShader: `#include <common>
    #include <morphtarget_pars_vertex>
    varying vec3 vN; varying vec3 vV;
    void main() {
      #include <beginnormal_vertex>
      #include <morphnormal_vertex>
      #include <begin_vertex>
      #include <morphtarget_vertex>
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
});
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = V(), tmp2 = V(), UPV = V(0, 1, 0);

// The limbs, read off the picture. Lengths in metres; 'pref' is the way the limb reaches out to find a hold,
// in the body's frame (x to its right, y up, z forward). The overhead arm has four parts (a short one off the
// shoulder, a long one up to the ceiling, a short one down, and a long one out to the hand).
const LIMBS = [
  { name: 'overhead', at: 'shoulder', len: [0.55, 1.15, 0.5, 1.35], r: [0.066, 0.04], end: 'hand', pref: [0.75, 0.8, 0.35], pole: [0.7, 1, 0] },
  { name: 'wallArm', at: 'shoulderL', len: [0.45, 1.1, 1.2], r: [0.064, 0.04], end: 'hand', pref: [-0.9, -0.55, 0.15], pole: [-0.6, 0.2, 0.3] },
  { name: 'legIn', at: 'pelvis', len: [0.9, 1.15], r: [0.07, 0.04], end: 'foot', pref: [-0.25, -1, 0.15], pole: [0, 0.6, 0.5] },
  { name: 'legOut', at: 'pelvis', len: [0.8, 0.7, 1.6], r: [0.066, 0.038], end: 'foot', pref: [0.8, -0.75, -0.1], pole: [0.3, 1, 0] },
];

const PALE_NEAR = 0.32, PALE_FAR = 7;
// How it goes about, most of the time: tall and stooped, on the floor, its long arms put down ahead of it like a second pair
// of legs. side: which side of it the limb comes down on (m), at: how far ahead of where it's attached it stands at rest,
// pole: the way its joints bend (right, up, ahead), len: how much of its length it uses, held in like this
const WALK = {
  overhead: { side: 0.34, at: 0.5, pole: [0.5, 0.1, -0.85], len: 0.78 },
  wallArm: { side: -0.34, at: 0.5, pole: [-0.5, 0.1, -0.85], len: 1 },
  legIn: { side: -0.2, at: -0.05, pole: [-0.2, 0, 1], len: 1 },
  legOut: { side: 0.24, at: -0.05, pole: [0.2, 0, 1], len: 0.62 },
};
export class Sprawler {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); this.root.name = 'sprawler'; scene.add(this.root);
    // the face: a flat cut-out from the picture, turned the way its head is turned; its eyes are separate and look about
    const tex = new THREE.TextureLoader().load(faceURL); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    // lit like the rest of the room (dark until a light finds it) and cut out with a hard edge, so it writes depth and
    // anything in front of it hides it
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.375, 1, 16), new THREE.MeshLambertMaterial({ map: tex, color: 0x8c8884, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, alphaTest: 0.45, side: THREE.FrontSide }));
    this.root.add(this.face);
    this.jawNow = 0; // how far its jaw hangs, on its way to jawDrop (0..1; jaw.js)
    // the eyes, cut out of the picture and put back on their own: the white, and a black pupil on it. Each slides about
    // in its socket and the pupil in its white, so they look at things before the head comes round
    const etex = new THREE.TextureLoader().load(eyeURL); etex.colorSpace = THREE.SRGBColorSpace;
    const ewhite = new THREE.MeshLambertMaterial({ map: etex, color: 0x9c9a94, alphaTest: 0.35, emissive: 0xffffff, emissiveMap: etex, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const epupil = new THREE.MeshBasicMaterial({ color: 0x050505, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const PX = 0.29 / 480;
    this.eyes = [[173.5, 211], [322, 210.5]].map(([x, y]) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(64 * PX, 40 * PX), ewhite);
      const pu = new THREE.Mesh(new THREE.CircleGeometry(14.8 * PX, 28), epupil); pu.position.z = 0.0008; w.add(pu);
      const home = V((x / 480 - 0.5) * 0.29, (0.5 - y / 620) * 0.375, 0.0015);
      w.position.copy(home); this.face.add(w);
      return { w, pu, home, x: 0, y: 0, px: 0, py: 0 };
    });
    this.blinkT = 3 + Math.random() * 4; this.blink = 0; this.sac = { x: 0, y: 0, t: 0 };
    // the face on a shallow mask, its mouth a jaw that bites (jaw.js)
    this.bite = 0; buildJaw(this);
    // the black back of the head, grown from the face's own outline
    this.skull = new THREE.Mesh(new THREE.BufferGeometry(), BLACK_HEAD); buildSkull(this); this.root.add(this.skull);
    this.segGeo = new THREE.CylinderGeometry(0.78, 1, 1, 8, 1); this.segGeo.translate(0, 0.5, 0); // narrower at the far end
    this.knob = new THREE.SphereGeometry(1, 10, 8);
    this.pos = V(); this.fwd = V(0, 0, -1); this.t = 0;
    this.torso = this.chainMeshes(2, [0.115, 0.08]); this.torsoJ = [V(), V(), V()];
    this.neck = this.chainMeshes(1, [0.09, 0.09])[0]; // from the shoulders up into the back of the head
    this.collar = this.chainMeshes(1, [0.08, 0.08])[0]; // across to the other shoulder, where its second arm hangs
    this.limbs = LIMBS.map((d) => ({
      ...d, len: d.len.map((x) => x * 1.12), reach: d.len.reduce((a, b) => a + b, 0) * 1.12, J: d.len.map(() => V()).concat([V()]),
      meshes: this.chainMeshes(d.len.length, d.r), digits: this.digits(d.end),
      plant: null, step: null, lastStep: -1, seed: Math.random() * 10,
    }));
  }
  // one tapered black tube per bone, a knob at every joint
  chainMeshes(n, [r0, r1]) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = r0 + (r1 - r0) * (i / Math.max(1, n - 1));
      const seg = new THREE.Mesh(this.segGeo, BLACK); seg.userData.r = r; this.root.add(seg);
      const seg2 = new THREE.Mesh(this.segGeo, BLACK); this.root.add(seg2); seg.userData.seg2 = seg2;
      const kn = new THREE.Mesh(this.knob, BLACK); kn.scale.setScalar(r * 1.04); this.root.add(kn);
      out.push({ seg, kn });
    }
    return out;
  }
  // fingers (five, long) or toes (four): two bones each, the last tapering to a claw
  digits(kind) {
    const n = kind === 'hand' ? 5 : 4, out = [];
    for (let i = 0; i < n; i++) {
      const bones = [];
      for (let k = 0; k < 3; k++) {
        const seg = new THREE.Mesh(this.segGeo, BLACK); seg.userData.r = [0.011, 0.008, 0.0035][k]; this.root.add(seg); bones.push(seg);
      }
      out.push(bones);
    }
    return out;
  }
  bone(mesh, a, b, r0, r1 = r0) {
    const d = tmp.subVectors(b, a), l = d.length() || 1e-4;
    mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UPV, d.multiplyScalar(1 / l));
    const r = Math.max((r0 + r1) / 2, this.minR || 0);
    mesh.scale.set(r, l, r);
  }
  // the body's frame: right, up, forward
  frame() {
    const f = this.fwd, r = V().crossVectors(f, UPV).normalize();
    return { f, r, u: UPV };
  }
  toWorld(v3) { const { f, r, u } = this.frame(); return V().addScaledVector(r, v3[0]).addScaledVector(u, v3[1]).addScaledVector(f, v3[2]); }
  // where the body's parts are, given the root (the head) and its sway
  bodyPoints() {
    const { f, r, u } = this.frame(), H = this.pos;
    const sw = this.sway || 0;
    const hk = this.headK || 1; // (a big head sits further out from the shoulders)
    const shoulder = V().copy(H).addScaledVector(u, -0.12 * hk).addScaledVector(f, -0.1 * hk).addScaledVector(r, 0.02);
    const shoulderL = V().copy(H).addScaledVector(u, -0.2 * hk).addScaledVector(r, -0.12).addScaledVector(f, -0.05 * hk);
    // the hips out to one side, as far as the room allows (spread 1: the picture's sprawl; 0: drawn in under it)
    const sp = this.spread ?? 1, sd = this.side ?? 1;
    const pelvis = V().copy(H).addScaledVector(f, -0.5 + (1 - sp) * 0.2).addScaledVector(u, -0.5 - (1 - sp) * 0.45 + sw * 0.1).addScaledVector(r, -0.8 * sp * sd);
    // on the floor and upright: the hips high behind it, the back bent over
    const wd = this.wild ?? 1; if (wd < 1) pelvis.lerp(V().copy(H).addScaledVector(f, -0.5).addScaledVector(u, -0.62 - (this.dip || 0)).addScaledVector(r, -0.05 * sd), 1 - wd);
    // the hips trail where they were a moment ago (they swing out on a turn, drag behind when it starts)
    if (this.lag) pelvis.add(this.lag);
    // right down under something low, its hips come up off the floor behind it instead of through it
    if (this.low > 0.02) pelvis.y = Math.max(pelvis.y, this.fy + 0.3 * this.low);
    // and it breathes: slow, uneven
    const br = Math.sin(this.t * 1.7) * 0.025 + Math.sin(this.t * 0.63) * 0.02;
    shoulder.addScaledVector(u, br); shoulderL.addScaledVector(u, br * 0.8);
    const mid = V().lerpVectors(shoulder, pelvis, 0.45).addScaledVector(u, -0.12 + 0.24 * (1 - wd)).addScaledVector(r, 0.08 * wd);
    if (wd < 1) { pelvis.y = Math.max(pelvis.y, this.fy + 0.42); shoulder.addScaledVector(u, -(this.dip || 0) * 0.6); }
    // none of it in a wall, whichever way it has turned: drawn in to this side of it
    if (this.grid && this.root0) { const c = V().set(this.root0.x, Math.min(H.y, this.fy + 1.7), this.root0.z); for (const q of [pelvis, mid, shoulder, shoulderL]) this.keepOut(q, c, 0.13); }
    return { shoulder, shoulderL, pelvis, mid };
  }
  // a hold for a limb: a ray from where it's attached, out its preferred way (turned a little at random),
  // to the first wall, floor or ceiling within reach
  findHold(L, A, grid, fy, ahead = 0.6) {
    // the way it reaches drifts slowly, so it never settles into one fixed pose
    const t = this.t, q = L.seed || 0;
    const pref = this.toWorld([L.pref[0] + Math.sin(t * 0.37 + q) * 0.3, L.pref[1] + Math.sin(t * 0.29 + q * 2) * 0.25, L.pref[2] + Math.sin(t * 0.41 + q * 3) * 0.3]).normalize();
    let best = null;
    for (let k = 0; k < 14; k++) {
      const d = V().copy(pref).add(V((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)).addScaledVector(this.fwd, ahead).normalize();
      const h = this.ray(grid, fy, A.x, A.y, A.z, d.x, d.y, d.z, L.reach * 0.92);
      if (!h || h.t < L.reach * 0.4) continue;
      const p = V(A.x + d.x * h.t, A.y + d.y * h.t, A.z + d.z * h.t), n = V(h.nx, h.ny, h.nz);
      // closer to the preferred way and further ahead scores better
      const s = d.dot(pref) + d.dot(this.fwd) * 0.5 - Math.abs(h.t - L.reach * 0.75) * 0.6;
      if (!best || s > best.s) best = { p, n, s };
    }
    return best;
  }
  // where a foot or a hand comes down next, walking: on the floor, lead metres ahead of where it stands at rest, on its own
  // side; nearer if there's a wall or a door in the way
  // (on: how far the rest of it will have gone by the time it lands)
  findFloor(L, A0, lead, on = 0) {
    const w = WALK[L.name], { f, r } = this.frame(), d = this.goDir || f, A = on ? V().copy(A0).addScaledVector(d, on) : A0; if (on && this.cutOff(A0, A)) return this.findFloor(L, A0, lead, on > 0.3 ? on * 0.5 : 0);
    for (const k of [1, 0.75, 0.5, 0.25, 0]) for (const s of [1, 0.5, 0]) {
      const p = V(A.x + r.x * w.side * s + f.x * w.at * (k + 0.3) / 1.3 + d.x * lead * k, this.fy, A.z + r.z * w.side * s + f.z * w.at * (k + 0.3) / 1.3 + d.z * lead * k), low = V(p.x, this.fy + 0.35, p.z);
      if (A.distanceTo(p) > this.far(L) * 0.97 || this.cutOff(A, p) || this.cutOff(V(this.pos.x, this.fy + 0.9, this.pos.z), low) || this.cutOff(low, V(p.x, this.fy + 0.05, p.z))) continue;
      return { p, n: V(0, 1, 0) };
    }
    { for (const s of [1, 0.4, 0]) { const p = V(A.x + r.x * w.side * s, this.fy, A.z + r.z * w.side * s); if (!this.cutOff(A0, p)) return { p, n: V(0, 1, 0) }; } }
    return null;
  }
  far(L) { return L.reach * WALK[L.name].len * 0.97; }
  poleOf(L) { return this.toWorld(!L.held && !L.elbow && (this.wild ?? 1) < 0.5 && WALK[L.name] ? WALK[L.name].pole : L.pole).normalize(); }
  // where the way from where it's attached (A) to its hand (T) turns: the last place the shoulder or hip has been, these last few
  // steps, with a clear line both ways
  // the whole way back along where it has been (its newest places first), from A to the first of them with a clear way to T: each
  // turn on it. Null when there isn't one
  // (or when the way round is longer than the limb is)
  route(L, A, T) {
    const P = this.wayTo(L, A, T); if (!P) return null;
    let l = 0, q = A; for (const c of P) { l += c.distanceTo(q); q = c; } return l + q.distanceTo(T) > L.reach * 1.05 ? null : P;
  }
  wayTo(L, A, T) {
    const W = L.way || [], P = []; let Q = A, i = W.length - 1;
    for (let k = 0; k < 4; k++) {
      let b = -1;
      for (let j = i; j >= 0; j--) { if (this.cutOff(Q, W[j])) break; b = j; if (!this.cutOff(W[j], T)) { P.push(V().copy(W[j])); return P; } }
      if (b < 0) return null;
      P.push(V().copy(W[b])); Q = W[b]; i = b - 1;
    }
    return null;
  }
  turn(L, A, T) {
    const R = this.route(L, A, T); if (R) return R[R.length - 1];
    return L.saw && A.distanceTo(L.saw) + L.saw.distanceTo(T) < L.reach * 1.05 ? L.saw : A;
  }
  // walking: its joints put where they go, from where it's attached (A) to where the hand or foot is (T). An arm: a short piece
  // out from the shoulder, then upper arm and forearm with the elbow out and back. A leg: a knee ahead; the long one with a hock
  stride(L, A, T, dt) {
    const w = WALK[L.name], J = L.J, l = L.len.map((x) => x * w.len), n = l.length, pole = this.poleOf(L), was = J.map((q) => V().copy(q)), P = [V().copy(A)];
    // two pieces, a then b long, from S to E, bent toward the pole: where the bend is
    const bend = (S, E, a, b) => { const u = V().subVectors(E, S), d0 = u.length() || 1e-4; u.multiplyScalar(1 / d0); const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.02), (a + b) * 0.998), c = Math.max(-1, Math.min(1, (d * d + a * a - b * b) / (2 * d * a))), o = V().copy(pole).addScaledVector(u, -pole.dot(u)); if (o.lengthSq() < 1e-5) o.copy(this.fwd).addScaledVector(u, -this.fwd.dot(u)); o.normalize(); return V().copy(S).addScaledVector(u, a * c * Math.min(1, d0 / d)).addScaledVector(o, a * Math.sqrt(1 - c * c)); };
    const reach = (S, m) => { const d = S.distanceTo(T); return d > m ? V().lerpVectors(S, T, m / d) : T; };
    if (n === 2) { const E = reach(A, (l[0] + l[1]) * 0.998); P.push(bend(A, E, l[0], l[1]), V().copy(E)); }
    else if (L.end === 'foot') {
      // hip to knee, knee back to hock, hock down to the foot: first and last run alongside each other
      const E = reach(A, (l[0] + l[1] + l[2]) * 0.98), K = bend(A, E, l[0] + l[2], l[1]), u = V().subVectors(K, A).normalize(); P.push(V().copy(A).addScaledVector(u, l[0]), V().copy(E).addScaledVector(u, -l[2]), V().copy(E));
    } else {
      const out = V().copy(pole).setY(0.35).normalize(), S = V().copy(A).addScaledVector(out, l[0]); if (this.grid) this.keepOut(S, A, 0.09); P.push(S);
      const fore = l[n - 1], up = l.slice(1, n - 1).reduce((x, y) => x + y, 0), E = reach(S, (up + fore) * 0.998), M = bend(S, E, up, fore); let k = 0;
      for (let i = 1; i < n - 1; i++) { k += l[i]; P.push(V().lerpVectors(S, M, k / up)); } P.push(V().copy(E));
    }
    // (changing over from the other way of going, it comes in over a moment)
    L.mix = Math.min(1, (L.mix ?? 0) + dt / 0.35); for (let i = 1; i <= n; i++) { if (L.mix < 1 && i < n) P[i].lerpVectors(was[i], P[i], L.mix); J[i].copy(P[i]); } J[0].copy(A);
    if (this.grid) for (let i = 1; i <= n; i++) this.keepOut(J[i], J[i - 1], i === n && L.tipM != null ? L.tipM : 0.06);
    L.init = true;
  }
  // its arm or leg still trailing round a corner behind it: laid along the way round (from A by C to T), not through the wall
  trail(L, A, C, T) {
    // (by every turn there is on the way back to it. No way back to it at all: the hand is drawn in to as far as it goes)
    const n = L.len.length, R = this.grid && this.cutOff(A, T) ? this.route(L, A, T) : null; let P = [V().copy(A), V().copy(C)]; T = V().copy(T);
    if (R) P = [V().copy(A), ...R.slice(-(n - 1))];
    else if (this.grid) { if (P[1].distanceTo(A) > 0.05) this.keepOut(P[1], A, 0.05); if (P[1].distanceTo(A) < 0.05) P.pop(); const q = V().copy(T); this.keepOut(q, P[P.length - 1], 0.04); const d = L.tip ? L.tip.distanceTo(q) : 0; if (d > (L.lim || 0.4)) T.lerpVectors(L.tip, q, (L.lim || 0.4) / d); else T.copy(q); }
    P.push(T);
    // (with a joint right at each turn, or the piece across it would cut the corner)
    const at = [0]; let tot = 0; for (let i = 1; i < P.length; i++) at.push(tot += P[i].distanceTo(P[i - 1]));
    const m = P.length - 1, J = [0]; for (let i = 1; i < m; i++) J.push(Math.max(J[i - 1] + 1, Math.min(n - (m - i), Math.round(n * at[i] / (tot || 1))))); J.push(n);
    for (let k = 0; k < m; k++) for (let i = J[k]; i <= J[k + 1]; i++) L.J[i].copy(V().lerpVectors(P[k], P[k + 1], (i - J[k]) / (J[k + 1] - J[k] || 1)));
    L.init = true;
  }
  // FABRIK, anchored at A, reaching for T; the inner joints start from last frame's and are pulled a little
  // toward the limb's bend direction, so knees and elbows keep bending the same way
  solve(L, A, T) {
    // a limb with a point it has to pass (its elbow on the ceiling, say): solved in two halves, each a chain of its own
    if (L.via && L.len.length >= 3) {
      const k = L.viaAt || 2;
      const a = { len: L.len.slice(0, k), r: L.r, pole: L.pole, reach: L.len.slice(0, k).reduce((x, y) => x + y, 0), J: L.J.slice(0, k + 1), init: L.initA };
      const b = { len: L.len.slice(k), r: L.r, pole: L.pole, reach: L.len.slice(k).reduce((x, y) => x + y, 0), J: L.J.slice(k), init: L.initB, tipM: L.tipM };
      this.solveChain(a, A, L.via); this.solveChain(b, L.J[k], T);
      L.initA = a.init; L.initB = b.init;
      return;
    }
    this.solveChain(L, A, T);
  }
  solveChain(L, A, T) {
    const J = L.J, n = L.len.length;
    const pole = L.name ? this.poleOf(L) : this.toWorld(L.pole).normalize();
    if (!L.init) { let p = V().copy(A); for (let i = 0; i <= n; i++) { J[i].copy(p); if (i < n) p.addScaledVector(V().subVectors(T, A).normalize().add(V().copy(pole).multiplyScalar(0.4)).normalize(), L.len[i]); } L.init = true; }
    const dist = A.distanceTo(T);
    if (dist > L.reach * 0.995) T = V().copy(A).addScaledVector(V().subVectors(T, A).normalize(), L.reach * 0.995);
    for (let i = 1; i < n; i++) J[i].addScaledVector(pole, 0.06);
    for (let it = 0; it < 12; it++) {
      J[n].copy(T);
      for (let i = n - 1; i >= 0; i--) { const d = tmp.subVectors(J[i], J[i + 1]).normalize(); J[i].copy(J[i + 1]).addScaledVector(d, L.len[i]); }
      J[0].copy(A);
      for (let i = 0; i < n; i++) { const d = tmp.subVectors(J[i + 1], J[i]).normalize(); J[i + 1].copy(J[i]).addScaledVector(d, L.len[i]); }
      // nothing goes into the ceiling, a wall or the floor: a joint that would is held just short of the surface,
      // so a limb pushed up runs along the ceiling instead of through it
      for (let i = 1; i <= n; i++) this.keepOut(J[i], J[i - 1], i === n && L.tipM != null ? L.tipM : (L.r ? L.r[0] : 0.05) + 0.03);
    }
  }
  // a long arm taking hold of someone right in front of it, by a given elbow: drawn up behind the elbow (there's far
  // more arm than the distance needs) and in from there, wherever it was before, in a moment
  fold(L, A, T, dt) {
    const n = L.len.length, J = L.J, E = this.inside(T, L.elbow), k = L.foldK = Math.min(1, (L.foldK || 0) + dt / 0.14);
    const c = V().lerpVectors(A, E, 0.55).addScaledVector(UPV, 0.3).addScaledVector(this.fwd, -0.25);
    for (let i = 0; i <= n; i++) {
      const t = i / (n - 1), u = 1 - t;
      const p = i === n ? T : i === n - 1 ? E : V().addScaledVector(A, u * u).addScaledVector(c, 2 * u * t).addScaledVector(E, t * t);
      if (i > 0 && i < n - 1) this.keepOut(p, A, L.r[0] + 0.03);
      if (L.init || L.initA) J[i].lerp(p, i === 0 ? 1 : k); else J[i].copy(p);
    }
    L.init = true;
  }
  // p is where a joint wants to be, from is the joint before it (inside the room): if the way from one to the other
  // meets a surface first, p comes back to just short of it
  keepOut(p, from, margin) {
    if (!this.grid) return;
    const d = V().subVectors(p, from), l = d.length(); if (l < 1e-4) return;
    d.multiplyScalar(1 / l);
    const h = this.ray(this.grid, this.fy, from.x, from.y, from.z, d.x, d.y, d.z, l + margin);
    if (h && h.t < l + margin) p.copy(from).addScaledVector(d, Math.max(0, h.t - margin));
  }
  // what a ray from a point meets: the room's walls, floor and ceiling, and the leaves of open doors (thin
  // upright boards, hinge to tip, as tall as a door) that the room's map doesn't have
  ray(grid, fy, ox, oy, oz, dx, dy, dz, maxT) {
    let h = grid.raycast(ox, oy - fy, oz, dx, dy, dz, maxT);
    for (const L of this.leaves || []) {
      // the leaf's line on the floor: a + s * (b - a), s in 0..1; the ray's: o + t * d
      const ex = L[2] - L[0], ez = L[3] - L[1], den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-6) continue;
      const qx = L[0] - ox, qz = L[1] - oz, t = (qx * ez - qz * ex) / den, sl = (qx * dz - qz * dx) / den;
      if (t <= 0 || t >= (h ? h.t : maxT) || sl < 0 || sl > 1) continue;
      const y = oy + dy * t - L[4];
      if (y < 0 || y > 2.1) continue;
      const nl = Math.hypot(ez, ex) || 1, nx = ez / nl, nz = -ex / nl, sg = nx * dx + nz * dz > 0 ? -1 : 1;
      h = { t, nx: nx * sg, ny: 0, nz: nz * sg };
    }
    return h;
  }
  // is there a wall between where a limb is attached and its hold?
  cutOff(A, p) {
    const d = V().subVectors(p, A), l = d.length(); if (l < 0.05) return false;
    d.multiplyScalar(1 / l);
    const h = this.ray(this.grid, this.fy, A.x, A.y, A.z, d.x, d.y, d.z, l);
    return !!(h && h.t < l - 0.1);
  }
  // the last point on the way from A to p that isn't through anything
  inside(A, p) {
    const d = V().subVectors(p, A), l = d.length(); if (l < 0.05) return V().copy(p);
    d.multiplyScalar(1 / l);
    const h = this.ray(this.grid, this.fy, A.x, A.y, A.z, d.x, d.y, d.z, l);
    return h ? V().copy(A).addScaledVector(d, Math.max(0, h.t - 0.05)) : V().copy(p);
  }
  // for the test: how many short pieces of its limbs are inside something
  // (a limb that bends round a door frame is fine: each bone is checked from the joint before it, and the
  // shoulder or hip from the middle of the body)
  clipCount(why = null) {
    let n = 0; const B = this.bodyPoints(), c = B.mid;
    const hit = (a, q) => { const d = V().subVectors(q, a), l = d.length(); if (l < 1e-3) return false; d.multiplyScalar(1 / l); const h = this.ray(this.grid, this.fy, a.x, a.y, a.z, d.x, d.y, d.z, l); return !!(h && h.t < l - 0.02); };
    for (const L of this.limbs) {
      if (hit(c, L.J[0])) { n++; if (why) why.push(L.name + ' root'); }
      for (let i = 0; i < L.len.length; i++) for (let k = 1; k <= 4; k++) if (hit(L.J[i], V().lerpVectors(L.J[i], L.J[i + 1], k / 5))) { n++; if (why && k === 4) why.push(`${L.name} ${i}${L.step ? ' step' : ''}${L.tuck ? ' tuck' : ''}${this.cutOff(L.J[0], L.J[L.len.length]) ? ' cut' : ''}`); }
    }
    return n;
  }
  // hand or foot: digits spread over the surface, pointing on from the wrist, the last bone bending into it
  pose(L, grip) {
    const J = L.J, n = L.len.length, wrist = J[n], fore = V().subVectors(J[n], J[n - 1]).normalize();
    const N = L.plant && !L.step ? L.plant.n : V().copy(fore).multiplyScalar(-1);
    let along = V().copy(fore).addScaledVector(N, -fore.dot(N)); if (along.lengthSq() < 1e-4) along = V().crossVectors(N, this.frame().r); along.normalize();
    const side = V().crossVectors(N, along).normalize();
    const nd = L.digits.length, hand = L.end === 'hand';
    const lens = hand ? [0.13, 0.11, 0.09] : [0.1, 0.09, 0.07];
    L.digits.forEach((bones, i) => {
      const a = (i - (nd - 1) / 2) * (hand ? 0.32 : 0.36) + (hand && i === 0 ? -0.35 : 0);
      const dir = V().copy(along).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
      let p = V().copy(wrist).addScaledVector(N, 0.015);
      for (let k = 0; k < 3; k++) {
        // flat on the surface when gripping, curled in toward the palm when the limb is in the air
        const curl = grip ? [0.15, -0.1, -0.5][k] : [0.6, 1.0, 1.2][k];
        const d = V().copy(dir).multiplyScalar(Math.cos(curl)).addScaledVector(N, Math.sin(curl) * (grip ? 1 : -1)).normalize();
        const q = V().copy(p).addScaledVector(d, lens[k]);
        this.bone(bones[k], p, q, bones[k].userData.r, bones[k].userData.r * 0.6);
        p = q; dir.copy(d);
      }
    });
  }
  // place it: head at pos, heading fwd. With fresh=true every limb finds a new hold
  set(pos, fwd, grid, fy, fresh = false) {
    this.pos.copy(pos); this.fwd.copy(fwd).setY(0).normalize();
    this.grid = grid; this.fy = fy;
    if (fresh) { this.lagP = null; for (const L of this.limbs) { L.tip = L.tuck = L.way = null; } }
    const B = this.bodyPoints();
    for (const L of this.limbs) {
      const A = B[L.at];
      if (fresh) { L.plant = (this.wild < 0.5 && this.findFloor(L, A, 0)) || this.findHold(L, A, grid, fy, 0) || L.plant; L.step = null; L.init = false; }
      // (let go of everything a moment ago: the hand goes from where it is to the new hold)
      else if (!L.plant && !L.step) { const to = (this.wild < 0.5 && this.findFloor(L, A, 0.2)) || this.findHold(L, A, grid, fy, 0); if (to) { if (L.tip) L.step = { from: { p: V().copy(L.tip), n: to.n }, to, t: 0, dur: 0.3 }; L.plant = to; } }
    }
    this.grid = grid; this.fy = fy;
  }
  // a pose given as holds, one per limb, in world space: { overhead: [p, n], ... }
  setHolds(holds) { for (const L of this.limbs) if (holds[L.name]) { const [p, n, via] = holds[L.name]; L.plant = { p: V().copy(p), n: V().copy(n) }; L.via = via ? V().copy(via) : null; L.step = null; L.init = false; L.initA = false; L.initB = false; } }
  // move: the body goes where it's told; limbs left behind step ahead, never more than two at once
  update(dt, camPos) {
    // it throws a shadow like anything else; not while it has hold of you, when its own arms are up against your light
    const cast = !(G.monster && G.monster.state === 'kill');
    if (cast !== this.casting) { this.casting = cast; this.root.traverse((o) => { if (o.isMesh && (o.material === BLACK || o.material === BLACK_HEAD)) o.castShadow = cast; }); }
    this.t += dt;
    // never thinner on screen than about a pixel and a half: a far limb stays one dark line, not dashes
    this.minR = camPos && this.pxK ? camPos.distanceTo(this.pos) * this.pxK * 0.8 : 0;
    // the hips hang back on a spring
    if (!this.lagP) { this.lagP = V().copy(this.pos); this.lag = V(); }
    this.lagP.lerp(this.pos, 1 - Math.exp(-4.5 * dt));
    this.lag.subVectors(this.lagP, this.pos).setY(this.lag.y * 0.5).clampLength(0, 0.4);
    const B = this.bodyPoints();
    // fast, it takes quicker, longer strides, more limbs moving at once, each hold further ahead
    const sp = this.speed || 0, fast = sp > 2.5, walk = (this.wild ?? 1) < 0.5, maxStep = walk ? (sp > 0.8 ? 2 : 1) : fast ? 3 : 2;
    // the weight of it: each time a hand or a foot comes down, the rest of it sinks a little on to it
    this.dip = (this.dip || 0) * Math.exp(-5 * dt);
    // walking: a few long strides. How far ahead a foot goes, and how far behind it's left, by how fast it's going
    const stride = walk ? Math.min(1.9, 0.85 + sp * 0.28) : 0, stepT = Math.max(0.23, 0.66 - sp * 0.13), late = [];
    if (walk) for (const L of this.limbs) if (L.plant && !L.step && !L.held) { const w = WALK[L.name], A = B[L.at], { f } = this.frame(), d = this.goDir || f, bk = -((L.plant.p.x - A.x - f.x * w.at) * d.x + (L.plant.p.z - A.z - f.z * w.at) * d.z), off = Math.hypot(L.plant.p.x - A.x - f.x * w.at, L.plant.p.z - A.z - f.z * w.at), up = L.plant.p.y - this.fy > 0.1; L.behind = sp > 0.15 ? bk : off * 0.6; if (L.behind > (sp > 0.15 ? stride * 0.45 : 0.75) || up || A.distanceTo(L.plant.p) > this.far(L)) late.push(L); }
    late.sort((a, b) => b.behind - a.behind);
    let stepping = this.limbs.filter((L) => L.step).length;
    for (const L of this.limbs) {
      const A = B[L.at];
      if (L.step) {
        L.via = null;
        L.step.t += dt / L.step.dur;
        if (L.step.t >= 1) { L.plant = L.step.to; L.step = null; if (walk) this.dip = Math.min(0.09, (this.dip || 0) + 0.035 + Math.min(0.03, sp * 0.008)); if (this.onPlant) this.onPlant(L, L.plant); }
      } else if (this.grid && L.plant && !L.held && this.cutOff(A, L.plant.p)) {
        // a hold it can no longer reach without going through a wall (it has gone through a doorway, round a
        // corner): it lets go at once and takes a new one on this side, or hangs in close till it finds one
        const to = (walk && this.findFloor(L, A, stride * 0.4)) || this.findHold(L, A, this.grid, this.fy, 0.5);
        // (the hand comes after it the way the rest of it went: back to the corner, round it, and on. It's never just there)
        L.tuck = L.saw ? V().copy(this.turn(L, A, L.plant.p)) : null;
        if (to) { L.step = { from: L.plant, to, t: 0, dur: 0.3 }; stepping++; } else L.plant = null;
      } else if (walk && this.grid && L.plant && !L.held) {
        // (at a walk one hand and one foot, never both hands or both feet; at a run it bounds)
        if (late.includes(L) && (stepping < maxStep && L === late[0] && (sp > 2.4 || !this.limbs.some((q) => q !== L && q.end === L.end && q.step)) || A.distanceTo(L.plant.p) > this.far(L) * 1.03)) {
          const to = this.findFloor(L, A, sp > 0.15 ? stride * 0.55 : 0, sp * stepT); late.splice(late.indexOf(L), 1);
          if (to && to.p.distanceTo(L.plant.p) > 0.2) { L.step = { from: L.plant, to, t: 0, dur: stepT, high: Math.min(0.42, 0.14 + sp * 0.07) }; stepping++; }
        }
      } else if (this.grid && L.plant && (stepping < maxStep || A.distanceTo(L.plant.p) > L.reach * 0.99)) {
        // (a hold left out of reach is let go of at once, however many others are moving: no foot hangs in the air)
        const d = A.distanceTo(L.plant.p), behind = V().subVectors(L.plant.p, A).dot(this.fwd);
        if (d > L.reach * (fast ? 0.86 : 0.96) || behind < -L.reach * (fast ? 0.22 : 0.45)) {
          const to = this.findHold(L, A, this.grid, this.fy, fast ? 1.5 : 0.9);
          const dur = Math.max(0.16, 0.48 - sp * 0.06) + Math.random() * 0.1;
          if (to) { L.step = { from: L.plant, to, t: 0, dur }; stepping++; }
          else if (d > L.reach * 0.99) {
            // nothing to take ahead: anything in reach at all, or it lets go and draws the limb in
            const nearer = this.findHold(L, A, this.grid, this.fy, 0);
            if (nearer) { L.step = { from: L.plant, to: nearer, t: 0, dur }; stepping++; } else L.plant = null;
          }
        }
      }
      let T;
      if (L.step) {
        // (walking: lifted slowly, carried over, and put down with its weight on it)
        const s = L.step.t, e = L.step.high ? Math.pow(s, 1.6) * (2.6 - 1.6 * s) : s * s * (3 - 2 * s);
        T = V().lerpVectors(L.step.from.p, L.step.to.p, e).addScaledVector(V().subVectors(A, T || A).normalize(), 0);
        // lifted off the surface and drawn in toward the body on the way
        const lift = Math.sin(Math.PI * s);
        if (L.step.high) T.y += Math.sin(Math.PI * Math.pow(s, 0.8)) * L.step.high; else T.lerp(A, lift * 0.28);
      } else T = L.plant ? V().copy(L.plant.p).addScaledVector(L.plant.n, L.r[L.r.length - 1] * 0.85) : walk ? V(A.x, Math.max(this.fy + 0.05, A.y - L.reach * 0.7), A.z).addScaledVector(this.fwd, 0.3) : V().copy(A).addScaledVector(this.toWorld(L.pref).normalize(), L.reach * 0.7);
      // a planted hand or foot sits on its hold, touching it: its last joint is let come right up to the surface
      // (every other joint is still kept off it)
      L.tipM = L.plant && !L.step ? L.r[L.r.length - 1] * 0.5 : null;
      // Wherever it's meant to be, a hand or a foot only ever gets there by going there: no faster than a quick snatch, and
      // round the corner the body went round, not through to the other side of it
      L.lim = (13 + sp) * Math.min(Math.max(dt, 0.004), 0.05);
      if (L.held || !L.tip || !(dt > 0)) { if (L.held) L.tuck = null; } else {
        let goal = T, left = Math.max(13, sp * 1.3 + 3) * (L.tuck ? 1.35 : 1) * Math.min(dt, 0.05);
        const P = V().copy(L.tip);
        if (!L.tuck && this.grid && this.cutOff(P, T)) L.tuck = V().copy(this.turn(L, A, P)); // (something between its hand and where that's going: by way of the turn)
        if (L.tuck) { const d = P.distanceTo(L.tuck); if (d <= left || !this.cutOff(P, T)) { if (d <= left) { P.copy(L.tuck); left -= d; } L.tuck = null; } else goal = L.tuck; }
        const d = P.distanceTo(goal); T = d > left ? P.lerp(goal, left / d) : V().copy(goal);
      }
      const pole0 = this.poleOf(L);
      if (this.grid && !L.held && !L.elbow && L.saw && this.cutOff(A, T)) this.trail(L, A, this.turn(L, A, T), T);
      else if (L.elbow) this.fold(L, A, T, dt); else if (walk) { L.foldK = 0; this.stride(L, A, T, dt); } else { L.foldK = L.mix = 0; this.solve(L, A, T); }
      // (and if the way it's bent has put the end of it somewhere else at a stroke all the same, it's laid out again to where it can be by now)
      if (L.tip && !L.held && dt > 0) {
        const n = L.len.length, lim = (Math.max(13, sp * 1.3 + 3) + sp) * Math.min(dt, 0.05) * 1.15, d = L.tip.distanceTo(L.J[n]);
        if (d > lim) { const t = V().lerpVectors(L.tip, L.J[n], lim / d); this.trail(L, A, this.grid && L.saw && this.cutOff(A, t) ? this.turn(L, A, t) : V().lerpVectors(A, t, 0.5).addScaledVector(pole0, 0.1), t); }
      }
      L.tip = (L.tip || V()).copy(L.J[L.len.length]);
      if (!this.grid || !this.cutOff(A, L.tip)) L.saw = (L.saw || V()).copy(A);
      { const W = L.way || (L.way = []); if (!W.length || W[W.length - 1].distanceTo(A) > 0.18) { W.push(V().copy(A)); if (W.length > 26) W.shift(); } }
      if (L.tipM !== null) { const n = L.len.length, d = L.J[n].distanceTo(T); if (d > 1e-3 && d < 0.06) L.J[n].copy(T); }
      // each bone a little bowed (two pieces, the middle pushed out the way the limb bends), thinner toward its end
      const pole = this.poleOf(L);
      L.meshes.forEach((m, i) => {
        const a = L.J[i], b = L.J[i + 1], l = a.distanceTo(b), r0 = m.seg.userData.r, r1 = (L.meshes[i + 1] || m).seg.userData.r;
        const mid = V().lerpVectors(a, b, 0.5).addScaledVector(pole, l * 0.035);
        this.bone(m.seg, a, mid, r0, (r0 + r1) / 2); this.bone(m.seg.userData.seg2, mid, b, (r0 + r1) / 2, r1);
        m.kn.position.copy(b);
      });
      this.pose(L, !L.step);
    }
    // torso: shoulder to pelvis through a bend
    const TJ = [B.shoulder, B.mid, B.pelvis];
    this.torso.forEach((m, i) => { const mid = V().lerpVectors(TJ[i], TJ[i + 1], 0.5); this.bone(m.seg, TJ[i], mid, m.seg.userData.r * 1.05, m.seg.userData.r); this.bone(m.seg.userData.seg2, mid, TJ[i + 1], m.seg.userData.r, m.seg.userData.r * 0.95); m.kn.position.copy(TJ[i + 1]); });
    // the head and its face, turned the way its head is turned (only as far round as its neck goes: from behind
    // you see the back of its skull); updateJaw puts the skull on it
    const fd = tmp2.copy(this.faceDir || this.fwd).normalize();
    this.face.position.copy(this.pos).addScaledVector(fd, 0.06 * (this.headK || 1));
    this.face.lookAt(tmp.copy(this.face.position).add(fd));
    // while it has you, nothing of it comes between its face and your eye: any piece of a limb across that line isn't
    // drawn (the camera is inside its reach, where a limb can't help crossing the view)
    if (camPos && this.glow > 0.05) this.clearView(camPos);
    else if (this.cleared) { for (const m of this.cleared) m.visible = true; this.cleared = null; }
    // lit from within only while it has you (so its face reads whatever light is near); otherwise only by the room
    // The picture is nearly black (its skin is about a fortieth as bright as paint), so a few steps off a flashlight on it
    // showed nothing at all. The further off you are the more of the light it gives back, till it's as pale as the wall behind
    // it; close to, it's the picture as it is. And in the dark there's the least bit of it to be seen, over a few metres only
    {
      const d = camPos ? camPos.distanceTo(this.face.position) : 0, far = Math.min(1, Math.max(0, (d - 1.2) / 6)), g = this.glow || 0, pale = PALE_NEAR + (PALE_FAR - PALE_NEAR) * Math.pow(far, 0.85);
      this.face.material.color.setRGB(pale, pale * 0.96, pale * 0.9); const w = Math.min(1.7, 0.32 + far * 1.4); this.eyes[0].w.material.color.setRGB(w, w * 0.97, w * 0.92);
      const dim = Math.min(1, Math.max(0, (d - 0.8) / 2.5)) * Math.min(1, Math.max(0, (17 - d) / 6));
      this.face.material.emissiveIntensity = Math.max(g, dim * 0.3); this.eyes[0].w.material.emissiveIntensity = Math.max(g * 0.8, dim * 0.045);
    }
    this.updateEyes(dt);
    this.updateJaw(dt);
    updateJaw(this);
    // the neck: from the shoulders into the middle of the head, so the head is on the body wherever the jaw is
    {
      const h = V(0, 0.015, -0.075).multiplyScalar(this.face.scale.x).applyQuaternion(this.face.quaternion).add(this.face.position), m = V().lerpVectors(B.shoulder, h, 0.5), n = this.neck;
      this.bone(n.seg, B.shoulder, m, 0.105, 0.09); this.bone(n.seg.userData.seg2, m, h, 0.09, 0.08); n.kn.scale.setScalar(0.1); n.kn.position.copy(B.shoulder);
      const c = this.collar, cm = V().lerpVectors(B.shoulder, B.shoulderL, 0.5);
      this.bone(c.seg, B.shoulder, cm, 0.095, 0.09); this.bone(c.seg.userData.seg2, cm, B.shoulderL, 0.09, 0.085); c.kn.scale.setScalar(0.088); c.kn.position.copy(B.shoulderL);
    }
  }
  clearView(camPos) {
    if (this.cleared) for (const m of this.cleared) m.visible = true;
    this.cleared = [];
    // the lines to keep clear: to the middle of its face, and to its chin (a long way down with the jaw open)
    this.face.updateMatrixWorld(true);
    const jaw = this.face.morphTargetInfluences || [0, 0];
    for (const y of [0.02, -0.12 + 0.08 * jaw[0] - 0.09 * jaw[1]]) this.clearLine(camPos, this.face.localToWorld(V(0, y, 0)));
  }
  clearLine(camPos, f) {
    const v = V().subVectors(f, camPos), L = v.length(); if (L < 0.05) return;
    v.multiplyScalar(1 / L);
    // does the piece a-b (r thick) come across the face as you see it: anywhere nearer than the face, within its size
    const across = (a, b, r) => {
      for (let k = 0; k <= 16; k++) {
        const q = tmp2.lerpVectors(a, b, k / 16).sub(camPos), t = q.dot(v);
        if (t > L || t < -r) continue;
        if (q.addScaledVector(v, -t).length() - r < 0.17 * Math.max(0, t) / L + 0.03) return true;
      }
      return false;
    };
    for (const Lb of this.limbs) {
      Lb.meshes.forEach((m, i) => {
        const a = Lb.J[i], b = Lb.J[i + 1];
        // in front of the face (between it and you) and near enough the line to show across it
        const ta = (a.x - camPos.x) * v.x + (a.y - camPos.y) * v.y + (a.z - camPos.z) * v.z, tb = (b.x - camPos.x) * v.x + (b.y - camPos.y) * v.y + (b.z - camPos.z) * v.z;
        if (Math.min(ta, tb) > L - 0.04) return;
        if (across(a, b, m.seg.userData.r * 1.1)) { for (const o of [m.seg, m.seg.userData.seg2, m.kn]) if (o && o.visible) { o.visible = false; this.cleared.push(o); } }
      });
    }
  }
  // where the eyes look: at what it's looking at (you, a sound, a doorway), with small quick jumps of their own
  updateEyes(dt) {
    this.face.updateMatrixWorld(true);
    let ax = 0, ay = 0;
    if (this.gaze) {
      const l = this.face.worldToLocal(tmp.copy(this.gaze));
      ax = Math.atan2(l.x, Math.max(0.05, l.z)); ay = Math.atan2(l.y, Math.hypot(l.x, Math.max(0.05, l.z)));
    }
    const S = this.sac; S.t -= dt;
    if (S.t <= 0) { S.t = 0.4 + Math.random() * 1.8; S.x = (Math.random() - 0.5) * (this.gaze ? 0.15 : 0.9); S.y = (Math.random() - 0.5) * (this.gaze ? 0.1 : 0.4); }
    ax += S.x; ay += S.y;
    const cl = (v, a) => Math.max(-1, Math.min(1, v / a));
    const tx = cl(ax, 0.9), ty = cl(ay, 0.7), k = 1 - Math.exp(-22 * dt);
    // a blink now and then: quick, both together
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink += dt / 0.16; if (this.blink >= 1) { this.blink = 0; this.blinkT = 2.5 + Math.random() * 6; } }
    const bs = this.blinkT <= 0 ? Math.max(0.05, Math.abs(Math.cos(Math.PI * this.blink))) : 1;
    for (const e of this.eyes) {
      e.x += (tx - e.x) * k; e.y += (ty - e.y) * k;
      e.w.position.set(e.home.x + e.x * 0.012, e.home.y + e.y * 0.02, e.home.z);
      e.pu.position.set(e.x * 0.0055, e.y * 0.0015, 0.0008);
      e.w.scale.y = bs;
    }
  }
}
