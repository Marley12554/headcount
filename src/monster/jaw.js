// The head: the user's face design given depth, real eyes and a jaw that bites. The picture stays exactly as it is at rest; it is laid on a shallow
// mask (curved like the front of a skull, so the flashlight shades it and it has a profile from the side), and its
// gaping mouth is cut out of the mask. Behind the hole sits the inside of the mouth: a strip holding the dark
// inside, the bottom teeth and the chin below them, which slides up to snap the bottom teeth shut against the top
// ones (a bite) and down to gape wider. sprawler.bite: 0 the picture as drawn, 1 shut, -1 as wide as it opens.
import * as THREE from 'three';

const W = 480, H = 620, FW = 0.29, FH = 0.375, PX = FW / W;
const DEPTH = 0.045;                  // how far the middle of the mask stands out from its edge
const TOP = 365, BOT = 545;           // the hole's rows in the picture: just under the top teeth to the lower lip
const MARGIN = 22;                    // strip beyond the hole each way, so nothing shows round it seen at an angle
const PAD = 70;                       // black above the strip's picture rows, for when it gapes wider
const SHUT = 140;                     // how far the strip slides to bring the bottom teeth up to the top ones
const GAPE = 55;
const JAW_Z = 0.028;                  // the inside of the mouth, this far in front of the mask's edge plane
// the picture's two big black eye holes become sockets: centre (picture px) and half-size
const SOCKETS = [[172, 206, 66, 74], [327, 206, 66, 74]];
const SOCKET_DEPTH = 0.024;
const pic = (px, py) => [(px / W - 0.5) * FW, (0.5 - py / H) * FH];
const domeAt = (x, y) => { const u = x / (FW / 2), v = y / (FH / 2); return DEPTH * Math.sqrt(Math.max(0, 1 - 0.92 * u * u - 0.72 * v * v)); };
export const depthAt = (x, y) => {
  let z = domeAt(x, y);
  for (const [px, py, rx, ry] of SOCKETS) {
    const [cx, cy] = pic(px, py), u = (x - cx) / (rx * PX), v = (y - cy) / (ry * FH / H), r2 = u * u + v * v;
    if (r2 < 1.25) z -= SOCKET_DEPTH * Math.max(0, 1 - r2 / 1.25) ** 0.8;
  }
  return z;
};

// the mask: a finely divided plane pushed forward by depthAt, so the cut-out outline stays where it was
function maskGeometry() {
  const g = new THREE.PlaneGeometry(FW, FH, 56, 72), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, depthAt(p.getX(i), p.getY(i)));
  g.computeVertexNormals();
  return g;
}
// the head behind the mask: an egg, narrower than the face's outline at the front, longer at the back (the cranium),
// never coming through the mask (its front stays behind the mask's surface everywhere)
function skullGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // wider at the top, a little narrower toward the jaw
    const w = 0.088 * (y > 0 ? 1 + y * 0.12 : 1 + y * 0.18);
    p.setXYZ(i, x * w, y * 0.158, z * (z > 0 ? 0.088 : 0.135));
  }
  g.computeVertexNormals();
  return g;
}
// an eyeball: white, a little lit, with a dark iris and pupil on its front (+z)
function eyeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#d8d4c8'; x.fillRect(0, 0, 128, 64);
  // equirectangular: the front of the sphere (+z) sits at u = 0.25 on three's sphere (x = -cos(2πu), z = sin(2πu))
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 12); g.addColorStop(0, '#000'); g.addColorStop(0.55, '#050505'); g.addColorStop(0.75, '#2a2620'); g.addColorStop(1, 'rgba(216,212,200,0)');
  x.fillStyle = g; x.beginPath(); x.ellipse(32, 32, 12, 12, 0, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildJaw(S) {
  const face = S.face;
  face.geometry.dispose(); face.geometry = maskGeometry();
  // Alpha's jaw stretch (sprawler.updateJaw) works off the face's resting vertices: give it the mask's
  S.faceY0 = Float32Array.from(face.geometry.attributes.position.array); S.jawDirty = true;
  // the flat eye cut-outs go; real eyeballs sit in the sockets and turn to what it's looking at
  const etex = eyeTexture(), J = { ready: false, bite: 0, balls: [] };
  const emat = new THREE.MeshLambertMaterial({ map: etex, color: 0xb0aca2, emissive: 0xffffff, emissiveMap: etex, emissiveIntensity: 0 });
  for (const e of S.eyes) {
    e.w.visible = false;
    const [cx, cy] = [e.home.x, e.home.y], R = 0.019;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), emat);
    ball.scale.set(1, 0.62, 0.8); // almond, like the picture's
    ball.position.set(cx, cy, depthAt(cx, cy) + R * 0.35);
    face.add(ball); J.balls.push({ ball, home: ball.position.clone(), yaw: 0, pitch: 0 });
  }
  J.emat = emat;
  S.jawFx = J;
  if (S.skull) { S.skull.geometry.dispose(); S.skull.geometry = skullGeometry(); S.skull.scale.set(1, 1, 1); }
  else J.needSkull = true;
  const src = face.material.map && face.material.map.image;
  const go = (img) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
    const id = cx.getImageData(0, 0, W, H), d = id.data;
    const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    // the inside of the mouth: everything dark joined to its middle, from under the top teeth to the lower lip
    const seen = new Uint8Array(W * H), stack = [240 + 440 * W];
    while (stack.length) {
      const q = stack.pop(); if (seen[q]) continue;
      const x = q % W, y = (q / W) | 0;
      if (y < TOP || y > BOT || x < 100 || x > 380) continue;
      const i = q * 4; if (d[i + 3] < 128 || lum(i) > 70) continue;
      seen[q] = 1; stack.push(q + 1, q - 1, q + W, q - W);
    }
    // each row of the hole runs from the leftmost to the rightmost dark point on it (the bottom teeth inside it go
    // with the hole, since the strip behind carries them)
    const alpha0 = new Uint8Array(W * H); for (let q = 0; q < W * H; q++) alpha0[q] = d[q * 4 + 3];
    const inHole = new Uint8Array(W * H);
    let x0 = W, x1 = 0;
    for (let y = TOP; y <= BOT; y++) {
      let a = -1, b = -1;
      for (let x = 100; x <= 380; x++) if (seen[x + y * W]) { if (a < 0) a = x; b = x; }
      if (a < 0) continue;
      x0 = Math.min(x0, a); x1 = Math.max(x1, b);
      for (let x = a; x <= b; x++) { d[(x + y * W) * 4 + 3] = 0; inHole[x + y * W] = 1; }
    }
    const hole = cx.createImageData(W, H); hole.data.set(d);
    // the strip: black above, the picture's own rows round the hole, then chin skin below (from the forehead)
    const sx0 = x0 - MARGIN, sx1 = x1 + MARGIN, sw = sx1 - sx0, rows = BOT - TOP + 2 * MARGIN;
    const sh = PAD + rows + SHUT + 10;
    const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
    const s2 = sc.getContext('2d');
    s2.fillStyle = '#050505'; s2.fillRect(0, 0, sw, sh);
    // skin under everything below the picture rows: the forehead's skin, tiled
    for (let y = PAD + rows - 30; y < sh; y += 50) for (let x = 0; x < sw; x += 120) s2.drawImage(img, 180, 55, 120, 50, x, y, 120, 50);
    // the picture's rows, opaque (where it's cut out round the face edge, the skin shows through)
    const pc = document.createElement('canvas'); pc.width = sw; pc.height = rows;
    pc.getContext('2d').drawImage(img, sx0, TOP - MARGIN, sw, rows, 0, 0, sw, rows);
    s2.drawImage(pc, 0, PAD);
    const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    cx.putImageData(hole, 0, 0);
    const ft = mk(cv); face.material.map = ft; face.material.emissiveMap = ft; face.material.needsUpdate = true;
    const st = mk(sc); st.repeat.set(1, rows / sh);
    // the strip is only ever seen through the hole: cut it to the hole and a little round it (for looking in at an
    // angle), never past the face's own outline, so no corner of it shows below the chin or beside the cheeks
    const ac = document.createElement('canvas'); ac.width = sw; ac.height = rows;
    const a2 = ac.getContext('2d'), ad = a2.createImageData(sw, rows), R = 9;
    for (let y = 0; y < rows; y++) for (let x = 0; x < sw; x++) {
      const px = sx0 + x, py = TOP - MARGIN + y; let on = 0;
      if (px >= 0 && px < W && py >= 0 && py < H && alpha0[px + py * W] > 128) {
        for (let dy = -R; dy <= R && !on; dy += 3) for (let dx = -R; dx <= R && !on; dx += 3) { const qx = px + dx, qy = py + dy; if (qx >= 0 && qx < W && qy >= 0 && qy < H && inHole[qx + qy * W]) on = 1; }
      }
      const o = (x + y * sw) * 4; ad.data[o] = ad.data[o + 1] = ad.data[o + 2] = on ? 255 : 0; ad.data[o + 3] = 255;
    }
    a2.putImageData(ad, 0, 0);
    const at = new THREE.CanvasTexture(ac);
    const m = face.material;
    const jm = new THREE.MeshLambertMaterial({ map: st, alphaMap: at, alphaTest: 0.5, color: m.color, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0 });
    // finely divided along its height, so it stretches with the face when Alpha's jaw drops (see updateJaw)
    const jg = new THREE.PlaneGeometry(sw * PX, rows * PX, 1, 24), jy = (0.5 - (TOP + BOT) / 2 / H) * FH;
    jg.translate(((sx0 + sx1) / 2 / W - 0.5) * FW, jy, JAW_Z);
    const jaw = new THREE.Mesh(jg, jm);
    face.add(jaw);
    Object.assign(J, { ready: true, jaw, st, sh, rows, jy0: Float32Array.from(jg.attributes.position.array) });
    setBite(J, J.bite);
  };
  if (src && src.complete && src.naturalWidth) go(src);
  else { const img = new Image(); img.onload = () => go(img); img.src = (face.material.map && face.material.map.image && face.material.map.image.src) || S.faceURL; }
  return J;
}

function setBite(J, b) {
  if (!J.ready) return;
  const s = b >= 0 ? b * SHUT : b * GAPE, top = PAD + s;
  // with the canvas flipped (three's default), v runs bottom to top
  J.st.offset.y = 1 - (top + J.rows) / J.sh;
}
// each frame, after the sprawler has placed the face: the skull behind it, the eyes, the jaw
const tv = new THREE.Vector3(), tq = new THREE.Vector3();
export function updateJaw(S, dt = 1 / 60) {
  const J = S.jawFx; if (!J) return;
  if (J.needSkull && S.skull) { J.needSkull = false; S.skull.geometry.dispose(); S.skull.geometry = skullGeometry(); S.skull.scale.set(1, 1, 1); }
  const face = S.face;
  // the skull: just behind the mask, turned with it (the same up), so the head is one shape
  if (S.skull) {
    face.updateMatrixWorld(true);
    S.skull.position.copy(face.position).addScaledVector(tv.set(0, 0, 1).applyQuaternion(face.quaternion), -0.078);
    S.skull.quaternion.copy(face.quaternion);
  }
  // the eyes: each turned in its socket toward what it looks at (S.gaze), with small quick jumps of its own (the
  // sprawler's saccades), only so far round; a blink squeezes them shut
  const gz = S.gaze, sac = S.sac || { x: 0, y: 0 }, k = 1 - Math.exp(-20 * dt);
  const blink = S.blinkT <= 0 ? Math.max(0.08, Math.abs(Math.cos(Math.PI * (S.blink || 0)))) : 1;
  for (const e of J.balls) {
    let yaw = sac.x * 0.6, pitch = sac.y * 0.6;
    if (gz) {
      const l = face.worldToLocal(tq.copy(gz)).sub(e.home);
      yaw += Math.atan2(l.x, Math.max(0.05, l.z)); pitch += Math.atan2(l.y, Math.hypot(l.x, Math.max(0.05, l.z)));
    }
    yaw = Math.max(-0.65, Math.min(0.65, yaw)); pitch = Math.max(-0.45, Math.min(0.45, pitch));
    e.yaw += (yaw - e.yaw) * k; e.pitch += (pitch - e.pitch) * k;
    e.ball.rotation.set(-e.pitch, e.yaw, 0, 'YXZ');
    e.ball.scale.y = 0.62 * blink;
  }
  J.emat.emissiveIntensity = (face.material.emissiveIntensity || 0) * 0.8;
  if (!J.ready) return;
  const b = Math.max(-1, Math.min(1, S.bite || 0));
  if (b !== J.last) { setBite(J, b); J.last = b; }
  J.jaw.material.emissiveIntensity = face.material.emissiveIntensity;
  // the inside of the mouth stretches with the face as the jaw drops (the same pull as sprawler.updateJaw: everything
  // below the upper lip pulled down, more the lower it is)
  const jn = S.jawNow || 0;
  if (Math.abs(jn - (J.jn || 0)) > 0.0005) {
    J.jn = jn;
    const P = J.jaw.geometry.attributes.position, a = P.array, o = J.jy0, top = -0.0125, bot = -0.1875, drop = jn * 0.21;
    for (let i = 0; i < P.count; i++) { const y = o[i * 3 + 1]; a[i * 3 + 1] = y < top ? y - drop * Math.min(1, (top - y) / (top - bot)) : y; }
    P.needsUpdate = true;
  }
}
