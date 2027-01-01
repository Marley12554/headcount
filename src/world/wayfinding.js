// Finding your way: map boards, big door signs, names painted on the tunnel walls, and a line painted on the floor.
//
//   const W = new Wayfinding({ code: 'B2', name: 'MECHANICAL', map, foot, rooms: [...] });
//   W.board({ x, y, z, ry });            // a floor map, turned so "up" is the way you're facing
//   W.sign({ text: ['GENERATOR'], x, y, z, ry });       // or flag: true, sticking out from the wall
//   W.painted({ text: 'WEST TUNNEL', x, y, z, ry });
//   W.line([[x, z], ...], { text: 'GENERATOR', color: LINE.red, names: [[4]] });   // a painted line with arrows in it
//   W.finish(B);                         // before B.finish(group)
//
// x, y, z: the middle of the thing, on the face of the wall (y 0 is this floor's floor). ry: the way it faces, as in
// Builder.plane (0 faces +z, PI / 2 faces +x). Everything on a floor shares two pictures, one for what's printed and
// one for what's painted, so however many signs there are they cost two draws, plus one for the line.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { cnv, fbm, tex } from '../render/textures.js';
import { noise } from '../render/sheets.js';

export const SIGN_RED = '#9c2a1e'; // the generator key's tag
// floor paint. Red is the generator's, like the tag on its key; the rest keep well clear of the other keys' colours
export const LINE = { red: '#c03a2b', orange: '#c9681f', white: '#cbc8ba', violet: '#9266bd' };
const PAINTS = Object.values(LINE);
// a path moved sideways by d (to the left of the way it leads), its corners kept square: the lanes of a bundle
export function lane(pts, d) {
  const dir = (i) => { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, n = pts.length;
  return pts.map(([x, z], i) => { const p = dir(Math.max(0, i - 1)), q = dir(Math.min(n - 2, i)), k = d / (1 + p[0] * q[0] + p[1] * q[1]); return [x + (p[1] + q[1]) * k, z - (p[0] + q[0]) * k]; });
}
const FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';
const DARK = '#212426', PALE = '#d9d4c6';
// the boards are dark with pale print: a flashlight held on a pale one turns all of it to glare, names included
const BOARD = '#15181a', WALL = '#a9a698', HEAD = '#0c0e0f', HERE = '#e0452c', NAME = '#e4dfd0';
const FILL = { hall: '#33383a', tunnel: '#34402f', room: '#1f3038', stair: '#1f5a35', lift: '#24486b', closed: '#1b1d1e', none: '#1b1d1e' };
const PXM = 850; // map boards: pixels a metre, about what an iPhone shows from arm's length
const WALLS = '#GWXe', bold = (px) => `bold ${px}px ${FONT}`;

// ---------- the pictures ----------
let mctx = null;
const measure = (s, px, track = 0) => { mctx = mctx || cnv(8, 8).getContext('2d'); mctx.font = bold(100); return mctx.measureText(s).width * px / 100 + track * px * Math.max(0, s.length - 1); };
function put(c, s, x, y, px, { align = 'center', fill = PALE, track = 0 } = {}) {
  c.font = bold(px); c.fillStyle = fill; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  let q = x - (align === 'center' ? measure(s, px, track) / 2 : align === 'right' ? measure(s, px, track) : 0);
  const b = y + px * 0.358; // capitals are 0.716 of the size: this puts their middle on y
  if (!track) { c.fillText(s, q, b); return; }
  for (const ch of s) { c.fillText(ch, q, b); q += measure(ch, px) + track * px; }
}
// a fat arrow in a square of side s about (x, y). a: 0 points up, turning clockwise
function arrow(c, x, y, s, a, fill) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.fillStyle = fill; c.beginPath();
  for (const [i, [u, v]] of [[0, -0.48], [0.4, -0.04], [0.15, -0.04], [0.15, 0.48], [-0.15, 0.48], [-0.15, -0.04], [-0.4, -0.04]].entries()) i ? c.lineTo(u, v) : c.moveTo(u, v);
  c.fill(); c.restore();
}
function marker(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.moveTo(x, y - r * 1.1); c.lineTo(x + r * 0.86, y + r * 0.9); c.lineTo(x, y + r * 0.42); c.lineTo(x - r * 0.86, y + r * 0.9); c.fill(); }
function stairIcon(c, x, y, s, fill) {
  c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s, s); c.fillStyle = fill; c.beginPath(); c.moveTo(0, 1); c.lineTo(0, 0.78);
  for (let k = 0; k < 4; k++) { c.lineTo(k * 0.25, 0.78 - k * 0.25); c.lineTo(k * 0.25 + 0.25, 0.78 - k * 0.25); }
  c.lineTo(1, 1); c.fill(); c.restore();
}
function liftIcon(c, x, y, s, fill) {
  c.fillStyle = fill;
  for (const [d, k] of [[-1, 1], [1, -1]]) { const cx = x + d * s * 0.24; c.beginPath(); c.moveTo(cx, y - k * s * 0.34); c.lineTo(cx + s * 0.2, y + k * s * 0.24); c.lineTo(cx - s * 0.2, y + k * s * 0.24); c.fill(); }
}
// years of hands, trolleys and damp: a soft uneven film, a few fine scratches, darker at the edges
function age(c, x, y, w, h, seed, k = 1) {
  const r = mulberry32(seed), sw = Math.max(16, w >> 3), sh = Math.max(16, h >> 3), n = fbm(sw, sh, Math.max(2, Math.round(sw / 24)), 4, seed);
  const f = cnv(sw, sh), fc = f.getContext('2d'), im = fc.createImageData(sw, sh);
  for (let j = 0, i = 0; j < sh; j++) for (let q = 0; q < sw; q++, i++) {
    const e = Math.min(q, sw - 1 - q, j, sh - 1 - j) / 6;
    const v = Math.max(0, n[i] - 0.42) * 0.9 + Math.max(0, 1 - e) * 0.12;
    im.data[i * 4] = 34; im.data[i * 4 + 1] = 27; im.data[i * 4 + 2] = 16; im.data[i * 4 + 3] = Math.min(255, v * 255 * k);
  }
  fc.putImageData(im, 0, 0); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.drawImage(f, x, y, w, h);
  for (let i = 0; i < 7 * k; i++) {
    const a = x + r() * w, b = y + r() * h, l = (0.05 + r() * 0.14) * w, t = (r() - 0.5) * 0.9;
    c.strokeStyle = r() < 0.5 ? `rgba(240,236,220,${0.05 + r() * 0.12})` : `rgba(20,16,10,${0.06 + r() * 0.14})`; c.lineWidth = 0.6 + r();
    c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + l * 0.5, b + l * t * 0.4, a + l, b + l * t); c.stroke();
  }
  c.restore();
}
// paint that has worn: takes a canvas's alpha down by a rough, uneven mask
function wear(cv, seed, amount) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, im = c.getImageData(0, 0, w, h), d = im.data, n = (px, oct, sd) => noise(w, h, Math.max(2, Math.round(w / px)), Math.max(2, Math.round(h / px)), oct, sd, 0.6);
  const big = n(130, 3, seed), fine = n(22, 4, seed + 9);
  for (let i = 0; i < big.length; i++) d[i * 4 + 3] *= 0.95 * Math.max(0.05, Math.min(1, (big[i] * 0.62 + fine[i] * 0.78 + 2.3 - amount * 1.6) / 0.45));
  c.putImageData(im, 0, 0);
}

// ---------- the map ----------
// a floor's letters, as MapDraw writes them, looked up by world cell. (x0, z0): the world cell the first letter stands
// on, either may be negative. foot: the ground the floor covers, as Floor.foot; anything past it isn't on the map
class Plan {
  constructor({ rows, x0 = 0, z0 = 0, foot = null }) {
    Object.assign(this, { x0, z0, foot, x1: x0 + Math.max(...rows.map((r) => r.length)), z1: z0 + rows.length }); // x1, z1: just past the end
    this.rows = foot ? rows.map((r, j) => [...r].map((c, i) => (foot.some(([a, b, d, e]) => x0 + i + 1 > a && x0 + i < d && z0 + j + 1 > b && z0 + j < e) ? c : ' ')).join('')) : rows;
  }
  at(x, z) { const r = this.rows[z - this.z0]; return (r && r[x - this.x0]) || ' '; }
  solid(x, z) { return WALLS.includes(this.at(x, z)) || this.at(x, z) === ' '; }
  kind(x, z) { const c = this.at(x, z); return this.solid(x, z) ? 'wall' : c === 's' ? 'stair' : c === 'v' ? 'lift' : c === '.' ? 'open' : c === 'H' ? 'shutter' : 'door'; }
  // every open cell reached from a cell without going through a door
  region(x, z) {
    const k = this.kind(x, z), seen = new Set(), q = [[x, z]]; if (k === 'wall') return seen;
    const same = (a, b) => { const t = this.kind(a, b); return t === k || (k === 'open' && t === 'shutter'); };
    while (q.length) { const [a, b] = q.pop(), id = a + ',' + b; if (seen.has(id) || !same(a, b)) continue; seen.add(id); q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    return seen;
  }
}
const planOf = (m, foot) => new Plan({ rows: typeof m.rows === 'function' ? m.rows() : m.rows, x0: m.x0, z0: m.z0, foot });
// where a room's name goes and how big: the largest letters that fit clear of the walls, on one to three lines, as
// near the middle of the room as that size allows. Works on cells turned the way the map is drawn
function fitLabel(cells, text, S, max, min) {
  const xs = cells.map((p) => p[0]), ys = cells.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1;
  const g = new Int32Array((w + 1) * (h + 1)), on = new Uint8Array(w * h);
  for (const [x, y] of cells) on[(y - y0) * w + x - x0] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[(y + 1) * (w + 1) + x + 1] = on[y * w + x] + g[y * (w + 1) + x + 1] + g[(y + 1) * (w + 1) + x] - g[y * (w + 1) + x];
  const full = (a, b, c, d) => a >= 0 && b >= 0 && c <= w && d <= h && g[d * (w + 1) + c] - g[b * (w + 1) + c] - g[d * (w + 1) + a] + g[b * (w + 1) + a] === (c - a) * (d - b);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length + 0.5 - x0, my = ys.reduce((a, b) => a + b, 0) / ys.length + 0.5 - y0, words = text.split(' '), ways = [[text]];
  for (let i = 1; i < words.length; i++) { ways.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]); for (let j = i + 1; j < words.length; j++) ways.push([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]); }
  for (let px = max; px >= min; px--) {
    let best = null;
    for (const lines of ways) {
      const tw = (Math.max(...lines.map((l) => measure(l, px))) + px * 0.4) / S, th = (lines.length * px * 1.08 + px * 0.25) / S;
      for (let y = th / 2; y <= h - th / 2; y += 0.25) for (let x = tw / 2; x <= w - tw / 2; x += 0.25) {
        if (!full(Math.floor(x - tw / 2 + 1e-6), Math.floor(y - th / 2 + 1e-6), Math.ceil(x + tw / 2 - 1e-6), Math.ceil(y + th / 2 - 1e-6))) continue;
        const d = Math.hypot(x - mx, y - my) + lines.length * 0.3; if (!best || d < best.d) best = { d, x: x + x0, y: y + y0, px, lines };
      }
    }
    if (best) return best;
  }
  return null;
}
// draws the board's face. face: the way you look at it, [dx, dz], which is up on the map
function drawBoard(W, { w, h, here, face, seed, note }) {
  const cv = cnv(Math.round(w * PXM), Math.round(h * PXM)), c = cv.getContext('2d'), CW = cv.width, CH = cv.height, P = W.plan, pad = Math.round(CH * 0.03);
  c.fillStyle = BOARD; c.fillRect(0, 0, CW, CH);
  // the heading
  const hb = Math.round(CH * 0.125); c.fillStyle = HEAD; c.fillRect(0, 0, CW, hb);
  put(c, W.code, pad, hb * 0.53, hb * 0.86, { align: 'left', fill: PALE });
  put(c, W.name, pad + measure(W.code, hb * 0.86) + hb * 0.35, hb * 0.53, hb * 0.42, { align: 'left', fill: PALE, track: 0.03 });
  // turned so the way you're facing is up
  const [fx, fz] = face, rx = -fz, rz = fx, kw = Math.round(CW * 0.235), bx = pad, by = hb + pad, bw = CW - kw - pad * 2, bh = CH - by - pad;
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) if (P.at(x, z) !== ' ') for (const [a, b] of [[x, z], [x + 1, z + 1]]) { const u = a * rx + b * rz, v = -(a * fx + b * fz); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const S = Math.min(bw / (u1 - u0), bh / (v1 - v0)), ox = bx + (bw - (u1 - u0) * S) / 2 - u0 * S, oy = by + (bh - (v1 - v0) * S) / 2 - v0 * S;
  const at = (x, z) => [ox + (x * rx + z * rz) * S, oy - (x * fx + z * fz) * S];
  const cell = (x, z, g = 0.6) => { const [a, b] = at(x, z), [d, e] = at(x + 1, z + 1); c.fillRect(Math.min(a, d) - g / 2, Math.min(b, e) - g / 2, S + g, S + g); };
  // the rooms
  const owner = new Map(), rooms = W.rooms.map((r) => ({ ...r, cells: [...P.region(r.at[0], r.at[1])].map((s) => s.split(',').map(Number)) }));
  for (const r of rooms) if ((r.kind === 'stair' || r.kind === 'lift') && P.kind(...r.at) !== r.kind) r.cells = []; // (a stairwell that isn't there)
  const boxed = (r, [x, z]) => !r.box || (x >= r.box[0] && z >= r.box[1] && x <= r.box[2] && z <= r.box[3]);
  for (const r of rooms) for (const p of r.cells) if (boxed(r, p) || !owner.has(p + '')) owner.set(p + '', boxed(r, p) ? r : { kind: r.kind === 'room' || !r.kind ? 'hall' : r.kind });
  for (const g of [S, 0.6]) for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) { // first spread half way into the walls, then exactly
    const k = P.kind(x, z); if (k === 'wall' || k === 'door') continue; // (a doorway takes the colour of the rooms either side)
    const r = owner.get(x + ',' + z); c.fillStyle = k === 'stair' ? FILL.stair : k === 'lift' ? FILL.lift : r ? FILL[r.kind || 'room'] : k === 'open' ? FILL.none : FILL.hall; cell(x, z, g);
  }
  // rooms the board says nothing about: hatched
  c.save(); c.beginPath();
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) { if (P.kind(x, z) !== 'open') continue; const r = owner.get(x + ',' + z); if (r && r.kind !== 'closed') continue; const [a, b] = at(x, z), [d, e] = at(x + 1, z + 1); c.rect(Math.min(a, d) - S / 2, Math.min(b, e) - S / 2, S * 2, S * 2); }
  c.clip('nonzero'); c.strokeStyle = 'rgba(150,146,132,0.3)'; c.lineWidth = Math.max(1, S * 0.12);
  for (let q = -CH; q < CW; q += S * 0.75) { c.beginPath(); c.moveTo(q, CH); c.lineTo(q + CH, 0); c.stroke(); }
  c.restore();
  // the painted lines, spread a little so each can be told from the next
  for (const l of W.lines) { c.strokeStyle = l.color; c.lineWidth = Math.max(3, S * 0.27); c.lineJoin = 'miter'; c.lineCap = 'butt'; c.beginPath(); l.map.forEach((p, i) => { const q = at(...p); i ? c.lineTo(...q) : c.moveTo(...q); }); c.stroke(); }
  // the walls: thin, down the middle of their cells, joined up. Doors are the gaps in them
  const t = 0.16, bar = (x0, z0, x1, z1) => { const [a, b] = at(x0, z0), [d, e] = at(x1, z1); const X = Math.floor(Math.min(a, d) + 0.3), Y = Math.floor(Math.min(b, e) + 0.3); c.fillRect(X, Y, Math.ceil(Math.max(a, d) - 0.3) - X, Math.ceil(Math.max(b, e) - 0.3) - Y); };
  const inside = (x, z) => P.at(x, z) !== ' ', wall = (x, z) => inside(x, z) && P.solid(x, z), open = (x, z) => inside(x, z) && !P.solid(x, z);
  c.fillStyle = WALL;
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) {
    if (!wall(x, z)) continue;
    // deep in solid ground there's nothing to outline
    let near = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (open(x + a, z + b)) near = true;
    if (!near) { c.fillStyle = '#0e1011'; cell(x, z); c.fillStyle = WALL; }
  }
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) {
    if (!wall(x, z)) continue; const a = x + 0.5, b = z + 0.5;
    bar(a - t, b - t, a + t, b + t);
    if (wall(x + 1, z)) bar(a, b - t, a + 1, b + t);
    if (wall(x, z + 1)) bar(a - t, b, a + t, b + 1);
  }
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) {
    const k = P.kind(x, z); if (k !== 'door' && k !== 'shutter') continue;
    const across = wall(x - 1, z) || wall(x + 1, z) || P.kind(x - 1, z) === k, a = x + 0.5, b = z + 0.5; // the wall it's in runs along x
    if (k === 'door') { const j = 0.36; for (const s of [-1, 1]) across ? bar(a + s * 0.5, b - t, a + s * j, b + t) : bar(a - t, b + s * 0.5, a + t, b + s * j); } // the jambs
    else for (const s of [-0.25, 0.25]) across ? bar(a + s - 0.14, b - t * 0.6, a + s + 0.14, b + t * 0.6) : bar(a - t * 0.6, b + s - 0.14, a + t * 0.6, b + s + 0.14);
  }
  c.fillStyle = '#4a4942'; // solid lumps: between walls that touch
  for (let z = P.z0; z < P.z1; z++) for (let x = P.x0; x < P.x1; x++) if (wall(x, z) && wall(x + 1, z) && wall(x, z + 1) && wall(x + 1, z + 1)) bar(x + 0.5, z + 0.5, x + 1.5, z + 1.5);
  // the names. One too long for its room gets a number, and its name goes in the key
  const key = [], named = [], max = Math.round(CH * 0.033), min = Math.round(CH * 0.0185);
  const taken = new Set();
  for (const l of W.lines) for (let i = 1; i < l.map.length; i++) { const [a, b] = l.map[i - 1], [d, e] = l.map[i], n = Math.ceil(Math.hypot(d - a, e - b) * 4); for (let q = 0; q <= n; q++) taken.add(Math.floor(a + (d - a) * q / n) + ',' + Math.floor(b + (e - b) * q / n)); }
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add(Math.floor(here[0]) + a + ',' + (Math.floor(here[1]) + b));
  for (const r of rooms) {
    if (!r.text || !r.cells.length) continue;
    const mine = r.cells.filter((q) => boxed(r, q)), free = mine.filter((q) => !taken.has(q + ''));
    const turned = (free.length ? free : mine).map(([x, z]) => { const u = (x + 0.5) * rx + (z + 0.5) * rz, v = -((x + 0.5) * fx + (z + 0.5) * fz); return [Math.round(u - 0.5), Math.round(v - 0.5)]; });
    const fill = NAME;
    let f = fitLabel(turned, r.text, S, r.big ? Math.round(max * 1.25) : max, min);
    if (!f && r.short) f = fitLabel(turned, r.short, S, max * 1.3 | 0, min);
    if (!f) { key.push(r.text); f = fitLabel(turned, String(key.length), S, max, min) || { x: turned[0][0] + 0.5, y: turned[0][1] + 0.5, px: min, lines: [String(key.length)] }; }
    const fw = Math.max(...f.lines.map((l) => measure(l, f.px))) / 2, fh = f.lines.length * f.px * 0.54; named.push([r.text, ox + f.x * S - fw, oy + f.y * S - fh, ox + f.x * S + fw, oy + f.y * S + fh]);
    f.lines.forEach((l, i) => put(c, l, ox + f.x * S, oy + (f.y * S) + (i - (f.lines.length - 1) / 2) * f.px * 1.08, f.px, { fill }));
  }
  // you are here: an arrowhead pointing the way you're facing
  const [hx, hy] = at(...here), hr = Math.max(13, S * 0.95); marker(c, hx, hy, hr * 1.42, '#f4efe0'); marker(c, hx, hy, hr, '#c22f1a');
  // the key
  let y = by + pad * 0.6; const kx = CW - kw, kp = Math.round(CH * (key.length > 4 ? 0.0235 : 0.029)), step = kp * 1.95, tx = kx + kp * 1.9;
  const row = (icon, s) => { icon(kx + kp * 0.75, y); const ws = s.split(' '), ls = ['']; for (const q of ws) { const n = (ls[ls.length - 1] + ' ' + q).trim(); if (measure(n, kp) > CW - pad - tx && ls[ls.length - 1]) ls.push(q); else ls[ls.length - 1] = n; } ls.forEach((l, i) => put(c, l, tx, y + i * kp * 1.15, kp, { align: 'left' })); y += step + (ls.length - 1) * kp * 1.15; };
  row((a, b) => marker(c, a, b, kp * 0.72, HERE), 'YOU ARE HERE');
  row((a, b) => { c.fillStyle = FILL.stair; c.fillRect(a - kp * 0.65, b - kp * 0.65, kp * 1.3, kp * 1.3); stairIcon(c, a, b, kp * 0.85, '#f0ecdf'); }, 'STAIRS');
  row((a, b) => { c.fillStyle = FILL.lift; c.fillRect(a - kp * 0.65, b - kp * 0.65, kp * 1.3, kp * 1.3); liftIcon(c, a, b, kp * 1.1, '#f0ecdf'); }, 'ELEVATOR');
  row((a, b) => { c.fillStyle = FILL.closed; c.fillRect(a - kp * 0.65, b - kp * 0.65, kp * 1.3, kp * 1.3); c.strokeStyle = 'rgba(170,166,150,0.8)'; c.lineWidth = 2; for (const q of [-0.45, 0, 0.45]) { c.beginPath(); c.moveTo(a + (q - 0.2) * kp, b + 0.5 * kp); c.lineTo(a + (q + 0.2) * kp, b - 0.5 * kp); c.stroke(); } }, 'STAFF ONLY');
  const lines = W.lines.filter((l) => l.text && !l.quiet);
  if (lines.length) { y += kp * 0.5; put(c, 'FLOOR LINES', kx, y, kp * 0.85, { align: 'left', track: 0.04 }); y += step * 0.85; }
  for (const l of lines) row((a, b) => { c.fillStyle = l.color; c.fillRect(a - kp * 0.75, b - kp * 0.22, kp * 1.05, kp * 0.44); arrow(c, a + kp * 0.42, b, kp * 1.0, Math.PI / 2, l.color); }, l.text);
  if (key.length) { y += kp * 0.4; key.forEach((s, i) => row((a, b) => put(c, String(i + 1), a, b, kp), s)); }
  if (note) put(c, note, kx, CH - pad - kp * 0.4, kp * 0.8, { align: 'left' });
  age(c, 0, 0, CW, CH, seed, 0.4);
  return { cv, labels: { key, named, missing: rooms.filter((r) => !r.cells.length).map((r) => r.text || r.at + ''), bottom: y / CH, here: [hx, hy], up: [fx, fz], size: [CW, CH] } };
}

// ---------- everything on one floor ----------
const box = (w, h) => new THREE.PlaneGeometry(w, h);
export class Wayfinding {
  // rooms: [{ at: [x, z], text, kind }]. at: any open cell in it. kind: room, hall, tunnel, stair, lift, or closed (for
  // a room the maps hatch and don't name; so is any room that isn't listed). short: what to write where the name won't
  // fit (otherwise it gets a number and goes in the key). box: [x0, z0, x1, z1], the part of a long space the name belongs in
  // map: the floor's MapDraw, or { rows, x0, z0 }. foot: the floor's foot, if it covers less than its map
  constructor({ code, name, map, foot = null, rooms = [], seed = 1 }) {
    Object.assign(this, { code, name, rooms, seed, plan: planOf(map, foot), lines: [], prints: [], paints: [], frames: [], boards: [], made: null });
  }
  board({ x, y = 1.5, z, ry, w = 1.12, h = 0.86, here = null, note = null }) {
    const n = [Math.round(Math.sin(ry)), Math.round(Math.cos(ry))];
    this.boards.push({ x, y, z, ry, w, h, note, face: [-n[0], -n[1]], here: here || [x + n[0] * 0.7, z + n[1] * 0.7] }); return this;
  }
  // text: one line, or several. cap: how high its capitals are, in metres (0.12 can be read from about 10 m). arrow: 'left', 'right', 'up' or
  // 'down', as you look at it. flag: it hangs out from the wall instead, read from both sides; ry is then the way the
  // wall faces, and left and right swap over on the back
  sign({ text, x, y = 2.35, z, ry, cap = 0.12, bg = DARK, fg = PALE, arrow: arr = null, icon = null, flag = false, wide = 0, heavy = 0, worn = 0.8 }) {
    const lines = [].concat(text), px = Math.round(cap / 0.716 * 620), pad = px * 0.55, gap = px * 0.35, ih = px * (lines.length > 1 ? 1.5 : 1.05);
    const tw = Math.max(...lines.map((l) => measure(l, px, 0.02))), CH = Math.round(lines.length * px * 1.12 + px * 0.55), extra = (arr ? ih + gap : 0) + (icon ? ih + gap : 0), CW = Math.max(Math.round(wide * 620), Math.round(tw + pad * 2 + extra));
    const draw = (dir) => {
      const cv = cnv(CW, CH), c = cv.getContext('2d'); c.fillStyle = bg; c.fillRect(0, 0, CW, CH);
      let l = (CW - tw - extra) / 2, r = CW - l; const my = CH / 2;
      if (dir) { const a = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir]; if (dir === 'right') { arrow(c, r - ih / 2, my, ih, a, fg); r -= ih + gap; } else { arrow(c, l + ih / 2, my, ih, a, fg); l += ih + gap; } }
      if (icon) { (icon === 'lift' ? liftIcon : stairIcon)(c, l + ih / 2, my, ih * 0.8, fg); l += ih + gap; }
      lines.forEach((s, i) => { const ty = my + (i - (lines.length - 1) / 2) * px * 1.12; put(c, s, (l + r) / 2, ty, px, { fill: fg, track: 0.02 }); for (const d of heavy ? [-1, 1] : []) for (const [u, v] of [[d, 0], [0, d]]) put(c, s, (l + r) / 2 + u * heavy * px, ty + v * heavy * px, px, { fill: fg, track: 0.02 }); }); // (heavy: thicker strokes)
      age(c, 0, 0, CW, CH, this.seed * 97 + this.prints.length * 13 + 5, worn); return cv;
    };
    const w = CW / 620, h = CH / 620, nx = Math.sin(ry), nz = Math.cos(ry), other = { left: 'right', right: 'left' };
    if (flag) {
      const out = w / 2 + 0.05, cx = x + nx * out, cz = z + nz * out;
      // its two faces look along the wall. Seen from the front of either, the far end of the sign from the wall is on one side
      for (const s of [1, -1]) this.prints.push({ cv: draw(s > 0 ? arr : other[arr] || arr), x: cx, y, z: cz, ry: ry + s * Math.PI / 2, w, h, off: 0.0115, wall: { x, y, z, ry } });
      this.frames.push({ x: cx, y, z: cz, ry: ry + Math.PI / 2, w: w + 0.012, h: h + 0.012, d: 0.014, wall: { x, y, z, ry } }, { x: x + nx * 0.026, y, z: z + nz * 0.026, ry, w: 0.05, h: h * 0.8, d: 0.052, wall: { x, y, z, ry } });
    } else {
      this.prints.push({ cv: draw(arr), x, y, z, ry, w, h, off: 0.0165 }); this.frames.push({ x: x + nx * 0.006, y, z: z + nz * 0.006, ry, w: w + 0.012, h: h + 0.012, d: 0.012, wall: { x, y, z, ry } });
    }
    return this;
  }
  // stencilled straight onto the wall, on a painted band (band: null leaves the wall bare behind it)
  painted({ text, x, y = 1.75, z, ry, cap = 0.2, arrow: arr = null, band = '#3f5a50', fg = '#d8d3c3', sub = null }) {
    const D = 360, px = Math.round(cap / 0.716 * D), pad = px * 0.5, ih = px * 0.95, gap = px * 0.4, sp = Math.round(px * 0.42);
    const tw = Math.max(measure(text, px, 0.06), sub ? measure(sub, sp, 0.06) : 0), CW = Math.round(tw + pad * 2 + (arr ? ih + gap : 0)), CH = Math.round(px * 1.35 + (sub ? sp * 1.25 : 0));
    const cv = cnv(CW, CH), c = cv.getContext('2d');
    if (band) { c.fillStyle = band; c.fillRect(1, 1, CW - 2, CH - 2); }
    const ink = cnv(CW, CH), k = ink.getContext('2d'); let l = pad, r = CW - pad; const my = px * 0.68;
    if (arr) { const a = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[arr]; if (arr === 'right') { arrow(k, r - ih / 2, CH / 2, ih, a, fg); r -= ih + gap; } else { arrow(k, l + ih / 2, CH / 2, ih, a, fg); l += ih + gap; } }
    put(k, text, (l + r) / 2, my, px, { fill: fg, track: 0.06 }); this.bridges(k, text, (l + r) / 2, my, px, 0.06);
    if (sub) put(k, sub, (l + r) / 2, px * 1.25 + sp * 0.45, sp, { fill: fg, track: 0.06 });
    wear(ink, this.seed * 31 + this.paints.length * 7 + 3, -0.1); if (band) wear(cv, this.seed * 17 + this.paints.length * 11, 0); c.drawImage(ink, 0, 0);
    this.paints.push({ cv, x, y, z, ry, w: CW / D, h: CH / D, off: 0.003 }); return this;
  }
  // the gaps a stencil's card leaves in letters with holes in them
  bridges(k, text, x, y, px, track) {
    let q = x - measure(text, px, track) / 2; k.save(); k.globalCompositeOperation = 'destination-out'; k.fillStyle = '#000';
    for (const ch of text) { const w = measure(ch, px); if ('ABDOPQR04689'.includes(ch)) k.fillRect(q + w * (ch === 'A' ? 0.5 : 0.52) - px * 0.025, y - px * 0.42, px * 0.05, px * 0.84); q += w + track * px; }
    k.restore();
  }
  // a line on the floor through pts, [x, z], in the direction it leads. names: [[s, flip]], where along it (metres) its
  // name is stencilled into it, a break in the line; flip turns the letters round for whoever reads it from the other
  // side. heads: where along it there's a big arrow; one at the end too, unless end is false. Between them the line is cut into
  // chevrons every so often. map: the path to draw on the boards, where a bundle has to be spread to be seen.
  // quiet: a branch, left out of the maps' key
  line(pts, { text = '', color = LINE.red, width = 0.13, names = [], heads = [], end = true, step = 1.6, quiet = false, map = pts, y = 0 } = {}) {
    let len = 0; const seg = pts.slice(1).map((p, i) => { const q = pts[i], l = Math.hypot(p[0] - q[0], p[1] - q[1]), s = { q, d: [(p[0] - q[0]) / l, (p[1] - q[1]) / l], a: len, l }; len += l; return s; });
    const L = { pts, text, color, width, y, quiet, map, len, seg, gaps: [], step, names }; this.lines.push(L);
    const D = 300, on = (s, l) => { const g = seg.find((q) => s >= q.a && s <= q.a + q.l) || seg[seg.length - 1]; return [g, Math.max(g.a + l / 2 + 0.2, Math.min(g.a + g.l - l / 2 - 0.2, s))]; };
    const lay = (cv, g, s, turn) => { wear(cv, this.seed * 13 + this.paints.length * 5 + 1, 0.1); this.paints.push({ cv, x: g.q[0] + g.d[0] * (s - g.a), y, z: g.q[1] + g.d[1] * (s - g.a), w: cv.width / D, h: cv.height / D, flat: Math.atan2(-g.d[1], g.d[0]) + (turn ? Math.PI : 0), off: 0.004 }); };
    const px = Math.round((width - 0.015) / 0.716 * D);
    for (const [s0, flip = false] of names) {
      const tw = measure(text, px, 0.05), CW = Math.round(tw + px * 0.6), CH = Math.round(px * 0.82), [g, s] = on(s0, CW / D);
      if (g.l < CW / D + 0.4) continue;
      const cv = cnv(CW, CH), c = cv.getContext('2d'); put(c, text, CW / 2, CH / 2, px, { fill: color, track: 0.05 }); this.bridges(c, text, CW / 2, CH / 2, px, 0.05);
      lay(cv, g, s, flip); L.gaps.push([s - CW / D / 2, s + CW / D / 2]);
    }
    const AL = 0.4; // an arrow: as long as a foot and a bit, three times the line's width
    for (const s0 of end ? [...heads, len] : heads) {
      const last = s0 === len, [g, s] = last ? [seg[seg.length - 1], len - AL / 2] : on(s0, AL), cv = cnv(Math.round(AL * D), Math.round(AL * D)), c = cv.getContext('2d'), R = AL * D;
      c.fillStyle = color; c.beginPath(); for (const [i, [u, v]] of [[0.02, 0.5 - width / AL / 2], [0.42, 0.5 - width / AL / 2], [0.42, 0.04], [0.98, 0.5], [0.42, 0.96], [0.42, 0.5 + width / AL / 2], [0.02, 0.5 + width / AL / 2]].entries()) i ? c.lineTo(u * R, v * R) : c.moveTo(u * R, v * R); c.fill();
      lay(cv, g, s, false); L.gaps.push([s - AL / 2, last ? len + 1 : s + AL / 2 + 0.06]);
    }
    L.gaps.sort((a, b) => a[0] - b[0]);
    return this;
  }
  // everything on a wall moved onto the wall's face. mount: Builder.mount, how far off the wall behind a point is
  seat(mount) {
    for (const p of [...this.boards, ...this.prints, ...this.paints, ...this.frames]) {
      const ry = p.wall ? p.wall.ry : p.ry; if (p.flat !== undefined || ry === undefined) continue;
      const o = p.wall || p, nx = Math.sin(ry), nz = Math.cos(ry), t = mount(o.x + nx * 0.1, o.y, o.z + nz * 0.1, -nx, -nz, 0.3); if (t === null) { (this.loose = this.loose || []).push([o.x, o.y, o.z]); continue; }
      p.x += nx * (0.1 - t); p.z += nz * (0.1 - t);
    }
    return this;
  }
  // packs the pictures onto one sheet, in rows
  sheet(list, W) {
    const s = [...list].sort((a, b) => b.cv.height - a.cv.height), G = 8; W = Math.max(W, ...s.map((p) => p.cv.width + G * 2)); let x = G, y = G, row = 0;
    for (const p of s) { if (x + p.cv.width + G > W) { x = G; y += row + G; row = 0; } p.px = x; p.py = y; x += p.cv.width + G; row = Math.max(row, p.cv.height); }
    const H = y + row + G, cv = cnv(W, H), c = cv.getContext('2d');
    // each picture's edge is carried out into the gap round it, so far off, where the sheet is shrunk, neighbours don't bleed in
    for (const p of s) { if (!p.flat && p.flat !== 0 && list === this.prints) for (const [a, b] of [[-G / 2, 0], [G / 2, 0], [0, -G / 2], [0, G / 2]]) c.drawImage(p.cv, p.px + a, p.py + b); }
    for (const p of s) { if (list !== this.prints) c.clearRect(p.px, p.py, p.cv.width, p.cv.height); c.drawImage(p.cv, p.px, p.py); }
    for (const p of s) { p.uv = [p.px / W, 1 - (p.py + p.cv.height) / H, (p.px + p.cv.width) / W, 1 - p.py / H]; p.cv = null; }
    if (list !== this.prints) { // unpainted pixels keep the paint's colour, or its edges go dark when shrunk
      const im = c.getImageData(0, 0, W, H), d = im.data; for (const p of s) { let r = 0, g = 0, b = 0, n = 0; const X1 = Math.round(p.uv[2] * W), Y1 = p.py + Math.round((p.uv[3] - p.uv[1]) * H);
        for (let j = p.py; j < Y1; j++) for (let i = p.px; i < X1; i++) { const k = (j * W + i) * 4; if (d[k + 3] > 200) { r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } }
        n = n || 1; for (let j = p.py; j < Y1; j++) for (let i = p.px; i < X1; i++) { const k = (j * W + i) * 4; if (d[k + 3] < 24) { d[k] = r / n; d[k + 1] = g / n; d[k + 2] = b / n; } } }
      return { W, H, data: d };
    }
    return { W, H, cv };
  }
  quad(p) {
    const g = box(p.w, p.h), uv = g.attributes.uv, [a, b, c, d] = p.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? c : a, uv.getY(i) ? d : b);
    if (p.flat !== undefined) { g.rotateX(-Math.PI / 2); g.rotateY(p.flat); g.translate(p.x, p.y + p.off, p.z); }
    else { g.translate(0, 0, p.off); g.rotateY(p.ry); g.translate(p.x, p.y, p.z); }
    return g;
  }
  // the line itself: a ribbon, mitred at the corners, stopping for its names and arrows and cut into chevrons that point the way
  ribbon(L) {
    const P = L.pts, n = P.length, h = L.width / 2, pos = [], uv = [], idx = [], nor = [], col = PAINTS.indexOf(L.color), off = this.lines.indexOf(L) * 0.37; let open = false;
    // a row across the line at s: its edges, and its middle, k further on (k: how far the point of a chevron stands out)
    const row = (x, z, mx, mz, d, s, k) => {
      for (const q of [-1, 0, 1]) { const f = q ? 0 : k; pos.push(x + mx * q + d[0] * f, L.y + 0.003, z + mz * q + d[1] * f); uv.push((col + 0.5 + q * 0.44) / PAINTS.length, (s + f) / 12 + off); nor.push(0, 1, 0); }
      if (open) { const b = pos.length / 3 - 6; idx.push(b, b + 1, b + 3, b + 3, b + 1, b + 4, b + 1, b + 2, b + 4, b + 4, b + 2, b + 5); }
      open = true;
    };
    const covered = (s, m) => L.gaps.find((g) => s > g[0] - m && s < g[1] + m);
    L.seg.forEach((g, i) => {
      const nx = -g.d[1] * h, nz = g.d[0] * h, at = (s, k) => row(g.q[0] + g.d[0] * (s - g.a), g.q[1] + g.d[1] * (s - g.a), nx, nz, g.d, s, k);
      const joint = (j) => { // the corner at the start of piece j
        const d0 = L.seg[Math.max(0, j - 1)].d, d1 = L.seg[Math.min(n - 2, j)].d, k = h / (1 + d0[0] * d1[0] + d0[1] * d1[1]), s = j < n - 1 ? L.seg[j].a : L.len;
        if (!covered(s, 0)) row(P[j][0], P[j][1], -(d0[1] + d1[1]) * k, (d0[0] + d1[0]) * k, g.d, s, 0); else open = false;
      };
      if (!i) joint(0);
      const cuts = []; for (const [a, b] of L.gaps) if (a > g.a && a < g.a + g.l) cuts.push([a, b, 0]);
      for (let s = Math.ceil((g.a + 0.45) / L.step) * L.step; s < g.a + g.l - 0.45; s += L.step) if (!covered(s, 0.3)) cuts.push([s - 0.03, s + 0.03, h * 1.25]);
      cuts.sort((a, b) => a[0] - b[0]);
      for (const [a, b, k] of cuts) { if (open) at(a, k); open = false; if (b < g.a + g.l) at(b, k); }
      joint(i + 1);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  finish(B) {
    this.boards.forEach((b, i) => {
      const d = drawBoard(this, { ...b, seed: this.seed * 41 + i * 3 + 2 }); b.labels = d.labels; const nx = Math.sin(b.ry), nz = Math.cos(b.ry);
      this.prints.push({ cv: d.cv, x: b.x, y: b.y, z: b.z, ry: b.ry, w: b.w, h: b.h, off: 0.0165 }); this.frames.push({ x: b.x + nx * 0.006, y: b.y, z: b.z + nz * 0.006, ry: b.ry, w: b.w + 0.002, h: b.h + 0.002, d: 0.012 });
      const T = 0.028; for (const s of [-1, 1]) { // the frame round it
        this.frames.push({ x: b.x + nx * 0.013 + nz * s * (b.w / 2 + T / 2), y: b.y, z: b.z + nz * 0.013 - nx * s * (b.w / 2 + T / 2), ry: b.ry, w: T, h: b.h + T * 2, d: 0.026 });
        this.frames.push({ x: b.x + nx * 0.0125, y: b.y + s * (b.h / 2 + T / 2), z: b.z + nz * 0.0125, ry: b.ry, w: b.w, h: T, d: 0.025 });
      }
    });
    const info = { boards: this.boards.map((b) => b.labels), sheets: [] };
    for (const f of this.frames) B.box('steel', f.x, f.y - f.h / 2, f.z, f.w, f.h, f.d, f.ry);
    if (this.prints.length) {
      const s = this.sheet(this.prints, 2048), m = new THREE.MeshLambertMaterial({ map: tex(s.cv, { wrap: false }) }); m.name = 'signs'; // (no shine: a flashlight straight on it greyed the print out) info.sheets.push([s.W, s.H]);
      for (const p of this.prints) B.add(m, this.quad(p));
    }
    const paint = { transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 }; // (no slope factor: seen along the floor it pulled the paint out through the foot of a wall in front of it)
    if (this.paints.length) {
      const s = this.sheet(this.paints, 1024), t = new THREE.DataTexture(s.data, s.W, s.H); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; info.sheets.push([s.W, s.H]);
      const m = new THREE.MeshStandardMaterial({ map: t, ...paint }); m.name = 'signs_painted'; for (const p of this.paints) B.add(m, this.quad(p));
    }
    if (this.lines.length) { const m = new THREE.MeshStandardMaterial({ map: linePaint(), ...paint }); m.name = 'signs_line'; for (const L of this.lines) B.add(m, this.ribbon(L)); }
    this.prints = []; this.paints = []; this.frames = []; return (this.made = info);
  }
}
// the paints side by side, one strip each, and how they've worn: 12 m of it before it comes round again, rubbed through in
// patches, the edges a little rough
let worn = null;
function linePaint() {
  if (worn) return worn;
  const w = 32, N = PAINTS.length, W = w * N, h = 2048, d = new Uint8Array(W * h * 4), rgb = PAINTS.map((p) => new THREE.Color(p).getHex());
  for (let k = 0; k < N; k++) {
    const big = noise(w, h, 1, 22, 3, 71 + k, 0.6), fine = noise(w, h, 5, 500, 4, 81 + k, 0.6);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const e = (Math.min(x, w - 1 - x) - 1.5 - fine[i] * 0.6) / 1.4, o = (y * W + k * w + x) * 4;
      d[o] = rgb[k] >> 16; d[o + 1] = rgb[k] >> 8 & 255; d[o + 2] = rgb[k] & 255;
      d[o + 3] = 255 * 0.95 * Math.max(0.05, Math.min(1, (big[i] * 0.8 + fine[i] * 0.7 + 1.75) / 0.5)) * Math.max(0, Math.min(1, e));
    }
  }
  worn = new THREE.DataTexture(d, W, h); worn.colorSpace = THREE.SRGBColorSpace; worn.wrapT = THREE.RepeatWrapping; worn.wrapS = THREE.ClampToEdgeWrapping; worn.generateMipmaps = true;
  worn.minFilter = THREE.LinearMipmapLinearFilter; worn.magFilter = THREE.LinearFilter; worn.anisotropy = 8; worn.needsUpdate = true; return worn;
}
