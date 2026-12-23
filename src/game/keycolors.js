// Which key goes where, told by colour: every key and card has one colour and one shape, and everything it opens carries
// the same pair (the key itself, its picture on the hotbar, the plate round the lock, the words by the crosshair).
// The shape is there for anyone who can't tell the colours apart, and for a dim corner. Nothing else in the building that
// locks wears one of these plates: a door without a colour has no key.
import * as THREE from 'three';
import { canvasTex } from '../render/textures.js';
import { G } from './state.js';

export const KEYS = {
  genkey: { color: 'red', noun: 'key', css: '#e2231a', shape: 'circle' },
  card2: { color: 'blue', noun: 'card', css: '#1f6bff', shape: 'square' },
  badge3: { color: 'yellow', noun: 'badge', css: '#ffc400', shape: 'triangle', ink: '#17150c' },
  bmukey: { color: 'green', noun: 'key', css: '#12a84a', shape: 'diamond' },
};
// like the glow-in-the-dark plates on stair doors: enough to find by, not to see by. The paint itself is dull and dark, so
// the torch held right up to a plate still shows its colour instead of a white glare
const GLOW = 0.4, DULL = 0.16;

// the shape, in a box s across centred on x, y
function trace(c, shape, x, y, s) {
  const r = s / 2;
  c.beginPath();
  if (shape === 'circle') c.arc(x, y, r * 0.92, 0, Math.PI * 2);
  else if (shape === 'square') c.rect(x - r * 0.82, y - r * 0.82, r * 1.64, r * 1.64);
  else if (shape === 'triangle') { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.78); c.lineTo(x - r, y + r * 0.78); c.closePath(); }
  else { c.moveTo(x, y - r * 1.05); c.lineTo(x + r * 1.05, y); c.lineTo(x, y + r * 1.05); c.lineTo(x - r * 1.05, y); c.closePath(); }
}
const mats = new Map();
const memo = (k, f) => { if (!mats.has(k)) mats.set(k, f()); return mats.get(k); };
// the plain colour, for a tag, a card, a ring
export const keyMat = (id) => memo(id, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(KEYS[id].css).multiplyScalar(DULL), roughness: 1, emissive: KEYS[id].css, emissiveIntensity: GLOW }));
// an enamel plate in the colour: a white shape (black on yellow), and a word or two under it. w, h in metres (they set the proportions)
export function plateMat(id, w, h, text = '') {
  return memo([id, w, h, text].join(), () => {
    const K = KEYS[id], px = 192, W = Math.round(w >= h ? px : px * w / h), H = Math.round(w >= h ? px * h / w : px);
    const t = canvasTex(W, H, (c) => {
      c.fillStyle = K.css; c.fillRect(0, 0, W, H);
      const m = Math.min(W, H), b = Math.max(3, m * 0.035);
      const ink = K.ink || '#fffdf4'; c.strokeStyle = ink; c.lineWidth = b; c.strokeRect(b * 1.3, b * 1.3, W - b * 2.6, H - b * 2.6);
      const row = text ? Math.min(H * 0.24, m * 0.26) : 0, s = Math.min(W * 0.62, (H - row) * 0.66);
      c.fillStyle = ink; trace(c, K.shape, W / 2, (H - row) / 2 + (text ? b : 0), s); c.fill();
      if (text) {
        let f = row * 0.8; c.textAlign = 'center'; c.textBaseline = 'middle';
        do { c.font = `bold ${f}px Arial, sans-serif`; f -= 1; } while (c.measureText(text).width > W - b * 7 && f > 6);
        c.fillText(text, W / 2, H - row / 2 - b * 2);
      }
    });
    return new THREE.MeshStandardMaterial({ map: t, color: new THREE.Color(DULL, DULL, DULL), roughness: 1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: GLOW });
  });
}
// the plate: 4 mm of enamelled steel on the face at z, printed side out (a box takes the whole picture on each face)
export function keyPlate(B, id, x, y, z, w, h, dir = 1, text = '') { B.box(plateMat(id, w, h, text), x, y - h / 2, z + dir * 0.002, w, h, 0.004); }
// the shape alone, for the hotbar, the bag and the words by the crosshair
export function keySvg(id) {
  const K = KEYS[id]; if (!K) return '';
  const d = { circle: '<circle cx="12" cy="12" r="8.6"/>', square: '<rect x="4" y="4" width="16" height="16" rx="1"/>', triangle: '<path d="M12 2.8L21.6 20H2.4z"/>', diamond: '<path d="M12 1.8L22.2 12 12 22.2 1.8 12z"/>' }[K.shape];
  return `<svg class="kc" viewBox="0 0 24 24" style="fill:${K.css}">${d}</svg>`;
}
// what stands between you and the other side of a door, from where you are: a key, or no key at all
export function doorNeeds(door) {
  const l = door.lock; if (!l || door.isOpen) return null;
  const p = G.player && G.player.pos, side = p ? door.sideOf(p.x, p.z) : 0;
  if (l.type === 'key') return { key: l.id };
  if (l.type === 'card') return l.side && side !== l.side ? null : l.card ? { key: l.card } : door.tried ? { text: 'Locked. No key opens it' } : null;
  if (l.type === 'oneway' || l.type === 'thumb') return side !== l.side ? { text: 'Opens from the other side' } : null;
  if (l.type === 'never' || l.type === 'blocked') return { text: 'Sealed shut' };
  if ((l.type === 'jammed' || l.type === 'chain') && door.tried && !G.has('crowbar')) return { text: l.type === 'chain' ? 'Chained shut' : 'Jammed shut' };
  return null;
}
export const keyWords = (id) => (G.has(id) ? `Use the ${KEYS[id].color} ${KEYS[id].noun}` : `Needs the ${KEYS[id].color} ${KEYS[id].noun}`);
