/**
 * InputSystem — turns keyboard + pointer input into steer commands (§5).
 * Desktop: arrows / WASD. Touch + mouse: drag anywhere in the arena to steer
 * toward the pointer. Fully playable without a keyboard.
 *
 * It returns commands; the GameScene forwards them to the Transport. The system
 * never touches WorldState directly.
 */
import Phaser from "phaser";
import type { SteerCommand } from "../../core/commands";
import { HUD_HEIGHT } from "../constants";

export interface TouchIndicator {
  active: boolean;
  x: number;
  y: number;
  angle: number;
}

export class InputSystem {
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<"up" | "down" | "left" | "right", Phaser.Input.Keyboard.Key>;

  private dragging = false;
  private pointerX = 0;
  private pointerY = 0;
  private lastAngle = -Math.PI / 2;

  constructor(private scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.wasd = kb.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        right: Phaser.Input.Keyboard.KeyCodes.D,
      }) as Record<"up" | "down" | "left" | "right", Phaser.Input.Keyboard.Key>;
    }

    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    // Ignore drags that start in the HUD band (so tapping pause doesn't steer).
    if (pointer.worldY < HUD_HEIGHT) return;
    this.dragging = true;
    this.pointerX = pointer.worldX;
    this.pointerY = pointer.worldY;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.pointerX = pointer.worldX;
    this.pointerY = pointer.worldY;
  }

  private onPointerUp(): void {
    this.dragging = false;
  }

  /** Compute the steer command for this frame, or null to keep the heading. */
  update(headX: number, headY: number): SteerCommand | null {
    if (this.dragging) {
      const dx = this.pointerX - headX;
      const dy = this.pointerY - headY;
      if (dx * dx + dy * dy > 16) {
        this.lastAngle = Math.atan2(dy, dx);
        return { type: "steer", angle: this.lastAngle };
      }
    }

    let kx = 0;
    let ky = 0;
    if (this.isDown("left")) kx -= 1;
    if (this.isDown("right")) kx += 1;
    if (this.isDown("up")) ky -= 1;
    if (this.isDown("down")) ky += 1;
    if (kx !== 0 || ky !== 0) {
      this.lastAngle = Math.atan2(ky, kx);
      return { type: "steer", angle: this.lastAngle };
    }

    return null;
  }

  private isDown(dir: "up" | "down" | "left" | "right"): boolean {
    const c = this.cursors?.[dir]?.isDown ?? false;
    const w = this.wasd?.[dir]?.isDown ?? false;
    return c || w;
  }

  getIndicator(): TouchIndicator {
    return { active: this.dragging, x: this.pointerX, y: this.pointerY, angle: this.lastAngle };
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
  }
}
