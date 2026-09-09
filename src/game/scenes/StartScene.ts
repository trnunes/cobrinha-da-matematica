/**
 * StartScene — short onboarding wizard: age, subject, play.
 */
import Phaser from "phaser";
import type { ChallengeKind, CollisionConfig, LevelId, SnakeSkinId } from "../../core/WorldState";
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
import {
  ONBOARDING_COMPLETE_KEY,
  PLAY_MODE_KEY,
  onboardingEntryStep,
  parsePlayPreference,
  preferredPlayMode,
  type PlayPreference,
} from "../systems/OnboardingProfile";
import { SCENE_KEYS, type GameStartData } from "../types";
import { SNAKE_SKINS, isSnakeSkinId } from "../skins";

const NAME_KEY = "cobrinha-player-name";
const AGE_KEY = "cobrinha-player-age";
const MODE_KEY = "cobrinha-player-mode";
const SKIN_KEY = "cobrinha-player-skin";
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
  private playerName = "Você";
  private skinId: SnakeSkinId = "classic";
  private returningPlayer = false;
  private lastPlayMode: PlayPreference | null = null;

  private wizardObjects: Phaser.GameObjects.GameObject[] = [];
  private wizardButtons: Button[] = [];
  private ageButtons: Array<{ age: number; button: Button }> = [];
  private subjectButtons: Array<{ mode: LearningMode; button: Button }> = [];
  private skinButtons: Array<{ skinId: SnakeSkinId; button: Button }> = [];
  private ageDifficultyText: Phaser.GameObjects.Text | null = null;
  private subjectDifficultyText: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(SCENE_KEYS.Start);
  }

  create(): void {
    // Keep the complete wizard visible in portrait. The larger button faces
    // and forgiving hit areas below preserve comfortable touch targets after
    // this camera fit is applied.
    installDesignFit(this, { portraitMinVisibleWidth: 700 });
    this.playerName = this.loadName();
    this.age = this.loadAge();
    this.mode = this.loadMode();
    this.skinId = this.loadSkin();
    this.returningPlayer = this.loadOnboardingComplete();
    this.lastPlayMode = this.loadPlayMode();
    this.step = this.returningPlayer ? "ready" : "age";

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
    this.ageButtons = [];
    this.subjectButtons = [];
    this.skinButtons = [];
    this.ageDifficultyText = null;
    this.subjectDifficultyText = null;
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.wizardObjects.push(obj);
    return obj;
  }

  private addButton(opts: Parameters<typeof createButton>[1]): Button {
    const button = createButton(this, { hitPadding: 10, ...opts });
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

    const startY = 310;
    for (let row = 0; row < 3; row++) {
      const xs = rowX(CX, 180, 3);
      for (let col = 0; col < 3; col++) {
        const option = AGE_OPTIONS[row * 3 + col];
        const button = this.addButton({
          x: xs[col],
          y: startY + row * 88,
          width: 132,
          height: 64,
          label: option.label,
          fontSize: 28,
          selected: option.age === this.age,
          onClick: () => this.selectAge(option.age),
        });
        this.ageButtons.push({ age: option.age, button });
      }
    }

    this.ageDifficultyText = this.track(addText(this, CX, 624, this.difficultyLine(), 18, PALETTE.primaryDark));
    this.addButton({
      x: CX,
      y: 572,
      width: 300,
      height: 60,
      label: "Continuar",
      fontSize: 25,
      onClick: () => this.continueFromAge(),
    });
  }

  private renderSubjectStep(): void {
    this.track(addText(this, CX, 208, `${this.ageLabel()} - escolher matéria`, 31, PALETTE.textDark));
    this.subjectDifficultyText = this.track(addText(this, CX, 248, this.difficultyLine(), 19, PALETTE.primaryDark));

    const portrait = this.scale.height > this.scale.width;
    const xs = portrait ? MODES.map(() => CX) : rowX(CX, 280, MODES.length);
    const ys = portrait ? [320, 404, 488] : MODES.map(() => 352);
    MODES.forEach((mode, i) => {
      const button = this.addButton({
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
      this.subjectButtons.push({ mode: mode.id, button });
    });

    const actionXs = rowX(CX, 230, 2);
    const actionY = portrait ? 575 : 510;
    this.addButton({
      x: actionXs[0],
      y: actionY,
      width: 210,
      height: 54,
      label: "Voltar",
      fontSize: 21,
      fill: PALETTE.textSoft,
      onClick: () => {
        this.step = "age";
        this.renderWizard();
      },
    });
    this.addButton({
      x: actionXs[1],
      y: actionY,
      width: 210,
      height: 54,
      label: "Continuar",
      fontSize: 21,
      onClick: () => this.continueFromSubject(),
    });
  }

  private renderReadyStep(): void {
    const heading = this.returningPlayer ? "Sua cobrinha está te esperando!" : "Personalize sua cobrinha";
    this.track(addText(this, CX, 190, heading, this.returningPlayer ? 31 : 34, PALETTE.textDark));
    this.track(addText(this, CX, 225, `${this.ageLabel()} - ${this.subjectLabel()}`, 23, PALETTE.primaryDark));
    this.track(addText(this, CX, 253, this.difficultyLine(), 17, PALETTE.textSoft));
    this.track(addText(this, CX, 280, this.bestLine(), 17, PALETTE.textDark));
    this.track(addText(this, CX, 307, "Escolha sua cobrinha", 20, PALETTE.textDark));

    const portrait = this.scale.height > this.scale.width;
    const compactSkinRow = !portrait && SNAKE_SKINS.length > 4;
    const skinButtonWidth = portrait ? 190 : compactSkinRow ? 172 : 200;
    const portraitSkinXs = [...rowX(CX, 210, 3), ...rowX(CX, 210, 2)];
    const skinXs = portrait ? portraitSkinXs : rowX(CX, compactSkinRow ? 182 : 210, SNAKE_SKINS.length);
    SNAKE_SKINS.forEach((skin, index) => {
      const button = this.addButton({
        x: skinXs[index],
        y: portrait && index >= 3 ? 415 : 350,
        width: skinButtonWidth,
        height: portrait ? 58 : 70,
        label: skin.label,
        labelX: portrait ? 46 : compactSkinRow ? 48 : 30,
        fontSize: portrait ? 14 : compactSkinRow ? 13 : 18,
        fill: skin.fill,
        hitPadding: 4,
        selected: skin.id === this.skinId,
        onClick: () => this.selectSkin(skin.id),
      });

      const previewParts: Phaser.GameObjects.Image[] = [];
      if (skin.accessoryTexture) {
        previewParts.push(
          this.add.image(-46, 0, skin.accessoryTexture).setDisplaySize(76, 76),
        );
      }
      const previewStartX = compactSkinRow ? -64 : -70;
      const previewGap = compactSkinRow ? 16 : 17;
      skin.previewBodyTextures.forEach((texture, bodyIndex) => {
        const tailScale = bodyIndex === 0 && texture === skin.tailTexture ? skin.tailScale : 1;
        const size = (compactSkinRow ? 27 : 28) * Math.min(1.15, tailScale);
        previewParts.push(
          this.add.image(previewStartX + bodyIndex * previewGap, 0, texture).setDisplaySize(size, size),
        );
      });
      const previewHeadX = previewStartX + skin.previewBodyTextures.length * previewGap;
      previewParts.push(
        this.add
          .image(previewHeadX, 0, skin.headTexture)
          .setDisplaySize(36 * skin.headScale, 36 * skin.headScale),
      );
      if (skin.tintWithPlayerColor) {
        for (const part of previewParts) part.setTint(PALETTE.snake);
      }
      if (skin.faceTexture) {
        previewParts.push(
          this.add
            .image(previewHeadX, 0, skin.faceTexture)
            .setDisplaySize(36 * skin.headScale, 36 * skin.headScale),
        );
      }
      button.container.add(previewParts);
      this.skinButtons.push({ skinId: skin.id, button });
    });

    this.addButton({
      x: CX,
      y: portrait ? 476 : 430,
      width: 380,
      height: 54,
      label: this.nameButtonLabel(),
      fontSize: 21,
      fill: PALETTE.textSoft,
      onClick: () => this.editName(),
    });

    const onlineAvailable = import.meta.env.DEV || !!import.meta.env.VITE_PARTYKIT_HOST;
    if (onlineAvailable) {
      const primaryMode = preferredPlayMode(this.lastPlayMode, true);
      const primaryOnline = primaryMode === "online";
      this.addButton({
        x: CX,
        y: portrait ? 542 : 514,
        width: 390,
        height: 62,
        label: this.primaryPlayLabel(primaryMode),
        fontSize: this.returningPlayer ? 28 : 33,
        onClick: () => this.start(primaryOnline),
      });
      const xs = rowX(CX, 260, 2);
      this.addButton({
        x: xs[0],
        y: portrait ? 608 : 596,
        width: 230,
        height: 50,
        label: primaryOnline ? "Treinar offline" : "Jogar online",
        fontSize: 20,
        fill: PALETTE.warn,
        onClick: () => this.start(!primaryOnline),
      });
      this.addButton({
        x: xs[1],
        y: portrait ? 608 : 596,
        width: 230,
        height: 50,
        label: "Mudar perfil",
        fontSize: 20,
        fill: PALETTE.textSoft,
        onClick: () => {
          this.step = "age";
          this.renderWizard();
        },
      });
    } else {
      this.addButton({
        x: CX,
        y: portrait ? 542 : 514,
        width: 390,
        height: 62,
        label: this.returningPlayer ? "Jogar de novo" : "Jogar",
        fontSize: this.returningPlayer ? 30 : 34,
        onClick: () => this.start(false),
      });
      this.addButton({
        x: CX,
        y: portrait ? 608 : 596,
        width: 230,
        height: 50,
        label: "Mudar perfil",
        fontSize: 20,
        fill: PALETTE.textSoft,
        onClick: () => {
          this.step = "age";
          this.renderWizard();
        },
      });
    }
  }

  private selectAge(age: number): void {
    this.age = age;
    for (const option of this.ageButtons) option.button.setSelected(option.age === age);
    this.ageDifficultyText?.setText(this.difficultyLine());
    try {
      localStorage.setItem(AGE_KEY, String(age));
    } catch {
      // ignore storage failures
    }
  }

  private selectMode(mode: LearningMode): void {
    this.mode = mode;
    for (const option of this.subjectButtons) option.button.setSelected(option.mode === mode);
    this.subjectDifficultyText?.setText(this.difficultyLine());
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore storage failures
    }
  }

  private selectSkin(skinId: SnakeSkinId): void {
    this.skinId = skinId;
    for (const option of this.skinButtons) option.button.setSelected(option.skinId === skinId);
    try {
      localStorage.setItem(SKIN_KEY, skinId);
    } catch {
      // ignore storage failures
    }
  }

  private continueFromAge(): void {
    this.step = "subject";
    this.renderWizard();
  }

  private continueFromSubject(): void {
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
      const stored = localStorage.getItem(NAME_KEY);
      return stored && stored !== "Voce" ? stored : "Você";
    } catch {
      return "Você";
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

  private loadSkin(): SnakeSkinId {
    try {
      const value = localStorage.getItem(SKIN_KEY);
      return isSnakeSkinId(value) ? value : "classic";
    } catch {
      return "classic";
    }
  }

  private loadOnboardingComplete(): boolean {
    try {
      return onboardingEntryStep(localStorage.getItem(ONBOARDING_COMPLETE_KEY)) === "ready";
    } catch {
      return false;
    }
  }

  private loadPlayMode(): PlayPreference | null {
    try {
      return parsePlayPreference(localStorage.getItem(PLAY_MODE_KEY));
    } catch {
      return null;
    }
  }

  private nameButtonLabel(): string {
    return this.playerName === "Você"
      ? "Escolher nome (opcional)"
      : `Nome: ${this.playerName}  ✎`;
  }

  private primaryPlayLabel(mode: PlayPreference): string {
    if (!this.returningPlayer) return mode === "online" ? "Jogar online" : "Treinar offline";
    return mode === "online" ? "Jogar online de novo" : "Treinar de novo";
  }

  private editName(): void {
    const next = window.prompt("Nome na arena (opcional):", this.playerName === "Você" ? "" : this.playerName);
    if (next === null) return;
    this.playerName = next.trim().slice(0, 16) || "Você";
    try {
      localStorage.setItem(NAME_KEY, this.playerName);
    } catch {
      // ignore storage failures
    }
    this.renderWizard();
  }

  private start(online: boolean): void {
    try {
      localStorage.setItem(ONBOARDING_COMPLETE_KEY, "1");
      localStorage.setItem(PLAY_MODE_KEY, online ? "online" : "offline");
    } catch {
      // Persistence is an enhancement; blocked storage must never block play.
    }
    const collision: CollisionConfig = DEFAULT_COLLISION;
    const data: GameStartData = {
      level: ageToLevel(this.age),
      collision,
      online,
      name: this.playerName,
      skinId: this.skinId,
      challengeKind: this.selectedChallengeKind(),
    };
    this.scene.start(SCENE_KEYS.Game, data);
  }
}
