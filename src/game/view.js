// How big the screen is, for everything that asks (the picture, the menus, the HUD, where a finger is).
// It's the window's own size, but for one thing. Put on an iPhone's home screen and opened (or turned) the wrong way, the game
// can be told a height that's a status bar short of the screen, and keeps being told it: the picture and the menus then
// stopped 62 points above the bottom, with a black strip under them (seen on a real one, 874 x 402). There, and only there
// (navigator.standalone is an iPhone's own), the screen's real size is used, and the page is made that tall (html.tall)
export const view = { w: window.innerWidth, h: window.innerHeight };
let iw = -1, ih = -1, sw = -1;
// looks again; true if it's changed. Cheap enough for every frame
export function look() {
  const w = window.innerWidth, h = window.innerHeight, s = window.screen || {}; if (w === iw && h === ih && s.width === sw) return false;
  iw = w; ih = h; sw = s.width; let H = h;
  if (navigator.standalone === true && Math.min(s.width, s.height) < 520) { // a phone's (its screen is given upright, whichever way it's held)
    const a = Math.min(s.width, s.height), b = Math.max(s.width, s.height), [W, full] = w > h ? [b, a] : [a, b];
    if (Math.abs(w - W) <= 1 && full - h > 1 && full - h <= 120) H = full;
  }
  const was = view.h !== H || view.w !== w, el = document.documentElement; view.w = w; view.h = H;
  if (H !== h) el.style.setProperty('--H', H + 'px'); el.classList.toggle('tall', H !== h);
  return was;
}
look();
