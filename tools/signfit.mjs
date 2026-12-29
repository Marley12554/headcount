// Reads everything printed on a canvas while the game loads (signs, labels, plates, screens, papers): does any of it run off the edge of
// what it's on? usage: node tools/signfit.mjs [all]
import { open } from './harness.mjs';
const init = () => {
  const P = CanvasRenderingContext2D.prototype, F = P.fillText; window.PRINT = [];
  P.fillText = function (t, x, y, m) {
    const s = String(t);
    if (s.trim() && !this.canvas.isConnected) { const q = this.measureText(s), T = this.getTransform(), W = this.canvas.width, H = this.canvas.height, sq = m && q.width > m ? m / q.width : 1;
      const p = [[-q.actualBoundingBoxLeft * sq, -q.actualBoundingBoxAscent], [q.actualBoundingBoxRight * sq, q.actualBoundingBoxDescent]].map(([a, b]) => new DOMPoint(x + a, y + b).matrixTransform(T));
      const over = Math.max(-Math.min(p[0].x, p[1].x), Math.max(p[0].x, p[1].x) - W, -Math.min(p[0].y, p[1].y), Math.max(p[0].y, p[1].y) - H);
      PRINT.push([s, W, H, +over.toFixed(1), this.font.replace(/^.*?([\d.]+)px.*$/, '$1')]); }
    return F.apply(this, arguments);
  };
};
const { ev, close } = await open({ w: 320, h: 180, init });
const r = await ev(() => PRINT), bad = r.filter((q) => q[3] > 0.5), seen = new Set();
for (const q of (process.argv[2] === 'all' ? r : bad)) { const k = q.join('|'); if (seen.has(k)) continue; seen.add(k); console.log(`${q[3] > 0.5 ? 'OFF' : 'ok '} "${q[0]}"  ${q[1]}x${q[2]}  over by ${q[3]}  ${q[4]}px`); }
console.log(`${r.length} pieces of print, ${bad.length} run off the edge`); await close(); process.exit(bad.length ? 1 : 0);
