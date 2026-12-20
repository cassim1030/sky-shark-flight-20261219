// SKY SHARK renderer — state in, pixels out.
//
// This module is deliberately dumb about gameplay: world.js decides
// where everything is, main.js decides what the player pressed, and
// the functions below only answer "what does this moment look like?".
// A frame is painted back-to-front like a stage set:
//
//   sky gradient → horizon isles → drifting clouds → cloud sea
//   → gameplay islands → star rings → birds → monsters and boss
//   → projectiles, drops, explosions → particles → hero plane
//   → speed streaks → foreground rocks → HUD / screens / banners
//
// Art direction, locked before code was written: hero, isles, rings
// and clouds are sprites cut from the approved pixel concept sheet;
// the monsters are original 1930s rubber-hose cartoons drawn for
// this game.  Colour comes from palette V2-03 as a complete set,
// and its gold accent is spent only where something should glow —
// rings, the lighthouse lamp, tracers, medals and lit instruments.

import {
  VIEW,
  GOAL_M,
  MISSIONS,
  BOSSES,
  WARN_Y,
  FALL_Y,
  instruments,
  missionTier,
} from './world.js';

/* ------------------------------------------------------------------ */
/* Palette V2-03.  Call sites reference names, never raw hex, so the  */
/* set can be re-tuned in exactly one place.                          */
/* ------------------------------------------------------------------ */

export const PAL = {
  hero: '#FF7F50',
  heroDark: '#D95D33',
  heroLight: '#FFA07E',
  sky: '#62B6CB',
  skyLight: '#BFE7F2',
  skyDeep: '#2E8FC4',
  mid: '#457B9D',
  midDark: '#2E5A78',
  ground: '#1B3A4B',
  accent: '#FFD166',
  accentDark: '#E0A83C',
  grass: '#4FAE7C',
  cream: '#FFF6E5',
  scarf: '#E63946',
  ink: '#12303F',
};

const WHITE = '#FFFFFF';
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ------------------------------------------------------------------ */
/* Touch / click geometry, shared with main.js hit-testing.  Keeping */
/* the rectangles beside the code that paints them means a button    */
/* can never be drawn in one place and clicked in another.           */
/* ------------------------------------------------------------------ */

export const BUTTONS = {
  start: { x: 360, y: 402, w: 240, h: 56 },
  again: { x: 360, y: 408, w: 240, h: 56 },
  lang: { x: 856, y: 452, w: 88, h: 34 },
  fire: { x: 852, y: 356, w: 88, h: 88 },
  bomb: { x: 768, y: 380, w: 64, h: 64 },
  diffEasy: { x: 306, y: 354, w: 104, h: 30 },
  diffNormal: { x: 428, y: 354, w: 104, h: 30 },
  diffHard: { x: 550, y: 354, w: 104, h: 30 },
  // 64 logical px: on a ~694px-wide phone canvas that is ~46 real
  // px, clearing the 44px touch-target floor (52 was only ~38px).
  pause: { x: 884, y: 70, w: 64, h: 64 },
  resume: { x: 360, y: 238, w: 240, h: 52 },
  restart: { x: 360, y: 304, w: 240, h: 52 },
  toTitle: { x: 360, y: 370, w: 240, h: 52 },
  // GAME OVER menu: Continue first (the forgiving choice), then
  // Restart Level, then Title. Continue greys out at 0 left.
  // 300 wide (v3): caption and drop shadow keep clear side
  // padding inside the 464-wide plate, even scaled to a narrow
  // portrait phone — no side clipping on Continue.
  overContinue: { x: 330, y: 292, w: 300, h: 52 },
  overRestart: { x: 330, y: 356, w: 300, h: 52 },
  overTitle: { x: 330, y: 420, w: 300, h: 52 },
};

/* ------------------------------------------------------------------ */
/* Sprite registry.  Loading is fire-and-forget: every painter       */
/* checks readiness, so the first frames simply omit art that has    */
/* not arrived yet and it pops in when ready.  No loading screen,    */
/* no broken-image glyphs, works from file:// as well as http.       */
/* ------------------------------------------------------------------ */

const SPRITE_NAMES = [
  'plane',
  'windmill-isle', 'lighthouse-isle', 'torii-isle', 'onsen-isle',
  'castle-isle', 'pagoda-isle', 'academy-isle',
  'star-ring', 'cloud', 'cloud2', 'cloud3', 'waterfall', 'blades',
  'bird', 'fg-left', 'fg-right', 'cloud-sea',
  'foe-imp', 'foe-mine', 'foe-cloud', 'foe-whale', 'explosion',
  'boss-cloud', 'boss-whale', 'boss-imp',
];

const sprites = new Map();
for (const name of SPRITE_NAMES) {
  const img = new Image();
  img.src = 'assets/' + name + '.png';
  sprites.set(name, img);
}
const titleArt = new Image();
titleArt.src = 'assets/title-bg.jpg';
sprites.set('title-bg', titleArt);

const loaded = (img) => Boolean(img && img.complete && img.naturalWidth > 0);
const heightForWidth = (img, width) => (width * img.naturalHeight) / img.naturalWidth;

/* ------------------------------------------------------------------ */
/* Drawing vocabulary.  Everything below is expressed with these     */
/* primitives, which is what keeps pixel-snapping, shadows and       */
/* alpha handling uniform across HUD, screens and world.             */
/* ------------------------------------------------------------------ */

// Filled rectangle snapped to whole pixels: fractional coordinates
// would anti-alias the pixel-art edges into mush.
function box(ctx, x, y, w, h, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// Sprite centred on a point at a chosen width, aspect preserved.
// Returns the drawn height (0 while the asset is still loading).
function blit(ctx, name, cx, cy, width, alpha = 1) {
  const img = sprites.get(name);
  if (!loaded(img)) return 0;
  const height = heightForWidth(img, width);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, cx - width / 2, cy - height / 2, width, height);
  ctx.restore();
  return height;
}

// Chunky monospace text with a hard offset shadow, arcade style.
function label(ctx, str, x, y, size, colour, align = 'left', bold = true) {
  ctx.save();
  ctx.font = (bold ? '700 ' : '') + size + 'px "Courier New", monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(18,48,63,0.85)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
  ctx.restore();
}

const centred = (ctx, str, x, y, size, colour) =>
  label(ctx, str, x, y, size, colour, 'center');

// Stroked circle — boss weak-point ring and bomb shockwave share it.
function ringStroke(ctx, x, y, radius, colour, lineWidth, alpha, additive) {
  ctx.save();
  if (additive) ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

// Deterministic scatter in [0, 1).  Decoration placement must look
// hand-placed yet be identical every frame, so it derives from the
// slot index rather than Math.random.
function scatter(n) {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

// Riveted instrument plate used behind title / results / clear card.
function plate(ctx, x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.globalAlpha = alpha;
  box(ctx, x, y, w, h, PAL.ground);
  ctx.restore();
  box(ctx, x, y, w, 5, PAL.accent);
  box(ctx, x, y + h - 5, w, 5, PAL.mid);
  box(ctx, x, y, 5, h, PAL.mid);
  box(ctx, x + w - 5, y, 5, h, PAL.mid);
  const rivets = [
    [x + 10, y + 10],
    [x + w - 16, y + 10],
    [x + 10, y + h - 16],
    [x + w - 16, y + h - 16],
  ];
  for (const [rx, ry] of rivets) box(ctx, rx, ry, 6, 6, PAL.accentDark);
}

// Meter with an ink trough; fraction is clamped for safety.
function meter(ctx, x, y, w, fraction, colour) {
  box(ctx, x, y, w, 13, PAL.ink);
  box(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp01(fraction)), 9, colour);
}

/* ------------------------------------------------------------------ */
/* Hero plane.  Exported because the title screen poses it, and the  */
/* HUD reuses the sprite (not this function) for hull pips.          */
/* ------------------------------------------------------------------ */

export function drawPlane(ctx, x, y, pitch, t, blink, scale = 1) {
  const width = 196 * scale;
  const img = sprites.get('plane');
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3.2) * 3); // gentle idle bob
  ctx.rotate(pitch);
  if (blink && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  if (loaded(img)) {
    const height = heightForWidth(img, width);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    // Propeller blur: additive ellipse over the nose, flickering at
    // 40 rad/s so it reads as a spinning disc rather than a shape.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + Math.sin(t * 40) * 0.12;
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.ellipse(width * 0.40, height * 0.06, width * 0.045, height * 0.34, 0.25, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Scenery.                                                           */
/* ------------------------------------------------------------------ */

// Island kind → sprite.  'waterfall' and 'pine' are legacy kinds
// from an earlier art pass, aliased to the closest surviving isle.
const ISLE_ART = {
  windmill: 'windmill-isle',
  lighthouse: 'lighthouse-isle',
  torii: 'torii-isle',
  onsen: 'onsen-isle',
  castle: 'castle-isle',
  pagoda: 'pagoda-isle',
  academy: 'academy-isle',
  waterfall: 'torii-isle',
  pine: 'pagoda-isle',
};

// Silhouettes that rotate through the hazy horizon band.
const HORIZON_ISLES = [
  'windmill-isle', 'torii-isle', 'castle-isle', 'lighthouse-isle',
  'pagoda-isle', 'onsen-isle', 'academy-isle',
];
const CLOUD_ART = ['cloud', 'cloud2', 'cloud3'];

function paintIsland(ctx, isle, t) {
  const img = sprites.get(ISLE_ART[isle.kind] || 'windmill-isle');
  if (!loaded(img)) return;
  const width = isle.w * 1.18;
  const height = heightForWidth(img, width);
  const centreX = isle.x + isle.w / 2;

  if (isle.top) {
    // Ceiling isles are the same sprite flipped vertically, base
    // tucked above the top edge so only the hanging rock shows.
    ctx.save();
    ctx.translate(centreX, -height * 0.18);
    ctx.scale(1, -1);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
    return;
  }

  const floorY = VIEW.h - 26;
  ctx.drawImage(img, centreX - width / 2, floorY - height, width, height);

  if (isle.kind === 'lighthouse') {
    // Lamp beam: translucent gold wedge breathing with a slow sine.
    const lampX = centreX + width * 0.06;
    const lampY = floorY - height * 0.93;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.13 + Math.sin(t * 2.2) * 0.05;
    ctx.fillStyle = PAL.accent;
    ctx.beginPath();
    ctx.moveTo(lampX, lampY);
    ctx.lineTo(lampX - 330, lampY - 74);
    ctx.lineTo(lampX - 330, lampY + 58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// The sky gradient never changes, so build it once per context
// instead of allocating a fresh gradient object every frame.
let cachedSky = null;
function skyGradient(ctx) {
  if (!cachedSky) {
    cachedSky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    cachedSky.addColorStop(0, '#1E8FD2');
    cachedSky.addColorStop(0.45, PAL.sky);
    cachedSky.addColorStop(1, '#CDEFF8');
  }
  return cachedSky;
}

// Three parallax bands over the gradient.  Scroll factors are baked
// into the multipliers: horizon crawls (×5), clouds drift with both
// time and distance, the cloud sea races (×20) along the bottom.
function paintSky(ctx, g) {
  ctx.fillStyle = skyGradient(ctx);
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  const horizonShift = (g.distance * 5) % 640;
  for (let i = -1; i < 3; i++) {
    const x = i * 640 - horizonShift
      + scatter(i + Math.floor(g.distance / 128)) * 90 + 150;
    const y = 150 + scatter(i * 3 + 1) * 70;
    blit(ctx, HORIZON_ISLES[i % HORIZON_ISLES.length], x, y, 84, 0.28);
  }

  const cloudShift = (g.t * 16 + g.distance * 11) % 460;
  for (let i = -1; i < 4; i++) {
    blit(
      ctx,
      CLOUD_ART[Math.abs(i) % 3],
      i * 460 - cloudShift + scatter(i * 7) * 90 + 160,
      84 + scatter(i * 3) * 110,
      240,
      0.96,
    );
  }

  const seaShift = (g.distance * 20) % 380;
  for (let i = -1; i < 4; i++) {
    blit(ctx, CLOUD_ART[Math.abs(i) % 3], i * 380 - seaShift + 190, VIEW.h - 6, 360, 0.96);
    blit(ctx, CLOUD_ART[(Math.abs(i) + 1) % 3], i * 380 - seaShift + 340, VIEW.h + 22, 410, 1);
  }
}

// Foreground rocks move faster than the world (×44): near-camera
// silhouettes whipping past the bottom corners sell velocity.
function paintForeground(ctx, g) {
  const shift = (g.distance * 44) % 980;
  for (let i = -1; i < 3; i++) {
    const x = i * 980 - shift;
    blit(ctx, 'fg-left', x + 90, VIEW.h + 66, 240, 0.95);
    blit(ctx, 'fg-right', x + 890, VIEW.h + 64, 220, 0.95);
  }
}

// Speed streaks only appear when the throttle is pushed hard.
function paintSpeedStreaks(ctx, g) {
  if (g.mode !== 'play' || g.speed < 255) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, (g.speed - 255) / 160);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const y = scatter(i * 17 + Math.floor(g.t * 9)) * VIEW.h;
    const x = VIEW.w - ((g.t * 900 + i * 173) % (VIEW.w + 220));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 74, y);
    ctx.stroke();
  }
  ctx.restore();
}

// Bottom warning zone (fall design): a translucent red band over
// the cloud sea with scrolling chevrons, always visible in play so
// the fall line is never a surprise. It pulses harder and labels
// itself once the plane sinks into it — the last cue before the
// -1 hull bounce at FALL_Y.
function paintWarningZone(ctx, g) {
  if (g.mode !== 'play') return;
  const danger = g.plane.y > WARN_Y - 46;
  const pulse = 0.5 + Math.sin(g.t * (danger ? 11 : 4)) * 0.5;
  ctx.save();
  const grad = ctx.createLinearGradient(0, WARN_Y, 0, VIEW.h);
  grad.addColorStop(0, 'rgba(230,57,70,0)');
  grad.addColorStop(1, 'rgba(230,57,70,' + (danger ? 0.46 + pulse * 0.24 : 0.27) + ')');
  ctx.fillStyle = grad;
  ctx.fillRect(0, WARN_Y, VIEW.w, VIEW.h - WARN_Y);
  // Dashed fall line at the exact hull-loss height.
  ctx.globalAlpha = danger ? 0.7 + pulse * 0.3 : 0.55;
  for (let x = 0; x < VIEW.w; x += 36) box(ctx, x, FALL_Y + 20, 20, 4, PAL.scarf);
  // Chevrons pointing up: climb, climb.
  ctx.globalAlpha = danger ? 0.6 + pulse * 0.4 : 0.5;
  ctx.fillStyle = PAL.accent;
  const shift = (g.distance * 20) % 72;
  for (let x = -72; x < VIEW.w + 72; x += 72) {
    const cx = x - shift + 36;
    ctx.beginPath();
    ctx.moveTo(cx - 15, WARN_Y + 34);
    ctx.lineTo(cx, WARN_Y + 16);
    ctx.lineTo(cx + 15, WARN_Y + 34);
    ctx.lineTo(cx + 15, WARN_Y + 44);
    ctx.lineTo(cx, WARN_Y + 26);
    ctx.lineTo(cx - 15, WARN_Y + 44);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (danger) {
    centred(ctx, '⚠ CLOUD SEA ⚠', 480, WARN_Y - 16, 17,
      Math.floor(g.t * 6) % 2 ? PAL.accent : WHITE);
  }
}

/* ------------------------------------------------------------------ */
/* Pickups and wildlife.                                              */
/* ------------------------------------------------------------------ */

// Star ring: bobs and pulses while spinning like a coin.  The
// horizontal squash passes edge-on twice per turn; at the thin
// moment the sprite brightens, and four sparkles orbit outside.
function paintRing(ctx, ring, t) {
  const bobY = ring.y + Math.sin(ring.pulse) * 4;
  const swell = 1 + Math.sin(ring.pulse * 2) * 0.07;
  const squash = Math.max(0.16, Math.abs(Math.cos(t * 2.4 + ring.pulse * 1.7)));

  // Additive halo underneath, so the ring glows against the sky.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.30 + Math.sin(ring.pulse * 2) * 0.12;
  const halo = ctx.createRadialGradient(ring.x, bobY, 4, ring.x, bobY, ring.r + 26);
  halo.addColorStop(0, 'rgba(255,209,102,0.9)');
  halo.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(ring.x, bobY, ring.r + 26, 0, TAU);
  ctx.fill();
  ctx.restore();

  const img = sprites.get('star-ring');
  if (loaded(img)) {
    const width = ring.r * 2.5 * swell;
    const height = heightForWidth(img, width);
    ctx.save();
    ctx.translate(ring.x, bobY);
    ctx.scale(squash, 1);
    if (squash < 0.35) ctx.filter = 'brightness(1.35)';
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  for (let i = 0; i < 4; i++) {
    const angle = t * 2.4 + i * (Math.PI / 2) + ring.pulse;
    box(
      ctx,
      ring.x + Math.cos(angle) * (ring.r + 12),
      bobY + Math.sin(angle) * (ring.r + 12),
      4, 4,
      i % 2 ? WHITE : PAL.accent,
    );
  }
}

function paintBird(ctx, bird) {
  blit(ctx, 'bird', bird.x, bird.y + Math.sin(bird.flap) * 3, 52);
}

/* ------------------------------------------------------------------ */
/* Combat: monsters, boss, projectiles, drops, explosions.           */
/* ------------------------------------------------------------------ */

// Rubber-hose squash-and-stretch with a white hit-flash.  Vertical
// stretch is compensated horizontally so volume feels preserved.
function paintMonster(ctx, name, x, y, width, t, flash) {
  const img = sprites.get(name);
  if (!loaded(img)) return;
  const height = heightForWidth(img, width);
  const stretch = 1 + Math.sin(t * 7) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(stretch > 1.05 ? 1 : 1 / stretch, stretch);
  if (flash > 0) ctx.filter = 'brightness(2.6) saturate(0.2)';
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
  ctx.restore();
}

function paintFoes(ctx, g) {
  for (const foe of g.foes) {
    paintMonster(ctx, 'foe-' + foe.kind, foe.x, foe.y, foe.w, foe.t, foe.flash);
    if (foe.hp < foe.maxHp) {
      // Slim health pip over damaged monsters that take >1 hit.
      box(ctx, foe.x - 24, foe.y - foe.w * 0.52, 48, 6, PAL.ink);
      box(ctx, foe.x - 23, foe.y - foe.w * 0.52 + 1, 46 * foe.hp / foe.maxHp, 4, PAL.scarf);
    }
  }
}

function paintBoss(ctx, g) {
  if (!g.boss) return;
  const boss = g.boss;
  paintMonster(ctx, boss.kind, boss.x, boss.y, 252, boss.t, boss.flash);
}

// Weak-point core (double damage), painted LAST in the world pass —
// after projectiles and hit particles. Retest found the marker
// buried under additive hit-particle overexposure exactly when the
// player was landing core hits, so it now sits on top of the sparks:
// breathing gold glow, two counter-pulsing rings (gold outside,
// magenta inside, matching the enemy-bullet danger colour), a hot
// centre dot and a big ×2 tag on its own dark pill.
function paintBossCore(ctx, g) {
  if (!g.boss) return;
  const boss = g.boss;
  const cx = boss.x - 34;
  const pulse = Math.sin(g.t * 8);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, boss.y, 2, cx, boss.y, 56);
  glow.addColorStop(0, 'rgba(255,209,102,' + (0.5 + pulse * 0.18) + ')');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, boss.y, 56, 0, TAU);
  ctx.fill();
  ctx.restore();
  ringStroke(ctx, cx, boss.y, 38 + pulse * 5, PAL.accent, 6, 0.98, false);
  ringStroke(ctx, cx, boss.y, 27 - pulse * 4, '#FF2E88', 5, 0.98, false);
  ctx.save();
  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.arc(cx, boss.y, 10, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PAL.accent;
  ctx.beginPath();
  ctx.arc(cx, boss.y, 7 + pulse * 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();
  // ×2 tag: dark pill + gold rule so it survives bright clouds and
  // particle wash; 26px type, up from the easily-missed 17px.
  ctx.save();
  ctx.globalAlpha = 0.85;
  box(ctx, cx - 27, boss.y - 78, 54, 36, PAL.ground);
  ctx.restore();
  box(ctx, cx - 27, boss.y - 78, 54, 4, PAL.accent);
  centred(ctx, '×2', cx, boss.y - 59, 26, PAL.accent);
}

function paintProjectiles(ctx, g) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Player tracers: wide orange glow, then a hot cream core line.
  for (const shot of g.bullets) {
    ctx.strokeStyle = 'rgba(255,160,40,0.75)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(shot.x - 26, shot.y - shot.vy * 0.03);
    ctx.lineTo(shot.x, shot.y);
    ctx.stroke();
    ctx.strokeStyle = PAL.cream;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shot.x - 18, shot.y - shot.vy * 0.02);
    ctx.lineTo(shot.x + 4, shot.y);
    ctx.stroke();
  }
  ctx.restore();
  // Enemy orbs (review fix): the old cream-to-red additive glow
  // vanished against white clouds. Now a hard dark ink outline, a
  // saturated magenta core that appears nowhere in the scenery, and
  // a white-hot centre — readable on sky, cloud and island alike.
  for (const orb of g.shots) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#FF2E88';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, 14, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, 10.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FF2E88';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, 7.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (g.muzzle > 0) {
    // Eight-point muzzle star at the nose, rotating as it shows.
    const mx = g.plane.x + 92;
    const my = g.plane.y + 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = PAL.accent;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + g.t * 30;
      const radius = i % 2 ? 7 : 19;
      const px = mx + Math.cos(angle) * radius;
      const py = my + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function paintDropsAndBlasts(ctx, g) {
  for (const drop of g.drops) {
    if (drop.kind !== 'power') {
      blit(ctx, 'star-ring', drop.x, drop.y, 44);
      continue;
    }
    // Power capsule: red canister, pale lid, bold P stamp.
    ctx.save();
    ctx.translate(drop.x, drop.y);
    box(ctx, -17, -13, 34, 26, PAL.scarf);
    box(ctx, -17, -13, 34, 6, PAL.heroLight);
    centred(ctx, 'P', 0, 1, 19, WHITE);
    ctx.restore();
  }

  for (const blast of g.booms) {
    if (blast.t < 0) continue;
    const img = sprites.get('explosion');
    if (!loaded(img)) continue;
    const size = 150 * blast.scale * (0.55 + blast.t * 1.5);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - blast.t / 0.55);
    ctx.drawImage(img, blast.x - size / 2, blast.y - size / 2, size, size);
    ctx.restore();
  }

  // Highest shot tier grants a wingman hovering above the hero.
  if (g.shotLv >= 3 && g.mode === 'play') {
    blit(ctx, 'plane', g.plane.x - 26, g.plane.y - 74 + Math.sin(g.t * 5) * 4, 52);
  }
}

function paintCombat(ctx, g) {
  paintFoes(ctx, g);
  paintBoss(ctx, g);
  paintProjectiles(ctx, g);
  paintDropsAndBlasts(ctx, g);
}

// Particles get a solid block plus a larger additive echo, both
// fading in step with remaining life.
function paintParticles(ctx, g) {
  for (const p of g.particles) {
    const life = Math.max(0, p.life / (p.max || 1));
    ctx.save();
    ctx.globalAlpha = life;
    box(ctx, p.x, p.y, p.size, p.size, p.color);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = life * 0.6;
    box(ctx, p.x - 2, p.y - 2, p.size + 4, p.size + 4, p.color);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* Heads-up display.                                                  */
/* ------------------------------------------------------------------ */

// Round thumb button: filled disc, gold rim, centred caption.
function roundButton(ctx, rect, radius, fill, alpha, caption, captionSize, rimAlpha) {
  const cx = rect.x + radius + (rect.w - radius * 2) / 2;
  const cy = rect.y + radius + (rect.h - radius * 2) / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = rimAlpha === undefined ? alpha : rimAlpha;
  ctx.strokeStyle = PAL.accent;
  ctx.lineWidth = radius > 36 ? 4 : 3;
  ctx.stroke();
  ctx.restore();
  centred(ctx, caption, cx, cy + 1, captionSize, WHITE);
}

function paintTouchButtons(ctx, g) {
  // FIRE/BOMB thumb buttons appear only after the first real touch
  // pointer (main.js sets g.touchSeen): desktop mouse/keyboard
  // players get an uncluttered screen, phones get their buttons the
  // moment a finger lands. The pause button stays for everyone.
  if (g.touchSeen) {
    roundButton(ctx, BUTTONS.fire, 42, PAL.scarf, 0.78, 'FIRE', 21, 0.9);
    roundButton(ctx, BUTTONS.bomb, 30, PAL.ground, g.bombs > 0 ? 0.8 : 0.35, 'BOMB', 14);
  }
  // Pause button under the HUD strip, reachable by thumb or mouse.
  const p = BUTTONS.pause;
  ctx.save();
  ctx.globalAlpha = 0.82;
  box(ctx, p.x, p.y, p.w, p.h, PAL.ground);
  ctx.restore();
  box(ctx, p.x, p.y, p.w, 4, PAL.accent);
  box(ctx, p.x + 19, p.y + 17, 9, 30, PAL.cream);
  box(ctx, p.x + 36, p.y + 17, 9, 30, PAL.cream);
}

function paintBossBar(ctx, g) {
  if (!g.boss) return;
  const boss = g.boss;
  // Name sits on its own dark pill clear above the bar (review fix:
  // the name used to overlap the HP bar's top edge). Layout band:
  // HUD strip ends 66, pill 76–100, bar 106–122, nothing collides.
  ctx.save();
  ctx.globalAlpha = 0.78;
  box(ctx, 330, 76, 300, 24, PAL.ground);
  ctx.restore();
  centred(ctx, '⚠ ' + boss.name + ' ⚠', 480, 89, 19, PAL.cream);
  box(ctx, 278, 106, 404, 16, PAL.ink);
  const fill = 398 * Math.max(0, boss.hp) / boss.maxHp;
  // Bar turns red for the second half of the fight.
  box(ctx, 281, 109, fill, 10, boss.hp <= boss.maxHp / 2 ? PAL.scarf : PAL.hero);
  for (let i = 1; i < 10; i++) box(ctx, 278 + i * 40, 106, 3, 16, PAL.ground);
}

function paintHud(ctx, g, L) {
  const reading = instruments(g);

  // Top instrument strip with a gold rule underneath.
  ctx.save();
  ctx.globalAlpha = 0.82;
  box(ctx, 0, 0, VIEW.w, 62, PAL.ground);
  ctx.restore();
  box(ctx, 0, 62, VIEW.w, 4, PAL.accent);

  const dials = [
    [L.alt, reading.altFt + ' FT'],
    [L.spd, reading.speedKt + ' KT'],
    [L.hdg, String(reading.heading).padStart(3, '0') + '°'],
    [L.dist, reading.distM + '/' + GOAL_M + ' M'],
  ];
  dials.forEach(([name, value], i) => {
    const x = 22 + i * 148;
    if (i > 0) box(ctx, x - 14, 10, 3, 44, PAL.mid);
    label(ctx, name, x, 16, 12, PAL.skyLight);
    label(ctx, value, x, 40, 24, PAL.accent);
  });

  // Hull as three miniature planes; fuel meter reddens when low.
  label(ctx, L.hull, 692, 14, 12, PAL.cream);
  for (let i = 0; i < 3; i++) {
    blit(ctx, 'plane', 742 + i * 29, 15, 24, i < g.hull ? 1 : 0.22);
  }
  label(ctx, L.fuel, 692, 46, 12, PAL.cream);
  meter(ctx, 736, 40, 64, g.fuel / 100, g.fuel < 25 ? PAL.scarf : PAL.accent);

  label(ctx, L.score + ' ' + g.score, 938, 20, 21, PAL.cream, 'right');
  if (g.combo > 1) {
    // Combo readout grows with the chain and throbs gently.
    const size = 19 + Math.min(9, g.combo) + Math.sin(g.t * 10) * 1.5;
    label(ctx, L.combo + ' x' + g.combo, 938, 46, size, PAL.accent, 'right');
  } else {
    label(ctx, '★ ' + g.ringsGot, 938, 46, 18, PAL.accent, 'right');
  }

  // Journey progress along the bottom, mini plane as marker.
  const progress = Math.min(1, g.distance / GOAL_M);
  box(ctx, 14, VIEW.h - 30, VIEW.w - 28, 22, 'rgba(27,58,75,0.72)');
  box(ctx, 22, VIEW.h - 22, VIEW.w - 44, 7, 'rgba(255,255,255,0.35)');
  box(ctx, 22, VIEW.h - 22, (VIEW.w - 44) * progress, 7, PAL.accent);
  blit(ctx, 'plane', 22 + (VIEW.w - 44) * progress, VIEW.h - 19, 30);

  // Left status column: level, shot tier, bombs, chain, graze.
  // Retest fix: centred at x=66 the LEVEL line rendered clipped
  // ('EVEL 1') against the left edge. The column now centres at
  // x=92 on its own dark pill, so every line clears the edge with
  // margin and stays readable over bright islands and cloud sea.
  ctx.save();
  ctx.globalAlpha = 0.55;
  box(ctx, 12, 68, 160, 152, PAL.ground);
  ctx.restore();
  box(ctx, 12, 68, 160, 4, PAL.accent);
  centred(ctx, 'LEVEL ' + g.level, 92, 90, 20, PAL.cream);
  if (g.shotLv > 1) centred(ctx, 'SHOT Lv' + g.shotLv, 92, 114, 14, PAL.accent);
  centred(ctx, '💣×' + g.bombs, 92, 136, 16, g.bombs > 0 ? PAL.accent : PAL.mid);
  if (g.chain > 2) {
    const multiplier = 1 + Math.min(4, Math.floor(g.chain / 8));
    centred(ctx, 'CHAIN ' + g.chain + '  ×' + multiplier, 92, 160, 15, PAL.accent);
    box(ctx, 52, 168, 80 * Math.max(0, g.chainT / 3.6), 4, PAL.accent);
  }
  if (g.grazes > 0) centred(ctx, 'GRAZE ' + g.grazes, 92, 188, 13, PAL.skyLight);
  // Continues left this level (3 per level): the number that
  // decides whether the GAME OVER menu still offers Continue.
  centred(ctx, L.continues + ' ×' + g.continuesLeft, 92, 210, 13,
    g.continueT > 0 ? PAL.accent : g.continuesLeft > 0 ? PAL.skyLight : PAL.scarf);

  paintBossBar(ctx, g);
  paintTouchButtons(ctx, g);

  // Smart bomb: white-out flash plus an expanding gold shockwave.
  if (g.bombFlash > 0) {
    ctx.save();
    ctx.globalAlpha = g.bombFlash * 0.9;
    ctx.fillStyle = PAL.cream;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
    ringStroke(
      ctx,
      g.plane.x,
      g.plane.y,
      (0.45 - g.bombFlash) * 1900,
      PAL.accent,
      8,
      g.bombFlash,
      false,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Screens and centre announcements.                                 */
/* ------------------------------------------------------------------ */

// Coral call-to-action: drop shadow, lit top edge, dark base edge,
// and a two-pixel idle bounce so it begs to be pressed.
function paintBigButton(ctx, rect, caption, t, disabled = false) {
  const bounce = disabled ? 0 : Math.sin(t * 5) * 2;
  box(ctx, rect.x + 4, rect.y + bounce + 6, rect.w, rect.h, 'rgba(18,48,63,0.55)');
  box(ctx, rect.x, rect.y + bounce, rect.w, rect.h, disabled ? PAL.midDark : PAL.hero);
  box(ctx, rect.x, rect.y + bounce, rect.w, 8, disabled ? PAL.mid : PAL.heroLight);
  box(ctx, rect.x, rect.y + rect.h - 8 + bounce, rect.w, 8, disabled ? PAL.ink : PAL.heroDark);
  centred(ctx, caption, rect.x + rect.w / 2, rect.y + rect.h / 2 + bounce, 25,
    disabled ? 'rgba(255,246,229,0.45)' : WHITE);
}

function paintTitle(ctx, g, L, best) {
  // Full concept painting behind everything: the first screen has
  // to sell the game before a single instruction is read.
  const art = sprites.get('title-bg');
  if (loaded(art)) ctx.drawImage(art, 0, 0, VIEW.w, VIEW.h);

  // Review fix: the six briefing lines used to crowd each other and
  // the plane sprite. Now the plane is smaller/higher, the lines sit
  // on their own inner panel with even 18px leading, and the whole
  // stack clears the difficulty tabs (354) with room to spare.
  plate(ctx, 196, 24, 568, 372, 0.86);
  centred(ctx, 'SKY SHARK', 480, 78, 54, PAL.accent);
  centred(ctx, L.subtitle, 480, 116, 18, PAL.cream);
  drawPlane(ctx, 480, 172, -0.06, g.t, false, 0.92);

  ctx.save();
  ctx.globalAlpha = 0.55;
  box(ctx, 236, 222, 488, 122, PAL.ink);
  ctx.restore();
  box(ctx, 236, 222, 488, 3, PAL.mid);
  const briefing = [
    [L.how1, 238, 15, PAL.skyLight],
    [L.how2, 256, 15, PAL.accent],
    [L.how3, 274, 14, PAL.skyLight],
    [L.how4, 292, 13, PAL.accent],
    [L.how5, 310, 13, PAL.skyLight],
    [L.how6, 328, 13, PAL.accent],
  ];
  for (const [line, y, size, colour] of briefing) centred(ctx, line, 480, y, size, colour);

  // Difficulty tabs; the selected one lights up coral with gold trim.
  const difficulties = [
    ['easy', BUTTONS.diffEasy, L.diffEasy],
    ['normal', BUTTONS.diffNormal, L.diffNormal],
    ['hard', BUTTONS.diffHard, L.diffHard],
  ];
  for (const [key, rect, caption] of difficulties) {
    const active = g.diff === key;
    box(ctx, rect.x, rect.y, rect.w, rect.h, active ? PAL.hero : 'rgba(27,58,75,0.75)');
    box(ctx, rect.x, rect.y, rect.w, 4, active ? PAL.accent : PAL.mid);
    centred(ctx, caption, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 15, WHITE);
  }

  paintBigButton(ctx, BUTTONS.start, L.start, g.t);
  if (best > 0) centred(ctx, L.best + ' ' + best, 480, 492, 17, PAL.cream);
}

function paintResults(ctx, g, L, best) {
  const art = sprites.get('title-bg');
  if (loaded(art)) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(art, 0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }

  plate(ctx, 248, 84, 464, 308, 0.88);
  centred(ctx, L.win, 480, 128, 42, PAL.accent);
  centred(ctx, L.reasons[g.endReason] || '', 480, 164, 17, PAL.cream);
  // NEW BEST marker (review fix): main.js sets g.newBest when this
  // run beat the stored record; it throbs so the moment lands.
  if (g.newBest) {
    const size = 23 + Math.sin(g.t * 7) * 2;
    centred(ctx, '★ ' + (L.newBest || 'NEW BEST!') + ' ★', 480, 192, size, PAL.accent);
  }

  const tier = missionTier(g);
  const medalLine = tier
    ? L.medal + ' ' + L.tiers[tier] + ' (' + MISSIONS.find((m) => m.id === tier).rings + '★)'
    : L.noMedal;
  // Score count-up (retest polish): the total rolls up over ~1.2 s
  // with an ease-out so the final number lands with weight instead
  // of appearing flat. world.js advances g.resultsT in win mode.
  const roll = Math.min(1, (g.resultsT || 0) / 1.2);
  const shownScore = Math.round(g.score * (1 - Math.pow(1 - roll, 3)));
  const rows = [
    L.score + '  ' + shownScore,
    '★ ' + g.ringsGot + '   ' + L.bestCombo + ' x' + g.bestCombo,
    // Goal actually reached (2500/2500) + levels, not 2420/2500.
    // Kept compact so the row stays inside the results plate.
    L.dist + ' ' + Math.min(GOAL_M, Math.floor(g.distance)) + '/' + GOAL_M + 'M · LV ' +
      g.bossesDown + '/3 · ' + L.continues + ' ×' + g.continues,
    medalLine,
    L.best + '  ' + best,
  ];
  rows.forEach((row, i) => {
    centred(ctx, row, 480, 228 + i * 31, 19, i === 3 ? PAL.accent : PAL.skyLight);
  });

  paintBigButton(ctx, BUTTONS.again, L.again, g.t);
}

// GAME OVER menu (fall/death design): the frozen scene dims
// behind a plate naming the cause, the level reached and the
// score, then the three choices — Continue at this level's
// checkpoint (shows continues left, greyed out when exhausted),
// Restart Level, Title. Dying on level 2 keeps level 2 in every
// branch; nothing here can send the player back to level 1.
function paintGameOver(ctx, g, L, best) {
  ctx.save();
  ctx.globalAlpha = 0.58;
  box(ctx, 0, 0, VIEW.w, VIEW.h, PAL.ink);
  ctx.restore();
  plate(ctx, 248, 48, 464, 452, 0.94);
  centred(ctx, 'GAME OVER', 480, 102, 50, PAL.scarf);
  centred(ctx, L.reasons[g.endReason] || L.reasons.shot, 480, 142, 16, PAL.cream);
  centred(ctx,
    'LEVEL ' + g.level + ' · ' + L.score + ' ' + g.score + ' · ' + L.kills + ' ' + g.kills,
    480, 178, 19, PAL.skyLight);
  centred(ctx, '★ ' + g.ringsGot + '   ' + L.best + ' ' + Math.max(best, g.score),
    480, 208, 17, PAL.skyLight);
  const left = g.continuesLeft;
  const note = left > 0 ? L.continuesLeft(left) : L.noContinues;
  // The English note is 52 chars: at 17px monospace it ran past
  // both edges of the plate (side clipping). Long notes shrink
  // to fit the plate; short ones keep the larger size.
  centred(ctx, note, 480, 244, note.length > 44 ? 14 : 17,
    left > 0 ? PAL.accent : PAL.scarf);
  paintBigButton(ctx, BUTTONS.overContinue,
    left > 0 ? L.continueBtn + ' ×' + left : L.continueBtn + ' ×0',
    0, left <= 0); // no pulsing/jitter on GAME OVER menu
  paintBigButton(ctx, BUTTONS.overRestart, L.restartLevel, 0);
  paintBigButton(ctx, BUTTONS.overTitle, L.toTitle, 0);
}

// Boss entrance (retest upgrade, v3 front-loaded): the sky is
// already dark in the first frames of the warning — reviewers
// found the old slow ramp (alpha 0.25 at t=0) read as "nothing
// happened" until the boss was nearly on screen. Darkening now
// starts at 0.48 and deepens to 0.70, and the silhouette enters
// sooner and darker. The boss looms in as a black silhouette
// sliding from the right edge while the WARNING banner strobes
// over it — dread first, details later.
// The silhouette is the real boss sprite under brightness(0), so
// each boss keeps its own unmistakable outline.
function paintWarning(ctx, g, L) {
  if (g.warnT <= 0) return;
  const next = BOSSES[g.bossesDown];
  const progress = Math.min(1, Math.max(0, 1 - g.warnT / 2.2));
  ctx.save();
  ctx.globalAlpha = 0.48 + progress * 0.22; // dark from frame one (v3)
  box(ctx, 0, 0, VIEW.w, VIEW.h, PAL.ink);
  ctx.restore();
  if (next) {
    const img = sprites.get(next.kind);
    if (loaded(img)) {
      const width = 252;
      const height = heightForWidth(img, width);
      const x = VIEW.w + 36 - progress * 236; // silhouette in frame earlier (v3)
      const y = 265 + Math.sin(g.t * 2.2) * 14;
      ctx.save();
      ctx.globalAlpha = 0.62 + progress * 0.33; // readable silhouette at once (v3)
      ctx.filter = 'brightness(0)';
      ctx.drawImage(img, x - width / 2, y - height / 2, width, height);
      ctx.restore();
    }
  }
  if (Math.floor(g.t * 4) % 2 !== 0) return;
  box(ctx, 0, 196, VIEW.w, 92, 'rgba(230,57,70,0.88)');
  box(ctx, 0, 196, VIEW.w, 6, PAL.accent);
  box(ctx, 0, 282, VIEW.w, 6, PAL.accent);
  centred(ctx, '⚠ WARNING ⚠', 480, 232, 52, WHITE);
  centred(ctx, L.warnSub, 480, 268, 17, PAL.cream);
}

// MISSION COMPLETE card after every boss kill, headline popping in.
function paintMissionComplete(ctx, g, L) {
  if (g.clearT <= 0) return;
  ctx.save();
  ctx.globalAlpha = 0.45;
  box(ctx, 0, 0, VIEW.w, VIEW.h, PAL.ground);
  ctx.restore();
  plate(ctx, 198, 118, 564, 286, 0.92);

  const pop = 1 + Math.max(0, g.clearT - 2.6) * 0.35;
  ctx.save();
  ctx.translate(480, 190);
  ctx.scale(pop, pop);
  centred(ctx, 'MISSION COMPLETE', 0, 0, 47, PAL.accent);
  ctx.restore();

  centred(ctx, '★ ★ ★', 480, 238, 30, PAL.accent);
  centred(ctx, L.levelClear(g.clearLevel), 480, 278, 21, PAL.cream);
  centred(
    ctx,
    L.score + '  ' + g.score + '    ★ ' + g.ringsGot + '    ' + L.kills + ' ' + g.kills,
    480, 316, 20, PAL.skyLight,
  );
  centred(
    ctx,
    g.bossesDown >= 3 ? L.finalClear : L.nextLevel(g.clearLevel + 1),
    480, 356, 18, PAL.accent,
  );
}

// Pause overlay: dimmed frozen world, plate, three choices.
function paintPause(ctx, g, L) {
  if (!g.paused) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  box(ctx, 0, 0, VIEW.w, VIEW.h, PAL.ground);
  ctx.restore();
  plate(ctx, 298, 108, 364, 336, 0.94);
  centred(ctx, '⏸ ' + L.paused, 480, 162, 40, PAL.accent);
  centred(ctx, 'LEVEL ' + g.level + ' · ' + L.score + ' ' + g.score, 480, 204, 17, PAL.skyLight);
  paintBigButton(ctx, BUTTONS.resume, L.resume, 0);
  paintBigButton(ctx, BUTTONS.restart, L.restartLevel, 0);
  paintBigButton(ctx, BUTTONS.toTitle, L.toTitle, 0);
}

function paintLanguageToggle(ctx, L) {
  const rect = BUTTONS.lang;
  ctx.save();
  ctx.globalAlpha = 0.85;
  box(ctx, rect.x, rect.y, rect.w, rect.h, PAL.ground);
  ctx.restore();
  box(ctx, rect.x, rect.y, rect.w, 4, PAL.accent);
  centred(ctx, L.langBtn, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 16, PAL.cream);
}

/* ------------------------------------------------------------------ */
/* Frame entry point.  The world shakes on impact; the interface     */
/* does not, so text stays readable through every hit.               */
/* ------------------------------------------------------------------ */

export function render(ctx, g, L, best) {
  ctx.save();
  if (g.shake > 0 && g.mode === 'play' && !g.paused && g.clearT <= 0) { // menus/pause/clear never shake
    ctx.translate(
      (scatter(g.t * 91) - 0.5) * g.shake,
      (scatter(g.t * 57) - 0.5) * g.shake,
    );
  }
  paintSky(ctx, g);
  for (const isle of g.islands) paintIsland(ctx, isle, g.t);
  for (const ring of g.rings) paintRing(ctx, ring, g.t);
  for (const bird of g.birds) paintBird(ctx, bird);
  paintCombat(ctx, g);
  paintParticles(ctx, g);
  if (g.mode !== 'title' && g.mode !== 'over') {
    // Invincibility (fall bounce included) flashes the plane.
    drawPlane(ctx, g.plane.x, g.plane.y, g.plane.pitch, g.t, g.invuln > 0);
  }
  paintSpeedStreaks(ctx, g);
  paintForeground(ctx, g);
  paintWarningZone(ctx, g);
  // Weak-point core above particles/streaks/foreground (retest):
  // the ×2 target must never hide under its own hit sparks.
  paintBossCore(ctx, g);
  ctx.restore();

  if (g.flash > 0) {
    ctx.save();
    ctx.globalAlpha = g.flash * 0.55;
    ctx.fillStyle = PAL.scarf;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }

  if (g.mode === 'play') paintHud(ctx, g, L);
  if (g.mode === 'title') paintTitle(ctx, g, L, best);
  if (g.mode === 'win') paintResults(ctx, g, L, best);
  if (g.mode === 'over') paintGameOver(ctx, g, L, best);

  paintWarning(ctx, g, L);
  if (g.bannerT > 0 && g.mode === 'play' && g.clearT <= 0) {
    // LEVEL / RESPAWN / POWER UP banner (review fix): it used to sit
    // at y168 across the HUD status column and boss bar. It now rides
    // on a dark pill just above the journey progress bar, clear of
    // every HUD element and of the boss name/HP band.
    ctx.save();
    ctx.globalAlpha = 0.72;
    box(ctx, 290, 446, 380, 48, PAL.ground);
    ctx.restore();
    box(ctx, 290, 446, 380, 4, PAL.accent);
    centred(ctx, g.banner, 480, 471, 34, PAL.accent);
  }
  paintMissionComplete(ctx, g, L);
  paintPause(ctx, g, L);
  paintLanguageToggle(ctx, L);
}
