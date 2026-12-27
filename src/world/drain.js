// A floor drain: a round cast-iron grate, ten inches across, sat a little down in its frame, and the damp it keeps around it.
// One flat piece laid just over the floor, worked out for each pixel: the slots have real depth as you move over them (you
// see their far sides, then black), and there are no stacked layers to fight each other for which is on top.
import * as THREE from 'three';
import { defineMat } from '../render/materials.js';

const SIZE = 1.1;
defineMat('floor_drain', () => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vDp; varying vec3 vDw;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vDp = (uv - 0.5) * ${SIZE.toFixed(2)}; vDw = (modelMatrix * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = `varying vec2 vDp; varying vec3 vDw;
      float dh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y); }
      // how far inside a slot p is (below 0: in the iron between them)
      float slot(vec2 p) {
        float k = clamp(floor(p.y / 0.026 + 0.5), -3.0, 3.0), y = k * 0.026, half_ = sqrt(max(0.0098 - y * y, 0.0));
        return min(0.0075 - abs(p.y - y), min(half_ - abs(p.x), abs(p.x) - 0.006));
      }\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 dp = vDp; float dr = length(dp), dw = max(fwidth(dr), 0.0004), dRo, dA;
        float n1 = dn(dp * 60.0 + 7.0), n2 = dn(dp * 14.0 + 3.0), n3 = dn(dp * 260.0);
        vec3 iron = vec3(0.082, 0.080, 0.076) * (0.7 + 0.5 * n3), rust = vec3(0.078, 0.041, 0.022) * (0.55 + 0.7 * n1);
        iron = mix(iron, rust, 0.7 * smoothstep(0.45, 0.72, n1 * 0.55 + n2 * 0.5)); iron *= 0.75 + 0.3 * n2;
        // the light catches the rounded edge of each bar and of the frame
        float sd = slot(dp); vec3 dc = iron * (1.0 + 0.9 * smoothstep(-0.0035, -0.0008, sd)); dRo = 0.55;
        // into a slot: along the way you're looking until it meets the iron's side, and black once it's past the grate's thickness
        vec3 dv = normalize(vDw - cameraPosition); vec2 dq = dv.xz * vec2(1.0, -1.0) / max(-dv.y, 0.15);
        float dep = 0.03; for (int i = 1; i <= 8; i++) { float z = float(i) * 0.003; if (slot(dp + dq * z) < 0.0) { dep = z; break; } }
        vec3 pit = dep < 0.026 ? iron * 0.3 * exp(-dep * 130.0) : vec3(0.0004); dc = mix(dc, pit, smoothstep(-dw * 0.5, dw * 0.5, sd)); if (sd > 0.0) dRo = 1.0;
        // the gap round the grate, in shadow on the side nearest you; the frame, worn paler on top
        dc = mix(dc, vec3(0.002), smoothstep(0.1145 - dw, 0.1145, dr) * (1.0 - smoothstep(0.1175, 0.1175 + dw, dr)));
        if (dr > 0.1175) dc = iron * (1.25 + 0.7 * smoothstep(0.123, 0.119, dr)); 
        float metal = 1.0 - smoothstep(0.135 - dw * 0.5, 0.135 + dw * 0.5, dr);
        // the floor round it: a dirty joint, rust bled into the concrete, and a damp patch that thins out unevenly
        float edge = dr + (dn(dp * 6.0 + 20.0) - 0.5) * 0.2 + (dn(dp * 22.0) - 0.5) * 0.05, damp = 1.0 - smoothstep(0.17, 0.4, edge);
        float grime = exp(-max(dr - 0.135, 0.0) * 34.0), bleed = damp * smoothstep(0.35, 0.75, dn(vec2(atan(dp.y, dp.x) * 4.0, dr * 5.0))) * exp(-max(dr - 0.135, 0.0) * 12.0);
        vec3 st = mix(vec3(0.02, 0.017, 0.012), vec3(0.05, 0.027, 0.013), bleed); float sA = clamp(damp * 0.68 + grime * 0.4 + bleed * 0.25, 0.0, 0.94) * (0.82 + 0.18 * n1);
        dA = mix(sA, 1.0, metal); diffuseColor = vec4(mix(st, dc, metal), dA * smoothstep(0.55, 0.45, dr)); dRo = mix(mix(0.9, 0.42, damp), dRo, metal);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRo;');
  };
  m.customProgramCacheKey = () => 'drain';
  return m;
});

export function floorDrain(B, x, y, z, turn = 0) { B.noShadow.add('floor_drain'); B.plane('floor_drain', x, y + 0.004, z, SIZE, SIZE, turn, -Math.PI / 2); }
