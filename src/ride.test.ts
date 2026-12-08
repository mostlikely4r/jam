import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { isHandCarried, ITEMS, itemDef } from "./items";
import type { PartId } from "./parts";
import { isGood } from "./pricing";
import { roundTrip } from "./save";
import { type Base, Sim, type SolidBody, type StationSpec, TICK } from "./sim";
import { breatheNow } from "./testing";
import { DEFAULTS } from "./tuning";
import { Drive } from "./drive";

// Riding a hauler, `docs/lane-stops-ride-plan.md` slice 2 (steps 4 to 6), on a small world of two
// stations the test builds itself.

const QUIET = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 10,
  chatter: false,
  haulers: true,
  stationStorage: 100000,
  stationStartCredits: 1e6,
  stationCashBuffer: 0,
  haulerLoadRate: 100,
};

/** Two goods to carry: whatever the items file has, neither fuel nor brought by hand. */
function goods(): [PartId, PartId] {
  const ids = ITEMS.map((item) => item.id as PartId).filter((id) => isGood(id) && id !== ("fuel" as PartId) && !isHandCarried(id));
  expect(ids.length).toBeGreaterThanOrEqual(2);
  return [ids[0], ids[1]];
}

/**
 * Home and a second station near it, empty of goods, with a lane of one hauler between them. With
 * `busy`, each has something the other wants, so the hauler never waits; without, it has nothing
 * to carry. The player is docked at home, beside the hauler.
 */
function world(tuning: Partial<typeof QUIET> = {}, busy = true) {
  const sim = homeSim(1, { ...QUIET, ...tuning });
  const home = sim.bases[0].spec;
  const near: StationSpec = {
    ...home,
    id: "b:0",
    name: "B",
    orbits: [...home.orbits, { radius: 8000, period: 0, phase: 0, sign: 1 as const }],
    parts: { ...home.parts, shop: null, shipyard: null },
  };
  sim.applyLayout(undefined, [home, near]);
  const [a, b] = sim.bases;
  for (const base of sim.bases) {
    for (const id of [...base.stock.keys()]) if (itemDef(id)?.type !== "blueprint") base.stock.delete(id);
    base.ore.clear();
    base.factories.length = 0;
  }
  const wants = new Map<string, Map<PartId, number>>();
  sim.goodsTarget = (base: Base, id: PartId) => wants.get(base.id)?.get(id) ?? 0;
  if (busy) {
    const [x, y] = goods();
    a.stock.set(x, 5000);
    wants.set(b.id, new Map([[x, 100000]]));
    b.stock.set(y, 5000);
    wants.set(a.id, new Map([[y, 100000]]));
  }
  sim.setLanes([{ id: "l1", stops: [a.id, b.id], haulers: 1 }]);
  sim.devDock(a.id);
  sim.ship.credits = 1000;
  sim.step();
  return { sim, a, b, hauler: sim.laneHaulers[0] };
}

async function run(sim: Sim, seconds: number, until: () => boolean = () => false): Promise<boolean> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (until()) return true;
    await breatheNow(i);
  }
  return false;
}

describe("riding a hauler", () => {
  it("is offered at a station beside a hauler that has traded, naming its next stop", () => {
    const { sim, a, b, hauler } = world();
    expect(sim.baseAt()).toBe(a);
    expect(sim.rideFrom()).toBe(hauler);
    expect(sim.nextStop(hauler, a)).toBe(b);
    expect(sim.rideRefusal()).toBeNull();
  });

  it("isn't offered for a waiting hauler", () => {
    const { sim, hauler } = world({}, false);
    expect(hauler.waitUntil).not.toBeNull();
    expect(sim.rideFrom()).toBeNull();
  });

  it("is greyed, with the reason, when you can't pay", () => {
    const { sim } = world();
    sim.ship.credits = sim.tuning.rideFare - 1;
    expect(sim.rideRefusal()).toBe("Not enough credits");
    expect(sim.board()).toBe(false);
  });

  it("holds a loading hauler for you to board", async () => {
    const { sim, a, hauler } = world({ rideHold: 20 });
    // It has loaded what it bought well before the hold is over.
    await run(sim, 10);
    expect(hauler.loading).toBeLessThanOrEqual(0);
    expect(hauler.bound).toBe(a.id);
    await run(sim, 15);
    expect(hauler.bound).not.toBe(a.id);
  });

  it("boards, rides a leg paying the fare, burns no fuel, and gets off at the next station", async () => {
    const { sim, a, b, hauler } = world();
    const fuel = sim.ship.fuel;
    const credits = sim.ship.credits;
    expect(sim.board()).toBe(true);
    expect(sim.ship.riding?.hauler).toBe(hauler.ship);
    expect(sim.ship.dock).toBeNull();
    expect(sim.ships).not.toContain(sim.ship);
    // Off it goes: the fare is paid as it leaves.
    let haulerCredits = 0;
    expect(await run(sim, 60, () => hauler.bound === b.id)).toBe(true);
    haulerCredits = sim.accountOf(hauler.ship).credits;
    expect(sim.ship.credits).toBe(credits - sim.tuning.rideFare);
    // It rides along on the hauler, drawn at its middle, and isn't docked.
    expect(await run(sim, 30, () => !sim.dockedAt(hauler.ship))).toBe(true);
    await run(sim, 2);
    expect(sim.ship.x).toBe(hauler.ship.x);
    expect(sim.ship.y).toBe(hauler.ship.y);
    expect(sim.isDocked()).toBe(false);
    expect(await run(sim, 600, () => sim.dockedAt(hauler.ship) === b.body)).toBe(true);
    expect(sim.ship.fuel).toBe(fuel);
    expect(sim.accountOf(hauler.ship).credits).toBeGreaterThanOrEqual(haulerCredits - 1e-9);
    // Off at B: set off its way in, matched to it, and free to dock.
    expect(sim.getOffRefusal()).toBeNull();
    expect(sim.getOff()).toBe(true);
    expect(sim.ship.riding).toBeUndefined();
    const spot = sim.approachPoint(false, b.body);
    expect(Math.hypot(sim.ship.x - spot.x, sim.ship.y - spot.y)).toBeLessThan(1);
    expect(sim.ships).toContain(sim.ship);
    expect(a).not.toBe(b);
  }, 120000);

  it("with no input, rides the round trip back to the first station", async () => {
    const { sim, a, b, hauler } = world();
    sim.board();
    const credits = sim.ship.credits;
    const stops: string[] = [];
    expect(await run(sim, 90, () => hauler.bound === b.id && !sim.dockedAt(hauler.ship))).toBe(true);
    const round = await run(sim, 1500, () => {
      const at = sim.dockedAt(hauler.ship);
      const id = at === a.body ? a.id : at === b.body ? b.id : null;
      if (id && stops[stops.length - 1] !== id) stops.push(id);
      return stops.length >= 2 && stops[stops.length - 1] === a.id;
    });
    expect(round).toBe(true);
    expect(stops).toEqual([b.id, a.id]);
    expect(sim.ship.riding?.hauler).toBe(hauler.ship);
    // Two legs paid.
    expect(sim.ship.credits).toBe(credits - 2 * sim.tuning.rideFare);
  }, 120000);

  it("waits once with a rider and nothing to carry, then goes on anyway", async () => {
    const { sim, a, b, hauler } = world({ laneWait: 5 }, false);
    // A wait is over and the hauler has asked again: board, as it waits a second time.
    expect(await run(sim, 30, () => hauler.waited)).toBe(true);
    hauler.waitUntil = null;
    hauler.traded = true;
    expect(sim.board()).toBe(true);
    expect(await run(sim, 10, () => hauler.bound === b.id)).toBe(true);
    // At B nothing pays either: it waits once and goes back.
    expect(await run(sim, 600, () => hauler.bound === a.id)).toBe(true);
    expect(sim.ship.riding?.hauler).toBe(hauler.ship);
  }, 120000);

  it("keeps its hauler flown with the camera far away, and the hauler answers no fuel call", async () => {
    const { sim, b, hauler } = world();
    sim.board();
    sim.setView({ x: 4e6, y: 4e6, reach: 100 });
    expect(await run(sim, 300, () => hauler.record !== null || sim.dockedAt(hauler.ship) === b.body)).toBe(true);
    expect(hauler.record).toBeNull();
    const rescuers = (sim as unknown as { rescuers(): unknown[] }).rescuers();
    expect(rescuers).not.toContain(hauler);
  }, 120000);

  it("lets you go, whole and at the hauler's speed, when the hauler is wrecked", async () => {
    const { sim, b, hauler } = world();
    sim.board();
    await run(sim, 60, () => hauler.bound === b.id && !sim.dockedAt(hauler.ship));
    await run(sim, 10);
    const hull = sim.ship.hull;
    const { vx, vy } = hauler.ship;
    sim.devWreckHauler(hauler);
    sim.step();
    expect(sim.ship.riding).toBeUndefined();
    expect(sim.ship.hull).toBe(hull);
    expect(Math.hypot(sim.ship.vx - vx, sim.ship.vy - vy)).toBeLessThan(5);
    expect(sim.ships).toContain(sim.ship);
  }, 120000);

  it("lets you go when the hauler's lane is removed", async () => {
    const { sim, b, hauler } = world();
    sim.board();
    await run(sim, 60, () => hauler.bound === b.id && !sim.dockedAt(hauler.ship));
    sim.setLanes([]);
    sim.step();
    expect(sim.laneHaulers).toEqual([]);
    expect(sim.ship.riding).toBeUndefined();
    expect(Math.hypot(sim.ship.vx - hauler.ship.vx, sim.ship.vy - hauler.ship.vy)).toBeLessThan(5);
  }, 120000);

  it("lets you off at the next station when you can't pay the leg, and carries you free where you can't get off", async () => {
    const { sim, a, b, hauler } = world();
    sim.board();
    expect(await run(sim, 60, () => hauler.bound === b.id)).toBe(true);
    expect(await run(sim, 600, () => sim.dockedAt(hauler.ship) === b.body)).toBe(true);
    // Broke at B, where you can get off: let off there.
    sim.ship.credits = 0;
    expect(await run(sim, 120, () => hauler.bound === a.id)).toBe(true);
    expect(sim.ship.riding).toBeUndefined();
    expect(sim.ship.credits).toBe(0);
    // Broke where getting off is refused (a landing site's pull): the leg is free.
    const second = world();
    second.sim.board();
    second.sim.ship.credits = 0;
    second.sim.getOffRefusal = () => "Too heavy to lift off here";
    expect(await run(second.sim, 60, () => second.hauler.bound === second.b.id)).toBe(true);
    expect(second.sim.ship.riding?.hauler).toBe(second.hauler.ship);
    expect(second.sim.ship.credits).toBe(0);
  }, 120000);

  it("refuses getting off in a pull your main thrusters can't climb, and allows it in one they can", () => {
    const { sim } = world();
    sim.board();
    const push = new Drive(sim.ship).pushOf(sim, "thrusterMain");
    const body = (pullAccel: number): SolidBody => ({
      name: "Weight",
      kind: "moon",
      radius: 10,
      surface: "death",
      pullStart: 1e9,
      pullFull: 1e9,
      pullAccel,
      atmosphere: 0,
      burnSpeed: 1000,
      spinPeriod: 0,
      orbits: [],
    });
    sim.bodies = [body(push * 2)];
    expect(sim.getOffRefusal()).toBe("Too heavy to lift off here");
    expect(sim.getOff()).toBe(false);
    sim.bodies = [body(push / 2)];
    expect(sim.getOffRefusal()).toBeNull();
    sim.bodies = [];
  });

  it("is saved: a save made riding loads riding, and one whose hauler is gone loads let go", async () => {
    const { sim, b, hauler } = world();
    sim.board();
    await run(sim, 60, () => hauler.bound === b.id && !sim.dockedAt(hauler.ship));
    const into = world().sim;
    roundTrip(sim, into);
    expect(into.ship.riding?.hauler).toBe(into.laneHaulers[0].ship);
    into.step();
    expect(into.ship.x).toBe(into.laneHaulers[0].ship.x);
    // The hauler left out of the save: the ship loads flying.
    sim.laneHaulers = [];
    const gone = world().sim;
    roundTrip(sim, gone);
    expect(gone.ship.riding).toBeUndefined();
    // Let go clear of where the hauler was, at its speed.
    expect(Math.hypot(gone.ship.x - hauler.ship.x, gone.ship.y - hauler.ship.y)).toBeGreaterThan(10);
    expect(Math.hypot(gone.ship.vx - hauler.ship.vx, gone.ship.vy - hauler.ship.vy)).toBeLessThan(1);
  }, 120000);
});

describe("the ride's radio line", () => {
  const offers = (sim: Sim) => sim.events.filter((event) => event.type === "chatter" && event.text.includes("ride along")).length;

  it("comes once, after the third sale, and not again after a load", async () => {
    const { sim, hauler } = world({ chatter: true, rideHold: 1000 });
    hauler.tradedAt = sim.now;
    sim.ship.trips = 2;
    sim.events.length = 0;
    sim.step();
    expect(offers(sim)).toBe(0);
    sim.ship.trips = 3;
    let said = 0;
    for (let i = 0; i < 60; i++) {
      sim.step();
      said += offers(sim);
      sim.events.length = 0;
    }
    expect(said).toBe(1);
    const into = world({ chatter: true, rideHold: 1000 }).sim;
    roundTrip(sim, into);
    into.laneHaulers[0].tradedAt = into.now;
    let again = 0;
    for (let i = 0; i < 60; i++) {
      into.step();
      again += offers(into);
      into.events.length = 0;
    }
    expect(again).toBe(0);
  });
});
