// render-scene.js — sky, sea, islands and course furniture in one painter's pass.
// One job: project the 3D squall coast onto the canvas. A small hand-rolled
// perspective camera (no library) draws height-shaded terrain quads far-to-near,
// then gates, thermals, the carrier deck, town, pines and landmarks on top.

import { terrainHeightAt, terrainKindAt, TERRAIN_COLOURS } from './world-terrain.js';
import { roundRect } from './hud-instruments.js';

export const SKY_STYLES = {
  day:    { top: '#2e6da8', horizon: '#bcd9ea', fog: [188, 217, 234], sun: '#fff3c4', sunAlt: 0.62, sea: [24, 84, 112] },
  squall: { top: '#223c54', horizon: '#7d99a9', fog: [125, 153, 169], sun: '#e8e4c8', sunAlt: 0.4, sea: [15, 58, 84] },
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
  const fogAmount = Math.min(0.88, Math.max(0, (depth - 900) / 5200));
  const mix = (a, b) => Math.round(a + (b - a) * fogAmount);
  return `rgb(${mix(colour[0], sky.fog[0])},${mix(colour[1], sky.fog[1])},${mix(colour[2], sky.fog[2])})`;
}

export function drawSky(ctx, camera, sky, time, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  gradient.addColorStop(0, sky.top);
  gradient.addColorStop(0.75, sky.horizon);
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
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    halo.addColorStop(0, 'rgba(255,240,190,0.85)');
    halo.addColorStop(0.25, 'rgba(255,214,140,0.35)');
    halo.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
  }
  drawCloudLayer(ctx, camera, sky, time, width, height);
}

const CLOUDS = [];
for (let i = 0; i < 46; i++) {
  CLOUDS.push({
    east: ((i * 7919) % 16000) - 8000, north: ((i * 104729) % 16000) - 8000,
    alt: 1450 + (i % 7) * 150, size: 420 + (i % 5) * 190, shade: i % 3,
  });
}

function drawCloudLayer(ctx, camera, sky, time, width, height) {
  const drawn = [];
  for (const cloud of CLOUDS) {
    // Clouds drift with the squall and wrap around the pilot.
    let east = cloud.east + time * 14, north = cloud.north + time * 6;
    east = camera.east + wrapOffset(east - camera.east, 16000);
    north = camera.north + wrapOffset(north - camera.north, 16000);
    const p = projectPoint(camera, east, north, cloud.alt, width, height);
    if (!p || p.depth > 9000) continue;
    drawn.push({ p, cloud });
  }
  drawn.sort((a, b) => b.p.depth - a.p.depth);
  const stormy = sky.top === '#223c54' || sky.top === '#2b2a55';
  for (const { p, cloud } of drawn) {
    const w = cloud.size * p.scale, h = w * 0.52;
    if (w < 14) continue;
    // Piled cumulus lobes, not pancakes: tall overlapping ellipses with a
    // lit crown and a dark squall belly.
    const tones = stormy
      ? ['rgba(196,208,220,0.85)', 'rgba(158,176,192,0.85)', 'rgba(112,132,152,0.85)']
      : ['rgba(255,255,255,0.85)', 'rgba(230,238,245,0.82)', 'rgba(176,192,206,0.78)'];
    ctx.fillStyle = tones[cloud.shade];
    for (const [ox, oy, rx, ry] of [
      [0, 0.05, 0.42, 0.34], [-0.34, 0.14, 0.3, 0.26], [0.36, 0.12, 0.32, 0.28],
      [-0.14, -0.2, 0.28, 0.3], [0.16, -0.24, 0.26, 0.32], [0.02, -0.38, 0.2, 0.26],
      [-0.48, 0.24, 0.2, 0.18], [0.52, 0.22, 0.21, 0.19],
    ]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, rx * w, ry * h * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = stormy ? 'rgba(52,72,92,0.42)' : 'rgba(90,110,130,0.26)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + h * 0.36, w * 0.44, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function wrapOffset(value, span) {
  let v = value % span;
  if (v > span / 2) v -= span;
  if (v < -span / 2) v += span;
  return v;
}

export function drawTerrain(ctx, camera, sky, time, width, height) {
  const cell = 175, radius = 24; // 49x49 quads reaching ~4.2 km
  const centreEast = Math.round(camera.east / cell) * cell;
  const centreNorth = Math.round(camera.north / cell) * cell;
  const quads = [];
  for (let gx = -radius; gx < radius; gx++) {
    for (let gz = -radius; gz < radius; gz++) {
      const e0 = centreEast + gx * cell, n0 = centreNorth + gz * cell;
      const midEast = e0 + cell / 2, midNorth = n0 + cell / 2;
      const dx = midEast - camera.east, dz = midNorth - camera.north;
      const forward = dx * Math.sin(camera.heading) + dz * Math.cos(camera.heading);
      if (forward < -cell) continue;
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
    const heights = corners.map(([e, n]) => Math.max(0, terrainHeightAt(e, n)));
    const midHeight = Math.max(0, terrainHeightAt(quad.midEast, quad.midNorth));
    const points = corners.map(([e, n], i) => projectPoint(camera, e, n, heights[i], width, height));
    if (points.some((p) => !p)) continue;
    const kind = terrainKindAt(quad.midEast, quad.midNorth, midHeight);
    let colour = kind === 'sea' ? sky.sea : TERRAIN_COLOURS[kind];
    // Slope shading: faces tilted toward the sun catch the light.
    const slope = (heights[1] + heights[2] - heights[0] - heights[3]) / cell;
    const shade = Math.max(0.62, Math.min(1.28, 1 + slope * 0.55));
    if (kind === 'sea') {
      const wave = 0.988 + 0.018 * Math.sin(time * 1.6 + quad.midEast * 0.004 + quad.midNorth * 0.006);
      colour = [colour[0] * wave, colour[1] * wave, colour[2] * wave];
    } else {
      colour = [colour[0] * shade, colour[1] * shade, colour[2] * shade];
    }
    ctx.fillStyle = foggedColour(colour, quad.dist, sky);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawGateRing(ctx, camera, gate, state, time, width, height) {
  const centre = projectPoint(camera, gate.east, gate.north, gate.alt, width, height);
  if (!centre) return;
  const rightEast = Math.cos(gate.heading), rightNorth = -Math.sin(gate.heading);
  const segments = 30;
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
  // Beacon column so the next gate reads from kilometres away.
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
  // Chevrons on the next ring point the way through.
  if (state === 'next' && centre.scale > 0.06) {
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
  // A translucent spiral of rising air, labelled so it reads at thumbnail
  // size: corkscrew ribbon + drifting motes + a THERMAL tag near the top.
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
  // Wake trailing behind the moving deck.
  const wake = [corner(-235, -30, 1), corner(-235, 30, 1), corner(-980, 95, 1), corner(-980, -95, 1)];
  if (!wake.some((p) => !p)) poly(wake, 'rgba(225,242,250,0.35)');
  poly(hull, '#33414e');
  poly([hull[0], hull[1], deckTop[1], deckTop[0]], '#46586a');
  poly(deckTop, '#222c36');
  // Runway centreline dashes and edge lights: the landing target must read at a glance.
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
  const towerBase = corner(60, 52, deckAlt), towerTop = corner(60, 52, deckAlt + 58);
  const towerSide = corner(108, 52, deckAlt + 58), towerSideBase = corner(108, 52, deckAlt);
  if (towerBase && towerTop && towerSide && towerSideBase) {
    poly([towerBase, towerSideBase, towerSide, towerTop], '#3c4c5c');
    ctx.fillStyle = '#ffe9a8';
    const bridge = corner(84, 52, deckAlt + 46);
    if (bridge) ctx.fillRect(bridge.x - 9 * bridge.scale, bridge.y - 3 * bridge.scale, 18 * bridge.scale, 6 * bridge.scale);
  }
  // Deck name painted big on the stern.
  const stern = corner(-168, 0, deckAlt + 1);
  if (stern && stern.scale > 0.05) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `800 ${Math.max(9, 34 * stern.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(deck.name, stern.x, stern.y);
  }
}

export function drawTownAndPines(ctx, camera, houses, trees, dusk, width, height) {
  const items = [];
  for (const house of houses) {
    const dist = Math.hypot(house.east - camera.east, house.north - camera.north);
    if (dist < 3400) items.push({ kind: 'house', item: house, dist });
  }
  for (const tree of trees) {
    const dist = Math.hypot(tree.east - camera.east, tree.north - camera.north);
    if (dist < 2400) items.push({ kind: 'tree', item: tree, dist });
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const { kind, item } of items.slice(0, 260)) {
    const base = projectPoint(camera, item.east, item.north, item.ground, width, height);
    if (!base) continue;
    if (kind === 'tree') {
      const top = projectPoint(camera, item.east, item.north, item.ground + item.tall, width, height);
      if (!top) continue;
      const halfWidth = Math.max(1, 11 * base.scale);
      ctx.fillStyle = '#1e5232';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - halfWidth, base.y);
      ctx.lineTo(base.x + halfWidth, base.y);
      ctx.closePath(); ctx.fill();
    } else {
      const top = projectPoint(camera, item.east, item.north, item.ground + item.tall, width, height);
      if (!top) continue;
      const halfWidth = Math.max(1.2, 26 * base.scale);
      ctx.fillStyle = item.warm > 0.5 ? '#c9b18c' : '#a8b4ba';
      ctx.fillRect(base.x - halfWidth, top.y, halfWidth * 2, base.y - top.y);
      ctx.fillStyle = '#7a4a38';
      ctx.beginPath();
      ctx.moveTo(base.x - halfWidth * 1.15, top.y);
      ctx.lineTo(base.x, top.y - halfWidth * 0.7);
      ctx.lineTo(base.x + halfWidth * 1.15, top.y);
      ctx.closePath(); ctx.fill();
      if (dusk) {
        ctx.fillStyle = 'rgba(255,214,120,0.95)';
        const win = Math.max(1, 4.5 * base.scale);
        ctx.fillRect(base.x - halfWidth * 0.5, top.y + (base.y - top.y) * 0.35, win, win);
        ctx.fillRect(base.x + halfWidth * 0.25, top.y + (base.y - top.y) * 0.6, win, win);
      }
    }
  }
}

export function drawLandmarks(ctx, camera, landmarks, time, width, height) {
  for (const mark of landmarks) {
    const ground = Math.max(0, terrainHeightAt(mark.east, mark.north));
    const base = projectPoint(camera, mark.east, mark.north, ground, width, height);
    const top = projectPoint(camera, mark.east, mark.north, ground + mark.tall, width, height);
    if (!base || !top || base.depth > 7000) continue;
    const w = Math.max(2, 13 * base.scale);
    if (mark.kind === 'lighthouse') {
      for (let band = 0; band < 4; band++) {
        const y0 = base.y + (top.y - base.y) * (band / 4);
        const y1 = base.y + (top.y - base.y) * ((band + 1) / 4);
        ctx.fillStyle = band % 2 ? '#e8eef2' : '#c8433a';
        ctx.fillRect(base.x - w / 2, y1, w, y0 - y1);
      }
      const sweep = 0.5 + 0.5 * Math.sin(time * 1.4);
      ctx.fillStyle = `rgba(255,236,160,${0.25 + sweep * 0.5})`;
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(3, 16 * base.scale), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#3a4652';
      ctx.lineWidth = Math.max(1.6, 4 * base.scale);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.fillStyle = Math.sin(time * 3) > 0 ? '#ff5544' : '#771f18';
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, 6 * base.scale), 0, Math.PI * 2); ctx.fill();
    }
  }
}
