import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { devCard } from "./chart";
import { MOON_PORT_PARTS } from "./designer/recipes";
import { placeParts } from "./frameParts";
import { homeFields, homeSim, homeStations } from "./home";
import { blueprintFor, blueprintItemId, hullBlueprintFor, hullBlueprintId, itemDef, itemsFileNow, moduleIds, programBlueprintFor, recipeFor, useItemsFile, type ItemsFile } from "./items";
import { HULL_INFO, shipModels } from "./fitting";
import { SHIP_MODELS, type PartId } from "./parts";
import { PROGRAMS } from "./programs";
import { SHIP, worth } from "./pricing";
import { roundTrip } from "./save";
import { type Base, type FieldSpec, isGoodsReport, type Poi, type Report, type Ship, Sim, type StationSpec, TICK } from "./sim";
import { type LanePilot } from "./pilot";
import { PLAIN_PART, withOreFactory, withPlainBlock, breathe, breatheNow } from "./testing";
import { DEFAULTS } from "./tuning";

// Recipes and factories, slice 2 (`docs/recipes-factories-plan.md`, steps 3-6): blueprints as
// items, the hole, the hub gone, and blocks as items. B1's stand-in route is gone: lane haulers
// (`docs/lanes-prices-plan.md`, step 3) carry what it carried, tested here on B1's world.

afterEach(breathe);

// A service's parts here are the plain block's carbon fibre (`withPlainBlock`): one part, as part A was.
let restoreItems = () => {};
beforeAll(() => (restoreItems = withPlainBlock()));
afterAll(() => restoreItems());

const PLAIN = "ore" as PartId;
const PART_A = PLAIN_PART;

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
  tradeEdge: 1e9,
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
  // No service ring: the player sells at the dock here (`docs/docking-plan.md`, step 3).
  hole.intake = null;
  const specs = [factory ? withOreFactory(made) : made, station("port:0", "Moon port", 0.2, hole)];
  sim.applyLayout(homeFields(sim, field), homeStations(sim, ...specs));
  return { sim, outpost: sim.bases[1].body, port: sim.bases[2].body };
}

function dockAt(sim: Sim, ship: Ship, station: Poi): void {
  // The player docks on a pad where the station has an interior (`docs/docking-plan.md`).
  const base = sim.baseOf(station);
  if (base && sim.dockInside(ship, base)) return;
  ship.dock = null;
  const dock = sim.dockPoint(false, station);
  ship.x = ship.px = dock.x;
  ship.y = ship.py = dock.y;
  ship.vx = ship.vy = 0;
}

async function run(sim: Sim, seconds: number, until?: () => boolean): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (until?.()) return;
    await breatheNow(i);
  }
}

describe("blueprint items", () => {
  it("puts the modules a station starts out selling in its storage as blueprint items, and sells only those", async () => {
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

  it("at a station no lane serves, arrives at once, out of nothing, as it always has", async () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { unlocked: [], wanted: ["reverse"] } });
    const base = sim.bases[1];
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
    expect(sim.fetchedByLane(base, blueprintItemId("reverse") as PartId)).toBe(false);
    const stationCredits = base.account.credits;
    expect(sim.fundBlueprint(ship, "reverse")).toBe(true);
    expect(base.account.credits).toBe(stationCredits);
    await run(sim, 0.1);
    expect(sim.unlocked("reverse", base)).toBe(true);
  });

  it("with a lane to a hole, is fetched by its hauler and paid for by the station on delivery; then the shop sells the module", async () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { unlocked: [], wanted: ["reverse"] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 0 }]);
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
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
    await run(sim, 5, () => (sim.laneHaulers[0]?.items.get(item) ?? 0) > 0);
    const hauler = sim.laneHaulers[0];
    expect(hauler.items.get(item)).toBe(1);
    expect(sim.unlocked("reverse", base)).toBe(false);
    await run(sim, 600, () => hauler.bound === base.id && hauler.traded);
    expect(sim.holdsBlueprint(base, "reverse")).toBe(true);
    expect(base.blueprintsOrdered.has("reverse")).toBe(false);
    expect(sim.unlocked("reverse", base)).toBe(true);
    expect(hauler.items.has(item)).toBe(false);
  }, 60000);

  it("waits on order while the hole has none to sell", async () => {
    const { sim } = world({ haulers: true }, { holeSpeed: 0, outpost: { unlocked: [], wanted: ["reverse"] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    base.blueprintPaid.set("reverse", sim.blueprintPrice("reverse") - 1);
    sim.ship.credits = 100;
    dockAt(sim, sim.ship, base.body);
    await run(sim, 0.1);
    expect(sim.fundBlueprint(sim.ship, "reverse")).toBe(true);
    await run(sim, 300);
    expect(base.blueprintsOrdered.has("reverse")).toBe(true);
    expect(sim.unlocked("reverse", base)).toBe(false);
  }, 60000);
});

// Blueprints for hulls (`docs/blueprints-plan.md`, step 1): a hull is sold where its blueprint item is held.
const STARMAP = "starmap" as PartId;
const STARMAP_ITEM = blueprintItemId(STARMAP) as PartId;

describe("hull blueprint items", () => {
  const FLOATER = hullBlueprintId("floater");
  const FLOATER_ITEM = blueprintItemId(FLOATER) as PartId;

  it("exist for every hull: 1×1, made by a hole from nothing, and read back to their hull", async () => {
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

  it("cost 1.5 times the hull, or the hull page's own blueprint price, and the item is worth the same", async () => {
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

  it("are seeded from a station's hull list, and only a held one is sold", async () => {
    const { sim } = world({}, { outpost: { hulls: ["floater"] } });
    const base = sim.bases[1];
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
    base.stock.delete(FLOATER_ITEM);
    expect(sim.hullsSold(base)).toEqual([]);
  });

  it("a wanted hull isn't for sale but can be funded, and with no lane arrives at once; then it's sold", async () => {
    const { sim, outpost } = world({}, { outpost: { wanted: [FLOATER] } });
    const base = sim.bases[1];
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
    expect(sim.hullsSold(base)).toEqual([]);
    expect(sim.hullsListed(base)).toEqual(["floater"]);
    expect(sim.planHull(ship, "floater")).toEqual({ refused: "Not sold here" });
    const credits = ship.credits;
    expect(sim.fundBlueprint(ship, FLOATER)).toBe(true);
    expect(ship.credits).toBe(credits - sim.blueprintPrice(FLOATER));
    await run(sim, 0.1);
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(false);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
    expect("refused" in sim.planHull(ship, "floater")).toBe(false);
  });

  it("a hull neither held nor wanted isn't listed and can't be funded", async () => {
    const { sim, outpost } = world({}, { outpost: { wanted: [FLOATER] } });
    const base = sim.bases[1];
    sim.ship.credits = 100000;
    dockAt(sim, sim.ship, outpost);
    await run(sim, 0.1);
    expect(sim.hullsListed(base)).not.toContain("racer");
    expect(sim.fundBlueprint(sim.ship, hullBlueprintId("racer"))).toBe(false);
    // Nor a hull the hull file doesn't fly.
    expect(shipModels()).not.toContain("station");
    base.wanted.add(hullBlueprintId("station"));
    expect(sim.fundBlueprint(sim.ship, hullBlueprintId("station"))).toBe(false);
  });

  it("with a lane to a hole, is fetched by its hauler; then the shop sells the hull", async () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { wanted: [FLOATER] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
    expect(sim.fetchedByLane(base, FLOATER_ITEM)).toBe(true);
    // A hull's blueprint costs more than a new hauler has: the station pays the hole, not the hauler.
    expect(sim.blueprintPrice(FLOATER)).toBeGreaterThan(sim.tuning.laneStartCredits);
    expect(sim.fundBlueprint(ship, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(true);
    // The hole makes it among every other blueprint, so it may take the hauler a trip to come by it.
    await run(sim, 1200, () => (sim.laneHaulers[0]?.items.get(FLOATER_ITEM) ?? 0) > 0);
    const hauler = sim.laneHaulers[0];
    expect(hauler.items.get(FLOATER_ITEM)).toBe(1);
    // Paid at the hole's price, by the station: the hauler alone couldn't have afforded it.
    expect(hauler.paid.get(FLOATER_ITEM)).toBe(sim.blueprintPrice(FLOATER));
    expect(sim.hullsSold(base)).toEqual([]);
    await run(sim, 600, () => hauler.bound === base.id && hauler.traded);
    expect(sim.holdsBlueprint(base, FLOATER)).toBe(true);
    expect(base.blueprintsOrdered.has(FLOATER)).toBe(false);
    expect(sim.hullsSold(base)).toEqual(["floater"]);
  }, 60000);

  it("come last in a station's own queue: only once it holds every module and program it wants", async () => {
    const programs = PROGRAMS.map((program) => program.id as PartId).filter((id) => id !== STARMAP);
    const { sim } = world({}, { outpost: { unlocked: [], programs, wanted: ["reverse", STARMAP, FLOATER] } });
    const base = sim.bases[1];
    // A program it wants holds the hull back too, until it holds it.
    expect(sim.blueprintQueue(base)).toContain(STARMAP);
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
    base.stock.set(STARMAP_ITEM, 1);
    expect(sim.blueprintQueue(base)).toContain("reverse");
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
    // On order is not held yet: the hull still waits.
    base.blueprintsOrdered.add("reverse");
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
    base.blueprintsOrdered.delete("reverse");
    base.stock.set(blueprintItemId("reverse") as PartId, 1);
    expect(sim.blueprintQueue(base)).toContain(FLOATER);
    // A program still to get holds it back again.
    base.stock.delete(STARMAP_ITEM);
    expect(sim.blueprintQueue(base)).not.toContain(FLOATER);
  });

  it("a save from version 17 keeps its stations' hulls for sale, and a funded hull not yet delivered survives a save", async () => {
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

// Blueprints for programs (`docs/blueprints-plan.md`, step 2): a program is sold where its blueprint item is held.
describe("program blueprint items", () => {
  /** Every program but the star map: the list a station that wants the star map starts with. */
  const ALL_BUT_STARMAP = () => PROGRAMS.map((program) => program.id as PartId).filter((id) => id !== STARMAP);

  it("exist for every program: 1×1, the program's icon marked, made by a hole, at 75% of its price", async () => {
    for (const program of PROGRAMS) {
      const item = itemDef(blueprintItemId(program.id))!;
      expect(item).toBeDefined();
      expect(item.type).toBe("blueprint");
      expect(item.shape).toEqual({ w: 1, h: 1 });
      expect(item.icon).toMatchObject({ glyph: program.icon.glyph, mark: "BP" });
      expect(recipeFor(item.id)).toMatchObject({ inputs: [], conditions: { factory: "hole" } });
      expect(programBlueprintFor(item.id)).toBe(program.id);
      expect(blueprintFor(item.id)).toBeNull();
      expect(item.price).toBe(Math.round(program.price * 0.75));
    }
    const { sim } = world();
    expect(sim.blueprintPrice(STARMAP)).toBe(Math.round(sim.partPrice(STARMAP) * 0.75));
    expect(worth(STARMAP_ITEM, sim.tuning)).toBe(sim.blueprintPrice(STARMAP));
  });

  it("a station with no program list starts with every program's item and sells every program, tiers or not", async () => {
    const { sim } = world();
    const base = sim.bases[1];
    for (const program of PROGRAMS) {
      expect(sim.holdsBlueprint(base, program.id as PartId)).toBe(true);
      expect(sim.unlocked(program.id as PartId, base)).toBe(true);
    }
    // Held, never used up, and nothing else: taken away, it is no longer sold.
    base.stock.delete(STARMAP_ITEM);
    expect(sim.unlocked(STARMAP, base)).toBe(false);
  });

  it("a station with a list starts with just those, and one off it nor wanted isn't listed nor fundable", async () => {
    const { sim, outpost } = world({}, { outpost: { programs: ["retro" as PartId] } });
    const base = sim.bases[1];
    expect(sim.unlocked("retro" as PartId, base)).toBe(true);
    expect(sim.unlocked(STARMAP, base)).toBe(false);
    expect(sim.holdsBlueprint(base, STARMAP)).toBe(false);
    sim.ship.credits = 100000;
    dockAt(sim, sim.ship, outpost);
    await run(sim, 0.1);
    expect(sim.shopLists(STARMAP, base)).toBe(false);
    expect(sim.fundBlueprint(sim.ship, STARMAP)).toBe(false);
    // Nor will the station fund it itself.
    expect(sim.blueprintQueue(base)).not.toContain(STARMAP);
  });

  it("a wanted program is listed, not for sale, can be funded with the switch off, and with no lane arrives at once; then it's sold", async () => {
    const { sim, outpost } = world({ stationUnlocks: false }, { outpost: { programs: ALL_BUT_STARMAP(), wanted: [STARMAP] } });
    const base = sim.bases[1];
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
    expect(sim.shopLists(STARMAP, base)).toBe(true);
    expect(sim.unlocked(STARMAP, base)).toBe(false);
    const credits = ship.credits;
    expect(sim.fundBlueprint(ship, STARMAP)).toBe(true);
    expect(ship.credits).toBe(credits - sim.blueprintPrice(STARMAP));
    await run(sim, 0.1);
    expect(sim.holdsBlueprint(base, STARMAP)).toBe(true);
    expect(base.blueprints.has(STARMAP)).toBe(false);
    expect(base.blueprintsOrdered.has(STARMAP)).toBe(false);
    expect(sim.unlocked(STARMAP, base)).toBe(true);
  });

  it("with a lane to a hole, is fetched by its hauler; then the shop sells the program", async () => {
    const { sim, outpost } = world({ haulers: true }, { holeSpeed: 1000, outpost: { programs: ALL_BUT_STARMAP(), wanted: [STARMAP] } });
    const [, base, port] = sim.bases;
    sim.setLanes([{ id: "l1", from: port.id, to: base.id, haulers: 1 }]);
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    await run(sim, 0.1);
    expect(sim.fetchedByLane(base, STARMAP_ITEM)).toBe(true);
    expect(sim.fundBlueprint(ship, STARMAP)).toBe(true);
    await run(sim, 1200, () => (sim.laneHaulers[0]?.items.get(STARMAP_ITEM) ?? 0) > 0);
    const hauler = sim.laneHaulers[0];
    expect(hauler.items.get(STARMAP_ITEM)).toBe(1);
    expect(sim.unlocked(STARMAP, base)).toBe(false);
    await run(sim, 600, () => hauler.bound === base.id && hauler.traded);
    expect(sim.holdsBlueprint(base, STARMAP)).toBe(true);
    expect(sim.unlocked(STARMAP, base)).toBe(true);
  }, 60000);

  it("a save from version 21 keeps its stations' programs for sale, flags become items, and a funded one survives", async () => {
    const outpost = { programs: ["retro" as PartId, "targeting" as PartId], wanted: [STARMAP, "autopilot" as PartId] };
    const { sim } = world({}, { outpost });
    const base = sim.bases[1];
    // A save from before: no program items, a program bought later held as a flag, one on order, one part-paid.
    for (const program of PROGRAMS) base.stock.delete(blueprintItemId(program.id) as PartId);
    base.blueprints.add("meters" as PartId);
    base.blueprintsOrdered.add(STARMAP);
    base.blueprintPaid.set("autopilot" as PartId, 10);
    const snapshot = sim.snapshot.bind(sim);
    sim.snapshot = () => {
      const data = snapshot() as Record<string, unknown>;
      delete data.programBlueprints;
      return data as ReturnType<Sim["snapshot"]>;
    };
    const { sim: into } = world({}, { outpost });
    roundTrip(sim, into);
    const loaded = into.bases[1];
    expect(into.unlocked("retro" as PartId, loaded)).toBe(true);
    expect(into.unlocked("targeting" as PartId, loaded)).toBe(true);
    expect(into.unlocked("meters" as PartId, loaded)).toBe(true);
    expect(loaded.blueprints.has("meters" as PartId)).toBe(false);
    expect(into.unlocked("autoMine" as PartId, loaded)).toBe(false);
    expect(loaded.blueprintsOrdered.has(STARMAP)).toBe(true);
    expect(loaded.blueprintPaid.get("autopilot" as PartId)).toBe(10);
    // A save from now that has lost a program keeps it lost.
    sim.snapshot = snapshot;
    into.bases[1].stock.delete(blueprintItemId("retro") as PartId);
    const { sim: again } = world({}, { outpost });
    roundTrip(into, again);
    expect(again.unlocked("retro" as PartId, again.bases[1])).toBe(false);
  });
});

describe("the hole", () => {
  it("makes fuel and blueprints at its rate into its storage, fields no ships and funds nothing", async () => {
    const { sim } = world({ trafficRacers: 1, defenders: 1 }, { holeSpeed: 100 });
    const port = sim.bases[2];
    expect(sim.fieldsShips(port)).toBe(false);
    expect(sim.traffic.every((pilot) => pilot.ship.home !== port.id)).toBe(true);
    expect(sim.fighters.every((pilot) => pilot.ship.home !== port.id)).toBe(true);
    // A blueprint is 60 s of work, 0.6 s at ×100: every one of them, then fuel, up to their targets.
    await run(sim, 6);
    const blueprints = () => EVERY_MODULE.filter((id) => sim.holdsBlueprint(port, id)).length;
    expect(blueprints()).toBeGreaterThanOrEqual(9);
    expect(blueprints()).toBeLessThanOrEqual(11);
    // The rest of the blueprints (modules, programs and hulls), then fuel: until the hole has nothing left to make.
    for (let waited = 0; waited < 120 && port.factories[0].state.is !== "idle"; waited++) await run(sim, 1);
    expect(blueprints()).toBe(EVERY_MODULE.length);
    expect(sim.stockOf(port, "fuel" as PartId)).toBe(100);
    expect(port.factories[0].state).toEqual({ is: "idle" });
    expect(sim.blueprintQueue(port)).toEqual([]);
    const card = devCard(sim, port)!;
    expect(card.factories[0].text).toMatch(/^Hole ×100, to stock: idle/);
    expect(card.notes).toContain("Rate: Fuel every 0.01 s, a blueprint every 0.60 s");
  });

  it("buys any ore at its price, and what it takes leaves the world", async () => {
    const { sim, port } = world();
    const base = sim.bases[2];
    const { ship } = sim;
    dockAt(sim, ship, port);
    ship.hold.push(sim.holdSpotFor(ship, { part: PLAIN, wear: 0 })!);
    const credits = ship.credits;
    const flow = sim.itemFlow.get(PLAIN) ?? 0;
    const held = base.ore.get(PLAIN) ?? 0;
    expect(sim.oreSale(base, ship).takes).toBe(true);
    await run(sim, 3);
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

  it("knows its two ends, and buys the best margin per cell first, up to its bay", async () => {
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

  it("leaves alone a good brought by hand, as traffic's trade runs do (laser plan, step 7)", async () => {
    const { sim, home, factory } = lane({ haulerVolume: 20 });
    home.ore.set(PLAIN, 3 * DEFAULTS.oreTarget);
    home.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    const def = itemDef(PLAIN)!;
    expect(sim.tradesAsTraffic(PLAIN)).toBe(true);
    def.handCarried = true;
    try {
      expect(sim.laneMargins(home, factory).map((each) => each.id)).toEqual([PART_A]);
      expect(sim.tradesAsTraffic(PLAIN)).toBe(false);
    } finally {
      delete def.handCarried;
    }
  });

  it("never sells for less than it paid, and waits rather than carry it at a loss", async () => {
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

  it("with a full bay of what won't sell, waits rather than cross for a load it has no room for", async () => {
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

  it("keeps back a tank of fuel's worth with fuel on", async () => {
    const { sim, home, hauler } = lane({ fuel: true });
    home.ore.set(PLAIN, 3 * DEFAULTS.oreTarget);
    const reserve = sim.fuelMax(hauler.ship) * sim.fuelUnitPrice(home);
    expect(reserve).toBeGreaterThan(0);
    hauler.ship.credits = reserve + 30;
    sim.laneTrade(hauler, home);
    expect(hauler.ship.credits).toBeGreaterThanOrEqual(reserve);
    expect(hauler.items.get(PLAIN) ?? 0).toBeGreaterThan(0);
  });

  it("is replaced after laneRespawn when lost, with fresh credits, and its cargo leaves the world with it", async () => {
    const { sim, home, hauler } = lane({ laneRespawn: 60 });
    hauler.items.set(PART_A, 3);
    hauler.ship.credits = 5;
    const flow = sim.itemFlow.get(PART_A) ?? 0;
    sim.devWreckHauler(hauler);
    expect(sim.laneHaulers).toHaveLength(0);
    expect(sim.itemFlow.get(PART_A)).toBe(flow - 3);
    await run(sim, 55);
    expect(sim.laneHaulers).toHaveLength(0);
    await run(sim, 10);
    expect(sim.laneHaulers).toHaveLength(1);
    const next = sim.laneHaulers[0];
    expect(next).not.toBe(hauler);
    expect(next.ship.credits).toBe(DEFAULTS.laneStartCredits);
    expect(sim.dockedAt(next.ship)).toBe(home.body);
  }, 60000);

  it("keeps working for a new owner, trading from the owner's account, and pays a station's new account", async () => {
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

  it("keeps its lane, its cargo and where it's bound through a save; a save from before lanes spawns them fresh", async () => {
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

  it("a save with the hub's counts puts them in an ore factory's storage", async () => {
    const { sim } = world();
    const snapshot = sim.snapshot() as unknown as { hub: Map<PartId, number> };
    snapshot.hub = new Map([[PART_A, 5], ["magnetCoil" as PartId, 2]]);
    const before = sim.bases[1].stock.get(PART_A) ?? 0;
    const coils = sim.bases[1].stock.get("magnetCoil" as PartId) ?? 0;
    const { sim: old } = world();
    old.restore(snapshot);
    expect(old.bases[1].stock.get(PART_A)).toBe(before + 5);
    expect(old.bases[1].stock.get("magnetCoil" as PartId)).toBe(coils + 2);
  });

  // Out of view (`docs/lanes-prices-plan.md`, step 5): a lane hauler is a `lane` trip record.
  it("far from the camera is a record: it trades at an end against real storage, flies by route time, and is flown again when the camera comes", async () => {
    const { sim, home, factory, hauler } = lane();
    // The player far off: nothing near the lane is in view.
    Object.assign(sim.ship, { x: 5e6, y: 5e6, px: 5e6, py: 5e6, vx: 0, vy: 0 });
    home.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    await run(sim, 0.1);
    expect(hauler.record).not.toBeNull();
    expect(hauler.record!.goal).toBe("lane");
    // It asks again after its wait, buys at home, and sets off for the factory base by route time.
    await run(sim, 900, () => hauler.record?.stage === "travel");
    const leg = hauler.record!;
    expect([leg.stage, leg.target]).toEqual(["travel", factory.id]);
    expect(leg.arrive - leg.depart).toBeGreaterThan(10);
    const carried = hauler.items.get(PART_A) ?? 0;
    expect(carried).toBeGreaterThan(0);
    expect(home.stock.get(PART_A)).toBe(3 * DEFAULTS.stationPartsTarget - carried);
    // A save keeps the record where it is.
    const { sim: into } = world({ haulers: true });
    into.setLanes(sim.lanes);
    roundTrip(sim, into);
    expect(into.laneHaulers[0].record).toEqual(leg);
    // It arrives when the record says, and sells into the factory base's real storage.
    await run(sim, leg.arrive - sim.now + 1);
    expect(hauler.record!.stage).toBe("docked");
    expect(hauler.items.get(PART_A) ?? 0).toBeLessThan(carried);
    expect(factory.stock.get(PART_A) ?? 0).toBeGreaterThan(0);
    expect(sim.laneMoved("l1")).toBeGreaterThan(0);
    // The camera comes: it's flown again, in the dock.
    Object.assign(sim.ship, { x: hauler.ship.x + 500, y: hauler.ship.y, px: hauler.ship.x + 500, py: hauler.ship.y });
    await run(sim, 0.1);
    expect(hauler.record).toBeNull();
    expect(sim.dockedAt(hauler.ship)).toBe(factory.body);
  }, 60000);

  it("counts a round trip once it has come in to an end three times, its spawn the first; an idle lane is settled", async () => {
    const { sim, home, factory, hauler } = lane();
    // Nothing to carry: it waits idle, and a dead lane is as warm as it gets.
    expect(hauler.idle).toBe(true);
    expect(sim.lanesRoundTripped()).toBe(true);
    hauler.waitUntil = null;
    expect(sim.lanesRoundTripped()).toBe(false);
    // A lane longer than the warm-up could see round-tripped isn't waited for.
    expect(sim.lanesRoundTripped(1)).toBe(true);
    expect(sim.laneArrivals.get("l1")).toBe(1);
    // Asking again at the same end isn't an arrival.
    sim.laneTrade(hauler, home);
    expect(sim.laneArrivals.get("l1")).toBe(1);
    sim.laneTrade(hauler, factory);
    sim.laneTrade(hauler, home);
    expect(sim.lanesRoundTripped()).toBe(true);
  });
});

// Traders (`docs/lanes-prices-plan.md`, step 4): traffic trades by earnings and news.
describe("traders", () => {
  /** Home and the factory base, emptied of goods, with one traffic miner of home's. */
  function market(tuning: Partial<typeof WORLD> = {}): { sim: Sim; home: Base; factory: Base; pilot: ReturnType<Sim["trafficPilotOf"]> & object } {
    const { sim } = world({ trafficRacers: 1, tradeEdge: 0.2, ...tuning });
    const [home, factory] = sim.bases;
    for (const base of sim.bases) {
      for (const id of [...base.stock.keys()]) if (itemDef(id)?.type !== "blueprint") base.stock.delete(id);
      base.ore.clear();
    }
    const pilot = sim.traffic[0];
    if (pilot) {
      pilot.ship.credits = 5000;
      sim.setOre(pilot.ship, 0);
    }
    return { sim, home, factory, pilot };
  }

  /** What a board would post for one good at a station now: its sell and buy price. */
  function priceNews(sim: Sim, base: Base, id: PartId): Report {
    return { base: base.id, item: id, price: sim.price(sim.at(base), SHIP, id), buys: sim.buysHere(base, id) ? sim.price(SHIP, sim.at(base), id) : 0, seen: sim.now };
  }

  it("boards post each good's price as they swap news: what the station sells at and buys at, seen now", async () => {
    const { sim, factory } = market({ trafficRacers: 0 });
    factory.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    dockAt(sim, sim.ship, factory.body);
    await run(sim, 0.1);
    const report = factory.board.find((each) => each.base === factory.id && each.item === PART_A)!;
    expect(isGoodsReport(report)).toBe(true);
    expect(report.price).toBe(sim.price(sim.at(factory), SHIP, PART_A));
    expect(report.buys).toBe(sim.price(SHIP, sim.at(factory), PART_A));
    expect(report.buys!).toBeLessThan(report.price);
    expect(sim.ship.news.some((each) => each.base === factory.id && each.item === PART_A)).toBe(true);
  });

  it("finds the trade its news says pays best, and a stale report can send it to a shortage already filled", async () => {
    const { sim, home, factory, pilot } = market();
    // The factory base is glutted with part A, home has none: dear there, cheap here.
    factory.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    dockAt(sim, pilot.ship, factory.body);
    pilot.ship.news = [priceNews(sim, factory, PART_A), priceNews(sim, home, PART_A)];
    const plan = sim.bestTrade(pilot)!;
    expect([plan.source, plan.to, plan.item]).toEqual([factory, home, PART_A]);
    expect(plan.sell).toBeGreaterThan(plan.buy);
    expect(plan.count).toBeGreaterThan(0);
    // Out of fuel range, with fuel on, it isn't a trade.
    sim.tuning.fuel = true;
    const fuel = pilot.ship.fuel;
    pilot.ship.fuel = 0;
    expect(sim.bestTrade(pilot)).toBeNull();
    pilot.ship.fuel = fuel;
    sim.tuning.fuel = false;
    // Only what it knows counts: with no word of home, there's no trade.
    pilot.ship.news = [priceNews(sim, factory, PART_A)];
    expect(sim.bestTrade(pilot)).toBeNull();
    // It buys on the news it had; by the time it sells, home is full, and it sells for less.
    const bought = sim.traderBuy(pilot.ship, factory, PART_A, plan.count, plan.sell);
    expect(bought).toBe(plan.count);
    home.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    dockAt(sim, pilot.ship, home.body);
    const credits = pilot.ship.credits;
    const sold = sim.traderSell(pilot.ship, home, PART_A);
    expect(sold).toBe(bought);
    expect(pilot.ship.credits - credits).toBeLessThan(plan.sell * bought);
  });

  it("trades only when it beats its mining by the edge, flies it, sells it, and decides again at its next dock", async () => {
    const { sim, home, factory, pilot } = market();
    factory.stock.set(PART_A, 3 * DEFAULTS.stationPartsTarget);
    pilot.ship.news = [priceNews(sim, home, PART_A)];
    dockAt(sim, pilot.ship, factory.body);
    // Its mining earns next to nothing: the trade wins.
    pilot.rates = [0.001];
    await run(sim, 30, () => pilot.carrying !== null);
    expect(pilot.carrying).toMatchObject({ to: home.id, item: PART_A });
    const carried = pilot.ship.hold.filter((placed) => placed.module.part === PART_A).length;
    expect(carried).toBeGreaterThan(0);
    // Bought here, at the factory base, out of its real storage.
    // (it uses part A itself too, so maybe more went).
    expect(factory.stock.get(PART_A)).toBeLessThanOrEqual(3 * DEFAULTS.stationPartsTarget - carried);
    // Bought parts survive a save, and so does what its mining earns.
    const { sim: into } = world({ trafficRacers: 1 });
    roundTrip(sim, into);
    expect(into.traffic[0].carrying).toEqual(pilot.carrying);
    expect(into.traffic[0].rates).toEqual([0.001]);
    await run(sim, 1200, () => pilot.carrying === null);
    expect(pilot.carrying).toBeNull();
    expect(home.stock.get(PART_A) ?? 0).toBeGreaterThan(0);
    expect(sim.flowCounts.tradeRuns).toBe(1);
    // A trade's earnings aren't mining's.
    expect(pilot.rates).toEqual([0.001]);
  }, 60000);

  it("sells ore where its news says ore pays best, less the trip at what its mining earns, its home counted higher", async () => {
    const { sim, home, factory, pilot } = market();
    // Just out of home's dock with a load: home is the nearest.
    const dock = sim.dockPoint(false, home.body);
    Object.assign(pilot.ship, { x: dock.x + 2000, y: dock.y, px: dock.x + 2000, py: dock.y });
    sim.setOre(pilot.ship, 5);
    const news = (homeBuys: number, factoryBuys: number): Report[] => [
      { base: home.id, item: PLAIN, price: homeBuys, buys: homeBuys, seen: sim.now },
      { base: factory.id, item: PLAIN, price: factoryBuys, buys: factoryBuys, seen: sim.now },
    ];
    pilot.rates = [0];
    // Far better at the factory base, and the trip costs nothing: it goes there.
    pilot.ship.news = news(10, 30);
    expect(sim.oreBuyer(pilot)).toBe(factory);
    // Within the home bonus, home wins: the nearest, as before.
    pilot.ship.news = news(10, 10.5);
    expect(sim.oreBuyer(pilot)).toBeNull();
    // A miner whose time is dear doesn't make the trip.
    pilot.ship.news = news(10, 30);
    pilot.rates = [10];
    expect(sim.oreBuyer(pilot)).toBeNull();
    // Stale news is no news.
    pilot.rates = [0];
    pilot.ship.news = news(10, 30).map((report) => ({ ...report, seen: sim.now - DEFAULTS.newsLife - 1 }));
    expect(sim.oreBuyer(pilot)).toBeNull();
  });
});

describe("blocks as items", () => {
  it("are as big as the block item's recipe says, and made by the workshop out of the parts it holds", async () => {
    expect(itemDef("block")!.recipe!.inputs).toEqual([{ item: PART_A, n: 8 }]);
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
