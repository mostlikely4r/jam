import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { UNCHARTED_AHEAD } from "./pilot";
import { bodyAt, keepOutRadius, MAX_HULL, type Orbit, type SolidBody, type Sim, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow, LONG } from "./testing";
import { crossesUncharted, uncharted, UNCHARTED_SHARE } from "./uncharted";

/**
 * The uncharted autopilot (`docs/uncharted-plan.md`, step 1): bodies found at their pull, the star
 * charted from the start, the player's pilots planning only round what is charted, and the question
 * marks round hidden centres. On a small world the test builds: a star, a planet with a pull, a moon.
 */
afterEach(breathe);

const ALONE = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  stationUnlocks: false,
  depositFree: false,
  repairCost: 0,
  rebuildCost: 0,
  chatter: false,
};

/** A still orbit that puts a thing at `x, y` from what it goes round. */
function still(x: number, y: number): Orbit {
  return { radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 };
}

/** How far the moon goes round the planet. */
const MOON_ORBIT = 90000;

function body(name: string, kind: SolidBody["kind"], orbits: Orbit[], radius = 2000, pull = 0): SolidBody {
  return {
    name,
    kind,
    radius,
    surface: "death",
    pullStart: pull,
    pullFull: pull > 0 ? radius * 1.25 : 0,
    pullAccel: pull > 0 ? 150 : 0,
    atmosphere: 0,
    burnSpeed: 0,
    spinPeriod: 0,
    orbits,
  } as SolidBody;
}

/**
 * The home sim with its bodies swapped for a star at the middle, a planet the shipped Planet's size
 * and pull 150,000 past the station on the far side from the star, and a moon round the planet. The
 * ship sits on the line from the station through the planet, 60,000 short of it, so a course back to
 * the station runs straight through the planet.
 */
function world(): { sim: Sim; star: SolidBody; planet: SolidBody; moon: SolidBody } {
  const sim = homeSim(1, { ...ALONE });
  const { station } = sim;
  const out = Math.hypot(station.x, station.y) || 1;
  const way = { x: station.x / out, y: station.y / out };
  const at = { x: station.x + way.x * 150000, y: station.y + way.y * 150000 };
  const star = body("Sun", "star", [], 20000);
  const planet = body("Rock", "planet", [still(at.x, at.y)], 12000, 30000);
  const moon = body("Pebble", "moon", [still(at.x, at.y), still(0, MOON_ORBIT)], 600);
  sim.bodies = [star, planet, moon];
  sim.devForgetChart();
  const { ship } = sim;
  ship.x = ship.px = at.x + way.x * 60000;
  ship.y = ship.py = at.y + way.y * 60000;
  ship.vx = ship.vy = 0;
  return { sim, star, planet, moon };
}

describe("found in time, and the star from the start", () => {
  it("a body is charted from its keep-out reach times bodyFeel, when that's further than its sight", () => {
    for (const feel of [1, 1.5]) {
      const { sim, planet } = world();
      sim.tuning.bodyFeel = feel;
      // A pull wide for its size, so the pull reaches past four radii.
      planet.pullStart = planet.radius * 5;
      const at = bodyAt(planet, sim.now);
      // Past four radii and past the keep-out circle itself, inside 1.5 of it.
      const off = keepOutRadius(planet) * 1.25;
      expect(off).toBeGreaterThan(planet.radius * sim.tuning.bodySight);
      sim.ship.x = sim.ship.px = at.x + off;
      sim.ship.y = sim.ship.py = at.y;
      // Bodies are placed for finding a tick behind, so two.
      sim.step();
      sim.step();
      expect(sim.chartSeenBody(planet)).toBe(feel === 1.5);
    }
  });

  it("a new game has the star charted, and so does a save that never had it", () => {
    const { sim, star, planet } = world();
    sim.reset(1);
    expect(sim.chartSeenBody(star)).toBe(true);
    expect(sim.chartSeenBody(planet)).toBe(false);
    const saved = sim.snapshot() as { discovered: Set<string> };
    saved.discovered = new Set([...saved.discovered].filter((key) => key !== `chart:body:${star.name}`));
    const loaded = homeSim(1, { ...ALONE });
    loaded.bodies = [star, planet];
    loaded.restore(saved);
    expect(loaded.chartSeenBody(star)).toBe(true);
  });

  it("Forget the chart keeps only the star; Chart everything charts the rest", () => {
    const { sim, star, planet, moon } = world();
    sim.devChartEverything();
    expect(sim.chartSeenBody(planet) && sim.chartSeenBody(moon) && sim.chartSeenPoi(sim.station)).toBe(true);
    sim.devForgetChart();
    expect(sim.chartSeenBody(star)).toBe(true);
    expect(sim.chartSeenBody(planet) || sim.chartSeenBody(moon) || sim.chartSeenPoi(sim.station)).toBe(false);
  });
});

describe("the player's pilots plan only round what is charted", () => {
  it("Autopilot II plans no corner round an uncharted planet, and goes round it once charted", () => {
    const { sim, planet } = world();
    sim.devSet(sim.ship, "autopilot2", true);
    expect(sim.orderTravel(sim.station)).toBe(true);
    expect(sim.clickPilot.plannedCourse(sim)!.length).toBe(2);
    sim.discovered.add(`chart:body:${planet.name}`);
    const way = sim.clickPilot.plannedCourse(sim)!;
    expect(way.length).toBeGreaterThan(2);
    const at = bodyAt(planet, sim.now);
    expect(Math.hypot(way[1].x - at.x, way[1].y - at.y)).toBeGreaterThanOrEqual(keepOutRadius(planet));
  });

  it("an AI ship's plan goes round it either way", () => {
    const { sim, planet } = world();
    const { ship, station } = sim;
    // What every AI pilot asks: no chart filter.
    expect(sim.cornerToward(ship.x, ship.y, station.x, station.y)).not.toBeNull();
    expect(sim.cornerToward(ship.x, ship.y, station.x, station.y, 0, [], true, true)).toBeNull();
    sim.discovered.add(`chart:body:${planet.name}`);
    expect(sim.cornerToward(ship.x, ship.y, station.x, station.y, 0, [], true, true)).not.toBeNull();
  });

  it("a place set to round counts for the player's pilots only once charted, and for AI always", () => {
    const { sim } = world();
    const field = sim.extraFields[0];
    field.spec.nav = "round";
    const far = { x: field.poi.x + 1e7, y: field.poi.y };
    expect(sim.navObstaclesFor(far).map((place) => place.id)).toContain(field.spec.id);
    expect(sim.navObstaclesFor(far, true).map((place) => place.id)).not.toContain(field.spec.id);
    // The key it waits for is the chart's own.
    sim.discovered.add(`chart:${sim.chartKey(field.poi)}`);
    expect(sim.navObstaclesFor(far, true).map((place) => place.id)).toContain(field.spec.id);
  });

  it("a body found with the ship already inside its keep-out circle climbs out first", () => {
    const { sim, planet } = world();
    sim.discovered.add(`chart:body:${planet.name}`);
    const at = bodyAt(planet, sim.now);
    const keepOut = keepOutRadius(planet);
    const { station } = sim;
    // Inside the circle on the far side from the station: the plan's first corner is straight out.
    const from = { x: at.x + (at.x - station.x) / Math.hypot(at.x - station.x, at.y - station.y) * keepOut * 0.8, y: at.y + (at.y - station.y) / Math.hypot(at.x - station.x, at.y - station.y) * keepOut * 0.8 };
    const corner = sim.cornerToward(from.x, from.y, station.x, station.y, 0, [], true, true)!;
    // Out to the edge first, not on toward the station through the middle.
    expect(Math.hypot(corner.x - at.x, corner.y - at.y)).toBeGreaterThan(keepOut * 0.99);
    expect(Math.hypot(corner.x - station.x, corner.y - station.y)).toBeGreaterThan(Math.hypot(at.x - station.x, at.y - station.y));
  });
});

describe("question marks", () => {
  it("a circle at 3/4 of the smallest known orbit round a hidden centre, and none once it's charted", () => {
    const { sim, planet, moon } = world();
    expect(uncharted(sim)).toEqual([]);
    sim.discovered.add(`chart:body:${moon.name}`);
    const at = bodyAt(planet, sim.now);
    let circles = uncharted(sim);
    expect(circles).toHaveLength(1);
    expect(Math.hypot(circles[0].x - at.x, circles[0].y - at.y)).toBeLessThan(1);
    expect(circles[0].radius).toBeCloseTo(MOON_ORBIT * UNCHARTED_SHARE);
    // A wider moon found as well: the tightest orbit still sets the circle.
    const far = body("Far pebble", "moon", [planet.orbits[0], still(0, -MOON_ORBIT * 2)], 400);
    sim.bodies.push(far);
    sim.discovered.add(`chart:body:${far.name}`);
    circles = uncharted(sim);
    expect(circles).toHaveLength(1);
    expect(circles[0].radius).toBeCloseTo(MOON_ORBIT * UNCHARTED_SHARE);
    sim.discovered.add(`chart:body:${planet.name}`);
    // The planet's own orbit goes round the star, which is charted.
    expect(uncharted(sim)).toEqual([]);
  });

  it("a course across a circle gets the warning, one that misses it doesn't", () => {
    const circles = [{ x: 0, y: 0, radius: 1000 }];
    expect(crossesUncharted([{ x: -5000, y: 500 }, { x: 5000, y: 500 }], circles)).toBe(true);
    expect(crossesUncharted([{ x: -5000, y: 1500 }, { x: 5000, y: 1500 }], circles)).toBe(false);
    // A bent course: only its second stretch crosses.
    expect(crossesUncharted([{ x: -5000, y: 5000 }, { x: -5000, y: 0 }, { x: 5000, y: 0 }], circles)).toBe(true);
  });

  it("on a course heading into a question mark, the ship says Uncharted ahead", () => {
    const { sim, planet, moon } = world();
    // Found by sight alone, so the planet stays hidden this close.
    sim.tuning.bodyFeel = 1;
    sim.discovered.add(`chart:body:${moon.name}`);
    sim.devSet(sim.ship, "autopilot", true);
    const at = bodyAt(planet, sim.now);
    // Just outside the circle on the far side, course for the station through it.
    const { station, ship } = sim;
    const out = Math.hypot(at.x - station.x, at.y - station.y);
    ship.x = ship.px = at.x + ((at.x - station.x) / out) * (MOON_ORBIT * UNCHARTED_SHARE + 300);
    ship.y = ship.py = at.y + ((at.y - station.y) / out) * (MOON_ORBIT * UNCHARTED_SHARE + 300);
    expect(sim.orderTravel(station)).toBe(true);
    sim.step();
    expect(sim.note?.text).toBe(UNCHARTED_AHEAD);
    // Charted now, the question mark is gone, and the word with it at the next look.
    sim.discovered.add(`chart:body:${planet.name}`);
    for (let i = 0; i < Math.ceil(0.6 / TICK); i++) sim.step();
    expect(sim.note?.text).not.toBe(UNCHARTED_AHEAD);
    // With the planet charted there's no question mark, and no word.
    const calm = world();
    calm.sim.devChartEverything();
    calm.sim.devSet(calm.sim.ship, "autopilot", true);
    calm.sim.ship.x = calm.sim.ship.px = ship.x;
    calm.sim.ship.y = calm.sim.ship.py = ship.y;
    expect(calm.sim.orderTravel(calm.sim.station)).toBe(true);
    calm.sim.step();
    expect(calm.sim.note?.text).not.toBe(UNCHARTED_AHEAD);
  });

  // Slow (`npm run long`): the player's autopilot flies at an unknown planet with a real pull, finds
  // it by the pull, swerves, and never touches the ground.
  it.runIf(LONG)("the uncharted autopilot never touches an unknown planet's surface", async () => {
    const { sim, planet } = world();
    const { ship } = sim;
    for (const id of ["autopilot", "reverse", "strafe", "spinStabilizer"]) sim.devSet(ship, id, true);
    ship.hull = MAX_HULL;
    // Further out, so the ship is at speed when it feels the pull.
    const at = bodyAt(planet, sim.now);
    ship.x = ship.px = at.x + (ship.x - at.x) * 4;
    ship.y = ship.py = at.y + (ship.y - at.y) * 4;
    expect(sim.orderTravel(sim.station)).toBe(true);
    let closest = Infinity;
    // Docked means arrived, or wrecked and put back at the station: either way the flight is over.
    for (let i = 0; i < Math.round(1500 / TICK) && sim.clickPilot.active && !sim.isDocked(); i++) {
      sim.step();
      sim.events.length = 0;
      closest = Math.min(closest, Math.hypot(ship.x - at.x, ship.y - at.y));
      await breatheNow(i);
    }
    expect(sim.chartSeenBody(planet)).toBe(true);
    // Clear of the ground by more than a hull: a wreck there reads as a touch, before the ship is put back.
    expect(closest).toBeGreaterThan(planet.radius + 1000);
    expect(ship.hull).toBeGreaterThan(0);
  }, 600000);
});
