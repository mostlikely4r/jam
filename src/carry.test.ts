import { afterEach, describe, expect, it } from "vitest";
import { newFactory, tickFactory, type FactoryData, type FactoryStore } from "./factories";
import { frameMountSpot } from "./frameParts";
import { homeSim } from "./home";
import { itemsFileNow, recipeFor, useItemsFile, type ItemsFile } from "./items";
import type { PartId } from "./parts";
import { HAULER, SHIP } from "./pricing";
import { type Base, type Ship, type Sim } from "./sim";
import { withOreFactory } from "./testing";
import { DEFAULTS } from "./tuning";

// Prices from the hole, `docs/starter-system-plan.md` slice 1: recipes that make more than one, a
// station's carry from its lane to the hole, its ore and fuel floors, and paying only from what it holds.

const ORE = "ore" as PartId;
const FUEL = "fuel" as PartId;
const FIBRE = "carbonFibre" as PartId;

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  chatter: false,
  stationStartParts: 0,
  stationStorage: 1000000,
  stationStartCredits: 100000,
  stationUnlocks: false,
  haulers: false,
  fuel: false,
  floaterStart: false,
};

/** Home, with an ore factory or none, and a hole `out` away from it, with a hauled lane between them unless `lane` is false. */
function world(options: { out?: number; factory?: boolean; lane?: boolean } = {}): { sim: Sim; home: Base; hole: Base } {
  const { out = 20000, factory = true, lane = true } = options;
  const sim = homeSim(1, WORLD);
  const spec = sim.bases[0].spec;
  const far = {
    ...spec,
    id: "hole:0",
    name: "Hole",
    orbits: [...spec.orbits, { radius: out, period: 0, phase: 0, sign: 1 as const }],
    parts: {
      ...spec.parts,
      shop: null,
      shipyard: null,
      workshop: { part: "factory", kind: "hole", speed: 1, mode: "stock", targets: { fuel: 500, blueprint: 0 } },
      trade: { part: "trade", buys: ["ore"], sells: [], sink: true },
    },
  } as typeof spec;
  sim.applyLayout(undefined, [factory ? withOreFactory(spec) : spec, far]);
  const [home, hole] = sim.bases;
  if (lane) sim.setLanes([{ id: "l1", from: home.id, to: hole.id, haulers: 1 }]);
  return { sim, home, hole };
}

/** The carry the plan asks for: a hauler's round trip at the hole's fuel price, over a quarter of its hold. */
function expectedCarry(sim: Sim, length: number): number {
  const { tuning } = sim;
  return ((2 * length) / 1000) * tuning.recordFuelFloater * tuning.fuelPrice / (tuning.carryLoadShare * tuning.haulerVolume);
}

function dock(sim: Sim, ship: Ship): void {
  ship.x = ship.px = sim.station.x + frameMountSpot("station", "dock")!.x;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
}

describe("a recipe's output count", () => {
  const keep = itemsFileNow();
  afterEach(() => useItemsFile(keep));

  it("makes that many in a run, and one without it", () => {
    const file = JSON.parse(JSON.stringify(keep)) as ItemsFile;
    const ammo = file.items.find((item) => item.id === "ammo")!;
    ammo.recipe = { inputs: [{ item: "steel", n: 1 }], conditions: { factory: "ammo" }, yields: 4, time: 5 };
    useItemsFile(file);
    expect(recipeFor("ammo")!.yields).toBe(4);
    const counts = new Map<string, number>([["steel", 1]]);
    const held: FactoryStore = {
      held: (id) => counts.get(id) ?? 0,
      take: (id, n) => void counts.set(id, (counts.get(id) ?? 0) - n),
      put: (id, n) => void counts.set(id, (counts.get(id) ?? 0) + n),
      fits: () => true,
      label: (id) => id,
    };
    const data: FactoryData = { kind: "ammo", speed: 1, mode: "stock", targets: { ammo: 100 } };
    const factory = newFactory("m");
    tickFactory(factory, data, 0, held, () => {});
    tickFactory(factory, data, 5.01, held, () => {});
    expect(counts.get("ammo")).toBe(4);
    expect(counts.get("steel")).toBe(0);
    // Without a count, one.
    delete ammo.recipe.yields;
    useItemsFile(file);
    expect(recipeFor("ammo")!.yields ?? 1).toBe(1);
  });
});

describe("the carry", () => {
  it("is a hauler's round trip to the hole at its fuel price, over a quarter of its hold, and grows with the lane", () => {
    const near = world({ out: 20000 });
    const far = world({ out: 40000 });
    expect(near.sim.carryOf(near.home)).toBeCloseTo(expectedCarry(near.sim, 20000), 6);
    expect(far.sim.carryOf(far.home)!).toBeGreaterThan(near.sim.carryOf(near.home)!);
    expect(far.sim.carryOf(far.home)).toBeCloseTo(expectedCarry(far.sim, 40000), 6);
    // The quarter is a tuning value.
    near.sim.tuning.carryLoadShare = 0.5;
    expect(near.sim.carryOf(near.home)).toBeCloseTo(expectedCarry(near.sim, 20000), 6);
  });

  it("is none for a hole, or a station with no hauled lane to one", () => {
    const { sim, home, hole } = world({ lane: false });
    expect(sim.carryOf(home)).toBeNull();
    expect(sim.carryOf(hole)).toBeNull();
    sim.setLanes([{ id: "l1", from: home.id, to: hole.id, haulers: 0 }]);
    expect(sim.carryOf(home)).toBeNull();
    expect(sim.carryText(home)).toMatch(/no floors/);
    sim.setLanes([{ id: "l1", from: home.id, to: hole.id, haulers: 1 }]);
    expect(sim.carryText(home)).toMatch(/^Carry .* ore floor .* fuel at least /);
    // The dev tooltip shows it; the player's doesn't.
    expect(sim.stationTip(home, sim.ship, true).text).toContain(sim.carryText(home));
    expect(sim.stationTip(home, sim.ship).text).not.toContain("Carry");
  });
});

describe("prices from the hole", () => {
  it("a station full of ore pays its floor for it, the hole's price less the carry, not below", () => {
    const { sim, home } = world();
    const floor = sim.worth(ORE) - sim.carryOf(home)!;
    home.ore.set(ORE, 1e6);
    expect(sim.price(SHIP, sim.at(home), ORE, 100)).toBe(Math.round(floor * 100));
    expect(sim.price(HAULER, sim.at(home), ORE, 100)).toBe(Math.round(floor * 100));
    // And sells it at no less: what a hauler pays it.
    expect(sim.price(sim.at(home), HAULER, ORE, 100)).toBe(Math.round(floor * 100));
    // With no lane to the hole there's no floor: the quote alone.
    const bare = world({ lane: false });
    bare.home.ore.set(ORE, 1e6);
    expect(bare.sim.price(SHIP, bare.sim.at(bare.home), ORE, 100)).toBe(Math.round(bare.sim.worth(ORE) * DEFAULTS.quoteFull * 100));
  });

  it("pays no more for an ore than the part it makes from it brings in, and only its floor for ore it makes nothing from", () => {
    const { sim, home } = world();
    home.ore.clear();
    const recipe = recipeFor(FIBRE)!;
    const n = recipe.inputs.find((each) => each.item === ORE)!.n;
    const cap = (sim.worth(FIBRE) * (recipe.yields ?? 1)) / n;
    // Empty, the quote is twice the worth; the cap holds it down unless it's above that.
    expect(sim.price(SHIP, sim.at(home), ORE, 100)).toBe(Math.round(Math.min(cap, sim.worth(ORE) * DEFAULTS.quoteEmpty) * 100));
    const plain = world({ factory: false });
    plain.home.ore.clear();
    const floor = plain.sim.worth(ORE) - plain.sim.carryOf(plain.home)!;
    expect(plain.sim.price(SHIP, plain.sim.at(plain.home), ORE, 100)).toBe(Math.round(floor * 100));
    // And passes it on to haulers at that, short of it or not: a hauler's margin to the hole is the carry.
    plain.home.ore.set(ORE, 5);
    expect(plain.sim.price(plain.sim.at(plain.home), HAULER, ORE, 100)).toBe(Math.round(floor * 100));
    // One that makes something from it asks its quote, as any good, while short.
    home.ore.set(ORE, 5);
    expect(sim.price(sim.at(home), HAULER, ORE)).toBeGreaterThan(sim.worth(ORE));
  });

  it("sells fuel at no less than the hole's price plus the carry", () => {
    const { sim, home } = world();
    sim.tuning.fuel = true;
    home.stock.set(FUEL, 1e6);
    expect(sim.fuelUnitPrice(home)).toBeCloseTo(sim.tuning.fuelPrice + sim.carryOf(home)!, 9);
    // Bought as a good (by a hauler, a trader) too.
    expect(sim.price(sim.at(home), SHIP, FUEL, 100)).toBe(Math.round((sim.tuning.fuelPrice + sim.carryOf(home)!) * 100));
    // Short of fuel it asks more, as before.
    home.stock.set(FUEL, 0);
    expect(sim.fuelUnitPrice(home)).toBeGreaterThan(sim.tuning.fuelPrice + sim.carryOf(home)!);
  });
});

describe("paying only from what it holds", () => {
  it("a station with no credits buys none of your ore, and it stays aboard", () => {
    const { sim, home } = world();
    home.account.credits = 0;
    dock(sim, sim.ship);
    for (let i = 0; i < 4; i++) sim.ship.hold.push({ module: { part: ORE, wear: 0 }, x: i, y: 0, turned: false });
    const sale = sim.oreSale(home);
    expect(sale.sold).toBe(0);
    expect(sale.takes).toBe(false);
    expect(sim.stationTip(home).text).toMatch(/Can't pay for your 4 ore/);
    const credits = sim.ship.credits;
    for (let i = 0; i < 300; i++) sim.step();
    expect(sim.oreIn(sim.ship)).toBe(4);
    expect(sim.ship.credits).toBe(credits);
    expect(home.account.credits).toBe(0);
  });

  it("with a little, it buys as many as it can pay for and no more", () => {
    const { sim, home } = world();
    const each = sim.price(SHIP, sim.at(home), ORE);
    home.account.credits = each * 2 + 1;
    dock(sim, sim.ship);
    for (let i = 0; i < 4; i++) sim.ship.hold.push({ module: { part: ORE, wear: 0 }, x: i, y: 0, turned: false });
    expect(sim.oreSale(home).sold).toBe(2);
    for (let i = 0; i < 300; i++) sim.step();
    expect(sim.oreIn(sim.ship)).toBe(2);
    expect(home.account.credits).toBeGreaterThanOrEqual(0);
  });

  it("a trader can't sell it ore it can't pay for", () => {
    const { sim, home } = world();
    home.account.credits = 0;
    sim.ship.hold.push({ module: { part: ORE, wear: 0 }, x: 0, y: 0, turned: false });
    expect(sim.traderSell(sim.ship, home, ORE)).toBe(0);
    expect(sim.traderSell(sim.ship, home, ORE, true)).toBe(0);
    expect(sim.oreIn(sim.ship)).toBe(1);
  });
});
