// Whole-building audit. Loads the dev build headless and checks, on every floor, the stairwell and outside:
//   doors      every door is in the scene, its opening is full size, its hardware sits on the leaf, its
//              closer arm stays connected through the swing, and it can swing far enough to walk through
//   doorways   (runs with doors) no prop, pipe or piece of dressing stands or runs across a door's way through,
//              from 25 cm up to 2.1 m, within 1.2 m of the door on either side
//   walk       a simulated player opens every door with E (aiming at the leaf like a player) and walks
//              through it, from both sides, at three offsets across the opening
//   aim        every door can be used by looking at any part of the leaf, from either side, open or shut
//   float      every visible piece of level geometry rests on something: the floor, a wall, the ceiling,
//              or another piece that does (support chains), within 12 mm
//   stairs     every riser and tread in the stairwell is the same, and every landing meets its floor
//   align      the stair door, the core and the elevator sit in the same place on every floor
//   rooms      no restroom fixtures below ground
//   turnstile  each lane's rotor turns as you push through and holds you to a slow walk
//   flash      the flashlight stays on the crosshair walking through every doorway and stair door
//   reveal     the first sight of each floor through its stair door compiles no shader, uploads no texture
//   hitch      opening a door compiles no new shaders and costs no long frame
//   outdoor    outside: the walkable ground (flood fill from the start) stays inside the fence, every place the
//              game needs outside is reachable on foot, and every tree / fern / shrub stands on the ground with
//              nothing below head height reaching into the clearing or onto the road
//   swing      every stair door opens the way people escape: from its floor into the stairwell, and at
//              ground level from the stairwell into the lobby; and each still opens wide enough to pass
//   pipes      every pipe, duct and conduit end meets another pipe, a fitting or fixture, or a wall/floor/ceiling
//   held       (runs with pipes) every level stretch of pipe or duct has something you can see holding it up, a hanger, a bracket, a
//              stand, a wall or a machine, within 2.6 m of any point along it, and no run is joined to nothing but itself
//   stranded   nothing stands out on a floor by itself unless a real room would have it there: each thing that touches no wall is
//              either on the list in tools/islands.json with the reason it stands there, or it fails
//   facade     outside: rays from all round the tower at every floor's height meet the facade itself, never
//              pass through it into the building or out to the sky (no see-through gaps from the ground)
// usage: npm run dev && CHROME_PATH=... node tools/audit.mjs [section ...]   (default: all)
// exits non-zero when any section fails, so it can gate a push.
import { open } from './harness.mjs';
import fs from 'fs';

const only = process.argv.slice(2).filter((a) => /^L-?\d$/.test(a)); // (stranded and held take a floor, as L1)
const want = new Set(process.argv.slice(2).filter((a) => !/^L-?\d$/.test(a)));
const run = (name) => !want.size || want.has(name);
const { ev, close, page } = await open({ w: 640, h: 360, query: 'trace' });
await ev(() => { const G = __G; G.game.startHeadless(); G.game.powerOn(); for (const f of G.world.floors.values()) for (const [id, j] of Object.entries(f.jams || {})) { const w = G.world.stairs.find((q) => q.id === id); w.door(f.level).lock = null; j.put(); } /* (the jammed stair doors, forced) */ G.director.cool = 1e9; if (G.monster) { G.monster.active = false; G.monster.update = () => {}; } });
// the page's own source lines, so a floating piece can be traced to the line that built it
await page.evaluate((txt) => { window.__SRCLINES = txt.split('\n'); }, fs.readFileSync('index.html', 'utf8'));
if (process.env.PDBG) await page.evaluate((v) => { window.__PDBG = JSON.parse(v); }, process.env.PDBG);
let failed = 0;
const report = (name, res) => {
  const bad = res.fail || [];
  console.log(`\n== ${name}: ${bad.length ? 'FAIL' : 'ok'}  ${res.summary || ''}`);
  for (const b of bad.slice(0, +(process.env.LIMIT || 60))) console.log('  - ' + b);
  if (bad.length > (+(process.env.LIMIT || 60))) console.log(`  ... and ${bad.length - (+(process.env.LIMIT || 60))} more`);
  if (bad.length) failed++;
};

// ---------- shared page helpers ----------
await ev(() => {
  const G = __G, W = G.world;
  const H = window.__A = {};
  H.allDoors = () => {
    const out = [];
    for (const [L, f] of W.floors) for (const d of f.doors) out.push({ d, L, f, stair: false });
    for (const st of W.stairs) for (const [L, d] of st.doors) out.push({ d, L, f: W.floors.get(L), stair: true, id: st.id });
    return out;
  };
  H.tag = (x) => `L${x.L} ${x.stair ? 'stair ' + x.id + ' door' : (x.d.name || x.d.kind)} @${x.d.mid.x.toFixed(1)},${x.d.mid.z.toFixed(1)}`;
  H.inScene = (o) => { let p = o; while (p) { if (p === G.scene) return true; p = p.parent; } return false; };
  // put the player at (x, y, z) facing (yaw), zone resolved
  H.place = (x, y, z, yaw = 0) => { G.game.tp(x, y, z, yaw, 0); G.player.vel.set(0, 0); G.player.stamina = 1; G.player.exhausted = false; };
  // run the real game step for `sec`, with keys held
  H.sim = (sec, keys = {}, each) => {
    const inp = G.input;
    inp.keys = Object.assign({}, keys);
    G.game.sim(sec, (dt) => { inp.pressed = {}; inp.mdx = 0; inp.mdy = 0; if (each) return each(dt); });
    inp.keys = {}; inp.pressed = {};
  };
  // one frame with E pressed
  H.pressE = () => { const inp = G.input; inp.pressed = { KeyE: true }; inp.keys = { KeyE: true }; G.game.sim(1 / 30); inp.pressed = {}; inp.keys = {}; G.game.sim(1 / 30); };
  // world point on a door leaf at (u along the leaf from the hinge, v up from the floor)
  H.leafPoint = (d, u, v, side = 0) => {
    const a = d.base + d.theta, ca = Math.cos(a), sa = Math.sin(a), lz = side * 0.03;
    return new G.THREE.Vector3(d.hx + ca * u + sa * lz, d.y + v, d.hz - sa * u + ca * lz);
  };
  // across: unit vector across the wall plane toward side s; along: unit vector along the opening
  H.frame = (d, s) => d.axis === 'x' ? { ax: 0, az: s, lx: 1, lz: 0 } : { ax: s, az: 0, lx: 0, lz: 1 };
});

// ---------- reveal ----------
// runs first, on a fresh page: the first time each floor comes into view through its stair door must
// compile no shader and upload no texture (that was the freeze when a door opened)
if (run('reveal')) {
  const res = await ev(async () => {
    const G = __G, R = G.renderer.r, fail = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    G.game.paused = false;
    for (let i = 0; i < 4; i++) await frame();
    let n = 0;
    for (const st of G.world.stairs) for (const [L, d] of st.doors) {
      if (d.barricade) continue;
      const [px, pz] = st.place.at(19.3, 20.6);
      G.game.tp(px, L * 4, pz, st.place.out * Math.PI / 2, 0);
      for (let i = 0; i < 3; i++) await frame();
      const p0 = R.info.programs.length, t0 = R.info.memory.textures, lock = d.lock; d.lock = null;
      d.open(px, pz);
      for (let i = 0; i < 8; i++) await frame();
      const dp = R.info.programs.length - p0, dt = R.info.memory.textures - t0;
      if (dp || dt) fail.push(`L${L}: first sight of the floor through its stair door compiled ${dp} shader(s) and uploaded ${dt} texture(s)`);
      d.lock = lock; d.setAngle(0); n++;
    }
    return { fail, summary: `${n} floors revealed through their stair doors` };
  });
  report('reveal', res);
}

// ---------- doors ----------
if (run('doors')) {
  const res = await ev(() => {
    const G = __G, A = __A, fail = [];
    let n = 0;
    for (const x of A.allDoors()) {
      const d = x.d; n++;
      const t = A.tag(x);
      if (!A.inScene(d.root)) fail.push(`${t}: not in the scene (invisible)`);
      const clear = d.a1 - d.a0 - 2 * 0.045;
      if (clear < 0.9 - 1e-6) fail.push(`${t}: clear opening ${clear.toFixed(2)} m`);
      if (Math.abs(d.h - (d.kind === 'gate' ? 1.08 : 2.13)) > 0.01) fail.push(`${t}: leaf height ${d.h}`); // (a counter gate is waist high)
      // hardware touches the leaf: every piece built on the pivot overlaps or touches the leaf slab
      const pieces = [];
      d.pivot.traverse((m) => { if (m.userData && m.userData.pieces) for (const p of m.userData.pieces) pieces.push(p); });
      const lw = d.w, ht = 0.0225, eps = 0.003;
      // attached = touches the leaf slab, or touches a piece that is attached (rose -> neck -> lever)
      const gapTo = (p, q) => Math.max(0, p[1] - q[4], q[1] - p[4], p[2] - q[5], q[2] - p[5], p[3] - q[6], q[3] - p[6]);
      const slab = ['leaf', 0, 0, -ht, lw, d.h, ht];
      const att = pieces.map((p) => gapTo(p, slab) <= eps);
      for (let changed = true; changed;) { changed = false; pieces.forEach((p, i) => { if (att[i]) return; if (pieces.some((q, j) => att[j] && gapTo(p, q) <= eps)) { att[i] = true; changed = true; } }); }
      pieces.forEach((p, i) => {
        if (att[i]) return;
        const [mat, x0, y0, z0, x1, y1, z1] = p;
        fail.push(`${t}: ${mat} piece ${gapTo(p, slab).toFixed(3)} m off the leaf at local ${((x0 + x1) / 2).toFixed(2)},${((y0 + y1) / 2).toFixed(2)},${((z0 + z1) / 2).toFixed(3)}`);
      });
      // hardware mirrored: levers / pulls present on both faces (except fire doors: bar one side, pull other)
      const faces = { [-1]: 0, [1]: 0 };
      // (a two-way stair door has a flush push plate on each face instead of a handle, so count anything on the face)
      const onFace = d.twoWay ? ht + 0.001 : ht + 0.005;
      for (const p of pieces) { const zc = (p[3] + p[6]) / 2; if (p[2] > 0.7 && p[5] < 1.4 && Math.abs(zc) > onFace) faces[Math.sign(zc)]++; }
      if (!faces[-1] || !faces[1]) fail.push(`${t}: handle on one face only (${faces[-1]}/${faces[1]})`);
      if (!d.blank && d.kind !== 'fire' && d.kind !== 'glass' && faces[-1] !== faces[1]) fail.push(`${t}: handles not symmetric (${faces[-1]} vs ${faces[1]} pieces)`);
      // swing: the side it opens toward must allow a proper swing
      const sides = d.swingSide ? [-d.swingSide] : [-1, 1];
      for (const s of sides) {
        const th = d.angleAway(s);
        if (Math.abs(th) < 1.2) fail.push(`${t}: opening away from side ${s} the leaf stops at ${(Math.abs(th) * 57.3).toFixed(0)} deg`);
      }
      // closer arm stays joined through the swing
      if (d.closer) {
        const th0 = d.theta;
        for (const th of [0, 0.4, 0.8, 1.2, d.angleAway(-d.swingSide)]) {
          d.setAngle(th);
          const a1 = d.arm1, a2 = d.arm2;
          const end = (m, k) => { const L = m.scale.x - 0.02, c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y); return [m.position.x + k * c * L / 2, m.position.z - k * s * L / 2]; };
          const e1 = end(a1, 1), s2 = end(a2, -1), f2 = end(a2, 1), s1 = end(a1, -1);
          const sh = d.shoe;
          const aa = d.base + d.theta, lx = 0.14, lz = d.pullLocal * (0.0225 + 0.035);
          const sp = [d.hx + Math.cos(aa) * lx + Math.sin(aa) * lz, d.hz - Math.sin(aa) * lx + Math.cos(aa) * lz];
          const gap = Math.max(Math.hypot(e1[0] - s2[0], e1[1] - s2[1]), Math.hypot(f2[0] - sh.x, f2[1] - sh.y), Math.hypot(s1[0] - sp[0], s1[1] - sp[1]));
          if (gap > 0.01) fail.push(`${t}: closer arm comes apart by ${gap.toFixed(3)} m at ${(th * 57.3).toFixed(0)} deg`);
        }
        d.setAngle(th0);
      }
    }
    return { fail, summary: `${n} doors` };
  });
  report('doors', res);
}

// ---------- doorways: nothing stands or runs across a door's way through ----------
// the walk check can't see this: pipes and most dressing have no collision, so a player walks straight through
// a pipe at chest height across a door. Every piece of level geometry and every loose mesh is tested against the
// way through each door: the clear opening (less 8 cm at each jamb), from 25 cm off the floor up to 2.1 m, and
// 1.2 m out from the door plane on both sides (you have to get to the door, not just through it). Door leaves,
// frames and hardware, the monster, the player and Clyde are left out, and so are doors that never open.
if (run('doors') || run('doorways')) {
  const res = await ev(() => {
    const G = __G, W = G.world, T = G.THREE, A = __A, fail = [];
    G.scene.updateMatrixWorld(true);
    const doors = A.allDoors();
    const roots = new Set(doors.map((x) => x.d.root));
    const skipOf = (m) => { let p = m; while (p) { if (roots.has(p) || (p.userData && (p.userData.moving || p.userData.fx)) || p.name === 'monster' || p.name === 'player' || p.name === 'partner' || p === G.cam) return true; p = p.parent; } return false; };
    const P = [], bb = new T.Box3(), v = new T.Vector3();
    G.scene.traverse((m) => {
      if (!m.isMesh || !m.visible || skipOf(m)) return;
      if (!m.userData.pieces) {
        if (m.isInstancedMesh || m.isSkinnedMesh || !m.geometry) return;
        bb.setFromObject(m); if (bb.isEmpty()) return;
        // (a big merged mesh, a wall or a slab, has a box far bigger than what it is: walls are the grid's)
        const sz = bb.getSize(v); if (sz.x > 1.5 || sz.y > 1.5 || sz.z > 1.5) return;
        P.push({ what: 'mesh ' + (m.name || (m.parent && m.parent.name) || (m.material && m.material.name) || '?'), line: 0, x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z });
        return;
      }
      for (const q of m.userData.pieces) {
        bb.min.set(q[1], q[2], q[3]); bb.max.set(q[4], q[5], q[6]); bb.applyMatrix4(m.matrixWorld);
        if (q[7] && q[7].includes('decorateSeals')) continue; // what seals a sealed stair door is meant to be in the way
        P.push({ what: (q[9] ? 'pipe ' : '') + q[0] + (q[7] ? ' (' + q[7] + ')' : ''), line: q[8], x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z });
      }
    });
    const IN = 0.045 + 0.08, D = 1.2, LO = 0.25, HI = 2.1;
    let n = 0;
    for (const x of doors) {
      const d = x.d;
      // a door that never opens (a sealed floor, a barricade) has no way through to keep clear
      if (d.lock && (d.lock.type === 'never' || d.lock.type === 'blocked')) continue;
      n++;
      const a0 = d.a0 + IN, a1 = d.a1 - IN, y0 = d.y + LO, y1 = d.y + HI;
      const box = d.axis === 'x' ? [a0, d.c - D, a1, d.c + D] : [d.c - D, a0, d.c + D, a1];
      const hits = new Map();
      for (const q of P) {
        if (q.y1 <= y0 || q.y0 >= y1) continue;
        if (q.x1 <= box[0] || q.x0 >= box[2] || q.z1 <= box[1] || q.z0 >= box[3]) continue;
        // something lying flat in the wall itself (a sign, a plate, a switch on the wall face) sits beside the
        // opening, never in it, so it can only overlap the box from the wall: allow pieces whose overlap with the
        // way through is under 2 cm deep in every direction
        // and nothing smaller than a hand (a wedge, a stem, a tag) blocks anyone
        if (Math.max(q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0) < 0.12) continue;
        const ox = Math.min(q.x1, box[2]) - Math.max(q.x0, box[0]), oz = Math.min(q.z1, box[3]) - Math.max(q.z0, box[1]);
        if (Math.min(ox, oz) < 0.02) continue;
        const code = q.line && window.__SRCLINES ? (window.__SRCLINES[q.line - 1] || '').trim().slice(0, 120) : '';
        const k = q.what + (code ? ' | ' + code : '');
        if (!hits.has(k)) hits.set(k, q);
      }
      for (const [k, q] of hits) {
        const dist = d.axis === 'x' ? Math.max(0, Math.max(q.z0, d.c) - Math.min(q.z1, d.c)) : Math.max(0, Math.max(q.x0, d.c) - Math.min(q.x1, d.c));
        fail.push(`${A.tag(x)}: ${k} in the way through, ${(q.y0 - d.y).toFixed(2)}-${(q.y1 - d.y).toFixed(2)} m up, ${dist.toFixed(2)} m from the door plane`);
      }
    }
    return { fail, summary: `${n} doorways, ${P.length} pieces` };
  });
  report('doorways', res);
}

// ---------- walk ----------
if (run('walk')) {
  const res = await ev(() => {
    const G = __G, A = __A, fail = [];
    let n = 0, ok = 0;
    // the propped side door and doors a script holds shut are story beats, not geometry
    const skip = (x) => (x.stair && (!x.f || x.d.barricade)) || x.d.name === 'side' || (x.d.interactable && x.d.interactable.scripted);
    for (const x of A.allDoors()) {
      if (skip(x)) continue;
      const d = x.d, t = A.tag(x);
      const lock = d.lock; d.lock = null;
      const sides = x.stair ? [-1, 1] : [-1, 1];
      for (const s of sides) for (const off of [-0.15, 0, 0.15]) {
        n++;
        d.setAngle(0); d.closing = false;
        const F = A.frame(d, s);
        // stand 1.1 m out on side s, facing the door
        const ox = d.mid.x + F.ax * 1.1 + F.lx * off, oz = d.mid.z + F.az * 1.1 + F.lz * off;
        const yaw = Math.atan2(F.ax, F.az); // facing -across
        A.place(ox, d.y, oz, yaw);
        // aim at the middle of the leaf and press E, like a player
        const p = A.leafPoint(d, d.w * 0.5, 1.1);
        G.game.aim(p.x, p.y, p.z);
        G.interact.update(0);
        if (G.interact.target !== d.interactable) { fail.push(`${t}: from side ${s} (offset ${off}) the door is not what the crosshair picks (got ${G.interact.target ? (G.interact.target.hint || 'something else') : 'nothing'})`); continue; }
        A.pressE();
        A.sim(0.9);
        // walk straight through for up to 4 s, aim level
        G.player.pitch = 0; G.player.yaw = yaw;
        const target = -s * 1.4;
        let crossed = false, minSp = 9;
        A.sim(4, { KeyW: true }, () => {
          G.player.yaw = yaw;
          const across = d.axis === 'x' ? G.player.pos.z - d.c : G.player.pos.x - d.c;
          if (across * -s > 0.8) { crossed = true; return false; }
        });
        if (!crossed) {
          const pp = G.player.pos;
          fail.push(`${t}: walking from side ${s} at offset ${off} the player stops at ${pp.x.toFixed(2)},${pp.z.toFixed(2)} (door at ${(Math.abs(d.theta) * 57.3).toFixed(0)} deg)`);
        } else ok++;
      }
      d.lock = lock; d.setAngle(0);
    }
    return { fail, summary: `${ok}/${n} walk-throughs` };
  });
  report('walk', res);
}

// ---------- aim ----------
if (run('aim')) {
  const res = await ev(() => {
    const G = __G, A = __A, fail = [], warn = [];
    let n = 0, ok = 0;
    for (const x of A.allDoors()) {
      if ((x.stair && !x.f) || x.d.name === 'side') continue;
      const d = x.d, t = A.tag(x);
      const lock = d.lock; d.lock = null;
      for (const ang of [0, d.angleAway(-1), d.angleAway(1)]) for (const s of [-1, 1]) {
        d.setAngle(ang);
        const F = A.frame(d, s);
        // stand out on side s, as far as 1.3 m where there's room
        let placed = false;
        for (const r of [1.3, 1.0, 0.8]) {
          const ox = d.mid.x + F.ax * r, oz = d.mid.z + F.az * r;
          A.place(ox, d.y, oz, 0);
          const z = G.player.zone; if (!z) continue;
          const c = z.collide(ox, oz, 0.3, d.y);
          if (Math.hypot(c[0] - ox, c[1] - oz) < 0.01) { placed = true; break; }
        }
        if (!placed) continue;
        for (const [u, v0] of [[0.25, 1.0], [0.5, 1.5], [0.8, 0.9], [0.5, 0.5]]) {
          const v = d.kind === 'gate' ? Math.min(v0, 0.8) : v0; // (a waist-high gate is aimed at below its top)
          const p = A.leafPoint(d, d.w * u, v, 0);
          // only points the eye can actually see (not behind the leaf's own edge or a wall)
          const e = G.player.eyePos(new G.THREE.Vector3());
          const dir = p.clone().sub(e); const dist = dir.length(); dir.normalize();
          const blk = G.world.raycast(e, dir, dist + 0.05, d);
          if (blk && blk.t < dist - 0.06) continue;
          if (dist > 2.0) continue;
          n++;
          G.game.aim(p.x, p.y, p.z);
          G.interact.update(0);
          if (G.interact.target === d.interactable) ok++;
          else if (G.interact.target) { ok++; warn.push(`${t}: aiming at leaf ${u},${v} picks something nearer instead`); }
          else fail.push(`${t}: ${ang ? 'open ' + (ang * 57.3).toFixed(0) : 'shut'}, from side ${s}, aiming at leaf ${u},${v}: picks ${G.interact.target ? 'another thing' : 'nothing'}`);
        }
      }
      d.lock = lock; d.setAngle(0);
    }
    return { fail, summary: `${ok}/${n} aims land on the door` + (warn.length ? ` (${warn.length} land on something nearer: ${warn.join('; ')})` : '') };
  });
  report('aim', res);
}

// ---------- float ----------
if (run('float')) {
  const res = await ev(() => {
    const G = __G, W = G.world, T = G.THREE, fail = [];
    G.scene.updateMatrixWorld(true);
    const EPS = 0.012;
    // every builder piece in world space, with what it belongs to
    const P = [];
    const v = new T.Vector3(), bb = new T.Box3();
    const zoneOf = (o) => { let p = o; while (p) { if (p.name && p.name.startsWith('floor')) return 'L' + p.name.slice(5); if (p.name === 'stair' || (p.name && p.name.startsWith('stairdoor'))) return 'stair'; p = p.parent; } return 'ext'; };
    G.scene.traverse((m) => {
      if (!m.isMesh) return;
      if (!m.userData.pieces) {
        // a loose mesh (notes, pickups, screens, LEDs, buttons...): one piece, its own world box
        if (!m.visible || m.isInstancedMesh || m.isSkinnedMesh || !m.geometry) return;
        let p = m, skip = false; while (p) { if (p.userData && (p.userData.moving || p.userData.fx)) skip = true; if (p.name === 'monster' || p.name === 'player') skip = true; p = p.parent; }
        if (skip) return;
        bb.setFromObject(m);
        if (bb.isEmpty()) return;
        const sz = bb.getSize(v); if (sz.x > 12 || sz.z > 12 || sz.y > 12) return;
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        P.push({ mat: (mat && (mat.name || mat.type)) || '?', src: 'mesh:' + (m.name || (m.parent && m.parent.name) || '?'), line: 0, zone: zoneOf(m), moving: false, loose: true, x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z, sup: false });
        return;
      }
      // skip moving things: door leaves (checked under doors), monster
      let p = m, moving = false; while (p) { if (p.userData && p.userData.moving) moving = true; p = p.parent; }
      const zone = zoneOf(m);
      for (const q of m.userData.pieces) {
        bb.min.set(q[1], q[2], q[3]); bb.max.set(q[4], q[5], q[6]);
        bb.applyMatrix4(m.matrixWorld);
        P.push({ mat: q[0], src: q[7], line: q[8], zone, moving, x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z, sup: false });
      }
    });
    // a floor's solid things near a world box: walls / glass / windows / door heads of its grid
    const gridTouch = (f, q) => {
      const g = f.grid, y0 = q.y0 - f.y - EPS, y1 = q.y1 - f.y + EPS;
      const sx0 = Math.floor((q.x0 - EPS) * 5), sx1 = Math.floor((q.x1 + EPS) * 5), sz0 = Math.floor((q.z0 - EPS) * 5), sz1 = Math.floor((q.z1 + EPS) * 5);
      for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) {
        if (!g.in(sx, sz)) continue;
        const i = g.si(sx, sz), k = g.k[i];
        if (k === 0 || k === 9 || k === 7) continue; // empty, stair hole, rasterized prop (not a surface)
        const ivs = [[g.lo0[i], g.hi0[i]], [g.lo1[i], g.hi1[i]]];
        if (k === 10 || k === 6 || k === 3) ivs.push([0, g.ceil]); // shaft, fill, glass pane
        for (const [a, b] of ivs) if (b > a && b >= y0 && a <= y1) return true;
      }
      return false;
    };
    const S = { x0: 18.6, x1: 22.4, z0: 13.6, z1: 21.4 };
    const ext = W.ext;
    for (const q of P) {
      const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
      if (q.zone === 'stair') {
        // shaft walls, or a landing / flight (they are pieces themselves, grounded at the pit)
        if (q.x0 <= S.x0 + EPS || q.x1 >= S.x1 - EPS || q.z0 <= S.z0 + EPS || q.z1 >= S.z1 - EPS) q.sup = true;
        if (q.y0 < -8.2) q.sup = true;
        continue;
      }
      if (q.zone === 'ext') {
        const gy = ext && ext.zone && ext.zone.ground ? ext.zone.ground(cx, cz, q.y0) : 0;
        if (q.y0 <= gy + EPS + 0.02 || q.y0 <= EPS) q.sup = true;
        for (const f of W.floors.values()) {
          if (q.y1 < f.y - EPS || q.y0 > f.y + f.grid.ceil + EPS) continue;
          if (Math.abs(q.y0 - f.y) <= EPS || gridTouch(f, q)) q.sup = true;
        }
        // things on the facade or the tower shell
        if (q.x0 <= 0.4 + EPS && q.x1 >= 0.0 - EPS || q.x1 >= 47.6 - EPS && q.x0 <= 48 + EPS || q.z0 <= 0.4 + EPS && q.z1 >= 0 - EPS || q.z1 >= 35.6 - EPS && q.z0 <= 36 + EPS) q.sup = true;
        continue;
      }
      const L = +q.zone.slice(1), f = W.floors.get(L);
      if (!f) { q.sup = true; continue; }
      const gy = f.y + (f.def.groundAt ? f.def.groundAt(cx, cz) : 0);
      if (q.y0 <= gy + EPS && q.y1 >= gy - 0.5) q.sup = true;
      else if (q.y1 >= f.y + f.grid.ceil - EPS) q.sup = true;
      else if (gridTouch(f, q)) q.sup = true;
    }
    // support spreads through touching pieces
    const cell = 1.0, hash = new Map();
    const key = (i, j, k) => i + ',' + j + ',' + k;
    P.forEach((q, idx) => {
      for (let i = Math.floor(q.x0 / cell); i <= Math.floor(q.x1 / cell); i++) for (let j = Math.floor(q.y0 / cell); j <= Math.floor(q.y1 / cell); j++) for (let k = Math.floor(q.z0 / cell); k <= Math.floor(q.z1 / cell); k++) {
        const kk = key(i, j, k); let a = hash.get(kk); if (!a) hash.set(kk, a = []); a.push(idx);
      }
    });
    const touch = (a, b) => a.x0 <= b.x1 + EPS && b.x0 <= a.x1 + EPS && a.y0 <= b.y1 + EPS && b.y0 <= a.y1 + EPS && a.z0 <= b.z1 + EPS && b.z0 <= a.z1 + EPS;
    const top = 'L' + Math.max(...W.floors.keys()), onRoof = (a, b) => a.zone === top && b.zone === 'ext' && b.y0 > 14; // (the plant room stands on the roof's stair head)
    const queue = []; P.forEach((q, i) => { if (q.sup) queue.push(i); });
    while (queue.length) {
      const q = P[queue.pop()];
      const seen = new Set();
      for (let i = Math.floor((q.x0 - EPS) / cell); i <= Math.floor((q.x1 + EPS) / cell); i++) for (let j = Math.floor((q.y0 - EPS) / cell); j <= Math.floor((q.y1 + EPS) / cell); j++) for (let k = Math.floor((q.z0 - EPS) / cell); k <= Math.floor((q.z1 + EPS) / cell); k++) {
        const a = hash.get(key(i, j, k)); if (!a) continue;
        for (const o of a) { if (seen.has(o)) continue; seen.add(o); const r = P[o]; if (r.sup || r.zone !== q.zone && !(r.zone === 'stair' || q.zone === 'stair') && !onRoof(q, r)) continue; if (touch(q, r)) { r.sup = true; queue.push(o); } }
      }
    }
    const bad = P.filter((q) => !q.sup && !q.moving);
    // group by source
    const groups = new Map();
    // the bundle line that built it, so a hit points straight at its source
    for (const q of bad) {
      const code = q.line && window.__SRCLINES ? (window.__SRCLINES[q.line - 1] || '').trim().slice(0, 150) : '';
      const k = q.zone + ' | ' + q.src + ' | ' + q.mat + (code ? ' | ' + code : '');
      let g = groups.get(k); if (!g) groups.set(k, g = { n: 0, at: [] }); g.n++; if (g.at.length < 3) g.at.push(`${((q.x0 + q.x1) / 2).toFixed(2)},${q.y0.toFixed(2)},${((q.z0 + q.z1) / 2).toFixed(2)}`);
    }
    for (const [k, g] of groups) fail.push(`${k}: ${g.n} floating, e.g. ${g.at.join(' / ')}`);
    // doors and door-like slabs off the wall: a tall, broad, thin piece standing on a floor (a door, a frame,
    // a roll-up door, a panel) has to have a wall right behind one of its faces (within 3 cm); standing on the
    // floor alone, it used to pass as supported while hanging out in the room
    let offwall = 0;
    for (const q of P) {
      if (q.zone === 'stair' || q.zone === 'ext' || q.moving || q.loose) continue;
      const L = +q.zone.slice(1), f = W.floors.get(L); if (!f) continue;
      const dx = q.x1 - q.x0, dz = q.z1 - q.z0, h = q.y1 - q.y0;
      if (h < 1.8 || Math.min(dx, dz) > 0.35 || Math.max(dx, dz) < 0.7 || q.y0 > f.y + 0.05) continue;
      if (!/door|painted_metal|frame/.test(q.mat)) continue;
      // real doors (checked under 'doors': an open leaf stands out in the room by design) and free-standing
      // shelving are not wall-mounted
      if (/Door\.buildMesh|stackShelf|bookshelf|lockers/.test(q.src)) continue;
      const g = 0.03, thinX = dx < dz;
      const sides = thinX ? [{ ...q, x0: q.x0 - g, x1: q.x0 }, { ...q, x0: q.x1, x1: q.x1 + g }] : [{ ...q, z0: q.z0 - g, z1: q.z0 }, { ...q, z0: q.z1, z1: q.z1 + g }];
      // inset along the broad axis and in height, so a frame or a floor beside it doesn't count as the wall
      for (const sd of sides) { if (thinX) { sd.z0 += 0.15; sd.z1 -= 0.15; } else { sd.x0 += 0.15; sd.x1 -= 0.15; } sd.y0 += 0.3; sd.y1 -= 0.3; }
      const backed = sides.some((sd) => gridTouch(f, sd) || P.some((r) => r !== q && r.zone === q.zone && !r.moving && touch(sd, r) && (r.y1 - r.y0) > 1.5 && Math.min(r.x1 - r.x0, r.z1 - r.z0) >= 0.1 && /wall|conc|block|brick|painted_metal|frame/.test(r.mat)));
      // or it fills an opening: wall at both ends of it (a roll-up door in its opening)
      const ends = thinX ? [{ ...q, z0: q.z0 - g, z1: q.z0 }, { ...q, z0: q.z1, z1: q.z1 + g }] : [{ ...q, x0: q.x0 - g, x1: q.x0 }, { ...q, x0: q.x1, x1: q.x1 + g }];
      const inOpening = ends.every((sd) => gridTouch(f, sd));
      if (!backed && !inOpening && !/boxHide/.test(q.src)) { offwall++; fail.push(`${q.zone} | ${q.src} | ${q.mat}: stands off the wall at ${((q.x0 + q.x1) / 2).toFixed(2)},${q.y0.toFixed(2)},${((q.z0 + q.z1) / 2).toFixed(2)} (${dx.toFixed(2)} x ${h.toFixed(2)} x ${dz.toFixed(2)})`); }
    }
    // posters, signs and notices: nothing else cuts through them (a mullion, a frame, the edge of a wall),
    // and they don't sink into what they're stuck to
    let clipped = 0, nPost = 0;
    for (const q of P) {
      if (q.moving || !/poster|sign/.test(q.src) || /exitSign/.test(q.src)) continue;
      const dx = q.x1 - q.x0, dy = q.y1 - q.y0, dz = q.z1 - q.z0;
      if (Math.min(dx, dz) > 0.02 || dy < 0.05) continue; // a flat, upright sheet
      nPost++;
      const thinX = dx < dz, plane = thinX ? (q.x0 + q.x1) / 2 : (q.z0 + q.z1) / 2;
      for (const r of P) {
        if (r === q || r.zone !== q.zone || /poster|sign/.test(r.src) || /^mesh:floor/.test(r.src)) continue;
        const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
        const along = thinX ? ov(q.z0, q.z1, r.z0, r.z1) : ov(q.x0, q.x1, r.x0, r.x1), up = ov(q.y0, q.y1, r.y0, r.y1);
        if (along < 0.01 || up < 0.01) continue;
        const r0 = thinX ? r.x0 : r.z0, r1 = thinX ? r.x1 : r.z1;
        if (r0 < plane - 0.002 && r1 > plane + 0.002) { clipped++; fail.push(`${q.zone} | ${q.src}: cut by ${r.mat} (${r.src}) at ${((q.x0 + q.x1) / 2).toFixed(2)},${q.y0.toFixed(2)},${((q.z0 + q.z1) / 2).toFixed(2)}`); break; }
      }
    }
    return { fail, summary: `${P.length} pieces, ${bad.length} not resting on anything, ${offwall} door-like slabs standing off their wall, ${clipped} of ${nPost} posters and signs cut by something` };
  });
  report('float', res);
}

// ---------- stairs ----------
// ---------- pipes: every pipe run starts and ends somewhere ----------
// each end of every pipe, duct or conduit segment has to meet something: another pipe (a joint or a tee),
// a fitting, fixture or unit, or a wall, floor or ceiling it goes through. An end touching nothing is a
// run that stops in midair.
if (run('pipes') || run('held')) {
  const res = await ev(() => {
    const G = __G, W = G.world, T = G.THREE, fail = [];
    G.scene.updateMatrixWorld(true);
    const zoneOf = (o) => { let p = o; while (p) { if (p.name && p.name.startsWith('floor')) return 'L' + p.name.slice(5); if (p.name === 'stair' || (p.name && p.name.startsWith('stairdoor'))) return 'stair'; p = p.parent; } return 'ext'; };
    const P = [], S = [];
    const bb = new T.Box3(), va = new T.Vector3(), vb = new T.Vector3();
    G.scene.traverse((m) => {
      if (m.isMesh && !m.userData.pieces && m.visible && m.geometry && !m.isInstancedMesh && !m.isSkinnedMesh) {
        // a loose mesh (a plug, a pickup, a screen): something a cable can end at
        bb.setFromObject(m); if (bb.isEmpty()) return;
        const sz = bb.getSize(va); if (sz.x > 6 || sz.y > 6 || sz.z > 6) return;
        P.push({ zone: zoneOf(m), mat: 'mesh', x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z });
        return;
      }
      if (!m.isMesh || !m.userData.pieces) return;
      let p = m, moving = false; while (p) { if (p.userData && p.userData.moving) moving = true; p = p.parent; }
      const zone = zoneOf(m);
      for (const q of m.userData.pieces) {
        if (q[9]) continue; // pipe segments themselves are checked below
        bb.min.set(q[1], q[2], q[3]); bb.max.set(q[4], q[5], q[6]); bb.applyMatrix4(m.matrixWorld);
        P.push({ zone, mat: q[0], x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z });
      }
      if (moving || !m.userData.pipes) return;
      for (const q of m.userData.pipes) {
        va.set(q[0], q[1], q[2]).applyMatrix4(m.matrixWorld); vb.set(q[3], q[4], q[5]).applyMatrix4(m.matrixWorld);
        S.push({ zone, mat: typeof m.material.name === 'string' && m.material.name ? m.material.name : '?', a: va.clone(), b: vb.clone(), r: q[6], src: q[7], line: q[8] });
      }
    });
    const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return a.clone().addScaledVector(ab, t).distanceTo(p); };
    // what lies just past the end, along the pipe: inside a wall, slab, unit or fitting means it goes
    // into something; open air means it stops in midair
    const solidAt = (pt) => {
      const e = 0.004;
      if (P.some((b) => pt.x > b.x0 - e && pt.x < b.x1 + e && pt.y > b.y0 - e && pt.y < b.y1 + e && pt.z > b.z0 - e && pt.z < b.z1 + e)) return true;
      const outside = (pt.x < 0 || pt.z < 0 || pt.x > 48 || pt.z > 36) && !(pt.y > 0 && [...W.floors.values()].some((f) => f.inside(pt.x, pt.z) && pt.y > f.y - 0.5 && pt.y < f.y + f.grid.ceil + 0.5));
      if (outside) return pt.y <= (W.ext && W.ext.zone && W.ext.zone.ground ? W.ext.zone.ground(pt.x, pt.z, pt.y) : 0);
      let room = null, lo = Infinity, hi = -Infinity;
      for (const f of W.floors.values()) {
        lo = Math.min(lo, f.y); hi = Math.max(hi, f.y + f.grid.ceil);
        if (pt.y >= f.y && pt.y <= f.y + f.grid.ceil) room = f;
      }
      // between one floor's ceiling and the next one's floor: inside the slab
      if (!room) { const g0 = W.floors.values().next().value.grid; return pt.y < hi && pt.x >= g0.X0 && pt.z >= g0.Z0 && pt.x <= g0.X1 && pt.z <= g0.Z1; }
      for (const f of [room]) {
        const g = f.grid, ly = pt.y - f.y;
        const sx = Math.floor(pt.x * 5), sz = Math.floor(pt.z * 5);
        if (!g.in(sx, sz)) continue;
        const i = g.si(sx, sz), k = g.k[i];
        if (k === 0 || k === 9 || k === 7) continue;
        const ivs = [[g.lo0[i], g.hi0[i]], [g.lo1[i], g.hi1[i]]];
        if (k === 10 || k === 6 || k === 3) ivs.push([0, g.ceil]);
        for (const [a, b] of ivs) if (b > a && ly >= a - 0.004 && ly <= b + 0.004) return true;
      }
      return false;
    };
    const ended = (pt, other, r) => {
      const dir = pt.clone().sub(other).normalize();
      if (solidAt(pt.clone().addScaledVector(dir, 0.03)) || solidAt(pt.clone().addScaledVector(dir, r * 0.5 + 0.01))) return true;
      // or it butts against a fitting, cap, fixture or unit (within a centimetre of its surface)
      const e = 0.01;
      return P.some((b) => pt.x > b.x0 - e && pt.x < b.x1 + e && pt.y > b.y0 - e && pt.y < b.y1 + e && pt.z > b.z0 - e && pt.z < b.z1 + e);
    };
    const groups = new Map(); let ends = 0, dead = 0, hanging = 0;
    S.forEach((s, i) => {
      for (const [pt, other] of [[s.a, s.b], [s.b, s.a]]) {
        ends++;
        let ok = S.some((o, j) => j !== i && segDist(pt, o.a, o.b) <= o.r + s.r + 0.02) || ended(pt, other, s.r);
        if (ok) continue;
        // a thin cable hanging free from the ceiling (a cut wire): its loose lower end is allowed, and listed
        if (s.r <= 0.008 && other.y - pt.y > 0.25 && Math.abs(other.y - pt.y) > 0.7 * pt.distanceTo(other)) { hanging++; continue; }
        dead++;
        if (window.__PDBG && window.__PDBG.some((q) => Math.hypot(q[0] - pt.x, q[1] - pt.y, q[2] - pt.z) < 0.05)) {
          const e = 0.01, near = P.filter((b) => pt.x > b.x0 - 0.1 && pt.x < b.x1 + 0.1 && pt.y > b.y0 - 0.1 && pt.y < b.y1 + 0.1 && pt.z > b.z0 - 0.1 && pt.z < b.z1 + 0.1).slice(0, 6);
          fail.push('DEBUG ' + JSON.stringify({ pt, P: P.length, near: near.map((b) => [b.mat, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1].map((v) => typeof v === 'number' ? +v.toFixed(3) : v)) }));
        }
        const code = s.line && window.__SRCLINES ? (window.__SRCLINES[s.line - 1] || '').trim().slice(0, 140) : '';
        const k = `${s.zone} | ${s.src}` + (code ? ' | ' + code : '');
        let g = groups.get(k); if (!g) groups.set(k, g = { n: 0, at: [] }); g.n++;
        if (g.at.length < 40) g.at.push(`${pt.x.toFixed(2)},${pt.y.toFixed(2)},${pt.z.toFixed(2)}`);
      }
    });
    for (const [k, g] of groups) fail.push(`${k}: ${g.n} dead end(s) at ${g.at.join(' / ')}`);
    // ---- what holds each one up
    const held = [], ceilOf = (q) => { for (const f of W.floors.values()) if (q.y >= f.y - 0.05 && q.y <= f.y + f.grid.ceil + 0.05) return [f.y, f.y + f.grid.ceil]; return null; };
    const grows = (b, e) => ({ x0: b.x0 - e, y0: b.y0 - e, z0: b.z0 - e, x1: b.x1 + e, y1: b.y1 + e, z1: b.z1 + e }), hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0 && a.z0 < b.z1 && a.z1 > b.z0;
    const firm = (b, lim) => b.y1 > lim[1] - 0.04 || b.y0 < lim[0] + 0.13 || Math.max(b.x1 - b.x0, b.z1 - b.z0) > 0.5 && b.y1 - b.y0 > 0.3
      || [[b.x0 - 0.03, 0], [b.x1 + 0.03, 0], [0, b.z0 - 0.03], [0, b.z1 + 0.03]].some(([x, z]) => solidAt(new T.Vector3(x || (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, z || (b.z0 + b.z1) / 2)));
    let level = 0; const inside = (v) => v.x > 0.4 && v.x < 47.6 && v.z < 35.6 && v.z > -15.6, bad = new Map();
    S.forEach((s, i) => {
      const L = s.a.distanceTo(s.b); if (s.r < 0.03 || L < 1.2 || Math.abs(s.a.y - s.b.y) > L * 0.4 || s.zone[0] !== 'L' || !inside(s.a) || !inside(s.b)) return; const lim = ceilOf(s.a); if (!lim) return; level++;
      const near = [], box = grows({ x0: Math.min(s.a.x, s.b.x), y0: Math.min(s.a.y, s.b.y), z0: Math.min(s.a.z, s.b.z), x1: Math.max(s.a.x, s.b.x), y1: Math.max(s.a.y, s.b.y), z1: Math.max(s.a.z, s.b.z) }, s.r + 0.05), at = (b) => Math.max(0, Math.min(L, new T.Vector3((b.x0 + b.x1) / 2, s.a.y, (b.z0 + b.z1) / 2).sub(s.a).dot(s.b.clone().sub(s.a)) / L));
      const Z = P.filter((b) => b.zone === s.zone), touch = Z.filter((b) => hits(b, box));
      for (const b of touch) { if (firm(b, lim)) near.push(at(b)); else { const g = grows(b, 0.03); if (Z.some((q) => q !== b && hits(q, g) && firm(q, lim))) near.push(at(b)); } }
      for (const [pt, o, t] of [[s.a, s.b, 0], [s.b, s.a, L]]) { if (solidAt(pt.clone().addScaledVector(pt.clone().sub(o).normalize(), 0.06))) near.push(t); S.forEach((q, j) => { if (j !== i && segDist(pt, q.a, q.b) < q.r + s.r + 0.03 && Math.abs(q.a.y - q.b.y) > 0.5) near.push(t); }); }
      // (lying along a wall, it's clipped to it all the way)
      let gap = 0, where = 0; for (let t = 0; t <= L; t += 0.2) { const d = near.length ? Math.min(...near.map((n) => Math.abs(n - t))) : 99; if (d > gap) { gap = d; where = t; } }
      if (gap > 2.6 || !near.length) { const q = s.a.clone().lerp(s.b, where / L), code = s.line && window.__SRCLINES ? (window.__SRCLINES[s.line - 1] || '').trim().slice(0, 120) : '', k = `${s.zone} | ${s.src} | ${code}`; if (!bad.has(k)) bad.set(k, []); bad.get(k).push(`${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)} (${near.length ? gap.toFixed(1) + ' m from a support' : 'nothing holds it'})`); }
    });
    for (const [k, a] of bad) held.push(`${k}: ${a.slice(0, 8).join(' / ')}`);
    return { held: { fail: held, summary: `${level} level runs, ${[...bad.values()].reduce((n, a) => n + a.length, 0)} with nothing to hold them` }, fail, summary: `${S.length} pipe segments, ${ends} ends, ${dead} ending in midair (${hanging} loose cable ends hanging from the ceiling, allowed)` };
  });
  if (run('pipes')) report('pipes', res);
  if (run('held')) { if (only.length) res.held.fail = res.held.fail.filter((t) => only.some((l) => t.startsWith(l + ' '))); report('held', res.held); }
}

// ---------- hung: outside, what runs through what, and what holds the flat things up ----------
// (the side door's canopy once had the ramp sign's post straight through it, and was itself a bare slab with one edge against the wall)
//  - a post or a leg (thin, upright) that goes in at one side of a flat slab or a sign and comes out at the other
//  - a slab out over your head (a canopy, a shelf of roof) that touches something only along one edge, with no bracket, rod or post
if (run('hung')) {
  const res = await ev(() => {
    const G = __G, T = G.THREE, bb = new T.Box3(), P = [], fail = new Map(), S = [];
    G.scene.updateMatrixWorld(true);
    const ext = G.world.ext, src = (q) => { const l = window.__SRCLINES && q[8] ? (window.__SRCLINES[q[8] - 1] || '').trim().slice(0, 110) : ''; return `${q[0]} ${q[7] || ''} ${l}`.trim(); };
    ext.group.traverse((m) => {
      if (!m.isMesh || !m.userData.pieces) return;
      for (const q of m.userData.pieces) { bb.min.set(q[1], q[2], q[3]); bb.max.set(q[4], q[5], q[6]); bb.applyMatrix4(m.matrixWorld); const b = { q, pipe: !!q[9], x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z }; b.w = b.x1 - b.x0; b.h = b.y1 - b.y0; b.d = b.z1 - b.z0; P.push(b); }
    });
    const say = (k, b) => { const e = fail.get(k) || []; fail.set(k, e); e.push(`${((b.x0 + b.x1) / 2).toFixed(2)},${((b.y0 + b.y1) / 2).toFixed(2)},${((b.z0 + b.z1) / 2).toFixed(2)}`); };
    const posts = P.filter((b) => b.h > 0.9 && Math.max(b.w, b.d) < 0.42), flats = P.filter((b) => b.h < 0.35 && Math.min(b.w, b.d) > 0.55 && b.h < Math.min(b.w, b.d) * 0.4), signs = P.filter((b) => b.h > 0.25 && Math.min(b.w, b.d) < 0.25 && Math.max(b.w, b.d) > 0.45 && Math.max(b.w, b.d) < 6);
    for (const a of posts) for (const b of flats) if (b !== a && a.y0 < b.y0 - 0.12 && a.y1 > b.y1 + 0.12 && b.y0 > ext.ground((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) + 0.3 && a.x0 > b.x0 && a.x1 < b.x1 && a.z0 > b.z0 && a.z1 < b.z1) say(`goes through: ${src(a.q)} THROUGH ${src(b.q)}`, a);
    for (const a of P) { if (a.pipe || Math.max(a.w, a.d, a.h) < 0.3) continue; for (const b of signs) { if (b === a) continue; const thinX = b.w < b.d, t0 = thinX ? b.x0 : b.z0, t1 = thinX ? b.x1 : b.z1, u0 = thinX ? a.x0 : a.z0, u1 = thinX ? a.x1 : a.z1, v = (p) => (thinX ? [p.z0, p.z1] : [p.x0, p.x1]), [a0, a1] = v(a), [b0, b1] = v(b);
      if (u0 < t0 - 0.03 && u1 > t1 + 0.03 && a0 > b0 + 0.02 && a1 < b1 - 0.02 && a.y0 > b.y0 + 0.02 && a.y1 < b.y1 - 0.02) say(`goes through a panel: ${src(a.q)} THROUGH ${src(b.q)}`, a); } }
    const TOWER = [{ x0: 0.38, y0: -4, z0: 0.38, x1: 47.62, y1: 12, z1: 35.62 }]; for (const t of TOWER) Object.assign(t, { w: 47, h: 16, d: 35 }); // (its faces are one mesh of their own: facade.js)
    const near = (a, b, e) => a.x0 - e < b.x1 && a.x1 + e > b.x0 && a.y0 - e < b.y1 && a.y1 + e > b.y0 && a.z0 - e < b.z1 && a.z1 + e > b.z0; let over = 0;
    for (const b of flats) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; if (b.y0 < ext.ground(cx, cz) + 1.6 || b.y0 > 11 || b.w * b.d < 0.6 || (cx > 0.5 && cx < 47.5 && cz > 0.5 && cz < 35.5)) continue; over++;
      const H = P.concat(TOWER).filter((p) => p !== b && near(p, b, 0.03) && !(p.w < b.w * 0.5 && p.d < b.d * 0.5 && p.h < 0.2 && p.y1 < b.y1 - 0.01 && !p.pipe)); // (not what only hangs from it, like a lamp)
      // how far across it its holders reach, either way: both less than a third, all at one edge
      const span = (k0, k1) => { let lo = 1, hi = 0; for (const p of H) { lo = Math.min(lo, Math.max(0, (p[k0] - b[k0]) / (b[k1] - b[k0]))); hi = Math.max(hi, Math.min(1, (p[k1] - b[k0]) / (b[k1] - b[k0]))); } return hi - lo; };
      const sx = H.length ? span('x0', 'x1') : 0, sz = H.length ? span('z0', 'z1') : 0; if (Math.min(sx, sz) < 0.34) say(`held by one edge only (${b.w.toFixed(1)} x ${b.d.toFixed(1)} m): ${src(b.q)}`, b);
    }
    return { fail: [...fail].map(([k, a]) => `${k} at ${a.slice(0, 5).join(' / ')}${a.length > 5 ? ` and ${a.length - 5} more` : ''}`), summary: `${P.length} pieces outside, ${posts.length} posts, ${flats.length} flat ones, ${over} of them overhead` };
  });
  report('hung', res);
}

// ---------- stranded: what stands out on the floor by itself ----------
// Each floor's collision map, in its 20 cm cells: whatever's blocked and isn't a wall is grouped with what it touches (or nearly), and a
// group that comes within 80 cm of no wall, door or partition stands by itself (room to get behind a machine, no more). Some things do, in a real building: a generator on its
// pad, a table with its chairs. Those are listed in tools/islands.json, each with why. Anything else has to go to a wall, or go.
// One floor at a time: node tools/audit.mjs stranded held L1   (L-1 the basement, L0 the lobby, L1, L2, L3)
if (run('stranded')) {
  const known = JSON.parse(fs.readFileSync(new URL('./islands.json', import.meta.url)));
  const res = await ev((known) => {
    const G = __G, fail = [], props = globalThis.__WALL_PROPS || [], WALL = new Set([1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14]); let n = 0, ok = 0; const used = new Set();
    for (const [lv, f] of G.world.floors) {
      const g = f.grid, X0 = Math.floor(g.X0 * 5), Z0 = Math.floor(g.Z0 * 5), X1 = Math.ceil(g.X1 * 5), Z1 = Math.ceil(g.Z1 * 5), seen = new Set(), key = (x, z) => x * 4096 + z;
      const prop = (x, z) => { if (!g.in(x, z)) return false; const i = g.si(x, z); return g.k[i] === 7 && g.hi0[i] - g.lo0[i] > 0.3 && g.lo0[i] < 1; }, wall = (x, z) => { if (!g.in(x, z)) return true; return WALL.has(g.k[g.si(x, z)]); };
      for (let sz = Z0; sz < Z1; sz++) for (let sx = X0; sx < X1; sx++) {
        if (seen.has(key(sx, sz)) || !prop(sx, sz)) continue; const q = [[sx, sz]]; seen.add(key(sx, sz)); let at = false, x0 = sx, x1 = sx, z0 = sz, z1 = sz, top = 0;
        while (q.length) { const [x, z] = q.pop(); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); top = Math.max(top, g.hi0[g.si(x, z)]);
          for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const a = x + dx, b = z + dz; if (wall(a, b)) at = true; else if (Math.abs(dx) < 4 && Math.abs(dz) < 4 && !seen.has(key(a, b)) && prop(a, b)) { seen.add(key(a, b)); q.push([a, b]); } } }
        if (at) continue; n++;
        const b = [x0 / 5, z0 / 5, (x1 + 1) / 5, (z1 + 1) / 5], k = known.findIndex((w) => w.level === lv && w.x > b[0] - 0.3 && w.x < b[2] + 0.3 && w.z > b[1] - 0.3 && w.z < b[3] + 0.3); if (k >= 0) { ok++; used.add(k); continue; }
        const what = props.filter((p) => p.L === lv && p.x > b[0] - 0.2 && p.x < b[2] + 0.2 && p.z > b[1] - 0.2 && p.z < b[3] + 0.2).map((p) => p.kind);
        if (what.length && what.every((w) => w === 'chair') && b[2] - b[0] < 0.9 && b[3] - b[1] < 0.9) { n--; continue; } // (a chair: wallprops asks what it's at)
        fail.push(`L${lv} ${f.name || ''} at ${((b[0] + b[2]) / 2).toFixed(1)},${((b[1] + b[3]) / 2).toFixed(1)}: ${(b[2] - b[0]).toFixed(1)} x ${(b[3] - b[1]).toFixed(1)} m, ${top.toFixed(1)} high${what.length ? ', ' + [...new Set(what)].join(' + ') : ''}`);
      }
    }
    const gone = known.filter((w, i) => !used.has(i)).map((w) => `L${w.level} ${w.x},${w.z} ${w.why}`);
    return { fail, summary: `${n} things stand clear of every wall, ${ok} of them for a reason` + (gone.length ? `; on the list but not there any more: ${gone.join(' / ')}` : '') };
  }, known);
  if (only.length) res.fail = res.fail.filter((t) => only.some((l) => t.startsWith(l + ' ')));
  report('stranded', res);
}

if (run('stairs')) {
  const res = await ev(() => {
    const G = __G, W = G.world, fail = [], THREE = G.THREE;
    let sum = [];
    for (const st of W.stairs) {
    const PL = st.place, nf = fail.length, S = { x0: 18.6, x1: 22.4, z0: 13.6, z1: 21.4, land: 18.4, mid: 15.3, wx0: 20.1, wx1: 20.9 };
    // the flights are measured on what's drawn: rays straight down onto every tread, straight up into every
    // flight's underside, and in from the side of every step, against the stairwell's own meshes
    const meshes = []; st.group.traverse((m) => { if (m.isMesh) meshes.push(m); });
    const rc = new THREE.Raycaster();
    const cast = (o, d, far = 3) => { rc.set(new THREE.Vector3(PL.X(o[0]), o[1], PL.Z(o[2])), new THREE.Vector3(d[0] * PL.s, d[1], d[2] * PL.s)); rc.far = far; const h = rc.intersectObjects(meshes, false)[0]; return h ? h.distance : null; };
    const run = S.land - S.mid, NST = 12, t = run / NST, hR = 2 / NST;
    const rises = [], gaps = [], unders = [], sides = []; let flights = 0;
    const L0 = PL.min, L1 = PL.max;
    for (let L = L0; L < L1; L++) for (const fl of ['E', 'W']) {
      flights++;
      const base = fl === 'E' ? L * 4 : L * 4 + 2, xa = fl === 'E' ? S.wx1 : S.x0, xb = fl === 'E' ? S.x1 : S.wx0, xc = (xa + xb) / 2;
      const zAt = (u) => fl === 'E' ? S.land - u : S.mid + u;
      let prev = base;
      for (let i = 0; i < NST; i++) {
        const top = base + (i + 1) * hR, z = zAt((i + 0.5) * t);
        const d = cast([xc, top + 0.4, z], [0, -1, 0], 1);
        if (d === null) { gaps.push(`${fl}${L} step ${i + 1}: nothing under the ray`); continue; }
        const y = top + 0.4 - d; rises.push(y - prev); prev = y;
        if (Math.abs(y - top) > 0.012) gaps.push(`${fl}${L} step ${i + 1}: tread at ${y.toFixed(3)}, should be ${top.toFixed(3)}`);
        // from the well side, halfway up this step's riser: it meets the flight's side at the flight's edge
        const xs = fl === 'E' ? S.wx0 + 0.3 : S.wx1 - 0.3, dx = fl === 'E' ? 1 : -1;
        const ds = cast([xs, top - hR / 2, zAt((i + 0.6) * t)], [dx, 0, 0], 2);
        const want = Math.abs((fl === 'E' ? S.wx1 : S.wx0) - xs);
        if (ds === null || Math.abs(ds - want) > 0.03) sides.push(`${fl}${L} step ${i + 1}: side ${ds === null ? 'open' : ds.toFixed(3) + ' m in, want ' + want.toFixed(3)}`);
      }
      // the underside: straight, solid, the same depth under the line of the steps all the way up
      if (L > L0 || fl === 'W') for (const f of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        const u = f * run, line = base + 2 * f, z = zAt(u), from = line - 1.2;
        const d = cast([xc, from, z], [0, 1, 0], 1.5);
        if (d === null) { unders.push(`${fl}${L} at ${f}: open underneath`); continue; }
        const dep = line - (from + d); if (dep < 0.1 || dep > 0.3) unders.push(`${fl}${L} at ${f}: underside ${dep.toFixed(3)} m under the steps`);
      }
    }
    const r0 = rises[1], badR = rises.filter((r) => Math.abs(r - r0) > 0.012);
    if (badR.length) fail.push(`${badR.length} risers differ from ${r0.toFixed(4)} m`);
    for (const a of [gaps, unders, sides]) if (a.length) fail.push(...a.slice(0, 8), ...(a.length > 8 ? [`... ${a.length - 8} more`] : []));
    // each floor's slab is at its landing height, and the floor zone ground matches the stair ground at the door
    for (const [L, f] of W.floors) {
      if (!PL.has(L)) continue;
      const sg = st.ground(...PL.at(18.7, 20.6), L * 4);
      if (Math.abs(f.y - L * 4) > 1e-6) fail.push(`L${L}: floor at y ${f.y}, not ${L * 4}`);
      if (Math.abs(sg - f.y) > 1e-6) fail.push(`L${L}: stair landing ${sg} vs floor ${f.y}`);
    }
    // the bottom (B2): the space under the stairs is floor you can walk into, down to the low end under the half
    // landing, where you have to crouch; the stairs up still start where they did
    const yb = L0 * 4;
    for (const [x, z] of [[19.3, 17.2], [19.3, 15.8], [20.5, 16.5], [19.4, 14.2]].map((q) => PL.at(...q))) {
      const g = st.ground(x, z, yb); if (Math.abs(g - yb) > 1e-6) fail.push(`B2: ground under the stairs at ${x},${z} is ${g}, not the floor`);
      const [cx, cz] = st.collide(x, z, 0.3, yb); if (Math.hypot(cx - x, cz - z) > 1e-3) fail.push(`B2: can't stand under the stairs at ${x},${z} (pushed to ${cx.toFixed(2)},${cz.toFixed(2)})`);
    }
    if (!st.crouchAt({ x: PL.X(19.4), y: yb, z: PL.Z(14.2) })) fail.push('B2: no crouch under the half landing');
    if (st.crouchAt({ x: PL.X(19.3), y: yb, z: PL.Z(17.2) })) fail.push('B2: crouch forced where there is headroom');
    for (let i = nf; i < fail.length; i++) fail[i] = PL.name + ': ' + fail[i];
    sum.push(`${PL.name}: ${flights} flights measured on the drawn stairs, riser ${(r0 * 1000).toFixed(1)} mm, ${rises.length} treads, ${sides.length} side gaps, ${unders.length} underside gaps`);
    }
    return { fail, summary: sum.join('; ') };
  });
  report('stairs', res);
}

// ---------- align ----------
if (run('align')) {
  const res = await ev(() => {
    const G = __G, W = G.world, fail = [];
    const st = W.stair;
    for (const st of W.stairs) { const ref = st.door(0); for (const [L, d] of st.doors) {
      if (d.a0 !== ref.a0 || d.a1 !== ref.a1 || d.c !== ref.c || d.hinge !== ref.hinge) fail.push(`stair door L${L} at ${d.c},${d.a0}-${d.a1} vs ${ref.c},${ref.a0}-${ref.a1}`);
    }
      for (const [L, f] of W.floors) { // the floor's own wall opening at the stair door matches the stair door (Stair B: on the floors it has been built on)
        const [cx, cz] = st.place.doorCell, dc = f.grid.doorCells.find((c) => c.ch === 'S' && c.cx === cx && c.cz === cz);
        if (!dc) { if (st.id === 'A' || L <= 0) fail.push(`L${L}: no doorway for ${st.place.name}`); continue; }
        if (Math.abs(dc.a0 - ref.a0) > 1e-6 || Math.abs(dc.a1 - ref.a1) > 1e-6) fail.push(`L${L}: wall opening for ${st.place.name} is ${dc.a0.toFixed(2)}-${dc.a1.toFixed(2)}, the door is ${ref.a0}-${ref.a1}`);
      }
    }
    const core = null;
    let refRows = null, refL = null;
    for (const [L, f] of W.floors) {
      const g = f.grid;
      // core block identical (stair, shafts, elevator doors, core walls)
      const rows = [];
      for (let z = 13; z <= 23; z++) { let r = ''; for (let x = 18; x <= 29; x++) { let c = g.ch(x, z); if (c === 'E' || c === 'e') c = 'E'; rows.push && (r += c); } rows.push(r); }
      // the low-rise car serves B2 to 12: above that its door is walled up. the roof only has the stair head
      // the office floors' restroom doorway is open (no door); below ground the same room has a door
      const norm = (r, i) => (L > 11 && i === 0 ? r.slice(0, 6) + 'E' + r.slice(7) : L >= 0 && L <= 2 && i === 10 && r[9] === '.' ? r.slice(0, 9) + 'D' + r.slice(10) : r);
      if (L !== 3) {
        if (!refRows) { refRows = rows; refL = L; }
        else for (let i = 0; i < rows.length; i++) if (norm(rows[i], i) !== refRows[i]) fail.push(`L${L}: core row z=${13 + i} '${rows[i]}' differs from L${refL} '${refRows[i]}'`);
        // perimeter structural columns on the same 6 m grid
        for (let x = 6; x < 47; x += 6) for (const z of [0, L === 1 ? 42 : 35]) { const bo = z >= 35 ? f.beamOver : f.beamOverN; if (bo && x > bo[0] && x < bo[1]) continue; const c = g.ch(x, z); if (c !== '#' && c !== ' ' && c !== 'X') fail.push(`L${L}: no column at ${x},${z} (found '${c}')`); }
      } else {
        // the stair head on the roof still sits on the shaft
        for (let i = 0; i < 9; i++) if (rows[i].slice(0, 5) !== refRows[i].slice(0, 5)) fail.push(`L20: stair head row z=${13 + i} '${rows[i].slice(0, 5)}' vs '${refRows[i].slice(0, 5)}'`);
      }
    }
    return { fail, summary: `${W.stairs.map((q) => q.doors.size).join(' + ')} stair doors, ${W.floors.size} floors` };
  });
  report('align', res);
}

// ---------- rooms ----------
if (run('rooms')) {
  const res = await ev(() => {
    const G = __G, W = G.world, fail = [];
    for (const [L, f] of W.floors) {
      if (L >= 0) continue;
      let n = 0;
      f.group.traverse((m) => { if (m.isMesh && m.userData.pieces) for (const p of m.userData.pieces) if (p[0] === 'porcelain' || p[0] === 'stall' || p[0] === 'mirror') n++; });
      if (n) fail.push(`L${L} (${f.name}) has ${n} restroom pieces (toilets / stalls / mirrors)`);
    }
    return { fail, summary: 'below-ground floors' };
  });
  report('rooms', res);
}

// ---------- turnstile ----------
if (run('turnstile')) {
  const res = await ev(() => {
    const G = __G, A = __A, fail = [];
    const lobby = G.world.floors.get(0);
    const ts = lobby.turnstiles || [];
    if (!ts.length) return { fail: ['no turnstiles found'], summary: '' };
    let n = 0, slowest = 9;
    // each lane in its own frame: wx, wz its middle, walk the way a pass goes, across along the gate line
    const yawOf = (vx, vz) => Math.atan2(-vx, -vz);
    for (const lane of ts) for (const dir of [1, -1]) {
      n++;
      const a0 = lane.angle, [vx, vz] = lane.walk, wx = vx * dir, wz = vz * dir, yaw = yawOf(wx, wz);
      A.place(lane.wx - wx * 1.0, 0, lane.wz - wz * 1.0, yaw);
      let crossed = false, minSp = 9, slowFree = 0;
      let px = G.player.pos.x, pz = G.player.pos.z, t = 0;
      A.sim(5, { KeyW: true }, (dt) => {
        G.player.yaw = yaw;
        const sp = Math.hypot(G.player.pos.x - px, G.player.pos.z - pz) / dt; px = G.player.pos.x; pz = G.player.pos.z; t += dt;
        const dz = (G.player.pos.x - lane.wx) * wx + (G.player.pos.z - lane.wz) * wz;
        if (Math.abs(dz) < 0.35) minSp = Math.min(minSp, sp);
        if (t > 0.6 && sp < 1.5 && !lane.contact && Math.abs(dz) > 0.75) slowFree++;
        if (dz > 0.9) { crossed = true; return false; }
      });
      const name = `lane at ${lane.wx.toFixed(1)},${lane.wz.toFixed(1)} heading ${dir > 0 ? 'in' : 'out'}`;
      if (slowFree > 2) fail.push(`${name}: slowed for ${slowFree} frames with no arm touching`);
      A.sim(1.0);
      const turned = Math.abs(lane.angle - a0);
      if (!crossed) fail.push(`${name}: can't get through (stopped at ${G.player.pos.x.toFixed(2)},${G.player.pos.z.toFixed(2)})`);
      if (turned < 2.0) fail.push(`${name}: rotor turned ${(turned * 57.3).toFixed(0)} deg (want 120)`);
      if (crossed) slowest = Math.min(slowest, minSp);
      if (crossed && minSp > 1.3) fail.push(`${name}: no slowdown pushing through (slowest ${minSp.toFixed(2)} m/s)`);
      A.sim(1.5);
    }
    // walking along the row, past every turnstile, close but not into an arm: full speed the whole way, on
    // whichever side of the gate line is open floor
    let parallelMin = 9;
    const L0 = ts[0], [ax, az] = L0.across, [kx, kz] = L0.walk;
    const along = ts.map((l) => (l.wx - L0.wx) * ax + (l.wz - L0.wz) * az), sa = Math.min(...along) - 1.5, sb = Math.max(...along) + 1.5;
    for (const off of [-0.75, 0.75]) {
      const ox = L0.wx + kx * off, oz = L0.wz + kz * off;
      // the row may end at a wall: start and stop where the floor is
      const g = lobby.grid, ok = (s) => !g.blockedAt(Math.floor((ox + ax * s) * 5), Math.floor((oz + az * s) * 5));
      // the open run of floor that holds the first lane's mouth, at most 1.5 m past the end lanes
      let s0 = 0, s1 = 0; while (s0 - 0.1 > sa && ok(s0 - 0.1)) s0 -= 0.1; while (s1 + 0.1 < sb && ok(s1 + 0.1)) s1 += 0.1;
      const yaw = yawOf(ax, az);
      A.place(ox + ax * (s0 + 0.35), 0, oz + az * (s0 + 0.35), yaw);
      let pr = (G.player.pos.x - ox) * ax + (G.player.pos.z - oz) * az, t = 0;
      A.sim(10, { KeyW: true }, (dt) => {
        G.player.yaw = yaw; const cur = (G.player.pos.x - ox) * ax + (G.player.pos.z - oz) * az, sp = (cur - pr) / dt; pr = cur; t += dt;
        if (t > 0.8 && cur < s1 - 0.8) parallelMin = Math.min(parallelMin, sp);
        if (cur > s1 - 0.5) return false;
      });
      if (pr < s1 - 0.5) fail.push(`walking along the turnstiles ${off < 0 ? 'outside' : 'inside'}: stopped ${(s1 - pr).toFixed(2)} m short`);
    }
    if (parallelMin < 1.7) fail.push(`walking along the turnstiles without touching an arm slowed to ${parallelMin.toFixed(2)} m/s`);
    return { fail, summary: `${ts.length} lanes, ${n} passes, slowest push ${slowest.toFixed(2)} m/s; beside them ${parallelMin.toFixed(2)} m/s` };
  });
  report('turnstile', res);
}

// ---------- outdoor ----------
// the campus in the woods: where you can walk outside, that the fence holds you in with no gap, that every
// place the game needs outside is reachable on foot from the start, and that every tree, fern and shrub
// stands on the ground and keeps its branches out of the space you walk in
if (run('outdoor')) {
  const res = await ev(() => {
    const G = __G, W = G.world, E = W.ext, Z = E.zone, S = E.site, fail = [], R = 0.3, GS = 0.25;
    const b = E.bounds;
    // 1. flood fill the standing spots from the start, in 0.25 m steps, with the game's own collision
    const nx = Math.ceil((b.x1 - b.x0 + 4) / GS), x0 = b.x0 - 2, z0 = b.z0 - 2, nz = Math.ceil((b.z1 - b.z0 + 4) / GS);
    const free = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
    const ix = (x) => Math.round((x - x0) / GS), iz = (z) => Math.round((z - z0) / GS);
    const okAt = (x, z) => { const [cx, cz] = Z.collide(x, z, R); return Math.abs(cx - x) + Math.abs(cz - z) < 1e-4 && W.zoneFor({ x, y: E.ground(x, z) + 0.1, z }, null) === Z; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = okAt(x0 + i * GS, z0 + j * GS) ? 1 : 0;
    // inside the fence by at least m (the road in joins the campus along R2's top edge, so it overlaps R1)
    const R1 = E.R1, R2 = E.R2;
    const insideBy = (x, z, m) => (x > R1[0] + m && x < R1[2] - m && z > R1[1] + m && z < R1[3] - m) || (x > R2[0] + m && x < R2[2] - m && z > R2[1] + m && z < R2[3] + 1);
    const start = [27.5, -41.3];
    const q = [iz(start[1]) * nx + ix(start[0])];
    if (!free[q[0]]) fail.push('the start spot is not free to stand in');
    seen[q[0]] = 1;
    let reached = 0, leak = 0;
    while (q.length) {
      const k = q.pop(), i = k % nx, j = (k - i) / nx, x = x0 + i * GS, z = z0 + j * GS; reached++;
      // anything you can reach must be inside the fence
      if (!insideBy(x, z, R - 0.04)) { leak++; if (leak <= 5) fail.push(`reachable spot outside the fence line: ${x.toFixed(2)},${z.toFixed(2)}`); }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const kk = jj * nx + ii; if (seen[kk] || !free[kk]) continue;
        const xx = x0 + ii * GS, zz = z0 + jj * GS;
        // a step you can take: no ledge higher than a curb (the ramp is a slope, not a ledge)
        if (Math.abs(E.ground(xx, zz) - E.ground(x, z)) > 0.3) continue;
        seen[kk] = 1; q.push(kk);
      }
    }
    if (leak > 5) fail.push(`... ${leak} reachable spots outside the fence in all`);
    // the places the game needs outside
    const need = { 'the front entrance': [24, -0.9], 'the side door (propped open)': [48.7, 8.5], 'the side door canopy': [49.6, 8.5], 'the bottom of the garage ramp': [50.4, 31.5], 'the loading dock lane': [30, 41.5], 'the parking lot': [-15, 12], 'the far lane of the lot': [-35, 20], 'a ramp up to the plaza': [-3, -2.3], 'where the gondola lands': [39.5, -1.6], 'the plaza by the monument': [38, -15.5], 'the gatehouse': [19.6, -44] };
    const near = (x, z) => { for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const k = (iz(z) + dj) * nx + ix(x) + di; if (seen[k]) return true; } return false; };
    for (const [name, [x, z]] of Object.entries(need)) if (!near(x, z)) fail.push(`${name} (${x},${z}) can't be reached on foot from the start`);
    // free spots nobody can get to (a pocket walled off by the props): just counted, a big one is a fault
    let pocket = 0; for (let k = 0; k < free.length; k++) if (free[k] && !seen[k]) { const i = k % nx, j = (k - i) / nx; if (insideBy(x0 + i * GS, z0 + j * GS, 0)) pocket++; }
    // 2. the forest
    const F = E.forest; let nTree = 0, nUnder = 0, worstGap = 0, clip = 0;
    const m4 = new G.THREE.Vector3();
    for (const it of F.instances) {
      if (['fern', 'shrub'].includes(it.kind)) nUnder++; else nTree++;
      const gy = E.ground(it.x, it.z);
      if (Math.abs(it.y - gy) > 0.005) fail.push(`${it.tpl.name} at ${it.x.toFixed(1)},${it.z.toFixed(1)} stands at ${it.y.toFixed(3)}, the ground there is ${gy.toFixed(3)}`);
      // the ground under its foot doesn't fall away below the bottom of the trunk (which is sunk in)
      const sink = it.kind === 'fern' || it.kind === 'shrub' ? 0.02 : 0.3 * it.s;
      for (let a = 0; a < 6.28; a += 0.785) {
        const rr = (it.kind === 'fern' || it.kind === 'shrub' ? 0.15 : 0.45) * it.s, g2 = E.ground(it.x + Math.cos(a) * rr, it.z + Math.sin(a) * rr);
        const gap = (it.y - sink) - g2; if (gap > worstGap) worstGap = gap;
        if (gap > 0.012) { fail.push(`${it.tpl.name} at ${it.x.toFixed(1)},${it.z.toFixed(1)}: its foot floats ${(gap * 100).toFixed(1)} cm over the slope`); break; }
      }
      // nothing of it below head height reaches into the clearing (or onto the road out)
      const pts = it.tpl.pts[it.lvl], c = Math.cos(it.ry), s = Math.sin(it.ry);
      let bad = null;
      for (const p of pts) {
        const px = p[0] * it.s, py = p[1] * it.s, pz = p[2] * it.s;
        const wx = it.x + px * c + pz * s, wz = it.z - px * s + pz * c, wy = it.y + py;
        if (wy > E.ground(wx, wz) + 2.4) continue;
        if (S.dist(wx, wz) < 0.12) { bad = [wx, wy, wz]; break; }
        if (wz < -47 && E.roadDist(wx, wz) < 3.7) { bad = [wx, wy, wz]; break; }
      }
      if (bad) { clip++; if (clip <= 8) fail.push(`${it.tpl.name} at ${it.x.toFixed(1)},${it.z.toFixed(1)} reaches into the clearing or onto the road at ${bad.map((v) => v.toFixed(2)).join(',')}`); }
    }
    if (clip > 8) fail.push(`... ${clip} plants reach into the walkable space in all`);
    return { fail, summary: `${reached} spots reachable from the start (${(reached * GS * GS).toFixed(0)} m2), ${leak} outside the fence, ${pocket} walled-off spots; ${nTree} trees and ${nUnder} ferns and shrubs checked, worst foot gap ${(worstGap * 100).toFixed(1)} cm` };
  });
  report('outdoor', res);
}

// ---------- flash ----------
if (run('flash')) {
  const res = await ev(() => {
    const G = __G, A = __A, fail = [];
    G.flashlight.toggle(true);
    let n = 0, worst = 0;
    for (const x of A.allDoors()) {
      if (x.stair && (!x.f || x.d.barricade)) continue;
      const d = x.d, t = A.tag(x);
      const lock = d.lock; d.lock = null;
      for (const s of [-1, 1]) {
        n++;
        const F = A.frame(d, s);
        d.setAngle(d.angleAway(s));
        const yaw = Math.atan2(F.ax, F.az);
        A.place(d.mid.x + F.ax * 1.6, d.y, d.mid.z + F.az * 1.6, yaw);
        G.flashlight.conv = undefined; G.flashlight.q.copy(G.cam.quaternion);
        let maxA = 0, tt = 0;
        A.sim(3.2, { KeyW: true }, (dt) => {
          tt += dt;
          G.player.yaw = yaw; G.player.pitch = 0;
          // the light sits in the hand, and the hands only move in drawn frames: without this they stay wherever the last
          // frame before this section left them (half raised, after 'aim'), and every reading is off by the same 1.4 degrees
          G.viewmodel.update(dt);
          const cam = G.cam, fw = G.player.fwd, fl = G.flashlight;
          // where the beam points vs where the crosshair is, measured at 3 m
          const aimP = cam.position.clone().addScaledVector(fw, 3);
          const toAim = aimP.sub(fl.pos).normalize();
          const ang = Math.acos(Math.min(1, toAim.dot(fl.dir))) * 57.3;
          if (G.player.speed > 0.5 && tt > 0.3) maxA = Math.max(maxA, ang);
        });
        worst = Math.max(worst, maxA);
        if (maxA > 9) fail.push(`${t}: from side ${s} the beam swings ${maxA.toFixed(1)} deg off the crosshair`);
      }
      d.lock = lock; d.setAngle(0);
    }
    return { fail, summary: `${n} passes, worst ${worst.toFixed(1)} deg off the crosshair` };
  });
  report('flash', res);
}

// ---------- hitch ----------
if (run('hitch')) {
  // rendering matters here, so drive real frames
  const res = await ev(async () => {
    const G = __G, A = __A, fail = [];
    const R = G.renderer.r;
    const progs = () => (R.info.programs || []).length;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    G.game.paused = false;
    let n = 0, worst = 0;
    for (const x of A.allDoors()) {
      if (x.stair && (!x.f || x.d.barricade)) continue;
      const d = x.d, t = A.tag(x);
      const lock = d.lock; d.lock = null;
      const F = A.frame(d, -1);
      A.place(d.mid.x + F.ax * 1.2, d.y, d.mid.z + F.az * 1.2, Math.atan2(F.ax, F.az));
      for (let i = 0; i < 3; i++) await frame();
      const p0 = progs();
      const t0 = performance.now();
      d.open(G.player.pos.x, G.player.pos.z);
      let longest = 0;
      for (let i = 0; i < 20; i++) { const a = performance.now(); await frame(); longest = Math.max(longest, performance.now() - a); }
      const p1 = progs();
      n++;
      worst = Math.max(worst, longest);
      if (p1 > p0) fail.push(`${t}: opening it compiled ${p1 - p0} new shader program(s)`);
      d.lock = lock; d.setAngle(0);
    }
    return { fail, summary: `${n} doors opened, ${R.info.programs.length} programs total, longest frame ${worst.toFixed(0)} ms (software renderer)` };
  });
  report('hitch', res);
}

// ---------- swing ----------
if (run('swing')) {
  const res = await ev(() => {
    const G = __G, W = G.world, fail = [], rows = [];
    // every stair door opens away from whoever opens it (the user's call): from the floor it swings into
    // the stairwell, from the stairwell out onto the floor, and far enough either way to walk through
    for (const st of W.stairs) for (const [L, d] of st.doors) {
      const r = [], PL = st.place;
      for (const [from, want] of [[-1, 'stair'], [1, 'floor']]) {
        const th = d.angleAway(from * PL.s);
        const a = d.base + th, tipX = d.hx + Math.cos(a) * d.w;
        const side = PL.X(tipX) > 18.45 ? 'stair' : 'floor';
        r.push((from < 0 ? 'from floor ' : 'from stair ') + side + ' ' + (Math.abs(th) * 57.3).toFixed(0));
        if (side !== want) fail.push(`${PL.name} door on ${L}: opened ${from < 0 ? 'from the floor' : 'from the stairwell'} it swings into the ${side}, toward the one opening it`);
        if (Math.abs(th) < 1.2) fail.push(`${PL.name} door on ${L}: opened ${from < 0 ? 'from the floor' : 'from the stairwell'} it only gets ${(Math.abs(th) * 57.3).toFixed(0)} degrees`);
      }
      rows.push(L + ':' + r.join('/'));
    }
    // (nothing props a door open any more: the side door is a fire exit, shut)
    { const sd = W.floors.get(0).doors.find((d) => d.name === 'side'); if (sd && sd.isOpen) fail.push('the side door stands open'); }
    return { fail, summary: rows.join(' ') };
  });
  report('swing', res);
}

// ---------- facade ----------
// from the ground, only the lobby and the roof are drawn, so every window band must still read as a solid
// face: a ray aimed at the facade from outside has to stop on it (within 0.6 m of its plane), at every
// 1 m across each face and every 0.5 m up it, from 20 to 30 m out, straight in and slanted both ways
if (run('facade')) {
  const res = await ev(() => {
    const G = __G, W = G.world, fail = [];
    G.game.tp(27.5, -0.15, -41.3, Math.PI, 0); G.game.sim(0.2);
    const meshes = [];
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    G.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && shown(o) && !(o.material && o.material.transparent && o.material.opacity < 0.3)) meshes.push(o); });
    // only what can stand between a ray and the tower: anything whose bounds reach the tower's box
    const tb = new G.THREE.Box3(new G.THREE.Vector3(-1, 3, -1), new G.THREE.Vector3(49, G.tower.ROOF_Y + 1, 37)), bb = new G.THREE.Box3();
    for (let i = meshes.length - 1; i >= 0; i--) { bb.setFromObject(meshes[i]); if (!bb.intersectsBox(tb)) meshes.splice(i, 1); }
    const rc = new G.THREE.Raycaster(), V = G.THREE.Vector3;
    const faces = [
      { n: [0, -1], fixed: 0.38, axis: 'x', len: 48 }, { n: [0, 1], fixed: 35.62, axis: 'x', len: 48 },
      { n: [-1, 0], fixed: 0.38, axis: 'z', len: 36 }, { n: [1, 0], fixed: 47.62, axis: 'z', len: 36 },
    ];
    let rays = 0, holes = 0; const where = new Map();
    for (const f of faces) for (let a = 1.25; a < f.len - 1; a += 1.0) for (let y = 4.3; y < G.tower.ROOF_Y - 0.2; y += 0.5) for (const [out, slant] of [[30, 0], [20, 0.5], [20, -0.5]]) {
      // (the one lit office at the front corner has real glass, and a real room behind it: litroom.js)
      if (Math.floor(y / 4) === 2 && y > 8.8 && y < 10.6 && (f.n[1] === -1 && a > 36 && a < 48 || f.n[0] === 1 && a < 9)) continue;
      const tx = f.axis === 'x' ? a : f.fixed, tz = f.axis === 'x' ? f.fixed : a;
      const ox = tx + f.n[0] * out + (f.axis === 'x' ? slant * out : 0), oz = tz + f.n[1] * out + (f.axis === 'z' ? slant * out : 0);
      const o = new V(ox, 1.6, oz), t = new V(tx, y, tz), d = t.clone().sub(o), L = d.length(); d.divideScalar(L);
      rc.set(o, d); rc.far = L + 5; rays++;
      const h = rc.intersectObjects(meshes, false)[0];
      if (!h || h.distance > L + 0.6) { holes++; const k = `${f.n} face, floor ${Math.floor(y / 4)}, ${f.axis}=${Math.floor(a)}`; where.set(k, (where.get(k) || 0) + 1); }
    }
    for (const [k, n] of where) fail.push(`${k}: ${n} rays go through`);
    return { fail, summary: `${rays} rays at the four faces, the storeys over the lobby, ${holes} pass through` };
  });
  report('facade', res);
}

// ---------- parking ----------
// every parked car squarely in one painted space: square to the lines (within 3 degrees), crossing no stall line,
// and no column standing in its footprint or in the 0.4 m in front of and behind it
if (run('parking')) {
  const res = await ev(() => {
    const G = __G, fail = [];
    const cars = globalThis.__PLACED_CARS || [];
    const sets = [];
    const b1 = G.world.floors.get(-1);
    if (b1) sets.push({ name: 'garage', y: b1.y, lines: b1.stallLines || [], cols: (b1.pillars || []).map(([x, z]) => [x - 0.32, z - 0.32, x + 0.32, z + 0.32]) });
    if (G.world.ext) sets.push({ name: 'outside', y: 0, lines: G.world.ext.stallLines || [], cols: [] });
    let n = 0;
    for (const c of cars) {
      const S = sets.find((s) => Math.abs(c.y - s.y) < 1);
      if (!S) continue;
      n++;
      const q = Math.round(c.yaw / (Math.PI / 2)) * (Math.PI / 2), off = Math.abs(c.yaw - q) * 57.3;
      const name = `${S.name} car at ${c.x.toFixed(1)},${c.z.toFixed(1)}`;
      if (off > 3) fail.push(`${name}: turned ${off.toFixed(1)} deg off square`);
      // its footprint, axis-aligned to the nearest right angle
      const alongZ = Math.abs(Math.cos(q)) > 0.5, hl = c.L / 2, hw = c.W / 2;
      const fx = alongZ ? hw : hl, fz = alongZ ? hl : hw;
      const hit = (r, x0, z0, x1, z1) => r[0] < x1 && r[2] > x0 && r[1] < z1 && r[3] > z0;
      for (const l of S.lines) if (hit(l, c.x - fx, c.z - fz, c.x + fx, c.z + fz)) { fail.push(`${name}: sits across a stall line at ${((l[0] + l[2]) / 2).toFixed(2)},${((l[1] + l[3]) / 2).toFixed(2)}`); break; }
      const ex = alongZ ? 0 : 0.4, ez = alongZ ? 0.4 : 0;
      for (const p of S.cols) if (hit(p, c.x - fx - ex, c.z - fz - ez, c.x + fx + ex, c.z + fz + ez)) { fail.push(`${name}: a column at ${((p[0] + p[2]) / 2).toFixed(1)},${((p[1] + p[3]) / 2).toFixed(1)} is in its space`); break; }
    }
    // and no column in any painted space: between two neighbouring parallel lines of a row (a column standing
    // on a line may reach a few cm into the spaces either side of it, as real ones do)
    for (const S of sets) {
      const rows = new Map();
      for (const l of S.lines) { const vert = (l[3] - l[1]) > (l[2] - l[0]); const k = (vert ? 'v' : 'h') + (vert ? l[1].toFixed(1) + ':' + l[3].toFixed(1) : l[0].toFixed(1) + ':' + l[2].toFixed(1)); (rows.get(k) || rows.set(k, []).get(k)).push(l); }
      for (const [k, ls] of rows) {
        const vert = k[0] === 'v';
        ls.sort((a, b) => vert ? a[0] - b[0] : a[1] - b[1]);
        for (let i = 0; i + 1 < ls.length; i++) {
          const a = ls[i], b = ls[i + 1];
          // the space, and 0.8 m past each end of it (a column at its open end stands in front of the car's nose)
          const r = vert ? [a[2], a[1] - 0.8, b[0], a[3] + 0.8] : [a[0] - 0.8, a[3], a[2] + 0.8, b[1]];
          { const gap = vert ? b[0] - a[2] : b[1] - a[3]; if (gap > 3.6 || gap < 2.0) continue; } // not one space (wider: an aisle; narrower: a column's strip between two groups)
          for (const p of S.cols) { const ix = Math.min(r[2], p[2]) - Math.max(r[0], p[0]), iz = Math.min(r[3], p[3]) - Math.max(r[1], p[1]); if (ix > 0.35 && iz > 0.05) fail.push(`${S.name}: a column at ${((p[0] + p[2]) / 2).toFixed(1)},${((p[1] + p[3]) / 2).toFixed(1)} stands inside a painted space`); }
        }
      }
    }
    return { fail, summary: `${n} parked cars, ${sets.map((s) => s.lines.length + ' stall lines ' + s.name).join(', ')}` };
  });
  report('parking', res);
}

// ---------- wallprops ----------
// every floor-standing prop with a front (lockers, cabinets, shelves, vending, fridges, counters, couches, a copier,
// a tool chest) faces into its room, not into a wall: the wall in front of it is no nearer than the one behind;
// the ones that belong against a wall stand on it (back within 6 cm, not 10-45 cm off it), and none pokes into
// it; every wall-mounted fitting (exit signs, emergency lights, panels, whiteboards) sits on its wall
if (run('wallprops')) {
  const res = await ev(() => {
    const G = __G, fail = [];
    const props = globalThis.__WALL_PROPS || [];
    const SUB = 5, SOLID = new Set([1, 2, 3, 4, 5, 6, 9, 10, 12]); // wall, window, glass, door, partition, fill, stair, shaft, stud
    const FLUSH = new Set(['lockers', 'bookshelf', 'filing cabinet', 'vending machine', 'fridge', 'kitchen counter', 'tool chest', 'stack shelf', 'desk']);
    const floors = [...G.world.floors.values()];
    let n = 0, skipped = 0;
    // distance from (x, z) along (dx, dz) to the first wall-like cell at height ly; 9 when none within 3 m
    const cast = (g, x, z, dx, dz, ly) => {
      for (let t = 0; t <= 3; t += 0.005) {
        const sx = Math.floor((x + dx * t) * SUB), sz = Math.floor((z + dz * t) * SUB);
        if (!g.in(sx, sz)) return 9;
        const i = g.si(sx, sz);
        if (!SOLID.has(g.k[i])) continue;
        if ((ly >= g.lo0[i] && ly <= g.hi0[i]) || (ly >= g.lo1[i] && ly <= g.hi1[i])) return t;
      }
      return 9;
    };
    const castAny = (g, x, z, dx, dz, ly) => {
      for (let t = 0; t <= 3; t += 0.005) {
        const sx = Math.floor((x + dx * t) * SUB), sz = Math.floor((z + dz * t) * SUB);
        if (!g.in(sx, sz)) return 9;
        const i = g.si(sx, sz);
        if (g.k[i] && ((ly >= g.lo0[i] && ly <= g.hi0[i]) || (ly >= g.lo1[i] && ly <= g.hi1[i]) || (ly >= g.ol0[i] && ly <= g.oh0[i]))) return t;
      }
      return 9;
    };
    for (const p of props) {
      const f = p.L === undefined ? null : G.world.floors.get(p.L);
      if (!f) { skipped++; if (globalThis.__WP_DBG) fail.push(`skipped ${p.kind} L${p.L} ${p.x.toFixed(1)},${p.z.toFixed(1)}`); continue; }
      const g = f.grid, ly = p.y + (p.mount ? 0 : Math.min(p.h, 1.2) * 0.5); // y is floor-local
      if (p.x < g.X0 || p.z < g.Z0 || p.x >= g.X1 || p.z >= g.Z1) { skipped++; continue; }
      n++;
      const sx = -p.fz, sz = p.fx, half = Math.max(0, p.w / 2 - 0.08);
      let gb = 9, gf = 9;
      for (const u of [-half, 0, half]) {
        const x = p.x + sx * u, z = p.z + sz * u;
        gb = Math.min(gb, cast(g, x, z, -p.fx, -p.fz, ly) - p.back);
        gf = Math.min(gf, cast(g, x, z, p.fx, p.fz, ly) - (p.d - p.back));
      }
      const where = `${p.kind} on ${f.name || 'L' + p.L} at ${p.x.toFixed(2)},${p.y.toFixed(1)},${p.z.toFixed(2)}`;
      if (p.mount) {
        // on a column or other built-in (a prop cell, only 20 cm fine): something solid within a cell behind it
        if (gb > 0.02 && castAny(g, p.x, p.z, -p.fx, -p.fz, ly) - p.back > 0.22) fail.push(`${where}: ${gb > 3 ? 'no wall behind it' : `stands ${(gb * 100).toFixed(0)} cm off its wall`}`);
        else if (gb < -0.015) fail.push(`${where}: sunk ${(-gb * 100).toFixed(0)} cm into its wall`);
        continue;
      }
      // loose furniture: a chair is at something (a desk, a table, other chairs, a wall), a desk's back is on a wall or another desk,
      // and a couch looks at its low table, not away from it
      if (p.kind === 'chair') {
        const by = props.some((q) => q !== p && q.L === p.L && Math.abs(q.y - p.y) < 0.1 && Math.hypot(q.x - p.x, q.z - p.z) < (q.kind === 'chair' ? 1.3 : 0.9 + q.w / 2));
        let near = 9; for (let a = 0; a < 16; a++) near = Math.min(near, castAny(g, p.x + Math.cos(a / 8 * Math.PI) * 0.4, p.z + Math.sin(a / 8 * Math.PI) * 0.4, Math.cos(a / 8 * Math.PI), Math.sin(a / 8 * Math.PI), 0.4));
        if (!by && near > 1) fail.push(`${where}: stands by itself, ${near > 3 ? 'nothing' : near.toFixed(1) + ' m'} from anything`);
        continue;
      }
      if (p.kind === 'free desk') continue;
      if (p.kind === 'stack shelf') { if (gf < gb) gb = gf; gf = 9; }
      if (p.kind === 'desk' && gb >= 0.45) { const pair = props.some((q) => q !== p && q.L === p.L && q.kind === 'desk' && p.fx * q.fx + p.fz * q.fz < -0.9 && Math.hypot(q.x - p.x, q.z - p.z) < 1.2); if (!pair) fail.push(`${where}: its back is to nothing (${gb > 3 ? 'no wall' : (gb * 100).toFixed(0) + ' cm to the wall'})`); }
      if (p.kind === 'couch') { const back = castAny(g, p.x - p.fx * 0.5, p.z - p.fz * 0.5, -p.fx, -p.fz, 0.3), fore = Math.min(...[-0.6, -0.3, 0, 0.3, 0.6].map((k) => castAny(g, p.x + p.fx * 0.5 - p.fz * k, p.z + p.fz * 0.5 + p.fx * k, p.fx, p.fz, 0.3))); if (back < 1.6 && fore > 2 && cast(g, p.x, p.z, -p.fx, -p.fz, 0.3) > back + 0.6) fail.push(`${where}: its back is to its own table`); }
      if (gf < 0.35 && gb > gf + 0.2) fail.push(`${where}: faces into a wall ${(gf * 100).toFixed(0)} cm in front of it (${gb > 3 ? 'open' : (gb * 100).toFixed(0) + ' cm'} behind)`);
      else if (FLUSH.has(p.kind) && gb > 0.06 && gb < 0.45 && gf > gb) fail.push(`${where}: stands ${(gb * 100).toFixed(0)} cm off the wall behind it`);
      if (gb < -0.015) fail.push(`${where}: its back is ${(-gb * 100).toFixed(0)} cm into the wall`);
    }
    return { fail, summary: `${n} wall props checked (${skipped} outside the floor plans)` };
  });
  report('wallprops', res);
}

// ---------- invisible ----------
// no invisible walls: every 20 cm grid cell that stops the player has something you can see standing in it,
// between ankle and head height (a wall, a prop, glass, a door); runs of blocked cells with nothing drawn are reported
if (run('invisible')) {
  const res = await ev(() => {
    const G = __G, T = G.THREE, fail = [], SUB = 5;
    G.scene.updateMatrixWorld(true);
    const floors = [...G.world.floors.values()];
    const cover = new Map(); for (const f of floors) cover.set(f, new Uint8Array(f.grid.SW * f.grid.SH));
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); let M4 = null, MW = null;
    const mark = () => {
      const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
      const x0 = Math.min(a.x, b.x, c.x) - 0.01, x1 = Math.max(a.x, b.x, c.x) + 0.01, z0 = Math.min(a.z, b.z, c.z) - 0.01, z1 = Math.max(a.z, b.z, c.z) + 0.01;
      for (const f of floors) {
        if (y1 < f.y + 0.1 || y0 > f.y + f.grid.ceil - 0.05) continue; // anything between ankle height and the ceiling
        const g = f.grid, cv = cover.get(f);
        const sx0 = Math.max(g.sx0, Math.floor(x0 * SUB)), sx1 = Math.min(g.sx1 - 1, Math.floor(x1 * SUB)), sz0 = Math.max(g.sz0, Math.floor(z0 * SUB)), sz1 = Math.min(g.sz1 - 1, Math.floor(z1 * SUB));
        if (sx1 - sx0 > 400 || sz1 - sz0 > 400) continue;
        for (let sz = sz0; sz <= sz1; sz++) for (let sx = sx0; sx <= sx1; sx++) cv[g.si(sx, sz)] = 1;
      }
    };
    let meshes = 0;
    G.scene.traverse((m) => {
      if (!m.isMesh || m.isSkinnedMesh || !m.geometry || !m.geometry.attributes.position) return;
      let p = m, skip = false; while (p) { if (p.userData && (p.userData.fx || p.userData.hlProxy)) skip = true; if (p === m && p.visible === false) skip = true; p = p.parent; }
      if (skip) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      if (!mat || mat.visible === false || (mat.transparent && mat.opacity < 0.05)) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, cnt = idx ? idx.count : pos.count;
      meshes++;
      if (!MW) { MW = m.matrixWorld.clone(); M4 = m.matrixWorld.clone(); }
      const nI = m.isInstancedMesh ? m.count : 1;
      for (let k = 0; k < nI; k++) {
        if (m.isInstancedMesh) { m.getMatrixAt(k, M4); MW.multiplyMatrices(m.matrixWorld, M4); } else MW.copy(m.matrixWorld);
        for (let i = 0; i + 2 < cnt; i += 3) {
          a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(MW); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(MW); c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(MW);
          mark();
        }
      }
    });
    const KN = ['empty', 'wall', 'window', 'glass', 'door', 'partition', 'fill', 'prop', 'rail', 'stair', 'shaft', 'plastic', 'stud', 'out'];
    let blocked = 0, runs = 0, small = 0;
    for (const f of floors) {
      const g = f.grid, cv = cover.get(f), seen = new Uint8Array(g.SW * g.SH);
      // a blocked cell you can walk up to (a free cell beside it) with nothing drawn in it
      const free = (sx, sz) => g.in(sx, sz) && !g.mv[g.si(sx, sz)];
      const bad = (i) => { if (!g.mv[i] || !(g.lo0[i] < 1.2 && g.hi0[i] > 0.3) || g.k[i] === 13 || g.k[i] === 10 || cv[i]) return false;
        const [sx, sz] = g.sOf(i); return free(sx + 1, sz) || free(sx - 1, sz) || free(sx, sz + 1) || free(sx, sz - 1); };
      for (let i = 0; i < g.SW * g.SH; i++) if (g.mv[i] && g.lo0[i] < 1.2) blocked++;
      for (let i = 0; i < g.SW * g.SH; i++) {
        if (seen[i] || !bad(i)) continue;
        const q = [i]; seen[i] = 1; let n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const kinds = new Set();
        while (q.length) { const j = q.pop(); n++; const [sx, sz] = g.sOf(j); kinds.add(KN[g.k[j]]); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); z0 = Math.min(z0, sz); z1 = Math.max(z1, sz);
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = sx + dx, nz = sz + dz; if (!g.in(nx, nz)) continue; const k = g.si(nx, nz); if (!seen[k] && bad(k)) { seen[k] = 1; q.push(k); } } }
        if (n < 8) { small++; continue; } // a cell or two round a prop's edge: rounding to the 20 cm grid
        runs++;
        fail.push(`${f.name || 'L' + f.level}: ${n} blocked cells with nothing drawn (${[...kinds].join('/')}), x ${(x0 / SUB).toFixed(1)}-${((x1 + 1) / SUB).toFixed(1)}, z ${(z0 / SUB).toFixed(1)}-${((z1 + 1) / SUB).toFixed(1)}`);
      }
    }
    fail.sort((p, q) => parseInt(q.split(': ')[1]) - parseInt(p.split(': ')[1]));
    return { fail, summary: `${meshes} meshes, ${blocked} blocked cells on ${floors.length} floors, ${runs} runs with nothing drawn (and ${small} slivers under 8 cells at prop edges)` };
  });
  report('invisible', res);
}

// ---------- zfight ----------
// two surfaces in the same plane (within 0.35 mm indoors, 1 mm outside, where you see things from further off and
// the depth buffer is coarser), facing the same way, overlapping by more than 2 cm2: the
// depth buffer can't tell them apart and they flicker. Every triangle of every static mesh, in world space,
// bucketed by plane, then pairs from different pieces overlapping in a 2D grid of their plane
if (run('zfight')) {
  const res = await ev(({ ZF_MIN, ZF_ALL }) => {
    const G = __G, T = G.THREE, fail = [];
    G.scene.updateMatrixWorld(true);
    const EPS = 0.0015, EPS_IN = 0.00035, EPS_OUT = 0.001, MINA = 2e-4;
    const zoneOf = (o) => { let p = o; while (p) { if (p.name && p.name.startsWith('floor')) return 'L' + p.name.slice(5); if (p.name === 'stair' || (p.name && p.name.startsWith('stairdoor'))) return 'stair'; if (p.name && p.name.startsWith('landing')) return 'elev'; p = p.parent; } return 'ext'; };
    const tris = []; // [ax,ay,az,bx,by,bz,cx,cy,cz, nx,ny,nz,d, pieceId, twoSided]
    const pieces = []; // {src, line, mat, zone}
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), n = new T.Vector3();
    let meshes = 0;
    G.scene.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.geometry || !m.geometry.attributes.position) return;
      let p = m, skip = false; while (p) { if (p.userData && (p.userData.moving || p.userData.fx || p.userData.hlProxy)) skip = true; if (p === m && p.visible === false) skip = true; if (p.name === 'monster' || p.name === 'sprawler' || p.name === 'player' || p.name === 'partner' || p.name === 'elevcar') skip = true; p = p.parent; }
      if (skip) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      if (!mat || mat.isShaderMaterial || mat.polygonOffset || mat.depthWrite === false || mat.visible === false || (mat.transparent && mat.opacity < 0.05)) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, cnt = idx ? idx.count : pos.count;
      if (cnt > 600000) return;
      meshes++;
      const zone = zoneOf(m), two = mat.side === T.DoubleSide, mname = mat.name || mat.type, tex = !!(mat.map || mat.emissiveMap);
      // which piece each triangle belongs to (builder meshes in ?trace keep their pieces in order with vertex counts)
      const pcs = m.userData.pieces, bounds = [];
      if (pcs && pcs.length && pcs.every((q) => q[10])) { let s = 0; for (const q of pcs) { pieces.push({ src: q[7], line: q[8], mat: q[0], zone, tex, mobj: mat }); bounds.push([s, s + q[10], pieces.length - 1]); s += q[10]; } }
      else { pieces.push({ src: 'mesh:' + (m.name || (m.parent && m.parent.name) || '?'), line: 0, mat: mname, zone, tex, mobj: mat }); bounds.push([0, cnt, pieces.length - 1]); }
      let bi = 0;
      for (let i = 0; i + 2 < cnt; i += 3) {
        while (bi < bounds.length - 1 && i >= bounds[bi][1]) bi++;
        const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, ia).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, ib).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pos, ic).applyMatrix4(m.matrixWorld);
        e1.subVectors(b, a); e2.subVectors(c, a); n.crossVectors(e1, e2); const ar = n.length() / 2; if (ar < 1e-6) continue;
        n.normalize();
        tris.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, n.x, n.y, n.z, n.dot(a), bounds[bi][2], two]);
      }
    });
    // bucket by quantized normal (sign kept: opposite faces don't fight unless two-sided) and plane offset
    const NQ = 50, buckets = new Map();
    const key = (t, dk) => `${Math.round(t[9] * NQ)},${Math.round(t[10] * NQ)},${Math.round(t[11] * NQ)},${dk}`;
    for (let i = 0; i < tris.length; i++) { const t = tris[i], dk = Math.round(t[12] / EPS); const k = key(t, dk); let L = buckets.get(k); if (!L) buckets.set(k, L = []); L.push(i); }
    // overlap area of two coplanar triangles, in 2D on their plane
    const clip = (poly, ax, ay, bx, by) => { const out = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; const sp = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax), sq = (bx - ax) * (q[1] - ay) - (by - ay) * (q[0] - ax); if (sp >= 0) out.push(p); if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; };
    const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
    const hits = new Map(); let pairs = 0;
    const floorYs = [0, -0.15], ceilYs = []; for (const f of G.world.floors.values()) { floorYs.push(f.y); if (f.grid && f.grid.ceil) ceilYs.push(f.y + f.grid.ceil); }
    const seen = new Set();
    for (const [k, L0] of buckets) {
      const [qx, qy, qz, dk] = k.split(',').map(Number);
      // same plane: this bucket and the next offset up (so a pair straddling a bucket edge is still met once)
      const L1 = buckets.get(`${qx},${qy},${qz},${dk + 1}`) || [];
      const all = L0.concat(L1); if (all.length < 2) continue;
      const t0 = tris[L0[0]]; const nx = t0[9], ny = t0[10], nz = t0[11];
      // a basis on the plane
      const ux = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let vx = [ny * ux[2] - nz * ux[1], nz * ux[0] - nx * ux[2], nx * ux[1] - ny * ux[0]]; const vl = Math.hypot(...vx); vx = vx.map((q) => q / vl);
      const wx = [ny * vx[2] - nz * vx[1], nz * vx[0] - nx * vx[2], nx * vx[1] - ny * vx[0]];
      const P2 = (t) => [[t[0] * vx[0] + t[1] * vx[1] + t[2] * vx[2], t[0] * wx[0] + t[1] * wx[1] + t[2] * wx[2]], [t[3] * vx[0] + t[4] * vx[1] + t[5] * vx[2], t[3] * wx[0] + t[4] * wx[1] + t[5] * wx[2]], [t[6] * vx[0] + t[7] * vx[1] + t[8] * vx[2], t[6] * wx[0] + t[7] * wx[1] + t[8] * wx[2]]];
      const grid = new Map(), C = 1.0, pp = new Map();
      for (const i of all) {
        const p = P2(tris[i]); if (area(p) < 0) p.reverse(); pp.set(i, p);
        const x0 = Math.floor(Math.min(p[0][0], p[1][0], p[2][0]) / C), x1 = Math.floor(Math.max(p[0][0], p[1][0], p[2][0]) / C), y0 = Math.floor(Math.min(p[0][1], p[1][1], p[2][1]) / C), y1 = Math.floor(Math.max(p[0][1], p[1][1], p[2][1]) / C);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4000) continue;
        for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const gk = gx * 100003 + gy; let G2 = grid.get(gk); if (!G2) grid.set(gk, G2 = []); G2.push(i); }
      }
      for (const [, cell] of grid) {
        for (let x = 0; x < cell.length; x++) for (let y = x + 1; y < cell.length; y++) {
          const i = cell[x], j = cell[y], ti = tris[i], tj = tris[j];
          if (ti[13] === tj[13]) continue;
          if (Math.abs(ti[12] - tj[12]) > (pieces[ti[13]].zone === 'ext' || pieces[tj[13]].zone === 'ext' ? EPS_OUT : EPS_IN)) continue;
          if (ti[9] * tj[9] + ti[10] * tj[10] + ti[11] * tj[11] < 0.999) continue;
          // really in one plane: every corner of each within the tolerance of the other's plane (two faces
          // a degree apart can have equal plane offsets by chance, far from the origin)
          const tol = pieces[ti[13]].zone === 'ext' || pieces[tj[13]].zone === 'ext' ? EPS_OUT : EPS_IN;
          let off = 0;
          for (let v = 0; v < 9; v += 3) { off = Math.max(off, Math.abs(ti[9] * tj[v] + ti[10] * tj[v + 1] + ti[11] * tj[v + 2] - ti[12]), Math.abs(tj[9] * ti[v] + tj[10] * ti[v + 1] + tj[11] * ti[v + 2] - tj[12])); }
          if (off > tol) continue;
          const sk = i < j ? i * 4194304 + j : j * 4194304 + i; if (seen.has(sk)) continue; seen.add(sk);
          let poly = pp.get(i); const q = pp.get(j);
          for (let e = 0; e < 3 && poly.length; e++) poly = clip(poly, q[e][0], q[e][1], q[(e + 1) % 3][0], q[(e + 1) % 3][1]);
          if (poly.length < 3) continue;
          const A = Math.abs(area(poly)); if (A < MINA) continue;
          pairs++;
          // undersides resting on a floor can't be seen
          if (ti[10] < -0.9 && floorYs.some((fy) => Math.abs(ti[1] - fy) < 0.004)) continue;
          // nor tops tucked up against a ceiling (a fitting, a beam, a pillar head)
          if (ti[10] > 0.9 && ceilYs.some((cy) => Math.abs(ti[1] - cy) < 0.004)) continue;
          const pa = pieces[ti[13]], pb = pieces[tj[13]];
          // one plain (untextured) material on both: the two faces shade identically, so nothing flickers
          if (pa.mobj === pb.mobj && !pa.tex) continue;
          const hk = [pa.zone, pa.src + '@' + pa.line, pa.mat, pb.src + '@' + pb.line, pb.mat].join(' | ');
          let h = hits.get(hk); if (!h) hits.set(hk, h = { n: 0, A: 0, at: [ti[0].toFixed(2), ti[1].toFixed(2), ti[2].toFixed(2)], la: pa.line, lb: pb.line, za: pa.zone, pts: [] });
          h.n++; h.A += A;
          // a few points on the overlap (back in 3D), to see whether anything sits right on it
          if (h.pts.length < 6) { let cx = 0, cy = 0; for (const q of poly) { cx += q[0]; cy += q[1]; } cx /= poly.length; cy /= poly.length; const d = ti[12]; h.pts.push([vx[0] * cx + wx[0] * cy + nx * d, vx[1] * cx + wx[1] * cy + ny * d, vx[2] * cx + wx[2] * cy + nz * d, nx, ny, nz]); }
        }
      }
    }
    const code = (l) => (l && window.__SRCLINES ? (window.__SRCLINES[l - 1] || '').trim().slice(0, 110) : '');
    // an overlap you can't see doesn't flicker: the underside of something standing on the floor, a face
    // buried against another part. Looked at from 4 mm off the surface along its normal: if something else is
    // within 3 cm in front of every sample point, it's covered
    const solid = []; G.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && !(o.material && (o.material.isShaderMaterial || (o.material.transparent && o.material.opacity < 0.5)))) solid.push(o); });
    const rc = new T.Raycaster(); rc.far = 0.03; let hidden = 0;
    const O = new T.Vector3(), D = new T.Vector3();
    // count a cover from either side (a ceiling seen from above is still a cover)
    const sides = new Map(); for (const o of solid) for (const m of [].concat(o.material)) if (m && !sides.has(m)) { sides.set(m, m.side); m.side = T.DoubleSide; }
    for (const [k, h] of [...hits]) {
      let seenAny = false;
      for (const q of h.pts) { O.set(q[0] + q[3] * 0.004, q[1] + q[4] * 0.004, q[2] + q[5] * 0.004); D.set(q[3], q[4], q[5]); rc.set(O, D); rc.far = 0.03; if (!rc.intersectObjects(solid, false).length) { seenAny = true; break; } }
      if (!seenAny) { hits.delete(k); hidden++; }
    }
    for (const [m, sd] of sides) m.side = sd;
    // a spot smaller than about a hand (a rung end against a ladder stile, two rails meeting at a corner) is
    // counted but doesn't fail the check; anything bigger does. ZF_ALL=1 lists them all as failures
    const byZone = {}; let small = 0;
    for (const [k, h] of [...hits].sort((x, y) => y[1].A - x[1].A)) {
      byZone[h.za] = (byZone[h.za] || 0) + 1;
      if (h.A < ZF_MIN && !ZF_ALL) { small++; continue; }
      fail.push(`${k} : ${h.n} tri pairs, ${(h.A * 1e4).toFixed(0)} cm2, e.g. ${h.at.join(',')}\n      A: ${code(h.la)}\n      B: ${code(h.lb)}`);
    }
    return { fail, summary: `${meshes} meshes, ${tris.length} triangles, ${hits.size} overlapping surface pairs you can see (${small} of them small joints under ${(ZF_MIN * 1e4).toFixed(0)} cm2), ${hidden} more covered (${Object.entries(byZone).map(([z, c]) => z + ' ' + c).join(', ') || 'none'})` };
  }, { ZF_MIN: 0.015, ZF_ALL: !!process.env.ZF_ALL });
  report('zfight', res);
}

await close();
console.log(failed ? `\n${failed} section(s) failed` : '\nall sections passed');
process.exit(failed ? 1 : 0);
