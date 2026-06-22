# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

## [Unreleased] — branch `feature/per-age-arena` — Per-player challenges in one shared arena

Players already shared one arena; now **each player gets their own age-appropriate
challenge in it**. A 4-year-old doing vowel pictures and a 7-year-old doing math can
roam, grow, and shoot in the **same world** at the same time — each answering on their
own clock.

### Changed

- **Challenge moved from the arena to the snake.** Each `SnakeState` now carries its own
  `level`, `challengeKind`, `challenge`, `challengePhase`, and `challengeTimer`; the arena
  no longer holds a single global challenge. `stepArena` runs every snake's challenge clock
  independently (`updateSnakeChallenge`), and `challengeStart`/`challengeExpire` events are
  per-snake (delivered only to that player).
- **Join carries age**: the wire `join` message includes `level` + `challengeKind`; the
  PartyKit server applies them per connection and remembers them across respawns. The
  client's `ChallengeView` is built from the player's own snake.
- **Letters can play online** (it was offline-only): the shared arena hosts mixed ages.
- **Start screen**: age **4** added; age now picks the challenge kind (4 → letters, 5+ →
  math) and the Online/Offline buttons drop you into the shared arena with it. The separate
  letters button is gone.

### Added

- A core test proving two players in one arena get different, age-appropriate challenges
  (math vs vowels) side by side.

## [Unreleased] — branch `feature/letter-sounds` — "Sons das Letras" (phonics, ~age 4)

The **same arena game** (snake, food, growth, shooting, bots) with the periodic
challenge swapped from math to **vowel-picture phonics** for the littlest players
learning the *sounds of letters* in Portuguese. A picture appears and you drive to the
answer orb with the letter the word starts with. **Vowels only** to start (A E I O U).
Words and letters are **spoken in pt-BR**, so a pre-reader can play.

### Added

- **Challenge "kind"** in the core (`ChallengeKind = "math" | "letters"`, `SimConfig.challengeKind`):
  the periodic challenge dispatches by kind, so everything else (snake, eating answer orbs,
  boost, shooting, bots) is identical to the math game.
- **Letter challenges in the core** (`rules/LetterChallenge.ts`): deterministic via the
  threaded `Rng` like `MathChallenge`. Vowel-initial words paired with emoji "pictures"
  (no asset files), 4 per vowel — easy to extend to consonants. `generateLetterChallenge`
  picks a picture; `generateLetterAnswers` offers the correct letter plus vowel distractors.
- **Spoken Portuguese** (`systems/Speech.ts`): Web Speech API (no audio files); speaks the
  word when a challenge appears and praises the right answer. Silent fallback if unavailable.
- **Start-screen entry**: a "🔤 Sons das Letras (4 anos)" button launches the arena offline
  in letters mode.

### Changed

- **Answer orbs carry a string `label`** (was numeric `value`), so an orb shows a number ("5")
  or a letter ("A"). `AnswerBubbleView` and the wire `ChallengeView` (now `kind` + `emoji` +
  `answerLabel`) follow suit; `GameScene` shows a big emoji instead of a math line in letters
  mode. Online stays math-only for now (letters is offline).

## [Unreleased] — branch `feature/math-shooting` — Earn a shot by doing math

Playtesting the math-protagonist build showed kids' attention drifting from math to
hunting smaller snakes (eating a snake's death-food was a bigger, faster growth source
than answering). This makes the combat they love a **reward for math**: answering a
challenge correctly earns a **shot** you can fire to kill another snake. It's also an
**equalizer** — a small snake that answers can take down a big hunter — which is exactly
what a shared mixed-age arena needs. (Idea by a 4-year-old playtester.)

### Changed

- **No more eating on collision.** Snake-vs-snake is now classic-slither: the snake that
  **rams** another dies (head→body kills the rammer; head→head, both die). Size is
  irrelevant — you can't swallow a smaller snake just for being bigger. Combat power comes
  only from shooting. (`rules/collision.resolveSnakeCollisions`; a collision has no
  beneficiary, so `kills` now counts only shots landed.)

### Added

- **Shots earned by answering** (`SnakeState.shots`, capped at `MAX_SHOTS`): each correct
  answer grants `SHOTS_PER_CORRECT` ammo (`rules/challenge.ts`).
- **Sound** (`systems/Sfx.ts`): synthesized via Web Audio (no files) — a "pew" on fire, an
  impact on hit (yours or when you're hit), and a two-note chime when a correct answer earns
  a shot. Degrades to silent if Web Audio is unavailable.
- **Armor visual**: a spinning cyan force-field ring around any spawn-protected ("armored")
  snake's head, so it's clear who can't be killed right now (`NetSnake.shielded`,
  `TEXTURE.shield`, drawn in `SnakesView`).

### Fixed

- **Couldn't shoot on a phone.** Phaser defaults to a single touch pointer, so the second
  thumb tapping FIRE while the first was steering was silently dropped. Enabled multitouch
  (`input.activePointers: 3`) and made `InputSystem` track its own steering pointer, so one
  thumb steers and the other fires — and lifting the FIRE thumb no longer cancels the steer.
- **Projectiles in the deterministic core** (`WorldState.Projectile`, `ArenaState.projectiles`):
  `stepArena` launches a bolt along the heading on a fire intent, advances it, expires it on
  lifetime/leaving the world, and kills the first snake it hits — never the owner, never a
  spawn-protected snake; the owner gets the kill (`Simulation.ts`, `collision.projectileHitsSnake`).
  New death reason `"shot"`; new `fire`/`shotHit` events.
- **Fire input end-to-end**: `FireInputs` + `Arena.requestFire`, `Transport.fire()`,
  Local/Socket transports, the `{ t: "fire" }` message, and the PartyKit server handler.
  `NetProjectile` + `self.shots` ride the AOI-culled snapshot.
- **Shooting UI** built for phones: a big thumb-reachable **FIRE** button (bottom corner)
  with an ammo count that pops when you earn a shot, spacebar on desktop, muzzle-flash and
  hit bursts, and tinted bolts. An `InputSystem` exclusion zone keeps a FIRE tap from also
  steering, so two-thumb play works.
- Five new core tests (shot grant + cap, fire spends/creates a bolt, bolt kills an enemy and
  credits the shooter, spawn grace blocks a bolt, bolt fizzles after its range).

## [Unreleased] — branch `feature/math-protagonist` — Math is the protagonist

Makes the **math challenge** the centre of gravity of the game. Before, length (and
therefore who eats whom) came from grazing the 300-orb food field; the math was a
side activity. Now growth comes from **answering correctly**, so a long snake is a
good mathematician — and "bigger eats smaller" becomes the competitive payoff of doing
the math.

### Changed

- **Food no longer grows you** (`FOOD_GROWTH 1 → 0`) and the field is thinned
  (`FOOD_TARGET 300 → 140`). Orbs stay for life/flavour + a tiny score, but can't
  out-pace answering questions.
- **Correct answers are the growth engine** (`CORRECT_BOOST_SEGMENTS 6 → 8`): the
  dominant source of length, dwarfing food and rivalling a kill. Since size decides
  snake-vs-snake duels, the better mathematician becomes the apex predator.

### Added

- **Spawn grace** (`SPAWN_GRACE_SECONDS = 3`): a fresh or respawned snake can't be
  eaten (nor farm kills) for a few seconds, so a small snake gets a moment to find its
  footing before a big one strikes. (`SimConfig.spawnGraceSeconds`, `SnakeState.spawnGrace`,
  ticked down in `stepArena`; the kill loop skips protected snakes.) Covered by a new test.

## [Unreleased] — branch `feature/slither-arena` — Multiplayer arena

Turns the single-player slither into a **real multiplayer arena**, additively, by
reusing the §7 headless/deterministic core — the same `Arena` sim runs in-process
offline or inside the authoritative server online, with no change to the render layer.

### Added

- **Multi-snake arena core:** `WorldState` becomes `ArenaState` + `SnakeState`;
  `Simulation` exposes `stepArena(dt, steers)` and an `Arena` class. Many snakes share one
  world; everything stays deterministic (bots included) and snapshot-able.
- **Snake-vs-snake collisions + death-to-food:** head→body kills the **body's owner** and
  scatters its mass as *death food* the attacker can eat; head→head the **longer survives**
  (tie = both die). (`core/rules/collision.ts`.)
- **Single shared challenge, per-player orbs:** one global question on a timer; each snake
  gets its own answer ring around its head; only the snake that eats its correct orb is
  boosted; the question rotates on the global timer. (`core/rules/challenge.ts`.)
- **Bots that backfill:** deterministic AI (`core/rules/bots.ts`) keeps the arena lively
  and yields slots as humans join.
- **Online transport (PartyKit):** authoritative server `party/arena-server.ts` (Cloudflare
  Durable Object) ticks the arena and sends each client an AOI snapshot;
  `net/SocketTransport.ts` talks to it via `partysocket`. `LocalTransport` now runs the
  arena with bots for offline play. Start screen has a player **name** + **Online/Offline**.
- **Efficient wire protocol** (`net/protocol.ts`): snakes are sent **head-only** (the client
  rebuilds bodies via `movement.buildSegments`), food/snakes are **area-of-interest culled**,
  plus a live leaderboard. Multi-snake renderer (`SnakesView`) with per-snake colours,
  name tags, the local player's halo, and client-side interpolation.
- Scripts: `dev:party`, `deploy:party`; `VITE_PARTYKIT_HOST` env for custom/deployed hosts.
- Core tests extended: determinism with bots, shared-challenge per-snake orbs, all three
  snake-vs-snake outcomes, death-food, and bot population/backfill.

## [Earlier in this branch] — Slither redesign

Reworks the game from timed rounds into a slither.io-style loop, keeping the §7
headless/deterministic core + transport architecture intact.

### Changed / added

- **Big world + camera:** the snake now roams a large world (≈2600×2600) with the camera
  following it; scrolling grid background and view-culled food rendering for performance.
- **Plain food orbs:** scattered across the world; eating them grows the snake steadily.
- **Math as a periodic bonus:** a challenge appears from time to time and four numbered
  answer orbs spawn **near the snake**; a correct answer gives a big growth boost, a wrong
  one is gentle, ignoring it is free. (See `core/rules/challenge.ts`.)
- **Configurable collisions (for A/B testing):** start screen toggles for walls
  (*Suaves*/*Mortais*) and self-collision (*Não bate*/*Bate*). Self-collision ignores a
  "neck grace". Collisions — not a timer — end a run; a "Terminar" button ends it when no
  death is possible. (`core/rules/collision.ts`, `CollisionConfig`.)
- **No time limit:** runs end on a crash (or "Terminar"); personal best is the **longest
  snake** per level. End screen shows length, score, math accuracy and a gentle crash
  message ("Você bateu na parede!" / "A cobrinha se enrolou!").
- New core tests for food growth, the challenge boost, and every collision mode; new
  textures (scrolling grid tile, food orb); `npm run dev:host` to play from a phone on the
  LAN.

### Phone-test fixes

- **Fills the screen, follows the phone's orientation:** switched to **Scale.RESIZE** (no
  forced landscape, no letterbox); the forced-landscape overlay was removed. The HUD and
  menus reflow to the actual screen size, so landscape elements are no longer tiny.
- **Buttons fixed:** removed the gameplay camera zoom that was breaking hit-testing on the
  screen-pinned HUD/buttons, and rebuilt the pause menu as non-nested objects so its
  buttons (Continuar / Terminar / Voltar) respond reliably on touch.
- **Less stress:** doubled the challenge answer time (9 → 18s).
- **Brighter orbs:** more vibrant, solid food + answer-orb colours.

---

## [1.0.0] — 2026-06-08 — MVP

Primeira versão jogável, construída a partir do `Cobrinha-da-Matematica-PRD.md`.
Single-player, sobre um núcleo pronto para multiplayer (PRD §7). Sem rede, sem backend.

### Marcos (PRD §14)

- **M0 — Scaffold:** projeto Vite + TypeScript + Phaser 3; CSS mobile; Scale FIT +
  CENTER_BOTH em 960×640; todas as texturas geradas por código no `BootScene` (§15);
  cena de boot encadeando Start → Game → GameOver.
- **M1 — Núcleo + movimento:** `core/` headless e determinístico — `WorldState`,
  `Simulation.step(dt, commands)`, `commands`, regras de movimento (heading +
  trail-following), paredes macias e colisão por círculos. `core.test.ts` provando
  determinismo. Costura de transporte (`net/Transport` + `LocalTransport`) a 30 Hz com
  interpolação entre snapshots no render.
- **M2 — Matemática + bolhas + pontuação:** geração de perguntas e distratores nos 3
  níveis (§4) com invariantes testadas; spawn de bolhas (sem sobreposição, longe da
  cabeça, fora da HUD); colisão cabeça↔bolha; crescer/encolher; pontuação, sequência e
  multiplicador (§13).
- **M3 — Feedback + estrelas + persistência + telas:** feedback alegre/gentil (texto
  flutuante, partículas, pulso), `StarRatingSystem`, `LocalProgress` (localStorage,
  à prova de corrupção), `StartScene` e `GameOverScene`.
- **M4 — Responsivo + touch:** `ResponsiveLayoutSystem` (desktop/tablet/celular +
  orientação), arrastar-para-guiar, alvos de toque grandes, overlay de orientação no
  retrato, HUD simplificado em telas pequenas, botão de pausa ≥56px, pausa ao trocar de
  aba.
- **M5 — Polimento + QA:** build limpo (`tsc --noEmit && vite build`), `core/` sem
  importar Phaser, critérios de aceite (§10) verificados; smoke test headless das quatro
  cenas sem erros de console.

### Decisões travadas

- **Falha gentil (§5):** paredes macias, sem morte por colisão, comprimento mínimo; a
  rodada termina **apenas** pelo cronômetro de 60s.
- **Pronto para multiplayer, sem código de rede:** as cinco costuras do §7 existem; o
  `SocketTransport` fica para a v2.
- **Arte por código:** sem arquivos de imagem/som; chaves de textura isolam um futuro
  passe de skin.
