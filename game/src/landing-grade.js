// landing-grade.js — touchdown grading, per-part damage, feats and debrief.
// One job: judge how the pilot flew, in the open. Every deck touchdown is
// graded S/A/B/C from sink rate, centreline error, speed and heading error;
// the airframe tracks damage per part (prop, wing, hull, scoop, winch) so
// hard flying has named consequences; a feat ledger records the campaign's
// firsts; and after each sortie a WHAT HAPPENED debrief lists, in plain
// words, what the pilot actually did — gates, rescues, fires, cargo, grade.
// The fuel planner projects whether the tank reaches the deck from here.

export const LANDING_GRADES = ['S', 'A', 'B', 'C'];
export const AIRCRAFT_PARTS = ['prop', 'wing', 'hull', 'scoop', 'winch'];
// 24 feats across the 9-sortie campaign: firsts, counts, the Mara Voss
// duel, and the night ILS. Every one is wired to a measured event.
export const FEAT_DEFINITIONS = [
  { id: 'first-gate', name: 'First Thread', text: 'Thread your first storm gate' },
  { id: 'first-rescue', name: 'Crew Saved', text: 'Splash a buoy inside a wreck ring' },
  { id: 'first-scoop', name: 'On The Step', text: 'Fill the belly tank scooping the sea' },
  { id: 'first-fire', name: 'Fire Out', text: 'Drown a burning fire front' },
  { id: 'first-cargo', name: 'Sling Load', text: 'Deliver a crate to its drop ring' },
  { id: 'chain-three', name: 'Thermal Surfer', text: 'Chain three thermals in a row' },
  { id: 'greased', name: 'Greased It', text: 'Earn an S-grade deck landing' },
  { id: 'all-decks', name: 'Three Decks', text: 'Land on KESTREL, OSPREY and MERLIN' },
  { id: 'beat-mara-gate', name: 'First Split', text: 'Beat Mara Voss to a storm gate' },
  { id: 'beat-mara-sortie', name: 'Ghost Beaten', text: 'Beat Mara Voss to the deck' },
  { id: 'beat-mara-thrice', name: 'Crimson Shadow', text: 'Beat Mara to the deck three times' },
  { id: 'ils-centred', name: 'Needles Centred', text: 'Hold a centred, on-slope ILS approach' },
  { id: 'night-landing', name: 'Night Trap', text: 'Land on a deck at night on the ILS' },
  { id: 'gates-ten', name: 'Gate Runner', text: 'Thread 10 storm gates in the campaign' },
  { id: 'gates-twentyfive', name: 'Squall Threader', text: 'Thread 25 storm gates in the campaign' },
  { id: 'gates-all', name: 'All 54 Gates', text: 'Thread every storm gate of the campaign' },
  { id: 'rescues-five', name: 'Lifeboat Wings', text: 'Save 5 wreck crews' },
  { id: 'rescues-ten', name: 'Coast Guardian', text: 'Save 10 wreck crews' },
  { id: 'fires-three', name: 'Water Bomber', text: 'Drown 3 fire fronts' },
  { id: 'fires-six', name: 'Rain Maker', text: 'Drown 6 fire fronts' },
  { id: 'cargo-three', name: 'Winch Hand', text: 'Deliver 3 crates to their rings' },
  { id: 'cargo-six', name: 'Sling Master', text: 'Deliver 6 crates to their rings' },
  { id: 'landings-six', name: 'Deck Regular', text: 'Catch 6 deck landings' },
  { id: 'landings-nine', name: 'Squall Master', text: 'Catch all 9 deck landings' },
];

// Grade a touchdown from the numbers at the moment of contact. S is a
// greased carrier landing; C is "the deck crew felt that one".
export function gradeDeckLanding({ sinkRate, centrelineError, speed, headingErrorDeg }) {
  let score = 100;
  score -= Math.max(0, sinkRate - 2) * 7;          // gentle sink is king
  score -= centrelineError * 0.9;                  // metres off the line
  score -= Math.max(0, speed - 40) * 1.1;          // slow is controlled
  score -= headingErrorDeg * 0.8;                  // crabbed is sloppy
  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade = score >= 88 ? 'S' : score >= 72 ? 'A' : score >= 52 ? 'B' : 'C';
  const verdict = {
    S: 'GREASED — the deck crew applauds',
    A: 'FIRM AND CLEAN — a professional arrival',
    B: 'HEAVY — the airframe felt that one',
    C: 'ROUGH — check the gear before the next launch',
  }[grade];
  return { grade, score, verdict, bonusPoints: score * 6 };
}

// Per-part damage: each part 100 (sound) .. 0 (wrecked). Events name the
// part they hurt, so the debrief can say exactly what broke and why.
export function createPartDamage() {
  const parts = {};
  for (const part of AIRCRAFT_PARTS) parts[part] = 100;
  return parts;
}

export function damagePart(parts, part, amount) {
  if (!(part in parts)) return parts;
  parts[part] = Math.max(0, Math.min(100, parts[part] - amount));
  return parts;
}

export function worstPart(parts) {
  let worst = null;
  for (const part of AIRCRAFT_PARTS) {
    if (!worst || parts[part] < parts[worst]) worst = part;
  }
  return { part: worst, health: Math.round(parts[worst]) };
}

// A damaged scoop fills slowly; a damaged winch swings wilder. Named
// consequences, not a single anonymous hull number.
export function partPerformance(parts) {
  return {
    scoopFillFactor: 0.45 + 0.55 * (parts.scoop / 100),
    winchSwingFactor: 1.6 - 0.6 * (parts.winch / 100),
    propThrustFactor: 0.7 + 0.3 * (parts.prop / 100),
  };
}

// Fuel planner: will this tank reach the deck, with what reserve? Uses the
// same burn model as aircraft-physics so the projection never lies.
export function planFuelToDeck(plane, deck, upgrades) {
  const dist = Math.hypot(deck.east - plane.east, deck.north - plane.north);
  const cruiseSpeed = 66;
  const seconds = dist / cruiseSpeed;
  const burnPerSecond = 0.72 * (upgrades && upgrades.tank ? 0.115 : 0.17);
  const fuelNeeded = seconds * burnPerSecond;
  const reserve = plane.fuel - fuelNeeded;
  return {
    distanceKm: +(dist / 1000).toFixed(1),
    minutesToDeck: +(seconds / 60).toFixed(1),
    fuelNeeded: +fuelNeeded.toFixed(1),
    reserveOnArrival: +reserve.toFixed(1),
    verdict: reserve > 18 ? 'COMFORTABLE' : reserve > 6 ? 'TIGHT' : reserve > 0 ? 'FUMES' : 'SHORT — RIDE A THERMAL',
  };
}

// Feat ledger: unlock once, announce once, list in the debrief.
export function createFeatLedger() {
  return { unlocked: {}, order: [] };
}

export function unlockFeat(ledger, featId) {
  if (ledger.unlocked[featId]) return null;
  const definition = FEAT_DEFINITIONS.find((feat) => feat.id === featId);
  if (!definition) return null;
  ledger.unlocked[featId] = true;
  ledger.order.push(featId);
  return definition;
}

export function featCount(ledger) {
  return ledger.order.length;
}

// WHAT HAPPENED: the per-sortie debrief, built only from measured facts.
export function buildSortieDebrief(facts) {
  const lines = [];
  lines.push(`Gates threaded ${facts.gatesPassed}/${facts.gatesTotal} · rescues ${facts.rescuesSaved}/${facts.rescuesTotal}`);
  lines.push(`Fire fronts drowned ${facts.firesOut}/${facts.firesTotal} · cargo ${facts.cargoDelivered ? 'delivered' : 'not delivered'}`);
  if (facts.rivalLabel) lines.push(`Rival ghost: ${facts.rivalLabel}`);
  if (facts.ilsQuality > 0) lines.push(`Night ILS approach quality ${Math.round(facts.ilsQuality * 100)}% centred/on-slope`);
  if (facts.landingGrade) {
    lines.push(`Deck ${facts.deckName} landing grade ${facts.landingGrade.grade} (${facts.landingGrade.score}/100) — ${facts.landingGrade.verdict}`);
  }
  lines.push(`Fuel on arrival ${Math.round(facts.fuel)}% · planner said ${facts.fuelPlan.verdict} (${facts.fuelPlan.reserveOnArrival}% reserve)`);
  const worst = worstPart(facts.parts);
  lines.push(worst.health >= 92
    ? 'Airframe sound — no part below 92%'
    : `Worst part: ${worst.part} at ${worst.health}% — the deck crew is on it`);
  if (facts.bestChain > 1) lines.push(`Best thermal chain ×${facts.bestChain}`);
  lines.push(`Feats unlocked so far: ${facts.featsUnlocked}/${FEAT_DEFINITIONS.length}`);
  return lines;
}
