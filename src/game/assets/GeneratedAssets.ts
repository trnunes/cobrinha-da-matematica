/**
 * GeneratedAssets.ts — every texture is drawn in code and cached once in
 * BootScene (§15). No image/sound files. Dynamic numbers (bubble values, score,
 * timer) are Text objects drawn on top — never baked in here. Each texture is
 * registered under a string key so a future sprite pack can replace it without
 * touching game logic (§7 separation).
 */

import Phaser from "phaser";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE, TEXTURE } from "../constants";

type Ctx = CanvasRenderingContext2D;

const rgb = (n: number) => ({ r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 });
const rgba = (n: number, a: number): string => {
  const { r, g, b } = rgb(n);
  return `rgba(${r},${g},${b},${a})`;
};
const hex = (n: number): string => "#" + (n & 0xffffff).toString(16).padStart(6, "0");

function canvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx, w: number, h: number) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  draw(ctx, w, h);
  tex.refresh();
}

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawBackground(ctx: Ctx, w: number, h: number): void {
  // vertical gradient sky → lavender
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, hex(PALETTE.bgTop));
  g.addColorStop(1, hex(PALETTE.bgBottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // notebook grid (~25% alpha)
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = hex(PALETTE.grid);
  ctx.lineWidth = 1;
  const step = 32;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();

  // ~12 scattered decor marks (+ and dots), ~30% alpha
  ctx.save();
  ctx.globalAlpha = 0.3;
  const marks: Array<[number, number, "plus" | "dot", number]> = [
    [120, 110, "plus", 16],
    [820, 90, "plus", 20],
    [300, 300, "dot", 7],
    [640, 220, "plus", 14],
    [180, 470, "dot", 9],
    [880, 360, "plus", 18],
    [500, 520, "plus", 16],
    [720, 540, "dot", 8],
    [60, 320, "dot", 6],
    [420, 130, "dot", 7],
    [930, 540, "plus", 13],
    [360, 600, "plus", 12],
  ];
  for (const [x, y, kind, s] of marks) {
    if (kind === "plus") {
      ctx.strokeStyle = hex(PALETTE.decor);
      ctx.lineWidth = Math.max(3, s / 4);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s);
      ctx.lineTo(x, y + s);
      ctx.stroke();
    } else {
      ctx.fillStyle = hex(PALETTE.decor);
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSnakeHead(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = 28;
  // body fill + edge
  ctx.fillStyle = hex(PALETTE.snake);
  ctx.strokeStyle = hex(PALETTE.snakeEdge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // belly / top highlight
  ctx.fillStyle = rgba(PALETTE.snakeBelly, 0.7);
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 8, 14, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // eyes (head faces +x)
  const eyeOffsetX = 8;
  const eyeOffsetY = 11;
  for (const dy of [-eyeOffsetY, eyeOffsetY]) {
    ctx.fillStyle = hex(PALETTE.eye);
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX, cy + dy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hex(PALETTE.pupil);
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX + 2.5, cy + dy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // soft smile arc near the front
  ctx.strokeStyle = hex(PALETTE.snakeEdge);
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx + 12, cy, 7, -0.5, 0.5);
  ctx.stroke();
}

function drawSnakeBody(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = 26;
  ctx.fillStyle = hex(PALETTE.snake);
  ctx.strokeStyle = hex(PALETTE.snakeEdge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // faint top highlight
  ctx.fillStyle = rgba(PALETTE.snakeBelly, 0.45);
  ctx.beginPath();
  ctx.ellipse(cx - 5, cy - 7, 11, 7, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Neutral white head disc (no eyes) — tinted per-snake at runtime via setTint. */
function drawSnakeHeadBase(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = 28;
  ctx.fillStyle = hex(0xffffff);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // darker edge ring (multiplies with the tint into a deeper shade)
  ctx.strokeStyle = rgba(0x000000, 0.18);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.stroke();
  // soft top highlight
  ctx.fillStyle = rgba(0xffffff, 0.55);
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 8, 14, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Neutral white body disc — tinted per-snake at runtime. */
function drawSnakeBodyBase(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = 26;
  ctx.fillStyle = hex(0xffffff);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(0x000000, 0.18);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = rgba(0xffffff, 0.4);
  ctx.beginPath();
  ctx.ellipse(cx - 5, cy - 7, 11, 7, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Eyes + smile overlay (transparent), drawn untinted on top of any head. Faces +x. */
function drawSnakeEyes(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const eyeOffsetX = 8;
  const eyeOffsetY = 11;
  for (const dy of [-eyeOffsetY, eyeOffsetY]) {
    ctx.fillStyle = hex(PALETTE.eye);
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX, cy + dy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hex(PALETTE.pupil);
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX + 2.5, cy + dy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(0x000000, 0.35);
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx + 12, cy, 7, -0.5, 0.5);
  ctx.stroke();
}

/** Angular orange skin inspired by skins/skin1.jpeg. Faces +x. */
function drawOrangeSnakeHead(ctx: Ctx, _w: number, _h: number): void {
  const orange = 0xf59e0b;
  const edge = 0x7c3f00;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Pointed ears from the original drawing.
  ctx.fillStyle = hex(orange);
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 3;
  for (const points of [
    [[27, 18], [35, 3], [43, 18]],
    [[27, 46], [35, 61], [43, 46]],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    ctx.lineTo(points[1][0], points[1][1]);
    ctx.lineTo(points[2][0], points[2][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Broad angular head and triangular snout.
  ctx.beginPath();
  ctx.moveTo(10, 18);
  ctx.lineTo(39, 12);
  ctx.lineTo(60, 32);
  ctx.lineTo(39, 52);
  ctx.lineTo(10, 46);
  ctx.lineTo(18, 32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Friendly face, kept bold enough to read at gameplay size.
  for (const y of [24, 40]) {
    ctx.fillStyle = hex(PALETTE.eye);
    ctx.beginPath();
    ctx.arc(43, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hex(PALETTE.pupil);
    ctx.beginPath();
    ctx.arc(46, y, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(0xffffff, 0.42);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 24);
  ctx.lineTo(34, 20);
  ctx.moveTo(17, 32);
  ctx.lineTo(34, 29);
  ctx.moveTo(18, 40);
  ctx.lineTo(34, 43);
  ctx.stroke();
}

/** Faceted orange body pieces matching the linked shapes in skin1.jpeg. */
function drawOrangeSnakeBody(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.fillStyle = hex(0xf59e0b);
  ctx.strokeStyle = hex(0x7c3f00);
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx, 3);
  ctx.lineTo(w - 5, 14);
  ctx.lineTo(w - 3, cy);
  ctx.lineTo(w - 7, h - 8);
  ctx.lineTo(cx, h - 3);
  ctx.lineTo(5, h - 12);
  ctx.lineTo(3, cy);
  ctx.lineTo(8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = rgba(0xffffff, 0.38);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 18);
  ctx.lineTo(38, 10);
  ctx.moveTo(11, 29);
  ctx.lineTo(43, 20);
  ctx.moveTo(14, 40);
  ctx.lineTo(40, 32);
  ctx.stroke();
}

/** Smooth green skin with the pink face detail from skins/skin2.jpeg. Faces +x. */
function drawGreenSnakeHead(ctx: Ctx, _w: number, _h: number): void {
  const green = 0x65a30d;
  const edge = 0x365314;
  const fill = ctx.createRadialGradient(20, 18, 3, 32, 32, 34);
  fill.addColorStop(0, hex(0x84cc16));
  fill.addColorStop(0.55, hex(green));
  fill.addColorStop(1, hex(0x5b8f12));
  ctx.fillStyle = fill;
  ctx.strokeStyle = rgba(edge, 0.72);
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(31, 32, 29, 22.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // A broad, low-contrast sheen makes the head read as soft instead of faceted.
  ctx.fillStyle = rgba(0xd9f99d, 0.24);
  ctx.beginPath();
  ctx.ellipse(22, 23, 15, 7, -0.28, 0, Math.PI * 2);
  ctx.fill();

  // Rounded eye with a small glint for a gentler expression.
  ctx.fillStyle = hex(PALETTE.eye);
  ctx.strokeStyle = rgba(edge, 0.5);
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(45, 23.5, 5.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hex(0x475569);
  ctx.beginPath();
  ctx.arc(47, 24, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.white, 0.9);
  ctx.beginPath();
  ctx.arc(47.7, 23.2, 0.75, 0, Math.PI * 2);
  ctx.fill();

  // Small curved smile; avoid the sharp mouth shape of the first version.
  ctx.strokeStyle = rgba(edge, 0.5);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(41, 34);
  ctx.quadraticCurveTo(47, 39, 53, 34.5);
  ctx.stroke();

  // Preserve the drawing's pink accent as a soft, rounded little tongue.
  ctx.fillStyle = rgba(0xf9a8d4, 0.9);
  ctx.strokeStyle = rgba(0xbe185d, 0.25);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(52, 35.5);
  ctx.bezierCurveTo(57, 34.5, 61, 36, 61, 39);
  ctx.bezierCurveTo(59, 42, 55, 42, 52, 39);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Rounded green body with very soft seams so overlapping pieces read as one. */
function drawGreenSnakeBody(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.fillStyle = hex(0x65a30d);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 25.5, 24.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(0xd9f99d, 0.18);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx - 2, cy - 1, 16, 3.4, 4.85);
  ctx.stroke();
}

/** Blue insect-like head from skins/skin3.jpeg, including its antennae and legs. */
function drawColorfulSnakeHead(ctx: Ctx, _w: number, _h: number): void {
  const blue = 0x078bc6;
  const edge = 0x087f7a;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Appendages sit behind the head, exactly as in the crayon drawing.
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(35, 66);
  ctx.quadraticCurveTo(31, 79, 23, 84);
  ctx.moveTo(50, 69);
  ctx.quadraticCurveTo(51, 83, 43, 89);
  ctx.moveTo(62, 64);
  ctx.quadraticCurveTo(69, 77, 64, 85);
  ctx.moveTo(65, 34);
  ctx.quadraticCurveTo(78, 20, 90, 22);
  ctx.moveTo(69, 44);
  ctx.quadraticCurveTo(84, 36, 91, 40);
  ctx.stroke();

  const fill = ctx.createRadialGradient(37, 34, 4, 49, 49, 34);
  fill.addColorStop(0, hex(0x38bdf8));
  fill.addColorStop(0.58, hex(blue));
  fill.addColorStop(1, hex(0x066ba0));
  ctx.fillStyle = fill;
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(47, 49, 28, 23, 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Loose pale streaks retain the hand-coloured texture at gameplay size.
  ctx.strokeStyle = rgba(0xbae6fd, 0.55);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(44, 47, 15, 3.55, 5.05);
  ctx.moveTo(34, 57);
  ctx.quadraticCurveTo(47, 63, 60, 56);
  ctx.stroke();
}

/** Rounded blue, legged body pieces from the insect-like skin 3. */
function drawColorfulSnakeBody(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const edge = 0x087f7a;
  ctx.lineCap = "round";
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy - 16);
  ctx.lineTo(cx - 17, cy - 25);
  ctx.moveTo(cx + 8, cy - 17);
  ctx.lineTo(cx + 15, cy - 26);
  ctx.moveTo(cx - 10, cy + 16);
  ctx.lineTo(cx - 17, cy + 25);
  ctx.moveTo(cx + 8, cy + 17);
  ctx.lineTo(cx + 15, cy + 26);
  ctx.stroke();

  const fill = ctx.createRadialGradient(cx - 8, cy - 9, 3, cx, cy, 30);
  fill.addColorStop(0, hex(0x38bdf8));
  fill.addColorStop(0.6, hex(0x078bc6));
  fill.addColorStop(1, hex(0x066ba0));
  ctx.fillStyle = fill;
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 26, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = rgba(0xbae6fd, 0.45);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx - 2, cy, 14, 3.6, 5.1);
  ctx.stroke();
}

/** Pink decorated segment between the blue body and the red-green tail in skin 3. */
function drawColorfulSnakeAccent(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.fillStyle = hex(0xf08bc1);
  ctx.strokeStyle = hex(0x087f7a);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 27, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // The dark four-lobed motif is the defining mark inside the pink segment.
  ctx.fillStyle = hex(0x164e63);
  for (const rotation of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    ctx.save();
    ctx.translate(cx + 1, cy);
    ctx.rotate(rotation);
    ctx.beginPath();
    ctx.ellipse(9, 0, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = hex(0x083344);
  ctx.beginPath();
  ctx.arc(cx + 1, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(0xffffff, 0.4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 2, cy - 1, 18, 3.45, 5.1);
  ctx.stroke();
}

/** Red patterned disc with green rim and pale centre at the tail of skin 3. */
function drawColorfulSnakeTail(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.fillStyle = hex(0x14a38b);
  ctx.strokeStyle = hex(0x087f7a);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 29, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hex(0xf25555);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 23, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hex(0xf8fafc);
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy + 1, 11, 7, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hex(0xb91c1c);
  for (const [x, y, angle] of [
    [18, 20, -0.2],
    [31, 16, 0.2],
    [45, 20, 0.65],
    [48, 34, 1.25],
    [39, 45, 2.1],
    [21, 43, 2.8],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.lineTo(5, 0);
    ctx.lineTo(-4, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Large single-eyed head from skins/skin4.jpeg. Faces +x. */
function drawArmsSnakeHead(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const edge = 0x173f52;
  const fill = ctx.createRadialGradient(cx - 10, cy - 10, 3, cx, cy, 38);
  fill.addColorStop(0, hex(0x38bdf8));
  fill.addColorStop(0.62, hex(0x078bc6));
  fill.addColorStop(1, hex(0x08658d));
  ctx.fillStyle = fill;
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 34, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // One bold almond-shaped eye, preserving the unusual face in the drawing.
  ctx.fillStyle = hex(0xf8fafc);
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 22);
  ctx.quadraticCurveTo(64, 29, 64, 40);
  ctx.quadraticCurveTo(52, 50, 39, 42);
  ctx.quadraticCurveTo(35, 32, 40, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hex(0x0f172a);
  ctx.beginPath();
  ctx.ellipse(53, 37, 7, 10, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hex(0xffffff);
  ctx.beginPath();
  ctx.arc(55, 33, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

/** Oval blue body pieces from skin 4. */
function drawArmsSnakeBody(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const fill = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, 30);
  fill.addColorStop(0, hex(0x38bdf8));
  fill.addColorStop(0.58, hex(0x078bc6));
  fill.addColorStop(1, hex(0x08658d));
  ctx.fillStyle = fill;
  ctx.strokeStyle = hex(0x173f52);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 27, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = rgba(0xbae6fd, 0.48);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx - 2, cy, 14, 3.5, 5.05);
  ctx.stroke();
}

/** Small tapered end from the left side of the skin 4 drawing. */
function drawArmsSnakeTail(ctx: Ctx, _w: number, _h: number): void {
  const fill = ctx.createLinearGradient(5, 0, 58, 0);
  fill.addColorStop(0, hex(0x38bdf8));
  fill.addColorStop(1, hex(0x078bc6));
  ctx.fillStyle = fill;
  ctx.strokeStyle = hex(0x173f52);
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(5, 32);
  ctx.quadraticCurveTo(15, 18, 32, 16);
  ctx.quadraticCurveTo(51, 15, 59, 28);
  ctx.quadraticCurveTo(55, 43, 34, 46);
  ctx.quadraticCurveTo(16, 46, 5, 32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Two long curled arms and mismatched hands from skin 4, drawn as one overlay. */
function drawArmsSnakeAccessory(ctx: Ctx, _w: number, _h: number): void {
  const edge = 0x173f52;
  const blue = 0x078bc6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Curled upper arm reaching forward.
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(100, 91);
  ctx.bezierCurveTo(92, 71, 76, 77, 76, 61);
  ctx.bezierCurveTo(77, 45, 98, 51, 98, 35);
  ctx.bezierCurveTo(98, 19, 118, 25, 132, 38);
  ctx.stroke();
  ctx.strokeStyle = hex(0x1597a3);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rectangular cuff and striped upper hand.
  ctx.fillStyle = hex(0x1597a3);
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 27);
  ctx.lineTo(145, 23);
  ctx.lineTo(151, 54);
  ctx.lineTo(134, 57);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hex(blue);
  ctx.beginPath();
  ctx.moveTo(144, 19);
  ctx.lineTo(183, 23);
  ctx.lineTo(184, 53);
  ctx.lineTo(149, 55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(151, 29);
  ctx.lineTo(181, 31);
  ctx.moveTo(151, 38);
  ctx.lineTo(182, 40);
  ctx.moveTo(152, 47);
  ctx.lineTo(182, 49);
  ctx.stroke();

  // Lower arm curls backward and down toward the rounded mitten.
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(85, 103);
  ctx.bezierCurveTo(63, 104, 69, 122, 55, 124);
  ctx.bezierCurveTo(38, 126, 49, 144, 59, 151);
  ctx.bezierCurveTo(70, 160, 53, 173, 43, 157);
  ctx.stroke();
  ctx.strokeStyle = hex(0x1597a3);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rounded, three-lobed hand from the lower part of the reference.
  ctx.fillStyle = hex(blue);
  ctx.strokeStyle = hex(edge);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(44, 142);
  ctx.bezierCurveTo(39, 128, 28, 129, 27, 141);
  ctx.bezierCurveTo(18, 133, 10, 141, 15, 151);
  ctx.bezierCurveTo(6, 153, 8, 166, 20, 168);
  ctx.bezierCurveTo(32, 180, 53, 174, 61, 158);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = rgba(0xbae6fd, 0.5);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 151);
  ctx.quadraticCurveTo(32, 160, 48, 153);
  ctx.stroke();
}

function makeBubbleDrawer(color: number) {
  return (ctx: Ctx, w: number, h: number): void => {
    const cx = w / 2;
    const cy = h / 2;
    const r = 56;
    // soft outer glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r + 6);
    glow.addColorStop(0, rgba(color, 0.35));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fill();
    // main fill (slight vertical gradient, lighter at top)
    const fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    fill.addColorStop(0, rgba(0xffffff, 0.35));
    fill.addColorStop(0.18, hex(color));
    fill.addColorStop(1, hex(color));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // white ring
    ctx.strokeStyle = hex(PALETTE.bubbleRing);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2.5, 0, Math.PI * 2);
    ctx.stroke();
    // glossy highlight
    ctx.fillStyle = rgba(0xffffff, 0.5);
    ctx.beginPath();
    ctx.ellipse(cx - 18, cy - 22, 16, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
  };
}

function drawGridTile(ctx: Ctx, w: number, h: number): void {
  // Lines on the top + left edges so the tile repeats into a seamless grid.
  ctx.strokeStyle = rgba(PALETTE.grid, 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0.5, 0);
  ctx.lineTo(0.5, h);
  ctx.moveTo(0, 0.5);
  ctx.lineTo(w, 0.5);
  ctx.stroke();
}

function drawFood(ctx: Ctx, w: number, h: number): void {
  // Solid, glossy white dot; tinted per-orb at runtime via setTint so the
  // vibrant colours read as bright, candy-like orbs.
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2;
  // soft outer glow
  const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  glow.addColorStop(0, rgba(0xffffff, 0.55));
  glow.addColorStop(1, rgba(0xffffff, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // solid core
  ctx.fillStyle = rgba(0xffffff, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  // bright highlight
  ctx.fillStyle = rgba(0xffffff, 0.95);
  ctx.beginPath();
  ctx.arc(cx - r * 0.18, cy - r * 0.18, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/** Bright bolt: white-hot core + halo, tinted per owner at runtime via setTint. */
function drawProjectile(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2;
  // glowing halo
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  glow.addColorStop(0, rgba(0xffffff, 1));
  glow.addColorStop(0.45, rgba(0xffffff, 0.85));
  glow.addColorStop(1, rgba(0xffffff, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // solid hot core
  ctx.fillStyle = rgba(0xffffff, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Round FIRE button face: warm disc with a target ring + crosshair. */
function drawFireButton(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 3;
  ctx.fillStyle = rgba(0x0f172a, 0.18);
  ctx.beginPath();
  ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hex(PALETTE.danger);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(0xffffff, 0.95);
  ctx.lineWidth = Math.max(4, r * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.85);
  ctx.lineTo(cx, cy - r * 0.5);
  ctx.moveTo(cx, cy + r * 0.5);
  ctx.lineTo(cx, cy + r * 0.85);
  ctx.moveTo(cx - r * 0.85, cy);
  ctx.lineTo(cx - r * 0.5, cy);
  ctx.moveTo(cx + r * 0.5, cy);
  ctx.lineTo(cx + r * 0.85, cy);
  ctx.stroke();
  ctx.fillStyle = rgba(0xffffff, 0.95);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

/** Round shrink-ray button: cool disc with a lightning glyph. */
function drawRayButton(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 3;
  ctx.fillStyle = rgba(0x0f172a, 0.18);
  ctx.beginPath();
  ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
  ctx.fill();

  const fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  fill.addColorStop(0, hex(0x67e8f9));
  fill.addColorStop(1, hex(0x0284c7));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(0xffffff, 0.9);
  ctx.lineWidth = Math.max(4, r * 0.1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = hex(0xfacc15);
  ctx.strokeStyle = rgba(0xffffff, 0.95);
  ctx.lineWidth = Math.max(3, r * 0.08);
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.08, cy - r * 0.6);
  ctx.lineTo(cx - r * 0.28, cy + r * 0.05);
  ctx.lineTo(cx + r * 0.02, cy + r * 0.05);
  ctx.lineTo(cx - r * 0.12, cy + r * 0.62);
  ctx.lineTo(cx + r * 0.34, cy - r * 0.12);
  ctx.lineTo(cx + r * 0.04, cy - r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Round turbo-mushroom button: green cap for a short escape burst. */
function drawMushroomButton(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 3;
  ctx.fillStyle = rgba(0x0f172a, 0.18);
  ctx.beginPath();
  ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
  ctx.fill();

  const fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  fill.addColorStop(0, hex(0xbbf7d0));
  fill.addColorStop(1, hex(0x16a34a));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(0xffffff, 0.9);
  ctx.lineWidth = Math.max(4, r * 0.1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = hex(0xfef3c7);
  ctx.strokeStyle = rgba(0x14532d, 0.75);
  ctx.lineWidth = Math.max(3, r * 0.07);
  roundRectPath(ctx, cx - r * 0.24, cy - r * 0.02, r * 0.48, r * 0.5, r * 0.12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hex(0xef4444);
  ctx.strokeStyle = rgba(0xffffff, 0.95);
  ctx.lineWidth = Math.max(3, r * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.08, r * 0.48, Math.PI, 0);
  ctx.lineTo(cx + r * 0.48, cy + r * 0.02);
  ctx.quadraticCurveTo(cx, cy + r * 0.22, cx - r * 0.48, cy + r * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = rgba(0xffffff, 0.95);
  for (const [dx, dy, s] of [
    [-0.25, -0.06, 0.12],
    [0, -0.23, 0.14],
    [0.24, -0.04, 0.1],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx + r * dx, cy + r * dy, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Force-field ring drawn around a spawn-protected ("armored") snake's head. */
function drawShield(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 4;
  // soft cyan glow
  const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  glow.addColorStop(0, rgba(0x7dd3fc, 0));
  glow.addColorStop(0.75, rgba(0x38bdf8, 0.28));
  glow.addColorStop(1, rgba(0x7dd3fc, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // bright white ring + cyan inner ring
  ctx.strokeStyle = rgba(0xffffff, 0.92);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba(0x38bdf8, 0.95);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.stroke();
  // hex-style dashes for a "force field" feel
  ctx.strokeStyle = rgba(0xffffff, 0.7);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + 0.12;
    const a1 = a0 + 0.42;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, a0, a1);
    ctx.stroke();
  }
}

function drawParticle(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
  g.addColorStop(0, rgba(0xffffff, 1));
  g.addColorStop(0.5, rgba(PALETTE.sparkle, 0.8));
  g.addColorStop(1, rgba(PALETTE.sparkle, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, w / 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawStar(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const outer = 28;
  const inner = 13;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = hex(PALETTE.starFill);
  ctx.fill();
  ctx.strokeStyle = hex(PALETTE.starEdge);
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function drawPause(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = rgba(0xffffff, 0.85);
  roundRectPath(ctx, 2, 2, w - 4, h - 4, 14);
  ctx.fill();
  ctx.fillStyle = hex(PALETTE.pupil);
  const barW = w * 0.16;
  const barH = h * 0.42;
  const gap = w * 0.12;
  const by = (h - barH) / 2;
  roundRectPath(ctx, w / 2 - gap - barW, by, barW, barH, barW / 3);
  ctx.fill();
  roundRectPath(ctx, w / 2 + gap, by, barW, barH, barW / 3);
  ctx.fill();
}

function drawTouchRing(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.strokeStyle = rgba(0xffffff, 0.35);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();
  // small arrow pointing +x (rotated to drag direction at runtime)
  ctx.fillStyle = rgba(0xffffff, 0.6);
  ctx.beginPath();
  ctx.moveTo(cx + 40, cy);
  ctx.lineTo(cx + 26, cy - 10);
  ctx.lineTo(cx + 26, cy + 10);
  ctx.closePath();
  ctx.fill();
}

/** Generate and cache every texture. Call once, in BootScene. */
export function generateAllTextures(scene: Phaser.Scene): void {
  canvasTexture(scene, TEXTURE.bg, LOGICAL_WIDTH, LOGICAL_HEIGHT, drawBackground);
  canvasTexture(scene, TEXTURE.gridTile, 100, 100, drawGridTile);
  canvasTexture(scene, TEXTURE.food, 32, 32, drawFood);
  canvasTexture(scene, TEXTURE.snakeHead, 64, 64, drawSnakeHead);
  canvasTexture(scene, TEXTURE.snakeBody, 56, 56, drawSnakeBody);
  canvasTexture(scene, TEXTURE.snakeHeadBase, 64, 64, drawSnakeHeadBase);
  canvasTexture(scene, TEXTURE.snakeBodyBase, 56, 56, drawSnakeBodyBase);
  canvasTexture(scene, TEXTURE.snakeEyes, 64, 64, drawSnakeEyes);
  canvasTexture(scene, TEXTURE.orangeSnakeHead, 64, 64, drawOrangeSnakeHead);
  canvasTexture(scene, TEXTURE.orangeSnakeBody, 56, 56, drawOrangeSnakeBody);
  canvasTexture(scene, TEXTURE.greenSnakeHead, 64, 64, drawGreenSnakeHead);
  canvasTexture(scene, TEXTURE.greenSnakeBody, 56, 56, drawGreenSnakeBody);
  canvasTexture(scene, TEXTURE.colorfulSnakeHead, 96, 96, drawColorfulSnakeHead);
  canvasTexture(scene, TEXTURE.colorfulSnakeBody, 64, 64, drawColorfulSnakeBody);
  canvasTexture(scene, TEXTURE.colorfulSnakeAccent, 64, 64, drawColorfulSnakeAccent);
  canvasTexture(scene, TEXTURE.colorfulSnakeTail, 64, 64, drawColorfulSnakeTail);
  canvasTexture(scene, TEXTURE.armsSnakeHead, 80, 80, drawArmsSnakeHead);
  canvasTexture(scene, TEXTURE.armsSnakeBody, 64, 64, drawArmsSnakeBody);
  canvasTexture(scene, TEXTURE.armsSnakeTail, 64, 64, drawArmsSnakeTail);
  canvasTexture(scene, TEXTURE.armsSnakeAccessory, 192, 192, drawArmsSnakeAccessory);
  PALETTE.bubble.forEach((color, i) => {
    canvasTexture(scene, TEXTURE.bubble[i], 128, 128, makeBubbleDrawer(color));
  });
  canvasTexture(scene, TEXTURE.particle, 16, 16, drawParticle);
  canvasTexture(scene, TEXTURE.projectile, 32, 32, drawProjectile);
  canvasTexture(scene, TEXTURE.shield, 96, 96, drawShield);
  canvasTexture(scene, TEXTURE.star, 64, 64, drawStar);
  canvasTexture(scene, TEXTURE.pause, 56, 56, drawPause);
  canvasTexture(scene, TEXTURE.touchRing, 96, 96, drawTouchRing);
  canvasTexture(scene, TEXTURE.fireButton, 128, 128, drawFireButton);
  canvasTexture(scene, TEXTURE.rayButton, 128, 128, drawRayButton);
  canvasTexture(scene, TEXTURE.mushroomButton, 128, 128, drawMushroomButton);
}
