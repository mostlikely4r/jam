import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim, homeStations } from "./home";
import { DronePilot, type TurnAway } from "./pilot";
import { type FieldSpec, type Poi, type Ship, Sim, type StationSpec, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { partOn, placeParts } from "./frameParts";
import type { PartId } from "./parts";
import { roundTrip } from "./save";
import { breathe, breatheNow } from "./testing";

afterEach(breathe);

const PLAIN = "ore" as PartId;

/** Two bases, one traffic racer each, and nothing else moving: the first base's store full, the second's roomy (`docs/starter-system-plan.md`, step 6). */
const WORLD = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 1,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  stationUnlocks: false,
  tradeEdge: 1e9,
  depositDropChance: 0,
  fieldWanderChance: 0,
  rockCount: 40,
  fieldOrbitRadius: 60000,
  fieldOrbitPeriod: 10800,
  stationStartParts: 0,
  stationStorage: 0,
  chatter: false,
  // Stray shots from other traffic aren't reported, or a wanted ship has everyone sheltering.
  trafficPatience: 1e9,
};

/** How far round the orbit the second base sits: near enough that a trip there is short. */
const APART = 0.15;

function world(tuning: Partial<typeof WORLD> = {}): Sim {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const home = Math.atan2(sim.field.y, sim.field.x) - (2 * Math.PI * sim.now) / 10800;
  const orbit = (apart: number) => [{ radius: 60000, period: 10800, phase: home + apart, sign: 1 as const }];
  const second: FieldSpec = {
    id: "second:0",
    name: "Second",
    radius: 3000,
    rocks: 40,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: 2000,
    carryNone: 8000,
    rotationPeriod: 0,
    orbits: orbit(APART),
  };
  const spec: StationSpec = {
    id: "outpost:0",
    name: "Outpost",
    rotationPeriod: 300,
    orbits: orbit(APART + 0.05),
    carryFull: 2000,
    carryNone: 6000,
    // No stock of its own, as before stations came with the frame's starting ammo.
    parts: placeParts({ storage: 100000, items: [] }),
  };
  sim.applyLayout(homeFields(sim, second), homeStations(sim, spec));
  return sim;
}

function dockAt(sim: Sim, ship: Ship, station: Poi): void {
  const dock = sim.dockPoint(false, station);
  ship.x = ship.px = dock.x;
  ship.y = ship.py = dock.y;
  ship.vx = ship.vy = 0;
}

async function run(sim: Sim, seconds: number, each?: () => boolean | void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    if (each?.()) return;
    await breatheNow(i);
  }
}

/** The first base's traffic, docked at its full store with `ore` aboard and hauling. */
function turnedAway(sim: Sim, ore: number): DronePilot {
  const pilot = sim.traffic.find((each) => each.ship.home === sim.bases[0].id)!;
  dockAt(sim, pilot.ship, sim.bases[0].body);
  sim.setOre(pilot.ship, ore);
  pilot.startHauling();
  return pilot;
}

/** Parks the player's ship, and so the camera, far out from both bases. */
function parkAway(sim: Sim): void {
  sim.ship.x = sim.ship.px = sim.bases[0].body.x * 3;
  sim.ship.y = sim.ship.py = sim.bases[0].body.y * 3;
  sim.ship.vx = sim.ship.vy = 0;
}

/** Fills the second base's store too: nowhere near buys. */
function fillSecond(sim: Sim): void {
  partOn(sim.bases[1].body.parts, "storage")!.data.cells = 0;
}

describe("where a refused miner goes", () => {
  it("the nearest station that buys, worth the fuel, and none that won't buy", () => {
    const sim = world();
    const pilot = turnedAway(sim, 4);
    expect(sim.refusedOreBuyer(pilot)).toBe(sim.bases[1]);
    // A station that already turned this load away is no choice.
    expect(sim.refusedOreBuyer(pilot, new Set([sim.bases[1].id]))).toBeNull();
    fillSecond(sim);
    expect(sim.refusedOreBuyer(pilot)).toBeNull();
  });

  it("not one whose fuel there and home again would eat over half the load", () => {
    const sim = world({ fuel: true });
    const pilot = turnedAway(sim, 4);
    pilot.ship.fuel = 1e6;
    // Fuel there and home again at its price there, against what 4 ore sell for there.
    const there = pilot.burnTo(sim, sim.bases[1].body.x, sim.bases[1].body.y);
    const back = pilot.burnBetween(sim, sim.bases[1].body, sim.bases[0].body);
    const sale = sim.oreSale(sim.bases[1], pilot.ship).credits;
    expect(there + back).toBeGreaterThan(0);
    sim.tuning.refusedFuelShare = ((there + back) * sim.fuelUnitPrice(sim.bases[1])) / sale - 0.01;
    expect(sim.refusedOreBuyer(pilot)).toBeNull();
    sim.tuning.refusedFuelShare += 0.02;
    expect(sim.refusedOreBuyer(pilot)).toBe(sim.bases[1]);
  });

  it("never a hole", () => {
    const sim = world();
    const pilot = turnedAway(sim, 4);
    sim.isHole = (base) => base === sim.bases[1];
    expect(sim.refusedOreBuyer(pilot)).toBeNull();
  });

  it("never the station the load was just bought at", () => {
    const sim = world();
    const pilot = turnedAway(sim, 4);
    expect(sim.refusedOreBuyer(pilot)).toBe(sim.bases[1]);
    // A load bought at the second base isn't taken back there: no buyer left.
    pilot.boughtAt = sim.bases[1].id;
    expect(sim.refusedOreBuyer(pilot)).toBeNull();
  });
});

describe("a load bought on a trade, refused", () => {
  it("is never sold back at the station it was bought at", async () => {
    const sim = world({ tradeEdge: 0.001 });
    const [home, outpost] = sim.bases;
    const pilot = sim.traffic.find((each) => each.ship.home === home.id)!;
    // The outpost sells ore. Home's store is full (WORLD keeps no room), so it turns the load away.
    outpost.ore.set(PLAIN, 100);
    outpost.account.credits = 100000;
    pilot.ship.credits = 5000;
    pilot.rates = [0.001];
    dockAt(sim, pilot.ship, outpost.body);
    // Off to buy a full bay at the outpost and sell at home.
    pilot.trading = { source: outpost, to: home, item: PLAIN, count: 100, buy: 1, sell: 100, rate: 1000 };
    await run(sim, 300, () => sim.oreIn(pilot.ship) > 0);
    const bought = sim.oreIn(pilot.ship);
    expect(bought).toBeGreaterThan(0);
    const left = sim.oreCount(outpost.ore);
    // The load keeps where it sells and where it was bought through a save, so a reloaded trader
    // doesn't sell it back either.
    const into = world({ tradeEdge: 0.001 });
    roundTrip(sim, into);
    const back = into.traffic.find((each) => each.ship.home === home.id)!;
    expect(back.boughtAt).toBe(outpost.id);
    expect(back.sellAt).toBe(pilot.sellAt);
    // Turned away at home, it doesn't turn round and sell the load back where it bought it.
    await run(into, 900, () => back.lastTurnAway !== null);
    // Nothing else buys it: it holds the load, rather than taking it back to the outpost.
    expect(back.lastTurnAway).toBe("wait");
    expect(back.waitingHome).toBe(true);
    await run(into, 120);
    expect(into.oreCount(into.bases[1].ore)).toBe(left);
    expect(into.oreIn(back.ship)).toBe(bought);
    expect(into.flowCounts.tradeRuns).toBe(0);
  }, 60000);

  it("bought at home, waits there for another buyer rather than selling back home", async () => {
    const sim = world({ tradeEdge: 0.001 });
    const [home, outpost] = sim.bases;
    const pilot = sim.traffic.find((each) => each.ship.home === home.id)!;
    // Home sells ore and has the room and credits to buy it back; the outpost is full, so it refuses.
    partOn(home.body.parts, "storage")!.data.cells = 100000;
    home.ore.set(PLAIN, 100);
    home.account.credits = 100000;
    fillSecond(sim);
    pilot.ship.credits = 5000;
    pilot.rates = [0.001];
    dockAt(sim, pilot.ship, home.body);
    // Off to buy a full bay at home and sell at the outpost.
    pilot.trading = { source: home, to: outpost, item: PLAIN, count: 100, buy: 1, sell: 100, rate: 1000 };
    await run(sim, 300, () => sim.oreIn(pilot.ship) > 0);
    const bought = sim.oreIn(pilot.ship);
    expect(bought).toBeGreaterThan(0);
    const left = sim.oreCount(home.ore);
    await run(sim, 900, () => pilot.lastTurnAway !== null);
    expect(pilot.lastTurnAway).toBe("wait");
    await run(sim, 120);
    // Home would take it back, and doesn't get it.
    expect(sim.oreCount(home.ore)).toBe(left);
    expect(sim.oreIn(pilot.ship)).toBe(bought);
    expect(sim.flowCounts.tradeRuns).toBe(0);
  }, 60000);
});

describe("traffic whose ore a station refuses", () => {
  it("holds a few seconds first, then tries the next station over, and sells there", async () => {
    const sim = world();
    const pilot = turnedAway(sim, 4);
    await run(sim, sim.tuning.turnAwaySeconds - 1);
    expect(pilot.lastTurnAway).toBeNull();
    await run(sim, 2);
    expect(pilot.lastTurnAway).toBe("station");
    expect(pilot.sellAt).toBe(sim.bases[1].id);
    const before = sim.oreCount(sim.bases[1].ore);
    await run(sim, 900, () => sim.oreIn(pilot.ship) === 0);
    expect(sim.oreIn(pilot.ship)).toBe(0);
    expect(sim.oreCount(sim.bases[1].ore)).toBe(before + 4);
    // The load is sold: what it chose for it is over.
    await run(sim, 1);
    expect(pilot.sellAt).toBeNull();
  }, 60000);

  it("with nowhere that buys, goes back to the rocks to fill its hold", async () => {
    const sim = world();
    fillSecond(sim);
    const pilot = turnedAway(sim, 2);
    await run(sim, sim.tuning.turnAwaySeconds + 1);
    expect(pilot.lastTurnAway).toBe("mine");
    expect(pilot.isHauling).toBe(false);
    await run(sim, 10);
    expect(sim.isDocked(pilot.ship)).toBe(false);
    expect(sim.oreIn(pilot.ship)).toBeGreaterThanOrEqual(2);
    await run(sim, 400, () => pilot.isHauling);
    expect(sim.oreIn(pilot.ship)).toBeGreaterThanOrEqual(sim.deliveryLoad(pilot.ship));
  }, 60000);

  it("full and with nowhere that buys, waits at home, and sells once home buys", async () => {
    const sim = world();
    fillSecond(sim);
    const pilot = turnedAway(sim, sim.deliveryLoad(sim.traffic[0].ship));
    const load = sim.oreIn(pilot.ship);
    await run(sim, sim.tuning.turnAwaySeconds + 1);
    expect(pilot.lastTurnAway).toBe("wait");
    expect(pilot.waitingHome).toBe(true);
    await run(sim, 60);
    expect(sim.oreIn(pilot.ship)).toBe(load);
    expect(pilot.task).toBe("waiting to sell");
    // Once there's room, it sells as ever.
    partOn(sim.bases[0].body.parts, "storage")!.data.cells = 1000;
    await run(sim, 60, () => sim.oreIn(pilot.ship) === 0);
    expect(sim.oreIn(pilot.ship)).toBe(0);
    await run(sim, 1);
    expect(pilot.waitingHome).toBe(false);
  }, 60000);

  it("passes a refusing station over before the trip, never docking there", async () => {
    const sim = world();
    const pilot = sim.traffic.find((each) => each.ship.home === sim.bases[0].id)!;
    // Out by its field with a load, bound for the nearest dock: its own, which is full.
    pilot.ship.x = pilot.ship.px = sim.field.x;
    pilot.ship.y = pilot.ship.py = sim.field.y;
    sim.setOre(pilot.ship, 4);
    pilot.startHauling();
    let dockedHome = false;
    await run(sim, 900, () => {
      if (sim.stopAt(pilot.ship) === sim.bases[0]) dockedHome = true;
      return sim.oreIn(pilot.ship) === 0;
    });
    expect(pilot.lastTurnAway).toBe("station");
    expect(dockedHome).toBe(false);
    expect(sim.oreIn(pilot.ship)).toBe(0);
  }, 60000);

  it("refuses for want of credits as for want of room", async () => {
    const sim = world();
    partOn(sim.bases[0].body.parts, "storage")!.data.cells = 1000;
    sim.bases[0].account.credits = 0;
    expect(sim.oreRefusal(sim.bases[0])).toBe("no credits");
    const pilot = turnedAway(sim, 4);
    await run(sim, sim.tuning.turnAwaySeconds + 1);
    expect(pilot.lastTurnAway).toBe("station");
  }, 30000);

  it("sells at a deposit with room when no station will take it", async () => {
    const sim = world({ depositFree: true, depositReach: 150, depositCapacity: 300 });
    sim.step();
    fillSecond(sim);
    expect(sim.deposits.length).toBeGreaterThan(0);
    const pilot = turnedAway(sim, 4);
    // Right at its own dock, no deposit is nearer, yet one has room.
    expect(sim.depositFor(pilot.ship)).toBeNull();
    expect(sim.depositWithRoom(pilot.ship)).not.toBeNull();
    await run(sim, sim.tuning.turnAwaySeconds + 1);
    expect(pilot.lastTurnAway).toBe("deposit");
    const deposit = pilot.sellDeposit!;
    expect(deposit).not.toBeNull();
    await run(sim, 900, () => sim.oreIn(pilot.ship) === 0);
    expect(sim.oreCount(deposit.ore)).toBe(4);
  }, 60000);

  it("is only traffic: the player's own drones still wait in the dock", async () => {
    const sim = world({ turnAwaySeconds: 0 });
    const pilot = turnedAway(sim, 4);
    pilot.ship.owner = sim.ship;
    await run(sim, 20);
    expect(pilot.lastTurnAway).toBeNull();
    expect(sim.dockedAt(pilot.ship)).toBe(sim.bases[0].body);
  });

  it("never sits in the dock with ore for long unless it waits at home", async () => {
    const sim = world({ trafficRacers: 3 });
    const docked = new Map<Ship, number>();
    let longest = 0;
    await run(sim, 900, () => {
      for (const pilot of sim.traffic) {
        const sitting = sim.isDocked(pilot.ship) && sim.oreIn(pilot.ship) > 0 && !pilot.waitingHome;
        const time = sitting ? (docked.get(pilot.ship) ?? 0) + TICK : 0;
        docked.set(pilot.ship, time);
        longest = Math.max(longest, time);
      }
    });
    // Some were turned away, or this proves nothing.
    expect(sim.traffic.some((pilot) => pilot.lastTurnAway !== null)).toBe(true);
    expect(longest).toBeLessThan(180);
  }, 120000);
});

describe("a record refused", () => {
  const setups: [TurnAway, (sim: Sim) => number][] = [
    ["station", () => 2],
    ["mine", (sim) => (fillSecond(sim), 2)],
    ["wait", (sim) => (fillSecond(sim), sim.deliveryLoad(sim.traffic[0].ship))],
  ];
  for (const [choice, setup] of setups) {
    it(`makes the same choice as a flown ship: ${choice}`, async () => {
      const flown = world();
      const flownPilot = turnedAway(flown, setup(flown));
      await run(flown, flown.tuning.turnAwaySeconds + 1);

      const away = world();
      const pilot = turnedAway(away, setup(away));
      await run(away, away.tuning.turnAwaySeconds + 1, () => parkAway(away));
      // The dock visit runs all at once, so it's chosen by now either way.
      expect(pilot.record).not.toBeNull();
      expect(pilot.lastTurnAway).toBe(flownPilot.lastTurnAway);
      expect(pilot.lastTurnAway).toBe(choice);
      const record = pilot.record!;
      if (choice === "station") {
        expect(record.goal).toBe("dock");
        expect(record.target).toBe(away.bases[1].id);
      }
      if (choice === "mine") {
        expect(record.goal).toBe("field");
        expect(away.oreIn(pilot.ship)).toBeGreaterThanOrEqual(2);
      }
      if (choice === "wait") {
        expect(record.goal).toBe("dock");
        expect(record.target).toBe(away.bases[0].id);
      }
    }, 60000);
  }

  it("waiting at home, sells once home buys", async () => {
    const away = world();
    fillSecond(away);
    const pilot = turnedAway(away, away.deliveryLoad(away.traffic[0].ship));
    await run(away, away.tuning.turnAwaySeconds + 1, () => parkAway(away));
    expect(pilot.waitingHome).toBe(true);
    partOn(away.bases[0].body.parts, "storage")!.data.cells = 1000;
    await run(away, 120, () => {
      parkAway(away);
      return away.oreIn(pilot.ship) === 0;
    });
    expect(away.oreIn(pilot.ship)).toBe(0);
  }, 60000);

  it("takes its load to the deposit it chose", async () => {
    const away = world({ depositFree: true, depositReach: 150, depositCapacity: 300 });
    away.step();
    fillSecond(away);
    const pilot = turnedAway(away, 4);
    await run(away, away.tuning.turnAwaySeconds + 1, () => parkAway(away));
    expect(pilot.lastTurnAway).toBe("deposit");
    expect(pilot.record?.goal).toBe("trade");
    const deposit = pilot.sellDeposit!;
    await run(away, 900, () => {
      parkAway(away);
      return away.oreIn(pilot.ship) === 0;
    });
    expect(away.oreCount(deposit.ore)).toBe(4);
  }, 60000);
});

describe("the radio when refused", () => {
  /** Runs a few seconds past the hold, and returns the lines heard that carry a link. */
  function linked(sim: Sim, each?: () => void) {
    const lines: { text: string; link?: unknown }[] = [];
    for (let i = 0; i < Math.round((sim.tuning.turnAwaySeconds + 1) / TICK); i++) {
      each?.();
      sim.step();
      for (const event of sim.events) if (event.type === "chatter" && event.link && sim.hears(event)) lines.push(event);
      sim.events.length = 0;
    }
    return lines;
  }

  it("says where it's going, with a link that points the destination there", async () => {
    const sim = world({ chatter: true });
    turnedAway(sim, 4);
    dockAt(sim, sim.ship, sim.bases[0].body);
    const lines = linked(sim);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toContain("Outpost");
    expect(lines[0].link).toEqual({ poi: sim.bases[1].body });
    sim.toggleDestination({ poi: sim.bases[1].body });
    expect(sim.ship.destination?.poi).toBe(sim.bases[1].body);
  });

  it("says nothing as a record out of view", async () => {
    const sim = world({ chatter: true });
    const pilot = turnedAway(sim, 4);
    expect(linked(sim, () => parkAway(sim))).toHaveLength(0);
    expect(pilot.lastTurnAway).toBe("station");
  });
});
