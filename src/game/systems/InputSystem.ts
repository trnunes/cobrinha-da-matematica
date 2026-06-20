/**
 * InputSystem — turns keyboard + pointer input into steer commands (§5).
 * Desktop: arrows / WASD. Touch + mouse: drag anywhere in the arena to steer
 * toward the pointer. Fully playable without a keyboard.
 *
 * Steering uses *world* coordinates (camera-aware via pointer.worldX/Y); the
 * HUD-tap guard and the touch-ring use *screen* coordinates.
 */
import Phaser from "phaser";
import type { SteerCommand } from "../../core/commands";
import { HUD_HEIGHT } from "../constants";

export interface TouchIndicator {
  active: boolean;
  screenX: number;
  screenY: number;
  angle: number;
}

export class InputSystem {
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<"up" | "down" | "left" | "right", Phaser.Input.Keyboard.Key>;

  private dragging = false;
  /** Which touch/mouse pointer currently owns steering (multitouch-safe). */
  private pointerId: number | null = null;
  private worldX = 0;
  private worldY = 0;
  private screenX = 0;
  private screenY = 0;
  private lastAngle = -Math.PI / 2;
  /** Screen rect (e.g. the FIRE button) where a press must NOT start a steer. */
  private exclusion: Phaser.Geom.Rectangle | null = null;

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
    // Ignore drags that start in the HUD band (so tapping pause doesn't steer)
    // or on the FIRE button (so the shooting thumb doesn't also steer).
    if (pointer.y < HUD_HEIGHT) return;
    if (this.exclusion?.contains(pointer.x, pointer.y)) return;
    // The first finger in the play area owns steering; a second finger (tapping
    // FIRE) is left for the button and can't hijack the steer.
    if (this.pointerId !== null && this.pointerId !== pointer.id) return;
    this.pointerId = pointer.id;
    this.dragging = true;
    this.store(pointer);
  }

  /** Mark a screen rect (the FIRE button) as off-limits for steering. */
  setExclusionRect(x: number, y: number, w: number, h: number): void {
    if (!this.exclusion) this.exclusion = new Phaser.Geom.Rectangle(x, y, w, h);
    else this.exclusion.setTo(x, y, w, h);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.dragging && pointer.id === this.pointerId) this.store(pointer);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    // Only the steering finger lifting ends the steer — lifting the FIRE thumb
    // (a different pointer) must not stop the snake from turning.
    if (pointer.id !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
  }

  private store(pointer: Phaser.Input.Pointer): void {
    this.worldX = pointer.worldX;
    this.worldY = pointer.worldY;
    this.screenX = pointer.x;
    this.screenY = pointer.y;
  }

  /** Compute the steer command for this frame, or null to keep the heading. */
  update(headX: number, headY: number): SteerCommand | null {
    if (this.dragging) {
      const dx = this.worldX - headX;
      const dy = this.worldY - headY;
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
    return { active: this.dragging, screenX: this.screenX, screenY: this.screenY, angle: this.lastAngle };
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
  }
}
