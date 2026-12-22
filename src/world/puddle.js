// A puddle: an irregular, soft-edged patch of standing water with a darker damp ring of wet floor round it,
// never a sharp-edged rectangle or ellipse. The outline is a wobbly closed curve (a few low harmonics, fixed by
// the seed) roughened with noise; the water fades out over its last few centimetres and the damp ring fades
// out further on. at(x, z) answers what the floor is there, the same shape the eye sees, for the footsteps.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { cnv, fbm, tex } from '../render/textures.js';
import { M } from '../render/materials.js';

const S = 256, EXT = 1.45; // the texture covers [-EXT, EXT] of the puddle's own unit radius, room for the damp ring
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// the outline: a radius for every direction, around 1
function outline(seed) {
  const r = mulberry32(seed * 7919 + 13), H = [];
  for (let k = 2; k <= 6; k++) H.push([k, (0.05 + r() * 0.09) / Math.sqrt(k - 1), r() * Math.PI * 2]);
  let mx = 1;
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; let v = 1; for (const [k, amp, ph] of H) v += amp * Math.cos(k * a + ph); mx = Math.max(mx, v); }
  return (a) => { let v = 1; for (const [k, amp, ph] of H) v += amp * Math.cos(k * a + ph); return v / mx; };
}

// x, y, z: centre (y: the floor under it); rx, rz: half sizes; rot: turn about y; seed: its shape
export function makePuddle(group, { x, y, z, rx, rz, rot = 0, seed = 1, satellites = 2, depthOrder = 0 }) {
  const R = outline(seed), rnd = mulberry32(seed * 31 + 5);
  // a couple of small splash patches off the main one, inside the ring
  const sats = [];
  for (let i = 0; i < satellites; i++) { const a = rnd() * Math.PI * 2, d = 0.88 + rnd() * 0.14; sats.push([Math.cos(a) * d * R(a), Math.sin(a) * d * R(a), 0.12 + rnd() * 0.14]); }
  // how far out a point is, in units of the edge: under 1 is water
  const rho = (u, v) => {
    let q = Math.hypot(u, v) / R(Math.atan2(v, u));
    // (a splash lobe's edge fades over the same width as the main edge, so it runs into it rather than sitting
    // beside it as a hard dark spot)
    for (const [su, sv, sr] of sats) { const qs = 1 + (Math.hypot(u - su, v - sv) - sr) * 1.6; const h = Math.max(0.3 - Math.abs(q - qs), 0) / 0.3; q = Math.min(q, qs) - h * h * 0.075; }
    return q;
  };
  const N = fbm(S, S, 6, 4, seed * 17 + 3, 0.55);
  const cw = cnv(S, S), ch = cnv(S, S), dw = cw.getContext('2d').createImageData(S, S), dh = ch.getContext('2d').createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = ((i + 0.5) / S * 2 - 1) * EXT, v = ((j + 0.5) / S * 2 - 1) * EXT, n = N[j * S + i] - 0.5;
    const q = rho(u, v) + n * 0.2;
    // the water: full in the middle, thinning over its last stretch (a film at the edge, no hard line)
    const w = (1 - smooth(0.7, 1.02, q)) * (0.82 + 0.18 * (1 - smooth(0.2, 0.75, q)));
    // the damp floor round it: darkest at the water's edge, gone by about a third further out, blotchy
    const h = (1 - smooth(0.95, 1.38 + n * 0.3, q)) * (0.75 + n * 0.5);
    const k = (j * S + i) * 4;
    dw.data[k] = dw.data[k + 1] = dw.data[k + 2] = Math.round(255 * w); dw.data[k + 3] = 255;
    dh.data[k] = dh.data[k + 1] = dh.data[k + 2] = Math.round(255 * Math.max(0, Math.min(1, h))); dh.data[k + 3] = 255;
  }
  cw.getContext('2d').putImageData(dw, 0, 0); ch.getContext('2d').putImageData(dh, 0, 0);
  const aw = tex(cw, { srgb: false, wrap: false }), ah = tex(ch, { srgb: false, wrap: false });
  const wn = M('water').normalMap;
  const water = new THREE.MeshStandardMaterial({ color: 0x0f1213, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.9, alphaMap: aw, depthWrite: false, normalMap: wn, normalScale: new THREE.Vector2(0.06, 0.06), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const damp = new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.78, alphaMap: ah, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  water.name = 'puddle'; damp.name = 'puddle_damp';
  const geo = new THREE.PlaneGeometry(2 * EXT * rx, 2 * EXT * rz);
  const mh = new THREE.Mesh(geo, damp), mw = new THREE.Mesh(geo, water);
  for (const [m, dy, o] of [[mh, 0.003, 1], [mw, 0.005, 2]]) {
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, y + dy, z); m.renderOrder = depthOrder + o; m.receiveShadow = true;
    group.add(m);
  }
  const c = Math.cos(rot), s = Math.sin(rot);
  return {
    x, z, rx, rz, water: mw, damp: mh,
    // what the floor is at a world point: 'puddle' in the water, 'wet' on the damp ring, null outside
    at(px, pz) {
      const dx = px - x, dz = pz - z;
      // the plane is turned by rot about y; its local x is world (c, -s), local "v" (texture down) is world z turned
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > EXT * rx || Math.abs(lz) > EXT * rz) return null;
      const q = rho(lx / rx, lz / rz);
      return q < 0.92 ? 'puddle' : q < 1.25 ? 'wet' : null;
    },
  };
}
