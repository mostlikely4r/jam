import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import { bodyAt, isGoodsReport, type Base, type FieldSpec, type Ship, Sim, TICK, type Target } from "./sim";
import { breathe, breatheNow } from "./testing";
import type { PartId } from "./parts";

afterEach(breathe);

/** A world with nothing else going on: no rocks, no traffic, no pirates, and nothing to buy. */
const ALONE = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  repairCost: 0,
  rebuildCost: 0,
  stationStartParts: 100000,
  stationReserveParts: Infinity,
  stationUnlocks: false,
};

async function run(sim: Sim, seconds: number): Promise<void> {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) {
    sim.step();
    await breatheNow(i);
  }
}

/** A small world with everything an indicator can point at: a field, its station, a deposit and a planet. */
function indicatorSim(): Sim {
  const sim = homeSim(1, {
    ...ALONE,
    rockCount: 0,
    fieldOrbitRadius: 0,
    fieldOrbitPeriod: 0,
    fieldRadius: 500,
    fieldRotationPeriod: 0,
    stationDistance: 500,
    stationRotationPeriod: 0,
    depositFree: true,
  });
  sim.bodies.push({
    name: "Test planet",
    kind: "planet",
    radius: 400,
    surface: "none",
    pullStart: 0,
    pullFull: 0,
    pullAccel: 0,
    atmosphere: 0,
    burnSpeed: 0,
    spinPeriod: 0,
    orbits: [{ radius: 8000, period: 600, phase: 0, sign: 1 }],
  });
  // Past the field's edge and the station's, so both are off screen and worth an arrow.
  sim.ship.x = sim.ship.px = 0;
  sim.ship.y = sim.ship.py = 1200;
  // A tick, so the station builds the deposit a base with projects always builds.
  sim.step();
  return sim;
}

describe("the two indicators", () => {
  /** The labels of the arrows showing, in the order they're drawn. */
  const showing = (sim: Sim): string[] => sim.pointers(400, 300).map((each) => each.label);

  it("starts on the tutorial pair: the nearest field and the nearest station", async () => {
    const sim = indicatorSim();
    expect([sim.destinationManual, sim.homeManual]).toEqual([false, false]);
    expect(sim.pointers(400, 300).map((each) => [each.slot, each.label])).toEqual([
      ["destination", "field"],
      ["home", "home"],
    ]);
  });

  it("keeps the nearest-field arrow when a home is pinned, and drops only the home slot's", async () => {
    const sim = indicatorSim();
    sim.toggleHome(sim.bases[0].id);
    expect([sim.destinationManual, sim.homeManual]).toEqual([false, true]);
    // A player who pins a home at the dock still wants to know where the rocks are (`S-96`).
    expect(showing(sim)).toEqual(["field", "home"]);
    expect(sim.pointers(400, 300).map((each) => each.slot)).toEqual(["destination", "home"]);
    // And aiming the destination by hand takes the tutorial field away, the home arrow staying.
    sim.setDestination({ point: { x: 9000, y: 0 } });
    expect([sim.destinationManual, sim.homeManual]).toEqual([true, true]);
    expect(showing(sim)).toEqual(["space", "home"]);
  });

  it("toggles each slot on its own, and a cleared slot has no arrow", async () => {
    const sim = indicatorSim();
    const base = sim.bases[0];
    sim.toggleDestination({ poi: sim.field });
    expect(sim.ship.destination?.poi).toBe(sim.field);
    sim.toggleHome(base.id);
    expect(sim.ship.home).toBe(base.id);
    expect(showing(sim)).toEqual(["field", "home"]);
    // Pressing again clears it, and it stays cleared.
    sim.toggleDestination({ poi: sim.field });
    expect(sim.ship.destination).toBeNull();
    sim.toggleHome(base.id);
    expect(sim.ship.home).toBeNull();
    // A cleared home is still manual: the nearest station doesn't come back.
    expect(showing(sim)).toEqual([]);
  });

  it("only draws one arrow when both slots are on the same place", async () => {
    const sim = indicatorSim();
    const base = sim.bases[0];
    sim.toggleHome(base.id);
    sim.setDestination({ poi: base.body });
    expect(sim.pointers(400, 300).map((each) => each.slot)).toEqual(["destination"]);
    expect(showing(sim)).toEqual(["station"]);
  });

  it("names what each arrow points at, for its tooltip, and has no name for a spot in space", async () => {
    const sim = indicatorSim();
    const named = (slot: "destination" | "home"): string[] =>
      sim.pointers(400, 300).filter((each) => each.slot === slot).map((each) => `${each.label}: ${each.name}`);
    // The tutorial pair, with the names of what they happened to pick.
    expect(named("destination")).toEqual(["field: Field"]);
    expect(named("home")).toEqual(["home: Station"]);
    sim.setDestination({ deposit: sim.deposits[0] });
    expect(named("destination")).toEqual(["deposit: Deposit"]);
    sim.setDestination({ body: sim.bodies[0] });
    expect(named("destination")).toEqual(["planet: Test planet"]);
    sim.setDestination({ point: { x: 9000, y: 0 } });
    expect(named("destination")).toEqual(["space: null"]);
    // A pinned home names its base, whatever the base is called.
    sim.toggleHome(sim.bases[0].id);
    expect(named("home")).toEqual(["home: Station"]);
  });

  it("follows a handle round its orbit, and leaves a point where it was put", async () => {
    const sim = indicatorSim();
    const deposit = sim.deposits[0];
    sim.setDestination({ deposit });
    const was = { x: deposit.x, y: deposit.y };
    await run(sim, 5);
    // The station it stands by has gone round, and the deposit with it.
    expect(Math.hypot(deposit.x - was.x, deposit.y - was.y)).toBeGreaterThan(1);
    expect(sim.readTarget({ deposit }, 0, 0)!.dx).toBeCloseTo(deposit.x - sim.ship.x, 6);
    // A point is a pair of numbers: nothing moves it.
    sim.setDestination({ point: { x: 9000, y: 0 } });
    await run(sim, 5);
    expect(sim.ship.destination?.point).toEqual({ x: 9000, y: 0 });
    expect(sim.readTarget(sim.ship.destination!, 0, 0)!.dx).toBeCloseTo(9000 - sim.ship.x, 6);
  });

  it("empties a slot whose place is gone, rather than falling back to the nearest", async () => {
    const sim = indicatorSim();
    sim.setDestination({ deposit: sim.deposits[0] });
    sim.toggleHome(sim.bases[0].id);
    sim.deposits = [];
    expect(sim.pointers(400, 300).map((each) => each.slot)).toEqual(["home"]);
  });

  it("hides an arrow once what it points at is on screen, whatever kind it is", async () => {
    const sim = indicatorSim();
    const body = sim.bodies[0];
    const goTo = (x: number, y: number) => {
      sim.ship.x = sim.ship.px = x;
      sim.ship.y = sim.ship.py = y;
    };
    // The destination slot on its own: home is the tutorial pair's here, and follows the ship.
    const labels = (target: Target): string[] => {
      sim.setDestination(target);
      return sim.pointers(400, 300).filter((each) => each.slot === "destination").map((each) => each.label);
    };
    const at = bodyAt(body, sim.now);
    goTo(at.x, at.y);
    expect(labels({ body })).toEqual([]);
    goTo(sim.deposits[0].x, sim.deposits[0].y);
    expect(labels({ deposit: sim.deposits[0] })).toEqual([]);
    goTo(sim.field.x, sim.field.y);
    expect(labels({ poi: sim.field })).toEqual([]);
    goTo(sim.station.x, sim.station.y);
    expect(labels({ poi: sim.station })).toEqual([]);
    goTo(9000, 0);
    expect(labels({ point: { x: 9000, y: 0 } })).toEqual([]);
    // Out of sight again, the same thing gets its arrow back.
    goTo(-50000, -50000);
    expect(labels({ point: { x: 9000, y: 0 } })).toEqual(["space"]);
  });

  it("lets a manual arrow reach further than the tutorial pair's two screens", async () => {
    const sim = indicatorSim();
    // Far past the field and the station: the tutorial pair gives up at two screens.
    sim.ship.x = sim.ship.px = 0;
    sim.ship.y = sim.ship.py = -40000;
    expect(sim.pointers(400, 300)).toEqual([]);
    // A destination has no such limit: a long trip is when the arrow is wanted.
    sim.setDestination({ point: { x: 0, y: -60000 } });
    expect(showing(sim)).toEqual(["space"]);
  });

  it("keeps the tutorial pair's two screens the same at any zoom", async () => {
    const sim = indicatorSim();
    // The view as the renderer hands it in: an 800 by 600 screen, in world units at each zoom.
    const at = (zoom: number): string[] => {
      sim.tuning.zoom = zoom;
      return sim.pointers(400 / zoom, 300 / zoom).map((each) => each.label);
    };
    expect(at(DEFAULTS.zoom)).toEqual(["field", "home"]);
    // Zoomed right in, the station is all the further off for it, and its arrow is still there.
    expect(at(2)).toEqual(["field", "home"]);
    // Zoomed out, the field itself is on screen, so only the station is worth an arrow.
    expect(at(0.35)).toEqual(["home"]);
  });
});

describe("ore news", () => {
  /** A field whose rocks drop the ore an item is, for the news to name. */
  const ORE_FIELD: FieldSpec = {
    id: "ore:0",
    name: "Ore field",
    radius: 800,
    rocks: 0,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: Infinity,
    carryNone: Infinity,
    rotationPeriod: 0,
    orbits: [{ radius: 4000, period: 0, phase: 0, sign: 1 }],
    drops: [{ item: "nickel", chance: 0.5 }],
  };

  /** The indicator world with one traffic ship, and a field that drops ore. */
  function oreSim(): Sim {
    const sim = homeSim(1, {
      ...ALONE,
      rockCount: 0,
      trafficRacers: 1,
      fieldOrbitRadius: 0,
      fieldOrbitPeriod: 0,
      fieldRadius: 500,
      fieldRotationPeriod: 0,
      stationDistance: 500,
      stationRotationPeriod: 0,
      depositFree: true,
    });
    sim.applyLayout(homeFields(sim, ORE_FIELD));
    sim.step();
    return sim;
  }

  /** A traffic ship sells a load of ore mined in the ore field, into the depot by the station: the field's own ore, or plain. */
  function sale(sim: Sim, item: "nickel" | "plain" = "nickel"): { base: Base; ship: Ship } {
    const pilot = sim.traffic[0];
    const deposit = sim.deposits[0];
    sim.setOre(pilot.ship, item === "plain" ? 5 : 0);
    if (item !== "plain") sim.placeInBay(pilot.ship, item as PartId, 5);
    pilot.ship.oreField = ORE_FIELD.id;
    pilot.ship.x = pilot.ship.px = deposit.x;
    pilot.ship.y = pilot.ship.py = deposit.y;
    sim.sellToDeposit(pilot.ship, deposit);
    return { base: sim.bases[0], ship: pilot.ship };
  }

  it("puts up the field a sale's ore came from, and not a player's own mining", async () => {
    const sim = oreSim();
    const { base, ship } = sale(sim);
    // The board's goods prices aside (`docs/lanes-prices-plan.md`, step 4): only ore news here.
    const oreNews = () => base.board.filter((report) => !isGoodsReport(report));
    expect(oreNews().map((report) => [report.item, report.field])).toEqual([["nickel", ORE_FIELD.id]]);
    // The same ore from the same field is one line however often it comes in.
    sale(sim);
    expect(base.board.filter((report) => report.field === ORE_FIELD.id)).toHaveLength(1);
    // The player's own ore isn't news to anyone.
    const player = sim.ship;
    const deposit = sim.deposits[0];
    sim.setOre(player, 5);
    player.oreField = ORE_FIELD.id;
    player.x = player.px = deposit.x;
    player.y = player.py = deposit.y;
    sim.sellToDeposit(player, deposit);
    expect(oreNews()).toHaveLength(1);
    expect(ship.oreField).toBe(ORE_FIELD.id);
  });

  it("names only an ore that was really in the sale (laser plan, step 8)", async () => {
    const sim = oreSim();
    const { base } = sale(sim, "plain");
    expect(base.board.some((report) => report.field === ORE_FIELD.id)).toBe(false);
    sale(sim);
    expect(base.board.some((report) => report.field === ORE_FIELD.id && report.item === "nickel")).toBe(true);
  });

  it("stays on the board it was sold at, and out of the ships that carry the rest", async () => {
    const sim = oreSim();
    const { base, ship } = sale(sim);
    // The seller docks: the board and the ship swap what they know.
    const dock = sim.dockPoint(false, sim.station);
    ship.x = ship.px = dock.x;
    ship.y = ship.py = dock.y;
    ship.newsFrom = null;
    sim.setOre(ship, 0);
    sim.step();
    expect(base.board.some((report) => report.field === ORE_FIELD.id)).toBe(true);
    expect(ship.news.some((report) => report.field)).toBe(false);
  });

  it("ages out with the price news", async () => {
    const sim = oreSim();
    const { base } = sale(sim);
    sim.tuning.newsLife = 5;
    // Nothing docks, so the board keeps it: the same as any news a board holds.
    await run(sim, 6);
    expect(base.board.some((report) => report.field === ORE_FIELD.id)).toBe(true);
    // A ship docks, and what's too old to trust goes from both.
    const dock = sim.dockPoint(false, sim.station);
    sim.ship.x = sim.ship.px = dock.x;
    sim.ship.y = sim.ship.py = dock.y;
    sim.ship.newsFrom = null;
    sim.step();
    expect(base.board.some((report) => report.field === ORE_FIELD.id)).toBe(false);
  });
});
