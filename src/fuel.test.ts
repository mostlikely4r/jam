import { afterEach, describe, expect, it } from "vitest";
import { newFitting, tankCapacity } from "./fitting";
import { devCard } from "./chart";
import { MOON_PORT_PARTS } from "./designer/recipes";
import { placeParts } from "./frameParts";
import { homeSim, homeStations } from "./home";
import type { PartId, ShipModel } from "./parts";
import { roundTrip } from "./save";
import { type Base, type Poi, type Sim, type StationSpec, TICK } from "./sim";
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

  it("fills the tank at a dock, at what a unit costs, as far as the ship can pay", async () => {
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
    sim.ship.fuel = 3;
    sim.ship.credits = 10;
    await run(sim, 0.1);
    expect(sim.ship.fuel).toBe(5);
    expect(sim.ship.credits).toBe(0);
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
function supplyWorld(tuning: Partial<typeof QUIET> = {}): { sim: Sim; other: Base; port: Base } {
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
    sim.setLanes([{ id: "l1", from: port.id, to: home.id, haulers: 1 }]);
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
    expect(hauler.ship.credits).toBeGreaterThan(DEFAULTS.laneStartCredits);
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
  function shortWorld(stock: number, tuning: Partial<typeof QUIET> = {}) {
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
    // A miner whose tank can't reach the next station, and can't buy more, stays.
    const far = shortWorld(10);
    far.pilot.ship.fuel = 0.01;
    far.pilot.ship.credits = 0;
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
