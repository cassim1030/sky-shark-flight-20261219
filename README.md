# SKY SHARK — Cloud-Isle Flight

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

**One button to fly, a throttle to think about.** A chibi shark pilot
in a coral propeller plane crosses a pixel-art sea of floating isles —
windmills, a lighthouse, waterfalls — threading golden star rings to
stay fuelled and reach home before sunset.

![gameplay](screenshots/1-play.jpg)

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
is fully procedural on canvas (snapped pixel clusters, no image
files), in palette **V2-03 雲海浮島** used as a set — HERO `#FF7F50`
plane, SKY `#62B6CB`, MID `#457B9D`, GROUND `#1B3A4B`, ACCENT
`#FFD166` only on star rings, lamps and lit instruments. Three
parallax layers: far isles and cloud sea, midground windmill /
lighthouse / waterfall isles, dark foreground silhouettes.

## Measured balance

`node tools/validate.mjs` flies a ring-seeking autopilot with island
avoidance through the pure world model for 200 seeded sorties
(report: `tools/validate-report.txt`): it reaches the lighthouse in
199/200, averaging 13.6 rings and 16 fuel left — so bronze and
silver are a good run, gold (★20) is a real chase, and fuel
discipline matters. A sortie lasts about 40 seconds at cruise.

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
