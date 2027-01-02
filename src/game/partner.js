import { view } from './view.js';
import { LIFT_TOP, BASEMENT } from '../world/tower.js';
import { SAFE } from '../levels/bay.js';
import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stepBody } from './player.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';
import { Memory } from './clydemind.js';
import { planRoute, canPass } from './route.js';
import { nearLow } from '../world/shutter.js';
import { inFoot } from '../world/world.js';
import { STAIRS, nearestStair } from '../world/mapdraw.js';
import { startOutsideLook, doOutsideLook } from './clydeoutside.js';
import { sheetAt } from '../world/drape.js';
import { followYou, wayOpts, stepOff } from './clydefollow.js';
import { liftStep, takeLift, offSill, rideLook } from './clydelift.js';
import { Danger, wireDanger } from './clydedanger.js';
import { pickHide, getIn, putIn, nookStep, nookLift, posed, dropNook, knownOf, asideOf } from './clydehide.js';
import { ClydeMap } from './clydemap.js';
import { told, whereYouAre, noticeYou, heardYouSpeak, withYou, youAsKnown, findYou, lookAgain, offDoorway } from './clydefind.js';
import { stairLeadWanted, startStairLead, doStairLead } from './clydestairs.js';
import { shutKind } from './doorlines.js';
import { earshot, youReach, clydeReach, youSay, styleCaption, garble } from './earshot.js';
import { Talk, TALK } from './clydetalk.js';

// The AI partner: an optional second body for a single player. It is you, but an AI: it walks, sprints,
// crouches and tires with exactly your numbers (the same stepBody), bumps into the same walls, opens the same
// doors and carries a flashlight like yours. It follows your footsteps, waits, hides, checks a room for you
// and talks in short lines with a quiet murmur under each. It can be caught, and then it's gone for the run.

const SS = 0.2;
const STOP = 0.52; // m between the middle of you and the middle of him, at the closest
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();

// lines it keeps to itself while the thing is right there, and warnings it says out loud anyway
const CHATTER = new Set(['what', 'peekStairs', 'peekBad', 'peekDied', 'avoidRoute', 'seekYou', 'seekCareful', 'backAlive', 'scoutGo', 'clear', 'clearAuto', 'clearOut', 'goodFind', 'lockedHint', 'lockedBadge', 'lockedFar', 'lockedPry', 'lockedSealed', 'board', 'suggest', 'newFloor', 'breath', 'stairs', 'chat', 'still', 'outside', 'early', 'mid', 'late', 'item', 'itemGone', 'reunion', 'relief', 'calm', 'closeEnd', 'separated', 'aboveUs', 'belowUs']);
const LOUD = new Set(['spotted', 'behind', 'thing', 'jobSeen', 'jobClose', 'jobHeard']);
// shouted, over an engine if need be, at somebody with both hands busy and their back to it: big on the screen, too
const SHOUT = new Set(['jobSeen', 'jobClose']);
// what it says. Plain lines, picked at random, never the same one twice running
const LINES = {
  follow: ['Right behind you.', 'Okay. Lead the way.', 'With you.', 'Go on, I\'m here.', 'Sticking with you.'],
  followFar: ['On my way.', 'Okay, coming.', 'Coming. Stay put a second.', 'Heading your way.'],
  free: ['I\'ll poke around.', 'Okay, I\'m gonna look around.', 'I\'ll be around. Yell if you need me.', 'I won\'t go far.'],
  closeEnd: ['I\'m gonna look around a bit.', 'Okay, I\'m gonna wander.', 'Going to poke around a bit.'],
  what: ['What?', 'What is it?', '...What?', 'Is there something on my face?', 'You\'re staring.', 'Can I help you?', 'I can see you looking.', 'Yes?', 'Okay, this is weird.'],
  spotted: ['Run!', 'Go, go, go!', 'It\'s here. Move!', 'Back! Get back!', 'Run. Now.'],
  spottedNear: ['Don\'t move.', 'It\'s right there.', 'Back away slowly.'],
  seenAway: ['I saw it. I\'m coming back.', 'It\'s over there. I\'m coming back.', 'Nope, nope, nope. Coming back.'],
  jobSeen: ['Behind you!', 'Turn around! Behind you!', 'It\'s here! Behind you!'],
  jobClose: ['Get off that! Now!', 'It\'s right behind you! Move!', 'Leave it! Turn around!'],
  jobHeard: ['Something\'s coming. Listen.', 'I hear it. It\'s close.', 'Hey. Something\'s moving out there.'],
  suspicious: ['Hold on.', 'Wait.', 'Did you hear that?', 'Something moved.', 'Shh.'],
  backOut: ['Not that way.', 'I\'m not going over there.', 'Let\'s not go that way.', 'Nope. Coming back.'],
  refuse: ['Not a chance.', 'No. It\'s over there.', 'I\'m not going in there.', 'Absolutely not.'],
  hesitate: ['I heard something over there. You sure?', 'Something\'s moving over there. You still want me to look?', 'You really want me to go over there?'],
  careful: ['Okay. I\'ll be careful.', 'Fine, but I\'m going slow.', 'If I don\'t come back, that\'s on you.'],
  peek: ['I can kind of see from here.', 'I\'m just gonna look from the door.'],
  separated: ['Where\'d you go?', 'Hello?', 'Don\'t leave me back here.'],
  reunion: ['There you are.', 'Oh good, it\'s you.', 'Lost you for a second.', 'Hey. I\'m back.', 'Don\'t do that to me.', 'Okay. Good. You\'re still here.', 'I was looking all over for you.'],
  lost: ['I lost it.', 'I think it left.', 'It\'s gone quiet.'],
  calm: ['Okay.', 'Breathe.', 'We\'re fine. I think.'],
  wait: ['I\'ll stay here.', 'Fine, I\'ll wait.', 'I\'ll keep watch.', 'Okay. Don\'t be long.'],
  hide: ['Okay, hiding.', 'I\'ll be quiet.', 'Good idea.'],
  hideNo: ['There\'s nowhere to hide here.', 'Hide where?'],
  // you want the one he's in
  hideYours: ['Okay, okay, get in.', 'You take it.', 'Go, get in.'],
  check: ['I\'ll take a look.', 'Okay, I\'ll check.', 'Give me a second.'],
  checkNo: ['Check where?', 'Where? Point at it.'],
  checkFar: ['I can\'t get there from here.', 'I can\'t do that from here.'],
  outFar: ['Let\'s get inside first.', 'Can we get inside first?'],
  clearOut: ['Nothing out here.', 'Nobody\'s out here.', 'Just the crickets out here.'],
  clear: ['Nothing in there.', 'Empty.', 'Just a bunch of old furniture.', 'Nobody in there.'],
  noWay: ['I can\'t get over there.', 'There\'s no way through.', 'Can\'t reach it. Something\'s in the way.'],
  goodFind: ['Good find.', 'Ooh, nice.', 'Hang on to that.', 'Nice. What is it?'],
  // about a door you tried just now, by what kind of shut it is (doorlines.js): he's with you, not ahead of you. No what to fetch
  lockedHint: ['Of course it is.', 'Okay, so not that way.', 'Okay, let\'s come back to that one.'],
  lockedBadge: ['Rude.', 'Okay, so not that way.'],
  lockedFar: ['Somebody really didn\'t want people in there.', 'So who locked it?'],
  lockedPry: ['Yeah, that\'s not moving.', 'Well, that sucks.'],
  lockedSealed: ['Forget it, that\'s not opening.', 'Okay, not that one.', 'Yeah, forget that one.'],
  // the first time you both stand at a map on the wall
  board: ['Oh, good. A map.', 'Hey, a map. That helps.', 'A map. Finally. Take your time.'],
  relief: ['I think it\'s gone.', 'Okay. Okay. Let\'s keep moving.', 'That was close.'],
  allClear: ['I don\'t hear it any more.', 'It\'s gone quiet. I think.', 'I can\'t hear it. Let\'s give it a second.'],
  aboveUs: ['That\'s above us.', 'Something\'s walking up there.', 'Hear that? Upstairs.'],
  belowUs: ['That came from downstairs.', 'Something\'s moving down there.'],
  suggest: ['Haven\'t we been here already?'],
  newFloor: ['Stay where I can see you, okay?', 'I don\'t like this floor.', 'I\'ll take this side, you take that one.', 'It smells like old carpet up here.'],
  breath: ['Catch your breath. I\'ll keep watch.', 'Take a second. I\'ve got your back.'],
  slowUp: ['Slow down a second. I\'m coming.', 'Hey, wait up.'],
  stairs: ['Up or down?', 'I hate these stairs.', 'Watch your step.'],
  chat: ['What do you think happened to everybody?', 'I keep thinking I hear the elevator.', 'Tell me if you see a map.', 'You\'re doing great, by the way.', 'I wonder how long the power\'s been out.', 'Let\'s stick together, okay?'],
  locked: ['Locked.', 'It\'s locked.', 'Nope, it\'s locked.'],
  stillLocked: ['Still locked.', 'That one\'s locked. We tried it.', 'Locked, remember?', 'Dude, it\'s still locked.'],
  clearAuto: ['Nothing over there.', 'I looked. There\'s nothing.', 'Just desks.', 'Nothing useful back there.', 'Never mind, it was nothing.', 'Nope. Nothing.'],
  item: ['Hey, I found something in there.', 'You might wanna go look in there.'],
  itemGone: ['Oh. You already got it.', 'Never mind, you found it.'],
  thing: ['Something\'s in there. Get back!', 'Don\'t go in there.'],
  heard: ['Did you hear that?', 'What was that?', 'Something\'s moving.', 'Those footsteps aren\'t ours.', 'That wasn\'t just the building, right?'],
  behind: ['Behind you.'],
  // his reasons, out loud (filled in from what he remembers)
  peekStairs: ['It came up these stairs before. Let me look first.', 'Hang on. I don\'t trust these stairs.', 'I\'ve seen it here before. Give me a second.'],
  peekBad: ['Last time it was right here. Let me look.', 'Hold on. It almost got us here.', 'Wait. This is where it found us.'],
  peekDied: ['This is where it got me. Go slow.', 'Careful. I literally died here.'],
  avoidRoute: ['Not that way. It was over there {ago}.', 'Let\'s go around. I saw it that way {ago}.', 'Other way. It was heading over there.'],
  hideSame: ['Let\'s use the same spot. It walked right past us last time.', 'Let\'s hide here again. It worked last time.'],
  hideNotThere: ['Not there again. It found us last time.', 'Somewhere else. It knows that spot.'],
  seekYou: ['Coming to find you.', 'Hang on, I\'m on my way.', 'I\'m coming. Stay where you are.'],
  seekCareful: ['I\'m coming, but I\'m going slow.', 'I\'m taking the long way around.'],
  backAlive: ['I\'m back. That was horrible.', 'Okay. I\'m up. Where are you?', 'I had to reboot. I\'m coming to find you.'],
  stayHid: ['I\'m staying put. It\'s too close.', 'I\'m not moving. It\'s right here.'],
  scoutGo: ['I\'ll check that side.', 'I\'m gonna look over there.', 'Let me see what\'s over there.', 'One sec, I wanna look at something.', 'I\'m gonna poke my head in over here.', 'Be right back.', 'I\'ll just be over here.', 'Hang on, what\'s that?'],
  watch: ['I\'ll keep an eye on it.', 'Watching it.', 'Got it. I\'ll tell you if anything moves.', 'I\'m watching it.'],
  watchSaw: ['Hey. It\'s right where you told me to look.', 'Uh, something just moved over there.', 'Okay, there\'s definitely something over there.'],
  watchHeard: ['I heard something over there.', 'Did you hear that? Over there.'],
  markedDanger: ['Yeah, I\'m staying away from that.', 'Okay, I won\'t go near it.', 'Got it. We\'ll go around it.', 'You don\'t have to tell me twice.'],
  markedDangerQuiet: ['Got it.', 'Okay.', 'We\'ll go around.'],
  markCleared: ['Okay, never mind then.', 'So it\'s fine now? Okay.', 'Okay.'],
  markedNo: ['You said that was bad. I\'m not going there.', 'Didn\'t you say to stay away from there?', 'You told me to stay away from there.'],
  lead: ['Me first? Fine.', 'Why is it always me?', 'Okay, okay. Stay close.', 'Great, I get to go first.', 'If I scream, run.'],
  leadDown: ['Okay, I\'ll go down first.', 'Why is it always me? Fine, I\'ll go down.', 'Okay, going down. Stay close.'],
  leadUp: ['Okay, I\'ll go up first.', 'Fine, I\'ll go up. Stay behind me.', 'Okay, going up. Stay close.'],
  leadStairEnd: ['That\'s as far as these go.', 'Well, that\'s it for the stairs.'],
  leadNoSeen: ['I\'m not going first. I just saw it.', 'No way. I saw it over there.', 'Nope. You go first.'],
  leadNoHeard: ['I heard something ahead. You sure?', 'Something\'s over there. I\'m staying with you.', 'Did you hear that? I\'m not going first.'],
  leadBalk: ['You said that was bad. I\'m not going past it.', 'Didn\'t you say to stay away from there?'],
  still: ['Still with me?', 'We should keep moving.', 'You okay?'],
  outside: ['There\'s not a single light on up there.', 'It\'s a long walk back to the road.', 'Whose idea was this?', 'No signal out here.', 'It\'s a lot bigger up close.'],
  early: ['It\'s colder in here than it was outside.', 'Nobody\'s been in here for a while.', 'The parking lot lights are still on. That\'s weird.', 'Whose idea was this?', 'It\'s so quiet in here. I can hear my own fan.'],
  mid: ['Every floor smells the same.', 'Do you think anyone still works here?', 'There are way too many doors in this place.', 'My battery\'s fine. Don\'t worry about me.', 'Some of these desks are still really neat. It\'s creepy.'],
  late: ['We\'re higher up than I thought.', 'If we get split up, keep going.', 'I don\'t like how quiet it is.', 'If we don\'t make it out, I\'m glad I came with you.', 'I think we\'re almost there.'],
};

// lines that are only true some of the time: said only when they fit where you both are and what has happened by then.
// w: him. A line that isn't here fits anywhere its kind is said
const lvl = (w) => (w.zone && w.zone.kind === 'floor' ? w.zone.level : w.pos ? Math.round(w.pos.y / 4) : 0);
const nearTower = (w) => Math.hypot(Math.max(0, -w.pos.x, w.pos.x - 48), Math.max(0, -w.pos.z, w.pos.z - 36)) < 28;
const powered = () => G.flag('power');
const roomToGo = (w) => { const st = w.zone && w.zone.stair || G.world.stair, L = Math.round(w.pos.y / 4); return L > st.min && L < st.max; };
const FITS = {
  // small talk
  'Tell me if you see a map.': (w) => !G.flag('seenMap') && !w.boardNear(30),
  'I keep thinking I hear the elevator.': (w) => { const e = G.world.elev; return !!w.zone && w.zone.kind === 'floor' && !(e && e.moving) && Math.hypot(w.pos.x - 25, w.pos.z - 13) > 7; },
  'I wonder how long the power\'s been out.': () => !powered(),
  // a floor you've been on for a while
  'It smells like old carpet up here.': (w) => lvl(w) > 0,
  'I\'ll take this side, you take that one.': (w) => !(w.closeUntil > G.t) && w.mode === 'follow',
  'Up or down?': roomToGo,
  'Just desks.': (w) => lvl(w) > 0, 'Just a bunch of old furniture.': (w) => lvl(w) >= 0,
  // outside
  'There\'s not a single light on up there.': () => !powered(), 'It\'s a long walk back to the road.': nearTower, 'It\'s a lot bigger up close.': nearTower,
  // the building, early on and later
  'It\'s colder in here than it was outside.': (w) => !!w.zone && w.zone.kind === 'floor' && !powered(),
  'It\'s so quiet in here. I can hear my own fan.': () => !powered(),
  'Every floor smells the same.': (w) => !!w.been && [...w.been].filter((k) => k[0] === 'f').length >= 3,
  'Some of these desks are still really neat. It\'s creepy.': (w) => lvl(w) > 0,
  'We\'re higher up than I thought.': (w) => lvl(w) >= 7, 'I think we\'re almost there.': (w) => lvl(w) >= 14,
};

// R: orders that don't need a place
const WHEEL = [
  { id: 'free', label: 'Look around' },
  { id: 'follow', label: 'Stay close' },
  { id: 'lead', label: 'Go ahead' },
  { id: 'wait', label: 'Wait' },
  { id: 'hide', label: 'Hide' },
  { id: 'talk', label: 'Chat' },
];
// what you say out loud for each (it shows as your own caption)
const YOU_SAY = {
  free: ['Look around.', 'Have a look around.'], follow: ['Stay close.', 'Stick with me.'], lead: ['Go ahead.', 'You first.'],
  wait: ['Wait here.', 'Stay here.'], hide: ['Hide.', 'Get down.'], talk: ['Hey.', 'You okay?', 'Talk to me.'],
  search: ['Check over there.', 'Check that out.'], watch: ['Watch that spot.', 'Keep an eye on that.'], danger: ['Don\'t go over there.', 'Stay away from there.'],
};
// Q: marks on the spot you're aiming at
const ICONS = {
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5.5 5.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  watch: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  danger: '<svg viewBox="0 0 24 24"><path d="M12 3L22.5 20.5h-21z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.5v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.25" fill="currentColor"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9.5 7V4.8h5V7M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
};
const MARKS = [
  { id: 'search', label: 'Search' },
  { id: 'watch', label: 'Watch' },
  { id: 'danger', label: 'Danger' },
];
const DANGER_SECS = 90, MAX_DANGER = 3;
// the ring has one more slot than there are options: Cancel, at the bottom; the options fill the rest,
// going clockwise from just left of the top
// slot 0 (straight down) is Cancel; the options take the other slots clockwise, the first one just left of the top
const slotOf = (i, n) => (i + Math.floor(n / 2) - 1 + n) % n + 1;
const CANCEL = -2, LOOK_BACK = 0.14, AIM_IN = 16, AIM_OUT = 60;
const CANCEL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
// how long Stay close lasts before it goes back to doing its own thing
const CLOSE_SECS = 120;

// do the segments p-q and a-b cross?
function segCross(px, pz, qx, qz, ax, az, bx, bz) {
  const d1 = (qx - px) * (az - pz) - (qz - pz) * (ax - px), d2 = (qx - px) * (bz - pz) - (qz - pz) * (bx - px);
  const d3 = (bx - ax) * (pz - az) - (bz - az) * (px - ax), d4 = (bx - ax) * (qz - az) - (bz - az) * (qx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
export class Partner {
  constructor(scene) {
    this.scene = scene;
    this.enabled = false; this.alive = true; this.pointed = new Set(); this.searchCool = 4; this.seen = new Map(); this.glanceT = 0; this.glance = 0;
    // the body stepBody moves: the same fields as the player's
    this.pos = new THREE.Vector3(0, -100, 0);
    this.vel = new THREE.Vector2();
    this.yaw = 0; this.crouchT = 0; this.crouching = false; this.duck = 0; this.reach = 0.55; // (bent right over, his head goes in well ahead of his feet)
    this.stamina = 1; this.exhausted = false;
    this.phase = 0; this.lastStep = 0; this.stillT = 0; this.speed = 0; this.r = 0.3;
    this.zone = null;
    this.mode = 'follow';
    this.path = null; this.pi = 0; this.repathT = 0;
    this.stuckT = 0;
    this.lightOn = false; this.lightK = 0;
    this.tense = 0; this.lookAt = new THREE.Vector3(); this.headYaw = 0; this.headPitch = 0;
    this.talkQ = []; this.lastLine = {}; this.lineT = 0; this.saidT = new Map(); this.talk = new Talk(this); if (G.debug) G.clydeTalk = TALK;
    this.reactT = 20; this.stillSaidT = 0; this.behindT = 0;
    this.memory = new Memory(); this.map = new ClydeMap(this); this.u = null; this.find = null; this.danger = new Danger(this); wireDanger();
    this.buildRig();
    // its torch: always in the scene, at nothing while off, so turning it on never changes the light count
    // (that would recompile every shader in view)
    const s = this.spot = new THREE.SpotLight(0xe8eeff, 0, 30, 0.58, 0.55, 1.4);
    s.castShadow = false;
    scene.add(s); scene.add(s.target);
    this.initVoice();
    this.initUI();
    if (G.debug) G.partnerStep = stepBody; // for tools/partner.mjs
  }

  // ================= the robot =================
  buildRig() {
    const mk = (o) => new THREE.MeshStandardMaterial(o);
    const m = this.mats = {
      // dark charcoal shell with safety-orange bands: nothing like the pale thing in the building
      body: mk({ color: 0x1b1d1c, roughness: 0.72, metalness: 0.35 }),
      // matte, so a torch held at it doesn't flash back off a flat plate
      plate: mk({ color: 0x2a2e2b, roughness: 0.85, metalness: 0.2 }),
      face: mk({ color: 0x141617, roughness: 0.9, metalness: 0.1 }),
      joint: mk({ color: 0x121212, roughness: 0.9, metalness: 0.1 }),
      stripe: mk({ color: 0xa0541a, roughness: 0.65, metalness: 0.15 }),
      glass: mk({ color: 0x05070a, roughness: 0.06, metalness: 0.8 }),
      ring: mk({ color: 0x0a0d12, emissive: 0x6fb2ff, emissiveIntensity: 0.8, roughness: 0.4 }),
      rec: mk({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1.1 }),
      led: mk({ color: 0x0a0d12, emissive: 0x6fb2ff, emissiveIntensity: 0.9 }),
      torch: mk({ color: 0x1b1c1d, roughness: 0.5, metalness: 0.6 }),
      torchLens: mk({ color: 0x222222, emissive: 0xfff4e0, emissiveIntensity: 0 }),
    };
    // softened edges, as a machined or moulded shell has
    const box = (mat, w, h, d, x = 0, y = 0, z = 0, parent) => {
      const rr = Math.min(0.018, Math.min(w, h, d) * 0.3);
      const b = new THREE.Mesh(rr > 0.004 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = true; parent.add(b); return b;
    };
    const cyl = (mat, r, len, x, y, z, parent, axis = 'y', seg = 14) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat); c.position.set(x, y, z);
      if (axis === 'z') c.rotation.x = Math.PI / 2; else if (axis === 'x') c.rotation.z = Math.PI / 2;
      c.castShadow = true; parent.add(c); return c;
    };
    const root = this.root = new THREE.Group(); root.visible = false; root.name = 'partner';
    // Every overlay (bands, plates, seams, lights) stands at least 6 mm off the surface under it and is either
    // narrower or wider than it by a clear margin, so no two faces sit close enough to flicker against each other.
    const seam = (w, h, d, x, y, z, parent) => box(m.joint, w, h, d, x, y, z, parent);
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.97; root.add(hips);
    box(m.body, 0.32, 0.15, 0.21, 0, 0.02, 0, hips);
    box(m.plate, 0.22, 0.09, 0.02, 0, 0.0, -0.118, hips); // belt buckle plate
    seam(0.3, 0.012, 0.226, 0, 0.075, 0, hips); // waist seam
    this.legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.105, -0.02, 0); hips.add(hip);
      cyl(m.joint, 0.055, 0.14, 0, 0, 0, hip, 'x');
      cyl(m.plate, 0.062, 0.02, s * 0.075, 0, 0, hip, 'x', 18); // hip cover, outside face
      cyl(m.stripe, 0.03, 0.008, s * 0.089, 0, 0, hip, 'x', 14);
      box(m.body, 0.115, 0.42, 0.13, 0, -0.22, 0, hip);
      box(m.plate, 0.09, 0.22, 0.02, 0, -0.2, -0.078, hip); // thigh plate
      seam(0.06, 0.01, 0.01, 0, -0.1, -0.09, hip); seam(0.06, 0.01, 0.01, 0, -0.3, -0.09, hip);
      cyl(m.joint, 0.012, 0.3, 0, -0.22, 0.075, hip); // piston down the back of the thigh
      const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
      cyl(m.joint, 0.05, 0.125, 0, 0, 0, knee, 'x');
      box(m.plate, 0.09, 0.1, 0.05, 0, 0.0, -0.065, knee); // knee cap
      box(m.body, 0.1, 0.42, 0.115, 0, -0.23, 0, knee);
      box(m.plate, 0.08, 0.24, 0.02, 0, -0.22, -0.07, knee); // shin plate
      box(m.stripe, 0.116, 0.03, 0.131, 0, -0.36, 0, knee); // ankle band
      const ankle = new THREE.Group(); ankle.position.y = -0.46; knee.add(ankle);
      cyl(m.joint, 0.035, 0.1, 0, 0.0, 0, ankle, 'x');
      box(m.joint, 0.12, 0.035, 0.27, 0, -0.045, -0.05, ankle); // sole
      box(m.body, 0.11, 0.05, 0.16, 0, -0.005, -0.02, ankle); // upper
      box(m.plate, 0.112, 0.045, 0.07, 0, -0.02, -0.15, ankle); // toe cap
      box(m.plate, 0.1, 0.04, 0.05, 0, -0.02, 0.07, ankle); // heel
      this.legs.push({ s, hip, knee, ankle });
    }
    const torso = this.torso = new THREE.Group(); torso.position.y = 0.1; hips.add(torso);
    cyl(m.joint, 0.09, 0.12, 0, 0.04, 0, torso);
    box(m.body, 0.3, 0.12, 0.19, 0, 0.12, 0, torso); // abdomen, narrower than the chest
    seam(0.28, 0.012, 0.2, 0, 0.165, 0, torso);
    box(m.body, 0.42, 0.34, 0.24, 0, 0.37, 0, torso); // chest
    box(m.plate, 0.32, 0.18, 0.02, 0, 0.4, -0.13, torso); // chest plate
    seam(0.012, 0.16, 0.012, 0, 0.4, -0.142, torso); // centre seam
    for (let i = 0; i < 4; i++) seam(0.1, 0.008, 0.012, -0.1, 0.33 + i * 0.022, -0.142, torso); // vent slats
    for (const x of [-0.145, 0.145]) for (const y of [0.32, 0.48]) cyl(m.joint, 0.008, 0.01, x, y, -0.142, torso, 'z', 8); // bolts
    // battery pack on the back, with cooling fins and a handle
    box(m.body, 0.3, 0.32, 0.1, 0, 0.35, 0.17, torso);
    for (let i = 0; i < 5; i++) seam(0.24, 0.01, 0.012, 0, 0.26 + i * 0.045, 0.226, torso);
    box(m.stripe, 0.12, 0.03, 0.02, 0, 0.5, 0.228, torso);
    // collar
    box(m.body, 0.24, 0.05, 0.17, 0, 0.555, 0, torso);
    // shoulder straps in safety orange, well proud of the chest top
    box(m.stripe, 0.05, 0.025, 0.27, 0.15, 0.548, 0, torso); box(m.stripe, 0.05, 0.025, 0.27, -0.15, 0.548, 0, torso);
    this.chestLed = box(m.led, 0.05, 0.012, 0.012, 0.1, 0.46, -0.146, torso);
    // a hand-painted orange spark on the chest plate, below the light: uneven rays, no two the same length
    {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const cx = cv.getContext('2d'); cx.lineCap = 'round'; cx.strokeStyle = '#f0782f';
      const rays = [[0.02, 52, 13], [0.93, 46, 11], [1.83, 55, 12], [2.68, 44, 10], [3.62, 50, 12], [4.5, 47, 11], [5.4, 53, 12]];
      for (const [a, len, w] of rays) {
        // a brush stroke: thick at the middle, thinner to the tip, with a slight bend
        for (let i = 0; i < 6; i++) {
          const t0 = i / 6, t1 = (i + 1) / 6, bend = 0.06;
          cx.lineWidth = w * (1 - t0 * 0.55);
          cx.beginPath();
          cx.moveTo(64 + Math.cos(a + bend * t0) * len * t0, 64 + Math.sin(a + bend * t0) * len * t0);
          cx.lineTo(64 + Math.cos(a + bend * t1) * len * t1, 64 + Math.sin(a + bend * t1) * len * t1);
          cx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const em = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.65, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const spark = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.095), em);
      spark.position.set(0.082, 0.37, -0.1415); spark.rotation.y = Math.PI; torso.add(spark);
      this.spark = spark;
    }
    this.arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.265, 0.5, 0); torso.add(sh);
      cyl(m.joint, 0.055, 0.11, 0, 0, 0, sh, 'x');
      box(m.plate, 0.13, 0.09, 0.14, s * 0.015, 0.03, 0, sh); // shoulder cover
      box(m.stripe, 0.135, 0.022, 0.145, s * 0.015, 0.084, 0, sh);
      box(m.body, 0.09, 0.29, 0.1, 0, -0.16, 0, sh);
      box(m.stripe, 0.108, 0.04, 0.118, 0, -0.1, 0, sh); // arm band
      const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
      cyl(m.joint, 0.042, 0.1, 0, 0, 0, el, 'x');
      cyl(m.plate, 0.046, 0.016, s * 0.052, 0, 0, el, 'x', 16); // elbow cover
      box(m.body, 0.08, 0.27, 0.085, 0, -0.14, 0, el);
      box(m.plate, 0.06, 0.16, 0.016, 0, -0.15, -0.05, el); // forearm plate
      // a hand: palm and four short fingers curled a little, thumb across
      box(m.joint, 0.07, 0.075, 0.05, 0, -0.31, -0.005, el);
      for (let f = 0; f < 4; f++) box(m.joint, 0.014, 0.05, 0.02, -0.024 + f * 0.016, -0.37, -0.016, el);
      box(m.joint, 0.016, 0.04, 0.018, s * -0.043, -0.31, -0.03, el);
      this.arms.push({ s, sh, el });
    }
    // a torch in the right hand, pointing along the forearm
    const torch = new THREE.Group(); torch.position.set(0, -0.34, -0.01); torch.rotation.x = -Math.PI / 2; this.arms[1].el.add(torch);
    cyl(m.torch, 0.018, 0.16, 0, 0, -0.03, torch, 'z');
    cyl(m.torch, 0.026, 0.04, 0, 0, -0.09, torch, 'z', 16); // head of the torch
    const tl = cyl(m.torchLens, 0.022, 0.01, 0, 0, -0.114, torch, 'z'); tl.castShadow = false;
    this.torch = torch;
    const neck = new THREE.Group(); neck.position.y = 0.54; torso.add(neck);
    cyl(m.joint, 0.045, 0.1, 0, 0.04, 0, neck);
    for (const x of [-0.06, 0.06]) cyl(m.joint, 0.01, 0.1, x, 0.05, 0.02, neck); // neck pistons
    const head = this.head = new THREE.Group(); head.position.y = 0.07; neck.add(head);
    box(m.body, 0.27, 0.19, 0.22, 0, 0.09, 0, head);
    box(m.stripe, 0.286, 0.026, 0.236, 0, 0.17, 0, head); // orange band round the top
    box(m.body, 0.27, 0.03, 0.05, 0, 0.19, -0.115, head); // brow over the cameras
    box(m.face, 0.25, 0.15, 0.015, 0, 0.085, -0.117, head);
    seam(0.2, 0.01, 0.01, 0, 0.0, -0.112, head); // chin seam
    // the face: a cluster of cameras of different sizes, each a barrel, a dark lens and a faint ring
    const cams = [[0, 0.1, 0.045], [-0.075, 0.13, 0.026], [0.075, 0.13, 0.026], [-0.07, 0.055, 0.02], [0.07, 0.055, 0.02], [0, 0.035, 0.014]];
    for (const [x, y, r] of cams) {
      cyl(m.body, r + 0.008, 0.035, x, y, -0.135, head, 'z');
      const ring = cyl(m.ring, r + 0.003, 0.004, x, y, -0.155, head, 'z', 18); ring.castShadow = false;
      const lens = cyl(m.glass, r, 0.006, x, y, -0.159, head, 'z', 18); lens.castShadow = false;
    }
    // side pods with a small orange ring, like ear covers
    for (const s of [-1, 1]) { cyl(m.plate, 0.05, 0.03, s * 0.148, 0.09, 0, head, 'x', 18); cyl(m.stripe, 0.02, 0.008, s * 0.167, 0.09, 0, head, 'x', 12); }
    this.recLed = box(m.rec, 0.012, 0.012, 0.008, 0.105, 0.155, -0.13, head);
    cyl(m.joint, 0.005, 0.16, 0.09, 0.26, 0.06, head);
    cyl(m.stripe, 0.009, 0.012, 0.09, 0.345, 0.06, head);
    // one mesh per material per moving part, so the whole robot is a couple of dozen draws, not sixty
    const keep = new Set([this.chestLed, this.recLed, this.spark]);
    root.traverse((g) => {
      if (!g.isGroup) return;
      const byMat = new Map();
      for (const c of g.children) if (c.isMesh && !keep.has(c)) { if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
      for (const [mat, list] of byMat) {
        if (list.length < 2) continue;
        const geos = list.map((c) => { c.updateMatrix(); const q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); q.applyMatrix4(c.matrix); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); return q; });
        const merged = new THREE.Mesh(mergeGeometries(geos), mat);
        merged.castShadow = list.some((c) => c.castShadow);
        for (const c of list) { g.remove(c); c.geometry.dispose(); }
        g.add(merged);
      }
    });
    let n = 0; root.traverse((o) => { if (o.isMesh) n++; }); this.meshCount = n;
    this.scene.add(root);
  }
  // world position of its cameras (where it sees from, and what the monster sees)
  headPos(v = new THREE.Vector3()) { return v.set(this.pos.x, this.pos.y + lerp(1.72, 1.05, this.crouchT), this.pos.z); }
  get level() { return Math.round(this.pos.y / 4); }
  get onFloor() { return !!(this.zone && this.zone.kind === 'floor'); }
  // in the stairwell, on the landing of the floor you're on (in its doorway, say): as good as on that floor for an
  // order; it steps out onto the floor and does it
  onLandingOf(pz) { return !!(pz && pz.kind === 'floor' && this.zone && this.zone.kind === 'stair' && Math.abs(this.pos.y - pz.level * 4) < 0.45 && this.zone.stair.Z(this.pos.z) > 18.2); }
  // the thing it saw: still there to be had? (you, or anyone, may have picked it up since)
  itemThere() { const it = this.sawItem; return !!(it && G.interact.items.includes(it) && (!it.enabled || it.enabled())); }
  sayReunion() { if (G.t - (this.reunionT || -1e9) < 25) return; this.reunionT = G.t; this.say('reunion'); }
  later(id) {
    this.pending = { id, aim: this.qAim ? { e: this.qAim.e.clone(), f: this.qAim.f.clone(), level: this.qAim.level } : null, t: G.t };
    this.setMode('follow'); this.closeUntil = G.t + 4; this.say('check', { now: true });
  }
  runPending() {
    const q = this.pending; if (!q) return;
    if (G.t - q.t > 6) { this.pending = null; return; }
    const pz = G.player.zone;
    if (this.onFloor && pz && pz.kind === 'floor' && pz.level === this.level) { this.pending = null; this.closeUntil = 0; this.qAim = q.aim; this.command(q.id); }
  }
  animate(dt) {
    const sp = this.speed, runT = clamp((sp - 1.95) / (6 - 1.95), 0, 1), c = this.crouchT;
    const swing = Math.min(1, sp / 1.9) * (0.42 + runT * 0.4) * (1 - c * 0.5);
    const ph = this.phase;
    if (this.dead) return;
    // a jammed shutter to get under: crouched he's still too tall for it, so he bends right over as well
    const lf = this.zone && this.zone.floor, low = lf && lf.lows ? nearLow(lf, this.pos.x, this.pos.z) : 9;
    this.duck = damp(this.duck, clamp((1.25 + sp * 0.16 - low) / 0.4, 0, 1), 11, dt); const dk = this.duck * c;
    // (the office's low ways are lower still: right down on its haunches)
    const dh = dk > 0.01 && nearLow(lf, this.pos.x, this.pos.z, true) < 1.3 ? dk : 0; this.duckLow = damp(this.duckLow || 0, dh, 12, dt); const dl = this.duckLow;
    this.hips.position.y = 0.97 - c * 0.5 - dl * 0.125 + (sp > 0.2 ? Math.abs(Math.sin(ph)) * 0.025 * (1 + runT) : 0);
    for (const L of this.legs) {
      const p = L.s < 0 ? ph : ph + Math.PI;
      const sw = Math.sin(p) * swing;
      L.hip.rotation.x = sw + c * 1.3 + dl * 0.2 + runT * 0.08;
      L.knee.rotation.x = -(0.04 + Math.max(0, Math.sin(p - 1.1)) * swing * 1.5) - c * 2.2 - dl * 0.3;
      L.ankle.rotation.x = c * 0.9 + Math.max(0, -sw) * 0.25;
    }
    this.torso.rotation.x = -c * 0.38 - runT * 0.18 - dk * 0.8;
    for (const A of this.arms) {
      const p = A.s < 0 ? ph + Math.PI : ph;
      // elbows bend forward, a little at rest, more as it runs
      let sh = Math.sin(p) * swing * 0.7, el = 0.18 + runT * 1.0 + Math.max(0, Math.sin(p)) * swing * 0.3;
      if (A.s > 0 && this.lightK > 0.01) {
        // a flashlight, held the way people hold one: upper arm down by the side, forearm out in front, the
        // light along the forearm, pointed where it's looking
        const sh0 = 0.3 + sh * 0.25, el0 = clamp(Math.PI / 2 + (this.beamPitch || -0.18) - sh0, 0.5, 1.9);
        sh = lerp(sh, sh0, this.lightK); el = lerp(el, el0, this.lightK);
      }
      A.sh.rotation.x = sh + dk * 0.8; A.el.rotation.x = el;
      A.sh.rotation.z = A.s * (0.08 + c * 0.1) * (1 - dl * 0.7);
    }
    // standing, it isn't a statue: weight shifts from foot to foot, the torso turns a little with the head
    const st = clamp(1 - sp / 0.6, 0, 1);
    this.hips.rotation.z = Math.sin(G.t * 0.55 + 0.7) * 0.025 * st;
    this.hips.position.x = Math.sin(G.t * 0.55 + 0.7) * 0.012 * st;
    // (bent over in a low gap it stays square: turned to look at you, his hand swung out through the frame)
    this.torso.rotation.y = (this.headYaw * 0.3 + Math.sin(G.t * 0.31) * 0.03 * st) * (1 - dl);
    this.head.rotation.y = this.headYaw * 0.7; this.head.rotation.x = this.headPitch + dk * 0.7; this.head.rotation.z = this.headRoll || 0;
    for (const L of this.legs) L.hip.rotation.z = 0;
    posed(this); // (shut in somewhere: clydehide.js)
    // mood on the chest light: calm blue, tense amber
    const m = this.mats;
    m.led.emissive.setRGB(lerp(0.44, 1.0, this.tense), lerp(0.7, 0.55, this.tense), lerp(1.0, 0.12, this.tense));
    this.recLed.visible = Math.sin(G.t * 3.1) > -0.2;
  }

  // ================= voice and lines =================
  initVoice() {
    const S = G.audio && G.audio.sounds;
    if (!S) return;
    // a murmur under each line: short soft blips, a little like a voice without words. Whispered when tense
    S.pchirp = function (d, t, o) {
      this.tone(d, t, { f: o.f, f2: o.f * (0.9 + Math.random() * 0.25), dur: o.dur || 0.045, vol: 0.2 * (o.v ?? 1), type: 'triangle', a: 0.006 });
      this.tone(d, t, { f: o.f * 2.01, dur: (o.dur || 0.045) * 0.7, vol: 0.04 * (o.v ?? 1), type: 'sine', a: 0.004 });
    };
    S.pshout = function (d, t, o) {
      const f = o.f || 700, v = o.v ?? 1; this.tone(d, t, { f, f2: f * 1.06, dur: 0.085, vol: 0.3 * v, type: 'square', a: 0.004 }); this.tone(d, t, { f: f * 1.5, dur: 0.07, vol: 0.16 * v, type: 'sawtooth', a: 0.004 }); this.noiseBurst(d, t, { dur: 0.03, f: 2400, q: 1.2, vol: 0.12 * v, a: 0.002 });
    };
    S.pfall = function (d, t) { this.thump(d, t, { f: 85, vol: 0.6, dur: 0.22 }); this.clicks(d, t + 0.04, 4, { spread: 0.14, f: 1800, vol: 0.22 }); };
    S.pwhisper = function (d, t, o) { this.noiseBurst(d, t, { dur: o.dur || 0.05, f: o.f || 3200, q: 2.2, vol: 0.12 * (o.v ?? 1), a: 0.01 }); };
    // caught: a crackle of static that cuts out
    S.pdown = function (d, t) {
      for (let i = 0; i < 16; i++) this.noiseBurst(d, t + i * 0.035 + Math.random() * 0.02, { dur: 0.02 + Math.random() * 0.03, f: 1500 + Math.random() * 3500, q: 0.8, vol: 0.12 * (1 - i / 18) });
      this.tone(d, t, { f: 620, f2: 90, dur: 0.6, vol: 0.05, type: 'square', curve: 'lin' });
    };
  }
  // fresh: only a line he hasn't said for that many seconds, or nothing
  say(kind, { now = false, fresh = 0 } = {}) {
    if (!this.enabled || !this.alive) return;
    // with the thing right there (it can see it, or knows it's close on this floor), it doesn't chat or reminisce:
    // the small talk and the "this is where it found us" lines wait, and anything it does say comes as a whisper
    if (this.danger.mum(kind)) return;
    const live = this.threatNow();
    if (live && CHATTER.has(kind)) return;
    if (this.mode === 'hide' && !now && !SHOUT.has(kind) && !kind.startsWith('hide') && kind !== 'spotted') return; // (off to hide: that's for later, and by then he's in there and quiet)
    // nothing talks over a warning he's shouting, but "run"
    if (SHOUT.has(kind)) this.shoutAt = G.t; else if (kind !== 'spotted' && G.t - (this.shoutAt ?? -99) < 2.6 && G.t >= (this.shoutAt ?? 0)) return;
    const all = LINES[kind]; if (!all) return;
    const fits = all.filter((t) => !FITS[t] || FITS[t](this)), ago = (t) => G.t - (this.saidT.get(t) ?? -1e9); if (!fits.length) return;
    // one he hasn't said for a while, if there is one; else the one he said longest ago
    let list = fits.filter((t) => ago(t) > Math.max(fresh, 300) && t !== this.lastLine[kind]); if (!list.length) { if (fresh) return; list = [fits.reduce((a, b) => (ago(b) > ago(a) ? b : a))]; }
    const text = list[Math.floor(Math.random() * list.length)]; this.lastLine[kind] = text; this.saidT.set(text, G.t);
    // (small talk gives way to anything that isn't)
    if (!CHATTER.has(kind)) this.talk.stop();
    const line = { text, kind, whisper: this.tense > 0.5 || kind === 'allClear' || kind === 'aboveUs' || (live && !LOUD.has(kind)), fast: this.tense > 0.85, shout: SHOUT.has(kind) }; if (line.shout || kind === 'jobHeard') line.whisper = false;
    if (now) { this.talkQ = [line]; this.cur = null; } else if (this.talkQ.length < 2) this.talkQ.push(line);
  }
  // he breaks off
  hush() { this.cur = null; if (!this.talkQ.length) this.ui.talk.classList.remove('show'); }
  // the nearest map on the wall of the floor you're on, within r of you (at: looking at it, close enough to read)
  boardNear(r, at = false) {
    const p = G.player, z = p && p.zone, f = z && z.kind === 'floor' && G.world.floors.get(z.level), list = f && f.signs && f.signs.at; if (!list) return null;
    for (const b of list) {
      const dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); if (d > r) continue;
      if (!at) return b;
      const fw = Math.hypot(p.fwd.x, p.fwd.z) || 1;
      if ((dx * p.fwd.x + dz * p.fwd.z) / (fw * Math.max(d, 0.01)) > 0.8 && -(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) > 0.15) return b;
    }
    return null;
  }
  // how much of the floor you're on you've walked, 0 to 1, in blocks of 4 m
  walkedOver() {
    const z = G.player && G.player.zone, f = z && z.kind === 'floor' && G.world.floors.get(z.level); if (!f) return 0;
    if (!f.blocks) { const g = f.grid, s = new Map(); for (let sz = g.sz0; sz < g.sz1; sz++) for (let sx = g.sx0; sx < g.sx1; sx++) if (g.walk[g.si(sx, sz)]) { const k = Math.floor(sx / 20) + ',' + Math.floor(sz / 20); s.set(k, (s.get(k) || 0) + 1); } f.blocks = [...s.values()].filter((n) => n > 60).length; }
    return this.trod && this.trodL === z.level ? this.trod.size / Math.max(1, f.blocks) : 0;
  }
  // the thing, now: seen in the last few seconds, or close on its floor
  threatNow() {
    const m = this.mem;
    if (m && m.kind === 'seen' && G.t - m.t < 5) return true;
    const q = this.danger.last; return !!(q && q.level === this.level && G.t - q.t < 6 && Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < 15); // (heard, a moment ago, not far off)
  }
  // the thing, as it knows it: in sight now or seen in the last few seconds (it can't know about one it hasn't met)
  threatKnown() {
    const m = this.mem;
    return !!(this.seeing || (m && m.kind === 'seen' && G.t - m.t < 5));
  }
  // where it knows the thing is: where it sees it, or where it last saw it a moment ago
  threatAt() {
    if (this.seeing && G.monster) return G.monster.pos;
    const m = this.mem;
    return m && m.kind === 'seen' && G.t - m.t < 5 ? m : null;
  }
  // which way to watch while you work: the nearest way in he can see from where he is, or else down the longest view
  watchOver(h) {
    const f = this.onFloor ? this.zone.floor : null; if (!f) return false; const g = this.guard; if (g && G.t - g.t < 1.5) return true;
    // (more than one: a few seconds on each, and the one he has heard something by first)
    const m = this.mem && G.t - this.mem.t < 9 ? this.mem : null, ways = []; let best = null;
    for (const d of this.doors()) { const dx = d.mid.x - h.x, dz = d.mid.z - h.z, l = Math.hypot(dx, dz); if (l > 12 || l < 0.6) continue; const k = (l - 0.35) / l; if (f.grid.losBlocked(h.x, h.y - f.y, h.z, h.x + dx * k, 1.6, h.z + dz * k)) continue; ways.push({ yaw: Math.atan2(-dx, -dz), sweep: 0.4, l: m ? Math.hypot(d.mid.x - m.x, d.mid.z - m.z) : l }); }
    if (ways.length) { ways.sort((a, b) => a.l - b.l); best = ways[m ? 0 : Math.floor(G.t / 3.5) % ways.length]; }
    if (!best) { let far = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = f.grid.raycast(h.x, h.y - f.y, h.z, -Math.sin(a), 0, -Math.cos(a), 18), t = r ? r.t : 18; if (t > far) { far = t; best = { yaw: a, sweep: 0.8 }; } } }
    this.guard = { ...best, t: G.t }; return true;
  }
  updateTalk(dt) {
    const el = this.ui.talk;
    if (!this.cur && this.talkQ.length && !(G.t < (this.replyAfter || 0))) {
      this.cur = this.talkQ.shift(); this.cur.n = 0; this.cur.acc = 0; this.cur.hold = 0; this.cur.audT = 0;
      // talking carries: a whisper hardly at all, an ordinary line well down a corridor or a stairwell
      // (what he says off his own bat he says under his breath: it's never what gives you away)
      if (!this.cur.own) { const at = this.headPos(tv); G.noiseSrc = 'partner'; G.noise(at.x, this.pos.y, at.z, this.cur.whisper ? 2.5 : this.cur.shout ? 14 : 8, 'voice'); G.noiseSrc = null; }
      el.classList.toggle('whisper', !!this.cur.whisper); el.classList.toggle('shout', !!this.cur.shout);
      // a hard, rising two-note bark before the words, so you look up even with the engine going
      const h0 = this.cur.reach = clydeReach(this, this.cur.whisper);
      if (this.cur.shout && G.audio && h0.a > 0) { const at = this.headPos(tv), pos = { x: at.x, y: at.y, z: at.z }; for (const [i, f] of [[0, 620], [1, 930], [2, 620], [3, 930]]) G.audio.play('pshout', { pos, f, vol: 1, delay: i * 0.105, rev: 0.35, ref: 5, roll: 0.6 }); }
      this.ui.text.textContent = '';
      el.classList.add('show');
    }
    const c = this.cur;
    if (!c) return;
    // how much of it reaches you, now: out of earshot there's no caption at all
    c.audT -= dt;
    if (c.audT <= 0) {
      c.audT = 0.25;
      const h = c.reach = clydeReach(this, c.whisper);
      c.lost = styleCaption(el, h);
      el.classList.toggle('gone', h.a <= 0);
    }
    if (c.n < c.text.length) {
      // typed out at the pace of speech: slower and softer in a whisper, quicker when scared
      const cps = c.fast ? 34 : c.whisper ? 19 : 25;
      c.acc += dt * cps;
      while (c.acc >= 1 && c.n < c.text.length) {
        c.acc -= 1; c.n++;
        const ch = c.text[c.n - 1];
        // (the sound of it goes by the same reckoning as the caption: no beeps without the words, and the other way round)
        const h = c.reach; if (c.n % 2 === 1 && /[a-z0-9]/i.test(ch) && G.audio && h && h.a > 0) {
          const at = this.headPos(tv);
          const pos = { x: at.x, y: at.y, z: at.z }, v = Math.min(1, 0.25 + h.a * 2), occl = h.muffled ? 0.55 : 0;
          if (c.whisper) G.audio.play('pwhisper', { pos, occl, vol: 0.9 * v, f: 2600 + Math.random() * 1400, dur: 0.04 + Math.random() * 0.03, rev: 0.3, ref: 2, roll: 0.8 });
          else G.audio.play(c.shout ? 'pshout' : 'pchirp', { pos, occl, vol: (c.shout ? 0.6 : 0.9) * v, f: (c.shout ? 760 : c.fast ? 640 : 470) * (0.92 + Math.random() * 0.22), dur: 0.035 + Math.random() * 0.02, rev: 0.3, ref: 3, roll: 0.8 });
        }
      }
      this.ui.text.textContent = c.lost ? garble(c.text.slice(0, c.n), c.lost) : c.text.slice(0, c.n);
    } else {
      c.hold += dt;
      if (c.hold > 2.2 + c.text.length * 0.03) { this.cur = null; if (!this.talkQ.length) el.classList.remove('show'); }
    }
  }
  smallTalk() {
    if (this.talk.chat()) return;
    const t = (G.game && G.game.playT) || 0, L = G.player ? Math.round(G.player.pos.y / 4) : 0;
    // what it talks about depends on where it actually is: nothing about 'in here' while you're both outside
    const z = this.zone;
    if (!z || z.kind === 'outside') { this.say('outside'); return; }
    this.say(t > 25 * 60 || L >= LIFT_TOP ? 'late' : t > 8 * 60 || L >= 1 ? 'mid' : 'early');
  }

  // ================= the talk wheel =================
  initUI() {
    const $ = (id) => document.getElementById(id);
    const hud = $('hud'); if (!hud) { this.ui = { talk: document.createElement('div'), text: document.createElement('span') }; return; }
    const talk = document.createElement('div'); talk.id = 'ptalk';
    talk.innerHTML = '<svg viewBox="0 0 20 20"><rect x="2" y="5" width="16" height="11" rx="2"/><circle cx="8" cy="10.5" r="2.6"/><circle cx="14" cy="9" r="1.3"/></svg><b class="who">Clyde</b><span></span>';
    ($('lines') || hud).insertBefore(talk, $('hotName'));
    // a radial menu: solid wedges round a hub, one per choice, Cancel the wedge at the bottom; the choice under the
    // mouse (or finger) lights up. Drawn as one SVG so it keeps its shape at any size
    const make = (key, items, title, hubIcon) => {
      const el = document.createElement('div'); el.className = 'pwheel'; if (key === 'T') el.id = 'pwheel';
      const n = items.length, N = n + 1, A = Math.PI * 2 / N, R = 97, r = 31, gap = 0.018;
      const pt = (rad, a) => `${(Math.cos(a) * rad).toFixed(2)} ${(Math.sin(a) * rad).toFixed(2)}`;
      const wedge = (k) => {
        const a = Math.PI / 2 + k * A, a0 = a - A / 2 + gap, a1 = a + A / 2 - gap, big = A > Math.PI ? 1 : 0;
        return `M${pt(R, a0)} A${R} ${R} 0 ${big} 1 ${pt(R, a1)} L${pt(r + 3, a1)} A${r + 3} ${r + 3} 0 ${big} 0 ${pt(r + 3, a0)} Z`;
      };
      // a label in its wedge: one or two short lines, under the choice's icon if it has one
      const label = (k, text, icon) => {
        const a = Math.PI / 2 + k * A, rm = (R + r) / 2 + 3, cx = Math.cos(a) * rm, cy = Math.sin(a) * rm;
        const words = text.split(' '); let lines = [text];
        if (text.length > 7 && words.length > 1) { let best = 1, bd = 99; for (let i = 1; i < words.length; i++) { const l = words.slice(0, i).join(' ').length, m = words.slice(i).join(' ').length; if (Math.abs(l - m) < bd) { bd = Math.abs(l - m); best = i; } } lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]; }
        const ic = icon ? `<g transform="translate(${(cx - 7).toFixed(1)} ${(cy - 18).toFixed(1)}) scale(0.58)" class="wi">${icon.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>` : '';
        const y0 = cy + (icon ? 5 : 0) - (lines.length - 1) * 5;
        return ic + lines.map((ln, i) => `<text x="${cx.toFixed(1)}" y="${(y0 + i * 10).toFixed(1)}">${ln}</text>`).join('');
      };
      let svg = `<svg class="ring" viewBox="-100 -100 200 200" aria-hidden="true"><circle class="rim" r="99"/>`;
      items.forEach((w, i) => { const k = slotOf(i, n); svg += `<g class="opt${w.id === 'danger' ? ' warn' : ''}" data-i="${i}"><path class="w" d="${wedge(k)}"/>${label(k, w.label, ICONS[w.id])}</g>`; });
      svg += `<g class="opt cancel"><path class="w" d="${wedge(0)}"/><g transform="translate(-7 ${((R + r) / 2 - 11).toFixed(1)}) scale(0.58)" class="wi">${CANCEL_SVG.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g><text x="0" y="${((R + r) / 2 + 12).toFixed(1)}">Cancel</text></g>`;
      svg += `<circle class="hubc" r="${r}"/><g class="hubi" transform="translate(-9 -17) scale(0.75)">${hubIcon}</g><text class="hubt" x="0" y="17">${title}</text></svg>`;
      el.innerHTML = svg;
      document.body.appendChild(el);
      const W = { key, items, el, opts: [...el.querySelectorAll('.opt:not(.cancel)')], cancel: el.querySelector('.opt.cancel') };
      W.opts.forEach((o, i) => o.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.wheelSel = i; this.closeWheel(true); }));
      W.cancel.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.wheelSel = CANCEL; this.closeWheel(false); });
      el.addEventListener('pointerdown', (e) => { if (e.target === el) { e.preventDefault(); this.closeWheel(false); } });
      return W;
    };
    // Clyde's spark (as on his chest) and a pin, for the middle of each wheel
    const SPARK = '<g fill="none" stroke="#ff9a52" stroke-width="2.6" stroke-linecap="round"><path d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"/></g><circle cx="12" cy="12" r="2.4" fill="#ff9a52"/>';
    const PIN = '<path d="M12 22s7-7.2 7-12.2A7 7 0 0 0 5 9.8C5 14.8 12 22 12 22z" fill="none" stroke="#ff9a52" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="9.8" r="2.4" fill="#ff9a52"/>';
    this.wheels = { T: make('T', WHEEL, 'Clyde', SPARK), Q: make('Q', MARKS, 'Mark', PIN) };
    const markLayer = document.createElement('div'); markLayer.id = 'pmarks'; hud.appendChild(markLayer);
    this.ui = { talk, text: talk.querySelector('span'), wheel: this.wheels.T.el, markLayer };
    input.onTalkButton = () => { if (this.wheelOpen) this.closeWheel(false); else this.openWheel('T'); };
  }
  openWheel(key = 'T') {
    if (!this.enabled || G.state !== 'play' || !this.wheels) return;
    this.wk = key; this.wheel = this.wheels[key];
    // a mark goes where you were aiming when you opened it (the view stays put while the wheel is up)
    if (key === 'Q') { const p = G.player; this.qAim = { e: p.eyePos(new THREE.Vector3()), f: p.fwd.clone(), level: p.zone && p.zone.level }; }
    this.wheelOpen = input.wheelUp = true; this.wheelSel = -1; this.wx = 0; this.wy = 0;
    this.wheel.el.classList.add('show'); document.body.classList.add('wheelOpen');
    if (G.player) G.player.wheelLook = true;
    this.markWheel();
  }
  closeWheel(choose) {
    if (!this.wheelOpen) return;
    this.wheelOpen = input.wheelUp = false;
    this.wheel.el.classList.remove('show'); document.body.classList.remove('wheelOpen');
    if (G.player) { G.player.wheelLook = false; G.player.lookBack = LOOK_BACK; } // (the end of the swipe isn't you turning round)
    if (choose && this.wheelSel >= 0) this.order(this.wheel.items[this.wheelSel].id);
  }
  markWheel() { const W = this.wheel; if (!W) return; W.opts.forEach((o, i) => o.classList.toggle('sel', i === this.wheelSel)); W.cancel.classList.toggle('sel', this.wheelSel === CANCEL); }
  updateWheel() {
    if (!this.enabled) { if (this.wheelOpen) this.closeWheel(false); return; }
    if (!this.wheelOpen) {
      if (G.state === 'play' && !G.ui.reading) {
        if (input.hit('KeyR')) this.openWheel('T');
        // aiming right at a mark (the crosshair has snapped onto it): Q takes it away, no wheel
        else if (input.hit('KeyQ')) { if (this.snapMark && this.marks && this.marks.includes(this.snapMark)) { this.removeMark(this.snapMark); } else this.openWheel('Q'); }
      }
      return;
    }
    if (G.state !== 'play') { this.closeWheel(false); return; }
    const key = this.wk === 'Q' ? 'KeyQ' : 'KeyR', n = this.wheel.items.length;
    // the mouse picks a direction while the wheel is up; letting go of the key (or a click) says it. It goes by how far the mouse
    // itself has gone, whatever the look sensitivity is, and it's held in to a short way from the middle on every side, so that
    // however far you swung out one way, turning back is felt at once.
    // The middle changes nothing, so a swipe across to the far side passes straight through;
    // the bottom slot is Cancel (and a right-click or Esc cancels too)
    this.wx += input.mdx; this.wy += input.mdy;
    const r = Math.hypot(this.wx, this.wy); if (r > AIM_OUT) { this.wx *= AIM_OUT / r; this.wy *= AIM_OUT / r; }
    if (r > AIM_IN) {
      let a = Math.atan2(this.wy, this.wx) - Math.PI / 2; a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const k = Math.round(a / (Math.PI * 2 / (n + 1))) % (n + 1);
      this.wheelSel = k === 0 ? CANCEL : this.wheel.items.findIndex((w, i) => slotOf(i, n) === k);
    }
    if (input.rclicked || input.hit('Escape') || (G.game && G.game.paused)) { this.closeWheel(false); return; }
    let dk = -1;
    for (let k = 1; k <= n; k++) if (input.hit('Digit' + k)) dk = k - 1;
    // the number keys belong to the wheel while it's up, not the hotbar
    for (let k = 1; k <= 9; k++) delete input.pressed['Digit' + k];
    if (dk >= 0) { this.wheelSel = dk; this.closeWheel(true); return; }
    this.markWheel();
    if (!input.touchMode && (!input.down(key) || input.clicked)) this.closeWheel(true);
  }
  // you say it out loud (your caption), and it's an order only if it reached it: down or out of earshot, it doesn't
  // answer. A pin goes up either way, where you were aiming; both of you see pins through walls
  order(id) {
    const lines = YOU_SAY[id]; if (lines) youSay(lines[Math.floor(Math.random() * lines.length)]);
    const heard = this.alive && !this.seizedBy && youReach(this).a > 0.04;
    if (heard) { this.replyAfter = G.t + 0.6; this.command(id); return; }
    if ((id === 'search' || id === 'watch' || id === 'danger') && this.qAim) {
      const a = this.aimPoint(this.qAim);
      if (id === 'danger') { const D = (this.marks || []).filter((m) => m.kind === 'danger'); if (D.length >= MAX_DANGER) this.dropMark(D[0]); }
      this.newMark(id, a.x, a.z, { y: a.y, plain: true });
    }
  }
  command(id) {
    const p = G.player; heardYouSpeak(this); this.danger.heedT = G.t + 3; // (what you've just told him counts for a moment, whatever's coming; then he looks after himself again)
    if (id === 'talk') { this.smallTalk(); return; }
    if (id === 'follow') {
      this.setMode('follow'); this.closeUntil = G.t + CLOSE_SECS; this.searchCool = 20;
      // "With you" only when it is: beside you on the same storey with nothing between; otherwise it's coming
      const pz = p.zone, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), sameStorey = Math.abs(p.pos.y - this.pos.y) < 1.5;
      const near = sameStorey && d < 4.5 && (!(pz && pz.kind === 'floor' && this.onFloor) || pz.floor.grid.walkLine(this.pos.x, this.pos.z, p.pos.x, p.pos.z));
      this.say(near ? 'follow' : 'followFar', { now: true }); return;
    }
    if (id === 'free') { this.setMode('follow'); this.closeUntil = 0; this.searchCool = 2; this.hideHere = false; this.say('free', { now: true }); return; }
    if (id === 'wait') { this.setMode('wait'); this.say('wait', { now: true }); return; }
    if (id === 'hide') {
      this.coverFailed = []; this.hideTries = 0;
      this.hideAvoided = false;
      if (this.nook && this.nook.st !== 'out going') { this.hideTold = G.t; this.setMode('wait'); this.hideHere = true; this.danger.lie(true); return; } // (he's in one already)
      const spot = this.onFloor ? this.findCover() : null; this.hideTold = G.t;
      if (!spot) { this.say(this.hideLater && knownOf(this) ? 'hide' : 'hideNo', { now: true }); this.lowByYou(); return; }
      this.setMode('hide'); this.goal = spot; this.path = null;
      this.say(spot.ok ? 'hideSame' : this.hideAvoided ? 'hideNotThere' : 'hide', { now: true });
      return;
    }
    // out in the grounds with you: a look over there it does out here; the rest wait till you're both in
    if (this.zone && this.zone.kind === 'outside' && p.zone && p.zone.kind === 'outside') {
      if (id === 'search' || id === 'check') return startOutsideLook(this, id === 'search' && this.qAim ? this.qAim : null);
      if (id === 'lead' || id === 'watch') { this.setMode('follow'); this.closeUntil = G.t + 4; this.say('outFar', { now: true }); return; }
    }
    if (id === 'lead') return this.startLead();
    if (id === 'watch') return this.startWatch();
    if (id === 'danger') return this.markDanger();
    if (id === 'clear') return this.clearMark();
    if (id === 'search' || id === 'check') { this.noWay = false;
      const pz = p.zone;
      if (!this.onFloor || !pz || pz.kind !== 'floor' || pz.level !== this.level) {
        if (this.onLandingOf(pz)) { this.later(id); return; }
        if (this.zone && this.zone.kind === 'outside') this.setMode('follow'); // (and it comes to you)
        this.say('checkFar', { now: true }); return;
      }
      const aim = id === 'search' && this.qAim ? this.qAim : null;
      const tgt = this.checkTarget(aim);
      if (!tgt) { this.say('checkNo', { now: true }); return; }
      // a door it already knows is locked (it tried it, or heard you try it): it says so and stays
      this.lockedDoors = this.lockedDoors || new Set();
      if (tgt.door && tgt.door.lock && this.lockedDoors.has(tgt.door)) { this.say('stillLocked', { now: true }); return; }
      // its own judgment, from what it has seen and heard itself: it won't walk into what it saw, it asks
      // once about what it heard (ask again and it goes, carefully), and when it's uneasy it looks from the door
      const m = this.mem, near = m && m.level === this.level && Math.hypot(m.x - tgt.x, m.z - tgt.z) < 8;
      let careful = false;
      if (near && m.kind === 'seen' && G.t - m.t < 40) { this.say('refuse', { now: true }); return; }
      const ap = aim ? this.aimPoint(aim) : null;
      if (this.inDanger(tgt.x, tgt.z, 2.5) || (ap && this.inDanger(ap.x, ap.z, 2.5))) { this.say('markedNo', { now: true }); return; }
      if (near && G.t - m.t < 25) {
        if (!(this.asked && G.t - this.asked < 15)) { this.asked = G.t; this.say('hesitate', { now: true }); return; }
        careful = true;
      }
      this.asked = 0;
      // your order, even if it was off on a look of its own: it sees this one through
      this.setMode('check'); this.goal = tgt; this.goalDoor = tgt.door; this.path = null; this.at = false; this.saw = null; this.auto = false; this.triedDoor = null;
      if (aim) this.setJobMark('search', tgt.door ? tgt.door.mid.x : ap.x, tgt.door ? tgt.door.mid.z : ap.z);
      this.careful = careful || this.tense > 0.3;
      this.say(careful ? 'careful' : 'check', { now: true });
    }
  }
  setMode(m) {
    if (this.jobMark && m !== this.jobMark.mode) this.dropMark(this.jobMark);
    this.peek = null; this.aside = null; if (m !== 'wait') this.waitingForYou = false;
    this.mode = m; this.path = null; this.pi = 0; this.stuckT = 0; this.hideHere = false; this.moving = false;
    if (m !== 'check' && m !== 'return') this.careful = false;
    if (m === 'follow') { this.way = null; this.outR = null; this.outStand = null; }
    if (m !== 'flee' && this.danger) this.danger.off(); // (off at something else, by your order or his own: then he isn't getting away from it, and the next time it comes he has to know that)
  }

  // ================= start, respawn, being caught =================
  enable(on) {
    this.enabled = !!on;
    if (!on) { dropNook(this); this.root.visible = false; this.spot.intensity = 0; return; }
    this.alive = true; this.dead = false;
    const p = G.player, side = 1.15;
    // beside you, at your right shoulder
    this.place(p.pos.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * 0.5, p.pos.y, p.pos.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * 0.5, p.yaw);
    this.setMode('follow'); this.closeUntil = 0; this.mem = null; this.seeing = false;
    this.memory.clear(); this.map.forget(); this.u = null; this.find = null; this.lockedDoors = new Set(); this.lastSawP = null; this.goalName = null; this.stand = null; this.deadT = 0;
    this.reactT = 25 + Math.random() * 20;
  }
  place(x, y, z, yaw) {
    dropNook(this);
    this.pos.set(x, y, z); this.yaw = yaw; this.vel.set(0, 0);
    this.zone = this.zoneAt();
    if (this.zone) { const c = this.zone.collide(x, z, this.r, y); this.pos.x = c[0]; this.pos.z = c[1]; this.pos.y = this.zone.ground(c[0], c[1], y); }
    this.path = null; this.stuckT = 0; this.way = null; this.trip = null; this.outR = null; this.outStand = null; this.stand = null;
  }
  // You were caught and you're back at the side door. It isn't: it's where it was, and it decides for itself.
  // If the thing is right by it, it stays hidden until it's gone; otherwise it makes its way to you, wary of where
  // you were caught if it saw it happen
  onRespawn(c) {
    this.danger.reset();
    if (!this.enabled || !this.alive) return;
    const p = G.player;
    if (this.zone && this.zone.kind === 'outside' && Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < 30) { this.setMode('follow'); return; }
    const est = this.onFloor ? this.memory.estimate(this.level) : null;
    const nearIt = est && est.age < 20 && Math.hypot(est.x - this.pos.x, est.z - this.pos.z) < est.r + 6;
    this.youAt = { level: c.y !== undefined ? Math.round(c.y / 4) : 0, x: c.x, z: c.z };
    void p;
    if (nearIt && this.onFloor) {
      const spot = this.findCover();
      if (spot) { this.setMode('hide'); this.goal = spot; } else { this.setMode('wait'); this.hideHere = true; }
      this.pendingSeek = { t: G.t + 12 };
      this.say('stayHid', { now: true });
      this.lostYou(this.youAt);
      return;
    }
    this.startSeek(this.youAt, 'seekYou');
    this.lostYou(this.youAt);
  }
  // you've woken up somewhere else: having seen you here a moment ago doesn't mean you're here. You'll be back at the start
  lostYou(at) { this.find = null; this.lastSawP = null; this.u = { x: at.x, y: at.level * 4, z: at.z, zone: G.player.zone, t: G.t - 5, how: 'guess', vx: 0, vz: 0, speed: 0 }; }
  // up again where you both start, in the office by the bay
  revive() {
    this.alive = true; this.dead = false; this.fallT = undefined; this.deadT = 0; this.lift = 0;
    const m = this.mats, gl = this.glow || [1, 1, 1, 1];
    m.ring.emissiveIntensity = gl[0]; m.led.emissiveIntensity = gl[1]; m.rec.emissiveIntensity = gl[2]; m.torchLens.emissiveIntensity = gl[3];
    this.recLed.visible = true;
    this.root.rotation.set(0, Math.PI / 2, 0); this.hips.position.y = 0.97;
    this.place(SAFE.clyde[0], BASEMENT * 4, SAFE.clyde[1], 0);
    this.mem = null; this.tense = 0; this.seeing = false; this.danger.reset();
    // where to go: where it last saw you if that's newer than where it went down; else back where it went down
    const to = this.lastSawP && this.diedAt && this.lastSawP.t > this.diedAt.t - 1 ? this.lastSawP : this.diedAt || this.lastSawP;
    this.say('backAlive');
    if (to) this.startSeek(to, null); else this.setMode('follow');
  }
  startSeek(to, line) {
    if (!to) { this.setMode('follow'); return; }
    this.setMode('seek'); this.seekTo = { level: to.level ?? 0, x: to.x, z: to.z }; this.route = null; this.ri = 0; this.seekLookT = 0; this.replans = 0; this.seekSaidCareful = false;
    if (line) this.say(line);
  }
  // making its own way to somewhere in the building (you, or where it lost you): floor paths, the stair door,
  // the flights. It drops it the moment it sees you
  doSeek(dt) {
    const p = G.player, here = this.zone;
    if (this.lastSawP && G.t - this.lastSawP.t < 0.5 && Math.abs(p.pos.y - this.pos.y) < 2.5 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 18) { this.seekAfter = 0; this.setMode('follow'); this.sayReunion(); return this.idle(dt, false); }
    if (!here) return this.idle(dt, false);
    const lvl = here.kind === 'floor' ? here.level : here.kind === 'stair' ? Math.round(this.pos.y / 4) : null;
    if (lvl === null) { this.setMode('follow'); return this.idle(dt, false); }
    // no way on that it could make out just now: a look round first (only just in at a door, it has seen next to nothing of
    // the room yet. It used to plan four times in four frames, and give up)
    if (!this.route && this.replanT > G.t) { this.lookSweep = Math.sin((this.replanT - G.t) * 4.5) * 1.1; return this.idle(dt, false); }
    if (!this.route) {
      this.lookSweep = 0; this.route = planRoute({ level: lvl, x: this.pos.x, z: this.pos.z, inStair: here.kind === 'stair' }, this.seekTo, wayOpts(this)); this.ri = 0;
      if (here.kind === 'floor' && takeLift(this, this.seekTo.level, this.seekTo)) { this.route = null; return this.idle(dt, false); }
      this.offStairs = false; if (!this.route && here.kind === 'stair') { this.route = stepOff(this, here.stair); this.offStairs = !!this.route; }
      // it hasn't found the stairs here: it looks for them
      if (!this.route && here.kind === 'floor') { const o = this.explore(null, null, dt, { run: this.tense < 0.3 }); if (o) return o; }
      // (nothing it can make out from where it stands: another look round, from here and with the door open, before it gives up)
      if (!this.route && here.kind === 'floor') {
        const np = this.noPlan; if (!np || G.t - np.t > 6 || Math.hypot(np.x - this.pos.x, np.z - this.pos.z) > 2) this.noPlan = { t: G.t, n: 1, x: this.pos.x, z: this.pos.z }; else { np.t = G.t; np.n++; }
        if (this.noPlan.n < 5) { this.replanT = G.t + 1.4; this.map.tried.clear(); return this.idle(dt, false); }
        this.noPlan = null;
      }
      if (this.replanAt && Math.hypot(this.replanAt.x - this.pos.x, this.replanAt.z - this.pos.z) > 5) this.replans = 0; // (it has got somewhere since)
      this.replanAt = { x: this.pos.x, z: this.pos.z }; this.replans = (this.replans || 0) + 1;
      // no way there (a door it can't open, nowhere to stand), or it has tried and failed a few times: it says so
      // and waits where it is for you to turn up
      if (!this.route || this.replans > 4) { this.route = null; this.replans = 0; this.say('noWay'); this.setMode('wait'); this.waitingForYou = true; return this.idle(dt, false); }
      // going back to where something bad happened: slowly, and it says so once
      if (this.memory.badNear(this.seekTo.level, this.seekTo.x, this.seekTo.z, 8) && !this.seekSaidCareful) { this.seekSaidCareful = true; this.say('seekCareful'); }
    }
    const w = this.route[this.ri];
    if (!w && this.offStairs) { this.offStairs = false; this.route = null; return this.idle(dt, false); } // (off the stairs that were no good: now it looks for others)
    if (!w) {
      // there, and you're not: a look round, then on to wherever it last saw you, if that's somewhere else
      this.seekLookT += dt; this.lookSweep = Math.sin(this.seekLookT * 1.4) * 1.1;
      if (this.seekLookT > 4) {
        this.lookSweep = 0;
        // not there: on to wherever it last saw or heard you, and a proper look round for you
        if (!this.u || this.u.t < G.t - 0.9) { if (!this.u) this.u = {}; const n = this.lastSawP && this.lastSawP.t > (this.u.t || 0) ? this.lastSawP : null; if (n) Object.assign(this.u, { x: n.x, y: n.level * 4, z: n.z, zone: G.world.zones.get(n.level), t: n.t }); else if (this.u.x === undefined) Object.assign(this.u, { x: this.pos.x, y: this.pos.y, z: this.pos.z, zone: this.zone, t: G.t - 5 }); Object.assign(this.u, { vx: 0, vz: 0, speed: 0, how: 'guess' }); }
        this.setMode('follow');
      }
      return this.idle(dt, false);
    }
    const wary = !!this.memory.badNear(w.level, w.x, w.z, 8) || this.tense > 0.3;
    if (w.kind === 'floor' && here.kind === 'floor' && here.level === w.level && !w.straight && !w.enter) {
      return this.pathTo(w.x, w.z, dt, { stop: 0.5, run: !wary && this.tense < 0.3, crouch: wary && this.tense > 0.2, onArrive: (ok) => { if (ok === false) { this.route = null; this.replanT = G.t + 1.4; return; } this.ri++; } });
    }
    // on the flights, or crossing a doorway between the stairs and a floor: straight to the next turning point
    const d = Math.hypot(w.x - this.pos.x, w.z - this.pos.z);
    if (d < 0.45 && (w.y === undefined || Math.abs(this.pos.y - w.y) < 0.9)) {
      this.ri++;
      // through the stair door and a couple of steps on: it lets the door swing to behind it, as you do with a
      // fire door (left open, its leaf stands out into the corridor)
      if (w.straight) { const sd = nearestStair(w.x, w.z, w.level).door(w.level), p = G.player; if (sd && sd.isOpen && Math.hypot(p.pos.x - sd.mid.x, p.pos.z - sd.mid.z) > 2) { G.noiseSrc = 'partner'; sd.close(0.8, this.tense > 0.3); G.noiseSrc = null; } }
      return this.idle(dt, false);
    }
    const pk = this.peekAhead(dt, w.x, w.z); if (pk) return pk;
    const out = this.steer(w.x, w.z, dt, { run: !wary && this.tense < 0.3 });
    if (Math.abs(out.mz) > 0.1 && this.speed < 0.3) { this.stuckT += dt; if (this.stuckT > 0.25) this.openDoorAhead();
      // (that stair door doesn't open, and what holds it stands in front of it: he can't even get his hand to it. Now he knows, and
      // goes and looks for another way. He used to try it four times over and give up)
      const st = this.stuckT > 1 && nearestStair(w.x, w.z, w.level), sd = st && st.door && st.door(w.level);
      if (sd && sd.lock && !sd.isOpen && !(this.lockedDoors && this.lockedDoors.has(sd)) && Math.hypot(sd.mid.x - this.pos.x, sd.mid.z - this.pos.z) < 2.6) { (this.lockedDoors = this.lockedDoors || new Set()).add(sd); this.stuckT = 0; this.route = null; this.replans = 0; this.map.tried.clear(); }
      if (this.stuckT > 4) { this.stuckT = 0; this.route = null; } } else this.stuckT = 0;
    return out;
  }
  // Before a door it has a reason to be wary of, it stops short, eases it open, looks through and listens, the way
  // you would: the place it died, somewhere it nearly got caught or was found hiding, the stair door it has seen
  // the thing use, or where it thinks the thing is now. With you right there going through anyway, it doesn't hang
  // back. (What it sees while looking is handled like any sighting.)
  peekAhead(dt, nx, nz) {
    if (this.peek) {
      const pk = this.peek, d = pk.d; pk.t += dt;
      if (pk.t > 0.35 && !d.isOpen && !d.lock && !pk.opened) { pk.opened = true; G.noiseSrc = 'partner'; d.open(this.pos.x, this.pos.z, 0.5, true); G.noiseSrc = null; }
      if (this.seeing || this.mode === 'flee') { this.peek = null; return null; }
      if (pk.t < 1.9) return { mx: 0, mz: 0, crouch: true, run: false };
      (this.peeked = this.peeked || new Map()).set(d, G.t); this.peek = null; return null;
    }
    if (!(this.mode === 'seek' || this.mode === 'check' || this.mode === 'lead' || (this.mode === 'follow' && this.goalName === 'regroup' && (!this.lastSawP || G.t - this.lastSawP.t > 2)))) return null;
    if (this.tense > 0.7) return null;
    const fx = nx - this.pos.x, fz = nz - this.pos.z, fl = Math.hypot(fx, fz) || 1;
    for (const d of this.doors()) {
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z, dist = Math.hypot(ox, oz);
      if (dist > 1.8 || dist < 0.5 || (ox * fx + oz * fz) / (dist * fl) < 0.35) continue;
      if (this.peeked && G.t - (this.peeked.get(d) || -1e9) < 40) continue;
      const why = this.doorWorry(d); if (!why) continue;
      this.peek = { d, t: 0, why };
      this.saidPeek = this.saidPeek || new Set();
      const key = why + '@' + d.mid.x.toFixed(0) + ',' + d.mid.z.toFixed(0);
      if (!this.saidPeek.has(key) && why !== 'quiet' && G.t - (this.peekSaidT || -1e9) > 25) { this.saidPeek.add(key); this.peekSaidT = G.t; this.say(why, { now: true }); }
      return { mx: 0, mz: 0, crouch: true, run: false };
    }
    return null;
  }
  doorWorry(d) {
    const L = Math.round(d.mid.y / 4), M = this.memory;
    for (const e of M.ev) if (e.kind === 'died' && e.level === L && Math.hypot(e.x - d.mid.x, e.z - d.mid.z) < 8) return 'peekDied';
    const b = M.badNear(L, d.mid.x, d.mid.z, 6);
    if (b && b.e.kind === 'route') return 'peekStairs';
    if (b && b.w > 0.4) return 'peekBad';
    const est = M.estimate(L);
    if (est && est.conf > 0.3 && Math.hypot(est.x - d.mid.x, est.z - d.mid.z) < est.r + 4) return 'quiet';
    return null;
  }
  huntable(level) {
    if (this.nook && this.nook.st === 'in') return false; // (out of sight, shut in: monster/brain.js, himIn)
    return this.enabled && this.alive && !this.seizedBy && G.state === 'play' && (this.onFloor ? this.level === level : this.zone && this.zone.kind === 'elev' && Math.round(this.pos.y / 4) === level && !G.world.elev.moving && G.world.elev.doorT >= 0.5);
  }
  seized(mo) { dropNook(this); this.seizedBy = mo; this.danger.reset(); this.cur = null; this.talkQ = []; this.ui.talk.classList.remove('show'); this.closeWheel(false); }
  // it's gone: the lights in it go out and it falls where it was taken
  // the lights in it go out
  lightsOut() {
    this.spot.intensity = 0; this.lightOn = false; this.lightK = 0;
    const m = this.mats;
    if (!this.glow) this.glow = [m.ring.emissiveIntensity, m.led.emissiveIntensity, m.rec.emissiveIntensity, m.torchLens.emissiveIntensity];
    m.ring.emissiveIntensity = 0; m.led.emissiveIntensity = 0; m.rec.emissiveIntensity = 0; m.torchLens.emissiveIntensity = 0;
    this.recLed.visible = false;
    if (G.audio) { const h = this.headPos(tv); G.audio.play('pdown', { pos: { x: h.x, y: h.y + (this.lift || 0), z: h.z }, vol: 1 }); }
  }
  taken() {
    // it remembers where, and how: caught in a hiding place is worse than caught in the open
    if (this.onFloor) {
      this.memory.add({ kind: 'died', level: this.level, x: this.pos.x, z: this.pos.z });
      if (this.hideHere) this.memory.add({ kind: 'hidFound', level: this.level, x: this.pos.x, z: this.pos.z });
      this.diedAt = { level: this.level, x: this.pos.x, z: this.pos.z, t: G.t };
    }
    this.alive = false; this.dead = true; this.seizedBy = null; this.mode = 'gone'; this.deadT = 0; this.hideHere = false;
    if (this.lightK || !this.glow || this.recLed.visible) this.lightsOut();
    if (G.audio) G.audio.play('pfall', { pos: { x: this.pos.x, y: this.pos.y + 0.2, z: this.pos.z }, vol: 0.8, delay: this.lift > 0.1 ? 0.35 : 0.55 });
    this.dropV = 0;
    // lying where it fell, on its back, limbs loose
    this.fallT = 0;
  }
  // held up off the floor by the shoulders: his legs hang, and kick till his lights go
  hang(dt) {
    this.root.position.set(this.pos.x, this.pos.y + (this.lift || 0), this.pos.z);
    if (!(this.lift > 0)) return;
    const k = Math.min(1, this.lift / 0.2), on = this.recLed.visible ? 1 : 0;
    for (const L of this.legs) { L.hip.rotation.x = k * (0.12 + on * Math.sin(G.t * 11 + L.s * 1.5) * 0.3); L.knee.rotation.x = -k * (0.35 + on * Math.sin(G.t * 11 + L.s * 1.5 + 1) * 0.3); }
  }
  updateDead(dt) {
    // a while later it's back up, in the office by the bay, and comes to find you
    this.deadT = (this.deadT || 0) + dt;
    // (not with the thing standing there: it waits for it to go, up to a point)
    const mo = G.monster, by = mo && mo.active && mo.level === BASEMENT && Math.hypot(mo.pos.x - SAFE.x1, mo.pos.z - 31) < 10;
    if (this.deadT > (by ? 100 : 18) && G.state === 'play') { this.revive(); return; }
    if (this.lift > 0) { this.dropV = (this.dropV || 0) + 9.8 * dt; this.lift = Math.max(0, this.lift - this.dropV * dt); this.root.position.y = this.pos.y + this.lift; }
    if (this.fallT === undefined || this.fallT > 1) return;
    this.fallT = Math.min(1, this.fallT + dt * 1.6);
    const k = this.fallT * this.fallT;
    this.root.rotation.x = -k * Math.PI / 2 * 0.96;
    this.hips.position.y = lerp(0.97, 0.16, k);
    this.torso.rotation.x = 0; this.headPitch = k * 0.5; this.headYaw = k * 0.6; this.head.rotation.set(this.headPitch, this.headYaw, 0);
    for (const L of this.legs) { L.hip.rotation.x = k * 0.15 * L.s; L.knee.rotation.x = -k * 0.25; L.ankle.rotation.x = 0; }
    for (const A of this.arms) { A.sh.rotation.x = k * 0.3; A.sh.rotation.z = A.s * k * 0.9; A.el.rotation.x = -k * 0.4; }
  }

  // ================= where it is =================
  zoneAt() {
    const w = G.world, sp = w.special;
    w.special = null; // a crawl or a ride is yours, not its: it uses the building as it is
    const z = w.zoneFor(this.pos, this.zone);
    w.special = sp;
    return z;
  }
  visibleNow() {
    const w = G.world, z = this.zone; if (!z) return false;
    if (z.kind === 'floor') return w.levelVisible(z.level);
    if (z.kind === 'stair') return w.stairSeen(z.stair);
    if (z.kind === 'elev') return !!w.carVis;
    if (z.kind === 'outside') return !!w.extVis;
    return false;
  }
  // can you see it right now: in front of you, nothing solid between
  seenByPlayer() {
    if (!this.root.visible) return false;
    const p = G.player, e = p.eyePos(tv), h = this.headPos(tv2);
    const dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz) || 1;
    if ((dx * p.fwd.x + dy * p.fwd.y + dz * p.fwd.z) / d < 0.45) return false;
    if (d > 40) return false;
    const pz = p.zone;
    if (pz && pz.kind === 'floor' && this.onFloor && this.level === pz.level) return !pz.floor.grid.losBlocked(e.x, e.y - pz.floor.y, e.z, h.x, h.y - pz.floor.y, h.z);
    return true;
  }

  // ================= each step =================
  update(dt) {
    this.updateWheel();
    if (!this.enabled) return;
    if (this.dead) { this.updateDead(dt); this.root.visible = this.visibleNow(); return; }
    if (this.seizedBy && this.seizedBy.state !== 'take') this.taken();
    if (this.dead) { this.updateDead(dt); this.root.visible = this.visibleNow(); return; }
    if (this.seizedBy) { this.speed = 0; this.headPitch = damp(this.headPitch, 0.2, 4, dt); this.animate(dt); this.hang(dt); this.lightK = damp(this.lightK, 0, 6, dt); this.updateLight(dt); this.root.visible = this.visibleNow(); return; }
    const p = G.player;
    this.map.look(dt);
    this.sense(dt);
    this.runPending();
    // getting into a hiding place, in it, or getting out: that's all he's doing (clydehide.js)
    if (this.nook && nookStep(this, dt)) {
      this.zone = this.zoneAt(); this.updateLook(dt); this.animate(dt); this.updateLight(dt);
      this.root.position.copy(this.pos); this.root.position.y += nookLift(this); this.root.rotation.set(0, this.yaw, 0); this.root.visible = this.visibleNow() && !this.inFace();
      this.updateTalk(dt); this.updateMarks(dt); return;
    }
    let intent = { mx: 0, mz: 0, crouch: false, run: false };
    if (G.state === 'play') {
      // Stay close runs out after a while, and it says so
      if (this.closeUntil && G.t > this.closeUntil && this.mode === 'follow') { this.closeUntil = 0; this.searchCool = 4; if (this.tense < 0.3) this.say('closeEnd'); }
      if (this.pauseT > 0) this.pauseT -= dt;
      if (this.pendingSeek && G.t > this.pendingSeek.t && this.tense < 0.15 && (this.mode === 'wait' || this.mode === 'hide')) { this.pendingSeek = null; this.hideHere = false; this.startSeek(this.youAt, 'seekYou'); }
      if (this.mode === 'flee' && this.trip && this.onFloor) this.trip = null;
      const ride = this.zone && this.zone.kind === 'elev' || this.trip && (this.mode === 'follow' || this.mode === 'seek') ? this.onFloor && this.mode === 'follow' && this.danger.keepOff(dt, this.tense > 0.3) || liftStep(this, dt) : null;
      if (ride) { intent = ride; this.moving = Math.abs(ride.mx) + Math.abs(ride.mz) > 0.05; }
      else if (this.mode === 'flee') intent = this.doFlee(dt);
      else if (this.pauseT > 0 && (this.mode === 'follow' || this.mode === 'check')) intent = this.hold(dt, this.tense > 0.6);
      else if (this.mode === 'follow') intent = this.doFollow(dt);
      else if (this.mode === 'seek') intent = this.doSeek(dt);
      if (ride) { /* (as above) */ } else if (this.mode === 'wait') intent = this.doWait(dt);
      else if (this.mode === 'hide') intent = this.doHide(dt);
      else if (this.mode === 'watch') intent = this.doWatch(dt);
      else if (this.mode === 'lead') intent = this.doLead(dt);
      else if ((this.mode === 'check' || this.mode === 'return') && !(this.pauseT > 0)) intent = this.doCheck(dt);
      else if (this.mode === 'outlook') intent = doOutsideLook(this, dt);
      else if (this.mode === 'stairlead') intent = doStairLead(this, dt);
      const off = offSill(this, dt, intent); if (off) { intent = off; this.moving = true; } // (never left stood in the lift's doorway)
    }
    // never into it: a step that would take it within reach of the thing in the building isn't taken
    const mo = G.monster;
    this.zone = this.zoneAt();
    if (this.backT > 0) { this.backT -= dt; intent = { mx: 0, mz: 0.45, crouch: false, run: false }; }
    // a shut door in front of it, in the way of where it's walking: it stops short, opens it and lets it swing
    // before it goes on (instead of walking into the door and finding out). A locked one: it stops, and knows
    if (intent.mz < -0.1) {
      const dd = this.doorInWay(0.95);
      if (dd) {
        if (dd.lock && !dd.isOpen && !this.opensHere(dd)) {
          // a locked door it didn't know about: a new plan round it. One it already knows (it still faces it while it
          // turns onto the new way): it only stops walking into it, and doesn't throw the new plan away each frame
          const known = this.lockedDoors && this.lockedDoors.has(dd);
          (this.lockedDoors || (this.lockedDoors = new Set())).add(dd);
          if (!known) { this.path = null; this.route = null; this.way = null; }
          intent = { ...intent, mx: 0, mz: 0, run: false };
        }
        else {
          // (or left standing part way, by somebody shoving through: he gives it a push, or he'd wait for it and it for him)
          if (!dd.isOpen || (dd.openAmt < 0.6 && Math.abs(dd.theta - dd.target) < 0.02)) { G.noiseSrc = 'partner'; dd.open(this.pos.x, this.pos.z, 1, this.tense > 0.5); G.noiseSrc = null; }
          if (dd.openAmt < 0.6 && (this.doorWaitT || 0) < 3) { intent = { ...intent, mx: 0, mz: 0, run: false }; this.vel.multiplyScalar(0.5); this.doorWaitT = (this.doorWaitT || 0) + dt; }
          // (it won't open, something holds it: it stops trying that way)
          else if (dd.openAmt < 0.6) { (this.lockedDoors || (this.lockedDoors = new Set())).add(dd); this.path = null; this.route = null; this.doorWaitT = 0; intent = { ...intent, mx: 0, mz: 0, run: false }; }
        }
      } else this.doorWaitT = 0;
    }
    if (G.state === 'play' && (this.mode !== 'flee' || this.danger.on) && !this.inGap()) intent = this.giveWay(p) || intent;
    const ox = this.pos.x, oz = this.pos.z;
    { const m = Math.hypot(intent.mx, intent.mz), cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), g = this.going || (this.going = { x: 0, z: 0 }); g.x = m > 0.1 ? (intent.mx * cs + intent.mz * sn) / m : 0; g.z = m > 0.1 ? (-intent.mx * sn + intent.mz * cs) / m : 0; }
    stepBody(this, dt, intent);
    // walking into something it can't pass: if that's a shut door, it opens it, as you would
    if (Math.abs(intent.mz) > 0.1 && this.speed < 0.35) { this.blockT = (this.blockT || 0) + dt; if (this.blockT > 0.25) { this.openDoorAhead(); this.blockT = 0; } } else this.blockT = 0;
    if (mo && mo.active && mo.level === this.level && this.onFloor && !this.seizedBy && this.mem && this.mem.kind === 'seen' && G.t - this.mem.t < 4) {
      const d0 = Math.hypot(ox - mo.pos.x, oz - mo.pos.z), d1 = Math.hypot(this.pos.x - mo.pos.x, this.pos.z - mo.pos.z);
      if (d1 < 1.25 && d1 < d0) { this.pos.x = ox; this.pos.z = oz; this.vel.set(0, 0); this.speed = 0; }
    }
    // and not through you: it stands aside rather than in you
    this.makeRoom(p, dt);
    { const g = this.going, near = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z) < 0.7 && Math.abs(this.pos.y - p.pos.y) < 1.2, on = (this.pos.x - ox) * g.x + (this.pos.z - oz) * g.z;
      if (this.edgeBy > 0) this.edgeBy = near ? this.edgeBy - dt : 0;
      else if (near && (g.x || g.z) && on < 0.4 * dt && Math.hypot(p.vel.x, p.vel.y) < 0.3 && g.x * (p.pos.x - this.pos.x) + g.z * (p.pos.z - this.pos.z) > -0.4) { this.byT = (this.byT || 0) + dt; if (this.byT > 0.5) { this.edgeBy = 1.6; this.byT = 0; } } else this.byT = 0; }
    this.zone = this.zoneAt();
    this.updateLook(dt);
    this.animate(dt);
    this.updateLight(dt);
    this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0);
    this.root.visible = this.visibleNow() && !this.inFace();
    this.updateTalk(dt);
    this.updateMarks(dt);
  }
  // ---- you and him in the same bit of floor ----
  hears(...a) { return earshot(...a); } // (tests: how anything carries to anywhere)
  freeAt(x, z) { G.probing = true; const c = this.zone.collide(x, z, this.r, this.pos.y); G.probing = false; return Math.hypot(c[0] - x, c[1] - z) < 0.04; }
  // you're walking and he's in the way, a step or two ahead: a step to one side, whichever is nearer and clear; no room to
  // either side, he goes on ahead of you to where there is
  giveWay(p) {
    const v = Math.hypot(p.vel.x, p.vel.y); if (v < 0.9 || !this.zone || !this.zone.collide || p.zone !== this.zone || Math.abs(p.pos.y - this.pos.y) > 1) return null;
    const fx = p.vel.x / v, fz = p.vel.y / v, rx = this.pos.x - p.pos.x, rz = this.pos.z - p.pos.z, along = rx * fx + rz * fz, lat = rx * -fz + rz * fx; // (lat: + is to your right)
    if (along < 0.15 || along > (v > 2.5 ? 2.4 : 1.35) || Math.abs(lat) > 0.6) return null;
    let gx = 0, gz = 0, best = 9;
    for (const s of [1, -1]) { const k = 0.74 - s * lat; if (k < best && this.freeAt(this.pos.x - fz * s * k, this.pos.z + fx * s * k) && this.freeAt(this.pos.x - fz * s * k / 2, this.pos.z + fx * s * k / 2)) { best = k; gx = -fz * s; gz = fx * s; } }
    if (best > 8) { if (!this.freeAt(this.pos.x + fx * 0.4, this.pos.z + fz * 0.4)) return null; gx = fx; gz = fz; }
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    return { mx: gx * cs - gz * sn, mz: gx * sn + gz * cs, crouch: this.crouching, run: v > 2.5 };
  }
  // right up against each other: he's the one who shifts, straight back, or round you along whatever he's against
  makeRoom(p, dt) {
    // (stood still in the only way past, a landing say: he waits a moment, then edges by you)
    const Z = this.zone, R = this.edgeBy > 0 ? 0.32 : 0.62; if (!Z || !Z.collide || Math.abs(this.pos.y - p.pos.y) > 1.2) return;
    let dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d >= R) return;
    if (d < 0.02) { dx = p.fwd.x; dz = p.fwd.z; d = Math.hypot(dx, dz) || 1; }
    const a0 = Math.atan2(dx, dz); let to = null;
    // (you're standing still and he's off somewhere past you: round you the way he's going, never back the way he came)
    const still = Math.hypot(p.vel.x, p.vel.y) < 0.3, w = still && this.going ? (this.going.x * dz - this.going.z * dx) / d : 0, sides = Math.abs(w) > 0.15 ? [Math.sign(w)] : [this.roundK || 1, -(this.roundK || 1)];
    for (let k = 0; k <= 8 && to === null; k++) for (const s of k ? sides : [1]) { const a = a0 + s * k * 0.35; if (this.freeAt(p.pos.x + Math.sin(a) * R, p.pos.z + Math.cos(a) * R) && (!k || this.freeAt(p.pos.x + Math.sin(a0 + s * k * 0.175) * R * 0.8, p.pos.z + Math.cos(a0 + s * k * 0.175) * R * 0.8))) { to = s * k * 0.35; if (k) this.roundK = s; break; } }
    const a = a0 + (to === null ? 0 : clamp(to, -5 * dt, 5 * dt)), c = Z.collide(p.pos.x + Math.sin(a) * R, p.pos.z + Math.cos(a) * R, this.r, this.pos.y);
    this.pos.x = c[0]; this.pos.z = c[1];
  }
  // and when he can't (a corner, the end of a closet): you come up against him and stop, like anybody. Lean on him and he squeezes
  // past; with something after you, at once. He's never what keeps you in a room. (Called as you've just moved: player.js)
  keepOff(p, dt) {
    const Z = this.zone; if (!this.enabled || !this.alive || this.dead || this.seizedBy || !Z || !Z.collide || p.zone !== Z || Math.abs(this.pos.y - p.pos.y) > 1.2) { this.pressT = 0; return; }
    this.makeRoom(p, dt);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 0.7) { this.pressT = 0; return; }
    if (d >= STOP || Math.hypot(p.vel.x, p.vel.y) < 0.2) return; // (he doesn't shove you: only you walking into him)
    const mo = G.monster; this.pressT = (this.pressT || 0) + dt;
    if (this.pressT > 0.4 || (mo && mo.active && Math.hypot(mo.pos.x - p.pos.x, mo.pos.y - p.pos.y, mo.pos.z - p.pos.z) < 12)) return;
    const ux = d > 0.02 ? dx / d : -p.fwd.x, uz = d > 0.02 ? dz / d : -p.fwd.z, c = Z.collide(this.pos.x + ux * STOP, this.pos.z + uz * STOP, p.r, p.pos.y);
    p.pos.x = c[0]; p.pos.z = c[1]; const vn = p.vel.x * ux + p.vel.y * uz; if (vn < 0) { p.vel.x -= vn * ux; p.vel.y -= vn * uz; }
  }
  // your eyes right in him (squeezing past): he isn't drawn, or you'd be looking at the inside of his head
  inFace() { const c = G.cam && G.cam.position; if (!c || Math.abs(c.y - this.pos.y - 1) > 1.3) return false; const h = this.headPos(tv); return Math.min(Math.hypot(c.x - this.pos.x, c.z - this.pos.z), Math.hypot(c.x - h.x, c.z - h.z)) < 0.4; }
  // the line of gates between it and a point (it has to go through a turnstile to get there)
  gateBetween(q) {
    const f = this.onFloor ? this.zone.floor : null, T = f && f.turnstiles;
    if (!T || !T.length) return false;
    let z0 = 1e9, z1 = -1e9, x = 0; for (const L of T) { z0 = Math.min(z0, L.wz); z1 = Math.max(z1, L.wz); x += L.wx / T.length; }
    const inBand = (z) => z > z0 - 4 && z < z1 + 4;
    return inBand(this.pos.z) && inBand(q.z) && Math.sign(this.pos.x - x) !== Math.sign(q.x - x);
  }
  nearGates(q, r) {
    const f = this.onFloor ? this.zone.floor : null, T = f && f.turnstiles;
    return !!(T && T.some((L) => Math.hypot(L.wx - q.x, L.wz - q.z) < r));
  }
  // somewhere a sprint would be clumsy: a turnstile or a door right ahead
  tight() {
    const f = this.onFloor ? this.zone.floor : null;
    if (f && f.turnstiles) for (const L of f.turnstiles) if (Math.hypot(L.wx - this.pos.x, L.wz - this.pos.z) < 2.6) return true;
    for (const d of this.doors()) if (Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 1.6) return true;
    return !!this.inGap(1.1);
  }
  inGap(reach = 0.7) {
    const f = this.zone && this.zone.floor; if (!f || !f.lows) return null;
    return f.lows.find((q) => { if (!q.hole) return false; const X = q.axis === 'x', a = X ? this.pos.x : this.pos.z, c = X ? this.pos.z : this.pos.x; return a > q.a0 - 0.1 && a < q.a1 + 0.1 && Math.abs(c - q.c) < reach; }) || null;
  }
  steer(tx, tz, dt, { run = false, crouch = false, slow = false, loose = false } = {}) {
    if (run && (this.tight() || this.onFloor && nearLow(this.zone.floor, this.pos.x, this.pos.z, true) < 2.8)) run = false; // (and he doesn't come running at a hatch: too fast to line up with it)
    // keep its distance from walls and things: aim at a point pushed half a metre clear of them, so it walks a
    // line with room either side instead of pressing along a wall
    if (this.zone && this.zone.collide && !this.doors().some((d) => Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 2.6)) { G.probing = true; const c = this.zone.collide(tx, tz, 0.55, this.pos.y); G.probing = false; if (Math.hypot(c[0] - tx, c[1] - tz) < 0.6) { tx = c[0]; tz = c[1]; } }
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return { mx: 0, mz: 0, crouch, run: false };
    const want = Math.atan2(-dx, -dz);
    // in one of the low gaps in a wall, bent right over: there's no room to turn. On through it the way it's facing, or, if
    // where it's going is behind it, backwards out of it
    const gap = this.inGap();
    if (gap) {
      const X = gap.axis === 'x', ahead = X ? (Math.cos(this.yaw) >= 0 ? 0 : Math.PI) : (Math.sin(this.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2);
      this.yaw = dampAngle(this.yaw, ahead, 9, dt);
      // and down the middle of it: come in along one edge, he sidesteps in front of it first, then goes. (Sidestepping in the
      // gap itself would put a foot through the frame)
      const err = (gap.a0 + gap.a1) / 2 - (X ? this.pos.x : this.pos.z), c = gap.c - (X ? this.pos.z : this.pos.x), on = Math.cos(angDiff(ahead, want)) < -0.25 ? 0.6 : -0.8;
      if (Math.abs(c) > (Math.abs(err) > 0.06 || Math.abs(angDiff(this.yaw, ahead)) > 0.25 ? 0.1 : 0.32) && c * (X ? -Math.cos(want) : -Math.sin(want)) > 0) {
        // (come at it too fast and off the middle: a step back first)
        if (Math.abs(err) > 0.06 || Math.abs(c) < 0.32) { this.gapT = 0; if (Math.abs(c) < 0.46) return { mx: 0, mz: -0.5 * Math.sign(on), crouch: true, run: false }; return { mx: clamp(err * (X ? Math.cos(this.yaw) : -Math.sin(this.yaw)) * 4, -0.5, 0.5), mz: 0, crouch: true, run: false }; }
        // (and a moment there, bending down, for his feet to come together)
        if (Math.abs(angDiff(this.yaw, ahead)) > 0.1) this.gapT = 0; // (and square on to it)
        if ((this.gapT = (this.gapT || 0) + dt) < 0.4) return { mx: 0, mz: 0, crouch: true, run: false };
      } else this.gapT = 0;
      return { mx: 0, mz: on, crouch: true, run: false };
    }
    // a step past the spot, or beside it: a short step back or across, not all the way round to walk to it
    // (and with you right there, letting you by, he steps back and in again facing the way he was)
    const by = (loose || slow) && Math.hypot(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z) < 3.5 && Math.abs(G.player.pos.y - this.pos.y) < 1;
    if (d < (by ? 1.4 : 0.7) && Math.abs(angDiff(this.yaw, want)) > (d < 0.35 ? 0.7 : 1.3)) { const k = Math.min(0.5, d * 2.5) / d, cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); return { mx: k * (dx * cs - dz * sn), mz: k * (dx * sn + dz * cs), crouch, run: false }; }
    // a loose spot beside you that has ended up just behind it isn't worth turning round for: it stops instead
    // of spinning on the spot. (A step of a route is: it turns and walks it)
    if (loose && d < 1.2 && Math.abs(angDiff(this.yaw, want)) > 1.6) { this.moving = false; return { mx: 0, mz: 0, crouch, run: false }; }
    this.yaw = dampAngle(this.yaw, want, 6, dt);
    // turning on the spot first when it has to face the other way, as a person would
    const off = Math.abs(angDiff(this.yaw, want));
    // close to the point and not facing it: it turns first and only then steps, or it would walk round and round
    // it (its turning circle is wider than the point)
    const go = off > 2.2 || (d < 1.6 && off > 0.6) ? 0 : off > 1.1 ? 0.5 : 1;
    return { mx: 0, mz: -go * (slow ? 0.6 : 1), crouch, run: run && off < 0.4 };
  }
  // the floor it's on, as far as it knows it; and you, as far as it knows where you are
  get kg() { return this.map.grid(this.zone.floor); }
  you() { return youAsKnown(this); }
  told() { told(this); }
  // on from the edge of what it knows, the nearest to (x, z), or (none given: it's after the stairs, wherever they are)
  // the best for seeing more. null: nowhere left to look
  explore(x, z, dt, { run = false, crouch = false } = {}) {
    if (this.map.wait > G.t) return { mx: 0, mz: 0, crouch, run: false }; // (a door he has just opened)
    const E = this.edgeAt; this.edgeT = (this.edgeT || 0) - dt;
    if (!E || this.edgeT <= 0 || !this.path) { this.edgeT = 1; const e = this.map.edge(this.zone.floor, x, z, E && E.key); this.edgeAt = e; if (!e) return this.map.soon() ? { mx: 0, mz: 0, crouch, run: false } : null; if (!E || e.key !== E.key || !this.path || this.offPath()) { this.path = e.path; this.pi = 1; } }
    if (Math.hypot(this.edgeAt.x - this.pos.x, this.edgeAt.z - this.pos.z) < 0.45) { this.map.give(this.edgeAt.key); this.edgeAt = null; this.path = null; return { mx: 0, mz: 0, crouch, run: false }; }
    return this.walkPath(dt, run, crouch, null);
  }
  doFollow(dt) {
    { const o = this.danger.keepOff(dt, this.tense > 0.3); if (o) { this.find = null; this.stand = null; this.moving = Math.abs(o.mx) + Math.abs(o.mz) > 0.05; return o; } }
    // out of sight and hearing: it doesn't know where you are, it goes and looks
    if (!withYou(this)) { this.stand = null; /* (the spot it had by you is old news: it doubled back to it) */ const c = this.wantCrouch(dt, this.you()); const o = findYou(this, dt, c) || this.idle(dt, c); this.moving = Math.abs(o.mx) + Math.abs(o.mz) > 0.05; return o; } // (stopped to look about isn't being stuck)
    this.find = null;
    const p = this.you(), crouch = this.wantCrouch(dt, p), pz = p.zone, mine = this.zone;
    // on your floor: a spot of its own near you, beside or a little ahead, by its own way
    if (pz && mine && pz.kind === 'floor' && mine.kind === 'floor' && pz.level === mine.level) { this.way = null; this.outStand = null; return this.think(dt, crouch, this.kg); }
    // anywhere else (outside, the stairs, another floor, the lift): clydefollow.js
    this.stand = null;
    return followYou(this, dt, crouch) || this.idle(dt, crouch);
  }
  // Not told anything: while you're searching a floor, it searches too. Every so often it picks somewhere near
  // you that you can't see from where you stand (round a corner, behind a partition, into a room), walks over,
  // looks round with its light, and comes back to say what it found.
  maybeSearch(dt) {
    this.searchCool -= dt;
    const p = G.player, pz = p.zone, mine = this.zone;
    this.pSlowT = p.speed < 1.0 ? (this.pSlowT || 0) + dt : 0;
    if (this.searchCool > 0 || this.tense > 0.35 || this.cur && this.talkQ.length) return;
    if (!pz || !mine || pz.kind !== 'floor' || mine.kind !== 'floor' || pz.level !== mine.level) return;
    // doing its own thing: it goes and looks at places near you while you search or walk, not while you're
    // running somewhere, and only once it's near you (and nothing it heard is putting it off)
    if (p.speed > 2.6 || this.pSlowT < 0.8 && p.speed > 1.0 || Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > 7 || this.tight()) { this.searchCool = 0.5; return; }
    const spot = this.searchSpot();
    this.searchCool = spot ? 0 : 3;
    if (!spot) return;
    this.setMode('check'); this.auto = true; this.goal = spot; this.goalDoor = null; this.path = null; this.at = false; this.saw = null;
  }
  searchSpot() {
    const p = this.you(), f = this.zone.floor, g = this.kg, e = p.eyePos(tv2);
    let best = null, bestS = -1; const cands = [];
    // a thing worth picking up that's near you and not yet pointed out comes first
    for (const it of G.interact.items) {
      if (!it.isPickup || (it.enabled && !it.enabled()) || it.level !== this.level || this.pointed.has(it)) continue;
      const q = it.pos, d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
      if (d > 9 || !this.map.knows(this.level, q.x, q.z)) continue;
      const w = g.nearestWalkable(q.x, q.z, 1.4); if (!w) continue;
      const s2 = 3 - d * 0.1; if (s2 > bestS) { bestS = s2; best = { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS }; }
    }
    if (best) return best;
    for (let k = 0; k < 28; k++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6;
      const w = g.nearestWalkable(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r, 1); if (!w) continue;
      const x = (w[0] + 0.5) * SS, z = (w[1] + 0.5) * SS;
      const key = Math.round(x / 3) + ',' + Math.round(z / 3) + ',' + this.level;
      const age = G.t - (this.seen.get(key) ?? -1e9);
      if (age < 600) continue;
      let nearLocked = false; if (this.lockedDoors) for (const d of this.lockedDoors) if (d.lock && Math.hypot(d.mid.x - x, d.mid.z - z) < 2.2) nearLocked = true;
      if (nearLocked) continue;
      // somewhere you can't see from where you are is worth more than somewhere you can
      const hidden = g.losBlocked(e.x, e.y - f.y, e.z, x, 1.2, z) ? 1 : 0;
      const ahead = ((x - p.pos.x) * -Math.sin(p.yaw) + (z - p.pos.z) * -Math.cos(p.yaw)) / r;
      const m = this.mem, scary = m && m.level === this.level && G.t - m.t < 30 && Math.hypot(m.x - x, m.z - z) < 8;
      if (scary) continue;
      // nowhere it has reason to be wary of: where it thinks the thing is, or somewhere bad happened
      const est = this.memory.estimate(this.level);
      if (est && est.conf > 0.3 && Math.hypot(est.x - x, est.z - z) < est.r + 3) continue;
      if (this.memory.badNear(this.level, x, z, 3.5)) continue;
      if (this.inDanger(x, z, 3)) continue;
      const sc = hidden * 2 + ahead * 0.8 + Math.random() * 0.6 - Math.abs(r - 5) * 0.1;
      cands.push({ x, z, key, sc });
    }
    // the best few: the first it can actually walk to without going through a door it knows is locked
    cands.sort((a, b) => b.sc - a.sc);
    const locked = this.lockedDoors ? [...this.lockedDoors].filter((d) => d.lock && !d.isOpen) : [];
    for (const c of cands.slice(0, 5)) {
      const path = g.findPath(this.pos.x, this.pos.z, c.x, c.z, 15000);
      if (!path) continue;
      let bad = false; for (let i = 1; i < path.length && !bad; i++) for (const d of locked) if (this.crossesDoor(d, path[i - 1][0], path[i - 1][1], path[i][0], path[i][1])) bad = true;
      if (bad) continue;
      this.seen.set(c.key, G.t);
      return { x: c.x, z: c.z, key: c.key };
    }
    return null;
  }
  // does a stretch of path go through a door's opening (the line of the doorway, between its jambs)
  crossesDoor(d, ax, az, bx, bz) {
    const c = d.c, [pu, pv, qu, qv] = d.axis === 'x' ? [ax, az, bx, bz] : [az, ax, bz, bx];
    if ((pv - c) * (qv - c) > 0) return false;
    const t = Math.abs(qv - pv) < 1e-9 ? 0 : (c - pv) / (qv - pv), u = pu + (qu - pu) * t;
    return u > d.a0 - 0.1 && u < d.a1 + 0.1;
  }
  foundLocked(d) {
    d.jiggle = 0.25; if (G.audio) G.audio.play('locked', { pos: { x: d.mid.x, y: this.pos.y + 1, z: d.mid.z }, through: d.axis === 'x' ? [0, 1] : [1, 0] });
    (this.lockedDoors = this.lockedDoors || new Set()).add(d);
    this.say('locked', { now: true }); this.endCheck(); this.backT = 0.55;
  }
  // what he adds after you've tried a door and said what's wrong with it
  sayLocked(d) {
    const p = G.player.pos, kind = { key: 'lockedHint', badge: 'lockedBadge', far: 'lockedFar', pry: 'lockedPry', chain: 'lockedPry', sealed: 'lockedSealed' }[shutKind(d.lock, d.sideOf(p.x, p.z))];
    if (kind) { this.replyAfter = Math.max(this.replyAfter || 0, G.t + 1.6); this.say(kind); }
  }
  // a locked door straight ahead of it, close (what it's pressed against when a path runs through one)
  lockedAhead() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const d of this.doors()) {
      if (d.isOpen || !d.lock) continue;
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z, dist = Math.hypot(ox, oz);
      if (dist < 1.3 && (ox * fx + oz * fz) / (dist || 1) > 0.3) return d;
    }
    return null;
  }
  endCheck() { this.at = false; this.saw = null; this.auto = false; this.triedDoor = null; this.goalDoor = null; this.lookSweep = 0; this.path = null; this.searchCool = 5 + Math.random() * 7; this.scoutRest = G.t + 6 + Math.random() * 6; this.setMode('follow'); }
  // a door near a point (the place it was sent to look)
  doorAt(x, z, within = 1.7) {
    let best = null, bd = within;
    for (const d of this.doors()) { const dd = Math.hypot(d.mid.x - x, d.mid.z - z); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }
  // it crouches when it's scared, or when you've been crouched near it for a moment: its own call, a beat late
  wantCrouch(dt, p) {
    const near = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 5;
    const want = this.tense > 0.75 || (p.crouching && near);
    this.crouchLag = want === this.crouchLast ? (this.crouchLag || 0) + dt : 0;
    this.crouchLast = want;
    if (this.crouchLag > (want ? 0.7 : 0.45)) this.crouchNow = want;
    return !!this.crouchNow;
  }
  // you're in and the building has shut behind you: it can't be left outside, so it slips in after you
  comeInside() {
    const p = G.player, pz = p.zone;
    if (!this.zone || this.zone.kind !== 'outside' || !pz || pz.kind !== 'floor') return false;
    const f = G.world.floors.get(BASEMENT), g = f.grid, spots = [[46.2, 31], [45.2, 31], [44.2, 31]];
    for (const [x, z] of spots) {
      if (!g.navOk || g.navOk(Math.floor(x / SS), Math.floor(z / SS))) { this.pos.set(x, f.y, z); this.vel.set(0, 0); this.yaw = Math.PI / 2; this.zone = this.zoneAt(); this.stand = null; this.way = null; this.outR = null; this.outStand = null; return true; }
    }
    return false;
  }
  // ================= deciding what to do =================
  // With no order to carry out, it has one goal at a time, picked for a reason and kept until a clearly better one
  // comes up (so it doesn't dither): stay with you (and where to stand), go and look at somewhere near you that
  // nobody has, or get back to you when it's lost sight of you or fallen well behind. Its reason is kept, and
  // sometimes said.
  think(dt, crouch, g) {
    const p = this.you(), close = this.closeUntil > G.t;
    const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const h = this.headPos(tv), fy = this.zone.floor.y;
    const los = !g.losBlocked(h.x, h.y - fy, h.z, p.pos.x, p.pos.y + 1.4 - fy, p.pos.z);
    // stopped in a curtain: on through it, to your side (he'd stand there holding it open)
    const cur = this.speed < 0.3 || this.sheetT > 0.5 ? sheetAt(this.zone.floor, this.pos.x, this.pos.z, 0.5) : null; this.sheetT = cur ? (this.sheetT || 0) + dt : 0;
    if (this.sheetT > 0.5) { const side = Math.sign((cur.ax ? p.pos.z : p.pos.x) - cur.c) || 1, to = (s) => g.nearestWalkable(cur.ax ? this.pos.x : cur.c + s * 1.1, cur.ax ? cur.c + s * 1.1 : this.pos.z, 0.4), w = to(side) || to(-side); if (w) { this.stand = null; this.path = null; this.moving = true; return this.steer((w[0] + 0.5) * SS, (w[1] + 0.5) * SS, dt, { crouch }); } }
    this.pSlowT = p.speed < 1.0 ? (this.pSlowT || 0) + dt : 0;
    // a map on the wall it hasn't read, near you both, and you're in no hurry: it goes and reads it (clydemap.js)
    if (this.pSlowT > 1.5 && this.tense < 0.25 && dP < 8 && !close) {
      const b = this.map.boardToRead(this.zone.floor), d = b && Math.hypot(b.x - this.pos.x, b.z - this.pos.z);
      // (you're stood in front of it: over your shoulder will do)
      if (b && !(this.boardSkip > G.t) && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 6) { this.reading = G.t; this.boardGo = (this.boardGo || 0) + dt; if (this.boardGo > 14) { this.boardGo = 0; this.boardSkip = G.t + 60; } this.stand = null; if (d < 0.5 || (d < 1.3 && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 0.9)) return this.idle(dt, crouch); return this.pathTo(b.x, b.z, dt, { crouch, stop: 0.45, exact: true }); }
    }
    this.thinkT = (this.thinkT || 0) - dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.5;
      const U = {};
      U.regroup = (!los && dP > 3) || dP > 9 ? 0.6 + Math.min(1, Math.max(0, dP - 6) / 8) + (los ? 0 : 0.4) : 0;
      // in view but a way off, through a doorway or a window, and no nearer for a while: it found nowhere to stand by you
      // on the floor it knows. So it comes to you, and sees the rest as it goes
      this.farT = dP > (close ? 3.6 : 4.8) && dP > (this.farD ?? 99) - 0.7 && p.speed < 1 ? (this.farT || 0) + 0.5 : 0;
      if (!this.farT) this.farD = dP;
      if (this.farT > 1.4) U.regroup = Math.max(U.regroup, 2.2);
      U.accompany = 0.7 + (close ? 0.5 : 0) + this.tense * 0.6;
      U.scout = this.scoutWorth(close, dP);
      if (this.goalName && U[this.goalName] !== undefined) U[this.goalName] += 0.25;
      let best = 'accompany'; for (const k in U) if (U[k] > U[best]) best = k;
      if (best !== this.goalName) { this.goalName = best; this.goalSince = G.t; }
    }
    if (this.goalName === 'scout') {
      const spot = this.scoutSpot; this.scoutSpot = null; this.goalName = 'accompany';
      if (spot) {
        this.setMode('check'); this.auto = true; this.goal = spot; this.goalDoor = null; this.path = null; this.at = false; this.saw = null;
        if (Math.random() < 0.3) this.say('scoutGo');
        return this.idle(dt, crouch);
      }
    }
    if (this.goalName === 'regroup') {
      this.stand = null;
      // back to where it can see you, and near
      if (los && dP < 4) { this.goalName = 'accompany'; return this.idle(dt, crouch); }
      const run = this.tense < 0.4 && dP > 5;
      if (this.lineClear(g, this.pos.x, this.pos.z, p.pos.x, p.pos.z) && !this.gateBetween(p.pos)) { this.path = null; return this.steer(p.pos.x, p.pos.z, dt, { run, crouch }); }
      return this.pathTo(p.pos.x, p.pos.z, dt, { run, crouch, stop: 2.4 });
    }
    return this.accompany(dt, crouch, g, close);
  }
  // is it worth going to look somewhere on its own right now, and where: only when it's calm, you're taking your time
  // here (searching, not running through), it's near you, and there's somewhere unlooked-at it can get to that
  // isn't anywhere it has reason to be wary of. Not on a timer: it rests a little after each look so it isn't
  // forever off somewhere
  scoutWorth(close, dP) {
    const p = this.you();
    if (close || this.tense > 0.3 || (this.cur && this.talkQ.length) || this.searchCool > 1000) return 0; // (searchCool that high: looking round switched off, for tests)
    if (p.speed > 2.6 || this.pSlowT < 1.5 || dP > 7 || this.tight()) return 0;
    if (G.t < (this.scoutRest || 0)) return 0;
    // not with you about to go through the gates (it would be left on the wrong side of them)
    if (this.gateBetween(p.pos) || this.nearGates(p.pos, 5)) return 0;
    const spot = this.searchSpot();
    if (!spot) { this.scoutRest = G.t + 4; return 0; }
    this.scoutSpot = spot;
    return 1.2;
  }
  // Where to stand near you, chosen by weighing the places it could be: about a few steps from you, where it can
  // see you; not in your way when you're walking (not ahead of you, not in a doorway or a turnstile); with its back
  // to something and on the far side from the thing when it's scared; away from places it remembers badly and spots
  // you marked; and not worth a long walk to swap one fine place for another. Nothing in it depends on which way
  // you're looking, so turning to look at it never moves it.
  accompany(dt, crouch, g, close) {
    const p = this.you(), pv = Math.hypot(p.vel.x, p.vel.y), moving = pv > 0.6;
    const dP0 = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    // you're walking over to it: it waits for you rather than stepping round you
    if (moving && dP0 < 7 && ((this.pos.x - p.pos.x) * p.vel.x + (this.pos.z - p.pos.z) * p.vel.y) / (dP0 * pv || 1) > 0.6 && !this.tight() && g.walkLine(this.pos.x, this.pos.z, p.pos.x, p.pos.z) && !this.gateBetween(p.pos)) {
      this.stand = { x: this.pos.x, z: this.pos.z, s: 0, why: 'you are coming to me' }; this.path = null; return this.idle(dt, crouch);
    }
    this.standT = (this.standT || 0) - dt;
    const cur = this.stand && !this.stand.stay ? this.stand : null;
    if (this.standT <= 0 || !this.stand) {
      this.standT = moving ? 0.8 : 1.2;
      const ax = p.pos.x + (moving ? p.vel.x * 0.9 : 0), az = p.pos.z + (moving ? p.vel.y * 0.9 : 0);
      const C = [{ x: this.pos.x, z: this.pos.z }];
      if (cur) C.push({ x: cur.x, z: cur.z, cur: true });
      for (const r of [1.4, 2.1, 2.8, 3.6]) for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6 + r; const w = g.nearestWalkable(ax + Math.cos(a) * r, az + Math.sin(a) * r, 0.3);
        if (w) C.push({ x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS });
      }
      this.spBudget = 6; // (round-the-corner checks per look, so a crowded spot doesn't cost a frame)
      for (const c of C) c.s = this.standScore(c, g, ax, az, moving, close, p, pv);
      // the current one, judged the same way, keeps its place unless something is clearly better
      if (cur && cur.out && dP0 < 3.4) { const c = C.find((q) => q.cur); if (c) c.s = Math.max(c.s, -3.5); } // (out of a doorway with nowhere better by you: that'll do, though it can't see you from there)
      const curS = cur ? (C.find((c) => c.cur) || { s: -1e9 }).s : -1e9;
      C.sort((a, b) => b.s - a.s);
      let pick = null, tries = 0;
      for (const c of C) {
        if (c.s < -50) break;
        if (cur && c.s < curS + 0.45 && curS > -50) { pick = null; break; } // keep the one it has
        if (this.lineClear(g, this.pos.x, this.pos.z, c.x, c.z) || (++tries <= 3 && g.findPath(this.pos.x, this.pos.z, c.x, c.z, 12000, this.avoidCost(c.x, c.z)))) { pick = c; break; }
      }
      // where he is already, only because the better places are awkward to get to (or he hasn't had time to weigh them all):
      // not when you're a way off or going, or it's a doorway. He comes towards you, and finds a place as he gets there
      const own = pick || (cur && curS > -50 ? cur : null);
      const inDoor = !(cur && cur.out) && dP0 < 3.4 && (!pick || own === pick) && this.doorAt(this.pos.x, this.pos.z, 0.9), aside = own && inDoor && Math.hypot(own.x - this.pos.x, own.z - this.pos.z) < 0.45 && offDoorway(this, (q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 1);
      if (aside) { this.stand = { ...aside, s: -3.5, out: true }; this.path = null; } // (you're in a closet with room for one: he stands aside of the door, not in it)
      else if (own && Math.hypot(own.x - this.pos.x, own.z - this.pos.z) < 0.45 && (dP0 > (moving ? 3.2 : 4.2) || (dP0 > 2.4 && this.doorAt(this.pos.x, this.pos.z, 0.9)))) this.stand = { x: this.pos.x, z: this.pos.z, s: -1e9, stay: true };
      else if (pick) { this.stand = pick; this.path = null; }
      else if (cur && curS > -50) cur.s = curS;
      else this.stand = { x: this.pos.x, z: this.pos.z, s: -1e9, stay: true };
    }
    // in sight of you, and no way round to you that he knows (you're past a counter, through a door he has only looked in
    // at): he goes and looks for one. (He used to stop where he was for good, in the doorway as often as not)
    if (this.stand.stay && dP0 > 2.2 && !this.gateBetween(p.pos)) { this.moving = true; let no = false; const o = this.pathTo(p.pos.x, p.pos.z, dt, { crouch, run: this.tense < 0.4 && dP0 > 5, stop: 2, onArrive: (ok) => { no = ok === false; } }); if (!no) return o; }
    if (this.stand.stay) { this.moving = true; const o = this.explore(p.pos.x, p.pos.z, dt, { crouch }); if (o) return o; this.moving = false; return this.idle(dt, crouch); }
    const st = this.stand, d = Math.hypot(st.x - this.pos.x, st.z - this.pos.z);
    if (d < 0.45) { this.moving = false; return this.idle(dt, crouch); }
    this.moving = true;
    const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const pMoving = Math.hypot(p.vel.x, p.vel.y) > 0.6;
    const run = this.tense < 0.4 && (dP > 4.5 || (p.speed > 2.6 && d > 2.5) || (pMoving && d > 2.2 && dP > 3));
    if (this.lineClear(g, this.pos.x, this.pos.z, st.x, st.z)) {
      this.path = null;
      const by = this.sidestep(st.x, st.z, crouch); if (by) return by;
      const out = this.steer(st.x, st.z, dt, { run, crouch, slow: d < 1.4 && !run });
      if (Math.abs(out.mz) > 0.1 && this.speed < 0.3) { this.stuckT += dt; if (this.stuckT > 0.25) this.openDoorAhead(); if (this.stuckT > 1.6) { this.stand = null; this.stuckT = 0; } } else this.stuckT = 0;
      return out;
    }
    return this.pathTo(st.x, st.z, dt, { run, crouch, stop: 0.45, onArrive: (ok) => { if (ok === false) this.stand = null; } });
  }
  standScore(c, g, ax, az, moving, close, p, pv) {
    const d = Math.hypot(c.x - ax, c.z - az), dYou = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
    if (dYou < 0.9) return -1e9;
    if (sheetAt(this.zone && this.zone.floor, c.x, c.z)) return -1e9; // (not standing in a curtain, holding it open)
    if (!inFoot(c.x, c.z, this.level)) return -1e9; // (the floor's map runs on a little past the doors outside; it stays in)
    if (g.losBlocked(p.pos.x, 1.2, p.pos.z, c.x, 1.2, c.z)) return -1e9;
    if (this.gateBetweenPts(c, p.pos)) return -1e9;
    // on your side of things: somewhere you could walk to in a few steps, not just see. (Through the glass along
    // the lift lobby it can see you, so past the gates it kept a spot level with you on its own side of the glass
    // and walked along beside you there instead of coming through after you)
    if (!g.walkLine(p.pos.x, p.pos.z, c.x, c.z)) {
      if (!((this.spBudget = (this.spBudget ?? 6) - 1) >= 0)) return -1e9;
      const pp = g.findPath(p.pos.x, p.pos.z, c.x, c.z, 2500);
      let L = 0; if (pp) for (let i = 1; i < pp.length; i++) L += Math.hypot(pp[i][0] - pp[i - 1][0], pp[i][1] - pp[i - 1][1]);
      if (!pp || L > dYou * 1.6 + 1.5) return -1e9;
    }
    const pref = close ? 1.7 : 2.6;
    let s = -0.55 * (d - pref) * (d - pref);
    // backing off from a danger pin or the thing: ahead of you (the way you're backing) is where it wants to be,
    // so the in-your-way and out-in-front costs don't apply
    const backing = (this.marks || []).some((m) => m.kind === 'danger' && m.level === this.level && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < 20) || this.threatKnown();
    if (moving && !backing) {
      const fx = p.vel.x / pv, fz = p.vel.y / pv, rx = c.x - p.pos.x, rz = c.z - p.pos.z;
      const along = rx * fx + rz * fz, lat = Math.abs(rx * fz - rz * fx);
      if (along > 0.3 && lat < 1.3) s -= 1.6; // in your way
      s -= 0.35 * Math.max(0, along - 0.5);   // well out in front
      if (along < -3) s -= 0.4;               // trailing a long way behind
    }
    for (const dd of this.doors()) if (Math.hypot(dd.mid.x - c.x, dd.mid.z - c.z) < 1.3) { s -= 3; break; }
    if (this.nearLeaf(c.x, c.z, 0.55)) return -1e9;
    const f = this.zone.floor;
    if (f.turnstiles) for (const L of f.turnstiles) if (Math.hypot(L.wx - c.x, L.wz - c.z) < 2.2) { s -= 2.5; break; }
    const ci = g.si(Math.floor(c.x / SS), Math.floor(c.z / SS)), cl = g.clear[ci];
    if (cl !== undefined && cl < 2) s -= 0.3;
    if (this.tense > 0.2) {
      let shut = 0; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; if (g.losBlocked(c.x, 0.6, c.z, c.x + Math.cos(a) * 1.2, 0.6, c.z + Math.sin(a) * 1.2)) shut++; }
      s += 0.25 * shut * this.tense;
      const est = this.memory.estimate(this.level);
      if (est && est.conf > 0.3) s += 0.15 * this.tense * clamp(Math.hypot(c.x - est.x, c.z - est.z) - Math.hypot(p.pos.x - est.x, p.pos.z - est.z), -4, 4);
    }
    const b = this.memory.badNear(this.level, c.x, c.z, 3); if (b) s -= 1.5 * b.w;
    if (this.inDanger(c.x, c.z, 2.5)) s -= 3;
    // a danger pin near you: it keeps well clear of it, and never nearer it than you are (it backs off with you;
    // it once walked past you towards the thing you'd pinned)
    for (const m of this.marks || []) {
      if (m.kind !== 'danger' || m.level !== this.level) continue;
      const dm = Math.hypot(c.x - m.x, c.z - m.z), dp = Math.hypot(p.pos.x - m.x, p.pos.z - m.z);
      if (dm < 9) s -= (9 - dm) * 0.45;
      if (Math.min(dp, dm) < 20 && dm < dp + 0.8) s -= 2.5;
    }
    // the same for the thing itself, when it knows where it is
    const th = this.threatAt();
    if (th) { const dm = Math.hypot(c.x - th.x, c.z - th.z), dp = Math.hypot(p.pos.x - th.x, p.pos.z - th.z); if (dp < 12 && dm < dp - 0.6) s -= 3; }
    // getting there: the walk, and the turn (a spot behind it costs a turn round; it would rather not spin to swap
    // one side of you for the other)
    const dm = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
    s -= 0.18 * dm;
    if (dm > 0.6) s -= 0.3 * Math.abs(angDiff(this.yaw, Math.atan2(-(c.x - this.pos.x), -(c.z - this.pos.z)))) * Math.min(1, dm / 2);
    if (c.cur) s += 0.35;
    return s;
  }
  // open door leaves stand out where the map has nothing
  openLeaves() {
    const out = [];
    for (const d of this.doors()) if (d.isOpen && Math.abs(d.theta) > 0.25 && Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 15) out.push(d);
    return out;
  }
  nearLeaf(x, z, r) {
    for (const d of this.openLeaves()) { const ax = d.hx, az = d.hz, vx = d.tip.x - ax, vz = d.tip.y - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1); if (Math.hypot(x - ax - vx * t, z - az - vz * t) < r) return true; }
    return false;
  }
  // a straight walk with nothing in the way: walkable, and not through an open door's leaf
  lineClear(g, ax, az, bx, bz) {
    if (!g.walkLine(ax, az, bx, bz)) return false;
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let k = 1; k <= n; k++) { const t = k / n; if (this.nearLeaf(ax + (bx - ax) * t, az + (bz - az) * t, 0.38)) return false; }
    return true;
  }
  // the gate line between two points (a turnstile between them)
  gateBetweenPts(a, b) {
    const f = this.onFloor ? this.zone.floor : null, T = f && f.turnstiles;
    if (!T || !T.length) return false;
    let z0 = 1e9, z1 = -1e9, x = 0; for (const L of T) { z0 = Math.min(z0, L.wz); z1 = Math.max(z1, L.wz); x += L.wx / T.length; }
    const inBand = (z) => z > z0 - 4 && z < z1 + 4;
    return inBand(a.z) && inBand(b.z) && Math.sign(a.x - x) !== Math.sign(b.x - x);
  }
  // Tagging along, the way a friend does: a loose spot near you (to one side, a little behind while you walk,
  // beside you when you stop), not the exact line you walked and not your exact position. It only sets off
  // when that spot has got well away from it, cuts its own corners, and settles when it's near enough.
  tagAlong(dt, crouch, g) {
    const p = G.player, close = this.closeUntil > G.t;
    const pv = Math.hypot(p.vel.x, p.vel.y), moving = pv > 0.6;
    // which way you're going: the way you walk, else the way you face
    let hx, hz;
    // Standing, it's the way you were last going, not the way you're looking now: turning to look at it must
    // never move the spot it's heading for (it would walk round you, out of your view)
    if (moving) { hx = p.vel.x / pv; hz = p.vel.y / pv; this.tagHead = [hx, hz]; }
    else if (this.tagHead) { [hx, hz] = this.tagHead; }
    else { hx = -Math.sin(p.yaw); hz = -Math.cos(p.yaw); this.tagHead = [hx, hz]; }
    // already near you with nothing between, and you're standing: it stays where it is
    {
      const dP0 = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      // you walking up to it: you're coming to it, so it waits for you and doesn't step round you
      const toward = moving && dP0 < 7 && ((this.pos.x - p.pos.x) * hx + (this.pos.z - p.pos.z) * hz) / (dP0 || 1) > 0.6;
      // (never stopping in a turnstile or a doorway, where it would stand in the way)
      const tight = this.tight();
      // only when it could walk straight to you: not through the glass by the gates, not across the gate line
      const reach = !g || (g.walkLine(this.pos.x, this.pos.z, p.pos.x, p.pos.z) && !this.gateBetween(p.pos));
      if (toward && reach && dP0 > 0.7 && !tight) { this.moving = false; this.path = null; return this.idle(dt, crouch); }
      if (!tight && !moving && !this.moving && dP0 > 0.8 && dP0 < (close ? 2.8 : 4.2) && reach) { return this.idle(dt, crouch); }
    }
    if (this.side === undefined || (this.sideT = (this.sideT || 0) - dt) <= 0) { this.side = this.side === undefined ? 1 : (Math.random() < 0.25 ? -this.side : this.side); this.sideT = 20 + Math.random() * 25; }
    // on Stay close it keeps right beside you; doing its own thing it keeps a looser distance
    const lat = close ? 1.25 : 2.2, back = moving ? (close ? 0.6 : 1.4) : (close ? 0.1 : 0.6);
    let tx = p.pos.x + hz * this.side * lat - hx * back, tz = p.pos.z - hx * this.side * lat - hz * back;
    if (g) {
      // a spot it could stand on, that you could see, and that you could walk straight to from where you are: on
      // your side of anything between (the glass along the lift lobby, the gates). Seeing through the glass
      // isn't enough: with only that, past the gates it picked the spot beside you on its own side of the glass
      // and walked along it, parallel to you, instead of coming through after you
      const ok = (x, z) => g.navOk(Math.floor(x / SS), Math.floor(z / SS)) && !g.losBlocked(p.pos.x, 1.0, p.pos.z, x, 1.0, z) && g.walkLine(p.pos.x, p.pos.z, x, z) && !this.gateBetweenPts(p.pos, { x, z });
      if (!ok(tx, tz)) {
        // the other side, else the nearest open floor to you on your side, else you
        const ox = p.pos.x - hz * this.side * lat - hx * back, oz = p.pos.z + hx * this.side * lat - hz * back;
        if (ok(ox, oz)) { tx = ox; tz = oz; this.side = -this.side; }
        else {
          let got = false;
          for (const k of [back, back * 0.5, 0]) { const w = g.nearestWalkable(p.pos.x - hx * k, p.pos.z - hz * k, 1.2); if (w && ok((w[0] + 0.5) * SS, (w[1] + 0.5) * SS)) { tx = (w[0] + 0.5) * SS; tz = (w[1] + 0.5) * SS; got = true; break; } }
          if (!got) { tx = p.pos.x - hx * 0.9; tz = p.pos.z - hz * 0.9; }
        }
      }
    }
    const dT = Math.hypot(tx - this.pos.x, tz - this.pos.z), dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    // it sets off once the spot is a few steps away, and stops once it's about there
    const go = close ? 1.5 : 2.6, stop = close ? 0.55 : 1.1;
    if (!this.moving && dT > go && !(G.t < (this.tagRestUntil || 0))) { this.moving = true; this.tagBest = dT; this.tagBestT = G.t; }
    if (this.moving && dT < stop) this.moving = false;
    // not getting any closer (something in the way it can't get round): it stops trying for a moment and takes
    // the other side of you next time, rather than pushing at it
    if (this.moving) {
      if (dT < this.tagBest - 0.3) { this.tagBest = dT; this.tagBestT = G.t; }
      else if (G.t - this.tagBestT > 1.6) { this.moving = false; this.side = -(this.side || 1); this.tagRestUntil = G.t + 1.0; this.path = null; this.tagGoal = null; }
    }
    if (!this.moving) { return this.idle(dt, crouch); }
    const run = this.tense < 0.4 && (dP > 6 || (p.speed > 2.6 && dP > 2.5));
    const slow = dT < 1.6 && !run;
    if (g.walkLine(this.pos.x, this.pos.z, tx, tz)) { this.path = null; const out = this.steer(tx, tz, dt, { run, crouch, slow, loose: true }); if (Math.abs(out.mz) > 0.1 && this.speed < 0.3) { this.stuckT += dt; if (this.stuckT > 0.25) this.openDoorAhead(); } else this.stuckT = 0; return out; }
    // round a corner: a path, replanned only when the spot has moved on
    if (!this.tagGoal || Math.hypot(this.tagGoal.x - tx, this.tagGoal.z - tz) > 1.5) { this.tagGoal = { x: tx, z: tz }; this.path = null; }
    const out = this.pathTo(this.tagGoal.x, this.tagGoal.z, dt, { run, crouch, stop, onArrive: () => { this.moving = false; } });
    // too far behind and out of your sight: it catches up, as it does between floors
    return out;
  }
  // standing where it is (a pause to listen, a flinch): it doesn't step
  hold(dt, crouch) { this.moving = false; return { mx: 0, mz: 0, crouch, run: false }; }
  idle(dt, crouch) {
    // standing, it keeps facing the way it was. Its body only comes round, slowly, when what it's looking at is
    // further round than its neck goes (you, staring at it from behind; a sound). It never copies where you face.
    if (this.lookWant !== undefined && !this.inGap()) {
      const off = angDiff(this.yaw, this.lookWant);
      if (Math.abs(off) > 0.95) this.turnT = (this.turnT || 0) + dt; else this.turnT = 0;
      if (this.turnT > 0.35 || (this.turning && Math.abs(off) > 0.25)) { this.turning = true; this.yaw += clamp(off * 2.2, -1.3, 1.3) * dt; } else this.turning = false;
    }
    this.stuckT = 0;
    return { mx: 0, mz: 0, crouch, run: false };
  }
  // stopped against something while it wants to move: a door in the way gets opened; still stuck after a
  // while, it skips ahead on your line; left far behind and out of your sight, it catches up
  doors() {
    const list = [];
    const f = this.onFloor ? this.zone.floor : null;
    if (f) for (const d of f.doors) list.push(d);
    if (Math.abs(this.pos.y - this.level * 4) < 1.2) for (const s of STAIRS) { const sd = s.door(this.level); if (sd) list.push(sd); }
    if (this.zone && this.zone.kind === 'outside' && G.world.ext && G.world.ext.doors) for (const d of G.world.ext.doors) list.push(d);
    return list;
  }
  // the door whose leaf, as it stands, crosses the next stretch of its walk (its own width either side counted)
  doorInWay(len) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), r = this.r + 0.08;
    for (const d of this.doors()) {
      if (d.openAmt > 0.6 || !d.tip) continue;
      if (Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) > len + 1.2 || Math.abs((d.mid.y ?? this.pos.y) - this.pos.y) > 1.6) continue;
      // the leaf: hinge to tip; is it crossed by the walk ahead (at the middle and either side of it)?
      const ax = d.hx, az = d.hz, bx = d.tip.x, bz = d.tip.y;
      for (const side of [-1, 0, 1]) {
        const px = this.pos.x + fz * r * side, pz = this.pos.z - fx * r * side, qx = px + fx * (len + r), qz = pz + fz * (len + r);
        if (segCross(px, pz, qx, qz, ax, az, bx, bz)) return d;
      }
    }
    return null;
  }
  // a door that's locked only from the other side opens from this one, for it as for you
  opensHere(d) { return !!d.lock && (d.lock.type === 'oneway' || d.lock.type === 'thumb' || d.lock.type === 'card') && canPass(d, this.pos.x, this.pos.z); }
  openDoorAhead() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const d of this.doors()) {
      if (d.isOpen || (d.lock && !this.opensHere(d))) continue;
      const ox = d.mid.x - this.pos.x, oz = d.mid.z - this.pos.z, dist = Math.hypot(ox, oz);
      if (dist > 1.4 || (ox * fx + oz * fz) / (dist || 1) < 0.2) continue;
      G.noiseSrc = 'partner';
      d.open(this.pos.x, this.pos.z, 1, this.tense > 0.5);
      G.noiseSrc = null;
      return true;
    }
    return false;
  }
  // well behind you, somewhere you can't see it: it comes up the stairs behind you, as it were
  // Left well behind, or it can't follow the way you went (a crawl only you fit through, a lift that moved): it
  // doesn't appear behind you, it makes its own way to where you are, on foot, by the stairs if it has to. It
  // knows where you went because it was following you
  doWait(dt) {
    if (this.hideHere && this.better(dt)) return this.doHide(dt);
    // waiting because it lost you (not because you told it to): you turn up, it comes
    if (this.waitingForYou) {
      if (!withYou(this)) { if (lookAgain(this, dt)) return this.idle(dt, false); }
      else { this.waitingForYou = false; this.hideHere = false; this.setMode('follow'); this.sayReunion(); }
    }
    const crouch = this.hideHere || this.tense > 0.75 || G.player.crouching && Math.hypot(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z) < 6;
    // not in a doorway: a step clear of it first, then he waits there
    if (this.onFloor && !this.inGap()) {
      const A = this.aside; if (!A || A.for !== this.mode + this.level) this.aside = { for: this.mode + this.level, q: this.doorAt(this.pos.x, this.pos.z, 0.9) ? offDoorway(this) : null };
      const q = this.aside.q; if (q) { const o = this.pathTo(q.x, q.z, dt, { crouch, stop: 0.35, onArrive: () => { this.aside.q = null; } }); if (this.aside.q && o) return o; }
    }
    // it keeps an eye on you while it waits, and on the doorway when it can't see you
    return this.idle(dt, crouch);
  }
  pathTo(x, z, dt, { run = false, crouch = false, stop = 0.4, onArrive = null, exact = false } = {}) {
    const g = this.kg, still = { mx: 0, mz: 0, crouch, run: false };
    this.repathT -= dt;
    if (!this.path && (this.soonT > G.t || this.map.wait > G.t)) return still; // (a door just opened, still swinging)
    if (!this.path || this.repathT <= 0) {
      this.repathT = 0.8;
      const ac = this.avoidCost(x, z), seen = this.map.knows(this.level, x, z);
      // (no way with what it avoids, an open door's leaf round it included: tucked behind a leaf against the wall,
      // say. The plain way out first, round the leaf's free end). Only by what it has seen of the floor
      const np = seen ? g.findPath(this.pos.x, this.pos.z, x, z, ac ? 60000 : 25000, ac) || (ac ? g.findPath(this.pos.x, this.pos.z, x, z, 25000) : null) : null;
      if (np && this.keepWay(np, x, z)) { this.edgeAt = null; this.blindT = 0; }
      else if (np) { this.path = np; this.pi = 1; this.edgeAt = null; this.blindT = 0; }
      else {
        // somewhere it hasn't seen, or no way it knows of: on from the edge of what it knows, towards it, for so long
        this.blindT = (this.blindT || 0) + 0.8;
        const e = this.blindT < 70 ? this.map.edge(this.zone.floor, x, z, this.edgeAt && this.edgeAt.key) : null;
        if (e) { if (!this.edgeAt || !this.path || this.edgeAt.key !== e.key || this.offPath()) { this.path = e.path; this.pi = 1; } this.edgeAt = e; }
        else if (this.map.soon()) { this.edgeAt = null; this.path = null; this.soonT = G.t + 0.3; return still; }
        else { this.edgeAt = null; this.path = null; this.blindT = 0; if (onArrive) onArrive(false); return still; }
      }
    }
    if (this.edgeAt && Math.hypot(this.edgeAt.x - this.pos.x, this.edgeAt.z - this.pos.z) < 0.45) { this.map.give(this.edgeAt.key); this.edgeAt = null; this.path = null; return still; }
    const dGoal = Math.hypot(x - this.pos.x, z - this.pos.z);
    // there, or as good as: within reach and off to the side or behind, it doesn't turn round on the spot to
    // shuffle the last few inches (that's how it ended up circling a point)
    if (!this.edgeAt && (dGoal < stop || (!exact && dGoal < Math.max(stop, 0.4) + 0.6 && Math.abs(angDiff(this.yaw, Math.atan2(-(x - this.pos.x), -(z - this.pos.z)))) > 1.3))) { this.path = null; if (onArrive) onArrive(true); return still; }
    return this.walkPath(dt, run, crouch, onArrive);
  }
  // two ways round something, much the same length: it keeps to the one it's on. (It turned about in the middle, and back again)
  // slid off his way round the wrong side of something: the next point of it isn't a straight walk from here any more. (He held
  // on to it as long as he was making for the same place, and pushed at the desk between)
  offPath() { const P = this.path; if (!P || !P.length) return true; const w = P[Math.min(this.pi, P.length - 1)]; return this.speed < 0.6 && !this.kg.walkLine(this.pos.x, this.pos.z, w[0], w[1]); }
  keepWay(np, x, z) {
    const P = this.path, i = this.pi; if (!P || this.edgeAt || i >= P.length || this.speed < 0.3) return false;
    const e = P[P.length - 1]; if (Math.hypot(e[0] - np[np.length - 1][0], e[1] - np[np.length - 1][1]) > 0.8) return false;
    const a = P[i], b = np[Math.min(1, np.length - 1)], ax = a[0] - this.pos.x, az = a[1] - this.pos.z, bx = b[0] - this.pos.x, bz = b[1] - this.pos.z;
    if (ax * bx + az * bz > 0.3 * Math.hypot(ax, az) * Math.hypot(bx, bz)) return false; // (the same way on: the fresh one)
    const len = (Q, k) => { let n = Math.hypot(Q[k][0] - this.pos.x, Q[k][1] - this.pos.z); for (let q = k + 1; q < Q.length; q++) n += Math.hypot(Q[q][0] - Q[q - 1][0], Q[q][1] - Q[q - 1][1]); return n; };
    if (len(P, i) > len(np, Math.min(1, np.length - 1)) * 1.3 + 1) return false;
    let px = this.pos.x, pz = this.pos.z; for (let q = i; q < P.length; q++) { if (!this.kg.walkLine(px, pz, P[q][0], P[q][1])) return false; px = P[q][0]; pz = P[q][1]; }
    return true;
  }
  walkPath(dt, run, crouch, onArrive) {
    // making for the edge of what it knows and getting nowhere (something in the way it can't make out): another edge
    const E = this.edgeAt;
    if (E) {
      if (this.edgeKey !== E.key) { this.edgeKey = E.key; this.edgeNo = 0; }
      this.edgeNo = this.peek || this.doorWaitT > 0 ? 0 : this.speed < 0.5 ? this.edgeNo + dt : Math.max(0, this.edgeNo - dt * 0.7);
      if (this.edgeNo > 4) { this.edgeNo = 0; this.map.give(E.key); this.edgeAt = null; this.path = null; this.backT = 0.4; return { mx: 0, mz: 0, crouch, run: false }; }
    }
    const P = this.path;
    // on to the next point of it once he's as good as at this one, and the next is a straight walk from where he is. (Cutting the
    // corner of a doorway, he walked into the jamb and stood there pushing at it)
    for (let d; this.pi < P.length - 1 && (d = Math.hypot(P[this.pi][0] - this.pos.x, P[this.pi][1] - this.pos.z)) < 0.4 && (d < 0.13 || this.stuckT > 0.6 || this.kg.walkLine(this.pos.x, this.pos.z, P[this.pi + 1][0], P[this.pi + 1][1]));) this.pi++;
    const w = P[Math.min(this.pi, P.length - 1)];
    const pk = this.peekAhead(dt, w[0], w[1]); if (pk) return pk;
    const by = this.sidestep(w[0], w[1], crouch); if (by) return by;
    const out = this.steer(w[0], w[1], dt, { run, crouch });
    if (Math.abs(out.mz) > 0.1 && this.speed < 0.3) {
      this.stuckT += dt; if (this.stuckT > 0.25) this.openDoorAhead();
      // a locked door in the way: it doesn't stand pushing at it
      const ld = this.stuckT > 0.4 && this.lockedAhead();
      if (ld) {
        this.stuckT = 0; this.path = null;
        if (this.mode === 'check') { this.foundLocked(ld); return { mx: 0, mz: 0, crouch, run: false }; }
        (this.lockedDoors = this.lockedDoors || new Set()).add(ld);
        this.moving = false; this.tagRestUntil = G.t + 2; this.backT = 0.55; if (onArrive) onArrive(false);
        return { mx: 0, mz: 0, crouch, run: false };
      }
      // pressed against something the map doesn't know about (an open door's leaf): a step back and a new plan
      if (this.stuckT > 1.2 && this.doors().some((d) => d.isOpen && Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 2)) { this.backT = 0.5; this.path = null; this.stuckT = 0; }
      if (this.stuckT > 3) { this.path = null; this.stuckT = 0; }
    } else this.stuckT = 0;
    return out;
  }
  // Walking into the edge of something: the corner of a machine, a post, an open door's leaf. The way he worked out goes by it
  // with a hand's width too little. He feels it and steps to whichever side is clear, then goes on. (He used to lean on it
  // for three seconds, work out the same way again, and lean on it some more)
  sidestep(tx, tz, crouch) {
    const S = this.side;
    if (S && G.t < S.t) {
      const dx = S.x - this.pos.x, dz = S.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.12) { const k = 0.55 / d, cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); return { mx: k * (dx * cs - dz * sn), mz: k * (dx * sn + dz * cs), crouch, run: false }; }
      this.side = null; return null;
    }
    this.side = null;
    // up against an open door again already: it's the door that shuts off the way (opened back across a narrow gap). He pushes it to
    if (this.stuckT >= 0.45) {
      const d = this.doors().find((q) => q.isOpen && !q.closing && !q.lock && Math.abs(q.theta) > 0.5 && segDist(this.pos.x, this.pos.z, q.hx, q.hz, q.tip.x, q.tip.y) < 0.45);
      if (d && this.leanOn === d && G.t - this.leanT > 0.4 && G.t - this.leanT < 5) {
        const p = G.player; this.leanOn = null;
        if (Math.hypot(p.pos.x - d.mid.x, p.pos.z - d.mid.z) > 1.3) { G.noiseSrc = 'partner'; d.close(0.8, true); G.noiseSrc = null; this.stuckT = 0; this.path = null; this.backT = 0.45; return { mx: 0, mz: 0, crouch, run: false }; }
      } else if (d && this.leanOn !== d) { this.leanOn = d; this.leanT = G.t; } else if (d) this.leanT = Math.max(this.leanT, G.t - 4);
    }
    if (this.stuckT < 0.45 || !this.zone || !this.zone.collide || this.inGap() || this.doors().some((d) => !d.isOpen && Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 1.4) || this.doorWaitT > 0) return null;
    const free = (x, z) => { G.probing = true; const c = this.zone.collide(x, z, this.r, this.pos.y); G.probing = false; return Math.hypot(c[0] - x, c[1] - z) < 0.03; };
    const w = Math.atan2(tx - this.pos.x, tz - this.pos.z), k = this.sideK || 1;
    let best = null, bs = 1e9;
    for (const a of [0.8, 1.2, 1.6, 2.1]) for (const m of [k, -k]) for (const L of [0.3, 0.5, 0.75]) {
      const x = this.pos.x + Math.sin(w + a * m) * L, z = this.pos.z + Math.cos(w + a * m) * L;
      if (!free(x, z) || !free((x + this.pos.x) / 2, (z + this.pos.z) / 2)) break;
      if (!free(x + Math.sin(w) * 0.35, z + Math.cos(w) * 0.35)) continue; // (and past it from there)
      const s = L + a * 0.2 + (m === k ? 0 : 0.05); if (s < bs) { bs = s; best = { x, z, t: G.t + 0.35 + L * 1.1, m }; }
    }
    if (!best) return null;
    this.side = best; this.sideK = best.m; this.stuckT = 0; this.path = null; // (and the way on worked out afresh from there)
    return this.sidestep(tx, tz, crouch);
  }
  // how far it is on foot to everywhere within max metres of a point (at), in 1/25 m: one spread out from there, into d. Not through
  // those doors, and not past the thing (from): nearer it than that he won't go. d is 0 where there's no getting to
  spread(g, locked, from, max, at, d) {
    const r = Math.ceil(max / SS), w = 2 * r + 1, X = Math.floor(at.x / SS) - r, Z = Math.floor(at.z / SS) - r;
    const near = locked.filter((q) => Math.hypot(q.mid.x - at.x, q.mid.z - at.z) < max + 1), B = Array.from({ length: 8 }, () => []), top = max * 25; let c = 1, left = 1;
    const off = (i) => { const x = (X + i % w + 0.5) * SS, z = (Z + ((i / w) | 0) + 0.5) * SS; return from ? (x - from.x) ** 2 + (z - from.z) ** 2 : 1e9; };
    d[r * w + r] = 1; B[1].push(r * w + r);
    for (; left && c < top; c++) { const q = B[c & 7]; for (let k = 0; k < q.length; k++) { const i = q[k]; left--; if (d[i] !== c) continue; const x = i % w, z = (i / w) | 0, o = off(i);
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v) continue; const x2 = x + u, z2 = z + v; if (x2 < 0 || z2 < 0 || x2 >= w || z2 >= w) continue; const j = z2 * w + x2, n = c + (u && v ? 7 : 5); if (d[j] && d[j] <= n || !g.navOk(X + x2, Z + z2)) continue;
        if (from) { const o2 = off(j); if (o2 < 10.2 && o2 < o) continue; }
        if (near.length) { const ax = (X + x + 0.5) * SS, az = (Z + z + 0.5) * SS; if (near.some((q) => Math.abs(q.mid.x - ax) < 1.2 && Math.abs(q.mid.z - az) < 1.2 && this.crossesDoor(q, ax, az, ax + u * SS, az + v * SS))) continue; }
        d[j] = n; B[n & 7].push(j); left++; } } q.length = 0; }
    return { d, w, r };
  }
  // opt: { from: where it is, clear: at least this far from it, avoid: {x, z, r}, own: nobody told him to }: clydehide.js
  findCover(opt = {}) { return this.onFloor ? pickHide(this, opt) : null; }
  // nowhere worth the name: down low, by you if you're there, and the thing isn't
  lowByYou() {
    const p = G.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), w = this.onFloor && p.zone === this.zone && withYou(this) && d > 1.8 && d < 12 && !knownOf(this) ? this.kg.nearestWalkable(p.pos.x + (this.pos.x - p.pos.x) / d * 1.1, p.pos.z + (this.pos.z - p.pos.z) / d * 1.1, 0.8) : null;
    const q = w ? { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS } : this.onFloor ? asideOf(this) : null;
    if (q) { this.setMode('hide'); this.goal = { ...q, last: true }; } else this.hidden(true);
  }
  // he's where he's going to be, down and quiet, till it's quiet out there or you say so
  // (poor: only because there was nothing better. It may have gone by since, or you've got what was yours: he tries again)
  hidden(poor = false) { this.setMode('wait'); this.hideHere = true; this.goal = null; this.danger.lie(true); this.betterT = poor ? 1.5 : 0; }
  better(dt) {
    if (!(this.betterT > 0) || this.nook || !this.onFloor || (this.betterT -= dt) > 0) return false; this.betterT = 1.5; if (this.seeing) return false;
    this.coverFailed = []; const c = this.findCover(); if (!c || !c.spot) return false; this.hideTries = 2; this.setMode('hide'); this.goal = c; this.betterT = 0; return true;
  }
  doHide(dt) {
    const g = this.goal;
    if (!this.onFloor) { this.mode = 'wait'; this.hideHere = true; return this.idle(dt, true); }
    if (!g) return this.idle(dt, true);
    const dg = Math.hypot(g.x - this.pos.x, g.z - this.pos.z), p = G.player;
    // somebody else has it now (you, most likely)
    if (g.spot && (g.spot.taken || g.spot.broken || G.hiding.inside === g.spot)) return this.hideElse(g, dt);
    if (!g.was || dg < g.was - 0.12) { g.was = dg; g.wasT = G.t; }
    // (getting nowhere: as good as there will do, down behind something; else another)
    if (G.t - g.wasT > (g.spot && Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 0.7 ? 2.2 : 1.6) && !(this.doorWaitT > 0) && !this.peek) { if (!g.spot && dg < 0.7) { this.hidden(!!g.last); return this.idle(dt, true); } if (g.spot && dg < 0.45 && getIn(this, g.spot)) return this.slipIn(dt); return this.hideElse(g, dt); }
    const near = knownOf(this), loud = near && Math.hypot(near.x - this.pos.x, near.z - this.pos.z) < 14; // (not at a run with it in earshot)
    // it goes low for the last couple of metres
    return this.pathTo(g.x, g.z, dt, { crouch: !g.spot && dg < 2, stop: g.spot ? 0.2 : 0.3, exact: true, run: !loud && this.tense < 0.6 && dg > 3, onArrive: (ok) => {
      if (ok === false) { this.hideElse(g, dt); return; }
      if (g.spot) { if (getIn(this, g.spot)) this.slipIn(dt); else this.hideElse(g, dt); return; }
      this.hidden(!!g.last);
    } });
  }
  // in one already, as he was when the game was saved
  putIn(id) { return putIn(this, id); }
  // (tests: straight into that one from in front of it)
  tryIn(s) { if (!getIn(this, s)) return false; this.hidden(); return true; }
  // in he goes, and there he stays
  slipIn(dt) { this.hidden(); return this.idle(dt, false); }
  // couldn't get there, or it's taken: the next best place, a few times over, then where he stands
  hideElse(g, dt) {
    (this.coverFailed = this.coverFailed || []).push(g); this.hideTries = (this.hideTries || 0) + 1; this.path = null;
    const next = this.hideTries < 4 && !g.last ? this.findCover() : null;
    if (next) this.goal = next; else if (!g.last) { this.say('hideNo'); this.lowByYou(); } else this.hidden(true);
    return this.idle(dt, true);
  }
  // what you're looking at: a door your view is on (the nearest to the middle of your view, as far as the view
  // goes), else the spot your view reaches, however far down a corridor that is
  // ================= marks (Q) =================
  // where the ray you were aiming along first meets something solid, on your floor
  // the floor you can see furthest along it (a ray through glass or out of a window runs on, so it comes back
  // until it's floor you can actually see)
  aimPoint(aim) {
    const hit = G.world.raycast(aim.e, aim.f, 40), t = hit ? Math.max(0.5, hit.t - 0.15) : 40;
    const fl = G.world.floors.get(aim.level != null ? aim.level : this.level), e = aim.e, f = aim.f;
    if (fl && fl.grid) {
      const g = fl.grid;
      for (let k = t; k > 0.8; k -= 0.4) {
        const w = g.nearestWalkable(e.x + f.x * k, e.z + f.z * k, 0.7); if (!w) continue;
        const wx = (w[0] + 0.5) * SS, wz = (w[1] + 0.5) * SS;
        if (g.losBlocked(e.x, e.y - fl.y, e.z, wx, 1.0, wz)) continue;
        const kk = Math.hypot(wx - e.x, wz - e.z);
        return { x: wx, y: fl.y + 1.0, z: wz, t: kk };
      }
    }
    return { x: e.x + f.x * t, y: e.y + f.y * t, z: e.z + f.z * t, t };
  }
  newMark(kind, x, z, extra = {}) {
    const fy = this.zone && this.zone.floor ? this.zone.floor.y : G.player.pos.y;
    const m = { kind, x, z, y: fy + (kind === 'danger' ? 1.1 : 1.3), level: G.player.zone ? G.player.zone.level : this.level, t: G.t, ...extra };
    if (this.ui.markLayer) {
      m.el = document.createElement('div'); m.el.className = 'pmark ' + kind;
      m.el.innerHTML = `<div class="ic">${ICONS[kind].replace('<svg ', '<svg class="halo" ')}${ICONS[kind]}</div><span></span>`; m.txt = m.el.querySelector('span');
      this.ui.markLayer.appendChild(m.el);
    }
    (this.marks = this.marks || []).push(m);
    return m;
  }
  dropMark(m) { if (!m) return; if (this.snapMark === m) this.setSnap(null); if (m.el) m.el.remove(); this.marks = (this.marks || []).filter((k) => k !== m); if (this.jobMark === m) this.jobMark = null; }
  // one job at a time: a new Search or Watch replaces the last one
  setJobMark(kind, x, z) { this.dropMark(this.jobMark); this.jobMark = this.newMark(kind, x, z, { mode: kind === 'search' ? 'check' : 'watch' }); }
  dangers() { return (this.marks || []).filter((m) => m.kind === 'danger' && m.level === this.level); }
  inDanger(x, z, r = 2.5) { return this.dangers().some((m) => Math.hypot(m.x - x, m.z - z) < r); }
  // a marked danger costs extra to walk near, so it goes the long way round unless there's no other
  // what it would rather not walk past, and how much: a spot you marked as dangerous; where it thinks the thing
  // is now (where it last saw or heard it, moved on a little, with a circle of doubt that grows); places where
  // something bad happened, by how bad and how long ago. Not walled off: the long way round when there is one.
  // A place its goal is inside doesn't count (it's going there on purpose)
  avoidCost(gx, gz) {
    const pts = [];
    for (const m of this.dangers()) if (Math.hypot(m.x - gx, m.z - gz) > 3) pts.push([m.x / SS, m.z / SS, 2.4 / SS, 3.2 / SS, 6, 1.5]);
    if (this.onFloor) {
      const est = this.memory.estimate(this.level);
      if (est && est.conf > 0.25 && Math.hypot(est.x - gx, est.z - gz) > est.r) {
        const r = Math.min(est.r, 9);
        pts.push([est.x / SS, est.z / SS, Math.max(2.8, r * 0.6) / SS, Math.max(4.5, r) / SS, 5 * est.conf, 1.5 * est.conf]);
      }
      for (const b of this.memory.badPlaces(this.level)) if (Math.hypot(b.x - gx, b.z - gz) > 3) pts.push([b.x / SS, b.z / SS, 1.6 / SS, 3 / SS, 2.5 * b.w, 0.8 * b.w]);
    }
    // a door it knows is locked (it tried it, or watched you try it) and can't open from where it is: no way through
    const shut = [];
    if (this.lockedDoors) for (const d of this.lockedDoors) if (d.lock && !d.isOpen && Math.abs(d.mid.y - (this.zone && this.zone.floor ? this.zone.floor.y : d.mid.y)) < 1) shut.push(d);
    // an open door's leaf stands out into the room where the map has nothing: no way through it either
    const leaves = [];
    for (const d of this.doors()) if (d.isOpen && Math.abs(d.theta) > 0.25 && Math.hypot(d.mid.x - this.pos.x, d.mid.z - this.pos.z) < 20) leaves.push([d.hx / SS, d.hz / SS, d.tip.x / SS, d.tip.y / SS, segDist(this.pos.x, this.pos.z, d.hx, d.hz, d.tip.x, d.tip.y) < 0.36 ? Math.sign((d.tip.x - d.hx) * (this.pos.z - d.hz) - (d.tip.y - d.hz) * (this.pos.x - d.hx)) : 0]);
    // you: it goes round you, not through where you're standing
    const p = G.player;
    if (p.zone && this.zone && p.zone === this.zone && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 6 && Math.hypot(p.pos.x - gx, p.pos.z - gz) > 1.2) pts.push([p.pos.x / SS, p.pos.z / SS, 0.75 / SS, 1.3 / SS, 40, 4]);
    if (!pts.length && !shut.length && !leaves.length) return null;
    for (const q of pts) { q[2] *= q[2]; q[3] *= q[3]; }
    const boxes = shut.map((d) => d.axis === 'x' ? [d.a0 / SS, (d.c - 0.25) / SS, d.a1 / SS, (d.c + 0.25) / SS] : [(d.c - 0.25) / SS, d.a0 / SS, (d.c + 0.25) / SS, d.a1 / SS]);
    // (only when it's right up against a leaf already: along it on its own side is the way out, only not through it)
    const LR = 0.32 / SS, ox = this.pos.x / SS, oz = this.pos.z / SS, OUT = 0.5 / SS;
    return (sx, sz) => {
      for (const b of boxes) if (sx >= b[0] && sx <= b[2] && sz >= b[1] && sz <= b[3]) return 1e6;
      const cx = sx + 0.5, cz = sz + 0.5;
      for (const l of leaves) { const vx = l[2] - l[0], vz = l[3] - l[1], t = Math.max(0, Math.min(1, ((cx - l[0]) * vx + (cz - l[1]) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(cx - l[0] - vx * t, cz - l[1] - vz * t) < LR) { if (l[4] && Math.hypot(cx - ox, cz - oz) < OUT && Math.sign(vx * (cz - l[1]) - vz * (cx - l[0])) === l[4]) continue; return 1e6; } }
      let c = 0; for (const q of pts) { const dx = sx - q[0], dz = sz - q[1], d2 = dx * dx + dz * dz; if (d2 < q[2]) c += q[4]; else if (d2 < q[3]) c += q[5] * (1 - d2 / q[3]); } return c;
    };
  }
  markDanger() {
    if (!this.qAim) return;
    const a = this.aimPoint(this.qAim), D = (this.marks || []).filter((m) => m.kind === 'danger');
    if (D.length >= MAX_DANGER) this.dropMark(D[0]);
    this.newMark('danger', a.x, a.z, { y: a.y });
    this.path = null;
    this.say(this.tense > 0.4 ? 'markedDangerQuiet' : 'markedDanger', { now: true });
  }
  // a mark you took away: a job's mark ends the job, a danger mark is forgotten
  removeMark(m) {
    if (!m) return;
    if (m === this.jobMark) { this.dropMark(m); this.setMode('follow'); this.say('follow', { now: true }); }
    else { this.dropMark(m); this.path = null; this.say('markCleared', { now: true }); }
    this.setSnap(null);
  }
  setSnap(m) {
    if (this.snapMark === m) return;
    if (this.snapMark && this.snapMark.el) this.snapMark.el.classList.remove('snap');
    this.snapMark = m;
    if (m && m.el) m.el.classList.add('snap');
    document.body.classList.toggle('markSnap', !!m);
  }
  clearMark() {
    if (!this.qAim || !this.marks || !this.marks.length) return;
    const a = this.aimPoint(this.qAim), e = this.qAim.e, f = this.qAim.f;
    // the mark nearest the line you're looking along
    let best = null, bd = 2.2;
    for (const m of this.marks) {
      const vx = m.x - e.x, vz = m.z - e.z, t = Math.max(0, vx * f.x + vz * f.z), d = Math.hypot(vx - f.x * t, vz - f.z * t);
      const dd = Math.min(d, Math.hypot(m.x - a.x, m.z - a.z));
      if (dd < bd) { bd = dd; best = m; }
    }
    if (!best) return;
    if (best === this.jobMark) { this.dropMark(best); this.setMode('follow'); this.say('follow', { now: true }); }
    else { this.dropMark(best); this.path = null; this.say('markCleared', { now: true }); }
  }
  // Watch: from a spot where it can see the place (not on top of it), facing it, until you say otherwise
  startWatch() {
    const p = G.player, pz = p.zone;
    if (!this.qAim) return;
    if (!this.onFloor || !pz || pz.kind !== 'floor' || pz.level !== this.level) {
      if (this.onLandingOf(pz)) { this.later('watch'); return; }
      this.say('checkFar', { now: true }); return;
    }
    const a = this.aimPoint(this.qAim), g = this.zone.floor.grid, e = this.qAim.e, f = this.qAim.f, fy = this.zone.floor.y;
    const m = this.mem;
    if (m && m.kind === 'seen' && m.level === this.level && G.t - m.t < 40 && Math.hypot(m.x - a.x, m.z - a.z) < 6) { this.say('refuse', { now: true }); return; }
    // back along your line of sight from the place, 3 to 6 m off it, somewhere it can stand and walk to
    let spot = null;
    const bx = e.x - a.x, bz = e.z - a.z, bl = Math.hypot(bx, bz) || 1;
    for (let k = Math.min(bl - 0.5, 4.5); k > 1; k -= 0.5) {
      const w = g.nearestWalkable(a.x + bx / bl * k, a.z + bz / bl * k, 1.0); if (!w) continue;
      const wx = (w[0] + 0.5) * SS, wz = (w[1] + 0.5) * SS;
      if (g.losBlocked(wx, 1.3, wz, a.x, a.y - fy, a.z)) continue;
      if (this.inDanger(wx, wz, 2.5)) continue;
      if (this.map.knows(this.level, wx, wz) && !this.kg.findPath(this.pos.x, this.pos.z, wx, wz, 25000)) continue;
      spot = { x: wx, z: wz }; break;
    }
    if (!spot) { const w = g.nearestWalkable(e.x, e.z, 1.5); if (w) spot = { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS }; }
    if (!spot) { this.say('noWay', { now: true }); return; }
    this.setMode('watch'); this.goal = spot; this.watchAt = { x: a.x, y: a.y, z: a.z }; this.at = false;
    this.setJobMark('watch', a.x, a.z); this.jobMark.y = a.y;
    this.say('watch', { now: true });
  }
  doWatch(dt) {
    if (!this.onFloor) { this.setMode('follow'); return this.idle(dt, false); }
    if (!this.at) return this.pathTo(this.goal.x, this.goal.z, dt, { stop: 0.4, run: this.tense < 0.3 && Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) > 4, onArrive: (ok) => { this.at = true; } });
    return { mx: 0, mz: 0, crouch: this.tense > 0.5, run: false };
  }
  // You go first: a few steps ahead the way you're heading, opening doors and looking round corners before you get there
  startLead() {
    // on the stairs, or in the stair doorway looking out onto them: the next flight first (clydestairs.js)
    if (stairLeadWanted(this)) return startStairLead(this);
    if (!this.onFloor) { this.say('checkFar', { now: true }); return; }
    // something it saw or heard up ahead lately: it says so, and it doesn't
    const p = G.player, h = this.tagHead || { x: p.fwd.x, z: p.fwd.z };
    const m = this.mem;
    if (m && m.level === this.level && G.t - m.t < 30) {
      const ax = m.x - p.pos.x, az = m.z - p.pos.z, ahead = ax * h.x + az * h.z;
      if (ahead > 0 && Math.hypot(ax, az) < 16) { this.say(m.kind === 'seen' ? 'leadNoSeen' : 'leadNoHeard', { now: true }); return; }
    }
    this.setMode('lead'); this.leadT = 0; this.say('lead', { now: true });
  }
  doLead(dt) {
    const p = this.you(), pz = p.zone;
    if (!this.onFloor) { this.setMode('follow'); return this.idle(dt, false); }
    if (!pz || pz.kind !== 'floor' || pz.level !== this.level) { this.leadLost = (this.leadLost || 0) + dt; if (this.leadLost > 1.5) { this.leadLost = 0; this.setMode('follow'); } return this.idle(dt, false); }
    this.leadLost = 0;
    const g = this.kg;
    // which way you're going: where you've been walking, or failing that where you're looking
    const v = Math.hypot(p.vel.x, p.vel.y);
    if (v > 0.6) { const hx = p.vel.x / v, hz = p.vel.y / v; this.leadHead = { x: hx, z: hz }; }
    if (!this.leadHead) this.leadHead = { x: p.fwd.x / (Math.hypot(p.fwd.x, p.fwd.z) || 1), z: p.fwd.z / (Math.hypot(p.fwd.x, p.fwd.z) || 1) };
    this.leadT -= dt;
    if (this.leadT <= 0 || !this.leadGoal) {
      this.leadT = 0.9;
      // the furthest point 3 to 6 m ahead of you it can see you from and get to, not through a wall
      let goal = null;
      for (let k = 6; k >= 3; k -= 0.5) {
        const w = g.nearestWalkable(p.pos.x + this.leadHead.x * k, p.pos.z + this.leadHead.z * k, 0.8); if (!w) continue;
        const wx = (w[0] + 0.5) * SS, wz = (w[1] + 0.5) * SS;
        if (!g.walkLine(p.pos.x, p.pos.z, wx, wz) && !g.findPath(p.pos.x, p.pos.z, wx, wz, 6000)) continue;
        if (this.inDanger(wx, wz, 3)) { if (!this.balkSaid || G.t - this.balkSaid > 12) { this.balkSaid = G.t; this.say('leadBalk'); } goal = null; break; }
        goal = { x: wx, z: wz }; break;
      }
      if (goal && (!this.leadGoal || Math.hypot(goal.x - this.leadGoal.x, goal.z - this.leadGoal.z) > 0.8)) { this.leadGoal = goal; this.path = null; }
      if (!goal) this.leadGoal = null;
    }
    // something it has just seen or heard ahead: it stops leading and comes back beside you
    if (this.mem && G.t - this.mem.t < 3 && this.mem.level === this.level) { this.say(this.mem.kind === 'seen' ? 'leadNoSeen' : 'leadNoHeard'); this.setMode('follow'); return this.idle(dt, true); }
    if (!this.leadGoal) return this.idle(dt, false);
    const d = Math.hypot(this.leadGoal.x - this.pos.x, this.leadGoal.z - this.pos.z);
    if (d < 0.6) { this.leadLook = (this.leadLook || 0) + dt; return { mx: 0, mz: 0, crouch: this.tense > 0.4, run: false }; }
    this.leadLook = 0;
    return this.pathTo(this.leadGoal.x, this.leadGoal.z, dt, { stop: 0.5, run: d > 4 && this.tense < 0.3, crouch: this.tense > 0.5 });
  }
  updateMarks(dt) {
    const M = this.marks; if (!M || !M.length) { this.setSnap(null); return; }
    // a danger mark lasts a minute and a half; a job's mark goes with the job
    for (const m of [...M]) {
      if ((m.kind === 'danger' || m.plain) && G.t - m.t > DANGER_SECS) this.dropMark(m);
      else if (m === this.jobMark && this.mode !== m.mode) this.dropMark(m);
    }
    const cam = G.cam, p = G.player; if (!cam || !p) { this.setSnap(null); return; }
    const W = view.w, H = view.h, pl = p.zone ? p.zone.level : null;
    // the crosshair snaps onto a mark it's close to on screen (the nearest, within a small circle round the middle)
    const ui = parseFloat(document.documentElement.style.getPropertyValue('--ui')) || 1, R = 30 * ui;
    let snap = null, sd = R;
    for (const m of this.marks) {
      if (!m.el) continue;
      tv.set(m.x, m.y, m.z).project(cam);
      const behind = tv.z > 1 || m.level !== pl;
      if (behind) { m.el.style.display = 'none'; continue; }
      m.el.style.display = '';
      const sx = (tv.x + 1) / 2 * W, sy = (1 - tv.y) / 2 * H;
      m.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      // the icon's middle sits a little above the element's (the distance is under it)
      const dc = Math.hypot(sx - W / 2, sy - 7 * ui - H / 2);
      if (dc < sd && !this.wheelOpen && G.state === 'play') { sd = dc; snap = m; }
      const d = Math.hypot(m.x - p.pos.x, m.z - p.pos.z);
      m.txt.textContent = Math.round(d * 3.281) + ' ft';
      // faint through walls
      m.occT = (m.occT || 0) - dt;
      if (m.occT <= 0) {
        m.occT = 0.25; const e = p.eyePos(tv2); const dx = m.x - e.x, dy = m.y - e.y, dz = m.z - e.z, l = Math.hypot(dx, dy, dz) || 1;
        const hit = G.world.raycast(e, tv.set(dx / l, dy / l, dz / l), l); m.el.classList.toggle('hid', !!(hit && hit.t < l - 0.4));
      }
    }
    this.setSnap(snap);
  }
  checkTarget(aim = null) {
    const p = G.player, e = aim ? aim.e : p.eyePos(new THREE.Vector3()), f = aim ? aim.f : p.fwd;
    const hit = G.world.raycast(e, f, 40);
    const t = hit ? hit.t : 40;
    if (t < 2.2) return null;
    const g = this.zone.floor.grid, fl = Math.hypot(f.x, f.z) || 1;
    let door = null, bestA = 0.12;
    for (const d of this.doors()) {
      const vx = d.mid.x - e.x, vz = d.mid.z - e.z, dist = Math.hypot(vx, vz);
      if (dist < 1.2 || dist > t * Math.hypot(f.x, f.z) / fl + 1.5) continue;
      const a = Math.acos(clamp((vx * f.x + vz * f.z) / (dist * fl), -1, 1));
      if (a < bestA) { bestA = a; door = d; }
    }
    if (door) {
      // just this side of it, as you'd stand to try it
      const vx = e.x - door.mid.x, vz = e.z - door.mid.z, l = Math.hypot(vx, vz) || 1;
      const w = g.nearestWalkable(door.mid.x + vx / l * 0.9, door.mid.z + vz / l * 0.9, 1.2);
      if (w) return { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS, door };
    }
    // the far end of your view, coming back along it until it's somewhere to stand (a view out of a window
    // runs on outside the building)
    for (let k = t - 0.6; k > 1.5; k -= 0.8) {
      const w = g.nearestWalkable(e.x + f.x * k, e.z + f.z * k, 1.2);
      if (!w) continue;
      const wx = (w[0] + 0.5) * SS, wz = (w[1] + 0.5) * SS;
      // somewhere you can see, that it can actually walk to (not behind a glass wall or a counter)
      if (!g.losBlocked(e.x, e.y - this.zone.floor.y, e.z, wx, 1.2, wz) && (!this.map.knows(this.level, wx, wz) || this.kg.findPath(this.pos.x, this.pos.z, wx, wz, 25000))) return { x: wx, z: wz, door: null, hx: e.x + f.x * t, hz: e.z + f.z * t };
    }
    return null;
  }
  doCheck(dt) {
    const p = this.you();
    if (!this.onFloor) { this.setMode('follow'); return this.idle(dt, false); }
    // a look it chose itself: dropped the moment you walk off without it
    // looking round on its own: you heading off (well away, or out of the floor into the stairs) ends it, and it comes
    const pzz = p.zone, leaving = !pzz || pzz.kind !== 'floor' || pzz.level !== this.level || this.gateBetween(p.pos);
    // (and so does you walking off, a beat after you set out: he used to finish his look first, stood there for three seconds
    // while you went off across the room, till you were 11 m away)
    const ox = p.pos.x - this.pos.x, oz = p.pos.z - this.pos.z, od = Math.hypot(ox, oz);
    const u = this.u, gone = u && u.how !== 'guess' && G.t - u.t > 1.2 && Math.hypot(u.vx, u.vz) > 0.5; // (out of his sight and hearing, and walking when he last had you)
    const off = od > 3 && (gone || (p.speed > 0.8 && (ox * p.vel.x + oz * p.vel.y) / od > (od > 4.5 ? -0.5 : 0.3)));
    this.offT = off ? (this.offT || 0) + dt : Math.max(0, (this.offT || 0) - dt);
    if (!this.offT) this.offBeat = 0.4 + Math.random() * 0.5;
    if (this.auto && this.saw !== 'item' && (leaving || od > 11 || this.offT > this.offBeat)) { this.offT = 0; this.lookSweep = 0; this.auto = false; this.saw = null; this.setMode('follow'); return this.idle(dt, false); }
    if (this.mode === 'check') {
      if (this.saw === 'thing') { this.mode = 'return'; this.path = null; }
      else if (!this.at) {
        const cf = this.careful;
        // no way he knows of to the very spot (tucked in behind something, say): having it in plain sight from close by is a
        // look at it, and he doesn't go all over the floor for a way there. (He'd be gone for a minute.)
        if (this.edgeAt && !this.goalDoor && this.blindT > 2 && (this.speed < 0.6 || this.map.knows(this.level, this.goal.x, this.goal.z))) {
          const h = this.headPos(tv), F = this.zone.floor;
          if (Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 5 && !F.grid.losBlocked(h.x, h.y - F.y, h.z, this.goal.x, 1.2, this.goal.z)) { this.edgeAt = null; this.path = null; this.blindT = 0; this.at = true; this.lookT = 0; return { mx: 0, mz: 0, crouch: cf, run: false }; }
        }
        if (this.edgeAt && (this.blindT || 0) > 20) { this.edgeAt = null; this.path = null; this.blindT = 0; this.mode = 'return'; this.at = false; this.noWay = true; return { mx: 0, mz: 0, crouch: cf, run: false }; }
        return this.pathTo(this.goal.x, this.goal.z, dt, { stop: cf ? 2.0 : 0.5, crouch: cf, run: !cf && this.tense < 0.4 && Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) > 3, onArrive: (ok) => {
          if (ok === false) { this.mode = 'return'; this.at = false; this.noWay = true; return; }
          // uneasy: it looks from where it is, from the doorway, and doesn't go in
          if (cf) {
            const d = this.goalDoor || this.doorAt(this.goal.x, this.goal.z, 1.2) || this.doorAt(this.pos.x, this.pos.z, 1.2);
            if (d && !d.isOpen && d.lock) { this.foundLocked(d); return; }
            if (d && !d.isOpen) { G.noiseSrc = 'partner'; d.open(this.pos.x, this.pos.z, 0.6, true); G.noiseSrc = null; }
            this.say('peek'); this.at = true; this.lookT = 0; return;
          }
          // a shut door where it was sent: it tries it, as you would
          const d = this.goalDoor || this.doorAt(this.goal.x, this.goal.z, 1.7);
          if (d && !d.isOpen && !this.triedDoor) {
            this.triedDoor = d; (this.triedDoors = this.triedDoors || new Set()).add(d);
            if (d.lock) { this.foundLocked(d); return; }
            G.noiseSrc = 'partner'; d.open(this.pos.x, this.pos.z, 1, this.tense > 0.5); G.noiseSrc = null;
            // and goes through to look in
            const dx = d.mid.x - this.pos.x, dz = d.mid.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
            const w = this.kg.nearestWalkable(d.mid.x + dx / l * 2.2, d.mid.z + dz / l * 2.2, 1.2);
            if (w) { this.goal = { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS }; this.path = null; return; }
          }
          this.at = true; this.lookT = 0;
        } });
      } else {
        // there: a slow look round, then it calls out what it found from where it stands
        this.lookT += dt;
        this.lookSweep = Math.sin(this.lookT * 1.3) * 0.85; // (a look round with its head, the body only a little)
        if (this.lookT > 3.2 || (this.auto && this.offT > this.offBeat)) { // (found something, and you're off: he calls it out now and comes)
          this.lookSweep = 0;
          if (this.saw === 'item') this.say(this.itemThere() ? 'item' : 'itemGone', { now: true });
          else if (!this.auto || Math.random() < 0.3) this.say(this.auto ? 'clearAuto' : 'clear', { now: true });
          this.endCheck();
        }
        return { mx: 0, mz: 0, crouch: false, run: false };
      }
    }
    // coming back to you, then telling you
    const urgent = this.saw === 'thing';
    const pz = p.zone;
    if (!withYou(this) || !pz || pz.kind !== 'floor' || pz.level !== this.level) { this.saw = null; this.setMode('follow'); return this.idle(dt, false); }
    return this.pathTo(p.pos.x, p.pos.z, dt, {
      run: urgent, stop: 2.2,
      onArrive: () => {
        // its own looks report only when there's something to say, or now and then
        // it only says a place was clear if it got there and looked
        if (this.noWay) { if (!this.auto) this.say('noWay'); }
        else if (!urgent && (this.saw === 'item' || !this.auto || Math.random() < 0.3)) this.say(this.saw === 'item' ? (this.itemThere() ? 'item' : 'itemGone') : this.auto ? 'clearAuto' : 'clear');
        this.noWay = false;
        this.saw = null; this.auto = false; this.searchCool = 5 + Math.random() * 7; this.scoutRest = G.t + 6 + Math.random() * 6; this.setMode('follow');
      },
    });
  }

  // ================= what it notices =================
  // What it knows about the thing in the building is only what it has seen and heard itself: where its own head
  // is pointed, with nothing in between, and what it can hear from where it stands. Not your screen, not whether
  // you've seen it, not where it really is.
  // turning what it perceives into things it remembers: where you were when it last saw you, a close call it got
  // out of, being chased, walking calmly back through somewhere bad (so it counts for less), you getting caught
  noteEvents() {
    const p = G.player, mo = G.monster, M = this.memory, f = this.onFloor ? this.zone.floor : null;
    if (f && p.zone && p.zone.kind === 'floor' && p.zone.level === this.level) {
      const h = this.headPos(tv), d = Math.hypot(p.pos.x - h.x, p.pos.z - h.z);
      if (d < 30 && !(G.hiding && G.hiding.state === 'in') && !f.grid.losBlocked(h.x, h.y - f.y, h.z, p.pos.x, p.pos.y + 1.5 - f.y, p.pos.z)) { const at = whereYouAre(); this.lastSawP = { level: this.level, x: at.x, z: at.z, t: G.t }; }
    } else if (f && p.zone && p.zone.kind === 'stair' && this.throughStairDoor(p.eyePos(tv2))) { const s = p.zone.stair; this.lastSawP = { level: this.level, x: s.X(18), z: s.Z(20.5), t: G.t }; }
    const enc = mo && (mo.encounter ? mo.encounter + '/' + (mo.mode === 'chase' || mo.mode === 'spot' || mo.mode === 'search') : mo.enc);
    if (this.seeing && mo) {
      const dMe = Math.hypot(mo.pos.x - this.pos.x, mo.pos.z - this.pos.z), dYou = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
      if ((dMe < 2.8 || dYou < 2.8) && !this.closeCall) this.closeCall = { level: this.level, x: mo.pos.x, z: mo.pos.z, t: G.t };
      if ((mo.state === 'hunt' || mo.state === 'kill') && this.chaseEnc !== enc) { this.chaseEnc = enc; M.add({ kind: 'chase', level: this.level, x: mo.pos.x, z: mo.pos.z }); }
    }
    // a close call becomes one it got out of once a few seconds pass with you both still up
    if (this.closeCall && G.t - this.closeCall.t > 5) { if (this.alive && G.state === 'play') M.add({ kind: 'nearMiss', level: this.closeCall.level, x: this.closeCall.x, z: this.closeCall.z }); this.closeCall = null; }
    // calm, back through somewhere bad: it was fine this time
    if (f && this.tense < 0.15) {
      const b = M.badNear(this.level, this.pos.x, this.pos.z, 2.5);
      if (b && (!this.safeAt || G.t - this.safeAt > 45)) { this.safeAt = G.t; M.add({ kind: 'safePass', level: this.level, x: this.pos.x, z: this.pos.z }); }
    }
    // hidden and it came close: if it goes on by, that spot worked
    if (this.hideHere && this.onFloor) {
      if (this.seeing && mo && Math.hypot(mo.pos.x - this.pos.x, mo.pos.z - this.pos.z) < 9) this.hidPassed = { t: G.t, x: this.pos.x, z: this.pos.z, level: this.level };
      if (this.hidPassed && G.t - this.hidPassed.t > 8 && this.alive) { M.add({ kind: 'hidOk', level: this.hidPassed.level, x: this.hidPassed.x, z: this.hidPassed.z }); this.hidPassed = null; }
    } else this.hidPassed = null;
    // you, caught: where, if it was there to know
    if (G.state === 'dead' && this.prevState !== 'dead') {
      if (this.lastSawP && G.t - this.lastSawP.t < 4) M.add({ kind: 'playerCaught', level: this.lastSawP.level, x: p.pos.x, z: p.pos.z });
      this.youDiedAt = { level: p.zone && p.zone.level, x: p.pos.x, z: p.pos.z, t: G.t, saw: !!(this.lastSawP && G.t - this.lastSawP.t < 4) };
    }
    this.prevState = G.state;
  }
  // from the floor, is there a clear line to a point on the landing, through the stair door's window or the open door
  throughStairDoor(pt) {
    const mo = G.monster; if (!this.onFloor || !mo || !mo.brain) return false;
    return mo.brain.lineClear(this.headPos(tv), { where: 'floor', level: this.level }, pt, { where: 'stair', level: this.level }, true);
  }
  perceive() {
    const mo = G.monster, f = this.onFloor ? this.zone.floor : null;
    const same = mo && mo.active && mo.level !== null && mo.level === this.level && f;
    const was = this.seeing; if (was) this.sawTill = G.t; // (the last moment he had it in sight)
    this.seeing = false;
    if (!same) {
      // out on the landing, seen through the stair door: it's at the door, as far as he's concerned
      if (!f || !mo || !mo.active || mo.brain.where !== 'stair' || Math.abs(mo.pos.y - f.y) > 1) return;
      const h = this.headPos(tv), d = Math.hypot(mo.pos.x - h.x, mo.pos.z - h.z), a = Math.abs(angDiff(this.yaw + this.headYaw, Math.atan2(-(mo.pos.x - h.x), -(mo.pos.z - h.z))));
      if (d > 14 || a > 1.3 || !this.throughStairDoor(tv2.set(mo.pos.x, mo.pos.y + 1.7, mo.pos.z))) return;
      this.seeing = true;
      const [sx, sz] = mo.brain.stair.at(17.9, 20.5);
      this.mem = { x: sx, z: sz, t: G.t, kind: 'seen', level: this.level, threat: mo.state === 'hunt' || mo.state === 'kill' ? 1 : d < 5 ? 0.75 : 0.5 };
      this.memory.sighting(this.level, sx, sz, mo.state);
      if (!was) this.onSighting();
      return;
    }
    const h = this.headPos(tv), d = Math.hypot(mo.pos.x - h.x, mo.pos.z - h.z);
    // sight: in front of its cameras (about 150 degrees across), within 24 m, nothing solid between
    const look = this.yaw + this.headYaw;
    const a = Math.abs(angDiff(look, Math.atan2(-(mo.pos.x - h.x), -(mo.pos.z - h.z))));
    // (all of it, or only its head round the edge of a doorway)
    const hd = mo.face || null, leaning = hd && Math.hypot(hd.x - mo.pos.x, hd.z - mo.pos.z) < 2.5;
    if (d < 24 && (a < 1.3 || d < 1.6) && (!f.grid.losBlocked(h.x, h.y - f.y, h.z, mo.pos.x, mo.pos.y + 1.7 - f.y, mo.pos.z) || (leaning && !f.grid.losBlocked(h.x, h.y - f.y, h.z, hd.x, hd.y - f.y, hd.z)))) {
      this.seeing = true;
      // how much of a threat it is, from what it can see: coming for someone, close, or only there
      const threat = mo.state === 'hunt' || mo.state === 'kill' ? 1 : d < 4 ? 0.75 : d < 9 ? 0.5 : 0.35;
      this.mem = { x: mo.pos.x, z: mo.pos.z, t: G.t, kind: 'seen', level: this.level, threat };
      this.memory.sighting(this.level, mo.pos.x, mo.pos.z, mo.state);
      if (!was) this.onSighting();
      else if (G.atWork) this.warnJob(true);
      else if (!this.warnedRun && (mo.state === 'hunt' || mo.state === 'kill')) this.onSighting(true);
      return;
    }
    // (hearing it: clydedanger.js)
  }
  // it has just seen it. Away from you, it turns and runs back to you (another way if that way goes past it) and
  // tells you to run; hiding or told to wait, it stays put and keeps very quiet
  // One warning per encounter, matched to what it's actually doing: "Run!" only when it's coming (hunting, or
  // right on top of you); one quiet line when it's only there, watching; then nothing more for that encounter
  // unless it starts coming
  onSighting(escalate = false) {
    const p = G.player, mo = G.monster, enc = mo && (mo.encounter ? mo.encounter + '/' + (mo.mode === 'chase' || mo.mode === 'spot' || mo.mode === 'search') : mo.enc);
    // (out of his sight for a good while is a new encounter too, though it's still about the same thing it was)
    if (enc !== this.warnEnc || G.t - (this.sawTill ?? -99) > 25) { this.warnEnc = enc; this.warnedCalm = false; this.warnedRun = false; }
    if (G.atWork) { this.warnJob(true); return; }
    const dMo = mo ? Math.hypot(mo.pos.x - this.pos.x, mo.pos.z - this.pos.z) : 99;
    const dPMo = mo ? Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z) : 99;
    // coming for someone, or right on top of one of you; or it has gone on ahead alone and the thing is there in
    // front of it: then it runs. Otherwise it's only there, and so is the warning
    const dP0 = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const coming = !!mo && (mo.state === 'hunt' || mo.state === 'kill' || dMo < 3 || dPMo < 3 || (dP0 > 5 && dMo < 15 && this.mode !== 'hide' && this.mode !== 'wait'));
    const quiet = (k) => { if (!this.warnedCalm && (!this.lastCalm || G.t - this.lastCalm > 20)) { this.warnedCalm = true; this.lastCalm = G.t; this.say(k, { now: true }); } };
    if (this.mode === 'hide' || this.hideHere) { quiet('spottedNear'); return; }
    // watching a spot you marked and it's there: that's what it was watching for
    if (this.mode === 'watch' && this.watchAt && mo && Math.hypot(mo.pos.x - this.watchAt.x, mo.pos.z - this.watchAt.z) < 7 && !coming) { quiet('watchSaw'); return; }
    if (this.mode === 'wait' && !coming) { quiet('spottedNear'); return; }
    if (this.mode === 'seek') this.resumeSeek = this.seekTo;
    if (coming) {
      this.endCheckQuiet();
      this.fleeUrgent = true;
      if (mo.state === 'hunt' || mo.state === 'kill') { this.danger.chaseT = G.t; this.danger.start(null); return; } // (it's after one of you: he looks after himself, his own way)
      if (this.mode !== 'flee') { this.setMode('flee'); this.fleeT = 0; this.fleeGoal = null; }
      if (!this.warnedRun) { this.warnedRun = true; this.say('spotted', { now: true }); }
      return;
    }
    if (escalate) return;
    // only there, watching. Away from you, it comes back to you; beside you, it stays put with you
    const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (dP > 5 || this.mode === 'check' || this.mode === 'return') {
      this.endCheckQuiet();
      this.fleeUrgent = false; this.setMode('flee'); this.fleeT = 0; this.fleeGoal = null;
      quiet('seenAway');
    } else quiet('spottedNear');
  }
  // you're at a job with your back to the room, and he has seen it, or heard it: he says so, loud enough. Again if it's still
  // there and nearer, or it's a while later. (Only ever from what he sees and hears himself: perceive)
  warnJob(seen) {
    const mo = G.monster, p = G.player, J = this.jobWarn && this.jobWarn.at === G.atWork ? this.jobWarn : (this.jobWarn = { at: G.atWork, n: 0, t: -99, d: 99, heard: -99 }), d = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
    if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > 16) return;
    if (!seen) { if (G.t - J.t > 8 && G.t - J.heard > 14) { J.heard = G.t; this.say('jobHeard', { now: true }); } return; }
    if (!J.n || (G.t - J.t > 3.2 && (d < J.d - 1.2 || G.t - J.t > 9))) { J.n++; J.t = G.t; J.d = d; this.say(J.n > 1 || d < 4 ? 'jobClose' : 'jobSeen', { now: true }); }
  }
  onHeard() {
    if (G.atWork) { this.warnJob(false); return; }
    if (this.seeing || (this.heardAt && G.t - this.heardAt < 7)) return;
    this.heardAt = G.t;
    const m = this.mem;
    // it stops to listen, and looks that way
    if (this.mode === 'follow' || this.mode === 'check' || this.mode === 'return') this.pauseT = 0.8 + Math.random() * 0.6;
    // a look of its own heading that way: it backs out of it
    if (this.mode === 'check' && this.goal && Math.hypot(this.goal.x - m.x, this.goal.z - m.z) < 7) {
      if (this.auto) { this.say('backOut', { now: true }); this.endCheck(); return; }
      if (!this.careful) { this.say('backOut', { now: true }); this.mode = 'return'; this.path = null; return; }
    }
    if (this.mode === 'watch' && this.watchAt && m && Math.hypot(m.x - this.watchAt.x, m.z - this.watchAt.z) < 7) { this.heardSaidT = G.t; this.say('watchHeard'); return; }
    if (!this.heardSaidT || G.t - this.heardSaidT > 35) { this.heardSaidT = G.t; this.say(Math.random() < 0.5 ? 'suspicious' : 'heard'); }
  }
  endCheckQuiet() { this.at = false; this.saw = null; this.auto = false; this.triedDoor = null; this.goalDoor = null; this.lookSweep = 0; this.path = null; }
  // running from what it saw: to you, unless the way to you goes past it; then away from it first
  doFlee(dt) {
    if (this.danger.on) return this.danger.escape(dt);
    const p = this.you(), f = this.onFloor ? this.zone.floor : null;
    this.fleeT += dt;
    if (!f) { this.setMode('follow'); return this.idle(dt, false); }
    const g = this.kg, m = this.mem, dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const unsafe = (path) => { if (!path || !m) return false; for (let i = 1; i < path.length; i++) { const q = path[i]; if (Math.hypot(q[0] - this.pos.x, q[1] - this.pos.z) > 1.0 && Math.hypot(q[0] - m.x, q[1] - m.z) < 3) return true; } return false; };
    this.fleePlanT = (this.fleePlanT || 0) - dt;
    if (!this.fleeGoal || this.fleePlanT <= 0) {
      this.fleePlanT = 1.0;
      const pz = p.zone, toYou = pz && pz.kind === 'floor' && pz.level === this.level ? g.findPath(this.pos.x, this.pos.z, p.pos.x, p.pos.z, 20000) : null;
      if (toYou && !unsafe(toYou)) this.fleeGoal = { you: true };
      else if (!this.fleeGoal || this.fleeGoal.you) {
        // away from it, the best of a few directions that doesn't go past it
        const ax = this.pos.x - (m ? m.x : this.pos.x), az = this.pos.z - (m ? m.z : this.pos.z), a0 = Math.atan2(az, ax);
        let best = null;
        for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
          const w = g.nearestWalkable(this.pos.x + Math.cos(a0 + da) * 9, this.pos.z + Math.sin(a0 + da) * 9, 3); if (!w) continue;
          const x = (w[0] + 0.5) * SS, z = (w[1] + 0.5) * SS, pa = g.findPath(this.pos.x, this.pos.z, x, z, 15000);
          if (pa && !unsafe(pa)) { best = { x, z }; break; }
        }
        this.fleeGoal = best || { you: true };
        this.path = null;
      }
    }
    const seenAgo = m ? G.t - m.t : 99;
    // safe again: near you, or well away from it and not seeing it for a while
    if (this.fleeT > 2 && seenAgo > 2.5 && (dP < 3 || (m && Math.hypot(this.pos.x - m.x, this.pos.z - m.z) > 13))) {
      if (this.resumeSeek) { const r = this.resumeSeek; this.resumeSeek = null; this.startSeek(r, null); return this.idle(dt, false); }
      this.setMode('follow'); this.closeUntil = G.t + 25; return this.idle(dt, false);
    }
    if (this.fleeT > 14) { if (this.resumeSeek) { const r = this.resumeSeek; this.resumeSeek = null; this.startSeek(r, null); return this.idle(dt, false); } this.setMode('follow'); return this.idle(dt, false); }
    if (this.fleeGoal.you) {
      if (dP < 2.2) return this.hold(dt, false);
      return this.pathTo(p.pos.x, p.pos.z, dt, { run: !!this.fleeUrgent, stop: 2.0 });
    }
    return this.pathTo(this.fleeGoal.x, this.fleeGoal.z, dt, { run: !!this.fleeUrgent, stop: 0.8, onArrive: () => { this.fleeGoal = { you: true }; this.path = null; } });
  }
  sense(dt) {
    this.danger.think(dt);
    const mo = G.monster, p = G.player;
    const same = mo && mo.active && mo.level !== null && mo.level === this.level && this.onFloor;
    // how scared it is: from what it has seen and heard, nothing else
    const m = this.mem, ago = m ? G.t - m.t : 99;
    // matched to the danger it has actually perceived: wary when it's only there, scared when it's coming
    const th = m && m.threat !== undefined ? m.threat : 0.5;
    const tense = this.seeing ? th : m && m.kind === 'seen' && ago < 10 ? th * 0.8 : m && ago < 6 ? th * 0.8 : 0;
    this.tense = damp(this.tense, tense, tense > this.tense ? 3 : 0.4, dt);
    this.senseT = (this.senseT || 0) - dt;
    if (this.senseT > 0) return;
    this.senseT = 0.15;
    noticeYou(this);
    this.perceive();
    this.noteEvents();
    const f = this.onFloor ? this.zone.floor : null;
    const h = this.headPos(tv);
    // in a room it's checking: something you'd want?
    if (f && this.mode === 'check') {
      if (!this.saw) {
        for (const it of G.interact.items) {
          if (!it.isPickup || (it.enabled && !it.enabled()) || it.level !== this.level || this.pointed.has(it)) continue;
          const q = it.pos;
          if (Math.hypot(q.x - h.x, q.z - h.z) < 6 && !f.grid.losBlocked(h.x, h.y - f.y, h.z, q.x, q.y + 0.05 - f.y, q.z)) { this.saw = 'item'; this.sawItem = it; this.pointed.add(it); break; }
        }
      }
    }
    // it can see it behind you and you're looking the other way
    this.behindT -= 0.15;
    if (same && this.seeing && this.behindT <= 0 && f) {
      const dm = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
      const toM = tv2.set(mo.pos.x - p.pos.x, 0, mo.pos.z - p.pos.z).normalize();
      const fw = Math.hypot(p.fwd.x, p.fwd.z) || 1;
      const facing = (toM.x * p.fwd.x + toM.z * p.fwd.z) / fw;
      if (dm < 9 && facing < -0.4 && this.mode !== 'flee') { this.say('behind', { now: true }); this.behindT = 30; }
    }
    // a friend, not a dog: it notices what you do. You picked something up
    const n = G.invOrder ? G.invOrder.length : 0;
    if (this.invN !== undefined && n > this.invN && this.tense < 0.5 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 9 && !(this.talk.near && this.talk.found(G.invOrder[n - 1]))) this.say('goodFind');
    this.invN = n;
    // you tried a door and it was locked
    this.hintT = (this.hintT || 0) - 0.15;
    if (f && this.hintT <= 0 && this.tense < 0.5) for (const d of this.doors()) {
      if (d.jiggle > 0.1 && d !== this.triedDoor && Math.hypot(d.mid.x - p.pos.x, d.mid.z - p.pos.z) < 2) { (this.triedDoors = this.triedDoors || new Set()).add(d); if (d.lock) (this.lockedDoors = this.lockedDoors || new Set()).add(d); this.sayLocked(d); this.hintT = 45; break; }
    }
    // a map on the wall: you've looked at one, and the first time he's there with you he says so
    const bd = this.boardNear(2.6, true);
    if (bd) {
      if (!G.flag('seenMap')) G.setFlag('seenMap');
      if (!G.flag('clydeMap') && this.tense < 0.4 && !this.cur && !this.talkQ.length && this.zone && this.zone.kind === 'floor' && this.zone.level === p.zone.level && Math.hypot(bd.x - this.pos.x, bd.z - this.pos.z) < 6) { G.setFlag('clydeMap'); this.say('board'); }
    }
    if (p.zone && p.zone.kind === 'floor') { if (this.trodL !== p.zone.level) { this.trodL = p.zone.level; this.trod = new Set(); } this.trod.add(Math.floor(p.pos.x / 4) + ',' + Math.floor(p.pos.z / 4)); }
    // it was close and now it's gone
    if (this.tense > 0.7) this.wasScared = true;
    else if (this.wasScared && this.tense < 0.2) { this.wasScared = false; this.say('relief'); }
    // apart and back together
    // apart: a storey or more between you, or well away from each other. (Just the stair door between, you on the
    // floor and it on the landing a few steps off, isn't apart: it counted as apart, and after 12 s of that it
    // said "Where'd you go?" with you just outside the door)
    const pz = p.zone, dXZ = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const apart = !withYou(this) || dXZ > 22;
    this.apartT = apart && this.mode !== 'wait' && this.mode !== 'hide' ? (this.apartT || 0) + 0.15 : 0;
    if (this.apartT > 9 && !this.apartSaid && this.tense < 0.4) { this.apartSaid = true; this.say('separated'); }
    if (this.apartSaid && !apart && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 5 && this.tense < 0.4) { this.apartSaid = false; this.sayReunion(); }
    // a very long time on one floor with nothing new found, done or opened: only that you're going round, never where or what
    if (p.zone && p.zone.kind === 'floor') {
      const got = Object.keys(G.flags || {}).length + n * 100;
      if (this.floorL !== p.zone.level || got !== this.gotN) { this.floorL = p.zone.level; this.gotN = got; this.floorT = 0; this.suggested = false; }
      this.floorT += 0.15;
      if (this.floorT > 480 && !this.suggested && this.tense < 0.3 && !this.cur) { this.suggested = true; this.say('suggest'); }
    }
    // proactive: it brings things up on its own, never when the thing in the building is close (then it keeps
    // quiet, and whispers if it has to speak)
    this.proT = (this.proT ?? 20) - 0.15;
    const calm = this.tense < 0.3 && !this.cur && !this.talkQ.length;
    if (calm && p.zone) {
      // somewhere new
      const key = p.zone.kind === 'floor' ? 'f' + p.zone.level : p.zone.kind;
      this.been = this.been || new Set();
      // (only about where it is too: it says nothing about a floor it hasn't reached yet)
      const withYou = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z, p.pos.y - this.pos.y) < 6 && this.zone && this.zone.kind === p.zone.kind && Math.abs(this.pos.y - p.pos.y) < 1.5;
      if (withYou && !this.been.has(key) && this.proT < 15) { this.been.add(key); if (p.zone.kind === 'floor' && this.been.size > 2) { this.say('newFloor'); this.proT = 25; } else if (p.zone.kind === 'stair') { this.say('stairs'); this.proT = 25; } }
      // you're out of breath
      // (next to you it's about your breath; "slow down" is only for when it really is coming after you and dropping back)
      if (p.stamina !== undefined && p.stamina < 0.15 && this.proT < 10) {
        const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        if (withYou && d < 5) { this.say('breath'); this.proT = 40; }
        else if (this.mode === 'follow' && d > 5 && d < 16 && this.speed > 1.5 && p.speed > 2.6 && this.zone && this.zone.kind === p.zone.kind && Math.abs(this.pos.y - p.pos.y) < 1.5) { this.say('slowUp'); this.proT = 40; }
      }
    }
    this.talk.think(); // and what he has to say for himself (clydetalk.js)
    // you've stood still a long while
    this.stillSaidT -= 0.15;
    if (p.stillT > 75 && this.stillSaidT <= 0 && this.tense < 0.3 && !this.cur) { this.say('still'); this.stillSaidT = 200; }
  }
  // Where it looks comes from what it's interested in, never from where you're looking: what it saw or heard,
  // you when it talks to you or when you keep looking at it (a beat late, the way a person notices), now and then
  // the thing you've been looking at for a while, where it's walking, and little glances round a room.
  updateLook(dt) {
    const p = G.player, h = this.headPos(tv2);
    let want = null, pitch = 0, strong = false, ride = null;
    const at = (x, y, z) => { want = Math.atan2(-(x - h.x), -(z - h.z)); pitch = clamp(Math.atan2(y - h.y, Math.hypot(x - h.x, z - h.z)), -0.5, 0.4); };
    // are you looking at it: your view on it, close enough, nothing between
    const e = p.eyePos(tv), dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, dl = Math.hypot(dx, dy, dz) || 1;
    const staring = dl < 7 && this.mode !== 'lead' && Math.hypot(p.vel.x, p.vel.y) < 1.2 && (dx * p.fwd.x + dy * p.fwd.y + dz * p.fwd.z) / dl > 0.975 && this.seenByPlayer();
    if (staring) { if (!this.stareT) this.stareDelay = 0.5 + Math.random() * 0.7; this.stareT = (this.stareT || 0) + dt; this.unstareT = 0; }
    else { this.unstareT = (this.unstareT || 0) + dt; if (this.unstareT > 0.6) { this.stareT = 0; this.gagDone = false; } }
    // what you've been looking at a while (not it)
    this.gazeS = (this.gazeS || 0) - dt;
    if (this.gazeS <= 0) {
      this.gazeS = 0.25;
      const hit = G.world.raycast(e, p.fwd, 12), t = hit ? hit.t : 12, gx = e.x + p.fwd.x * t, gy = e.y + p.fwd.y * t, gz = e.z + p.fwd.z * t;
      if (this.gazeP && Math.hypot(gx - this.gazeP.x, gz - this.gazeP.z) < 0.8 && !staring) this.gazeStill = (this.gazeStill || 0) + 0.25; else this.gazeStill = 0;
      this.gazeP = { x: gx, y: gy, z: gz };
      if (this.gazeStill > 2.2 && !this.shareT && (!this.shareCool || G.t > this.shareCool) && Math.random() < 0.5 && Math.hypot(gx - h.x, gz - h.z) > 1.5) { this.shareT = 2.4 + Math.random(); this.shareDelay = 0.5 + Math.random() * 0.5; this.shareP = { ...this.gazeP }; this.shareCool = G.t + 14; }
    }
    if (this.shareT > 0) { if (this.shareDelay > 0) this.shareDelay -= dt; else this.shareT -= dt; }
    // a bit of business while you stare at it: a head tilt, a look behind itself, or a word
    // Up close and held: it looks back (above), then a gesture at about two and a half seconds (a head tilt or a
    // glance over its shoulder), then, if you're still staring at four to six seconds, it says something. Every
    // close, held stare gets this; from further off it only looks back
    if (staring && dl < 4.5) {
      if (!this.gagDone && this.stareT > 2.5) {
        this.gagDone = true; this.gag = Math.random() < 0.55 ? 'tilt' : 'behind'; this.gagT = this.gag === 'behind' ? 1.4 : 1.8;
        this.whatAt = 4 + Math.random() * 2; this.whatDone = false;
      }
      if (this.gagDone && !this.whatDone && this.stareT > (this.whatAt || 5) && !this.cur && (!this.askedWhat || G.t - this.askedWhat > 15)) {
        this.whatDone = true; this.askedWhat = G.t; this.say('what', { now: true });
      }
    }
    if (this.gagT > 0) this.gagT -= dt;
    const m = this.mem, threat = m && m.level === this.level && (this.seeing || G.t - m.t < 3);
    if (this.mode === 'flee') { const v = Math.hypot(this.vel.x, this.vel.y); if (v > 0.3) want = Math.atan2(-this.vel.x, -this.vel.y); if (this.seeing) at(G.monster.pos.x, G.monster.pos.y + 1.7, G.monster.pos.z); strong = true; }
    else if (threat) { at(m.x, h.y, m.z); strong = true; }
    // you're busy with your back to the room: he keeps an eye on it for you, the way in most of all
    else if (G.atWork && this.mode === 'follow' && !this.cur && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 9 && this.watchOver(h)) { const w = this.guard; want = w.yaw + Math.sin(G.t * 0.55) * w.sweep; pitch = 0; strong = true; }
    else if (this.gagT > 0 && this.gag === 'behind') { want = this.yaw + Math.PI * 0.6 * (this.side || 1); pitch = 0; }
    else if (this.cur && dl < 10) { at(e.x, e.y, e.z); strong = true; if (this.cur) pitch += Math.sin(G.t * 9) * 0.015; }
    else if (this.stareT > this.stareDelay) { at(e.x, e.y, e.z); strong = true; }
    else if (this.zone && this.zone.kind === 'elev' && (ride = rideLook(this))) at(...ride);
    else if (this.peek) { const dm = this.peek.d.mid; at(dm.x + (dm.x - h.x) * 1.5, h.y, dm.z + (dm.z - h.z) * 1.5); strong = true; }
    else if (this.mode === 'check' && this.at) { want = this.yaw + (this.lookSweep || 0); }
    else if ((this.mode === 'seek' || this.find) && this.lookSweep) { want = this.yaw + this.lookSweep; }
    else if (this.map.board) { const b = this.map.board.b; at(b.x, h.y, b.z); strong = true; } // a map on the wall: it reads it
    else if (this.mode === 'watch' && this.at && this.watchAt) { at(this.watchAt.x, this.watchAt.y, this.watchAt.z); strong = true; }
    else if (this.mode === 'lead' && this.leadHead && this.speed < 0.3 && this.leadLook > 0.4) { want = Math.atan2(-this.leadHead.x, -this.leadHead.z) + Math.sin(this.leadLook * 1.3) * 0.9; }
    else if (this.shareT > 0 && this.shareDelay <= 0 && this.shareP) { at(this.shareP.x, this.shareP.y, this.shareP.z); strong = Math.abs(angDiff(this.yaw, want)) < 1.6; }
    else {
      // little glances: round the room standing, ahead and to the sides walking; now and then at you
      this.glanceT -= dt;
      if (this.glanceT <= 0) {
        const r = Math.random();
        this.glance = r < (this.speed > 0.3 ? 0.08 : 0.14) ? 'you' : (Math.random() - 0.5) * (this.speed > 0.3 ? 1.1 : 1.9);
        this.glancePitch = (Math.random() - 0.6) * 0.35;
        this.glanceT = 1.4 + Math.random() * 2.8;
      }
      if (this.glance === 'you' && dl < 12) at(e.x, e.y, e.z);
      else { want = this.yaw + (typeof this.glance === 'number' ? this.glance : 0); pitch = this.glancePitch || 0; }
    }
    if (want === null) want = this.yaw;
    // the body follows only the things it really means to look at, and only when standing (see idle)
    this.lookWant = strong ? want : undefined;
    const yaw = clamp(angDiff(this.yaw, want), -1.15, 1.15);
    const rate = strong ? 2.6 : 3.2;
    this.headYaw = damp(this.headYaw, yaw, rate, dt); this.headPitch = damp(this.headPitch, pitch, rate, dt);
    this.headRoll = damp(this.headRoll || 0, this.gagT > 0 && this.gag === 'tilt' ? 0.32 : 0, 3, dt);
  }
  // its flashlight is its own: on while it's moving or looking round a room, lowered and switched off when it
  // has stood still beside you for a while, off when it's hiding. It doesn't copy yours.
  updateLight(dt) {
    const p = G.player, near = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 4.5;
    if (this.speed > 0.3 || !near || this.mode === 'check' || this.mode === 'return') this.lightIdle = 0; else this.lightIdle = (this.lightIdle || 0) + dt;
    const hiding = this.hideHere || this.mode === 'hide' || this.danger.dark();
    const want = !this.seizedBy && this.alive && !hiding && (this.mode === 'check' || this.mode === 'return' || this.mode === 'watch' || this.mode === 'lead' || this.lightIdle < 6);
    if (want !== this.lightOn) { this.lightOn = want; if (G.audio && this.root.visible) { const h = this.headPos(tv); G.audio.play('flash', { on: want, pos: { x: h.x, y: h.y - 0.4, z: h.z }, vol: 0.35 }); } }
    this.lightK = damp(this.lightK, this.lightOn ? 1 : 0, 10, dt);
    const s = this.spot;
    s.intensity = this.root.visible ? 42 * this.lightK : 0;
    this.mats.torchLens.emissiveIntensity = 2 * this.lightK;
    if (this.lightK > 0.01) {
      this.root.updateMatrixWorld(true);
      this.torch.getWorldPosition(s.position);
      // where the torch goes: ahead along its body, turned a little with its head; held low when it's standing
      // with you (nobody shines a torch in a friend's face), a little down when it walks
      const ay = this.yaw + this.headYaw * 0.6;
      const ap = this.mode === 'check' && this.at ? this.headPitch - 0.12 : this.speed < 0.3 ? -0.35 : -0.18;
      this.beamPitch = ap;
      tv.set(-Math.sin(ay) * Math.cos(ap), Math.sin(ap), -Math.cos(ay) * Math.cos(ap));
      s.target.position.copy(s.position).addScaledVector(tv, 6);
      s.target.updateMatrixWorld();
      // a light with no shadow goes through walls, so its reach stops a little past the first thing it hits
      const f = this.onFloor ? this.zone.floor : null;
      const hit = f && f.grid.raycast(s.position.x, s.position.y - f.y, s.position.z, tv.x, tv.y, tv.z, 30);
      s.distance = hit ? Math.min(30, hit.t + 1.0) : 22;
    }
  }
  footstep() {
    const z = this.zone;
    const surf = z && z.surface ? z.surface(this.pos.x, this.pos.z, this.pos.y) : 'conc';
    const runT = this.crouching ? 0 : clamp((this.speed - 1.95) / (6 - 1.95), 0, 1);
    const v = this.crouching ? 0.32 : lerp(0.75, 1.25, runT);
    const foot = this.footN = (this.footN || 0) ^ 1;
    if (G.audio && this.root.visible !== false) G.audio.play('step', { surface: surf, v, run: runT, soft: this.crouching ? 1 : 0, foot, low: 0.82, vol: 2.4, pos: { x: this.pos.x, y: this.pos.y + 0.05, z: this.pos.z }, rev: 0.3, through: true });
    // as loud to anything listening as your own steps
    let r = this.crouching ? 1.5 : this.speed > 3 ? 15 : 5;
    if (surf === 'water' || surf === 'puddle') r *= 2.2;
    if (surf === 'metal' || surf === 'raised') r *= 1.3;
    if (surf === 'glass') r *= 2.4;
    if (z && z.noiseMul !== undefined) r *= z.noiseMul;
    G.noiseSrc = 'partner';
    G.noise(this.pos.x, this.pos.y, this.pos.z, r, 'step');
    G.noiseSrc = null;
  }
}
// how far (x, z) is from the line between two points
function segDist(x, z, ax, az, bx, bz) { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - ax - vx * t, z - az - vz * t); }
