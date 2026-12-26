// finds breaks in a stereo recording (interleaved floats): holes, where sound that was there is gone for 1.5 to 60 ms and comes
// back, and jumps, where the wave steps further between two samples than anything within 4 ms on one side of it does. A wave
// with an edge of its own (a buzz) steps like that over and over, evenly: those don't count. edge: how many of
// the jumps fall where one 128-sample block of the browser's sound meets the next: by chance 1 in 64, a sound switched on or off
// between blocks nearly always
export function breaks(x, sr) {
  const n = x.length >> 1, m = new Float32Array(n); let peak = 0, over = 0, edge = 0;
  for (let i = 0; i < n; i++) { m[i] = (x[2 * i] + x[2 * i + 1]) / 2; const p = Math.max(Math.abs(x[2 * i]), Math.abs(x[2 * i + 1])); if (p > peak) peak = p; if (p >= 1) over++; }
  // holes: a stretch where nothing moves (the sound has gone, whatever level it's stuck at), with sound close by on both sides
  const holes = [], jumps = [], W = Math.round(sr * 0.0015); let run = 0;
  const lvl = (a, b) => { let e = 0, c = 0; for (let i = Math.max(0, a); i < Math.min(n, b); i++) { e += m[i] * m[i]; c++; } return c ? Math.sqrt(e / c) : 0; };
  for (let i = 0; i <= n; i++) {
    if (i < n && Math.abs(m[i]) < 1e-5) { run++; continue; }
    if (run >= W && run < sr * 0.06) { const s = i - run; if (lvl(s - W * 4, s) > 1e-3 && lvl(i, i + W * 8) > 1e-3) holes.push([+(s / sr).toFixed(3), +(run / sr * 1000).toFixed(1) + ' ms']); }
    run = 0;
  }
  // jumps: the second difference, against its own neighbourhood
  const K = Math.round(sr * 0.004), d = new Float32Array(n); for (let i = 1; i < n - 1; i++) d[i] = Math.abs(m[i + 1] - 2 * m[i] + m[i - 1]);
  const top = (a, b) => { let v = 0; for (let i = Math.max(0, a); i < Math.min(n, b); i++) if (d[i] > v) v = d[i]; return v; };
  const all = [];
  for (let i = K; i < n - K; i++) {
    if (d[i] < 0.006 || d[i] < d[i - 1] || d[i] < d[i + 1]) continue;
    const l = top(i - K, i - 3), r = top(i + 4, i + K); if (d[i] > 5 * Math.min(l, r) && d[i] > 2.5 * Math.max(l, r)) { all.push([i, d[i]]); i += 8; }
  }
  const gap = (k) => (k > 0 && k < all.length ? all[k][0] - all[k - 1][0] : -1), same = (p, q) => gap(p) > 0 && gap(q) > 0 && gap(p) < sr * 0.03 && Math.abs(gap(p) - gap(q)) < 4;
  all.forEach(([i, v], k) => { if (!same(k, k + 1) && !same(k + 1, k + 2) && !same(k - 1, k)) { const e = (i + 1) % 128 < 2; if (e) edge++; jumps.push([+(i / sr).toFixed(3), v.toFixed(3) + (e ? ' (block edge)' : '')]); } });
  // a low-pass filter started afresh in the middle of a sound (its input went from one channel to two): it drops to three
  // quarters of where it was, goes over by a quarter, and rings out in five samples, whatever the sound is.
  // (smooth before and after, or it's only a hiss that happened to go that way)
  const fresh = []; for (let i = 8; i < n - 14; i++) { const p = m[i - 1]; if (Math.abs(p) > 0.004 && Math.abs(m[i] / p - 0.745) < 0.06 && Math.abs(m[i + 1] / p - 1.23) < 0.08 && Math.abs(m[i + 2] / p - 0.87) < 0.08 && [2, 3, 4, 5, 6].every((k) => Math.abs(m[i - k] / p - 1) < 0.12) && [9, 11, 13].every((k) => Math.abs(m[i + k] / p - 1) < 0.25)) fresh.push([+(i / sr).toFixed(3), p.toFixed(3)]); }
  return { peak, over, holes, jumps, edge, fresh };
}
