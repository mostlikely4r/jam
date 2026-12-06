import { afterEach, describe, expect, it } from "vitest";
import { cashRetired, RETIRED_WORTH } from "./gone";
import { homeSim } from "./home";
import { itemDef, itemsFileNow, recipeFor, useItemsFile, type ItemsFile } from "./items";
import { partOf, type PartId } from "./parts";
import { type Base, PLAIN_ORE, type Sim, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow, buyNow, withOreFactory, withoutAmmo } from "./testing";

afterEach(breathe);

/**
 * `docs/starter-system-plan.md`, slice 4: shops make what they sell from parts (step 16), services
 * spend the recipe of what they mend or make (step 16), a station values its ore by what it makes
 * (step 3, read with one part a station), and an old save's retired goods are paid out (step 17).
 * Each test builds its own recipes, so the items file can hold whatever it likes.
 */
const QUIET = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  stationUnlocks: false,
  stationStartCredits: 100000,
  stationStorage: 100000,
  stationReserveParts: 0,
};

const FIBRE = "carbonFibre" as PartId;
const STEEL = "steel" as PartId;
const WAFER = "siliconWafer" as PartId;

const shipped = itemsFileNow();
afterEach(() => useItemsFile(shipped));

/** The items file with these recipes in place of the file's own. */
function withRecipes(recipes: Record<string, { item: string; n: number }[]>): void {
  const file = JSON.parse(JSON.stringify(shipped)) as ItemsFile;
  for (const [id, inputs] of Object.entries(recipes)) file.items.find((item) => item.id === id)!.recipe!.inputs = inputs;
  useItemsFile(file);
}

async function run(sim: Sim, seconds: number): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** The player in a racer, docked at home with credits to spend. */
async function docked(tuning: Partial<typeof QUIET> = {}): Promise<{ sim: Sim; base: Base }> {
  const sim = withoutAmmo(homeSim(1, { ...QUIET, ...tuning }));
  const dock = sim.dockPoint(false, sim.station);
  Object.assign(sim.ship, { x: dock.x, y: dock.y, px: dock.x, py: dock.y, vx: 0, vy: 0, credits: 100000 });
  await run(sim, 0.1);
  expect(sim.isDocked()).toBe(true);
  return { sim, base: sim.baseAt()! };
}

describe("a shop makes what it sells", () => {
  it("sells a module made of two parts with both in stock, and not with one missing, naming it", async () => {
    withRecipes({ gun2: [{ item: STEEL, n: 3 }, { item: FIBRE, n: 2 }] });
    const { sim, base } = await docked({ stationStartParts: 0 });
    base.stock.set(STEEL, 3);
    expect(sim.canSupply(base, "gun2" as PartId)).toBe(false);
    expect(sim.missingFor(base, "gun2" as PartId)).toEqual([`2 ${partOf(FIBRE).label}`]);
    expect(buyNow(sim, sim.ship, "gun2")).toBe(false);
    base.stock.set(FIBRE, 2);
    expect(sim.canSupply(base, "gun2" as PartId)).toBe(true);
    expect(buyNow(sim, sim.ship, "gun2")).toBe(true);
    expect(sim.stockOf(base, STEEL)).toBe(0);
    expect(sim.stockOf(base, FIBRE)).toBe(0);
  });

  it("starts a station with every part its services and its workshop use", async () => {
    withRecipes({ block: [{ item: FIBRE, n: 5 }, { item: STEEL, n: 1 }], gun1: [{ item: WAFER, n: 1 }] });
    const sim = homeSim(1, { ...QUIET, stationStartParts: 7 });
    const base = sim.bases.find((each) => !sim.isHole(each))!;
    expect(sim.serviceItems()).toEqual([FIBRE, STEEL]);
    for (const id of [FIBRE, STEEL, WAFER]) expect(sim.stockOf(base, id), id).toBe(7);
    // And asks haulers for each up to its target.
    expect(sim.goodsTarget(base, FIBRE)).toBe(QUIET.stationPartsTarget);
    expect(sim.goodsTarget(base, WAFER)).toBeGreaterThan(0);
  });

  it("keeps at least one run of the dearest recipe it may run of each part", async () => {
    withRecipes({ commandComputer: [{ item: WAFER, n: 37 }] });
    const sim = homeSim(1, { ...QUIET, itemTarget: 4 });
    const base = sim.bases.find((each) => !sim.isHole(each))!;
    expect(sim.goodsTarget(base, WAFER)).toBe(37);
    base.stock.set(WAFER, 36);
    expect(sim.needsItem(base, WAFER)).toBe(true);
    base.stock.set(WAFER, 37);
    expect(sim.needsItem(base, WAFER)).toBe(false);
  });
});

describe("a service's parts", () => {
  it("are the recipe of the module it mends, or a block's for the hull", async () => {
    withRecipes({ block: [{ item: FIBRE, n: 8 }], gun1: [{ item: STEEL, n: 2 }] });
    const { sim, base } = await docked({ stationStartParts: 100, repairCost: 1, repairSpeed: 1000 });
    // A hull point: a block's worth of carbon fibre by its credits.
    expect(sim.serviceParts(20)).toEqual(new Map([[FIBRE, (8 * 20) / sim.worth("block" as PartId)]]));
    // A worn gun: its own recipe, by the gun's worth.
    const gun = sim.worth("gun1" as PartId);
    expect(sim.serviceParts(gun / 2, "gun1")).toEqual(new Map([[STEEL, 1]]));
    // Mending a worn gun takes steel, and none of the block's carbon fibre.
    sim.ship.fit.gun = { part: "gun1" as PartId, wear: 0.5 };
    const fibre = sim.stockOf(base, FIBRE);
    const steel = sim.stockOf(base, STEEL);
    sim.tuning.repairCost = gun / 2;
    await run(sim, 1);
    expect(sim.ship.fit.gun!.wear).toBeLessThan(0.5);
    expect(sim.stockOf(base, FIBRE)).toBe(fibre);
    expect(sim.stockOf(base, STEEL)).toBeLessThan(steel);
  });

  it("are given back when a broken module is sold back for its parts", async () => {
    withRecipes({ reverse: [{ item: STEEL, n: 4 }] });
    const { sim, base } = await docked({ stationStartParts: 0 });
    sim.ship.fit.thrusterReverse = { part: "reverse" as PartId, wear: 0 };
    // No room in its storage: the whole thruster is broken down into the steel it was made from.
    base.stock.set(FIBRE, (base.stock.get(FIBRE) ?? 0) + Math.floor(sim.storageFree(base)));
    const before = sim.stockOf(base, STEEL);
    expect(sim.sellPart(sim.ship, "reverse" as PartId)).toBe(true);
    expect(sim.stockOf(base, "reverse" as PartId)).toBe(0);
    expect(sim.stockOf(base, STEEL)).toBeGreaterThan(before);
  });

  it("are a station's own ammo's recipe when the dock tops boxes up from none in store", async () => {
    withRecipes({ ammo: [{ item: STEEL, n: 1 }] });
    const { sim, base } = await docked({ stationStartParts: 0 });
    base.stock.delete("ammo" as PartId);
    base.stock.set(STEEL, 0);
    expect(sim.canSupply(base, "ammo" as PartId)).toBe(false);
    base.stock.set(STEEL, 1);
    expect(sim.canSupply(base, "ammo" as PartId)).toBe(true);
  });
});

describe("a station's ore price", () => {
  it("reads only the parts its factory is set to make", () => {
    withRecipes({ carbonFibre: [{ item: PLAIN_ORE, n: 1 }], steel: [{ item: "iron", n: 1 }, { item: PLAIN_ORE, n: 1 }] });
    const sim = homeSim(1, { ...QUIET });
    const spec = sim.bases[0].spec;
    // One that makes carbon fibre only pays for carbon what the fibre brings, not what steel would.
    sim.applyLayout(undefined, [withOreFactory(spec, { [FIBRE]: 100 })]);
    const base = sim.bases[0];
    base.ore.clear();
    const fibre = sim.worth(FIBRE);
    const steel = sim.worth(STEEL) - sim.worth("iron" as PartId);
    expect(steel).toBeGreaterThan(fibre);
    expect(sim.price({ kind: "ship" }, sim.at(base), PLAIN_ORE)).toBeLessThanOrEqual(Math.round(fibre));
    // Set to make steel too, its carbon is worth the steel's share.
    sim.applyLayout(undefined, [withOreFactory(spec, { [FIBRE]: 100, [STEEL]: 100 })]);
    sim.bases[0].ore.clear();
    expect(sim.price({ kind: "ship" }, sim.at(sim.bases[0]), PLAIN_ORE)).toBeGreaterThan(Math.round(fibre));
  });
});

describe("an old save's retired goods", () => {
  it("are paid out at their worth to whoever held them, and taken out", () => {
    const station = { account: { credits: 100 }, stock: new Map([["partA", 10], ["gun1", 1]]), ore: new Map([["oreB", 2], ["ore", 5]]) };
    const hauler = { ship: { credits: 0, hold: [] }, items: new Map([["partB", 1]]) };
    const data = {
      ship: { credits: 50, hold: [{ module: { part: "oreB" } }, { module: { part: "ore" } }] },
      lockers: new Map([["home", { items: [{ module: { part: "partA" } }] }]]),
      drones: [],
      traffic: [],
      fighters: [],
      laneHaulers: [hauler],
      bases: [station],
      pirateOre: new Map([["oreB", 1]]),
      pirateCredits: 0,
      ores: [{ item: "oreB" }, { item: "ore" }],
    };
    const lines: string[] = [];
    const player = cashRetired(data, (line) => lines.push(line));
    expect(player).toBe(RETIRED_WORTH.oreB + RETIRED_WORTH.partA);
    expect(data.ship.credits).toBe(50 + player);
    expect(station.account.credits).toBe(100 + 10 * RETIRED_WORTH.partA + 2 * RETIRED_WORTH.oreB);
    expect(hauler.ship.credits).toBe(RETIRED_WORTH.partB);
    expect(data.pirateCredits).toBe(RETIRED_WORTH.oreB);
    // The ore stores and loose ore keep none; what's still known stays.
    expect([...station.ore.keys()]).toEqual(["ore"]);
    expect(data.ores).toEqual([{ item: "ore" }]);
    expect(lines).toHaveLength(1);
    // Nothing retired is in the items file any more.
    for (const id of Object.keys(RETIRED_WORTH)) expect(itemDef(id)).toBeUndefined();
  });

  it("load into a game, paid out, with a word over the player's ship", () => {
    const sim = homeSim(1, { ...QUIET });
    const base = sim.bases.find((each) => !sim.isHole(each))!;
    type Saved = {
      ship: { credits: number; hold: unknown[] };
      bases: { id: string; stock: Map<string, number> }[];
      lockers: Map<string, { items: unknown[] }>;
    };
    const saved = sim.snapshot() as unknown as Saved;
    const credits = sim.ship.credits;
    saved.ship.hold = [...saved.ship.hold, { module: { part: "partA", wear: 0 }, x: 0, y: 0, bay: undefined }];
    saved.lockers = new Map([[base.id, { items: [{ module: { part: "oreB", wear: 0 }, x: 0, y: 0 }] }]]);
    saved.bases.find((each) => each.id === base.id)!.stock.set("partB", 2);
    const into = homeSim(1, { ...QUIET });
    into.restore(saved);
    const paid = RETIRED_WORTH.partA + RETIRED_WORTH.oreB;
    expect(into.ship.credits).toBe(credits + paid);
    expect(into.events.some((event) => event.type === "bayNote" && event.text.includes(`+${paid}`))).toBe(true);
    expect(into.stockOf(into.bases.find((each) => each.id === base.id)!, "partB" as PartId)).toBe(0);
    expect(recipeFor("partA")).toBeUndefined();
    // Saved and loaded again, nothing retired is left to pay twice.
    const again = homeSim(1, { ...QUIET });
    again.restore(into.snapshot());
    expect(again.ship.credits).toBe(credits + paid);
    expect(again.lockers.get(base.id)?.items ?? []).toEqual([]);
  });
});
