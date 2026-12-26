// The windows in the doors: a real opening with glass in it. Sight goes through the window and only the window (yours,
// the monster's, Clyde's), crouching behind the door hides you, hands and voices stop at it, the pane turns with the
// leaf, sealed floors are papered over, and the far side is drawn when, and only when, you could see it.
// usage: npm run dev && CHROME_PATH=... node tools/doorglass.mjs
import { open } from './harness.mjs';
const { ev, close, errs } = await open({ w: 640, h: 360 });
const r = await ev(() => {
  const G = __G, W = G.world, mo = G.monster, B = mo.brain, fails = [], rows = []; window.requestAnimationFrame = () => 0;
  G.game.startHeadless(); G.director.cool = 1e9; G.director.canHunt = () => false; mo.active = false; const up = mo.update; mo.update = () => {}; if (G.partner) G.partner.enable(false);
  const V3 = G.cam.position.constructor, v = (x, y, z) => new V3(x, y, z), want = (what, got, exp) => { rows.push(`${what}: ${got}`); if (got !== exp) fails.push(`${what}: ${got}, wanted ${exp}`); };
  const F = { where: 'floor', level: 0 }, S = { where: 'stair', level: 0 };
  for (const [L, d] of W.stair.doors) { if (!d.win) fails.push(`stair door ${L} has no window`); if (!!d.papered !== !W.floors.has(L)) fails.push(`stair door ${L}: papered ${d.papered}, floor ${W.floors.has(L)}`); }
  const d = W.stair.door(0), w = d.windowPos(v(0, 0, 0)); d.setAngle(0);
  // a line through the middle of the window from a on the floor side, carried on to a point on the landing
  const beyond = (a, k) => v(a.x + (w.x - a.x) * k, a.y + (w.y - a.y) * k, a.z + (w.z - a.z) * k);
  const a = v(w.x - 4, 1.65, w.z);
  want('straight through the window, shut', B.lineClear(a, F, beyond(a, 1.4), S), true);
  want('and back the other way', B.lineClear(beyond(a, 1.4), S, a, F), true);
  want('through the door beside the window', B.lineClear(v(w.x - 4, 1.65, w.z - 0.35), F, v(w.x + 1.6, 1.65, w.z - 0.35), S), false);
  want('through the door under the window', B.lineClear(v(w.x - 4, 1.1, w.z), F, v(w.x + 1.6, 1.1, w.z), S), false);
  want('crouched behind the door, looked for from 3 m by something 2.2 m tall', B.lineClear(v(w.x - 3, 2.2, w.z), F, v(w.x + 0.6, 0.7, w.z), S), false);
  want('standing in the same place', B.lineClear(v(w.x - 3, 1.7, w.z), F, v(w.x + 0.6, 1.6, w.z), S), true);
  const g = v(w.x - 0.5, 1.6, w.z - 2.6);
  want('almost along the door', B.lineClear(g, F, beyond(g, 1.6), S), false);
  want('with its glass switched off for the monster', B.lineClear(a, F, beyond(a, 1.4), S, false), false);
  d.setAngle(0.25); const w2 = d.windowPos(v(0, 0, 0)); want('a little open: the window has moved with the door', Math.hypot(w2.x - w.x, w2.z - w.z) > 0.1, true);
  const pane = d.pivot.children.find((m) => m.material && m.material.name === 'glass_wired'); d.root.updateMatrixWorld(true); d.pivot.updateMatrix(); d.root.updateMatrixWorld(true); pane.geometry.computeBoundingBox(); const c = pane.geometry.boundingBox.getCenter(v(0, 0, 0)).applyMatrix4(pane.matrixWorld);
  want('the pane is where sight goes through', c.distanceTo(w2) < 0.01, true); want('the pane casts no shadow', pane.castShadow, false);
  d.setAngle(0);
  // your hand and your voice
  G.game.tp(w.x + 1.2, 0, w.z, Math.PI / 2, 0); G.player.updateCamera(0); const hit = W.raycast(v(w.x + 1.2, 1.6, w.z), v(-1, 0, 0), 4);
  want('a hand stops at the glass', !!hit && hit.t < 1.3, true);
  want('you still bump into it', !!d.collide(w.x - 0.1, w.z, 0.3), true);
  // doors inside a floor
  for (const [L, name] of [[0, null], [-1, null]]) for (const e of W.floors.get(L).doors.filter((q) => q.lite)) {
    e.setAngle(0); const q = e.windowPos(v(0, 0, 0)), y = W.floors.get(L).y, gr = W.floors.get(L).grid, n = e.axis === 'x' ? [0, 1] : [1, 0], see = (h, o) => !gr.losBlocked(q.x - n[0] * 1.2, h, q.z - n[1] * 1.2, q.x + n[0] * 1.2, h, q.z + n[1] * 1.2, o);
    if (!see(1.6) || see(1.1) || see(1.6, { doorGlass: false })) fails.push(`floor ${L} ${e.kind} door ${e.name} at ${e.mid.x},${e.mid.z}: eye height ${see(1.6)}, waist ${see(1.1)}, voice ${see(1.6, { doorGlass: false })}`); else rows.push(`floor ${L} ${e.kind} door ${e.name || ''}: seen through at eye height only, voice stopped`);
  }
  // what gets drawn
  const look = (x, y, z, yaw, pitch = 0) => { G.game.tp(x, y, z, yaw, pitch); G.player.updateCamera(0); G.cam.updateMatrixWorld(); W.updateVisibility(); W.updateVisibility(); };
  look(w.x + 1.5, 0, w.z, Math.PI / 2); want('landing, facing the window: the floor is drawn', W.visLevels.has(0) && d.peek === 1, true);
  look(w.x + 1.5, 0, w.z, -Math.PI / 2); want('landing, facing away: it is not', W.visLevels.has(0), false);
  look(w.x - 6.5, 0, w.z, -Math.PI / 2); want('lobby, 6.5 m off, facing it: the stairwell is drawn', W.stairVis, true);
  look(w.x - 6.5, 0, w.z, Math.PI / 2); want('lobby, facing away: it is not', W.stairVis, false);
  look(40, 0, 5, 1.2); want('lobby, round the corner: it is not', W.stairVis || d.peek > 0, false);
  // the monster and Clyde, as they look for themselves
  mo.active = true; mo.level = 0; mo.pos.set(w.x - 3, 0, w.z); B.where = 'floor'; mo.yaw = Math.PI / 2; mo.body.update && 0;
  const hp = B.headPos; B.headPos = (q = v(0, 0, 0)) => q.set(w.x - 3, 1.75, w.z); const fc = B.facing; B.facing = () => Math.PI / 2;
  const P = v(w.x + 0.9, 0, w.z); want('the monster sees you standing behind the glass with your light on', B.seeWho(P, W.stairZone, { light: true }), true);
  want('and not crouched', B.seeWho(P, W.stairZone, { light: true, crouch: true }), false);
  B.headPos = hp; B.facing = fc;
  const pa = G.partner; if (pa) { pa.enable(true); pa.place(w.x - 3, 0, w.z, -Math.PI / 2); const h = pa.headPos; pa.headPos = (q = v(0, 0, 0)) => q.set(w.x - 3, 1.55, w.z); want('Clyde sees through it', pa.throughStairDoor(v(w.x + 1, 1.6, w.z)), true); want('and not through the door', pa.throughStairDoor(v(w.x + 1, 0.9, w.z)), false); pa.headPos = h; }
  mo.update = up;
  return { rows, fails };
});
for (const x of r.rows) console.log('  ' + x);
await close();
console.log(r.fails.length || errs.length ? 'FAIL\n - ' + r.fails.join('\n - ') : 'all ok'); process.exit(r.fails.length || errs.length ? 1 : 0);
