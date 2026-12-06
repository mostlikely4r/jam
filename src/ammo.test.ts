import { afterEach, describe, expect, it } from "vitest";
import { devCard } from "./chart";
import { placeParts } from "./frameParts";
import { homeSim, homeStations } from "./home";
import { fullCharges, itemDef, recipeFor } from "./items";
import { partOf, type PartId } from "./parts";
import { roundTrip } from "./save";
import { SHIP } from "./pricing";
import { type Base, type Poi, type Report, type Ship, type Sim, type StationSpec, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { withoutAmmo, breathe, breatheNow } from "./testing";

afterEach(breathe);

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
  // The racer, with Gun 1.
  floaterStart: false,
};

async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.();
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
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

/** The rounds in each of a ship's guns' own boxes, in mount order (`docs/gun-box-plan.md`). */
function guns(sim: Sim, ship: Ship = sim.ship): number[] {
  return sim.gunsUsing(ship, AMMO).map(({ module }) => sim.loadedIn(module));
}

/** Steps the sim, collecting the player's events by type. */
function watch(sim: Sim, seconds: number): string[] {
  const events: string[] = [];
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    for (const event of sim.events) if (event.type !== "chatter") events.push(event.type);
    sim.events.length = 0;
  }
  return events;
}

const count = (events: string[], type: string): number => events.filter((each) => each === type).length;

describe("the ammo box", () => {
  it("is an item with charges, and both guns consume it", async () => {
    expect(partOf("gun1").consumes).toEqual({ item: "ammo", each: 1 });
    expect(partOf("gun2").consumes).toEqual({ item: "ammo", each: 1 });
    expect(fullCharges(AMMO, DEFAULTS)).toBe(DEFAULTS.ammoRounds);
    expect(fullCharges(ORE, DEFAULTS)).toBe(0);
  });

  it("comes to a new ship as a full box in each gun and two in the bay, its keep count", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, defenders: 1, pirates: 1 });
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([20, 20]);
    expect(sim.keepBoxes(sim.ship)).toBe(2);
    expect(sim.sellsOre(sim.ship)).toBe(true);
    expect(sim.chargesAboard(sim.ship)).toBe(60);
    expect(sim.bayCharges(sim.ship)).toBe(40);
    for (const ship of [sim.traffic[0].ship, ...sim.fighters.map((pilot) => pilot.ship)]) {
      if (sim.consumedBy(ship).length === 0) continue;
      expect(guns(sim, ship).every((rounds) => rounds === 20)).toBe(true);
      expect(boxes(sim, ship)).toEqual([20, 20]);
    }
    // Each bay box takes a cell from the ore's room; the gun's own takes none.
    const room = sim.cargoSpace(sim.ship);
    withoutAmmo(sim);
    expect(sim.cargoSpace(sim.ship)).toBe(room + 2);
  });
});

describe("the gun's own box", () => {
  it("gives each shot a round from the gun's box, never from the bay", async () => {
    const sim = outThere();
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(1);
    expect(guns(sim)).toEqual([19]);
    expect(boxes(sim)).toEqual([20, 20]);
    await run(sim, 0.3);
    expect(boxes(sim)).toEqual([20, 20]);
    expect(guns(sim)[0]).toBeLessThan(19);
    // Fired rounds leave the world, counted in boxes.
    expect(sim.itemFlow.get(AMMO)!).toBeCloseTo(-(60 - sim.chargesAboard(sim.ship)) / 20, 9);
  });

  it("reloads an empty gun from the bay's lowest box after a pause: no shot and no dry click meanwhile", async () => {
    const sim = outThere();
    const gun = sim.ship.fit.gun!;
    gun.loaded = 1;
    sim.ship.hold.find((placed) => placed.module.part === AMMO)!.module.charges = 5;
    const room = sim.cargoSpace(sim.ship);
    sim.controls.fire = true;
    // The last round goes, and the gun takes the box of 5 at once.
    const first = watch(sim, 2 * TICK);
    expect(count(first, "shot")).toBe(1);
    expect(count(first, "reload")).toBe(1);
    expect(sim.loadedIn(gun)).toBe(5);
    expect(boxes(sim)).toEqual([20]);
    expect(sim.cargoSpace(sim.ship)).toBe(room + 1);
    expect(sim.outOfAmmo(sim.ship)).toBe(false);
    // Through the reload it neither fires nor clicks.
    const meanwhile = watch(sim, DEFAULTS.reloadSeconds - 4 * TICK);
    expect(count(meanwhile, "shot")).toBe(0);
    expect(count(meanwhile, "dry")).toBe(0);
    expect(sim.reloadShare(sim.ship, "gun")).not.toBeNull();
    // Then it fires again from the box it took.
    const after = watch(sim, 0.3);
    expect(count(after, "shot")).toBeGreaterThan(0);
    expect(sim.reloadShare(sim.ship, "gun")).toBeNull();
    expect(sim.loadedIn(gun)).toBeLessThan(5);
  });

  it("gives the last box to the first gun to ask: the other is dry", async () => {
    const sim = outThere();
    // A second gun, on the tractor's mount for the test's sake.
    sim.ship.fit.tractor = { part: "gun2" as PartId, wear: 0 };
    withoutAmmo(sim);
    sim.placeInBay(sim.ship, AMMO);
    sim.ship.fit.gun!.loaded = 0;
    sim.ship.fit.tractor.loaded = 0;
    sim.step();
    expect(guns(sim)).toEqual([20, 0]);
    expect(boxes(sim)).toEqual([]);
    const mounts = sim.gunsUsing(sim.ship, AMMO).map(({ mount }) => mount);
    expect(sim.reloadShare(sim.ship, mounts[0])).not.toBeNull();
    expect(sim.reloadShare(sim.ship, mounts[1])).toBeNull();
  });

  it("doesn't fire with no rounds in the gun or the bay: a dry click at most at the gun's rate, and Out of ammo once as the last goes", async () => {
    const sim = outThere();
    withoutAmmo(sim);
    sim.ship.fit.gun!.loaded = 1;
    sim.controls.fire = true;
    const events = watch(sim, 1);
    expect(count(events, "shot")).toBe(1);
    expect(count(events, "outOfAmmo")).toBe(1);
    expect(count(events, "reload")).toBe(0);
    const dry = count(events, "dry");
    // A second's worth of the gun's own rate, less the one real shot.
    expect(dry).toBeGreaterThan(DEFAULTS.shotsPerSecond - 3);
    expect(dry).toBeLessThanOrEqual(DEFAULTS.shotsPerSecond);
    // Dry isn't damaged: the gun still works, it just has nothing to fire.
    expect(sim.ship.parts.has("gun1")).toBe(true);
    expect(sim.outOfAmmo(sim.ship)).toBe(true);
    expect(sim.ship.fit.gun!.wear).toBe(0);
  });

  it("makes Gun 2 consume a round a shot too", async () => {
    const sim = outThere({ floaterStart: true });
    expect(sim.ship.fit.gun!.part).toBe("gun2");
    expect(sim.consumedBy(sim.ship)).toEqual([AMMO]);
    expect(guns(sim)).toEqual([20]);
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(1);
    expect(guns(sim)).toEqual([19]);
  });

  it("never stops a gun that consumes nothing", async () => {
    const was = partOf("gun1").consumes;
    delete partOf("gun1").consumes;
    try {
      const sim = outThere();
      expect(sim.consumedBy(sim.ship)).toEqual([]);
      expect(boxes(sim)).toEqual([]);
      expect(sim.outOfAmmo(sim.ship)).toBe(false);
      sim.controls.fire = true;
      sim.step();
      expect(sim.shots.length).toBe(1);
    } finally {
      partOf("gun1").consumes = was;
    }
  });
});

describe("buying rounds", () => {
  it("fills the gun's box first, then the lowest box in the bay, then adds a full one, and stops at the bay's room", async () => {
    const sim = docked();
    sim.ship.fit.gun!.loaded = 12;
    sim.ship.hold.find((placed) => placed.module.part === AMMO)!.module.charges = 12;
    const credits = sim.ship.credits;
    // 8 rounds of a box of 20 that costs 5: 2 credits.
    expect(sim.nextRoundsBuy(sim.ship, AMMO)).toEqual({ into: "gun", rounds: 8 });
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([12, 20]);
    expect(sim.ship.credits).toBe(credits - 2);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(100 - 8 / 20, 9);
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(boxes(sim)).toEqual([20, 20]);
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(boxes(sim)).toEqual([20, 20, 20]);
    expect(sim.ship.credits).toBe(credits - 9);
    // The bay fills up, and then there's no more room.
    while (sim.buyRounds(sim.ship));
    expect(sim.buyRefused).toBe("No room in your bay");
    expect(sim.cargoSpace(sim.ship)).toBeLessThanOrEqual(2);
    // Ammo is the dock's service (`docs/starter-system-plan.md`, step 8): short of a box's worth,
    // or below zero, it still buys the whole box, on credit.
    withoutAmmo(sim);
    sim.ship.credits = 3;
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(boxes(sim)).toEqual([20]);
    expect(sim.ship.credits).toBe(3 - 5);
    expect(sim.buyRounds(sim.ship)).toBe(true);
    expect(sim.ship.credits).toBe(3 - 10);
  });

  it("sells a box back for the rounds left in it, into the store as that share of a box", async () => {
    const sim = docked(0);
    const index = sim.ship.hold.findIndex((placed) => placed.module.part === AMMO);
    sim.ship.hold[index].module.charges = 10;
    const credits = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "hold", index })).toBe(true);
    // Half a box of worth 5, at the station's buy share.
    expect(sim.ship.credits - credits).toBe(Math.round(5 * DEFAULTS.goodsBuyShare * 0.5));
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(0.5, 9);
  });

  it("sells a gun with the rounds in its box: paid for them, and they go into the store", async () => {
    const sim = docked(0);
    const empty = sim.moduleValue({ part: "gun2" as PartId, wear: 0 }, sim.bases[0]);
    const half = sim.moduleValue({ part: AMMO, wear: 0, charges: 10 }, sim.bases[0]);
    expect(sim.moduleValue({ part: "gun2" as PartId, wear: 0, loaded: 10 }, sim.bases[0])).toBe(empty + half);
    const spot = sim.holdSpotFor(sim.ship, { part: "gun2" as PartId, wear: 0, loaded: 10 })!;
    sim.ship.hold.push(spot);
    const credits = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "hold", index: sim.ship.hold.length - 1 })).toBe(true);
    expect(sim.ship.credits - credits).toBe(empty + half);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(0.5, 9);
  });
});

describe("the bay's settings and the dock", () => {
  it("keeps the ore aboard with Sell ore off, and restocks the gun and the boxes anyway", async () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 30);
    expect(sim.setCargoTweak(sim.ship, "sellOre", "off")).toBe(true);
    sim.placeInBay(sim.ship, ORE, 2);
    await run(sim, 1);
    expect(sim.oreIn(sim.ship)).toBe(2);
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([20, 20]);
  });

  it("tops a part-used gun up first, then the bay to its keep count, and never sells an extra box", async () => {
    const sim = docked();
    sim.ship.fit.gun!.loaded = 4;
    sim.ship.hold = sim.ship.hold.filter((placed, i, all) => placed.module.part !== AMMO || all.findIndex((each) => each.module.part === AMMO) === i);
    expect(boxes(sim)).toEqual([20]);
    const credits = sim.ship.credits;
    await run(sim, 0.2);
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([20, 20]);
    // 16 + 20 rounds at a quarter credit each.
    expect(sim.ship.credits).toBe(credits - 9);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(100 - 36 / 20, 9);
    sim.placeInBay(sim.ship, AMMO);
    expect(boxes(sim)).toEqual([20, 20, 20]);
    await run(sim, 0.2);
    expect(boxes(sim)).toEqual([20, 20, 20]);
    // Keep 0: the guns fill and the bay stays free for ore.
    expect(sim.setCargoTweak(sim.ship, "keepAmmo", "0")).toBe(true);
    withoutAmmo(sim);
    sim.ship.fit.gun!.loaded = 5;
    await run(sim, 0.2);
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([]);
    expect(sim.setCargoTweak(sim.ship, "keepAmmo", "4")).toBe(false);
  });

  it("restocks only once the ore to sell is gone", async () => {
    const sim = docked();
    sim.devDrainAmmo(sim.ship, 0);
    sim.placeInBay(sim.ship, ORE, 5);
    // The first tick sells a little of the ore; the boxes wait for the rest.
    sim.step();
    expect(sim.oreIn(sim.ship)).toBeGreaterThan(0);
    expect(guns(sim)).toEqual([0]);
    expect(boxes(sim)).toEqual([]);
    await run(sim, 2);
    expect(sim.oreIn(sim.ship)).toBe(0);
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([20, 20]);
  });

  it("restocks only what the store holds, the gun first, and on credit", async () => {
    const sim = docked(1.5);
    sim.devDrainAmmo(sim.ship, 0);
    await run(sim, 0.2);
    expect(sim.chargesAboard(sim.ship)).toBe(30);
    expect(guns(sim)).toEqual([20]);
    expect(sim.stockOf(sim.bases[0], AMMO)).toBeCloseTo(0, 9);
    const poor = docked();
    poor.devDrainAmmo(poor.ship, 0);
    poor.ship.credits = 3;
    await run(poor, 0.2);
    // 3 credits are no limit: ammo comes on credit (`docs/starter-system-plan.md`, step 8).
    expect(guns(poor)).toEqual([20]);
    expect(poor.ship.credits).toBeLessThan(0);
  });

  it("is paid for by the ship, a drone's owner, a defender itself and the pirate base", async () => {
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
    // A full ship: a box in each gun and two in the bay, a quarter credit a round.
    const rounds = (ship: Ship): number => (guns(sim, ship).length + 2) * 20;
    const before = { player: sim.ship.credits, drone: drone.credits, defender: defender.credits, station: home.account.credits, pirates: sim.pirateCredits, flow: sim.itemFlow.get(AMMO) ?? 0 };
    sim.restockAmmo(drone);
    sim.restockAmmo(defender);
    sim.restockAmmo(pirate);
    for (const ship of [drone, defender, pirate]) {
      expect(guns(sim, ship).every((each) => each === 20)).toBe(true);
      expect(boxes(sim, ship)).toEqual([20, 20]);
    }
    // The drone's owner paid; its own purse stayed shut.
    expect(sim.ship.credits).toBe(before.player - rounds(drone) / 4);
    expect(drone.credits).toBe(before.drone);
    // A defender pays out of its own account (`docs/starter-system-plan.md`, step 7): the station gained both.
    expect(defender.credits).toBe(before.defender - rounds(defender) / 4);
    expect(home.account.credits).toBe(before.station + rounds(drone) / 4 + rounds(defender) / 4);
    expect(home.stock.get(AMMO)).toBeCloseTo(100 - (rounds(drone) + rounds(defender)) / 20, 9);
    // The pirate base's from nothing, booked in the ledger.
    expect(sim.pirateCredits).toBe(before.pirates - rounds(pirate) / 4);
    expect((sim.itemFlow.get(AMMO) ?? 0) - before.flow).toBeCloseTo(rounds(pirate) / 20, 9);
  });
});

describe("where ammo comes from", () => {
  it("is made from parts by an ammo factory into its station's storage, and every station keeps a target", async () => {
    const sim = homeSim(1, { ...QUIET });
    const home = sim.bases[0];
    expect(sim.goodsTarget(home, AMMO)).toBe(DEFAULTS.ammoTarget);
    const recipe = recipeFor(AMMO);
    // What it's made from is the items file's to say (steel, today): only that it's made of parts.
    expect(recipe?.inputs.length).toBeGreaterThan(0);
    for (const each of recipe?.inputs ?? []) expect(itemDef(each.item)?.type).toBe("part");
    expect(recipe?.conditions.factory).toBe("ammo");
  });

  // The shipped world is the designer's to change: which stations make ammo, and how much they hold, is theirs.
  it("is made somewhere in the shipped world", async () => {
    const { shippedWorld } = await import("./designer/shipped");
    const { useLayout } = await import("./designer/link");
    const { linkTo } = await import("./profile/world");
    const { Sim } = await import("./sim");
    const sim = new Sim(2, { ...DEFAULTS, chatter: false });
    useLayout(shippedWorld(), linkTo(sim));
    sim.reset(2);
    sim.step();
    const makesAmmo = (base: Base) => base.factories.some((factory) => sim.factoryData(base, factory)?.kind === "ammo");
    const planet = sim.bases.find(makesAmmo);
    expect(planet, "a station with an ammo factory").toBeDefined();
    // Left to work, its ammo factory turns its input into boxes.
    if (!planet) return;
    planet.stock.set(AMMO, 0);
    // In short runs, handing the worker a turn between them, as long runs here must.
    for (let i = 0; i < 5; i++) {
      await run(sim, 5);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    // A box is 5 s of work at speed 1.
    expect(sim.stockOf(planet, AMMO)).toBeGreaterThanOrEqual(3);
  }, 120000);
});

describe("traffic and ammo", () => {
  it("sends a miner whose guns all went dry home, and keeps it waiting at a dock with none", async () => {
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
    await run(sim, 5);
    expect(sim.isDocked(ship)).toBe(true);
    expect(pilot.task).toBe("waiting for ammo");
    // Once the store has some, it's restocked and goes back to work.
    sim.bases[0].stock.set(AMMO, 10);
    await run(sim, 5);
    expect(guns(sim, ship)).toEqual([20]);
    expect(boxes(sim, ship)).toEqual([20, 20]);
    expect(pilot.task).not.toBe("waiting for ammo");
  });

  it("keeps a miner that's only reloading at its work", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, rockCount: 40 });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    ship.x = ship.px = sim.field.x;
    ship.y = ship.py = sim.field.y;
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    ship.fit.gun!.loaded = 0;
    sim.step();
    expect(sim.reloadShare(ship, "gun")).not.toBeNull();
    expect(sim.outOfAmmo(ship)).toBe(false);
    expect(pilot.isHauling).toBe(false);
  });
});

describe("fighters and wrecks", () => {
  it("keeps a dry defender waiting at its station while it has none to take", async () => {
    const sim = homeSim(1, { ...QUIET, defenders: 1 });
    const pilot = sim.fighters.find((each) => each.ship.faction === "defender")!;
    const { ship } = pilot;
    sim.bases[0].stock.set(AMMO, 0);
    dockAt(sim, ship, sim.station);
    // The player beside it, so it's flown.
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    sim.devDrainAmmo(ship, 0);
    await run(sim, 20);
    expect(sim.isHome(ship)).toBe(true);
    expect(pilot.task).toBe("at home");
    sim.bases[0].stock.set(AMMO, 10);
    await run(sim, 1);
    expect(guns(sim, ship).every((each) => each === 20)).toBe(true);
    expect(boxes(sim, ship)).toEqual([20, 20]);
  });

  it("sends a dry defender home rather than to a call it can't answer", async () => {
    const sim = homeSim(1, { ...QUIET, defenders: 1, trafficRacers: 1 });
    const pilot = sim.fighters.find((each) => each.ship.faction === "defender")!;
    const { ship } = pilot;
    const caller = sim.traffic[0].ship;
    // Out at the field, guns dry, next to a ship calling for help near its base.
    ship.x = ship.px = sim.field.x;
    ship.y = ship.py = sim.field.y;
    caller.x = caller.px = ship.x + 200;
    caller.y = caller.py = ship.y;
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    sim.devDrainAmmo(ship, 0);
    sim.distress = { ship: caller, age: 0 };
    sim.step();
    expect(sim.outOfAmmo(ship)).toBe(true);
    expect(pilot.task).toBe("heading home");
    expect(pilot.isHeadingHome).toBe(true);
  });

  it("gives a ship rebuilt at the yard its full boxes, whatever it owes", async () => {
    const sim = homeSim(1, { ...QUIET, askHull: false });
    sim.ship.credits = 0;
    sim.devDrainAmmo(sim.ship, 0);
    // The hull gives out to a knock against nothing in particular.
    sim.ship.hull = 1;
    (sim as unknown as { wreckShip(ship: Ship, now: boolean): void }).wreckShip(sim.ship, true);
    await run(sim, 120);
    expect(sim.down).toBeNull();
    expect(guns(sim)).toEqual([20]);
    expect(boxes(sim)).toEqual([20, 20]);
  });
});

/** A sim whose snapshot leaves out the given flags, as a save from before them would. */
function olderSave(sim: Sim, ...flags: string[]): Sim {
  const snapshot = sim.snapshot.bind(sim);
  return Object.assign(Object.create(Object.getPrototypeOf(sim)) as Sim, sim, {
    snapshot: () => {
      const data = snapshot() as Record<string, unknown>;
      for (const flag of flags) delete data[flag];
      return data;
    },
  });
}

describe("saves", () => {
  it("keeps a gun's rounds, a box's rounds and the bay's settings", async () => {
    const sim = docked();
    sim.ship.fit.gun!.loaded = 7;
    sim.ship.hold.find((placed) => placed.module.part === AMMO)!.module.charges = 12;
    sim.setCargoTweak(sim.ship, "keepAmmo", "5");
    sim.setCargoTweak(sim.ship, "sellOre", "off");
    const loaded = homeSim(1, { ...QUIET });
    roundTrip(sim, loaded);
    expect(guns(loaded)).toEqual([7]);
    expect(boxes(loaded)).toEqual([12, 20]);
    expect(loaded.keepBoxes(loaded.ship)).toBe(5);
    expect(loaded.sellsOre(loaded.ship)).toBe(false);
  });

  it("moves the lowest bay box into each gun when a save from before guns held boxes loads", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1 });
    // A version 20 save: no gun holds a box, three in the bay, the lowest part used.
    for (const ship of [sim.ship, sim.traffic[0].ship]) {
      delete ship.fit.gun!.loaded;
      ship.hold.push(sim.holdSpotFor(ship, { part: AMMO, wear: 0, charges: 9 })!);
    }
    expect(boxes(sim)).toEqual([9, 20, 20]);
    const into = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(olderSave(sim, "gunBoxes"), into);
    expect(guns(into)).toEqual([9]);
    expect(boxes(into)).toEqual([20, 20]);
    expect(guns(into, into.traffic[0].ship)).toEqual([9]);
    expect(boxes(into, into.traffic[0].ship)).toEqual([20, 20]);
    // A ship with no box left over has an empty gun, until its next dock.
    withoutAmmo(sim);
    const bare = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(olderSave(sim, "gunBoxes"), bare);
    expect(guns(bare)).toEqual([0]);
    expect(sim.chargesAboard(sim.ship)).toBe(0);
  });

  it("gives every ship with a gun that consumes its full boxes when a save from before ammo loads", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1 });
    // A save from before ammo: nobody carries boxes, and it says nothing of them.
    for (const ship of [sim.ship, sim.traffic[0].ship]) {
      ship.hold = ship.hold.filter((placed) => placed.module.part !== AMMO);
      delete ship.fit.gun!.loaded;
    }
    const into = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(olderSave(sim, "ammoStocked", "gunBoxes"), into);
    expect(guns(into)).toEqual([20]);
    expect(boxes(into)).toEqual([20, 20]);
    expect(guns(into, into.traffic[0].ship)).toEqual([20]);
    expect(boxes(into, into.traffic[0].ship)).toEqual([20, 20]);
    // A save that has them leaves them as they are.
    sim.devAmmo(sim.ship);
    sim.devDrainAmmo(sim.ship, 5);
    const again = homeSim(1, { ...QUIET, trafficRacers: 1 });
    roundTrip(sim, again);
    expect(guns(again)).toEqual([0]);
    expect(boxes(again)).toEqual([5]);
  });
});

// Slice 2 (`docs/ammo-plan.md`, steps 5 and 6): a miner that gets no ammo at its dock takes another
// job, else moves for good to a station that has some, else waits; records the same, out of view.

/** Parks the player's ship, and so the camera, far out from the field. */
function parkAway(sim: Sim): void {
  const out = Math.hypot(sim.field.x, sim.field.y) || 1;
  sim.ship.x = sim.ship.px = sim.field.x + (sim.field.x / out) * 40000;
  sim.ship.y = sim.ship.py = sim.field.y + (sim.field.y / out) * 40000;
  sim.ship.vx = sim.ship.vy = 0;
}

/** The radio lines said since the last call, by text. */
function said(sim: Sim): string[] {
  const texts = sim.events.flatMap((event) => (event.type === "chatter" ? [event.text] : []));
  sim.events.length = 0;
  return texts;
}

/** A dock stop due now, for a record at the ship's place. */
function dockStop(sim: Sim, ship: Ship, base: Base): NonNullable<Sim["traffic"][number]["record"]> {
  const at = { x: ship.x, y: ship.y };
  return { goal: "dock", target: base.id, stage: "travel", depart: sim.now, arrive: sim.now, path: [at], aim: at };
}

/**
 * Home and Ringside a little way round the orbit, each with a shop, and home's one racer docked
 * at home, dry, with credits. Home holds no ammo; Ringside holds `elsewhere` boxes.
 */
function shortage(elsewhere = 30, tuning: Partial<typeof QUIET> = {}): { sim: Sim; home: Base; other: Base; pilot: Sim["traffic"][number] } {
  const sim = homeSim(1, { ...QUIET, trafficRacers: 1, chatter: true, fieldOrbitRadius: 60000, fieldOrbitPeriod: 10800, ...tuning });
  const phase = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
  const ringside: StationSpec = {
    id: "other:0",
    name: "Ringside",
    rotationPeriod: 300,
    orbits: [{ radius: 60000, period: 10800, phase: phase + 0.05, sign: 1 }],
    carryFull: 2000,
    carryNone: 6000,
    parts: placeParts({ shipyard: true }),
  };
  sim.applyLayout(undefined, homeStations(sim, ringside));
  const [home, other] = sim.bases;
  home.stock.set(AMMO, 0);
  other.stock.set(AMMO, elsewhere);
  const pilot = sim.traffic[0];
  const { ship } = pilot;
  ship.credits = 2000;
  sim.devDrainAmmo(ship, 0);
  sim.setOre(ship, 0);
  dockAt(sim, ship, home.body);
  // The player beside it, so it's flown.
  sim.ship.x = sim.ship.px = ship.x + 300;
  sim.ship.y = sim.ship.py = ship.y;
  sim.events.length = 0;
  return { sim, home, other, pilot };
}

/** Steps the sim with the player kept beside `ship`, so it stays flown. */
function besideIt(sim: Sim, ship: Ship, seconds: number, until?: () => boolean): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.ship.x = sim.ship.px = ship.x + 300;
    sim.ship.y = sim.ship.py = ship.y;
    sim.ship.vx = ship.vx;
    sim.ship.vy = ship.vy;
    sim.step();
    if (until?.()) return;
  }
}

describe("no ammo at the dock", () => {
  it("takes a trade run first, and keeps its home", async () => {
    // Quotes from stock, so a glut and a shortage make a margin.
    const { sim, home, other, pilot } = shortage(30, { quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull });
    // Ringside glutted with a part, home without: a trade its news knows of.
    const PART_A = "carbonFibre" as PartId;
    other.stock.set(PART_A, 300);
    home.stock.set(PART_A, 0);
    const news = (base: Base): Report => ({
      base: base.id,
      item: PART_A,
      price: sim.price(sim.at(base), SHIP, PART_A),
      buys: sim.buysHere(base, PART_A) ? sim.price(SHIP, sim.at(base), PART_A) : 0,
      seen: sim.now,
    });
    pilot.ship.news = [news(other), news(home)];
    expect(sim.bestTrade(pilot)).not.toBeNull();
    sim.step();
    expect(pilot.trading).not.toBeNull();
    expect(pilot.ship.home).toBe(home.id);
    expect(home.moved.out).toBe(0);
    // A trade needs no gun: dry, it sets off on it rather than heading home or waiting.
    besideIt(sim, pilot.ship, 5);
    expect(sim.isDocked(pilot.ship)).toBe(false);
    expect(pilot.trading).not.toBeNull();
  });

  it("with no job, moves for good to the nearest station with ammo, says so, and restocks there", async () => {
    const { sim, home, other, pilot } = shortage();
    sim.step();
    expect(pilot.ship.home).toBe(other.id);
    expect(pilot.movedFrom).toEqual([home.id]);
    expect(pilot.working).toBe(sim.ownField(pilot.ship).id);
    expect([home.moved, other.moved]).toEqual([
      { in: 0, out: 1 },
      { in: 1, out: 0 },
    ]);
    expect(said(sim)).toContain("No rounds left here. I'm off to Ringside.");
    expect(devCard(sim, home)!.notes).toContain("Miners moved: 0 in, 1 out");
    // It flies to its new home, where the service ring fills its gun and its bay.
    besideIt(sim, pilot.ship, 300, () => sim.stopAt(pilot.ship) === other && !sim.outOfAmmo(pilot.ship));
    expect(sim.stopAt(pilot.ship)).toBe(other);
    expect(guns(sim, pilot.ship)).toEqual([20]);
    expect(boxes(sim, pilot.ship)).toEqual([20, 20]);
    expect(pilot.ship.home).toBe(other.id);
  }, 60000);

  it("waits at home with nowhere to go, asking again, and moves once a station has some", async () => {
    const { sim, home, other, pilot } = shortage(0);
    besideIt(sim, pilot.ship, 2);
    expect(pilot.ship.home).toBe(home.id);
    expect(sim.dockedAt(pilot.ship)).toBe(home.body);
    expect(pilot.task).toBe("waiting for ammo");
    // Not every tick: a few seconds on.
    other.stock.set(AMMO, 10);
    besideIt(sim, pilot.ship, 1);
    expect(pilot.ship.home).toBe(home.id);
    besideIt(sim, pilot.ship, 5);
    expect(pilot.ship.home).toBe(other.id);
  });

  it("never moves beyond its tank's reach, nor back to a station it left", async () => {
    // Fuel comes on credit (`docs/starter-system-plan.md`, step 8): a dock with none is what limits it.
    const far = shortage(30, { fuel: true, fuelStationTarget: 0 });
    far.pilot.ship.fuel = 0.001;
    far.pilot.ship.tankFuel = {};
    far.sim.step();
    expect(far.pilot.ship.home).toBe(far.home.id);
    const back = shortage();
    back.pilot.movedFrom = [back.other.id];
    back.sim.step();
    expect(back.pilot.ship.home).toBe(back.home.id);
  });

  it("gives a tow ship a block job first, which needs no gun", async () => {
    const { sim, home, pilot } = shortage(30, { depositPrice: 1000, depositParts: 20, depositBuildRate: 100, depositGap: 300, stationStartParts: 1000, stationReserveParts: 0, stationStorage: 100000 });
    // A funded deposit, its first blocks waiting at home's pad.
    const away = { x: sim.ship.x, y: sim.ship.y };
    dockAt(sim, sim.ship, home.body);
    sim.ship.credits = 100000;
    expect(sim.fundBlueprint(sim.ship, "deposit")).toBe(true);
    // Armed meanwhile, so nothing moves it yet.
    sim.devAmmo(pilot.ship);
    await run(sim, 1);
    expect(pilot.ship.home).toBe(home.id);
    expect(home.blocks.length).toBeGreaterThan(0);
    sim.ship.x = sim.ship.px = away.x;
    sim.ship.y = sim.ship.py = away.y;
    pilot.towShip = true;
    sim.devSet(pilot.ship, "towControl", true);
    sim.devSet(pilot.ship, "clamp", true);
    sim.devDrainAmmo(pilot.ship, 0);
    sim.setOre(pilot.ship, 0);
    dockAt(sim, pilot.ship, home.body);
    pilot.ammoCheckAt = null;
    sim.step();
    expect(sim.blockJobFor(pilot.ship)).not.toBeNull();
    expect(pilot.ship.home).toBe(home.id);
    expect(home.moved.out).toBe(0);
  });

  it("never moves a drone or a defender: they wait", async () => {
    const { sim, home } = shortage(30, { testDrones: 1, defenders: 1 });
    const drone = sim.drones[0];
    const defender = sim.fighters.find((each) => each.ship.faction === "defender")!;
    for (const ship of [drone.ship, defender.ship]) {
      sim.devDrainAmmo(ship, 0);
      sim.setOre(ship, 0);
      dockAt(sim, ship, home.body);
    }
    const homes = [drone.ship.home, defender.ship.home];
    for (let i = 0; i < Math.round(8 / TICK); i++) {
      sim.ship.x = sim.ship.px = drone.ship.x + 300;
      sim.ship.y = sim.ship.py = drone.ship.y;
      sim.step();
    }
    expect([drone.ship.home, defender.ship.home]).toEqual(homes);
    expect(drone.task).toBe("waiting for ammo");
    expect(sim.dockedAt(drone.ship)).toBe(home.body);
  });
});

describe("ammo out of view", () => {
  it("charges a record's mining stay the rounds flown traffic fires for that ore", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, rockCount: 40, trafficRecords: true });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    parkAway(sim);
    for (let i = 0; i < Math.round(600 / TICK) && pilot.record?.stage !== "mining"; i++) {
      parkAway(sim);
      sim.step();
    }
    expect(pilot.record?.stage).toBe("mining");
    const ore = sim.oreIn(ship);
    const rounds = sim.chargesAboard(ship);
    const loaded = guns(sim, ship)[0];
    const flow = sim.itemFlow.get(AMMO) ?? 0;
    pilot.record!.arrive = sim.now;
    parkAway(sim);
    sim.step();
    const mined = sim.oreIn(ship) - ore;
    expect(mined).toBeGreaterThan(0);
    const spent = Math.min(rounds, Math.round(mined * DEFAULTS.recordShotsPerOre));
    expect(rounds - sim.chargesAboard(ship)).toBe(spent);
    // The gun's own box first.
    expect(guns(sim, ship)[0]).toBe(Math.max(0, loaded - spent));
    expect((sim.itemFlow.get(AMMO) ?? 0) - flow).toBeCloseTo(-spent / 20, 9);
  }, 60000);

  it("restocks a record at its dock visit from real boxes, and a dry one there moves by the same rule", async () => {
    const { sim, home, other, pilot } = shortage(30, { trafficRecords: true });
    // Armed while it becomes a record, so nothing moves it yet.
    sim.devAmmo(pilot.ship);
    parkAway(sim);
    await run(sim, 2, () => parkAway(sim));
    expect(pilot.ship.home).toBe(home.id);
    expect(pilot.record).not.toBeNull();
    sim.devDrainAmmo(pilot.ship, 0);
    sim.setOre(pilot.ship, 0);
    pilot.record = dockStop(sim, pilot.ship, home);
    home.stock.set(AMMO, 1);
    sim.events.length = 0;
    parkAway(sim);
    sim.step();
    // It took home's last box, really: 20 rounds into its gun, none left in the store, and back to work.
    expect(guns(sim, pilot.ship)).toEqual([20]);
    expect(sim.stockOf(home, AMMO)).toBeCloseTo(0, 9);
    expect(pilot.ship.home).toBe(home.id);
    expect(pilot.task).not.toBe("waiting for ammo");
    // Dry again, at a home with none: it moves to Ringside, saying nothing out of earshot, and flies there.
    sim.devDrainAmmo(pilot.ship, 0);
    pilot.record = dockStop(sim, pilot.ship, home);
    parkAway(sim);
    sim.step();
    expect(pilot.ship.home).toBe(other.id);
    expect(home.moved.out).toBe(1);
    expect(said(sim).filter((line) => line.includes("Ringside") || line === "Copy, safe flight.")).toEqual([]);
    expect(pilot.record!.goal).toBe("dock");
    expect(pilot.record!.target).toBe(other.id);
  }, 60000);

  it("keeps a dry defender record at its station until the store has some", async () => {
    const sim = homeSim(1, { ...QUIET, defenders: 1 });
    const pilot = sim.fighters.find((each) => each.ship.faction === "defender")!;
    const { ship } = pilot;
    const home = sim.bases[0];
    parkAway(sim);
    await run(sim, 2, () => parkAway(sim));
    expect(pilot.record).not.toBeNull();
    home.stock.set(AMMO, 0);
    sim.devDrainAmmo(ship, 0);
    const at = { x: ship.x, y: ship.y };
    pilot.record = { goal: "home", target: home.id, stage: "travel", depart: sim.now, arrive: sim.now, path: [at], aim: at };
    parkAway(sim);
    sim.step();
    expect(pilot.record!.goal).toBe("home");
    expect(pilot.task).toBe("at home");
    expect(pilot.record!.arrive - sim.now).toBeGreaterThan(1);
    // A few visits on, still none: still home.
    await run(sim, 12, () => parkAway(sim));
    expect(pilot.record!.goal).toBe("home");
    // Once the store has some, its next visit restocks it and it goes back out.
    home.stock.set(AMMO, 10);
    await run(sim, 6, () => parkAway(sim));
    expect(guns(sim, ship)).toEqual([20]);
    expect(pilot.task).not.toBe("at home");
  }, 60000);

  it("keeps a dry record with nowhere to go waiting at its home's dock, visiting again", async () => {
    const { sim, home, pilot } = shortage(0, { trafficRecords: true });
    parkAway(sim);
    await run(sim, 2, () => parkAway(sim));
    sim.devDrainAmmo(pilot.ship, 0);
    sim.setOre(pilot.ship, 0);
    pilot.record = dockStop(sim, pilot.ship, home);
    parkAway(sim);
    sim.step();
    expect(pilot.task).toBe("waiting for ammo");
    expect(pilot.record!.goal).toBe("dock");
    expect(pilot.record!.target).toBe(home.id);
    expect(pilot.record!.arrive - sim.now).toBeGreaterThan(1);
    expect(pilot.record!.arrive - sim.now).toBeLessThan(10);
    // Once home has some, its next visit restocks it and it goes back to work.
    home.stock.set(AMMO, 5);
    await run(sim, 10, () => parkAway(sim));
    expect(sim.chargesAboard(pilot.ship)).toBeGreaterThan(0);
    expect(pilot.task).not.toBe("waiting for ammo");
  }, 60000);
});
