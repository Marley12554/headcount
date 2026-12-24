// Chain-link fence: the wires are worked out in the shader instead of read from a picture. A picture of wires a few
// millimetres thick, cut out at a threshold, breaks up into big swirls as soon as the wires are thinner than a pixel;
// here each wire is as wide as it is, smoothed over the pixel, and once the diamonds are too small to see the
// mesh goes over into a thin even veil, fainter with distance (round wires send little of a light back: at full
// strength a far fence stood there like a pale wall). uv: one diamond to a unit
import * as THREE from 'three';

export function chainlink(color = 0x969ca0, wire = 0.036) {
  const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.4, transparent: true, depthWrite: false });
  m.defines = { ...(m.defines || {}), USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
float clWire(float a) {
  float p = max(fwidth(a), 1e-4), d = abs(fract(a) - 0.5), h = ${(wire * Math.SQRT2).toFixed(4)};
  return mix(clamp((h - d) / p + 0.5, 0.0, 1.0) * min(1.0, 2.0 * h / p + 0.5), 2.0 * h, smoothstep(0.25, 0.6, p));
}`).replace('#include <map_fragment>', 'diffuseColor.a *= 1.0 - (1.0 - clWire(vUv.x - vUv.y)) * (1.0 - clWire(vUv.x + vUv.y));\ndiffuseColor.a *= 1.0 - 0.86 * smoothstep(3.0, 13.0, length(vViewPosition));\nif (diffuseColor.a < 0.004) discard;');
  };
  m.customProgramCacheKey = () => 'chainlink' + wire;
  return m;
}
