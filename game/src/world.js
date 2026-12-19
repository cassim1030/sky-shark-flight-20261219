// world.js — pure flight model for SKY SHARK (no DOM, no canvas).
// One-button climb/dive core, throttle discipline on top: faster burns
// more fuel, star rings refuel and chain combo, islands and birds cost
// hull. Reach the lighthouse at GOAL_M to win the sortie.

export const VIEW = { w: 960, h: 540 };
export const GOAL_M = 2600;
export const MISSIONS = [
  { id: 'bronze', rings: 5 },
  { id: 'silver', rings: 12 },
  { id: 'gold', rings: 20 },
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

export function createGame(seed = 1) {
  return {
    mode: 'title', // title | play | win | crash
    t: 0,
    seed,
    rng: makeRng(seed),
    plane: { x: 215, y: 250, vy: 0, pitch: 0 },
    speed: 210, // px/s world scroll; throttle range 140..330
    distance: 0, // metres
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

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function spawnIsland(g) {
  const r = g.rng;
  const kind = ['windmill', 'lighthouse', 'torii', 'onsen', 'castle', 'pagoda', 'academy'][Math.floor(r() * 7)];
  const top = r() < 0.42; // some islands hang from the top of the sky
  const w = 150 + r() * 130;
  const h = 105 + r() * 105;
  g.islands.push({
    x: VIEW.w + 80, w, h, kind, top,
    y: top ? -30 : VIEW.h - h + 26,
    seed: Math.floor(r() * 1e9),
    spin: r() * Math.PI * 2,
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
  const seed = g.seed;
  Object.assign(g, createGame(seed));
  g.mode = 'play';
  // Opening tableau: a windmill island low-left, rings arcing ahead.
  g.islands.push({ x: 620, w: 230, h: 210, kind: 'windmill', top: false, y: VIEW.h - 184, seed: 7, spin: 0.6 });
  g.islands.push({ x: 1080, w: 190, h: 190, kind: 'lighthouse', top: false, y: VIEW.h - 164, seed: 11, spin: 0 });
  for (let i = 0; i < 3; i++) {
    g.rings.push({ x: 520 + i * 170, y: 215 - i * 34, r: 30, got: false, missed: false, pulse: i });
  }
  g.events.push('start');
}

function hurt(g, why) {
  if (g.invuln > 0 || g.mode !== 'play') return;
  g.hull -= 1;
  g.invuln = 1.4;
  g.shake = 9;
  g.flash = 0.35;
  g.combo = 0;
  burst(g, g.plane.x, g.plane.y, '#FF7F50', 18, 170);
  g.events.push('hurt:' + why);
  if (g.hull <= 0) endRun(g, 'crash', why);
}

function endRun(g, mode, reason) {
  g.mode = mode;
  g.endReason = reason;
  if (mode === 'win') {
    g.score += Math.round(g.fuel) * 2 + g.hull * 150;
    burst(g, g.plane.x + 60, g.plane.y, '#FFD166', 40, 220);
  } else {
    burst(g, g.plane.x, g.plane.y, '#FF7F50', 42, 240);
    g.shake = 14;
  }
  g.events.push(mode);
}

// input: { climb:boolean, throttle:-1|0|1 }
export function step(g, input, dt) {
  g.events.length = 0;
  g.t += dt;
  for (const p of g.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  g.shake = Math.max(0, g.shake - dt * 26);
  g.flash = Math.max(0, g.flash - dt);
  if (g.mode !== 'play') return g;

  const plane = g.plane;
  // Throttle: discipline matters — speed shortens the sortie but burns fuel.
  g.speed = clamp(g.speed + input.throttle * 190 * dt, 140, 330);
  const burn = 3.0 + Math.max(0, g.speed - 200) / 34;
  g.fuel = Math.max(0, g.fuel - burn * dt);
  if (g.fuel <= 0) { endRun(g, 'crash', 'fuel'); return g; }

  // One-button flight: hold to climb, release to dive.
  const lift = input.climb ? -780 : 540;
  plane.vy = clamp(plane.vy + lift * dt, -285, 305);
  plane.y += plane.vy * dt;
  plane.pitch = clamp(plane.vy / 900, -0.38, 0.42);
  if (plane.y < 46) { plane.y = 46; plane.vy = Math.max(plane.vy, 0); }
  if (plane.y > VIEW.h - 58) { endRun(g, 'crash', 'cloudsea'); return g; }

  g.distance += (g.speed / 3.2) * dt;
  if (g.distance >= GOAL_M) { endRun(g, 'win', 'lighthouse'); return g; }
  g.invuln = Math.max(0, g.invuln - dt);

  const scroll = g.speed * dt;
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) { spawnIsland(g); g.spawnIn = 2.7 + g.rng() * 1.8; }
  g.ringIn -= dt;
  if (g.ringIn <= 0) { spawnRing(g); g.ringIn = 1.9 + g.rng() * 1.7; }
  g.birdIn -= dt;
  if (g.birdIn <= 0) { spawnBird(g); g.birdIn = 4.4 + g.rng() * 3.8; }

  for (const isle of g.islands) {
    isle.x -= scroll;
    isle.spin += dt * 0.9;
    // Collision: island body is an ellipse-ish blob under its grass cap.
    const cx = isle.x + isle.w / 2;
    const cy = isle.top ? isle.y + isle.h * 0.32 : isle.y + isle.h * 0.42;
    const rx = isle.w * 0.46, ry = isle.h * 0.52;
    const dx = (plane.x - cx) / rx, dy = (plane.y - cy) / ry;
    if (dx * dx + dy * dy < 0.6) hurt(g, 'island');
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
    if (!bird.hit && Math.hypot(plane.x - bird.x, plane.y - bird.y) < 27) {
      bird.hit = true;
      hurt(g, 'bird');
      if (g.mode !== 'play') return g;
    }
  }
  g.birds = g.birds.filter((b) => b.x > -50);

  // Engine trail puffs.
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
