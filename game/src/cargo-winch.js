// cargo-winch.js — underslung crate work: winch pickup, pendulum swing, delivery.
// One job: pure rules, no drawing. Each sortie has one supply crate waiting
// on a shore pad and one marked drop zone that needs it. Press V to lower
// the winch cable; fly the hook over the crate low and slow and it snatches
// on. The crate then hangs under the aircraft as a real pendulum — it swings
// with every turn and gust, drags the climb, and must be steadied over the
// drop ring before V releases it. A swinging release throws the crate wide;
// a settled hover drops it on the mark. Nine crates, nine deliveries —
// one per sortie across all three rounds of the campaign.

export const WINCH_CABLE_LENGTH = 64;    // metres of cable under the belly
export const WINCH_PICKUP_RADIUS = 120;  // hook must pass this close to snatch
export const WINCH_PICKUP_MAX_ALT = 190; // above this the hook cannot reach
export const DROP_ZONE_RADIUS = 210;     // delivery ring on the ground
export const CARGO_BASE_POINTS = 700;    // crate inside the ring
export const CARGO_NEAR_POINTS = 260;    // crate close enough to drag in

// One crate + drop zone per sortie, both on land beside the gate line.
// Each round the coast needs another crate on the same pads: medical,
// engine and beacon loads escalate to generators and storm supplies.
const CARGO_COURSES = [
  { crate: { east: 1500, north: -600 }, dropZone: { east: 1750, north: 900, label: 'LIGHTHOUSE DROP' } },
  { crate: { east: 4450, north: 2750 }, dropZone: { east: 5600, north: 2900, label: 'HILLTOP DROP' } },
  { crate: { east: -800, north: -200 }, dropZone: { east: -1250, north: 650, label: 'EMBER SHORE DROP' } },
];
const CARGO_CRATE_NAMES = [
  'Village medical crate', 'Harbour engine crate', 'Beacon battery crate',
  'Lighthouse generator crate', 'Hilltop pump crate', 'Ember Shore radio crate',
  'Village storm-supply crate', 'Harbour winch-motor crate', 'Final beacon crate',
];
export const CARGO_RUNS_BY_SORTIE = CARGO_CRATE_NAMES.map((crateName, index) => ({
  crateName,
  crate: { ...CARGO_COURSES[index % 3].crate },
  dropZone: { ...CARGO_COURSES[index % 3].dropZone },
}));

export function buildCargoRun(sortieIndex) {
  const run = CARGO_RUNS_BY_SORTIE[sortieIndex];
  return {
    crateName: run.crateName,
    crate: { ...run.crate, state: 'waiting' }, // waiting | slung | falling | delivered | lost
    dropZone: { ...run.dropZone, radius: DROP_ZONE_RADIUS, satisfied: false },
  };
}

// Winch state: cable out or in, and the pendulum angles of the slung load.
// swingEast/swingNorth are the crate's offset from directly-under, in metres.
export function createWinch(damperFitted = false) {
  return {
    cableOut: false,
    carrying: false,
    damperFitted,
    swingEast: 0, swingNorth: 0,
    swingVelEast: 0, swingVelNorth: 0,
    pickups: 0, releases: 0,
  };
}

export function toggleWinchCable(winch) {
  winch.cableOut = !winch.cableOut;
  return winch.cableOut ? 'cable-out' : 'cable-in';
}

// Where the hook (or the crate) hangs right now, for drawing and pickup.
export function hookPosition(plane, winch) {
  return {
    east: plane.east + winch.swingEast,
    north: plane.north + winch.swingNorth,
    alt: plane.alt - WINCH_CABLE_LENGTH,
  };
}

// Swing magnitude in metres — the HUD steadiness readout and release penalty.
export function swingAmount(winch) {
  return Math.hypot(winch.swingEast, winch.swingNorth);
}

// Advance the pendulum. The crate lags acceleration and turning, gravity
// pulls it back under the belly, air drag damps it. Gentle flying settles
// it; hard banks set it swinging wide enough to miss the ring.
export function stepWinchPendulum(winch, plane, wind, dt) {
  if (!winch.cableOut && !winch.carrying) {
    winch.swingEast *= Math.exp(-dt * 2);
    winch.swingNorth *= Math.exp(-dt * 2);
    return;
  }
  const gravityRestore = 9.8 / WINCH_CABLE_LENGTH; // pendulum frequency term
  const turnPush = Math.sin(plane.roll) * plane.speed * 0.16 * (winch.damperFitted ? 0.5 : 1);
  const accelEast = -gravityRestore * winch.swingEast
    + Math.cos(plane.heading) * turnPush
    + Math.sin(wind.heading) * wind.speed * 0.05;
  const accelNorth = -gravityRestore * winch.swingNorth
    - Math.sin(plane.heading) * turnPush
    + Math.cos(wind.heading) * wind.speed * 0.05;
  const damping = Math.exp(-dt * (winch.damperFitted ? 0.68 : 0.32));
  winch.swingVelEast = (winch.swingVelEast + accelEast * dt) * damping;
  winch.swingVelNorth = (winch.swingVelNorth + accelNorth * dt) * damping;
  winch.swingEast += winch.swingVelEast * dt;
  winch.swingNorth += winch.swingVelNorth * dt;
  // The cable cannot swing past about 50 degrees.
  const maxSwing = WINCH_CABLE_LENGTH * 0.85;
  const amount = swingAmount(winch);
  if (amount > maxSwing) {
    winch.swingEast *= maxSwing / amount;
    winch.swingNorth *= maxSwing / amount;
  }
}

// Try to snatch the waiting crate: cable out, hook over the pad, low, slow.
// Returns 'picked-up' or a reason the hook missed.
export function tryWinchPickup(winch, cargoRun, plane) {
  if (winch.carrying) return 'already-carrying';
  if (!winch.cableOut) return 'cable-in';
  if (cargoRun.crate.state !== 'waiting') return 'no-crate';
  if (plane.alt > WINCH_PICKUP_MAX_ALT) return 'too-high';
  if (plane.speed > 58) return 'too-fast';
  const hook = hookPosition(plane, winch);
  const dist = Math.hypot(hook.east - cargoRun.crate.east, hook.north - cargoRun.crate.north);
  if (dist > WINCH_PICKUP_RADIUS) return 'hook-wide';
  winch.carrying = true;
  winch.pickups++;
  cargoRun.crate.state = 'slung';
  // The snatch itself starts the pendulum swinging.
  winch.swingVelEast += Math.sin(plane.heading) * plane.speed * 0.12;
  winch.swingVelNorth += Math.cos(plane.heading) * plane.speed * 0.12;
  return 'picked-up';
}

// Release the slung crate: it keeps the aircraft velocity plus its swing
// velocity, which is exactly why a swinging release lands wide.
export function releaseCargoCrate(winch, cargoRun, plane) {
  if (!winch.carrying) return null;
  winch.carrying = false;
  winch.releases++;
  cargoRun.crate.state = 'falling';
  const hook = hookPosition(plane, winch);
  return {
    east: hook.east, north: hook.north, alt: Math.max(8, hook.alt),
    vEast: Math.sin(plane.heading) * plane.speed + winch.swingVelEast,
    vNorth: Math.cos(plane.heading) * plane.speed + winch.swingVelNorth,
    vAlt: Math.min(0, plane.verticalSpeed || 0),
    falling: true, splashAge: 0, spin: plane.heading,
  };
}

export function stepFallingCrate(crate, wind, groundHeightAt, dt) {
  if (!crate.falling) {
    crate.splashAge += dt;
    return null;
  }
  const drag = Math.exp(-dt * 0.5); // crate parachute
  crate.vEast = crate.vEast * drag + Math.sin(wind.heading) * wind.speed * dt * 0.4;
  crate.vNorth = crate.vNorth * drag + Math.cos(wind.heading) * wind.speed * dt * 0.4;
  crate.vAlt -= 22 * dt;
  if (crate.vAlt < -30) crate.vAlt = -30;
  crate.east += crate.vEast * dt;
  crate.north += crate.vNorth * dt;
  crate.alt += crate.vAlt * dt;
  crate.spin += dt * 1.1;
  const ground = Math.max(0, groundHeightAt(crate.east, crate.north));
  if (crate.alt <= ground + 3) {
    crate.alt = ground + 3;
    crate.falling = false;
    crate.splashAge = 0;
    return 'landed';
  }
  return null;
}

// Score a landed crate against the drop ring.
export function scoreCargoDelivery(crate, cargoRun) {
  const zone = cargoRun.dropZone;
  const dist = Math.hypot(crate.east - zone.east, crate.north - zone.north);
  if (dist <= zone.radius) {
    zone.satisfied = true;
    cargoRun.crate.state = 'delivered';
    const accuracy = 1 - dist / zone.radius;
    return { delivered: true, dist, points: CARGO_BASE_POINTS + Math.round(400 * accuracy) };
  }
  if (dist <= zone.radius * 2.1) {
    cargoRun.crate.state = 'delivered';
    zone.satisfied = true;
    return { delivered: true, dist, points: CARGO_NEAR_POINTS, draggedIn: true };
  }
  cargoRun.crate.state = 'lost';
  return { delivered: false, dist, points: 0 };
}

// The slung crate drags: climb and speed pay for the extra weight.
export function cargoDragPenalty(winch) {
  return winch.carrying ? { speedBleedPerSecond: 1.6, climbLoss: 2.4 } : { speedBleedPerSecond: 0, climbLoss: 0 };
}
