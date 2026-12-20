import * as THREE from 'three';
import { G } from './state.js';
import { input } from './input.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stepBody } from './player.js';
import { clamp, damp, lerp, angDiff, dampAngle } from '../util.js';

// The AI partner: an optional second body for a single player. It is you, but an AI: it walks, sprints,
// crouches and tires with exactly your numbers (the same stepBody), bumps into the same walls, opens the same
// doors and carries a flashlight like yours. It follows your footsteps, waits, hides, checks a room for you
// and talks in short lines with a quiet murmur under each. It can be caught, and then it's gone for the run.

const SS = 0.2;
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();

// what it says. Plain lines, picked at random, never the same one twice running
const LINES = {
  follow: ['Right behind you.', 'Okay. Lead the way.', 'With you.', 'Go on, I\'m here.'],
  wait: ['I\'ll stay here.', 'Waiting.', 'I\'ll keep watch.', 'Okay. Don\'t be long.'],
  hide: ['Getting out of sight.', 'Going quiet.', 'Hiding.'],
  hideNo: ['There\'s nowhere to hide here.', 'Nowhere good here.'],
  check: ['I\'ll take a look.', 'Checking it.', 'Give me a second.'],
  checkNo: ['Check where?', 'Point me at it.'],
  checkFar: ['Not from here.', 'Get me on the same floor first.'],
  clear: ['Nothing in there.', 'Empty.', 'It\'s clear. Just old furniture.', 'Nobody in there.'],
  item: ['There\'s something in there you might want.', 'Found something. Go have a look.'],
  thing: ['Something\'s in there. Back. Back.', 'Don\'t go in there.'],
  heard: ['Did you hear that?', 'What was that?', 'Something\'s moving.'],
  behind: ['Behind you.'],
  still: ['Still with me?', 'We should keep moving.', 'You okay?'],
  early: ['It\'s colder in here than it was outside.', 'Nobody\'s been in here for a while.', 'The lot lights were still on. Odd.', 'Whose idea was this?', 'Listen to it. The whole place is holding its breath.'],
  mid: ['Every floor smells the same.', 'Do you think anyone still works here?', 'I keep counting the doors. I lose track.', 'My battery\'s fine. Don\'t worry about me.', 'It\'s strange, how tidy some of the desks still are.'],
  late: ['We\'re higher up than I thought.', 'If we get split up, keep going.', 'I don\'t like how quiet it is.', 'Whatever happens, it\'s been good company.', 'Not much further. I think.'],
};

const WHEEL = [
  { id: 'follow', label: 'Follow me' },
  { id: 'wait', label: 'Wait here' },
  { id: 'hide', label: 'Hide' },
  { id: 'check', label: 'Check that room' },
  { id: 'talk', label: 'Small talk' },
];

export class Partner {
  constructor(scene) {
    this.scene = scene;
    this.enabled = false; this.alive = true;
    // the body stepBody moves: the same fields as the player's
    this.pos = new THREE.Vector3(0, -100, 0);
    this.vel = new THREE.Vector2();
    this.yaw = 0; this.crouchT = 0; this.crouching = false;
    this.stamina = 1; this.exhausted = false;
    this.phase = 0; this.lastStep = 0; this.stillT = 0; this.speed = 0; this.r = 0.3;
    this.zone = null;
    this.mode = 'follow';
    this.crumbs = []; this.ci = 0; this.cum = 0;
    this.path = null; this.pi = 0; this.repathT = 0;
    this.stuckT = 0; this.lostT = 0;
    this.lightOn = false; this.lightK = 0;
    this.tense = 0; this.lookAt = new THREE.Vector3(); this.headYaw = 0; this.headPitch = 0;
    this.talkQ = []; this.lastLine = {}; this.lineT = 0;
    this.reactT = 20; this.stillSaidT = 0; this.behindT = 0;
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
    const hips = this.hips = new THREE.Group(); hips.position.y = 0.97; root.add(hips);
    box(m.body, 0.32, 0.15, 0.21, 0, 0.02, 0, hips);
    this.legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.105, -0.02, 0); hips.add(hip);
      cyl(m.joint, 0.055, 0.12, 0, 0, 0, hip, 'x');
      box(m.body, 0.115, 0.42, 0.13, 0, -0.22, 0, hip);
      box(m.plate, 0.12, 0.2, 0.02, 0, -0.2, -0.07, hip);
      const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
      cyl(m.joint, 0.05, 0.11, 0, 0, 0, knee, 'x');
      box(m.body, 0.1, 0.42, 0.115, 0, -0.23, 0, knee);
      box(m.plate, 0.105, 0.24, 0.02, 0, -0.2, -0.065, knee);
      const ankle = new THREE.Group(); ankle.position.y = -0.46; knee.add(ankle);
      box(m.joint, 0.115, 0.06, 0.25, 0, -0.03, -0.045, ankle);
      this.legs.push({ s, hip, knee, ankle });
    }
    const torso = this.torso = new THREE.Group(); torso.position.y = 0.1; hips.add(torso);
    cyl(m.joint, 0.09, 0.12, 0, 0.04, 0, torso);
    box(m.body, 0.42, 0.44, 0.24, 0, 0.32, 0, torso);
    box(m.plate, 0.34, 0.2, 0.02, 0, 0.38, -0.125, torso);
    box(m.body, 0.3, 0.34, 0.11, 0, 0.32, 0.175, torso); // battery pack
    box(m.stripe, 0.05, 0.03, 0.26, 0.17, 0.53, 0, torso); box(m.stripe, 0.05, 0.03, 0.26, -0.17, 0.53, 0, torso);
    this.chestLed = box(m.led, 0.05, 0.012, 0.01, 0.1, 0.44, -0.137, torso);
    this.arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.265, 0.5, 0); torso.add(sh);
      cyl(m.joint, 0.055, 0.1, 0, 0, 0, sh, 'x');
      box(m.body, 0.09, 0.29, 0.1, 0, -0.16, 0, sh);
      box(m.stripe, 0.096, 0.04, 0.106, 0, -0.08, 0, sh);
      const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
      cyl(m.joint, 0.042, 0.09, 0, 0, 0, el, 'x');
      box(m.body, 0.08, 0.27, 0.085, 0, -0.14, 0, el);
      box(m.joint, 0.075, 0.09, 0.06, 0, -0.32, -0.005, el);
      this.arms.push({ s, sh, el });
    }
    // a torch in the right hand, pointing along the forearm
    const torch = new THREE.Group(); torch.position.set(0, -0.34, -0.03); this.arms[1].el.add(torch);
    cyl(m.torch, 0.018, 0.16, 0, 0, -0.03, torch, 'z');
    const tl = cyl(m.torchLens, 0.022, 0.012, 0, 0, -0.115, torch, 'z'); tl.castShadow = false;
    this.torch = torch;
    const neck = new THREE.Group(); neck.position.y = 0.54; torso.add(neck);
    cyl(m.joint, 0.045, 0.09, 0, 0.03, 0, neck);
    const head = this.head = new THREE.Group(); head.position.y = 0.07; neck.add(head);
    box(m.body, 0.27, 0.19, 0.22, 0, 0.09, 0, head);
    box(m.stripe, 0.275, 0.025, 0.225, 0, 0.17, 0, head);
    box(m.face, 0.25, 0.16, 0.015, 0, 0.09, -0.115, head);
    // the face: a cluster of cameras of different sizes, each a barrel, a dark lens and a faint ring
    const cams = [[0, 0.1, 0.045], [-0.075, 0.13, 0.026], [0.075, 0.13, 0.026], [-0.07, 0.055, 0.02], [0.07, 0.055, 0.02], [0, 0.035, 0.014]];
    for (const [x, y, r] of cams) {
      cyl(m.body, r + 0.008, 0.035, x, y, -0.13, head, 'z');
      const ring = cyl(m.ring, r + 0.003, 0.004, x, y, -0.149, head, 'z', 18); ring.castShadow = false;
      const lens = cyl(m.glass, r, 0.006, x, y, -0.151, head, 'z', 18); lens.castShadow = false;
    }
    this.recLed = box(m.rec, 0.012, 0.012, 0.006, 0.105, 0.165, -0.12, head);
    cyl(m.joint, 0.005, 0.16, 0.09, 0.26, 0.06, head);
    cyl(m.stripe, 0.009, 0.012, 0.09, 0.345, 0.06, head);
    // one mesh per material per moving part, so the whole robot is a couple of dozen draws, not sixty
    const keep = new Set([this.chestLed, this.recLed]);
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
  animate(dt) {
    const sp = this.speed, runT = clamp((sp - 1.95) / (6 - 1.95), 0, 1), c = this.crouchT;
    const swing = Math.min(1, sp / 1.9) * (0.42 + runT * 0.4) * (1 - c * 0.5);
    const ph = this.phase;
    if (this.dead) return;
    this.hips.position.y = 0.97 - c * 0.5 + (sp > 0.2 ? Math.abs(Math.sin(ph)) * 0.025 * (1 + runT) : 0);
    for (const L of this.legs) {
      const p = L.s < 0 ? ph : ph + Math.PI;
      const sw = Math.sin(p) * swing;
      L.hip.rotation.x = sw + c * 1.3 + runT * 0.08;
      L.knee.rotation.x = -(0.04 + Math.max(0, Math.sin(p - 1.1)) * swing * 1.5) - c * 2.2;
      L.ankle.rotation.x = c * 0.9 + Math.max(0, -sw) * 0.25;
    }
    this.torso.rotation.x = -c * 0.38 - runT * 0.18;
    for (const A of this.arms) {
      const p = A.s < 0 ? ph + Math.PI : ph;
      let sh = Math.sin(p) * swing * 0.7, el = -0.25 - runT * 0.9 - Math.max(0, Math.sin(p)) * swing * 0.3;
      if (A.s > 0 && this.lightK > 0.01) {
        // the torch hand comes up to aim where it shines: well down when it stands with you, ahead when it walks
        const aim = this.speed < 0.3 && this.mode !== 'check' ? 0.75 : 1.2;
        sh = lerp(sh, aim, this.lightK); el = lerp(el, -0.25, this.lightK);
      }
      A.sh.rotation.x = sh; A.el.rotation.x = el;
      A.sh.rotation.z = A.s * (0.08 + c * 0.1);
    }
    this.head.rotation.y = this.headYaw; this.head.rotation.x = this.headPitch;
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
      this.tone(d, t, { f: o.f, f2: o.f * (0.9 + Math.random() * 0.25), dur: o.dur || 0.045, vol: 0.06 * (o.v ?? 1), type: 'triangle', a: 0.006 });
      this.tone(d, t, { f: o.f * 2.01, dur: (o.dur || 0.045) * 0.7, vol: 0.012 * (o.v ?? 1), type: 'sine', a: 0.004 });
    };
    S.pfall = function (d, t) { this.thump(d, t, { f: 85, vol: 0.6, dur: 0.22 }); this.clicks(d, t + 0.04, 4, { spread: 0.14, f: 1800, vol: 0.22 }); };
    S.pwhisper = function (d, t, o) { this.noiseBurst(d, t, { dur: o.dur || 0.05, f: o.f || 3200, q: 2.2, vol: 0.05 * (o.v ?? 1), a: 0.01 }); };
    // caught: a crackle of static that cuts out
    S.pdown = function (d, t) {
      for (let i = 0; i < 16; i++) this.noiseBurst(d, t + i * 0.035 + Math.random() * 0.02, { dur: 0.02 + Math.random() * 0.03, f: 1500 + Math.random() * 3500, q: 0.8, vol: 0.12 * (1 - i / 18) });
      this.tone(d, t, { f: 620, f2: 90, dur: 0.6, vol: 0.05, type: 'square', curve: 'lin' });
    };
  }
  say(kind, { now = false } = {}) {
    if (!this.enabled || !this.alive) return;
    const list = LINES[kind]; if (!list) return;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.lastLine[kind]) i = (i + 1) % list.length;
    this.lastLine[kind] = i;
    const line = { text: list[i], whisper: this.tense > 0.5, fast: this.tense > 0.85 };
    if (now) { this.talkQ = [line]; this.cur = null; } else if (this.talkQ.length < 2) this.talkQ.push(line);
  }
  updateTalk(dt) {
    const el = this.ui.talk;
    if (!this.cur && this.talkQ.length) {
      this.cur = this.talkQ.shift(); this.cur.n = 0; this.cur.acc = 0; this.cur.hold = 0;
      el.classList.toggle('whisper', this.cur.whisper);
      this.ui.text.textContent = '';
      el.classList.add('show');
    }
    const c = this.cur;
    if (!c) return;
    if (c.n < c.text.length) {
      // typed out at the pace of speech: slower and softer in a whisper, quicker when scared
      const cps = c.fast ? 34 : c.whisper ? 19 : 25;
      c.acc += dt * cps;
      while (c.acc >= 1 && c.n < c.text.length) {
        c.acc -= 1; c.n++;
        const ch = c.text[c.n - 1];
        if (c.n % 2 === 1 && /[a-z0-9]/i.test(ch) && G.audio) {
          const at = this.headPos(tv);
          const pos = { x: at.x, y: at.y, z: at.z };
          if (c.whisper) G.audio.play('pwhisper', { pos, vol: 0.9, f: 2600 + Math.random() * 1400, dur: 0.04 + Math.random() * 0.03, rev: 0.3 });
          else G.audio.play('pchirp', { pos, vol: 0.9, f: (c.fast ? 640 : 470) * (0.92 + Math.random() * 0.22), dur: 0.035 + Math.random() * 0.02, rev: 0.3 });
        }
      }
      this.ui.text.textContent = c.text.slice(0, c.n);
    } else {
      c.hold += dt;
      if (c.hold > 2.2 + c.text.length * 0.03) { this.cur = null; if (!this.talkQ.length) el.classList.remove('show'); }
    }
  }
  smallTalk() {
    const t = (G.game && G.game.playT) || 0, L = G.player ? Math.round(G.player.pos.y / 4) : 0;
    this.say(t > 25 * 60 || L >= 10 ? 'late' : t > 8 * 60 || L >= 3 ? 'mid' : 'early');
  }

  // ================= the talk wheel =================
  initUI() {
    const $ = (id) => document.getElementById(id);
    const hud = $('hud'); if (!hud) { this.ui = { talk: document.createElement('div'), text: document.createElement('span') }; return; }
    const talk = document.createElement('div'); talk.id = 'ptalk';
    talk.innerHTML = '<svg viewBox="0 0 20 20"><rect x="2" y="5" width="16" height="11" rx="2"/><circle cx="8" cy="10.5" r="2.6"/><circle cx="14" cy="9" r="1.3"/></svg><span></span>';
    hud.appendChild(talk);
    const wheel = document.createElement('div'); wheel.id = 'pwheel';
    wheel.innerHTML = '<div class="hub"></div>' + WHEEL.map((w, i) => `<div class="opt" data-i="${i}">${w.label}</div>`).join('');
    document.body.appendChild(wheel);
    this.ui = { talk, text: talk.querySelector('span'), wheel, opts: [...wheel.querySelectorAll('.opt')] };
    // the options sit round a circle, Follow me at the top
    this.ui.opts.forEach((o, i) => {
      const a = -Math.PI / 2 + i * Math.PI * 2 / WHEEL.length;
      o.style.left = `calc(50% + ${Math.cos(a) * 118}px)`; o.style.top = `calc(50% + ${Math.sin(a) * 118}px)`;
      o.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.wheelSel = i; this.closeWheel(true); });
    });
    wheel.addEventListener('pointerdown', (e) => { if (e.target === wheel) { e.preventDefault(); this.closeWheel(false); } });
    input.onTalkButton = () => { if (this.wheelOpen) this.closeWheel(false); else this.openWheel(); };
  }
  openWheel() {
    if (!this.enabled || !this.alive || G.state !== 'play') return;
    this.wheelOpen = true; this.wheelSel = -1; this.wx = 0; this.wy = 0;
    this.ui.wheel.classList.add('show'); document.body.classList.add('wheelOpen');
    if (G.player) G.player.wheelLook = true;
    this.markWheel();
  }
  closeWheel(choose) {
    if (!this.wheelOpen) return;
    this.wheelOpen = false;
    this.ui.wheel.classList.remove('show'); document.body.classList.remove('wheelOpen');
    if (G.player) G.player.wheelLook = false;
    if (choose && this.wheelSel >= 0) this.command(WHEEL[this.wheelSel].id);
  }
  markWheel() { this.ui.opts.forEach((o, i) => o.classList.toggle('sel', i === this.wheelSel)); }
  updateWheel() {
    if (!this.enabled || !this.alive) { if (this.wheelOpen) this.closeWheel(false); return; }
    if (!this.wheelOpen) {
      if (input.hit('KeyQ') && G.state === 'play' && !G.ui.reading) this.openWheel();
      return;
    }
    if (G.state !== 'play') { this.closeWheel(false); return; }
    // the mouse picks a direction while the wheel is up; letting go of Q (or a click) says it
    this.wx = clamp(this.wx + input.mdx, -140, 140); this.wy = clamp(this.wy + input.mdy, -140, 140);
    if (Math.hypot(this.wx, this.wy) > 28) {
      let a = Math.atan2(this.wy, this.wx) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
      this.wheelSel = Math.round(a / (Math.PI * 2 / WHEEL.length)) % WHEEL.length;
    }
    let dk = -1;
    for (let k = 1; k <= WHEEL.length; k++) if (input.hit('Digit' + k)) dk = k - 1;
    // the number keys belong to the wheel while it's up, not the hotbar
    for (let k = 1; k <= 9; k++) delete input.pressed['Digit' + k];
    if (dk >= 0) { this.wheelSel = dk; this.closeWheel(true); return; }
    this.markWheel();
    if (!input.touchMode && (!input.down('KeyQ') || input.clicked)) this.closeWheel(true);
  }
  command(id) {
    const p = G.player;
    if (id === 'talk') { this.smallTalk(); return; }
    if (id === 'follow') { this.setMode('follow'); this.say('follow', { now: true }); return; }
    if (id === 'wait') { this.setMode('wait'); this.say('wait', { now: true }); return; }
    if (id === 'hide') {
      const spot = this.onFloor ? this.findCover() : null;
      if (!spot) { this.say('hideNo', { now: true }); this.setMode('wait'); this.hideHere = true; return; }
      this.setMode('hide'); this.goal = spot; this.path = null; this.say('hide', { now: true });
      return;
    }
    if (id === 'check') {
      const pz = p.zone;
      if (!this.onFloor || !pz || pz.kind !== 'floor' || pz.level !== this.level) { this.say('checkFar', { now: true }); return; }
      const tgt = this.checkTarget();
      if (!tgt) { this.say('checkNo', { now: true }); return; }
      this.setMode('check'); this.goal = tgt; this.path = null; this.at = false; this.saw = null; this.say('check', { now: true });
    }
  }
  setMode(m) {
    this.mode = m; this.path = null; this.pi = 0; this.stuckT = 0; this.hideHere = false;
    if (m === 'follow') this.rejoin();
  }

  // ================= start, respawn, being caught =================
  enable(on) {
    this.enabled = !!on;
    if (!on) { this.root.visible = false; this.spot.intensity = 0; return; }
    this.alive = true; this.dead = false;
    const p = G.player, side = 1.15;
    // beside you, at your right shoulder
    this.place(p.pos.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * 0.5, p.pos.y, p.pos.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * 0.5, p.yaw);
    this.setMode('follow');
    this.reactT = 25 + Math.random() * 20;
  }
  place(x, y, z, yaw) {
    this.pos.set(x, y, z); this.yaw = yaw; this.vel.set(0, 0);
    this.zone = this.zoneAt();
    if (this.zone) { const c = this.zone.collide(x, z, this.r, y); this.pos.x = c[0]; this.pos.z = c[1]; this.pos.y = this.zone.ground(c[0], c[1], y); }
    this.crumbs = [{ x: this.pos.x, y: this.pos.y, z: this.pos.z, kind: this.zone ? this.zone.kind : 'outside', cum: this.cum }];
    this.ci = 0; this.path = null; this.stuckT = 0;
  }
  onRespawn(c) {
    if (!this.enabled || !this.alive) return;
    this.place(c.x - Math.sin(c.yaw) * -0.9, c.y, c.z - Math.cos(c.yaw) * -0.9, c.yaw);
    this.setMode('follow');
  }
  huntable(level) {
    return this.enabled && this.alive && !this.seizedBy && this.onFloor && this.level === level && G.state === 'play';
  }
  seized(mo) { this.seizedBy = mo; this.cur = null; this.talkQ = []; this.ui.talk.classList.remove('show'); this.closeWheel(false); }
  // it's gone: the lights in it go out and it falls where it was taken
  taken() {
    this.alive = false; this.dead = true; this.seizedBy = null; this.mode = 'gone';
    this.spot.intensity = 0; this.lightOn = false; this.lightK = 0;
    const m = this.mats; m.ring.emissiveIntensity = 0; m.led.emissiveIntensity = 0; m.rec.emissiveIntensity = 0; m.torchLens.emissiveIntensity = 0;
    this.recLed.visible = false;
    if (G.audio) { const h = this.headPos(tv); G.audio.play('pdown', { pos: { x: h.x, y: h.y, z: h.z }, vol: 1 }); G.audio.play('pfall', { pos: { x: this.pos.x, y: this.pos.y + 0.2, z: this.pos.z }, vol: 0.8, delay: 0.55 }); }
    // lying where it fell, on its back, limbs loose
    this.fallT = 0;
  }
  updateDead(dt) {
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
    if (z.kind === 'stair') return !!w.stairVis;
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
    if (this.seizedBy) { this.speed = 0; this.headPitch = damp(this.headPitch, 0.2, 4, dt); this.animate(dt); this.lightK = damp(this.lightK, 0, 6, dt); this.updateLight(dt); this.root.visible = this.visibleNow(); return; }
    const p = G.player;
    this.recordTrail(p);
    this.sense(dt);
    let intent = { mx: 0, mz: 0, crouch: false, run: false };
    if (G.state === 'play') {
      if (this.mode === 'follow') intent = this.doFollow(dt);
      else if (this.mode === 'wait') intent = this.doWait(dt);
      else if (this.mode === 'hide') intent = this.doHide(dt);
      else if (this.mode === 'check' || this.mode === 'return') intent = this.doCheck(dt);
    }
    // never into it: a step that would take it within reach of the thing in the building isn't taken
    const mo = G.monster;
    this.zone = this.zoneAt();
    const ox = this.pos.x, oz = this.pos.z;
    stepBody(this, dt, intent);
    // walking into something it can't pass: if that's a shut door, it opens it, as you would
    if (Math.abs(intent.mz) > 0.1 && this.speed < 0.35) { this.blockT = (this.blockT || 0) + dt; if (this.blockT > 0.25) { this.openDoorAhead(); this.blockT = 0; } } else this.blockT = 0;
    if (mo && mo.active && mo.level === this.level && this.onFloor && !this.seizedBy) {
      const d0 = Math.hypot(ox - mo.pos.x, oz - mo.pos.z), d1 = Math.hypot(this.pos.x - mo.pos.x, this.pos.z - mo.pos.z);
      if (d1 < 1.25 && d1 < d0) { this.pos.x = ox; this.pos.z = oz; this.vel.set(0, 0); this.speed = 0; }
    }
    // and not through you: it stands aside rather than in you
    const dpx = this.pos.x - p.pos.x, dpz = this.pos.z - p.pos.z, dp = Math.hypot(dpx, dpz);
    if (dp < 0.62 && dp > 1e-4 && Math.abs(this.pos.y - p.pos.y) < 1.2 && this.zone) {
      const c = this.zone.collide(p.pos.x + dpx / dp * 0.62, p.pos.z + dpz / dp * 0.62, this.r, this.pos.y);
      this.pos.x = c[0]; this.pos.z = c[1];
    }
    this.zone = this.zoneAt();
    this.updateLook(dt);
    this.animate(dt);
    this.updateLight(dt);
    this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0);
    this.root.visible = this.visibleNow();
    this.updateTalk(dt);
  }
  // your footsteps, as a line it can walk: every 0.35 m you move, and what kind of place it was
  recordTrail(p) {
    const cr = this.crumbs, last = cr[cr.length - 1], z = p.zone, kind = z ? z.kind : 'outside';
    const d = last ? Math.hypot(p.pos.x - last.x, p.pos.y - last.y, p.pos.z - last.z) : 1;
    if (d < 0.35) return;
    // a jump (a teleport, a respawn, a ride in the lift) leaves a gap in the line
    const jump = d > 2.5;
    this.cum += jump ? 0 : d;
    cr.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, kind, cum: this.cum, jump });
    if (cr.length > 600) { cr.shift(); this.ci = Math.max(0, this.ci - 1); }
  }
  // put it back on the line where it can pick it up: the crumb nearest to it on its own floor
  rejoin() {
    const cr = this.crumbs; let bi = -1, bd = 1.6;
    for (let i = cr.length - 1; i >= Math.max(0, cr.length - 300); i--) {
      const c = cr[i], d = Math.hypot(c.x - this.pos.x, c.z - this.pos.z) + Math.abs(c.y - this.pos.y) * 3;
      if (d < bd) { bd = d; bi = i; }
    }
    this.ci = bi >= 0 ? bi : cr.length; this.offTrail = bi < 0;
  }
  steer(tx, tz, dt, { run = false, crouch = false, slow = false } = {}) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return { mx: 0, mz: 0, crouch, run: false };
    const want = Math.atan2(-dx, -dz);
    this.yaw = dampAngle(this.yaw, want, 9, dt);
    // turning on the spot first when it has to face the other way, as a person would
    const off = Math.abs(angDiff(this.yaw, want));
    const go = off > 1.6 ? 0 : off > 0.8 ? 0.45 : 1;
    return { mx: 0, mz: -go * (slow ? 0.6 : 1), crouch, run: run && off < 0.4 };
  }
  doFollow(dt) {
    const p = G.player, cr = this.crumbs;
    const tense = this.tense > 0.5;
    const gap = tense ? 1.5 : 2.3;
    const crouch = p.crouching || this.tense > 0.75;
    // on your floor and nothing between: straight to you, with a few steps' gap
    const pz = p.zone, mine = this.zone;
    const sameFloor = pz && mine && pz.kind === 'floor' && mine.kind === 'floor' && pz.level === mine.level;
    const dP = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const fy = sameFloor ? pz.floor.y : 0;
    if (sameFloor && dP < 9 && pz.floor.grid.walkLine(this.pos.x, this.pos.z, p.pos.x, p.pos.z) && !pz.floor.grid.losBlocked(this.pos.x, 1.0, this.pos.z, p.pos.x, 1.0, p.pos.z)) {
      void fy;
      this.offTrail = false; this.ci = cr.length - 1; this.stuckT = 0;
      if (dP < gap) return this.idle(dt, crouch);
      return this.steer(p.pos.x, p.pos.z, dt, { run: dP > 6 && p.speed > 2.6, crouch, slow: dP < gap + 0.8 });
    }
    // off your line, on your floor: the way back to you
    if (this.offTrail && sameFloor) return this.pathTo(p.pos.x, p.pos.z, dt, { run: dP > 7, crouch, stop: gap, onArrive: () => { this.rejoin(); } });
    // along your footsteps, up to a few steps behind where you are now (and if it's been left well behind,
    // somewhere you can't see it, it catches up)
    this.catchUp(dt, false);
    while (this.ci < cr.length - 1 && cr[this.ci].jump) this.ci++;
    const behind = this.cum - (cr[this.ci] ? cr[this.ci].cum : this.cum);
    if (this.ci >= cr.length || behind < gap) { this.catchUp(dt, false); return this.idle(dt, crouch); }
    const c = cr[this.ci];
    const dh = Math.hypot(c.x - this.pos.x, c.z - this.pos.z), dy = Math.abs(c.y - this.pos.y);
    if (dh < 0.45 && dy < 0.7) { this.ci++; return this.doFollowNext(dt, crouch, behind); }
    // a crumb it can't reach (the lift moved, a crawl only you fit through): wait to be out of sight, then
    // catch up from somewhere behind you
    if (c.kind !== 'floor' && c.kind !== 'stair' && c.kind !== 'outside' && !(c.kind === 'elev' && dy < 0.7)) { this.catchUp(dt, true); return this.idle(dt, crouch); }
    const out = this.steer(c.x, c.z, dt, { run: behind > 7, crouch });
    this.watchStuck(dt, out, c);
    return out;
  }
  doFollowNext(dt, crouch, behind) {
    const c = this.crumbs[this.ci]; if (!c) return this.idle(dt, crouch);
    return this.steer(c.x, c.z, dt, { run: behind > 7, crouch });
  }
  idle(dt, crouch) {
    const p = G.player;
    // facing you, or where you're looking when you're close
    const want = Math.atan2(-(p.pos.x - this.pos.x), -(p.pos.z - this.pos.z));
    if (Math.abs(angDiff(this.yaw, want)) > 0.9) this.yaw = dampAngle(this.yaw, want, 3, dt);
    this.stuckT = 0;
    return { mx: 0, mz: 0, crouch, run: false };
  }
  // stopped against something while it wants to move: a door in the way gets opened; still stuck after a
  // while, it skips ahead on your line; left far behind and out of your sight, it catches up
  watchStuck(dt, out, c) {
    if (Math.abs(out.mz) < 0.1 || this.speed > 0.35) { this.stuckT = Math.max(0, this.stuckT - dt * 2); return; }
    this.stuckT += dt;
    if (this.stuckT > 0.25) this.openDoorAhead();
    if (this.stuckT > 2.5) { this.ci = Math.min(this.crumbs.length - 1, this.ci + 2); this.stuckT = 1.2; this.skips = (this.skips || 0) + 1; }
    if ((this.skips || 0) > 4) { this.skips = 0; this.catchUp(dt, true); }
  }
  doors() {
    const list = [];
    const f = this.onFloor ? this.zone.floor : null;
    if (f) for (const d of f.doors) list.push(d);
    const st = G.world.stair, sd = st && st.door(this.level);
    if (sd && Math.abs(this.pos.y - this.level * 4) < 1.2) list.push(sd);
    if (this.zone && this.zone.kind === 'outside' && G.world.ext && G.world.ext.doors) for (const d of G.world.ext.doors) list.push(d);
    return list;
  }
  openDoorAhead() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const d of this.doors()) {
      if (d.isOpen || d.lock) continue;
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
  catchUp(dt, forced) {
    const p = G.player, cr = this.crumbs;
    const far = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > 30 || Math.abs(p.pos.y - this.pos.y) > 2.5;
    if (!forced && !far) { this.lostT = 0; return; }
    this.lostT += dt;
    if (this.lostT < 1.5 || this.seenByPlayer()) return;
    const pz = p.zone; if (!pz || (pz.kind !== 'floor' && pz.kind !== 'stair' && pz.kind !== 'outside')) return;
    // a crumb about three metres back along your line, on solid ground of an ordinary kind, out of your view
    for (let i = cr.length - 1; i >= 0; i--) {
      const c = cr[i];
      if (c.jump) break;
      if (this.cum - c.cum < 2.6) continue;
      if (c.kind !== pz.kind) break;
      const save = this.pos.clone(), sz = this.zone;
      this.pos.set(c.x, c.y, c.z); this.zone = this.zoneAt(); this.root.position.copy(this.pos);
      this.root.visible = this.visibleNow();
      if (!this.seenByPlayer()) { this.ci = i; this.vel.set(0, 0); this.lostT = 0; this.offTrail = false; this.skips = 0; return; }
      this.pos.copy(save); this.zone = sz;
      if (this.cum - c.cum > 9) break;
    }
  }
  doWait(dt) {
    const crouch = this.hideHere || this.tense > 0.75 || G.player.crouching && Math.hypot(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z) < 6;
    // it keeps an eye on you while it waits, and on the doorway when it can't see you
    return this.idle(dt, crouch);
  }
  pathTo(x, z, dt, { run = false, crouch = false, stop = 0.4, onArrive = null } = {}) {
    const g = this.zone.floor.grid;
    this.repathT -= dt;
    if (!this.path || this.repathT <= 0) {
      this.repathT = 0.8;
      const np = g.findPath(this.pos.x, this.pos.z, x, z, 25000);
      if (np) { this.path = np; this.pi = 1; } else if (!this.path) { if (onArrive) onArrive(false); return { mx: 0, mz: 0, crouch, run: false }; }
    }
    if (Math.hypot(x - this.pos.x, z - this.pos.z) < stop) { this.path = null; if (onArrive) onArrive(true); return { mx: 0, mz: 0, crouch, run: false }; }
    const P = this.path;
    while (this.pi < P.length - 1 && Math.hypot(P[this.pi][0] - this.pos.x, P[this.pi][1] - this.pos.z) < 0.4) this.pi++;
    const w = P[Math.min(this.pi, P.length - 1)];
    const out = this.steer(w[0], w[1], dt, { run, crouch });
    if (Math.abs(out.mz) > 0.1 && this.speed < 0.3) { this.stuckT += dt; if (this.stuckT > 0.25) this.openDoorAhead(); if (this.stuckT > 3) { this.path = null; this.stuckT = 0; } } else this.stuckT = 0;
    return out;
  }
  // somewhere out of the way near it: tight against walls and furniture, away from doorways, reachable
  findCover() {
    const g = this.zone.floor.grid, fy = this.zone.floor.y;
    const sx0 = Math.floor(this.pos.x / SS), sz0 = Math.floor(this.pos.z / SS);
    let best = null, bs = -1e9;
    const R = 40; // subcells, 8 m
    for (let dz = -R; dz <= R; dz += 2) for (let dx = -R; dx <= R; dx += 2) {
      const sx = sx0 + dx, sz = sz0 + dz;
      if (!g.navOk(sx, sz)) continue;
      const c = g.clear[g.si(sx, sz)];
      if (c === undefined || c < 1.7 || c > 3.2) continue;
      const x = (sx + 0.5) * SS, z = (sz + 0.5) * SS, d = Math.hypot(x - this.pos.x, z - this.pos.z);
      if (d > 8) continue;
      // how closed in: of eight directions, how many hit something within a metre and a half
      let shut = 0;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (g.losBlocked(x, 0.6, z, x + Math.cos(a) * 1.5, 0.6, z + Math.sin(a) * 1.5)) shut++; }
      let nearDoor = false;
      for (const dd of this.doors()) if (Math.hypot(dd.mid.x - x, dd.mid.z - z) < 1.6) nearDoor = true;
      const s = shut * 1.0 - d * 0.18 - (nearDoor ? 4 : 0);
      if (s > bs) { bs = s; best = { x, z }; }
    }
    void fy;
    if (!best || bs < 3) return null;
    return best;
  }
  doHide(dt) {
    const g = this.goal;
    if (!this.onFloor) { this.mode = 'wait'; this.hideHere = true; return this.idle(dt, true); }
    if (!g) return this.idle(dt, true);
    return this.pathTo(g.x, g.z, dt, { crouch: false, stop: 0.35, onArrive: (ok) => { if (ok !== false) { this.mode = 'wait'; this.hideHere = true; this.goal = null; } else { this.say('hideNo'); this.mode = 'wait'; this.hideHere = true; } } });
  }
  // where you're looking: a few metres in, short of whatever the view hits
  checkTarget() {
    const p = G.player, e = p.eyePos(new THREE.Vector3()), f = p.fwd;
    const hit = G.world.raycast(e, f, 16);
    const t = hit ? hit.t : 16;
    if (t < 2.2) return null;
    const g = this.zone.floor.grid, fy = this.zone.floor.y;
    const tx = e.x + f.x * (t - 0.6), tz = e.z + f.z * (t - 0.6);
    const w = g.nearestWalkable(tx, tz, 1.5);
    if (!w) return null;
    void fy;
    return { x: (w[0] + 0.5) * SS, z: (w[1] + 0.5) * SS };
  }
  doCheck(dt) {
    const p = G.player;
    if (!this.onFloor) { this.setMode('follow'); return this.idle(dt, false); }
    if (this.mode === 'check') {
      if (this.saw === 'thing') { this.mode = 'return'; this.path = null; }
      else if (!this.at) {
        return this.pathTo(this.goal.x, this.goal.z, dt, { stop: 0.5, onArrive: (ok) => { this.at = true; this.lookT = 0; if (ok === false) { this.mode = 'return'; this.at = false; } } });
      } else {
        // there: a slow look round
        this.lookT += dt;
        this.lookSweep = Math.sin(this.lookT * 1.6) * 1.1;
        if (this.lookT > 3.2) { this.at = false; this.mode = 'return'; this.path = null; this.lookSweep = 0; }
        return { mx: 0, mz: 0, crouch: false, run: false };
      }
    }
    // coming back to you, then telling you
    const urgent = this.saw === 'thing';
    const pz = p.zone;
    if (!pz || pz.kind !== 'floor' || pz.level !== this.level) { this.saw = null; this.setMode('follow'); return this.idle(dt, false); }
    return this.pathTo(p.pos.x, p.pos.z, dt, {
      run: urgent, stop: 2.2,
      onArrive: () => {
        if (!urgent) this.say(this.saw === 'item' ? 'item' : 'clear');
        this.saw = null; this.setMode('follow');
      },
    });
  }

  // ================= what it notices =================
  sense(dt) {
    const mo = G.monster, p = G.player;
    let tense = 0;
    const same = mo && mo.active && mo.level !== null && mo.level === this.level && this.onFloor;
    if (same) {
      const d = Math.hypot(mo.pos.x - this.pos.x, mo.pos.z - this.pos.z);
      tense = mo.state === 'hunt' ? 1 : clamp((16 - d) / 10, 0.3, 0.9);
    }
    this.tense = damp(this.tense, tense, tense > this.tense ? 3 : 0.4, dt);
    this.senseT = (this.senseT || 0) - dt;
    if (this.senseT > 0) return;
    this.senseT = 0.2;
    const f = this.onFloor ? this.zone.floor : null;
    const h = this.headPos(tv);
    // in a room it's checking: did it see it, or something you'd want?
    if (f && this.mode === 'check') {
      if (same && Math.hypot(mo.pos.x - h.x, mo.pos.z - h.z) < 14 && !f.grid.losBlocked(h.x, h.y - f.y, h.z, mo.pos.x, mo.pos.y + 1.9 - f.y, mo.pos.z)) {
        if (this.saw !== 'thing') { this.saw = 'thing'; this.say('thing', { now: true }); }
      } else if (!this.saw) {
        for (const it of G.interact.items) {
          if (!it.isPickup || (it.enabled && !it.enabled()) || it.level !== this.level) continue;
          const q = it.pos;
          if (Math.hypot(q.x - h.x, q.z - h.z) < 6 && !f.grid.losBlocked(h.x, h.y - f.y, h.z, q.x, q.y + 0.05 - f.y, q.z)) { this.saw = 'item'; break; }
        }
      }
    }
    // it heard something of the thing's, close: says so (not often)
    this.reactT -= 0.2;
    if (same && this.reactT <= 0 && mo.state !== 'hunt') {
      const d = Math.hypot(mo.pos.x - this.pos.x, mo.pos.z - this.pos.z);
      if (d < 14 && mo.body && mo.body.speed > 0.3) { this.say('heard'); this.reactT = 40 + Math.random() * 30; }
    }
    // it can see it behind you and you're looking the other way
    this.behindT -= 0.2;
    if (same && this.behindT <= 0 && f) {
      const dm = Math.hypot(mo.pos.x - p.pos.x, mo.pos.z - p.pos.z);
      const toM = tv2.set(mo.pos.x - p.pos.x, 0, mo.pos.z - p.pos.z).normalize();
      const fw = Math.hypot(p.fwd.x, p.fwd.z) || 1;
      const facing = (toM.x * p.fwd.x + toM.z * p.fwd.z) / fw;
      if (dm < 9 && facing < -0.4 && !f.grid.losBlocked(h.x, h.y - f.y, h.z, mo.pos.x, mo.pos.y + 1.9 - f.y, mo.pos.z)) { this.say('behind', { now: true }); this.behindT = 30; }
    }
    // you've stood still a long while
    this.stillSaidT -= 0.2;
    if (p.stillT > 75 && this.stillSaidT <= 0 && this.tense < 0.3 && !this.cur) { this.say('still'); this.stillSaidT = 200; }
  }
  updateLook(dt) {
    const p = G.player;
    // what it looks at: where it's going when it walks, you when it's standing with you, the room when it's
    // looking round in one
    let yaw = 0, pitch = 0;
    if (this.mode === 'check' && this.at) yaw = this.lookSweep || 0;
    else if (this.speed < 0.3) {
      const e = p.eyePos(tv), h = this.headPos(tv2);
      const want = Math.atan2(-(e.x - h.x), -(e.z - h.z));
      yaw = clamp(angDiff(this.yaw, want), -1.1, 1.1);
      pitch = clamp(Math.atan2(e.y - h.y, Math.hypot(e.x - h.x, e.z - h.z)), -0.5, 0.4);
      if (this.cur) pitch += Math.sin(G.t * 9) * 0.015; // a small nod as it talks
    }
    this.headYaw = damp(this.headYaw, yaw, 5, dt); this.headPitch = damp(this.headPitch, pitch, 5, dt);
  }
  // its torch: on with yours, always on when it's checking a room, off when it's hiding
  updateLight(dt) {
    const want = !this.seizedBy && this.alive && (this.mode === 'check' || this.mode === 'return' || (G.flashlight.on && !this.hideHere && this.mode !== 'hide'));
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
      const ay = this.yaw + this.headYaw * 0.6, near = this.speed < 0.3 && this.mode !== 'check';
      const ap = near ? -0.55 : this.mode === 'check' && this.at ? this.headPitch - 0.12 : -0.18;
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
    if (G.audio && this.root.visible !== false) G.audio.play('step', { surface: surf, v, run: runT, foot, vol: 2.4, pos: { x: this.pos.x, y: this.pos.y + 0.05, z: this.pos.z }, rev: 0.6 });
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
