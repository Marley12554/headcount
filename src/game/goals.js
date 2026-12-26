// What you say to yourself when the next thing to do changes. Each line comes once a run (it's a flag, 'say.<id>', so the
// save has it), in your own caption: what you make of a place or a thing. Never the task itself (that's on the screen:
// objectives.js), nor how it's done or where to go for it: that's on the walls, on paper and on the things themselves.
// They wait until you've closed what you're reading, until nobody's just spoken, and until nothing's after you.
import { G } from './state.js';
import { youSay, youLast } from './earshot.js';
import { PEOPLE, EXEC, ROOF, floorName } from '../world/tower.js';


const on = (L) => { const z = G.player.zone; return !!z && z.kind === 'floor' && z.level === L; };
const said = (id) => G.flag('say.' + id), has = (id) => G.has(id), flag = (k) => !!G.flag(k);
const sheets = () => { const p = G.player.pos; return on(PEOPLE) && p.x > 7 && p.x < 21 && p.z > 23.6 && p.z < 26; }; // the corridor outside the closed-in rooms

// id, when it's true, what you say, how long after (s), and: true once it no longer needs saying (it's dropped unsaid)
const GOALS = [
  ['shut', () => flag('sealed'), 'We\'re shut in. Okay.', 2.2, () => flag('power')],
  ['fuel', () => flag('noFuel'), 'Dry. Nothing\'s coming through.', 0.8, () => flag('fuelValve')],
  ['open', () => flag('fuelValve') && !flag('power'), 'There\'s the fuel.', 0.9, () => flag('power')],
  ['power', () => flag('power'), `They took people up to floor ${floorName(PEOPLE)}. The proof will be up there.`, 3.5, () => on(PEOPLE)],
  ['lift', () => flag('liftReset'), 'There it goes.', 1.4, () => on(PEOPLE)],
  ['people', () => on(PEOPLE), 'Wellbeing Conversations. That\'s what they called it.', 4, () => flag('proof') || said('walled')],
  ['walled', () => sheets() && !flag('proof') && !has('crowbar'), 'They walled the rooms up. No door.', 0.6, () => flag('proof') || has('crowbar')],
  ['card', () => has('card2') && !flag('proof'), 'Somebody\'s badge.', 1.4, () => flag('proof')],
  ['proof', () => flag('proof'), 'That\'s it. That\'s the proof.', 0.7],
  ['up', () => said('proof'), 'Everything\'s shuttered down there. There has to be another way out.', 5, () => on(EXEC) || has('bmukey')],
  ['knock', () => flag('execKnock'), 'He\'s not answering.', 1.8, () => has('bmukey')],
  ['key', () => has('bmukey'), 'BMU. Not a door key.', 1.2],
  ['rig', () => flag('bmuTried') && !has('bmukey'), 'A platform. It goes down the outside.', 0.8, () => has('bmukey')],
  ['left', () => on(ROOF) && has('bmukey') && !flag('proof'), 'We came for the proof. We don\'t have it.', 1.5, () => flag('proof')],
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
