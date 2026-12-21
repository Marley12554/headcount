// Clyde's wheels (talk and marks) on a touch screen. Tap a choice, or put a finger down anywhere, slide onto
// a choice and let go: that choice is made. Let go on Cancel, or tap off the choices, and nothing is.
// (The wheels are built in partner.js; this only drives them by touch, through its own wheelSel, markWheel
// and closeWheel. Before this, the full-screen touch layer sat over the wheels and took every tap.)
import { G } from './state.js';

const CANCEL = -2;
export function setupWheelTouch() {
  let pid = null, moved = false, x0 = 0, y0 = 0;
  const pa = () => G.partner;
  // which choice is under the finger: an option's index, CANCEL, or -1 for none
  const under = (x, y) => {
    const p = pa(), W = p && p.wheel; if (!W) return -1;
    const el = document.elementFromPoint(x, y), o = el && el.closest ? el.closest('.opt') : null;
    if (!o) return -1;
    if (o === W.cancel) return CANCEL;
    return W.opts.indexOf(o);
  };
  const pick = (x, y) => { const p = pa(); const k = under(x, y); p.wheelSel = k; p.markWheel(); return k; };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const wh = e.target && e.target.closest ? e.target.closest('.pwheel.show') : null;
    const p = pa();
    if (!wh || !p || !p.wheelOpen) return;
    // ours, not the wheel's own handlers (a touch on the open space round the ring used to close it at once)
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
    else if (k === CANCEL || !moved) p.closeWheel(false); // Cancel, or a tap off the choices
    // a slide that ended between choices: the wheel stays up for another go
  };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
}
