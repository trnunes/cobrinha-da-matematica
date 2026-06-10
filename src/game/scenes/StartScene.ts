/**
 * StartScene — title, level select, collision settings (for A/B testing), and the
 * local best length for the selected level. Big touch-friendly "Começar".
 */
import Phaser from "phaser";
import type { CollisionConfig, LevelId, WallMode } from "../../core/WorldState";
import {
  DEFAULT_COLLISION,
  LEVELS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  NECK_GRACE_SEGMENTS,
  PALETTE,
  TEXTURE,
} from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton, type Button } from "../ui/ButtonFactory";
import { CX, installDesignFit, rowX } from "../ui/Layout";
import { LocalProgress } from "../systems/LocalProgress";
import { SCENE_KEYS, type GameStartData } from "../types";

export class StartScene extends Phaser.Scene {
  private selected: LevelId = "comecando";
  private wallMode: WallMode = DEFAULT_COLLISION.wallMode;
  private selfCollision = DEFAULT_COLLISION.selfCollision;

  private levelButtons: Map<LevelId, Button> = new Map();
  private wallButton?: Button;
  private bodyButton?: Button;
  private bestText?: Phaser.GameObjects.Text;
  private starImages: Phaser.GameObjects.Image[] = [];

  constructor() {
    super(SCENE_KEYS.Start);
  }

  create(): void {
    installDesignFit(this);
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 64, "Cobrinha da Matemática", 52, PALETTE.snakeEdge, {
      stroke: "#ffffff",
      strokeThickness: 6,
    });
    addText(this, CX, 110, "Cresça comendo as bolhas — acerte as contas para crescer mais rápido!", 22, PALETTE.textSoft);
    addText(this, CX, 148, "Setas/WASD ou arraste para guiar. De vez em quando aparece um desafio de matemática!", 18, PALETTE.textSoft);

    addText(this, CX, 188, "Escolha o nível:", 22, PALETTE.textDark);
    const xs = rowX(CX, 296, LEVELS.length);
    LEVELS.forEach((meta, i) => {
      const btn = createButton(this, {
        x: xs[i],
        y: 234,
        width: 240,
        height: 72,
        label: meta.label,
        fontSize: 28,
        onClick: () => this.selectLevel(meta.id),
        selected: meta.id === this.selected,
      });
      this.levelButtons.set(meta.id, btn);
      addText(this, xs[i], 286, meta.desc, 18, PALETTE.textSoft);
    });

    addText(this, CX, 330, "Colisão (para testar):", 20, PALETTE.textDark);
    const toggleXs = rowX(CX, 330, 2);
    this.wallButton = createButton(this, {
      x: toggleXs[0],
      y: 374,
      width: 300,
      height: 58,
      label: "",
      fontSize: 22,
      onClick: () => this.toggleWalls(),
    });
    this.bodyButton = createButton(this, {
      x: toggleXs[1],
      y: 374,
      width: 300,
      height: 58,
      label: "",
      fontSize: 22,
      onClick: () => this.toggleBody(),
    });
    this.refreshToggles();

    this.bestText = addText(this, CX, 436, "", 24, PALETTE.textDark);

    createButton(this, {
      x: CX,
      y: 520,
      width: 320,
      height: 74,
      label: "Começar  ▶",
      fontSize: 34,
      onClick: () => this.start(),
    });

    addText(this, CX, 602, "Sem tempo • cresça o quanto quiser • aprender brincando", 15, PALETTE.textSoft);

    this.refreshBest();
  }

  private selectLevel(level: LevelId): void {
    this.selected = level;
    for (const [id, btn] of this.levelButtons) btn.setSelected(id === level);
    this.refreshBest();
  }

  private toggleWalls(): void {
    this.wallMode = this.wallMode === "deadly" ? "soft" : "deadly";
    this.refreshToggles();
  }

  private toggleBody(): void {
    this.selfCollision = !this.selfCollision;
    this.refreshToggles();
  }

  private refreshToggles(): void {
    this.wallButton?.setLabel(this.wallMode === "deadly" ? "Paredes: Mortais" : "Paredes: Suaves");
    this.bodyButton?.setLabel(this.selfCollision ? "Corpo: Bate" : "Corpo: Não bate");
  }

  private refreshBest(): void {
    for (const s of this.starImages) s.destroy();
    this.starImages = [];

    const best = LocalProgress.getBest(this.selected);
    if (!best || best.length <= 0) {
      this.bestText?.setText("Ainda sem recorde — bora crescer!");
      return;
    }
    this.bestText?.setText(`Maior cobrinha: ${best.length}`);

    const gap = 44;
    const startX = CX - gap;
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(startX + i * gap, 474, TEXTURE.star)
        .setDisplaySize(34, 34)
        .setAlpha(i < best.stars ? 1 : 0.25);
      this.starImages.push(star);
    }
  }

  private start(): void {
    const collision: CollisionConfig = {
      wallMode: this.wallMode,
      selfCollision: this.selfCollision,
      neckGraceSegments: NECK_GRACE_SEGMENTS,
    };
    const data: GameStartData = { level: this.selected, collision };
    this.scene.start(SCENE_KEYS.Game, data);
  }
}
