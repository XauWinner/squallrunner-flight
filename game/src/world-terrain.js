// world-terrain.js — the squall coast: seeded islands, sea floor, height queries.
// One job: answer "how high is the ground here, and what is it made of?"
// The coast is deterministic from a seed so every sortie flies the same recognisable
// archipelago: a long green home island, a snow-capped volcano, a harbour town
// island, and a scatter of reef islets in a storm sea.

export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return ((state >>> 0) / 4294967296);
  };
}

// Island peaks: [east metres, north metres, radius metres, peak height metres, kind]
export const ISLAND_PEAKS = [
  [0, 0, 2600, 420, 'home'],        // home island: green ridges above the harbour
  [-4200, 5200, 3000, 980, 'volcano'], // snow-capped volcano, the north landmark
  [5200, 3800, 2200, 300, 'town'],  // harbour town island with lit windows
  [6800, -2600, 1900, 260, 'pine'],
  [-5600, -3400, 2100, 340, 'pine'],
  [2400, 8600, 1800, 240, 'reef'],
  [-1800, -8200, 2300, 380, 'home'],
  [9200, 7200, 2000, 300, 'pine'],
  [-9200, 900, 1700, 220, 'reef'],
  [1200, -5200, 1400, 170, 'reef'],
];

function valueNoise(x, z) {
  // Smooth deterministic noise from integer lattice hashing (no tables, no assets).
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const smooth = (t) => t * t * (3 - 2 * t);
  const hash = (a, b) => {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  };
  const u = smooth(xf), v = smooth(zf);
  const top = hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u;
  const bot = hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u;
  return top * (1 - v) + bot * v;
}

export function terrainHeightAt(east, north) {
  let height = -38; // sea floor, safely below the waves
  for (const [cx, cz, radius, peak] of ISLAND_PEAKS) {
    const dx = east - cx, dz = north - cz;
    const dist = Math.hypot(dx, dz);
    if (dist > radius * 1.6) continue;
    const falloff = Math.max(0, 1 - dist / radius);
    const ridge = valueNoise(east / 620 + cx * 0.001, north / 620) * 0.5
      + valueNoise(east / 210, north / 210 + cz * 0.001) * 0.28;
    height = Math.max(height, peak * Math.pow(falloff, 1.25) * (0.72 + ridge) - 26);
  }
  return height;
}

export function terrainKindAt(east, north, height) {
  if (height <= 2) return 'sea';
  if (height < 14) return 'sand';
  if (height > 620) return 'snow';
  if (height > 380) return 'rock';
  // Town island gets streets-and-roofs colouring on its low ground.
  const townDist = Math.hypot(east - 5200, north - 3800);
  if (townDist < 1500 && height < 130) return 'town';
  return valueNoise(east / 340, north / 340) > 0.52 ? 'pine' : 'grass';
}

export const TERRAIN_COLOURS = {
  sea:   [24, 84, 112],
  sand:  [214, 188, 128],
  grass: [74, 140, 72],
  pine:  [38, 96, 58],
  town:  [148, 128, 104],
  rock:  [110, 104, 102],
  snow:  [238, 244, 248],
};

// Harbour town: a grid of little houses on the town island, windows lit at
// dusk, roofs painted the colours of a fishing port. A second, smaller
// village clings to the home island shore under the flight line.
export function buildHarbourTown() {
  const rand = makeSeededRandom(90210);
  const houses = [];
  const roofs = ['#b5502f', '#8c3b2e', '#c96f35', '#5d7d8c', '#a03d34', '#7a4a38'];
  const walls = ['#e8dcc4', '#d9c9a8', '#cfd8dc', '#e4cdb0', '#c9b18c', '#b8c8cc'];
  const addHouse = (east, north) => {
    const ground = terrainHeightAt(east, north);
    if (ground < 4 || ground > 120) return;
    houses.push({
      east, north, ground, tall: 34 + rand() * 52, wide: 44 + rand() * 30,
      warm: rand(), roof: roofs[Math.floor(rand() * roofs.length)],
      wall: walls[Math.floor(rand() * walls.length)],
    });
  };
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 15; col++) {
      addHouse(3920 + col * 104 + (rand() - 0.5) * 38,
        2720 + row * 110 + (rand() - 0.5) * 38);
    }
  }
  // Village on the home island's east shore, right under the sortie 1
  // line from the start to gate 1 and the Gullpoint lighthouse.
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 10; col++) {
      addHouse(1180 + col * 98 + (rand() - 0.5) * 34,
        -980 + row * 104 + (rand() - 0.5) * 34);
    }
  }
  // Ember shore hamlet on the volcano island, under the sortie 3 line.
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 7; col++) {
      addHouse(-2150 + col * 96 + (rand() - 0.5) * 32,
        420 + row * 100 + (rand() - 0.5) * 32);
    }
  }
  return houses;
}

// The working harbour on the town island shore: a stone quay, two container
// cranes, stacked cargo boxes and a breakwater with a small light. Static
// data; the renderer animates the crane jibs and the light.
export const HARBOUR = {
  quayEast: 4520, quayNorth: 2620, quayHeading: 0.7,
  cranes: [
    { east: 4450, north: 2700, tall: 168, phase: 0 },
    { east: 4680, north: 2520, tall: 148, phase: 2.4 },
  ],
  containers: (() => {
    const rand = makeSeededRandom(5150);
    const colours = ['#c8433a', '#2e7da8', '#e8a33a', '#3f9e63', '#7d5ba6', '#d96c2c'];
    const boxes = [];
    for (let i = 0; i < 26; i++) {
      boxes.push({
        east: 4380 + rand() * 420, north: 2440 + rand() * 340,
        stack: 1 + Math.floor(rand() * 3),
        colour: colours[Math.floor(rand() * colours.length)],
        heading: 0.7 + (rand() - 0.5) * 0.3,
      });
    }
    return boxes;
  })(),
};

// Pine trees scattered on green slopes near the flight lines.
export function buildPineForest() {
  const rand = makeSeededRandom(4711);
  const trees = [];
  for (let i = 0; i < 1500; i++) {
    const peak = ISLAND_PEAKS[Math.floor(rand() * ISLAND_PEAKS.length)];
    const angle = rand() * Math.PI * 2;
    const dist = peak[2] * (0.25 + rand() * 0.62);
    const east = peak[0] + Math.cos(angle) * dist;
    const north = peak[1] + Math.sin(angle) * dist;
    const ground = terrainHeightAt(east, north);
    if (ground < 16 || ground > 430) continue;
    trees.push({ east, north, ground, tall: 52 + rand() * 58, tone: rand() });
  }
  return trees;
}

// A lighthouse on the home island point and a beacon mast on the volcano shoulder.
export const LANDMARKS = [
  { name: 'Gullpoint Light', east: 1750, north: 1250, tall: 165, kind: 'lighthouse' },
  { name: 'Volcano Beacon', east: -3550, north: 4550, tall: 84, kind: 'mast' },
];

// Fishing boats working the channels between islands. Each sails a straight
// leg and turns for home at the end of it; positions are a pure function of
// time so the world is identical for every pilot.
export const BOATS = [
  { east: 2400, north: 600, heading: 0.5, speed: 7, leg: 2600, colour: '#c8433a' },
  { east: -1400, north: 3800, heading: 0.2, speed: 6, leg: 2600, colour: '#2e7da8' },
  // Works the channel past the sortie 2 rescue wreck, so a boat is on
  // station where the buoy drops happen.
  { east: 6650, north: 1450, heading: 3.05, speed: 7, leg: 1800, colour: '#e8a33a' },
  { east: 1200, north: -3400, heading: 1.4, speed: 6.5, leg: 2400, colour: '#3f9e63' },
  { east: -4600, north: -1800, heading: 0.9, speed: 7.5, leg: 2800, colour: '#e8eef2' },
  { east: 7600, north: 4200, heading: 2.8, speed: 6, leg: 2000, colour: '#d96c2c' },
  { east: -800, north: 5600, heading: 0, speed: 7, leg: 2600, colour: '#7d5ba6' },
  { east: 3400, north: -1600, heading: 3.6, speed: 8.5, leg: 2200, colour: '#b5502f' },
];

export function boatPositionAt(boat, time) {
  const cycle = (time * boat.speed) % (boat.leg * 2);
  const along = cycle < boat.leg ? cycle : boat.leg * 2 - cycle;
  const heading = cycle < boat.leg ? boat.heading : boat.heading + Math.PI;
  return {
    east: boat.east + Math.sin(boat.heading) * along,
    north: boat.north + Math.cos(boat.heading) * along,
    heading, colour: boat.colour,
  };
}

// Gull flocks circling the thermals and the harbour: pure function of time.
export const FLOCKS = [
  { east: -1500, north: 1200, alt: 620, radius: 340, count: 9, phase: 0 },
  { east: 4600, north: 2900, alt: 420, radius: 420, count: 11, phase: 2.1 },
  { east: 1750, north: 1250, alt: 380, radius: 300, count: 7, phase: 4.0 },
  { east: -4800, north: 2600, alt: 780, radius: 380, count: 9, phase: 1.2 },
  { east: 5600, north: -2200, alt: 500, radius: 360, count: 8, phase: 5.3 },
];

// The volcano summit: smoke source and the glow in the crater.
export const VOLCANO = { east: -4200, north: 5200, summitAlt: 905 };
