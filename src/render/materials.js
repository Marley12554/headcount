import * as THREE from 'three';
import * as T from './textures.js';
import { G } from '../game/state.js';
import { antiTile } from './antitile.js';

const cache = {};
function std(o) { return new THREE.MeshStandardMaterial(o); }

function fromSet(set, { color = 0xffffff, rough = 0.85, metal = 0, scale, envInt } = {}) {
  const sc = scale || set.scale || [1, 1];
  const rep = (t) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.repeat.set(1 / sc[0] * (set.scale ? set.scale[0] : 1) / (set.scale ? set.scale[0] : 1), 1); return c; };
  const m = std({ color, roughness: rough, metalness: metal });
  m.map = set.map; m.normalMap = set.normal || null;
  if (set.rough) m.roughnessMap = set.rough;
  if (m.normalMap) m.normalScale = new THREE.Vector2(0.6, 0.6);
  return m;
}

// Square tiles on walls. Grid walls (and Builder.wbox pieces) carry uv u = metres / 2, v = metres / 2.8, so a
// tile sheet that covers T x T metres repeats 2/T across and 2.8/T up: every tile comes out square, on a wall of
// any length or height, and the courses line up from one wall to the next.
function wallTileMat(set, T, opts = {}) {
  const m = fromSet(set, opts);
  const rep = (t) => { if (!t) return t; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(2 / T, 2.8 / T); c.needsUpdate = true; return c; };
  m.map = rep(set.map); m.normalMap = rep(set.normal); if (set.rough) m.roughnessMap = rep(set.rough);
  return m;
}

// floor textures are mapped with uv=meters; wall textures uv: u=m/2, v=m/2.8. So floor sets need repeat=1/scale.
function floorMat(set, opts = {}) {
  const m = fromSet(set, opts);
  const s = set.scale || [1, 1];
  const wrapRep = (t) => { if (!t) return t; const c = t.clone(); c.repeat.set(1 / s[0], 1 / s[1]); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };
  m.map = wrapRep(set.map); m.normalMap = wrapRep(set.normal); if (set.rough) m.roughnessMap = wrapRep(set.rough);
  return m;
}

const defs = {
  // walls
  wall_office: () => fromSet(T.wallPaint('office', '#b9b2a4', { seed: 2 }), { rough: 0.92 }),
  wall_office2: () => fromSet(T.wallPaint('office2', '#9fa59f', { seed: 4 }), { rough: 0.92 }),
  wall_core: () => fromSet(T.wallPaint('core', '#a8a194', { seed: 6, grime: 1.4 }), { rough: 0.9 }),
  wall_lobby: () => fromSet(T.woodVeneer('lobbywall', '#6e5442', { seed: 7, planks: 2 }), { rough: 0.55 }),
  wall_stone: () => wallTileMat(T.stoneTiles('lobbystone', '#6a6762', { seed: 13 }), 2, { rough: 0.4 }), // 1 m square slabs
  wall_base: () => fromSet(T.wallPaint('basement', '#7c8579', { seed: 8, grime: 2, scuff: 2 }), { rough: 0.95 }),
  wall_conc: () => fromSet(T.concrete('wallc', '#77746d', { seed: 9 }), { rough: 0.95 }),
  wall_stair: () => fromSet(T.wallPaint('stair', '#8e8a7f', { seed: 10, grime: 1.6, scuff: 2 }), { rough: 0.95 }),
  // restroom wall tile: 15 cm square glazed tiles (8 to a 1.2 m sheet), thin joints
  wall_rest: () => wallTileMat(T.tiles('rest', '#cfccc2', { seed: 11, n: 8, res: 512, gw: 3 }), 1.2, { rough: 0.35 }),
  // the ocean accents: blue glass mosaic (5 cm chips) and a running-wave border course (15 cm tiles)
  tile_ocean: () => wallTileMat(T.oceanMosaic('a', { seed: 81 }), 0.6, { rough: 0.2 }),
  tile_wave: () => { const m = wallTileMat(T.waveBorder('a', '#cfccc2', { seed: 83 }), 0.6, { rough: 0.3 }); m.map.repeat.y = m.normalMap.repeat.y = 2.8 / 0.15; return m; },
  wall_exec: () => fromSet(T.woodVeneer('exec', '#3d2618', { seed: 12, planks: 3 }), { rough: 0.45 }),
  wall_records: () => fromSet(T.wallPaint('records', '#9aa38f', { seed: 14, grime: 1.2 }), { rough: 0.92 }),
  wall_server: () => fromSet(T.wallPaint('server', '#c4c7c6', { seed: 15, grime: 0.6 }), { rough: 0.9 }),
  wall_reno: () => fromSet(T.drywall('reno', { seed: 16 }), { rough: 0.95 }),
  wall_reno_fin: () => fromSet(T.wallPaint('renofin', '#c9c4b8', { seed: 17, grime: 0.2, scuff: 0.2 }), { rough: 0.95 }),
  wall_white: () => fromSet(T.wallPaint('white', '#d1ccc0', { seed: 18, grime: 0.8 }), { rough: 0.9 }),
  facade: () => fromSet(T.concrete('facade', '#4a4a4c', { seed: 19, formwork: false }), { rough: 0.8 }),
  __base: () => std({ color: 0x1c1b1a, roughness: 0.6 }),
  part: () => fromSet(T.fabric('part', '#4f5863', { seed: 20 }), { rough: 1 }),
  part_cap: () => std({ color: 0x55585c, roughness: 0.6, metalness: 0.3 }),
  frame: () => std({ color: 0x2b2d30, roughness: 0.5, metalness: 0.6 }),
  frame_light: () => std({ color: 0x8b8f93, roughness: 0.4, metalness: 0.7 }),

  // floors
  fl_carpet: () => floorMat(T.carpet('gray', '#3d4249', { seed: 30 }), { rough: 1 }),
  fl_carpet2: () => floorMat(T.carpet('blue', '#2f3a46', { seed: 31 }), { rough: 1 }),
  fl_carpet_exec: () => floorMat(T.carpet('exec', '#4a1f22', { seed: 32, tile: false, stains: 0.5 }), { rough: 1 }),
  fl_stone: () => floorMat(T.stoneTiles('floorstone', '#55534f', { seed: 33 }), { rough: 0.25 }),
  fl_conc: () => floorMat(T.concrete('floorc', '#6d6b66', { seed: 34, formwork: false, stains: 1.5 }), { rough: 0.85 }),
  fl_conc_wet: () => floorMat(T.concrete('floorcw', '#5c5a55', { seed: 35, formwork: false, stains: 2 }), { rough: 0.35 }),
  fl_vinyl: () => floorMat(T.tiles('vinyl', '#a9a395', { seed: 36, n: 4, grout: '#8d877b', dirt: 1.5 }), { rough: 0.55 }),
  fl_tile: () => floorMat(T.tiles('resttile', '#8d8c86', { seed: 37, n: 12, grout: '#4d4a44', dirt: 2 }), { rough: 0.4 }),
  fl_tile_wc: () => floorMat(T.tiles('resttile2', '#8d8c86', { seed: 37, n: 12, grout: '#4d4a44', dirt: 0.6 }), { rough: 0.4 }), // the same tile, mopped
  fl_raised: () => floorMat(T.tiles('raised', '#9da1a3', { seed: 38, n: 2, grout: '#3a3d40', dirt: 0.4 }), { rough: 0.5, metal: 0.2 }),
  fl_lino: () => floorMat(T.tiles('lino', '#7b7a6c', { seed: 39, n: 3, grout: '#6a695c', dirt: 1 }), { rough: 0.5 }),
  fl_wood: () => floorMat(T.woodVeneer('floorwood', '#3b2a1e', { seed: 40, planks: 6 }), { rough: 0.4 }),

  // ceilings
  ce_tile: () => floorMat(T.ceilingTile('a', { seed: 50 }), { rough: 1 }),
  ce_tile_wc: () => floorMat(T.ceilingTile('wc', { seed: 55, stains: 0.15, fissures: false }), { rough: 1 }), // the restrooms' smooth, kept-clean ceiling tiles
  ce_tile_dirty: () => floorMat(T.ceilingTile('b', { seed: 51, stains: 3, color: '#a9a497' }), { rough: 1 }),
  ce_conc: () => floorMat(T.concrete('ceilc', '#5e5c58', { seed: 52, formwork: false }), { rough: 1 }),
  ce_dark: () => std({ color: 0x1a1a1a, roughness: 1 }),
  ce_wood: () => floorMat(T.woodVeneer('ceilwood', '#2e2018', { seed: 53, planks: 8 }), { rough: 0.7 }),
  ce_lobby: () => floorMat(T.ceilingTile('lobby', { seed: 54, stains: 0.3, color: '#8f8a80' }), { rough: 1 }),

  // misc
  glass: () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x9fb2bd, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
    // in rain: clear drops and runs on the pane (see textures.rainGlass), never pale blobs
    if (G.rain) { m.alphaMap = T.rainGlass(); m.map = T.rainGlassColor(); m.opacity = 0.3; }
    return m;
  },
  glass_int: () => new THREE.MeshStandardMaterial({ color: 0xb8c6cc, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  glass_frosted: () => new THREE.MeshStandardMaterial({ color: 0xc8d0d2, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
  plastic: () => {
    const s = T.plastic('a');
    const m = new THREE.MeshStandardMaterial({ map: s.map, color: 0xe0e6ea, roughness: 0.4, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
    return m;
  },
  door_wood: () => fromSet(T.woodVeneer('door', '#6b4a30', { seed: 60, planks: 1, }), { rough: 0.55 }),
  door_steel: () => fromSet(T.metal('doorsteel', '#5f6467', { seed: 61, brushed: false, rust: 0.2 }), { rough: 0.6, metal: 0.4 }),
  door_fire: () => fromSet(T.metal('doorfire', '#7a2b22', { seed: 62, brushed: false, rust: 0.3 }), { rough: 0.65, metal: 0.3 }),
  steel: () => fromSet(T.metal('steel', '#8a8e91', { seed: 63 }), { rough: 0.35, metal: 0.85 }),
  steel_dark: () => fromSet(T.metal('steeld', '#3a3d40', { seed: 64 }), { rough: 0.5, metal: 0.6 }),
  rust: () => fromSet(T.metal('rust', '#6d6a64', { seed: 65, rust: 1.4 }), { rough: 0.8, metal: 0.4 }),
  painted_metal: () => fromSet(T.metal('pm', '#7f857f', { seed: 66, brushed: false, rust: 0.3 }), { rough: 0.6, metal: 0.3 }),
  yellow_metal: () => fromSet(T.metal('ym', '#b08f2a', { seed: 67, brushed: false, rust: 0.5 }), { rough: 0.6, metal: 0.3 }),
  desk: () => fromSet(T.woodVeneer('desk', '#8a7458', { seed: 70, planks: 1 }), { rough: 0.6 }),
  desk_dark: () => fromSet(T.woodVeneer('deskd', '#3a281c', { seed: 71, planks: 1 }), { rough: 0.35 }),
  laminate: () => std({ color: 0xb9b3a6, roughness: 0.55 }),
  plastic_dark: () => std({ color: 0x1d1e20, roughness: 0.45 }),
  plastic_gray: () => std({ color: 0x6b6e71, roughness: 0.6 }),
  plastic_beige: () => std({ color: 0xb1a990, roughness: 0.65 }),
  chair: () => fromSet(T.fabric('chair', '#2c2f33', { seed: 72 }), { rough: 1 }),
  leather: () => std({ color: 0x1e1410, roughness: 0.45 }),
  couch: () => fromSet(T.fabric('couch', '#4b4641', { seed: 73 }), { rough: 1 }),
  paper: () => std({ color: 0xd8d4c8, roughness: 0.9 }),
  cardboard: () => fromSet(T.plywood('card', { seed: 74 }), { color: 0xcfa874, rough: 0.95 }),
  plywood: () => fromSet(T.plywood('ply', { seed: 75 }), { rough: 0.9 }),
  plant_dead: () => std({ color: 0x4b3d26, roughness: 1 }),
  plant_dry: () => std({ color: 0x5a5a30, roughness: 1 }),
  dumpster: () => fromSet(T.metal('dumpster', '#2f4a33', { seed: 67, rust: 0.6 }), { rough: 0.7, metal: 0.3 }),
  recycle_blue: () => std({ color: 0x1f4f8a, roughness: 0.6 }),
  plant: () => std({ color: 0x2f3a22, roughness: 0.9 }),
  soil: () => std({ color: 0x2a2018, roughness: 1 }),
  pot: () => std({ color: 0x48443e, roughness: 0.8 }),
  screen_off: () => std({ color: 0x0a0b0c, roughness: 0.15, metalness: 0.2 }),
  rubber: () => std({ color: 0x151515, roughness: 0.9 }),
  car_paint: () => std({ color: 0x2a2f36, roughness: 0.3, metalness: 0.6 }),
  car_paint2: () => std({ color: 0x5c1f1c, roughness: 0.35, metalness: 0.5 }),
  car_paint3: () => std({ color: 0x8d8f8c, roughness: 0.3, metalness: 0.6 }),
  car_glass: () => new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.75 }),
  asphalt: () => floorMat(T.asphalt('a'), { rough: 0.34 }),
  pavers: () => floorMat(T.pavers('a'), { rough: 0.4 }),
  sidewalk: () => floorMat(T.concrete('side', '#5a5853', { seed: 80, formwork: false, stains: 2 }), { rough: 0.42 }),
  emissive_white: () => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff4e0, emissiveIntensity: 1 }),
  black: () => new THREE.MeshBasicMaterial({ color: 0x000000 }),
  rack: () => std({ color: 0x17191b, roughness: 0.5, metalness: 0.5 }),
  water: () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x0c0d0c, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.82, depthWrite: false });
    m.normalMap = T.concrete('waternrm', '#777777', { seed: 999, formwork: false }).normal;
    m.normalScale = new THREE.Vector2(0.15, 0.15);
    return m;
  },
};

// how each surface hides its repeats (see antitile.js): whole tiles shuffled on grid textures, cross-faded
// reads on the rest; and how much large grime is laid over it in world space
const ANTI = {
  wall_office: { blend: true, uOnly: true, macro: 0.16 }, wall_office2: { blend: true, uOnly: true, macro: 0.16 },
  wall_core: { blend: true, uOnly: true, macro: 0.2 }, wall_base: { blend: true, uOnly: true, macro: 0.26 },
  wall_conc: { blend: true, macro: 0.24 }, wall_stair: { blend: true, uOnly: true, macro: 0.24 },
  wall_rest: { grid: [10, 10], macro: 0.16 }, wall_records: { blend: true, uOnly: true, macro: 0.18 },
  wall_server: { blend: true, uOnly: true, macro: 0.12 }, wall_reno: { blend: true, macro: 0.14 },
  wall_reno_fin: { blend: true, uOnly: true, macro: 0.1 }, wall_white: { blend: true, uOnly: true, macro: 0.16 },
  wall_stone: { grid: [2, 2], macro: 0.1 }, facade: { blend: true, macro: 0.2 },
  fl_carpet: { macro: 0.22 }, fl_carpet2: { macro: 0.22 }, fl_carpet_exec: { blend: true, macro: 0.2 },
  fl_stone: { grid: [2, 2], macro: 0.12 }, fl_conc: { blend: true, macro: 0.3 }, fl_conc_wet: { blend: true, macro: 0.3 },
  fl_vinyl: { grid: [4, 4], macro: 0.22 }, fl_tile: { grid: [12, 12], macro: 0.3 }, fl_raised: { grid: [2, 2], macro: 0.1 },
  fl_lino: { grid: [3, 3], macro: 0.2 }, fl_wood: { macro: 0.14 },
  ce_tile: { grid: [2, 2], macro: 0.14 }, ce_tile_dirty: { grid: [2, 2], macro: 0.24 }, ce_conc: { blend: true, macro: 0.2 },
  ce_lobby: { grid: [2, 2], macro: 0.1 }, ce_wood: { macro: 0.1 },
  asphalt: { blend: true, macro: 0.22 }, pavers: { grid: [4, 4], macro: 0.22 }, sidewalk: { blend: true, macro: 0.26 },
};
export function M(key) {
  if (cache[key]) return cache[key];
  const f = defs[key];
  if (!f) throw new Error('no material ' + key);
  const m = f();
  if (ANTI[key]) antiTile(m, ANTI[key]);
  m.name = key;
  cache[key] = m;
  return m;
}
export function hasMat(key) { return !!defs[key]; }
export function defineMat(key, fn) { defs[key] = fn; }
export function allMats() { return Object.values(cache); }
