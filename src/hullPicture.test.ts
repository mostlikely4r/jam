/**
 * A hull's picture is sized to that hull: its own outline and mounts, not one racer-sized box for
 * every hull, so a bigger hull is drawn smaller instead of spilling out of its blueprint, its shop
 * cell or its card. The hulls here are the test's own, so the shipped file can be redrawn without
 * changing what this says.
 */
import { afterEach, describe, expect, it } from "vitest";
import { hullEdge, hullMounts, shipFileNow, shipModels, useShipFile, type HullPoint, type Mount } from "./fitting";
import { hullArtReach, hullPictureSpan } from "./shipArt";
import { SHIP_RADIUS } from "./sim";

/** The ship file as shipped, put back after a test adds its own hull. */
const shipped = shipFileNow();
afterEach(() => useShipFile(shipped));

/** A place on a hull, with nothing fitted on it. */
function mount(id: string, x: number, y: number): Mount {
  return { id, name: id, types: ["small engine"], x, y, angle: 0, scale: 1 };
}

/** A racer-sized hull: one radius to the nose and the tail, less to each side. */
const RACER_EDGE: HullPoint[] = [[1, 0], [-0.5, 0.6], [-1, 0], [-0.5, -0.6]];
/** A hull half a radius across: smaller than any picture's room. */
const TINY_EDGE: HullPoint[] = [[0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [-0.25, -0.25]];
/** A hull between the tiny one and the racer, still inside the box the pictures were drawn in. */
const MID_EDGE: HullPoint[] = [[1.25, 0], [0, 0.5], [-0.5, 0], [0, -0.5]];
/** Four radii to the nose, one to each side and the tail. */
const LONG_EDGE: HullPoint[] = [[4, -1], [4, 1], [-1, 1], [-1, -1]];

const HULLS = {
  racerish: { edge: RACER_EDGE, shapes: [], mounts: [] as Mount[] },
  tiny: { edge: TINY_EDGE, shapes: [], mounts: [] as Mount[] },
  mid: { edge: MID_EDGE, shapes: [], mounts: [] as Mount[] },
  long: { edge: LONG_EDGE, shapes: [], mounts: [] as Mount[] },
  /** A small hull whose gear sits two and a half radii out, past its own outline. */
  armed: { edge: TINY_EDGE, shapes: [], mounts: [mount("gun", 0, -2.5)] },
};

function useTestHulls(): void {
  useShipFile({ ...shipped, hulls: { ...shipped.hulls, ...HULLS } });
}

/** Every point a hull's picture draws: its outline and where each of its mounts sits, in radii. */
function drawnPoints(model: keyof typeof HULLS): [number, number][] {
  return [...HULLS[model].edge, ...HULLS[model].mounts.map((each): [number, number] => [each.x, each.y])];
}

describe("a hull's picture", () => {
  it("reaches as far as the hull's own outline and mounts", () => {
    useTestHulls();
    expect(hullArtReach("racerish")).toBeCloseTo(1);
    // A hull drawn smaller than a radius still counts as one, as a collision's reach does.
    expect(hullArtReach("tiny")).toBeCloseTo(1);
    expect(hullArtReach("mid")).toBeCloseTo(1.25);
    expect(hullArtReach("long")).toBeCloseTo(Math.hypot(4, 1));
    // A mount past the hull's own outline still counts: gear on a long arm is drawn out there.
    expect(hullArtReach("armed")).toBeCloseTo(2.5);
  });

  it("gives a hull shorter than a racer-sized one the same picture it always had", () => {
    useTestHulls();
    // A hull inside the box the pictures were drawn in isn't blown up to fill it: it keeps the
    // size a racer-sized hull gets, which is what the pictures were made for.
    expect(hullPictureSpan("tiny")).toBeCloseTo(hullPictureSpan("racerish"));
    expect(hullPictureSpan("mid")).toBeCloseTo(hullPictureSpan("racerish"));
  });

  it("draws a hull that reaches past the box smaller, the same margin round it", () => {
    useTestHulls();
    // Longer hulls take proportionally more room, so each one fills its picture as much as the other.
    const share = (model: keyof typeof HULLS) => hullPictureSpan(model) / hullArtReach(model);
    expect(hullPictureSpan("long")).toBeGreaterThan(hullPictureSpan("racerish"));
    expect(share("long")).toBeCloseTo(share("armed"));
  });

  it("keeps every hull's outline and mounts inside its picture", () => {
    useTestHulls();
    for (const model of Object.keys(HULLS) as (keyof typeof HULLS)[]) {
      const half = hullPictureSpan(model) / 2;
      for (const [x, y] of drawnPoints(model)) expect(Math.hypot(x, y) * SHIP_RADIUS).toBeLessThanOrEqual(half);
    }
  });
});

describe("the shipped hulls' pictures", () => {
  it("hold each hull's outline and mounts", () => {
    // Nothing is copied from the file: every hull it has is drawn inside the picture it gets.
    for (const model of shipModels()) {
      const half = hullPictureSpan(model) / 2;
      const points: [number, number][] = [...hullEdge(model), ...hullMounts(model).map((each): [number, number] => [each.x, each.y])];
      for (const [x, y] of points) expect(Math.hypot(x, y) * SHIP_RADIUS).toBeLessThanOrEqual(half);
    }
  });
});
