import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { roundTrip } from "./save";
import { bodyAt, type CloudSpec, MAX_HULL, type SolidBody, Sim, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow } from "./testing";

/**
 * The chart's picks and the autopilot's courses: what a place is to the chart, and flying
 * one end of the system to the other with the map part and the autopilot part.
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
async function run(sim: Sim, seconds: number, each?: () => void): Promise<void> {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) {
    sim.step();
    each?.();
    sim.events.length = 0;
    await breatheNow(i);
  }
}

describe("chart", () => {
  it("starts knowing nothing, and finds the field by getting near it", async () => {
    const sim = homeSim(1, { ...ALONE });
    sim.ship.x = sim.field.x + sim.field.reach * 5;
    sim.ship.y = sim.field.y;
    sim.ship.px = sim.ship.x;
    sim.ship.py = sim.ship.y;
    await run(sim, 1);
    expect(sim.chartSeenPoi(sim.field)).toBe(false);
    sim.ship.x = sim.field.x;
    sim.ship.y = sim.field.y;
    sim.ship.px = sim.ship.x;
    sim.ship.py = sim.ship.y;
    await run(sim, 1);
    expect(sim.chartSeenPoi(sim.field)).toBe(true);
  });

  it("a place visited later joins the chart", async () => {
    const sim = homeSim(1, { ...ALONE });
    await run(sim, 1);
    const dock = sim.dockPoint(false, sim.station);
    sim.ship.x = dock.x;
    sim.ship.y = dock.y;
    sim.ship.px = dock.x;
    sim.ship.py = dock.y;
    await run(sim, 1);
    expect(sim.chartSeenPoi(sim.station)).toBe(true);
  });

  it("a body joins the chart once the ship has been near it", async () => {
    const sim = homeSim(1, { ...ALONE });
    const body: SolidBody = {
      name: "Test planet",
      kind: "planet",
      radius: 5000,
      surface: "none",
      pullStart: 0,
      pullFull: 0,
      pullAccel: 0,
      atmosphere: 0,
      burnSpeed: 0,
      spinPeriod: 0,
      orbits: [{ radius: 100000, period: 1000000, phase: 0, sign: 1 }],
    };
    sim.bodies.push(body);
    await run(sim, 1);
    expect(sim.chartSeenBody(body)).toBe(false);
    const at = bodyAt(body, sim.now);
    sim.ship.x = at.x;
    sim.ship.y = at.y;
    sim.ship.px = at.x;
    sim.ship.py = at.y;
    await run(sim, 1);
    expect(sim.chartSeenBody(body)).toBe(true);
  });

  it("an anchor is found when its size comes on screen, even a size of zero", async () => {
    const sim = homeSim(1, { ...ALONE });
    const orbits = [{ radius: 50000, period: 0, phase: 0, sign: 1 as const }];
    const point = { id: "a:0", name: "Point", radius: 0, orbits };
    const wide = { id: "b:0", name: "Wide", radius: 3000, orbits: [{ radius: 90000, period: 0, phase: 0, sign: 1 as const }] };
    sim.anchors = [point, wide];
    sim.screen = { halfWidth: 1000, halfHeight: 500 };
    const goTo = async (x: number, y: number) => {
      sim.ship.x = sim.ship.px = x;
      sim.ship.y = sim.ship.py = y;
      await run(sim, 1);
    };
    await goTo(50000 - 1100, 0);
    expect(sim.chartSeenAnchor(point)).toBe(false);
    await goTo(50000 - 900, 400);
    expect(sim.chartSeenAnchor(point)).toBe(true);
    await goTo(90000 - 3900, 0);
    expect(sim.chartSeenAnchor(wide)).toBe(true);
  });

  describe("clouds (docs/clouds-plan.md, step 4)", () => {
    const cloudSpec = (x: number, y: number, id = "cloud:0"): CloudSpec => ({
      id,
      name: "Cloud",
      looks: [{ kind: "gas", color: "#7fb2e6", opacity: 0.5, layer: "back", drawOrder: 0 }],
      width: 6000,
      height: 2000,
      ringInner: 0,
      falloff: 0,
      arc: 360,
      density: 0,
      effects: [],
      radius: 3000,
      spinPeriod: 0,
      spinPhase: 0,
      orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 as const }],
    });
    const goTo = async (sim: Sim, x: number, y: number) => {
      sim.ship.x = sim.ship.px = x;
      sim.ship.y = sim.ship.py = y;
      sim.ship.vx = sim.ship.vy = 0;
      await run(sim, 1);
    };

    it("a far cloud is off the chart; one whose edge reaches the screen is on it, without flying in", async () => {
      const sim = homeSim(1, { ...ALONE });
      const at = { x: sim.field.x + 200000, y: sim.field.y + 200000 };
      const cloud = cloudSpec(at.x, at.y);
      sim.clouds = [cloud];
      sim.screen = { halfWidth: 1000, halfHeight: 500 };
      await goTo(sim, at.x - 30000, at.y);
      expect(sim.chartSeenCloud(cloud)).toBe(false);
      // Its edge (`radius` 3000) is 900 past the screen's half-width: still unseen.
      await goTo(sim, at.x - 4900, at.y);
      expect(sim.chartSeenCloud(cloud)).toBe(false);
      await goTo(sim, at.x - 3900, at.y);
      expect(sim.chartSeenCloud(cloud)).toBe(true);
      expect(Math.hypot(sim.ship.x - at.x, sim.ship.y - at.y)).toBeGreaterThan(cloud.radius);
    });

    it("a found cloud stays found through a save and load", async () => {
      const sim = homeSim(1, { ...ALONE });
      const at = { x: sim.field.x + 200000, y: sim.field.y };
      sim.clouds = [cloudSpec(at.x, at.y)];
      await goTo(sim, at.x, at.y);
      expect(sim.discovered.has("chart:cloud:cloud:0")).toBe(true);
      const into = homeSim(2, { ...ALONE });
      into.clouds = [cloudSpec(at.x, at.y)];
      roundTrip(sim, into);
      expect(into.chartSeenCloud(into.clouds[0])).toBe(true);
    });

    it("finding a cloud over an unvisited place leaves the place off the chart", async () => {
      const sim = homeSim(1, { ...ALONE });
      const station = sim.station;
      const cloud = { ...cloudSpec(station.x, station.y), width: 60000, height: 60000, radius: 30000 };
      sim.clouds = [cloud];
      sim.screen = { halfWidth: 1000, halfHeight: 500 };
      // Out where the cloud's edge is on screen, but far from the station's reach.
      await goTo(sim, station.x - 30500, station.y);
      expect(sim.chartSeenCloud(cloud)).toBe(true);
      expect(sim.chartSeenPoi(station)).toBe(false);
    });
  });

  it("lists every place: the game's own three, the designer's outposts and fields", async () => {
    const sim = homeSim(1, { ...ALONE });
    const pois = sim.allPois();
    expect(pois).toContain(sim.field);
    expect(pois).toContain(sim.station);
    expect(sim.deposits).toEqual([]);
  });

  it("a course needs the autopilot part, and one without it never flies", async () => {
    const sim = homeSim(1, { ...ALONE });
    expect(sim.orderTravel(sim.station)).toBe(false);
    expect(sim.clickPilot.active).toBe(false);
    await run(sim, 5);
    expect(sim.clickPilot.active).toBe(false);
  });

  it("a course chases its place: the target stays at the moving dock", async () => {
    const sim = homeSim(1, { ...ALONE });
    sim.devSet(sim.ship, "autopilot", true);
    expect(sim.orderTravel(sim.station)).toBe(true);
    expect(sim.clickPilot.active).toBe(true);
    await run(sim, 20);
    const target = sim.clickPilot.target()!;
    const dock = sim.dockPoint(false, sim.station);
    expect(Math.hypot(target.x - dock.x, target.y - dock.y)).toBeLessThan(1);
  });

  it("the autopilot flies a long course, round whatever's in the way, and docks", async () => {
    const sim = homeSim(1, { ...ALONE });
    const { ship } = sim;
    sim.devSet(ship, "autopilot", true);
    sim.devSet(ship, "reverse", true);
    sim.devSet(ship, "strafe", true);
    sim.devSet(ship, "spinStabilizer", true);
    ship.hull = MAX_HULL;
    // Out past the far side of the field's orbit, so the trip is a real one.
    ship.x = sim.station.x + 600000;
    ship.y = sim.station.y;
    ship.px = ship.x;
    ship.py = ship.y;
    ship.vx = 0;
    ship.vy = 0;
    expect(sim.orderTravel(sim.station)).toBe(true);
    let docked = -1;
    await run(sim, 700, () => {
      if (docked < 0 && sim.isDocked()) docked = sim.now;
    });
    expect(sim.dockedAt()).toBe(sim.station);
    expect(docked).toBeGreaterThan(0);
    expect(sim.ship.hull).toBeGreaterThan(0);
  }, 60000);

  it("selling the autopilot mid-course cancels the course", async () => {
    const sim = homeSim(1, { ...ALONE });
    const { ship } = sim;
    sim.devSet(ship, "autopilot", true);
    expect(sim.orderTravel(sim.station)).toBe(true);
    expect(sim.clickPilot.active).toBe(true);
    sim.devSet(ship, "autopilot", false);
    await run(sim, 1);
    expect(sim.clickPilot.active).toBe(false);
  });

  it("a course for a field stops short, just inside its edge", async () => {
    const sim = homeSim(1, { ...ALONE });
    const { ship } = sim;
    sim.devSet(ship, "autopilot", true);
    sim.devSet(ship, "reverse", true);
    sim.devSet(ship, "strafe", true);
    // Parked a long way out, pointing at the field from beyond it.
    ship.x = sim.field.x;
    ship.y = sim.field.y + sim.field.reach + 300000;
    ship.px = ship.x;
    ship.py = ship.y;
    expect(sim.orderTravel(sim.field)).toBe(true);
    // Where the course ends, before drifting rocks start nudging the ship about.
    let out = Infinity;
    await run(sim, 700, () => {
      sim.events.length = 0;
      if (out === Infinity && !sim.clickPilot.flying) out = Math.hypot(ship.x - sim.field.x, ship.y - sim.field.y);
    });
    expect(out).toBeLessThan(sim.field.reach);
    expect(out).toBeGreaterThan(sim.field.reach * 0.5);
  }, 60000);
});
