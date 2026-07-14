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
- Confirm the flow is age -> subject -> play.
- Choose age `7`.
- Choose `Portugues`.
- Confirm final screen shows age, subject, difficulty, name, and play buttons.
- Start offline and verify the arena opens.

Mobile portrait:

- Use a phone-size viewport, for example `390x844`.
- Confirm the title is not cut off.
- Confirm age buttons fit and are readable.
- Confirm subject buttons are stacked vertically.
- Confirm `Jogar online`, `Treinar offline`, and `Alterar` fit.
- Start offline and verify the arena opens.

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

## Button Interaction

- Hover/click should not resize the button.
- Hit targets should stay stable.
- Visual feedback should be subtle enough not to distract from choosing.
