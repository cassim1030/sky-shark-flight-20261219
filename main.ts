// SKY SHARK — Cloud-Isle Flight (make.fun best-flight-game-20261219-1200).
// Node 22, standard library only. Hands the game in: copies game/ and
// screenshots/ beside this file to /output (MAKEFUN_OUTPUT_DIR outside
// the grader) and writes /output/dossier.json with the vendored
// make.fun library, unchanged from the kit.
//
//   node serve.ts                                  play locally
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Before copying, it checks the entry is complete (game/index.html,
// the four source modules, 3-4 screenshots within caps) and prints a
// one-line report, so a broken hand-in fails here, not at the gate.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const REQUIRED = [
  'game/index.html',
  'game/src/main.js',
  'game/src/world.js',
  'game/src/render.js',
  'game/src/audio.js',
  'vendor/makefun-game.ts',
  'LICENSE',
];
const missing = REQUIRED.filter((p) => !existsSync(join(here, p)));
if (missing.length > 0) {
  console.error('SKY SHARK hand-in incomplete, missing:', missing.join(', '));
  process.exit(1);
}

const shots = readdirSync(join(here, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  console.error(`SKY SHARK needs 3-4 screenshots, found ${shots.length}`);
  process.exit(1);
}
for (const name of shots) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  if (bytes > 262144) {
    console.error(`SKY SHARK screenshot ${name} is ${bytes} bytes (max 262144)`);
    process.exit(1);
  }
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  `SKY SHARK dossier ${dossier.length} bytes, ${shots.length} screenshots ` +
  `(${shots.join(', ')}), written to ${out}`,
);
