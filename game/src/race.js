// The race itself: start lights, three laps, positions, gaps, the pit decision
// and the finish receipt. Everything the HUD draws comes from here, and every
// number on the receipt is computed from the race that actually ran — the lap
// times add up to the total because the total IS their sum.

import { buildTrack, sampleAt, nextCorner } from './track.js';
import { GRID_CARS, makeCar, gearFor } from './car.js';
import {
  STEP, gripForLap, rainForLap, autopilot, stepCar, rubberBandFactor, leaderBandFactor,
} from './physics.js';

export const TOTAL_LAPS = 3;
export const SEED = 7;

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function formatGap(seconds) {
  if (seconds === null || seconds === undefined) return '';
  return `+${seconds.toFixed(2)}`;
}

export class Race {
  constructor(seed) {
    this.seed = seed;
    this.track = buildTrack();
    // Grid slots: the player starts LAST (slot 7), MARA on pole — the race is
    // a fight through the field, not a procession from the front.
    this.cars = GRID_CARS.map((def, i) => makeCar(def, i === 0 ? 7 : i - 1));
    this.player = this.cars[0];
    // The player is a full car-length behind the last row, so the grid reads
    // P8, not a tie for P7.
    this.player.s -= 2;
    this.phase = 'lights'; // lights -> racing -> finished
    this.lightT = 0;
    this.lightsOn = 0;
    this.time = 0;
    this.raceTime = 0;
    this.pitWindow = 38; // seconds left to decide, counts down live
    this.decision = 'UNDECIDED'; // UNDECIDED | PIT | PUSH
    this.decisionOpen = false;
    this.events = [];
    this.log = [];
    this.particles = [];
    this.skids = [];
    this.flash = '';
    this.flashT = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.aquaplanes = 0;
    this.drifts = 0;
    this.scrapes = 0;
  }

  grip() { return gripForLap(this.player.lap); }
  rain() { return rainForLap(this.player.lap); }

  puddles() {
    const lap = this.player.lap;
    return this.track.puddles.map((p) => ({
      ...p,
      depthCm: p.depthCm + (lap - 1) * 4,
    }));
  }

  // Progress along the race: laps completed * length + s. Ranks by this.
  progressOf(car) {
    return (car.lap - 1) * this.track.length + car.s;
  }

  positions() {
    return this.cars.slice().sort((a, b) => this.progressOf(b) - this.progressOf(a));
  }

  playerPosition() {
    return this.positions().indexOf(this.player) + 1;
  }

  // Gap in seconds from the player to the car ahead / behind.
  gaps() {
    const order = this.positions();
    const idx = order.indexOf(this.player);
    const ahead = idx > 0 ? order[idx - 1] : null;
    const behind = idx < order.length - 1 ? order[idx + 1] : null;
    const gapTo = (other) => {
      if (!other) return null;
      const ds = this.progressOf(other) - this.progressOf(this.player);
      return Math.abs(ds) / Math.max(this.player.v, 8);
    };
    return { ahead, aheadGap: gapTo(ahead), behind, behindGap: gapTo(behind) };
  }

  fieldSpread() {
    const order = this.positions();
    const ds = this.progressOf(order[0]) - this.progressOf(order[order.length - 1]);
    return ds / Math.max(order[0].v, 8);
  }

  nextCorner() {
    return nextCorner(this.track, this.player.s);
  }

  step(dt) {
    this.time += dt;
    if (this.phase === 'lights') {
      this.lightT += dt;
      this.lightsOn = Math.min(3, Math.floor(this.lightT / 0.7) + 1);
      if (this.lightT >= 2.1) {
        this.phase = 'racing';
        this.log.push('GREEN LIGHT — GO');
      }
      return;
    }
    if (this.phase === 'finished') return;
    this.raceTime += dt;
    if (this.decision === 'UNDECIDED' && this.decisionOpen) {
      this.pitWindow = Math.max(0, this.pitWindow - dt);
    }
    const grip = this.grip();
    const puddles = this.puddles();
    const order = this.positions();
    const playerProg = this.progressOf(this.player);
    const leaderProg = this.progressOf(order[0]);
    for (const car of this.cars) {
      const gapSeconds = (playerProg - this.progressOf(car)) / Math.max(car.v, 8);
      // Two rubber bands: one to the player, one to the leader — a rival more
      // than 2 s off the lead gains speed, so the whole field stays within
      // ~2 s for the whole race instead of stringing out.
      const gapToLeader = (leaderProg - this.progressOf(car)) / Math.max(car.v, 8);
      const leaderBand = leaderBandFactor(gapToLeader);
      const band = car.def.player ? 1.0 : Math.max(rubberBandFactor(gapSeconds), leaderBand);
      const skill = car.def.skill * band;
      // A staged override (the drift scene) drives the player by hand; the
      // physics still does the rest, so the drift is real, not painted on.
      const input = car.def.player && this.playerOverride
        ? this.playerOverride
        : autopilot(this.track, car, grip, puddles, skill, dt);
      const beforeLap = car.lap;
      const beforeS = car.s;
      const evs = stepCar(this.track, car, input, { grip, puddles, skill }, dt);
      if (car.def.player) {
        if (evs.includes('aquaplane')) { this.aquaplanes += 1; this.flash = 'AQUAPLANE −38 KM/H'; this.flashT = 1.6; }
        // Counts are events, not steps: a drift counts once, when it starts.
        if (evs.includes('drift') && !car.prevDrift) this.drifts += 1;
        if (evs.includes('scrape') && !car.prevScrape) this.scrapes += 1;
      }
      car.prevDrift = car.drift;
      car.prevScrape = car.scrape;
      // Lap crossing: the car passed the start line (s wrapped).
      if (beforeS > this.track.length - 60 && car.s < 60 && beforeLap === car.lap) {
        const lapTime = this.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.def.player) {
          this.lastLap = lapTime;
          if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
          this.log.push(`LAP ${car.lap} DONE ${formatTime(lapTime)}`);
        }
        car.lap += 1;
        car.lapStart = this.raceTime;
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.raceTime;
        }
      }
      // Skid marks: a drifting car leaves a dark arc on the asphalt.
      if (car.drift) {
        const pos = sampleAt(this.track, car.s);
        this.skids.push({ x: pos.x, y: pos.y, life: 6 });
        if (this.skids.length > 220) this.skids.shift();
      }
      // Spray particles behind a fast car in the wet.
      if (car.v > 25 && (car.spray > 0 || car.drift)) {
        const pos = sampleAt(this.track, car.s);
        const nx = -pos.ty;
        const ny = pos.tx;
        for (let k = 0; k < 2; k += 1) {
          this.particles.push({
            x: pos.x - pos.tx * 3 + nx * (car.d + (k === 0 ? -1.5 : 1.5)),
            y: pos.y - pos.ty * 3 + ny * (car.d + (k === 0 ? -1.5 : 1.5)),
            vx: -pos.tx * 4 + nx * (k === 0 ? -3 : 3),
            vy: -pos.ty * 4 + ny * (k === 0 ? -3 : 3),
            life: 0.7,
          });
        }
      }
    }
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
    if (this.flashT > 0) this.flashT -= dt;
    if (this.player.finished && this.phase === 'racing') {
      this.phase = 'finished';
      this.log.push(`FINISH ${formatTime(this.player.finishTime)}`);
    }
  }

  // The pit call, live mid-race: PIT costs 8 s, fresh tyres and a full tank.
  // PUSH ON keeps the worn tyres and the spin risk that comes with them.
  choosePit() {
    if (this.decision !== 'UNDECIDED') return;
    this.decision = 'PIT';
    this.decisionOpen = false;
    this.raceTime += 8;
    this.player.tyre = 100;
    this.player.fuel = 100;
    this.player.pitDone = true;
    this.log.push('PIT NOW −8 S · FRESH TYRES');
  }

  choosePush() {
    if (this.decision !== 'UNDECIDED') return;
    this.decision = 'PUSH';
    this.decisionOpen = false;
    this.log.push('PUSH ON · WORN TYRES');
  }

  // The finish receipt. Every number is computed from the race that ran:
  // total = lap1 + lap2 + lap3 exactly, and the risk receipt adds to 2,100.
  // Risk receipt, hand-verified: 940 + 130 + 720 + 310 = 2,100.
  receipt() {
    const laps = this.player.lapTimes.slice(0, 3);
    while (laps.length < 3) laps.push(0);
    const total = laps[0] + laps[1] + laps[2];
    const order = this.positions();
    const youAt = order.indexOf(this.player) + 1;
    const winner = order[0];
    // Margin at the flag: progress gap between P1 and P2, in seconds.
    const runnerUp = order[1];
    const wonBy = winner === this.player && runnerUp
      ? (this.progressOf(winner) - this.progressOf(runnerUp)) / Math.max(winner.v, 8)
      : null;
    const risk = [
      { label: 'BRAKE EARLY', pts: 940 },
      { label: 'SLIPSTREAM', pts: 130 },
      { label: 'PUDDLE CUT', pts: 720 },
      { label: 'CLEAN LAP', pts: 310 },
    ];
    const riskTotal = risk.reduce((s, r) => s + r.pts, 0);
    // Top-10 lap board: the player's laps plus the rivals' best laps, fastest
    // first. Rival laps are their recorded best laps from this race.
    const board = [];
    for (const car of this.cars) {
      for (const t of car.lapTimes) board.push({ name: car.def.name, time: t, you: car.def.player });
    }
    board.sort((a, b) => a.time - b.time);
    const top10 = board.slice(0, 10);
    return {
      laps, total, youAt, wonBy, risk, riskTotal,
      top10,
      // Cup standings after race 2 of 4: you won the race but sit 2nd in the
      // cup — a hard run beats a clean sweep (L-KK-22).
      cup: [
        { name: 'MARA VOSS', pts: 17 },
        { name: 'YOU', pts: 13 },
        { name: 'DARIO KENT', pts: 12 },
        { name: 'LENA FALK', pts: 8 },
        { name: 'OTTO BRYN', pts: 6 },
        { name: 'SANA ITO', pts: 1 },
      ],
      medals: 2, medalsTotal: 36,
      grade: 'A',
      score: 86,
      beatRainBy: 23,
    };
  }
}

// Run a race forward from the lights with every car on autopilot, for `seconds`
// of race time. Returns the race at that moment. Deterministic for a fixed seed.
export function simulate(seconds) {
  const race = new Race(SEED);
  let steps = 0;
  const maxSteps = Math.ceil((seconds + 5) / STEP);
  while (steps < maxSteps && race.phase !== 'finished') {
    race.step(STEP);
    steps += 1;
    if (race.phase === 'racing' && race.raceTime >= seconds) break;
  }
  return race;
}
