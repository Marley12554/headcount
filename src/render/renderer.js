import { view, look } from '../game/view.js';
import * as THREE from 'three';
import { softShadows, closeUp } from './shadows.js';
import { Tape } from './tape.js';
import { farPx } from './farlight.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FINAL_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tMask; uniform sampler2D tDepth; uniform float hlHand, hlSeen;
uniform float huddle, gasp; uniform float hlOn; uniform vec2 hlPx; uniform vec3 hlCol;
uniform float time, exposure, grain, vignette, fade, flash, aberr, bloomAmt, gamma, desat, warp, redTint, frame, winded, tunnel, tpulse;
uniform vec2 res;
// integer hash (PCG): no visible structure at any scale, and a fresh value every pixel every frame. The old
// float hash showed faint lines and repeating patterns, worst after the browser scaled the canvas up
uvec3 pcg3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 rnd3(){ return vec3(pcg3(uvec3(uvec2(gl_FragCoord.xy), uint(frame)))) * (1.0 / 4294967295.0); }
vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
void main(){
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  float r2 = dot(cc,cc);
  uv += cc * r2 * warp;
  vec2 off = cc * (0.0015 + r2 * aberr);
  vec3 col;
  // the lens's colour fringe: each colour drawn out towards its own side, as glass does it, and all of them still there in the middle. (It
  // used to be three copies side by side, so near the edges a small light came apart into a red, a green and a blue one)
  vec3 f0 = texture2D(tScene, uv).rgb, fr = texture2D(tScene, uv + off * 0.5).rgb, fb = texture2D(tScene, uv - off * 0.5).rgb;
  col.r = f0.r * 0.4 + fr.r * 0.35 + texture2D(tScene, uv + off).r * 0.25;
  col.g = f0.g * 0.5 + (fr.g + fb.g) * 0.25;
  col.b = f0.b * 0.4 + fb.b * 0.35 + texture2D(tScene, uv - off).b * 0.25;
  // winded: the outer part of the view goes soft (a light blur that breathes), never darker
  float edgeW = winded * smoothstep(0.28, 0.62, length(cc*vec2(1.0, 0.8)));
  // tunnel vision (the monster onto you; tunnel is how scared you are, tpulse your heartbeat): the view closes
  // in from the edges, further the worse it is, squeezing a little tighter on every beat. The middle stays clear
  float tr = length(cc*vec2(1.0, 0.72));
  float tIn = mix(0.4, 0.13, tunnel) - tpulse * 0.05 * tunnel;
  float tE = pow(tunnel, 0.4) * smoothstep(tIn, tIn + mix(0.42, 0.34, tunnel), tr);
  // near the worst of it the edges blur and drain of colour too
  float tPeak = smoothstep(0.3, 0.9, tunnel);
  float edgeB = max(edgeW, tE * tPeak);
  if (edgeB > 0.002) {
    vec2 bs = cc * (0.006 + 0.004 * sin(time * 2.3)) * max(winded, tPeak * (1.6 + 0.6 * tpulse));
    vec2 bt = vec2(-bs.y, bs.x);
    vec3 b = texture2D(tScene, uv + bs).rgb + texture2D(tScene, uv - bs).rgb + texture2D(tScene, uv + bt).rgb + texture2D(tScene, uv - bt).rgb;
    b += texture2D(tScene, uv + (bs + bt) * 0.5).rgb + texture2D(tScene, uv - (bs + bt) * 0.5).rgb + texture2D(tScene, uv + (bs - bt) * 0.5).rgb + texture2D(tScene, uv - (bs - bt) * 0.5).rgb;
    col = mix(col, b * 0.125, edgeB);
  }
  col += texture2D(tBloom, uv).rgb * bloomAmt;
  col *= exposure;
  col = aces(col);
  float l = dot(col, vec3(0.299,0.587,0.114));
  col = mix(col, vec3(l), desat);
  col = pow(col, vec3(1.0/2.2));
  // brightness: a gamma on the dark end only, handed back to the plain picture through the mid-tones, so
  // the setting decides how much you see in the shadows without dimming or washing out everything else
  col = mix(pow(col, vec3(gamma)), col, smoothstep(0.12, 0.6, col));
  // vignette: a lens's slight falloff in the far corners only. (It used to take the edges of the view down
  // to a quarter of their brightness, which with the dark building left only the flashlight's circle to see)
  float v = smoothstep(1.0, 0.45, length(cc*vec2(1.0, 0.85)));
  col *= mix(1.0, v, vignette);
  // winded: colour drains from the edges of the view (the blur above does the rest); nothing gets darker
  float lw = dot(col, vec3(0.299,0.587,0.114));
  col = mix(col, vec3(lw), max(edgeW * 0.6, tE * tPeak * 0.85));
  // tunnel vision: the edges go dark, throbbing darker with each beat
  col *= 1.0 - tE * mix(0.82, 0.97, tunnel) * (0.84 + 0.16 * tpulse);
  // shut in somewhere: tunnel vision. The edges close in, and draw in and let go with each breath; the middle stays as it is
  if (huddle > 0.0) { vec2 hp = (vUv - 0.5) * vec2(1.0, 0.96); col *= 1.0 - huddle * 0.97 * smoothstep(0.24 - 0.075 * gasp, 0.66 - 0.105 * gasp, length(hp)); }
  // film grain, stronger in darks: one fine, random speck per pixel per frame, the same in all three
  // channels (film grain has no colour), its size bell-shaped like real grain rather than flat
  vec3 r = rnd3();
  float n = (r.x + r.y + r.z) / 3.0 - 0.5;
  float gAmt = grain * 1.37 * (0.6 + 0.9*(1.0-smoothstep(0.0,0.5,l)));
  col += n * gAmt;
  col.r += redTint * 0.08 * (1.0 - l);
  // what you're looking at that E works on: a plain white line all the way round it. The mask has the whole thing in red and what's in
  // plain sight of it in green: the line follows the edge of the whole, and is there only where that part can be seen, so a wall in
  // front of it neither shows a line nor gets one of its own. And your hands are in front of it, not under it
  if (hlOn > 0.0) {
    vec2 m0 = texture2D(tMask, uv).rg; float mx = 0.0, vis = 0.0;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      vec2 d = vec2(cos(a), sin(a)) * hlPx, s = texture2D(tMask, uv + d).rg, t = texture2D(tMask, uv + d * 0.5).rg;
      mx = max(mx, max(s.r, t.r)); vis = max(vis, max(s.g, t.g));
    }
    // (a door, sat back in its frame: round what shows of it, or from the side the frame would leave it with half a line)
    float edge = hlSeen > 0.5 ? clamp(vis - m0.g, 0.0, 1.0) : clamp(mx - m0.r, 0.0, 1.0) * smoothstep(0.0, 0.5, vis);
    if (hlHand > 0.5) edge *= step(0.9999999, texture2D(tDepth, uv).r);
    col = mix(col, hlCol, hlOn * edge);
  }
  col = mix(col, vec3(1.0), flash);
  col *= 1.0 - fade;
  // dither
  col += (fract(r.x * 7.31 + r.y) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const BRIGHT_FS = `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float thr;
uniform vec2 px;
// (this picture is a quarter the size: all sixteen pixels under each of its own count, four by four. It used to look at one spot, so a light
// a pixel or two across was in the glow on one frame and not the next, and its halo blinked)
vec3 b(vec2 uv){ vec3 c = texture2D(t, uv).rgb; float l = max(c.r, max(c.g, c.b)); return c * smoothstep(thr, thr*3.0, l); }
void main(){ gl_FragColor = vec4((b(vUv + px) + b(vUv - px) + b(vUv + vec2(px.x, -px.y)) + b(vUv + vec2(-px.x, px.y))) * 0.25, 1.0); }`;
const BLUR_FS = `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
void main(){ vec3 s = texture2D(t, vUv).rgb*0.227;
 s += texture2D(t, vUv+dir*1.384).rgb*0.316; s += texture2D(t, vUv-dir*1.384).rgb*0.316;
 s += texture2D(t, vUv+dir*3.230).rgb*0.07; s += texture2D(t, vUv-dir*3.230).rgb*0.07;
 gl_FragColor = vec4(s,1.0); }`;

export class Renderer {
  constructor(container) {
    const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    // the final picture is drawn at the screen's own pixels (up to 2x), so the browser never stretches it,
    // and the grain stays one speck per real pixel. The scene itself still renders at render scale
    // on a phone, its own full pixel density (3x on an iPhone), and the 3D drawn at that density too
    // (below): drawn at the screen's point size, a phone's picture was a third of its real sharpness
    const phone = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
    this.density = phone ? Math.min(3, window.devicePixelRatio || 1) : 1;
    r.setPixelRatio(Math.min(phone ? 3 : 2, window.devicePixelRatio || 1));
    softShadows(r); closeUp();
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.autoClear = true;
    container.appendChild(r.domElement);
    this.r = r;
    this.scale = 1;
    // half-float targets where the GPU can render to them (older phones can't)
    const canHalf = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const mk = (w, h, hdr = canHalf) => new THREE.WebGLRenderTarget(w, h, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt = mk(4, 4);
    // (its depth is kept where the outline can read it: how far off each thing in the picture is)
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.bA = mk(2, 2); this.bA.depthBuffer = false;
    // the outline mask: what's under the crosshair, drawn white on black (see highlight.js)
    this.mask = mk(4, 4, false); this.mask.depthBuffer = false;
    this.bB = mk(2, 2); this.bB.depthBuffer = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      tScene: { value: this.rt.texture }, tBloom: { value: this.bA.texture }, time: { value: 0 }, exposure: { value: 1 },
      grain: { value: 0.06 }, vignette: { value: 0.22 }, fade: { value: 0 }, flash: { value: 0 }, aberr: { value: 0.012 },
      bloomAmt: { value: 0.55 }, gamma: { value: 1 }, desat: { value: 0.12 }, warp: { value: 0.03 }, res: { value: new THREE.Vector2() }, redTint: { value: 0 }, frame: { value: 0 }, winded: { value: 0 }, tunnel: { value: 0 }, tpulse: { value: 0 },
      tMask: { value: null }, huddle: { value: 0 }, gasp: { value: 0 }, hlOn: { value: 0 }, hlHand: { value: 0 }, hlSeen: { value: 0 }, tDepth: { value: null }, hlPx: { value: new THREE.Vector2() }, hlCol: { value: new THREE.Color(1.0, 0.93, 0.7) },
    };
    this.uniforms.tDepth.value = this.rt.depthTexture;
    this.finalMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FINAL_FS, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: BRIGHT_FS, uniforms: { t: { value: this.rt.texture }, thr: { value: 0.9 }, px: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: BLUR_FS, uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(tri, this.finalMat);
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene();
    this.qScene.add(this.quad);
    this.bloom = true;
    this.tape = new Tape();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    // a phone that leaves the game and comes back (or turns while it's away) doesn't always say so with a
    // resize: the picture kept the size it had in portrait and filled only part of the screen. These are the
    // ways back in; and render() checks the size against the screen every frame anyway
    const again = () => { this.resize(); setTimeout(() => this.resize(), 60); setTimeout(() => this.resize(), 400); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
    window.addEventListener('pageshow', again);
    window.addEventListener('orientationchange', again);
    window.addEventListener('focus', again);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.resize());
  }
  resize() {
    look(); const { w, h } = view;
    const changed = w !== this.lw || h !== this.lh;
    this.lw = w; this.lh = h;
    // the HUD's scale goes with the screen too (ui.js listens for resize): tell it, once per real change
    if (changed && this.lw0 !== undefined && !this.inResize) { this.inResize = true; try { window.dispatchEvent(new Event('resize')); } finally { this.inResize = false; } }
    this.lw0 = w;
    this.r.setSize(w, h);
    const rw = Math.max(2, Math.floor(w * this.scale * (this.density || 1))), rh = Math.max(2, Math.floor(h * this.scale * (this.density || 1)));
    this.rt.setSize(rw, rh);
    this.mask.setSize(rw, rh);
    this.uniforms.tMask.value = this.mask.texture;
    this.bA.setSize(Math.max(2, rw >> 2), Math.max(2, rh >> 2));
    this.bB.setSize(Math.max(2, rw >> 2), Math.max(2, rh >> 2));
    this.uniforms.res.value.set(w, h);
    if (this.onResize) this.onResize(w, h);
  }
  setScale(s) { this.scale = s; this.resize(); }
  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qScene, this.quadCam);
  }
  render(scene, cam, t) {
    const r = this.r;
    // the drawn picture no longer matches the screen (see the constructor): fit it now
    const cv = r.domElement;
    look(); if (Math.abs(cv.clientWidth - view.w) > 1 || Math.abs(cv.clientHeight - view.h) > 1 || view.w !== this.lw || view.h !== this.lh) this.resize();
    farPx.value = this.rt.height;
    r.setRenderTarget(this.rt);
    r.render(scene, cam);
    // the outline mask (highlight.js), by how far off everything is; then, drawn over the world into the same picture, the hands
    // and what's in them (viewmodel.js), which clear that
    if (this.maskPass) { this.maskPass(r, this.mask); r.setRenderTarget(this.rt); }
    this.uniforms.hlHand.value = this.overlay && this.overlay(r, this.rt) ? 1 : 0;
    if (this.bloom) {
      this.brightMat.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.brightMat, this.bA);
      const bw = this.bA.width, bh = this.bA.height;
      this.blurMat.uniforms.t.value = this.bA.texture; this.blurMat.uniforms.dir.value.set(1 / bw, 0); this.pass(this.blurMat, this.bB);
      this.blurMat.uniforms.t.value = this.bB.texture; this.blurMat.uniforms.dir.value.set(0, 1 / bh); this.pass(this.blurMat, this.bA);
      this.blurMat.uniforms.t.value = this.bA.texture; this.blurMat.uniforms.dir.value.set(2 / bw, 0); this.pass(this.blurMat, this.bB);
      this.blurMat.uniforms.t.value = this.bB.texture; this.blurMat.uniforms.dir.value.set(0, 2 / bh); this.pass(this.blurMat, this.bA);
      this.uniforms.bloomAmt.value = this.bloomAmt ?? 0.55;
    } else this.uniforms.bloomAmt.value = 0;
    this.uniforms.time.value = t;
    this.uniforms.frame.value = (this.uniforms.frame.value + 1) % 16777216;
    if (this.tape.on) this.tape.draw(this, performance.now() / 1000); else { this.tape.done(); this.pass(this.finalMat, null); }
  }
}
