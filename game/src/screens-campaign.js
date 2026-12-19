// screens-campaign.js — title, briefing, upgrade choice and campaign verdict.
// One job: the full-screen cards between flights. The title sells the promise
// (18 gates, 12 thermals, 3 moving decks), briefings name each sortie's job,
// and the upgrade card is where the carry-over decision happens.

import { roundRect } from './hud-instruments.js';
import { CAMPAIGN_TOTALS, SORTIES, UPGRADES } from './missions-gates.js';

function dimBackdrop(ctx, width, height, alpha) {
  ctx.fillStyle = `rgba(6,16,26,${alpha})`;
  ctx.fillRect(0, 0, width, height);
}

export function drawTitleScreen(ctx, width, height, time) {
  dimBackdrop(ctx, width, height, 0.34);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,211,77,0.95)';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText('A STORM-COAST FLIGHT GAME', width / 2, 118);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 22;
  ctx.fillText('SQUALLRUNNER', width / 2, 208);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`Thread ${CAMPAIGN_TOTALS.gates} storm gates · ride ${CAMPAIGN_TOTALS.thermals} thermals · land on ${CAMPAIGN_TOTALS.decks} moving decks`, width / 2, 258);
  ctx.fillStyle = 'rgba(235,246,252,0.95)';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText('Three sorties over a drowned coast: daylight gates, low water in a squall,', width / 2, 300);
  ctx.fillText('then a dusk run through rain to a lit carrier deck. Fuel and hull carry over.', width / 2, 330);
  // Sortie cards.
  SORTIES.forEach((sortie, index) => {
    const cardWidth = 352, cardX = width / 2 - cardWidth * 1.5 - 24 + index * (cardWidth + 24);
    ctx.fillStyle = 'rgba(8,24,38,0.78)';
    roundRect(ctx, cardX, 368, cardWidth, 128, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,0.6)'; ctx.lineWidth = 1.6;
    roundRect(ctx, cardX, 368, cardWidth, 128, 14); ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(sortie.name, cardX + cardWidth / 2, 402);
    ctx.fillStyle = 'rgba(235,246,252,0.94)';
    ctx.font = '500 15.5px system-ui, sans-serif';
    wrapText(ctx, sortie.brief, cardX + cardWidth / 2, 430, cardWidth - 36, 21);
  });
  const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
  ctx.fillStyle = `rgba(255,211,77,${pulse})`;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO FLY', width / 2, 566);
  ctx.fillStyle = 'rgba(235,246,252,0.92)';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD fly · R/F throttle · G flaps · hold mouse to steer · C cockpit · D demo flight', width / 2, 606);
  ctx.fillText('Slow down for the deck. Thermals are free altitude. The squall always pushes sideways.', width / 2, 634);
}

export function drawBriefingCard(ctx, sortie, width, height) {
  dimBackdrop(ctx, width, height, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(sortie.name, width / 2, height * 0.36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px system-ui, sans-serif';
  wrapText(ctx, sortie.brief, width / 2, height * 0.36 + 52, 820, 32);
  ctx.fillStyle = 'rgba(160,225,255,0.95)';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`Wind ${sortie.windKnots} kt · 6 gates · deck ${sortie.deck.name}`, width / 2, height * 0.36 + 140);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('ENTER — TAKE OFF', width / 2, height * 0.36 + 196);
}

export function drawUpgradeChoice(ctx, game, width, height) {
  dimBackdrop(ctx, width, height, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2ee66b';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('DECK LANDING — SORTIE COMPLETE', width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 23px system-ui, sans-serif';
  ctx.fillText(`Score ${game.score} · fuel and hull carry into the next sortie. Choose one refit:`, width / 2, 196);
  UPGRADES.forEach((upgrade, index) => {
    const cardWidth = 352, cardX = width / 2 - cardWidth * 1.5 - 24 + index * (cardWidth + 24);
    const owned = game.upgrades[upgrade.id];
    ctx.fillStyle = owned ? 'rgba(30,60,44,0.85)' : 'rgba(8,24,38,0.88)';
    roundRect(ctx, cardX, 250, cardWidth, 210, 16); ctx.fill();
    ctx.strokeStyle = owned ? 'rgba(92,220,140,0.8)' : 'rgba(255,211,77,0.85)';
    ctx.lineWidth = 2.2;
    roundRect(ctx, cardX, 250, cardWidth, 210, 16); ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(owned ? '✓' : String(index + 1), cardX + cardWidth / 2, 316);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(upgrade.name, cardX + cardWidth / 2, 362);
    ctx.fillStyle = 'rgba(235,246,252,0.94)';
    ctx.font = '500 17px system-ui, sans-serif';
    wrapText(ctx, upgrade.text, cardX + cardWidth / 2, 396, cardWidth - 44, 24);
  });
  ctx.fillStyle = 'rgba(235,246,252,0.92)';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Press 1, 2 or 3 — the deck crew fits it before the next launch.', width / 2, 530);
}

export function drawCampaignVerdict(ctx, game, width, height) {
  dimBackdrop(ctx, width, height, 0.58);
  ctx.textAlign = 'center';
  const won = game.state === 'complete';
  ctx.fillStyle = won ? '#ffd34d' : '#ff7a66';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(won ? 'SQUALL MASTERED' : 'THE SQUALL WINS THIS TIME', width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText(won
    ? 'All 18 gates threaded and three decks caught. The coast is yours, pilot.'
    : 'The storm coast keeps its secrets. Patch her up and fly the campaign again.', width / 2, 244);
  ctx.font = '800 30px ui-monospace, monospace';
  ctx.fillText(`FINAL SCORE ${game.score}`, width / 2, 322);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(235,246,252,0.94)';
  ctx.fillText(`Gates ${game.totalGatesPassed}/18 · deck landings ${game.landings}/3 · best gate streak ${game.bestStreak}`, width / 2, 366);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('ENTER — FLY THE CAMPAIGN AGAIN', width / 2, 448);
}

export function drawPauseCard(ctx, width, height) {
  dimBackdrop(ctx, width, height, 0.5);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', width / 2, height * 0.42);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText('P or Esc to resume · arrows/WASD fly · R/F throttle · G flaps · C cockpit · M mute', width / 2, height * 0.42 + 52);
}

function wrapText(ctx, text, centreX, startY, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', y = startY;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, centreX, y);
      line = word; y += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, centreX, y);
}
