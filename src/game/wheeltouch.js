// Clyde's wheels (talk and marks): how they look and how they work by touch. partner.js builds them and
// decides what each choice does; this dresses them as a radial menu (solid wedges round a hub with Clyde's
// spark, Cancel the bottom wedge) and drives them by touch through partner's own wheelSel, markWheel and
// closeWheel: tap a wedge, or put a finger down, slide onto a wedge and let go. Cancel, the hub or a tap off
// the wheel picks nothing.
import { G } from './state.js';

const CANCEL = -2;
// the ring, in --ui px: inner and outer radius of the wedges
const RI = 58, RO = 156, RM = (RI + RO) / 2, GAP = 0.035;
// the same slot order as partner.js: slot 0 (straight down) is Cancel, the options clockwise from just left of the top
const slotOf = (i, n) => (i + Math.floor(n / 2) - 1 + n) % n + 1;
const SPARK = '<svg class="spark" viewBox="0 0 24 24"><path d="M12 1.5l2.2 7.2 7.3 1.3-7.3 1.6L12 22.5l-2.2-10.9L2.5 10l7.3-1.3z"/></svg>';
const PIN = '<svg class="spark" viewBox="0 0 24 24"><path d="M12 22s-7-7.6-7-12.6a7 7 0 0 1 14 0C19 14.4 12 22 12 22z"/><circle cx="12" cy="9.4" r="2.4" fill="#120c08"/></svg>';

const NS = 'http://www.w3.org/2000/svg';
function wedge(a0, a1) {
  const p = (r, a) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(RO, a0)} A${RO} ${RO} 0 ${big} 1 ${p(RO, a1)} L${p(RI, a1)} A${RI} ${RI} 0 ${big} 0 ${p(RI, a0)} Z`;
}
function dress(W) {
  if (!W || W.dressed) return;
  W.dressed = true;
  const el = W.el, n = W.items.length, A = Math.PI * 2 / (n + 1);
  el.classList.add('radial');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ring'); svg.setAttribute('viewBox', `${-RO - 4} ${-RO - 4} ${2 * RO + 8} ${2 * RO + 8}`);
  W.slotEls = []; W.slotOpt = [];
  for (let k = 0; k <= n; k++) {
    const a = Math.PI / 2 + k * A;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', wedge(a - A / 2 + GAP, a + A / 2 - GAP));
    const opt = k === 0 ? W.cancel : W.opts[W.items.findIndex((w, i) => slotOf(i, n) === k)];
    path.setAttribute('class', 'wg' + (k === 0 ? ' cancel' : '') + (opt && opt.classList.contains('warn') ? ' warn' : ''));
    svg.appendChild(path);
    W.slotEls[k] = path; W.slotOpt[k] = opt;
    // the label in the middle of its wedge
    if (opt) { opt.style.left = `calc(50% + ${(Math.cos(a) * RM).toFixed(1)}px * var(--ui))`; opt.style.top = `calc(50% + ${(Math.sin(a) * RM).toFixed(1)}px * var(--ui))`; }
  }
  el.insertBefore(svg, el.firstChild);
  // the hub: Clyde's spark (a pin on the mark wheel) over the name
  const hub = el.querySelector('.hub');
  if (hub) hub.insertAdjacentHTML('afterbegin', W.key === 'Q' ? PIN : SPARK);
  // the wedge under the highlighted choice lights with it
  const sync = () => { for (let k = 0; k <= n; k++) { const o = W.slotOpt[k]; W.slotEls[k].classList.toggle('sel', !!(o && o.classList.contains('sel'))); } };
  new MutationObserver(sync).observe(el, { subtree: true, attributes: true, attributeFilter: ['class'] });
  sync();
}
// on a phone the wheel is drawn smaller than on a computer (the computer's size would cover the screen)
function scaleWheels() {
  const touch = document.body.classList.contains('touch');
  const k = Math.min(innerWidth / 1500, innerHeight / 820);
  for (const el of document.querySelectorAll('.pwheel')) {
    if (touch) el.style.setProperty('--ui', Math.max(0.62, Math.min(1, k * 1.5)).toFixed(3)); else el.style.removeProperty('--ui');
  }
}

export function setupWheelTouch() {
  const pa = () => G.partner;
  const dressAll = () => { const p = pa(); if (p && p.wheels) for (const W of Object.values(p.wheels)) dress(W); scaleWheels(); };
  dressAll();
  addEventListener('resize', scaleWheels);
  let pid = null, moved = false, x0 = 0, y0 = 0;
  // which choice is under the finger, by where it is round the ring: an option's index, CANCEL, or -1 (the hub, or off the wheel)
  const under = (x, y) => {
    const p = pa(), W = p && p.wheel; if (!W) return -1;
    const s = parseFloat(getComputedStyle(W.el).getPropertyValue('--ui')) || 1;
    const dx = x - innerWidth / 2, dy = y - innerHeight / 2, r = Math.hypot(dx, dy) / s;
    if (r < RI * 0.85 || r > RO * 1.3) return -1;
    const n = W.items.length, A = Math.PI * 2 / (n + 1);
    let a = Math.atan2(dy, dx) - Math.PI / 2; a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const k = Math.round(a / A) % (n + 1);
    if (k === 0) return CANCEL;
    return W.items.findIndex((w, i) => slotOf(i, n) === k);
  };
  const pick = (x, y) => { const p = pa(); const k = under(x, y); p.wheelSel = k; p.markWheel(); return k; };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const wh = e.target && e.target.closest ? e.target.closest('.pwheel.show') : null;
    const p = pa();
    if (!wh || !p || !p.wheelOpen) return;
    e.preventDefault(); e.stopPropagation();
    pid = e.pointerId; moved = false; x0 = e.clientX; y0 = e.clientY;
    try { wh.setPointerCapture(pid); } catch (err) { /* ignore */ }
    pick(e.clientX, e.clientY);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    const p = pa(); if (!p || !p.wheelOpen) { pid = null; return; }
    if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) moved = true;
    pick(e.clientX, e.clientY);
    e.preventDefault();
  }, true);
  const up = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    const p = pa(); if (!p || !p.wheelOpen) return;
    e.preventDefault(); e.stopPropagation();
    const k = e.type === 'pointercancel' ? -1 : pick(e.clientX, e.clientY);
    if (k >= 0) { p.wheelSel = k; p.closeWheel(true); }
    else if (k === CANCEL || !moved) p.closeWheel(false); // Cancel, the hub, or a tap off the wheel
    // a slide that ended off the choices: the wheel stays up for another go
  };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
}
