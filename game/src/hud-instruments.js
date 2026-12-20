// hud-instruments.js — one slim head-up system, no duplicated instruments.
// One job: everything read at a glance. Altitude, speed, heading and fuel live
// ONLY on the lit panel gauges (render-aircraft.js); up here there is just a
// compass ribbon, the objective pill with its steering arrow, one score chip
// (gates/rescues/fires/cargo plus the Mara Voss rival-ghost gap and race
// position), one systems chip (buoys, water tank gauge, winch state and
// swing, thermal chain), the radar scope with Mara's crimson blip, warnings.

export function drawTopHud(ctx, plane, game, width) {
  const headingDeg = Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
  // Compass ribbon, top centre, slim.
  const ribbonWidth = 340, ribbonX = width / 2 - ribbonWidth / 2;
  ctx.fillStyle = 'rgba(8,20,30,0.55)';
  roundRect(ctx, ribbonX, 14, ribbonWidth, 34, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.45)'; ctx.lineWidth = 1.4;
  roundRect(ctx, ribbonX, 14, ribbonWidth, 34, 9); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.rect(ribbonX + 6, 14, ribbonWidth - 12, 34); ctx.clip();
  for (let deg = -55; deg <= 55; deg += 5) {
    const bearing = ((headingDeg + deg) % 360 + 360) % 360;
    const x = width / 2 + deg * 3;
    const major = bearing % 30 < 5;
    ctx.strokeStyle = 'rgba(200,238,255,0.85)';
    ctx.lineWidth = major ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 40); ctx.lineTo(x, major ? 30 : 35);
    ctx.stroke();
    if (bearing % 45 < 5) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(compassPoint(bearing), x, 27);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 7, 50); ctx.lineTo(width / 2 + 7, 50); ctx.lineTo(width / 2, 41);
  ctx.closePath(); ctx.fill();

  // Objective pill under the ribbon, steering arrow on its left.
  const objective = game.objectiveText;
  ctx.font = '700 17px system-ui, sans-serif';
  const bannerWidth = Math.min(600, 84 + ctx.measureText(objective).width);
  ctx.fillStyle = 'rgba(8,20,30,0.6)';
  roundRect(ctx, width / 2 - bannerWidth / 2, 56, bannerWidth, 38, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.7)'; ctx.lineWidth = 1.6;
  roundRect(ctx, width / 2 - bannerWidth / 2, 56, bannerWidth, 38, 11); ctx.stroke();
  ctx.save();
  ctx.translate(width / 2 - bannerWidth / 2 + 28, 75);
  ctx.rotate(game.targetRelativeBearing);
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(8, 7); ctx.lineTo(0, 2); ctx.lineTo(-8, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(objective, width / 2 + 18, 81);

  // Score chip, top left: sortie, score, and all four jobs in two lines.
  ctx.fillStyle = 'rgba(8,20,30,0.55)';
  roundRect(ctx, 14, 14, 292, 118, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.4)'; ctx.lineWidth = 1.3;
  roundRect(ctx, 14, 14, 292, 118, 10); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(160,225,255,0.92)';
  ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.fillText(game.sortieName.toUpperCase(), 26, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px ui-monospace, monospace';
  ctx.fillText(`SCORE ${game.score}`, 26, 61);
  ctx.fillStyle = 'rgba(255,211,77,0.95)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`GATES ${game.gatesPassed}/${game.gatesTotal} · RESCUES ${game.rescuesSaved}/${game.rescuesTotal}`, 26, 80);
  ctx.fillStyle = 'rgba(255,170,110,0.95)';
  ctx.fillText(`🔥 FIRES OUT ${game.firesOut}/${game.firesTotal} · 📦 CARGO ${game.cargoDelivered ? 'DELIVERED ✓' : game.cargoState.toUpperCase()}`, 26, 100);
  // Rival ghost race line: position + measured gap to Mara Voss.
  ctx.fillStyle = game.rivalPosition === 1 ? 'rgba(120,255,170,0.97)' : 'rgba(255,120,130,0.97)';
  ctx.font = '800 12.5px system-ui, sans-serif';
  ctx.fillText(`🏁 ${game.rivalLabel || 'RIVAL GHOST — MARA VOSS'}`, 26, 121);

  // Systems chip, top right: buoys, water tank gauge, winch, chain.
  ctx.fillStyle = 'rgba(8,20,30,0.55)';
  roundRect(ctx, width - 262, 14, 248, 96, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,140,90,0.5)'; ctx.lineWidth = 1.3;
  roundRect(ctx, width - 262, 14, 248, 96, 10); ctx.stroke();
  ctx.fillStyle = 'rgba(255,190,150,0.95)';
  ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.fillText('BUOYS SPACE · WATER X · WINCH V', width - 250, 34);
  for (let i = 0; i < 4; i++) {
    const cx = width - 232 + i * 34, cy = 56;
    ctx.lineWidth = 4.4;
    for (let q = 0; q < 4; q++) {
      ctx.strokeStyle = i < game.buoysLeft ? (q % 2 ? '#f4f7f9' : '#e8641e') : 'rgba(120,135,150,0.4)';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, (q / 4) * Math.PI * 2, ((q + 1) / 4) * Math.PI * 2);
      ctx.stroke();
    }
  }
  // Water tank gauge: blue fill, FULL flash, SCOOPING while it drinks.
  const tankX = width - 118, tankY = 44, tankW = 92, tankH = 15;
  ctx.fillStyle = 'rgba(10,30,44,0.85)';
  roundRect(ctx, tankX, tankY, tankW, tankH, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(111,214,255,0.8)'; ctx.lineWidth = 1.3;
  roundRect(ctx, tankX, tankY, tankW, tankH, 5); ctx.stroke();
  if (game.tankLevel > 0) {
    ctx.fillStyle = game.tankLevel > 0.55 ? '#3ec6ff' : '#2e7da8';
    roundRect(ctx, tankX + 2, tankY + 2, (tankW - 4) * game.tankLevel, tankH - 4, 4); ctx.fill();
  }
  ctx.fillStyle = '#d2f0ff';
  ctx.font = '800 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(game.scooping ? 'SCOOPING…' : game.tankLevel > 0.55 ? '💧 TANK FULL' : '💧 TANK', tankX + tankW / 2, tankY + 12);
  ctx.textAlign = 'left';
  ctx.font = '700 13px system-ui, sans-serif';
  if (game.carrying) {
    ctx.fillStyle = game.swingMetres > 30 ? '#ffb347' : '#6fd6ff';
    ctx.fillText(`📦 SLUNG · SWING ${game.swingMetres} M ${game.swingMetres > 30 ? '— SETTLE!' : '— STEADY'}`, width - 250, 80);
  } else if (game.winchOut) {
    ctx.fillStyle = '#6fd6ff';
    ctx.fillText('WINCH CABLE OUT — HOOK THE CRATE', width - 250, 80);
  } else if (game.chainCount > 1 && game.chainTimer > 0) {
    ctx.fillStyle = '#6fd6ff';
    ctx.fillText(`THERMAL CHAIN ×${game.chainCount} · ${Math.ceil(game.chainTimer)}s`, width - 250, 80);
  } else {
    ctx.fillStyle = 'rgba(200,230,245,0.85)';
    ctx.fillText(`WIND ${game.windKnots} KT · FEATS ${game.featsUnlocked}/24`, width - 250, 80);
  }
  ctx.fillStyle = 'rgba(200,230,245,0.8)';
  ctx.font = '600 11.5px system-ui, sans-serif';
  if (game.fuelPlan) {
    ctx.fillText(`FUEL PLAN: ${game.fuelPlan.verdict} · ${game.fuelPlan.reserveOnArrival}% AT DECK`, width - 250, 100);
  }

  // Event message pill, centre, only while it matters.
  if (game.messageTimer > 0 && game.message) {
    ctx.font = '800 20px system-ui, sans-serif';
    const msgWidth = 56 + ctx.measureText(game.message).width;
    ctx.fillStyle = 'rgba(8,20,30,0.72)';
    roundRect(ctx, width / 2 - msgWidth / 2, 104, msgWidth, 40, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(255,211,77,0.6)'; ctx.lineWidth = 1.4;
    roundRect(ctx, width / 2 - msgWidth / 2, 104, msgWidth, 40, 11); ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, width / 2, 131);
  }
}

export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}

export function drawRadarScope(ctx, plane, gates, thermals, deck, wrecks, width, height, fireFronts = [], cargoRun = null, rival = null) {
  const cx = width - 86, cy = height - 196, radius = 64;
  ctx.fillStyle = 'rgba(6,22,26,0.7)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(110,255,190,0.6)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(110,255,190,0.26)'; ctx.lineWidth = 1.1;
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
    ctx.strokeStyle = 'rgba(111,214,255,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.stroke();
  }
  for (const wreck of wrecks) {
    const [x, y] = plot(wreck.east, wreck.north);
    ctx.fillStyle = wreck.saved ? 'rgba(46,230,107,0.85)' : '#ff5544';
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
    if (!wreck.saved) {
      ctx.strokeStyle = 'rgba(255,85,68,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
    }
  }
  gates.forEach((gate, index) => {
    const [x, y] = plot(gate.east, gate.north);
    ctx.fillStyle = gate.passed ? 'rgba(92,220,140,0.75)' : (index === gates.findIndex((g) => !g.passed) ? '#ffd34d' : '#6fd6ff');
    ctx.beginPath(); ctx.arc(x, y, gate.passed ? 3 : 4.4, 0, Math.PI * 2); ctx.fill();
  });
  for (const front of fireFronts) {
    const [x, y] = plot(front.east, front.north);
    ctx.fillStyle = front.extinguished ? 'rgba(120,140,130,0.7)' : '#ff7a26';
    ctx.beginPath();
    ctx.moveTo(x, y - 6); ctx.lineTo(x + 4.6, y + 4); ctx.lineTo(x - 4.6, y + 4);
    ctx.closePath(); ctx.fill();
  }
  if (cargoRun) {
    const [zx, zy] = plot(cargoRun.dropZone.east, cargoRun.dropZone.north);
    ctx.strokeStyle = cargoRun.dropZone.satisfied ? 'rgba(46,230,107,0.9)' : '#6fd6ff';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(zx - 5, zy - 5, 10, 10);
    if (cargoRun.crate.state === 'waiting') {
      const [cx2, cy2] = plot(cargoRun.crate.east, cargoRun.crate.north);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(cx2 - 3.4, cy2 - 3.4, 6.8, 6.8);
    }
  }
  if (rival && !rival.finished) {
    // Mara Voss: crimson blip with a ring, so the chase is on the scope.
    const [rx, ry] = plot(rival.east, rival.north);
    ctx.fillStyle = '#ff4650';
    ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,70,80,0.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(rx, ry, 9.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,180,188,0.95)';
    ctx.font = '700 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MARA', rx, ry - 13);
  }
  const [deckX, deckY] = plot(deck.east, deck.north);
  ctx.fillStyle = '#ff8c42';
  ctx.save();
  ctx.translate(deckX, deckY);
  ctx.rotate(deck.heading - plane.heading);
  ctx.fillRect(-3.4, -11, 6.8, 22);
  ctx.restore();
  ctx.fillStyle = 'rgba(180,255,215,0.9)';
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DECK', deckX, deckY + 21);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 5.4, cy + 6); ctx.lineTo(cx - 5.4, cy + 6);
  ctx.closePath(); ctx.fill();
  const northAngle = -plane.heading;
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('N', cx + Math.sin(northAngle) * (radius - 11), cy - Math.cos(northAngle) * (radius - 11) + 4);
}

export function drawWarnings(ctx, plane, game, width, height) {
  const warnings = [];
  if (plane.stallWarning) warnings.push('STALL — NOSE DOWN, POWER UP');
  if (plane.fuel < 18) warnings.push('LOW FUEL — RIDE A THERMAL OR LAND');
  if (plane.alt - plane.groundBelow < 90 && plane.verticalSpeed < -9) warnings.push('PULL UP');
  if (game.deckState === 'too-fast') warnings.push('DECK: TOO FAST — FLAPS, THROTTLE BACK');
  if (game.deckState === 'misaligned') warnings.push('DECK: LINE UP WITH THE CENTRELINE');
  if (game.inSquallCell) warnings.push('SQUALL CELL — TURBULENCE');
  warnings.slice(0, 2).forEach((text, index) => {
    const blink = Math.sin(game.time * 7) > -0.25;
    if (!blink) return;
    ctx.font = '800 18px system-ui, sans-serif';
    const w = 64 + ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(120,16,10,0.82)';
    roundRect(ctx, width / 2 - w / 2, height - 212 + index * 44, w, 38, 10); ctx.fill();
    ctx.strokeStyle = '#ff7a66'; ctx.lineWidth = 1.8;
    roundRect(ctx, width / 2 - w / 2, height - 212 + index * 44, w, 38, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, height - 187 + index * 44);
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
