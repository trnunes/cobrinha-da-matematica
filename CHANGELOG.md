# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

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
