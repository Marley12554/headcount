// What's in your hands, seen in first person: the thing picked on the hotbar in the right hand, the
// flashlight in the left (or in the right, when it's what's picked). Drawn in its own small scene over the
// world after it (renderer.overlay), with the depth cleared first, so it can never go into a wall. Lit by
// copies of the lights that are lighting you in the world, moved into the camera's frame, so it is as dark
// or as lit as where you stand.
import { CARD_SIGN } from '../world/tower.js';
import * as THREE from 'three';
import { keyMat, plateMat } from './keycolors.js';
import { G } from './state.js';
import { M } from '../render/materials.js';
import { buildHand, GRIP } from './hands.js';
import { damp, clamp } from '../util.js';

// the world copies of things you can carry, by id, so the one in your hand looks exactly like the one you took
const MODELS = {};
export function heldModel(id, obj) { MODELS[id] = obj; }

const R90 = Math.PI / 2;
// how each thing sits in the hand. The hand is a fist round its local z axis (the way a torch points);
// "item" places the thing in that fist (position, rotation, scale), "hand" moves and turns the whole hand
// from where it rests at the bottom right of the view
const POSE = {
  _flashlight: { item: { p: [0, 0, 0] }, hand: { p: [0, 0, 0], r: [0.02, 0.04, 0] } },
  genkey: { item: { p: [-0.004, 0.036, -0.031], r: [0, R90 - 0.25, Math.PI + 0.1], s: 1.0 }, hand: { p: [-0.025, 0.012, 0.0], r: [-0.25, 0.1, 0] } },
  bmukey: { item: { p: [-0.004, 0.036, -0.031], r: [-R90 + 0.25, 0.2, 0.2], s: 1.3 }, hand: { p: [-0.025, 0.012, 0.0], r: [-0.25, 0.1, 0] } },
  card2: { item: { p: [-0.006, 0.046, -0.02], r: [-0.35, -0.3, 0.12], s: 0.8 }, hand: { p: [-0.025, 0.012, 0.0], r: [-0.25, 0.1, 0] } },
  crowbar: { item: { p: [0, 0, -0.16], r: [0, -R90, 0] }, hand: { p: [0.03, -0.03, 0.02], r: [0.42, -0.15, -0.55] } },
  sessionfile: { item: { p: [0.02, 0.1, -0.05], r: [R90 - 0.25, 0, -0.1], s: 0.62 }, hand: { p: [-0.025, 0.0, 0.0], r: [-0.25, 0.1, 0] } },
  extinguisher: { item: { p: [0.0, -0.585, 0.03], r: [0, R90, 0] }, hand: { p: [0.0, 0.08, -0.04], r: [0.3, 0, 0.1] } },
};
// how each thing is turned for its picture in the hotbar (x, y, z rotation of the model as built)
const THUMB = {
  _flashlight: [0.35, 2.3, 0],
  genkey: [0, R90 - 0.45, 0.25],
  bmukey: [-R90 + 0.35, 0.25, 0.6],
  card2: [0, -0.45, 0.12],
  extinguisher: [0.1, 0.6, 0],
  crowbar: [0.2, 0.25, 0.8],
  sessionfile: [R90 - 0.15, 0, -0.15],
};
// a long thin thing whole is a hair's width in a hotbar square: how much nearer, and where along it to look (of its half size)
const THUMB_NEAR = { crowbar: [0.42, -0.5, -0.55] };
// what the hand does with each: closes round a bar, or (anything else) holds a small thing up between thumb and fingers
const BAR = new Set(['crowbar', 'extinguisher']);

// right hand at rest: bottom right of the view, a little in front of the shoulder
const REST_R = new THREE.Vector3(0.2, -0.2, -0.42), REST_L = new THREE.Vector3(-0.21, -0.22, -0.4);

let lensMat;
// the flashlight, pointing down local -z, the fist round its body
function buildFlashlight() {
  if (!lensMat) lensMat = new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.2, metalness: 0.1, emissive: 0xfff1dc, emissiveIntensity: 0 });
  const g = new THREE.Group();
  const body = M('steel_dark');
  const add = (geo, m, z) => { const o = new THREE.Mesh(geo, m); o.rotation.x = R90; o.position.z = z; g.add(o); return o; };
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), body, 0.02);
  add(new THREE.CylinderGeometry(0.026, 0.017, 0.045, 16), body, -0.075);
  add(new THREE.CylinderGeometry(0.027, 0.027, 0.012, 16), M('steel'), -0.1);
  const lens = add(new THREE.CylinderGeometry(0.023, 0.023, 0.004, 16), lensMat, -0.1045);
  lens.userData.lens = true;
  add(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 14), M('rubber'), 0.104);
  // the switch on top
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, 0.014), M('rubber')); sw.position.set(0, 0.017, -0.035); g.add(sw);
  return g;
}
function buildCard() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.086, 0.003), keyMat('card2')); g.add(c);
  for (const d of [-1, 1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.084), plateMat('card2', 0.052, 0.084, CARD_SIGN)); f.rotation.y = d > 0 ? 0 : Math.PI; f.position.z = d * 0.0019; g.add(f); }
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.004), M('steel')); st.position.set(0, 0.05, 0); g.add(st);
  const ly = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.002), M('lanyard')); ly.position.set(0.004, -0.08, 0.004); ly.rotation.z = 0.15; g.add(ly);
  return g;
}

export class Viewmodel {
  constructor() {
    const s = this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.01, 4);
    // copies of the lights on you in the world (filled from the real ones every frame)
    this.amb = new THREE.AmbientLight(0xffffff, 0); s.add(this.amb);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); s.add(this.hemi);
    this.pts = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.8); s.add(l); this.pts.push(l); }
    // light off what the beam is lighting, back onto the hands
    this.fill = new THREE.PointLight(0xffe8d0, 0, 3, 1.2); this.fill.position.set(0.05, 0.1, -0.9); s.add(this.fill);
    // and off the ceiling and walls round you, on to the side of them you see (without it they're cut-outs against the lit room)
    this.room = new THREE.DirectionalLight(0xfff0de, 0); this.room.position.set(-0.55, 1, 0.75); s.add(this.room);
    this.spots = [];
    for (let i = 0; i < 2; i++) { const l = new THREE.SpotLight(0xffffff, 0, 30, 0.6, 0.6, 1.3); s.add(l); s.add(l.target); this.spots.push(l); }
    // right and left hands
    this.R = new THREE.Group(); this.L = new THREE.Group(); s.add(this.R); s.add(this.L);
    this.handR = { torch: buildHand(GRIP.torch), bar: buildHand(GRIP.bar), pinch: buildHand(GRIP.pinch) };
    for (const h of Object.values(this.handR)) this.R.add(h);
    this.handL = buildHand(GRIP.torch); this.handL.scale.x = -1; this.L.add(this.handL);
    this.flashL = buildFlashlight(); this.L.add(this.flashL);
    this.itemR = new THREE.Group(); this.R.add(this.itemR);
    this.cache = {}; this.thumbs = {};
    this.shownR = undefined; this.raiseR = 0; this.raiseL = 0; this.hideK = 0;
    this.sway = new THREE.Vector2(); this.lastYaw = null; this.lastPitch = 0; this.push = 0; this.draw = 0;
    this.flashOff = [0.1, -0.12, -0.3];
    G.renderer.overlay = (r) => this.render(r);
  }
  // compile every held model's shaders now, so taking something never hitches
  async warm(breathe) {
    const ids = ['_flashlight', ...Object.keys(MODELS)];
    const tmp = [];
    for (const id of ids) { const o = this.model(id); if (o) { const g = new THREE.Group(); g.add(o.clone()); g.position.set(0, 0, -0.5); this.scene.add(g); tmp.push(g); } }
    await breathe();
    // (for the picture they're drawn into: what's drawn to is part of what a shader is made for, and ones made for the screen were
    // thrown away and made again the first time a key came into your hand)
    const r = G.renderer.r, rt0 = r.getRenderTarget(); r.setRenderTarget(G.renderer.rt);
    try { r.compile(this.scene, this.cam); } catch (e) { /* ignore */ }
    r.setRenderTarget(rt0);
    for (const g of tmp) this.scene.remove(g);
    await breathe();
    // and every hotbar picture, now rather than mid-game
    for (const id of ids) { this.thumb(id); await breathe(); }
  }
  // and once everything's ready, each of them drawn in the hand that holds it, for its shapes and pictures to be sent over too
  async warmDraw(breathe) {
    const r = G.renderer.r, rt0 = r.getRenderTarget(), was = [this.shownR, this.R.visible, this.L.visible, this.hideK];
    for (const id of ['_flashlight', ...Object.keys(MODELS)]) {
      const o = this.model(id); if (!o) continue;
      const g = new THREE.Group(); g.add(o.clone()); g.position.set(0, 0, -0.5); this.scene.add(g); for (const k in this.handR) this.handR[k].visible = true; this.R.visible = this.L.visible = true;
      try { r.setRenderTarget(G.renderer.rt); r.render(this.scene, this.cam); } catch (e) { /* ignore */ }
      this.scene.remove(g); await breathe();
    }
    r.setRenderTarget(rt0); [this.shownR, this.R.visible, this.L.visible, this.hideK] = was; for (const k in this.handR) this.handR[k].visible = k === 'torch';
  }
  model(id) {
    if (this.cache[id] !== undefined) return this.cache[id];
    let o = null;
    if (id === '_flashlight') o = buildFlashlight();
    else if (id === 'card2') o = buildCard();
    else if (MODELS[id]) {
      o = MODELS[id].clone(true);
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.visible = true;
      o.traverse((c) => { c.visible = true; c.castShadow = false; c.receiveShadow = false; });
      if (!POSE[id]) {
        // a thing with no pose of its own: centred, scaled to fit the hand, held up
        const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
        const k = Math.min(1.5, 0.09 / Math.max(0.01, sz.x, sz.y, sz.z));
        const w = new THREE.Group(); o.position.copy(c).multiplyScalar(-1); w.add(o); w.scale.setScalar(k); w.position.set(0, 0.05, -0.02); o = w;
      }
    }
    if (o) o.traverse((c) => { c.frustumCulled = false; });
    this.cache[id] = o;
    return o;
  }
  setItem(id) {
    this.itemR.clear();
    const o = id ? this.model(id) : null;
    const pose = POSE[id] || { item: {}, hand: {} };
    // a tag that hangs on its hook is held up the other way: its print turns with it
    if (o) o.traverse((c) => { if (c.userData.flipHeld) { c.userData.flipHeld = false; c.rotateZ(Math.PI); } });
    if (o) {
      const ip = pose.item || {};
      o.position.set(...(ip.p || [0, 0, 0])); o.rotation.set(...(ip.r || [0, 0, 0])); o.scale.setScalar(ip.s || 1);
      this.itemR.add(o);
    }
    const grip = !id || id === '_flashlight' ? 'torch' : BAR.has(id) ? 'bar' : 'pinch';
    for (const k in this.handR) this.handR[k].visible = k === grip;
    this.poseR = pose.hand || {};
    this.shownR = id;
  }
  update(dt) {
    const p = G.player, ui = G.ui;
    if (!p) return;
    // 'left': the right hand's on something out in the world, and the left has the light. 'keep': getting in somewhere to hide or out (or
    // being in there): the light stays in the hand it's in, and the other one, out in the world (arms.js), has nothing in it
    const how = p.hiding ? 'keep' : p.camAnim && p.camAnim.hands && !(G.atWork && G.atWork.reading) ? p.camAnim.hands : null, at = how === 'left', keep = how === 'keep', item = !!G.held && G.held !== '_flashlight';
    const playing = G.state === 'play' && (!p.camAnim || how) && !(ui && (ui.reading || ui.invOpen)) && !(G.game && G.game.paused);
    this.hideK = damp(this.hideK, playing ? 1 : 0, playing ? 7 : 12, dt);
    const lightOK = !p.noLight;
    let want = G.held || '_flashlight';
    if (want === '_flashlight' && !lightOK) want = null;
    if (at || (keep && item)) want = null;
    const two = at || (keep && item) || (want && want !== '_flashlight');
    // switching: the hand drops out of view, changes what it holds, and comes back up
    if (want !== this.shownR) {
      this.raiseR = Math.max(0, this.raiseR - dt / 0.11);
      if (this.raiseR <= 0 || this.shownR === undefined) { this.setItem(want); this.draw = G.justTook === want ? 1 : 0; G.justTook = null; }
    } else this.raiseR = Math.min(1, this.raiseR + dt / 0.17);
    const wantL = two && lightOK;
    this.raiseL = wantL ? Math.min(1, this.raiseL + dt / 0.2) : Math.max(0, this.raiseL - dt / 0.12);
    this.draw = Math.max(0, this.draw - dt / 0.3);
    // looking round: the hands trail the view a touch
    let dy = 0, dp = 0;
    if (this.lastYaw !== null && dt > 0) { dy = Math.atan2(Math.sin(p.yaw - this.lastYaw), Math.cos(p.yaw - this.lastYaw)); dp = p.pitch - this.lastPitch; }
    this.lastYaw = p.yaw; this.lastPitch = p.pitch;
    const k = dt > 0 ? 1 / dt : 0;
    this.sway.x = damp(this.sway.x, clamp(-dy * k * 0.012, -0.05, 0.05), 9, dt);
    this.sway.y = damp(this.sway.y, clamp(-dp * k * 0.012, -0.04, 0.04), 9, dt);
    // walking: a bob in step with the stride; running, bigger, and the hands drop a little
    const sp = Math.min(1, p.speed / 2.2), run = clamp((p.speed - 2.6) / 2, 0, 1) * (1 - p.crouchT), ph = p.phase || 0;
    const wind = p.windK || 0, t = G.t;
    const bx = Math.sin(ph) * (0.007 + run * 0.012) * sp;
    const by = -Math.abs(Math.cos(ph)) * (0.006 + run * 0.014) * sp;
    // standing: a slow drift. Winded, the hands rise and fall with each breath, bigger and slower
    const ia = 1 + wind * 3.5;
    const ix = Math.sin(t * 0.7) * 0.0016 * ia, iy = Math.sin(t * 1.25) * 0.0022 * ia + (p.heave || 0) * 0.012;
    // close to a wall: the hands come back in toward you rather than pushing into it
    let near = 1;
    if (G.world && G.cam) { const hit = G.world.raycast(G.cam.position, p.fwd, 0.75); if (hit) near = hit.t; }
    this.push = damp(this.push, clamp((0.65 - near) / 0.45, 0, 1), 10, dt);
    const stum = p.stumble || 0;
    const drop = (1 - this.hideK) * 0.32;
    const off = (raise) => (1 - raise) * (1 - raise) * 0.3;
    const pr = this.poseR || {}, hp = pr.p || [0, 0, 0], hr = pr.r || [0, 0, 0];
    const drawK = this.draw * this.draw;
    this.R.position.set(REST_R.x + hp[0] + bx + ix + this.sway.x - this.push * 0.03, REST_R.y + hp[1] + by + iy + this.sway.y - drop - off(this.raiseR) - run * 0.03 - drawK * 0.12 - stum * 0.05, REST_R.z + hp[2] + this.push * 0.12);
    this.R.rotation.set(hr[0] + run * 0.25 + this.sway.y * 2 - this.push * 0.5 + drawK * 0.6, hr[1] + this.sway.x * 2.2, hr[2] - bx * 3 + stum * 0.3);
    this.L.visible = this.raiseL > 0.001;
    this.L.position.set(REST_L.x - bx * 0.8 + ix * 0.7 + this.sway.x * 0.8 + this.push * 0.03, REST_L.y + by * 0.9 + iy * 1.1 + this.sway.y - drop - off(this.raiseL) - run * 0.03 - stum * 0.05, REST_L.z + this.push * 0.1);
    this.L.rotation.set(0.03 + run * 0.2 + this.sway.y * 2 - this.push * 0.4, -0.05 + this.sway.x * 2.2, bx * 3 - stum * 0.3);
    this.R.visible = !!this.shownR;
    // where the light comes from: the flashlight's lens, in whichever hand has it (its beam is the world's light)
    const fl = G.flashlight;
    if (fl) {
      const torch = wantL ? this.flashL : (this.shownR === '_flashlight' ? this.itemR.children[0] : null);
      const o = this.flashOff, lp = this._lp || (this._lp = new THREE.Vector3());
      if (torch && this.hideK > 0.5) {
        this.scene.updateMatrixWorld();
        torch.localToWorld(lp.set(0, 0, -0.12));
      } else lp.set(0.1, -0.12, -0.3);
      // (kept out of walls where it's used: see lights.js)
      o[0] = damp(o[0], lp.x, 14, dt); o[1] = damp(o[1], lp.y, 14, dt); o[2] = damp(o[2], lp.z, 14, dt);
      fl._offv = o;
      // the lens glows while it's on
      lensMat.emissiveIntensity = (fl.level || 0) * 3;
      // what the beam lights bounces back onto your hands: more off a near wall than into a long room
      const bk = clamp(1.2 / ((fl.hitDist || 10) ** 2 + 0.8), 0.04, 0.9);
      this.fill.intensity = (fl.level || 0) * (fl.power ?? 1) * (0.35 + bk * 1.6);
      this.room.intensity = (fl.level || 0) * (fl.power ?? 1) * (0.32 + bk * 0.5);
    }
  }
  // a small picture of a thing, for its hotbar slot and its card in the bag: the same model as in the hand,
  // lit plainly on nothing (transparent), turned to show it well. Made once per thing, as a data URL
  thumb(id) {
    if (this.thumbs[id] !== undefined) return this.thumbs[id];
    let url = null;
    try {
      const src = this.model(id);
      if (src) {
        const S = 160, r = G.renderer.r;
        if (!this.tScene) {
          const sc = this.tScene = new THREE.Scene();
          sc.add(new THREE.AmbientLight(0xffffff, 0.9));
          const k = new THREE.DirectionalLight(0xfff4e6, 3.2); k.position.set(-1, 2, 3); sc.add(k);
          const f = new THREE.DirectionalLight(0xdfe8ff, 1.0); f.position.set(2, -0.5, 1); sc.add(f);
          this.tCam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
          this.tRT = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true });
          this.tRT.texture.colorSpace = THREE.SRGBColorSpace;
          this.tBuf = new Uint8Array(S * S * 4);
        }
        const o = src.clone(true);
        const tr = THUMB[id] || [0.35, 0.7, 0];
        const g = new THREE.Group(); g.add(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
        g.rotation.set(tr[0], tr[1], tr[2]);
        g.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
        g.position.sub(c);
        const rad = Math.max(0.005, sz.length() / 2);
        const cam = this.tCam; cam.position.set(0, 0, rad / Math.sin(THREE.MathUtils.degToRad(15)) * 1.02); cam.lookAt(0, 0, 0);
        const nr = THUMB_NEAR[id]; if (nr) { cam.position.set(nr[1] * sz.x / 2, nr[2] * sz.y / 2, cam.position.z * nr[0]); }
        this.tScene.add(g);
        const keepRT = r.getRenderTarget(), keepC = r.getClearColor(new THREE.Color()), keepA = r.getClearAlpha();
        r.setRenderTarget(this.tRT); r.setClearColor(0x000000, 0); r.clear(true, true, false);
        r.render(this.tScene, cam);
        r.readRenderTargetPixels(this.tRT, 0, 0, S, S, this.tBuf);
        r.setRenderTarget(keepRT); r.setClearColor(keepC, keepA);
        this.tScene.remove(g);
        const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
        const cx = cv.getContext('2d'), im = cx.createImageData(S, S);
        // the target's rows come bottom first
        for (let y = 0; y < S; y++) im.data.set(this.tBuf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
        cx.putImageData(im, 0, 0);
        url = cv.toDataURL('image/png');
      }
    } catch (e) { url = null; }
    this.thumbs[id] = url;
    return url;
  }
  // copy the lights that matter on you into the hands' scene, in the camera's frame
  syncLights() {
    const cam = G.cam, inv = this._inv || (this._inv = new THREE.Matrix4());
    inv.copy(cam.matrixWorld).invert();
    const _v = this._v || (this._v = new THREE.Vector3());
    const amb = G.ambient;
    this.amb.color.copy(amb.color); this.amb.intensity = amb.intensity;
    const ext = G.world && G.world.ext, hemi = ext && ext.hemi;
    if (hemi) {
      this.hemi.color.copy(hemi.color); this.hemi.groundColor.copy(hemi.groundColor); this.hemi.intensity = hemi.intensity;
      this.hemi.position.set(0, 1, 0).applyMatrix3((this._m3 || (this._m3 = new THREE.Matrix3())).setFromMatrix4(inv));
    }
    const src = [];
    if (G.lights) for (const L of G.lights.lights) src.push(L.l);
    if (G.flashlight) src.push(G.flashlight.bounce);
    for (let i = 0; i < this.pts.length; i++) {
      const d = this.pts[i], s = src[i];
      if (!s || s.intensity <= 0) { d.intensity = 0; continue; }
      d.position.copy(s.position).applyMatrix4(inv);
      // the light coming back off a wall right in front of you comes from all of it, not from a point at your knuckles
      if (G.flashlight && s === G.flashlight.bounce && d.position.length() < 1) d.position.setLength(1);
      d.color.copy(s.color); d.distance = s.distance; d.decay = s.decay; d.intensity = s.intensity;
    }
    const fl = G.flashlight;
    const ss = fl ? [fl.spot, fl.spill] : [];
    for (let i = 0; i < this.spots.length; i++) {
      const d = this.spots[i], s = ss[i];
      if (!s || s.intensity <= 0) { d.intensity = 0; continue; }
      // from the lens as you see it, not from where a wall has pushed the light back to: that can be inside the fist
      d.position.set(this.flashOff[0], this.flashOff[1], this.flashOff[2]);
      d.target.position.copy(s.target.position).applyMatrix4(inv); d.target.updateMatrixWorld();
      d.color.copy(s.color); d.distance = s.distance; d.decay = s.decay; d.angle = s.angle; d.penumbra = s.penumbra;
      // the hands are right beside the lamp: the hot spot would blow them out; its edge light is plenty
      d.intensity = s.intensity * 0.15;
    }
  }
  render(r) {
    if (this.hideK < 0.01 || (!this.R.visible && !this.L.visible)) return;
    const cam = this.cam, mc = G.cam;
    if (cam.aspect !== mc.aspect) { cam.aspect = mc.aspect; cam.updateProjectionMatrix(); }
    this.syncLights();
    const ac = r.autoClear;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.scene, cam);
    r.autoClear = ac;
    return true;
  }
}
