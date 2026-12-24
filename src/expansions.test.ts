/**
 * Station growth (`docs/station-growth-plan.md`): a station that stays short of something builds a
 * part that makes it. On the plain home's station, given an ore factory that makes wafers, with
 * nobody else in the world.
 */
import { describe, expect, it } from "vitest";
import { EXPANSIONS, expansionDef, expansionRefusal, growthTargets, startGrowing, withTargets } from "./expansions";
import type { FactoryData } from "./factories";
import { resolveParts, type PartOverrides } from "./frameParts";
import { homeSim, homeStation, homeStations, type Home } from "./home";
import { partOf, type PartId } from "./parts";
import { SHIP } from "./pricing";
import { roundTrip } from "./save";
import { TICK, type Base, type Sim } from "./sim";
import { withOreFactory } from "./testing";
import { DEFAULTS, type Tuning } from "./tuning";

const AMMO = "ammo" as PartId;
const STEEL = "steel" as PartId;
const FIBRE = "carbonFibre" as PartId;
const IRON = "iron" as PartId;
const ORE = "ore" as PartId;
const WAFER = "siliconWafer" as PartId;
const SILICON = "silicon" as PartId;
const AMMO_FACTORY = expansionDef("ammoFactory")!;
/** How long the tests' stations have to be short: the ten minutes, quicker. */
const SHORT = 20;

const QUIET: Partial<Tuning & Home> = { trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, testDrones: 0, rockCount: 0, haulers: false, chatter: false, growthShortSeconds: SHORT };

/** The home station with a wafer factory and one factory mount free, low on ammo, holding these. */
function world(stock: Record<string, number> = {}, tuning: Partial<Tuning> = {}, parts: PartOverrides = {}): { sim: Sim; base: Base } {
  const sim = homeSim(1, { ...DEFAULTS, ...QUIET, ...tuning });
  const spec = withOreFactory(homeStation(), { [WAFER]: 100 });
  sim.applyLayout(undefined, [{ ...spec, parts: { ...spec.parts, ...parts } }]);
  const base = sim.bases[0];
  base.ore.clear();
  for (const [id, n] of Object.entries({ [AMMO]: 0, [FIBRE]: 5, [STEEL]: 5, [WAFER]: 0, ...stock })) hold(base, id as PartId, n);
  return { sim, base };
}

function hold(base: Base, id: PartId, n: number): void {
  if (n > 0) base.stock.set(id, n);
  else base.stock.delete(id);
}

function run(sim: Sim, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    each?.();
  }
}

const left = (base: Base, id: PartId) => base.expansion?.left.get(id) ?? 0;
const makesAmmo = (sim: Sim, base: Base) => sim.factoryFor(base, "ammo");

/** A world whose station has just started its ammo factory. */
function building(stock: Record<string, number> = {}, tuning: Partial<Tuning> = {}) {
  const made = world(stock, tuning);
  expect(made.sim.devStartExpansion()).toContain(AMMO_FACTORY.label);
  return made;
}

describe("a shortage that starts an expansion", () => {
  it("has to last, without a break", () => {
    const { sim, base } = world();
    run(sim, SHORT - 2);
    expect(base.expansion).toBeNull();
    // Filled up for a moment: the count starts again.
    hold(base, AMMO, 30);
    run(sim, 2);
    expect(base.shortFor.size).toBe(0);
    hold(base, AMMO, 0);
    run(sim, SHORT - 2);
    expect(base.expansion).toBeNull();
    run(sim, 3);
    expect(base.expansion).toMatchObject({ id: "ammoFactory", mount: "factory2" });
    expect(base.shortFor.size).toBe(0);
  });

  it("is under half its target, not at half", () => {
    const { sim, base } = world();
    const half = sim.goodsTarget(base, AMMO) / 2;
    hold(base, AMMO, half);
    run(sim, 3);
    expect(base.shortFor.size).toBe(0);
    hold(base, AMMO, half - 1);
    run(sim, 3);
    expect(base.shortFor.get(AMMO)).toBeCloseTo(3, 6);
  });

  it("starts none at a hole, without a free mount, where it's already made, or with the switch off", () => {
    const cases: [string, PartOverrides, Partial<Tuning>][] = [
      ["a hole", { factory: { part: "factory", kind: "hole", mode: "stock", targets: {} } }, {}],
      ["no free mount", { factory2: { part: "factory", kind: "workshop" } }, {}],
      ["makes it", { factory: { part: "factory", kind: "ammo", mode: "stock", targets: { ammo: 1 } } }, {}],
      ["no use for it", {}, { ammoTarget: 0 }],
      ["switched off", {}, { stationGrowth: false }],
    ];
    for (const [name, parts, tuning] of cases) {
      const { sim, base } = world({}, tuning, parts);
      run(sim, SHORT + 3, () => hold(base, AMMO, 0));
      expect(base.expansion, name).toBeNull();
      expect(base.shortFor.size, name).toBe(0);
      const said = sim.devStartExpansion();
      expect(said, name).not.toContain("started");
      expect(base.expansion, name).toBeNull();
    }
  });

  it("doesn't stop an expansion under way when it ends", () => {
    const { sim, base } = building();
    hold(base, AMMO, 100);
    run(sim, 5);
    expect(base.expansion).not.toBeNull();
  });
});

describe("an expansion under way", () => {
  it("takes only what's past the reserve, each item on its own, and every part taken is a part in", () => {
    const { sim, base } = building({ [FIBRE]: 25, [STEEL]: 5 }, { depositBuildRate: 5 });
    run(sim, 10);
    // The carbon fibre doesn't wait for the steel.
    expect(left(base, FIBRE)).toBeCloseTo(20, 6);
    expect(left(base, STEEL)).toBe(8);
    expect(base.stock.get(STEEL)).toBe(5);
    const gone = 25 - base.stock.get(FIBRE)! + (base.partCarry.get(FIBRE) ?? 0);
    expect(gone).toBeCloseTo(40 - left(base, FIBRE), 6);
    expect(base.stock.get(FIBRE)).toBe(sim.tuning.stationReserveParts);
  });

  it("puts in no more than the build rate, for all its items together", () => {
    const { sim, base } = building({ [FIBRE]: 100, [STEEL]: 100 }, { depositBuildRate: 2 });
    run(sim, 5);
    expect(48 - left(base, FIBRE) - left(base, STEEL)).toBeCloseTo(10, 6);
  });

  it("raises what the station wants of its parts, and its price for them and for the iron they're made from", () => {
    const { sim, base } = world();
    const read = () => ({ steel: sim.goodsTarget(base, STEEL), fibre: sim.goodsTarget(base, FIBRE), asks: sim.quote(base, STEEL), iron: sim.price(SHIP, sim.at(base), IRON) });
    // As on a lane to the hole, where an ore a station makes nothing from is worth only its floor to it.
    sim.carryOf = () => 2;
    const before = read();
    sim.devStartExpansion();
    const now = read();
    expect(now.steel).toBe(before.steel + 8);
    expect(now.fibre).toBe(before.fibre + 40);
    expect(now.asks).toBeGreaterThan(before.asks);
    expect(now.iron).toBeGreaterThan(before.iron);
    // It asks for what's still to go in, past its usual stock.
    hold(base, STEEL, before.steel + 7);
    expect(sim.needsItem(base, STEEL)).toBe(true);
    hold(base, STEEL, before.steel + 8);
    expect(sim.needsItem(base, STEEL)).toBe(false);
  });

  it("makes its own steel once iron is sold to it, and finishes", () => {
    const { sim, base } = building({ [FIBRE]: 60 }, { depositBuildRate: 5 });
    base.ore.set(IRON, 8);
    base.ore.set(ORE, 8);
    run(sim, 30);
    expect(base.expansion).toBeNull();
    expect(base.grown.factory2).toMatchObject({ part: "factory", kind: "ammo" });
    expect(makesAmmo(sim, base)).not.toBeNull();
  });

  it("waits with no iron, saying so, while its factory goes on with its other product", () => {
    const { sim, base } = building({ [FIBRE]: 60, [STEEL]: 9 }, { depositBuildRate: 5 });
    base.ore.set(SILICON, 5);
    run(sim, 20);
    expect(base.expansion).not.toBeNull();
    expect(base.stock.get(WAFER)).toBe(5);
    const tip = sim.stationTip(base).text.split("\n");
    expect(tip).toContain("Building: Ammo factory, 44 of 48 parts");
    expect(tip).toContain(`Waiting for 4 steel (needs iron and ${partOf(ORE).label.toLowerCase()})`);
    base.ore.set(ORE, 5);
    expect(sim.stationTip(base).text).toContain("Waiting for 4 steel (needs iron)");
    // With the last one it waits for under way, there's no more iron to ask for.
    base.ore.set(IRON, 4);
    run(sim, 7);
    expect(base.ore.get(IRON) ?? 0).toBe(0);
    expect(sim.stationTip(base).text.split("\n")).toContain("Waiting for 1 steel");
  });

  it("stands still with the switch off, and goes on when it's back", () => {
    const { sim, base } = building({ [FIBRE]: 60, [STEEL]: 20 });
    const usual = sim.goodsTarget(base, STEEL) - 8;
    sim.tuning.stationGrowth = false;
    run(sim, 5);
    expect(left(base, FIBRE)).toBe(40);
    expect(sim.goodsTarget(base, STEEL)).toBe(usual);
    sim.tuning.stationGrowth = true;
    run(sim, 5);
    expect(left(base, FIBRE)).toBeLessThan(40);
  });

  it("fills at its usual rate once the dev panel brings its parts, with no credits moved", () => {
    const { sim, base } = building({}, { depositBuildRate: 5 });
    const credits = base.account.credits;
    expect(sim.devBringParts()).toMatch(/40 .* and 8 /);
    expect(base.expansion).not.toBeNull();
    run(sim, 12);
    expect(base.expansion).toBeNull();
    expect(base.account.credits).toBe(credits);
    expect(sim.devBringParts()).toContain("isn't building");
  });
});

describe("a finished expansion", () => {
  it("makes what was short, on a station that hasn't moved and a layout that hasn't changed", () => {
    const { sim, base } = building({ [FIBRE]: 60, [STEEL]: 30 }, { depositBuildRate: 20 });
    const layout = JSON.stringify(base.spec);
    const jobs = base.factories.map((factory) => factory);
    const old = base.body.parts;
    let last = { x: base.body.x, y: base.body.y };
    let most = 0;
    let finished = false;
    run(sim, 5, () => {
      const by = Math.hypot(base.body.x - last.x, base.body.y - last.y);
      last = { x: base.body.x, y: base.body.y };
      most = Math.max(most, by);
      // What it's drawn between is one tick's way apart, in the tick it finishes too.
      expect(Math.hypot(base.body.x - base.body.px, base.body.y - base.body.py)).toBeCloseTo(by, 6);
      finished ||= base.expansion === null;
    });
    expect(finished).toBe(true);
    expect(most).toBeLessThan(5);
    expect(base.body.parts).not.toBe(old);
    // The factories at work before are the same ones.
    for (const factory of jobs) expect(base.factories).toContain(factory);
    expect(JSON.stringify(base.spec)).toBe(layout);
    run(sim, 10);
    expect(sim.stockOf(base, AMMO)).toBeGreaterThan(0);
  });

  it("has its other factory keep it in steel", () => {
    const { sim, base } = building({ [FIBRE]: 60, [STEEL]: 13 }, { depositBuildRate: 20 });
    run(sim, 4);
    expect(base.expansion).toBeNull();
    hold(base, AMMO, 100);
    hold(base, STEEL, 0);
    base.ore.set(IRON, 30);
    base.ore.set(ORE, 30);
    run(sim, 40);
    expect(base.stock.get(STEEL)).toBe(AMMO_FACTORY.feeds.steel);
  });
});

describe("growth in a save", () => {
  const into = () => world().sim;

  it("goes on half built, and stays when finished", () => {
    const { sim, base } = building({ [FIBRE]: 20 }, { depositBuildRate: 5 });
    run(sim, 5);
    const half = into();
    roundTrip(sim, half);
    expect(half.bases[0].expansion).toEqual(base.expansion);
    expect(left(half.bases[0], FIBRE)).toBeCloseTo(25, 6);
    sim.devBringParts();
    run(sim, 12);
    const factory = makesAmmo(sim, base)!;
    expect(factory.job).not.toBeNull();
    const whole = into();
    roundTrip(sim, whole);
    const loaded = whole.bases[0];
    expect(loaded.grown).toEqual(base.grown);
    // What it was making is still under way.
    expect(makesAmmo(whole, loaded)?.job).toEqual(factory.job);
    // And the layout laid over it again, as a game does on loading, keeps it.
    whole.applyLayout(undefined, [loaded.spec]);
    expect(makesAmmo(whole, whole.bases[0])).not.toBeNull();
  });

  it("keeps the count of a shortage, and loads without any of it from an older save", () => {
    const { sim, base } = world();
    run(sim, 5);
    const loaded = into();
    roundTrip(sim, loaded);
    expect(loaded.bases[0].shortFor).toEqual(base.shortFor);
    const old = sim.snapshot() as unknown as { bases: Record<string, unknown>[] };
    old.bases = old.bases.map(({ shortFor: _s, expansion: _e, grown: _g, ...rest }) => rest);
    const older = into();
    older.restore(old as never);
    expect(older.bases[0]).toMatchObject({ expansion: null, grown: {} });
    run(older, SHORT + 2);
    expect(older.bases[0].expansion).not.toBeNull();
  });

  it("drops an expansion the game no longer has", () => {
    const { sim, base } = building();
    base.expansion!.id = "gone";
    const loaded = into();
    roundTrip(sim, loaded);
    expect(loaded.bases[0].expansion).toBeNull();
  });

  it("gives way to a part the layout has since put on its mount", () => {
    const { sim, base } = building({ [FIBRE]: 60, [STEEL]: 30 }, { depositBuildRate: 20 });
    run(sim, 5);
    expect(base.grown.factory2).toBeDefined();
    const filled = world({}, {}, { factory2: { part: "factory", kind: "ore", mode: "stock", targets: { [STEEL]: 3 } } }).sim;
    roundTrip(sim, filled);
    expect(filled.bases[0].grown).toEqual({});
    expect(makesAmmo(filled, filled.bases[0])).toBeNull();
    expect(filled.factoryData(filled.bases[0], filled.bases[0].factories.find((each) => each.mount === "factory2")!)?.kind).toBe("ore");
  });

  it("moves one under way to another mount when the layout fills its own", () => {
    const { sim, base } = building();
    const { factory, ...rest } = base.spec.parts!;
    expect(factory).toBeDefined();
    sim.applyLayout(undefined, [{ ...base.spec, parts: { ...rest, factory2: { part: "factory", kind: "ore", mode: "stock" } } }]);
    expect(sim.bases[0].expansion).toMatchObject({ id: "ammoFactory", mount: "factory" });
    sim.applyLayout(undefined, [{ ...base.spec, parts: { ...rest, factory, factory2: { part: "factory", kind: "ore", mode: "stock" } } }]);
    expect(sim.bases[0].expansion).toBeNull();
  });
});

describe("a new game", () => {
  it("can begin with an expansion under way, never a finished one", () => {
    const { sim, base } = world({ [FIBRE]: 100, [STEEL]: 100 }, { depositBuildRate: 50 });
    sim.warmUp(SHORT + 10);
    expect(base.expansion).not.toBeNull();
    expect(left(base, FIBRE)).toBe(40);
    expect(base.grown).toEqual({});
    run(sim, 3);
    expect(base.expansion).toBeNull();
    expect(Object.keys(base.grown)).toEqual(["factory2"]);
    // A restart makes the station anew.
    sim.reset(1);
    expect(sim.bases[0]).toMatchObject({ expansion: null, grown: {} });
  });
});

describe("the expansions there are", () => {
  it("each adds a part that makes what it cures, from goods, where a plain station has room", () => {
    for (const def of EXPANSIONS) {
      const spec = withOreFactory(homeStations(world().sim)[0]);
      const parts = resolveParts("station", spec.parts);
      expect(expansionRefusal(def, "station", parts), def.id).toBeNull();
      const grown = resolveParts("station", { ...spec.parts, factory2: def.part });
      expect(expansionRefusal(def, "station", grown), def.id).toContain("already makes");
      expect(def.inputs.length).toBeGreaterThan(0);
    }
  });

  it("raise only the targets a factory's kind can make, and leave its data alone when there are none", () => {
    const data: FactoryData = { kind: "ore", speed: 1, mode: "stock", targets: { [WAFER]: 100 } };
    const wants = growthTargets(startGrowing(AMMO_FACTORY, "x"), {}, 5);
    expect(wants).toEqual(new Map([[FIBRE, 45], [STEEL, 13]]));
    expect(withTargets(data, wants).targets).toEqual({ [WAFER]: 100, [FIBRE]: 45, [STEEL]: 13 });
    expect(data.targets).toEqual({ [WAFER]: 100 });
    const ammo: FactoryData = { ...data, kind: "ammo" };
    expect(withTargets(ammo, wants)).toBe(ammo);
    expect(withTargets({ ...data, mode: "order" }, wants).targets).toEqual(data.targets);
  });
});
