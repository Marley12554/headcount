// What you say when a door won't open. Nobody puts up a sign saying a door has no key, so it's you who works it out: one that
// takes a key is "locked"; one bolted from the far side has a deadbolt, and you'll have to go round; one that's sealed isn't
// worth coming back to. (The key's colour is on the door itself: see keycolors.js.)
import { G } from './state.js';
import { youSay } from './earshot.js';

export const DOOR_LINES = {
  key: ['I think it\'s locked.', 'Must be locked.', 'Locked. Somebody\'s got to have a key.', 'It\'s locked. I need the key.', 'Yeah, that\'s locked.'],
  badge: ['It wants a badge.', 'Locked. I need a badge for that.', 'It\'s locked. There\'s a badge reader.'],
  released: ['That reader isn\'t taking anything.', 'It\'s locked, and that reader\'s no help.', 'Locked. Something else must control this one.'],
  far: ['I think there\'s a deadbolt. Need to go around.', 'It\'s bolted from the other side.', 'Deadbolt. There has to be another way in.', 'Bolted from the inside. I\'ll have to go around.'],
  pry: ['It\'s jammed. I\'d need something to pry it with.', 'It gives a little, but it\'s stuck. I need leverage.', 'Jammed. Not with my bare hands.'],
  chain: ['It\'s chained. I\'d need something to break that.', 'That chain\'s not coming off by hand.'],
  exit: ['No handle on this side. It only opens from in there.', 'Fire exit. Nothing out here to open it with.'],
  sealed: ['That\'s sealed for good. Forget it.', 'That\'s never opening. Not worth it.', 'Nope. Nobody\'s getting through there.', 'Sealed up. No point coming back to this one.'],
};
// which kind of shut it is, from the side you're on
export function shutKind(lock, side) {
  switch (lock && lock.type) {
    case 'key': return 'key';
    case 'card': return lock.side && side !== lock.side ? 'far' : lock.card ? 'badge' : 'released';
    case 'oneway': case 'thumb': return 'far';
    case 'jammed': return 'pry';
    case 'chain': return 'chain';
    case 'flag': return 'released';
    case 'exit': return 'exit';
    case 'never': case 'blocked': return 'sealed';
  }
  return null;
}
const last = {};
export function sayShut(door, lock, side) {
  const kind = shutKind(lock, side), list = DOOR_LINES[kind]; if (!list || G.state !== 'play') return;
  if (door.saidT !== undefined && G.t - door.saidT < 2.2) return; // (still on screen: rattling it again doesn't start another)
  let i = Math.floor(Math.random() * list.length); if (i === last[kind]) i = (i + 1) % list.length;
  last[kind] = i; door.saidT = G.t; youSay(list[i], 2.8);
}
