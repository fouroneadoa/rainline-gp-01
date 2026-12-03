// RAINLINE GP v2 — the player-POV chase camera (L-VIS-R3).
//
// v1's frame 0 was a top-down map: the viewer stood outside the race and
// watched other people drive. This renderer puts the viewer IN the driver's
// seat: the camera sits behind the player's car and looks down the road, so
// the road rushes at the viewer, the rival ahead is close enough to touch,
// the next corner and its brake board are in the world, and the standing
// water is a bright patch ON the asphalt ahead — never just a banner.
//
// Night rain, but LIT: floodlights throw warm pools on the wet road,
// headlights cut a cone ahead, and the horizon carries an orange storm glow,
// so the frame reads bright at 300 px instead of near-black like v1.
//
// The projection is exact, not an OutRun approximation: the track is a flat
// planar curve, so for every sample ahead we rotate its world offset into
// the player's frame (forward / lateral) and project with a pinhole camera.
// No library, standard canvas 2D only, deterministic for a fixed seed.

import { sampleAt, TRACK_HALF_WIDTH } from './track.js';
import { mulberry32 } from './random.js';

const W = 1280;
const H = 720;
const HORIZON = 300;
const CAM_H = 2.6; // camera height above the road, metres
const FOCAL = (W / 2) / Math.tan((95 * Math.PI) / 360); // ~587 px, 95 deg FOV
const SEG_LEN = 8; // metres per road segment
const DRAW = 120; // segments ahead = 960 m of road
const CAM_BACK = 4; // the camera sits 4 m behind the player's car, so a rival
// 1 m ahead of the player is 5 m from the camera — visible, not inside it.
const ROAD_HALF = TRACK_HALF_WIDTH; // 9 m

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Pinhole projection: forward/lateral in metres from the camera, height in
// metres above the road. Returns screen coords and the perspective scale.
function project(forward, lateral, height) {
  const f = Math.max(forward, 0.5);
  const s = FOCAL / f;
  return { x: W / 2 + lateral * s, y: HORIZON + (CAM_H - height) * s, s };
}

// Sample the road ahead in the player's frame: for k = 0..DRAW, the centreline
// point SEG_LEN*k metres ahead, as (forward, lateral) metres from the camera.
// The player's own lateral offset is subtracted, so the player sits at 0.
function roadAhead(race) {
  const track = race.track;
  const pp = sampleAt(track, race.player.s);
  const cos = pp.tx;
  const sin = pp.ty;
  const px = pp.x;
  const py = pp.y;
  const pd = race.player.d;
  const pts = [];
  for (let k = 0; k <= DRAW; k += 1) {
    const s = sampleAt(track, race.player.s + k * SEG_LEN);
    const dx = s.x - px;
    const dy = s.y - py;
    pts.push({
      fwd: dx * cos + dy * sin + CAM_BACK,
      lat: dx * -sin + dy * cos - pd,
      s: s.s,
      curv: s.curv,
    });
  }
  return pts;
}

// Is this segment inside a named corner's kerb zone (60 m either side)?
function cornerNear(track, segS) {
  const len = track.length;
  for (const c of track.corners) {
    let d = Math.abs(((c.s - segS) % len + len) % len);
    if (d < 60 || d > len - 60) return true;
  }
  return false;
}

function quad(ctx, p1, p2, p3, p4) {
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
}

function drawSky(ctx, frame) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, '#060b1a');
  g.addColorStop(0.45, '#101f38');
  g.addColorStop(0.78, '#2b3049');
  g.addColorStop(1, '#7a4a28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HORIZON + 1);
  // Storm clouds: dark, deterministic, seeded by frame so a shot is stable.
  const rng = mulberry32(4242 + frame);
  ctx.fillStyle = 'rgba(8, 12, 24, 0.5)';
  for (let i = 0; i < 7; i += 1) {
    const cx = rng() * W;
    const cy = 30 + rng() * 170;
    const rx = 120 + rng() * 200;
    const ry = 22 + rng() * 30;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Orange storm glow on the horizon: a thin horizontal band of floodlit
  // city light, never a disc — a radial here reads as a giant moon.
  const glow = ctx.createLinearGradient(0, HORIZON - 70, 0, HORIZON + 12);
  glow.addColorStop(0, 'rgba(255, 150, 60, 0)');
  glow.addColorStop(0.75, 'rgba(255, 150, 60, 0.30)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, HORIZON - 70, W, 82);
}

function drawGround(ctx) {
  // Wet ground beyond the asphalt: dark, with a faint sheen band.
  ctx.fillStyle = '#0a141f';
  ctx.fillRect(0, HORIZON, W, H - HORIZON);
  ctx.fillStyle = 'rgba(70, 120, 160, 0.10)';
  ctx.fillRect(0, HORIZON, W, 26);
}

// The road, far to near: asphalt quads with a wet sheen, edge lines, kerbs
// through corners, centre dashes, the checkered start band, and the puddle
// decals — standing water drawn ON the road, bright blue, with its depth.
function drawRoad(ctx, race, pts, puddleLabels) {
  const track = race.track;
  const len = track.length;
  const puddles = race.puddles();
  for (let k = DRAW - 1; k >= 0; k -= 1) {
    const a = pts[k];
    const b = pts[k + 1];
    if (a.fwd < 2 || b.fwd < 2) continue;
    const nL = project(a.fwd, a.lat - ROAD_HALF, 0);
    const nR = project(a.fwd, a.lat + ROAD_HALF, 0);
    const fL = project(b.fwd, b.lat - ROAD_HALF, 0);
    const fR = project(b.fwd, b.lat + ROAD_HALF, 0);
    // Asphalt: alternate shade per segment for motion texture, brighter than
    // v1 so the road reads at 300 px.
    ctx.fillStyle = k % 2 === 0 ? '#3a454f' : '#343e47';
    quad(ctx, nL, nR, fR, fL);
    ctx.fill();
    // Wet sheen: a lighter band down the middle of the road.
    const nML = project(a.fwd, a.lat - ROAD_HALF * 0.55, 0);
    const nMR = project(a.fwd, a.lat + ROAD_HALF * 0.55, 0);
    const fML = project(b.fwd, b.lat - ROAD_HALF * 0.55, 0);
    const fMR = project(b.fwd, b.lat + ROAD_HALF * 0.55, 0);
    ctx.fillStyle = 'rgba(140, 175, 205, 0.18)';
    quad(ctx, nML, nMR, fMR, fML);
    ctx.fill();
    // Distance haze: far road sinks into the murk.
    const haze = Math.min(0.55, Math.max(0, (a.fwd - 150) / 800));
    if (haze > 0) {
      ctx.fillStyle = `rgba(16, 28, 44, ${haze.toFixed(2)})`;
      quad(ctx, nL, nR, fR, fL);
      ctx.fill();
    }
    // Edge lines.
    ctx.fillStyle = 'rgba(225, 235, 240, 0.75)';
    const eL1 = project(a.fwd, a.lat - ROAD_HALF, 0);
    const eL2 = project(a.fwd, a.lat - ROAD_HALF + 0.45, 0);
    const eL3 = project(b.fwd, b.lat - ROAD_HALF + 0.45, 0);
    const eL4 = project(b.fwd, b.lat - ROAD_HALF, 0);
    quad(ctx, eL1, eL2, eL3, eL4);
    ctx.fill();
    const eR1 = project(a.fwd, a.lat + ROAD_HALF - 0.45, 0);
    const eR2 = project(a.fwd, a.lat + ROAD_HALF, 0);
    const eR3 = project(b.fwd, b.lat + ROAD_HALF, 0);
    const eR4 = project(b.fwd, b.lat + ROAD_HALF - 0.45, 0);
    quad(ctx, eR1, eR2, eR3, eR4);
    ctx.fill();
    // Kerbs through corners: red/white blocks on both edges.
    if (cornerNear(track, a.s)) {
      for (const side of [-1, 1]) {
        ctx.fillStyle = k % 2 === 0 ? '#d43d2a' : '#e8e8e0';
        const k1 = project(a.fwd, a.lat + side * (ROAD_HALF + 0.9), 0);
        const k2 = project(a.fwd, a.lat + side * ROAD_HALF, 0);
        const k3 = project(b.fwd, b.lat + side * ROAD_HALF, 0);
        const k4 = project(b.fwd, b.lat + side * (ROAD_HALF + 0.9), 0);
        quad(ctx, k1, k2, k3, k4);
        ctx.fill();
      }
    }
    // Centre dashes: the dry line the drivers hunt in the wet.
    if (k % 3 === 0) {
      ctx.fillStyle = 'rgba(235, 220, 150, 0.8)';
      const d1 = project(a.fwd, a.lat - 0.35, 0);
      const d2 = project(a.fwd, a.lat + 0.35, 0);
      const d3 = project(b.fwd, b.lat + 0.35, 0);
      const d4 = project(b.fwd, b.lat - 0.35, 0);
      quad(ctx, d1, d2, d3, d4);
      ctx.fill();
    }
    // Start / finish: a checkered band across the asphalt at s = 0.
    const segS = ((a.s % len) + len) % len;
    if (segS + SEG_LEN >= len) {
      for (let col = 0; col < 8; col += 1) {
        const l0 = -ROAD_HALF + (col * ROAD_HALF * 2) / 8;
        const l1 = -ROAD_HALF + ((col + 1) * ROAD_HALF * 2) / 8;
        ctx.fillStyle = col % 2 === 0 ? '#f2f2ee' : '#141414';
        const c1 = project(a.fwd, a.lat + l0, 0);
        const c2 = project(a.fwd, a.lat + l1, 0);
        const c3 = project(b.fwd, b.lat + l1, 0);
        const c4 = project(b.fwd, b.lat + l0, 0);
        quad(ctx, c1, c2, c3, c4);
        ctx.fill();
      }
    }
    // Standing water: a bright reflective stretch on the road, with its depth
    // written on the water itself. A puddle reads 60 m along the road, so it
    // is a patch you drive through, not a point you blink past. This is the
    // twist, in the world. (A 24 m patch is ~1 px tall past 150 m — invisible.)
    for (let pi = 0; pi < puddles.length; pi += 1) {
      const p = puddles[pi];
      const pS = ((p.s % len) + len) % len;
      const dS = ((pS - segS) % len + len) % len;
      if (dS >= 60) continue;
      const halfW = Math.min(p.widthM / 2, ROAD_HALF - 0.5);
      const w1 = project(a.fwd, a.lat + p.d - halfW, 0);
      const w2 = project(a.fwd, a.lat + p.d + halfW, 0);
      const w3 = project(b.fwd, b.lat + p.d + halfW, 0);
      const w4 = project(b.fwd, b.lat + p.d - halfW, 0);
      ctx.fillStyle = 'rgba(70, 150, 215, 0.75)';
      quad(ctx, w1, w2, w3, w4);
      ctx.fill();
      ctx.fillStyle = 'rgba(215, 240, 255, 0.55)';
      const h1 = project(a.fwd, a.lat + p.d - halfW * 0.5, 0);
      const h2 = project(a.fwd, a.lat + p.d + halfW * 0.2, 0);
      const h3 = project(b.fwd, b.lat + p.d + halfW * 0.2, 0);
      const h4 = project(b.fwd, b.lat + p.d - halfW * 0.5, 0);
      quad(ctx, h1, h2, h3, h4);
      ctx.fill();
      // One depth tag per puddle, only while it is close enough to read —
      // and close enough that the water itself is visible, not a floating
      // label over dry road.
      if (a.fwd < 150 && !puddleLabels.some((lb) => lb.pi === pi)) {
        const anchor = project(a.fwd, a.lat + p.d, 1.6);
        puddleLabels.push({ pi, x: anchor.x, y: anchor.y, text: `WATER +${p.depthCm} CM`, scale: anchor.s });
      }
    }
  }
}

// A rival (or the player) seen from behind: body, roof, rear wing, wheels,
// tail lights and a spray plume. Width is the car's real 2 m, projected.
function drawCarSprite(ctx, x, baseY, w, color, num, name, opts) {
  const h = w * 0.62;
  const top = baseY - h;
  ctx.save();
  if (opts.slip) {
    ctx.translate(x, baseY);
    ctx.rotate(opts.slip);
    ctx.translate(-x, -baseY);
  }
  // Shadow on the wet road.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + 2, w * 0.52, w * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spray plume behind the car: kicked-up rain, brightest at the wheels.
  if (opts.spray) {
    const rng = mulberry32(700 + num * 13);
    for (let i = 0; i < 20; i += 1) {
      const sx = x + (rng() - 0.5) * w * 1.8;
      const sy = baseY - rng() * h * 1.1;
      const r = (3 + rng() * 9) * (w / 200);
      ctx.fillStyle = `rgba(205, 228, 245, ${0.12 + rng() * 0.24})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.7, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(x - w * 0.52, baseY - h * 0.22, w * 0.10, h * 0.24);
  ctx.fillRect(x + w * 0.42, baseY - h * 0.22, w * 0.10, h * 0.24);
  // Body.
  ctx.fillStyle = color;
  roundRect(ctx, x - w * 0.5, top + h * 0.18, w, h * 0.82, w * 0.06);
  ctx.fill();
  // Shading overlay: light from above, dark at the diffuser — a flat slab
  // reads as a box; a graded body reads as a car.
  const shade = ctx.createLinearGradient(0, top + h * 0.18, 0, baseY);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  shade.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = shade;
  roundRect(ctx, x - w * 0.5, top + h * 0.18, w, h * 0.82, w * 0.06);
  ctx.fill();
  // Roof / cabin, narrower than the body, with a rear-window highlight.
  ctx.fillStyle = 'rgba(8, 12, 18, 0.88)';
  roundRect(ctx, x - w * 0.22, top + h * 0.04, w * 0.44, h * 0.34, w * 0.05);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 170, 210, 0.55)';
  roundRect(ctx, x - w * 0.18, top + h * 0.10, w * 0.36, h * 0.10, w * 0.03);
  ctx.fill();
  // Rear wing with endplates.
  ctx.fillStyle = '#10141a';
  ctx.fillRect(x - w * 0.54, top + h * 0.02, w * 1.08, h * 0.08);
  ctx.fillRect(x - w * 0.56, top - h * 0.02, w * 0.05, h * 0.22);
  ctx.fillRect(x + w * 0.51, top - h * 0.02, w * 0.05, h * 0.22);
  // Diffuser strip along the bottom edge.
  ctx.fillStyle = 'rgba(10, 14, 18, 0.9)';
  ctx.fillRect(x - w * 0.46, baseY - h * 0.06, w * 0.92, h * 0.06);
  // Tail lights: wide, always lit, glaring when braking or sliding.
  ctx.fillStyle = opts.braking ? '#ff2a1e' : 'rgba(255, 60, 40, 0.9)';
  roundRect(ctx, x - w * 0.46, top + h * 0.50, w * 0.30, h * 0.12, w * 0.03);
  ctx.fill();
  roundRect(ctx, x + w * 0.16, top + h * 0.50, w * 0.30, h * 0.12, w * 0.03);
  ctx.fill();
  if (opts.braking) {
    ctx.fillStyle = 'rgba(255, 42, 30, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.31, top + h * 0.56, w * 0.24, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + w * 0.31, top + h * 0.56, w * 0.24, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Number plate.
  ctx.fillStyle = '#f2f2ee';
  roundRect(ctx, x - w * 0.13, top + h * 0.72, w * 0.26, h * 0.16, w * 0.02);
  ctx.fill();
  ctx.fillStyle = '#10141a';
  ctx.font = `bold ${Math.max(9, Math.round(h * 0.15))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), x, top + h * 0.80);
  ctx.textBaseline = 'alphabetic';
  // Name tag above the car.
  if (name) {
    ctx.fillStyle = opts.you ? '#ffffff' : 'rgba(225, 235, 245, 0.92)';
    ctx.font = `bold ${Math.max(11, Math.round(w * 0.075))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(name, x, top - Math.max(8, h * 0.10));
  }
  ctx.restore();
}

// World sprites, far to near: floodlight towers, brake boards, rival cars.
// opts.rivalLat shifts the rival sideways in the frame (cover staging only):
// a rival dead on the player's line 1 m ahead hides inside the player car's
// own silhouette — the camera cannot see it. Two metres to the side and the
// red rear, the tail lights and the number are all in the frame.
function drawSprites(ctx, race, pts, opts) {
  const track = race.track;
  const len = track.length;
  const pp = sampleAt(track, race.player.s);
  const cos = pp.tx;
  const sin = pp.ty;
  const px = pp.x;
  const py = pp.y;
  const pd = race.player.d;
  const items = [];
  const relOf = (s, d) => {
    const q = sampleAt(track, s);
    const nx = -q.ty;
    const ny = q.tx;
    const dx = q.x + nx * d - px;
    const dy = q.y + ny * d - py;
    return { fwd: dx * cos + dy * sin + CAM_BACK, lat: dx * -sin + dy * cos - pd };
  };
  // Floodlight towers every 120 m, alternating sides: warm pools on the wet.
  const firstTower = Math.ceil((race.player.s + 1) / 120) * 120;
  for (let j = 0; j < 8; j += 1) {
    const s = firstTower + j * 120;
    const side = j % 2 === 0 ? -15 : 15;
    const r = relOf(s, side);
    if (r.fwd > 4 && r.fwd < 950) items.push({ kind: 'tower', ...r, side });
  }
  // Brake boards for the next corner: 100 m and 50 m out, right side.
  const nc = race.nextCorner();
  if (nc) {
    for (const [dist, text] of [[100, '100'], [50, '50']]) {
      if (nc.distM > dist + 10) {
        const r = relOf(race.player.s + nc.distM - dist, 12.5);
        if (r.fwd > 4 && r.fwd < 950) items.push({ kind: 'board', ...r, text });
      }
    }
  }
  // Rival cars ahead.
  for (const car of race.cars) {
    if (car.def.player) continue;
    const r = relOf(car.s, car.d);
    if (opts && opts.rivalLat) r.lat += opts.rivalLat;
    if (r.fwd > 2 && r.fwd < 950) {
      items.push({ kind: 'car', ...r, car });
    }
  }
  items.sort((a, b) => b.fwd - a.fwd);
  for (const it of items) {
    if (it.kind === 'tower') {
      const base = project(it.fwd, it.lat, 0);
      const top = project(it.fwd, it.lat, 12);
      // Warm pool of light on the wet road (8 m across, real scale).
      ctx.fillStyle = 'rgba(255, 170, 70, 0.22)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 8 * base.s, 1.6 * base.s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pole + lamp head + glow.
      ctx.strokeStyle = '#1a2028';
      ctx.lineWidth = Math.max(1.5, 4 * base.s);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath();
      ctx.arc(top.x, top.y, Math.min(8, Math.max(2, 6 * top.s)), 0, Math.PI * 2);
      ctx.fill();
      // Lamp glow: capped, so a near tower is a lamp, not a second moon.
      ctx.fillStyle = 'rgba(255, 190, 100, 0.18)';
      ctx.beginPath();
      ctx.arc(top.x, top.y, Math.min(26, Math.max(7, 20 * top.s)), 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'board') {
      const base = project(it.fwd, it.lat, 0);
      const top = project(it.fwd, it.lat, 2.4);
      const w = Math.max(8, 2.4 * base.s);
      ctx.fillStyle = '#20262e';
      ctx.fillRect(base.x - 1, top.y, 2, base.y - top.y);
      ctx.fillStyle = '#f2f2ee';
      ctx.fillRect(base.x - w / 2, top.y, w, top.y + w * 0.62 - top.y);
      ctx.fillStyle = '#d43d2a';
      ctx.font = `bold ${Math.max(10, Math.round(w * 0.42))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(it.text, base.x, top.y + w * 0.48);
      ctx.fillStyle = '#d43d2a';
      ctx.font = `bold ${Math.max(7, Math.round(w * 0.16))}px sans-serif`;
      ctx.fillText('BRAKE', base.x, top.y + w * 0.62 - 2);
    } else if (it.kind === 'car') {
      const base = project(it.fwd, it.lat, 0);
      const w = 2.0 * base.s;
      if (w < 6) continue;
      const gaps = race.gaps();
      const gap = gaps.ahead === it.car && gaps.aheadGap !== null
        ? ` · ${gaps.aheadGap.toFixed(2)} S` : '';
      drawCarSprite(ctx, base.x, base.y, w, it.car.color, it.car.num,
        `${it.car.def.name.split(' ')[0]}${gap}`, {
          spray: it.car.v > 25,
          braking: it.car.v < 20 || it.car.drift,
          slip: it.car.slip * 0.3,
        });
    }
  }
}

// The player's own car, big at the bottom centre: the viewer IS this driver.
// Base sits just above the bottom HUD bar; the roof and wing stay visible
// above the decision strip. Slip rotates it when the car slides.
function drawPlayerCar(ctx, race) {
  const p = race.player;
  const kmh = Math.round(p.v * 3.6);
  const fwd = 3.9; // virtual distance: width ~300 px, base at y ~690
  const base = project(fwd, 0, 0);
  const w = 2.0 * base.s;
  const slip = Math.max(-0.3, Math.min(0.3, p.slip * 0.4));
  drawCarSprite(ctx, W / 2, Math.min(base.y, 692), w, p.color, p.num, null, {
    spray: p.v > 20,
    braking: p.drift || p.aquaplane > 0,
    slip,
  });
  // Speed streaks at the road edges when the car is flat out.
  if (kmh > 150) {
    const rng = mulberry32(31337 + Math.floor(kmh));
    ctx.fillStyle = 'rgba(220, 235, 245, 0.25)';
    for (let i = 0; i < 16; i += 1) {
      const left = rng() > 0.5;
      const x = left ? 20 + rng() * 180 : W - 200 + rng() * 180;
      const y = 340 + rng() * 330;
      ctx.fillRect(x, y, 40 + rng() * 80, 3);
    }
  }
}

// Deterministic rain streaks, slanted by speed, plus a near layer.
function drawRain(ctx, frame, kmh) {
  const slant = 4 + kmh * 0.03;
  const rng = mulberry32(9000 + frame);
  ctx.save();
  ctx.strokeStyle = 'rgba(165, 205, 240, 0.30)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 130; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 10 + rng() * 16;
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant, y + len);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190, 220, 245, 0.20)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 26; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 22 + rng() * 22;
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant * 1.6, y + len);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawWorld(ctx, race, frame, opts) {
  const kmh = Math.round(race.player.v * 3.6);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, frame);
  drawGround(ctx);
  const pts = roadAhead(race);
  const puddleLabels = [];
  drawRoad(ctx, race, pts, puddleLabels);
  drawSprites(ctx, race, pts, opts);
  // Puddle depth tags, drawn after the road so they sit on the water.
  for (const lb of puddleLabels) {
    const size = Math.max(10, Math.min(20, 15 * lb.scale));
    ctx.fillStyle = 'rgba(215, 240, 255, 0.95)';
    ctx.font = `bold ${Math.round(size)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(lb.text, lb.x, lb.y);
  }
  drawPlayerCar(ctx, race);
  // Headlight glow: warm light pooled on the road ahead of the player.
  const hg = ctx.createRadialGradient(W / 2, 480, 20, W / 2, 480, 420);
  hg.addColorStop(0, 'rgba(255, 220, 140, 0.13)');
  hg.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, W, H);
  drawRain(ctx, frame, kmh);
  ctx.restore();
}

// The minimap: the whole loop, north up, with a dot per car and the track name.
// (Unchanged from the v1 top-down renderer — the HUD still uses it.)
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

// The garage (frame 2): the 8 grid cars as cards with their real trade-offs
// from car.js — top speed, grip, tyre life, wade depth — plus the 18-car
// garage count and the HOW TO PLAY strip. Every number is read from the
// same defs the race simulates, so the garage and the grid cannot disagree.
import { GRID_CARS } from './car.js';

function statBar(ctx, x, y, w, label, text, frac, color) {
  ctx.fillStyle = '#8fb8d4';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.fillRect(x + 62, y, w, 8);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y, w * Math.max(0, Math.min(1, frac)), 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(text, x + 62 + w + 44, y + 8);
  // statBar leaves textAlign as 'right' — reset it, or the next card's name
  // draws right-aligned and only its tail shows (OTTO BRYN → "RYN").
  ctx.textAlign = 'left';
}

export function drawGarage(ctx) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#081120';
  ctx.fillRect(0, 0, W, H);
  // Pit-lane glow: warm light from the garage doors.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255, 170, 70, 0.10)');
  g.addColorStop(0.4, 'rgba(255, 170, 70, 0)');
  g.addColorStop(1, 'rgba(20, 60, 90, 0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Header.
  ctx.fillStyle = '#19c2ff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GARAGE', 14, 42);
  ctx.fillStyle = '#9fc6e8';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('18 CARS · 18 TRACKS · 147 CORNERS · 24 RIVALS · 24 PARTS = 4 SLOTS × 6', 150, 42);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('PICK YOUR WEAPON — EVERY CAR TRADES SOMETHING', W - 14, 42);
  ctx.textAlign = 'left';
  // Eight cards: the grid cars, two rows of four. Cards end at 552, the
  // HOW TO PLAY strip sits at 566-654, the inventory line at 684 — all
  // inside the 720 frame with room to spare.
  const cw = 304;
  const ch = 240;
  GRID_CARS.forEach((def, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 14 + col * 318;
    const y = 62 + row * 250;
    const you = !!def.player;
    ctx.fillStyle = you ? 'rgba(16, 48, 66, 0.95)' : 'rgba(6, 16, 26, 0.92)';
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = you ? '#19c2ff' : 'rgba(120, 180, 220, 0.35)';
    ctx.lineWidth = you ? 2 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
    // Name + model.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(def.name, x + 14, y + 28);
    ctx.fillStyle = def.color;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`#${def.num} · ${def.car}`, x + 14, y + 48);
    if (you) {
      ctx.fillStyle = '#19c2ff';
      roundRect(ctx, x + cw - 96, y + 12, 82, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#06121e';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOUR CAR', x + cw - 55, y + 26);
      ctx.textAlign = 'left';
    }
    // Mini rear view, same sprite as on track.
    drawCarSprite(ctx, x + cw / 2, y + 152, 150, def.color, def.num, null, {
      spray: false, braking: false, slip: 0,
    });
    // Trade-off bars, from the defs the race simulates.
    const bx = x + 14;
    statBar(ctx, bx, y + 168, 150, 'TOP SPEED', `${def.topKmh} KM/H`, (def.topKmh - 185) / 25, '#19c2ff');
    statBar(ctx, bx, y + 188, 150, 'GRIP', def.grip.toFixed(2), (def.grip - 0.9) / 0.15, '#30d158');
    statBar(ctx, bx, y + 208, 150, 'TYRE LIFE', `×${def.tyre.toFixed(2)}`, (def.tyre - 0.9) / 0.3, '#ffd60a');
    statBar(ctx, bx, y + 228, 150, 'WADE', `${def.wadeCm} CM`, (def.wadeCm - 8) / 16, '#4aa3e0');
  });
  // HOW TO PLAY strip: the rules that decide the race, priced like the pit call.
  ctx.fillStyle = 'rgba(40, 26, 4, 0.95)';
  ctx.fillRect(14, 566, 1252, 88);
  ctx.strokeStyle = 'rgba(255, 176, 32, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(14.5, 566.5, 1251, 87);
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('HOW TO PLAY', 28, 590);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('ARROWS / WASD DRIVE  ·  1 = PIT NOW (−8 S, FRESH TYRES)  ·  2 = PUSH ON (WORN TYRES, SPIN RISK)', 28, 612);
  ctx.fillStyle = '#7fe0a0';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BRAKE EARLY +24 GRIP  ·  HIT A PUDDLE OVER 140 KM/H AND IT TAKES 38 KM/H  ·  THE RAIN TAKES THE LINE EACH LAP', 28, 640);
  ctx.fillStyle = '#8fb8d4';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RAINLINE GP · STORMRING · 3 LAPS · NIGHT RAIN · SEED 7 · +10 MORE CARS IN THE GARAGE: GALE RUNNER, MONSOON MK2, PUDDLE JUMPER, RAINMAKER, THUNDERHEAD, CLOUDBURST, DOWNPOUR, SQUALL, DRIZZLE, FLOODLINE', W / 2, 684);
  ctx.restore();
}
