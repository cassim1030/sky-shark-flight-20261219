// validate.mjs — headless balance check for SKY SHARK.
// A ring-seeking autopilot with island avoidance flies 200 seeded
// sorties through the pure world model; reports win rate, rings and
// fuel margins so difficulty claims in the README are measured.
// Death follows the shipped design: GAME OVER, then Continue at
// the level checkpoint while this level's 3 continues last; a run
// whose continues run out is a loss, exactly as for a player.
import { createGame, startRun, step, continueRun, GOAL_M } from '../game/src/world.js';

function autopilot(g) {
  const plane = g.plane;
  let targetY = 255;
  const ring = g.rings.find((r) => !r.got && !r.missed && r.x > plane.x - 20);
  if (ring) targetY = ring.y;
  // Steer away from any island whose body is close ahead.
  for (const isle of g.islands) {
    const cx = isle.x + isle.w / 2;
    if (cx > plane.x - 30 && cx < plane.x + 330) {
      const cy = isle.top ? isle.y + isle.h * 0.32 : isle.y + isle.h * 0.42;
      if (Math.abs(plane.y - cy) < isle.h * 0.62) {
        targetY = isle.top ? Math.min(405, cy + isle.h * 0.8) : Math.max(115, cy - isle.h * 0.8);
      }
    }
  }
  // Aim at the boss core / nearest foe, dodge enemy shots.
  if (g.boss) targetY = g.boss.y;
  else {
    const foe = g.foes.find((f) => f.x > plane.x + 60);
    if (foe && (!ring || foe.x < ring.x)) targetY = foe.y;
  }
  for (const shot of g.shots) {
    if (shot.x > plane.x && shot.x < plane.x + 330 && Math.abs(shot.y + shot.vy * (shot.x - plane.x) / 208 - plane.y) < 58) {
      targetY = plane.y + (plane.y < shot.y ? -110 : 110);
    }
  }
  for (const foe of g.foes) {
    if (foe.x > plane.x && foe.x < plane.x + 150 && Math.abs(foe.y - plane.y) < 64) {
      targetY = plane.y + (plane.y < foe.y ? -120 : 120);
    }
  }
  for (const bird of g.birds) {
    if (bird.x > plane.x && bird.x < plane.x + 190 && Math.abs(bird.y - plane.y) < 56) {
      targetY = plane.y + (plane.y < bird.y ? -90 : 90);
    }
  }
  targetY = Math.max(125, Math.min(395, targetY));
  // Smart-bomb panic button: many shots close, or boss phase 2 + hurt.
  const danger = g.shots.filter((s) => Math.hypot(s.x - plane.x, s.y - plane.y) < 150).length;
  return {
    climb: plane.y + plane.vy * 0.22 > targetY + 4,
    throttle: g.fuel > 55 ? 1 : (g.speed > 215 ? -1 : 0),
    fire: true,
    bomb: g.bombs > 0 && (danger >= 3 || (g.boss && g.hull <= 1 && danger >= 1)),
  };
}

let wins = 0, timeouts = 0, losses = 0, rings = 0, score = 0, fuelLeft = 0, dist = 0, kills = 0;
let falls = 0, gameOvers = 0;
let continues = 0, levelRegressions = 0;
const reasons = {};
const N = 200;
for (let seed = 1; seed <= N; seed++) {
  const g = createGame(seed * 7919);
  startRun(g);
  let maxLevel = 1;
  for (let i = 0; i < 60 * 240 && (g.mode === 'play' || g.mode === 'over'); i++) {
    if (g.mode === 'over') {
      if (!continueRun(g)) break; // continues exhausted: run lost
      continue;
    }
    step(g, autopilot(g), 1 / 60);
    if (g.level < maxLevel) levelRegressions++;
    maxLevel = Math.max(maxLevel, g.level);
    for (const ev of g.events) {
      if (ev.startsWith('gameover:')) {
        const why = ev.slice('gameover:'.length);
        reasons[why] = (reasons[why] || 0) + 1;
      }
    }
  }
  if (g.mode === 'win') { wins++; fuelLeft += g.fuel; }
  else if (g.mode === 'over') losses++;
  else timeouts++;
  continues += g.continues;
  falls += g.falls;
  gameOvers += g.gameOvers;
  rings += g.ringsGot;
  kills += g.kills;
  score += g.score;
  dist += Math.min(g.distance, GOAL_M);
}
console.log(`sorties ${N}  wins ${wins} (${(wins / N * 100).toFixed(0)}%)  losses ${losses}  timeouts ${timeouts}  gameovers ${gameOvers} ${JSON.stringify(reasons)}  continues used ${continues}  falls ${falls}  level regressions ${levelRegressions}`);
console.log(`avg rings ${(rings / N).toFixed(1)}  avg score ${Math.round(score / N)}  avg distance ${Math.round(dist / N)}m  avg fuel left on wins ${wins ? (fuelLeft / wins).toFixed(0) : 0}  avg kills ${(kills / N).toFixed(1)}  avg continues ${(continues / N).toFixed(2)}`);
if (levelRegressions > 0) { console.error('FAIL: death/continue sent a run back a level'); process.exit(1); }
if (wins === 0) { console.error('FAIL: autopilot never wins — game may be impossible'); process.exit(1); }
console.log('ALL PASS');
