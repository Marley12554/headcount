// Notepads people left at the things they looked after: how they did it, in their own hand. Read one like any note; and at
// the work itself (handson.js) a click or a tap on it brings it up in front of you, and another puts it back. While it's up
// your hand isn't on the work.
import { view } from './view.js';
import * as THREE from 'three';
import { G } from './state.js';
import { M } from '../render/materials.js';
import { NOTES } from './notes.js';
import { note } from './things.js';
import { clamp, damp, mulberry32 } from '../util.js';

// a page off it, w by h px: worn, ruled, holes along the top where the wire goes. entries: the first is the heading. Written as big as
// they'll go and still fit
function page(entries, w, h, seed, ink, left, hand, list = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const c = cv.getContext('2d'), r = mulberry32(seed); let size = h / 7.5, L = 0, lines = [];
    for (; size > 20; size *= 0.97) { // each line: words, 0 heading, 1 the start of an entry, 2 the rest of one
      L = size * (hand === 'Hand Plant' ? 1.08 : 0.94); c.font = `${size}px '${hand}', cursive`; lines = [[entries[0], 0]];
      for (const e of entries.slice(1)) { let row = '', n = 1; for (const word of e.split(' ')) { const t2 = row ? row + ' ' + word : word; if (row && c.measureText(t2).width > w * 0.87) { lines.push([row, n]); n = 2; row = word; } else row = t2; } lines.push([row, n]); }
      if ((lines.length + 1.35) * L < h && c.measureText(entries[0]).width * 1.16 < w * 0.9) break;
    }
    const g = c.createLinearGradient(0, 0, w * 0.6, h); g.addColorStop(0, '#d6cdb2'); g.addColorStop(0.6, '#cdc3a6'); g.addColorStop(1, '#b9ad8e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const blot = (x, y, R, rgb, a) => { const b = c.createRadialGradient(x, y, 0, x, y, R); [[0, 1], [0.6, 0.5], [1, 0]].forEach(([q, k]) => b.addColorStop(q, `rgba(${rgb},${(a * k).toFixed(3)})`)); c.fillStyle = b; c.fillRect(0, 0, w, h); };
    for (let i = 0; i < 10; i++) blot(r() * w, r() * h, (0.08 + r() * 0.2) * w, r() < 0.65 ? '80,62,30' : '240,232,206', 0.12);
    blot(w * 0.96, h * 0.94, w * 0.2, '46,34,18', 0.3); blot(w * 0.03, h * 0.75, w * 0.1, '30,26,20', 0.26); // thumbed at the corners
    c.lineWidth = Math.max(1, w / 900); for (let i = 1; L * (i + 0.56) < h; i++) { const y = L * (i + 0.56); c.strokeStyle = `rgba(66,92,130,${(0.26 + r() * 0.08).toFixed(2)})`; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.fillStyle = ink; c.textBaseline = 'alphabetic';
    lines.forEach(([txt, kind], i) => {
      const item = kind === 1, more = kind === 2, y0 = L * (i + (i ? 1.5 : 1.3)), k = i ? 1 : 1.16; c.font = `${size * k}px '${hand}', cursive`; let x = w * (list && (item || more) ? 0.085 : left), drift = r() * 6;
      if (item && list) { c.beginPath(); c.lineWidth = size * 0.07; c.lineCap = 'round'; c.strokeStyle = ink; c.moveTo(w * 0.042, y0 - size * 0.2 + r() * 2); c.lineTo(w * 0.042 + size * 0.26, y0 - size * 0.22 - r() * 2); c.stroke(); }
      for (const ch of txt) { c.save(); drift += 0.25; c.translate(x, y0 + Math.sin(drift) * size * 0.02 + (r() - 0.5) * size * 0.04); c.rotate((r() - 0.5) * 0.06); c.fillText(ch, 0, 0); c.restore(); x += c.measureText(ch).width; }
      if (!i) { c.beginPath(); c.lineWidth = size * 0.07; c.lineCap = 'round'; c.strokeStyle = ink; c.moveTo(w * (left - 0.005), y0 + size * 0.24); c.bezierCurveTo(w * (left + 0.1), y0 + size * 0.17, w * (left + 0.15), y0 + size * 0.3, x + 6, y0 + size * 0.2); c.stroke(); }
    });
    for (let i = 0, n = w * h / 190; i < n; i++) { c.fillStyle = `rgba(60,46,24,${(r() * 0.09).toFixed(3)})`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r()); }
    c.fillStyle = '#14120e'; const n = Math.round(w / h * 15), s = w / n; for (let i = 0; i < n; i++) { c.beginPath(); c.ellipse((i + 0.5) * s, h * 0.026, s * 0.2, h * 0.012, 0, 0, 7); c.fill(); }
    t.needsUpdate = true;
  };
  draw(); if (document.fonts && document.fonts.load) document.fonts.load(`40px '${hand}'`).then(draw, () => {});
  return t;
}

// id: the note it is (NOTES[id].pad: what it says, entry by entry). It hangs at x, y, z (floor's frame), facing ry; the spine along the top.
// hang: 'hook' (on a magnet) or 'tape'
export function jotter(floor, id, x, y, z, { ry = 0, w = 0.18, h = 0.135, tilt = 0.03, hang = 'hook', reach = 1.8, ink = '#23293c' } = {}) {
  const tex = page(NOTES[id].pad, 1280, Math.round(1280 * h / w), id.length * 91 + id.charCodeAt(3), ink, hang === 'tape' ? 0.055 : 0.045, NOTES[id].hand, NOTES[id].by !== 'crew'), grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.order = 'YXZ'; grp.rotation.set(0, ry, tilt); floor.group.add(grp);
  const HOME = 0.45, face = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color().setScalar(HOME), roughness: 0.92, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 }), add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = false; m.receiveShadow = true; grp.add(m); return m; };
  const T = hang === 'tape' ? 0.0012 : 0.007;
  add(new THREE.BoxGeometry(w, h, T), M(hang === 'tape' ? 'paper' : 'plastic_dark'), 0, 0, T / 2); const front = add(new THREE.PlaneGeometry(w * 0.985, h * 0.985), face, 0, 0, T + 0.0006);
  if (hang === 'hook') { // the wire along the top, and the magnet hook it's hung on
    const n = Math.round(w / 0.0088), ring = new THREE.TorusGeometry(0.0052, 0.0007, 5, 10); const rings = new THREE.InstancedMesh(ring, M('steel_dark'), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) rings.setMatrixAt(i, m4.compose(new THREE.Vector3((i + 0.5) / n * w - w / 2, h / 2 - 0.001, T / 2 + 0.0005), q, one)); rings.castShadow = false; grp.add(rings);
    const hk = new THREE.Group(); hk.position.set(x, y, z); hk.rotation.set(0, ry, 0); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 16), M('steel_dark')); c.rotation.x = Math.PI / 2; c.position.set(0, h / 2 + 0.012, 0.003); hk.add(c); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.018, 8), M('steel')); b.rotation.x = Math.PI / 2 - 0.3; b.position.set(0, h / 2 + 0.006, 0.011); hk.add(b); floor.group.add(hk);
  } else for (const s of [-1, 1]) { const tp = add(new THREE.PlaneGeometry(0.036, 0.015), new THREE.MeshStandardMaterial({ color: 0x3d6f94, roughness: 0.85, side: THREE.DoubleSide }), s * w * 0.475, h * 0.5, T + 0.0012); tp.rotation.z = s * -0.62; }
  const it = note(floor, id, x, y, z, { flat: false, ry, w, h, mesh: false, reach }); it.hlObj = front;

  const home = { p: grp.position.clone(), q: grp.quaternion.clone() }, _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(a * w / 2, b * h / 2, T).applyQuaternion(home.q).add(home.p));
  let k = 0, up = false, hot = 0, v = 0, room = -1, rw = 0;
  const out = hang === 'tape' ? [0.018, 0.018] : [0.002, 0.006]; // how far what holds it sticks out past the paper: at the sides, along the top
  const pad = {
    id, size: [w, h], out, get up() { return up; }, get k() { return k; }, group: grp,
    set(on) { if (on === up) return; up = on; room = -1; G.audio.play('paper', { vol: on ? 0.7 : 0.45, rev: 0.1 }); if (on) { G.secrets['read_' + id] = true; } },
    hint() { hot = 1; }, // (it stirs as you step up)
    // where it is on the screen just now (px), or null if it's out of sight
    rect(cam) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const c of corners) { floor.group.localToWorld(_v.copy(c)); _v.project(cam); if (_v.z > 1) return null; const sx = (_v.x + 1) / 2 * view.w, sy = (1 - _v.y) / 2 * view.h; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      const gx = Math.max(6, (46 - (x1 - x0)) / 2), gy = Math.max(6, (46 - (y1 - y0)) / 2); return [x0 - gx, y0 - gy, x1 + gx, y1 + gy];
    },
    // over: the cursor's on it. Called after the camera's been put where it's going
    draw(dt, cam, over) {
      const a = up ? 1 : 0, w0 = up ? 11 : 13; // a critically damped spring, the same at any frame rate
      { const e = Math.exp(-w0 * dt), d = k - a, q = v + w0 * d; k = a + (d + q * dt) * e; v = (v - w0 * q * dt) * e; if (!up && k < 0.002 && Math.abs(v) < 0.01) { k = 0; v = 0; } }
      hot = damp(hot, over && !up ? 1 : 0, 14, dt); const lit = clamp(k, 0, 1);
      face.emissiveIntensity = 0.05 * hot + 0.54 * lit; face.color.setScalar(HOME - (HOME - 0.035) * lit); // (up close your light would bleach it)
      if (k === 0) { grp.position.copy(home.p); grp.quaternion.copy(home.q); grp.scale.setScalar(1); if (hot > 0.01) { _v.set(0, 0, 0.012 * hot).applyQuaternion(home.q); grp.position.add(_v); } return; }
      // held up square to your eyes, as big as there's room for: at most four fifths of the screen's height, or half its width. It
      // goes where it touches neither the red X nor the task, which stay where they were (free: the parts of the screen there are)
      const W = view.w, H = view.h, D = 0.3, vh = 2 * D * Math.tan(cam.fov * Math.PI / 360), px = H / vh, fw = (w + out[0] * 2) * 1.02 + h * 0.013, fh = (h + out[1]) * 1.02 + w * 0.013; // (it's held a little askew)
      const most = Math.min(0.82 * H / fh, 0.52 * W / fw), fit = (f) => Math.min(most, (f[2] - f[0]) / fw, (f[3] - f[1]) / fh), free = G.ui.padRoom();
      if (room < 0 || rw !== W * 9999 + H) { rw = W * 9999 + H; room = free.reduce((b, f, i) => (fit(f) > fit(free[b]) * 1.03 ? i : b), 0); }
      const f = free[Math.min(room, free.length - 1)], s = Math.max(0.2, fit(f)), hx = fw * s / 2, hy = fh * s / 2, cx = clamp(W * 0.47, f[0] + hx, f[2] - hx), cy = clamp(H * 0.52, f[1] + hy, f[3] - hy) + out[1] * s / 2;
      _p.set((cx - W / 2) / px, (H / 2 - cy) / px + 0.0009 * Math.sin(G.t * 1.3), -D).applyQuaternion(cam.quaternion).add(cam.position); floor.group.worldToLocal(_p);
      _q.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(_e.set(-0.05, 0.02, 0.012)));
      grp.position.lerpVectors(home.p, _p, k); grp.position.y += 0.03 * Math.sin(Math.PI * lit); grp.quaternion.slerpQuaternions(home.q, _q, lit); grp.scale.setScalar(1 + (s / px - 1) * k);
    },
    rest() { up = false; k = v = hot = 0; grp.position.copy(home.p); grp.quaternion.copy(home.q); grp.scale.setScalar(1); face.emissiveIntensity = 0; face.color.setScalar(1); },
  };
  return pad;
}
