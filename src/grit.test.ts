/**
 * Micro asteroids in play (`docs/cloud-hazards-plan.md`, step 1): hits above a safe speed on the
 * leading side, nothing for a docked ship, AI ships that hold the safe speed and a chasing one that
 * doesn't. Each on a small world the test builds.
 */
import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import { nearestMount } from "./fitting";
import type { DronePilot } from "./pilot";
import { DEFAULTS } from "./tuning";
import { type CloudSpec, type FieldSpec, type Sim, SHIP_RADIUS, TICK } from "./sim";
import { frameMountSpot } from "./frameParts";
import { breatheNow } from "./testing";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** Nothing going on but what the test sets up: everything standing still. */
const WORLD = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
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
  rockCount: 0,
  rockInflow: 0,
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

/** A full grit cloud standing still at a spot. */
function grit(x: number, y: number, width = 20000): CloudSpec {
  return {
    id: "cloud:grit",
    name: "Grit",
    looks: [],
    width,
    height: width,
    ringInner: 0,
    falloff: 0,
    arc: 360,
    density: 1,
    effects: [{ kind: "grit", strength: 1 }],
    radius: width / 2,
    spinPeriod: 0,
    spinPhase: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
  };
}

/** A field standing still at a spot. */
function field(id: string, x: number, y: number): FieldSpec {
  return {
    id,
    name: id,
    radius: 3000,
    rocks: 0,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: Infinity,
    carryNone: Infinity,
    rotationPeriod: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
  };
}

function pin(ship: Sim["ship"], x: number, y: number): void {
  ship.x = ship.px = x;
  ship.y = ship.py = y;
  ship.vx = ship.vy = 0;
}

/** Runs the sim, calling `each` every tick with that tick's events. */
async function run(sim: Sim, seconds: number, each?: (events: Sim["events"]) => void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    each?.(sim.events);
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** The player's ship out in open space inside a grit cloud, moving along x at `speed`, nose along +x. */
function moving(speed: number, tuning: Partial<typeof WORLD> = {}): Sim {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const spot = { x: sim.station.x + 30000, y: sim.station.y + 30000 };
  sim.clouds = [grit(spot.x, spot.y, 60000)];
  pin(sim.ship, spot.x, spot.y);
  sim.ship.angle = 0;
  sim.ship.vx = speed;
  return sim;
}

/** How many grit hits a ship at `speed` takes in `seconds`. */
async function hitsAt(speed: number, seconds: number): Promise<number> {
  const sim = moving(speed, { gritDamage: 0.01 });
  let hits = 0;
  await run(sim, seconds, (events) => {
    hits += events.filter((event) => event.type === "grit").length;
    // Held at its speed, so nothing but the grit decides it.
    sim.ship.vx = speed;
    sim.ship.vy = 0;
  });
  return hits;
}

describe("micro asteroids", () => {
  it("never hit a ship below the safe speed, however long it flies", async () => {
    const sim = moving(DEFAULTS.gritSpeed * 0.8);
    const hull = sim.ship.hull;
    let hits = 0;
    await run(sim, 30, (events) => (hits += events.filter((event) => event.type === "grit").length));
    expect(hits).toBe(0);
    expect(sim.ship.hull).toBe(hull);
  }, 60000);

  it("hit a ship above it, and more the faster it goes", async () => {
    const safe = DEFAULTS.gritSpeed;
    // One safe speed over is a hit a second at a full cloud; two over, four a second.
    const once = await hitsAt(safe * 2, 20);
    const twice = await hitsAt(safe * 3, 20);
    expect(once).toBeGreaterThan(5);
    expect(once).toBeLessThan(40);
    expect(twice).toBeGreaterThan(once * 2);
  }, 60000);

  it("land on the side the ship is moving toward: backwards, on the engines, not the nose", async () => {
    const sim = moving(-DEFAULTS.gritSpeed * 3, { gritDamage: 0.2 });
    const { ship } = sim;
    const nose = ship.fit[nearestMount(ship, SHIP_RADIUS, 0, SHIP_RADIUS)!]!;
    const tail = ship.fit[nearestMount(ship, -SHIP_RADIUS, 0, SHIP_RADIUS)!]!;
    expect(nose).not.toBe(tail);
    const hull = ship.hull;
    let ahead = 0;
    let behind = 0;
    await run(sim, 5, (events) => {
      for (const event of events) if (event.type === "grit") (event.x < ship.x ? behind++ : ahead++);
      ship.vx = -DEFAULTS.gritSpeed * 3;
      ship.vy = 0;
    });
    expect(behind).toBeGreaterThan(3);
    expect(ahead).toBe(0);
    expect(ship.hull).toBeLessThan(hull);
    expect(tail.wear).toBeGreaterThan(0);
    expect(nose.wear).toBe(0);
  }, 60000);

  it("leave a docked ship alone, however deep the cloud", async () => {
    // No safe speed and a storm of hits: anything moving at all out in it would be hit at once.
    const sim = homeSim(1, { ...WORLD, gritSpeed: 0, gritRate: 1e6 });
    sim.clouds = [grit(sim.station.x, sim.station.y, 200000)];
    sim.devDock();
    sim.step();
    expect(sim.isDocked(sim.ship)).toBe(true);
    expect(sim.cloudsOn(sim.ship).grit).toBe(0);
    const hull = sim.ship.hull;
    let hits = 0;
    let docked = 0;
    await run(sim, 3, (events) => {
      hits += events.filter((event) => event.type === "grit").length;
      if (sim.isDocked(sim.ship)) docked++;
      // A nudge every tick, so it's never quite still in the dock.
      sim.ship.vx = 0.5;
    });
    expect(docked).toBe(Math.round(3 / TICK));
    expect(hits).toBe(0);
    expect(sim.ship.hull).toBe(hull);
    // The same storm out in the open hits at once.
    const open = moving(1, { gritSpeed: 0, gritRate: 1e6 });
    await run(open, TICK);
    expect(open.ship.hull).toBeLessThan(hull);
  }, 60000);
});

describe("AI ships in micro asteroids", () => {
  it("a miner on its way through holds the safe speed once inside", async () => {
    const sim = homeSim(1, { ...WORLD, trafficRacers: 1, rockCount: 40 });
    const away = Math.atan2(sim.station.y - sim.field.y, sim.station.x - sim.field.x);
    const second = { x: sim.station.x + Math.cos(away) * 40000, y: sim.station.y + Math.sin(away) * 40000 };
    sim.applyLayout(homeFields(sim, field("second:0", second.x, second.y)));
    const pilot = sim.traffic[0] as DronePilot;
    const { ship } = pilot;
    // Grit all round the station, out past where it would be at cruise.
    sim.clouds = [grit(sim.station.x, sim.station.y, 30000)];
    pin(ship, sim.station.x + DOCK_OFFSET, sim.station.y);
    sim.setOre(ship, 0);
    pilot.sendTo = "second:0";
    let inside = 0;
    let fastest = 0;
    let travelled = 0;
    const start = { x: ship.x, y: ship.y };
    await run(sim, 60, () => {
      if (sim.isDocked(ship) || sim.cloudsOn(ship).grit <= 0) return;
      inside += TICK;
      if (inside > 3) fastest = Math.max(fastest, Math.hypot(ship.vx, ship.vy));
      travelled = Math.hypot(ship.x - start.x, ship.y - start.y);
    });
    // It left and went somewhere, and in the grit it kept to the safe speed.
    expect(travelled).toBeGreaterThan(1000);
    expect(fastest).toBeGreaterThan(sim.tuning.gritSpeed * 0.5);
    expect(fastest).toBeLessThan(sim.tuning.gritSpeed * 1.05);
  }, 120000);

  it("a pirate chasing its prey through grit forgets the safe speed", async () => {
    const sim = homeSim(1, { ...WORLD, pirates: 1, shotDamage: 0, gritDamage: 0 });
    sim.setOre(sim.ship, 5);
    const pirate = sim.fighters[0];
    pin(pirate.ship, 30000, 30000);
    pirate.ship.angle = 0;
    pin(sim.ship, 30700, 30000);
    sim.clouds = [grit(30000, 30000, 30000)];
    await run(sim, 0.5, () => pin(sim.ship, 30700, 30000));
    expect(pirate.task).toBe("attacking");
    // The prey jumps ahead: the pirate goes after it as fast as it likes.
    const prey = { x: pirate.ship.x + 2500, y: pirate.ship.y };
    let fastest = 0;
    await run(sim, 10, () => {
      pin(sim.ship, prey.x, prey.y);
      if (pirate.task === "attacking") fastest = Math.max(fastest, Math.hypot(pirate.ship.vx, pirate.ship.vy));
    });
    expect(fastest).toBeGreaterThan(sim.tuning.gritSpeed * 1.2);
  }, 60000);
});
