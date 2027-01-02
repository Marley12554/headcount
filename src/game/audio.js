// Procedural audio: everything is synthesized. No assets.
import { THEME, themeInWorker } from './theme.js';
const THEME_OUT = 6; // s: how long the title's theme takes to go once a run starts (the crickets come up under it: cricketsUp)
import { HUSH, hush, thump } from './tapesound.js';
import { clamp, rr } from '../util.js';
import { renderStep } from './steps.js';
import { TURNSTILE_CLIPS } from './turnstileClips.js';
import { PANEL_CLIPS } from './panelClips.js';
import SCREAM from '../sounds/scream.wav';
import { renderBreath } from './breath.js';
import { cricketPatch } from './crickets.js';
import { MoSound } from './mosound.js';
import { toYou } from './carry.js';
import { DoorBank } from './doorsnd.js';
import { CreakBank } from './creakbank.js';
import { StepBank } from './stepbank.js';
import { shaftIR } from './space.js';
import { audioSessionType } from './pwa.js';
import { HEARTBEAT_ON } from './heartbeat.js';

// a buffer of noise that loops without a seam. Pink and brown noise are filtered, so the value at the end of the
// buffer is nowhere near the value at its start: looped as it was, every loop jumped there, a click or thump every
// two or three seconds in every bed built from them (the room tone, the water, the fans, the generator), which on
// B2, where the room tone is loudest, came through as random static. Now the filters run in a while before the
// buffer starts, and its last 80 ms are crossfaded (equal power) into what follows, so the end runs into the start
function makeNoise(ctx, sec = 2, type = 'white') {
  const len = Math.floor(ctx.sampleRate * sec), F = Math.floor(ctx.sampleRate * 0.08), warm = Math.floor(ctx.sampleRate * 0.25);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0), x = new Float32Array(len + F);
  let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = -warm; i < len + F; i++) {
    const w = Math.random() * 2 - 1;
    let y;
    if (type === 'white') y = w;
    else if (type === 'brown') { last = (last + 0.02 * w) / 1.02; y = last * 3.5; }
    else { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; y = (b0 + b1 + b2 + w * 0.1848) * 0.15; }
    if (i >= 0) x[i] = y;
  }
  // the start of the buffer fades in from the run on past its end: sample len-1 is followed, looping, by what
  // would have come next
  for (let i = 0; i < len; i++) {
    if (i < F) { const u = i / F; d[i] = x[i] * Math.sin(u * Math.PI / 2) + x[len + i] * Math.cos(u * Math.PI / 2); } else d[i] = x[i];
  }
  return b;
}
// rain heard outdoors in woods: mostly one soft, smooth wash (countless drops on leaves and soft ground,
// too many and too far to hear apart), with now and then a single drop you can pick out, a drip off a
// leaf. Every onset is soft; there are no hard ticks or loud close hits. Written around the loop point so
// it repeats without a seam. kind 'glass': the patter on a window heard from inside, a dull, even tapping
// with the edges taken off, for under the muffled indoor bed.
export function makeRain(ctx, sec = 8, kind = 'woods') {
  const sr = ctx.sampleRate, len = Math.floor(sr * sec);
  const b = ctx.createBuffer(1, len, sr);
  const d = b.getChannelData(0);
  const TAU = Math.PI * 2;
  // a soft-edged event: raised-cosine attack, exponential decay
  const env = (j, atk, tau) => (j < atk ? 0.5 - 0.5 * Math.cos(Math.PI * j / atk) : Math.exp(-(j - atk) / tau));
  if (kind === 'woods') {
    // 1) the wash: noise shaped like distant rain on foliage (a broad, gentle hiss, top rolled off),
    //    its level drifting very slowly, a few percent, never fluttering
    let l1 = 0, l2 = 0, h1 = 0, hp = 0;
    const al = 1 - Math.exp(-TAU * 6500 / sr), al2 = 1 - Math.exp(-TAU * 9000 / sr), ah = Math.exp(-TAU * 350 / sr);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      l1 += al * (w - l1); l2 += al2 * (l1 - l2);
      hp = ah * (hp + l2 - h1); h1 = l2;
      const drift = 1 + 0.05 * Math.sin(TAU * 2 * i / len) + 0.03 * Math.sin(TAU * 5 * i / len + 1.3);
      if (pass) d[i] += hp * drift;
    }
    // 2) a few drops you can pick out: a drip off a leaf landing on wet leaves or soft ground. Each is a
    //    short puff of band-limited noise with a soft onset, no pitch at all (pitched pings read as
    //    chimes or popping), and quiet against the wash
    const drip = (p, amp, fc, tauS) => {
      const a = 1 - Math.exp(-TAU * fc / sr), tau = sr * tauS, atk = Math.floor(sr * 0.004), m = Math.floor(atk + tau * 6);
      let s1 = 0, s2 = 0;
      for (let j = 0; j < m; j++) { const w = Math.random() * 2 - 1; s1 += a * (w - s1); s2 += a * (s1 - s2); d[(p + j) % len] += s2 * amp * env(j, atk, tau); }
    };
    for (let k = 0, n = Math.floor(sec * 3); k < n; k++) drip((Math.random() * len) | 0, 0.25 + Math.random() * 0.3, 900 + Math.random() * 1400, 0.008 + Math.random() * 0.012);
  } else {
    // the window: soft taps, all much the same size, through a dull resonance
    const tap = (p, amp, fc, tauS) => {
      const a = 1 - Math.exp(-TAU * fc / sr), tau = sr * tauS, atk = Math.floor(sr * 0.0012), m = Math.floor(atk + tau * 6);
      let s1 = 0, s2 = 0;
      for (let j = 0; j < m; j++) { const w = Math.random() * 2 - 1; s1 += a * (w - s1); s2 += a * (s1 - s2); d[(p + j) % len] += s2 * amp * env(j, atk, tau); }
    };
    for (let k = 0, n = Math.floor(sec * 900); k < n; k++) tap((Math.random() * len) | 0, 0.6 + Math.random() * 0.5, 900 + Math.random() * 900, 0.0015 + Math.random() * 0.0015);
  }
  // out with DC and rumble
  let hp = 0, prev = 0; const ah = Math.exp(-TAU * 150 / sr);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < len; i++) { const x = d[i]; hp = ah * (hp + x - prev); prev = x; if (pass) d[i] = hp; }
  let e = 0; for (let i = 0; i < len; i++) e += d[i] * d[i];
  const g = 0.3 / Math.sqrt(e / len);
  for (let i = 0; i < len; i++) d[i] *= g;
  return b;
}
function makeIR(ctx, sec, decay, lp = 1) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let s = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const w = Math.random() * 2 - 1;
      s = s + (w - s) * lp; // crude lowpass
      d[i] = s * Math.pow(1 - t, decay) * (i < 30 ? i / 30 : 1);
    }
  }
  return b;
}

export class Audio {
  constructor() { this.ok = false; this.vol = 0.8; this.loops = {}; }
  init() {
    if (this.ok) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // the smallest output delay the browser will give (key press to sound)
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    this.ok = true;
    // out of sight (switched away, phone locked), the game is paused and the audio lets go entirely; it comes
    // back when the game is in view again. A phone also takes the sound away by itself (a call, Siri, an alarm):
    // it's asked for again as soon as that ends, and by your next touch in case the phone wants one
    // Cut off mid-sound, an iPhone plays the last scrap of it over as a buzz. So a gate after everything else shuts first,
    // at the earliest sign of leaving, and the sound stops in silence. Nothing gets past the gate, whatever starts meanwhile.
    // (An installed game isn't told when the app switcher comes up: no blur, nothing, and the sound plays on in there. The first word it
    // gets is when it's already out of sight. So: the swipe itself, which takes the touch away from the page at the bottom edge,
    // shuts the gate; and if there was none, everything is done on the spot when the page goes, with no timer left to wait for)
    this.gate = ctx.createGain(); this.gate.connect(ctx.destination); this.plugged = true;
    const phone = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
    document.addEventListener('visibilitychange', () => this.hidden(document.hidden));
    window.addEventListener('pagehide', () => this.hidden(true));
    document.addEventListener('freeze', () => this.hidden(true));
    window.addEventListener('pageshow', () => this.back());
    if (phone) {
      window.addEventListener('blur', () => { if (!document.hidden) this.shut(); });
      window.addEventListener('focus', () => this.back());
      let low = false; window.addEventListener('touchstart', (e) => { const H = window.innerHeight; low = false; for (const q of e.touches) if (q.clientY > H - 44) low = true; if (this.swiped) this.back(); }, { capture: true, passive: true });
      window.addEventListener('touchcancel', () => { if (low && !document.hidden) { low = false; this.swiped = true; this.shut(); clearTimeout(this.swipeT); this.swipeT = setTimeout(() => { if (this.swiped && !document.hidden) this.back(); }, 6000); } }, { capture: true, passive: true });
      // (looked away and back with no word of it: the control centre, a banner)
      setInterval(() => { if (this.away && !this.swiped && !document.hidden && document.hasFocus()) this.back(); }, 400);
    }
    ctx.addEventListener('statechange', () => { if (ctx.state === 'running') { if (!this.away) this.openGate(); } else { this.gateTo(0, 0); this.wake(); } });
    for (const e of ['touchend', 'click', 'keydown']) window.addEventListener(e, () => this.back(), { capture: true, passive: true });
    // the turnstile's recorded pieces and the kill's blare, decoded once
    this.tsBufs = {};
    for (const [k, url] of Object.entries({ ...TURNSTILE_CLIPS, ...PANEL_CLIPS, blare: SCREAM })) {
      const bin = atob(url.split(',')[1]), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      ctx.decodeAudioData(arr.buffer).then((b) => { this.tsBufs[k] = b; }, () => {});
    }
    this.white = makeNoise(ctx, 2, 'white');
    this.pink = makeNoise(ctx, 3, 'pink');
    this.brown = makeNoise(ctx, 3, 'brown');
    this.rain = makeRain(ctx, 12, 'woods');
    this.rainGlass = makeRain(ctx, 6, 'glass');
    // night insects: six nearby patches and two far choruses, each its own loop (see crickets.js). They take
    // over a second to make, so they're built a few milliseconds per frame (buildStep) and each set of
    // sources starts when its patch is ready
    this.cricketJobs = [[1, 0], [2, 0], [11, 1], [3, 0], [4, 0], [12, 1], [5, 0], [6, 0]].map(([seed, far]) => ({ seed, far, it: cricketPatch(ctx.sampleRate, { sec: far ? 13 : 12, seed, far: !!far }), buf: null }));
    this.master = ctx.createGain(); this.master.gain.value = this.vol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp);
    // the compressor lets the first few milliseconds of a hard knock through, and several at once (the generator put on and
    // the building coming alive) went just past the loudest a speaker can be given, which is a crackle. Up to 0.93 this
    // changes nothing at all; above it the peaks are rounded over, and never get past 0.985
    const lim = ctx.createWaveShaper(), quarter = this.gain(0.25), c = new Float32Array(8193);
    for (let i = 0; i < c.length; i++) { const x = (i / 4096 - 1) * 4, m = Math.abs(x); c[i] = m <= 0.93 ? x : Math.sign(x) * (0.93 + 0.055 * Math.tanh((m - 0.93) / 0.055)); }
    lim.curve = c;
    // (in a chase all of it together comes out of the compressor at its loudest, whatever goes in: it's turned down after that, so the kill is
    // the loudest thing there is, and the drums and its voice on top of each other no longer run into the limiter)
    this.post = this.gain(1); comp.connect(this.post); this.post.connect(quarter); quarter.connect(lim); lim.connect(this.gate);
    // the kill has a way out of its own, past the compressor (which held it down to about the level of everything else) and
    // straight to the limiter. Your volume setting still turns it down
    this.loud = this.gain(this.vol); this.loud.connect(quarter);
    this.duck = ctx.createGain(); this.duck.connect(this.master); // death/silence duck for everything but the kill's blare
    // the building and everything in it that isn't the monster goes through here (and the monster through a way of its own), so that
    // shut in a locker it all goes dull and close (shutIn), and drops away when it has seen you (dip). Your own breath in there: own
    const bq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = 0; return b; };
    this.box = this.gain(1); this.boxHi = bq('highshelf', 900, 0.7); this.boxLo = bq('peaking', 230, 0.9); this.boxG = this.gain(1);
    this.box.connect(this.boxHi); this.boxHi.connect(this.boxLo); this.boxLo.connect(this.boxG); this.boxG.connect(this.duck);
    this.mbox = this.gain(1); this.mboxHi = bq('highshelf', 1500, 0.7); this.mbox.connect(this.mboxHi); this.mboxHi.connect(this.duck);
    this.own = this.gain(1); this.own.connect(this.duck);
    // ambience bus
    this.ambF = ctx.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambF.frequency.value = 18000;
    this.amb = ctx.createGain(); this.amb.gain.value = 1;
    // always two channels. Left to itself it went from one to two and back as the crickets came and went, and a browser starts a
    // filter afresh when that changes: a tick, in whatever else was playing
    for (const n of [this.amb, this.ambF]) { n.channelCount = 2; n.channelCountMode = 'explicit'; }
    this.amb.connect(this.ambF); this.ambF.connect(this.box);
    this.sfx = ctx.createGain(); this.sfx.connect(this.box);
    // the player's own heartbeat (heart.js): dry, in both ears, no room
    this.heartBus = ctx.createGain(); this.heartBus.gain.value = 0.9; this.heartBus.connect(this.duck);
    // reverb (two convolvers crossfaded)
    this.revA = ctx.createConvolver(); this.revB = ctx.createConvolver();
    this.revAg = ctx.createGain(); this.revBg = ctx.createGain(); this.revBg.gain.value = 0;
    this.revSend = ctx.createGain(); this.revSend.gain.value = 1;
    this.revSend.connect(this.revA); this.revSend.connect(this.revB);
    this.revA.connect(this.revAg); this.revB.connect(this.revBg);
    this.roomG = ctx.createGain(); this.roomG.connect(this.box); // (the room you're in gives way to the stairwell as you go into one: space.js)
    this.revAg.connect(this.roomG); this.revBg.connect(this.roomG);
    this.irs = {
      outside: makeIR(ctx, 0.6, 6, 0.4), office: makeIR(ctx, 0.9, 4, 0.35), small: makeIR(ctx, 0.45, 5, 0.4),
      stair: shaftIR(ctx), garage: makeIR(ctx, 2.6, 2.6, 0.45), hall: makeIR(ctx, 1.6, 3, 0.4), server: makeIR(ctx, 1.0, 4, 0.3),
      elevator: makeIR(ctx, 0.3, 6, 0.5), reno: makeIR(ctx, 1.4, 3, 0.45),
    };
    this.revA.buffer = this.irs.outside; this.revB.buffer = this.irs.outside;
    this.curRev = 'outside'; this.revSide = 0; this.revWet = 0.25;
    this.listener = ctx.listener;
    this.startAmbience();
    this.mo = new MoSound(this); this.feet = new StepBank(this); this.hinges = new CreakBank(this); this.leaves = new DoorBank(this);
  }
  // the sound running again, if it isn't and the game is in view
  wake() { if (this.ok && !this.away && !document.hidden && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {}); }
  hidden(h) {
    if (!this.ok) return;
    if (!h) { this.back(); return; }
    // down to nothing in a few thousandths of a second, wait here for that to have been played, then pull the plug and stop: all of it
    // now, because the phone may never come back to a timer. The plug stays out until the sound is running again, so whatever
    // was left half played can't be heard as a crackle on the way back in
    const loud = !this.away && this.ctx.state === 'running'; this.shut(0.006);
    if (loud) { const e = performance.now() + 22; while (performance.now() < e); }
    if (this.plugged) { this.plugged = false; try { this.gate.disconnect(this.ctx.destination); } catch { /* it's out */ } }
    this.ctx.suspend().catch(() => {});
  }
  gateTo(v, sec) {
    const g = this.gate.gain, t = this.ctx.currentTime, now = g.value;
    g.cancelScheduledValues(t);
    if (sec) { g.setValueAtTime(now, t); g.linearRampToValueAtTime(v, t + sec); } else g.setValueAtTime(v, t);
  }
  shut(sec = 0.02) { if (this.away) return; this.away = true; this.gateTo(0, sec); }
  // from nothing, always: held shut while the phone gets its sound going, then up gently
  openGate() {
    const g = this.gate.gain, t = this.ctx.currentTime; g.cancelScheduledValues(0); g.value = 0; g.setValueAtTime(0, t); g.setValueAtTime(0, t + 0.12); g.linearRampToValueAtTime(1, t + 0.6);
    if (!this.plugged) { this.plugged = true; this.gate.connect(this.ctx.destination); }
  }
  back() {
    if (!this.ok || document.hidden) return;
    const was = this.away; this.away = false; this.swiped = false;
    if (this.ctx.state === 'running') { if (was) this.openGate(); } else this.wake();
  }
  // iPhone: heard in silent mode or not (pwa.js). A change while it's playing stops and starts the sound, so the phone
  // looks at the page again
  setInSilent(on) {
    if (!audioSessionType(on) || !this.ok || document.hidden) return;
    this.ctx.suspend().then(() => this.wake(), () => this.wake());
  }
  // the kill's scream: one real recording (src/sounds/scream.wav: put another file there and that's the scream), played just as it is.
  // Nothing's laid over it, and nothing drives it: what it was turned down for was sounding distorted. It goes round the duck and the
  // compressor, its peaks just clear of the limiter. Your own death: right in your ears, dry, on the very frame it has you, and it stops as
  // short as it was recorded. At `pos`: from there, in the room you're in
  blare({ pos = null, vol = 1, rev = 0.35 } = {}) {
    const buf = this.ok && this.tsBufs.blare; if (!buf) return;
    if (!buf.top) { let m = 0.01; for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) m = Math.max(m, Math.abs(v)); buf.top = m; let i = 0; const x = buf.getChannelData(0); while (i < x.length && Math.abs(x[i]) < m * 0.2) i++; buf.from = Math.max(0, i / buf.sampleRate - 0.001); }
    const ctx = this.ctx, mine = !pos, s = this.src(buf, false), g = this.gain(1), d = this.gain(mine ? 0.92 / buf.top / Math.max(0.8, this.vol) : vol) /* (0.8: what the volume's set to unless you change it) */, long = buf.duration - buf.from, w = this.gain(0); s.connect(g); g.connect(d);
    if (mine) d.connect(this.loud);
    else {
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.4; p.rolloffFactor = 1; p.maxDistance = 80;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      // (the rest makes room for it: the chase starting up again on top of it was more than there's room for, and the sum of them crackled)
      const t = ctx.currentTime; this.setDuck(0.4, 0.04); this.duck.gain.setTargetAtTime(1, t + long - 0.3, 0.3);
      d.connect(p); p.connect(this.loud); const c = ctx.createConvolver(); const well = this.space && this.space.share > 0.5; w.gain.value = rev * 0.6 * (well ? 0.55 : this.revWet); c.buffer = this.irs[well ? 'stair' : this.curRev]; p.connect(c); c.connect(w); w.connect(this.master);
    }
    this.roarT = ctx.currentTime + long; s.start(0, buf.from); // (in at full height, not rising to it)
    this.blaring = { s, g, w, wet: w.gain.value, ring: pos ? 0.5 : 0 };
  }
  blareEnd(wait = 0.49, fade = 0.06) {
    const B = this.blaring; if (!B) return;
    const t = this.ctx.currentTime, a = t + wait, z = a + fade;
    for (const [v, k, e] of [[B.g.gain, 1, z], [B.w.gain, B.wet, z + B.ring]]) { v.cancelScheduledValues(t); v.setValueAtTime(k, t); v.setValueAtTime(k, a); v.linearRampToValueAtTime(0, e); }
    B.s.stop(z + 0.01);
  }
  // the countdown's hush. left: seconds of it to go (more than 3: before the first number), 0: none. Called every frame.
  // Round the duck (the pause menu's is still letting go), under the volume setting like everything else
  tapeStatic(left, done = false) {
    const n = !this.ok || !(left > 0) ? 0 : left > 3 ? 4 : Math.ceil(left); if (n === (this.tapeN || 0)) return;
    this.tapeN = n; const ctx = this.ctx, t = ctx.currentTime, kind = HUSH[this.hushKind || 'soft'];
    if (!this.tapeBufs) this.tapeBufs = [hush(ctx.sampleRate, kind), thump(ctx.sampleRate, kind)].map((x) => { const b = ctx.createBuffer(1, x.length, ctx.sampleRate); b.copyToChannel(x, 0); return b; });
    const knock = (vol) => { const s = this.src(this.tapeBufs[1], false, 1), g = this.gain(vol); s.connect(g); g.connect(this.master); s.start(t); };
    if (n && !this.tapeSrc) {
      const s = this.src(this.tapeBufs[0], true, 1), g = this.gain(0); s.connect(g); g.connect(this.master);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (n > 3 ? 0.6 : 0.12)); s.start(t, Math.random() * 3); this.tapeSrc = { s, g };
    }
    if (n && n < 4) knock(1);
    if (!n && this.tapeSrc) {
      // off: play goes on (one last soft knock), or you've paused again
      const { s, g } = this.tapeSrc, v = g.gain.value; this.tapeSrc = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + 0.09); s.stop(t + 0.12);
      if (done) knock(0.6);
    }
  }
  // the title's (theme.js). Worked out while the game loads (main.js), so that it's there for the tap; heard once there's been a tap, since a phone allows no sound
  // before one. It goes round until a game starts, fades, and is let go
  makeTheme() { if (!this.themePcm && !this.themeOver) themeInWorker().then((p) => { this.themePcm = p; if (this.themeWant) this.theme(true); }, (e) => console.warn('no title theme:', e.message)); }
  theme(on) {
    this.themeWant = on; if (!this.ok) return; const ctx = this.ctx, t = ctx.currentTime;
    if (on && this.themePcm && !this.themeSrc) {
      const b = ctx.createBuffer(2, this.themePcm[0].length, THEME.sr); this.themePcm.forEach((x, i) => b.copyToChannel(x, i));
      const s = this.src(b, true, 1), g = this.gain(0); s.connect(g); g.connect(this.loud); // (past the compressor, which would pump with its swells)
      // (after a tap the gate opens over half a second by itself: openGate. This only keeps clear of the moment before it shuts for that)
      g.gain.setValueAtTime(0, t + 0.08); g.gain.linearRampToValueAtTime(1, t + 0.3); s.start(t, THEME.from); this.themeSrc = { s, g };
    } else if (!on) {
      this.themePcm = null; this.themeOver = true;
      if (this.themeSrc) { const { s, g } = this.themeSrc, v = g.gain.value; this.themeSrc = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); for (let i = 1; i <= 16; i++) g.gain.linearRampToValueAtTime(v * (0.5 + 0.5 * Math.cos(Math.PI * i / 16)), t + THEME_OUT * i / 16); s.stop(t + THEME_OUT + 0.1); }
    }
  }
  setVolume(v) { this.vol = v; if (this.ok) { this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); this.loud.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); } }
  setReverb(name, wet = 0.3) {
    if (!this.ok || !this.irs[name]) return;
    const t = this.ctx.currentTime;
    if (name !== this.curRev) {
      this.curRev = name;
      this.revSide ^= 1;
      const [on, off, conv] = this.revSide ? [this.revBg, this.revAg, this.revB] : [this.revAg, this.revBg, this.revA];
      conv.buffer = this.irs[name];
      on.gain.setTargetAtTime(wet, t, 0.3); off.gain.setTargetAtTime(0, t, 0.3);
    } else if (Math.abs(wet - this.revWet) > 0.01) {
      (this.revSide ? this.revBg : this.revAg).gain.setTargetAtTime(wet, t, 0.3);
    }
    this.revWet = wet;
  }
  setListener(pos, fwd, up) {
    if (!this.ok) return;
    const l = this.listener, t = this.ctx.currentTime;
    // moved smoothly between frames, the browser works out where every placed sound is afresh for each single sample: with the
    // crickets all round you that was most of the sound's work outside. Out there, unless something that runs on (an engine, a
    // motor) is close by, it's put in place once a frame instead, which moves nothing you can hear at those distances
    const step = !!this.outdoors && !this.nearLoop(pos);
    if (l.positionX && step) {
      const v = [[l.positionX, pos.x], [l.positionY, pos.y], [l.positionZ, pos.z], [l.forwardX, fwd.x], [l.forwardY, fwd.y], [l.forwardZ, fwd.z], [l.upX, up.x], [l.upY, up.y], [l.upZ, up.z]];
      const first = !this.stepping; if (first) for (const [q] of v) q.cancelScheduledValues(0);
      for (const [q, x] of v) if (first || Math.abs(q.value - x) > 1e-5) q.value = x; // (all of them at first, moved or not: one only cancelled goes on being worked out per sample)
    } else if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02); l.positionY.setTargetAtTime(pos.y, t, 0.02); l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.02); l.forwardY.setTargetAtTime(fwd.y, t, 0.02); l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
      l.upX.setTargetAtTime(up.x, t, 0.02); l.upY.setTargetAtTime(up.y, t, 0.02); l.upZ.setTargetAtTime(up.z, t, 0.02);
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
    this.stepping = step; this.lpos = pos; const q = this.lis || (this.lis = { p: {}, f: {}, u: {} }); for (const [a, b] of [[q.p, pos], [q.f, fwd], [q.u, up]]) { a.x = b.x; a.y = b.y; a.z = b.z; }
    this.farAim();
  }
  // is a sound that runs on, and is turned up, within 12 m?
  nearLoop(p) { for (const q of this.running || []) if (q.v > 1e-3 && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 12) return true; return false; }
  // ---------- building blocks ----------
  src(buf, loop = false, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.playbackRate.value = rate; if (!loop) s.loopStart = 0; return s; }
  filt(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gain(v = 1) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
  // destination for a sound: positional or not
  out({ pos = null, vol = 1, occl = 0, rev = 1, bus = null, ref = 1.2, roll = 1.1, by = null, at = pos, well = by ? Math.max(rev, 2) : rev, inWall = false } = {}) {
    const ctx = this.ctx;
    const g = this.gain(by ? vol * by.g : vol);
    let node = g;
    if (by && by.fc < 15000) { const f = this.filt('lowpass', by.fc, 0.6); g.connect(f); node = f; }
    if (occl > 0) { const f = this.filt('lowpass', 2400 - occl * 1900, 0.7); g.connect(f); node = f; g.gain.value = vol * (1 - occl * 0.45); }
    let last = node;
    const S0 = this.lis && this.space, S = by && S0; if (S && by.slab) { const q = ctx.createStereoPanner(); q.pan.value = S.lean(by.x, by.z); node.connect(q); q.connect(by.slab > 0 ? S.over : S.under); return g; } // (through a slab: space.js)
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 80;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      node.connect(p); last = p;
    }
    last.connect(bus || this.sfx);
    // the stairwell's answer. Made in there, or by its open door: as much as goes in. Made anywhere else: as much of it as there is stairwell round you
    if (S0 && rev > 0) {
      const q = at && S0.into(at, inWall), fall = (d) => ref / (ref + roll * Math.max(0, d - ref)), bg = by ? by.g : 1, e = this.lis.p, here = pos ? fall(Math.hypot(pos.x - e.x, pos.y - e.y, pos.z - e.z)) : 1;
      const a = q ? well * 0.42 * q.s * fall(q.d) * (by ? 10 ** (-1.1 * q.n / 20) : 1) : 0;
      let b = rev * 0.6 * Math.sqrt(S0.share), c = b * bg * here; if (by && by.shaft && !(q && q.in)) { b = 1.2 / Math.max(1.2, by.d) / (0.55 * Math.max(0.15, S0.ear)) / here; c = b * bg * here; }
      if (Math.max(a, c) * vol * S0.ear > 0.006) { const s = this.gain(a > c ? a / bg : b); (a > c ? (by ? g : node) : last).connect(s); s.connect(S0.well); S0.stir(); }
    }
    if (rev > 0 && !(by && by.well) && !(S0 && S0.room < 0.03)) { const s = this.gain(rev * 0.6); last.connect(s); s.connect(this.revSend); }
    return g;
  }
  // one sound of the heartbeat, already rendered (heartbeat.js), at time t
  heartBeat(x, vol, t) {
    if (!this.ok || !this.heartBus) return;
    const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
    const s = this.src(b, false, 1), g = this.gain(vol);
    s.connect(g); g.connect(this.heartBus); s.start(Math.max(this.ctx.currentTime, t));
  }
  breathBuf(dest, t, inhale, effort, dur = null) {
    const sr = this.ctx.sampleRate, x = renderBreath(sr, { inhale, effort, dur });
    const b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
    const s = this.src(b, false, 1); s.connect(dest); s.start(t);
    return x.length / sr;
  }
  // a pencil on a pad, one stroke of it: soft and dull, more felt through the page than heard
  pencil(d, t, dur, k = 1) { this.noiseBurst(d, t, { dur, f: 1500 + Math.random() * 700, q: 0.8, vol: 0.035 * k, a: dur * 0.4, curve: 'lin' }); this.noiseBurst(d, t, { dur, f: 420, q: 0.7, vol: 0.03 * k, a: dur * 0.3, curve: 'lin' }); }
  noiseBurst(dest, t, { dur = 0.1, f = 1000, q = 1, type = 'bandpass', vol = 1, a = 0.002, buf, rate = 1, curve = 'exp' } = {}) {
    const s = this.src(buf || this.white, false, rate);
    const fl = this.filt(type, f, q);
    const g = this.gain(0);
    s.connect(fl); fl.connect(g); g.connect(dest);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    else g.gain.linearRampToValueAtTime(0, t + a + dur);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
    return { s, fl, g };
  }
  tone(dest, t, { f = 440, type = 'sine', dur = 0.2, vol = 0.5, a = 0.005, f2 = null, curve = 'exp' } = {}) {
    const o = this.osc(type, f);
    const g = this.gain(0);
    o.connect(g); g.connect(dest);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); else g.gain.linearRampToValueAtTime(0, t + a + dur);
    o.start(t); o.stop(t + a + dur + 0.05);
    return { o, g };
  }
  creak(dest, t, { dur = 0.8, f = 180, vol = 0.3, jitter = 0.4, bp = 900 } = {}) {
    // stick-slip hinge creak: sawtooth with irregular frequency and amplitude, through a resonant filter
    const o = this.osc('sawtooth', f);
    const fl = this.filt('bandpass', bp, 4);
    const fl2 = this.filt('peaking', bp * 2.3, 6); fl2.gain.value = 8;
    const g = this.gain(0);
    o.connect(fl); fl.connect(fl2); fl2.connect(g); g.connect(dest);
    const steps = Math.max(4, Math.floor(dur * 30));
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i <= steps; i++) {
      const tt = t + (dur * i) / steps;
      const env = Math.sin(Math.PI * (i / steps)) ** 0.6;
      o.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * jitter + Math.sin(i * 0.7) * 0.15), tt);
      g.gain.setValueAtTime(vol * env * (0.4 + Math.random() * 0.6), tt);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    o.start(t); o.stop(t + dur + 0.1);
  }
  clicks(dest, t, n, { spread = 0.05, f = 3000, vol = 0.4, dur = 0.015 } = {}) {
    for (let i = 0; i < n; i++) this.noiseBurst(dest, t + i * spread * (0.6 + Math.random() * 0.8), { dur, f: f * (0.8 + Math.random() * 0.4), q: 3, vol: vol * (0.6 + Math.random() * 0.4) });
  }
  thump(dest, t, { f = 70, vol = 0.8, dur = 0.25 } = {}) {
    this.tone(dest, t, { f, f2: f * 0.5, dur, vol, a: 0.003 });
    this.noiseBurst(dest, t, { dur: dur * 0.5, f: 300, type: 'lowpass', q: 0.7, vol: vol * 0.6 });
  }

  // a recording, from where its sound begins (a packed one has a little nothing in front, and how much is the browser's business). hit: or
  // so that the blow in it falls that many seconds from t
  clip(d, t, k, vol = 1, rate = 1, hit = null) {
    const b = this.tsBufs && this.tsBufs[k]; if (!b) return;
    if (b.from === undefined) { const x = b.getChannelData(0); let top = 0, i = 0, j = 0; for (const v of x) top = Math.max(top, Math.abs(v)); while (i < x.length - 1 && Math.abs(x[i]) < top * 0.012) i++; while (j < x.length - 1 && Math.abs(x[j]) < top * 0.45) j++; b.from = Math.max(0, i / b.sampleRate - 0.002); b.blow = j / b.sampleRate; }
    const s = this.src(b, false, rate), g = this.gain(vol); s.connect(g); g.connect(d); s.start(t, hit === null ? b.from : Math.max(0, b.blow - hit * rate));
  }

  // ---------- one-shots ----------
  play(name, o = {}) {
    if (!this.ok) return;
    if (this.away) return; // (nothing saved up to go off all at once when you're back)
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay || 0);
    // through: it comes to you the way sound does, round corners and through walls, or not at all (carry.js)
    const by = o.through && o.pos ? toYou(o.pos, o.through === true ? null : o.through) : null; if (o.through && o.pos && !by) return; if (this.ring) this.ring.play(name, o, by); // (deaf mode: ring.js)
    const d = this.out({ by, pos: by || o.pos, vol: o.vol ?? 1, occl: o.occl || 0, rev: o.rev ?? 1, ref: o.ref ?? 1.2, roll: o.roll ?? 1.1, bus: o.bus ? this[o.bus] : null, at: o.pos, well: o.well, inWall: Array.isArray(o.through) });
    const fn = this.sounds[name];
    if (fn) fn.call(this, d, t, o);
  }
  get sounds() {
    return SOUNDS;
  }

  // ---------- ambience ----------
  startAmbience() {
    const ctx = this.ctx;
    const mk = (buf, filters, vol) => {
      const s = this.src(buf, true);
      let n = s;
      for (const f of filters) { n.connect(f); n = f; }
      const g = this.gain(vol); n.connect(g); g.connect(this.amb);
      s.start(0, Math.random() * 2);
      return { s, g, f: filters };
    };
    // rain: hiss + body
    // outside: the rain itself; its body: the same rain, lower; inside: the rain on the glass, heard through it
    this.loops.rainHi = mk(this.rain, [this.filt('highpass', 160, 0.5), this.filt('lowpass', 7000, 0.5)], 0);
    this.loops.rainLo = mk(this.rain, [this.filt('highpass', 220, 0.7), this.filt('lowpass', 1400, 0.7)], 0);
    this.loops.rainIn = mk(this.rainGlass, [this.filt('highpass', 180, 0.7), this.filt('lowpass', 1500, 0.6), this.filt('peaking', 700, 1)], 0);
    this.loops.rainIn.f[2].gain.value = 3;
    // wind
    const wf = this.filt('bandpass', 350, 0.8);
    this.loops.wind = mk(this.pink, [wf], 0); this.loops.wind.bp = wf;
    // crickets out in the trees (a clear night): every source is positional and feeds this bus. The bus's
    // level and its lowpass (heard through glass indoors) follow where the player is; see placeCrickets
    {
      const lp = this.filt('lowpass', 20000, 0.6), g = this.gain(0);
      lp.connect(g); g.connect(this.amb);
      this.loops.crickets = { g, lp, f: [lp] };
      this.crFar = this.gain(1); this.crNear = this.gain(1); this.crFar.connect(lp); this.crNear.connect(lp); // (see cricketsUp)
    }
    // building air / room tone
    this.loops.room = mk(this.brown, [this.filt('lowpass', 180, 0.7)], 0.0);
    // electrical hum
    const hum = this.gain(0); hum.connect(this.amb);
    [60, 120, 180, 240].forEach((f, i) => { const o = this.osc(i === 0 ? 'sine' : 'triangle', f); const g = this.gain([0.5, 0.25, 0.12, 0.05][i]); o.connect(g); g.connect(hum); o.start(); });
    const buzz = this.filt('bandpass', 2400, 2); const bz = this.src(this.white, true); const bzg = this.gain(0.02); bz.connect(buzz); buzz.connect(bzg); bzg.connect(hum); bz.start();
    this.loops.hum = { g: hum };
    // server fans
    this.loops.fans = mk(this.pink, [this.filt('lowpass', 3200, 0.6), this.filt('peaking', 410, 2)], 0);
    this.loops.fans.f[1].gain.value = 6;
    // water drip / basement water ambience
    this.loops.water = mk(this.pink, [this.filt('bandpass', 1500, 0.8)], 0);
  }
  // a few milliseconds of building the cricket patches; call once a frame. all: finish now (tools)
  buildStep(ms = 4, all = false) {
    if (!this.ok || !this.cricketJobs) return;
    const t0 = performance.now();
    for (const j of this.cricketJobs) {
      if (j.buf) continue;
      let r;
      do r = j.it.next(); while (!r.done && (all || performance.now() - t0 < ms));
      if (!r.done) return;
      const b = this.ctx.createBuffer(1, r.value.length, this.ctx.sampleRate); b.copyToChannel(r.value, 0);
      j.buf = b;
      this.startCrickets();
      if (!all && performance.now() - t0 >= ms) return;
    }
  }
  // one looping source per spot, each a patch of insects, placed in the world so they come from the trees
  placeCrickets(spots) {
    if (!this.ok || !spots) return;
    this.cricketSpots = spots;
    this.startCrickets();
  }
  // a run beginning: the night comes up from nothing as the title's theme goes down, the far ones first and then the near
  // (each starts very slowly: a straight line up from silence is heard as a sound switched on)
  cricketsUp() {
    if (!this.ok || !this.crFar) return; const t = this.ctx.currentTime;
    for (const [g, at, long] of [[this.crFar.gain, 0.3, 5], [this.crNear.gain, 1.5, 5.5]]) {
      g.cancelScheduledValues(0); g.setValueAtTime(0, t); g.setValueAtTime(0, t + at);
      for (let i = 1; i <= 20; i++) g.linearRampToValueAtTime((i / 20) ** 2.2, t + at + long * i / 20);
    }
  }
  startCrickets() {
    const spots = this.cricketSpots; if (!spots || !this.cricketJobs) return;
    const near = this.cricketJobs.filter((j) => !j.far), far = this.cricketJobs.filter((j) => j.far);
    this.cricketOn = this.cricketOn || new Set();
    const ctx = this.ctx, bus = this.crNear, t = ctx.currentTime;
    const add = (pt, buf, far, i) => {
      const s = this.src(buf, true, 0.985 + ((i * 37) % 11) * 0.003), g = this.gain(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(far ? 0.9 : 1, t + 2.5); // (one whose patch is ready late comes in gently too) a slightly different speed each: no two loops line up
      s.connect(g); s.start(0, (i * 1.37) % buf.duration);
      if (far) {
        // the far ring needs no more than how loud in each ear. The browser's own panner worked that out afresh for every single
        // sample, for each of the sixteen; here it's once a frame, by the same sum, and comes out the same
        if (!this.farIn) { this.farIn = ctx.createChannelMerger(2); this.farIn.connect(this.crFar); this.farSet = []; }
        const l = this.gain(0), r = this.gain(0); g.connect(l); g.connect(r); l.connect(this.farIn, 0, 0); r.connect(this.farIn, 0, 1);
        this.farSet.push({ pt, l: l.gain, r: r.gain, vl: -1, vr: -1 }); this.farAim();
        return;
      }
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 1; p.maxDistance = 400;
      if (p.positionX) { p.positionX.value = pt.x; p.positionY.value = pt.y; p.positionZ.value = pt.z; } else p.setPosition(pt.x, pt.y, pt.z);
      g.connect(p); p.connect(bus);
    };
    spots.near.forEach((pt, i) => { const j = near[i % near.length]; if (j.buf && !this.cricketOn.has('n' + i)) { this.cricketOn.add('n' + i); add(pt, j.buf, false, i); } });
    spots.far.forEach((pt, i) => { const j = far[i % far.length]; if (j.buf && !this.cricketOn.has('f' + i)) { this.cricketOn.add('f' + i); add(pt, j.buf, true, i + 50); } });
  }
  // the far crickets in each ear, for where you are and which way you face: a panner's 'equalpower' and 'inverse' (reference 14 m)
  farAim() {
    const L = this.lis; if (!this.farSet || !L || this.loops.crickets.off) return;
    const t = this.ctx.currentTime, { p, f, u } = L, rx = f.y * u.z - f.z * u.y, ry = f.z * u.x - f.x * u.z, rz = f.x * u.y - f.y * u.x, rl = Math.hypot(rx, ry, rz) || 1;
    const ux = ry * f.z - rz * f.y, uy = rz * f.x - rx * f.z, uz = rx * f.y - ry * f.x; // up, squared to the way you face
    for (const s of this.farSet) {
      let x = s.pt.x - p.x, y = s.pt.y - p.y, z = s.pt.z - p.z; const d = Math.hypot(x, y, z) || 1, n = 1 / (Math.hypot(ux, uy, uz) || 1), k = (x * ux + y * uy + z * uz) * n;
      x -= k * ux * n; y -= k * uy * n; z -= k * uz * n;
      const m = Math.hypot(x, y, z) || 1, side = Math.max(-1, Math.min(1, (x * rx + y * ry + z * rz) / (rl * m))), a = (Math.asin(side) / Math.PI + 0.5) * Math.PI / 2, g = 14 / Math.max(14, d), vl = Math.cos(a) * g, vr = Math.sin(a) * g;
      if (Math.abs(vl - s.vl) > 2e-4 || s.vl < 0) { if (s.vl < 0) s.l.value = vl; else s.l.setTargetAtTime(vl, t, 0.02); s.vl = vl; }
      if (Math.abs(vr - s.vr) > 2e-4 || s.vr < 0) { if (s.vr < 0) s.r.value = vr; else s.r.setTargetAtTime(vr, t, 0.02); s.vr = vr; }
    }
  }
  cricketTone(f) { const c = this.ok && this.loops.crickets; if (c && !c.off) c.lp.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.5); }
  // how loud a bed is (called every frame). One that has faded right out is unplugged: turned down to nothing it was still
  // worked out in full, and the crickets alone, 43 of them placed round the woods, were two thirds of all the sound's work
  // down in the basement, enough to make a slow phone late with it, which is heard as crackling. Plugged in again at nothing,
  // it carries on from where it stopped
  setLoop(name, vol, tc = 0.4) {
    const l = this.ok && this.loops[name]; if (!l) return;
    const g = l.g.gain, t = this.ctx.currentTime;
    if (l.off) { if (vol < 1e-5) return; l.off = false; g.cancelScheduledValues(0); g.setValueAtTime(0, t); l.g.connect(this.amb); }
    else if (vol < 1e-5 && g.value < 1e-4 && this.ctx.state === 'running') { l.off = true; l.g.disconnect(); g.cancelScheduledValues(0); g.value = 0; return; }
    g.setTargetAtTime(vol, t, tc);
  }
  // (it used to bring up a drone as the monster came near, wherever you were: that told you what you couldn't have heard. What
  // you hear of it now is what it makes: mosound.js)
  setPresence() {}
  // the room round you, turned down while it's after you
  worldTo(v, tc = 0.6) { if (!this.ok || Math.abs((this.worldV ?? 1) - v) < 0.01) return; this.worldV = v; this.amb.gain.setTargetAtTime(v, this.ctx.currentTime, tc); }
  // everything but the monster drops to v at once, stays there, and comes back
  dip(v, tc, hold, back) { if (!this.ok) return; const g = this.boxG.gain, t = this.ctx.currentTime, up = 1 - 0.3 * (this.shutK || 0); g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); g.setTargetAtTime(up, t + hold, back); }
  // shut in somewhere: 0 not, 1 in steel with the door to
  shutIn(k) {
    if (!this.ok) return; this.shutK = k; const t = this.ctx.currentTime, to = (q, v) => q.setTargetAtTime(v, t, 0.09);
    to(this.boxHi.gain, -21 * k); to(this.boxLo.gain, 4.5 * k); to(this.mboxHi.gain, -9 * k); this.boxG.gain.cancelScheduledValues(t); to(this.boxG.gain, 1 - 0.3 * k);
  }
  // global duck (death etc). v: 1 normal, 0 silent
  chaseMix(on, tc = on ? 0.25 : 1) { if (this.ok && !!on !== !!this.chased) { this.chased = !!on; this.post.gain.setTargetAtTime(on ? 0.52 : 1, this.ctx.currentTime, tc); } }
  setDuck(v, tc = 0.05) { if (!this.ok) return; const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); }

  // persistent positional loop: returns handle {set(vol), pos(v), stop()}
  loop(kind, pos, vol = 1) {
    if (!this.ok) return { set() {}, move() {}, stop() {}, occl() {} };
    const ctx = this.ctx;
    const g = this.gain(0);
    const lp = this.filt('lowpass', 20000, 0.7);
    const p = ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1; p.maxDistance = 80;
    g.connect(lp); lp.connect(p); p.connect(this.sfx);
    const rs = this.gain(0.35); p.connect(rs); rs.connect(this.revSend);
    const nodes = [];
    const set = (v) => { p.positionX ? (p.positionX.value = v.x, p.positionY.value = v.y, p.positionZ.value = v.z) : p.setPosition(v.x, v.y, v.z); };
    set(pos);
    const L = LOOPS[kind];
    if (L) L.call(this, g, nodes);
    g.gain.setTargetAtTime(vol, ctx.currentTime, 0.3);
    const me = { v: vol, x: pos.x, y: pos.y, z: pos.z }; (this.running || (this.running = new Set())).add(me);
    return {
      set: (v, tc = 0.3) => { me.v = v; g.gain.setTargetAtTime(v, ctx.currentTime, tc); },
      move: (v) => { me.x = v.x; me.y = v.y; me.z = v.z; set(v); },
      occl: (o) => lp.frequency.setTargetAtTime(20000 - o * 19000, ctx.currentTime, 0.2),
      param: (k, v) => { for (const n of nodes) if (n.key === k) n.apply(v); },
      stop: (tc = 0.3) => { this.running.delete(me); g.gain.setTargetAtTime(0, ctx.currentTime, tc); setTimeout(() => nodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) {} }), 2000); },
    };
  }
}

// loops: build continuous sound into g, push stoppable nodes
const LOOPS = {
  generator(g, nodes) {
    const o = this.osc('sawtooth', 29.5); const o2 = this.osc('square', 59); const n = this.src(this.brown, true);
    // (its mechanical noise was a wide band round 900 Hz at half level, which read as a fan or static rather than
    // a diesel: now it's lower and quieter, under the engine's beat)
    const f = this.filt('lowpass', 240, 1); const g2 = this.gain(0.2); const nf = this.filt('bandpass', 520, 1.1); const ng = this.gain(0.28);
    const lfo = this.osc('sine', 14.7); const lg = this.gain(0.25); lfo.connect(lg);
    const am = this.gain(0.7); lg.connect(am.gain);
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(am); n.connect(nf); nf.connect(ng); ng.connect(am); am.connect(g);
    [o, o2, n, lfo].forEach((x) => x.start()); nodes.push(o, o2, n, lfo);
    // how fast it's turning, by the current it makes: 60 hertz is its working speed
    nodes.push({ key: 'hz', apply: (hz) => { const k = Math.max(0.5, hz / 60), t = this.ctx.currentTime; o.frequency.setTargetAtTime(29.5 * k, t, 0.05); o2.frequency.setTargetAtTime(59 * k, t, 0.05); lfo.frequency.setTargetAtTime(14.7 * k, t, 0.05); lg.gain.setTargetAtTime(0.25 + Math.min(0.2, Math.abs(1 - k) * 1.2), t, 0.1); } });
  },
  // the lift's doors going along: dry rollers rattling over a pitted track, the operator's hum behind them. (Catching, letting go and
  // dragging are sounds of their own, each as it happens: liftStick, liftFree, liftDrag)
  liftDoors(g, nodes) {
    const n = this.src(this.brown, true), lp = this.filt('lowpass', 190, 0.7), ng = this.gain(0.45); n.connect(lp); lp.connect(ng); ng.connect(g);
    const r = this.src(this.pink, true), bp = this.filt('bandpass', 1900, 1.8), rg = this.gain(0.6), lfo = this.osc('sawtooth', 17), lg = this.gain(0.6); r.connect(bp); bp.connect(rg); rg.connect(g); lfo.connect(lg); lg.connect(rg.gain);
    const o = this.osc('triangle', 74), og = this.gain(0.12); o.connect(og); og.connect(g);
    for (const q of [n, r, lfo, o]) { q.start(); nodes.push(q); }
  },
  motor(g, nodes) {
    const o = this.osc('sawtooth', 48); const f = this.filt('lowpass', 300, 1); const n = this.src(this.pink, true); const nf = this.filt('bandpass', 700, 1.2); const ng = this.gain(0.4);
    o.connect(f); f.connect(g); n.connect(nf); nf.connect(ng); ng.connect(g); o.start(); n.start(); nodes.push(o, n);
  },
  hum(g, nodes) {
    const o = this.osc('sine', 120); const o2 = this.osc('sine', 240); const g2 = this.gain(0.3); const n = this.src(this.white, true); const nf = this.filt('bandpass', 3800, 4); const ng = this.gain(0.03);
    o.connect(g); o2.connect(g2); g2.connect(g); n.connect(nf); nf.connect(ng); ng.connect(g); o.start(); o2.start(); n.start(); nodes.push(o, o2, n);
  },
  vending(g, nodes) {
    const o = this.osc('triangle', 100); const lf = this.filt('lowpass', 400, 1); const n = this.src(this.brown, true); const ng = this.gain(0.6);
    o.connect(lf); lf.connect(g); n.connect(ng); ng.connect(g); o.start(); n.start(); nodes.push(o, n);
  },
  fans(g, nodes) {
    const n = this.src(this.pink, true); const f = this.filt('lowpass', 4000, 0.5); const p = this.filt('peaking', 380, 3); p.gain.value = 9; const o = this.osc('sine', 190); const og = this.gain(0.05);
    n.connect(f); f.connect(p); p.connect(g); o.connect(og); og.connect(g); n.start(); o.start(); nodes.push(n, o);
  },
  water(g, nodes) {
    const n = this.src(this.pink, true); const f = this.filt('bandpass', 1100, 0.9); const lfo = this.osc('sine', 0.3); const lg = this.gain(300); lfo.connect(lg); lg.connect(f.frequency);
    n.connect(f); f.connect(g); n.start(); lfo.start(); nodes.push(n, lfo);
  },
  breath(g, nodes) { // monster breath: slow wet inhale/exhale
    const n = this.src(this.pink, true); const f = this.filt('bandpass', 520, 2.5); const f2 = this.filt('peaking', 1300, 4); f2.gain.value = 10;
    const am = this.gain(0); const lfo = this.osc('sine', 0.21); const lg = this.gain(0.5); lfo.connect(lg); lg.connect(am.gain);
    const dc = this.ctx.createConstantSource ? this.ctx.createConstantSource() : null;
    if (dc) { dc.offset.value = 0.35; dc.connect(am.gain); dc.start(); nodes.push(dc); }
    n.connect(f); f.connect(f2); f2.connect(am); am.connect(g); n.start(); lfo.start(); nodes.push(n, lfo);
  },
  rainRoof(g, nodes) { const n = this.src(this.rain, true); const f = this.filt('lowpass', 5000, 0.5); n.connect(f); f.connect(g); n.start(); nodes.push(n); },
  gondola(g, nodes) {
    const o = this.osc('sawtooth', 70); const f = this.filt('lowpass', 500, 2); const n = this.src(this.pink, true); const nf = this.filt('bandpass', 1800, 2); const ng = this.gain(0.25);
    o.connect(f); f.connect(g); n.connect(nf); nf.connect(ng); ng.connect(g); o.start(); n.start(); nodes.push(o, n);
  },
  neon(g, nodes) { const o = this.osc('sawtooth', 120); const f = this.filt('bandpass', 2400, 6); const gg = this.gain(0.15); o.connect(f); f.connect(gg); gg.connect(g); o.start(); nodes.push(o); },
  idle(g, nodes) { // car engine idle
    const o = this.osc('sawtooth', 26); const f = this.filt('lowpass', 160, 1.5); const lfo = this.osc('sine', 13); const lg = this.gain(0.3); const am = this.gain(0.7); lfo.connect(lg); lg.connect(am.gain);
    o.connect(f); f.connect(am); am.connect(g); o.start(); lfo.start(); nodes.push(o, lfo);
  },
};

const SOUNDS = {
  step(d, t, o) {
    if (this.feet && this.feet.play(d, t, o)) return; // the recordings. What follows is only for the first moments, before they're unpacked
    // each floor gets a small pool of steps at three paces, rendered as they're first needed (a couple of ms
    // each), then drawn from at random, never the same one twice running, each nudged in pitch
    // a crouched step (soft) has its own pool: it's a different step, not the same one turned down
    const lvl = o.soft ? 3 : (o.run || 0) < 0.25 ? 0 : (o.run || 0) < 0.75 ? 1 : 2, key = o.surface + lvl + (o.shoe || '');
    const pools = this.stepPools || (this.stepPools = new Map());
    let p = pools.get(key); if (!p) pools.set(key, p = { bufs: [], last: -1 });
    let i;
    if (p.bufs.length < 8) {
      const sr = this.ctx.sampleRate, x = renderStep(sr, o.surface, { v: 1, run: [0, 0.5, 1, 0][lvl], soft: lvl === 3 ? 1 : 0, foot: p.bufs.length & 1, shoe: o.shoe });
      const b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
      i = p.bufs.push(b) - 1;
    } else { i = Math.floor(Math.random() * (p.bufs.length - 1)); if (i >= p.last) i++; }
    p.last = i;
    const s = this.src(p.bufs[i], false, rr(0.96, 1.04)), g = this.gain((o.v ?? 1) * rr(0.9, 1.05));
    s.connect(g); g.connect(d); s.start(t);
  },
  mstep(d, t, o) { // monster: bare, heavy, soft
    const v = o.v ?? 1;
    this.noiseBurst(d, t, { dur: 0.09, f: 260, q: 0.7, type: 'lowpass', vol: 0.5 * v });
    this.noiseBurst(d, t + 0.01, { dur: 0.02, f: 1400, q: 1, vol: 0.12 * v });
    if (o.surface === 'water' || o.surface === 'puddle') this.noiseBurst(d, t, { dur: 0.25, f: 1000, q: 0.6, vol: 0.4 * v });
  },
  mdrag(d, t, o) { this.noiseBurst(d, t, { dur: 0.6 + Math.random() * 0.4, f: 1800, q: 0.5, vol: 0.12 * (o.v ?? 1), a: 0.2, curve: 'lin' }); },
  mclick(d, t, o) { this.clicks(d, t, 2 + Math.floor(Math.random() * 3), { spread: 0.04, f: 2200, vol: 0.35 * (o.v ?? 1), dur: 0.01 }); this.tone(d, t, { f: 180, dur: 0.05, vol: 0.1 }); },
  mjaw(d, t, o) { // wet stretching creak
    this.creak(d, t, { dur: o.dur || 1.4, f: 85, vol: 0.32 * (o.v ?? 1), jitter: 0.8, bp: 600 });
    for (let i = 0; i < 6; i++) this.noiseBurst(d, t + Math.random() * (o.dur || 1.4), { dur: 0.03, f: 900 + Math.random() * 700, q: 6, vol: 0.12 });
  },
  mbreath(d, t, o) {
    const v = o.v ?? 1;
    this.noiseBurst(d, t, { dur: 1.1, f: 500, q: 3, vol: 0.18 * v, a: 0.5, curve: 'lin', buf: this.pink });
    this.noiseBurst(d, t + 1.4, { dur: 1.4, f: 380, q: 2.5, vol: 0.14 * v, a: 0.2, curve: 'lin', buf: this.pink });
  },
  // a door: its handle ('open'), or home and latched ('shut'), and its hinges if they creak (creak; 'swing': them alone). See doorsnd.js, doors.js
  door(d, t, o) {
    if (o.creak) this.hinges.play(d, t + (o.what === 'open' ? 0.13 : 0.01), o.kind, o.dur ?? 0.9, o.quiet ? 0.5 : 1);
    if (o.what === 'swing') return;
    this.leaves.play(d, t, o.kind, o.what, o.quiet);
  },
  // getting into somewhere to hide, and out (hiding.js). mat: what it's made of; hard: in a hurry
  hideOpen(d, t, o) {
    const v = o.hard ? 1.05 : 0.62, r = () => 0.92 + Math.random() * 0.16;
    if (o.kind === 'desk' || o.mat === 'cloth' || o.mat === 'couch' || o.mat === 'desk') { // clothes and carpet, a knee, a knock on the underside
      for (let i = 0; i < 3; i++) this.noiseBurst(d, t + 0.02 + i * 0.13 * r(), { dur: 0.16, f: 700 * r(), q: 0.6, vol: 0.42 * v * r(), a: 0.05, curve: 'lin', buf: this.pink });
      this.thump(d, t + 0.16, { f: 95 * r(), vol: 0.3 * v, dur: 0.09 }); if (o.mat !== 'cloth' && o.mat !== 'couch') this.noiseBurst(d, t + 0.3 * r(), { dur: 0.06, f: 380, q: 1.2, vol: 0.6 * v }); return;
    }
    const metal = o.mat === 'metal';
    this.clicks(d, t, 2, { spread: 0.03, f: metal ? 2300 * r() : 1500 * r(), vol: 0.4 * v });
    if (metal) { this.noiseBurst(d, t + 0.02, { dur: 0.11, f: 420 * r(), q: 2.2, vol: 0.5 * v }); this.noiseBurst(d, t + 0.03, { dur: 0.16, f: 900 * r(), q: 1.6, vol: 0.18 * v, buf: this.pink }); }
    else this.noiseBurst(d, t + 0.02, { dur: 0.07, f: 420 * r(), q: 1, vol: 0.75 * v });
    this.hinges.play(d, t + 0.05, metal ? 'gate' : 'exec', o.hard ? 0.28 : 0.45, 0.35 * (o.hard ? 1 : 0.7));
  },
  hideShut(d, t, o) {
    const v = o.hard ? 1.05 : 0.6, r = () => 0.92 + Math.random() * 0.16;
    if (o.kind === 'desk' || o.mat === 'cloth' || o.mat === 'couch' || o.mat === 'desk') { this.noiseBurst(d, t, { dur: 0.22, f: 600 * r(), q: 0.6, vol: 0.34 * v, a: 0.06, curve: 'lin', buf: this.pink }); return; }
    const metal = o.mat === 'metal';
    this.thump(d, t, { f: (metal ? 105 : 80) * r(), vol: 0.55 * v, dur: 0.13 });
    if (metal) { this.noiseBurst(d, t, { dur: 0.13, f: 380 * r(), q: 2, vol: 0.6 * v }); this.noiseBurst(d, t + 0.01, { dur: 0.2, f: 820 * r(), q: 1.6, vol: 0.22 * v, buf: this.pink }); for (let i = 1; i < (o.hard ? 4 : 2); i++) this.noiseBurst(d, t + 0.05 * i * r(), { dur: 0.04, f: 640 * r(), q: 2, vol: 0.24 * v / i }); }
    else this.noiseBurst(d, t, { dur: 0.09, f: 400 * r(), q: 0.9, vol: 0.9 * v });
    this.clicks(d, t + 0.02, 1, { f: metal ? 2000 : 1500, vol: 0.3 * v });
  },
  locked(d, t) {
    for (let i = 0; i < 3; i++) { this.clicks(d, t + i * 0.11, 2, { spread: 0.02, f: 2200, vol: 0.4 }); this.thump(d, t + i * 0.11 + 0.02, { f: 110, vol: 0.25, dur: 0.06 }); }
  },
  blocked(d, t) { this.clicks(d, t, 1, { f: 2500, vol: 0.4 }); this.thump(d, t + 0.12, { f: 55, vol: 0.9, dur: 0.3 }); this.noiseBurst(d, t + 0.12, { dur: 0.2, f: 200, type: 'lowpass', vol: 0.4 }); },
  chain(d, t) { for (let i = 0; i < 9; i++) this.tone(d, t + 0.08 + i * 0.025 + Math.random() * 0.02, { f: 2600 + Math.random() * 2400, dur: 0.06, vol: 0.12, type: 'triangle' }); this.thump(d, t + 0.08, { f: 100, vol: 0.3, dur: 0.08 }); this.clicks(d, t, 2, { f: 2400, vol: 0.3 }); },
  beep(d, t) { this.tone(d, t, { f: 1760, dur: 0.09, vol: 0.18, type: 'square', curve: 'lin' }); },
  deny(d, t) { this.tone(d, t, { f: 420, dur: 0.16, vol: 0.16, type: 'square', curve: 'lin' }); this.tone(d, t + 0.2, { f: 330, dur: 0.22, vol: 0.16, type: 'square', curve: 'lin' }); },
  accept(d, t) { this.tone(d, t, { f: 1320, dur: 0.08, vol: 0.15, type: 'square', curve: 'lin' }); this.tone(d, t + 0.1, { f: 1760, dur: 0.14, vol: 0.15, type: 'square', curve: 'lin' }); },
  unlock(d, t) { this.clicks(d, t, 1, { f: 1800, vol: 0.5 }); this.thump(d, t, { f: 120, vol: 0.35, dur: 0.08 }); },
  key(d, t, o) { const f = [941, 697, 697, 697, 770, 770, 770, 852, 852, 852][o.n || 0] || 900; this.tone(d, t, { f, dur: 0.1, vol: 0.1, curve: 'lin' }); this.tone(d, t, { f: f * 1.37, dur: 0.1, vol: 0.08, curve: 'lin' }); this.clicks(d, t, 1, { f: 3500, vol: 0.2 }); },
  pickup(d, t) { this.noiseBurst(d, t, { dur: 0.18, f: 3000, q: 0.6, vol: 0.18, a: 0.03 }); this.clicks(d, t + 0.05, 2, { f: 2600, vol: 0.18 }); },
  keys(d, t) { for (let i = 0; i < 7; i++) this.tone(d, t + Math.random() * 0.25, { f: 3000 + Math.random() * 3000, dur: 0.07, vol: 0.08, type: 'triangle' }); },
  // a sheet of paper handled: one soft rustle with a little crinkle in it, its loudest part at the start.
  // (it used to be eight separate high clicks spread over a third of a second: a ratchet, or a gear winding)
  paper(d, t) {
    this.noiseBurst(d, t, { dur: 0.16, f: 2600, q: 0.5, vol: 0.16, a: 0.004 });
    this.noiseBurst(d, t + 0.02, { dur: 0.08, f: 5200, q: 0.8, vol: 0.05, a: 0.006 });
  },
  // the bag opened or closed: a short soft fabric rustle and the weight shifting, nothing mechanical
  bag(d, t) {
    this.noiseBurst(d, t, { dur: 0.14, f: 1400, q: 0.45, vol: 0.2, a: 0.004 });
    this.noiseBurst(d, t, { dur: 0.1, f: 3200, q: 0.6, vol: 0.06, a: 0.004 });
    this.noiseBurst(d, t, { dur: 0.08, f: 240, type: 'lowpass', q: 0.7, vol: 0.18, a: 0.003 });
  },
  // a task done (objectives.js), on paper: a warm chord, rolled up slowly and left to ring. Soft-edged tones with hardly any overtones,
  // and a lowpass over the lot, so there's no click at the start of it and nothing bright or fizzy in it
  taskDone(d, t, o) {
    this.pencil(d, t, 0.07); this.pencil(d, t + 0.09, 0.15); for (let i = 0, w = t + 0.3; i < (o.lines || 1); i++, w += 0.36) this.pencil(d, w, 0.26); // the tick, and the pen through each line
    const lp = this.filt('lowpass', 1500, 0.4); lp.connect(d);
    // D, A, D, F sharp, A, and an E over the top: open and settled
    [[146.83, 0.24, 0], [220, 0.23, 0.05], [293.66, 0.22, 0.1], [369.99, 0.19, 0.155], [440, 0.16, 0.215], [659.26, 0.08, 0.29]].forEach(([f, v, w], i) => {
      const L = 2.5 - i * 0.16;
      this.tone(lp, t + w, { f, dur: L, vol: v, a: 0.03 }); this.tone(lp, t + w, { f: f * 1.0025, dur: L * 0.9, vol: v * 0.4, a: 0.05 });
      this.tone(lp, t + w, { f: f * 2, dur: L * 0.4, vol: v * 0.13, a: 0.02 });
    });
  },
  // a new one: two low notes, felt rather than heard
  taskNew(d, t, o) {
    for (let w = 0.12, e = 0.12 + (o.secs || 0.8); w < e;) { const n = 0.05 + Math.random() * 0.07; this.pencil(d, t + w, n, 0.7); w += n + 0.02 + (Math.random() < 0.2 ? 0.09 : 0); } // written down
    const lp = this.filt('lowpass', 1200, 0.4); lp.connect(d);
    [[220, 0.25, 0], [329.63, 0.22, 0.13]].forEach(([f, v, w]) => { this.tone(lp, t + w, { f, dur: 0.75, vol: v, a: 0.025 }); this.tone(lp, t + w, { f: f * 2, dur: 0.3, vol: v * 0.12, a: 0.02 }); });
  },
  clack(d, t) { this.noiseBurst(d, t, { dur: 0.03, f: 2000, q: 0.6, vol: 0.9 }); this.thump(d, t, { f: 80, vol: 0.9, dur: 0.18 }); this.tone(d, t, { f: 640, dur: 0.12, vol: 0.12, type: 'triangle' }); },
  tubeOn(d, t) { for (let i = 0; i < 5; i++) this.clicks(d, t + i * 0.12 + Math.random() * 0.1, 1, { f: 4000, vol: 0.18 }); this.tone(d, t + 0.6, { f: 120, dur: 1.2, vol: 0.05, type: 'sawtooth', a: 0.1, curve: 'lin' }); },
  ding(d, t) { [1046, 1569, 2093, 2637].forEach((f, i) => this.tone(d, t, { f, dur: 1.8 - i * 0.3, vol: [0.18, 0.08, 0.05, 0.03][i] })); },
  // the lift's doors: the operator taking up, and the two leaves let go of each other (or turned back). Their running along the track is
  // a loop (liftDoors) as loud as they're quick; and home, the two rubber edges meeting and the lock dropping in behind them
  elevDoor(d, t) { this.thump(d, t, { f: 150, vol: 0.16, dur: 0.07 }); this.tone(d, t, { f: 62 * rr(0.97, 1.03), f2: 96, dur: 0.5, vol: 0.1, type: 'triangle', a: 0.08, curve: 'lin' }); this.thump(d, t + 0.06, { f: 420, vol: 0.05, dur: 0.03 }); }
  // rust catching: a knock as it stops dead, metal crying out under the pull, and the leaf chattering in its track till it lets go
  ,liftStick(d, t, o) {
    const T = o.dur || 0.4; this.thump(d, t, { f: 165, vol: 0.3, dur: 0.06 }); this.tone(d, t, { f: 410 * rr(0.95, 1.05), f2: 395, dur: 0.16, vol: 0.05, type: 'triangle' });
    this.hinges.play(d, t + 0.02, 'gate', T * 1.5, 1.5); for (let q = 0.04, i = 0; q < T; q += 1 / 13.2, i++) this.noiseBurst(d, t + q * rr(0.97, 1.03), { dur: 0.018, f: 900 * rr(0.8, 1.3), q: 1.6, vol: 0.5 + 0.7 * q / T });
  }
  ,liftFree(d, t) { this.thump(d, t, { f: 118, vol: 0.5, dur: 0.1 }); this.noiseBurst(d, t, { dur: 0.03, f: 1700, q: 0.8, vol: 0.45 }); for (const [f, v, q] of [[532, 0.07, 0.22], [1287, 0.04, 0.14], [2110, 0.02, 0.09]]) this.tone(d, t, { f: f * rr(0.97, 1.03), dur: q, vol: v, type: 'triangle' }); }
  ,liftDrag(d, t, o) { this.hinges.play(d, t, Math.random() < 0.5 ? 'fire' : 'steel', o.dur || 0.3, 0.9); }
  ,elevShut(d, t) { this.thump(d, t, { f: 84, vol: 0.5, dur: 0.14 }); this.thump(d, t + 0.015, { f: 240, vol: 0.16, dur: 0.05 }); this.thump(d, t + 0.19, { f: 620, vol: 0.09, dur: 0.025 }); this.thump(d, t + 0.215, { f: 310, vol: 0.12, dur: 0.04 }); },
  shutter(d, t, o) {
    const dur = o.dur || 3;
    const n = this.src(this.white, true); const f = this.filt('bandpass', 1200, 0.7); const g = this.gain(0);
    n.connect(f); f.connect(g); g.connect(d);
    for (let i = 0; i < dur * 20; i++) g.gain.setValueAtTime(0.15 + Math.random() * 0.25, t + i / 20);
    g.gain.setValueAtTime(0, t + dur); n.start(t); n.stop(t + dur + 0.1);
    this.tone(d, t, { f: 180, dur, vol: 0.08, type: 'sawtooth', a: 0.2, curve: 'lin' });
    this.thump(d, t + dur, { f: 60, vol: 1, dur: 0.5 }); this.clicks(d, t + dur, 8, { spread: 0.03, f: 2000, vol: 0.5 });
  },
  glass(d, t) {
    this.noiseBurst(d, t, { dur: 0.4, f: 4000, q: 0.4, vol: 1 }); this.thump(d, t, { f: 90, vol: 0.6, dur: 0.15 });
    for (let i = 0; i < 40; i++) this.tone(d, t + 0.05 + Math.random() * 1.4, { f: 2500 + Math.random() * 6000, dur: 0.05 + Math.random() * 0.15, vol: 0.06 + Math.random() * 0.08, type: 'triangle' });
  },
  // metal giving under a load, or a tight hinge (creakbank.js)
  creak(d, t, o) { this.hinges.play(d, t, 'steel', o.dur || 0.45, 0.42); },
  pry(d, t, o) { this.hinges.play(d, t, 'fire', o.dur || 1.5, 0.6); this.clicks(d, t, 4, { spread: 0.3, f: 1500, vol: 0.4 }); },
  pop(d, t) { this.thump(d, t, { f: 70, vol: 1, dur: 0.3 }); this.noiseBurst(d, t, { dur: 0.15, f: 2500, q: 0.8, vol: 0.8 }); this.tone(d, t, { f: 900, dur: 0.4, vol: 0.12, type: 'triangle' }); },
  drywall(d, t) { for (let i = 0; i < 6; i++) { this.thump(d, t + Math.random() * 0.3, { f: 70 + Math.random() * 40, vol: 0.6, dur: 0.15 }); this.noiseBurst(d, t + Math.random() * 0.4, { dur: 0.3, f: 1200, q: 0.5, vol: 0.4 }); } for (let i = 0; i < 12; i++) this.noiseBurst(d, t + 0.3 + Math.random() * 1.2, { dur: 0.03, f: 3000, q: 1, vol: 0.12 }); },
  valve(d, t, o) { this.hinges.play(d, t, 'gate', o.dur || 1, 0.5); },
  gurgle(d, t, o) { for (let i = 0; i < 30; i++) this.tone(d, t + Math.random() * (o.dur || 3), { f: 150 + Math.random() * 300, f2: 300 + Math.random() * 400, dur: 0.06, vol: 0.12 }); this.noiseBurst(d, t, { dur: o.dur || 3, f: 500, q: 1, vol: 0.12, a: 0.5, curve: 'lin', buf: this.pink }); },
  // a limit switch's sounder: two low, soft notes
  limit(d, t) { for (const [k, f] of [[0, 520], [0.2, 415]]) this.tone(d, t + k, { f, dur: 0.17, vol: 0.13, type: 'triangle' }); },
  // something heavy swung through the air
  swing(d, t) { this.noiseBurst(d, t, { dur: 0.16, f: 420, q: 0.8, vol: 0.35 }); },
  // the priming lever: a heavy steel handle hitting its stop (o.light: the softer knock back at REST)
  leverClunk(d, t, o) {
    const k = o.light ? 0.45 : 1;
    this.noiseBurst(d, t, { dur: 0.018, f: 900, type: 'lowpass', q: 0.7, vol: 1.0 * k });
    this.thump(d, t, { f: o.light ? 110 : 72, vol: 1.0 * k, dur: o.light ? 0.08 : 0.17 });
    this.tone(d, t, { f: 340 * rr(0.96, 1.04), dur: 0.1, vol: 0.16 * k, type: 'triangle' });
    this.tone(d, t + 0.002, { f: 1130 * rr(0.96, 1.04), dur: 0.05, vol: 0.07 * k });
  },
  leverTick(d, t) { this.noiseBurst(d, t, { dur: 0.005, f: 3200, type: 'highpass', q: 0.7, vol: 0.35 }); this.tone(d, t, { f: 2300 * rr(0.95, 1.05), dur: 0.02, vol: 0.05 }); },
  pump(d, t) { this.clicks(d, t, 1, { f: 1500, vol: 0.4 }); this.noiseBurst(d, t + 0.05, { dur: 0.25, f: 700, q: 1.5, vol: 0.3 }); this.tone(d, t + 0.1, { f: 200, f2: 120, dur: 0.15, vol: 0.12 }); },
  crank(d, t, o) { // generator crank: rhythmic low chugs
    const n = o.n || 8;
    for (let i = 0; i < n; i++) { const tt = t + i * 0.13; this.thump(d, tt, { f: 50, vol: 0.5, dur: 0.1 }); this.noiseBurst(d, tt, { dur: 0.08, f: 500, q: 1, vol: 0.2 }); }
    this.tone(d, t, { f: 300, dur: n * 0.13, vol: 0.06, type: 'sawtooth', curve: 'lin' });
  },
  sputter(d, t) { for (let i = 0; i < 6; i++) { this.thump(d, t + i * 0.09 + Math.random() * 0.05, { f: 45, vol: 0.7, dur: 0.12 }); this.noiseBurst(d, t + i * 0.09, { dur: 0.1, f: 300, type: 'lowpass', vol: 0.5 }); } },
  thunder(d, t, o) {
    const v = o.v ?? 1;
    const s = this.src(this.brown, false, 0.6 + Math.random() * 0.3); const f = this.filt('lowpass', 220, 0.6); const g = this.gain(0);
    s.connect(f); f.connect(g); g.connect(d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 1.2, t + 0.15 + Math.random() * 0.3);
    for (let i = 1; i < 10; i++) g.gain.linearRampToValueAtTime(v * (1 - i / 10) * (0.5 + Math.random() * 0.8), t + i * 0.35);
    g.gain.linearRampToValueAtTime(0, t + 4); s.start(t); s.stop(t + 4.2);
    if (o.close) this.noiseBurst(d, t, { dur: 0.6, f: 1800, q: 0.3, vol: v * 0.6 });
  },
  creakBuilding(d, t) { this.creak(d, t, { dur: 1.5 + Math.random(), f: 40 + Math.random() * 30, vol: 0.2, jitter: 0.6, bp: 300 + Math.random() * 300 }); },
  // a drop falling into standing water: the small slap of it landing, then the bubble it traps ringing up in
  // pitch for a few tens of milliseconds ("plip"), a little different every time
  drip(d, t) {
    this.noiseBurst(d, t, { dur: 0.012, f: 3200 + Math.random() * 1500, q: 0.8, vol: 0.05 });
    const f = rr(700, 1100);
    this.tone(d, t + 0.004, { f, f2: f * rr(2.1, 2.9), dur: rr(0.035, 0.06), vol: rr(0.09, 0.14), a: 0.002 });
  },
  knock(d, t) { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { this.thump(d, t + i * 0.18, { f: 140, vol: 0.4, dur: 0.12 }); this.tone(d, t + i * 0.18, { f: 820, dur: 0.3, vol: 0.06, type: 'triangle' }); } },
  gasp(d, t) { this.noiseBurst(d, t, { dur: 0.35, f: 1500, q: 1.2, vol: 0.4, a: 0.03, buf: this.pink }); this.noiseBurst(d, t, { dur: 0.25, f: 700, q: 2, vol: 0.2, a: 0.03 }); },
  // the player out of breath: each breath rendered fresh (see breath.js), so it never repeats or chuffs
  breathOut(d, t, o) { this.breathBuf(d, t, false, o.effort ?? 0.5, o.dur ?? null); },
  breathIn(d, t, o) { this.breathBuf(d, t, true, o.effort ?? 0.5, o.dur ?? null); },
  // The heartbeat. It used to be a loud 52 Hz sine with a 5 ms attack: laptop and phone speakers can't play that
  // low, and a loud enough try at it makes them rattle and crackle. Now the beat sits higher (where small speakers
  // work), with a softer start and a muffled thump on top, and much less of the deep part
  // (once the new heartbeat in heartbeat.js is on, this one stays quiet: heart.js plays it instead)
  heart(d, t, o) {
    if (HEARTBEAT_ON) return;
    const v = o.v ?? 1;
    for (const [dt, k] of [[0, 1], [0.17, 0.78]]) {
      this.tone(d, t + dt, { f: 78, f2: 58, dur: 0.13, vol: 0.3 * v * k, a: 0.014 });
      this.tone(d, t + dt, { f: 156, f2: 116, dur: 0.09, vol: 0.15 * v * k, a: 0.012 });
      this.noiseBurst(d, t + dt, { dur: 0.08, f: 220, type: 'lowpass', q: 0.7, vol: 0.2 * v * k, a: 0.01, buf: this.brown });
    }
  },
  plastic(d, t) { for (let i = 0; i < 10; i++) this.noiseBurst(d, t + i * 0.04 + Math.random() * 0.04, { dur: 0.05, f: 3500 + Math.random() * 3000, q: 1.5, vol: 0.16 }); },
  shelf(d, t, o) {
    const dur = o.dur || 2;
    for (let i = 0; i < dur * 9; i++) this.clicks(d, t + i / 9, 1, { f: 2200, vol: 0.25 });
    this.noiseBurst(d, t, { dur, f: 180, type: 'lowpass', vol: 0.5, a: 0.2, curve: 'lin', buf: this.brown });
    this.thump(d, t + dur, { f: 70, vol: 0.6, dur: 0.3 });
  },
  // server fans winding down / spinning up: filtered noise sweeping, plus a motor whine
  fanDown(d, t) {
    const n = this.noiseBurst(d, t, { dur: 3.2, f: 1800, q: 1.2, vol: 0.32, a: 0.01, curve: 'lin' });
    n.fl.frequency.setValueAtTime(1800, t); n.fl.frequency.exponentialRampToValueAtTime(160, t + 3.2);
    this.tone(d, t, { f: 900, f2: 60, dur: 3.0, vol: 0.05, type: 'triangle', curve: 'lin' });
  },
  fanUp(d, t) {
    const n = this.noiseBurst(d, t, { dur: 3.0, f: 200, q: 1.2, vol: 0.34, a: 1.2, curve: 'lin' });
    n.fl.frequency.setValueAtTime(200, t); n.fl.frequency.exponentialRampToValueAtTime(2200, t + 1.6);
    this.tone(d, t, { f: 80, f2: 1100, dur: 1.8, vol: 0.05, type: 'triangle', a: 0.4, curve: 'lin' });
  },
  keyclick(d, t, o) { const n = o.n || 1; for (let i = 0; i < n; i++) { const tt = t + i * (0.09 + Math.random() * 0.07); this.clicks(d, tt, 1, { f: 2600 + Math.random() * 900, vol: 0.22, dur: 0.012 }); this.thump(d, tt, { f: 210, vol: 0.06, dur: 0.03 }); } },
  drawer(d, t, o) { const dur = o.dur || 0.5; this.noiseBurst(d, t, { dur, f: 520, q: 0.9, vol: 0.32, a: 0.06, curve: 'lin', buf: this.brown }); this.noiseBurst(d, t, { dur, f: 1900, q: 1.4, vol: 0.06, a: 0.05 }); this.thump(d, t + dur, { f: 110, vol: 0.35, dur: 0.08 }); this.clicks(d, t + dur, 2, { spread: 0.02, f: 1600, vol: 0.2 }); },
  maglock(d, t) { this.thump(d, t, { f: 55, vol: 1.0, dur: 0.25 }); this.clicks(d, t, 1, { f: 900, vol: 0.5 }); this.tone(d, t, { f: 60, dur: 0.5, vol: 0.08, type: 'sawtooth', curve: 'lin' }); },
  operator(d, t, o) { const dur = o.dur || 3; this.tone(d, t, { f: 82, f2: 96, dur, vol: 0.07, type: 'sawtooth', a: 0.15, curve: 'lin' }); this.noiseBurst(d, t, { dur, f: 700, q: 2, vol: 0.06, a: 0.2, curve: 'lin' }); this.thump(d, t + dur, { f: 90, vol: 0.2, dur: 0.1 }); },
  upsBeep(d, t) { this.tone(d, t, { f: 2050, dur: 0.22, vol: 0.06, type: 'square', curve: 'lin' }); },
  keyturn(d, t) { this.clicks(d, t, 2, { spread: 0.08, f: 2600, vol: 0.35 }); this.thump(d, t + 0.08, { f: 300, vol: 0.12, dur: 0.04 }); },
  contactor(d, t) { this.thump(d, t, { f: 70, vol: 0.8, dur: 0.15 }); this.clicks(d, t, 2, { spread: 0.01, f: 1500, vol: 0.6 }); this.tone(d, t + 0.05, { f: 120, dur: 0.6, vol: 0.05, type: 'sawtooth', curve: 'lin' }); },
  unplug(d, t) { this.clicks(d, t, 2, { spread: 0.03, f: 1800, vol: 0.4 }); this.thump(d, t, { f: 160, vol: 0.2, dur: 0.05 }); },
  alarmBeep(d, t) { for (let i = 0; i < 3; i++) this.tone(d, t + i * 0.25, { f: 2900, dur: 0.12, vol: 0.12, type: 'square', curve: 'lin' }); },
  rattle(d, t) { for (let i = 0; i < 6; i++) this.clicks(d, t + i * 0.05, 1, { f: 1400, vol: 0.4 }); this.thump(d, t, { f: 80, vol: 0.4, dur: 0.1 }); },
  // the tripod turnstile, from a real recording (turnstileClips.js): o.kind 'turn' (the ratchet as the arm goes
  // round, started when it starts turning) or 'stop' (the last click as it lands on its stop). o.node gets the
  // playing source, so a turn that springs back can be faded out
  turnstile(d, t, o) {
    const buf = this.tsBufs && this.tsBufs[o.kind === 'turn' ? 'turn' : 'stop'];
    if (!buf) return;
    const s = this.src(buf, false, rr(0.98, 1.02)), g = this.gain(rr(0.92, 1.0));
    s.connect(g); g.connect(d); s.start(t);
    o.node = { s, g };
  },
  // the generator's breaker and its relief valve, recorded (panelClips.js). Under the breaker, the cabinet it's bolted to: a low knock you
  // feel, and its sheet steel, which is the part of it a phone can play
  brkOn(d, t, o) { const k = o.hit ?? 0.05; this.clip(d, t, 'brkOn', 1.7, rr(0.98, 1.02), k); this.thump(d, t + k, { f: 62, vol: 0.62, dur: 0.34 }); this.thump(d, t + k, { f: 150, vol: 0.4, dur: 0.2 }); this.noiseBurst(d, t + k + 0.004, { dur: 0.26, f: 520, q: 1.6, vol: 0.5 }); },
  brkTrip(d, t) { this.clip(d, t, 'brkTrip', 1, rr(0.98, 1.02)); this.thump(d, t + 0.03, { f: 78, vol: 0.6, dur: 0.2 }); },
  brkBack(d, t) { this.clip(d, t, 'brkBack', 0.9, rr(0.96, 1.04)); },
  brkLoad(d, t) { this.clip(d, t, 'brkLoad' + (1 + Math.floor(Math.random() * 3)), 0.8, rr(0.94, 1.06)); },
  brkArc(d, t) { this.clip(d, t, 'brkArc', 1, rr(0.95, 1.05)); },
  vent(d, t) { this.clip(d, t, 'vent', 1, rr(0.97, 1.03)); },
  tear(d, t) { for (let i = 0; i < 14; i++) this.noiseBurst(d, t + i * 0.025, { dur: 0.03, f: 2500 + Math.random() * 2500, q: 1, vol: 0.18 }); },
  climb(d, t) { this.thump(d, t, { f: 90, vol: 0.4, dur: 0.12 }); this.noiseBurst(d, t + 0.1, { dur: 0.3, f: 1800, q: 0.6, vol: 0.2 }); this.thump(d, t + 0.4, { f: 70, vol: 0.5, dur: 0.15 }); },
  tile(d, t) { this.noiseBurst(d, t, { dur: 0.2, f: 1500, q: 0.6, vol: 0.25 }); this.clicks(d, t, 3, { f: 2500, vol: 0.2 }); },
  bang(d, t) { this.thump(d, t, { f: 60, vol: 1, dur: 0.4 }); this.noiseBurst(d, t, { dur: 0.25, f: 1200, q: 0.6, vol: 0.6 }); },
  buzz(d, t, o) { this.tone(d, t, { f: 110, dur: o.dur || 0.4, vol: 0.12, type: 'sawtooth', curve: 'lin' }); },
  sting(d, t) { // low distorted swell for death cut (not a jump scare stinger: very low)
    this.tone(d, t, { f: 30, f2: 22, dur: 2.5, vol: 0.5, a: 0.4, curve: 'lin' });
  },
  hit(d, t) { this.thump(d, t, { f: 50, vol: 1, dur: 0.6 }); },
  wiper(d, t) { this.noiseBurst(d, t, { dur: 0.4, f: 1000, q: 2, vol: 0.06, a: 0.1, curve: 'lin' }); },
  lighter(d, t) { this.clicks(d, t, 1, { f: 3200, vol: 0.25 }); },
  flash(d, t, o) { this.clicks(d, t, 1, { f: o.on ? 2600 : 2200, vol: 0.3, dur: 0.012 }); this.tone(d, t, { f: o.on ? 1900 : 1500, dur: 0.02, vol: 0.05 }); },
};
