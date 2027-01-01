// What's on a sheet of paper lying about is what you read when you pick it up: the same page (notes.js), laid out by the same style
// sheet, drawn onto the paper. You're only taking a closer look (the user).
import { NOTES } from './notes.js';
import { refFaceURL } from '../monster/face.js';
import { mulberry32 } from '../util.js';

const clear = (c) => !c || c === 'transparent' || /, 0\)$/.test(c), SIDES = ['Top', 'Right', 'Bottom', 'Left'];
// everything on the page as the browser has laid it out: grounds, rules and each letter where it stands
function draw(c, page) {
  const o = page.getBoundingClientRect(), at = (r) => [r.left - o.left, r.top - o.top, r.width, r.height];
  const walk = (el) => {
    const s = getComputedStyle(el), [x, y, w, h] = at(el.getBoundingClientRect());
    if (el !== page) {
      if (!clear(s.backgroundColor)) { c.fillStyle = s.backgroundColor; c.fillRect(x, y, w, h); }
      SIDES.forEach((n, i) => { const b = parseFloat(s[`border${n}Width`]), k = s[`border${n}Style`]; if (!b || k === 'none') return; c.fillStyle = s[`border${n}Color`];
        const along = i % 2 ? h : w, d = k === 'dashed' ? 6 : k === 'dotted' ? 2 : along, X = i === 1 ? x + w - b : x, Y = i === 2 ? y + h - b : y; for (let q = 0; q < along; q += d * 2) { const l = Math.min(d, along - q); i % 2 ? c.fillRect(X, Y + q, b, l) : c.fillRect(X + q, Y, l, b); } });
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) { c.save(); if ('filter' in c) c.filter = 'grayscale(1) contrast(1.2)'; c.drawImage(el, x, y, w, h); c.restore(); }
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) { walk(n); continue; } if (n.nodeType !== 3 || !n.data.trim()) continue;
      c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; c.fillStyle = s.color; c.globalAlpha = +s.opacity; c.textBaseline = 'alphabetic';
      const m = c.measureText('Hg'), up = m.fontBoundingBoxAscent || parseFloat(s.fontSize) * 0.9, dn = m.fontBoundingBoxDescent || parseFloat(s.fontSize) * 0.25, R = document.createRange(), upper = s.textTransform === 'uppercase', struck = /line-through/.test(s.textDecorationLine || s.textDecoration);
      for (let i = 0; i < n.data.length; i++) { const ch = n.data[i]; if (/\s/.test(ch)) continue; R.setStart(n, i); R.setEnd(n, i + 1); const r = R.getClientRects()[0]; if (!r) continue; const [a, b, w2, h2] = at(r);
        c.fillText(upper ? ch.toUpperCase() : ch, a, b + h2 * up / (up + dn)); if (struck) c.fillRect(a - 0.5, b + h2 * 0.55, w2 + 1, 1.2); }
      c.globalAlpha = 1;
    }
  };
  walk(page);
}
// a canvas with note `id` on it, for a sheet h / w as tall as it's wide (0: as tall as the page comes out). px: how many across.
// done: called again if there's a picture on it, once that has loaded
export function printed(id, shape, px, done) {
  const n = NOTES[id], box = document.createElement('div'), page = document.createElement('div'), r = mulberry32(id.length * 97 + id.charCodeAt(id.length - 1));
  box.style.cssText = 'position:fixed;left:-9000px;top:0;visibility:hidden;--ui:1'; page.id = 'paper'; page.className = n.style || ''; page.innerHTML = `<div>${n.html}</div>`;
  let W = n.style === 'sticky' ? 330 : 560; const set = () => { page.style.cssText = `width:${W}px;max-height:none;transform:none;transition:none;opacity:1`; };
  set(); box.appendChild(page); document.body.appendChild(box);
  const rf = page.querySelector('#refface'); let im = null; if (rf) { im = new Image(); im.style.width = '56%'; im.width = im.height = 400; im.src = refFaceURL(); rf.appendChild(im); }
  for (let i = 0; i < 12 && shape && page.offsetHeight > W * shape; i++) { W *= 1.06; set(); }
  const H = shape ? W * shape : page.offsetHeight, k = px / W, cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(H * k); const c = cv.getContext('2d');
  const all = () => {
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = getComputedStyle(page).backgroundColor; c.fillRect(0, 0, W, H); draw(c, page);
    // what lying about has done to it: thumbed, yellowed, darker toward one corner
    const b = (x, y, R, rgb, a) => { const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, W, H); };
    for (let i = 0; i < 7; i++) b(r() * W, r() * H, (0.1 + r() * 0.25) * W, '90,70,34', 0.05 + r() * 0.07); b(W * 0.96, H * 0.97, W * 0.45, '70,52,26', 0.2);
  };
  all(); const shot = { cv, shape: H / W };
  if (im && !im.complete) { const go = () => { document.body.appendChild(box); all(); box.remove(); if (done) done(); }; im.decode ? im.decode().then(go, () => {}) : (im.onload = go); }
  box.remove(); return shot;
}
