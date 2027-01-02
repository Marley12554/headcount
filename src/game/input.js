import { view } from './view.js';
export const input = {
  keys: {},
  pressed: {},
  mdx: 0, mdy: 0,
  cx: undefined, cy: undefined, // where the pointer is, when the page hasn't got hold of it
  mouseDown: false, clicked: false, rclicked: false,
  locked: false,
  sens: 1,
  invert: false,
  el: null,
  // touch: analog stick in [-1,1] (y forward = -1); run and crouch are toggles
  touchMode: false, joyX: 0, joyY: 0, runLatch: false, crouchLatch: false,
  init(el) {
    this.el = el;
    this.initTouch();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || (e.ctrlKey && e.code !== 'ControlLeft')) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      const sh = e.key === 'Shift' || e.code.startsWith('Shift'); if (sh) { if (!e.repeat) shiftAt = performance.now(); } else heal(e);
      if (e.code === 'Space') this.workPress(); if ((!this.keys[e.code] || sh) && !e.repeat) this.pressed[e.code] = true; // (a key held on through a pause is down, but it isn't a new press)
      this.keys[e.code] = true;
    });
    // (a Mac says nothing of keys let go of while Cmd is down)
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.key === 'Meta') this.keys = {}; if (e.code.startsWith('Shift')) { shiftAt = performance.now(); if (!e.shiftKey) this.keys.ShiftLeft = this.keys.ShiftRight = false; } });
    // a button or a modifier let go of where the page couldn't see it: the next event says so. And the other way for Shift: one
    // that's down and was missed or forgotten (the window lost and got back, the game's menu) is down. What an event says of Shift
    // isn't taken over the key itself just after that moved: the mouse's word can be older than the key's, and with a quick
    // let-go-and-press it switched off a Shift that was being held
    let shiftAt = -1e9;
    const heal = (e) => {
      if (!e.isTrusted) return;
      if (!e.ctrlKey) this.keys.ControlLeft = this.keys.ControlRight = false;
      if (performance.now() - shiftAt < 200) return;
      if (!e.shiftKey) this.keys.ShiftLeft = this.keys.ShiftRight = false; else if (!this.keys.ShiftLeft && !this.keys.ShiftRight) this.keys.ShiftLeft = true;
    };
    // no page zoom while the game is open: a pinch on the trackpad, Ctrl/Cmd + scroll, Ctrl/Cmd with + - 0,
    // and Safari's own pinch gestures all stop here (a zoomed page looks like something happening in game)
    window.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); return; } this.wheel += e.deltaY; }, { passive: false });
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0'].includes(e.code)) e.preventDefault(); }, { capture: true });
    // out of the page, or it out of sight: whatever was held isn't any more
    window.addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => this.letGo()); // (the switch can swallow a key coming up)
    // C is the crouch key. Ctrl crouches too, for anyone used to it, but Ctrl and W together is the browser's own shortcut for
    // closing the tab, and no page may stop that. What a page can do is have the browser ask first: only while Ctrl is
    // down in play, so closing the game any other way asks nothing. (In fullscreen the shortcut can be kept from the
    // browser altogether: see lockKeys)
    window.addEventListener('beforeunload', (e) => {
      if (!this.playing || !this.playing() || !(this.keys.ControlLeft || this.keys.ControlRight)) return;
      this.letGo(); e.preventDefault(); e.returnValue = 'x';
      if (this.onLeaveAsked) this.onLeaveAsked();
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked && !this.touchMode) this.learnPx(e);
      this.cx = e.clientX; this.cy = e.clientY;
      if (e.isTrusted) { if (!(e.buttons & 1)) this.mouseDown = false; heal(e); }
      if (!this.locked) return;
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 400 || Math.abs(my) > 400) return; // browser glitch spikes
      this.mdx += mx; this.mdy += my;
    });
    window.addEventListener('mousedown', (e) => { if (e.target && e.target.closest && e.target.closest('#clickcatch, #pause, #controls')) return; /* (a click on a menu, or to give the game the mouse back, does nothing in the building) */ if (e.button === 0) this.click(); if (e.button === 2) this.rclicked = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el; if (!this.locked) this.letGo();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  },
  // the left button goes down. At work done by hand what it's on is settled there and then, by where the cursor is as it goes
  // down: a flick of the mouse before the next frame doesn't make it a click on something else
  click() {
    if (this.wheelUp) { this.clicked = true; return; } // (it's for Clyde's wheel, not what's behind it)
    if (this.workTouch && this.workAt) {
      const [x, y] = this.workAt();
      if (this.onX && this.onX(x, y)) { this.workBack = true; return; }
      if (!this.padUp && this.onPad && this.onPad(x, y)) this.workPad = true;
      else if (!this.padUp) this.workDowns.push(['m', x, y]);
    }
    this.workPress(); this.mouseDown = this.clicked = true;
  },
  // everything held or just pressed, let go of: keys, the mouse, fingers. What was being held then has to be pressed again.
  // cuts counts them, for something that does its work when you let go: this wasn't you letting go
  cuts: 0,
  letGo() { this.keys = {}; this.pressed = {}; this.mouseDown = this.clicked = this.rclicked = false; this.workBack = this.workPad = this.workFresh = false; this.padTap = null; this.workDowns.length = 0; this.cuts++; if (this.releaseTouches) this.releaseTouches(); if (this.onLetGo) this.onLetGo(); },
  // the countdown after Continue is over (game.js, holding): what was held down through it does nothing, but for walking,
  // which goes on from where the thumb or the keys are
  still: () => false,
  // the crouch button's state, and the button showing it
  setCrouch(on) { this.crouchLatch = on; if (on) this.runLatch = false; for (const [id, v] of [['tbRun', this.runLatch], ['tbCrouch', on]]) { const e = document.getElementById(id); if (e) e.classList.toggle('on', v); } },
  onlyWalk() { for (const k in this.keys) if (!/^(Key[WASDC]|Arrow|Shift|Control)/.test(k)) this.keys[k] = false; this.mouseDown = false; },
  // at work done by hand (handson.js) every finger on the screen is on the work. workPts: where each one is; workDowns: the ones
  // (and the mouse, 'm') that have just come down, and where, for controls you take hold of yourself. workTouch is null anywhere else
  workTouch: null, workBack: false, workPad: false, workFresh: false, padUp: false, padTap: null, workPts: new Map(), workDowns: [],
  setWork(on) { if (this.releaseTouches) this.releaseTouches(); this.workPts.clear(); this.workDowns.length = 0; this.workTouch = on ? { act: false } : null; this.workBack = this.workPad = this.padUp = this.workFresh = false; this.padTap = null; this.mouseDown = false; },
  // Space, the mouse and any finger are one hold between them. workFresh: it has just begun, with none of them down
  // before (so a second finger, or Space with the mouse already down, is nothing new)
  workPress() { const w = this.workTouch; if (w && !(this.keys.Space || this.mouseDown || w.act)) this.workFresh = true; },
  workHeld() { if (this.workTouch) this.workTouch.act = this.workPts.size > 0; },
  lock() {
    if (this.touchMode) {
      // no pointer lock on touch screens: treat the game as captured
      this.locked = true;
      setTimeout(() => { if (this.onLockChange) this.onLockChange(true); }, 0);
      return;
    }
    try {
      const p = this.el.requestPointerLock({ unadjustedMovement: false });
      if (p && p.catch) p.catch(() => { try { this.el.requestPointerLock(); } catch (e) {} });
    } catch (e) { /* ignore */ }
  },
  // fullscreen in Chrome or Edge: Ctrl with W, T or N comes to the
  // game instead of closing the tab or opening another. The browser lets go of them itself on leaving fullscreen
  lockKeys() {
    try { const k = navigator.keyboard; if (k && k.lock) k.lock(['KeyW', 'KeyT', 'KeyN', 'KeyR', 'KeyQ']).catch(() => {}); } catch (e) { /* not in this browser */ }
  },
  // The cursor over the hands-on jobs is your own pointer, as far as you can tell: the same hand movement takes it as far, whatever the
  // look setting says (the user). What the browser says of a mouse it's holding (movementX) is already your system's pointer speed, its
  // acceleration and all, but in units that differ: real pixels in Chrome, Edge and Opera on Windows, points in Safari, page pixels in
  // Firefox (github.com/w3c/pointerlock/issues/42), so with the screen scaled to 150% or the page zoomed it's out by that much. So it's
  // measured, not guessed: whenever the real pointer's loose, over the menus, how far it went on the page against what the browser said
  pxGot: 0, pxSaid: 0, pxAt: null, pxDpr: 0, pxLast: 0,
  learnPx(e) {
    const t = e.timeStamp, a = this.pxAt, d = devicePixelRatio || 1; this.pxAt = [e.clientX, e.clientY, t];
    if (d !== this.pxDpr) { this.pxGot = this.pxSaid = 0; this.pxDpr = d; this.pxLast = 0; return; }
    if (!a || t - a[2] > 120) return;
    for (const [got, said] of [[e.clientX - a[0], e.movementX || 0], [e.clientY - a[1], e.movementY || 0]]) {
      if (got * said <= 0 || Math.abs(got) > 6 * Math.abs(said) + 2 || Math.abs(said) > 6 * Math.abs(got) + 2) continue; // (it came back in from somewhere else)
      this.pxGot = this.pxGot * 0.995 + Math.abs(got); this.pxSaid = this.pxSaid * 0.995 + Math.abs(said);
    }
    if (this.pxSaid > 60) this.pxLast = this.pxGot / this.pxSaid;
  },
  // page pixels for one of the browser's. Not seen yet: what that browser is known to do
  curPx() {
    const d = devicePixelRatio || 1; if (this.pxLast && d === this.pxDpr) return this.pxLast;
    const mac = /Mac/.test(navigator.platform || ''), chrome = /Chrom(e|ium)\//.test(navigator.userAgent); return chrome && !mac ? 1 / d : 1;
  },
  down(c) { return !!this.keys[c]; },
  hit(c) { return !!this.pressed[c]; },
  setTouchMode() {
    if (this.touchMode) return;
    this.touchMode = true;
    document.body.classList.add('touch');
    // the HUD's scale depends on it (see ui.js): work it out again
    try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }
  },
  initTouch() {
    const coarse = window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (coarse || navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches) this.setTouchMode();
    window.addEventListener('touchstart', () => this.setTouchMode(), { passive: true, capture: true });
    const root = document.getElementById('touch');
    if (!root) return;
    const base = document.getElementById('joy'), knob = base.firstElementChild;
    const R = 58, LOOK = 1.9 / 2.4; // the sensitivity setting defaults to 2.4x
    const joy = { id: null, ox: 0, oy: 0 };
    const looks = new Map(), btns = new Map();
    const placeBase = (x, y) => { base.style.left = x + 'px'; base.style.top = y + 'px'; };
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
    // let go: the stick recentres (so you stop), but the base stays where your thumb last put it
    const resetJoy = () => {
      const placed = joy.id !== null || base.classList.contains('placed');
      joy.id = null; this.joyX = this.joyY = 0;
      base.classList.remove('active'); base.classList.toggle('placed', placed); setKnob(0, 0);
    };
    const press = (b, down) => {
      const k = b.dataset.k; if (down && b.dataset.act !== 'pause' && this.still()) return;
      b.classList.toggle('down', down);
      if (k) {
        if (down) { if (!this.keys[k]) this.pressed[k] = true; this.keys[k] = true; } else this.keys[k] = false;
        return;
      }
      if (!down) return;
      const act = b.dataset.act;
      // run and crouch are toggles, and turning one on turns the other off
      if (act === 'crouch' || act === 'run') {
        const crouch = act === 'crouch';
        if (crouch) this.crouchLatch = !this.crouchLatch; else this.runLatch = !this.runLatch;
        if (crouch && this.crouchLatch) this.runLatch = false;
        if (!crouch && this.runLatch) { this.crouchLatch = false; this.pressed.run = true; }
        const rb = document.getElementById('tbRun'), cb = document.getElementById('tbCrouch');
        if (rb) rb.classList.toggle('on', this.runLatch);
        if (cb) cb.classList.toggle('on', this.crouchLatch);
      }
      else if (act === 'inv') { if (this.onInvButton) this.onInvButton(); }
      else if (act === 'pause' && this.onPauseButton) this.onPauseButton();
      else if (act === 'talk' && this.onTalkButton) this.onTalkButton();
      else if (act === 'close') this.clicked = true; // the X beside an open note: the same as a tap on it
    };
    // the button a touch only just missed (within 20 points of its rim), the nearest if there are two
    const near = (x, y) => {
      let best = null, bd = 1;
      for (const b of root.querySelectorAll('.tb')) {
        const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden') continue;
        const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2) - r.width / 2;
        const q = d / (b.classList.contains('sm') ? 9 : 20 * (view.h >= 600 ? 1.3 : 1));
        if (q < bd) { bd = q; best = b; }
      }
      return best;
    };
    root.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const b = t.target && t.target.closest ? t.target.closest('.tb') : null;
        if (b) {
          const was = [this.runLatch, this.crouchLatch]; press(b, true);
          btns.set(t.identifier, { b, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now(), was, look: false }); continue;
        }
        if (this.workTouch && this.onX && this.onX(t.clientX, t.clientY)) { this.workBack = true; continue; } // (whatever the other fingers are doing)
        if (this.workTouch && this.padUp) { this.workPad = true; continue; } // (anywhere puts it back)
        if (this.workTouch && this.onPad && this.onPad(t.clientX, t.clientY)) this.padTap = { id: t.identifier, t: performance.now() }; // a tap on it brings it up; held, it's whatever that part of the screen does
        if (this.workTouch) { this.workPress(); this.workPts.set(t.identifier, [t.clientX, t.clientY]); this.workDowns.push([t.identifier, t.clientX, t.clientY]); this.workHeld(); continue; }
        // with a note up, a thumb on the paper scrolls or taps it whichever side it's on; off the paper the left side still walks
        const pr = this.scrollEl ? this.scrollEl.getBoundingClientRect() : null;
        const onPaper = !!pr && t.clientX > pr.left && t.clientX < pr.right && t.clientY > pr.top && t.clientY < pr.bottom;
        if (joy.id === null && !onPaper && t.clientX < view.w * 0.42) {
          joy.t0 = performance.now(); joy.far = 0;
          joy.id = t.identifier; joy.ox = t.clientX; joy.oy = t.clientY;
          placeBase(joy.ox, joy.oy); base.classList.remove('placed'); base.classList.add('active');
        } else {
          looks.set(t.identifier, { x: t.clientX, y: t.clientY, t0: performance.now(), moved: 0, b: this.scrollEl ? null : near(t.clientX, t.clientY) }); // b: if it turns out a tap and not a look round
        }
      }
    }, { passive: false });
    root.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const wp = this.workPts.get(t.identifier); if (wp) { wp[0] = t.clientX; wp[1] = t.clientY; continue; }
        // a thumb that came down on a button and then moves turns your head like any other. On Use it has to leave the button first:
        // that one is held, and what you're holding it on mustn't slide out of view under a thumb that only shifts. A quick swipe
        // that merely began on run or crouch wasn't a press: they go back as they were
        const B = btns.get(t.identifier);
        if (B) {
          const dx = t.clientX - B.x, dy = t.clientY - B.y, far = Math.hypot(t.clientX - B.x0, t.clientY - B.y0), r = B.b.offsetWidth / 2;
          B.x = t.clientX; B.y = t.clientY;
          if (!B.look && far > (B.b.dataset.k === 'KeyE' ? r + 8 : 14) && !this.workTouch && !this.scrollEl) B.look = true;
          else if (B.look) { this.mdx += dx * LOOK; this.mdy += dy * LOOK; }
          if (B.was && far > r + 8) {
            if (performance.now() - B.t0 < 220 && /run|crouch/.test(B.b.dataset.act || '')) { this.setCrouch(B.was[1]); if (B.was[0]) { this.runLatch = true; document.getElementById('tbRun').classList.add('on'); } }
            B.was = null;
          }
          continue;
        }
        if (t.identifier === joy.id) {
          let dx = t.clientX - joy.ox, dy = t.clientY - joy.oy;
          const d = Math.hypot(dx, dy); joy.far = Math.max(joy.far, d);
          if (d > R) { dx *= R / d; dy *= R / d; }
          setKnob(dx, dy);
          // dead zone, then a straight ramp to full speed at the rim
          const m = Math.min(1, d / R), out = m < 0.14 ? 0 : (m - 0.14) / 0.86;
          this.joyX = m ? dx / R / m * out : 0; this.joyY = m ? dy / R / m * out : 0;
          continue;
        }
        const L = looks.get(t.identifier);
        if (L) {
          const dx = t.clientX - L.x, dy = t.clientY - L.y;
          L.x = t.clientX; L.y = t.clientY; L.moved += Math.abs(dx) + Math.abs(dy);
          // a long page in hand scrolls instead of turning the head
          const se = this.scrollEl;
          if (se && se.scrollHeight > se.clientHeight + 2) { se.scrollTop -= dy; this.mdx += dx * LOOK * 0.15; continue; }
          this.mdx += dx * LOOK; this.mdy += dy * LOOK;
        }
      }
    }, { passive: false });
    // gone: the phone took the finger away from the page (a call, a swipe for home). It isn't a tap, and it isn't you letting go
    const end = (e, gone = false) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (this.workPts.has(t.identifier)) { const act = this.workTouch && this.workTouch.act; this.workPts.delete(t.identifier); this.workHeld(); if (gone && act && !this.workTouch.act) this.cuts++; const q = this.padTap; if (q && q.id === t.identifier) { if (!gone && performance.now() - q.t < 320) this.workPad = true; this.padTap = null; } continue; }
        if (t.identifier === joy.id) { if (!gone && this.scrollEl && joy.far < 14 && performance.now() - joy.t0 < 300) this.clicked = true; resetJoy(); continue; }
        const b = btns.get(t.identifier);
        if (b) { btns.delete(t.identifier); press(b.b, false); continue; }
        const L = looks.get(t.identifier);
        if (L) { looks.delete(t.identifier); if (!gone && L.moved < 14 && performance.now() - L.t0 < 300) { if (L.b && !this.workTouch) { press(L.b, true); press(L.b, false); } else this.clicked = true; } }
      }
    };
    root.addEventListener('touchend', (e) => end(e), { passive: false });
    root.addEventListener('touchcancel', (e) => end(e, true), { passive: false });
    this.releaseTouches = () => {
      resetJoy(); looks.clear(); this.workPts.clear(); this.workDowns.length = 0; this.workHeld();
      for (const { b } of btns.values()) press(b, false);
      btns.clear();
    };
  },
  wheel: 0, wheelUp: false, // the scroll wheel; and whether one of Clyde's is up (partner.js)
  endFrame() { this.pressed = {}; this.mdx = 0; this.mdy = 0; this.clicked = false; this.rclicked = false; this.wheel = 0; this.workBack = this.workPad = this.workFresh = false; },
};
