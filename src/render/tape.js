import * as THREE from 'three';

// The countdown before play carries on (after Continue, and after the pause menu): the whole picture as if off an old
// videotape, RESUMING and the number in it. Scan lines, a slight curve to the screen, colour that won't quite line up, a little hiss.
// Each number comes up out of the dark and sinks back into it, a little out of line until it settles; the picture round it doesn't so
// much as flicker. (The whole picture used to tear at each one, and the number was all there at once: "flashes ... still too harsh",
// the user, Dec 2026. tools/tapelook.mjs measures it.) It's one more pass over the finished picture, there only while it's needed (nothing is kept or drawn
// for it in play). No flashing: the slips move the picture about, they don't light it up.
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tPic, tNum, tWord;
uniform float time, amt, slip, digit, show, calm, aspect, lines, size, word;
float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// how much of the number is at this point of the picture (its outline's shadow in g)
vec2 num(vec2 uv){
  // the word over it, there for as long as it counts
  vec2 w = (uv - vec2(0.5, 0.775)) * vec2(aspect, 1.0) / (vec2(0.84, 0.13125) * min(1.0, aspect * 1.1)) + 0.5;
  if (word > 0.0 && w.x > 0.01 && w.x < 0.99 && w.y > 0.03 && w.y < 0.97) return texture2D(tWord, w).rg * word;
  if (digit < 0.5) return vec2(0.0);
  // (still finding its place: strips of it a little to one side, only of the number)
  float st = floor(time * 14.0), strip = floor(uv.y * 26.0 + h1(st) * 3.0);
  uv.x += slip * mix(1.0, 0.0, calm) * ((h2(vec2(strip, st)) - 0.5) * 0.030 + 0.006 * sin(uv.y * 14.0 + time * 8.0));
  vec2 q = (uv - vec2(0.5, 0.5)) * vec2(aspect, 1.0) / size + 0.5;
  if (q.x < 0.02 || q.x > 0.98 || q.y < 0.02 || q.y > 0.98) return vec2(0.0);
  return texture2D(tNum, vec2((digit - 1.0 + q.x) / 3.0, q.y)).rg * show;
}
vec3 pic(vec2 uv){
  vec3 c = texture2D(tPic, clamp(uv, 0.0, 1.0)).rgb;
  vec2 n = num(uv);
  c *= 1.0 - 0.62 * n.g;
  return mix(c, vec3(0.74, 0.71, 0.645), n.r);
}
void main(){
  // the tube: the picture bulges a little, its corners fall away
  vec2 c = vUv * 2.0 - 1.0;
  vec2 b = c * (1.0 + amt * vec2(0.022, 0.034) * (c.yx * c.yx)) ;
  vec2 uv = b * 0.5 + 0.5;
  float edge = smoothstep(0.0, 0.006, uv.x) * smoothstep(1.0, 0.994, uv.x) * smoothstep(0.0, 0.01, uv.y) * smoothstep(1.0, 0.99, uv.y);
  float live = mix(1.0, 0.25, calm), tick = floor(time * 24.0), row = floor(uv.y * lines);
  // the lines don't quite start in the same place
  uv.x += amt * live * (0.0011 * sin(uv.y * 9.0 + time * 2.1) + 0.0010 * (h2(vec2(row, tick)) - 0.5));
  // the band of bad tracking that creeps up the tape
  float ty = fract(time * 0.11), tb = amt * live * smoothstep(0.045, 0.0, abs(uv.y - ty));
  uv.x += tb * 0.012 * (h2(vec2(row, tick + 3.0)) - 0.3);
  // colour: red and blue to either side, and smeared along the line behind what they belong to
  float ca = amt * 0.0016 + tb * 0.004;
  vec3 m = pic(uv), l = pic(uv - vec2(ca, 0.0)), r = pic(uv + vec2(ca, 0.0)), f = pic(uv - vec2(ca * 2.0 + amt * 0.004, 0.0));
  vec3 col = vec3(r.r, m.g, l.b);
  const vec3 Y = vec3(0.299, 0.587, 0.114);
  float y = dot(col, Y);
  vec3 hue = mix(col - y, (f + l) * 0.5 - dot((f + l) * 0.5, Y), 0.55 * amt);
  col = vec3(y) + hue * (1.0 + 0.25 * amt);
  // scan lines, a hiss, and dropouts: short light scratches along a line, more of them where it tracks badly
  col *= 1.0 - amt * 0.20 * (0.5 + 0.5 * cos(uv.y * lines * 6.2831853));
  float n = h2(vec2(floor(vUv.x * lines * aspect * 0.8), row) + tick * 1.7) - 0.5;
  col += n * (amt * 0.030 + tb * 0.10);
  float d = step(0.9965 - 0.05 * tb, h2(vec2(row, tick + 21.0))) * step(h2(vec2(row, tick + 2.0)), uv.x) * step(uv.x, h2(vec2(row, tick + 2.0)) + 0.10);
  col += d * 0.16 * amt * 0.5 * live;
  col = mix(col, col * vec3(0.97, 1.0, 1.02) + 0.010, amt);
  col *= mix(1.0, edge * (1.0 - 0.22 * dot(c * c, c * c)), amt);
  gl_FragColor = vec4(col, 1.0);
}`;

const UP = 0.38, DOWN = 0.26, CLEAR = 0.42; // seconds: a number coming, one going, and the tape's look clearing once play is on
const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
export class Tape {
  constructor() {
    // the three numbers side by side, in what the game's name is set in: the number itself in red, a soft dark edge round it in green.
    // And the word over them, in the machine's own lettering, as on the menus
    const S = 384, cv = document.createElement('canvas'); cv.width = S * 3; cv.height = S;
    const wv = document.createElement('canvas'); wv.width = 1024; wv.height = 160;
    const tex = (c) => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t; }, t = tex(cv), tw = tex(wv);
    const paint = () => {
      const g = cv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, S * 3, S);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `400 ${S * 0.74}px 'Machine Tall', Arial, sans-serif`; g.globalCompositeOperation = 'lighter';
      for (const n of [1, 2, 3]) {
        const x = (n - 0.5) * S, y = S * 0.815;
        g.save(); g.beginPath(); g.rect((n - 1) * S, 0, S, S); g.clip();
        g.shadowColor = '#0f0'; g.shadowBlur = S * 0.07; g.fillStyle = '#0f0'; g.fillText(n, x, y); g.shadowBlur = 0;
        g.fillStyle = '#f00'; g.fillText(n, x, y); g.restore();
      }
      // (letters set apart by hand: not every browser can space them)
      const q = wv.getContext('2d'), W = 'RESUMING', gap = 10; q.globalCompositeOperation = 'source-over'; q.fillStyle = '#000'; q.fillRect(0, 0, 1024, 160);
      q.textBaseline = 'alphabetic'; q.font = "400 158px 'Machine', monospace"; q.globalCompositeOperation = 'lighter'; q.lineWidth = 3;
      const wide = [...W].map((c) => q.measureText(c).width), all = wide.reduce((a, b) => a + b + gap, -gap); let x = 512 - all / 2;
      [...W].forEach((c, i) => { q.shadowColor = '#0f0'; q.shadowBlur = 16; q.fillStyle = '#0f0'; q.fillText(c, x, 122); q.shadowBlur = 0; q.fillStyle = q.strokeStyle = '#f00'; q.fillText(c, x, 122); q.strokeText(c, x, 122); x += wide[i] + gap; });
      t.needsUpdate = tw.needsUpdate = true;
    };
    paint(); if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("100px 'Machine'", 'R'), document.fonts.load("100px 'Machine Tall'", '1')]).then(paint, () => {}); // (they're in the page, so that's at once)
    const still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.u = { tPic: { value: null }, tNum: { value: t }, tWord: { value: tw }, word: { value: 0 }, time: { value: 0 }, amt: { value: 0 }, slip: { value: 0 }, digit: { value: 0 }, show: { value: 0 }, calm: { value: still ? 1 : 0 }, aspect: { value: 1 }, lines: { value: 240 }, size: { value: 0.6 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, depthTest: false, depthWrite: false });
    this.rt = null; this.on = false;
  }
  // left: seconds of the countdown to go (more than 3: the view's still coming up, no number yet); since: seconds since it ended
  set(left, since) {
    const u = this.u; this.on = left > 0 || since < CLEAR; if (!this.on) return;
    const n = left > 0 && left <= 3 ? Math.ceil(left) : 0, into = n - left, up = ease(into / UP);
    u.digit.value = n; u.show.value = n ? Math.min(up, ease((1 - into) / DOWN)) : 0;
    u.word.value = left > 0 ? ease(left / DOWN) : 0;
    u.slip.value = n ? 1 - up : 0; u.amt.value = left > 0 ? 1 : 1 - ease(since / CLEAR);
  }
  // draws the picture the final pass made (draw(target)) through the tape on to the screen
  draw(R, t) {
    const w = R.r.domElement.width, h = R.r.domElement.height, k = Math.min(1, 1600 / Math.max(w, h)), rw = Math.round(w * k), rh = Math.round(h * k);
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(rw, rh, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (this.rt.width !== rw || this.rt.height !== rh) this.rt.setSize(rw, rh);
    const u = this.u; u.tPic.value = this.rt.texture; u.time.value = t % 600; u.aspect.value = w / h; u.lines.value = Math.min(240, h / 3.2);
    R.pass(R.finalMat, this.rt); R.pass(this.mat, null);
  }
  done() { if (this.rt) { this.rt.dispose(); this.rt = null; } }
}
