// What you say when a door won't open. Nobody puts up a sign saying a door has no key, so it's you who works it out: one that
// takes a key is "locked"; one bolted from the far side has a deadbolt; one that's sealed is sealed. What it is,
// never what to fetch or where to go. (The key's colour is on the door itself: see keycolors.js.)
import { G } from './state.js';
import { youSay } from './earshot.js';
import { metDoor } from './met.js';

export const DOOR_LINES = {
  key: ['I think it\'s locked.', 'Must be locked.', 'Locked.', 'Yeah, that\'s locked.'],
  badge: ['It\'s locked. There\'s a badge reader.', 'The badge reader doesn\'t like me.', 'Locked.'],
  released: ['It\'s locked. I don\'t think the badge reader works.', 'The badge reader\'s not doing anything.'],
  far: ['I think there\'s a deadbolt.', 'It\'s locked from the other side.', 'Nope. Locked from the other side.'],
  pry: ['Something\'s blocking it.', 'Ugh. It\'s stuck on something.', 'There\'s something behind it.'],
  chain: ['It\'s chained up.', 'I can\'t get this chain off.'],
  exit: ['There\'s no handle on this side.', 'No handle. Great.'],
  sealed: ['Yeah, that\'s not opening.', 'Nope. We\'re not getting through there.', 'It\'s sealed shut.'],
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
  const kind = shutKind(lock, side), list = DOOR_LINES[kind]; if (!list || G.state !== 'play') return; metDoor(lock, kind);
  if (door.saidT !== undefined && G.t - door.saidT < 2.2) return; // (still on screen: rattling it again doesn't start another)
  let i = Math.floor(Math.random() * list.length); if (i === last[kind]) i = (i + 1) % list.length;
  last[kind] = i; door.saidT = G.t; youSay(list[i], 2.8);
}
