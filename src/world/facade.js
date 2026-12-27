// The tower's skin above the lobby: pale metal wall panels in bands, and long rows of dark office glass between them, on
// the same one-metre grid as the lobby's own glass. It's worked out for each pixel from where it is on the building, so a
// whole side is a handful of flat pieces: no pictures to load, and nothing repeats.
//
//   'facade'      the panels alone: the lobby's columns and outside walls, the roof's edge
//   'facade_win'  a storey of the skin, windows and panels, with an attribute `kind` for each metre of it:
//                 0 windows, 1 panels all the way, 2 windows with nothing hung in them, 3 a column behind dark glass
//   'facade_own'  the panels in the piece's own space, for one that moves
//
// The glass: behind each pane there's a room as deep as it looks (ceiling, dead lights, walls), a blind let down as far as
// whoever left it left it, dust, the odd crack, and the sky in it. The flashlight lights the room through the glass.
import * as THREE from 'three';
import { defineMat } from '../render/materials.js';

const COMMON = /* glsl */`
varying vec3 vFP; varying vec3 vFN; varying float vKind;
float fh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fnz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
// a line w metres wide at distance d from it, never thinner than a pixel (px: metres to a pixel), only fainter
float fline(float d, float w, float px) { float k = max(w, px); return (1.0 - smoothstep(k * 0.5, k * 0.5 + px, d)) * w / k; }

// the panels. s: metres along the wall, h: height, f: which side, px: metres to a pixel
void fClad(float s, float h, float f, vec2 px, inout vec3 c, inout float ro) {
  float L = floor(h / 4.0), y = h - 4.0 * L, row, dy, drip;
  if (h < 3.9) { row = floor(h / 1.3); dy = abs(h - 1.3 * floor(h / 1.3 + 0.5)); drip = 3.9 - h; }
  else if (h >= 12.0) { row = 40.0; dy = 9.0; drip = h > 13.1 ? 18.3 - h : 13.02 - h; }
  else { row = L * 4.0 + (y < 0.85 ? -1.0 : y < 2.55 ? 0.0 : y < 3.7 ? 1.0 : 3.0); dy = min(min(abs(y - 0.85), abs(y - 2.55)), abs(y - 3.7)); drip = y < 0.85 ? 0.85 - y : 4.85 - y; if (y >= 0.85 && y < 2.55) drip = 2.55 - y; }
  float pw = 2.0, u = s / pw, ds = abs(u - floor(u + 0.5)) * pw; vec2 id = vec2(floor(u) + f * 61.0, row);
  float a = fh(id), b = fh(id + 7.3);
  c = vec3(0.158, 0.157, 0.150) * (0.86 + 0.24 * a); ro = 0.62;
  c *= 0.62 + 0.38 * smoothstep(0.15, 0.75, fnz(vec2(s * 0.42 + f * 9.0, h * 0.3)));   // years of weather, in broad patches
  c *= 0.9 + 0.2 * fnz(vec2(s, h) * 9.0);
  // black runs from every ledge above, and from the ends of the mullions
  float run = smoothstep(0.42, 0.85, fnz(vec2(s * 6.5 + f * 31.0, drip * 0.5 + id.y * 3.1))) * exp(-drip * 0.95);
  float m = abs(fract(s + 0.5) - 0.5); run = max(run, exp(-m * 26.0) * exp(-drip * 1.5) * step(0.45, fh(vec2(floor(s + 0.5), id.y * 1.7 + f))));
  c *= 1.0 - 0.62 * run;
  if (b > 0.9) c = mix(c, vec3(0.085, 0.042, 0.02), 0.6 * exp(-drip * 1.2) * smoothstep(0.55, 0.8, fnz(vec2(s * 11.0, drip * 0.8 + a * 9.0)))); // rust off its fixings
  c = mix(c, vec3(0.03, 0.036, 0.022), 0.75 * smoothstep(0.75, 0.0, h) * (0.4 + 0.6 * fnz(vec2(s * 3.0, h * 4.0))));                  // splash and moss at the foot
  // a panel or two has come off up there: the wall behind it, its rails, and what's left of the insulation
  if (h > 4.85 && h < 10.6 && drip < 2.4 && dy < 9.0 && y != 0.0 && (y > 2.55 || y < 0.85) && b < 0.022) {
    float r = fline(abs(fract(s / 0.5) - 0.5) * 0.5, 0.05, px.x); c = mix(vec3(0.026, 0.025, 0.023), vec3(0.06, 0.049, 0.026), smoothstep(0.45, 0.6, fnz(vec2(s * 2.3, h * 1.9)))); c = mix(c, vec3(0.09), r * 0.7); ro = 1.0;
  }
  float j = max(fline(ds, 0.016, px.x), fline(dy, 0.016, px.y)); c *= 1.0 - 0.88 * j;
}
`;

const WINDOW = /* glsl */`
uniform vec3 uMoon;
// what's behind the glass at (s, y) looking along r (along, up, in): how pale it is there, and how far in
vec3 fRoom(float s, float y, vec3 r, vec2 id, out float t) {
  float s0 = floor(s / 6.0) * 6.0 + 1.0, w = 5.0, deep = 3.5 + 3.5 * fh(id * 1.7 + 3.0), top = 2.95;
  float tc = r.y > 0.0 ? (top - y) / r.y : -y / min(r.y, -1e-4), ts = r.x > 0.0 ? (s0 + w - s) / r.x : (s0 - s) / min(r.x, -1e-4), tb = deep / max(r.z, 0.02);
  t = min(tc, min(ts, tb)); vec3 p = vec3(s - s0, y, 0.0) + r * t, c; float g = fh(id + 11.0);
  if (t == tc) {
    if (r.y < 0.0) c = vec3(0.035, 0.036, 0.04);
    else { // a tiled ceiling: tiles gone here and there, and the lights in it, dead
      vec2 q = vec2(p.x, p.z) / 0.6, k = floor(q), e = abs(fract(q) - 0.5); float px = max(fwidth(p.x) + fwidth(p.z), 0.004);
      c = vec3(0.17, 0.165, 0.15) * (0.8 + 0.3 * fh(k + id)); c *= 1.0 - 0.5 * max(fline(0.3 - e.x * 0.6, 0.025, px), fline(0.3 - e.y * 0.6, 0.025, px));
      if (fh(k * 1.3 + id * 5.0) > 0.93) c = vec3(0.006);
      vec2 l = vec2(mod(p.x + 0.55, 2.4), mod(p.z + 0.4, 2.4)); if (l.x < 0.58 && l.y < 1.18) c = vec3(0.30, 0.31, 0.30);
    }
  } else if (t == tb) { c = mix(vec3(0.11, 0.105, 0.095), vec3(0.075, 0.085, 0.09), step(0.5, g)); float dx = abs(p.x - 1.0 - 3.0 * g); if (dx < 0.45 && p.y < 2.1) c = vec3(0.012); }
  else c = vec3(0.095, 0.09, 0.08);
  // what stands by the window: a cabinet, boxes on the sill, a dead plant's worth of shadow
  float z = 0.45, n = fh(vec2(floor(s + r.x / max(r.z, 0.05) * z), id.y * 3.0 + id.x)), yy = y + r.y / max(r.z, 0.05) * z;
  if (n > 0.72 && yy < 0.95 + (n - 0.72) * 3.2) { float v = fract(s + r.x / max(r.z, 0.05) * z); if (v > 0.1 && v < 0.62 + n * 0.3) { c = n > 0.88 ? vec3(0.10, 0.075, 0.045) : vec3(0.05, 0.052, 0.055); t = z / max(r.z, 0.05); } }
  return c;
}
void fGlass(float s, float y, float h, float f, vec3 r, vec2 px, float kind, inout vec3 c, inout float ro, out float shine) {
  float cell = floor(s), u = fract(s), L = floor(h / 4.0), bay = floor(s / 6.0); vec2 pid = vec2(cell + f * 57.0, L), bid = vec2(bay + f * 13.0, L);
  shine = 1.0; ro = 0.07;
  float a = fh(pid + 0.5), b = fh(bid + 4.1);
  if (kind > 2.5) c = vec3(0.010, 0.011, 0.012);
  else {
    float t; c = fRoom(s, y, r, bid, t); c *= 0.62 / (1.0 + 0.05 * t * t) ; // (through the glass twice, and further off)
    if (kind < 0.5) {
      // the blinds: most of a room's hang alike, one or two don't, and some have come down on one side
      float z = 0.09 / max(r.z, 0.1), bs = s + r.x * z, by = y + r.y * z, k = floor(bs) == cell ? 1.0 : 0.0;
      float low = b < 0.3 ? 0.06 : b < 0.72 ? 0.2 + 0.6 * fh(bid + 8.0) : 0.97; low = a < 0.22 ? fract(a * 23.0) : low + (fh(pid + 2.0) - 0.5) * 0.16;
      if (fh(pid + 6.0) > 0.9) low += (u - 0.5) * 0.45;
      if (fh(pid + 9.0) > 0.94) low = 0.0; // (none left)
      float edge = 2.55 - 1.7 * clamp(low, 0.0, 1.0);
      if (by > edge && k > 0.5 && u > 0.035 && u < 0.965) {
        float q = fract(by / 0.05), fade = smoothstep(0.012, 0.035, px.y), sl = mix(0.55 + 0.45 * smoothstep(0.1, 0.35, q) - 0.75 * smoothstep(0.86, 0.97, q), 0.74, fade);
        vec3 bc = mix(vec3(0.20, 0.19, 0.165), vec3(0.15, 0.16, 0.165), step(0.6, fh(bid + 1.0))); bc *= 0.75 + 0.35 * a;
        bc *= (0.9 + 0.14 * fh(vec2(floor(by / 0.05), a * 77.0)) * (1.0 - fade)) * (1.0 - 0.16 * smoothstep(0.35, 0.9, fnz(vec2(bs * 9.0, by * 1.1) + a * 40.0))); c = bc * sl; if (by < edge + 0.03) c = bc * 0.8;
      }
    }
    // cracked, or with a piece out of it
    if (kind < 0.5 && a > 0.955) {
      vec2 o = vec2(0.3 + 0.4 * b, 1.3 + 0.8 * fh(pid + 3.0)), d = vec2(u, y) - o; float an = atan(d.y, d.x), R = length(d), w = an * 11.0 / 6.2832, i = floor(w);
      float bend = (fh(vec2(i, a * 99.0)) - 0.5) * 0.5, l = abs(fract(w + bend * R) - 0.5) * R * 0.571; float ck = fline(l, 0.004, px.x) * step(fh(vec2(i, a * 57.0)) * 0.3, 1.2 - R);
      float hole = 0.10 + 0.09 * fh(vec2(floor(an * 2.4), a * 31.0)); if (a > 0.98 && R < hole) shine = 0.0; else c += vec3(0.16, 0.18, 0.18) * min(1.0, ck * 2.0);
    }
  }
  // dust, thickest at the bottom and in runs
  float dust = 0.012 + 0.03 * smoothstep(1.5, 0.85, y) + 0.03 * smoothstep(0.5, 0.9, fnz(vec2(s * 8.0, y * 0.7 + a * 30.0))) + 0.02 * smoothstep(0.4, 0.8, fnz(vec2(s, y) * 2.3 + f * 5.0));
  if (shine > 0.5) c = mix(c, vec3(0.20, 0.19, 0.17), dust);
  // the frame round it
  float e = min(min(u, 1.0 - u) - 0.022, min(y - 0.85, 2.55 - y) - 0.03); if (e < 0.0) { c = vec3(0.022, 0.023, 0.025); ro = 0.5; shine = 0.0; }
}
vec3 fSky(vec3 R) {
  float tree = 0.10 + 0.05 * fnz(vec2(atan(R.x, R.z) * 40.0, 1.0)) + 0.03 * fnz(vec2(atan(R.x, R.z) * 130.0, 5.0));
  vec3 c = mix(vec3(0.0105, 0.0145, 0.024), vec3(0.0022, 0.003, 0.0075), smoothstep(0.05, 0.75, R.y)); c = mix(vec3(0.0012, 0.0016, 0.0018), c, smoothstep(tree - 0.015, tree + 0.02, R.y));
  float m = max(dot(R, uMoon), 0.0); return c + vec3(0.6, 0.63, 0.66) * (pow(m, 1400.0) * 0.5 + pow(m, 60.0) * 0.012);
}
`;

const MOON = new THREE.Vector3(-0.62, 0.36, -0.7).normalize(); // (the sky's: exterior.js)
function skin(win, own) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMoon = { value: MOON };
    sh.vertexShader = `varying vec3 vFP; varying vec3 vFN; varying float vKind;\n${win ? 'attribute float kind;\n' : ''}` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${own ? 'vFP = position + vec3(0.0, 12.0, 0.0); vFN = normal;' : 'vFP = (modelMatrix * vec4(position, 1.0)).xyz; vFN = mat3(modelMatrix) * normal;'} vKind = ${win ? 'kind' : '1.0'};`);
    sh.fragmentShader = COMMON + (win ? WINDOW : '') + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRo;')
      .replace('#include <map_fragment>', `
        vec3 fN = normalize(vFN), fA = abs(fN); float fRo = 0.62; vec3 fC = vec3(0.12, 0.119, 0.113);
        if (fA.y < 0.7) {
          bool fx = fA.z > fA.x; float s = fx ? vFP.x : vFP.z, h = vFP.y, f = fx ? (fN.z < 0.0 ? 0.0 : 1.0) : (fN.x < 0.0 ? 2.0 : 3.0);
          vec2 px = vec2(fwidth(s), fwidth(h));
          ${win ? `float L = floor(h / 4.0), y = h - 4.0 * L;
          if (abs(vKind - 1.0) > 0.5 && L > 0.5 && y > 0.85 && y < 2.55) {
            vec3 V = normalize(vFP - cameraPosition), r = vec3(fx ? V.x : V.z, V.y, max(-dot(V, fN), 0.02)); float shine;
            fGlass(s, y, h, f, r, px, vKind, fC, fRo, shine);
            vec3 n2 = normalize(fN + (vec3(fh(vec2(floor(s), L + f * 9.0)), fh(vec2(floor(s) + 40.0, L + f * 9.0)), fh(vec2(floor(s) + 80.0, L))) - 0.5) * 0.012); // (no two panes sit quite true)
            totalEmissiveRadiance += shine * (0.09 + 0.91 * pow(1.0 - r.z, 5.0)) * 2.4 * fSky(reflect(V, n2));
          } else fClad(s, h, f, px, fC, fRo);` : 'fClad(s, h, f, px, fC, fRo);'}
        }
        diffuseColor.rgb = fC;`);
  };
  m.customProgramCacheKey = () => 'skin' + (win ? 'W' : '') + (own ? 'O' : '');
  return m;
}
defineMat('facade', () => skin(false, false));
defineMat('facade_win', () => skin(true, false));
defineMat('facade_own', () => skin(false, true));
defineMat('louvre', () => new THREE.MeshStandardMaterial({ color: 0x2b2c2c, roughness: 1, metalness: 0 })); // (dull: polished ones flashed your light back from the gate)
defineMat('louvre_in', () => new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 1, metalness: 0 }));
