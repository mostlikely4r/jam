/**
 * A station's interior (`docs/docking-plan.md`, step 1): snap-together rooms on a grid of cells,
 * each with its own walls and path line. Pure logic: what's wrong with a layout, its walls, the
 * places in it (the mouth, the pads, the tubes) and the route between two of them.
 *
 * Cells are whole numbers from the interior's mount; cell `(cx, cy)` has its middle at the mount
 * plus `(cx, cy)` times the cell size. Sides count quarter turns: 0 is +x, 1 is +y, 2 is -x, 3 is
 * -y. A room is drawn in its own frame and turned by `turn` quarter turns round its first cell.
 */

import { boxInside, outlineBounds, perimeter, pointAlong, rayCrossings } from "./outline";

export const ROOM_KINDS = ["mouth", "straight", "bend", "junction", "hangar", "tube"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** A hangar's opening: a side of one of its cells, in its own frame. */
export interface Door {
  x: number;
  y: number;
  side: number;
}

/** One room of a layout. A hangar also has its size (2–4 cells each way), its pads and its doors; the first door is its entry. */
export interface Room {
  kind: RoomKind;
  x: number;
  y: number;
  turn: number;
  w?: number;
  h?: number;
  pads?: number;
  doors?: Door[];
}

/**
 * Where a layout sits: its cell size, its mount in station coordinates, and the station's outline
 * in the same axes (`docs/free-shape-stations-plan.md`): its frame's drawn edge, one closed line.
 */
export interface InteriorPlace {
  cell: number;
  x: number;
  y: number;
  outline: readonly Point[];
}

/** How far a mouth's or a tube's way out may run through the hull to open space, in cells. */
export const THROAT_REACH = 2;

/**
 * A mouth's or a tube's way out (`docs/free-shape-stations-plan.md`): its corridor carried straight
 * on, a cell wide, from the room's edge until both its side lines have left the outline.
 */
export interface Throat {
  kind: RoomKind;
  /** The room's cell it runs from, and the side it runs out of. */
  cx: number;
  cy: number;
  side: number;
  /** The two corners of the cell's edge it starts at. */
  from: [Point, Point];
  /** Where each side line leaves the outline, and how far round the outline that is; null where one never does. */
  exits: [Point, Point] | null;
  along: [number, number] | null;
  /** How far it runs, the farther of its side lines: Infinity with no way out. */
  length: number;
  /** Where it comes out: where its middle line leaves the outline. */
  exit: Point | null;
  /** What's wrong with it, or null. */
  problem: string | null;
}

/** A point in station coordinates. */
export interface Point {
  x: number;
  y: number;
}

/** A wall: a segment in station coordinates. */
export interface Wall {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** An opening to the outside: the middle of its edge, and the way out. */
export interface Opening extends Point {
  dx: number;
  dy: number;
  /** The station's face it opens on, as a side. */
  face: number;
}

/** The places in a layout: the mouth, each tube and each pad, numbered from 0 in room order. */
export interface InteriorSpots {
  mouth: Opening | null;
  tubes: Opening[];
  pads: Point[];
}

/** A place in a layout a route runs from or to. */
export type InteriorSpot = { kind: "mouth" } | { kind: "pad"; index: number } | { kind: "tube"; index?: number };

const DIRS: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** A room's open end: a side of one of its cells. `outer` ends (a mouth's and a tube's way out) reach open space through a throat. */
interface End {
  cx: number;
  cy: number;
  side: number;
  outer: boolean;
}

/** A room laid out on the grid: its cells, its open ends and its pads, all in grid cells. */
interface Shape {
  room: Room;
  cells: [number, number][];
  ends: End[];
  pads: [number, number][];
}

const key = (cx: number, cy: number) => `${cx},${cy}`;
const mod4 = (n: number) => ((n % 4) + 4) % 4;

function turned(x: number, y: number, turn: number): [number, number] {
  let [a, b] = [x, y];
  for (let i = 0; i < mod4(turn); i++) [a, b] = [-b, a];
  return [a, b];
}

/** A hangar's size, clamped to what a hangar may be. */
function hangarSize(room: Room): { w: number; h: number; pads: number } {
  const size = (n: number | undefined) => Math.max(2, Math.min(4, Math.round(n ?? 2)));
  return { w: size(room.w), h: size(room.h), pads: Math.max(0, Math.round(room.pads ?? 1)) };
}

/** A room in its own frame: its cells, its ends and its pads. */
function ownShape(room: Room): { cells: [number, number][]; ends: End[]; pads: [number, number][] } {
  const end = (cx: number, cy: number, side: number, outer = false): End => ({ cx, cy, side, outer });
  switch (room.kind) {
    case "mouth":
      return { cells: [[0, 0]], ends: [end(0, 0, 2, true), end(0, 0, 0)], pads: [] };
    case "straight":
      return { cells: [[0, 0]], ends: [end(0, 0, 2), end(0, 0, 0)], pads: [] };
    case "bend":
      return { cells: [[0, 0]], ends: [end(0, 0, 2), end(0, 0, 1)], pads: [] };
    case "junction":
      return { cells: [[0, 0]], ends: [end(0, 0, 2), end(0, 0, 0), end(0, 0, 1)], pads: [] };
    case "tube":
      return { cells: [[0, 0], [1, 0]], ends: [end(0, 0, 2), end(1, 0, 0, true)], pads: [] };
    case "hangar": {
      const { w, h, pads } = hangarSize(room);
      const cells: [number, number][] = [];
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) cells.push([i, j]);
      const doors = room.doors ?? [];
      const ends = doors.map((door) => end(door.x, door.y, mod4(door.side)));
      // Its pads stand along the wall facing its entry, one per cell along it.
      const entry = doors[0];
      const wall = entry ? mod4(entry.side + 2) : 0;
      const along: [number, number][] = [];
      if (wall === 0) for (let j = 0; j < h; j++) along.push([w - 1, j]);
      if (wall === 2) for (let j = 0; j < h; j++) along.push([0, j]);
      if (wall === 1) for (let i = 0; i < w; i++) along.push([i, h - 1]);
      if (wall === 3) for (let i = 0; i < w; i++) along.push([i, 0]);
      return { cells, ends, pads: along.slice(0, pads) };
    }
  }
}

/** A room laid out on the grid: turned, then moved to its place. */
function shapeOf(room: Room): Shape {
  const own = ownShape(room);
  const place = ([x, y]: [number, number]): [number, number] => {
    const [a, b] = turned(x, y, room.turn);
    return [a + room.x, b + room.y];
  };
  return {
    room,
    cells: own.cells.map(place),
    ends: own.ends.map((end) => {
      const [cx, cy] = place([end.cx, end.cy]);
      return { cx, cy, side: mod4(end.side + room.turn), outer: end.outer };
    }),
    pads: own.pads.map(place),
  };
}

/** A layout read from a file: rooms of known kinds with whole cells, anything else left out. */
export function readRooms(raw: unknown): Room[] {
  if (!Array.isArray(raw)) return [];
  const whole = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 0);
  const rooms: Room[] = [];
  for (const each of raw as unknown[]) {
    if (!each || typeof each !== "object") continue;
    const entry = each as Record<string, unknown>;
    if (!(ROOM_KINDS as readonly unknown[]).includes(entry.kind)) continue;
    const room: Room = { kind: entry.kind as RoomKind, x: whole(entry.x), y: whole(entry.y), turn: mod4(whole(entry.turn)) };
    if (room.kind === "hangar") {
      room.w = whole(entry.w);
      room.h = whole(entry.h);
      room.pads = whole(entry.pads);
      room.doors = Array.isArray(entry.doors)
        ? (entry.doors as unknown[])
            .filter((door): door is Record<string, unknown> => !!door && typeof door === "object")
            .map((door) => ({ x: whole(door.x), y: whole(door.y), side: mod4(whole(door.side)) }))
        : [];
    }
    rooms.push(room);
  }
  return rooms;
}

/** A layout worked out once: its rooms' shapes, which cell is whose, and how ends meet. */
class Grid {
  shapes: Shape[];
  owner = new Map<string, Shape>();
  overlaps: [number, number][] = [];
  constructor(rooms: readonly Room[]) {
    this.shapes = rooms.map(shapeOf);
    for (const shape of this.shapes) {
      for (const [cx, cy] of shape.cells) {
        if (this.owner.has(key(cx, cy))) this.overlaps.push([cx, cy]);
        else this.owner.set(key(cx, cy), shape);
      }
    }
  }

  /** The end of another room that meets this one across its side, or null. */
  meets(shape: Shape, end: End): { shape: Shape; end: End } | null {
    const [dx, dy] = DIRS[end.side];
    const nx = end.cx + dx;
    const ny = end.cy + dy;
    const other = this.owner.get(key(nx, ny));
    if (!other || other === shape) return null;
    const back = other.ends.find((each) => each.cx === nx && each.cy === ny && each.side === mod4(end.side + 2));
    return back ? { shape: other, end: back } : null;
  }

  /** Whether a side of a cell is one of its room's open ends. */
  endAt(shape: Shape, cx: number, cy: number, side: number): End | undefined {
    return shape.ends.find((each) => each.cx === cx && each.cy === cy && each.side === side);
  }
}

/** A cell's middle in station coordinates. */
function middle(place: InteriorPlace, cx: number, cy: number): Point {
  return { x: place.x + cx * place.cell, y: place.y + cy * place.cell };
}

/** The middle of a cell's side in station coordinates. */
function edgeMiddle(place: InteriorPlace, cx: number, cy: number, side: number): Point {
  const at = middle(place, cx, cy);
  const [dx, dy] = DIRS[side];
  return { x: at.x + (dx * place.cell) / 2, y: at.y + (dy * place.cell) / 2 };
}

const EPSILON = 1e-6;

/** Whether a cell lies wholly inside the station's outline, so a room may cover it. */
export function cellAllowed(place: InteriorPlace, cx: number, cy: number): boolean {
  return cellInside(place, cx, cy);
}

/** Whether a cell lies wholly inside the station's outline. */
function cellInside(place: InteriorPlace, cx: number, cy: number): boolean {
  const at = middle(place, cx, cy);
  const h = place.cell / 2;
  return boxInside(place.outline, at.x - h, at.y - h, at.x + h, at.y + h);
}

const NAMES: Record<RoomKind, string> = { mouth: "mouth", straight: "straight", bend: "bend", junction: "junction", hangar: "hangar", tube: "tube" };

/** A throat's strip as a box: from the cell's edge out `length`, a cell wide. */
function stripBox(place: InteriorPlace, throat: { cx: number; cy: number; side: number }, length: number): { minX: number; minY: number; maxX: number; maxY: number } {
  const m = edgeMiddle(place, throat.cx, throat.cy, throat.side);
  const [dx, dy] = DIRS[throat.side];
  const h = place.cell / 2;
  const xs = dx !== 0 ? [m.x, m.x + dx * length] : [m.x - h, m.x + h];
  const ys = dy !== 0 ? [m.y, m.y + dy * length] : [m.y - h, m.y + h];
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/** Every mouth's and tube's way out, in room order, with what's wrong with each. */
function throatsOf(grid: Grid, place: InteriorPlace): Throat[] {
  const at = (cx: number, cy: number) => `(${cx}, ${cy})`;
  const reach = THROAT_REACH * place.cell + EPSILON;
  const throats: Throat[] = [];
  for (const shape of grid.shapes) {
    for (const end of shape.ends) {
      if (!end.outer) continue;
      const name = `The ${NAMES[shape.room.kind]} at ${at(end.cx, end.cy)}`;
      const [dx, dy] = DIRS[end.side];
      const m = edgeMiddle(place, end.cx, end.cy, end.side);
      const h = place.cell / 2;
      const from: [Point, Point] = [
        { x: m.x + dy * h, y: m.y - dx * h },
        { x: m.x - dy * h, y: m.y + dx * h },
      ];
      // Each line's meetings with the outline: its sides', and down its middle.
      const lines = [...from, m].map((point) => rayCrossings(place.outline, point.x, point.y, dx, dy));
      const first = [lines[0][0], lines[1][0]];
      const throat: Throat = { kind: shape.room.kind, cx: end.cx, cy: end.cy, side: end.side, from, exits: null, along: null, length: Infinity, exit: null, problem: null };
      throats.push(throat);
      if (!first[0] || !first[1]) {
        throat.problem = `${name} has no way out within ${THROAT_REACH} cells`;
        continue;
      }
      throat.exits = [
        { x: from[0].x + dx * first[0].t, y: from[0].y + dy * first[0].t },
        { x: from[1].x + dx * first[1].t, y: from[1].y + dy * first[1].t },
      ];
      throat.along = [first[0].along, first[1].along];
      throat.length = Math.max(first[0].t, first[1].t);
      // On a straight edge the middle between the exits; on a curve, out on the hull itself.
      const out = lines[2][0]?.t ?? (first[0].t + first[1].t) / 2;
      throat.exit = { x: m.x + dx * out, y: m.y + dy * out };
      if (throat.length > reach) {
        throat.problem = `${name} has no way out within ${THROAT_REACH} cells`;
        continue;
      }
      // The cells it runs through, past its own.
      for (let k = 1; (k - 1) * place.cell < throat.length - EPSILON; k++) {
        if (grid.owner.has(key(end.cx + dx * k, end.cy + dy * k))) throat.problem ??= `${name} has a room in its way out`;
      }
      // Out once and for good: no line meets the outline again within a cell past the exit.
      const beyond = throat.length + place.cell;
      if (!throat.problem && lines.some((line) => line.filter((each) => each.t <= beyond).length !== 1)) throat.problem = `${name}'s way out comes back into the station`;
    }
  }
  // Two ways out through the same stretch of hull.
  for (let i = 0; i < throats.length; i++) {
    for (let j = i + 1; j < throats.length; j++) {
      const a = throats[i];
      const b = throats[j];
      if (!Number.isFinite(a.length) || !Number.isFinite(b.length)) continue;
      const boxA = stripBox(place, a, a.length);
      const boxB = stripBox(place, b, b.length);
      const wide = Math.min(boxA.maxX, boxB.maxX) - Math.max(boxA.minX, boxB.minX);
      const tall = Math.min(boxA.maxY, boxB.maxY) - Math.max(boxA.minY, boxB.minY);
      if (wide <= EPSILON || tall <= EPSILON) continue;
      for (const throat of [a, b]) throat.problem ??= `The ${NAMES[throat.kind]} at ${at(throat.cx, throat.cy)}'s way out crosses another`;
    }
  }
  return throats;
}

/** A layout's ways out (`Throat`): for drawing them, and for the room editor to show which fail. */
export function interiorThroats(rooms: readonly Room[], place: InteriorPlace): Throat[] {
  return throatsOf(new Grid(rooms), place);
}

/** Where a throat comes out, once it has a way out at all. */
function throatExit(throat: Throat): Point | null {
  return throat.exits ? throat.exit : null;
}

/** The throat a room's outer end runs into. */
function throatAt(throats: readonly Throat[], end: End): Throat | undefined {
  return throats.find((each) => each.cx === end.cx && each.cy === end.cy && each.side === end.side);
}

/** What's wrong with a layout, in words: nothing when it is fine. */
export function checkInterior(rooms: readonly Room[], place: InteriorPlace): string[] {
  const problems: string[] = [];
  const grid = new Grid(rooms);
  const at = (cx: number, cy: number) => `(${cx}, ${cy})`;
  const mouths = grid.shapes.filter((shape) => shape.room.kind === "mouth");
  const tubes = grid.shapes.filter((shape) => shape.room.kind === "tube");
  if (mouths.length === 0) problems.push("It has no mouth");
  if (mouths.length > 1) problems.push(`It has ${mouths.length} mouths: one only`);
  if (tubes.length === 0) problems.push("It has no launch tube");
  if (!grid.shapes.some((shape) => shape.room.kind === "hangar")) problems.push("It has no hangar");
  for (const shape of grid.shapes) {
    const { room } = shape;
    if (room.kind !== "hangar") continue;
    const { w, h } = hangarSize(room);
    if (room.w !== undefined && room.w !== w) problems.push(`The hangar at ${at(room.x, room.y)} is ${room.w} wide: 2 to 4`);
    if (room.h !== undefined && room.h !== h) problems.push(`The hangar at ${at(room.x, room.y)} is ${room.h} deep: 2 to 4`);
    if (shape.pads.length === 0) problems.push(`The hangar at ${at(room.x, room.y)} has no pads`);
    if ((room.doors ?? []).length === 0) problems.push(`The hangar at ${at(room.x, room.y)} has no door`);
    for (const end of shape.ends) {
      const [dx, dy] = DIRS[end.side];
      const ownCell = shape.cells.some(([cx, cy]) => cx === end.cx && cy === end.cy);
      const inward = shape.cells.some(([cx, cy]) => cx === end.cx + dx && cy === end.cy + dy);
      if (!ownCell || inward) problems.push(`The hangar at ${at(room.x, room.y)} has a door that isn't on its wall`);
    }
  }
  for (const [cx, cy] of grid.overlaps) problems.push(`Rooms overlap at ${at(cx, cy)}`);
  for (const shape of grid.shapes) {
    for (const [cx, cy] of shape.cells) if (!cellInside(place, cx, cy)) problems.push(`The ${NAMES[shape.room.kind]} at ${at(cx, cy)} sticks out of the station`);
  }
  for (const throat of throatsOf(grid, place)) if (throat.problem) problems.push(throat.problem);
  for (const shape of grid.shapes) {
    for (const end of shape.ends) {
      const name = NAMES[shape.room.kind];
      if (end.outer || grid.meets(shape, end)) continue;
      const [dx, dy] = DIRS[end.side];
      if (!cellInside(place, end.cx + dx, end.cy + dy)) problems.push(`The ${name} at ${at(end.cx, end.cy)} opens outside: only mouths and tubes may`);
      else problems.push(`The ${name} at ${at(end.cx, end.cy)} has an open end facing a wall`);
    }
  }
  const mouth = mouths[0];
  const mouthEnd = mouth?.ends.find((end) => end.outer);
  if (mouthEnd) {
    for (const tube of tubes) {
      const out = tube.ends.find((end) => end.outer);
      if (out && out.side === mouthEnd.side) problems.push(`The tube at ${at(tube.room.x, tube.room.y)} opens on the mouth's face`);
    }
  }
  if (mouth) {
    const reached = new Set<Shape>([mouth]);
    const queue = [mouth];
    while (queue.length > 0) {
      const shape = queue.shift()!;
      for (const end of shape.ends) {
        const next = grid.meets(shape, end)?.shape;
        if (next && !reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }
    for (const shape of grid.shapes) {
      if (!reached.has(shape)) problems.push(`The ${NAMES[shape.room.kind]} at ${at(shape.room.x, shape.room.y)} is cut off from the mouth`);
    }
  }
  return problems;
}

/**
 * The walls, in station coordinates: every side of a room's cell that isn't inside the room, a
 * meeting with another room, or a way out; each throat's two side walls; and the station's own
 * outline, open only where a throat comes out of it.
 */
export function interiorWalls(rooms: readonly Room[], place: InteriorPlace): Wall[] {
  const grid = new Grid(rooms);
  const throats = throatsOf(grid, place);
  const walls: Wall[] = [];
  const half = place.cell / 2;
  const cuts: [number, number][] = [];
  const { total } = perimeter(place.outline);
  for (const shape of grid.shapes) {
    const own = new Set(shape.cells.map(([cx, cy]) => key(cx, cy)));
    for (const [cx, cy] of shape.cells) {
      for (let side = 0; side < 4; side++) {
        const [dx, dy] = DIRS[side];
        if (own.has(key(cx + dx, cy + dy))) continue;
        const end = grid.endAt(shape, cx, cy, side);
        if (end && grid.meets(shape, end)) continue;
        const throat = end?.outer ? throatAt(throats, end) : undefined;
        if (throat?.exits && throat.along) {
          throat.from.forEach((point, i) => {
            const exit = throat.exits![i];
            if (Math.hypot(exit.x - point.x, exit.y - point.y) > EPSILON) walls.push({ ax: point.x, ay: point.y, bx: exit.x, by: exit.y });
          });
          cuts.push(cutBetween(place, throat, total));
          continue;
        }
        const mid = edgeMiddle(place, cx, cy, side);
        // Along the side: perpendicular to its way out.
        const [ax, ay] = [-dy, dx];
        walls.push({ ax: mid.x - ax * half, ay: mid.y - ay * half, bx: mid.x + ax * half, by: mid.y + ay * half });
      }
    }
  }
  // The outline, an edge at a time, cut where a throat comes out of it.
  const spans: [number, number][] = [];
  for (const [start, end] of cuts) {
    if (end <= total) spans.push([start, end]);
    else spans.push([start, total], [0, end - total]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  const { at } = perimeter(place.outline);
  const outline = place.outline;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % outline.length];
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length <= EPSILON) continue;
    const point = (s: number) => ({ x: p.x + ((q.x - p.x) * (s - at[i])) / length, y: p.y + ((q.y - p.y) * (s - at[i])) / length });
    let from = at[i];
    const to = at[i] + length;
    const pieces: [number, number][] = [];
    for (const [start, end] of spans) {
      if (end <= from || start >= to) continue;
      if (start > from) pieces.push([from, start]);
      from = Math.max(from, end);
    }
    if (from < to) pieces.push([from, to]);
    for (const [s0, s1] of pieces) {
      if (s1 - s0 <= EPSILON) continue;
      const a = point(s0);
      const b = point(s1);
      walls.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
    }
  }
  return walls;
}

/**
 * The stretch of outline a throat opens, as positions round it (the end may pass the total, to
 * wrap): of the two ways round between its exits, the one through the throat's own strip.
 */
function cutBetween(place: InteriorPlace, throat: Throat, total: number): [number, number] {
  const [s0, s1] = throat.along!;
  const low = Math.min(s0, s1);
  const high = Math.max(s0, s1);
  const m = edgeMiddle(place, throat.cx, throat.cy, throat.side);
  const [dx, dy] = DIRS[throat.side];
  const inStrip = (s: number) => {
    const point = pointAlong(place.outline, s);
    const across = Math.abs((point.x - m.x) * -dy + (point.y - m.y) * dx);
    const along = (point.x - m.x) * dx + (point.y - m.y) * dy;
    return across <= place.cell / 2 + 1e-3 && along >= -1e-3;
  };
  const direct: [number, number] = [low, high];
  const round: [number, number] = [high, low + total];
  if (inStrip((low + high) / 2)) return direct;
  if (inStrip((high + low + total) / 2)) return round;
  return high - low <= total / 2 ? direct : round;
}

/** The mouth, the tubes and the pads of a layout, in station coordinates: a way out opens where its throat comes out. */
export function interiorSpots(rooms: readonly Room[], place: InteriorPlace): InteriorSpots {
  const grid = new Grid(rooms);
  const throats = throatsOf(grid, place);
  const opening = (shape: Shape): Opening | null => {
    const end = shape.ends.find((each) => each.outer);
    if (!end) return null;
    const throat = throatAt(throats, end);
    const exit = throat && throatExit(throat);
    const mid = exit ?? edgeMiddle(place, end.cx, end.cy, end.side);
    const [dx, dy] = DIRS[end.side];
    return { ...mid, dx, dy, face: end.side };
  };
  const mouth = grid.shapes.find((shape) => shape.room.kind === "mouth");
  return {
    mouth: mouth ? opening(mouth) : null,
    tubes: grid.shapes.filter((shape) => shape.room.kind === "tube").map(opening).filter((each): each is Opening => each !== null),
    pads: grid.shapes.flatMap((shape) => shape.pads.map(([cx, cy]) => middle(place, cx, cy))),
  };
}

/** The cells the rooms cover, as their middles in station coordinates: for drawing the floor. */
export function interiorCells(rooms: readonly Room[], place: InteriorPlace): (Point & { kind: RoomKind })[] {
  return new Grid(rooms).shapes.flatMap((shape) => shape.cells.map(([cx, cy]) => ({ ...middle(place, cx, cy), kind: shape.room.kind })));
}

/**
 * The path points from one place in a layout to another, in station coordinates, walked through
 * the room graph: each room's path line runs from each of its open ends to its middle, and a
 * hangar's on to each pad. Empty when there is no way.
 */
export function interiorRoute(rooms: readonly Room[], place: InteriorPlace, from: InteriorSpot, to: InteriorSpot): Point[] {
  const grid = new Grid(rooms);
  const throats = throatsOf(grid, place);
  const points: Point[] = [];
  const links: number[][] = [];
  const node = (point: Point) => {
    points.push(point);
    links.push([]);
    return points.length - 1;
  };
  const link = (a: number, b: number) => {
    links[a].push(b);
    links[b].push(a);
  };
  // One node per meeting of two ends, shared by both rooms.
  const meetings = new Map<string, number>();
  const endKey = (cx: number, cy: number, side: number) => {
    const [dx, dy] = DIRS[side];
    // Both rooms name the same edge: key it by its middle, in half cells.
    return key(cx * 2 + dx, cy * 2 + dy);
  };
  let mouthNode = -1;
  const tubeNodes: number[] = [];
  const padNodes: number[] = [];
  for (const shape of grid.shapes) {
    const sum = shape.cells.reduce((acc, [cx, cy]) => ({ x: acc.x + cx, y: acc.y + cy }), { x: 0, y: 0 });
    const hub = node(middle(place, sum.x / shape.cells.length, sum.y / shape.cells.length));
    for (const end of shape.ends) {
      if (end.outer) {
        const throat = throatAt(throats, end);
        const out = node((throat && throatExit(throat)) ?? edgeMiddle(place, end.cx, end.cy, end.side));
        link(out, hub);
        if (shape.room.kind === "mouth") mouthNode = out;
        else tubeNodes.push(out);
        continue;
      }
      if (!grid.meets(shape, end)) continue;
      const id = endKey(end.cx, end.cy, end.side);
      let meeting = meetings.get(id);
      if (meeting === undefined) meetings.set(id, (meeting = node(edgeMiddle(place, end.cx, end.cy, end.side))));
      link(meeting, hub);
    }
    for (const [cx, cy] of shape.pads) {
      const pad = node(middle(place, cx, cy));
      link(pad, hub);
      padNodes.push(pad);
    }
  }
  const pick = (spot: InteriorSpot): number => {
    if (spot.kind === "mouth") return mouthNode;
    if (spot.kind === "pad") return padNodes[spot.index] ?? -1;
    return tubeNodes[spot.index ?? 0] ?? -1;
  };
  const start = pick(from);
  const goal = pick(to);
  if (start < 0 || goal < 0) return [];
  // Shortest by length: the rooms are few, so a plain search over every node will do.
  const best = points.map(() => Infinity);
  const back = points.map(() => -1);
  const done = points.map(() => false);
  best[start] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < points.length; i++) if (!done[i] && best[i] < Infinity && (at < 0 || best[i] < best[at])) at = i;
    if (at < 0 || at === goal) break;
    done[at] = true;
    for (const next of links[at]) {
      // A route never passes through another way out, nor over a pad on its way somewhere else.
      if (next !== goal && (next === mouthNode || tubeNodes.includes(next) || padNodes.includes(next))) continue;
      const length = best[at] + Math.hypot(points[next].x - points[at].x, points[next].y - points[at].y);
      if (length < best[next]) {
        best[next] = length;
        back[next] = at;
      }
    }
  }
  if (best[goal] === Infinity) return [];
  const route: Point[] = [];
  for (let at = goal; at >= 0; at = back[at]) route.unshift(points[at]);
  return route;
}

/** The grid cells a room covers, laid out: for the room editor (`docs/docking-plan.md`, step 2). */
export function roomCells(room: Room): [number, number][] {
  return shapeOf(room).cells;
}

/** A hangar's door laid out on the grid: its cell and the side it opens on. */
export function doorOnGrid(room: Room, door: Door): { cx: number; cy: number; side: number } {
  const [x, y] = turned(door.x, door.y, room.turn);
  return { cx: x + room.x, cy: y + room.y, side: mod4(door.side + room.turn) };
}

/** The index of the room that covers a cell, or -1. The first one wins where rooms overlap. */
export function roomAt(rooms: readonly Room[], cx: number, cy: number): number {
  return rooms.findIndex((room) => roomCells(room).some(([x, y]) => x === cx && y === cy));
}

/** The cells a layout may use: every cell within the box round the station's outline, as a range each way. */
export function cellRange(place: InteriorPlace): { x: [number, number]; y: [number, number] } {
  const bounds = outlineBounds(place.outline);
  const h = place.cell / 2 - EPSILON;
  const span = (low: number, high: number, at: number): [number, number] => [Math.ceil((low + h - at) / place.cell), Math.floor((high - h - at) / place.cell)];
  return { x: span(bounds.minX, bounds.maxX, place.x), y: span(bounds.minY, bounds.maxY, place.y) };
}

/**
 * A layout with each hangar's doors where the rooms beside it open into it: every side of its
 * cells that another room's open end faces. The entry stays the one it had, while it is still a
 * door; else the first found. Hangars are the only rooms whose openings are data, so the room
 * editor sets them from what's placed rather than asking.
 */
export function fitDoors(rooms: readonly Room[]): Room[] {
  const out = rooms.map((room) => ({ ...room, ...(room.doors ? { doors: room.doors.map((door) => ({ ...door })) } : {}) }));
  out.forEach((room, index) => {
    if (room.kind !== "hangar") return;
    const own = new Set(roomCells(room).map(([cx, cy]) => key(cx, cy)));
    const found: Door[] = [];
    for (const [cx, cy] of roomCells(room)) {
      for (let side = 0; side < 4; side++) {
        const [dx, dy] = DIRS[side];
        const nx = cx + dx;
        const ny = cy + dy;
        if (own.has(key(nx, ny))) continue;
        const other = out.findIndex((each, at) => at !== index && roomCells(each).some(([x, y]) => x === nx && y === ny));
        if (other < 0 || out[other].kind === "hangar") continue;
        const facing = shapeOf(out[other]).ends.some((end) => end.cx === nx && end.cy === ny && end.side === mod4(side + 2));
        if (!facing) continue;
        // Back into the hangar's own frame: undo its place, then its turn.
        const [x, y] = turned(cx - room.x, cy - room.y, -room.turn);
        found.push({ x, y, side: mod4(side - room.turn) });
      }
    }
    const same = (a: Door, b: Door) => a.x === b.x && a.y === b.y && a.side === b.side;
    const entry = room.doors?.[0];
    const first = entry ? found.find((door) => same(door, entry)) : undefined;
    room.doors = first ? [first, ...found.filter((door) => door !== first)] : found;
  });
  return out;
}
