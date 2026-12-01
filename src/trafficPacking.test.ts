/**
 * Traffic packs in view (`docs/cargo-bays-plan.md`, step 3): an AI ship that scoops while on
 * screen gets loose blocks as the player does, and stops now and then to pack them. Out of view
 * nothing changes. On a small world the test makes itself: one test drone, no traffic, no rocks.
 */
import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import type { PartId } from "./parts";
import { roundTrip } from "./save";
import { Sim, TICK, type Loose, type Ship } from "./sim";
import { withoutAmmo } from "./testing";
import { DEFAULTS } from "./tuning";

const ORE = "ore" as PartId;

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 1,
  rockCount: 0,
  stationStartParts: 100000,
  stationStorage: 1000000,
  stationUnlocks: false,
};

/** One test drone out in space with an empty bay, and the sim. */
function oneDrone(): { sim: Sim; drone: Ship } {
  const sim = withoutAmmo(homeSim(1, { ...WORLD }));
  const drone = sim.drones[0].ship;
  sim.setOre(drone, 0);
  drone.x = drone.px = sim.station.x + 3000;
  drone.y = drone.py = sim.station.y;
  drone.vx = drone.vy = 0;
  return { sim, drone };
}

/** A piece of ore right on the ship, moving with it. */
function oreOn(sim: Sim, ship: Ship): Loose {
  const ore: Loose = { x: ship.x, y: ship.y, px: ship.x, py: ship.y, vx: ship.vx, vy: ship.vy, kind: 0, item: ORE, wear: 0, count: 1 };
  sim.ores.push(ore);
  return ore;
}

/** One tick with the camera on the ship. */
function watch(sim: Sim, ship: Ship): void {
  sim.setView({ x: ship.x, y: ship.y, reach: 1500 });
  sim.step();
}

/** Ore that lands in the bay one piece at a time, each given time to clear the entry, until this many are loose. */
function scoopLoose(sim: Sim, ship: Ship, count: number): void {
  for (let i = 0; i < count; i++) {
    oreOn(sim, ship);
    watch(sim, ship);
    for (let t = 0; t < 0.4 / TICK && ship.packing === undefined; t++) watch(sim, ship);
  }
}

describe("traffic packs in view", () => {
  it("an AI miner on screen gets what it scoops as a loose block", () => {
    const { sim, drone } = oneDrone();
    const ore = oreOn(sim, drone);
    watch(sim, drone);
    expect(sim.ores).not.toContain(ore);
    expect(drone.loose.map((block) => block.module.part)).toEqual([ORE]);
    expect(drone.hold.filter((item) => item.module.part === ORE)).toEqual([]);
    expect(sim.oreIn(drone)).toBe(1);
  });

  it("stops at packAfter loose blocks, coasts while they snap in one each packEach, then goes back to work", () => {
    const { sim, drone } = oneDrone();
    const { packAfter, packEach } = sim.tuning;
    scoopLoose(sim, drone, packAfter - 1);
    expect(drone.packing).toBeUndefined();
    expect(drone.loose).toHaveLength(packAfter - 1);
    scoopLoose(sim, drone, 1);
    expect(drone.packing).toBeDefined();
    // Coasting: its controls are off, whatever its pilot wanted.
    watch(sim, drone);
    expect(drone.controls).toMatchObject({ thrust: 0, strafe: 0, turn: 0, fire: false });
    // Taking nothing while it packs.
    const waiting = oreOn(sim, drone);
    watch(sim, drone);
    expect(sim.ores).toContain(waiting);
    sim.ores = sim.ores.filter((ore) => ore !== waiting);
    // One block a packEach.
    let ticks = 0;
    let lastCount = drone.loose.length;
    const snaps: number[] = [];
    while (drone.packing !== undefined && ticks < 60 / TICK) {
      watch(sim, drone);
      ticks++;
      if (drone.loose.length !== lastCount) {
        expect(lastCount - drone.loose.length).toBe(1);
        snaps.push(ticks);
        lastCount = drone.loose.length;
      }
    }
    expect(drone.loose).toEqual([]);
    expect(drone.packing).toBeUndefined();
    expect(drone.hold.filter((item) => item.module.part === ORE)).toHaveLength(packAfter);
    expect(snaps.length).toBeGreaterThan(1);
    for (let i = 1; i < snaps.length; i++) expect((snaps[i] - snaps[i - 1]) * TICK).toBeCloseTo(packEach, 1);
    // Back to work: it takes ore again.
    const next = oreOn(sim, drone);
    watch(sim, drone);
    expect(sim.ores).not.toContain(next);
  });

  it("stops to pack when its entry clogs", () => {
    const { sim, drone } = oneDrone();
    sim.tuning.packAfter = 100;
    // Ore after ore, faster than the entry clears, until one can't get in for a while.
    for (let t = 0; t < 20 / TICK && drone.packing === undefined; t++) {
      if (sim.ores.length === 0) oreOn(sim, drone);
      watch(sim, drone);
    }
    expect(drone.packing).toBeDefined();
    expect(drone.loose.length).toBeGreaterThan(0);
    expect(drone.loose.length).toBeLessThan(100);
  });

  it("places its loose blocks at once when it leaves view, and what's placed in view stays placed", () => {
    const { sim, drone } = oneDrone();
    scoopLoose(sim, drone, 2);
    expect(drone.loose).toHaveLength(2);
    const placedBefore = drone.hold.length;
    sim.setView({ x: drone.x + 100000, y: drone.y, reach: 1500 });
    sim.step();
    expect(drone.loose).toEqual([]);
    expect(drone.packing).toBeUndefined();
    expect(drone.hold).toHaveLength(placedBefore + 2);
    expect(sim.oreIn(drone)).toBe(2);
    // Back in view, nothing comes loose.
    watch(sim, drone);
    expect(drone.loose).toEqual([]);
    expect(sim.oreIn(drone)).toBe(2);
  });

  it("out of view, and with no view at all, places what it scoops at once", () => {
    const { sim, drone } = oneDrone();
    oreOn(sim, drone);
    sim.step();
    expect(drone.loose).toEqual([]);
    expect(drone.hold.filter((item) => item.module.part === ORE)).toHaveLength(1);
  });

  it("counts its loose blocks against its room", () => {
    const { sim, drone } = oneDrone();
    const room = sim.cargoSpace(drone);
    scoopLoose(sim, drone, 2);
    expect(sim.cargoSpace(drone)).toBeLessThan(room);
  });

  it("saves its loose blocks and its packing", () => {
    const { sim, drone } = oneDrone();
    scoopLoose(sim, drone, sim.tuning.packAfter);
    expect(drone.packing).toBeDefined();
    const loaded = withoutAmmo(homeSim(2, { ...WORLD }));
    roundTrip(sim, loaded);
    const again = loaded.drones[0].ship;
    expect(again.loose).toHaveLength(drone.loose.length);
    expect(again.packing).toBeCloseTo(drone.packing!, 5);
  });
});
