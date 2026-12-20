// missions-gates.js — the campaign: 9 sorties, 54 storm gates, 36 thermals,
// 27 rescue wrecks, 18 fire fronts, 9 cargo crates, 3 moving decks,
// 24 feats and 12 refits, raced against rival ghost Mara Voss with a
// night ILS for the dark deck approaches.
// One job: define what each sortie asks of the pilot and where its
// furniture sits. The campaign flies three storm courses (home island,
// harbour, volcano) over three escalating rounds: round 1 at dawn,
// blue-hour and dusk; round 2 in heavier squall and first darkness;
// round 3 at night, tighter gates, faster decks, Mara at full pace.
// Between gates the pilot works five jobs: buoy drops to flaring
// wrecks, scoop-and-drop water bombing on burning pine fronts
// (fire-suppression.js), underslung crate delivery on the winch
// (cargo-winch.js), chained thermals, and the gate-by-gate duel with
// Mara Voss (rival-ghost.js). Fuel, hull, score, part damage and feats
// carry over; one of 12 refits is chosen after each graded deck
// landing (landing-grade.js), and the night ILS (night-ils.js) guides
// every dark final down its glideslope to the moving deck.

const COURSES = [
  {
    course: 'Home Island',
    gates: [
      [900, 1500, 520], [-600, 2900, 640], [-2400, 2100, 560],
      [-2900, 200, 700], [-1300, -1500, 540], [700, -2100, 600],
    ],
    thermals: [[-1500, 1200], [1600, -600], [-3200, -900], [300, 3400]],
    rescues: [[-1700, 2600], [-2600, -900], [1700, -2900]],
    deck: { name: 'KESTREL', east: 2600, north: -3600, headingDeg: 20, speed: 4.5 },
    start: { east: -700, north: -900, alt: 560, headingDeg: 33 },
    gateRadius: 95, windKnots: 9,
  },
  {
    course: 'Harbour',
    gates: [
      [1800, 900, 300], [3600, 2400, 260], [5200, 4300, 340],
      [7000, 1800, 280], [6600, -1200, 320], [4200, -3000, 300],
    ],
    thermals: [[2600, 1600], [6000, 3200], [5600, -2200], [3000, -800]],
    rescues: [[2700, 1500], [6400, 600], [4600, -4300]],
    deck: { name: 'OSPREY', east: 3600, north: -5800, headingDeg: 335, speed: 7 },
    start: { east: -400, north: -600, alt: 520, headingDeg: 55 },
    gateRadius: 82, windKnots: 17,
  },
  {
    course: 'Volcano',
    gates: [
      [-1800, 3600, 720], [-3600, 6200, 880], [-5800, 4200, 760],
      [-5200, 1200, 640], [-2600, -600, 560], [200, -1400, 520],
    ],
    thermals: [[-2600, 5000], [-4800, 2600], [-1400, 400], [1200, -2600]],
    rescues: [[-6100, 2700], [-3900, 300], [1800, -2200]],
    deck: { name: 'MERLIN', east: 3400, north: -3000, headingDeg: 55, speed: 10 },
    start: { east: 600, north: 1800, alt: 760, headingDeg: 318 },
    gateRadius: 88, windKnots: 13,
  },
];

// Three rounds over the three courses. Each round the light dies a
// little more, the wind rises, the gates shrink, the decks steam
// faster, and Mara Voss flies harder. Round 3 is a night campaign:
// the ILS needles and approach lights earn their keep.
const ROUNDS = [
  {
    skies: ['day', 'squall', 'dusk'], rain: [0.25, 0.65, 0.9],
    windAdd: 0, gateShrink: 0, deckSpeedAdd: 0,
    names: ['Dawn Squall', 'Blue-Hour Harbour', 'Dusk Volcano'],
  },
  {
    skies: ['squall', 'dusk', 'night'], rain: [0.55, 0.8, 1],
    windAdd: 2, gateShrink: 6, deckSpeedAdd: 1,
    names: ['Squall Return', 'Harbour Darkening', 'Volcano Nightfall'],
  },
  {
    skies: ['dusk', 'night', 'night'], rain: [0.75, 1, 1],
    windAdd: 4, gateShrink: 12, deckSpeedAdd: 2,
    names: ['Last Light', 'Night ILS Harbour', 'Storm Night Finale'],
  },
];

const BRIEFS = [
  'Dawn over the home island: thread 6 storm gates against Mara Voss, buoy 3 wrecks, scoop the sea and drown 2 pine fires, winch the village crate to the lighthouse, land on Deck KESTREL.',
  'Blue-hour storm: six low gates over reef and harbour, 3 wrecks, 2 fires on the town island, the harbour engine crate to the hilltop. Beat Mara to Deck OSPREY under way.',
  'Dusk and rain: six lit gates round the volcano, 3 wrecks, fires on the volcano shoulder, the beacon crate to Ember Shore. Bring her home to Deck MERLIN ahead of the crimson Squallhawk.',
  'Round 2 opens in a harder squall: the home-island gates shrink, Mara flies at full pace, 3 fresh wrecks flare and the pines burn again. Deck KESTREL steams faster — catch her.',
  'Harbour at dusk: low gates, town-island fires, a heavier crate, and Mara hunting every split. The ILS needles wake up for the Deck OSPREY final.',
  'Volcano nightfall: lit gates over black slopes, fires glowing on the shoulder, the beacon crate by winch in the dark. Fly the ILS glideslope down to Deck MERLIN.',
  'Last light over the home island: tightest gates yet, 3 wrecks, 2 fires, one crate, and Mara ruthless off your wing. Deck KESTREL in the rain.',
  'Night ILS harbour: six gates in the dark, harbour fires, the engine crate, then a full instrument approach — localizer, glideslope, approach lights — to Deck OSPREY.',
  'Storm night finale: volcano gates in driving rain, Mara at her fastest, fires and wrecks and the last crate, then the ILS final to Deck MERLIN. Win the campaign.',
];

export const SORTIES = ROUNDS.flatMap((round, roundIndex) =>
  COURSES.map((course, courseIndex) => {
    const index = roundIndex * 3 + courseIndex;
    return {
      name: `Sortie ${index + 1} — ${round.names[courseIndex]}`,
      course: course.course,
      round: roundIndex + 1,
      brief: BRIEFS[index],
      sky: round.skies[courseIndex],
      windKnots: course.windKnots + round.windAdd,
      rain: round.rain[courseIndex],
      gateRadius: course.gateRadius - round.gateShrink,
      gates: course.gates,
      thermals: course.thermals,
      rescues: course.rescues,
      deck: {
        ...course.deck,
        headingDeg: course.deck.headingDeg + roundIndex * 4,
        speed: course.deck.speed + round.deckSpeedAdd,
      },
      start: course.start,
    };
  }));

export const BUOYS_PER_SORTIE = 4; // 3 wrecks to save, 1 spare drop for a miss

import { FIRE_FRONTS_BY_SORTIE } from './fire-suppression.js';
import { CARGO_RUNS_BY_SORTIE } from './cargo-winch.js';
import { FEAT_DEFINITIONS } from './landing-grade.js';

export const CAMPAIGN_TOTALS = {
  sorties: SORTIES.length,
  gates: SORTIES.reduce((sum, s) => sum + s.gates.length, 0),
  thermals: SORTIES.reduce((sum, s) => sum + s.thermals.length, 0),
  rescues: SORTIES.reduce((sum, s) => sum + s.rescues.length, 0),
  fireFronts: FIRE_FRONTS_BY_SORTIE.reduce((sum, fronts) => sum + fronts.length, 0),
  cargoCrates: CARGO_RUNS_BY_SORTIE.length,
  feats: FEAT_DEFINITIONS.length,
  refits: 0, // filled from UPGRADES.length below, once the pool is defined
  decks: new Set(SORTIES.map((s) => s.deck.name)).size,
};

// The 12-refit pool: after each landing the deck crew offers three
// unowned refits from this list; every one changes how the aircraft
// actually flies, scoops, winches, races or lands on the ILS.
export const UPGRADES = [
  { id: 'tank', name: 'Long-range tank', text: '+45% fuel endurance for the rest of the campaign.' },
  { id: 'hull', name: 'Storm plating', text: 'Hull repaired to full and takes half landing damage.' },
  { id: 'gyro', name: 'Gyro rudder', text: 'Turns bite harder and gusts push you half as much.' },
  { id: 'scoop', name: 'Scoop pump', text: 'Belly tank fills in 1.6 s on the step instead of 2.4 s.' },
  { id: 'damper', name: 'Winch damper', text: 'The slung crate settles twice as fast after every turn.' },
  { id: 'ilsamp', name: 'ILS amplifier', text: 'Centred ILS approaches pay double grade bonus.' },
  { id: 'tracker', name: 'Ghost tracker', text: 'Beating Mara Voss to a gate pays 225 instead of 150.' },
  { id: 'buoyrack', name: 'Buoy rack', text: 'Two extra life buoys aboard every sortie.' },
  { id: 'foil', name: 'Thermal foil', text: 'Thermals lift 35% harder under your wing.' },
  { id: 'prop', name: 'Storm prop', text: '12% more thrust to climb out of the squall.' },
  { id: 'flaps', name: 'Carrier flaps', text: 'Stall speed drops for slow, controlled deck finals.' },
  { id: 'lights', name: 'Approach lights', text: 'ILS capture range stretches 45% further astern.' },
];

CAMPAIGN_TOTALS.refits = UPGRADES.length;

// Three unowned refits on offer after a landing, rotating through the
// pool so every choice is a real decision, never a repeat.
export function offeredRefits(upgrades, sortieIndex) {
  const unowned = UPGRADES.filter((u) => !upgrades[u.id]);
  if (unowned.length <= 3) return unowned;
  const start = (sortieIndex * 3) % unowned.length;
  return [0, 1, 2].map((i) => unowned[(start + i) % unowned.length]);
}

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
