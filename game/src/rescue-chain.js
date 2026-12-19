// rescue-chain.js — the second system: life-buoy drops and thermal chaining.
// One job: pure rules, no drawing. A buoy leaves the aircraft with the plane's
// velocity, falls under gravity with drag, drifts with the squall wind, and
// splashes down; inside a wreck's ring the crew is saved. Thermals chain:
// each new thermal caught inside the combo window multiplies the bonus, so
// the fast line through the course is also the high-scoring line.

export const RESCUE_BASE_POINTS = 500;
// 50 s: the nearest thermals sit 33-44 s apart at cruise, so a chain is a
// planned line through the course, not a reflex — but it can be flown.
export const CHAIN_WINDOW_SECONDS = 50;
export const CHAIN_BASE_POINTS = 40;

export function dropBuoy(plane) {
  return {
    east: plane.east, north: plane.north, alt: plane.alt - 4,
    vEast: Math.sin(plane.heading) * plane.speed,
    vNorth: Math.cos(plane.heading) * plane.speed,
    vAlt: Math.min(0, plane.verticalSpeed || 0),
    falling: true, splashAge: 0, spin: plane.heading,
  };
}

// Advance one buoy. Returns 'splash' on the tick it hits the water, else null.
// Drag bleeds the forward throw so a fast high drop still lands near the
// release point's ground track — lead the wreck, do not drop on top of it.
export function stepBuoy(buoy, wind, dt) {
  if (!buoy.falling) {
    buoy.splashAge += dt;
    // A floating ring drifts with wind and current until it fades.
    buoy.east += Math.sin(wind.heading) * wind.speed * 0.35 * dt;
    buoy.north += Math.cos(wind.heading) * wind.speed * 0.35 * dt;
    return null;
  }
  const drag = Math.exp(-dt * 0.55);
  buoy.vEast = buoy.vEast * drag + Math.sin(wind.heading) * wind.speed * dt * 0.6;
  buoy.vNorth = buoy.vNorth * drag + Math.cos(wind.heading) * wind.speed * dt * 0.6;
  buoy.vAlt -= 26 * dt; // gravity, softened: the ring has a little drogue chute
  if (buoy.vAlt < -34) buoy.vAlt = -34;
  buoy.east += buoy.vEast * dt;
  buoy.north += buoy.vNorth * dt;
  buoy.alt += buoy.vAlt * dt;
  buoy.spin += dt * 2.4;
  if (buoy.alt <= 0) {
    buoy.alt = 0;
    buoy.falling = false;
    buoy.splashAge = 0;
    return 'splash';
  }
  return null;
}

// Score a splashdown against the wrecks. Nearest unsaved wreck inside its
// ring is saved; closer to the hull pays more. Returns null on a miss.
export function scoreSplash(buoy, wrecks) {
  let best = null;
  for (const wreck of wrecks) {
    if (wreck.saved) continue;
    const dist = Math.hypot(buoy.east - wreck.east, buoy.north - wreck.north);
    if (dist <= wreck.radius && (!best || dist < best.dist)) best = { wreck, dist };
  }
  if (!best) return null;
  const accuracy = 1 - best.dist / best.wreck.radius;
  return {
    wreck: best.wreck,
    dist: best.dist,
    points: RESCUE_BASE_POINTS + Math.round(300 * accuracy),
  };
}

// Where a buoy dropped right now would splash, for the pilot's aim marker.
// Same integration as stepBuoy at a coarse step, so the marker never lies.
export function predictSplash(plane, wind) {
  const ghost = dropBuoy(plane);
  for (let i = 0; i < 240 && ghost.falling; i++) stepBuoy(ghost, wind, 1 / 12);
  return { east: ghost.east, north: ghost.north };
}

// Thermal chain state: catch thermals in quick succession to multiply.
export function createChain() {
  return { count: 0, timer: 0, best: 0 };
}

// Call on entering a thermal. Returns the points and the new chain length.
export function catchThermal(chain) {
  chain.count = chain.timer > 0 ? chain.count + 1 : 1;
  chain.timer = CHAIN_WINDOW_SECONDS;
  chain.best = Math.max(chain.best, chain.count);
  return { points: CHAIN_BASE_POINTS * chain.count, count: chain.count };
}

export function stepChain(chain, dt) {
  if (chain.timer > 0) {
    chain.timer -= dt;
    if (chain.timer <= 0) chain.count = 0;
  }
}
