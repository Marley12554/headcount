import { view } from './game/view.js';
import { catchShadows } from './render/shadows.js';
import * as THREE from 'three';
import { G, floorName } from './game/state.js';
import { input } from './game/input.js';
import { Audio } from './game/audio.js';
import { UI } from './game/ui.js';
import { Player } from './game/player.js';
import { Interact } from './game/interact.js';
import { Flashlight, LightPool } from './game/lights.js';
import { Renderer } from './render/renderer.js';
import { M, allMats, warmMats } from './render/materials.js';
import { warmSheets } from './render/sheets.js';
import { breathe } from './game/inpieces.js';
import { World } from './world/world.js';
import { Exterior } from './world/exterior.js';
import { buildLitRoom } from './world/litroom.js';
import { Stairwell } from './world/stair.js';
import { STAIRS } from './world/mapdraw.js';
import { Elevator } from './world/elevator.js';
import * as tower from './world/tower.js';
import { LEVEL_DEFS, makeFloor } from './levels/index.js';
import { stairConfig } from './levels/stairdoors.js';
import { updateTweens, wait, tween } from './game/things.js';
import { clamp, damp, lerp } from './util.js';
import { Game } from './game/game.js';
import * as Save from './game/save.js';
import { readNote } from './game/things.js';
import { on, emit } from './game/events.js';
import { Monster } from './monster/monster.js';
import { planRoute } from './game/route.js';
import { Director } from './monster/director.js';
import { Heart } from './game/heart.js';
import { Partner } from './game/partner.js';
import { Viewmodel } from './game/viewmodel.js';
import { warmHands } from './game/hands.js';
import { makeReady } from './game/ready.js';
import { Highlight } from './game/highlight.js';
import { setupPWA } from './game/pwa.js';
import { setupWheelTouch } from './game/wheeltouch.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
G.debug = params.has('debug');
G.saves = !G.debug || params.has('save'); // (the test tools don't leave runs behind)
// weather: a clear night by default; the storm (rain, lightning, thunder, wet ground, rain on the glass) is
// kept whole behind ?weather=rain
G.rain = params.get('weather') === 'rain';
if (G.debug) G.THREE = { Raycaster: THREE.Raycaster, Vector3: THREE.Vector3, Box3: THREE.Box3, Plane: THREE.Plane, AmbientLight: THREE.AmbientLight, DirectionalLight: THREE.DirectionalLight, OrthographicCamera: THREE.OrthographicCamera }; // for the audit scripts in tools/

// the loading bar: whole blocks, as a tape machine draws one, and the number beside it (they never go back)
const BLOCKS = 28; let shown = 0;
function bar(k) {
  shown = Math.max(shown, Math.min(1, k));
  $('loadbar').firstElementChild.style.width = Math.floor(shown * BLOCKS + 1e-6) / BLOCKS * 100 + '%'; $('loadpct').textContent = Math.floor(shown * 100 + 1e-6) + '%';
}
async function step(what, frac) { // (what: for whoever reads this; the screen only says that it's loading)
  bar(frac);
  await breathe(true);
}

// how much of the loading bar is the building of the place. The rest is the graphics chip getting ready to draw it, which on a
// phone can take longer than the building did, the first time after an update most of all. (The bar used to be full by then)
const BUILT = 0.55;
async function boot() {
  const renderer = new Renderer($('game'));
  G.renderer = renderer;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0a09);
  scene.fog = new THREE.Fog(0x0b0a09, 40, 420);
  G.scene = scene;
  const cam = new THREE.PerspectiveCamera(72, view.w / view.h, 0.05, 900);
  G.cam = cam;
  scene.add(cam);
  renderer.onResize = (w, h) => { cam.aspect = w / h; cam.updateProjectionMatrix(); };
  renderer.resize();
  const amb = new THREE.AmbientLight(0x8890a0, 0.022);
  scene.add(amb);
  G.ambient = amb;

  input.init(renderer.r.domElement);
  G.input = input;
  G.audio = new Audio();
  if (!G.debug || /[?&]tap\b/.test(location.search)) G.audio.makeTheme(); // (the title's, in a worker, first thing: it's ready by the tap)
  G.ui = new UI();
  G.interact = new Interact();
  G.flashlight = new Flashlight(scene);
  G.lights = new LightPool(scene, 6);
  const world = new World(scene);
  G.world = world;

  // the surfaces first, in short pieces: drawn as each floor asked for them, they froze the page for seconds
  await step('surfaces', 0.02 * BUILT);
  await warmSheets(breathe);
  await warmMats(breathe);
  await step('exterior', 0.05 * BUILT);
  const ext = new Exterior(scene);
  await ext.make(breathe);
  world.ext = ext;
  for (const fx of ext.fixtures) G.lights.add(fx);

  let i = 0;
  for (const def of LEVEL_DEFS) {
    await step(def.name.toLowerCase(), (0.1 + 0.6 * (i++ / LEVEL_DEFS.length)) * BUILT);
    const f = await makeFloor(def, breathe);
    world.addFloor(f);
    for (const fx of f.fixtures) G.lights.add(fx);
    for (const it of f.items) G.interact.add(it);
  }
  buildLitRoom(ext, world.floors.get(tower.EXEC));
  await step('stairs', 0.75 * BUILT);
  for (const place of STAIRS) {
    const stair = new Stairwell(scene, stairConfig(place), place);
    world.addStair(stair);
    for (const fx of stair.fixtures) G.lights.add(fx);
    for (const it of stair.items) G.interact.add(it);
  }
  await step('elevator', 0.82 * BUILT);
  const elev = new Elevator(scene);
  for (const L of tower.LIFT) { const f = world.floors.get(L); if (f) elev.addLanding(L, f); }
  world.setElevator(elev);
  G.lights.add(elev.fixture);
  for (const it of elev.items) G.interact.add(it);

  const player = new Player(cam);
  G.player = player;
  const game = new Game();
  G.game = game;
  await step('people', 0.9 * BUILT);
  new Monster(scene); await breathe();
  new Director();
  G.partner = new Partner(scene); await breathe();
  G.heart = new Heart();
  game.init(); await breathe();
  // the hands and what's in them, and the outline and E on what you look at
  await warmHands(breathe);
  G.viewmodel = new Viewmodel();
  G.highlight = new Highlight();
  setupWheelTouch();
  await G.viewmodel.warm(breathe);
  await step('getting ready', BUILT);
  // warm everything up front, so nothing hitches the first time it comes into view (that was the freeze
  // when a stair door opened onto a floor you hadn't seen yet): draw one frame with every floor, the
  // stairwell, the elevator and the outside shown and nothing culled. That compiles every shader the way
  // the game will use it, uploads every texture and builds the shadow casters. Then put it all back.
  catchShadows(scene);
  const unready = await makeReady(scene, breathe); // (and what's otherwise only made once you need it)
  await warmUp(renderer, scene, cam, (k) => bar(BUILT + (1 - BUILT) * k));
  unready();
  await G.viewmodel.warmDraw(breathe);
  await G.highlight.warm(breathe);
  $('loading').classList.add('hidden'); setTimeout(() => $('loading').classList.add('off'), 480);
  // installed on a phone: it updates itself from the site; say so once when it just did
  const pwa = setupPWA();
  if (pwa.updated && $('updNote')) $('updNote').classList.add('show');
  Save.firstLook(); if (G.debug) { G.Save = Save; G.readNote = readNote; }
  game.showTitle();
  let last = performance.now();
  const loop = (now) => {
    // the first frame's timestamp can be older than the moment the loop was set up (a long load), and a
    // negative step would run every smoothing backwards (lights fading to minus millions, then glare)
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    requestAnimationFrame(loop); // (before the frame, not after: something going wrong in one frame then costs that frame, not the game)
    game.frame(dt);
  };
  requestAnimationFrame(loop);
  window.__G = G; G.on = on; G.emit = emit; G.tower = tower; // (the list of floors: the tests go by it)
  window.__route = planRoute; // (for the test tools: a way on foot between floors)
}

// done: told how far along it is, 0 to 1
export async function warmUp(renderer, scene, cam, done = () => {}) {
  const undo = [], draw = [], r = renderer.r;
  scene.traverse((o) => {
    if (o.isLight) return; // the light count stays exactly as in play
    if (!o.visible) { undo.push(() => { o.visible = false; }); o.visible = true; }
    if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
      draw.push(o);
      if (o.frustumCulled) { undo.push(() => { o.frustumCulled = true; }); o.frustumCulled = false; }
    }
  });
  try {
    // the shaders: all handed to the graphics driver first, which works through them on its own while the page breathes
    // (drawing with one that isn't ready stops everything until it is). One thing per material and kind of mesh is enough
    const seen = new Set(), kinds = [];
    for (const o of draw) { const k = [].concat(o.material).map((m) => m.uuid).join() + o.type + !!o.isInstancedMesh + !!o.instanceColor + !!o.receiveShadow + Object.keys(o.geometry.attributes); if (!seen.has(k)) { seen.add(k); kinds.push(o); } }
    renderer.pass(renderer.finalMat, null); renderer.pass(renderer.tape.mat, null); // (the countdown's, so that it doesn't hitch as it starts)
    r.setRenderTarget(renderer.rt); // (what's drawn to is part of what a shader is made for)
    let n0 = 0; for (const o of kinds) { r.compile(o, cam, scene); done(0.15 * ++n0 / kinds.length); await breathe(); }
    const until = async (f) => { const t = performance.now(); while (!f() && performance.now() - t < 20000) await breathe(true); };
    await until(() => { const all = r.info.programs, n = all.filter((p) => p.isReady()).length; done(0.15 + 0.35 * n / all.length); return n === all.length; });
    // the graphics chip works behind the page: let it catch up between pieces, or its backlog stops
    // the page in one go. (It may be two pieces behind, so neither waits on the other)
    const gl = r.getContext();
    const behind = [];
    const caughtUp = async () => {
      behind.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush(); await breathe();
      const f = behind.length > 2 && behind.shift();
      if (f) { await until(() => gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || gl.isContextLost()); gl.deleteSync(f); }
    };
    await caughtUp();
    // everything drawn, a few things at a time (a layer the camera doesn't see hides the rest), for the textures and
    // shapes to be sent over; as many at once as fit in a short piece
    const hide = (list) => { for (const o of list) o.layers.mask = 2; };
    const masks = draw.map((o) => o.layers.mask);
    undo.push(() => draw.forEach((o, i) => { o.layers.mask = masks[i]; }));
    const own = new Map(draw.map((o, i) => [o, masks[i]]));
    hide(draw);
    const rest = draw.filter((o) => !kinds.includes(o));
    let drawn = 0;
    for (const list of [kinds, rest]) for (let i = 0, n = 1; i < list.length;) {
      const t = performance.now(), part = list.slice(i, i + n); i += n;
      for (const o of part) o.layers.mask = own.get(o);
      r.setRenderTarget(renderer.rt); r.render(scene, cam);
      hide(part);
      const dt = performance.now() - t; n = Math.max(1, Math.min(80, Math.round(n * Math.min(1.5, 30 / Math.max(1, dt)) + 0.4)));
      await caughtUp(); drawn += part.length; done(0.5 + 0.5 * drawn / draw.length);
    }
  } finally { for (const f of undo.reverse()) f(); }
  // and once as the game draws it, for everything that's laid over the picture
  renderer.render(scene, cam, 0);
}

boot().catch((e) => {
  console.error(e);
  $('loadrow').classList.add('bad'); $('loadmsg').textContent = 'error: ' + e.message;
});
