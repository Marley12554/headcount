import * as THREE from 'three';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FINAL_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float time, exposure, grain, vignette, fade, flash, aberr, bloomAmt, gamma, desat, warp, redTint, frame, winded;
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
  col.r = texture2D(tScene, uv + off).r;
  col.g = texture2D(tScene, uv).g;
  col.b = texture2D(tScene, uv - off).b;
  col += texture2D(tBloom, uv).rgb * bloomAmt;
  col *= exposure;
  col = aces(col);
  float l = dot(col, vec3(0.299,0.587,0.114));
  col = mix(col, vec3(l), desat);
  col = pow(col, vec3(1.0/2.2));
  // brightness: a gamma on the dark end only, handed back to the plain picture through the mid-tones, so
  // the setting decides how much you see in the shadows without dimming or washing out everything else
  col = mix(pow(col, vec3(gamma)), col, smoothstep(0.12, 0.6, col));
  // vignette
  float v = smoothstep(0.85, 0.2, length(cc*vec2(1.0, 0.85)) * (1.0+vignette*0.4));
  col *= mix(1.0, v, vignette);
  // winded: the edges darken and close in as stamina runs low (the centre, where you're looking, is left alone)
  float wv = smoothstep(0.95 - winded * 0.4, 0.3 - winded * 0.1, length(cc*vec2(1.0, 0.85)));
  col *= mix(1.0, wv, winded * 0.7);
  // film grain, stronger in darks: one fine, random speck per pixel per frame, the same in all three
  // channels (film grain has no colour), its size bell-shaped like real grain rather than flat
  vec3 r = rnd3();
  float n = (r.x + r.y + r.z) / 3.0 - 0.5;
  float gAmt = grain * 1.37 * (0.6 + 0.9*(1.0-smoothstep(0.0,0.5,l)));
  col += n * gAmt;
  col.r += redTint * 0.08 * (1.0 - l);
  col = mix(col, vec3(1.0), flash);
  col *= 1.0 - fade;
  // dither
  col += (fract(r.x * 7.31 + r.y) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const BRIGHT_FS = `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float thr;
void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(thr, thr*3.0, l), 1.0); }`;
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
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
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
    this.bA = mk(2, 2); this.bA.depthBuffer = false;
    this.bB = mk(2, 2); this.bB.depthBuffer = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      tScene: { value: this.rt.texture }, tBloom: { value: this.bA.texture }, time: { value: 0 }, exposure: { value: 1 },
      grain: { value: 0.06 }, vignette: { value: 0.75 }, fade: { value: 0 }, flash: { value: 0 }, aberr: { value: 0.012 },
      bloomAmt: { value: 0.55 }, gamma: { value: 1 }, desat: { value: 0.12 }, warp: { value: 0.03 }, res: { value: new THREE.Vector2() }, redTint: { value: 0 }, frame: { value: 0 }, winded: { value: 0 },
    };
    this.finalMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FINAL_FS, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: BRIGHT_FS, uniforms: { t: { value: this.rt.texture }, thr: { value: 0.9 } }, depthTest: false, depthWrite: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: BLUR_FS, uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(tri, this.finalMat);
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene();
    this.qScene.add(this.quad);
    this.bloom = true;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.r.setSize(w, h);
    const rw = Math.max(2, Math.floor(w * this.scale)), rh = Math.max(2, Math.floor(h * this.scale));
    this.rt.setSize(rw, rh);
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
    r.setRenderTarget(this.rt);
    r.render(scene, cam);
    if (this.bloom) {
      this.pass(this.brightMat, this.bA);
      const bw = this.bA.width, bh = this.bA.height;
      this.blurMat.uniforms.t.value = this.bA.texture; this.blurMat.uniforms.dir.value.set(1 / bw, 0); this.pass(this.blurMat, this.bB);
      this.blurMat.uniforms.t.value = this.bB.texture; this.blurMat.uniforms.dir.value.set(0, 1 / bh); this.pass(this.blurMat, this.bA);
      this.blurMat.uniforms.t.value = this.bA.texture; this.blurMat.uniforms.dir.value.set(2 / bw, 0); this.pass(this.blurMat, this.bB);
      this.blurMat.uniforms.t.value = this.bB.texture; this.blurMat.uniforms.dir.value.set(0, 2 / bh); this.pass(this.blurMat, this.bA);
      this.uniforms.bloomAmt.value = this.bloomAmt ?? 0.55;
    } else this.uniforms.bloomAmt.value = 0;
    this.uniforms.time.value = t;
    this.uniforms.frame.value = (this.uniforms.frame.value + 1) % 16777216;
    this.pass(this.finalMat, null);
  }
}
