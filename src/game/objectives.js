// What to do next, on the screen: one task at a time, handwritten, top right. Done, it's ticked, struck
// through and faded with a soft chord, then the next one is written in its place with a sound of its own. Finding a thing is never a task by itself: it's part of the
// task it's for. What you've done is kept as flags ('obj.<id>'), so the save has it; a run that's put back shows where
// you were at once, with no sound. How a task gets done step by step is never said here: that's for the place itself to
// show, and for you to say (goals.js).
import { G } from './state.js';
import { PEOPLE, EXEC, floorName } from '../world/tower.js';
import * as Hand from './penned.js';

const on = (L) => { const z = G.player.zone; return !!z && z.kind === 'floor' && z.level === L; };
// id, the words, done when. In order: the one on screen is the first not done
export const TASKS = [
  ['in', 'Find a way into the building', () => G.flag('sealed')],
  ['gen', 'Find and start the generator', () => G.flag('power')],
  ['lift', `Take the elevator to floor ${floorName(PEOPLE)}`, () => on(PEOPLE) || on(EXEC)],
  ['proof', 'Get into the interview rooms and find the proof', () => G.flag('proof')],
  ['office', `Get into Haverly's office on floor ${floorName(EXEC)} and find a way out`, () => G.got.includes('bmukey')],
  ['roof', 'Escape from the roof', () => !!(G.roofST && G.roofST.landed)],
];
const flag = (id) => G.flag('obj.' + id);
export const task = () => TASKS.find(([id]) => !flag(id)) || null;

const BEAT = 0.55, FIRST = 4.6, HOLD = 2.2, OUT = 0.45, GAP = 0.35; // a finished one is ticked off a moment after what finished it, so the chord isn't lost under that; the first comes after your first words; a done one stays this long, goes, and the next
let el = null, st = { id: null, mode: 'none', t: 0 }, shown = null;
const show = (v) => { if (v !== shown) { shown = v; el.classList.toggle('show', v); } };
function put(id, quiet, first) {
  const t = TASKS.find((q) => q[0] === id);
  el.classList.remove('done', 'out', 'in'); el.classList.toggle('quiet', !!quiet); Hand.clean(); void el.offsetWidth;
  const w = Hand.write(t[1], quiet); if (first) el.classList.add('in'); st = { id, mode: 'on', t: 0 };
  if (!quiet) G.audio.play('taskNew', { rev: 0, secs: w.secs });
}
export function objectives(dt) {
  if (!el) { el = document.getElementById('task'); if (!el) return; Hand.setup(el); }
  // not over something you're reading or your things, nor while it has you; a task finished meanwhile waits to be ticked off
  const up = G.state === 'play' && !G.ui.reading && !G.ui.invOpen && !['kill', 'carry'].includes(G.monster && G.monster.state);
  show(up && st.mode !== 'none');
  if (!up) return;
  st.t += dt; Hand.tick(dt);
  if (st.mode === 'none') {
    if (!st.go) { // the first look: a new game's first task comes in by itself; a run put back is just as it was left
      st.go = 1; st.t = 0; st.fresh = (G.game.playT || 0) < 3;
      if (!st.fresh) { for (const [id, , done] of TASKS) if (!flag(id)) { if (!done()) break; G.setFlag('obj.' + id); } const t = task(); if (t) { put(t[0], true); show(true); } else st.mode = 'over'; }
      return;
    }
    if (st.fresh && st.t > FIRST) { put(task()[0], false, true); show(true); }
  } else if (st.mode === 'on') {
    // (an earlier one is only ever finished in its turn: whatever later ones are done by then are passed over, unsaid)
    if (st.over === undefined ? TASKS.find((q) => q[0] === st.id)[2]() : false) st.over = st.t + BEAT;
    if (st.t >= st.over) { G.setFlag('obj.' + st.id); el.classList.remove('in', 'quiet'); el.classList.add('done'); st.mode = 'done'; st.t = 0; G.audio.play('taskDone', { rev: 0, lines: Hand.strike() }); }
  } else if (st.mode === 'done') {
    if (st.t > HOLD) { el.classList.add('out'); st.mode = 'out'; st.t = 0; }
  } else if (st.mode === 'out' && st.t > OUT + GAP) {
    for (const [id, , done] of TASKS) if (!flag(id)) { if (!done()) break; G.setFlag('obj.' + id); }
    const t = task(); if (t) put(t[0]); else { st.mode = 'over'; el.classList.add('none'); }
  }
}
