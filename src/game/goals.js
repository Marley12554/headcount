// What you say to yourself when the next thing to do changes. Each line comes once a run (it's a flag, 'say.<id>', so the
// save has it), in your own caption: what you make of a place or a thing. Never the task itself (that's on the screen:
// objectives.js), nor how it's done or where to go for it: that's on the walls, on paper and on the things themselves.
// They wait until you've closed what you're reading, until nobody's just spoken, and until nothing's after you.
import { G } from './state.js';
import { youSay, youLast } from './earshot.js';
import { PEOPLE, EXEC, ROOF, floorName } from '../world/tower.js';


const on = (L) => { const z = G.player.zone; return !!z && z.kind === 'floor' && z.level === L; };
const said = (id) => G.flag('say.' + id), has = (id) => G.has(id), flag = (k) => !!G.flag(k);

// id, when it's true, what you say, how long after (s), and: true once it no longer needs saying (it's dropped unsaid)
const GOALS = [
  ['shut', () => flag('sealed'), 'Great. Now we\'re locked in.', 2.2, () => flag('power')],
  ['fuel', () => flag('noFuel'), 'It\'s not getting any fuel.', 0.8, () => flag('fuelValve')],
  ['open', () => flag('fuelValve') && !flag('power'), 'Okay, it should have fuel now.', 0.9, () => flag('power')],
  ['power', () => flag('power'), `They did those wellbeing sessions up on floor ${floorName(PEOPLE)}.`, 3.5, () => on(PEOPLE)],
  ['lift', () => flag('liftReset'), 'There, the elevator\'s working.', 1.4, () => on(PEOPLE)],
  ['card', () => has('card2') && !flag('proof'), 'Somebody left their badge in here.', 1.4, () => flag('proof')],
  ['proof', () => flag('proof'), 'This is it. This is the proof we came for.', 0.7],
  ['up', () => said('proof'), 'The front\'s still shuttered. We need another way out.', 5, () => on(EXEC) || has('bmukey')],
  ['knock', () => flag('execKnock'), 'He\'s not answering.', 1.8, () => has('bmukey')],
  ['key', () => has('bmukey'), 'It says BMU. I don\'t think it\'s for a door.', 1.2],
  ['left', () => on(ROOF) && has('bmukey') && !flag('proof'), 'We still don\'t have the session file we came for.', 1.5, () => flag('proof')],
];

const due = {};
export function goals() {
  if (G.state !== 'play') return;
  const quiet = !G.ui.reading && !G.ui.invOpen && G.t - youLast() > 3.2 && !(G.monster && G.monster.active && ['hunt', 'search', 'carry'].includes(G.monster.brain.plan));
  for (const [id, when, text, wait, over] of GOALS) {
    if (said(id)) continue;
    if (over && over()) { G.setFlag('say.' + id); delete due[id]; continue; }
    if (due[id] === undefined) { if (when()) due[id] = G.t + wait; continue; }
    if (G.t < due[id] || !quiet) continue;
    G.setFlag('say.' + id); delete due[id]; youSay(text, Math.max(3, text.length * 0.065)); return;
  }
}
