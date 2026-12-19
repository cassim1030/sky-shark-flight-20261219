// render.js — SKY SHARK renderer. Sprites from the approved pixel
// concept art (plane/isles/rings/clouds) plus original rubber-hose
// cartoon monsters & bosses (1930s style, Cassim direction).
// Palette V2-03 as a set; ACCENT gold only on rings/lamps/bullets.
// Phaser patterns adapted to plain canvas: preload manifest,
// pixelArt, parallax scrollFactors, shake/flash, sine tweens.

import { VIEW, GOAL_M, MISSIONS, instruments, missionTier } from './world.js';

export const PAL = {
  hero: '#FF7F50', heroDark: '#D95D33', heroLight: '#FFA07E',
  sky: '#62B6CB', skyLight: '#BFE7F2', skyDeep: '#2E8FC4',
  mid: '#457B9D', midDark: '#2E5A78', ground: '#1B3A4B',
  accent: '#FFD166', accentDark: '#E0A83C',
  grass: '#4FAE7C', cream: '#FFF6E5', scarf: '#E63946', ink: '#12303F',
};

// --- Asset manifest (Phaser preload pattern) -------------------------
const ASSETS = [
  'plane', 'windmill-isle', 'lighthouse-isle', 'torii-isle', 'onsen-isle',
  'castle-isle', 'pagoda-isle', 'academy-isle',
  'star-ring', 'cloud', 'cloud2', 'cloud3', 'waterfall', 'blades', 'bird',
  'fg-left', 'fg-right', 'cloud-sea', 'title-bg',
  'foe-imp', 'foe-mine', 'foe-cloud', 'foe-whale', 'explosion',
  'boss-cloud', 'boss-whale', 'boss-imp',
];
const IMG = {};
for (const name of ASSETS) {
  const img = new Image();
  img.src = `assets/${name}.${name === 'title-bg' ? 'jpg' : 'png'}`;
  IMG[name] = img;
}
const ready = (img) => img && img.complete && img.naturalWidth > 0;

function sprite(ctx, name, cx, cy, w, alpha = 1) {
  const img = IMG[name];
  if (!ready(img)) return 0;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
  return h;
}

function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// --- Plane: the concept-art shark pilot, trimmed sprite --------------
export function drawPlane(ctx, x, y, pitch, t, blink, scale = 1) {
  const w = 196 * scale;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3.2) * 3); // gentle bob (tween)
  ctx.rotate(pitch);
  if (blink && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  const img = IMG.plane;
  if (ready(img)) {
    const h = (w * img.naturalHeight) / img.naturalWidth;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    // Spinning propeller blur over the sprite's nose (pixelfx glow).
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + Math.sin(t * 40) * 0.12;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(w * 0.40, h * 0.06, w * 0.045, h * 0.34, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// --- Islands: concept sprites, waterfall + blade overlays ------------
// Only the two cleanly cut concept isles are used; the old far-isle /
// pine-isle cutouts left ghostly semi-transparent rectangles in the
// sky and were removed (polish pass 2026-12-19).
// Seven island variants: windmill/lighthouse from the concept art
// plus five Japanese-isekai isles (torii shrine, onsen bathhouse,
// castle keep, bamboo pagoda, crystal academy) generated in the
// same pixel style/palette and keyed from magenta (2026-12-19,
// Cassim: 「多參考日本異世界的遊戲素材」).
const ISLE_SPRITE = {
  windmill: 'windmill-isle', lighthouse: 'lighthouse-isle',
  torii: 'torii-isle', onsen: 'onsen-isle', castle: 'castle-isle',
  pagoda: 'pagoda-isle', academy: 'academy-isle',
  waterfall: 'torii-isle', pine: 'pagoda-isle',
};
const FAR_ISLES = ['windmill-isle', 'torii-isle', 'castle-isle',
  'lighthouse-isle', 'pagoda-isle', 'onsen-isle', 'academy-isle'];

function drawIsland(ctx, isle, t) {
  const name = ISLE_SPRITE[isle.kind] || 'windmill-isle';
  const img = IMG[name];
  if (!ready(img)) return;
  const w = isle.w * 1.18;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  const cx = isle.x + isle.w / 2;
  ctx.save();
  if (isle.top) {
    // Hanging isle: flip the concept sprite vertically.
    ctx.translate(cx, -h * 0.18);
    ctx.scale(1, -1);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    const bottom = VIEW.h - 26;
    ctx.drawImage(img, cx - w / 2, bottom - h, w, h);
    // Waterfall is part of the solid island sprite now.
    if (isle.kind === 'lighthouse') {
      // Sweeping lamp beam (ACCENT, additive glow).
      const lampX = cx + w * 0.06, lampY = bottom - h * 0.93;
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
  ctx.restore();
}

// --- Star ring: complete gold ring, coin-spin + pulsing glow --------
// The ring spins like a rotating coin: scaleX oscillates through a
// full 360° turn (edge-on at the quarter turns) on a ~2.6s cycle,
// phase-offset per ring so a row of rings ripples. The sprite itself
// is a complete closed ring (redrawn 2026-12-19; the concept crop had
// a chunk eaten from its upper-right arc by alpha cleanup).
function starRing(ctx, ring, t) {
  const bob = Math.sin(ring.pulse) * 4;
  const pulse = 1 + Math.sin(ring.pulse * 2) * 0.07;
  const spin = Math.cos(t * 2.4 + ring.pulse * 1.7);
  const scaleX = Math.max(0.16, Math.abs(spin));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.30 + Math.sin(ring.pulse * 2) * 0.12;
  const grad = ctx.createRadialGradient(ring.x, ring.y + bob, 4, ring.x, ring.y + bob, ring.r + 26);
  grad.addColorStop(0, 'rgba(255,209,102,0.9)');
  grad.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(ring.x, ring.y + bob, ring.r + 26, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const img = IMG['star-ring'];
  if (ready(img)) {
    const w = ring.r * 2.5 * pulse;
    const h = (w * img.naturalHeight) / img.naturalWidth;
    ctx.save();
    ctx.translate(ring.x, ring.y + bob);
    ctx.scale(scaleX, 1);
    // Edge-on flash: brighten as the ring turns side-on.
    if (scaleX < 0.35) ctx.filter = 'brightness(1.35)';
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  // Sparkle dither (pixelfx).
  for (let i = 0; i < 4; i++) {
    const a = t * 2.4 + i * (Math.PI / 2) + ring.pulse;
    px(ctx, ring.x + Math.cos(a) * (ring.r + 12), ring.y + bob + Math.sin(a) * (ring.r + 12),
      4, 4, i % 2 ? '#FFFFFF' : PAL.accent);
  }
}

function bird(ctx, b) {
  const flap = Math.sin(b.flap) * 3;
  sprite(ctx, 'bird', b.x, b.y + flap, 52);
}

// Rubber-hose monsters: squash-and-stretch bob, white hit-flash.
function foeSprite(ctx, name, x, y, w, t, flash) {
  const img = IMG[name];
  if (!ready(img)) return;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  const sq = 1 + Math.sin(t * 7) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2 - sq > 1.05 ? 1 : 1 / sq, sq);
  if (flash > 0) ctx.filter = 'brightness(2.6) saturate(0.2)';
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function combat(ctx, g) {
  for (const foe of g.foes) {
    foeSprite(ctx, 'foe-' + foe.kind, foe.x, foe.y, foe.w, foe.t, foe.flash);
    if (foe.hp < foe.maxHp) { // mini HP pips on tanky foes
      px(ctx, foe.x - 24, foe.y - foe.w * 0.52, 48, 6, PAL.ink);
      px(ctx, foe.x - 23, foe.y - foe.w * 0.52 + 1, 46 * foe.hp / foe.maxHp, 4, PAL.scarf);
    }
  }
  if (g.boss) {
    const b = g.boss;
    foeSprite(ctx, b.kind, b.x, b.y, 252, b.t, b.flash);
    // Weak-point core: pulsing gold ring (R-Type), x2 damage.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.65 + Math.sin(g.t * 8) * 0.3;
    ctx.beginPath(); ctx.arc(b.x - 34, b.y, 30 + Math.sin(g.t * 8) * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Tracer bullets with glow.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of g.bullets) {
    ctx.strokeStyle = 'rgba(255,160,40,0.75)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(b.x - 26, b.y - b.vy * 0.03); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = '#FFF6E5'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x - 18, b.y - b.vy * 0.02); ctx.lineTo(b.x + 4, b.y); ctx.stroke();
  }
  for (const s of g.shots) { // enemy orbs
    const grad = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 13);
    grad.addColorStop(0, '#FFF6E5'); grad.addColorStop(0.45, PAL.hero); grad.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (g.muzzle > 0) { // muzzle flash star at the nose
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = PAL.accent;
    const mx = g.plane.x + 92, my = g.plane.y + 4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + g.t * 30, r = i % 2 ? 7 : 19;
      ctx[i ? 'lineTo' : 'moveTo'](mx + Math.cos(a) * r, my + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const d of g.drops) {
    if (d.kind === 'power') { // Gradius-style power capsule
      ctx.save();
      ctx.translate(d.x, d.y);
      px(ctx, -17, -13, 34, 26, PAL.scarf);
      px(ctx, -17, -13, 34, 6, PAL.heroLight);
      text(ctx, 'P', 0, 1, 19, '#FFFFFF', 'center');
      ctx.restore();
    } else sprite(ctx, 'star-ring', d.x, d.y, 44);
  }
  for (const b of g.booms) { // explosion sprite, grows and fades
    if (b.t < 0) continue;
    const img = IMG.explosion;
    if (!ready(img)) continue;
    const w = 150 * b.scale * (0.55 + b.t * 1.5);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - b.t / 0.55);
    ctx.drawImage(img, b.x - w / 2, b.y - w / 2, w, w);
    ctx.restore();
  }
  if (g.shotLv >= 3 && g.mode === 'play') { // option follower
    sprite(ctx, 'plane', g.plane.x - 26, g.plane.y - 74 + Math.sin(g.t * 5) * 4, 52);
  }
}

// --- Background: concept sky, far isles, clouds, cloud sea -----------
function background(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#1E8FD2');
  grad.addColorStop(0.45, PAL.sky);
  grad.addColorStop(1, '#CDEFF8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Far floating isles (scrollFactor 0.25): the two clean concept
  // isles at small size, uniformly hazed — clean alpha, no remnants.
  const far = (g.distance * 5) % 640;
  for (let i = -1; i < 3; i++) {
    const x = i * 640 - far + hash(i + Math.floor(g.distance / 128)) * 90 + 150;
    const y = 150 + hash(i * 3 + 1) * 70;
    sprite(ctx, FAR_ISLES[i % FAR_ISLES.length], x, y, 84, 0.28);
  }
  // Drifting whole cumulus clouds (scrollFactor 0.45): three complete
  // puffy variants, closed silhouette, blue-grey underside, warm rim.
  const CLOUDS = ['cloud', 'cloud2', 'cloud3'];
  const drift = (g.t * 16 + g.distance * 11) % 460;
  for (let i = -1; i < 4; i++) {
    sprite(ctx, CLOUDS[Math.abs(i) % 3],
      i * 460 - drift + hash(i * 7) * 90 + 160,
      84 + hash(i * 3) * 110, 240, 0.96);
  }
  // Cloud sea along the bottom: overlapping whole clouds.
  const sea = (g.distance * 20) % 380;
  for (let i = -1; i < 4; i++) {
    sprite(ctx, CLOUDS[Math.abs(i) % 3], i * 380 - sea + 190, VIEW.h - 6, 360, 0.96);
    sprite(ctx, CLOUDS[(Math.abs(i) + 1) % 3], i * 380 - sea + 340, VIEW.h + 22, 410, 1);
  }
}

function foreground(ctx, g) {
  // Concept foreground rocks sweeping past (scrollFactor 1.4).
  const off = (g.distance * 44) % 980;
  for (let i = -1; i < 3; i++) {
    const x = i * 980 - off;
    sprite(ctx, 'fg-left', x + 90, VIEW.h + 66, 240, 0.95);
    sprite(ctx, 'fg-right', x + 890, VIEW.h + 64, 220, 0.95);
  }
}

// Speed lines when throttling hard — juice, sells velocity.
function speedLines(ctx, g) {
  if (g.mode !== 'play' || g.speed < 255) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, (g.speed - 255) / 160);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const y = hash(i * 17 + Math.floor(g.t * 9)) * VIEW.h;
    const x = VIEW.w - ((g.t * 900 + i * 173) % (VIEW.w + 220));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 74, y); ctx.stroke();
  }
  ctx.restore();
}

// --- HUD / panels (pixel-styled, concept palette) --------------------
function panel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.globalAlpha = alpha;
  px(ctx, x, y, w, h, PAL.ground);
  ctx.restore();
  px(ctx, x, y, w, 5, PAL.accent);
  px(ctx, x, y + h - 5, w, 5, PAL.mid);
  px(ctx, x, y, 5, h, PAL.mid);
  px(ctx, x + w - 5, y, 5, h, PAL.mid);
  for (const [rx, ry] of [[x + 10, y + 10], [x + w - 16, y + 10], [x + 10, y + h - 16], [x + w - 16, y + h - 16]]) {
    px(ctx, rx, ry, 6, 6, PAL.accentDark);
  }
}

function text(ctx, str, x, y, size, color, align = 'left', bold = true) {
  ctx.save();
  ctx.font = `${bold ? '700 ' : ''}${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(18,48,63,0.85)';
  ctx.fillText(str, x + 2, y + 2); // pixel drop shadow
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function gauge(ctx, x, y, w, frac, color) {
  px(ctx, x, y, w, 13, PAL.ink);
  px(ctx, x + 2, y + 2, Math.max(0, (w - 4) * Math.max(0, Math.min(1, frac))), 9, color);
}

function hud(ctx, g, L) {
  const ins = instruments(g);
  ctx.save();
  ctx.globalAlpha = 0.82;
  px(ctx, 0, 0, VIEW.w, 62, PAL.ground);
  ctx.restore();
  px(ctx, 0, 62, VIEW.w, 4, PAL.accent);
  const cells = [
    [L.alt, `${ins.altFt} FT`],
    [L.spd, `${ins.speedKt} KT`],
    [L.hdg, `${String(ins.heading).padStart(3, '0')}°`],
    [L.dist, `${ins.distM}/${GOAL_M} M`],
  ];
  cells.forEach(([label, value], i) => {
    const x = 22 + i * 148;
    text(ctx, label, x, 16, 12, PAL.skyLight);
    text(ctx, value, x, 40, 24, PAL.accent);
    if (i > 0) px(ctx, x - 14, 10, 3, 44, PAL.mid);
  });
  text(ctx, L.fuel, 692, 46, 12, PAL.cream);
  gauge(ctx, 736, 40, 64, g.fuel / 100, g.fuel < 25 ? PAL.scarf : PAL.accent);
  text(ctx, L.hull, 692, 14, 12, PAL.cream);
  for (let i = 0; i < 3; i++) {
    // Hull hearts as mini concept planes.
    sprite(ctx, 'plane', 742 + i * 29, 15, 24, i < g.hull ? 1 : 0.22);
  }
  text(ctx, `${L.score} ${g.score}`, 938, 20, 21, PAL.cream, 'right');
  if (g.combo > 1) {
    // Combo pop: scale pulses with the chain (juice).
    const pop = 19 + Math.min(9, g.combo) + Math.sin(g.t * 10) * 1.5;
    text(ctx, `${L.combo} x${g.combo}`, 938, 46, pop, PAL.accent, 'right');
  } else {
    text(ctx, `★ ${g.ringsGot}`, 938, 46, 18, PAL.accent, 'right');
  }
  // Progress strip to the lighthouse, mini plane marker.
  px(ctx, 14, VIEW.h - 30, VIEW.w - 28, 22, 'rgba(27,58,75,0.72)');
  px(ctx, 22, VIEW.h - 22, VIEW.w - 44, 7, 'rgba(255,255,255,0.35)');
  px(ctx, 22, VIEW.h - 22, (VIEW.w - 44) * Math.min(1, g.distance / GOAL_M), 7, PAL.accent);
  sprite(ctx, 'plane', 22 + (VIEW.w - 44) * Math.min(1, g.distance / GOAL_M), VIEW.h - 19, 30);
  text(ctx, 'LEVEL ' + g.level, 66, 84, 19, PAL.cream, 'center');
  if (g.shotLv > 1) text(ctx, 'SHOT Lv' + g.shotLv, 66, 106, 14, PAL.accent, 'center');
  // Bombs + chain multiplier (Danmaku Unlimited scoring).
  text(ctx, '💣×' + g.bombs, 66, 130, 16, g.bombs > 0 ? PAL.accent : PAL.mid, 'center');
  if (g.chain > 2) {
    const mult = 1 + Math.min(4, Math.floor(g.chain / 8));
    text(ctx, 'CHAIN ' + g.chain + '  ×' + mult, 66, 154, 15, PAL.accent, 'center');
    px(ctx, 26, 162, 80 * Math.max(0, g.chainT / 3), 4, PAL.accent);
  }
  if (g.grazes > 0) text(ctx, 'GRAZE ' + g.grazes, 66, 182, 13, PAL.skyLight, 'center');
  if (g.boss) { // boss HP bar with name (Darius/Cuphead)
    const b = g.boss;
    text(ctx, '⚠ ' + b.name + ' ⚠', 480, 112, 21, PAL.scarf, 'center');
    px(ctx, 278, 126, 404, 16, PAL.ink);
    px(ctx, 281, 129, 398 * Math.max(0, b.hp) / b.maxHp, 10,
      b.hp <= b.maxHp / 2 ? PAL.scarf : PAL.hero);
    for (let i = 1; i < 10; i++) px(ctx, 278 + i * 40, 126, 3, 16, PAL.ground);
  }
  // Touch FIRE button.
  const f = BUTTONS.fire;
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = PAL.scarf;
  ctx.beginPath(); ctx.arc(f.x + 44, f.y + 44, 42, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = PAL.accent; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
  text(ctx, 'FIRE', f.x + 44, f.y + 45, 21, '#FFFFFF', 'center');
  // Touch BOMB button (smaller, left of FIRE).
  const bb = BUTTONS.bomb;
  ctx.save(); ctx.globalAlpha = g.bombs > 0 ? 0.8 : 0.35;
  ctx.fillStyle = PAL.ground;
  ctx.beginPath(); ctx.arc(bb.x + 32, bb.y + 32, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PAL.accent; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
  text(ctx, 'BOMB', bb.x + 32, bb.y + 33, 14, '#FFFFFF', 'center');
  if (g.bombFlash > 0) { // smart-bomb shockwave flash
    ctx.save(); ctx.globalAlpha = g.bombFlash * 0.9; ctx.fillStyle = '#FFF6E5';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h); ctx.restore();
    ctx.save(); ctx.strokeStyle = PAL.accent; ctx.lineWidth = 8;
    ctx.globalAlpha = g.bombFlash;
    ctx.beginPath(); ctx.arc(g.plane.x, g.plane.y, (0.45 - g.bombFlash) * 1900, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export const BUTTONS = {
  start: { x: 360, y: 402, w: 240, h: 56 },
  again: { x: 360, y: 408, w: 240, h: 56 },
  lang: { x: 856, y: 452, w: 88, h: 34 },
  fire: { x: 852, y: 356, w: 88, h: 88 }, // touch FIRE button
  bomb: { x: 768, y: 380, w: 64, h: 64 }, // touch BOMB button
  diffEasy: { x: 306, y: 354, w: 104, h: 30 },
  diffNormal: { x: 428, y: 354, w: 104, h: 30 },
  diffHard: { x: 550, y: 354, w: 104, h: 30 },
};

function button(ctx, b, label, t) {
  const pulse = Math.sin(t * 5) * 2;
  px(ctx, b.x + 4, b.y + pulse + 6, b.w, b.h, 'rgba(18,48,63,0.55)');
  px(ctx, b.x, b.y + pulse, b.w, b.h, PAL.hero);
  px(ctx, b.x, b.y + pulse, b.w, 8, PAL.heroLight);
  px(ctx, b.x, b.y + b.h - 8 + pulse, b.w, 8, PAL.heroDark);
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + pulse, 27, '#FFFFFF', 'center');
}

function titleScreen(ctx, g, L, best) {
  // Full concept art as the title backdrop — first screen sells it.
  const bg = IMG['title-bg'];
  if (ready(bg)) ctx.drawImage(bg, 0, 0, VIEW.w, VIEW.h);
  panel(ctx, 206, 30, 548, 362, 0.84);
  text(ctx, 'SKY SHARK', 480, 96, 58, PAL.accent, 'center');
  text(ctx, L.subtitle, 480, 138, 19, PAL.cream, 'center');
  drawPlane(ctx, 480, 208, -0.06, g.t, false, 1.12);
  text(ctx, L.how1, 480, 284, 17, PAL.skyLight, 'center');
  text(ctx, L.how2, 480, 308, 16, PAL.accent, 'center');
  text(ctx, L.how3, 480, 326, 15, PAL.skyLight, 'center');
  text(ctx, L.how4, 480, 346, 14, PAL.accent, 'center');
  // Difficulty select (Sine Mora EX / Sky Force): tap or keys 1/2/3.
  for (const [key, btn, label] of [['easy', BUTTONS.diffEasy, L.diffEasy],
      ['normal', BUTTONS.diffNormal, L.diffNormal], ['hard', BUTTONS.diffHard, L.diffHard]]) {
    const on = g.diff === key;
    px(ctx, btn.x, btn.y, btn.w, btn.h, on ? PAL.hero : 'rgba(27,58,75,0.75)');
    px(ctx, btn.x, btn.y, btn.w, 4, on ? PAL.accent : PAL.mid);
    text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 15, '#FFFFFF', 'center');
  }
  button(ctx, BUTTONS.start, L.start, g.t);
  if (best > 0) text(ctx, `${L.best} ${best}`, 480, 492, 17, PAL.cream, 'center');
}

function endScreen(ctx, g, L, best) {
  const win = g.mode === 'win';
  const bg = IMG['title-bg'];
  if (ready(bg)) {
    ctx.save(); ctx.globalAlpha = 0.55;
    ctx.drawImage(bg, 0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }
  panel(ctx, 248, 92, 464, 292, 0.88);
  text(ctx, win ? L.win : L.crash, 480, 140, 42, win ? PAL.accent : PAL.hero, 'center');
  text(ctx, L.reasons[g.endReason] || '', 480, 178, 17, PAL.cream, 'center');
  const tier = missionTier(g);
  const lines = [
    `${L.score}  ${g.score}`,
    `★ ${g.ringsGot}   ${L.bestCombo} x${g.bestCombo}`,
    `${L.dist}  ${Math.floor(g.distance)} / ${GOAL_M} M`,
    tier ? `${L.medal} ${L.tiers[tier]} (${MISSIONS.find((m) => m.id === tier).rings}★)` : L.noMedal,
    `${L.best}  ${best}`,
  ];
  lines.forEach((line, i) => text(ctx, line, 480, 218 + i * 31, 20, i === 3 ? PAL.accent : PAL.skyLight, 'center'));
  button(ctx, BUTTONS.again, L.again, g.t);
}

export function render(ctx, g, L, best) {
  ctx.save();
  if (g.shake > 0) { // camera shake on hit (Phaser cameras pattern)
    ctx.translate((hash(g.t * 91) - 0.5) * g.shake, (hash(g.t * 57) - 0.5) * g.shake);
  }
  background(ctx, g);
  for (const isle of g.islands) drawIsland(ctx, isle, g.t);
  for (const ring of g.rings) starRing(ctx, ring, g.t);
  for (const b of g.birds) bird(ctx, b);
  combat(ctx, g);
  // Particles: pixelfx two-layer — colour blocks + additive glow.
  for (const p of g.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / (p.max || 1));
    px(ctx, p.x, p.y, p.size, p.size, p.color);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.6;
    px(ctx, p.x - 2, p.y - 2, p.size + 4, p.size + 4, p.color);
    ctx.restore();
  }
  if (g.mode !== 'title') {
    drawPlane(ctx, g.plane.x, g.plane.y, g.plane.pitch, g.t, g.invuln > 0);
  }
  speedLines(ctx, g);
  foreground(ctx, g);
  ctx.restore();

  if (g.flash > 0) { // camera flash on hit
    ctx.save();
    ctx.globalAlpha = g.flash * 0.55;
    ctx.fillStyle = PAL.scarf;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }
  if (g.mode === 'play') hud(ctx, g, L);
  if (g.mode === 'title') titleScreen(ctx, g, L, best);
  if (g.mode === 'win' || g.mode === 'crash') endScreen(ctx, g, L, best);
  if (g.warnT > 0 && Math.floor(g.t * 4) % 2 === 0) { // Darius WARNING
    px(ctx, 0, 196, VIEW.w, 92, 'rgba(230,57,70,0.88)');
    px(ctx, 0, 196, VIEW.w, 6, PAL.accent);
    px(ctx, 0, 282, VIEW.w, 6, PAL.accent);
    text(ctx, '⚠ WARNING ⚠', 480, 232, 52, '#FFFFFF', 'center');
    text(ctx, L.warnSub, 480, 268, 17, PAL.cream, 'center');
  }
  if (g.bannerT > 0 && g.mode === 'play' && g.clearT <= 0) {
    text(ctx, g.banner, 480, 168, 44, PAL.accent, 'center');
  }
  if (g.clearT > 0) { // MISSION COMPLETE after every boss
    ctx.save(); ctx.globalAlpha = 0.45; px(ctx, 0, 0, VIEW.w, VIEW.h, PAL.ground); ctx.restore();
    panel(ctx, 198, 118, 564, 286, 0.92);
    const pop = 1 + Math.max(0, g.clearT - 2.6) * 0.35;
    ctx.save();
    ctx.translate(480, 190); ctx.scale(pop, pop);
    text(ctx, 'MISSION COMPLETE', 0, 0, 47, PAL.accent, 'center');
    ctx.restore();
    text(ctx, '★ ★ ★', 480, 238, 30, PAL.accent, 'center');
    text(ctx, L.levelClear(g.clearLevel), 480, 278, 21, PAL.cream, 'center');
    text(ctx, `${L.score}  ${g.score}    ★ ${g.ringsGot}    ${L.kills} ${g.kills}`,
      480, 316, 20, PAL.skyLight, 'center');
    text(ctx, g.bossesDown >= 3 ? L.finalClear : L.nextLevel(g.clearLevel + 1),
      480, 356, 18, PAL.accent, 'center');
  }
  const b = BUTTONS.lang;
  ctx.save(); ctx.globalAlpha = 0.85; px(ctx, b.x, b.y, b.w, b.h, PAL.ground); ctx.restore();
  px(ctx, b.x, b.y, b.w, 4, PAL.accent);
  text(ctx, L.langBtn, b.x + b.w / 2, b.y + b.h / 2 + 1, 16, PAL.cream, 'center');
}
