// What you've run into: a dead elevator, a door that won't open, a page that says where something is. The list in the corner
// (objectives.js) is made out of these, so nothing's ever on it before you've come up against the reason for it. Trying a thing
// counts; walking past it doesn't. Each is a flag ('met.<what>', the minute and second of play it happened), so the save has it.
import { G } from './state.js';
import { youSay } from './earshot.js';

export const when = (what) => G.flags['met.' + what] || 0;
export function met(what) { if (!when(what)) G.setFlag('met.' + what, Math.max(1, Math.round(G.game.playT || 0))); }
// what was done to whoever they called in was done on this floor: any of these papers says so
const WHERE = ['g_directory', 'g_memo', 'g_visitor'];
export const knowsFloor = () => !!when('floor') || WHERE.some((id) => G.secrets['read_' + id]);

// a door that won't open. One in the way of nothing you're doing is only a locked door: you'll be back at it if it matters
export function metDoor(lock, kind) {
  if (lock.id === 'genkey') { if (when('power')) met('genroom'); } else if (lock.type === 'jammed') met('stairs');
  else if (kind === 'badge' && lock.card && G.flag('proof')) met('exec');
}
// said over a thing that doesn't work, the first time and, a good while after, again
const said = {};
export function tryLine(id, lines, dur = 2.8, every = 9) {
  const q = said[id] || (said[id] = { n: 0, t: -99 }); if (G.state !== 'play' || G.t - q.t < every) return;
  q.t = G.t; youSay(lines[Math.min(q.n++, lines.length - 1)], dur);
}
export const noPower = () => { met('power'); tryLine('dead', ['It\'s dead. The power\'s out.', 'Still no power.']); };
export const shuttered = () => { met('shutter'); tryLine('shut', ['It won\'t budge.', 'Yeah, still not moving.']); };
