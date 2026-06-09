/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";

// Cobrinha da Matemática — Vite + Vitest config.
// No backend, no plugins needed; Phaser is a plain ESM dependency.
export default defineConfig({
  base: "./",
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 1600, // Phaser is a large single dependency
  },
  test: {
    // Core sim tests run in a plain Node environment (no DOM).
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
