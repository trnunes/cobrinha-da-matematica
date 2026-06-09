# 🐍 Cobrinha da Matemática

Um joguinho de navegador (estilo *slither.io*) para crianças de **7–8 anos** (2º ano
do EF I) praticarem **adição e subtração** (e um pouco de multiplicação no Desafio). A
criança guia uma cobrinha por um mundo grande, **come bolhas para crescer** e, de vez em
quando, aparece um **desafio de matemática** com bolhas numeradas perto dela — acertar dá
um **super crescimento**. Sem cronômetro: cresça o quanto quiser. Linguagem gentil em
português e **zero arquivos de imagem/som** — toda a arte é desenhada por código.

> Histórico: a v1 (na branch `main`) era baseada em rodadas de 60s. Esta versão
> (`feature/slither-arena`) é a releitura slither com colisões configuráveis.

---

## Como rodar

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:host     # também acessível na rede local (celular no mesmo Wi-Fi)
```

Outros comandos:

```bash
npm run build        # checagem de tipos (tsc) + build de produção (Vite) -> dist/
npm run preview      # serve o build de produção
npm test             # testes do núcleo (determinismo, matemática, colisões…)
```

Requisitos: Node 18+ (testado em Node 22). Sem backend, roda 100% offline no navegador.

---

## Como se joga

- **Mover:** setas / **WASD**, ou **arraste** o dedo (ou o mouse) em qualquer lugar da arena.
- **Crescer:** coma as **bolhas comuns** espalhadas pelo mundo (+1 cada).
- **Desafio:** de tempos em tempos aparece uma conta (ex.: *"Quanto é 8 + 6?"*) e quatro
  **bolhas numeradas surgem perto da cobrinha**. Comer a certa dá um **grande impulso**
  de crescimento; errar é gentil (só não cresce). Ignorar não tem punição.
- **Colisões (configuráveis):** na tela inicial dá para escolher se as **paredes** são
  *Mortais* ou *Suaves* e se a cobrinha *bate no próprio corpo* — para testar qual
  combinação funciona melhor.
- **Pausar:** **P** / **ESC** ou o botão de pausa. No pause dá para **Continuar**,
  **Terminar e ver resultado** ou **Voltar ao início**.

O recorde de cada nível (a **maior cobrinha**) fica salvo no aparelho (`localStorage`).

---

## Stack

- **Vite + TypeScript + Phaser 3** (sem React, sem backend).
- **Vitest** para os testes do núcleo.
- Arte **gerada por código** (Canvas/Graphics), cacheada uma vez no `BootScene`.

---

## Arquitetura (o ponto importante)

Mantém o **núcleo de simulação headless e autoritativo** da v1, para que multiplayer
(v2) seja *aditivo*. As cinco "costuras" (PRD §7) continuam:

1. **Núcleo headless** — `src/core/Simulation.ts` (`step(dt, commands[])`). TypeScript
   puro, **determinístico**, sem Phaser/DOM. Movimento, colisões, comida, desafio e
   pontuação vivem aqui.
2. **Estado serializável** — `src/core/WorldState.ts` (dado puro, snapshot-ável).
3. **Input como comandos** — `src/core/commands.ts`.
4. **Costura de transporte** — `src/net/{Transport,LocalTransport}.ts`. A `GameScene`
   fala **só** com um `Transport`. v2: `SocketTransport`.
5. **Timestep fixo + interpolação** — sim a 30 Hz; o Phaser renderiza e interpola entre
   os dois últimos snapshots. A **câmera segue a cobrinha** pelo mundo grande, e as
   bolhas de comida fora da tela são *culled* (não desenhadas) — render barato no celular.

**Regra de ouro:** nada em `src/core/` importa Phaser ou DOM.

### Estrutura de pastas

```
src/
  main.ts · styles.css
  core/                      # SIMULAÇÃO HEADLESS — sem Phaser/DOM
    Simulation.ts            # createWorld + step + quit
    WorldState.ts            # estado puro + SimConfig (mundo, comida, desafio, colisão)
    commands.ts · rng.ts
    rules/
      movement.ts            # heading + trilha (trail-following)
      collision.ts           # paredes soft/mortais, auto-colisão, comer comida/respostas
      spawning.ts            # comida no mundo + respostas perto da cobrinha
      food.ts (em spawning)  # campo de comida mantido no alvo
      challenge.ts           # máquina de estados do desafio (idle ⇄ ativo) + boost
      MathChallenge.ts       # perguntas + distratores (3 níveis)
      scoring.ts             # multiplicador, estrelas
    core.test.ts             # determinismo, matemática, comida, desafio, colisões
  net/  Transport.ts  LocalTransport.ts
  game/                      # camada Phaser (renderiza snapshots, envia comandos)
    GameConfig.ts constants.ts types.ts util.ts
    assets/GeneratedAssets.ts
    scenes/   BootScene StartScene GameScene GameOverScene
    entities/ SnakeView FoodLayer AnswerBubbleView FloatingText ParticleBurst
    systems/  ResponsiveLayoutSystem InputSystem LocalProgress
    ui/       ButtonFactory TextStyles Layout OrientationOverlay
```

---

## Conteúdo de matemática

| Nível | Operações | Faixa | Observações |
| :---- | :---- | :---- | :---- |
| Começando | +, − fácil | 1–10 | resultados geralmente ≤ 10 |
| Praticando | +, − | 1–20 | fluência mental |
| Desafio | +, −, × (2,3,4,5,10) | +/− até 30; × pequeno | × ocasional |

**Regras garantidas (e testadas):** nunca resultado negativo, sem divisão, sem
decimais/frações/multi-passo; distratores plausíveis e sem repetição; a resposta certa
sempre está presente.

> **Nota pedagógica:** como a matemática agora é um *bônus periódico* (e não toda bolha),
> a criança resolve **menos contas por minuto** que na v1 — em troca de mais diversão e
> menos pressão. A frequência é um botão fácil de ajustar em `constants.ts`
> (`CHALLENGE_INTERVAL_SECONDS`).

---

## Verificação

- `npm test` cobre o núcleo: **determinismo**, invariantes de **matemática**, pontuação,
  **crescimento por comida**, **boost do desafio** e as **colisões configuráveis**
  (paredes mortais terminam a run; paredes suaves prendem; auto-colisão respeita o
  "pescoço" e o liga/desliga).
- QA visual (PRD §11): `npm run dev` + modo de emulação de dispositivos do navegador.

## Limitações conhecidas / próximos passos

- Sem multiplayer/back-end ainda (a costura está pronta: implementar `SocketTransport`).
- Densidade de comida e tamanho do mundo são fixos em `constants.ts` — ajustar conforme
  os testes.
- Possível v-próxima: zoom/minimapa, mais variedade de comida, dificuldade adaptativa.

---

Feito com carinho para aprender brincando. 🧮🐍
