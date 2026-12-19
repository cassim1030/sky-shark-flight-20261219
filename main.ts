// SKY SHARK — Cloud-Isle Flight, submission entry point for the
// make.fun contest best-flight-game-20261219-1200.
//
// What running this file does (Node 22+, no dependencies beyond the
// standard library and the vendored kit code):
//   1. sanity-checks the package that sits beside this file,
//   2. copies game/ and screenshots/ into the output directory
//      (/output on the grader; $MAKEFUN_OUTPUT_DIR for local runs),
//   3. builds dossier.json with the kit's buildDossier, untouched,
//      and refuses to write one that exceeds the size ceiling.
//
// Play locally with `node serve.ts`; dry-run the hand-in with
// `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Kit ceilings, named once so the checks and the dossier options can
// never drift apart.
const LIMITS = {
  textMaxBytes: 163840,
  screenshotMaxCount: 4,
  screenshotMaxBytes: 262144,
  gameMaxFiles: 993,
  gameMaxBytes: 50331648,
  gamePathMaxBytes: 1000,
  dossierMaxBytes: 1572864,
};

function abort(reason: string): never {
  console.error(`SKY SHARK hand-in incomplete — ${reason}`);
  process.exit(1);
}

// --- Package integrity ------------------------------------------------
// Every module the page loads, plus the vendored builder and the
// licence, must be present and non-empty; a zero-byte file would pass
// an existence test yet ship a broken game.
const MUST_SHIP = [
  'game/index.html',
  'game/src/main.js',
  'game/src/world.js',
  'game/src/render.js',
  'game/src/audio.js',
  'vendor/makefun-game.ts',
  'LICENSE',
];

for (const relativePath of MUST_SHIP) {
  const absolutePath = join(here, relativePath);
  if (!existsSync(absolutePath)) abort(`missing ${relativePath}`);
  if (statSync(absolutePath).size === 0) abort(`${relativePath} is empty`);
}

// Screenshots: the contest wants 3-4, each under its byte cap.
const shots = readdirSync(join(here, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();

if (shots.length < 3 || shots.length > LIMITS.screenshotMaxCount) {
  abort(`needs 3-4 screenshots, found ${shots.length}`);
}
for (const name of shots) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  if (bytes === 0) abort(`screenshot ${name} is empty`);
  if (bytes > LIMITS.screenshotMaxBytes) {
    abort(`screenshot ${name} is ${bytes} bytes (max ${LIMITS.screenshotMaxBytes})`);
  }
}

// --- Copy the playable package ---------------------------------------
mkdirSync(destination, { recursive: true });
cpSync(join(here, 'game'), join(destination, 'game'), { recursive: true });
mkdirSync(join(destination, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(destination, 'screenshots'), {
  recursive: true,
});

// --- Build and guard the dossier --------------------------------------
const dossier = buildDossier(destination, {
  text_max_bytes: LIMITS.textMaxBytes,
  screenshots: {
    max: LIMITS.screenshotMaxCount,
    max_bytes: LIMITS.screenshotMaxBytes,
  },
  game_max_files: LIMITS.gameMaxFiles,
  game_max_bytes: LIMITS.gameMaxBytes,
  game_path_max_bytes: LIMITS.gamePathMaxBytes,
});

const dossierBytes = Buffer.byteLength(dossier);
if (dossierBytes > LIMITS.dossierMaxBytes) {
  abort(`dossier is ${dossierBytes} bytes (max ${LIMITS.dossierMaxBytes})`);
}
writeFileSync(join(destination, 'dossier.json'), dossier);

console.log(
  `SKY SHARK dossier ${dossierBytes} bytes, ${shots.length} screenshots ` +
    `(${shots.join(', ')}), written to ${destination}`,
);
