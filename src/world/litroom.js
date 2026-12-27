// The one lit window, seen from the grounds: the real room behind it, by its real light.
//
// From outside, no floor above the lobby is drawn, and that room's whole floor is far too much to draw for one window.
// So this takes a copy of just what stands in the room from the floor as it was built (its walls, ceiling and furniture,
// the same surfaces), leaves out everything you couldn't see from the ground, and puts it behind the glass. It's lit
// by its ceiling lights and the lantern on the desk, worked out for each pixel in its own shader: more lights in the scene
// would cost every surface outside. Six draws or so, and only while you're outside with the light still on.
//
// Once a run it goes out as you walk up (G.flag('lampOut'): saved with the other flags). Then the panes are the same dark
// ones as their neighbours, and the lights up there are out for good. (The building has no power by
// then, nor before: nothing says why they were on.)
import * as THREE from 'three';
import { G } from '../game/state.js';
import { EXEC } from './tower.js';
import { OFFICE_LIGHTS } from './officelights.js';

const Y = EXEC * 4, LAMP = [40.62, Y + 0.96, 2.6];
const X0 = 36.45, X1 = 47.2, Z0 = 0.42, Z1 = 8.45, SILL = 0.85;
const WINS = [[39.5, 0.4], [45, 0.4], [47.6, 3.5]]; // the middle of each bay
const NEAR = 24, SEEN = 0.5; // how close (m, along the ground), and how long the window has been in view (s)

const LIT = (sh) => {
  sh.uniforms.uLamp = { value: new THREE.Vector3(...LAMP) }; sh.uniforms.uTop = { value: OFFICE_LIGHTS.map(([x, z]) => new THREE.Vector3(x, Y + 2.86, z)) };
  sh.vertexShader = 'varying vec3 vP; varying vec3 vN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN = normal;');
  sh.fragmentShader = 'uniform vec3 uLamp; uniform vec3 uTop[' + OFFICE_LIGHTS.length + ']; varying vec3 vP; varying vec3 vN;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= texture2D(map, vMapUv, 1.5);\n#endif').replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 nn = normalize(vN), l = uLamp - vP; float d2 = dot(l, l), sum = 5.0 * max(dot(nn, l) / sqrt(d2), 0.0) / (d2 + 0.3);
    for (int i = 0; i < ${OFFICE_LIGHTS.length}; i++) { l = uTop[i] - vP; d2 = dot(l, l); sum += 7.0 * (max(dot(nn, l) / sqrt(d2), 0.0) + 0.04) / (d2 + 0.12); }
    // what comes back up off the floor and the walls: least in the corners
    vec2 e = min(vP.xz - vec2(36.6, 0.5), vec2(47.4, 8.4) - vP.xz); float room = smoothstep(-0.6, 2.4, e.x) * smoothstep(-0.9, 2.4, e.y);
    sum += (nn.y < -0.5 ? 1.5 : 1.0) * mix(0.35, 1.0, room);
    // (it's all dark wood in there: seen from the road at night, your eyes would be set for the light, not the wood)
    diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.62)) * vec3(1.0, 0.82, 0.57) * sum * 1.7; }`);
};

// floor: the built floor. Call once, after it's finished
export function buildLitRoom(ext, floor) {
  const sets = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  floor.group.updateMatrixWorld(true);
  floor.group.traverse((o) => {
    const m = o.material; if (!o.isMesh || o.isInstancedMesh || Array.isArray(m) || !o.geometry.attributes.position) return;
    // (not the panes, nor what hangs on them: the glass here is its own. Nor papers and screens, which lie flat or face away)
    const lantern = m.name === 'lantern', opal = m.name === 'opal_dead'; if ((m.transparent && !lantern && !/^bottle/.test(m.name)) || m.name === 'facade' || (!m.name && !m.map)) return;
    const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, N = g.index ? g.index.count : p.count;
    nm.getNormalMatrix(o.matrixWorld);
    const z0 = m.name === 'frame' ? 0.3 : Z0, x1 = m.name === 'frame' ? 47.7 : X1; // (the mullions stand in the opening itself)
    for (let i = 0; i < N; i += 3) {
      let poly = [0, 1, 2].map((k) => {
        const e = g.index ? g.index.getX(i + k) : i + k; v.fromBufferAttribute(p, e).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(q, e).applyMatrix3(nm).normalize();
        return [v.x, v.y, v.z, n.x, n.y, n.z, u ? u.getX(e) : 0, u ? u.getY(e) : 0];
      });
      if (!m.name && (poly[0][1] + poly[1][1] + poly[2][1]) / 3 < Y + 1.2) continue;
      // cut to the room: a wall or a ceiling can be one piece running on past it
      for (const [ax, sg, at] of [[0, 1, X0], [0, -1, x1], [2, 1, z0], [2, -1, Z1], [1, 1, Y + SILL], [1, -1, Y + 3.02]]) {
        const out = []; poly.forEach((A, k) => { const B = poly[(k + 1) % poly.length], da = (A[ax] - at) * sg, db = (B[ax] - at) * sg; if (da >= 0) out.push(A); if (da >= 0 !== db >= 0) out.push(A.map((x, w) => x + (B[w] - x) * da / (da - db))); });
        poly = out; if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      const key = lantern || opal ? 'lamp' : m.map || 'plain'; let s = sets.get(key); if (!s) sets.set(key, s = { p: [], n: [], u: [], c: [] });
      const c = opal ? new THREE.Color(6, 4.7, 3) : lantern ? new THREE.Color(5, 2.9, 1.2) : m.name ? m.color : new THREE.Color(0.12, 0.12, 0.12); // (a picture on the wall: behind glass, and duller than bare paper)
      for (let k = 1; k < poly.length - 1; k++) for (const P of [poly[0], poly[k], poly[k + 1]]) { s.p.push(P[0], P[1], P[2]); s.n.push(P[3], P[4], P[5]); s.u.push(P[6], P[7]); s.c.push(c.r, c.g, c.b); }
    }
  });
  const grp = new THREE.Group(); grp.name = 'litroom';
  for (const [key, s] of sets) {
    const g = new THREE.BufferGeometry();
    for (const [k, d, w] of [['position', s.p, 3], ['normal', s.n, 3], ['uv', s.u, 2], ['color', s.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, w));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, map: key.isTexture ? key : null });
    if (key !== 'lamp') { m.onBeforeCompile = LIT; m.customProgramCacheKey = () => 'litroom'; }
    grp.add(new THREE.Mesh(g, m));
  }
  // beyond its doorway and corners: dark, not the sky
  const box = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 0.3, 3.2, Z1 - Z0 + 0.6), new THREE.MeshBasicMaterial({ color: 0x050403, side: THREE.BackSide }));
  box.geometry.deleteAttribute('uv'); { const ix = box.geometry.index, k = []; for (let i = 0; i < ix.count; i++) if (i < 30) k.push(ix.getX(i)); box.geometry.setIndex(k); } // (no side toward you)
  box.position.set((X0 + X1) / 2, Y + 1.5, (Z0 + Z1) / 2 + 0.3); grp.add(box);
  // the panes: clear glass with the same dull shine as the dark ones (two bays on the front, and round the corner)
  const P = [], N = [], ix = []; for (const [x, z, xx, zz] of [[42, 0.385, 37, 0.385], [47, 0.385, 43, 0.385], [47.615, 6, 47.615, 1], [47.615, 8, 47.615, 7]]) {
    const k = P.length / 3; P.push(x, Y + SILL, z, xx, Y + SILL, zz, xx, Y + 2.55, zz, x, Y + 2.55, z); for (let i = 0; i < 4; i++) N.push(x > 47.5 ? 1 : 0, 0, x > 47.5 ? 0 : -1); ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); pg.setIndex(ix);
  grp.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false })));
  ext.shell.add(grp); ext.room = grp;
}

export const lampLit = () => !G.flag('lampOut');

// it goes out once you're near enough to have seen it happen: the window has to be on your screen for a moment first. If
// you never look, it's out by the time you're indoors
const v = new THREE.Vector3(); let seen = 0;
export function lampTick(dt) {
  if (!lampLit()) return;
  const p = G.player, z = p.zone; if (!z) return;
  if (z.kind !== 'outside') { G.setFlag('lampOut'); return; }
  let view = false;
  for (const [x, zz] of WINS) {
    if (Math.hypot(x - p.pos.x, zz - p.pos.z) > NEAR || (zz < 1 ? p.pos.z > -1 : p.pos.x < 49)) continue; // (that face of the building is toward you)
    v.set(x, Y + 1.7, zz).project(G.cam); if (v.z < 1 && Math.abs(v.x) < 0.82 && Math.abs(v.y) < 0.86) view = true;
  }
  seen = view ? seen + dt : 0; if (seen >= SEEN) { seen = 0; G.setFlag('lampOut'); }
}
