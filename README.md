# HEADCOUNT

A first-person horror game set in an abandoned office tower at night.

**Play:** https://marley12554.github.io/headcount/

Works in a desktop browser with keyboard and mouse, or on a phone with touch controls. Headphones help.

## Building

`index.html` is the whole game in one file, built from `src/`. Everything (textures, sound) is generated in code, so it runs offline.

```bash
npm install
```

```bash
npm run build
```

`npm run dev` builds without minifying. Add `?debug` to the URL for the debug hooks the scripts in `tools/` use.
