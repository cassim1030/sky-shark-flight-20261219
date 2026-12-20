// audio.js — synthesized WebAudio effects + procedural chiptune BGM,
// no audio files. Engine hum tracks throttle; rings chime up the
// combo scale. BGM is a lookahead-scheduled step sequencer (lead +
// bass + noise hat): a breezy loop for flight, a faster, denser
// minor-key loop while a boss is on screen. It starts on the first
// user gesture (ensureAudio is only called from input handlers) and
// obeys the same mute / pause-mute switches as every other sound.

let ctx = null;
let engine = null;
let muted = false;
let pauseMuted = false; // pause menu silences everything until resume
let bgmMode = 'normal'; // 'normal' | 'boss'
let bgmDucked = false; // GAME OVER: music fades to a whisper
const BGM_DUCK_LEVEL = 0.12;
let bgmGain = null;
let bgmTimer = null;
let bgmStep = 0;
let bgmNextAt = 0;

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
    bgmGain = ctx.createGain();
    bgmGain.gain.value = muted || pauseMuted ? 0 : bgmDucked ? BGM_DUCK_LEVEL : 1;
    bgmGain.connect(ctx.destination);
    bgmNextAt = ctx.currentTime + 0.06;
    // Lookahead scheduler: tick often, schedule notes slightly ahead
    // so timing stays sample-accurate even if a frame hitches.
    bgmTimer = setInterval(scheduleBgm, 70);
    scheduleBgm();
  } catch { ctx = null; }
}

// --- Procedural BGM -------------------------------------------------
// 32 eighth-note steps (4 bars). 0 = rest. Flight loop rides a sunny
// C–G–Am–F progression; the boss loop drops to D minor, runs faster,
// fills the rests and doubles the hat — same instruments, more menace.
const BGM = {
  normal: {
    stepDur: 0.205,
    lead: [72, 0, 76, 79, 76, 0, 72, 0, 74, 0, 79, 74, 71, 0, 74, 0,
           69, 0, 72, 76, 81, 0, 76, 72, 74, 0, 72, 74, 76, 0, 0, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 43, 0, 50, 0, 43, 0, 50, 0,
           45, 0, 52, 0, 45, 0, 52, 0, 41, 0, 48, 0, 41, 0, 48, 0],
    hatEvery: 2, leadVol: 0.040, bassVol: 0.085,
  },
  boss: {
    stepDur: 0.155,
    lead: [74, 74, 0, 77, 74, 0, 81, 79, 77, 0, 74, 0, 72, 74, 70, 0,
           74, 74, 0, 77, 82, 0, 81, 79, 77, 76, 74, 72, 70, 69, 74, 0],
    bass: [38, 38, 0, 38, 41, 0, 38, 0, 36, 36, 0, 36, 39, 0, 36, 0,
           38, 38, 0, 38, 41, 0, 45, 0, 43, 0, 41, 0, 38, 0, 38, 0],
    hatEvery: 1, leadVol: 0.046, bassVol: 0.105,
  },
};
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function bgmNote(midi, at, dur, type, vol) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = midiHz(midi);
  gain.gain.setValueAtTime(vol, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(bgmGain);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

let noiseBuf = null;
function bgmHat(at, vol) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 6500;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
  src.connect(filter).connect(gain).connect(bgmGain);
  src.start(at);
}

function scheduleBgm() {
  if (!ctx || !bgmGain) return;
  const pat = BGM[bgmMode] || BGM.normal;
  while (bgmNextAt < ctx.currentTime + 0.22) {
    const i = bgmStep % 32;
    const at = Math.max(bgmNextAt, ctx.currentTime);
    if (pat.lead[i]) bgmNote(pat.lead[i], at, pat.stepDur * 0.92, 'square', pat.leadVol);
    if (pat.bass[i]) bgmNote(pat.bass[i], at, pat.stepDur * 0.95, 'triangle', pat.bassVol);
    if (i % pat.hatEvery === 1 % pat.hatEvery) bgmHat(at, bgmMode === 'boss' ? 0.020 : 0.013);
    bgmStep += 1;
    bgmNextAt += pat.stepDur;
  }
}

// main.js reports boss presence every frame; switching is instant
// (next scheduled step) and never restarts the loop from bar one.
export function setBgm(mode) {
  bgmMode = mode === 'boss' ? 'boss' : 'normal';
}
export function bgmState() {
  return {
    mode: bgmMode, running: Boolean(ctx && bgmTimer), step: bgmStep,
    muted, pauseMuted, ducked: bgmDucked,
    gain: bgmGain ? Number(bgmGain.gain.value.toFixed(3)) : null,
  };
}

// One gain law for every switch: mute/pause silence wins, then the
// GAME OVER duck, else full volume. tau shapes the fade: death
// ducks slowly (~0.9 s to settle), recovery comes back quicker.
function applyBgmGain(tau = 0.05) {
  if (bgmGain && ctx) {
    const target = muted || pauseMuted ? 0 : bgmDucked ? BGM_DUCK_LEVEL : 1;
    bgmGain.gain.setTargetAtTime(target, ctx.currentTime, tau);
  }
}

// v3 must-fix: the flight loop used to keep blaring at full volume
// behind the GAME OVER menu. Death now fades it down to a ducked
// whisper; Continue / Restart / Title restore it (main.js calls
// this on every menu exit). The loop itself never stops, so the
// music resumes mid-bar instead of restarting from bar one.
export function setBgmDuck(on) {
  const next = Boolean(on);
  if (next === bgmDucked) return;
  bgmDucked = next;
  applyBgmGain(bgmDucked ? 0.3 : 0.15);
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
  applyBgmGain(); // BGM silences with the pause menu / hidden tab
}

export function toggleMute() {
  muted = !muted;
  if (muted && engine) engine.gain.gain.value = 0;
  applyBgmGain(); // M mutes music and effects together
  return muted;
}
