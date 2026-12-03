import { describe, expect, it } from "vitest";
import { homeSim, type Home } from "./home";
import type { DronePilot } from "./pilot";
import { roundTrip } from "./save";
import { onBody, ringOf, type Ship, type Sim } from "./sim";
import { DEFAULTS, type Tuning } from "./tuning";

/** The plain home with its station's interior on, and the player's credits set. `ring` adds a service ring. */
function world(credits = 100, settings: Partial<Tuning & Home> = {}): Sim {
  const sim = homeSim(1, { ...DEFAULTS, stationInterior: true, ...settings } as Tuning & Partial<Home>);
  sim.ship.credits = credits;
  return sim;
}

function ring(sim: Sim) {
  const found = ringOf(sim.station);
  if (!found) throw new Error("the station has no service ring");
  return found;
}

function interior(sim: Sim) {
  const inside = sim.interiorOf(sim.station);
  if (!inside) throw new Error("the station has no interior");
  return inside;
}

/** Puts the player at a spot in the station's axes, moving at a speed in those axes. */
function put(sim: Sim, local: { x: number; y: number }, vx = 0, vy = 0): void {
  const at = onBody(sim.station, local);
  const cos = Math.cos(sim.station.rotation);
  const sin = Math.sin(sim.station.rotation);
  Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: vx * cos - vy * sin, vy: vx * sin + vy * cos, spin: 0 });
}

/** Where the player is, in the station's axes. */
function local(sim: Sim): { x: number; y: number } {
  const dx = sim.ship.x - sim.station.x;
  const dy = sim.ship.y - sim.station.y;
  const cos = Math.cos(sim.station.rotation);
  const sin = Math.sin(sim.station.rotation);
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

/** Puts any ship at a spot in the station's axes, at rest. */
function putShip(sim: Sim, ship: Ship, local: { x: number; y: number }): void {
  const at = onBody(sim.station, local);
  Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
}

/** A traffic pilot whose only wish is to dock here: it holds still and asks for the dock every tick (`docking.test.ts` does the same). */
function askToDock(sim: Sim, pilot: DronePilot): void {
  const bare = pilot as unknown as { update: (sim: Sim) => void; dockAt: (sim: Sim, station: unknown) => boolean; payWhenRich: (sim: Sim) => void };
  bare.update = () => {
    Object.assign(pilot.ship.controls, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false });
    bare.payWhenRich(sim);
    bare.dockAt(sim, sim.station);
  };
}

/** A spot out from the mouth, this far along its way out. */
function offMouth(sim: Sim, distance: number): { x: number; y: number } {
  const { mouth } = interior(sim).spots;
  return { x: mouth.x + mouth.dx * distance, y: mouth.y + mouth.dy * distance };
}

/** Steps until the test holds or the seconds run out; says whether it held. */
function runUntil(sim: Sim, seconds: number, test: () => boolean): boolean {
  for (let i = 0; i < seconds * 120; i++) {
    sim.step();
    sim.events.length = 0;
    if (test()) return true;
  }
  return false;
}


function run(sim: Sim, seconds: number): void {
  runUntil(sim, seconds, () => false);
}

describe("docking inside a station, for the player", () => {
  it("claims a pad near the mouth, and loses it far away", () => {
    const sim = world();
    put(sim, offMouth(sim, 900));
    sim.step();
    expect(sim.ship.dock).toBeNull();
    put(sim, offMouth(sim, 400));
    sim.step();
    expect(sim.ship.dock).toMatchObject({ base: sim.bases[0].id, index: 0, stage: "claimed" });
    // Inside the lose range it's kept, past it it's gone.
    put(sim, offMouth(sim, 1000));
    sim.step();
    expect(sim.ship.dock).not.toBeNull();
    put(sim, offMouth(sim, sim.tuning.dockLoseRange + 100));
    sim.step();
    expect(sim.ship.dock).toBeNull();
  });

  it("beams a ship without the thrusters in, takes the fee, and clamps it on its pad: docked only then", () => {
    const sim = world(100);
    const base = sim.bases[0];
    const before = base.account.credits;
    expect(sim.canDockByHand()).toBe(false);
    put(sim, interior(sim).approach);
    sim.step();
    expect(sim.ship.dock?.stage).toBe("beamIn");
    expect(sim.ship.credits).toBe(100 - sim.tuning.autoDockFee);
    expect(base.account.credits).toBe(before + sim.tuning.autoDockFee);
    // Carried in, and not docked on the way.
    let seenOnBeam = false;
    const clamped = runUntil(sim, 30, () => {
      if (sim.ship.dock?.stage === "beamIn" && sim.dockedAt() === null) seenOnBeam = true;
      return sim.ship.dock?.stage === "clamped";
    });
    expect(clamped).toBe(true);
    expect(seenOnBeam).toBe(true);
    expect(sim.dockedAt()).toBe(sim.station);
    const pad = interior(sim).spots.pads[0];
    run(sim, 1);
    expect(Math.hypot(local(sim).x - pad.x, local(sim).y - pad.y)).toBeLessThan(0.5);
    expect(Math.hypot(sim.ship.vx, sim.ship.vy)).toBe(0);
  });

  it("beams a ship that can't pay in for free", () => {
    const sim = world(5);
    put(sim, interior(sim).approach);
    expect(runUntil(sim, 30, () => sim.ship.dock?.stage === "clamped")).toBe(true);
    expect(sim.ship.credits).toBe(5);
  });

  it("lands a hand-flown ship only on its own pad, and only when slow", () => {
    const sim = world();
    sim.devHandDock = true;
    sim.setCargoTweak(sim.ship, "docking", "hand");
    const { pads } = interior(sim).spots;
    put(sim, offMouth(sim, 400));
    sim.step();
    expect(sim.ship.dock?.index).toBe(0);
    // At rest on the other pad: just floor.
    put(sim, pads[1]);
    run(sim, 1);
    expect(sim.ship.dock?.stage).toBe("claimed");
    // Over its own pad but too fast.
    put(sim, { x: pads[0].x, y: pads[0].y - 6 }, 0, sim.tuning.landSpeed * 1.5);
    expect(runUntil(sim, 0.6, () => sim.ship.dock?.stage === "clamped")).toBe(false);
    // Slow over its own pad: clamped, stopped.
    put(sim, pads[0], 0, sim.tuning.landSpeed / 3);
    expect(runUntil(sim, 1, () => sim.ship.dock?.stage === "clamped")).toBe(true);
    expect(sim.dockedAt()).toBe(sim.station);
    expect(sim.ship.vx).toBe(0);
    expect(sim.ship.credits).toBe(100);
  });

  it("bumps a ship off a wall with no damage", () => {
    const sim = world();
    sim.devHandDock = true;
    sim.setCargoTweak(sim.ship, "docking", "hand");
    const { cells, place } = interior(sim);
    // The corridor straight after the bend: walls above and below it.
    const corridor = cells.find((cell) => cell.kind === "straight")!;
    const hull = sim.ship.hull;
    put(sim, corridor, 0, -150);
    run(sim, 1);
    expect(sim.ship.hull).toBe(hull);
    expect(sim.ship.damageTaken).toBe(0);
    // Kept inside the corridor, its speed into the wall gone.
    expect(local(sim).y).toBeGreaterThanOrEqual(corridor.y - place.cell / 2 + 11.9);
    expect(sim.insideStation(sim.ship)).toBe(sim.station);
  });

  it("carries a ship on the beam without turning it, and clamps it with the heading it was caught with", () => {
    const sim = world(100);
    put(sim, interior(sim).approach);
    expect(runUntil(sim, 5, () => sim.ship.dock?.stage === "beamIn")).toBe(true);
    const held = sim.ship.angle - sim.station.rotation;
    const turn = (angle: number) => Math.abs(Math.atan2(Math.sin(angle - held), Math.cos(angle - held)));
    let most = 0;
    expect(
      runUntil(sim, 60, () => {
        most = Math.max(most, turn(sim.ship.angle - sim.station.rotation));
        return sim.ship.dock?.stage === "clamped";
      }),
    ).toBe(true);
    expect(most).toBeLessThan(1e-9);
  });

  it("launches out of the tube at the launch speed, for the fee", () => {
    const sim = world(100);
    sim.devDock();
    expect(sim.ship.dock?.stage).toBe("clamped");
    expect(sim.launch()).toBe(true);
    expect(sim.ship.credits).toBe(100 - sim.tuning.launchFee);
    expect(sim.dockedAt()).toBeNull();
    expect(runUntil(sim, 30, () => sim.ship.dock?.stage !== "beamOut")).toBe(true);
    expect(sim.ship.dock).toBeNull();
    const tube = interior(sim).spots.tubes[0];
    const cos = Math.cos(sim.station.rotation);
    const sin = Math.sin(sim.station.rotation);
    const along = (sim.ship.vx * cos + sim.ship.vy * sin) * tube.dx + (-sim.ship.vx * sin + sim.ship.vy * cos) * tube.dy;
    expect(along).toBeCloseTo(sim.tuning.launchSpeed, 0);
    expect(Math.hypot(sim.ship.vx, sim.ship.vy)).toBeCloseTo(sim.tuning.launchSpeed, 0);
  });

  it("lets any ship thrust off its pad for free, even one without the thrusters", () => {
    const sim = world(100);
    sim.devDock();
    expect(sim.canDockByHand()).toBe(false);
    sim.controls.thrust = 1;
    run(sim, 0.5);
    expect(sim.ship.dock?.stage).toBe("claimed");
    expect(sim.ship.dock?.choice).toBe("hand");
    expect(sim.dockedAt()).toBeNull();
    expect(Math.hypot(sim.ship.vx, sim.ship.vy)).toBeGreaterThan(0);
    expect(sim.ship.credits).toBe(100);
    sim.controls.thrust = 0;
  });

  it("lets go of the pad for a click to move behind the ship, which has to turn first", () => {
    const sim = world(100);
    sim.devDock();
    sim.ship.parts.add("clickMove");
    const back = { x: sim.ship.x - Math.cos(sim.ship.angle) * 600, y: sim.ship.y - Math.sin(sim.ship.angle) * 600 };
    expect(sim.orderMove(back.x, back.y)).toBe(true);
    expect(runUntil(sim, 2, () => sim.ship.dock?.stage !== "clamped")).toBe(true);
    expect(sim.ship.credits).toBe(100);
  });

  it("leaves a ship that thrust off its pad off the beam at the mouth, and charges nothing", () => {
    const sim = world(100);
    sim.devDock();
    sim.controls.thrust = 1;
    run(sim, 0.2);
    sim.controls.thrust = 0;
    // Slow at the mouth's approach, where the beam would catch a ship coming in.
    put(sim, interior(sim).approach);
    run(sim, 2);
    expect(sim.ship.dock?.stage).toBe("claimed");
    expect(sim.ship.credits).toBe(100);
  });

  it("keeps a ship without the thrusters on the beam, thrust or not", () => {
    const sim = world(100);
    put(sim, interior(sim).approach);
    expect(runUntil(sim, 5, () => sim.ship.dock?.stage === "beamIn")).toBe(true);
    sim.controls.thrust = 1;
    run(sim, 0.2);
    expect(sim.ship.dock?.stage).toBe("beamIn");
    sim.controls.thrust = 0;
  });

  it("keeps a clamped ship clamped through a save, and puts one on the beam at the mouth", () => {
    const sim = world();
    sim.devDock();
    run(sim, 0.1);
    const into = world();
    roundTrip(sim, into);
    expect(into.ship.dock?.stage).toBe("clamped");
    expect(into.dockedAt()).toBe(into.station);

    const beamed = world();
    put(beamed, interior(beamed).approach);
    run(beamed, 2);
    expect(beamed.ship.dock?.stage).toBe("beamIn");
    const after = world();
    roundTrip(beamed, after);
    expect(after.ship.dock).toMatchObject({ stage: "claimed", index: beamed.ship.dock!.index });
    const at = onBody(after.station, interior(after).approach);
    expect(Math.hypot(after.ship.x - at.x, after.ship.y - at.y)).toBeLessThan(1e-6);
    expect(after.ship.vx).toBe(0);
  });
});
/**
 * A place only nearer the mouth than the ring (`docs/docking-plan.md`, step 5): sitting in the
 * service ring to sell ore is no place to dock, for the player alone.
 */
describe("a place only nearer the mouth than the ring", () => {
  /** The small world, quiet, with a service ring on the station. */
  const RINGED = {
    stationIntake: true,
    pirates: 0,
    defenders: 0,
    testDrones: 0,
    haulers: false,
    trafficRacers: 0,
    trafficFloaters: 0,
    trafficRecords: false,
    rockCount: 0,
  } as Partial<Tuning & Home>;

  it("claims nothing at rest in the ring, and a place nearer the mouth", () => {
    const sim = world(100, RINGED);
    put(sim, ring(sim));
    sim.step();
    expect(sim.ship.dock).toBeNull();
    put(sim, offMouth(sim, 400));
    sim.step();
    expect(sim.ship.dock).toMatchObject({ base: sim.bases[0].id, index: 0, stage: "claimed" });
  });

  it("claims at 400 at a station without a ring, as it did", () => {
    const sim = world();
    expect(ringOf(sim.station)).toBeNull();
    put(sim, offMouth(sim, 400));
    sim.step();
    expect(sim.ship.dock).toMatchObject({ stage: "claimed", index: 0 });
  });

  it("gives its place up flying into the ring, and the ship in line takes the pad", () => {
    const sim = world(100, { ...RINGED, trafficRacers: 2 });
    const [first, next] = sim.traffic.map((pilot) => pilot.ship);
    sim.traffic.forEach((pilot) => askToDock(sim, pilot));
    put(sim, offMouth(sim, 400));
    sim.step();
    expect(sim.ship.dock).toMatchObject({ stage: "claimed", index: 0 });
    // The one pad left goes to the first one here; the other waits its turn.
    putShip(sim, first, offMouth(sim, 300));
    putShip(sim, next, offMouth(sim, 220));
    expect(runUntil(sim, 5, () => first.dock?.index === 1 && sim.linePlace(next) === 1)).toBe(true);
    expect(next.dock).toMatchObject({ stage: "claimed", index: -1 });
    // Into the ring for the ore: the player's place is gone, and the one waiting goes in.
    put(sim, ring(sim));
    sim.step();
    expect(sim.ship.dock).toBeNull();
    expect(runUntil(sim, 5, () => next.dock?.index === 0)).toBe(true);
  });

  it("keeps a clamped ship clamped", () => {
    const sim = world(100, RINGED);
    sim.devDock();
    expect(sim.ship.dock?.stage).toBe("clamped");
    put(sim, ring(sim));
    sim.step();
    expect(sim.ship.dock?.stage).toBe("clamped");
  });

  it("leaves an AI ship bound for the dock claiming beside the ring", () => {
    const sim = world(100, { ...RINGED, trafficRacers: 1 });
    const [other] = sim.traffic.map((pilot) => pilot.ship);
    sim.traffic.forEach((pilot) => askToDock(sim, pilot));
    putShip(sim, other, ring(sim));
    expect(runUntil(sim, 5, () => other.dock?.stage === "claimed")).toBe(true);
    expect(other.dock).toMatchObject({ stage: "claimed", index: 0 });
  });
});
