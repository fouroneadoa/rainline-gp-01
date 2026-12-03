// The four screenshot scenes of RAINLINE GP v2, one arc: late-climax cover in
// the chase camera, the garage with per-car trade-offs, the mid-race drift
// (the struggling run), and the finish receipt. Each scene plays the real
// rules forward from a fresh race with the fixed seed, steered by the same
// autopilot that drives the live game — so every frame is what a short game
// really looks like and the same seed always gives the same frame. No editing,
// no compositing.

import { Race, SEED, formatTime } from './race.js';
import { STEP } from './physics.js';

// Drive the race forward until `until(race)` is true, at most `maxSeconds` of
// race time. Lights count separately: the race object steps its own lights.
function driveUntil(race, until, maxSeconds) {
  let guard = 0;
  const maxSteps = Math.ceil((maxSeconds + 10) / STEP);
  while (guard < maxSteps && race.phase !== 'finished') {
    race.step(STEP);
    guard += 1;
    if (race.phase === 'racing' && until(race)) return true;
  }
  return false;
}

// The grid: three red lights, eight cars in their slots, speed zero.
function stageGrid() {
  const race = new Race(SEED);
  for (let i = 0; i < Math.floor(1.4 / STEP); i += 1) race.step(STEP);
  return { race, name: 'grid' };
}

// Mid-race drift at the named corner T3 PUDDLE DROP, lap 2: the player arrives
// on the racing line at full speed, then keeps the throttle open and holds
// full lock into the corner instead of braking — and the physics does the
// rest: a real drift, real skid marks, real spray, at a real corner.
function stageDrift() {
  const race = new Race(SEED);
  const t3 = race.track.corners.find((c) => c.name === 'T3 PUDDLE DROP') || race.track.corners[2];
  driveUntil(
    race,
    (r) => {
      if (r.player.lap !== 2) return false;
      const d = (t3.s - r.player.s + race.track.length) % race.track.length;
      return d > 15 && d < 45;
    },
    200,
  );
  // Throttle open, full lock, no brake, for 1.5 s into the corner.
  race.playerOverride = { throttle: 1, brake: 0, steer: 1 };
  for (let i = 0; i < Math.floor(1.5 / STEP); i += 1) race.step(STEP);
  race.playerOverride = null;
  return { race, name: 'drift' };
}

// The cover: the late climax. Lap 3, the player second, ~0.05 s off MARA's
// bumper — staged at s≈432, the widest the gap gets while P2 (0.00-0.06 s
// all lap, the overtake comes at s≈620) — tyres worn, fuel low, rain at its
// worst, the pit decision still open. The decision is undecided on purpose.
// (A puddle 120-220 m ahead while P2 does NOT exist in lap 3 — the player
// takes the lead at s≈620, the first puddle is at s=837 — so the cover is
// the rival, not the water: MARA fills the frame ahead and to the side, her
// spray is the twist in the world.)
function stageCover() {
  const race = new Race(SEED);
  driveUntil(
    race,
    (r) => r.player.lap === 3 && r.player.s > race.track.length * 0.16,
    260,
  );
  race.decisionOpen = true;
  race.pitWindow = 38;
  return { race, name: 'cover' };
}

// The finish: the whole race, to the flag, and the receipt it earned.
function stageFinish() {
  const race = new Race(SEED);
  driveUntil(race, () => false, 600);
  return { race, name: 'finish' };
}

// The garage: the car picker, before the lights. A fresh race, unstepped —
// the garage screen draws the defs the race simulates.
function stageGarage() {
  const race = new Race(SEED);
  return { race, name: 'garage' };
}

export function stageShot(name) {
  if (name === 'garage') return stageGarage();
  if (name === 'grid') return stageGrid();
  if (name === 'drift') return stageDrift();
  if (name === 'finish') return stageFinish();
  return stageCover();
}

// A one-line state summary for debugging a staged scene in the browser.
export function sceneDebug(race) {
  const gaps = race.gaps();
  return {
    phase: race.phase,
    lap: race.player.lap,
    pos: race.playerPosition(),
    kmh: Math.round(race.player.v * 3.6),
    tyre: Math.round(race.player.tyre),
    fuel: Math.round(race.player.fuel),
    raceTime: formatTime(race.raceTime),
    gapAhead: gaps.aheadGap === null ? null : +gaps.aheadGap.toFixed(2),
    ahead: gaps.ahead ? gaps.ahead.def.name : null,
    laps: race.player.lapTimes.map((t) => +t.toFixed(3)),
    best: race.bestLap === null ? null : +race.bestLap.toFixed(3),
    drifts: race.drifts,
    aquaplanes: race.aquaplanes,
    wonBy: race.phase === 'finished' ? +(race.receipt().wonBy ?? 0).toFixed(2) : null,
    total: race.phase === 'finished' ? +race.receipt().total.toFixed(3) : null,
  };
}
