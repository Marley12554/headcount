// Things that are only put together the first time they're needed: a hand on a door, a splinter off a board. Made and drawn for the
// first time in the middle of play, they stop the picture while the graphics chip gets its shaders and shapes. So whoever makes one
// says so here, and it's made while the game loads and drawn with everything else (main.js, warmUp).
// make() makes it; anything it gives back is only for that drawing, and is taken away again
const LIST = [];
export const ready = (make) => { LIST.push(make); };
export async function makeReady(scene, breathe) { const tmp = []; for (const make of LIST) { const o = make(); if (o) for (const q of [].concat(o)) if (!q.parent) { scene.add(q); tmp.push(q); } await breathe(); } LIST.length = 0; return () => { for (const q of tmp) scene.remove(q); }; }
