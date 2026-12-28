// Deaf mode: what you'd be hearing, drawn round the middle of the screen. Each sound throws up a few rough strokes on the side it comes
// from, rippling outward as it rises and falls, with a small picture of what it sounds like. In silence there's nothing there at all.
//
// It knows only what an ear in your place would. Every mark comes from a sound as it's played, with what the way to you takes off it
// (carry.js: walls, shut doors, slabs, distance), at the place it seems to come from (a doorway, not what's behind it), and as the thing
// it sounds like, never what made it: something that sounds like a voice is drawn as a voice. Too faint to make out, or under something
// louder: no mark. A hum that never stops, or a drip in the same place over and over, is left out, as you'd stop hearing it.
// A slab over you hardly says where on it a step is, only that it's up there and roughly which side, so that's all that's drawn.
import { LOUD } from './loudness.js';
import { G } from './state.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, db = (x) => 20 * Math.log10(Math.max(1e-6, x));
const FLOOR = -54, TOP = -16; // (dB at your ears: the faintest you'd make out over a quiet room, and as loud as a mark gets)
const KIND = {};
const is = (k, s) => s.split(' ').forEach((n) => { KIND[n] = k; });
is('steps', 'step climb mstep mdrag');
is('door', 'door hideOpen hideShut locked blocked chain unlock elevDoor shutter maglock drawer');
is('voice', 'pchirp pshout pwhisper operator gasp pdown mjaw mclick mbreath');
is('machine', 'beep deny accept ding tubeOn fanDown fanUp contactor crank sputter pump upsBeep alarmBeep buzz leverClunk leverTick limit clack valve keyturn keyclick turnstile unplug swing');
is('water', 'drip gurgle');
const DANGER = /^(mstep|mdrag|mjaw|mclick|mbreath)$/;
const COLOR = { steps: [240, 232, 214], door: [232, 184, 92], voice: [150, 206, 224], machine: [170, 205, 150], water: [128, 170, 224], impact: [226, 150, 104] }, RED = [255, 66, 44];
// ---------- the pictures, 24 across ----------
const ICON = {
  steps: [1, 'M7.2 3.2c2.2-.6 3.6 1 3.7 3.4.1 2-.5 3.3-.7 5l-4.4.5C5.3 10 4.4 8.700 4.500 6.500 4.600 4.800 5.600 3.600 7.200 3.200zM5.900 13.900l4.200-.5c.2 1.900-.4 3.200-1.800 3.400-1.400.2-2.300-1-2.400-2.900zM16.900 7.300c1.600.4 2.500 1.700 2.500 3.400 0 2.200-1 3.500-1.500 5.500l-4.300-.8c-.1-1.700-.6-3-.4-5 .3-2.300 1.600-3.700 3.700-3.100zM13.300 17l4.200.8c-.2 1.900-1.200 3-2.600 2.800-1.300-.2-1.900-1.700-1.600-3.600z'],
  heavy: [1, 'M9.200 23.200c-2.600-.5-3.300-2.900-2.800-5.300.4-2 .2-3.600-.7-5.500-1-2.200-.4-4.600 2-5.300 3.200-1 8.300-.4 10.300 1.700 1.700 1.800 1 4.300-.8 6.500-1.300 1.600-1.900 2.700-2.500 4.500-.7 2.300-2.600 3.900-5.500 3.400zM4.200 5.900 2.600 1.500l4.600 3.200zM8.500 4.400 9.200.200l3 4zM13.400 4.300 16 .700l.9 4.500zM17.800 6.100l3.900-2.300-1.500 4.700z'],
  door: [0, 'M4 21h16M6.500 21V3.500h7V21M13.500 5.500l5-2V19l-5 2M16 11.800v1.800'],
  voice: [0, 'M4 9.500v5h3.400l5 4.300V5.200l-5 4.300zM15.600 9c1.500 1.700 1.500 4.300 0 6M18.200 6.500c3 3.100 3 7.900 0 11'],
  roar: [1, 'M2.500 5.500 6.300 9.500 9 5l3 4.700L15 5l2.700 4.500 3.800-4-1.300 7.200 1.300 6.300-3.800-3.800L15 19.500 12 15l-3 4.500-2.700-4.300L2.500 19l1.300-6.300z'],
  machine: [0, 'M12 8.200a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600M12 2.800v3M12 18.200v3M2.800 12h3M18.200 12h3M5.500 5.500l2.100 2.100M16.400 16.400l2.100 2.100M5.500 18.500l2.100-2.100M16.400 7.600l2.100-2.100'],
  water: [1, 'M12 2.800c3.400 4.600 5.800 7.900 5.800 11.300A5.800 5.800 0 0 1 12 20.200a5.800 5.800 0 0 1-5.800-6.100C6.200 10.700 8.600 7.400 12 2.800z'],
  impact: [1, 'M12 2.500l2 5.600 5.600-2.600-2.800 5.300 5 2.500-5.500 1.300 1.700 5.900-4.700-3.600L10 21.500l-.9-5.800-6 .6 4.300-4-4.400-3.900 6 .4z'],
};
const paths = {}; const pathOf = (k) => paths[k] || (paths[k] = new Path2D(ICON[k][1]));
// steady noise: the same for the same numbers
export const hash = (a, b, c = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export const wave = (s, u, c = 0) => { const i = Math.floor(u), f = u - i, k = f * f * (3 - 2 * f); return hash(s, i, c) * (1 - k) + hash(s, i + 1, c) * k; };

export class Ring {
  constructor() {
    const c = this.c = document.createElement('canvas'); c.id = 'soundRing'; const hud = document.getElementById('hud'); hud.insertBefore(c, hud.firstChild); this.g = c.getContext('2d');
    this.marks = []; this.heard = []; this.seed = 1; this.shown = false; this.lines = document.getElementById('lines'); this.capT = 0; this.capTop = 1e9;
  }
  remove() { this.c.remove(); this.marks = []; }
  // ---------- what's heard ----------
  // the game's one-off sounds (audio.js play). by: what's left of it on its way to you, when it's been worked out
  play(name, o, by) {
    const p = o.pos, me = G.player; if (!p || !me || name === 'heart') return; const A = G.audio, at = by || p, L = LOUD[name === 'door' ? (o.what === 'shut' ? 'door.shut' : 'door.open') : name]; if (!L) return;
    const theirs = o.low || /^p(chirp|shout|whisper|down|fall)$/.test(name), h = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (h < 1.1 && !theirs && !DANGER.test(name)) return; // (your own feet and hands)
    const e = G.cam ? G.cam.position : me.pos, d = Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z), ref = o.ref ?? 1.2, roll = o.roll ?? 1.1, oc = o.occl || 0, fc = Math.min(by ? by.fc : 20000, oc ? 2400 - oc * 1900 : 20000);
    const lv = L[0] - (by && by.slab ? 4 : 8) + db((o.vol ?? 1) * (name === 'step' ? (o.v ?? 1) / 0.8 : 1) * (by ? by.g : 1) * (1 - oc * 0.45)) + (by && by.slab ? 0 : db(ref / (ref + roll * Math.max(0, d - ref))));
    this.hear({ kind: KIND[name] || 'impact', danger: DANGER.test(name), key: name, x: at.x, z: at.z, lv: lv - 6 * (A.mo ? A.mo.inHide : 0), fc, slab: by ? by.slab : 0, env: L[1], delay: o.delay || 0 });
  }
  // the monster's, told by its own sound (mosound.js): c is the way it came. (Heard only just, or through a slab, it's something walking.
  // It takes more than that to know what)
  mon(k, lv, c, env) {
    const steps = k === 'step' || /^drag/.test(k), slam = /^(slam|wrench)/.test(k), cards = /^cards/.test(k);
    this.hear({ kind: steps ? 'steps' : slam ? 'door' : cards ? 'impact' : 'voice', danger: !cards, key: k, x: c.x, z: c.z, lv: lv - 4 - 3 * (G.audio.mo ? G.audio.mo.inHide : 0), fc: c.fc, slab: c.slab, env, delay: 0 });
  }
  // the least you'd make out just now: over a room's own quiet, or over an engine near you, or the music of a chase
  least() {
    let v = FLOOR; const me = G.player.pos, A = G.audio, S = A.mo && A.mo.scene; if (S === 'chase' || S === 'seen') v = Math.max(v, -36); else if (S === 'search') v = Math.max(v, -43);
    for (const q of A.running || []) if (q.v > 1e-3) v = Math.max(v, db(q.v * 1.2 / Math.max(1.2, Math.hypot(q.x - me.x, q.y - me.y - 1.6, q.z - me.z))) - 34); return Math.min(v, -28);
  }
  hear(s) {
    const lv = s.lv - clamp(9 * Math.log2((s.kind === 'steps' ? 300 : 900) / s.fc), 0, 24), least = this.least(); if (!(lv > least)) return;
    const q = clamp((lv - FLOOR) / (TOP - FLOOR)), t = G.t + s.delay, sure = clamp((lv - least) / 9), kind = s.kind; const danger = s.danger && sure > 0.5;
    // the same small thing from the same place, again and again, stops being news
    if (!s.danger && (kind === 'water' || kind === 'machine' || kind === 'impact')) {
      let r = this.heard.find((r) => r.key === s.key && Math.hypot(r.x - s.x, r.z - s.z) < 1.5); if (!r) { r = { key: s.key, x: s.x, z: s.z, n: 0, t: G.t }; this.heard.push(r); if (this.heard.length > 24) this.heard.shift(); }
      if (G.t - r.t > 25) r.n = 0; if (G.t - r.t > 0.6) r.n++; r.t = G.t; if (r.n > 3) return;
    }
    const a = this.angle(s.x, s.z); let m = null;
    for (const k of this.marks) if (k.kind === kind && !k.slab === !s.slab && (!s.slab || k.slab === s.slab) && (s.slab || Math.abs(this.turn(a - this.angle(k.x, k.z))) < 0.5 || (t - k.last < 1 && Math.hypot(k.x - s.x, k.z - s.z) < 2.2))) { m = k; break; }
    if (!m) { m = { kind, seed: (this.seed = (this.seed * 73 + 11) % 65521), pulses: [], q: 0, born: t, danger: false }; this.marks.push(m); }
    m.x = s.x; m.z = s.z; m.slab = s.slab || 0; m.soft = clamp(1 - (s.fc - 300) / 2200); m.danger = m.danger && t - m.last < 1.5 ? true : danger; m.q = Math.max(q, t < (m.end || 0) + 0.3 ? m.q * 0.8 : 0); m.last = t;
    const env = []; let h = 0; for (let i = 0; i < 80; i++) { h = Math.max(+(s.env[i] || 0), h * 0.88); if (i >= s.env.length && h < 1.5) break; env.push(h); } // (a knock is over sooner than an eye can catch it: it's let die away over half a second)
    const n = env.length * 0.05; m.pulses.push({ t, n, env, q }); if (m.pulses.length > 5) m.pulses.shift(); m.end = Math.max(m.end || 0, t + Math.min(n, 2.4)); if (m.pulses.length > 1 && t - m.pulses[m.pulses.length - 2].t > 0.12) m.seed = (m.seed * 31 + 7) % 65521; // (no two the same)
  }
  // which way, from where you look: 0 straight ahead, a quarter turn to the right
  angle(x, z) { const L = G.audio.lis; if (!L) return 0; const dx = x - L.p.x, dz = z - L.p.z, f = L.f, h = Math.hypot(f.x, f.z) || 1; return Math.atan2((-dx * f.z + dz * f.x) / h, (dx * f.x + dz * f.z) / h); }
  turn(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  // ---------- drawing ----------
  level(m, t) { let v = 0; for (const p of m.pulses) { const u = (t - p.t) / 0.05, i = Math.floor(u); if (u < 0 || i > p.env.length) continue; const a = +(p.env[i] || 0), b = +(p.env[i + 1] || 0), e = (a + (b - a) * (u - i)) / 9; v = Math.max(v, p.q * e * e); } return v; }
  update() {
    const t = G.t, on = (G.state === 'play' || G.state === 'cut'); if (!on) { this.marks.length = 0; this.heard.length = 0; }
    for (let i = this.marks.length - 1; i >= 0; i--) if (t > this.marks[i].end + 1.1 || t < this.marks[i].born - 5) this.marks.splice(i, 1);
    const live = this.marks.filter((m) => t >= m.pulses[0].t); if (!live.length) { if (this.shown) { this.shown = false; this.c.style.display = 'none'; } return; }
    const W = innerWidth, H = document.documentElement.clientHeight || innerHeight, ry = clamp(H * 0.25, 74, 215), k = ry / 94, rx = Math.min(ry * 1.3, W * 0.168), w = Math.ceil(rx + 62 * k) * 2, h = Math.ceil(ry + 58 * k) * 2, dpr = Math.min(2, devicePixelRatio || 1);
    if (this.w !== w || this.h !== h || this.dpr !== dpr) { this.w = w; this.h = h; this.dpr = dpr; this.c.width = w * dpr; this.c.height = h * dpr; this.c.style.width = w + 'px'; this.c.style.height = h + 'px'; this.c.style.margin = `${-h / 2}px 0 0 ${-w / 2}px`; }
    if (!this.shown) { this.shown = true; this.c.style.display = 'block'; }
    // words at the foot of the screen: what's behind you is drawn in closer, over them
    if (t > this.capT || t < this.capT - 1) { this.capT = t + 0.2; this.capTop = 1e9; for (const id of ['ptalk', 'youtalk', 'caption', 'hotName']) { const e = document.getElementById(id); if (e && e.classList.contains('show') && !e.classList.contains('gone')) { const r = e.getBoundingClientRect(); if (r.height) this.capTop = Math.min(this.capTop, r.top); } } }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); const V = { g, cx: w / 2, cy: h / 2, rx, ry, k, t, foot: clamp((this.capTop - H / 2 - 4) / (ry + 54 * k), 0.34, 1), tick: Math.floor(t * 12) };
    // the strongest few. What would sit on top of something stronger isn't drawn
    live.sort((a, b) => (b.danger ? 1 : 0) - (a.danger ? 1 : 0) || b.q - a.q); const taken = [];
    for (const m of live) { if (taken.length >= 5) break; const a = m.slab ? 0 : this.angle(m.x, m.z); if (taken.some((q) => q.slab === m.slab && (m.slab || Math.abs(this.turn(q.a - a)) < 0.42))) continue; taken.push({ slab: m.slab, a }); this.mark(V, m, a); }
  }
  mark(V, m, a) {
    const { g, k, t } = V, q = 0.24 + 0.76 * m.q, up = q / Math.max(0.02, m.q), col = m.danger ? RED : COLOR[m.kind], gone = t > m.end ? 1 - clamp((t - m.end - 0.35) / 0.7) : 1, soft = m.soft, S = m.seed, big = m.danger ? 1.35 : 1;
    const n = 2 + Math.round(2.6 * q + (m.danger ? 0.8 : 0)), half = (0.2 + 0.24 * q) * (1 + soft * 0.35) * (m.danger ? 1.15 : 1), gap = (6.2 + 4.5 * q) * k * (m.danger ? 1.1 : 1);
    // where a point of it goes: u along it, r out from the ring
    const lean = m.slab ? G.audio.space ? G.audio.space.lean(m.x, m.z) : 0 : 0, low = (y) => V.cy + (y > 0 ? y * V.foot : y);
    const at = m.slab ? (u, r) => [V.cx + lean * V.rx * 0.8 + u * V.rx * 0.95, low(-m.slab * (V.ry * 1.02 + r))] : (u, r) => { const b = a + u, X = Math.sin(b), Y = -Math.cos(b); return [V.cx + X * (V.rx + r), low(Y * (V.ry + r))]; };
    // Each stroke is a stretch of the sound itself: a line that shakes, most in its middle, dying away to nothing at its ends, a thicker
    // one first and thinner ones thrown off it outward, a moment later each. They're worn through in places, like the tape
    const strokes = [], N = 44;
    for (let j = 0; j < n; j++) {
      const e = this.level(m, t - j * 0.055) * up; if (e < 0.015) continue; const s = S + j * 97, rel = clamp(e / q), hw = half * (0.75 + 0.4 * hash(s, 1)) * (j ? 0.98 - 0.13 * j : 1) * (0.55 + 0.45 * rel), c0 = (hash(s, 2) - 0.5) * half * (j ? 0.5 : 0.15);
      const th = (j === 0 ? 3.8 + 7.5 * e : 2.4 + 4.4 * e - 0.25 * j) * k * big * (1 + soft * 0.7), r0 = (j ? 2.5 * k : 0) + (j + rel * 0.6) * gap * (0.85 + 0.3 * hash(s, 3)), amp = (0.8 + 4.6 * e) * k * (m.danger ? 1.7 : 1) * (1 - soft * 0.7) * (j ? 1 : 0.5), dry = (1 - soft) * (m.danger ? 0.1 : j ? 0.15 + 0.045 * j : 0.1), f1 = 9 + 8 * hash(s, 4), f2 = 21 + 9 * hash(s, 5), ph = t * (9 + 5 * hash(s, 6));
      const pts = []; let run = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, bell = Math.sin(Math.PI * clamp(u + (hash(s, 7) - 0.5) * 0.24 * Math.sin(Math.PI * u))), keep = wave(s, u * 10, 9) > dry; let shake = Math.sin(u * f1 + ph) * 0.72 + Math.sin(u * f2 - ph * 1.7) * 0.28; if (m.danger) shake = Math.abs(((u * (5.5 + 2 * hash(s, 4)) + hash(s, 8)) % 1) * 2 - 1) * 2 - 0.8 + shake * 0.2; // (a saw edge)
        const r = r0 + shake * amp * bell * (0.45 + 0.9 * wave(s, u * 5, 13)) + (wave(s, u * 2.5, 17) - 0.5) * 4 * k; if (keep) run.push([c0 + (u * 2 - 1) * hw, r, Math.max(0.12 * k, th * bell ** 0.8 * (0.4 + 0.85 * wave(s, u * 9, 5)) * 0.5)]);
        if (!keep || i === N) { if (run.length > 1) pts.push(run); run = []; }
      }
      strokes.push([pts, clamp((0.55 + 0.6 * q) * (0.5 + 0.65 * rel) * (1 - 0.13 * j)) * lerp(1, 0.66, soft)]);
    }
    const lay = (dx, grow, style, alpha) => { g.fillStyle = style; for (const [pts, al] of strokes) { g.globalAlpha = al * alpha * gone; g.beginPath(); for (const run of pts) { const L = run.length; for (let i = 0; i < L; i++) { const [u, r, h] = run[i], end = i && i < L - 1 ? 1 : 0.25, [x, y] = at(u, r + (h + grow) * end); i ? g.lineTo(x + dx, y) : g.moveTo(x + dx, y); } for (let i = L - 1; i >= 0; i--) { const [u, r, h] = run[i], end = i && i < L - 1 ? 1 : 0.25, [x, y] = at(u, r - (h + grow) * end); g.lineTo(x + dx, y); } g.closePath(); } g.fill(); } };
    const rgb = `rgb(${col})`; lay(0, 1.8 * k, '#000', 0.7); if (soft > 0.35) { lay(0, 3.4 * k, rgb, 0.16 * soft); lay(0, 1.7 * k, rgb, 0.2 * soft); } lay(-1.2 * k, 0, 'rgb(255,60,40)', 0.42); lay(1.2 * k, 0, 'rgb(60,140,255)', 0.42); lay(0, 0, rgb, 1);
    // what it is, just inside
    const z = (m.danger ? 24 : 20) * k * (0.82 + 0.3 * q), ic = ICON[m.danger ? (m.kind === 'steps' ? 'heavy' : m.kind === 'voice' ? 'roar' : m.kind) : m.kind] ? (m.danger ? (m.kind === 'steps' ? 'heavy' : m.kind === 'voice' ? 'roar' : m.kind) : m.kind) : 'impact', [ix, iy] = at((hash(S, 40) - 0.5) * 0.03, -z * 0.86 - 3 * k), P = pathOf(ic), slip = hash(S, V.tick, 3) > 0.9 ? 1.6 * k : 0;
    g.save(); g.translate(ix - z / 2 + slip, iy - z / 2); g.scale(z / 24, z / 24); g.lineJoin = g.lineCap = 'round'; const al = clamp(0.62 + 0.5 * q) * gone; g.globalAlpha = al * 0.55; g.strokeStyle = '#000'; g.lineWidth = ICON[ic][0] ? 4 : 6; g.stroke(P); g.globalAlpha = al; if (ICON[ic][0]) { g.fillStyle = rgb; g.fill(P); } else { g.strokeStyle = rgb; g.lineWidth = 2.5; g.stroke(P); } g.restore();
    // up or down: a small chevron beside it
    if (m.slab) { const d = m.slab, x = ix + z * 0.85, y = iy, c = 3.6 * k; for (const [st, lw, al2] of [['#000', 4.4, 0.55], [rgb, 2.1, 1]]) { g.globalAlpha = al * al2; g.strokeStyle = st; g.lineWidth = lw * k; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const o of [-1, 1]) { const yy = y + o * c * 0.62; g.moveTo(x - c, yy + d * c * 0.5); g.lineTo(x, yy - d * c * 0.5); g.lineTo(x + c, yy + d * c * 0.5); } g.stroke(); } }
    g.globalAlpha = 1;
  }
}
