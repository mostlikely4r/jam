/**
 * The lit look (`docs/working-look-plan.md`, steps 1 and 2): hulls lit edge by edge from one side,
 * and rocks cut into faces. On small hulls and rocks the test makes itself.
 */
import { describe, expect, it } from "vitest";
import { HULL_EDGE, HULL_SHAPES, shipFileNow, useShipFile, type ArtShape } from "./fitting";
import { bevel, lightTone, rockFaceLight, rockFaces } from "./litLook";
import { overEarlier, RockMesh, type PlacedRock } from "./rockLayer";
import { drawHull, setArtLight } from "./shipArt";

type Point = [number, number];

/** Runs `body` with the racer's outline and shapes swapped for the test's own, and puts them back after. */
function withHull(edge: Point[], shapes: ArtShape[], body: () => void): void {
  const was = shipFileNow();
  try {
    HULL_EDGE.racer.splice(0, HULL_EDGE.racer.length, ...edge);
    HULL_SHAPES.racer.splice(0, HULL_SHAPES.racer.length, ...shapes);
    body();
  } finally {
    useShipFile(was);
    setArtLight(null);
  }
}

interface Fill {
  style: string;
  points: Point[];
  clipped: boolean;
}

/** A canvas context that remembers every call, and every fill with its path and whether a clip was on. */
function recorder(): { ctx: CanvasRenderingContext2D; calls: string[]; fills: Fill[]; clips: Point[][] } {
  const calls: string[] = [];
  const fills: Fill[] = [];
  const clips: Point[][] = [];
  let points: Point[] = [];
  let depth = 0;
  let clippedAt: number | null = null;
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name: string) => {
      if (name in state) return state[name];
      if (name === "getTransform") return undefined;
      return (...args: unknown[]) => {
        calls.push(`${name}(${args.map(String).join(",")})`);
        if (name === "beginPath") points = [];
        if (name === "moveTo" || name === "lineTo") points.push([args[0] as number, args[1] as number]);
        if (name === "fill") fills.push({ style: String(state.fillStyle), points: [...points], clipped: clippedAt !== null });
        if (name === "clip") {
          clips.push([...points]);
          clippedAt ??= depth;
        }
        if (name === "save") depth++;
        if (name === "restore") {
          depth--;
          if (clippedAt !== null && depth < clippedAt) clippedAt = null;
        }
        if (name === "createLinearGradient" || name === "createRadialGradient") return { addColorStop() {} };
        return undefined;
      };
    },
    set: (_target, name: string, value) => {
      state[name] = value;
      calls.push(`set:${name}=${String(value)}`);
      return true;
    },
  });
  return { ctx, calls, fills, clips };
}

const brightness = (style: string): number => {
  const [r, g, b] = (/rgb\((\d+),(\d+),(\d+)\)/.exec(style) ?? []).slice(1).map(Number);
  return r + g + b;
};

/** The middle of a path's points. */
const middle = (points: Point[]): Point => [points.reduce((s, [x]) => s + x, 0) / points.length, points.reduce((s, [, y]) => s + y, 0) / points.length];

const SQUARE: Point[] = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
/** A tail with an inward corner, like the racer's. */
const NOTCHED: Point[] = [[1.2, 0], [-1, -0.8], [-0.5, 0], [-1, 0.8]];
const SHADE: ArtShape = { kind: "rect", role: "shade", x: 0, y: 0.3, w: 0.6, h: 0.3 };
const GLASS: ArtShape = { kind: "circle", role: "glass", x: 0.2, y: 0, r: 0.2 };

describe("a hull in the light", () => {
  it("draws exactly as before with no light set", () => {
    withHull(SQUARE, [SHADE, GLASS], () => {
      const before = recorder();
      drawHull(before.ctx, "racer", [120, 130, 150]);
      setArtLight(1);
      setArtLight(null);
      const after = recorder();
      drawHull(after.ctx, "racer", [120, 130, 150]);
      expect(after.calls).toEqual(before.calls);
      // And the flat drawing is one fill of the outline, then the shapes, then the all-round rim.
      expect(before.calls.some((call) => call === "clip()")).toBe(false);
      // The painted shadow draws there, so the lit test below can see it go.
      expect(before.calls.some((call) => call.startsWith("rect("))).toBe(true);
    });
  });

  /** The bands' fills, by which side of the hull they are on: the right one (+x) and the left one (-x). */
  const sides = (light: number): { right: number; left: number } => {
    let result = { right: 0, left: 0 };
    withHull(SQUARE, [], () => {
      setArtLight(light);
      const { ctx, fills } = recorder();
      drawHull(ctx, "racer", [120, 130, 150]);
      const bands = fills.filter((each) => each.clipped);
      const right = bands.find((each) => middle(each.points)[0] > 6)!;
      const left = bands.find((each) => middle(each.points)[0] < -6)!;
      result = { right: brightness(right.style), left: brightness(left.style) };
    });
    return result;
  };

  it("lights the edge that faces the light, and a half turn swaps the sides", () => {
    const toward = sides(0);
    expect(toward.right).toBeGreaterThan(toward.left);
    const turned = sides(Math.PI);
    expect(turned.left).toBeGreaterThan(turned.right);
    expect(turned.left).toBe(toward.right);
  });

  it("keeps every band inside the outline, an inward corner too", () => {
    withHull(NOTCHED, [], () => {
      setArtLight(0.7);
      const { ctx, fills, clips } = recorder();
      drawHull(ctx, "racer", [120, 130, 150]);
      const bands = fills.filter((each) => each.clipped);
      expect(bands.length).toBe(NOTCHED.length);
      // Every band is drawn under a clip to the hull's own outline.
      expect(clips).toEqual([NOTCHED.map(([x, y]): Point => [x * 12, y * 12])]);
    });
  });

  it("leaves out the painted shadow, and draws the other shapes", () => {
    withHull(SQUARE, [SHADE, GLASS], () => {
      setArtLight(0);
      const { ctx, calls } = recorder();
      drawHull(ctx, "racer", [120, 130, 150]);
      expect(calls.filter((call) => call.startsWith("arc(")).length).toBe(1);
      expect(calls.some((call) => call.startsWith("rect(") || call.startsWith("fillRect("))).toBe(false);
    });
  });

  it("bevels a convex outline inward", () => {
    const { inner } = bevel(SQUARE, 0.1);
    for (const [x, y] of inner) expect(Math.max(Math.abs(x), Math.abs(y))).toBeCloseTo(0.9, 6);
  });
});

/** A rock's outline at unit radius, as `drawRockShape` draws it. */
const outline = (shape: number[]): Point[] => shape.map((r, i): Point => [Math.cos((i / shape.length) * Math.PI * 2) * r, Math.sin((i / shape.length) * Math.PI * 2) * r]);

const area = (points: Point[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    sum += ax * by - bx * ay;
  }
  return Math.abs(sum) / 2;
};

const inside = ([x, y]: Point, points: Point[]): boolean => {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

/** Rocks shaped as the sim's dice shape them: 8 to 11 points, 0.84 to 1.1 out. */
function rocks(count: number): number[][] {
  let state = 12345;
  const roll = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 8) / 0x1000000;
  };
  return Array.from({ length: count }, () => Array.from({ length: 8 + Math.floor(roll() * 4) }, () => 0.84 + roll() * 0.26));
}

describe("a rock cut into faces", () => {
  it("cuts the same shape the same way every time", () => {
    const [shape] = rocks(1);
    expect(rockFaces([...shape])).toEqual(rockFaces(shape));
    expect(rockFaces(shape)).toBe(rockFaces(shape));
  });

  it("covers the whole outline, without overlap", () => {
    for (const shape of rocks(60)) {
      const faces = rockFaces(shape);
      const edge = outline(shape);
      expect(faces.reduce((sum, face) => sum + area(face.points), 0)).toBeCloseTo(area(edge), 6);
      for (let x = -1.1; x <= 1.1; x += 0.07) {
        for (let y = -1.1; y <= 1.1; y += 0.07) {
          if (!inside([x, y], edge)) continue;
          expect(faces.some((face) => inside([x, y], face.points))).toBe(true);
        }
      }
    }
  });

  it("doesn't meet in one middle point, like an umbrella", () => {
    for (const shape of rocks(30)) {
      const faces = rockFaces(shape);
      const top = faces.find((face) => face.normal === null)!;
      expect(top.points.length).toBeGreaterThanOrEqual(4);
      expect(top.points.length).toBeLessThanOrEqual(6);
      const key = ([x, y]: Point) => `${x.toFixed(9)},${y.toFixed(9)}`;
      const shared = faces.map((face) => new Set(face.points.map(key))).reduce((a, b) => new Set([...a].filter((each) => b.has(each))));
      expect(shared.size).toBe(0);
    }
  });

  it("keeps the top face the tier's own grey, and turns the sides with the light", () => {
    const faces = rockFaces(rocks(1)[0]);
    const top = faces.find((face) => face.normal === null)!;
    expect(rockFaceLight(top, 0)).toBe(0.5);
    const side = faces.find((face) => face.normal !== null)!;
    const toward = Math.atan2(side.normal![1], side.normal![0]);
    expect(rockFaceLight(side, toward)).toBeGreaterThan(rockFaceLight(side, toward + Math.PI));
  });
});

describe("the rocks' triangles for the graphics card", () => {
  const GREY: [number, number, number] = [90, 96, 109];
  const placed = (shape: number[], x = 300, y = 200, angle = 0.7, radius = 40): PlacedRock => ({ x, y, angle, radius, shape, grey: GREY });

  /** The colour a point ends up, painting the triangles in order: the last one over it wins. */
  const paintedAt = (mesh: RockMesh, point: Point): number[] | null => {
    let colour: number[] | null = null;
    for (let corner = 0; corner < mesh.corners; corner += 3) {
      const spots = [0, 1, 2].map((i): Point => [mesh.floats[(corner + i) * 3], mesh.floats[(corner + i) * 3 + 1]]);
      if (inside(point, spots)) colour = [...mesh.colours.subarray(corner * 12 + 8, corner * 12 + 11)];
    }
    return colour;
  };

  it("paints every face in the colour its path has, dented rings too", () => {
    const mesh = new RockMesh();
    // A dented top face is the hard case, and rare: its triangles reach outside it, under the sides.
    const dented = rocks(1200).filter((shape) => {
      const ring = rockFaces(shape).find((face) => face.normal === null)!.points;
      const turns = ring.map(([x, y], i) => {
        const [ax, ay] = ring[(i + 1) % ring.length];
        const [bx, by] = ring[(i + 2) % ring.length];
        return (ax - x) * (by - ay) - (ay - y) * (bx - ax) > 0;
      });
      return new Set(turns).size > 1;
    });
    expect(dented.length).toBeGreaterThan(10);
    for (const shape of [...rocks(20), ...dented]) {
      const rock = placed(shape);
      const light = 2;
      mesh.fill([rock], light);
      for (const face of rockFaces(shape)) {
        const colour = lightTone(GREY, rockFaceLight(face, light - rock.angle));
        for (let x = -1; x <= 1; x += 0.09) {
          for (let y = -1; y <= 1; y += 0.09) {
            if (!inside([x, y], face.points)) continue;
            const [cos, sin] = [Math.cos(rock.angle) * rock.radius, Math.sin(rock.angle) * rock.radius];
            expect(paintedAt(mesh, [rock.x + x * cos - y * sin, rock.y + x * sin + y * cos])).toEqual(colour);
          }
        }
      }
    }
  });

  it("holds any number of rocks, and starts over each time", () => {
    const mesh = new RockMesh();
    const [shape] = rocks(1);
    mesh.fill([placed(shape)], 0);
    const one = mesh.corners;
    const first = [...mesh.colours.subarray(0, one * 12)];
    mesh.fill(Array.from({ length: 1000 }, () => placed(shape)), 0);
    expect(mesh.corners).toBe(one * 1000);
    expect([...mesh.colours.subarray(0, one * 12)]).toEqual(first);
    expect([...mesh.colours.subarray(one * 12 * 999, one * 12 * 1000)]).toEqual(first);
    mesh.fill([placed(shape)], 0);
    expect(mesh.corners).toBe(one);
  });

  it("knows which rocks lie over an earlier one", () => {
    const [shape] = rocks(1);
    expect(overEarlier([placed(shape, 0), placed(shape, 200), placed(shape, 250), placed(shape, 1000)])).toEqual([false, false, true, false]);
  });
});
