// What's on your mind, on the screen: handwritten, top right. On top what you came to do; under it, smaller, the thing that's in
// your way right now, and only once you've come up against it (met.js). So it's going about the building that writes the list: you try
// the elevator, it's dead, and getting the power back is a thing to do. Done, a line is ticked, struck through and faded with a soft
// chord. One that what you've found out has changed is rubbed out and written again. Nothing's on it that you haven't got the reason
// for, nothing that's already done, and there's always something on it. How a thing gets done is never said here: that's
// for the place itself to show, and for you to say (goals.js).
// All of it comes out of the run as it stands, so a run put back shows where you were at once, with no sound.
import { G } from './state.js';
import { PEOPLE, EXEC, ROOF, BASEMENT, floorName } from '../world/tower.js';
import { Entry, heading } from './penned.js';
import { met, when, knowsFloor } from './met.js';
import { youSay, youLast } from './earshot.js';

const on = (L) => { const z = G.player.zone; return !!z && z.kind === 'floor' && z.level === L; };
const flag = (id) => G.flag(id), F = (L) => G.world.floors.get(L), named = (L, n) => F(L).doors.find((d) => d.name === n);
const two = floorName(PEOPLE), three = floorName(EXEC);
const genOpen = () => { const d = named(BASEMENT, 'gen'); return !d.lock; }, execOpen = () => { const d = named(EXEC, 'haverly'); return flag('execOpen') || !!d.everOpen; };
const walls = () => when('walls') || G.secrets.read_f11_clip;

// Each: id, the words, done when, and what can be in the way of it, in the order that matters (the first that's true and not done
// is the one): id, when it's in your way, done when, the words
export const TASKS = [
  ['in', 'Get inside the building', () => flag('sealed'), () => [
    ['way', () => flag('saidFront'), () => flag('sealed'), 'Find another way in'],
  ]],
  ['proof', 'Find a wellbeing session file as proof', () => flag('proof'), () => [
    ['hold', () => when('hold') && flag('power'), () => flag('power') && flag('liftReset'), 'Get the elevator off hold'],
    ['fuel', () => flag('noFuel'), () => flag('fuelValve') || flag('power'), 'Get fuel to the generator'],
    ['genroom', () => when('genroom'), () => genOpen() || flag('power'), 'Get into the generator room'],
    ['power', () => when('power'), () => flag('power'), when('gen') || when('genroom') ? 'Start the generator' : 'Get the power back on'],
    ['up', () => knowsFloor() || when('stairs'), () => on(PEOPLE) || on(EXEC), flag('liftReset') && flag('power') ? (knowsFloor() ? `Get up to floor ${two}` : 'Get upstairs') : `Find ${when('stairs') ? 'another' : 'a'} way up${knowsFloor() ? ` to floor ${two}` : ''}`],
    ['walls', walls, () => F(PEOPLE).walled.find((w) => w.n === 2).isOpen, when('walls') ? 'Get into the walled-up rooms' : 'Find the rooms they walled up'],
  ]],
  // (out of here: whichever you ran into last is the one on your mind)
  ['out', 'Get out of the building', () => !!(G.roofST && G.roofST.landed), () => [
    ['another', () => when('shutter'), () => G.got.includes('bmukey') || when('platform'), 'Find another way out', when('shutter')],
    ['exec', () => when('exec'), () => on(EXEC) || G.got.includes('bmukey'), `Find a way onto floor ${three}`, when('exec')],
    ['office', () => when('office'), () => execOpen() || G.got.includes('bmukey'), 'Get into Haverly\'s office', when('office')],
    ['platform', () => when('platform'), () => !!(G.roofST && (G.roofST.on || G.roofST.landed)), 'Get the window platform working', when('platform')],
  ].sort((a, b) => b[4] - a[4])],
];
const did = (id) => flag('q.' + id);

// A run from before the list went by what you've found: it had been told to get the power on, and then which floor to get to. It still knows
function older() {
  if (flag('q')) return; G.setFlag('q');
  if (!flag('sealed')) return;
  if (!flag('power')) { met('power'); const d = named(BASEMENT, 'gen'); if (d.tried && d.lock) met('genroom'); } else { met('floor'); G.setFlag('say.floor'); }
  if (flag('noFuel') || d0()) met('gen');
  if (flag('bmuTried')) met('platform'); if (flag('execKnock') && flag('proof')) met('office');
}
const d0 = () => !flag('power') && genOpen();

// what the list should say, as things are: [the goal, what's in the way of it or null], each [id, words]. What's done is remembered: going
// back down doesn't undo having got up there
export function list() {
  if (G.secrets.read_r_bmu) met('platform');
  for (const [id, words, done, ways] of TASKS) {
    if (did(id)) continue;
    let way = null; for (const [q, is, over, text] of ways()) { if (did(q)) continue; if (over()) { G.setFlag('q.' + q); continue; } if (!way && is()) way = [q, text]; }
    if (done()) { G.setFlag('q.' + id); continue; }
    return [[id, words], way];
  }
  return [null, null];
}

// Nothing new for a good while: you say something to yourself, once over each, about the place you're in
const LOST = 230, NUDGES = {
  in: () => 'There\'s gotta be a back way in somewhere.', way: () => 'There\'s gotta be a back way in somewhere.',
  proof: () => (on(BASEMENT) ? 'It\'s all pipes down here. The offices have to be upstairs.' : on(0) ? 'They must have a directory around here somewhere.' : on(PEOPLE) ? 'Those rooms have to be on this floor somewhere.' : null),
  power: () => (when('gen') ? 'Maybe I should read those instructions.' : 'A building this big has to have a generator.'), genroom: () => 'Somebody must\'ve kept a key for that door.', fuel: () => 'That yellow pipe has to come from somewhere.',
  hold: () => 'Security could probably take it off hold.', up: () => (flag('power') ? 'I should try the elevator again.' : 'There\'s gotta be an elevator.'),
  walls: () => 'The guys who built that wall must\'ve left some tools.',
  out: () => (G.got.includes('bmukey') ? 'BMU. Maybe that\'s something on the roof.' : on(EXEC) ? 'There\'s gotta be something useful in one of these offices.' : 'There\'s still another floor above us.'), another: () => 'We haven\'t tried going up.', exec: () => 'Somebody must\'ve left a badge lying around.',
  office: () => 'His assistant must\'ve had a way to let people in.', platform: () => 'Somebody has to have the key for that thing.',
};
let idle = 0, idleAt = '';
function nudge(dt, [goal, way]) {
  const id = way ? way[0] : goal[0], at = id + (way ? way[1] : ''); if (at !== idleAt) { idle = 0; idleAt = at; }
  if (G.monster && G.monster.active && ['hunt', 'search', 'carry'].includes(G.monster.brain.plan)) return;
  idle += dt; if (idle < LOST || G.t - youLast() < 6 || flag('nudge.' + id)) return;
  const text = NUDGES[id] && NUDGES[id](); if (!text) return; G.setFlag('nudge.' + id); idle = 0; youSay(text, Math.max(3, text.length * 0.065));
}

const BEAT = 0.55, FIRST = 4.6, HOLD = 2.2, OUT = 0.45, GAP = 0.35, THINK = 1.1; // a finished one is ticked off a moment after what finished it, so the chord isn't lost under that; the first comes after your first words; a done one stays this long, goes, and the next. THINK: from running into something to writing it down, so what you say about it comes first
let el = null, top = null, sub = null, shown = null;
const st = { mode: 'none', t: 0, goal: null, way: null }; // what's written there now: [id, words]
const show = (v) => { if (v !== shown) { shown = v; el.classList.toggle('show', v); } };
const sound = (n, o) => G.audio.play(n, { rev: 0, ...o }), to = (mode) => { st.mode = mode; st.t = 0; };
const write = (e, w, quiet) => { const q = e.write(w[1], quiet); if (!quiet) sound('taskNew', { secs: q.secs }); };
const same = (a, b) => (a ? !!b && a[0] === b[0] && a[1] === b[1] : !b);
export function objectives(dt) {
  if (!el) { el = document.getElementById('task'); if (!el) return; heading(el); [top, sub] = [...el.querySelectorAll('.row')].map((r) => new Entry(r)); }
  // not over something you're reading or your things, nor while it has you; a task finished meanwhile waits to be ticked off
  const up = G.state === 'play' && !G.ui.reading && !G.ui.invOpen && !['kill', 'carry'].includes(G.monster && G.monster.state);
  show(up && st.mode !== 'none' && st.mode !== 'over');
  if (!up) return;
  st.t += dt; top.tick(dt); sub.tick(dt);
  if (st.mode === 'none') {
    if (!st.go) { // the first look: a new game's first task comes in by itself; a run put back is just as it was left
      st.go = 1; st.t = 0; st.fresh = (G.game.playT || 0) < 3;
      if (!st.fresh) { older(); const [g, w] = list(); if (!g) { to('over'); return; } st.goal = g; st.way = w; write(top, g, true); if (w) write(sub, w, true); to('on'); show(true); } else G.setFlag('q');
      return;
    }
    if (st.fresh && st.t > FIRST) { st.goal = list()[0]; st.way = null; if (!st.goal) return; write(top, st.goal); to('on'); show(true); }
    return;
  }
  if (st.mode === 'over') return;
  const now = list(), [goal, way] = now; if (goal) nudge(dt, now);
  if (st.mode === 'on') {
    // (ticked off only if it's on the list: what you've done without ever needing to is passed over, unsaid)
    const all = !goal || goal[0] !== st.goal[0], part = !!st.way && did(st.way[0]);
    if (all || part) { st.due = (st.due || 0) + dt; if (st.due < BEAT) return; st.due = 0; sound('taskDone', { lines: (all ? top.strike() : 0) + (st.way && (part || all) ? sub.strike() : 0) }); st.all = all; to('done'); return; }
    if (!same(st.way, way)) { st.due = (st.due || 0) + dt; if (st.due < THINK) return; st.due = 0; if (st.way) { sub.fade(); to('swap'); } else { st.way = way; write(sub, way); } return; }
    st.due = 0;
  } else if (st.mode === 'done') {
    if (st.t > HOLD) { if (st.all) top.fade(); sub.fade(); to('out'); }
  } else if (st.mode === 'swap') {
    if (st.t > OUT) { sub.clear(); st.way = way; if (way) write(sub, way); to('on'); }
  } else if (st.mode === 'out' && st.t > OUT + GAP) {
    sub.clear(); st.way = null; if (!st.all) { to('on'); st.due = THINK; return; }
    top.clear(); if (!goal) { to('over'); return; } st.goal = goal; write(top, goal); to('on');
  }
}
