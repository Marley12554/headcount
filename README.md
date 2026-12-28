# HEADCOUNT

A first-person horror game set in an abandoned office tower at night.

**Play:** https://marley12554.github.io/headcount/

Works in a desktop browser with keyboard and mouse, or on a phone with touch controls. Headphones help.

## Building

`index.html` is the whole game in one file, built from `src/`. Nearly everything (textures, sound) is generated in code, so it runs offline.

```bash
npm install
```

```bash
npm run build
```

`npm run dev` builds without minifying. Add `?debug` to the URL for the debug hooks the scripts in `tools/` use.

## On a phone, installed and offline

On an iPhone, open the Play link in Safari, tap Share, then Add to Home Screen. It opens full screen, plays with no signal, and picks up every push the next time it's opened with a signal (the title screen says "Updated to the newest version." once when it has).

`npm run build` does everything this needs: it stamps the build's version (a hash of the game) into `index.html` and writes `sw.js` from `src/sw.js` with the same version, so every release makes a new offline copy. Commit `sw.js` along with `index.html`; never edit `sw.js` by hand. If a new file ever has to be loaded at run time (everything is inlined today), add it to `FILES` in `src/sw.js`. `tools/pwa.mjs` checks the install, offline play and updates over http.

## Credits

- The task list's handwriting is **Nanum Pen Script**, copyright (c) 2010 NHN Corporation, under the [SIL Open Font License 1.1](licenses/NanumPenScript-OFL.txt).
- The workers' notepads are written in **Kalam**, copyright (c) 2014 Indian Type Foundry, and **Covered By Your Grace**, copyright (c) 2010 Kimberly Geswein, both under the SIL Open Font License 1.1 ([Kalam](licenses/Kalam-OFL.txt), [Covered By Your Grace](licenses/CoveredByYourGrace-OFL.txt)).
- The name on the loading screen is drawn from **Anton**, copyright (c) 2020 The Anton Project Authors (`tools/tapename.py`), as are the numbers of the countdown, and the lettering of the menus is **VT323**, copyright (c) 2011 The VT323 Project Authors, both under the SIL Open Font License 1.1 ([Anton](licenses/Anton-OFL.txt), [VT323](licenses/VT323-OFL.txt)).
- The turnstile's sound is cut from "Subway, card swipe, double beep and turnstile.wav" by SpliceSound on Freesound, released under CC0.
