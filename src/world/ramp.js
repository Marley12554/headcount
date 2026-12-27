// The service ramp, in numbers: where it starts and ends, and at its foot where the apron's walls stand (north, east, south)
// and the posts that guard the shutter's frame. It's for vans (trucks use the dock at the back): tools/vanturn.mjs drives one
// down it and round into the bay.
export const RAMP = { x0: 49.03, x1: 53, z0: 9.6, z1: 26, top: -0.15, bot: -4 };
export const APRON = { n: 26.02, e: 53, s: 34, posts: [[48.0, 28.72, 0.085], [48.0, 33.28, 0.085]] };
export const rampDown = (z) => RAMP.top + (RAMP.bot - RAMP.top) * (z - RAMP.z0) / (RAMP.z1 - RAMP.z0);
