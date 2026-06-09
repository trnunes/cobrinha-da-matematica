/**
 * FloatingText — pooled "+10" / "Muito bem!" / "Quase!" labels that drift up and
 * fade. Pooled so we never allocate per event (low-end budget, §12).
 */
import Phaser from "phaser";
import { css, DEPTH, PALETTE } from "../constants";
import { addText } from "../ui/TextStyles";

export class FloatingTextPool {
  private pool: Phaser.GameObjects.Text[] = [];

  constructor(private scene: Phaser.Scene) {}

  spawn(x: number, y: number, text: string, color: number, size = 34): void {
    const t = this.acquire();
    t.setText(text);
    t.setColor(css(color));
    t.setFontSize(size);
    t.setPosition(x, y);
    t.setAlpha(1);
    t.setScale(0.6);
    t.setVisible(true);
    t.setActive(true);

    this.scene.tweens.add({
      targets: t,
      y: y - 72,
      scale: 1,
      duration: 250,
      ease: "Back.out",
      onComplete: () => {
        this.scene.tweens.add({
          targets: t,
          alpha: 0,
          duration: 550,
          delay: 120,
          onComplete: () => {
            t.setVisible(false);
            t.setActive(false);
          },
        });
      },
    });
  }

  private acquire(): Phaser.GameObjects.Text {
    const free = this.pool.find((t) => !t.active);
    if (free) {
      this.scene.tweens.killTweensOf(free);
      return free;
    }
    const t = addText(this.scene, 0, 0, "", 34, PALETTE.textDark).setDepth(DEPTH.floatingText);
    t.setActive(false).setVisible(false);
    this.pool.push(t);
    return t;
  }

  destroy(): void {
    for (const t of this.pool) {
      this.scene.tweens.killTweensOf(t);
      t.destroy();
    }
    this.pool = [];
  }
}
