import { describe, expect, it } from "vitest";
import { refresh } from "../fitting";
import { homeSim } from "../home";
import { TICK, type Sim } from "../sim";
import { DEFAULTS } from "../tuning";
import { KeyHands } from "./hands";

/** A bare racer in an empty home: no rocks, no traffic, nothing to run into. */
function racer(): Sim {
  const sim = homeSim(1, { ...DEFAULTS, floaterStart: false, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, chatter: false, rockCount: 0 });
  const { ship, station } = sim;
  // Well clear of the station, at rest.
  Object.assign(ship, { x: station.x + 3000, y: station.y, px: station.x + 3000, py: station.y, vx: 0, vy: 0, spin: 0, angle: 0 });
  return sim;
}

/** Flies the keys until the order is done or the seconds run out; says how long it took, and what the keys did. */
function fly(sim: Sim, hands: KeyHands, seconds: number): { took: number | null; reversed: boolean; strafed: boolean } {
  let reversed = false;
  let strafed = false;
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    hands.step(sim);
    if (sim.ship.controls.thrust < 0) reversed = true;
    if (sim.ship.controls.strafe !== 0) strafed = true;
    if (!hands.active) return { took: i * TICK, reversed, strafed };
    expect(sim.clickPilot.active).toBe(false);
    sim.step();
  }
  return { took: null, reversed, strafed };
}

describe("flying by the keys", () => {
  it("the racer has no Click to move, and no reverse or side thrusters", () => {
    const { parts } = racer().ship;
    expect(parts.has("clickMove")).toBe(false);
    expect(parts.has("reverse")).toBe(false);
    expect(parts.has("strafe")).toBe(false);
  });

  it("flies a racer to a spot behind it and comes to rest there, turning round to brake", () => {
    const sim = racer();
    const { ship } = sim;
    const hands = new KeyHands();
    // Behind the nose, so it has to turn to go and turn again to stop.
    const spot = { x: ship.x - 900, y: ship.y + 300 };
    hands.click(sim, spot.x, spot.y);
    const { took, reversed, strafed } = fly(sim, hands, 60);
    expect(took).not.toBeNull();
    expect(reversed).toBe(false);
    expect(strafed).toBe(false);
    expect(Math.hypot(ship.vx, ship.vy)).toBeLessThan(20);
    expect(ship.controls.thrust).toBe(0);
    expect(ship.controls.turn).toBe(0);
  });

  it("comes to rest within its arrival circle of a spot the world carries", () => {
    const sim = racer();
    const { ship } = sim;
    const hands = new KeyHands();
    hands.click(sim, ship.x + 700, ship.y - 400);
    // The spot as the hands carry it: read it before the order ends.
    let last = { x: 0, y: 0 };
    for (let i = 0; i < Math.round(60 / TICK); i++) {
      hands.step(sim);
      if (!hands.active) break;
      last = { ...hands.spot! };
      sim.step();
    }
    expect(hands.active).toBe(false);
    expect(Math.hypot(last.x - ship.x, last.y - ship.y)).toBeLessThan(60);
  });

  it("a drag ends moving at the drawn velocity", () => {
    const sim = racer();
    const { ship } = sim;
    const hands = new KeyHands();
    hands.drag(sim, ship.x + 60, ship.y, 0, 170);
    const { took } = fly(sim, hands, 60);
    expect(took).not.toBeNull();
    expect(Math.hypot(ship.vx, ship.vy - 170)).toBeLessThan(25);
  });

  it("a stop brakes a coasting racer to rest, and a stop on an order only cancels it", () => {
    const sim = racer();
    const { ship } = sim;
    Object.assign(ship, { vx: 150, vy: 0 });
    const hands = new KeyHands();
    hands.stop(sim);
    expect(hands.active).toBe(true);
    const { took } = fly(sim, hands, 60);
    expect(took).not.toBeNull();
    expect(Math.hypot(ship.vx, ship.vy)).toBeLessThan(10);
    hands.click(sim, ship.x + 500, ship.y);
    hands.stop(sim);
    expect(hands.active).toBe(false);
  });

  it("brakes on a reverse thruster without turning round, where it has one", () => {
    const sim = racer();
    const { ship } = sim;
    ship.fit.thrusterReverse = { part: "reverse", wear: 0 };
    refresh(ship);
    expect(ship.parts.has("reverse")).toBe(true);
    Object.assign(ship, { vx: 150, vy: 0, angle: 0 });
    const hands = new KeyHands();
    hands.stop(sim);
    const { took, reversed } = fly(sim, hands, 60);
    expect(took).not.toBeNull();
    expect(reversed).toBe(true);
  });
});
