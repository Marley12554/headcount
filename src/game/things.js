// Small reusable interactive things: notes, pickups, signs, tweens.
import * as THREE from 'three';
import { G } from './state.js';
import { label, canvasTex } from '../render/textures.js';
import { defineMat, M } from '../render/materials.js';
import { NOTES } from './notes.js';
import { easeInOut, mulberry32 } from '../util.js';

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
  const it = floor.interact({
    pos: new THREE.Vector3(x, wy, z), radius: radius ?? Math.max(0.14, Math.max(w, h) * 0.6), reach, throughGlass, noOcclusion,
    use() { readNote(id); if (onRead) onRead(); },
  });
  return it;
}

export function readNote(id) {
  const n = NOTES[id];
  G.ui.openNote({ html: n.html, style: n.style, selfLit: n.selfLit });
  if (!G.secrets['read_' + id]) { G.secrets['read_' + id] = true; if (n.secret) G.secrets[n.secret] = true; }
  if (n.onRead) n.onRead();
}
export function paperMaterial(kind, id) { return paperMat(kind, id.length * 7 + id.charCodeAt(0)); }

// An item that lifts toward you when taken. build(group) adds meshes at local origin.
export function pickup(floor, { id, name, desc = '', x, y, z, build, radius = 0.16, reach = 1.9, onTake, enabled, holdSec = 0 }) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  build(grp);
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  floor.group.add(grp);
  let taken = false;
  const it = floor.interact({
    pos: new THREE.Vector3(x, floor.y + y + 0.03, z), radius, reach,
    enabled: () => !taken && (!enabled || enabled()),
    use() {
      if (taken) return;
      taken = true;
      G.audio && G.audio.play('pickup', { vol: 0.9, rev: 0.2 });
      // taking it: it lifts up off where it lay and comes to the hand, held a moment just below the middle
      // of the view, then goes down and to the side into the bag. (It used to head for a point low in front
      // of you while shrinking, which from a shelf or a cabinet looked like it fell.)
      const start = grp.position.clone();
      const hold = new THREE.Vector3(0.02, -0.1, -0.42), bag = new THREE.Vector3(0.2, -0.42, -0.3);
      const _v = new THREE.Vector3(), _p = new THREE.Vector3();
      // a big thing is held at a size that fits the hand's view
      const sz = new THREE.Box3().setFromObject(grp).getSize(new THREE.Vector3()), hs = Math.min(1, 0.2 / Math.max(0.01, sz.x, sz.y, sz.z));
      const at = (off) => floor.group.worldToLocal(G.cam.position.clone().add(_v.copy(off).applyQuaternion(G.cam.quaternion)));
      tween(0.9, (k) => {
        if (k < 0.5) {
          // up and toward the hand: a small rise first, so it's clearly lifted, never dropped
          const e = easeInOut(k / 0.5);
          _p.lerpVectors(start, at(hold), e); _p.y += Math.sin(Math.PI * Math.min(1, e * 1.3)) * 0.08;
          grp.position.copy(_p); grp.scale.setScalar(1 + (hs - 1) * e);
          grp.rotation.y += 0.02;
        } else if (k < 0.72) {
          grp.position.copy(at(hold)); // held up, to see what it is
        } else {
          const e = easeInOut((k - 0.72) / 0.28);
          grp.position.lerpVectors(at(hold), at(bag), e);
          grp.scale.setScalar(Math.max(0.001, hs * (1 - e)));
        }
      }, () => {
        floor.group.remove(grp);
        if (id) G.give(id, name, desc);
        if (onTake) onTake();
      });
    },
  });
  it.group = grp; it.isPickup = true;
  return it;
}

// static sign plane on a wall
export function sign(B, text, x, y, z, ry, w = 0.5, h = 0.14, opts = {}) {
  const pxw = Math.round(256 * Math.max(1, w / h / 4));
  const t = label(text, { w: Math.min(1024, pxw), h: 64, font: opts.font || 'bold 30px Arial, sans-serif', bg: opts.bg ?? '#1c1d1e', fg: opts.fg || '#d9d4c6', lines: opts.lines || null, grime: opts.grime ?? 0.2, seed: text.length, border: opts.border || null });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: !opts.bg && opts.bg !== undefined, emissive: opts.glow ? 0xffffff : 0x000000, emissiveMap: opts.glow ? t : null, emissiveIntensity: opts.glow || 0 });
  B.plane(m, x, y, z, w, h, ry);
  return m;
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
