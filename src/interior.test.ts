import { describe, expect, it } from "vitest";
import { partOn, resolveParts } from "./frameParts";
import { checkInterior, interiorRoute, interiorSpots, interiorWalls, type InteriorPlace, type Room, type Wall } from "./interior";
import { STATION_HALF } from "./sim";
import { DEFAULTS } from "./tuning";

const PLACE: InteriorPlace = { cell: 60, x: 0, y: 0, half: 150 };

/** A small layout of its own: a mouth on the -y face, a bend, a hangar and a tube out the +y face. */
const SMALL: Room[] = [
  { kind: "mouth", x: -1, y: -2, turn: 1 },
  { kind: "bend", x: -1, y: -1, turn: 2 },
  { kind: "hangar", x: 0, y: -1, turn: 0, w: 2, h: 2, pads: 2, doors: [{ x: 0, y: 0, side: 2 }, { x: 0, y: 1, side: 1 }] },
  { kind: "tube", x: 0, y: 1, turn: 1 },
];

/** The station frame's own layout, as the hull file holds it, and where it sits. */
function frameLayout(): { rooms: Room[]; place: InteriorPlace } {
  const part = partOn(resolveParts("station"), "interior");
  if (!part) throw new Error("the station frame has no interior");
  const at = { x: 0, y: 0 };
  return { rooms: part.data.rooms, place: { cell: part.data.cell ?? DEFAULTS.interiorCell, ...at, half: STATION_HALF } };
}

/** Whether a segment crosses a wall (touching ends count). */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, wall: Wall): boolean {
  const cross = (ox: number, oy: number, px: number, py: number, qx: number, qy: number) => (px - ox) * (qy - oy) - (py - oy) * (qx - ox);
  const d1 = cross(wall.ax, wall.ay, wall.bx, wall.by, a.x, a.y);
  const d2 = cross(wall.ax, wall.ay, wall.bx, wall.by, b.x, b.y);
  const d3 = cross(a.x, a.y, b.x, b.y, wall.ax, wall.ay);
  const d4 = cross(a.x, a.y, b.x, b.y, wall.bx, wall.by);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

describe("interior layouts", () => {
  it("passes the station frame's own layout and a small one", () => {
    const { rooms, place } = frameLayout();
    expect(checkInterior(rooms, place)).toEqual([]);
    expect(checkInterior(SMALL, PLACE)).toEqual([]);
  });

  it("finds a missing mouth and a second one", () => {
    expect(checkInterior(SMALL.slice(1), PLACE).join()).toMatch(/no mouth/);
    const two = [...SMALL, { kind: "mouth" as const, x: 2, y: 2, turn: 0 }];
    expect(checkInterior(two, PLACE).join()).toMatch(/2 mouths/);
  });

  it("refuses a missing tube, and a tube on the mouth's face", () => {
    expect(checkInterior(SMALL.filter((room) => room.kind !== "tube"), PLACE).join()).toMatch(/no launch tube/);
    // Down a corridor and a bend into a hangar low in the square, whose second door leads to a tube out of the -y face.
    const sameFace: Room[] = [
      { kind: "mouth", x: -2, y: -2, turn: 1 },
      { kind: "straight", x: -2, y: -1, turn: 1 },
      { kind: "bend", x: -2, y: 0, turn: 2 },
      { kind: "hangar", x: -1, y: 0, turn: 0, w: 2, h: 2, pads: 2, doors: [{ x: 0, y: 0, side: 2 }, { x: 1, y: 0, side: 3 }] },
      { kind: "tube", x: 0, y: -1, turn: 3 },
    ];
    expect(checkInterior(sameFace, PLACE)).toEqual([expect.stringMatching(/mouth's face/)]);
  });

  it("finds a room cut off from the mouth", () => {
    const rooms: Room[] = [...SMALL, { kind: "straight", x: -2, y: 2, turn: 0 }];
    const problems = checkInterior(rooms, PLACE).join();
    expect(problems).toMatch(/straight at \(-2, 2\) is cut off/);
  });

  it("finds rooms that overlap", () => {
    const rooms: Room[] = [...SMALL, { kind: "straight", x: 1, y: 0, turn: 0 }];
    expect(checkInterior(rooms, PLACE).join()).toMatch(/overlap at \(1, 0\)/);
  });

  it("finds an open end facing a wall", () => {
    // A straight where the bend was: its end faces the mouth's side wall, not the hangar.
    const rooms = SMALL.map((room) => (room.kind === "bend" ? { ...room, kind: "straight" as const, turn: 1 } : room));
    expect(checkInterior(rooms, PLACE).join()).toMatch(/open end facing a wall/);
  });

  it("routes from the mouth to each pad and from each pad to the tube, through no wall", () => {
    for (const { rooms, place } of [frameLayout(), { rooms: SMALL, place: PLACE }]) {
      const walls = interiorWalls(rooms, place);
      const spots = interiorSpots(rooms, place);
      expect(spots.pads.length).toBeGreaterThan(0);
      const routes = spots.pads.flatMap((_, index) => [
        interiorRoute(rooms, place, { kind: "mouth" }, { kind: "pad", index }),
        interiorRoute(rooms, place, { kind: "pad", index }, { kind: "tube" }),
      ]);
      for (const route of routes) {
        expect(route.length).toBeGreaterThan(1);
        for (let i = 1; i < route.length; i++) for (const wall of walls) expect(crosses(route[i - 1], route[i], wall)).toBe(false);
        // Every point is inside the station's square.
        for (const point of route) expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThanOrEqual(place.half + 1e-6);
      }
      const first = routes[0];
      expect(first[0]).toMatchObject({ x: spots.mouth!.x, y: spots.mouth!.y });
      expect(first[first.length - 1]).toEqual(spots.pads[0]);
    }
  });

  it("closes the walls except at the mouth and the tube", () => {
    const { rooms, place } = frameLayout();
    const walls = interiorWalls(rooms, place);
    const spots = interiorSpots(rooms, place);
    // Walk the station's outline in small steps: every point is on a wall, unless it's in a way out.
    const ways = [spots.mouth!, ...spots.tubes];
    const covered = (x: number, y: number) =>
      walls.some((wall) => {
        const along = (x - wall.ax) * (wall.bx - wall.ax) + (y - wall.ay) * (wall.by - wall.ay);
        const length = (wall.bx - wall.ax) ** 2 + (wall.by - wall.ay) ** 2;
        const t = along / length;
        const px = wall.ax + (wall.bx - wall.ax) * t;
        const py = wall.ay + (wall.by - wall.ay) * t;
        return t >= -1e-9 && t <= 1 + 1e-9 && Math.hypot(px - x, py - y) < 1e-6;
      });
    const inWay = (x: number, y: number) => ways.some((way) => Math.hypot(way.x - x, way.y - y) < place.cell / 2 - 1e-6);
    let open = 0;
    const h = place.half;
    for (let s = -h + 0.5; s < h; s += 1) {
      for (const [x, y] of [[s, -h], [s, h], [-h, s], [h, s]]) {
        if (inWay(x, y)) {
          expect(covered(x, y)).toBe(false);
          open++;
        } else expect(covered(x, y)).toBe(true);
      }
    }
    expect(open).toBeGreaterThan(0);
    // Inside, every room's cell meets its neighbours only where the rooms join: a step from one
    // cell's middle to the next crosses a wall unless the route walks it.
    const route = interiorRoute(rooms, place, { kind: "mouth" }, { kind: "pad", index: 0 });
    const blocked = (a: { x: number; y: number }, b: { x: number; y: number }) => walls.some((wall) => crosses(a, b, wall));
    // The mouth's inside reaches the hangar only along the route, and never straight across.
    expect(blocked(route[0], route[route.length - 1])).toBe(true);
  });
});
