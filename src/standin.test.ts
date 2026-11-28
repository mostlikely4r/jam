import { afterEach, describe, expect, it } from "vitest";
import { devCard } from "./chart";
import { MOON_PORT_PARTS } from "./designer/recipes";
import { placeParts } from "./frameParts";
import { homeFields, homeSim, homeStations } from "./home";
import { blueprintItemId, itemDef, itemsFileNow, moduleIds, useItemsFile, type ItemsFile } from "./items";
import { type PartId } from "./parts";
import { roundTrip } from "./save";
import { type FieldSpec, type Poi, type Ship, Sim, type StationSpec, TICK } from "./sim";
import { withOreFactory } from "./testing";
import { DEFAULTS } from "./tuning";

// Recipes and factories, slice 2 (`docs/recipes-factories-plan.md`, steps 3-6): blueprints as
// items, the hole, the hub gone and the stand-in route that replaces it, and blocks as items.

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

  it("comes on the next hauler, bought at the hole, and then the shop sells the module", () => {
    const { sim, outpost } = world({ haulers: true, haulerFirst: 20, haulerInterval: 100000 }, { holeSpeed: 1000, outpost: { unlocked: [], wanted: ["reverse"] } });
    const [, base, port] = sim.bases;
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    run(sim, 0.1);
    expect(sim.fundBlueprint(ship, "reverse")).toBe(true);
    expect(base.blueprintsOrdered.has("reverse")).toBe(true);
    // The hole has made one by now.
    run(sim, 5);
    const item = blueprintItemId("reverse") as PartId;
    expect(sim.stockOf(port, item)).toBe(1);
    const portCredits = port.account.credits;
    // The hauler sets out with it, bought at the hole, which makes another.
    run(sim, 30, () => base.hauler !== null);
    expect(base.hauler!.items.get(item)).toBe(1);
    expect(port.account.credits).toBe(portCredits + itemDef(item)!.price);
    expect(sim.unlocked("reverse", base)).toBe(false);
    run(sim, 600, () => base.hauler?.stage === "loading");
    expect(base.hauler?.stage).toBe("loading");
    expect(sim.holdsBlueprint(base, "reverse")).toBe(true);
    expect(base.blueprintsOrdered.has("reverse")).toBe(false);
    expect(sim.unlocked("reverse", base)).toBe(true);
  }, 60000);

  it("waits on order while the hole has none to sell", () => {
    const { sim } = world({ haulers: true, haulerFirst: 1, haulerInterval: 100000 }, { holeSpeed: 0, outpost: { unlocked: [], wanted: ["reverse"] } });
    const base = sim.bases[1];
    base.blueprintPaid.set("reverse", sim.blueprintPrice("reverse") - 1);
    sim.ship.credits = 100;
    dockAt(sim, sim.ship, base.body);
    run(sim, 0.1);
    expect(sim.fundBlueprint(sim.ship, "reverse")).toBe(true);
    run(sim, 600, () => base.hauler?.stage === "loading");
    expect(base.hauler?.stage).toBe("loading");
    expect(base.blueprintsOrdered.has("reverse")).toBe(true);
    expect(sim.unlocked("reverse", base)).toBe(false);
  }, 60000);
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

describe("the stand-in route", () => {
  const HAULERS = { haulers: true, haulerFirst: 1, haulerInterval: 100000, stationPartsTarget: 50 };

  it("finds its supplier by what its factories take in: the nearest other station with an ore factory", () => {
    const { sim } = world();
    const [home, factory, port] = sim.bases;
    expect(sim.hasOreFactory(factory)).toBe(true);
    expect(sim.hasOreFactory(home)).toBe(false);
    expect(sim.hasOreFactory(port)).toBe(false);
    expect(sim.supplierOf(home)).toBe(factory);
    expect(sim.supplierOf(factory)).toBeNull();
    expect(sim.holeFor(home, blueprintItemId("gun1"))).toBe(port);
    expect(devCard(sim, home)!.notes).toEqual(["Hauler: parts from Factory base"]);
    expect(devCard(sim, factory)!.notes).toEqual(["Hauler: makes its own parts"]);
  });

  it("picks the nearest of several stations with an ore factory", () => {
    const { sim } = world();
    sim.applyLayout(undefined, [withOreFactory(sim.bases[0].spec), ...sim.bases.slice(1).map((base) => base.spec)]);
    const [home, factory, port] = sim.bases;
    // The port is near the factory base, far from home; the factory base's nearest other is home.
    expect(sim.supplierOf(port)).toBe(factory);
    expect(sim.supplierOf(home)).toBe(factory);
    expect(sim.supplierOf(factory)).toBe(home);
  });

  it("at a base with its own ore factory, keeps the ore home and fetches only what it can't make now", () => {
    const { sim } = world({}, { outpost: { unlocked: EVERY_MODULE } });
    sim.applyLayout(undefined, [withOreFactory(sim.bases[0].spec), ...sim.bases.slice(1).map((base) => base.spec)]);
    const [home, factory] = sim.bases;
    // It has plain ore to make part A from, but no ore B for part B; its supplier holds both.
    factory.ore = new Map([[PLAIN, 100]]);
    factory.stock.delete(PART_A);
    factory.stock.delete("partB" as PartId);
    home.stock.set("partB" as PartId, 3);
    home.stock.set(PART_A, 500);
    const load = (sim as unknown as { loadFromSupplier(one: Sim["bases"][number]): Map<PartId, number> }).loadFromSupplier(factory);
    expect(load.get("partB" as PartId)).toBe(3);
    expect(load.has(PART_A)).toBe(false);
    // And its hauler takes none of its ore: its own factory needs it.
    expect((sim as unknown as { keepsOre(one: Sim["bases"][number]): boolean }).keepsOre(factory)).toBe(true);
  });

  it("drops the home station's ore at its supplier, and brings back only the parts the supplier held", () => {
    const { sim } = world(HAULERS);
    const [home, factory] = sim.bases;
    home.stock.delete(PART_A);
    home.ore = new Map([[PLAIN, 20]]);
    // The factory station holds 7 part A, and no ore to make more from.
    factory.stock.set(PART_A, 7);
    factory.ore.clear();
    run(sim, 30, () => home.hauler !== null);
    expect(home.hauler!.items.get(PART_A)).toBe(7);
    expect(factory.stock.get(PART_A) ?? 0).toBe(0);
    run(sim, 900, () => home.hauler === null);
    expect(home.hauler).toBeNull();
    // It set down the 7 it had; the 20 ore went to the factory station, whose factory is at work on it.
    expect(sim.partA(home)).toBe(7);
    expect(home.ore.get(PLAIN) ?? 0).toBe(0);
    expect((factory.ore.get(PLAIN) ?? 0) + 2 * (sim.partA(factory) + (factory.factories.some((each) => each.job?.makes === PART_A) ? 1 : 0))).toBe(20);
    run(sim, 30);
    expect(sim.partA(factory)).toBe(10);
  }, 60000);

  it("with no ore factory anywhere, keeps the ore home, brings no parts, and its card says no supplier", () => {
    const { sim } = world(HAULERS, { factory: false });
    const home = sim.bases[0];
    home.stock.set(PART_A, 3);
    home.ore = new Map([[PLAIN, 20]]);
    expect(sim.supplierOf(home)).toBeNull();
    expect(devCard(sim, home)!.notes).toEqual(["Hauler: no supplier"]);
    run(sim, 900, () => home.hauler?.stage === "leaving");
    expect(sim.partA(home)).toBe(3);
    expect(home.ore.get(PLAIN)).toBe(20);
  }, 60000);

  it("keeps what it carries while away through a save, and a save with the hub's counts puts them in an ore factory's storage", () => {
    const { sim } = world();
    sim.bases[0].away.set(PLAIN, 4);
    const { sim: into } = world();
    roundTrip(sim, into);
    expect(into.bases[0].away.get(PLAIN)).toBe(4);
    // A save from before the hub went.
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
