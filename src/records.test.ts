import { afterEach, describe, expect, it } from "vitest";
import { HOME, homeOf, homeSim } from "./home";
import { roundTrip } from "./save";
import { Sim, TICK, TRAFFIC_WAKE_DISTANCE } from "./sim";
import type { DronePilot } from "./pilot";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow, LONG } from "./testing";

afterEach(breathe);

/**
 * Traffic and nothing to fight it, so the only difference records make is how it's run.
 * Nor does it report the stray shots it takes from other traffic: out of view there are no
 * such accidents yet, and with no defenders a wanted ship has everyone sheltering for good.
 */
const QUIET = {
  ...DEFAULTS,
  trafficPatience: 1e9,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  chatter: false,
  haulers: false,
  stationUnlocks: false,
  trafficRacers: 3,
  trafficFloaters: 3,
  // Credits enough to buy all it is sold: a station pays for ore only out of what it holds (starter-system-plan step 4).
  stationStartCredits: 1e6,
};

/** Parks the player's ship, and so the camera, far out from the field. */
function parkAway(sim: Sim): void {
  const out = Math.hypot(sim.field.x, sim.field.y) || 1;
  sim.ship.x = sim.ship.px = sim.field.x + (sim.field.x / out) * 40000;
  sim.ship.y = sim.ship.py = sim.field.y + (sim.field.y / out) * 40000;
  sim.ship.vx = sim.ship.vy = 0;
}

async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.();
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** Ore traffic has sold at the station, all told. */
const sold = (sim: Sim) => sim.traffic.reduce((sum, pilot) => sum + pilot.ship.earned, 0) / sim.plainOrePrice();

describe("traffic out of view", () => {
  it("becomes a trip record, flown by nobody, and a ship again when the camera comes near", async () => {
    const sim = homeSim(1, { ...QUIET });
    await run(sim, 2, () => parkAway(sim));
    expect(sim.traffic.every((pilot) => pilot.record)).toBe(true);
    expect(sim.ships.filter((ship) => ship !== sim.ship).length).toBe(0);
    // Its ship still says where it is.
    const { ship } = sim.traffic[0];
    expect(Math.hypot(ship.x - sim.field.x, ship.y - sim.field.y)).toBeLessThan(homeOf(sim).fieldRadius + 4000);
    // The camera comes to it.
    sim.ship.x = sim.ship.px = ship.x + TRAFFIC_WAKE_DISTANCE / 2;
    sim.ship.y = sim.ship.py = ship.y;
    sim.step();
    expect(sim.traffic[0].record).toBeNull();
    expect(sim.ships).toContain(ship);
  });

  it("stays a flown ship while the camera watches it, wherever the player's ship is", async () => {
    const sim = homeSim(1, { ...QUIET });
    // The ship is far out; the camera is on the field, where the traffic mines.
    await run(sim, 2, () => {
      parkAway(sim);
      sim.setView({ x: sim.field.x, y: sim.field.y, reach: 2700 });
    });
    expect(sim.traffic.some((pilot) => !pilot.record)).toBe(true);
    // Once the camera is back with the ship, they're records again.
    sim.setView(null);
    await run(sim, 2, () => parkAway(sim));
    expect(sim.traffic.every((pilot) => pilot.record)).toBe(true);
  });

  it("stays a flown ship while on screen, though the camera is past the sleep distance", async () => {
    const sim = homeSim(1, { ...QUIET });
    // The camera sits on the far-off ship, zoomed out so wide that the field is on the screen's edge.
    const reach = () => Math.hypot(sim.ship.x - sim.field.x, sim.ship.y - sim.field.y) + sim.field.reach;
    await run(sim, 2, () => {
      parkAway(sim);
      sim.setView({ x: sim.ship.x, y: sim.ship.y, reach: reach() });
    });
    expect(sim.traffic.some((pilot) => !pilot.record)).toBe(true);
    sim.setView(null);
    await run(sim, 2, () => parkAway(sim));
    expect(sim.traffic.every((pilot) => pilot.record)).toBe(true);
  });

  it("keeps mining, selling and shopping as a record", async () => {
    const sim = homeSim(1, { ...QUIET });
    const rocks = () => sim.rocks.length + [...sim.sleeping.values()].reduce((sum, field) => sum + field.rocks.length, 0);
    await run(sim, 900, () => parkAway(sim));
    expect(sim.traffic.every((pilot) => pilot.record)).toBe(true);
    expect(sim.traffic.every((pilot) => pilot.ship.trips > 0)).toBe(true);
    expect(sold(sim)).toBeGreaterThan(100);
    expect(sim.oreCount(sim.bases[0].ore)).toBeGreaterThan(0);
    // The field is mined, as it would be: broken rocks leave smaller ones.
    expect(rocks()).not.toBe(HOME.rockCount);
  }, 120000);

  it.runIf(LONG)("sells about as much ore as flown traffic does", async () => {
    const minutes = 20;
    const flown = homeSim(3, { ...QUIET, trafficRecords: false });
    await run(flown, minutes * 60, () => parkAway(flown));
    const recorded = homeSim(3, { ...QUIET });
    await run(recorded, minutes * 60, () => parkAway(recorded));
    const ratio = sold(recorded) / sold(flown);
    expect(ratio).toBeGreaterThan(0.7);
    expect(ratio).toBeLessThan(1.4);
  }, 300000);

  it("goes into a save and carries on after loading", async () => {
    const sim = homeSim(1, { ...QUIET });
    await run(sim, 30, () => parkAway(sim));
    const loaded = homeSim(1, { ...QUIET });
    roundTrip(sim, loaded);
    expect(loaded.traffic.map((pilot) => pilot.record)).toEqual(sim.traffic.map((pilot) => pilot.record));
    await run(loaded, 300, () => parkAway(loaded));
    expect(sold(loaded)).toBeGreaterThan(sold(sim));
  }, 120000);

  it("stays a flown ship while a pirate is near it, so a fight is a real one", async () => {
    const sim = homeSim(1, { ...QUIET, pirates: 1, trafficRacers: 1, trafficFloaters: 0, fighterRecords: false });
    const pirate = sim.fighters[0].ship;
    const { ship } = sim.traffic[0];
    await run(sim, 2, () => {
      parkAway(sim);
      pirate.x = pirate.px = ship.x + 300;
      pirate.y = pirate.py = ship.y;
    });
    expect(sim.traffic[0].record).toBeNull();
  });
});

describe("a wanted ship out of view", () => {
  /** One traffic hauler out of view, with the fine set to what a load can cover. */
  function world(wantedFine: number): { sim: Sim; pilot: DronePilot } {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0, wantedFine });
    return { sim, pilot: sim.traffic[0] };
  }

  /** Its next leg set by hand, as its own decisions would: home with a full hold. */
  function legHome(sim: Sim, pilot: DronePilot): void {
    sim.setOre(pilot.ship, sim.cargoSpace(pilot.ship));
    (sim as unknown as { nextLeg(pilot: DronePilot): void }).nextLeg(pilot);
  }

  /** Runs the dock leg it set out on to its end, keeping the camera away so it stays a record. */
  async function sailTheLeg(sim: Sim, pilot: DronePilot): Promise<void> {
    for (let i = 0; i < Math.round(120 / TICK) && pilot.record?.goal === "dock"; i++) {
      parkAway(sim);
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
    }
  }

  it("pays its fine at the end of a leg, out of what the load earned there", async () => {
    const { sim, pilot } = world(40);
    await run(sim, 5, () => parkAway(sim));
    expect(pilot.record).not.toBeNull();
    const { ship } = pilot;
    ship.wanted = true;
    ship.credits = 0;
    legHome(sim, pilot);
    expect(pilot.record!.goal).toBe("dock");
    // The money for the fine is in the hold, not the purse.
    expect(sim.canPayFine(ship)).toBe(false);
    await sailTheLeg(sim, pilot);
    expect(ship.earned).toBeGreaterThan(sim.tuning.wantedFine);
    expect(ship.wanted).toBe(false);
    expect(ship.credits).toBeLessThan(ship.earned);
  }, 60000);

  it("carries on its trip with the mark still on it when it can't pay", async () => {
    const { sim, pilot } = world(100000);
    await run(sim, 5, () => parkAway(sim));
    const { ship } = pilot;
    ship.wanted = true;
    ship.credits = 0;
    legHome(sim, pilot);
    await sailTheLeg(sim, pilot);
    // It sold, and still hasn't the money for a fine that size: nothing changes.
    expect(ship.earned).toBeGreaterThan(0);
    expect(ship.wanted).toBe(true);
    expect(pilot.record!.goal).not.toBe("dock");
  }, 60000);
});

describe("pirates and defenders out of view", () => {
  /** One pirate, one defender and nobody else, with the camera far away. */
  const ALONE = { ...QUIET, trafficRacers: 0, trafficFloaters: 0, pirates: 1, defenders: 1 };

  it("become trip records, and ships again when the camera comes near", async () => {
    const sim = homeSim(1, { ...ALONE });
    await run(sim, 2, () => parkAway(sim));
    expect(sim.fighters.every((pilot) => pilot.record)).toBe(true);
    expect(sim.ships).toEqual([sim.ship]);
    const { ship } = sim.fighters[0];
    sim.ship.x = sim.ship.px = ship.x + TRAFFIC_WAKE_DISTANCE / 2;
    sim.ship.y = sim.ship.py = ship.y;
    sim.step();
    expect(sim.fighters[0].record).toBeNull();
    expect(sim.ships).toContain(ship);
  });

  it("a pirate as a record mines its field and sells the ore at its base", async () => {
    const sim = homeSim(1, { ...ALONE, defenders: 0 });
    await run(sim, 900, () => parkAway(sim));
    expect(sim.fighters[0].record).not.toBeNull();
    expect(sim.oreCount(sim.pirateOre)).toBeGreaterThan(0);
  }, 120000);

  it("a pirate as a record spots laden traffic in its field: both are ships again, and it attacks", async () => {
    const sim = homeSim(1, { ...QUIET, pirates: 1, trafficRacers: 1, trafficFloaters: 0, recordSpotPirate: 1 });
    const pirate = sim.fighters[0];
    const trader = sim.traffic[0];
    let met = false;
    await run(sim, 600, () => {
      parkAway(sim);
      if (!met && !pirate.record && !trader.record && pirate.task === "attacking") met = true;
    });
    expect(met).toBe(true);
    expect(trader.ship.damageTaken).toBeGreaterThan(0);
  }, 120000);

  it("a defender as a record answers a call for help near its base", async () => {
    const sim = homeSim(1, { ...ALONE, pirates: 0 });
    await run(sim, 2, () => parkAway(sim));
    const defender = sim.fighters[0];
    expect(defender.record).not.toBeNull();
    sim.distress = { ship: sim.ship, age: 0 };
    sim.ship.x = sim.ship.px = sim.station.x + 40000;
    sim.ship.y = sim.ship.py = sim.station.y;
    sim.step();
    expect(defender.record).toBeNull();
  });

  it("go into a save and carry on after loading", async () => {
    const sim = homeSim(1, { ...ALONE });
    await run(sim, 30, () => parkAway(sim));
    const loaded = homeSim(1, { ...ALONE });
    roundTrip(sim, loaded);
    expect(loaded.fighters.map((pilot) => pilot.record)).toEqual(sim.fighters.map((pilot) => pilot.record));
    await run(loaded, 60, () => parkAway(loaded));
    expect(loaded.fighters.every((pilot) => pilot.record)).toBe(true);
  });
});
