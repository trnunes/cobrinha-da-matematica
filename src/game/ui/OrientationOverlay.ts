/**
 * OrientationOverlay — the portrait hint (Prompt G): "Vire o celular para jogar
 * melhor" with a "Jogar assim mesmo" override. Covers the screen and blocks
 * input beneath while shown.
 */
import Phaser from "phaser";
import { DEPTH, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE } from "../constants";
import { addText } from "./TextStyles";
import { createButton } from "./ButtonFactory";
import { CX, CY } from "./Layout";

export class OrientationOverlay {
  private container: Phaser.GameObjects.Container;
  private visible = false;

  constructor(scene: Phaser.Scene, onPlayAnyway: () => void) {
    const backdrop = scene.add
      .rectangle(CX, CY, LOGICAL_WIDTH, LOGICAL_HEIGHT, PALETTE.bgTop, 0.97)
      .setInteractive();
    const icon = addText(scene, CX, CY - 130, "📱  ⟳", 76, PALETTE.textDark);
    const title = addText(scene, CX, CY - 24, "Vire o celular\npara jogar melhor", 44, PALETTE.textDark, {
      align: "center",
    });
    const sub = addText(scene, CX, CY + 72, "Deite o aparelho na horizontal 😉", 26, PALETTE.textSoft);
    const button = createButton(scene, {
      x: CX,
      y: CY + 156,
      width: 320,
      height: 66,
      label: "Jogar assim mesmo",
      fontSize: 26,
      onClick: onPlayAnyway,
    });

    this.container = scene.add
      .container(0, 0, [backdrop, icon, title, sub, button.container])
      .setDepth(DEPTH.overlay)
      .setScrollFactor(0)
      .setVisible(false);
  }

  isVisible(): boolean {
    return this.visible;
  }

  show(): void {
    this.visible = true;
    this.container.setVisible(true);
  }

  hide(): void {
    this.visible = false;
    this.container.setVisible(false);
  }

  destroy(): void {
    this.container.destroy();
  }
}
