import { afterEach, describe, expect, it } from "vitest";
import { type Home, homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import { type HullPlan, type Sim, TICK } from "./sim";
import { hullDefaults, refresh } from "./fitting";
import type { PartId } from "./parts";
import { roundTrip } from "./save";
import type { DronePilot, GoalFit } from "./pilot";
import { breathe, breatheNow, sellsHulls } from "./testing";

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

/** A floater goal with the wingman's own gun mount holding this gun: the rest is the floater's own gear. */
function floaterGoal(gun: PartId): GoalFit {
  const fit: GoalFit["fit"] = { ...hullDefaults("floater") };
  fit.gun = gun;
  return { model: "floater", fit, programs: [] };
}

/** Whether the station runs a workshop, which builds a hull to order rather than swapping it at once. */
function hasWorkshop(sim: Sim): boolean {
  return sim.bases[0].factories.some((factory) => sim.factoryData(sim.bases[0], factory)?.kind === "workshop");
}

describe("a wingman's goal hull", () => {
  it("is ordered only once your credits cover the hull and the goal parts that don't carry over", () => {
    const { sim, pilot } = withWingman();
    sellsHulls(sim.bases[0], ["floater"]);
    // A gun the floater doesn't come with: the racer's own gun goes with the racer, so it's still to buy.
    const gun: PartId = hullDefaults("floater").gun === "gun2" ? "gun1" : "gun2";
    pilot.goal = floaterGoal(gun);
    sim.accountOf(sim.ship).credits = 100000;
    const cost = sim.goalHullCost(pilot.ship, pilot.goal)!;
    const plan = sim.planHull(pilot.ship, "floater") as HullPlan;
    expect(plan.fit.gun!.part).not.toBe(gun);
    expect(cost).toBe(plan.net + sim.partPrice(gun));
    const account = sim.accountOf(sim.ship);
    account.credits = DEFAULTS.droneBuffer + cost - 1;
    pilot.update(sim);
    expect(sim.hullOrderFor(pilot.ship)).toBeNull();
    expect(pilot.ship.model).toBe("racer");
    // Nor does it spend on a part while it saves for the hull here.
    expect(account.credits).toBe(DEFAULTS.droneBuffer + cost - 1);
    account.credits = DEFAULTS.droneBuffer + cost;
    pilot.update(sim);
    expect(sim.hullOrderFor(pilot.ship) !== null || pilot.ship.model === "floater").toBe(true);
    expect(account.credits).toBe(DEFAULTS.droneBuffer + cost - plan.net);
  });

  it("buys parts meanwhile at a station that doesn't sell its goal hull", () => {
    const { sim, pilot } = withWingman();
    sellsHulls(sim.bases[0], []);
    pilot.goal = floaterGoal("gun2");
    sim.accountOf(sim.ship).credits = 100000;
    pilot.update(sim);
    expect(sim.hullOrderFor(pilot.ship)).toBeNull();
    expect(pilot.ship.model).toBe("racer");
    expect(pilot.ship.fit.gun!.part).toBe("gun2");
  });

  it("waits docked while the workshop builds it, and is handed it when it's done", async () => {
    const { sim, pilot } = withWingman();
    expect(hasWorkshop(sim)).toBe(true);
    sellsHulls(sim.bases[0], ["floater"]);
    pilot.goal = floaterGoal("gun1");
    sim.accountOf(sim.ship).credits = 100000;
    pilot.update(sim);
    const order = sim.hullOrderFor(pilot.ship);
    expect(order?.order.model).toBe("floater");
    // The player's own shop has no hull of theirs on order, and they can still buy one.
    expect(sim.hullOnOrder()).toBe(false);
    expect(sim.ordersAt(sim.bases[0]).some((each) => each.makes === "floater")).toBe(false);
    const dock = sim.bases[0].body;
    let left = false;
    let waited = 0;
    for (let i = 0; i < Math.round(600 / TICK) && pilot.ship.model !== "floater"; i++) {
      sim.step();
      sim.events.length = 0;
      if (sim.dockedAt(pilot.ship) !== dock) left = true;
      if (pilot.task === "waiting for its new hull") waited++;
      await breatheNow(i);
    }
    expect(left).toBe(false);
    expect(waited).toBeGreaterThan(10);
    expect(pilot.ship.model).toBe("floater");
    expect(sim.hullOrderFor(pilot.ship)).toBeNull();
  }, 60000);

  it("sells what has no mount on the new hull, never putting it in your locker", () => {
    const { sim, pilot } = withWingman();
    sellsHulls(sim.bases[0], ["floater"]);
    // Its own gun 2 moves over and pushes the floater's own gun off: that one is sold.
    pilot.ship.fit.gun = { part: "gun2", wear: 0 };
    refresh(pilot.ship);
    const account = sim.accountOf(sim.ship);
    account.credits = 100000;
    const plan = sim.planHull(pilot.ship, "floater") as HullPlan;
    expect(plan.locker).toEqual([]);
    expect(plan.sold.length).toBeGreaterThan(0);
    const value = plan.sold.reduce((sum, module) => sum + sim.moduleValue(module, sim.bases[0]), 0);
    const lockerBefore = sim.lockerAt(sim.bases[0]).items.length;
    expect(sim.buyHull(pilot.ship, "floater")).toBe(true);
    sim.finishOrders();
    expect(pilot.ship.model).toBe("floater");
    expect(pilot.ship.fit.gun!.part).toBe("gun2");
    expect(sim.lockerAt(sim.bases[0]).items.length).toBe(lockerBefore);
    expect(account.credits).toBeCloseTo(100000 - plan.net + value, 6);
  });

  it("is paid back when the wingman is lost before its hull is done", () => {
    const { sim, pilot } = withWingman();
    sellsHulls(sim.bases[0], ["floater"]);
    const account = sim.accountOf(sim.ship);
    account.credits = 100000;
    expect(sim.buyHull(pilot.ship, "floater")).toBe(true);
    if (!sim.hullOrderFor(pilot.ship)) return; // no workshop: swapped at once
    sim.drones.splice(sim.drones.indexOf(pilot), 1);
    sim.finishOrders();
    expect(account.credits).toBe(100000);
  });
});

describe("a wingman's goal in a save", () => {
  it("keeps goals, pending goals and a hull on order; an older save loads with none", () => {
    const { sim, pilot } = withWingman();
    sellsHulls(sim.bases[0], ["floater"]);
    pilot.goal = floaterGoal("gun2");
    pilot.pendingGoal = { goal: null };
    sim.accountOf(sim.ship).credits = 100000;
    expect(sim.buyHull(pilot.ship, "floater")).toBe(true);
    const into = homeSim(99, { ...WORLD });
    roundTrip(sim, into);
    const back = into.wingmen()[0];
    expect(back.goal).toEqual(pilot.goal);
    expect(back.pendingGoal).toEqual({ goal: null });
    if (sim.hullOrderFor(pilot.ship)) expect(into.hullOrderFor(back.ship)?.order.model).toBe("floater");

    const old = sim.snapshot() as unknown as { drones: Record<string, unknown>[] };
    for (const each of old.drones) {
      delete each.goal;
      delete each.pendingGoal;
    }
    const older = homeSim(99, { ...WORLD });
    older.restore(old);
    expect(older.wingmen()[0].goal).toBeNull();
    expect(older.wingmen()[0].pendingGoal).toBeNull();
  });
});

describe("the dev buttons", () => {
  it("Wingmen rich adds 20,000 credits", () => {
    const { sim } = withWingman();
    sim.devWingmenRich();
    expect(sim.accountOf(sim.ship).credits).toBe(20000);
  });
});
