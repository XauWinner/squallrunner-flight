// aircraft-physics.js — how the Squallrunner flies, stalls, lands and breaks.
// One job: integrate the aircraft state each tick. Throttle discipline matters:
// climb bleeds speed, a stall drops the nose, flaps buy slow deck approaches,
// thermals give free height, and the squall wind pushes every heading sideways.

import { terrainHeightAt } from './world-terrain.js';

export function createAircraft(start) {
  return {
    east: start.east, north: start.north, alt: start.alt,
    heading: start.headingDeg * Math.PI / 180, // radians, 0 = north, clockwise
    pitch: 0, roll: 0, speed: 62,           // metres per second
    throttle: 0.72, verticalSpeed: 0,
    fuel: 100, hull: 100, flaps: false,
    crashed: false, stallWarning: false,
  };
}

export function stepAircraft(plane, controls, weather, upgrades, dt) {
  const events = [];
  // Throttle lever: R/F or Shift/Ctrl, eased so power changes feel like an engine.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);

  // Roll commands the turn; pitch commands climb or dive. Both ease toward the
  // stick so the aircraft answers at every speed without snapping.
  const authority = clamp(plane.speed / 55, 0.35, 1.25);
  plane.roll += (controls.roll * 1.05 - plane.roll) * Math.min(1, dt * 3.2);
  plane.pitch += (controls.pitch * 0.52 - plane.pitch) * Math.min(1, dt * 2.4);
  const turnRate = Math.sin(plane.roll) * 0.62 * authority * (upgrades.gyro ? 1.3 : 1);
  plane.heading += turnRate * dt;

  // Energy: thrust pushes speed up, drag and climbing pull it down, diving pays back.
  const thrust = plane.throttle * 30 * (upgrades.prop ? 1.12 : 1);
  const drag = 0.0042 * plane.speed * plane.speed + (plane.flaps ? 3.2 : 0);
  const gravityAlongPath = -Math.sin(plane.pitch) * 21;
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlongPath) * dt, 0, 118);

  // Lift: below stall speed the wing quits and the nose drops whether you like it.
  const stallSpeed = plane.flaps ? (upgrades.flaps ? 25 : 30) : (upgrades.flaps ? 34 : 38);
  plane.stallWarning = plane.speed < stallSpeed + 7 && plane.alt > 60;
  const liftFactor = clamp((plane.speed - stallSpeed * 0.55) / stallSpeed, 0, 1);
  let climb = Math.sin(plane.pitch) * plane.speed * liftFactor;
  if (plane.speed < stallSpeed) climb -= (stallSpeed - plane.speed) * 0.85;

  // Thermals: columns of rising air the pilot can circle in to save fuel.
  plane.inThermal = false;
  for (const thermal of weather.thermals) {
    const dist = Math.hypot(plane.east - thermal.east, plane.north - thermal.north);
    if (dist < thermal.radius && plane.alt < 1500) {
      climb += thermal.lift * (1 - dist / thermal.radius);
      plane.inThermal = true;
    }
  }
  plane.verticalSpeed = climb;
  plane.alt += climb * dt;

  // Squall wind: steady push plus gusts that breathe on a slow cycle.
  const gust = 1 + 0.55 * Math.sin(weather.time * 0.7 + plane.east * 0.0004);
  const windPush = weather.windSpeed * gust * (upgrades.gyro ? 0.5 : 1);
  const windEast = Math.sin(weather.windHeading) * windPush;
  const windNorth = Math.cos(weather.windHeading) * windPush;
  plane.east += (Math.sin(plane.heading) * plane.speed + windEast) * dt;
  plane.north += (Math.cos(plane.heading) * plane.speed + windNorth) * dt;

  // Fuel burns with throttle; a bigger tank stretches the same gauge further.
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * (upgrades.tank ? 0.115 : 0.17));

  // Ground and sea contact: gentle on a deck is a landing, anything else is damage.
  const ground = Math.max(0, terrainHeightAt(plane.east, plane.north));
  plane.groundBelow = ground;
  if (plane.alt <= ground + 6) {
    const sink = -plane.verticalSpeed;
    if (sink > 16 || Math.abs(plane.roll) > 0.85) {
      plane.hull -= upgrades.hull ? 26 : 52;
      events.push(plane.hull <= 0 ? 'crashed' : 'hard-impact');
      plane.alt = ground + 40; plane.speed = Math.max(plane.speed, 48);
      plane.pitch = Math.abs(plane.pitch) * 0.4;
      if (plane.hull <= 0) plane.crashed = true;
    } else {
      // Ditched or down on rough ground: friction kills the roll and the hull
      // takes water / scrapes rock every second. There is no free taxi home —
      // get airborne again fast or the sortie ends in the squall.
      plane.alt = ground + 6;
      plane.verticalSpeed = 0;
      plane.speed = Math.max(0, plane.speed - dt * 16);
      plane.hull -= dt * (ground <= 0 ? 5 : 3);
      if (plane.hull <= 0) { plane.crashed = true; events.push('crashed'); }
      else events.push(ground <= 0 ? 'ditched' : 'ground-roll');
    }
  }
  if (plane.alt > 2600) plane.alt = 2600; // service ceiling of the little storm plane
  return events;
}

// Deck landing check: over the deck rectangle, aligned, slow, sinking gently.
export function checkDeckLanding(plane, deck) {
  const dx = plane.east - deck.east, dz = plane.north - deck.north;
  const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
  const along = dx * sinH + dz * cosH;      // metres along the deck centreline
  const across = dx * cosH - dz * sinH;     // metres off the centreline
  const overDeck = Math.abs(along) < 190 && Math.abs(across) < 34;
  if (!overDeck) return null;
  const headingError = Math.abs(angleWrap(plane.heading - deck.heading));
  if (plane.alt > deck.deckAlt + 26) return 'high';
  if (plane.alt < deck.deckAlt - 2) return 'below-deck'; // never through the hull side
  // 0.65 rad of heading slack: crabbing into the squall wind on final is
  // good airmanship, not a rejected landing.
  if (headingError > 0.65) return 'misaligned';
  if (plane.speed > 62) return 'too-fast';
  if (-plane.verticalSpeed > 13 || plane.verticalSpeed > 5) return 'hard';
  if (plane.alt <= deck.deckAlt + 8) return 'touchdown';
  return 'on-final';
}

export function angleWrap(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}
