# Architecture

This project is split into a deterministic simulation core, a Phaser renderer,
and a PartyKit multiplayer server.

## Runtime Shape

Offline:

```text
Browser -> GameScene -> LocalTransport -> Arena core
```

Online:

```text
Browser -> GameScene -> SocketTransport -> PartyKit room -> Arena core
```

The render layer should not mutate game state directly. It sends input commands
through a transport and renders snapshots.

## Important Modules

### `src/core`

The authoritative arena simulation. It must stay deterministic and independent
from Phaser, DOM, localStorage, or browser APIs.

Key files:

- `Simulation.ts`: creates arenas/snakes, advances ticks, manages spawn, deaths,
  items, rays, projectiles, and bot population.
- `WorldState.ts`: serializable state and wire-safe types.
- `rules/collision.ts`: wall, self, snake-vs-snake, projectile collision checks.
- `rules/spawning.ts`: food, answer-orb, and death-food placement.
- `rules/challenge.ts`: starts/resolves per-snake challenges.
- `rules/MathChallenge.ts`, `LetterChallenge.ts`, `EnglishChallenge.ts`: subject
  question generation.
- `core.test.ts`: regression suite for core behavior.

### `src/game`

The Phaser client.

Key files:

- `scenes/StartScene.ts`: onboarding wizard.
- `scenes/GameScene.ts`: playable arena rendering and UI.
- `entities/*`: pooled visual layers and views.
- `systems/InputSystem.ts`: steering/touch controls.
- `systems/LocalProgress.ts`: local best scores.
- `constants.ts`: gameplay tuning and visual constants.

### `src/net`

Transport boundary between client and simulation.

- `LocalTransport.ts`: runs the arena in the browser for offline play.
- `SocketTransport.ts`: connects to PartyKit for online play.
- `protocol.ts`: compact server/client snapshot and message contract.
- `Transport.ts`: shared transport interface used by `GameScene`.

### `party`

`party/arena-server.ts` is the PartyKit backend. One room is one arena. The
current deployed room name is fixed by the client as `main`.

## Spawn Safety

The spawn logic lives in `src/core/Simulation.ts`.

Current contract:

- Human spawns prefer to stay near other humans so players can find each other.
- If the nearby area is crowded, spawn falls back to the clearest global point.
- The whole initial body corridor is tested, not only the head.
- Spawn protection remains active until the new snake is clear enough from
  existing snakes.

Tests for this are in `src/core/core.test.ts` near the snake-vs-snake collision
tests.

## Challenge/Difficulty Rules

The onboarding wizard maps age to `LevelId`:

- age <= 6 -> `comecando`
- age 7-8 -> `praticando`
- age >= 9 -> `desafio`

Subject maps to `ChallengeKind`:

- Math -> `math`
- Portuguese -> `letters`
- English -> `english`

Each snake carries its own level and challenge kind, so different ages/subjects
can share the same arena.
