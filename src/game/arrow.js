// The arrow on the menus' lists: one to a list, on whatever was touched or pointed at last (class on). A finger put down on a line
// brings it there at once, and dragged up and down the list it takes the arrow along; between the lines, or off the list, the arrow
// stays where it was. Letting go after that picks nothing: only a plain tap on a line does (its own click, as ever). What can't be
// picked is stepped over. The settings beside the pause menu's list are left to scroll and slide.
const LISTS = [['#title', '#titleMenu'], ['#newAsk', '.mainbtns'], ['#pause', '.side'], ['#controls', '.side'], ['#ending', '#endText']];
const NEAR = 30; // px to either side of the list that still count as on it: a thumb drifts
const items = (list) => [...list.querySelectorAll('.mi')], can = (m) => !m.classList.contains('off') && !m.classList.contains('hidden');
const put = (list, m) => { for (const o of items(list)) if (o !== m) o.classList.remove('on'); if (m) m.classList.add('on'); };
// a menu has just come up: the arrow's on the first line there is to pick
export function arrowHome(screen) { const q = LISTS.find((l) => l[0] === screen), list = q && document.querySelector(q[0] + ' ' + q[1]); if (list) put(list, items(list).find(can)); }

export function setupArrow() {
  for (const [s, l] of LISTS) {
    const screen = document.querySelector(s); if (!screen) continue;
    const list = () => screen.querySelector(l);
    // the line at this point: by its height alone on a list that goes down (its words can be short), and by both on one that goes across
    const at = (x, y) => {
      const L = list(); if (!L) return null;
      const all = items(L).filter(can).map((m) => [m, m.getBoundingClientRect()]).filter(([, r]) => r.width > 0); if (!all.length) return null;
      const x0 = Math.min(...all.map((q) => q[1].left)) - NEAR, x1 = Math.max(...all.map((q) => q[1].right)) + NEAR; if (x < x0 || x > x1) return null;
      const row = all.filter(([, r]) => y >= r.top && y < r.bottom); if (row.length < 2) return row.length ? row[0][0] : null;
      const hit = row.find(([, r]) => x >= r.left && x < r.right); return hit ? hit[0] : null;
    };
    // id: the finger that has the arrow; first: the line it was put down on; far: it has been on another since, so it's no tap
    let id = null, first = null, far = false; const spare = new Set();
    const find = (e, k) => [...e.touches].some((t) => t.identifier === k);
    screen.addEventListener('touchstart', (e) => {
      if (id !== null && !find(e, id)) id = null; for (const k of spare) if (!find(e, k)) spare.delete(k); // (one that went without a word)
      for (const t of e.changedTouches) {
        if (t.target.closest && t.target.closest('#pset, .ckeys')) continue;
        const m = at(t.clientX, t.clientY);
        if (id !== null && first) { spare.add(t.identifier); continue; } // a second finger: it does nothing till the first is up
        if (id !== null) spare.add(id); // (the one before was only resting somewhere off the list)
        id = t.identifier; first = m; far = false; if (m) put(list(), m);
      }
    }, { passive: true });
    screen.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) { const m = at(t.clientX, t.clientY); if (m !== first) far = true; if (m && !m.classList.contains('on')) put(list(), m); }
    }, { passive: true });
    const up = (e) => {
      for (const t of e.changedTouches) {
        // (no click comes of a touch that's refused here)
        if (spare.delete(t.identifier)) { if (e.cancelable) e.preventDefault(); } else if (t.identifier === id) { if (far && e.cancelable) e.preventDefault(); id = null; first = null; }
      }
    };
    screen.addEventListener('touchend', up, { passive: false }); screen.addEventListener('touchcancel', up, { passive: false });
    // a mouse takes the same arrow along (a phone makes up mouse moves after a tap: those aren't one)
    screen.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const m = e.target.closest && e.target.closest('.mi'), L = list(); if (m && L && L.contains(m) && can(m) && !m.classList.contains('on')) put(L, m); }, { passive: true });
  }
}
