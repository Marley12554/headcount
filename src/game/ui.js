import { G } from './state.js';
import { input } from './input.js';
import { refFaceURL } from '../monster/face.js';
let refURL = null;

const $ = (id) => document.getElementById(id);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class UI {
  constructor() {
    this.ret = $('reticle'); this.cap = $('caption'); this.inv = $('inv');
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
  update(dt) {
    this.updateStamina(dt);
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
    const tab = input.down('Tab');
    if (tab !== this.invShow) { this.invShow = tab; if (tab) this.renderInv(); this.inv.classList.toggle('show', tab); }
  }
  renderInv() {
    const ids = G.invOrder;
    if (!ids.length) { this.inv.innerHTML = '<div class="none">Nothing but the flashlight.</div>'; return; }
    this.inv.innerHTML = ids.map((id) => `<div class="it">${G.inv[id].name}${G.inv[id].desc ? `<small>${G.inv[id].desc}</small>` : ''}</div>`).join('');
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
