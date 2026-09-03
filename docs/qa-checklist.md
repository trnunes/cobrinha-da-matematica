# QA Checklist

Use this checklist for changes that affect onboarding, multiplayer, controls,
spawn, items, or challenge behavior.

## Required Commands

```powershell
npm.cmd run verify
```

## Onboarding Wizard

Desktop:

- Open the local app.
- Confirm the first visit follows `idade -> matéria -> personalização`.
- Choose age `7`.
- Choose `Portugues`.
- Confirm final screen shows age, subject, difficulty, optional name, skins, and
  play buttons.
- Start offline and verify the arena opens.
- Return to the start screen and confirm the saved profile opens directly on the
  ready step with `Jogar de novo` as the main action.
- Confirm `Mudar perfil` restarts the full flow at age selection.

Mobile portrait:

- Use a phone-size viewport, for example `390x844`.
- Confirm the title is not cut off.
- Confirm age buttons fit and are readable.
- Confirm subject buttons are stacked vertically.
- Confirm `Jogar online`, `Treinar offline`, and `Mudar perfil` fit.
- Start offline and verify the arena opens.
- Reload and confirm the last play mode becomes the primary one-tap action.

## Multiplayer

- Open two clients on `https://cobrinha-arena.trnunes.partykit.dev/`.
- Set different names.
- Choose Online on both.
- Confirm both human names appear in the ranking.
- If snakes are far apart, ranking is still the source of truth that both joined
  the same room.

Direct WebSocket probe:

```powershell
npm.cmd run verify:deployed
```

## Spawn Safety

- Join one player and move around.
- Join a second player.
- Confirm the second player does not appear on top of the first player's head or
  body.
- Confirm existing players are not forced into immediate collision by a new
  spawn.
- Run the core tests; spawn-specific tests live near the snake-vs-snake collision
  section.

## Items

Turbo mushroom:

- Earn a mushroom from the item roulette.
- Use the mushroom button.
- Confirm speed visibly increases.
- Current multiplier is `2.175x`, which is 50% more than the previous `1.45x`.

Shots/rays:

- Earn a shot and fire it.
- Earn a ray and use it.
- Confirm buttons do not block steering/touch controls.

## Subjects

Math:

- Challenge text is a math question.
- Answer bubbles are numbers.

Portuguese:

- Challenge shows an emoji/picture prompt.
- Answer bubbles are letters.
- Difficulty widens with age.

English:

- Prompt asks for the English word.
- Answer bubbles are English options.
- Option count grows with streak.

## Snake skins

- On the final onboarding step, confirm `Clássica`, `Laranjinha`, and `Verdinha`
  are visible with distinct previews.
- Select each skin and confirm the white selection outline moves immediately.
- Reload the page and confirm the last selected skin remains selected.
- Start an offline run and confirm the chosen head and body render without
  changing the snake's collision size.
- In two online clients, confirm each player sees the other player's chosen skin.
- Die and respawn, then confirm the chosen skin is preserved.

## Gameplay Camera

- On a phone-size viewport, confirm more nearby food, answer orbs, and arena are
  visible around the snake than on desktop at the same world position.
- Confirm answer orbs, pause, and power controls remain readable and comfortable
  to tap in both phone portrait and landscape.
- Confirm tablet and desktop gameplay retain their original camera scale.

## Background Music

- Start a game after a tap and confirm the quiet `Voltinhas no Jardim` loop plays.
- Confirm sound effects and spoken challenges remain clearly audible over it.
- Pause the game and confirm the music fades out; resume and confirm it returns.
- Toggle `Música: ligada/desligada` in the pause panel, reload, and confirm the
  preference persists.

## Button Interaction

- Hover/click should not resize the button.
- Hit targets should stay stable.
- Visual feedback should be subtle enough not to distract from choosing.
