// fire-suppression.js — scoop-and-drop water bombing over burning pine fronts.
// One job: pure rules, no drawing. The Squallrunner carries a belly tank:
// skim the sea low and slow with the scoop down (X) to fill it, climb to a
// smoking fire front, and release (X again) — the water mass falls with the
// aircraft's velocity, drifts with the squall wind, and lands as a soaking
// ellipse. A direct hit drowns the front; a near miss only knocks it back,
// so a second scoop run finishes the job. Eighteen fronts burn across
// the 9-sortie campaign, two per sortie, reigniting each round as the
// squall drives embers back into the pines, and every one is placed on
// real pine slopes beside the gate line so the detour is a decision.

export const FIRE_FRONT_RADIUS = 270;      // metres of burning slope per front
export const SCOOP_MAX_ALTITUDE = 78;      // skim height: above this the scoop drinks air
export const SCOOP_FILL_SECONDS = 2.4;     // seconds on the step to fill the tank
export const WATER_DROP_BASE_POINTS = 650; // a front fully drowned
export const WATER_NEAR_POINTS = 220;      // a front knocked back, still smoking

// Two fronts per sortie, named like the coast guard names them on the radio.
// Positions sit on land (verified against terrainHeightAt) near the course.
// Each round the same slopes reignite under a new radio name.
const FIRE_COURSES = [
  [
    { name: 'Gullpoint Pines', east: 350, north: 950 },
    { name: 'West Ridge', east: -1500, north: 400 },
  ],
  [
    { name: 'Harbour Heights', east: 4700, north: 3350 },
    { name: 'Town Island Crown', east: 5450, north: 3950 },
  ],
  [
    { name: 'Volcano Shoulder', east: -3400, north: 4800 },
    { name: 'Ember Shore', east: -1800, north: 800 },
  ],
];
const FIRE_ROUND_NAMES = [
  ['Gullpoint Pines', 'West Ridge', 'Harbour Heights', 'Town Island Crown', 'Volcano Shoulder', 'Ember Shore'],
  ['Gullpoint Reignition', 'West Ridge Crown Fire', 'Harbour Heights II', 'Town Island Roofline', 'Volcano Shoulder II', 'Ember Shore II'],
  ['Gullpoint Night Fire', 'West Ridge Inferno', 'Harbour Heights Night', 'Town Island Crown II', 'Volcano Shoulder III', 'Ember Shore Finale'],
];
export const FIRE_FRONTS_BY_SORTIE = [0, 1, 2].flatMap((round) =>
  FIRE_COURSES.map((fronts, course) =>
    fronts.map((front, i) => ({ ...front, name: FIRE_ROUND_NAMES[round][course * 2 + i] }))));

export function buildFireFronts(sortieIndex) {
  return FIRE_FRONTS_BY_SORTIE[sortieIndex].map((front, index) => ({
    ...front,
    index,
    radius: FIRE_FRONT_RADIUS,
    intensity: 1,        // 1 = roaring, 0.45 = knocked back, 0 = out
    extinguished: false,
    dropsHit: 0,
  }));
}

// The belly tank: 0 empty .. 1 full, plus scoop state for the HUD gauge.
export function createWaterTank(fillSeconds = SCOOP_FILL_SECONDS) {
  return { level: 0, scooping: false, scoopTimer: 0, dropsReleased: 0, scoopsCompleted: 0, fillSeconds };
}

// Can the scoop drink here? Low over open water, fast enough to stay on the
// step, slow enough not to tear the scoop off. Returns a reason string the
// HUD can shout, or 'ready'.
export function scoopReadiness(plane, groundBelow) {
  if (groundBelow > 2) return 'over-land';
  if (plane.alt > SCOOP_MAX_ALTITUDE) return 'too-high';
  if (plane.speed < 34) return 'too-slow';
  if (plane.speed > 92) return 'too-fast';
  return 'ready';
}

// Advance an open scoop. Returns 'filled' on the tick the tank tops out.
export function stepScoop(tank, plane, groundBelow, dt) {
  if (!tank.scooping) return null;
  if (scoopReadiness(plane, groundBelow) !== 'ready') {
    tank.scooping = false;
    tank.scoopTimer = 0;
    return 'scoop-broken';
  }
  tank.scoopTimer += dt;
  tank.level = Math.min(1, tank.scoopTimer / (tank.fillSeconds || SCOOP_FILL_SECONDS));
  // Drag of the scoop in the water: the price of a free tankful.
  plane.speed = Math.max(30, plane.speed - dt * 3.2);
  if (tank.level >= 1) {
    tank.scooping = false;
    tank.scoopTimer = 0;
    tank.scoopsCompleted++;
    return 'filled';
  }
  return null;
}

// Release the tank: a coherent water mass that breaks into a soaking rain
// sheet as it falls. Heavier than a buoy, so it keeps the aircraft's throw.
export function releaseWaterDrop(plane, tank) {
  const load = tank.level;
  tank.level = 0;
  tank.scooping = false;
  tank.dropsReleased++;
  return {
    east: plane.east, north: plane.north, alt: plane.alt - 6,
    vEast: Math.sin(plane.heading) * plane.speed,
    vNorth: Math.cos(plane.heading) * plane.speed,
    vAlt: Math.min(0, plane.verticalSpeed || 0),
    load, falling: true, splashAge: 0, spread: 26,
  };
}

// Advance one water drop. Returns 'splash' when it hits ground or sea.
export function stepWaterDrop(drop, wind, groundHeightAt, dt) {
  if (!drop.falling) {
    drop.splashAge += dt;
    return null;
  }
  const drag = Math.exp(-dt * 0.34);
  drop.vEast = drop.vEast * drag + Math.sin(wind.heading) * wind.speed * dt * 0.5;
  drop.vNorth = drop.vNorth * drag + Math.cos(wind.heading) * wind.speed * dt * 0.5;
  drop.vAlt -= 30 * dt;
  if (drop.vAlt < -52) drop.vAlt = -52;
  drop.east += drop.vEast * dt;
  drop.north += drop.vNorth * dt;
  drop.alt += drop.vAlt * dt;
  drop.spread = Math.min(150, drop.spread + dt * 34); // the sheet widens as it falls
  const ground = Math.max(0, groundHeightAt(drop.east, drop.north));
  if (drop.alt <= ground + 2) {
    drop.alt = ground + 2;
    drop.falling = false;
    drop.splashAge = 0;
    return 'splash';
  }
  return null;
}

// Score a splash against the fronts. Inside the burning radius the front is
// drowned outright; inside 1.6x it is knocked back to a smoking 45% and one
// more soaking finishes it. Accuracy and a full tank both pay.
export function scoreWaterSplash(drop, fronts) {
  let best = null;
  for (const front of fronts) {
    if (front.extinguished) continue;
    const dist = Math.hypot(drop.east - front.east, drop.north - front.north);
    if (dist <= front.radius * 1.6 && (!best || dist < best.dist)) best = { front, dist };
  }
  if (!best) return null;
  const { front, dist } = best;
  front.dropsHit++;
  const direct = dist <= front.radius || front.intensity < 0.6;
  if (direct) {
    front.intensity = 0;
    front.extinguished = true;
    const accuracy = Math.max(0, 1 - dist / (front.radius * 1.6));
    return {
      front, dist, extinguished: true,
      points: WATER_DROP_BASE_POINTS + Math.round(350 * accuracy * Math.max(0.4, drop.load)),
    };
  }
  front.intensity = 0.45;
  return { front, dist, extinguished: false, points: WATER_NEAR_POINTS };
}

// Where a drop released now would land, for the fire aim marker.
export function predictWaterSplash(plane, wind, groundHeightAt) {
  const ghostTank = { level: 1, scooping: false, dropsReleased: 0 };
  const ghost = releaseWaterDrop(plane, ghostTank);
  for (let i = 0; i < 300 && ghost.falling; i++) stepWaterDrop(ghost, wind, groundHeightAt, 1 / 12);
  return { east: ghost.east, north: ghost.north };
}

export function nearestBurningFront(fronts, plane, maxDist) {
  let best = null;
  for (const front of fronts) {
    if (front.extinguished) continue;
    const dist = Math.hypot(plane.east - front.east, plane.north - front.north);
    if (dist < maxDist && (!best || dist < best.dist)) best = { front, dist };
  }
  return best;
}
