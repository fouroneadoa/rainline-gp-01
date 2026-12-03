// Synthesised sound for RAINLINE GP: a WebAudio engine hum that follows speed
// and a rain wash made from filtered noise. No audio files, no network — the
// whole soundscape is built from oscillators at runtime. Silent until the first
// key press, and silent in screenshot mode.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let rainGain = null;
let muted = false;

export function startAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    // Rain: white noise through a lowpass, looped from a generated buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1400;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    noise.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ctx.destination);
    noise.start();
  } catch {
    ctx = null;
  }
}

// Called every frame with the live race state: engine pitch follows speed,
// rain volume follows the storm.
export function updateAudio(kmh, rainPercent, racing) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineGain.gain.setTargetAtTime(racing ? 0.05 : 0.0, t, 0.1);
  engineOsc.frequency.setTargetAtTime(55 + kmh * 1.1, t, 0.08);
  rainGain.gain.setTargetAtTime(0.02 + (rainPercent / 100) * 0.05, t, 0.2);
}

export function toggleMute() {
  muted = !muted;
  if (ctx) {
    const t = ctx.currentTime;
    if (engineGain) engineGain.gain.setTargetAtTime(muted ? 0 : 0.05, t, 0.05);
    if (rainGain) rainGain.gain.setTargetAtTime(muted ? 0 : 0.04, t, 0.05);
  }
  return muted;
}
