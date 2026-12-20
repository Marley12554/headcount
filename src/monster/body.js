// The body: a jointed rig, too long everywhere, with the painted face on a curved plate at the front of the
// skull. Posed procedurally every frame from a handful of intentions (walk, stoop, crouch, where the head
// should be, where the hands should be, how far the jaw has dropped).
import * as THREE from 'three';
import { faceTextures, FW, FH, FACE_W, FACE_H, GAPE, EYES, plateZ, mouthRims } from './face.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cnv, fbm } from '../render/textures.js';
import { clamp, damp, lerp } from '../util.js';

// lengths (m)
export const DIM = { thigh: 0.63, shin: 0.63, ankle: 0.06, torso: 0.64, neck: 0.22, upper: 0.56, fore: 0.6, hand: 0.1, finger: [0.075, 0.058, 0.046] };
export const HIP = DIM.thigh + DIM.shin + DIM.ankle; // 1.32

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const e1 = new THREE.Euler();
// where the face centre sits relative to the head joint, in the head's own frame
export const FACE_OFF = new THREE.Vector3(0, 0.165, 0.148);
const UPV = new THREE.Vector3(0, 1, 0);
// pale, not white: about a fifth of the light that hits it comes back, so under the flashlight it's the palest
// thing in a dark room without blowing out to a white shape. The face and the head share it, so they match
const SKIN_TINT = 0x7a766c;
const JAW_REST = 0.45;

function stainTexture(base, seed) {
  const c = cnv(128, 128), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  const n = fbm(128, 128, 5, 4, seed, 0.55);
  const img = x.getImageData(0, 0, 128, 128), d = img.data;
  for (let i = 0; i < 128 * 128; i++) {
    const f = 0.82 + n[i] * 0.3, st = Math.max(0, n[i] - 0.62) * 1.6;
    d[i * 4] = d[i * 4] * f - st * 40; d[i * 4 + 1] = d[i * 4 + 1] * f - st * 50; d[i * 4 + 2] = d[i * 4 + 2] * f - st * 70;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// skin over a rib cage: horizontal curved shadows, a sternum line, blotches
function ribTexture() {
  const W = 256, H = 256, c = cnv(W, H), x = c.getContext('2d');
  x.fillStyle = '#cec7b9'; x.fillRect(0, 0, W, H);
  const n = fbm(W, H, 6, 4, 23, 0.55);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < W * H; i++) { const f = 0.86 + n[i] * 0.24, st = Math.max(0, n[i] - 0.64) * 1.4; d[i * 4] = d[i * 4] * f - st * 30; d[i * 4 + 1] = d[i * 4 + 1] * f - st * 36; d[i * 4 + 2] = d[i * 4 + 2] * f - st * 30; }
  x.putImageData(img, 0, 0);
  // ribs on the upper two thirds (v=1 is the top of the lathe profile)
  for (let k = 0; k < 8; k++) {
    const y = H * (0.16 + k * 0.064);
    for (const off of [0, W]) for (const sd of [-1, 1]) {
      // each rib runs from beside the breastbone round toward the side, dipping as it goes
      const arc = (dy) => { x.beginPath(); for (let u = 0.035; u <= 0.3; u += 0.01) { const px = off + sd * u * W, py = y + dy + u * 70 + u * u * 60; u === 0.035 ? x.moveTo(px, py) : x.lineTo(px, py); } x.stroke(); };
      x.strokeStyle = `rgba(36,28,22,${0.26 - k * 0.018})`; x.lineWidth = 4.5; arc(0);
      x.strokeStyle = 'rgba(220,212,196,.07)'; x.lineWidth = 3; arc(-5);
    }
  }
  // sternum and the hollow under the ribs
  x.fillStyle = 'rgba(40,32,26,.25)'; x.fillRect(W - 3, H * 0.08, 6, H * 0.5); x.fillRect(-3, H * 0.08, 6, H * 0.5);
  const g = x.createLinearGradient(0, H * 0.62, 0, H * 0.8); g.addColorStop(0, 'rgba(30,24,20,0)'); g.addColorStop(0.5, 'rgba(30,24,20,.35)'); g.addColorStop(1, 'rgba(30,24,20,0)');
  x.fillStyle = g; x.fillRect(0, H * 0.62, W, H * 0.18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.flipY = false;
  return t;
}
// a neck: two cords down the front, the windpipe between, folds of loose skin. tiles along its length.
function neckTexture() {
  const W = 128, H = 128, c = cnv(W, H), x = c.getContext('2d');
  x.fillStyle = '#c9c2b4'; x.fillRect(0, 0, W, H);
  const n = fbm(W, H, 5, 4, 41, 0.55);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < W * H; i++) { const f = 0.84 + n[i] * 0.28; d[i * 4] *= f; d[i * 4 + 1] *= f; d[i * 4 + 2] *= f; }
  x.putImageData(img, 0, 0);
  // u=0.25 is the front of a three.js cylinder
  for (const [u, w, a] of [[0.16, 7, 0.32], [0.34, 7, 0.32], [0.25, 4, 0.22], [0.6, 10, 0.18], [0.9, 10, 0.18]]) {
    const g = x.createLinearGradient(u * W - w, 0, u * W + w, 0);
    g.addColorStop(0, 'rgba(30,24,20,0)'); g.addColorStop(0.5, `rgba(30,24,20,${a})`); g.addColorStop(1, 'rgba(30,24,20,0)');
    x.fillStyle = g; x.fillRect(u * W - w, 0, w * 2, H);
  }
  for (let k = 0; k < 5; k++) {
    const y = (k + 0.3) * H / 5;
    x.strokeStyle = 'rgba(32,26,22,.22)'; x.lineWidth = 2;
    x.beginPath(); for (let u = 0; u <= W; u += 8) { const yy = y + Math.sin(u * 0.09 + k) * 3; u === 0 ? x.moveTo(u, yy) : x.lineTo(u, yy); } x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function badgeTexture() {
  const c = cnv(64, 96), x = c.getContext('2d');
  x.fillStyle = '#a8a397'; x.fillRect(0, 0, 64, 96);
  x.fillStyle = '#8a8a84'; x.fillRect(12, 12, 40, 44);
  x.fillStyle = '#2a2a2a'; x.font = 'bold 11px Arial'; x.textAlign = 'center'; x.fillText('00000', 32, 74);
  x.fillStyle = '#5c6d78'; x.fillRect(0, 86, 64, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a limb segment hanging from its joint (origin) down along -y
function seg(len, r0, r1, mat, seg = 10) {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1);
  g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true;
  return m;
}
function ball(r, mat, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat); m.scale.set(sx, sy, sz); m.castShadow = true;
  return m;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

export class Body {
  constructor(scene) {
    this.scene = scene;
    // pale, waxy, bloodless skin all over, no hair anywhere: it reads against the dark instead of melting into it
    const skin = this.skin = new THREE.MeshStandardMaterial({ color: SKIN_TINT, roughness: 0.48, map: stainTexture('#cbc4b5', 13) });
    const chestSkin = new THREE.MeshStandardMaterial({ color: SKIN_TINT, roughness: 0.46, map: ribTexture() });
    const shirt = skin;
    const slacks = new THREE.MeshStandardMaterial({ color: 0x2a2825, roughness: 0.95 });
    this.mats = { skin, shirt, slacks };

    const root = this.root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    // ---- hips and legs ----
    const hips = this.hips = grp(root, 0, HIP, 0);
    const pelvis = ball(0.15, slacks, 1.0, 0.6, 0.66); pelvis.position.y = 0.03; hips.add(pelvis);
    this.legs = [];
    for (const sx of [1, -1]) {
      const hj = grp(hips, sx * 0.11, 0, 0);
      hj.add(seg(DIM.thigh, 0.072, 0.05, slacks));
      const knee = grp(hj, 0, -DIM.thigh, 0);
      knee.add(ball(0.05, slacks));
      // the trousers stop halfway down the shin, torn; the rest is bone and skin
      knee.add(seg(DIM.shin * 0.45, 0.053, 0.047, slacks));
      const bare = seg(DIM.shin * 0.58, 0.034, 0.026, skin); bare.position.y = -DIM.shin * 0.42; knee.add(bare);
      const ankle = grp(knee, 0, -DIM.shin, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.27), skin); foot.position.set(0, -0.035, 0.085); foot.castShadow = true; ankle.add(foot);
      const toes = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.07), skin); toes.position.set(0, -0.045, 0.245); ankle.add(toes);
      this.legs.push({ hj, knee, ankle, sx });
    }
    // ---- spine, chest ----
    const spine = this.spine = grp(hips, 0, 0.04, 0);
    // a long, starved trunk: pinched waist, ribs, shoulders that slope away
    const prof = [[0.115, -0.02], [0.098, 0.1], [0.096, 0.2], [0.118, 0.3], [0.142, 0.4], [0.152, 0.48], [0.148, 0.53], [0.126, 0.58], [0.092, 0.625], [0.06, 0.665], [0.042, 0.7]].map(([r, y]) => new THREE.Vector2(r, y));
    const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), chestSkin); torso.scale.set(1.22, 1, 0.66); torso.castShadow = true; spine.add(torso);
    const chest = this.chest = grp(spine, 0, DIM.torso, 0);
    chest.rotation.z = 0.06; // one shoulder sits lower than the other
    for (const sx of [1, -1]) { const cl = seg(0.17, 0.017, 0.013, skin, 6); cl.position.set(sx * 0.02, -0.01, 0.055); cl.rotation.z = sx * 1.14; chest.add(cl); }
    // lanyard and badge
    const lan = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.004, 4, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x23303a, roughness: 0.8 }));
    lan.rotation.set(-0.2, 0, Math.PI); lan.position.set(0, -0.06, 0.098); lan.scale.set(0.75, 1.75, 1); chest.add(lan);
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.082), new THREE.MeshStandardMaterial({ map: badgeTexture(), roughness: 0.45 }));
    badge.position.set(0, -0.25, 0.115); badge.rotation.x = -0.18; chest.add(badge);
    // ---- neck and head ----
    const neck = this.neck = grp(chest, 0, 0.03, 0.01);
    const neckM = this.neckMat = new THREE.MeshStandardMaterial({ color: SKIN_TINT, roughness: 0.5, map: neckTexture() });
    const nm = seg(1, 0.05, 0.043, neckM, 12); nm.rotation.x = Math.PI; nm.position.y = 0; neck.add(nm);
    this.neckMesh = nm;
    const head = this.head = grp(neck, 0, DIM.neck, 0);
    head.rotation.order = 'YXZ';
    // the bare head, its front shaped to the face so the face is skin on it, not a plate in front of it
    this.buildHead(head, skin);
    // face plate
    this.buildFace(head);
    // ---- arms ----
    this.arms = [];
    for (const sx of [1, -1]) {
      const s = grp(chest, sx * 0.178, -0.1, -0.01);
      s.add(ball(0.046, skin, 1, 1.15, 1));
      s.add(seg(DIM.upper, 0.044, 0.032, skin));
      const el = grp(s, 0, -DIM.upper, 0);
      el.add(ball(0.036, skin));
      el.add(seg(DIM.fore, 0.032, 0.022, skin));
      const wr = grp(el, 0, -DIM.fore, 0);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, DIM.hand, 0.02), skin); palm.position.y = -DIM.hand / 2; palm.castShadow = true; wr.add(palm);
      const fingers = [];
      for (let f = 0; f < 4; f++) {
        const base = grp(wr, (f - 1.5) * 0.019, -DIM.hand, 0);
        const lens = DIM.finger.map((l) => l * (f === 0 || f === 3 ? 0.86 : 1) * (f === 3 ? 0.88 : 1));
        let j = base; const joints = [];
        for (let k = 0; k < 3; k++) {
          const sg = seg(lens[k], 0.0075 - k * 0.0012, 0.0065 - k * 0.0012, skin, 5); sg.castShadow = k === 0; j.add(sg);
          joints.push(j);
          if (k < 2) j = grp(j, 0, -lens[k], 0);
        }
        fingers.push(joints);
      }
      const thumb = grp(wr, sx * -0.04, -0.025, 0.012);
      thumb.add(seg(0.07, 0.009, 0.007, skin, 5));
      this.arms.push({ s, el, wr, fingers, thumb, sx, mode: 'hang', target: new THREE.Vector3(), pole: new THREE.Vector3(), grip: 0, w: 0 });
    }
    this.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    // pose state
    this.phase = 0; this.speed = 0; this.gait = 'walk';
    this.stoop = 0; this.crouch = 0;
    this.headGoal = null;          // root-local point the head should reach (peeks), or null
    this.look = new THREE.Vector3(); this.lookW = 0; this.tilt = 0;
    this.jaw = 0; this.jawShown = -1;
    this._yaw = 0; this._pitch = 0;
    this.neckLen = DIM.neck;
    this.t = 0;
  }
  // A bare skull, too long front to back. Where the face goes, its surface is drawn back to sit just behind the
  // face's own curve, so the face's edge meets the head's skin with no gap and nothing pokes through it; with
  // hollows behind the eye openings (the eyeballs sit in them) and a deep one behind the mouth.
  buildHead(head, skin) {
    const g = new THREE.SphereGeometry(1, 40, 30);
    const p = g.attributes.position, C = [0, 0.17, -0.025], R = [0.132, 0.205, 0.168];
    const FY = 0.165, FZ = 0.148, hw = FACE_W / 2, hh = FACE_H / 2;
    const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const eyes = EYES.map(([ex, ey]) => [(ex / FW - 0.5) * FACE_W, (0.5 - ey / FH) * FACE_H]);
    const mouth = [(GAPE.cx / FW - 0.5) * FACE_W, (0.5 - GAPE.cy / FH) * FACE_H];
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      let x = C[0] + nx * R[0], y = C[1] + ny * R[1], z = C[2] + nz * R[2];
      if (nz > 0) {
        const lx = x, ly = y - FY;
        const w = (1 - ss(hw - 0.035, hw - 0.004, Math.abs(lx))) * (1 - ss(hh - 0.05, hh - 0.01, Math.abs(ly))) * ss(0, 0.35, nz);
        if (w > 0) {
          let zp = FZ + plateZ(lx, ly) - 0.004;
          for (const [ex, ey] of eyes) { const d = Math.hypot(lx - ex, ly - ey); zp -= 0.016 * (1 - ss(0.012, 0.024, d)); }
          { const d = Math.hypot((lx - mouth[0]) / 0.08, (ly - mouth[1]) / 0.085); zp -= 0.04 * (1 - ss(0.75, 1.05, d)); }
          z = z + (zp - z) * w;
        }
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const m = this.skull = new THREE.Mesh(g, skin); m.castShadow = true; head.add(m);
  }
  buildFace(head) {
    const tx = faceTextures('grin');
    this.faceTex = tx;
    const mat = this.faceMat = new THREE.MeshStandardMaterial({ color: SKIN_TINT, map: tx.map, normalMap: tx.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.6, metalness: 0, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: tx.emis, emissiveIntensity: 0.8, side: THREE.FrontSide });
    const g = this.faceGeo = new THREE.PlaneGeometry(FACE_W, FACE_H, 26, 40);
    const p = g.attributes.position, uv = g.attributes.uv;
    this.faceBase = new Float32Array(p.array.length);
    for (let i = 0; i < p.count; i++) p.setZ(i, plateZ(p.getX(i), p.getY(i)));
    this.faceBase.set(p.array);
    this.faceUV = uv.array;
    const face = this.face = new THREE.Mesh(g, mat);
    face.position.set(0, 0.165, 0.148);
    face.castShadow = false;
    head.add(face);
    // the inside of the mouth: nothing. A black shape set just behind the opening.
    const gy = (0.5 - GAPE.cy / FH) * FACE_H;
    const th = this.throat = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    th.scale.set((GAPE.rx - GAPE.lx) / FW * FACE_W * 0.5, (GAPE.bottom - GAPE.top) / FH * FACE_H * 0.52, 1);
    this.throatY = gy; this.throatSY = th.scale.y;
    th.position.set(0, 0.165 + gy, 0.118);
    head.add(th);
    this.buildEyes(head);
    this.buildTeeth(head);
    this.setJaw(0);
  }
  // Real eyeballs behind the cut-out openings: small, wet, very human. Dark irises with the white showing all
  // the way round. Their whites glow very faintly, so in the dark two pale eyes are what you see first. As
  // geometry they stay sharp at any distance, where painted eyes went to mush.
  buildEyes(head) {
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
    const e = document.createElement('canvas'); e.width = W; e.height = H;
    const x = c.getContext('2d'), xe = e.getContext('2d');
    // sclera: off-white, a little yellow, veins creeping in from the back
    const sg = x.createRadialGradient(W * 0.25, H / 2, 10, W * 0.25, H / 2, W * 0.4);
    sg.addColorStop(0, '#a8a090'); sg.addColorStop(0.6, '#938a79'); sg.addColorStop(1, '#6e6457');
    x.fillStyle = sg; x.fillRect(0, 0, W, H);
    let sd = 17; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 26; k++) {
      let px = W * 0.25 + (r() < 0.5 ? -1 : 1) * W * (0.11 + r() * 0.05), py = H * (0.3 + r() * 0.4);
      x.strokeStyle = `rgba(160,50,44,${0.25 + r() * 0.3})`; x.lineWidth = 0.8 + r() * 0.8; x.beginPath(); x.moveTo(px, py);
      for (let s2 = 0; s2 < 6; s2++) { px += (px > W * 0.25 ? 1 : -1) * (4 + r() * 6); py += (r() - 0.5) * 8; x.lineTo(px, py); } x.stroke();
    }
    // iris: dark brown, fibrous, a dark ring at its edge; the pupil black. (an iris 11.5 mm across on a 25 mm eye:
    // 27 degrees of arc, so on this wrap it's 0.075 wide by 0.15 tall)
    const ix = W * 0.25, iy = H / 2, irx = W * 0.064, iry = H * 0.128;
    x.save(); x.translate(ix, iy); x.scale(irx, iry);
    const ig = x.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    ig.addColorStop(0, '#120a06'); ig.addColorStop(0.35, '#3a2416'); ig.addColorStop(0.8, '#2a190f'); ig.addColorStop(1, '#0c0705');
    x.fillStyle = ig; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill();
    for (let k = 0; k < 90; k++) { const a = r() * Math.PI * 2; x.strokeStyle = r() < 0.5 ? 'rgba(10,6,4,.5)' : 'rgba(110,74,46,.35)'; x.lineWidth = 0.02; x.beginPath(); x.moveTo(Math.cos(a) * 0.32, Math.sin(a) * 0.32); x.lineTo(Math.cos(a) * (0.7 + r() * 0.28), Math.sin(a) * (0.7 + r() * 0.28)); x.stroke(); }
    x.strokeStyle = '#070403'; x.lineWidth = 0.1; x.beginPath(); x.arc(0, 0, 0.95, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#050403'; x.beginPath(); x.arc(0, 0, 0.5, 0, Math.PI * 2); x.fill();
    x.restore();
    // the glow: the whites only, faint, so they read in pitch dark and nothing round them lights up
    xe.fillStyle = '#000'; xe.fillRect(0, 0, W, H);
    const eg = xe.createRadialGradient(W * 0.25, H / 2, 10, W * 0.25, H / 2, W * 0.22);
    eg.addColorStop(0, '#d8d4c6'); eg.addColorStop(1, '#3a3834');
    xe.fillStyle = eg; xe.fillRect(0, 0, W, H);
    xe.save(); xe.translate(ix, iy); xe.scale(irx * 1.05, iry * 1.05); xe.fillStyle = '#000'; xe.beginPath(); xe.arc(0, 0, 1, 0, Math.PI * 2); xe.fill(); xe.restore();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const emis = new THREE.CanvasTexture(e); emis.colorSpace = THREE.SRGBColorSpace;
    // wet: a clear coat over it catches the flashlight as a hard little highlight
    const mat = this.eyeMat = new THREE.MeshStandardMaterial({ map, roughness: 0.72, emissive: 0xffffff, emissiveMap: emis, emissiveIntensity: 0.14 });
    const ER = 0.0115, geo = new THREE.SphereGeometry(ER, 28, 20);
    this.eyes = [];
    for (const [ex, ey, sc] of EYES) {
      const lx = (ex / FW - 0.5) * FACE_W, ly = (0.5 - ey / FH) * FACE_H;
      const g = new THREE.Group();
      g.position.set(lx, 0.165 + ly, 0.148 + plateZ(lx, ly) - ER + 0.0022);
      const m = new THREE.Mesh(geo, mat); g.add(m);
      head.add(g);
      this.eyes.push(g);
    }
  }
  // Rows of teeth set in the gums along both rims: small, crowded, uneven, the colour of old ivory. A front row
  // and a second row just behind it, offset. The lower ones go down with the jaw.
  buildTeeth(head) {
    const { up, low } = mouthRims(12, 8);
    const mk = (pts, row, seed) => {
      let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const geos = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        if (row === 1) continue; // one row: almost human
        if (r() < 0.14) continue; // a few missing
        const k = row === 1 ? Math.min(n - 1, i + 0.5) : i;
        const a = pts[Math.floor(k)], b = pts[Math.min(n - 1, Math.ceil(k))];
        const px = (a[0] + b[0]) / 2, py = (a[1] + b[1]) / 2, ix = (a[2] + b[2]) / 2, iy = (a[3] + b[3]) / 2;
        const il = Math.hypot(ix, iy) || 1;
        // canvas px -> plate metres; the tooth starts just inside the lip and points into the mouth
        const inset = 5 + row * 7;
        const cx = px + ix / il * inset, cy = py + iy / il * inset;
        const lx = (cx / FW - 0.5) * FACE_W, ly = (0.5 - cy / FH) * FACE_H;
        const w = 0.0058 + r() * 0.0028, h = 0.0068 + r() * 0.0042;
        const tg = new THREE.CylinderGeometry(w * 0.42, w / 2, h, 6, 1);
        tg.scale(1, 1, 0.55);
        tg.translate(0, -h / 2, 0); // its root at the origin, its tip down -y
        const ang = Math.atan2(ix / il, iy / il) + (r() - 0.5) * 0.35;
        const m = new THREE.Matrix4().makeRotationZ(ang);
        m.premultiply(new THREE.Matrix4().makeRotationX((r() - 0.5) * 0.3));
        m.premultiply(new THREE.Matrix4().makeTranslation(lx, 0.165 + ly, 0.148 + plateZ(lx, ly) - 0.003 - row * 0.005));
        tg.applyMatrix4(m);
        geos.push(tg);
      }
      return mergeGeometries(geos, false);
    };
    const mat = this.toothMat = new THREE.MeshStandardMaterial({ color: 0xa89c80, roughness: 0.5, emissive: 0x1e1b14, emissiveIntensity: 0.2 });
    this.upperTeeth = new THREE.Mesh(mk(up, 0, 5), mat);
    this.lowerTeeth = new THREE.Group();
    this.lowerTeeth.add(new THREE.Mesh(mk(low, 0, 11), mat));
    head.add(this.upperTeeth); head.add(this.lowerTeeth);
  }
  // the eyes never blink and never stop looking at you
  aimEyes(dt) {
    if (!this.eyes) return;
    const tgt = v1.copy(this.look);
    for (const g of this.eyes) {
      g.parent.updateMatrixWorld(true);
      const lp = g.parent.worldToLocal(v2.copy(tgt)).sub(g.position);
      const yaw = clamp(Math.atan2(lp.x, lp.z), -0.45, 0.45), pitch = clamp(Math.atan2(-lp.y, Math.hypot(lp.x, lp.z)), -0.35, 0.35);
      g.rotation.set(pitch, yaw, 0, 'YXZ');
    }
  }
  setVariant(v) {
    const tx = faceTextures(v);
    this.faceMat.map = tx.map; this.faceMat.normalMap = tx.normal; this.faceMat.emissiveMap = tx.emis; this.faceMat.needsUpdate = true;
    this.throat.visible = v === 'grin';
    if (this.upperTeeth) { this.upperTeeth.visible = v === 'grin'; this.lowerTeeth.visible = v === 'grin'; }
    this.variant = v;
  }
  // stretch the lower face down (the jaw) and the opening wider
  setJaw(j) {
    // its resting state: the jaw already hangs further than a jaw can. Anything the encounters ask for comes on top
    j = clamp(JAW_REST + j * (1 - JAW_REST * 0.5), 0, 1.2);
    if (Math.abs(j - this.jawShown) < 0.004) return;
    this.jawShown = j;
    const p = this.faceGeo.attributes.position, b = this.faceBase, uv = this.faceUV;
    const ss = (a, bb, x) => { const t = clamp((x - a) / (bb - a), 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < p.count; i++) {
      const px = uv[i * 2] * FW, py = (1 - uv[i * 2 + 1]) * FH;
      const ramp = ss(GAPE.top + 24, GAPE.cy + 40, py);
      const env = 1 - ss(96, 214, Math.abs(px - GAPE.cx));
      const k = ramp * env;
      const side = Math.sign(px - GAPE.cx) * ss(0, 120, Math.abs(px - GAPE.cx)) * (1 - ss(GAPE.cy + 60, GAPE.bottom + 40, py)) * ramp;
      p.setXYZ(i, b[i * 3] + side * j * 0.014, b[i * 3 + 1] - k * j * 0.14, b[i * 3 + 2] + k * j * 0.02);
    }
    p.needsUpdate = true;
    this.faceGeo.computeVertexNormals();
    this.throat.scale.y = this.throatSY * (1 + j * 1.15);
    this.throat.position.y = 0.165 + this.throatY - j * 0.068;
    // the lower teeth ride down with the jaw (they sit where the stretch is full)
    if (this.lowerTeeth) { this.lowerTeeth.position.y = -j * 0.135; this.lowerTeeth.position.z = j * 0.019; }
  }
  show(on) { this.root.visible = on; }
  place(x, y, z, yaw) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; this._yawSet = true; }
  // world position of the head centre (for sight tests)
  headWorld(v = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.face.getWorldPosition(v); }
  handWorld(i, v = new THREE.Vector3()) { return this.arms[i].wr.getWorldPosition(v); }

  // ---------- per-frame pose ----------
  update(dt, still = false) {
    this.t += dt;
    const sp = this.speed;
    const run = this.gait === 'run';
    const stride = run ? 1.25 : 0.82;
    if (sp > 0.05) this.phase += (sp / stride) * Math.PI * dt;
    else this.phase = damp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 4, dt);
    const ph = this.phase;
    const mv = clamp(sp / (run ? 3.5 : 1.2), 0, 1);
    const A = (run ? 0.75 : 0.5) * mv, B = (run ? 1.5 : 1.15) * mv;
    const cr = this.crouch;
    // legs: a long, high-kneed stride; crouch folds them
    for (const L of this.legs) {
      const p = ph + (L.sx > 0 ? 0 : Math.PI);
      const swing = -Math.sin(p) * A;
      const lift = Math.max(0, Math.cos(p)) * B;
      L.hj.rotation.x = swing - cr * 1.25;
      L.hj.rotation.z = L.sx * (0.04 + cr * 0.18);
      L.knee.rotation.x = lift + 0.08 + cr * 2.1;
      L.ankle.rotation.x = -lift * 0.4 - cr * 0.85 + Math.max(0, -swing) * 0.2;
    }
    // hips: the crouch drops them; the stride bobs them
    const hipY = HIP * (1 - cr * 0.52) - Math.abs(Math.sin(ph)) * 0.035 * mv + (run ? 0 : 0.01);
    this.hips.position.y = hipY;
    this.hips.position.z = -cr * 0.12;
    this.hips.rotation.y = Math.sin(ph) * 0.08 * mv;
    this.hips.rotation.z = Math.sin(ph) * 0.03 * mv;
    // spine and neck: aim the chain at where the head wants to be
    const goal = v1;
    if (this.headGoal) goal.copy(this.headGoal);
    else {
      const st = clamp(this.stoop + 0.2 + (run ? 0.45 : 0) + cr * 0.4, 0, 1.3);
      goal.set(0, HIP + DIM.torso + 0.07 + DIM.neck - st * 0.42 - cr * HIP * 0.4, 0.06 + st * 0.5 + cr * 0.15);
    }
    this.solveSpine(goal, dt);
    // head: turn to the look target, far past where a neck should allow
    this.aimHead(dt, still);
    // arms
    for (const a of this.arms) this.poseArm(a, dt, ph, mv, run);
    this.aimEyes(dt);
    this.setJaw(this.jaw);
  }
  solveSpine(goal, dt) {
    // goal is in root space. bend the spine part of the way, then point the neck at the goal and stretch it.
    const hp = v2.set(0, this.hips.position.y + 0.04, this.hips.position.z);
    const d = v3.copy(goal).sub(hp);
    const len = d.length();
    const dir = d.normalize();
    const ang = Math.acos(clamp(dir.y, -1, 1));
    const axis = v4.crossVectors(UPV, dir);
    if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0); else axis.normalize();
    // hips may be yawed: express the spine rotation in hips space
    q1.setFromAxisAngle(axis, ang * 0.55);
    q2.copy(this.hips.quaternion).invert().multiply(q1);
    this.spine.quaternion.slerp(q2, 1 - Math.exp(-10 * dt));
    // neck: from its base (world) to the goal (world)
    this.root.updateMatrixWorld(true);
    const gw = v2.copy(goal); this.root.localToWorld(gw);
    const nb = this.neck.parent.localToWorld(v3.set(0, 0.03, 0.01));
    const nd = v4.copy(gw).sub(nb);
    const nl = clamp(nd.length(), 0.16, 0.95);
    this.neckLen = damp(this.neckLen, nl, 8, dt);
    nd.normalize();
    // into chest space
    this.neck.parent.getWorldQuaternion(q1);
    nd.applyQuaternion(q1.invert());
    q2.setFromUnitVectors(UPV, nd);
    this.neck.quaternion.slerp(q2, 1 - Math.exp(-10 * dt));
    this.neckMesh.scale.set(1, this.neckLen, 1);
    this.neckMat.map.repeat.set(1, this.neckLen / 0.2);
    this.head.position.y = this.neckLen;
  }
  aimHead(dt, still) {
    // the look is held in the body's frame, not the neck's: however the neck bends, the face stays upright
    const h = this.head;
    let yaw = 0, pitch = 0;
    this.head.updateMatrixWorld(true);
    const hp = this.head.getWorldPosition(v2);
    if (this.lookW > 0) {
      const lp = this.root.worldToLocal(v1.copy(this.look));
      const hl = this.root.worldToLocal(v3.copy(hp));
      lp.sub(hl); lp.y -= FACE_OFF.y;
      yaw = Math.atan2(lp.x, lp.z);
      pitch = Math.atan2(lp.y, Math.hypot(lp.x, lp.z));
      yaw = clamp(yaw, -2.7, 2.7) * this.lookW; pitch = clamp(pitch, -(this.pitchMax || 1.1), this.pitchMax || 1.1) * this.lookW;
    }
    // owl-like: the head snaps most of the way, then creeps the rest. when still it is perfectly still.
    const k = still ? 14 : 7;
    const dy = yaw - this._yaw;
    this._yaw += dy * (1 - Math.exp(-k * dt));
    this._pitch += (pitch - this._pitch) * (1 - Math.exp(-k * dt));
    this.headTurnRate = Math.abs(dy) * k;
    // root-space look -> neck-local rotation
    e1.set(-this._pitch, this._yaw, this.tilt, 'YXZ');
    q1.setFromEuler(e1);
    this.root.getWorldQuaternion(q2); q2.multiply(q1);
    this.neck.getWorldQuaternion(q1);
    h.quaternion.copy(q1.invert().multiply(q2));
  }
  poseArm(a, dt, ph, mv, run) {
    a.w = damp(a.w, a.mode === 'ik' ? 1 : 0, 6, dt);
    const swing = Math.sin(ph + (a.sx > 0 ? Math.PI : 0));
    // hanging: limp, slightly forward, long fingers loose
    const hx = run ? 0.75 + swing * 0.25 : -0.16 - (a.sx > 0 ? 0.06 : 0) + swing * 0.16 * mv + Math.sin(this.t * 0.4 + a.sx) * 0.012;
    const hz = a.sx * (0.1 + this.crouch * 0.25);
    a.s.rotation.set(hx - this.crouch * 0.5, a.sx * -0.15, hz);
    a.el.rotation.set(run ? -0.35 : -0.28 - this.crouch * 0.3, 0, 0);
    a.wr.rotation.set(-0.15, 0, 0);
    if (a.w > 0.01) {
      // reach for the target: two-bone solve in world space
      const S = a.s.getWorldPosition(v1);
      const T = v2.copy(a.target);
      const dv = v3.copy(T).sub(S);
      const l1 = DIM.upper, l2 = DIM.fore + DIM.hand * 0.6;
      const dist = clamp(dv.length(), 0.08, l1 + l2 - 0.002);
      const dn = dv.normalize();
      const pn = v4.copy(a.pole).sub(S); pn.addScaledVector(dn, -pn.dot(dn));
      if (pn.lengthSq() < 1e-6) pn.set(0, -1, 0); pn.normalize();
      const a1 = Math.acos(clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1));
      const up = new THREE.Vector3().copy(dn).multiplyScalar(Math.cos(a1)).addScaledVector(pn, Math.sin(a1));
      const elbow = new THREE.Vector3().copy(S).addScaledVector(up, l1);
      const tc = new THREE.Vector3().copy(S).addScaledVector(dn, dist);
      const fore = tc.sub(elbow).normalize();
      const xA = new THREE.Vector3().crossVectors(pn, dn).normalize();
      const yA = up.clone().negate(), zA = new THREE.Vector3().crossVectors(xA, yA);
      m1.makeBasis(xA, yA, zA); const qs = new THREE.Quaternion().setFromRotationMatrix(m1);
      const yB = fore.clone().negate(), zB = new THREE.Vector3().crossVectors(xA, yB);
      m1.makeBasis(xA, yB, zB); const qe = new THREE.Quaternion().setFromRotationMatrix(m1);
      a.s.parent.getWorldQuaternion(q1);
      const ls = q1.clone().invert().multiply(qs);
      const le = qs.clone().invert().multiply(qe);
      a.s.quaternion.slerp(ls, a.w);
      a.el.quaternion.slerp(le, a.w);
      a.wr.rotation.x = lerp(0.1, a.grip * 0.9, a.w);
    }
    // fingers: loose and slightly curled, or hooked round an edge
    const g = lerp(0.2 + Math.sin(this.t * 0.7 + a.sx) * 0.03, a.grip, a.w);
    for (let f = 0; f < a.fingers.length; f++) {
      const J = a.fingers[f];
      J[0].rotation.x = g * 0.9 + f * 0.03; J[1].rotation.x = g * 1.3; J[2].rotation.x = g * 1.1;
      J[0].rotation.z = (f - 1.5) * 0.06;
    }
    a.thumb.rotation.set(0.3 + g * 0.4, 0, a.sx * 0.5);
  }
}
