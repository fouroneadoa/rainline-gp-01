// The cars of RAINLINE GP: the 8 cars on the STORMRING grid, plus the full
// 18-car garage the cover counts. Each car is a different silhouette and colour
// on track and a different trade-off on paper: top speed, grip, tyre life, wade.

// The 8 cars that race. Skill 1.00 is the limit; the player sits at 1.035 —
// the driver who brakes latest and carries 3.5% more speed through the bends —
// so the race is a comeback from the back of the grid against MARA VOSS.
export const GRID_CARS = [
  { name: 'YOU', car: 'STORMCELL 7', num: 7, color: '#19c2ff', skill: 1.035, topKmh: 205, grip: 1.0, tyre: 1.0, wadeCm: 14, player: true },
  { name: 'MARA VOSS', car: 'VOSS VIPER', num: 11, color: '#ff3b30', skill: 1.0, topKmh: 207, grip: 1.0, tyre: 0.98, wadeCm: 12, player: false },
  { name: 'DARIO KENT', car: 'KENT COMET', num: 23, color: '#ff9500', skill: 0.99, topKmh: 203, grip: 0.99, tyre: 1.02, wadeCm: 13, player: false },
  { name: 'LENA FALK', car: 'FALK FOX', num: 4, color: '#ffd60a', skill: 0.985, topKmh: 201, grip: 0.98, tyre: 1.05, wadeCm: 15, player: false },
  { name: 'OTTO BRYN', car: 'BRYN BOLT', num: 31, color: '#30d158', skill: 0.98, topKmh: 199, grip: 0.97, tyre: 1.0, wadeCm: 11, player: false },
  { name: 'SANA ITO', car: 'ITO ION', num: 17, color: '#ff375f', skill: 0.978, topKmh: 198, grip: 0.97, tyre: 1.08, wadeCm: 16, player: false },
  { name: 'KASPER DUNE', car: 'DUNE DART', num: 9, color: '#bf5af2', skill: 0.975, topKmh: 196, grip: 0.96, tyre: 1.03, wadeCm: 10, player: false },
  { name: 'IVY SOLEN', car: 'SOLEN SPARROW', num: 5, color: '#f5f5f0', skill: 0.972, topKmh: 194, grip: 0.95, tyre: 1.1, wadeCm: 17, player: false },
];

// The 18-car garage (the 8 grid cars + 10 more). Counted by the cover line.
export const GARAGE_CARS = [
  ...GRID_CARS.map((c) => ({ name: c.car, topKmh: c.topKmh, grip: c.grip, tyre: c.tyre, wadeCm: c.wadeCm })),
  { name: 'GALE RUNNER', topKmh: 200, grip: 0.97, tyre: 1.04, wadeCm: 13 },
  { name: 'MONSOON MK2', topKmh: 202, grip: 0.99, tyre: 0.99, wadeCm: 15 },
  { name: 'PUDDLE JUMPER', topKmh: 190, grip: 0.94, tyre: 1.12, wadeCm: 22 },
  { name: 'RAINMAKER', topKmh: 204, grip: 1.0, tyre: 0.96, wadeCm: 12 },
  { name: 'THUNDERHEAD', topKmh: 206, grip: 1.01, tyre: 0.94, wadeCm: 11 },
  { name: 'CLOUDBURST', topKmh: 197, grip: 0.96, tyre: 1.06, wadeCm: 18 },
  { name: 'DOWNPOUR', topKmh: 193, grip: 0.95, tyre: 1.09, wadeCm: 19 },
  { name: 'SQUALL', topKmh: 199, grip: 0.97, tyre: 1.01, wadeCm: 14 },
  { name: 'DRIZZLE', topKmh: 188, grip: 0.93, tyre: 1.15, wadeCm: 21 },
  { name: 'FLOODLINE', topKmh: 195, grip: 0.96, tyre: 1.07, wadeCm: 20 },
];

// One live car on track. s is distance along the loop, d is metres off the
// centreline (negative = left), v is m/s. Everything else is race state.
export function makeCar(def, gridSlot) {
  return {
    def,
    num: def.num,
    color: def.color,
    s: -8 - Math.floor(gridSlot / 2) * 9,
    d: gridSlot % 2 === 0 ? -3 : 3,
    v: 0,
    slip: 0,
    drift: false,
    scrape: false,
    aquaplane: 0,
    spray: 0,
    tyre: 100,
    fuel: 100,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    progress: 0,
    finished: false,
    finishTime: 0,
    pitDone: false,
    spinRisk: 0,
    lastBrakeM: 0,
    lastExitKmh: 0,
    lastCorner: '',
    clean: true,
  };
}

// Gear from speed: six gears, roughly 0-35-65-100-135-170-205 km/h.
export function gearFor(kmh) {
  if (kmh < 35) return 1;
  if (kmh < 65) return 2;
  if (kmh < 100) return 3;
  if (kmh < 135) return 4;
  if (kmh < 170) return 5;
  return 6;
}
