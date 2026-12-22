// The head: the user's face design on a shallow mask (curved like the front of a skull, so light shades it and it
// has a profile from the side), with the picture's own eyes down in sunken sockets and a black skull behind. The mask
// is one continuous surface. The lower face (the bottom teeth, the lower lip, the chin) is the jaw: it moves up and
// down as one solid piece, and the skin between it and the top teeth (the open mouth and the cheeks beside it)
// stretches or shortens to follow, so nothing ever separates. At rest the picture is exactly as drawn. Shutting, the
// jaw rises until the bottom teeth meet the top ones and the face gets shorter, as a real one does; gaping, it drops
// and the mouth opens wider. sprawler.bite: 0 as drawn, 1 shut, -1 as wide as it opens; sprawler.jawDrop opens it too.
import * as THREE from 'three';

const W = 480, H = 620, FW = 0.29, FH = 0.375, PX = FW / W;
const DEPTH = 0.045;                  // how far the middle of the mask stands out from its edge
const TOP = 363;                      // the picture's row just under the top teeth: above it nothing moves
const JAW = 503;                      // the row just above the bottom teeth: from here down is the jaw, moved whole
const SHUT = (JAW - TOP) / H * FH;    // how far it rises to bring the bottom teeth up to the top ones
const GAPE = 0.04;                    // how far it drops as wide as it goes (bite -1)
const DROP = 0.05;                    // and how far the monster's own jaw-drop (staring, hunting) lets it fall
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

// the mask: a grid over the picture, with rows exactly on the edges that matter (so the teeth never bend), every
// point pushed forward by depthAt
const ROWS = (() => { const r = new Set([TOP, JAW, 350, 362, 520, 540]); for (let y = 0; y <= H; y += 8) r.add(y); r.add(H); return [...r].sort((a, b) => a - b); })();
function maskGeometry() {
  const g = new THREE.PlaneGeometry(FW, FH, 56, ROWS.length - 1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const r = ROWS[Math.floor(i / 57)], y = (0.5 - r / H) * FH;
    p.setY(i, y); uv.setY(i, 1 - r / H); p.setZ(i, depthAt(p.getX(i), y));
  }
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
export function buildJaw(S) {
  const face = S.face;
  face.geometry.dispose(); face.geometry = maskGeometry();
  // the monster's own jaw-drop used to stretch the face's lower half; it moves the jaw instead now
  S.faceY0 = Float32Array.from(face.geometry.attributes.position.array);
  S.updateJaw = function (dt) { const want = this.jawDrop || 0; this.jawNow += (want - this.jawNow) * (1 - Math.exp(-6 * dt)); };
  // the picture's own eyes, down in the sockets (they still look about on their own: sprawler.updateEyes)
  for (const e of S.eyes) { e.w.visible = true; e.home.z = depthAt(e.home.x, e.home.y) + 0.0015; e.w.position.z = e.home.z; }
  const J = { ready: true, base: S.faceY0, last: null };
  S.jawFx = J;
  if (S.skull) { S.skull.geometry.dispose(); S.skull.geometry = skullGeometry(); S.skull.scale.set(1, 1, 1); }
  else J.needSkull = true;
  return J;
}

// each frame, after the sprawler has placed the face: the skull behind it, and the jaw where it should be
const tv = new THREE.Vector3();
const yTop = (0.5 - TOP / H) * FH, yJaw = (0.5 - JAW / H) * FH;
// the cheek stretch (picture rows) and where across the face it takes over from the mouth's (picture px from the middle)
const yCheek0 = (0.5 - 300 / H) * FH, yCheek1 = (0.5 - 600 / H) * FH, xMouth = 125 * PX, xCheek = 165 * PX;
export function updateJaw(S, dt = 1 / 60) {
  const J = S.jawFx; if (!J) return;
  if (J.needSkull && S.skull) { J.needSkull = false; S.skull.geometry.dispose(); S.skull.geometry = skullGeometry(); S.skull.scale.set(1, 1, 1); }
  const face = S.face;
  // the skull: just behind the mask, turned with it, so the head is one shape
  if (S.skull) {
    face.updateMatrixWorld(true);
    S.skull.position.copy(face.position).addScaledVector(tv.set(0, 0, 1).applyQuaternion(face.quaternion), -0.078);
    S.skull.quaternion.copy(face.quaternion);
  }
  // where the jaw is: up to shut, down to gape; the monster's own jaw-drop opens it further
  const b = Math.max(-1, Math.min(1, S.bite || 0));
  const dy = (b >= 0 ? b * SHUT : b * GAPE) - (S.jawNow || 0) * DROP;
  if (J.last !== null && Math.abs(dy - J.last) < 1e-5) return;
  J.last = dy;
  // the jaw moves whole; between it and the top teeth the skin follows in proportion; above, nothing moves
  const P = face.geometry.attributes.position, a = P.array, o = J.base;
  for (let i = 0; i < P.count; i++) {
    const x = o[i * 3], y0 = o[i * 3 + 1];
    // inside the mouth's width: the top teeth stay, the jaw moves whole, the open mouth between takes it all up
    const km = y0 >= yTop ? 0 : y0 <= yJaw ? 1 : (yTop - y0) / (yTop - yJaw);
    // out at the cheeks and the face's outline: the skin shares the move over a longer stretch, so the outline
    // stays a smooth curve however far the jaw goes
    const kc = y0 >= yCheek0 ? 0 : y0 <= yCheek1 ? 1 : (yCheek0 - y0) / (yCheek0 - yCheek1);
    const ax = Math.abs(x), w = ax <= xMouth ? 0 : ax >= xCheek ? 1 : (ax - xMouth) / (xCheek - xMouth);
    const k = km + (kc - km) * w * w * (3 - 2 * w);
    const y = y0 + dy * k;
    a[i * 3 + 1] = y; a[i * 3 + 2] = k === 0 ? o[i * 3 + 2] : depthAt(x, y);
  }
  P.needsUpdate = true; face.geometry.computeVertexNormals();
}
