// What E works on, made plain: whatever the crosshair is on gets a white line round the whole of it, the same for a key on a hook and
// for a roller door, and an E with what pressing it does ("Take Generator room key", "Open") sits just beside it.
// Every thing you can use goes through here, so anything added later gets it too. What its shape is: outline.js. The line is drawn by the
// renderer's last pass from a mask (renderer.maskPass): the thing alone, drawn once more, flat.
import { view } from './view.js';
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { damp } from '../util.js';
import { shapeOf, standIn } from './outline.js';
import { KEYS, keySvg, keyWords, doorNeeds } from './keycolors.js';

// red: it's there. Green: and it's in sight, nothing else in the picture being nearer by more than near (a door sits a little back in
// its frame, a cupboard's knob stands a little proud of the plain box that stands in for it)
const maskMat = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, size: { value: new THREE.Vector2() }, pz: { value: new THREE.Vector2() }, near: { value: 0.05 } },
  vertexShader: `varying float vZ; void main() { vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
    p = instanceMatrix * p;
#endif
    p = modelViewMatrix * p; vZ = p.z; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `precision highp float; varying float vZ; uniform sampler2D tDepth; uniform vec2 size, pz; uniform float near;
    void main() { float z = min(vZ + near, -0.01), d = (pz.x * z + pz.y) / -z * 0.5 + 0.5; gl_FragColor = vec4(1.0, d <= texture2D(tDepth, gl_FragCoord.xy / size).r + 1e-6 ? 1.0 : 0.0, 0.0, 1.0); }`,
  side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
});
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
  const v = typeof it.verb === 'function' ? it.verb() : it.verb; if (v) return v;
  if (it.isPickup || it.itemName) { const n = it.itemName || it.name || ''; return 'Take ' + (it.keyId && KEYS[it.keyId] ? n[0].toLowerCase() + n.slice(1) : n); }
  if (it.door) return it.door.isOpen ? 'Close' : 'Open';
  if (it.isNote) return 'Read';
  return 'Use';
}

export class Highlight {
  constructor() {
    this.k = 0; this.cur = null; this.objs = []; this.meshes = [];
    this.tb = {}; this.side = null;
    this.el = $('usePrompt'); this.lbl = this.el && this.el.querySelector('.lbl'); this.key = this.el && this.el.querySelector('.key');
    // the last resort, for something with no shape at all: a ball where you aim at it. (tools/outlines.mjs: nothing should need it)
    this.ball = standIn(new THREE.SphereGeometry(1, 24, 16)); G.renderer.maskPass = (r, rt) => this.drawMask(r, rt);
  }
  setTarget(it) {
    if (it !== this.cur) { this.cur = it; this.side = null; this.lblText = null; } else if (!it || typeof it.hlObj !== 'function') return;
    let o = it && !it.low ? shapeOf(it) : [];
    if (it && !it.low && !o.length) { const q = typeof it.pos === 'function' ? it.pos() : it.pos; this.ball.position.copy(q); this.ball.scale.setScalar((it.radius || 0.3) * 0.7); this.ball.updateMatrixWorld(true); o = [this.ball]; }
    if (o.length === this.objs.length && o.every((q, i) => q === this.objs[i])) return;
    this.objs = o; this.meshes = [];
    for (const q of o) q.traverse((m) => { if (m.isMesh && !m.userData.fx) this.meshes.push(m); });
  }
  update(dt) {
    const it = G.interact ? G.interact.target : null;
    const show = !!it && !(it.quiet && it.quiet()) && G.state === 'play' && !(G.ui && (G.ui.reading || G.ui.invOpen));
    if (show) this.setTarget(it);
    this.k = damp(this.k, show ? 1 : 0, show ? 18 : 14, dt);
    if (!show && this.k < 0.02) this.setTarget(null);
    const U = G.renderer.uniforms, ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1, th = 2.4 * ui;
    U.hlOn.value = this.meshes.length ? this.k : 0; U.hlCol.value.set(1, 1, 1); U.hlPx.value.set(th / view.w, th / view.h);
    U.hlSeen.value = this.cur && ((this.cur.door && !this.cur.spot) || this.cur.framed) ? 1 : 0; // (framed: a shutter in its guides, a gate between its posts)
    this.place(show, ui);
  }
  // the screen rectangle the thing covers, in CSS pixels
  rect() {
    const cam = G.cam, W = view.w, H = view.h;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const o of this.objs) o.updateWorldMatrix(true, true);
    for (const m of this.meshes) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); _b.copy(m.geometry.boundingBox);
      for (let i = 0; i < 8; i++) {
        _c.copy(_v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z)).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        if (_c.z > -0.02) _c.z = -0.02; // behind the eye: treat as just in front
        _c.applyMatrix4(cam.projectionMatrix); const sx = (_c.x * 0.5 + 0.5) * W, sy = (-_c.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
    }
    return this.meshes.length ? { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(W, x1), y1: Math.min(H, y1) } : null;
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
    if (!on) return;
    const it = this.cur;
    const text = (it.hold ? 'Hold · ' : '') + hlVerb(it);
    if (text !== this.lblText) { this.lblText = text; this.lbl.innerHTML = keySvg(hlKey(it) || it.keyId) + esc(text.trim()); }
    if (this.key) this.key.textContent = input.touchMode ? '' : 'E';
    el.classList.toggle('touchy', !!input.touchMode);
    const W = view.w, H = view.h, ew = el.offsetWidth || 120, eh = el.offsetHeight || 40, put = (x, y) => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
    // (nothing in the world to point at, on a phone: beside the button that does it)
    if (it.by && input.touchMode) { const q = $(it.by).getBoundingClientRect(); if (q.width) { put(q.left - 10 - ew, q.top + q.height / 2 - eh / 2); return; } }
    if (it.low) { put((W - ew) / 2, H * 0.86 - eh / 2); return; } // (nothing to point at: low down, out of the way)
    const r = this.rect(); if (!r) return;
    // beside it, never on it: to its right, or else its left, under it or over it, whichever first has the room (and it stays on the side
    // it's on for as long as it fits there). Level with where you're looking, as near as the thing's own height lets it be
    const pad = 8 * ui, g = 9 * ui, b = input.touchMode ? this.thumbs(W, H) : null, mid = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
    const y = mid(mid(H / 2, r.y0, r.y1) - eh / 2, pad, H - eh - pad), x = mid(mid(W / 2, r.x0, r.x1) - ew / 2, pad, W - ew - pad);
    const at = { right: [r.x1 + g, y], left: [r.x0 - g - ew, y], under: [x, r.y1 + g], over: [x, r.y0 - g - eh] };
    const fits = ([a, c]) => a >= pad && a + ew <= W - pad && c >= pad && c + eh <= H - (c > r.y1 ? 78 * ui : pad) && !(b && c + eh > b.y - pad && a + ew > b.x - pad); // (on a phone clear of the thumb buttons, and of the bar along the bottom)
    if (!(this.side && at[this.side] && fits(at[this.side]))) this.side = Object.keys(at).find((k) => fits(at[k])) || 'none';
    // it fills the picture: then low down, clear of what you're aiming at
    if (this.side === 'none') put(mid(W / 2 - ew / 2, pad, (b ? b.x : W) - ew - pad), H * 0.74 - eh / 2); else put(...at[this.side]);
  }
  drawMask(r, rt) {
    if (!(this.k > 0.01 && this.meshes.length)) return;
    const u = maskMat.uniforms, e = G.cam.projectionMatrix.elements;
    u.tDepth.value = G.renderer.rt.depthTexture; u.size.value.set(rt.width, rt.height); u.pz.value.set(e[10], e[14]);
    u.near.value = (this.cur && this.cur.hlBias) || (this.meshes.some((m) => m.userData.hlProxy) ? 0.12 : 0.05);
    const undo = [];
    for (const m of this.meshes) {
      undo.push([m, m.material, m.visible]); m.material = maskMat;
      if (m.userData.hlProxy) m.visible = true; // (a stand-in is never seen in the world, and only drawn here)
    }
    const vis = this.objs.map((o) => o.visible), keep = r.getClearColor(this._cc || (this._cc = new THREE.Color())).clone(), ca = r.getClearAlpha(), sh = r.shadowMap.autoUpdate, ac = r.autoClear;
    r.shadowMap.autoUpdate = false; for (const o of this.objs) o.visible = true;
    try {
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.autoClear = false;
      for (const o of this.objs) r.render(o, G.cam);
    } finally {
      for (const [m, mat, v] of undo) { m.material = mat; m.visible = v; }
      this.objs.forEach((o, i) => { o.visible = vis[i]; }); r.setClearColor(keep, ca); r.shadowMap.autoUpdate = sh; r.autoClear = ac;
    }
  }
  // while the game loads: everything you can use drawn that way once, so the first time you look at a thing nothing has to be got ready
  async warm(breathe) {
    const k = this.k, rt = G.renderer.mask, r = G.renderer.r; this.k = 1; let t = performance.now();
    for (const it of G.interact.items) {
      try { this.setTarget(it); const cull = this.meshes.map((m) => m.frustumCulled); for (const m of this.meshes) m.frustumCulled = false; this.drawMask(r, rt); this.meshes.forEach((m, i) => { m.frustumCulled = cull[i]; }); } catch (e) { /* (something not put together yet: it's drawn when it's there) */ }
      if (performance.now() - t > 12) { await breathe(); t = performance.now(); }
    }
    r.setRenderTarget(null); this.k = k; this.setTarget(null);
  }
}
