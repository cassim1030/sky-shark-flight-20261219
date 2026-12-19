// SKY SHARK shell: boots the canvas, translates keyboard / mouse /
// touch into the world's { climb, throttle } input, runs the frame
// loop, persists best score and language, and stages the deterministic
// screenshot scenes. All flight rules live in world.js; all drawing
// lives in render.js; this file is only glue.
//
// Controls: hold Space / mouse / touch to climb, release to dive.
// Left/Right (or A/D) work the throttle, M mutes, L flips language.

import { createGame, startRun, step } from './world.js';
import { render, BUTTONS } from './render.js';
import { ensureAudio, setEngine, sfx, toggleMute } from './audio.js';

// UI copy for both languages. render.js reads these by key, so the
// key names are the contract; the wording is free to change.
const TEXT = {
  en: {
    langBtn: '中文',
    subtitle: 'Cloud-Isle Flight — get the shark home!',
    how1: 'HOLD  Space / Mouse / Touch  to climb',
    how2: '← → throttle · rings = fuel + combo · mind the isles!',
    mission: 'Mission: reach the lighthouse · ★5 bronze ★12 silver ★20 gold',
    start: '▶ TAKE OFF',
    again: '↻ FLY AGAIN',
    best: 'BEST',
    alt: 'ALT', spd: 'SPD', hdg: 'HDG', dist: 'DIST',
    fuel: 'FUEL', hull: 'HULL', score: 'SCORE', combo: 'COMBO',
    win: '🏠 HOME!',
    crash: '💥 DOWN!',
    medal: 'MEDAL',
    noMedal: 'No medal — chase the rings!',
    bestCombo: 'best combo',
    tiers: { bronze: '🥉 BRONZE', silver: '🥈 SILVER', gold: '🥇 GOLD' },
    reasons: {
      lighthouse: 'You lit the way home before sunset.',
      fuel: 'Out of fuel — grab more star rings!',
      island: 'Clipped a floating isle.',
      bird: 'A gull took the wing off.',
      cloudsea: 'Ditched in the cloud sea.',
    },
  },
  zh: {
    langBtn: 'EN',
    subtitle: '雲海浮島飛行 — 送小鯊魚回家！',
    how1: '按住 空格 / 滑鼠 / 觸控 上升',
    how2: '← → 油門 · 星環補油連擊 · 小心浮島！',
    mission: '任務：抵達燈塔 · ★5 銅 ★12 銀 ★20 金',
    start: '▶ 起飛',
    again: '↻ 再飛一次',
    best: '最佳',
    alt: '高度', spd: '速度', hdg: '航向', dist: '距離',
    fuel: '燃油', hull: '機身', score: '分數', combo: '連擊',
    win: '🏠 到家了！',
    crash: '💥 墜機！',
    medal: '獎牌',
    noMedal: '還沒獎牌 — 追星環吧！',
    bestCombo: '最高連擊',
    tiers: { bronze: '🥉 銅牌', silver: '🥈 銀牌', gold: '🥇 金牌' },
    reasons: {
      lighthouse: '趕在夕陽前點亮了回家的路。',
      fuel: '沒油了 — 多穿星環補油！',
      island: '撞上浮島了。',
      bird: '被海鷗撞壞機翼。',
      cloudsea: '迫降雲海。',
    },
  },
};

// Persistence that cannot break the game: inside some sandboxed
// iframes localStorage throws on access, so every read/write falls
// back to a plain in-memory map for the session.
const sessionFallback = new Map();
const prefs = {
  read(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return sessionFallback.has(key) ? sessionFallback.get(key) : null;
    }
  },
  write(key, value) {
    sessionFallback.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Session-only storage is fine; the game must keep flying.
    }
  },
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false; // pixel art stays crisp

const query = new URLSearchParams(location.search);
const shotMode = query.get('shot');
const urlSeed = Number(query.get('seed')) || (Date.now() % 100000);

// Language precedence: explicit ?lang=, then the saved choice, then
// the browser's own language.
function pickLanguage() {
  const fromUrl = query.get('lang');
  if (fromUrl) return TEXT[fromUrl] ? fromUrl : 'en';
  const saved = prefs.read('sky-shark-lang');
  if (saved) return TEXT[saved] ? saved : 'en';
  const browser = (navigator.language || 'en').toLowerCase();
  return browser.startsWith('zh') ? 'zh' : 'en';
}

let language = pickLanguage();
let bestScore = Number(prefs.read('sky-shark-best')) || 0;
const game = createGame(urlSeed);
const heldKeys = new Set();
let pointerIsDown = false;
const input = { climb: false, throttle: 0 };

function rememberBest() {
  if (game.score <= bestScore) return;
  bestScore = game.score;
  prefs.write('sky-shark-best', String(bestScore));
}

function flipLanguage() {
  language = language === 'en' ? 'zh' : 'en';
  prefs.write('sky-shark-lang', language);
}

// Every fresh sortie gets a new sky unless a screenshot seed pinned it.
function takeOff() {
  ensureAudio();
  game.seed = (Date.now() % 100000) + 1;
  startRun(game);
  sfx('start');
}

// --- Pointer input ----------------------------------------------------
// Canvas coordinates are scaled from CSS pixels to the 960x540 stage
// so button hit-tests work at any display size.
function stagePoint(event) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * canvas.width,
    y: ((event.clientY - box.top) / box.height) * canvas.height,
  };
}

function inside(rect, point) {
  return point.x >= rect.x && point.x <= rect.x + rect.w
    && point.y >= rect.y && point.y <= rect.y + rect.h;
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  ensureAudio();
  pointerIsDown = true;
  const point = stagePoint(event);
  if (inside(BUTTONS.lang, point)) {
    flipLanguage();
    sfx('click');
    return;
  }
  const onTitle = game.mode === 'title' && inside(BUTTONS.start, point);
  const onResults = (game.mode === 'win' || game.mode === 'crash')
    && inside(BUTTONS.again, point);
  if (onTitle || onResults) {
    takeOff();
    return;
  }
  input.climb = true;
});

function releasePointer() {
  pointerIsDown = false;
  input.climb = false;
}
window.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointerleave', releasePointer);

// --- Keyboard input ---------------------------------------------------
const SCROLL_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

window.addEventListener('keydown', (event) => {
  if (SCROLL_KEYS.has(event.code)) event.preventDefault();
  ensureAudio();
  heldKeys.add(event.code);
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyL') flipLanguage();
  const wantsLaunch = event.code === 'Space' || event.code === 'Enter';
  if (wantsLaunch && game.mode !== 'play') takeOff();
});
window.addEventListener('keyup', (event) => {
  heldKeys.delete(event.code);
});

// Fold the raw devices into the two-axis input the world consumes.
function sampleInput() {
  const climbing = pointerIsDown
    || heldKeys.has('Space')
    || heldKeys.has('ArrowUp')
    || heldKeys.has('KeyW');
  const pushing = heldKeys.has('ArrowRight') || heldKeys.has('KeyD');
  const easing = heldKeys.has('ArrowLeft') || heldKeys.has('KeyA');
  input.climb = climbing;
  input.throttle = (pushing ? 1 : 0) - (easing ? 1 : 0);
}

// --- Screenshot staging -----------------------------------------------
// ?shot=title|play|end&seed=N flies the real simulation to a
// representative moment, then freezes input so captures are stable.
function stageTitleShot() {
  startRun(game);
  game.mode = 'title';
  for (let frame = 0; frame < 90; frame += 1) {
    step(game, { climb: frame % 40 < 18, throttle: 0 }, 1 / 60);
  }
  game.mode = 'title';
}

function stagePlayShot() {
  startRun(game);
  // Ring-seeking autopilot pre-flight, then a hand-dressed tableau so
  // the cover frame shows plane, rings, isles and a gull together.
  for (let frame = 0; frame < 240; frame += 1) {
    const nextRing = game.rings.find((ring) => !ring.got && ring.x > game.plane.x);
    const climb = nextRing ? game.plane.y > nextRing.y + 6 : game.plane.y > 260;
    step(game, { climb, throttle: 0 }, 1 / 60);
    if (game.mode !== 'play') break;
  }
  game.mode = 'play';
  game.hull = 3;
  game.plane.y = 238;
  game.plane.vy = -40;
  game.islands = [
    { x: 612, w: 238, h: 218, kind: 'castle', top: false, y: 348, seed: 7, spin: 0.7 },
    { x: -96, w: 176, h: 196, kind: 'lighthouse', top: false, y: 370, seed: 11, spin: 0 },
    { x: 1080, w: 190, h: 150, kind: 'torii', top: false, y: 416, seed: 23, spin: 0 },
  ];
  game.rings = [0, 1, 2].map((i) => ({
    x: 430 + i * 150,
    y: 212 - i * 30,
    r: 30,
    got: false,
    missed: false,
    pulse: i * 1.3,
  }));
  game.birds = [{ x: 560, y: 120, vx: 60, flap: 2, hit: false }];
  game.score = Math.max(game.score, 120);
  game.combo = Math.max(game.combo, 3);
  game.ringsGot = Math.max(game.ringsGot, 4);
  game.distance = Math.max(game.distance, 640);
}

function stageEndShot() {
  startRun(game);
  game.distance = 2599;
  game.ringsGot = 14;
  game.combo = 6;
  game.bestCombo = 8;
  game.score = 640;
  game.fuel = 46;
  step(game, { climb: true, throttle: 0 }, 0.2);
  rememberBest();
}

if (shotMode) {
  game.seed = urlSeed;
  if (shotMode === 'title') stageTitleShot();
  else if (shotMode === 'play') stagePlayShot();
  else if (shotMode === 'end') stageEndShot();
}

// --- Frame loop -------------------------------------------------------
// World events become sound here; the shell owns no game rules.
function playEventSounds() {
  for (const eventName of game.events) {
    if (eventName === 'ring') sfx('ring', game.combo);
    else if (eventName.startsWith('hurt')) sfx('hurt');
    else if (eventName === 'crash') sfx('crash');
    else if (eventName === 'win') sfx('win');
  }
}

let previousStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - previousStamp) / 1000);
  previousStamp = now;
  if (shotMode) {
    game.t += dt; // keep water/cloud animation alive in captures
  } else {
    sampleInput();
    const modeBefore = game.mode;
    step(game, input, dt);
    playEventSounds();
    if (modeBefore === 'play' && game.mode !== 'play') rememberBest();
    setEngine(game.mode === 'play', game.speed);
  }
  render(ctx, game, TEXT[language], bestScore);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Read-only snapshot for headless playtests.
window.__skyShark = () => ({
  mode: game.mode,
  score: game.score,
  rings: game.ringsGot,
  fuel: Math.round(game.fuel),
  hull: game.hull,
  distance: Math.floor(game.distance),
  combo: game.combo,
  best: bestScore,
});
