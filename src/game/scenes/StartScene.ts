/**
 * StartScene — title, **age picker** (which auto-selects the math level), player
 * name, and Online/Offline start. Keeping config to a single age question makes
 * setup trivial for a kid/parent; collision rules use sensible defaults.
 */
import Phaser from "phaser";
import type { ChallengeKind, CollisionConfig, LevelId } from "../../core/WorldState";
import {
  DEFAULT_COLLISION,
  LEVELS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  TEXTURE,
} from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton, type Button } from "../ui/ButtonFactory";
import { CX, installDesignFit, rowX } from "../ui/Layout";
import { LocalProgress } from "../systems/LocalProgress";
import { SCENE_KEYS, type GameStartData } from "../types";

const NAME_KEY = "cobrinha-player-name";
const AGE_KEY = "cobrinha-player-age";
const MODE_KEY = "cobrinha-player-mode";
const AGES = [4, 5, 6, 7, 8, 9, 10, 11, 50] as const;
const DEFAULT_AGE = 7;
type LearningMode = "math" | "english";

/** Age 4 plays vowel-picture phonics; everyone older does math. */
function ageToChallengeKind(age: number): ChallengeKind {
  return age <= 4 ? "letters" : "math";
}

/** Map a child's age to the appropriate math level (ignored in letters mode). */
function ageToLevel(age: number): LevelId {
  if (age <= 6) return "comecando";
  if (age <= 8) return "praticando";
  return "desafio";
}

export class StartScene extends Phaser.Scene {
  private age = DEFAULT_AGE;
  private mode: LearningMode = "math";
  private playerName = "Você";

  private ageButtons = new Map<number, Button>();
  private modeButtons = new Map<LearningMode, Button>();
  private nameButton?: Button;
  private levelText?: Phaser.GameObjects.Text;
  private bestText?: Phaser.GameObjects.Text;
  private starImages: Phaser.GameObjects.Image[] = [];

  constructor() {
    super(SCENE_KEYS.Start);
  }

  create(): void {
    installDesignFit(this);
    this.playerName = this.loadName();
    this.age = this.loadAge();
    this.mode = this.loadMode();
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 64, "Cobrinha da Matemática", 52, PALETTE.snakeEdge, {
      stroke: "#ffffff",
      strokeThickness: 6,
    });
    addText(this, CX, 108, "Arena multiplayer — todos juntos! Cada idade tem seu desafio.", 22, PALETTE.textSoft);
    addText(this, CX, 148, "Escolha o modo e cresça acertando respostas na mesma arena.", 17, PALETTE.textSoft);

    addText(this, CX, 190, "Modo", 24, PALETTE.textDark);
    const modeXs = rowX(CX, 290, 2);
    const modes: Array<{ id: LearningMode; label: string }> = [
      { id: "math", label: "Matemática" },
      { id: "english", label: "Inglês" },
    ];
    modes.forEach((mode, i) => {
      const btn = createButton(this, {
        x: modeXs[i],
        y: 232,
        width: 250,
        height: 56,
        label: mode.label,
        fontSize: 25,
        fill: mode.id === "english" ? PALETTE.warn : PALETTE.primary,
        onClick: () => this.selectMode(mode.id),
        selected: mode.id === this.mode,
      });
      this.modeButtons.set(mode.id, btn);
    });

    addText(this, CX, 300, "Quantos anos você tem?", 24, PALETTE.textDark);
    const xs = rowX(CX, 760 / (AGES.length - 1), AGES.length);
    AGES.forEach((age, i) => {
      const btn = createButton(this, {
        x: xs[i],
        y: 350,
        width: 78,
        height: 58,
        label: String(age),
        fontSize: 26,
        onClick: () => this.selectAge(age),
        selected: age === this.age,
      });
      this.ageButtons.set(age, btn);
    });

    this.levelText = addText(this, CX, 410, "", 22, PALETTE.primaryDark);
    this.bestText = addText(this, CX, 446, "", 20, PALETTE.textDark);

    this.nameButton = createButton(this, {
      x: CX,
      y: 506,
      width: 360,
      height: 52,
      label: "",
      fontSize: 22,
      fill: PALETTE.textSoft,
      onClick: () => this.editName(),
    });
    this.refreshName();

    // Online needs a running server. It's reachable in dev (Vite proxies to the
    // local arena) or when a deployed host is configured; on a static build
    // (e.g. GitHub Pages) there's no server, so we hide it rather than leave a
    // button that hangs on "Conectando…".
    const onlineAvailable = import.meta.env.DEV || !!import.meta.env.VITE_PARTYKIT_HOST;

    if (onlineAvailable) {
      const startXs = rowX(CX, 360, 2);
      createButton(this, {
        x: startXs[0], y: 574, width: 340, height: 64,
        label: "Online ▶", fontSize: 32,
        onClick: () => this.start(true),
      });
      createButton(this, {
        x: startXs[1], y: 574, width: 340, height: 64,
        label: "Offline (com bots)", fontSize: 26, fill: PALETTE.warn,
        onClick: () => this.start(false),
      });
      addText(this, CX, 626, "Online: jogue com pessoas de verdade • Offline: treine contra bots", 15, PALETTE.textSoft);
    } else {
      createButton(this, {
        x: CX, y: 578, width: 360, height: 70,
        label: "Brincar ▶", fontSize: 34,
        onClick: () => this.start(false),
      });
      addText(this, CX, 626, "Cresça resolvendo desafios e desviando das cobras!", 15, PALETTE.textSoft);
    }

    this.refreshLevel();
    this.refreshBest();
  }

  private selectedChallengeKind(): ChallengeKind {
    return this.mode === "english" ? "english" : ageToChallengeKind(this.age);
  }

  private selectMode(mode: LearningMode): void {
    this.mode = mode;
    for (const [m, btn] of this.modeButtons) btn.setSelected(m === mode);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore storage failures
    }
    this.refreshLevel();
    this.refreshBest();
  }

  private selectAge(age: number): void {
    this.age = age;
    for (const [a, btn] of this.ageButtons) btn.setSelected(a === age);
    try {
      localStorage.setItem(AGE_KEY, String(age));
    } catch {
      // ignore storage failures
    }
    this.refreshLevel();
    this.refreshBest();
  }

  private refreshLevel(): void {
    const kind = this.selectedChallengeKind();
    if (kind === "letters") {
      this.levelText?.setText("Desafio: Sons das Letras (vogais) 🔤");
      return;
    }
    const level = ageToLevel(this.age);
    if (kind === "english") {
      const label =
        level === "comecando"
          ? "primeiras palavras"
          : level === "praticando"
            ? "cores, escola e casa"
            : "viagem, trabalho e cidade";
      this.levelText?.setText(`Inglês: ${label}`);
      return;
    }
    const meta = LEVELS.find((l) => l.id === level);
    this.levelText?.setText(`Matemática: ${meta?.label ?? level} (${meta?.desc ?? ""})`);
  }

  private loadName(): string {
    try {
      return localStorage.getItem(NAME_KEY) || "Você";
    } catch {
      return "Você";
    }
  }

  private loadAge(): number {
    try {
      const v = parseInt(localStorage.getItem(AGE_KEY) || "", 10);
      return AGES.includes(v as (typeof AGES)[number]) ? v : DEFAULT_AGE;
    } catch {
      return DEFAULT_AGE;
    }
  }

  private loadMode(): LearningMode {
    try {
      const v = localStorage.getItem(MODE_KEY);
      return v === "english" ? "english" : "math";
    } catch {
      return "math";
    }
  }

  private refreshName(): void {
    this.nameButton?.setLabel(`Nome: ${this.playerName}  ✎`);
  }

  private editName(): void {
    const next = window.prompt("Seu nome na arena:", this.playerName);
    if (next === null) return;
    this.playerName = next.trim().slice(0, 16) || "Você";
    try {
      localStorage.setItem(NAME_KEY, this.playerName);
    } catch {
      // ignore storage failures (private mode etc.)
    }
    this.refreshName();
  }

  private refreshBest(): void {
    for (const s of this.starImages) s.destroy();
    this.starImages = [];

    const level = ageToLevel(this.age);
    const best = LocalProgress.getBest(level, this.selectedChallengeKind());
    if (!best || best.length <= 0) {
      this.bestText?.setText("Ainda sem recorde — bora crescer!");
      return;
    }
    this.bestText?.setText(`Maior cobrinha: ${best.length}`);

    const gap = 40;
    const startX = CX - gap;
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(startX + i * gap, 474, TEXTURE.star)
        .setDisplaySize(24, 24)
        .setAlpha(i < best.stars ? 1 : 0.25);
      this.starImages.push(star);
    }
  }

  private start(online: boolean): void {
    const collision: CollisionConfig = DEFAULT_COLLISION;
    const data: GameStartData = {
      level: ageToLevel(this.age),
      collision,
      online,
      name: this.playerName,
      challengeKind: this.selectedChallengeKind(),
    };
    this.scene.start(SCENE_KEYS.Game, data);
  }
}
