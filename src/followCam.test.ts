/** The camera on another ship (`docs/watch-mode-plan.md`, step 2): it falls back once its ship is gone. */
import { describe, expect, it } from "vitest";
import { FollowCam, WRECK_FADE_SECONDS, WRECK_WATCH_SECONDS } from "./followCam";
import { homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import type { Sim } from "./sim";

function world(): Sim {
  return homeSim(1, { ...DEFAULTS, trafficRacers: 1, trafficFloaters: 0, pirates: 0, defenders: 0, chatter: false });
}

describe("the camera on another ship", () => {
  it("keeps to it while it flies", () => {
    const sim = world();
    const { ship } = sim.traffic[0];
    const cam = new FollowCam(ship);
    Object.assign(ship, { px: 100, py: 50, x: 200, y: 70, vx: 10, vy: 0 });
    expect(cam.update(sim, 1)).toBe(true);
    expect(cam.spot(0.5, 0)).toEqual({ x: 150, y: 60 });
    expect(cam.spot(1, 2)).toEqual({ x: 220, y: 70 });
  });

  it("stays on the place it was lost for as long as the player's own wreck, then lets go", () => {
    const sim = world();
    const { ship } = sim.traffic[0];
    const cam = new FollowCam(ship);
    Object.assign(ship, { x: 200, y: 70 });
    cam.update(sim, 0.1);
    sim.traffic = [];
    ship.x = 9999;
    expect(cam.update(sim, 0.1)).toBe(true);
    expect(cam.lost).toBe(true);
    expect(cam.spot(1, 5)).toEqual({ x: 200, y: 70 });
    expect(cam.update(sim, WRECK_WATCH_SECONDS)).toBe(true);
    expect(cam.update(sim, WRECK_FADE_SECONDS)).toBe(false);
  });

  it("counts a ship wrecked and rebuilt somewhere else at once as gone", () => {
    const sim = world();
    const { ship } = sim.traffic[0];
    const cam = new FollowCam(ship);
    cam.update(sim, 0.1);
    const at = { x: ship.x, y: ship.y };
    ship.wrecks++;
    ship.x += 5000;
    cam.update(sim, 0.1);
    expect(cam.spot(1, 0)).toEqual(at);
  });
});
