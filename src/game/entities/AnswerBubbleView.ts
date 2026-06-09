/**
 * AnswerBubbleView — one answer bubble slot (image + big number Text).
 * Bubbles are static once spawned, so there's nothing to interpolate; when the
 * underlying bubble id changes (a new question) it pops in with a tween.
 */
import Phaser from "phaser";
import type { AnswerOrb } from "../../core/WorldState";
import { css, DEPTH, PALETTE, TEXTURE } from "../constants";
import { addText } from "../ui/TextStyles";

export class AnswerBubbleView {
  private container: Phaser.GameObjects.Container;
  private image: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private currentId = -1;

  constructor(private scene: Phaser.Scene) {
    this.image = scene.add.image(0, 0, TEXTURE.bubble[0]);
    this.label = addText(scene, 0, 0, "", 40, PALETTE.number);
    this.container = scene.add.container(0, 0, [this.image, this.label]).setDepth(DEPTH.answer);
    this.container.setVisible(false);
  }

  update(bubble: AnswerOrb | undefined): void {
    if (!bubble) {
      this.container.setVisible(false);
      this.currentId = -1;
      return;
    }

    this.container.setVisible(true);
    this.container.setPosition(bubble.x, bubble.y);

    if (bubble.id !== this.currentId) {
      this.currentId = bubble.id;
      const diameter = bubble.radius * 2;
      this.image.setTexture(TEXTURE.bubble[bubble.colorIndex % TEXTURE.bubble.length]);
      this.image.setDisplaySize(diameter, diameter);
      this.label.setText(String(bubble.value));
      this.label.setColor(css(PALETTE.number));
      this.label.setFontSize(Math.round(bubble.radius * 0.92));

      this.scene.tweens.killTweensOf(this.container);
      this.container.setScale(0.2);
      this.scene.tweens.add({
        targets: this.container,
        scale: 1,
        duration: 220,
        ease: "Back.out",
      });
    }
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy();
  }
}
