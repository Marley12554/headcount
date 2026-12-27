// Places to hide in: a list of them, and which one you're in. (Put up by each floor; see hide() below.)
import { G } from './state.js';
export const HIDING = { spots: [], inside: null, state: 'out', t: 0 }; // state: 'out' | 'entering' | 'in' | 'leaving'
G.hiding = HIDING;
export const spotsOn = (level) => HIDING.spots.filter((s) => s.level === level);
// out of sight altogether: shut in, and not on the way in or out
export const hidden = () => (HIDING.state === 'in' ? HIDING.inside : null);
