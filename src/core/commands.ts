/**
 * Commands — player input expressed as data (PRD §7.3).
 *
 * The render layer never mutates state. It turns input into commands and hands
 * them to a Transport. A command carries no identity: the Transport (offline) or
 * the server (online) knows which connection sent it and stamps the snake id.
 * This is exactly the shape a server receives over the wire.
 */

/** Steer toward an absolute heading (radians). Used by both keys and drag. */
export interface SteerCommand {
  type: "steer";
  angle: number;
}

/** Fire a roulette shot along the current heading. */
export interface FireCommand {
  type: "fire";
}

/** Use one shrink-ray charge on the nearest eligible opponent. */
export interface RayCommand {
  type: "ray";
}

/** Pick one active answer orb directly, used by button-style answer input. */
export interface AnswerCommand {
  type: "answer";
  answerId: number;
}

/** Reserved for v2 (sprint/boost). Accepted but currently ignored by the sim. */
export interface BoostCommand {
  type: "boost";
  active: boolean;
}

export type Command = SteerCommand | FireCommand | RayCommand | AnswerCommand | BoostCommand;

/**
 * What the simulation consumes each tick: the latest steer heading per snake id.
 * "Latest input wins" keeps the per-tick payload O(snakes) instead of growing an
 * unbounded command queue, which is what we want over a 20 Hz wire.
 */
export type SteerInputs = Record<string, number>;

/**
 * Snake ids that pressed FIRE this tick. Edge-triggered (a set membership, not a
 * held state like steer): being present means "spend one shot now".
 */
export type FireInputs = ReadonlySet<string>;

/** Snake ids that pressed RAY this tick. */
export type RayInputs = ReadonlySet<string>;

/** Snake ids that used one turbo mushroom this tick. */
export type BoostInputs = ReadonlySet<string>;

/** Latest clicked answer id per snake for this tick. */
export type AnswerInputs = ReadonlyMap<string, number>;
