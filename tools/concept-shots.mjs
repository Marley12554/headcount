import { open } from '/home/claude/headcount/tools/harness.mjs';
const { page, ev, shot, close } = await open({ w: 960, h: 540 });
await ev(() => { const G = __G; G.game.startHeadless(); G.director.cool = 1e9; G.monster.active = false;
  G.monster.group && (G.monster.group.visible = false);
  window.C = new G.Concept(); G.scene.add(C.group); });
const set = async (fn, arg, name) => {
  const info = await ev(fn, arg); if (info) console.log(name, info);
  await page.waitForTimeout(1800); await shot(name);
};
const prep = `const G = __G, C = window.C, F = 12; const eye = () => G.player.eyePos(new (G.THREE.Vector3)());
  const look = () => { for (let i = 0; i < 20; i++) G.game.sim(1 / 30); };`;
// 1 close up, straight at the camera, flashlight off
await set(new Function('a', prep + `G.flashlight.toggle(false); C.group.visible = true;
  C.group.position.set(23.5, F - 0.5, 9.6); C.group.rotation.set(0, 0, 0); C.pose();
  G.game.tp(23.56, F, 10.22, 0); look(); G.game.aim(23.56, F + 1.56, 9.68); C.track(eye()); return 'ok';`), 0, 'c1');
// 2,3 eyes follow: head still, camera off to each side
for (const [k, side] of [[2, -1], [3, 1]]) await set(new Function('a', prep + `
  const ang = a * 0.6, r = 0.75; G.game.tp(23.55 + Math.sin(ang) * r, F, 9.68 + Math.cos(ang) * r, 0); look();
  G.game.aim(23.56, F + 1.56, 9.68); C.track(eye()); return 'side ' + a;`), side, 'c' + k);
// 4 office doorway, mid distance, peeking round the jamb
await set(new Function('a', prep + `const f = G.world.floors.get(3), d = f.doors[4]; d.open(11.6, 25, 50, true); look();
  C.group.position.set(12.0, F - 0.32, 27.35); C.group.rotation.set(0, Math.PI, -0.08); C.pose({ roll: -1.2, yaw: 0.4 });
  
  G.game.tp(11.85, F, 23.7, Math.PI); look(); G.game.aim(11.75, F + 1.55, 27.0); C.track(eye()); return 'door';`), 0, 'c4');
// 5 over a cubicle wall
await set(new Function('a', prep + `
  C.group.position.set(22.6, F - 0.55, 2.7); C.group.rotation.set(0, 0, 0); C.pose({ roll: -0.32 });
  G.game.tp(22.5, F, 6.1, 0); look(); G.game.aim(22.6, F + 1.45, 3.0); C.track(eye()); return 'cubicle';`), 0, 'c5');
// 6 under the flashlight, standing in the open office
await set(new Function('a', prep + `G.flashlight.toggle(true);
  C.group.position.set(23.5, F, 9.2); C.group.rotation.set(0, 0, 0); C.pose();
  G.game.tp(23.7, F, 12.6, 0); look(); G.game.aim(23.55, F + 1.6, 9.2); C.track(eye()); return 'flash';`), 0, 'c6');
await close();
