# SKY SHARK — Cloud-Isle Flight

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/cassim1030/sky-shark-flight-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

**Fly, shoot, boss-fight your way home.** A chibi shark pilot in a
coral propeller plane crosses pixel-art sky-castle isles, blasting
original 1930s rubber-hose cartoon monsters across **3 levels**,
each ending in a boss fight, threading golden star rings for fuel.

## 操作說明 / How to Play

### 電腦版 Computer

| 操作 Action | 按鍵 Keys |
|---|---|
| 上升 Climb | 按住滑鼠左鍵 / **W** / **↑**（hold mouse / W / ↑） |
| 下降 Fall | 放開按鍵（release） |
| 油門 Throttle | **← / →**（快一點到，但耗油更多） |
| 射擊 Fire | 按住 **SPACE** / **J** |
| 炸彈 Bomb | **X** / **K**（全屏清彈＋重創，數量有限） |
| 暫停 Pause | **P** / **Esc**（選單：繼續／重玩本關／回標題，暫停時靜音） |
| 難度 Difficulty | 標題畫面點選或 **1 / 2 / 3**（簡單／普通／困難） |
| 語言 Language | **L** 或右下角「中文 / EN」鈕 |
| 靜音 Mute | **M** |

### 手機版 Mobile

- **按住畫面**上升、**放開**下降（hold screen to climb, release to fall）
- 按住右下角紅色 **FIRE** 鈕射擊（hold the red FIRE button to shoot）
- 點 **BOMB** 鈕放全屏炸彈；標題畫面點選難度（tap BOMB; tap difficulty on title）
- 點右上 **⏸** 鈕暫停，選單可繼續／重玩本關／回標題（tap ⏸ to pause; resume / restart level / title）
- 右下角「中文 / EN」鈕切換語言（corner button toggles language）

### 目標與規則 Goal & rules

- **3 關**，每關結尾都有 **BOSS**（STORM KING → CAPTAIN WHALE →
  IMP MECH）；擊破 BOSS 顯示 **MISSION COMPLETE** 並進入下一關，
  全破抵達燈塔回家（2,500 m）。BOSS 出現前有 WARNING，瞄準
  金色弱點核心傷害加倍。
- **星環 Star rings**：穿過補燃油並累積連擊分數，漏掉連擊歸零。
- **P 膠囊 P capsule**：強化火力（單發 → 雙發 → 三向散射＋
  跟隨機），受擊降一級。
- **機身 Hull**：3 格，撞島、怪物或敵彈扣 1 格。**沒有墜機
  結束**：機身歸零、**燃油 Fuel** 耗盡或掉入雲海，都在本關
  檢查點重生（BOSS 戰中在 BOSS 入口重生、BOSS 血量重置），
  機身與燃油補滿、2 秒無敵、連鎖歸零並扣 300 分；續關不限
  次數，HUD 顯示續關次數——第二關被擊落不會回到第一關。
  HUD 顯示 ALT / SPD / HDG / DIST、燃油、機身、分數與連擊。
- **擦彈與連鎖 Graze & chain**：貼近敵彈擦過得分並延長連鎖；
  連續擊墜累積 CHAIN 倍率（最高 ×5），受擊歸零、放炸彈減半。
  擊破 BOSS 補 1 顆炸彈（上限 3）。
- 獎牌 Medals：★5 銅、★12 銀、★20 金；剩餘燃油與機身加分。
  最高分存本機，沙盒環境存取失敗也不影響遊玩。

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
all 3 bosses and wins 200/200, averaging 14.9 rings and 31.1 kills
(respawn version, 1 continue across 200 sorties, 0 level regressions).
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
