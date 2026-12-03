// The tracks of RAINLINE GP: the STORMRING circuit the race runs on, plus the
// full 18-track almanac the cover's inventory line counts from. Every corner on
// STORMRING is named, and the almanac corner counts add up to 147 by hand:
// 8+11+12+10+9+8+5+6+5+4+7+9+12+20+3+7+5+6 = 147.

// Control points of the STORMRING centreline, in metres. The loop runs clockwise:
// a fast top straight, a right-hand kink, a hairpin bulge on the east side, then a
// technical infield that drops back to the start line.
export const CONTROL_POINTS = [
  [0, -336], [304, -304], [496, -112], [448, 144], [560, 304],
  [304, 336], [96, 240], [-64, 336], [-336, 240], [-416, -48], [-256, -288],
];

export const TRACK_HALF_WIDTH = 9; // metres, asphalt edge to edge is 18 m
export const CORNER_NAMES = [
  'T1 DELTA HAIRPIN', 'T2 MONSOON S', 'T3 PUDDLE DROP', 'T4 LIGHTNING KINK',
  'T5 TYRE WALL', 'T6 FLOODGATE', 'T7 SPRAY STRAIGHT', 'T8 LAST CHANCE',
];

// The 18-track almanac. Corner counts verified by hand: 8+11=19, +12=31, +10=41,
// +9=50, +8=58, +5=63, +6=69, +5=74, +4=78, +7=85, +9=94, +12=106, +20=126,
// +3=129, +7=136, +5=141, +6=147.
export const ALMANAC_TRACKS = [
  { name: 'STORMRING', corners: 8, lengthKm: 2.7, rain: 'HEAVY' },
  { name: 'HALFMOON', corners: 11, lengthKm: 3.1, rain: 'HEAVY' },
  { name: 'DELTA HOOK', corners: 12, lengthKm: 3.4, rain: 'MEDIUM' },
  { name: 'SPIRAL', corners: 10, lengthKm: 2.9, rain: 'MEDIUM' },
  { name: 'EIGHT', corners: 9, lengthKm: 2.6, rain: 'LIGHT' },
  { name: 'BAR', corners: 8, lengthKm: 2.4, rain: 'HEAVY' },
  { name: 'BEAN', corners: 5, lengthKm: 1.8, rain: 'LIGHT' },
  { name: 'SLIP', corners: 6, lengthKm: 2.0, rain: 'MEDIUM' },
  { name: 'WINDLASS', corners: 5, lengthKm: 1.9, rain: 'HEAVY' },
  { name: 'PEANUT', corners: 4, lengthKm: 1.5, rain: 'LIGHT' },
  { name: 'KEYHOLE', corners: 7, lengthKm: 2.2, rain: 'MEDIUM' },
  { name: 'COMB', corners: 9, lengthKm: 2.8, rain: 'HEAVY' },
  { name: 'VIPER', corners: 12, lengthKm: 3.6, rain: 'MEDIUM' },
  { name: 'MONSOON MILE', corners: 20, lengthKm: 5.2, rain: 'HEAVY' },
  { name: 'GALE LOOP', corners: 3, lengthKm: 1.2, rain: 'LIGHT' },
  { name: 'TIDE TURN', corners: 7, lengthKm: 2.3, rain: 'MEDIUM' },
  { name: 'CINDER', corners: 5, lengthKm: 1.7, rain: 'LIGHT' },
  { name: 'FOG BANK', corners: 6, lengthKm: 2.1, rain: 'HEAVY' },
];

export function almanacCornerTotal() {
  return ALMANAC_TRACKS.reduce((sum, t) => sum + t.corners, 0);
}

// Catmull-Rom interpolation of one segment, t in [0, 1].
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed loop into evenly spaced points with tangents, curvature and
// cumulative distance, then name the eight sharpest bends as the corners.
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  const SUB = 80;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SUB; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / SUB));
  }
  // Cumulative distance along the raw polyline.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    samples.push({ x: a[0], y: a[1], s: total, tx: 0, ty: 0, curv: 0 });
    total += seg;
  }
  const length = total;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
  }
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const angA = Math.atan2(a.ty, a.tx);
    const angB = Math.atan2(b.ty, b.tx);
    let dAng = angB - angA;
    while (dAng > Math.PI) dAng -= 2 * Math.PI;
    while (dAng < -Math.PI) dAng += 2 * Math.PI;
    const ds = 2 * (length / samples.length);
    samples[i].curv = Math.abs(dAng) / ds;
  }
  // Corners: local curvature peaks, at least 160 m apart, sharpest eight first.
  const peaks = [];
  for (let i = 0; i < samples.length; i += 1) {
    const c = samples[i].curv;
    const prev = samples[(i - 1 + samples.length) % samples.length].curv;
    const next = samples[(i + 1) % samples.length].curv;
    if (c > 0.0045 && c >= prev && c >= next) peaks.push({ index: i, s: samples[i].s, curv: c });
  }
  peaks.sort((a, b) => b.curv - a.curv);
  const picked = [];
  for (const p of peaks) {
    if (picked.length >= 8) break;
    const clash = picked.some((q) => {
      const d = Math.abs(p.s - q.s);
      return Math.min(d, length - d) < 160;
    });
    if (!clash) picked.push(p);
  }
  picked.sort((a, b) => a.s - b.s);
  const corners = picked.map((p, i) => ({
    name: CORNER_NAMES[i],
    s: p.s,
    curv: p.curv,
    // Corner speed at full dry grip, m/s: v = sqrt(latA / curv).
    exitKmh: Math.round(Math.sqrt(26 / Math.max(p.curv, 0.0001)) * 3.6),
    // Braking distance from 205 km/h (57 m/s) down to corner speed at 14 m/s^2.
    brakeM: Math.max(20, Math.round((57 * 57 - (Math.sqrt(26 / Math.max(p.curv, 0.0001))) ** 2) / 28)),
  }));
  // Standing-water puddles: fixed spots whose depth grows a lap at a time.
  const puddles = [
    { s: length * 0.31, d: -3, widthM: 22, depthCm: 6 },
    { s: length * 0.57, d: 2, widthM: 18, depthCm: 9 },
    { s: length * 0.83, d: -1, widthM: 26, depthCm: 12 },
  ];
  return { samples, length, corners, puddles };
}

// Sample lookup: position, tangent and curvature at distance s along the loop.
export function sampleAt(track, s) {
  const len = track.length;
  let wrapped = s % len;
  if (wrapped < 0) wrapped += len;
  const step = len / track.samples.length;
  const f = wrapped / step;
  const i0 = Math.floor(f) % track.samples.length;
  const i1 = (i0 + 1) % track.samples.length;
  const t = f - Math.floor(f);
  const a = track.samples[i0];
  const b = track.samples[i1];
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx + (b.tx - a.tx) * t,
    ty: a.ty + (b.ty - a.ty) * t,
    curv: a.curv + (b.curv - a.curv) * t,
    s: wrapped,
  };
}

// The next named corner ahead of distance s, with the gap to its entry.
export function nextCorner(track, s) {
  let best = null;
  for (const c of track.corners) {
    let d = c.s - (s % track.length);
    if (d < 0) d += track.length;
    if (best === null || d < best.distM) best = { corner: c, distM: d };
  }
  return best;
}
