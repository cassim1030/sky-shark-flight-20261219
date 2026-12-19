// audio.js — synthesized WebAudio effects, no audio files.
// Engine hum tracks throttle; rings chime up the combo scale.

let ctx = null;
let engine = null;
let muted = false;
let pauseMuted = false; // pause menu silences everything until resume

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 72;
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    engine = { osc, gain };
  } catch { ctx = null; }
}

export function setEngine(on, speed) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.gain.gain.setTargetAtTime(on && !muted && !pauseMuted ? 0.028 : 0, t, 0.12);
  engine.osc.frequency.setTargetAtTime(58 + speed * 0.24, t, 0.1);
}

function tone(freq, dur, type = 'square', vol = 0.06, slide = 0) {
  if (!ctx || muted || pauseMuted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function sfx(name, combo = 1) {
  if (!ctx) return;
  if (name === 'ring') {
    const base = 660 * Math.pow(1.059, Math.min(combo, 12));
    tone(base, 0.16, 'square', 0.055);
    tone(base * 1.5, 0.22, 'square', 0.04);
  } else if (name === 'hurt') tone(190, 0.28, 'sawtooth', 0.09, -120);
  else if (name === 'crash') { tone(140, 0.7, 'sawtooth', 0.11, -100); tone(70, 0.9, 'triangle', 0.12, -40); }
  else if (name === 'win') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'square', 0.06), i * 130));
  else if (name === 'start') tone(440, 0.14, 'square', 0.05, 220);
  else if (name === 'click') tone(880, 0.07, 'square', 0.04);
  else if (name === 'shot') tone(940, 0.07, 'square', 0.028, -560);
  else if (name === 'hit') tone(320, 0.06, 'square', 0.035, -140);
  else if (name === 'corehit') tone(1240, 0.09, 'square', 0.045, -500);
  else if (name === 'boom') { tone(160, 0.32, 'sawtooth', 0.09, -110); tone(80, 0.4, 'triangle', 0.1, -40); }
  else if (name === 'bossdown') [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'square', 0.06), i * 140));
  else if (name === 'warning') [0, 1, 2].forEach((i) => setTimeout(() => tone(587, 0.22, 'sawtooth', 0.06), i * 300));
  else if (name === 'bomb') { tone(90, 0.6, 'sawtooth', 0.13, -50); tone(1200, 0.25, 'square', 0.05, -900); }
  else if (name === 'graze') tone(1560, 0.06, 'square', 0.03, 300);
  else if (name === 'power') [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'square', 0.05), i * 80));
}

export function setPauseMute(on) {
  pauseMuted = Boolean(on);
  if (pauseMuted && engine) engine.gain.gain.value = 0;
}

export function toggleMute() {
  muted = !muted;
  if (muted && engine) engine.gain.gain.value = 0;
  return muted;
}
