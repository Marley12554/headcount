import { G } from './state.js';
import { input } from './input.js';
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
    const uiScale = () => { const k = Math.min(innerWidth / 1500, innerHeight / 820); document.documentElement.style.setProperty('--ui', Math.max(1, Math.min(2, k)).toFixed(3)); };
    uiScale(); addEventListener('resize', uiScale);
    this.ret = $('reticle'); this.cap = $('caption');
    this.invEl = $('invScreen'); this.invGrid = this.invEl ? this.invEl.querySelector('.invGrid') : null; this.invOpen = false;
    this.wireInv();
    this.note = $('note'); this.paper = $('paper'); this.paperBody = $('paperBody');
    this.capT = 0; this.reading = null; this.readT = 0;
    this.vc = $('vcursor');
    this.vcx = 0.5; this.vcy = 0.5;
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
    // the runner beside it, and the run button on a phone: amber running low, red while sprint is spent
    const lvl = p.exhausted ? 'out' : s < 0.3 ? 'low' : '';
    const ic = this.stamIcon || (this.stamIcon = $('stamIcon')), rb = this.runBtn || (this.runBtn = $('tbRun'));
    if (show !== this.iconShow && ic) { this.iconShow = show; ic.classList.toggle('show', show); }
    if (lvl !== this.stamLvl) {
      this.stamLvl = lvl;
      for (const e of [ic, rb]) if (e) { e.classList.toggle('low', lvl === 'low'); e.classList.toggle('out', lvl === 'out'); }
      el.classList.toggle('low', lvl === 'low');
    }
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
  updateHotbar(dt) {
    const hb = this.hotbar || (this.hotbar = $('hotbar'));
    if (!hb) return;
    const items = this.invItems(), key = items.map((i) => i.id).join(',');
    if (key !== this.hotKey) {
      this.hotKey = key;
      hb.innerHTML = items.map((it, i) => `<div class="hs" data-i="${i}"><b>${i + 1}</b>${itemIcon(it)}</div>`).join('');
      if (!this.hotWired) { this.hotWired = true; hb.addEventListener('click', (e) => { const s = e.target.closest('.hs'); if (s) this.selectHot(+s.dataset.i); }); }
      this.hotSel = Math.min(this.hotSel ?? 0, items.length - 1);
      // what was in hand got used up: back to the flashlight
      if (G.held && !items.some((i) => i.id === G.held)) this.hotSel = 0;
      if (this.lastCount !== undefined && items.length > this.lastCount) this.hotSel = items.length - 1; // what you just took
      // what you just took is in your hand, straight away
      if (G.selectNext) { const j = items.findIndex((i) => i.id === G.selectNext); if (j >= 0) this.hotSel = j; G.selectNext = null; }
      this.lastCount = items.length;
      this.selectHot(this.hotSel);
    }
    if (G.state === 'play' && !this.invOpen && !this.reading) {
      for (let k = 1; k <= 9; k++) if (input.hit('Digit' + k) && k <= items.length) this.selectHot(k - 1);
      if (input.wheel) { this.wheelAcc = (this.wheelAcc || 0) + input.wheel; if (Math.abs(this.wheelAcc) >= 50) { this.selectHot((this.hotSel + Math.sign(this.wheelAcc) + items.length) % items.length); this.wheelAcc = 0; } }
    }
    if (this.hotLively > 0) { this.hotLively -= dt; if (this.hotLively <= 0) { hb.classList.remove('lively'); const hn = $('hotName'); if (hn) hn.classList.remove('show'); } }
  }
  selectHot(i) {
    const hb = this.hotbar; if (!hb) return;
    this.hotSel = i;
    [...hb.children].forEach((c, k) => c.classList.toggle('sel', k === i));
    hb.classList.add('lively'); this.hotLively = 1.6;
    const it = this.invItems()[i]; G.held = it ? it.id : null;
    // its name, just over the bar, while the bar is lit
    const hn = $('hotName');
    if (hn && it) { hn.textContent = it.name; hn.classList.add('show'); }
  }
  update(dt) {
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
    if (input.hit('KeyI') && G.state === 'play') this.toggleInv();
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
    this.invGrid.innerHTML = this.invItems().map((it) => `<div class="invItem" data-id="${it.id}">${itemIcon(it)}<span>${esc(it.name)}</span></div>`).join('');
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
    this.openNote({ style: 'item', selfLit: true, html: `${itemIcon(it, true)}<h1>${esc(it.name)}</h1>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}` });
  }
  openNote(n) {
    this.reading = n; this.readT = 0;
    this.readPos = G.player ? { x: G.player.pos.x, z: G.player.pos.z } : null;
    this.paper.className = '';
    if (n.style) this.paper.classList.add(n.style);
    this.paperBody.innerHTML = n.html;
    const rf = this.paperBody.querySelector('#refface');
    if (rf) { if (!refURL) refURL = refFaceURL(); rf.innerHTML = `<img src="${refURL}" style="width:56%">`; }
    void this.paper.offsetWidth;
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
    input.scrollEl = null;
    this.hideReticle(false);
    if (G.audio) G.audio.play('paper', { vol: 0.5, rev: 0.1 });
  }
  showCursor(on) { this.vc.style.display = on ? 'block' : 'none'; if (on) { this.vcx = 0.5; this.vcy = 0.55; } }
  moveCursor() {
    this.vcx = Math.min(1, Math.max(0, this.vcx + input.mdx / window.innerWidth * (input.sens || 1)));
    this.vcy = Math.min(1, Math.max(0, this.vcy + input.mdy / window.innerHeight * (input.sens || 1)));
    this.vc.style.left = this.vcx * 100 + '%'; this.vc.style.top = this.vcy * 100 + '%';
  }
  fadeBlack(v, ms = 200) { this.black.style.transition = `opacity ${ms}ms`; this.black.style.opacity = v; }
}
