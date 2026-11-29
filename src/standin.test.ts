import { afterEach, describe, expect, it } from "vitest";
import { devCard } from "./chart";
import { MOON_PORT_PARTS } from "./designer/recipes";
import { placeParts } from "./frameParts";
import { homeFields, homeSim, homeStations } from "./home";
import { blueprintItemId, hullBlueprintFor, hullBlueprintId, itemDef, itemsFileNow, moduleIds, recipeFor, useItemsFile, type ItemsFile } from "./items";
import { HULL_INFO, shipModels } from "./fitting";
import { SHIP_MODELS, type PartId } from "./parts";
import { PROGRAMS } from "./programs";
import { worth } from "./pricing";
import { roundTrip } from "./save";
import { type Base, type FieldSpec, type Poi, type Ship, Sim, type StationSpec, TICK } from "./sim";
import { type LanePilot } from "./pilot";
import { withOreFactory } from "./testing";
import { DEFAULTS } from "./tuning";

// Recipes and factories, slice 2 (`docs/recipes-factories-plan.md`, steps 3-6): blueprints as
// items, the hole, the hub gone, and blocks as items. B1's stand-in route is gone: lane haulers
// (`docs/lanes-prices-plan.md`, step 3) carry what it carried, tested here on B1's world.

// Long runs never give the worker a turn of the event loop otherwise (see pilot.test.ts).
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const PLAIN = "ore" as PartId;
const PART_A = "partA" as PartId;

const WORLD = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  stationUnlocks: true,
  stationCashBuffer: 1e9,
  tradeChance: 0,
  rockCount: 40,
  fieldOrbitRadius: 60000,
  fieldOrbitPeriod: 10800,
  stationStartParts: 1000,
  stationStorage: 100000,
  stationReserveParts: 0,
};

const FAR = 2.4;
const EVERY_MODULE = moduleIds();

/**
 * Home, a factory station far round the orbit (with an ore factory unless `factory` is false),
 * and a hole just past it that makes fuel and every blueprint, at `holeSpeed`.
 */
function world(
  tuning: Partial<typeof WORLD> = {},
  { factory = true, holeSpeed = 1, outpost = {} }: { factory?: boolean; holeSpeed?: number; outpost?: Parameters<typeof placeParts>[0] } = {},
): { sim: Sim; outpost: Poi; port: Poi } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
  const orbit = (apart: number) => [{ radius: 60000, period: 10800, phase: home + apart, sign: 1 as const }];
  const field: FieldSpec = {
    id: "far:0",
    name: "Far",
    radius: 3000,
    rocks: 40,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: 2000,
    carryNone: 8000,
    rotationPeriod: 0,
    orbits: orbit(FAR),
  };
  const station = (id: string, name: string, apart: number, parts: StationSpec["parts"]): StationSpec => ({
    id,
    name,
    rotationPeriod: 300,
    orbits: orbit(FAR + apart),
    carryFull: 2000,
    carryNone: 6000,
    parts,
  });
  const made = station("outpost:0", "Factory base", 0.12, placeParts({ shipyard: true, unlocked: EVERY_MODULE, ...outpost }));
  const hole = JSON.parse(JSON.stringify(MOON_PORT_PARTS));
  hole.workshop.speed = holeSpeed;
  // Every station here starts with a thousand part A: room for those too.
  hole.storage.cells = 100000;
  const specs = [factory ? withOreFactory(made) : made, station("port:0", "Moon port", 0.2, hole)];
  sim.applyLayout(homeFields(sim, field), homeStations(sim, ...specs));
  return { sim, outpost: sim.bases[1].body, port: sim.bases[2].body };
}

function dockAt(sim: Sim, ship: Ship, station: Poi): void {
  const dock = sim.dockPoint(false, station);
  ship.x = ship.px = dock.x;
  ship.y = ship.py = dock.y;
  ship.vx = ship.vy = 0;
}

function run(sim: Sim, seconds: number, until?: () => boolean): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (until?.()) return;
  }
}

describe("blueprint items", () => {
  it("puts the modules a station starts out selling in its storage as blueprint items, and sells only those", () => {
    const { sim } = world({}, { outpost: { unlocked: ["gun2"] } });
    const base = sim.bases[1];
    expect(sim.stockOf(base, blueprintItemId("gun2") as PartId)).toBe(1);
    expect(sim.holdsBlueprint(base, "gun2")).toBe(true);
    expect(sim.unlocked("gun2", base)).toBe(true);
    expect(sim.unlocked("reverse", base)).toBe(false);
    // The blueprint isn't used up: a station with it takes it away, and it no longer sells it.
    base.stock.delete(blueprintItemId("gun2") as PartId);
    expect(sim.unlocked("gun2", base)).toBe(false);
  });

  it("at a station no lane serves, arrives at once, out of nothing, as it always has", () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { unlocked: [], wanted: ["reverse"] } });
    const base = sim.bases[1];
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    run(sim, 0.1);
    expect(sim.fetchedByLane(base, blueprintItemId("reverse") as PartId)).toBe(false);
    const stationCredits = base.account.credits;
    expect(sim.fundBlueprint(ship, "reverse")).toBe(true);
    expect(base.account.credits).toBe(stationCredits);
    run(sim, 0.1);
    expect(sim.unlocked("reverse", base)).toBe(true);
  });

  it("with a lane to a hole, is fetched by its hauler and paid for by the station on delivery; then the shop sells the module", () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { unlocked: [], wanted: ["reverse"] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 0 }]);
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    run(sim, 0.1);
    // A lane with no haulers brings nothing: one with a hauler does.
    const item = blueprintItemId("reverse") as PartId;
    expect(sim.fetchedByLane(base, item)).toBe(false);
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    expect(sim.fetchedByLane(base, item)).toBe(true);
    const stationCredits = base.account.credits;
    expect(sim.fundBlueprint(ship, "reverse")).toBe(true);
    expect(base.blueprintsOrdered.has("reverse")).toBe(true);
    // What was funded goes to the station, which pays for it on delivery.
    expect(base.account.credits).toBe(stationCredits + sim.blueprintPrice("reverse"));
    // The hole has made one by now; the hauler at the port buys it for the base.
    run(sim, 5, () => (sim.laneHaulers[0]?.items.get(item) ?? 0) > 0);
    const hauler = sim.laneHaulers[0];
    expect(hauler.items.get(item)).toBe(1);
    expect(sim.unlocked("reverse", base)).toBe(false);
    run(sim, 600, () => hauler.bound === base.id && hauler.traded);
    expect(sim.holdsBlueprint(base, "reverse")).toBe(true);
    expect(base.blueprintsOrdered.has("reverse")).toBe(false);
    expect(sim.unlocked("reverse", base)).toBe(true);
    expect(hauler.items.has(item)).toBe(false);
  }, 60000);

  it("waits on order while the hole has none to sell", () => {
    const { sim } = world({ haulers: true }, { holeSpeed: 0, outpost: { unlocked: [], wanted: ["reverse"] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    base.blueprintPaid.set("reverse", sim.blueprintPrice("reverse") - 1);
    sim.ship.credits = 100;
    dockAt(sim, sim.ship, base.body);
    run(sim, 0.1);
    expect(sim.fundBlueprint(sim.ship, "reverse")).toBe(true);
    run(sim, 300);
    expect(base.blueprintsOrdered.has("reverse")).toBe(true);
    expect(sim.unlocked("reverse", base)).toBe(false);
  }, 60000);
});

// Blueprints for hulls (`docs/blueprints-plan.md`, step 1): a hull is sold where its blueprint item is held.
describe("hull blueprint items", () => {
  const FLOATER = hullBlueprintId("floater");
  const FLOATER_ITEM = blueprintItemId(FLOATER) as PartId;

  it("exist for every hull: 1×1, made by a hole from nothing, and read back to their hull", () => {
    for (const model of SHIP_MODELS) {
      const item = itemDef(blueprintItemId(hullBlueprintId(model)))!;
      expect(item).toBeDefined();
      expect(item.type).toBe("blueprint");
      expect(item.shape).toEqual({ w: 1, h: 1 });
      expect(item.icon.mark).toBe("BP");
      expect(recipeFor(item.id)).toMatchObject({ inputs: [], conditions: { factory: "hole" } });
      expect(hullBlueprintFor(item.id)).toBe(model);
    }
  });

  it("cost 1.5 times the hull, or the hull page's own blueprint price, and the item is worth the same", () => {
    const { sim } = world();
    const was = HULL_INFO.floater.blueprintPrice;
    try {
      delete HULL_INFO.floater.blueprintPrice;
      expect(sim.blueprintPrice(FLOATER)).toBe(Math.round(1.5 * sim.hullPrice("floater")));
      expect(worth(FLOATER_ITEM, sim.tuning)).toBe(sim.blueprintPrice(FLOATER));
      HULL_INFO.floater.blueprintPrice = 1234;
      expect(sim.blueprintPrice(FLOATER)).toBe(1234);
      expect(worth(FLOATER_ITEM, sim.tuning)).toBe(1234);
    } finally {
      if (was === undefined) delete HULL_INFO.floater.blueprintPrice;
      else HULL_INFO.floater.blueprintPrice = was;
    }
  });

  it("are seeded from a station's hull list, and only a held one is sold", () => {
    const { sim } = world({}, { outpost: { hulls: ["floater"] } });
    const base = sim.bases[1];
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
    base.stock.delete(FLOATER_ITEM);
    expect(sim.hullsSold(base)).toEqual([]);
  });

  it("a wanted hull isn't for sale but can be funded, and with no lane arrives at once; then it's sold", () => {
    const { sim, outpost } = world({}, { outpost: { wanted: [FLOATER] } });
    const base = sim.bases[1];
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    run(sim, 0.1);
    expect(sim.hullsSold(base)).toEqual([]);
    expect(sim.hullsListed(base)).toEqual(["floater"]);
    expect(sim.planHull(ship, "floater")).toEqual({ refused: "Not sold here" });
    const credits = ship.credits;
    expect(sim.fundBlueprint(ship, FLOATER)).toBe(true);
    expect(ship.credits).toBe(credits - sim.blueprintPrice(FLOATER));
    run(sim, 0.1);
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(false);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
    expect("refused" in sim.planHull(ship, "floater")).toBe(false);
  });

  it("a hull neither held nor wanted isn't listed and can't be funded", () => {
    const { sim, outpost } = world({}, { outpost: { wanted: [FLOATER] } });
    const base = sim.bases[1];
    sim.ship.credits = 100000;
    dockAt(sim, sim.ship, outpost);
    run(sim, 0.1);
    expect(sim.hullsListed(base)).not.toContain("racer");
    expect(sim.fundBlueprint(sim.ship, hullBlueprintId("racer"))).toBe(false);
    // Nor a hull the hull file doesn't fly.
    expect(shipModels()).not.toContain("station");
    base.wanted.add(hullBlueprintId("station"));
    expect(sim.fundBlueprint(sim.ship, hullBlueprintId("station"))).toBe(false);
  });

  it("with a lane to a hole, is fetched by its hauler; then the shop sells the hull", () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { wanted: [FLOATER] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    run(sim, 0.1);
    expect(sim.fetchedByLane(base, FLOATER_ITEM)).toBe(true);
    // A hull's blueprint costs more than a new hauler has: the station pays the hole, not the hauler.
    expect(sim.blueprintPrice(FLOATER)).toBeGreaterThan(sim.tuning.laneStartCredits);
    expect(sim.fundBlueprint(ship, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(true);
    // The hole makes it among every other blueprint, so it may take the hauler a trip to come by it.
    run(sim, 1200, () => (sim.laneHaulers[0]?.items.get(FLOATER_ITEM) ?? 0) > 0);
    const hauler = sim.laneHaulers[0];
    expect(hauler.items.get(FLOATER_ITEM)).toBe(1);
    // Paid at the hole's price, by the station: the hauler alone couldn't have afforded it.
    expect(hauler.paid.get(FLOATER_ITEM)).toBe(sim.blueprintPrice(FLOATER));
    expect(sim.hullsSold(base)).toEqual([]);
    run(sim, 600, () => hauler.bound === base.id && hauler.traded);
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(false);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
  }, 60000);

  it("come last in a station's own queue: only once it holds every module and program it wants", () => {
    const { sim } = world({}, { outpost: { unlocked: [], wanted: ["reverse", FLOATER] } });
    const base = sim.bases[1];
    // Every program it may fund holds the hull back too, so it holds them all.
    const fundable = sim.blueprintQueue(base).filter((id) => PROGRAMS.some((program) => program.id === id));
    expect(fundable.length).toBeGreaterThan(0);
    for (const program of PROGRAMS) base.blueprints.add(program.id as PartId);
    expect(sim.blueprintQueue(base)).toContain("reverse");
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
    // On order is not held yet: the hull still waits.
    base.blueprintsOrdered.add("reverse");
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
    base.blueprintsOrdered.delete("reverse");
    base.stock.set(blueprintItemId("reverse") as PartId, 1);
    expect(sim.blueprintQueue(base)).toContain(FLOATER);
    // A program still to get holds it back again.
    base.blueprints.delete(fundable[0]);
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
  });

  it("a save from version 17 keeps its stations' hulls for sale, and a funded hull not yet delivered survives a save", () => {
    const { sim } = world({}, { outpost: { hulls: ["floater"], wanted: [hullBlueprintId("racer")] } });
    const base = sim.bases[1];
    // A save from before: its stations hold no hull items, and it says nothing of them.
    base.stock.delete(FLOATER_ITEM);
    base.blueprintsOrdered.add(hullBlueprintId("racer"));
    base.blueprintPaid.set(hullBlueprintId("defender"), 10);
    const snapshot = sim.snapshot.bind(sim);
    sim.snapshot = () => {
      const data = snapshot() as Record<string, unknown>;
      delete data.hullBlueprints;
      return data as ReturnType<Sim["snapshot"]>;
    };
    const { sim: into } = world({}, { outpost: { hulls: ["floater"], wanted: [hullBlueprintId("racer")] } });
    roundTrip(sim, into);
    const loaded = into.bases[1];
    expect(into.hullsSold(loaded)).toEqual(["floater"]);
    expect(loaded.blueprintsOrdered.has(hullBlueprintId("racer"))).toBe(true);
    expect(loaded.blueprintPaid.get(hullBlueprintId("defender"))).toBe(10);
    // A save from now that has dropped a hull keeps it dropped.
    sim.snapshot = snapshot;
    const { sim: again } = world({}, { outpost: { hulls: ["floater"] } });
    roundTrip(sim, again);
    expect(again.hullsSold(again.bases[1])).toEqual([]);
  });
});

describe("the hole", () => {
  it("makes fuel and blueprints at its rate into its storage, fields no ships and funds nothing", () => {
    const { sim } = world({ trafficRacers: 1, defenders: 1 }, { holeSpeed: 100 });
    const port = sim.bases[2];
    expect(sim.fieldsShips(port)).toBe(false);
    expect(sim.traffic.every((pilot) => pilot.ship.home !== port.id)).toBe(true);
    expect(sim.fighters.every((pilot) => pilot.ship.home !== port.id)).toBe(true);
    // A blueprint is 60 s of work, 0.6 s at ×100: every one of them, then fuel, up to their targets.
    run(sim, 6);
    const blueprints = () => EVERY_MODULE.filter((id) => sim.holdsBlueprint(port, id)).length;
    expect(blueprints()).toBeGreaterThanOrEqual(9);
    expect(blueprints()).toBeLessThanOrEqual(11);
    run(sim, 24);
    expect(blueprints()).toBe(EVERY_MODULE.length);
    expect(sim.stockOf(port, "fuel" as PartId)).toBe(100);
    expect(port.factories[0].state).toEqual({ is: "idle" });
    expect(sim.blueprintQueue(port)).toEqual([]);
    const card = devCard(sim, port)!;
    expect(card.factories[0].text).toMatch(/^Hole ×100, to stock: idle/);
    expect(card.notes).toContain("Rate: Fuel every 0.01 s, a blueprint every 0.60 s");
  });

  it("buys any ore at its price, and what it takes leaves the world", () => {
    const { sim, port } = world();
    const base = sim.bases[2];
    const { ship } = sim;
    dockAt(sim, ship, port);
    ship.hold.push(sim.holdSpotFor(ship, { part: PLAIN, wear: 0 })!);
    const credits = ship.credits;
    const flow = sim.itemFlow.get(PLAIN) ?? 0;
    const held = base.ore.get(PLAIN) ?? 0;
    expect(sim.oreSale(base, ship).takes).toBe(true);
    run(sim, 3);
    expect(sim.oreIn(ship)).toBe(0);
    expect(ship.credits).toBe(credits + itemDef("ore")!.price);
    expect(base.ore.get(PLAIN) ?? 0).toBe(held);
    expect(sim.itemFlow.get(PLAIN) ?? 0).toBe(flow - 1);
  });
});

describe("lane haulers", () => {
  /** Home and the factory base with a lane between them, empty of goods, its hauler docked at home. */
  function lane(tuning: Partial<typeof WORLD> = {}): { sim: Sim; home: Base; factory: Base; hauler: LanePilot } {
    const { sim } = world({ haulers: true, ...tuning });
    const [home, factory] = sim.bases;
    for (const base of [home, factory]) {
      for (const id of [...base.stock.keys()]) if (itemDef(id)?.type !== "blueprint") base.stock.delete(id);
      base.ore.clear();
    }
    sim.setLanes([{ id: "l1", from: home.id, to: factory.id, haulers: 1 }]);
    sim.step();
    return { sim, home, factory, hauler: sim.laneHaulers[0] };
  }

  it("knows its two ends, and buys the best margin per cell first, up to its bay", () => {
    const { sim, home, factory, hauler } = lane({ haulerVolume: 20 });
    expect(sim.laneEnds(hauler)).toEqual([home, factory]);
    expect(hauler.idle).toBe(true);
    // Home has plenty of plain ore and part A; the factory base is short of both.
    home.ore.set(PLAIN, 3 * DEFAULTS.oreTarget);
    home.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    const margins = sim.laneMargins(home, factory);
    expect(margins.map((each) => each.id)).toEqual([PART_A, PLAIN]);
    // Part A first: it pays more per cell.
    expect(sim.laneTrade(hauler, home)).toBe("go");
    expect(hauler.items.get(PART_A)).toBe(20);
    expect(hauler.items.has(PLAIN)).toBe(false);
  });

  it("never sells for less than it paid, and waits rather than carry it at a loss", () => {
    const { sim, home, hauler } = lane();
    hauler.items.set(PART_A, 5);
    hauler.paid.set(PART_A, 5 * 1000);
    const credits = hauler.ship.credits;
    expect(sim.laneTrade(hauler, home)).toBe("wait");
    expect(hauler.items.get(PART_A)).toBe(5);
    expect(hauler.ship.credits).toBe(credits);
    // Bought cheap, it sells.
    hauler.paid.set(PART_A, 5);
    sim.laneTrade(hauler, home);
    expect(hauler.items.has(PART_A)).toBe(false);
    expect(hauler.ship.credits).toBeGreaterThan(credits);
  });

  it("with a full bay of what won't sell, waits rather than cross for a load it has no room for", () => {
    const { sim, home, factory, hauler } = lane({ haulerVolume: 10 });
    // Ten part A bought dear: they sell for less than that at either end.
    hauler.items.set(PART_A, 10);
    hauler.paid.set(PART_A, 10 * 1000);
    // The factory base has spare ore that home would pay more for, but there's no room for it.
    factory.ore.set(PLAIN, 3 * DEFAULTS.oreTarget);
    expect(sim.laneMargins(factory, home).length).toBeGreaterThan(0);
    expect(sim.laneTrade(hauler, home)).toBe("wait");
    // With room, it would go for it.
    hauler.items.set(PART_A, 5);
    hauler.paid.set(PART_A, 5 * 1000);
    expect(sim.laneTrade(hauler, home)).toBe("go");
  });

  it("keeps back a tank of fuel's worth with fuel on", () => {
    const { sim, home, hauler } = lane({ fuel: true });
    home.ore.set(PLAIN, 3 * DEFAULTS.oreTarget);
    const reserve = sim.fuelMax(hauler.ship) * sim.fuelUnitPrice(home);
    expect(reserve).toBeGreaterThan(0);
    hauler.ship.credits = reserve + 30;
    sim.laneTrade(hauler, home);
    expect(hauler.ship.credits).toBeGreaterThanOrEqual(reserve);
    expect(hauler.items.get(PLAIN) ?? 0).toBeGreaterThan(0);
  });

  it("is replaced after laneRespawn when lost, with fresh credits, and its cargo leaves the world with it", () => {
    const { sim, home, hauler } = lane({ laneRespawn: 60 });
    hauler.items.set(PART_A, 3);
    hauler.ship.credits = 5;
    const flow = sim.itemFlow.get(PART_A) ?? 0;
    sim.devWreckHauler(hauler);
    expect(sim.laneHaulers).toHaveLength(0);
    expect(sim.itemFlow.get(PART_A)).toBe(flow - 3);
    run(sim, 55);
    expect(sim.laneHaulers).toHaveLength(0);
    run(sim, 10);
    expect(sim.laneHaulers).toHaveLength(1);
    const next = sim.laneHaulers[0];
    expect(next).not.toBe(hauler);
    expect(next.ship.credits).toBe(DEFAULTS.laneStartCredits);
    expect(sim.dockedAt(next.ship)).toBe(home.body);
  }, 60000);

  it("keeps working for a new owner, trading from the owner's account, and pays a station's new account", () => {
    const { sim, home, hauler } = lane();
    const owner = sim.ship;
    owner.credits = 1000;
    hauler.ship.owner = owner;
    const own = hauler.ship.credits;
    home.account = { credits: 0 };
    hauler.items.set(PART_A, 2);
    hauler.paid.set(PART_A, 2);
    sim.laneTrade(hauler, home);
    expect(hauler.items.has(PART_A)).toBe(false);
    expect(owner.credits).toBeGreaterThan(1000);
    expect(hauler.ship.credits).toBe(own);
    expect(home.account.credits).toBeLessThan(0);
  });

  it("keeps its lane, its cargo and where it's bound through a save; a save from before lanes spawns them fresh", () => {
    const { sim, factory, hauler } = lane();
    hauler.items.set(PART_A, 4);
    hauler.paid.set(PART_A, 40);
    hauler.bound = factory.id;
    sim.laneLost.push({ lane: "l1", at: 123 });
    const { sim: into } = world({ haulers: true });
    into.setLanes(sim.lanes);
    roundTrip(sim, into);
    expect(into.laneHaulers).toHaveLength(1);
    const back = into.laneHaulers[0];
    expect([back.lane, back.bound, back.items, back.paid]).toEqual(["l1", factory.id, hauler.items, hauler.paid]);
    expect(back.ship.model).toBe("hauler");
    expect(into.laneLost).toEqual([{ lane: "l1", at: 123 }]);
    // A save from before lanes has none: the lanes spawn theirs.
    const snapshot = sim.snapshot() as unknown as { laneHaulers?: unknown; laneLost?: unknown };
    delete snapshot.laneHaulers;
    delete snapshot.laneLost;
    const { sim: old } = world({ haulers: true });
    old.setLanes(sim.lanes);
    old.restore(snapshot);
    expect(old.laneHaulers).toHaveLength(0);
    old.step();
    expect(old.laneHaulers).toHaveLength(1);
  });

  it("a save with the hub's counts puts them in an ore factory's storage", () => {
    const { sim } = world();
    const snapshot = sim.snapshot() as unknown as { hub: Map<PartId, number> };
    snapshot.hub = new Map([[PART_A, 5], ["partB" as PartId, 2]]);
    const before = sim.bases[1].stock.get(PART_A) ?? 0;
    const { sim: old } = world();
    old.restore(snapshot);
    expect(old.bases[1].stock.get(PART_A)).toBe(before + 5);
    expect(old.bases[1].stock.get("partB" as PartId)).toBe(2);
  });
});

describe("blocks as items", () => {
  it("are as big as the block item's recipe says, and made by the workshop out of the parts it holds", () => {
    expect(itemDef("block")!.recipe!.inputs).toEqual([{ item: "partA", n: 10 }]);
    const keep = itemsFileNow();
    const edited = JSON.parse(JSON.stringify(keep)) as ItemsFile;
    edited.items.find((item) => item.id === "block")!.recipe!.inputs[0].n = 7;
    try {
      useItemsFile(edited);
      const { sim } = world();
      expect(sim.blockSize()).toBe(7);
      expect(sim.blockDeposit()).toBe(Math.round(sim.partPrice(PART_A) * 7));
    } finally {
      useItemsFile(keep);
    }
  });
});
