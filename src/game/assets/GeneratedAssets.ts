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
