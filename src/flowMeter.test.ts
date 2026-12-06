import { describe, expect, it } from "vitest";
import { BUCKET_SECONDS, FlowMeter, loopInput, MINER, priceLadder, type Actor, type Flow } from "./flowMeter";
import { homeSim } from "./home";
import { recipeFor } from "./items";
import { runLoop } from "./loop";
import type { PartId } from "./parts";
import { SHIP } from "./pricing";
import { roundTrip } from "./save";
import { Sim, TICK, type Base } from "./sim";
import { breatheNow, withOreFactory } from "./testing";
import { DEFAULTS } from "./tuning";

// The flow meter, `docs/flow-view-plan.md` step 2, alone and on a small world the test builds.

const ORE = "ore" as PartId;
const FUEL = "fuel" as PartId;
const PART_A = "carbonFibre" as PartId;
const STATION: Actor = { kind: "station", id: "a" };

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
};

/** Home with an ore factory, and a hole 20,000 out: it makes fuel, and what it buys leaves the world. */
function world(tuning: Partial<typeof WORLD> = {}): { sim: Sim; home: Base; hole: Base } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const spec = sim.bases[0].spec;
  const out = { radius: 20000, period: 0, phase: 0, sign: 1 as const };
  const far = {
    ...spec,
    id: "hole:0",
    name: "Hole",
    orbits: [...spec.orbits, out],
    parts: {
      ...spec.parts,
      shop: null,
      shipyard: null,
      workshop: { part: "factory", kind: "hole", speed: 1, mode: "stock", targets: { fuel: 500, blueprint: 0 } },
      trade: { part: "trade", buys: ["ore"], sells: [], sink: true },
    },
  } as typeof spec;
  sim.applyLayout(undefined, [withOreFactory(spec), far]);
  const [home, hole] = sim.bases;
  expect(sim.isHole(hole)).toBe(true);
  expect(sim.sinks(hole)).toBe(true);
  return { sim, home, hole };
}

async function run(sim: Sim, seconds: number, done: () => boolean = () => false): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK) && !done(); i++) {
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** Flows as they were, not per hour. */
function counted(sim: Sim, meter: FlowMeter): Flow[] {
  const share = meter.measured(sim.now) / 3600;
  return meter.flows(sim.now).map((each) => ({ ...each, amount: each.amount * share, credits: each.credits * share, worth: each.worth * share }));
}

const between = (flows: Flow[], good: string, from: string, to: string) => flows.filter((each) => each.good === good && each.from.kind === from && each.to.kind === to);

describe("the buckets", () => {
  const sale = (amount: number) => ({ good: "ore", amount, credits: amount * 10, from: MINER, to: STATION, station: "a" });

  it("give an hour's worth of what was measured, and drop what is older than the hour", () => {
    const meter = new FlowMeter(1000);
    expect(meter.settled(1000 + BUCKET_SECONDS - 1)).toBe(false);
    meter.book(1000, sale(6));
    expect(meter.settled(1000 + BUCKET_SECONDS)).toBe(true);
    expect(meter.measured(1000 + BUCKET_SECONDS)).toBe(BUCKET_SECONDS);
    expect(meter.flows(1000 + BUCKET_SECONDS)[0]).toMatchObject({ amount: 36, credits: 360 });
    // Six full buckets: the first is still in at the hour, and gone one bucket later, with nothing booked since.
    expect(meter.flows(1000 + 3600)[0].amount).toBeCloseTo(6, 9);
    expect(meter.flows(1000 + 3600 + BUCKET_SECONDS)).toEqual([]);
    expect(meter.measured(1000 + 3600 + BUCKET_SECONDS)).toBe(3600);
    meter.book(1000 + 7200, sale(1));
    expect(meter.flows(1000 + 7200)[0].amount).toBeCloseTo(1, 9);
  });

  it("has nothing to say, and no NaN, before any time has passed", () => {
    const meter = new FlowMeter(0);
    expect(meter.flows(0)).toEqual([]);
    expect(meter.lines(0)).toEqual([]);
    expect(meter.perOre(0, "ore", "fuel", "ammo")).toEqual({ fuel: null, ammo: null });
    expect(meter.trip(0)).toEqual({ fuel: null, down: null, up: null });
  });

  it("books a change that's undone as if it never was", () => {
    const meter = new FlowMeter(0);
    meter.hold();
    meter.book(1, sale(1));
    meter.hold();
    meter.book(1, sale(10));
    meter.settle(false);
    meter.settle(true);
    expect(meter.flows(3600)[0].amount).toBeCloseTo(1, 9);
  });

  it("gives each actor's credits in and out, and counts fuel and ammo for each ore mined", () => {
    const meter = new FlowMeter(0);
    meter.book(1, sale(10));
    meter.book(1, { good: "fuel", amount: 4, credits: 20, from: STATION, to: MINER, station: "a", own: true });
    meter.use(1, MINER, "fuel", 5);
    meter.use(1, MINER, "ammo", 2);
    const line = (kind: string) => meter.lines(3600).find((each) => each.actor.kind === kind)!;
    expect(line("miner")).toMatchObject({ in: 100, out: 20, left: 80 });
    expect(line("station")).toMatchObject({ in: 20, out: 100, left: -80 });
    expect(meter.perOre(3600, "ore", "fuel", "ammo")).toEqual({ fuel: 0.5, ammo: 0.2 });
    // Ore a miner bought to carry wasn't mined.
    meter.book(1, { good: "ore", amount: 5, credits: 50, from: STATION, to: MINER, station: "a" });
    expect(meter.perOre(3600, "ore", "fuel", "ammo").fuel).toBe(1);
  });
});

describe("in the world", () => {
  it("is off until asked for, isn't saved, and starts over on a load", () => {
    const { sim } = world();
    expect(sim.flowMeter).toBeNull();
    const meter = sim.meterFlow();
    expect("flowMeter" in sim.snapshot()).toBe(false);
    const { sim: into } = world();
    roundTrip(sim, into);
    expect(into.flowMeter).toBeNull();
    into.meterFlow();
    const before = into.flowMeter;
    roundTrip(sim, into);
    expect(into.flowMeter).not.toBeNull();
    expect(into.flowMeter).not.toBe(before);
    expect(sim.flowMeter).toBe(meter);
  });

  it("books a miner's sale once, with what it was paid", () => {
    const { sim, home } = world();
    const meter = sim.meterFlow();
    const hidden = sim as unknown as { addTraffic(x: number, y: number, model: string, home: string): unknown; buyOre(...args: unknown[]): void };
    hidden.addTraffic(home.body.x + 3000, home.body.y, "racer", home.id);
    const miner = sim.traffic[0].ship;
    const credits = miner.credits;
    const price = sim.price(SHIP, sim.at(home), ORE);
    hidden.buyOre(home, miner, ORE, price, miner);
    const paid = miner.credits - credits;
    expect(paid).toBe(price);
    sim.step();
    const [flow, ...rest] = between(counted(sim, meter), ORE, "miner", "station");
    expect(rest).toEqual([]);
    expect(flow.amount).toBeCloseTo(1, 9);
    expect(flow.credits).toBeCloseTo(paid, 6);
  });

  it("books a factory run once: what it took, what it made, and no credits", async () => {
    const { sim, home } = world();
    const recipe = recipeFor(PART_A)!;
    const runs = 3;
    home.ore.set(ORE, recipe.inputs[0].n * runs);
    const meter = sim.meterFlow();
    await run(sim, recipe.time * (runs + 1));
    const flows = counted(sim, meter);
    const [took, ...tookMore] = between(flows, ORE, "station", "factory");
    const [made, ...madeMore] = between(flows, PART_A, "factory", "station");
    expect([tookMore, madeMore]).toEqual([[], []]);
    expect(took.amount).toBeCloseTo(recipe.inputs[0].n * runs, 6);
    expect(made.amount).toBeCloseTo((recipe.yields ?? 1) * runs, 6);
    expect([took.credits, made.credits]).toEqual([0, 0]);
    expect(made.worth).toBeGreaterThan(0);
  });

  it("books a lane's round trip: ore to the hole, fuel back, each once, and every credit accounted for", async () => {
    // A short lane's carry is under a credit, which rounds away: a small load share makes it worth a hauler's while.
    const { sim, home, hole } = world({ haulers: true, fuel: true, fuelStationTarget: 400, carryLoadShare: 0.05 });
    sim.setLanes([{ id: "l1", from: home.id, to: hole.id, haulers: 1 }]);
    // Twice its target: ore goes at its floor here (the hole's price less the carry), and the hole pays it in full.
    home.ore.set(ORE, 2 * DEFAULTS.oreTarget);
    hole.stock.set(FUEL, 500);
    home.factories.length = 0;
    const meter = sim.meterFlow();
    const before = { home: home.account.credits, hole: hole.account.credits };
    await run(sim, 1);
    home.stock.set(FUEL, 10);
    const [hauler] = sim.laneHaulers;
    const started = hauler.ship.credits;
    const loaded = hauler.items.get(ORE) ?? 0;
    expect(loaded).toBeGreaterThan(0);
    const bought = between(counted(sim, meter), ORE, "station", "hauler");
    expect(bought).toHaveLength(1);
    expect(bought[0].amount).toBeCloseTo(loaded, 6);
    await run(sim, 900, () => hauler.bound === hole.id && hauler.traded);
    await run(sim, 900, () => hauler.bound === home.id && hauler.traded);
    const flows = counted(sim, meter);
    expect(between(flows, ORE, "hauler", "hole").reduce((sum, each) => sum + each.amount, 0)).toBeCloseTo(loaded, 6);
    // What the hole bought left the world.
    expect(between(flows, ORE, "hole", "world").reduce((sum, each) => sum + each.amount, 0)).toBeCloseTo(loaded, 6);
    expect(started).toBeLessThanOrEqual(DEFAULTS.laneStartCredits);
    // Each account moved by exactly what the meter says it did.
    const share = meter.measured(sim.now) / 3600;
    const left = (kind: string) => meter.lines(sim.now).find((each) => each.actor.kind === kind)!.left * share;
    expect(left("station")).toBeCloseTo(home.account.credits - before.home, 4);
    expect(left("hole")).toBeCloseTo(hole.account.credits - before.hole, 4);
    expect(left("hauler")).toBeCloseTo(hauler.ship.credits - DEFAULTS.laneStartCredits, 4);
  }, 60000);

  it("counts a hauler's round trip only when it's whole, with its own loads and fuel", () => {
    const meter = new FlowMeter(0);
    const [one, other] = [{}, {}];
    // What a hauler did before its first time at the hole is half a trip.
    meter.haul(one, "fuel", 100);
    meter.haul(one, "down", 100);
    meter.tripMade(10, one);
    expect(meter.trip(3600)).toEqual({ fuel: null, down: null, up: null });
    meter.haul(one, "fuel", 20);
    meter.haul(one, "down", 4);
    meter.haul(one, "up", 30);
    meter.haul(other, "fuel", 50);
    meter.tripMade(20, other);
    meter.tripMade(700, one);
    // Under way again: not in it.
    meter.haul(one, "fuel", 9);
    expect(meter.trip(3600)).toEqual({ fuel: 20, down: 4, up: 30 });
  });

  it("measures a lane's trips to the hole in the world", async () => {
    const { sim, home, hole } = world({ haulers: true, fuel: true, carryLoadShare: 0.05 });
    sim.setLanes([{ id: "l1", from: hole.id, to: home.id, haulers: 1 }]);
    home.ore.set(ORE, 3 * DEFAULTS.oreTarget);
    home.stock.delete(FUEL);
    hole.stock.set(FUEL, 500);
    home.factories.length = 0;
    const meter = sim.meterFlow();
    await run(sim, 60, () => sim.laneHaulers[0]?.traded);
    const [hauler] = sim.laneHaulers;
    const burned = hauler.ship.burnTotal;
    expect(meter.trip(sim.now).fuel).toBeNull();
    await run(sim, 900, () => hauler.bound === home.id && hauler.traded);
    const loaded = hauler.items.get(ORE) ?? 0;
    expect(loaded).toBeGreaterThan(0);
    await run(sim, 900, () => hauler.bound === hole.id && hauler.traded);
    const trip = meter.trip(sim.now);
    expect(trip.down).toBe(loaded);
    expect(trip.fuel).toBeCloseTo(hauler.ship.burnTotal - burned, 6);
    // Fuel for its own tank is no load: what it took on to sell is what's aboard.
    expect(trip.up).toBe([...hauler.items.values()].reduce((sum, n) => sum + n, 0));
  }, 60000);

  it("gives the loop its numbers, and the ladder marks a station short of a good the hole outbids", () => {
    const { sim, home } = world({ quoteFull: 0.5 });
    const meter = sim.meterFlow();
    const input = loopInput(sim, meter);
    expect(input.goods.find((each) => each.id === ORE)!.hole.pays).toBe(sim.worth(ORE));
    expect(input.perOre).toEqual({ fuel: null, ammo: null });
    expect(runLoop(input).surplus.value).toBeNull();
    const rung = () => priceLadder(sim).find((each) => each.id === PART_A)!;
    expect(rung().outbid).toEqual([]);
    // Nearly full, it pays a haulers' share of worth: less than the hole.
    home.stock.set(PART_A, sim.goodsTarget(home, PART_A) - 1);
    expect(rung().outbid).toEqual([home.id]);
    home.stock.set(PART_A, sim.goodsTarget(home, PART_A));
    expect(rung().outbid).toEqual([]);
  });

  it("changes nothing: the same seed runs the same with it on and off", async () => {
    const play = async (on: boolean) => {
      const { sim, home, hole } = world({ haulers: true, fuel: true, trafficRacers: 2, trafficFloaters: 2, rockCount: 60, pirates: 1, defenders: 1 });
      sim.setLanes([{ id: "l1", from: home.id, to: hole.id, haulers: 1 }]);
      sim.reset(5);
      if (on) sim.meterFlow();
      await run(sim, 60);
      if (on) expect(sim.flowMeter!.flows(sim.now).length).toBeGreaterThan(0);
      return {
        dice: sim.roll(),
        ships: [sim.ship, ...sim.traffic.map((pilot) => pilot.ship), ...sim.laneHaulers.map((pilot) => pilot.ship)].map(({ x, y, credits, fuel }) => ({ x, y, credits, fuel })),
        bases: sim.bases.map(({ account, ore, stock }) => ({ credits: account.credits, ore: [...ore], stock: [...stock] })),
        made: [...sim.itemFlow],
      };
    };
    expect(await play(true)).toEqual(await play(false));
  }, 60000);
});
