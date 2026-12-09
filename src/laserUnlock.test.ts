import { afterEach, describe, expect, it } from "vitest";
import type { MaterialWant } from "./frameParts";
import { homeFields, homeOf, homeSim, homeStation } from "./home";
import { blueprintItemId, itemDef, recipeFor } from "./items";
import type { PartId, WantedId } from "./parts";
import { roundTrip } from "./save";
import { type Base, type Sim, type StationSpec, TICK } from "./sim";
import { breathe, breatheNow, buyNow, withoutAmmo } from "./testing";
import { DEFAULTS } from "./tuning";

// A station's ideas for a material, and the workshop building from the ore it holds
// (`docs/laser-plan.md`, slice 3). Small worlds built here, never the shipped files.

afterEach(breathe);

const CRYSTAL = "redCrystal" as PartId;
const LASER = "laser" as PartId;
/** What the shipped world's Planet base has ideas for: ten red crystals, and it wants the laser. */
const IDEA: MaterialWant = { item: CRYSTAL, n: 10, wanted: [LASER as WantedId] };
/** The line a shop says when goods give it an idea (`Chatter.ideasFor`). */
const SAID = "on our list now";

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
  rockCount: 20,
  stationStorage: 100000,
  stationStartParts: 100,
  stationStartCredits: 1e6,
  quoteEmpty: 1,
  quoteFull: 1,
};

/** A home station whose shop has these ideas for materials. */
function world(wants: MaterialWant[] = [IDEA], tuning: Partial<typeof QUIET> = {}): { sim: Sim; base: Base } {
  const sim = withoutAmmo(homeSim(1, { ...QUIET, ...tuning }));
  const spec = homeStation(homeOf(sim));
  const shop = { ...(spec.parts!.shop ?? { part: "shop" as const }) } as Record<string, unknown>;
  // The plain home sells the lot, the laser among it: a station that sells it has no idea about it.
  const unlocked = (shop.unlocked as PartId[] | undefined)?.filter((id) => id !== LASER) ?? [];
  const parts = { ...spec.parts, shop: { ...shop, part: "shop" as const, unlocked, wants } } as StationSpec["parts"];
  sim.applyLayout(homeFields(sim), [{ ...spec, parts }]);
  const base = sim.bases[0];
  // A station that doesn't sell it holds no blueprint for it: no idea, as the shipped world's are.
  base.stock.delete(blueprintItemId(LASER) as PartId);
  return { sim, base };
}

/** A run of the sim, and with `heard`, the chatter lines it said. */
async function run(sim: Sim, seconds: number, heard?: string[]): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    if (heard) for (const event of sim.events) if (event.type === "chatter") heard.push(event.text);
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** The player docked at the home station. */
async function dock(sim: Sim): Promise<void> {
  const point = sim.dockPoint(false, sim.station);
  sim.ship.x = sim.ship.px = point.x;
  sim.ship.y = sim.ship.py = point.y;
  sim.ship.vx = sim.ship.vy = 0;
  await run(sim, 0.1);
  expect(sim.isDocked()).toBe(true);
}

/**
 * Sells crystals at the dock until the station holds `n` of them: the bay takes a few at a time,
 * and what it holds sells while it stays docked.
 */
async function sellUntil(sim: Sim, base: Base, n: number, heard?: string[]): Promise<void> {
  const inOre = () => base.ore.get(CRYSTAL) ?? 0;
  for (let guard = 0; guard < 40 && inOre() < n; guard++) {
    sim.placeInBay(sim.ship, CRYSTAL, n - inOre());
    await run(sim, 1, heard);
  }
}

describe("a shop's ideas for a material (laser plan, step 10)", () => {
  it("says nothing at 9 of 10, and adds the laser to its wanted list at the tenth, once", async () => {
    const { sim, base } = world([IDEA], { chatter: true });
    await dock(sim);
    const heard: string[] = [];
    await sellUntil(sim, base, 9, heard);
    expect(sim.heldAt(base, CRYSTAL)).toBe(9);
    expect(base.wanted.has(LASER as WantedId)).toBe(false);
    expect(heard.filter((line) => line.includes(SAID))).toEqual([]);
    // The tenth: it wants the laser, says so once, and the goods stay in stock.
    await sellUntil(sim, base, 10, heard);
    expect(sim.heldAt(base, CRYSTAL)).toBe(10);
    expect([...base.wanted]).toEqual([LASER]);
    expect(heard.filter((line) => line.includes(SAID))).toHaveLength(1);
    // More of them change nothing more.
    await sellUntil(sim, base, 15, heard);
    expect(sim.heldAt(base, CRYSTAL)).toBe(15);
    expect([...base.wanted]).toEqual([LASER]);
    expect(heard.filter((line) => line.includes(SAID))).toHaveLength(1);
  });

  it("does nothing for a shop with no ideas, or one that wants the blueprint already", async () => {
    const none = world([], { chatter: true });
    await dock(none.sim);
    const quiet: string[] = [];
    await sellUntil(none.sim, none.base, 12, quiet);
    expect(none.sim.heldAt(none.base, CRYSTAL)).toBe(12);
    expect([...none.base.wanted]).toEqual([]);
    expect(quiet.filter((line) => line.includes(SAID))).toEqual([]);
    // Already on its list: the goods arrive, and nothing is added again.
    const already = world([IDEA], { chatter: true });
    already.base.wanted.add(LASER as WantedId);
    await dock(already.sim);
    const heard: string[] = [];
    await sellUntil(already.sim, already.base, 12, heard);
    expect(already.sim.heldAt(already.base, CRYSTAL)).toBe(12);
    expect([...already.base.wanted]).toEqual([LASER]);
    expect(heard.filter((line) => line.includes(SAID))).toEqual([]);
  });

  it("keeps the want through a save and a load", async () => {
    const { sim, base } = world([IDEA]);
    await dock(sim);
    await sellUntil(sim, base, 10);
    expect(base.wanted.has(LASER as WantedId)).toBe(true);
    const loaded = homeSim(1, { ...QUIET });
    roundTrip(sim, loaded);
    const back = loaded.bases.find((each) => each.id === base.id)!;
    expect(back.wanted.has(LASER as WantedId)).toBe(true);
    // And the goods that did it are still there.
    expect(loaded.heldAt(back, CRYSTAL)).toBe(10);
  });
});

describe("the dev panel's Give 10 crystals (laser plan, step 12)", () => {
  it("gives the good a station's idea waits for, as far as the bay has room", () => {
    const { sim } = world([IDEA]);
    const given = sim.devGiveMaterials(10);
    expect(given).toBeGreaterThan(0);
    expect(sim.ship.hold.filter((placed) => placed.module.part === CRYSTAL)).toHaveLength(given);
    // The bay has room for so many, not ten: what it held goes nowhere else.
    expect(given).toBeLessThanOrEqual(10);
    expect(sim.oreIn(sim.ship)).toBe(given);
  });

  it("gives nothing with no station's idea waiting, or no such good", () => {
    expect(world([]).sim.devGiveMaterials(10)).toBe(0);
    // An idea a station already wants is no longer waiting: nothing to unlock.
    const wanted = world([IDEA]);
    wanted.base.wanted.add(LASER as WantedId);
    expect(wanted.sim.devGiveMaterials(10)).toBe(0);
    expect(world([{ item: "no such ore", n: 10, wanted: [LASER as WantedId] }]).sim.devGiveMaterials(10)).toBe(0);
  });
});

describe("the workshop builds from the ore it holds (laser plan, step 11)", () => {
  /** The station's own laser blueprint, and the parts its recipe takes that aren't the ore. */
  function ready(sim: Sim, base: Base): void {
    sim.stockItem(base, blueprintItemId(LASER) as PartId, 1);
    // Its own parts, exactly: the station starts with plenty of what its services use.
    for (const each of recipeFor(LASER)!.inputs) if (each.item !== CRYSTAL) base.stock.set(each.item as PartId, each.n);
  }

  it("counts crystals in the ore store, says what is missing without them, and spends them first", async () => {
    const { sim, base } = world([IDEA]);
    sim.ship.credits = 100000;
    ready(sim, base);
    await dock(sim);
    const crystals = recipeFor(LASER)!.inputs.find((each) => each.item === CRYSTAL)!.n;
    expect(sim.canSupply(base, LASER)).toBe(false);
    expect(sim.missingFor(base, LASER)).toContain(`${crystals} ${itemDef(CRYSTAL)!.name}`);
    expect(buyNow(sim, sim.ship, LASER)).toBe(false);
    expect(sim.buyRefused).toMatch(new RegExp(`needs ${crystals}`));
    // The crystals come in as ore, and that is enough: the workshop builds from the ore store.
    const recipe = recipeFor(LASER)!;
    for (const each of recipe.inputs) if (each.item !== CRYSTAL) expect(sim.stockOf(base, each.item as PartId)).toBe(each.n);
    await sellUntil(sim, base, crystals);
    expect(sim.stockOf(base, CRYSTAL)).toBe(0);
    expect(sim.heldAt(base, CRYSTAL)).toBe(crystals);
    expect(sim.missingFor(base, LASER)).toEqual([]);
    expect(sim.hasInputsFor(base, LASER)).toBe(true);
    expect(buyNow(sim, sim.ship, LASER)).toBe(true);
    expect(sim.buyRefused).toBeNull();
    // The ore store gave its crystals, and storage its parts.
    expect(sim.heldAt(base, CRYSTAL)).toBe(0);
    for (const each of recipe.inputs) if (each.item !== CRYSTAL) expect(sim.stockOf(base, each.item as PartId)).toBe(0);
    expect(sim.ship.hold.some((placed) => placed.module.part === LASER)).toBe(true);
  });

  it("takes ore first when both stores hold it, and keeps the rest", async () => {
    const { sim, base } = world([IDEA]);
    sim.ship.credits = 100000;
    ready(sim, base);
    await dock(sim);
    const crystals = recipeFor(LASER)!.inputs.find((each) => each.item === CRYSTAL)!.n;
    // Two in storage as well as the ore store: the ore goes first, and the storage stays.
    sim.stockItem(base, CRYSTAL, 2);
    await sellUntil(sim, base, crystals);
    expect(sim.stockOf(base, CRYSTAL)).toBe(2);
    expect(sim.heldAt(base, CRYSTAL)).toBe(crystals + 2);
    expect(buyNow(sim, sim.ship, LASER)).toBe(true);
    expect(sim.stockOf(base, CRYSTAL)).toBe(2);
    expect(sim.heldAt(base, CRYSTAL)).toBe(2);
  });
});
