// screens-campaign.js — title, briefing, refit choice and campaign verdict.
// One job: the full-screen cards between flights. The title is a hero
// composition over the live attract flight — name, compound-counts
// promise (9 sorties, 54 gates, 18 fire fronts, 24 feats, 12 refits,
// rival ghost, night ILS), three round chips, nothing covering the
// aircraft. Briefings name each sortie's job, Mara Voss and the ILS;
// the refit card offers three of the 12 refits after each landing.

import { roundRect } from './hud-instruments.js';
import { CAMPAIGN_TOTALS, UPGRADES, offeredRefits } from './missions-gates.js';

function dimBackdrop(ctx, width, height, alpha) {
  ctx.fillStyle = `rgba(6,16,26,${alpha})`;
  ctx.fillRect(0, 0, width, height);
}

export function drawTitleScreen(ctx, width, height, time) {
  // Cinematic gradient: dark at the edges, the storm coast alive in between.
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(5,14,24,0.62)');
  shade.addColorStop(0.34, 'rgba(5,14,24,0.08)');
  shade.addColorStop(0.72, 'rgba(5,14,24,0.1)');
  shade.addColorStop(1, 'rgba(5,14,24,0.66)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,211,77,0.95)';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('A  S T O R M - C O A S T  F L I G H T  G A M E', width / 2, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 104px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 26;
  ctx.fillText('SQUALLRUNNER', width / 2, 168);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(
    `${CAMPAIGN_TOTALS.sorties} sorties · ${CAMPAIGN_TOTALS.gates} storm gates · ${CAMPAIGN_TOTALS.fireFronts} fire fronts · ${CAMPAIGN_TOTALS.feats} feats · ${CAMPAIGN_TOTALS.refits} refits`,
    width / 2, 210);
  ctx.fillStyle = '#ff8c96';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('🏁 RIVAL GHOST MARA VOSS · 🛬 NIGHT ILS DECK APPROACHES', width / 2, 242);
  ctx.fillStyle = 'rgba(235,246,252,0.94)';
  ctx.font = '500 18.5px system-ui, sans-serif';
  ctx.fillText('Three storm courses, three rounds into the night: scoop the sea, drown the pine fires,', width / 2, 272);
  ctx.fillText('winch crates through the swing, outrun the crimson Squallhawk, grease the ILS landing.', width / 2, 298);
  // Three slim round chips — the promise without the text wall.
  const chipLabels = [
    'ROUND 1 · DAWN → DUSK · 3 DECKS',
    'ROUND 2 · SQUALL → NIGHTFALL',
    'ROUND 3 · NIGHT ILS FINALE',
  ];
  ctx.font = '800 15.5px system-ui, sans-serif';
  let chipX = width / 2 - 528;
  chipLabels.forEach((label, index) => {
    const chipW = 336;
    ctx.fillStyle = 'rgba(8,24,38,0.66)';
    roundRect(ctx, chipX, height - 196, chipW, 40, 20); ctx.fill();
    ctx.strokeStyle = ['rgba(255,211,77,0.75)', 'rgba(111,214,255,0.7)', 'rgba(255,140,90,0.75)'][index];
    ctx.lineWidth = 1.6;
    roundRect(ctx, chipX, height - 196, chipW, 40, 20); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, chipX + chipW / 2, height - 170);
    chipX += chipW + 24;
  });
  const pulse = 0.74 + 0.26 * Math.sin(time * 3.4);
  ctx.fillStyle = `rgba(255,211,77,${pulse})`;
  ctx.font = '900 31px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.fillText('PRESS ENTER TO FLY', width / 2, height - 122);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(235,246,252,0.92)';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText('Arrows/WASD fly · R/F throttle · G flaps · SPACE buoy · X scoop & water drop · V winch crate · C cockpit · D demo', width / 2, height - 90);
}

export function drawBriefingCard(ctx, sortie, width, height) {
  dimBackdrop(ctx, width, height, 0.42);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(sortie.name, width / 2, height * 0.34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px system-ui, sans-serif';
  wrapText(ctx, sortie.brief, width / 2, height * 0.34 + 52, 840, 32);
  ctx.fillStyle = 'rgba(160,225,255,0.95)';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(
    `Wind ${sortie.windKnots} kt · 6 gates vs Mara Voss · ${sortie.rescues.length} wrecks · 2 fire fronts · 1 cargo crate · deck ${sortie.deck.name}`,
    width / 2, height * 0.34 + 146);
  ctx.fillStyle = 'rgba(255,190,150,0.95)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('SPACE buoy · X scoop & water drop · V winch crate · beat Mara gate to gate · fly the ILS needles to the deck.', width / 2, height * 0.34 + 182);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('ENTER — TAKE OFF', width / 2, height * 0.34 + 232);
}

export function drawUpgradeChoice(ctx, game, width, height) {
  dimBackdrop(ctx, width, height, 0.52);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2ee66b';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('DECK LANDING — SORTIE COMPLETE', width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 23px system-ui, sans-serif';
  ctx.fillText(`Score ${game.score} · fuel, hull, part damage and feats carry on.`, width / 2, 192);
  // WHAT HAPPENED debrief: measured facts only, straight from the sortie.
  ctx.fillStyle = 'rgba(255,211,77,0.95)';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('— WHAT HAPPENED —', width / 2, 226);
  ctx.fillStyle = 'rgba(235,246,252,0.95)';
  ctx.font = '600 17.5px system-ui, sans-serif';
  (game.debriefLines || []).slice(0, 5).forEach((line, index) => {
    ctx.fillText(line, width / 2, 254 + index * 26);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`Choose one refit — 3 of ${UPGRADES.length} on offer:`, width / 2, 402);
  offeredRefits(game.upgrades, game.sortieIndex).forEach((upgrade, index) => {
    const cardWidth = 352, cardX = width / 2 - cardWidth * 1.5 - 24 + index * (cardWidth + 24);
    const owned = game.upgrades[upgrade.id];
    ctx.fillStyle = owned ? 'rgba(30,60,44,0.85)' : 'rgba(8,24,38,0.88)';
    roundRect(ctx, cardX, 424, cardWidth, 148, 16); ctx.fill();
    ctx.strokeStyle = owned ? 'rgba(92,220,140,0.8)' : 'rgba(255,211,77,0.85)';
    ctx.lineWidth = 2.2;
    roundRect(ctx, cardX, 424, cardWidth, 148, 16); ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText(owned ? '✓' : String(index + 1), cardX + cardWidth / 2, 472);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 23px system-ui, sans-serif';
    ctx.fillText(upgrade.name, cardX + cardWidth / 2, 508);
    ctx.fillStyle = 'rgba(235,246,252,0.94)';
    ctx.font = '500 16px system-ui, sans-serif';
    wrapText(ctx, upgrade.text, cardX + cardWidth / 2, 536, cardWidth - 44, 22);
  });
  ctx.fillStyle = 'rgba(235,246,252,0.92)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Press 1, 2 or 3 — the deck crew fits it before the next launch.', width / 2, 612);
}

export function drawCampaignVerdict(ctx, game, width, height) {
  dimBackdrop(ctx, width, height, 0.55);
  ctx.textAlign = 'center';
  const won = game.state === 'complete';
  ctx.fillStyle = won ? '#ffd34d' : '#ff7a66';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(won ? 'SQUALL MASTERED' : 'THE SQUALL WINS THIS TIME', width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText(won
    ? `All ${CAMPAIGN_TOTALS.sorties} sorties flown, Mara Voss raced gate to gate, and the night coast is yours, pilot.`
    : 'The storm coast keeps its secrets. Patch her up and fly the campaign again.', width / 2, 244);
  ctx.font = '800 30px ui-monospace, monospace';
  ctx.fillText(`FINAL SCORE ${game.score}`, width / 2, 322);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(235,246,252,0.94)';
  ctx.fillText(
    `Gates ${game.totalGatesPassed}/${CAMPAIGN_TOTALS.gates} · rescues ${game.totalRescuesSaved}/${CAMPAIGN_TOTALS.rescues} · fires out ${game.totalFiresOut}/${CAMPAIGN_TOTALS.fireFronts} · cargo ${game.totalCargoDelivered}/${CAMPAIGN_TOTALS.cargoCrates}`,
    width / 2, 366);
  ctx.fillText(
    `Deck landings ${game.landings}/${CAMPAIGN_TOTALS.sorties} · sorties won vs Mara ${game.rivalSortiesWon || 0} · best chain ×${game.bestChain} · feats ${game.featsUnlocked}/${CAMPAIGN_TOTALS.feats}`,
    width / 2, 402);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('ENTER — FLY THE CAMPAIGN AGAIN', width / 2, 482);
}

export function drawPauseCard(ctx, width, height) {
  dimBackdrop(ctx, width, height, 0.5);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', width / 2, height * 0.42);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText('P or Esc to resume · arrows/WASD fly · R/F throttle · G flaps · SPACE buoy · C cockpit · M mute', width / 2, height * 0.42 + 52);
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
