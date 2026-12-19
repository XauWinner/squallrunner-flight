// render-scene.js — sky, sea, islands and course furniture in one painter's pass.
// One job: project the 3D squall coast onto the canvas. A small hand-rolled
// perspective camera (no library) draws height-shaded terrain quads far-to-near
// with foam shores, sun glitter and drifting cloud shadow, then the living
// coast on top: harbour cranes, fishing boats, gull flocks, a smoking volcano,
// the lighthouse beam, rescue wrecks and the moving squall cell itself.

import { terrainHeightAt, terrainKindAt, TERRAIN_COLOURS, boatPositionAt, VOLCANO } from './world-terrain.js';
import { roundRect } from './hud-instruments.js';

export const SKY_STYLES = {
  day:    { top: '#2e6da8', horizon: '#c4dfef', fog: [196, 223, 239], sun: '#fff3c4', sunAlt: 0.62, sea: [22, 82, 112] },
  squall: { top: '#1f364e', horizon: '#829eb0', fog: [130, 158, 176], sun: '#e8e4c8', sunAlt: 0.4, sea: [14, 56, 82] },
  dusk:   { top: '#2b2a55', horizon: '#e8835a', fog: [196, 128, 104], sun: '#ffb347', sunAlt: 0.1, sea: [26, 52, 84] },
};

export function makeCamera(plane, mode) {
  const back = mode === 'cockpit' ? 6 : 46;
  const up = mode === 'cockpit' ? 4 : 15;
  const camEast = plane.east - Math.sin(plane.heading) * back;
  const camNorth = plane.north - Math.cos(plane.heading) * back;
  const camAlt = plane.alt + up - Math.sin(plane.pitch) * back * 0.55;
  return {
    east: camEast, north: camNorth, alt: camAlt,
    heading: plane.heading, pitch: plane.pitch * 0.62 + 0.085,
    roll: plane.roll * 0.42, focal: 640,
  };
}

// World point -> screen point, or null when behind the camera.
export function projectPoint(camera, east, north, alt, width, height) {
  const dx = east - camera.east, dz = north - camera.north, dy = alt - camera.alt;
  const sinH = Math.sin(camera.heading), cosH = Math.cos(camera.heading);
  const forward = dx * sinH + dz * cosH;
  if (forward < 8) return null;
  let right = dx * cosH - dz * sinH;
  let up = dy + forward * Math.tan(camera.pitch);
  const cosR = Math.cos(camera.roll), sinR = Math.sin(camera.roll);
  const rolledRight = right * cosR - up * sinR;
  const rolledUp = right * sinR + up * cosR;
  right = rolledRight; up = rolledUp;
  return {
    x: width / 2 + (right / forward) * camera.focal,
    y: height * 0.52 - (up / forward) * camera.focal,
    depth: forward,
    scale: camera.focal / forward,
  };
}

function foggedColour(colour, depth, sky) {
  const fogAmount = Math.min(0.92, Math.max(0, (depth - 1300) / 6200));
  const mix = (a, b) => Math.round(a + (b - a) * fogAmount);
  return `rgb(${mix(colour[0], sky.fog[0])},${mix(colour[1], sky.fog[1])},${mix(colour[2], sky.fog[2])})`;
}

// Deterministic 0..1 hash for per-quad texture: same coast every flight.
function hash2(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(zf);
  return (hash2(xi, zi) * (1 - u) + hash2(xi + 1, zi) * u) * (1 - v)
    + (hash2(xi, zi + 1) * (1 - u) + hash2(xi + 1, zi + 1) * u) * v;
}

export function drawSky(ctx, camera, sky, time, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.74);
  gradient.addColorStop(0, sky.top);
  gradient.addColorStop(0.72, sky.horizon);
  gradient.addColorStop(1, sky.horizon);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  // Sun disc with a halo, placed by heading so turns sweep it across the sky.
  const sunHeading = 2.25; // west-southwest, the storm light
  let relative = sunHeading - camera.heading;
  while (relative > Math.PI) relative -= Math.PI * 2;
  while (relative < -Math.PI) relative += Math.PI * 2;
  if (Math.abs(relative) < 1.25) {
    const sx = width / 2 + Math.tan(relative) * camera.focal;
    const sy = height * (0.52 - sky.sunAlt) + Math.tan(camera.pitch) * camera.focal * 0.6;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 210);
    halo.addColorStop(0, 'rgba(255,240,190,0.9)');
    halo.addColorStop(0.25, 'rgba(255,214,140,0.38)');
    halo.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 220, sy - 220, 440, 440);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
  }
  drawCloudLayer(ctx, camera, sky, time, width, height);
}

const CLOUDS = [];
for (let i = 0; i < 52; i++) {
  CLOUDS.push({
    east: ((i * 7919) % 17000) - 8500, north: ((i * 104729) % 17000) - 8500,
    alt: 1350 + (i % 7) * 170, size: 460 + (i % 5) * 210, shade: i % 3,
    low: i % 4 === 0, // scud: fast low shreds under the main deck
  });
}

function wrapOffset(value, span) {
  let v = value % span;
  if (v > span / 2) v -= span;
  if (v < -span / 2) v += span;
  return v;
}

function drawCloudLayer(ctx, camera, sky, time, width, height) {
  const drawn = [];
  for (const cloud of CLOUDS) {
    const drift = cloud.low ? 34 : 14;
    let east = cloud.east + time * drift, north = cloud.north + time * drift * 0.42;
    east = camera.east + wrapOffset(east - camera.east, 17000);
    north = camera.north + wrapOffset(north - camera.north, 17000);
    const alt = cloud.low ? cloud.alt * 0.52 : cloud.alt;
    const p = projectPoint(camera, east, north, alt, width, height);
    if (!p || p.depth > 9500) continue;
    drawn.push({ p, cloud });
  }
  drawn.sort((a, b) => b.p.depth - a.p.depth);
  const stormy = sky.top !== '#2e6da8';
  for (const { p, cloud } of drawn) {
    const w = cloud.size * p.scale * (cloud.low ? 0.55 : 1), h = w * 0.5;
    if (w < 16) continue;
    // Piled cumulus: a lit crown of lobes over a dark squall belly.
    const crown = stormy ? 'rgba(172,190,206,0.9)' : 'rgba(255,255,255,0.92)';
    const mid = stormy ? 'rgba(128,148,168,0.9)' : 'rgba(232,240,247,0.88)';
    const belly = stormy ? 'rgba(58,78,98,0.85)' : 'rgba(148,170,188,0.72)';
    const lobes = [
      [0, 0.02, 0.44, 0.36], [-0.36, 0.12, 0.31, 0.27], [0.38, 0.1, 0.33, 0.29],
      [-0.15, -0.22, 0.29, 0.32], [0.17, -0.26, 0.27, 0.34], [0.02, -0.42, 0.2, 0.27],
      [-0.5, 0.22, 0.2, 0.18], [0.54, 0.2, 0.21, 0.19],
    ];
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + h * 0.3, w * 0.46, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mid;
    for (const [ox, oy, rx, ry] of lobes) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, rx * w, ry * h * 1.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = crown;
    for (const [ox, oy, rx, ry] of lobes.slice(3, 6)) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h - h * 0.07, rx * w * 0.82, ry * h * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, camera, sky, time, width, height) {
  // Sea base under the quads: a smooth horizon-to-foreground gradient, so
  // antialiased quad edges blend into water, never into bright sky. (Quad
  // edges over sky read as graph paper — the v2 screenshot audit caught it.)
  const horizonY = height * 0.52 + Math.tan(camera.pitch) * camera.focal;
  const seaBase = ctx.createLinearGradient(0, horizonY, 0, height);
  const seaRgb = (f) => `rgb(${Math.round(sky.sea[0] * f)},${Math.round(sky.sea[1] * f)},${Math.round(sky.sea[2] * f)})`;
  seaBase.addColorStop(0, seaRgb(1.28));
  seaBase.addColorStop(0.45, seaRgb(1.02));
  seaBase.addColorStop(1, seaRgb(0.78));
  ctx.fillStyle = seaBase;
  ctx.fillRect(0, Math.max(0, horizonY - 2), width, height);
  const cell = 125, radius = 32; // 64x64 quads reaching ~4 km
  const centreEast = Math.round(camera.east / cell) * cell;
  const centreNorth = Math.round(camera.north / cell) * cell;
  const quads = [];
  for (let gx = -radius; gx < radius; gx++) {
    for (let gz = -radius; gz < radius; gz++) {
      const e0 = centreEast + gx * cell, n0 = centreNorth + gz * cell;
      const midEast = e0 + cell / 2, midNorth = n0 + cell / 2;
      const dx = midEast - camera.east, dz = midNorth - camera.north;
      const forward = dx * Math.sin(camera.heading) + dz * Math.cos(camera.heading);
      if (forward < -cell * 1.5) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > radius * cell) continue;
      quads.push({ e0, n0, dist, midEast, midNorth });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const quad of quads) {
    const corners = [
      [quad.e0, quad.n0], [quad.e0 + cell, quad.n0],
      [quad.e0 + cell, quad.n0 + cell], [quad.e0, quad.n0 + cell],
    ];
    const rawHeights = corners.map(([e, n]) => terrainHeightAt(e, n));
    const heights = rawHeights.map((h) => Math.max(0, h));
    const midRaw = terrainHeightAt(quad.midEast, quad.midNorth);
    const midHeight = Math.max(0, midRaw);
    const points = corners.map(([e, n], i) => projectPoint(camera, e, n, heights[i], width, height));
    if (points.some((p) => !p)) continue;
    const kind = terrainKindAt(quad.midEast, quad.midNorth, midHeight);
    let colour = kind === 'sea' ? [...sky.sea] : [...TERRAIN_COLOURS[kind]];
    // Per-quad texture: patchwork fields and forest floor, never a flat grid.
    const patch = hash2(quad.e0 / cell, quad.n0 / cell);
    const field = smoothNoise(quad.midEast / 480, quad.midNorth / 480);
    if (kind === 'sea') {
      // Depth tint and a very gentle swell only. No per-quad glitter step:
      // a whole 125 m quad flashing bright is graph paper, not water.
      // Sun glitter is drawn as tiny flecks after the fill, below.
      const depthTint = Math.min(1, Math.max(0, -midRaw / 38));
      colour = colour.map((c) => c * (0.88 + depthTint * 0.16));
      const swell = smoothNoise((quad.midEast + time * 22) / 1250, (quad.midNorth + time * 9) / 1250);
      colour = colour.map((c) => c * (0.982 + swell * 0.036));
      if (midRaw > -16) {
        const foamPulse = 0.55 + 0.45 * Math.sin(time * 2.1 + quad.midEast * 0.01 + quad.midNorth * 0.008);
        const foam = Math.max(0, (midRaw + 16) / 16) * foamPulse;
        colour = [
          colour[0] + (238 - colour[0]) * foam * 0.75,
          colour[1] + (246 - colour[1]) * foam * 0.75,
          colour[2] + (248 - colour[2]) * foam * 0.75,
        ];
      }
    } else {
      // Shore blend by height, so sand/grass/sea thresholds melt into a
      // beach instead of alternating checkerboard quads along the coast.
      if (midHeight < 30) {
        const t = Math.max(0, Math.min(1, midHeight / 30));
        const beach = [196, 176, 124];
        colour = colour.map((c, i) => beach[i] + (c - beach[i]) * t);
      }
      // Slope shading toward the west-southwest sun, plus patchwork tone.
      const slopeEast = (heights[1] + heights[2] - heights[0] - heights[3]) / cell;
      const slopeNorth = (heights[2] + heights[3] - heights[0] - heights[1]) / cell;
      const sunFace = slopeEast * -0.78 + slopeNorth * -0.62;
      let shade = Math.max(0.58, Math.min(1.34, 1 + sunFace * 0.66));
      shade *= 0.97 + patch * 0.02 + field * 0.08;
      if (kind === 'grass' && field > 0.62) colour = [122, 158, 76]; // meadow patch
      if (kind === 'pine' && field > 0.7) colour = [50, 112, 64];    // young stand
      if (kind === 'town' && field > 0.58) colour = [162, 142, 114]; // street block
      colour = colour.map((c) => c * shade);
    }
    // Drifting cloud shadow: the same wind that moves the clouds above.
    const shadow = smoothNoise((quad.midEast - time * 14) / 1500, (quad.midNorth - time * 6) / 1500);
    const shadowFactor = 1 - Math.max(0, shadow - 0.54) * 0.5;
    colour = colour.map((c) => c * shadowFactor);
    const fill = foggedColour(colour, quad.dist, sky);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fill();
    // Stroke in the fill colour seals the antialiased seam between quads.
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Sun glitter: a few tiny flecks on near water, twinkling with time.
    if (kind === 'sea' && quad.dist < 2100
      && hash2(quad.e0 / cell + Math.floor(time * 2.4), quad.n0 / cell) > 0.9) {
      const fleck = projectPoint(camera, quad.midEast, quad.midNorth, 1, width, height);
      if (fleck) {
        ctx.fillStyle = 'rgba(230,246,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(fleck.x, fleck.y, Math.max(1.4, 15 * fleck.scale), Math.max(0.7, 4 * fleck.scale), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawGateRing(ctx, camera, gate, state, time, width, height) {
  const centre = projectPoint(camera, gate.east, gate.north, gate.alt, width, height);
  if (!centre) return;
  const rightEast = Math.cos(gate.heading), rightNorth = -Math.sin(gate.heading);
  const segments = 34;
  const ringPoints = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const side = Math.cos(angle) * gate.radius;
    const up = Math.sin(angle) * gate.radius;
    const p = projectPoint(camera,
      gate.east + rightEast * side, gate.north + rightNorth * side,
      gate.alt + up, width, height);
    if (!p) return;
    ringPoints.push(p);
  }
  const pulse = state === 'next' ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
  const colours = { next: `rgba(255,196,64,${pulse})`, passed: 'rgba(92,220,140,0.55)', future: 'rgba(110,210,255,0.6)' };
  if (state === 'next') {
    const base = projectPoint(camera, gate.east, gate.north, 0, width, height);
    if (base) {
      ctx.strokeStyle = 'rgba(255,196,64,0.16)';
      ctx.lineWidth = Math.max(1.5, 13 * centre.scale);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(centre.x, centre.y); ctx.stroke();
    }
  }
  ctx.lineJoin = 'round';
  for (const [widthScale, style] of [[2.6, 'rgba(255,255,255,0.22)'], [1.5, colours[state]]]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1.6, gate.radius * 0.055 * centre.scale * widthScale);
    ctx.beginPath();
    ringPoints.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  // Ring lights chase around the next gate; chevrons point the way through.
  if (state === 'next' && centre.scale > 0.05) {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + time * 1.8;
      const p = projectPoint(camera,
        gate.east + rightEast * Math.cos(angle) * gate.radius,
        gate.north + rightNorth * Math.cos(angle) * gate.radius,
        gate.alt + Math.sin(angle) * gate.radius, width, height);
      if (!p) continue;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 6 * centre.scale), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd34d';
    const s = Math.max(7, 30 * centre.scale);
    for (const offset of [-1.35, 1.35]) {
      const p = projectPoint(camera,
        gate.east + rightEast * gate.radius * offset,
        gate.north + rightNorth * gate.radius * offset, gate.alt, width, height);
      if (!p) continue;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s * 0.8, p.y); ctx.lineTo(p.x, p.y + s);
      ctx.lineTo(p.x - s * 0.8, p.y); ctx.closePath(); ctx.fill();
    }
  }
}

export function drawThermalColumn(ctx, camera, thermal, time, width, height) {
  const spiral = [];
  for (let i = 0; i <= 44; i++) {
    const rise = (i / 44) * 1150;
    const angle = time * 1.7 + rise * 0.0085;
    const radius = thermal.radius * (0.32 + 0.52 * (rise / 1150));
    const p = projectPoint(camera,
      thermal.east + Math.cos(angle) * radius,
      thermal.north + Math.sin(angle) * radius, 40 + rise, width, height);
    if (!p || p.depth > 5600) continue;
    spiral.push(p);
  }
  if (spiral.length > 6) {
    ctx.strokeStyle = 'rgba(140,225,255,0.5)';
    ctx.lineWidth = Math.max(1.6, 7 * spiral[0].scale);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    spiral.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,248,255,0.65)';
    ctx.lineWidth = Math.max(1, 2.6 * spiral[0].scale);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const rise = ((time * 46 + i * 61) % 1250);
    const angle = time * 1.7 + i * 0.85;
    const radius = thermal.radius * (0.35 + 0.5 * (rise / 1250));
    const p = projectPoint(camera,
      thermal.east + Math.cos(angle) * radius,
      thermal.north + Math.sin(angle) * radius, 40 + rise, width, height);
    if (!p || p.depth > 5200) continue;
    const size = Math.max(1.4, 15 * p.scale);
    ctx.fillStyle = `rgba(190,240,255,${0.5 * (1 - rise / 1400)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
  }
  const tag = projectPoint(camera, thermal.east, thermal.north, 980, width, height);
  if (tag && tag.depth < 4200) {
    const labelW = Math.max(64, 210 * tag.scale), labelH = Math.max(17, 46 * tag.scale);
    ctx.fillStyle = 'rgba(8,34,48,0.72)';
    roundRect(ctx, tag.x - labelW / 2, tag.y - labelH / 2, labelW, labelH, labelH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,225,255,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#c9f2ff';
    ctx.font = `800 ${Math.max(10, 30 * tag.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('THERMAL ↑', tag.x, tag.y + Math.max(3.5, 10 * tag.scale));
  }
}

export function drawCarrierDeck(ctx, camera, deck, time, width, height) {
  const sinH = Math.sin(deck.heading), cosH = Math.cos(deck.heading);
  const corner = (along, across, alt) => projectPoint(camera,
    deck.east + sinH * along + cosH * across,
    deck.north + cosH * along - sinH * across, alt, width, height);
  const deckAlt = deck.deckAlt;
  const hull = [corner(-235, -52, 0), corner(235, -52, 0), corner(235, 52, 0), corner(-235, 52, 0)];
  const deckTop = [corner(-215, -40, deckAlt), corner(215, -40, deckAlt), corner(215, 40, deckAlt), corner(-215, 40, deckAlt)];
  if (hull.some((p) => !p) || deckTop.some((p) => !p)) return;
  const poly = (points, style) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
  };
  // Wake trailing behind the moving deck, foam widening astern.
  const wake = [corner(-235, -28, 1), corner(-235, 28, 1), corner(-780, 76, 1), corner(-780, -76, 1)];
  if (!wake.some((p) => !p)) poly(wake, 'rgba(225,242,250,0.22)');
  const bowFoam = corner(238, 0, 1);
  if (bowFoam) {
    ctx.fillStyle = 'rgba(240,250,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(bowFoam.x, bowFoam.y, Math.max(2, 46 * bowFoam.scale), Math.max(1, 13 * bowFoam.scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  poly(hull, '#33414e');
  poly([hull[0], hull[1], deckTop[1], deckTop[0]], '#46586a');
  poly([hull[3], hull[2], deckTop[2], deckTop[3]], '#3a4a5a');
  poly(deckTop, '#222c36');
  for (let along = -190; along <= 190; along += 42) {
    const a = corner(along, -3.4, deckAlt + 0.6), b = corner(along + 22, 3.4, deckAlt + 0.6);
    if (a && b) {
      ctx.strokeStyle = '#f4f7f9';
      ctx.lineWidth = Math.max(1.2, 5.5 * a.scale);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  const blink = Math.sin(time * 4.2) > 0;
  for (let along = -205; along <= 205; along += 34) {
    for (const across of [-37, 37]) {
      const p = corner(along, across, deckAlt + 2);
      if (!p) continue;
      ctx.fillStyle = blink ? '#ffd34d' : '#ff9d2e';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 5 * p.scale), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Island tower with a lit bridge, offset to starboard like a real carrier.
  const towerBase = corner(60, 52, deckAlt), towerTop = corner(60, 52, deckAlt + 62);
  const towerSide = corner(112, 52, deckAlt + 62), towerSideBase = corner(112, 52, deckAlt);
  if (towerBase && towerTop && towerSide && towerSideBase) {
    poly([towerBase, towerSideBase, towerSide, towerTop], '#3c4c5c');
    ctx.fillStyle = '#ffe9a8';
    const bridge = corner(86, 52, deckAlt + 50);
    if (bridge) ctx.fillRect(bridge.x - 10 * bridge.scale, bridge.y - 3.4 * bridge.scale, 20 * bridge.scale, 6.8 * bridge.scale);
    const mast = corner(86, 52, deckAlt + 96);
    if (mast) {
      ctx.strokeStyle = '#2c3947';
      ctx.lineWidth = Math.max(1.2, 3.4 * mast.scale);
      ctx.beginPath(); ctx.moveTo(towerTop.x, towerTop.y); ctx.lineTo(mast.x, mast.y); ctx.stroke();
      ctx.fillStyle = Math.sin(time * 3.2) > 0 ? '#ff5544' : '#771f18';
      ctx.beginPath(); ctx.arc(mast.x, mast.y, Math.max(1.6, 4.6 * mast.scale), 0, Math.PI * 2); ctx.fill();
    }
  }
  const stern = corner(-168, 0, deckAlt + 1);
  if (stern && stern.scale > 0.05) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `800 ${Math.max(9, 34 * stern.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(deck.name, stern.x, stern.y);
  }
}

// ---- The living coast: one distance-sorted pass over every prop. ----
export function drawProps(ctx, camera, world, sky, time, width, height) {
  const items = [];
  const add = (kind, item, east, north, range) => {
    const dist = Math.hypot(east - camera.east, north - camera.north);
    if (dist < range) items.push({ kind, item, dist });
  };
  for (const house of world.houses) add('house', house, house.east, house.north, 4600);
  for (const tree of world.trees) add('tree', tree, tree.east, tree.north, 3400);
  for (const box of world.harbour.containers) add('container', box, box.east, box.north, 4600);
  for (const crane of world.harbour.cranes) add('crane', crane, crane.east, crane.north, 4200);
  for (const boat of world.boats) {
    const pos = boatPositionAt(boat, time);
    add('boat', pos, pos.east, pos.north, 4200);
  }
  for (const mark of world.landmarks) add('landmark', mark, mark.east, mark.north, 6000);
  add('volcano', VOLCANO, VOLCANO.east, VOLCANO.north, 11000);
  items.sort((a, b) => b.dist - a.dist); // painter's order, far to near
  const dusk = sky.top === '#2b2a55';
  const gloomy = sky.top !== '#2e6da8';
  // Keep the NEAREST props (the tail of the far-to-near sort). Slicing the
  // head kept the farthest and silently dropped every prop beside the
  // flight line — the coast looked empty exactly where the pilot flies.
  for (const { kind, item } of items.slice(-420)) {
    if (kind === 'tree') drawPine(ctx, camera, item, width, height);
    else if (kind === 'house') drawHouse(ctx, camera, item, gloomy, width, height);
    else if (kind === 'container') drawContainer(ctx, camera, item, width, height);
    else if (kind === 'crane') drawCrane(ctx, camera, item, time, width, height);
    else if (kind === 'boat') drawBoat(ctx, camera, item, time, width, height);
    else if (kind === 'landmark') drawLandmark(ctx, camera, item, time, gloomy, width, height);
    else if (kind === 'volcano') drawVolcanoSmoke(ctx, camera, time, dusk, width, height);
  }
  drawFlocks(ctx, camera, world.flocks, time, width, height);
}

function groundShadow(ctx, base, halfWidth) {
  ctx.fillStyle = 'rgba(10,26,20,0.3)';
  ctx.beginPath();
  ctx.ellipse(base.x + halfWidth * 0.5, base.y, halfWidth * 1.15, halfWidth * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPine(ctx, camera, tree, width, height) {
  const base = projectPoint(camera, tree.east, tree.north, tree.ground, width, height);
  if (!base) return;
  const top = projectPoint(camera, tree.east, tree.north, tree.ground + tree.tall, width, height);
  if (!top) return;
  const halfWidth = Math.max(1.4, 22 * base.scale);
  groundShadow(ctx, base, halfWidth);
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = Math.max(1, 3.4 * base.scale);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - (base.y - top.y) * 0.22); ctx.stroke();
  const tones = ['#1e5232', '#27663e', '#2f7a48'];
  for (let layer = 0; layer < 3; layer++) {
    const t0 = layer / 3, t1 = (layer + 1.15) / 3;
    const yBase = base.y - (base.y - top.y) * t0;
    const yTop = base.y - (base.y - top.y) * Math.min(1, t1);
    const w = halfWidth * (1 - t0 * 0.55);
    ctx.fillStyle = tones[Math.min(2, layer + (tree.tone > 0.6 ? 1 : 0))];
    ctx.beginPath();
    ctx.moveTo(base.x, yTop);
    ctx.lineTo(base.x - w, yBase);
    ctx.lineTo(base.x + w, yBase);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, camera, house, gloomy, width, height) {
  const base = projectPoint(camera, house.east, house.north, house.ground, width, height);
  if (!base) return;
  const top = projectPoint(camera, house.east, house.north, house.ground + house.tall, width, height);
  if (!top) return;
  const halfWidth = Math.max(1.6, house.wide * 0.8 * base.scale);
  groundShadow(ctx, base, halfWidth);
  ctx.fillStyle = house.wall;
  ctx.fillRect(base.x - halfWidth, top.y, halfWidth * 2, base.y - top.y);
  ctx.fillStyle = 'rgba(40,50,60,0.28)';
  ctx.fillRect(base.x, top.y, halfWidth, base.y - top.y);
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(base.x - halfWidth * 1.18, top.y);
  ctx.lineTo(base.x, top.y - halfWidth * 0.78);
  ctx.lineTo(base.x + halfWidth * 1.18, top.y);
  ctx.closePath(); ctx.fill();
  const win = Math.max(1, 5 * base.scale);
  ctx.fillStyle = gloomy ? 'rgba(255,214,120,0.98)' : 'rgba(46,74,96,0.85)';
  const rows = house.tall > 42 ? 3 : 2;
  for (let r = 0; r < rows; r++) {
    for (const fx of [-0.52, 0.18]) {
      ctx.fillRect(base.x + halfWidth * fx, top.y + (base.y - top.y) * (0.22 + r * 0.27), win, win * 1.25);
    }
  }
}

function drawContainer(ctx, camera, box, width, height) {
  const ground = Math.max(0, terrainHeightAt(box.east, box.north));
  const base = projectPoint(camera, box.east, box.north, ground, width, height);
  if (!base) return;
  const top = projectPoint(camera, box.east, box.north, ground + box.stack * 19, width, height);
  if (!top) return;
  const halfWidth = Math.max(1.4, 40 * base.scale);
  ctx.fillStyle = box.colour;
  ctx.fillRect(base.x - halfWidth, top.y, halfWidth * 2, base.y - top.y);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(base.x - halfWidth, top.y, halfWidth * 2, Math.max(1, 4 * base.scale));
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 1; i < box.stack; i++) {
    ctx.fillRect(base.x - halfWidth, top.y + (base.y - top.y) * (i / box.stack), halfWidth * 2, 1.4);
  }
}

function drawCrane(ctx, camera, crane, time, width, height) {
  const ground = Math.max(0, terrainHeightAt(crane.east, crane.north));
  const base = projectPoint(camera, crane.east, crane.north, ground, width, height);
  const top = projectPoint(camera, crane.east, crane.north, ground + crane.tall, width, height);
  if (!base || !top) return;
  const slew = Math.sin(time * 0.16 + crane.phase) * 0.9 + 0.7;
  const jibEnd = projectPoint(camera,
    crane.east + Math.sin(slew) * 200, crane.north + Math.cos(slew) * 200,
    ground + crane.tall, width, height);
  const legSpread = Math.max(2.4, 46 * base.scale);
  ctx.strokeStyle = '#c8641e';
  ctx.lineWidth = Math.max(2, 7 * base.scale);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(base.x + side * legSpread, base.y);
    ctx.lineTo(top.x + side * legSpread * 0.35, top.y);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(base.x - legSpread, base.y - (base.y - top.y) * 0.5);
  ctx.lineTo(base.x + legSpread, base.y - (base.y - top.y) * 0.5); ctx.stroke();
  if (jibEnd) {
    ctx.strokeStyle = '#e07a28';
    ctx.lineWidth = Math.max(1.6, 4.4 * base.scale);
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(jibEnd.x, jibEnd.y); ctx.stroke();
    // Cable and the container it is lifting, swaying gently.
    const loadY = jibEnd.y + (base.y - top.y) * (0.42 + 0.1 * Math.sin(time * 0.3 + crane.phase));
    ctx.strokeStyle = 'rgba(30,40,50,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(jibEnd.x, jibEnd.y); ctx.lineTo(jibEnd.x, loadY); ctx.stroke();
    const loadW = Math.max(2, 30 * base.scale), loadH = Math.max(1.4, 13 * base.scale);
    ctx.fillStyle = crane.phase > 1 ? '#2e7da8' : '#c8433a';
    ctx.fillRect(jibEnd.x - loadW / 2, loadY, loadW, loadH);
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(1.6, 4.6 * base.scale), 0, Math.PI * 2); ctx.fill();
}

function drawBoat(ctx, camera, boat, time, width, height) {
  const bob = Math.sin(time * 1.6 + boat.east * 0.01) * 1.6;
  const base = projectPoint(camera, boat.east, boat.north, bob, width, height);
  if (!base) return;
  const sinH = Math.sin(boat.heading), cosH = Math.cos(boat.heading);
  const pt = (along, across, alt) => projectPoint(camera,
    boat.east + sinH * along + cosH * across,
    boat.north + cosH * along - sinH * across, alt + bob, width, height);
  const bow = pt(48, 0, 8), sternL = pt(-42, -16, 8), sternR = pt(-42, 16, 8);
  const wakeL = pt(-175, -36, 0.5), wakeR = pt(-175, 36, 0.5);
  if (!bow || !sternL || !sternR) return;
  if (wakeL && wakeR) {
    ctx.fillStyle = 'rgba(230,244,250,0.4)';
    ctx.beginPath();
    ctx.moveTo(sternL.x, sternL.y); ctx.lineTo(sternR.x, sternR.y);
    ctx.lineTo(wakeR.x, wakeR.y); ctx.lineTo(wakeL.x, wakeL.y);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = boat.colour;
  ctx.beginPath();
  ctx.moveTo(bow.x, bow.y); ctx.lineTo(sternR.x, sternR.y); ctx.lineTo(sternL.x, sternL.y);
  ctx.closePath(); ctx.fill();
  const cabin = pt(-11, 0, 28), mastTop = pt(11, 0, 74), sailFoot = pt(-31, 0, 17);
  if (cabin) {
    ctx.fillStyle = '#f2f4f6';
    const cw = Math.max(2.2, 21 * base.scale);
    ctx.fillRect(cabin.x - cw / 2, cabin.y, cw, Math.max(2, 18 * base.scale));
  }
  if (mastTop && sailFoot) {
    ctx.strokeStyle = '#4a3a2c';
    ctx.lineWidth = Math.max(1, 2.6 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(mastTop.x, mastTop.y); ctx.stroke();
    ctx.fillStyle = 'rgba(248,250,252,0.94)';
    ctx.beginPath();
    ctx.moveTo(mastTop.x, mastTop.y);
    ctx.lineTo(sailFoot.x, sailFoot.y);
    ctx.lineTo(base.x, base.y - Math.max(1, 8 * base.scale));
    ctx.closePath(); ctx.fill();
  }
}

function drawLandmark(ctx, camera, mark, time, gloomy, width, height) {
  const ground = Math.max(0, terrainHeightAt(mark.east, mark.north));
  const base = projectPoint(camera, mark.east, mark.north, ground, width, height);
  const top = projectPoint(camera, mark.east, mark.north, ground + mark.tall, width, height);
  if (!base || !top) return;
  const w = Math.max(3, 26 * base.scale);
  if (mark.kind === 'lighthouse') {
    groundShadow(ctx, base, w);
    for (let band = 0; band < 5; band++) {
      const y0 = base.y + (top.y - base.y) * (band / 5);
      const y1 = base.y + (top.y - base.y) * ((band + 1) / 5);
      const taper = 1 - band * 0.09;
      ctx.fillStyle = band % 2 ? '#e8eef2' : '#c8433a';
      ctx.beginPath();
      ctx.moveTo(base.x - (w / 2) * taper, y0);
      ctx.lineTo(base.x + (w / 2) * taper, y0);
      ctx.lineTo(base.x + (w / 2) * (taper - 0.09), y1);
      ctx.lineTo(base.x - (w / 2) * (taper - 0.09), y1);
      ctx.closePath(); ctx.fill();
    }
    // Lamp room and the rotating beam, bright in gloom, a glint by day.
    ctx.fillStyle = '#22303c';
    ctx.fillRect(top.x - w * 0.34, top.y - w * 0.5, w * 0.68, w * 0.5);
    const lampY = top.y - w * 0.25;
    const beamAngle = time * 0.55;
    const beamAlpha = gloomy ? 0.34 : 0.13;
    for (const dir of [0, Math.PI]) {
      const bx = top.x + Math.cos(beamAngle + dir) * Math.max(60, 520 * base.scale);
      const by = lampY + Math.sin(beamAngle + dir) * Math.max(10, 60 * base.scale);
      const grad = ctx.createLinearGradient(top.x, lampY, bx, by);
      grad.addColorStop(0, `rgba(255,240,180,${beamAlpha})`);
      grad.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(top.x, lampY);
      ctx.lineTo(bx, by - Math.max(4, 34 * base.scale));
      ctx.lineTo(bx, by + Math.max(4, 34 * base.scale));
      ctx.closePath(); ctx.fill();
    }
    const glow = ctx.createRadialGradient(top.x, lampY, 0, top.x, lampY, Math.max(5, 30 * base.scale));
    glow.addColorStop(0, 'rgba(255,244,190,0.95)');
    glow.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(top.x, lampY, Math.max(5, 30 * base.scale), 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = '#3a4652';
    ctx.lineWidth = Math.max(1.6, 4.4 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.8, base.y); ctx.lineTo(top.x, top.y + (base.y - top.y) * 0.4);
    ctx.moveTo(base.x + w * 0.8, base.y); ctx.lineTo(top.x, top.y + (base.y - top.y) * 0.4);
    ctx.stroke();
    ctx.fillStyle = Math.sin(time * 3) > 0 ? '#ff5544' : '#771f18';
    ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, 6.5 * base.scale), 0, Math.PI * 2); ctx.fill();
  }
}

function drawVolcanoSmoke(ctx, camera, time, dusk, width, height) {
  const summit = projectPoint(camera, VOLCANO.east, VOLCANO.north, VOLCANO.summitAlt, width, height);
  if (!summit) return;
  if (dusk) {
    const glow = ctx.createRadialGradient(summit.x, summit.y, 0, summit.x, summit.y, Math.max(8, 90 * summit.scale));
    glow.addColorStop(0, 'rgba(255,110,40,0.75)');
    glow.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(summit.x, summit.y, Math.max(8, 90 * summit.scale), 0, Math.PI * 2); ctx.fill();
  }
  // Smoke puffs rise, drift with the squall wind, swell and fade.
  for (let i = 0; i < 16; i++) {
    const age = ((time * 0.055 + i / 16) % 1);
    const east = VOLCANO.east + age * 900 + Math.sin(i * 7.3) * 60;
    const north = VOLCANO.north + age * 380;
    const alt = VOLCANO.summitAlt + age * 620;
    const p = projectPoint(camera, east, north, alt, width, height);
    if (!p) continue;
    const r = (46 + age * 230) * p.scale;
    if (r < 2) continue;
    ctx.fillStyle = `rgba(196,202,208,${0.34 * (1 - age)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(120,128,136,${0.22 * (1 - age)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y + r * 0.3, r * 0.72, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFlocks(ctx, camera, flocks, time, width, height) {
  ctx.strokeStyle = 'rgba(240,248,252,0.92)';
  ctx.lineCap = 'round';
  for (const flock of flocks) {
    for (let i = 0; i < flock.count; i++) {
      const angle = time * 0.22 + flock.phase + (i / flock.count) * Math.PI * 2;
      const radius = flock.radius * (0.75 + 0.25 * Math.sin(i * 3.7));
      const east = flock.east + Math.cos(angle) * radius;
      const north = flock.north + Math.sin(angle) * radius;
      const alt = flock.alt + Math.sin(time * 0.9 + i * 1.7) * 26;
      const p = projectPoint(camera, east, north, alt, width, height);
      if (!p || p.depth > 4200) continue;
      const wing = Math.max(2.2, 17 * p.scale);
      const flap = Math.sin(time * 9 + i * 2.3) * wing * 0.55;
      ctx.lineWidth = Math.max(1.1, 2.6 * p.scale);
      ctx.beginPath();
      ctx.moveTo(p.x - wing, p.y - flap);
      ctx.quadraticCurveTo(p.x - wing * 0.4, p.y + wing * 0.18, p.x, p.y);
      ctx.quadraticCurveTo(p.x + wing * 0.4, p.y + wing * 0.18, p.x + wing, p.y - flap);
      ctx.stroke();
    }
  }
}

// ---- Rescue wrecks, falling buoys and the aim marker. ----
export function drawWreck(ctx, camera, wreck, time, width, height) {
  const bob = Math.sin(time * 1.9 + wreck.index * 2.2) * 1.8;
  const base = projectPoint(camera, wreck.east, wreck.north, bob, width, height);
  if (!base || base.depth > 7000) return;
  const sinH = Math.sin(wreck.driftHeading), cosH = Math.cos(wreck.driftHeading);
  const pt = (along, across, alt) => projectPoint(camera,
    wreck.east + sinH * along + cosH * across,
    wreck.north + cosH * along - sinH * across, alt + bob, width, height);
  // Target ring on the water: splash the buoy inside it.
  const ringPulse = 0.65 + 0.35 * Math.sin(time * 3.4 + wreck.index);
  ctx.strokeStyle = wreck.saved
    ? 'rgba(46,230,107,0.85)'
    : `rgba(255,84,60,${ringPulse})`;
  ctx.lineWidth = Math.max(1.6, 6 * base.scale);
  ctx.beginPath();
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const p = projectPoint(camera,
      wreck.east + Math.cos(a) * wreck.radius,
      wreck.north + Math.sin(a) * wreck.radius, 1.5, width, height);
    if (!p) continue;
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Capsized hull, broken mast, a survivor waving on the keel.
  const bow = pt(48, 0, 10), stern = pt(-44, 0, 4), keel = pt(3, 0, 20);
  if (bow && stern && keel) {
    ctx.fillStyle = wreck.saved ? '#3f7d5c' : '#8c3b2e';
    ctx.beginPath();
    ctx.moveTo(stern.x, stern.y); ctx.lineTo(keel.x, keel.y); ctx.lineTo(bow.x, bow.y);
    ctx.lineTo(base.x, base.y + Math.max(1, 5 * base.scale));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a3a2c';
    ctx.lineWidth = Math.max(1, 2.8 * base.scale);
    const mastTop = pt(10, 6, 34);
    if (mastTop) {
      ctx.beginPath(); ctx.moveTo(keel.x, keel.y); ctx.lineTo(mastTop.x, mastTop.y); ctx.stroke();
    }
    // Foam collar where the sea worries the hull.
    ctx.fillStyle = 'rgba(238,248,252,0.5)';
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, Math.max(2, 44 * base.scale), Math.max(1, 11 * base.scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!wreck.saved) {
    // Red flare climbing and guttering over the wreck, on a 3-second cycle.
    const cycle = (time * 0.34 + wreck.index * 0.37) % 1;
    const flareAlt = 16 + cycle * 150;
    const flare = projectPoint(camera,
      wreck.east + Math.sin(time * 2 + wreck.index) * 12,
      wreck.north, flareAlt, width, height);
    if (flare) {
      const glow = ctx.createRadialGradient(flare.x, flare.y, 0, flare.x, flare.y, Math.max(5, 52 * flare.scale));
      glow.addColorStop(0, `rgba(255,70,50,${0.85 * (1 - cycle * 0.6)})`);
      glow.addColorStop(1, 'rgba(255,70,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(flare.x, flare.y, Math.max(5, 52 * flare.scale), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd9d2';
      ctx.beginPath(); ctx.arc(flare.x, flare.y, Math.max(1.6, 5 * flare.scale), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,100,0.4)';
      ctx.lineWidth = Math.max(1, 2.4 * flare.scale);
      ctx.beginPath(); ctx.moveTo(flare.x, flare.y); ctx.lineTo(base.x, base.y); ctx.stroke();
    }
  }
  // SOS / SAVED tag so the job reads at thumbnail size.
  const tag = projectPoint(camera, wreck.east, wreck.north, 120, width, height);
  if (tag && tag.depth < 4600) {
    const label = wreck.saved ? '✓ SAVED' : 'SOS — DROP BUOY';
    const labelW = Math.max(58, (wreck.saved ? 150 : 250) * tag.scale);
    const labelH = Math.max(16, 44 * tag.scale);
    ctx.fillStyle = wreck.saved ? 'rgba(8,44,26,0.78)' : 'rgba(52,14,10,0.78)';
    roundRect(ctx, tag.x - labelW / 2, tag.y - labelH / 2, labelW, labelH, labelH / 2);
    ctx.fill();
    ctx.strokeStyle = wreck.saved ? 'rgba(46,230,107,0.9)' : 'rgba(255,110,90,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = wreck.saved ? '#b8ffd2' : '#ffd9d2';
    ctx.font = `800 ${Math.max(10, 29 * tag.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, tag.x, tag.y + Math.max(3.5, 10 * tag.scale));
  }
}

export function drawBuoy(ctx, camera, buoy, time, width, height) {
  const bob = buoy.falling ? 0 : Math.sin(time * 2.2 + buoy.east * 0.02) * 1.4;
  const p = projectPoint(camera, buoy.east, buoy.north, buoy.alt + bob, width, height);
  if (!p) return;
  if (!buoy.falling && buoy.splashAge < 1.6) {
    // Splash ring expanding from the touchdown point.
    const ringR = (18 + buoy.splashAge * 120) * p.scale;
    ctx.strokeStyle = `rgba(238,248,252,${0.75 * (1 - buoy.splashAge / 1.6)})`;
    ctx.lineWidth = Math.max(1.2, 5 * p.scale);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(2, ringR), Math.max(1, ringR * 0.3), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const r = Math.max(3, 21 * p.scale);
  if (buoy.falling) {
    // Drogue chute above the ring, streaming in the slipstream.
    const chute = projectPoint(camera, buoy.east, buoy.north, buoy.alt + 17, width, height);
    if (chute) {
      ctx.strokeStyle = 'rgba(240,248,252,0.75)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.7, p.y); ctx.lineTo(chute.x, chute.y);
      ctx.moveTo(p.x + r * 0.7, p.y); ctx.lineTo(chute.x, chute.y);
      ctx.stroke();
      ctx.fillStyle = '#e8641e';
      ctx.beginPath();
      ctx.ellipse(chute.x, chute.y, Math.max(2, 19 * p.scale), Math.max(1.2, 8 * p.scale), 0, Math.PI, 0);
      ctx.fill();
    }
  }
  // The life ring itself: orange with white quarters, spinning as it falls.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(buoy.falling ? buoy.spin : 0);
  ctx.lineWidth = Math.max(1.8, r * 0.52);
  for (let q = 0; q < 4; q++) {
    ctx.strokeStyle = q % 2 ? '#f4f7f9' : '#e8641e';
    ctx.beginPath();
    ctx.arc(0, 0, r, (q / 4) * Math.PI * 2, ((q + 1) / 4) * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAimMarker(ctx, camera, aim, inRing, width, height) {
  const p = projectPoint(camera, aim.east, aim.north, 2, width, height);
  if (!p || p.depth > 3200) return;
  const r = Math.max(7, 44 * p.scale);
  ctx.strokeStyle = inRing ? 'rgba(46,230,107,0.95)' : 'rgba(255,211,77,0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - r * 1.35, p.y); ctx.lineTo(p.x - r * 0.45, p.y);
  ctx.moveTo(p.x + r * 0.45, p.y); ctx.lineTo(p.x + r * 1.35, p.y);
  ctx.stroke();
}

// ---- The squall cell: a travelling wall of rain with its own lightning. ----
// Pure function of time; main.js asks squallCellAt() whether the plane is
// inside it, and the turbulence there is real, not decoration.
export function squallCellAt(time) {
  const span = 15000;
  const east = -7500 + ((time * 46) % span);
  const north = 2600 + Math.sin(time * 0.021) * 2600;
  return { east, north, radius: 1150 };
}

export function drawSquallCell(ctx, camera, cell, time, width, height) {
  const centre = projectPoint(camera, cell.east, cell.north, 700, width, height);
  if (!centre || centre.depth > 10000) return;
  // Rain wall: layered translucent slabs across the cell's face.
  for (let slab = -2; slab <= 2; slab++) {
    const offsetEast = Math.cos(camera.heading) * slab * cell.radius * 0.42;
    const offsetNorth = -Math.sin(camera.heading) * slab * cell.radius * 0.42;
    const top = projectPoint(camera, cell.east + offsetEast, cell.north + offsetNorth, 1250, width, height);
    const base = projectPoint(camera, cell.east + offsetEast, cell.north + offsetNorth, 0, width, height);
    if (!top || !base) continue;
    const w = Math.max(8, cell.radius * 0.5 * base.scale);
    // Feathered horizontally so the rain wall has no hard slab edges.
    const grad = ctx.createLinearGradient(base.x - w / 2, 0, base.x + w / 2, 0);
    grad.addColorStop(0, 'rgba(64,88,110,0)');
    grad.addColorStop(0.5, 'rgba(64,88,110,0.36)');
    grad.addColorStop(1, 'rgba(64,88,110,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  }
  // The dark anvil head riding on top of the wall.
  const headW = Math.max(20, cell.radius * 1.9 * centre.scale);
  ctx.fillStyle = 'rgba(56,76,96,0.88)';
  for (const [ox, oy, rx, ry] of [[0, 0, 0.5, 0.3], [-0.34, 0.1, 0.34, 0.24], [0.36, 0.08, 0.36, 0.26], [0, -0.24, 0.34, 0.26]]) {
    ctx.beginPath();
    ctx.ellipse(centre.x + ox * headW, centre.y + oy * headW * 0.5,
      rx * headW, ry * headW * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Forked lightning inside the cell, deterministic per strike.
  const strike = Math.floor(time * 0.45);
  const phase = (time * 0.45) % 1;
  if (phase < 0.09 && hash2(strike, 77) > 0.35) {
    const boltEast = cell.east + (hash2(strike, 78) - 0.5) * cell.radius * 1.2;
    const boltNorth = cell.north + (hash2(strike, 79) - 0.5) * cell.radius * 0.8;
    ctx.strokeStyle = `rgba(240,248,255,${0.95 * (1 - phase / 0.09)})`;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    let prev = projectPoint(camera, boltEast, boltNorth, 1150, width, height);
    if (prev) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      for (let seg = 1; seg <= 6; seg++) {
        const alt = 1150 - seg * 190;
        const jitter = (hash2(strike * 10 + seg, 80) - 0.5) * 130;
        const p = projectPoint(camera, boltEast + jitter, boltNorth + jitter * 0.4, alt, width, height);
        if (!p) break;
        ctx.lineTo(p.x, p.y);
        prev = p;
      }
      ctx.stroke();
    }
  }
}
