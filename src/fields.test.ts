import { afterEach, describe, expect, it } from "vitest";
import { FIRST_FIELD, homeFields, homeSim } from "./home";
import type { DronePilot } from "./pilot";
import { DEFAULTS } from "./tuning";
import { type FieldSpec, keepOutRadius, type Sim, type SolidBody, TICK } from "./sim";
import { frameMountSpot } from "./frameParts";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

// Long runs never give the worker a turn of the event loop otherwise (see pilot.test.ts).
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** One traffic racer, a first field round a planet, and nothing else going on. */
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
  fieldOrbitRadius: 60000,
  fieldOrbitPeriod: 10800,
  fieldWanderChance: 0,
  fieldLuckSeconds: 0,
  fieldHabitSeconds: 0,
};

const PLANET: SolidBody = {
  name: "Planet",
  kind: "planet",
  radius: 12000,
  surface: "death",
  pullStart: 30000,
  pullFull: 15000,
  pullAccel: 150,
  atmosphere: 13800,
  burnSpeed: 300,
  spinPeriod: 0,
  orbits: [],
};

/**
 * A world with a second field on the first one's orbit, `apart` radians further round now. It goes
 * round once in `period` seconds: the first field's, unless given.
 */
function world(apart: number, tuning: Partial<typeof WORLD> = {}, period = 10800): { sim: Sim; pilot: DronePilot } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  sim.bodies = [PLANET];
  const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / period;
  const second: FieldSpec = {
    id: "second:0",
    name: "Second",
    radius: 3000,
    rocks: 40,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: Infinity,
    carryNone: Infinity,
    rotationPeriod: 0,
    orbits: [{ radius: 60000, period, phase: home + apart, sign: 1 }],
  };
  sim.applyLayout(homeFields(sim, second));
  return { sim, pilot: sim.traffic[0] };
}

/** Puts the traffic ship in the dock with an empty hold and lets it decide where to go. */
function decide(sim: Sim, pilot: DronePilot): string {
  const { ship } = pilot;
  ship.x = ship.px = sim.station.x + DOCK_OFFSET;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
  sim.setOre(ship, 0);
  sim.step();
  // Out of the dock and back, so it decides afresh next time.
  ship.x = ship.px = sim.station.x + 5000;
  sim.step();
  return pilot.working;
}

describe("traffic between fields", () => {
  it("works the first field when the other is a long way round the planet", () => {
    const { sim, pilot } = world(Math.PI);
    expect(decide(sim, pilot)).toBe(FIRST_FIELD);
  });

  it("knows the trip round the planet takes longer than a near one", () => {
    const near = world(0.2);
    const far = world(Math.PI);
    const [nearField] = near.sim.miningFields().slice(1);
    const [farField] = far.sim.miningFields().slice(1);
    const nearTrip = near.pilot.tripSeconds(near.sim, near.sim.station, nearField.poi);
    const farTrip = far.pilot.tripSeconds(far.sim, far.sim.station, farField.poi);
    expect(farTrip).toBeGreaterThan(nearTrip * 3);
    // Straight through the planet would be 120,000 across; round its pull is further.
    expect(farTrip).toBeGreaterThan(120000 / far.sim.cruiseSpeed(far.pilot.ship));
  });

  it("heads out when the first field is mined down, however far the other is", () => {
    const { sim, pilot } = world(Math.PI);
    sim.rocks = sim.rocks.filter((rock) => sim.miningFieldAt(rock.x, rock.y).id !== FIRST_FIELD);
    expect(decide(sim, pilot)).toBe("second:0");
  });

  it("keeps away from where pirates killed it on some trips, until it forgets", () => {
    const { sim, pilot } = world(Math.PI, { fieldFearChance: 1, fieldFearSeconds: 100 });
    pilot.ship.pirateKilledAt = sim.now;
    pilot.ship.pirateKilledIn = FIRST_FIELD;
    expect(decide(sim, pilot)).toBe("second:0");
    pilot.ship.pirateKilledAt = sim.now - 101;
    expect(decide(sim, pilot)).toBe(FIRST_FIELD);
  });

  it("goes back to the field it worked last if that's only a little further", () => {
    const { sim, pilot } = world(0.2, { fieldHabitSeconds: 600 });
    expect(decide(sim, pilot)).toBe(FIRST_FIELD);
    pilot.habit = "second:0";
    expect(decide(sim, pilot)).toBe("second:0");
  });

  it("picks a field nearly as near now and then by luck, and one far round the planet never", () => {
    const count = (apart: number) => {
      const { sim, pilot } = world(apart, { fieldLuckSeconds: 120 });
      let out = 0;
      for (let i = 0; i < 40; i++) if (decide(sim, pilot) !== FIRST_FIELD) out++;
      return out;
    };
    expect(count(0.15)).toBeGreaterThan(0);
    expect(count(Math.PI)).toBe(0);
  });

  it("heads for any other field now and then, just to see", () => {
    const { sim, pilot } = world(Math.PI, { fieldWanderChance: 1 });
    expect(decide(sim, pilot)).toBe("second:0");
  });

  it("leaves out a field its fuel doesn't cover, counting what the dock will sell it", () => {
    // Fuel comes on credit (`docs/starter-system-plan.md`, step 8): what the dock sells is what it holds.
    const pick = (apart: number, fuel: boolean, tank: number, dockFuel: number) => {
      const { sim, pilot } = world(apart, { fieldWanderChance: 1, fuel, fuelStationTarget: dockFuel });
      sim.step();
      Object.assign(pilot.ship, { fuel: tank, credits: 0 });
      // Put in the dock in an instant: its estimate of the trip home is asked for afresh there.
      Object.assign(pilot, { fuelCheckAt: 0, working: "none yet" });
      return decide(sim, pilot);
    };
    // Half the orbit away, no tank covers the way there and back to a dock.
    expect(pick(Math.PI, true, 20, 500)).toBe(FIRST_FIELD);
    expect(pick(Math.PI, false, 20, 500)).toBe("second:0");
    // A near one is in reach of a full tank, and of a low one the dock can fill, even with no credits;
    // not of a low one at a dock with no fuel.
    expect(pick(0.15, true, 20, 0)).toBe("second:0");
    expect(pick(0.15, true, 1, 500)).toBe("second:0");
    expect(pick(0.15, true, 1, 0)).toBe(FIRST_FIELD);
  });

  it("leaves out a near field it can't catch: its route, not the straight line, has to fit the tank", () => {
    // Round in 300 s it runs at over 1200 a second, far faster than any ship: a route there chases it.
    const pick = (fuel: boolean) => {
      const { sim, pilot } = world(0.15, { fieldWanderChance: 1, fuel }, 300);
      sim.step();
      Object.assign(pilot, { fuelCheckAt: 0, working: "none yet" });
      return decide(sim, pilot);
    };
    expect(pick(true)).toBe(FIRST_FIELD);
    expect(pick(false)).toBe("second:0");
  });

  it("plans a hop between two places riding a fast planet in the planet's frame, not chasing it round the star", () => {
    // The planet runs round the star at over 1000 a second, faster than the ship cruises.
    const { sim, pilot } = world(Math.PI);
    const planet: SolidBody = { ...PLANET, orbits: [{ radius: 400000, period: 2400, phase: 0, sign: 1 }] };
    sim.bodies = [planet];
    const riding = (dx: number) => (t: number) => {
      const at = sim.keepOutAt(planet, t);
      return { x: at.x + 40000 + dx, y: at.y };
    };
    const { route, world: path } = pilot.plan(sim, riding(0), riding(8000));
    expect(route.settled).toBe(true);
    // About the time 8000 takes at cruise, not the time the planet takes to come round.
    expect(route.arrive - route.depart).toBeLessThan((3 * 8000) / sim.cruiseSpeed(pilot.ship));
    const there = riding(8000)(route.arrive);
    expect(Math.hypot(path.aim.x - there.x, path.aim.y - there.y)).toBeLessThan(100);
  });

  describe("wandering, weighted by distance (laser plan, step 6)", () => {
    /** A world with a near field and one half the orbit round, the ship in the dock. */
    const twoMore = (tuning: Partial<typeof WORLD> = {}) => {
      const sim = homeSim(1, { ...WORLD, fieldWanderChance: 1, ...tuning });
      sim.bodies = [PLANET];
      const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
      const at = (id: string, apart: number): FieldSpec => ({
        id,
        name: id,
        radius: 3000,
        rocks: 40,
        rockDrift: 0,
        rockInflow: 0,
        carryFull: Infinity,
        carryNone: Infinity,
        rotationPeriod: 0,
        orbits: [{ radius: 60000, period: 10800, phase: home + apart, sign: 1 }],
      });
      sim.applyLayout(homeFields(sim, at("near", 0.4), at("far", Math.PI)));
      const pilot = sim.traffic[0];
      const { ship } = pilot;
      ship.x = ship.px = sim.station.x + DOCK_OFFSET;
      ship.y = ship.py = sim.station.y;
      ship.vx = ship.vy = 0;
      sim.setOre(ship, 0);
      sim.step();
      const picks = new Map<string, number>();
      for (let i = 0; i < 200; i++) {
        pilot.working = FIRST_FIELD;
        const id = pilot.pickField(sim).id;
        picks.set(id, (picks.get(id) ?? 0) + 1);
      }
      return { sim, pilot, picks };
    };

    it("picks a near field more often than a far one", () => {
      const { picks } = twoMore();
      expect(picks.get("near") ?? 0).toBeGreaterThan(5 * (picks.get("far") ?? 0));
      expect(picks.get(FIRST_FIELD) ?? 0).toBe(0);
      // With the power at 0, it's about even.
      const even = twoMore({ fieldWanderPower: 0 }).picks;
      expect(even.get("far") ?? 0).toBeGreaterThan(60);
      expect(even.get("near") ?? 0).toBeGreaterThan(60);
    });

    it("says it wandered, and goes where the dev panel sends it once", () => {
      const { sim, pilot } = twoMore();
      pilot.working = FIRST_FIELD;
      const wander = pilot.pickField(sim).id;
      expect(pilot.wanderedTo).toBe(wander);
      pilot.sendTo = "far";
      pilot.working = FIRST_FIELD;
      expect(pilot.pickField(sim).id).toBe("far");
      expect(pilot.sendTo).toBe(null);
      expect(pilot.wanderedTo).toBe(null);
    });

    it("never wanders to a field past what a full tank does there and back", () => {
      // A full tank's reach, there and back with the margin, falls between the near field and the far one.
      const probe = twoMore({ fuel: true, fuelStationTarget: 500 });
      const ship = probe.pilot.ship;
      const away = (id: string) => {
        const field = probe.sim.miningFields().find((each) => each.id === id)!;
        return Math.hypot(field.poi.x - probe.sim.station.x, field.poi.y - probe.sim.station.y);
      };
      const perUnit = (2 / 1000) * probe.sim.fuelPerLength(ship);
      const fuelReturn = probe.sim.fuelMax(ship) / (perUnit * Math.sqrt(away("near") * away("far")));
      const { picks } = twoMore({ fuel: true, fuelStationTarget: 500, fuelReturn });
      expect(picks.get("far") ?? 0).toBe(0);
      expect(picks.get("near") ?? 0).toBeGreaterThan(0);
    });
  });

  it("player's drones stay at the first field", () => {
    const { sim } = world(Math.PI, { testDrones: 1, fieldWanderChance: 1 });
    const drone = sim.drones[0];
    drone.buys = "upgrades";
    drone.ship.owner = sim.ship;
    expect(decide(sim, drone)).toBe(FIRST_FIELD);
  });

  it("flies round the planet's pull to the far field, mines it, and brings the ore home", () => {
    const { sim, pilot } = world(2.4, { fieldWanderChance: 1 });
    const { ship } = pilot;
    decide(sim, pilot);
    expect(pilot.working).toBe("second:0");
    let closest = Infinity;
    let minedThere = false;
    let homeWith = 0;
    for (let i = 0; i < Math.round(1500 / TICK) && homeWith === 0; i++) {
      sim.step();
      sim.events.length = 0;
      closest = Math.min(closest, Math.hypot(ship.x, ship.y));
      if (pilot.task === "shooting" && sim.miningFieldAt(ship.x, ship.y).id === "second:0") minedThere = true;
      if (minedThere && sim.isDocked(ship) && sim.oreIn(ship) > 0) homeWith = sim.oreIn(ship);
    }
    expect(minedThere).toBe(true);
    expect(closest).toBeGreaterThan(PLANET.pullStart);
    expect(homeWith).toBeGreaterThan(0);
  }, 240000);

  it("flies to a field on an eccentric orbit, from where it is far out and from where it is near, and mines there", () => {
    for (const half of [0, Math.PI]) {
      const sim = homeSim(1, { ...WORLD, fieldWanderChance: 1 });
      // The mean longitude equal to the periapsis angle, at the clock now, is the closest point.
      const phase = 0.5 - (2 * Math.PI * sim.now) / 10800 + half;
      sim.bodies = [PLANET];
      const second: FieldSpec = {
        id: "second:0",
        name: "Second",
        radius: 3000,
        rocks: 40,
        rockDrift: 0,
        rockInflow: 0,
        carryFull: Infinity,
        carryNone: Infinity,
        rotationPeriod: 0,
        orbits: [{ radius: 90000, period: 10800, phase, sign: 1, eccentricity: 0.4, periapsis: 0.5 }],
      };
      sim.applyLayout(homeFields(sim, second));
      const pilot = sim.traffic[0];
      const { ship } = pilot;
      const { poi } = sim.extraFields[1];
      // At the closest point, or half a lap on at the farthest.
      expect(Math.hypot(poi.x, poi.y)).toBeCloseTo(half === 0 ? 90000 * 0.6 : 90000 * 1.4, -2);
      decide(sim, pilot);
      expect(pilot.working).toBe("second:0");
      let arrivedAt = Infinity;
      for (let i = 0; i < Math.round(1500 / TICK) && arrivedAt === Infinity; i++) {
        sim.step();
        sim.events.length = 0;
        if (pilot.task === "shooting" && sim.miningFieldAt(ship.x, ship.y).id === "second:0") arrivedAt = sim.now;
      }
      expect(arrivedAt).toBeLessThan(Infinity);
      // It's in the field, where the field now is.
      expect(Math.hypot(ship.x - poi.x, ship.y - poi.y)).toBeLessThan(3000 + 2000);
    }
  }, 240000);

  it("cornerToward is clear when nothing is in the way, and outside the pull when something is", () => {
    const sim = homeSim(1, { ...WORLD });
    sim.bodies = [PLANET];
    expect(sim.cornerToward(60000, 0, 60000, 10000)).toBeNull();
    const corner = sim.cornerToward(60000, 0, -60000, 0)!;
    expect(Math.hypot(corner.x, corner.y)).toBeGreaterThanOrEqual(keepOutRadius(PLANET));
  });
});
