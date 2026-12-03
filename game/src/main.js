// RAINLINE GP: the entry point. In shot mode (?shot=cover|grid|drift|finish)
// the game stages one deterministic scene and draws it once, so a screenshot
// is a fixed frame of the real game. In live mode it runs the race at 60 Hz
// with keyboard input, sound and the pit decision on keys 1 and 2.

import { Race } from './race.js';
import { STEP } from './physics.js';
import { drawWorld, drawGarage } from './render3d.js';
import { drawHUD } from './hud.js';
import { attachInput, readDrivingInput, pressedOnce } from './input.js';
import { startAudio, updateAudio, toggleMute } from './audio.js';
import { stageShot, sceneDebug } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const debug = params.get('debug') === '1';

let frame = 0;

function render(race, scene) {
  if (scene.name === 'garage') {
    drawGarage(ctx, race);
    return;
  }
  drawWorld(ctx, race, frame, scene.name === 'cover' ? { rivalLat: 2.0 } : null);
  drawHUD(ctx, race, scene);
}

if (shotName) {
  // Screenshot mode: one staged scene, one frame, no clock, no input.
  const scene = stageShot(shotName);
  render(scene.race, scene);
  if (debug) {
    const info = sceneDebug(scene.race);
    document.title = `DEBUG ${JSON.stringify(info)}`;
    const pre = document.getElementById('debug');
    if (pre) pre.textContent = JSON.stringify(info, null, 2);
  }
} else {
  // Live mode: the race, driven by the player.
  const race = new Race(7);
  attachInput();
  let last = performance.now();
  let acc = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    if (pressedOnce('1')) race.choosePit();
    if (pressedOnce('2')) race.choosePush();
    if (pressedOnce('r')) window.location.reload();
    if (pressedOnce('m')) toggleMute();
    if (pressedOnce(' ')) startAudio();
    while (acc >= STEP) {
      // Live driving: the player's keys are the input, zeros when idle — the
      // car coasts, it never drives itself.
      if (race.phase === 'racing') race.playerOverride = readDrivingInput();
      race.step(STEP);
      acc -= STEP;
    }
    race.playerOverride = null;
    frame = Math.floor(now / 33);
    render(race, { name: race.phase === 'finished' ? 'finish' : 'play' });
    if (race.phase === 'racing' || race.phase === 'lights') {
      startAudio();
      updateAudio(race.player.v * 3.6, race.rain(), race.phase === 'racing');
    }
    const status = document.getElementById('status');
    if (status && frame % 30 === 0) {
      status.textContent = `Lap ${race.player.lap} of 3, position ${race.playerPosition()} of 8, ${Math.round(race.player.v * 3.6)} kilometres per hour.`;
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
