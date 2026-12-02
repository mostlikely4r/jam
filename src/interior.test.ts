import { describe, expect, it } from "vitest";
import { partOn, resolveParts } from "./frameParts";
import { cellAllowed, checkInterior, interiorRoute, interiorSpots, interiorThroats, interiorWalls, type InteriorPlace, type Room, type Wall } from "./interior";
import { nearestEdge, nearOutline, perimeter, pointAlong, type OutlinePoint } from "./outline";
import { interiorPlace } from "./sim";
import { DEFAULTS } from "./tuning";

const SQUARE: OutlinePoint[] = [
  { x: -150, y: -150 },
  { x: 150, y: -150 },
  { x: 150, y: 150 },
  { x: -150, y: 150 },
];
const PLACE: InteriorPlace = { cell: 60, x: 0, y: 0, outline: SQUARE };

/** A round hull of twelve points, 180 out from its middle. */
const ROUND: OutlinePoint[] = Array.from({ length: 12 }, (_, i) => ({ x: 180 * Math.cos((i * Math.PI) / 6), y: 180 * Math.sin((i * Math.PI) / 6) }));
const ROUND_PLACE: InteriorPlace = { cell: 60, x: 0, y: 0, outline: ROUND };

/** In the round hull: a mouth one cell in from the curve on the -x side, a hangar, and a tube out the +y side. */
const ROUND_ROOMS: Room[] = [
  { kind: "mouth", x: -1, y: 0, turn: 0 },
  { kind: "hangar", x: 0, y: -1, turn: 0, w: 2, h: 2, pads: 2, doors: [{ x: 0, y: 1, side: 2 }, { x: 1, y: 1, side: 1 }] },
  { kind: "tube", x: 1, y: 1, turn: 1 },
];

/** A wall as text, the same whichever way round it runs, to compare sets of walls. */
function wallText(wall: Wall): string {
  const a = [wall.ax, wall.ay];
  const b = [wall.bx, wall.by];
  const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
  return [...p, ...q].map((n) => Math.round(n * 1000) / 1000).join(",");
}

/** Every point of the outline is on a wall, except within a way out's strip. */
function expectClosedExceptThroats(rooms: readonly Room[], place: InteriorPlace): number {
  const walls = interiorWalls(rooms, place);
  const throats = interiorThroats(rooms, place);
  const covered = (x: number, y: number) =>
    walls.some((wall) => {
      const length = (wall.bx - wall.ax) ** 2 + (wall.by - wall.ay) ** 2;
      const t = ((x - wall.ax) * (wall.bx - wall.ax) + (y - wall.ay) * (wall.by - wall.ay)) / length;
      return t >= -1e-9 && t <= 1 + 1e-9 && Math.hypot(wall.ax + (wall.bx - wall.ax) * t - x, wall.ay + (wall.by - wall.ay) * t - y) < 1e-6;
    });
  const inStrip = (x: number, y: number) =>
    throats.some((throat) => {
      const [a, b] = throat.from;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = Math.round(Math.cos((throat.side * Math.PI) / 2));
      const dy = Math.round(Math.sin((throat.side * Math.PI) / 2));
      return Math.abs((x - mx) * -dy + (y - my) * dx) < place.cell / 2 - 1e-6 && (x - mx) * dx + (y - my) * dy > -1e-6;
    });
  let open = 0;
  const { total } = perimeter(place.outline);
  for (let s = 0.25; s < total; s += 0.5) {
    const { x, y } = pointAlong(place.outline, s);
    if (covered(x, y)) continue;
    expect(inStrip(x, y)).toBe(true);
    open++;
  }
  return open;
}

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
  return { rooms: part.data.rooms, place: interiorPlace("station", part, DEFAULTS.interiorCell) };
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
        // Every point is inside the station's outline, or on it.
        for (const point of route) expect(nearOutline(place.outline, point.x, point.y, 1e-6)).toBe(true);
      }
      const first = routes[0];
      expect(first[0]).toMatchObject({ x: spots.mouth!.x, y: spots.mouth!.y });
      expect(first[first.length - 1]).toEqual(spots.pads[0]);
    }
  });

  it("closes the walls except at the mouth and the tube", () => {
    const { rooms, place } = frameLayout();
    const walls = interiorWalls(rooms, place);
    expect(expectClosedExceptThroats(rooms, place)).toBeGreaterThan(0);
    // Inside, every room's cell meets its neighbours only where the rooms join: a step from one
    // cell's middle to the next crosses a wall unless the route walks it.
    const route = interiorRoute(rooms, place, { kind: "mouth" }, { kind: "pad", index: 0 });
    const blocked = (a: { x: number; y: number }, b: { x: number; y: number }) => walls.some((wall) => crosses(a, b, wall));
    // The mouth's inside reaches the hangar only along the route, and never straight across.
    expect(blocked(route[0], route[route.length - 1])).toBe(true);
  });
});

describe("interiors in a free-shape outline", () => {
  it("lays out the square as before: no throats, the same walls, spots and routes", () => {
    const before = ["-150,-150,-150,150","-150,-150,-90,-150","-150,150,-30,150","-30,-150,-30,-90","-30,-150,150,-150","-30,-30,-30,30","-30,-90,30,-90","-30,30,-30,90","-30,90,-30,150","-90,-150,-90,-90","-90,-30,-30,-30","-90,-90,-90,-30","150,-150,150,150","30,-90,90,-90","30,150,150,150","30,30,30,90","30,30,90,30","30,90,30,150","90,-30,90,30","90,-90,90,-30"];
    expect(interiorWalls(SMALL, PLACE).map(wallText).sort()).toEqual(before);
    for (const throat of interiorThroats(SMALL, PLACE)) expect(throat.length).toBeCloseTo(0, 9);
    expect(interiorSpots(SMALL, PLACE)).toEqual({ mouth: { x: -60, y: -150, dx: 0, dy: -1, face: 3 }, tubes: [{ x: 0, y: 150, dx: 0, dy: 1, face: 1 }], pads: [{ x: 60, y: -60 }, { x: 60, y: 0 }] });
    expect(interiorRoute(SMALL, PLACE, { kind: "mouth" }, { kind: "pad", index: 1 })).toEqual([{ x: -60, y: -150 }, { x: -60, y: -120 }, { x: -60, y: -90 }, { x: -60, y: -60 }, { x: -30, y: -60 }, { x: 30, y: -30 }, { x: 60, y: 0 }]);
    expect(interiorRoute(SMALL, PLACE, { kind: "pad", index: 0 }, { kind: "tube" })).toEqual([{ x: 60, y: -60 }, { x: 30, y: -30 }, { x: 0, y: 30 }, { x: 0, y: 90 }, { x: 0, y: 150 }]);
  });

  it("takes a cell wholly inside the outline and refuses one that crosses it", () => {
    expect(cellAllowed(ROUND_PLACE, 0, 0)).toBe(true);
    expect(cellAllowed(ROUND_PLACE, 2, 1)).toBe(true);
    expect(cellAllowed(ROUND_PLACE, 2, 2)).toBe(false);
    expect(checkInterior([...ROUND_ROOMS, { kind: "straight", x: -2, y: -2, turn: 0 }], ROUND_PLACE).join()).toMatch(/straight at \(-2, -2\) sticks out/);
  });

  it("gives a mouth a cell in from the curve a throat out to the outline, and refuses one too deep", () => {
    expect(checkInterior(ROUND_ROOMS, ROUND_PLACE)).toEqual([]);
    const mouth = interiorThroats(ROUND_ROOMS, ROUND_PLACE).find((throat) => throat.kind === "mouth")!;
    expect(mouth.length).toBeGreaterThan(ROUND_PLACE.cell);
    expect(mouth.length).toBeLessThan(2 * ROUND_PLACE.cell);
    const spot = interiorSpots(ROUND_ROOMS, ROUND_PLACE).mouth!;
    expect(nearestEdge(ROUND, spot.x, spot.y).distance).toBeLessThan(1e-6);
    // Three cells in from the curve.
    expect(checkInterior([{ kind: "mouth", x: 1, y: 0, turn: 0 }], ROUND_PLACE).join()).toMatch(/mouth at \(1, 0\) has no way out within 2 cells/);
  });

  it("refuses a throat with a room in its way", () => {
    const rooms: Room[] = [...ROUND_ROOMS, { kind: "straight", x: -2, y: 0, turn: 1 }];
    expect(checkInterior(rooms, ROUND_PLACE).join()).toMatch(/mouth at \(-1, 0\) has a room in its way out/);
  });

  it("refuses a throat that comes back into the outline across a gap", () => {
    // A U: two arms joined at the +y end, a gap of 50 between them.
    const u: OutlinePoint[] = [
      { x: -150, y: -150 },
      { x: -30, y: -150 },
      { x: -30, y: 90 },
      { x: 20, y: 90 },
      { x: 20, y: -150 },
      { x: 150, y: -150 },
      { x: 150, y: 150 },
      { x: -150, y: 150 },
    ];
    const place: InteriorPlace = { cell: 60, x: 0, y: 0, outline: u };
    expect(checkInterior([{ kind: "tube", x: -2, y: -1, turn: 0 }], place).join()).toMatch(/tube at \(-1, -1\)'s way out comes back into the station/);
  });

  it("closes the round hull's walls except at its throats, and routes from each throat's exit", () => {
    expect(expectClosedExceptThroats(ROUND_ROOMS, ROUND_PLACE)).toBeGreaterThan(0);
    const walls = interiorWalls(ROUND_ROOMS, ROUND_PLACE);
    const spots = interiorSpots(ROUND_ROOMS, ROUND_PLACE);
    spots.pads.forEach((_, index) => {
      const route = interiorRoute(ROUND_ROOMS, ROUND_PLACE, { kind: "mouth" }, { kind: "pad", index });
      expect(route[0]).toEqual({ x: spots.mouth!.x, y: spots.mouth!.y });
      const out = interiorRoute(ROUND_ROOMS, ROUND_PLACE, { kind: "pad", index }, { kind: "tube" });
      expect(out[out.length - 1]).toEqual({ x: spots.tubes[0].x, y: spots.tubes[0].y });
      for (const path of [route, out]) for (let i = 1; i < path.length; i++) for (const wall of walls) expect(crosses(path[i - 1], path[i], wall)).toBe(false);
    });
  });
});
