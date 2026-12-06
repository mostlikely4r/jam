import { afterEach, describe, expect, it } from "vitest";
import { devCard } from "./chart";
import { lacking, newFactory, pickStockJob, targetOf, tickFactory, type FactoryData, type FactoryJob, type FactoryStore } from "./factories";
import { homeSim } from "./home";
import { BLUEPRINT_TIME, blueprintItemId, defaultRecipeTime, itemDef, itemsFileNow, recipeFor, recipesFor, useItemsFile, type ItemsFile } from "./items";
import { HULL_INFO } from "./fitting";
import { partOf, type PartId } from "./parts";
import { roundTrip } from "./save";
import { type Base, type Sim, TICK } from "./sim";
import { buyNow, sellsHulls, withoutAmmo, breatheNow } from "./testing";
import { DEFAULTS } from "./tuning";

// Factories, `docs/recipes-factories-plan.md` steps 1-2: the recipe shape, the factory part and
// the workshop that builds what the player buys behind a bar.

/** A store in memory, counting what goes in and out. */
function store(start: Record<string, number>, room = Infinity): FactoryStore & { counts: Map<string, number> } {
  const counts = new Map(Object.entries(start));
  const used = () => [...counts.values()].reduce((sum, n) => sum + n, 0);
  return {
    counts,
    held: (id) => counts.get(id) ?? 0,
    take: (id, n) => counts.set(id, (counts.get(id) ?? 0) - n),
    put: (id, n) => counts.set(id, (counts.get(id) ?? 0) + n),
    fits: (_id, n) => used() + n <= room,
    label: (id) => (id === "ore" ? "Ore" : id === "silicon" ? "Silicon" : id),
  };
}

const ORE_FACTORY: FactoryData = { kind: "ore", speed: 2, mode: "stock", targets: { carbonFibre: 10, siliconWafer: 2 } };

describe("a factory made to stock", () => {
  it("runs a recipe in its time over its speed, taking the inputs when it starts and putting the output in storage", async () => {
    const factory = newFactory("m");
    // Read from the recipe, so the test holds whatever the shipped file asks for.
    const { time, inputs } = recipeFor("carbonFibre")!;
    const n = inputs[0].n;
    const held = store({ ore: 2 * n, silicon: 0 });
    tickFactory(factory, ORE_FACTORY, 0, held, () => {});
    // Started: the inputs are gone, nothing is made yet.
    expect(factory.state).toEqual({ is: "working", makes: "carbonFibre" });
    expect(held.held("ore")).toBe(n);
    expect(held.held("carbonFibre")).toBe(0);
    tickFactory(factory, ORE_FACTORY, time / ORE_FACTORY.speed - 0.01, held, () => {});
    expect(held.held("carbonFibre")).toBe(0);
    tickFactory(factory, ORE_FACTORY, 0.02, held, () => {});
    expect(held.held("carbonFibre")).toBe(1);
    // And the next run started in the time left.
    expect(held.held("ore")).toBe(0);
  });

  it("makes the output furthest below its target, as a share of the target", async () => {
    // Carbon fibre at 5 of 10 is half full; silicon wafer at 0 of 2 is empty, so silicon wafer comes first.
    const pick = pickStockJob(ORE_FACTORY, store({ ore: 10, silicon: 10, carbonFibre: 5, siliconWafer: 0 }));
    expect(pick && "job" in pick ? pick.job.makes : null).toBe("siliconWafer");
    // Silicon wafer at 1 of 2 is half, carbon fibre at 2 of 10 a fifth: carbon fibre.
    const next = pickStockJob(ORE_FACTORY, store({ ore: 10, silicon: 10, carbonFibre: 2, siliconWafer: 1 }));
    expect(next && "job" in next ? next.job.makes : null).toBe("carbonFibre");
  });

  it("makes another below its target when the furthest below can't be made", async () => {
    const pick = pickStockJob(ORE_FACTORY, store({ ore: 10, silicon: 0, carbonFibre: 5, siliconWafer: 0 }));
    expect(pick && "job" in pick ? pick.job.makes : null).toBe("carbonFibre");
  });

  it("waits, naming the input it lacks, and is idle with nothing below target", async () => {
    const factory = newFactory("m");
    // Silicon wafer, at none of its 2, is furthest below: it waits on that one.
    tickFactory(factory, ORE_FACTORY, 1, store({ ore: 1, silicon: 0, carbonFibre: 5 }), () => {});
    expect(factory.state).toEqual({ is: "waiting", makes: "siliconWafer", on: ["1 Silicon"] });
    expect(factory.job).toBeNull();
    tickFactory(factory, ORE_FACTORY, 1, store({ carbonFibre: 10, siliconWafer: 2 }), () => {});
    expect(factory.state).toEqual({ is: "idle" });
  });

  it("waits for room in storage", async () => {
    const factory = newFactory("m");
    tickFactory(factory, { ...ORE_FACTORY, targets: { carbonFibre: 10 } }, 1, store({ ore: 2 }, 2), () => {});
    expect(factory.state).toEqual({ is: "waiting", makes: "carbonFibre", on: ["room in storage"] });
  });

  it("works through its orders before anything of its own", async () => {
    const factory = newFactory("m");
    const order: FactoryJob = { makes: "x", yields: 1, left: 4, total: 4, order: { kind: "hull", model: "floater", from: "racer", net: 0 } };
    factory.queue.push(order);
    const done: FactoryJob[] = [];
    const n = recipeFor("carbonFibre")!.inputs[0].n;
    const held = store({ ore: n });
    tickFactory(factory, ORE_FACTORY, 1, held, (job) => done.push(job));
    expect(held.held("ore")).toBe(n);
    tickFactory(factory, ORE_FACTORY, 1, held, (job) => done.push(job));
    expect(done).toEqual([order]);
    // In the time it had left, it started on its own.
    expect(held.held("ore")).toBe(0);
  });
});

/** The part on a ship's gun mount: read through a function, so a `delete` before it doesn't narrow it away. */
function gunOn(ship: Sim["ship"]): string | undefined {
  return ship.fit.gun?.part;
}

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  stationStartParts: 100,
  stationStorage: 1000000,
  stationUnlocks: false,
};

async function run(sim: Sim, seconds: number): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** The player in a racer, docked at the home station with credits to spend. */
async function docked(): Promise<{ sim: Sim; base: Base }> {
  const sim = withoutAmmo(homeSim(1, { ...WORLD, floaterStart: false }));
  const dock = sim.dockPoint(false, sim.station);
  sim.ship.x = sim.ship.px = dock.x;
  sim.ship.y = sim.ship.py = dock.y;
  sim.ship.vx = sim.ship.vy = 0;
  sim.ship.credits = 100000;
  await run(sim, 0.1);
  expect(sim.isDocked()).toBe(true);
  return { sim, base: sim.baseAt()! };
}

/** Seconds a workshop at the station's speed takes to make a module. */
function buildTime(sim: Sim, base: Base, id: string): number {
  const workshop = sim.factoryFor(base, "workshop")!;
  return recipeFor(id)!.time / sim.factoryData(base, workshop)!.speed;
}

describe("blueprints and holes", () => {
  const HOLE: FactoryData = { kind: "hole", speed: 2, mode: "stock", targets: { fuel: 3, blueprint: 0 } };

  it("derives a blueprint item for every module, made by a hole from nothing", async () => {
    const gun = itemDef(blueprintItemId("gun1"))!;
    expect(gun).toMatchObject({ type: "blueprint", shape: { w: 1, h: 1 }, price: itemDef("gun1")!.blueprintPrice });
    expect(gun.icon.mark).toBe("BP");
    expect(recipeFor(blueprintItemId("gun1"))).toMatchObject({ inputs: [], conditions: { factory: "hole" }, time: BLUEPRINT_TIME });
    // A module is made only where its blueprint is held.
    expect(recipeFor("gun1")!.conditions.blueprint).toBe(blueprintItemId("gun1"));
    expect(recipesFor("hole").map((recipe) => recipe.makes)).toContain("fuel");
  });

  it("waits on a module's blueprint, naming it, and not on it once it's held", async () => {
    const recipe = recipeFor("gun1")!;
    const inputs = Object.fromEntries(recipe.inputs.map((each) => [each.item, each.n]));
    expect(lacking(recipe, store(inputs))).toEqual([`the ${blueprintItemId("gun1")}`]);
    expect(lacking(recipe, store({ ...inputs, [blueprintItemId("gun1")]: 1 }))).toEqual([]);
    // Held, never used up: a run leaves it where it was.
    const held = store({ ...inputs, [blueprintItemId("gun1")]: 1 });
    const pick = pickStockJob({ kind: "workshop", speed: 1, mode: "stock", targets: { gun1: 1 } }, held);
    expect(pick && "job" in pick ? pick.job.makes : null).toBe("gun1");
    expect(held.held(blueprintItemId("gun1"))).toBe(1);
  });

  it("reads a target by the item's id, then its type; a hole with none makes while there's room", async () => {
    expect(targetOf(HOLE, "fuel")).toBe(3);
    expect(targetOf(HOLE, blueprintItemId("gun1"))).toBe(0);
    expect(targetOf({ ...HOLE, targets: {} }, "fuel")).toBe(Infinity);
    expect(targetOf({ kind: "ore", speed: 1, mode: "stock" }, "carbonFibre")).toBe(0);
  });

  it("makes its goods from nothing at its rate, into storage, up to its target", async () => {
    const factory = newFactory("m");
    const held = store({});
    const every = recipeFor("fuel")!.time / HOLE.speed;
    tickFactory(factory, HOLE, 0, held, () => {});
    expect(factory.state).toEqual({ is: "working", makes: "fuel" });
    tickFactory(factory, HOLE, every * 2 + 1e-6, held, () => {});
    expect(held.held("fuel")).toBe(2);
    tickFactory(factory, HOLE, every * 5, held, () => {});
    expect(held.held("fuel")).toBe(3);
    expect(factory.state).toEqual({ is: "idle" });
  });

  it("stops when its storage is full", async () => {
    const factory = newFactory("m");
    const held = store({}, 2);
    tickFactory(factory, { ...HOLE, targets: {} }, 600, held, () => {});
    expect([...held.counts.values()].reduce((sum, n) => sum + n, 0)).toBe(2);
    expect(factory.state).toMatchObject({ is: "waiting", on: ["room in storage"] });
  });
});

describe("the workshop", () => {
  it("is on every station the frame comes with: made to order, at speed 20", async () => {
    const sim = homeSim(1, { ...WORLD });
    for (const base of sim.bases) {
      const workshop = sim.factoryFor(base, "workshop")!;
      expect(sim.factoryData(base, workshop)).toEqual({ kind: "workshop", speed: 20, mode: "order" });
    }
  });

  it("takes a gun's parts when it's bought, and puts it on its mount when the bar fills, about 3 s on", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    delete ship.fit.gun;
    const inputs = recipeFor("gun1")!.inputs;
    const before = inputs.map((each) => sim.stockOf(base, each.item as PartId));
    const credits = ship.credits;
    expect(sim.buyPart(ship, "gun1")).toBe(true);
    // Paid for, its parts taken, and on order: not on the ship yet.
    expect(ship.credits).toBe(credits - sim.partPrice("gun1"));
    expect(inputs.map((each) => sim.stockOf(base, each.item as PartId))).toEqual(before.map((n, i) => n - inputs[i].n));
    expect(ship.fit.gun).toBeUndefined();
    const seconds = buildTime(sim, base, "gun1");
    expect(seconds).toBeCloseTo(3);
    expect(sim.ordersAt(base)).toEqual([{ makes: "gun1", progress: 0, seconds }]);
    await run(sim, seconds / 2);
    expect(sim.ordersAt(base)[0].progress).toBeCloseTo(0.5, 1);
    await run(sim, seconds / 2 + 0.1);
    // It comes empty; the dock fills its box (`docs/gun-box-plan.md`).
    expect(ship.fit.gun).toMatchObject({ part: "gun1", wear: 0 });
    expect(sim.ordersAt(base)).toEqual([]);
    // Made, and counted as made.
    expect(sim.itemFlow.get("gun1" as PartId)).toBe(1);
  });

  it("refuses with the words it always did when the station is short of parts", async () => {
    const { sim, base } = await docked();
    // Short of the main part of its recipe: the words name what's missing and how many.
    const main = recipeFor("gun2")!.inputs[0];
    base.stock.set(main.item as PartId, main.n - 1);
    expect(sim.buyPart(sim.ship, "gun2")).toBe(false);
    expect(sim.buyRefused).toBe(`The station needs ${main.n} ${partOf(main.item as PartId).label} to make it`);
    expect(sim.ordersAt(base)).toEqual([]);
  });

  it("hands a whole one in the store over at once", async () => {
    const { sim, base } = await docked();
    delete sim.ship.fit.gun;
    base.stock.set("gun1" as PartId, 1);
    expect(sim.buyPart(sim.ship, "gun1")).toBe(true);
    expect(sim.ship.fit.gun).toEqual({ part: "gun1", wear: 0 });
    expect(sim.ordersAt(base)).toEqual([]);
  });

  it("gives an AI buyer what it buys at once", async () => {
    const { sim, base } = await docked();
    const ship = sim.ship;
    // The same docked racer, as another ship: not the player's, so no bar.
    sim.ship = { ...ship, fit: { ...ship.fit } };
    delete ship.fit.gun;
    expect(sim.buyPart(ship, "gun1")).toBe(true);
    expect(gunOn(ship)).toBe("gun1");
    expect(sim.ordersAt(base)).toEqual([]);
  });

  it("plans a second buy round the first: the mount it holds is taken", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    delete ship.fit.gun;
    expect(sim.buyPart(ship, "gun1")).toBe(true);
    expect(sim.whereBuyGoes(ship, "gun2")).toBe("hold");
    expect(sim.buyPart(ship, "gun2")).toBe(true);
    await run(sim, buildTime(sim, base, "gun1") + buildTime(sim, base, "gun2") + 0.2);
    expect(gunOn(ship)).toBe("gun1");
    // Beside the dock's ammo boxes for the new Gun 1, only the gun 2 is in the bay.
    expect(ship.hold.map((item) => item.module.part).filter((part) => (part as string) !== "ammo")).toEqual(["gun2"]);
  });

  it("finishes an order after you've left, and keeps it in your locker there", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    delete ship.fit.gun;
    expect(sim.buyPart(ship, "gun1")).toBe(true);
    // Away from the dock before the bar fills.
    ship.x = ship.px = ship.x + 5000;
    await run(sim, buildTime(sim, base, "gun1") + 0.2);
    expect(sim.isDocked()).toBe(false);
    expect(ship.fit.gun).toBeUndefined();
    expect(sim.lockerAt(base).items.map((item) => item.module.part)).toEqual(["gun1"]);
  });

  it("builds a hull behind the bar, and swaps it in when it's done", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    sellsHulls(sim.shopBase(), ["floater"]);
    expect(sim.buyHull(ship, "floater")).toBe(true);
    expect(ship.model).toBe("racer");
    // One hull at a time.
    expect(sim.planHull(ship, "floater")).toEqual({ refused: "A hull is on order already" });
    const workshop = sim.factoryFor(base, "workshop")!;
    const seconds = sim.hullWorkTime("floater") / sim.factoryData(base, workshop)!.speed;
    expect(sim.ordersAt(base).map((order) => order.makes)).toEqual(["floater"]);
    await run(sim, seconds + 0.2);
    expect(ship.model).toBe("floater");
    expect(sim.hullOnOrder()).toBe(false);
  });

  it("gives the hull it hands over its own programs, as a bought one comes", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    sellsHulls(sim.shopBase(), ["floater"]);
    expect(ship.software.has("clickMove")).toBe(false);
    expect(sim.buyHull(ship, "floater")).toBe(true);
    const workshop = sim.factoryFor(base, "workshop")!;
    await run(sim, sim.hullWorkTime("floater") / sim.factoryData(base, workshop)!.speed + 0.2);
    expect(ship.model).toBe("floater");
    expect([...ship.software].sort()).toEqual([...HULL_INFO.floater.programs].sort());
    expect(ship.programs).toEqual(HULL_INFO.floater.programs);
  });

  it("keeps a finished hull until you're back in its dock", async () => {
    const { sim, base } = await docked();
    const { ship } = sim;
    sellsHulls(sim.shopBase(), ["floater"]);
    expect(sim.buyHull(ship, "floater")).toBe(true);
    ship.x = ship.px = ship.x + 5000;
    await run(sim, sim.hullWorkTime("floater") / 20 + 0.2);
    expect(ship.model).toBe("racer");
    expect(sim.ordersAt(base)).toEqual([{ makes: "floater", progress: 1, seconds: 0 }]);
    const dock = sim.dockPoint(false, sim.station);
    ship.x = ship.px = dock.x;
    ship.y = ship.py = dock.y;
    ship.vx = ship.vy = 0;
    await run(sim, 0.2);
    expect(ship.model).toBe("floater");
    expect(sim.ordersAt(base)).toEqual([]);
  });

  it("keeps an order through a save, and hands it over after", async () => {
    const { sim, base } = await docked();
    delete sim.ship.fit.gun;
    expect(sim.buyPart(sim.ship, "gun1")).toBe(true);
    await run(sim, 1);
    const into = homeSim(2, { ...WORLD });
    roundTrip(sim, into);
    const there = into.bases.find((each) => each.id === base.id)!;
    expect(into.ordersAt(there).map((order) => order.makes)).toEqual(["gun1"]);
    expect(into.ordersAt(there)[0].progress).toBeGreaterThan(0.2);
    await run(into, 3);
    expect(gunOn(into.ship)).toBe("gun1");
  });

  it("shows on the station's dev card: working while it builds, idle after", async () => {
    const { sim, base } = await docked();
    delete sim.ship.fit.gun;
    expect(devCard(sim, base)!.factories[0]).toMatchObject({ text: "Workshop ×20: idle", state: "idle", progress: null });
    sim.buyPart(sim.ship, "gun1");
    await run(sim, 1);
    const card = devCard(sim, base)!;
    expect(card.factories[0]).toMatchObject({ text: "Workshop ×20: making Gun 1", state: "working" });
    expect(card.factories[0].progress).toBeGreaterThan(0.2);
    // A part its services use keeps the services' target.
    const fibre = "carbonFibre" as PartId;
    expect(card.storage.find((item) => item.label === partOf(fibre).label)).toMatchObject({ held: sim.stockOf(base, fibre), target: WORLD.stationPartsTarget });
    await run(sim, 3);
    expect(devCard(sim, base)!.factories[0].state).toBe("idle");
  });
});

describe("recipes in an older file", () => {
  const keep = itemsFileNow();
  afterEach(() => useItemsFile(keep));

  it("read `from` as the inputs, and take the time and the factory from the item's type", async () => {
    const old = JSON.parse(JSON.stringify(keep)) as ItemsFile;
    const fibre = keep.items.find((item) => item.id === "carbonFibre")!.recipe!.inputs;
    const gun = keep.items.find((item) => item.id === "gun1")!.recipe!.inputs;
    for (const item of old.items) {
      if (!item.recipe) continue;
      const { inputs } = item.recipe;
      item.recipe = { from: inputs } as never;
    }
    useItemsFile(old);
    expect(recipeFor("gun1")).toEqual({ makes: "gun1", inputs: gun, conditions: { factory: "workshop", blueprint: "blueprint:gun1" }, time: defaultRecipeTime("module", gun, 1) });
    expect(recipeFor("carbonFibre")).toEqual({ makes: "carbonFibre", inputs: fibre, conditions: { factory: "ore" }, time: 2 });
  });
});

describe("buyNow, for tests", () => {
  it("hands the order over at once", async () => {
    const { sim } = await docked();
    delete sim.ship.fit.gun;
    expect(buyNow(sim, sim.ship, "gun1")).toBe(true);
    expect(gunOn(sim.ship)).toBe("gun1");
  });
});
