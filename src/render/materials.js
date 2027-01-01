import * as THREE from 'three';
import * as T from './textures.js';
import { G } from '../game/state.js';
import * as S from './sheets.js';
import { antiTile } from './antitile.js';
import { mulberry32 } from '../util.js';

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

// a surface drawn from one of the shared grey sheets (sheets.js), tinted to its own colour, laid and dirtied by place
// (antitile.js): color, rough, bump (how strongly the sheet's relief shows), and the rest is antiTile's
const lin = (v) => new THREE.Color().setRGB(v, v, v, THREE.SRGBColorSpace).r;
function surf(sheet, color, { rough = 0.85, metal = 0, bump = 1, ...lay } = {}) {
  const m = std({ color, roughness: rough, metalness: metal });
  m.color.multiplyScalar(1 / lin(sheet.base));
  m.map = sheet.map; m.normalMap = sheet.normal || null;
  if (m.normalMap) m.normalScale = new THREE.Vector2(bump, bump);
  return antiTile(m, { size: sheet.size, ...lay });
}
const paint = (color, o) => surf(S.paintSheet(), color, { rough: 0.92, bump: 0.5, world: true, dirt: 0.3, wall: 1, ...o });
export const concrete = (color, o) => conc(color, o);
const conc = (color, o) => surf(S.concreteSheet(), color, { rough: 0.94, bump: 0.55, world: true, dirt: 0.7, fine: true, ...o });
// the same wall with its bottom 1.25 m painted, a colour for each side of a floor (see dado in antitile.js)
const dado = (make, wall, color, o) => { const a = new THREE.Color(wall), b = new THREE.Color(color); return make(wall, { ...o, dadoH: 1.25, dado: [b.r / a.r, b.g / a.g, b.b / a.b] }); };
const soft = (sheet, color, o) => { const m = surf(sheet, color, { rough: 1, bump: 0.8, cloth: true, ...o }); m.side = THREE.DoubleSide; return m; };
const hide = (color) => soft(S.leatherSheet(), color, { rough: 0.5, bump: 0.6, dirt: 0.55 });
const ceil = (color, o, smooth) => surf(S.ceilingSheet(!smooth), color, { rough: 1, bump: 0.6, grid: [2, 2], shade: 0.035, dirt: 0.22, leak: 0.5, ...o });
const wood = (color, o) => surf(S.woodSheet(), color, { rough: 0.5, bump: 0.5, shade: 0.12, dirt: 0.15, joint: 0.004, ...o });
// the lobby's polished stone: slabs cut from one long sheet, thin joints, a little dulled by dust
const stone = (color, o) => surf(S.stoneSheet(), color, { rough: 0.25, slab: [1, 1], metres: 1, joint: 0.004, vein: 0.6, dirt: 0.25, ...o });
// furniture, whose own uv runs once over each face
function plainWood(color, rough) { const s = S.woodSheet(), m = std({ color, roughness: rough }); m.color.multiplyScalar(1 / lin(s.base)); m.map = s.map; m.normalMap = s.normal; m.normalScale = new THREE.Vector2(0.4, 0.4); return m; }
const wet = () => (G.rain ? { damp: 1, gloss: 0.85 } : { damp: 0.75, gloss: 0.3 });

const defs = {
  // walls
  wall_office: () => paint('#b9b2a4'),
  wall_office2: () => paint('#9fa59f'),
  wall_core: () => paint('#a8a194', { rough: 0.9, wall: 1.2, dirt: 0.36 }),
  // the basement's corridors, by what's on them: the generator, the boilers, the cooling plant, the service bay
  wall_core_red: () => dado(paint, '#a8a194', '#6b322a', { rough: 0.9, wall: 1.2, dirt: 0.36 }),
  wall_core_orange: () => dado(paint, '#a8a194', '#8a5a32', { rough: 0.9, wall: 1.2, dirt: 0.36 }),
  wall_conc_violet: () => dado(conc, '#77746d', '#534a66', { form: true, wall: 0.55, foot: 0.8 }),
  wall_conc_slate: () => dado(conc, '#77746d', '#45555b', { form: true, wall: 0.55, foot: 0.8 }),
  wall_lobby: () => wood('#6e5442', { rough: 0.55, plank: [1, 4], tall: true }),
  wall_stone: () => stone('#6a6762', { shade: 0.08, slab: [2, 2.8] }), // 1 m square slabs
  wall_base: () => paint('#7c8579', { rough: 0.95, wall: 1.45, dirt: 0.5 }),
  wall_conc: () => conc('#77746d', { form: true, wall: 0.55, foot: 0.8 }),
  wall_stair: () => paint('#8e8a7f', { rough: 0.95, wall: 1, foot: 0.5, dirt: 0.5 }),
  // restroom wall tile: 15 cm square glazed tiles (8 to a 1.2 m sheet), thin joints
  wall_rest: () => wallTileMat(T.tiles('rest', '#cfccc2', { seed: 11, n: 8, res: 512, gw: 3 }), 1.2, { rough: 0.35 }),
  // the ocean accents: blue glass mosaic (5 cm chips) and a running-wave border course (15 cm tiles)
  tile_ocean: () => wallTileMat(T.oceanMosaic('a', { seed: 81 }), 0.6, { rough: 0.2 }),
  tile_wave: () => { const m = wallTileMat(T.waveBorder('a', '#cfccc2', { seed: 83 }), 0.6, { rough: 0.3 }); m.map.repeat.y = m.normalMap.repeat.y = 2.8 / 0.15; return m; },
  wall_exec: () => wood('#3d2618', { rough: 0.45, plank: [0.667, 4], tall: true }),
  wall_records: () => paint('#9aa38f', { wall: 1.1 }),
  wall_server: () => paint('#c4c7c6', { rough: 0.9, wall: 0.6, dirt: 0.2 }),
  wall_reno: () => surf(S.drywallSheet(), '#d4d0c6', { rough: 0.95, plank: [1.22, 2.44], board: true, shade: 0.03, mark: 0.09, dirt: 0.25, joint: 0 }),
  wall_reno_fin: () => paint('#c9c4b8', { rough: 0.95, wall: 0.25, dirt: 0.15 }),
  wall_white: () => paint('#d1ccc0', { rough: 0.9, wall: 0.85 }),
  // baseboards: painted wood, honed stone, and the rubber strip of a service corridor
  base_wood: () => antiTile(std({ color: 0xb5ad9b, roughness: 0.6 }), { size: 1.2, world: true, dirt: 0.5 }),
  base_stone: () => antiTile(std({ color: 0x3b3936, roughness: 0.45 }), { size: 1.2, world: true, dirt: 0.35 }),
  base_rubber: () => std({ color: 0x35332f, roughness: 0.8 }),
  part: () => { const t = T.fabric('part', '#4f5863', { seed: 20 }), m = std({ roughness: 1 }); m.map = t.map; m.normalMap = t.normal; m.normalScale = new THREE.Vector2(0.4, 0.4); return antiTile(m, { size: 0.4, world: true, dirt: 0.3 }); },
  part_cap: () => std({ color: 0x55585c, roughness: 0.6, metalness: 0.3 }),
  frame: () => std({ color: 0x2b2d30, roughness: 0.5, metalness: 0.6 }),
  frame_light: () => std({ color: 0x8b8f93, roughness: 0.4, metalness: 0.7 }),

  // floors
  fl_carpet: () => surf(S.carpetSheet(), '#3d4249', { rough: 1, bump: 0.5, grid: [1, 1], shade: 0.05, dirt: 0.45 }),
  fl_carpet2: () => surf(S.carpetSheet(), '#2f3a46', { rough: 1, bump: 0.5, grid: [1, 1], shade: 0.05, dirt: 0.45 }),
  fl_carpet_exec: () => surf(S.carpetSheet(false), '#4a1f22', { rough: 1, bump: 0.5, world: true, dirt: 0.4 }),
  fl_stone: () => stone('#55534f', { shade: 0.1, dirt: 0.4 }),
  fl_conc: () => conc('#6d6b66', { rough: 0.85, dirt: 0.8, damp: 0.45, gloss: 0.15 }),
  fl_conc_wet: () => conc('#5c5a55', { rough: 0.8, dirt: 0.8, damp: 0.8, gloss: G.rain ? 0.8 : 0.3 }),
  fl_vinyl: () => floorMat(T.tiles('vinyl', '#a9a395', { seed: 36, n: 4, grout: '#8d877b', dirt: 0.3, res: 512 }), { rough: 0.55 }),
  fl_tile: () => floorMat(T.tiles('resttile', '#8d8c86', { seed: 37, n: 12, grout: '#4d4a44', dirt: 0.5, res: 512, gw: 3 }), { rough: 0.4 }),
  fl_tile_wc: () => floorMat(T.tiles('resttile2', '#8d8c86', { seed: 37, n: 12, grout: '#4d4a44', dirt: 0.3, res: 512, gw: 3 }), { rough: 0.4 }), // the same tile, mopped
  fl_raised: () => floorMat(T.tiles('raised', '#9da1a3', { seed: 38, n: 2, grout: '#3a3d40', dirt: 0.2, res: 512 }), { rough: 0.5, metal: 0.2 }),
  fl_lino: () => floorMat(T.tiles('lino', '#7b7a6c', { seed: 39, n: 3, grout: '#6a695c', dirt: 0.3, res: 512 }), { rough: 0.5 }),
  fl_wood: () => wood('#3b2a1e', { rough: 0.42, plank: [0.18, 2.1], shade: 0.2, dirt: 0.3, joint: 0.003 }),

  stair_conc: () => conc('#6d6b66', { rough: 0.85, dirt: 0.7 }), // the stairs' treads and landings
  fl_lift: () => { const m = floorMat(T.tiles('lino', '#7b7a6c', { seed: 39, n: 3, grout: '#6a695c', dirt: 0.3, res: 512 }), { rough: 0.5 }); return antiTile(m, { grid: [3, 3], shade: 0.05, dirt: 0.5, still: true }); }, // the lift's floor: it moves
  curb: () => conc('#5a5853', { rough: 0.8, dirt: 0.6 }),

  // ceilings
  ce_tile: () => ceil('#bdb8ad'),
  ce_tile_wc: () => ceil('#bdb8ad', { leak: 0, dirt: 0.2 }, true), // the restrooms' smooth, kept-clean ceiling tiles
  ce_tile_dirty: () => ceil('#a9a497', { leak: 1.5, dirt: 0.55, shade: 0.06 }),
  ce_conc: () => conc('#5e5c58', { rough: 1, dirt: 0.6 }),
  ce_dark: () => std({ color: 0x1a1a1a, roughness: 1 }),
  ce_wood: () => wood('#2e2018', { rough: 0.7, plank: [0.14, 2.4], shade: 0.2, joint: 0.004 }),
  ce_lobby: () => ceil('#8f8a80', { leak: 0.35 }),

  // misc
  glass: () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x9fb2bd, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
    // in rain: clear drops and runs on the pane (see textures.rainGlass), never pale blobs
    if (G.rain) { m.alphaMap = T.rainGlass(); m.map = T.rainGlassColor(); m.opacity = 0.3; }
    return m;
  },
  glass_int: () => new THREE.MeshStandardMaterial({ color: 0xb8c6cc, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  // wired safety glass for a door's window: a 13 mm grid of 0.6 mm wires welded at the crossings, set in the pane, with
  // grime round the edge. One picture for the whole pane, with mipmaps, so from across a room the wires melt into a
  // faint haze and never shimmer
  glass_wired: () => {
    const map = T.canvasTex(576, 1600, (c, w, h) => {
      const mm = w / 184, p = 12.7 * mm, r = mulberry32(88);
      c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(120,146,134,.055)'; c.fillRect(0, 0, w, h);
      const edge = (x0, y0, x1, y1, a) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(96,90,74,${a})`); g.addColorStop(1, 'rgba(96,90,74,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
      edge(0, 0, 70, 0, 0.3); edge(w, 0, w - 70, 0, 0.3); edge(0, 0, 0, 90, 0.26); edge(0, h, 0, h - 170, 0.42);
      for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, q = 20 + r() * 80, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(150,148,132,${0.03 + r() * 0.06})`); g.addColorStop(1, 'rgba(150,148,132,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); }
      const x0 = (w % p) / 2, y0 = (h % p) / 2;
      c.fillStyle = 'rgba(150,152,150,.96)';
      for (let x = x0; x < w; x += p) c.fillRect(x - 0.95, 0, 1.9, h);
      for (let y = y0; y < h; y += p) c.fillRect(0, y - 0.95, w, 1.9);
      for (let x = x0; x < w; x += p) for (let y = y0; y < h; y += p) c.fillRect(x - 1.7, y - 1.7, 3.4, 3.4);
    });
    return new THREE.MeshStandardMaterial({ map, color: 0xb4b8b4, roughness: 0.2, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  },
  // brown paper taped over a window from the inside
  door_paper: () => {
    const map = T.canvasTex(128, 320, (c, w, h) => {
      const r = mulberry32(19); c.fillStyle = '#7d6a4c'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(48,36,20,.12)' : 'rgba(196,174,130,.1)'; c.fillRect(r() * w, r() * h, 1 + r() * 9, 1); }
      for (const y of [h * 0.34, h * 0.69]) { c.fillStyle = 'rgba(30,22,12,.45)'; c.fillRect(0, y, w, 1.5); c.fillStyle = 'rgba(206,186,146,.25)'; c.fillRect(0, y + 1.5, w, 2); }
      const g = c.createRadialGradient(w * 0.7, h * 0.86, 4, w * 0.7, h * 0.86, 70); g.addColorStop(0, 'rgba(40,28,14,.5)'); g.addColorStop(0.8, 'rgba(40,28,14,.32)'); g.addColorStop(1, 'rgba(40,28,14,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    return std({ map, roughness: 0.95 });
  },
  glass_frosted: () => new THREE.MeshStandardMaterial({ color: 0xc8d0d2, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
  plastic: () => {
    const s = T.plastic('a');
    const m = new THREE.MeshStandardMaterial({ map: s.map, color: 0xe0e6ea, roughness: 0.4, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
    return m;
  },
  door_wood: () => wood('#6b4a30', { rough: 0.55, thing: true, shade: 0.06, dirt: 0 }),
  door_steel: () => fromSet(T.metal('doorsteel', '#5f6467', { seed: 61, brushed: false, rust: 0.2 }), { rough: 0.6, metal: 0.4 }),
  door_fire: () => fromSet(T.metal('doorfire', '#7a2b22', { seed: 62, brushed: false, rust: 0.3 }), { rough: 0.65, metal: 0.3 }),
  steel: () => fromSet(T.metal('steel', '#8a8e91', { seed: 63 }), { rough: 0.35, metal: 0.85 }),
  steel_dark: () => fromSet(T.metal('steeld', '#3a3d40', { seed: 64 }), { rough: 0.5, metal: 0.6 }),
  rust: () => fromSet(T.metal('rust', '#6d6a64', { seed: 65, rust: 1.4 }), { rough: 0.8, metal: 0.4 }),
  painted_metal: () => fromSet(T.metal('pm', '#7f857f', { seed: 66, brushed: false, rust: 0.3 }), { rough: 0.6, metal: 0.3 }),
  yellow_metal: () => fromSet(T.metal('ym', '#b08f2a', { seed: 67, brushed: false, rust: 0.5 }), { rough: 0.6, metal: 0.3 }),
  desk: () => plainWood('#8a7458', 0.6),
  desk_dark: () => plainWood('#3a281c', 0.35),
  laminate: () => std({ color: 0xb9b3a6, roughness: 0.55 }),
  plastic_dark: () => std({ color: 0x1d1e20, roughness: 0.45 }),
  plastic_gray: () => std({ color: 0x6b6e71, roughness: 0.6 }),
  plastic_beige: () => std({ color: 0xb1a990, roughness: 0.65 }),
  chair: () => soft(S.plainSheet(), '#2e3135', { dirt: 0.45 }),
  leather: () => hide('#241812'),
  leather_ox: () => hide('#42231a'),
  leather_blk: () => hide('#191715'),
  couch: () => soft(S.twillSheet(), '#4b4641', { dirt: 0.7 }),
  fabric_blue: () => soft(S.plainSheet(), '#23324a', { dirt: 0.45 }),
  coat: () => soft(S.twillSheet(), '#2a2826', { dirt: 0.4 }),
  coat2: () => soft(S.twillSheet(), '#5a4a38', { dirt: 0.45 }),
  blanket: () => soft(S.twillSheet(), '#3a4250', { dirt: 0.5, bump: 1.1 }),
  // bedding and the like (world/soft.js): uv in metres
  ticking: () => soft(S.tickSheet(), '#7f7561', { dirt: 1, leak: 1.4 }),
  ticking_cord: () => soft(S.plainSheet(), '#6d6656', { dirt: 0.8 }),
  pillowcase: () => soft(S.plainSheet(), '#8a8474', { dirt: 0.9, leak: 1.6 }),
  canvas_cot: () => soft(S.plainSheet(), '#4a4a36', { dirt: 0.7 }),
  wool: () => soft(S.twillSheet(), '#57584f', { dirt: 0.55, bump: 1.1 }),
  wool_band: () => soft(S.twillSheet(), '#2b2f38', { dirt: 0.4, bump: 1.1 }),
  paper: () => std({ color: 0xd8d4c8, roughness: 0.9 }),
  cardboard: () => fromSet(T.plywood('card', { seed: 74 }), { color: 0xcfa874, rough: 0.95 }),
  plywood: () => fromSet(T.plywood('ply', { seed: 75 }), { rough: 0.9 }),
  plant_dead: () => std({ color: 0x4b3d26, roughness: 1 }),
  plant_dry: () => std({ color: 0x5a5a30, roughness: 1 }),
  dumpster: () => fromSet(T.metal('dumpster', '#2f4a33', { seed: 67, rust: 0.6 }), { rough: 0.7, metal: 0.3 }),
  recycle_blue: () => std({ color: 0x1f4f8a, roughness: 0.6 }),
  plant: () => std({ color: 0x2f3a22, roughness: 0.9 }),
  soil: () => std({ color: 0x2a2018, roughness: 1 }),
  soil_bed: () => surf(S.concreteSheet(), '#2e2317', { rough: 1, bump: 2.2, world: true, dirt: 0.6 }),
  pot: () => std({ color: 0x48443e, roughness: 0.8 }),
  screen_off: () => std({ color: 0x0a0b0c, roughness: 0.15, metalness: 0.2 }),
  rubber: () => std({ color: 0x151515, roughness: 0.9 }),
  car_paint: () => std({ color: 0x2a2f36, roughness: 0.3, metalness: 0.6 }),
  car_paint2: () => std({ color: 0x5c1f1c, roughness: 0.35, metalness: 0.5 }),
  car_paint3: () => std({ color: 0x8d8f8c, roughness: 0.3, metalness: 0.6 }),
  car_glass: () => new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.75 }),
  asphalt: () => surf(S.asphaltSheet(), '#2c2b2a', { rough: G.rain ? 0.6 : 0.9, bump: 0.7, world: true, dirt: 0.5, ...wet() }),
  pavers: () => surf({ ...S.concreteSheet(), normal: null }, '#808080', { rough: 0.86, brick: true, ...(G.rain ? wet() : {}) }), // real bricks (see antitile.js)
  sidewalk: () => conc('#6b6963', { rough: 0.9, dirt: 0.7, pour: [1.5, 1.5], ...wet() }),
  emissive_white: () => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff4e0, emissiveIntensity: 1 }),
  black: () => new THREE.MeshBasicMaterial({ color: 0x000000 }),
  rack: () => std({ color: 0x17191b, roughness: 0.5, metalness: 0.5 }),
  water: () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x0c0d0c, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.82, depthWrite: false });
    m.normalMap = S.rippleSheet().normal;
    m.normalScale = new THREE.Vector2(0.15, 0.15);
    return m;
  },
};

// the tiled floors and walls that keep their own sheet (textures.tiles): every tile takes the face of a random one
const ANTI = {
  wall_rest: { grid: [8, 8], shade: 0.05, dirt: 0.2 }, fl_vinyl: { grid: [4, 4], shade: 0.05, dirt: 0.5 },
  fl_tile: { grid: [12, 12], shade: 0.1, dirt: 0.6 }, fl_tile_wc: { grid: [12, 12], shade: 0.08, dirt: 0.25 },
  fl_raised: { grid: [2, 2], shade: 0.04, dirt: 0.25 }, fl_lino: { grid: [3, 3], shade: 0.05, dirt: 0.5 },
  tile_ocean: { grid: [12, 12], shade: 0.06, dirt: 0.2 },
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
// while loading: all of them, one after another, with a breath between (see game/inpieces.js)
export async function warmMats(breathe) { for (const key of Object.keys(defs)) { M(key); await breathe(); } }
export function allMats() { return Object.values(cache); }
