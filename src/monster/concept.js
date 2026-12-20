// CONCEPT (branch concept/monster-look): the monster's look, built to sit in the building like something that
// was pasted into the picture. Not wired into the game.
//  - Geometry: a dense sculpted head (~40k vertices) with real cavities for the sockets and the mouth.
//  - Shading: its own shader. Fine wrinkles, pores and blotching come from 3D noise per pixel, so it carries
//    far more surface detail than the walls around it. It is lit for the camera (a fixed key light in view
//    space, a little wet specular, a rim), not by the room, and no fog softens it. Brightness falls away from
//    the face, so the body sinks into the dark and the face is what you see.
//  - Eyes: huge black voids; a tiny bright ring hangs in each, too small for it, and drifts to follow you.
import * as THREE from 'three';

const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);} vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
// surface relief: creases that run mostly across, lumps, and pores
float relief(vec3 p){
  // thin creases that run across (stretched noise, only its zero crossings), a few finer ones, slow lumps, faint pores
  float c1 = 1.0 - smoothstep(0.0, 0.09, abs(snoise(p * vec3(9.0, 70.0, 9.0) + vec3(0.0, snoise(p * 5.0) * 1.4, 0.0))));
  float c2 = 1.0 - smoothstep(0.0, 0.06, abs(snoise(p * vec3(40.0, 190.0, 40.0) + 7.0)));
  float lumps = snoise(p * 11.0) * 0.6 + snoise(p * 24.0) * 0.3;
  float pores = snoise(p * 260.0) * 0.03;
  return -c1 * 0.35 - c2 * 0.1 + lumps * 0.3 + pores;
}`;

const VERT = /* glsl */`
attribute float aVoid;
varying vec3 vObj; varying vec3 vNObj; varying vec3 vView; varying vec3 vWorld; varying float vVoid;
void main(){
  vObj = position; vNObj = normal; vVoid = aVoid;
  vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
  vec4 mv = viewMatrix * w; vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform mat4 modelMatrix;
uniform vec3 uTint; uniform float uSpec; uniform float uBump; uniform vec3 uFocus; uniform float uFall; uniform float uDetail;
varying vec3 vObj; varying vec3 vNObj; varying vec3 vView; varying vec3 vWorld; varying float vVoid;
${NOISE}
void main(){
  vec3 p = vObj * uDetail;
  float fp = length(fwidth(p)), lod = clamp(1.0 - fp * 180.0, 0.15, 1.0); // calm the fine relief where a pixel covers it
  float e = 0.0009, h = relief(p);
  vec3 g = vec3(relief(p + vec3(e,0,0)) - h, relief(p + vec3(0,e,0)) - h, relief(p + vec3(0,0,e)) - h) / e;
  vec3 n = normalize(vNObj);
  n = normalize(n - uBump * lod * (g - dot(g, n) * n));
  vec3 N = normalize(mat3(viewMatrix) * normalize(mat3(modelMatrix) * n));
  vec3 V = normalize(-vView);
  if (dot(N, V) < 0.0) N = -N;
  // its own light, fixed to the viewer: high, from the front, a little to the left
  vec3 K = normalize(vec3(-0.28, 0.8, 0.52));
  float d = dot(N, K), diff = clamp(d * 0.75 + 0.25, 0.0, 1.0); diff *= diff;
  vec3 Hh = normalize(K + V); float spec = pow(max(dot(N, Hh), 0.0), 64.0) * uSpec;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.18;
  // dead, blotched skin: grey-green bruising and darker crevices
  float blot = snoise(vObj * 5.0) * 0.5 + 0.5, crev = smoothstep(-0.45, 0.1, h);
  vec3 base = uTint * mix(vec3(1.0), vec3(0.8, 0.83, 0.76), blot * 0.35) * mix(0.45, 1.0, crev);
  vec3 col = base * (0.04 + diff) + vec3(spec) + base * rim;
  // the cavities go to nothing
  col *= 1.0 - smoothstep(0.18, 0.62, vVoid);
  // light falls away from the face, so the rest sinks into the dark
  float dd = distance(vWorld, uFocus) / uFall; col *= mix(0.12, 1.0, exp(-dd * dd));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const skinMat = (tint, o = {}) => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: FRAG,
  uniforms: { uTint: { value: new THREE.Color(...tint) }, uSpec: { value: o.spec ?? 0.22 }, uBump: { value: o.bump ?? 0.0016 },
    uFocus: { value: new THREE.Vector3() }, uFall: { value: o.fall ?? 0.75 }, uDetail: { value: o.detail ?? 1 } },
});

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// eye sockets and the mouth, in the unit-sphere direction space of the head (x right as you face it, y up)
const EYES = [{ x: -0.37, y: 0.15, rx: 0.27, ry: 0.21, R: 0.0042 }, { x: 0.39, y: 0.1, rx: 0.29, ry: 0.23, R: 0.0048 }];
const MOUTH = { x: 0.04, y: -0.5, rx: 0.52, ry: 0.33 };
function headPoint(x, y, z, cav = true) {
  let s = 1, v = 0;
  const front = sm(-0.1, 0.5, z);
  if (cav) {
    for (const e of EYES) {
      const k = Math.hypot((x - e.x) / e.rx, (y - e.y) / e.ry);
      s -= 0.5 * (1 - sm(0.4, 1.0, k)) * front; v = Math.max(v, (1 - sm(0.55, 0.98, k)) * front);
      // the brow hangs over each socket like a shelf
      s += 0.07 * Math.exp(-(((x - e.x) / 0.26) ** 2) - (((y - e.y - 0.2) / 0.07) ** 2)) * front;
    }
    const bend = 0.22 * ((x - MOUTH.x) / MOUTH.rx) ** 2 + 0.05 * (x - MOUTH.x) / MOUTH.rx; // corners pulled up, one more
    const km = Math.hypot((x - MOUTH.x) / MOUTH.rx, (y - MOUTH.y - bend) / MOUTH.ry);
    s -= 0.62 * (1 - sm(0.55, 1.0, km)) * front; v = Math.max(v, (1 - sm(0.62, 0.98, km)) * front);
    s += 0.035 * Math.exp(-(((km - 1.03) / 0.07) ** 2)) * front; // lips: a tight rim, pulled back
    // two pits where a nose should be
    for (const sx of [-1, 1]) { const kn = Math.hypot((x - 0.03 - sx * 0.07) / 0.035, (y + 0.22) / 0.05); s -= 0.09 * (1 - sm(0.3, 1, kn)) * front; v = Math.max(v, (1 - sm(0.2, 0.9, kn)) * front * 0.9); }
  }
  // cheekbones stand out, the cheeks under them fall in
  const side = sm(0.25, 0.75, Math.abs(x));
  s += 0.09 * Math.exp(-(((y + 0.12) / 0.1) ** 2)) * side * front;
  s -= 0.06 * Math.exp(-(((y + 0.38) / 0.13) ** 2)) * side * front;
  let px = x * 0.082 * s, py = y * (y > 0 ? 0.118 : 0.15) * s, pz = z * 0.108 * s;
  if (py < 0) py *= 1.5; // the face runs on far too long below the eyes
  const down = Math.max(0, -y);
  px *= 1 - 0.3 * down ** 1.5; pz *= 1 - 0.12 * down ** 2;
  px *= 1 - 0.13 * sm(0.15, 0.6, y) * sm(-0.3, 0.5, z); // pinched temples
  return [new THREE.Vector3(px, py, pz), v];
}

export class Concept {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'concept';
    const g = this.group, J = (x, y, z) => new THREE.Vector3(x, y, z);
    const face = skinMat([0.5, 0.48, 0.41], { spec: 0.5, bump: 0.0011, fall: 0.3 });
    const body = skinMat([0.34, 0.33, 0.29], { spec: 0.25, bump: 0.0009, fall: 0.3 });
    const toothM = skinMat([0.6, 0.56, 0.44], { spec: 0.45, bump: 0.0004, fall: 0.55, detail: 2 });
    this.mats = [face, body, toothM];
    const seg = (a, b, r, r2 = r, m = body) => {
      const len = a.distanceTo(b);
      const j = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 20, 14), m); j.position.copy(a); g.add(j);
      const me = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 20, 6), m);
      me.position.copy(a).add(b).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(J(0, 1, 0), b.clone().sub(a).normalize()); g.add(me); return me;
    };
    const blob = (p, s, m = body, parent = g) => { const me = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), m); me.position.copy(p); me.scale.copy(s); parent.add(me); return me; };
    // ---------------- body: thin, wrong at the joints, one shoulder low ----------------
    for (const [sx, kz] of [[1, -0.05], [-1, -0.025]]) {
      const hip = J(0.085 * sx, 1.24, 0), knee = J(0.1 * sx, 0.66, kz), ankle = J(0.095 * sx, 0.06, 0.01);
      seg(hip, knee, 0.064, 0.04); seg(knee, ankle, 0.043, 0.028); blob(J(0.1 * sx, 0.035, 0.08), J(0.035, 0.03, 0.12));
    }
    blob(J(0, 1.24, 0), J(0.155, 0.1, 0.095)); blob(J(0, 1.38, 0.005), J(0.12, 0.13, 0.075)); blob(J(0, 1.56, 0.01), J(0.15, 0.15, 0.085));
    const shL = J(0.2, 1.71, 0), shR = J(-0.185, 1.635, 0.015);
    blob(J(0.01, 1.67, 0), J(0.2, 0.05, 0.07)); 
    for (const [s, e, w] of [[shL, J(0.29, 1.2, -0.07), J(0.27, 0.66, 0.05)], [shR, J(-0.27, 1.13, 0.05), J(-0.29, 0.6, -0.03)]]) {
      seg(s, e, 0.046, 0.032); seg(e, w, 0.033, 0.024);
      const pe = w.clone().add(J(0, -0.1, 0.005)); seg(w, pe, 0.026, 0.03);
      for (let f = 0; f < 4; f++) { const off = (f - 1.5) * 0.014; seg(pe.clone().add(J(off, 0, 0)), pe.clone().add(J(off * 1.4, -0.17 - (f === 1 || f === 2 ? 0.035 : 0), 0.012 * f)), 0.0078, 0.005); }
    }
    seg(J(0, 1.7, 0), J(0.035, 2.02, 0.03), 0.046, 0.034);
    // ---------------- head ----------------
    const H = this.head = new THREE.Group();
    H.position.set(0.05, 2.13, 0.06); H.rotation.set(0.05, 0, -0.26); g.add(H);
    const geo = new THREE.SphereGeometry(1, 260, 200), pos = geo.attributes.position, vo = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const [p, v] = headPoint(pos.getX(i), pos.getY(i), pos.getZ(i)); pos.setXYZ(i, p.x, p.y, p.z); vo[i] = v; }
    geo.setAttribute('aVoid', new THREE.BufferAttribute(vo, 1)); geo.computeVertexNormals();
    H.add(new THREE.Mesh(geo, face));
    const dirOf = (x, y) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)));
    const at = (x, y, cav = true) => { const d = dirOf(x, y); return headPoint(d.x, d.y, d.z, cav)[0]; };
    // teeth: long, thin, uneven, crowding the rim and pointing into the dark; a few in a second row
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tg = new THREE.ConeGeometry(1, 1, 7, 1); tg.translate(0, -0.5, 0); // tip at -y
    const mouthDeep = at(MOUTH.x, MOUTH.y), mouthMid = at(MOUTH.x, MOUTH.y, false);
    for (const [from, to, n, dir] of [[0.1, 0.9, 24, -1], [1.12, 1.88, 20, 1]]) {
      const second = Math.abs(dir) > 1;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (from + (to - from) * (i + 0.2 + rnd() * 0.6) / n), k = dir > 0 ? 0.9 : 0.96;
        if (rnd() < 0.1) continue; // gaps
        const cx = Math.cos(a) * k, rim = at(MOUTH.x + cx * MOUTH.rx, MOUTH.y + 0.22 * cx * cx + 0.05 * cx + Math.sin(a) * MOUTH.ry * k);
        const mid = Math.sin(Math.PI * (i + 0.5) / n); // long in the middle, short toward the corners
        const len = (0.01 + rnd() * 0.012 + 0.03 * mid) * (dir < 0 ? 1 : 0.6), r = 0.0024 + rnd() * 0.0012 + 0.0016 * mid;
        const toward = J(0, Math.sign(dir), 0).multiplyScalar(1.0).add(mouthDeep.clone().sub(rim).normalize().multiplyScalar(0.35)).add(J((rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.1)).normalize();
        const t = new THREE.Mesh(tg, toothM); t.scale.set(r, len, r * 0.8);
        t.position.copy(rim); t.quaternion.setFromUnitVectors(J(0, -1, 0), toward); H.add(t);
      }
    }
    // eyes: tiny rings hanging in the voids
    const ringM = new THREE.MeshBasicMaterial({ color: 0xfbf8ee, toneMapped: false, side: THREE.DoubleSide, fog: false });
    this.eyes = [];
    for (const e of EYES) {
      const deep = at(e.x, e.y), mouthOfIt = at(e.x, e.y, false);
      const pivot = new THREE.Group(); pivot.position.copy(deep.clone().lerp(mouthOfIt, 0.45)); H.add(pivot);
      const m = new THREE.Mesh(new THREE.RingGeometry(e.R * 0.58, e.R, 32), ringM); pivot.add(m);
      this.eyes.push({ pivot, m, range: 0.006 });
    }
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
  }
  pose({ lean = 0, roll = -0.26, yaw = 0, pitch = 0.05 } = {}) { this.group.rotation.z = lean; this.head.rotation.set(pitch, yaw, roll); }
  grip() { return new THREE.Group(); }
  track(world) {
    this.group.updateMatrixWorld(true);
    const f = new THREE.Vector3(); this.head.getWorldPosition(f); f.y -= 0.02;
    for (const m of this.mats) m.uniforms.uFocus.value.copy(f);
    for (const e of this.eyes) {
      const local = e.pivot.worldToLocal(world.clone()).normalize();
      e.m.position.set(local.x * e.range * 1.8, local.y * e.range * 1.8, 0).clampLength(0, e.range); e.m.position.z = 0.001;
      e.m.lookAt(world);
    }
  }
}
