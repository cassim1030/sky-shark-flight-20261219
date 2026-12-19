// SKY SHARK sound: everything is synthesised with WebAudio, so the
// game ships no audio files. A filtered sawtooth hums as the engine
// and follows the throttle; ring chimes climb a semitone per combo
// step, which makes a long chain audible before it is counted.

let audioCtx = null;
let engineNodes = null;
let silenced = false;

// Browsers only allow audio after a user gesture, so the shell calls
// this from its first pointer/key handler and again whenever input
// arrives; repeat calls just wake a suspended context.
export function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  try {
    const ContextCtor = window.AudioContext || window.webkitAudioContext;
    audioCtx = new ContextCtor();
    const hum = audioCtx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 72;
    const muffle = audioCtx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 420;
    const level = audioCtx.createGain();
    level.gain.value = 0;
    hum.connect(muffle);
    muffle.connect(level);
    level.connect(audioCtx.destination);
    hum.start();
    engineNodes = { hum, level };
  } catch {
    audioCtx = null;
    engineNodes = null;
  }
}

// Engine loudness and pitch track whether we are flying and how hard
// the throttle is pushed; both glide instead of jumping.
export function setEngine(flying, speed) {
  if (!audioCtx || !engineNodes) return;
  const now = audioCtx.currentTime;
  const targetLevel = flying && !silenced ? 0.028 : 0;
  engineNodes.level.gain.setTargetAtTime(targetLevel, now, 0.12);
  engineNodes.hum.frequency.setTargetAtTime(58 + speed * 0.24, now, 0.1);
}

// One short enveloped note. `slide` bends the pitch across the note,
// which is how the hurt/crash sounds fall away.
function blip(freq, seconds, wave = 'square', volume = 0.06, slide = 0) {
  if (!audioCtx || silenced) return;
  const startAt = audioCtx.currentTime;
  const voice = audioCtx.createOscillator();
  const envelope = audioCtx.createGain();
  voice.type = wave;
  voice.frequency.setValueAtTime(freq, startAt);
  if (slide !== 0) {
    const endFreq = Math.max(30, freq + slide);
    voice.frequency.exponentialRampToValueAtTime(endFreq, startAt + seconds);
  }
  envelope.gain.setValueAtTime(volume, startAt);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds);
  voice.connect(envelope);
  envelope.connect(audioCtx.destination);
  voice.start(startAt);
  voice.stop(startAt + seconds + 0.02);
}

const WIN_ARPEGGIO = [523, 659, 784, 1046];

// Named effects the shell triggers from world events. combo only
// matters for 'ring', where it raises the chime pitch.
export function sfx(name, combo = 1) {
  if (!audioCtx) return;
  switch (name) {
    case 'ring': {
      const steps = Math.min(combo, 12);
      const root = 660 * Math.pow(1.059, steps);
      blip(root, 0.16, 'square', 0.055);
      blip(root * 1.5, 0.22, 'square', 0.04);
      break;
    }
    case 'hurt':
      blip(190, 0.28, 'sawtooth', 0.09, -120);
      break;
    case 'crash':
      blip(140, 0.7, 'sawtooth', 0.11, -100);
      blip(70, 0.9, 'triangle', 0.12, -40);
      break;
    case 'win':
      WIN_ARPEGGIO.forEach((note, index) => {
        setTimeout(() => blip(note, 0.3, 'square', 0.06), index * 130);
      });
      break;
    case 'start':
      blip(440, 0.14, 'square', 0.05, 220);
      break;
    case 'click':
      blip(880, 0.07, 'square', 0.04);
      break;
    default:
      break;
  }
}

// M key. Muting also cuts the engine immediately rather than waiting
// for the next setEngine glide.
export function toggleMute() {
  silenced = !silenced;
  if (silenced && engineNodes) engineNodes.level.gain.value = 0;
  return silenced;
}
