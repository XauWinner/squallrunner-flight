// night-ils.js — instrument landing system for night deck approaches.
// One job: guide the pilot down a real glideslope to a moving deck in
// the dark. When the gates are clear and the deck is inside capture
// range, the ILS computes localizer deviation (metres off the extended
// centreline) and glideslope deviation (metres above or below a 3.2°
// slope to the touchdown point), and the HUD draws both needles with
// fly-to commands. Sequenced approach lights strobe down the centreline
// astern of the deck, PAPI-style slope lights flank the touchdown zone,
// and a centred, on-slope arrival feeds the landing grade — the
// instruments reward exactly the flying they describe.

export const ILS_GLIDESLOPE_DEGREES = 3.2;
export const ILS_CAPTURE_RANGE_METRES = 8000;   // needles alive inside this
export const ILS_CENTRED_METRES = 18;           // localizer "centred" band
export const ILS_ON_SLOPE_METRES = 14;          // glideslope "on slope" band
export const ILS_APPROACH_LIGHT_COUNT = 9;      // sequenced strobes astern
export const ILS_APPROACH_LIGHT_SPACING = 150;  // metres between strobes

// Compute the ILS solution for an aircraft against a moving deck.
// Returns null outside capture range (or ahead of the deck), otherwise
// deviations in metres, normalised needle deflections (-1..1), the
// fly-to commands, and whether the approach is centred and on slope.
export function computeIlsDeviation(plane, deck, upgrades) {
  const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
  const dx = plane.east - deck.east, dz = plane.north - deck.north;
  const along = dx * sinH + dz * cosH;      // + ahead of deck, - astern
  const across = dx * cosH - dz * sinH;     // + to starboard of centreline
  const rangeAstern = -along;
  const capture = ILS_CAPTURE_RANGE_METRES * (upgrades && upgrades.lights ? 1.45 : 1);
  if (rangeAstern < 60 || rangeAstern > capture) return null;
  if (Math.abs(across) > 4200) return null;
  // 3.2° glideslope to the touchdown point on the deck.
  const slopeAlt = deck.deckAlt + rangeAstern * Math.tan(ILS_GLIDESLOPE_DEGREES * Math.PI / 180);
  const glideslopeError = plane.alt - slopeAlt; // + high, - low
  const localizerError = across;                // + right of centreline
  const centred = Math.abs(localizerError) <= ILS_CENTRED_METRES;
  const onSlope = Math.abs(glideslopeError) <= ILS_ON_SLOPE_METRES;
  return {
    rangeAstern: Math.round(rangeAstern),
    localizerError: Math.round(localizerError),
    glideslopeError: Math.round(glideslopeError),
    slopeAlt: Math.round(slopeAlt),
    // Needles deflect toward the correction the pilot must fly.
    localizerNeedle: Math.max(-1, Math.min(1, -localizerError / 220)),
    glideslopeNeedle: Math.max(-1, Math.min(1, -glideslopeError / 90)),
    centred,
    onSlope,
    command: centred && onSlope
      ? 'ILS CENTRED — ON SLOPE, HOLD HER THERE'
      : [
        centred ? null : (localizerError > 0 ? 'FLY LEFT TO CENTRELINE' : 'FLY RIGHT TO CENTRELINE'),
        onSlope ? null : (glideslopeError > 0 ? 'HIGH — EASE HER DOWN' : 'LOW — POWER, CLIMB TO SLOPE'),
      ].filter(Boolean).join(' · '),
  };
}

// Track approach quality over the final: samples while captured, so the
// landing grade can reward a pilot who actually flew the needles.
export function createIlsApproachTracker() {
  return { samples: 0, centredSamples: 0, onSlopeSamples: 0, bestStreak: 0, streak: 0 };
}

export function recordIlsSample(tracker, ils) {
  if (!ils) return tracker;
  tracker.samples++;
  if (ils.centred) tracker.centredSamples++;
  if (ils.onSlope) tracker.onSlopeSamples++;
  if (ils.centred && ils.onSlope) {
    tracker.streak++;
    tracker.bestStreak = Math.max(tracker.bestStreak, tracker.streak);
  } else {
    tracker.streak = 0;
  }
  return tracker;
}

// 0..1 quality of the flown approach; a long centred streak is the feat.
export function ilsApproachQuality(tracker) {
  if (!tracker || tracker.samples < 12) return 0;
  const centredFrac = tracker.centredSamples / tracker.samples;
  const slopeFrac = tracker.onSlopeSamples / tracker.samples;
  return Math.round(((centredFrac + slopeFrac) / 2) * 100) / 100;
}

// Draw the ILS needles: localizer diamond under the compass, glideslope
// diamond beside it, deviation dots, and the fly-to command in words.
export function drawIlsNeedles(ctx, ils, deckName, width, height) {
  if (!ils) return;
  const cx = width / 2, cy = height * 0.34;
  const good = ils.centred && ils.onSlope;
  // Backing plate so the needles read against sea and sky alike.
  ctx.fillStyle = 'rgba(6,14,22,0.62)';
  ctx.beginPath();
  ctx.roundRect(cx - 168, cy - 62, 336, 132, 14);
  ctx.fill();
  ctx.strokeStyle = good ? 'rgba(46,230,107,0.9)' : 'rgba(111,214,255,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`🛬 NIGHT ILS — DECK ${deckName} · ${ils.rangeAstern} M ASTERN`, cx, cy - 40);
  // Localizer scale (horizontal): dots + diamond needle.
  for (let dot = -2; dot <= 2; dot++) {
    ctx.strokeStyle = 'rgba(200,238,255,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx + dot * 52, cy - 8, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,211,77,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 130, cy - 8); ctx.lineTo(cx + 130, cy - 8);
  ctx.stroke();
  const locX = cx + ils.localizerNeedle * 104;
  ctx.fillStyle = ils.centred ? '#2ee66b' : '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(locX, cy - 24); ctx.lineTo(locX + 11, cy - 8);
  ctx.lineTo(locX, cy + 8); ctx.lineTo(locX - 11, cy - 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(200,238,255,0.9)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(`LOCALIZER ${ils.localizerError > 0 ? '+' : ''}${ils.localizerError} M`, cx, cy + 22);
  // Glideslope scale (vertical) on the right of the plate.
  const gsX = cx + 142;
  for (let dot = -2; dot <= 2; dot++) {
    ctx.strokeStyle = 'rgba(200,238,255,0.8)';
    ctx.beginPath();
    ctx.arc(gsX, cy - 8 + dot * 18, 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  const gsY = cy - 8 + ils.glideslopeNeedle * 36;
  ctx.fillStyle = ils.onSlope ? '#2ee66b' : '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(gsX, gsY - 9); ctx.lineTo(gsX + 9, gsY);
  ctx.lineTo(gsX, gsY + 9); ctx.lineTo(gsX - 9, gsY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = good ? '#2ee66b' : '#ffd34d';
  ctx.font = '800 14.5px system-ui, sans-serif';
  ctx.fillText(ils.command, cx, cy + 48);
  ctx.fillStyle = 'rgba(200,238,255,0.85)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(`GLIDESLOPE ${ils.glideslopeError > 0 ? '+' : ''}${ils.glideslopeError} M · SLOPE ALT ${ils.slopeAlt} M`, cx, cy + 64);
}

// Sequenced approach lights: strobes that chase down the extended
// centreline astern of the deck toward the touchdown point, plus
// PAPI-style slope lights flanking it (white = high, red = low).
export function drawIlsApproachLights(ctx, camera, deck, plane, time, project, width, height) {
  const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
  for (let i = 0; i < ILS_APPROACH_LIGHT_COUNT; i++) {
    const astern = 220 + i * ILS_APPROACH_LIGHT_SPACING;
    const east = deck.east - sinH * astern;
    const north = deck.north - cosH * astern;
    const alt = deck.deckAlt + astern * Math.tan(ILS_GLIDESLOPE_DEGREES * Math.PI / 180) * 0.32;
    const p = project(camera, east, north, alt, width, height);
    if (!p) continue;
    // The chase: each strobe flashes in sequence toward the deck.
    const phase = (time * 2.2 - i * 0.16) % 1;
    const lit = phase > 0 && phase < 0.3;
    const r = Math.max(2, (lit ? 11 : 6) * p.scale);
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.2);
    glow.addColorStop(0, lit ? 'rgba(255,255,240,0.95)' : 'rgba(160,220,255,0.55)');
    glow.addColorStop(1, 'rgba(160,220,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? '#ffffff' : '#9fd8ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // PAPI slope lights beside the touchdown point: two white, two red
  // means on slope; all white high, all red low — read from the cockpit.
  const ils = computeIlsDeviation(plane, deck, null);
  const slopeError = ils ? ils.glideslopeError : 0;
  const whites = slopeError > 40 ? 4 : slopeError > 14 ? 3 : slopeError >= -14 ? 2 : slopeError >= -40 ? 1 : 0;
  for (let i = 0; i < 4; i++) {
    const side = 52 + i * 22;
    const east = deck.east + cosH * side;
    const north = deck.north - sinH * side;
    const p = project(camera, east, north, deck.deckAlt + 8, width, height);
    if (!p) continue;
    const r = Math.max(2.4, 11 * p.scale);
    ctx.fillStyle = i < whites ? '#ffffff' : '#ff3b30';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,22,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}
