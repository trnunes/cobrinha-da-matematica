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

## Performance Budget

- The authoritative simulation stays at 30 Hz for movement and collision
  accuracy. The PartyKit room publishes snapshots at 15 Hz, a steady 66.7 ms
  cadence, and declares that cadence in the `welcome` message.
- The client interpolates heads, bodies, and projectiles between snapshots.
  Snapshot arrival captures the currently rendered position first, so normal
  network jitter does not turn into a visible position jump.
- Steering is latest-value-wins and is sent at most every 50 ms. Sending the
  same pointer direction on every browser frame only adds Durable Object events;
  it does not increase the 30 Hz simulation accuracy.
- Snapshot-derived static layers and HUD data update only when a snapshot
  arrives. Snake and projectile transforms continue to render every frame.
- The world grid uses a camera-sized `TileSprite` aligned to 100 px cells. Never
  make this TileSprite world-sized: Phaser's Canvas fallback allocates a backing
  canvas matching the object, which made the old 2600 x 2600 grid expensive on
  low-end devices.
- Render trails append samples and reuse segment points. Avoid per-frame point
  objects or rescanning the full retained trail, because those allocations show
  up as periodic garbage-collection pauses during long rounds.
