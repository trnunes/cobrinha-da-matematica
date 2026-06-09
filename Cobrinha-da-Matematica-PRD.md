# Cobrinha da Matemática — MVP Prompt Request Document (PRD)

**Version:** 1.0 · **Owner:** Thiago · **Status:** Ready for build **Built by:** one coding agent (e.g. Claude Code, or Cowork)

---

## 0\. How to use this document

This is the single source of truth for the MVP. It replaces the two earlier drafts (the Gemini engineering report and the 71-page ChatGPT PRD), which become reference appendices, not build instructions.

- **One coding agent** builds the whole MVP: it implements §5–§10, runs the §9 prompts in order, self-verifies with §11, and writes the supporting docs. Treat §7 (architecture) as non-negotiable and §10 (acceptance) as the definition of done.  
- You do **not** need two agents for a project this size; §8 explains how a single agent covers visual QA.  
- Decisions already locked (see §2): single-player MVP with a **multiplayer-ready core**, ages 7–8 (addition/subtraction), **contained smooth-arcade** movement, **code-generated** art.

---

## 1\. Product summary

**Cobrinha da Matemática** is a single-player browser arcade game for Brazilian children aged 7–8 (2º ano do Ensino Fundamental I). The player steers a friendly snake around a contained arena and eats the bubble showing the correct answer to a short arithmetic question in Portuguese. Rounds are 60 seconds. Correct answers grow the snake and build a streak; mistakes cost very little. The end screen awards stars and saves a local personal best.

It must run locally with `npm install && npm run dev`, work on desktop (keyboard) and tablet/phone (touch), feel playful and encouraging, and never feel like a test.

**Emotional target:** *"Eu sei essa\!" · "Consegui\!" · "Minha cobrinha cresceu\!" · "Quero de novo\!"*

---

## 2\. The single → multiplayer question (architecture verdict)

You asked whether "start single-player, migrate to multiplayer later" is a bad formula. **The skeptics are right about the naive version and wrong as a blanket rule.** Here is the precise line.

**When it fails (the skeptics' real point).** If you build the single-player game the usual way — game state mutated directly inside the Phaser scene, physics tied to the render frame rate, "simulate" and "draw" tangled together — then multiplayer is a near-total rewrite. Multiplayer needs an *authoritative simulation* that is deterministic, separate from rendering, driven by input *commands*, and *serializable* (so state can be snapshotted and sent over the wire). None of those properties exist in a render-loop-coupled game, so you start over.

**When it works.** If you build the single-player game with a **headless, authoritative simulation core from day one**, multiplayer becomes *additive*, not a rewrite. In single-player, the "server" is just a local instance of that core running in the same browser tab. Going multiplayer means lifting the exact same core onto a Node server and swapping a transport — see §7.

**Important correction to the ChatGPT draft:** a "no-op `MultiplayerService`" does **not** make you multiplayer-ready. That's theater. What makes you ready is the sim/render separation and the transport seam in §7. Build those; skip the empty service.

**The cost** is modest discipline (\~15–20% more architecture effort up front) and one rule you must not break: *the render layer never mutates game state — it only sends commands and draws snapshots.*

**The non-code reality of kids' multiplayer (decide before v2).** Even with a perfect core, multiplayer for 7–8-year-olds carries product and legal weight that has nothing to do with networking: Brazil's LGPD (and COPPA-equivalent norms) for minors, no open chat, no matchmaking with strangers. The realistic v2 is **private/classroom rooms joined by a code** (teacher- or parent-hosted), not public open arenas. That also *shrinks* the networking problem (small rooms, low concurrency). Keep this in mind so the MVP's data model stays clean (no real names; use a chosen nickname/avatar).

**Verdict:** your instinct is correct and viable. Build single-player now, on the MP-ready core in §7. Don't build multiplayer yet, and don't fake it with stub services.

---

## 3\. Scope — in and out

**In (MVP):**

- Single-player only, runs fully offline in the browser.  
- Three difficulty levels (addition/subtraction): Começando, Praticando, Desafio.  
- 60-second rounds; contained arena; smooth snake with drag-to-steer \+ arrows/WASD.  
- One question at a time, four answer bubbles (one correct, three plausible distractors).  
- Scoring, streak with multiplier, stars at the end, local personal bests (localStorage).  
- Responsive layout, touch-first, large targets, portrait orientation hint.  
- Code-generated graphics only (no external image/sound files).  
- Brazilian Portuguese throughout; gentle, encouraging language.  
- **Multiplayer-ready core architecture** (§7), but no networking code shipped.

**Out (v2+):**

- Multiplayer, backend, accounts, online ranking, cloud saves.  
- AI-generated or downloaded sprite art (a later skin pass only).  
- Division, fractions, decimals, negatives, equations, multi-step/word problems.  
- Sound assets, classroom dashboards, adaptive difficulty, power-ups, skins.

---

## 4\. Pedagogy and content

Target: 2º ano fluency in **addition and subtraction**. Practice and confidence, not instruction.

| Level (UI label) | Internal id | Operations | Number range | Notes |
| :---- | :---- | :---- | :---- | :---- |
| Começando | `comecando` | \+, easy − | 1–10 | Results usually ≤ 10\. Fast wins. |
| Praticando | `praticando` | \+, − | 1–20 | Mental-math fluency. |
| Desafio | `desafio` | \+, −, simple × | \+/− up to 30; × only by 2, 3, 4, 5, 10 | Multiplication is occasional, framed as repeated addition. |

**Hard rules:** never a negative result; no division; no multi-step; no large multiplication. Question format is plain: `Quanto é 8 + 6?` using `+ − ×`.

**Distractors:** 3 wrong answers, plausible, usually within ±1–5 of the correct value, no duplicates, never negative, correct answer always present, all shuffled before placement. For multiplication, prefer common near-misses (off-by-one-row).

---

## 5\. Core loop and mechanics (contained smooth arcade)

**Loop:** start 60s round → question appears at top → 4 bubbles spawn → steer snake → eat a bubble → resolve → new question → … → timer ends → end screen → play again.

- **Correct:** \+score (×streak multiplier), streak \+1, snake grows \+2 segments, joyful feedback ("Muito bem\!" / "Boa\!", floating "+10"), new question.  
- **Wrong:** −2 points (floored at 0), streak resets, snake shrinks −1 segment, briefly show "A resposta era X" \+ "Quase\!", new question.

**Movement:** continuous; snake has a heading; body segments follow the head's position history; collisions use circles. Speed gentle, increases slightly every 5 correct, capped per level. No instant reverse into itself.

- Desktop: arrow keys / WASD. Touch: drag anywhere in the arena to steer toward the pointer. Mouse drag behaves like touch. **Fully playable without a keyboard.**

### Gentle-failure redesign (recommended change from the ChatGPT draft)

The ChatGPT draft ends the round on wall hit, self hit, *and* "too small," while also promising "mistakes are gentle." Those fight each other — for a 7-year-old, a wall bump that kills the round is punishing. **Recommended MVP default:**

- **Walls:** soft. The head clamps/slides along the boundary. No death.  
- **Self-collision:** disabled in the MVP (the body is forgiving; the snake may pass over itself). Re-enable for older audiences later.  
- **Minimum length:** a floor, not a death. Wrong answers can't shrink below `MIN_SNAKE_SEGMENTS`; the snake just stops shrinking.  
- **The only round-ending condition is the 60-second timer.**

This keeps every mistake cheap and the focus on math. *Tradeoff:* less arcade tension. If you want more challenge for Desafio, the cleaner lever is speed and tighter distractors, not death. (If you'd rather keep collision deaths, say so and I'll switch the spec — but I recommend the above for this age.)

**End screen ("Fim da rodada\!"):** final score, stars, "Novo recorde\!" if applicable, accuracy, acertos, tentativas, best streak (Sequência), level; buttons **Jogar de novo** / **Voltar ao início**.

---

## 6\. Technology and project structure

**Stack:** Vite \+ TypeScript \+ Phaser 3\. No React, no backend. Scaffold: `npm create vite@latest . -- --template vanilla-ts` then `npm install phaser`.

The structure differs from the ChatGPT draft in one critical way: a **`core/` simulation that has zero Phaser imports**, plus a **`net/` transport seam**. Phaser only renders and forwards input.

/src

  main.ts

  styles.css                 \# mobile viewport CSS (touch-action, dvh, safe-area)

  /core                      \# HEADLESS sim — NO Phaser, NO DOM imports

    Simulation.ts            \# step(dt, commands\[\]) \-\> advances WorldState

    WorldState.ts            \# plain serializable data (snapshot)

    commands.ts              \# SteerCommand, BoostCommand (input as data)

    rules/

      movement.ts            \# heading \+ trail-following, fixed timestep

      collision.ts           \# circle checks (head↔bubble), soft walls

      MathChallenge.ts       \# question \+ distractor generation (3 levels)

      scoring.ts             \# score, streak, multiplier, stars

    core.test.ts             \# unit tests for math \+ determinism

  /net                       \# transport seam (the multiplayer bridge)

    Transport.ts             \# interface: sendCommand(), onSnapshot()

    LocalTransport.ts        \# runs Simulation in-process (MVP)

    \# SocketTransport.ts     \# v2 only — not in MVP

  /game                      \# Phaser layer (renders snapshots, sends commands)

    GameConfig.ts

    constants.ts

    types.ts

    /scenes  BootScene.ts  StartScene.ts  GameScene.ts  GameOverScene.ts

    /entities  SnakeView.ts  AnswerBubbleView.ts  FloatingText.ts  ParticleBurst.ts

    /systems  ResponsiveLayoutSystem.ts  InputSystem.ts  LocalProgress.ts

    /ui  ButtonFactory.ts  TextStyles.ts  Layout.ts  OrientationOverlay.ts

    /assets  GeneratedAssets.ts   \# textures drawn in code, once, in BootScene

Note the rename: entities are **`*View`** because they *draw* state owned by `core/`. They hold no game logic. All textures are code-generated per §15 (Asset spec).

---

## 7\. Multiplayer-ready architecture (the five seams)

Build these now so v2 is additive. This is the part that makes your "single-player first" plan actually work.

1. **Headless simulation core.** `Simulation.step(dtSeconds, commands[])` advances a `WorldState`. Pure TypeScript, deterministic, **no Phaser/DOM imports**. All game rules (movement, collision, math, scoring) live here.  
2. **Serializable state.** `WorldState` is plain data (numbers/arrays/strings) — snapshot-able and JSON-friendly with no methods inside the stored shape.  
3. **Input as commands.** The player never mutates state directly. Input becomes data: `{ type: "steer", angle }`. The sim consumes commands; this is exactly what a server would receive.  
4. **Transport seam.** A `Transport` interface with `sendCommand(cmd)` and `onSnapshot(cb)`. The MVP ships `LocalTransport` (runs the sim in-process and emits snapshots each tick). v2 ships `SocketTransport` (same interface, talks WebSocket). **`GameScene` only ever talks to a `Transport` — never to `Simulation` directly.**  
5. **Fixed timestep, decoupled from render.** The sim ticks at a fixed rate (e.g., 30 Hz). The Phaser layer renders at display rate and **interpolates between the last two snapshots** — even locally. Doing interpolation now means the later switch to networked snapshots changes nothing visible.

**Result:** to add multiplayer you implement `SocketTransport`, host `Simulation` on Node, and add client-side prediction on top of the interpolation you already have. The Gemini report's networking material (authoritative server, prediction, interpolation, uniform-grid collision, area-of-interest) becomes your v2 implementation guide — file it, don't build it yet.

**Guardrails (enforce in review):** no `phaser` import anywhere under `/core`; all rules in `/core`; scenes are dumb renderers; `core.test.ts` proves the same inputs produce the same state (determinism).

---

## 8\. Single-agent workflow

One coding agent builds this MVP end to end. A project this size doesn't justify two agents, and a single agent avoids the relay overhead — the tools don't share live state, so "cooperation" would just mean you hand-carrying files between them.

**What the one agent owns, each milestone, in order:** scaffold → write `core/`, `net/`, scenes, systems, entities → write & run `core.test.ts` (math \+ determinism) → run `npm run build` and fix all errors → self-QA against §11 → update the supporting docs (README run steps, teacher/parent guide, changelog) → produce a deployable build.

**The one honest caveat — visual QA.** The only thing a terminal-only agent can't easily do is take real browser screenshots across phone/tablet/desktop to check the look. Two ways to cover it with a single agent:

- Use a **browser-capable agent (Cowork)** as your one agent — it can serve the game and screenshot it across viewports itself; or  
- Use **Claude Code** and eyeball the viewports yourself in the browser's device-emulation mode.

Either is fine for an MVP. Only consider splitting into a builder \+ a visual-QA/release agent if the project later grows (large art set, a real device matrix, frequent deploys). Not now.

**To run it:** pick one agent, give it this PRD, run the §9 prompts in order, and verify each milestone with §11.

---

## 9\. Ready-to-paste prompts for the build agent

Paste these in order. Each assumes the previous one succeeded. Keep this PRD open in the repo so the agent can reference section numbers.

**Prompt A — scaffold, shell & assets**

Create a Vite \+ TypeScript \+ Phaser 3 project in this folder using the structure in §6 of `Cobrinha-da-Matematica-PRD.md`. Add `styles.css` with mobile rules (`margin:0; overflow:hidden; touch-action:none; overscroll-behavior:none`, `#app` at `100vw/100dvh`). Configure Phaser Scale `FIT` \+ `CENTER_BOTH` at a logical 960×640. Implement `assets/GeneratedAssets.ts` and generate every texture from §15 once in `BootScene`. Create `StartScene`, `GameScene`, `GameOverScene` wired after Boot in that order. Make `npm run dev` and `npm run build` succeed, showing the generated background.

**Prompt B — headless sim core (do this before any gameplay)**

Implement `src/core/` exactly per §7: `WorldState` (plain serializable data), `Simulation.step(dt, commands[])`, and `commands.ts`. Put movement (heading \+ trail-following), soft-wall clamping, and circle collision in `core/rules/`. **No Phaser or DOM imports in `core/`.** Add `core.test.ts` proving determinism (same seed \+ same commands ⇒ identical WorldState) and the math rules from §4. Run the tests.

**Prompt C — transport \+ render \+ input**

Implement `net/Transport.ts` and `net/LocalTransport.ts` per §7 (sim runs in-process at a fixed 30 Hz, emits snapshots). In `GameScene`, talk **only** to a `Transport`: send `steer` commands from input, render the latest `WorldState`, and interpolate between the last two snapshots. Implement `InputSystem`: arrows/WASD on desktop and drag-to-steer for touch/mouse per §5. Render the snake and arena using the generated textures from §15.

**Prompt D — math system**

Implement `core/rules/MathChallenge.ts` for the three levels in §4 (Começando/Praticando/Desafio), with distractor rules (plausible, ±1–5, no dupes, no negatives, correct always present, shuffled). Expose typed `MathChallenge` objects. Cover all three levels with unit tests, including the "never negative result / no division" invariants.

**Prompt E — bubbles, spawning, scoring**

Add answer bubbles to `WorldState` and a spawn routine in `core/` per §5 and the spawning rules (inside arena, no overlap, ≥120px from head, not under HUD/pause). Implement head↔bubble circle collision; correct ⇒ grow \+2 / \+10×multiplier / streak++; wrong ⇒ shrink −1 (floored at MIN) / −2 (floored at 0\) / streak reset. Implement scoring \+ streak multiplier from §13-constants. Render bubbles as `AnswerBubbleView` with large, high-contrast numbers.

**Prompt F — feedback, stars, storage, end screen**

Add joyful feedback (floating "+10", "Muito bem\!"/"Boa\!", particle burst, snake glow) and gentle wrong feedback ("Quase\!", "A resposta era X", soft orange — no red flash). Implement `StarRatingSystem` (3★ ≥85% & ≥8 correct; 2★ ≥65% & ≥5; 1★ ≥1 correct; 0★ otherwise) and `LocalProgress` (localStorage key `cobrinha-matematica-progress`, per-level bests, corruption-safe). Build `GameOverScene` ("Fim da rodada\!") and `StartScene` (title, subtitle, level select, best score) per §5 and the start-screen criteria in §10.

**Prompt G — responsive & touch polish**

Implement `ResponsiveLayoutSystem` (detect desktop/tablet/phone \+ orientation) adjusting question/HUD/bubble sizes per the touch-target minimums (button ≥56px; bubble radius 42–54px; answer text ≥32–34px). Add the portrait `OrientationOverlay` ("Vire o celular para jogar melhor" \+ "Jogar assim mesmo"). Simplify the HUD on small screens to question/Pontos/Tempo. Add a ≥56px touch pause button; pause on tab blur.

**Prompt H — finish & verify**

Run `npm run build`; fix all TypeScript/runtime errors. Confirm `core/` has no Phaser imports. Verify the §10 acceptance criteria. Output a summary: how to run, main files, features, how touch works, mobile support, known limits, next steps. Do not stop until the build is clean.

---

## 10\. Acceptance criteria (grouped)

**Architecture (new — these protect your multiplayer path):**

- A1. `/core` contains all game rules and imports no Phaser/DOM.  
- A2. `Simulation.step` is deterministic (test-proven) and `WorldState` is plain serializable data.  
- A3. Input flows as commands; `GameScene` talks only to a `Transport`; rendering interpolates between snapshots.

**Project & build:** runs with `npm install && npm run dev`; builds clean with `npm run build`; Vite+TS+Phaser; modular; no backend; no external image/sound files; no multiplayer code.

**Language & audience:** all UI in pt-BR; short, simple, encouraging; no harsh words ("Errado/Game Over/Perdeu"); feels playful, not a test.

**Start screen:** shows title "Cobrinha da Matemática", subtitle "Cresça escolhendo a resposta certa\!", short instructions, level select (Começando/Praticando/Desafio), local best for the selected level, large touch-friendly Começar.

**Gameplay:** friendly snake moves continuously; question always visible; 4 shuffled bubbles, one correct, large readable numbers; correct ⇒ score+grow+streak; wrong ⇒ −2/shrink/streak reset \+ "A resposta era X"; new question after each; 60s timer; **round ends only on timer** (gentle-failure design §5); pause/resume via P/ESC and a large touch button.

**Touch & mobile:** playable by touch on tablet and phone (landscape); drag-to-steer works; no keyboard required on mobile; portrait shows the orientation hint with "Jogar assim mesmo"; page never scrolls during play; HUD never covers bubbles; reduced effects on small screens.

**Math:** levels match §4; never negative; no division; no decimals/fractions/multi-step; distractors plausible & non-duplicate; correct answer always present.

**Scoring & stars:** score never \< 0; streak \+ best streak tracked; accuracy computed; stars per the §9 Prompt F thresholds (3★ ≥85% & ≥8 correct; 2★ ≥65% & ≥5; 1★ ≥1 correct; 0★ otherwise); per-level personal best saved locally.

**Feedback & end:** positive on correct, gentle on wrong, no red flashing; streak feedback visible; end screen "Fim da rodada\!" with score/accuracy/acertos/tentativas/best streak/stars and "Novo recorde\!" when applicable; Jogar de novo / Voltar ao início both work.

**Visual:** friendly snake (eyes, rounded segments); large readable bubbles; playful, non-distracting background; large clear buttons; layout adapts to browser size; no external image files.

---

## 11\. Self-QA loop (run each milestone)

1. `npm install` (first time), then `npm run build` — capture any error output and fix it.  
2. `npm run dev` and load the game in a browser.  
3. Check four viewports: desktop 1280×800, tablet 1024×768, phone landscape 844×390, phone portrait 390×844. A browser-capable agent screenshots these directly; otherwise use the browser's device-emulation mode.  
4. Walk the §10 criteria for the current milestone against the screenshots and live play.  
5. Write a punch list (criterion → pass/fail → note) and fix each failure before moving on.  
6. On milestone signoff, update the changelog.

Supporting docs to maintain alongside the build: a one-page **teacher/parent guide** (pt-BR), a short **playtest script** (what to watch a child do), and a **changelog**.

---

## 12\. Risks & open decisions

- **Multiplayer-for-kids product shape (decide before v2):** LGPD/minors, no open chat, private/classroom rooms (join-by-code) rather than public arenas. Keep MVP data clean: nickname \+ avatar only, no real identity.  
- **Gentle-failure vs arcade tension:** I recommend timer-only round endings (§5). Confirm, or tell me to keep collision deaths.  
- **Phaser weight:** Phaser 3 is fine but heavier than plain Canvas for a game this small; acceptable for speed of development and future features.  
- **Low-end Android performance:** budget particles, generate textures once, pool floating text — already in the prompts; verify on a real low-end device if possible.  
- **Scope creep:** the 71-page ChatGPT draft and the Gemini report are *appendices*. If they conflict with this PRD, this PRD wins.

---

## 13\. Constants (starting values — tune in `constants.ts`)

RUN\_DURATION\_SECONDS \= 60

CORRECT\_BASE\_SCORE \= 10        WRONG\_SCORE\_PENALTY \= 2

CORRECT\_GROWTH\_SEGMENTS \= 2    WRONG\_SHRINK\_SEGMENTS \= 1

MIN\_SNAKE\_SEGMENTS \= 4         ANSWER\_BUBBLE\_COUNT \= 4

ARENA\_WIDTH \= 960              ARENA\_HEIGHT \= 640

SNAKE\_RADIUS \= 10..12

ANSWER\_BUBBLE\_RADIUS \= 44 (desktop) / 46 (tablet) / 50 (phone)

SIM\_TICK\_HZ \= 30

Speeds:   COMECANDO 105  PRATICANDO 120  DESAFIO 135

Max:      COMECANDO 125  PRATICANDO 145  DESAFIO 165

SPEED\_INCREASE\_EVERY\_CORRECT \= 5   SPEED\_INCREASE\_AMOUNT \= 4

Streak multiplier: 0–2 ⇒ x1 · 3–5 ⇒ x2 · 6–9 ⇒ x3 · 10+ ⇒ x4 ("Super sequência\!")

MIN\_TOUCH\_BUTTON\_SIZE \= 56     PAUSE\_BUTTON\_SIZE \= 56

---

## 14\. Milestones

- **M0 — Scaffold:** Prompt A. Generated background \+ textures (§15) build and serve.  
- **M1 — Sim core \+ movement:** Prompts B–C. Snake steers via transport; core tests green.  
- **M2 — Math \+ bubbles \+ scoring:** Prompts D–E. Full loop playable, correct.  
- **M3 — Feedback \+ stars \+ storage \+ screens:** Prompt F. End-to-end round with persistence.  
- **M4 — Responsive \+ touch:** Prompt G. Plays well on phone/tablet.  
- **M5 — Polish \+ QA signoff:** Prompt H \+ self-QA loop (§11). All §10 criteria pass; deployable build.

---

## 15\. Asset spec (code-generated textures)

No image files. Every texture below is drawn with Phaser's Graphics API (or an offscreen Canvas) and cached once in `BootScene` via `generateTexture()`. Centralize all colors in a `PALETTE` constant. Dynamic numbers (bubble values, score, timer) are **Text objects drawn on top — never baked into a texture.** Load every texture by a string key so a future sprite pack (the §3 skin pass) can replace it without touching game logic (§7 separation).

**Palette**

| Token | Hex | Use |
| :---- | :---- | :---- |
| `bgTop` | `#DCEBFF` | background gradient top (soft sky) |
| `bgBottom` | `#E7E0FF` | background gradient bottom (soft lavender) |
| `grid` | `#C9D8F0` | notebook grid lines (\~25% alpha) |
| `decor` | `#B9C9E8` | scattered `+` signs / dots (\~30% alpha) |
| `snake` | `#34D399` | snake body |
| `snakeEdge` | `#10B981` | snake outline / shading |
| `snakeBelly` | `#A7F3D0` | head highlight |
| `eye` / `pupil` | `#FFFFFF` / `#1F2937` | eyes |
| `bubbleA–D` | `#FDB44B` `#5AC8FA` `#A78BFA` `#FF8FA3` | answer-bubble fills (rotate) |
| `bubbleRing` | `#FFFFFF` | bubble outline ring |
| `number` | `#0F172A` | answer/HUD numbers (dark for contrast) |
| `star` | `#FFC93C` / `#E0A100` | star fill / outline |
| `sparkle` | `#FFD166` | particles |
| `primary` / `onPrimary` | `#34D399` / `#FFFFFF` | primary button / its text |
| `warn` | `#F59E0B` | soft "Quase\!" warning (never red) |

**Textures**

| Key | Canvas | How to draw | Display |
| :---- | :---- | :---- | :---- |
| `snake-head` | 64×64 | circle r28 `snake` \+ `snakeEdge` stroke; `snakeBelly` highlight arc; two eyes (white r7, pupil r3.5); soft smile arc | scaled to `SNAKE_RADIUS`×2 |
| `snake-body` | 56×56 | circle r26 `snake`, `snakeEdge` stroke, faint top highlight | scaled to segment size |
| `bubble` | 128×128 | filled circle r56 (tinted per `bubbleA–D` at runtime), 4px `bubbleRing` stroke, soft outer glow | tinted; number is a separate Text object |
| `particle` | 16×16 | radial white→transparent dot | pooled, reused |
| `star` | 64×64 | 5-point star, `star` fill \+ outline | end screen \+ rating |
| `pause` | 56×56 | white rounded square (\~85% alpha) \+ two `#1F2937` bars | top-right HUD |
| `touch-ring` | 96×96 | white ring (\~25% alpha) \+ small direction arrow | shown while dragging |

**Drawn directly (not pre-baked):** the background (one 960×640 texture — vertical gradient `bgTop`→`bgBottom`, grid lines, \~12 scattered `decor` marks, generated once) and buttons (rounded-rect Graphics sized by the layout system so they stay crisp and responsive).

**Rules:** generate once in BootScene, never per frame; keep a flat/vector style so it scales cleanly on retina; reduce or disable glow and lower particle count on small/low-end screens (Prompt G). Aim for "clean and friendly," not illustrated — that's the known ceiling of primitives (§3), and the reskin seam above is how you lift it later.  
