// What the map boards call the rooms on each floor. at: any open cell in the room; kind: see Wayfinding. A room that
// isn't here is hatched on the map and has no name (STAFF ONLY in the key), so leave out what players should find
// for themselves.
export const ROOMS = {
  0: [
    { at: [24, 5], text: 'LOBBY', kind: 'hall', big: true, box: [10, 1, 36, 11] }, { at: [38, 18], text: 'RECEPTION', kind: 'hall', box: [30, 13, 46, 22] }, { at: [36, 32], text: 'LOADING' },
    { at: [12, 35], text: 'KITCHEN' }, { at: [21, 35], text: 'STAFF CAFE' }, { at: [3, 40], text: 'LOCKERS', box: [1, 36, 4, 41] }, { at: [20, 40], text: 'BACK HALL', kind: 'hall', box: [6, 39, 28, 41] }, { at: [20, 29], text: 'SERVICE HALL', kind: 'hall', box: [18, 29, 28, 30] },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
  '-1': [
    { at: [8, 4], text: 'PARKING', kind: 'hall', big: true, box: [1, 1, 16, 17] }, { at: [6, -8], text: 'PARKING NORTH', kind: 'hall', big: true, box: [1, -15, 19, -1] }, { at: [24, 11], text: 'ELEVATORS', kind: 'hall' },
    { at: [17, -12], text: 'FOUNTAIN PUMPS' }, { at: [22, -14], text: 'TENANT STORAGE' }, { at: [41, -12], text: 'BIKE ROOM' }, { at: [35, -8], text: 'SERVICE TUNNEL', kind: 'tunnel' },
    { at: [26, -8], text: 'SERVICE TUNNEL', kind: 'tunnel' }, { at: [28, -3], text: 'WORKSHOP' }, { at: [39, -3], text: 'ROAD SALT' }, { at: [45, 25], text: 'BOOTH' },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
  '-2': [
    { at: [35, 5], text: 'GENERATOR', big: true }, { at: [6, 5], text: 'ELECTRICAL' }, { at: [5, 20], text: 'BOILER ROOM' }, { at: [22, 10], text: 'CORRIDOR', kind: 'hall' }, { at: [35, 20], text: '', kind: 'hall' },
    { at: [3, -10], text: 'COOLING PLANT' }, { at: [4, -2], text: 'WEST TUNNEL', kind: 'tunnel', box: [1, -3, 12, -1] }, { at: [20, -8], text: 'MIDDLE TUNNEL', kind: 'tunnel', box: [14, -9, 23, -1] }, { at: [40, -2], text: 'EAST TUNNEL', kind: 'tunnel', box: [30, -9, 46, -1] },
    { at: [18, -13], text: 'PIPE STORE' }, { at: [28, -13], text: 'WATER AND POWER IN' }, { at: [23, -3], text: 'WATER TANKS' }, { at: [36, -10], text: 'OLD STORAGE' }, { at: [8, 30], text: '', kind: 'hall' },
    { at: [20, 18], text: 'STAIR A', short: 'A', kind: 'stair' }, { at: [2, 30], text: 'STAIR B', short: 'B', kind: 'stair' }, { at: [24, 15], text: '', kind: 'lift' },
  ],
};
