// main.js — SKY SHARK boot, input, loop, storage, screenshot modes.
// Hold mouse/touch/W/↑ to climb, SPACE/J/FIRE to shoot, ←/→ throttle.
// P/Esc or the on-screen button pauses (resume / restart level /
// title). Falling into the cloud sea costs 1 hull and bounces the
// plane back up; hull zero is GAME OVER with Continue (3 per
// level) / Restart Level / Title. M mute, L language.
// External-review fixes in this file: per-pointerId multi-touch
// tracking (releasing one finger never clears another finger's
// climb/fire), gamepad support, pause that keeps held keys held,
// tab-hide auto-pause+mute, touch buttons only after a real touch,
// and a NEW BEST flag for the win screen.

import { createGame, startRun, step, restartLevel, continueRun, toTitle } from './world.js';
import { render, BUTTONS } from './render.js';
import { ensureAudio, setEngine, setPauseMute, setBgm, setBgmDuck, bgmState, sfx, toggleMute } from './audio.js';

const STRINGS = {
  en: {
    subtitle: 'Cloud-Isle Flight — get the shark home!',
    how1: 'HOLD  Mouse / Touch / W  to climb',
    how2: 'SPACE / J / FIRE button — SHOOT the monsters!',
    how3: '← → throttle · rings = fuel · P capsule = stronger shot',
    how4: 'X / BOMB = smart bomb · graze bullets = chain score!',
    how5: 'Fall = -1 hull + bounce up · 0 hull = GAME OVER',
    how6: 'P / Esc = pause · 3 continues per level · gamepad · M = sound',
    paused: 'PAUSED', resume: '▶ RESUME',
    restartLevel: '↻ RESTART LEVEL', toTitle: '⌂ TITLE',
    continues: 'CONTINUE',
    continueBtn: '▶ CONTINUE',
    continuesLeft: (n) => 'Continues left this level: ' + n + ' (checkpoint, -300 pts)',
    noContinues: 'No continues left this level!',
    diffEasy: 'EASY', diffNormal: 'NORMAL', diffHard: 'HARD',
    mission: '3 LEVELS · boss at each end · ★5 bronze ★12 silver ★20 gold',
    warnSub: 'A BOSS IS APPROACHING', kills: 'KILLS',
    levelClear: (n) => 'LEVEL ' + n + ' CLEAR!',
    nextLevel: (n) => '▶ LEVEL ' + n + ' — get ready…',
    finalClear: 'ALL LEVELS CLEAR — HOME AT LAST!',
    start: '▶ TAKE OFF', again: '↻ FLY AGAIN', best: 'BEST', newBest: 'NEW BEST!',
    alt: 'ALT', spd: 'SPD', hdg: 'HDG', dist: 'DIST',
    fuel: 'FUEL', hull: 'HULL', score: 'SCORE', combo: 'COMBO',
    win: '🏠 HOME!',
    reasons: {
      lighthouse: 'You lit the way home before sunset.',
      cloudsea: 'The cloud sea claimed the little shark.',
      fuel: 'Out of fuel over the cloud sea.',
      shot: 'Shot down over the cloud isles.',
      foe: 'A sky monster got the little shark.',
      island: 'Crashed into a sky-castle isle.',
      bird: 'A bird strike brought the plane down.',
      boss: 'The boss swatted the little shark down.',
    },
    bestCombo: 'best combo', medal: 'MEDAL', noMedal: 'No medal — chase the rings!',
    tiers: { bronze: '🥉 BRONZE', silver: '🥈 SILVER', gold: '🥇 GOLD' },
    langBtn: '中文',
  },
  zh: {
    subtitle: '雲海浮島飛行 — 送小鯊魚回家！',
    how1: '按住 滑鼠 / 觸控 / W 上升',
    how2: '空格 / J / FIRE 鈕 — 射擊怪物！',
    how3: '← → 油門 · 星環補油 · P 膠囊強化火力',
    how4: 'X / BOMB 鈕 = 全屏炸彈 · 擦彈 = 連鎖分！',
    how5: '掉入雲海 -1 機身並彈回 · 歸零 GAME OVER',
    how6: 'P / Esc = 暫停 · 每關 3 次續關 · 支援搖桿 · M = 音效',
    paused: '已暫停', resume: '▶ 繼續',
    restartLevel: '↻ 重玩本關', toTitle: '⌂ 回標題',
    continues: '續關',
    continueBtn: '▶ 續關',
    continuesLeft: (n) => '本關剩餘續關 ' + n + ' 次（檢查點，扣 300 分）',
    noContinues: '本關續關已用完！',
    diffEasy: '簡單', diffNormal: '普通', diffHard: '困難',
    mission: '共 3 關 · 每關尾 BOSS · ★5 銅 ★12 銀 ★20 金',
    warnSub: 'BOSS 接近中', kills: '擊墜',
    levelClear: (n) => '第 ' + n + ' 關 CLEAR！',
    nextLevel: (n) => '▶ 第 ' + n + ' 關 — 準備…',
    finalClear: '全關卡 CLEAR — 回到家了！',
    start: '▶ 起飛', again: '↻ 再飛一次', best: '最佳', newBest: '新紀錄！',
    alt: '高度', spd: '速度', hdg: '航向', dist: '距離',
    fuel: '燃油', hull: '機身', score: '分數', combo: '連擊',
    win: '🏠 到家了！',
    reasons: {
      lighthouse: '趕在夕陽前點亮了回家的路。',
      cloudsea: '小鯊魚掉進雲海了。',
      fuel: '燃油耗盡，迫降雲海。',
      shot: '在雲海浮島上空被擊落。',
      foe: '被天空怪物擊落了。',
      island: '撞上天空之城浮島。',
      bird: '鳥擊迫降。',
      boss: '被 BOSS 拍下來了。',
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
let prevBest = best; // record to beat this run, for the NEW BEST flag
const game = createGame(seed, store.get('sky-shark-diff') || 'normal');
game.newBest = false;
game.touchSeen = false; // FIRE/BOMB buttons appear after first touch
const input = { climb: false, throttle: 0, fire: false, bomb: false };
const keys = new Set();

function saveBest() {
  if (game.score > best) {
    best = game.score;
    store.set('sky-shark-best', String(best));
  }
  // Win screen celebrates only a record broken THIS run.
  game.newBest = game.score > prevBest && game.score > 0;
}

function begin() {
  ensureAudio();
  setPauseMute(false);
  setBgmDuck(false); // fresh run: full-volume music again
  prevBest = best;
  game.seed = (Date.now() % 100000) + 1;
  const touchSeen = game.touchSeen;
  startRun(game);
  game.newBest = false;
  game.touchSeen = touchSeen; // startRun resets state; keep the flag
  sfx('start');
}

function setPaused(on) {
  if (game.mode !== 'play') return;
  game.paused = Boolean(on);
  if (game.paused) { game.shake = 0; game.flash = 0; } // frozen pause screen
  setPauseMute(game.paused); // silence engine + BGM + effects paused
  // Review fix: do NOT clear held keys/pointers here. The old
  // keys.clear() meant a player still physically holding SPACE/W
  // resumed into a dead stick until they re-pressed. Physical state
  // is tracked continuously (keyup/pointerup still fire while
  // paused), so pollInput() simply re-reads it on resume. Only the
  // edge-triggered bomb is dropped so it cannot fire late.
  input.bomb = false;
  if (!game.paused) sfx('click');
}

// GAME OVER menu actions, shared by touch / keyboard / gamepad.
// A short input lockout after death keeps a held FIRE button or a
// panic tap from choosing before the menu is even read.
const overReady = () => game.mode === 'over' && game.resultsT > 0.6;
function doContinue() {
  if (!overReady() || game.continuesLeft <= 0) return;
  setPauseMute(false);
  if (continueRun(game)) { setBgmDuck(false); sfx('power'); }
}
function doRestartFromOver() {
  if (!overReady()) return;
  setPauseMute(false);
  restartLevel(game, true); // fresh continues for the replay
  setBgmDuck(false); // leaving GAME OVER restores the music
  sfx('start');
}
function doTitleFromOver() {
  if (!overReady()) return;
  setPauseMute(false);
  toTitle(game);
  setBgmDuck(false); // title screen gets full-volume music too
  sfx('click');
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

// Multi-touch (review fix, verified bug): every active pointer is
// tracked by pointerId with its own role. The old code had two
// global window pointerup handlers that cleared climb AND fire for
// everyone, so lifting the FIRE finger also dropped the climb
// finger (and vice versa) — unplayable two-thumb control. Now
// releasing a pointer removes only that pointer's role.
const activePointers = new Map(); // pointerId -> 'climb'|'fire'|'ui'
const pointerRole = (role) => {
  for (const r of activePointers.values()) if (r === role) return true;
  return false;
};

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  ensureAudio();
  // First real touch reveals the FIRE/BOMB thumb buttons (and makes
  // this very tap able to hit them); mouse-only desktops never see
  // them. Pen counts as touch-like for this purpose.
  if (event.pointerType === 'touch' || event.pointerType === 'pen') {
    game.touchSeen = true;
  }
  const { x, y } = canvasPos(event);
  const ui = () => activePointers.set(event.pointerId, 'ui');
  if (inButton(BUTTONS.lang, x, y)) {
    ui();
    lang = lang === 'en' ? 'zh' : 'en';
    store.set('sky-shark-lang', lang);
    sfx('click');
    return;
  }
  if (game.mode === 'title') {
    for (const [key, btn] of [['easy', BUTTONS.diffEasy], ['normal', BUTTONS.diffNormal], ['hard', BUTTONS.diffHard]]) {
      if (inButton(btn, x, y)) { ui(); game.diff = key; store.set('sky-shark-diff', key); sfx('click'); return; }
    }
  }
  if (game.mode === 'title' && inButton(BUTTONS.start, x, y)) { ui(); begin(); return; }
  if (game.mode === 'win' && inButton(BUTTONS.again, x, y)) { ui(); begin(); return; }
  if (game.mode === 'over') {
    ui();
    if (inButton(BUTTONS.overContinue, x, y)) doContinue();
    else if (inButton(BUTTONS.overRestart, x, y)) doRestartFromOver();
    else if (inButton(BUTTONS.overTitle, x, y)) doTitleFromOver();
    return;
  }
  if (game.paused) {
    ui();
    if (inButton(BUTTONS.resume, x, y)) setPaused(false);
    else if (inButton(BUTTONS.restart, x, y)) { setPauseMute(false); setBgmDuck(false); restartLevel(game); sfx('start'); }
    else if (inButton(BUTTONS.toTitle, x, y)) { setPauseMute(false); setBgmDuck(false); toTitle(game); sfx('click'); }
    return;
  }
  if (game.mode === 'play' && inButton(BUTTONS.pause, x, y)) { ui(); setPaused(true); return; }
  if (game.mode === 'play' && game.touchSeen && inButton(BUTTONS.fire, x, y)) {
    activePointers.set(event.pointerId, 'fire');
    return;
  }
  if (game.mode === 'play' && game.touchSeen && inButton(BUTTONS.bomb, x, y)) {
    ui();
    input.bomb = true;
    return;
  }
  activePointers.set(event.pointerId, 'climb');
});
const releasePointer = (event) => activePointers.delete(event.pointerId);
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
  ensureAudio();
  if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) {
    if (game.mode === 'play') { setPaused(!game.paused); return; }
  }
  if (game.paused) {
    if (event.code === 'Enter' || event.code === 'Space') setPaused(false);
    else if (event.code === 'KeyR') { setPauseMute(false); setBgmDuck(false); restartLevel(game); sfx('start'); }
    else if (event.code === 'KeyT') { setPauseMute(false); setBgmDuck(false); toTitle(game); sfx('click'); }
    return;
  }
  if (game.mode === 'over') {
    // Enter/Space = Continue while any remain, else Restart Level;
    // C / R / T pick directly. Never falls through to begin(),
    // which would restart the whole run at level 1.
    if (!event.repeat) {
      if (event.code === 'KeyC') doContinue();
      else if (event.code === 'KeyR') doRestartFromOver();
      else if (event.code === 'KeyT') doTitleFromOver();
      else if (event.code === 'Enter' || event.code === 'Space') {
        if (game.continuesLeft > 0) doContinue(); else doRestartFromOver();
      }
    }
    return;
  }
  keys.add(event.code);
  if (event.code === 'KeyM') toggleMute();
  if ((event.code === 'KeyX' || event.code === 'KeyK') && !event.repeat) input.bomb = true;
  if (game.mode === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    game.diff = ['easy', 'normal', 'hard'][Number(event.code.slice(-1)) - 1];
    store.set('sky-shark-diff', game.diff);
  }
  if (event.code === 'KeyL') {
    lang = lang === 'en' ? 'zh' : 'en';
    store.set('sky-shark-lang', lang);
  }
  if ((event.code === 'Space' || event.code === 'Enter') &&
      (game.mode === 'title' || game.mode === 'win')) begin();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

// Gamepad (review fix): standard mapping, polled every frame.
// Left stick up / dpad-up climbs, stick X / dpad L-R throttles,
// A or X fires, B or Y bombs, Start pauses (and starts from the
// title / win screens). Edge detection keeps bomb/pause single-shot.
const padPrev = [];
let padSeen = false;
function pollGamepad() {
  const pad = { climb: false, fire: false, throttle: 0 };
  let pads = [];
  try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { pads = []; }
  const gp = pads && [...pads].find((p) => p && p.connected);
  if (!gp) return pad;
  padSeen = true;
  const btn = (i) => Boolean(gp.buttons[i] && gp.buttons[i].pressed);
  const edge = (i) => btn(i) && !padPrev[i];
  const ax = gp.axes[0] || 0;
  const ay = gp.axes[1] || 0;
  pad.climb = ay < -0.35 || btn(12);
  pad.fire = btn(0) || btn(2); // A / X
  pad.throttle = (ax > 0.35 || btn(15) ? 1 : 0) + (ax < -0.35 || btn(14) ? -1 : 0);
  if ((edge(1) || edge(3)) && game.mode === 'play' && !game.paused) input.bomb = true; // B / Y
  if (edge(9)) { // Start
    ensureAudio();
    if (game.mode === 'play') setPaused(!game.paused);
    else if (game.mode === 'over') {
      if (game.continuesLeft > 0) doContinue(); else doRestartFromOver();
    } else begin();
  }
  for (let i = 0; i < gp.buttons.length; i++) padPrev[i] = btn(i);
  return pad;
}

function pollInput() {
  const pad = pollGamepad();
  input.climb = pointerRole('climb') || keys.has('ArrowUp') || keys.has('KeyW') || pad.climb;
  input.fire = pointerRole('fire') || keys.has('Space') || keys.has('KeyJ') || pad.fire;
  input.throttle = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) +
    (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) + pad.throttle;
  input.throttle = Math.max(-1, Math.min(1, input.throttle));
}

// Tab/app hidden: auto-pause mid-flight and silence everything
// (BGM included) instead of burning fuel in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (game.mode === 'play' && !game.paused) setPaused(true);
    else setPauseMute(true);
  } else if (!game.paused) {
    setPauseMute(false);
  }
});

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
      { x: 612, w: 238, h: 218, kind: 'castle', top: false, y: 348, seed: 7, spin: 0.7 },
      { x: -96, w: 176, h: 196, kind: 'lighthouse', top: false, y: 370, seed: 11, spin: 0 },
      { x: 1080, w: 190, h: 150, kind: 'torii', top: false, y: 416, seed: 23, spin: 0 },
    ];
    game.rings = [0, 1, 2].map((i) => ({
      x: 430 + i * 150, y: 212 - i * 30, r: 30, got: false, missed: false, pulse: i * 1.3,
    }));
    game.birds = [{ x: 560, y: 120, vx: 60, flap: 2, hit: false }];
    game.level = 2; game.shotLv = 3; game.muzzle = 0.05;
    game.bombs = 2; game.chain = 17; game.chainT = 2.2; game.grazes = 9;
    game.bombFlash = 0.3;
    game.foes = [
      { kind: 'imp', x: 500, y: 150, baseY: 150, hp: 1, maxHp: 1, r: 34, w: 84, vx: 95, t: 1, flash: 0, dead: false },
      { kind: 'mine', x: 600, y: 420, baseY: 330, hp: 2, maxHp: 2, r: 36, w: 88, vx: 55, t: 2, flash: 0, dead: false },
      { kind: 'cloud', x: 470, y: 400, baseY: 400, hp: 2, maxHp: 3, r: 46, w: 112, vx: 70, t: 3, flash: 0.1, dead: false },
    ];
    game.touchSeen = true; // cover shot shows the thumb buttons
    game.boss = { kind: 'boss-whale', name: 'CAPTAIN WHALE', hp: 64, maxHp: 110,
      score: 800, x: 765, y: 245, t: 2, atkIn: 9, flash: 0, r: 92 };
    game.bullets = [0, 1, 2, 3].map((i) => ({ x: 345 + i * 88, y: 230 - i * 4, vx: 740, vy: 0 }));
    game.shots = [{ x: 620, y: 200, vx: -255, vy: 30 }, { x: 560, y: 300, vx: -255, vy: -20 }];
    game.booms = [{ x: 565, y: 145, t: 0.12, scale: 1.0 }];
    game.drops = [{ x: 400, y: 330, kind: 'power', t: 1 }];
    game.score = Math.max(game.score, 120);
    game.combo = Math.max(game.combo, 3);
    game.ringsGot = Math.max(game.ringsGot, 4);
    game.distance = Math.max(game.distance, 640);
  } else if (shot === 'continue') {
    // Level-2 checkpoint continue: hull/fuel refilled, banner up,
    // 2 continues left, still on level 2 (never back to level 1).
    startRun(game);
    game.level = 2; game.bossesDown = 1; game.checkpointM = 780;
    game.distance = 780; game.continues = 1; game.continuesLeft = 2;
    game.score = 900;
    game.hull = 3; game.fuel = 100; game.invuln = 2; game.continueT = 2;
    game.continueWhy = 'shot'; game.banner = 'CONTINUE — LEVEL 2';
    game.bannerT = 2; game.ringsGot = 8; game.kills = 19;
    game.plane.y = 250; game.plane.vy = 0;
  } else if (shot === 'gameover' || shot === 'gameover0') {
    // GAME OVER menu on level 2 with continues remaining.
    startRun(game);
    game.level = 2; game.bossesDown = 1; game.checkpointM = 780;
    game.distance = 1230; game.score = 2140; game.kills = 23;
    game.ringsGot = 9; game.hull = 0; game.continuesLeft = 2;
    game.mode = 'over'; game.endReason = 'cloudsea'; game.resultsT = 2;
    if (shot === 'gameover0') game.continuesLeft = 0; // exhausted menu
    game.plane.y = 470;
  } else if (shot === 'fall') {
    // Mid-bounce out of the cloud sea: warning band lit, hull 2,
    // invincibility flashing, -1 HULL banner up.
    startRun(game);
    for (let i = 0; i < 150; i++) {
      step(game, { climb: i % 40 < 18, throttle: 0, fire: i > 60 }, 1 / 60);
      if (game.mode !== 'play') break;
    }
    game.hull = 2; game.invuln = 1.6; game.bounceT = 0.18;
    game.bounceFromY = 482; game.plane.y = 408; game.plane.pitch = -0.22;
    game.banner = '☁ -1 HULL!'; game.bannerT = 1.1;
    game.score = Math.max(game.score, 640);
  } else if (shot === 'pause') {
    // Mid-level-2 pause overlay over a live scene.
    startRun(game);
    for (let i = 0; i < 180; i++) {
      step(game, { climb: i % 40 < 18, throttle: 0, fire: i > 60 }, 1 / 60);
      if (game.mode !== 'play') break;
    }
    game.level = 2; game.bossesDown = 1; game.score = 1730;
    game.kills = 21; game.ringsGot = 9; game.continues = 1;
    game.paused = true;
  } else if (shot === 'warning') {
    // Boss entrance frozen mid-approach: darkened sky, silhouette
    // sliding in from the right, WARNING banner strobing.
    startRun(game);
    game.level = 1; game.distance = 780; game.warnT = 1.9; // early warning: sky already dark (v3)
    game.score = 860; game.ringsGot = 5; game.kills = 11;
    game.plane.y = 250; game.plane.vy = 0;
  } else if (shot === 'clear') {
    startRun(game);
    game.level = 1; game.bossesDown = 1; game.clearLevel = 1; game.clearT = 2.4;
    game.score = 1450; game.ringsGot = 9; game.kills = 17; game.distance = 820;
    game.foes = [{ kind: 'imp', x: 700, y: 140, baseY: 140, hp: 1, maxHp: 1, r: 34, w: 84, vx: 95, t: 1, flash: 0, dead: false }];
    game.booms = [{ x: 760, y: 250, t: 0.15, scale: 1.8 }];
  } else if (shot === 'end') {
    startRun(game);
    game.distance = 2499; game.bossesDown = 3; game.level = 3;
    game.clearLevel = 3; game.clearT = 0.01; game.kills = 41;
    game.ringsGot = 14;
    game.combo = 6;
    game.bestCombo = 8;
    game.score = 640;
    game.fuel = 46;
    prevBest = 900; // staged record this run beats -> NEW BEST shows
    step(game, { climb: true, throttle: 0 }, 0.2);
    game.resultsT = 1.5; // staged screenshot: count-up already landed
    saveBest();
  }
}
if (shot) stageShot();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shot) {
    if (game.paused) {
      pollGamepad(); // Start button must be able to resume
      setEngine(false, 0);
      render(ctx, game, STRINGS[lang], best);
      requestAnimationFrame(frame);
      return;
    }
    pollInput();
    setBgm(game.boss ? 'boss' : 'normal'); // boss fight = hotter loop
    const before = game.mode;
    step(game, input, dt);
    input.bomb = false; // edge-triggered
    for (const ev of game.events) {
      if (ev === 'ring') sfx('ring', game.combo);
      else if (ev === 'shot') sfx('shot');
      else if (ev === 'hit' || ev === 'feather') sfx('hit');
      else if (ev === 'corehit') sfx('corehit');
      else if (ev === 'boom') sfx('boom');
      else if (ev === 'bossdown') sfx('bossdown');
      else if (ev === 'warning') sfx('warning');
      else if (ev === 'power') sfx('power');
      else if (ev === 'bomb') sfx('bomb');
      else if (ev === 'graze') sfx('graze');
      else if (ev.startsWith('hurt')) sfx('hurt');
      else if (ev === 'fall') sfx('hurt');
      else if (ev.startsWith('gameover')) { setBgmDuck(true); sfx('crash'); } // v3: BGM fades out on death
      else if (ev.startsWith('continue')) sfx('power');
      else if (ev === 'win') sfx('win');
    }
    if (before === 'play' && game.mode !== 'play') saveBest();
    setEngine(game.mode === 'play', game.speed);
  } else {
    if (game.mode !== 'over' && game.mode !== 'win') game.t += dt; // menus frozen
    if (game.mode === 'win') game.resultsT = (game.resultsT || 0) + dt;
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
  level: game.level, kills: game.kills, shotLv: game.shotLv,
  bossHp: game.boss ? game.boss.hp : null, clearT: game.clearT,
  bombs: game.bombs, chain: game.chain, grazes: game.grazes, diff: game.diff,
  continues: game.continues, continuesLeft: game.continuesLeft,
  falls: game.falls, gameOvers: game.gameOvers, bounceT: game.bounceT,
  invuln: game.invuln, planeY: Math.round(game.plane.y),
  continueT: game.continueT, paused: game.paused,
  climb: input.climb, fire: input.fire, throttle: input.throttle,
  pointers: [...activePointers.entries()],
  touchSeen: Boolean(game.touchSeen), newBest: Boolean(game.newBest),
  bgm: bgmState(), padSeen,
});
