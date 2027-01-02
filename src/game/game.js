// Game flow: title, play, pause, power, checkpoints, ambience, death and respawn.
import { Ring } from './ring.js';
import { Edges } from './edges.js';
import { HIDING } from './hiding.js';
import { BASEMENT, PEOPLE, ROOF, ROOF_Y } from '../world/tower.js';
import { lampTick } from '../world/litroom.js';
import * as THREE from 'three';
import { G, floorName } from './state.js';
import { arrowHome, setupArrow } from './arrow.js';
import { input } from './input.js';
import { M } from '../render/materials.js';
import { updateTweens, wait, tween } from './things.js';
import { roofChain, westExit } from '../levels/stairdoors.js';
import { STAIR as S } from '../world/mapdraw.js';
import { pryable } from './pry.js';
import { clamp, damp, lerp, smooth } from '../util.js';
import { youSay } from './earshot.js';
import { hasAudioSession } from './pwa.js';
import * as Save from './save.js';
import { keep } from './save.js';
import { goals } from './goals.js';
import { objectives } from './objectives.js';
import { met, noPower, tryLine } from './met.js';
import { makeWay, SAFE } from '../levels/bay.js';
import { recallPowered } from '../levels/recall.js';

const $ = (id) => document.getElementById(id);
const _up = new THREE.Vector3();

// brightness slider 0..1 -> a gamma on the dark end of the picture only (the renderer hands mid-tones and
// highlights back unchanged): 0 deepens the shadows (1.35), 0.5 is neutral, 1 lifts them (0.55). The low end
// used to reach 1.6 on the whole picture, which crushed everything, mid-tones included
export const brightGamma = (b) => (b < 0.5 ? 1 + (0.5 - b) * 0.7 : 1 - (b - 0.5) * 0.9);
// the two calibration squares, as display values at neutral: the first is the darkest detail the game
// means you to see (keep it just visible), the second is darker than anything that matters (keep it hidden)
export const CALIB_TONE = 0.04, CALIB_HIDE = 0.013;
export const DEFAULT_SETTINGS = { sensN: 6, vol: 0.8, bright2: 0.5, scale: 1, shadow: true, invert: false, crouchToggle: false, partner: false, preset: 'high', shadowQ: 'high', glow: true, lens: true, grain: true, fps: false, inSilent: false, deaf: false };
// graphics presets: what each sets. High is the game as it was made; Ultra adds sharper shadows
export const PRESETS = {
  low: { scale: 0.7, shadowQ: 'low', glow: false, lens: false },
  medium: { scale: 0.85, shadowQ: 'low', glow: true, lens: true },
  high: { scale: 1, shadowQ: 'high', glow: true, lens: true },
  ultra: { scale: 1, shadowQ: 'ultra', glow: true, lens: true },
};
const SHADOW_MAP = { low: 512, high: 1024, ultra: 2048 };

// the crickets' bus level outside (see cricketBus)
const CRICKETS = 0.14;
const SECRETS = ['tran', 'cred', 'transcript', 'ref', 'haverly']; // the notes the ending counts
const UP_NIGHT = 7; // how much more of the night sky's light there is on the floors with windows all round
const HOLD = 4.4; // seconds after Continue before anything moves: the view coming up, then three, two, one
export class Game {
  constructor() {
    this.titleT = 0;
    this.powerK = 0;
    this.lastZoneKind = null;
    this.paused = false;
    this.settings = { ...DEFAULT_SETTINGS };
    this.checkT = 0;
    this.started = false;
  }
  init() {
    const { world, player } = G;
    const ext = world.ext;
    const lobby = world.floors.get(0);
    // the lobby's side door: a fire exit, with no handle on the outside. The way in is the service bay, at the foot of the ramp
    const side = lobby.doors.find((d) => d.name === 'side');
    ext.doors.push(side);
    side.lock = { type: 'exit' };
    side.interactable.enabled = () => !G.flag('sealed');
    const bay = world.floors.get(BASEMENT), way = makeWay(ext);
    way.curtain(ext.group, way.y, 47.62); way.curtain(bay.group, 0, 47.4);
    keep('bay.way', { save: () => (!way.shut && way.target > way.ajar ? 1 : undefined), load: () => way.set(1, false), reset: () => way.set(way.ajar, false) });
    world.elev.onDead = noPower; world.elev.onBadge = () => { if (G.flag('proof')) met('exec'); tryLine('badge', ['It needs a badge for that floor.']); };
    world.elev.onHeld = () => { met('hold'); if (this.heldT === undefined || G.t - this.heldT > 25) { this.heldT = G.t; youSay(['It says it\'s on hold.', 'It\'s still on hold.'][this.heldN = ((this.heldN ?? -1) + 1) % 2], 4); } };
    for (const s of world.stairs) { roofChain(s); if (s.place.id === 'B') westExit(s); }
    this.setupPry();
    // exit signs run on battery
    M('em_exit').emissiveIntensity = 1.5;
    player.setPose(27.5, -0.15, -41.3, Math.PI + 0.22); // (a little towards the service entrance's lit sign)
    player.zone = world.zoneFor(player.pos, ext.zone);
    // caught, or starting again: the office by the bay, behind its partition, where nothing can reach you
    G.checkpoint = { L: BASEMENT, x: SAFE.you[0], y: BASEMENT * 4, z: SAFE.you[1], yaw: 0 };
    this.loadSettings();
    this.wireUI();
    G.state = 'title';
  }
  setupPry() {
    const st = G.world.stair;
    // People & Culture's stair doors: a full filing cabinet across each, on the floor's side (levels/jam.js). A crowbar walks it clear; the door's
    // then there to open like any other
    for (const w of G.world.stairs) {
      const d10 = w.door(PEOPLE);
      if (!d10) continue;
      const pos = () => ({ x: w.place.doorX, y: PEOPLE * 4 + 1, z: w.place.doorZ });
      const jam = () => { const f = G.world.floors.get(PEOPLE); return f && f.jams && f.jams[w.id]; };
      if (jam()) jam().ready();
      const it = pryable(d10.interactable, {
        sec: 3.4, pos, noise: 18,
        can: () => G.has('crowbar') && d10.lock && d10.lock.type === 'jammed',
        onTick: (k) => { const j = jam(); if (j) j.lever(k); },
        onDone: () => { d10.lock = null; d10.theta = 0; const f10 = G.world.floors.get(PEOPLE); if (f10 && f10.def.onDoorPried) f10.def.onDoorPried(f10, w.place); },
      }), begin = it.onHoldStart;
      it.onHoldStart = () => { begin(); const j = jam(), p = G.player.pos; if (j) j.start(d10.sideOf(p.x, p.z)); };
    }
    // roof door: padlocked chain through the push bar, stair side
    const dR = st.door(ROOF);
    if (dR) {
      const pos = () => ({ x: 18.6, y: ROOF_Y + 1, z: 20.5 });
      pryable(dR.interactable, {
        sec: 2.2, pos,
        can: () => G.has('crowbar') && dR.lock && dR.lock.type === 'chain',
        onDone: () => { dR.lock = null; G.audio.play('chain', { pos: pos(), vol: 1.2 }); G.audio.play('bang', { pos: pos(), vol: 0.5, delay: 0.15 }); if (st.onRoofChain) st.onRoofChain(); },
      });
    }
  }
  // ---------------- settings & menus ----------------
  loadSettings() {
    let saved = null;
    try { saved = localStorage.getItem('headcount.settings'); Object.assign(this.settings, JSON.parse(saved || '{}')); } catch (e) { /* ignore */ }
    // phones once started at render scale 0.8; they now get full graphics like a computer (the slider still
    // lowers it). A phone that kept the old 0.8 goes back to full, once
    if (input.touchMode && !this.settings.phoneHD) { if (this.settings.scale === 0.8 || !saved) this.settings.scale = 1; this.settings.phoneHD = true; }
    // older saves had only a shadows on/off box
    let hadQ = true; try { hadQ = !saved || !!JSON.parse(saved).shadowQ; } catch (e) { /* ignore */ }
    if (!hadQ) this.settings.shadowQ = this.settings.shadow === false ? 'off' : 'high';
    // a phone starts at full quality: Ultra
    let hadPreset = false; try { hadPreset = !!(saved && JSON.parse(saved).preset); } catch (e) { /* ignore */ }
    if (!hadPreset && input.touchMode) Object.assign(this.settings, PRESETS.ultra, { preset: 'ultra' });
    const s = this.settings;
    // older saves kept the raw multiplier
    if (s.sens !== undefined && s.sensN === undefined) s.sensN = Math.min(10, Math.max(1, s.sens / 0.4));
    delete s.sens;
    // older saves kept brightness as an exposure multiplier (0.7..1.5, which barely changed the dark parts)
    if (s.bright !== undefined && s.bright2 === undefined) s.bright2 = Math.min(1, Math.max(0, 0.5 + (s.bright - 1) * 0.6));
    delete s.bright;
    $('sSens').value = s.sensN; $('sVol').value = s.vol; $('sBright').value = s.bright2; $('sScale').value = s.scale;
    $('sInvert').checked = s.invert; $('sCrouch').checked = !!s.crouchToggle; $('sInSilent').checked = !!s.inSilent; $('sDeaf').checked = !!s.deaf;
    // only an iPhone or iPad mutes a web page in silent mode, and lets it say otherwise
    $('sInSilentRow').classList.toggle('hidden', !(input.touchMode && hasAudioSession()));
    this.refreshGfx();
    this.applySettings();
  }
  applySettings() {
    const s = this.settings;
    input.sens = s.sensN * 0.4; input.invert = s.invert; input.crouchToggle = !!s.crouchToggle;
    $('sSensN').textContent = (+s.sensN).toFixed(1);
    G.audio.setVolume(s.vol); G.audio.setInSilent(!!s.inSilent);
    if (!!s.deaf !== !!G.audio.ring) { if (s.deaf) { G.audio.ring = new Ring(); G.audio.edges = new Edges(); } else { G.audio.ring.remove(); G.audio.edges.remove(); G.audio.ring = G.audio.edges = null; } }
    // brightness lifts or sinks the dark end of the picture (a display gamma after tone mapping), which is
    // what decides whether you can see into shadows. Multiplying exposure, as before, hardly moved them.
    const gm = brightGamma(s.bright2);
    G.renderer.uniforms.exposure.value = 1;
    G.renderer.uniforms.gamma.value = this.gammaBase = gm; // (hiding.js bends it a little while you're shut in)
    // the calibration square is drawn with the same curve: its inner square is a dark tone from the game,
    // so it vanishes when the slider is low and shows when it's high, exactly as the shadows do
    const sq = document.querySelectorAll('.calibbox span');
    sq.forEach((el, i) => { const v = 255 * Math.pow(i ? CALIB_HIDE : CALIB_TONE, gm); el.style.background = `rgb(${v.toFixed(2)},${v.toFixed(2)},${v.toFixed(2)})`; });
    if (G.renderer.scale !== s.scale) G.renderer.setScale(s.scale);
    // graphics
    s.shadow = s.shadowQ !== 'off';
    const sp = G.flashlight.spot;
    sp.castShadow = s.shadow;
    const ms = SHADOW_MAP[s.shadowQ] || 1024;
    if (sp.shadow.mapSize.x !== ms) { sp.shadow.mapSize.set(ms, ms); if (sp.shadow.map) { sp.shadow.map.dispose(); sp.shadow.map = null; } }
    const U = G.renderer.uniforms;
    G.renderer.bloom = s.glow !== false;
    U.aberr.value = s.lens === false ? 0 : 0.012; U.warp.value = s.lens === false ? 0 : 0.03;
    U.grain.value = s.grain === false ? 0 : 0.06;
    for (const id of ['sSens', 'sVol', 'sBright', 'sScale']) { const e = $(id); e.style.setProperty('--v', ((e.value - e.min) / (e.max - e.min)).toFixed(3)); } // (how much of its row of blocks is lit)
    if ($('sScaleN')) $('sScaleN').textContent = Math.round(s.scale * 100) + '%';
    const fe = $('fps'); if (fe) fe.classList.toggle('show', !!s.fps);
    // the AI partner is chosen on the start screen: off unless you turn it on
    document.body.classList.toggle('partnerOn', !!s.partner);
    if ($('partnerBtn')) $('partnerBtn').textContent = 'AI partner (Clyde): ' + (s.partner ? 'On' : 'Off');
    try { localStorage.setItem('headcount.settings', JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  // the graphics controls show what the settings are
  refreshGfx() {
    const s = this.settings;
    $('sPreset').value = s.preset || 'custom'; $('sScale').value = s.scale; $('sShadowQ').value = s.shadowQ || 'high';
    $('sGlow').checked = s.glow !== false; $('sLens').checked = s.lens !== false; $('sGrain').checked = s.grain !== false; $('sFps').checked = !!s.fps;
  }
  wireUI() {
    const s = this.settings; setupArrow();
    const bind = (id, k, f = parseFloat) => $(id).addEventListener('input', (e) => { s[k] = e.target.type === 'checkbox' ? e.target.checked : f(e.target.value); this.applySettings(); });
    bind('sSens', 'sensN'); bind('sVol', 'vol'); bind('sBright', 'bright2');
    $('sScale').addEventListener('input', (e) => { s.scale = parseFloat(e.target.value); s.preset = 'custom'; this.refreshGfx(); this.applySettings(); });
    bind('sInvert', 'invert'); bind('sCrouch', 'crouchToggle'); bind('sInSilent', 'inSilent'); bind('sDeaf', 'deaf');
    // graphics: the preset sets the rest; changing any of the rest makes it Custom
    $('sPreset').addEventListener('change', (e) => { const p = PRESETS[e.target.value]; s.preset = e.target.value; if (p) Object.assign(s, p); this.refreshGfx(); this.applySettings(); });
    const gfx = (id, k, read) => $(id).addEventListener(id === 'sScale' ? 'input' : 'change', (e) => { s[k] = read(e.target); s.preset = 'custom'; this.refreshGfx(); this.applySettings(); });
    gfx('sShadowQ', 'shadowQ', (t) => t.value); gfx('sGlow', 'glow', (t) => t.checked); gfx('sLens', 'lens', (t) => t.checked);
    $('sGrain').addEventListener('change', (e) => { s.grain = e.target.checked; this.applySettings(); });
    $('sFps').addEventListener('change', (e) => { s.fps = e.target.checked; this.applySettings(); });
    // fullscreen: the browser's own (Safari needs the webkit names). The box follows the real state, since
    // Esc or the browser can leave fullscreen without asking us; Alt+Enter toggles it in game
    const doc = document, root = document.documentElement;
    const fsEl = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
    const fsOK = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen);
    if (!fsOK) $('sFullRow').classList.add('hidden');
    this.setFullscreen = (on) => {
      try {
        if (on && !fsEl()) {
          const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
          if (p && p.catch) p.catch(() => { $('sFull').checked = !!fsEl(); });
          // a browser can also turn the request down without a word: the box goes back to what's true
          setTimeout(() => { $('sFull').checked = !!fsEl(); }, 1500);
        }
        else if (!on && fsEl()) { const p = (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); if (p && p.catch) p.catch(() => {}); }
      } catch (e) { $('sFull').checked = !!fsEl(); }
    };
    const onFs = () => {
      $('sFull').checked = !!fsEl();
      G.renderer.resize();
      if (fsEl()) input.lockKeys();
      // entering from the keyboard mid-game: the browser may drop the mouse lock on the way in, and a page
      // in fullscreen may take it back without another click
      if (fsEl() && G.state === 'play' && !this.paused && !input.locked && !input.touchMode) input.lock();
    };
    doc.addEventListener('fullscreenchange', onFs); doc.addEventListener('webkitfullscreenchange', onFs);
    $('sFull').addEventListener('change', (e) => this.setFullscreen(e.target.checked));
    window.addEventListener('keydown', (e) => { if (e.code === 'Enter' && e.altKey && fsOK) { e.preventDefault(); this.setFullscreen(!fsEl()); } });
    // Default: every setting back as it ships (fullscreen is the browser's, so it's left as it is); the small
    // one by the squares puts back only the brightness
    const refresh = () => { $('sSens').value = s.sensN; $('sVol').value = s.vol; $('sBright').value = s.bright2; $('sInvert').checked = s.invert; $('sCrouch').checked = !!s.crouchToggle; $('sInSilent').checked = !!s.inSilent; $('sDeaf').checked = !!s.deaf; this.refreshGfx(); this.applySettings(); };
    $('defaultsBtn').addEventListener('click', () => { Object.assign(s, DEFAULT_SETTINGS); s.phoneHD = true; if (input.touchMode) Object.assign(s, PRESETS.ultra, { preset: 'ultra' }); refresh(); });
    $('brightDefault').addEventListener('click', () => { s.bright2 = DEFAULT_SETTINGS.bright2; refresh(); });
    // New game starts there and then, unless it would wipe a run you could go back to: then it asks first
    $('startBtn').addEventListener('click', () => { if (this.saved) { $('newAsk').classList.remove('hidden'); arrowHome('#newAsk'); } else this.begin(); });
    $('contBtn').addEventListener('click', () => { if (this.saved) this.begin(this.saved); });
    $('newYes').addEventListener('click', () => { $('newAsk').classList.add('hidden'); this.begin(); });
    $('newNo').addEventListener('click', () => $('newAsk').classList.add('hidden'));
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.started) $('newAsk').classList.add('hidden'); });
    $('partnerBtn').addEventListener('click', () => { if (this.started) return; s.partner = !s.partner; this.applySettings(); });
    $('resumeBtn').addEventListener('click', () => this.resume());
    $('menuBtn').addEventListener('click', () => this.toMenu());
    $('restartBtn').addEventListener('click', () => { this.resume(); this.holdT = 0; this.respawn(true); });
    $('titleSettings').addEventListener('click', () => { this.settingsFromTitle = true; this.pauseHead('Settings'); $('title').classList.add('hidden'); $('pause').classList.remove('hidden'); $('restartBtn').classList.add('hidden'); this.menuButton(false); $('resumeBtn').textContent = 'Back'; arrowHome('#pause'); });
    $('clickcatch').addEventListener('click', () => { input.lock(); });
    // H: the controls, any time in play. The game pauses behind them
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyH' || e.repeat || !this.started || input.touchMode) return;
      if (this.controlsOpen) this.closeControls(); else if (G.state === 'play' && !this.paused) this.openControls();
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.controlsOpen) this.closeControls(); });
    $('controlsBack').addEventListener('click', () => this.closeControls());
    $('controlsBtn').addEventListener('click', () => { $('pause').classList.add('hidden'); this.controlsFromPause = true; this.openControls(); });
    input.onLockChange = (locked) => {
      if (locked) { $('clickcatch').classList.add('hidden'); $('pause').classList.add('hidden'); this.paused = false; this.sound(0.1); return; }
      if (this.controlsOpen) return;
      if (G.state === 'play' || G.state === 'cut') this.pause();
    };
    input.onLetGo = () => { if (G.partner) G.partner.closeWheel(false); }; // (without picking anything)
    input.playing = () => (G.state === 'play' || G.state === 'cut') && !this.paused && this.started;
    // a phone's call, its app switcher or its notifications over the game: it waits, even while it can still be seen
    window.addEventListener('blur', () => { if (input.touchMode && (G.state === 'play' || G.state === 'cut') && !this.paused && this.started && !G.debug) this.pause(); });
    // Ctrl+W: the run is kept whatever they answer, and the game waits behind the question
    input.onLeaveAsked = () => { Save.saveNow(); this.pause(); };
    input.still = () => this.holdT > 0 && G.state === 'play'; // (the countdown: nothing you press does anything, but pause)
    input.onPauseButton = () => { if ((G.state === 'play' || G.state === 'cut') && !this.paused) this.pause(); };
    // the page going out of sight may be the last it hears: keep the run first
    document.addEventListener('visibilitychange', () => { if (document.hidden) Save.saveNow(); });
    window.addEventListener('pagehide', () => Save.saveNow());
    document.addEventListener('freeze', () => Save.saveNow());
    document.addEventListener('visibilitychange', () => { if (document.hidden && (G.state === 'play' || G.state === 'cut') && !this.paused && this.started && !G.debug) this.pause(); });
    document.addEventListener('pointerlockerror', () => { if (G.state === 'play' && !this.paused) $('clickcatch').classList.remove('hidden'); });
  }
  showTitle() {
    $('title').classList.remove('hidden');
    G.state = 'title';
    this.waitForTap();
    const { save, bad } = Save.look();
    this.saved = save || null;
    $('contBtn').classList.toggle('off', !save); arrowHome('#title'); $('saveNote').classList.toggle('show', !!bad);
    $('contInfo').textContent = $('newAskInfo').textContent = save ? Save.ago(save) : '';
  }
  // before the menu, once a launch: the name, and a tap, since a phone plays nothing until there's been one. It brings the theme in
  // and then the menu, still under this for its first moment: a second tap right after chooses nothing on it
  waitForTap() {
    if (this.tapped) return; this.tapped = true;
    if (G.debug && !/[?&]tap\b/.test(location.search)) return; // (the tests go straight to the menu, all but the one for this)
    const tap = $('tapOn'), title = $('title'); tap.classList.remove('hidden'); title.classList.add('hidden');
    const go = (e) => {
      if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(Control|Meta|Alt|Shift|Tab)/.test(e.key))) return;
      e.preventDefault(); e.stopPropagation(); tap.removeEventListener('click', go); window.removeEventListener('keydown', go, true);
      G.audio.init(); this.applySettings(); G.audio.theme(true);
      tap.classList.add('gone'); title.classList.remove('hidden'); title.classList.add('coming');
      requestAnimationFrame(() => requestAnimationFrame(() => title.classList.add('here')));
      setTimeout(() => tap.classList.add('hidden'), 800); setTimeout(() => title.classList.remove('coming', 'here'), 1700);
    };
    tap.addEventListener('click', go); window.addEventListener('keydown', go, true);
  }
  // saved: the run to carry on with. Without one, from the beginning (and whatever was kept is gone)
  begin(saved = null) {
    if (this.started) return;
    this.started = true;
    if (!saved) { Save.clearSave(); this.firstHint(); } else this.settings.partner = !!saved.pa;
    G.audio.init(); G.audio.theme(false);
    if (G.world.ext) { G.audio.placeCrickets(G.world.ext.cricketSpots); G.audio.cricketsUp(); }
    this.applySettings();
    if (input.touchMode) {
      // phones: take the whole screen, sideways, where the browser allows it
      try {
        const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
        const p = rq && rq.call(el, { navigationUI: 'hide' });
        const lockO = () => { try { const o = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (o && o.catch) o.catch(() => {}); } catch (e) { /* ignore */ } };
        if (p && p.then) p.then(lockO, () => {}); else lockO();
      } catch (e) { /* ignore */ }
    }
    input.lock();
    $('title').classList.add('hidden');
    if (saved) { try { Save.apply(saved); } catch (e) { Save.giveUp(e); return; } } else if (G.partner) G.partner.enable(this.settings.partner);
    G.ui.fadeBlack(1, 0);
    G.state = 'play';
    if (saved) {
      this.holdT = HOLD; this.sound(0.01);
    }
    this.duck = 1;
    G.player.updateCamera(0);
    wait(saved ? 0.2 : 0.4, () => G.ui.fadeBlack(0, saved ? 1300 : 2600));
    if (saved) return;
    // your own first words, in the same caption as anything else you say, once the view has come up
    wait(2.2, () => { if (G.state === 'play') youSay('Okay. We find one of those session files, and then we get out of here.', 4.2); });
  }
  frontLine() { if (G.flag('saidFront')) return; G.setFlag('saidFront'); youSay('Yeah, the front doors are chained.', 3); }
  // debug: teleport
  tp(x, y, z, yaw = G.player.yaw, pitch = 0) {
    const p = G.player;
    p.setPose(x, y, z, yaw, pitch);
    p.zone = G.world.zoneFor(p.pos, p.zone);
    p.eye = p.forced ?? 1.62;
    p.updateCamera(0);
  }
  // debug: point the view at a world position, and press E on whatever that hits
  aim(x, y, z) {
    const p = G.player, e = p.eyePos(new THREE.Vector3());
    const dx = x - e.x, dy = y - e.y, dz = z - e.z;
    p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    p.updateCamera(0);
  }
  press() {
    const t = G.interact.target;
    if (!t) return 'none';
    t.use();
    const q = typeof t.pos === 'function' ? t.pos() : t.pos;
    return 'used ' + [q.x, q.y, q.z].map((v) => v.toFixed(2)).join(',');
  }
  // test/debug entry without pointer lock
  startHeadless() {
    this.started = true; G.debug = true;
    $('title').classList.add('hidden');
    G.state = 'play';
  }
  openControls() {
    arrowHome('#controls');
    this.controlsOpen = true; if (!this.settingsFromTitle) this.paused = true;
    input.letGo();
    $('controls').classList.remove('hidden');
    G.audio.setDuck(0.25, 0.2);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  closeControls() {
    this.controlsOpen = false;
    $('controls').classList.add('hidden');
    // opened from the pause menu: back to it; otherwise straight back into the game
    if (this.controlsFromPause || this.settingsFromTitle) { this.controlsFromPause = false; $('pause').classList.remove('hidden'); return; }
    this.paused = false;
    this.sound(0.2);
    input.lock();
  }
  // a first play gets one line, no box: how to find the controls. It fades on its own
  firstHint() {
    if (input.touchMode) return;
    try { if (localStorage.getItem('hc_hintH')) return; localStorage.setItem('hc_hintH', '1'); } catch (e) { /* private mode: show it anyway */ }
    const el = $('hintH');
    setTimeout(() => { el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 4600); }, 1800);
  }
  pause() {
    if (G.debug && !input.locked && !this.paused && !this.settingsFromTitle) { if (!this.wantPause) return; }
    this.paused = true; input.letGo(); this.pauseHead('Paused');
    $('pause').classList.remove('hidden'); $('restartBtn').classList.remove('hidden'); this.menuButton(true); $('resumeBtn').textContent = 'Resume'; arrowHome('#pause');
    G.audio.setDuck(0.25, 0.2);
  }
  resume() {
    // a phone stops the sound while the game is in the background: the tap on Resume starts it again
    if (G.audio) G.audio.wake();
    if (this.settingsFromTitle) {
      this.settingsFromTitle = false;
      $('pause').classList.add('hidden'); $('title').classList.remove('hidden');
      return;
    }
    $('pause').classList.add('hidden');
    this.paused = false;
    this.sound(0.2);
    input.lock();
  }
  // back to the title, from the menu opened in a run. The run is kept first, just as it is when the game is closed, and Continue
  // puts it back to the step, so it gets you out of nothing. A run can only be put back into a building nothing has happened
  // in yet, so the way there is a fresh page. Where the device won't keep it (no room, or storage switched off) leaving would
  // lose the run: it says so, and only a second press goes
  pauseHead(what) { $('pauseT').textContent = what; $('pause').classList.toggle('set', what !== 'Paused'); $('pset').scrollTop = 0; }
  menuButton(on) { $('menuBtn').classList.toggle('hidden', !on); $('menuBtn').textContent = 'Return to menu'; $('menuNote').classList.remove('show'); this.leaveAnyway = false; }
  toMenu() {
    if (this.leaving) return;
    if (!Save.saveNow() && Save.toLose() && !this.leaveAnyway) {
      this.leaveAnyway = true; $('menuBtn').textContent = 'Leave anyway';
      $('menuNote').textContent = 'This device won\'t let the game save, so leaving now would lose your run.'; $('menuNote').classList.add('show');
      return;
    }
    this.leaving = true; G.audio.setDuck(0, 0.03);
    $('loadbar').firstElementChild.style.width = '0'; $('loadpct').textContent = '0%'; $('loading').classList.remove('hidden', 'off');
    setTimeout(() => location.reload(), 160); // (the sound gets that long to go, so it doesn't end in a click)
  }
  // ---------------- power ----------------
  powerOn() {
    if (G.flag('power')) return;
    G.setFlag('power'); recallPowered();
    this.powerT = 0;
    for (const f of G.world.floors.values()) { if (f.def.onPower) f.def.onPower(f); if (f.onPower) f.onPower(); }
    if (G.world.elev && G.world.elev.drawInd) { G.world.elev.drawInd(floorName(G.world.elev.level)); G.world.elev.recall(); }
    G.audio.play('clack', { vol: 0.5, rev: 1 });
    G.audio.play('tubeOn', { vol: 0.6, delay: 0.3 });
  }
  // the crickets' bus level where the player is. The sources are positional (they fade with distance on
  // their own); this is how much of them gets in: all of it outside, a little through the glass on the
  // lowest floors, none higher up or underground. (tools/crickets.mjs measures the result.)
  cricketBus(zone) {
    if (zone === 'outside') return CRICKETS;
    let m = /^high(-?\d+)$/.exec(zone); if (m) return CRICKETS * Math.max(0.25, 0.8 - +m[1] * 0.025);
    m = /^floor(-?\d+)$/.exec(zone); if (m) { const L = +m[1]; return L >= 0 && L <= 3 ? CRICKETS * [0.5, 0.2, 0.08, 0.03][L] : 0; }
    m = /^stair(-?\d+)$/.exec(zone); if (m) { const L = +m[1]; return L >= 0 && L <= 1 ? CRICKETS * 0.05 : 0; }
    return 0;
  }
  // ---------------- checkpoints & death ----------------
  // (you always come back in the safe room, by the bay: the user's call)
  updateCheckpoint() {}
  respawn(fromMenu = false) {
    const p = G.player, c = G.checkpoint;
    G.ui.fadeBlack(1, fromMenu ? 300 : 0);
    const go = () => {
      HIDING.release();
      G.world.special = null; if (G.roofST && G.roofST.back) G.roofST.back();
      p.camAnim = null; p.lockMove = false; p.lockLook = false; p.lookLimit = null; p.forced = null;
      p.setPose(c.x, c.y, c.z, c.yaw);
      p.zone = G.world.zoneFor(p.pos, p.zone);
      p.fear = 0; p.stamina = 1; p.exhausted = false;
      if (G.partner) G.partner.onRespawn(c);
      G.ui.closeNote();
      if (G.monster) G.monster.onPlayerRespawn(c);
      if (G.director) G.director.onRespawn();
      if (G.heart) G.heart.reset();
      if (G.audio.mo) G.audio.mo.reset();
      G.state = 'play';
      this.duck = 1; G.audio.setDuck(1, 1.5); G.audio.blareEnd(0, 0.05);
      G.renderer.uniforms.redTint.value = 0;
      wait(0.6, () => G.ui.fadeBlack(0, 2200));
    };
    if (fromMenu) wait(0.35, go); else go();
  }
  // ---------------- ending ----------------
  ending() {
    if (G.state === 'end') return;
    G.state = 'end';
    Save.stopSaving(); // it's over: nothing to go back to
    const off = G.flag('indexOff');
    const found = SECRETS.filter((k) => G.secrets[k]).length;
    const t = Math.floor(this.playT || 0), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
    const hh = mm >= 60 ? Math.floor(mm / 60) + ':' + String(mm % 60).padStart(2, '0') : String(mm);
    $('endText').innerHTML = `<div class="tbox"><div class="lname" role="img" aria-label="HEADCOUNT"><i></i></div></div>`
      + `<div class="ecount"><span>IN BUILDING</span><b>${off ? 0 : 1}</b></div>`
      + `<div class="efoot"><div class="small">${G.flag('proof') ? 'You got the session file out.' : 'The session file is still in there.'}</div>`
      + `<div class="small">${found} / ${SECRETS.length} &nbsp;·&nbsp; ${hh}:${ss}</div></div>`
      + `<div id="againBtn" class="mi on hidden">Begin again</div>`;
    G.audio.setDuck(0.0, 2.2);
    const el = $('ending');
    el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      try { document.exitPointerLock(); } catch (e) { /* ignore */ }
      const b = $('againBtn'); b.classList.remove('hidden');
      b.addEventListener('click', () => location.reload());
    }, 7000);
  }
  // ---------------- ambience ----------------
  ambience(dt) {
    const A = G.audio; if (!A.ok) return;
    const p = G.player, z = p.zone;
    const k = z ? z.kind : 'outside';
    const L = Math.round(p.pos.y / 4);
    const pw = G.flag('power');
    let v = { rainHi: 0.0, rainLo: 0.0, rainIn: 0, wind: 0, room: 0.12, hum: 0, fans: 0, water: 0 };
    if (k === 'outside') v = { ...v, rainHi: 0.058, rainLo: 0.025, wind: 0.04, room: 0 };
    else if (k === 'gondola') v = { ...v, rainHi: 0.12, rainLo: 0.04, wind: 0.5, room: 0 };
    else if (k === 'stair') v = { ...v, rainIn: (0.03 + Math.max(0, L) * 0.004) * 0.32, wind: 0.015 + Math.max(0, L) * 0.004, room: 0.22, hum: pw ? 0.01 : 0 };
    else if (k === 'elev') v = { ...v, room: 0.18, hum: 0.025 };
    else if (k === 'floor' || k === 'plenum') {
      const f = z.floor, def = f ? f.def : {};
      if (L >= 0) v = { ...v, rainIn: (0.16 + Math.min(L, ROOF) * 0.006) * 0.08, rainHi: 0.006, wind: 0.02 + L * 0.006, room: 0.12, hum: pw ? 0.012 : 0 };
      else v = { ...v, room: 0.3, hum: pw ? 0.03 : 0 };
      if (def.amb) Object.assign(v, typeof def.amb === 'function' ? def.amb(p.pos) : def.amb);
    }
    if (L >= ROOF && k !== 'stair') { v.wind = 0.55; v.rainHi = 0.1; v.rainLo = 0.036; v.rainIn = 0; }
    if (!G.rain) {
      // a clear, still night: no rain anywhere, no wind but a breath of it on the roof, and the crickets out
      // in the trees, loud outside, faint through the glass near the ground, gone higher up and below
      const out = k === 'outside' || k === 'gondola' || L >= ROOF; A.outdoors = out && k !== 'stair';
      v.rainHi = 0; v.rainLo = 0; v.rainIn = 0;
      v.wind = L >= ROOF && k !== 'stair' ? 0.12 : k === 'gondola' ? 0.1 : 0;
      // (the loop's own level is 0.12 rms: 0.065 puts them near -42 dB outside, under the footsteps at about -29)
      v.crickets = this.cricketBus(k === 'outside' ? 'outside' : out ? 'high' + L : k === 'floor' ? 'floor' + L : k === 'stair' ? 'stair' + L : 'none');
      // heard through the glass and the walls indoors: only the low part of them gets in
      if (A.cricketTone) A.cricketTone(out ? 20000 : 1600);
    } else v.crickets = 0;
    const lightningDuck = 1;
    for (const key in v) A.setLoop(key, v[key] * lightningDuck, 0.6);
    // the room's answer. A stairwell has its own (space.js): well inside one, where you hear none of any room, the next floor's is put ready
    const rz = z && z.kind === 'stair' ? (A.space && A.space.share > 0.95 || !this.lastReverb) && G.world.zones.get(z.level) : z;
    if (rz && rz.reverb && rz.reverb !== this.lastReverb) { this.lastReverb = rz.reverb; A.setReverb(rz.reverb, rz.wet ?? 0.3); }
    // occasional building sounds: settling, distant knocks. Not tied to the monster. (There were drips here too,
    // from a random spot round you on the basement floors: a drip with nothing dripping. The drip on B2 now comes
    // from its leak; see b2.js)
    this.ambT = (this.ambT ?? 12) - dt;
    if (this.ambT <= 0 && k !== 'outside') {
      this.ambT = 9 + Math.random() * 22;
      const ang = Math.random() * Math.PI * 2, d = 8 + Math.random() * 14;
      const pos = { x: p.pos.x + Math.cos(ang) * d, y: p.pos.y + (Math.random() - 0.4) * 4, z: p.pos.z + Math.sin(ang) * d };
      const r = Math.random();
      if (r < 0.45) A.play('creakBuilding', { pos, vol: 0.5 });
      else if (r < 0.9) A.play('knock', { pos, vol: 0.18, occl: 0.8 });
      else A.play('creakBuilding', { pos, vol: 0.3 });
    }
  }
  // ---------------- per-frame ----------------
  // after Continue on the title, every time, and only then (closing a menu goes straight on: the user, Dec 2026): once the view is
  // up, three, two, one. Until then it's a still picture: nothing moves, you, it, Clyde, the doors, the clocks and the view
  // included, and what's pressed or dragged meanwhile is thrown away. So closing and opening the game again gains nobody a step, and where it is
  // when you come back is where it was
  holding(dt) {
    if (!(this.holdT > 0)) return false;
    this.holdT -= dt; this.held = (this.held || 0) + dt; input.endFrame();
    if (this.holdT <= 0) { this.holdT = 0; this.goT = 0; input.onlyWalk(); this.sound(0.15); return false; }
    G.t -= dt; // (its clocks stand still too)
    const p = G.player; p.zone = G.world.zoneFor(p.pos, p.zone);
    if (!p.camAnim) { const k = p.shake; p.shake = 0; p.updateCamera(0); p.shake = k; }
    updateTweens(dt); if (G.monster) G.monster.rest(this.holdT > 3 ? dt : 0);
    return true;
  }
  // the building's sounds, back to where they should be: none of them while it counts (its own hush goes round this)
  sound(tc) { G.audio.setDuck(this.holdT > 0 ? 0 : this.duck ?? 1, tc); }
  step(dt) {
    if (this.holding(dt)) return;
    const { world, player, flashlight, interact } = G;
    if (G.state === 'play') this.playT = (this.playT || 0) + dt;
    if (world.elev) world.elev.update(dt); // (before anyone in it: they move with its floor, and not a frame behind it)
    player.zone = world.zoneFor(player.pos, player.zone);
    if (player.zone && player.zone.pre) player.zone.pre(dt);
    player.update(dt);
    player.zone = world.zoneFor(player.pos, player.zone);
    if (G.partner) G.partner.update(dt);
    if (G.state === 'play' && input.hit('KeyF') && !player.noLight) flashlight.toggle();
    world.update(dt);
    updateTweens(dt);
    if (G.director) G.director.update(dt);
    if (G.monster) G.monster.update(dt);
    if (G.heart) G.heart.update(dt);
    if (G.audio.mo) G.audio.mo.update(dt);
    interact.update(dt);
    HIDING.update(dt);
    this.triggers(dt);
    this.updateCheckpoint();
    if (G.saves) Save.tick(dt);
  }
  // debug: run the simulation without drawing (soak tests). each(dt) runs before every step.
  sim(sec, each, dt = 1 / 30) {
    for (let t = 0; t < sec; t += dt) {
      if (each && each(dt) === false) break;
      G.t += dt; G.dt = dt;
      if ((G.state === 'play' || G.state === 'cut') && !this.paused) this.step(dt);
      G.flashlight.update(dt, G.cam, G.player);
    }
  }
  frame(dt) {
    const { world, player, cam, renderer, flashlight, lights, ui, interact, audio } = G;
    // the frame rate, when it's asked for in settings: real frames over the last half second
    if (this.settings.fps) {
      const now = performance.now(); this.fpsN = (this.fpsN || 0) + 1;
      if (!this.fpsT0) this.fpsT0 = now;
      if (now - this.fpsT0 > 500) { const el = $('fps'); if (el) el.textContent = Math.round(this.fpsN * 1000 / (now - this.fpsT0)) + ' fps'; this.fpsN = 0; this.fpsT0 = now; }
    }
    // paused in play: the world stands still, lights and their flicker, the grain and the clock included
    const frozen = (G.state === 'play' || G.state === 'cut') && this.paused;
    if (!frozen) G.t += dt;
    G.dt = frozen ? 0 : dt;
    if (G.state === 'title') this.titleCam(dt);
    const running = (G.state === 'play' || G.state === 'cut') && !this.paused;
    if (running) {
      this.step(dt);
    } else if (G.state === 'title') {
      world.update(dt);
    }
    // the countdown's look: the tape running while it counts, and clearing as play starts
    if (this.goT !== undefined && !frozen && !(this.holdT > 0)) { this.goT += dt; if (this.goT > 0.5) this.goT = undefined; }
    const tape = running && (this.holdT > 0 || this.goT !== undefined);
    renderer.tape.set(tape ? this.holdT || 0 : 0, tape && !(this.holdT > 0) ? this.goT : 9);
    audio.tapeStatic(tape ? this.holdT || 0 : 0, tape);
    if (tape && this.holdT > 0 !== !!this.tapeOn) { this.tapeOn = this.holdT > 0; document.body.classList.toggle('tape', this.tapeOn); } else if (!tape && this.tapeOn) { this.tapeOn = false; document.body.classList.remove('tape'); }
    const count = tape && this.holdT > 0 && this.holdT <= 3; // (the numbers are up: hands and lamps still too. Before that they're settling, behind the black)
    world.updateVisibility();
    ui.update(dt);
    if (audio.ring) { audio.ring.update(); audio.edges.update(); }
    if (G.viewmodel) G.viewmodel.update(frozen || count ? 0 : dt);
    if (G.highlight) G.highlight.update(dt);
    if (input.touchMode) {
      const playing = running && G.state === 'play';
      if (playing !== this.touchShown) { this.touchShown = playing; document.body.classList.toggle('playing', playing); if (!playing && input.releaseTouches) input.releaseTouches(); }
      const live = playing && !!interact.target;
      if (live !== this.useLive) { this.useLive = live; $('tbUse').classList.toggle('live', live); }
    }
    flashlight.update(frozen ? 0 : dt, cam, player);
    if (frozen) { renderer.render(G.scene, cam, G.t + (this.held || 0)); input.endFrame(); return; }
    // power ramp for shared emissive surfaces
    const pw = G.flag('power');
    if (pw) this.powerT = (this.powerT || 0) + dt;
    const pk = pw ? (this.powerT < 1.8 ? (Math.random() < 0.4 ? 1 : 0.05) : 1) : 0;
    this.powerK = pk;
    M('em_troffer_on').emissiveIntensity = pk * 1.15;
    M('em_emerg').emissiveIntensity = pw ? 2.2 : 0;
    M('em_screen').emissiveIntensity = pw ? 0.55 : 0;
    M('em_vend').emissiveIntensity = pw ? 0.9 * (0.92 + Math.random() * 0.08) : 0;
    // a clear night gets in through the windows of the upper floors: enough to see where the walls are, not what's by them. (They were
    // near black on a phone wherever the flashlight wasn't)
    { const z = player.zone, up = z && z.kind === 'floor' && z.level > 0 && z.floor && !z.floor.def.noWindows ? 1 : 0; this.nightK = damp(this.nightK ?? up, up, 2.5, dt); G.ambient.intensity = 0.022 * (1 + UP_NIGHT * this.nightK) * (1 + 1.6 * HIDING.k); }
    // lightning only reaches spaces with windows
    const ext = world.ext;
    if (ext) {
      const zk = player.zone ? player.zone.kind : 'outside';
      const lit = zk === 'outside' || zk === 'gondola' || (zk === 'floor' && player.zone.level >= 0 && !player.zone.floor.def.noWindows);
      if (!lit) ext.hemi.intensity = 0.0;
      else if (zk === 'floor') ext.hemi.intensity = ext.hemi.intensity * (player.zone.floor.def.lightningMul ?? 0.5);
    }
    lights.update(count ? 0 : dt, cam.position, (fx) => world.fixtureVisible(fx));
    if (audio.ok) {
      _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      audio.setListener(cam.position, player.fwd, _up);
      audio.buildStep(4); // the night insects, a few ms a frame until they are all made
      this.ambience(count ? 0 : dt);
    }
    renderer.render(G.scene, cam, G.t + (this.held || 0));
    input.endFrame();
  }
  titleCam(dt) {
    const cam = G.cam;
    this.titleT += dt;
    const t = this.titleT;
    cam.position.set(30 + Math.sin(t * 0.05) * 1.5, 1.4 + Math.sin(t * 0.13) * 0.05, -27.5);
    cam.up.set(0, 1, 0);
    cam.lookAt(26 + Math.sin(t * 0.04) * 2, 11 + Math.sin(t * 0.07) * 3, 10);
    cam.updateMatrixWorld();
    G.player.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
  }
  // world events tied to where the player is
  triggers(dt) {
    const p = G.player, z = p.zone;
    goals(); objectives(dt); lampTick(dt);
    // walking up to the chained front doors: your own thought, once a run (the ramp is to your left as you
    // face them)
    if (!G.flag('saidFront') && z && z.kind === 'outside' && p.pos.z > -3.5 && p.pos.z < 0.3 && p.pos.x > 21 && p.pos.x < 27) this.frontLine();
    const bay = G.world.floors.get(BASEMENT), way = G.world.ext.way; way.update(dt);
    // lockdown: once the player is properly inside and has turned away from the shutter
    if (!G.flag('sealed') && z && z.kind !== 'outside') {
      // with Clyde along, not until he's well inside too: it never shuts with him outside (he isn't
      // brought in after it; if he's left out there, it stays up until he comes in)
      const pa = G.partner, along = pa && pa.enabled && pa.alive && !pa.dead, low = z.kind === 'floor' && z.level === BASEMENT;
      const paIn = !along || (pa.zone && pa.zone.kind !== 'outside' && !(pa.zone.kind === 'floor' && pa.zone.level === BASEMENT && pa.pos.x > 46));
      if (paIn && (!low || (p.pos.x < 45 && p.fwd.x < -0.2) || p.pos.x < 41)) bay.lockdown();
    }
    for (const f of G.world.floors.values()) if (f.trigger && z && z.floor === f) f.trigger(p, dt);
  }
}
