# 🐍 Cobrinha da Matemática

Uma **arena multiplayer** de navegador (estilo *slither.io*) para crianças de **7–8 anos**
(2º ano do EF I) praticarem **adição e subtração** (e um pouco de multiplicação no Desafio).
Várias cobrinhas (jogadores reais **+ bots**) dividem o mesmo mundo grande, **comem bolhas
para crescer** e, de vez em quando, aparece **um único desafio de matemática** com bolhas
numeradas surgindo **ao redor de cada jogador** — acertar dá um **super crescimento**.
Encostar a **cabeça no corpo de outra cobra** come a outra (que vira comida); de frente, a
**maior vence**. Sem cronômetro: cresça o quanto quiser. Linguagem gentil em português e
**zero arquivos de imagem/som** — toda a arte é desenhada por código.

> Histórico: a v1 (na branch `main`) era baseada em rodadas de 60s; depois veio a releitura
> *slither* single-player. Esta versão (`feature/slither-arena`) adiciona o **multiplayer
> real** (servidor autoritativo PartyKit/Durable Objects) mantendo um modo **offline com
> bots** idêntico.

---

## Como rodar

### Offline (só o cliente, com bots) — sem backend

```bash
npm install
npm run dev          # http://localhost:5173  → na tela inicial escolha "Offline (com bots)"
npm run dev:host     # também acessível na rede local (celular no mesmo Wi-Fi)
```

### Online (multiplayer real)

Suba o servidor da arena (PartyKit, roda no runtime `workerd` localmente) **e** o cliente:

```bash
npm run dev:party    # servidor da arena → http://0.0.0.0:1999 (já exposto na LAN)
npm run dev          # cliente Vite, em outro terminal → escolha "Online ▶"
```

Por padrão o cliente conecta em `ws://<host-da-página>:1999`, então:

- **No mesmo PC:** abra `http://localhost:5173` e clique em **Online**.
- **Celular/2º PC na mesma rede:** rode `npm run dev:host`, abra `http://<IP-do-PC>:5173`
  no aparelho (o `partykit dev` já mostra o IP da LAN, ex.: `http://192.168.x.x:1999`),
  e libere as portas **5173** e **1999** no Firewall do Windows na primeira vez.
- **Host customizado / deploy:** defina `VITE_PARTYKIT_HOST` (ex.:
  `cobrinha-arena.<seu-usuario>.partykit.dev`) num `.env` antes do `npm run dev`/`build`,
  e publique o servidor com `npm run deploy:party`.

Outros comandos:

```bash
npm run build        # checagem de tipos (tsc) + build de produção (Vite) -> dist/
npm run preview      # serve o build de produção
npm test             # testes do núcleo (determinismo, matemática, colisões…)
```

Requisitos: Node 18+ (testado em Node 22). O modo offline roda 100% no navegador. O modo
online precisa do `partykit` **≥ 0.0.112** (versões anteriores quebram no Windows).

---

## Como se joga

- **Mover:** setas / **WASD**, ou **arraste** o dedo (ou o mouse) em qualquer lugar da arena.
- **Crescer:** coma as **bolhas comuns** espalhadas pelo mundo (+1 cada).
- **Desafio:** de tempos em tempos aparece uma conta (ex.: *"Quanto é 8 + 6?"*) e quatro
  **bolhas numeradas surgem perto da cobrinha**. Comer a certa dá um **grande impulso**
  de crescimento; errar é gentil (só não cresce). Ignorar não tem punição.
- **Outras cobras:** encostar sua **cabeça no corpo** de outra cobra **come** a outra (ela
  morre e vira *comida especial* que faz você crescer). De **cabeça com cabeça**, a **maior
  vence** e a menor vira comida (empate: as duas morrem). Cuidado!
- **Bots:** quando há pouca gente, **bots** entram para manter a arena animada e cedem
  lugar conforme jogadores reais chegam.
- **Colisões (configuráveis, modo offline):** na tela inicial dá para escolher se as
  **paredes** são *Mortais* ou *Suaves* e se a cobrinha *bate no próprio corpo*. No modo
  online o servidor define as regras da arena.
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

O multiplayer foi **aditivo**: o mesmo **núcleo de simulação headless e autoritativo** roda
in-process (offline) **ou** dentro do servidor PartyKit (online), sem mudar a camada de
render. As cinco "costuras" (PRD §7) continuam:

1. **Núcleo headless (arena)** — `src/core/Simulation.ts` (`stepArena(dt, steers)` + classe
   `Arena`). TypeScript puro, **determinístico**, sem Phaser/DOM. Várias cobras, bots,
   movimento, colisões cobra-a-cobra, comida, desafio compartilhado e pontuação vivem aqui.
2. **Estado serializável** — `src/core/WorldState.ts` (`ArenaState` + `SnakeState`, puro e
   snapshot-ável → viaja pelo fio).
3. **Input como comandos** — `src/core/commands.ts` (steer sem identidade; o transporte/
   servidor carimba o id da cobra).
4. **Costura de transporte** — `src/net/`. A `GameScene` fala **só** com um `Transport`:
   - `LocalTransport` (offline) roda a `Arena` in-process **com bots**.
   - `SocketTransport` (online) fala WebSocket com o servidor **autoritativo**
     `party/arena-server.ts` (PartyKit / Cloudflare Durable Object) via `partysocket`.
5. **Timestep fixo + interpolação + AOI** — sim a 30 Hz; o cliente interpola entre os dois
   últimos snapshots. **Eficiência:** o fio carrega só a **cabeça** de cada cobra (x, y,
   ângulo, tamanho) — o cliente **reconstrói o corpo** com a mesma colocação por
   comprimento de arco (`movement.buildSegments`); e o servidor só envia o que está **perto
   de você** (*area-of-interest*, `protocol.arenaView`). A câmera segue sua cobra; sprites
   fora da tela são *culled*.

**Regra de ouro:** nada em `src/core/` (nem `src/net/protocol.ts`) importa Phaser ou DOM —
por isso o mesmo código roda no navegador e no `workerd` do servidor.

### Estrutura de pastas

```
party/
  arena-server.ts            # servidor autoritativo (PartyKit / Durable Object): roda a Arena,
                             #   tick fixo, envia snapshot por-cliente (AOI). npm run dev:party
partykit.json                # config do servidor PartyKit
src/
  main.ts · styles.css
  core/                      # SIMULAÇÃO HEADLESS — sem Phaser/DOM (roda no cliente E no servidor)
    Simulation.ts            # createArena + stepArena + classe Arena (humanos + bots)
    WorldState.ts            # ArenaState + SnakeState + SimConfig (puro, snapshot-ável)
    commands.ts · rng.ts
    rules/
      movement.ts            # heading + trilha + buildSegments (reusado no cliente)
      collision.ts           # paredes, auto-colisão, comer comida/respostas, cobra-a-cobra
      spawning.ts            # comida no mundo + respostas por-cobra + "death food"
      challenge.ts           # desafio ÚNICO compartilhado (idle ⇄ ativo), respostas por-cobra
      bots.ts                # IA dos bots (determinística): desvia, busca comida/resposta
      MathChallenge.ts       # perguntas + distratores (3 níveis)
      scoring.ts             # multiplicador, estrelas
    core.test.ts             # determinismo, matemática, comida, desafio, colisões, bots
  net/
    Transport.ts             # a costura: a GameScene só fala com isto
    LocalTransport.ts        # offline: roda a Arena in-process com bots
    SocketTransport.ts       # online: WebSocket (partysocket) → arena-server
    protocol.ts              # tipos do fio + arenaView() (AOI, cabeça-só, leaderboard)
  game/                      # camada Phaser (renderiza snapshots, envia steer)
    GameConfig.ts constants.ts types.ts util.ts
    assets/GeneratedAssets.ts
    scenes/   BootScene StartScene GameScene GameOverScene
    entities/ SnakeView(=SnakesView) FoodLayer AnswerBubbleView FloatingText ParticleBurst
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

- **Comida pelo fio é reenviada por tick** (dentro da AOI). O ganho grande de banda já vem
  de mandar só a *cabeça* das cobras; um próximo passo é mandar a comida por **delta**
  (só adições/remoções) para baratear ainda mais a internet aberta.
- **Pop-in:** uma cobra que entra na sua AOI leva alguns ticks para "desenrolar" o corpo
  (o cliente acumula a trilha da cabeça). Mitigável enviando uma trilha curta na 1ª vez.
- **Reconexão/jitter:** a interpolação assume snapshots regulares; sob perda de pacotes
  pode haver pequenos solavancos (sem buffer de interpolação dedicado ainda).
- Densidade de comida, tamanho do mundo, nº de bots e raio de AOI são fixos em
  `constants.ts` (e no servidor) — ajustar conforme os testes.
- Possível v-próxima: minimapa, salas com código (turma), zoom, dificuldade adaptativa.

---

Feito com carinho para aprender brincando. 🧮🐍
