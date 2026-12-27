// What happens in the building, told to whoever wants to know. The monster says what it is doing, the hiding places say who
// goes in and out, and the sound, Clyde and the view listen, without any of them reaching into another.
const all = new Map();
// on(name, fn) -> a function that stops listening
export function on(name, fn) { if (!all.has(name)) all.set(name, new Set()); all.get(name).add(fn); return () => all.get(name).delete(fn); }
export function emit(name, data = {}) {
  const s = all.get(name); if (!s) return;
  for (const fn of s) { try { fn(data); } catch (e) { console.error('event ' + name, e); } }
}
