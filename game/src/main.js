// main.js — SKY SHARK boot, input, loop, storage, screenshot modes.
// Hold SPACE / mouse / touch to climb, release to dive. ←/→ throttle.
// M mute, L language. Best score persists sandbox-safely.

import { createGame, startRun, step } from './world.js';
import { render, BUTTONS } from './render.js';
import { ensureAudio, setEngine, sfx, toggleMute } from './audio.js';

const STRINGS = {
  en: {
    subtitle: 'Cloud-Isle Flight — get the shark home!',
    how1: 'HOLD  Space / Mouse / Touch  to climb',
    how2: '← → throttle · rings = fuel + combo · mind the isles!',
    mission: 'Mission: reach the lighthouse · ★5 bronze ★12 silver ★20 gold',
    start: '▶ TAKE OFF', again: '↻ FLY AGAIN', best: 'BEST',
    alt: 'ALT', spd: 'SPD', hdg: 'HDG', dist: 'DIST',
    fuel: 'FUEL', hull: 'HULL', score: 'SCORE', combo: 'COMBO',
    win: '🏠 HOME!', crash: '💥 DOWN!',
    reasons: {
      lighthouse: 'You lit the way home before sunset.',
      fuel: 'Out of fuel — grab more star rings!',
      island: 'Clipped a floating isle.',
      bird: 'A gull took the wing off.',
      cloudsea: 'Ditched in the cloud sea.',
    },
    bestCombo: 'best combo', medal: 'MEDAL', noMedal: 'No medal — chase the rings!',
    tiers: { bronze: '🥉 BRONZE', silver: '🥈 SILVER', gold: '🥇 GOLD' },
    langBtn: '中文',
  },
  zh: {
    subtitle: '雲海浮島飛行 — 送小鯊魚回家！',
    how1: '按住 空格 / 滑鼠 / 觸控 上升',
    how2: '← → 油門 · 星環補油連擊 · 小心浮島！',
    mission: '任務：抵達燈塔 · ★5 銅 ★12 銀 ★20 金',
    start: '▶ 起飛', again: '↻ 再飛一次', best: '最佳',
    alt: '高度', spd: '速度', hdg: '航向', dist: '距離',
    fuel: '燃油', hull: '機身', score: '分數', combo: '連擊',
    win: '🏠 到家了！', crash: '💥 墜機！',
    reasons: {
      lighthouse: '趕在夕陽前點亮了回家的路。',
      fuel: '沒油了 — 多穿星環補油！',
      island: '撞上浮島了。',
      bird: '被海鷗撞壞機翼。',
      cloudsea: '迫降雲海。',
    },
    bestCombo: '最高連擊', medal: '獎牌', noMedal: '還沒獎牌 — 追星環吧！',
    tiers: { bronze: '🥉 銅牌', silver: '🥈 銀牌', gold: '🥇 金牌' },
    langBtn: 'EN',
  },
};

// Sandbox-safe storage: localStorage may throw in an iframe; fall back
// to memory so the game never breaks.
const memoryStore = {};
const store = {
  get(key) {
    try { return window.localStorage.getItem(key); }
    catch { return key in memoryStore ? memoryStore[key] : null; }
  },
  set(key, value) {
    memoryStore[key] = value;
    try { window.localStorage.setItem(key, value); } catch { /* memory only */ }
  },
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || (Date.now() % 100000);

let lang = params.get('lang') || store.get('sky-shark-lang') ||
  ((navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en');
if (!STRINGS[lang]) lang = 'en';

let best = Number(store.get('sky-shark-best')) || 0;
const game = createGame(seed);
const input = { climb: false, throttle: 0 };
const keys = new Set();

function saveBest() {
  if (game.score > best) {
    best = game.score;
    store.set('sky-shark-best', String(best));
  }
}

function begin() {
  ensureAudio();
  game.seed = (Date.now() % 100000) + 1;
  startRun(game);
  sfx('start');
}

function inButton(b, x, y) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  ensureAudio();
  const { x, y } = canvasPos(event);
  if (inButton(BUTTONS.lang, x, y)) {
    lang = lang === 'en' ? 'zh' : 'en';
    store.set('sky-shark-lang', lang);
    sfx('click');
    return;
  }
  if (game.mode === 'title' && inButton(BUTTONS.start, x, y)) { begin(); return; }
  if ((game.mode === 'win' || game.mode === 'crash') && inButton(BUTTONS.again, x, y)) { begin(); return; }
  input.climb = true;
});
window.addEventListener('pointerup', () => { input.climb = false; });
canvas.addEventListener('pointerleave', () => { input.climb = false; });

window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
  ensureAudio();
  keys.add(event.code);
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyL') {
    lang = lang === 'en' ? 'zh' : 'en';
    store.set('sky-shark-lang', lang);
  }
  if ((event.code === 'Space' || event.code === 'Enter') && game.mode !== 'play') begin();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

function pollKeys() {
  input.climb = pointerHeld || keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW');
  input.throttle = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) +
    (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0);
}
let pointerHeld = false;
canvas.addEventListener('pointerdown', () => { pointerHeld = true; });
window.addEventListener('pointerup', () => { pointerHeld = false; });

// Deterministic screenshot staging (?shot=title|play|end&seed=1):
// real game code, pre-flown to a representative moment.
function stageShot() {
  game.seed = seed;
  if (shot === 'title') {
    startRun(game);
    game.mode = 'title';
    for (let i = 0; i < 90; i++) step(game, { climb: i % 40 < 18, throttle: 0 }, 1 / 60);
    game.mode = 'title';
  } else if (shot === 'play') {
    startRun(game);
    // Pre-fly with a ring-seeking autopilot, then settle into the
    // opening tableau so the cover shows plane, rings and isles.
    for (let i = 0; i < 240; i++) {
      const target = game.rings.find((r) => !r.got && r.x > game.plane.x);
      const climb = target ? game.plane.y > target.y + 6 : game.plane.y > 260;
      step(game, { climb, throttle: 0 }, 1 / 60);
      if (game.mode !== 'play') break;
    }
    game.mode = 'play';
    game.hull = 3;
    game.plane.y = 238;
    game.plane.vy = -40;
    game.islands = [
      { x: 648, w: 238, h: 218, kind: 'castle', top: false, y: 348, seed: 7, spin: 0.7 },
      { x: -84, w: 176, h: 196, kind: 'lighthouse', top: false, y: 370, seed: 11, spin: 0 },
      { x: 318, w: 190, h: 150, kind: 'torii', top: false, y: 416, seed: 23, spin: 0 },
    ];
    game.rings = [0, 1, 2].map((i) => ({
      x: 430 + i * 150, y: 212 - i * 30, r: 30, got: false, missed: false, pulse: i * 1.3,
    }));
    game.birds = [{ x: 560, y: 120, vx: 60, flap: 2, hit: false }];
    game.score = Math.max(game.score, 120);
    game.combo = Math.max(game.combo, 3);
    game.ringsGot = Math.max(game.ringsGot, 4);
    game.distance = Math.max(game.distance, 640);
  } else if (shot === 'end') {
    startRun(game);
    game.distance = 2599;
    game.ringsGot = 14;
    game.combo = 6;
    game.bestCombo = 8;
    game.score = 640;
    game.fuel = 46;
    step(game, { climb: true, throttle: 0 }, 0.2);
    saveBest();
  }
}
if (shot) stageShot();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shot) {
    pollKeys();
    const before = game.mode;
    step(game, input, dt);
    for (const ev of game.events) {
      if (ev === 'ring') sfx('ring', game.combo);
      else if (ev.startsWith('hurt')) sfx('hurt');
      else if (ev === 'crash') sfx('crash');
      else if (ev === 'win') sfx('win');
    }
    if (before === 'play' && game.mode !== 'play') saveBest();
    setEngine(game.mode === 'play', game.speed);
  } else {
    game.t += dt;
  }
  render(ctx, game, STRINGS[lang], best);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook for headless playtests (read-only state snapshot).
window.__skyShark = () => ({
  mode: game.mode, score: game.score, rings: game.ringsGot,
  fuel: Math.round(game.fuel), hull: game.hull,
  distance: Math.floor(game.distance), combo: game.combo, best,
});
