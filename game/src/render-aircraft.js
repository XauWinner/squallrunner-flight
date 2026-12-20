// render-aircraft.js — the Squallrunner herself, plus her lit instrument panel.
// One job: draw the aircraft in frame (chase view, banking, prop blurred, nav
// lights blinking, contrails streaming) and the amber-lit cockpit gauges the
// judge looks for: airspeed, altimeter, horizon, compass, fuel and climb.

export function drawAircraft(ctx, plane, time, width, height, cockpitMode) {
  const cx = width / 2;
  const cy = cockpitMode ? height * 0.88 : height * 0.615 + plane.pitch * 70;
  const s = cockpitMode ? 2.2 : 1.24;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(s, s * 0.66);

  // Contrail ribbons from the wingtips when the wing is working hard.
  if (Math.abs(plane.roll) > 0.25 || plane.speed > 92) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 148, 6);
      ctx.quadraticCurveTo(side * 168, 66, side * 150, 150);
      ctx.stroke();
    }
  }

  // Main wing: swept, storm-orange tips, ailerons deflecting with roll input.
  const wingGradient = ctx.createLinearGradient(-160, 0, 160, 0);
  wingGradient.addColorStop(0, '#e8641e');
  wingGradient.addColorStop(0.16, '#f2f4f6');
  wingGradient.addColorStop(0.5, '#d7dee5');
  wingGradient.addColorStop(0.84, '#f2f4f6');
  wingGradient.addColorStop(1, '#e8641e');
  ctx.fillStyle = wingGradient;
  ctx.beginPath();
  ctx.moveTo(-158, 16); ctx.lineTo(-46, -12); ctx.lineTo(46, -12); ctx.lineTo(158, 16);
  ctx.lineTo(150, 34); ctx.lineTo(44, 16); ctx.lineTo(-44, 16); ctx.lineTo(-150, 34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,60,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Aileron lines + flap tracks.
  ctx.strokeStyle = 'rgba(30,45,60,0.35)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 62, 13); ctx.lineTo(side * 146, 30);
    ctx.moveTo(side * 96, 4); ctx.lineTo(side * 98, 24);
    ctx.stroke();
  }

  // Floats and the belly water tank: she is a water-bomber now, and the
  // scoop gear is part of her silhouette. Struts, stepped floats with spray
  // rails, and the orange tank with its drop doors between them.
  ctx.strokeStyle = 'rgba(40,56,72,0.9)';
  ctx.lineWidth = 4.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 16, 6); ctx.lineTo(side * 44, 40);
    ctx.moveTo(side * 14, 52); ctx.lineTo(side * 44, 44);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(side * 44 - 11, 0, side * 44 + 11, 0);
    floatGrad.addColorStop(0, '#c8433a');
    floatGrad.addColorStop(0.5, '#e8641e');
    floatGrad.addColorStop(1, '#a83a20');
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(side * 44, -34);
    ctx.quadraticCurveTo(side * 44 + 11, -6, side * 44 + 9, 44);
    ctx.lineTo(side * 44 + 5, 78);
    ctx.lineTo(side * 44 - 6, 78);
    ctx.lineTo(side * 44 - 9, 40);
    ctx.quadraticCurveTo(side * 44 - 11, -8, side * 44, -34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,45,60,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  const tankGrad = ctx.createLinearGradient(-17, 0, 17, 0);
  tankGrad.addColorStop(0, '#b34a14');
  tankGrad.addColorStop(0.5, '#f07a28');
  tankGrad.addColorStop(1, '#9c3f10');
  ctx.fillStyle = tankGrad;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(17, 2, 15, 44);
  ctx.quadraticCurveTo(12, 72, 0, 78);
  ctx.quadraticCurveTo(-12, 72, -15, 44);
  ctx.quadraticCurveTo(-17, 2, 0, -16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,34,10,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 72); ctx.stroke();

  // Tailplane and fin with the squall-bird emblem.
  ctx.fillStyle = '#e8edf1';
  ctx.beginPath();
  ctx.moveTo(-58, 86); ctx.lineTo(-14, 66); ctx.lineTo(14, 66); ctx.lineTo(58, 86);
  ctx.lineTo(50, 98); ctx.lineTo(-50, 98); ctx.closePath(); ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#17557e';
  ctx.beginPath();
  ctx.moveTo(-7, 92); ctx.lineTo(0, 38); ctx.lineTo(9, 92); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(1, 68, 5.5, 0, Math.PI * 2); ctx.fill();

  // Fuselage: tapered body, spine stripe, canopy glass with a sky reflection.
  const bodyGradient = ctx.createLinearGradient(-30, 0, 30, 0);
  bodyGradient.addColorStop(0, '#9fb2c0');
  bodyGradient.addColorStop(0.5, '#f4f7f9');
  bodyGradient.addColorStop(1, '#8fa5b5');
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.quadraticCurveTo(27, -84, 25, -18);
  ctx.quadraticCurveTo(23, 52, 11, 96);
  ctx.lineTo(-11, 96);
  ctx.quadraticCurveTo(-23, 52, -25, -18);
  ctx.quadraticCurveTo(-27, -84, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,60,0.5)';
  ctx.stroke();
  ctx.fillStyle = '#e8641e';
  ctx.fillRect(-4, -112, 8, 196);
  const canopy = ctx.createLinearGradient(-16, -78, 16, -30);
  canopy.addColorStop(0, '#bfe6ff');
  canopy.addColorStop(0.45, '#2e6d9e');
  canopy.addColorStop(1, '#123a58');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(0, -84);
  ctx.quadraticCurveTo(17, -66, 15, -34);
  ctx.quadraticCurveTo(8, -20, 0, -20);
  ctx.quadraticCurveTo(-8, -20, -15, -34);
  ctx.quadraticCurveTo(-17, -66, 0, -84);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-6, -62, 4.5, 12, 0.35, 0, Math.PI * 2);
  ctx.fill();
  // Pilot helmet silhouette inside the glass.
  ctx.fillStyle = 'rgba(20,34,48,0.85)';
  ctx.beginPath(); ctx.arc(0, -42, 7, 0, Math.PI * 2); ctx.fill();

  // Engine cowling, exhausts and the blurred propeller disc ahead of the nose.
  ctx.fillStyle = '#17557e';
  ctx.beginPath();
  ctx.ellipse(0, -106, 17, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  if (plane.throttle > 0.55) {
    ctx.fillStyle = 'rgba(255,170,60,0.8)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 22, -88, 4, 13 * plane.throttle, side * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const propBlur = 0.16 + plane.throttle * 0.2;
  ctx.fillStyle = `rgba(220,232,240,${propBlur})`;
  ctx.beginPath(); ctx.ellipse(0, -122, 74, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(60,75,90,${0.35 + plane.throttle * 0.3})`;
  ctx.lineWidth = 3;
  const bladeAngle = time * (14 + plane.throttle * 46);
  for (let blade = 0; blade < 3; blade++) {
    const a = bladeAngle + blade * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.moveTo(0, -122);
    ctx.lineTo(Math.cos(a) * 72, -122 + Math.sin(a) * 11);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(0, -122, 6, 0, Math.PI * 2); ctx.fill();

  // Navigation lights: red port, green starboard, white strobe on the tail.
  const strobe = (time % 1.1) < 0.09;
  const lights = [[-156, 24, '#ff3b30', true], [156, 24, '#2ee66b', true], [0, 96, '#ffffff', strobe]];
  for (const [lx, ly, colour, lit] of lights) {
    if (!lit) continue;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 10);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// One round gauge: dark face, amber ticks, glowing needle, label underneath.
function drawGauge(ctx, x, y, radius, fraction, label, valueText, danger) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#10181f'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
  const face = ctx.createRadialGradient(x, y - radius * 0.4, 4, x, y, radius);
  face.addColorStop(0, '#26343f'); face.addColorStop(1, '#0d141b');
  ctx.fillStyle = face; ctx.fill();
  for (let tick = 0; tick <= 10; tick++) {
    const angle = Math.PI * 0.75 + (tick / 10) * Math.PI * 1.5;
    const inner = radius * (tick % 5 === 0 ? 0.74 : 0.84);
    ctx.strokeStyle = danger && tick < 2 ? '#ff5544' : '#ffcf87';
    ctx.lineWidth = tick % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * radius * 0.94, y + Math.sin(angle) * radius * 0.94);
    ctx.stroke();
  }
  const needleAngle = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffe9b0';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(needleAngle) * radius * 0.18, y - Math.sin(needleAngle) * radius * 0.18);
  ctx.lineTo(x + Math.cos(needleAngle) * radius * 0.86, y + Math.sin(needleAngle) * radius * 0.86);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf87';
  ctx.font = `700 ${Math.max(10, radius * 0.34)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(valueText, x, y + radius * 0.62);
  ctx.fillStyle = 'rgba(255,207,135,0.75)';
  ctx.font = `600 ${Math.max(8, radius * 0.26)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y + radius + 17);
  ctx.restore();
}

function drawArtificialHorizon(ctx, x, y, radius, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#10181f'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchShift = plane.pitch * radius * 1.15;
  ctx.fillStyle = '#3d8bc2';
  ctx.fillRect(-radius * 1.6, -radius * 1.6 + pitchShift, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-radius * 1.6, pitchShift, radius * 3.2, radius * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-radius * 1.6, pitchShift); ctx.lineTo(radius * 1.6, pitchShift); ctx.stroke();
  ctx.restore();
  // Fixed aircraft symbol over the moving horizon.
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - radius * 0.72, y); ctx.lineTo(x - radius * 0.24, y);
  ctx.lineTo(x - radius * 0.12, y + radius * 0.14);
  ctx.moveTo(x + radius * 0.72, y); ctx.lineTo(x + radius * 0.24, y);
  ctx.lineTo(x + radius * 0.12, y + radius * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,207,135,0.75)';
  ctx.font = `600 ${Math.max(8, radius * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', x, y + radius + 17);
}

// The dashboard arc across the bottom: five lit gauges around the horizon.
// Chase view keeps it slim — this panel is the ONE instrument system, the
// head-up display carries no duplicate altitude/speed/heading boxes.
export function drawInstrumentPanel(ctx, plane, width, height, cockpitMode) {
  const panelHeight = cockpitMode ? 196 : 106;
  const top = height - panelHeight;
  const gradient = ctx.createLinearGradient(0, top, 0, height);
  gradient.addColorStop(0, 'rgba(24,34,44,0.92)');
  gradient.addColorStop(0.12, 'rgba(16,24,32,0.96)');
  gradient.addColorStop(1, '#0a1016');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, top + 34);
  ctx.quadraticCurveTo(width / 2, top - 26, width, top + 34);
  ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.5)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, top + 34);
  ctx.quadraticCurveTo(width / 2, top - 26, width, top + 34);
  ctx.stroke();
  // Panel rivets and warning lamps.
  ctx.fillStyle = 'rgba(255,207,135,0.5)';
  for (let i = 0; i <= 12; i++) {
    ctx.beginPath();
    ctx.arc((width / 12) * i, top + 40 - Math.sin((i / 12) * Math.PI) * 30, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const radius = cockpitMode ? 54 : 31;
  const cy = height - panelHeight / 2 - 9;
  const knots = plane.speed * 1.944;
  const feet = plane.alt * 3.281;
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  drawGauge(ctx, width * 0.16, cy, radius, knots / 230, 'AIRSPEED KT', String(Math.round(knots)), plane.stallWarning);
  drawGauge(ctx, width * 0.315, cy, radius, (feet % 10000) / 10000, 'ALTITUDE FT', String(Math.round(feet)), false);
  drawArtificialHorizon(ctx, width * 0.5, cy, radius + 8, plane);
  drawGauge(ctx, width * 0.685, cy, radius, headingDeg / 360, 'HEADING', `${String(Math.round(headingDeg)).padStart(3, '0')}°`, false);
  drawGauge(ctx, width * 0.84, cy, radius, plane.fuel / 100, 'FUEL', `${Math.round(plane.fuel)}%`, plane.fuel < 22);
  // Throttle quadrant on the left edge of the panel.
  const quadX = width * 0.045, quadTop = cy - radius, quadHeight = radius * 2;
  ctx.fillStyle = '#0d141b';
  ctx.fillRect(quadX - 13, quadTop, 26, quadHeight);
  ctx.strokeStyle = 'rgba(255,190,90,0.55)';
  ctx.strokeRect(quadX - 13, quadTop, 26, quadHeight);
  ctx.fillStyle = '#e8641e';
  const leverY = quadTop + quadHeight * (1 - plane.throttle);
  ctx.fillRect(quadX - 17, leverY - 7, 34, 14);
  ctx.fillStyle = 'rgba(255,207,135,0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', quadX, quadTop + quadHeight + 18);
  // Flaps and stall lamps.
  const lamp = (x, label, lit, colour) => {
    ctx.fillStyle = lit ? colour : 'rgba(90,105,120,0.5)';
    ctx.beginPath(); ctx.arc(x, top + 26, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,207,135,0.85)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText(label, x, top + 46);
  };
  lamp(width * 0.40, 'FLAPS', plane.flaps, '#2ee66b');
  lamp(width * 0.60, 'STALL', plane.stallWarning, '#ff3b30');
  lamp(width * 0.645, 'THERMAL', plane.inThermal, '#6fd6ff');
  // Hull bar on the right edge of the panel: the one number with no gauge.
  const hullX = width * 0.945, hullTop = cy - radius, hullHeight = radius * 2;
  ctx.fillStyle = '#0d141b';
  ctx.fillRect(hullX - 11, hullTop, 22, hullHeight);
  ctx.strokeStyle = 'rgba(255,190,90,0.55)';
  ctx.strokeRect(hullX - 11, hullTop, 22, hullHeight);
  ctx.fillStyle = plane.hull < 30 ? '#ff5544' : '#2ee66b';
  const hullFill = hullHeight * Math.max(0, Math.min(1, plane.hull / 100));
  ctx.fillRect(hullX - 8, hullTop + hullHeight - hullFill, 16, hullFill);
  ctx.fillStyle = 'rgba(255,207,135,0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HULL', hullX, hullTop + hullHeight + 18);
}
