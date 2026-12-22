// The phone install (Add to Home Screen) and playing offline: registers the service worker (sw.js, written
// by build.mjs with this build's version), and says so once on the title screen when an installed copy has
// just updated itself to a new build. Only over http(s): the local file the test scripts load has no
// service worker, and doesn't need one.
/* global __HCBUILD__ */
export const BUILD = typeof __HCBUILD__ === 'string' ? __HCBUILD__ : 'dev';
// iPhone: the installed game showed a Now Playing card (Dynamic Island, lock screen, Control Center) for the
// site while it played. All the game's sound is Web Audio, never an <audio> or <video> element, so there is no
// track to show: say so to the Media Session as well (no metadata, nothing playing, no play/pause/seek
// controls), and let go of the audio while the game is out of sight (see Audio.hidden)
const MEDIA_ACTIONS = ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack', 'skipad', 'togglemicrophone', 'togglecamera', 'hangup', 'previousslide', 'nextslide', 'enterpictureinpicture'];
export function clearNowPlaying() {
  const ms = typeof navigator !== 'undefined' && navigator.mediaSession;
  if (!ms) return;
  try { ms.metadata = null; } catch (e) { /* ignore */ }
  try { ms.playbackState = 'none'; } catch (e) { /* ignore */ }
  for (const a of MEDIA_ACTIONS) { try { ms.setActionHandler(a, null); } catch (e) { /* not supported here */ } }
  try { if (ms.setPositionState) ms.setPositionState(); } catch (e) { /* ignore */ }
}
export function setupPWA() {
  clearNowPlaying();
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
