/**
 * GameOverScene — "Fim da rodada!" results (slither redesign). Headline is how
 * long the snake grew; gentle wording for the crash (never "Game Over"); stars
 * from math accuracy; replay keeps the same level + collision settings.
 */
import Phaser from "phaser";
import type { DeathReason } from "../../core/WorldState";
import { LEVELS, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE, TEXTURE } from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton } from "../ui/ButtonFactory";
import { CX, installDesignFit, rowX } from "../ui/Layout";
import { SCENE_KEYS, type GameOverData, type GameStartData } from "../types";

function reasonMessage(reason: DeathReason | null, correct: number): string {
  switch (reason) {
    case "wall":
      return "Você bateu na parede!";
    case "self":
      return "A cobrinha se enrolou!";
    case "snake":
      return "Voc\u00ea encostou em outra cobra!";
    case "shot":
      return "Você foi atingido por um tiro!";
    case "quit":
      return "A rodada foi encerrada.";
    default:
      return correct > 0 ? "Boa rodada!" : "Bora tentar de novo!";
  }
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.GameOver);
  }

  create(data: GameOverData): void {
    installDesignFit(this);
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 70, "Fim da rodada!", 52, PALETTE.textDark);
    addText(this, CX, 118, reasonMessage(data.reason, data.correct), 26, PALETTE.primaryDark);

    // Stars (from math accuracy)
    const gap = 90;
    const startX = CX - gap;
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(startX + i * gap, 196, TEXTURE.star)
        .setDisplaySize(72, 72)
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
      const rec = addText(this, CX, 262, "✨ Novo recorde! ✨", 30, PALETTE.warn);
      this.tweens.add({
        targets: rec,
        scale: 1.12,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: "Sine.inOut",
      });
    }

    addText(this, CX, 312, `Maior cobrinha: ${data.length}`, 44, PALETTE.textDark);

    const levelLabel = LEVELS.find((l) => l.id === data.level)?.label ?? data.level;
    const accuracyPct = Math.round(data.accuracy * 100);
    const lines = [
      `Pontos: ${data.score}  ·  Cobras comidas: ${data.kills}`,
      `Acertos: ${data.correct} de ${data.attempts}  ·  Precisão: ${accuracyPct}%`,
      `Melhor sequência: ${data.bestStreak}  ·  Nível: ${levelLabel}`,
    ];
    lines.forEach((line, i) => addText(this, CX, 368 + i * 36, line, 23, PALETTE.textSoft));

    const xs = rowX(CX, 340, 2);
    createButton(this, {
      x: xs[0],
      y: 560,
      width: 300,
      height: 74,
      label: "Jogar de novo",
      fontSize: 30,
      onClick: () => {
        const start: GameStartData = {
          level: data.level,
          collision: data.collision,
          online: data.online,
          name: data.name,
          skinId: data.skinId,
          challengeKind: data.challengeKind,
        };
        this.scene.start(SCENE_KEYS.Game, start);
      },
    });
    createButton(this, {
      x: xs[1],
      y: 560,
      width: 300,
      height: 74,
      label: "Voltar ao início",
      fontSize: 30,
      fill: PALETTE.textSoft,
      onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
  }
}
