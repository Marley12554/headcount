// A lamp seen from far off. The lit glass under a lamp's head is a hand's breadth of light seen nearly edge on, so across a car
// park it's thinner than one pixel of the picture: it was there on one row, then the next, then missing, its glow going with it, and
// with the lens's colour fringe on it that was "a red white and blue dash ... it's jittering" (the user, Jan 2027, of the title).
// So once a lamp's glass is too thin to draw, it fades out, and a small soft light of the same strength (the glass's own light, over the
// pixels it would cover) is drawn in its place, never smaller than the pixels can hold still. Near by it's the glass, as ever.
import * as THREE from 'three';

export const farPx = { value: 720 }; // how many rows the picture is drawn at (renderer.js)
// how many pixels tall the glass shows, `up` its size front to back: k.x all of the glass, k.y how much of it the soft light takes over
const THIN = `
  uniform float farPx;
  float lampThin(vec3 toEye, float deep, float p11){ float d = max(length(toEye), 0.1), s = p11 * farPx * 0.5 / d; return 1.0 - smoothstep(1.3, 3.0, s * (deep * abs(toEye.y) / d + 0.01)); }`;
// the glass itself: dark once the soft light has it
export function lampGlass(m, deep = 0.35) {
  m.onBeforeCompile = (s) => {
    s.uniforms.farPx = farPx;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vThin;' + THIN).replace('#include <project_vertex>', `#include <project_vertex>
      vThin = lampThin(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz, ${deep.toFixed(2)}, projectionMatrix[1][1]);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - vThin;');
  };
  m.customProgramCacheKey = () => 'lampglass' + deep;
  return m;
}
// heads: [x, y, z] of each lit glass's middle; w, deep: its size (m); col: its light
export function farLights(heads, { w, deep, color, strength }) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(heads.flat()), 3)); geo.instanceCount = heads.length;
  const m = new THREE.ShaderMaterial({
    uniforms: { farPx, col: { value: new THREE.Color(color).multiplyScalar(strength) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 at; varying vec3 vL, vG; varying vec2 vQ, vR; uniform vec3 col; ${THIN}
    void main(){
      vec3 e = cameraPosition - at; float d = max(length(e), 0.1), s = projectionMatrix[1][1] * farPx * 0.5 / d;
      // in front of the lamp's own head, which its middle is level with
      vec4 mv = viewMatrix * vec4(at, 1.0); mv.xyz *= 1.0 - min(0.5, 0.6 / d);
      // (pixels) as wide as the glass is, and never under what a pixel can hold
      vec2 sz = vec2(max(1.15, s * ${(w * 0.3).toFixed(3)}), 1.0);
      float area = ${w.toFixed(2)} * s * s * (${deep.toFixed(2)} * abs(e.y) / d + 0.01), k = lampThin(e, ${deep.toFixed(2)}, projectionMatrix[1][1]) * step(e.y, 0.0);
      vL = col * k * area / (6.2832 * sz.x * sz.y); 
      // and round it the faint glow the glass would have had (the same light again, spread over a hundredth of the picture)
      float g = farPx * 0.011; vG = col * k * area * 1.5 / (6.2832 * g * g);
      vec2 px = position.xy * 3.0 * g; vQ = px / sz; vR = px / g;
      gl_Position = projectionMatrix * mv;
      float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
      gl_Position.xy += px * 2.0 / (farPx * vec2(aspect, 1.0)) * gl_Position.w;
      if (k <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    }`,
    fragmentShader: `varying vec3 vL, vG; varying vec2 vQ, vR; void main(){ gl_FragColor = vec4(vL * exp(-0.5 * dot(vQ, vQ)) + vG * max(0.0, exp(-0.5 * dot(vR, vR)) - 0.011), 1.0); }`,
  });
  const p = new THREE.Mesh(geo, m); p.name = 'far lamps'; p.frustumCulled = false; return p;
}
