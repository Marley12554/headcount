// The task list's look: written by hand, straight over the game, with no paper behind it. A neat hand, but a hand: no two
// letters quite alike, and a line that isn't ruler straight. objectives.js says what's written and when.
const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

// each letter a touch off true, and the whole line drifting a little up and down; words stay in one piece when it wraps
function hand(into, text, seed) {
  into.textContent = ''; const r = rng(seed), all = []; let drift = r() * 6, word = null;
  for (const c of text) {
    if (c === ' ') { into.appendChild(document.createTextNode(' ')); word = null; continue; }
    if (!word) { word = document.createElement('u'); into.appendChild(word); }
    const s = document.createElement('s'), up = Math.sin(drift) * 0.026 + (r() - 0.5) * 0.034; drift += 0.21 + r() * 0.12; s.textContent = c;
    s.style.transform = `translateY(${up.toFixed(3)}em) rotate(${((r() - 0.5) * 4.6).toFixed(2)}deg) scale(${(0.985 + r() * 0.05).toFixed(3)}, ${(0.965 + r() * 0.08).toFixed(3)})`; word.appendChild(s); all.push(s);
  }
  return all;
}
export const heading = (task) => hand(task.querySelector('h4 span'), 'Task list', 41);

// one line of the list: its box, its words, and the pen that goes through them
export class Entry {
  constructor(row) { this.row = row; this.words = row.querySelector('b span'); this.strokes = row.querySelector('.pen'); this.letters = []; this.pen = null; }
  // the words, a letter at a time in the order they're written
  write(text, quick) {
    const c = this.row.classList, box = this.words.parentNode; c.remove('done', 'out', 'in', 'none'); this.strokes.innerHTML = ''; box.style.width = ''; void this.row.offsetWidth;
    this.letters = hand(this.words, text, text.length * 131 + text.charCodeAt(0)); const each = Math.min(0.034, 1.25 / text.length);
    // as wide as its longest line and no wider, so it sits at the edge of the screen (in ems: it follows the size)
    const L = this.lines(), wide = Math.max(...L.map((l) => l.b)) - Math.min(...L.map((l) => l.a)); if (wide > 0) box.style.width = (wide / parseFloat(getComputedStyle(box).fontSize) + 0.06).toFixed(3) + 'em';
    if (!quick) { c.add('in'); for (const s of this.letters) s.style.visibility = 'hidden'; }
    this.pen = quick ? null : { t: -0.12, i: 0, each };
    return { secs: this.letters.length * each };
  }
  tick(dt) { const p = this.pen, a = this.letters; if (!p) return; p.t += dt; while (p.i < a.length && p.t >= p.i * p.each) a[p.i++].style.visibility = ''; if (p.i >= a.length) this.pen = null; }
  // where each line of it is
  lines() {
    const out = []; for (const s of this.letters) { const y = s.offsetTop; let l = out[out.length - 1]; if (!l || Math.abs(l.y - y) > 6) out.push(l = { y, h: s.offsetHeight, a: s.offsetLeft, b: 0 }); l.b = s.offsetLeft + s.offsetWidth; }
    return out;
  }
  // ticked, and the pen through each line, one after the other; how many
  strike() {
    if (this.pen) { this.pen.t = 1e9; this.tick(0); }
    const L = this.lines(), r = rng(this.letters.length * 977 + 5); let h = '', t = 0.3;
    for (const l of L) {
      const y = l.y + l.h * 0.56, w = l.b - l.a, dur = 0.1 + w / 900, k = l.h * 0.17, j = () => (r() - 0.5) * 2 * k, a = l.a - 3 - r() * 3, b = l.b + 3 + r() * 5;
      h += `<path pathLength="1" style="animation-duration:${dur.toFixed(2)}s;animation-delay:${t.toFixed(2)}s" d="M${a.toFixed(1)} ${(y + j() * 0.7).toFixed(1)} C${(a + w * 0.3).toFixed(1)} ${(y + (j() - k) * 2).toFixed(1)} ${(a + w * 0.62).toFixed(1)} ${(y + (j() + k) * 2).toFixed(1)} ${b.toFixed(1)} ${(y + j() - k * 0.6).toFixed(1)}"/>`; t += dur + 0.09;
    }
    this.strokes.innerHTML = h; this.row.classList.remove('in'); this.row.classList.add('done'); return L.length;
  }
  fade() { this.row.classList.add('out'); }
  clear() { this.row.classList.remove('done', 'out', 'in'); this.row.classList.add('none'); this.letters = []; this.pen = null; }
}
