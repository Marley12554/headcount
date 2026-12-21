// The phone install (Add to Home Screen) and playing offline: registers the service worker (sw.js, written
// by build.mjs with this build's version), and says so once on the title screen when an installed copy has
// just updated itself to a new build. Only over http(s): the local file the test scripts load has no
// service worker, and doesn't need one.
/* global __HCBUILD__ */
export const BUILD = typeof __HCBUILD__ === 'string' ? __HCBUILD__ : 'dev';
export function setupPWA() {
  // iPhone: Web Audio is silenced by the ring/silent switch unless the page says it's playing media
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
  if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
  }
  const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  document.body.classList.toggle('standalone', !!standalone);
  let last = null;
  try { last = localStorage.getItem('hc_build'); localStorage.setItem('hc_build', BUILD); } catch (e) { /* private mode */ }
  return { updated: !!last && last !== BUILD, standalone };
}
