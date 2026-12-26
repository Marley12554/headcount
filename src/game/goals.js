// What you say to yourself when the next thing to do changes. Each line comes once a run (it's a flag, 'say.<id>', so the
// save has it), in your own caption, about the place or the thing: a reason or a hint, never the task itself (that's
// on the screen: objectives.js). They wait until you've closed what you're reading, until nobody's just spoken, and until nothing's after you.
import { G } from './state.js';
import { youSay, youLast } from './earshot.js';
import { BASEMENT, PEOPLE, EXEC, ROOF, floorName } from '../world/tower.js';

const P = floorName(PEOPLE), X = floorName(EXEC);
const on = (L) => { const z = G.player.zone; return !!z && z.kind === 'floor' && z.level === L; };
const said = (id) => G.flag('say.' + id), has = (id) => G.has(id), flag = (k) => !!G.flag(k);
const sheets = () => { const p = G.player.pos; return on(PEOPLE) && p.x > 7 && p.x < 21 && p.z > 23.6 && p.z < 26; }; // the corridor outside the closed-in rooms

// id, when it's true, what you say, how long after (s), and: true once it no longer needs saying (it's dropped unsaid)
const GOALS = [
  ['shut', () => flag('sealed'), 'We\'re shut in. Okay. Can\'t do anything in the dark.', 2.2, () => flag('power')],
  ['fuel', () => flag('noFuel'), 'No fuel. Somebody\'s shut the valve. Fuel Storage, it says.', 0.8, () => flag('fuelValve')],
  ['prime', () => flag('noPrime'), 'The fuel\'s there. It needs pumping up first.', 0.8, () => flag('power')],
  ['power', () => flag('power'), `They took people up to ${P}. That's where the proof will be.`, 3.5, () => on(PEOPLE)],
  ['lift', () => flag('liftReset'), 'There it goes.', 1.4, () => on(PEOPLE)],
  ['people', () => on(PEOPLE), 'Wellbeing Conversations. That\'s what they called it.', 4, () => flag('proof') || said('walled')],
  ['walled', () => sheets() && !flag('proof') && !has('crowbar'), 'They walled the rooms up. No door. I need something to break through that.', 0.6, () => flag('proof') || has('crowbar')],
  ['bar', () => has('crowbar') && !flag('proof'), 'That\'ll go through drywall.', 1.2, () => flag('proof')],
  ['card', () => has('card2') && !flag('proof'), 'Somebody\'s badge. Where\'s the record of what they did in here?', 1.4, () => flag('proof')],
  ['proof', () => flag('proof'), 'That\'s it. That\'s the proof.', 0.7],
  ['up', () => said('proof'), `Everything's shuttered down there. But Haverly shut it all from ${X}. He'd have kept himself a way out.`, 5, () => on(EXEC) || has('bmukey')],
  ['exec', () => on(EXEC), 'The corner office. That\'ll be his.', 4, () => flag('execKnock') || has('bmukey')],
  ['knock', () => flag('execKnock'), 'He\'s not answering. His assistant must have a way to let people in.', 1.8, () => has('bmukey')],
  ['key', () => has('bmukey'), 'That\'s for the platform on the roof, the one for the windows. It goes all the way down.', 1.2],
  ['rig', () => flag('bmuTried') && !has('bmukey'), `A platform that goes down the outside. It wants the green key. Haverly's office, ${X}.`, 0.8, () => has('bmukey')],
  ['left', () => on(ROOF) && has('bmukey') && !flag('proof'), `We came for the proof. It's still on ${P}, in one of those rooms.`, 1.5, () => flag('proof')],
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
