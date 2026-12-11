import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import { insideObstacle, type NavObstacle, type NavSetting } from "./nav";
import type { DronePilot } from "./pilot";
import { DEFAULTS } from "./tuning";
import { type CloudSpec, type FieldSpec, type Sim, type TripRecord, TICK } from "./sim";
import { frameMountSpot } from "./frameParts";
import { breatheNow } from "./testing";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

// Long runs never give the worker a turn of the event loop otherwise (see pilot.test.ts).
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** One traffic racer, flown wherever it goes, everything standing still, nothing else going on. */
const WORLD = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 1,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  repairCost: 0,
  rebuildCost: 0,
  detectSeconds: 0,
  haulers: false,
  stationUnlocks: false,
  tradeEdge: 1e9,
  rockCount: 40,
  fieldOrbitRadius: 0,
  fieldOrbitPeriod: 0,
  fieldRotationPeriod: 0,
  stationRotationPeriod: 0,
  orbitPeriod: 0,
  pirateOrbitPeriod: 0,
  fieldWanderChance: 0,
  fieldLuckSeconds: 0,
  fieldHabitSeconds: 0,
  trafficRecords: false,
  fighterRecords: false,
  fuel: false,
};

/** A field standing still at a spot. */
function field(id: string, x: number, y: number, radius = 3000): FieldSpec {
  return {
    id,
    name: id,
    radius,
    rocks: 40,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: Infinity,
    carryNone: Infinity,
    rotationPeriod: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
  };
}

/** A cloud standing still at a spot, set to `nav`. */
function cloud(x: number, y: number, nav: NavSetting, width = 8000, height = 8000): CloudSpec {
  return {
    id: "cloud:0",
    name: "Cloud",
    looks: [],
    width,
    height,
    ringInner: 0,
    falloff: 0,
    arc: 360,
    density: 0,
    effects: [],
    radius: Math.max(width, height) / 2,
    spinPeriod: 0,
    spinPhase: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
    nav,
  };
}

/** The home and a second field 40,000 out on the far side of the station from the home field. */
function world(tuning: Partial<typeof WORLD> = {}): { sim: Sim; pilot: DronePilot; second: { x: number; y: number } } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const away = Math.atan2(sim.station.y - sim.field.y, sim.station.x - sim.field.x);
  const second = { x: sim.station.x + Math.cos(away) * 40000, y: sim.station.y + Math.sin(away) * 40000 };
  sim.applyLayout(homeFields(sim, field("second:0", second.x, second.y)));
  return { sim, pilot: sim.traffic[0], second };
}

/** The cloud as the sim holds it now. */
function obstacle(sim: Sim): NavObstacle {
  return sim.navPlaces().find((place) => place.id === "cloud:0")!;
}

/** Puts the traffic ship in the dock with an empty hold, sends it to a field, and lets it leave. */
function sendTo(sim: Sim, pilot: DronePilot, id: string): void {
  const { ship } = pilot;
  ship.x = ship.px = sim.station.x + DOCK_OFFSET;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
  sim.setOre(ship, 0);
  pilot.sendTo = id;
  sim.step();
}

/** Flies until it is shooting in the field, counting the ticks it spent inside the cloud's true shape. */
async function flyThere(sim: Sim, pilot: DronePilot, id: string, cloudSpec: CloudSpec | null): Promise<{ arrived: boolean; inside: number }> {
  const { ship } = pilot;
  let inside = 0;
  for (let i = 0; i < Math.round(900 / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
    if (cloudSpec) {
      const at = cloudSpec.orbits[0];
      const o: NavObstacle = { id: "c", nav: "round", x: Math.cos(at.phase) * at.radius, y: Math.sin(at.phase) * at.radius, a: cloudSpec.width / 2, b: cloudSpec.height / 2, turn: 0 };
      if (insideObstacle(o, ship.x, ship.y)) inside++;
    }
    if (pilot.task === "shooting" && sim.miningFieldAt(ship.x, ship.y).id === id) return { arrived: true, inside };
  }
  return { arrived: false, inside };
}

describe("ships going round places", () => {
  it("a miner goes round a round cloud between two fields, and straight through one set to through", async () => {
    for (const nav of ["round", "through"] as const) {
      const { sim, pilot, second } = world();
      const middle = { x: (sim.station.x + second.x) / 2, y: (sim.station.y + second.y) / 2 };
      const spec = cloud(middle.x, middle.y, nav);
      sim.clouds = [spec];
      sendTo(sim, pilot, "second:0");
      expect(pilot.working).toBe("second:0");
      const { arrived, inside } = await flyThere(sim, pilot, "second:0", spec);
      expect(arrived).toBe(true);
      if (nav === "round") expect(inside).toBe(0);
      else expect(inside).toBeGreaterThan(0);
    }
  }, 240000);

  it("a miner bound for a field inside a round cloud goes in", async () => {
    const { sim, pilot, second } = world();
    sim.clouds = [cloud(second.x, second.y, "round", 12000, 12000)];
    sendTo(sim, pilot, "second:0");
    const { arrived } = await flyThere(sim, pilot, "second:0", null);
    expect(arrived).toBe(true);
  }, 240000);

  it("a miner picks a field outside a keep-out cloud, and the one inside when it's all there is", () => {
    const { sim, pilot, second } = world();
    // The home field is the cheaper trip; inside a keep-out cloud, it's passed over.
    expect(pilot.pickField(sim).id).not.toBe("second:0");
    sim.clouds = [cloud(sim.field.x, sim.field.y, "keep out", 14000, 14000)];
    expect(pilot.pickField(sim).id).toBe("second:0");
    // Both inside: neither is passed over, and the cheaper wins again.
    sim.clouds = [cloud(sim.field.x, sim.field.y, "keep out", 14000, 14000), { ...cloud(second.x, second.y, "keep out", 14000, 14000), id: "cloud:1" }];
    expect(pilot.pickField(sim).id).not.toBe("second:0");
  });

  it("a ship a cloud drifted over leaves by the nearest edge, then goes round", () => {
    const { sim } = world();
    sim.clouds = [cloud(0, 0, "round", 20000, 4000)];
    const o = obstacle(sim);
    // Just inside the top edge, bound for a spot straight across, far below.
    const corner = sim.cornerToward(0, 1500, 0, -30000, 0, sim.navObstaclesFor({ x: 0, y: -30000 }))!;
    expect(corner).not.toBeNull();
    expect(insideObstacle(o, corner.x, corner.y)).toBe(false);
    // Out through the top, not on through the middle.
    expect(corner.y).toBeGreaterThan(1500);
  });

  it("a trip record takes longer with a round cloud across its line than without", () => {
    const { sim, pilot, second } = world();
    const from = { x: sim.station.x, y: sim.station.y };
    const without = pilot.plan(sim, () => from, () => second);
    const middle = { x: (from.x + second.x) / 2, y: (from.y + second.y) / 2 };
    sim.clouds = [cloud(middle.x, middle.y, "round", 10000, 10000)];
    const round = pilot.plan(sim, () => from, () => second);
    expect(round.route.arrive).toBeGreaterThan(without.route.arrive);
    expect(round.world.path.length).toBeGreaterThan(without.world.path.length);
    // And it's the destination's own: bound inside, the plan goes straight in.
    sim.clouds = [cloud(second.x, second.y, "round", 10000, 10000)];
    expect(pilot.plan(sim, () => from, () => second).route.arrive).toBeCloseTo(without.route.arrive, 6);
  });

  it("a record placed inside a cloud it goes round is put outside, on the near side; one bound inside stays", () => {
    const { sim, pilot, second } = world();
    const from = { x: sim.station.x, y: sim.station.y };
    const span = 100;
    const record: TripRecord = { goal: "field", target: "second:0", stage: "travel", depart: sim.now, arrive: sim.now + span, path: [from, second], aim: second };
    const put = (sim as unknown as { putRecord(record: TripRecord, ship: DronePilot["ship"]): void }).putRecord.bind(sim);
    // A third of the way along, a cloud that drifted over its line since it set out.
    const along = (share: number) => ({ x: from.x + (second.x - from.x) * share, y: from.y + (second.y - from.y) * share });
    const spot = along(0.45);
    sim.clouds = [cloud(spot.x, spot.y, "round", 8000, 8000)];
    record.depart = sim.now - span * 0.4;
    record.arrive = record.depart + span;
    put(record, pilot.ship);
    const o = obstacle(sim);
    expect(insideObstacle(o, pilot.ship.x, pilot.ship.y)).toBe(false);
    // On the edge it is nearer along the way: it had just entered, so behind it, back toward the station.
    expect(Math.hypot(pilot.ship.x - from.x, pilot.ship.y - from.y)).toBeLessThan(Math.hypot(spot.x - from.x, spot.y - from.y));
    // Bound for a field inside the cloud: it stays where its record has it.
    sim.clouds = [cloud(second.x, second.y, "round", 40000, 40000)];
    record.depart = sim.now - span * 0.8;
    record.arrive = record.depart + span;
    put(record, pilot.ship);
    const where = along(0.8);
    expect(Math.hypot(pilot.ship.x - where.x, pilot.ship.y - where.y)).toBeLessThan(1);
  });
});

describe("keep out and the chase", () => {
  /** A pirate near the player, the player carrying ore so it's worth going after. */
  function arena(): { sim: Sim; pirate: Sim["fighters"][number] } {
    const sim = homeSim(1, { ...WORLD, trafficRacers: 0, pirates: 1, rockCount: 0, rockInflow: 0, shotDamage: 0 });
    sim.setOre(sim.ship, 5);
    const pirate = sim.fighters[0];
    pin(pirate.ship, 30000, 30000);
    pirate.ship.angle = 0;
    pin(sim.ship, 30700, 30000);
    return { sim, pirate };
  }
  function pin(ship: Sim["ship"], x: number, y: number): void {
    ship.x = ship.px = x;
    ship.y = ship.py = y;
    ship.vx = ship.vy = 0;
  }
  async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      sim.step();
      each?.();
      sim.events.length = 0;
      await breatheNow(i);
    }
  }

  it("a pirate doesn't start a hunt on a ship inside a keep-out cloud", async () => {
    const { sim, pirate } = arena();
    sim.clouds = [cloud(30700, 30000, "keep out", 3000, 3000)];
    await run(sim, 1, () => pin(sim.ship, 30700, 30000));
    expect(pirate.task).not.toBe("attacking");
  }, 30000);

  it("a pirate already chasing follows its prey into a keep-out cloud", async () => {
    const { sim, pirate } = arena();
    await run(sim, 0.5, () => pin(sim.ship, 30700, 30000));
    expect(pirate.task).toBe("attacking");
    // The prey sits in a keep-out cloud now, a little way ahead: the pirate keeps after it and goes in.
    const prey = { x: pirate.ship.x + 1100, y: pirate.ship.y };
    sim.clouds = [cloud(prey.x, prey.y, "keep out", 1600, 1600)];
    expect(insideObstacle(obstacle(sim), pirate.ship.x, pirate.ship.y)).toBe(false);
    let wentIn = false;
    await run(sim, 20, () => {
      pin(sim.ship, prey.x, prey.y);
      // In, still on the attack: it followed, it didn't just wander in later.
      if (pirate.task === "attacking" && insideObstacle(obstacle(sim), pirate.ship.x, pirate.ship.y)) wentIn = true;
    });
    expect(wentIn).toBe(true);
  }, 60000);
});

describe("the player's own pilot: Autopilot II and the Route planner", () => {
  /** The player's ship, fitted to fly well, sitting just off the station on the way to the second field, with a round cloud between. */
  function setUp(programs: string[], nav: NavSetting = "round"): { sim: Sim; second: { x: number; y: number }; spec: CloudSpec } {
    const { sim, second } = world({ trafficRacers: 0 });
    const { ship } = sim;
    for (const id of ["reverse", "strafe", "spinStabilizer", ...programs]) sim.devSet(ship, id, true);
    const away = Math.atan2(second.y - sim.station.y, second.x - sim.station.x);
    ship.x = ship.px = sim.station.x + Math.cos(away) * 3000;
    ship.y = ship.py = sim.station.y + Math.sin(away) * 3000;
    ship.vx = ship.vy = 0;
    const middle = { x: (ship.x + second.x) / 2, y: (ship.y + second.y) / 2 };
    const spec = cloud(middle.x, middle.y, nav, 9000, 9000);
    sim.clouds = [spec];
    // Charted, as if seen before: the player's pilots plan only round what the chart holds (`docs/uncharted-plan.md`).
    sim.discovered.add(`chart:cloud:${spec.id}`);
    return { sim, second, spec };
  }
  function secondField(sim: Sim) {
    return sim.extraFields.find((each) => each.spec.id === "second:0")!.poi;
  }
  /** Flies the order until it ends or `until` holds, counting ticks the ship spent inside the cloud's true shape. */
  async function fly(sim: Sim, until: () => boolean, seconds = 900): Promise<{ done: boolean; inside: number }> {
    let inside = 0;
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
      if (insideObstacle(obstacle(sim), sim.ship.x, sim.ship.y)) inside++;
      if (until()) return { done: true, inside };
    }
    return { done: false, inside };
  }
  const near = (sim: Sim, at: { x: number; y: number }, within: number) => Math.hypot(sim.ship.x - at.x, sim.ship.y - at.y) < within;

  it("Autopilot II's course goes round a round cloud; plain Autopilot's goes through", async () => {
    for (const program of ["autopilot2", "autopilot"]) {
      const { sim, second } = setUp([program]);
      const poi = secondField(sim);
      expect(sim.orderTravel(poi)).toBe(true);
      const { done, inside } = await fly(sim, () => near(sim, second, poi.reach));
      expect(done).toBe(true);
      if (program === "autopilot2") expect(inside).toBe(0);
      else expect(inside).toBeGreaterThan(0);
    }
  }, 240000);

  it("Autopilot II's order is taken wherever Autopilot's is, and the chart gets its bent course", () => {
    const { sim } = setUp([]);
    const poi = secondField(sim);
    expect(sim.orderTravel(poi)).toBe(false);
    sim.devSet(sim.ship, "autopilot2", true);
    expect(sim.orderTravel(poi)).toBe(true);
    expect(sim.orderTravel(sim.station)).toBe(true);
    expect(sim.orderTravel(poi)).toBe(true);
    // Planned round the cloud: corners between the ship and the field, and none inside the cloud.
    const way = sim.clickPilot.plannedCourse(sim)!;
    expect(way.length).toBeGreaterThan(2);
    for (const corner of way) expect(insideObstacle(obstacle(sim), corner.x, corner.y)).toBe(false);
    // A cloud the player hasn't found is no obstacle to the plan: the course runs straight through it.
    sim.discovered.delete(`chart:cloud:${sim.clouds[0].id}`);
    expect(sim.orderTravel(poi)).toBe(true);
    const blind = sim.clickPilot.plannedCourse(sim);
    expect(blind === null || blind.length === 2).toBe(true);
    sim.discovered.add(`chart:cloud:${sim.clouds[0].id}`);
    // Plain Autopilot: no plan, the chart draws the straight line.
    sim.devSet(sim.ship, "autopilot2", false);
    sim.devSet(sim.ship, "autopilot", true);
    expect(sim.orderTravel(poi)).toBe(true);
    expect(sim.clickPilot.plannedCourse(sim)).toBeNull();
  });

  it("a course keeps going while either autopilot is loaded, and stops once neither is", () => {
    const { sim } = setUp(["autopilot", "autopilot2"]);
    expect(sim.orderTravel(secondField(sim))).toBe(true);
    sim.devSet(sim.ship, "autopilot", false);
    sim.step();
    expect(sim.clickPilot.active).toBe(true);
    sim.devSet(sim.ship, "autopilot2", false);
    sim.step();
    expect(sim.clickPilot.active).toBe(false);
  });

  it("Click to move with the Route planner goes round a round cloud, and a click inside it goes in", async () => {
    for (const route of [true, false]) {
      const { sim, second } = setUp(route ? ["clickMove", "clickRoute"] : ["clickMove"]);
      const { ship } = sim;
      // Past the cloud, short of the field.
      const spot = { x: ship.x + (second.x - ship.x) * 0.8, y: ship.y + (second.y - ship.y) * 0.8 };
      expect(sim.orderMove(spot.x, spot.y)).toBe(true);
      const { done, inside } = await fly(sim, () => near(sim, spot, 300));
      expect(done).toBe(true);
      if (route) expect(inside).toBe(0);
      else expect(inside).toBeGreaterThan(0);
    }
    // A click on a spot inside the cloud: that's where it's going, so it goes in.
    const { sim, spec } = setUp(["clickMove", "clickRoute"]);
    const at = spec.orbits[0];
    const inside = { x: Math.cos(at.phase) * at.radius, y: Math.sin(at.phase) * at.radius };
    expect(sim.orderMove(inside.x, inside.y)).toBe(true);
    const { done } = await fly(sim, () => near(sim, inside, 300));
    expect(done).toBe(true);
  }, 240000);
});
