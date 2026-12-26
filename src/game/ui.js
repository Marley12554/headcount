import { G } from './state.js';
import { input, PEEK_W } from './input.js';
import { KEYS, keySvg } from './keycolors.js';
import { refFaceURL } from '../monster/face.js';
let refURL = null;

const $ = (id) => document.getElementById(id);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// a simple line drawing for an inventory card, by what the thing is
function itemIcon(it, big = false) {
  const n = (it.id + ' ' + it.name).toLowerCase();
  let d;
  if (/flashlight/.test(n)) d = 'M9 16h14l5-4v16l-5-4H9z M13 16v8';
  else if (/card|badge|pass|id\b/.test(n)) d = 'M8 12h24v16H8z M12 17h7 M12 21h10 M24 16h5v6h-5z';
  else if (/key/.test(n)) d = 'M9 20a5 5 0 1 0 10 0a5 5 0 1 0-10 0 M19 20h13 M28 20v4 M31 20v3';
  else if (/crowbar|bar\b/.test(n)) d = 'M10 31L28 11 M28 11c2-2 4-1 4 1 M10 31l-2-1';
  else if (/extinguisher/.test(n)) d = 'M16 15h8v17h-8z M18 15v-3h4v3 M22 12h6 M16 22h8';
  else if (/fuse|battery/.test(n)) d = 'M13 14h14v14H13z M17 11h6v3h-6z M17 21h6';
  else if (/note|paper|log|letter|list|memo/.test(n)) d = 'M12 9h12l5 5v18H12z M24 9v5h5 M16 19h9 M16 23h9 M16 27h6';
  else d = 'M11 15l9-5 9 5v11l-9 5-9-5z M11 15l9 5 9-5 M20 20v11';
  return `<svg viewBox="0 0 40 40"${big ? '' : ''}><path d="${d}"/></svg>`;
}

export class UI {
  constructor() {
    // everything on screen is drawn in --ui steps: 1 on a laptop or phone, bigger on a big screen (about 1.6 on a 1440p one),
    // so the HUD and the menus are the same size to the eye whatever the screen
    // On a phone the in-game HUD (hotbar, sprint bar, prompts, captions) is the computer's layout scaled
    // down to the screen, in proportion; the touch buttons and the menus keep the size a thumb needs
    const uiScale = () => {
      const k = Math.min(innerWidth / 1500, innerHeight / 820);
      document.documentElement.style.setProperty('--ui', Math.max(1, Math.min(2, k)).toFixed(3));
      const hud = document.getElementById('hud');
      if (hud) { if (document.body.classList.contains('touch')) hud.style.setProperty('--ui', Math.max(0.45, Math.min(2, k)).toFixed(3)); else hud.style.removeProperty('--ui'); }
    };
    this.uiScale = uiScale;
    uiScale(); addEventListener('resize', uiScale);
    this.ret = $('reticle'); this.cap = $('caption');
    this.invEl = $('invScreen'); this.invGrid = this.invEl ? this.invEl.querySelector('.invGrid') : null; this.invOpen = false;
    this.wireInv();
    this.note = $('note'); this.paper = $('paper'); this.paperBody = $('paperBody');
    this.capT = 0; this.reading = null; this.readT = 0;
    this.vc = $('vcursor');
    this.vcx = 0.5; this.vcy = 0.5; input.onX = (x, y) => this.onX(x, y); input.workAt = () => this.cursorAt();
    this.invShow = false;
    this.black = $('black');
    this.stam = $('stam'); this.stamFill = this.stam ? this.stam.firstElementChild : null; this.stamW = -1; this.stamFullT = 9; this.stamShow = false; this.stamTired = false;
  }
  // stamina: a thin white line in a case near the bottom of the screen. it closes in on the centre as
  // it drains, so the empty case shows what's been spent; pulses while it's too low to run on, and
  // fades away once it's full again
  updateStamina(dt) {
    const p = G.player, el = this.stam;
    if (!p || !el) return;
    const s = clamp01(p.stamina);
    this.stamFullT = s < 0.995 ? 0 : this.stamFullT + dt;
    const show = G.state === 'play' && !this.reading && this.stamFullT < 0.45;
    if (show !== this.stamShow) { this.stamShow = show; el.classList.toggle('show', show); }
    const tired = show && !!p.exhausted;
    if (tired !== this.stamTired) { this.stamTired = tired; el.classList.toggle('tired', tired); }
    // the bar: amber only while you're sprinting it down and it's low; red while it's spent. Getting it back it's
    // plain, so it never goes red, amber, plain on the way back up. The runner beside it and the run button keep
    // their own colour throughout
    const ic = this.stamIcon || (this.stamIcon = $('stamIcon'));
    if (show !== this.iconShow && ic) { this.iconShow = show; ic.classList.toggle('show', show); }
    const low = !p.exhausted && s < 0.3 && !!p.sprinting;
    if (low !== this.stamLow) { this.stamLow = low; el.classList.toggle('low', low); }
    const w = Math.round(s * 500) / 500;
    if (w !== this.stamW && this.stamFill) { this.stamW = w; this.stamFill.style.width = `calc((100% - 2px) * ${w})`; }
  }
  setReticle(on, prog) {
    this.ret.classList.toggle('on', !!on);
    const c = 2 * Math.PI * 9;
    this.ret.querySelector('.prog').setAttribute('stroke-dasharray', `${(prog || 0) * c} ${c}`);
  }
  hideReticle(h) { this.ret.classList.toggle('hide', !!h); }
  caption(text, dur = 3.2) {
    if (!text) return;
    this.cap.textContent = text;
    this.cap.classList.add('show');
    this.capT = dur;
  }
  // the hotbar: one slot per thing carried (the flashlight first), the one in hand lit. 1-9 or the scroll
  // wheel pick one; on a phone, a tap
  // the hotbar: one slot per thing carried (the flashlight isn't one: it's always to hand, on F), each slot a
  // picture of the thing itself, numbered, the one in hand lit. 1-9 or the scroll wheel pick one; picking
  // the one in hand again puts it away (just the flashlight then). On a phone, a tap does the same
  hotItems() { return G.invOrder.map((id) => ({ id, name: G.inv[id].name, desc: G.inv[id].desc || '' })); }
  slotPic(it) {
    const u = G.viewmodel && G.viewmodel.thumb(it.id);
    return u ? `<img src="${u}" alt="">` : itemIcon(it);
  }
  // at something you do by hand (handson.js): what to do and how far along it is, at the foot of the screen, and how to look
  // behind you. On a phone that's the two sides of the screen, lit for a couple of seconds the first times, until you've used them
  work(on) {
    document.body.classList.toggle('working', on); this.wk = {};
    const seen = () => { try { return +localStorage.getItem('hc_peek') || 0; } catch (e) { return 0; } };
    this.xs = null; if (!input.touchMode || !on) this.showCursor(on);
    this.peekT = on && !seen() ? 2.5 : 0; if (!on) document.body.classList.remove('peekHint');
  }
  // the red X, off whatever you're working on: at its top right corner (nx, ny: where that is on the screen, -1 to 1), or as
  // near to it as keeps clear of the edges, the task and, on a phone, the two sides you look round with. True with the cursor on it
  // inn: 1 to sit fully on the thing, inside the corner; 0 to sit astride it
  // keep: something on it that has to stay in sight (-1 to 1 too)
  workX(dt, nx, ny, inn = 1, keep = null, high = false) {
    const el = this.xEl || (this.xEl = $('workX')), W = window.innerWidth, H = window.innerHeight; let q = this.xs;
    if (!q || (q.t -= dt) <= 0 || q.W !== W || q.H !== H) { // (measured now and then: it's the same for seconds on end)
      const t = $('task'), b = { left: t.offsetLeft, right: t.offsetLeft + t.offsetWidth, bottom: t.offsetTop + t.offsetHeight }, cs = getComputedStyle(el), n = q || {};
      this.xs = q = Object.assign(n, { t: 0.25, W, H, s: el.offsetWidth || 48, top: parseFloat(cs.scrollMarginTop) || 0, b: t.classList.contains('show') && !t.classList.contains('none') ? b : null }); // (where it's laid out: not where it's still sliding in from)
    }
    const h = q.s / 2, u = q.s / 46, gap = input.touchMode ? 12 : 40 * u, side = input.touchMode ? PEEK_W * W : 0, on = (v, a, z) => Math.min(z, Math.max(a, v));
    const x0 = side + h + 8, x1 = W - side - h - 12, y0 = q.top + h + (input.touchMode ? 12 : 20 * u), y1 = H * 0.6, k0 = inn * (h + (input.touchMode ? 0 : 8 * u)); let x = on((nx + 1) / 2 * W - k0, x0, x1), y = on((1 - ny) / 2 * H + k0, y0, y1); if (high) { x = Math.max(x0, q.b ? Math.min(x1, q.b.left - gap - h) : x1); y = y0; }
    if (q.b && x + h + gap > q.b.left && x - h - gap < q.b.right && y - h - Math.min(gap, 30 * u) < q.b.bottom) { const l = q.b.left - gap - h, d = q.b.bottom + Math.min(gap, 30 * u) + h; const hides = keep && Math.abs((keep.x + 1) / 2 * W - l) < h + 14 && Math.abs((1 - keep.y) / 2 * H - y) < h + 14; if (l >= x0 && x - l < d - y && !hides) x = l; else y = Math.min(d, y1); }
    if (q.x === undefined) { q.x = x; q.y = y; const far = h + 8 + H * 0.12; if (Math.abs(this.vcx * W - x) < far && Math.abs(this.vcy * H - y) < far) this.vcy = Math.min(0.9, (y + far) / H); } // (the cursor starts well clear of it)
    else { const k = 1 - Math.exp(-9 * dt); q.x += (x - q.x) * k; q.y += (y - q.y) * k; }
    el.style.transform = `translate(${(q.x - h).toFixed(1)}px, ${(q.y - h).toFixed(1)}px)`;
    if (input.touchMode) return false;
    this.moveCursor(1 / 2.4); const over = this.onX(this.vcx * W, this.vcy * H); if (over !== q.over) { q.over = over; el.classList.toggle('on', over); } return over;
  }
  onX(x, y) { const q = this.xs; return !!q && q.x !== undefined && Math.abs(x - q.x) < q.s / 2 + 8 && Math.abs(y - q.y) < q.s / 2 + 8; }
  // the parts of the screen a page held up can have [left, top, right, bottom], px: beside or under the red X and the task
  padRoom() {
    const W = window.innerWidth, H = window.innerHeight, q = this.xs, m = input.touchMode ? PEEK_W * W * 0.5 : W * 0.03, g = Math.max(8, H * 0.014), all = [m, g, W - m, H - g]; if (!q || q.x === undefined) return [all];
    const h = q.s / 2 + g + 2, a = [q.x - h, q.y - h, q.x + h, q.y + h], b = q.b ? [q.b.left - g, 0, W, q.b.bottom + g] : a, l = Math.min(a[0], b[0]), d = Math.max(a[3], b[3]), out = [[m, g, l, H - g], [m, d, W - m, H - g]];
    if (a[0] > b[0]) out.push([m, a[3], b[0], H - g]); else out.push([a[2], b[3], W - m, H - g], [m, a[3], b[0], H - g], [m, g, b[0], a[1]]);
    const ok = out.filter((f) => f[2] - f[0] > 40 && f[3] - f[1] > 40); return ok.length ? ok : [all];
  }
  peeked() { if (this.didPeek) return; this.didPeek = true; try { localStorage.setItem('hc_peek', '1'); } catch (e) { /* private mode */ } }
  vcOn(on) { if (on !== this.vcHot) { this.vcHot = on; this.vc.classList.toggle('on', on); } }
  // the look-behind keys, out of the way while you're using them
  workKeys(on) { if (on !== this.wkOn) { this.wkOn = on; (this.workEl || (this.workEl = $('work'))).classList.toggle('none', !on); } }
  updateHotbar(dt) {
    const hb = this.hotbar || (this.hotbar = $('hotbar'));
    if (!hb) return;
    const items = this.hotItems(), key = items.map((i) => i.id).join(',');
    if (key !== this.hotKey) {
      const prev = this.hotKey ? this.hotKey.split(',').filter(Boolean) : [];
      this.hotKey = key;
      hb.innerHTML = items.map((it, i) => `<div class="hs${KEYS[it.id] ? ' keyed' : ''}" data-i="${i}"${KEYS[it.id] ? ` style="--kc:${KEYS[it.id].css}"` : ''}><b>${i + 1}</b>${this.slotPic(it)}${keySvg(it.id)}</div>`).join('');
      hb.classList.toggle('empty', !items.length);
      if (!this.hotWired) { this.hotWired = true; hb.addEventListener('click', (e) => { const s = e.target.closest('.hs'); if (s) this.pickHot(+s.dataset.i); }); }
      // keep what's in hand where it now sits; if it got used up, hands go back to just the flashlight
      let sel = G.held ? items.findIndex((i) => i.id === G.held) : -1;
      if (items.length > prev.length && this.hotPrimed) sel = items.length - 1; // what you just took
      // what you just took is in your hand, straight away
      if (G.selectNext) { const j = items.findIndex((i) => i.id === G.selectNext); if (j >= 0) sel = j; G.selectNext = null; }
      this.hotPrimed = true;
      this.selectHot(sel, sel >= 0 && G.held !== items[sel].id);
    }
    if (G.state === 'play' && !this.invOpen && !this.reading) {
      for (let k = 1; k <= 9; k++) if (input.hit('Digit' + k) && k <= items.length) this.pickHot(k - 1);
      if (input.wheel && items.length) {
        this.wheelAcc = (this.wheelAcc || 0) + input.wheel;
        // round the slots and one step past the end, where nothing is in hand
        if (Math.abs(this.wheelAcc) >= 50) { const n = items.length + 1; this.selectHot(((this.hotSel + 1 + Math.sign(this.wheelAcc)) % n + n) % n - 1, true); this.wheelAcc = 0; }
      }
    }
    if (this.hotLively > 0) { this.hotLively -= dt; if (this.hotLively <= 0) { hb.classList.remove('lively'); const hn = $('hotName'); if (hn) hn.classList.remove('show'); } }
  }
  // a number key or a tap: that slot into your hand, or, if it's already there, put it away
  pickHot(i) { this.selectHot(i === this.hotSel ? -1 : i, true); }
  selectHot(i, show = true) {
    const hb = this.hotbar; if (!hb) return;
    this.hotSel = i;
    [...hb.children].forEach((c, k) => c.classList.toggle('sel', k === i));
    const it = i >= 0 ? this.hotItems()[i] : null; G.held = it ? it.id : null;
    if (!show) return;
    hb.classList.add('lively'); this.hotLively = 1.6;
    // its name, just over the bar, while the bar is lit
    const hn = $('hotName');
    if (hn) { hn.innerHTML = it ? keySvg(it.id) + esc(it.name) : 'Flashlight only'; hn.classList.add('show'); }
  }
  update(dt) {
    if (this.peekT > 0) { this.peekT -= dt; document.body.classList.toggle('peekHint', this.peekT > 0 && this.peekT < 2.2); } // (once you're up to the panel, for about two seconds)
    this.updateStamina(dt);
    this.updateHotbar(dt);
    const ci = this.crouchInd || (this.crouchInd = $('crouchInd'));
    if (ci) { const on = !!(G.player && G.player.crouching && G.state === 'play'); if (on !== this.crouchShown) { this.crouchShown = on; ci.classList.toggle('show', on); } }
    if (this.capT > 0) { this.capT -= dt; if (this.capT <= 0) this.cap.classList.remove('show'); }
    if (this.reading) {
      this.readT += dt;
      // paper lit only by the flashlight
      const lit = G.flashlight && G.flashlight.on;
      this.paper.classList.toggle('dark', !lit && !this.reading.selfLit);
      // put down when the player walks away / presses E / clicks
      const p = G.player;
      const moved = p && this.readPos && Math.hypot(p.pos.x - this.readPos.x, p.pos.z - this.readPos.z) > 0.9;
      if (this.readT > 0.35 && (input.hit('KeyE') || input.clicked || input.hit('Escape') || moved)) this.closeNote();
    }
    // inventory: I (or the bag button) opens and closes it; the game keeps running behind it
    if (input.hit('KeyI') && G.state === 'play' && !G.atWork) this.toggleInv();
    if (this.invOpen) {
      if (G.state !== 'play' || G.game.paused) this.toggleInv(false);
      else if (!input.touchMode) {
        // with a mouse: a cursor moves over the cards instead of the view turning; click picks one
        this.moveCursor();
        const el = document.elementFromPoint(this.vcx * window.innerWidth, this.vcy * window.innerHeight);
        const card = el && el.closest ? el.closest('.invItem') : null;
        for (const c of this.invGrid.children) c.classList.toggle('hover', c === card);
        if (input.clicked) { if (card) this.inspect(card.dataset.id); else if (!el || !el.closest('.invPanel')) this.toggleInv(false); }
      }
    }
  }
  invItems() {
    // the flashlight is always in hand
    return [{ id: '_flashlight', name: 'Flashlight', desc: '' }, ...G.invOrder.map((id) => ({ id, name: G.inv[id].name, desc: G.inv[id].desc || '' }))];
  }
  renderInv() {
    if (!this.invGrid) return;
    this.invGrid.innerHTML = this.invItems().map((it) => `<div class="invItem" data-id="${it.id}">${this.slotPic(it)}<span>${keySvg(it.id)}${esc(it.name)}</span></div>`).join('');
  }
  toggleInv(on = !this.invOpen) {
    if (!this.invEl || on === this.invOpen) return;
    this.invOpen = on;
    if (on) { this.renderInv(); if (this.reading) this.closeNote(); if (input.releaseTouches) input.releaseTouches(); }
    this.invEl.classList.toggle('hidden', !on);
    document.body.classList.toggle('invOpen', on);
    const btn = $('tbInv'); if (btn) btn.classList.toggle('on', on);
    if (G.player) G.player.invLook = on && !input.touchMode; // the mouse drives the cursor instead
    if (!input.touchMode) this.showCursor(on);
    if (G.audio) G.audio.play('bag', { vol: 0.5, rev: 0.05 });
  }
  wireInv() {
    if (!this.invEl) return;
    input.onInvButton = () => this.toggleInv();
    // a tap on a card looks at it; a tap anywhere outside the panel closes
    this.invEl.addEventListener('click', (e) => {
      if (!input.touchMode) return; // mouse picks go through the cursor
      const card = e.target.closest('.invItem');
      if (card) this.inspect(card.dataset.id);
      else if (!e.target.closest('.invPanel')) this.toggleInv(false);
    });
  }
  inspect(id) {
    const it = this.invItems().find((x) => x.id === id);
    if (!it) return;
    this.toggleInv(false);
    this.openNote({ style: 'item', selfLit: true, html: `${itemIcon(it, true)}<h1>${keySvg(it.id)}${esc(it.name)}</h1>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}` });
  }
  openNote(n) {
    this.reading = n; this.readT = 0;
    document.body.classList.add('reading'); // on a phone the buttons and hotbar clear off the page (style.css)
    this.readPos = G.player ? { x: G.player.pos.x, z: G.player.pos.z } : null;
    this.paper.className = '';
    if (n.style) this.paper.classList.add(n.style); if (n.by) this.paper.classList.add(n.by);
    this.paperBody.innerHTML = n.html;
    const rf = this.paperBody.querySelector('#refface');
    if (rf) { if (!refURL) refURL = refFaceURL(); rf.innerHTML = `<img src="${refURL}" style="width:56%">`; }
    this.paper.style.setProperty('--full', '0px'); this.paper.style.setProperty('--full', this.paper.scrollHeight + 'px'); // (how long the page is, for what lies over the whole of it)
    this.paper.classList.add('open');
    this.paper.scrollTop = 0;
    input.scrollEl = input.touchMode ? this.paper : null;
    this.hideReticle(true);
    if (G.audio) G.audio.play('paper', { vol: 0.8, rev: 0.1 });
    if (n.onRead) n.onRead();
  }
  closeNote() {
    if (!this.reading) return;
    this.paper.classList.remove('open');
    this.reading = null;
    document.body.classList.remove('reading');
    input.scrollEl = null;
    this.hideReticle(false);
    if (G.audio) G.audio.play('paper', { vol: 0.5, rev: 0.1 });
  }
  // where the work cursor is this instant (px): where it's drawn, and what the mouse has moved since
  cursorAt() {
    const W = window.innerWidth, H = window.innerHeight, k = (input.sens || 1) / 2.4, on = (v) => Math.min(1, Math.max(0, v)); if (!input.locked && input.cx !== undefined) return [input.cx, input.cy];
    return [on(this.vcx + input.mdx / W * k) * W, on(this.vcy + input.mdy / H * k) * H];
  }
  showCursor(on) { this.vc.style.display = on ? 'block' : 'none'; if (on) { this.vcx = 0.5; this.vcy = 0.55; } }
  moveCursor(k = 1) {
    if (!input.locked && input.cx !== undefined) { this.vcx = input.cx / window.innerWidth; this.vcy = input.cy / window.innerHeight; } // (the page couldn't take the mouse)
    else this.vcx = Math.min(1, Math.max(0, this.vcx + input.mdx / window.innerWidth * (input.sens || 1) * k));
    if (input.locked || input.cx === undefined) this.vcy = Math.min(1, Math.max(0, this.vcy + input.mdy / window.innerHeight * (input.sens || 1) * k));
    this.vc.style.left = this.vcx * 100 + '%'; this.vc.style.top = this.vcy * 100 + '%';
  }
  fadeBlack(v, ms = 200) { this.black.style.transition = `opacity ${ms}ms`; this.black.style.opacity = v; }
}
