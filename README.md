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
| 靜音 Mute | **M**（音樂＋音效一起靜音） |
| 搖桿 Gamepad | 左搖桿／十字鍵上升＋油門、**A/X** 射擊、**B/Y** 炸彈、**Start** 暫停 |

### 手機版 Mobile

- **按住畫面**上升、**放開**下降（hold screen to climb, release to fall）
- 按住右下角紅色 **FIRE** 鈕射擊（hold the red FIRE button to shoot）；
  雙指同時操作沒問題——放開一指不會取消另一指的上升／射擊
  （true multi-touch: each finger is tracked separately）
- FIRE/BOMB 鈕在第一次觸控後才出現，桌機滑鼠不會看到（touch buttons
  appear after the first touch only）
- 點 **BOMB** 鈕放全屏炸彈；標題畫面點選難度（tap BOMB; tap difficulty on title）
- 點右上 **⏸** 鈕暫停，選單可繼續／重玩本關／回標題（tap ⏸ to pause; resume / restart level / title）
- 直式拿手機會提示旋轉橫向，畫面置中並附操作卡、不裁切按鈕
  （portrait phones get a centred stage, rotate hint and controls
  card; no button clipping）
- 右下角「中文 / EN」鈕切換語言（corner button toggles language）
- 程序生成 chiptune BGM（主旋律＋貝斯＋hi-hat），BOSS 戰自動切換
  更快更密的戰鬥曲；GAME OVER 時音樂淡出、續關／重玩／回標題恢復，
  切到背景自動暫停＋靜音（procedural BGM with a hotter boss loop;
  it ducks on GAME OVER and restores on continue/restart/title;
  hiding the tab auto-pauses and mutes）

### 目標與規則 Goal & rules

- **3 關**，每關結尾都有 **BOSS**（STORM KING → CAPTAIN WHALE →
  IMP MECH）；擊破 BOSS 顯示 **MISSION COMPLETE** 並進入下一關，
  全破抵達燈塔回家（2,500 m）。BOSS 出現前天空立刻變暗、剪影逼近
  並閃 WARNING，瞄準金色弱點核心（×2 標記永遠畫在火花之上）
  傷害加倍。進入 BOSS 戰火力至少保底雙發，戰中 BOSS 也會
  定期掉 P 膠囊，低火力不會卡牆。
- **星環 Star rings**：穿過補燃油並累積連擊分數，漏掉連擊歸零；
  BOSS 戰期間暫停生成，競技場保持乾淨。
- **P 膠囊 P capsule**：強化火力（單發 → 雙發 → 三向散射＋
  跟隨機），受擊降一級。
- **機身 Hull**：3 格，撞島、怪物或敵彈扣 1 格。
  **掉入雲海 Fall**：扣 1 格機身，立刻在 0.35 秒內彈回畫面
  約 40% 高度，1.8 秒無敵閃爍並清除附近敵彈，不用等待；
  底部有紅色警告帶與 ▲ 提示，靠墜落也無法跳過 BOSS 或
  關卡（一直按住下降約 5 秒內 GAME OVER）。**GAME OVER**：
  機身歸零或**燃油 Fuel** 耗盡就結束，選單可選續關（回到
  本關檢查點，BOSS 戰中回 BOSS 入口且 BOSS 血量重置，機身
  燃油補滿、扣 300 分，**每關限 3 次**，用完續關鈕停用）、
  重玩本關或回標題——第二關被擊落不會回到第一關，HUD
  顯示本關剩餘續關次數。HUD 亦顯示 ALT / SPD / HDG / DIST、
  燃油、機身、分數與連擊。
  (Fall = -1 hull + 0.35 s bounce to 40% height, 1.8 s flashing
  invincibility, nearby enemy bullets cleared, red warning band
  at the bottom; hull zero or empty fuel = GAME OVER menu with
  Continue at this level's checkpoint — 3 per level, -300 pts,
  disabled when exhausted — Restart Level, or Title.)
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
all 3 bosses and wins 200/200, averaging 13.3 rings and 39.1 kills
(fall/death version: 1 game over across 200 sorties, recovered
with 1 of the level's 3 continues, 0 falls, 0 level regressions,
average score 5,616; holding down from takeoff is GAME OVER in
~4.6 s).
Boss HP was retuned by measurement: a maxed shotLv3 now needs
about 5.5 s / 6.9 s / 7.6 s per boss instead of melting them in
1–3 s. A sortie lasts about 90 seconds.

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
