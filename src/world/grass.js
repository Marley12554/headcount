// Grass outside: rough tufts on the ground inside the fence, tall dry stands in the garden beds, weeds in the cracks.
// Every blade is a real sliver of three triangles, a clump of them drawn many times over; blades lean away from
// whoever's feet are among them and stand up again behind. Laid out in squares, so what's behind you or far off in the dark costs nothing
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const CHUNK = 6;
// kinds: blades in a clump, their height, how far they lean out, how wide the clump's foot is, how wide a blade
const KINDS = {
  lawn: { n: 20, h: [0.05, 0.2], lean: [0.25, 1.1], foot: 0.17, w: 0.0055, far: 26 },
  bed: { n: 52, h: [0.24, 0.66], lean: [0.12, 0.95], foot: 0.15, w: 0.0065, far: 34 },
};
const TONES = [[0.15, 0.115, 0.06], [0.11, 0.095, 0.042], [0.06, 0.07, 0.024], [0.19, 0.15, 0.085], [0.04, 0.056, 0.018], [0.08, 0.075, 0.03]];

// (thin: every third blade, each nearly twice as wide, for further off)
function clump(kind, seed, thin) {
  const K = KINDS[kind], r = mulberry32(seed), p = [], n = [], c = [], idx = [];
  for (let b = 0; b < K.n; b++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * K.foot, h = K.h[0] + (K.h[1] - K.h[0]) * Math.pow(r(), 1.3), l = K.lean[0] + (K.lean[1] - K.lean[0]) * r();
    const dx = Math.cos(a), dz = Math.sin(a), t = a + (r() - 0.5) * 1.6, ww = K.w * (thin ? 1.8 : 1), wx = -Math.sin(t) * ww, wz = Math.cos(t) * ww;
    const x0 = Math.cos(a + r()) * rr, z0 = Math.sin(a + r()) * rr;
    const m = [x0 + dx * h * l * 0.35, h * 0.62, z0 + dz * h * l * 0.35], e = [x0 + dx * h * l, h * (1 - l * 0.28), z0 + dz * h * l];
    const T = TONES[Math.floor(r() * TONES.length)], s = 0.75 + r() * 0.5, base = p.length / 3;
    if (thin && b % 3) continue;
    const put = (x, y, z, k) => { p.push(x, y, z); n.push(dx * 0.3, 0.9, dz * 0.3); c.push(T[0] * s * k, T[1] * s * k, T[2] * s * k); };
    put(x0 - wx, -0.01, z0 - wz, 0.35); put(x0 + wx, -0.01, z0 + wz, 0.35);
    put(m[0] - wx * 0.8, m[1], m[2] - wz * 0.8, 0.85); put(m[0] + wx * 0.8, m[1], m[2] + wz * 0.8, 0.85);
    put(e[0], e[1], e[2], 1.15);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(group) {
    this.group = group; this.cells = new Map(); this.meshes = []; this.beds = [];
    this.u = { feet: { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }, time: { value: 0 } };
  }
  // a clump at a spot: s its size, shade its own light or dark
  add(kind, x, y, z, s, ry, shade = 1) {
    const k = kind + ':' + Math.floor(x / CHUNK) + ':' + Math.floor(z / CHUNK);
    if (!this.cells.has(k)) this.cells.set(k, { kind, list: [] });
    this.cells.get(k).list.push([x, y, z, s, ry, shade]);
    if (kind === 'bed') this.beds.push([x, z]);
  }
  // are there plants to brush through here?
  thick(x, z) { for (const b of this.beds) if ((b[0] - x) ** 2 + (b[1] - z) ** 2 < 0.13) return true; return false; }
  build() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.gFeet = this.u.feet; sh.uniforms.gTime = this.u.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 gFeet[2];\nuniform float gTime;')
        .replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', `mvPosition = instanceMatrix * mvPosition;
  {
    float gy = instanceMatrix[3].y, up = max(mvPosition.y - gy, 0.0);
    for (int i = 0; i < 2; i++) {
      vec2 d = mvPosition.xz - gFeet[i].xz; float l = length(d);
      float k = (1.0 - smoothstep(0.12, 0.62, l)) * step(abs(gFeet[i].y - gy), 0.6);
      mvPosition.xz += d / max(l, 0.05) * k * min(up, 0.45) * 1.1; mvPosition.y -= k * up * 0.72;
    }
    mvPosition.x += sin(gTime * 1.4 + mvPosition.x * 1.7 + mvPosition.z) * up * up * 0.07;
  }`));
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '') + '\nnormal = normalize(normal + normalize(vViewPosition) * 0.8);'); // light comes through a blade, so none is black from behind
    };
    mat.customProgramCacheKey = () => 'grass';
    this.mat = mat;
    const geos = {}, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    let i = 0;
    for (const { kind, list } of this.cells.values()) {
      const v3 = i++ % 3, g = (geos[kind + v3] ||= clump(kind, 900 + v3 * 17 + kind.length)), far = (geos[kind + v3 + 'far'] ||= clump(kind, 900 + v3 * 17 + kind.length, true));
      const mesh = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(([x, y, z, s, ry, sh], k) => { M.compose(v.set(x, y, z), q.setFromAxisAngle(up, ry), sc.set(s, s, s)); mesh.setMatrixAt(k, M); mesh.setColorAt(k, col.setRGB(sh, sh, sh)); });
      mesh.computeBoundingSphere(); mesh.name = 'grass'; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
      mesh.userData.far = KINDS[kind].far; mesh.userData.lod = [g, far];
      this.meshes.push(mesh); this.group.add(mesh);
    }
    this.cells.clear();
  }
  update(dt, cam, feet) {
    this.u.time.value += dt;
    feet.forEach((p, i) => { const f = this.u.feet.value[i]; if (p) f.set(p.x, p.y, p.z, 0); else f.y = -99; });
    for (const m of this.meshes) { const s = m.boundingSphere; const d = s.center.distanceTo(cam) - s.radius; m.visible = d < m.userData.far; m.geometry = m.userData.lod[d > 7.5 ? 1 : 0]; }
  }
}
