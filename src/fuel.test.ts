import { afterEach, describe, expect, it } from "vitest";
import { newFitting, tankCapacity } from "./fitting";
import { devCard } from "./chart";
import { MOON_PORT_PARTS } from "./designer/recipes";
import { placeParts } from "./frameParts";
import { homeSim, homeStations, type Home } from "./home";
import type { PartId, ShipModel } from "./parts";
import { roundTrip } from "./save";
import { type Base, dockOf, type Poi, type Sim, type StationSpec, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow } from "./testing";

afterEach(breathe);

const FUEL = "fuel" as PartId;
/** Traffic and nothing to fight it, as records.test.ts has it: the only difference is how it's run. */
const QUIET = {
  ...DEFAULTS,
  trafficPatience: 1e9,
  // Flat goods quotes: these tests read fuel at its flat price.
  quoteEmpty: 1,
  quoteFull: 1,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  chatter: false,
  haulers: false,
  stationUnlocks: false,
  trafficRacers: 3,
  trafficFloaters: 3,
  fuel: true,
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

function dockAt(sim: Sim, ship: Sim["ship"], station: Poi): void {
  const dock = sim.dockPoint(false, station);
  ship.x = ship.px = dock.x;
  ship.y = ship.py = dock.y;
  ship.vx = ship.vy = 0;
}

describe("fuel metering", () => {
  it("burns fuel from every thruster that fires, and the ledger counts it", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuelPerThrust: 0.1 });
    sim.controls.thrust = 1;
    sim.controls.turn = 1;
    await run(sim, 1);
    expect(sim.ship.burned).toBeGreaterThan(0);
    // Nothing has reset the meter yet: it counts what the trip has burned.
    expect(sim.ship.burnTotal).toBe(sim.ship.burned);
    // The tank gave up what it burned, and it starts full.
    expect(sim.ship.fuel).toBeCloseTo(sim.fuelMax(sim.ship) - sim.ship.burned, 9);
    // The world's ledger has lost exactly what the tank has burned.
    expect(sim.itemFlow.get(FUEL)).toBeCloseTo(-sim.ship.burnTotal, 9);
    // Turning costs too: the main thruster alone wouldn't have burned this much.
    expect(sim.ship.burned).toBeGreaterThan(0.1);
  });

  it("burns nothing at all with the switch off, and keeps the ledger as it was", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuel: false });
    sim.controls.thrust = 1;
    await run(sim, 1);
    expect(Math.hypot(sim.ship.vx, sim.ship.vy)).toBeGreaterThan(0);
    expect(sim.ship.burned).toBe(0);
    expect(sim.ship.burnTotal).toBe(0);
    expect(sim.itemFlow.get(FUEL)).toBeUndefined();
  });

  it("burns nothing while the ship coasts", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    sim.ship.vx = 100;
    await run(sim, 1);
    expect(sim.ship.burned).toBe(0);
  });

  it("starts the meter again at a dock, and keeps the total", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    sim.controls.thrust = 1;
    await run(sim, 1);
    const spent = sim.ship.burned;
    expect(spent).toBeGreaterThan(0);
    dockAt(sim, sim.ship, sim.station);
    sim.controls.thrust = 0;
    await run(sim, 0.1);
    expect(sim.ship.burned).toBe(0);
    expect(sim.ship.burnTotal).toBeCloseTo(spent, 9);
  });

  it("keeps the meters in a save", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    sim.controls.thrust = 1;
    await run(sim, 1);
    const loaded = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    roundTrip(sim, loaded);
    expect(loaded.ship.burned).toBe(sim.ship.burned);
    expect(loaded.ship.burnTotal).toBe(sim.ship.burnTotal);
    expect(loaded.ship.fuel).toBe(sim.ship.fuel);
    expect(loaded.itemFlow.get(FUEL)).toBe(sim.itemFlow.get(FUEL));
  });
});

describe("tanks and refuelling", () => {
  it("runs the tank dry, and then burns nothing at all", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    sim.ship.fuel = 0.05;
    sim.controls.thrust = 1;
    await run(sim, 2);
    // A rustle of fuel and no more: the tank is empty and the thrusters are done.
    expect(sim.ship.fuel).toBe(0);
    expect(sim.ship.burned).toBeCloseTo(0.05, 9);
    expect(sim.ship.firing.size).toBe(0);
  });

  it("doesn't accelerate, or even turn, on an empty tank", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    sim.ship.fuel = 0;
    sim.controls.thrust = 1;
    sim.controls.turn = 1;
    await run(sim, 1);
    expect(Math.hypot(sim.ship.vx, sim.ship.vy)).toBe(0);
    expect(sim.ship.spin).toBe(0);
    expect(sim.ship.firing.size).toBe(0);
    expect(sim.ship.burned).toBe(0);
  });

  it("fills the tank at a dock, at what a unit costs, on credit if need be", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuelPrice: 5 });
    const base = sim.bases[0];
    const before = base.account.credits;
    sim.ship.fuel = 0;
    sim.ship.credits = 200;
    dockAt(sim, sim.ship, sim.station);
    await run(sim, 0.1);
    expect(sim.ship.fuel).toBe(sim.fuelMax(sim.ship));
    expect(sim.ship.credits).toBe(200 - sim.fuelMax(sim.ship) * 5);
    // The dock it filled at is paid for it, and a full tank buys nothing more.
    expect(base.account.credits).toBe(before + sim.fuelMax(sim.ship) * 5);
    // Short of the money, it fills all the same, into debt (`docs/starter-system-plan.md`, step 8).
    sim.ship.fuel = 3;
    sim.ship.credits = 10;
    await run(sim, 0.1);
    expect(sim.ship.fuel).toBe(sim.fuelMax(sim.ship));
    expect(sim.ship.credits).toBe(10 - (sim.fuelMax(sim.ship) - 3) * 5);
  });

  it("does nothing at a dock with the switch off", async () => {
    const sim = homeSim(1, { ...QUIET, fuel: false, trafficRacers: 0, trafficFloaters: 0 });
    sim.ship.fuel = 0;
    sim.ship.credits = 200;
    dockAt(sim, sim.ship, sim.station);
    await run(sim, 0.2);
    expect(sim.ship.fuel).toBe(0);
    expect(sim.ship.credits).toBe(200);
  });

  it("heads home with a low tank, rather than out to its field", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0, trafficRecords: false });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    await run(sim, 3);
    expect(sim.oreIn(ship)).toBe(0);
    expect(pilot.isHauling).toBe(false);
    // Nearly dry in the field: getting home is the only thing worth doing.
    ship.fuel = 0.05;
    await run(sim, 3);
    expect(pilot.fuelLow(sim)).toBe(true);
    expect(pilot.isHauling).toBe(true);
    const away = Math.hypot(ship.x - sim.station.x, ship.y - sim.station.y);
    await run(sim, 20);
    expect(Math.hypot(ship.x - sim.station.x, ship.y - sim.station.y)).toBeLessThan(away);
  }, 60000);

  it("sends a record with a low tank to a dock instead of its field", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0 });
    parkAway(sim);
    await run(sim, 5, () => parkAway(sim));
    const pilot = sim.traffic[0];
    const record = pilot.record!;
    expect(record.stage).toBe("mining");
    pilot.ship.fuel = 0.05;
    record.arrive = sim.now;
    sim.step();
    expect(pilot.record!.goal).toBe("dock");
  }, 60000);

  it("turns a record for a dock mid-leg when it counts itself low, as a flown ship does (Q-134)", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0 });
    parkAway(sim);
    await run(sim, 5, () => parkAway(sim));
    const pilot = sim.traffic[0];
    expect(pilot.record).not.toBeNull();
    // Out in open space, a little way off its field, bound back to it.
    const field = sim.field;
    pilot.ship.x = pilot.ship.px = field.x + 6000;
    pilot.ship.y = pilot.ship.py = field.y;
    pilot.record = null;
    expect(sim.recordLeg(pilot, "mine")).toBe(true);
    const leg = pilot.record!;
    expect(leg.goal).toBe("field");
    expect(leg.stage).toBe("travel");
    // A full tank flies the leg on.
    await run(sim, 1, () => parkAway(sim));
    expect(pilot.record).toBe(leg);
    // Low mid-leg: it doesn't wait for the field, its rules pick a dock from where it is.
    pilot.ship.fuel = 0.05;
    await run(sim, 3, () => parkAway(sim));
    const turned = pilot.record!;
    expect(turned).not.toBe(leg);
    expect(turned.goal).toBe("dock");
    expect(turned.weighed).toBe(true);
  }, 60000);
});

describe("tanks as modules", () => {
  /** A hull of its own, with no traffic about: the ship to look at what is fitted. */
  const hull = (model: "racer" | "floater" | "defender" | "drone" | "pirate") =>
    homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, floaterStart: model === "floater", askHull: false });

  it("holds what its tanks hold between them, and every bare hull comes with its own", async () => {
    // The hulls that work the field come with two smalls, so step 2's numbers carry over.
    const racer = hull("racer");
    expect(racer.fuelMax(racer.ship)).toBe(20);
    expect(racer.ship.fuel).toBe(20);
    expect(racer.ship.tankFuel.tankLeft).toBe(10);
    expect(racer.ship.tankFuel.tankRight).toBe(10);
    // A medium beside a small is thirty.
    racer.devSet(racer.ship, "mediumTank", true);
    expect(racer.fuelMax(racer.ship)).toBe(30);
    // Every bare hull, as the yard hands it over: pirates carry a medium either side, defenders a large.
    const capacity = (model: ShipModel) => tankCapacity({ model, ...newFitting(model) });
    expect(["racer", "floater", "drone"].map((model) => capacity(model as ShipModel))).toEqual([20, 20, 20]);
    expect(capacity("pirate")).toBe(40);
    expect(capacity("defender")).toBe(80);
  });

  it("leaks a damaged tank into nothing, and the other keeps what it holds", async () => {
    // A fast leak, so the test doesn't wait a minute and a half.
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuelLeak: 0.1 });
    const { ship } = sim;
    // Ten a side, and the left one takes a hit.
    ship.tankFuel = { tankLeft: 10, tankRight: 10 };
    ship.fuel = 20;
    ship.fit.tankLeft!.wear = 0.6;
    await run(sim, 20);
    // It leaked out of the damaged one alone, and stopped at nothing rather than draining the ship.
    expect(ship.tankFuel.tankLeft).toBe(0);
    expect(ship.tankFuel.tankRight).toBe(10);
    expect(ship.fuel).toBeCloseTo(10, 6);
    // The ledger has lost what leaked, and the tanks still add up to what the ship has.
    expect(sim.itemFlow.get(FUEL)).toBeCloseTo(-10, 6);
  });

  it("loses the fuel in a destroyed tank with it, and the room it held", async () => {
    const sim = hull("racer");
    const { ship } = sim;
    ship.tankFuel = { tankLeft: 10, tankRight: 10 };
    ship.fuel = 20;
    sim.damageModule(ship, 0, -0.35 * 12, 1000);
    expect(ship.fit.tankLeft!.wear).toBe(1);
    expect(ship.tankFuel.tankLeft).toBeUndefined();
    expect(ship.tankFuel.tankRight).toBe(10);
    expect(ship.fuel).toBeCloseTo(10, 9);
    expect(sim.fuelMax(ship)).toBe(10);
    expect(sim.itemFlow.get(FUEL)).toBeCloseTo(-10, 9);
  });

  it("takes a bigger tank aboard empty, and keeps the fuel when it goes", async () => {
    const sim = hull("racer");
    const { ship } = sim;
    ship.tankFuel = { tankLeft: 10, tankRight: 10 };
    ship.fuel = 20;
    dockAt(sim, ship, sim.station);
    sim.devSet(ship, "mediumTank", true);
    // One of the smalls made way for it: the ship's fuel is still what its tanks hold.
    expect(sim.fuelMax(ship)).toBe(30);
    expect(ship.fuel).toBe(20);
    expect(Object.values(ship.tankFuel).reduce<number>((sum, held) => sum + (held ?? 0), 0)).toBeCloseTo(20, 9);
    // The dock fills the room the new tank brought.
    ship.credits = 1000;
    await run(sim, 0.1);
    expect(ship.fuel).toBe(30);
    expect(ship.tankFuel.tankLeft! + ship.tankFuel.tankRight!).toBeCloseTo(30, 9);
  });

  it("keeps tanks out of the shop and off the boards while the switch is off", async () => {
    // The public build is the game it was: no tanks to sell, and no station spending on them.
    const off = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuel: false });
    expect(off.shopLists("smallTank")).toBe(false);
    expect(off.shopLists("mediumTank")).toBe(false);
    // A part that isn't a tank is listed as it always was.
    expect(off.shopLists("bay")).toBe(true);
    const on = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0 });
    expect(on.shopLists("smallTank")).toBe(true);
    expect(on.shopLists("mediumTank")).toBe(true);
  });

  it("keeps each tank's fuel in a save", async () => {
    const sim = hull("racer");
    sim.ship.tankFuel = { tankLeft: 2.5, tankRight: 7 };
    sim.ship.fuel = 9.5;
    const loaded = hull("racer");
    roundTrip(sim, loaded);
    expect(loaded.ship.tankFuel).toEqual({ tankLeft: 2.5, tankRight: 7 });
    expect(loaded.ship.fuel).toBe(9.5);
    expect(loaded.fuelMax(loaded.ship)).toBe(20);
  });
});

describe("fuel out of view", () => {
  it("burns a record's trip as it goes, at its hull's burn for each 1000 of path", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0, recordFuelRacer: 2 });
    const { ship } = sim.traffic[0];
    // Away from the field and the dock, so its first leg is a trip out rather than a rock to mine.
    const station = sim.station;
    ship.x = ship.px = station.x + 900;
    ship.y = ship.py = station.y;
    parkAway(sim);
    sim.step();
    expect(sim.traffic[0].record!.stage).toBe("travel");
    // Five seconds of the trip: what the ship moved is what it burned, at 2 a thousand units.
    let moved = 0;
    let last = { x: ship.x, y: ship.y };
    for (let i = 0; i < Math.round(5 / TICK); i++) {
      parkAway(sim);
      sim.step();
      moved += Math.hypot(ship.x - last.x, ship.y - last.y);
      last = { x: ship.x, y: ship.y };
      expect(sim.traffic[0].record).not.toBeNull();
    }
    expect(moved).toBeGreaterThan(0);
    expect(ship.burned).toBeCloseTo((moved / 1000) * 2, 6);
    expect(sim.itemFlow.get(FUEL)).toBeCloseTo(-ship.burned, 9);
  }, 60000);
});

// Step 3 (`docs/fuel-plan.md`): stations sell fuel only from the stock their hauler brings from the
// moon port's hole, and traffic moves away for good when its station runs low.

/** Home, a second station with a shop a little way round the orbit, and a moon port past it. */
function supplyWorld(tuning: Partial<typeof QUIET & Home> = {}): { sim: Sim; other: Base; port: Base } {
  const sim = homeSim(1, { ...QUIET, trafficRacers: 1, trafficFloaters: 0, trafficRecords: false, fieldOrbitRadius: 60000, fieldOrbitPeriod: 10800, ...tuning });
  const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
  const station = (id: string, name: string, apart: number, parts: StationSpec["parts"]): StationSpec => ({
    id,
    name,
    rotationPeriod: 300,
    orbits: [{ radius: 60000, period: 10800, phase: home + apart, sign: 1 }],
    carryFull: 2000,
    carryNone: 6000,
    parts,
  });
  const port = JSON.parse(JSON.stringify(MOON_PORT_PARTS));
  port.storage.cells = 100000;
  sim.applyLayout(undefined, homeStations(sim, station("other:0", "Ringside", 0.05, placeParts({ shipyard: true })), station("port:0", "Moon port", 0.1, port)));
  return { sim, other: sim.bases[1], port: sim.bases[2] };
}

/** The radio lines said since the last call, by text. */
function said(sim: Sim): string[] {
  const texts = sim.events.flatMap((event) => (event.type === "chatter" ? [event.text] : []));
  sim.events.length = 0;
  return texts;
}

/** Steps a sim, keeping its events. */
function steps(sim: Sim, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) sim.step();
}

describe("the supply chain: real stock", () => {
  it("stocks every station but a fuel-making one once fuel is on, and nothing with it off", async () => {
    const { sim, other, port } = supplyWorld();
    const home = sim.bases[0];
    expect(sim.stockOf(home, FUEL)).toBe(0);
    sim.step();
    expect(sim.stockOf(home, FUEL)).toBe(200);
    expect(sim.stockOf(other, FUEL)).toBe(200);
    expect(sim.makesFuel(port)).toBe(true);
    expect(sim.stockOf(port, FUEL)).toBeLessThan(1);
    // Once only: what's sold since isn't topped up from nowhere.
    home.stock.set(FUEL, 30);
    sim.step();
    expect(sim.stockOf(home, FUEL)).toBe(30);
    expect(sim.fuelShare(home)).toBeCloseTo(0.15, 9);
    // A switch turned on later finds the stations stocked as a fresh world would.
    const off = supplyWorld({ fuel: false }).sim;
    await run(off, 1);
    expect(off.needsItem(off.bases[0], FUEL)).toBe(false);
    expect(off.stockOf(off.bases[0], FUEL)).toBe(0);
    off.tuning.fuel = true;
    off.step();
    expect(off.stockOf(off.bases[0], FUEL)).toBe(200);
  });

  it("fills a tank from the station's stock, takes it out of storage, and stops at none", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, fuelPrice: 5 });
    const base = sim.bases[0];
    sim.step();
    base.stock.set(FUEL, 26);
    sim.ship.fuel = 0;
    sim.ship.credits = 1000;
    dockAt(sim, sim.ship, sim.station);
    await run(sim, 0.1);
    expect(sim.ship.fuel).toBe(20);
    expect(sim.stockOf(base, FUEL)).toBe(6);
    expect(sim.ship.credits).toBe(1000 - 20 * 5);
    // Six left: the next fill takes them, and then the ship waits short.
    sim.ship.fuel = 0;
    await run(sim, 0.1);
    expect(sim.ship.fuel).toBe(6);
    expect(sim.stockOf(base, FUEL)).toBe(0);
    expect(sim.fuelHere()).toBe(0);
    await run(sim, 1);
    expect(sim.ship.fuel).toBe(6);
    expect(sim.ship.credits).toBe(1000 - 26 * 5);
  });

  it("brings fuel from the moon port on a lane hauler while the station's price for it beats the port's", async () => {
    const { sim, port } = supplyWorld({ haulers: true, stationStartCredits: 10000, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull });
    const home = sim.bases[0];
    sim.step();
    home.stock.set(FUEL, 50);
    port.stock.set(FUEL, 120);
    const credits = port.account.credits;
    sim.setLanes([{ id: "l1", stops: [port.id, home.id], haulers: 1 }]);
    sim.step();
    const hauler = sim.laneHaulers[0];
    // Bought at the hole's worth, as long as the station's price, with what's aboard counted in,
    // still beats it: the price is whole credits, so it stops a little short of the target.
    const brought = hauler.items.get(FUEL) ?? 0;
    expect(brought).toBeGreaterThan(100);
    expect(brought).toBeLessThanOrEqual(122);
    expect(port.account.credits).toBeGreaterThanOrEqual(credits + brought * 5);
    // Its own tank burns as it flies, and fills again at the other end.
    for (let i = 0; i < 900 / TICK && !(hauler.bound === home.id && hauler.traded); i++) {
      sim.step();
      sim.events.length = 0;
    }
    expect(sim.dockedAt(hauler.ship)).toBe(home.body);
    expect(hauler.ship.burnTotal).toBeGreaterThan(0);
    expect(hauler.ship.fuel).toBeCloseTo(sim.fuelMax(hauler.ship), 6);
    expect(sim.stockOf(home, FUEL)).toBeGreaterThanOrEqual(50 + brought - sim.fuelMax(hauler.ship));
    expect(hauler.items.get(FUEL) ?? 0).toBe(0);
    // It made money on the fuel: what it holds now, counting what it paid for any load it took on for the way back.
    const load = [...hauler.items.keys()].reduce((sum, id) => sum + (hauler.paid.get(id) ?? 0), 0);
    expect(hauler.ship.credits + load).toBeGreaterThan(DEFAULTS.laneStartCredits);
    // A full station asks for none, and the port never does.
    home.stock.set(FUEL, 200);
    expect(sim.needsItem(home, FUEL)).toBe(false);
    expect(sim.needsItem(port, FUEL)).toBe(false);
  }, 120000);

  it("fuels pirates at their base from nothing, booked in the ledger", async () => {
    const sim = homeSim(1, { ...QUIET, trafficRacers: 0, trafficFloaters: 0, pirates: 1, fuelPrice: 0 });
    const pirate = sim.fighters.find((pilot) => pilot.ship.faction === "pirate")!.ship;
    // The player by the pirate base, so its pirate is flown and fills at its dock.
    sim.ship.x = sim.ship.px = pirate.x + 600;
    sim.ship.y = sim.ship.py = pirate.y;
    sim.step();
    pirate.fuel = 0;
    pirate.tankFuel = {};
    const flow = sim.itemFlow.get(FUEL) ?? 0;
    const burned = pirate.burnTotal;
    sim.step();
    expect(sim.isHome(pirate)).toBe(true);
    expect(pirate.fuel).toBeGreaterThan(19);
    expect((sim.itemFlow.get(FUEL) ?? 0) - flow).toBeCloseTo(pirate.fuel + pirate.burnTotal - burned, 9);
  });

  it("draws the station's tank at its share of the target, and the dev card has a fuel bar", async () => {
    const { sim } = supplyWorld();
    const home = sim.bases[0];
    sim.step();
    home.stock.set(FUEL, 50);
    expect(sim.fuelShare(home)).toBe(0.25);
    expect(devCard(sim, home)!.storage).toContainEqual({ label: "Fuel", held: 50, target: 200, quote: Math.round(sim.quote(home, FUEL)) });
  });
});

describe("the supply chain: traffic leaving", () => {
  /** Home's one miner docked there, its line at the top of the band and home's stock at `stock`. */
  function shortWorld(stock: number, tuning: Partial<typeof QUIET & Home> = {}) {
    const made = supplyWorld({ chatter: true, ...tuning });
    const { sim } = made;
    const home = sim.bases[0];
    const pilot = sim.traffic[0];
    sim.step();
    said(sim);
    home.stock.set(FUEL, stock);
    pilot.fuelLine = 1;
    pilot.fuelChecked = false;
    dockAt(sim, pilot.ship, home.body);
    return { ...made, home, pilot };
  }

  it("rolls each miner's line in the band, once, and keeps it in a save", async () => {
    const { sim } = supplyWorld({ trafficRacers: 4 });
    const rolled = sim.traffic.map((pilot) => sim.fuelLineOf(pilot));
    for (const line of rolled) {
      expect(line).toBeGreaterThanOrEqual(0.1);
      expect(line).toBeLessThanOrEqual(0.25);
    }
    expect(new Set(rolled).size).toBe(rolled.length);
    expect(sim.traffic.map((pilot) => sim.fuelLineOf(pilot))).toEqual(rolled);
    const loaded = supplyWorld({ trafficRacers: 4 }).sim;
    roundTrip(sim, loaded);
    expect(loaded.traffic.map((pilot) => pilot.fuelLine)).toEqual(sim.traffic.map((pilot) => pilot.fuelLine));
    // A save from before lines rolls one the first time it's needed.
    loaded.traffic[0].fuelLine = null;
    const line = loaded.fuelLineOf(loaded.traffic[0]);
    expect(line).toBeGreaterThanOrEqual(0.1);
    expect(line).toBeLessThanOrEqual(0.25);
  });

  it("moves a miner whose line is above the stock to the nearest station above its line, and says so", async () => {
    const { sim, home, other, pilot } = shortWorld(10);
    sim.step();
    expect(pilot.ship.home).toBe(other.id);
    expect(pilot.working).toBe(sim.ownField(pilot.ship).id);
    expect(pilot.movedFrom).toEqual([home.id]);
    expect(home.moved).toEqual({ in: 0, out: 1 });
    expect(other.moved).toEqual({ in: 1, out: 0 });
    expect(said(sim)).toContain("Fuel's down to 5% here. I'm moving to Ringside.");
    steps(sim, 2);
    expect(sim.events.some((event) => event.type === "chatter" && event.text === "Copy, safe flight." && event.speaker === null)).toBe(true);
    expect(devCard(sim, home)!.notes).toContain("Miners moved: 0 in, 1 out");
    // The move is in a save.
    const loaded = supplyWorld({ chatter: true }).sim;
    roundTrip(sim, loaded);
    expect(loaded.traffic[0].movedFrom).toEqual([home.id]);
    expect(loaded.bases[0].moved).toEqual({ in: 0, out: 1 });
  });

  it("keeps a miner whose line is below the stock, and one with nowhere to go", async () => {
    const above = shortWorld(60);
    above.sim.step();
    expect(above.pilot.ship.home).toBe(above.home.id);
    const nowhere = shortWorld(10);
    nowhere.other.stock.set(FUEL, 20);
    nowhere.sim.step();
    expect(nowhere.pilot.ship.home).toBe(nowhere.home.id);
    expect(nowhere.home.moved.out).toBe(0);
    // Once a stay: it doesn't ask again until it has left the dock.
    nowhere.other.stock.set(FUEL, 200);
    nowhere.sim.step();
    expect(nowhere.pilot.ship.home).toBe(nowhere.home.id);
  });

  /** Home's one miner at the other station, empty and too low for its trip home with the margin. */
  function lowAway(stock: number, share: number, tuning: Partial<typeof QUIET & Home> = {}) {
    const made = shortWorld(200, tuning);
    const { sim, other, pilot } = made;
    other.stock.set(FUEL, stock);
    dockAt(sim, pilot.ship, other.body);
    // Moving with the station, as a ship that's been waiting there is.
    const [now, before] = [false, true].map((previous) => sim.dockPoint(previous, other.body));
    Object.assign(pilot.ship, { vx: (now.x - before.x) / TICK, vy: (now.y - before.y) / TICK });
    // Far enough from home for the margin to count.
    (pilot as unknown as { fuelCheckAt: number }).fuelCheckAt = 0;
    const trip = pilot.homeNeed(sim) / sim.tuning.fuelReturn;
    pilot.ship.fuel = trip * share;
    return { ...made, trip };
  }

  it("goes on home from a station that can't fill it, when its fuel covers the trip, and waits there when it doesn't", async () => {
    const { sim, home, other, pilot, trip } = lowAway(0, 1.45, { trafficRecords: false, rockCount: 0 });
    expect(trip).toBeGreaterThan(0);
    expect(pilot.fuelLow(sim)).toBe(true);
    expect(sim.fuelStopFor(pilot)).toBe(home);
    // Fuel to be had and paid for here: no need to go on.
    other.stock.set(FUEL, 200);
    pilot.ship.credits = 500;
    expect(sim.fuelStopFor(pilot)).toBeNull();
    // Broke, it still buys: fuel comes on credit (`docs/starter-system-plan.md`, step 8).
    pilot.ship.credits = 0;
    expect(sim.fuelStopFor(pilot)).toBeNull();
    // None to be had here: home.
    other.stock.set(FUEL, 0);
    expect(sim.fuelStopFor(pilot)).toBe(home);
    // Not enough for the trip, and nowhere nearer.
    pilot.ship.fuel = trip * 0.5;
    expect(sim.fuelStopFor(pilot)).toBeNull();
    pilot.ship.fuel = trip * 1.45;
    // It flies all the way (with no rocks to dodge: those cost far more than the estimate), though its fuel passes for enough on the way there.
    let there = false;
    let lowest = Infinity;
    for (let i = 0; i < 400 / TICK && !there; i++) {
      other.stock.set(FUEL, 0);
      sim.step();
      sim.events.length = 0;
      there = sim.stopAt(pilot.ship) === home;
      lowest = Math.min(lowest, pilot.ship.fuel);
      await breatheNow(i);
    }
    expect(there).toBe(true);
    expect(lowest).toBeGreaterThan(0);
  }, 60000);

  it("sends a record on from a dry station too", () => {
    const { sim, home, pilot } = lowAway(0, 1.45);
    sim.recordLeg(pilot, "haul");
    expect(pilot.record).toMatchObject({ goal: "dock", target: home.id });
  });

  it("never moves back to a station it left, nor anywhere its tank can't reach", async () => {
    const { sim, home, other, pilot } = shortWorld(10);
    sim.step();
    expect(pilot.ship.home).toBe(other.id);
    // Its new home runs low too, and the only one above its line is the one it left.
    home.stock.set(FUEL, 200);
    other.stock.set(FUEL, 10);
    dockAt(sim, pilot.ship, other.body);
    pilot.fuelChecked = false;
    sim.step();
    expect(pilot.ship.home).toBe(other.id);
    // A miner whose tank can't reach the next station, at a dock with none to sell it, stays.
    const far = shortWorld(0);
    far.pilot.ship.fuel = 0.01;
    far.sim.step();
    expect(far.pilot.ship.home).toBe(far.home.id);
  });

  /** A record of home's one miner, out of view, docking at home with the stock at 10 and its line at the top. */
  async function recordDocking(tuning: Partial<typeof QUIET> = {}) {
    const { sim, other } = supplyWorld({ chatter: true, trafficRecords: true, ...tuning });
    const home = sim.bases[0];
    parkAway(sim);
    await run(sim, 5, () => parkAway(sim));
    const pilot = sim.traffic[0];
    pilot.ship.fuel = 0.05;
    pilot.record!.arrive = sim.now;
    parkAway(sim);
    sim.step();
    pilot.record!.target = home.id;
    home.stock.set(FUEL, 10);
    pilot.fuelLine = 1;
    pilot.record!.arrive = sim.now;
    sim.events.length = 0;
    parkAway(sim);
    return { sim, home, other, pilot };
  }

  it("says a record's move when the player can hear it", async () => {
    const { sim, other, pilot } = await recordDocking({ chatterRange: 1e9 });
    sim.step();
    expect(pilot.record).not.toBeNull();
    expect(pilot.ship.home).toBe(other.id);
    // The stock it left: its own fill took the last 10.
    expect(said(sim)).toContain("Fuel's down to 0% here. I'm moving to Ringside.");
  }, 60000);

  it("moves a trip record at its dock visit by the same rule, saying nothing out of earshot", async () => {
    const { sim, home, other, pilot } = await recordDocking();
    expect(pilot.record!.goal).toBe("dock");
    sim.step();
    // It refuelled from the real stock, then moved, and its next trip is to the new home's field.
    expect(sim.stockOf(home, FUEL)).toBe(0);
    expect(pilot.ship.fuel).toBeCloseTo(10.05, 6);
    expect(pilot.ship.home).toBe(other.id);
    expect(pilot.movedFrom).toEqual([home.id]);
    expect(home.moved).toEqual({ in: 0, out: 1 });
    expect(other.moved).toEqual({ in: 1, out: 0 });
    expect(pilot.working).toBe(sim.ownField(pilot.ship).id);
    expect(pilot.record).not.toBeNull();
    expect(said(sim)).toEqual([]);
    // Each dock visit checks afresh: with its new home short and the old one forgotten, it moves on.
    pilot.record!.goal = "dock";
    pilot.record!.target = other.id;
    pilot.record!.arrive = sim.now;
    other.stock.set(FUEL, 10);
    home.stock.set(FUEL, 200);
    pilot.movedFrom = [];
    parkAway(sim);
    sim.step();
    expect(pilot.ship.home).toBe(home.id);
    expect(other.moved.out).toBe(1);
  }, 60000);

  it("never moves drones or defenders, and does nothing with fuel off", async () => {
    const { sim, home } = shortWorld(10, { testDrones: 1, defenders: 1 });
    const drone = sim.drones[0];
    const defender = sim.fighters.find((pilot) => pilot.ship.faction === "defender")!;
    const homes = [drone.ship.home, defender.ship.home];
    dockAt(sim, drone.ship, home.body);
    dockAt(sim, defender.ship, home.body);
    await run(sim, 0.5);
    expect([drone.ship.home, defender.ship.home]).toEqual(homes);
    const off = shortWorld(10);
    off.sim.tuning.fuel = false;
    off.sim.step();
    expect(off.pilot.ship.home).toBe(off.home.id);
  });
});

describe("running dry", () => {
  /** Traffic flown wherever it is, so ships placed far out stay ships. */
  function dryWorld(tuning: Partial<typeof QUIET> = {}) {
    const sim = homeSim(1, { ...QUIET, trafficRecords: false, fighterRecords: false, ...tuning });
    parkAway(sim);
    // Open space beside the home field, clear of its rocks and of the station.
    const field = sim.miningFields()[0];
    const spot = { x: field.poi.x + field.radius + 3000, y: field.poi.y };
    return { sim, spot };
  }

  function place(ship: Sim["ship"], x: number, y: number, vx = 0, vy = 0): void {
    ship.x = ship.px = x;
    ship.y = ship.py = y;
    ship.vx = vx;
    ship.vy = vy;
  }

  /** A pilot that does nothing at all: its ship only drifts, burning nothing. */
  function inert(pilot: { ship: Sim["ship"]; update: (sim: Sim) => void }): void {
    pilot.update = () => {
      const { controls } = pilot.ship;
      controls.thrust = 0;
      controls.strafe = 0;
      controls.turn = 0;
      controls.fire = false;
      controls.retro = false;
      controls.stabilize = false;
    };
  }

  function empty(ship: Sim["ship"]): void {
    for (const mount of Object.keys(ship.tankFuel) as (keyof typeof ship.tankFuel)[]) ship.tankFuel[mount] = 0;
    ship.fuel = 0;
  }

  it("calls when the tank runs empty, drifting on, and refuelling clears the call", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 0, trafficFloaters: 0, chatter: true });
    place(sim.ship, spot.x, spot.y, 30, -10);
    sim.devEmptyTank();
    sim.controls.thrust = 1;
    sim.step();
    expect(sim.ship.fuelCall).toBe(sim.now);
    // Nothing fires on an empty tank: it keeps its momentum.
    expect(sim.ship.vx).toBeCloseTo(30, 2);
    expect(sim.ship.vy).toBeCloseTo(-10, 2);
    // The player's call is in the HUD, not on the radio.
    expect(said(sim).filter((text) => text.includes("fumes"))).toEqual([]);
    const started = sim.ship.fuelCall;
    sim.step();
    expect(sim.ship.fuelCall).toBe(started);
    sim.fillTank(sim.ship);
    sim.step();
    expect(sim.ship.fuelCall).toBeNull();
  });

  it("puts a traffic ship's call on the radio, and keeps a calling ship out of the records", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 2, trafficFloaters: 0, chatter: true, trafficRecords: true });
    const [stranded, other] = sim.traffic;
    // Within radio range of the player, so the line is heard.
    place(sim.ship, spot.x, spot.y + 200);
    place(stranded.ship, spot.x, spot.y);
    place(other.ship, spot.x, spot.y + 200000);
    inert(other);
    empty(stranded.ship);
    sim.step();
    expect(stranded.ship.fuelCall).not.toBeNull();
    expect(said(sim)).toContain("Running on fumes out here. Anyone spare some fuel?");
    // Both out of the camera's way now: the other sleeps as a record, the caller stays a ship.
    parkAway(sim);
    for (let i = 0; i < 20; i++) sim.step();
    expect(other.record).not.toBeNull();
    expect(stranded.record).toBeNull();
  });

  it("wakes a sleeping record in reach to answer a call, and leaves one out of reach asleep", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 2, trafficFloaters: 0, trafficRecords: true, fuelRecordReach: 3000, chatter: true });
    const [caller, sleeper] = sim.traffic;
    inert(caller);
    empty(caller.ship);
    // Out in the open, still while it falls asleep; woken, it flies as its own pilot again.
    const fly = sleeper.update.bind(sleeper);
    inert(sleeper);
    place(sleeper.ship, spot.x, spot.y);
    for (let i = 0; i < 20 && !sleeper.record; i++) sim.step();
    expect(sleeper.record).not.toBeNull();
    sleeper.update = fly;
    expect(caller.record).toBeNull();
    sim.fillTank(sleeper.ship);
    /** Puts the caller this far from where the sleeper's record has it, clear of every dock. */
    const beside = (distance: number) => place(caller.ship, sleeper.ship.x + distance, sleeper.ship.y);
    const look = () => {
      for (let i = 0; i < Math.round(sim.tuning.fuelRescueCheck / TICK) + 1; i++) {
        beside(distanceNow);
        sim.step();
      }
    };
    // Out of reach, though its tenth of a tank would fly it there: it sleeps on.
    let distanceNow = 4000;
    expect((distanceNow / 1000) * sim.fuelPerLength(sleeper.ship)).toBeLessThan(sim.fuelMax(sleeper.ship) * 0.1);
    look();
    expect(caller.ship.fuelCall).not.toBeNull();
    expect(sleeper.record).not.toBeNull();
    expect(sleeper.rescuing).toBeNull();
    distanceNow = 2000;
    // In reach, but at a dock's mouth: woken it would dock at once, so it sleeps on.
    const record = sleeper.record!;
    const leg = { path: record.path, aim: record.aim, depart: record.depart, arrive: record.arrive };
    const station = sim.bases[0].body;
    const dock = sim.dockPoint(false, station);
    const out = Math.hypot(dock.x - station.x, dock.y - station.y);
    // Just outside the dock, as a record coming in sits a tick or two before it's there.
    const edge = dockOf(station)!.size * Math.SQRT2 + 40;
    const mouth = { x: dock.x + ((dock.x - station.x) / out) * edge, y: dock.y + ((dock.y - station.y) / out) * edge };
    Object.assign(record, { path: [mouth, mouth], depart: sim.now, arrive: sim.now + 1e6 });
    look();
    expect(Math.hypot(sleeper.ship.x - mouth.x, sleeper.ship.y - mouth.y)).toBeLessThan(50);
    expect(sim.isDocked(sleeper.ship)).toBe(false);
    expect(sleeper.record).not.toBeNull();
    expect(sleeper.rescuing).toBeNull();
    Object.assign(record, leg);
    // The jump to the dock and back was metered as flown: top it up again.
    sim.fillTank(sleeper.ship);
    // Out on its leg in reach: it wakes where its record has it and flies the rescue.
    look();
    expect(sleeper.record).toBeNull();
    expect(sleeper.rescuing).toBe(caller.ship);
    expect(said(sim)).toContain("On my way. Hold tight.");
    // It stays flown on the way, and gets there: the transfer starts alongside.
    for (let i = 0; i < 3000 && caller.ship.fuelFrom !== sleeper.ship; i++) sim.step();
    expect(sleeper.record).toBeNull();
    expect(caller.ship.fuelFrom).toBe(sleeper.ship);
  });

  it("sends the nearest ship over 80% whose trip costs under 10% of its tank, and only one", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 5, trafficFloaters: 0, chatter: true });
    const [caller, low, near, far, beyond] = sim.traffic;
    for (const pilot of sim.traffic) inert(pilot);
    place(sim.ship, spot.x, spot.y - 300);
    place(caller.ship, spot.x, spot.y);
    empty(caller.ship);
    // Nearest, but at 70%: not enough to spare.
    sim.fillTank(low.ship);
    low.ship.fuel = sim.fuelMax(low.ship) * 0.7;
    low.ship.tankFuel = {};
    place(low.ship, spot.x + 500, spot.y);
    sim.fillTank(near.ship);
    sim.fillTank(far.ship);
    sim.fillTank(beyond.ship);
    place(near.ship, spot.x + 1500, spot.y);
    place(far.ship, spot.x - 2500, spot.y);
    // A tenth of a racer's tank flies about 9,500: this one is past it.
    const reach = ((sim.fuelMax(beyond.ship) * 0.1) / sim.fuelPerLength(beyond.ship)) * 1000;
    place(beyond.ship, spot.x, spot.y + reach + 500);
    sim.tuning.fuelPlayerGives = false;
    sim.step();
    expect(near.rescuing).toBe(caller.ship);
    expect([low, far, beyond].map((pilot) => pilot.rescuing)).toEqual([null, null, null]);
    expect(said(sim)).toContain("On my way. Hold tight.");
    // Later looks leave a call with its rescuer: nobody else is sent.
    for (let i = 0; i < Math.round(sim.tuning.fuelRescueCheck / TICK) + 2; i++) sim.step();
    expect(sim.traffic.filter((pilot) => pilot.rescuing === caller.ship)).toEqual([near]);
  });

  it("opens the call again when its rescuer is wrecked, and the next one takes it", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 3, trafficFloaters: 0 });
    const [caller, first, second] = sim.traffic;
    for (const pilot of sim.traffic) inert(pilot);
    place(caller.ship, spot.x, spot.y);
    empty(caller.ship);
    sim.fillTank(first.ship);
    sim.fillTank(second.ship);
    place(first.ship, spot.x + 1000, spot.y);
    place(second.ship, spot.x + 2000, spot.y);
    sim.step();
    expect(first.rescuing).toBe(caller.ship);
    first.ship.critical = 5;
    sim.step();
    expect(first.rescuing).toBeNull();
    for (let i = 0; i < Math.round(sim.tuning.fuelRescueCheck / TICK) + 1; i++) sim.step();
    expect(second.rescuing).toBe(caller.ship);
  });

  it("never sends a docked, towing or fleeing ship, a defender, a pirate or the player", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 4, trafficFloaters: 0, defenders: 1, pirates: 1 });
    const [caller, docked, towing, fleeing] = sim.traffic;
    for (const pilot of [...sim.traffic, ...sim.fighters]) inert(pilot);
    place(caller.ship, spot.x, spot.y);
    empty(caller.ship);
    for (const pilot of [docked, towing, fleeing]) sim.fillTank(pilot.ship);
    dockAt(sim, docked.ship, sim.bases[0].body);
    place(towing.ship, spot.x + 300, spot.y);
    towing.towRock = sim.rocks[0];
    place(fleeing.ship, spot.x - 300, spot.y);
    (fleeing as unknown as { fleeing: boolean }).fleeing = true;
    sim.fighters.forEach((pilot, i) => {
      sim.fillTank(pilot.ship);
      place(pilot.ship, spot.x, spot.y + 300 + i * 300);
    });
    sim.fillTank(sim.ship);
    place(sim.ship, spot.x, spot.y - 300);
    expect(sim.fighters.length).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) sim.step();
    expect(caller.ship.fuelCall).not.toBeNull();
    expect([...sim.traffic, ...sim.fighters].filter((pilot) => pilot.rescuing)).toEqual([]);
  });

  it("transfers alongside until the taker has its trip home, with the total unchanged and no flow back", () => {
    const { sim } = dryWorld({ trafficRacers: 1, trafficFloaters: 0 });
    const [giver] = sim.traffic;
    inert(giver);
    // Near home, the player's trip back is short.
    const dock = sim.dockPoint(false, sim.bases[0].body);
    place(sim.ship, dock.x + 1500, dock.y + 1500);
    place(giver.ship, sim.ship.x + 30, sim.ship.y);
    sim.devEmptyTank();
    sim.fillTank(giver.ship);
    const total = sim.ship.fuel + giver.ship.fuel;
    sim.step();
    expect(sim.ship.fuelFrom).toBe(giver.ship);
    expect(sim.ship.fuel).toBeCloseTo(sim.tuning.fuelTransferRate * TICK, 9);
    expect(sim.ship.fuel + giver.ship.fuel).toBeCloseTo(total, 9);
    // The call clears once there's fuel; the transfer goes on.
    sim.step();
    expect(sim.ship.fuelCall).toBeNull();
    expect(sim.ship.fuelFrom).toBe(giver.ship);
    for (let i = 0; i < 2000 && sim.ship.fuelFrom; i++) sim.step();
    expect(sim.ship.fuelFrom).toBeNull();
    const need = sim.clickPilot.homeNeed(sim);
    expect(sim.ship.fuel).toBeCloseTo(need, 1);
    expect(giver.ship.fuel).toBeGreaterThan(sim.fuelMax(giver.ship) * 0.5);
    expect(sim.ship.fuel + giver.ship.fuel).toBeCloseTo(total, 9);
    // Nothing flows back or on: the player is past 10%, the giver is no taker.
    const after = [sim.ship.fuel, giver.ship.fuel];
    for (let i = 0; i < 60; i++) sim.step();
    expect([sim.ship.fuel, giver.ship.fuel]).toEqual(after);
  });

  it("stops at the giver's half, and when they drift apart", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 1, trafficFloaters: 0 });
    const [giver] = sim.traffic;
    inert(giver);
    // Far from home, the player wants more than the giver will part with.
    place(sim.ship, spot.x, spot.y);
    place(giver.ship, spot.x + 30, spot.y);
    sim.devEmptyTank();
    sim.fillTank(giver.ship);
    giver.ship.fuel = sim.fuelMax(giver.ship) * 0.55;
    giver.ship.tankFuel = {};
    expect(sim.clickPilot.homeNeed(sim)).toBeGreaterThan(sim.fuelMax(giver.ship) * 0.05);
    for (let i = 0; i < 2000; i++) sim.step();
    expect(sim.ship.fuelFrom).toBeNull();
    expect(giver.ship.fuel).toBeCloseTo(sim.fuelMax(giver.ship) * 0.5, 6);
    // Again from empty, and this time they drift apart part-way.
    sim.devEmptyTank();
    sim.fillTank(giver.ship);
    sim.step();
    expect(sim.ship.fuelFrom).toBe(giver.ship);
    place(giver.ship, spot.x + 500, spot.y);
    const held = sim.ship.fuel;
    sim.step();
    expect(sim.ship.fuelFrom).toBeNull();
    expect(sim.ship.fuel).toBe(held);
    // Too fast past each other: no transfer starts.
    sim.devEmptyTank();
    place(giver.ship, spot.x + 30, spot.y, sim.tuning.fuelTransferSpeed + 5, 0);
    sim.step();
    expect(sim.ship.fuelFrom).toBeNull();
  });

  it("gives from the player only with Player gives fuel on, and trades pirates only with pirates", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 1, trafficFloaters: 0 });
    const [taker] = sim.traffic;
    inert(taker);
    place(sim.ship, spot.x, spot.y);
    place(taker.ship, spot.x + 30, spot.y);
    sim.fillTank(sim.ship);
    empty(taker.ship);
    sim.tuning.fuelPlayerGives = false;
    sim.step();
    expect(taker.ship.fuelFrom).toBeNull();
    expect(taker.ship.fuel).toBe(0);
    sim.tuning.fuelPlayerGives = true;
    sim.step();
    expect(taker.ship.fuelFrom).toBe(sim.ship);
    expect(taker.ship.fuel).toBeGreaterThan(0);
    const as = (faction: Sim["ship"]["faction"]) => ({ ...sim.ship, faction });
    expect(sim.tradesFuel(as("pirate"), as(null))).toBe(false);
    expect(sim.tradesFuel(as("pirate"), as("defender"))).toBe(false);
    expect(sim.tradesFuel(as("pirate"), as("pirate"))).toBe(true);
    expect(sim.tradesFuel(as("defender"), as(null))).toBe(true);
  });

  it("costs an unmeasured hull the floater's burn, so its trip home is never free", () => {
    const { sim } = dryWorld({ trafficRacers: 0, trafficFloaters: 0 });
    for (const model of ["hauler", "drone", "floaterCopy"] as ShipModel[]) {
      expect(sim.fuelPerLength({ ...sim.ship, model })).toBe(sim.tuning.recordFuelFloater);
    }
    expect(sim.fuelPerLength({ ...sim.ship, model: "racer" })).toBe(sim.tuning.recordFuelRacer);
  });

  it("does nothing with fuel off: nobody calls, gives or takes", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 2, trafficFloaters: 0, fuel: false });
    const [taker, giver] = sim.traffic;
    inert(taker);
    inert(giver);
    place(taker.ship, spot.x, spot.y);
    place(giver.ship, spot.x + 30, spot.y);
    empty(taker.ship);
    for (let i = 0; i < 10; i++) sim.step();
    expect(sim.ships.filter((ship) => ship.fuelCall !== null || ship.fuelFrom !== null)).toEqual([]);
    expect(sim.traffic.filter((pilot) => pilot.rescuing)).toEqual([]);
    expect(taker.ship.fuel).toBe(0);
  });

  it("flies a rescue: the rescuer comes alongside, fills the caller and goes back to work", async () => {
    const { sim, spot } = dryWorld({ trafficRacers: 2, trafficFloaters: 0, chatter: true });
    const [caller, rescuer] = sim.traffic;
    place(sim.ship, spot.x - 300, spot.y - 300);
    place(caller.ship, spot.x, spot.y, 8, 4);
    place(rescuer.ship, spot.x - 1500, spot.y + 800);
    sim.fillTank(rescuer.ship);
    expect(sim.devStrandMiner()).toBe(true);
    expect(caller.ship.fuel).toBe(0);
    sim.tuning.fuelPlayerGives = false;
    const lines: string[] = [];
    let taking = false;
    for (let i = 0; i < Math.round(120 / TICK); i++) {
      sim.step();
      lines.push(...said(sim));
      if (caller.ship.fuelFrom === rescuer.ship) taking = true;
      if (taking && !rescuer.rescuing) break;
      await breatheNow(i);
    }
    expect(taking).toBe(true);
    expect(rescuer.rescuing).toBeNull();
    expect(caller.ship.fuelCall).toBeNull();
    expect(caller.ship.fuel).toBeGreaterThan(0);
    expect(lines).toContain("On my way. Hold tight.");
    expect(lines).toContain("There you go, safe flight.");
    sim.step();
    expect(rescuer.task).not.toBe("rescuing");
  }, 60000);

  it("keeps a rescue and a call in a save", () => {
    const { sim, spot } = dryWorld({ trafficRacers: 2, trafficFloaters: 0 });
    const [caller, rescuer] = sim.traffic;
    for (const pilot of sim.traffic) inert(pilot);
    place(caller.ship, spot.x, spot.y);
    place(rescuer.ship, spot.x + 1000, spot.y);
    empty(caller.ship);
    sim.fillTank(rescuer.ship);
    sim.step();
    expect(rescuer.rescuing).toBe(caller.ship);
    const loaded = homeSim(1, { ...QUIET, trafficRecords: false, fighterRecords: false, trafficRacers: 2, trafficFloaters: 0 });
    roundTrip(sim, loaded);
    expect(loaded.traffic[1].rescuing).toBe(loaded.traffic[0].ship);
    expect(loaded.traffic[0].ship.fuelCall).toBe(caller.ship.fuelCall);
  });
});
