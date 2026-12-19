# SKY SHARK — Cloud-Isle Flight

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

**Fly, shoot, boss-fight your way home.** A chibi shark pilot in a
coral propeller plane crosses pixel-art sky-castle isles, blasting
original 1930s rubber-hose cartoon monsters across **3 levels**,
each ending in a boss fight, threading golden star rings for fuel.

## How to fly

- **Hold** Space / mouse / touch to climb, **release** to dive
- **← / →** throttle: faster finishes sooner but burns more fuel
- **Star rings** refuel (+5) and chain combo points (10 × combo);
  missing one breaks the chain
- **Floating isles and gulls** cost hull (3 hits = down); the cloud
  sea and an empty tank end the sortie too
- **Mission:** reach the lighthouse at 2,600 m. Medals at ★5 bronze,
  ★12 silver, ★20 gold; leftover fuel and hull add to the score
- Lit instruments on the HUD: **ALT / SPD / HDG / DIST**, fuel and
  hull gauges, score and combo, plus a progress strip home
- Full interface in **English / 中文** (L or the corner button),
  synthesized engine hum and chimes (M to mute), best score saved
  locally — storage is sandbox-safe, failures never break the game

## Art direction

Concept-first build: scene, character, story and palette were fixed
and confirmed with concept art before any code. Pixel-art rendering
sprites cropped from the approved concept art; monsters/bosses
are original rubber-hose cartoon sprites. Palette **V2-03 雲海浮島** used as a set — HERO `#FF7F50`
plane, SKY `#62B6CB`, MID `#457B9D`, GROUND `#1B3A4B`, ACCENT
`#FFD166` only on star rings, lamps and lit instruments. Three
parallax layers: far isles and cloud sea, midground windmill /
lighthouse / waterfall isles, dark foreground silhouettes.

## Measured balance

`node tools/validate.mjs` flies a shooting autopilot (aims at foes
and boss cores, dodges shots) through 200 seeded sorties: it clears
all 3 bosses and wins 198/200, averaging 14.8 rings and 30.9 kills.
A sortie lasts about 75 seconds.

Screenshots in `screenshots/` are real headless-Chromium renders
(gameplay / title / home), staged deterministically with `?shot=`
modes that pre-fly the actual game code.

## Run it

```sh
node serve.ts          # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build dossier
```

Plain static files, no dependencies, no network requests, works
offline from `game/index.html`. Source is split by job:
`game/src/world.js` (flight model), `render.js` (pixel renderer),
`audio.js` (synthesized sound), `main.js` (input/loop/storage).
`vendor/makefun-game.ts` is the kit's vendored dossier library.
