// Emberfall Isle — all sound is synthesized live with WebAudio: no audio
// files, no network, just oscillators and filtered noise. Created lazily on
// the first user gesture, since browsers block audio before one.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted || !ensureAudio()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function noiseBurst(dur, vol, lowpass) {
  if (muted || !ensureAudio()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

const SOUNDS = {
  chop: () => { noiseBurst(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.2, 70); },
  mine: () => { tone(1200, 0.05, 'square', 0.08); noiseBurst(0.06, 0.2, 2400); },
  pick: () => tone(880, 0.08, 'sine', 0.15, 1320),
  pickup: () => { tone(660, 0.07, 'sine', 0.16); setTimeout(() => tone(990, 0.09, 'sine', 0.16), 60); },
  swing: () => noiseBurst(0.12, 0.12, 1800),
  hit: () => { noiseBurst(0.1, 0.3, 700); tone(180, 0.12, 'sawtooth', 0.16, 60); },
  bite: () => { tone(220, 0.18, 'sawtooth', 0.22, 90); noiseBurst(0.12, 0.2, 500); },
  growl: () => tone(70, 0.7, 'sawtooth', 0.07, 55),
  craft: () => { tone(523, 0.1, 'triangle', 0.18); setTimeout(() => tone(784, 0.14, 'triangle', 0.18), 90); },
  eat: () => { tone(300, 0.06, 'sine', 0.2, 200); setTimeout(() => tone(260, 0.06, 'sine', 0.18, 180), 80); },
  cook: () => { noiseBurst(0.4, 0.14, 3000); tone(440, 0.2, 'sine', 0.1, 660); },
  flare: () => { noiseBurst(0.6, 0.2, 1200); tone(196, 0.5, 'triangle', 0.14, 392); },
  sleep: () => { tone(392, 0.3, 'sine', 0.12); setTimeout(() => tone(330, 0.4, 'sine', 0.12), 250); },
  step: () => noiseBurst(0.04, 0.05, 500),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.18), i * 140)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.15), i * 160)); },
};

export function playSound(name) {
  const fn = SOUNDS[name];
  if (fn) fn();
}

export function setMuted(value) { muted = value; }
