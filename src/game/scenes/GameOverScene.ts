/**
 * GameOverScene — "Fim da rodada!" results (§5, §10). Stars, score, accuracy,
 * acertos/tentativas, best streak, level, "Novo recorde!" when applicable, and
 * the two replay buttons. Encouraging tone, never harsh.
 */
import Phaser from "phaser";
import { LEVELS, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE, TEXTURE } from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton } from "../ui/ButtonFactory";
import { CX, rowX } from "../ui/Layout";
import { SCENE_KEYS, type GameOverData, type GameStartData } from "../types";

const PRAISE = ["Muito bem!", "Boa rodada!", "Mandou bem!", "Que legal!"];

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.GameOver);
  }

  create(data: GameOverData): void {
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 78, "Fim da rodada!", 54, PALETTE.textDark);
    const praise = data.correct > 0 ? PRAISE[data.stars] ?? PRAISE[0] : "Quase lá — tente de novo!";
    addText(this, CX, 126, praise, 26, PALETTE.primaryDark);

    // Stars
    const gap = 92;
    const startX = CX - gap;
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(startX + i * gap, 206, TEXTURE.star)
        .setDisplaySize(76, 76)
        .setAlpha(i < data.stars ? 1 : 0.22)
        .setScale(0);
      this.tweens.add({
        targets: star,
        scale: i < data.stars ? 1.05 : 0.85,
        ease: "Back.out",
        duration: 320,
        delay: 200 + i * 160,
      });
    }

    if (data.isNewRecord) {
      const rec = addText(this, CX, 270, "✨ Novo recorde! ✨", 30, PALETTE.warn);
      this.tweens.add({
        targets: rec,
        scale: 1.12,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: "Sine.inOut",
      });
    }

    addText(this, CX, 318, `Pontos: ${data.score}`, 46, PALETTE.textDark);

    const levelLabel = LEVELS.find((l) => l.id === data.level)?.label ?? data.level;
    const accuracyPct = Math.round(data.accuracy * 100);
    const lines = [
      `Acertos: ${data.correct} de ${data.attempts}`,
      `Precisão: ${accuracyPct}%`,
      `Melhor sequência: ${data.bestStreak}`,
      `Nível: ${levelLabel}`,
    ];
    lines.forEach((line, i) => addText(this, CX, 376 + i * 38, line, 24, PALETTE.textSoft));

    const xs = rowX(CX, 340, 2);
    createButton(this, {
      x: xs[0],
      y: 580,
      width: 300,
      height: 74,
      label: "Jogar de novo",
      fontSize: 30,
      onClick: () => {
        const start: GameStartData = { level: data.level };
        this.scene.start(SCENE_KEYS.Game, start);
      },
    });
    createButton(this, {
      x: xs[1],
      y: 580,
      width: 300,
      height: 74,
      label: "Voltar ao início",
      fontSize: 30,
      fill: PALETTE.textSoft,
      onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
  }
}
