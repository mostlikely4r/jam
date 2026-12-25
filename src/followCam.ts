/**
 * The camera on a ship that isn't the player's (`docs/watch-mode-plan.md`, step 2): where it looks
 * while the ship flies, and for a moment after the ship is gone. No drawing in here, so it can be
 * tested without a screen.
 */
import type { Ship, Sim } from "./sim";

/** How long a wreck is watched before the view moves on, and the fade at the switch. */
export const WRECK_WATCH_SECONDS = 2;
export const WRECK_FADE_SECONDS = 0.4;

export class FollowCam {
  /** Where the ship last was, held once it's gone, and for how long that has been watched. */
  private last: { x: number; y: number };
  private goneFor: number | null = null;
  /** Its wrecks when the camera took it on: one more, and it was lost, even if it's rebuilt at once. */
  private readonly wrecks: number;

  constructor(readonly ship: Ship) {
    this.last = { x: ship.x, y: ship.y };
    this.wrecks = ship.wrecks;
  }

  /** Whether the ship is gone, and the camera is on the place it was. */
  get lost(): boolean {
    return this.goneFor !== null;
  }

  /** Once a frame. False once a lost ship has been watched for long enough: the camera is free again. */
  update(sim: Sim, seconds: number): boolean {
    if (this.goneFor === null && (this.ship.wrecks !== this.wrecks || !sim.inWorld(this.ship))) this.goneFor = 0;
    if (this.goneFor === null) {
      this.last = { x: this.ship.x, y: this.ship.y };
      return true;
    }
    this.goneFor += seconds;
    return this.goneFor < WRECK_WATCH_SECONDS + WRECK_FADE_SECONDS;
  }

  /** Where it looks, `alpha` into the tick being drawn, `lookahead` seconds ahead of a flying ship. */
  spot(alpha: number, lookahead: number): { x: number; y: number } {
    if (this.lost) return this.last;
    const { ship } = this;
    return {
      x: ship.px + (ship.x - ship.px) * alpha + ship.vx * lookahead,
      y: ship.py + (ship.y - ship.py) * alpha + ship.vy * lookahead,
    };
  }
}
