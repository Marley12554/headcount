// Builds the tower: floors, stairwell, elevator, exterior.
import { MapDraw } from '../world/mapdraw.js';
import { Floor } from '../world/floor.js';
import { lobby } from './lobby.js';
import { b2 } from './b2.js';
import { f11 } from './f11.js';
import { f19 } from './f19.js';
import { roof } from './roof.js';

import { STACK } from '../world/tower.js';
const DEFS = { b2, lobby, f11, f19, roof };
export const LEVEL_DEFS = STACK.map((f) => DEFS[f.file]); // (what's stacked on what is in world/tower.js)

// in pieces, with a breath between them (see game/inpieces.js)
export async function makeFloor(def, breathe) {
  const q = def.map || {}, m = new MapDraw(q.w, q.h, '.', q); // map: { w, h, x0, z0 }, for a floor bigger than the tower's 48 x 36
  def.draw(m);
  const f = new Floor(def, m);
  for (const it = f.build(); !it.next().done;) await breathe();
  return f;
}
