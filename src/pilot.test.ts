import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { HOME, type Home, homeSim } from "./home";
import { APPROACH, BOUGHT, familiarity, HEADING_BACK, MEETING_WINDOW, OUTBOUND, THANKS, voiceLines, type LineKind } from "./chatter";
import { PARTS, partOf, type PartId } from "./parts";
import { blueprintItemId, moduleIds, recipeFor } from "./items";
import { DEFAULTS } from "./tuning";
import { MAX_HULL, PLAIN_ORE, SHIP_RADIUS, STATION_HALF, Sim, TICK, type Loose } from "./sim";
import { ClickPilot } from "./pilot";
import { partOf as partInfo } from "./parts";
import { frameMountSpot } from "./frameParts";
import { buyNow, gunsFireFreely, PLAIN_PART, withPlainBlock, withSupplier, breathe, breatheNow } from "./testing";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

/**
 * Reaches the flying arithmetic the pilot keeps to itself, for the pure-logic tests. It flies
 * nothing: it's handed the sim to read and asked what a hull of its kind would do.
 */
class Probe extends ClickPilot {
  stopSpeed(sim: Sim, distance: number): number {
    return this.stoppingSpeed(sim, distance);
  }

  stopDistance(sim: Sim, speed: number): number {
    return this.stoppingDistance(sim, speed);
  }

  heading(sim: Sim, target: { x: number; y: number; px: number; py: number }): { x: number; y: number } {
    return this.routeAround(sim, target, null);
  }
}

/** How much ore an empty bay of this part holds, at one ore per cell. */
const bayCells = (id: "smallBay" | "bay" | "largeBay") => partInfo(id).bay!.w * partInfo(id).bay!.h;

/** A full load for a drone or a traffic ship: the small bay its hull comes with. */
const LOAD = bayCells("smallBay");

// Written for wrecks that happen at once, with a bare hull straight away: critical, the pod
// and the choice at the yard have their own tests in fitting.test.ts.
Object.assign(DEFAULTS, { criticalSeconds: 0, askHull: false });

/** What a ship has beyond its hull's own gear, sorted. */
function bought(ship: { parts: Set<import("./parts").PartId> }): string[] {
  return [...ship.parts].filter((id) => !partInfo(id).builtIn).sort();
}

/**
 * These tests run minutes of simulation without ever letting the worker look at its messages, so
 * a reply from the main process sits unread past Vitest's deadline and the run ends with
 * "Timeout calling onTaskUpdate". Each `run` hands the loop a turn as it goes (`breathe` in
 * `testing.ts`); this one clears what a short run leaves between tests.
 */
afterEach(breathe);

// A service's parts here are the plain block's carbon fibre, 20 credits a part (`withPlainBlock`).
let restoreItems = () => {};
beforeAll(() => (restoreItems = withPlainBlock()));
afterAll(() => restoreItems());

/**
 * The time limit for a test that runs minutes of simulation, in milliseconds. It is there to stop a hang,
 * not to judge speed: 420 s takes about 20 s on a quiet PC, and well past 30 on a busy one (Q-160).
 */
const SLOW = 90000;

/** One drone that stays bare unless a test says otherwise. */
const SOLO = {
  ...DEFAULTS,
  // Flat goods quotes (`docs/lanes-prices-plan.md`): these tests read ore and parts at worth.
  quoteEmpty: 1,
  quoteFull: 1,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 1,
  droneParts: 0,
  droneLimit: 1,
  repairCost: 0,
  rebuildCost: 0,
  stationStartParts: 100000,
  stationStorage: 1000000,
  stationReserveParts: Infinity,
  detectSeconds: 0,
  haulers: false,
  stationUnlocks: false,
  // These place pirates and defenders far from the camera by hand: they're flown, not records.
  fighterRecords: false,
};

async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) {
    sim.step();
    each?.();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

function placeInDock(sim: Sim, ship: Sim["ship"]): void {
  ship.x = sim.station.x + DOCK_OFFSET;
  ship.y = sim.station.y;
  ship.px = ship.x;
  ship.py = ship.y;
}

describe("drone", () => {
  it("mines, hauls to the dock, sells, and goes back for more", async () => {
    const sim = homeSim(1, { ...SOLO });
    const { ship } = sim.drones[0];
    let breaks = 0;
    await run(sim, 420, () => {
      breaks += sim.events.filter((event) => event.type === "break").length;
    });
    expect(ship.trips).toBeGreaterThanOrEqual(2);
    // What it earned, less what the dock charged it for ammo (its upkeep).
    expect(ship.credits).toBe(ship.earned - ship.upkeep);
    expect(ship.earned).toBeGreaterThanOrEqual(LOAD * sim.plainOrePrice());
    expect(sim.ship.credits).toBe(0);
    expect(breaks).toBeGreaterThan(0);
  }, SLOW);

  it("only fires what it has", async () => {
    const sim = homeSim(1, { ...SOLO, retro: true });
    const used = new Set<string>();
    await run(sim, 60, () => {
      for (const thruster of sim.drones[0].ship.firing.keys()) used.add(thruster);
    });
    expect([...used].sort()).toEqual(["thrusterMain", "thrusterRotateLeft", "thrusterRotateRight"]);
  }, SLOW);

  it("restarts in the dock without its cargo when wrecked, and that isn't a trip", async () => {
    const sim = homeSim(1, { ...SOLO, safeImpactSpeed: 0, damagePerSpeed: 100 });
    const { ship } = sim.drones[0];
    // Its owner pays the rebuild: the hull's worth.
    sim.accountOf(ship).credits = sim.hullPrice(ship.model);
    sim.setOre(ship, 5);
    ship.vx = 400;
    sim.rocks.push(sim.makeRock(2, ship.x + 80, ship.y, 0, 0));
    let dockedWhenRebuilt = false;
    await run(sim, 1, () => {
      if (ship.wrecks === 1 && ship.hull === MAX_HULL && sim.oreIn(ship) === 0) {
        dockedWhenRebuilt ||= sim.isDocked(ship);
      }
    });
    expect(ship.wrecks).toBe(1);
    expect(ship.trips).toBe(0);
    expect(dockedWhenRebuilt).toBe(true);
    expect(sim.ship.wrecks).toBe(0);
  });

  it("shoots up the rock in the way of a piece of ore, instead of flying through it", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, rockInflow: 0 });
    const pilot = sim.drones[0];
    const { ship } = pilot;
    // Out in the field, clear of the station's pad, with no rock of the world's to pick from.
    ship.x = ship.px = 1000;
    ship.y = ship.py = -1500;
    ship.vx = ship.vy = 0;
    sim.rocks.length = 0;
    sim.ores.length = 0;
    // Long enough for it to look around again: it retargets twice a second.
    await run(sim, 0.7);
    const rock = sim.makeRock(2, ship.x + 200, ship.y, 0, 0);
    sim.rocks.push(rock);
    const piece: Loose = { x: ship.x + 400, y: ship.y, px: ship.x + 400, py: ship.y, vx: 0, vy: 0, kind: 0, item: PLAIN_ORE, wear: 0, count: 1 };
    sim.ores.push(piece);
    await run(sim, 0.7);
    // The ore it wants is behind the rock it's firing at: that rock goes first.
    expect(pilot.task).not.toBe("gathering");
    // Out from behind it, the same piece is worth the trip.
    piece.x = piece.px = ship.x - 300;
    piece.y = piece.py = ship.y;
    await run(sim, 0.7);
    expect(pilot.task).toBe("gathering");
  }, SLOW);

  it("delivers what it has when the field runs out, then waits", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0 });
    const { ship } = sim.drones[0];
    sim.setOre(ship, 3);
    await run(sim, 180);
    expect(ship.credits).toBe(3 * sim.plainOrePrice());
    expect(sim.drones[0].task).toBe("idle");
  }, SLOW);

  it("leaves the player's cargo and wrecks alone", async () => {
    const sim = homeSim(1, { ...SOLO });
    sim.setOre(sim.ship, 2);
    await run(sim, 30);
    expect(sim.oreIn(sim.ship)).toBeGreaterThanOrEqual(2);
    expect(sim.ship.wrecks).toBe(0);
  }, SLOW);

  it("buys parts with its own earnings when it's empty in the dock, in order", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, droneParts: 5 });
    const { ship } = sim.drones[0];
    placeInDock(sim, ship);
    ship.credits = 320;
    await run(sim, 0.1);
    expect(bought(ship)).toEqual(["reverse", "spinStabilizer"]);
    expect(ship.credits).toBe(20);
    expect(bought(sim.ship)).toEqual([]);
  });

  it("stops buying at the limit", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, droneParts: 1 });
    const { ship } = sim.drones[0];
    placeInDock(sim, ship);
    ship.credits = 1000;
    await run(sim, 0.1);
    expect(bought(ship)).toEqual(["spinStabilizer"]);
  });

  it("sells a new drone only in the dock, for the price, and up to the limit", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, testDrones: 0, droneLimit: 1 });
    sim.ship.credits = DEFAULTS.dronePrice;
    expect(sim.buyDrone(sim.ship)).toBeNull();
    placeInDock(sim, sim.ship);
    sim.ship.credits = DEFAULTS.dronePrice - 1;
    expect(sim.buyDrone(sim.ship)).toBeNull();
    sim.ship.credits = DEFAULTS.dronePrice * 2;
    const drone = sim.buyDrone(sim.ship);
    expect(drone).not.toBeNull();
    expect(sim.drones).toHaveLength(1);
    expect(sim.ship.credits).toBe(DEFAULTS.dronePrice);
    expect(sim.isDocked(drone!.ship)).toBe(true);
    expect(drone!.ship.credits).toBe(0);
    expect(bought(drone!.ship)).toEqual([]);
    expect(sim.buyDrone(sim.ship)).toBeNull();
  });

  it("buys a drone only after everything on its parts list", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, droneParts: 1, droneLimit: 5 });
    const { ship } = sim.drones[0];
    placeInDock(sim, ship);
    ship.credits = DEFAULTS.dronePrice;
    sim.drones[0].update(sim);
    expect(ship.parts.has("spinStabilizer")).toBe(true);
    expect(sim.drones).toHaveLength(1);
    ship.credits = DEFAULTS.dronePrice;
    sim.drones[0].update(sim);
    expect(sim.drones).toHaveLength(2);
    expect(ship.credits).toBe(0);
  });

  it("flies a bought drone through the same loop", async () => {
    const sim = homeSim(1, { ...SOLO, testDrones: 0, droneLimit: 1 });
    placeInDock(sim, sim.ship);
    sim.ship.credits = DEFAULTS.dronePrice;
    const drone = sim.buyDrone(sim.ship)!;
    await run(sim, 420);
    expect(drone.ship.trips).toBeGreaterThanOrEqual(1);
  }, SLOW);

  it("stays at the drone limit on its own earnings", async () => {
    const sim = homeSim(1, { ...SOLO, testDrones: 1, droneLimit: 2, dronePrice: 50 });
    await run(sim, 420);
    expect(sim.drones).toHaveLength(2);
  }, SLOW);

  it("repairs before buying anything", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0, droneParts: 5, repairCost: 2 });
    const { ship } = sim.drones[0];
    placeInDock(sim, ship);
    ship.hull = 50;
    ship.credits = 150;
    await run(sim, 0.5);
    expect(sim.drones[0].task).toBe("repairing");
    expect(bought(ship)).toEqual([]);
    await run(sim, 2);
    expect(ship.hull).toBe(MAX_HULL);
    expect(ship.credits).toBe(50);
    expect(ship.upkeep).toBe(100);
    expect(bought(ship)).toEqual([]);
  });

  it("heads home early on a low hull when it can pay", async () => {
    const sim = homeSim(1, { ...SOLO, repairCost: 2 });
    const { ship } = sim.drones[0];
    ship.hull = 20;
    sim.setOre(ship, 1);
    sim.step();
    expect(sim.drones[0].task).toBe("to station");
  });

  it("goes in for repairs on a low hull even with no money: they come on credit", async () => {
    // `docs/starter-system-plan.md`, step 8: repairs are a dock's service, into debt if need be.
    const sim = homeSim(1, { ...SOLO, repairCost: 2 });
    const { ship } = sim.drones[0];
    ship.hull = 20;
    sim.step();
    expect(sim.drones[0].task).toBe("to station");
  });

  it("works off a rebuild's debt instead of stopping", async () => {
    const sim = homeSim(1, { ...SOLO, repairCost: 2, rebuildCost: 300 });
    const { ship } = sim.drones[0];
    ship.credits = -100;
    await run(sim, 420);
    expect(ship.trips).toBeGreaterThanOrEqual(2);
    expect(ship.credits).toBeGreaterThan(-100);
  }, SLOW);

  describe("a drone the player bought", () => {
    it("buys upgrades from the player's money, leaving the player a buffer", async () => {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, rockCount: 0, droneBuffer: 500, dronePrice: 500 });
      placeInDock(sim, sim.ship);
      sim.ship.credits = 500;
      const drone = sim.buyDrone(sim.ship)!;
      placeInDock(sim, drone.ship);
      sim.ship.credits = 500 + sim.partPrice("reverse") - 1;
      await run(sim, 1, () => placeInDock(sim, drone.ship));
      expect(bought(drone.ship)).toEqual([]);
      sim.ship.credits = 500 + sim.partPrice("reverse");
      await run(sim, 1, () => placeInDock(sim, drone.ship));
      expect(drone.ship.parts.has("reverse")).toBe(true);
      expect(sim.ship.credits).toBe(500);
      expect(drone.ship.credits).toBe(0);
    });

    function owned(extra: Partial<typeof SOLO & Home> = {}): Sim {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, droneLimit: 5, dronePrice: 500, ...extra });
      placeInDock(sim, sim.ship);
      sim.ship.credits = 500;
      expect(sim.buyDrone(sim.ship)).not.toBeNull();
      return sim;
    }

    it("earns for the player", async () => {
      const sim = owned();
      const { ship } = sim.drones[0];
      expect(ship.owner).toBe(sim.ship);
      expect(sim.ship.credits).toBe(0);
      await run(sim, 420);
      expect(ship.trips).toBeGreaterThanOrEqual(1);
      expect(ship.credits).toBe(0);
      expect(ship.earned).toBeGreaterThan(0);
      // The player paid its ammo out of what it earned (its upkeep).
      expect(sim.ship.credits).toBe(ship.earned - ship.upkeep);
    }, SLOW);

    it("is repaired from the player's account", async () => {
      const sim = owned({ repairCost: 2 });
      const { ship } = sim.drones[0];
      sim.ship.credits = 100;
      ship.hull = 90;
      await run(sim, 1);
      expect(ship.hull).toBe(MAX_HULL);
      expect(sim.ship.credits).toBe(80);
      expect(ship.upkeep).toBe(20);
    });

    it("never buys drones, and never takes the player below the buffer", async () => {
      const sim = owned({ droneParts: 5, droneBuffer: 500 });
      sim.ship.credits = 5000;
      await run(sim, 2);
      expect(sim.drones.length).toBe(1);
      expect(sim.ship.credits).toBeGreaterThanOrEqual(500);
    });

    it("leaves other drones keeping their own money", async () => {
      const sim = homeSim(1, { ...SOLO, droneLimit: 5, dronePrice: 500 });
      const rival = sim.drones[0].ship;
      placeInDock(sim, rival);
      rival.credits = 500;
      const bought = sim.buyDrone(rival)!;
      expect(rival.owner).toBeNull();
      expect(bought.ship.owner).toBeNull();
    });
  });

  describe("traffic", () => {
    it("starts as one of each ship, apart from drones", async () => {
      const sim = homeSim(1, { ...DEFAULTS, pirates: 0, defenders: 0 });
      expect(sim.drones.length).toBe(0);
      expect(sim.traffic.map((pilot) => pilot.ship.model)).toEqual(["racer", "floater"]);
      expect(sim.traffic[1].ship.parts.has("gun2")).toBe(true);
    });

    it("cruises as fast as its own thrust can stop it within the cruise room, whatever its hull is called", () => {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, trafficRacers: 1, trafficFloaters: 1, rockCount: 0, cruiseRoom: 200 });
      for (const { ship } of sim.traffic) {
        const cruise = sim.cruiseSpeed(ship);
        // Its stopping distance at cruise, under its own thrust, is the room.
        expect((cruise * cruise) / (2 * sim.tuning.thrust * sim.shipResponse(ship))).toBeCloseTo(200);
      }
      const [racer, floater] = sim.traffic.map((pilot) => pilot.ship);
      // The weaker drive cruises slower: by its thrust, not a speed written for its name.
      expect(sim.cruiseSpeed(floater)).toBeLessThan(sim.cruiseSpeed(racer));
      // A rock in tow weighs on the thrust, so on the cruise too.
      const alone = sim.cruiseSpeed(racer);
      racer.tow = sim.makeRock(2, racer.x + 100, racer.y, 0, 0);
      expect(sim.cruiseSpeed(racer)).toBeLessThan(alone);
    });

    it("buys the upgrades it can use, never drones, and keeps a buffer", async () => {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, trafficRacers: 1, rockCount: 0, trafficBuffer: 400 });
      const { ship } = sim.traffic[0];
      placeInDock(sim, ship);
      ship.credits = sim.partPrice("reverse") + 399;
      await run(sim, 1, () => placeInDock(sim, ship));
      expect(bought(ship)).toEqual([]);
      ship.credits = 100000;
      await run(sim, 2, () => placeInDock(sim, ship));
      expect(bought(ship)).toEqual(["bay", "reverse", "spinStabilizer", "strafe"]);
      expect(sim.traffic.length).toBe(1);
      expect(sim.drones.length).toBe(0);
    });

    it("new-ship traffic buys a tractor and a turret first", async () => {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, trafficFloaters: 1, rockCount: 0 });
      const { ship } = sim.traffic[0];
      placeInDock(sim, ship);
      ship.credits = sim.partPrice("tractor") + sim.partPrice("turret") + 400;
      await run(sim, 2, () => placeInDock(sim, ship));
      expect(ship.parts.has("tractor")).toBe(true);
      expect(ship.parts.has("turret")).toBe(true);
      expect(ship.parts.has("reverse")).toBe(false);
    });

    it("traffic with a turret mines with it, aiming without turning", async () => {
      const sim = homeSim(1, {
        ...SOLO,
        testDrones: 0,
        trafficFloaters: 1,
        rockCount: 60,
        fieldRadius: 1200,
        trafficBuffer: 1e9,
      });
      const pilot = sim.traffic[0];
      sim.devSet(pilot.ship, "turret", true);
      let turned = 0;
      await run(sim, 240, () => {
        if (pilot.task === "shooting") for (const angle of Object.values(pilot.ship.turretAngles)) turned = Math.max(turned, Math.abs(angle ?? 0));
      });
      expect(pilot.ship.trips + sim.oreIn(pilot.ship)).toBeGreaterThan(0);
      expect(turned).toBeGreaterThan(0.3);
    }, SLOW);

    it("traffic with only a laser in its turret fills its hold", async () => {
      const sim = homeSim(1, {
        ...SOLO,
        testDrones: 0,
        trafficFloaters: 1,
        rockCount: 60,
        fieldRadius: 1200,
        trafficBuffer: 1e9,
      });
      const { ship } = sim.traffic[0];
      sim.devSet(ship, "turret", true);
      for (const [mount, module] of Object.entries(ship.fit)) if (module && partOf(module.part).kind === "gun") delete ship.fit[mount];
      sim.devSet(ship, "laser", true);
      const guns = Object.values(ship.fit).filter((module) => module && partOf(module.part).kind === "gun");
      expect(guns.map((module) => module!.part)).toEqual(["laser"]);
      let most = 0;
      await run(sim, 420, () => {
        most = Math.max(most, sim.oreIn(ship));
      });
      expect(ship.trips > 0 || most >= LOAD).toBe(true);
    }, 90000);

    it("doesn't count against the player's drone limit", async () => {
      const sim = homeSim(1, { ...SOLO, testDrones: 0, trafficRacers: 2, droneLimit: 1, rockCount: 0 });
      placeInDock(sim, sim.ship);
      sim.ship.credits = 1000;
      expect(sim.buyDrone(sim.ship)).not.toBeNull();
    });

    it.each(["racer", "floater"])("a %s completes the mining loop", async (model) => {
      const sim = homeSim(1, {
        ...SOLO,
        testDrones: 0,
        trafficRacers: model === "racer" ? 1 : 0,
        trafficFloaters: model === "floater" ? 1 : 0,
        rockCount: 60,
        fieldRadius: 1200,
      });
      const { ship } = sim.traffic[0];
      await run(sim, 600);
      expect(ship.trips).toBeGreaterThanOrEqual(1);
      expect(ship.credits).toBeGreaterThan(0);
    }, SLOW);
  });

  it("goes back to a rock it gave up on when nothing else is left", async () => {
    const sim = homeSim(1, { ...SOLO, rockCount: 0 });
    const drone = sim.drones[0];
    const rock = sim.makeRock(1, drone.ship.x + 400, drone.ship.y, 0, 0);
    sim.rocks.push(rock);
    (drone as unknown as { ignored: WeakSet<object> }).ignored.add(rock);
    await run(sim, 30);
    expect(sim.rocks.includes(rock)).toBe(false);
  }, SLOW);

  it.each([
    ["spin stabilizer", ["spinStabilizer"]],
    ["reverse", ["reverse"]],
    ["strafe", ["strafe"]],
    ["reverse and strafe", ["reverse", "strafe"]],
    ["everything", PARTS.filter((part) => !part.bay).map((part) => part.id)],
  ] as const)("still completes trips with %s", async (_name, parts) => {
    const sim = homeSim(1, { ...SOLO });
    const { ship } = sim.drones[0];
    for (const part of parts) sim.devSet(ship, part, true);
    await run(sim, 420);
    expect(ship.trips).toBeGreaterThanOrEqual(1);
    expect(ship.wrecks).toBe(0);
  }, SLOW);

  it("uses reverse when it has it, and strafe when it has it", async () => {
    const sim = homeSim(1, { ...SOLO });
    const { ship } = sim.drones[0];
    sim.devSet(ship, "reverse", true);
    sim.devSet(ship, "strafe", true);
    const used = new Set<string>();
    await run(sim, 120, () => {
      for (const thruster of ship.firing.keys()) used.add(thruster);
    });
    expect(used.has("thrusterReverse")).toBe(true);
    expect(used.has("thrusterStrafeLeft") || used.has("thrusterStrafeRight")).toBe(true);
  }, SLOW);
});

describe("pirate and defender", () => {
  function arena(extra: Partial<typeof SOLO & Home> = {}): Sim {
    const sim = homeSim(1, {
      ...SOLO,
      testDrones: 0,
      rockCount: 0,
      rockInflow: 0,
      floaterStart: false,
      fieldOrbitRadius: 0,
      fieldRotationPeriod: 0,
      stationRotationPeriod: 0,
      orbitPeriod: 0,
      pirateOrbitPeriod: 0,
      ...extra,
    });
    return sim;
  }

  /** Keeps a ship still at a spot, with nothing else going on. */
  function pin(ship: Sim["ship"], x: number, y: number): void {
    ship.x = x;
    ship.y = y;
    ship.px = x;
    ship.py = y;
    ship.vx = 0;
    ship.vy = 0;
  }

  it("the pirate starts away from the field, opposite the station, and the defender in the dock", async () => {
    const sim = homeSim(1, { ...SOLO, testDrones: 0, pirates: 1, defenders: 1 });
    const pirate = sim.fighters[0].ship;
    const defender = sim.fighters[1].ship;
    const toPirate = Math.atan2(pirate.y - sim.field.y, pirate.x - sim.field.x);
    const toStation = Math.atan2(sim.station.y - sim.field.y, sim.station.x - sim.field.x);
    const apart = Math.abs(Math.atan2(Math.sin(toPirate - toStation), Math.cos(toPirate - toStation)));
    expect(apart).toBeCloseTo(Math.PI, 3);
    expect(Math.hypot(pirate.x - sim.field.x, pirate.y - sim.field.y)).toBeGreaterThan(
      HOME.fieldRadius,
    );
    expect(sim.isDocked(defender)).toBe(true);
    for (const { ship } of sim.fighters) {
      expect(ship.parts.has("reverse")).toBe(true);
      expect(ship.parts.has("strafe")).toBe(true);
    }
  });

  it("sees only inside its cone and range", async () => {
    const sim = arena({ pirates: 1, defenders: 0 });
    const pilot = sim.fighters[0];
    const { x, y } = pilot.ship;
    pilot.ship.angle = 0;
    const at = (dx: number, dy: number) => {
      pin(sim.ship, x + dx, y + dy);
      return pilot.sees(sim, sim.ship);
    };
    expect(at(800, 0)).toBe(true);
    expect(at(800, 800 * Math.tan((20 * Math.PI) / 180))).toBe(true);
    expect(at(800, 800 * Math.tan((25 * Math.PI) / 180))).toBe(false);
    expect(at(-800, 0)).toBe(false);
    expect(at(DEFAULTS.visionRange + 50, 0)).toBe(false);
  });

  it("a pirate chases and kills what it sees, and the wreck is charged", async () => {
    const sim = arena({ pirates: 1, defenders: 0, rebuildCost: 300 });
    // Pirates go for cargo, so the ship it should go after carries some.
    sim.setOre(sim.ship, 5);
    const pilot = sim.fighters[0];
    const { ship } = pilot;
    ship.angle = 0;
    pin(sim.ship, ship.x + 900, ship.y);
    let tasks = new Set<string>();
    for (let i = 0; i < Math.round(30 / TICK) && sim.ship.wrecks === 0; i++) {
      sim.step();
      tasks.add(pilot.task);
    }
    expect(tasks.has("attacking")).toBe(true);
    expect(sim.ship.wrecks).toBe(1);
    expect(sim.ship.credits).toBe(-sim.hullPrice(sim.ship.model));
  }, SLOW);

  it("a pirate goes to the last place it saw a ship, then back to patrolling", async () => {
    const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0 });
    // Pirates go for cargo, so the ship it should go after carries some.
    sim.setOre(sim.ship, 5);
    const pilot = sim.fighters[0];
    const { ship } = pilot;
    ship.angle = 0;
    const seenX = ship.x + 700;
    const seenY = ship.y;
    pin(sim.ship, seenX, seenY);
    await run(sim, 0.5);
    expect(pilot.task).toBe("attacking");
    // Gone, somewhere behind it and out of range.
    pin(sim.ship, ship.x - 5000, ship.y);
    sim.step();
    expect(pilot.task).toBe("searching");
    let closest = Infinity;
    for (let i = 0; i < Math.round(30 / TICK) && pilot.task === "searching"; i++) {
      pin(sim.ship, ship.x - 5000, ship.y);
      sim.step();
      closest = Math.min(closest, Math.hypot(ship.x - seenX, ship.y - seenY));
    }
    expect(closest).toBeLessThan(150);
    expect(pilot.task).toBe("patrolling");
  }, SLOW);

  /** The nose the fighter's gun claims, or null when the drive owns it. */
  function gunNose(pilot: object, sim: Sim): number | null {
    return (pilot as { flightNose(sim: Sim, heading: { x: number; y: number }): number | null }).flightNose(sim, { x: 1, y: 0 });
  }

  it("the gun owns the nose only inside its reach; farther out the drive flies", async () => {
    const sim = arena({ pirates: 1, defenders: 0 });
    // Pirates go for cargo, so this is one worth going after.
    sim.setOre(sim.ship, 5);
    const pilot = sim.fighters[0];
    const { ship } = pilot;
    ship.angle = 0;
    const reach = DEFAULTS.shotSpeed * DEFAULTS.shotLife * 0.9;
    // In view, beyond the gun's reach: the nose is the drive's, for the approach.
    pin(sim.ship, ship.x + reach + 200, ship.y);
    await run(sim, 1);
    expect(pilot.task).toBe("attacking");
    expect(gunNose(pilot, sim)).toBeNull();
    // Inside its reach the gun has it, on its lead, and it fires.
    let fired = false;
    for (let i = 0; i < Math.round(2 / TICK); i++) {
      pin(sim.ship, ship.x + reach * 0.7, ship.y);
      sim.step();
      expect(gunNose(pilot, sim)).toBeCloseTo(0, 2);
      fired = fired || ship.controls.fire;
    }
    expect(fired).toBe(true);
  }, SLOW);

  it("a pirate leaves a docked ship alone, and shots can't hurt it there", async () => {
    const sim = arena({ pirates: 1, defenders: 0 });
    const pilot = sim.fighters[0];
    placeInDock(sim, sim.ship);
    const dock = sim.dockPoint(false, sim.station);
    pin(pilot.ship, dock.x - 900, dock.y + 900);
    pilot.ship.angle = Math.atan2(-900, 900);
    sim.step();
    expect(pilot.task).not.toBe("attacking");
    const before = sim.ship.hull;
    sim.shots.push({
      x: sim.ship.x - 40,
      y: sim.ship.y,
      px: sim.ship.x - 40,
      py: sim.ship.y,
      vx: 800,
      vy: 0,
      life: 1,
      precise: false,
      from: pilot.ship,
    });
    await run(sim, 0.2);
    expect(sim.ship.hull).toBe(before);
  });

  it("a defender ignores everyone but pirates", async () => {
    const sim = arena({ pirates: 0, defenders: 1 });
    const pilot = sim.fighters[0];
    pilot.ship.angle = 0;
    pin(pilot.ship, 0, 0);
    pin(sim.ship, 500, 0);
    await run(sim, 2);
    expect(pilot.task).not.toBe("attacking");
    expect(sim.ship.damageTaken).toBe(0);
  }, SLOW);

  it("a defender attacks a pirate it sees", async () => {
    const sim = arena({ pirates: 1, defenders: 1 });
    const pirate = sim.fighters[0];
    const defender = sim.fighters[1];
    pin(defender.ship, 0, 0);
    defender.ship.angle = 0;
    pin(pirate.ship, 800, 0);
    pirate.ship.angle = 0;
    sim.step();
    expect(defender.task).toBe("attacking");
  });

  it("a defender with no target goes to a ship under fire", async () => {
    const sim = arena({ pirates: 0, defenders: 1 });
    const defender = sim.fighters[0];
    pin(defender.ship, 0, 0);
    defender.ship.angle = Math.PI;
    pin(sim.ship, 1500, 0);
    sim.distress = { ship: sim.ship, age: 0 };
    await run(sim, 0.1);
    expect(defender.task).toBe("responding");
    const start = Math.hypot(sim.ship.x - defender.ship.x, sim.ship.y - defender.ship.y);
    for (let i = 0; i < Math.round(8 / TICK); i++) {
      pin(sim.ship, 1500, 0);
      sim.step();
    }
    expect(Math.hypot(sim.ship.x - defender.ship.x, sim.ship.y - defender.ship.y)).toBeLessThan(start - 200);
  }, SLOW);

  it("a pirate killed comes back at its start", async () => {
    // The base has the money for a rebuild, all of it kept back from spending on gear.
    const sim = arena({ pirates: 1, defenders: 0, pirateReserve: 100000 });
    const { ship } = sim.fighters[0];
    sim.pirateCredits = 100000;
    const startX = ship.x;
    const startY = ship.y;
    pin(ship, 0, 0);
    ship.hull = 1;
    sim.shots.push({
      x: -30,
      y: 0,
      px: -30,
      py: 0,
      vx: 800,
      vy: 0,
      life: 1,
      precise: false,
      from: sim.ship,
    });
    await run(sim, 0.2);
    expect(ship.wrecks).toBe(1);
    expect(ship.hull).toBe(MAX_HULL);
    expect(Math.hypot(ship.x - startX, ship.y - startY)).toBeLessThan(100);
  });

  it("a rebuilt pirate forgets what it was doing", async () => {
    const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0 });
    // Pirates go for cargo, so the ship it should go after carries some.
    sim.setOre(sim.ship, 5);
    const pilot = sim.fighters[0];
    pilot.ship.angle = 0;
    pin(sim.ship, pilot.ship.x + 700, pilot.ship.y);
    sim.step();
    expect(pilot.task).toBe("attacking");
    pin(sim.ship, pilot.ship.x - 5000, pilot.ship.y);
    pilot.ship.wrecks++;
    sim.step();
    expect(pilot.task).toBe("patrolling");
  });

  describe("sight lines and fleeing", () => {
    function addRock(sim: Sim, x: number, y: number, radius: number): void {
      sim.rocks.push({
        x,
        y,
        px: x,
        py: y,
        vx: 0,
        vy: 0,
        arriving: false,
        tier: 0,
        radius,
        hp: 1000,
        angle: 0,
        prevAngle: 0,
        spin: 0,
        shape: [1],
      });
    }

    it("a rock hides a ship from a pirate, unless the switch is off", async () => {
      const sim = arena({ pirates: 1, defenders: 0 });
      const pilot = sim.fighters[0];
      const { x, y } = pilot.ship;
      pilot.ship.angle = 0;
      pin(sim.ship, x + 900, y);
      expect(pilot.sees(sim, sim.ship)).toBe(true);
      addRock(sim, x + 450, y, 60);
      expect(pilot.sees(sim, sim.ship)).toBe(false);
      pin(sim.ship, x + 900, y + 300);
      expect(pilot.sees(sim, sim.ship)).toBe(true);
      pin(sim.ship, x + 900, y);
      sim.tuning.sightLines = false;
      expect(pilot.sees(sim, sim.ship)).toBe(true);
    });

    it("the player's line of sight follows the same rules as a ship's", async () => {
      const sim = arena({ pirates: 1, defenders: 0 });
      const { ship } = sim.fighters[0];
      pin(sim.ship, ship.x + 900, ship.y);
      expect(sim.playerSees(ship)).toBe(true);
      addRock(sim, ship.x + 450, ship.y, 60);
      expect(sim.playerSees(ship)).toBe(false);
      sim.rocks.length = 0;
      pin(sim.ship, ship.x + DEFAULTS.visionRange + 50, ship.y);
      expect(sim.playerSees(ship)).toBe(false);
    });

    it("a pirate has to keep a ship in its cone for a moment to spot it", async () => {
      const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0, detectSeconds: 1 });
      // Pirates go for cargo, so the ship it should go after carries some.
      sim.setOre(sim.ship, 5);
      const pilot = sim.fighters[0];
      const hold = () => {
        pilot.ship.angle = 0;
        pilot.ship.spin = 0;
        pin(pilot.ship, 0, 0);
        pin(sim.ship, 900, 0);
      };
      await run(sim, 0.5, hold);
      expect(pilot.task).not.toBe("attacking");
      expect(pilot.spotted(sim, sim.ship)).toBeGreaterThan(0.4);
      expect(pilot.spotted(sim, sim.ship)).toBeLessThan(0.6);
      await run(sim, 0.6, hold);
      expect(pilot.task).toBe("attacking");
      expect(pilot.spotted(sim, sim.ship)).toBe(1);
    });

    it("spotting fades again if the ship gets out of the cone in time", async () => {
      const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0, detectSeconds: 1 });
      const pilot = sim.fighters[0];
      const hold = (dx: number) => () => {
        pilot.ship.angle = 0;
        pilot.ship.spin = 0;
        pin(pilot.ship, 0, 0);
        pin(sim.ship, dx, 0);
      };
      await run(sim, 0.5, hold(900));
      await run(sim, 0.25, hold(-900));
      expect(pilot.spotted(sim, sim.ship)).toBeLessThan(0.4);
      expect(pilot.task).not.toBe("attacking");
    });

    it("a pirate stops attacking a ship that goes behind a rock, and goes to look for it", async () => {
      const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0 });
      // Pirates go for cargo, so the ship it should go after carries some.
      sim.setOre(sim.ship, 5);
      const pilot = sim.fighters[0];
      const { x, y } = pilot.ship;
      pilot.ship.angle = 0;
      pin(sim.ship, x + 900, y);
      await run(sim, 0.1);
      expect(pilot.task).toBe("attacking");
      addRock(sim, x + 500, y, 150);
      await run(sim, 0.1);
      expect(pilot.task).toBe("searching");
    });

    /** Traffic beside the station, with a pirate behind its tail and in range. */
    function chased(extra: Partial<typeof SOLO & Home> = {}) {
      const sim = arena({ pirates: 1, trafficRacers: 1, shotDamage: 0, ...extra });
      const pirate = sim.fighters[0].ship;
      const pilot = sim.traffic[0] ?? sim.drones[0];
      const startX = sim.station.x + 700;
      const startY = sim.station.y;
      pin(pilot.ship, startX, startY);
      pilot.ship.angle = 0;
      // A pirate is only a danger to a ship with cargo.
      sim.setOre(pilot.ship, 5);
      pin(pirate, startX - 800, startY - 800);
      return { sim, pilot, pirate, startX, startY };
    }

    it("traffic runs for the station on seeing a pirate behind it, waits, and goes back out", async () => {
      const { sim, pilot, pirate } = chased();
      await run(sim, 0.1);
      expect(pilot.task).toBe("fleeing");
      const tasks = new Set<string>();
      // Out of view from here on, and it keeps running anyway.
      await run(sim, 90, () => {
        pin(pirate, sim.station.x + 20000, sim.station.y);
        tasks.add(pilot.task);
        if (pilot.task === "sheltering") expect(sim.isDocked(pilot.ship)).toBe(true);
      });
      expect(tasks.has("sheltering")).toBe(true);
      expect(pilot.task).not.toBe("fleeing");
      expect(pilot.task).not.toBe("sheltering");
    }, SLOW);

    it("traffic stays in the dock while a pirate is in view", async () => {
      const { sim, pilot, pirate } = chased();
      placeInDock(sim, pilot.ship);
      // Marked, so unloading its cargo in the dock doesn't make it safe.
      pilot.ship.marked = true;
      await run(sim, 40, () => pin(pirate, sim.station.x + 1000, sim.station.y));
      expect(pilot.task).toBe("sheltering");
      expect(sim.isDocked(pilot.ship)).toBe(true);
    }, SLOW);

    it("traffic doesn't run from a pirate behind a rock", async () => {
      const { sim, pilot, startX, startY } = chased();
      addRock(sim, startX - 400, startY - 400, 150);
      await run(sim, 0.1);
      expect(pilot.task).not.toBe("fleeing");
    });

    it("traffic doesn't run with the switch off", async () => {
      const { sim, pilot } = chased({ trafficFlees: false });
      await run(sim, 0.1);
      expect(pilot.task).not.toBe("fleeing");
    });

    it("the player's drones don't run", async () => {
      const { sim, pilot } = chased({ trafficRacers: 0, testDrones: 1 });
      expect(sim.drones).toContain(pilot);
      await run(sim, 0.1);
      expect(pilot.task).not.toBe("fleeing");
    });
  });

  // `docs/wanted-plan.md`, steps 1–3: defenders hold on, wanted traffic fears the law not itself,
  // and traffic holds fire with a ship in its line. The tests came first, and failed as written.
  describe("wanted: holding on, and holding fire", () => {
    /** A rock that doesn't break, so a gun keeps working it. */
    function solidRock(sim: Sim, x: number, y: number, radius: number): void {
      sim.rocks.push({
        x,
        y,
        px: x,
        py: y,
        vx: 0,
        vy: 0,
        arriving: false,
        tier: 1,
        radius,
        hp: 100000,
        angle: 0,
        prevAngle: 0,
        spin: 0,
        shape: [1],
      });
    }

    it("a defender keeps a wanted hauler that crosses its nose", async () => {
      const sim = arena({ defenders: 1, trafficRacers: 1, shotDamage: 0 });
      const defender = sim.fighters[0];
      const { ship } = defender;
      ship.angle = 0;
      pin(ship, -6000, 0);
      const hauler = sim.traffic[0].ship;
      hauler.wanted = true;
      // 400 ahead of its nose, running across it at a hauler's cruise speed: the nose has to
      // turn hard to keep up, and the target leaves the 45° cone doing it.
      const cruise = sim.cruiseSpeed(hauler);
      const place = (t: number) => pin(hauler, ship.x + 400, ship.y - cruise * t);
      let t = 0;
      let held = 0;
      place(0);
      await run(sim, 15, () => {
        // Well inside its vision with nothing in the way, it must not let go. (With damage on,
        // the hauler would be killed long before; these tests take no hull off.)
        const distance = Math.hypot(hauler.x - ship.x, hauler.y - ship.y);
        if (distance < DEFAULTS.visionRange - 100 && sim.clearSight(ship.x, ship.y, hauler.x, hauler.y)) {
          held++;
          expect(defender.task).toBe("attacking");
        }
        t += TICK;
        place(t);
      });
      // Long enough to see it through the turn across its nose, not just the first look.
      expect(held).toBeGreaterThan(Math.round(3 / TICK));
    }, SLOW);

    it("two wanted haulers in view of each other don't run from each other", async () => {
      const sim = arena({ trafficRacers: 2, shotDamage: 0 });
      const [a, b] = sim.traffic;
      a.ship.wanted = true;
      b.ship.wanted = true;
      const hold = () => {
        pin(a.ship, -6000, 0);
        pin(b.ship, -5400, 0);
      };
      hold();
      await run(sim, 2, hold);
      expect(a.task).not.toBe("fleeing");
      expect(b.task).not.toBe("fleeing");
    }, SLOW);

    it("a hauler holds fire with a ship in its line, and fires again with the switch off", async () => {      /** Twenty seconds of one hauler working a rock with another between it and the rock. */
      async function hits(holdFireForShips: boolean): Promise<number> {
        const restore = gunsFireFreely();
        try {
          const sim = arena({ trafficRacers: 2, shotDamage: 0, holdFireForShips });
          const [shooter, between] = sim.traffic;
          const { x, y } = sim.field;
          solidRock(sim, x, y, 34);
          // The shooter 300 from the rock's edge, the other ship on its line, 120 in front.
          const hold = () => {
            pin(shooter.ship, x + 34 + 300, y);
            pin(between.ship, x + 34 + 300 - 120, y);
          };
          hold();
          let hits = 0;
          await run(sim, 20, () => {
            hold();
            hits += sim.events.filter((event) => event.type === "impact").length;
          });
          return hits;
        } finally {
          restore();
        }
      }
      expect(await hits(true)).toBe(0);
      expect(await hits(false)).toBeGreaterThan(0);
    }, 120000);

    it("a wanted ship that can pay its fine flees the law, and one that can't doesn't", () => {
      const sim = arena({ trafficRacers: 1, defenders: 1 });
      const { ship } = sim.traffic[0];
      const defender = sim.fighters[0].ship;
      const fine = sim.tuning.wantedFine;
      ship.wanted = true;
      ship.credits = fine - 1;
      // Nowhere would take it, so the law is no reason to run.
      expect(sim.threatens(defender, ship)).toBe(false);
      ship.credits = fine;
      expect(sim.threatens(defender, ship)).toBe(true);
      // Traffic that isn't wanted still fears it, and a wanted one doesn't.
      expect(sim.threatens(ship, sim.ship)).toBe(true);
      sim.ship.wanted = true;
      expect(sim.threatens(ship, sim.ship)).toBe(false);
    });

    it("a wanted hauler with the money for its fine runs from a defender and pays at the dock", async () => {
      const sim = arena({ trafficRacers: 1, defenders: 1, shotDamage: 0 });
      const pilot = sim.traffic[0];
      const { ship } = pilot;
      const fine = sim.tuning.wantedFine;
      pin(ship, sim.station.x + 700, sim.station.y);
      ship.wanted = true;
      ship.credits = fine + 100;
      const base = sim.baseOf(sim.station)!;
      const bank = base.account.credits;
      expect(sim.oreIn(ship)).toBe(0);
      await run(sim, 20, () => {
        if (!ship.wanted) expect(sim.oreIn(ship)).toBe(0);
      });
      expect(ship.wanted).toBe(false);
      expect(sim.isDocked(ship)).toBe(true);
      expect(ship.credits).toBe(100);
      expect(base.account.credits).toBe(bank + fine);
    }, SLOW);

    it("a wanted hauler without the money for its fine doesn't run from a defender", async () => {
      const sim = arena({ trafficRacers: 1, defenders: 1, shotDamage: 0 });
      const pilot = sim.traffic[0];
      pin(pilot.ship, sim.station.x + 700, sim.station.y);
      pilot.ship.wanted = true;
      pilot.ship.credits = 0;
      await run(sim, 1);
      expect(pilot.task).not.toBe("fleeing");
      expect(pilot.ship.wanted).toBe(true);
    });

    it("a wanted hauler in a dock pays its fine out of the load it just sold", async () => {
      const sim = arena({ trafficRacers: 1 });
      const { ship } = sim.traffic[0];
      const hold = () => placeInDock(sim, ship);
      hold();
      const base = sim.baseAt(ship)!;
      const fine = sim.tuning.wantedFine;
      ship.credits = 200;
      sim.setOre(ship, 4);
      ship.wanted = true;
      const bank = base.account.credits;
      await run(sim, 2, hold);
      expect(ship.wanted).toBe(false);
      // Its load sold first, and the fine came out of that.
      expect(ship.earned).toBeGreaterThan(0);
      expect(ship.credits).toBe(200 + ship.earned - fine);
      // The station paid for the ore it bought, and took the fine.
      expect(base.account.credits).toBe(bank - ship.earned + fine);
    });

    it("a wanted hauler that can't pay its fine is turned out of the dock it shelters in", async () => {
      // A short wait, so the turn-out comes well before a quiet shelter's own calm (15 s).
      const wait = 5;
      const sim = arena({ trafficRacers: 1, rockCount: 40, fieldRadius: 1200, wantedShelterSeconds: wait });
      const pilot = sim.traffic[0];
      const { ship } = pilot;
      placeInDock(sim, ship);
      ship.wanted = true;
      ship.credits = 0;
      // Docked and sheltering, as it would be after fleeing something: the mark stays and the dock
      // is the only thing it has.
      (pilot as unknown as { fleeing: boolean }).fleeing = true;
      await run(sim, wait + 1, () => placeInDock(sim, ship));
      expect(pilot.task).not.toBe("sheltering");
      expect(ship.wanted).toBe(true);
      // Let go, it goes back to its work, the mark still on it.
      await run(sim, 5);
      expect(sim.isDocked(ship)).toBe(false);
      expect(ship.wanted).toBe(true);
    }, SLOW);

    it("the player docked wanted pays the fine from their credits, and the station says so", async () => {
      const sim = arena();
      placeInDock(sim, sim.ship);
      const base = sim.baseAt(sim.ship)!;
      const fine = sim.tuning.wantedFine;
      sim.ship.wanted = true;
      sim.ship.credits = fine + 50;
      const bank = base.account.credits;
      const said: string[] = [];
      await run(sim, 1, () => {
        placeInDock(sim, sim.ship);
        for (const event of sim.events) if (event.type === "chatter") said.push(event.text);
      });
      expect(sim.ship.wanted).toBe(false);
      expect(sim.ship.credits).toBe(50);
      expect(base.account.credits).toBe(bank + fine);
      expect(said).toContain(`Fine of ${fine} paid. You're clear.`);
    });

    it("the player who can't pay stays wanted in the dock, and is cleared once they can", async () => {
      const sim = arena();
      placeInDock(sim, sim.ship);
      const fine = sim.tuning.wantedFine;
      sim.ship.wanted = true;
      sim.ship.credits = 0;
      await run(sim, sim.tuning.wantedShelterSeconds + 5, () => placeInDock(sim, sim.ship));
      // Never turned out, and still wanted.
      expect(sim.isDocked()).toBe(true);
      expect(sim.ship.wanted).toBe(true);
      // It can pay now: the fine comes off at once.
      sim.ship.credits = fine;
      await run(sim, 0.5, () => placeInDock(sim, sim.ship));
      expect(sim.ship.wanted).toBe(false);
      expect(sim.ship.credits).toBe(0);
    }, SLOW);
  });

  describe("pirate base trade", () => {
    function baseWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      return arena({ pirates: 1, pirateLimit: 1, chatter: false, blackMarketFirst: 10000, ...extra });
    }

    it("sells a full hold at the deposit's price, only to an empty hold close by", async () => {
      const sim = baseWorld({ pirateStartOre: 100, pirateStartCredits: 0 });
      const base = sim.pirateBase!;
      sim.ship.credits = 1000;
      pin(sim.ship, base.x + 3000, base.y);
      expect(sim.buyFromPirateBase(sim.ship)).toBe(0);
      pin(sim.ship, base.x + 300, base.y);
      sim.setOre(sim.ship, 1);
      expect(sim.buyFromPirateBase(sim.ship)).toBe(0);
      sim.setOre(sim.ship, 0);
      const space = sim.cargoSpace(sim.ship);
      expect(sim.buyFromPirateBase(sim.ship)).toBe(space);
      expect(sim.ship.credits).toBe(1000 - space * DEFAULTS.depositSells);
      expect(sim.pirateCredits).toBe(space * DEFAULTS.depositSells);
      expect(sim.oreCount(sim.pirateOre)).toBe(100 - space);
    });

    /**
     * Traffic in the dock with money and an empty hold, about to decide where to go: it has the
     * board's prices (`docs/lanes-prices-plan.md`, step 4), and its mining earns next to nothing, so
     * any trade it knows of pays better.
     */
    function trader(sim: Sim, emptyDeposits = false) {
      const pilot = sim.traffic[0];
      if (emptyDeposits) for (const deposit of sim.deposits) deposit.ore = new Map();
      placeInDock(sim, pilot.ship);
      pilot.ship.credits = 3000;
      sim.setOre(pilot.ship, 0);
      pilot.rates = [0.001];
      sim.step();
      return pilot;
    }

    it("traffic leaving the dock with money can buy a full load at the deposit and bring it home", async () => {
      const sim = arena({
        trafficRacers: 1,
        haulers: false,
        chatter: false,
        depositFree: true,
        depositGap: 300,
        depositReach: 150,
      });
      sim.step();
      const deposit = sim.deposits[0];
      deposit.ore = new Map([["ore", 100]]);
      const pilot = trader(sim);
      const tasks = new Set<string>();
      for (let i = 0; i < Math.round(200 / TICK) && pilot.ship.trips === 0; i++) {
        sim.step();
        sim.events.length = 0;
        tasks.add(pilot.task);
      }
      expect(tasks.has("to buy")).toBe(true);
      // A full hold, as big as it is after shopping in the dock.
      expect(sim.oreCount(deposit.ore)).toBe(100 - sim.cargoSpace(pilot.ship));
      expect(pilot.ship.trips).toBe(1);
    }, SLOW);

    it("traffic can buy from the pirates, who leave it alone on the way in", async () => {
      const sim = baseWorld({ trafficRacers: 1, pirateStartOre: 100, pirateStartCredits: 0 });
      const pilot = trader(sim, true);
      for (let i = 0; i < Math.round(200 / TICK) && sim.pirateCredits === 0; i++) {
        sim.step();
        sim.events.length = 0;
      }
      // A full load in the bay, paid for at the deposit's price.
      const load = sim.oreIn(pilot.ship);
      expect(load).toBeGreaterThan(0);
      expect(sim.pirateCredits).toBe(load * DEFAULTS.depositSells);
      expect(pilot.ship.damageTaken).toBe(0);
    }, SLOW);

    it("traffic won't buy from the pirates while marked, or for a while after they killed it", async () => {
      const sim = baseWorld({ trafficRacers: 1, pirateStartOre: 100, pirateGrudgeSeconds: 100 });
      const pilot = trader(sim, true);
      const source = () => sim.bestTrade(pilot)?.source ?? null;
      expect(source()).toBe("pirate base");
      pilot.ship.marked = true;
      expect(source()).toBeNull();
      pilot.ship.marked = false;
      pilot.ship.pirateKilledAt = sim.now;
      expect(source()).toBeNull();
      pilot.ship.pirateKilledAt = sim.now - 101;
      expect(source()).toBe("pirate base");
      pilot.ship.credits = 10;
      expect(source()).toBeNull();
    });

    it("traffic keeps mining when no trade it knows of beats its mining by the edge", async () => {
      const sim = baseWorld({ trafficRacers: 1, pirateStartOre: 100 });
      const pilot = trader(sim, true);
      const plan = sim.bestTrade(pilot)!;
      expect(plan).not.toBeNull();
      pilot.rates = [plan.rate / (1 + sim.tuning.tradeEdge) + 0.01];
      expect(pilot.tradePays(sim, plan)).toBe(false);
      pilot.rates = [plan.rate / (1 + sim.tuning.tradeEdge) - 0.01];
      expect(pilot.tradePays(sim, plan)).toBe(true);
      // With no mining to go by yet, it mines first.
      pilot.rates = [];
      expect(pilot.tradePays(sim, plan)).toBe(false);
    });

    it("the black market comes in, buys what's left, and leaves the way it came", async () => {
      const sim = baseWorld({ pirateStartOre: 40, pirateStartCredits: 0, blackMarketFirst: 1, blackMarketShare: 0.5 });
      const stages = new Set<string>();
      for (let i = 0; i < Math.round(200 / TICK); i++) {
        sim.step();
        sim.events.length = 0;
        if (sim.blackMarket) stages.add(sim.blackMarket.stage);
        else if (stages.has("leaving")) break;
      }
      expect([...stages]).toEqual(["arriving", "berthed", "leaving"]);
      expect(sim.blackMarket).toBeNull();
      expect(sim.oreCount(sim.pirateOre)).toBe(0);
      expect(sim.pirateCredits).toBe(200);
    }, SLOW);

    it("the black market neither comes nor goes on screen", async () => {
      const sim = baseWorld({ pirateStartOre: 40, pirateStartCredits: 0, blackMarketFirst: 1 });
      const base = sim.pirateBase!;
      // Zoomed out over the pirate base, the lane's far end on screen: it waits.
      const wide = () => sim.setView({ x: base.x, y: base.y, reach: 10000 });
      const steps = (seconds: number, each?: () => void) => {
        for (let i = 0; i < Math.round(seconds / TICK); i++) {
          each?.();
          sim.step();
          sim.events.length = 0;
        }
      };
      steps(5, wide);
      expect(sim.blackMarket).toBeNull();
      sim.setView(null);
      steps(1);
      expect(sim.blackMarket?.stage).toBe("arriving");
      for (let i = 0; i < 200 / TICK && sim.blackMarket?.stage !== "leaving"; i++) steps(TICK);
      expect(sim.blackMarket?.stage).toBe("leaving");
      // Leaving on screen, it flies on past where it came in.
      steps(40, () => sim.setView({ x: base.x, y: base.y, reach: 30000 }));
      expect(sim.blackMarket?.stage).toBe("leaving");
      sim.setView(null);
      steps(1);
      expect(sim.blackMarket).toBeNull();
    }, SLOW);

    it("pirates at home buy parts from it, then a new hull once all are fitted, up to the most", async () => {
      const sim = baseWorld({ pirateStartCredits: 100000, blackMarketFirst: 1, pirateCapMax: 2 });
      const first = sim.fighters[0].ship;
      const base = sim.pirateBase!;
      for (let i = 0; i < Math.round(200 / TICK); i++) {
        sim.step();
        sim.events.length = 0;
        for (const pilot of sim.fighters) pin(pilot.ship, base.x, base.y);
      }
      expect(sim.pirateWishlist(first)).toEqual([]);
      expect(sim.pirateCap).toBe(2);
      expect(sim.fighters.filter((pilot) => pilot.ship.faction === "pirate").length).toBe(2);
    }, SLOW);
  });

  describe("aggro", () => {
    type Ship = Sim["ship"];
    /** A shot just behind `target`, about to fly into it, fired by `from`. */
    function hit(sim: Sim, from: Ship, target: Ship): void {
      const x = target.x - 30;
      sim.shots.push({ x, y: target.y, px: x, py: target.y, vx: 800, vy: 0, life: 1, precise: false, from });
    }
    /** Steps the world, keeping what was said. */
    async function listen(sim: Sim, seconds: number, each?: () => void): Promise<string[]> {
      const said: string[] = [];
      for (let i = 0; i < Math.round(seconds / TICK); i++) {
        sim.step();
        each?.();
        for (const event of sim.events) if (event.type === "chatter") said.push(event.text);
        sim.events.length = 0;
      }
      return said;
    }
    /** A pirate with the player close in front of it. */
    function facing(extra: Partial<typeof SOLO & Home> = {}) {
      const sim = arena({ pirates: 1, defenders: 0, shotDamage: 0, detectSeconds: 0, ...extra });
      const pilot = sim.fighters[0];
      const hold = () => {
        pilot.ship.angle = 0;
        pilot.ship.spin = 0;
        pin(pilot.ship, 0, 0);
        pin(sim.ship, 700, 0);
      };
      return { sim, pilot, hold };
    }

    it("a pirate leaves an empty ship alone, and goes for one with cargo", async () => {
      const empty = facing();
      await run(empty.sim, 0.5, empty.hold);
      expect(empty.pilot.task).not.toBe("attacking");
      const loaded = facing();
      loaded.sim.setOre(loaded.sim.ship, 5);
      await run(loaded.sim, 0.5, loaded.hold);
      expect(loaded.pilot.task).toBe("attacking");
    });

    it("one hit on any pirate marks you with all of them, empty hold or not, until you die", async () => {
      const { sim, pilot, hold } = facing({ pirates: 2 });
      const other = sim.fighters[1].ship;
      const each = () => {
        hold();
        pin(other, -4000, 0);
      };
      each();
      hit(sim, sim.ship, other);
      const said = await listen(sim, 0.5, each);
      expect(sim.ship.marked).toBe(true);
      expect(said).toContain("You'll regret that.");
      // The pirate that wasn't hit goes for the empty ship too.
      expect(pilot.task).toBe("attacking");
      sim.tuning.shotDamage = 500;
      hit(sim, pilot.ship, sim.ship);
      await listen(sim, 0.1, each);
      expect(sim.ship.wrecks).toBe(1);
      expect(sim.ship.marked).toBe(false);
    });

    it("traffic that hits a pirate is marked too, and empty traffic doesn't run from pirates otherwise", async () => {
      const sim = arena({ pirates: 1, trafficRacers: 1, shotDamage: 0 });
      const pirate = sim.fighters[0].ship;
      const traffic = sim.traffic[0].ship;
      expect(sim.threatens(pirate, traffic)).toBe(false);
      sim.setOre(traffic, 1);
      expect(sim.threatens(pirate, traffic)).toBe(true);
      sim.setOre(traffic, 0);
      // Out in the open, clear of the station.
      pin(pirate, -4000, 0);
      pin(traffic, -3400, 0);
      hit(sim, traffic, pirate);
      await run(sim, 0.1);
      expect(traffic.marked).toBe(true);
      expect(sim.threatens(pirate, traffic)).toBe(true);
    });

    it("a few hits close together get you reported once the victim reaches the station", async () => {
      const sim = arena({ trafficRacers: 1, defenders: 1, shotDamage: 0 });
      const pilot = sim.traffic[0];
      const dock = sim.dockPoint(false, sim.station);
      pin(pilot.ship, dock.x + 1200, dock.y);
      pin(sim.ship, dock.x + 5000, dock.y);
      let said: string[] = [];
      for (let i = 0; i < 3; i++) {
        hit(sim, sim.ship, pilot.ship);
        said = said.concat(await listen(sim, 0.2));
      }
      expect(said).toContain("Stop shooting at me! I'm reporting you.");
      expect(pilot.task).toBe("fleeing");
      expect(sim.ship.wanted).toBe(false);
      for (let i = 0; i < 60 && !sim.ship.wanted; i++) said = said.concat(await listen(sim, 1, () => pin(sim.ship, dock.x + 5000, dock.y)));
      expect(sim.ship.wanted).toBe(true);
      expect(said.some((text) => text.includes("You're wanted"))).toBe(true);
      // Traffic now flees you, and the defender wants you, but the dock still lets you in.
      expect(sim.threatens(sim.ship, pilot.ship)).toBe(true);
    }, SLOW);

    it("a victim near a defender reports to it on the spot", async () => {
      const sim = arena({ trafficRacers: 1, defenders: 1, shotDamage: 0 });
      const pilot = sim.traffic[0];
      const defender = sim.fighters[0].ship;
      const spot = () => {
        pin(sim.ship, -9000, 3000);
        pin(defender, -6600, 0);
      };
      pin(pilot.ship, -6000, 0);
      spot();
      let said: string[] = [];
      for (let i = 0; i < 3; i++) {
        hit(sim, sim.ship, pilot.ship);
        said = said.concat(await listen(sim, 0.2, spot));
      }
      expect(sim.ship.wanted).toBe(true);
      expect(said.some((text) => text.includes("You're wanted"))).toBe(true);
      expect(said).not.toContain("Stop shooting at me! I'm reporting you.");
    });

    it("hits spread out are forgotten", async () => {
      const sim = arena({ trafficRacers: 1, shotDamage: 0, grudgeFadeSeconds: 10 });
      const pilot = sim.traffic[0];
      for (let i = 0; i < 4; i++) {
        hit(sim, sim.ship, pilot.ship);
        await listen(sim, 12);
        expect(pilot.task).not.toBe("fleeing");
      }
      expect(sim.ship.wanted).toBe(false);
    }, SLOW);

    it("the law and your own drones don't report", async () => {
      const sim = arena({ testDrones: 1, defenders: 1, shotDamage: 0 });
      const drone = sim.drones[0];
      drone.ship.owner = sim.ship;
      const defender = sim.fighters[0].ship;
      sim.ship.wanted = true;
      for (let i = 0; i < 5; i++) {
        hit(sim, sim.ship, drone.ship);
        hit(sim, defender, sim.ship);
        await listen(sim, 0.2);
      }
      expect(drone.task).not.toBe("fleeing");
      expect(defender.wanted).toBe(false);
      sim.ship.wanted = false;
      // Out of the dock, where shots can reach it.
      for (let i = 0; i < 3; i++) {
        pin(defender, 0, 0);
        hit(sim, sim.ship, defender);
        await listen(sim, 0.2);
      }
      // The defender is the station's own: its word is enough.
      expect(sim.ship.wanted).toBe(true);
    });
  });

  describe("radio chatter", () => {
    type Line = Extract<Sim["events"][number], { type: "chatter" }>;
    async function listen(sim: Sim, seconds: number, each?: () => void): Promise<Line[]> {
      const heard: Line[] = [];
      await run(sim, seconds, () => {
        each?.();
        for (const event of sim.events) if (event.type === "chatter") heard.push(event);
      });
      return heard;
    }
    /** The pool a line could have come from: the speaker's own pack, or the shared list. */
    const pool = (line: Line, kind: LineKind, shared: string[]): string[] => voiceLines(line.face.voice, kind) ?? shared;
    const looseOre = (sim: Sim, x: number, y: number) => ({
      x,
      y,
      px: x,
      py: y,
      vx: 0,
      vy: 0,
      kind: 0,
      item: "ore" as PartId,
      wear: 0,
      count: 1,
      from: sim.ship,
    });

    it("traffic thanks the player for ore the player broke loose far away, once in a while", async () => {
      const sim = arena({ trafficRacers: 1 });
      const { ship } = sim.traffic[0];
      pin(sim.ship, ship.x + 3000, ship.y);
      sim.ores.push(looseOre(sim, ship.x, ship.y));
      const first = await listen(sim, 0.1);
      expect(first.some((line) => line.speaker === ship && pool(line, "thanks", THANKS).includes(line.text))).toBe(true);
      sim.ores.push(looseOre(sim, ship.x, ship.y));
      const second = await listen(sim, 0.1);
      expect(second.filter((line) => line.speaker === ship)).toEqual([]);
    });

    it("traffic leaves ore near the player alone unless it broke it loose itself; your drones take it", async () => {
      const cases = [
        { name: "near you, not its own", near: true, own: false, drone: false, taken: false },
        { name: "near you, its own", near: true, own: true, drone: false, taken: true },
        { name: "far from you", near: false, own: false, drone: false, taken: true },
        { name: "near you, your drone", near: true, own: false, drone: true, taken: true },
      ];
      for (const test of cases) {
        const sim = test.drone ? arena({ testDrones: 1 }) : arena({ trafficRacers: 1 });
        const ship = test.drone ? sim.drones[0].ship : sim.traffic[0].ship;
        if (test.drone) ship.owner = sim.ship;
        const ore = { ...looseOre(sim, ship.x + 300, ship.y), from: test.own ? ship : null };
        sim.ores.push(ore);
        const playerAt = () => pin(sim.ship, ore.x, ore.y + (test.near ? 120 : 3000));
        playerAt();
        await run(sim, 15, () => {
          playerAt();
          return false;
        });
        expect(!sim.ores.includes(ore), test.name).toBe(test.taken);
      }
    });

    it("traffic leaves ore another miner broke loose to it, while that one is near and mining", async () => {
      const cases = [
        { name: "its miner near", at: 500, hauling: false, taken: false },
        { name: "its miner gone off", at: 3000, hauling: false, taken: true },
        { name: "its miner heading home", at: 500, hauling: true, taken: true },
      ];
      for (const test of cases) {
        const sim = arena({ trafficRacers: 2 });
        const [taker, miner] = sim.traffic;
        const ore = { ...looseOre(sim, taker.ship.x + 300, taker.ship.y), from: miner.ship };
        sim.ores.push(ore);
        const hold = () => {
          pin(sim.ship, ore.x, ore.y + 3000);
          pin(miner.ship, ore.x, ore.y + test.at);
          if (test.hauling) miner.startHauling();
        };
        hold();
        await run(sim, 15, () => {
          hold();
          return false;
        });
        expect(!sim.ores.includes(ore), test.name).toBe(test.taken);
      }
    });

    it("no thanks for ore picked up right next to the player, or ore nobody shot", async () => {
      const sim = arena({ trafficRacers: 1 });
      const { ship } = sim.traffic[0];
      pin(sim.ship, ship.x + 100, ship.y);
      sim.ores.push(looseOre(sim, ship.x, ship.y));
      sim.ores.push({ ...looseOre(sim, ship.x, ship.y), from: null });
      expect((await listen(sim, 0.1)).filter((line) => THANKS.includes(line.text))).toEqual([]);
    });

    it("a ship a pirate shoots calls a mayday, heard from anywhere", async () => {
      const sim = arena({ trafficRacers: 1, pirates: 1, shotDamage: 1 });
      const { ship } = sim.traffic[0];
      const pirate = sim.fighters[0].ship;
      pin(ship, 0, 0);
      // The pirate is where its shot comes from, which keeps the ship it shoots flown.
      pin(pirate, -400, 0);
      pin(sim.ship, 50000, 0);
      sim.shots.push({ x: -30, y: 0, px: -30, py: 0, vx: 800, vy: 0, life: 1, precise: false, from: pirate });
      const heard = await listen(sim, 0.2, () => {
        pin(ship, 0, 0);
        pin(pirate, -400, 0);
      });
      const mayday = heard.find((line) => line.mayday);
      expect(mayday?.speaker).toBe(ship);
      // A mayday is drawn scared, whatever the ship's face usually looks like.
      expect(mayday?.face.mood).toBe("scared");
      expect(sim.hears(mayday!)).toBe(true);
      expect(sim.hears({ ...mayday!, mayday: false })).toBe(false);
    });

    it("settles Gus and Pip at the player's home base, and leaves the rest of the traffic plain", async () => {
      const sim = arena({ trafficRacers: 3 });
      const [first, second, third] = sim.traffic.map((pilot) => pilot.ship);
      expect(sim.chatter.nameOf(sim, first)).toBe("Gus");
      expect(sim.chatter.nameOf(sim, second)).toBe("Pip");
      expect(["Gus", "Pip"]).not.toContain(sim.chatter.nameOf(sim, third));

      pin(sim.ship, first.x + 3000, first.y);
      sim.ores.push(looseOre(sim, first.x, first.y));
      const heard = await listen(sim, 0.1);
      const line = heard.find((each) => each.speaker === first)!;
      expect(line.name).toBe("Gus");
      expect(line.face).toEqual({ voice: "gus", mood: "happy" });
      // It is his own line, not the shared one wearing his face.
      expect(voiceLines("gus", "thanks")).toContain(line.text);
      expect(THANKS).not.toContain(line.text);
    });

    describe("familiarity", () => {
      const gusOf = (sim: Sim) => {
        sim.chatter.nameOf(sim, sim.traffic[0].ship);
        return sim.regulars!.find((regular) => regular.voice === "gus")!;
      };

      it("knows the player by the two tweaks: stranger, regular, friend", async () => {
        const tweaks = { regularMeetings: 3, friendMeetings: 10 };
        expect(familiarity(0, tweaks)).toBe("stranger");
        expect(familiarity(2, tweaks)).toBe("stranger");
        expect(familiarity(3, tweaks)).toBe("regular");
        expect(familiarity(10, tweaks)).toBe("friend");
        expect(familiarity(1, { regularMeetings: 1, friendMeetings: 2 })).toBe("regular");
      });

      it("falls back a level for a kind the level didn't write, then to the shared list", async () => {
        // Gus wrote no friend line for buying a part: his regular one is said.
        expect(voiceLines("gus", "bought", "friend")).toEqual(voiceLines("gus", "bought", "regular"));
        expect(voiceLines("gus", "bought", "regular")).not.toEqual(voiceLines("gus", "bought", "stranger"));
        // Nor did Pip for slim pickings.
        expect(voiceLines("pip", "slim", "friend")).toEqual(voiceLines("pip", "slim", "regular"));
        // Nobody wrote an engaged line at all: the shared one.
        expect(voiceLines("gus", "engaged", "friend")).toBeUndefined();
        expect(voiceLines("generic", "field", "friend")).toBeUndefined();
      });

      it("counts a meeting once a window while the player is in radio range, not every tick", async () => {
        const sim = arena({ trafficRacers: 2 });
        const gus = gusOf(sim);
        const ship = gus.ship!;
        pin(sim.ship, ship.x + sim.tuning.chatterRange + 500, ship.y);
        await listen(sim, 1, () => pin(sim.ship, ship.x + sim.tuning.chatterRange + 500, ship.y));
        expect(gus.meetings).toBe(0);
        await listen(sim, 5, () => pin(sim.ship, ship.x + 200, ship.y));
        expect(gus.meetings).toBe(1);
        // Once the window has gone by, staying near is a meeting again.
        gus.lastMet = sim.now - MEETING_WINDOW - 1;
        await listen(sim, 1, () => pin(sim.ship, ship.x + 200, ship.y));
        expect(gus.meetings).toBe(2);
      });

      it("counts a thanks for ore the player broke loose as one more meeting", async () => {
        const sim = arena({ trafficRacers: 2 });
        const gus = gusOf(sim);
        const ship = gus.ship!;
        pin(sim.ship, ship.x + 3000, ship.y);
        sim.ores.push(looseOre(sim, ship.x, ship.y));
        await listen(sim, 0.1, () => pin(sim.ship, ship.x + 3000, ship.y));
        expect(gus.meetings).toBe(1);
      });

      it("says the lines of the level the meetings reached, by the tweaks", async () => {
        const thanked = async (meetings: number) => {
          const sim = arena({ trafficRacers: 2, regularMeetings: 1, friendMeetings: 2 });
          const gus = gusOf(sim);
          gus.meetings = meetings;
          const ship = gus.ship!;
          pin(sim.ship, ship.x + 3000, ship.y);
          sim.ores.push(looseOre(sim, ship.x, ship.y));
          return (await listen(sim, 0.1, () => pin(sim.ship, ship.x + 3000, ship.y))).find((line) => line.speaker === ship)!.text;
        };
        expect(voiceLines("gus", "thanks", "stranger")).toContain(await thanked(0));
        expect(voiceLines("gus", "thanks", "regular")).toContain(await thanked(1));
        expect(voiceLines("gus", "thanks", "friend")).toContain(await thanked(2));
      });
    });

    it("traffic turning for home says so, then asks for the dock once close and is cleared", async () => {
      const sim = arena({ trafficRacers: 1 });
      const pilot = sim.traffic[0];
      const name = sim.chatter.nameOf(sim, pilot.ship);
      const dock = sim.dockPoint(false, sim.station);
      pin(pilot.ship, dock.x + 2500, dock.y);
      sim.setOre(pilot.ship, LOAD);
      const far = await listen(sim, 3, () => pin(pilot.ship, dock.x + 2500, dock.y));
      expect(far.some((line) => line.speaker === pilot.ship && pool(line, "heading_back", HEADING_BACK).includes(line.text))).toBe(true);
      expect(far.some((line) => line.speaker === null && line.text.includes(name))).toBe(false);
      const near = await listen(sim, 3, () => pin(pilot.ship, dock.x + 600, dock.y));
      expect(near.some((line) => line.speaker === pilot.ship && pool(line, "approach", APPROACH).includes(line.text))).toBe(true);
      expect(near.some((line) => line.speaker === null && line.text === `Roger, ${name}, cleared to dock.`)).toBe(true);
    });

    it("traffic leaving the station for the field says so, and the station sees it off", async () => {
      const sim = arena({ trafficRacers: 1 });
      const pilot = sim.traffic[0];
      const name = sim.chatter.nameOf(sim, pilot.ship);
      const dock = sim.dockPoint(false, sim.station);
      pin(pilot.ship, dock.x, dock.y);
      sim.setOre(pilot.ship, LOAD);
      const heard = await listen(sim, 60);
      const out = heard.findIndex((line) => line.speaker === pilot.ship && pool(line, "outbound", OUTBOUND).includes(line.text));
      expect(out).toBeGreaterThanOrEqual(0);
      expect(heard.slice(out).some((line) => line.speaker === null && line.text.includes(name))).toBe(true);
    });

    it("traffic buying a part says what it bought, and the station answers", async () => {
      const sim = arena({ trafficRacers: 1 });
      const pilot = sim.traffic[0];
      const dock = sim.dockPoint(false, sim.station);
      pin(pilot.ship, dock.x, dock.y);
      pilot.ship.credits = 100000;
      expect(buyNow(sim, pilot.ship, "reverse")).toBe(true);
      const heard = await listen(sim, 2);
      const said = heard.find((line) => line.speaker === pilot.ship);
      expect(said?.text).toContain("reverse thruster");
      expect(pool(said!, "bought", BOUGHT).some((text) => said!.text === text.replace("{part}", "reverse thruster"))).toBe(true);
      expect(heard.some((line) => line.speaker === null && line.text.includes(sim.chatter.nameOf(sim, pilot.ship)))).toBe(true);
    });

    it("station news goes out to everyone, other station talk only nearby", async () => {
      const sim = arena({});
      pin(sim.ship, sim.station.x + 50000, sim.station.y);
      sim.chatter.depositBuilt(sim, sim.station);
      const news = sim.events.find((event) => event.type === "chatter");
      expect(news && sim.hears(news)).toBe(true);
      expect(news && sim.hears({ ...news, broadcast: false })).toBe(false);
    });

    it("says nothing with the switch off", async () => {
      const sim = arena({ trafficRacers: 1, chatter: false });
      const pilot = sim.traffic[0];
      pin(pilot.ship, sim.station.x + 2500, sim.station.y);
      sim.setOre(pilot.ship, LOAD);
      expect(await listen(sim, 3)).toEqual([]);
    });
  });

  describe("shop unlocks", () => {
    /** A station that sells the first tier and wants the rest: how every station's shop worked before. */
    function shopWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      const sim = arena({ stationUnlocks: true, haulers: false, stationStartCredits: 0, stationCashBuffer: 300, ...extra });
      // It holds the first tier's blueprints, as items in its storage, and no others.
      for (const id of moduleIds()) sim.bases[0].stock.delete(blueprintItemId(id) as PartId);
      for (const id of moduleIds().filter((each) => partOf(each).tier === 0)) sim.stockItem(sim.bases[0], blueprintItemId(id) as PartId, 1);
      sim.bases[0].wanted = new Set(moduleIds().filter((id) => partOf(id).tier > 0));
      placeInDock(sim, sim.ship);
      return sim;
    }

    it("the first tier is always open, and the rest need a blueprint", async () => {
      const sim = shopWorld();
      sim.ship.credits = 100000;
      expect(sim.unlocked("spinStabilizer")).toBe(true);
      expect(sim.unlocked("drone")).toBe(false);
      expect(buyNow(sim, sim.ship, "reverse")).toBe(false);
      expect(sim.buyDrone(sim.ship)).toBeNull();
    });

    it("the station buys the next blueprint only from credits beyond its buffer, and announces it", async () => {
      const sim = shopWorld();
      const first = sim.blueprintQueue(sim.bases[0])[0];
      expect(first).toBe("reverse");
      const price = sim.blueprintPrice(first);
      sim.bases[0].account.credits = 300 + price - 1;
      sim.step();
      expect(sim.unlocked(first)).toBe(false);
      sim.bases[0].account.credits = 300 + price;
      sim.step();
      expect(sim.unlocked(first)).toBe(true);
      expect(sim.bases[0].account.credits).toBe(300);
      expect(sim.events.some((event) => event.type === "chatter" && event.text.includes("reverse thruster"))).toBe(true);
    });

    it("goes through the tiers in order, cheapest first", async () => {
      const sim = shopWorld();
      const queue = sim.blueprintQueue(sim.bases[0]);
      const tiers = queue.map((id) => (id === "deposit" || id === "stationGuards" || id === "depositGuards" ? 3 : id === "drone" ? 2 : id.startsWith("hull:") ? 4 : partOf(id as PartId).tier));
      expect(tiers).toEqual([...tiers].sort());
      expect(queue).toContain("drone");
      expect(queue.slice(-2)).toEqual(["deposit", "stationGuards"]);
    });

    it("paying toward a blueprint moves it to the front, and paying it all stocks it", async () => {
      const sim = shopWorld();
      const price = sim.blueprintPrice("tractor");
      sim.ship.credits = 100;
      expect(sim.fundBlueprint(sim.ship, "tractor")).toBe(true);
      expect(sim.ship.credits).toBe(0);
      expect(sim.blueprintQueue(sim.bases[0])[0]).toBe("tractor");
      expect(sim.blueprintLeft("tractor")).toBe(price - 100);
      expect(sim.fundBlueprint(sim.ship, "tractor")).toBe(false);
      sim.ship.credits = 100000;
      sim.fundBlueprint(sim.ship, "tractor");
      expect(sim.ship.credits).toBe(100000 - (price - 100));
      sim.step();
      expect(sim.unlocked("tractor")).toBe(true);
    });

    it("the station finishes paying what someone started", async () => {
      const sim = shopWorld();
      sim.ship.credits = 100;
      sim.fundBlueprint(sim.ship, "tractor");
      sim.bases[0].account.credits = 300 + sim.blueprintLeft("tractor");
      sim.step();
      expect(sim.unlocked("tractor")).toBe(true);
      expect(sim.bases[0].account.credits).toBe(300);
    });

    it("a paid blueprint at a station no lane serves arrives at once, out of nothing, and is announced", async () => {
      const sim = shopWorld({ haulers: true, stationPartsTarget: 0, chatter: true });
      sim.ship.credits = 100000;
      expect(sim.servedByLane(sim.bases[0])).toBe(false);
      expect(sim.fundBlueprint(sim.ship, "tractor")).toBe(true);
      expect(sim.bases[0].blueprintsOrdered.has("tractor")).toBe(true);
      expect(sim.blueprintQueue(sim.bases[0])).not.toContain("tractor");
      sim.step();
      expect(sim.unlocked("tractor")).toBe(true);
      expect(sim.bases[0].blueprintsOrdered.size).toBe(0);
      expect(sim.events.some((event) => event.type === "chatter" && event.text.includes("tractor"))).toBe(true);
    });

    describe("paying for a field deposit", () => {
      function projectWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
        const sim = shopWorld({
          depositFree: false,
          depositPrice: 1000,
          depositParts: 10,
          depositBuildRate: 5,
          depositReach: 150,
          stationReserveParts: 20,
          stationStartParts: 100,
          stationPartsTarget: 100,
          chatter: true,
          ...extra,
        });
        return sim;
      }

      async function run(sim: Sim, seconds: number): Promise<void> {
        for (let i = 0; i < Math.round(seconds / TICK); i++) {
          sim.step();
          sim.events.length = 0;
          await breatheNow(i);
        }
      }

      it("takes part payments, and moves to the front of the queue for them", async () => {
        const sim = projectWorld();
        expect(sim.blueprintQueue(sim.bases[0])[0]).not.toBe("deposit");
        sim.ship.credits = 400;
        expect(sim.fundBlueprint(sim.ship, "deposit")).toBe(true);
        expect(sim.blueprintLeft("deposit")).toBe(600);
        expect(sim.blueprintQueue(sim.bases[0])[0]).toBe("deposit");
        expect(sim.deposits).toHaveLength(0);
      });

      /** Carries one block from the station's pad to the deposit's site, as a player with a clamp would. */
      function carryBlock(sim: Sim, at: { x: number; y: number }): void {
        const base = sim.bases[0];
        sim.devSet(sim.ship, "clamp", true);
        expect(sim.takeBlockJob(sim.ship)).not.toBeNull();
        const pad = sim.blockSpot(base);
        Object.assign(sim.ship, { x: pad.x, y: pad.y, px: pad.x, py: pad.y, vx: 0, vy: 0 });
        expect(sim.grabPadBlock(sim.ship)).toBe(true);
        Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0 });
        // A tick for the clamp to carry it where the ship now is, then it's let go of there.
        sim.step();
        sim.releaseTow(sim.ship);
        for (let t = 0; t < 3; t += TICK) sim.step();
      }

      it("once funded it's carried out in blocks, and only opens when the last one is placed", async () => {
        // A deposit of one block's parts, so one block carries it out.
        const sim = projectWorld({ floaterStart: true, depositParts: 8 });
        sim.ship.credits = 2000;
        sim.fundBlueprint(sim.ship, "deposit");
        expect(sim.ship.credits).toBe(1000);
        expect(sim.deposits).toHaveLength(1);
        expect(sim.unlocked("deposit")).toBe(false);
        expect(sim.bases[0].blueprintsOrdered.has("deposit")).toBe(true);
        expect(sim.blueprintQueue(sim.bases[0])).not.toContain("deposit");
        const deposit = sim.deposits[0];
        const partsBefore = sim.stockOf(sim.bases[0], PLAIN_PART);
        await run(sim, 1);
        // A block waits at the pad, made from the station's parts: the deposit isn't built yet.
        expect(sim.bases[0].blocks).toHaveLength(1);
        expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBeCloseTo(partsBefore - sim.blockSize(), 6);
        expect(sim.unlocked("deposit")).toBe(false);
        carryBlock(sim, deposit);
        expect(sim.unlocked("deposit")).toBe(true);
        expect(sim.bases[0].blueprintsOrdered.has("deposit")).toBe(false);
        expect(deposit.build.used).toBeCloseTo(sim.blockSize(), 6);
      });

      it("doesn't carry anything until it opens", async () => {
        const sim = projectWorld();
        sim.ship.credits = 1000;
        sim.fundBlueprint(sim.ship, "deposit");
        const deposit = sim.deposits[0];
        sim.ship.x = deposit.x;
        sim.ship.y = deposit.y;
        sim.ship.px = deposit.x;
        sim.ship.py = deposit.y;
        sim.step();
        expect(sim.ship.frame).not.toBe(deposit);
      });

      it("stops at the station's reserve, and starts again when more parts come", async () => {
        const sim = projectWorld({ stationStartParts: 25, depositParts: 50 });
        sim.ship.credits = 1000;
        sim.fundBlueprint(sim.ship, "deposit");
        await run(sim, 20);
        // Five spare past the reserve is no block: nothing has left the station's stock.
        expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBeCloseTo(25, 6);
        expect(sim.bases[0].blocks).toHaveLength(0);
        expect(sim.deposits[0].build.left).toBeCloseTo(50, 6);
        sim.bases[0].stock.set(PLAIN_PART, 100);
        await run(sim, 1);
        expect(sim.bases[0].blocks.length).toBeGreaterThan(0);
        expect(sim.unlocked("deposit")).toBe(false);
      });

      it("the station pays for it itself out of what it can spare", async () => {
        const sim = projectWorld();
        sim.bases[0].blueprintPaid.set("deposit", 999);
        sim.bases[0].account.credits = 300;
        await run(sim, 1);
        expect(sim.blueprintLeft("deposit")).toBe(1);
        expect(sim.deposits).toHaveLength(0);
        sim.bases[0].account.credits = 301;
        await run(sim, 1);
        expect(sim.deposits).toHaveLength(1);
        expect(sim.bases[0].account.credits).toBe(300);
      });

      it("isn't delivered: it's built", async () => {
        const sim = projectWorld({ haulers: true, stationPartsTarget: 0, depositBuildRate: 0.1, depositParts: 1000 });
        sim.ship.credits = 1000;
        sim.fundBlueprint(sim.ship, "deposit");
        for (let seconds = 0; seconds < 5; seconds += TICK) sim.step();
        expect(sim.unlocked("deposit")).toBe(false);
        expect(sim.bases[0].blueprintsOrdered.has("deposit")).toBe(true);
      }, SLOW);

      it("the testing switch finishes one being built", async () => {
        const sim = projectWorld({ depositBuildRate: 0.1, depositParts: 1000 });
        sim.ship.credits = 1000;
        sim.fundBlueprint(sim.ship, "deposit");
        sim.tuning.depositFree = true;
        sim.step();
        expect(sim.deposits).toHaveLength(1);
        expect(sim.unlocked("deposit")).toBe(true);
      });
    });

    it("you can only pay in while docked", async () => {
      const sim = shopWorld();
      sim.ship.credits = 100;
      sim.ship.x += 3000;
      sim.ship.px = sim.ship.x;
      expect(sim.fundBlueprint(sim.ship, "tractor")).toBe(false);
    });

    it("the turret only fits the new ship", async () => {
      const sim = arena();
      placeInDock(sim, sim.ship);
      sim.ship.credits = 100000;
      expect(sim.ship.model).toBe("racer");
      expect(buyNow(sim, sim.ship, "turret")).toBe(false);
    });
  });

  describe("cargo bays", () => {
    // These read a bay's room in cells as it was before ammo boxes took some of it.
    let restore = () => {};
    beforeAll(() => (restore = gunsFireFreely()));
    afterAll(() => restore());
    const looseOre = (sim: Sim, x: number, y: number) => ({ x, y, px: x, py: y, vx: 0, vy: 0, kind: 0, item: "ore" as PartId, wear: 0, count: 1, from: sim.ship });

    function bayWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      return arena({ tractorRange: 500, ...extra });
    }

    it("a full ship leaves ore where it is", async () => {
      const sim = bayWorld();
      const { ship } = sim;
      sim.setOre(ship, 10);
      sim.ores.push(looseOre(sim, ship.x, ship.y));
      sim.step();
      expect(sim.oreIn(ship)).toBe(10);
      expect(sim.ores).toHaveLength(1);
    });

    it("takes what fits from a bigger piece and leaves the rest", async () => {
      const sim = bayWorld();
      const { ship } = sim;
      sim.setOre(ship, 9);
      sim.ores.push({ ...looseOre(sim, ship.x, ship.y), count: 3 });
      sim.step();
      expect(sim.oreIn(ship)).toBe(10);
      expect(sim.ores[0].count).toBe(2);
    });

    it("bays add room and weight, one at a time on the section mount", async () => {
      const sim = bayWorld();
      const { ship } = sim;
      const light = sim.shipWeight(ship);
      // The small bay a bare hull comes with, then the bay, then the large one in its place.
      expect(sim.cargoSpace(ship)).toBe(bayCells("smallBay"));
      sim.devSet(ship, "bay", true);
      expect(sim.cargoSpace(ship)).toBe(bayCells("bay"));
      sim.devSet(ship, "largeBay", true);
      expect(sim.cargoSpace(ship)).toBe(bayCells("largeBay"));
      expect(sim.shipWeight(ship)).toBeGreaterThan(light);
    });

    it("a tractor doesn't pull ore a full ship can't take", async () => {
      const sim = bayWorld();
      const { ship } = sim;
      sim.devSet(ship, "tractor", true);
      sim.setOre(ship, 10);
      const ore = looseOre(sim, ship.x + 200, ship.y);
      ore.vx = 0;
      ore.vy = 0;
      sim.ores.push(ore);
      sim.step();
      expect(Math.hypot(ore.vx, ore.vy)).toBeLessThan(1);
    });

    it("an AI ship delivers at the share of its bay it's set to", async () => {
      const sim = bayWorld({ trafficRacers: 1, chatter: false, deliverShare: 0.5 });
      const pilot = sim.traffic[0];
      expect(sim.deliveryLoad(pilot.ship)).toBe(5);
      sim.devSet(pilot.ship, "bay", true);
      expect(sim.deliveryLoad(pilot.ship)).toBe(10);
      sim.tuning.deliverShare = 1;
      expect(sim.deliveryLoad(pilot.ship)).toBe(20);
    });

    it("buying at a deposit stops when the bay is full", async () => {
      const sim = bayWorld({ depositFree: true, haulers: false });
      sim.step();
      const deposit = sim.deposits[0];
      const { ship } = sim;
      ship.x = deposit.x;
      ship.y = deposit.y;
      ship.px = deposit.x;
      ship.py = deposit.y;
      deposit.ore = new Map([["ore", 50]]);
      sim.setOre(ship, 4);
      ship.credits = 1000;
      expect(sim.buyFromDeposit(ship, deposit)).toBe(6);
      expect(sim.oreIn(ship)).toBe(10);
      expect(sim.oreCount(deposit.ore)).toBe(44);
    });
  });

  describe("turrets", () => {
    function guardWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      const sim = arena({
        pirates: 1,
        pirateLimit: 1,
        defenders: 0,
        haulers: false,
        chatter: false,
        guardsStationFree: true,
        guardRange: 1200,
        guardShotsPerSecond: 2,
        guardTurn: 6,
        pirateRetreats: true,
        visionRange: 1500,
        visionAngle: 360,
        detectSeconds: 0,
        ...extra,
      });
      sim.step();
      // Pirates go for cargo, so the player carries some.
      sim.setOre(sim.ship, 5);
      return sim;
    }

    const outside = 2000;

    it("shoots a pirate in reach and doesn't shoot one out of reach", async () => {
      const near = guardWorld();
      const nearPirate = near.fighters[0].ship;
      await run(near, 3, () => pin(nearPirate, near.station.x + 900, near.station.y));
      expect(nearPirate.damageTaken).toBeGreaterThan(0);

      const far = guardWorld();
      const farPirate = far.fighters[0].ship;
      await run(far, 3, () => pin(farPirate, far.station.x + outside, far.station.y));
      expect(farPirate.damageTaken).toBe(0);
    });

    it("the station's float in an arc facing the field, so its far side is open", async () => {
      const sim = guardWorld({ stationGuardCount: 4, stationGuardArc: 60, stationGuardDistance: 450 });
      const { guns } = sim.batteries[0];
      const facing = Math.atan2(sim.field.y - sim.station.y, sim.field.x - sim.station.x);
      const offs = guns.map((guard) => {
        const angle = Math.atan2(guard.y - sim.station.y, guard.x - sim.station.x) - facing;
        expect(Math.hypot(guard.x - sim.station.x, guard.y - sim.station.y)).toBeCloseTo(450, 6);
        return (Math.atan2(Math.sin(angle), Math.cos(angle)) * 180) / Math.PI;
      });
      expect(Math.min(...offs)).toBeCloseTo(-30, 6);
      expect(Math.max(...offs)).toBeCloseTo(30, 6);
      expect(sim.inGuardRange(sim.station.x + Math.cos(facing) * 1400, sim.station.y + Math.sin(facing) * 1400)).toBe(true);
      expect(sim.inGuardRange(sim.station.x - Math.cos(facing) * 1400, sim.station.y - Math.sin(facing) * 1400)).toBe(false);
    });

    it("its shots pass everyone but pirates", async () => {
      const sim = guardWorld();
      const { ship } = sim;
      pin(ship, sim.station.x + 3000, sim.station.y);
      const pirate = sim.fighters[0].ship;
      pin(pirate, ship.x, ship.y + 3000);
      const from = sim.batteries[0].guns[0].gun;
      const shot = (x: number, y: number) => ({ x, y, px: x, py: y, vx: 1000, vy: 0, life: 0.2, precise: false, from, guard: true });
      sim.shots.push(shot(ship.x - 60, ship.y), shot(pirate.x - 60, pirate.y));
      await run(sim, 0.15, () => {
        pin(ship, sim.station.x + 3000, sim.station.y);
      });
      expect(ship.damageTaken).toBe(0);
      expect(pirate.damageTaken).toBeGreaterThan(0);
    });

    it("a hurt pirate breaks off a fight and goes home", async () => {
      const sim = guardWorld({ guardsStationFree: false });
      const pilot = sim.fighters[0];
      pin(sim.ship, sim.field.x, sim.field.y);
      pin(pilot.ship, sim.ship.x + 500, sim.ship.y);
      await run(sim, 0.1, () => pin(sim.ship, sim.field.x, sim.field.y));
      expect(pilot.task).toBe("attacking");
      pilot.ship.hull = 20;
      await run(sim, 0.1, () => pin(sim.ship, sim.field.x, sim.field.y));
      expect(pilot.task).toBe("heading home");
    });

    it("with retreating off, it fights on", async () => {
      const sim = guardWorld({ guardsStationFree: false, pirateRetreats: false });
      const pilot = sim.fighters[0];
      pin(sim.ship, sim.field.x, sim.field.y);
      pin(pilot.ship, sim.ship.x + 500, sim.ship.y);
      pilot.ship.hull = 20;
      await run(sim, 0.1, () => pin(sim.ship, sim.field.x, sim.field.y));
      expect(pilot.task).toBe("attacking");
    });

    it("a healthy pirate won't start on a ship under the guns, but will on one outside them", async () => {
      const inside = guardWorld();
      const inPilot = inside.fighters[0];
      const hold = (sim: Sim, shipAt: number, pirateAt: number) => {
        pin(sim.ship, sim.station.x + shipAt, sim.station.y);
        pin(sim.fighters[0].ship, sim.station.x + pirateAt, sim.station.y);
      };
      await run(inside, 0.5, () => hold(inside, 1000, 2000));
      expect(inPilot.task).not.toBe("attacking");

      const out = guardWorld();
      await run(out, 0.5, () => hold(out, 1800, 2500));
      expect(out.fighters[0].task).toBe("attacking");
    });

    it("a pirate already on a chase follows it under the guns", async () => {
      const sim = guardWorld();
      const pilot = sim.fighters[0];
      await run(sim, 0.2, () => {
        pin(sim.ship, sim.station.x + 1800, sim.station.y);
        pin(pilot.ship, sim.station.x + 2300, sim.station.y);
      });
      expect(pilot.task).toBe("attacking");
      await run(sim, 0.2, () => {
        pin(sim.ship, sim.station.x + 1000, sim.station.y);
        pin(pilot.ship, sim.station.x + 1500, sim.station.y);
      });
      expect(pilot.task).toBe("attacking");
    });

    it("a pirate leaves ore under the guns alone", async () => {
      const sim = guardWorld({ visionAngle: 0 });
      const pilot = sim.fighters[0];
      pin(pilot.ship, sim.station.x + 1500, sim.station.y);
      const ore = { x: sim.station.x + 1000, y: sim.station.y, px: 0, py: 0, vx: 0, vy: 0, kind: 0, item: "ore" as PartId, wear: 0, count: 1 };
      sim.ores.push(ore);
      await run(sim, 0.1);
      expect(pilot.task).not.toBe("gathering");
    });

    describe("as projects", () => {
      function projectWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
        const sim = arena({
          stationUnlocks: true,
          haulers: false,
          stationStartCredits: 0,
          stationCashBuffer: 300,
          stationReserveParts: 20,
          stationStartParts: 100,
          stationPartsTarget: 100,
          depositBuildRate: 5,
          stationGuardPrice: 1000,
          stationGuardParts: 10,
          depositGuardPrice: 500,
          depositGuardParts: 5,
          chatter: false,
          ...extra,
        });
        placeInDock(sim, sim.ship);
        sim.ship.credits = 5000;
        return sim;
      }

      it("station turrets are paid for, built from parts, and only then fire", async () => {
        const sim = projectWorld();
        expect(sim.fundBlueprint(sim.ship, "stationGuards")).toBe(true);
        expect(sim.unlocked("stationGuards")).toBe(false);
        expect(sim.bases[0].blueprintsOrdered.has("stationGuards")).toBe(true);
        expect(sim.inGuardRange(sim.station.x, sim.station.y)).toBe(false);
        const before = sim.stockOf(sim.bases[0], PLAIN_PART);
        for (let i = 0; i < Math.round(3 / TICK); i++) {
          placeInDock(sim, sim.ship);
          sim.step();
          sim.events.length = 0;
        }
        expect(sim.unlocked("stationGuards")).toBe(true);
        expect(sim.bases[0].blueprintsOrdered.has("stationGuards")).toBe(false);
        expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBeCloseTo(before - 10, 6);
        expect(sim.batteries[0].guns).toHaveLength(4);
        expect(sim.inGuardRange(sim.station.x, sim.station.y)).toBe(true);
      });

      it("deposit turrets wait for a deposit to stand on", async () => {
        const sim = projectWorld();
        expect(sim.blueprintQueue(sim.bases[0])).not.toContain("depositGuards");
        expect(sim.fundBlueprint(sim.ship, "depositGuards")).toBe(false);
        sim.tuning.depositFree = true;
        sim.step();
        expect(sim.blueprintQueue(sim.bases[0])).toContain("depositGuards");
        expect(sim.fundBlueprint(sim.ship, "depositGuards")).toBe(true);
        expect(sim.batteries[0].host).toBe(sim.deposits[0]);
      });

      it("deposit turrets go with their deposit, and move with it", async () => {
        const sim = arena({ depositFree: true, guardsDepositFree: true, fieldOrbitPeriod: 600, orbitPeriod: 300, chatter: false, haulers: false });
        sim.step();
        sim.step();
        const battery = sim.batteries[0];
        const deposit = sim.deposits[0];
        await run(sim, 2);
        for (const guard of battery.guns) {
          const dx = guard.x - deposit.x;
          const dy = guard.y - deposit.y;
          expect(Math.hypot(dx, dy)).toBeCloseTo(sim.tuning.depositReach, 6);
          // Square to the way to the station.
          expect(dx * (sim.station.x - deposit.x) + dy * (sim.station.y - deposit.y)).toBeCloseTo(0, 3);
        }
        sim.tuning.depositFree = false;
        sim.tuning.guardsDepositFree = false;
        sim.step();
        sim.step();
        expect(sim.batteries).toHaveLength(0);
      });
    });
  });

  describe("field deposit", () => {
    // These count ore against a bay's whole room, as it was before ammo boxes took some of it.
    let restore = () => {};
    beforeAll(() => (restore = gunsFireFreely()));
    afterAll(() => restore());
    function depositWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      const sim = arena({
        haulers: false,
        depositFree: true,
        depositGap: 300,
        depositReach: 150,
        depositCapacity: 300,
        depositPays: 3,
        depositSells: 7,
        depositDropChance: 0,
        stationStartCredits: 1000,
        ...extra,
      });
      sim.step();
      return sim;
    }

    describe("carrying", () => {
      const moving = { fieldOrbitPeriod: 600, orbitPeriod: 300 };

      it("carries a ship inside its ring along with it", async () => {
        const sim = depositWorld(moving);
        const deposit = sim.deposits[0];
        const startX = deposit.x;
        const startY = deposit.y;
        moveTo(sim.ship, deposit.x + 50, deposit.y);
        await run(sim, 5, () => false);
        expect(Math.hypot(deposit.x - startX, deposit.y - startY)).toBeGreaterThan(10);
        expect(sim.ship.x - deposit.x).toBeCloseTo(50, 6);
        expect(sim.ship.y - deposit.y).toBeCloseTo(0, 6);
        expect(sim.ship.frame).toBe(deposit);
        expect(sim.ship.frameShare).toBe(1);
      });

      const kits = [[], ["reverse"], ["strafe"], ["reverse", "strafe"]] as const;
      /** How far the ship slides against the deposit in ten seconds after its order is done. */
      async function driftAfter(sim: Sim): Promise<number> {
        const deposit = sim.deposits[0];
        const dx = sim.ship.x - deposit.x;
        const dy = sim.ship.y - deposit.y;
        await run(sim, 10, () => false);
        return Math.hypot(sim.ship.x - deposit.x - dx, sim.ship.y - deposit.y - dy);
      }

      it("a stop inside it trims away the last of the speed with real thrusters, at part throttle", async () => {
        for (const kit of kits) {
          const sim = depositWorld(moving);
          const deposit = sim.deposits[0];
          const { ship } = sim;
          sim.devSet(ship, "clickMove", true);
          for (const part of kit) sim.devSet(ship, part, true);
          moveTo(ship, deposit.x + 20, deposit.y);
          ship.vx = 30;
          ship.px = ship.x - 30 * TICK;
          expect(sim.orderStop()).toBe(true);
          let trims = 0;
          await run(sim, 30, () => {
            if (sim.clickPilot.task !== "settling") return false;
            for (const level of ship.firing.values()) if (level > 0 && level < 1) trims++;
            return false;
          });
          expect(sim.clickPilot.active, kit.join()).toBe(false);
          expect(trims, kit.join()).toBeGreaterThan(0);
          expect(sim.depositAt()).toBe(deposit);
          expect(await driftAfter(sim), kit.join()).toBeLessThan(0.05);
        }
      });

      it("a move and stop ends on its spot, at rest, with or without side thrusters", async () => {
        for (const kit of kits) {
          const sim = depositWorld(moving);
          const deposit = sim.deposits[0];
          const { ship } = sim;
          sim.devSet(ship, "clickMove", true);
          for (const part of kit) sim.devSet(ship, part, true);
          moveTo(ship, deposit.x - 80, deposit.y);
          expect(sim.orderMove(deposit.x + 60, deposit.y + 30)).toBe(true);
          await run(sim, 30, () => false);
          expect(sim.clickPilot.active, kit.join()).toBe(false);
          // The spot rides along with the deposit from the moment it's ordered. A ship that
          // has to turn around to brake lands within a wider circle.
          const circle = kit.some((part) => part === "strafe") ? 1 : 2.5;
          expect(Math.hypot(ship.x - deposit.x - 60, ship.y - deposit.y - 30), kit.join()).toBeLessThan(circle);
          expect(await driftAfter(sim), kit.join()).toBeLessThan(0.05);
        }
      });

      it("leaves a ship outside its ring to the POIs", async () => {
        const sim = depositWorld(moving);
        const deposit = sim.deposits[0];
        moveTo(sim.ship, deposit.x + sim.tuning.depositReach + 20, deposit.y);
        sim.step();
        expect(sim.ship.frame).not.toBe(deposit);
      });
    });

    function moveTo(ship: Sim["ship"], x: number, y: number): void {
      ship.x = x;
      ship.y = y;
      ship.px = x;
      ship.py = y;
      ship.vx = 0;
      ship.vy = 0;
    }

    it("stands just outside the field on the station's side, and goes with the switch", async () => {
      const sim = depositWorld();
      const deposit = sim.deposits[0];
      const { field, station } = sim;
      expect(Math.hypot(deposit.x - field.x, deposit.y - field.y)).toBeCloseTo(field.reach + 300, 3);
      expect(Math.hypot(deposit.x - station.x, deposit.y - station.y)).toBeLessThan(Math.hypot(field.x - station.x, field.y - station.y));
      sim.tuning.depositFree = false;
      sim.step();
      expect(sim.deposits).toHaveLength(0);
    });

    it("every credit and ore traces through a drop, a purchase and the station", async () => {
      const sim = depositWorld();
      const deposit = sim.deposits[0];
      moveTo(sim.ship, deposit.x, deposit.y);
      sim.setOre(sim.ship, 10);
      sim.ship.credits = 100;
      const stationBefore = sim.bases[0].account.credits;
      expect(sim.sellToDeposit(sim.ship, deposit)).toBe(10);
      expect(sim.ship.credits).toBe(130);
      expect(sim.oreCount(deposit.ore)).toBe(10);
      expect(sim.bases[0].account.credits).toBe(stationBefore - 30);
      expect(sim.buyFromDeposit(sim.ship, deposit)).toBe(10);
      expect(sim.oreIn(sim.ship)).toBe(10);
      expect(sim.ship.credits).toBe(60);
      expect(sim.oreCount(deposit.ore)).toBe(0);
      expect(sim.bases[0].account.credits).toBe(stationBefore + 40);
    });

    it("only takes what fits, only sells what you can pay for, and only in reach", async () => {
      const sim = depositWorld({ depositCapacity: 5 });
      const deposit = sim.deposits[0];
      moveTo(sim.ship, deposit.x, deposit.y);
      sim.setOre(sim.ship, 8);
      expect(sim.sellToDeposit(sim.ship, deposit)).toBe(5);
      expect(sim.oreIn(sim.ship)).toBe(3);
      expect(sim.sellToDeposit(sim.ship, deposit)).toBe(0);
      sim.ship.credits = 15;
      expect(sim.buyFromDeposit(sim.ship, deposit)).toBe(2);
      moveTo(sim.ship, deposit.x + 500, deposit.y);
      sim.ship.credits = 1000;
      expect(sim.buyFromDeposit(sim.ship, deposit)).toBe(0);
      sim.setOre(sim.ship, 1);
      expect(sim.sellToDeposit(sim.ship, deposit)).toBe(0);
    });

    /** A traffic ship with a load, out in the middle of the field. */
    function loaded(sim: Sim, ore: number): Sim["traffic"][number] {
      const pilot = sim.traffic[0];
      moveTo(pilot.ship, sim.field.x, sim.field.y);
      sim.setOre(pilot.ship, ore);
      return pilot;
    }

    async function run(sim: Sim, seconds: number, done: () => boolean): Promise<void> {
      for (let i = 0; i < Math.round(seconds / TICK) && !done(); i++) {
        sim.step();
        sim.events.length = 0;
        await breatheNow(i);
      }
    }

    it("traffic that chooses to save the trip drops its load and goes back to work", async () => {
      const sim = depositWorld({ trafficRacers: 1, depositDropChance: 1, chatter: false });
      const pilot = loaded(sim, LOAD);
      await run(sim, 200, () => sim.oreCount(sim.deposits[0].ore) > 0);
      expect(sim.oreCount(sim.deposits[0].ore)).toBe(LOAD);
      expect(sim.oreIn(pilot.ship)).toBe(0);
      expect(pilot.ship.credits).toBeGreaterThanOrEqual(LOAD * 3);
    }, SLOW);

    it("traffic flies a full load home if it doesn't choose the deposit", async () => {
      const sim = depositWorld({ trafficRacers: 1, chatter: false });
      const pilot = loaded(sim, LOAD);
      await run(sim, 300, () => pilot.ship.trips > 0);
      expect(pilot.ship.trips).toBe(1);
      expect(sim.oreCount(sim.deposits[0].ore)).toBe(0);
    }, SLOW);

    it("a badly damaged ship takes its load to the station it's going to for repairs", async () => {
      const sim = depositWorld({ trafficRacers: 1, depositDropChance: 1, chatter: false });
      const pilot = loaded(sim, LOAD);
      pilot.ship.hull = 10;
      await run(sim, 300, () => pilot.ship.trips > 0);
      expect(pilot.ship.trips).toBe(1);
      expect(sim.oreCount(sim.deposits[0].ore)).toBe(0);
    }, SLOW);

    it("a full deposit sends the load on to the station", async () => {
      const sim = depositWorld({ trafficRacers: 1, depositDropChance: 1, depositCapacity: 2, chatter: false });
      sim.deposits[0].ore = new Map([["ore", 2]]);
      const pilot = loaded(sim, LOAD);
      await run(sim, 300, () => pilot.ship.trips > 0);
      expect(pilot.ship.trips).toBe(1);
      expect(sim.oreCount(sim.deposits[0].ore)).toBe(2);
    }, SLOW);
  });

  describe("lane haulers", () => {
    /** Home and a supplier with an ore factory 20,000 out, a lane between them, and real goods quotes. */
    function laneWorld(extra: Partial<typeof SOLO & Home> = {}): Sim {
      const sim = withSupplier(
        // Credits enough for a load: a station pays for ore only out of what it holds (starter-system-plan step 4).
        arena({ haulers: true, haulerLoadRate: 10, stationStartOre: 0, stationStartParts: 0, stationStartCredits: 100000, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull, ...extra }),
      );
      sim.setLanes([{ id: "l1", stops: [sim.bases[0].id, sim.bases[1].id], haulers: 1 }]);
      // Both ends hold the same ammo, so it's nothing worth carrying either way.
      for (const base of sim.bases) base.stock.set("ammo" as PartId, 30);
      return sim;
    }

    it("is a ship of the hauler hull, on its own account, docked at its first end", async () => {
      const sim = laneWorld();
      sim.step();
      expect(sim.laneHaulers).toHaveLength(1);
      const { ship } = sim.laneHaulers[0];
      expect(ship.model).toBe("hauler");
      expect(sim.accountOf(ship)).toBe(ship);
      expect(sim.dockedAt(ship)).toBe(sim.bases[0].body);
      expect(sim.ships).toContain(ship);
    });

    it("waits at its end with nothing worth carrying either way, and asks again after a while", async () => {
      const sim = laneWorld();
      sim.step();
      const hauler = sim.laneHaulers[0];
      expect(hauler.idle).toBe(true);
      expect(hauler.task).toBe("waiting");
      expect(hauler.ship.credits).toBe(DEFAULTS.laneStartCredits);
      await run(sim, DEFAULTS.laneWait / 2);
      expect(sim.dockedAt(hauler.ship)).toBe(sim.bases[0].body);
      // Ore piles up at home: worth taking to the supplier's factory now.
      sim.bases[0].ore.set("ore" as PartId, 3 * DEFAULTS.oreTarget);
      await run(sim, DEFAULTS.laneWait);
      expect(hauler.idle).toBe(false);
      expect(hauler.items.get("ore" as PartId) ?? 0).toBeGreaterThan(0);
    });

    it("flies its load to the other end, docks there and sells it for more than it paid", async () => {
      const sim = laneWorld();
      sim.bases[0].ore.set("ore" as PartId, 3 * DEFAULTS.oreTarget);
      sim.step();
      const hauler = sim.laneHaulers[0];
      const paid = DEFAULTS.laneStartCredits - hauler.ship.credits;
      expect(paid).toBeGreaterThan(0);
      for (let i = 0; i < 300 / TICK && !(hauler.bound === sim.bases[1].id && hauler.traded); i++) {
        sim.step();
        sim.events.length = 0;
      }
      expect(sim.dockedAt(hauler.ship)).toBe(sim.bases[1].body);
      expect(hauler.items.get("ore" as PartId) ?? 0).toBe(0);
      expect(hauler.ship.credits).toBeGreaterThan(DEFAULTS.laneStartCredits);
      expect(sim.oreCount(sim.bases[1].ore)).toBeGreaterThan(0);
    }, SLOW);
  });

  describe("the money loop", () => {
    const ore =(x: number, y: number) => ({ x, y, px: x, py: y, vx: 0, vy: 0, kind: 0, item: "ore" as PartId, wear: 0, count: 1 });

    function shoot(sim: Sim, ship: Sim["ship"], from: Sim["ship"]): void {
      sim.shots.push({
        x: ship.x - 30,
        y: ship.y,
        px: ship.x - 30,
        py: ship.y,
        vx: ship.vx + 800,
        vy: ship.vy,
        life: 1,
        precise: false,
        from,
      });
    }

    function traffic(extra: Partial<typeof SOLO & Home> = {}): Sim {
      return arena({ trafficRacers: 1, rebuildCost: 300, ...extra });
    }

    /** Every NPC pod flies in to its station (`docs/starter-system-plan.md`, step 10), then a tick for the rebuild. */
    function podsIn(sim: Sim): void {
      for (let i = 0; i < Math.round(300 / TICK) && sim.pods.length > 0; i++) sim.step();
      expect(sim.pods).toEqual([]);
      sim.step();
    }

    async function wreck(sim: Sim, ship: Sim["ship"]): Promise<void> {
      pin(ship, 0, 0);
      ship.hull = 1;
      shoot(sim, ship, sim.ship);
      await run(sim, 0.2);
    }

    it("a wreck's cargo stays where it died", async () => {
      const sim = traffic();
      const { ship } = sim.traffic[0];
      ship.credits = 300;
      sim.setOre(ship, 4);
      await wreck(sim, ship);
      expect(sim.oreIn(ship)).toBe(0);
      expect(sim.ores.length).toBe(4);
      for (const piece of sim.ores) expect(Math.hypot(piece.x, piece.y)).toBeLessThan(100);
    });

    it("traffic that can pay is rebuilt and charged, once its pod is home and not before", async () => {
      const sim = traffic();
      const { ship } = sim.traffic[0];
      ship.credits = sim.hullPrice(ship.model) + 200;
      await wreck(sim, ship);
      // Its pod is on the way: nothing is rebuilt yet.
      expect(sim.traffic.length).toBe(0);
      expect(sim.pods).toHaveLength(1);
      expect(sim.pods[0].base).toBe(ship.home ?? sim.nearestBase(ship.x, ship.y, true).id);
      podsIn(sim);
      expect(sim.traffic.length).toBe(1);
      const rebuilt = sim.traffic[0].ship;
      expect(rebuilt.credits).toBe(200);
      expect(rebuilt.hull).toBe(MAX_HULL);
      expect(sim.isDocked(rebuilt)).toBe(true);
    });

    it("a rebuilt traffic ship spends the yard's parts A, as any service does", async () => {
      const sim = traffic();
      const { ship } = sim.traffic[0];
      const yard = sim.nearestBase(ship.x, ship.y, true);
      const before = sim.stockOf(yard, PLAIN_PART);
      ship.credits = sim.hullPrice(ship.model);
      await wreck(sim, ship);
      podsIn(sim);
      expect(sim.traffic.length).toBe(1);
      // The hull's worth in parts A, at 20 credits of service a part.
      expect(before - sim.stockOf(yard, PLAIN_PART)).toBe(Math.floor(sim.hullPrice(ship.model) / 20));
    });

    it("traffic that can't pay is rebuilt all the same, into debt", async () => {
      // `docs/starter-system-plan.md`, step 7: the ship pays its rebuild out of its own account.
      const sim = traffic();
      const { ship } = sim.traffic[0];
      const yard = sim.nearestBase(ship.x, ship.y, true);
      const before = yard.account.credits;
      ship.credits = 100;
      await wreck(sim, ship);
      podsIn(sim);
      expect(sim.traffic.length).toBe(1);
      expect(sim.traffic[0].ship.credits).toBe(100 - sim.hullPrice(ship.model));
      expect(yard.account.credits).toBe(before + sim.hullPrice(ship.model));
    });

    it("a regular whose ship is gone for good keeps who they are and their meetings, shipless", async () => {
      const sim = traffic();
      const { ship } = sim.traffic[0];
      // A yard with no parts: the ship waits there to be rebuilt, gone from the world meanwhile.
      for (const base of sim.bases) base.stock.set(PLAIN_PART, 0);
      sim.chatter.nameOf(sim, ship);
      const [gus] = sim.regulars!;
      expect(gus.ship).toBe(ship);
      gus.meetings = 4;
      await wreck(sim, ship);
      expect(sim.traffic.length).toBe(0);
      expect(gus).toMatchObject({ voice: "gus", ship: null, meetings: 4 });
    });

    it("a player's drone is gone if the player can't pay", async () => {
      const sim = arena({ rebuildCost: 300, dronePrice: 100, droneLimit: 5 });
      placeInDock(sim, sim.ship);
      sim.ship.credits = 100;
      const drone = sim.buyDrone(sim.ship)!;
      await wreck(sim, drone.ship);
      expect(sim.drones.length).toBe(0);
    });

    it("the player still rebuilds on credit", async () => {
      const sim = arena({ rebuildCost: 300 });
      sim.ship.hull = 1;
      shoot(sim, sim.ship, sim.ship);
      sim.shots[0].from = sim.fighters[0]?.ship ?? ({} as Sim["ship"]);
      await run(sim, 0.2);
      expect(sim.ship.wrecks).toBe(1);
      expect(sim.ship.credits).toBe(-sim.hullPrice(sim.ship.model));
    });

    it("once the wreck has played out, the station says what the new ship cost and that the record is clean", async () => {
      const sim = arena({ rebuildCost: 300 });
      pin(sim.ship, sim.station.x + 3000, sim.station.y);
      sim.ship.hull = 1;
      sim.ship.marked = true;
      shoot(sim, sim.ship, { ...sim.ship });
      const said: string[] = [];
      for (let i = 0; i < Math.round(4 / TICK); i++) {
        sim.step();
        for (const event of sim.events) if (event.type === "chatter") said.push(event.text);
        sim.events.length = 0;
      }
      expect(sim.ship.wrecks).toBe(1);
      expect(said).toContain(`We've rebuilt your ship. That's ${sim.hullPrice(sim.ship.model)} credits. Fresh hull, clean record.`);
    });

    it("the player's rebuilt ship starts in the dock, safe from what wrecked it", async () => {
      const sim = arena();
      pin(sim.ship, sim.station.x + 3000, sim.station.y);
      sim.ship.hull = 1;
      shoot(sim, sim.ship, { ...sim.ship });
      await run(sim, 0.2);
      expect(sim.ship.wrecks).toBe(1);
      expect(sim.isDocked()).toBe(true);
    });

    it("a pirate is rebuilt from its base's money until the money runs out", async () => {
      const sim = arena({ pirates: 1, pirateLimit: 1, rebuildCost: 300 });
      const { ship } = sim.fighters[0];
      sim.pirateCredits = sim.hullPrice(ship.model);
      await wreck(sim, ship);
      expect(sim.fighters.length).toBe(1);
      expect(sim.pirateCredits).toBe(0);
      await wreck(sim, ship);
      expect(sim.fighters.length).toBe(0);
    });

    it("the base builds pirates from money beyond its reserve, up to its cap", async () => {
      const sim = arena({
        pirates: 1,
        pirateLimit: 2,
        defenderPrice: 500,
        pirateReserve: 400,
        pirateStartCredits: 899,
      });
      sim.step();
      expect(sim.fighters.length).toBe(1);
      sim.pirateCredits = 900;
      sim.step();
      expect(sim.fighters.length).toBe(2);
      expect(sim.fighters[1].ship.faction).toBe("pirate");
      expect(sim.pirateCredits).toBe(400);
      sim.pirateCredits = 10000;
      sim.step();
      expect(sim.fighters.length).toBe(2);
    });

    it("pirates leave each other alone", async () => {
      const sim = arena({ pirates: 2 });
      const [one, two] = sim.fighters;
      one.ship.angle = 0;
      pin(two.ship, one.ship.x + 500, one.ship.y);
      expect(one.sees(sim, two.ship)).toBe(true);
      await run(sim, 0.1);
      expect(one.task).not.toBe("attacking");
    });

    it("a pirate repairs with its base's money, and the station's parts are left alone", async () => {
      const sim = arena({
        pirates: 1,
        pirateLimit: 1,
        repairCost: 2,
        pirateStartCredits: 3,
        stationStartParts: 7,
      });
      const pilot = sim.fighters[0];
      pilot.ship.hull = 50;
      expect(sim.canRepair(pilot.ship)).toBe(true);
      await run(sim, 0.5);
      expect(sim.pirateCredits).toBeLessThan(2);
      expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBe(7);
    });

    it("a pirate with nothing to hunt mines rocks and takes the ore to its base", async () => {
      const sim = arena({
        pirates: 1,
        pirateLimit: 1,
        pirateStartOre: 0,
        visionAngle: 0,
        rockCount: 20,
        fieldRadius: 1200,
      });
      const pilot = sim.fighters[0];
      const tasks = new Set<string>();
      let ticks = 0;
      while (sim.oreCount(sim.pirateOre) < 2 && ticks < Math.round(600 / TICK)) {
        sim.step();
        sim.events.length = 0;
        tasks.add(pilot.task);
        ticks++;
      }
      expect(tasks.has("mining")).toBe(true);
      expect(sim.oreCount(sim.pirateOre)).toBeGreaterThanOrEqual(2);
    }, SLOW);

    it("a defender with nothing to hunt doesn't mine", async () => {
      const sim = arena({ defenders: 1, visionAngle: 0, rockCount: 20 });
      const pilot = sim.fighters[0];
      await run(sim, 5);
      expect(pilot.task).toBe("patrolling");
    });

    it("a pirate collects loose ore with no target and sells it into its base's pile", async () => {
      const sim = arena({ pirates: 1, pirateStartOre: 0 });
      const pilot = sim.fighters[0];
      const { ship } = pilot;
      sim.ores.push(ore(ship.x + 300, ship.y));
      await run(sim, 1);
      expect(pilot.task).toBe("gathering");
      let ticks = 0;
      while (sim.oreCount(sim.pirateOre) === 0 && ticks < Math.round(120 / TICK)) {
        sim.step();
        ticks++;
      }
      expect(sim.oreCount(sim.pirateOre)).toBe(1);
      expect(ship.credits).toBe(0);
      expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBe(SOLO.stationStartParts);
      expect(sim.bases[0].account.credits).toBe(DEFAULTS.stationStartCredits);
    }, SLOW);

    it("a defender brings ore home to the station's pile and is paid for it, out of its own account", async () => {
      // `docs/starter-system-plan.md`, step 7: a defender's money is its own, not its station's.
      const price = 1000;
      const sim = arena({ defenders: 1, stationStartCredits: price, stationStartOre: 0 });
      const { ship } = sim.fighters[0];
      expect(sim.accountOf(ship)).toBe(ship);
      const credits = ship.credits;
      sim.ores.push(ore(ship.x + 800, ship.y + 800));
      let ticks = 0;
      while (sim.oreCount(sim.bases[0].ore) === 0 && ticks < Math.round(120 / TICK)) {
        sim.step();
        ticks++;
      }
      expect(sim.oreCount(sim.bases[0].ore)).toBe(1);
      expect(ship.credits).toBeGreaterThan(credits);
      expect(sim.bases[0].account.credits).toBeLessThan(price);
    }, SLOW);

    it("selling ore adds to the pile and takes credits from the station, only as far as it has them", async () => {
      const sim = traffic({ stationStartOre: 0, stationStartCredits: 0 });
      const { ship } = sim.traffic[0];
      placeInDock(sim, ship);
      sim.setOre(ship, 3);
      // With nothing to pay with, it buys none (starter-system-plan step 4).
      await run(sim, 1);
      expect(sim.oreCount(sim.bases[0].ore)).toBe(0);
      expect(ship.credits).toBe(0);
      sim.bases[0].account.credits = 3 * sim.plainOrePrice();
      await run(sim, 1);
      expect(sim.oreCount(sim.bases[0].ore)).toBe(3);
      expect(ship.credits).toBe(3 * sim.plainOrePrice());
      expect(sim.bases[0].account.credits).toBe(0);
    });

    describe("the station's ore", () => {
      /** Ore goes 1 to 20 credits of service, so 500 credits is 25 ore and 300 is 15. */
      const STOCK = {
        serviceCreditsPerPart: 20,
        defenderPrice: 500,
        rebuildCost: 300,
        stationReserveParts: 20,
        stationStartParts: 0,
      };

      it("builds no defenders from nothing, whatever its ore: lost traffic comes back as itself", async () => {
        const sim = traffic({ ...STOCK, stationStartParts: 5000 });
        sim.step();
        expect(sim.fighters.length).toBe(0);
        await wreck(sim, sim.traffic[0].ship);
        podsIn(sim);
        await run(sim, 1);
        expect(sim.fighters.length).toBe(0);
        expect(sim.traffic.length).toBe(1);
      });

      it("a defender gets no second one while nothing is lost, and only one while something is", async () => {
        const sim = traffic({ ...STOCK, defenders: 1, trafficRacers: 2, stationStartParts: 5000 });
        sim.step();
        expect(sim.fighters.length).toBe(1);
        await wreck(sim, sim.traffic[0].ship);
        podsIn(sim);
        await run(sim, 1);
        expect(sim.fighters.length).toBe(1);
        expect(sim.traffic.length).toBe(2);
      });

      it("a wrecked defender is rebuilt on its own, with no lost traffic waiting, and pays for it", async () => {
        // `docs/starter-system-plan.md`, step 7.
        const sim = traffic({ ...STOCK, defenders: 1, stationStartParts: 5000 });
        const defender = sim.fighters[0].ship;
        defender.credits = 200;
        const before = sim.bases[0].account.credits;
        await wreck(sim, defender);
        // Its pod is on the way home: no defender yet.
        expect(sim.fighters.filter((pilot) => pilot.ship.faction === "defender")).toHaveLength(0);
        podsIn(sim);
        await run(sim, 1);
        expect(sim.traffic.length).toBe(1);
        const rebuilt = sim.fighters.filter((pilot) => pilot.ship.faction === "defender").map((pilot) => pilot.ship);
        expect(rebuilt).toHaveLength(1);
        expect(rebuilt[0].home).toBe(sim.bases[0].id);
        expect(rebuilt[0].credits).toBe(200 - STOCK.defenderPrice);
        expect(sim.bases[0].account.credits).toBeGreaterThanOrEqual(before + STOCK.defenderPrice);
      });

      it("traffic waits for its rebuild when the pile is empty, with its account, but the player doesn't", async () => {
        const sim = traffic({ ...STOCK });
        const { ship } = sim.traffic[0];
        ship.credits = 1000;
        await wreck(sim, ship);
        podsIn(sim);
        expect(sim.traffic.length).toBe(0);
        expect(sim.bases[0].lostTraffic.map(({ model, credits }) => ({ model, credits }))).toEqual([{ model: "racer", credits: 1000 }]);
        sim.ship.hull = 1;
        shoot(sim, sim.ship, { ...sim.ship });
        await run(sim, 0.2);
        expect(sim.ship.wrecks).toBe(1);
        expect(sim.ship.credits).toBe(-sim.hullPrice(sim.ship.model));
        expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBe(0);
      });

      it("parts bring the lost traffic back, and the ship pays for it into debt", async () => {
        // A frame that makes a racer 1,400 credits: 70 parts A, at 20 credits of service a part.
        const sim = traffic({ ...STOCK, rebuildCost: 330 });
        expect(sim.hullPrice("racer")).toBe(1400);
        sim.traffic[0].ship.credits = 100;
        await wreck(sim, sim.traffic[0].ship);
        podsIn(sim);
        expect(sim.fighters.length).toBe(0);
        expect(sim.traffic.length).toBe(0);

        // Not enough beyond the reserve: it waits.
        sim.bases[0].stock.set(PLAIN_PART, 45);
        sim.step();
        expect(sim.traffic.length).toBe(0);

        const before = sim.bases[0].account.credits;
        sim.bases[0].stock.set(PLAIN_PART, 90);
        sim.step();
        expect(sim.traffic.map((pilot) => pilot.ship.model)).toEqual(["racer"]);
        expect(sim.isDocked(sim.traffic[0].ship)).toBe(true);
        expect(sim.bases[0].lostTraffic).toEqual([]);
        expect(sim.stockOf(sim.bases[0], PLAIN_PART)).toBe(20);
        expect(sim.traffic[0].ship.credits).toBe(100 - 1400);
        expect(sim.bases[0].account.credits).toBe(before + 1400);
        // The fighters are none the more for it: no defender from nothing.
        expect(sim.fighters.length).toBe(0);
      });

      it("a station out of parts is revived once a lane hauler brings it parts", async () => {
        const sim = traffic({
          ...STOCK,
          stationStartOre: 0,
          stationStartCredits: -2000,
          haulers: true,
          haulerLoadRate: 10,
          stationPartsTarget: 100,
          quoteEmpty: DEFAULTS.quoteEmpty,
          quoteFull: DEFAULTS.quoteFull,
        });
        // The parts come from a station that has them, over a lane.
        withSupplier(sim);
        sim.stockItem(sim.bases[1], PLAIN_PART, 500);
        await wreck(sim, sim.traffic[0].ship);
        placeInDock(sim, sim.ship);
        await run(sim, 3, () => placeInDock(sim, sim.ship));
        expect(sim.traffic.length).toBe(0);
        sim.setLanes([{ id: "l1", stops: [sim.bases[1].id, sim.bases[0].id], haulers: 1 }]);
        await run(sim, 400, () => placeInDock(sim, sim.ship));
        // The lost ship comes back, and no defender from nothing (`docs/starter-system-plan.md`, step 7).
        expect(sim.traffic.length).toBe(1);
        expect(sim.fighters.length).toBe(0);
      }, SLOW);

      it("repairs use parts, stop when they run out, and start again when more arrive", async () => {
        const sim = arena({ ...STOCK, repairCost: 2, stationStartParts: 1, repairSpeed: 100 });
        placeInDock(sim, sim.ship);
        sim.ship.hull = 50;
        sim.ship.credits = 1000;
        await run(sim, 2, () => placeInDock(sim, sim.ship));
        expect(sim.ship.hull).toBeGreaterThanOrEqual(59);
        expect(sim.ship.hull).toBeLessThanOrEqual(60);
        expect(sim.canRepair(sim.ship)).toBe(false);
        sim.bases[0].stock.set(PLAIN_PART, 100);
        await run(sim, 2, () => placeInDock(sim, sim.ship));
        expect(sim.ship.hull).toBe(100);
      });

      it("a part needs ore in the pile, and selling it back puts it whole in the store", async () => {
        const sim = arena({ ...STOCK, stationReserveParts: Infinity });
        placeInDock(sim, sim.ship);
        sim.ship.credits = 10000;
        const id = "reverse";
        // Its recipe's parts, exactly: the sale takes them all.
        const inputs = recipeFor(id)!.inputs;
        for (const each of inputs) sim.bases[0].stock.set(each.item as PartId, each.n);
        expect(buyNow(sim, sim.ship, id)).toBe(true);
        for (const each of inputs) expect(sim.stockOf(sim.bases[0], each.item as PartId)).toBe(0);
        expect(sim.sellPart(sim.ship, id)).toBe(true);
        for (const each of inputs) expect(sim.stockOf(sim.bases[0], each.item as PartId)).toBe(0);
        expect(sim.stockOf(sim.bases[0], id)).toBe(1);
      });

      it("a damaged ship doesn't wait in the dock for ore that may never come", async () => {
        const sim = homeSim(1, { ...SOLO, ...STOCK, testDrones: 0, trafficRacers: 1, repairCost: 2 });
        const pilot = sim.traffic[0];
        placeInDock(sim, pilot.ship);
        pilot.ship.hull = 10;
        pilot.ship.credits = 1000;
        await run(sim, 20);
        expect(sim.isDocked(pilot.ship)).toBe(false);
      }, SLOW);
    });

    it("a kill for good leaves its cargo and the pirate carries on", async () => {
      const sim = arena({ pirates: 1, trafficRacers: 1, rebuildCost: 300 });
      const pirate = sim.fighters[0].ship;
      const prey = sim.traffic[0].ship;
      pirate.angle = 0;
      pin(prey, pirate.x + 500, pirate.y);
      sim.setOre(prey, 2);
      // Its yard has no parts, so it isn't rebuilt at once: the kill is plain to see.
      for (const base of sim.bases) base.stock.set(PLAIN_PART, 0);
      for (let i = 0; i < Math.round(30 / TICK) && sim.traffic.length > 0; i++) sim.step();
      expect(sim.traffic.length).toBe(0);
      await run(sim, 2);
      // Whichever pirate picks it up: the base may have sent out another.
      const pirates = sim.fighters.map((each) => each.ship).filter((ship) => ship.faction === "pirate");
      const held = pirates.reduce((sum, ship) => sum + sim.oreIn(ship) + ship.earned / sim.plainOrePrice(), 0);
      expect(sim.ores.length + held).toBe(2);
    }, SLOW);
  });

  it("shots don't hit whoever fired them", async () => {
    const sim = arena();
    sim.controls.fire = true;
    await run(sim, 1);
    expect(sim.ship.damageTaken).toBe(0);
  });
});

describe("click orders", () => {
  /** A floater alone in the world: nothing to shoot it, nothing to trade with, no rocks. */
  function alone(extra: Partial<typeof SOLO & Home> = {}): Sim {
    return homeSim(1, {
      ...SOLO,
      testDrones: 0,
      floaterStart: true,
      chatter: false,
      rockCount: 0,
      rockInflow: 0,
      ...extra,
    });
  }

  /** The ship at rest at a spot in open space, where nothing carries it. */
  function park(ship: Sim["ship"], x: number, y: number, angle = 0): void {
    ship.x = ship.px = x;
    ship.y = ship.py = y;
    ship.vx = ship.vy = 0;
    ship.angle = angle;
    ship.spin = 0;
  }

  /** Plays an order out, and says when it ended and how far the nose turned on the way. */
  function fly(sim: Sim, seconds: number): { ended: number; nose: number } {
    const { ship } = sim;
    let nose = 0;
    let angle = ship.angle;
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      sim.step();
      sim.events.length = 0;
      nose += Math.abs(Math.atan2(Math.sin(ship.angle - angle), Math.cos(ship.angle - angle)));
      angle = ship.angle;
      if (!sim.clickPilot.active) return { ended: i * TICK, nose };
    }
    return { ended: -1, nose };
  }

  it("a hull without side thrusters lands 50 units on, in a few seconds, without tumbling", async () => {
    const sim = alone();
    const { ship } = sim;
    park(ship, 40000, 40000, Math.PI / 3);
    sim.step();
    expect(sim.orderMove(40050, 40000)).toBe(true);
    const { ended, nose } = fly(sim, 20);
    // It finishes, where the old ease stood for twenty to forty seconds and never quite did.
    expect(ended).toBeGreaterThan(0);
    expect(ended).toBeLessThan(15);
    // At rest, near enough for a hull that can't hover: inside the ship's own size.
    expect(Math.hypot(ship.x - 40050, ship.y - 40000)).toBeLessThan(SHIP_RADIUS);
    expect(Math.hypot(ship.vx, ship.vy)).toBeLessThan(1);
    // One turn round to brake, and no hunting: the old way swung the nose through 600 degrees
    // and more, a flicker of the correction at a time.
    expect((nose * 180) / Math.PI).toBeLessThan(360);
  }, SLOW);

  it("a hull with side thrusters still lands on the spot itself", async () => {
    const sim = alone();
    const { ship } = sim;
    sim.devSet(ship, "strafe", true);
    sim.devSet(ship, "reverse", true);
    park(ship, 40000, 40000, Math.PI / 3);
    sim.step();
    expect(sim.orderMove(40050, 40000)).toBe(true);
    const { ended } = fly(sim, 20);
    expect(ended).toBeGreaterThan(0);
    expect(Math.hypot(ship.x - 40050, ship.y - 40000)).toBeLessThan(0.5);
    expect(Math.hypot(ship.vx, ship.vy)).toBeLessThan(1);
  }, SLOW);

  it("a strong reverse takes a short move backwards without turning round", async () => {
    const sim = alone();
    const { ship } = sim;
    sim.devSet(ship, "reverse", true);
    park(ship, 40000, 40000, 0);
    sim.step();
    expect(sim.orderMove(39940, 40000)).toBe(true);
    const { ended, nose } = fly(sim, 20);
    expect(ended).toBeGreaterThan(0);
    // It never turns round for it: a third of a turn is more than the reverse needs.
    expect(nose).toBeLessThan(1);
    expect(Math.hypot(ship.x - 39940, ship.y - 40000)).toBeLessThan(10);
    expect(Math.hypot(ship.vx, ship.vy)).toBeLessThan(1);
  }, SLOW);

  it("with nothing but the main, the same move backwards turns the nose round and burns instead", async () => {
    const sim = alone();
    const { ship } = sim;
    park(ship, 40000, 40000, 0);
    sim.step();
    expect(sim.orderMove(39940, 40000)).toBe(true);
    const { ended, nose } = fly(sim, 20);
    expect(ended).toBeGreaterThan(0);
    // A half turn and more: the nose goes round to burn against the way it wants to go.
    expect(nose).toBeGreaterThan(Math.PI);
    expect(Math.hypot(ship.x - 39940, ship.y - 40000)).toBeLessThan(10);
  }, SLOW);

  it("with side thrusters, a diagonal move slides while the nose comes round", async () => {
    const sim = alone();
    const { ship } = sim;
    sim.devSet(ship, "strafe", true);
    park(ship, 40000, 40000, 0);
    sim.step();
    // Mostly ahead, a little to the side: the nose still has to come round to it.
    expect(sim.orderMove(40400, 40150)).toBe(true);
    let slid = 0;
    let turned = 0;
    for (let i = 0; i < Math.round(20 / TICK); i++) {
      sim.step();
      const turning = Math.abs(ship.spin) > 0.3;
      if (!turning) continue;
      turned++;
      if (ship.firing.has("thrusterStrafeRight") || ship.firing.has("thrusterStrafeLeft")) slid++;
    }
    expect(turned).toBeGreaterThan(0);
    expect(slid).toBeGreaterThan(0);
  }, SLOW);

  /** The fastest the same long move goes with a given top speed and relative speed pick. */
  function fastest(topSpeed: string, relative = "60"): number {
    const sim = alone();
    const { ship } = sim;
    sim.devSet(ship, "clickMove", true);
    park(ship, 40000, 40000, 0);
    sim.step();
    expect(sim.setTweak(ship, "clickMove", "topSpeed", topSpeed)).toBe(true);
    expect(sim.setTweak(ship, "clickMove", "relativeSpeed", relative)).toBe(true);
    // Far enough that the trip's own rule would coast well past any of the caps.
    expect(sim.orderMoveStraight(80000, 40000)).toBe(true);
    let fastest = 0;
    for (let i = 0; i < Math.round(120 / TICK); i++) {
      sim.step();
      fastest = Math.max(fastest, Math.hypot(ship.vx, ship.vy));
    }
    return fastest;
  }

  it("a top speed of 100 holds a long click move under it, where the trip's own rule would run", async () => {
    expect(fastest("trip")).toBeGreaterThan(200);
    const held = fastest("100");
    expect(held).toBeLessThan(100);
    expect(held).toBeGreaterThan(50);
  }, SLOW);

  it("the relative speed limit sets how much of the top speed a move holds: 60% by default, the limit when asked", async () => {
    // The default is the 60% a flight always held to, so the two rates read as a share of the cap.
    expect(fastest("100")).toBeCloseTo(60, -1);
    expect(fastest("100", "75")).toBeCloseTo(75, -1);
    expect(fastest("100", "40")).toBeCloseTo(40, -1);
    // The whole limit: it stops burning within its tolerance of 100, so just under it.
    const whole = fastest("100", "limit");
    expect(whole).toBeGreaterThan(85);
    expect(whole).toBeLessThan(100);
  }, SLOW);

  it("a top speed of 50 cap that's over the trip's own rule changes nothing", async () => {
    const sim = alone();
    const { ship } = sim;
    sim.devSet(ship, "clickMove", true);
    park(ship, 40000, 40000, 0);
    sim.step();
    expect(sim.setTweak(ship, "clickMove", "topSpeed", "50")).toBe(true);
    // A short move peaks well under 50 at full thrust, so the pick only wastes no time.
    expect(sim.orderMove(40060, 40000)).toBe(true);
    const { ended } = fly(sim, 20);
    expect(ended).toBeGreaterThan(0);
    expect(Math.hypot(ship.x - 40060, ship.y - 40000)).toBeLessThan(SHIP_RADIUS);
  }, SLOW);

  describe("coming home by a click on the berth", () => {
    /** The floater at rest at the field's edge nearest the station, with a hold full of ore. */
    function edge(sim: Sim): void {
      const { field, station } = sim;
      const dx = station.x - field.x;
      const dy = station.y - field.y;
      const out = Math.hypot(dx, dy) || 1;
      park(sim.ship, field.x + (dx / out) * field.reach, field.y + (dy / out) * field.reach, Math.atan2(dy, dx));
      sim.setOre(sim.ship, 100);
      sim.step();
    }

    it("docks at three points of the station's orbit, a click at a time", async () => {
      for (const warm of [0, 300, 600]) {
        const sim = alone();
        sim.warmUp(warm);
        edge(sim);
        let clicks = 0;
        let clicked = -1;
        for (let i = 0; i < Math.round(300 / TICK) && !sim.isDocked(); i++) {
          // The berth rides with the station, so a click on it keeps up as the dock goes
          // round; a player clicks again only when the order has finished and it isn't in.
          if (!sim.clickPilot.active && i * TICK - clicked > 1) {
            const berth = sim.dockPoint(false, sim.station);
            expect(sim.orderMove(berth.x, berth.y), `${warm} s in`).toBe(true);
            clicked = i * TICK;
            clicks++;
          }
          sim.step();
          sim.events.length = 0;
        }
        expect(sim.isDocked(), `${warm} s in`).toBe(true);
        // The settle now finishes what it arrives at, so a second click is rare: this is
        // finding 1 and finding 2 together (docs/dock-click-plan.md).
        expect(clicks, `${warm} s in`).toBeLessThan(4);
      }
    }, SLOW);

    it("a click with no click-to-move is refused, and the order goes when the part does", async () => {
      const racer = homeSim(1, { ...SOLO, testDrones: 0, floaterStart: false });
      expect(racer.ship.parts.has("clickMove")).toBe(false);
      expect(racer.orderMove(racer.station.x, racer.station.y)).toBe(false);
      const sim = alone();
      edge(sim);
      const berth = sim.dockPoint(false, sim.station);
      expect(sim.orderMove(berth.x, berth.y)).toBe(true);
      await run(sim, 2);
      expect(sim.clickPilot.active).toBe(true);
      sim.devSet(sim.ship, "clickMove", false);
      await run(sim, 0.1);
      expect(sim.clickPilot.active).toBe(false);
    });
  });

  describe("the ring round a station, and looking as far ahead as it takes to stop", () => {
    /** A spot `far` from the station's middle, on the side away from its dock. */
    function farSide(sim: Sim, far = 500): void {
      const { station } = sim;
      park(sim.ship, station.x - Math.cos(station.rotation) * far, station.y - Math.sin(station.rotation) * far, station.rotation);
      sim.step();
    }

    /** A spot the station's own axes call `x, y`, in the world. */
    function stationSpot(sim: Sim, x: number, y: number): { x: number; y: number } {
      const { station } = sim;
      const cos = Math.cos(station.rotation);
      const sin = Math.sin(station.rotation);
      return { x: station.x + x * cos - y * sin, y: station.y + x * sin + y * cos };
    }

    /** Where the ship is, in the station's own axes. */
    function localOf(sim: Sim): { x: number; y: number } {
      const { station, ship } = sim;
      const dx = ship.x - station.x;
      const dy = ship.y - station.y;
      const cos = Math.cos(station.rotation);
      const sin = Math.sin(station.rotation);
      return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
    }

    it("comes round the station to its berth from the far side, planner or no planner", async () => {
      for (const planner of [false, true]) {
        for (const warm of [0, 300]) {
          const sim = alone();
          sim.warmUp(warm);
          if (planner) sim.devSet(sim.ship, "clickRoute", true);
          farSide(sim);
          const berth = sim.dockPoint(false, sim.station);
          expect(sim.orderMove(berth.x, berth.y), `${warm} s in`).toBe(true);
          // A player clicks again only when the order has finished and the ship isn't in.
          let clicked = 0;
          for (let i = 0; i < Math.round(60 / TICK) && !sim.isDocked(); i++) {
            if (!sim.clickPilot.active && i * TICK - clicked > 1) {
              const again = sim.dockPoint(false, sim.station);
              expect(sim.orderMove(again.x, again.y), `${warm} s in`).toBe(true);
              clicked = i * TICK;
            }
            sim.step();
            sim.events.length = 0;
          }
          expect(sim.isDocked(), `planner ${planner}, ${warm} s in`).toBe(true);
        }
      }
    }, 120000);

    it("still goes round a station it is only passing", async () => {
      const sim = alone();
      sim.devSet(sim.ship, "clickRoute", true);
      const from = stationSpot(sim, -900, 0);
      const to = stationSpot(sim, 1200, 0);
      park(sim.ship, from.x, from.y, sim.station.rotation);
      sim.step();
      expect(sim.orderMove(to.x, to.y)).toBe(true);
      // How far outside the solid box's own edges it is: negative once it's in the box.
      let shallowest = Infinity;
      for (let i = 0; i < Math.round(90 / TICK); i++) {
        sim.step();
        sim.events.length = 0;
        const local = localOf(sim);
        shallowest = Math.min(shallowest, Math.max(Math.abs(local.x), Math.abs(local.y)) - STATION_HALF);
      }
      expect(shallowest).toBeGreaterThan(0);
      // And it gets past the station rather than settling on its ring.
      expect(localOf(sim).x).toBeGreaterThan(STATION_HALF + DOCK_OFFSET);
    }, SLOW);

    it("stoppingDistance is the inverse of stoppingSpeed, with and without a reverse thruster", async () => {
      for (const reverse of [false, true]) {
        const sim = alone();
        if (reverse) sim.devSet(sim.ship, "reverse", true);
        const probe = new Probe(sim.ship);
        for (const speed of [0, 5, 50, 120, 250]) {
          expect(probe.stopSpeed(sim, probe.stopDistance(sim, speed)), `speed ${speed}`).toBeCloseTo(speed, 6);
        }
        for (const distance of [0, 10, 500, 2600]) {
          expect(probe.stopDistance(sim, probe.stopSpeed(sim, distance)), `distance ${distance}`).toBeCloseTo(distance, 6);
        }
      }
    });

    it("a fast course sees a rock far enough ahead to miss it", async () => {
      const sim = alone();
      const { ship } = sim;
      // Where the game puts it, by the home field: rocks out here belong to the field and
      // drift with it, so the one on the line stays on it.
      const from = { x: ship.x, y: ship.y };
      const to = { x: from.x + 4000, y: from.y };
      sim.devSet(ship, "autopilot", true);
      const rock = sim.makeRock(2, from.x + 900, from.y, 0, 0);
      sim.rocks.push(rock);
      const hull = ship.hull;
      sim.clickPilot.travelTo({ x: to.x, y: to.y, px: to.x, py: to.y }, 0, 0, 0);
      let closest = Infinity;
      let peak = 0;
      for (let i = 0; i < Math.round(40 / TICK); i++) {
        sim.step();
        sim.events.length = 0;
        closest = Math.min(closest, Math.hypot(ship.x - rock.x, ship.y - rock.y));
        peak = Math.max(peak, Math.hypot(ship.vx, ship.vy));
        if (Math.hypot(ship.x - to.x, ship.y - to.y) < 100) break;
      }
      // A course this long does go fast: the rock is past where the old 500 units reached.
      expect(peak).toBeGreaterThan(200);
      expect(closest).toBeGreaterThan(rock.radius + SHIP_RADIUS);
      expect(ship.hull).toBe(hull);
    }, SLOW);

    it("a slow flight sees exactly what it saw before", async () => {
      const sim = alone();
      const probe = new Probe(sim.ship);
      sim.devSet(sim.ship, "clickRoute", true);
      const from = { x: sim.ship.x, y: sim.ship.y };
      probe.moveTo(sim, from.x + 4000, from.y);
      // 50 units a second plans to stop well inside today's 500, so the look ahead is that 500.
      sim.ship.px = sim.ship.x - 50 * TICK;
      const target = probe.target()!;
      expect(probe.heading(sim, target)).toEqual({ x: 1, y: 0 });
      sim.rocks.push(sim.makeRock(2, from.x + 600, from.y, 0, 0));
      expect(probe.heading(sim, target)).toEqual({ x: 1, y: 0 });
    });

    it("a click order with no planner still flies straight", async () => {
      const sim = alone();
      const probe = new Probe(sim.ship);
      const from = { x: sim.ship.x, y: sim.ship.y };
      probe.moveTo(sim, from.x + 4000, from.y);
      sim.rocks.push(sim.makeRock(2, from.x + 900, from.y, 0, 0));
      sim.ship.px = sim.ship.x - 250 * TICK;
      const target = probe.target()!;
      expect(probe.heading(sim, target)).toEqual({ x: 1, y: 0 });
      // With the planner, that same rock comes into sight and the route turns aside.
      sim.devSet(sim.ship, "clickRoute", true);
      expect(probe.heading(sim, target).y).toBeGreaterThan(0.05);
    });
  });
});
