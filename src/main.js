import * as THREE from 'three';
import { G, floorName } from './game/state.js';
import { input } from './game/input.js';
import { Audio } from './game/audio.js';
import { UI } from './game/ui.js';
import { Player } from './game/player.js';
import { Interact } from './game/interact.js';
import { Flashlight, LightPool } from './game/lights.js';
import { Renderer } from './render/renderer.js';
import { M, allMats } from './render/materials.js';
import { setAntiTile } from './render/antitile.js';
import { World } from './world/world.js';
import { Exterior } from './world/exterior.js';
import { Stairwell } from './world/stair.js';
import { Elevator } from './world/elevator.js';
import { LEVEL_DEFS, makeFloor } from './levels/index.js';
import { stairConfig } from './levels/stairdoors.js';
import { updateTweens, wait, tween } from './game/things.js';
import { clamp, damp, lerp } from './util.js';
import { Game } from './game/game.js';
import { Monster } from './monster/monster.js';
import { planRoute } from './game/route.js';
import { Director } from './monster/director.js';
import { Heart } from './game/heart.js';
import { Partner } from './game/partner.js';
import { Viewmodel } from './game/viewmodel.js';
import { Highlight } from './game/highlight.js';
import { setupPWA } from './game/pwa.js';
import { setupWheelTouch } from './game/wheeltouch.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
G.debug = params.has('debug');
// weather: a clear night by default; the storm (rain, lightning, thunder, wet ground, rain on the glass) is
// kept whole behind ?weather=rain
G.rain = params.get('weather') === 'rain';
if (G.debug) G.THREE = { Raycaster: THREE.Raycaster, Vector3: THREE.Vector3, Box3: THREE.Box3, Plane: THREE.Plane, AmbientLight: THREE.AmbientLight, DirectionalLight: THREE.DirectionalLight, OrthographicCamera: THREE.OrthographicCamera }; // for the audit scripts in tools/

async function step(msg, frac) {
  $('loadmsg').textContent = msg;
  $('loadbar').firstElementChild.style.width = Math.round(frac * 100) + '%';
  await new Promise((r) => setTimeout(r, 0));
}

async function boot() {
  const renderer = new Renderer($('game'));
  G.renderer = renderer;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0a09);
  scene.fog = new THREE.Fog(0x0b0a09, 40, 420);
  G.scene = scene;
  const cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 900);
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
  G.ui = new UI();
  G.interact = new Interact();
  G.flashlight = new Flashlight(scene);
  G.lights = new LightPool(scene, 6);
  const world = new World(scene);
  G.world = world;

  await step('exterior', 0.05);
  const ext = new Exterior(scene);
  world.ext = ext;
  for (const fx of ext.fixtures) G.lights.add(fx);

  let i = 0;
  for (const def of LEVEL_DEFS) {
    await step(def.name.toLowerCase(), 0.1 + 0.6 * (i++ / LEVEL_DEFS.length));
    const f = makeFloor(def);
    world.addFloor(f);
    for (const fx of f.fixtures) G.lights.add(fx);
    for (const it of f.items) G.interact.add(it);
  }
  await step('stairs', 0.75);
  const stair = new Stairwell(scene, stairConfig(world));
  world.setStair(stair);
  for (const fx of stair.fixtures) G.lights.add(fx);
  for (const it of stair.items) G.interact.add(it);
  await step('elevator', 0.82);
  const elev = new Elevator(scene);
  for (const L of [-2, -1, 0, 3, 7, 10]) { const f = world.floors.get(L); if (f) elev.addLanding(L, f); }
  world.setElevator(elev);
  G.lights.add(elev.fixture);
  for (const it of elev.items) G.interact.add(it);

  const player = new Player(cam);
  G.player = player;
  const game = new Game();
  G.game = game;
  await step('people', 0.9);
  new Monster(scene);
  new Director();
  G.partner = new Partner(scene);
  G.heart = new Heart();
  game.init();
  // the hands and what's in them, and the outline and E on what you look at
  G.viewmodel = new Viewmodel();
  G.highlight = new Highlight();
  setupWheelTouch();
  G.viewmodel.warm();
  await step('', 1);
  // warm everything up front, so nothing hitches the first time it comes into view (that was the freeze
  // when a stair door opened onto a floor you hadn't seen yet): draw one frame with every floor, the
  // stairwell, the elevator and the outside shown and nothing culled. That compiles every shader the way
  // the game will use it, uploads every texture and builds the shadow casters. Then put it all back.
  warmUp(renderer, scene, cam);
  $('loading').classList.add('hidden');
  // installed on a phone: it updates itself from the site; say so once when it just did
  const pwa = setupPWA();
  if (pwa.updated && $('updNote')) $('updNote').classList.add('show');
  game.showTitle();
  let last = performance.now();
  const loop = (now) => {
    // the first frame's timestamp can be older than the moment the loop was set up (a long load), and a
    // negative step would run every smoothing backwards (lights fading to minus millions, then glare)
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    game.frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.__G = G;
  window.__route = planRoute; // (for the test tools: a way on foot between floors)
  window.__antiTile = setAntiTile; // (for the test tools: surfaces with and without their repeats broken up)
}

export function warmUp(renderer, scene, cam) {
  const undo = [];
  scene.traverse((o) => {
    if (o.isLight) return; // the light count stays exactly as in play
    if (!o.visible) { undo.push(() => { o.visible = false; }); o.visible = true; }
    if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.frustumCulled) { undo.push(() => { o.frustumCulled = true; }); o.frustumCulled = false; }
  });
  try { renderer.render(scene, cam, 0); } finally { for (const f of undo) f(); }
}

boot().catch((e) => {
  console.error(e);
  $('loadmsg').textContent = 'error: ' + e.message;
});
