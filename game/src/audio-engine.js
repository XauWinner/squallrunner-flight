// audio-engine.js — procedural sound: engine, wind, gate chime, deck klaxon.
// One job: every noise the game makes, synthesised with WebAudio so the entry
// ships no audio files. Starts on the first key press or click (browser rule),
// then the engine note tracks throttle and the wind tracks airspeed.

export function createAudioEngine() {
  let ctx = null, engineOsc = null, engineGain = null, windSource = null, windGain = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Wind: looped filtered noise, louder and brighter as speed builds.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();
  }

  function updateFlightSound(throttle, speed, flying) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(52 + throttle * 88, now, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, now, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed * 0.0011) : 0, now, 0.15);
  }

  function tone(freq, seconds, type, volume, delay = 0) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    ensureStarted,
    updateFlightSound,
    gateChime() { tone(880, 0.22, 'sine', 0.16); tone(1318, 0.34, 'sine', 0.14, 0.09); },
    thermalRise(chain = 1) {
      const lift = Math.min(chain, 5);
      tone(523 + lift * 60, 0.3, 'triangle', 0.07);
      tone(784 + lift * 80, 0.4, 'triangle', 0.06, 0.12);
    },
    buoyDrop() { tone(392, 0.18, 'sine', 0.1); tone(294, 0.3, 'sine', 0.08, 0.1); },
    rescueSaved() { [659, 880, 1174].forEach((f, i) => tone(f, 0.36, 'triangle', 0.14, i * 0.11)); },
    splashMiss() { tone(196, 0.4, 'sine', 0.1); tone(147, 0.5, 'sine', 0.08, 0.12); },
    touchdownThump() { tone(74, 0.32, 'sine', 0.3); tone(118, 0.2, 'triangle', 0.12, 0.03); },
    crashCrunch() { tone(58, 0.7, 'sawtooth', 0.22); tone(41, 0.9, 'square', 0.14, 0.05); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.13, i * 0.13)); },
    toggleMute() { muted = !muted; if (muted && ctx) { engineGain.gain.value = 0; windGain.gain.value = 0; } return muted; },
  };
}
