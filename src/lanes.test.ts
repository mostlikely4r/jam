import { describe, expect, it } from "vitest";
import { applyTo, lanesFor, layoutFor, stationsFor } from "./designer/link";
import { shippedWorld } from "./designer/shipped";
import { newLaneId, parseWorld, seedWorld, stringifyWorld } from "./designer/world";
import { homeSim } from "./home";
import { blueprintItemId, isHandCarried, ITEMS, itemDef, moduleIds } from "./items";
import type { PartId } from "./parts";
import { isGood } from "./pricing";
import { type Base, type Sim, type StationSpec, TICK } from "./sim";
import { breatheNow } from "./testing";
import { DEFAULTS } from "./tuning";

// Lanes, `docs/lanes-prices-plan.md` steps 2 and 3: drawn in the system designer, each its stops
// and a number of haulers, passed to the game through the layout. Lists of stops gone round in
// order: `docs/lane-stops-ride-plan.md`, steps 1 and 2.

describe("lanes in the world file", () => {
  it("read and write in a fixed order, and a world from before lanes reads with none", () => {
    const world = seedWorld();
    expect(world.lanes).toEqual([]);
    world.lanes.push({ id: "l1", stops: ["station:0", "outpost:0", "far:0"], haulers: 2 });
    const text = stringifyWorld(world);
    expect(parseWorld(text)!.lanes).toEqual(world.lanes);
    expect(stringifyWorld(parseWorld(text)!)).toBe(text);
    const old = JSON.parse(text) as Record<string, unknown>;
    delete old.lanes;
    expect(parseWorld(JSON.stringify(old))!.lanes).toEqual([]);
  });

  it("read a lane from before stops, its from and to, as two stops", () => {
    const raw = JSON.parse(stringifyWorld(seedWorld())) as Record<string, unknown>;
    raw.lanes = [{ id: "l1", from: "a:0", to: "b:0", haulers: 2 }];
    expect(parseWorld(JSON.stringify(raw))!.lanes).toEqual([{ id: "l1", stops: ["a:0", "b:0"], haulers: 2 }]);
  });

  it("drop a lane that isn't one, and keep a hauler count whole and not below none", () => {
    const text = stringifyWorld(seedWorld());
    const raw = JSON.parse(text) as Record<string, unknown>;
    raw.lanes = [{ id: "a", stops: ["x", "y"], haulers: 2.7 }, { id: "b", stops: ["x", "y"], haulers: -3 }, { id: "c", from: 4, to: "y" }, { id: "d", stops: ["x", 3] }, "nonsense"];
    expect(parseWorld(JSON.stringify(raw))!.lanes).toEqual([
      { id: "a", stops: ["x", "y"], haulers: 2 },
      { id: "b", stops: ["x", "y"], haulers: 0 },
    ]);
  });

  it("get a fresh id each", () => {
    const world = seedWorld();
    expect(newLaneId(world)).toBe("l1");
    world.lanes.push({ id: "l1", stops: ["a", "b"], haulers: 1 }, { id: "l3", stops: ["a", "b"], haulers: 1 });
    expect(newLaneId(world)).toBe("l2");
  });
});

describe("lanes in the layout", () => {
  // The shipped world is the designer's to change: what's tested of it is that it's whole, not what's in it.
  it("has every lane in the shipped world run between stations it has", () => {
    const world = shippedWorld();
    expect(lanesFor(world).map((lane) => lane.id)).toEqual((world.lanes ?? []).map((lane) => lane.id));
  });

  it("only lanes of two or more different stations that are there reach the game, whole", () => {
    const world = shippedWorld();
    const [a, b, c] = stationsFor(world).map((station) => station.id);
    world.lanes = [
      { id: "l1", stops: [a, b], haulers: 1 },
      { id: "l2", stops: [a, a], haulers: 1 },
      { id: "l3", stops: [a, "gone:0"], haulers: 1 },
      { id: "l4", stops: [a, b, c], haulers: 1 },
      { id: "l5", stops: [a, b, a], haulers: 1 },
      { id: "l6", stops: [a], haulers: 1 },
      { id: "l7", stops: [a, b, "gone:0"], haulers: 1 },
    ];
    expect(lanesFor(world).map((lane) => lane.id)).toEqual(["l1", "l4"]);
    const sim = homeSim(1, { ...DEFAULTS, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, testDrones: 0 });
    applyTo(sim, layoutFor(world));
    expect(sim.lanes.map((lane) => lane.id)).toEqual(["l1", "l4"]);
    // A lane with a stop the world doesn't have, or one twice, never runs.
    sim.setLanes([
      { id: "x", stops: [a, "nowhere"], haulers: 1 },
      { id: "y", stops: [a, b, a], haulers: 1 },
    ]);
    expect(sim.lanes).toEqual([]);
  });
});

const QUIET = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 10,
  chatter: false,
  haulers: true,
  stationStorage: 100000,
  stationStartCredits: 1e6,
  stationCashBuffer: 0,
  haulerLoadRate: 100,
  quoteEmpty: DEFAULTS.quoteEmpty,
  quoteFull: DEFAULTS.quoteFull,
};

/** Three goods to carry: whatever the items file has, none of them fuel or brought by hand. */
function goods(): [PartId, PartId, PartId] {
  const ids = ITEMS.map((item) => item.id as PartId).filter((id) => isGood(id) && id !== ("fuel" as PartId) && !isHandCarried(id));
  expect(ids.length).toBeGreaterThanOrEqual(3);
  return [ids[0], ids[1], ids[2]];
}

/**
 * Home and two more stations close round it, empty of goods, a three-stop lane round them with
 * `haulers` haulers, and what each wants set by `want` alone (a station wants only what it's told to).
 */
function circle(tuning: Partial<typeof QUIET> = {}, haulers = 1) {
  const sim = homeSim(1, { ...QUIET, ...tuning });
  const home = sim.bases[0].spec;
  const near = (id: string, name: string, phase: number): StationSpec => ({
    ...home,
    id,
    name,
    orbits: [...home.orbits, { radius: 8000, period: 0, phase, sign: 1 as const }],
    parts: { ...home.parts, shop: null, shipyard: null },
  });
  sim.applyLayout(undefined, [home, near("b:0", "B", 0), near("c:0", "C", 2)]);
  const [a, b, c] = sim.bases;
  for (const base of sim.bases) {
    for (const id of [...base.stock.keys()]) if (itemDef(id)?.type !== "blueprint") base.stock.delete(id);
    base.ore.clear();
    base.factories.length = 0;
  }
  const wants = new Map<string, Map<PartId, number>>();
  sim.goodsTarget = (base: Base, id: PartId) => wants.get(base.id)?.get(id) ?? 0;
  const want = (base: Base, id: PartId, target = 1000) => {
    if (!wants.has(base.id)) wants.set(base.id, new Map());
    wants.get(base.id)!.set(id, target);
  };
  const hold = (base: Base, id: PartId, count: number) => base.stock.set(id, count);
  sim.setLanes([{ id: "l1", stops: [a.id, b.id, c.id], haulers }]);
  sim.step();
  return { sim, a, b, c, want, hold };
}

async function run(sim: Sim, seconds: number, each: () => boolean | void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (each()) return;
    await breatheNow(i);
  }
}

describe("a lane of three stops", () => {
  it("knows the stops ahead of each, in travel order", () => {
    const { sim, a, b, c } = circle();
    const hauler = sim.laneHaulers[0];
    expect(sim.laneStops(hauler)).toEqual([a, b, c]);
    expect(sim.stopsAhead(hauler, a)).toEqual([b, c]);
    expect(sim.stopsAhead(hauler, b)).toEqual([c, a]);
    expect(sim.nextStop(hauler, c)).toBe(a);
  });

  it("buys at A what only C wants, carries it past B and sells it at C", () => {
    const { sim, a, b, c, want, hold } = circle();
    const [x] = goods();
    const hauler = sim.laneHaulers[0];
    hold(a, x, 200);
    want(c, x);
    expect(sim.laneTrade(hauler, a)).toBe("go");
    const aboard = hauler.items.get(x) ?? 0;
    expect(aboard).toBeGreaterThan(0);
    // B doesn't want it: it stays aboard, and the hauler goes on for C.
    expect(sim.laneTrade(hauler, b)).toBe("go");
    expect(hauler.items.get(x)).toBe(aboard);
    expect(sim.laneTrade(hauler, c)).toBe("wait");
    expect(hauler.items.get(x) ?? 0).toBe(0);
    expect(sim.heldAt(c, x)).toBe(aboard);
  });

  it("leaves A empty for a load on a later leg, from B to C or from C back to A, and waits when there's none", () => {
    const { sim, a, b, c, want, hold } = circle();
    const [x, y] = goods();
    const hauler = sim.laneHaulers[0];
    expect(sim.laneTrade(hauler, a)).toBe("wait");
    hold(b, x, 200);
    want(c, x);
    expect(sim.laneTrade(hauler, a)).toBe("go");
    expect(hauler.items.size).toBe(0);
    b.stock.delete(x);
    expect(sim.laneTrade(hauler, a)).toBe("wait");
    // A load from the last stop ahead back to here counts too.
    hold(c, y, 200);
    want(a, y);
    expect(sim.laneTrade(hauler, a)).toBe("go");
    expect(hauler.items.size).toBe(0);
  });

  it("takes a blueprint B has on order from C, where it's made, round past A to B", () => {
    const { sim, a, b, c } = circle();
    const hauler = sim.laneHaulers[0];
    const id = moduleIds()[0];
    const item = blueprintItemId(id) as PartId;
    for (const base of [a, b]) base.stock.delete(item);
    c.stock.set(item, 1);
    b.blueprintsOrdered.add(id);
    // A has none to hand: it goes on for the one at C, a load on a later leg, from C round to B.
    expect(sim.laneTrade(hauler, a)).toBe("go");
    expect(sim.laneTrade(hauler, c)).toBe("go");
    expect(hauler.items.get(item)).toBe(1);
    expect(sim.laneTrade(hauler, a)).toBe("go");
    expect(hauler.items.get(item)).toBe(1);
    sim.laneTrade(hauler, b);
    expect(hauler.items.get(item) ?? 0).toBe(0);
    expect(b.stock.get(item)).toBe(1);
    expect(b.blueprintsOrdered.has(id)).toBe(false);
  });

  it("starts its first haulers at its stops in turn, and a replacement at the first", async () => {
    const { sim, a, b, c } = circle({ laneRespawn: 1 }, 3);
    expect(sim.laneHaulers.map((hauler) => hauler.bound)).toEqual([a.id, b.id, c.id]);
    sim.devWreckHauler(sim.laneHaulers[1]);
    await run(sim, 600, () => sim.laneHaulers.length === 3);
    expect(sim.laneHaulers).toHaveLength(3);
    expect(sim.laneHaulers[2].bound).toBe(a.id);
  });

  it("asks for one arrival more than it has stops before it counts as round", () => {
    const { sim, a } = circle();
    const hauler = sim.laneHaulers[0];
    hauler.waitUntil = null;
    sim.laneArrivals.set("l1", 3);
    expect(sim.lanesRoundTripped()).toBe(false);
    sim.laneArrivals.set("l1", 4);
    expect(sim.lanesRoundTripped()).toBe(true);
    expect(sim.laneStops(hauler)![0]).toBe(a);
  });

  it("sends a hauler whose stop is no longer on its lane to the lane's first", () => {
    const { sim, a, c } = circle();
    const hauler = sim.laneHaulers[0];
    hauler.bound = c.id;
    sim.setLanes([{ id: "l1", stops: [a.id, sim.bases[1].id], haulers: 1 }]);
    sim.step();
    expect(sim.laneHaulers).toEqual([hauler]);
    expect(hauler.bound).toBe(a.id);
  });

  for (const records of [false, true]) {
    it(`goes round its stops in order and back to the first, ${records ? "as a record" : "flown"}`, async () => {
      const { sim, a, b, c, want, hold } = circle({ trafficRecords: records });
      const [x, y, z] = goods();
      // Something worth carrying on every leg, so it never waits.
      hold(a, x, 2000);
      want(b, x, 100000);
      hold(b, y, 2000);
      want(c, y, 100000);
      hold(c, z, 2000);
      want(a, z, 100000);
      const hauler = sim.laneHaulers[0];
      const visits: string[] = [];
      let wasRecord = false;
      await run(sim, 900, () => {
        if (records) {
          sim.ship.x = sim.ship.px = 4e6;
          sim.ship.y = sim.ship.py = 4e6;
          sim.ship.vx = sim.ship.vy = 0;
        }
        wasRecord ||= hauler.record !== null;
        if (hauler.lastEnd !== null && visits[visits.length - 1] !== hauler.lastEnd) visits.push(hauler.lastEnd);
        return visits.length >= 5;
      });
      expect(wasRecord).toBe(records);
      expect(visits).toEqual([a.id, b.id, c.id, a.id, b.id]);
    }, 120000);
  }
});
