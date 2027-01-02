// Deaf mode: what you'd be hearing, on one circle round the middle of the screen that's never drawn itself. A sound is a soft white wave
// lying along that circle on the side it comes from, straight up being straight ahead and straight down behind you, with a small upright
// picture on it of what it sounds like. It slides round as you turn. An arrow by the picture: it's on a floor over you, or under. In
// silence there's nothing there at all. (Made after what Fortnite shows for its sounds; every shape here is our own.)
//
// It knows only what an ear in your place would. Every mark comes from a sound as it's played, with what the way to you takes off it
// (carry.js: walls, shut doors, slabs, distance), at the place it seems to come from (a doorway, not what's behind it), and as the thing
// it sounds like, never what made it: something that sounds like a voice is drawn as a voice. Too faint to make out, or under something
// louder: no mark. A hum that never stops, or a drip in the same place over and over, is left out, as you'd stop hearing it.
import { LOUD } from './loudness.js';
import { G } from './state.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), db = (x) => 20 * Math.log10(Math.max(1e-6, x));
const FLOOR = -54, TOP = -16; // (dB at your ears: the faintest you'd make out over a quiet room, and as loud as a mark gets)
const KIND = {};
const is = (k, s) => s.split(' ').forEach((n) => { KIND[n] = k; });
is('steps', 'step climb mstep mdrag');
is('door', 'door hideOpen hideShut locked blocked chain unlock elevDoor elevShut liftStick liftFree liftDrag shutter maglock drawer');
is('voice', 'pchirp pshout pwhisper operator gasp pdown mjaw mclick mbreath');
is('machine', 'beep deny accept ding tubeOn fanDown fanUp contactor crank sputter pump upsBeep alarmBeep buzz leverClunk leverTick limit clack valve keyturn keyclick turnstile unplug swing brkOn brkTrip brkBack brkLoad brkArc vent');
is('water', 'drip gurgle');
const BEAST = /^(mstep|mdrag|mjaw|mclick|mbreath)$/;
const WHITE = [232, 243, 246], HOT = [255, 158, 104]; // (HOT: only for what means you harm this moment, a cry at you or a door coming in. Never for footsteps)
// ---------- the pictures, 24 across ----------
const ICON = {
  steps: [1, 'M7.2 3.2c2.2-.6 3.6 1 3.7 3.4.1 2-.5 3.3-.7 5l-4.4.5C5.3 10 4.4 8.700 4.500 6.500 4.600 4.800 5.600 3.600 7.200 3.200zM5.900 13.900l4.200-.5c.2 1.900-.4 3.200-1.800 3.400-1.400.2-2.300-1-2.400-2.900zM16.900 7.300c1.600.4 2.500 1.700 2.500 3.400 0 2.200-1 3.500-1.500 5.500l-4.300-.8c-.1-1.700-.6-3-.4-5 .3-2.300 1.600-3.700 3.700-3.100zM13.300 17l4.200.8c-.2 1.900-1.200 3-2.600 2.800-1.300-.2-1.900-1.700-1.600-3.600z'],
  door: [0, 'M4 21h16M6.500 21V3.500h7V21M13.500 5.500l5-2V19l-5 2M16 11.800v1.800'],
  voice: [0, 'M4 9.500v5h3.400l5 4.300V5.200l-5 4.300zM15.600 9c1.500 1.700 1.500 4.300 0 6M18.200 6.500c3 3.100 3 7.900 0 11'],
  maw: [1, 'M12 3.200c5.600 0 9 3.700 9 8.800s-3.400 8.800-9 8.800-9-3.700-9-8.800 3.400-8.800 9-8.800zM6.400 9.200l1.700 3.400 1.900-4.400 2 4.700 2-4.700 1.900 4.400 1.700-3.400c-1-2.300-2.900-3.600-5.600-3.600s-4.600 1.300-5.600 3.600zM7.200 15.400c1 1.700 2.600 2.600 4.800 2.600s3.800-.9 4.800-2.600l-2.200-1.500-1.300 2-1.300-2-1.300 2-1.300-2z', 'evenodd'],
  machine: [0, 'M12 8.200a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600M12 2.800v3M12 18.200v3M2.800 12h3M18.200 12h3M5.500 5.500l2.100 2.100M16.400 16.400l2.100 2.100M5.500 18.500l2.100-2.100M16.400 7.600l2.100-2.100'],
  water: [1, 'M12 2.800c3.400 4.600 5.800 7.900 5.800 11.300A5.800 5.800 0 0 1 12 20.200a5.800 5.800 0 0 1-5.800-6.100C6.200 10.700 8.600 7.400 12 2.800z'],
  impact: [1, 'M12 2.500l2 5.600 5.600-2.600-2.800 5.300 5 2.500-5.500 1.300 1.700 5.900-4.700-3.600L10 21.500l-.9-5.800-6 .6 4.300-4-4.400-3.900 6 .4z'],
};
// A bare foot, almost a person's: too long, too narrow, and the toes too long again. Two of them, set as the shoes are
const bare = () => {
  const P = new Path2D(), foot = (x, y, m) => {
    const X = (v) => x + v * m; P.moveTo(X(0.2), y + 9.4); P.bezierCurveTo(X(-1.7), y + 9.5, X(-2), y + 6.6, X(-1.5), y + 4.4); P.bezierCurveTo(X(-1.1), y + 2.4, X(-2.5), y + 0.8, X(-2.6), y - 1.4); P.bezierCurveTo(X(-2.7), y - 3.3, X(-1.2), y - 4, X(0.4), y - 3.7); P.bezierCurveTo(X(2.6), y - 3.3, X(3), y - 1.8, X(2.6), y + 0.6); P.bezierCurveTo(X(2.2), y + 3, X(2.3), y + 4.6, X(2.1), y + 6.8); P.bezierCurveTo(X(1.9), y + 8.6, X(1.4), y + 9.4, X(0.2), y + 9.4); P.closePath();
    for (const [a, b, w, h, r] of [[-2.15, -6.6, 0.95, 2.5, -0.1], [-0.5, -7.2, 0.66, 2.65, -0.02], [0.95, -6.8, 0.6, 2.4, 0.08], [2.2, -5.9, 0.56, 2.1, 0.18], [3.25, -4.6, 0.52, 1.7, 0.3]]) { const u = X(a) , v = y + b; P.moveTo(u + w * Math.cos(r * m), v + w * Math.sin(r * m)); P.ellipse(u, v, w, h, r * m, 0, Math.PI * 2); }
  }; foot(6.6, 10.2, -1); foot(17.2, 13.6, 1); return P;
};
const paths = {}; const pathOf = (k) => paths[k] || (paths[k] = k === 'bare' ? bare() : new Path2D(ICON[k][1]));
// steady noise: the same for the same numbers
export const hash = (a, b, c = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export const wave = (s, u, c = 0) => { const i = Math.floor(u), f = u - i, k = f * f * (3 - 2 * f); return hash(s, i, c) * (1 - k) + hash(s, i + 1, c) * k; };

// A soft wave, thick in its middle and dying away to nothing all round: layers of the same thin shape, each a little smaller and fainter
// than the glass it's laid on. at(u, r) puts a point on the screen: u along it, r out from its line. line and thick are along it, -1..1
export function ribbon(g, at, line, thick, rgb, alpha, layers = 7, N = 30) {
  g.fillStyle = `rgb(${rgb})`; g.globalAlpha = 1 - (1 - clamp(alpha, 0, 0.98)) ** (1 / layers);
  for (let i = 0; i < layers; i++) {
    const f = (i + 1) / layers, len = 0.5 + 0.5 * f, wide = 0.12 + 0.88 * f ** 1.25; g.beginPath();
    for (let k = 0; k <= N; k++) { const u = (k / N * 2 - 1) * len, [x, y] = at(u, line(u) + thick(u) * wide * (1 - (k / N * 2 - 1) ** 2)); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    for (let k = N - 1; k > 0; k--) { const u = (k / N * 2 - 1) * len, [x, y] = at(u, line(u) - thick(u) * wide * (1 - (k / N * 2 - 1) ** 2)); g.lineTo(x, y); }
    g.closePath(); g.fill();
  }
}

export class Ring {
  constructor() {
    const c = this.c = document.createElement('canvas'); c.id = 'soundRing'; const hud = document.getElementById('hud'); hud.insertBefore(c, hud.firstChild); this.g = c.getContext('2d');
    this.marks = []; this.heard = []; this.seed = 1; this.shown = false; this.knew = -9; this.t0 = 0; this.R = 0; this.capT = 0; this.capTop = 1e9;
  }
  remove() { this.c.remove(); this.marks = []; }
  // ---------- what's heard ----------
  // the game's one-off sounds (audio.js play). by: what's left of it on its way to you, when it's been worked out
  play(name, o, by) {
    const p = o.pos, me = G.player; if (!p || !me || name === 'heart') return; const A = G.audio, at = by || p, L = LOUD[name === 'door' ? (o.what === 'shut' ? 'door.shut' : 'door.open') : name]; if (!L) return;
    const theirs = o.low || /^p(chirp|shout|whisper|down|fall)$/.test(name), h = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (h < 1.1 && !theirs && !BEAST.test(name)) return; // (your own feet and hands)
    const e = G.cam ? G.cam.position : me.pos, d = Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z), ref = o.ref ?? 1.2, roll = o.roll ?? 1.1, oc = o.occl || 0, fc = Math.min(by ? by.fc : 20000, oc ? 2400 - oc * 1900 : 20000);
    const lv = L[0] - (by && by.slab ? 4 : 8) + db((o.vol ?? 1) * (name === 'step' ? (o.v ?? 1) / 0.8 : 1) * (by ? by.g : 1) * (1 - oc * 0.45)) + (by && by.slab ? 0 : db(ref / (ref + roll * Math.max(0, d - ref))));
    const kind = KIND[name] || 'impact', beast = BEAST.test(name), who = beast ? 'it' : theirs ? 'him' : name;
    this.hear({ kind, beast, who, key: name, x: at.x, z: at.z, lv: lv - 6 * (A.mo ? A.mo.inHide : 0), fc, up: this.storey(by ? by.slab : 0, at.y, kind === 'steps' ? 0 : 1), env: L[1], delay: o.delay || 0 });
  }
  // the monster's, told by its own sound (mosound.js): c is the way it came
  mon(k, lv, c, env) {
    const steps = k === 'step' || /^drag/.test(k), slam = /^(slam|wrench)/.test(k), cards = /^cards/.test(k);
    this.hear({ kind: steps ? 'steps' : slam ? 'door' : cards ? 'impact' : 'voice', beast: !cards && !slam, hot: slam || /^(spot|call)/.test(k), who: 'it', key: k, x: c.x, z: c.z, lv: lv - 4 - 3 * (G.audio.mo ? G.audio.mo.inHide : 0), fc: c.fc, up: this.storey(c.slab, c.y, 0.9), env, delay: 0 });
  }
  // over you (1), under you (-1), or on your floor. over: how far off its floor the sound is made
  storey(slab, y, over) { if (slab) return slab > 0 ? 1 : -1; const d = y - over - G.player.pos.y; return d > 1.9 ? 1 : d < -1.9 ? -1 : 0; }
  // the least you'd make out just now: over a room's own quiet, or over an engine near you, or the music of a chase
  least() {
    let v = FLOOR; const me = G.player.pos, A = G.audio, S = A.mo && A.mo.scene; if (S === 'chase' || S === 'seen') v = Math.max(v, -36); else if (S === 'search') v = Math.max(v, -43);
    for (const q of A.running || []) if (q.v > 1e-3) v = Math.max(v, db(q.v * 1.2 / Math.max(1.2, Math.hypot(q.x - me.x, q.y - me.y - 1.6, q.z - me.z))) - 34); return Math.min(v, -28);
  }
  hear(s) {
    const lv = s.lv - clamp(9 * Math.log2((s.kind === 'steps' ? 300 : 900) / s.fc), 0, 24), least = this.least(); if (!(lv > least)) return;
    const q = clamp((lv - FLOOR) / (TOP - FLOOR)), t = G.t + s.delay, sure = clamp((lv - least) / 9), kind = s.kind;
    // is it plain what that was? Something walking is only that, till it's loud and sharp enough to tell whose feet they are. Once
    // you've made it out you go on knowing, for as long as you go on hearing it
    let clear = sure > 0.5 && s.fc > 600; if (s.beast) { if (!clear && sure > 0.12 && t - this.knew < 3) clear = true; if (clear) this.knew = t; }
    // the same small thing from the same place, again and again, stops being news
    if (!s.beast && !s.hot && (kind === 'water' || kind === 'machine' || kind === 'impact')) {
      let r = this.heard.find((r) => r.key === s.key && Math.hypot(r.x - s.x, r.z - s.z) < 1.5); if (!r) { r = { key: s.key, x: s.x, z: s.z, n: 0, t: G.t }; this.heard.push(r); if (this.heard.length > 24) this.heard.shift(); }
      if (G.t - r.t > 25) r.n = 0; if (G.t - r.t > 0.6) r.n++; r.t = G.t; if (r.n > 3) return;
    }
    // one mark for each thing that's making a noise, and it follows that thing
    const one = s.who === 'it' || s.who === 'him'; let m = this.marks.find((k) => k.kind === kind && k.who === s.who && (one || Math.hypot(k.x - s.x, k.z - s.z) < 1.5));
    if (!m) { m = { kind, who: s.who, seed: (this.seed = (this.seed * 73 + 11) % 65521), pulses: [], q: 0, born: t }; this.marks.push(m); }
    m.x = s.x; m.z = s.z; m.up = s.up; m.soft = clamp(1 - (s.fc - 300) / 2200); m.beast = s.beast && clear; m.hot = !!s.hot && clear; m.q = Math.max(q, t < (m.end || 0) + 0.3 ? m.q * 0.8 : 0); m.last = t;
    const env = []; let h = 0; for (let i = 0; i < 80; i++) { h = Math.max(+(s.env[i] || 0), h * 0.88); if (i >= s.env.length && h < 1.5) break; env.push(h); } // (a knock is over sooner than an eye can catch it: it's let die away over half a second)
    const n = env.length * 0.05; m.pulses.push({ t, n, env, q }); if (m.pulses.length > 5) m.pulses.shift(); m.end = Math.max(m.end || 0, t + Math.min(n, 2.4));
  }
  // which way, from where you look: 0 straight ahead, a quarter turn to the right
  angle(x, z) { const e = G.cam ? G.cam.position : G.player.pos; return this.turn(Math.atan2(x - e.x, -(z - e.z)) - this.facing()); }
  facing() { const f = G.player.fwd; if (Math.hypot(f.x, f.z) > 1e-3) this.yaw = Math.atan2(f.x, -f.z); return this.yaw || 0; }
  turn(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  // ---------- drawing ----------
  level(m, t) { let v = 0; for (const p of m.pulses) { const u = (t - p.t) / 0.05, i = Math.floor(u); if (u < 0 || i > p.env.length) continue; const a = +(p.env[i] || 0), b = +(p.env[i + 1] || 0), e = (a + (b - a) * (u - i)) / 9; v = Math.max(v, p.q * e * e); } return v; }
  update() {
    const t = G.t, dt = clamp(t - this.t0, 0, 0.2); this.t0 = t; if (!(G.state === 'play' || G.state === 'cut')) { this.marks.length = 0; this.heard.length = 0; }
    for (let i = this.marks.length - 1; i >= 0; i--) if (t > this.marks[i].end + 1.1 || t < this.marks[i].born - 5) this.marks.splice(i, 1);
    const live = this.marks.filter((m) => t >= m.pulses[0].t); if (!live.length) { if (this.shown) { this.shown = false; this.c.style.display = 'none'; } return; }
    const H = document.documentElement.clientHeight || innerHeight, R0 = H * 0.28, k = (H / 375) ** 0.75, w = Math.ceil(R0 + 34 * k) * 2, dpr = Math.min(2, devicePixelRatio || 1);
    if (this.w !== w || this.dpr !== dpr) { this.w = w; this.dpr = dpr; this.c.width = this.c.height = w * dpr; this.c.style.width = this.c.style.height = w + 'px'; this.c.style.margin = `${-w / 2}px 0 0 ${-w / 2}px`; }
    if (!this.shown) { this.shown = true; this.c.style.display = 'block'; this.R = 0; }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, w); const V = { g, c: w / 2, R: R0, k, t }, e = G.cam ? G.cam.position : G.player.pos, yaw = this.facing();
    // the bearing of each, out in the world: turning your head moves the mark at once, and when the thing itself has moved it slides over.
    // (Right on top of you there's no saying which way: it stays where it was, and spreads)
    for (const m of live) { const x = m.x - e.x, z = m.z - e.z, h = m.near = Math.hypot(x, z), b = Math.atan2(x, -z); if (m.b === undefined) m.b = b; else if (h > 0.6) m.b += this.turn(b - m.b) * (1 - Math.exp(-dt / 0.07)); }
    const now = (m) => m.q * (t > m.end ? 0.2 : 1); // (what's sounding still, before what's only fading)
    // the strongest few. What would sit on top of something stronger isn't drawn
    live.sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || (b.beast ? 1 : 0) - (a.beast ? 1 : 0) || now(b) - now(a)); const put = [];
    for (const m of live) { if (put.length >= 5) break; const a = this.turn(m.b - yaw); if (put.some((q) => Math.abs(this.turn(q[1] - a)) < 0.2)) continue; put.push([m, a]); }
    // words up at the foot of the screen, and something behind you: the whole circle draws in a little, still a circle, and clear of them
    if (t > this.capT || t < this.capT - 1) { this.capT = t + 0.2; this.capTop = 1e9; for (const id of ['ptalk', 'youtalk', 'caption', 'hotName']) { const q = document.getElementById(id); if (q && q.classList.contains('show') && !q.classList.contains('gone')) { const b = q.getBoundingClientRect(); if (b.height) this.capTop = Math.min(this.capTop, b.top); } } }
    const to = put.some(([, a]) => Math.abs(a) > 1.9) ? clamp(this.capTop - H / 2 - 17 * k, H * 0.17, R0) : R0; this.R = this.R ? this.R + (to - this.R) * (1 - Math.exp(-dt / 0.1)) : to; V.R = this.R;
    for (const [m, a] of put) this.wave(V, m, a); for (const [m, a] of put) this.icon(V, m, a);
  }
  // the wave: as long and thick as the sound is loud, swelling and sinking with it, and rippling outward along the circle from its middle
  wave(V, m, a) {
    const { g, c, R, k, t } = V, e = this.level(m, t), rel = Math.sqrt(clamp(e / Math.max(0.02, m.q))); if (rel < 0.08) return; const q = 0.2 + 0.8 * m.q, S = m.seed, near = clamp(1 - m.near / 2), soft = m.soft;
    const half = (0.36 + 0.26 * q) * (0.8 + 0.2 * rel) * (1 + 0.25 * soft + 0.7 * near), body = (5 + 7.5 * q) * k * (0.55 + 0.45 * rel) * (1 + 0.5 * soft), al = (0.62 + 0.3 * q) * clamp((rel - 0.08) / 0.5) * (1 - 0.25 * soft), rgb = m.hot ? HOT : WHITE;
    const at = (u, r) => { const b = a + u * half; return [c + Math.sin(b) * (R + r), c - Math.cos(b) * (R + r)]; }, run = (u, s, f) => wave(s, Math.abs(u) * f - t * 3.2 + (u < 0 ? 40 : 0) + 900) - 0.5, amp = (0.5 + 2.6 * q * rel) * k * (1 - 0.6 * soft);
    ribbon(g, at, () => 0, () => body * 1.5, [0, 0, 0], al * 0.3, 4, 20); // (a breath of shadow, or it's lost on a pale wall)
    const n = q > 0.62 ? 3 : 2; for (let j = 0; j < n; j++) ribbon(g, at, (u) => run(u, S + j * 97, 3.6) * amp * 2 * (j ? 1.5 : 0.5), (u) => body * (j ? 0.62 : 1) * (0.75 + run(u, S + j * 31 + 7, 5) * (0.3 + 0.7 * q) * (1 - soft)), rgb, al * (j ? 0.45 : 0.72));
  }
  // what it is, on the circle, always the right way up. An arrow over or under it for a floor over or under you
  icon(V, m, a) {
    const { g, c, R, k, t } = V, gone = t > m.end ? 1 - clamp((t - m.end - 0.35) / 0.7) : 1, id = m.beast ? (m.kind === 'steps' ? 'bare' : m.kind === 'voice' ? 'maw' : m.kind) : m.kind, I = ICON[id] || [1], P = pathOf(id), big = id === 'bare';
    const z = (big ? 27 : 20) * k * (0.9 + 0.15 * m.q), x = c + Math.sin(a) * R, y = c - Math.cos(a) * R, rgb = `rgb(${m.hot ? HOT : [255, 255, 255]})`, al = clamp(0.72 + 0.35 * m.q) * gone; g.save(); g.translate(x - z / 2, y - z / 2); g.scale(z / 24, z / 24); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#000';
    if (big) { g.save(); g.translate(0.5, 0.9); g.globalAlpha = al * 0.5; g.lineWidth = 2.6; g.stroke(P); g.restore(); } // (pressed in: it came down hard)
    g.globalAlpha = al * 0.32; g.lineWidth = I[0] ? 3 : 5.4; g.stroke(P); g.globalAlpha = al; if (I[0]) { g.fillStyle = rgb; g.fill(P, I[2] || 'nonzero'); } else { g.strokeStyle = rgb; g.lineWidth = 2.5; g.stroke(P); } g.restore();
    if (m.up) { const s = 4.2 * k, d = m.up, Y = y - d * (z * 0.5 + 5.5 * k); g.globalAlpha = al; g.fillStyle = rgb; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.6 * k; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, Y - d * s * 0.75); g.lineTo(x + s, Y + d * s * 0.55); g.lineTo(x - s, Y + d * s * 0.55); g.closePath(); g.stroke(); g.fill(); }
    g.globalAlpha = 1;
  }
}
