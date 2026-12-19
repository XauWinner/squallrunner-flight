// main.js — SQUALLRUNNER game loop: states, scoring, weather, particles, demo.
// One job: wire the modules together. Title attract mode flies itself behind
// the menu; the campaign runs 3 sorties with carry-over fuel, hull, score and
// one refit choice after each deck landing. Between gates, wrecked boats
// flare for a buoy drop; thermals chain for multiplied bonuses; a squall
// cell travels the coast and shakes whoever flies through it. D is the demo.

import { buildHarbourTown, buildPineForest, LANDMARKS, HARBOUR, BOATS, FLOCKS } from './world-terrain.js';
import { SORTIES, BUOYS_PER_SORTIE, buildGateCourse, buildThermals, buildRescues } from './missions-gates.js';
import { createAircraft, stepAircraft, checkDeckLanding, angleWrap, clamp } from './aircraft-physics.js';
import {
  dropBuoy, stepBuoy, scoreSplash, predictSplash, createChain, catchThermal, stepChain,
} from './rescue-chain.js';
import {
  SKY_STYLES, makeCamera, drawSky, drawTerrain, drawGateRing, drawThermalColumn,
  drawCarrierDeck, drawProps, drawWreck, drawBuoy, drawAimMarker,
  squallCellAt, drawSquallCell, projectPoint,
} from './render-scene.js';
import { drawAircraft, drawInstrumentPanel } from './render-aircraft.js';
import { drawTopHud, drawRadarScope, drawWarnings } from './hud-instruments.js';
import {
  drawTitleScreen, drawBriefingCard, drawUpgradeChoice, drawCampaignVerdict, drawPauseCard,
} from './screens-campaign.js';
import { createAudioEngine } from './audio-engine.js';
import { createInputControls } from './input-controls.js';

const canvas = document.getElementById('sky-canvas');
const ctx = canvas.getContext('2d');
const WIDTH = canvas.width, HEIGHT = canvas.height;
document.getElementById('boot-note').remove();

const world = {
  houses: buildHarbourTown(),
  trees: buildPineForest(),
  harbour: HARBOUR,
  boats: BOATS,
  flocks: FLOCKS,
  landmarks: LANDMARKS,
};
const audio = createAudioEngine();
const input = createInputControls(canvas);

const game = {
  state: 'title', // title | briefing | flying | upgrade | complete | crashed | paused
  time: 0, sortieIndex: 0, score: 0, totalGatesPassed: 0, landings: 0,
  streak: 0, bestStreak: 0, upgrades: {}, cockpitMode: false, demo: false,
  message: '', messageTimer: 0, objectiveText: '', targetRelativeBearing: 0,
  deckState: null, sortieName: '', gatesPassed: 0, gatesTotal: 6, windKnots: 0,
  rescuesSaved: 0, rescuesTotal: 3, totalRescuesSaved: 0, buoysLeft: BUOYS_PER_SORTIE,
  chainCount: 0, chainTimer: 0, bestChain: 0, inSquallCell: false,
  particles: [], lightning: 0, buoys: [],
};
let plane, gates, thermals, wrecks, deck, sortie, sky;
let chain = createChain();

function startSortie(index, keepCarryOver) {
  sortie = SORTIES[index];
  sky = SKY_STYLES[sortie.sky];
  const carriedFuel = keepCarryOver && plane ? Math.min(100, plane.fuel + 45) : 100;
  const carriedHull = keepCarryOver && plane ? Math.min(100, plane.hull + 22) : 100;
  plane = createAircraft(sortie.start);
  plane.fuel = carriedFuel;
  plane.hull = carriedHull;
  gates = buildGateCourse(sortie);
  thermals = buildThermals(sortie);
  wrecks = buildRescues(sortie);
  chain = createChain();
  game.buoys = [];
  game.buoysLeft = BUOYS_PER_SORTIE;
  game.rescuesSaved = 0;
  game.rescuesTotal = wrecks.length;
  game.chainCount = 0;
  game.chainTimer = 0;
  deck = {
    ...sortie.deck,
    heading: sortie.deck.headingDeg * Math.PI / 180,
    deckAlt: 34,
  };
  game.sortieIndex = index;
  game.sortieName = sortie.name;
  game.gatesPassed = 0;
  game.gatesTotal = gates.length;
  game.windKnots = sortie.windKnots;
  game.deckState = null;
  game.particles = [];
}

function startCampaign() {
  game.score = 0; game.totalGatesPassed = 0; game.landings = 0;
  game.streak = 0; game.bestStreak = 0; game.upgrades = {};
  game.totalRescuesSaved = 0; game.bestChain = 0;
  startSortie(0, false);
  game.state = 'briefing';
}

// Attract mode behind the title: sortie 1 flown by the autopilot.
startSortie(0, false);
game.demo = true;

function currentTarget() {
  const nextGate = gates.find((gate) => !gate.passed);
  if (nextGate) return { east: nextGate.east, north: nextGate.north, alt: nextGate.alt, gate: nextGate };
  return { east: deck.east, north: deck.north, alt: deck.deckAlt + 30, gate: null };
}

// The squall always blows from the southwest, across the course.
function currentWind() {
  return { speed: sortie.windKnots * 0.514, heading: 4.1 };
}

function releaseBuoy() {
  if (game.buoysLeft <= 0) {
    if (!game.demo) showMessage('NO BUOYS LEFT — THE DECK CREW RESTOCKS AFTER LANDING');
    return;
  }
  game.buoysLeft--;
  game.buoys.push(dropBuoy(plane));
  audio.buoyDrop();
  if (!game.demo) showMessage(`BUOY AWAY — ${game.buoysLeft} LEFT`, 1.8);
}

// Nearest unsaved wreck close enough to be worth an aim marker.
function nearestWreck(maxDist) {
  let best = null;
  for (const wreck of wrecks) {
    if (wreck.saved) continue;
    const dist = Math.hypot(plane.east - wreck.east, plane.north - wreck.north);
    if (dist < maxDist && (!best || dist < best.dist)) best = { wreck, dist };
  }
  return best;
}

// Autopilot: steer at the target, manage height and throttle, flare for decks.
// It flies the title attract mode and the D-key demo; it is beatable by a human
// because it takes wide turns and never uses thermals on purpose.
function autopilotControls() {
  const target = currentTarget();
  // The demo pilot makes a small detour for a nearby flare, the way a human
  // would: only with buoys aboard, never on final approach to the deck.
  if (target.gate && game.buoysLeft > 0) {
    const near = nearestWreck(900);
    const gateDist = Math.hypot(target.east - plane.east, target.north - plane.north);
    if (near && gateDist > 850) {
      const wreckBearing = Math.atan2(near.wreck.east - plane.east, near.wreck.north - plane.north);
      if (Math.abs(angleWrap(wreckBearing - plane.heading)) < 0.55) {
        target.east = near.wreck.east;
        target.north = near.wreck.north;
      }
    }
  }
  let deckDist = 0;
  if (!target.gate) {
    // Pure pursuit on final: aim at a point on the deck centreline 320 m
    // ahead of the aircraft's own projection onto that line. Aiming at the
    // deck centre itself curves the approach and overshoots the touchdown
    // zone; the moving aim point walks the aircraft onto the centreline and
    // keeps it there all the way down. Past the deck, go around astern.
    const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
    const dx = plane.east - deck.east, dz = plane.north - deck.north;
    const along = dx * sinH + dz * cosH;
    deckDist = Math.hypot(dx, dz);
    const aimAlong = along > 300 ? -1400 : along + 320;
    target.east = deck.east + sinH * aimAlong;
    target.north = deck.north + cosH * aimAlong;
  }
  const bearing = Math.atan2(target.east - plane.east, target.north - plane.north);
  const error = angleWrap(bearing - plane.heading);
  const dist = target.gate ? Math.hypot(target.east - plane.east, target.north - plane.north) : deckDist;
  // Final profile: a shallow 1-in-10 descent that reaches deck height at the
  // deck, flown with firm pitch and roll gains so the profile is actually held.
  // Inside 700 m the profile stops shallowing out and commits to deck
  // height; a pure distance profile orbits the deck forever at 60 m.
  const wantedAlt = target.gate ? target.alt
    : (dist < 700 ? deck.deckAlt + 2 : clamp(deck.deckAlt - 2 + dist * 0.10, deck.deckAlt - 2, 420));
  const altError = wantedAlt - plane.alt;
  const roll = clamp(error * (target.gate ? 1.5 : 2.2), -1, 1);
  const pitch = clamp(altError * (target.gate ? 0.006 : 0.028), -0.85, 0.85);
  const wantedSpeed = target.gate ? 74 : clamp(34 + dist * 0.02, 36, 66);
  const throttleDelta = plane.speed < wantedSpeed ? 1 : (plane.speed > wantedSpeed + 6 ? -1 : 0);
  plane.flaps = !target.gate && dist < 1500;
  return { roll, pitch, throttleDelta };
}

function showMessage(text, seconds = 2.6) {
  game.message = text;
  game.messageTimer = seconds;
}

function burstParticles(east, north, alt, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    game.particles.push({
      east, north, alt,
      vEast: Math.cos(angle) * (14 + Math.random() * 30),
      vNorth: Math.sin(angle) * (14 + Math.random() * 30),
      vAlt: (Math.random() - 0.3) * 34,
      life: 1.1 + Math.random() * 0.7, colour,
    });
  }
}

function updateFlight(dt) {
  const controls = game.demo ? autopilotControls() : input.readControls();
  // Inside the travelling squall cell the wind doubles and the stick shakes.
  const cell = squallCellAt(game.time);
  game.inSquallCell = Math.hypot(plane.east - cell.east, plane.north - cell.north) < cell.radius;
  if (game.inSquallCell) {
    controls.roll += Math.sin(game.time * 11) * 0.16;
    controls.pitch += Math.sin(game.time * 13.7) * 0.1;
  }
  const wind = currentWind();
  const weather = {
    time: game.time, thermals,
    windSpeed: wind.speed * (game.inSquallCell ? 2.1 : 1),
    windHeading: wind.heading,
  };
  const wasInThermal = plane.inThermal;
  const events = stepAircraft(plane, controls, weather, game.upgrades, dt);
  stepChain(chain, dt);
  game.chainCount = chain.count;
  game.chainTimer = chain.timer;
  if (plane.inThermal && !wasInThermal) {
    const caught = catchThermal(chain);
    game.chainCount = chain.count;
    game.chainTimer = chain.timer;
    game.bestChain = Math.max(game.bestChain, chain.best);
    game.score += caught.points;
    if (!game.demo) {
      showMessage(caught.count > 1
        ? `THERMAL CHAIN ×${caught.count} +${caught.points} — KEEP THE LINE`
        : 'THERMAL — FREE ALTITUDE, THROTTLE BACK AND SAVE FUEL');
      audio.thermalRise(caught.count);
    }
  }
  // Buoys fall, splash, and save crews. The demo pilot drops when the
  // predicted splash sits inside a wreck's ring — no course change needed.
  if (game.demo && game.buoysLeft > 0 && game.time - (game.lastDropTime || -99) > 9) {
    const near = nearestWreck(1500);
    if (near) {
      const aim = predictSplash(plane, wind);
      if (Math.hypot(aim.east - near.wreck.east, aim.north - near.wreck.north) < near.wreck.radius * 0.62) {
        game.lastDropTime = game.time;
        releaseBuoy();
      }
    }
  }
  for (const buoy of game.buoys) {
    if (stepBuoy(buoy, wind, dt) === 'splash') {
      const result = scoreSplash(buoy, wrecks);
      if (result) {
        result.wreck.saved = true;
        game.rescuesSaved++;
        game.totalRescuesSaved++;
        game.score += result.points;
        burstParticles(result.wreck.east, result.wreck.north, 26, '#2ee66b', 44);
        audio.rescueSaved();
        if (!game.demo) {
          showMessage(`CREW SAVED +${result.points} — ${game.rescuesSaved}/${game.rescuesTotal} WRECKS`, 3.4);
        }
      } else {
        burstParticles(buoy.east, buoy.north, 8, '#cfe6f5', 18);
        audio.splashMiss();
        if (!game.demo) showMessage('BUOY MISSED THE RING — LEAD THE FLARE', 2.4);
      }
    }
  }
  game.buoys = game.buoys.filter((buoy) => buoy.falling || buoy.splashAge < 14);
  for (const event of events) {
    if (event === 'hard-impact') {
      showMessage('HARD IMPACT — HULL DAMAGE');
      audio.crashCrunch();
      burstParticles(plane.east, plane.north, plane.alt, '#ffb347', 26);
      game.streak = 0;
    }
    if ((event === 'ditched' || event === 'ground-roll') && game.messageTimer <= 0) {
      showMessage(event === 'ditched'
        ? 'DITCHED — HULL TAKING WATER, GET AIRBORNE'
        : 'ROUGH GROUND — HULL SCRAPING, GET AIRBORNE', 1.6);
      game.streak = 0;
    }
    if (event === 'crashed') {
      audio.crashCrunch();
      if (game.state === 'flying' && !game.demo) game.state = 'crashed';
      else startSortie(game.sortieIndex, false);
    }
  }
  // The deck steams on its heading; catch it, do not wait for it.
  deck.east += Math.sin(deck.heading) * deck.speed * dt;
  deck.north += Math.cos(deck.heading) * deck.speed * dt;

  // Gate threading: cross the ring plane within its radius, near the centre pays more.
  const nextGate = gates.find((gate) => !gate.passed);
  if (nextGate) {
    const dx = plane.east - nextGate.east, dz = plane.north - nextGate.north;
    const along = dx * Math.sin(nextGate.heading) + dz * Math.cos(nextGate.heading);
    const across = dx * Math.cos(nextGate.heading) - dz * Math.sin(nextGate.heading);
    const vertical = plane.alt - nextGate.alt;
    if (Math.abs(along) < 26 && Math.hypot(across, vertical) < nextGate.radius) {
      nextGate.passed = true;
      game.gatesPassed++;
      game.totalGatesPassed++;
      game.streak++;
      game.bestStreak = Math.max(game.bestStreak, game.streak);
      const centreBonus = Math.round(120 * (1 - Math.hypot(across, vertical) / nextGate.radius));
      const points = 300 + centreBonus + game.streak * 40;
      game.score += points;
      showMessage(`GATE ${game.gatesPassed}/${gates.length} THREADED +${points}`);
      audio.gateChime();
      burstParticles(nextGate.east, nextGate.north, nextGate.alt, '#ffd34d', 42);
      if (game.gatesPassed === gates.length) {
        showMessage(`ALL GATES CLEAR — LAND ON DECK ${deck.name}`, 4);
      }
    }
  } else {
    // All gates clear: the deck landing decides the sortie.
    game.deckState = checkDeckLanding(plane, deck);
    if (game.deckState === 'touchdown') {
      const gentle = Math.max(0, 13 + plane.verticalSpeed);
      const points = 800 + Math.round(gentle * 45) + Math.round(plane.fuel * 4);
      game.score += points;
      game.landings++;
      audio.touchdownThump();
      audio.fanfare();
      burstParticles(plane.east, plane.north, deck.deckAlt + 12, '#2ee66b', 50);
      if (game.demo && game.state === 'title') { startSortie(0, false); return; }
      if (game.sortieIndex >= SORTIES.length - 1) game.state = 'complete';
      else game.state = 'upgrade';
      showMessage(`DECK ${deck.name} CAUGHT +${points}`, 4);
    }
  }
  // Objective line + steering arrow for the HUD.
  const target = currentTarget();
  const bearing = Math.atan2(target.east - plane.east, target.north - plane.north);
  game.targetRelativeBearing = angleWrap(bearing - plane.heading);
  const distKm = (Math.hypot(target.east - plane.east, target.north - plane.north) / 1000).toFixed(1);
  const nearWreck = nearestWreck(1700);
  game.objectiveText = target.gate
    ? `Gate ${game.gatesPassed + 1} of ${gates.length} — ${distKm} km`
      + (nearWreck && game.buoysLeft > 0 ? ' · SOS flare near — SPACE drops a buoy' : '')
    : `Land on Deck ${deck.name} — ${distKm} km · slow, flaps, centreline`;
  audio.updateFlightSound(plane.throttle, plane.speed, game.state === 'flying' || game.state === 'title');
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    particle.east += particle.vEast * dt;
    particle.north += particle.vNorth * dt;
    particle.alt += particle.vAlt * dt;
    particle.vAlt -= 18 * dt;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function drawParticles(camera) {
  for (const particle of game.particles) {
    const p = projectPoint(camera, particle.east, particle.north, particle.alt, WIDTH, HEIGHT);
    if (!p) continue;
    ctx.fillStyle = particle.colour;
    ctx.globalAlpha = Math.min(1, particle.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.4, 7 * p.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawRainAndLightning(dt) {
  if (sortie.rain <= 0) return;
  // Lightning: a rare white sheet-flash in the squall sorties.
  if (Math.random() < dt * 0.14 * sortie.rain) game.lightning = 0.14;
  if (game.lightning > 0) {
    game.lightning -= dt;
    ctx.fillStyle = `rgba(235,244,255,${0.34 * Math.max(0, game.lightning / 0.14)})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  ctx.strokeStyle = 'rgba(205,232,248,0.55)';
  ctx.lineWidth = 1.6;
  const streaks = Math.round(140 * sortie.rain);
  ctx.beginPath();
  for (let i = 0; i < streaks; i++) {
    const x = ((i * 173 + game.time * 640) % (WIDTH + 120)) - 60;
    const y = ((i * 311 + game.time * 1150) % HEIGHT);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 11, y + 36);
  }
  ctx.stroke();
}

function drawScene(dt) {
  const camera = makeCamera(plane, game.cockpitMode ? 'cockpit' : 'chase');
  drawSky(ctx, camera, sky, game.time, WIDTH, HEIGHT);
  drawTerrain(ctx, camera, sky, game.time, WIDTH, HEIGHT);
  drawSquallCell(ctx, camera, squallCellAt(game.time), game.time, WIDTH, HEIGHT);
  drawProps(ctx, camera, world, sky, game.time, WIDTH, HEIGHT);
  for (const wreck of wrecks) drawWreck(ctx, camera, wreck, game.time, WIDTH, HEIGHT);
  for (const thermal of thermals) drawThermalColumn(ctx, camera, thermal, game.time, WIDTH, HEIGHT);
  drawCarrierDeck(ctx, camera, deck, game.time, WIDTH, HEIGHT);
  for (const buoy of game.buoys) drawBuoy(ctx, camera, buoy, game.time, WIDTH, HEIGHT);
  // Aim marker: where a buoy dropped now would splash, green inside a ring.
  if (game.state === 'flying' && game.buoysLeft > 0) {
    const near = nearestWreck(1900);
    if (near) {
      const aim = predictSplash(plane, currentWind());
      const inRing = Math.hypot(aim.east - near.wreck.east, aim.north - near.wreck.north) <= near.wreck.radius;
      drawAimMarker(ctx, camera, aim, inRing, WIDTH, HEIGHT);
    }
  }
  const nextIndex = gates.findIndex((gate) => !gate.passed);
  gates.forEach((gate, index) => {
    drawGateRing(ctx, camera, gate, gate.passed ? 'passed' : (index === nextIndex ? 'next' : 'future'), game.time, WIDTH, HEIGHT);
  });
  drawParticles(camera);
  drawRainAndLightning(dt);
  drawAircraft(ctx, plane, game.time, WIDTH, HEIGHT, game.cockpitMode);
  drawInstrumentPanel(ctx, plane, WIDTH, HEIGHT, game.cockpitMode);
}

function handleKeys() {
  if (input.wasPressed('m')) showMessage(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
  if (input.wasPressed('c') && game.state === 'flying') game.cockpitMode = !game.cockpitMode;
  if (input.wasPressed('g') && game.state === 'flying' && !game.demo) {
    plane.flaps = !plane.flaps;
    showMessage(plane.flaps ? 'FLAPS DOWN — SLOW AND STEADY' : 'FLAPS UP');
  }
  if ((input.wasPressed(' ') || input.wasPressed('b')) && game.state === 'flying' && !game.demo) {
    releaseBuoy();
  }
  if ((input.wasPressed('p') || input.wasPressed('escape')) && (game.state === 'flying' || game.state === 'paused')) {
    game.state = game.state === 'paused' ? 'flying' : 'paused';
  }
  if (game.state === 'title') {
    if (input.wasPressed('enter')) { audio.ensureStarted(); game.demo = false; startCampaign(); }
    if (input.wasPressed('d')) { audio.ensureStarted(); game.demo = false; startCampaign(); game.state = 'flying'; game.demo = true; showMessage('DEMO FLIGHT — PRESS ENTER TO TAKE THE STICK'); }
  } else if (game.state === 'briefing') {
    if (input.wasPressed('enter')) { audio.ensureStarted(); game.state = 'flying'; }
  } else if (game.state === 'flying' && game.demo) {
    if (input.wasPressed('enter')) { game.demo = false; showMessage('YOU HAVE THE STICK'); }
  } else if (game.state === 'upgrade') {
    for (let i = 0; i < 3; i++) {
      if (input.wasPressed(String(i + 1))) {
        const upgrade = ['tank', 'hull', 'gyro'][i];
        game.upgrades[upgrade] = true;
        if (upgrade === 'hull') plane.hull = 100;
        startSortie(game.sortieIndex + 1, true);
        game.state = 'briefing';
      }
    }
  } else if (game.state === 'complete' || game.state === 'crashed') {
    if (input.wasPressed('enter')) { game.demo = false; startCampaign(); }
  }
  input.clearPressed();
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  game.time += dt;
  if (game.messageTimer > 0) game.messageTimer -= dt;
  handleKeys();
  if (game.state === 'title' || game.state === 'flying') {
    updateFlight(dt);
    updateParticles(dt);
  }
  drawScene(dt);
  if (game.state === 'flying' || game.state === 'paused') {
    drawTopHud(ctx, plane, game, WIDTH);
    drawRadarScope(ctx, plane, gates, thermals, deck, wrecks, WIDTH, HEIGHT);
    drawWarnings(ctx, plane, game, WIDTH, HEIGHT);
    if (game.demo) {
      ctx.fillStyle = 'rgba(8,20,30,0.7)';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DEMO FLIGHT — ENTER TO TAKE THE STICK', WIDTH / 2, HEIGHT - 128);
    }
  }
  if (game.state === 'title') drawTitleScreen(ctx, WIDTH, HEIGHT, game.time);
  if (game.state === 'briefing') drawBriefingCard(ctx, sortie, WIDTH, HEIGHT);
  if (game.state === 'upgrade') drawUpgradeChoice(ctx, game, WIDTH, HEIGHT);
  if (game.state === 'complete' || game.state === 'crashed') drawCampaignVerdict(ctx, game, WIDTH, HEIGHT);
  if (game.state === 'paused') drawPauseCard(ctx, WIDTH, HEIGHT);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.addEventListener('pointerdown', () => audio.ensureStarted());
