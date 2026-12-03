// The world renderer: night rain, wet asphalt, puddles, spray, skid marks and
// eight cars with headlights. The camera chases the player with the player's
// heading up, so the road ahead is always where the eye already is.

import { sampleAt, TRACK_HALF_WIDTH } from './track.js';
import { mulberry32 } from './random.js';

const SCALE = 3.4; // pixels per metre at the chase camera
const VIEW_W = 1280;
const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Deterministic rain streaks: positions are a pure function of the frame number,
// so a screenshot frame always rains the same way.
function drawRain(ctx, frame) {
  const rng = mulberry32(9000 + frame);
  ctx.save();
  ctx.strokeStyle = 'rgba(160, 200, 235, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 90; i += 1) {
    const x = rng() * VIEW_W;
    const y = rng() * VIEW_H;
    const len = 10 + rng() * 14;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + len);
  }
  ctx.stroke();
  ctx.restore();
}

function carPosition(track, car) {
  const p = sampleAt(track, car.s);
  const nx = -p.ty;
  const ny = p.tx;
  return {
    x: p.x + nx * car.d,
    y: p.y + ny * car.d,
    heading: Math.atan2(p.ty, p.tx) + car.slip * 0.6,
    tx: p.tx,
    ty: p.ty,
  };
}

export function drawWorld(ctx, race, frame) {
  const track = race.track;
  const player = race.player;
  const pp = carPosition(track, player);
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Night ground: dark wet grass and runoff.
  ctx.fillStyle = '#0a1826';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Camera: translate to centre, rotate so the player's heading points up,
  // scale, then translate the world so the player sits at the origin.
  ctx.translate(VIEW_W / 2, VIEW_H / 2 + 40);
  ctx.rotate(-pp.heading + Math.PI / 2);
  ctx.scale(SCALE, SCALE);
  ctx.translate(-pp.x, -pp.y);
  drawGround(ctx, race);
  drawTrack(ctx, race);
  drawPuddles(ctx, race);
  drawSkids(ctx, race);
  drawSpray(ctx, race);
  drawCars(ctx, race);
  ctx.restore();
  drawRain(ctx, frame);
}

function drawGround(ctx, race) {
  // Wet runoff and tyre walls beyond the asphalt, in world space.
  const t = race.track;
  let minX = 1e9; let maxX = -1e9; let minY = 1e9; let maxY = -1e9;
  for (const s of t.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  ctx.fillStyle = '#0d2033';
  ctx.fillRect(minX - 120, minY - 120, maxX - minX + 240, maxY - minY + 240);
  // Faint flood plain: the rain has nowhere to go.
  ctx.fillStyle = 'rgba(40, 90, 130, 0.16)';
  ctx.beginPath();
  ctx.ellipse((minX + maxX) / 2, (minY + maxY) / 2, (maxX - minX) * 0.62, (maxY - minY) * 0.62, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawTrack(ctx, race) {
  const t = race.track;
  const pts = t.samples;
  // Asphalt: one wide dark stroke along the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = '#2b333d';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  // Wet sheen: a narrower, lighter stroke down the middle.
  ctx.strokeStyle = 'rgba(120, 150, 180, 0.20)';
  ctx.lineWidth = TRACK_HALF_WIDTH * 1.1;
  ctx.stroke();
  // Edge lines: white, and red/white kerbs through the corners.
  ctx.strokeStyle = '#dfe6ea';
  ctx.lineWidth = 0.5;
  ctx.stroke();
  // Kerbs: short red and white dashes on both edges near each named corner.
  for (const c of t.corners) {
    for (let k = -6; k <= 6; k += 1) {
      const s = sampleAt(t, c.s + k * 4);
      const nx = -s.ty;
      const ny = s.tx;
      for (const side of [-1, 1]) {
        const ex = s.x + nx * TRACK_HALF_WIDTH * side;
        const ey = s.y + ny * TRACK_HALF_WIDTH * side;
        ctx.fillStyle = k % 2 === 0 ? '#d43d2a' : '#e8e8e0';
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillRect(-2, -0.8, 4, 1.6);
        ctx.restore();
      }
    }
  }
  // Centre dashes: the dry line the drivers hunt in the wet.
  ctx.strokeStyle = 'rgba(230, 240, 245, 0.55)';
  ctx.lineWidth = 0.35;
  ctx.setLineDash([6, 9]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish: a checkered band across the asphalt at s = 0.
  const f = sampleAt(t, 0);
  const nx = -f.ty;
  const ny = f.tx;
  for (let row = -2; row < 2; row += 1) {
    for (let col = -4; col < 4; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f2f2ee' : '#141414';
      ctx.save();
      ctx.translate(f.x + nx * col * 2.2 + f.tx * row * 2.2, f.y + ny * col * 2.2 + f.ty * row * 2.2);
      ctx.rotate(Math.atan2(f.ty, f.tx));
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.restore();
    }
  }
  // Corner names painted on the asphalt at each bend.
  ctx.fillStyle = 'rgba(255, 210, 90, 0.9)';
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  for (const c of t.corners) {
    const s = sampleAt(t, c.s);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillText(c.name, 0, -TRACK_HALF_WIDTH - 4);
    ctx.restore();
  }
}

function drawPuddles(ctx, race) {
  for (const p of race.puddles()) {
    const s = sampleAt(race.track, p.s);
    const nx = -s.ty;
    const ny = s.tx;
    const cx = s.x + nx * p.d;
    const cy = s.y + ny * p.d;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillStyle = 'rgba(70, 140, 200, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.widthM / 2, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 220, 245, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-p.widthM / 5, -1, p.widthM / 5, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200, 230, 255, 0.95)';
    ctx.font = 'bold 4.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`WATER +${p.depthCm} CM`, 0, -6);
    ctx.restore();
  }
}

function drawSkids(ctx, race) {
  ctx.fillStyle = 'rgba(10, 10, 12, 0.5)';
  for (const s of race.skids) {
    ctx.globalAlpha = Math.min(0.6, s.life / 6);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpray(ctx, race) {
  for (const p of race.particles) {
    ctx.globalAlpha = Math.max(0, p.life / 0.7) * 0.7;
    ctx.fillStyle = '#cfe4f5';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCars(ctx, race) {
  for (const car of race.cars) {
    const p = carPosition(race.track, car);
    // Headlight cone: two beams into the rain ahead.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    const grad = ctx.createLinearGradient(0, 0, 34, 0);
    grad.addColorStop(0, 'rgba(255, 220, 130, 0.30)');
    grad.addColorStop(1, 'rgba(255, 220, 130, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(2.2, -0.8);
    ctx.lineTo(34, -7);
    ctx.lineTo(34, 7);
    ctx.lineTo(2.2, 0.8);
    ctx.closePath();
    ctx.fill();
    // Body: a rounded rectangle with a nose, a roof number and a tail stripe.
    ctx.fillStyle = car.color;
    roundRect(ctx, -2.4, -1.05, 4.8, 2.1, 0.55);
    ctx.fill();
    if (car.def.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.35;
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8, 12, 18, 0.85)';
    roundRect(ctx, -0.7, -0.75, 1.6, 1.5, 0.3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 1.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.num), 0.1, 0.05);
    ctx.textBaseline = 'alphabetic';
    // Brake lights when the car is slowing hard.
    if (car.v < 20 && race.phase === 'racing') {
      ctx.fillStyle = '#ff2a1e';
      ctx.fillRect(-2.5, -0.9, 0.3, 0.5);
      ctx.fillRect(-2.5, 0.4, 0.3, 0.5);
    }
    ctx.restore();
    // Name tag above the car, world space — only for the player and the
    // leader, so a packed grid does not turn into a pile of overlapping tags.
    const isLeader = race.positions()[0] === car;
    if (!car.def.player && !isLeader) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = car.def.player ? '#ffffff' : 'rgba(220, 230, 240, 0.85)';
    ctx.font = 'bold 4px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(car.def.player ? 'YOU' : car.def.name.split(' ')[0], 0, -4.5);
    ctx.restore();
  }
}

// The minimap: the whole loop, north up, with a dot per car and the track name.
export function drawMinimap(ctx, race, x, y, w, h) {
  const t = race.track;
  let minX = 1e9; let maxX = -1e9; let minY = 1e9; let maxY = -1e9;
  for (const s of t.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  const sx = (w - 16) / (maxX - minX);
  const sy = (h - 26) / (maxY - minY);
  const sc = Math.min(sx, sy);
  const ox = x + 8 + ((w - 16) - (maxX - minX) * sc) / 2;
  const oy = y + 18 + ((h - 26) - (maxY - minY) * sc) / 2;
  const map = (wx, wy) => [ox + (wx - minX) * sc, oy + (wy - minY) * sc];
  ctx.strokeStyle = '#8fa8bc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  t.samples.forEach((s, i) => {
    const [px, py] = map(s.x, s.y);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const [fx, fy] = map(t.samples[0].x, t.samples[0].y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 2, fy - 2, 4, 4);
  for (const car of race.cars) {
    const pos = sampleAt(t, car.s);
    const [px, py] = map(pos.x, pos.y);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px, py, car.def.player ? 4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (car.def.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#9fc6e8';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STORMRING', x + 8, y + 12);
}
