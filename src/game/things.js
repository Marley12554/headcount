// Small reusable interactive things: notes, pickups, signs, tweens.
import * as THREE from 'three';
import { G } from './state.js';
import { label, canvasTex } from '../render/textures.js';
import { defineMat, M } from '../render/materials.js';
import { NOTES } from './notes.js';
import { easeInOut, mulberry32 } from '../util.js';
import { heldModel } from './viewmodel.js';
import { takes } from './save.js';

// ---------- tweens ----------
const tweens = [];
export function tween(dur, fn, done) { const tw = { t: 0, dur, fn, done }; tweens.push(tw); return tw; }
export function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(k, dt);
    if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
  }
}
export function wait(sec, fn) { return tween(sec, () => {}, fn); }

// ---------- paper ----------
const paperMats = {};
function paperMat(kind = 'typed', seed = 1) {
  const key = kind + seed;
  if (paperMats[key]) return paperMats[key];
  const t = canvasTex(128, 180, (c, w, h) => {
    const r = mulberry32(seed * 13 + kind.length);
    const bg = kind === 'sticky' ? '#d9c766' : kind === 'card' ? '#e8e8e2' : kind === 'clip' ? '#cfc9b8' : '#ddd8ca';
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    if (kind === 'typed' || kind === 'clip') {
      c.fillStyle = 'rgba(30,30,30,.55)'; c.fillRect(12, 14, 50 + r() * 40, 5);
      for (let y = 30; y < h - 14; y += 7) { if (r() < 0.12) continue; c.fillStyle = `rgba(40,40,40,${0.3 + r() * 0.2})`; c.fillRect(12, y, 70 + r() * 34, 2); }
    } else if (kind === 'sticky') {
      c.strokeStyle = 'rgba(30,30,80,.7)'; c.lineWidth = 2;
      for (let y = 30; y < h - 30; y += 22) { c.beginPath(); c.moveTo(14, y); for (let x = 14; x < w - 14; x += 8) c.lineTo(x, y + (r() - 0.5) * 5); c.stroke(); }
    } else if (kind === 'map') {
      c.strokeStyle = 'rgba(20,20,20,.7)'; c.lineWidth = 2; c.strokeRect(10, 20, w - 20, h - 40);
      for (let i = 0; i < 9; i++) { c.strokeRect(10 + r() * 80, 20 + r() * 110, 10 + r() * 30, 10 + r() * 30); }
      c.fillStyle = '#a02020'; c.beginPath(); c.arc(30 + r() * 60, 60 + r() * 60, 4, 0, 7); c.fill();
    } else if (kind === 'photo') {
      c.fillStyle = '#eee'; c.fillRect(0, 0, w, h); c.fillStyle = '#333'; c.fillRect(8, 8, w - 16, h - 40);
    }
    for (let i = 0; i < 20; i++) { c.fillStyle = `rgba(80,60,30,${r() * 0.08})`; c.beginPath(); c.arc(r() * w, r() * h, r() * 30, 0, 7); c.fill(); }
  });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide });
  paperMats[key] = m;
  return m;
}

// A readable document. flat=true lies on a surface (y = surface height), else pinned to a wall facing ry.
export function note(floor, id, x, y, z, { ry = 0, flat = true, kind, w = 0.21, h = 0.297, tilt = 0, reach = 1.9, onRead, mesh = true, radius, throughGlass, noOcclusion } = {}) {
  const n = NOTES[id];
  if (!n) throw new Error('missing note ' + id);
  const k = kind || n.paper || (n.style === 'sticky' ? 'sticky' : 'typed');
  if (k === 'sticky') { w = 0.076; h = 0.076; }
  const mat = paperMat(k, id.length * 7 + id.charCodeAt(0));
  const B = floor.B;
  if (mesh && flat) B.plane(mat, x, y + 0.004, z, w, h, ry, -Math.PI / 2 + tilt);
  else if (mesh) B.plane(mat, x, y, z, w, h, ry);
  const wy = floor.y + y;
  // the sheet's shape again, never drawn in the world: what gets the outline when you look at it
  let proxy = null;
  if (mesh) {
    proxy = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paperMat(k, id.length * 7 + id.charCodeAt(0)));
    proxy.rotation.order = 'YXZ';
    if (flat) { proxy.position.set(x, y + 0.004, z); proxy.rotation.set(-Math.PI / 2 + tilt, ry, 0); } else { proxy.position.set(x, y, z); proxy.rotation.set(0, ry, 0); }
    proxy.visible = false; proxy.userData.hlProxy = true;
    floor.group.add(proxy);
  }
  const it = floor.interact({
    pos: new THREE.Vector3(x, wy, z), radius: radius ?? Math.max(0.14, Math.max(w, h) * 0.6), reach, throughGlass, noOcclusion,
    use() { readNote(id); if (onRead) onRead(); },
  });
  it.isNote = true; if (proxy) it.hlObj = proxy;
  return it;
}

export function readNote(id) {
  const n = NOTES[id];
  G.ui.openNote({ html: n.html, style: n.style, selfLit: n.selfLit });
  if (!G.secrets['read_' + id]) { G.secrets['read_' + id] = true; if (n.secret) G.secrets[n.secret] = true; }
  if (n.onRead) n.onRead();
}
export function paperMaterial(kind, id) { return paperMat(kind, id.length * 7 + id.charCodeAt(0)); }

// Taking something: it goes straight into the bag as the thing in your hand (the hotbar's picked slot, and
// shown in your right hand). The copy in the world comes off where it lay and goes to your hand in a blink.
// obj is the thing in the world (removed from it); id, name, desc are its inventory entry.
export function takeIntoHand(obj, { id, name, desc = '', sound = 'pickup', onTaken } = {}) {
  if (sound && G.audio) G.audio.play(sound, { vol: 0.9, rev: 0.2 });
  if (id) { G.give(id, name, desc); G.selectNext = id; G.justTook = id; }
  const par = obj.parent;
  if (!par) { if (onTaken) onTaken(); return; }
  const start = obj.position.clone(), s0 = obj.scale.clone();
  const hand = new THREE.Vector3(0.2, -0.2, -0.42), _v = new THREE.Vector3();
  const at = () => par.worldToLocal(G.cam.position.clone().add(_v.copy(hand).applyQuaternion(G.cam.quaternion)));
  tween(0.14, (k) => {
    const e = k * k;
    obj.position.lerpVectors(start, at(), e);
    obj.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - e * 0.85));
  }, () => { par.remove(obj); if (onTaken) onTaken(); });
}

// An item lying in the world that you can take. build(group) adds meshes at local origin.
export function pickup(floor, { id, name, desc = '', x, y, z, build, radius = 0.16, reach = 1.9, onTake, enabled, holdSec = 0 }) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  build(grp);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  floor.group.add(grp);
  if (id) heldModel(id, grp);
  let taken = false;
  const it = floor.interact({
    pos: new THREE.Vector3(x, floor.y + y + 0.03, z), radius, reach,
    enabled: () => !taken && (!enabled || enabled()),
    use() {
      if (taken) return;
      taken = true;
      takeIntoHand(grp, { id, name, desc, onTaken: onTake });
    },
  });
  if (id) takes(id, () => { taken = true; floor.group.remove(grp); });
  it.group = grp; it.isPickup = true; it.itemName = name; it.keyId = id;
  return it;
}

// static sign plane on a wall
export function sign(B, text, x, y, z, ry, w = 0.5, h = 0.14, opts = {}) {
  const pxw = Math.round(256 * Math.max(1, w / h / 4)), L = opts.lines;
  // a few lines: a sheet of the sign's own shape, the print as big as the lines and the width leave room for (it was one
  // line's strip of pixels before, stretched, and the lines ran into each other)
  const ph = L ? Math.round(512 * h / w) : 0, fam = (opts.font || 'bold 30px Arial, sans-serif'), fit = L ? Math.min(ph / L.length * 0.7, 460 / Math.max(...L.map((q) => q.length * 0.62))) : 0;
  const t = L ? label(text, { w: 512, h: ph, font: fam.replace(/[\d.]+px/, fit.toFixed(1) + 'px'), bg: opts.bg ?? '#1c1d1e', fg: opts.fg || '#d9d4c6', lines: L, grime: opts.grime ?? 0.2, seed: text.length, border: opts.border || null }) : label(text, { w: Math.min(1024, pxw), h: 64, font: opts.font || 'bold 30px Arial, sans-serif', bg: opts.bg ?? '#1c1d1e', fg: opts.fg || '#d9d4c6', lines: opts.lines || null, grime: opts.grime ?? 0.2, seed: text.length, border: opts.border || null });
  const m = new THREE.MeshLambertMaterial({ map: t, transparent: !opts.bg && opts.bg !== undefined, // (no shine: a flashlight straight on it greyed the print out)
    emissive: opts.glow ? 0xffffff : 0x000000, emissiveMap: opts.glow ? t : null, emissiveIntensity: opts.glow || 0 });
  B.plane(m, x, y, z, w, h, ry);
  return m;
}

// a printed plate of a few lines, sharp enough to read close to. cap: the capitals' height, m (less where a line wouldn't fit).
// arrow: 'left' or 'right', drawn fat beside the last line
export function plate(B, lines, x, y, z, ry, w, h, { bg = '#1b2a3a', fg = '#f4eeda', cap = 0.06, arrow = null } = {}) {
  const S = Math.min(1100, 1024 / w), t = canvasTex(Math.round(w * S), Math.round(h * S), (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = W * 0.008; c.strokeRect(W * 0.018, W * 0.018, W * 0.964, H - W * 0.036);
    let px = cap / 0.716 * S; c.font = `bold ${px}px Arial`; const aw = arrow ? px * 1.5 : 0, wide = Math.max(...lines.map((l, i) => c.measureText(l).width + (i === lines.length - 1 ? aw : 0))); px *= Math.min(1, W * 0.88 / wide);
    c.font = `bold ${px}px Arial`; c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const lh = Math.min(px * 1.25, H * 0.9 / lines.length);
    lines.forEach((l, i) => { const last = arrow && i === lines.length - 1, a = last ? px * 1.5 : 0, cy = H / 2 + (i - (lines.length - 1) / 2) * lh, cx = W / 2 + (arrow === 'left' ? a : -a) / 2; c.fillText(l, cx, cy + px * 0.358);
      if (last) { const d = arrow === 'left' ? -1 : 1, ex = cx + d * (c.measureText(l).width / 2 + px * 0.35), k = px * 0.36; c.beginPath(); c.moveTo(ex + d * px * 1.1, cy); c.lineTo(ex + d * px * 0.6, cy - k); c.lineTo(ex + d * px * 0.6, cy - k * 0.36); c.lineTo(ex, cy - k * 0.36); c.lineTo(ex, cy + k * 0.36); c.lineTo(ex + d * px * 0.6, cy + k * 0.36); c.lineTo(ex + d * px * 0.6, cy + k); c.fill(); } });
  });
  B.plane(new THREE.MeshLambertMaterial({ map: t }), x, y, z, w, h, ry);
}

// pipe label band with flow arrow
// a printed band wrapped half way round a pipe. (x, y, z) is a point on the pipe's axis, axis is the pipe's
// direction ('x', 'y' or 'z'), r its radius; the band faces the way ry points (it must be across the pipe)
export function pipeLabel(B, text, x, y, z, ry, { w = 0.7, r = 0.05, axis = 'x', color = '#c9a227', fg = '#141414' } = {}) {
  const t = label(text, { w: 512, h: 64, bg: color, fg, font: 'bold 34px Arial', grime: 0.35, seed: text.length * 3 });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  const a = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  n.addScaledVector(a, -n.dot(a)).normalize();
  const b = new THREE.Vector3().crossVectors(a, n);
  // keep the text reading left to right when the band is seen from the n side
  if (new THREE.Vector3().crossVectors(b, a).dot(n) < 0) b.negate();
  const rr = r + 0.002, NU = 1, NV = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const u = i / NU, v = j / NV, ang = (v - 0.5) * Math.PI, al = (u - 0.5) * w;
    pos.push(a.x * al + rr * (Math.cos(ang) * n.x + Math.sin(ang) * b.x), a.y * al + rr * (Math.cos(ang) * n.y + Math.sin(ang) * b.y), a.z * al + rr * (Math.cos(ang) * n.z + Math.sin(ang) * b.z));
    uv.push(u, v);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = j * (NU + 1) + i; idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  // the label is wound so its front faces outward; check and flip if not
  const nn = geo.attributes.normal; const mid = (NV / 2) * (NU + 1);
  if (nn.getX(mid) * n.x + nn.getY(mid) * n.y + nn.getZ(mid) * n.z < 0) { const ix = geo.index.array; for (let q = 0; q < ix.length; q += 3) { const tmp = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = tmp; } geo.computeVertexNormals(); }
  B.geo(m, geo, x, y, z);
}
