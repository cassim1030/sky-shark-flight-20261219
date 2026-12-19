// SKY SHARK — the sortie simulation, kept free of DOM and canvas so it
// can be flown headlessly by the balance validator. The shark-plane
// climbs while the button is held and sinks when released; pushing the
// throttle shortens the 2600 m run to the lighthouse but drinks fuel.
// Star rings top the tank up and build a combo, floating isles and
// gulls take hull plates off.

export const VIEW = { w: 960, h: 540 };
export const GOAL_M = 2600;

// Medal ladder, checked from the lowest rung upward.
export const MISSIONS = [
  { id: 'bronze', rings: 5 },
  { id: 'silver', rings: 12 },
  { id: 'gold', rings: 20 },
];

// Every tuning knob in one table, so a balance pass touches one place.
const TUNE = {
  planeHomeX: 215,
  planeHomeY: 250,
  cruiseSpeed: 210,
  slowest: 140,
  fastest: 330,
  throttleRate: 190,
  idleBurn: 3.0,
  burnPerSpeed: 34,
  burnFreeUntil: 200,
  climbAccel: -780,
  sinkAccel: 540,
  riseCap: -285,
  fallCap: 305,
  ceilingY: 46,
  floorMargin: 58,
  metresPerSpeed: 3.2,
  ringRadius: 30,
  ringCatchSlack: 16,
  ringPassSlack: 46,
  ringFuel: 5,
  ringPoints: 10,
  birdCatch: 27,
  hurtGrace: 1.4,
  gravityOnSparks: 260,
};

const ISLE_KINDS = ['windmill', 'lighthouse', 'torii', 'onsen', 'castle', 'pagoda', 'academy'];

const between = (value, low, high) => (value < low ? low : value > high ? high : value);

// xorshift32: tiny, fast, and identical on every machine, which is what
// makes a seed reproduce the same sky for the validator and screenshots.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state ^ (state << 13)) >>> 0;
    state ^= state >> 17;
    state = (state ^ (state << 5)) >>> 0;
    return state / 4294967296;
  };
}

// A fresh sortie sitting on the title screen.
export function createGame(seed = 1) {
  return {
    mode: 'title',
    t: 0,
    seed,
    rng: makeRng(seed),
    plane: { x: TUNE.planeHomeX, y: TUNE.planeHomeY, vy: 0, pitch: 0 },
    speed: TUNE.cruiseSpeed,
    distance: 0,
    fuel: 100,
    hull: 3,
    invuln: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    ringsGot: 0,
    ringsMissed: 0,
    islands: [],
    rings: [],
    birds: [],
    particles: [],
    spawnIn: 1.2,
    ringIn: 0.8,
    birdIn: 4,
    shake: 0,
    flash: 0,
    endReason: '',
    events: [],
  };
}

// --- Spawners ---------------------------------------------------------
// Each one draws from the shared rng in a fixed order; that order is
// part of the seeded sky, so keep it stable when editing.

function addIsland(game) {
  const roll = game.rng;
  const kind = ISLE_KINDS[Math.floor(roll() * ISLE_KINDS.length)];
  const hangsFromTop = roll() < 0.42;
  const width = 150 + roll() * 130;
  const height = 105 + roll() * 105;
  game.islands.push({
    x: VIEW.w + 80,
    w: width,
    h: height,
    kind,
    top: hangsFromTop,
    y: hangsFromTop ? -30 : VIEW.h - height + 26,
    seed: Math.floor(roll() * 1e9),
    spin: roll() * Math.PI * 2,
  });
}

function addRing(game) {
  const centreY = 90 + game.rng() * 330;
  game.rings.push({
    x: VIEW.w + 60,
    y: centreY,
    r: TUNE.ringRadius,
    got: false,
    missed: false,
    pulse: game.rng() * 6,
  });
}

function addBird(game) {
  game.birds.push({
    x: VIEW.w + 40,
    y: 80 + game.rng() * 340,
    vx: 55 + game.rng() * 45,
    flap: game.rng() * 6,
    hit: false,
  });
}

// A spray of sparks for ring catches, scrapes and the finale.
function sparkBurst(game, originX, originY, colour, count = 14, power = 130) {
  for (let i = 0; i < count; i += 1) {
    const angle = game.rng() * Math.PI * 2;
    const velocity = power * (0.3 + game.rng() * 0.9);
    game.particles.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 30,
      life: 0.55 + game.rng() * 0.5,
      max: 1,
      color: colour,
      size: 3 + game.rng() * 4,
    });
  }
}

// Reset in place (callers keep their reference) and dress the opening:
// a windmill isle low ahead, the lighthouse behind it, three rings
// arcing up so the first seconds teach the climb.
export function startRun(game) {
  Object.assign(game, createGame(game.seed));
  game.mode = 'play';
  game.islands.push(
    { x: 620, w: 230, h: 210, kind: 'windmill', top: false, y: VIEW.h - 184, seed: 7, spin: 0.6 },
    { x: 1080, w: 190, h: 190, kind: 'lighthouse', top: false, y: VIEW.h - 164, seed: 11, spin: 0 },
  );
  for (let i = 0; i < 3; i += 1) {
    game.rings.push({
      x: 520 + i * 170,
      y: 215 - i * 34,
      r: TUNE.ringRadius,
      got: false,
      missed: false,
      pulse: i,
    });
  }
  game.events.push('start');
}

function finishRun(game, outcome, reason) {
  game.mode = outcome;
  game.endReason = reason;
  if (outcome === 'win') {
    // Leftover fuel and intact hull plates convert to bonus points.
    game.score += Math.round(game.fuel) * 2 + game.hull * 150;
    sparkBurst(game, game.plane.x + 60, game.plane.y, '#FFD166', 40, 220);
  } else {
    sparkBurst(game, game.plane.x, game.plane.y, '#FF7F50', 42, 240);
    game.shake = 14;
  }
  game.events.push(outcome);
}

// One scrape costs a hull plate, breaks the combo and buys a short
// grace window so a single isle cannot shred the plane in one pass.
function takeDamage(game, cause) {
  if (game.invuln > 0 || game.mode !== 'play') return;
  game.hull -= 1;
  game.invuln = TUNE.hurtGrace;
  game.shake = 9;
  game.flash = 0.35;
  game.combo = 0;
  sparkBurst(game, game.plane.x, game.plane.y, '#FF7F50', 18, 170);
  game.events.push('hurt:' + cause);
  if (game.hull <= 0) finishRun(game, 'crash', cause);
}

// --- Per-frame update -------------------------------------------------

function ageParticles(game, dt) {
  const alive = [];
  for (const spark of game.particles) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vy += TUNE.gravityOnSparks * dt;
    spark.life -= dt;
    if (spark.life > 0) alive.push(spark);
  }
  game.particles = alive;
  game.shake = Math.max(0, game.shake - dt * 26);
  game.flash = Math.max(0, game.flash - dt);
}

// Throttle and tank: every knot past the free band costs extra fuel,
// which is the whole risk/reward of racing the sunset. Returns false
// when the tank ran dry and the sortie ended.
function burnFuel(game, input, dt) {
  game.speed = between(
    game.speed + input.throttle * TUNE.throttleRate * dt,
    TUNE.slowest,
    TUNE.fastest,
  );
  const extra = Math.max(0, game.speed - TUNE.burnFreeUntil) / TUNE.burnPerSpeed;
  game.fuel = Math.max(0, game.fuel - (TUNE.idleBurn + extra) * dt);
  if (game.fuel > 0) return true;
  finishRun(game, 'crash', 'fuel');
  return false;
}

// Hold to climb, release to sink. The ceiling is soft; the cloud sea
// at the bottom is not. Returns false when the plane ditched.
function flyPlane(game, input, dt) {
  const plane = game.plane;
  const accel = input.climb ? TUNE.climbAccel : TUNE.sinkAccel;
  plane.vy = between(plane.vy + accel * dt, TUNE.riseCap, TUNE.fallCap);
  plane.y += plane.vy * dt;
  plane.pitch = between(plane.vy / 900, -0.38, 0.42);
  if (plane.y < TUNE.ceilingY) {
    plane.y = TUNE.ceilingY;
    plane.vy = Math.max(plane.vy, 0);
  }
  if (plane.y <= VIEW.h - TUNE.floorMargin) return true;
  finishRun(game, 'crash', 'cloudsea');
  return false;
}

function runSpawnTimers(game, dt) {
  game.spawnIn -= dt;
  if (game.spawnIn <= 0) {
    addIsland(game);
    game.spawnIn = 2.7 + game.rng() * 1.8;
  }
  game.ringIn -= dt;
  if (game.ringIn <= 0) {
    addRing(game);
    game.ringIn = 1.9 + game.rng() * 1.7;
  }
  game.birdIn -= dt;
  if (game.birdIn <= 0) {
    addBird(game);
    game.birdIn = 4.4 + game.rng() * 3.8;
  }
}

// Isles scroll with the world; the solid part is an ellipse tucked
// under the grass cap, forgiving at the edges. Returns false if a
// scrape ended the run.
function moveIslands(game, scroll, dt) {
  const plane = game.plane;
  for (const isle of game.islands) {
    isle.x -= scroll;
    isle.spin += dt * 0.9;
    const centreX = isle.x + isle.w / 2;
    const centreY = isle.top ? isle.y + isle.h * 0.32 : isle.y + isle.h * 0.42;
    const normX = (plane.x - centreX) / (isle.w * 0.46);
    const normY = (plane.y - centreY) / (isle.h * 0.52);
    if (normX * normX + normY * normY < 0.6) takeDamage(game, 'island');
    if (game.mode !== 'play') return false;
  }
  game.islands = game.islands.filter((isle) => isle.x + isle.w > -90);
  return true;
}

function collectRing(game, ring) {
  ring.got = true;
  game.ringsGot += 1;
  game.combo += 1;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  game.score += TUNE.ringPoints * game.combo;
  game.fuel = Math.min(100, game.fuel + TUNE.ringFuel);
  sparkBurst(game, ring.x, ring.y, '#FFD166', 16, 150);
  game.events.push('ring');
}

function moveRings(game, scroll, dt) {
  const plane = game.plane;
  for (const ring of game.rings) {
    ring.x -= scroll;
    ring.pulse += dt * 4;
    if (ring.got || ring.missed) continue;
    const gap = Math.hypot(plane.x - ring.x, plane.y - ring.y);
    if (gap < ring.r + TUNE.ringCatchSlack) {
      collectRing(game, ring);
    } else if (ring.x < plane.x - TUNE.ringPassSlack) {
      ring.missed = true;
      game.ringsMissed += 1;
      if (game.combo > 0) game.events.push('comboLost');
      game.combo = 0;
    }
  }
  game.rings = game.rings.filter((ring) => ring.x > -70 && !ring.got);
}

// Gulls fly toward the plane on top of the world scroll and bob as
// they flap. Returns false if a strike ended the run.
function moveBirds(game, scroll, dt) {
  const plane = game.plane;
  for (const bird of game.birds) {
    bird.x -= scroll + bird.vx * dt;
    bird.flap += dt * 11;
    bird.y += Math.sin(bird.flap * 0.7) * 26 * dt;
    const gap = Math.hypot(plane.x - bird.x, plane.y - bird.y);
    if (!bird.hit && gap < TUNE.birdCatch) {
      bird.hit = true;
      takeDamage(game, 'bird');
      if (game.mode !== 'play') return false;
    }
  }
  game.birds = game.birds.filter((bird) => bird.x > -50);
  return true;
}

function puffExhaust(game) {
  if (game.rng() >= 0.55) return;
  game.particles.push({
    x: game.plane.x - 52,
    y: game.plane.y + 8,
    vx: -90 - game.speed * 0.25,
    vy: 14,
    life: 0.5,
    max: 0.5,
    color: 'rgba(255,255,255,0.75)',
    size: 4 + game.rng() * 4,
  });
}

// Advance the world by dt seconds. input is { climb, throttle } with
// throttle in -1 | 0 | 1. Events raised this frame land in game.events
// for the shell to turn into sound.
export function step(game, input, dt) {
  game.events.length = 0;
  game.t += dt;
  ageParticles(game, dt);
  if (game.mode !== 'play') return game;
  if (!burnFuel(game, input, dt)) return game;
  if (!flyPlane(game, input, dt)) return game;

  game.distance += (game.speed / TUNE.metresPerSpeed) * dt;
  if (game.distance >= GOAL_M) {
    finishRun(game, 'win', 'lighthouse');
    return game;
  }
  game.invuln = Math.max(0, game.invuln - dt);

  const scroll = game.speed * dt;
  runSpawnTimers(game, dt);
  if (!moveIslands(game, scroll, dt)) return game;
  moveRings(game, scroll, dt);
  if (!moveBirds(game, scroll, dt)) return game;
  puffExhaust(game);
  return game;
}

// Highest medal rung the ring count has earned, or null.
export function missionTier(game) {
  let earned = null;
  for (const rung of MISSIONS) {
    if (game.ringsGot >= rung.rings) earned = rung.id;
  }
  return earned;
}

// Cockpit readouts for the HUD, derived from the raw state.
export function instruments(game) {
  return {
    altFt: Math.round((VIEW.h - game.plane.y) * 9),
    speedKt: Math.round(game.speed * 0.62),
    heading: Math.round(90 + game.plane.pitch * 38),
    distM: Math.floor(game.distance),
  };
}
