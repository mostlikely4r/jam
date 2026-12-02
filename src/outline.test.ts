import { afterEach, describe, expect, it } from "vitest";
import { copyHull, HULL_EDGE, HULL_INFO, HULL_MOUNTS, removeHull, type Mount } from "./fitting";
import { homeFields, homeOf, homePirateBase, homeSim, homeStation } from "./home";
import type { Room } from "./interior";
import { insideOutline, nearestEdge, sweepOutline, type OutlinePoint } from "./outline";
import type { ShipModel } from "./parts";
import { onBody, type Sim, stationOutline } from "./sim";
import { DEFAULTS, type Tuning } from "./tuning";

/**
 * Stations of any shape (`docs/free-shape-stations-plan.md`): a frame of the test's own, round,
 * so nothing here leans on the shipped hulls.
 */
const FRAME = "outlineTestFrame" as ShipModel;

/** Twelve points, 15 hull units (180 world units) out. */
const ROUND_EDGE: [number, number][] = Array.from({ length: 12 }, (_, i) => [15 * Math.cos((i * Math.PI) / 6), 15 * Math.sin((i * Math.PI) / 6)]);

/** A mouth one cell in from the curve on the -x side, a hangar, and a tube out the +y side. */
const ROOMS: Room[] = [
  { kind: "mouth", x: -1, y: 0, turn: 0 },
  { kind: "hangar", x: 0, y: -1, turn: 0, w: 2, h: 2, pads: 2, doors: [{ x: 0, y: 1, side: 2 }, { x: 1, y: 1, side: 1 }] },
  { kind: "tube", x: 1, y: 1, turn: 1 },
];

afterEach(() => removeHull(FRAME));

/** The home with its station on the round frame: a dock and an interior, nothing else. */
function world(interior: boolean): Sim {
  copyHull("station", FRAME);
  HULL_INFO[FRAME].usedBy = ["station"];
  HULL_EDGE[FRAME].splice(0, HULL_EDGE[FRAME].length, ...ROUND_EDGE);
  const mount = (id: string, framePart: string, y: number, data: Record<string, unknown>): Mount =>
    ({ id, name: id, types: [framePart], x: 0, y, angle: 0, scale: 1, framePart, data }) as unknown as Mount;
  // The dock box (traffic's, beside the hull) out of the way on the -y side, where no test flies.
  HULL_MOUNTS[FRAME].splice(0, HULL_MOUNTS[FRAME].length, mount("dock", "dock", -30, { shape: "box", size: 150 }), mount("interior", "interior", 0, { rooms: ROOMS }));
  const settings = { ...DEFAULTS, stationInterior: interior, stationRotationPeriod: 1e9, rockCount: 0, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, haulers: false } as Tuning;
  const sim = homeSim(1, settings);
  const home = homeOf(sim);
  sim.applyLayout(homeFields(sim), [{ ...homeStation(home), frame: FRAME }], homePirateBase(home));
  sim.ship.x = sim.ship.px = sim.station.x + 5000;
  sim.ship.y = sim.ship.py = sim.station.y;
  return sim;
}

/** A world spot from one in the station's axes. */
function worldAt(sim: Sim, local: { x: number; y: number }): { x: number; y: number } {
  return onBody(sim.station, local);
}

/** A speed in the station's axes, in the world's. */
function worldSpeed(sim: Sim, vx: number, vy: number): { vx: number; vy: number } {
  const cos = Math.cos(sim.station.rotation);
  const sin = Math.sin(sim.station.rotation);
  return { vx: vx * cos - vy * sin, vy: vx * sin + vy * cos };
}

/** A spot or a speed in the world, in the station's axes. */
function toLocal(sim: Sim, x: number, y: number): { x: number; y: number } {
  const cos = Math.cos(sim.station.rotation);
  const sin = Math.sin(sim.station.rotation);
  return { x: x * cos + y * sin, y: -x * sin + y * cos };
}

function put(sim: Sim, local: { x: number; y: number }, vx: number, vy: number): void {
  const at = worldAt(sim, local);
  Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, ...worldSpeed(sim, vx, vy), spin: 0 });
}

function localShip(sim: Sim): { x: number; y: number } {
  return toLocal(sim, sim.ship.x - sim.station.x, sim.ship.y - sim.station.y);
}

function runUntil(sim: Sim, seconds: number, test: () => boolean): boolean {
  for (let i = 0; i < seconds * 120; i++) {
    sim.step();
    sim.events.length = 0;
    if (test()) return true;
  }
  return false;
}

describe("the outline sweep", () => {
  const square: OutlinePoint[] = [
    { x: -10, y: -10 },
    { x: 10, y: -10 },
    { x: 10, y: 10 },
    { x: -10, y: 10 },
  ];
  it("meets a face, rounds a corner, and pushes out of the inside either winding", () => {
    for (const outline of [square, [...square].reverse()]) {
      expect(sweepOutline(outline, -30, 0, 40, 0, 5)).toMatchObject({ t: 0.375, nx: -1, ny: 0, depth: 0 });
      // Past the corner, just touching it: its normal points from the corner.
      const corner = sweepOutline(outline, -30, 14, 40, 0, 5)!;
      expect(corner.nx).toBeLessThan(0);
      expect(corner.ny).toBeGreaterThan(0);
      expect(sweepOutline(outline, -30, 16, 40, 0, 5)).toBeNull();
      expect(sweepOutline(outline, 0, 8, 0, 0, 5)).toMatchObject({ t: 0, nx: 0, ny: 1, depth: 7 });
      expect(sweepOutline(outline, -30, 0, 40, 0, 0)).toMatchObject({ t: 0.5, nx: -1 });
    }
  });
});

describe("a station collides by its drawn outline", () => {
  it("uses the frame's outline, and the square for a frame with none", () => {
    world(false);
    const { outline, reach } = stationOutline(FRAME);
    expect(outline).toHaveLength(12);
    expect(reach).toBeCloseTo(180, 6);
  });

  it("lets a ship pass where the box's corner was, and bounces one off the curve's normal", () => {
    const sim = world(false);
    // Along a line 261 from the middle: inside the old box's corner, clear of the round hull.
    const speed = 200 / Math.SQRT2;
    put(sim, { x: -15, y: 385 }, speed, -speed);
    const hull = sim.ship.hull;
    expect(runUntil(sim, 2.5, () => sim.ship.hull !== hull || Math.hypot(sim.ship.vx, sim.ship.vy) < 199)).toBe(false);
    expect(localShip(sim).x).toBeGreaterThan(300);

    // Straight at the hull at 45°: the box would throw it back along an axis, the curve back along
    // the diagonal.
    put(sim, { x: 300, y: 300 }, -speed, -speed);
    expect(runUntil(sim, 4, () => {
      const v = toLocal(sim, sim.ship.vx, sim.ship.vy);
      return v.x > 0 && v.y > 0;
    })).toBe(true);
    const v = toLocal(sim, sim.ship.vx, sim.ship.vy);
    expect(Math.abs(Math.atan2(v.y, v.x) - Math.PI / 4)).toBeLessThan(0.05);
    // It rests outside the outline.
    const at = localShip(sim);
    expect(insideOutline(stationOutline(FRAME).outline, at.x, at.y)).toBe(false);
  });

  it("stops a shot at the outline, and lets one by where the box's corner was", () => {
    const sim = world(false);
    const shoot = (local: { x: number; y: number }, vx: number, vy: number) => {
      const at = worldAt(sim, local);
      const shot = { x: at.x, y: at.y, px: at.x, py: at.y, ...worldSpeed(sim, vx, vy), life: 3, precise: false, from: sim.ship };
      sim.shots.push(shot);
      return shot;
    };
    const straight = shoot({ x: -400, y: 0 }, 400, 0);
    let last = { x: -400, y: 0 };
    runUntil(sim, 2, () => {
      if (!sim.shots.includes(straight)) return true;
      last = toLocal(sim, straight.x - sim.station.x, straight.y - sim.station.y);
      return false;
    });
    expect(sim.shots).not.toContain(straight);
    // It got as far as the hull at the -x point (180 out), not to the old box (150 out).
    expect(last.x).toBeLessThan(-180 + 1e-6);
    expect(last.x).toBeGreaterThan(-180 - 400 / 120 - 1e-6);

    const corner = shoot({ x: -15, y: 385 }, 300, -300);
    runUntil(sim, 1.5, () => false);
    expect(sim.shots).toContain(corner);
  });

  it("keeps a rock's path off the hull whole, even into a throat's mouth", () => {
    const sim = world(true);
    const { mouth } = sim.interiorOf(sim.station)!.spots;
    const out = worldAt(sim, { x: mouth.x + mouth.dx * 300, y: mouth.y + mouth.dy * 300 });
    const into = worldAt(sim, { x: mouth.x - mouth.dx * 5, y: mouth.y - mouth.dy * 5 });
    expect(sim.clearOfStations(out.x, out.y, into.x, into.y)).toBe(false);
    // Where the old box's corner was, a path is clear.
    const a = worldAt(sim, { x: -15, y: 385 });
    const b = worldAt(sim, { x: 385, y: -15 });
    expect(sim.clearOfStations(a.x, a.y, b.x, b.y)).toBe(true);
  });
});

describe("an interior in a round hull", () => {
  it("opens the mouth on the hull, beams the player in through its throat, and launches it out through the tube's", () => {
    const sim = world(true);
    const interior = sim.interiorOf(sim.station);
    expect(interior).not.toBeNull();
    const { mouth, tubes } = interior!.spots;
    const { outline } = stationOutline(FRAME);
    expect(nearestEdge(outline, mouth.x, mouth.y).distance).toBeLessThan(1e-6);
    expect(nearestEdge(outline, tubes[0].x, tubes[0].y).distance).toBeLessThan(1e-6);
    // The throat runs through the hull: the mouth's room sits more than a cell in from the hull.
    expect(mouth.x).toBeLessThan(-90 - 60);

    sim.ship.credits = 100;
    put(sim, interior!.approach, 0, 0);
    expect(runUntil(sim, 5, () => sim.ship.dock?.stage === "beamIn")).toBe(true);
    // The beam's way runs from the throat's exit.
    expect(sim.ship.dock!.route![1]).toEqual({ x: mouth.x, y: mouth.y });
    expect(runUntil(sim, 60, () => sim.ship.dock?.stage === "clamped")).toBe(true);
    expect(sim.insideStation(sim.ship)).toBe(sim.station);

    expect(sim.launch()).toBe(true);
    expect(sim.ship.dock!.route![sim.ship.dock!.route!.length - 1]).toEqual({ x: tubes[0].x, y: tubes[0].y });
    expect(runUntil(sim, 30, () => sim.ship.dock?.stage !== "beamOut")).toBe(true);
    expect(sim.ship.dock).toBeNull();
    // Out through the far side, moving away along the tube's way.
    const v = toLocal(sim, sim.ship.vx, sim.ship.vy);
    expect(v.x * tubes[0].dx + v.y * tubes[0].dy).toBeGreaterThan(0);
    expect(sim.insideStation(sim.ship)).toBeNull();
  });
});
