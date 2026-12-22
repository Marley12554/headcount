// Loading without freezing the page. Building the game is seconds of work, and while a long piece of it runs the browser
// can do nothing else: a phone turned on its side meanwhile kept the old upright picture (the "turn your phone" screen,
// cut off in a corner) until the piece was done. So the work is cut into short pieces with a breath between them: a
// moment in which the browser lays the page out for the way the phone is held now, and draws it.
const PIECE = 40; // ms of work before the next breath is taken
let since = 0;
export async function breathe(now) {
  if (!now && performance.now() - since < PIECE) return;
  // a real frame, not only a timer: that's when the page is laid out and drawn. (A hidden tab gets no frames: go on anyway)
  await new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 150); });
  since = performance.now();
}
