// Accumulates primitive geometries per material and merges them into a few meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from '../render/materials.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

const boxCache = new Map();
function unitBox() { if (!boxCache.has('b')) boxCache.set('b', new THREE.BoxGeometry(1, 1, 1)); return boxCache.get('b'); }

export class Builder {
  static trace = (typeof location !== 'undefined' && /[?&]trace\b/.test(location.search)) ? [] : null;
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.noShadow = new Set(); }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    const m = new THREE.Matrix4().compose(_p, _q, _s);
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  add(mat, geo, m = null) {
    const g = geo.index ? geo.clone() : geo.clone();
    const mm = this.top.clone();
    if (m) mm.multiply(m);
    g.applyMatrix4(mm);
    if (!g.attributes.uv) { const n = g.attributes.position.count; g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); }
    const g2 = g.index ? g : g;
    let arr = this.parts.get(mat);
    if (!arr) { arr = []; this.parts.set(mat, arr); }
    // strip extra attributes to keep merge compatible
    for (const k of Object.keys(g2.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g2.deleteAttribute(k);
    arr.push(g2.index ? g2 : g2);
    if (Builder.trace) {
      // debug (?trace): remember where every piece came from, so an audit hit can be traced to its source
      g2.computeBoundingBox(); const bb = g2.boundingBox;
      const st = (new Error().stack || '').split('\n').slice(2, 9).map((l) => (l.trim().split(' ')[1] || '?')).filter((n) => !n.startsWith('Builder.')).slice(0, 4).join(' < ');
      globalThis.__BUILD_TRACE = Builder.trace;
      Builder.trace.push([typeof mat === 'string' ? mat : (mat.name || mat.type), bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z, st]);
    }
    return this;
  }
  // box centered at x, bottom at y (y = bottom), size w(x), h(y), d(z)
  box(mat, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, uvScale = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y + h / 2, z); _s.set(w, h, d);
    _m.compose(_p, _q, _s);
    let geo = unitBox();
    if (uvScale) {
      geo = new THREE.BoxGeometry(1, 1, 1);
      const uv = geo.attributes.uv, n = geo.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
        const sx = nx > 0.5 ? d : w, sy = ny > 0.5 ? d : h;
        uv.setXY(i, uv.getX(i) * sx * uvScale, uv.getY(i) * sy * uvScale);
      }
    }
    return this.add(mat, geo, _m.clone());
  }
  cyl(mat, x, y, z, rt, rb, h, seg = 12, rx = 0, ry = 0, rz = 0) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    return this.add(mat, geo, _m.clone());
  }
  // cylinder between two points
  pipe(mat, a, b, r, seg = 8) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const dir = vb.clone().sub(va).normalize();
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    _m.compose(mid, _q, _s.set(1, 1, 1));
    return this.add(mat, geo, _m.clone());
  }
  sphere(mat, x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 10) {
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.75 | 0));
    _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz));
    return this.add(mat, geo, _m.clone());
  }
  plane(mat, x, y, z, w, h, ry = 0, rx = 0, rz = 0) {
    const geo = new THREE.PlaneGeometry(w, h);
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    return this.add(mat, geo, _m.clone());
  }
  // horizontal rectangle with UVs in meters (for floor materials)
  flat(mat, x0, z0, x1, z1, y, up = true) {
    const geo = new THREE.BufferGeometry();
    const p = up ? [x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0] : [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1];
    const u = up ? [x0, -z1, x1, -z1, x1, -z0, x0, -z0] : [x0, z0, x1, z0, x1, z1, x0, z1];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    return this.add(mat, geo, null);
  }
  geo(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    return this.add(mat, geo, _m.clone());
  }
  finish(group, { shadow = true } = {}) {
    for (const [mat, arr] of this.parts) {
      if (!arr.length) continue;
      const norm = arr.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(norm, false);
      if (!merged) { console.warn('merge failed', mat); continue; }
      const material = typeof mat === 'string' ? M(mat) : mat;
      const mesh = new THREE.Mesh(merged, material);
      const isEm = typeof mat === 'string' && (mat.startsWith('em_') || mat.startsWith('led') || mat === 'glass' || mat === 'glass_int' || mat === 'plastic');
      mesh.castShadow = shadow && !isEm && !material.transparent;
      mesh.receiveShadow = !isEm;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
