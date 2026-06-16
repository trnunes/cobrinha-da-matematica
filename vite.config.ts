/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";

// Cobrinha da Matemática — Vite + Vitest config.
// Phaser is a plain ESM dependency. In dev we proxy the PartyKit WebSocket
// (/parties/*) to the local arena server on :1999, so the client connects over
// the SAME origin/port as the page (5173). That means only ONE port needs to be
// reachable on the LAN/firewall for phone + PC testing — no separate :1999 hole.
const PARTYKIT_DEV_PORT = 1999;

export default defineConfig({
  base: "./",
  server: {
    proxy: {
      "/parties": {
        target: `http://127.0.0.1:${PARTYKIT_DEV_PORT}`,
        ws: true,
        changeOrigin: true,
      },
    },
  },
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
