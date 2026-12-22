// Breaking up tiling. Every wall, floor and ceiling texture is one small square painted once and repeated, so its
// stains and grime come back in a grid you can see across a room. Two fixes, in the shader:
//  - grid textures (tiles, ceiling panels, stone, pavers): each repeat of the square is shifted by a random whole
//    number of tiles, so the grout still lines up but the dirt on each tile is somewhere else (one texture read)
//  - everything else (paint, concrete, drywall, asphalt): two reads at different random offsets, cross-faded by a
//    slow noise across the world, so no two stretches of wall look the same (after Inigo Quilez)
// and on top of both, a large, slow grime laid over in world space, two noises at unrelated scales, so the dirt
// doesn't follow the texture's grid at all.
import * as THREE from 'three';
import { fbm, cnv, tex } from './textures.js';

let NOISE = null;
function noiseTex() {
  if (NOISE) return NOISE;
  const w = 256, h = 256, n = fbm(w, h, 4, 5, 9173), c = cnv(w, h), ctx = c.getContext('2d'), im = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = Math.round(n[i] * 255); im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  ctx.putImageData(im, 0, 0);
  NOISE = tex(c, { srgb: false });
  return NOISE;
}

const HEAD = `
uniform sampler2D atNoise;
varying vec3 vAtW;
varying vec3 vAtN;
float atNz(vec2 p) { return texture(atNoise, p).r; }
// the surface's own plane in the world: floors and ceilings by x,z, walls by their run and height
vec2 atPlane() { vec3 a = abs(vAtN); return (a.y > a.x && a.y > a.z) ? vAtW.xz : (a.x > a.z ? vAtW.zy : vAtW.xy); }
vec2 atHash(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 atRead(sampler2D t, vec2 uv) {
#if defined(AT_GRID)
  return textureGrad(t, uv + floor(atHash(floor(uv)) * AT_GRID) / AT_GRID, dFdx(uv), dFdy(uv));
#elif defined(AT_BLEND)
  float l = atNz(atPlane() * 0.09 + 0.31) * 9.0, f = fract(l), ia = floor(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
#ifdef AT_UONLY
  oa.y = 0.0; ob.y = 0.0;
#endif
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec4 a = textureGrad(t, uv + oa, dx, dy), b = textureGrad(t, uv + ob, dx, dy);
  vec3 d = a.rgb - b.rgb;
  return mix(a, b, smoothstep(0.2, 0.8, f - 0.1 * (d.r + d.g + d.b)));
#else
  return texture(t, uv);
#endif
}
`;

const MACRO = `
{
  vec2 p = atPlane();
  float n1 = atNz(p * 0.067 + vec2(0.37, 0.11)), n2 = atNz(vec2(p.y, -p.x) * 0.181 + vec2(0.71, 0.29));
  float g = (n1 - 0.5) * 1.3 + (n2 - 0.5) * 0.7;
  // darker and a little browner where it's dirty, a touch lighter where it's been wiped
  vec3 dirt = mix(vec3(1.0), vec3(0.78, 0.72, 0.62), clamp(-g * 1.6, 0.0, 1.0) * AT_MACRO * 2.0);
  diffuseColor.rgb *= dirt * clamp(1.0 + g * AT_MACRO, 0.45, 1.25);
}
`;

// mode: { grid: [nu, nv] } shuffles whole tiles; { blend: true } cross-fades two offset reads (uOnly keeps a wall's
// top and bottom where they are); macro: how strong the world-space grime is (0 for none)
const ALL = [];
// for comparing (tools only): every patched surface back to its plain repeat, or on again
export function setAntiTile(on) {
  for (const m of ALL) { m.onBeforeCompile = on ? m.userData.atOn : m.userData.atOff; m.customProgramCacheKey = on ? m.userData.atKey : () => ''; m.needsUpdate = true; }
}
export function antiTile(m, { grid = null, blend = false, uOnly = false, macro = 0.25 } = {}) {
  if (!m || !m.map || m.userData.antiTile) return m;
  m.userData.antiTile = true;
  const N = noiseTex();
  const defs = [];
  if (grid) defs.push(`#define AT_GRID vec2(${grid[0].toFixed(1)}, ${grid[1].toFixed(1)})`);
  else if (blend) { defs.push('#define AT_BLEND'); if (uOnly) defs.push('#define AT_UONLY'); }
  defs.push(`#define AT_MACRO ${macro.toFixed(3)}`);
  const key = 'at:' + defs.join('|');
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.atNoise = { value: N };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;\nvarying vec3 vAtN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 atP = vec4(transformed, 1.0);
  vec3 atNo = objectNormal;
#ifdef USE_INSTANCING
  atP = instanceMatrix * atP; atNo = mat3(instanceMatrix) * atNo;
#endif
  vAtW = (modelMatrix * atP).xyz; vAtN = normalize(mat3(modelMatrix) * atNo);
}`);
    const C = THREE.ShaderChunk;
    sh.fragmentShader = defs.join('\n') + '\n' + sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <map_fragment>', C.map_fragment.replace('texture2D( map, vMapUv )', 'atRead( map, vMapUv )') + (macro > 0 ? MACRO : ''))
      .replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'atRead( normalMap, vNormalMapUv )'))
      .replace('#include <roughnessmap_fragment>', C.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'atRead( roughnessMap, vRoughnessMapUv )'));
  };
  m.customProgramCacheKey = () => key;
  m.userData.atOn = m.onBeforeCompile; m.userData.atOff = prev || (() => {}); m.userData.atKey = m.customProgramCacheKey;
  ALL.push(m);
  m.needsUpdate = true;
  return m;
}
