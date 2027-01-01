// The service ramp's own concrete, floor and walls (its shape is in ramp.js). Everything on it is worked out from where the point
// is, in the shader: no decals to flicker, and it costs next to nothing anywhere else.
//  - the floor: grooves sawn across the van lane for grip and a broomed walk beside them, pours with tarred joints, the paint,
//    and what years of vans left: rubber down both wheel tracks and round the turn into the bay, oil dripped between
//    the wheels and pooled where they stood, black grime along the walls and at the shutter
//  - the walls: cast against panels, so joints and tie holes, rust run down from some, rain streaks, dirt thrown up from the
//    floor, and long scrapes where a van has rubbed along
import { defineMat, concrete } from '../render/materials.js';
import { RAMP, APRON } from './ramp.js';

const F = (v) => (Number.isInteger(v) ? v + '.0' : String(+v.toFixed(5)));
const { x0: X0, x1: X1, z0: Z0, z1: Z1, top: TOP, bot: BOT } = RAMP;
const WALK = 50.15, LANE = 51.65, BAY = 31, R = BAY - 27; // the walk's line, the middle of the lane, and the turn into the bay: an arc about (47.6, 27)

const FLOOR = `
{
  float X = atP.x, Z = atP.y, fx = max(fwidth(X), 1e-4), fz = max(fwidth(Z), 1e-4), dn = 1.0 - step(${F(Z1)}, Z);
  vec4 n1 = texture(atNoise, atP * 0.31 + 0.21), n2 = texture(atNoise, mat2(0.8, 0.6, -0.6, 0.8) * atP * 1.13 + 0.6);
  // each pour its own shade
  float pour = dn > 0.5 ? floor((Z - ${F(Z0)}) / 4.1) : 9.0 + floor((Z - ${F(Z1)}) / 4.0) * 2.0 + step(50.3, X);
  atCol *= 0.86 + 0.28 * atHash(vec2(pour, 7.0)).x;
  // broomed while it was wet: fine lines across the slope
  float br = texture(atNoise, vec2(X * 0.21, Z * 7.3 + X * 0.05)).g - 0.5;
  atCol *= 1.0 + br * mix(0.34, 0.2, 1.0 - dn);
  // the grooves: every 10 cm, 14 mm wide, further off than they can be told apart their average
  float lane = smoothstep(0.0, 0.01 + fx, X - ${F(WALK + 0.17)}) * smoothstep(0.0, 0.01 + fx, ${F(X1 - 0.3)} - X) * dn * step(${F(Z0 + 0.35)}, Z);
  float gc = fract(Z * 10.0) - 0.5, gfar = smoothstep(0.02, 0.042, fz);
  float gr = mix((1.0 - smoothstep(0.007, 0.007 + fz, abs(gc) * 0.1)) * min(1.0, 0.014 / fz), 0.14, gfar) * lane * (0.6 + 0.4 * smoothstep(0.35, 0.6, n1.g));
  atCol *= 1.0 - gr * 0.68; atRough += gr * 0.4;
  // how far off the vans' line this is: straight down, then round to the shutter; a few drove on and backed in
  float s = (Z < 27.0 ? X - ${F(LANE)} : length(atP - vec2(47.6, 27.0)) - ${F(R + (LANE - 51.6))}) + (atA.r - 0.5) * 0.22;
  float on = smoothstep(${F(Z1 - 1)}, ${F(Z1 + 1)}, Z), s2 = X - 51.35 + (atA.b - 0.5) * 0.3;
  float tr = 1.0 - smoothstep(0.07, 0.17, abs(abs(s) - 0.82));
  tr = max(tr, 0.75 * (1.0 - smoothstep(0.06, 0.15, abs(abs(s + 0.19) - 0.79))));
  tr = max(tr, 0.6 * (1.0 - smoothstep(0.06, 0.16, abs(abs(s - 0.34) - 0.84))) * on);
  tr = max(tr, 0.55 * (1.0 - smoothstep(0.07, 0.16, abs(abs(s2) - 0.82))) * on);
  tr *= 0.45 + 0.55 * smoothstep(0.3, 0.62, n1.r * 0.6 + n2.g * 0.4);
  // paint, worn through where the wheels go and here and there besides
  float ye = (1.0 - smoothstep(0.05, 0.05 + fx, abs(X - ${F(WALK)}))) * dn * step(${F(Z0 + 0.3)}, Z) * step(Z, ${F(Z1 - 0.35)});
  float st = fract((Z - ${F(Z0 + 0.55)}) / 0.55) * 0.55, top = step(${F(Z0 + 0.55)}, Z) * step(Z, ${F(Z0 + 0.55 * 5)});
  ye = max(ye, top * (1.0 - smoothstep(0.11, 0.11 + fz, abs(st - 0.14))) * step(${F(WALK + 0.17)}, X) * step(X, ${F(X1 - 0.3)}));
  // by the shutter: the bay's two edges, and hatching round the posts that guard it
  float az = abs(Z - ${F(BAY)}), bx = step(X, 50.6) * (1.0 - dn);
  float wh = bx * (1.0 - smoothstep(0.05, 0.05 + fz, abs(az - 1.78)));
  float hx = step(X, 48.55) * (1.0 - dn) * smoothstep(0.0, fz, az - 1.9) * smoothstep(0.0, fz, 2.72 - az);
  ye = max(ye, hx * max(1.0 - smoothstep(0.05, 0.05 + fx + fz, abs(fract((X + (Z - ${F(BAY)}) * sign(Z - ${F(BAY)})) * 2.6) - 0.5) / 2.6), 1.0 - smoothstep(0.05, 0.05 + fx, 48.5 - X)));
  float keep = smoothstep(0.34, 0.5, n2.r * 0.45 + n1.b * 0.3 + atB.g * 0.25) * (1.0 - 0.9 * tr) * (1.0 - 0.55 * gr);
  atCol = mix(atCol, vec3(0.34, 0.2, 0.018) / diffuse * (0.75 + 0.5 * n2.g), ye * keep * 0.9);
  atCol = mix(atCol, vec3(0.34, 0.33, 0.29) / diffuse * (0.75 + 0.5 * n2.g), wh * keep * 0.85);
  // rubber
  atCol *= mix(vec3(1.0), vec3(0.4, 0.39, 0.39), tr); atRough -= tr * 0.18;
  // oil: a dripped line between the wheels, and where vans have stood
  float dr = exp(-s * s * 9.0) * smoothstep(0.5, 0.72, n2.b * 0.55 + n1.g * 0.45) * 0.8, ol = 0.0, wob = (n1.r - 0.5) * 0.75 + (n2.g - 0.5) * 0.28;
  ol = max(ol, 1.0 - smoothstep(-0.05, 0.13, length(atP - vec2(49.35, 31.15)) - 0.42 + wob));
  ol = max(ol, 1.0 - smoothstep(-0.05, 0.1, length((atP - vec2(51.3, 29.9)) * vec2(1.0, 0.6)) - 0.3 + wob));
  ol = max(ol, 1.0 - smoothstep(-0.05, 0.1, length((atP - vec2(51.75, 20.6)) * vec2(1.3, 0.5)) - 0.2 + wob));
  ol = max(ol, 1.0 - smoothstep(-0.05, 0.1, length(atP - vec2(50.2, 32.7)) - 0.16 + wob));
  ol = max(ol * 0.95, dr);
  atCol *= mix(vec3(1.0), vec3(0.3, 0.285, 0.27), ol); atRough -= ol * 0.5;
  // dirt washed down and left along the walls, and black grime at the shutter
  float ed = min(${F(X1)} - X, dn > 0.5 ? X - ${F(X0)} : min(${F(APRON.s)} - Z, X > ${F(X0)} ? 9.0 : Z - ${F(APRON.n)}));
  if (dn < 0.5 && az > 2.0) ed = min(ed, X - 47.6);
  float dirt = 1.0 - smoothstep(0.02, 0.42, ed + (n1.b - 0.5) * 0.7);
  atCol *= mix(vec3(1.0), vec3(0.47, 0.42, 0.34), dirt * 0.8); atRough += dirt * 0.5;
  float sh = (1.0 - dn) * (1.0 - smoothstep(0.1, 1.3, X - 47.6 + (n1.g - 0.5) * 1.1)) * (1.0 - smoothstep(1.9, 2.3, az));
  atCol *= mix(vec3(1.0), vec3(0.36, 0.34, 0.31), sh * 0.85);
  // joints, run full of tar
  float jz = dn > 0.5 ? abs(mod(Z - ${F(Z0)} + 2.05, 4.1) - 2.05) : min(abs(Z - ${F(Z1)}), abs(Z - ${F(Z1 + 4)}));
  float wv = (n2.r - 0.5) * 0.016, jt = atLine(abs(jz + wv), 0.022);
  if (dn < 0.5) jt = max(jt, atLine(abs(X - 50.3 + wv), 0.022));
  atCol = mix(atCol, vec3(0.012) / diffuse, jt * 0.9); atRough -= jt * 0.25;
  brSlope = vec2(0.0, sign(gc) * gr * 0.55 * (1.0 - gfar) * step(abs(gc), 0.12));
}`;

const WALL = `
if (atUp < 0.5) {
  float al = atP.x, up = vAtW.y, W = max(fwidth(al), 1e-4), U = max(fwidth(up), 1e-4);
  // how high above the ground in front of it
  float ground = vAtW.x < 48.85 && vAtW.z < 25.98 ? 0.0 : ${F(TOP)} + ${F(BOT - TOP)} * clamp((vAtW.z - ${F(Z0)}) / ${F(Z1 - Z0)}, 0.0, 1.0), h = up - ground;
  vec4 n1 = texture(atNoise, vec2(al, up) * 0.37 + 0.4);
  // the panels it was cast against: 2.4 m wide, each a shade of its own, a little grout squeezed out at the joint
  float pn = floor(al / 2.4), jd = abs(fract(al / 2.4 + 0.5) - 0.5) * 2.4;
  atCol *= 0.9 + 0.2 * atHash(vec2(pn, floor((up - 1.0) / 1.25) + floor(vAtW.x) * 3.0)).x;
  atCol *= 1.0 - atLine(jd, 0.01) * 0.45;
  // the holes the ties went through, plugged or not, rust run down from some of them
  vec2 cell = vec2(floor(al / 0.8), floor((up - 1.0) / 1.25)), d = vec2((fract(al / 0.8) - 0.5) * 0.8, (fract((up - 1.0) / 1.25) - 0.5) * 1.25);
  vec4 k = atHash(cell + 71.0); float r = length(d), p = max(W, U);
  atCol *= 1.0 - (1.0 - smoothstep(0.013, 0.013 + p, r)) * min(1.0, 0.026 / p) * 0.75;
  atCol *= 1.0 + (1.0 - smoothstep(0.0, 0.004 + p, abs(r - 0.021))) * min(1.0, 0.006 / p) * 0.2;
  float run = (1.0 - smoothstep(0.005, 0.02 + W, abs(d.x + (n1.r - 0.5) * 0.02))) * smoothstep(0.0, 0.02, -d.y) * (1.0 - smoothstep(0.05, 0.1 + k.y * 0.5, -d.y)) * step(0.55, k.x);
  atCol *= mix(vec3(1.0), vec3(0.62, 0.42, 0.27), run * 0.75);
  // rain down from the top
  float st = texture(atNoise, vec2(al * 0.83, up * 0.035)).r;
  atCol *= 1.0 - smoothstep(0.5, 0.78, st) * smoothstep(-2.6, 1.0, up) * 0.5;
  // dirt thrown up off the floor
  float sp = 1.0 - smoothstep(0.03, 0.62, h + (n1.g - 0.5) * 0.7);
  atCol *= mix(vec3(1.0), vec3(0.42, 0.37, 0.3), sp * 0.85);
  // scrapes, along the slope: raw concrete, and the black of bumpers and tires
  float hz = texture(atNoise, vec2(al * 0.09, h * 1.7 + 0.3)).g, zone = smoothstep(0.24, 0.34, h) * (1.0 - smoothstep(0.72, 0.95, h)) * step(ground, -0.1);
  float cut = smoothstep(0.6, 0.66, hz) * zone * smoothstep(0.42, 0.56, atA.g * 0.5 + n1.b * 0.5);
  float rub = smoothstep(0.58, 0.7, texture(atNoise, vec2(al * 0.07 + 0.5, h * 1.1)).b) * zone * smoothstep(0.45, 0.6, atA.r);
  atCol *= mix(vec3(1.0), vec3(0.45), rub * 0.8); atCol *= 1.0 + cut * 0.55;
}`;

defineMat('ramp_floor', () => concrete('#514f4a', { rough: 0.9, dirt: 0.55, extra: FLOOR }));
defineMat('ramp_wall', () => concrete('#807c72', { form: true, dirt: 0.5, wall: 0.3, foot: 0, extra: WALL }));
