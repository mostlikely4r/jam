import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { homeSim, homeStation, homeFields, homeOf, type Home } from "./home";
import { override } from "./frameParts";
import { hullEdge } from "./fitting";
import type { Room } from "./interior";
import type { PartId } from "./parts";
import type { DronePilot } from "./pilot";
import { roundTrip } from "./save";
import { berthsOf, onBody, ringOf, TICK, type Ship, type Sim, type StationSpec } from "./sim";
import { DEFAULTS, type Tuning } from "./tuning";

// Everyone docking the new way: `docs/docking-plan.md`, step 4. The player's own docking is in dock.test.ts.

/** One hangar with this many pads, behind a short corridor, with a launch tube out of the far side. */
function rooms(pads: number): Room[] {
  return [
    { kind: "mouth", x: -2, y: -2, turn: 1 },
    { kind: "bend", x: -2, y: -1, turn: 2 },
    { kind: "straight", x: -1, y: -1, turn: 0 },
    { kind: "hangar", x: 0, y: -1, turn: 0, w: 2, h: 2, pads, doors: [{ x: 0, y: 0, side: 2 }, { x: 0, y: 1, side: 1 }] },
    { kind: "tube", x: 0, y: 1, turn: 1 },
  ];
}

/** The plain home with an interior of `pads` pads and the player far off it, out of the way but in view. */
function world(pads: number, settings: Partial<Tuning & Home> = {}): Sim {
  const sim = homeSim(1, {
    ...DEFAULTS,
    stationInterior: true,
    pirates: 0,
    defenders: 0,
    testDrones: 0,
    trafficRacers: 0,
    trafficFloaters: 0,
    haulers: false,
    chatter: false,
    rockCount: 0,
    ...settings,
  } as Tuning & Partial<Home>);
  const spec = homeStation(homeOf(sim));
  sim.applyLayout(homeFields(sim), [{ ...spec, parts: { ...spec.parts, interior: override("interior", { rooms: rooms(pads) }) } } as StationSpec]);
  return sim;
}

/** Keeps the player within sight of the station and off its ways in, and everyone flown. */
function watch(sim: Sim): void {
  const at = onBody(sim.station, { x: -1500, y: 0 });
  Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0 });
}

/** Steps until the test holds or the seconds run out; says whether it held. */
function runUntil(sim: Sim, seconds: number, test: () => boolean): boolean {
  for (let i = 0; i < seconds / TICK; i++) {
    watch(sim);
    sim.step();
    sim.events.length = 0;
    if (test()) return true;
  }
  return false;
}

function approach(sim: Sim, out = 0): { x: number; y: number } {
  const inside = sim.interiorOf(sim.station)!;
  const { mouth } = inside.spots;
  return { x: inside.approach.x + mouth.dx * out, y: inside.approach.y + mouth.dy * out };
}

function put(sim: Sim, ship: Ship, local: { x: number; y: number }): void {
  const at = onBody(sim.station, local);
  Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
}

/** A traffic pilot whose only wish is to dock here, for as long as `wants.dock` says; then it just holds still. */
function dockOnly(sim: Sim, pilot: DronePilot): { dock: boolean } {
  const wants = { dock: true };
  const bare = pilot as unknown as { update: (sim: Sim) => void; dockAt: (sim: Sim, station: unknown) => boolean; payWhenRich: (sim: Sim) => void };
  bare.update = () => {
    Object.assign(pilot.ship.controls, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false });
    bare.payWhenRich(sim);
    if (wants.dock) bare.dockAt(sim, sim.station);
  };
  return wants;
}

describe("a line for the pads", () => {
  it("gives the one free pad to the ship that came first, and the next its place, which it loses far away", () => {
    const sim = world(1, { trafficRacers: 2 });
    const [a, b] = sim.traffic.map((pilot) => pilot.ship);
    const wants = sim.traffic.map((pilot) => dockOnly(sim, pilot));
    put(sim, a, approach(sim, 60));
    put(sim, b, approach(sim, 260));
    expect(runUntil(sim, 60, () => a.dock?.stage === "clamped")).toBe(true);
    expect(sim.dockedAt(a)).toBe(sim.station);
    expect(b.dock).toMatchObject({ stage: "claimed", index: -1 });
    expect(sim.linePlace(b)).toBe(1);
    // It waits outside, further out along the mouth's line than the first spot, and stays there.
    runUntil(sim, 20, () => false);
    expect(sim.dockedAt(b)).toBeNull();
    expect(b.dock).toMatchObject({ stage: "claimed", index: -1 });
    // Blown far off, it has no place any more.
    put(sim, b, approach(sim, sim.tuning.dockLoseRange + 500));
    runUntil(sim, TICK, () => true);
    expect(b.dock).toBeNull();
    expect(sim.linePlace(b)).toBe(0);
    // Back in line, it goes in once the first is done and off the pad.
    put(sim, b, approach(sim, 200));
    wants[0].dock = false;
    expect(runUntil(sim, 60, () => b.dock?.stage === "clamped")).toBe(true);
    expect(a.dock?.stage).not.toBe("clamped");
  }, 30000);

  it("has the player wait in it, told its place, and keeps it through a save", () => {
    const sim = world(1, { trafficRacers: 2 });
    const [a, b] = sim.traffic.map((pilot) => pilot.ship);
    sim.traffic.forEach((pilot) => dockOnly(sim, pilot));
    sim.dockInside(a, sim.bases[0]);
    put(sim, b, approach(sim, 110));
    for (let i = 0; i < 10; i++) {
      put(sim, sim.ship, approach(sim, i < 5 ? 2000 : 300));
      sim.step();
    }
    expect([sim.linePlace(b), sim.linePlace()]).toEqual([1, 2]);
    expect(sim.dockAsking()).toBe(false);
    const into = world(1, { trafficRacers: 2 });
    roundTrip(sim, into);
    expect(into.linePlace()).toBe(2);
    expect(into.traffic.map((pilot) => into.dockedAt(pilot.ship) !== null)).toEqual([true, false]);
  });

  it("gets a pad from a ship that only waits on it, after a while", () => {
    const sim = world(1, { trafficRacers: 2, dockYieldSeconds: 5 });
    const [a, b] = sim.traffic.map((pilot) => pilot.ship);
    sim.traffic.forEach((pilot) => dockOnly(sim, pilot));
    const bare = sim.traffic[0] as unknown as { update: (sim: Sim) => void };
    const update = bare.update;
    bare.update = (each) => {
      update(each);
      a.dockIdle = true;
    };
    sim.dockInside(a, sim.bases[0]);
    put(sim, b, approach(sim, 110));
    expect(runUntil(sim, 60, () => b.dock?.stage === "clamped")).toBe(true);
    // Still wanting it, the first one is in line now.
    expect(runUntil(sim, 60, () => sim.linePlace(a) === 1)).toBe(true);
  }, 30000);
});

describe("an AI ship's way in and out", () => {
  it("is the beam, paid for, for one without the thrusters, and the tube out, paid for too", () => {
    const sim = world(2, { trafficRacers: 1 });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    expect(sim.canDockByHand(ship)).toBe(false);
    const wants = dockOnly(sim, pilot);
    ship.credits = 25;
    const station = sim.bases[0].account.credits;
    put(sim, ship, approach(sim, 100));
    expect(runUntil(sim, 30, () => ship.dock?.stage === "beamIn")).toBe(true);
    expect(ship.credits).toBe(25 - sim.tuning.autoDockFee);
    expect(sim.bases[0].account.credits).toBe(station + sim.tuning.autoDockFee);
    expect(runUntil(sim, 30, () => ship.dock?.stage === "clamped")).toBe(true);
    wants.dock = false;
    expect(runUntil(sim, 30, () => ship.dock?.stage === "beamOut")).toBe(true);
    expect(ship.credits).toBe(25 - sim.tuning.autoDockFee - sim.tuning.launchFee);
    expect(runUntil(sim, 30, () => ship.dock === null)).toBe(true);
    expect(Math.hypot(ship.vx, ship.vy)).toBeGreaterThan(sim.tuning.launchSpeed / 2);
    // Out of the hull, not caught in it.
    runUntil(sim, 2, () => false);
    expect(ship.hull).toBeGreaterThan(0);
    expect(sim.insideStation(ship)).toBeNull();
  }, 30000);

  it("is free and by hand, both ways, for one that has the thrusters and is short", () => {
    const sim = world(2, { trafficRacers: 1 });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    sim.devSet(ship, "reverse", true);
    sim.devSet(ship, "strafe", true);
    expect(sim.canDockByHand(ship)).toBe(true);
    const wants = dockOnly(sim, pilot);
    ship.credits = 15;
    put(sim, ship, approach(sim, 100));
    const stages = new Set<string>();
    const note = () => void (ship.dock && stages.add(ship.dock.hand ? "hand" : ship.dock.stage));
    expect(runUntil(sim, 120, () => (note(), ship.dock?.stage === "clamped"))).toBe(true);
    expect(stages).toContain("hand");
    expect(stages).not.toContain("beamIn");
    stages.clear();
    wants.dock = false;
    expect(runUntil(sim, 120, () => (note(), ship.dock === null))).toBe(true);
    expect(stages).toContain("hand");
    expect(stages).not.toContain("beamOut");
    expect(ship.credits).toBe(15);
    expect(ship.wrecks).toBe(0);
  }, 30000);

  describe("by hand in a hull that reaches twice as far", () => {
    const edge = hullEdge("racer");
    const was = edge.map((point) => [...point]);
    beforeEach(() => edge.forEach((point, i) => void ([point[0], point[1]] = [was[i][0] * 2, was[i][1] * 2])));
    afterEach(() => edge.forEach((point, i) => void ([point[0], point[1]] = [was[i][0], was[i][1]])));

    it("gets in through the mouth and out again, without the beam's help", () => {
      const sim = world(2, { trafficRacers: 1 });
      const pilot = sim.traffic[0];
      const { ship } = pilot;
      sim.devSet(ship, "reverse", true);
      sim.devSet(ship, "strafe", true);
      const wants = dockOnly(sim, pilot);
      ship.credits = 15;
      put(sim, ship, approach(sim, 100));
      let beamed = false;
      const note = () => void (beamed ||= ship.dock?.stage === "beamIn" || ship.dock?.stage === "beamOut");
      expect(runUntil(sim, 120, () => (note(), ship.dock?.stage === "clamped"))).toBe(true);
      wants.dock = false;
      expect(runUntil(sim, 120, () => (note(), ship.dock === null))).toBe(true);
      expect(beamed).toBe(false);
    }, 30000);

    it("lets the player in too, and is still solid to them away from the mouth", () => {
      const sim = world(2);
      sim.ship.model = "racer";
      // By hand: without the thrusters the beam would take it in.
      sim.devHandDock = true;
      const { mouth } = sim.interiorOf(sim.station)!.spots;
      // Flown straight at the face at the mouth, and then well beside it.
      const fly = (beside: number) => {
        const from = { x: mouth!.x + mouth!.dx * 60 - mouth!.dy * beside, y: mouth!.y + mouth!.dy * 60 + mouth!.dx * beside };
        put(sim, sim.ship, from);
        let nearest = Infinity;
        for (let i = 0; i < 3 / TICK; i++) {
          const at = onBody(sim.station, mouth!);
          const further = onBody(sim.station, { x: mouth!.x + mouth!.dx, y: mouth!.y + mouth!.dy });
          const out = { x: further.x - at.x, y: further.y - at.y };
          const dx = sim.ship.x - at.x;
          const dy = sim.ship.y - at.y;
          // Only straight in: sliding along the face and round the corner isn't getting in.
          if (Math.abs(dy * out.x - dx * out.y - beside) < 20) nearest = Math.min(nearest, dx * out.x + dy * out.y);
          Object.assign(sim.ship, { vx: -out.x * 40, vy: -out.y * 40, angle: Math.atan2(-out.y, -out.x), spin: 0, dock: null });
          sim.step();
        }
        return nearest;
      };
      expect(fly(0)).toBeLessThan(-10);
      // Its nose reaches 30: far more than the 12 its walls are kept at.
      expect(fly(150)).toBeGreaterThan(25);
    });
  });

  it("is paid for by one with the thrusters and a full purse", () => {
    const sim = world(2, { trafficRacers: 1 });
    const pilot = sim.traffic[0];
    const { ship } = pilot;
    sim.devSet(ship, "reverse", true);
    sim.devSet(ship, "strafe", true);
    const wants = dockOnly(sim, pilot);
    ship.credits = 5000;
    put(sim, ship, approach(sim, 100));
    expect(runUntil(sim, 60, () => ship.dock?.stage === "beamIn")).toBe(true);
    expect(runUntil(sim, 60, () => ship.dock?.stage === "clamped")).toBe(true);
    wants.dock = false;
    expect(runUntil(sim, 30, () => ship.dock?.stage === "beamOut")).toBe(true);
    expect(ship.credits).toBe(5000 - sim.tuning.autoDockFee - sim.tuning.launchFee);
  }, 30000);
});

describe("a lane hauler", () => {
  it("clamps at the berth outside, lies along it, trades, and leaves the pads alone", () => {
    const sim = world(2, { haulers: true });
    const spec = homeStation(homeOf(sim));
    const far: StationSpec = { ...spec, id: "far:0", name: "Far", orbits: [spec.orbits[0], { ...spec.orbits[1], phase: spec.orbits[1].phase + 0.6 }] };
    sim.applyLayout(homeFields(sim), [spec, far]);
    const [home, other] = sim.bases;
    home.ore = new Map();
    other.ore = new Map([["ore" as PartId, 3 * DEFAULTS.oreTarget]]);
    sim.setLanes([{ id: "l1", from: other.id, to: home.id, haulers: 1 }]);
    sim.step();
    const hauler = sim.laneHaulers[0];
    const { ship } = hauler;
    // New ones start at their end's berth.
    expect(ship.dock).toMatchObject({ base: other.id, kind: "berth", stage: "clamped" });
    expect(runUntil(sim, 900, () => hauler.bound === home.id && hauler.traded)).toBe(true);
    expect(ship.dock).toMatchObject({ base: home.id, kind: "berth", index: 0, stage: "clamped" });
    const [berth] = berthsOf(home.body);
    const at = onBody(home.body, berth);
    expect(Math.hypot(ship.x - at.x, ship.y - at.y)).toBeLessThan(1);
    expect(Math.cos(ship.angle - home.body.rotation - berth.heading)).toBeGreaterThan(0.99);
    expect(sim.underRoof(ship)).toBeNull();
    // With something worth taking back, it trades again, loads, pushes off and flies back.
    home.ore = new Map([["ore" as PartId, 3 * DEFAULTS.oreTarget]]);
    other.ore = new Map();
    hauler.traded = false;
    hauler.waitUntil = null;
    expect(runUntil(sim, 300, () => ship.dock === null)).toBe(true);
    expect(hauler.bound).toBe(other.id);
  }, 60000);
});

describe("a miner with ore for a station with a service ring", () => {
  it("drops it in the ring and turns back without docking, paid once it lands", () => {
    const sim = world(2, { trafficRacers: 1, stationIntake: true, trafficBuffer: 1e9, rockCount: 20 } as Partial<Tuning & Home>);
    const { ship } = sim.traffic[0];
    const ring = ringOf(sim.station)!;
    put(sim, ship, { x: ring.x * 4, y: ring.y * 4 });
    sim.setOre(ship, sim.cargoSpace(ship));
    const before = ship.credits;
    let docked = false;
    const held = sim.oreCount(sim.bases[0].ore);
    expect(runUntil(sim, 180, () => ((docked ||= ship.dock !== null), sim.oreIn(ship) === 0 && !sim.onBeam(ship) && ship.credits > before))).toBe(true);
    expect(docked).toBe(false);
    expect(sim.oreCount(sim.bases[0].ore)).toBeGreaterThan(held);
    expect(ship.trips).toBeGreaterThanOrEqual(1);
    expect(runUntil(sim, 60, () => sim.ringBase(ship) === null)).toBe(true);
    expect(ship.dock).toBeNull();
  }, 60000);
});
