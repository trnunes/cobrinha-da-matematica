# 🐍 Cobrinha da Matemática

Um joguinho de navegador para crianças de **7–8 anos** (2º ano do EF I) praticarem
**adição e subtração** (e um pouco de multiplicação no Desafio). A criança guia uma
cobrinha amigável e come a bolha com a resposta certa. Rodadas de 60 segundos,
linguagem gentil em português, e **zero arquivos de imagem/som** — toda a arte é
desenhada por código.

Construído conforme o `Cobrinha-da-Matematica-PRD.md` (a fonte da verdade).

---

## Como rodar

```bash
npm install
npm run dev        # servidor de desenvolvimento (http://localhost:5173)
```

Outros comandos:

```bash
npm run build      # checagem de tipos (tsc) + build de produção (Vite) -> dist/
npm run preview    # serve o build de produção localmente
npm test           # testes do núcleo (determinismo + regras de matemática)
```

Requisitos: Node 18+ (testado em Node 22). Sem backend, roda 100% offline no navegador.

---

## Stack

- **Vite + TypeScript + Phaser 3** (sem React, sem backend).
- **Vitest** para os testes do núcleo.
- Arte **gerada por código** (Canvas/Graphics), cacheada uma vez no `BootScene`.

---

## Arquitetura (o ponto importante)

O jogo é single-player, mas foi construído sobre um **núcleo de simulação
headless e autoritativo** para que multiplayer (v2) seja *aditivo*, não um
reescrito. São cinco "costuras" (PRD §7):

1. **Núcleo headless** — `src/core/Simulation.ts` (`step(dt, commands[])` avança um
   `WorldState`). TypeScript puro, **determinístico**, sem Phaser/DOM.
2. **Estado serializável** — `src/core/WorldState.ts` é dado puro (snapshot-ável,
   JSON-friendly).
3. **Input como comandos** — `src/core/commands.ts`. O render nunca muta o estado;
   ele envia comandos.
4. **Costura de transporte** — `src/net/Transport.ts` + `LocalTransport.ts`. A
   `GameScene` fala **só** com um `Transport`. Em v2 entra um `SocketTransport`.
5. **Timestep fixo + interpolação** — a sim roda a 30 Hz; o Phaser renderiza na taxa
   do display e **interpola entre os dois últimos snapshots** (já hoje, localmente).

**Regra de ouro:** nada em `src/core/` importa Phaser ou DOM. A camada de render só
desenha snapshots e encaminha comandos.

### Estrutura de pastas

```
src/
  main.ts                    # boot do Phaser
  styles.css                 # viewport mobile (touch-action, dvh, safe-area)
  core/                      # SIMULAÇÃO HEADLESS — sem Phaser/DOM
    Simulation.ts            # step(dt, commands) -> WorldState
    WorldState.ts            # estado puro + SimConfig
    commands.ts              # SteerCommand / BoostCommand
    rng.ts                   # PRNG determinístico (mulberry32)
    rules/
      movement.ts            # heading + trilha (trail-following)
      collision.ts           # círculos + paredes "macias"
      spawning.ts            # posicionamento das bolhas
      MathChallenge.ts       # geração de perguntas + distratores (3 níveis)
      scoring.ts             # multiplicador, estrelas
    core.test.ts             # determinismo + regras de matemática
  net/                       # costura de transporte (a ponte do multiplayer)
    Transport.ts             # interface: sendCommand(), onSnapshot()
    LocalTransport.ts        # roda a Simulation em processo (MVP)
  game/                      # camada Phaser (renderiza snapshots, envia comandos)
    GameConfig.ts  constants.ts  types.ts  util.ts
    assets/GeneratedAssets.ts
    scenes/   BootScene  StartScene  GameScene  GameOverScene
    entities/ SnakeView  AnswerBubbleView  FloatingText  ParticleBurst
    systems/  ResponsiveLayoutSystem  InputSystem  LocalProgress
    ui/       ButtonFactory  TextStyles  Layout  OrientationOverlay
```

---

## O que tem no jogo (MVP)

- **3 níveis:** Começando (+/− até 10), Praticando (+/− até 20), Desafio (+/−/× fáceis).
- **Rodada de 60s**, uma pergunta por vez, 4 bolhas (1 certa + 3 distratores plausíveis).
- **Pontuação** com sequência e multiplicador (x1→x4, "Super sequência!"), **estrelas**
  no final e **recorde por nível** salvo no `localStorage`.
- **Falha gentil (§5):** paredes macias (a cobrinha desliza), sem morte por colisão,
  comprimento mínimo. **A rodada só termina pelo cronômetro.**
- **Feedback alegre** no acerto ("+10", "Muito bem!", partículas, pulso na cabeça) e
  **gentil** no erro ("Quase!", "A resposta era X", laranja suave — nunca vermelho).
- **Responsivo e touch-first**, com dica de orientação no retrato.

### Controles

- **Desktop:** setas ou **WASD** para mover; **P** ou **ESC** para pausar.
- **Touch/mouse:** **arraste** em qualquer lugar da arena para guiar a cobrinha; botão
  de pausa (≥56px) no canto. **Totalmente jogável sem teclado.**

### Suporte mobile

- Phaser Scale **FIT + CENTER_BOTH** em uma resolução lógica de **960×640**.
- CSS com `100dvh`, `touch-action: none`, `overscroll-behavior: none` e `safe-area`.
- Bolhas maiores no celular (raio 44/46/50). HUD simplificado em telas pequenas.
- Overlay de orientação em retrato com **"Jogar assim mesmo"**. Pausa ao trocar de aba.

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

---

## Verificação

- `npm test` cobre o núcleo: **determinismo** (mesma seed + comandos ⇒ mesmo estado),
  as **invariantes de matemática** dos 3 níveis, pontuação/estrelas, paredes macias e o
  fim-só-no-cronômetro.
- QA visual (PRD §11): rode `npm run dev` e use o **modo de emulação de dispositivos**
  do navegador nos viewports desktop 1280×800, tablet 1024×768, celular paisagem
  844×390 e retrato 390×844.

---

## Limitações conhecidas / fora do MVP

- Sem multiplayer, backend, contas, ranking online ou save na nuvem.
- Sem sons e sem sprites externos (arte é primitiva/vetorial por código).
- Sem divisão, frações, decimais, negativos ou problemas com texto.
- Colisão com o próprio corpo está **desativada** de propósito (público infantil).

## Próximos passos (v2)

- Implementar `SocketTransport` (mesma interface), hospedar a `Simulation` no Node e
  adicionar **predição no cliente** sobre a interpolação que já existe.
- Salas privadas por código (turma/família) — sem chat aberto, sem dados pessoais (LGPD).
- Passe de "skin" trocando as texturas por sprites (as chaves de textura já isolam isso).
- Sons, dificuldade adaptativa, power-ups.

---

Feito com carinho para aprender brincando. 🧮🐍
