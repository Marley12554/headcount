// The loading screen's band of bad tracking: where a worn tape's picture is lost for a moment as the damage rides up it. It bends the
// picture and the name it passes over, line by line: each line starts in the wrong place, its colour runs on behind it, bright scratches with
// tails cross it, and in the middle of it there's hardly any picture at all. No two frames of it are the same, and it hurries, hangs back, swells
// and thins out as it goes. (It was one still picture of noise slid up the screen: "It's just a flat moving PNG", the user, Jan 2027.)
// The page is too busy building the place to draw anything in time, so this is a worker's own: it has the same two pictures the page
// shows, and draws only the lines the damage is on, thirty times a second, a tape's own number of lines and no finer. Plain sums, no graphics chip, which
// is busy too. Nothing here waits for it: without it (an old browser, or someone who has asked for less motion) there's no band, and that's all.
(function () {
  const el = document.getElementById('loading'), cv = el && el.querySelector('.lband');
  if (!cv || !cv.transferControlToOffscreen || !window.Worker || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  function tape() {
    let cv, g, W = 0, H = 0, L = 0, Y, U, V, out, pics, geo, t0 = 0, held, last = 0, was = [0, 0];
    const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
    const ease = (k) => k * k * (3 - 2 * k), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const wave = (x, s) => { const i = Math.floor(x), a = hash(i, s), b = hash(i + 1, s); return a + (b - a) * ease(x - i); };
    // the screen as it is without the band, small: how light it is, and its colour apart from that, already run along the line a little
    function still() {
      L = Math.round(Math.min(240, geo.h / 2)); H = L * 2; W = Math.round(clamp(H * geo.w / geo.h, 240, 1000)); cv.width = W; cv.height = H;
      const c = new OffscreenCanvas(W, H), q = c.getContext('2d', { willReadFrequently: true }), kx = W / geo.w, ky = H / geo.h;
      q.fillStyle = '#060707'; q.fillRect(0, 0, W, H);
      const bw = geo.w * 1.06, bh = geo.h * 1.04, p = pics[0], s = Math.max(bw / p.width, bh / p.height);
      q.globalAlpha = 0.8; q.drawImage(p, (geo.w - p.width * s) / 2 * kx, (geo.h - p.height * s) / 2 * ky, p.width * s * kx, p.height * s * ky);
      q.globalAlpha = 1; const n = geo.name; q.drawImage(pics[1], n[0] * kx, n[1] * ky, n[2] * kx, n[3] * ky);
      const d = q.getImageData(0, 0, W, H).data, N = W * H; Y = new Float32Array(N); U = new Float32Array(N); V = new Float32Array(N);
      for (let y = 0, i = 0; y < H; y++) { let u = 0, v = 0; for (let x = 0; x < W; x++, i++) { const k = i * 4, l = Y[i] = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114; u += (d[k] - l - u) * 0.16; v += (d[k + 2] - l - v) * 0.16; U[i] = u; V[i] = v; } }
      out = g.createImageData(W, H); was = [0, 0];
    }
    // where it is t seconds in: its middle and half its height, as parts of the screen, and how bad it is
    function place(t) {
      let n = 0, a = 0.5; for (;;) { const len = 4.6 + 3.2 * hash(n, 5), gap = 0.7 + 1.9 * hash(n, 6); if (t < a + len + gap) { const k = (t - a) / len; if (k < 0 || k > 1) return null;
        const y = 1.16 - 1.34 * k + 0.05 * (wave(t * 0.9, 11) - 0.5) + 0.022 * (wave(t * 3.1, 12) - 0.5);
        return { y, h: 0.035 + 0.075 * wave(t * 0.8, 13) + 0.018 * wave(t * 5, 14), bad: 0.6 + 0.4 * wave(t * 1.3, 15), n }; } a += len + gap; n++; }
    }
    const add = new Float32Array(1000); let seed = 1;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
    function draw(t) {
      const D = out.data, b = place(t), tick = Math.floor(t * 30); seed = Math.imul(tick + 7, 2654435761) | 1;
      let l0 = 0, l1 = 0;
      if (b) { l0 = clamp(Math.floor((b.y - b.h * 2.1) * L), 0, L); l1 = clamp(Math.ceil((b.y + b.h * 1.5) * L), 0, L); }
      for (let l = l0; l < l1; l++) {
        // how far into it this line is: it trails off above and stops shorter below; and the two or three worst seams in it, wandering
        const d = (l / L - b.y) / b.h, e = d < 0 ? clamp(1 + d / 2.1, 0, 1) : clamp(1 - d / 1.5, 0, 1), env = ease(e) * b.bad;
        let core = 0; for (let s = 0; s < 3; s++) { const o = (wave(t * (0.7 + s * 0.35), 20 + s) - 0.5) * 1.7, w = 0.10 + 0.26 * wave(t * 2.3, 30 + s), q = (d - o) / w; core += Math.exp(-q * q) * (s ? 0.65 : 1) * wave(t * 1.9, 40 + s) * 1.5; } core = Math.min(1, core) * ease(Math.min(1, e * 1.6)) * b.bad;
        // where the line starts: dragged along with its neighbours, then each a little wrong by itself
        const off = W * (env * env * 0.030 * (wave(l * 0.16 + t * 3.1, 50) - 0.35) + env * 0.010 * (wave(l * 0.55 - t * 9, 51) - 0.5) + core * 0.050 * (hash(l, tick) - 0.4) + core * 0.02);
        const run = Math.round(W * (0.004 * env + 0.014 * core)), lost = core * 0.72, soft = 1 / (1 + core * 5), pale = 1 + env * 0.5 - core * 1.1;
        // what crosses it: short scratches with a sharp start and a tail, most of them where it's worst, some dark
        add.fill(0, 0, W); const many = core * 7 + env * 0.5;
        for (let s = Math.floor(many) + (rnd() < many % 1 ? 1 : 0); s > 0; s--) { const x0 = Math.floor(rnd() * W * 1.1 - W * 0.1), len = W * (0.008 + 0.09 * rnd() * rnd()), a = (rnd() < 0.24 ? -34 : 30 + 74 * rnd() * rnd()) * (0.45 + 0.55 * core); for (let x = Math.max(0, x0), m = Math.min(W, x0 + len * 3.5); x < m; x++) add[x] += a * Math.exp(-(x - x0) / len); }
        const hissy = 7 * env + 30 * core, tint = core * 16 * (wave(l * 0.3 + t * 5, 60) - 0.5); let ly = -1, hi = 0;
        for (let r = 0; r < 2; r++) {
          const row = (l * 2 + r) * W; let o = row * 4; ly = -1;
          for (let x = 0; x < W; x++, o += 4) {
            if (!(x % 3)) hi = (rnd() - 0.5) * hissy; else if (r) hi *= 0.96;
            const f = x - off, i = f < 0 ? 0 : f > W - 2 ? W - 2 : f | 0, k = f < 0 ? 0 : f > W - 2 ? 1 : f - i, c = row + clamp(i - run, 0, W - 1);
            let y = Y[row + i] * (1 - k) + Y[row + i + 1] * k; if (ly < 0) ly = y; ly += (y - ly) * soft; y = ly * (1 - lost) + 15 * lost + add[x] + hi;
            const u = U[c] * pale + tint, v = V[c] * pale - tint * 0.7; D[o] = y + u; D[o + 2] = y + v; D[o + 1] = y - 0.509 * u - 0.194 * v; D[o + 3] = 255;
          }
        }
        // (its first and last lines let the picture under it through)
        if (e < 0.12) { const a = Math.round(255 * e / 0.12); for (let o = l * 2 * W * 4 + 3, m = o + W * 8; o < m; o += 4) D[o] = a; }
      }
      // only the lines it's on, and the ones it has just left
      if (was[1] > was[0]) g.clearRect(0, was[0] * 2, W, (was[1] - was[0]) * 2);
      if (l1 > l0) g.putImageData(out, 0, 0, 0, l0 * 2, W, (l1 - l0) * 2);
      was = [l0, l1];
    }
    const next = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 33);
    function frame(now) { if (held === undefined) { if (!t0) t0 = now; if (now - last > 30) { last = now; draw((now - t0) / 1000); } next(frame); } }
    onmessage = async (m) => {
      const d = m.data; if (d.cv) { cv = d.cv; g = cv.getContext('2d', { willReadFrequently: true }); }
      if (d.pics) pics = await Promise.all(d.pics.map(async (u) => createImageBitmap(await (await fetch(u)).blob())));
      if (d.geo) geo = d.geo; if (d.at !== undefined) held = d.at; // (the tests stop its clock)
      if (!pics || !geo) return; if (d.geo || d.pics) still(); if (held !== undefined) { draw(held); postMessage(held); } else if (d.pics) next(frame);
    };
  }
  try {
    const url = URL.createObjectURL(new Blob(['(' + tape + ')()'], { type: 'text/javascript' })), w = new Worker(url), pic = (q) => getComputedStyle(el.querySelector(q)).backgroundImage.replace(/^url\(["']?|["']?\)$/g, '');
    const geo = () => { const a = el.getBoundingClientRect(), n = el.querySelector('.lname'), t = el.querySelector('.tbox'), nw = t.offsetWidth, nh = n.offsetHeight, x = t.offsetLeft, y = t.offsetTop; return { w: a.width, h: a.height, name: [x - nw * 0.0418, y - nh * 0.216, nw * 1.0836, nh * 1.432] }; };
    const o = cv.transferControlToOffscreen(); w.postMessage({ cv: o, geo: geo(), pics: [pic('.lpic'), pic('.lname i')] }, [o]); window.__band = w;
    const seen = new ResizeObserver(() => { const k = geo(); if (k.w && JSON.stringify(k) !== was) { was = JSON.stringify(k); w.postMessage({ geo: k }); } }); let was = JSON.stringify(geo()); seen.observe(el); // (a phone may only be told its real size a moment later: view.js)
    new MutationObserver((_, me) => { if (!el.classList.contains('off')) return; me.disconnect(); seen.disconnect(); w.terminate(); URL.revokeObjectURL(url); cv.remove(); delete window.__band; }).observe(el, { attributeFilter: ['class'] });
  } catch (e) {}
})();
