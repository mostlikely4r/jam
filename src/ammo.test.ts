import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { fullCharges, recipeFor } from "./items";
import { partOf, type PartId } from "./parts";
import { roundTrip } from "./save";
import { type Poi, type Ship, type Sim, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { withoutAmmo } from "./testing";

// Long runs never give the worker a turn of the event loop otherwise (see pilot.test.ts).
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const AMMO = "ammo" as PartId;
const ORE = "ore" as PartId;

/** A quiet world, flat goods quotes so a box costs its worth, and the player alone unless asked. */
const QUIET = {
  ...DEFAULTS,
  trafficPatience: 1e9,
  quoteEmpty: 1,
  quoteFull: 1,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  chatter: false,
  haulers: false,
  stationUnlocks: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  rockCount: 0,
  ammoRounds: 20,
  // The racer, with Gun 1: the floater's Gun 2 consumes nothing.
  floaterStart: false,
};

function run(sim: Sim, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.();
    sim.step();
    sim.events.length = 0;
  }
}

function dockAt(sim: Sim, ship: Ship, station: Poi): void {
  const dock = sim.dockPoint(false, station);
  ship.x = ship.px = dock.x;
  ship.y = ship.py = dock.y;
  ship.vx = ship.vy = 0;
}

/** The player's boxes, lowest first: the rounds in each. */
function boxes(sim: Sim, ship: Ship = sim.ship): number[] {
  return ship.hold
    .filter((placed) => placed.module.part === AMMO)
    .map((placed) => sim.chargesIn(placed.module))
    .sort((a, b) => a - b);
}

/** The player out in space, away from the dock, with its guns cool. */
function outThere(tuning: Partial<typeof QUIET> = {}): Sim {
  const sim = homeSim(1, { ...QUIET, ...tuning });
  sim.ship.x = sim.ship.px = sim.station.x + 5000;
  sim.ship.y = sim.ship.py = sim.station.y;
  sim.ship.vx = sim.ship.vy = 0;
  sim.step();
  return sim;
}

/** The player docked at the home station with credits, its store holding `stock` boxes. */
function docked(stock = 100, tuning: Partial<typeof QUIET> = {}): Sim {
  const sim = homeSim(1, { ...QUIET, ...tuning });
  dockAt(sim, sim.ship, sim.station);
  sim.ship.credits = 10000;
  sim.bases[0].stock.set(AMMO, stock);
  return sim;
}

describe("the ammo box", () => {
  it("is an item with charges, and Gun 1 says it consumes it", () => {
    expect(partOf("gun1").consumes).toEqual({ item: "ammo", each: 1 });
    expect(partOf("gun2").consumes).toBeUndefined();
    expect(fullCharges(AMMO, DEFAULTS)).toBe(DEFAULTS.ammoRounds);
    expect(fullCharges(ORE, DEFAULTS)).toBe(0);
  });

  it("comes three full boxes to a new ship, its keep count, in the bay", () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, defenders: 1, pirates: 1 });
    expect(boxes(sim)).toEqual([20, 20, 20]);
    expect(sim.keepBoxes(sim.ship)).toBe(3);
    expect(sim.sellsOre(sim.ship)).toBe(true);
    for (const ship of [sim.traffic[0].ship, ...sim.fighters.map((pilot) => pilot.ship)]) {
      if (sim.consumedBy(ship).length > 0) expect(boxes(sim, ship)).toEqual([20, 20, 20]);
    }
    // Each box takes a cell from the ore's room.
    const room = sim.cargoSpace(sim.ship);
    withoutAmmo(sim);
    expect(sim.cargoSpace(sim.ship)).toBe(room + 3);
  });
});

describe("Gun 1 consumes", () => {
  it("takes a round a shot from the lowest box, and a box at 0 leaves the bay", () => {
    const sim = outThere();
    sim.ship.hold.find((placed) => placed.module.part === AMMO)!.module.charges = 2;
    expect(boxes(sim)).toEqual([2, 20, 20]);
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(1);
    expect(boxes(sim)).toEqual([1, 20, 20]);
    run(sim, 0.3);
    // The low box ran out first and is gone; the next was drawn from.
    expect(boxes(sim).length).toBe(2);
    expect(sim.chargesAboard(sim.ship)).toBeLessThan(40);
    // Fired rounds leave the world, counted in boxes.
    expect(sim.itemFlow.get(AMMO)!).toBeCloseTo(-(42 - sim.chargesAboard(sim.ship)) / 20, 9);
  });

  it("doesn't fire with no rounds: a dry click at most at the gun's rate, and Out of ammo once as the last goes", () => {
    const sim = outThere();
    sim.devDrainAmmo(sim.ship, 1);
    expect(boxes(sim)).toEqual([1]);
    sim.controls.fire = true;
    const events: string[] = [];
    for (let i = 0; i < Math.round(1 / TICK); i++) {
      sim.step();
      for (const event of sim.events) if (event.type !== "chatter") events.push(event.type);
      sim.events.length = 0;
    }
    expect(events.filter((type) => type === "shot").length).toBe(1);
    expect(events.filter((type) => type === "outOfAmmo").length).toBe(1);
    const dry = events.filter((type) => type === "dry").length;
    // A second's worth of the gun's own rate, less the one real shot.
    expect(dry).toBeGreaterThan(DEFAULTS.shotsPerSecond - 3);
    expect(dry).toBeLessThanOrEqual(DEFAULTS.shotsPerSecond);
    expect(sim.ship.hold.some((placed) => placed.module.part === AMMO)).toBe(false);
    // Dry isn't damaged: the gun still works, it just has nothing to fire.
    expect(sim.ship.parts.has("gun1")).toBe(true);
    expect(sim.outOfAmmo(sim.ship)).toBe(true);
    const gun = sim.ship.fit.gun!;
    expect(gun.wear).toBe(0);
  });

  it("never stops a gun that consumes nothing", () => {
    const sim = outThere({ floaterStart: true });
    expect(sim.ship.fit.gun!.part).toBe("gun2");
    expect(sim.consumedBy(sim.ship)).toEqual([]);
    expect(boxes(sim)).toEqual([]);
    expect(sim.outOfAmmo(sim.ship)).toBe(false);
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(1);
  });
});

describe("buying rounds", () => {
  it("tops up the lowest box first, then adds a full one, and stops at the bay's room and the purse", () => {
    const sim = docked();
    const [low] = sim.ship.hold.filter((placed) => placed.module.part === AMMO);
    low.module.charges = 12;
    const credits = sim.ship.credits;
    expect(sim.buyRounds(sim.ship)).toBe(true);
    // 8 rounds of a box of 20 that costs 5: 2 credits.
    expect(boxes(sim)).toEqual([20, 20, 20]);
    expect(sim.ship.credits).toBe(credits - 2);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(100 - 8 / 20, 9);
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(boxes(sim)).toEqual([20, 20, 20, 20]);
    expect(sim.ship.credits).toBe(credits - 7);
    // The bay fills up, and then there's no more room.
    while (sim.buyRounds(sim.ship));
    expect(sim.buyRefused).toBe("No room in your bay");
    expect(sim.cargoSpace(sim.ship)).toBeLessThanOrEqual(2);
    // Short of a box's worth, it buys what the purse pays for: 3 credits at a quarter a round.
    withoutAmmo(sim);
    sim.ship.credits = 3;
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(boxes(sim)).toEqual([12]);
    expect(sim.ship.credits).toBe(0);
    // With nothing to pay with, none.
    expect(sim.buyRounds(sim.ship)).toBe(false);
    expect(sim.buyRefused).toBe("Not enough credits");
  });

  it("sells a box back for the rounds left in it, into the store as that share of a box", () => {
    const sim = docked(0);
    const index = sim.ship.hold.findIndex((placed) => placed.module.part === AMMO);
    sim.ship.hold[index].module.charges = 10;
    const credits = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "hold", index })).toBe(true);
    // Half a box of worth 5, at the station's buy share.
    expect(sim.ship.credits - credits).toBe(Math.round(5 * DEFAULTS.goodsBuyShare * 0.5));
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(0.5, 9);
  });
});

describe("the bay's settings and the dock", () => {
  it("keeps the ore aboard with Sell ore off, and restocks the boxes anyway", () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 30);
    expect(sim.setCargoTweak(sim.ship, "sellOre", "off")).toBe(true);
    sim.placeInBay(sim.ship, ORE, 2);
    run(sim, 1);
    expect(sim.oreIn(sim.ship)).toBe(2);
    expect(boxes(sim)).toEqual([20, 20, 20]);
  });

  it("tops a ship with boxes at 4 and 20 up to three full boxes, and never sells a fourth", () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 24);
    expect(boxes(sim)).toEqual([4, 20]);
    const credits = sim.ship.credits;
    run(sim, 0.2);
    expect(boxes(sim)).toEqual([20, 20, 20]);
    // 16 + 20 rounds at a quarter credit each.
    expect(sim.ship.credits).toBe(credits - 9);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(100 - 36 / 20, 9);
    sim.devAmmo(sim.ship);
    sim.placeInBay(sim.ship, AMMO);
    expect(boxes(sim)).toEqual([20, 20, 20, 20]);
    run(sim, 0.2);
    expect(boxes(sim)).toEqual([20, 20, 20, 20]);
    // Keep 0: it takes none, and keeps what it has.
    expect(sim.setCargoTweak(sim.ship, "keepAmmo", "0")).toBe(true);
    sim.devDrainAmmo(sim.ship, 5);
    run(sim, 0.2);
    expect(boxes(sim)).toEqual([5]);
    expect(sim.setCargoTweak(sim.ship, "keepAmmo", "4")).toBe(false);
  });

  it("restocks only once the ore to sell is gone", () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 0);
    sim.placeInBay(sim.ship, ORE, 5);
    // The first tick sells a little of the ore; the boxes wait for the rest.
    sim.step();
    expect(sim.oreIn(sim.ship)).toBeGreaterThan(0);
    expect(boxes(sim)).toEqual([]);
    run(sim, 2);
    expect(sim.oreIn(sim.ship)).toBe(0);
    expect(boxes(sim)).toEqual([20, 20, 20]);
  });

  it("restocks only what the store holds and the purse pays for", () => {
    const sim = docked(1.5);
    sim.devDrainAmmo(sim.ship, 0);
    run(sim, 0.2);
    expect(sim.chargesAboard(sim.ship)).toBe(30);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(0, 9);
    const poor = docked();
    poor.devDrainAmmo(poor.ship, 0);
    poor.ship.credits = 3;
    run(poor, 0.2);
    // 3 credits at a quarter a round.
    expect(poor.chargesAboard(poor.ship)).toBe(12);
    expect(poor.ship.credits).toBe(0);
  });

  it("is paid for by the ship, a drone's owner, a defender's station and the pirate base", () => {
    const sim = homeSim(1, { ...QUIET, testDrones: 1, defenders: 1, pirates: 1 });
    const home = sim.bases[0];
    home.stock.set(AMMO, 100);
    const drone = sim.drones[0].ship;
    drone.owner = sim.ship;
    const defender = sim.fighters.find((pilot) => pilot.ship.faction === "defender")!.ship;
    const pirate = sim.fighters.find((pilot) => pilot.ship.faction === "pirate")!.ship;
    // The player sits by the pirate base, so its pirate is flown and restocks at its dock.
    sim.ship.x = sim.ship.px = pirate.x + 600;
    sim.ship.y = sim.ship.py = pirate.y;
    sim.ship.credits = 1000;
    drone.credits = 1000;
    sim.step();
    for (const ship of [drone, defender]) {
      dockAt(sim, ship, sim.station);
      sim.devDrainAmmo(ship, 0);
    }
    sim.devDrainAmmo(pirate, 0);
    const before = { player: sim.ship.credits, drone: drone.credits, station: home.account.credits, pirates: sim.pirateCredits, flow: sim.itemFlow.get(AMMO) ?? 0 };
    sim.restockAmmo(drone);
    sim.restockAmmo(defender);
    sim.restockAmmo(pirate);
    expect(boxes(sim, drone)).toEqual([20, 20, 20]);
    expect(boxes(sim, defender)).toEqual([20, 20, 20]);
    expect(boxes(sim, pirate)).toEqual([20, 20, 20]);
    // The drone's owner paid 15; its own purse stayed shut.
    expect(sim.ship.credits).toBe(before.player - 15);
    expect(drone.credits).toBe(before.drone);
    // The defender's station paid itself: its account only gained the drone's 15.
    expect(home.account.credits).toBe(before.station + 15);
    expect(home.stock.get(AMMO)).toBeCloseTo(100 - 6, 9);
    // The pirate base's from nothing, booked in the ledger.
    expect(sim.pirateCredits).toBe(before.pirates - 15);
    expect((sim.itemFlow.get(AMMO) ?? 0) - before.flow).toBeCloseTo(3, 9);
  });
});

describe("where ammo comes from", () => {
  it("is made from part A by an ammo factory into its station's storage, and every station keeps a target", () => {
    const sim = homeSim(1, { ...QUIET });
    const home = sim.bases[0];
    expect(sim.goodsTarget(home, AMMO)).toBe(DEFAULTS.ammoTarget);
    const recipe = recipeFor(AMMO);
    expect(recipe?.inputs).toEqual([{ item: "partA", n: 1 }]);
    expect(recipe?.conditions.factory).toBe("ammo");
  });

  it("is made at Planet base and Ringside in the shipped world, and every station starts with some", async () => {
    const { shippedWorld } = await import("./designer/shipped");
    const { useLayout } = await import("./designer/link");
    const { linkTo } = await import("./profile/world");
    const { Sim } = await import("./sim");
    const sim = new Sim(2, { ...DEFAULTS, chatter: false });
    useLayout(shippedWorld(), linkTo(sim));
    sim.reset(2);
    sim.step();
    const named = (name: string) => sim.bases.find((base) => sim.baseName(base.id) === name)!;
    for (const name of ["Planet base", "Ringside"]) {
      const base = named(name);
      expect(base.factories.some((factory) => sim.factoryData(base, factory)?.kind === "ammo")).toBe(true);
    }
    for (const base of sim.bases) if (!sim.isHole(base)) expect(sim.stockOf(base, AMMO)).toBeGreaterThan(20);
    // Left to work, Planet base's ammo factory turns part A into boxes up to its target.
    const planet = named("Planet base");
    planet.stock.set(AMMO, 0);
    // In short runs, handing the worker a turn between them, as long runs here must.
    for (let i = 0; i < 5; i++) {
      run(sim, 5);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    // A box is 5 s of work at speed 1.
    expect(sim.stockOf(planet, AMMO)).toBeGreaterThanOrEqual(3);
  }, 120000);
});

describe("traffic and ammo", () => {
  it("sends a miner whose guns all went dry home, and keeps it waiting at a dock with none", () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, rockCount: 40 });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    // The player parked next to it, so it's flown.
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    expect(sim.consumedBy(ship)).toEqual([AMMO]);
    // It pays for its own boxes.
    ship.credits = 1000;
    // Out at the field, it runs dry: it breaks off for home.
    ship.x = ship.px = sim.field.x;
    ship.y = ship.py = sim.field.y;
    sim.devDrainAmmo(ship, 0);
    sim.step();
    expect(sim.outOfAmmo(ship)).toBe(true);
    expect(pilot.isHauling).toBe(true);
    // At a dock with no ammo, it waits there.
    sim.bases[0].stock.set(AMMO, 0);
    dockAt(sim, ship, sim.station);
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    run(sim, 5);
    expect(sim.isDocked(ship)).toBe(true);
    expect(pilot.task).toBe("waiting for ammo");
    // Once the store has some, it's restocked and goes back to work.
    sim.bases[0].stock.set(AMMO, 10);
    run(sim, 5);
    expect(boxes(sim, ship)).toEqual([20, 20, 20]);
    expect(pilot.task).not.toBe("waiting for ammo");
  });
});

describe("fighters and wrecks", () => {
  it("keeps a dry defender waiting at its station while it has none to take", () => {
    const sim = homeSim(1, { ...QUIET, defenders: 1 });
    const pilot = sim.fighters.find((each) => each.ship.faction === "defender")!;
    const { ship } = pilot;
    sim.bases[0].stock.set(AMMO, 0);
    dockAt(sim, ship, sim.station);
    // The player beside it, so it's flown.
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    sim.devDrainAmmo(ship, 0);
    run(sim, 20);
    expect(sim.isHome(ship)).toBe(true);
    expect(pilot.task).toBe("at home");
    sim.bases[0].stock.set(AMMO, 10);
    run(sim, 1);
    expect(boxes(sim, ship)).toEqual([20, 20, 20]);
  });

  it("gives a ship rebuilt at the yard its full boxes, whatever it owes", () => {
    const sim = homeSim(1, { ...QUIET, askHull: false });
    sim.ship.credits = 0;
    sim.devDrainAmmo(sim.ship, 0);
    // The hull gives out to a knock against nothing in particular.
    sim.ship.hull = 1;
    (sim as unknown as { wreckShip(ship: Ship, now: boolean): void }).wreckShip(sim.ship, true);
    run(sim, 120);
    expect(sim.down).toBeNull();
    expect(boxes(sim)).toEqual([20, 20, 20]);
  });
});

describe("saves", () => {
  it("keeps a box's rounds and the bay's settings", () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 27);
    sim.setCargoTweak(sim.ship, "keepAmmo", "5");
    sim.setCargoTweak(sim.ship, "sellOre", "off");
    const loaded = homeSim(1, { ...QUIET });
    roundTrip(sim, loaded);
    expect(boxes(loaded)).toEqual([7, 20]);
    expect(loaded.keepBoxes(loaded.ship)).toBe(5);
    expect(loaded.sellsOre(loaded.ship)).toBe(false);
  });

  it("gives every Gun 1 ship its full boxes when a save from before ammo loads", () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1 });
    // A save from before ammo: nobody carries boxes, and it says nothing of them.
    for (const ship of [sim.ship, sim.traffic[0].ship]) ship.hold = ship.hold.filter((placed) => placed.module.part !== AMMO);
    const snapshot = sim.snapshot.bind(sim);
    const old = Object.assign(Object.create(Object.getPrototypeOf(sim)) as Sim, sim, {
      snapshot: () => {
        const data = snapshot() as Record<string, unknown>;
        delete data.ammoStocked;
        return data;
      },
    });
    const into = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(old, into);
    expect(boxes(into)).toEqual([20, 20, 20]);
    expect(boxes(into, into.traffic[0].ship)).toEqual([20, 20, 20]);
    // A save that has them leaves them as they are.
    sim.devAmmo(sim.ship);
    sim.devDrainAmmo(sim.ship, 5);
    const again = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(sim, again);
    expect(boxes(again)).toEqual([5]);
  });
});
