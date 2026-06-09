/**
 * Commands — player input expressed as data (PRD §7.3).
 *
 * The render layer never mutates WorldState. It turns input into commands and
 * hands them to a Transport. The simulation consumes commands during `step`.
 * This is exactly the shape a server would receive in v2.
 */

/** Steer toward an absolute heading (radians). Used by both keys and drag. */
export interface SteerCommand {
  type: "steer";
  angle: number;
}

/** Reserved for v2 (sprint/boost). Defined now so the seam is stable; the MVP
 *  simulation accepts but ignores it. */
export interface BoostCommand {
  type: "boost";
  active: boolean;
}

export type Command = SteerCommand | BoostCommand;
