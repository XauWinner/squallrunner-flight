// rival-ghost.js — Mara Voss and her crimson Squallhawk: the rival ghost.
// One job: race the player through the same storm gates on every sortie.
// Mara launches beside you, threads the identical gate course in her
// crimson floatplane, and runs for the same moving deck. She is not a
// decoration: the HUD calls the gap in metres and your race position,
// beating her to a gate pays a split bonus, beating her to the deck pays
// the sortie win bonus, and her pace sharpens every round of the
// campaign (round 1 learnable, round 3 ruthless). Her ghost trail and
// name tag are drawn in the world so the chase reads at thumbnail size.

export const RIVAL_NAME = 'Mara Voss';
export const RIVAL_AIRCRAFT = 'crimson Squallhawk';
export const RIVAL_GATE_SPLIT_POINTS = 150;   // beat Mara to a gate
export const RIVAL_SORTIE_WIN_POINTS = 600;   // beat Mara to the deck
export const RIVAL_ROUND_PACE = [0.95, 1.01, 1.07]; // speed factor per round

// Mara starts offset to port of the player, same heading, so the first
// gate is already a drag race. pace comes from the campaign round.
export function createRivalGhost(sortie, sortieIndex) {
  const round = Math.floor(sortieIndex / 3);
  const heading = sortie.start.headingDeg * Math.PI / 180;
  return {
    name: RIVAL_NAME,
    aircraft: RIVAL_AIRCRAFT,
    east: sortie.start.east - Math.cos(heading) * 260,
    north: sortie.start.north + Math.sin(heading) * 260,
    alt: sortie.start.alt + 26,
    heading,
    roll: 0,
    speed: 66,
    pace: RIVAL_ROUND_PACE[round] || 1,
    gateIndex: 0,        // next gate she is hunting
    gatesCleared: 0,
    splitsWon: 0,        // gates she threaded before the player
    finished: false,
    finishTime: null,
    raceTime: 0,
    trail: [],           // recent positions for the ghost ribbon
  };
}

// Remaining course distance for any racer: to the next gate, then leg by
// leg through the rest of the course to the deck. This is the honest
// yardstick behind the HUD gap — no rubber-banding, no fake numbers.
export function courseRemainingMetres(east, north, nextGateIndex, gates, deck) {
  let remaining = 0;
  let fromEast = east, fromNorth = north;
  for (let i = nextGateIndex; i < gates.length; i++) {
    remaining += Math.hypot(gates[i].east - fromEast, gates[i].north - fromNorth);
    fromEast = gates[i].east; fromNorth = gates[i].north;
  }
  remaining += Math.hypot(deck.east - fromEast, deck.north - fromNorth);
  return remaining;
}

// Race standing from measured remaining distances. gapMetres > 0 means
// the player is ahead of Mara; position is 1st or 2nd of two.
export function rivalRaceStatus(rival, player, playerNextGateIndex, gates, deck) {
  const playerRemaining = courseRemainingMetres(
    player.east, player.north, playerNextGateIndex, gates, deck);
  const rivalRemaining = rival.finished
    ? 0
    : courseRemainingMetres(rival.east, rival.north, rival.gateIndex, gates, deck);
  const gapMetres = Math.round(rivalRemaining - playerRemaining);
  return {
    gapMetres,
    position: gapMetres >= 0 ? 1 : 2,
    playerRemaining: Math.round(playerRemaining),
    rivalRemaining: Math.round(rivalRemaining),
    rivalGatesCleared: rival.gatesCleared,
    rivalFinished: rival.finished,
    label: rival.finished
      ? `${RIVAL_NAME.toUpperCase()} IS DOWN — BEAT HER NEXT SORTIE`
      : gapMetres >= 0
        ? `P1 · ${gapMetres} M AHEAD OF ${RIVAL_NAME.toUpperCase()}`
        : `P2 · ${-gapMetres} M BEHIND ${RIVAL_NAME.toUpperCase()} — CHASE HER`,
  };
}

function angleWrapLocal(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Advance Mara one tick: limited turn rate, speed by leg, altitude eased
// toward the gate, a flare onto the deck at the end. Returns 'gate' on
// the tick she threads a ring, 'finished' when she reaches the deck.
export function stepRivalGhost(rival, gates, deck, dt) {
  if (rival.finished) return null;
  rival.raceTime += dt;
  // Deck leg: Mara flies a real final — out to a point astern of the
  // moving deck first if she arrives ahead of it, then down the
  // centreline. She cannot just dive at the deck from any angle.
  let target;
  if (rival.gateIndex < gates.length) {
    target = gates[rival.gateIndex];
  } else {
    const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
    const along = (rival.east - deck.east) * sinH + (rival.north - deck.north) * cosH;
    const across = (rival.east - deck.east) * cosH - (rival.north - deck.north) * sinH;
    target = (along > -500 || Math.abs(across) > 420)
      ? { east: deck.east - sinH * 950, north: deck.north - cosH * 950, alt: deck.deckAlt + 96 }
      : { east: deck.east, north: deck.north, alt: deck.deckAlt + 24 };
  }
  const bearing = Math.atan2(target.east - rival.east, target.north - rival.north);
  const error = angleWrapLocal(bearing - rival.heading);
  const maxTurn = 0.34 * dt; // rad this tick — she banks, she does not teleport
  const turn = Math.max(-maxTurn, Math.min(maxTurn, error * dt * 1.6));
  rival.heading += turn;
  rival.roll += (Math.max(-0.85, Math.min(0.85, error * 1.5)) - rival.roll) * Math.min(1, dt * 2.6);
  const dist = Math.hypot(target.east - rival.east, target.north - rival.north);
  // She bleeds speed in hard turns like a real aircraft, and flares
  // for the deck — beatable by a clean line, ruthless against a sloppy one.
  const turnBleed = 1 - Math.min(0.26, Math.abs(error) * 0.22);
  const wantedSpeed = (rival.gateIndex < gates.length ? 73 : Math.max(44, Math.min(68, 40 + dist * 0.02)))
    * rival.pace * turnBleed;
  rival.speed += (wantedSpeed - rival.speed) * Math.min(1, dt * 0.7);
  rival.east += Math.sin(rival.heading) * rival.speed * dt;
  rival.north += Math.cos(rival.heading) * rival.speed * dt;
  const wantedAlt = target.alt;
  rival.alt += Math.max(-16 * dt, Math.min(16 * dt, (wantedAlt - rival.alt) * dt * 0.8));
  // Ghost ribbon: keep the last few seconds of her line through the sky.
  rival.trail.push({ east: rival.east, north: rival.north, alt: rival.alt });
  if (rival.trail.length > 90) rival.trail.shift();
  if (rival.gateIndex < gates.length) {
    const gate = gates[rival.gateIndex];
    const through = Math.hypot(rival.east - gate.east, rival.north - gate.north,
      (rival.alt - gate.alt) * 0.7);
    if (through < gate.radius * 1.05) {
      rival.gateIndex++;
      rival.gatesCleared++;
      return 'gate';
    }
  } else if (Math.hypot(rival.east - deck.east, rival.north - deck.north) < 240
    && rival.alt < deck.deckAlt + 70) {
    rival.finished = true;
    rival.finishTime = rival.raceTime;
    return 'finished';
  }
  return null;
}

// Score a player gate split against Mara: threading a ring she has not
// reached yet pays the split bonus, multiplied by the ghost-tracker refit.
export function scoreGateSplitAgainstRival(rival, gateIndex, upgrades) {
  if (rival.gatesCleared > gateIndex) return 0; // she was there first
  const trackerBonus = upgrades && upgrades.tracker ? 1.5 : 1;
  return Math.round(RIVAL_GATE_SPLIT_POINTS * trackerBonus);
}

// The sortie win: landing before Mara finishes pays the full bonus;
// landing after her pays nothing but the lesson.
export function scoreSortieWinAgainstRival(rival) {
  return rival.finished ? 0 : RIVAL_SORTIE_WIN_POINTS;
}

// Draw Mara's crimson Squallhawk in the world: swept wing, floats, prop
// blur, ghost trail ribbon and a name tag, all scaled by real distance.
export function drawRivalGhostAircraft(ctx, camera, rival, time, project, width, height) {
  if (rival.finished) return;
  // Ghost trail first, under the aircraft.
  ctx.strokeStyle = 'rgba(255,70,80,0.32)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  let started = false;
  for (const point of rival.trail.slice(-34)) {
    const p = project(camera, point.east, point.north, point.alt, width, height);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  const p = project(camera, rival.east, rival.north, rival.alt, width, height);
  if (!p || p.depth > 7000) return;
  // Screen size from real distance: a ~200 px wingspan at 430 m,
  // shrinking honestly as she pulls away, capped when she is close.
  const s = Math.max(0.28, Math.min(1.55, 450 / p.depth));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rival.roll * 0.8);
  ctx.scale(s, s * 0.68);
  // Contrails off both wingtips — she is working the wing hard.
  ctx.strokeStyle = 'rgba(255,210,215,0.55)';
  ctx.lineWidth = 3.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 92, 4);
    ctx.quadraticCurveTo(side * 104, 44, side * 92, 96);
    ctx.stroke();
  }
  // Crimson swept wing with black tips.
  const wing = ctx.createLinearGradient(-96, 0, 96, 0);
  wing.addColorStop(0, '#7d1220');
  wing.addColorStop(0.2, '#c81f30');
  wing.addColorStop(0.5, '#e8384a');
  wing.addColorStop(0.8, '#c81f30');
  wing.addColorStop(1, '#7d1220');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-96, 10); ctx.lineTo(-28, -8); ctx.lineTo(28, -8); ctx.lineTo(96, 10);
  ctx.lineTo(90, 22); ctx.lineTo(26, 10); ctx.lineTo(-26, 10); ctx.lineTo(-90, 22);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,6,10,0.7)';
  ctx.lineWidth = 1.6; ctx.stroke();
  // Floats and tail.
  ctx.strokeStyle = 'rgba(50,16,20,0.9)';
  ctx.lineWidth = 3.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, 4); ctx.lineTo(side * 27, 26);
    ctx.stroke();
    ctx.fillStyle = '#8f1626';
    ctx.beginPath();
    ctx.moveTo(side * 27, -20);
    ctx.quadraticCurveTo(side * 34, 4, side * 30, 46);
    ctx.lineTo(side * 22, 46);
    ctx.quadraticCurveTo(side * 20, 2, side * 27, -20);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#a81a2c';
  ctx.beginPath();
  ctx.moveTo(-36, 54); ctx.lineTo(-8, 42); ctx.lineTo(8, 42); ctx.lineTo(36, 54);
  ctx.lineTo(30, 62); ctx.lineTo(-30, 62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d0d18';
  ctx.beginPath();
  ctx.moveTo(-4, 58); ctx.lineTo(0, 24); ctx.lineTo(5, 58); ctx.closePath(); ctx.fill();
  // Fuselage, canopy, prop disc.
  const body = ctx.createLinearGradient(-18, 0, 18, 0);
  body.addColorStop(0, '#8f1626');
  body.addColorStop(0.5, '#e8384a');
  body.addColorStop(1, '#7d1220');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.quadraticCurveTo(16, -50, 15, -10);
  ctx.quadraticCurveTo(13, 34, 7, 60);
  ctx.lineTo(-7, 60);
  ctx.quadraticCurveTo(-13, 34, -15, -10);
  ctx.quadraticCurveTo(-16, -50, 0, -72);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,6,10,0.65)';
  ctx.stroke();
  ctx.fillStyle = '#101c28';
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.quadraticCurveTo(10, -40, 9, -20);
  ctx.quadraticCurveTo(5, -12, 0, -12);
  ctx.quadraticCurveTo(-5, -12, -9, -20);
  ctx.quadraticCurveTo(-10, -40, 0, -52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(235,240,245,0.3)';
  ctx.beginPath(); ctx.ellipse(0, -76, 46, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,10,14,0.55)';
  ctx.lineWidth = 2.4;
  const blade = time * 42;
  for (let i = 0; i < 3; i++) {
    const a = blade + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(Math.cos(a) * 45, -76 + Math.sin(a) * 7);
    ctx.stroke();
  }
  // Blinking crimson strobe so she is findable in the murk.
  if ((time % 0.9) < 0.14) {
    ctx.fillStyle = '#ff4650';
    ctx.beginPath(); ctx.arc(0, 60, 4.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Name tag above her, sized to read in the contact sheet.
  const tag = `🏁 ${RIVAL_NAME.toUpperCase()} — ${RIVAL_AIRCRAFT.toUpperCase()}`;
  ctx.font = '800 13px system-ui, sans-serif';
  const tagW = ctx.measureText(tag).width + 22;
  ctx.fillStyle = 'rgba(58,8,14,0.82)';
  ctx.beginPath();
  ctx.roundRect(p.x - tagW / 2, p.y - 58 * s - 30, tagW, 24, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,90,100,0.95)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffd7da';
  ctx.textAlign = 'center';
  ctx.fillText(tag, p.x, p.y - 58 * s - 14);
}
