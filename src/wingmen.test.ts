import { afterEach, describe, expect, it } from "vitest";
import { type Home, homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import { type Sim, TICK } from "./sim";
import type { DronePilot, GoalFit } from "./pilot";
import { breathe, breatheNow } from "./testing";

afterEach(breathe);

/** A still world: no traffic, no pirates, no haulers, a stocked station, and no rocks unless asked. */
const WORLD = {
  ...DEFAULTS,
  quoteEmpty: 1,
  quoteFull: 1,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  rockCount: 0,
  fieldOrbitRadius: 0,
  fieldOrbitPeriod: 0,
  fieldRotationPeriod: 0,
  stationRotationPeriod: 0,
  repairCost: 0,
  stationStartCredits: 100000,
  stationStartParts: 1000,
  stationStorage: 100000,
  stationReserveParts: 0,
  towShipChance: 0,
};

/** A world with the player docked at home and one wingman of theirs bought there. */
function withWingman(settings: Partial<typeof WORLD & Home> = {}): { sim: Sim; pilot: DronePilot } {
  const sim = homeSim(1, { ...WORLD, ...settings });
  sim.devDock();
  sim.accountOf(sim.ship).credits = DEFAULTS.dronePrice;
  const pilot = sim.buyDrone(sim.ship)!;
  expect(pilot).not.toBeNull();
  sim.accountOf(sim.ship).credits = 0;
  return { sim, pilot };
}

/** Out of the dock, well clear of the station. */
function awayFromDock(sim: Sim, pilot: DronePilot): void {
  const { x, y } = sim.bases[0].body;
  Object.assign(pilot.ship, { x: x + 3000, y, px: x + 3000, py: y, vx: 0, vy: 0 });
}

/** The wingman's own fit as a goal, with some mounts changed. */
function goalFrom(sim: Sim, pilot: DronePilot, fit: GoalFit["fit"] = {}, programs: GoalFit["programs"] = []): GoalFit {
  const own = sim.fitOf(pilot.ship);
  return { model: own.model, fit: { ...own.fit, ...fit }, programs: [...own.programs, ...programs] };
}

describe("a wingman's goal", () => {
  it("waits for its next dock, and a second order before then replaces the first", () => {
    const { sim, pilot } = withWingman();
    awayFromDock(sim, pilot);
    const first = goalFrom(sim, pilot, { thrusterReverse: "reverse" });
    const second = goalFrom(sim, pilot, { gun: "gun2" });
    expect(sim.orderGoal(pilot, first)).toBe(true);
    pilot.update(sim);
    expect(pilot.goal).toBeNull();
    expect(sim.orderGoal(pilot, second)).toBe(true);
    pilot.update(sim);
    expect(pilot.goal).toBeNull();
    expect(sim.devWingmenDock()).toBe(1);
    pilot.update(sim);
    expect(pilot.goal).toEqual(second);
    expect(pilot.pendingGoal).toBeNull();
    // Its own list waits the same way.
    awayFromDock(sim, pilot);
    sim.orderGoal(pilot, null);
    pilot.update(sim);
    expect(pilot.goal).toEqual(second);
    sim.devWingmenDock();
    pilot.update(sim);
    expect(pilot.goal).toBeNull();
  });

  it("is only set from a dock, for the player's own wingmen", () => {
    const { sim, pilot } = withWingman();
    const { x, y } = sim.bases[0].body;
    Object.assign(sim.ship, { x: x + 3000, y, px: x + 3000, py: y });
    expect(sim.orderGoal(pilot, null)).toBe(false);
    expect(pilot.pendingGoal).toBeNull();
  });

  it("lists what's missing in the goal hull's mount order, then programs, and nothing once matched", () => {
    const { sim, pilot } = withWingman();
    const goal = goalFrom(sim, pilot, { thrusterReverse: "reverse", gun: "gun2" }, ["towControl"]);
    const ownList = sim.wishlistFor(pilot.ship);
    pilot.goal = goal;
    expect(sim.wishlistFor(pilot.ship)).toEqual(["reverse", "gun2", "towControl"]);
    pilot.goal = goalFrom(sim, pilot);
    expect(sim.wishlistFor(pilot.ship)).toEqual([]);
    pilot.goal = null;
    expect(sim.wishlistFor(pilot.ship)).toEqual(ownList);
  });

  it("lists a destroyed part of its goal again", () => {
    const { sim, pilot } = withWingman();
    pilot.goal = goalFrom(sim, pilot);
    pilot.ship.fit.gun!.wear = 1;
    expect(sim.wishlistFor(pilot.ship)).toEqual([pilot.ship.fit.gun!.part]);
  });

  it("buys nothing for a mount its goal doesn't want the part on", () => {
    const { sim, pilot } = withWingman();
    // Strafe thrusters go on the strafe mounts, which this goal leaves out: a hull with other mounts.
    pilot.goal = { model: "floater", fit: { elsewhere: "strafe" }, programs: [] };
    expect(sim.wishlistFor(pilot.ship)).toEqual([]);
  });

  it("buys only above the buffer, and the part it replaces is sold with the money to you", () => {
    const { sim, pilot } = withWingman();
    pilot.goal = goalFrom(sim, pilot, { gun: "gun2" });
    const old = { ...pilot.ship.fit.gun! };
    const price = sim.partPrice("gun2");
    const account = sim.accountOf(sim.ship);
    expect(sim.accountOf(pilot.ship)).toBe(account);
    account.credits = DEFAULTS.droneBuffer + price - 1;
    pilot.update(sim);
    expect(pilot.ship.fit.gun!.part).toBe(old.part);
    account.credits = DEFAULTS.droneBuffer + price;
    pilot.update(sim);
    expect(pilot.ship.fit.gun!.part).toBe("gun2");
    expect(account.credits).toBe(DEFAULTS.droneBuffer + sim.moduleValue(old, sim.bases[0]));
    // Matched: nothing more.
    account.credits = 100000;
    pilot.update(sim);
    expect(account.credits).toBe(100000);
  });

  it("loads its goal's programs and buys the ones it lacks", () => {
    const { sim, pilot } = withWingman();
    pilot.goal = goalFrom(sim, pilot, {}, ["towControl"]);
    sim.accountOf(sim.ship).credits = 100000;
    pilot.update(sim);
    expect(pilot.ship.software.has("towControl")).toBe(true);
    expect(pilot.ship.programs).toContain("towControl");
  });
});

describe("a wingman's job follows its parts", () => {
  it("tows with a clamp and Tow control, no roll, and mines again without the clamp", () => {
    const { sim, pilot } = withWingman();
    sim.devSet(pilot.ship, "clamp", true);
    pilot.update(sim);
    expect(pilot.towShip).toBe(false);
    sim.devSet(pilot.ship, "towControl", true);
    pilot.update(sim);
    expect(pilot.towShip).toBe(true);
    sim.devSet(pilot.ship, "clamp", false);
    pilot.update(sim);
    expect(pilot.towShip).toBe(false);
  });

  it("takes a whole rock from the field", async () => {
    const { sim, pilot } = withWingman({ fieldRadius: 500, stationDistance: 1000, rockCount: 4, rockInflow: 0, clickSpeed: 200 });
    sim.devSet(pilot.ship, "clamp", true);
    sim.devSet(pilot.ship, "towControl", true);
    const field = sim.ownField(pilot.ship);
    pilot.working = field.id;
    Object.assign(pilot.ship, { x: field.poi.x + 100, y: field.poi.y, px: field.poi.x + 100, py: field.poi.y, vx: 0, vy: 0 });
    const big = sim.makeRock(2, field.poi.x + 300, field.poi.y, 0, 0);
    sim.rocks.push(big);
    for (let i = 0; i < Math.round(60 / TICK) && pilot.ship.tow !== big; i++) {
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
    }
    expect(pilot.towShip).toBe(true);
    expect(pilot.ship.tow).toBe(big);
  }, 30000);
});

describe("the dev buttons", () => {
  it("Wingmen rich adds 20,000 credits", () => {
    const { sim } = withWingman();
    sim.devWingmenRich();
    expect(sim.accountOf(sim.ship).credits).toBe(20000);
  });
});
