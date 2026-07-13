/**
 * StartScene — short onboarding wizard: age, subject, play.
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
const DEFAULT_AGE = 7;

type WizardStep = "age" | "subject" | "ready";
type LearningMode = "math" | "portuguese" | "english";

const AGE_OPTIONS: Array<{ age: number; label: string }> = [
  { age: 4, label: "4" },
  { age: 5, label: "5" },
  { age: 6, label: "6" },
  { age: 7, label: "7" },
  { age: 8, label: "8" },
  { age: 9, label: "9" },
  { age: 10, label: "10" },
  { age: 11, label: "11" },
  { age: 12, label: "12+" },
];

const MODES: Array<{ id: LearningMode; label: string; fill: number }> = [
  { id: "math", label: "Matemática", fill: PALETTE.primary },
  { id: "portuguese", label: "Português", fill: PALETTE.snake },
  { id: "english", label: "Inglês", fill: PALETTE.warn },
];

/** Map a child's age to the appropriate challenge difficulty. */
function ageToLevel(age: number): LevelId {
  if (age <= 6) return "comecando";
  if (age <= 8) return "praticando";
  return "desafio";
}

export class StartScene extends Phaser.Scene {
  private step: WizardStep = "age";
  private age = DEFAULT_AGE;
  private mode: LearningMode = "math";
  private playerName = "Voce";

  private wizardObjects: Phaser.GameObjects.GameObject[] = [];
  private wizardButtons: Button[] = [];

  constructor() {
    super(SCENE_KEYS.Start);
  }

  create(): void {
    installDesignFit(this, { portraitMinVisibleWidth: 700 });
    this.playerName = this.loadName();
    this.age = this.loadAge();
    this.mode = this.loadMode();

    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    addText(this, CX, 66, "Cobrinha da Matemática", 48, PALETTE.snakeEdge, {
      stroke: "#ffffff",
      strokeThickness: 6,
    });
    addText(this, CX, 112, "Arena multiplayer", 22, PALETTE.textSoft);

    this.renderWizard();
  }

  private renderWizard(): void {
    this.clearWizard();
    this.addProgress();
    if (this.step === "age") this.renderAgeStep();
    else if (this.step === "subject") this.renderSubjectStep();
    else this.renderReadyStep();
  }

  private clearWizard(): void {
    for (const button of this.wizardButtons) button.destroy();
    for (const obj of this.wizardObjects) obj.destroy();
    this.wizardButtons = [];
    this.wizardObjects = [];
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.wizardObjects.push(obj);
    return obj;
  }

  private addButton(opts: Parameters<typeof createButton>[1]): Button {
    const button = createButton(this, opts);
    this.wizardButtons.push(button);
    return button;
  }

  private addProgress(): void {
    const labels: Array<{ step: WizardStep; text: string; x: number }> = [
      { step: "age", text: "1 Idade", x: CX - 210 },
      { step: "subject", text: "2 Matéria", x: CX },
      { step: "ready", text: "3 Jogar", x: CX + 210 },
    ];
    for (const item of labels) {
      const active = item.step === this.step;
      this.track(
        addText(this, item.x, 154, item.text, active ? 20 : 17, active ? PALETTE.primaryDark : PALETTE.textSoft),
      );
    }
  }

  private renderAgeStep(): void {
    this.track(addText(this, CX, 210, "Qual a idade do participante?", 34, PALETTE.textDark));
    this.track(addText(this, CX, 250, "A dificuldade será ajustada automaticamente.", 18, PALETTE.textSoft));

    const startY = 322;
    for (let row = 0; row < 3; row++) {
      const xs = rowX(CX, 180, 3);
      for (let col = 0; col < 3; col++) {
        const option = AGE_OPTIONS[row * 3 + col];
        this.addButton({
          x: xs[col],
          y: startY + row * 74,
          width: 132,
          height: 58,
          label: option.label,
          fontSize: 28,
          selected: option.age === this.age,
          onClick: () => this.selectAge(option.age),
        });
      }
    }

    this.track(addText(this, CX, 578, this.difficultyLine(), 20, PALETTE.primaryDark));
  }

  private renderSubjectStep(): void {
    this.track(addText(this, CX, 208, `${this.ageLabel()} - escolher matéria`, 31, PALETTE.textDark));
    this.track(addText(this, CX, 248, this.difficultyLine(), 19, PALETTE.primaryDark));

    const portrait = this.scale.height > this.scale.width;
    const xs = portrait ? MODES.map(() => CX) : rowX(CX, 280, MODES.length);
    const ys = portrait ? [320, 404, 488] : MODES.map(() => 352);
    MODES.forEach((mode, i) => {
      this.addButton({
        x: xs[i],
        y: ys[i],
        width: portrait ? 350 : 242,
        height: portrait ? 64 : 76,
        label: mode.label,
        fontSize: portrait ? 25 : 28,
        fill: mode.fill,
        selected: mode.id === this.mode,
        onClick: () => this.selectMode(mode.id),
      });
    });

    this.addButton({
      x: CX,
      y: portrait ? 580 : 494,
      width: 220,
      height: 50,
      label: "Voltar",
      fontSize: 22,
      fill: PALETTE.textSoft,
      onClick: () => {
        this.step = "age";
        this.renderWizard();
      },
    });
  }

  private renderReadyStep(): void {
    this.track(addText(this, CX, 200, "Tudo pronto", 38, PALETTE.textDark));
    this.track(addText(this, CX, 245, `${this.ageLabel()} - ${this.subjectLabel()}`, 25, PALETTE.primaryDark));
    this.track(addText(this, CX, 282, this.difficultyLine(), 18, PALETTE.textSoft));
    this.track(addText(this, CX, 322, this.bestLine(), 19, PALETTE.textDark));

    this.addButton({
      x: CX,
      y: 386,
      width: 380,
      height: 54,
      label: `Nome: ${this.playerName}`,
      fontSize: 23,
      fill: PALETTE.textSoft,
      onClick: () => this.editName(),
    });

    const onlineAvailable = import.meta.env.DEV || !!import.meta.env.VITE_PARTYKIT_HOST;
    if (onlineAvailable) {
      this.addButton({
        x: CX,
        y: 474,
        width: 390,
        height: 70,
        label: "Jogar online",
        fontSize: 33,
        onClick: () => this.start(true),
      });
      const xs = rowX(CX, 260, 2);
      this.addButton({
        x: xs[0],
        y: 570,
        width: 230,
        height: 50,
        label: "Treinar offline",
        fontSize: 21,
        fill: PALETTE.warn,
        onClick: () => this.start(false),
      });
      this.addButton({
        x: xs[1],
        y: 570,
        width: 230,
        height: 50,
        label: "Alterar",
        fontSize: 21,
        fill: PALETTE.textSoft,
        onClick: () => {
          this.step = "subject";
          this.renderWizard();
        },
      });
    } else {
      this.addButton({
        x: CX,
        y: 474,
        width: 390,
        height: 70,
        label: "Jogar",
        fontSize: 34,
        onClick: () => this.start(false),
      });
      this.addButton({
        x: CX,
        y: 570,
        width: 230,
        height: 50,
        label: "Alterar",
        fontSize: 21,
        fill: PALETTE.textSoft,
        onClick: () => {
          this.step = "subject";
          this.renderWizard();
        },
      });
    }
  }

  private selectAge(age: number): void {
    this.age = age;
    try {
      localStorage.setItem(AGE_KEY, String(age));
    } catch {
      // ignore storage failures
    }
    this.step = "subject";
    this.renderWizard();
  }

  private selectMode(mode: LearningMode): void {
    this.mode = mode;
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore storage failures
    }
    this.step = "ready";
    this.renderWizard();
  }

  private selectedChallengeKind(): ChallengeKind {
    if (this.mode === "english") return "english";
    if (this.mode === "portuguese") return "letters";
    return "math";
  }

  private ageLabel(): string {
    return this.age >= 12 ? "12+ anos" : `${this.age} anos`;
  }

  private subjectLabel(): string {
    return MODES.find((mode) => mode.id === this.mode)?.label ?? "Matemática";
  }

  private difficultyLine(): string {
    const level = ageToLevel(this.age);
    if (this.mode === "english") {
      if (level === "comecando") return "Inglês: primeiras palavras";
      if (level === "praticando") return "Inglês: escola, casa e cores";
      return "Inglês: cidade, trabalho e viagem";
    }
    if (this.mode === "portuguese") {
      if (level === "comecando") return "Português: vogais e sons iniciais";
      if (level === "praticando") return "Português: letras comuns";
      return "Português: letras menos óbvias";
    }
    const meta = LEVELS.find((l) => l.id === level);
    return `Matemática: ${meta?.label ?? level}`;
  }

  private bestLine(): string {
    const best = LocalProgress.getBest(ageToLevel(this.age), this.selectedChallengeKind());
    return best && best.length > 0 ? `Maior cobrinha: ${best.length}` : "Sem recorde ainda";
  }

  private loadName(): string {
    try {
      return localStorage.getItem(NAME_KEY) || "Voce";
    } catch {
      return "Voce";
    }
  }

  private loadAge(): number {
    try {
      const v = parseInt(localStorage.getItem(AGE_KEY) || "", 10);
      return AGE_OPTIONS.some((option) => option.age === v) ? v : DEFAULT_AGE;
    } catch {
      return DEFAULT_AGE;
    }
  }

  private loadMode(): LearningMode {
    try {
      const v = localStorage.getItem(MODE_KEY);
      if (v === "english") return "english";
      if (v === "portuguese" || v === "letters") return "portuguese";
      return "math";
    } catch {
      return "math";
    }
  }

  private editName(): void {
    const next = window.prompt("Nome na arena:", this.playerName);
    if (next === null) return;
    this.playerName = next.trim().slice(0, 16) || "Voce";
    try {
      localStorage.setItem(NAME_KEY, this.playerName);
    } catch {
      // ignore storage failures
    }
    this.renderWizard();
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
