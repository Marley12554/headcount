// The phone install (Add to Home Screen) and playing offline: registers the service worker (sw.js, written
// by build.mjs with this build's version), and says so once on the title screen when an installed copy has
// just updated itself to a new build. Only over http(s): the local file the test scripts load has no
// service worker, and doesn't need one.
/* global __HCBUILD__ */
export const BUILD = typeof __HCBUILD__ === 'string' ? __HCBUILD__ : 'dev';
// iPhone: what kind of sound the page says it makes. Web Audio is on the Now Playing card (Dynamic Island, lock
// screen, Control Center) only when that is 'playback' or 'play-and-record': WebKit's own rule, isNowPlayingEligible
// in its AudioContext.cpp. 'ambient' is a game's sound: no card, it mixes with your music, and the silent switch
// mutes it. 'playback' is heard in silent mode, and brings the card. Nothing here touches navigator.mediaSession:
// clearing it did not remove the card, and asking for it can register the page as a player. Says if it changed
export const hasAudioSession = () => typeof navigator !== 'undefined' && !!navigator.audioSession;
export function audioSessionType(inSilent) {
  if (!hasAudioSession()) return false;
  const want = inSilent ? 'playback' : 'ambient', S = navigator.audioSession;
  try { if (S.type === want) return false; S.type = want; return S.type === want; } catch (e) { return false; }
}
export function setupPWA() {
  if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
  }
  const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  document.body.classList.toggle('standalone', !!standalone);
  let last = null;
  try { last = localStorage.getItem('hc_build'); localStorage.setItem('hc_build', BUILD); } catch (e) { /* private mode */ }
  return { updated: !!last && last !== BUILD, standalone };
}
