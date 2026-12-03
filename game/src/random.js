// Seeded random numbers for RAINLINE GP: every run with the same seed plays the
// same race, so screenshots and grading replays are byte-stable. No Math.random
// anywhere in the game: all chance flows through mulberry32 instances made here.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small deterministic shuffle driven by a seeded rng, used for grid jitter and
// the shuffled top-10 lap board. Fisher-Yates with the passed rng only.
export function seededShuffle(rng, array) {
  const out = array.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
