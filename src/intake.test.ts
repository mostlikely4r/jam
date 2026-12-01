import { describe, expect, it } from "vitest";
import { partOn } from "./frameParts";
import { homeSim, type Home } from "./home";
import { hullMax } from "./fitting";
import type { PartId } from "./parts";
import { roundTrip } from "./save";
import { onBody, ringOf, TICK, type Sim } from "./sim";
import { DEFAULTS, type Tuning } from "./tuning";

const ORE = "ore" as PartId;
const FUEL = "fuel" as PartId;
const AMMO = "ammo" as PartId;

/**
 * The plain home with its station's service ring and interior on (`docs/docking-plan.md`, step 3):
 * the player alone, fuel on, flat quotes, and credits to spend.
 */
function world(credits = 1000): Sim {
  const settings = {
    ...DEFAULTS,
    stationInterior: true,
    stationIntake: true,
    fuel: true,
    trafficPatience: 1e9,
    pirates: 0,
    defenders: 0,
    testDrones: 0,
    chatter: false,
    haulers: false,
    trafficRacers: 0,
    trafficFloaters: 0,
    rockCount: 0,
    floaterStart: false,
  } as Tuning & Partial<Home>;
  const sim = homeSim(1, settings);
  sim.ship.credits = credits;
  return sim;
}

function ring(sim: Sim) {
  const found = ringOf(sim.station);
  if (!found) throw new Error("the station has no service ring");
  return found;
}

/** Puts the player at a spot in the station's axes, at `speed` against the station that carries it. */
function put(sim: Sim, local: { x: number; y: number }, speed = 0): void {
  const at = onBody(sim.station, local);
  Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: speed, vy: 0, spin: 0 });
}

/** Steps the world, the player kept in the ring's middle at a speed against the station, for these seconds. */
function hold(sim: Sim, seconds: number, speed = 0, where?: { x: number; y: number }): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    put(sim, where ?? ring(sim), speed);
    sim.step();
    sim.events.length = 0;
  }
}

function run(sim: Sim, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
  }
}

/** Worn down: a fifth of a tank, no rounds, a hull 20 points short. */
function wear(sim: Sim): void {
  const ship = sim.ship;
  ship.fuel = sim.fuelMax(ship) * 0.2;
  ship.tankFuel = {};
  for (const id of sim.consumedBy(ship)) {
    for (const placed of ship.hold) if (placed.module.part === id) placed.module.charges = 0;
    for (const module of Object.values(ship.fit)) if (module && "charges" in module) module.charges = 0;
  }
  ship.hull = hullMax(ship.model) - 20;
}

function oreAboard(sim: Sim): number {
  return sim.oreIn(sim.ship);
}

/** Every plain ore in the world, the beam's included. */
function counted(sim: Sim): number {
  const inList = (items: { module: { part: PartId } }[]) => items.filter((each) => each.module.part === ORE).length;
  let sum = inList(sim.ship.hold) + inList(sim.ship.loose);
  for (const base of sim.bases) sum += (base.stock.get(ORE) ?? 0) + (base.ore.get(ORE) ?? 0);
  for (const body of sim.ores) if (body.item === ORE) sum += body.count;
  sum += sim.intakeChunks.filter((chunk) => chunk.item === ORE).length;
  return sum;
}

describe("the service ring, for the player", () => {
  it("serves a slow pass: ore goes out on the beam, the tank fills, the ammo comes back and the hull mends, paid and from stock", () => {
    const sim = world();
    const base = sim.bases[0];
    // The station stocks its fuel on the first tick.
    run(sim, TICK);
    wear(sim);
    expect(sim.devScoopLoose(sim.ship, 5)).toBe(5);
    const credits = sim.ship.credits;
    const fuelStock = base.stock.get(FUEL) ?? 0;
    const ammoStock = base.stock.get(AMMO) ?? 0;
    const roundsBefore = sim.chargesAboard(sim.ship, AMMO);
    hold(sim, 0.5);
    // In the ring, served, and not docked.
    expect(sim.ringBase(sim.ship)).toBe(base);
    expect(sim.dockedAt()).toBeNull();
    expect(sim.atShop()).toBe(false);
    hold(sim, 4);
    expect(oreAboard(sim)).toBe(0);
    expect(sim.ship.fuel).toBeCloseTo(sim.fuelMax(sim.ship), 6);
    expect(base.stock.get(FUEL) ?? 0).toBeLessThan(fuelStock);
    expect(sim.chargesAboard(sim.ship, AMMO)).toBeGreaterThan(roundsBefore);
    expect(base.stock.get(AMMO) ?? 0).toBeLessThan(ammoStock);
    expect(sim.ship.hull).toBe(hullMax(sim.ship.model));
    // Paid for: the ore's money came in, the services' went out.
    const earned = sim.ship.earned;
    expect(earned).toBeGreaterThan(0);
    expect(sim.ship.credits).toBeLessThan(credits + earned);
  });

  it("does nothing on a fast pass", () => {
    const sim = world();
    wear(sim);
    sim.devScoopLoose(sim.ship, 5);
    const before = { fuel: sim.ship.fuel, hull: sim.ship.hull, credits: sim.ship.credits, ore: oreAboard(sim) };
    hold(sim, 2, sim.tuning.intakeSpeed * 1.2);
    expect(sim.ringBase(sim.ship)).toBeNull();
    expect(sim.intakeChunks).toHaveLength(0);
    expect({ fuel: sim.ship.fuel, hull: sim.ship.hull, credits: sim.ship.credits, ore: oreAboard(sim) }).toEqual(before);
  });

  it("does nothing outside the field", () => {
    const sim = world();
    wear(sim);
    sim.devScoopLoose(sim.ship, 5);
    const { x, y, size } = ring(sim);
    const out = Math.hypot(x, y);
    const beyond = { x: x + (x / out) * (size + 30), y: y + (y / out) * (size + 30) };
    const before = { fuel: sim.ship.fuel, hull: sim.ship.hull, ore: oreAboard(sim) };
    hold(sim, 2, 0, beyond);
    expect(sim.intakeChunks).toHaveLength(0);
    expect({ fuel: sim.ship.fuel, hull: sim.ship.hull, ore: oreAboard(sim) }).toEqual(before);
  });

  it("drops ore one item at a time, only with Sell ore on, and only what the station buys", () => {
    const sim = world();
    sim.devScoopLoose(sim.ship, 5);
    sim.setCargoTweak(sim.ship, "sellOre", "off");
    hold(sim, 2);
    expect(oreAboard(sim)).toBe(5);
    expect(sim.intakeChunks).toHaveLength(0);
    sim.setCargoTweak(sim.ship, "sellOre", "on");
    // One drop every `intakeDrop` seconds.
    hold(sim, sim.tuning.intakeDrop * 2.5);
    expect(5 - oreAboard(sim)).toBe(2);
    // A station that buys no ore takes none.
    const trade = partOn(sim.bases[0].body.parts, "trade")!;
    const buys = trade.data.buys;
    trade.data.buys = [];
    const left = oreAboard(sim);
    hold(sim, 2);
    expect(oreAboard(sim)).toBe(left);
    trade.data.buys = buys;
  });

  it("pays on arrival at the price locked when the chunk left the bay, and keeps the ledger whole", () => {
    const sim = world();
    const base = sim.bases[0];
    sim.devScoopLoose(sim.ship, 1);
    const start = counted(sim);
    const flowed = sim.itemFlow.get(ORE) ?? 0;
    const credits = sim.ship.credits;
    const baseCredits = base.account.credits;
    hold(sim, sim.tuning.intakeDrop + TICK);
    expect(sim.intakeChunks).toHaveLength(1);
    const chunk = sim.intakeChunks[0];
    expect(chunk.seller).toBe(sim.ship);
    // Not paid in flight, and still counted.
    expect(sim.ship.credits).toBe(credits);
    expect(counted(sim)).toBe(start + (sim.itemFlow.get(ORE) ?? 0) - flowed);
    // The station's stock moves the quote meanwhile; the chunk keeps its own.
    const locked = chunk.price;
    base.ore.set(ORE, (base.ore.get(ORE) ?? 0) + 40);
    const ledger = counted(sim) - 40;
    run(sim, 10);
    expect(sim.intakeChunks).toHaveLength(0);
    expect(sim.ship.credits).toBe(credits + locked);
    expect(base.account.credits).toBe(baseCredits - locked);
    expect(counted(sim) - 40).toBe(ledger + (sim.itemFlow.get(ORE) ?? 0) - flowed);
  });

  it("keeps chunks out of reach: they are no loose ore, and still arrive after the ship has gone", () => {
    const sim = world();
    sim.devScoopLoose(sim.ship, 5);
    hold(sim, 0.7);
    const out = sim.intakeChunks.length;
    expect(out).toBeGreaterThan(0);
    const before = sim.ship.credits;
    const paid = sim.intakeChunks.reduce((sum, chunk) => sum + chunk.price, 0);
    // Nothing a tractor or gun reaches: the world's loose ore and loot don't hold them.
    expect(sim.ores).toHaveLength(0);
    expect(sim.loot).toHaveLength(0);
    // The ship flies off fast: what's out still lands and pays.
    put(sim, { x: 3000, y: 0 }, 400);
    run(sim, 10);
    expect(sim.intakeChunks).toHaveLength(0);
    expect(sim.ship.credits).toBe(before + paid);
    expect(oreAboard(sim)).toBe(5 - out);
  });

  it("keeps chunks in flight through a save, with their price and who they pay", () => {
    const sim = world();
    sim.devScoopLoose(sim.ship, 3);
    hold(sim, 0.5);
    const out = sim.intakeChunks.map(({ item, base, price }) => ({ item, base, price }));
    expect(out.length).toBeGreaterThan(0);
    const into = world();
    roundTrip(sim, into);
    expect(into.intakeChunks.map(({ item, base, price }) => ({ item, base, price }))).toEqual(out);
    expect(into.intakeChunks.every((chunk) => chunk.seller === into.ship)).toBe(true);
    const before = into.ship.credits;
    put(into, { x: 3000, y: 0 });
    run(into, 10);
    expect(into.ship.credits).toBe(before + out.reduce((sum, chunk) => sum + chunk.price, 0));
  });

  it("no longer sells the player's ore on a pad where the station has a ring, but still rearms there", () => {
    const sim = world();
    const base = sim.bases[0];
    sim.devScoopLoose(sim.ship, 3);
    wear(sim);
    const rounds = sim.chargesAboard(sim.ship, AMMO);
    expect(sim.dockInside(sim.ship, base)).toBe(true);
    const credits = sim.ship.credits;
    run(sim, 3);
    expect(sim.dockedAt()).toBe(sim.station);
    expect(oreAboard(sim)).toBe(3);
    expect(sim.chargesAboard(sim.ship, AMMO)).toBeGreaterThan(rounds);
    expect(sim.ship.credits).toBeLessThan(credits);
  });
});
