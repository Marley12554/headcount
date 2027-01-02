// Your run, kept on the device, so a phone that drops the game while it's in the background hasn't lost it.
//
// The world is always built the same way, so a save is only what has changed since: where you are, what you carry and
// what you've taken, every door, the flags, and whatever each machine on each floor has been left at. A floor with
// something of its own to remember says so with keep(); a thing you can take says how it leaves the world with
// takes(). A run is put back once, on to a freshly loaded page (see apply).
//
// It is only ever written from a moment you could have been stood still in: never half way through a climb, a door
// being forced or a catch. While one of those is going on, the last such moment (under a second old) is what's kept.
import { PROOF } from './notes.js';
import { BASEMENT, CLAIMS, TOP, ROOF, ROOF_Y, STACK_ID } from '../world/tower.js';
import { G, floorName } from './state.js';
import { BUILD } from './pwa.js';
import { nearestStair, STAIRS } from '../world/mapdraw.js';
import { K } from '../world/grid.js';
import { input } from './input.js';

// FORMAT 2: the building without its sealed storeys. A run from the 20-storey one, or from any other stack of floors than
// tower.js has now, doesn't fit (floors, doors and heights have all moved), so it's cleared, not read (the user's call, Dec 2026)
const KEY = 'headcount.run', FORMAT = 2;
const parts = new Map(), things = new Map();
// a piece of the world that keeps something: save() -> plain data, load(data) puts it there at once and silently,
// busy(): it's in the middle of something that a save mustn't catch
export function keep(id, part) { parts.set(id, part); }
// taken: fn removes the thing from the world, as if you'd picked it up already
export function takes(id, fn) { things.set(id, [...(things.get(id) || []), fn]); }

const r2 = (v) => Math.round(v * 100) / 100;
const plain = (o, skip = []) => { const out = {}; for (const k in o) { const v = o[k]; if (!skip.includes(k) && (typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))) out[k] = v; } return out; };

// what the thing has in its head, as plain data and back: numbers, words, lists, maps, and which stairwell. Anything else
// in there (doors, working scratch) is left out
const isObj = (o) => { const q = Object.getPrototypeOf(o); return q === Object.prototype || q === null; };
function pack(o, depth = 0) {
  if (typeof o === 'number') return Number.isFinite(o) ? Math.round(o * 1000) / 1000 : undefined;
  if (typeof o === 'boolean' || typeof o === 'string') return o;
  if (!o || typeof o !== 'object' || depth > 5) return o === null ? null : undefined;
  if (STAIRS.includes(o)) return { $st: o.id };
  if (o instanceof Map) return { $m: [...o].map(([k, v]) => [pack(k, 9), pack(v, depth + 1)]).filter(([k, v]) => k !== undefined && k !== null && v !== undefined) };
  if (o instanceof Set) return { $s: [...o].map((v) => pack(v, 9)).filter((v) => v !== undefined && v !== null) };
  if (Array.isArray(o)) return o.slice(-40).map((v) => pack(v, depth + 1) ?? null);
  if (!isObj(o)) return undefined;
  const out = {}; for (const k in o) { const v = pack(o[k], depth + 1); if (v !== undefined) out[k] = v; }
  return out;
}
function unpack(o) {
  if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.map(unpack);
  if (o.$st) return STAIRS.find((q) => q.id === o.$st) || null;
  if (o.$m) return new Map(o.$m.map(([k, v]) => [k, unpack(v)]));
  if (o.$s) return new Set(o.$s);
  const out = {}; for (const k in o) out[k] = unpack(o[k]);
  return out;
}

// every door in the building by a name that survives a new build: its floor and where it stands
function doors() {
  const m = new Map();
  for (const [L, f] of G.world.floors) for (const d of f.doors) m.set(`${L}/${d.axis}${r2(d.c)},${Math.round((d.a0 + d.a1) / 2)}`, d);
  for (const s of G.world.stairs) for (const [L, d] of s.doors) m.set(`${s.place.id}${L}`, d);
  return m;
}
const nameOf = (all, d) => { for (const [k, q] of all) if (q === d) return k; return null; };
let first = null; // how each door starts: [open, locked]
export function firstLook() { first = new Map([...doors()].map(([k, d]) => [k, [r2(d.target), !!d.lock]])); }

// done something: got inside, taken or read something, or changed anything. Until then there's no run to go back to
export function progress() {
  if (G.begun) return true;
  const z = G.player.zone;
  G.begun = !!((z && z.kind !== 'outside') || G.got.length || Object.keys(G.secrets).length || Object.keys(G.flags).some((k) => !/^(saidFront$|lampOut$|q$|q\.|nudge\.)/.test(k) && G.flags[k]));
  return G.begun;
}
// is this a moment to keep?
function settled() {
  const p = G.player, mo = G.monster;
  if (G.state !== 'play' || (p.camAnim && !p.camAnim.keeps) || (p.lockMove && G.hiding.state !== 'in') || p.lockLook) return false; // (shut in a hiding place is as good a moment as any)
  if (mo && (mo.state === 'kill' || mo.state === 'carry')) return false; // (having Clyde is: see clyde)
  for (const q of parts.values()) if (q.busy && q.busy()) return false;
  return true;
}
const dying = () => { const s = G.monster && G.monster.state; return s === 'kill' || s === 'carry'; };

function take() {
  const p = G.player, w = G.world, all = doors(), D = {}, P = {};
  for (const [k, d] of all) {
    // (one it's holding open and about to let shut behind it, locked as before, is as good as shut)
    const f = first.get(k) || [0, false], free = f[1] && !d.lock ? 1 : 0, open = d.lock && G.monster && G.monster.held && G.monster.held.has(d) ? f[0] : r2(d.target);
    if (free || open !== f[0] || d.tried || d.everOpen) D[k] = [open, free, d.tried ? 1 : 0, d.everOpen ? 1 : 0];
  }
  for (const [id, q] of parts) { const v = q.save(); if (v !== undefined && v !== null) P[id] = v; }
  const sp = w.special ? w.special.kind : null, e = w.elev, z = p.zone;
  return {
    v: FORMAT, stack: STACK_ID, build: BUILD, at: Date.now(), t: r2(G.t), playT: r2(G.game.playT || 0), deaths: G.deaths,
    place: !z || z.kind === 'outside' ? 'Outside' : z.kind === 'elev' ? 'Elevator' : z.kind === 'stair' ? `Stairs, ${name(Math.round(p.pos.y / 4))}` : name(z.level),
    flags: plain(G.flags), secrets: Object.keys(G.secrets).filter((k) => G.secrets[k]),
    inv: G.invOrder.map((id) => [id, G.inv[id].name, G.inv[id].desc]), held: G.held || null, got: G.got.slice(), used: G.used.slice(),
    p: { x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z), yaw: r2(p.yaw), pitch: r2(p.pitch), eye: r2(p.eye), low: r2(p.crouchT), latch: input.crouchLatch || p.crouchKeyLatch ? 1 : 0, forced: p.forced ?? null, sp, stamina: r2(p.stamina), out: !!p.exhausted, vx: r2(p.vel.x), vz: r2(p.vel.y) },
    light: !!G.flashlight.on, doors: D, parts: P,
    lift: e ? { L: e.moving && e.target !== null ? e.target : e.level, open: e.state === 'open' || e.state === 'opening', in: !!(z && z.kind === 'elev'), now: { ...plain({ state: e.state, y: e.y, level: e.level, target: e.target, moving: !!e.moving, from: e.from, to: e.to, dur: e.dur, mt: e.mt, doorT: e.doorT, openTimer: e.openTimer, want: [...e.calls].join() }) } } : null,
    dir: director(), mo: monster(all), pa: clyde(all),
  };
}
const name = (L) => (L === 0 ? 'Lobby' : L >= ROOF ? 'Roof' : L < 0 ? floorName(L) : 'Floor ' + floorName(L));

// ---------------- the ones who move ----------------
function director() {
  const D = G.director; if (!D) return null;
  return { ...plain(D), visited: [...D.visited], pending: D.pending ? { what: D.pending.what, t: r2(D.pending.t), L: D.pending.L } : null };
}
// nothing of it is lost by closing the game: where it is, what it's doing, what it knows and what it's on its way to
const HEAD = ['mo', 'k', 'log', 'legs', 'legPath', 'goOpts', 'stuck', 'stuckLog', 'lunge', 'rip', 'openM', 'where', 'carWait', '_la'], MIND = ['opened', 'openedT', 'doors', 'patrol', 'belief', 'kills'];
const without = (o, l) => { const q = {}; for (const k in o) if (!l.includes(k)) q[k] = o[k]; return q; };
function monster(all = doors()) {
  const mo = G.monster, B = mo && mo.brain; if (!mo || !mo.spawned) return null;
  const F = mo.finale, K = B.k;
  return {
    where: B.where, L: mo.level ?? Math.round(mo.pos.y / 4), x: r2(mo.pos.x), y: r2(mo.pos.y), z: r2(mo.pos.z), yaw: r2(mo.yaw), active: mo.active,
    plan: B.plan, hot: B.plan === 'hunt' || mo.state === 'take' || !!B.seeP, prey: mo.prey || null, enc: mo.encounter || 0,
    k: pack(without(K, MIND)), belief: pack(K.belief), kills: K.kills.slice(-10),
    b: pack(without(B, HEAD)), go: B.legs ? { there: !!B.arrived(), speed: B.goOpts && r2(B.goOpts.speed), run: !!(B.goOpts && B.goOpts.run), stopAt: B.goOpts && B.goOpts.stopAt, via: B.goOpts && B.goOpts.stairs && pack(B.goOpts.stairs.via) } : null,
    took: mo.state === 'take' || undefined, v: r2(mo.body.speed), wait: r2(mo.waitT || 0), at: mo.doorWait ? nameOf(all, mo.doorWait) : null,
    rush: B.lunge ? { t: r2(B.lunge.t), him: B.lunge.prey !== G.player, ux: r2(B.lunge.ux || 0), uz: r2(B.lunge.uz || 0) } : null, // (half way through a rush at you)
   
    opened: K.opened.size ? [...all].filter(([, d]) => K.opened.has(d)).map(([k]) => k) : [], held: mo.held ? [...mo.held].map(([d, h]) => [nameOf(all, d), r2(d.target), h.side, r2(h.t), !!h.quiet]) : [],
    finale: F ? { variant: F.variant, i: F.i, cur: F.cur, lobbyOn: !!F.lobbyOn, done: !!F.done, real: F.real || null } : null,
  };
}
const CLYDE = ['deadT', 'reactT', 'stillSaidT', 'behindT', 'hintT', 'proT', 'reunionT', 'apartSaid', 'askedWhat', 'warnedCalm', 'balkSaid', 'gagDone', 'searchCool', 'seekSaidCareful', 'suggested', 'floorL', 'floorT', 'shareCool', 'peekSaidT'];
// lying low: the place he's in (or nearly), where he'd come out of it, and whether you told him to
const hidOf = (c) => { const n = c.nook && c.nook.st !== 'out going' ? c.nook.s : null, d = c.danger; return !c.dead && !c.seizedBy && (n || c.hideHere) ? { id: n ? n.id : undefined, f: n ? [r2(n.front.x), r2(n.front.z)] : undefined, told: d.low && d.low.told ? 1 : 0, for: d.low ? r2(G.t - d.low.t) : 0 } : undefined; };
function clyde(all) {
  const c = G.partner; if (!c || !c.enabled) return null;
  const set = (s) => (s ? [...s].map((d) => nameOf(all, d)).filter(Boolean) : []), num = {};
  for (const k of CLYDE) if (['number', 'boolean', 'string'].includes(typeof c[k]) && c[k] === c[k]) num[k] = c[k];
  return {
    x: r2(c.pos.x), y: r2(c.pos.y), z: r2(c.pos.z), yaw: r2(c.yaw), dead: !!c.dead || !!c.seizedBy, // (in its hands: that's him gone)
    wait: c.mode === 'wait' && !c.hideHere, hid: hidOf(c), num, line: { ...c.lastLine },
    map: c.map.save(), you: c.u && Number.isFinite(c.u.x) ? { x: r2(c.u.x), y: r2(c.u.y), z: r2(c.u.z) } : null, // what he has found of the place, and where he thinks you are
    ev: c.memory.ev.slice(-80), been: c.been ? [...c.been] : [], locked: set(c.lockedDoors), tried: set(c.triedDoors), diedAt: c.diedAt || null, lastSawP: c.lastSawP || null,
    marks: (c.marks || []).filter((m) => m.kind === 'danger').map((m) => ({ x: r2(m.x), y: r2(m.y), z: r2(m.z), level: m.level, t: m.t })),
  };
}

// ---------------- writing it ----------------
let caught = false, last = null, sinceSnap = 0, sinceWrite = 0, lastKey = '', off = false;
const wanted = () => !off && G.saves !== false && G.game && G.game.started && first && (G.state === 'play' || G.state === 'cut') && progress();
function write(s) {
  if (!s) return false;
  // no room, or storage switched off: play on, there's just nothing to go back to
  try { localStorage.setItem(KEY, JSON.stringify(s)); sinceWrite = 0; return true; } catch (e) { return false; }
}
// called every frame of play
export function tick(dt) {
  // (it has you: that's kept at once, so there's no closing the game in time)
  if (dying() !== caught) { caught = !caught; if (caught) saveNow(); }
  sinceSnap += dt; sinceWrite += dt;
  if (sinceSnap < 0.8) return;
  sinceSnap = 0;
  if (!wanted() || !settled()) return;
  last = take();
  // written when something has happened (a floor, a door unlocked, a thing taken), and every few seconds anyway
  const key = last.place + last.got.length + last.used.length + JSON.stringify(last.flags) + Object.values(last.doors).filter((d) => d[1]).length + last.secrets.length;
  if (key !== lastKey || sinceWrite > 6) { lastKey = key; write(last); }
}
// the page is going away (or into the background, from where a phone may never bring it back)
export function saveNow() {
  if (!wanted()) return false;
  if (settled()) last = take();
  let s = last;
  // caught, and gone before you came round: you come round in the safe room, as you would have
  if (s && dying()) {
    const c = G.checkpoint, R = s.parts.roof;
    s = { ...s, deaths: G.deaths + (G.monster.state === 'kill' ? 1 : 0), place: name(c.L), p: { ...s.p, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: 0, eye: 1.62, forced: null, sp: null, stamina: 1, out: false, vx: 0, vz: 0 }, lift: s.lift && { ...s.lift, in: false }, mo: { ...monster(), fed: true } };
    if (R && R.riding) s.parts = { ...s.parts, roof: { ...R, riding: false, py: ROOF_Y } };
  }
  return write(s);
}
export const toLose = () => wanted() && !!last; // is there a run that would be gone, if it can't be written?
export function clearSave() { last = null; lastKey = ''; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
export const now = () => take(); // (for the tests)
export function stopSaving() { off = true; clearSave(); }

// ---------------- reading it ----------------
// what's there: { save } a run to go back to, { bad: true } one that can't be read, or {}
export function look() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); if (sessionStorage.getItem('hc_badsave')) { sessionStorage.removeItem('hc_badsave'); return { bad: true }; } } catch (e) { return {}; }
  if (!raw) return {};
  try {
    const s = JSON.parse(raw);
    if (s && (s.v >= 1 && s.v < FORMAT || s.v === FORMAT && s.stack !== STACK_ID)) { localStorage.removeItem(KEY); return {}; }
    if (s.v > FORMAT || !s.v || !s.p || ![s.p.x, s.p.y, s.p.z].every(Number.isFinite) || !s.flags || !s.doors) throw new Error('not one of ours');
    return { save: s };
  } catch (e) { setAside(raw); return { bad: true }; }
}
function setAside(raw) { try { localStorage.removeItem(KEY); localStorage.setItem(KEY + '.unread', raw); } catch (e) { /* ignore */ } }
// it went wrong half way: start the page afresh, and have the title say so
export function giveUp(e) {
  console.error('save', e);
  off = true;
  try { setAside(localStorage.getItem(KEY)); sessionStorage.setItem('hc_badsave', '1'); } catch (q) { /* ignore */ }
  location.reload();
}
export function ago(s) {
  const m = Math.floor((s.playT || 0) / 60);
  return `${s.place} · ${m < 1 ? 'under a minute' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'} played`;
}

// put a run back. The page has just loaded and nothing has happened in it yet
export function apply(s) {
  const w = G.world, p = G.player, A = G.audio, play = A.play;
  A.play = () => {}; // (nothing that's put back makes the sound of happening)
  const odd = (what, e) => console.warn('save: ' + what, e);
  try {
    G.t = s.t || 0; G.game.playT = s.playT || 0; G.deaths = s.deaths || 0; G.begun = true;
    Object.assign(G.flags, s.flags);
    for (const k of s.secrets || []) G.secrets[k] = true;
    // what you have, and what's no longer lying where it was
    for (const [id, nm, desc] of s.inv || []) G.give(id, nm, desc);
    if (G.flag('proof') && !G.has(PROOF.id)) G.give(PROOF.id, PROOF.name, PROOF.desc); // (from before it was something you carried)
    G.got = [...new Set([...(s.got || []), ...G.got])]; G.used = (s.used || []).slice();
    for (const id of G.got) for (const fn of things.get(id) || []) fn();
    G.held = s.held && G.has(s.held) ? s.held : null;
    // doors. One that has moved since the save (a new build) keeps its lock, unless its key has already been spent on it
    const all = doors();
    for (const [k, d] of all) {
      const q = s.doors[k];
      const l = d.lock, spent = l && l.type === 'key' && G.used.includes(l.id);
      if (l && ((q && q[1]) || spent)) { d.lock = null; d.setLed(true); }
      if (!q) continue;
      d.tried = !!q[2]; d.everOpen = !!q[3];
      const max = q[0] > 0 ? d.maxPos : d.maxNeg;
      d.setAngle(Math.sign(q[0]) * Math.min(Math.abs(q[0]), max ?? 9));
    }
    if (G.flag('sealed')) { w.floors.get(0).sealInstant(); w.ext.way.set(0, true); }
    for (const [id, q] of parts) if (s.parts && id in s.parts) { try { q.load(s.parts[id]); } catch (e) { odd(id, e); } }
    if (G.flag('power')) {
      G.game.powerT = 10;
      for (const f of w.floors.values()) { if (f.def.onPower) f.def.onPower(f); if (f.onPower) f.onPower(); }
    }
    for (const q of parts.values()) if (q.after) q.after();
    const e = w.elev, U = s.lift;
    if (e && U && e.landing.has(U.L)) {
      e.level = U.L; e.y = U.L * 4; e.target = null; e.moving = false; e.state = 'idle'; e.doorT = 0; e.shownLevel = U.L;
      if (U.now) {
        const { want, ...now } = U.now; U.now = now;
        Object.assign(e, now); if (now.target === undefined) e.target = null;
        e.calls = new Set((want || '').split(',').filter(Boolean).map(Number).filter((L) => e.landing.has(L)));
        if (!e.moving && e.target !== null) { if (e.landing.has(e.target) && e.target !== e.level) e.calls.add(e.target); e.target = null; } // (runs saved on the older lift)
        if (e.moving) { const m = U.now.mt; e.startMove(); Object.assign(e, U.now, { mt: m }); e.shownLevel = Math.round(e.y / 4); }
        for (const b of e.buttons) b.lit = b.L === e.target || e.calls.has(b.L) ? 1 : 0;
      } else if (U.in || U.open) e.openDoors();
    }
    if (e && e.drawInd) { e.drawInd(floorName(e.shownLevel ?? e.level)); e.recall(); }
    G.flashlight.on = !!s.light;
    putPlayer(s, U); G.hiding.restore();
    G.noises.length = 0;
    try { putDirector(s.dir); putMonster(s.mo, s, all); } catch (q) { odd('monster', q); }
    try { putClyde(s.pa, all); } catch (q) { odd('clyde', q); }
    G.noises.length = 0;
    last = s; // (until there's a newer moment to keep: caught in the first second back, it's this run that ends in the safe room)
  } finally { A.play = play; }
}
function putPlayer(s, U) {
  const w = G.world, p = G.player, q = s.p, zones = { plenum: (w.floors.get(CLAIMS) || {}).plenumZone, gondola: G.roofST && G.roofST.gz };
  w.special = q.sp && zones[q.sp] ? zones[q.sp] : null;
  let { x, y, z } = q;
  if (U && U.in) y = w.elev.y;
  p.setPose(x, y, z, q.yaw, q.pitch); p.forced = q.forced; p.eye = q.eye || 1.62; stance(p, q); p.stamina = q.stamina ?? 1; p.exhausted = !!q.out; p.vel.set(q.vx || 0, q.vz || 0);
  p.zone = null; p.zone = w.zoneFor(p.pos, null);
  // somewhere you can stand: if the building has changed under you, the nearest place on that floor, or its stairs
  const Z = p.zone;
  if (Z && Z.kind === 'floor') {
    const g = Z.floor.grid, c = (G.collAgent = p, Z.collide(x, z, p.r)); G.collAgent = null;
    if (!g.in(Math.floor(x * 5), Math.floor(z * 5)) || Math.hypot(c[0] - x, c[1] - z) > 0.12 || Z.stuck()) {
      // the same room, if there's any of it: not through a wall into one that may be locked, nor into the strip of nothing past the outside
      const open = (a, b) => { if (!Z.floor.inside(a, b)) return false; for (let k = 0, m = Math.ceil(Math.hypot(a - x, b - z) * 10); k <= m; k++) { const c = [Math.floor((x + (a - x) * k / m) * 5), Math.floor((z + (b - z) * k / m) * 5)]; if (!g.in(...c) || (g.k[g.si(...c)] !== K.EMPTY && g.k[g.si(...c)] !== K.PROP)) return false; } return true; };
      const n = g.nearestWalkable(x, z, 6, open) || g.nearestWalkable(x, z, 6, (a, b) => Z.floor.inside(a, b));
      if (n) p.pos.set((n[0] + 0.5) / 5, y, (n[1] + 0.5) / 5); else home(p);
    }
  }
  if (!p.zone || !Number.isFinite(p.pos.x)) home(p);
  p.zone = w.zoneFor(p.pos, p.zone); if (p.zone && p.zone.ground) p.pos.y = p.zone.ground(p.pos.x, p.pos.z, p.pos.y);
}
// down or on your feet, as you were. Crouched by a switch (the phone's button, or Toggle crouch), it's still on; by holding a
// key, you're down as long as the key is. Runs from before this was kept come back standing, as they always have
function stance(p, q) {
  if (q.low === undefined) return;
  if (q.latch && input.touchMode) input.setCrouch(true); else if (q.latch && input.crouchToggle) p.crouchKeyLatch = true;
  p.crouching = q.latch && (input.crouchLatch || p.crouchKeyLatch) || input.down('KeyC') || input.down('ControlLeft') || input.down('ControlRight') || lowRoom(p);
  p.crouchT = p.crouching ? Math.max(q.low, 0.62) : 0; if (q.forced == null && !p.crouching) p.eye = 1.62;
}
const lowRoom = (p) => { const z = G.world.zoneFor(p.pos, null); return !!(z && (z.forceCrouch || (z.crouchAt && z.crouchAt(p.pos)))); };
function home(p) { const c = G.checkpoint; G.world.special = null; p.forced = null; p.eye = 1.62; p.setPose(c.x, c.y, c.z, c.yaw); }
function putDirector(d) {
  const D = G.director; if (!D || !d) return;
  for (const k of ['boldness', 'cool', 'insideT', 'encounters', 'stairT', 'wellDone', 'finale', 'hunts']) if (d[k] !== undefined) D[k] = d[k];
  const R = G.roofST; D.finale = !!(R && (R.away || R.landed || R.steppedOff)); // (runs saved when only getting on counted as leaving)
  D.visited = new Set(d.visited || []);
  if (d.pending && d.pending.what) D.arm(d.pending.what, d.pending.t, d.pending.L);
}
// It's exactly where it was, doing exactly what it was doing: closing the game never shakes it off. You get a few seconds
// to see where you are first, in which nothing moves at all (see Game.step), so there's nothing to be had by doing it again
function putMonster(m, s, all) {
  const mo = G.monster, p = G.player; if (!mo || !m) return;
  const B = mo.brain, K = B.k, w = G.world;
  mo.spawned = true;
  { const k = unpack(m.k) || {}; for (const q in k) if (q in K || q === 'floorDone' || ['himT', 'met', 'deafT'].includes(q) || q === 'tookT' || q === 'roofOpen' || q === 'carBlockT') K[q] = k[q]; } K.kills = m.kills || []; // (only what it still keeps: runs saved when its mind was another one hold more)
  if (m.finale && G.director.finale) {
    const F = m.finale; mo.finaleStart(F.variant); Object.assign(mo.finale, { i: F.i, cur: F.cur, done: F.done, py: p.pos.y, real: F.real || null });
    if (F.lobbyOn) mo.finaleLand(); else if (F.cur !== null && F.cur !== undefined && !F.done) mo.placeBeat(F.cur, F.i - 1);
    return;
  }
  const at = spot(m); if (!at) { mo.spawned = false; return; }
  mo.putBack(at); mo.body.speed = m.v || 0; // (at a run, if it was)
  const b = unpack(m.b) || {}, { plan, why, pd, planT, dest } = b;
  for (const k of ['plan', 'why', 'pd', 'planT', 'dest']) delete b[k];
  Object.assign(B, b); K.belief = unpack(m.belief) || null; mo.prey = m.prey || null; mo.encounter = m.enc || 0;
  for (const k of m.opened || []) if (all.has(k)) K.opened.add(all.get(k));
  for (const [k, a, side, t, quiet] of m.held || []) { const d = all.get(k); if (d && d.lock && a) { d.setAngle(a); (mo.held || (mo.held = new Map())).set(d, { t, side, quiet }); } }
  if (m.fed) {
    // it had just had you. It's done there, and it isn't stood waiting where you come round: it has walked off by then
    B.lastAt = { level: at.L, x: at.x, z: at.z }; B.afterRespawn({ L: G.checkpoint.L, x: p.pos.x, z: p.pos.z });
    if (at.where === 'floor' && at.L === (G.checkpoint.L ?? 0) && Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < 24) { const to = mo.farFrom(p.pos); if (to && B.go(to, { speed: 2.4 })) for (let i = 0; i < 1200 && B.walk(1 / 30); i++); }
    return;
  }
  if (!plan || mo.moved || !PLANS.has(plan) && !WAS[plan]) { if (K.belief) B.setPlan('search', 'where it was', { force: true, from: K.belief.t }); return; }
  // (what it used to do before it was made again: coming for you is still that, and everything else is walking the building)
  if (WAS[plan]) { if (WAS[plan] === 'hunt' && K.belief) { B.enc = true; mo.prey = 'player'; B.setPlan('hunt', 'it was after you', { force: true, phase: 'chase', t0: G.t }); } else B.setPlan('patrol', 'where it was', { force: true }); return; }
  const q = pd || {}; delete q.lastTgt; if (plan === 'search') { delete q.at; }
  B.setPlan(plan, why, { ...q, force: true }); B.planT = planT || 0;
  if (q.den && q.den.ph !== 'run' && q.den.ph !== 'down' && Number.isFinite(q.den.cx)) { const b = mo.body, w = q.den; b.den = b.k.den = 1; b.low.w = Math.max(0.6, (w.cx - mo.pos.x) * w.nx + (w.cz - mo.pos.z) * w.nz); b.low.in = b.k.din = -0.2; } // (down at the way into the safe room: so it still is)
  if (m.go && dest) {
    if (m.go.there) { B.legs = []; B.li = 0; B.dest = dest; } else B.go(dest, { speed: m.go.speed ?? 1.2, run: !!m.go.run, stopAt: m.go.stopAt ?? 0.45, stairs: m.go.via ? { via: unpack(m.go.via) } : null });
  }
  if (m.rush && plan === 'hunt') B.lunge = { t: m.rush.t, prey: m.rush.him && G.partner ? G.partner : p, ux: m.rush.ux || 0, uz: m.rush.uz || 0 };
  mo.waitT = m.wait || 0; if (m.at && all.has(m.at)) mo.doorWait = all.get(m.at);
  if (m.took) B.tookHim();
}
const PLANS = new Set(['dormant', 'patrol', 'investigate', 'search', 'hunt', 'fed']), WAS = { roam: 'patrol', avoid: 'patrol', sneakup: 'patrol', ambush: 'patrol', stalk: 'patrol', retreat: 'patrol', watch: 'patrol', goto: 'patrol', approach: 'hunt', stare: 'hunt', ground: 'hunt' };
// where it was, to the step. Only if nobody could stand there (the building has changed under it) the nearest place on that
// floor where it could, and it's noted
function spot(m) {
  const mo = G.monster, w = G.world, q = { where: m.where, L: m.L, x: m.x, y: m.y, z: m.z, yaw: m.yaw }, ok = [m.x, m.y, m.z].every(Number.isFinite) && m.active && !m.finale;
  const off = (why, to) => { console.info('save: it was moved, ' + why, JSON.stringify([m.where, m.L, m.x, m.y, m.z]), '->', JSON.stringify([to.L, to.x, to.z])); mo.moved = true; return to; };
  mo.moved = false;
  if (ok && m.where === 'stair') { const st = nearestStair(m.x, m.z); if (st.inside(m.x, m.z, 3.4) && m.y > st.min * 4 - 1 && m.y < st.max * 4 + 1) return q; }
  if (ok && m.where === 'shaft' && Math.hypot(m.x - 24.5, m.z - 14.6) < 4.5) return q;
  const f = m.where === 'floor' && w.floors.get(m.L);
  if (ok && f) {
    q.y = f.y; const n = f.grid.nearestWalkable(m.x, m.z, 0.7); if (n) return q;
    let best = null, bd = 1e9; for (const c of mo.candidates(m.L).all) { const d = Math.hypot(c[0] - m.x, c[1] - m.z); if (d < bd) { bd = d; best = c; } }
    if (best) return off('nobody can stand there', { ...q, x: best[0], z: best[1] });
  }
  // nowhere at all: the nearest floor there is, away from its stairs
  const y = Number.isFinite(m.y) ? m.y : BASEMENT * 4, PL = Math.round(G.player.pos.y / 4), L = [...w.floors.keys()].filter((l) => l <= TOP && l !== PL).sort((a, b) => Math.abs(a * 4 - y) - Math.abs(b * 4 - y))[0];
  let best = null, bd = -1; if (L !== undefined) for (const c of mo.candidates(L).all) { const d = nearestStair(c[0], c[1], L).toDoor(c[0], c[1]); if (d > bd) { bd = d; best = c; } }
  return best && off('it was nowhere', { where: 'floor', L, x: best[0], y: L * 4, z: best[1], yaw: 0 });
}
function putClyde(c, all) {
  const pa = G.partner; if (!pa) return;
  pa.enable(!!c); if (!c) return;
  const p = G.player, set = (l) => new Set((l || []).map((k) => all.get(k)).filter(Boolean));
  Object.assign(pa, c.num); Object.assign(pa.lastLine, c.line); pa.invN = undefined;
  pa.memory.ev = c.ev || []; pa.been = new Set(c.been); pa.lockedDoors = set(c.locked); pa.triedDoors = set(c.tried); pa.diedAt = c.diedAt; pa.lastSawP = c.lastSawP;
  for (const m of c.marks || []) Object.assign(pa.newMark('danger', m.x, m.z), m);
  if ([c.x, c.y, c.z].every(Number.isFinite) && c.y > -20) pa.place(c.x, c.y, c.z, c.yaw);
  // (a run saved before he kept a map of his own: he starts one from here, and knows where you are to begin with)
  pa.map.load(c.map); const y = c.you && [c.you.x, c.you.y, c.you.z].every(Number.isFinite) ? c.you : c.map ? null : p.pos;
  pa.u = y ? { x: y.x, y: y.y, z: y.z, zone: c.map ? G.world.zoneFor({ x: y.x, y: y.y, z: y.z }, G.world.ext.zone) : p.zone, vx: 0, vz: 0, speed: 0, t: G.t - 5, how: 'guess' } : null; pa.find = null;
  { const H = G.hiding, q = H && H.state !== 'out' && H.inside; if (pa.u && q && q.front && Math.hypot(pa.u.x - q.at.x, pa.u.z - q.at.z) < 1.6 && Math.abs(pa.u.y - q.y) < 1) { pa.u.x = q.front.x; pa.u.z = q.front.z; } } // (you're in a hiding place he knows of: he goes to the front of it. Older saves had him going to the inside, which nobody can)
  if (c.dead) { pa.lightsOut(); pa.alive = false; pa.dead = true; pa.mode = 'gone'; pa.dropV = 0; pa.lift = 0; pa.fallT = 0.98; pa.deadT = c.num.deadT || 0; return; }
  // (that one's gone since, or torn open: he's on the floor by it, low)
  if (c.hid) { if (c.hid.f && c.hid.f.every(Number.isFinite)) { pa.place(c.hid.f[0], c.y, c.hid.f[1], c.yaw); if (c.hid.id) pa.putIn(c.hid.id); } pa.setMode('wait'); pa.hideHere = true; pa.danger.lie(!!c.hid.told); pa.danger.low.t = G.t - (+c.hid.for || 0); }
  else if (c.wait) pa.setMode('wait');
  else pa.setMode('follow');
}
