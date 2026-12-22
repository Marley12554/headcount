// Surfaces with no two places alike. The sheets a surface is drawn from (sheets.js) only hold its fine grain; the shader
// here does the rest by where in the building each point is:
//  - how the sheet is laid: by the world's own metres (concrete, paint, asphalt: also fixes boxes whose own uv
//    stretched it), or cut up, so every slab, tile, paver or board takes a random piece of the sheet, turned and
//    flipped at random, with a shade of its own
//  - dirt, damp, stains, streaks and scuffs from noises read at unrelated scales and angles, so they never line up
//    with the tiles or come round again. They all fade out over a width; nothing is cut off at a threshold
import * as THREE from 'three';
import { noiseSheet } from './sheets.js';

// every number a surface asks for goes in as a uniform, in order, so surfaces of the same kind (all the painted walls, all
// the concrete) share one compiled shader and only differ in their numbers
let nums = [];
const f = (v) => `atU[${nums.push(+v) - 1}]`;

const HEAD = `
uniform sampler2D atNoise;
varying vec3 vAtW;
varying vec3 vAtN;
vec2 atP;      // where on the surface, in metres (floors: x, z; walls: along, up)
vec2 atQ;      // the same moved on by how deep the surface is, so parallel walls and stacked floors differ
float atHand;  // -1 on walls whose along runs right to left as you face them (so writing isn't mirrored)
float atUp;    // 1 on floors and ceilings, 0 on walls
vec4 atA, atB; // the noises here: blots metres across, and hand-sized ones
vec2 atUv, atDx, atDy, atTuv; // the sheet's uv here, its slopes, and a smooth uv for the bump's directions
float atRough; // what the dirt and damp do to the shine (-1: smoother .. 1: rougher)
float atJoint;
vec4 atHash(vec2 c) { vec4 p = fract(c.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
// a joint w metres wide at distance d from its middle, kept from flickering when it's thinner than a pixel
float atLine(float d, float w) { float p = max(fwidth(d), 1e-5); p = min(p, 0.5); return (1.0 - smoothstep(w * 0.5, w * 0.5 + p, d)) * min(1.0, w / p); }
`;

// where the point is on its surface and which part of the sheet it shows
const PLACE = `
{
  vec3 a = abs(vAtN); float dep;
  if (a.y > a.x && a.y > a.z) { atP = vAtW.xz; dep = vAtW.y; atUp = 1.0; }
  else { atUp = 0.0; if (a.x > a.z) { atP = vAtW.zy; dep = vAtW.x; } else { atP = vAtW.xy; dep = vAtW.z; } }
#ifdef AT_STILL
  dep = 0.0;
#endif
  atQ = atP + dep * vec2(3.713, 1.937);
  atA = texture(atNoise, atQ * 0.0593 + 0.17);
  // the hand-sized ones are two reads added up, at unrelated scales and angles: each alone comes round every few metres
  atB = (texture(atNoise, mat2(0.8, 0.6, -0.6, 0.8) * atQ * 0.2371 + 0.43) + texture(atNoise, mat2(0.28, -0.96, 0.96, 0.28) * atQ * 0.1733 + 0.09) - 1.0) * 0.72 + 0.5;
  atRough = 0.0; atJoint = 0.0;
  atHand = a.x > a.z ? -sign(vAtN.x) : sign(vAtN.z);
}
`;

const LAY = {
  // the sheet laid in world metres
  world: (o) => `
  atTuv = atP / vec2(${f(o.size[0])}, ${f(o.size[1])});
  atDx = dFdx(atTuv); atDy = dFdy(atTuv); atUv = atTuv;
  vec4 atCell = vec4(0.5);`,
  // the sheet's own tiles dealt out at random: n by m to a sheet, all with the same joints; bond: every second row half a tile along
  grid: (o) => `
  atTuv = vMapUv / vec2(${f(o.size[0])}, ${f(o.size[1])}); atDx = dFdx(atTuv); atDy = dFdy(atTuv);
  vec2 atN = vec2(${f(o.grid[0])}, ${f(o.grid[1])}), atC = atTuv * atN;
  float atRow = floor(atC.y);
  ${o.bond ? 'atC.x += 0.5 * mod(atRow, 2.0);' : ''}
  vec4 atCell = atHash(vec2(floor(atC.x), atRow) + 57.0);
  vec2 atMove = floor(atCell.xy * atN);
  ${o.bond ? 'atMove.y = floor(atMove.y * 0.5) * 2.0;' : ''}
  atUv = atTuv + atMove / atN;`,
  // slabs (slab: how many to a unit of the surface's uv), each cut from anywhere in the sheet, turned any of four ways and maybe flipped
  slab: (o) => `
  vec2 atC = vMapUv * vec2(${f(o.slab[0])}, ${f(o.slab[1])}), atFr = fract(atC) - 0.5;
  vec4 atCell = atHash(floor(atC) + floor(atUp + 0.5) * 31.0 + 11.0);
  float atS = ${f(o.metres)} / ${f(o.size[0])};
  mat2 atM = atCell.z < 0.5 ? mat2(1.0, 0.0, 0.0, 1.0) : mat2(0.0, 1.0, -1.0, 0.0);
  if (atCell.w < 0.5) atM[0] = -atM[0];
  if (fract(atCell.w * 7.0) < 0.5) atM[1] = -atM[1];
  atM *= atS;
  atUv = atM * atFr + atCell.xy * 7.0; atDx = atM * dFdx(atC); atDy = atM * dFdy(atC); atTuv = atC;
  vec2 atE = (0.5 - abs(atFr)) * ${f(o.metres)};
  atJoint = max(atLine(atE.x, ${f(o.joint)}), atLine(atE.y, ${f(o.joint)}));`,
  // boards: width metres across, up to length metres long, butted end to end at uneven places, each bent its
  // own way so two cut from the same stretch of the sheet still differ (tall: panels as high as
  // the storey, no butt joints; board: sheets hung from the floor up, each showing the whole of its own sheet)
  plank: (o) => `
  vec2 atC = atP / vec2(${f(o.plank[0])}, ${f(o.plank[1])});
  float atCol = floor(atC.x);
  ${o.board ? `atC.y = (vAtW.y - 4.0 * floor(vAtW.y * 0.25 + 0.01)) / ${f(o.plank[1])};` : o.tall ? '' : 'atC.y += atHash(vec2(atCol, 3.0)).x;'}
  vec2 atFr = fract(atC);
  vec4 atCell = atHash(vec2(atCol, floor(atC.y)) + 91.0);
  vec2 atK = vec2(${f(o.plank[0])}, ${f(o.plank[1])}) / vec2(${f(o.size[0])}, ${f(o.size[1])});
  atTuv = atP / vec2(${f(o.size[0])}, ${f(o.size[1])}); atDx = dFdx(atTuv); atDy = dFdy(atTuv);
  ${o.board ? 'atUv = vec2(atHand < 0.0 ? 1.0 - atFr.x : atFr.x, atFr.y) * atK; if (atHand < 0.0) { atDx.x = -atDx.x; atDy.x = -atDy.x; }' : 'float atFl = atCell.w < 0.5 ? -1.0 : 1.0; atUv = vec2(atFr.x * atFl, atFr.y * (0.85 + 0.35 * atCell.y)) * atK + atCell.xy * 5.0; atDx.x *= atFl; atDy.x *= atFl;'}
  ${o.board ? '' : `{ float t = atP.y, k = atCell.z * 40.0; atUv.x += (sin(t * 1.31 + k) * 0.034 + sin(t * 2.9 + k * 1.7) * 0.013 + sin(atFr.x * 7.0 + k * 0.6) * 0.03) / ${f(o.size[0])}; }`}
  atJoint = max(atLine((0.5 - abs(atFr.x - 0.5)) * ${f(o.plank[0])}, ${f(o.joint)}), atLine((0.5 - abs(atFr.y - 0.5)) * ${f(o.plank[1])}, ${f(o.joint)}));`,
  // one whole thing with its own uv (a door): each takes its grain from a different part of the sheet
  thing: () => `
  atTuv = vMapUv; atDx = dFdx(vMapUv); atDy = dFdy(vMapUv); vec4 atCell = atHash(floor(vAtO.xz * 3.0 + vAtO.y));
  atUv = vMapUv * vec2(0.75, 0.66) + atCell.xy; atDx *= vec2(0.75, 0.66); atDy *= vec2(0.75, 0.66);`,
};

// what's on top of the grain
function overlay(o) {
  let s = `
{
  vec3 atCol = vec3(1.0);`;
  // each tile, slab or board its own shade
  if (o.shade) s += `
  atCol *= 1.0 + (atCell.z - 0.5) * ${f(o.shade * 2)}; atCol *= 1.0 + vec3(0.2, 0.0, -0.28) * (atCell.w - 0.5) * ${f(o.shade)};`;
  // veins (stone): not every slab has them, and they come and go across it
  if (o.vein) s += `
  float atV = sampledDiffuseColor.a * smoothstep(0.25, 0.6, atA.g + (atCell.x - 0.5) * 0.5) * (0.35 + 0.65 * atCell.y);
  diffuseColor.rgb += diffuse * vec3(1.0, 0.95, 0.86) * atV * ${f(o.vein)};
  atRough += atV * 0.1;`;
  // marks some boards have (drywall)
  if (o.mark) s += `
  atCol *= 1.0 - (1.0 - sampledDiffuseColor.a) * step(${f(1 - o.mark)}, atCell.z) * 0.55;`;
  // old dirt: brownish where it has settled, a touch lighter where it has been walked or wiped off
  if (o.dirt) s += `
  float atG = (atA.r - 0.5) * 1.15 + (atB.g - 0.5) * 0.75 + (atB.b - 0.5) * 0.2;
  float atD = smoothstep(-0.08, 0.5, -atG);
  atCol *= mix(vec3(1.0), vec3(0.66, 0.6, 0.5), atD * ${f(o.dirt)}) * (1.0 + clamp(atG, -0.5, 0.5) * ${f(o.dirt * 0.45)});
  atRough += atD * ${f(o.dirt * 0.6)};`;
  // damp ground: soaked in patches with soft, uneven edges, creeping along the joints and the coarser grain first
  if (o.damp) s += `
  float atWn = atA.g * 0.52 + atB.r * 0.34 + atB.b * 0.14 + (0.55 - sampledDiffuseColor.g) * 0.12;
  float atWe = smoothstep(0.47, 0.70, atWn); atWe *= atWe * (3.0 - 2.0 * atWe) * 0.5 + 0.5;
  atCol *= mix(vec3(1.0), vec3(0.5, 0.485, 0.47), atWe * ${f(o.damp)});
  atRough -= atWe * ${f(o.gloss ?? 0.35)};`;
  // painted and plastered walls: grime up from the floor, streaks down from the ceiling, scuffs at trolley and shoe height
  if (o.wall) s += `
  float atH = vAtW.y - 4.0 * floor(vAtW.y * 0.25 + 0.01);
  vec4 atSt = texture(atNoise, vec2(atQ.x * 0.43, atP.y * 0.021 + atQ.x * 0.371)), atSc = texture(atNoise, vec2(atQ.x * 0.16, atP.y * 1.9 + atQ.x * 0.043));
  float atLow = (1.0 - smoothstep(0.0, 0.75, atH)) * smoothstep(0.22, 0.85, atB.r * 0.6 + atSt.g * 0.4) * ${f(o.foot ?? 1)};
  float atTop = smoothstep(1.7, 3.1, atH + (atB.g - 0.5) * 1.6) * smoothstep(0.42, 0.86, atSt.r * 0.62 + atA.b * 0.12 + atB.b * 0.26);
  float atSm = smoothstep(0.66, 0.92, atSc.g) * smoothstep(0.4, 0.7, atA.g) * smoothstep(0.06, 0.2, atH) * (1.0 - smoothstep(0.5, 1.15, atH));
  float atMold = smoothstep(0.5, 0.84, atB.r * 0.55 + atB.b * 0.45) * smoothstep(0.48, 0.7, atA.r) * smoothstep(1.5, 2.9, atH);
  atCol *= mix(vec3(1.0), vec3(0.5, 0.44, 0.35), clamp(atLow * 0.8 + atTop * 0.62, 0.0, 1.0) * ${f(o.wall)});
  atCol *= 1.0 - (atSm * 0.26 * vec3(1.0) + atMold * vec3(0.4, 0.4, 0.46)) * ${f(o.wall)};`;
  // water that has come through a ceiling: a yellowed patch, darker toward its edge where the dirt was carried, now and then
  if (o.leak) s += `
  float atL = atA.g * 0.6 + atB.r * 0.3 + atB.b * 0.1, atL0 = ${f(0.75 - o.leak * 0.1)};
  float atIn = smoothstep(atL0, atL0 + 0.09, atL), atRim = atIn * (1.0 - smoothstep(atL0 + 0.05, atL0 + 0.17, atL)) * smoothstep(0.35, 0.65, atB.a * 0.4 + atB.g * 0.6);
  atCol *= mix(vec3(1.0), vec3(0.8, 0.71, 0.55), atIn * 0.55) * mix(vec3(1.0), vec3(0.68, 0.56, 0.4), atRim * 0.7);`;
  // where one pour of concrete or one sheet of formwork met the next
  if (o.form) s += `
  if (atUp < 0.5) { float atFy = mod(atP.y + 0.02, 4.0); float atJl = min(abs(atFy - 1.27), abs(atFy - 2.52)); atCol *= 1.0 - atLine(atJl, 0.008) * 0.3; }`;
  if (o.slab || o.plank) s += `
  atCol *= 1.0 - atJoint * ${f(o.plank ? 0.62 : 0.6)}; atRough += atJoint * 0.6;`;
  return s + `
  diffuseColor.rgb *= atCol;
}
`;
}

// o: one of world / grid / slab / plank / thing (how the sheet is laid), size: metres a sheet covers [x, y], then what goes
// on top: shade, vein, mark, dirt, damp (gloss), wall (foot), leak, form. still: for things that move (the lift)
export function antiTile(m, o) {
  if (!m || !m.map || m.userData.antiTile) return m;
  m.userData.antiTile = true;
  const lay = ['world', 'grid', 'slab', 'plank', 'thing'].find((k) => o[k]) || 'world';
  const size = Array.isArray(o.size) ? o.size : [o.size || 1, o.size || 1];
  nums = [];
  const body = PLACE + LAY[lay]({ ...o, size }) + '\n', over = overlay(o), vals = nums;
  const key = 'at:' + lay + (o.still ? ':still:' : ':') + body + over;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.atNoise = { value: noiseSheet() }; sh.uniforms.atU = { value: vals };
    const obj = lay === 'thing';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;\nvarying vec3 vAtN;' + (obj ? '\nflat varying vec3 vAtO;' : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 atP = vec4(transformed, 1.0);
  vec3 atNo = objectNormal;
#ifdef USE_INSTANCING
  atP = instanceMatrix * atP; atNo = mat3(instanceMatrix) * atNo;
#endif
  vAtW = (modelMatrix * atP).xyz; vAtN = normalize(mat3(modelMatrix) * atNo);${obj ? ' vAtO = floor(modelMatrix[3].xyz * 2.0 + 0.5);' : ''}
}`);
    const C = THREE.ShaderChunk;
    sh.fragmentShader = (o.still ? '#define AT_STILL\n' : '') + sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float atU[${vals.length}];\n` + HEAD + (obj ? 'flat varying vec3 vAtO;\n' : ''))
      .replace('#include <map_fragment>', body + C.map_fragment.replace('texture2D( map, vMapUv )', 'textureGrad( map, atUv, atDx, atDy )').replace('diffuseColor *= sampledDiffuseColor;', 'diffuseColor.rgb *= sampledDiffuseColor.rgb;') + over)
      .replace('#include <roughnessmap_fragment>', C.roughnessmap_fragment + '\nroughnessFactor = clamp(roughnessFactor + atRough * (atRough > 0.0 ? 1.0 - roughnessFactor : roughnessFactor), 0.05, 1.0);\n')
      .replace('#include <normal_fragment_begin>', C.normal_fragment_begin.replace(/#if defined\( USE_NORMALMAP \)\s*vNormalMapUv/, '#if defined( USE_NORMALMAP )\n\t\t\tatTuv'))
      .replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'textureGrad( normalMap, atUv, atDx, atDy )')
        // no two slabs are laid quite level: each catches the light at its own hair's breadth of an angle
        + (lay === 'slab' ? '\nnormal = normalize(normal + mat3(viewMatrix) * (atCell.zwx - 0.5) * 0.014);\n' : ''));
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
  return m;
}
