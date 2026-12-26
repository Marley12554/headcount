// Your run, kept on the device, so a phone that drops the game while it's in the background hasn't lost it.
//
// The world is always built the same way, so a save is only what has changed since: where you are, what you carry and
// what you've taken, every door, the flags, and whatever each machine on each floor has been left at. A floor with
// something of its own to remember says so with keep(); a thing you can take says how it leaves the world with
// takes(). A run is put back once, on to a freshly loaded page (see apply).
//
// It is only ever written from a moment you could have been stood still in: never half way through a climb, a door
// being forced or a catch. While one of those is going on, the last such moment (under a second old) is what's kept.
import { CLAIMS, TOP, ROOF, ROOF_Y, STACK_ID } from '../world/tower.js';
import { G, floorName } from './state.js';
import { BUILD } from './pwa.js';
import { nearestStair } from '../world/mapdraw.js';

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
  G.begun = !!((z && z.kind !== 'outside') || G.got.length || Object.keys(G.secrets).length || Object.keys(G.flags).some((k) => k !== 'saidFront' && G.flags[k]));
  return G.begun;
}
// is this a moment to keep?
function settled() {
  const p = G.player, mo = G.monster;
  if (G.state !== 'play' || p.camAnim || p.lockMove || p.lockLook) return false;
  if (mo && (mo.state === 'kill' || mo.state === 'carry' || mo.state === 'take')) return false;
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
    p: { x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z), yaw: r2(p.yaw), pitch: r2(p.pitch), eye: r2(p.eye), forced: p.forced ?? null, sp, stamina: r2(p.stamina) },
    light: !!G.flashlight.on, doors: D, parts: P,
    lift: e ? { L: e.moving && e.target !== null ? e.target : e.level, open: e.state === 'open' || e.state === 'opening', in: !!(z && z.kind === 'elev') } : null,
    dir: director(), mo: monster(), pa: clyde(all),
  };
}
const name = (L) => (L === 0 ? 'Lobby' : L >= ROOF ? 'Roof' : L < 0 ? floorName(L) : 'Floor ' + floorName(L));

// ---------------- the ones who move ----------------
function director() {
  const D = G.director; if (!D) return null;
  return { ...plain(D), visited: [...D.visited], pending: D.pending ? { what: D.pending.what, t: r2(D.pending.t), L: D.pending.L } : null };
}
function monster() {
  const mo = G.monster, B = mo && mo.brain; if (!mo || !mo.spawned) return null;
  const F = mo.finale, K = B.k;
  return {
    where: B.where, L: mo.level ?? Math.round(mo.pos.y / 4), x: r2(mo.pos.x), y: r2(mo.pos.y), z: r2(mo.pos.z), yaw: r2(mo.yaw), active: mo.active,
    plan: B.plan, hot: B.plan === 'hunt' || B.plan === 'approach' || B.plan === 'stare' || mo.state === 'take' || !!B.seeP,
    k: plain(K, ['pin']), hides: K.hides.map((h) => ({ ...h })), react: { ...K.react }, kills: K.kills.slice(-10), nextGlimpse: Number.isFinite(B.nextGlimpse) ? r2(B.nextGlimpse) : 0,
    finale: F ? { variant: F.variant, i: F.i, cur: F.cur, lobbyOn: !!F.lobbyOn, done: !!F.done, real: F.real || null } : null,
  };
}
const CLYDE = ['deadT', 'reactT', 'stillSaidT', 'behindT', 'hintT', 'proT', 'reunionT', 'apartSaid', 'askedWhat', 'warnedCalm', 'balkSaid', 'gagDone', 'searchCool', 'seekSaidCareful', 'suggested', 'floorL', 'floorT', 'shareCool', 'peekSaidT'];
function clyde(all) {
  const c = G.partner; if (!c || !c.enabled) return null;
  const set = (s) => (s ? [...s].map((d) => nameOf(all, d)).filter(Boolean) : []), num = {};
  for (const k of CLYDE) if (['number', 'boolean', 'string'].includes(typeof c[k]) && c[k] === c[k]) num[k] = c[k];
  return {
    x: r2(c.pos.x), y: r2(c.pos.y), z: r2(c.pos.z), yaw: r2(c.yaw), dead: !!c.dead, wait: c.mode === 'wait' && !c.hideHere, num, line: { ...c.lastLine },
    map: c.map.save(), you: c.u && Number.isFinite(c.u.x) ? { x: r2(c.u.x), y: r2(c.u.y), z: r2(c.u.z) } : null, // what he has found of the place, and where he thinks you are
    ev: c.memory.ev.slice(-80), been: c.been ? [...c.been] : [], locked: set(c.lockedDoors), tried: set(c.triedDoors), diedAt: c.diedAt || null, lastSawP: c.lastSawP || null,
    marks: (c.marks || []).filter((m) => m.kind === 'danger').map((m) => ({ x: r2(m.x), y: r2(m.y), z: r2(m.z), level: m.level, t: m.t })),
  };
}

// ---------------- writing it ----------------
let last = null, sinceSnap = 0, sinceWrite = 0, lastKey = '', off = false;
const wanted = () => !off && G.saves !== false && G.game && G.game.started && first && (G.state === 'play' || G.state === 'cut') && progress();
function write(s) {
  if (!s) return false;
  // no room, or storage switched off: play on, there's just nothing to go back to
  try { localStorage.setItem(KEY, JSON.stringify(s)); sinceWrite = 0; return true; } catch (e) { return false; }
}
// called every frame of play
export function tick(dt) {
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
  if (s && dying()) { const c = G.checkpoint; s = { ...s, deaths: G.deaths + (G.monster.state === 'kill' ? 1 : 0), place: name(c.L), p: { ...s.p, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: 0, eye: 1.62, forced: null, sp: null, stamina: 1 }, lift: s.lift && { ...s.lift, in: false }, mo: monster() && { ...monster(), hot: false, plan: 'fed' } }; }
  return write(s);
}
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
      if (U.in || U.open) e.openDoors();
    }
    if (e && e.drawInd) { e.drawInd(floorName(e.level)); e.recall(); }
    G.flashlight.on = !!s.light;
    putPlayer(s, U);
    G.noises.length = 0;
    try { putDirector(s.dir); putMonster(s.mo, s); } catch (q) { odd('monster', q); }
    try { putClyde(s.pa, all); } catch (q) { odd('clyde', q); }
    G.noises.length = 0;
  } finally { A.play = play; }
}
function putPlayer(s, U) {
  const w = G.world, p = G.player, q = s.p, zones = { plenum: (w.floors.get(CLAIMS) || {}).plenumZone, gondola: G.roofST && G.roofST.gz };
  w.special = q.sp && zones[q.sp] ? zones[q.sp] : null;
  let { x, y, z } = q;
  if (U && U.in) y = w.elev.y;
  p.setPose(x, y, z, q.yaw, q.pitch); p.forced = q.forced; p.eye = q.eye || 1.62; p.stamina = q.stamina ?? 1;
  p.zone = null; p.zone = w.zoneFor(p.pos, null);
  // somewhere you can stand: if the building has changed under you, the nearest place on that floor, or its stairs
  const Z = p.zone;
  if (Z && Z.kind === 'floor') {
    const g = Z.floor.grid, c = Z.collide(x, z, p.r);
    if (!g.in(Math.floor(x * 5), Math.floor(z * 5)) || Math.hypot(c[0] - x, c[1] - z) > 0.12 || Z.stuck()) {
      const n = g.nearestWalkable(x, z, 6);
      if (n) p.pos.set((n[0] + 0.5) / 5, y, (n[1] + 0.5) / 5); else home(p);
    }
  }
  if (!p.zone || !Number.isFinite(p.pos.x)) home(p);
  p.zone = w.zoneFor(p.pos, p.zone); if (p.zone && p.zone.ground) p.pos.y = p.zone.ground(p.pos.x, p.pos.z, p.pos.y);
}
function home(p) { const c = G.checkpoint; G.world.special = null; p.forced = null; p.eye = 1.62; p.setPose(c.x, c.y, c.z, c.yaw); }
function putDirector(d) {
  const D = G.director; if (!D || !d) return;
  for (const k of ['boldness', 'cool', 'insideT', 'encounters', 'stairT', 'wellDone', 'finale', 'hunts']) if (d[k] !== undefined) D[k] = d[k];
  const R = G.roofST; D.finale = !!(R && (R.away || R.landed || R.steppedOff)); // (runs saved when only getting on counted as leaving)
  D.visited = new Set(d.visited || []);
  if (d.pending && d.pending.what) D.arm(d.pending.what, Math.max(d.pending.t, 12), d.pending.L);
}
// It is where it was if that's well away from you. If it was onto you, or near, you come back to it having lost you:
// it's on another floor, walking off. (You were looking at a title screen: nobody sees it get there)
const CLEAR = 20;
function putMonster(m, s) {
  const mo = G.monster, p = G.player; if (!mo || !m) return;
  const B = mo.brain, K = B.k, w = G.world, ST = G.roofST;
  mo.spawned = true;
  Object.assign(K, m.k); K.hides = m.hides || []; Object.assign(K.react, m.react); K.kills = m.kills || []; B.nextGlimpse = m.nextGlimpse;
  if (m.finale && G.director.finale) {
    const F = m.finale; mo.finaleStart(F.variant); Object.assign(mo.finale, { i: F.i, cur: F.cur, done: F.done, py: p.pos.y, real: F.real || null });
    if (F.lobbyOn) mo.finaleLand(); else if (F.cur !== null && F.cur !== undefined && !F.done) mo.placeBeat(F.cur, F.i - 1);
    return;
  }
  if (ST && ST.riding && m.active && !m.finale) {
    // on the way down, or stood ready to go: it's exactly where it was, the roof and the stairs too, and as much after you.
    // It takes a moment to start, so that you can see where you are
    if (m.where === 'floor') { const n = w.floors.has(m.L) && w.floors.get(m.L).grid.nearestWalkable(m.x, m.z, 2); if (n && Math.hypot((n[0] + 0.5) / 5 - m.x, (n[1] + 0.5) / 5 - m.z) > 0.3) { m.x = (n[0] + 0.5) / 5; m.z = (n[1] + 0.5) / 5; } }
    mo.putBack(m);
    if (m.hot) { B.told({ where: 'floor', level: ROOF, x: p.pos.x, y: ROOF_Y, z: 1.25 }, 'hunt', 'it was after you'); B.pd.stare = 1.6; B.pd.stared = true; B.pd.wait = true; }
    return;
  }
  const lost = !m.active || m.finale; // (a run from when it could be nowhere at all: it's found a place)
  const pz = p.zone, inside = pz && pz.kind !== 'outside' && pz.kind !== 'gondola', PL = Math.round(p.pos.y / 4);
  const dorm = m.plan === 'dormant', levels = [...w.floors.keys()].filter((L) => (dorm ? L < 0 : L <= TOP));
  const near = (a, b) => Math.abs(a - b);
  let L = m.where === 'floor' && w.floors.has(m.L) ? m.L : levels.slice().sort((a, b) => near(a * 4, m.y) - near(b * 4, m.y))[0], at = null;
  const same = inside && L === PL, d = Math.hypot(m.x - p.pos.x, m.z - p.pos.z);
  if (!lost && m.where === 'floor' && L !== ROOF && !(same && (m.hot || d < CLEAR)) && !(m.hot && near(L, PL) <= 1)) {
    const n = w.floors.get(L).grid.nearestWalkable(m.x, m.z, 4); if (n) at = [(n[0] + 0.5) / 5, (n[1] + 0.5) / 5];
  }
  if (!at) {
    const far = levels.filter((q) => q !== PL || !inside).sort((a, b) => near(a, m.L ?? 0) - near(b, m.L ?? 0)); L = far[0] ?? levels[0];
    const c = mo.candidates(L).all, st = nearestStair(p.pos.x, p.pos.z, L); let best = -1;
    for (let i = 0; i < 60; i++) { const q = c[(Math.random() * c.length) | 0]; if (!q) continue; const k = st ? st.toDoor(q[0], q[1]) : 0; if (k > best) { best = k; at = q; } }
  }
  if (!at) { mo.spawned = false; return; }
  B.where = 'floor'; mo.appear(L, at[0], at[1], m.yaw);
  if (dorm) B.setPlan('dormant', 'waiting below', { force: true }); else { B.lastAt = null; B.afterRespawn({ L: PL, x: p.pos.x, z: p.pos.z }); }
  // it was on its way to the roof, or up there: the alarm's still going, and it still comes, after a breath
  if (ST && ST.on && PL === ROOF && !ST.riding && !G.director.finale && !G.director.pending) G.director.arm('roof', 14);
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
  if (c.dead) { pa.lightsOut(); pa.alive = false; pa.dead = true; pa.mode = 'gone'; pa.dropV = 0; pa.lift = 0; pa.fallT = 0.98; pa.deadT = c.num.deadT || 0; return; }
  if (c.wait) pa.setMode('wait');
  else pa.setMode('follow');
}
