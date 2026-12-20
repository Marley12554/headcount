// The Reference's face. Painted in code: a flat, pale composite face whose jaw has dropped and stretched far
// below where a chin should be, the mouth pulled up at the corners into something between a scream and a smile.
// The eyes are not painted: the openings are cut out and real eyeballs sit behind them (body.js), so they stay
// sharp at any distance. Returns colour (alpha cut out of the mouth and the eyes), relief and a glow mask.
import * as THREE from 'three';
import { cnv, fbm, normalFromHeight } from '../render/textures.js';
import { mulberry32, clamp } from '../util.js';

export const FW = 512, FH = 768;           // canvas size (px)
export const FACE_W = 0.26, FACE_H = 0.39; // mesh size (m)
// the jaw: a long opening, far wider than a mouth should be, the corners hauled up. canvas px.
export const GAPE = { cx: 258, top: 478, corner: 494, lx: 164, rx: 352, bottom: 744, cy: 610 };
// the eyes: small, set a little too close, one a touch higher. [x, y, size] (size 1 = 80 px across)
export const EYES = [[186, 298, 0.74], [328, 292, 0.77]];
const EYE_L = EYES[0], EYE_R = EYES[1];
// the plate's curve (m): how far the face bends back across and down. body.js builds the head to match
export const PLATE_CX = 0.14, PLATE_CY = 0.55;
export const plateZ = (x, y) => -x * x / (2 * PLATE_CX) - (y - 0.02) * (y - 0.02) / (2 * PLATE_CY);

// slightly wrong on purpose: the left corner rides higher, the jaw has slid a little to the right
const GP = [[170, 492], [206, 481, 302, 477, 344, 498], [354, 580, 342, 672, 306, 728], [288, 744, 232, 744, 212, 728], [176, 670, 160, 580, 170, 492]];
// points along the mouth's rims (canvas px), for the teeth: the upper rim corner to corner, the lower rim round
// the bottom. Each point carries the inward direction (toward the middle of the opening).
export function mouthRims(nUp = 18, nLow = 15) {
  const bz = (a, q, t) => { const u = 1 - t; const x = u * u * u * a[0] + 3 * u * u * t * q[0] + 3 * u * t * t * q[2] + t * t * t * q[4], y = u * u * u * a[1] + 3 * u * u * t * q[1] + 3 * u * t * t * q[3] + t * t * t * q[5]; return [x, y]; };
  const segP = (i, t) => { const a = GP[(i + GP.length - 1) % GP.length], q = GP[i]; return bz([a[a.length - 2], a[a.length - 1]], q, t); };
  const inward = (x, y) => { const dx = GAPE.cx - x, dy = GAPE.cy - y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const up = [], low = [];
  for (let k = 0; k < nUp; k++) { const t = 0.07 + 0.86 * k / (nUp - 1), [x, y] = segP(1, t); up.push([x, y, 0, 1]); }
  // the lower rim: the bottom of each side and the whole bottom curve
  const path = [];
  for (let k = 0; k <= 40; k++) path.push(segP(2, 0.82 + 0.18 * k / 40));
  for (let k = 1; k <= 40; k++) path.push(segP(3, k / 40));
  for (let k = 1; k <= 40; k++) path.push(segP(4, 0.18 * k / 40));
  const L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  for (let k = 0; k < nLow; k++) {
    const want = L[L.length - 1] * (0.04 + 0.92 * k / (nLow - 1));
    let i = 1; while (i < L.length - 1 && L[i] < want) i++;
    const f = (want - L[i - 1]) / (L[i] - L[i - 1] || 1), x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, y = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f;
    const [ix, iy] = inward(x, y); low.push([x, y, ix, iy]);
  }
  return { up, low };
}
function gapeSeg(c, i) { const a = GP[(i + GP.length - 1) % GP.length], q = GP[i]; c.beginPath(); c.moveTo(a[a.length - 2], a[a.length - 1]); c.bezierCurveTo(q[0], q[1], q[2], q[3], q[4], q[5]); }
function gapePath(c, sx = 1, sy = 1) {
  const g = GAPE;
  c.save(); c.translate(g.cx, g.cy); c.scale(sx, sy); c.translate(-g.cx, -g.cy);
  c.beginPath();
  for (let i = 0; i < GP.length; i++) { const q = GP[i]; if (!i) c.moveTo(q[0], q[1]); else c.bezierCurveTo(q[0], q[1], q[2], q[3], q[4], q[5]); }
  c.closePath();
  c.restore();
}
// separable box blur, three passes (close to gaussian). Safari has no canvas filter.
export function blurCanvas(cv, r) {
  if (r < 0.5) return cv;
  const w = cv.width, h = cv.height, ctx = cv.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h), a = img.data, b = new Uint8ClampedArray(a.length);
  const rad = Math.max(1, Math.round(r * 0.9));
  const pass = (src, dst, horiz) => {
    const n = horiz ? w : h, m = horiz ? h : w, step = horiz ? 4 : w * 4, lineStep = horiz ? w * 4 : 4;
    const k = 1 / (rad * 2 + 1);
    for (let j = 0; j < m; j++) {
      const base = j * lineStep;
      for (let ch = 0; ch < 4; ch++) {
        let acc = 0;
        for (let i = -rad; i <= rad; i++) acc += src[base + Math.min(n - 1, Math.max(0, i)) * step + ch];
        for (let i = 0; i < n; i++) {
          dst[base + i * step + ch] = acc * k;
          acc += src[base + Math.min(n - 1, i + rad + 1) * step + ch] - src[base + Math.max(0, i - rad) * step + ch];
        }
      }
    }
  };
  for (let it = 0; it < 3; it++) { pass(a, b, true); pass(b, a, false); }
  ctx.putImageData(img, 0, 0);
  return cv;
}
// draw fn into a scratch canvas, blur it, then composite it onto c
function softDraw(c, r, fn, op = 'source-over') {
  const t = cnv(c.canvas.width, c.canvas.height), tc = t.getContext('2d', { willReadFrequently: true });
  fn(tc); blurCanvas(t, r);
  c.save(); c.globalCompositeOperation = op; c.drawImage(t, 0, 0); c.restore();
}

function facePath(c) {
  c.beginPath();
  c.moveTo(256, 58);
  c.bezierCurveTo(392, 58, 440, 168, 442, 268);
  c.bezierCurveTo(446, 352, 474, 396, 466, 470);
  c.bezierCurveTo(456, 566, 382, 664, 302, 728);
  c.bezierCurveTo(276, 748, 236, 748, 210, 728);
  c.bezierCurveTo(130, 664, 56, 566, 46, 470);
  c.bezierCurveTo(38, 396, 66, 352, 70, 268);
  c.bezierCurveTo(72, 168, 120, 58, 256, 58);
  c.closePath();
}
const blob = (c, x, y, rx, ry, col, a0, rot = 0) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, col.replace('A', a0)); g.addColorStop(1, col.replace('A', 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
};
function eyeOpening(c, ex, ey, s = 1) {
  c.beginPath();
  c.moveTo(ex - 40 * s, ey + 1);
  c.bezierCurveTo(ex - 26 * s, ey - 26 * s, ex + 22 * s, ey - 28 * s, ex + 41 * s, ey - 3);
  c.bezierCurveTo(ex + 26 * s, ey + 20 * s, ex - 22 * s, ey + 22 * s, ex - 40 * s, ey + 1);
  c.closePath();
}

function hair(c, h, r, { over = true } = {}) {
  // a centre part, hanks sweeping over the temples and hanging down past the jaw
  for (let k = 0; k < 340; k++) {
    const side = k % 2 ? 1 : -1;
    const x0 = 256 + side * (r() * 14), y0 = 8 + r() * 30;
    const spread = 120 + r() * 100;
    const xm = 256 + side * spread, ym = 70 + r() * 90;
    const edge = 256 + side * (192 + r() * 80);
    const yend = 380 + r() * 390;
    const tone = Math.floor(8 + r() * 26);
    c.strokeStyle = `rgba(${tone + 4},${tone + 2},${tone},${0.72 + r() * 0.26})`;
    c.lineWidth = 1.2 + r() * 3.4;
    c.beginPath(); c.moveTo(x0, y0);
    c.bezierCurveTo(xm, ym - 30, edge - side * 10, ym + 60, edge + side * (r() * 20), (ym + yend) / 2);
    c.quadraticCurveTo(edge + side * (r() - 0.3) * 30, yend - 60, edge + side * (r() - 0.5) * 50, yend);
    c.stroke();
  }
  // dense mass at the sides so the face reads as framed, not cut out
  for (const side of [-1, 1]) {
    const g = c.createLinearGradient(256 + side * 180, 0, 256 + side * 256, 0);
    g.addColorStop(0, 'rgba(10,9,8,0)'); g.addColorStop(0.75, 'rgba(10,9,8,.92)'); g.addColorStop(1, 'rgba(10,9,8,1)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(256, 0);
    c.quadraticCurveTo(256 + side * 150, 30, 256 + side * 200, 160);
    c.lineTo(256 + side * 222, 300); c.lineTo(256 + side * 214, 500); c.lineTo(256 + side * 236, 768);
    c.lineTo(256 + side * 256, 768); c.lineTo(256 + side * 256, 0); c.closePath(); c.fill();
  }
  // hairline: the scalp shows dark through the part
  const hl = c.createLinearGradient(0, 40, 0, 150);
  hl.addColorStop(0, 'rgba(12,10,9,.96)'); hl.addColorStop(1, 'rgba(12,10,9,0)');
  c.fillStyle = hl; c.beginPath(); c.ellipse(256, 60, 200, 95, 0, 0, Math.PI * 2); c.fill();
  if (over) {
    // a few loose strands stuck to the skin
    for (const [x0, y0, x1, y1, x2, y2, x3, y3] of [[220, 50, 196, 140, 214, 230, 168, 360], [296, 46, 322, 130, 304, 230, 352, 330]]) {
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = `rgba(14,12,10,${0.45 + k * 0.1})`; c.lineWidth = 0.8 + k * 0.3;
        c.beginPath(); c.moveTo(x0 + k * 2, y0); c.bezierCurveTo(x1 + k * 3, y1, x2 - k * 2, y2, x3 + k * 4, y3 + k * 6); c.stroke();
      }
    }
  }
}

function paintEyes(c, e, r) {
  for (const [ex, ey, sc] of EYES) {
    // nothing in these lids: no crease of a frown, no lift of surprise. Heavy, still, a little low.
    c.save();
    c.strokeStyle = 'rgba(40,32,28,.5)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(ex - 44 * sc, ey - 4); c.quadraticCurveTo(ex, ey - 36 * sc, ex + 46 * sc, ey - 8); c.stroke();
    c.strokeStyle = 'rgba(40,32,28,.4)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(ex - 32 * sc, ey + 25 * sc); c.quadraticCurveTo(ex, ey + 34 * sc, ex + 34 * sc, ey + 22 * sc); c.stroke();
    c.restore();
    softDraw(c, 2, (t) => { eyeOpening(t, ex, ey + 1, sc * 1.05); t.strokeStyle = 'rgba(70,46,42,.6)'; t.lineWidth = 3; t.stroke(); });
    // the opening is cut out: the eyeball behind it shows through
    c.save(); c.globalCompositeOperation = 'destination-out'; eyeOpening(c, ex, ey, sc * 0.9); c.fill(); c.restore();
    // the upper lid comes down over the top third of it, flat and slack
    c.save(); eyeOpening(c, ex, ey, sc * 0.92); c.clip();
    const lg = c.createLinearGradient(0, ey - 26 * sc, 0, ey - 6 * sc);
    lg.addColorStop(0, 'rgba(60,54,46,1)'); lg.addColorStop(0.85, 'rgba(48,42,36,1)'); lg.addColorStop(1, 'rgba(20,16,13,1)');
    c.fillStyle = lg; c.beginPath(); c.moveTo(ex - 50 * sc, ey - 40 * sc); c.lineTo(ex + 50 * sc, ey - 40 * sc); c.lineTo(ex + 50 * sc, ey - 7 * sc);
    c.quadraticCurveTo(ex, ey - 3 * sc, ex - 50 * sc, ey - 5 * sc); c.closePath(); c.fill();
    c.restore();
    c.strokeStyle = 'rgba(16,12,10,.9)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(ex - 38 * sc, ey - 4 * sc); c.quadraticCurveTo(ex, ey - 2 * sc, ex + 38 * sc, ey - 6 * sc); c.stroke();
  }
}

// variant: 'grin' | 'slack' | 'ref'
export function paintFace(variant = 'grin', seed = 41) {
  const r = mulberry32(seed);
  const C = cnv(FW, FH), H = cnv(FW, FH), E = cnv(FW, FH);
  const c = C.getContext('2d', { willReadFrequently: true }), h = H.getContext('2d', { willReadFrequently: true }), e = E.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, FW, FH);
  // the faintest pallor: in real darkness the face is still a pale shape before it is anything else
  e.save(); facePath(e); e.clip();
  const pg = e.createRadialGradient(256, 340, 20, 256, 380, 300);
  // (kept as faint as before: the emissive strength went up for the eyes, so the pallor came down to match)
  pg.addColorStop(0, '#11100e'); pg.addColorStop(0.6, '#0b0a09'); pg.addColorStop(1, '#000');
  e.fillStyle = pg; e.fillRect(0, 0, FW, FH); e.restore();
  h.fillStyle = '#000'; h.fillRect(0, 0, FW, FH);
  const slack = variant === 'slack';
  // ---------- skin ----------
  c.save(); facePath(c); c.clip();
  const base = c.createRadialGradient(256, 330, 40, 256, 400, 380);
  // pale: waxy, bloodless, a little grey-yellow, lighter than anything else in the building
  base.addColorStop(0, '#a29b8d'); base.addColorStop(0.55, '#8c8578'); base.addColorStop(1, '#5f594f');
  c.fillStyle = base; c.fillRect(0, 0, FW, FH);
  for (let i = 0; i < 220; i++) {
    const col = ['rgba(110,104,88,A)', 'rgba(150,132,118,A)', 'rgba(116,132,120,A)', 'rgba(90,84,70,A)'][i % 4];
    blob(c, r() * FW, 60 + r() * 690, 8 + r() * 40, 8 + r() * 40, col, 0.05 + r() * 0.08, r() * 3);
  }
  // baked form: forehead, sockets, temples, cheekbones, the hollows under them, nose, chin
  blob(c, 256, 150, 170, 90, 'rgba(215,208,190,A)', 0.28);
  for (const [ex, ey, k] of [[EYE_L[0], EYE_L[1], 1], [EYE_R[0], EYE_R[1], 1.03]]) {
    c.save(); c.translate(ex, ey + 4); c.scale(80 * k, 60 * k);
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    sg.addColorStop(0, 'rgba(14,10,8,.95)'); sg.addColorStop(0.5, 'rgba(18,13,10,.75)'); sg.addColorStop(1, 'rgba(24,18,14,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  }
  blob(c, EYE_L[0] + 4, EYE_L[1] - 36, 74, 20, 'rgba(18,13,10,A)', 0.6);
  blob(c, EYE_R[0] - 4, EYE_R[1] - 36, 76, 20, 'rgba(18,13,10,A)', 0.6);
  blob(c, 80, 250, 46, 90, 'rgba(30,25,20,A)', 0.45); blob(c, 432, 246, 46, 90, 'rgba(30,25,20,A)', 0.45);
  blob(c, 118, 372, 62, 34, 'rgba(228,218,198,A)', 0.3, -0.3); blob(c, 394, 368, 62, 34, 'rgba(228,218,198,A)', 0.3, 0.3);
  blob(c, 102, 520, 60, 110, 'rgba(28,22,18,A)', 0.5, 0.25); blob(c, 410, 516, 60, 110, 'rgba(28,22,18,A)', 0.5, -0.25);
  blob(c, 256, 365, 14, 80, 'rgba(225,216,198,A)', 0.24);
  blob(c, 232, 380, 18, 72, 'rgba(40,32,26,A)', 0.2); blob(c, 280, 380, 18, 72, 'rgba(40,32,26,A)', 0.2);
  blob(c, 256, 430, 26, 18, 'rgba(228,216,198,A)', 0.3);
  blob(c, 256, 690, 50, 34, 'rgba(210,200,182,A)', 0.25);
  // nostrils and the wings of the nose
  for (const sx of [-1, 1]) { blob(c, 256 + sx * 26, 442, 16, 14, 'rgba(40,30,24,A)', 0.45); blob(c, 256 + sx * 15, 451, 10, 5, 'rgba(8,5,4,A)', 0.9, sx * 0.4); }
  // veins
  for (let k = 0; k < 16; k++) {
    let x = k % 2 ? 80 + r() * 60 : 372 + r() * 60, y = 120 + r() * 200;
    c.strokeStyle = `rgba(70,84,104,${0.1 + r() * 0.14})`; c.lineWidth = 0.8 + r();
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 18; y += 6 + r() * 12; c.lineTo(x, y); }
    c.stroke();
  }
  // inner edge darkening so the face rounds off into the hair
  const edge = c.createRadialGradient(256, 380, 160, 256, 400, 360);
  edge.addColorStop(0, 'rgba(40,36,30,0)'); edge.addColorStop(1, 'rgba(40,36,30,.6)');
  c.fillStyle = edge; c.fillRect(0, 0, FW, FH);
  c.restore();
  // mottling through the whole skin
  {
    const img = c.getImageData(0, 0, FW, FH), d = img.data;
    const n = fbm(FW, FH, 6, 5, seed + 7, 0.55), n2 = fbm(FW, FH, 40, 2, seed + 9, 0.5);
    for (let i = 0; i < FW * FH; i++) {
      if (!d[i * 4 + 3]) continue;
      const f = 0.91 + n[i] * 0.13 + (n2[i] - 0.5) * 0.05;
      d[i * 4] *= f; d[i * 4 + 1] *= f; d[i * 4 + 2] *= f * 0.98;
    }
    c.putImageData(img, 0, 0);
  }
  // a composite of a lot of faces: soft
  {
    blurCanvas(C, 1.4);
  }
  // ---------- relief ----------
  h.save(); facePath(h); h.clip();
  h.fillStyle = '#7a7a7a'; h.fillRect(0, 0, FW, FH);
  blob(h, 256, 180, 190, 140, 'rgba(255,255,255,A)', 0.35);
  blob(h, 256, 258, 150, 22, 'rgba(255,255,255,A)', 0.3);
  for (const [ex, ey] of [EYE_L, EYE_R]) { blob(h, ex, ey + 4, 80, 58, 'rgba(0,0,0,A)', 0.9); blob(h, ex, ey - 40, 80, 18, 'rgba(255,255,255,A)', 0.5); }
  blob(h, 256, 370, 18, 86, 'rgba(255,255,255,A)', 0.7);
  blob(h, 256, 432, 26, 18, 'rgba(255,255,255,A)', 0.7);
  for (const sx of [-1, 1]) { blob(h, 256 + sx * 17, 452, 7, 5, 'rgba(0,0,0,A)', 0.9); blob(h, 256 + sx * 136, 372, 60, 32, 'rgba(255,255,255,A)', 0.55, sx * 0.3); blob(h, 256 + sx * 150, 520, 56, 100, 'rgba(0,0,0,A)', 0.5, -sx * 0.25); blob(h, 256 + sx * 176, 250, 40, 80, 'rgba(0,0,0,A)', 0.4); }
  blob(h, 256, 690, 54, 36, 'rgba(255,255,255,A)', 0.4);
  h.restore();

  // ---------- mouth ----------
  if (variant === 'slack') {
    // closed: long, sagging at the corners
    const sag = 1;
    c.strokeStyle = 'rgba(30,20,16,.9)'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(186, 512); c.bezierCurveTo(220, 512 + 22 * sag, 292, 512 + 22 * sag, 326, 510); c.stroke();
    c.strokeStyle = 'rgba(120,98,90,.6)'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(196, 519); c.bezierCurveTo(226, 523 + 22 * sag, 286, 523 + 22 * sag, 316, 517); c.stroke();
    if (slack) {
      c.strokeStyle = 'rgba(60,46,40,.45)'; c.lineWidth = 1.5;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(256 + sx * 72, 516); c.quadraticCurveTo(256 + sx * 86, 580, 256 + sx * 70, 650); c.stroke(); }
    }
    blob(h, 256, 516, 80, 10, 'rgba(0,0,0,A)', 0.5);
  } else {
    // skin pulled taut down both sides of the opening, hollows beyond, the chin dragged long
    // the jaw just hangs: skin drawn thin down both sides of the opening, hollows beyond, nothing pulled up
    blob(c, 140, 610, 18, 120, 'rgba(176,168,152,A)', 0.22, 0.06);
    blob(c, 378, 610, 18, 120, 'rgba(176,168,152,A)', 0.22, -0.06);
    blob(c, 108, 590, 34, 150, 'rgba(30,24,20,A)', 0.45, 0.1);
    blob(c, 410, 590, 34, 150, 'rgba(30,24,20,A)', 0.45, -0.1);
    blob(c, 256, 728, 62, 16, 'rgba(214,204,186,A)', 0.22);
    blob(c, 256, 712, 70, 10, 'rgba(22,16,12,A)', 0.4);
    blob(h, 140, 610, 22, 120, 'rgba(255,255,255,A)', 0.35, 0.06); blob(h, 378, 610, 22, 120, 'rgba(255,255,255,A)', 0.35, -0.06);
    // fine creases dragged down from the corners and along the stretched cheeks
    for (const [cx, sx] of [[170, -1], [344, 1]]) {
      for (let k = 0; k < 7; k++) {
        const x0 = cx + sx * (2 + r() * 8), y0 = GAPE.corner + 4 + k * 14 + r() * 8;
        const len = 18 + r() * 30;
        c.strokeStyle = `rgba(36,27,22,${0.16 + r() * 0.2})`; c.lineWidth = 0.9 + r() * 0.8;
        c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + sx * len * 0.5, y0 + len * 0.4, x0 + sx * len * 0.7, y0 + len); c.stroke();
      }
    }
    // lips: thin, pale, stretched to nothing at the corners
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (const [i, w] of [[1, 3], [2, 4], [3, 6], [4, 4]]) { gapeSeg(c, i); c.lineWidth = w; c.strokeStyle = 'rgba(78,64,58,.65)'; c.stroke(); }
    gapePath(c, 1.008, 1.008); c.lineWidth = 2; c.strokeStyle = 'rgba(30,18,16,.9)'; c.stroke();
    // the corners have split a little
    for (const [x, y, sx] of [[170, 492, -1], [344, 498, 1]]) {
      c.strokeStyle = 'rgba(26,14,12,.85)'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sx * 9, y + 4, x + sx * 15, y + 13); c.stroke();
      c.strokeStyle = 'rgba(150,118,108,.35)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x + sx * 2, y + 3); c.quadraticCurveTo(x + sx * 10, y + 8, x + sx * 15, y + 16); c.stroke();
    }
    // inside: a thin band of wet dark gum at the rim (the teeth are set in it, body.js), then nothing at all
    c.save(); gapePath(c); c.clip();
    c.fillStyle = '#1a0807'; c.fillRect(90, 430, 336, 300);
    gapePath(c, 0.985, 0.985); c.lineWidth = 7; c.strokeStyle = 'rgba(52,22,20,.95)'; c.stroke();
    c.restore();
    softDraw(c, 2, (t) => { gapePath(t, 0.955, 0.962); t.fillStyle = '#000'; t.fill(); }, 'destination-out');
    h.save(); gapePath(h); h.fillStyle = '#000'; h.fill(); h.restore();
  }
  // averaged: the features sit a few pixels apart from themselves
  {
    const tmp = cnv(FW, FH); tmp.getContext('2d').drawImage(C, 0, 0);
    c.save(); facePath(c); c.clip();
    c.globalAlpha = 0.13; c.drawImage(tmp, 5, -3); c.drawImage(tmp, -4, 4); c.globalAlpha = 1;
    c.restore();
  }
  // eyes over everything below them
  if (variant === 'ref') {
    c.fillStyle = '#6d6d6d'; c.fillRect(92, 252, 330, 96);
    c.fillStyle = '#2a2a2a'; c.font = 'bold 15px Arial'; c.textAlign = 'center'; c.fillText('EYE REGION EXCLUDED', 256, 306);
  } else paintEyes(c, e, r);
  // (no hair: the head is bare, and the face's edge meets the head's own skin, painted to match)
  if (false) {
    const img = c.getImageData(0, 0, FW, FH), d = img.data, rr = mulberry32(seed + 5);
    const fm = cnv(FW, FH), fc = fm.getContext('2d', { willReadFrequently: true });
    facePath(fc); fc.fillStyle = '#fff'; fc.fill();
    const fd = fc.getImageData(0, 0, FW, FH).data;
    const col = new Float32Array(FW);
    for (let x = 0, v = 0; x < FW; x++) { if (x % 3 === 0) v = rr(); col[x] = v; }
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const i = (y * FW + x) * 4; if (!d[i + 3] || fd[i + 3] > 200) continue;
      const ex = (x - 256) / (232 + col[x] * 18), ey = (y - 392) / (378 + col[x] * 60 - (y > 392 ? 90 * col[(x * 7) % FW] : 0));
      const r2 = ex * ex + ey * ey;
      const k = r2 < 0.78 ? 1 : Math.max(0, 1 - (r2 - 0.78) / 0.22);
      // the face itself is never trimmed
      d[i + 3] = Math.min(d[i + 3], Math.round(k * 255));
    }
    c.putImageData(img, 0, 0);
  }
  // grain
  {
    const img = c.getImageData(0, 0, FW, FH), d = img.data, rr = mulberry32(seed + 99);
    const pores = fbm(FW, FH, 96, 2, seed + 31, 0.5);
    for (let i = 0; i < FW * FH; i++) { if (!d[i * 4 + 3]) continue; const f = 0.9 + pores[i] * 0.2; const v = (rr() - 0.5) * 12; d[i * 4] = d[i * 4] * f + v; d[i * 4 + 1] = d[i * 4 + 1] * f + v; d[i * 4 + 2] = d[i * 4 + 2] * f + v; }
    c.putImageData(img, 0, 0);
  }
  return { C, H, E };
}

const cache = {};
export function faceTextures(variant = 'grin') {
  if (cache[variant]) return cache[variant];
  const { C, H, E } = paintFace(variant);
  const map = new THREE.CanvasTexture(C); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  // relief: soften, then normals
  const hb = cnv(FW / 2, FH / 2), hc = hb.getContext('2d', { willReadFrequently: true });
  hc.drawImage(H, 0, 0, FW / 2, FH / 2); blurCanvas(hb, 1.5);
  const d = hc.getImageData(0, 0, FW / 2, FH / 2).data, hh = new Float32Array((FW / 2) * (FH / 2));
  for (let i = 0; i < hh.length; i++) hh[i] = d[i * 4] / 255;
  const normal = new THREE.CanvasTexture(normalFromHeight(hh, FW / 2, FH / 2, 3.2));
  const emis = new THREE.CanvasTexture(E); emis.colorSpace = THREE.SRGBColorSpace;
  cache[variant] = { map, normal, emis, canvas: C };
  return cache[variant];
}

// a print of the reference composite, for the document on 15
export function refFaceURL() {
  const { C } = paintFace('ref', 41);
  const o = cnv(FW, FH), c = o.getContext('2d');
  // a flat grey studio backdrop, the way an ID photo is taken; the open mouth prints black
  const bg = c.createRadialGradient(FW / 2, FH * 0.42, 40, FW / 2, FH * 0.5, FH * 0.7);
  bg.addColorStop(0, '#8a8984'); bg.addColorStop(1, '#4e4d4a');
  c.fillStyle = bg; c.fillRect(0, 0, FW, FH);
  gapePath(c, 0.86, 0.9); c.fillStyle = '#050505'; c.fill();
  c.drawImage(C, 0, 0);
  return o.toDataURL('image/jpeg', 0.82);
}
