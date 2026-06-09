/**
 * StartScene — title, subtitle, instructions, level select, and the local best
 * for the selected level (§10 Start screen). Big touch-friendly "Começar".
 */
import Phaser from "phaser";
import type { LevelId } from "../../core/WorldState";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE, LEVELS, TEXTURE } from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton, type Button } from "../ui/ButtonFactory";
import { CX, rowX } from "../ui/Layout";
import { LocalProgress } from "../systems/LocalProgress";
import { SCENE_KEYS, type GameStartData } from "../types";

export class StartScene extends Phaser.Scene {
  private selected: LevelId = "comecando";
  private levelButtons: Map<LevelId, Button> = new Map();
  private bestText?: Phaser.GameObjects.Text;
  private starImages: Phaser.GameObjects.Image[] = [];

  constructor() {
    super(SCENE_KEYS.Start);
  }

  create(): void {
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 84, "Cobrinha da Matemática", 56, PALETTE.snakeEdge, {
      stroke: "#ffffff",
      strokeThickness: 6,
    });
    addText(this, CX, 142, "Cresça escolhendo a resposta certa!", 26, PALETTE.textSoft);
    addText(
      this,
      CX,
      188,
      "Leve a cobrinha até a bolha com a resposta certa. Use as setas/WASD ou arraste.",
      19,
      PALETTE.textSoft,
    );

    addText(this, CX, 240, "Escolha o nível:", 24, PALETTE.textDark);

    const xs = rowX(CX, 296, LEVELS.length);
    LEVELS.forEach((meta, i) => {
      const btn = createButton(this, {
        x: xs[i],
        y: 312,
        width: 250,
        height: 84,
        label: meta.label,
        fontSize: 30,
        onClick: () => this.selectLevel(meta.id),
        selected: meta.id === this.selected,
      });
      this.levelButtons.set(meta.id, btn);
      addText(this, xs[i], 372, meta.desc, 19, PALETTE.textSoft);
    });

    this.bestText = addText(this, CX, 446, "", 26, PALETTE.textDark);

    createButton(this, {
      x: CX,
      y: 552,
      width: 320,
      height: 78,
      label: "Começar  ▶",
      fontSize: 36,
      onClick: () => this.start(),
    });

    addText(this, CX, 616, "Rodadas de 60 segundos • Aprender brincando", 16, PALETTE.textSoft);

    this.refreshBest();
  }

  private selectLevel(level: LevelId): void {
    this.selected = level;
    for (const [id, btn] of this.levelButtons) btn.setSelected(id === level);
    this.refreshBest();
  }

  private refreshBest(): void {
    for (const s of this.starImages) s.destroy();
    this.starImages = [];

    const best = LocalProgress.getBest(this.selected);
    if (!best || best.score <= 0) {
      this.bestText?.setText("Ainda sem recorde — bora marcar o seu!");
      return;
    }
    this.bestText?.setText(`Melhor pontuação: ${best.score}`);

    const gap = 44;
    const startX = CX - gap;
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(startX + i * gap, 488, TEXTURE.star)
        .setDisplaySize(38, 38)
        .setAlpha(i < best.stars ? 1 : 0.25);
      this.starImages.push(star);
    }
  }

  private start(): void {
    const data: GameStartData = { level: this.selected };
    this.scene.start(SCENE_KEYS.Game, data);
  }
}
