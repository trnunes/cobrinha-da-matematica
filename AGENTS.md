# Agent Guide

This file is the fast context path for agents working in this repo.

## Project

`cobrinha-da-matematica` is a browser multiplayer snake arena for kids. The client
is Vite + TypeScript + Phaser. The multiplayer backend is PartyKit running the
same authoritative simulation used by local/offline mode.

Production URL:

- https://cobrinha-arena.trnunes.partykit.dev/

Custom domain status:

- `cobrinha.aprendafazendo.net` is not active yet.
- Cloudflare custom-domain deploy previously failed because the provided token
  returned `401 Unauthorized`.

## Current Workflow

Use these commands before shipping code:

```powershell
npm.cmd run verify
```

Use this for production PartyKit deploys so the production bundle keeps Online
mode enabled:

```powershell
npm.cmd run deploy:prod
```

Useful runtime checks:

```powershell
curl.exe -I https://cobrinha-arena.trnunes.partykit.dev/
npm.cmd run verify:deployed
```

If `scripts/check-deployed-ws.mjs` is unavailable, use a short Node WebSocket
probe against:

```text
wss://cobrinha-arena.trnunes.partykit.dev/parties/main/main
```

## Code Map

- `src/core/` is the authoritative simulation. Keep it deterministic and DOM-free.
- `party/arena-server.ts` is the deployed PartyKit server. It owns the online room.
- `src/net/` contains the local and socket transports.
- `src/game/scenes/StartScene.ts` is the onboarding wizard.
- `src/game/scenes/GameScene.ts` renders and interacts with the arena.
- `src/game/constants.ts` holds gameplay tuning.
- `src/core/core.test.ts` is the main regression suite for simulation behavior.

## Product Rules

- The start flow should stay simple: age -> subject -> play.
- Subjects are math, Portuguese, and English.
- Difficulty is age-based:
  - age <= 6: `comecando`
  - age 7-8: `praticando`
  - age >= 9: `desafio`
- Online players all use the same room: `main`.
- New snakes must spawn away from existing players. Do not rely only on spawn
  grace to prevent collisions.
- Button interactions should be calm and stable. Avoid scale/zoom effects that
  move the hit target or distract the player.

## Git Hygiene

- Do not commit screenshots, `.playwright-mcp/`, `.partykit/`, `.codex-run/`,
  tokens, or local logs.
- Existing untracked PNGs are visual QA artifacts, not product assets.
- Keep `.claude/` ignored unless the user explicitly asks to change local tooling.
- If deploying from a feature branch, state that clearly in the final answer.

## Secrets

- Never put Cloudflare, GitHub, or PartyKit tokens into commands, files, commit
  messages, or final answers.
- Use environment variables or secure prompts for credentials.
- If a token is pasted into chat, treat it as exposed and recommend rotation.
