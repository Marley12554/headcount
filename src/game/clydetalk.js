// What Clyde says because he feels like it: about the room you've just walked into together, what you've just read or found, something
// you said, or nothing much. He's company, not a guide. So: only things he can see from where he's standing or already knows,
// never what to do about them or where to go, and only while you're near enough to hear him and nothing's wrong.
//
// A beat is one thing said, or a short back and forth. 'Y:' in front of a line is you; '?' is him asking what you're reading.
// Each beat comes once a run (the save has which). How long he leaves between them is PACE. What he says because of the danger, a
// door, or an order of yours is in partner.js, and that always comes first: these are dropped for it, half way through if need be.
import { G } from './state.js';
import { youSay, youLast, clydeReach } from './earshot.js';
import { keep } from './save.js';
import { on } from './events.js';
import { NOTES } from './notes.js';
import { BASEMENT as B, PEOPLE as P, EXEC as X, ROOF } from '../world/tower.js';
import { SAFE } from '../levels/bay.js';

const PACE = { chat: [26, 48], room: 9, after: 14 }; // s: between one bit of small talk and the next, after anything he's said before a remark about a room, and after a scare
const rr = (a, b) => a + Math.random() * (b - a), flag = (k) => !!G.flag(k), power = () => flag('power');
const first = { chat: 22 }; // (a moment to get going at the start)

// ---------------- where you are ----------------
// [id, floor, [x0, z0, x1, z1], what he says, and when it's true]. The smallest place you're both in comes first
const ROOMS = [
  // the basement
  ['safe', B, [SAFE.x0, 32, SAFE.x1, SAFE.z1], ['Somebody was sleeping in here.', 'Y:I don\'t blame them.']],
  ['bay', B, [36, 28.6, 47, 35], ['Who parks a truck down here?']],
  ['genoff', B, [30, 0.6, 47, 11.6], ['That\'s a big generator.'], () => !power()],
  ['genon', B, [30, 0.6, 47, 11.6], ['It\'s so loud in here!', 'Y:What?', 'I said it\'s loud!'], power],
  ['bed', B, [0.6, 7.5, 6, 12.4], ['Is that a bed?', 'Y:Looks like it.', 'Who\'d wanna sleep in here?']],
  ['electrical', B, [6, 0.6, 12.4, 12.4], ['I\'m not touching anything in here.']],
  ['boiler', B, [0.6, 12.6, 11.4, 26.4], ['These boilers are bigger than my whole apartment.', 'Y:You don\'t have an apartment.', 'Well, if I did.']],
  ['tools', B, [17, 0.6, 28.4, 8.4], ['Somebody drew an outline around every single tool.', 'Y:So they know where it goes.', 'I kind of love that.']],
  ['air', B, [30, 13, 40, 24], ['It\'s like walking around inside an air conditioner.']],
  ['fuel', B, [41, 13, 47.4, 18], ['Please don\'t light anything in here.']],
  ['cages', B, [11.6, 28.6, 28.6, 35.4], ['People really just left all their stuff down here.']],
  ['trash', B, [41.6, 24.6, 47.4, 28.4], ['Nobody took the trash out, huh?']],
  ['cooling', B, [0.6, -15.4, 13.4, -3.6], ['What does all this stuff even do?', 'Y:No idea. Cools something down?', 'Okay, good. I thought it was just me.']],
  ['tanks', B, [17.6, -5.4, 29.4, 0.4], ['If one of those leaks, we\'re swimming.']],
  ['pipes', B, [13.6, -15.4, 24.4, -9.6], ['That\'s a lot of pipe.']],
  ['junk', B, [33.6, -15.4, 47.4, -3.6], ['So this is where old chairs go.']],
  ['tunnel', B, [5, -3.4, 41, -0.6], ['I don\'t love that there\'s tunnels.']],
  ['corridor', B, [11.6, 24, 29, 28], ['All these hallways look the same to me.']],
  // the lobby
  ['atrium', 0, [10, 1, 36, 11], ['Okay, this is a really nice lobby.']],
  ['cameras', 0, [1, 12.6, 9.6, 19.6], ['Somebody sat in here all night, just watching.', 'Y:Yeah. I couldn\'t do that.']],
  ['mail', 0, [1, 20.6, 9.6, 26.6], ['Somebody\'s still waiting on that mail.']],
  ['signin', 0, [30, 13, 46, 22.5], ['Do we have to sign in?', 'Y:Very funny.']],
  ['wellness', 0, [40.6, 23.6, 47, 27.6], ['Why is there a camera in here?', 'Y:I don\'t know. I don\'t like it.']],
  ['docks', 0, [31, 29, 47, 35], ['I bet this place was busy in the mornings.']],
  ['cook', 0, [8.6, 31.6, 14.6, 37.6], ['You hungry?', 'Y:Not even a little.']],
  ['cafe', 0, [15.6, 31.6, 25.6, 37.6], ['I bet the coffee in here was terrible.']],
  ['coats', 0, [0.6, 35.6, 4.6, 41.6], ['They left their coats.', 'Y:Yeah.', 'Who leaves without their coat?']],
  // People & Culture
  ['hr', P, [18.4, 1, 30, 9], ['People and Culture. So that\'s just HR, right?', 'Y:Pretty much.']],
  ['desks', P, [1, 7.5, 17, 23], ['Everybody just left their desks like this.']],
  ['refit', P, [33, 11, 47, 22.6], ['They were right in the middle of building this.', 'Y:And then they just stopped.']],
  ['fridge', P, [20.6, 27, 29, 31.4], ['I\'m not opening that fridge.', 'Y:Nobody asked you to.']],
  ['train', P, [33, 33, 46.6, 42], ['I bet they had to watch so many boring videos in here.']],
  ['meet', P, [36.6, 1, 47, 10], ['I\'d hate having meetings in here.']],
  ['files', P, [32.6, 26.6, 39.6, 32], ['They had a file on everybody?', 'Y:Looks like it.']],
  ['talks', P, [30.6, 1, 35.6, 5.6], ['One chair over here, two chairs over there. That\'s not scary at all.']],
  ['straps', P, [8.4, 26.9, 20, 31.2], ['Why are there straps on that chair?', 'Y:I don\'t wanna know.']],
  // the executive floor
  ['fancy', X, [14, 6, 36, 12.6], ['It\'s so much nicer up here. Of course it is.']],
  ['bar', X, [1, 12.6, 13, 17.6], ['They had their own bar?', 'Y:At work.', 'That explains a lot.']],
  ['shred', X, [1, 8.6, 12.6, 11.6], ['They were shredding all of this.']],
  ['board', X, [37, 13.6, 46.6, 25.6], ['All the chairs are turned the same way. That\'s weird, right?', 'Y:Yeah. That\'s weird.']],
  ['studio', X, [13, 29.6, 23.6, 34.6], ['What were they filming in here?']],
  ['food', X, [1, 29.6, 11.6, 34.6], ['All that food, and nobody ate any of it.']],
  ['boss', X, [37, 1, 46.6, 7.6], ['So this is the big office.', 'Y:Yep.', 'I don\'t like it in here.']],
  // the roof
  ['edge', ROOF, [1, 1, 47, 35], ['Can we please stay away from the edge?', 'Y:I\'m trying.']],
];

// ---------------- what you've just read, with him beside you ----------------
const READ = {
  g_visitor: ['?', 'Y:Some guy came in looking for his wife. They told him she went home.', 'So where was she?'],
  g_guard: ['?', 'Y:The guard saw somebody on camera and went to check it out.', 'Why would you go check it out?'],
  g_memo: ['?', 'Y:They got scored on how happy they looked. All day.', 'That\'s awful. I\'d get a zero.'],
  g_directory: ['At least there aren\'t that many floors.'],
  g_mail: ['?', 'Y:It\'s a bunch of people who don\'t work here anymore.', 'That\'s a lot of people.'],
  b2_memo: ['?', 'Y:The boss didn\'t want the generator coming on. He won\'t say why.', 'Well, that\'s not suspicious.'],
  f11_evac: ['What\'s a Wellbeing Conversation?', 'Y:I don\'t think it\'s a conversation.'],
  f11_clip: ['?', 'Y:They walled up those rooms. Somebody knocked from the inside.', 'No. Come on. Seriously?'],
  f11_cred: ['Who writes their password on a sticky note?'],
  f15_ref: ['I don\'t like that face.', 'Y:Me neither.'],
  f15_badge: ['?', 'Y:There\'s a badge nobody ever made, and somebody keeps using it.', 'I really didn\'t need to know that.'],
  f19_ames: ['?', 'Y:Somebody begged him to turn it off.', 'And he didn\'t?', 'Y:Nope.'],
  f19_letter: ['?', 'Y:He locked everybody in here. On purpose.', 'Then I don\'t feel sorry for him.'],
};
const ASK = ['What\'s it say?', 'Anything good?', 'What is it?', 'Well? What\'s it say?'];
const noteOf = (n) => Object.keys(NOTES).find((k) => NOTES[k].html === n.html);
// ---------------- what you've just picked up ----------------
const FOUND = { crowbar: ['A crowbar? Okay, I feel a little better now.'], genkey: ['Ooh, a key. I like keys.'], card2: ['Whose was it?', 'Y:I don\'t know. They didn\'t come back for it.'] };
// ---------------- what you've just said (word for word: goals.js, game.js) ----------------
export const ANSWER = {
  'Okay. We find one of those session files, and then we get out of here.': ['And we don\'t split up. Right?', 'Y:Right.'],
  'Yeah, the front doors are chained.': ['Worth a shot.'],
  'Great. Now we\'re locked in.': ['Okay. Nobody panic.', 'Y:I\'m not panicking.', 'I was talking to me.'],
  'It\'s not getting any fuel.': ['Of course it isn\'t.'],
  'Okay, it should have fuel now.': ['Nice.'],
  'Oh, nice. The elevator works.': ['If it gets stuck, I\'m blaming you.'],
  'We can\'t get out the front. There\'s gotta be another way.': ['There better be.'],
  'He\'s not answering.': ['Would you?'],
};
// ---------------- what's just happened ----------------
const EVENTS = [
  ['lights', power, ['Oh, thank god. Lights.'], 1.6],
  ['ride', () => lifting(), ['I hate elevators.', 'Y:You\'re a robot.', 'I can still hate elevators.'], 1.5],
  ['ride2', () => used('ride') && lifting(), ['Is it supposed to sound like that?'], 2.5],
  ['met', (c) => c.met, ['So that thing\'s real.', 'Y:Yeah.', 'I was kind of hoping you\'d say no.'], 4],
  ['roof', (c) => c.L === ROOF, ['Oh, wow. Fresh air.'], 2.5],
  ['proof', () => flag('proof'), ['So that\'s it? We got it?', 'Y:We got it.', 'Then let\'s go home.'], 8],
];
const lifting = () => { const z = G.player.zone, e = G.world.elev; return !!z && z.kind === 'elev' && !!e && !!e.moving; };

// ---------------- and nothing much ----------------
// [id, what he says, and when it fits]. c: { L: the floor (null off the floors), out, in, met: he's seen the thing, died, lost: you were caught, mins }
const CHAT = [
  ['home', ['We could still just go home, you know.', 'Y:We need that file.', 'Yeah. I know.'], (c) => c.out],
  ['lot', ['This is a lot of parking for nobody.'], (c) => c.out],
  ['told', ['Does anybody know we\'re here?', 'Y:No.', 'Cool. Great.'], (c) => c.in || c.out],
  ['lights?', ['I\'d really like some lights. Any lights.'], (c) => c.in && !power()],
  ['scared', ['Are you scared?', 'Y:A little. You?', 'I\'m a robot. So yeah, a lot.'], (c) => c.in],
  ['before', ['Have you done this kind of thing before?', 'Y:No. Have you?', 'I\'ve been in a building before.'], (c) => c.in && c.mins < 20],
  ['spy', ['I spy with my little eye, something dark.', 'Y:Clyde.', 'It\'s everything. It\'s all dark.'], (c) => c.in && !c.met],
  ['behind', ['I keep checking behind us. It\'s not helping.'], (c) => c.in],
  ['work', ['Imagine coming here every single day.', 'Y:I\'d quit.'], (c) => c.in],
  ['song', ['I\'ve had the same song stuck in my head since we got here.', 'Y:Which one?', 'I don\'t know. It\'s just the one part.'], (c) => c.in],
  ['sleep', ['What\'s the first thing you\'re gonna do when we get home?', 'Y:Sleep. With the lights on.'], (c) => c.in && c.mins > 6],
  ['glad', ['I\'m really glad you\'re here.', 'Y:Me too, buddy.'], (c) => c.in && c.mins > 9],
  ['never', ['We\'re never doing this again, right?', 'Y:Never.'], (c) => c.in && c.mins > 4],
  ['gone', ['Where do you think everybody went?', 'Y:Home, I hope.'], (c) => c.in && !flag('proof')],
  ['quiet', ['I can\'t tell if I like it better when it\'s quiet.'], (c) => c.met],
  ['fast', ['That thing is so much faster than it looks.', 'Y:I noticed.'], (c) => c.met],
  ['what', ['What do you think it even is?', 'Y:I don\'t wanna find out.'], (c) => c.met],
  ['knees', ['You\'re breathing really hard.', 'Y:Thanks, Clyde.'], (c) => c.in && G.player.stamina < 0.5],
  ['run', ['Do you always run everywhere?', 'Y:In here? Yeah.'], (c) => c.in && G.player.speed > 3],
  ['duck', ['Why are we crouching?', 'Y:I don\'t know. It feels safer.'], (c) => c.in && G.player.crouching && !c.met && c.L !== null && !c.low],
  ['back', ['You left me back there, you know.', 'Y:You were dead, Clyde.', 'Still.'], (c) => c.died],
  ['thought', ['I thought I lost you back there.', 'Y:Yeah. Me too.'], (c) => c.lost],
  ['carpet', ['Who picked this carpet?'], (c) => c.L === P || c.L === X],
  ['stain', ['I think I liked it better when I couldn\'t see the stains.'], (c) => c.L === 0 && power() || c.L === B && power()],
  ['count', ['How many doors do you think are in this place?', 'Y:Too many.'], (c) => c.L !== null],
  ['elev', ['I still think we should\'ve brought snacks.', 'Y:You don\'t eat.', 'For you. I was being nice.'], (c) => c.in && c.mins > 7],
  ['legs', ['My battery\'s fine, by the way. In case you were wondering.', 'Y:I wasn\'t, but good.'], (c) => c.in && c.mins > 12],
  ['name', ['If we make it out, I\'m telling everybody I wasn\'t scared.', 'Y:I\'ll back you up.'], (c) => c.in && c.met && c.mins > 15],
  ['pay', ['They couldn\'t have paid me enough to work here.'], (c) => c.L === P || c.L === X],
  ['almost', ['Are we almost done?', 'Y:I think so.', 'You always say that.'], (c) => c.in && flag('proof')],
];

const S = { used: new Set(), asked: 0 };
const used = (id) => S.used.has(id);
keep('clyde.talk', { save: () => ({ used: [...S.used], asked: S.asked }), load: (d) => { S.used = new Set(d.used || []); S.asked = d.asked || 0; for (const e of EVENTS) if (used(e[0])) e.was = true; } });

export class Talk {
  constructor(pa) {
    this.pa = pa; this.now = null; this.todo = []; this.nextChat = null; this.lastT = -99; this.badT = -99; this.youT = null; this.inv = null; this.note = null; this.room = null;
    on('hide:out', () => { this.badT = G.t; });
  }
  // near enough to talk to, on the same bit of floor with nothing much between
  get near() {
    const pa = this.pa, p = G.player; if (!p.zone || !pa.zone || p.zone.kind !== pa.zone.kind || Math.abs(p.pos.y - pa.pos.y) > 1.6) return false;
    if (Math.hypot(p.pos.x - pa.pos.x, p.pos.z - pa.pos.z) > 9) return false; const h = clydeReach(pa, false); return h.a > 0.5 && !h.muffled;
  }
  // nothing wrong, as far as either of you knows
  get calm() {
    const pa = this.pa, d = pa.danger, B_ = G.monster && G.monster.active && G.monster.brain, q = d.last;
    if (G.state !== 'play' || pa.tense > 0.2 || pa.seeing || d.on || d.low || pa.threatNow() || pa.mode === 'flee' || pa.mode === 'hide' || G.hiding && G.hiding.state !== 'out') return false;
    if (q && G.t - q.t < 12 && Math.abs(q.level - pa.pos.y / 4) < 1.2) return false;       // (he can hear it about)
    return !(B_ && ['hunt', 'search'].includes(B_.plan));
  }
  // are you free to listen? (not reading, not with both hands in a machine)
  get free() { return !G.ui.reading && !G.ui.invOpen && !G.atWork && !(G.player.camAnim) && !(G.ui.capT > 0); }
  ctx() {
    const pa = this.pa, z = G.player.zone, k = z ? z.kind : 'outside', ev = pa.memory.ev;
    return { L: k === 'floor' ? z.level : z && Math.round(G.player.pos.y / 4) === ROOF && k !== 'stair' ? ROOF : null, out: k === 'outside' && G.player.pos.y < 2, in: k === 'floor' || k === 'stair', low: !!(z && k === 'floor' && Math.hypot(G.player.pos.x - 32, G.player.pos.z - 30) < 8 && z.level === B),
      met: ev.some((e) => e.kind === 'seen'), died: ev.some((e) => e.kind === 'died'), lost: ev.some((e) => e.kind === 'playerCaught'), mins: ((G.game && G.game.playT) || 0) / 60 };
  }
  // he'd like to say this, in a moment. secs: how long it's still worth saying
  soon(id, beat, wait, secs = 14) { if (used(id) || this.todo.some((q) => q.id === id)) return false; this.todo.push({ id, beat, t: G.t + wait, end: G.t + wait + secs }); return true; }
  // you've picked something up. True: he has something of his own to say about it
  found(id) { return FOUND[id] ? this.soon('got.' + id, FOUND[id], 0.7) : false; }

  start(id, beat, order = false) {
    S.used.add(id); this.now = { id, beat, i: 0, t: G.t, line: null, order }; this.todo = this.todo.filter((q) => q.id !== id); this.youT = youLast(); this.step();
  }
  stop() { const pa = this.pa, n = this.now; this.now = null; this.lastT = G.t; if (n && pa.cur && pa.cur.own) pa.hush(); pa.talkQ = pa.talkQ.filter((l) => !l.own); }
  // the next line of it
  step() {
    const n = this.now, pa = this.pa; if (n.i >= n.beat.length) { this.now = null; this.lastT = G.t; this.nextChat = null; return; }
    let s = n.beat[n.i++]; n.line = null;
    if (s === '?') s = ASK[S.asked++ % ASK.length];
    if (s.startsWith('Y:')) { s = s.slice(2); const d = 1.5 + s.length * 0.055; youSay(s, d); this.youT = youLast(); n.t = G.t + 0.45 + s.length * 0.045; return; }
    if (pa.cur && pa.cur.own) pa.cur = null; // (his last one's been read by now)
    n.line = { text: s, own: !n.order, by: 'talk', whisper: false }; pa.talkQ.push(n.line); pa.saidT.set(s, G.t); n.t = 1e9;
  }
  // a few times a second
  think() {
    const pa = this.pa, p = G.player; if (!pa.alive || pa.dead || G.state !== 'play' || !p.zone) { if (this.now) this.stop(); return; }
    const calm = this.calm; if (!calm) this.badT = G.t;
    const near = this.near; if (near) this.nearT = G.t;
    // you said something of your own
    if (this.youT === null) this.youT = youLast() < 0 ? -99 : this.youT = youLast();
    if (youLast() !== this.youT) { this.youT = youLast(); const el = document.querySelector('#youtalk span'), s = el ? el.textContent : ''; if (this.now) { this.now.beat = []; if (!pa.cur) this.now = null; } if (ANSWER[s] && near) this.soon('re.' + s, ANSWER[s], 1.1 + s.length * 0.05, 6); }
    // what you're reading, and what you have
    const r = G.ui.reading; if (r) { if (!this.note || this.note.n !== r) this.note = { n: r, t: G.t }; } else if (this.note) { const k = G.t - this.note.t > 1.2 && near && noteOf(this.note.n); if (k && READ[k]) this.soon('read.' + k, READ[k], 0.5, 8); this.note = null; }
    const c = this.ctx(); if (!this.begun) { this.begun = true; for (const e of EVENTS) if (e[1](c)) e.was = true; } // (a run picked up again: what had already happened is no news)
    for (const e of EVENTS) if (!e.was && !used(e[0]) && e[1](c)) { e.was = true; this.soon(e[0], e[2], e[3], e[0] === 'met' ? 90 : 20); }
    // in the middle of something
    const n = this.now;
    if (n) {
      if (!calm || G.t - this.nearT > 1.5) { this.stop(); return; }
      if (n.line) { const q = pa.cur; if (q === n.line) { if (q.n >= q.text.length && q.hold > (n.beat[n.i] && n.beat[n.i].startsWith('Y:') ? 0.55 : 1.5)) this.step(); } else if (!pa.talkQ.includes(n.line)) this.now = null, this.lastT = G.t; return; }
      if (G.t >= n.t) this.step();
      return;
    }
    this.todo = this.todo.filter((q) => G.t < q.end);
    if (pa.cur || pa.talkQ.length) { this.lastT = G.t; return; }
    if (!calm || !near || !this.free || G.t - youLast() < 3.6 && !(this.todo[0] && this.todo[0].id.startsWith('re.'))) return;
    const settled = G.t - this.badT > PACE.after;
    const q = this.todo.find((o) => G.t >= o.t && (settled || o.id !== 'met')); if (q) { this.start(q.id, q.beat); return; }
    if (!settled) return;
    // somewhere with something about it: once you've both had a couple of seconds to look
    const here = this.hereNow(); if (here !== this.room) { this.room = here; this.roomT = G.t; }
    if (here && G.t - this.roomT > 2.2 && G.t - this.lastT > PACE.room) { this.start('room.' + here[0], here[3]); return; }
    // and now and then, just talk
    if (this.nextChat === null) this.nextChat = G.t + rr(...PACE.chat) - (S.used.size ? 0 : first.chat);
    if (G.t > this.nextChat && G.t - this.lastT > PACE.room) { const b = this.pick(c); if (b) this.start('chat.' + b[0], b[1]); else { pa.say(pa.zone.kind === 'outside' ? 'outside' : Math.random() < 0.5 ? 'chat' : c.L > 0 ? 'mid' : 'early', { fresh: 600 }); this.nextChat = G.t + rr(...PACE.chat) * 2; } }
  }
  hereNow() {
    const z = G.player.zone, L = z.kind === 'floor' ? z.level : Math.round(G.player.pos.y / 4) === ROOF && z.kind !== 'stair' ? ROOF : null; if (L === null) return null;
    const a = G.player.pos, b = this.pa.pos, inn = (r, q) => q.x > r[0] && q.x < r[2] && q.z > r[1] && q.z < r[3], size = (r) => (r[2] - r[0]) * (r[3] - r[1]); let best = null;
    for (const r of ROOMS) if (r[1] === L && !used('room.' + r[0]) && (!r[4] || r[4]()) && inn(r[2], a) && inn(r[2], b) && (!best || size(r[2]) < size(best[2]))) best = r;
    return best;
  }
  pick(c) { const l = CHAT.filter(([id, , when]) => !used('chat.' + id) && when(c)); return l.length ? l[Math.floor(Math.random() * l.length)] : null; }
  // you asked him to talk (R, Chat): something he hasn't said, about where you are if there is anything. False: he's run out
  chat() {
    if (!this.calm) return false; const here = this.hereNow(), b = here ? null : this.pick(this.ctx()); if (!here && !b) return false;
    if (this.now) this.stop(); this.pa.talkQ = []; this.pa.cur = null; if (here) this.start('room.' + here[0], here[3], true); else this.start('chat.' + b[0], b[1], true); return true;
  }
}
// for tools/clydetalk.mjs and lines.mjs
export const TALK = { ROOMS, READ, FOUND, ANSWER, EVENTS, CHAT, ASK, S };
