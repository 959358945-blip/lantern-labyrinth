// audio.js — every sound is synthesised with WebAudio: soft footsteps,
// a firefly chime, the key's clink, a wisp's cold sigh, the gate opening.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

/** One enveloped oscillator note. */
function note(freq, seconds, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sounds = {
  step: () => note(190 + Math.random() * 40, 0.07, 'triangle', 0.025),
  bump: () => note(110, 0.1, 'sine', 0.06, 70),
  firefly: () => { note(1180, 0.22, 'sine', 0.09); note(1770, 0.3, 'sine', 0.06, null, 0.07); },
  key: () => { note(880, 0.12, 'square', 0.04); note(1318, 0.2, 'square', 0.035, null, 0.09); },
  unlock: () => { note(523, 0.16, 'triangle', 0.1); note(784, 0.24, 'triangle', 0.1, null, 0.12); },
  thorn: () => note(320, 0.18, 'sawtooth', 0.05, 140),
  wisp: () => note(620, 0.5, 'sine', 0.07, 180),
  flare: () => note(440, 0.55, 'triangle', 0.08, 1320),
  hint: () => { note(660, 0.14, 'sine', 0.07); note(990, 0.2, 'sine', 0.06, null, 0.1); },
  deadEnd: () => note(233, 0.22, 'triangle', 0.05, 196),
  win: () => [523, 659, 784, 1046].forEach((f, i) => note(f, 0.42, 'triangle', 0.1, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => note(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
};
