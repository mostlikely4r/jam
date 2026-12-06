import { describe, expect, it } from "vitest";
import { frameMountSpot } from "./frameParts";
import { homeSim } from "./home";
import { partOf, type PartId } from "./parts";
import { buysGood, quote, SHIP, STATION, stockFactor, type Market } from "./pricing";
import { type Ship, type Sim } from "./sim";
import { DEFAULTS } from "./tuning";

// Prices from stock, `docs/lanes-prices-plan.md` step 1: a station's quote for a good is its worth
// times a factor of its stock against its target. It sells at the quote, buys at the quote times
// `goodsBuyShare`, pays miners the ore quote in full and doesn't buy what it has no target for.

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  stationStartParts: 0,
  stationStorage: 1000000,
  stationUnlocks: false,
  floaterStart: false,
  haulers: false,
};

const PART_A = "steel" as PartId;
const ORE = "ore" as PartId;

function dock(sim: Sim, ship: Ship): void {
  ship.x = ship.px = sim.station.x + frameMountSpot("station", "dock")!.x;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
}

/** A market in memory: what it holds and its targets, by item. */
function market(held: Record<string, number>, target: Record<string, number>, fixed = false): Market {
  return { fixed, held: (id) => held[id] ?? 0, target: (id) => target[id] ?? 0 };
}

describe("the swing", () => {
  it("is 1 at target, 2 empty, 0.5 at twice the target or more, straight between", () => {
    const factor = (held: number) => stockFactor(held, 100, DEFAULTS);
    expect(factor(100)).toBe(1);
    expect(factor(0)).toBe(2);
    expect(factor(200)).toBe(0.5);
    expect(factor(1000)).toBe(0.5);
    expect(factor(50)).toBeCloseTo(1.5, 9);
    expect(factor(150)).toBeCloseTo(0.75, 9);
  });

  it("reads the three points and the buy share from the tuning", () => {
    expect([DEFAULTS.quoteEmpty, DEFAULTS.quoteFull, DEFAULTS.quoteFullAt, DEFAULTS.goodsBuyShare]).toEqual([2, 0.5, 2, 0.9]);
    const tuning = { ...DEFAULTS, quoteEmpty: 3, quoteFull: 0.25, quoteFullAt: 3 };
    expect(stockFactor(0, 10, tuning)).toBe(3);
    expect(stockFactor(30, 10, tuning)).toBe(0.25);
    expect(stockFactor(20, 10, tuning)).toBeCloseTo(0.625, 9);
  });

  it("a quote is worth times the factor; a fixed market's is worth, whatever it holds", () => {
    const worth = partOf("steel").price;
    expect(quote(market({ steel: 0 }, { steel: 10 }), PART_A, DEFAULTS)).toBe(worth * 2);
    expect(quote(market({ steel: 20 }, { steel: 10 }), PART_A, DEFAULTS)).toBe(worth * 0.5);
    expect(quote(market({ steel: 0 }, { steel: 10 }, true), PART_A, DEFAULTS)).toBe(worth);
    expect(quote(market({ steel: 500 }, {}, true), PART_A, DEFAULTS)).toBe(worth);
    // A market buys only what it has a target for; a fixed one buys anything.
    expect(buysGood(market({}, { steel: 10 }), PART_A)).toBe(true);
    expect(buysGood(market({}, {}), PART_A)).toBe(false);
    expect(buysGood(market({}, {}, true), PART_A)).toBe(true);
  });
});

describe("a station's quotes", () => {
  it("sell at the quote and buy at the quote times the buy share; a part costs more when the station is low", () => {
    const sim = homeSim(1, WORLD);
    const base = sim.bases[0];
    const target = sim.goodsTarget(base, PART_A);
    expect(target).toBe(WORLD.stationPartsTarget);
    const worth = sim.worth(PART_A);
    base.stock.set(PART_A, target / 2);
    expect(sim.price(sim.at(base), SHIP, PART_A)).toBe(Math.round(worth * 1.5));
    expect(sim.price(SHIP, sim.at(base), PART_A)).toBe(Math.round(worth * 1.5 * 0.9));
    expect(sim.partPrice(PART_A, base)).toBe(Math.round(worth * 1.5 * (partOf(PART_A).set ?? 1)));
    base.stock.set(PART_A, target * 3);
    expect(sim.partPrice(PART_A, base)).toBeLessThan(sim.partPrice(PART_A));
    // Without a station named, a good goes at worth, as before.
    expect(sim.price(STATION, SHIP, PART_A)).toBe(worth);
  });

  it("modules keep the flat rule", () => {
    const sim = homeSim(1, WORLD);
    const base = sim.bases[0];
    expect(sim.price(sim.at(base), SHIP, "gun2")).toBe(sim.price(STATION, SHIP, "gun2"));
    expect(sim.moduleValue({ part: "gun2", wear: 0 }, base)).toBe(Math.round(sim.worth("gun2") * DEFAULTS.stationBuyShare));
  });

  it("a hole trades every good at its worth, whatever it holds", () => {
    const sim = homeSim(1, WORLD);
    const base = sim.bases[0];
    base.factories.length = 0;
    expect(sim.isHole(base)).toBe(false);
    // A station is a hole when one of its factories is a hole factory.
    (sim as unknown as { factoryData: (b: unknown, f: unknown) => unknown }).factoryData = () => ({ kind: "hole", speed: 1, mode: "stock" });
    base.factories.push({ mount: "x" as never, job: null, queue: [], ready: [], state: { is: "idle" } });
    expect(sim.isHole(base)).toBe(true);
    base.stock.set(PART_A, 0);
    expect(sim.price(sim.at(base), SHIP, PART_A)).toBe(sim.worth(PART_A));
    base.stock.set(PART_A, 1e6);
    expect(sim.price(sim.at(base), SHIP, PART_A)).toBe(sim.worth(PART_A));
    expect(sim.price(SHIP, sim.at(base), PART_A)).toBe(sim.worth(PART_A));
  });

  it("doesn't buy a good it has no target for", () => {
    const sim = homeSim(1, WORLD);
    const base = sim.bases[0];
    dock(sim, sim.ship);
    sim.step();
    const block = "block" as PartId;
    expect(sim.goodsTarget(base, block)).toBe(0);
    expect(sim.buysHere(base, block)).toBe(false);
    expect(sim.buysHere(base, PART_A)).toBe(true);
    // Not a good: a module goes by its own rules.
    expect(sim.buysHere(base, "gun2")).toBe(true);
    const locker = sim.lockerAt(base);
    locker.items.push({ module: { part: block, wear: 0 }, x: 0, y: 0, turned: false });
    const before = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "locker", index: 0 })).toBe(false);
    expect(sim.sellRefused).toMatch(/doesn't buy/);
    expect(sim.ship.credits).toBe(before);
  });
});

describe("ore from miners", () => {
  it("is paid the station's ore quote in full, falling as its ore store fills", () => {
    const sim = homeSim(1, { ...WORLD, oreTarget: 10 });
    const base = sim.bases[0];
    expect(sim.goodsTarget(base, ORE)).toBe(10);
    base.ore.clear();
    base.stock.delete(ORE);
    const worth = sim.worth(ORE);
    expect(sim.price(SHIP, sim.at(base), ORE)).toBe(worth * 2);
    dock(sim, sim.ship);
    for (let i = 0; i < 20; i++) sim.ship.hold.push({ module: { part: ORE, wear: 0 }, x: i % 4, y: Math.floor(i / 4), turned: false });
    const before = sim.ship.credits;
    let paid = 0;
    for (let held = 0; held < 20; held++) paid += Math.round(worth * stockFactor(held, 10, sim.tuning));
    // The dock's offer counts each ore on the stock with the ones before it in.
    expect(sim.oreSale(base).credits).toBe(paid);
    for (let i = 0; i < 400 && sim.oreIn(sim.ship) > 0; i++) sim.step();
    expect(sim.oreIn(sim.ship)).toBe(0);
    expect(sim.ship.credits - before).toBe(paid);
    expect(sim.price(SHIP, sim.at(base), ORE)).toBe(worth * 0.5);
  });
});
