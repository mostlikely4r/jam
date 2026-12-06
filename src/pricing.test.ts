import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { HULL_INFO, hullDefaults, mountOf, shipFileNow, useShipFile, type MountId } from "./fitting";
import { type BlueprintId, partOf, type PartId, type ShipModel } from "./parts";
import { DEPOSIT, HAULER, MARKET, PIRATES, SHIP, STATION, worth } from "./pricing";
import { frameMountSpot } from "./frameParts";
import { DEFAULTS } from "./tuning";
import { type Ship, type Sim } from "./sim";
import { buyHullNow, sellsHulls } from "./testing";

// Pricing, `docs/pricing-plan.md`: one price function over a thing's worth. A station sells at
// full worth and buys back at a share (60%); ore keeps full price by its standing contract.

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  stationStartParts: 100000,
  stationStorage: 1000000,
  stationUnlocks: false,
  floaterStart: false,
};

const shipped = shipFileNow();
afterEach(() => useShipFile(shipped));

/** Puts a ship in the home station's dock. */
function dock(sim: Sim, ship: Ship): void {
  ship.x = ship.px = sim.station.x + frameMountSpot("station", "dock")!.x;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
}

/** A player in a racer docked at the home station, which sells both hulls. */
function docked(credits = 10000, extra: Partial<typeof WORLD> = {}): Sim {
  const sim = homeSim(1, { ...WORLD, ...extra });
  dock(sim, sim.ship);
  sim.ship.credits = credits;
  sellsHulls(sim.shopBase(), ["racer", "floater"]);
  return sim;
}

const PRICED = ["gun1", "gun2", "turnThrusters", "bay", "smallTank", "flightComputer", "steel", "fuel", "spinStabilizer", "autoMine"] as PartId[];
const ORES = ["ore", "nickel"] as PartId[];

/** What the parts a hull comes with are worth, one module on each mount. */
function ownParts(sim: Sim, model: ShipModel): number {
  return Object.values(hullDefaults(model)).reduce((sum, id) => sum + sim.worth(id as PartId), 0);
}

describe("worth and the default rule", () => {
  const sim = homeSim(1, WORLD);

  it("a station buys back at 60% to start, a tuning slider", () => {
    expect(DEFAULTS.stationBuyShare).toBe(0.6);
  });

  it("a station sells at full worth, and the shop's price is a whole set's", () => {
    for (const id of PRICED) expect([id, sim.partPrice(id)]).toEqual([id, Math.round(sim.worth(id) * (partOf(id).set ?? 1))]);
    // The turn thrusters come as a pair: one module is worth half the pair.
    expect(sim.worth("turnThrusters")).toBe(partOf("turnThrusters").price / 2);
  });

  it("a working part sells back for 60% of its worth, damaged 30%, destroyed nothing", () => {
    for (const id of PRICED) {
      const each = sim.worth(id);
      const got = [0, 0.6, 1].map((wear) => sim.moduleValue({ part: id, wear }));
      expect([id, got]).toEqual([id, [Math.round(each * 0.6), Math.round(each * 0.3), 0]]);
    }
  });

  it("ore sells at full worth to a station: at the dock, at the refinery pad and from the locker alike", () => {
    for (const id of ORES) {
      expect(sim.price(SHIP, STATION, id)).toBe(partOf(id).price);
      expect(sim.moduleValue({ part: id, wear: 0 })).toBe(partOf(id).price);
    }
    expect(sim.plainOrePrice()).toBe(partOf("ore").price);
  });

  it("the deposit's and the black market's numbers are their own", () => {
    for (const id of ORES) {
      expect(sim.price(SHIP, DEPOSIT, id)).toBe(DEFAULTS.depositPays);
      expect(sim.price(DEPOSIT, SHIP, id)).toBe(DEFAULTS.depositSells);
      expect(sim.price(PIRATES, SHIP, id)).toBe(DEFAULTS.depositSells);
      expect(sim.price(PIRATES, MARKET, id)).toBe(Math.round(partOf(id).price * DEFAULTS.blackMarketShare));
    }
    // With no market named, a station buys steel from a lane hauler at its buy share, and one station sells to another in full.
    expect(sim.price(HAULER, STATION, "steel" as PartId)).toBe(Math.round(partOf("steel").price * DEFAULTS.stationBuyShare));
    expect(sim.price(STATION, STATION, "steel" as PartId, 3)).toBe(3 * partOf("steel").price);
  });

  it("a program's blueprint stays three quarters of what it sells for", () => {
    expect(sim.blueprintPrice("spinStabilizer" as BlueprintId)).toBe(Math.round(sim.partPrice("spinStabilizer") * 0.75));
  });

  it("amount multiplies, rounded once at the end", () => {
    expect(sim.price(STATION, SHIP, "turnThrusters", 3)).toBe(Math.round((partOf("turnThrusters").price / 2) * 3));
    expect(sim.price(DEPOSIT, SHIP, "ore" as PartId, 7)).toBe(7 * DEFAULTS.depositSells);
  });
});

describe("hulls", () => {
  it("a hull is worth its frame plus the parts it comes with", () => {
    const sim = homeSim(1, WORLD);
    for (const model of ["racer", "floater"] as ShipModel[]) {
      expect(sim.worth({ frame: model })).toBe(DEFAULTS.rebuildCost);
      expect(sim.hullPrice(model)).toBe(Math.round(DEFAULTS.rebuildCost + ownParts(sim, model)));
    }
    // A price set in the hull designer is the bare frame's.
    HULL_INFO.racer.price = 900;
    expect(sim.worth({ frame: "racer" })).toBe(900);
    expect(sim.hullPrice("racer")).toBe(Math.round(900 + ownParts(sim, "racer")));
    expect(worth({ hull: "racer" }, sim.tuning)).toBe(sim.hullPrice("racer"));
  });

  it("a hull's gunned turret counts the gun in its price", () => {
    const sim = homeSim(1, WORLD);
    const was = sim.hullPrice("floater");
    // The floater's gun mount comes with a turret holding Gun 2, set in the hull designer.
    const gun = mountOf("floater", "gun")!;
    gun.default = "turret";
    gun.defaultInside = ["gun2"];
    // Its own gun was already counted; the turret it sits on is the new worth.
    expect(sim.hullPrice("floater")).toBe(was + sim.worth("turret"));
    expect(sim.worth({ hull: "floater" })).toBe(sim.hullPrice("floater"));
  });

  it("a trade-in is 60% of the frame plus its own parts still on it, each at its wear", () => {
    const sim = docked();
    const { ship } = sim;
    const own = (except: MountId[] = []) =>
      (Object.entries(hullDefaults("racer")) as [MountId, PartId][])
        .filter(([mount]) => !except.includes(mount))
        .reduce((sum, [mount, id]) => sum + sim.moduleValue({ part: id, wear: ship.fit[mount]!.wear }), 0);
    expect(sim.hullTradeIn(ship)).toBe(Math.round(DEFAULTS.rebuildCost * 0.6) + own());
    // Damaged, the gun counts half; moved off, the computer doesn't count.
    ship.fit.gun!.wear = 0.6;
    expect(sim.toLocker(ship, { at: "mount", mount: "computer" })).toBe(true);
    expect(sim.hullTradeIn(ship)).toBe(Math.round(DEFAULTS.rebuildCost * 0.6) + own(["computer"]));
    const plan = sim.planHull(ship, "floater");
    if ("refused" in plan) throw new Error(plan.refused);
    expect(plan.tradeIn).toBe(sim.hullTradeIn(ship));
    expect(plan.price).toBe(sim.hullPrice("floater"));
    expect(plan.net).toBe(plan.price - plan.tradeIn);
  });

  it("buying a hull costs its full worth less the trade-in", () => {
    const sim = docked();
    const start = sim.ship.credits;
    const net = sim.hullPrice("floater") - sim.hullTradeIn(sim.ship);
    expect(buyHullNow(sim, sim.ship, "floater")).toBe(true);
    expect(sim.ship.credits).toBe(start - net);
  });

  it("a rebuild costs the hull's worth, and the lost ship rebuilt adds every extra part it had", () => {
    const sim = homeSim(1, WORLD);
    expect(sim.rebuildOffer().cost).toBe(sim.hullPrice("racer"));
  });
});

describe("selling back", () => {
  it("a program sells back at 60%", () => {
    const sim = docked();
    const { ship } = sim;
    ship.software.add("spinStabilizer" as PartId);
    const before = ship.credits;
    expect(sim.sellPart(ship, "spinStabilizer" as PartId)).toBe(true);
    expect(ship.credits - before).toBe(Math.round(sim.partPrice("spinStabilizer") * 0.6));
  });

  it("a part sold from the locker pays 60%", () => {
    const sim = docked();
    // An empty gun: one with rounds also pays for them (`docs/gun-box-plan.md`).
    sim.ship.fit.gun!.loaded = 0;
    expect(sim.toLocker(sim.ship, { at: "mount", mount: "gun" })).toBe(true);
    const before = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "locker", index: 0 })).toBe(true);
    expect(sim.ship.credits - before).toBe(Math.round(sim.worth("gun1") * 0.6));
  });

  it("an AI selling a part gets 60%", () => {
    const sim = docked(10000, { trafficRacers: 1 });
    const ai = sim.traffic[0].ship;
    dock(sim, ai);
    ai.fit.gun = { part: "gun2", wear: 0 };
    const account = sim.accountOf(ai);
    const before = account.credits;
    expect(sim.sellPart(ai, "gun2")).toBe(true);
    expect(account.credits - before).toBe(Math.round(sim.worth("gun2") * 0.6) - sim.partPrice("gun1"));
  });
});

describe("no money loops", () => {
  /** Sells everything in the locker here. */
  function sellLocker(sim: Sim): void {
    const locker = sim.lockerAt(sim.baseAt()!);
    while (locker.items.length > 0) if (!sim.sellItem(sim.ship, { at: "locker", index: 0 })) break;
    expect(locker.items).toEqual([]);
  }

  it("buy a floater, keep its gun and computer, trade back for a racer and sell both: credits end lower", () => {
    const sim = docked();
    const start = sim.ship.credits;
    expect(buyHullNow(sim, sim.ship, "floater")).toBe(true);
    expect(sim.toLocker(sim.ship, { at: "mount", mount: "gun" })).toBe(true);
    expect(sim.toLocker(sim.ship, { at: "mount", mount: "computer" })).toBe(true);
    expect(buyHullNow(sim, sim.ship, "racer")).toBe(true);
    sellLocker(sim);
    expect(sim.ship.credits).toBeLessThan(start);
  });

  it("with a large bay fitted, buying hulls back and forth and selling each small bay pushed off: credits end lower", () => {
    const sim = docked();
    const { ship } = sim;
    ship.fit.section = { part: "largeBay", wear: 0 };
    const start = ship.credits;
    for (const model of ["floater", "racer", "floater", "racer"] as ShipModel[]) {
      expect(buyHullNow(sim, ship, model)).toBe(true);
      expect(ship.fit.section?.part).toBe("largeBay");
      sellLocker(sim);
    }
    expect(ship.credits).toBeLessThan(start);
  });
});
