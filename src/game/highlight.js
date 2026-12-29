// What E works on, made plain: whatever the crosshair is on gets a bright line round its outline, and an E
// key sits on that outline's edge with what pressing it does ("Take Generator room key", "Open"). Things
// with no shape of their own to outline (a wall panel, a switch) get corner marks round them instead.
// The outline is drawn by the renderer's last pass from a mask (renderer.maskPass): the thing alone,
// white on black, edge-found in the shader.
import { view } from './view.js';
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { damp } from '../util.js';
import { KEYS, keySvg, keyWords, doorNeeds } from './keycolors.js';

const maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, side: THREE.DoubleSide });
const WHITE = new THREE.Color(1, 1, 1), WARM = new THREE.Color(1.0, 0.93, 0.7);
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// the thing to outline for an interactable, if it has one
export function hlObject(it) {
  if (!it) return null;
  if (it.hlObj) return typeof it.hlObj === 'function' ? it.hlObj() : it.hlObj;
  if (it.door && it.door.pivot) return it.door.pivot;
  if (it.group && it.group.isObject3D) return it.group;
  return null;
}
// the key it takes, once you have it: that key's colour and shape go in front of the words
export function hlKey(it) {
  if (it.door) { const n = doorNeeds(it.door); return n && n.key && KEYS[n.key] ? n.key : null; }
  const k = it.keyFor ? it.keyFor() : null; return k && G.has(k) ? k : null;
}
// what pressing E does, in a word or two
export function hlVerb(it) {
  const k = hlKey(it); if (k) return keyWords(k);
  if (it.door && it.door.verb) { const v = it.door.verb(); if (v) return v; }
  if (it.door) { const n = doorNeeds(it.door); if (n) return n.text; }
  if (it.verb) return typeof it.verb === 'function' ? it.verb() : it.verb;
  if (it.isPickup || it.itemName) { const n = it.itemName || it.name || ''; return 'Take ' + (it.keyId && KEYS[it.keyId] ? n[0].toLowerCase() + n.slice(1) : n); }
  if (it.door) return it.door.isOpen ? 'Close' : 'Open';
  if (it.isNote) return 'Read';
  return 'Use';
}

export class Highlight {
  constructor() {
    this.k = 0; this.cur = null; this.obj = null; this.meshes = [];
    this.tb = {};
    this.el = $('usePrompt'); this.lbl = this.el && this.el.querySelector('.lbl'); this.key = this.el && this.el.querySelector('.key');
    this.frame = $('useFrame');
    G.renderer.maskPass = (r, rt) => this.drawMask(r, rt);
  }
  setTarget(it) {
    if (it === this.cur) return;
    this.cur = it;
    this.obj = hlObject(it);
    this.meshes = [];
    if (this.obj) this.obj.traverse((o) => { if (o.isMesh) this.meshes.push(o); });
    if (it && this.lbl) this.lblText = null;
  }
  update(dt) {
    const it = G.interact ? G.interact.target : null;
    const show = !!it && !(it.quiet && it.quiet()) && G.state === 'play' && !(G.ui && (G.ui.reading || G.ui.invOpen));
    if (show) this.setTarget(it);
    this.k = damp(this.k, show ? 1 : 0, show ? 18 : 14, dt);
    if (!show && this.k < 0.02) this.setTarget(null);
    const U = G.renderer.uniforms;
    U.hlOn.value = this.obj && this.meshes.length ? this.k : 0;
    // (somewhere to hide: a plain white line, steady, all the way round it)
    const sp = !!(this.cur && this.cur.spot); U.hlPulse.value = sp ? 1 : 0.5 + 0.5 * Math.sin(G.t * 4.2); U.hlCol.value.copy(sp ? WHITE : WARM);
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    const th = 2.4 * ui;
    U.hlPx.value.set(th / view.w, th / view.h);
    this.place(show, ui);
  }
  // the screen rectangle the thing covers, in CSS pixels
  rect() {
    const cam = G.cam, W = view.w, H = view.h;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false;
    const addPt = (v) => {
      _c.copy(v).applyMatrix4(cam.matrixWorldInverse);
      if (_c.z > -0.02) _c.z = -0.02; // behind the eye: treat as just in front
      _c.applyMatrix4(cam.projectionMatrix);
      const sx = (_c.x * 0.5 + 0.5) * W, sy = (-_c.y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); any = true;
    };
    if (this.obj && this.meshes.length) {
      this.obj.updateWorldMatrix(true, true);
      _b.makeEmpty();
      for (const m of this.meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); _b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); for (let i = 0; i < 8; i++) addPt(_v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z)); }
    } else if (this.cur) {
      const pos = typeof this.cur.pos === 'function' ? this.cur.pos() : this.cur.pos;
      const r = Math.min(0.5, this.cur.radius || 0.2);
      const right = _v.set(1, 0, 0).applyQuaternion(cam.quaternion).clone(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) addPt(new THREE.Vector3().copy(pos).addScaledVector(right, a * r).addScaledVector(up, b * r));
    }
    if (!any) return null;
    return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(W, x1), y1: Math.min(H, y1) };
  }
  // where the ring of thumb buttons starts (measured again only when the screen changes size)
  thumbs(W, H) {
    if (this.tbW !== W || this.tbH !== H || !this.tb.w) {
      const r = ['tbCrouch', 'tbUse', 'tbLight'].map((id) => document.getElementById(id).getBoundingClientRect());
      this.tbW = W; this.tbH = H; this.tb = { x: Math.min(...r.map((q) => q.left)), y: Math.min(...r.map((q) => q.top)), w: r[0].width };
      if (!this.tb.w) return { x: W, y: H };
    }
    return this.tb;
  }
  place(show, ui) {
    const el = this.el; if (!el) return;
    const on = this.k > 0.02 && this.cur;
    el.style.opacity = on ? this.k.toFixed(3) : '0';
    if (this.frame) this.frame.style.opacity = on && !this.cur.low && !(this.obj && this.meshes.length) ? (this.k * 0.9).toFixed(3) : '0';
    if (!on) return;
    const it = this.cur;
    const text = (it.hold ? 'Hold · ' : '') + hlVerb(it);
    if (text !== this.lblText) { this.lblText = text; this.lbl.innerHTML = keySvg(hlKey(it) || it.keyId) + esc(text.trim()); }
    if (this.key) this.key.textContent = input.touchMode ? '' : 'E';
    el.classList.toggle('touchy', !!input.touchMode);
    const W = view.w, H = view.h;
    if (it.low) { el.style.transform = `translate(${((W - (el.offsetWidth || 120)) / 2).toFixed(1)}px, ${(H * 0.86 - (el.offsetHeight || 40) / 2).toFixed(1)}px)`; return; } // (nothing to point at: low down, out of the way)
    const r = this.rect(); if (!r) return;
    const midY = (r.y0 + r.y1) / 2;
    // the E key sits on the outline's right edge, half over it; if that's off the screen, the left edge
    const ew = el.offsetWidth || 120, eh = el.offsetHeight || 40;
    const pad = 8 * ui;
    let x = r.x1 - 14 * ui;
    if (x + ew > W - pad) x = Math.max(pad, r.x0 - ew + 14 * ui);
    // never over the crosshair itself
    if (x < W / 2 + 26 * ui && x + ew > W / 2 - 26 * ui && Math.abs(midY - H / 2) < 30 * ui) x = W / 2 + 26 * ui;
    let y = Math.min(H - eh - pad, Math.max(pad, midY - eh / 2));
    // on a phone it stops short of the thumb buttons, so neither covers the other
    if (input.touchMode) { const b = this.thumbs(W, H); if (y + eh > b.y && x > b.x - ew - pad) {
      x = b.x - ew - pad;
      // moved over that way it can land on a small thing (a key on its hook) and hide it: then it goes just above
      if (r.x1 - r.x0 < ew && x < r.x1 && x + ew > r.x0) y = r.y0 - eh - pad > pad ? r.y0 - eh - pad : Math.min(H - eh - pad, r.y1 + pad);
    } }
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (this.frame && !(this.obj && this.meshes.length)) {
      const g = 6 * ui;
      this.frame.style.transform = `translate(${(r.x0 - g).toFixed(1)}px, ${(r.y0 - g).toFixed(1)}px)`;
      this.frame.style.width = (r.x1 - r.x0 + 2 * g).toFixed(1) + 'px';
      this.frame.style.height = (r.y1 - r.y0 + 2 * g).toFixed(1) + 'px';
    }
  }
  drawMask(r, rt) {
    if (!(this.k > 0.01 && this.obj && this.meshes.length)) return;
    const undo = [];
    for (const m of this.meshes) {
      undo.push([m, m.material, m.visible]);
      m.material = maskMat;
      // a stand-in shape (a note's sheet) is kept invisible in the world and only drawn here
      if (m.userData.hlProxy) m.visible = true;
    }
    const vis = this.obj.visible; this.obj.visible = true;
    const keep = r.getClearColor(this._cc || (this._cc = new THREE.Color())).clone(), ca = r.getClearAlpha();
    const shadowAuto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    try {
      r.setRenderTarget(rt);
      r.setClearColor(0x000000, 1);
      r.clear(true, true, false);
      r.render(this.obj, G.cam);
    } finally {
      for (const [m, mat, v] of undo) { m.material = mat; m.visible = v; }
      this.obj.visible = vis;
      r.setClearColor(keep, ca);
      r.shadowMap.autoUpdate = shadowAuto;
    }
  }
}
