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

// Harbour town: a grid of little houses on the town island, windows lit at dusk.
export function buildHarbourTown() {
  const rand = makeSeededRandom(90210);
  const houses = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      const east = 3980 + col * 112 + (rand() - 0.5) * 40;
      const north = 2780 + row * 118 + (rand() - 0.5) * 40;
      const ground = terrainHeightAt(east, north);
      if (ground < 4 || ground > 120) continue;
      houses.push({ east, north, ground, tall: 16 + rand() * 30, warm: rand() });
    }
  }
  return houses;
}

// Pine trees scattered on green slopes near the flight lines.
export function buildPineForest() {
  const rand = makeSeededRandom(4711);
  const trees = [];
  for (let i = 0; i < 900; i++) {
    const peak = ISLAND_PEAKS[Math.floor(rand() * ISLAND_PEAKS.length)];
    const angle = rand() * Math.PI * 2;
    const dist = peak[2] * (0.25 + rand() * 0.62);
    const east = peak[0] + Math.cos(angle) * dist;
    const north = peak[1] + Math.sin(angle) * dist;
    const ground = terrainHeightAt(east, north);
    if (ground < 16 || ground > 430) continue;
    trees.push({ east, north, ground, tall: 22 + rand() * 26 });
  }
  return trees;
}

// A lighthouse on the home island point and a beacon mast on the volcano shoulder.
export const LANDMARKS = [
  { name: 'Gullpoint Light', east: 1750, north: 1250, tall: 95, kind: 'lighthouse' },
  { name: 'Volcano Beacon', east: -3550, north: 4550, tall: 70, kind: 'mast' },
  { name: 'Harbour Crane', east: 4900, north: 3050, tall: 80, kind: 'crane' },
];
