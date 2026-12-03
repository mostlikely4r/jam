import { afterEach, describe, expect, it } from "vitest";
import { droneTankCapacity, fullTanks, hullDefaults, hullDefaultDrones, hullInfo, hullMax, hullMounts, hullName, mountTakes, newFitting, refresh, shipFileNow, shipModels, tankCapacity, useShipFile, HULL_USE_NAMES } from "./fitting";
import { homeSim } from "./home";
import { DRONE_TWEAKS, droneHull, ITEMS } from "./items";
import { partOf, type PartId } from "./parts";
import { tweakOf } from "./programs";
import { roundTrip } from "./save";
import { type Loose, type Ship, type Shot, type Sim, TICK } from "./sim";
import { breathe, breatheNow, buyNow } from "./testing";
import { DEFAULTS, GROUPS } from "./tuning";

afterEach(breathe);

/** A quiet world: no traffic, pirates or chatter to get in the way. */
const QUIET = {
  ...DEFAULTS,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  chatter: false,
  haulers: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  trafficPatience: 1e9,
};

const PLAIN = "ore" as PartId;

/** The drone item the items file has: the test reads it rather than naming one. */
function droneItem(): PartId {
  const item = ITEMS.find((each) => each.type === "drone" && droneHull(each.id));
  expect(item).toBeDefined();
  return item!.id as PartId;
}

/** A world with the player parked in open space, far from the field, hovering. */
function world(tuning: Partial<typeof QUIET> = {}): Sim {
  const sim = homeSim(1, { ...QUIET, ...tuning });
  const out = Math.hypot(sim.field.x, sim.field.y) || 1;
  const { ship } = sim;
  ship.x = ship.px = sim.field.x + (sim.field.x / out) * 30000;
  ship.y = ship.py = sim.field.y + (sim.field.y / out) * 30000;
  ship.vx = ship.vy = 0;
  return sim;
}

/** The player's drone bay: its mount id and module, once the dev button has given it. */
function bayOf(sim: Sim): { mount: string; drones: () => number } {
  const bay = sim.droneBays(sim.ship)[0];
  expect(bay).toBeDefined();
  return { mount: bay.mount.id, drones: () => sim.ship.fit[bay.mount.id]?.drones?.length ?? 0 };
}

async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.();
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

/** Steps until `done` or the time is up; answers whether it came. */
async function until(sim: Sim, seconds: number, done: () => boolean): Promise<boolean> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    if (done()) return true;
    sim.step();
    sim.events.length = 0;
    await breatheNow(i);
  }
  return done();
}

function loose(item: PartId, x: number, y: number): Loose {
  return { x, y, px: x, py: y, vx: 0, vy: 0, item, wear: 0, count: 1, kind: 0 };
}

/** The player holds still: no thrust, whatever the pilot would do. */
function hover(ship: Ship): void {
  ship.vx = ship.vy = 0;
}

describe("the shipped files, whole", () => {
  it("every drone item names a hull there is, used by bay drones and sold nowhere", () => {
    for (const item of ITEMS.filter((each) => each.type === "drone")) {
      const model = droneHull(item.id);
      expect(model).not.toBeNull();
      expect(shipModels()).toContain(model);
      expect(hullInfo(model!).usedBy).toContain("bayDrone");
      expect(hullInfo(model!).aiOnly).toBe(true);
    }
  });
});

describe("the drone bay and its drones", () => {
  it("the dev button fits a bay on the drone bay mount with full drones, as many as it carries", () => {
    const sim = world({ fuel: true });
    expect(sim.devGiveDroneBay()).toBeNull();
    const bays = sim.droneBays(sim.ship);
    expect(bays).toHaveLength(1);
    const aboard = sim.ship.fit[bays[0].mount.id]!.drones!;
    expect(aboard).toHaveLength(bays[0].capacity);
    for (const entry of aboard) expect(entry.fuel).toBe(sim.droneTankOf(entry.item));
    expect(sim.droneTankOf(droneItem())).toBeGreaterThan(0);
  });

  it("V launches the drones a launch gap apart, owned by the ship; V again brings them home with their fuel", async () => {
    const sim = world({ fuel: true });
    sim.devGiveDroneBay();
    const { drones } = bayOf(sim);
    const count = drones();
    expect(count).toBeGreaterThanOrEqual(2);
    expect(sim.toggleDrones()).toBe(true);
    await run(sim, TICK);
    expect(sim.bayDrones).toHaveLength(1);
    await run(sim, sim.tuning.droneLaunchGap * 0.8);
    expect(sim.bayDrones).toHaveLength(1);
    await run(sim, sim.tuning.droneLaunchGap * 0.4);
    expect(sim.bayDrones).toHaveLength(2);
    for (const pilot of sim.bayDrones) expect(pilot.ship.owner).toBe(sim.ship);
    await run(sim, 2, () => hover(sim.ship));
    expect(sim.toggleDrones()).toBe(true);
    const fuel = new Map<Ship, number>();
    expect(await until(sim, 30, () => {
      for (const pilot of sim.bayDrones) fuel.set(pilot.ship, pilot.ship.fuel);
      hover(sim.ship);
      return sim.bayDrones.length === 0;
    })).toBe(true);
    expect(drones()).toBe(count);
    // Each came back with what it had left, give or take the tick it docked on and a moment's refuelling.
    const back = sim.droneBays(sim.ship)[0].module.drones!.map((entry) => entry.fuel);
    for (const left of fuel.values()) expect(back.some((each) => Math.abs(each - left) < 0.1)).toBe(true);
  });

  it("does nothing with no drone aboard, and the hull keeps an empty drone bay mount", () => {
    const sim = world();
    const mount = hullMounts(sim.ship.model).find((each) => each.types.includes("drone bay"));
    expect(mount).toBeDefined();
    expect(sim.ship.fit[mount!.id]).toBeUndefined();
    expect(sim.toggleDrones()).toBe(false);
    expect(sim.ship.dronesOut).toBeFalsy();
  });

  /** The nose the tractor's work claims, or null when the drive owns it. */
  function tractorNose(pilot: object, sim: Sim): number | null {
    return (pilot as { flightNose(sim: Sim, heading: { x: number; y: number }): number | null }).flightNose(sim, { x: 1, y: 0 });
  }

  it("a collector's tractor owns the nose only inside its reach, and the drive has it beyond", async () => {
    const sim = world();
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 0.2, () => hover(sim.ship));
    const pilot = sim.bayDrones[0];
    const { ship } = pilot;
    const range = sim.tuning.tractorRange;
    const ore = loose(PLAIN, ship.x + range + 100, ship.y);
    sim.ores.push(ore);
    pilot.ore = ore;
    expect(tractorNose(pilot, sim)).toBeNull();
    ore.x = ore.px = ship.x + range * 0.5;
    expect(tractorNose(pilot, sim)).toBeCloseTo(0, 3);
  });

  it("a collector fetches loose ore 400 off and throws it in: the hold fills without the ship's tractor, the drone holds nothing", async () => {
    const sim = world();
    const { ship } = sim;
    expect(ship.parts.has("tractor") || ship.parts.has("tractorAll")).toBe(false);
    sim.devGiveDroneBay();
    sim.ores.push(loose(PLAIN, ship.x + 400, ship.y), loose(PLAIN, ship.x - 300, ship.y + 250));
    const before = sim.oreIn(ship);
    sim.toggleDrones();
    let thrown = 0;
    expect(await until(sim, 90, () => {
      hover(ship);
      thrown = Math.max(thrown, sim.ores.filter((ore) => ore.thrownAt !== undefined).length);
      for (const pilot of sim.bayDrones) expect(pilot.ship.hold).toHaveLength(0);
      return sim.oreIn(ship) - before >= 2;
    })).toBe(true);
    expect(thrown).toBeGreaterThan(0);
    expect(sim.ores).toHaveLength(0);
  });

  it("leaves ore the ship has no room for, and holds station beside it", async () => {
    const sim = world();
    const { ship } = sim;
    sim.devGiveDroneBay();
    // No cargo bay at all: no room for ore.
    for (const bay of sim.bays(ship)) sim.devSet(ship, ship.fit[bay.mount]!.part, false);
    expect(sim.cargoSpace(ship)).toBe(0);
    const ore = loose(PLAIN, ship.x + 300, ship.y);
    sim.ores.push(ore);
    sim.toggleDrones();
    await run(sim, 15, () => hover(ship));
    expect(sim.bayDrones.length).toBeGreaterThan(0);
    expect(ore.caughtBy ?? null).toBeNull();
    expect(ore.thrownAt).toBeUndefined();
    for (const pilot of sim.bayDrones) expect(Math.hypot(pilot.ship.x - ship.x, pilot.ship.y - ship.y)).toBeLessThan(120);
  });

  it("thrown ore isn't caught again by a drone for droneThrowSeconds, then it may be", async () => {
    const sim = world({ droneThrowSeconds: 1 });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 0.1, () => hover(ship));
    const pilot = sim.bayDrones[0];
    const ore = loose(PLAIN, ship.x + 200, ship.y + 200);
    ore.thrownAt = sim.now;
    sim.ores.push(ore);
    expect(sim.collectorMayTake(pilot, ore)).toBe(false);
    for (let i = 0; i < Math.round(1.1 / TICK); i++) {
      ore.x = ore.px = ship.x + 200;
      ore.y = ore.py = ship.y + 200;
      ore.vx = ore.vy = 0;
      // Nobody's beam may take it meanwhile.
      expect(ore.caughtBy ?? null).toBeNull();
      hover(ship);
      sim.step();
    }
    expect(sim.collectorMayTake(pilot, ore)).toBe(true);
  });
});

describe("drone fuel", () => {
  it("a drone low on fuel comes home and refuels from the ship's tanks: the ship's fuel drops by what it gained", async () => {
    const sim = world({ fuel: true, droneRefuelRate: 1 });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.devSet(ship, "largeTank", true);
    ship.tankFuel = fullTanks(ship);
    ship.fuel = tankCapacity(ship);
    sim.toggleDrones();
    await run(sim, 1.5, () => hover(ship));
    expect(sim.bayDrones).toHaveLength(2);
    const low = sim.bayDrones[0];
    low.ship.fuel = 0.05;
    low.ship.tankFuel = { [Object.keys(low.ship.tankFuel)[0]]: 0.05 };
    const { drones } = bayOf(sim);
    expect(await until(sim, 30, () => {
      hover(ship);
      return drones() === 1;
    })).toBe(true);
    // The other one is still out working: only the low one came in.
    expect(sim.bayDrones).toHaveLength(1);
    const entry = sim.droneBays(ship)[0].module.drones![0];
    const shipBefore = ship.fuel;
    const droneBefore = entry.fuel;
    await run(sim, 1, () => hover(ship));
    const gained = entry.fuel - droneBefore;
    expect(gained).toBeGreaterThan(0.5);
    expect(shipBefore - ship.fuel).toBeCloseTo(gained, 6);
  });

  it("takes nothing from a ship under the bay's fuel reserve: a drone home stays in", async () => {
    const sim = world({ fuel: true, droneRefuelRate: 1 });
    const { ship } = sim;
    sim.devGiveDroneBay();
    const bay = sim.droneBays(ship)[0];
    for (const entry of bay.module.drones!) entry.fuel = 0.5;
    // Under half: the default reserve keeps it all.
    const share = sim.droneReserve(ship) * 0.8;
    for (const mount of Object.keys(ship.tankFuel)) ship.tankFuel[mount] = (ship.tankFuel[mount] ?? 0) * share;
    ship.fuel = Object.values(ship.tankFuel).reduce<number>((sum, each) => sum + (each ?? 0), 0);
    expect(ship.fuel).toBeLessThan(sim.droneReserve(ship) * tankCapacity(ship));
    const before = ship.fuel;
    sim.toggleDrones();
    await run(sim, 3, () => hover(ship));
    expect(sim.bayDrones).toHaveLength(0);
    expect(bay.module.drones!.every((entry) => entry.fuel === 0.5)).toBe(true);
    expect(ship.fuel).toBeCloseTo(before, 9);
    // With the reserve at 0 they fill, and go out once full.
    expect(sim.setDroneTweak(ship, "reserve", "0")).toBe(true);
    expect(await until(sim, 10, () => {
      hover(ship);
      return sim.bayDrones.length > 0;
    })).toBe(true);
  });

  it("a drone that runs dry drifts, and is taken back in when the ship flies onto it", async () => {
    const sim = world({ fuel: true });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 0.1, () => hover(ship));
    const dry = sim.bayDrones[0];
    dry.ship.fuel = 0;
    dry.ship.tankFuel = { [Object.keys(dry.ship.tankFuel)[0]]: 0 };
    dry.ship.x = dry.ship.px = ship.x + 200;
    dry.ship.y = dry.ship.py = ship.y;
    dry.ship.vx = dry.ship.vy = 0;
    // Docking doesn't wait for a dry drone.
    expect(sim.dronesAway(ship)).toBe(sim.bayDrones.length > 1);
    sim.toggleDrones();
    await run(sim, 2, () => hover(ship));
    expect(sim.bayDrones).toContain(dry);
    expect(Math.hypot(dry.ship.x - ship.x - 200, dry.ship.y - ship.y)).toBeLessThan(5);
    // Fly onto it.
    expect(await until(sim, 10, () => {
      ship.vx = 60;
      ship.vy = 0;
      return !sim.bayDrones.includes(dry);
    })).toBe(true);
    expect(bayOf(sim).drones()).toBe(2);
  });
});

describe("leaving with drones out", () => {
  it("docking waits for the drones: they're called in, and the ship docks once they're home", async () => {
    const sim = world();
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 1.5, () => hover(ship));
    expect(sim.bayDrones).toHaveLength(2);
    // Bring them along to the station's door, then dock.
    const base = sim.bases[0];
    const dock = sim.dockPoint(false, base.body);
    const offX = dock.x - ship.x;
    const offY = dock.y - ship.y;
    // A little way out from the door, so they have to fly in.
    const out = Math.hypot(dock.x - base.body.x, dock.y - base.body.y) || 1;
    for (const pilot of sim.bayDrones) {
      pilot.ship.x = pilot.ship.px = pilot.ship.x + offX + ((dock.x - base.body.x) / out) * 250;
      pilot.ship.y = pilot.ship.py = pilot.ship.y + offY + ((dock.y - base.body.y) / out) * 250;
    }
    sim.devDock(base.id);
    expect(sim.isDocked()).toBe(false);
    await run(sim, TICK);
    expect(ship.dronesOut).toBe(false);
    expect(sim.isDocked()).toBe(false);
    expect(await until(sim, 30, () => sim.bayDrones.length === 0)).toBe(true);
    expect(sim.isDocked()).toBe(true);
    expect(bayOf(sim).drones()).toBe(2);
    // From a dock they don't go out.
    expect(sim.toggleDrones()).toBe(false);
  });

  it("a course waits for the drones too: it calls them in, holds, then goes", async () => {
    const sim = world();
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.devSet(ship, "autopilot" as PartId, true);
    sim.toggleDrones();
    await run(sim, 1.5, () => hover(ship));
    expect(sim.bayDrones).toHaveLength(2);
    expect(sim.orderTravel(sim.bases[0].body)).toBe(true);
    await run(sim, TICK);
    expect(ship.dronesOut).toBe(false);
    expect(ship.controls.thrust).toBe(0);
    expect(await until(sim, 30, () => {
      expect(sim.bayDrones.length === 0 || ship.controls.thrust === 0).toBe(true);
      return sim.bayDrones.length === 0;
    })).toBe(true);
    // Home: the course flies.
    expect(await until(sim, 5, () => ship.controls.thrust !== 0 || ship.controls.turn !== 0)).toBe(true);
  });
});

describe("drones in harm's way", () => {
  it("a drone at 0 hull is wrecked, drops what survives as loot, and is gone from its bay for good", async () => {
    const sim = world({ criticalSeconds: 0 });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 1.5, () => hover(ship));
    const { mount, drones } = bayOf(sim);
    const doomed = sim.bayDrones[0];
    const loot = sim.loot.length;
    doomed.ship.hull = 0;
    (sim as unknown as { wreckShip(ship: Ship): void }).wreckShip(doomed.ship);
    expect(sim.bayDrones).not.toContain(doomed);
    expect(sim.loot.length).toBeGreaterThan(loot);
    sim.toggleDrones();
    expect(await until(sim, 30, () => {
      hover(ship);
      return sim.bayDrones.length === 0;
    })).toBe(true);
    expect(drones()).toBe(1);
    expect(sim.droneRoom(ship, mount)).toBe(1);
  });

  it("the ship's own shots pass through its drones; anyone else's hit them", () => {
    const sim = world();
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    sim.step();
    const drone = sim.bayDrones[0].ship;
    const full = drone.hull;
    expect(full).toBe(hullMax(drone.model));
    // A shot from just short of the drone, flying through where it is for a few ticks.
    const fire = (from: Ship) => {
      sim.shots.push({ x: ship.x + 80, y: ship.y, px: ship.x + 80, py: ship.y, vx: 600, vy: 0, life: 1, precise: false, from } satisfies Shot);
      for (let i = 0; i < 4; i++) {
        drone.x = drone.px = ship.x + 100;
        drone.y = drone.py = ship.y;
        drone.vx = drone.vy = 0;
        hover(ship);
        sim.step();
      }
    };
    fire(ship);
    expect(drone.hull).toBe(full);
    expect(sim.lineOfFireClear(ship, 0, 300)).toBe(true);
    // Someone else's ship: nobody owns it.
    const stranger: Ship = { ...ship, owner: null, x: ship.x - 500, px: ship.x - 500 };
    fire(stranger);
    expect(drone.hull).toBeLessThan(full);
  });

  it("a pirate that would go for the ship goes for its drones as well", async () => {
    const sim = world({ pirates: 1 });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    sim.step();
    const drone = sim.bayDrones[0].ship;
    const pirate = sim.fighters.find((pilot) => pilot.ship.faction === "pirate")!.ship;
    expect(sim.threatens(pirate, drone)).toBe(sim.threatens(pirate, ship));
    ship.marked = true;
    expect(sim.threatens(pirate, ship)).toBe(true);
    expect(sim.threatens(pirate, drone)).toBe(true);
  });
});

describe("saving with drones", () => {
  it("drones out are saved home in their bay, with their fuel, and go out again on load", async () => {
    const sim = world({ fuel: true });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, 3, () => hover(ship));
    expect(sim.bayDrones).toHaveLength(2);
    const fuels = sim.bayDrones.map((pilot) => pilot.ship.fuel).sort();
    const loaded = homeSim(1, { ...QUIET, fuel: true });
    roundTrip(sim, loaded);
    expect(loaded.bayDrones).toHaveLength(0);
    const aboard = loaded.droneBays(loaded.ship)[0].module.drones!;
    expect(aboard.map((entry) => entry.fuel).sort()).toEqual(fuels);
    expect(loaded.ship.dronesOut).toBe(true);
    // Not full: they fill from the tanks first, then go out.
    expect(await until(loaded, 20, () => {
      hover(loaded.ship);
      return loaded.bayDrones.length > 0;
    })).toBe(true);
  });

  it("a save from before drone bays loads with every bay empty and nothing out", () => {
    const sim = world();
    // Saved as an older game was: no list of drones out.
    const snapshot = sim.snapshot.bind(sim);
    sim.snapshot = () => {
      const data = snapshot() as { bayDrones?: unknown };
      delete data.bayDrones;
      return data;
    };
    const loaded = homeSim(1, { ...QUIET });
    roundTrip(sim, loaded);
    expect(loaded.bayDrones).toHaveLength(0);
    expect(loaded.droneBays(loaded.ship)).toHaveLength(0);
  });
});

describe("selling the bay and its drones at home", () => {
  /** A player with money in the home dock, the station stocked with what it is to sell. */
  function shopper(...items: PartId[]): Sim {
    const sim = world({ stationStartParts: 100000, stationUnlocks: false });
    sim.devDock();
    sim.ship.credits = 100000;
    for (const id of items) sim.shopBase().stock.set(id, 4);
    return sim;
  }

  /** The racer's, or any hull's, drone bay mount. */
  function bayMount(model = "racer"): string {
    return hullMounts(model).find((each) => mountTakes(each, "droneBay"))!.id;
  }

  it("the home station lists the bay and the collector as things it sells", () => {
    const sim = shopper();
    expect(sim.unlocked("droneBay" as PartId)).toBe(true);
    expect(sim.unlocked(droneItem())).toBe(true);
  });

  it("a drone is sold only where a station's own list has it, and no station funds a blueprint for one", () => {
    const sim = shopper();
    const id = droneItem();
    const base = sim.shopBase();
    // Listed here: sold here, whatever the blueprint switch says.
    expect(sim.unlocked(id)).toBe(true);
    // Not in its list any more: not sold, and nothing to fund: a drone needs no blueprint.
    base.blueprints.delete(id);
    expect(sim.unlocked(id)).toBe(false);
    expect(sim.fundBlueprint(sim.ship, id)).toBe(false);
    base.wanted.add(id);
    expect(sim.fundBlueprint(sim.ship, id)).toBe(false);
  });

  it("a collector bought with a bay to go in is stowed there, full; with the bay full it's cargo", () => {
    const id = droneItem();
    const sim = shopper(id);
    const { ship } = sim;
    // No bay yet: it goes into the cargo grid like any item.
    expect(sim.whereBuyGoes(ship, id)).toBe("hold");
    expect(buyNow(sim, ship, id)).toBe(true);
    expect(ship.hold.filter((spot) => spot.module.part === id)).toHaveLength(1);
    // A bay with room takes the next ones aboard, full, up to what it carries.
    const mount = bayMount();
    ship.fit[mount] = { part: "droneBay", wear: 0 };
    refresh(ship);
    expect(sim.whereBuyGoes(ship, id)).toBe("bay");
    const capacity = sim.droneBays(ship)[0].capacity;
    for (let n = 0; n < capacity; n++) {
      expect(buyNow(sim, ship, id)).toBe(true);
      const aboard = ship.fit[mount]!.drones!;
      expect(aboard).toHaveLength(n + 1);
      expect(aboard[n].fuel).toBe(sim.droneTankOf(id));
    }
    // Full: what's left is cargo again.
    expect(sim.whereBuyGoes(ship, id)).toBe("hold");
    // The one bought before the bay was fitted stayed in the hold.
    expect(ship.hold.filter((spot) => spot.module.part === id)).toHaveLength(1);
  });
});

describe("a hull's drone bays come with drones", () => {
  it("fills a bay's default drones, full, wherever a ship gets its default fit", () => {
    const id = droneItem();
    // The hull the player isn't in, so the hull switch has somewhere to go.
    const sim = world();
    const model = sim.ship.model === "floater" ? "racer" : "floater";
    const was = shipFileNow();
    try {
      const mount = hullMounts(model).find((each) => mountTakes(each, "droneBay"))!;
      mount.default = "droneBay";
      mount.defaultInside = [id, id];
      const wants = Math.min(2, partOf("droneBay").drones ?? 0);
      expect(hullDefaultDrones(model)[mount.id]).toHaveLength(wants);
      // A new ship of the hull: `newFitting`, which a bare hull, a new game and every AI ship use.
      const aboard = newFitting(model).fit[mount.id]!.drones!;
      expect(aboard).toHaveLength(wants);
      for (const entry of aboard) {
        expect(entry.item).toBe(id);
        expect(entry.fuel).toBe(droneTankCapacity(id));
      }
      // The drones ride in the bay, not on a mount of their own.
      expect(Object.values(hullDefaults(model))).not.toContain(id);
      // The designer's Save writes them: the file read back keeps them on the mount.
      useShipFile(shipFileNow());
      const kept = hullMounts(model).find((each) => each.id === mount.id)!;
      expect(kept.default).toBe("droneBay");
      expect(kept.defaultInside).toEqual([id, id]);
      expect(hullDefaultDrones(model)[mount.id]).toHaveLength(wants);
      // And a ship changing hull gets them: the hull switch plans its own fit.
      const plan = sim.planHull(sim.ship, model, true);
      expect("refused" in plan).toBe(false);
      if (!("refused" in plan)) expect(plan.fit[mount.id]!.drones).toHaveLength(wants);
    } finally {
      useShipFile(was);
    }
  });
});

describe("the Collect tweak", () => {
  it("is Any loose ore or Targeted only, read by the collector", () => {
    const tweak = tweakOf(DRONE_TWEAKS, "collect");
    expect(tweak?.options.map((option) => option.id)).toEqual(["any", "targeted"]);
    expect(tweak?.default).toBe("any");
  });

  it("Targeted only takes only targeted ore, and none picked leaves the drones holding station", async () => {
    const sim = world({ fuel: true });
    const { ship } = sim;
    sim.devGiveDroneBay();
    sim.toggleDrones();
    await run(sim, TICK, () => hover(ship));
    const pilot = sim.bayDrones[0];
    expect(pilot).toBeDefined();
    const near = loose(PLAIN, ship.x + 300, ship.y);
    const far = loose(PLAIN, ship.x + 500, ship.y);
    sim.ores.push(near, far);
    expect(sim.setDroneTweak(ship, "collect", "targeted")).toBe(true);
    expect(sim.collectorMayTake(pilot, near)).toBe(false);
    expect(sim.collectorPick(pilot)).toBeNull();
    ship.targets = [far];
    expect(sim.collectorMayTake(pilot, far)).toBe(true);
    expect(sim.collectorPick(pilot)).toBe(far);
    // Back to any: the nearest loose ore will do.
    expect(sim.setDroneTweak(ship, "collect", "any")).toBe(true);
    expect(sim.collectorPick(pilot)).toBe(near);
  });
});

describe("the names", () => {
  it("nothing a player reads calls a wingman a drone", () => {
    expect(HULL_USE_NAMES.drone).toBe("Wingman");
    expect(hullName("drone")).toBe("Wingman");
    expect(GROUPS.map((group) => group.title)).not.toContain("Drones");
    expect(GROUPS.some((group) => group.title === "Wingmen")).toBe(true);
    const sim = world({ stationStartParts: 100000 });
    sim.devDock();
    sim.ship.credits = 100000;
    const wingman = sim.buyDrone(sim.ship);
    expect(wingman).not.toBeNull();
    expect(sim.chatter.nameOf(sim, wingman!.ship)).toBe("Your wingman 1");
  });
});
