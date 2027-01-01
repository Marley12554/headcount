// Its bones, stood at rest: where each one starts and ends (metres; x to its left, y up, z ahead), which way its side faces.
// Shared by the game (hulk.js poses them) and by tools/bakehulk.mjs, which grows the body round them (hulk.bin).
export const K = 1.1; // the lot, scaled up from the size it was drawn at
const v = (x, y, z) => [x * K, y * K, z * K];
export const J = {
  hips: v(0, 1.02, -0.04), spine: v(0, 1.22, -0.05), chest: v(0, 1.48, -0.05), neck: v(0, 1.92, 0.08), neck2: v(0, 1.95, 0.32), head: v(0, 1.84, 0.52), faceC: v(0, 1.85, 0.72),
};
for (const [s, n] of [[1, 'L'], [-1, 'R']]) Object.assign(J, {
  ['clav' + n]: v(s * 0.10, 1.80, 0.0), ['sh' + n]: v(s * 0.33, 1.78, -0.02), ['el' + n]: v(s * 0.52, 1.20, -0.05), ['wr' + n]: v(s * 0.58, 0.62, 0.06), ['kn' + n]: v(s * 0.595, 0.42, 0.10),
  ['hip' + n]: v(s * 0.15, 0.98, -0.04), ['knee' + n]: v(s * 0.20, 0.54, 0.07), ['ank' + n]: v(s * 0.20, 0.11, -0.05), ['toe' + n]: v(s * 0.215, 0.05, 0.16),
});
// fingers: base, middle joint, tip. The palm faces in, so they stand in a row front to back; the thumb ahead of them
export const FING = []; for (let i = 0; i < 4; i++) FING.push([v(0.600, 0.415 - (i === 3 ? 0.015 : 0) - (i === 0 ? 0.01 : 0), 0.10 + (1.5 - i) * 0.052), v(0.605, 0.285 + (i === 3 ? 0.03 : 0), 0.115 + (1.5 - i) * 0.058), v(0.595, 0.155 + (i === 3 ? 0.06 : i === 0 ? 0.02 : 0), 0.125 + (1.5 - i) * 0.06)]);
export const THUMB = [v(0.575, 0.53, 0.155), v(0.545, 0.43, 0.235), v(0.525, 0.33, 0.265)];
// the bones in order: name, from, to (what they point along), parent (for the weights: skin only stretches between neighbours)
export const BONES = [
  ['hips', J.hips, J.spine, null], ['spine', J.spine, J.chest, 'hips'], ['chest', J.chest, J.neck, 'spine'], ['neck', J.neck, J.neck2, 'chest'], ['neck2', J.neck2, J.head, 'neck'], ['head', J.head, J.faceC, 'neck2'],
  ['jaw', [0, J.head[1] - 0.01 * K, J.head[2] + 0.06 * K], J.faceC, 'head'],
];
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  const m = (p) => [p[0] * s, p[1], p[2]];
  BONES.push(['up' + n, J['sh' + n], J['el' + n], 'chest'], ['fo' + n, J['el' + n], J['wr' + n], 'up' + n], ['ha' + n, J['wr' + n], J['kn' + n], 'fo' + n]);
  FING.forEach((f, i) => { BONES.push([`f${i}a${n}`, m(f[0]), m(f[1]), 'ha' + n], [`f${i}b${n}`, m(f[1]), m(f[2]), `f${i}a${n}`]); });
  BONES.push(['ta' + n, m(THUMB[0]), m(THUMB[1]), 'ha' + n], ['tb' + n, m(THUMB[1]), m(THUMB[2]), 'ta' + n]);
  BONES.push(['th' + n, J['hip' + n], J['knee' + n], 'hips'], ['si' + n, J['knee' + n], J['ank' + n], 'th' + n], ['ft' + n, J['ank' + n], J['toe' + n], 'si' + n]);
}
export const IX = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
// the face, about the head's own joint (so it can be found without the mesh): eyes, the row of its teeth
export const EYES = [[0.0445 * K, 0.031 * K, 0.128 * K], [-0.0445 * K, 0.028 * K, 0.128 * K]], EYE_R = 0.0150 * K;
// its teeth: how high they run at each distance from the middle, and how far out the row stands there
export const grinY = (x) => (-0.092 + 1.6 * x * x), grinZ = (x) => 0.207 - 9 * x * x, GRIN_W = 0.060;
