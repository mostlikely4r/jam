import { describe, expect, it } from "vitest";
import { cloudStrength } from "./clouds";
import { blocks, cornerRound, edgeToward, insideObstacle, leaveAlong, pathRound, readNav, routeRound, type NavObstacle } from "./nav";
import type { Vec } from "./route";

/** A long, thin wall, turned a little: 20000 by 2000 at the origin. */
const WALL: NavObstacle = { id: "wall", nav: "round", x: 0, y: 0, a: 10000, b: 1000, turn: 0.3 };

/** Every point along a path, every `step` units. */
function samples(points: Vec[], step = 25): Vec[] {
  const out: Vec[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

describe("navigation shapes", () => {
  it("reads unknown settings as through", () => {
    expect(readNav("round")).toBe("round");
    expect(readNav("keep out")).toBe("keep out");
    expect(readNav("sideways")).toBe("through");
    expect(readNav(undefined)).toBe("through");
  });

  it("agrees with the cloud's own strength about what is inside, for a cloud with no hole and its full arc", () => {
    const shape = { id: "c", width: 20000, height: 2000, ringInner: 0, falloff: 0, arc: 360 };
    const at = { x: 300, y: -200, turn: 0.3 };
    const o: NavObstacle = { id: "c", nav: "round", x: at.x, y: at.y, a: 10000, b: 1000, turn: at.turn };
    let checked = 0;
    for (let x = -11000; x <= 11000; x += 370) {
      for (let y = -4000; y <= 4000; y += 130) {
        expect(insideObstacle(o, x, y)).toBe(cloudStrength(shape, at, x, y) > 0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it("goes round a long, thin turned ellipse clear of it all the way, shorter than round its bounding circle", () => {
    const clearance = 150;
    // Along the wall, a little off its middle line: a wall is only a small bend, its bounding circle a long way round.
    const along = (x: number, y: number) => ({ x: x * Math.cos(0.3) - y * Math.sin(0.3), y: x * Math.sin(0.3) + y * Math.cos(0.3) });
    const from = along(-16000, 700);
    const to = along(16000, 700);
    expect(blocks(WALL, from, to)).toBe(true);
    const path = pathRound(WALL, from, to, clearance);
    expect(path.bends).toBe(true);
    for (const point of samples(path.points)) expect(insideObstacle(WALL, point.x, point.y)).toBe(false);
    const circle: NavObstacle = { ...WALL, a: 10000, b: 10000 };
    const round = pathRound(circle, from, to, clearance);
    expect(path.length).toBeLessThan(round.length);
  });

  it("goes straight in to a destination inside, without bending round it", () => {
    const from = { x: 0, y: 8000 };
    const to = { x: 2000 * Math.cos(0.3), y: 2000 * Math.sin(0.3) };
    expect(insideObstacle(WALL, to.x, to.y)).toBe(true);
    const path = pathRound(WALL, from, to, 150);
    expect(path.bends).toBe(false);
    expect(path.points).toEqual([from, to]);
    expect(cornerRound(WALL, from, to, 150)).toBeNull();
  });

  it("finds the edge plus the clearance on the way out from inside", () => {
    const from = { x: 0, y: 0 };
    const to = { x: -20000 * Math.sin(0.3), y: 20000 * Math.cos(0.3) };
    const edge = edgeToward(WALL, from, to, 150);
    // Straight across the short way: the half-width plus the clearance.
    expect(Math.hypot(edge.x, edge.y)).toBeCloseTo(1000 + 150, 3);
    expect(insideObstacle(WALL, edge.x * 1.001, edge.y * 1.001, 150)).toBe(false);
  });

  it("climbs out of a shape it is inside by the nearest edge, not through the middle", () => {
    // Just inside the wall's one side, bound for a spot straight across on the other.
    const from = { x: -700 * Math.sin(0.3), y: 700 * Math.cos(0.3) };
    const to = { x: 20000 * Math.sin(0.3), y: -20000 * Math.cos(0.3) };
    const corner = cornerRound(WALL, from, to, 150)!;
    expect(corner).not.toBeNull();
    expect(insideObstacle(WALL, corner.x, corner.y)).toBe(false);
    // Out the side it was nearest: the way there never goes deeper than where it was.
    const depth = (p: Vec) => {
      const along = p.x * Math.cos(0.3) + p.y * Math.sin(0.3);
      const across = -p.x * Math.sin(0.3) + p.y * Math.cos(0.3);
      return Math.hypot(along / 10150, across / 1150);
    };
    for (const point of samples([from, corner], 5)) expect(depth(point)).toBeGreaterThanOrEqual(depth(from) * 0.99);
  });

  it("goes round two in a row, and leaves out one holding either end", () => {
    const left: NavObstacle = { id: "l", nav: "round", x: -5000, y: 0, a: 1500, b: 1500, turn: 0 };
    const right: NavObstacle = { id: "r", nav: "keep out", x: 5000, y: 0, a: 1500, b: 1500, turn: 0 };
    const path = routeRound([left, right], { x: -12000, y: 0 }, { x: 12000, y: 0 }, 100);
    for (const point of samples(path)) {
      expect(insideObstacle(left, point.x, point.y)).toBe(false);
      expect(insideObstacle(right, point.x, point.y)).toBe(false);
    }
    const into = routeRound([left, right], { x: -12000, y: 0 }, { x: 5000, y: 0 }, 100);
    for (const point of samples(into)) expect(insideObstacle(left, point.x, point.y)).toBe(false);
    expect(into[into.length - 1]).toEqual({ x: 5000, y: 0 });
  });

  it("puts a ship found inside where its path crosses the edge, on the nearer side", () => {
    const o: NavObstacle = { id: "o", nav: "round", x: 0, y: 0, a: 2000, b: 2000, turn: 0 };
    const path = [{ x: -10000, y: 0 }, { x: 10000, y: 0 }];
    // A little past the middle: the far side is nearer.
    const ahead = leaveAlong(o, path, { x: 500, y: 0 }, 150);
    expect(Math.abs(ahead.x - 2150)).toBeLessThan(5);
    expect(ahead.y).toBeCloseTo(0, 6);
    const behind = leaveAlong(o, path, { x: -500, y: 0 }, 150);
    expect(Math.abs(behind.x + 2150)).toBeLessThan(5);
  });
});
