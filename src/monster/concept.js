// CONCEPT ONLY (branch concept/monster-look): a look test for the monster, not wired into the game.
// Flat self-lit (MeshBasicMaterial), no shadows, perfectly still. Ring eyes slide inside dark sockets to track.
import * as THREE from 'three';

const HS = new THREE.Vector3(0.112, 0.155, 0.125); // head radii: a long skull, the face low and small on it
const PHI0 = Math.PI / 2 - 0.8, PHIL = 1.6, TH0 = 0.9, THL = 1.6; // face plate segment

function noise(n, seed) { let s = seed; const a = new Float32Array(n); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return a; }
const L = new THREE.Vector3(0.2, 0.6, 0.78).normalize();
function shade(phi, th) {
  const n = new THREE.Vector3(-Math.cos(phi) * Math.sin(th) / HS.x, Math.cos(th) / HS.y, Math.sin(phi) * Math.sin(th) / HS.z).normalize();
  return 0.32 + 0.68 * Math.max(0, n.dot(L)) ** 1.1;
}
function skinPixel(d, i, s, r) { const f = s * (0.93 + r * 0.09) * 0.6; d[i] = 196 * f; d[i + 1] = 192 * f; d[i + 2] = 178 * f; d[i + 3] = 255; }

function headTexture() {
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), d = img.data, r = noise(W * H, 7);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) skinPixel(d, (py * W + px) * 4, shade(px / W * Math.PI * 2, py / H * Math.PI), r[py * W + px]);
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// face-local metres (x right as you look at it, y up from the head's middle) to plate pixels and to angles
const ang = (xm, ym) => { const th = Math.acos(Math.max(-1, Math.min(1, ym / HS.y))); return [Math.PI / 2 - xm / (HS.x * Math.sin(th)), th]; };
const P = (xm, ym) => { const [phi, th] = ang(xm, ym); return [(phi - PHI0) / PHIL * 512, (th - TH0) / THL * 512]; };
const PXM = 512 / (PHIL * HS.x), PYM = 512 / (THL * HS.y); // pixels per metre across and down, at the front
// eyes: viewer's left one higher and smaller
export const EYE = [{ xm: -0.031, ym: 0.016, R: 0.0108 }, { xm: 0.033, ym: 0.009, R: 0.0128 }];
for (const e of EYE) [e.phi, e.th] = ang(e.xm, e.ym);
function faceTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data, r = noise(S * S, 9);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) skinPixel(d, (py * S + px) * 4, shade(PHI0 + px / S * PHIL, TH0 + py / S * THL), r[py * S + px]);
  x.putImageData(img, 0, 0);
  const soft = (xm, ym, rxm, rym, a, col = '14,11,10') => {
    const [u, v] = P(xm, ym), g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    x.save(); x.translate(u, v); x.scale(rxm * PXM, rym * PYM); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
  };
  // structure: a heavy brow shadow, hollow cheeks, a dent under the lower lip
  soft(0, 0.03, 0.075, 0.018, 0.35); soft(-0.045, -0.035, 0.025, 0.035, 0.3); soft(0.047, -0.04, 0.025, 0.035, 0.3);
  soft(0.004, -0.088, 0.03, 0.01, 0.35);
  // sockets: tight, deep, the edge only slightly soft
  for (const e of EYE) {
    const [u, v] = P(e.xm, e.ym), rx = e.R * 1.75 * PXM, ry = e.R * 1.6 * PYM;
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(3,2,2,1)'); g.addColorStop(0.72, 'rgba(4,3,3,1)'); g.addColorStop(1, 'rgba(20,16,14,0)');
    x.save(); x.translate(u, v); x.scale(rx, ry); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
  }
  // nostrils: two slits, no nose
  for (const sx of [-1, 1]) soft(0.003 + sx * 0.007, -0.028, 0.0028, 0.005, 0.95, '10,8,7');
  // the grin: clenched teeth, lips pulled back too far, off centre, one corner higher
  const N = 48, cx0 = 0.007, half = 0.058, yMid = -0.066;
  const yc = (t) => yMid + 0.024 * Math.abs(2 * t - 1) ** 1.7 + (t > 0.5 ? 0.008 * (2 * t - 1) : 0);
  const gap = (t) => 0.0068 * Math.sin(Math.PI * t) ** 0.7;
  const xa = (t) => cx0 - half + 2 * half * t;
  const mouth = () => { x.beginPath(); for (let i = 0; i <= N; i++) { const t = i / N; const [u, v] = P(xa(t), yc(t) + gap(t)); i ? x.lineTo(u, v) : x.moveTo(u, v); }
    for (let i = N; i >= 0; i--) { const t = i / N; const [u, v] = P(xa(t), yc(t) - gap(t)); x.lineTo(u, v); } x.closePath(); };
  // creases from the nose down to each corner
  x.strokeStyle = 'rgba(25,19,17,.45)'; x.lineWidth = 3;
  for (const t of [0, 1]) { const [u0, v0] = P(cx0 + (t ? 0.016 : -0.016), -0.03), [u1, v1] = P(xa(t) + (t ? 0.004 : -0.004), yc(t) + 0.003), [uc, vc] = P(xa(t) * 0.7, -0.045); x.beginPath(); x.moveTo(u0, v0); x.quadraticCurveTo(uc, vc, u1, v1); x.stroke(); }
  x.save(); mouth(); x.fillStyle = '#050404'; x.fill(); x.clip();
  const TW = 0.0046;
  for (let k = 0; k * TW < 2 * half; k++) {
    const t0 = (k * TW) / (2 * half), t1 = Math.min(1, ((k + 1) * TW) / (2 * half)), tm = (t0 + t1) / 2;
    const dim = Math.min(1, Math.sin(Math.PI * tm) * 1.7);
    for (const row of [1, -1]) {
      x.beginPath();
      const pts = [[xa(t0) + 0.0004, yc(t0) + row * 0.0004], [xa(t1) - 0.0004, yc(t1) + row * 0.0004], [xa(t1) - 0.0005, yc(t1) + row * gap(t1) * 1.05], [xa(t0) + 0.0005, yc(t0) + row * gap(t0) * 1.05]];
      pts.forEach(([a, b], i) => { const [u, v] = P(a, b); i ? x.lineTo(u, v) : x.moveTo(u, v); });
      x.closePath(); x.fillStyle = `rgba(${Math.round(168 * dim)},${Math.round(158 * dim)},${Math.round(128 * dim)},1)`; x.fill(); x.strokeStyle = 'rgba(8,6,5,.9)'; x.lineWidth = 1.6; x.stroke();
    }
  }
  x.restore();
  x.save(); mouth(); x.strokeStyle = 'rgba(70,52,48,.85)'; x.lineWidth = 2.2; x.stroke(); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// the skull is not an egg: the jaw narrows to a small chin, the temples pinch in, the crown is a little flat
function sculpt(geo, sc) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const yn = p.getY(i), down = Math.max(0, -yn), up = Math.max(0, yn);
    const k = 1 - 0.5 * down ** 1.3 - 0.1 * Math.max(0, 0.6 - Math.abs(yn - 0.25)) * up;
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 - 0.12 * down ** 2)); p.setY(i, yn > 0.7 ? 0.7 + (yn - 0.7) * 0.75 : yn);
  }
  p.needsUpdate = true; geo.computeVertexNormals(); return geo;
}
const onHead = (phi, th, k = 1) => new THREE.Vector3(-Math.cos(phi) * Math.sin(th) * HS.x * k, Math.cos(th) * HS.y * k, Math.sin(phi) * Math.sin(th) * HS.z * k);

export class Concept {
  constructor() {
    const dark = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }); this.bodyTint = [0.011, 0.01, 0.009];
    const skin = new THREE.MeshBasicMaterial({ map: headTexture() });
    const hand = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }); this.handTint = [0.2, 0.19, 0.165];
    const ring = new THREE.MeshBasicMaterial({ color: 0xf4f1e8, toneMapped: false, side: THREE.DoubleSide });
    this.group = new THREE.Group(); this.group.name = 'concept';
    const g = this.group, J = (x, y, z) => new THREE.Vector3(x, y, z);
    const seg = (a, b, r, m = dark, parent = g, r2 = r) => {
      const len = a.distanceTo(b), geo = r2 === r ? new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10) : new THREE.CylinderGeometry(r2, r, len, 12, 1);
      if (r2 !== r) { const j = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m); j.position.copy(a); parent.add(j); }
      const me = new THREE.Mesh(geo, m);
      me.position.copy(a).add(b).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); parent.add(me); return me;
    };
    const blob = (p, s, m = dark) => { const me = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m); me.position.copy(p); me.scale.copy(s); g.add(me); return me; };
    // legs: knees bent a few degrees backward, one more than the other
    for (const [sx, kz] of [[1, -0.05], [-1, -0.025]]) {
      const hip = J(0.085 * sx, 1.24, 0), knee = J(0.1 * sx, 0.66, kz), ankle = J(0.095 * sx, 0.06, 0.01);
      seg(hip, knee, 0.058, dark, g, 0.036); seg(knee, ankle, 0.038, dark, g, 0.026); seg(ankle, J(0.1 * sx, 0.03, 0.2), 0.03);
    }
    blob(J(0, 1.23, 0), J(0.15, 0.09, 0.09));
    blob(J(0, 1.47, 0), J(0.13, 0.25, 0.075)); // narrow, too long trunk
    const shL = J(0.19, 1.71, 0), shR = J(-0.18, 1.635, 0.015); // one shoulder lower
    blob(J(0.01, 1.68, 0), J(0.19, 0.06, 0.075));
    // arms: too long, elbows turned the wrong way
    const arms = [[shL, J(0.29, 1.2, -0.07), J(0.27, 0.66, 0.05)], [shR, J(-0.27, 1.13, 0.05), J(-0.29, 0.6, -0.03)]];
    this.wrists = [];
    for (const [s, e, w] of arms) {
      seg(s, e, 0.042, dark, g, 0.028); seg(e, w, 0.03, dark, g, 0.021);
      // long pale hand, fingers hanging
      const palmEnd = w.clone().add(J(0, -0.09, 0.005)); seg(w, palmEnd, 0.024, hand);
      for (let f = 0; f < 4; f++) { const off = (f - 1.5) * 0.013; seg(palmEnd.clone().add(J(off, 0, 0)), palmEnd.clone().add(J(off * 1.4, -0.16 - (f === 1 || f === 2 ? 0.03 : 0), 0.012 * f)), 0.0065, hand); }
      this.wrists.push(w);
    }
    // neck: too long, leaning
    this.head = new THREE.Group();
    const neckBase = J(0.0, 1.71, 0), neckTop = J(0.035, 2.0, 0.035);
    seg(neckBase, neckTop, 0.045, dark, g, 0.03);
    this.head.position.set(0.05, 2.13, 0.045);
    this.head.rotation.set(0.04, 0, -0.26); // held at an angle, not moving
    g.add(this.head);
    const skull = new THREE.Mesh(sculpt(new THREE.SphereGeometry(1, 40, 28)), skin); skull.scale.copy(HS); this.head.add(skull);
    const plate = new THREE.Mesh(sculpt(new THREE.SphereGeometry(1, 64, 56, PHI0, PHIL, TH0, THL)), new THREE.MeshBasicMaterial({ map: faceTexture() }));
    plate.scale.copy(HS).multiplyScalar(1.004); this.head.add(plate);
    // ring eyes: each a thin bright ring with a dark centre, sliding inside its socket
    this.eyes = [];
    for (const e of EYE) {
      const base = onHead(e.phi, e.th, 1.012); { const yn = base.y / HS.y / 1.012, dn = Math.max(0, -yn); base.x *= 1 - 0.5 * dn ** 1.3; }
      const nrm = new THREE.Vector3(base.x / HS.x ** 2, base.y / HS.y ** 2, base.z / HS.z ** 2).normalize();
      const pivot = new THREE.Group(); pivot.position.copy(base); pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm); this.head.add(pivot);
      const m = new THREE.Mesh(new THREE.RingGeometry(e.R * 0.6, e.R, 40), ring); pivot.add(m);
      this.eyes.push({ pivot, m, R: e.R, range: e.R * 0.55 });
    }
    // its own light, baked once: form without the scene touching it
    g.updateMatrixWorld(true);
    const n = new THREE.Vector3(), nm = new THREE.Matrix3();
    g.traverse((o) => {
      o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
      if (!o.isMesh || (o.material !== dark && o.material !== hand)) return;
      const tint = o.material === dark ? this.bodyTint : this.handTint;
      o.geometry = o.geometry.clone(); const N = o.geometry.attributes.normal, col = new Float32Array(N.count * 3);
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < N.count; i++) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const k = 0.18 + 0.82 * Math.max(0, n.dot(L)) ** 1.2; col[i * 3] = tint[0] * k; col[i * 3 + 1] = tint[1] * k; col[i * 3 + 2] = tint[2] * k; }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    });
  }
  // pale fingers hooked round an edge (world space), for the corner peek
  grip(scene, p, dirX) {
    const m = new THREE.MeshBasicMaterial({ color: 0x847f74 }), grp = new THREE.Group();
    for (let f = 0; f < 4; f++) {
      const y = p.y - f * 0.028, len = 0.09 + (f === 1 || f === 2 ? 0.02 : 0);
      const a = new THREE.Vector3(p.x - dirX * 0.02, y, p.z + 0.02), b = new THREE.Vector3(p.x + dirX * len, y - 0.01, p.z - 0.005);
      const me = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, a.distanceTo(b), 4, 8), m);
      me.position.copy(a).add(b).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); grp.add(me);
    }
    scene.add(grp); return grp;
  }
  // a sideways peek: lean the whole figure and roll the head flat, like looking round a corner
  pose({ lean = 0, roll = -0.26, yaw = 0, pitch = 0.04 } = {}) {
    this.group.rotation.z = lean; this.head.rotation.set(pitch, yaw, roll);
  }
  // rings slide toward a world point (the camera)
  track(world) {
    this.group.updateMatrixWorld(true);
    for (const e of this.eyes) {
      const local = e.pivot.worldToLocal(world.clone()).normalize();
      e.m.position.set(local.x * e.range * 1.6, local.y * e.range * 1.6, 0.0005).clampLength(0, e.range);
      e.m.position.z = 0.0005;
    }
  }
}
