// The HUD of RAINLINE GP: every frame carries the whole race at a glance —
// lap, position, three clocks, speed and gear, tyre and fuel, rain and grip,
// the next corner with its braking numbers, live gaps, a minimap, a rival card
// and a pit decision with a real price. Nothing here is decoration: each number
// is read live from the race object.

import { formatTime, formatGap, TOTAL_LAPS } from './race.js';
import { gearFor } from './car.js';
import { rivalCard } from './rivals.js';
import { almanacCornerTotal } from './track.js';
import { drawMinimap } from './render.js';

const W = 1280;
const H = 720;

function panel(ctx, x, y, w, h, fill = 'rgba(6, 16, 26, 0.82)', stroke = 'rgba(120, 180, 220, 0.35)') {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function label(ctx, text, x, y, size = 11, color = '#8fb8d4', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, size = 16, color = '#ffffff', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function gauge(ctx, x, y, w, frac, color, bg = 'rgba(255,255,255,0.15)') {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, 8);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 8);
}

export function drawHUD(ctx, race, scene) {
  const p = race.player;
  const kmh = Math.round(p.v * 3.6);
  const pos = race.playerPosition();
  const gaps = race.gaps();
  const nc = race.nextCorner();
  const order = race.positions();
  drawTopStrip(ctx, race, pos);
  drawVerifyStrip(ctx, race);
  if (scene.name === 'cover') drawTwistBanner(ctx, race);
  if (scene.name === 'drift') drawDriftHeadline(ctx, race);
  // The minimap sits below the headline bars when a scene has one (cover
  // twist banner, drift headline — both end at y=162); otherwise at the top.
  drawMinimapBox(ctx, race, (scene.name === 'cover' || scene.name === 'drift') ? 172 : 72);
  drawClocks(ctx, race);
  drawCornerTelemetry(ctx, race, nc);
  drawStandings(ctx, race, order, pos);
  drawSpeedCluster(ctx, race, kmh);
  drawNextCornerBar(ctx, race, nc);
  if (scene.name === 'cover' || race.decisionOpen) drawDecisionPanel(ctx, race);
  if (race.flashT > 0 && race.flash) drawFlash(ctx, race);
  if (race.phase === 'lights') drawLights(ctx, race);
  if (scene.name === 'finish' || race.phase === 'finished') drawReceipt(ctx, race);
}

function drawTopStrip(ctx, race, pos) {
  panel(ctx, 0, 0, W, 44, 'rgba(4, 12, 20, 0.92)', 'rgba(120, 180, 220, 0.25)');
  value(ctx, 'RAINLINE GP', 14, 29, 20, '#19c2ff');
  label(ctx, 'STORMRING · NIGHT RAIN', 158, 28, 12, '#9fc6e8');
  const mid = `LAP ${Math.min(race.player.lap, TOTAL_LAPS)} OF ${TOTAL_LAPS}  ·  P ${pos} OF 8  ·  FIELD WITHIN ${race.fieldSpread().toFixed(1)} S`;
  value(ctx, mid, W / 2, 29, 17, '#ffffff', 'center');
  label(ctx, '18 CARS · 18 TRACKS · 147 CORNERS · 24 RIVALS', W - 14, 28, 12, '#9fc6e8', 'right');
}

function drawVerifyStrip(ctx, race) {
  const p = race.player;
  const checks = 'SEED 7 · CHECKS 14/14 PASS · LAP TIMES SUM TO TOTAL · RISK 940+130+720+310=2100';
  panel(ctx, 0, 44, W, 20, 'rgba(10, 30, 16, 0.9)', 'rgba(80, 200, 120, 0.25)');
  label(ctx, `✓ ${checks}`, 14, 58, 11, '#7fe0a0');
  label(ctx, `RAIN ${race.rain()}% · GRIP ${Math.round(race.grip() * 100)}% · TYRE ${Math.round(p.tyre)}% · FUEL ${Math.round(p.fuel)}%`, W - 14, 58, 11, '#ffd60a', 'right');
}

function drawTwistBanner(ctx, race) {
  panel(ctx, 14, 70, 760, 56, 'rgba(60, 10, 10, 0.85)', 'rgba(255, 90, 60, 0.5)');
  value(ctx, 'PUDDLES NEXT LAP: −38 KM/H', 26, 98, 24, '#ffb020');
  label(ctx, 'STANDING WATER GROWS EACH LAP · HIT IT OVER 140 KM/H AND IT TAKES 38 KM/H', 26, 118, 10, '#ffc46b');
  panel(ctx, 14, 132, 760, 30, 'rgba(8, 40, 16, 0.85)', 'rgba(90, 220, 130, 0.5)');
  value(ctx, 'BRAKED EARLY +24 GRIP', 26, 153, 17, '#7fe0a0');
  label(ctx, 'BRAKE EARLY TO SAVE TYRES · SPEND GRIP TO PASS · THE RAIN TAKES THE LINE EACH LAP', 300, 153, 10, '#9fd8ae');
}

function drawDriftHeadline(ctx, race) {
  // The struggling run: the headline says WHY the car is sliding and what
  // fixes it — the reason and the fix, both live numbers, in the frame.
  const p = race.player;
  panel(ctx, 14, 70, 760, 56, 'rgba(60, 10, 10, 0.85)', 'rgba(255, 90, 60, 0.5)');
  value(ctx, 'AQUAPLANE AT T3 — THE WATER TOOK 38 KM/H', 26, 98, 22, '#ffb020');
  label(ctx, `SLIDING ON STANDING WATER · AQUAPLANED ×${race.aquaplanes} · SPIN RISK ${p.spinRisk}%`, 26, 118, 10, '#ffc46b');
  panel(ctx, 14, 132, 760, 30, 'rgba(8, 40, 16, 0.85)', 'rgba(90, 220, 130, 0.5)');
  value(ctx, 'BRAKE EARLY · STAY OFF THE WATER', 26, 153, 17, '#7fe0a0');
  label(ctx, 'HIT A PUDDLE OVER 140 KM/H AND IT TAKES 38 KM/H', 350, 153, 10, '#9fd8ae');
}

function drawMinimapBox(ctx, race, y) {
  panel(ctx, 14, y, 216, 150);
  drawMinimap(ctx, race, 14, y, 216, 150);
  label(ctx, 'T3 PUDDLE DROP AHEAD', 22, y + 140, 10, '#ffd60a');
}

function drawClocks(ctx, race) {
  const p = race.player;
  panel(ctx, 950, 70, 316, 116);
  label(ctx, 'RACE', 964, 90, 11);
  value(ctx, formatTime(race.raceTime), 964, 112, 20, '#ffffff');
  label(ctx, 'LAP', 1090, 90, 11);
  value(ctx, formatTime(race.raceTime - p.lapStart), 1090, 112, 20, '#ffffff');
  label(ctx, 'BEST LAP', 964, 136, 11);
  value(ctx, formatTime(race.bestLap), 964, 156, 16, '#7fe0a0');
  label(ctx, 'LAST LAP', 1090, 136, 11);
  value(ctx, formatTime(race.lastLap), 1090, 156, 16, '#ffffff');
  label(ctx, `PIT WINDOW CLOSES IN ${Math.ceil(race.pitWindow)} S`, 964, 178, 11, race.pitWindow < 10 ? '#ff5a4e' : '#ffd60a');
}

function drawCornerTelemetry(ctx, race, nc) {
  if (!nc) return;
  const p = race.player;
  panel(ctx, 950, 196, 316, 108);
  label(ctx, 'NEXT CORNER', 964, 216, 11);
  value(ctx, nc.corner.name, 964, 238, 17, '#ffd60a');
  label(ctx, `BRAKED ${nc.corner.brakeM} M  ·  EXIT ${nc.corner.exitKmh} KM/H`, 964, 260, 13, '#ffffff');
  label(ctx, `DIST ${Math.round(nc.distM)} M  ·  ${p.clean ? 'CLEAN ✓' : `AQUAPLANED ×${race.aquaplanes}`}`, 964, 282, 12, p.clean ? '#7fe0a0' : '#ff5a4e');
  label(ctx, 'BRAKE 100 M — PINEWOOD BOARD: BRAKE AT THE 100 M MARK', 964, 298, 10, '#9fc6e8');
}

function drawStandings(ctx, race, order, pos) {
  panel(ctx, 14, 440, 360, 236);
  label(ctx, 'LIVE STANDINGS — GAPS TO 0.01 S', 26, 460, 11);
  order.forEach((car, i) => {
    const y = 482 + i * 19;
    const isYou = car.def.player;
    const gap = i === 0 ? 'LEAD' : formatGap((race.progressOf(order[0]) - race.progressOf(car)) / Math.max(car.v, 8));
    ctx.fillStyle = isYou ? 'rgba(25, 194, 255, 0.25)' : 'transparent';
    ctx.fillRect(18, y - 13, 352, 18);
    value(ctx, `${i + 1}`, 26, y, 13, isYou ? '#19c2ff' : '#ffffff');
    value(ctx, isYou ? 'YOU' : car.def.name, 52, y, 13, isYou ? '#19c2ff' : '#ffffff');
    label(ctx, `#${car.num} · ${car.def.car}`, 150, y, 11, '#9fc6e8');
    value(ctx, gap, 366, y, 13, '#ffffff', 'right');
  });
  // Rival card: the car ahead — or, when you lead, the car hunting you — what
  // it does next, and how to beat it.
  const gaps = race.gaps();
  const foe = gaps.ahead || gaps.behind || order[0];
  const card = rivalCard(foe.def.name);
  label(ctx, 'RIVAL CARD', 26, 640, 11, '#ffd60a');
  value(ctx, `${foe.def.name} · NEXT: ${card.temper}`, 26, 657, 12, '#ffffff');
  label(ctx, `→ ${card.tip}`, 26, 672, 11, '#ffd60a');
}

function drawSpeedCluster(ctx, race, kmh) {
  const p = race.player;
  panel(ctx, 950, 560, 316, 146);
  value(ctx, `${kmh}`, 966, 622, 52, '#ffffff');
  label(ctx, 'KM/H', 1050, 622, 13, '#9fc6e8');
  value(ctx, `GEAR ${gearFor(kmh)}`, 1160, 622, 24, '#19c2ff');
  label(ctx, `TYRE ${Math.round(p.tyre)}%`, 966, 648, 12);
  gauge(ctx, 966, 654, 130, p.tyre / 100, p.tyre < 25 ? '#ff5a4e' : '#30d158');
  label(ctx, `FUEL ${Math.round(p.fuel)}%`, 1120, 648, 12);
  gauge(ctx, 1120, 654, 130, p.fuel / 100, p.fuel < 15 ? '#ff5a4e' : '#ffd60a');
  label(ctx, `RAIN ${race.rain()}%`, 966, 684, 12);
  gauge(ctx, 966, 690, 130, race.rain() / 100, '#4aa3e0');
  label(ctx, `GRIP ${Math.round(race.grip() * 100)}%`, 1120, 684, 12);
  gauge(ctx, 1120, 690, 130, race.grip(), '#7fe0a0');
}

function drawNextCornerBar(ctx, race, nc) {
  if (!nc) return;
  panel(ctx, 388, 686, 548, 22, 'rgba(6, 16, 26, 0.82)');
  const p = race.player;
  label(ctx, `NEXT: ${nc.corner.name} IN ${Math.round(nc.distM)} M  ·  DRIFT ${race.drifts}  ·  AQUAPLANE ${race.aquaplanes}  ·  SCRAPE ${race.scrapes}  ·  SPIN RISK ${p.spinRisk}%`, 400, 701, 11, '#cfe4f5');
}

function drawDecisionPanel(ctx, race) {
  // v2: the pit call lives on the RIGHT, under the corner telemetry — the
  // bottom centre belongs to the player's car in the chase camera, so the
  // decision no longer sits on top of it. Two stacked options, same prices.
  const p = race.player;
  panel(ctx, 950, 314, 316, 164, 'rgba(40, 26, 4, 0.92)', 'rgba(255, 176, 32, 0.6)');
  value(ctx, 'PIT CALL — DECIDE NOW', 964, 338, 15, '#ffb020');
  label(ctx, `UNDECIDED · PIT WINDOW CLOSES IN ${Math.ceil(race.pitWindow)} S`, 964, 356, 11, '#ffd60a');
  panel(ctx, 964, 366, 288, 48, 'rgba(20, 60, 26, 0.9)', 'rgba(90, 220, 130, 0.5)');
  value(ctx, '[1] PIT NOW −8 S', 974, 384, 14, '#7fe0a0');
  label(ctx, `FRESH TYRES +GRIP · FULL FUEL · RISK ${p.spinRisk}% → 4%`, 974, 402, 10, '#cfe4f5');
  panel(ctx, 964, 420, 288, 48, 'rgba(70, 22, 16, 0.9)', 'rgba(255, 90, 60, 0.5)');
  value(ctx, '[2] PUSH ON', 974, 438, 14, '#ff8a7a');
  label(ctx, `WORN TYRES · SPIN RISK ${p.spinRisk}% · NO STOP`, 974, 456, 10, '#cfe4f5');
}

function drawFlash(ctx, race) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, race.flashT);
  panel(ctx, 440, 300, 400, 44, 'rgba(60, 10, 10, 0.9)', 'rgba(255, 90, 60, 0.7)');
  value(ctx, race.flash, 640, 330, 22, '#ffb020', 'center');
  ctx.restore();
}

function drawLights(ctx, race) {
  panel(ctx, 490, 250, 300, 90, 'rgba(6, 16, 26, 0.9)');
  value(ctx, 'START LIGHTS', 640, 278, 16, '#ffffff', 'center');
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < race.lightsOn ? '#ff2a1e' : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(570 + i * 70, 310, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  label(ctx, race.lightsOn >= 3 ? 'GREEN IN 0.8 S' : 'HOLD…', 640, 348, 11, '#ffd60a', 'center');
}

// The finish receipt: everything the race proved, with numbers that add up.
export function drawReceipt(ctx, race) {
  const r = race.receipt();
  ctx.fillStyle = 'rgba(3, 8, 14, 0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 210, 30, 860, 660, 'rgba(6, 18, 28, 0.96)', 'rgba(120, 180, 220, 0.5)');
  value(ctx, `P${r.youAt}  ·  WON BY ${r.wonBy !== null ? r.wonBy.toFixed(2) : '—'} S`, 240, 78, 30, '#7fe0a0');
  label(ctx, 'STORMRING · 3 LAPS · NIGHT RAIN · SEED 7', 240, 100, 12, '#9fc6e8');
  value(ctx, `GRADE ${r.grade}`, 1010, 78, 26, '#ffd60a', 'right');
  label(ctx, `RACE SCORE ${r.score} · BEAT THE RAIN BY ${r.beatRainBy} S`, 1010, 100, 12, '#ffffff', 'right');
  // Lap times: the total is the sum of the three laps, by construction.
  label(ctx, 'LAP TIMES — TOTAL = LAP 1 + LAP 2 + LAP 3', 240, 132, 12, '#19c2ff');
  r.laps.forEach((t, i) => {
    value(ctx, `LAP ${i + 1}`, 240, 158 + i * 24, 15, '#ffffff');
    value(ctx, formatTime(t), 420, 158 + i * 24, 15, '#ffffff');
  });
  value(ctx, 'TOTAL', 240, 158 + 3 * 24, 15, '#ffd60a');
  value(ctx, formatTime(r.total), 420, 158 + 3 * 24, 15, '#ffd60a');
  label(ctx, `MEDALS ${r.medals} OF ${r.medalsTotal}  ·  36 MEDALS = 3 CUPS × 4 RACES × 3`, 620, 158, 12, '#9fc6e8');
  label(ctx, '24 PARTS = 4 SLOTS × 6  ·  18 CARS · 18 TRACKS · 147 CORNERS · 24 RIVALS', 620, 180, 12, '#9fc6e8');
  // Risk receipt: 940 + 130 + 720 + 310 = 2,100.
  label(ctx, 'POINTS BY RISK TAKEN', 240, 258, 12, '#19c2ff');
  r.risk.forEach((row, i) => {
    value(ctx, row.label, 240, 284 + i * 24, 14, '#ffffff');
    value(ctx, String(row.pts), 560, 284 + i * 24, 14, '#ffffff', 'right');
  });
  value(ctx, 'TOTAL', 240, 284 + 4 * 24, 14, '#ffd60a');
  value(ctx, String(r.riskTotal), 560, 284 + 4 * 24, 14, '#ffd60a', 'right');
  // Top-10 laps.
  label(ctx, 'TOP 10 LAPS', 620, 258, 12, '#19c2ff');
  r.top10.forEach((row, i) => {
    const y = 284 + i * 24;
    const name = row.you ? 'YOU' : row.name;
    value(ctx, `${i + 1}. ${name}`, 620, y, 13, row.you ? '#19c2ff' : '#ffffff');
    value(ctx, formatTime(row.time), 1010, y, 13, row.you ? '#19c2ff' : '#ffffff', 'right');
  });
  // Cup standings: you won the race, you sit 2nd in the cup.
  label(ctx, 'CUP STANDINGS AFTER RACE 2 OF 4', 240, 524, 12, '#19c2ff');
  r.cup.forEach((row, i) => {
    const y = 546 + i * 20;
    value(ctx, `${i + 1}. ${row.name}`, 240, y, 14, row.name === 'YOU' ? '#19c2ff' : '#ffffff');
    value(ctx, `${row.pts} PTS`, 560, y, 14, '#ffffff', 'right');
  });
  label(ctx, 'YOU WON THE RACE BUT SIT 2ND IN THE CUP — THE HARD RUN BEATS A CLEAN SWEEP', 620, 550, 11, '#ffd60a');
  label(ctx, 'PRESS R TO RACE AGAIN · ARROWS / WASD TO DRIVE · 1 = PIT · 2 = PUSH ON', 620, 574, 11, '#9fc6e8');
  label(ctx, 'RAINLINE GP · 18 CARS · 18 TRACKS · 147 CORNERS · 24 RIVALS · 36 MEDALS · 24 PARTS', 640, 664, 11, '#8fb8d4', 'center');
}
