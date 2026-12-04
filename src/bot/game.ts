/**
 * A new game for the bot to play: what `npm run bot` and the bot runs (`npm run botruns`) both set
 * up, so the two can't drift. A new game of the shipped world, from scratch, no chatter, and the
 * ship the track asks for.
 *
 * The world's switches ride along (`BotWorld`): fuel is off in `DEFAULTS`, so a run that means to
 * measure the world the user plays asks for it on.
 *
 * Not the warmed start a player's new game gets: that carries the world's dice with it, so every
 * seed would play the same game. Worth settling when runs want a warmed world on purpose.
 */
import { useLayout } from "../designer/link";
import { shippedWorld } from "../designer/shipped";
import { linkTo } from "../profile/world";
import { Sim } from "../sim";
import { DEFAULTS } from "../tuning";
import { planFor, type Plan } from "./plan";

/** The tracks there are: the floater has a journey, the racer plays on the dice. */
export const TRACKS = ["floater", "racer"] as const;
export type Track = (typeof TRACKS)[number];

export function isTrack(word: string): word is Track {
  return (TRACKS as readonly string[]).includes(word);
}

/** The world switches a run sets besides the ones a game always has. */
export interface BotWorld {
  /** The fuel switch (`DEFAULTS.fuel`, off): with it on, ships burn fuel and stations stock it. */
  fuel?: boolean;
}

/** A new game of the shipped world on a seed, for a track. */
export function botGame(track: Track, seed: number, world: BotWorld = {}): Sim {
  const sim = new Sim(seed, { ...DEFAULTS, chatter: false, floaterStart: track === "floater", fuel: world.fuel ?? DEFAULTS.fuel });
  useLayout(shippedWorld(), linkTo(sim));
  sim.reset(seed);
  return sim;
}

/**
 * The journey it buys its way along, or null where it plays on the dice: asked for, or the racer,
 * which has no journey written and is flown by the keys until it has Click to move.
 */
export function botPlan(track: Track, dice: boolean): Plan | null {
  return dice || track === "racer" ? null : planFor("floater");
}

/** The run's title, for the report's headings. */
export function botTitle(track: Track, plan: Plan | null): string {
  return plan?.name ?? `${track[0].toUpperCase()}${track.slice(1)} on the dice`;
}
