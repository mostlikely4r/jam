import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { homeFields, homeSim, homeStations } from "./home";
import { DEFAULTS } from "./tuning";
import { blueprintItemId, moduleIds, recipeFor } from "./items";
import { roundTrip } from "./save";
import { type FieldSpec, isGoodsReport, MAX_HULL, type Poi, type Report, type Ship, Sim, type StationSpec, TICK } from "./sim";
import { placeParts } from "./frameParts";
import { buyNow, PLAIN_PART, withPlainBlock, withOreFactory, breathe, breatheNow } from "./testing";

type Loose = Parameters<typeof placeParts>[0];
/** A spec with a station's settings named one by one, as they were before they were parts on its frame. */
function withParts(spec: Partial<StationSpec> & Loose): Partial<StationSpec> {
  const { shipyard, storage, unlocked, wanted, programs, hulls, items, projects, radio, guards, ...rest } = spec;
  const parts = placeParts({ shipyard, storage, unlocked, wanted, programs, hulls, items, projects, radio, guards });
  return { ...rest, parts: { ...parts, ...rest.parts } };
}


// Written for wrecks that happen at once, with a bare hull straight away: critical, the pod
// and the choice at the yard have their own tests in fitting.test.ts.
Object.assign(DEFAULTS, { criticalSeconds: 0, askHull: false });

afterEach(breathe);

// A service's parts here are the plain block's carbon fibre, 20 credits a part (`withPlainBlock`).
let restoreItems = () => {};
beforeAll(() => (restoreItems = withPlainBlock()));
afterAll(() => restoreItems());

const WORLD = {
  ...DEFAULTS,
  // Flat goods quotes (`docs/lanes-prices-plan.md`): these tests read ore and parts at worth.
  quoteEmpty: 1,
  quoteFull: 1,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  stationUnlocks: false,
  tradeEdge: 1e9,
  rockCount: 40,
  fieldOrbitRadius: 60000,
  fieldOrbitPeriod: 10800,
  repairCost: 1,
  stationStartParts: 1000,
  stationStorage: 100000,
  stationReserveParts: 0,
};

const FAR = 2.4;
/** Every module but the all-round tractor: what both stations sell, until a test says otherwise. */
const ALL_BUT_360 = moduleIds().filter((id) => id !== "tractorAll");

/** A second field far round the first one's orbit, and a second base just past it. */
function world(tuning: Partial<typeof WORLD> = {}, outpost: Partial<StationSpec> & Loose = {}): { sim: Sim; outpost: Poi } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
  const orbit = (apart: number) => [{ radius: 60000, period: 10800, phase: home + apart, sign: 1 as const }];
  const second: FieldSpec = {
    id: "second:0",
    name: "Second",
    radius: 3000,
    rocks: 40,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: 2000,
    carryNone: 8000,
    rotationPeriod: 0,
    orbits: orbit(FAR),
  };
  const spec: StationSpec = {
    id: "outpost:0",
    name: "Outpost",
    rotationPeriod: 300,
    orbits: orbit(FAR + 0.12),
    carryFull: 2000,
    carryNone: 6000,
    ...withParts({ shipyard: true, unlocked: ALL_BUT_360, ...outpost }),
  };
  sim.applyLayout(homeFields(sim, second), homeStations(sim, spec));
  return { sim, outpost: sim.bases[1].body };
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

async function run(sim: Sim, seconds: number, each?: () => boolean | void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (each?.()) return;
    await breatheNow(i);
  }
}

describe("a second base", () => {
  it("is where the designer put it, and turns", async () => {
    const { sim, outpost } = world();
    const turned = outpost.rotation;
    await run(sim, 5);
    expect(sim.docks).toEqual([sim.station, outpost]);
    expect(outpost.rotation).not.toBe(turned);
    expect(Math.hypot(outpost.x - sim.extraFields[1].poi.x, outpost.y - sim.extraFields[1].poi.y)).toBeLessThan(8000);
  });

  it("buys ore and repairs out of its own money and store, not the first base's", async () => {
    // Without a service ring: where there is one, the player's ore goes in only through it.
    const { sim, outpost } = world({}, { parts: { intake: null } });
    const { ship } = sim;
    const [first, second] = sim.bases;
    dockAt(sim, ship, outpost);
    sim.setOre(ship, 5);
    ship.hull = 50;
    const before = { ore: sim.oreCount(first.ore), parts: sim.stockOf(first, PLAIN_PART), credits: first.account.credits };
    const secondOre = sim.oreCount(second.ore);
    const secondParts = sim.stockOf(second, PLAIN_PART);
    await run(sim, 20);
    expect(sim.dockedAt(ship)).toBe(outpost);
    expect(sim.oreIn(ship)).toBe(0);
    expect(ship.earned).toBe(5 * sim.plainOrePrice());
    expect(sim.oreCount(second.ore)).toBe(secondOre + 5);
    expect(ship.hull).toBeGreaterThan(50);
    expect(sim.stockOf(second, PLAIN_PART)).toBeLessThan(secondParts);
    expect({ ore: sim.oreCount(first.ore), parts: sim.stockOf(first, PLAIN_PART), credits: first.account.credits }).toEqual(before);
  });

  it("has a shop of its own, which sells from its own parts", async () => {
    const { sim, outpost } = world();
    const { ship } = sim;
    const [first, second] = sim.bases;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    expect(sim.atShop(ship)).toBe(true);
    expect(sim.baseAt(ship)).toBe(second);
    const firstParts = sim.stockOf(first, PLAIN_PART);
    expect(buyNow(sim, ship, "strafe")).toBe(true);
    expect(sim.stockOf(second, PLAIN_PART)).toBeLessThan(sim.tuning.stationStartParts);
    expect(sim.stockOf(first, PLAIN_PART)).toBe(firstParts);
    // Out of parts there means out of parts there, whatever the first base holds.
    second.stock.set(PLAIN_PART, 0);
    expect(buyNow(sim, ship, "reverse")).toBe(false);
    dockAt(sim, ship, sim.station);
    expect(buyNow(sim, ship, "reverse")).toBe(true);
  });

  it("charges a rebuild to the base that does it", async () => {
    const { sim, outpost } = world({ rebuildCost: 300 });
    const { ship } = sim;
    const [first, second] = sim.bases;
    ship.x = outpost.x + 3000;
    ship.y = outpost.y;
    const firstCredits = first.account.credits;
    const secondCredits = second.account.credits;
    (sim as unknown as { wreckShip(ship: Ship): void }).wreckShip(ship);
    expect(sim.dockedAt(ship)).toBe(outpost);
    expect(second.account.credits).toBe(secondCredits + sim.hullPrice(ship.model));
    expect(first.account.credits).toBe(firstCredits);
  });

  it("trades with a lane hauler on the hauler's own account: its spare ore out, paid as it goes", async () => {
    // Credits enough for the whole load: a station pays for ore only out of what it holds (starter-system-plan step 4).
    const start = 100000;
    const { sim } = world({ haulers: true, stationStartCredits: start, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull });
    // The first base has an ore factory, so it wants ore; the second has twice its target of it.
    sim.applyLayout(sim.extraFields.map((extra) => extra.spec), [withOreFactory(sim.bases[0].spec), sim.bases[1].spec]);
    const [first, second] = sim.bases;
    second.ore = new Map([["ore", 2 * DEFAULTS.oreTarget]]);
    first.ore = new Map();
    sim.setLanes([{ id: "l1", from: second.id, to: first.id, haulers: 1 }]);
    await run(sim, 1);
    const hauler = sim.laneHaulers[0];
    expect(hauler.ship.credits).toBeLessThan(DEFAULTS.laneStartCredits);
    expect(sim.oreCount(second.ore)).toBeLessThan(2 * DEFAULTS.oreTarget);
    expect(second.account.credits).toBeGreaterThan(start);
    // It flies its ore over and sells it at the first base, for more than it paid.
    await run(sim, 900, () => hauler.bound === first.id && hauler.traded);
    expect(sim.dockedAt(hauler.ship)).toBe(first.body);
    expect(hauler.ship.credits).toBeGreaterThan(DEFAULTS.laneStartCredits);
    expect(first.account.credits).toBeLessThan(start);
  }, 60000);

  it("keeps what it holds through a save, and a save from before keeps it as new", async () => {
    const { sim } = world();
    sim.bases[1].ore = new Map([["ore", 77]]);
    sim.bases[1].account.credits = 4321;
    sim.bases[0].ore = new Map([["ore", 11]]);
    const { sim: into } = world();
    roundTrip(sim, into);
    expect(into.bases[1].ore.get("ore")).toBe(77);
    expect(into.bases[1].account.credits).toBe(4321);
    expect(into.bases[0].ore.get("ore")).toBe(11);
    expect(into.bases[0].body).toBe(into.station);
  });

  it("starts the designer's bases out as starter bases on a new game", async () => {
    const { sim } = world();
    sim.bases[1].ore = new Map([["ore", 77]]);
    sim.reset(5);
    expect(sim.bases.length).toBe(2);
    expect(sim.bases[1].ore.get("ore")).toBe(sim.tuning.stationStartOre);
    expect(sim.bases[0].body).toBe(sim.station);
  });

  it("rebuilds a wreck when it's the nearest with a shipyard, and otherwise the station does", async () => {
    const wreck = (shipyard: boolean) => {
      const { sim, outpost } = world({}, { shipyard });
      const { ship } = sim;
      ship.x = outpost.x + 3000;
      ship.y = outpost.y;
      (sim as unknown as { wreckShip(ship: Ship): void }).wreckShip(ship);
      return { sim, outpost, at: sim.dockedAt(ship) };
    };
    const yard = wreck(true);
    expect(yard.at).toBe(yard.outpost);
    expect(yard.sim.ship.hull).toBe(MAX_HULL);
    const none = wreck(false);
    expect(none.at).toBe(none.sim.station);
  });

  it("is what the pointers point at from near it, with the field next to it", async () => {
    const { sim, outpost } = world();
    expect(sim.nearestDock(outpost.x + 1000, outpost.y)).toBe(outpost);
    expect(sim.miningFieldAt(outpost.x, outpost.y).id).toBe("second:0");
    expect(sim.nearestDock(sim.station.x, sim.station.y)).toBe(sim.station);
  });

  it("is where traffic near it sells its load", async () => {
    const { sim, outpost } = world({ trafficRacers: 1 });
    const { ship } = sim.traffic[0];
    ship.x = ship.px = outpost.x + 1500;
    ship.y = ship.py = outpost.y + 1500;
    ship.vx = ship.vy = 0;
    sim.setOre(ship, sim.cargoSpace(ship));
    const [first, second] = sim.bases.map((base) => sim.oreCount(base.ore));
    await run(sim, 120, () => sim.oreIn(ship) === 0 && !sim.onBeam(ship));
    expect(sim.oreIn(ship)).toBe(0);
    expect(sim.oreCount(sim.bases[1].ore)).toBeGreaterThan(second);
    expect(sim.oreCount(sim.bases[0].ore)).toBe(first);
  }, 60000);

  it("takes ships docked in it along when the designer moves it, and goes when it's taken away", async () => {
    const { sim, outpost } = world();
    const { ship } = sim;
    dockAt(sim, ship, outpost);
    sim.step();
    const spec = sim.bases[1].spec!;
    const moved: StationSpec = { ...spec, orbits: [{ ...spec.orbits[0], phase: spec.orbits[0].phase + 0.05 }] };
    sim.applyLayout(undefined, homeStations(sim, moved));
    expect(sim.dockedAt(ship)).toBe(outpost);
    sim.applyLayout(undefined, homeStations(sim));
    expect(sim.docks).toEqual([sim.station]);
  });
});

describe("a second base's own defence", () => {
  it("has defenders of its own from the start, which guard the field by it", async () => {
    const { sim, outpost } = world({ defenders: 1 });
    sim.reset(4);
    const defenders = sim.fighters.filter((pilot) => pilot.ship.faction === "defender").map((pilot) => pilot.ship);
    expect(defenders.map((ship) => ship.home).sort()).toEqual(["outpost:0", "station"]);
    const theirs = defenders.find((ship) => ship.home === "outpost:0")!;
    expect(sim.homeBaseOf(theirs)).toBe(sim.bases[1]);
    // Its money is its own, not its station's (`docs/starter-system-plan.md`, step 7).
    expect(sim.accountOf(theirs)).toBe(theirs);
    await run(sim, 90);
    const second = sim.extraFields[1].poi;
    expect(Math.hypot(theirs.x - second.x, theirs.y - second.y)).toBeLessThan(9000);
    expect(Math.hypot(theirs.x - outpost.x, theirs.y - outpost.y)).toBeLessThan(15000);
  }, 60000);

  it("replaces its own lost traffic from its own parts, and the first base doesn't", async () => {
    const { sim, outpost } = world({ trafficRacers: 1, defenders: 0, defenderPrice: 0, rebuildCost: 100 });
    const [first, second] = sim.bases;
    const { ship } = sim.traffic[0];
    ship.x = outpost.x + 2000;
    ship.y = outpost.y;
    // Its home is the second base: its pod flies there (`docs/starter-system-plan.md`, step 10).
    ship.home = second.id;
    (sim as unknown as { wreckShip(ship: Ship, now: boolean): void }).wreckShip(ship, true);
    expect(sim.pods.map((pod) => pod.base)).toEqual([second.id]);
    expect(second.lostTraffic).toEqual([]);
    // The rebuild comes the tick its pod is in.
    let firstParts = sim.stockOf(first, PLAIN_PART);
    let secondParts = sim.stockOf(second, PLAIN_PART);
    for (let i = 0; i < 120 * 300 && sim.pods.length > 0; i++) {
      firstParts = sim.stockOf(first, PLAIN_PART);
      secondParts = sim.stockOf(second, PLAIN_PART);
      sim.step();
    }
    expect(first.lostTraffic).toEqual([]);
    expect(sim.traffic.length).toBe(1);
    expect(sim.stockOf(second, PLAIN_PART)).toBeLessThan(secondParts);
    expect(sim.stockOf(first, PLAIN_PART)).toBe(firstParts);
    expect(sim.dockedAt(sim.traffic[0].ship)).toBe(outpost);
  });

  it("keeps its defenders' home and its lost traffic through a save", async () => {
    const { sim } = world({ defenders: 1 });
    sim.reset(4);
    sim.bases[1].lostTraffic.push({ model: "floater", credits: -40, defender: true });
    const { sim: into } = world();
    roundTrip(sim, into);
    expect(into.bases[1].lostTraffic).toEqual([{ model: "floater", credits: -40, defender: true }]);
    expect(into.fighters.filter((pilot) => pilot.ship.faction === "defender").map((pilot) => pilot.ship.home).sort()).toEqual(["outpost:0", "station"]);
  });
});

describe("blueprints per base", () => {
  it("sells a held part only where its blueprint is held, even when shops need no blueprints", async () => {
    // The outpost starts with the all-round tractor's parts, whatever its recipe is.
    const { sim, outpost } = world({}, { unlocked: moduleIds(), items: recipeFor("tractorAll")!.inputs });
    const { ship } = sim;
    ship.credits = 100000;
    expect(buyNow(sim, ship, "tractorAll")).toBe(false);
    expect(sim.fundBlueprint(ship, "tractorAll")).toBe(false);
    dockAt(sim, ship, outpost);
    expect(sim.unlocked("tractorAll")).toBe(true);
    expect(buyNow(sim, ship, "tractorAll")).toBe(true);
    expect(ship.parts.has("tractorAll")).toBe(true);
  });

  it("isn't sold anywhere when no base holds it", async () => {
    const { sim, outpost } = world();
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    expect(buyNow(sim, ship, "tractorAll")).toBe(false);
    dockAt(sim, ship, sim.station);
    expect(buyNow(sim, ship, "tractorAll")).toBe(false);
  });

  it("puts what a ship pays toward a blueprint into the base it's docked at", async () => {
    // A station that sells nothing and wants a module: it's the one that orders it.
    const { sim, outpost } = world({ stationUnlocks: true, stationCashBuffer: 1e9 }, { unlocked: [], wanted: ["reverse"] });
    const { ship } = sim;
    const [first, second] = sim.bases;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    expect(sim.unlocked("reverse", second)).toBe(false);
    expect(sim.fundBlueprint(ship, "reverse")).toBe(true);
    expect(second.blueprintsOrdered.has("reverse")).toBe(true);
    expect(first.blueprintsOrdered.has("reverse")).toBe(false);
    // With no haulers, what's ordered arrives straight away, at that base only.
    await run(sim, 1);
    expect(sim.unlocked("reverse", second)).toBe(true);
    expect(first.blueprintsOrdered.has("reverse")).toBe(false);
  });

  it("sells only the programs on a station's list, every one without a list, and a blueprint item it comes to hold as well", async () => {
    const { sim, outpost } = world({}, { programs: ["spinStabilizer"] });
    const { ship } = sim;
    const [home, second] = sim.bases;
    ship.credits = 100000;
    expect(sim.unlocked("autopilot", home)).toBe(true);
    expect(sim.unlocked("spinStabilizer", second)).toBe(true);
    expect(sim.unlocked("autopilot", second)).toBe(false);
    expect(sim.shopLists("autopilot", second)).toBe(false);
    dockAt(sim, ship, outpost);
    expect(buyNow(sim, ship, "autopilot")).toBe(false);
    // Nothing to fund: the station doesn't want it.
    expect(sim.fundBlueprint(ship, "autopilot")).toBe(false);
    expect(buyNow(sim, ship, "spinStabilizer")).toBe(true);
    sim.stockItem(second, blueprintItemId("autopilot") as never, 1);
    expect(sim.unlocked("autopilot", second)).toBe(true);
  });

  it("sells the hulls on a station's list that the hull file has, and none without a list", async () => {
    const { sim } = world({}, { hulls: ["floater", "nonsense"] });
    const [home, second] = sim.bases;
    expect(sim.hullsSold(home)).toEqual([]);
    expect(sim.hullsSold(second)).toEqual(["floater"]);
  });

  it("only lets a base that builds projects order them", async () => {
    const { sim, outpost } = world({ stationUnlocks: true, stationCashBuffer: 1e9 });
    const { ship } = sim;
    ship.credits = 100000;
    dockAt(sim, ship, outpost);
    expect(sim.fundBlueprint(ship, "deposit")).toBe(false);
    expect(sim.blueprintQueue(sim.bases[1])).not.toContain("deposit");
    expect(sim.blueprintQueue(sim.bases[0])).toContain("deposit");
  });

  it("keeps each base's blueprints through a save, as items in its storage", async () => {
    const { sim } = world({}, { unlocked: ["gun2"], wanted: ["reverse"] });
    const held = (base: Sim["bases"][number]) => moduleIds().filter((id) => sim.holdsBlueprint(base, id));
    for (const id of moduleIds()) sim.bases[0].stock.delete(blueprintItemId(id) as never);
    sim.stockItem(sim.bases[0], blueprintItemId("strafe") as never, 1);
    sim.bases[0].blueprints = new Set(["drone" as never]);
    sim.bases[1].blueprintPaid.set("reverse", 40);
    const { sim: into } = world();
    roundTrip(sim, into);
    expect(held(into.bases[0])).toEqual(["strafe"]);
    expect([...into.bases[0].blueprints]).toEqual(["drone"]);
    expect(held(into.bases[1])).toEqual(["gun2"]);
    expect([...into.bases[1].blueprints]).toEqual([]);
    expect([...into.bases[1].wanted]).toEqual(["reverse"]);
    expect(into.bases[1].blueprintPaid.get("reverse")).toBe(40);
  });

  it("turns a module's or a program's blueprint held as a flag, as older saves have it, into its item", async () => {
    const { sim } = world({}, { unlocked: ["gun2"], programs: ["retro"] });
    sim.bases[1].stock.delete(blueprintItemId("gun2") as never);
    sim.bases[1].blueprints = new Set(["strafe" as never, "autopilot" as never]);
    const { sim: into } = world();
    roundTrip(sim, into);
    const base = into.bases[1];
    expect([...base.blueprints]).toEqual([]);
    expect(into.holdsBlueprint(base, "strafe")).toBe(true);
    expect(into.holdsBlueprint(base, "gun2")).toBe(false);
    expect(into.unlocked("strafe", base)).toBe(true);
    expect(into.holdsBlueprint(base, "autopilot")).toBe(true);
    expect(into.unlocked("autopilot", base)).toBe(true);
  });
});

describe("traffic of each base", () => {
  it("starts at work in the field by its own base, for every base alike", async () => {
    const { sim } = world({ trafficRacers: 1, trafficFloaters: 1 });
    sim.reset(1);
    expect(sim.traffic).toHaveLength(4);
    for (const base of sim.bases) {
      const theirs = sim.traffic.filter((pilot) => pilot.ship.home === base.id);
      const field = sim.baseField(base);
      expect(theirs.map((pilot) => pilot.ship.model).sort()).toEqual(["floater", "racer"]);
      expect(theirs.every((pilot) => pilot.working === field.id)).toBe(true);
      expect(theirs.every((pilot) => Math.hypot(pilot.ship.x - field.poi.x, pilot.ship.y - field.poi.y) < field.radius)).toBe(true);
    }
  });
});

describe("traffic away from its base", () => {
  it("goes back to the field by its own base after selling at another", async () => {
    const { sim, outpost } = world({ trafficRacers: 1, fieldWanderChance: 0, trafficRecords: false });
    sim.reset(1);
    const theirs = sim.traffic.find((pilot) => pilot.ship.home === sim.bases[1].id)!;
    const ours = sim.traffic.find((pilot) => pilot !== theirs)!;
    expect(theirs.ship.home).toBe(sim.bases[1].id);
    for (const [pilot, at] of [[theirs, sim.station], [ours, outpost]] as const) {
      pilot.working = "nowhere";
      dockAt(sim, pilot.ship, at);
    }
    sim.step();
    expect(theirs.working).toBe("second:0");
    expect(ours.working).toBe("first");
  });
});

describe("the news board", () => {
  /** Word of modules and ore: the board's goods prices aside (`docs/lanes-prices-plan.md`, step 4). */
  const words = (reports: Report[]) => reports.filter((report) => !isGoodsReport(report));
  const undock = (sim: Sim, ship: Ship) => {
    ship.x = ship.px = sim.station.x + 20000;
    ship.y = ship.py = sim.station.y;
    sim.step();
  };

  it("carries word of a held part from the base that sells it to the next dock, with when it was seen", async () => {
    const { sim, outpost } = world({}, { unlocked: moduleIds() });
    const { ship } = sim;
    const [first, second] = sim.bases;
    dockAt(sim, ship, outpost);
    sim.step();
    const seen = sim.now;
    expect(words(second.board)).toEqual([{ base: second.id, item: "tractorAll", price: sim.partPrice("tractorAll"), seen: expect.any(Number) }]);
    expect(words(ship.news)).toHaveLength(1);
    undock(sim, ship);
    expect(words(first.board)).toHaveLength(0);
    dockAt(sim, ship, sim.station);
    sim.step();
    expect(words(first.board)).toHaveLength(1);
    expect(words(first.board)[0].base).toBe(second.id);
    expect(words(first.board)[0].seen).toBeLessThanOrEqual(seen);
    // Its goods prices came along too, seen at the base that posted them.
    expect(first.board.some((report) => isGoodsReport(report) && report.base === second.id)).toBe(true);
  });

  it("swaps once per stay, keeps the newest word, and drops what's too old", async () => {
    const { sim } = world({ newsLife: 600 });
    const { ship } = sim;
    const [first, second] = sim.bases;
    first.board = [{ base: second.id, item: "tractorAll", price: 600, seen: sim.now - 100 }];
    ship.news = [{ base: second.id, item: "tractorAll", price: 500, seen: sim.now - 10 }];
    dockAt(sim, ship, sim.station);
    sim.step();
    expect(words(first.board).map((report) => report.price)).toEqual([500]);
    // While it stays, a new word on the board isn't picked up again.
    first.board = [];
    sim.step();
    expect(first.board).toEqual([]);
    undock(sim, ship);
    ship.news = [{ base: second.id, item: "tractorAll", price: 500, seen: sim.now - 601 }];
    dockAt(sim, ship, sim.station);
    sim.step();
    expect(words(first.board)).toEqual([]);
    expect(words(ship.news)).toEqual([]);
  });

  it("is said on the radio by a ship that brings word the board didn't have, but not by the player", async () => {
    const { sim, outpost } = world({ trafficRacers: 1, trafficRecords: false, chatter: true }, { unlocked: moduleIds() });
    sim.reset(1);
    const theirs = sim.traffic.find((pilot) => pilot.ship.home === sim.bases[1].id)!.ship;
    const said = () => {
      const lines = sim.events.flatMap((event) => (event.type === "chatter" ? [event.text] : []));
      sim.events.length = 0;
      return lines;
    };
    // The player brings it first: posted, but nobody says so.
    dockAt(sim, sim.ship, outpost);
    sim.step();
    undock(sim, sim.ship);
    dockAt(sim, sim.ship, sim.station);
    sim.step();
    expect(words(sim.bases[0].board)).toHaveLength(1);
    for (let i = 0; i < Math.round(3 / TICK); i++) sim.step();
    expect(said().some((line) => line.includes("tractor"))).toBe(false);
    // A traffic ship brings it to a board that has forgotten it.
    sim.bases[0].board = [];
    theirs.news = [];
    theirs.newsFrom = null;
    dockAt(sim, theirs, outpost);
    sim.step();
    expect(words(theirs.news)).toHaveLength(1);
    dockAt(sim, theirs, sim.station);
    const lines: string[] = [];
    for (let i = 0; i < Math.round(3 / TICK); i++) {
      sim.step();
      lines.push(...said());
    }
    expect(lines.filter((line) => /outpost.*all-round tractor.*600|all-round tractor.*outpost/i.test(line))).toHaveLength(1);
    expect(lines.some((line) => line.includes("on the board"))).toBe(true);
  });

  it("is passed on to the player by the station, once, when they dock where the board has word they hadn't heard", async () => {
    const { sim, outpost } = world({ chatter: true });
    const [first, second] = sim.bases;
    first.board = [{ base: second.id, item: "tractorAll", price: 600, seen: sim.now }];
    const lines: string[] = [];
    const listen = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / TICK); i++) {
        sim.step();
        for (const event of sim.events) if (event.type === "chatter" && event.text.includes("tractor")) lines.push(event.text);
        sim.events.length = 0;
      }
    };
    dockAt(sim, sim.ship, sim.station);
    listen(3);
    expect(lines).toEqual([expect.stringMatching(/all-round tractor.*outpost|outpost.*all-round tractor/i)]);
    undock(sim, sim.ship);
    dockAt(sim, sim.ship, sim.station);
    listen(3);
    expect(lines).toHaveLength(1);
    expect(outpost).toBeDefined();
  });

  it("isn't swapped with pirates or defenders", async () => {
    const { sim } = world();
    const [first, second] = sim.bases;
    const ship = sim.ship;
    ship.faction = "defender";
    ship.news = [{ base: second.id, item: "tractorAll", price: 500, seen: sim.now }];
    dockAt(sim, ship, sim.station);
    sim.step();
    expect(first.board).toEqual([]);
  });

  it("keeps boards and what ships have heard through a save", async () => {
    const { sim, outpost } = world({}, { unlocked: moduleIds() });
    dockAt(sim, sim.ship, outpost);
    sim.step();
    const { sim: into } = world({}, { unlocked: moduleIds() });
    roundTrip(sim, into);
    expect(words(into.bases[1].board)).toHaveLength(1);
    expect(words(into.ship.news)).toHaveLength(1);
    expect(words(into.ship.news)[0].item).toBe("tractorAll");
    // Goods prices, with what the base buys at, keep too.
    expect(into.bases[1].board.filter(isGoodsReport)).toEqual(sim.bases[1].board.filter(isGoodsReport));
  });
});

describe("escape pods (`docs/starter-system-plan.md`, step 10)", () => {
  type Wrecks = { wreckShip(ship: Ship, now: boolean): void };

  /** A defender of the outpost's, wrecked by the home station, far from its own. */
  function lostByTheWrongStation(): { sim: Sim; outpost: Poi } {
    const made = world({ defenders: 1 });
    const { sim } = made;
    const defender = sim.fighters.find((pilot) => pilot.ship.faction === "defender" && pilot.ship.home === sim.bases[1].id)!.ship;
    defender.post = "a post";
    defender.credits = 900;
    const by = sim.dockPoint(false, sim.bases[0].body);
    defender.x = defender.px = by.x + 600;
    defender.y = defender.py = by.y;
    (sim as unknown as Wrecks).wreckShip(defender, true);
    return made;
  }

  const outposts = (sim: Sim) => sim.fighters.filter((pilot) => pilot.ship.faction === "defender" && pilot.ship.home === sim.bases[1].id);

  it("a lost defender's pod flies to its home, not the nearest station, and it's rebuilt there once it's in, not before", () => {
    const { sim, outpost } = lostByTheWrongStation();
    expect(sim.pods.map((pod) => pod.base)).toEqual([sim.bases[1].id]);
    expect(sim.pods[0].lost).toMatchObject({ defender: true, credits: 900, post: "a post" });
    let steps = 0;
    for (; steps < Math.round(600 / TICK) && sim.pods.length > 0; steps++) {
      expect(outposts(sim)).toHaveLength(0);
      sim.step();
    }
    expect(sim.pods).toEqual([]);
    const [rebuilt] = outposts(sim);
    expect(rebuilt.ship.post).toBe("a post");
    expect(rebuilt.ship.credits).toBe(900 - sim.tuning.defenderPrice);
    expect(sim.dockedAt(rebuilt.ship)).toBe(outpost);
    // Over a hundred thousand units: not there in a moment.
    expect(steps * TICK).toBeGreaterThan(30);
  });

  it("out of view a pod is a trip record, in by the clock at the time a flown one would take", () => {
    const { sim } = lostByTheWrongStation();
    const pod = sim.pods[0];
    for (let i = 0; i < Math.round(5 / TICK) && !pod.record; i++) sim.step();
    const record = pod.record!;
    expect(record).toBeDefined();
    const dock = sim.dockPoint(false, sim.bases[1].body);
    const distance = Math.hypot(dock.x - record.fromX, dock.y - record.fromY);
    expect(record.arrive - record.start).toBeCloseTo(sim.podFlightSeconds(distance, pod.accel), 0);
    while (sim.pods.length > 0) sim.step();
    expect(Math.abs(sim.now - record.arrive)).toBeLessThan(2 * TICK);
  });

  it("in view a pod is flown, at speed, all the way in", () => {
    const { sim } = lostByTheWrongStation();
    sim.setView({ x: 0, y: 0, reach: 1e9 });
    const pod = sim.pods[0];
    let fastest = 0;
    for (let i = 0; i < Math.round(600 / TICK) && sim.pods.length > 0; i++) {
      sim.step();
      expect(pod.record).toBeUndefined();
      fastest = Math.max(fastest, Math.hypot(pod.vx, pod.vy));
    }
    expect(sim.pods).toEqual([]);
    expect(fastest).toBeGreaterThan(sim.tuning.podSpeed * 0.9);
    expect(outposts(sim)).toHaveLength(1);
  });

  it("a lost lane hauler's lane waits for its pod before it counts down to a new one", () => {
    const { sim } = world({ haulers: true });
    sim.setLanes([{ id: "l1", from: sim.bases[0].id, to: sim.bases[1].id, haulers: 1 }]);
    sim.step();
    const [hauler] = sim.laneHaulers;
    const by = sim.dockPoint(false, sim.bases[1].body);
    hauler.ship.x = hauler.ship.px = by.x + 3000;
    hauler.ship.y = hauler.ship.py = by.y;
    sim.devWreckHauler(hauler);
    expect(sim.pods.map((pod) => pod.base)).toEqual([sim.bases[0].id]);
    expect(sim.laneLost).toHaveLength(1);
    for (let i = 0; i < Math.round(30 / TICK); i++) sim.step();
    // On the way, the wait is no time on the clock.
    expect(sim.laneLost[0].at - sim.now).toBeGreaterThan(1e9);
    expect(sim.laneHaulers).toHaveLength(0);
    while (sim.pods.length > 0) sim.step();
    expect(sim.laneLost[0].at).toBeCloseTo(sim.now + sim.tuning.laneRespawn, 0);
  });

  it("pods on their way keep through a save", () => {
    const { sim } = lostByTheWrongStation();
    for (let i = 0; i < Math.round(3 / TICK); i++) sim.step();
    const { sim: into } = world({ defenders: 1 });
    roundTrip(sim, into);
    expect(into.pods).toEqual(sim.pods);
    while (into.pods.length > 0) into.step();
    expect(outposts(into)).toHaveLength(1);
  });
});
