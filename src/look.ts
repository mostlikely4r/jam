/**
 * How far the picture has come from plain Asteroids to the new look (`docs/first-colour-plan.md`).
 * Drawing only: nothing here is read by the sim.
 */

/** Three strengths, each 0 (plain) to 1 (full). */
export interface Look {
  /** The player's own ship: the light on it, and its flames. */
  own: number;
  /** The light and the flames of everything else. */
  world: number;
  /** The coloured sky. */
  sky: number;
}

export const PLAIN: Look = { own: 0, world: 0, sky: 0 };
export const FULL: Look = { own: 1, world: 1, sky: 1 };
