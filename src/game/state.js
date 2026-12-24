// Shared game state and references
export const G = {
  t: 0, dt: 0,
  state: 'loading',
  flags: {},
  inv: {},           // id -> {name, desc}
  invOrder: [],
  scene: null, cam: null, renderer: null, audio: null, ui: null, world: null, player: null, monster: null, director: null,
  flashlight: null, lights: null, interact: null,
  debug: false,
  deaths: 0,
  checkpoint: null,
  secrets: {},
  noises: [], // {x,y,z,r,t,level}
  setFlag(k, v = true) { this.flags[k] = v; },
  flag(k) { return !!this.flags[k]; },
  got: [], used: [], begun: false, // everything ever picked up, everything used up, and whether this run has got anywhere (see save.js)
  give(id, name, desc = '') { if (!this.got.includes(id)) this.got.push(id); if (!this.inv[id]) { this.inv[id] = { name, desc }; this.invOrder.push(id); } },
  has(id) { return !!this.inv[id]; },
  take(id) { if (this.inv[id] && !this.used.includes(id)) this.used.push(id); delete this.inv[id]; this.invOrder = this.invOrder.filter((x) => x !== id); },
  // noise events for the monster: radius in meters
  // src: who made it ('partner' for the AI partner's steps and doors; nothing for yours)
  noiseSrc: null,
  noise(x, y, z, r, kind = 'generic') {
    this.noises.push({ x, y, z, r, t: this.t, kind, level: Math.round(y / 4), src: this.noiseSrc });
    if (this.noises.length > 30) this.noises.shift();
  },
};
export const levelY = (L) => L * 4;
export const levelOf = (y) => Math.round(y / 4);
export const floorName = (L) => (L === -2 ? 'B2' : L === -1 ? 'B1' : L === 0 ? 'L' : L >= 20 ? 'R' : String(L + 1));
