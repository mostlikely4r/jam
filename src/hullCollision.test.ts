/**
 * A ship's collision is its hull's outline, not one racer-sized circle for every hull: a long
 * hauler meets rocks and stations where it is drawn. The hull here is the test's own, so the
 * shipped file can be redrawn without changing what this says.
 */
import { afterEach, describe, expect, it } from "vitest";
import { hullReach, shipFileNow, useShipFile, type HullPoint } from "./fitting";
import { homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import { SHIP_RADIUS, STATION_HALF, shipReach, type Sim } from "./sim";

/** The ship file as shipped, put back after a test adds its own hull. */
const shipped = shipFileNow();
afterEach(() => useShipFile(shipped));

/** A hull four radii to the nose, one to each side and one to the tail. */
const BIG: HullPoint[] = [[4, -1], [4, 1], [-1, 1], [-1, -1]];
/** A hull smaller than one radius, so its collision can't hide behind a minimum. */
const SMALL: HullPoint[] = [[0.5, -0.25], [0.5, 0.25], [-0.5, 0.25], [-0.5, -0.25]];

function useTestHulls(): void {
  useShipFile({
    ...shipped,
    hulls: {
      ...shipped.hulls,
      big: { edge: BIG, shapes: [], mounts: [] },
      small: { edge: SMALL, shapes: [], mounts: [] },
    },
  });
}

/** The player in the test's hull, still, far from every field, station and rock it didn't place. */
function bigSim(): Sim {
  const sim = homeSim(1, {
    ...DEFAULTS,
    floaterStart: false,
    rockCount: 0,
    testDrones: 0,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    fieldOrbitRadius: 0,
    fieldOrbitPeriod: 0,
    fieldRotationPeriod: 0,
    orbitPeriod: 0,
    stationRotationPeriod: 0,
  });
  sim.ship.model = "big";
  Object.assign(sim.ship, { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, angle: 0, prevAngle: 0 });
  // A bump here is about where the hull is, not about wrecking it.
  sim.tuning.damagePerSpeed = 0;
  return sim;
}

describe("a hull's collision reach", () => {
  it("follows the outline it is drawn with, all the way round", () => {
    useTestHulls();
    // Four radii to the nose, one to the tail and each side.
    expect(hullReach("big", 1, 0)).toBeCloseTo(4);
    expect(hullReach("big", -1, 0)).toBeCloseTo(1);
    expect(hullReach("big", 0, 1)).toBeCloseTo(1);
    expect(hullReach("big", 0, -1)).toBeCloseTo(1);
    // A corner reaches as far as its drawn point, not as far as the middle line would.
    expect(hullReach("big", 1, 1)).toBeCloseTo((4 + 1) / Math.SQRT2);
    // A hull drawn smaller than a radius collides smaller: the outline is the size, not a floor.
    expect(hullReach("small", 0, 1)).toBeCloseTo(0.25);
    expect(shipReach({ model: "small", angle: 0 }, 0, 1)).toBeCloseTo(0.25 * SHIP_RADIUS);
    // The same outline turned with the ship: the nose's reach goes where the nose points.
    expect(shipReach({ model: "big", angle: 0 }, 1, 0)).toBeCloseTo(4 * SHIP_RADIUS);
    expect(shipReach({ model: "big", angle: Math.PI / 2 }, 0, 1)).toBeCloseTo(4 * SHIP_RADIUS);
    expect(shipReach({ model: "big", angle: Math.PI / 2 }, 1, 0)).toBeCloseTo(SHIP_RADIUS);
  });
});

describe("a hull's collision with a rock", () => {
  it("meets it where the nose is drawn, past the old racer-sized circle", () => {
    useTestHulls();
    const sim = bigSim();
    const rock = sim.makeRock(0, 60, 0, 0, 0);
    sim.rocks.push(rock);
    sim.step();
    // The nose reaches 48, so the rock stands the ship off 48 plus its own radius (and the hair
    // of clearance that keeps it from touching again).
    expect(sim.ship.x).toBeCloseTo(60 - (rock.radius + 4 * SHIP_RADIUS), 1);
    expect(sim.ship.x).toBeLessThan(-4);
  });

  it("doesn't let the nose's reach stand in for every direction", () => {
    useTestHulls();
    const sim = bigSim();
    sim.rocks.push(sim.makeRock(0, 0, 60, 0, 0));
    sim.step();
    // One radius to the side: 12 + the rock's radius is still well short of 60.
    expect(sim.ship.x).toBeCloseTo(0);
    expect(sim.ship.y).toBeCloseTo(0);
  });

  it("turns with the hull: a short side faces a rock the nose would have hit", () => {
    useTestHulls();
    const sim = bigSim();
    sim.ship.angle = Math.PI / 2;
    sim.ship.prevAngle = Math.PI / 2;
    sim.rocks.push(sim.makeRock(0, 60, 0, 0, 0));
    sim.step();
    // The nose points up now, so the rock off the starboard side is met at one radius, not four.
    expect(sim.ship.x).toBeCloseTo(0);
    expect(sim.ship.y).toBeCloseTo(0);
  });
});

describe("a hull's collision with a station", () => {
  it("stands its nose off the station's box, past the old racer-sized circle", () => {
    useTestHulls();
    const sim = bigSim();
    const { station } = sim;
    station.rotation = 0;
    const x = station.x - (STATION_HALF + 30);
    Object.assign(sim.ship, { x, px: x, y: station.y, py: station.y, vx: 0, vy: 0, angle: 0, prevAngle: 0 });
    sim.step();
    // The nose reaches 48, so the station stands it off its box by that, not the old 12.
    expect(sim.ship.x).toBeCloseTo(station.x - (STATION_HALF + 4 * SHIP_RADIUS), 1);
  });
});

