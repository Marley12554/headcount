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

// a brick path, worked out point by point: 20 by 10 cm bricks in running bond, each a little askew, tilted, higher or
// lower than the next, corners knocked off, now and then one sunk or gone; the joints between them lie about a
// centimetre down, filled with sand. Heights in metres, 0 at the top of the highest brick
const BRICK = `
const float BR_D = 0.016; // as deep as anything goes
float brH(vec2 p, out vec2 id, out float e) {
  vec2 c = p / vec2(0.2, 0.1); float row = floor(c.y);
  c.x += 0.5 * mod(row, 2.0) + (fract(row * 0.377) - 0.5) * 0.14;
  id = vec2(floor(c.x), row);
  vec2 q = (fract(c) - 0.5) * vec2(0.2, 0.1);
  vec4 k = atHash(id + 57.0), n = textureLod(atNoise, p * 1.7, 0.0);
  q += (k.y - 0.5) * 0.06 * vec2(-q.y, q.x);
  vec2 w = vec2(0.1, 0.05) - abs(q) - 0.0042 - 0.0026 * k.xw;
  e = min(min(w.x, w.y), 0.007 - length(max(0.007 - w, 0.0))) + (n.b - 0.5) * 0.006;
  if (k.z > 0.66) e = min(e, length(q - sign(k.xy - 0.5) * vec2(0.1, 0.05)) - 0.01 - 0.07 * (k.z - 0.66) + (n.g - 0.5) * 0.03);
  float top = -0.003 * k.w - 0.006 * step(0.955, k.x) + dot(q, k.zw - 0.5) * 0.06 + (n.g - 0.5) * 0.002;
  if (fract(k.x * 13.7) < 0.013) top = -0.0145 + (n.r - 0.5) * 0.004;
  return clamp(mix(-0.0115 + (n.r - 0.5) * 0.007, top, smoothstep(0.0, 0.0055, e)), -BR_D, 0.0);
}
vec2 brId, brSlope; float brE, brF;
`;

// within arm's reach a sheet laid out 3 m wide is a blur: from there on it's read again much smaller, over the top, and its own coarse
// relief lies down. (Nothing more is read further off)
const FINE = `
  float atNr = 1.0 - smoothstep(2.0, 5.0, length(vAtW - cameraPosition));
  vec2 atFu = mat2(0.92, 0.39, -0.39, 0.92) * atUv * 5.7; vec2 atFx = mat2(0.92, 0.39, -0.39, 0.92) * atDx * 5.7, atFy = mat2(0.92, 0.39, -0.39, 0.92) * atDy * 5.7;
  if (atNr > 0.0) {
    // (only its grain, not its clouds: those would come round every foot or so)
    float atGr = textureGrad(map, atFu, atFx, atFy).g / max(textureGrad(map, atFu, atFx * 40.0 + 0.03, atFy * 40.0 + 0.03).g, 0.05) - 1.0;
    // and the air holes get their rims back: where the blur falls past halfway is where the edge was
    float atV = sampledDiffuseColor.g * 1.84, atHole = 1.0 - smoothstep(0.62, 0.71, atV + atGr * 0.16);
    diffuseColor.rgb *= mix(1.0, (1.0 + atGr * 1.2) * (1.0 - 0.42 * atHole) * (1.0 + 0.5 * (clamp(atV, 0.8, 1.2) - 1.0)) / max(atV, 0.3), atNr);
  }
`;
const FINE_N = `
  if (atNr > 0.0) { vec3 atFn = textureGrad(normalMap, atFu, atFx, atFy).xyz * 2.0 - 1.0; mapN.xy = mapN.xy * (1.0 - 0.8 * atNr) + atFn.xy * mat2(0.92, 0.39, -0.39, 0.92) * 0.4 * atNr; }
`;

const LAY = {
  // (see BRICK) the eye looks down into the joints: the point it really meets is found by walking along its line of
  // sight, near by only; further off the slopes and then the joints fade out before they could flicker
  brick: (o) => `
  atTuv = atP / vec2(${f(o.size[0])}, ${f(o.size[1])}); atDx = dFdx(atTuv); atDy = dFdy(atTuv);
  float brX = length(dFdx(atP)), brY = length(dFdy(atP)); brF = sqrt(brX * brY) * 0.6 + max(brX, brY) * 0.3;
  vec3 brV = vAtW - cameraPosition; float brDist = length(brV); vec2 brP = atP;
  float brNear = 1.0 - smoothstep(4.0, 7.0, brDist);
  vec2 brS = brV.xz / max(-brV.y, 0.001); brS *= min(1.0, 3.0 / max(length(brS), 0.001)) * BR_D * brNear;
  float brH0 = brH(brP, brId, brE);
  // (in the middle of a brick, further from its edge than the line of sight can slide, there's nothing to look past)
  if (brNear > 0.0 && atUp > 0.5 && (brE < length(brS) * 0.45 + 0.004 || brH0 < -0.008)) {
    float brA = 0.0, brPd = 0.0;
    brPd = -brH0 / BR_D; if (brPd > 0.0)
    for (int i = 1; i <= 6; i++) {
      float t = float(i) / 6.0, d = -brH(atP + brS * t, brId, brE) / BR_D - t;
      if (d <= 0.0) { brA = t - (d / (d - brPd)) / 6.0; break; }
      brPd = d; brA = t;
    }
    brP += brS * brA; brH0 = brH(brP, brId, brE);
  }
  brSlope = vec2(0.0);
  float brFine = 1.0 - smoothstep(0.0025, 0.013, brF);
  vec4 atCell = atHash(brId + 57.0);
  if (brFine > 0.0 && brE > 0.0085 + brF && brH0 > -0.012) brSlope = (atCell.zw - 0.5) * 0.06 * brFine; // flat on top: only the brick's own tilt
  else if (brFine > 0.0) {
    vec2 a; float b, d = max(0.0016, brF * 0.5);
    brSlope = vec2(brH(brP + vec2(d, 0.0), a, b) - brH0, brH(brP + vec2(0.0, d), a, b) - brH0) / d;
    brSlope *= min(1.0, 0.85 / max(length(brSlope), 0.001)) * brFine; // (steeper, and a joint a pixel wide went dead black here and there)
  }
  atUv = brP / vec2(${f(o.size[0])}, ${f(o.size[1])});`,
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
  // cloth cut and sewn into something: its uv is metres of itself, and its dirt and stains are where they are on it, not in the building
  cloth: (o) => `
  atP = vMapUv; atQ = vMapUv; atUp = 1.0; atA = texture(atNoise, atQ * 0.31 + 0.17);
  atB = (texture(atNoise, mat2(0.8, 0.6, -0.6, 0.8) * atQ * 0.93 + 0.43) + texture(atNoise, mat2(0.28, -0.96, 0.96, 0.28) * atQ * 0.67 + 0.09) - 1.0) * 0.72 + 0.5;
  atTuv = vMapUv / vec2(${f(o.size[0])}, ${f(o.size[1])}); atDx = dFdx(atTuv); atDy = dFdy(atTuv); atUv = atTuv;
  vec4 atCell = vec4(0.5);`,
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
  // a painted dado: the bottom of the wall in a colour of its own (o.dado: how it differs from the wall's, red, green, blue), up to
  // dadoH with a dark line along the top. Brushed on by hand long ago: the edge wanders a little, and it has rubbed off in places
  if (o.dado) s += `
  if (atUp < 0.5) {
    float atDh = vAtW.y - 4.0 * floor(vAtW.y * 0.25 + 0.01) + (atB.g - 0.5) * 0.006, atDe = max(fwidth(atDh), 0.002);
    float atOn = 1.0 - smoothstep(${f(o.dadoH)} - atDe, ${f(o.dadoH)} + atDe, atDh), atBar = atOn * smoothstep(${f(o.dadoH - 0.05)} - atDe, ${f(o.dadoH - 0.05)} + atDe, atDh);
    float atOff = smoothstep(0.66, 0.78, atB.r * 0.6 + atA.g * 0.28 + atB.b * 0.24) * (0.35 + 0.65 * (1.0 - smoothstep(0.1, 0.9, atDh)));
    atCol *= mix(vec3(1.0), mix(vec3(${f(o.dado[0])}, ${f(o.dado[1])}, ${f(o.dado[2])}), vec3(0.2), atBar), atOn * (1.0 - atOff * 0.8));
  }`;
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
  // bricks (BRICK): fired red to brown, the odd one burnt nearly black or pale; sand in the joints, moss where it stays damp
  if (o.brick) s += `
  {
    vec4 k = atHash(brId + 311.0);
    vec3 b = mix(vec3(0.2, 0.062, 0.036), vec3(0.34, 0.125, 0.07), k.x);
    b = mix(b, vec3(0.17, 0.085, 0.052), step(0.72, k.y) * 0.85);
    if (k.z < 0.11) b = vec3(0.07, 0.04, 0.036) * (0.8 + 0.6 * k.x); else if (k.z > 0.945) b = vec3(0.33, 0.205, 0.12);
    b *= 0.8 + 0.4 * k.w;
    b = mix(b, vec3(0.225, 0.092, 0.056), smoothstep(0.05, 0.14, brF));
    vec4 n = textureLod(atNoise, brP * 1.7, clamp(log2(brF * 870.0), 0.0, 6.0));
    b *= 0.72 + 0.56 * n.g; b = mix(b, vec3(0.2, 0.165, 0.13), smoothstep(0.62, 0.8, n.r) * 0.45); // worn and dusty
    float moss = smoothstep(0.5, 0.68, atA.g * 0.6 + atB.r * 0.4);
    vec3 j = mix(vec3(0.115, 0.095, 0.07), vec3(0.03, 0.036, 0.015), moss) * (0.6 + 0.8 * n.b);
    float a = max(brF * 0.6, 0.0008), m = smoothstep(-a, a + 0.0015 + moss * 0.004 * n.r, brE);
    if (fract(atCell.x * 13.7) < 0.013) m *= 0.12; // the brick is gone: the bed it lay in
    m = mix(m, 0.84, smoothstep(0.016, 0.05, brF));
    float sink = mix(1.0, clamp(1.0 + brH0 * 62.0, 0.26, 1.0), brFine);
    atCol *= mix(j, b, m) * sink / diffuse;
    atRough += (1.0 - m) * 0.6;
  }`;
  // poured concrete: a joint tooled every few feet, each slab its own shade, some cracked across; dirt and moss in the joints
  if (o.pour) s += `
  {
    vec2 sz = vec2(${f(o.pour[0])}, ${f(o.pour[1])}), c = atP / sz, fr = fract(c);
    vec4 k = atHash(floor(c) + 23.0);
    vec2 e = (0.5 - abs(fr - 0.5)) * sz;
    float jx = atLine(e.x, 0.014), jz = atLine(e.y, 0.014), jt = max(jx, jz);
    atCol *= 0.86 + 0.26 * k.z; atCol *= 1.0 + vec3(0.05, 0.0, -0.06) * (k.y - 0.5);
    float cr = 0.0, vw = max(fwidth(atP.x), fwidth(atP.y)) * 0.9;
    if (k.x < 0.42) {
      float v = textureLod(atNoise, atP * 0.13 + k.xy * 3.0, clamp(log2(vw * 74.0), 0.0, 6.0)).r;
      cr = (1.0 - smoothstep(0.003, 0.004 + vw * 1.5, abs(v - 0.5))) * min(1.0, 0.012 / max(vw, 1e-4)) * smoothstep(0.35, 0.55, atB.g + 0.1);
    }
    float moss = smoothstep(0.46, 0.64, atA.g * 0.6 + atB.r * 0.4);
    atCol = mix(atCol, mix(vec3(0.3, 0.26, 0.21), vec3(0.2, 0.22, 0.11), moss), clamp(jt * 0.8 + cr * 0.75, 0.0, 1.0));
    // dirt lying along the joints, wider in the damp places
    float ed = 1.0 - smoothstep(0.0, 0.05 + 0.22 * moss, min(e.x, e.y) + (atB.b - 0.5) * 0.12);
    atCol *= mix(vec3(1.0), vec3(0.6, 0.58, 0.44), ed * 0.55);
    brSlope = vec2(jx * sign(0.5 - fr.x), jz * sign(0.5 - fr.y)) * -0.3 * (1.0 - smoothstep(0.004, 0.014, fwidth(atP.x) + fwidth(atP.y)));
    atRough += (jt + cr) * 0.4;
  }`;
  // rough ground: bare dirt in places, thatch and old grass over the rest
  if (o.turf) s += `
  {
    float g = smoothstep(0.38, 0.62, atA.r * 0.5 + atB.g * 0.5);
    float st = texture(atNoise, mat2(0.6, 0.8, -0.8, 0.6) * atP * vec2(6.0, 0.9)).g;
    atCol *= mix(vec3(0.62, 0.56, 0.5), mix(vec3(0.62, 0.66, 0.4), vec3(1.0, 0.92, 0.62), atB.r) * (0.35 + 1.5 * st), g * ${f(o.turf)});
  }`;
  // a surface's own GLSL (the service ramp: world/rampmat.js); it may tip the floor's slope with brSlope
  if (o.extra) s += `
  brSlope = vec2(0.0);` + o.extra;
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
  const lay = ['brick', 'world', 'grid', 'slab', 'plank', 'cloth', 'thing'].find((k) => o[k]) || 'world';
  const size = Array.isArray(o.size) ? o.size : [o.size || 1, o.size || 1];
  nums = [];
  const body = PLACE + LAY[lay]({ ...o, size }) + '\n', over = overlay(o), vals = nums;
  const key = 'at:' + lay + (o.still ? ':still' : '') + (o.fine ? ':fine:' : ':') + body + over;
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
      .replace('#include <common>', `#include <common>\nuniform float atU[${vals.length}];\n` + HEAD + (lay === 'brick' ? BRICK : o.pour || o.extra ? 'vec2 brSlope;\n' : '') + (obj ? 'flat varying vec3 vAtO;\n' : ''))
      .replace('#include <map_fragment>', body + C.map_fragment.replace('texture2D( map, vMapUv )', 'textureGrad( map, atUv, atDx, atDy )').replace('diffuseColor *= sampledDiffuseColor;', 'diffuseColor.rgb *= sampledDiffuseColor.rgb;') + (o.fine ? FINE : '') + over)
      .replace('#include <roughnessmap_fragment>', C.roughnessmap_fragment + '\nroughnessFactor = clamp(roughnessFactor + atRough * (atRough > 0.0 ? 1.0 - roughnessFactor : roughnessFactor), 0.05, 1.0);\n')
      .replace('#include <normal_fragment_begin>', C.normal_fragment_begin.replace(/#if defined\( USE_NORMALMAP \)\s*vNormalMapUv/, '#if defined( USE_NORMALMAP )\n\t\t\tatTuv'))
      .replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'textureGrad( normalMap, atUv, atDx, atDy )').replace('mapN.xy *= normalScale;', (o.fine ? FINE_N : '') + 'mapN.xy *= normalScale;')
        // no two slabs are laid quite level: each catches the light at its own hair's breadth of an angle
        + (lay === 'slab' ? '\nnormal = normalize(normal + mat3(viewMatrix) * (atCell.zwx - 0.5) * 0.014);\n' : '')
        + (lay === 'brick' || o.pour || o.extra ? '\nif (atUp > 0.5) normal = normalize(normal + mat3(viewMatrix) * vec3(-brSlope.x, 0.0, -brSlope.y));\n' : ''));
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
  return m;
}
