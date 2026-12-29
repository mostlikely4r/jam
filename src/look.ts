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

/** Seconds from leaving home to the full look. */
const FADE_SECONDS = 20;

/** 0 before `from`, 1 after `to`, and a smooth slope between. */
function smoothstep(from: number, to: number, at: number): number {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** What the fade reads and writes of a game: the places and firsts the player has found, which are saved. */
interface Finder {
  discovered: Set<string>;
}

/**
 * The one moment the plain look gives way to the new one (slice 3): 20 seconds of watching after the
 * player first leaves home, the ship first, then the world, then the sky. `look:left` in the sim's
 * `discovered` says home was left, and `look:seen`, which this adds, that the fade has played to its end.
 */
export class LookFade {
  /** Seconds of the fade watched so far. */
  private watched = 0;

  /** For a game just started or loaded: at the end if it has been seen, or else from the start. */
  reset(sim: Finder): void {
    this.watched = sim.discovered.has("look:seen") ? FADE_SECONDS : 0;
  }

  /** Called every frame with its real seconds. The fade only moves while the player is `watching`. */
  update(sim: Finder, seconds: number, watching: boolean): void {
    if (!watching || this.watched >= FADE_SECONDS || !sim.discovered.has("look:left")) return;
    this.watched = Math.min(FADE_SECONDS, this.watched + seconds);
    if (this.watched >= FADE_SECONDS) sim.discovered.add("look:seen");
  }

  /** The strengths now. */
  get look(): Look {
    if (this.watched <= 0) return PLAIN;
    if (this.watched >= FADE_SECONDS) return FULL;
    return {
      own: smoothstep(0, 4, this.watched),
      world: smoothstep(3, 10, this.watched),
      sky: smoothstep(6, FADE_SECONDS, this.watched),
    };
  }
}
