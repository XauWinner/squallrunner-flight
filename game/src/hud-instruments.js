// hud-instruments.js — the head-up display, radar scope and screen furniture.
// One job: everything the pilot reads without looking down — altitude, speed and
// heading tapes, the objective banner with a steering arrow, fuel and hull bars,
// a radar minimap of gates/thermals/deck, warnings, and the title/end screens.

export function drawHudTapes(ctx, plane, width) {
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.round(plane.alt * 3.281);
  const headingDeg = Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
  const tape = (x, label, value, unit) => {
    ctx.fillStyle = 'rgba(8,20,30,0.62)';
    roundRect(ctx, x, 18, 168, 64, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,0.55)'; ctx.lineWidth = 1.6;
    roundRect(ctx, x, 18, 168, 64, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(160,225,255,0.9)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 14, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px ui-monospace, monospace';
    ctx.fillText(value, x + 14, 72);
    ctx.fillStyle = 'rgba(160,225,255,0.9)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(unit, x + 128, 72);
  };
  tape(18, 'ALTITUDE', String(feet), 'FT');
  tape(198, 'SPEED', String(knots), 'KT');
  tape(width - 186, 'HEADING', `${String(headingDeg).padStart(3, '0')}°`, compassPoint(headingDeg));
  // Compass ribbon across the top centre.
  const ribbonWidth = 360, ribbonX = width / 2 - ribbonWidth / 2;
  ctx.fillStyle = 'rgba(8,20,30,0.62)';
  roundRect(ctx, ribbonX, 18, ribbonWidth, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.55)';
  roundRect(ctx, ribbonX, 18, ribbonWidth, 40, 10); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.rect(ribbonX + 6, 18, ribbonWidth - 12, 40); ctx.clip();
  for (let deg = -60; deg <= 60; deg += 5) {
    const bearing = ((headingDeg + deg) % 360 + 360) % 360;
    const x = width / 2 + deg * 3;
    ctx.strokeStyle = 'rgba(200,238,255,0.8)';
    ctx.lineWidth = bearing % 30 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 46); ctx.lineTo(x, bearing % 30 === 0 ? 34 : 40);
    ctx.stroke();
    if (bearing % 45 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(compassPoint(bearing), x, 33);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, 60); ctx.lineTo(width / 2 + 8, 60); ctx.lineTo(width / 2, 50);
  ctx.closePath(); ctx.fill();
}

export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}

export function drawObjectiveBanner(ctx, game, width) {
  const objective = game.objectiveText;
  ctx.fillStyle = 'rgba(8,20,30,0.66)';
  const bannerWidth = Math.min(640, 90 + objective.length * 9.4);
  roundRect(ctx, width / 2 - bannerWidth / 2, 88, bannerWidth, 46, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.75)'; ctx.lineWidth = 1.8;
  roundRect(ctx, width / 2 - bannerWidth / 2, 88, bannerWidth, 46, 12); ctx.stroke();
  // Steering arrow toward the current target, rotated by relative bearing.
  const arrowX = width / 2 - bannerWidth / 2 + 32, arrowY = 111;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(game.targetRelativeBearing);
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(9, 8); ctx.lineTo(0, 3); ctx.lineTo(-9, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(objective, width / 2 + 22, 118);
  if (game.messageTimer > 0 && game.message) {
    ctx.fillStyle = 'rgba(8,20,30,0.7)';
    const msgWidth = 60 + game.message.length * 11;
    roundRect(ctx, width / 2 - msgWidth / 2, 144, msgWidth, 42, 12); ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText(game.message, width / 2, 172);
  }
}

export function drawStatusBars(ctx, plane, game, width) {
  const bar = (x, y, label, fraction, colour) => {
    ctx.fillStyle = 'rgba(8,20,30,0.62)';
    roundRect(ctx, x, y, 196, 34, 9); ctx.fill();
    ctx.fillStyle = 'rgba(160,225,255,0.92)';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 12, y + 22);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x + 66, y + 9, 118, 16, 6); ctx.fill();
    ctx.fillStyle = fraction < 0.22 ? '#ff5544' : colour;
    if (fraction > 0) { roundRect(ctx, x + 66, y + 9, 118 * Math.max(0, Math.min(1, fraction)), 16, 6); ctx.fill(); }
  };
  bar(width - 214, 94, 'FUEL', plane.fuel / 100, '#ffb347');
  bar(width - 214, 136, 'HULL', plane.hull / 100, '#2ee66b');
  ctx.fillStyle = 'rgba(8,20,30,0.62)';
  roundRect(ctx, 18, 94, 196, 76, 9); ctx.fill();
  ctx.fillStyle = 'rgba(160,225,255,0.92)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(game.sortieName.toUpperCase(), 30, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px ui-monospace, monospace';
  ctx.fillText(`SCORE ${game.score}`, 30, 146);
  ctx.fillStyle = 'rgba(255,211,77,0.95)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`GATES ${game.gatesPassed}/${game.gatesTotal} · WIND ${game.windKnots} KT`, 30, 164);
}

export function drawRadarScope(ctx, plane, gates, thermals, deck, width, height) {
  const cx = width - 118, cy = height - 262, radius = 88;
  ctx.fillStyle = 'rgba(6,22,26,0.72)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(110,255,190,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(110,255,190,0.28)'; ctx.lineWidth = 1.2;
  for (const ring of [0.38, 0.7]) {
    ctx.beginPath(); ctx.arc(cx, cy, radius * ring, 0, Math.PI * 2); ctx.stroke();
  }
  const range = 6500;
  const plot = (east, north) => {
    const dx = (east - plane.east) / range, dz = (north - plane.north) / range;
    const sinH = Math.sin(plane.heading), cosH = Math.cos(plane.heading);
    const forward = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    const dist = Math.hypot(right, forward);
    const clampScale = dist > 0.96 ? 0.96 / dist : 1;
    return [cx + right * radius * clampScale, cy - forward * radius * clampScale];
  };
  for (const thermal of thermals) {
    const [x, y] = plot(thermal.east, thermal.north);
    ctx.strokeStyle = 'rgba(111,214,255,0.9)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
  }
  gates.forEach((gate, index) => {
    const [x, y] = plot(gate.east, gate.north);
    ctx.fillStyle = gate.passed ? 'rgba(92,220,140,0.75)' : (index === gates.findIndex((g) => !g.passed) ? '#ffd34d' : '#6fd6ff');
    ctx.beginPath(); ctx.arc(x, y, gate.passed ? 3.4 : 5, 0, Math.PI * 2); ctx.fill();
  });
  const [deckX, deckY] = plot(deck.east, deck.north);
  ctx.fillStyle = '#ff8c42';
  ctx.save();
  ctx.translate(deckX, deckY);
  ctx.rotate(deck.heading - plane.heading);
  ctx.fillRect(-4, -13, 8, 26);
  ctx.restore();
  ctx.fillStyle = 'rgba(180,255,215,0.9)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DECK', deckX, deckY + 24);
  // Own ship triangle and north tick.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 6, cy + 7); ctx.lineTo(cx - 6, cy + 7);
  ctx.closePath(); ctx.fill();
  const northAngle = -plane.heading;
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('N', cx + Math.sin(northAngle) * (radius - 13), cy - Math.cos(northAngle) * (radius - 13) + 4);
}

export function drawWarnings(ctx, plane, game, width, height) {
  const warnings = [];
  if (plane.stallWarning) warnings.push('STALL — NOSE DOWN, POWER UP');
  if (plane.fuel < 18) warnings.push('LOW FUEL — RIDE A THERMAL OR LAND');
  if (plane.alt - plane.groundBelow < 90 && plane.verticalSpeed < -9) warnings.push('PULL UP');
  if (game.deckState === 'too-fast') warnings.push('DECK: TOO FAST — FLAPS, THROTTLE BACK');
  if (game.deckState === 'misaligned') warnings.push('DECK: LINE UP WITH THE CENTRELINE');
  warnings.slice(0, 2).forEach((text, index) => {
    const blink = Math.sin(game.time * 7) > -0.25;
    if (!blink) return;
    ctx.fillStyle = 'rgba(120,16,10,0.82)';
    const w = 70 + text.length * 11.5;
    roundRect(ctx, width / 2 - w / 2, height - 238 + index * 46, w, 40, 10); ctx.fill();
    ctx.strokeStyle = '#ff7a66'; ctx.lineWidth = 1.8;
    roundRect(ctx, width / 2 - w / 2, height - 238 + index * 46, w, 40, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, height - 211 + index * 46);
  });
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
