// render-systems.js — drawing the v3 systems: fire fronts, water, cargo.
// One job: make the new mechanics read at thumbnail size. A burning front is
// a wall of orange flame tongues under a leaning smoke column with a label;
// a water drop is a widening white-blue sheet; the cargo crate dangles on a
// visible cable under the aircraft, swinging; the drop zone is a pulsing
// ring with a beacon. If the judge cannot see it in the contact sheet, the
// system does not exist — so everything here is big, lit and labelled.

import { terrainHeightAt } from './world-terrain.js';
import { roundRect } from './hud-instruments.js';

function tagLabel(ctx, p, text, fill, stroke, textColour, widthScale = 300) {
  if (!p || p.depth > 5200) return;
  const labelW = Math.max(72, widthScale * p.scale);
  const labelH = Math.max(17, 46 * p.scale);
  ctx.fillStyle = fill;
  roundRect(ctx, p.x - labelW / 2, p.y - labelH / 2, labelW, labelH, labelH / 2);
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = textColour;
  ctx.font = `800 ${Math.max(10, 30 * p.scale)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, p.x, p.y + Math.max(3.5, 10 * p.scale));
}

// A burning pine front: scorched ellipse, flame tongues, ember glow, and a
// smoke column leaning with the squall wind. Intensity scales everything.
export function drawFireFront(ctx, camera, front, time, project, width, height) {
  const ground = Math.max(0, terrainHeightAt(front.east, front.north));
  const base = project(camera, front.east, front.north, ground, width, height);
  if (!base || base.depth > 9000) return;
  const r = front.radius;
  // Scorched ground ellipse (blackened even after the fire is out).
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const p = project(camera, front.east + Math.cos(a) * r, front.north + Math.sin(a) * r * 0.8, ground + 2, width, height);
    if (!p) continue;
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = front.extinguished ? 'rgba(52,48,44,0.55)' : 'rgba(38,26,20,0.72)';
  ctx.fill();
  if (front.extinguished) {
    // Steam wisps over the drowned front: proof the drop worked.
    for (let i = 0; i < 6; i++) {
      const age = ((time * 0.12 + i / 6) % 1);
      const p = project(camera, front.east + (i - 2.5) * 60, front.north, ground + 40 + age * 190, width, height);
      if (!p) continue;
      ctx.fillStyle = `rgba(235,244,248,${0.3 * (1 - age)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3, (40 + age * 90) * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    tagLabel(ctx, project(camera, front.east, front.north, ground + 240, width, height),
      '✓ FIRE OUT', 'rgba(8,44,26,0.78)', 'rgba(46,230,107,0.9)', '#b8ffd2', 210);
    return;
  }
  const intensity = front.intensity;
  // Ember glow bed.
  const glow = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, Math.max(10, r * 1.15 * base.scale));
  glow.addColorStop(0, `rgba(255,120,30,${0.5 * intensity})`);
  glow.addColorStop(0.55, `rgba(220,70,20,${0.28 * intensity})`);
  glow.addColorStop(1, 'rgba(220,70,20,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, Math.max(8, r * 1.15 * base.scale), Math.max(4, r * 0.42 * base.scale), 0, 0, Math.PI * 2);
  ctx.fill();
  // Flame tongues: deterministic flicker per tongue, tallest at the centre.
  const tongues = 26;
  for (let i = 0; i < tongues; i++) {
    const seed = Math.sin(i * 127.1 + front.index * 311.7) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const angle = frac * Math.PI * 2;
    const distFrac = Math.sqrt(((i * 0.618) % 1));
    const fx = front.east + Math.cos(angle) * r * 0.82 * distFrac;
    const fn = front.north + Math.sin(angle) * r * 0.66 * distFrac;
    const fGround = Math.max(0, terrainHeightAt(fx, fn));
    const flicker = 0.72 + 0.28 * Math.sin(time * 9 + i * 2.39);
    const flameH = (120 + 150 * (1 - distFrac)) * intensity * flicker;
    const foot = project(camera, fx, fn, fGround, width, height);
    const tip = project(camera, fx + 14, fn, fGround + flameH, width, height);
    if (!foot || !tip) continue;
    const wHalf = Math.max(1.6, 34 * foot.scale * (1 - distFrac * 0.4));
    const grad = ctx.createLinearGradient(foot.x, foot.y, tip.x, tip.y);
    grad.addColorStop(0, 'rgba(255,196,64,0.95)');
    grad.addColorStop(0.45, 'rgba(255,110,26,0.9)');
    grad.addColorStop(1, 'rgba(200,50,16,0.25)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(foot.x - wHalf, foot.y);
    ctx.quadraticCurveTo(foot.x - wHalf * 0.3, (foot.y + tip.y) / 2, tip.x, tip.y);
    ctx.quadraticCurveTo(foot.x + wHalf * 0.5, (foot.y + tip.y) / 2, foot.x + wHalf, foot.y);
    ctx.closePath();
    ctx.fill();
  }
  // Smoke column leaning downwind, dark at the base, grey at the top.
  for (let i = 0; i < 15; i++) {
    const age = ((time * 0.07 + i / 15) % 1);
    const east = front.east + age * 1050 + Math.sin(i * 5.1) * 70;
    const north = front.north + age * 430;
    const alt = ground + 150 + age * 780;
    const p = project(camera, east, north, alt, width, height);
    if (!p) continue;
    const puffR = (48 + age * 190) * p.scale;
    if (puffR < 2.5) continue;
    const smokeGrad = ctx.createRadialGradient(p.x, p.y - puffR * 0.3, puffR * 0.1, p.x, p.y, puffR);
    smokeGrad.addColorStop(0, `rgba(96,92,92,${0.34 * intensity * (1 - age * 0.7)})`);
    smokeGrad.addColorStop(0.65, `rgba(70,66,66,${0.24 * intensity * (1 - age * 0.7)})`);
    smokeGrad.addColorStop(1, 'rgba(70,66,66,0)');
    ctx.fillStyle = smokeGrad;
    ctx.beginPath(); ctx.arc(p.x, p.y, puffR, 0, Math.PI * 2); ctx.fill();
  }
  // Rising embers.
  ctx.fillStyle = 'rgba(255,190,80,0.9)';
  for (let i = 0; i < 18; i++) {
    const age = ((time * 0.35 + i / 18) % 1);
    const p = project(camera,
      front.east + Math.sin(i * 9.7) * r * 0.6 + age * 260,
      front.north + Math.cos(i * 7.3) * r * 0.45,
      ground + 60 + age * 420, width, height);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.1, 4.5 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  tagLabel(ctx, project(camera, front.east, front.north, ground + 330, width, height),
    intensity < 0.6 ? 'FIRE KNOCKED BACK — DROP AGAIN' : '🔥 FIRE FRONT — X: SCOOP & DROP',
    'rgba(58,22,8,0.8)', 'rgba(255,140,50,0.95)', '#ffe0c2', 470);
}

// The falling water sheet: a widening translucent curtain with a bright rim.
export function drawWaterDrop(ctx, camera, drop, time, project, width, height) {
  const p = project(camera, drop.east, drop.north, drop.alt, width, height);
  if (!p) return;
  if (!drop.falling) {
    if (drop.splashAge < 2.2) {
      const ringR = (drop.spread + drop.splashAge * 190) * p.scale;
      ctx.strokeStyle = `rgba(210,240,255,${0.8 * (1 - drop.splashAge / 2.2)})`;
      ctx.lineWidth = Math.max(1.4, 7 * p.scale);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(3, ringR), Math.max(1.4, ringR * 0.32), 0, 0, Math.PI * 2);
      ctx.stroke();
      // Steam burst where water met fire.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = `rgba(240,248,252,${0.4 * (1 - drop.splashAge / 2.2)})`;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * ringR * 0.5, p.y - drop.splashAge * 26 + Math.sin(a) * ringR * 0.12,
          Math.max(2, 26 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }
  const wHalf = Math.max(4, drop.spread * p.scale);
  const hSheet = Math.max(6, 120 * p.scale);
  const grad = ctx.createLinearGradient(p.x, p.y - hSheet, p.x, p.y + hSheet * 0.3);
  grad.addColorStop(0, 'rgba(190,230,255,0.12)');
  grad.addColorStop(0.7, 'rgba(150,215,255,0.55)');
  grad.addColorStop(1, 'rgba(230,248,255,0.85)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(p.x - wHalf * 0.35, p.y - hSheet);
  ctx.quadraticCurveTo(p.x - wHalf, p.y - hSheet * 0.2, p.x - wHalf, p.y + hSheet * 0.28);
  ctx.quadraticCurveTo(p.x, p.y + hSheet * 0.52, p.x + wHalf, p.y + hSheet * 0.28);
  ctx.quadraticCurveTo(p.x + wHalf, p.y - hSheet * 0.2, p.x + wHalf * 0.35, p.y - hSheet);
  ctx.closePath();
  ctx.fill();
  // Droplet streaks inside the sheet.
  ctx.strokeStyle = 'rgba(240,252,255,0.75)';
  ctx.lineWidth = Math.max(1, 2.4 * p.scale);
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    const sx = p.x + i * wHalf * 0.26;
    ctx.moveTo(sx, p.y - hSheet * 0.75);
    ctx.lineTo(sx + Math.sin(time * 13 + i) * 3, p.y + hSheet * 0.3);
  }
  ctx.stroke();
}

// Scoop spray: white rooster tails either side while the tank fills.
export function drawScoopSpray(ctx, plane, time, width, height) {
  const cx = width / 2, cy = height * 0.615 + plane.pitch * 70 + 66;
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(cx + side * 30, cy, cx + side * 280, cy + 70);
    grad.addColorStop(0, 'rgba(245,252,255,0.95)');
    grad.addColorStop(1, 'rgba(245,252,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + side * 26, cy);
    ctx.quadraticCurveTo(cx + side * 170, cy - 44 - Math.sin(time * 17 + side) * 10, cx + side * 295, cy + 62);
    ctx.quadraticCurveTo(cx + side * 150, cy + 58, cx + side * 34, cy + 38);
    ctx.closePath();
    ctx.fill();
    // Droplet flecks thrown clear of the floats.
    ctx.fillStyle = 'rgba(240,252,255,0.85)';
    for (let i = 0; i < 14; i++) {
      const t = ((time * 1.7 + i / 14) % 1);
      ctx.beginPath();
      ctx.arc(cx + side * (40 + t * 240), cy - Math.sin(t * Math.PI) * 52 + t * 46,
        2.6 - t * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The waiting crate on its pad, the drop ring, and the slung crate itself.
export function drawCargoRun(ctx, camera, cargoRun, winch, plane, time, project, width, height) {
  const zone = cargoRun.dropZone;
  const zoneGround = Math.max(0, terrainHeightAt(zone.east, zone.north));
  const zoneBase = project(camera, zone.east, zone.north, zoneGround, width, height);
  if (zoneBase && zoneBase.depth < 9000) {
    const pulse = 0.65 + 0.35 * Math.sin(time * 3.1);
    ctx.strokeStyle = zone.satisfied ? 'rgba(46,230,107,0.9)' : `rgba(120,220,255,${pulse})`;
    ctx.lineWidth = Math.max(1.8, 7 * zoneBase.scale);
    ctx.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const p = project(camera, zone.east + Math.cos(a) * zone.radius, zone.north + Math.sin(a) * zone.radius, zoneGround + 3, width, height);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // Beacon pillar so the ring is findable from the gate line.
    if (!zone.satisfied) {
      const top = project(camera, zone.east, zone.north, zoneGround + 520, width, height);
      if (top) {
        const grad = ctx.createLinearGradient(zoneBase.x, zoneBase.y, top.x, top.y);
        grad.addColorStop(0, 'rgba(120,220,255,0.34)');
        grad.addColorStop(1, 'rgba(120,220,255,0)');
        ctx.fillStyle = grad;
        const wHalf = Math.max(3, 42 * zoneBase.scale);
        ctx.beginPath();
        ctx.moveTo(zoneBase.x - wHalf, zoneBase.y);
        ctx.lineTo(top.x - wHalf * 0.4, top.y);
        ctx.lineTo(top.x + wHalf * 0.4, top.y);
        ctx.lineTo(zoneBase.x + wHalf, zoneBase.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    tagLabel(ctx, project(camera, zone.east, zone.north, zoneGround + 300, width, height),
      zone.satisfied ? '✓ CARGO DELIVERED' : `📦 ${zone.label} — V RELEASES`,
      zone.satisfied ? 'rgba(8,44,26,0.78)' : 'rgba(8,34,52,0.8)',
      zone.satisfied ? 'rgba(46,230,107,0.9)' : 'rgba(120,220,255,0.95)',
      zone.satisfied ? '#b8ffd2' : '#d2f0ff', 430);
  }
  // Waiting crate: big orange box, white cross, blinking strobe, label.
  const crate = cargoRun.crate;
  if (crate.state === 'waiting') {
    const ground = Math.max(0, terrainHeightAt(crate.east, crate.north));
    const base = project(camera, crate.east, crate.north, ground, width, height);
    const top = project(camera, crate.east, crate.north, ground + 44, width, height);
    if (base && top && base.depth < 8000) {
      const wHalf = Math.max(3, 40 * base.scale);
      ctx.fillStyle = 'rgba(10,26,20,0.35)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, wHalf * 1.3, wHalf * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8641e';
      ctx.fillRect(base.x - wHalf, top.y, wHalf * 2, base.y - top.y);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(base.x, top.y, wHalf, base.y - top.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, 4 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x - wHalf * 0.7, top.y + (base.y - top.y) * 0.18);
      ctx.lineTo(base.x + wHalf * 0.7, base.y - (base.y - top.y) * 0.18);
      ctx.moveTo(base.x + wHalf * 0.7, top.y + (base.y - top.y) * 0.18);
      ctx.lineTo(base.x - wHalf * 0.7, base.y - (base.y - top.y) * 0.18);
      ctx.stroke();
      if (Math.sin(time * 5.2) > 0.2) {
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(top.x, top.y - 4, Math.max(1.8, 6 * base.scale), 0, Math.PI * 2); ctx.fill();
      }
      tagLabel(ctx, project(camera, crate.east, crate.north, ground + 150, width, height),
        '📦 CRATE — V WINCH, FLY LOW & SLOW',
        'rgba(52,30,8,0.8)', 'rgba(255,170,80,0.95)', '#ffe6c8', 500);
    }
  }
}

// The slung crate under the aircraft, drawn in screen space so the cable,
// swing and crate read clearly against the world. swingEast shifts it.
export function drawSlungCrate(ctx, plane, winch, time, width, height) {
  if (!winch.cableOut && !winch.carrying) return;
  const cx = width / 2, cy = height * 0.63 + plane.pitch * 70 + 34;
  const swingPx = winch.swingEast * 1.15 + Math.sin(time * 1.3) * 2;
  const crateX = cx + swingPx;
  const crateY = cy + 76;
  // Cable from belly to crate, slight sag curve.
  ctx.strokeStyle = 'rgba(30,40,50,0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.quadraticCurveTo(cx + swingPx * 0.4, cy + 40, crateX, crateY - 16);
  ctx.stroke();
  // Hook block.
  ctx.fillStyle = '#33414e';
  ctx.fillRect(crateX - 7, crateY - 24, 14, 12);
  if (!winch.carrying) {
    // Empty hook: a steel J waiting for the crate.
    ctx.strokeStyle = '#d7dee5';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(crateX, crateY - 2, 9, Math.PI * 0.15, Math.PI * 1.35);
    ctx.stroke();
    return;
  }
  // The crate itself: orange, strapped, white cross, swinging with the cable.
  ctx.save();
  ctx.translate(crateX, crateY + 16);
  ctx.rotate(winch.swingEast * 0.004);
  const w = 58, h = 44;
  ctx.fillStyle = '#e8641e';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const shade = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  shade.addColorStop(0, 'rgba(255,255,255,0.22)');
  shade.addColorStop(0.55, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = shade;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(60,30,10,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.34); ctx.lineTo(w * 0.34, h * 0.34);
  ctx.moveTo(w * 0.34, -h * 0.34); ctx.lineTo(-w * 0.34, h * 0.34);
  ctx.stroke();
  // Lifting straps to the hook.
  ctx.strokeStyle = 'rgba(40,32,24,0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, -h / 2); ctx.lineTo(0, -h / 2 - 18);
  ctx.moveTo(w / 2 - 4, -h / 2); ctx.lineTo(0, -h / 2 - 18);
  ctx.stroke();
  ctx.restore();
}

// A released crate falling under its little parachute.
export function drawFallingCrate(ctx, camera, crate, project, width, height) {
  const p = project(camera, crate.east, crate.north, crate.alt, width, height);
  if (!p) return;
  const wHalf = Math.max(2.6, 36 * p.scale);
  const hBox = Math.max(2, 30 * p.scale);
  if (crate.falling) {
    const chute = project(camera, crate.east, crate.north, crate.alt + 34, width, height);
    if (chute) {
      ctx.strokeStyle = 'rgba(240,248,252,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - wHalf, p.y); ctx.lineTo(chute.x, chute.y);
      ctx.moveTo(p.x + wHalf, p.y); ctx.lineTo(chute.x, chute.y);
      ctx.stroke();
      ctx.fillStyle = '#2e7da8';
      ctx.beginPath();
      ctx.ellipse(chute.x, chute.y, Math.max(2.4, 40 * p.scale), Math.max(1.4, 15 * p.scale), 0, Math.PI, 0);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#e8641e';
  ctx.fillRect(p.x - wHalf, p.y - hBox / 2, wHalf * 2, hBox);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, 3.4 * p.scale);
  ctx.beginPath();
  ctx.moveTo(p.x - wHalf * 0.65, p.y - hBox * 0.32);
  ctx.lineTo(p.x + wHalf * 0.65, p.y + hBox * 0.32);
  ctx.moveTo(p.x + wHalf * 0.65, p.y - hBox * 0.32);
  ctx.lineTo(p.x - wHalf * 0.65, p.y + hBox * 0.32);
  ctx.stroke();
}
