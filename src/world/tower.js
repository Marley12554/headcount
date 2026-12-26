// The building's floors, bottom to top, in one list. Everything that depends on how they're stacked comes from here: the
// stairs, the lift and its buttons, the shafts, what stands outside, where the monster and Clyde can go, the numbers on
// signs and in notes, and whether a saved run fits. A floor's level is its place in the list (the lobby is 0) and it
// stands at y = level * 4, straight on top of the one before it: there are no floors you can't get into.
//
// To drop a floor or move one, change this list. Its door rules are in levels/stairdoors.js, under the same id. What the
// list can't settle is the story: the key or card that was on a floor that's gone, and the notes that speak of it.
//   file: the floor's def in src/levels (still named after the floors' numbers in the old 20-storey tower)
//   lift: the lift stops there   card: it needs the blue card   bmu: it has a window behind the platform's drop
export const STACK = [
  { id: 'b2', file: 'b2', lift: true },                                // mechanical
  { id: 'b1', file: 'b1', lift: true },                                // parking
  { id: 'lobby', file: 'lobby', lift: true },
  { id: 'claims', file: 'f4', lift: true, bmu: true },
  { id: 'records', file: 'f8', lift: true, card: true, bmu: true },
  { id: 'people', file: 'f11', lift: true, card: true, bmu: true },    // People & Culture
  { id: 'data', file: 'f15' },                                         // the data center (a solid north wall)
  { id: 'exec', file: 'f19', bmu: true },
  { id: 'roof', file: 'roof' },
];
const GROUND = STACK.findIndex((f) => f.id === 'lobby');
STACK.forEach((f, i) => { f.level = i - GROUND; });
// a floor's level by its id. One that isn't in the building is NaN: no level equals it, nor is above or below it
export const levelOfFloor = (id) => { const f = STACK.find((q) => q.id === id); return f ? f.level : NaN; };
const levels = (fn) => STACK.filter(fn).map((f) => f.level);
export const CLAIMS = levelOfFloor('claims'), RECORDS = levelOfFloor('records'), PEOPLE = levelOfFloor('people');
export const DATA = levelOfFloor('data'), EXEC = levelOfFloor('exec'), ROOF = levelOfFloor('roof'), ROOF_Y = ROOF * 4;
export const BOTTOM_FLOOR = STACK[0].level, TOP = ROOF - 1;     // the lowest floor, and the highest one under the roof
export const LIFT = levels((f) => f.lift), LIFT_TOP = Math.max(...LIFT), CARD = levels((f) => f.card); // (the lift's floors are all together at the bottom)
export const BMU = levels((f) => f.bmu).reverse();              // on the way down
export const UPPER = levels((f) => f.level > 0 && f.level < ROOF);
// what a floor is called on signs and buttons and in notes
export const floorName = (L) => (L >= ROOF ? 'R' : L === 0 ? 'L' : L < 0 ? 'B' + -L : String(L + 1));
export const LIFT_SIGN = `ELEVATOR 1  ${floorName(BOTTOM_FLOOR)} – ${floorName(LIFT_TOP)}`, CARD_SIGN = CARD.map(floorName).join(' · ');
// how many floors the building says it has, in words
export const FLOORS_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][ROOF];
// which building a saved run belongs to
export const STACK_ID = STACK.map((f) => f.id).join();
