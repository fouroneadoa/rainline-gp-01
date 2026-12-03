// The physics of RAINLINE GP: speed, braking, grip, drift, aquaplaning and the
// autopilot that drives every car in the screenshots. One fixed step (1/60 s),
// no wall clock, no Math.random: the same seed always drives the same race.
//
// The rain is the twist and it has a visible price. Grip falls a lap at a time
// (lap 1: 98%, lap 2: 90%, lap 3: 80%) and the three standing-water puddles get
// deeper each lap. Hit a puddle over 140 km/h and the car aquaplanes: grip
// halves for 1.2 s and the speed drops 38 km/h in one gulp, with a spray burst
// the camera can see. Brake early and you keep the grip; brake late and the
// tyre pays for it in drift and wear.

import { sampleAt, nextCorner, TRACK_HALF_WIDTH } from './track.js';

export const STEP = 1 / 60;
const LAT_A = 26; // max lateral acceleration, m/s^2, at full dry grip
const BRAKE_DECEL = 14; // m/s^2
const THROTTLE_ACCEL = 9.5; // m/s^2
const AQUAPLANE_KMH = 140; // above this speed a puddle bites
const AQUAPLANE_DROP = 38 / 3.6; // m/s lost in one gulp: 38 km/h

// Rain grip by lap: the storm gets worse while the race runs.
export function gripForLap(lap) {
  if (lap <= 1) return 0.98;
  if (lap === 2) return 0.9;
  return 0.8;
}

// Rain intensity by lap, percent, for the HUD and the rain overlay.
export function rainForLap(lap) {
  if (lap <= 1) return 62;
  if (lap === 2) return 74;
  return 82;
}

// Corner speed limit at distance s, m/s, under current grip and tyre state.
export function cornerSpeedLimit(track, s, grip, tyre) {
  const sample = sampleAt(track, s);
  const tyreFactor = 0.88 + (0.12 * tyre) / 100;
  const curv = Math.max(sample.curv, 0.00012);
  return Math.sqrt((LAT_A * grip * tyreFactor) / curv);
}

// Look ahead and decide whether to brake: scan 220 m forward in 10 m steps; if
// the speed needed at any point ahead cannot be reached by braking from here,
// brake now. skill scales the corner speed the driver dares: 1.02 is a driver
// who brakes later and carries more speed through the bend. Returns
// { brake, targetKmh }.
export function brakeDecision(track, car, grip, skill = 1) {
  const v = car.v;
  let needBrake = false;
  let target = car.def.topKmh / 3.6;
  for (let d = 10; d <= 220; d += 10) {
    const limit = cornerSpeedLimit(track, car.s + d, grip, car.tyre) * skill;
    if (limit < target) target = limit;
    // Can we still slow from v to limit within d metres?
    if (v > limit && (v * v - limit * limit) / (2 * BRAKE_DECEL) >= d - 6) needBrake = true;
  }
  return { brake: needBrake, targetKmh: target * 3.6 };
}

// The racing line: inside of the corner, centre of the straight, and around the
// puddles when one is close ahead. Returns the lateral target in metres.
export function racingLineTarget(track, car, puddles, lap) {
  const ahead = sampleAt(track, car.s + 55);
  let target = 0;
  if (ahead.curv > 0.004) {
    // Inside of the bend: tangent turns left when curv is high and the track
    // bends left; use the sign of the turn from the tangent change.
    const a = sampleAt(track, car.s + 20);
    const b = sampleAt(track, car.s + 90);
    const cross = a.tx * b.ty - a.ty * b.tx;
    target = cross > 0 ? -3.5 : 3.5;
  }
  for (const p of puddles) {
    let d = p.s - car.s;
    if (d < 0) d += track.length;
    if (d < 70 && Math.abs(car.d - p.d) < 5.5) {
      target = p.d > 0 ? -5.5 : 5.5;
    }
  }
  return target;
}

// One autopilot decision for a car: throttle / brake / steer in [-1, 1].
// skill scales the corner speed the driver dares (1.00 = the limit, less = safer).
export function autopilot(track, car, grip, puddles, skill, dt) {
  const decision = brakeDecision(track, car, grip, skill);
  const line = racingLineTarget(track, car, puddles, car.lap);
  const dErr = line - car.d;
  let steer = Math.max(-1, Math.min(1, dErr * 0.35));
  // In a drift the driver counter-steers: unwind the wheel.
  if (car.drift) steer *= -0.4;
  const topMs = (car.def.topKmh / 3.6) * skill;
  const throttle = !decision.brake && car.v < topMs ? 1 : 0;
  return { throttle, brake: decision.brake ? 1 : 0, steer };
}

// Advance one car one step. input is { throttle, brake, steer }. env carries
// the track, grip, rain and puddle depths for this lap. Returns events the race
// logs: aquaplane hits, drifts, scrapes.
export function stepCar(track, car, input, env, dt) {
  const events = [];
  const grip = env.grip * (0.88 + (0.12 * car.tyre) / 100) * car.def.grip;
  const topMs = car.def.topKmh / 3.6;
  let accel = 0;
  if (input.throttle) accel += THROTTLE_ACCEL * (1 - car.v / (topMs * 1.15));
  if (input.brake) accel -= BRAKE_DECEL;
  accel -= 0.35 + car.v * 0.012; // rolling drag + aero drag
  // Aquaplaning: still sliding on the water, barely any grip or drive.
  if (car.aquaplane > 0) {
    car.aquaplane -= dt;
    accel = Math.min(accel, -2);
  }
  car.v = Math.max(0, car.v + accel * dt);
  // Lateral: steer moves the car across the track; speed sets how fast.
  const latRate = input.steer * (4 + Math.min(car.v, 40) * 0.14);
  car.d += latRate * dt;
  const edge = TRACK_HALF_WIDTH - 1.2;
  car.scrape = false;
  if (car.d > edge) { car.d = edge; car.scrape = true; }
  if (car.d < -edge) { car.d = -edge; car.scrape = true; }
  if (car.scrape && car.v > 20) {
    car.v -= 6 * dt;
    events.push('scrape');
  }
  // Drift: over the corner limit this driver dares while steering = the tail
  // steps out. The limit a driver dares is the physics limit times their
  // skill, so a faster driver can carry more speed without the car stepping
  // out — and a rubber-band boost actually closes a gap instead of burning
  // itself off in drift.
  const limit = cornerSpeedLimit(track, car.s, env.grip, car.tyre) * (env.skill || 1);
  car.drift = car.v > limit * 1.04 && Math.abs(input.steer) > 0.25 && car.v > 18;
  if (car.drift) {
    // Drift wear scales with the car's tyre-life rating: a higher rating is a
    // longer-lived tyre, so it wears slower (wear divides by the rating).
    car.tyre = Math.max(0, car.tyre - (2.4 * dt) / car.def.tyre);
    car.v -= 2.6 * dt;
    car.slip = Math.max(-0.5, Math.min(0.5, car.slip + input.steer * dt * 1.4));
    car.spray = 1;
    events.push('drift');
  } else {
    car.slip *= 0.9;
    car.spray = Math.max(0, car.spray - dt * 2);
  }
  // Base tyre wear + fuel burn: a full race costs most of a set of tyres.
  car.tyre = Math.max(0, car.tyre - 0.38 * dt);
  car.fuel = Math.max(0, car.fuel - 0.52 * dt);
  // Puddles: cross one over 140 km/h and it takes 38 km/h off you at once.
  for (const p of env.puddles) {
    const ds = Math.abs(car.s - p.s);
    const onPuddle = ds < p.widthM / 2 && Math.abs(car.d - p.d) < 4.5;
    if (onPuddle && car.v * 3.6 > AQUAPLANE_KMH && car.aquaplane <= 0) {
      car.aquaplane = 1.2;
      car.v = Math.max(12, car.v - AQUAPLANE_DROP);
      car.spray = 1;
      car.clean = false;
      events.push('aquaplane');
    }
  }
  car.s += car.v * dt;
  if (car.s >= track.length) car.s -= track.length;
  car.spinRisk = Math.round(
    Math.max(0, (100 - car.tyre) * 0.42 + (car.drift ? 12 : 0) + (car.aquaplane > 0 ? 18 : 0)),
  );
  return events;
}

// Rubber-band: a rival more than 2 s behind the player gains speed, one more
// than 2 s ahead loses it, so the field stays within ~2 s for the whole race.
export function rubberBandFactor(gapSeconds) {
  if (gapSeconds > 2) return 1.04; // behind the player: catch up
  if (gapSeconds < -2) return 0.96; // ahead of the player: ease off
  return 1.0;
}

// The leader band: a rival falling off the lead gets a bigger and bigger push
// the further back it sits, so the tail of the field never strings out.
export function leaderBandFactor(gapToLeaderSeconds) {
  if (gapToLeaderSeconds > 6) return 1.2;
  if (gapToLeaderSeconds > 4) return 1.14;
  if (gapToLeaderSeconds > 2) return 1.08;
  return 1.0;
}
