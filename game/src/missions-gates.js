// missions-gates.js — the campaign: 3 sorties, 18 storm gates, 12 thermals,
// 9 rescue wrecks, 3 decks.
// One job: define what each sortie asks of the pilot and where its furniture sits.
// Sortie 1 teaches gates in daylight, sortie 2 forces low flying in a stronger
// squall, sortie 3 is a dusk run to a lit moving deck in rain. Between gates,
// wrecked boats fire red flares: drop a life buoy close enough and the crew
// lives. Fuel, hull and score carry over between sorties; one upgrade is
// chosen after each landing.

export const SORTIES = [
  {
    name: 'Sortie 1 — First Squall',
    brief: 'Thread 6 storm gates over the home island, drop buoys to 3 wrecked boats, then land on Deck KESTREL. Fuel carries over.',
    sky: 'day', windKnots: 9, rain: 0.25, gateRadius: 95,
    gates: [
      [900, 1500, 520], [-600, 2900, 640], [-2400, 2100, 560],
      [-2900, 200, 700], [-1300, -1500, 540], [700, -2100, 600],
    ],
    thermals: [[-1500, 1200], [1600, -600], [-3200, -900], [300, 3400]],
    rescues: [[-1700, 2600], [-2600, -900], [1700, -2900]],
    deck: { name: 'KESTREL', east: 2600, north: -3600, headingDeg: 20, speed: 4.5 },
    start: { east: -700, north: -900, alt: 560, headingDeg: 33 },
  },
  {
    name: 'Sortie 2 — Low Water',
    brief: 'Six low gates over reef and harbour, 3 wrecks calling for buoys. Mind the squall, land on Deck OSPREY under way.',
    sky: 'squall', windKnots: 17, rain: 0.65, gateRadius: 82,
    gates: [
      [1800, 900, 300], [3600, 2400, 260], [5200, 4300, 340],
      [7000, 1800, 280], [6600, -1200, 320], [4200, -3000, 300],
    ],
    thermals: [[2600, 1600], [6000, 3200], [5600, -2200], [3000, -800]],
    rescues: [[2700, 1500], [6400, 600], [4600, -4300]],
    deck: { name: 'OSPREY', east: 3600, north: -5800, headingDeg: 335, speed: 7 },
    start: { east: -400, north: -600, alt: 520, headingDeg: 55 },
  },
  {
    name: 'Sortie 3 — Night Deck',
    brief: 'Dusk, rain, six lit gates round the volcano, 3 last wrecks in the dark water. Bring her home to Deck MERLIN.',
    sky: 'dusk', windKnots: 13, rain: 0.9, gateRadius: 88,
    gates: [
      [-1800, 3600, 720], [-3600, 6200, 880], [-5800, 4200, 760],
      [-5200, 1200, 640], [-2600, -600, 560], [200, -1400, 520],
    ],
    thermals: [[-2600, 5000], [-4800, 2600], [-1400, 400], [1200, -2600]],
    rescues: [[-6100, 2700], [-3900, 300], [1800, -2200]],
    deck: { name: 'MERLIN', east: 3400, north: -3000, headingDeg: 55, speed: 10 },
    start: { east: 600, north: 1800, alt: 760, headingDeg: 318 },
  },
];

export const BUOYS_PER_SORTIE = 4; // 3 wrecks to save, 1 spare drop for a miss

export const CAMPAIGN_TOTALS = {
  sorties: SORTIES.length,
  gates: SORTIES.reduce((sum, s) => sum + s.gates.length, 0),
  thermals: SORTIES.reduce((sum, s) => sum + s.thermals.length, 0),
  rescues: SORTIES.reduce((sum, s) => sum + s.rescues.length, 0),
  decks: SORTIES.length,
};

export const UPGRADES = [
  { id: 'tank', name: 'Long-range tank', text: '+45% fuel endurance for the rest of the campaign.' },
  { id: 'hull', name: 'Storm plating', text: 'Hull repaired to full and takes half landing damage.' },
  { id: 'gyro', name: 'Gyro rudder', text: 'Turns bite harder and gusts push you half as much.' },
];

// A gate is a ring standing in a vertical plane facing the previous gate, so the
// pilot always threads it along the course line rather than clipping it sideways.
export function buildGateCourse(sortie) {
  return sortie.gates.map(([east, north, alt], index) => {
    const prev = index === 0
      ? [sortie.start.east, sortie.start.north]
      : sortie.gates[index - 1];
    const heading = Math.atan2(east - prev[0], north - prev[1]);
    return { east, north, alt, heading, radius: sortie.gateRadius, passed: false, index };
  });
}

export function buildThermals(sortie) {
  return sortie.thermals.map(([east, north]) => ({ east, north, radius: 260, lift: 14 }));
}

// A wreck is a capsized boat in open water firing a red flare. The buoy must
// splash down inside `radius` metres of it for the crew to reach the ring.
export function buildRescues(sortie) {
  return sortie.rescues.map(([east, north], index) => ({
    east, north, radius: 190, saved: false, index,
    driftHeading: index * 2.1 + sortie.windKnots * 0.05,
  }));
}
