/**
 * Entry point. Boots Phaser into #app. No game logic here — see src/core for the
 * authoritative simulation and src/game for rendering.
 */
import Phaser from "phaser";
import "./styles.css";
import { createGameConfig } from "./game/GameConfig";

const game = new Phaser.Game(createGameConfig("app"));

// Handy for debugging in the browser console.
(window as unknown as { __cobrinha?: Phaser.Game }).__cobrinha = game;
