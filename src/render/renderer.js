import * as THREE from 'three';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FINAL_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float time, exposure, grain, vignette, fade, flash, aberr, bloomAmt, gamma, desat, warp, redTint;
uniform vec2 res;
float hash(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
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
  col = pow(col, vec3(gamma));
  // vignette
  float v = smoothstep(0.85, 0.2, length(cc*vec2(1.0, 0.85)) * (1.0+vignette*0.4));
  col *= mix(1.0, v, vignette);
  // film grain, stronger in darks
  float n = hash(gl_FragCoord.xy + fract(time*13.7)*vec2(71.3, 113.9)) - 0.5;
  float n2 = hash(gl_FragCoord.xy*0.5 + fract(time*7.1)*vec2(31.1, 17.9)) - 0.5;
  float gAmt = grain * (0.6 + 0.9*(1.0-smoothstep(0.0,0.5,l)));
  col += (n*0.75+n2*0.25) * gAmt;
  col.r += redTint * 0.08 * (1.0 - l);
  col = mix(col, vec3(1.0), flash);
  col *= 1.0 - fade;
  // dither
  col += (hash(gl_FragCoord.xy*1.31+time) - 0.5) / 255.0;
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
    r.setPixelRatio(1);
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
      bloomAmt: { value: 0.55 }, gamma: { value: 1 }, desat: { value: 0.12 }, warp: { value: 0.03 }, res: { value: new THREE.Vector2() }, redTint: { value: 0 },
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
    this.pass(this.finalMat, null);
  }
}
