// plan view of one floor (debug): everything above waist-to-head height hidden, lit flat from above, drawn
// with an orthographic camera looking straight down. usage: node tools/plan.mjs <level> <out.png> [x0 z0 x1 z1]
import { open } from './harness.mjs';
import fs from 'fs';
const L = +process.argv[2], out = process.argv[3];
const box = process.argv.slice(4, 8).map(Number);
const { ev, close } = await open({ w: 1600, h: 1200 });
const data = await ev(([L, box]) => {
  const G = __G, T = G.THREE; G.game.startHeadless(); G.game.powerOn && G.game.powerOn();
  const f = G.world.floors.get(L), y0 = f.y, cut = f.y + 2.3;
  const hidden = [], shown = [];
  for (let p = f.group; p; p = p.parent) if (!p.visible) { p.visible = true; shown.push(p); }
  G.scene.traverse((o) => {
    if (!o.visible) return;
    if (o.isLight) { hidden.push(o); o.visible = false; return; }
    if (!(o.isMesh || o.isInstancedMesh || o.isPoints || o.isSprite)) return;
    let p = o, mine = false; while (p) { if (p === f.group || p.name === 'floor' + L) mine = true; p = p.parent; }
    if (!mine) { hidden.push(o); o.visible = false; return; }
    o.updateWorldMatrix(true, false);
    const bb = new T.Box3().setFromObject(o);
    if (bb.isEmpty() || bb.min.y > cut || bb.max.y < y0 - 0.3) { hidden.push(o); o.visible = false; }
  });
  // big merged meshes (walls, ceilings) span above the cut: clip everything above it instead
  const R = G.renderer.r; R.localClippingEnabled = true; const plane = new T.Plane(new T.Vector3(0, -1, 0), cut);
  R.clippingPlanes = [plane];
  const amb = new T.AmbientLight(0xffffff, 1.6), dl = new T.DirectionalLight(0xffffff, 1.4); dl.position.set(10, 50, 20); dl.castShadow = false;
  G.scene.add(amb); G.scene.add(dl); G.scene.add(dl.target);
  const [x0, z0, x1, z1] = box.length === 4 && !isNaN(box[0]) ? box : [-0.5, -0.5, 48.5, 36.5];
  const W = R.domElement.width, H = R.domElement.height, asp = W / H;
  let w = x1 - x0, h = z1 - z0; if (w / h > asp) h = w / asp; else w = h * asp;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const cam = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 200);
  cam.position.set(cx, y0 + 60, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, y0, cz); cam.updateProjectionMatrix();
  const fog = G.scene.fog; G.scene.fog = null;
  const shadows = R.shadowMap.enabled; R.shadowMap.enabled = false;
  R.setRenderTarget(null); R.render(G.scene, cam);
  const url = R.domElement.toDataURL('image/png');
  R.clippingPlanes = []; R.shadowMap.enabled = shadows; G.scene.fog = fog;
  G.scene.remove(amb); G.scene.remove(dl); for (const o of hidden) o.visible = true; for (const o of shown) o.visible = false;
  return url;
}, [L, box]);
fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
console.log('wrote', out);
await close();
