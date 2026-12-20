// world.js — pure flight+shooter model for SKY SHARK (no DOM).
// Hold to climb, SPACE to shoot rubber-hose sky monsters; star rings
// refuel and chain combo. Three levels, each ends in a boss fight
// (WARNING banner, weak-point core, phase change at half HP —
// patterns studied from Gradius/R-Type/Darius/Cuphead plane stages).
// Power-up capsules upgrade the shot (Gradius), foes arrive in wave
// formations (Darius), the plane hitbox is small and fair (Touhou).
// Steam shmup borrowings: smart bomb + graze/chain scoring
// (Danmaku Unlimited), difficulty select (Sine Mora EX / Sky Force),
// hitstop juice (Jets'n'Guns 2), between-level rewards (Sky Force).
// Fall / death design (advisor consensus, option C, 4/4): falling
// into the cloud sea costs 1 hull and bounces the plane straight
// back to ~40% screen height in 0.35 s — no wait, 1.8 s flashing
// invincibility, nearby enemy bullets cleared, and falling can
// never skip past a fight. Hull zero (or empty fuel) is GAME OVER:
// the menu offers Restart Level, Continue at this level's
// checkpoint (limited to 3 per level, score penalty) or Title.
// There is no infinite in-level respawn, and dying on level 2
// never sends the player back to level 1.
// Pause (Cassim playtest): P / Esc / on-screen button freezes the
// world; the overlay offers resume, restart-this-level and title.

export const VIEW = { w: 960, h: 540 };
export const GOAL_M = 2500;
// Cloud-sea fall line and the bounce that answers it. The warning
// band render.js paints starts at WARN_Y; touching FALL_Y costs
// 1 hull (unless already invincible) and arcs the plane back to
// BOUNCE_Y = 40% of screen height over BOUNCE_T seconds. Every
// fall costs 1 hull — the 1.8 s invincibility is against enemy
// fire and collisions during the recovery, not against the cloud
// sea itself — so holding down re-falls every ~1.8 s and 3 hull
// are gone in under 5 s (acceptance: Game Over within ~12 s).
export const FALL_Y = VIEW.h - 58;
export const WARN_Y = VIEW.h - 118;
export const BOUNCE_Y = Math.round(VIEW.h * 0.4);
export const BOUNCE_T = 0.35;
export const FALL_INVULN = 1.8;
export const CONTINUES_PER_LEVEL = 3;
export const CONTINUE_PENALTY = 300;
export const MISSIONS = [
  { id: 'bronze', rings: 5 },
  { id: 'silver', rings: 12 },
  { id: 'gold', rings: 20 },
];
// Rubber-hose monster roster: distinct HP / behaviour / score.
export const FOES = {
  imp:   { hp: 1, score: 30,  w: 84,  r: 34, vx: 95 },
  mine:  { hp: 2, score: 50,  w: 88,  r: 36, vx: 55 },
  cloud: { hp: 3, score: 70,  w: 112, r: 46, vx: 70 },
  whale: { hp: 6, score: 150, w: 156, r: 58, vx: 38 },
};
// Boss HP tuned by measurement (external-review fix): at the old
// 20/28/38 HP a shotLv3 player melted bosses in ~1–3 s, before
// their phase-2 patterns ever mattered. 92/128/168 reached the
// 8–12 s target but dropped the 200-seed validator to 170 wins, so
// HP settled at 78/110/146 with slightly slower boss fire:
// measured shotLv3 TTK ~5.5 s / ~6.9 s / ~7.6 s (boss 1 gentlest),
// bosses live long enough to show phase 2, and the 200-seed
// validator still wins 200/200. Numbers are in the README.
export const BOSSES = [
  { at: 780,  kind: 'boss-cloud', name: 'STORM KING',    hp: 78,  score: 500 },
  { at: 1680, kind: 'boss-whale', name: 'CAPTAIN WHALE', hp: 110, score: 800 },
  { at: 2420, kind: 'boss-imp',   name: 'IMP MECH',      hp: 146, score: 1200 },
];

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIFFS = {
  easy:   { hp: 0.7,  bossHp: 0.75, shotV: 165, spread: -1, score: 0.8 },
  normal: { hp: 1,    bossHp: 1,    shotV: 178, spread: 0,  score: 1 },
  hard:   { hp: 1.4,  bossHp: 1.35, shotV: 222, spread: 2,  score: 1.5 },
};
export function createGame(seed = 1, diff = 'normal') {
  return {
    mode: 'title', // title | play | over | win
    t: 0, seed, rng: makeRng(seed), diff: DIFFS[diff] ? diff : 'normal',
    plane: { x: 215, y: 250, vy: 0, pitch: 0 },
    speed: 210, distance: 0, fuel: 100, hull: 3, invuln: 0,
    score: 0, combo: 0, bestCombo: 0, ringsGot: 0, ringsMissed: 0,
    islands: [], rings: [], birds: [], particles: [],
    foes: [], bullets: [], shots: [], drops: [], booms: [],
    spawnIn: 3.4, ringIn: 0.8, birdIn: 4, foeIn: 3.2,
    shake: 0, flash: 0, endReason: '', events: [],
    level: 1, bossesDown: 0, boss: null, warnT: 0,
    fireIn: 0, muzzle: 0, shotLv: 1, kills: 0,
    banner: '', bannerT: 0, clearT: 0, clearLevel: 0,
    bombs: 2, chain: 0, chainT: 0, bestChain: 0, grazes: 0, hitstop: 0, bombFlash: 0,
    continues: 0, continuesLeft: CONTINUES_PER_LEVEL,
    continueT: 0, continueWhy: '', checkpointM: 0,
    bounceT: 0, bounceFromY: 0, falls: 0, gameOvers: 0,
    levelStart: { score: 0, ringsGot: 0, kills: 0 },
    paused: false, resultsT: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function spawnIsland(g) {
  const r = g.rng;
  const kind = ['windmill', 'lighthouse', 'torii', 'onsen', 'castle', 'pagoda', 'academy'][Math.floor(r() * 7)];
  const top = r() < 0.42;
  const w = 150 + r() * 130;
  const h = 105 + r() * 105;
  g.islands.push({
    x: VIEW.w + 80, w, h, kind, top,
    y: top ? -30 : VIEW.h - h + 26,
    seed: Math.floor(r() * 1e9), spin: r() * Math.PI * 2,
  });
}

function spawnRing(g) {
  const y = 90 + g.rng() * 330;
  g.rings.push({ x: VIEW.w + 60, y, r: 30, got: false, missed: false, pulse: g.rng() * 6 });
}

function spawnBird(g) {
  g.birds.push({
    x: VIEW.w + 40, y: 80 + g.rng() * 340,
    vx: 55 + g.rng() * 45, flap: g.rng() * 6, hit: false,
  });
}

function addFoe(g, kind, x, y) {
  const f = FOES[kind];
  const hp = Math.max(1, Math.ceil(f.hp * DIFFS[g.diff].hp));
  g.foes.push({ kind, x, y, baseY: y, hp, maxHp: hp, r: f.r, w: f.w,
    vx: f.vx, t: g.rng() * 6, flash: 0, dead: false });
}

// Wave formations (Darius): imp V-wave, mine line, lone cloud/whale.
function spawnWave(g) {
  const r = g.rng();
  const y = 110 + g.rng() * 300;
  if (r < 0.42) {
    for (let i = 0; i < 5; i++) addFoe(g, 'imp', VIEW.w + 60 + Math.abs(i - 2) * 56, y + (i - 2) * 52);
  } else if (r < 0.68) {
    for (let i = 0; i < 3; i++) addFoe(g, 'mine', VIEW.w + 60 + i * 74, y);
  } else if (r < 0.88 || g.level < 2) addFoe(g, 'cloud', VIEW.w + 80, y);
  else addFoe(g, 'whale', VIEW.w + 110, y);
}

function burst(g, x, y, color, n = 14, power = 130) {
  for (let i = 0; i < n; i++) {
    const a = g.rng() * Math.PI * 2;
    const v = power * (0.3 + g.rng() * 0.9);
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.55 + g.rng() * 0.5, max: 1, color, size: 3 + g.rng() * 4,
    });
  }
}

export function startRun(g) {
  const seed = g.seed, diff = g.diff;
  Object.assign(g, createGame(seed, diff));
  g.mode = 'play';
  g.islands.push({ x: 620, w: 230, h: 210, kind: 'windmill', top: false, y: VIEW.h - 184, seed: 7, spin: 0.6 });
  g.islands.push({ x: 1440, w: 190, h: 190, kind: 'lighthouse', top: false, y: VIEW.h - 164, seed: 11, spin: 0 });
  for (let i = 0; i < 3; i++) {
    g.rings.push({ x: 520 + i * 170, y: 215 - i * 34, r: 30, got: false, missed: false, pulse: i });
  }
  g.banner = 'LEVEL 1'; g.bannerT = 2;
  g.events.push('start');
}

function hurt(g, why) {
  if (g.invuln > 0 || g.mode !== 'play' || g.clearT > 0) return;
  g.hull -= 1;
  g.invuln = 1.4;
  g.shake = 9;
  g.flash = 0.35;
  g.combo = 0;
  g.chain = 0; g.chainT = 0; // taking a hit breaks the chain
  if (g.shotLv > 1) g.shotLv -= 1; // hit = lose one power level
  burst(g, g.plane.x, g.plane.y, '#FF7F50', 18, 170);
  g.events.push('hurt:' + why);
  if (g.hull <= 0) gameOver(g, why);
}

// GAME OVER: hull zero or empty fuel ends the run where it stands.
// The scene freezes behind the menu (particles keep drifting); the
// level, score and remaining continues are preserved for the menu
// choices. Nothing respawns on its own any more.
function gameOver(g, why) {
  g.mode = 'over';
  g.endReason = why;
  g.resultsT = 0; // menu-age clock: main.js ignores stray inputs
  g.gameOvers += 1;
  g.bounceT = 0;
  g.shake = 0; // GAME OVER menu must be rock-stable, no jitter
  g.flash = 0;
  g.hitstop = 0;
  g.combo = 0;
  g.chain = 0; g.chainT = 0;
  burst(g, g.plane.x, g.plane.y, '#FF7F50', 42, 250);
  burst(g, g.plane.x, g.plane.y, '#FFD166', 26, 190);
  g.booms.push({ x: g.plane.x, y: g.plane.y, t: 0, scale: 1.6 });
  g.events.push('gameover:' + why);
}

// Cloud-sea fall (option C): -1 hull, instant bounce back to 40%
// height over 0.35 s, 1.8 s flashing invincibility, nearby enemy
// bullets cleared so the recovery line is fair. No waiting, no
// checkpoint teleport, and the bounce returns the plane INTO the
// fight, so falling under a boss or island never skips it. The
// cloud sea always collects its 1 hull, even mid-invincibility:
// the flashing window protects the bounce arc from enemy fire and
// island collisions, it is not a licence to skim the sea. Holding
// down therefore burns 3 hull in under 5 s.
function fallBounce(g) {
  const plane = g.plane;
  plane.y = FALL_Y;
  g.falls += 1;
  let cleared = 0;
  g.shots = g.shots.filter((s) => {
    const near = Math.hypot(s.x - plane.x, s.y - plane.y) < 280;
    if (near) { cleared += 1; burst(g, s.x, s.y, '#FFD166', 4, 90); }
    return !near;
  });
  g.hull -= 1;
  g.invuln = FALL_INVULN;
  g.shake = 10;
  g.flash = 0.4;
  g.combo = 0;
  g.chain = 0; g.chainT = 0;
  if (g.shotLv > 1) g.shotLv -= 1;
  burst(g, plane.x, plane.y, '#FF7F50', 22, 190);
  g.banner = '☁ -1 HULL!';
  g.bannerT = 1.1;
  g.events.push('fall');
  if (g.hull <= 0) { gameOver(g, 'cloudsea'); return; }
  if (cleared > 0) g.events.push('fallclear:' + cleared);
  g.bounceT = BOUNCE_T;
  g.bounceFromY = FALL_Y;
  plane.vy = 0;
  plane.pitch = -0.3;
}

// Continue from the GAME OVER menu: back at this level's
// checkpoint (boss entry during a boss fight, boss reset to full
// HP; otherwise the level start), hull/fuel refilled, chain reset,
// score pays CONTINUE_PENALTY, 2 s invincibility. Limited to
// CONTINUES_PER_LEVEL per level; exhausted continues refuse here
// and the menu disables the button. Never back to level 1.
export function continueRun(g) {
  if (g.mode !== 'over' || g.continuesLeft <= 0) return false;
  const why = g.endReason;
  const bossGate = BOSSES[g.bossesDown];
  const atBoss = Boolean(g.boss || g.warnT > 0);
  g.continuesLeft -= 1;
  g.continues += 1;
  g.mode = 'play';
  g.score = Math.max(0, g.score - CONTINUE_PENALTY);
  g.combo = 0;
  g.chain = 0; g.chainT = 0;
  g.hull = 3;
  g.fuel = 100;
  g.invuln = 2;
  g.continueT = 2;
  g.continueWhy = why;
  g.speed = 210;
  g.plane.x = 215; g.plane.y = 250; g.plane.vy = 0; g.plane.pitch = 0;
  g.distance = atBoss && bossGate ? bossGate.at : g.checkpointM;
  g.boss = null;
  g.warnT = 0;
  g.foes.length = 0;
  g.shots.length = 0;
  g.bullets.length = 0;
  g.birds.length = 0;
  g.drops.length = 0;
  g.islands = g.islands.filter((i) => i.x > 520);
  g.foeIn = Math.max(g.foeIn, 2.4);
  g.ringIn = Math.min(g.ringIn, 0.8);
  g.shake = 12;
  g.flash = 0.4;
  g.banner = 'CONTINUE — LEVEL ' + g.level;
  g.bannerT = 2;
  burst(g, g.plane.x, g.plane.y, '#FFD166', 34, 220);
  g.events.push('continue:' + why);
  return true;
}

// Menu actions (pause + GAME OVER share them). Restart replays the
// current level from its start: boss progress for this level
// resets, earlier levels stay cleared, and score/rings/kills roll
// back to the level-start snapshot so a restart cannot farm them.
// From GAME OVER it also refills this level's continues; from the
// pause menu it does not (pausing is not a way to buy continues).
// Title returns to the title screen.
export function restartLevel(g, refillContinues = false) {
  g.paused = false;
  g.mode = 'play';
  if (refillContinues) g.continuesLeft = CONTINUES_PER_LEVEL;
  g.score = g.levelStart.score;
  g.ringsGot = g.levelStart.ringsGot;
  g.kills = g.levelStart.kills;
  g.shotLv = 1;
  g.bossesDown = g.level - 1;
  g.boss = null;
  g.warnT = 0;
  g.clearT = 0;
  g.bounceT = 0;
  g.distance = g.checkpointM;
  g.hull = 3;
  g.fuel = 100;
  g.invuln = 2;
  g.speed = 210;
  g.plane.x = 215; g.plane.y = 250; g.plane.vy = 0; g.plane.pitch = 0;
  g.combo = 0; g.chain = 0; g.chainT = 0;
  g.foes.length = 0; g.shots.length = 0; g.bullets.length = 0;
  g.birds.length = 0; g.drops.length = 0;
  g.islands = g.islands.filter((i) => i.x > 520);
  g.foeIn = Math.max(g.foeIn, 2.4);
  g.banner = 'LEVEL ' + g.level;
  g.bannerT = 2;
  g.events.push('restart');
}

export function toTitle(g) {
  g.paused = false;
  g.mode = 'title';
  g.boss = null;
  g.warnT = 0;
  g.clearT = 0;
  g.events.push('title');
}

function endRun(g, mode, reason) {
  g.shake = 0; g.flash = 0; g.hitstop = 0; // results screen stable
  g.mode = mode;
  g.endReason = reason;
  g.resultsT = 0; // results score count-up clock (render.js)
  // The final boss gate sits at 2420 m and distance pauses during
  // the fight, so a win used to report "2420 / 2500 M" — as if the
  // shark fell short. Beating IMP MECH IS reaching home: the win
  // screen (and HUD) now show the goal actually reached, 2500/2500.
  if (mode === 'win') g.distance = Math.max(g.distance, GOAL_M);
  g.score += Math.round(g.fuel) * 2 + g.hull * 150;
  burst(g, g.plane.x + 60, g.plane.y, '#FFD166', 40, 220);
  g.events.push(mode);
}

export function chainMult(g) { return 1 + Math.min(4, Math.floor(g.chain / 8)); }
function killFoe(g, foe) {
  foe.dead = true;
  g.kills += 1;
  g.chain += 1; g.chainT = 3.6; // retest: a little more chain slack
  g.bestChain = Math.max(g.bestChain, g.chain);
  g.score += Math.round(FOES[foe.kind].score * chainMult(g) * DIFFS[g.diff].score);
  g.hitstop = Math.max(g.hitstop, 0.028); // hitstop juice
  g.booms.push({ x: foe.x, y: foe.y, t: 0, scale: foe.w / 110 });
  burst(g, foe.x, foe.y, '#FFD166', 16, 180);
  g.shake = Math.max(g.shake, 3);
  g.events.push('boom');
  const roll = g.rng();
  if (roll < 0.30 && g.shotLv < 3) g.drops.push({ x: foe.x, y: foe.y, kind: 'power', t: 0 });
  else if (roll < 0.55) g.drops.push({ x: foe.x, y: foe.y, kind: 'star', t: 0 });
}

function bossDown(g) {
  const b = g.boss;
  g.score += Math.round(b.score * DIFFS[g.diff].score);
  g.bombs = Math.min(3, g.bombs + 1); // between-level reward
  g.hitstop = Math.max(g.hitstop, 0.12);
  g.fuel = Math.min(100, g.fuel + 40);
  g.hull = Math.min(3, g.hull + 1); // checkpoint heal
  g.kills += 1;
  for (let i = 0; i < 5; i++) {
    g.booms.push({ x: b.x + (g.rng() - 0.5) * 190, y: b.y + (g.rng() - 0.5) * 170,
      t: -i * 0.14, scale: 1.5 + g.rng() });
  }
  burst(g, b.x, b.y, '#FF7F50', 46, 260);
  g.shake = 0; // MISSION COMPLETE screen: no shake
  g.boss = null;
  g.shots.length = 0;
  g.bossesDown += 1;
  g.clearLevel = g.level;
  g.clearT = 3; // MISSION COMPLETE screen, then next level / win
  g.events.push('bossdown');
}

function stepBoss(g, dt) {
  const b = g.boss;
  b.t += dt;
  b.flash = Math.max(0, b.flash - dt);
  const phase2 = b.hp <= b.maxHp / 2;
  let tx = 745;
  if (b.kind === 'boss-imp' && phase2) tx = 745 - Math.max(0, Math.sin(b.t * 0.9)) * 330;
  b.x += (tx - b.x) * Math.min(1, dt * 1.6);
  b.y = 265 + Math.sin(b.t * (phase2 ? 1.5 : 0.95)) * 118;
  b.atkIn -= dt;
  if (b.atkIn <= 0) {
    b.atkIn = phase2 ? 2.3 : 2.7;
    b.atkCount = (b.atkCount || 0) + 1;
    const base = Math.atan2(g.plane.y - b.y, g.plane.x - b.x);
    // Boss 2/3 phase 2 alternates the aimed fan with a radial
    // ring-burst (external-review variety fix). The ring leaves a
    // deliberate gap on the player's bearing, so it reads as a
    // dodge-through-the-gap pattern, not an unavoidable wall.
    const ringBurst = phase2 && b.kind !== 'boss-cloud' && b.atkCount % 2 === 0;
    if (ringBurst) {
      const spokes = b.kind === 'boss-imp' ? 14 : 12;
      const v = b.kind === 'boss-imp' ? 128 : 116;
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 + b.t * 0.35;
        let gap = Math.abs(((a - base) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (gap < 0.55) continue; // the fair gap, aimed at the player
        g.shots.push({ x: b.x - 34, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grazed: false });
      }
      g.events.push('bossring');
    } else {
      const n = Math.max(2, (phase2 ? 5 : 3) + DIFFS[g.diff].spread);
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.21;
        const v = DIFFS[g.diff].shotV;
        g.shots.push({ x: b.x - 70, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grazed: false });
      }
      g.events.push('bossshot');
    }
    if (b.kind === 'boss-whale' && g.foes.length < 3) { // summon minions
      addFoe(g, 'imp', b.x - 40, b.y - 120);
      addFoe(g, 'imp', b.x - 40, b.y + 120);
    }
  }
  // Retest anti-wall: a P capsule drifts out of the boss every
  // ~9 s while the player is below max power, so a hit that drops
  // the shot level mid-fight can be recovered instead of grinding
  // the boss down at single-shot pace. One capsule at a time.
  b.dropIn = (b.dropIn === undefined ? 5 : b.dropIn) - dt;
  if (b.dropIn <= 0) {
    b.dropIn = 9;
    if (g.shotLv < 3 && !g.drops.some((d) => d.kind === 'power')) {
      g.drops.push({ x: b.x - 80, y: b.y, kind: 'power', t: 0 });
      g.events.push('bosscapsule');
    }
  }
  if (Math.hypot(g.plane.x - b.x, g.plane.y - b.y) < 96) hurt(g, 'boss');
}

// input: { climb:boolean, throttle:-1|0|1, fire:boolean }
export function step(g, input, dt) {
  g.events.length = 0;
  if (g.paused) return g; // frozen: no timers, no motion, no fuel burn
  if (g.mode === 'over' || g.mode === 'win') {
    // Menu/results: background fully frozen, no shake/jitter ever.
    g.shake = 0; g.flash = 0;
    g.resultsT = (g.resultsT || 0) + dt;
    return g;
  }
  g.t += dt;
  for (const p of g.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  for (const b of g.booms) b.t += dt;
  g.booms = g.booms.filter((b) => b.t < 0.55);
  g.shake = Math.max(0, g.shake - dt * 26);
  g.flash = Math.max(0, g.flash - dt);
  g.muzzle = Math.max(0, g.muzzle - dt);
  g.bannerT = Math.max(0, g.bannerT - dt);
  g.continueT = Math.max(0, g.continueT - dt);
  if (g.mode === 'win' || g.mode === 'over') g.resultsT = (g.resultsT || 0) + dt;
  if (g.mode !== 'play') return g;
  g.bombFlash = Math.max(0, g.bombFlash - dt);
  if (g.hitstop > 0) { g.hitstop -= dt; dt *= 0.12; } // freeze-frame juice
  if (g.chainT > 0) { g.chainT -= dt; if (g.chainT <= 0) g.chain = 0; }
  // Smart bomb (Danmaku Unlimited): clears bullets, heavy damage,
  // limited stock, halves the chain so it is a real decision.
  if (input.bomb && g.bombs > 0 && g.clearT <= 0) {
    g.bombs -= 1;
    g.chain = Math.floor(g.chain / 2);
    g.bombFlash = 0.45; g.shake = 13; g.hitstop = Math.max(g.hitstop, 0.08);
    g.score += g.shots.length * 10;
    for (const s of g.shots) burst(g, s.x, s.y, '#FFD166', 4, 90);
    g.shots.length = 0;
    for (const foe of [...g.foes]) {
      foe.hp -= 3; foe.flash = 0.15;
      if (foe.hp <= 0 && !foe.dead) killFoe(g, foe);
    }
    g.foes = g.foes.filter((f) => !f.dead);
    if (g.boss) {
      g.boss.hp -= 14; g.boss.flash = 0.15; // scaled with boss HP retune
      burst(g, g.boss.x, g.boss.y, '#FFD166', 30, 240);
      if (g.boss.hp <= 0) bossDown(g);
    }
    g.banner = 'BOMB!'; g.bannerT = 1;
    g.events.push('bomb');
    if (g.mode !== 'play') return g;
  }

  // MISSION COMPLETE pause: world holds, banner shows, then advance.
  if (g.clearT > 0) {
    g.clearT -= dt;
    if (g.clearT <= 0) {
      if (g.bossesDown >= 3) { endRun(g, 'win', 'lighthouse'); return g; }
      g.level = g.bossesDown + 1;
      g.checkpointM = g.distance; // continue/restart return here
      g.continuesLeft = CONTINUES_PER_LEVEL; // fresh 3 per level
      g.levelStart = { score: g.score, ringsGot: g.ringsGot, kills: g.kills };
      g.banner = 'LEVEL ' + g.level; g.bannerT = 2;
      g.events.push('level');
    }
    return g;
  }

  const plane = g.plane;
  g.speed = clamp(g.speed + input.throttle * 190 * dt, 140, 330);
  const burn = (3.0 + Math.max(0, g.speed - 200) / 34) * (g.boss ? 0.55 : 1);
  g.fuel = Math.max(0, g.fuel - burn * dt);
  if (g.fuel <= 0) { gameOver(g, 'fuel'); return g; }

  if (g.bounceT > 0) {
    // Cloud-sea bounce: ease-out arc from the fall line back to
    // 40% height in exactly BOUNCE_T seconds. The world keeps
    // scrolling and the player keeps shooting — no wait state —
    // only climb input is overridden until the arc lands.
    g.bounceT = Math.max(0, g.bounceT - dt);
    const p = 1 - g.bounceT / BOUNCE_T;
    const ease = 1 - (1 - p) * (1 - p);
    plane.y = g.bounceFromY + (BOUNCE_Y - g.bounceFromY) * ease;
    plane.vy = -320 * (1 - p);
    plane.pitch = -0.3 + p * 0.18;
    if (g.bounceT <= 0) { plane.y = BOUNCE_Y; plane.vy = -120; }
  } else {
    const lift = input.climb ? -780 : 540;
    plane.vy = clamp(plane.vy + lift * dt, -285, 305);
    plane.y += plane.vy * dt;
    plane.pitch = clamp(plane.vy / 900, -0.38, 0.42);
    if (plane.y < 46) { plane.y = 46; plane.vy = Math.max(plane.vy, 0); }
    if (plane.y > FALL_Y) {
      fallBounce(g);
      if (g.mode !== 'play') return g; // fall spent the last hull
    }
  }
  g.invuln = Math.max(0, g.invuln - dt);

  // Boss gate: WARNING, then the boss; distance pauses during fight.
  const next = BOSSES[g.bossesDown];
  if (!g.boss && next && g.distance >= next.at) {
    if (g.warnT === 0) { g.warnT = 2.2; g.events.push('warning'); }
    g.warnT -= dt;
    if (g.warnT <= 0) {
      const bhp = Math.round(next.hp * DIFFS[g.diff].bossHp);
      g.boss = { ...next, hp: bhp, maxHp: bhp, x: VIEW.w + 160, y: 265, t: 0,
        atkIn: 1.6, flash: 0, r: 92, dropIn: 5 };
      g.warnT = 0;
      // Retest anti-wall: nobody faces a boss at single-shot Lv1.
      // Arriving under-powered (or respawning at the boss gate
      // after hits stripped the shot level) floors the shot at
      // Lv2 twin fire for the fight; capsules can still raise it.
      if (g.shotLv < 2) {
        g.shotLv = 2;
        g.banner = 'POWER UP!'; g.bannerT = 1.2;
        g.events.push('power');
      }
      g.events.push('boss');
    }
  }
  if (!g.boss && g.warnT === 0) g.distance += (g.speed / 3.2) * dt;
  if (g.distance >= GOAL_M && g.bossesDown >= 3) { endRun(g, 'win', 'lighthouse'); return g; }

  const scroll = g.speed * dt * (g.boss ? 0.22 : 1);
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) { spawnIsland(g); g.spawnIn = 4.8 + g.rng() * 2.6; }
  // Star rings pause during boss fights (retest): the arena stays
  // readable and rings stop competing with boss patterns for the
  // player's line. Rings already on screen keep drifting.
  if (!g.boss) {
    g.ringIn -= dt;
    if (g.ringIn <= 0) { spawnRing(g); g.ringIn = 1.9 + g.rng() * 1.7; }
  }
  g.birdIn -= dt;
  if (g.birdIn <= 0) { spawnBird(g); g.birdIn = 4.4 + g.rng() * 3.8; }
  if (!g.boss) {
    g.foeIn -= dt;
    if (g.foeIn <= 0) { spawnWave(g); g.foeIn = 3.6 + g.rng() * 2.4 - g.level * 0.35; }
  }

  // --- Shooting: SPACE / FIRE, rate-limited, power levels 1-3 ---
  g.fireIn -= dt;
  if (input.fire && g.fireIn <= 0) {
    g.fireIn = 0.14;
    g.muzzle = 0.05;
    const bx = plane.x + 82, by = plane.y + 4;
    const vy = plane.pitch * 160;
    if (g.shotLv === 1) g.bullets.push({ x: bx, y: by, vx: 740, vy });
    else if (g.shotLv === 2) {
      g.bullets.push({ x: bx, y: by - 13, vx: 740, vy });
      g.bullets.push({ x: bx, y: by + 13, vx: 740, vy });
    } else {
      for (const s of [-0.13, 0, 0.13]) {
        g.bullets.push({ x: bx, y: by, vx: Math.cos(s) * 740, vy: vy + Math.sin(s) * 740 });
      }
      // Option follower (Gradius) fires from above the plane.
      g.bullets.push({ x: plane.x + 30, y: plane.y - 62, vx: 740, vy: 0 });
    }
    g.events.push('shot');
  }
  for (const b of g.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
  g.bullets = g.bullets.filter((b) => b.x < VIEW.w + 40 && b.y > -30 && b.y < VIEW.h + 30);

  for (const isle of g.islands) {
    isle.x -= scroll;
    isle.spin += dt * 0.9;
    const cx = isle.x + isle.w / 2;
    const cy = isle.top ? isle.y + isle.h * 0.32 : isle.y + isle.h * 0.42;
    const rx = isle.w * 0.46, ry = isle.h * 0.52;
    const dx = (plane.x - cx) / rx, dy = (plane.y - cy) / ry;
    if (!g.boss && dx * dx + dy * dy < 0.6) hurt(g, 'island');
    if (g.mode !== 'play') return g;
  }
  g.islands = g.islands.filter((i) => i.x + i.w > -90);

  for (const ring of g.rings) {
    ring.x -= scroll;
    ring.pulse += dt * 4;
    if (!ring.got && !ring.missed) {
      const d = Math.hypot(plane.x - ring.x, plane.y - ring.y);
      if (d < ring.r + 16) {
        ring.got = true;
        g.ringsGot += 1;
        g.combo += 1;
        g.bestCombo = Math.max(g.bestCombo, g.combo);
        g.score += 10 * g.combo;
        g.fuel = Math.min(100, g.fuel + 5);
        burst(g, ring.x, ring.y, '#FFD166', 16, 150);
        g.events.push('ring');
      } else if (ring.x < plane.x - 46) {
        ring.missed = true;
        g.ringsMissed += 1;
        if (g.combo > 0) g.events.push('comboLost');
        g.combo = 0;
      }
    }
  }
  g.rings = g.rings.filter((r) => r.x > -70 && !r.got);

  for (const bird of g.birds) {
    bird.x -= scroll + bird.vx * dt;
    bird.flap += dt * 11;
    bird.y += Math.sin(bird.flap * 0.7) * 26 * dt;
    if (!bird.hit && Math.hypot(plane.x - bird.x, plane.y - bird.y) < 24) {
      bird.hit = true;
      hurt(g, 'bird');
      if (g.mode !== 'play') return g;
    }
  }
  g.birds = g.birds.filter((b) => b.x > -50 && !b.hit);

  // --- Monsters: sine swoop (imp/cloud), marching bob (mine),
  //     slow tank drift (whale). Small fair plane hitbox r=18. ---
  for (const foe of g.foes) {
    foe.t += dt;
    foe.flash = Math.max(0, foe.flash - dt);
    foe.x -= scroll * 0.55 + foe.vx * dt;
    const amp = foe.kind === 'imp' ? 62 : foe.kind === 'cloud' ? 84 : foe.kind === 'mine' ? 16 : 26;
    const frq = foe.kind === 'mine' ? 5.2 : foe.kind === 'whale' ? 0.9 : 2.1;
    foe.y = foe.baseY + Math.sin(foe.t * frq) * amp;
    if (Math.hypot(plane.x - foe.x, plane.y - foe.y) < foe.r * 0.72 + 18) {
      killFoe(g, foe);
      hurt(g, 'foe');
      if (g.mode !== 'play') return g;
    }
  }
  if (g.boss) stepBoss(g, dt);
  if (g.mode !== 'play') return g;

  // Bullets vs birds / foes / boss weak-point core (x2 damage).
  for (const b of g.bullets) {
    for (const bird of g.birds) {
      if (!bird.hit && Math.hypot(b.x - bird.x, b.y - bird.y) < 30) {
        bird.hit = true; b.x = VIEW.w + 99;
        g.score += 20; g.kills += 1;
        burst(g, bird.x, bird.y, '#FFF6E5', 14, 120); // feather burst
        g.events.push('feather');
      }
    }
    for (const foe of g.foes) {
      if (!foe.dead && Math.hypot(b.x - foe.x, b.y - foe.y) < foe.r) {
        b.x = VIEW.w + 99;
        foe.hp -= 1; foe.flash = 0.12;
        burst(g, foe.x, foe.y, '#FFD166', 6, 110);
        g.events.push('hit');
        if (foe.hp <= 0) killFoe(g, foe);
      }
    }
    if (g.boss && Math.hypot(b.x - g.boss.x, b.y - g.boss.y) < g.boss.r) {
      const core = Math.hypot(b.x - (g.boss.x - 34), b.y - g.boss.y) < 34;
      b.x = VIEW.w + 99;
      g.boss.hp -= core ? 2 : 1;
      g.boss.flash = 0.1;
      burst(g, g.boss.x - 40, g.boss.y, core ? '#FFD166' : '#FFF6E5', core ? 12 : 6, 140);
      g.events.push(core ? 'corehit' : 'hit');
      if (g.boss.hp <= 0) { bossDown(g); break; }
    }
  }
  g.bullets = g.bullets.filter((b) => b.x < VIEW.w + 40);
  g.foes = g.foes.filter((f) => !f.dead && f.x > -120);
  g.birds = g.birds.filter((b) => !b.hit);

  // Enemy shots vs plane (fair small hitbox).
  for (const s of g.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    const sd = Math.hypot(plane.x - s.x, plane.y - s.y);
    if (sd < 20) {
      s.x = -999;
      hurt(g, 'shot');
      if (g.mode !== 'play') return g;
    } else if (!s.grazed && sd < 48) {
      // Graze (Danmaku Unlimited): skim bullets for score + chain
      // time. Retest: reward doubled and the chain floor raised so
      // deliberate grazing is worth the risk it asks for.
      s.grazed = true;
      g.grazes += 1;
      g.chainT = Math.max(g.chainT, 2.2);
      g.score += 10 * chainMult(g);
      burst(g, plane.x + 26, plane.y - 18, '#FFD166', 5, 80);
      g.events.push('graze');
    }
  }
  g.shots = g.shots.filter((s) => s.x > -60 && s.y > -60 && s.y < VIEW.h + 60);

  // Drops: power capsule upgrades shot, star refuels.
  for (const d of g.drops) {
    d.t += dt;
    d.x -= scroll * 0.7 + 34 * dt;
    d.y += Math.sin(d.t * 4) * 22 * dt;
    if (Math.hypot(plane.x - d.x, plane.y - d.y) < 46) {
      d.x = -999;
      if (d.kind === 'power') {
        g.shotLv = Math.min(3, g.shotLv + 1);
        g.score += 100;
        g.banner = 'POWER UP!'; g.bannerT = 1.2;
        g.events.push('power');
      } else {
        g.fuel = Math.min(100, g.fuel + 12);
        g.score += 25;
        g.events.push('ring');
      }
      burst(g, plane.x + 30, plane.y, '#FFD166', 14, 130);
    }
  }
  g.drops = g.drops.filter((d) => d.x > -60);

  if (g.rng() < 0.55) {
    g.particles.push({
      x: plane.x - 52, y: plane.y + 8, vx: -90 - g.speed * 0.25, vy: 14,
      life: 0.5, max: 0.5, color: 'rgba(255,255,255,0.75)', size: 4 + g.rng() * 4,
    });
  }
  return g;
}

export function missionTier(g) {
  let tier = null;
  for (const m of MISSIONS) if (g.ringsGot >= m.rings) tier = m.id;
  return tier;
}

export function instruments(g) {
  return {
    altFt: Math.round((VIEW.h - g.plane.y) * 9),
    speedKt: Math.round(g.speed * 0.62),
    heading: Math.round(90 + g.plane.pitch * 38),
    distM: Math.floor(g.distance),
  };
}
